/**
 * The plan gate: a swarm grows only from a plan the auditor blessed.
 *
 * The coordinator submits the exact briefs it wants to run; the runtime posts
 * the plan, wakes the auditor with the full text, and waits without blocking.
 * The auditor answers with `swarm_verdict`, which flips the plan to approved or
 * objected and wakes the coordinator. Every wait has a nudge and a hard cap, and
 * every outcome is a board post, so a silent auditor costs time rather than
 * leaving the swarm wedged.
 * @module dsh-swarm-board/gate
 */

import type { Agent } from '@deepseek-ai/dsh-agent'
import { deliverPost, sendDirect } from './deliver.ts'
import { takenNames } from './member.ts'
import { swarmMessage } from './message.ts'
import { COORDINATOR_NAME } from './mentions.ts'
import { clip } from './prompt.ts'
import {
  auditorOf,
  logWarn,
  memberActivity,
  persistSwarm,
  type SwarmRuntime,
} from './runtime.ts'
import type {
  BoardPost,
  GateTimers,
  MemberRole,
  PlanAssignment,
  PlanVerdict,
  Swarm,
  SwarmPlan,
} from './types.ts'

/** Longest plan text one wake to the auditor carries. */
const WAKE_MAX_CHARS = 12_000

/** Longest `basis` a plan or a verdict may carry. */
export const BASIS_MAX_CHARS = 1_000

/**
 * The timers one swarm has scheduled, split by what they wait on.
 *
 * The nudge chain and the hard cap are kept apart because a plan the auditor
 * already answered stops needing the first while the second still bounds the
 * wait: dropping both would let a passed plan wait forever, and keeping both
 * keeps asking an auditor that has nothing left to say.
 */
interface ScheduledTimers {
  /** Handles of the idle-nudge chain, already-fired ones included. */
  readonly nudges: unknown[]
  /** Handle of the hard cap, when one is scheduled. */
  cap?: unknown
}

/** Handles of the timers one swarm has scheduled. */
const TIMERS = new WeakMap<Swarm, ScheduledTimers>()

/** The process clock, used when a runtime supplies no seam. */
const GLOBAL_TIMERS: GateTimers = {
  setTimeout: (callback, ms) => setTimeout(callback, ms),
  clearTimeout: (handle) => { clearTimeout(handle as ReturnType<typeof setTimeout>) },
}

/** One assignment as the coordinator proposes it. */
export interface PlanDraftAssignment {
  readonly id: string
  readonly name: string
  readonly role: MemberRole
  readonly brief: string
}

/** One plan as the coordinator proposes it. */
export interface PlanDraft {
  readonly assignments: readonly PlanDraftAssignment[]
  readonly basis: string
}

/** The result of submitting a plan. */
export interface PlanSubmission {
  readonly plan: SwarmPlan
  /** Text the tool returns to the coordinator. */
  readonly text: string
}

/**
 * Check one proposed plan against what the swarm can run.
 * @param swarm - the swarm the plan would govern.
 * @param draft - the proposed assignments and basis.
 * @param runtime - services, store, and configuration.
 * @returns the problem, or undefined when the plan may be submitted.
 */
