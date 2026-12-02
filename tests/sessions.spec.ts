/**
 * Session-log facts: what a member is doing, its goal when the store lost the
 * brief, a rebuilt board, and the root walk that makes a member-scoped panel
 * find its coordinator's swarm.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Context } from '@deepseek-ai/cordis'
import { resolveConfig } from '../src/config.ts'
import {
  BOARD_CALL_MARGIN,
  BOARD_POSTS_MAX,
  GOAL_CHARS,
  ROOT_HOP_LIMIT,
  SNIPPET_CHARS,
  TAIL_EVENTS,
  createSessionFacts,
  type SessionQueryLike,
} from '../src/sessions.ts'
import type { SwarmRuntime } from '../src/runtime.ts'
import { SwarmStore } from '../src/store.ts'

const NOW = 1_700_000_000_000

/** One raw-log event a fake session holds. */
interface FakeEvent {
  readonly seq: number
  readonly type: string
  readonly time: number
  readonly data: unknown
}

/** One fake session's log plus its fork prefix and parent. */
interface FakeSession {
  readonly events: readonly FakeEvent[]
  readonly inherited?: number
  readonly parent?: string
}

/** What one fake read was asked for. */
interface ReadRequest {
  readonly sessionId: string
  readonly seq: number
  readonly before: number
  readonly after: number
}

/**
 * The host service, faked at the event-log level.
 * @param sessions - one entry per session id.
 * @param options - `withScan: false` models a host without the event scanner.
 * @returns the service and the calls it recorded.
 */
function fakeQuery(
  sessions: Readonly<Record<string, FakeSession>>,
  options: { readonly withScan?: boolean } = {},
): {
  readonly query: SessionQueryLike
  readonly lists: string[]
  readonly reads: ReadRequest[]
  readonly scans: string[]
} {
  const lists: string[] = []
  const reads: ReadRequest[] = []
  const scans: string[] = []
  const query: SessionQueryLike = {
    async listEvents(sessionId) {
      lists.push(sessionId)
      const session = sessions[sessionId]
      if (session === undefined) throw new Error(`no session ${sessionId}`)
      return session.events.map(event => ({ seq: event.seq, type: event.type, time: event.time }))
    },
    async readEvent(request) {
      reads.push({
        sessionId: request.sessionId,
        seq: request.seq,
        before: request.before ?? 0,
        after: request.after ?? 0,
      })
      const session = sessions[request.sessionId]
      if (session === undefined) throw new Error(`no session ${request.sessionId}`)
      const target = session.events.find(event => event.seq === request.seq)
      if (target === undefined) throw new Error(`no event ${String(request.seq)}`)
      const before = request.before ?? 0
      const after = request.after ?? 0
      const window = session.events.filter(event =>
        event.seq >= request.seq - before && event.seq <= request.seq + after)
      return {
        target,
        events: window,
        inheritedEventCount: session.inherited,
        session: { parentSession: session.parent },
      }
    },
    async readTitleSnapshot(sessionId) {
      const session = sessions[sessionId]
      if (session === undefined) throw new Error(`no session ${sessionId}`)
      return { session: { parentSession: session.parent } }
    },
  }
  if (options.withScan !== false) {
    // The real scanner: one pass over the log, semantic text per event, ANDed
    // filters, literal case-insensitive matches, ascending seq order.
    query.filterEvents = async (sessionId, filters) => {
      scans.push(sessionId)
      const session = sessions[sessionId]
      if (session === undefined) throw new Error(`no session ${sessionId}`)
      const types = filters.flatMap(filter => (filter.kind === 'type' ? filter.values : []))
      const texts = filters.flatMap(filter => (filter.kind === 'text' ? [filter.text] : []))
      return session.events
        .map(event => ({ seq: event.seq, type: event.type, time: event.time, text: documentText(event) }))
        .filter(document => types.length === 0 || types.includes(document.type))
        .filter(document => texts.every(text => containsText(document.text, text)))
    }
  }
  return { query, lists, reads, scans }
}

/** Semantic text the host indexes for one event. */
function documentText(event: FakeEvent): string {
  const data = (event.data ?? {}) as Record<string, unknown>
  switch (event.type) {
    case 'tool/call':
      return [data.name, data.arguments]
        .filter((part): part is string => typeof part === 'string' && part !== '')
        .map(part => part.trim())
        .join('\n')
    case 'tool/result': {
      const message = (data.message ?? {}) as { content?: Array<{ type: string; text?: string }> }
      return contentText(message.content)
    }
    case 'assistant/message':
    case 'user/message': {
      const message = (data.message ?? data) as { content?: Array<{ type: string; text?: string }> }
      return contentText(message.content)
    }
    default:
      return ''
  }
}

