/**
 * Projection from the live store to the panel's read body.
 *
 * One pure view builder plus the two cached catalog readers the route needs:
 * member activity (bounded by a short TTL so several tabs do not each read the
 * catalog) and catalog-only recovery for a conversation whose record was lost
 * to a reload. Nothing here knows about HTTP.
 * @module dsh-swarm-board/snapshot
 */

import { COORDINATOR_NAME } from './mentions.ts'
import { clip, effectiveState, type StatusReport } from './prompt.ts'
import {
  memberActivity,
  RECOVERED_BRIEF,
  RECOVERED_TASK,
  RECOVERED_TITLE,
  recoverFromRoot,
  type SwarmRuntime,
} from './runtime.ts'
import type { BoardPost, DeliveryOutcome, Swarm, SwarmMember, UnreadableBranch } from './types.ts'
import type {
  SnapshotBoard,
  SnapshotBody,
  SnapshotCounts,
  SnapshotDelivery,
  SnapshotMember,
  SnapshotPost,
  SnapshotSummary,
  SnapshotSwarm,
  SnapshotUnreadable,
  SnapshotViewer,
} from './snapshot-types.ts'

/** Posts one read includes unless the caller asks otherwise. */
export const DEFAULT_POSTS = 50
/** Longest post text one read includes unless the caller asks otherwise. */
export const DEFAULT_TEXT_CHARS = 800
/** Longest member brief one read includes unless the caller asks otherwise. */
export const DEFAULT_BRIEF_CHARS = 320
/** Other conversations one cross-conversation read lists. */
export const OTHERS_LIMIT = 5
/** How long one catalog activity read is reused. */
export const ACTIVITY_TTL_MS = 1_000
/** How long one failed recovery attempt is remembered. */
export const RECOVERY_TTL_MS = 5_000

/** Members and text bounds one read applies. */
export interface SwarmViewOptions {
  /** Posts to include, newest window. */
  readonly posts: number
  /** Longest post text. */
  readonly textChars: number
  /** Longest member brief. */
  readonly briefChars: number
  /** Configured board limit, reported as-is. */
  readonly boardLimit: number
}

/** What to project for one request. */
export interface SnapshotQuery {
  /** Conversation the panel is showing; absent for the cross-conversation view. */
  readonly sessionId?: string
  readonly view: 'conversation' | 'all'
  readonly posts: number
  readonly textChars: number
  readonly briefChars: number
}

/** The catalog reads one request needs, cached by the caller. */
export interface SnapshotDeps {
  /** Current activity for one swarm's members. */
  readonly readActivity: (swarm: Swarm) => Promise<StatusReport>
  /** Rebuild one conversation's swarm from the catalog when the store lost it. */
  readonly recover: (rootId: string) => Promise<Swarm | undefined>
}

/** A rejected request, named so the route can answer 400 without guessing. */
export interface SnapshotQueryError {
  readonly error: string
}

/**
 * Read one request's parameters.
 * @param url - the request URL.
 * @returns the query, or the message the route answers 400 with.
 */
export function parseSnapshotQuery(url: URL): SnapshotQuery | SnapshotQueryError {
  const view = url.searchParams.get('view')
  if (view !== null && view !== 'all') return { error: 'view must be "all" when present' }
  const sessionId = url.searchParams.get('sessionId') ?? ''
  if (sessionId !== '' && (sessionId.length > 200 || /\s/.test(sessionId))) {
    return { error: 'sessionId must be 1-200 characters without whitespace' }
  }
  if (view === 'all' && sessionId !== '') {
    return { error: 'view=all cannot be combined with sessionId' }
  }
  const posts = integerParam(url, 'posts', DEFAULT_POSTS, 0, 200)
  if ('error' in posts) return posts
  const text = integerParam(url, 'text', DEFAULT_TEXT_CHARS, 80, 4000)
  if ('error' in text) return text
  const brief = integerParam(url, 'brief', DEFAULT_BRIEF_CHARS, 40, 2000)
  if ('error' in brief) return brief
  return {
    ...(sessionId === '' ? {} : { sessionId }),
    view: view === 'all' || sessionId === '' ? 'all' : 'conversation',
    posts: posts.value,
    textChars: text.value,
    briefChars: brief.value,
  }
}

/** One bounded integer parameter, rejecting anything that is not a plain integer. */
function integerParam(
  url: URL,
  name: string,
  fallback: number,
  min: number,
  max: number,
): { readonly value: number } | SnapshotQueryError {
  const raw = url.searchParams.get(name)
  if (raw === null) return { value: fallback }
  if (!/^\d+$/.test(raw)) return { error: `${name} must be an integer` }
  const value = Number(raw)
  if (value < min || value > max) return { error: `${name} must be ${String(min)}-${String(max)}` }
  return { value }
}