export function planProblem(swarm: Swarm, draft: PlanDraft, runtime: SwarmRuntime): string | undefined {
  const { config } = runtime
  if (draft.assignments.length === 0) return 'a plan needs at least one assignment'
  // A gated swarm always runs an auditor, whether it has started yet or not,
  // so its slot is reserved before the plan is submitted.
  const audited = config.auditor || auditorOf(swarm) !== undefined
  const slots = Math.max(1, config.maxMembers - (audited ? 1 : 0))
  if (draft.assignments.length > slots) {
    return `a plan may hold at most ${slots} assignments here (maxMembers ${config.maxMembers}, the auditor takes one slot)`
  }
  if (draft.basis.trim() === '') return 'basis must quote the part of the user\'s request this plan serves'
  if (draft.basis.length > BASIS_MAX_CHARS) return `basis is longer than ${BASIS_MAX_CHARS} characters`
  const ids = new Set<string>()
  const names = new Set<string>()
  for (const assignment of draft.assignments) {
    if (!/^[a-z][a-z0-9-]{0,31}$/.test(assignment.id)) {
      return `assignment id "${assignment.id}" must start with a lowercase letter and use only lowercase letters, digits or "-" (at most 32 characters)`
    }
    if (ids.has(assignment.id)) return `assignment id "${assignment.id}" appears twice`
    ids.add(assignment.id)
    if (names.has(assignment.name)) return `@${assignment.name} appears twice in one plan`
    names.add(assignment.name)
    if (swarm.members.has(assignment.name)) {
      return `@${assignment.name} is already a member of this swarm; each assignment starts a fresh member in a new context — give new work a new name`
    }
    if (assignment.role === 'auditor') return 'an auditor cannot be planned; the runtime starts it'
    if (assignment.brief.trim() === '') return `assignment ${assignment.id} needs a brief`
    if (assignment.brief.length > config.maxBriefChars) {
      return `assignment ${assignment.id} brief is longer than ${config.maxBriefChars} characters`
    }
  }
  return undefined
}

/**
 * Cancel every timer this swarm scheduled.
 * @param swarm - the swarm whose gate timers are cleared.
 */
export function clearGateTimers(swarm: Swarm): void {
  const scheduled = TIMERS.get(swarm)
  if (scheduled === undefined) return
  TIMERS.delete(swarm)
  for (const handle of scheduled.nudges) GLOBAL_TIMERS.clearTimeout(handle)
  if (scheduled.cap !== undefined) GLOBAL_TIMERS.clearTimeout(scheduled.cap)
}

/**
 * Cancel the idle nudges and leave the hard cap running.
 *
 * A plan the auditor already answered has nothing left to nudge: the only wait
 * still worth timing out is the one for the user.
 * @param swarm - the swarm whose nudge chain is cleared.
 */
function clearNudgeTimers(swarm: Swarm): void {
  const scheduled = TIMERS.get(swarm)
  if (scheduled === undefined) return
  for (const handle of scheduled.nudges) GLOBAL_TIMERS.clearTimeout(handle)
  scheduled.nudges.length = 0
}

/**
 * Submit one plan and wake the auditor with its full text.
 *
 * The return is immediate: the coordinator ends its turn and the verdict wakes
 * it, so no tool call waits on another agent.
 * @param runtime - services, store, and configuration.
 * @param swarm - the swarm the plan governs.
 * @param coordinator - the agent submitting it.
 * @param draft - the proposed assignments and basis.
 * @param signal - cancellation of the calls this makes.
 * @returns the stored plan and the text the tool returns.
 * @throws when the plan is malformed or another plan is already submitted.
 */
export async function submitPlan(
  runtime: SwarmRuntime,
  swarm: Swarm,
  coordinator: Agent,
  draft: PlanDraft,
  signal: AbortSignal,
): Promise<PlanSubmission> {
  if (auditorOf(swarm) === undefined) {
    // Fail fast rather than park a plan nobody can judge until the hard cap.
    throw new Error(
      'AUDITOR_OFFLINE: the swarm has no auditor to judge a plan; /swarm stop and start again',
    )
  }
  if (swarm.plan?.state === 'submitted') {
    throw new Error(`PLAN_PENDING: plan #${swarm.plan.planId} is still awaiting the auditor`)
  }
  const problem = planProblem(swarm, draft, runtime)
  if (problem !== undefined) throw new Error(`plan refused: ${problem}`)
  // Every assignment starts its own member, and a member starts once. A name
  // the conversation's catalog already holds (a live member, a removed one,
  // or one from an earlier swarm here) can never start a fresh session, so
  // refuse it now instead of approving a plan whose assignment cannot start.
  const taken = await takenNames(runtime, swarm.coordinatorId)
  for (const assignment of draft.assignments) {
    if (taken.has(assignment.name)) {
      throw new Error(
        `plan refused: @${assignment.name} is already carried by a subagent in this conversation's tree; `
        + 'each assignment starts a fresh member in a new context — give new work a new name',
      )
    }
  }

  const plan: SwarmPlan = {
    planId: (swarm.plan?.planId ?? 0) + 1,
    state: 'submitted',
    basis: draft.basis.trim(),
    assignments: draft.assignments.map(assignment => ({
      id: assignment.id,
      name: assignment.name,
      role: assignment.role,
      brief: assignment.brief,
      status: 'pending' as const,
    })),
    // Objections are counted across revisions of the plan, not per plan id:
    // an objected plan is revised by a new submission, and a pushback that is
    // never resolved is what escalates.
    objections: swarm.plan?.objections ?? 0,
    submittedAt: runtime.store.now(),
    nudges: 0,
  }
  swarm.plan = plan

  const stored = appendPost(runtime, swarm, {
    from: COORDINATOR_NAME,
    to: [],
    text: clip(`PLAN #${plan.planId}\n${planBody(plan)}\nBasis: ${plan.basis}`, runtime.config.maxPostChars),
  })
  await persistSwarm(runtime, swarm)

  await wakeAuditorWithPlan(runtime, swarm, coordinator, plan, signal)
  schedule(runtime, swarm, coordinator)
  void stored

  return {
    plan,
    text: `Plan #${plan.planId} submitted (${plan.assignments.map(a => a.id).join(', ')}). `
      + 'End your turn: the verdict wakes you.',
  }
}

