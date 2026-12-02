/**
 * Route tests: the prefix snapshot resource with the credential policy and the
 * 400/404 split, and the exact stop handler with its method, CSRF, content-type
 * and idempotence rules.
 */
import { EventEmitter } from 'node:events'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Context } from '@deepseek-ai/cordis'
import type { SwarmRuntime } from '../src/runtime.ts'
import { resolveConfig } from '../src/config.ts'
import type { BoardPost, Swarm } from '../src/types.ts'
import { SwarmStore } from '../src/store.ts'
import { registerSwarmRoute, STOP_PATH, SWARM_ROUTE } from '../src/web.ts'
import { createSwarmCommand } from '../src/command.ts'
import { stopSwarm } from '../src/stop.ts'

// The route and the command must both stop through this one function; the mock
// wraps the real implementation so behavior is unchanged and only its use is
// observed.
vi.mock('../src/stop.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/stop.ts')>()
  return { ...actual, stopSwarm: vi.fn(actual.stopSwarm) }
})

/** The route registration a fake web server records. */
interface RouteLike {
  readonly kind: string
  readonly path: string
  readonly auth?: string
  readonly handler?: unknown
  resource?(request: Request): Promise<Response>
}

interface Built {
  readonly runtime: SwarmRuntime
  readonly routes: RouteLike[]
  readonly warnings: string[]
  readonly store: SwarmStore
  dispose(): void
}

/**
 * Build a runtime whose `webServer` records the registration.
 * @param options - whether to compose a web server at all, and the store clock.
 * @returns the runtime and what it recorded.
 */
function build(options: {
  readonly withWebServer?: boolean
  readonly now?: () => number
  readonly parents?: Readonly<Record<string, string>>
  readonly rows?: readonly unknown[]
} = {}): Built {
  const routes: RouteLike[] = []
  const warnings: string[] = []
  const store = new SwarmStore({ boardLimit: 50, now: options.now ?? (() => 1_700_000_000_000) })
  const webServer = {
    register: (route: RouteLike) => {
      routes.push(route)
      return () => {
        const at = routes.indexOf(route)
        if (at >= 0) routes.splice(at, 1)
      }
    },
  }
  const ctx = {
    logger: { warn: (...args: unknown[]) => { warnings.push(args.map(String).join(' ')) } },
    subagents: {
      rootOf: () => ({ id: 'coordinator' }),
      listDescendants: async () => options.rows ?? [],
      interrupt: () => {},
    },
    get: (name: string) => {
      if (name === 'webServer') return options.withWebServer === false ? undefined : webServer
      if (name === 'sessionQuery') {
        return {
          listEvents: async () => [],
          readEvent: async () => { throw new Error('no event') },
          readTitleSnapshot: async (sessionId: string) => ({
            session: { parentSession: options.parents?.[sessionId] },
          }),
        }
      }
      return undefined
    },
  }
  const runtime: SwarmRuntime = {
    ctx: ctx as unknown as Context,
    store,
    config: resolveConfig({}),
  }
  return { runtime, routes, warnings, store, dispose: () => { for (const route of [...routes]) route.resource } }
}

/** What one stop request answered. */
interface StopAnswer {
  readonly status: number
  readonly headers: Record<string, string>
  readonly body: Record<string, unknown>
}

/**
 * Drive the exact stop handler with a fake Node exchange.
 * @param built - the built runtime.
 * @param options - method, headers and the JSON body to send.
 * @returns the response status, headers and parsed body.
 */