/** Text blocks of one message content array. */
function contentText(content: Array<{ type: string; text?: string }> | undefined): string {
  if (content === undefined) return ''
  return content
    .filter(block => block.type === 'text' && typeof block.text === 'string')
    .map(block => block.text?.trim() ?? '')
    .filter(text => text !== '')
    .join('\n')
}

/** One literal, case-insensitive, whitespace-flexible text match. */
function containsText(haystack: string, needle: string): boolean {
  const normalize = (value: string): string => value.toLowerCase().replace(/\s+/g, ' ')
  return normalize(haystack).includes(normalize(needle))
}

/** A runtime whose context answers `get('sessionQuery')` with the fake. */
function runtimeWith(query: SessionQueryLike | undefined): SwarmRuntime {
  const ctx = {
    logger: { warn: () => {} },
    get: (name: string) => (name === 'sessionQuery' ? query : undefined),
  }
  return {
    ctx: ctx as unknown as Context,
    store: new SwarmStore({ boardLimit: 50, now: () => NOW }),
    config: resolveConfig({}),
  }
}

/** One `tool/call` event. */
function call(seq: number, name: string, args: unknown, time = NOW + seq): FakeEvent {
  return { seq, type: 'tool/call', time, data: { callId: `c${String(seq)}`, name, arguments: JSON.stringify(args) } }
}

/** One `tool/result` event answering `callSeq`. */
function result(
  seq: number,
  callSeq: number,
  text: string,
  options: { readonly isError?: boolean; readonly code?: string; readonly reason?: string } = {},
): FakeEvent {
  return {
    seq,
    type: 'tool/result',
    time: NOW + seq,
    data: {
      message: {
        role: 'tool',
        toolCallId: `c${String(callSeq)}`,
        isError: options.isError === true,
        content: [{ type: 'text', text }],
      },
      ...(options.code === undefined ? {} : { error: { name: 'ToolError', code: options.code, reason: options.reason } }),
    },
  }
}

/** One assistant message event. */
function assistant(seq: number, text: string): FakeEvent {
  return {
    seq,
    type: 'assistant/message',
    time: NOW + seq,
    data: { turn: 1, step: 1, message: { role: 'assistant', content: [{ type: 'text', text }] }, stream: [] },
  }
}

/**
 * A log of `total` events with post calls wherever the test puts them.
 * @param posts - one board call per entry; each gets its own result right after.
 * @param total - length of the log.
 * @returns the event list, in ascending sequence order.
 */
function longLog(
  posts: ReadonlyArray<{ readonly seq: number; readonly text: string }>,
  total = 2_000,
): FakeEvent[] {
  const events: FakeEvent[] = []
  for (let seq = 0; seq < total; seq += 1) {
    events.push({ seq, type: 'step/start', time: NOW + seq, data: { turn: 1, step: 1 } })
  }
  for (const post of posts) {
    // Each call is followed by its result, spaced so no two entries overlap.
    events[post.seq] = call(post.seq, 'swarm_post', { text: post.text, to: ['parser'] })
    events[post.seq + 1] = result(post.seq + 1, post.seq, 'Posted #1. Delivered to @parser.')
  }
  return events
}

afterEach(() => {
  vi.useRealTimers()
})