/**
 * Apply one auditor verdict, waking the coordinator with the outcome.
 * @param runtime - services, store, and configuration.
 * @param swarm - the swarm the plan belongs to.
 * @param auditor - the member answering.
 * @param input - the verdict as the tool received it.
 * @param signal - cancellation of the calls this makes.
 * @returns the text the verdict tool returns.
 * @throws when the verdict does not answer the live plan.
 */
export async function applyVerdict(
  runtime: SwarmRuntime,
  swarm: Swarm,
  auditor: Agent,
  input: {
    readonly planId: number
    readonly verdict: 'pass' | 'object'
    readonly basis: string
    readonly reason?: string
    readonly fix?: string
  },
  signal: AbortSignal,
): Promise<string> {
  const plan = swarm.plan
  if (plan === undefined) throw new Error('NO_PLAN: no plan is waiting for a verdict')
  if (plan.planId !== input.planId) {
    throw new Error(
      `PLAN_SUPERSEDED: plan #${input.planId} is no longer live (the current plan is #${plan.planId})`,
    )
  }
  if (plan.state !== 'submitted') {
    throw new Error(`PLAN_NOT_PENDING: plan #${plan.planId} is already ${plan.state}`)
  }
  // Under `user` authority a pass leaves the plan submitted so the user can
  // approve it, which is not an invitation to answer it a second time: one plan
  // carries one verdict. Revising is a new submission, with its own plan id.
  if (plan.verdict !== undefined) {
    throw new Error(
      `PLAN_NOT_PENDING: plan #${plan.planId} was already answered (${plan.verdict.verdict}); `
      + 'submit a revised plan with swarm_plan, or approve this one with /swarm approve',
    )
  }
  const basis = input.basis.trim()
  if (basis === '') throw new Error('BASIS_REQUIRED: quote the part of the request the verdict rests on')
  if (input.verdict === 'object' && (input.reason === undefined || input.fix === undefined)) {
    throw new Error('an objection needs both reason (what diverges) and fix (the smallest correction)')
  }

  const by = memberNameOf(swarm, auditor.id) ?? 'auditor'
  const verdict: PlanVerdict = {
    verdict: input.verdict,
    basis,
    at: runtime.store.now(),
    by,
    ...(input.reason === undefined ? {} : { reason: input.reason }),
    ...(input.fix === undefined ? {} : { fix: input.fix }),
  }
  plan.verdict = verdict

  if (input.verdict === 'pass') {
    if (runtime.config.approvalAuthority === 'user') {
      // The auditor recommends; only the user approves. The plan stays submitted
      // so it is still startable by `/swarm approve`, but the auditor has
      // answered and must not be nudged for a verdict it already gave. The hard
      // cap keeps running, so a plan nobody answers still fails rather than
      // parking the swarm forever, and it reports the real reason by then.
      plan.state = 'submitted'
      clearNudgeTimers(swarm)
    } else {
      plan.state = 'approved'
      plan.objections = 0
      clearGateTimers(swarm)
    }
  } else {
    clearGateTimers(swarm)
    plan.objections += 1
    const overLimit = plan.objections >= runtime.config.maxObjections
    // A deployment that runs without a human fails the plan instead of parking
    // it for an approval nobody will give.
    const failFast = overLimit && runtime.config.escalationPolicy === 'fail-fast'
    plan.state = failFast ? 'unavailable' : overLimit ? 'escalated' : 'objected'
    if (failFast) {
      plan.unavailable = `escalated after ${plan.objections} objections; this deployment fails fast`
    }
  }

  const line = input.verdict === 'pass'
    ? `AUDIT: pass @plan#${plan.planId} — ${clip(basis, 200)}`
    : `AUDIT: object @plan#${plan.planId} — ${clip(verdict.reason ?? '', 400)} | basis: ${clip(basis, 200)} | fix: ${clip(verdict.fix ?? '', 200)}`
  await postAndDeliver(runtime, swarm, auditor, 'swarm', [COORDINATOR_NAME], line, signal)
  await persistSwarm(runtime, swarm)

  if (plan.state === 'approved') {
    return `Plan #${plan.planId} approved. Add ${plan.assignments.map(a => a.id).join(', ')} with swarm_add_member.`
  }
  if (input.verdict === 'pass' && runtime.config.approvalAuthority === 'user') {
    return `Plan #${plan.planId} passed the auditor and is waiting for the user: they approve it with `
      + `/swarm approve ${plan.planId}. Nothing starts until they do.`
  }
  if (plan.state === 'escalated') {
    await escalate(runtime, swarm, auditor)
    return `Plan #${plan.planId} objected ${plan.objections} times, so it is escalated to the user. `
      + 'Wait for the user to approve or revise it.'
  }
  if (plan.state === 'unavailable') {
    return `Plan #${plan.planId} objected ${plan.objections} times and this deployment fails fast, so it is unavailable. `
      + 'Stop and report what the user has to decide.'
  }
  return `Plan #${plan.planId} objected: ${verdict.reason ?? ''} Fix: ${verdict.fix ?? ''} `
    + 'Submit a revised plan with swarm_plan.'
}

