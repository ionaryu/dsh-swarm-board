/**
 * Session-log facts the store lost: what each member is doing now, its goal
 * when only the recovery placeholder survived, and the board when the process
 * has no posts for the swarm.
 *
 * Everything here reads the host `sessionQuery` service, which is optional: a
 * composition without it still serves the panel, just without these facts.
 * Every method is contained — a failed read answers `null`/`undefined` and
 * never fails the snapshot.
 * @module dsh-swarm-board/sessions
 */

import { TtlLruCache } from './lru.ts'
import { COORDINATOR_NAME } from './mentions.ts'
import { clip } from './prompt.ts'
import type { SwarmRuntime } from './runtime.ts'
import type { BoardPost, DeliveryOutcome } from './types.ts'
import type { SnapshotCurrent } from './snapshot-types.ts'

/** Events one member's "current" read inspects at the tail of its log. */
export const TAIL_EVENTS = 40
/** Most posts one rebuild produces, and the absolute read cap that bounds it. */
export const BOARD_POSTS_MAX = 400
/** Extra candidate calls read beyond the board limit, for unparseable or foreign calls. */
export const BOARD_CALL_MARGIN = 8
/** Candidate calls read in parallel while the rebuild pairs results. */
export const BOARD_READ_CONCURRENCY = 8
/** Events one candidate call's read returns after it, enough to include its result. */
export const BOARD_CONTEXT_AFTER = 4
/** Longest assistant text kept in a `current` snippet. */
export const SNIPPET_CHARS = 160
/** Longest goal text taken from a member's first user message. */
export const GOAL_CHARS = 320
/** How long one fact about one session is reused. */
export const SESSION_FACT_TTL_MS = 5_000
/** Most sessions one cache keeps. */
export const SESSION_FACT_CACHE_LIMIT = 32
/** Most parent hops walked when resolving a session to its tree root. */
export const ROOT_HOP_LIMIT = 8
/** The one tool whose calls rebuild a board. */
const POST_TOOL = 'swarm_post'

/** One raw-log event header, as `listEvents` returns it. */
interface LogRecord {
  readonly seq: number
  readonly type: string
  readonly time: number
}

/** One full event, as `readEvent` returns it. */
interface LogEvent extends LogRecord {
  readonly data: unknown
}

/** One scanned event document: its header plus the semantic text a scan matched. */
interface SearchDocument extends LogRecord {
  readonly text: string
}

/** One predicate of the host's event scan. */
type EventFilter =
  | { readonly kind: 'type'; readonly values: readonly string[] }
  | { readonly kind: 'text'; readonly text: string }

/** One event plus the window the host returned with it. */
interface EventWindow {
  readonly target: LogEvent
  readonly events: readonly LogEvent[]
  readonly inheritedEventCount?: number
  readonly session?: { readonly parentSession?: string }
}

/** The slice of the host `sessionQuery` service this plugin reads. */
export interface SessionQueryLike {
  listEvents(sessionId: string): Promise<readonly LogRecord[]>
  /**
   * Scan the whole log for matching events without reading them one by one.
   *
   * Present on current hosts; without it the rebuild falls back to the event
   * headers from `listEvents` plus one read per candidate.
   */
  filterEvents?(sessionId: string, filters: readonly EventFilter[]): Promise<readonly SearchDocument[]>
  readEvent(request: {
    readonly sessionId: string
    readonly seq: number
    readonly before?: number
    readonly after?: number
  }): Promise<EventWindow>
  /** Present on current hosts; the root walk degrades to the requested id without it. */
  readTitleSnapshot?(sessionId: string): Promise<{ readonly session: { readonly parentSession?: string } }>
}

/** The facts one snapshot needs from the session log. */
export interface SessionFacts {
  /** What this session is doing now, or `null` when it cannot be read. */
  current(sessionId: string): Promise<SnapshotCurrent | null>
  /** The session's first user message, bounded, or `undefined` when it has none. */
  goal(sessionId: string): Promise<string | undefined>
  /** Posts rebuilt from the coordinator's log, or `undefined` when it has none. */
  board(coordinatorId: string, limit: number): Promise<readonly BoardPost[] | undefined>
  /** The tree root this session belongs to: itself for a root, its ancestor otherwise. */
  root(sessionId: string): Promise<string>
}

