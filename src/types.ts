/**
 * Shared records for one swarm: who is on it, what the board says, and which
 * conversation owns it. Runtime-only types; nothing here reaches the model.
 * @module dsh-swarm/types
 */

import type { SubagentActivation } from '@deepseek-ai/dsh-subagent'

/** What a member is expected to do; the brief carries the actual work. */
export type MemberRole = 'worker' | 'verifier' | 'monitor'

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
}