/**
 * Approve the live plan on the user's authority.
 * @param runtime - services, store, and configuration.
 * @param swarm - the swarm whose plan is approved.
 * @param caller - the agent the command ran on.
 * @param planId - the plan the user named.
 * @param signal - cancellation of the calls this makes.
 * @returns the command text.
 * @throws when no plan matches.
 */
export async function approvePlan(
  runtime: SwarmRuntime,
  swarm: Swarm,
  caller: Agent,
  planId: number,
  signal: AbortSignal,
): Promise<string> {
  const plan = swarm.plan
  if (plan === undefined) throw new Error('no plan is waiting for approval')
  if (runtime.config.approvalAuthority === 'auditor') {
    throw new Error(
      'this swarm approves plans by the auditor alone (`approvalAuthority: auditor`); the user cannot override it',
    )
  }
  if (plan.planId !== planId) throw new Error(`plan #${planId} is not the live plan (it is #${plan.planId})`)
  if (plan.state === 'approved') return `Plan #${planId} is already approved.`
  plan.state = 'approved'
  plan.unavailable = undefined
  clearGateTimers(swarm)
  appendPost(runtime, swarm, {
    from: 'swarm',
    to: [],
    text: `plan #${plan.planId} approved by the user`,
    notice: true,
  })
  await persistSwarm(runtime, swarm)
  notifyCoordinator(runtime, swarm, caller, `The user approved plan #${plan.planId}. `
    + `Add ${plan.assignments.filter(a => a.status === 'pending').map(a => a.id).join(', ')} with swarm_add_member.`)
  void signal
  return `Plan #${planId} approved by the user; the coordinator was told to add its members.`
}

