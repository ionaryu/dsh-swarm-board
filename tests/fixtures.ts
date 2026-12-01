/**
 * Shared builders for the panel's client tests: one payload view with every
 * field present, plus one member and one post a test can override.
 */
import type { SnapshotMember, SnapshotPost, SnapshotPostStats, SnapshotSwarm } from '../src/snapshot-types.ts'

/** A participant that never posted. */
export const NO_POSTS: SnapshotPostStats = { count: 0, lastAt: null, lastSeq: null, lastText: null }

/**
 * One member view.
 * @param overrides - fields this test cares about.
 * @returns the member view.
 */
export function memberView(overrides: Partial<SnapshotMember> = {}): SnapshotMember {
  return {
    name: 'parser',
    role: 'worker',
    state: 'waiting',
    activity: 'inactive',
    sessionId: 'child-1-abcdefgh',
    brief: 'Own packages/parser',
    briefTruncated: false,
    briefRecovered: false,
    briefFromSession: false,
    goalSummary: 'Own packages/parser',
    current: null,
    posts: NO_POSTS,
    createdAt: 1,
    ...overrides,
  }
}

/**
 * One post view.
 * @param overrides - fields this test cares about.
 * @returns the post view.
 */
export function postView(overrides: Partial<SnapshotPost> = {}): SnapshotPost {
  return {
    seq: 1,
    from: 'lead',
    to: ['parser'],
    text: 'start',
    truncated: false,
    time: 1_000,
    notice: false,
    delivery: [],
    ...overrides,
  }
}

/**
 * One swarm view.
 * @param overrides - fields this test cares about.
 * @returns the swarm view.
 */
export function swarmView(overrides: Partial<SnapshotSwarm> = {}): SnapshotSwarm {
  return {
    title: 'Audit trail',
    task: 'Add an audit trail',
    provider: 'spawn',
    status: 'active',
    recovered: false,
    recoveredTitle: false,
    recoveredTask: false,
    boardFromSession: false,
    restored: false,
    createdAt: 1,
    coordinator: { sessionId: 'coordinator', name: 'lead', activity: 'running', posts: NO_POSTS },
    board: { written: 0, heldFirst: 0, heldLast: 0, dropped: 0, limit: 200 },
    counts: {
      members: { total: 0, running: 0, waiting: 0, killed: 0, unknown: 0 },
      posts: 0,
      dropped: 0,
      failedDeliveries: 0,
    },
    running: [],
    members: [],
    posts: [],
    unreadable: [],
    ...overrides,
  }
}