describe('current activity', () => {
  it('reports the running tool by name', async () => {
    const { query } = fakeQuery({
      member: { events: [assistant(0, 'starting'), call(1, 'swarm_read', {})] },
    })
    const facts = createSessionFacts(runtimeWith(query))
    expect(await facts.current('member')).toEqual({
      kind: 'tool',
      label: 'swarm_read',
      snippet: '',
      at: NOW + 1,
    })
  })

  it('reports the last assistant text, clipped', async () => {
    const long = 'x'.repeat(400)
    const { query } = fakeQuery({ member: { events: [call(0, 'swarm_read', {}), assistant(1, long)] } })
    const facts = createSessionFacts(runtimeWith(query))
    const current = await facts.current('member')
    expect(current?.kind).toBe('message')
    expect(current?.snippet).toHaveLength(SNIPPET_CHARS)
    expect(current?.snippet.endsWith('…')).toBe(true)
    expect(current?.at).toBe(NOW + 1)
  })

  it('reports idle with the time the last turn ended', async () => {
    const { query } = fakeQuery({
      member: {
        events: [
          call(0, 'swarm_read', {}),
          result(1, 0, 'ok'),
          assistant(2, 'done'),
          { seq: 3, type: 'turn/end', time: NOW + 3, data: { turn: 1, reason: { kind: 'done' } } },
        ],
      },
    })
    const facts = createSessionFacts(runtimeWith(query))
    expect(await facts.current('member')).toEqual({ kind: 'idle', label: '', snippet: '', at: NOW + 3 })
  })

  it('takes the newest relevant event, and inspects only the tail', async () => {
    const events: FakeEvent[] = [call(0, 'swarm_read', {})]
    for (let seq = 1; seq < TAIL_EVENTS + 20; seq += 1) {
      events.push({ seq, type: 'step/start', time: NOW + seq, data: { turn: 1, step: 1 } })
    }
    const { query } = fakeQuery({ member: { events } })
    const facts = createSessionFacts(runtimeWith(query))
    // The only tool call sits before the inspected tail, so nothing is reported.
    expect(await facts.current('member')).toBeNull()
  })

  it('swallows a failed read into null and caches it', async () => {
    const facts = createSessionFacts(runtimeWith(undefined))
    expect(await facts.current('missing')).toBeNull()
    const { query, lists } = fakeQuery({ })
    const cached = createSessionFacts(runtimeWith(query))
    expect(await cached.current('missing')).toBeNull()
    expect(await cached.current('missing')).toBeNull()
    expect(lists).toEqual(['missing'])
  })
})

describe('goal recovery', () => {
  it('returns the first user message, clipped', async () => {
    const brief = 'Own packages/parser. '.repeat(40)
    const { query } = fakeQuery({
      member: {
        events: [
          { seq: 0, type: 'user/message', time: NOW, data: { role: 'user', content: [{ type: 'text', text: brief }], source: { kind: 'user' } } },
          assistant(1, 'on it'),
        ],
      },
    })
    const facts = createSessionFacts(runtimeWith(query))
    const goal = await facts.goal('member')
    expect(goal).toHaveLength(GOAL_CHARS)
    expect(goal?.endsWith('…')).toBe(true)
  })

  it('skips a fork\'s inherited history', async () => {
    const { query } = fakeQuery({
      member: {
        inherited: 2,
        events: [
          { seq: 0, type: 'user/message', time: NOW, data: { content: [{ type: 'text', text: 'the parent conversation opener' }] } },
          { seq: 1, type: 'assistant/message', time: NOW, data: { message: { content: [{ type: 'text', text: 'parent reply' }] } } },
          { seq: 2, type: 'user/message', time: NOW, data: { content: [{ type: 'text', text: 'Own the parser' }] } },
        ],
      },
    })
    const facts = createSessionFacts(runtimeWith(query))
    expect(await facts.goal('member')).toBe('Own the parser')
  })

  it('answers undefined when the session has no user message', async () => {
    const { query } = fakeQuery({ member: { events: [assistant(0, 'hi')] } })
    expect(await createSessionFacts(runtimeWith(query)).goal('member')).toBeUndefined()
  })
})