/**
 * Resolve one approved assignment for a member start.
 * @param swarm - the swarm the plan governs.
 * @param planId - the plan the caller names.
 * @param assignmentId - the assignment the caller names.
 * @returns the assignment to start.
 * @throws when the plan is not approved or the assignment is unusable.
 */
export function takeAssignment(swarm: Swarm, planId: number, assignmentId: string): PlanAssignment {
  const plan = swarm.plan
  if (plan === undefined) throw new Error('PLAN_NOT_APPROVED: submit a plan with swarm_plan first')
  if (plan.planId !== planId) {
    throw new Error(`PLAN_MISMATCH: plan #${planId} was superseded by #${plan.planId}`)
  }
  if (plan.state !== 'approved') {
    throw new Error(`PLAN_NOT_APPROVED: plan #${planId} is ${plan.state}, not approved`)
  }
  const assignment = plan.assignments.find(entry => entry.id === assignmentId)
  if (assignment === undefined) {
    throw new Error(`PLAN_MISMATCH: "${assignmentId}" is not in plan #${planId}`)
  }
  if (assignment.status !== 'pending') {
    throw new Error(`ASSIGNMENT_CONSUMED: "${assignmentId}" is already ${assignment.status}; re-submit the plan to run it again`)
  }
  return assignment
}

/**
 * Record that one assignment now has a member.
 * @param swarm - the swarm the plan governs.
 * @param assignmentId - the assignment that started.
 */
export function markSpawned(swarm: Swarm, assignmentId: string): void {
  closeOrOpen(swarm, assignmentId, 'spawned')
}

/**
 * Record that the member of one assignment was removed.
 * @param swarm - the swarm the plan governs.
 * @param name - the member name that left.
 */
export function closeAssignment(swarm: Swarm, name: string): void {
  const plan = swarm.plan
  if (plan === undefined) return
  for (const assignment of plan.assignments) {
    if (assignment.name === name && assignment.status === 'spawned') assignment.status = 'closed'
  }
}

/**
 * One line describing the plan for status views.
 * @param swarm - the swarm to describe.
 * @returns the line, or undefined when the swarm has no plan.
 */
export function planStatusLine(swarm: Swarm): string | undefined {
  const plan = swarm.plan
  if (plan === undefined) return undefined
  const counts = countAssignments(plan)
  const where = `plan #${plan.planId}: ${plan.state} (${counts})`
  if (plan.state === 'objected') return `${where} — ${clip(plan.verdict?.fix ?? plan.verdict?.reason ?? '', 200)}`
  if (plan.state === 'unavailable') return `${where} — ${clip(plan.unavailable ?? '', 200)}`
  if (plan.state === 'submitted') {
    // A pass under `user` authority is already on the board, so naming the
    // auditor as the one being waited on sends the reader to the wrong place.
    if (plan.verdict?.verdict === 'pass') {
      return `${where} — passed by @${plan.verdict.by}, waiting for the user`
    }
    // The auditor holds a member's name, which a replacement auditor changes:
    // spelling it out keeps the line naming somebody who is on the roster.
    const auditor = auditorOf(swarm)?.name ?? 'auditor'
    const nudged = plan.nudges > 0 ? ` (${plan.nudges} nudge${plan.nudges === 1 ? '' : 's'})` : ''
    return `${where} — awaiting @${auditor}${nudged}`
  }
  if (plan.state === 'escalated') return `${where} — escalated to the user`
  return where
}

/** One plan as the wake and the board describe it. */
function planBody(plan: SwarmPlan): string {
  return plan.assignments
    .map(assignment => `- ${assignment.id} @${assignment.name} (${assignment.role}): ${assignment.brief}`)
    .join('\n')
}

/** Count assignments by status, as status views print them. */
function countAssignments(plan: SwarmPlan): string {
  const pending = plan.assignments.filter(entry => entry.status === 'pending').length
  const spawned = plan.assignments.filter(entry => entry.status === 'spawned').length
  const closed = plan.assignments.filter(entry => entry.status === 'closed').length
  const parts: string[] = []
  if (spawned > 0) parts.push(`${spawned} spawned`)
  if (pending > 0) parts.push(`${pending} pending`)
  if (closed > 0) parts.push(`${closed} closed`)
  return parts.length === 0 ? 'no assignments' : parts.join(', ')
}