async function postStop(
  built: Built,
  options: {
    readonly method?: string
    readonly headers?: Readonly<Record<string, string>>
    readonly body?: string
  } = {},
): Promise<StopAnswer> {
  const route = built.routes.find(candidate => candidate.kind === 'exact')
  if (route?.handler === undefined) throw new Error('no handler route registered')
  const request = Object.assign(new EventEmitter(), {
    method: options.method ?? 'POST',
    headers: options.headers ?? {
      host: '127.0.0.1:8080',
      'sec-fetch-site': 'same-origin',
      'content-type': 'application/json',
    },
  })
  let status = 0
  const headers: Record<string, string> = {}
  let text = ''
  const response = {
    writeHead(code: number, sent: Record<string, string>) {
      status = code
      Object.assign(headers, sent)
      return this
    },
    end(chunk?: string) {
      text = chunk ?? ''
    },
  }
  const done = (route.handler as (req: unknown, res: unknown) => Promise<void>)(request, response)
  request.emit('data', Buffer.from(options.body ?? ''))
  request.emit('end')
  await done
  return { status, headers, body: text === '' ? {} : JSON.parse(text) as Record<string, unknown> }
}

/** Read one request through the registered resource. */
async function read(built: Built, path: string): Promise<{ status: number; body: Record<string, unknown> }> {
  const route = built.routes[0]
  if (route?.resource === undefined) throw new Error('no resource route registered')
  const response = await route.resource(new Request(`http://127.0.0.1:8080${path}`))
  return { status: response.status, body: await response.json() as Record<string, unknown> }
}

/** Catalog rows the stop tests report: two members, both idle. */
const IDLE_ROWS = [
  { kind: 'child', id: 'child-1', depth: 1, activity: 'inactive', label: 'worker', name: 'parser' },
  { kind: 'child', id: 'child-2', depth: 1, activity: 'inactive', label: 'verifier', name: 'checks' },
]

/** One swarm with two live members the stop tests can end. */
function stoppedFixture(built: Built): Swarm {
  const swarm = built.store.create({
    title: 'Audit trail',
    task: 'Add an audit trail',
    coordinatorId: 'coordinator',
    provider: 'spawn',
  })
  built.store.addMember(swarm, { name: 'parser', role: 'worker', sessionId: 'child-1', brief: 'Own the parser', createdAt: 1, state: 'running' })
  built.store.addMember(swarm, { name: 'checks', role: 'verifier', sessionId: 'child-2', brief: 'Check it', createdAt: 2, state: 'running' })
  built.store.append(swarm, { from: 'lead', to: ['parser'], text: 'start', time: 3 })
  return swarm
}

beforeEach(() => {
  vi.mocked(stopSwarm).mockClear()
})

