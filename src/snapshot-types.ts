/**
 * The panel's read body, shared by the host projection and the browser panel.
 *
 * Types only: both bundles import this module type-only, so it contributes no
 * code to either artifact and the browser half never reaches host modules.
 * @module dsh-swarm-board/snapshot-types
 */

/** Liveness of one swarm; provenance is reported separately by `recovered`. */
export type SnapshotStatus = 'active' | 'closed'

/** The state `/swarm status` prints for one member. */
export type SnapshotMemberState = 'running' | 'waiting' | 'killed'

/** Raw answer of the subagent catalog for one member session. */
export type SnapshotActivity = 'running' | 'inactive' | 'unknown'

/** What a member is expected to do. */
export type SnapshotRole = 'worker' | 'verifier' | 'monitor'

/** Why a catalog branch could not be described. */
export type SnapshotUnreadableReason = 'corrupt' | 'unsupported' | 'unavailable'

/** Who is reading this conversation: its coordinator, one of its members, or neither. */
export interface SnapshotViewer {
  /** Session the panel asked about; absent in the cross-conversation view. */
  readonly sessionId?: string
  readonly role: 'coordinator' | 'member' | 'outside'
  /** Board name of the member, when `role` is `member`. */
  readonly member?: string
}

/** What happened to one recipient of a board post. */
export interface SnapshotDelivery {
  readonly name: string
  readonly sessionId?: string
  readonly outcome: 'delivered' | 'failed'
  readonly code?: string
  readonly reason?: string
}

/** One member, with its brief bounded for the wire. */
export interface SnapshotMember {
  readonly name: string
  readonly role: SnapshotRole
  readonly state: SnapshotMemberState
  readonly activity: SnapshotActivity
  readonly sessionId: string
  readonly brief: string
  /** The brief was cut at `brief` characters. */
  readonly briefTruncated: boolean
  /** The brief is the recovery placeholder: the original was lost with the store. */
  readonly briefRecovered: boolean
  readonly createdAt: number
}

/** One board post, with its text bounded for the wire. */
export interface SnapshotPost {
  readonly seq: number
  readonly from: string
  readonly to: readonly string[]
  readonly text: string
  /** The post text was cut at `text` characters. */
  readonly truncated: boolean
  readonly time: number
  readonly notice: boolean
  readonly delivery: readonly SnapshotDelivery[]
}

/** One catalog branch the read could not describe. */
export interface SnapshotUnreadable {
  readonly sessionId: string
  readonly reason: SnapshotUnreadableReason
  readonly path?: string
}

/** The retained board window and what the board limit dropped. */
export interface SnapshotBoard {
  /** Posts this swarm ever wrote. */
  readonly written: number
  /** Sequence of the oldest held post; 0 when nothing is held. */
  readonly heldFirst: number
  /** Sequence of the newest held post; 0 when nothing is held. */
  readonly heldLast: number
  readonly dropped: number
  /** Configured `boardLimit`. */
  readonly limit: number
}

/** Counts the header prints, all derived from the arrays beside them. */
export interface SnapshotCounts {
  readonly members: {
    readonly total: number
    readonly running: number
    readonly waiting: number
    readonly killed: number
    /** Not killed, with a catalog answer of `unknown`. */
    readonly unknown: number
  }
  /** Posts included in this body. */
  readonly posts: number
  readonly dropped: number
  /** Failed deliveries across the included posts. */
  readonly failedDeliveries: number
}

/** One conversation's live swarm. */
export interface SnapshotSwarm {
  readonly title: string
  readonly task: string
  readonly provider: string
  readonly status: SnapshotStatus
  /** Membership was rebuilt from the subagent catalog after a reload. */
  readonly recovered: boolean
  /** The title is the recovery placeholder, so the panel shows its own headline. */
  readonly recoveredTitle: boolean
  /** The task text is the recovery placeholder. */
  readonly recoveredTask: boolean
  readonly createdAt: number
  readonly coordinator: {
    readonly sessionId: string
    /** Board name the coordinator posts under. */
    readonly name: string
    readonly activity: SnapshotActivity
  }
  readonly board: SnapshotBoard
  readonly counts: SnapshotCounts
  /** Members the catalog reports as running, in join order. */
  readonly running: readonly string[]
  readonly members: readonly SnapshotMember[]
  /** Oldest of the included window first. */
  readonly posts: readonly SnapshotPost[]
  readonly unreadable: readonly SnapshotUnreadable[]
}

/** One other conversation with a swarm, for the panel's fallback list. */
export interface SnapshotSummary {
  readonly title: string
  readonly coordinatorSessionId: string
  readonly status: SnapshotStatus
  readonly recovered: boolean
  readonly members: number
  readonly running: number
  /** Last board post, or the swarm's creation time. */
  readonly updatedAt: number
}

/** One answer of `GET /__dsh-swarm-board/snapshot`. */
export interface SnapshotBody {
  readonly v: 1
  readonly generatedAt: number
  readonly scope: 'conversation' | 'all'
  readonly viewer: SnapshotViewer
  readonly swarm: SnapshotSwarm | null
  /** Other swarms this process holds; non-empty only when `swarm` is null. */
  readonly others: readonly SnapshotSummary[]
}