/**
 * Wake the auditor with the whole plan, not just a summary.
 *
 * The board post is bounded, so the full briefs travel in the wake message:
 * the auditor has to approve the brief text, not a digest of it.
 */
async function wakeAuditorWithPlan(
  runtime: SwarmRuntime,
  swarm: Swarm,
  coordinator: Agent,
  plan: SwarmPlan,
  signal: AbortSignal,
): Promise<void> {
  const auditor = auditorOf(swarm)
  if (auditor === undefined) {
    await markUnavailable(runtime, swarm, 'the swarm has no auditor to judge the plan', coordinator)
    return
  }
  const text = clip([
    `Plan #${plan.planId} is submitted for approval.`,
    planBody(plan),
    `Basis: ${plan.basis}`,
    'Answer with swarm_verdict: pass, or object with the user words it violates and the smallest fix.',
  ].join('\n'), WAKE_MAX_CHARS)
  const result = await sendDirect(runtime, swarm, auditor.name, text, coordinator, signal)
  if (!result.ok) {
    logWarn(runtime, `could not wake @${auditor.name} with plan #${plan.planId}`, result.reason ?? 'delivery refused')
  }
}

/**
 * Schedule the idle nudge and the hard cap for one submitted plan.
 * @param runtime - services, store, and configuration.
 * @param swarm - the swarm whose plan is pending.
 * @param coordinator - the agent the nudge messages are sent from.
 */
function schedule(runtime: SwarmRuntime, swarm: Swarm, coordinator: Agent): void {
  clearGateTimers(swarm)
  const timers = runtime.timers ?? GLOBAL_TIMERS
  const scheduled: ScheduledTimers = { nudges: [] }
  scheduled.nudges.push(timers.setTimeout(() => {
    void runNudge(runtime, swarm, coordinator, timers).catch(error => {
      logWarn(runtime, 'plan nudge failed', error)
    })
  }, runtime.config.verdictIdleNudgeMs))
  scheduled.cap = timers.setTimeout(() => {
    void runHardCap(runtime, swarm, coordinator).catch(error => {
      logWarn(runtime, 'plan timeout failed', error)
    })
  }, runtime.config.approvalTimeoutMs)
  TIMERS.set(swarm, scheduled)
}

/**
 * Nudge an idle auditor, or fail the plan when the nudges are spent.
 * @param runtime - services, store, and configuration.
 * @param swarm - the swarm whose plan is pending.
 * @param coordinator - the agent the nudge is sent from.
 * @param timers - the timer seam the next nudge is scheduled on.
 */
async function runNudge(
  runtime: SwarmRuntime,
  swarm: Swarm,
  coordinator: Agent,
  timers: GateTimers,
): Promise<void> {
  const plan = swarm.plan
  if (plan === undefined || plan.state !== 'submitted' || swarm.closed) return
  // An answered plan has nobody left to nudge: only the hard cap can still act
  // on it. A nudge already in flight when the verdict landed lands here.
  if (plan.verdict !== undefined) return
  const auditor = auditorOf(swarm)
  if (auditor === undefined) {
    await markUnavailable(runtime, swarm, 'the auditor is gone', coordinator)
    return
  }
  const activity = (await memberActivity(runtime, swarm)).activity.get(auditor.sessionId)
  if (activity === 'running') {
    // Still working: check again rather than nudge a busy auditor.
    scheduleNudge(runtime, swarm, coordinator, timers)
    return
  }
  if (plan.nudges >= runtime.config.verdictNudges) {
    await markUnavailable(runtime, swarm, `no verdict after ${plan.nudges} nudge${plan.nudges === 1 ? '' : 's'}`, coordinator)
    return
  }
  plan.nudges += 1
  await sendDirect(
    runtime,
    swarm,
    auditor.name,
    `Plan #${plan.planId} is still waiting. Call swarm_verdict for plan #${plan.planId}; nothing can start until it is answered.`,
    coordinator,
    new AbortController().signal,
  )
  // The next check is what concludes exhaustion, so it is always scheduled
  // while the plan is still waiting.
  scheduleNudge(runtime, swarm, coordinator, timers)
}