/**
 * Build the activity reader one route keeps for its own lifetime.
 * @param runtime - services the catalog read needs.
 * @param ttlMs - how long one answer is reused.
 * @returns the reader, holding its cache privately.
 */
export function createActivityReader(
  runtime: SwarmRuntime,
  ttlMs: number = ACTIVITY_TTL_MS,
): (swarm: Swarm) => Promise<StatusReport> {
  const cache = new Map<string, { at: number; report: StatusReport }>()
  return async (swarm) => {
    const hit = cache.get(swarm.coordinatorId)
    const now = Date.now()
    if (hit !== undefined && hit.at + ttlMs > now) return hit.report
    const report = await memberActivity(runtime, swarm)
    cache.set(swarm.coordinatorId, { at: now, report })
    return report
  }
}

/**
 * Build the recovery reader one route keeps for its own lifetime.
 *
 * A miss is cached too: a conversation without a swarm is polled every couple
 * of seconds and must not read the catalog each time.
 * @param runtime - services, store and configuration.
 * @param ttlMs - how long one answer is reused.
 * @returns the recoverer.
 */
export function createRecoverer(
  runtime: SwarmRuntime,
  ttlMs: number = RECOVERY_TTL_MS,
): (rootId: string) => Promise<Swarm | undefined> {
  const cache = new Map<string, { at: number; swarm: Swarm | undefined }>()
  return async (rootId) => {
    const hit = cache.get(rootId)
    const now = Date.now()
    if (hit !== undefined && hit.at + ttlMs > now) return hit.swarm
    const swarm = await recoverFromRoot(runtime, rootId)
    cache.set(rootId, { at: now, swarm })
    return swarm
  }
}

/**
 * Project one read of the store into the panel's body.
 * @param runtime - services, store and configuration.
 * @param query - parsed request parameters.
 * @param deps - the cached catalog reads for this request.
 * @returns the body the route serializes.
 */
export async function readSnapshot(
  runtime: SwarmRuntime,
  query: SnapshotQuery,
  deps: SnapshotDeps,
): Promise<SnapshotBody> {
  const requested = query.sessionId
  let swarm = requested === undefined ? undefined : runtime.store.for(requested)
  // A record lost to a reload is rebuilt from the catalog, the same way the
  // tools recover it; a member's own session id resolves to no root and is
  // left alone by the recoverer.
  if (swarm === undefined && requested !== undefined && query.view === 'conversation') {
    swarm = await deps.recover(requested)
  }
  if (query.view === 'all' || swarm === undefined) {
    return {
      v: 1,
      generatedAt: runtime.store.now(),
      scope: query.view,
      viewer: viewerOf(undefined, requested),
      swarm: null,
      others: await summarizeOthers(runtime, deps, requested),
    }
  }
  const report = await deps.readActivity(swarm)
  return {
    v: 1,
    generatedAt: runtime.store.now(),
    scope: 'conversation',
    viewer: viewerOf(swarm, requested),
    swarm: buildSwarmView(swarm, report, {
      posts: query.posts,
      textChars: query.textChars,
      briefChars: query.briefChars,
      boardLimit: runtime.config.boardLimit,
    }),
    others: [],
  }
}

/**
 * Project one swarm.
 * @param swarm - the swarm to project.
 * @param report - its current member activity.
 * @param options - text and window bounds.
 * @returns the wire view.
 */
export function buildSwarmView(
  swarm: Swarm,
  report: StatusReport,
  options: SwarmViewOptions,
): SnapshotSwarm {
  const members = [...swarm.members.values()].map(member => memberView(member, report, options.briefChars))
  const board = boardView(swarm, options.boardLimit)
  const held = options.posts === 0 ? [] : swarm.posts.slice(-options.posts)
  const posts = held.map(post => postView(post, options.textChars))
  return {
    title: swarm.title,
    task: swarm.task,
    provider: swarm.provider,
    status: swarm.closed ? 'closed' : 'active',
    recovered: swarm.recovered,
    // The placeholders are host text; these flags let the panel replace them
    // with its own localized copy instead of printing a parenthetical.
    recoveredTitle: swarm.title === RECOVERED_TITLE,
    recoveredTask: swarm.task === RECOVERED_TASK,
    createdAt: swarm.createdAt,
    coordinator: {
      sessionId: swarm.coordinatorId,
      name: COORDINATOR_NAME,
      activity: report.activity.get(swarm.coordinatorId) ?? 'unknown',
    },
    board,
    counts: countsView(members, posts, board),
    running: members.filter(member => member.state === 'running').map(member => member.name),
    members,
    posts,
    unreadable: (report.unreadable ?? []).map(unreadableView),
  }
}

