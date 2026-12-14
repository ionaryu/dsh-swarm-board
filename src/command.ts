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
import { startSwarmAuditor, type AuditorStart } from './audit.ts'
import { approvePlan, planStatusLine } from './gate.ts'
import { swarmMessage } from './message.ts'
import { coordinatorBrief, formatStatus, titleFromTask } from './prompt.ts'
import {
  clearStoppedRoot,
  errorText,
  logWarn,
  memberActivity,
  persistSwarm,
  providerProblem,
  resolveSwarm,
  stopMember,
  type SwarmRuntime,
} from './runtime.ts'
import { stopSwarm } from './stop.ts'
import type { StopReport } from './snapshot-types.ts'
import type { Swarm, SwarmMode } from './types.ts'

/**
 * Build the `/swarm` command.
 * @param runtime - services, store, and configuration.
 * @returns the command definition registered when a command surface exists.
 */
export function createSwarmCommand(runtime: SwarmRuntime): CommandDefinition {
  return {
    name: 'swarm',
    description: 'Start a swarm: a coordinator splits the task across named members that coordinate on a shared board',
    input: { hint: '<task> | survey <task> | status | stop | approve <planId>' },
    async handler({ agent, rawInput, signal }) {
      const { mode, body } = parseRequest(rawInput.trim())
      const request = body

      if (request === '' || request === 'help') {
        // The same resolution `status` and `stop` use: a board restored from
        // disk belongs to this conversation even when the store lost it.
        return { kind: 'success', text: usage(runtime, await resolveSwarm(runtime, agent)) }
      }
      if (request === 'status') {
        const swarm = await resolveSwarm(runtime, agent)
        if (swarm === undefined) return { kind: 'success', text: 'No swarm in this conversation.' }
        const report = await memberActivity(runtime, swarm)
        const plan = planStatusLine(swarm)
        return { kind: 'success', text: formatStatus(swarm, plan === undefined ? report : { ...report, plan }) }
      }
      if (request === 'stop') {
        const swarm = await resolveSwarm(runtime, agent)
        if (swarm === undefined) return { kind: 'success', text: 'No swarm in this conversation.' }
        if (swarm.closed) return { kind: 'success', text: `Swarm "${swarm.title}" is already stopped.` }
        return { kind: 'success', text: stopText(swarm, await stopSwarm(runtime, swarm, { kind: 'ancestor', agent })) }
      }
      if (request === 'approve' || request.startsWith('approve ')) {
        const swarm = await resolveSwarm(runtime, agent)
        if (swarm === undefined) return { kind: 'success', text: 'No swarm in this conversation.' }
        if (swarm.closed) return { kind: 'success', text: `Swarm "${swarm.title}" is already stopped.` }
        const planId = Number.parseInt(request.slice('approve'.length).trim(), 10)
        if (!Number.isInteger(planId)) {
          return {
            kind: 'error',
            text: 'Use `/swarm approve <planId>` with the plan number `/swarm status` shows.',
          }
        }
        try {
          return { kind: 'success', text: await approvePlan(runtime, swarm, agent, planId, signal) }
        } catch (error) {
          return { kind: 'error', text: `Could not approve plan #${planId}: ${errorText(error)}` }
        }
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
      if (runtime.config.gate === 'plan' && !runtime.config.auditor) {
        return {
          kind: 'error',
          text: 'The plan gate needs an auditor to judge plans: set `auditor: true`, or turn `gate` off.',
        }
      }

      const title = titleFromTask(request)
      const swarm = runtime.store.create({
        title,
        task: request,
        mode,
        coordinatorId: agent.id,
        provider: runtime.config.provider,
      })
      // A started swarm is durable before its coordinator is instructed: a
      // restart then finds the swarm the conversation was told about.
      await persistSwarm(runtime, swarm)
      // The auditor starts before the coordinator is told anything, so it is a
      // member of the swarm by the time the first assignment is announced, and
      // its name is on the board when the coordinator reads its instructions.
      const auditor: AuditorStart = runtime.config.auditor
        ? await startSwarmAuditor(runtime, swarm, agent, signal)
        : {}
      // The gate rests on the auditor: with none, every plan would be refused as
      // AUDITOR_OFFLINE and no member could ever start, so the swarm is closed
      // here instead of accepting a task it cannot run.
      if (runtime.config.gate === 'plan' && auditor.member === undefined) {
        runtime.store.close(swarm)
        await persistSwarm(runtime, swarm)
        return {
          kind: 'error',
          text: 'Could not start the swarm: the plan gate needs an auditor to judge plans and none started '
            + `(${auditor.problem ?? 'unknown reason'}).`,
        }
      }
      try {
        agent.steer(swarmMessage(
          coordinatorBrief({
            title,
            task: request,
            mode,
            maxMembers: runtime.config.maxMembers,
            provider: runtime.config.provider,
            ...(auditor.member === undefined ? {} : { auditor: auditor.member.name }),
            ...(runtime.config.gate === 'plan'
              ? {
                  gate: {
                    maxObjections: runtime.config.maxObjections,
                    approvalAuthority: runtime.config.approvalAuthority,
                  },
                }
              : {}),
          }),
          { form: 'instructions' },
        ))
      } catch (error) {
        // The coordinator never received its instructions, so the auditor the
        // start already running has no swarm to audit.
        if (auditor.member !== undefined) {
          await stopMember(runtime, swarm, auditor.member, { kind: 'ancestor', agent })
        }
        runtime.store.close(swarm)
        await persistSwarm(runtime, swarm)
        logWarn(runtime, 'could not submit the coordinator instructions', error)
        return { kind: 'error', text: `Could not start the swarm: ${errorText(error)}` }
      }
      // A started swarm revives this conversation, so a previous `/swarm stop`
      // must not keep blocking recovery for the same root. A failed start
      // leaves the marker in place, because nothing was revived.
      clearStoppedRoot(agent.id)
      const audit = describeAuditor(runtime, auditor)
      const survey = mode === 'survey'
      return {
        kind: 'success',
        text: `Swarm "${title}" started${survey ? ' in survey mode' : ''}.${audit === '' ? '' : ` ${audit}`} `
          + (survey
            ? 'Every member gets its own concept, the members vote, and the coordinator applies the tally; use /swarm status to watch it and /swarm stop to end it.'
            : 'The coordinator now splits the task into named members on a shared board; use /swarm status to watch it and /swarm stop to end it.'),
      }
    },
  }
}

/** One `/swarm` request: the mode it names and the request the rest acts on. */
interface SwarmRequest {
  readonly mode: SwarmMode
  /** The request after the mode word, or the whole input when it names none. */
  readonly body: string
}

/**
 * Split the mode word off one `/swarm` request.
 *
 * `survey` as the first word selects the survey mode. A task that begins with
 * that word therefore cannot be started unchanged: the word is the documented
 * way to name the mode, so it is read as one.
 * @param input - the command's trimmed input.
 * @returns the mode and the request the command acts on.
 */
function parseRequest(input: string): SwarmRequest {
  if (input === 'survey') return { mode: 'survey', body: '' }
  if (input.startsWith('survey ')) return { mode: 'survey', body: input.slice('survey'.length).trim() }
  return { mode: 'work', body: input }
}

/**
 * What the command says about the auditor it started, or did not.
 * @param runtime - services, store, and configuration.
 * @param auditor - the start result.
 * @returns one sentence, empty when the deployment turned auditors off.
 */
function describeAuditor(runtime: SwarmRuntime, auditor: AuditorStart): string {
  if (auditor.member !== undefined) {
    return `@${auditor.member.name} audits the split against the user's request.`
  }
  if (!runtime.config.auditor) return ''
  return `No auditor started (${auditor.problem ?? 'unknown reason'}), so the split is unaudited.`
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
    'Swarm: one coordinator runs a task across named members that coordinate on a shared board.',
    '',
    '- `/swarm <task>` starts a swarm for this conversation: the coordinator divides the work.',
    '- `/swarm survey <task>` starts a survey swarm: every member gets its own concept, the members vote, and the coordinator applies the tally.',
    '- `/swarm status` shows members, activity, and the newest post.',
    '- `/swarm stop` stops every member and ends the swarm.',
    '- `/swarm survey` with no task, and `/swarm survey status` and `/swarm survey stop`, mean the same as the plain forms.',
    ...(runtime.config.gate === 'plan'
      ? [
          '- `/swarm approve <planId>` approves the pending plan on your authority, without stopping the swarm.',
          '',
          'The plan gate is on: the coordinator submits a plan with the exact member briefs, the auditor answers it, and no member starts until the plan is approved.',
        ]
      : []),
    '',
    `Members run on the "${runtime.config.provider}" subagent provider, at most ${runtime.config.maxMembers} at once.`,
  ]
  if (existing !== undefined) {
    lines.push('', `This conversation owns swarm "${existing.title}"${existing.closed ? ' (stopped)' : ''}.`)
  }
  return lines.join('\n')
}