/** Facts for a composition without the session-query service. */
export const NO_SESSION_FACTS: SessionFacts = {
  current: async () => null,
  goal: async () => undefined,
  board: async () => undefined,
  root: async sessionId => sessionId,
}

/** One recipient that did not receive a rebuilt post. */
interface FailedDelivery {
  readonly name: string
  readonly reason: string
}

/** What one `tool/result` says about the call it answers. */
interface ToolOutcome {
  readonly callId: string
  readonly isError: boolean
  readonly text: string
  readonly code?: string
  readonly reason?: string
}

/**
 * Build the readers and their caches for one route registration.
 *
 * The service is resolved per call rather than captured: a composition may
 * compose `sessionQuery` after this registration, and a captured miss would
 * disable the session-log facts for the route's whole lifetime.
 * @param runtime - services, store and configuration.
 * @returns the facts reader.
 */
export function createSessionFacts(runtime: SwarmRuntime): SessionFacts {
  const currents = new TtlLruCache<string, SnapshotCurrent | null>(SESSION_FACT_CACHE_LIMIT, SESSION_FACT_TTL_MS)
  const goals = new TtlLruCache<string, string | undefined>(SESSION_FACT_CACHE_LIMIT, SESSION_FACT_TTL_MS)
  const boards = new TtlLruCache<string, readonly BoardPost[] | undefined>(SESSION_FACT_CACHE_LIMIT, SESSION_FACT_TTL_MS)
  const roots = new TtlLruCache<string, string>(SESSION_FACT_CACHE_LIMIT, SESSION_FACT_TTL_MS * 6)
  const service = (): SessionQueryLike | undefined => {
    const query = runtime.ctx.get('sessionQuery') as SessionQueryLike | undefined
    if (query === undefined
      || typeof query.listEvents !== 'function'
      || typeof query.readEvent !== 'function') {
      return undefined
    }
    return query
  }

  return {
    async current(sessionId) {
      const hit = currents.get(sessionId)
      if (hit !== undefined) return hit.value
      const query = service()
      // No service is not a fact about the session, so it is never cached.
      if (query === undefined) return null
      const value = await readCurrent(query, sessionId).catch(() => null)
      currents.set(sessionId, value)
      return value
    },
    async goal(sessionId) {
      const hit = goals.get(sessionId)
      if (hit !== undefined) return hit.value
      const query = service()
      if (query === undefined) return undefined
      const value = await readGoal(query, sessionId).catch(() => undefined)
      goals.set(sessionId, value)
      return value
    },
    async board(coordinatorId, limit) {
      const hit = boards.get(coordinatorId)
      if (hit !== undefined) return hit.value
      const query = service()
      if (query === undefined) return undefined
      const value = await readBoard(query, coordinatorId, limit).catch(() => undefined)
      boards.set(coordinatorId, value)
      return value
    },
    async root(sessionId) {
      const hit = roots.get(sessionId)
      if (hit !== undefined) return hit.value
      const query = service()
      if (query === undefined) return sessionId
      const value = await readRoot(query, sessionId).catch(() => sessionId)
      roots.set(sessionId, value)
      return value
    },
  }
}

/** What one member session is doing now. */
async function readCurrent(query: SessionQueryLike, sessionId: string): Promise<SnapshotCurrent | null> {
  const records = await query.listEvents(sessionId)
  const tail = records.slice(-TAIL_EVENTS)
  for (let index = tail.length - 1; index >= 0; index -= 1) {
    const record = tail[index]
    if (record === undefined) continue
    if (record.type === 'turn/end') {
      return { kind: 'idle', label: '', snippet: '', at: record.time }
    }
    if (record.type !== 'tool/call' && record.type !== 'assistant/message') continue
    const event = await readOne(query, sessionId, record.seq)
    if (event === undefined) return null
    if (record.type === 'tool/call') {
      const call = toolCallOf(event)
      return call === undefined ? null : { kind: 'tool', label: call.name, snippet: '', at: event.time }
    }
    const text = messageTextOf(event.data)
    // An empty assistant message (a max-tokens step) says nothing; keep looking.
    if (text === '') continue
    return { kind: 'message', label: '', snippet: clip(text, SNIPPET_CHARS), at: event.time }
  }
  return null
}

