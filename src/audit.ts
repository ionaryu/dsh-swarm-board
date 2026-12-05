/**
 * The auditor: the member that reports on the coordinator instead of the work.
 *
 * The runtime starts one with every swarm and wakes it whenever a member joins,
 * so the coordinator's split is judged by a session that was never asked to
 * agree with it. The auditor has no veto — its verdict is a board post — which
 * keeps the coordinator's turn unblocked and the decision with the user.
 * @module dsh-swarm-board/audit
 */

import type { Agent } from '@deepseek-ai/dsh-agent'
import { deliverPost } from './deliver.ts'
import { startMember, takenNames } from './member.ts'
import { clip } from './prompt.ts'
import {
  auditorOf,
  errorText,
  liveMembers,
  logWarn,
  persistSwarm,
  type SwarmRuntime,
} from './runtime.ts'
import type { BoardPost, Swarm, SwarmMember } from './types.ts'

/**
 * The brief every auditor starts with.
 *
 * It is fixed text rather than something the coordinator writes: an auditor
 * whose standards were drafted by the member it audits would inherit the very
 * misreading it exists to catch.
 */
export const AUDITOR_BRIEF =
  'Hold the user\'s request as the standard. Restate it before work starts, then judge every assignment the '
  + 'coordinator announces: does it serve what the user asked for, and does it add anything the user did not ask '
  + 'for? Report on the board only. Do not do the work, and do not add or remove members.'

/**
 * The text of one audit wake: the assignment just announced, and the split it
 * belongs to.
 * @param swarm - the swarm, read for its roster.
 * @param joined - the member whose assignment the coordinator just announced.
 * @param maxChars - longest text one board post may carry.
 * @returns the post text, within the post limit.
 */
export function auditWakeText(swarm: Swarm, joined: SwarmMember, maxChars: number): string {
  const roster = liveMembers(swarm)
    .map(member => `@${member.name} (${member.role})`)
    .join(', ')
  const instruction = 'Post one line: `AUDIT: pass @<who>`, or '
    + '`AUDIT: object @<who> — <what diverges> | request: <the words it relies on> | fix: <one line>`. '
    + `<who> is @${joined.name} when you judge this assignment. Do not do the work.`
  // The assignment has to fit beside the roster and the instruction, because a
  // board post is what the auditor reads and this text is stored as one.
  const budget = Math.max(120, maxChars - roster.length - instruction.length - 80)
  return clip([
    `Assignment announced: @${joined.name} (${joined.role}) — ${clip(joined.brief, budget)}`,
    `Split now: ${roster}`,
    instruction,
  ].join('\n'), maxChars)
}

/**
 * Wake the swarm's auditor with the assignment that was just announced.
 *
 * The wake is a board post from `swarm`, so the assignment and the verdict sit
 * in the same history a reader sees; delivery reaches the auditor alone. A
 * swarm without a live auditor wakes nobody, and so does the auditor's own
 * arrival — there is no split to judge yet.
 * @param runtime - services, store, and configuration.
 * @param swarm - the swarm the assignment belongs to.
 * @param joined - the member that just joined.
 * @param sender - the agent whose call announced the assignment.
 * @param signal - cancellation forwarded to the send.
 * @returns the stored wake post, or undefined when nobody was woken.
 */
export async function wakeAuditor(
  runtime: SwarmRuntime,
  swarm: Swarm,
  joined: SwarmMember,
  sender: Agent,
  signal: AbortSignal,
): Promise<BoardPost | undefined> {
  const auditor = auditorOf(swarm)
  if (auditor === undefined || auditor.name === joined.name) return undefined
  const post = runtime.store.append(swarm, {
    from: 'swarm',
    to: [auditor.name],
    text: auditWakeText(swarm, joined, runtime.config.maxPostChars),
    time: runtime.store.now(),
  })
  const delivery = await deliverPost(runtime, swarm, post, sender, signal)
  const stored = runtime.store.setDelivery(swarm, post, delivery)
  await persistSwarm(runtime, swarm)
  return stored
}

/** What starting the swarm's auditor reported. */
export interface AuditorStart {
  /** The auditor, when it started. */
  readonly member?: SwarmMember
  /** Why the swarm runs without one, when it does. */
  readonly problem?: string
}

/**
 * Start the auditor a swarm runs with.
 *
 * The coordinator is not asked to add it: a coordinator that misreads the task
 * is exactly the one that would skip the check. A swarm with a single member
 * slot gets none, and a failed start is reported rather than thrown, because
 * the swarm can still run without an auditor.
 * @param runtime - services, store, and configuration.
 * @param swarm - the freshly created swarm.
 * @param coordinator - the conversation that coordinates it.
 * @param signal - cancellation of the start.
 * @returns the started member, or the reason there is none.
 */
export async function startSwarmAuditor(
  runtime: SwarmRuntime,
  swarm: Swarm,
  coordinator: Agent,
  signal: AbortSignal,
): Promise<AuditorStart> {
  if (runtime.config.maxMembers < 2) {
    return {
      problem: `maxMembers is ${runtime.config.maxMembers}, so an auditor would leave no slot for the work`,
    }
  }
  try {
    const member = await startMember(runtime, {
      swarm,
      coordinator,
      name: await auditorName(runtime, swarm),
      role: 'auditor',
      brief: AUDITOR_BRIEF,
      signal,
    })
    return { member }
  } catch (error) {
    logWarn(runtime, 'could not start the auditor', error)
    return { problem: errorText(error) }
  }
}

/**
 * Pick the first free name for an auditor.
 *
 * The catalog is append-only, so a name an earlier swarm of this conversation
 * used stays taken and replacement work needs a different one.
 * @param runtime - services, store, and configuration.
 * @param swarm - the swarm the auditor joins.
 * @returns the first name no direct child of this conversation holds.
 * @throws when every candidate name is taken.
 */
async function auditorName(runtime: SwarmRuntime, swarm: Swarm): Promise<string> {
  const taken = await takenNames(runtime, swarm.coordinatorId)
  for (let attempt = 1; attempt <= 20; attempt += 1) {
    const name = attempt === 1 ? 'auditor' : `auditor-${attempt}`
    if (!taken.has(name)) return name
  }
  throw new Error('every auditor name this conversation could use is already taken in the subagent catalog')
}
