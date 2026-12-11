/**
 * Projection from the live store and the session log to the panel's read body.
 *
 * One view builder, the cached catalog readers the route needs, and the byte
 * budget that keeps a maximal request inside the response limit. Nothing here
 * knows about HTTP.
 * @module dsh-swarm-board/snapshot
 */

import { TtlLruCache } from './lru.ts'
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
import type { SessionFacts } from './sessions.ts'
import type { BoardPost, DeliveryOutcome, Swarm, SwarmMember, UnreadableBranch } from './types.ts'
import type {
  SnapshotBoard,
  SnapshotBody,
  SnapshotCounts,
  SnapshotCurrent,
  SnapshotDelivery,
  SnapshotMember,
  SnapshotPost,
  SnapshotPostStats,
  SnapshotSwarm,
  SnapshotTrim,
  SnapshotUnreadable,
  SnapshotViewer,
} from './snapshot-types.ts'

/** Posts one read includes unless the caller asks otherwise. */
export const DEFAULT_POSTS = 50
/** Longest post text one read includes unless the caller asks otherwise. */
export const DEFAULT_TEXT_CHARS = 800
/** Longest member brief one read includes unless the caller asks otherwise. */
export const DEFAULT_BRIEF_CHARS = 320
/** How long one catalog activity read is reused. */
export const ACTIVITY_TTL_MS = 1_000
/** How long one failed recovery attempt is remembered. */
export const RECOVERY_TTL_MS = 5_000
/** Most swarms or conversations one route cache keeps. */
export const ROUTE_CACHE_LIMIT = 32
/** Cap on the serialized body, before the route writes it. */
export const BODY_BUDGET_BYTES = 256 * 1024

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
  /** Conversation the panel is showing; required. */
  readonly sessionId: string
  readonly posts: number
  readonly textChars: number
  readonly briefChars: number
}

/** Everything one request needs from outside the store. */
export interface SnapshotDeps {
  /** Current activity for one swarm's members. */
  readonly readActivity: (swarm: Swarm) => Promise<StatusReport>
  /** Rebuild one conversation's swarm from the catalog when the store lost it. */
  readonly recover: (rootId: string) => Promise<Swarm | undefined>
  /** Session-log facts: live activity, goals, and a rebuilt board. */
  readonly facts: SessionFacts
  /**
   * Serialized size the body is cut to fit, in bytes.
   *
   * Defaults to {@link BODY_BUDGET_BYTES}. A test supplies a small one so the
   * ladder's later rungs are reachable: with the configured caps a maximal
   * window is cut while it is still dropping posts, never after.
   */
  readonly bodyBudget?: number
}

/** Session-log facts one view uses, keyed by session id. */
export interface ViewFacts {
  readonly current?: ReadonlyMap<string, SnapshotCurrent | null>
  readonly goals?: ReadonlyMap<string, string>
  readonly board?: readonly BoardPost[]
}

/** A rejected request, named so the route can answer 400 without guessing. */
export interface SnapshotQueryError {
  readonly error: string
}

/**
 * Why one conversation id is unusable, or undefined when it is fine.
 * @param sessionId - the id to check.
 * @returns the 400 message, or undefined.
 */
export function sessionIdProblem(sessionId: string): string | undefined {
  if (sessionId === '') return 'sessionId is required'
  if (sessionId.length > 200 || /\s/.test(sessionId)) {
    return 'sessionId must be 1-200 characters without whitespace'
  }
  return undefined
}

/**
 * Read one request's parameters.
 * @param url - the request URL.
 * @returns the query, or the message the route answers 400 with.
 */