/** The member's own first user message, skipping a fork's inherited history. */
async function readGoal(query: SessionQueryLike, sessionId: string): Promise<string | undefined> {
  const records = await query.listEvents(sessionId)
  const users = records.filter(record => record.type === 'user/message')
  const first = users[0]
  if (first === undefined) return undefined
  const window = await query.readEvent({ sessionId, seq: first.seq })
  // A fork child inherits its parent's log; the brief is the first user message
  // after that prefix, not the conversation's opening prompt.
  const inherited = window.inheritedEventCount ?? 0
  const candidate = users.find(record => record.seq >= inherited) ?? first
  const event = candidate.seq === first.seq
    ? window.target
    : await readOne(query, sessionId, candidate.seq)
  const text = event === undefined ? '' : messageTextOf(event.data)
  return text === '' ? undefined : clip(text, GOAL_CHARS)
}

/**
 * Rebuild the board from the coordinator's `swarm_post` calls.
 *
 * A conversation can hold thousands of events with its board calls near the
 * start, so distance in the log must not matter:
 *
 * 1. One semantic scan of the session finds every `tool/call` whose text names
 *    `swarm_post`, wherever it sits. The scan reads the log once inside the
 *    service and returns documents, not events.
 * 2. Only those calls are read, newest first, a few at a time, each with a
 *    small trailing window so its `tool/result` arrives with it.
 *
 * A host without the scanner falls back to the event headers from one
 * `listEvents` call and one read per candidate, stopping as soon as the board
 * limit is reached. Either way the work is bounded: at most one scan plus
 * {@link BOARD_POSTS_MAX} reads, and the answer is cached by the caller.
 */
async function readBoard(
  query: SessionQueryLike,
  coordinatorId: string,
  limit: number,
): Promise<readonly BoardPost[] | undefined> {
  const wanted = Math.min(limit, BOARD_POSTS_MAX)
  const candidates = await findPostCandidates(query, coordinatorId, wanted)
  if (candidates.length === 0) return undefined
  const outcomes = new Map<string, ToolOutcome>()
  const found: Array<{ readonly event: LogEvent; readonly text: string; readonly to: readonly string[]; readonly callId: string }> = []
  for (let start = 0; start < candidates.length; start += BOARD_READ_CONCURRENCY) {
    const batch = candidates.slice(start, start + BOARD_READ_CONCURRENCY)
    const windows = await Promise.all(batch.map(seq => readWindow(query, coordinatorId, seq)))
    for (const window of windows) {
      if (window === undefined) continue
      for (const event of window.events) {
        const outcome = toolResultOf(event)
        if (outcome !== undefined) outcomes.set(outcome.callId, outcome)
      }
      const call = toolCallOf(window.target)
      if (call === undefined || call.name !== POST_TOOL) continue
      const parsed = parsePostArguments(call.arguments)
      if (parsed === undefined) continue
      found.push({ event: window.target, text: parsed.text, to: parsed.to, callId: call.callId })
      if (found.length >= wanted) break
    }
    if (found.length >= wanted) break
  }
  if (found.length === 0) return undefined
  const posts = found
    .sort((left, right) => left.event.seq - right.event.seq)
    .map((entry) => {
      const recipients = recipientsOf(entry.to, outcomes.get(entry.callId))
      return {
        seq: 0,
        from: COORDINATOR_NAME,
        to: recipients.names,
        text: entry.text,
        time: entry.event.time,
        delivery: recipients.delivery,
      }
    })
  return posts.slice(-wanted).map((post, index) => ({ ...post, seq: index + 1 }))
}

/**
 * Sequence numbers of the calls to read, newest first.
 *
 * The semantic scan answers exactly the `tool/call` events whose text starts
 * with the tool name, so a call for another tool that merely mentions
 * `swarm_post` in its arguments is not a candidate. Without the scan, every
 * `tool/call` header is a candidate and the reader stops early on position.
 */
