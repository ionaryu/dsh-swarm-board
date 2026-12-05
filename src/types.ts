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

/** One named participant, backed by exactly one subagent session. */
export interface SwarmMember {
  readonly name: string
  readonly role: MemberRole
  readonly sessionId: string
  readonly brief: string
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

/** One swarm, owned by the conversation whose coordinator started it. */
export interface Swarm {
  readonly title: string
  readonly task: string
  readonly coordinatorId: string
  readonly provider: string
  readonly createdAt: number
  readonly members: Map<string, SwarmMember>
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
}