describe('board rebuild', () => {
  it('pairs each call with its result and numbers posts in event order', async () => {
    const { query } = fakeQuery({
      coordinator: {
        events: [
          call(0, 'swarm_post', { text: 'split the work', to: ['parser'] }),
          result(1, 0, 'Posted #1. Delivered to @parser.'),
          { seq: 2, type: 'assistant/message', time: NOW + 2, data: { message: { content: [{ type: 'text', text: 'next' }] } } },
          call(3, 'swarm_post', { text: 'status?', to: ['parser', 'docs'] }),
          result(4, 3, 'Posted #2. Delivered to @parser. Not delivered: @docs (NOT_CONTINUABLE: no follow-up).'),
          call(5, 'swarm_status', {}),
        ],
      },
    })
    const facts = createSessionFacts(runtimeWith(query))
    const posts = await facts.board('coordinator', 50)
    expect(posts?.map(post => [post.seq, post.from, post.text, post.to])).toEqual([
      [1, 'lead', 'split the work', ['parser']],
      [2, 'lead', 'status?', ['parser', 'docs']],
    ])
    expect(posts?.[1]?.delivery).toEqual([
      { name: 'parser', outcome: 'delivered' },
      { name: 'docs', outcome: 'failed', reason: 'NOT_CONTINUABLE: no follow-up' },
    ])
  })

  it('marks every recipient failed when the call itself errored', async () => {
    const { query } = fakeQuery({
      coordinator: {
        events: [
          call(0, 'swarm_post', { text: 'go', to: ['parser'] }),
          result(1, 0, 'tool failed', { isError: true, code: 'SANDBOX', reason: 'denied' }),
        ],
      },
    })
    const posts = await createSessionFacts(runtimeWith(query)).board('coordinator', 50)
    expect(posts?.[0]?.delivery).toEqual([
      { name: 'parser', outcome: 'failed', code: 'SANDBOX', reason: 'denied' },
    ])
  })

  it('keeps a parenthesis inside a delivery reason', async () => {
    const { query } = fakeQuery({
      coordinator: {
        events: [
          call(0, 'swarm_post', { text: 'go', to: ['parser', 'docs'] }),
          result(
            1,
            0,
            'Posted #1. Delivered to @parser. Not delivered: @docs (does not accept follow-up input (NOT_CONTINUABLE)).',
          ),
        ],
      },
    })
    const posts = await createSessionFacts(runtimeWith(query)).board('coordinator', 50)
    // The reason is read to its own closing bracket, not cut at the first one.
    expect(posts?.[0]?.delivery).toEqual([
      { name: 'parser', outcome: 'delivered' },
      { name: 'docs', outcome: 'failed', reason: 'does not accept follow-up input (NOT_CONTINUABLE)' },
    ])
  })

  it('keeps the newest posts up to the board limit and renumbers them', async () => {
    const events: FakeEvent[] = []
    for (let index = 0; index < 6; index += 1) {
      events.push(call(index * 2, 'swarm_post', { text: `post ${String(index)}` }))
      events.push(result(index * 2 + 1, index * 2, 'Posted. No recipients: the post stays on the board for `swarm_read`.'))
    }
    const { query } = fakeQuery({ coordinator: { events } })
    const posts = await createSessionFacts(runtimeWith(query)).board('coordinator', 2)
    expect(posts?.map(post => [post.seq, post.text])).toEqual([[1, 'post 4'], [2, 'post 5']])
  })

  it('finds posts at the start of a two-thousand-event log', async () => {
    // The defect: a conversation this long holds its board calls far outside
    // any fixed tail window, so a windowed scan rebuilds zero posts.
    const events = longLog([
      { seq: 10, text: 'first' },
      { seq: 13, text: 'second' },
      { seq: 16, text: 'third' },
    ])
    expect(events).toHaveLength(2_000)
    const { query, reads, scans } = fakeQuery({ coordinator: { events } })
    const posts = await createSessionFacts(runtimeWith(query)).board('coordinator', 50)
    expect(posts?.map(post => [post.seq, post.text])).toEqual([
      [1, 'first'],
      [2, 'second'],
      [3, 'third'],
    ])
    // One scan, then one read per hit: distance in the log costs nothing.
    expect(scans).toEqual(['coordinator'])
    expect(reads).toHaveLength(3)
    expect(reads.every(read => read.before === 0 && read.after <= 5)).toBe(true)
  })

  it('stops reading once the board limit is reached', async () => {
    const events = longLog(Array.from({ length: 12 }, (_, index) => ({
      seq: 10 + index * 3,
      text: `post ${String(index)}`,
    })))
    const { query, reads } = fakeQuery({ coordinator: { events } })
    const posts = await createSessionFacts(runtimeWith(query)).board('coordinator', 5)
    // The newest five, renumbered from 1.
    expect(posts?.map(post => post.text)).toEqual(['post 7', 'post 8', 'post 9', 'post 10', 'post 11'])
    // One batch of candidate reads, not one read per candidate.
    expect(reads.length).toBeLessThanOrEqual(5 + BOARD_CALL_MARGIN)
  })

  it('falls back to the event headers when the host has no scanner', async () => {
    const events = longLog([
      { seq: 10, text: 'first' },
      { seq: 13, text: 'second' },
    ])
    const { query, reads, scans } = fakeQuery({ coordinator: { events } }, { withScan: false })
    const posts = await createSessionFacts(runtimeWith(query)).board('coordinator', 50)
    expect(posts?.map(post => post.text)).toEqual(['first', 'second'])
    expect(scans).toEqual([])
    expect(reads.length).toBeLessThanOrEqual(BOARD_POSTS_MAX)
  })

  it('bounds its reads at the board maximum', async () => {
    const events = longLog(Array.from({ length: 500 }, (_, index) => ({
      seq: 5 + index * 3,
      text: `post ${String(index)}`,
    })), 2_000)
    const { query, reads } = fakeQuery({ coordinator: { events } })
    const posts = await createSessionFacts(runtimeWith(query)).board('coordinator', 5_000)
    // `boardLimit` is capped by the rebuild, and so is the number of reads.
    expect(posts).toHaveLength(BOARD_POSTS_MAX)
    expect(reads.length).toBeLessThanOrEqual(BOARD_POSTS_MAX)
    // The newest posts survive the cap.
    expect(posts?.at(-1)?.text).toBe('post 499')
  })

  it('answers undefined for a conversation with no post calls', async () => {
    const { query } = fakeQuery({ coordinator: { events: [call(0, 'swarm_status', {})] } })
    expect(await createSessionFacts(runtimeWith(query)).board('coordinator', 50)).toBeUndefined()
  })
})

