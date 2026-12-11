/**
 * Shared records for one swarm: who is on it, what the board says, and which
 * conversation owns it. Runtime-only types; nothing here reaches the model.
 * @module dsh-swarm-board/types
 */

import type { SubagentActivation } from '@deepseek-ai/dsh-subagent'

/**
 * What a member is expected to do; the brief carries the actual work.
 *
 * `auditor` is the only role whose subject is the coordinator rather than the
 * work: it restates the user's request and reports where the split drifts from
 * it. The runtime starts one with every swarm and wakes it when a member joins.
 */
export type MemberRole = 'worker' | 'verifier' | 'monitor' | 'auditor'

/** Running a turn, waiting for a mention, or removed from the swarm. */
export type MemberState = 'running' | 'waiting' | 'killed'

/**
 * What shape of work one swarm runs.
 *
 * `work` divides the task into pieces that do not collide. `survey` gives every
 * member its own concept instead, and settles the question by the members'
 * ballots rather than by the coordinator.
 */
export type SwarmMode = 'work' | 'survey'

/** One named participant, backed by exactly one subagent session. */
export interface SwarmMember {
  readonly name: string
  readonly role: MemberRole
  readonly sessionId: string
  readonly brief: string
  /** The concept card a survey member owns; absent in a work swarm. */
  concept?: string
  readonly createdAt: number
  state: MemberState
  /** The activation receipt, kept so removal can stop the member's work. */
  readonly run?: SubagentActivation
}

/** How a subagent catalog branch failed to describe itself. */
export type UnreadableReason = 'corrupt' | 'unsupported' | 'unavailable'

/**
 * One branch the catalog read reported as a diagnostic row rather than a child.
 * `corrupt` and `unavailable` stop that branch; `unsupported` means an unknown
 * child mode whose readable catalog was still traversed.
 */
export interface UnreadableBranch {
  /** Session id of the child whose catalog could not be read or interpreted. */
  readonly sessionId: string
  readonly reason: UnreadableReason
  /** Slash-separated name path, when the catalog recorded one. */
  readonly path?: string
}

/** What happened to one recipient of a board post. */
export interface DeliveryOutcome {
  /** Board name the post addressed. */
  readonly name: string
  /** Durable session id the send targeted; absent when the name had no session. */
  readonly sessionId?: string
  readonly outcome: 'delivered' | 'failed'
  /** Harness error code, when the failure carried one. */
  readonly code?: string
  /** Short failure reason, when the failure reported one. */
  readonly reason?: string
}

/** One message on the shared board, numbered per swarm. */
export interface BoardPost {
  /** Monotonic per-swarm sequence, starting at 1. */
  readonly seq: number
  /** Member name, or `swarm` for a runtime notice. */
  readonly from: string
  /** Resolved recipient names; empty for a notice. */
  readonly to: readonly string[]
  readonly text: string
  readonly time: number
  /** A runtime notice rather than a member's message. */
  readonly notice?: true
  /** Per-recipient delivery outcome; empty for a notice or a post that wakes nobody. */
  readonly delivery: readonly DeliveryOutcome[]
}

/**
 * One member's ranked preference, cast in a survey swarm.
 *
 * A ballot is peer-only: it ranks the live members other than its author, so no
 * member ever scores itself. Ballots stay in the swarm record rather than on the
 * board, because a vote is private until a tally reports the aggregate.
 */
export interface Ballot {
  /** Board name of the member that cast it. */
  readonly from: string
  /** The other live members, best first, each exactly once. */
  readonly ranking: readonly string[]
  /** One short sentence per ranked name; empty when the voter gave none. */
  readonly reasons: Readonly<Record<string, string>>
  readonly at: number
}

/** One swarm, owned by the conversation whose coordinator started it. */
export interface Swarm {
  readonly title: string
  readonly task: string
  /** Which mode this swarm runs; every swarm started before survey existed is `work`. */
  readonly mode: SwarmMode
  readonly coordinatorId: string
  readonly provider: string
  readonly createdAt: number
  readonly members: Map<string, SwarmMember>
  /** One ballot per voting member, keyed by its author's board name. */
  ballots: Map<string, Ballot>
  readonly posts: BoardPost[]
  closed: boolean
  nextSeq: number
  /** Posts the board limit dropped since this swarm started. */
  droppedPosts: number
  /** True when membership was rebuilt from the subagent catalog after a reload. */
  readonly recovered: boolean
  /** True when this board was restored from its file rather than rebuilt from the log. */
  readonly restored: boolean
  /** Unreadable catalog branches the recovery read reported. */
  readonly unreadable?: readonly UnreadableBranch[]
  /** The approved work plan, when the plan gate is on. */
  plan?: SwarmPlan
}

/** Where one plan stands. `none` is represented by an absent plan. */
export type PlanState = 'submitted' | 'approved' | 'objected' | 'escalated' | 'unavailable'

/** One assignment the coordinator asks the auditor to approve. */
export interface PlanAssignment {
  /** Plan-local id the coordinator reuses when it revises an assignment. */
  readonly id: string
  readonly name: string
  readonly role: MemberRole
  /** The exact brief the member will start with; the approved text is what gets injected. */
  readonly brief: string
  /** `pending` until the member is started, then `spawned`, then `closed` when removed. */
  status: 'pending' | 'spawned' | 'closed'
}

/** The auditor's answer to one plan. */
export interface PlanVerdict {
  readonly verdict: 'pass' | 'object'
  /** The user's words the verdict rests on. */
  readonly basis: string
  readonly reason?: string
  readonly fix?: string
  readonly at: number
  /** Board name of the auditor that answered. */
  readonly by: string
}

/** One plan under review, and how far it got. */
export interface SwarmPlan {
  /** Monotonic per swarm; a late verdict for an older plan is refused. */
  readonly planId: number
  state: PlanState
  /** The coordinator's stated ground in the user's request. */
  readonly basis: string
  readonly assignments: PlanAssignment[]
  /** Consecutive objections against this plan. */
  objections: number
  readonly submittedAt: number
  verdict?: PlanVerdict
  /** Why the plan is unavailable, when it is. */
  unavailable?: string
  /** How many idle nudges the runtime sent the auditor. */
  nudges: number
}

/**
 * Scheduling seam for the plan gate.
 *
 * The gate schedules an idle nudge and a hard cap per submitted plan. Tests
 * supply their own implementation so a nudge can be fired without waiting.
 */
export interface GateTimers {
  setTimeout(callback: () => void, ms: number): unknown
  clearTimeout(handle: unknown): void
}