export function parseSnapshotQuery(url: URL): SnapshotQuery | SnapshotQueryError {
  const sessionId = url.searchParams.get('sessionId') ?? ''
  // No default and no enumeration: the panel always names one conversation, and
  // this route never lists what else this process holds.
  const problem = sessionIdProblem(sessionId)
  if (problem !== undefined) return { error: problem }
  const posts = integerParam(url, 'posts', DEFAULT_POSTS, 0, 200)
  if ('error' in posts) return posts
  const text = integerParam(url, 'text', DEFAULT_TEXT_CHARS, 80, 4000)
  if ('error' in text) return text
  const brief = integerParam(url, 'brief', DEFAULT_BRIEF_CHARS, 40, 2000)
  if ('error' in brief) return brief
  return { sessionId, posts: posts.value, textChars: text.value, briefChars: brief.value }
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
 * @returns the reader, holding its bounded cache privately.
 */
export function createActivityReader(
  runtime: SwarmRuntime,
  ttlMs: number = ACTIVITY_TTL_MS,
): (swarm: Swarm) => Promise<StatusReport> {
  const cache = new TtlLruCache<string, StatusReport>(ROUTE_CACHE_LIMIT, ttlMs)
  return async (swarm) => {
    const hit = cache.get(swarm.coordinatorId)
    if (hit !== undefined) return hit.value
    const report = await memberActivity(runtime, swarm)
    cache.set(swarm.coordinatorId, report)
    return report
  }
}

/**
 * Build the recovery reader one route keeps for its own lifetime.
 *
 * A miss is cached: a conversation without a swarm is polled every couple of
 * seconds and must not read the catalog each time. A success is not cached,
 * because a recovered swarm is in the store and the store answers first.
 * @param runtime - services, store and configuration.
 * @param ttlMs - how long one answer is reused.
 * @returns the recoverer.
 */
export function createRecoverer(
  runtime: SwarmRuntime,
  ttlMs: number = RECOVERY_TTL_MS,
): (rootId: string) => Promise<Swarm | undefined> {
  const cache = new TtlLruCache<string, Swarm | undefined>(ROUTE_CACHE_LIMIT, ttlMs)
  return async (rootId) => {
    // The store is the live answer and is never stale: a cached success would
    // keep reporting a board this process has already replaced (a stopped swarm
    // whose conversation started another one).
    const known = runtime.store.forCoordinator(rootId)
    if (known !== undefined) return known
    const hit = cache.get(rootId)
    if (hit !== undefined) return hit.value
    const swarm = await recoverFromRoot(runtime, rootId)
    // Only a miss is cached. A recovered swarm is in the store, so the next
    // call answers above instead of here.
    if (swarm === undefined) cache.set(rootId, undefined)
    return swarm
  }
}

/**
 * Project one read of the store into the panel's body.
 * @param runtime - services, store and configuration.
 * @param query - parsed request parameters.
 * @param deps - the cached reads for this request.
 * @returns the body the route serializes.
 */
export async function readSnapshot(
  runtime: SwarmRuntime,
  query: SnapshotQuery,
  deps: SnapshotDeps,
): Promise<SnapshotBody> {
  const requested = query.sessionId
  let swarm = runtime.store.for(requested)
  if (swarm === undefined) {
    // A member's own session resolves to the coordinator root first, so a panel
    // opened on a member's session recovers the swarm instead of nothing.
    const rootId = await settle(deps.facts.root(requested), requested)
    swarm = await deps.recover(rootId)
  }
  const generatedAt = runtime.store.now()
  if (swarm === undefined) {
    return { v: 1, generatedAt, viewer: viewerOf(undefined, requested), swarm: null, trim: null }
  }
  const report = await deps.readActivity(swarm)
  const facts = await gatherFacts(runtime, swarm, deps.facts)
  const fitted = fitBudget(swarm, report, facts, {
    posts: query.posts,
    textChars: query.textChars,
    briefChars: query.briefChars,
    boardLimit: runtime.config.boardLimit,
  }, deps.bodyBudget ?? BODY_BUDGET_BYTES)
  return {
    v: 1,
    generatedAt,
    viewer: viewerOf(swarm, requested),
    swarm: fitted.view,
    trim: fitted.trim,
  }
}

/** Read every session-log fact one view needs, in parallel and without failing. */
async function gatherFacts(
  runtime: SwarmRuntime,
  swarm: Swarm,
  facts: SessionFacts,
): Promise<ViewFacts> {
  const live = [...swarm.members.values()].filter(member => member.state !== 'killed')
  const currents = new Map<string, SnapshotCurrent | null>()
  const goals = new Map<string, string>()
  await Promise.all(live.map(async (member) => {
    currents.set(member.sessionId, await settle(facts.current(member.sessionId), null))
    if (member.brief !== RECOVERED_BRIEF) return
    const goal = await settle(facts.goal(member.sessionId), undefined)
    if (goal !== undefined) goals.set(member.sessionId, goal)
  }))
  // The board is rebuilt only for a swarm whose record was rebuilt: a live
  // swarm with an empty board is telling the truth, and the conversation's log
  // may still hold posts from an earlier swarm in the same conversation.
  const board = swarm.recovered && swarm.posts.length === 0
    ? await settle(facts.board(swarm.coordinatorId, runtime.config.boardLimit), undefined)
    : undefined
  return {
    current: currents,
    goals,
    ...(board === undefined ? {} : { board }),
  }
}

/**
 * Await one optional fact, folding any failure into its fallback.
 *
 * The panel is a read-only view: a session-log read that throws must cost that
 * one line, never the whole body.
 * @param reading - the pending fact.
 * @param fallback - value to use when the read fails.
 * @returns the fact, or the fallback.
 */
async function settle<T>(reading: Promise<T>, fallback: T): Promise<T> {
  try {
    return await reading
  } catch {
    return fallback
  }
}

/** One fitted view and how it was cut. */
interface Fitted {
  readonly view: SnapshotSwarm
  readonly trim: SnapshotTrim | null
}

/**
 * Build the view, cutting it until it fits the response budget.
 *
 * The ladder halves the post window down to one, then shortens the text of the
 * post it kept, then the briefs, and drops that last post only when even the
 * shortest text cannot fit; a request that already fits is returned untouched
 * and reports no trim.
 */
function fitBudget(
  swarm: Swarm,
  report: StatusReport,
  facts: ViewFacts,
  requested: SwarmViewOptions,
  budget: number,
): Fitted {
  let options = requested
  let view = buildSwarmView(swarm, report, options, facts)
  const fullWindow = view.posts.length
  for (let step = 0; step < 32 && byteSize(view) > budget; step += 1) {
    if (options.posts > 1) options = { ...options, posts: Math.floor(options.posts / 2) }
    // One post is kept while its text can still be shortened: a window of one
    // clipped post says more than an empty board does. Post text cannot shrink
    // a window that holds no post, so the rung needs the post to be there.
    else if (options.posts > 0 && options.textChars > 100) {
      options = { ...options, textChars: Math.floor(options.textChars / 2) }
    }
    else if (options.briefChars > 80) options = { ...options, briefChars: Math.floor(options.briefChars / 2) }
    // Last resort: even a floor-length post cannot fit, so the window goes.
    else if (options.posts > 0) options = { ...options, posts: 0 }
    else break
    view = buildSwarmView(swarm, report, options, facts)
  }
  const trimmed = options.posts !== requested.posts
    || options.textChars !== requested.textChars
    || options.briefChars !== requested.briefChars
  if (!trimmed) return { view, trim: null }
  return {
    view,
    trim: {
      droppedPosts: Math.max(0, fullWindow - view.posts.length),
      textChars: options.textChars,
      briefChars: options.briefChars,
    },
  }
}

/** Serialized size of one view, in UTF-8 bytes, with room for the envelope. */
function byteSize(view: SnapshotSwarm): number {
  return Buffer.byteLength(JSON.stringify(view), 'utf8') + 512
}

/**
 * Project one swarm.
 * @param swarm - the swarm to project.
 * @param report - its current member activity.
 * @param options - text and window bounds.
 * @param facts - session-log facts to fold in.
 * @returns the wire view.
 */
export function buildSwarmView(
  swarm: Swarm,
  report: StatusReport,
  options: SwarmViewOptions,
  facts: ViewFacts = {},
): SnapshotSwarm {
  // A swarm whose store lost its posts reports the board rebuilt from the log.
  const rebuilt = swarm.posts.length === 0 && facts.board !== undefined && facts.board.length > 0
  const source: readonly BoardPost[] = rebuilt ? facts.board ?? [] : swarm.posts
  const board = boardView(swarm, source, rebuilt, options.boardLimit)
  const held = options.posts === 0 ? [] : source.slice(-options.posts)
  const posts = held.map(post => postView(post, options.textChars))
  // Counted over the board this body reports, not over the included window, so a
  // bounded or trimmed post list cannot make a member look idle.
  const stats = postStatsOf(source)
  // A stopped swarm has no team left: every member was removed when it closed,
  // so the panel reads as a finished run rather than a roster of the removed.
  const listed = swarm.closed ? [] : [...swarm.members.values()]
  // Ballot progress follows the live roster, which is what `swarm_tally` checks.
  const liveRoster = [...swarm.members.values()].filter(member => member.state !== 'killed')
  const missingBallots = liveRoster.filter(member => !swarm.ballots.has(member.name)).map(member => member.name)
  const members = listed
    .map(member => memberView(member, report, options.briefChars, facts, stats.get(member.name) ?? EMPTY_POST_STATS))
  return {
    title: swarm.title,
    task: swarm.task,
    provider: swarm.provider,
    status: swarm.closed ? 'closed' : 'active',
    mode: swarm.mode,
    ...(swarm.mode === 'survey'
      ? {
        ballots: {
          voted: liveRoster.length - missingBallots.length,
          live: liveRoster.length,
          missing: missingBallots,
        },
      }
      : {}),
    recovered: swarm.recovered,
    // The placeholders are host text; these flags let the panel replace them
    // with its own localized copy instead of printing a parenthetical.
    recoveredTitle: swarm.title === RECOVERED_TITLE,
    recoveredTask: swarm.task === RECOVERED_TASK,
    boardFromSession: rebuilt,
    restored: swarm.restored,
    createdAt: swarm.createdAt,
    coordinator: {
      sessionId: swarm.coordinatorId,
      name: COORDINATOR_NAME,
      activity: report.activity.get(swarm.coordinatorId) ?? 'unknown',
      posts: stats.get(COORDINATOR_NAME) ?? EMPTY_POST_STATS,
    },
    board,
    counts: countsView(members, posts, board),
    running: members.filter(member => member.state === 'running').map(member => member.name),
    members,
    posts,
    unreadable: (report.unreadable ?? []).map(unreadableView),
  }
}

/** Project one member: state, brief (store or session), and live activity. */
function memberView(
  member: SwarmMember,
  report: StatusReport,
  briefChars: number,
  facts: ViewFacts,
  posts: SnapshotPostStats,
): SnapshotMember {
  const activity = report.activity.get(member.sessionId) ?? 'unknown'
  const recoveredBrief = member.brief === RECOVERED_BRIEF
  const goal = recoveredBrief ? facts.goals?.get(member.sessionId) : undefined
  const briefSource = goal ?? member.brief
  const brief = clip(briefSource, briefChars)
  return {
    name: member.name,
    role: member.role,
    state: effectiveState(member, activity),
    activity,
    sessionId: member.sessionId,
    brief,
    briefTruncated: brief !== briefSource,
    briefRecovered: recoveredBrief && goal === undefined,
    briefFromSession: goal !== undefined,
    // A placeholder has no assignment to summarize.
    goalSummary: recoveredBrief && goal === undefined ? '' : summarizeGoal(briefSource),
    current: facts.current?.get(member.sessionId) ?? null,
    posts,
    createdAt: member.createdAt,
  }
}

/** Longest goal summary the panel prints inline. */
export const GOAL_SUMMARY_CHARS = 120

/** Phrases that introduce the member's assignment inside its brief. */
const BRIEF_INTRODUCERS = ['your brief:', 'own:', 'task:'] as const

/** Section headers the kickoff brief prints after the assignment. */
const BRIEF_SECTIONS = ['the swarm task:', 'members at the time', 'rules:'] as const

/**
 * The assignment inside a member's brief, without the kickoff preamble.
 *
 * A member's stored brief is the whole kickoff message — who it is, that it was
 * addressed by the coordinator, the assignment itself, and the rules. Inline in
 * the panel that preamble buries the one line that matters, so this keeps the
 * text after the phrase that introduces the assignment, the first sentence when
 * no phrase exists, bounded to a word.
 * @param brief - the stored brief, or a goal recovered from the session.
 * @param max - longest summary kept.
 * @returns the summary; the whole brief when stripping would leave nothing.
 */
export function summarizeGoal(brief: string, max: number = GOAL_SUMMARY_CHARS): string {
  const text = brief.replace(/\s+/g, ' ').trim()
  if (text === '') return ''
  const introduced = afterIntroducer(text)
  const summary = clipAtWord(introduced ?? firstSentence(text), max)
  return summary === '' ? clipAtWord(text, max) : summary
}

/**
 * The text after the first phrase that introduces the assignment.
 * @param text - the whole brief, single-spaced.
 * @returns the assignment text, or `undefined` when no phrase exists.
 */
function afterIntroducer(text: string): string | undefined {
  const lower = text.toLowerCase()
  let best: { at: number; end: number } | undefined
  for (const marker of BRIEF_INTRODUCERS) {
    const at = lower.indexOf(marker)
    if (at < 0) continue
    if (best === undefined || at < best.at) best = { at, end: at + marker.length }
  }
  if (best === undefined) return undefined
  const rest = text.slice(best.end)
  const lowerRest = rest.toLowerCase()
  let stop = rest.length
  for (const section of BRIEF_SECTIONS) {
    const at = lowerRest.indexOf(section)
    if (at >= 0) stop = Math.min(stop, at)
  }
  return rest.slice(0, stop).trim()
}

/**
 * The first sentence of one text.
 * @param text - the text, single-spaced.
 * @returns the first sentence, or the whole text when it has no terminator.
 */
function firstSentence(text: string): string {
  const match = /^(.+?[.!?])(?:\s|$)/.exec(text)
  return (match?.[1] ?? text).trim()
}

/**
 * Clip one text to a bound without cutting a word in half.
 * @param text - the text to shorten.
 * @param max - longest result kept, ellipsis included.
 * @returns the text, or its head followed by an ellipsis.
 */
function clipAtWord(text: string, max: number): string {
  const value = text.trim()
  if (value.length <= max) return value
  const head = value.slice(0, Math.max(1, max - 1))
  const cut = head.lastIndexOf(' ')
  // A single long token has no boundary to respect, so it is cut as it is.
  const kept = cut > 0 ? head.slice(0, cut) : head
  return `${kept.trimEnd()}…`
}

/** Longest head of a participant's newest post kept for the panel. */
const POST_STATS_CHARS = 120

/** Board participation of one participant that never posted. */
const EMPTY_POST_STATS: SnapshotPostStats = { count: 0, lastAt: null, lastSeq: null, lastText: null }

/**
 * Aggregate board participation per sender, over one board.
 * @param source - the board this body reports: the store's, or a rebuild.
 * @returns one entry per sender that posted; runtime notices are not senders.
 */
function postStatsOf(source: readonly BoardPost[]): Map<string, SnapshotPostStats> {
  const counts = new Map<string, number>()
  const newest = new Map<string, BoardPost>()
  for (const post of source) {
    if (post.notice === true) continue
    counts.set(post.from, (counts.get(post.from) ?? 0) + 1)
    const current = newest.get(post.from)
    if (current === undefined || post.seq >= current.seq) newest.set(post.from, post)
  }
  const stats = new Map<string, SnapshotPostStats>()
  for (const [name, count] of counts) {
    const last = newest.get(name)
    stats.set(name, {
      count,
      lastAt: last?.time ?? null,
      lastSeq: last?.seq ?? null,
      lastText: last === undefined ? null : clip(last.text, POST_STATS_CHARS),
    })
  }
  return stats
}

/** Project the board window, from the store or from a rebuild. */
function boardView(swarm: Swarm, source: readonly BoardPost[], rebuilt: boolean, limit: number): SnapshotBoard {
  return {
    written: rebuilt ? source.length : swarm.nextSeq - 1,
    heldFirst: source[0]?.seq ?? 0,
    heldLast: source[source.length - 1]?.seq ?? 0,
    dropped: rebuilt ? 0 : swarm.droppedPosts,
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
function viewerOf(swarm: Swarm | undefined, sessionId: string): SnapshotViewer {
  if (swarm === undefined) return { sessionId, role: 'outside' }
  if (swarm.coordinatorId === sessionId) return { sessionId, role: 'coordinator' }
  for (const member of swarm.members.values()) {
    if (member.sessionId === sessionId) return { sessionId, role: 'member', member: member.name }
  }
  return { sessionId, role: 'outside' }
}
