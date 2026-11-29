/**
 * The human-facing `/swarm` command: start a swarm, read its status, or stop it.
 *
 * `/swarm <task>` makes the current conversation the coordinator by submitting
 * the coordinator instructions as the next step's input; the command itself
 * adds no model turn. `/swarm status` and `/swarm stop` act on the swarm this
 * conversation owns without submitting anything, including one rebuilt from
 * the subagent catalog after a reload.
 * @module dsh-swarm-board/command
 */

import type { Agent } from '@deepseek-ai/dsh-agent'
import type { CommandDefinition } from '@deepseek-ai/dsh-commands'
import { swarmMessage } from './message.ts'
import { coordinatorBrief, formatStatus, titleFromTask } from './prompt.ts'
import {
  clearStoppedRoot,
  errorText,
  liveMembers,
  logWarn,
  markStoppedRoot,
  memberActivity,
  providerProblem,
  resolveSwarm,
  stopMember,
  type SwarmRuntime,
} from './runtime.ts'
import type { Swarm } from './types.ts'

/** How one `/swarm stop` went. */
interface StopReport {
  /** Live members whose removal was attempted. */
  readonly removed: number
  /** Members confirmed idle without an activation left to release. */
  readonly idle: number
  /** Members whose session could not be confirmed stopped, with the reason. */
  readonly failures: readonly string[]
}

/**
 * Build the `/swarm` command.
 * @param runtime - services, store, and configuration.
 * @returns the command definition registered when a command surface exists.
 */
export function createSwarmCommand(runtime: SwarmRuntime): CommandDefinition {
  return {
    name: 'swarm',
    description: 'Start a swarm: a coordinator splits the task across named members that coordinate on a shared board',
    input: { hint: '<task> | status | stop' },
    async handler({ agent, rawInput }) {
      const request = rawInput.trim()

      if (request === '' || request === 'help') {
        return { kind: 'success', text: usage(runtime, runtime.store.forCoordinator(agent.id)) }
      }
      if (request === 'status') {
        const swarm = await resolveSwarm(runtime, agent)
        if (swarm === undefined) return { kind: 'success', text: 'No swarm in this conversation.' }
        return { kind: 'success', text: formatStatus(swarm, await memberActivity(runtime, swarm)) }
      }
      if (request === 'stop') {
        const swarm = await resolveSwarm(runtime, agent)
        if (swarm === undefined) return { kind: 'success', text: 'No swarm in this conversation.' }
        if (swarm.closed) return { kind: 'success', text: `Swarm "${swarm.title}" is already stopped.` }
        return { kind: 'success', text: stopText(swarm, await stopSwarm(runtime, swarm, agent)) }
      }

      const existing = await resolveSwarm(runtime, agent)
      if (existing !== undefined && !existing.closed) {
        return {
          kind: 'error',
          text: `Swarm "${existing.title}" is still running. Use /swarm status to inspect it or /swarm stop before starting another.`,
        }
      }
      const providerIssue = providerProblem(runtime, runtime.config.provider)
      if (providerIssue !== undefined) {
        return { kind: 'error', text: `Cannot start a swarm: ${providerIssue}.` }
      }
      if (request.length > runtime.config.maxTaskChars) {
        return { kind: 'error', text: `The task is longer than ${runtime.config.maxTaskChars} characters; shorten it first.` }
      }
      if (!isCoordinatorRoot(runtime, agent)) {
        return { kind: 'error', text: 'Only a conversation root can start a swarm; a delegated member cannot.' }
      }

      const title = titleFromTask(request)
      const swarm = runtime.store.create({
        title,
        task: request,
        coordinatorId: agent.id,
        provider: runtime.config.provider,
      })
      try {
        agent.steer(swarmMessage(
          coordinatorBrief({
            title,
            task: request,
            maxMembers: runtime.config.maxMembers,
            provider: runtime.config.provider,
          }),
          { form: 'instructions' },
        ))
      } catch (error) {
        runtime.store.close(swarm)
        logWarn(runtime, 'could not submit the coordinator instructions', error)
        return { kind: 'error', text: `Could not start the swarm: ${errorText(error)}` }
      }
      // A started swarm revives this conversation, so a previous `/swarm stop`
      // must not keep blocking recovery for the same root. A failed start
      // leaves the marker in place, because nothing was revived.
      clearStoppedRoot(agent.id)
      return {
        kind: 'success',
        text: `Swarm "${title}" started. The coordinator now splits the task into named members on a shared board; use /swarm status to watch it and /swarm stop to end it.`,
      }
    },
  }
}

