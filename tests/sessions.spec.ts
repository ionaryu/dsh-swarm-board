/**
 * Session-log facts: what a member is doing, its goal when the store lost the
 * brief, a rebuilt board, and the root walk that makes a member-scoped panel
 * find its coordinator's swarm.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Context } from '@deepseek-ai/cordis'
import { resolveConfig } from '../src/config.ts'
import {
  BOARD_SCAN_EVENTS,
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
 * @returns the service and the calls it recorded.
 */
function fakeQuery(sessions: Readonly<Record<string, FakeSession>>): {
  readonly query: SessionQueryLike
  readonly lists: string[]
  readonly reads: ReadRequest[]
} {
  const lists: string[] = []
  const reads: ReadRequest[] = []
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
  return { query, lists, reads }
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

  it('scans only the capped tail of the log', async () => {
    const events: FakeEvent[] = [call(0, 'swarm_post', { text: 'too old' })]
    for (let seq = 1; seq < 30; seq += 1) {
      events.push({ seq, type: 'step/start', time: NOW + seq, data: { turn: 1, step: 1 } })
    }
    events.push(call(40, 'swarm_post', { text: 'fresh' }))
    const { query } = fakeQuery({ coordinator: { events } })
    const facts = createSessionFacts(runtimeWith(query))
    expect((await facts.board('coordinator', 50))?.map(post => post.text)).toEqual(['too old', 'fresh'])

    // A post older than the scan window is not recovered.
    const deep: FakeEvent[] = [call(0, 'swarm_post', { text: 'ancient' })]
    for (let seq = 1; seq <= BOARD_SCAN_EVENTS + 20; seq += 1) {
      deep.push({ seq, type: 'step/start', time: NOW + seq, data: { turn: 1, step: 1 } })
    }
    const second = fakeQuery({ coordinator: { events: deep } })
    expect(await createSessionFacts(runtimeWith(second.query)).board('coordinator', 50)).toBeUndefined()
  })

  it('never asks the host for a window larger than it allows', async () => {
    const events: FakeEvent[] = [call(0, 'swarm_post', { text: 'first' })]
    for (let seq = 1; seq <= 120; seq += 1) {
      events.push({ seq, type: 'step/start', time: NOW + seq, data: { turn: 1, step: 1 } })
    }
    events.push(call(121, 'swarm_post', { text: 'last' }))
    const { query, reads } = fakeQuery({ coordinator: { events } })
    const facts = createSessionFacts(runtimeWith(query))
    await facts.board('coordinator', 50)
    expect(reads.length).toBeGreaterThan(1)
    for (const read of reads) expect(read.before).toBeLessThanOrEqual(49)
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