/** Project one member, bounding its brief. */
function memberView(member: SwarmMember, report: StatusReport, briefChars: number): SnapshotMember {
  const activity = report.activity.get(member.sessionId) ?? 'unknown'
  const brief = clip(member.brief, briefChars)
  return {
    name: member.name,
    role: member.role,
    state: effectiveState(member, activity),
    activity,
    sessionId: member.sessionId,
    brief,
    briefTruncated: brief !== member.brief,
    briefRecovered: member.brief === RECOVERED_BRIEF,
    createdAt: member.createdAt,
  }
}

/** Project the retained board window. */
function boardView(swarm: Swarm, limit: number): SnapshotBoard {
  return {
    written: swarm.nextSeq - 1,
    heldFirst: swarm.posts[0]?.seq ?? 0,
    heldLast: swarm.posts[swarm.posts.length - 1]?.seq ?? 0,
    dropped: swarm.droppedPosts,
    limit,
  }
}

/** Project one post, bounding its text. */
function postView(post: BoardPost, textChars: number): SnapshotPost {
  const text = clip(post.text, textChars)
  return {
    seq: post.seq,
    from: post.from,
    to: [...post.to],
    text,
    truncated: text !== post.text,
    time: post.time,
    notice: post.notice === true,
    delivery: post.delivery.map(deliveryView),
  }
}

/** Project one delivery outcome. */
function deliveryView(entry: DeliveryOutcome): SnapshotDelivery {
  return {
    name: entry.name,
    outcome: entry.outcome,
    ...(entry.sessionId === undefined ? {} : { sessionId: entry.sessionId }),
    ...(entry.code === undefined ? {} : { code: entry.code }),
    ...(entry.reason === undefined ? {} : { reason: entry.reason }),
  }
}

/** Project one unreadable catalog branch. */
function unreadableView(branch: UnreadableBranch): SnapshotUnreadable {
  return {
    sessionId: branch.sessionId,
    reason: branch.reason,
    ...(branch.path === undefined ? {} : { path: branch.path }),
  }
}

/** Count what the header prints, from the arrays beside it. */
function countsView(
  members: readonly SnapshotMember[],
  posts: readonly SnapshotPost[],
  board: SnapshotBoard,
): SnapshotCounts {
  const count = (predicate: (member: SnapshotMember) => boolean): number =>
    members.filter(predicate).length
  return {
    members: {
      total: members.length,
      running: count(member => member.state === 'running'),
      waiting: count(member => member.state === 'waiting'),
      killed: count(member => member.state === 'killed'),
      unknown: count(member => member.state !== 'killed' && member.activity === 'unknown'),
    },
    posts: posts.length,
    dropped: board.dropped,
    failedDeliveries: posts.reduce(
      (total, post) => total + post.delivery.filter(entry => entry.outcome === 'failed').length,
      0,
    ),
  }
}

/** Who is reading one conversation. */
function viewerOf(swarm: Swarm | undefined, sessionId: string | undefined): SnapshotViewer {
  if (sessionId === undefined) return { role: 'outside' }
  if (swarm === undefined) return { sessionId, role: 'outside' }
  if (swarm.coordinatorId === sessionId) return { sessionId, role: 'coordinator' }
  for (const member of swarm.members.values()) {
    if (member.sessionId === sessionId) return { sessionId, role: 'member', member: member.name }
  }
  return { sessionId, role: 'outside' }
}

/** Other swarms this process holds, most recently active first. */
async function summarizeOthers(
  runtime: SwarmRuntime,
  deps: SnapshotDeps,
  exclude: string | undefined,
): Promise<SnapshotSummary[]> {
  const selected = runtime.store.swarms()
    .filter(swarm => swarm.coordinatorId !== exclude)
    .map(swarm => ({ swarm, updatedAt: lastActivityAt(swarm) }))
    .sort((left, right) => right.updatedAt - left.updatedAt)
    .slice(0, OTHERS_LIMIT)
  return await Promise.all(selected.map(async ({ swarm, updatedAt }) => {
    const report = await deps.readActivity(swarm)
    const members = [...swarm.members.values()]
    return {
      title: swarm.title,
      coordinatorSessionId: swarm.coordinatorId,
      status: swarm.closed ? 'closed' : 'active',
      recovered: swarm.recovered,
      members: members.length,
      running: members.filter(member =>
        effectiveState(member, report.activity.get(member.sessionId) ?? 'unknown') === 'running').length,
      updatedAt,
    }
  }))
}

/** The newest thing this swarm did. */
function lastActivityAt(swarm: Swarm): number {
  return swarm.posts[swarm.posts.length - 1]?.time ?? swarm.createdAt
}
