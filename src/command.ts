/**
 * The human-facing `/swarm` command: start a swarm, read its status, or stop it.
 *
 * `/swarm <task>` makes the current conversation the coordinator by submitting
 * the coordinator instructions as the next step's input; the command itself
 * adds no model turn. `/swarm status` and `/swarm stop` act on the swarm this
 * conversation owns without submitting anything.
 * @module dsh-swarm/command
 */

import type { Agent } from '@deepseek-ai/dsh-agent'
import type { CommandDefinition } from '@deepseek-ai/dsh-commands'
import { swarmMessage } from './message.ts'
import { coordinatorBrief, formatStatus, titleFromTask } from './prompt.ts'
import {
  errorText,
  logWarn,
  memberActivity,
  type SwarmRuntime,
} from './runtime.ts'
import type { Swarm } from './types.ts'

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
      const existing = runtime.store.forCoordinator(agent.id)

      if (request === '' || request === 'help') {
        return { kind: 'success', text: usage(runtime, existing) }
      }
      if (request === 'status') {
        if (existing === undefined) return { kind: 'success', text: 'No swarm in this conversation.' }
        const activity = await memberActivity(runtime, existing)
        return { kind: 'success', text: formatStatus(existing, activity) }
      }
      if (request === 'stop') {
        if (existing === undefined) return { kind: 'success', text: 'No swarm in this conversation.' }
        if (existing.closed) return { kind: 'success', text: `Swarm "${existing.title}" is already stopped.` }
        const removed = await stopSwarm(runtime, existing, agent)
        return {
          kind: 'success',
          text: `Swarm "${existing.title}" stopped${removed === 0 ? '' : `; ${removed} member${removed === 1 ? '' : 's'} removed`}.`,
        }
      }
      if (existing !== undefined && !existing.closed) {
        return {
          kind: 'error',
          text: `Swarm "${existing.title}" is still running. Use /swarm status to inspect it or /swarm stop before starting another.`,
        }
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
      return {
        kind: 'success',
        text: `Swarm "${title}" started. The coordinator now splits the task into named members on a shared board; use /swarm status to watch it and /swarm stop to end it.`,
      }
    },
  }
}

/**
 * Stop a swarm: interrupt and dispose every live member.
 * @param runtime - services, store, and configuration.
 * @param swarm - the swarm to stop.
 * @param coordinator - the agent that owns it.
 * @returns how many members were removed.
 */
async function stopSwarm(runtime: SwarmRuntime, swarm: Swarm, coordinator: Agent): Promise<number> {
  let removed = 0
  for (const member of swarm.members.values()) {
    if (member.state === 'killed') continue
    member.state = 'killed'
    removed += 1
    try {
      runtime.ctx.subagents.interrupt(
        member.sessionId as Parameters<typeof runtime.ctx.subagents.interrupt>[0],
        { kind: 'ancestor', agent: coordinator },
      )
    } catch (error) {
      logWarn(runtime, `could not interrupt @${member.name}`, error)
    }
    try {
      await member.run?.dispose()
    } catch (error) {
      logWarn(runtime, `could not dispose @${member.name}`, error)
    }
  }
  runtime.store.append(swarm, {
    from: 'swarm',
    to: [],
    text: 'stopped by the user',
    time: runtime.store.now(),
    notice: true,
  })
  runtime.store.close(swarm)
  return removed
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