describe('POST /stop', () => {
  it('refuses anything but POST', async () => {
    const built = build()
    registerSwarmRoute(built.runtime)
    const answer = await postStop(built, { method: 'GET' })
    expect(answer.status).toBe(405)
    expect(answer.headers.allow).toBe('POST')
  })

  it('requires a same-origin signal before it reads the body', async () => {
    const built = build()
    registerSwarmRoute(built.runtime)
    // Neither Fetch metadata nor a same-host Origin: refused.
    expect((await postStop(built, { headers: { host: '127.0.0.1:8080' } })).status).toBe(403)
    expect((await postStop(built, {
      headers: { host: '127.0.0.1:8080', origin: 'http://evil.example' },
    })).status).toBe(403)
    // Either signal is enough: the browser's own metadata, or a matching Origin.
    expect((await postStop(built, {
      headers: {
        host: '127.0.0.1:8080',
        'sec-fetch-site': 'same-origin',
        'content-type': 'application/json',
      },
      body: JSON.stringify({ sessionId: 'nobody' }),
    })).status).toBe(404)
    expect((await postStop(built, {
      headers: { host: '127.0.0.1:8080', origin: 'http://127.0.0.1:8080', 'content-type': 'application/json' },
      body: JSON.stringify({ sessionId: 'nobody' }),
    })).status).toBe(404)
    // `same-site` is another origin on the same site (another port, or the same
    // host under another scheme): its Origin host can equal the Host header, so
    // the browser's own statement has to be the answer when it is present.
    expect((await postStop(built, {
      headers: {
        host: '127.0.0.1:8080',
        origin: 'http://127.0.0.1:8080',
        'sec-fetch-site': 'same-site',
        'content-type': 'application/json',
      },
      body: JSON.stringify({ sessionId: 'nobody' }),
    })).status).toBe(403)
  })

  it('requires a JSON content type and a bounded JSON body', async () => {
    const built = build()
    registerSwarmRoute(built.runtime)
    const plain = await postStop(built, {
      headers: { host: '127.0.0.1:8080', 'sec-fetch-site': 'same-origin', 'content-type': 'text/plain' },
      body: JSON.stringify({ sessionId: 'coordinator' }),
    })
    expect(plain.status).toBe(415)
    // The media type is what matters; a charset parameter does not change it.
    const parameterised = await postStop(built, {
      headers: {
        host: '127.0.0.1:8080',
        'sec-fetch-site': 'same-origin',
        'content-type': 'application/json; charset=utf-8',
      },
      body: JSON.stringify({ sessionId: 'nobody' }),
    })
    expect(parameterised.status).toBe(404)
    const broken = await postStop(built, { body: 'not json' })
    expect(broken.status).toBe(400)
    expect(broken.body).toEqual({ ok: false, error: 'invalid JSON body' })
    const missing = await postStop(built, { body: JSON.stringify({}) })
    expect(missing.status).toBe(400)
    expect(missing.body).toEqual({ ok: false, error: 'sessionId is required' })
    const huge = await postStop(built, { body: JSON.stringify({ sessionId: 'x'.repeat(5_000) }) })
    expect(huge.status).toBe(413)
  })

  it('answers 404 when the conversation has no swarm', async () => {
    const built = build()
    registerSwarmRoute(built.runtime)
    const answer = await postStop(built, { body: JSON.stringify({ sessionId: 'stranger' }) })
    expect(answer.status).toBe(404)
    expect(answer.body).toEqual({ ok: false, error: 'no swarm in that conversation' })
    expect(stopSwarm).not.toHaveBeenCalled()
  })

  it('stops through the shared implementation and returns the fresh snapshot', async () => {
    const built = build({ rows: IDLE_ROWS })
    const swarm = stoppedFixture(built)
    registerSwarmRoute(built.runtime)
    const answer = await postStop(built, { body: JSON.stringify({ sessionId: 'coordinator' }) })
    expect(answer.status).toBe(200)
    const value = answer.body['value'] as {
      snapshot: { swarm: { status: string; members: unknown[]; counts: { members: { total: number } }; running: unknown[]; posts: Array<{ notice: boolean; text: string }> } }
      stopped: boolean
      alreadyStopped: boolean
      report: { removed: number; idle: number; failures: string[] }
    }
    expect(value.stopped).toBe(true)
    expect(value.alreadyStopped).toBe(false)
    // Two idle members with no activation left to release: both confirmed idle.
    expect(value.report).toEqual({ removed: 2, idle: 2, failures: [] })
    // The stopped swarm reads as finished: closed, no members, nothing running,
    // and the board is kept with the runtime notice on it.
    expect(value.snapshot.swarm.status).toBe('closed')
    expect(value.snapshot.swarm.members).toEqual([])
    expect(value.snapshot.swarm.counts.members.total).toBe(0)
    expect(value.snapshot.swarm.running).toEqual([])
    expect(value.snapshot.swarm.posts.map(post => post.text)).toEqual(['start', 'stopped by the user'])
    expect(value.snapshot.swarm.posts.at(-1)?.notice).toBe(true)
    expect(vi.mocked(stopSwarm)).toHaveBeenCalledTimes(1)
    // The store really is closed, so a second request is idempotent.
    expect(swarm.closed).toBe(true)
  })

  it('resolves a member session to the coordinator swarm', async () => {
    const built = build({ rows: IDLE_ROWS, parents: { 'child-1': 'coordinator' } })
    stoppedFixture(built)
    registerSwarmRoute(built.runtime)
    const answer = await postStop(built, { body: JSON.stringify({ sessionId: 'child-1' }) })
    expect(answer.status).toBe(200)
    const value = answer.body['value'] as {
      snapshot: { viewer: { role: string; member?: string }; swarm: { status: string } }
      stopped: boolean
    }
    expect(value.stopped).toBe(true)
    expect(value.snapshot.swarm.status).toBe('closed')
    expect(value.snapshot.viewer).toEqual({ sessionId: 'child-1', role: 'member', member: 'parser' })
  })

  it('is idempotent for an already stopped swarm', async () => {
    const built = build({ rows: IDLE_ROWS })
    const swarm = stoppedFixture(built)
    built.store.close(swarm)
    registerSwarmRoute(built.runtime)
    const answer = await postStop(built, { body: JSON.stringify({ sessionId: 'coordinator' }) })
    expect(answer.status).toBe(200)
    const value = answer.body['value'] as { stopped: boolean; alreadyStopped: boolean; report: unknown; snapshot: { swarm: { status: string } } }
    expect(value.stopped).toBe(false)
    expect(value.alreadyStopped).toBe(true)
    expect(value.report).toBeNull()
    expect(value.snapshot.swarm.status).toBe('closed')
    expect(stopSwarm).not.toHaveBeenCalled()
  })

  it('stops through the same function as the command', async () => {
    // The command path, on its own swarm.
    const commandBuilt = build({ rows: IDLE_ROWS })
    stoppedFixture(commandBuilt)
    const command = createSwarmCommand(commandBuilt.runtime)
    const result = await command.handler({
      commandId: 'c1' as never,
      agent: { id: 'coordinator' } as never,
      rawInput: 'stop',
      attachments: [],
      signal: new AbortController().signal,
    })
    expect(result.text).toContain('stopped')
    expect(vi.mocked(stopSwarm)).toHaveBeenCalledTimes(1)

    // The route path, on another swarm, must land in the same function.
    const routeBuilt = build({ rows: IDLE_ROWS })
    stoppedFixture(routeBuilt)
    registerSwarmRoute(routeBuilt.runtime)
    await postStop(routeBuilt, { body: JSON.stringify({ sessionId: 'coordinator' }) })
    expect(vi.mocked(stopSwarm)).toHaveBeenCalledTimes(2)
  })
})