/**
 * Stop a swarm: remove every live member, then close it.
 * @param runtime - services, store, and configuration.
 * @param swarm - the swarm to stop.
 * @param coordinator - the agent that owns it.
 * @returns how many removals were attempted and which sessions may still run.
 */
async function stopSwarm(runtime: SwarmRuntime, swarm: Swarm, coordinator: Agent): Promise<StopReport> {
  const failures: string[] = []
  let removed = 0
  let idle = 0
  for (const member of liveMembers(swarm)) {
    const outcome = await stopMember(runtime, swarm, member, coordinator)
    removed += 1
    if (outcome.idleWithoutActivation) idle += 1
    if (!(outcome.interrupted && (outcome.released || outcome.idleWithoutActivation))) {
      failures.push(`@${outcome.name}: ${outcome.failures.join('; ')}`)
    }
  }
  // Remember the stop so recovery cannot rebuild this swarm in the same process.
  markStoppedRoot(swarm.coordinatorId)
  runtime.store.append(swarm, {
    from: 'swarm',
    to: [],
    text: 'stopped by the user',
    time: runtime.store.now(),
    notice: true,
  })
  runtime.store.close(swarm)
  return { removed, idle, failures }
}

/**
 * Describe what one stop actually did.
 * @param swarm - the stopped swarm.
 * @param report - the removal results.
 * @returns the command text.
 */
function stopText(swarm: Swarm, report: StopReport): string {
  const members = report.removed === 0
    ? 'it had no live members'
    : `${report.removed} member${report.removed === 1 ? '' : 's'} removed`
  const parts = [`Swarm "${swarm.title}" stopped; ${members}.`]
  if (swarm.recovered) {
    parts.push('This swarm was rebuilt from the subagent catalog, so its board history was already gone.')
  }
  if (report.idle > 0) {
    parts.push(
      `${report.idle} of them had no activation left to release and the catalog reports `
      + `${report.idle === 1 ? 'it' : 'them'} idle, so ${report.idle === 1 ? 'it is' : 'they are'} no longer running.`,
    )
  }
  if (report.failures.length > 0) {
    parts.push(`These sessions may still be running: ${report.failures.join('; ')}.`)
  } else if (report.removed > 0) {
    parts.push('No member session is still running.')
  }
  return parts.join(' ')
}

/**
 * Whether the calling agent is the root of its subagent tree.
 * @param runtime - services, store, and configuration.
 * @param agent - the calling agent.
 * @returns true when the agent has no creator, or when the tree cannot be read.
 */
function isCoordinatorRoot(runtime: SwarmRuntime, agent: Agent): boolean {
  try {
    return runtime.ctx.subagents.rootOf(agent).id === agent.id
  } catch (error) {
    logWarn(runtime, 'could not resolve the subagent tree root', error)
    return true
  }
}

/**
 * The help and status text `/swarm` reports without a task.
 * @param runtime - services, store, and configuration.
 * @param existing - the swarm this conversation already owns, if any.
 * @returns the usage text.
 */
function usage(runtime: SwarmRuntime, existing: Swarm | undefined): string {
  const lines = [
    'Swarm: one coordinator splits a task across named members that coordinate on a shared board.',
    '',
    '- `/swarm <task>` starts a swarm for this conversation.',
    '- `/swarm status` shows members, activity, and the newest post.',
    '- `/swarm stop` stops every member and ends the swarm.',
    '',
    `Members run on the "${runtime.config.provider}" subagent provider, at most ${runtime.config.maxMembers} at once.`,
  ]
  if (existing !== undefined) {
    lines.push('', `This conversation owns swarm "${existing.title}"${existing.closed ? ' (stopped)' : ''}.`)
  }
  return lines.join('\n')
}