async function findPostCandidates(
  query: SessionQueryLike,
  sessionId: string,
  wanted: number,
): Promise<number[]> {
  const cap = Math.min(wanted + BOARD_CALL_MARGIN, BOARD_POSTS_MAX)
  if (typeof query.filterEvents === 'function') {
    try {
      const hits = await query.filterEvents(sessionId, [
        { kind: 'type', values: ['tool/call'] },
        { kind: 'text', text: POST_TOOL },
      ])
      const matched = hits
        .filter(hit => firstLine(hit.text) === POST_TOOL)
        .map(hit => hit.seq)
        .sort((left, right) => left - right)
      // A scan that answered is the whole answer: no matches means this
      // conversation never posted, and the header fallback would only re-read
      // the same log.
      return matched.slice(-cap).reverse()
    } catch {
      // A host whose scanner cannot answer still gets the header fallback.
    }
  }
  const records = await query.listEvents(sessionId)
  const calls = records
    .filter(record => record.type === 'tool/call')
    .map(record => record.seq)
    .sort((left, right) => left - right)
  return calls.slice(-BOARD_POSTS_MAX).reverse()
}

/** The first line of a scanned document, which is the event's tool name. */
function firstLine(text: string): string {
  const newline = text.indexOf('\n')
  return (newline < 0 ? text : text.slice(0, newline)).trim()
}

/**
 * Read one candidate call plus the events right after it.
 * @param query - the host service.
 * @param sessionId - session to read.
 * @param seq - the candidate call's sequence number.
 * @returns the window, or `undefined` when the read fails.
 */
async function readWindow(
  query: SessionQueryLike,
  sessionId: string,
  seq: number,
): Promise<EventWindow | undefined> {
  try {
    return await query.readEvent({ sessionId, seq, after: BOARD_CONTEXT_AFTER })
  } catch {
    // A dropped or moved event costs that post, not the board.
    return undefined
  }
}

/** One full event, or `undefined` when the read fails. */
async function readOne(query: SessionQueryLike, sessionId: string, seq: number): Promise<LogEvent | undefined> {
  try {
    return (await query.readEvent({ sessionId, seq })).target
  } catch {
    // A host that moved or dropped the session: the panel shows nothing for it.
    return undefined
  }
}

/** Resolve one session to the root of its tree by walking `parentSession`. */
async function readRoot(query: SessionQueryLike, sessionId: string): Promise<string> {
  if (typeof query.readTitleSnapshot !== 'function') return sessionId
  let current = sessionId
  for (let hop = 0; hop < ROOT_HOP_LIMIT; hop += 1) {
    const observation = await query.readTitleSnapshot(current)
    const parent = observation.session.parentSession
    if (parent === undefined || parent === '') return current
    current = parent
  }
  return current
}

/** Parse one `swarm_post` call's arguments. */
function parsePostArguments(raw: string): { readonly text: string; readonly to: readonly string[] } | undefined {
  if (raw === '') return undefined
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    // Malformed arguments never produced a post.
    return undefined
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return undefined
  const record = parsed as { readonly text?: unknown; readonly to?: unknown }
  if (typeof record.text !== 'string' || record.text === '') return undefined
  const to = Array.isArray(record.to)
    ? record.to.filter((name): name is string => typeof name === 'string')
    : []
  return { text: record.text, to }
}

/** Recipients and delivery for one rebuilt post. */
function recipientsOf(
  declared: readonly string[],
  outcome: ToolOutcome | undefined,
): { readonly names: readonly string[]; readonly delivery: readonly DeliveryOutcome[] } {
  if (outcome === undefined) {
    // The call has no result in the scanned window: the post exists, what
    // reached whom does not.
    return { names: dedupe(declared), delivery: [] }
  }
  const parsed = parseDelivery(outcome.text)
  if (outcome.isError) {
    const names = parsed.delivered.length + parsed.failed.length > 0
      ? dedupe([...parsed.delivered, ...parsed.failed.map(entry => entry.name)])
      : dedupe(declared)
    return {
      names,
      delivery: names.map(name => ({
        name,
        outcome: 'failed',
        ...(outcome.code === undefined ? {} : { code: outcome.code }),
        ...(outcome.reason === undefined ? {} : { reason: outcome.reason }),
      })),
    }
  }
  const names = dedupe([...parsed.delivered, ...parsed.failed.map(entry => entry.name)])
  return {
    names: names.length > 0 ? names : dedupe(declared),
    delivery: [
      ...parsed.delivered.map(name => ({ name, outcome: 'delivered' as const })),
      ...parsed.failed.map(entry => ({
        name: entry.name,
        outcome: 'failed' as const,
        reason: clip(entry.reason, 120),
      })),
    ],
  }
}