describe('root resolution', () => {
  it('walks a member to the coordinator that created it', async () => {
    const { query } = fakeQuery({
      coordinator: { events: [assistant(0, 'hi')] },
      member: { events: [assistant(0, 'hi')], parent: 'coordinator' },
    })
    const facts = createSessionFacts(runtimeWith(query))
    expect(await facts.root('member')).toBe('coordinator')
    expect(await facts.root('coordinator')).toBe('coordinator')
  })

  it('stops after the hop limit on a cycle', async () => {
    const { query } = fakeQuery({
      a: { events: [], parent: 'b' },
      b: { events: [], parent: 'a' },
    })
    const facts = createSessionFacts(runtimeWith(query))
    const root = await facts.root('a')
    // A cycle cannot be resolved to a root, so the walk stops at its bound.
    expect(root === 'a' || root === 'b').toBe(true)
    expect(ROOT_HOP_LIMIT).toBeGreaterThan(0)
  })

  it('answers the requested id when the read fails', async () => {
    const facts = createSessionFacts(runtimeWith(undefined))
    expect(await facts.root('stranger')).toBe('stranger')
  })

  it('starts reading when the composition composes the service later', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(NOW)
    const { query } = fakeQuery({
      coordinator: { events: [assistant(0, 'hi')] },
      member: {
        events: [{ seq: 0, type: 'user/message', time: NOW, data: { content: [{ type: 'text', text: 'late goal' }] } }],
        parent: 'coordinator',
      },
    })
    let live: SessionQueryLike | undefined
    const runtime: SwarmRuntime = {
      ctx: {
        logger: { warn: () => {} },
        get: (name: string) => (name === 'sessionQuery' ? live : undefined),
      } as unknown as Context,
      store: new SwarmStore({ boardLimit: 50, now: () => NOW }),
      config: resolveConfig({}),
    }
    const facts = createSessionFacts(runtime)
    expect(await facts.goal('member')).toBeUndefined()
    expect(await facts.root('member')).toBe('member')
    // A captured miss — or a cached one — would disable these facts after the
    // service appears; neither happens.
    live = query
    expect(await facts.goal('member')).toBe('late goal')
    expect(await facts.root('member')).toBe('coordinator')
  })
})

describe('caches', () => {
  it('caps the per-session caches and re-reads evicted sessions', async () => {
    const sessions: Record<string, FakeSession> = {}
    for (let index = 0; index < 40; index += 1) {
      sessions[`s${String(index)}`] = {
        events: [{ seq: 0, type: 'user/message', time: NOW, data: { content: [{ type: 'text', text: `goal ${String(index)}` }] } }],
      }
    }
    const { query, lists } = fakeQuery(sessions)
    const facts = createSessionFacts(runtimeWith(query))
    for (let index = 0; index < 40; index += 1) await facts.goal(`s${String(index)}`)
    expect(lists).toHaveLength(40)
    // The earliest ids fell out of the bounded cache; the newest are still held.
    await facts.goal('s39')
    expect(lists).toHaveLength(40)
    await facts.goal('s0')
    expect(lists).toHaveLength(41)
  })

  it('re-reads one session after the fact TTL', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(NOW)
    const { query, lists } = fakeQuery({
      member: { events: [{ seq: 0, type: 'user/message', time: NOW, data: { content: [{ type: 'text', text: 'goal' }] } }] },
    })
    const facts = createSessionFacts(runtimeWith(query))
    await facts.goal('member')
    await facts.goal('member')
    expect(lists).toHaveLength(1)
    vi.setSystemTime(NOW + 5_001)
    await facts.goal('member')
    expect(lists).toHaveLength(2)
  })
})
