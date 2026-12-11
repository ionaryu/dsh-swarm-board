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
export type SnapshotRole = 'worker' | 'verifier' | 'monitor' | 'auditor'

/** Why a catalog branch could not be described. */
export type SnapshotUnreadableReason = 'corrupt' | 'unsupported' | 'unavailable'

/**
 * What one member is doing right now, read from its own session log.
 *
 * `label` carries a tool name, `snippet` the head of the last assistant text,
 * and `at` the time of the event the state came from. The panel supplies the
 * words around them.
 */
export interface SnapshotCurrent {
  readonly kind: 'tool' | 'message' | 'idle'
  /** Tool name for `kind: 'tool'`; empty otherwise. */
  readonly label: string
  /** Assistant text head for `kind: 'message'`; empty otherwise. */
  readonly snippet: string
  /** Event time in epoch milliseconds. */
  readonly at: number
}

/** Who is reading this conversation: its coordinator, one of its members, or neither. */
export interface SnapshotViewer {
  readonly sessionId: string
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

/**
 * What one board participant posted, over the whole board this body reports.
 *
 * Counted host-side rather than from the included window, so a trimmed or
 * bounded post list cannot make a member look idle.
 */
export interface SnapshotPostStats {
  /** Posts this participant sent; a runtime notice is not one of them. */
  readonly count: number
  /** Time of its newest post, or null when it never posted. */
  readonly lastAt: number | null
  /** Sequence of its newest post, or null when it never posted. */
  readonly lastSeq: number | null
  /** Head of that post's text, clipped, or null when it never posted. */
  readonly lastText: string | null
}

/** One member, with its brief bounded for the wire and its live activity. */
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
  /** The brief was rebuilt from the member session's first user message. */
  readonly briefFromSession: boolean
  /**
   * The assignment inside the brief, without the kickoff preamble.
   *
   * Empty when the brief is the recovery placeholder and its session yielded no
   * goal; the panel then shows its own explanation instead.
   */
  readonly goalSummary: string
  /** What the member is doing now, or null when its session could not be read. */
  readonly current: SnapshotCurrent | null
  /** Its board participation, counted over the whole board. */
  readonly posts: SnapshotPostStats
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
  /** Posts this board reports: held by the store, or rebuilt from the session log. */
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
  /** Which mode the swarm runs; a payload from before survey omits it and means work. */
  readonly mode?: 'work' | 'survey'
  /** Ballot progress of a survey swarm; a work swarm omits it. */
  readonly ballots?: {
    readonly voted: number
    readonly live: number
    readonly missing: readonly string[]
  }
  /** Membership was rebuilt from the subagent catalog after a reload. */
  readonly recovered: boolean
  /** The title is the recovery placeholder, so the panel shows its own headline. */
  readonly recoveredTitle: boolean
  /** The task text is the recovery placeholder. */
  readonly recoveredTask: boolean
  /** The board was rebuilt from the coordinator session's log, not the store. */
  readonly boardFromSession: boolean
  /** The board came from this deployment's file on disk, not from the log. */
  readonly restored: boolean
  readonly createdAt: number
  readonly coordinator: {
    readonly sessionId: string
    /** Board name the coordinator posts under. */
    readonly name: string
    readonly activity: SnapshotActivity
    /** The coordinator's own board participation. */
    readonly posts: SnapshotPostStats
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

/** How far the response had to be cut to stay inside the byte budget. */
export interface SnapshotTrim {
  /** Posts the requested window lost. */
  readonly droppedPosts: number
  /** Per-post text bound that was applied. */
  readonly textChars: number
  /** Per-member brief bound that was applied. */
  readonly briefChars: number
}

/** What one stop of a swarm actually did. */
export interface StopReport {
  /** Live members whose removal was attempted. */
  readonly removed: number
  /** Members confirmed idle without an activation left to release. */
  readonly idle: number
  /** Members whose session could not be confirmed stopped, with the reason. */
  readonly failures: readonly string[]
}

/** One answer of `POST /__dsh-swarm-board/stop`. */
export interface StopBody {
  /** The swarm as it reads after the call. */
  readonly snapshot: SnapshotBody
  /** This call performed the stop. */
  readonly stopped: boolean
  /** The swarm was already stopped, so nothing was removed. */
  readonly alreadyStopped: boolean
  /** What the stop removed; present only when `stopped` is true. */
  readonly report: StopReport | null
}

/** One answer of `GET /__dsh-swarm-board/snapshot`. */
export interface SnapshotBody {
  readonly v: 1
  readonly generatedAt: number
  readonly viewer: SnapshotViewer
  readonly swarm: SnapshotSwarm | null
  /** Set only when the response was cut to fit the byte budget. */
  readonly trim: SnapshotTrim | null
}