/**
 * Schedule one more idle check, keeping the hard cap already scheduled.
 * @param runtime - services, store, and configuration.
 * @param swarm - the swarm whose plan is pending.
 * @param coordinator - the agent the nudge is sent from.
 * @param timers - the timer seam to schedule on.
 */
function scheduleNudge(
  runtime: SwarmRuntime,
  swarm: Swarm,
  coordinator: Agent,
  timers: GateTimers,
): void {
  const handle = timers.setTimeout(() => {
    void runNudge(runtime, swarm, coordinator, timers).catch((error: unknown) => {
      logWarn(runtime, 'plan nudge failed', error)
    })
  }, runtime.config.verdictIdleNudgeMs)
  const scheduled = TIMERS.get(swarm)
  if (scheduled === undefined) TIMERS.set(swarm, { nudges: [handle] })
  else scheduled.nudges.push(handle)
}

/**
 * Fail a plan that outlived the hard cap.
 * @param runtime - services, store, and configuration.
 * @param swarm - the swarm whose plan is pending.
 * @param coordinator - the agent to notify.
 */
async function runHardCap(runtime: SwarmRuntime, swarm: Swarm, coordinator: Agent): Promise<void> {
  const plan = swarm.plan
  if (plan === undefined || plan.state !== 'submitted' || swarm.closed) return
  // A plan the auditor already passed is waiting on the user, not on a verdict,
  // and the record has to say which: "no verdict" would deny the one that exists.
  const waited = `${runtime.config.approvalTimeoutMs}ms`
  await markUnavailable(
    runtime,
    swarm,
    plan.verdict === undefined
      ? `no verdict within ${waited}`
      : `the auditor passed it and no approval arrived within ${waited}`,
    coordinator,
  )
}

/**
 * Move the live plan to unavailable and tell the coordinator what to do next.
 * @param runtime - services, store, and configuration.
 * @param swarm - the swarm whose plan fails.
 * @param reason - why it cannot be judged.
 * @param coordinator - the agent to notify, when one is known.
 */
async function markUnavailable(
  runtime: SwarmRuntime,
  swarm: Swarm,
  reason: string,
  coordinator: Agent | undefined,
): Promise<void> {
  const plan = swarm.plan
  if (plan === undefined) return
  plan.state = 'unavailable'
  plan.unavailable = reason
  clearGateTimers(swarm)
  appendPost(runtime, swarm, {
    from: 'swarm',
    to: [],
    text: `plan #${plan.planId} is unavailable: ${reason}`,
    notice: true,
  })
  await persistSwarm(runtime, swarm)
  if (coordinator !== undefined) {
    notifyCoordinator(runtime, swarm, coordinator, `Plan #${plan.planId} is unavailable (${reason}). `
      + 'Submit a revised plan with swarm_plan, or ask the user to approve it with /swarm approve.')
  } else {
    steerToCoordinator(runtime, swarm, `Plan #${plan.planId} is unavailable (${reason}). `
      + 'Submit a revised plan with swarm_plan, or ask the user to approve it with /swarm approve.')
  }
}

/**
 * Tell the user-facing coordinator that a plan was escalated.
 * @param runtime - services, store, and configuration.
 * @param swarm - the swarm whose plan escalated.
 * @param caller - an agent inside the swarm, used to reach the coordinator.
 */
async function escalate(runtime: SwarmRuntime, swarm: Swarm, caller: Agent): Promise<void> {
  const plan = swarm.plan
  if (plan === undefined) return
  appendPost(runtime, swarm, {
    from: 'swarm',
    to: [],
    text: `plan #${plan.planId} escalated: ${plan.objections} objections`,
    notice: true,
  })
  await persistSwarm(runtime, swarm)
  notifyCoordinator(runtime, swarm, caller, `Plan #${plan.planId} was objected ${plan.objections} times and is escalated. `
    + 'Ask the user to approve it (/swarm approve) or to revise the request.')
}