describe('registerSwarmRoute', () => {
  it('registers the snapshot resource and the exact stop handler', () => {
    const built = build()
    const dispose = registerSwarmRoute(built.runtime)
    expect(built.routes).toHaveLength(2)
    expect(built.routes[0]).toMatchObject({ kind: 'prefix', path: SWARM_ROUTE, auth: 'required' })
    expect(typeof built.routes[0]?.resource).toBe('function')
    // Only a resource: the server enforces GET/HEAD on that path, and any other
    // method never reaches plugin code.
    expect(built.routes[0]?.handler).toBeUndefined()
    // The mutation needs its own exact handler, because a resource answers GET
    // and HEAD only.
    expect(built.routes[1]).toMatchObject({ kind: 'exact', path: STOP_PATH, auth: 'required' })
    expect(typeof built.routes[1]?.handler).toBe('function')
    expect(built.routes[1]?.resource).toBeUndefined()
    dispose()
    expect(built.routes).toHaveLength(0)
  })

  it('answers a conversation with no swarm as 200 with swarm: null', async () => {
    const built = build()
    registerSwarmRoute(built.runtime)
    const { status, body } = await read(built, `${SWARM_ROUTE}/snapshot?sessionId=coordinator`)
    expect(status).toBe(200)
    expect(body.ok).toBe(true)
    const value = body.value as { swarm: unknown; viewer: unknown; trim: unknown }
    expect(value.swarm).toBeNull()
    expect(value.viewer).toEqual({ sessionId: 'coordinator', role: 'outside' })
    expect(value.trim).toBeNull()
  })

  it('answers the coordinator session with its swarm', async () => {
    const built = build()
    const swarm: Swarm = built.store.create({
      title: 'Audit trail',
      task: 'Add an audit trail',
      coordinatorId: 'coordinator',
      provider: 'spawn',
    })
    built.store.addMember(swarm, {
      name: 'parser',
      role: 'worker',
      sessionId: 'child-1',
      brief: 'Own the parser',
      createdAt: 1,
      state: 'running',
    })
    const post: BoardPost = built.store.append(swarm, { from: 'lead', to: ['parser'], text: 'start', time: 5 })
    built.store.setDelivery(swarm, post, [{ name: 'parser', sessionId: 'child-1', outcome: 'delivered' }])
    registerSwarmRoute(built.runtime)
    const { status, body } = await read(built, `${SWARM_ROUTE}/snapshot?sessionId=coordinator`)
    expect(status).toBe(200)
    const value = body.value as {
      swarm: { title: string; members: unknown[]; posts: unknown[]; counts: { posts: number } }
      viewer: unknown
    }
    expect(value.viewer).toEqual({ sessionId: 'coordinator', role: 'coordinator' })
    expect(value.swarm.title).toBe('Audit trail')
    expect(value.swarm.members).toHaveLength(1)
    expect(value.swarm.posts).toHaveLength(1)
    expect(value.swarm.counts.posts).toBe(1)
  })

  it('rejects a malformed parameter with 400 and names it', async () => {
    const built = build()
    registerSwarmRoute(built.runtime)
    const spaced = await read(built, `${SWARM_ROUTE}/snapshot?sessionId=a%20b`)
    expect(spaced.status).toBe(400)
    expect(spaced.body).toEqual({ ok: false, error: 'sessionId must be 1-200 characters without whitespace' })
    const badPosts = await read(built, `${SWARM_ROUTE}/snapshot?sessionId=x&posts=abc`)
    expect(badPosts.status).toBe(400)
    expect(badPosts.body).toEqual({ ok: false, error: 'posts must be an integer' })
  })

  it('answers an unknown path under the prefix with 404', async () => {
    const built = build()
    registerSwarmRoute(built.runtime)
    const { status, body } = await read(built, `${SWARM_ROUTE}/other`)
    expect(status).toBe(404)
    expect(body).toEqual({ ok: false, error: 'unknown route' })
  })

  it('refuses a request that does not name a conversation', async () => {
    const built = build()
    built.store.create({ title: 'Elsewhere', task: 't', coordinatorId: 'other', provider: 'spawn' })
    registerSwarmRoute(built.runtime)
    // The old parameterless enumeration is gone: without an id there is nothing
    // to read and no list to leak.
    for (const path of [`${SWARM_ROUTE}/snapshot`, `${SWARM_ROUTE}/snapshot?view=all`]) {
      const { status, body } = await read(built, path)
      expect(status).toBe(400)
      expect(body).toEqual({ ok: false, error: 'sessionId is required' })
    }
  })

  it('answers 500 without leaking detail when the projection throws', async () => {
    const built = build({ now: () => { throw new Error('clock unavailable') } })
    registerSwarmRoute(built.runtime)
    const { status, body } = await read(built, `${SWARM_ROUTE}/snapshot?sessionId=coordinator`)
    expect(status).toBe(500)
    expect(body).toEqual({ ok: false, error: 'snapshot failed' })
    expect(built.warnings.join('\n')).toContain('clock unavailable')
  })

  it('registers nothing and warns when the composition has no web server', () => {
    const built = build({ withWebServer: false })
    const dispose = registerSwarmRoute(built.runtime)
    expect(built.routes).toHaveLength(0)
    expect(built.warnings.join('\n')).toContain('no web server')
    expect(() => { dispose() }).not.toThrow()
  })
})