/**
 * Read one `swarm_post` result's delivery clauses.
 *
 * The result text is this plugin's own format — `Delivered to @a, @b.` and
 * `Not delivered: @c (CODE: reason); @d (reason).` — which is why it can be
 * read back exactly.
 */
function parseDelivery(text: string): {
  readonly delivered: readonly string[]
  readonly failed: readonly FailedDelivery[]
} {
  const deliveredClause = /Delivered to ([^.]+)\./.exec(text)?.[1]
  const delivered = deliveredClause === undefined ? [] : namesIn(deliveredClause)
  const failed: FailedDelivery[] = []
  const marker = text.indexOf('Not delivered:')
  if (marker >= 0) {
    const clause = text.slice(marker + 'Not delivered:'.length)
    // A reason is arbitrary text and can carry parentheses of its own (a
    // harness code such as "does not accept follow-up input (NOT_CONTINUABLE)"),
    // so the capture allows one nested pair instead of stopping at the first
    // closing bracket and truncating the reason.
    const entry = /(@[A-Za-z0-9_-]+(?:,\s*@[A-Za-z0-9_-]+)*)\s*\(((?:[^()]|\([^()]*\))*)\)/g
    for (const match of clause.matchAll(entry)) {
      const names = namesIn(match[1] ?? '')
      const reason = (match[2] ?? '').trim()
      for (const name of names) failed.push({ name, reason })
    }
  }
  return { delivered, failed }
}

/** Member names out of one `@a, @b` list. */
function namesIn(list: string): string[] {
  return list
    .split(',')
    .map(part => part.trim().replace(/^@/, ''))
    .filter(name => name !== '')
}

/** Keep the first occurrence of each name. */
function dedupe(names: readonly string[]): string[] {
  const seen = new Set<string>()
  const result: string[] = []
  for (const name of names) {
    if (seen.has(name)) continue
    seen.add(name)
    result.push(name)
  }
  return result
}

/** One `tool/call` payload, when the event is one. */
function toolCallOf(event: LogEvent): { readonly callId: string; readonly name: string; readonly arguments: string } | undefined {
  if (event.type !== 'tool/call') return undefined
  const data = asRecord(event.data)
  if (data === undefined) return undefined
  const { callId, name, arguments: raw } = data
  if (typeof callId !== 'string' || typeof name !== 'string') return undefined
  return { callId, name, arguments: typeof raw === 'string' ? raw : '' }
}

/** One `tool/result` payload, when the event is one. */
function toolResultOf(event: LogEvent): ToolOutcome | undefined {
  if (event.type !== 'tool/result') return undefined
  const data = asRecord(event.data)
  const message = asRecord(data?.message)
  const source = asRecord(message?.source)
  const callId = typeof message?.toolCallId === 'string'
    ? message.toolCallId
    : typeof source?.callId === 'string' ? source.callId : undefined
  if (callId === undefined) return undefined
  const error = asRecord(data?.error)
  return {
    callId,
    isError: message?.isError === true,
    text: messageTextOf(data),
    ...(typeof error?.code === 'string' ? { code: error.code } : {}),
    ...(typeof error?.reason === 'string' ? { reason: clip(error.reason, 120) } : {}),
  }
}

/** Text of one message-shaped event payload. */
function messageTextOf(data: unknown): string {
  const record = asRecord(data)
  if (record === undefined) return ''
  const direct = textOfContent(record.content)
  if (direct !== '') return direct
  const message = asRecord(record.message)
  return message === undefined ? '' : textOfContent(message.content)
}

/** Join every text block of one message content array. */
function textOfContent(content: unknown): string {
  if (typeof content === 'string') return content.trim()
  if (!Array.isArray(content)) return ''
  const parts: string[] = []
  for (const block of content) {
    const record = asRecord(block)
    if (record?.type === 'text' && typeof record.text === 'string') parts.push(record.text)
  }
  return parts.join('\n').trim()
}

/** Narrow one unknown payload to a plain record. */
function asRecord(value: unknown): Record<string, unknown> | undefined {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? value as Record<string, unknown>
    : undefined
}