/**
 * Steer one notice into the coordinator, reaching it from any member.
 * @param runtime - services, store, and configuration.
 * @param swarm - the swarm whose coordinator is told.
 * @param caller - the agent asking; the coordinator itself or a member.
 * @param text - the notice body.
 */
function notifyCoordinator(runtime: SwarmRuntime, swarm: Swarm, caller: Agent, text: string): void {
  if (caller.id === swarm.coordinatorId) {
    steer(runtime, caller, text)
    return
  }
  steerToCoordinator(runtime, swarm, text, caller)
}

/**
 * Steer one notice into the swarm's coordinator, resolved from a member.
 * @param runtime - services, store, and configuration.
 * @param swarm - the swarm whose coordinator is told.
 * @param text - the notice body.
 * @param caller - the member to resolve the root from.
 */
function steerToCoordinator(runtime: SwarmRuntime, swarm: Swarm, text: string, caller?: Agent): void {
  let root: Agent | undefined
  try {
    root = caller === undefined ? undefined : runtime.ctx.subagents.rootOf(caller)
  } catch (error) {
    logWarn(runtime, 'could not reach the coordinator to report the plan', error)
  }
  if (root === undefined || root.id !== swarm.coordinatorId) {
    logWarn(runtime, 'no live coordinator to report the plan', 'the root is not resident')
    return
  }
  steer(runtime, root, text)
}

/**
 * Submit one notice message to an agent's own conversation.
 * @param runtime - services, store, and configuration.
 * @param agent - the agent to steer.
 * @param text - the notice body.
 */
function steer(runtime: SwarmRuntime, agent: Agent, text: string): void {
  try {
    agent.steer(swarmMessage(text, { form: 'notice', summary: text }))
  } catch (error) {
    logWarn(runtime, 'could not steer a plan notice to the coordinator', error)
  }
}

/**
 * Append one post to the board.
 * @param runtime - services, store, and configuration.
 * @param swarm - the swarm the post belongs to.
 * @param input - sender, recipients, text and notice flag.
 * @returns the stored post.
 */
function appendPost(
  runtime: SwarmRuntime,
  swarm: Swarm,
  input: { readonly from: string; readonly to: readonly string[]; readonly text: string; readonly notice?: true },
): BoardPost {
  return runtime.store.append(swarm, {
    from: input.from,
    to: [...input.to],
    text: input.text,
    time: runtime.store.now(),
    ...(input.notice === true ? { notice: true as const } : {}),
  })
}

/**
 * Append one post and deliver it, recording each outcome.
 * @param runtime - services, store, and configuration.
 * @param swarm - the swarm the post belongs to.
 * @param sender - the agent posting.
 * @param from - board name the post is from.
 * @param to - recipient names.
 * @param text - post body.
 * @param signal - cancellation forwarded to each send.
 * @returns the stored post with its delivery record.
 */
async function postAndDeliver(
  runtime: SwarmRuntime,
  swarm: Swarm,
  sender: Agent,
  from: string,
  to: readonly string[],
  text: string,
  signal: AbortSignal,
): Promise<BoardPost> {
  const post = appendPost(runtime, swarm, {
    from,
    to,
    text: clip(text, runtime.config.maxPostChars),
  })
  const delivery = await deliverPost(runtime, swarm, post, sender, signal)
  return runtime.store.setDelivery(swarm, post, delivery)
}

/**
 * Read the board name of one member session.
 * @param swarm - the swarm to search.
 * @param sessionId - the member session id.
 * @returns the name, or undefined when the session is no member.
 */
function memberNameOf(swarm: Swarm, sessionId: string): string | undefined {
  for (const member of swarm.members.values()) {
    if (member.sessionId === sessionId) return member.name
  }
  return undefined
}

/**
 * Promote or demote an assignment status in place.
 * @param swarm - the swarm the plan governs.
 * @param assignmentId - the assignment to change.
 * @param status - the new status.
 */
function closeOrOpen(swarm: Swarm, assignmentId: string, status: PlanAssignment['status']): void {
  const plan = swarm.plan
  if (plan === undefined) return
  for (const assignment of plan.assignments) {
    if (assignment.id === assignmentId) assignment.status = status
  }
}
