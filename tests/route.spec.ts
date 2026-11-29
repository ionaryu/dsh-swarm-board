/**
 * Route tests: one prefix registration, answered as a Fetch resource, with the
 * credential policy, the 400/404 split, and a null swarm for a conversation
 * that has none.
 */
import { describe, expect, it } from 'vitest'
import type { Context } from '@deepseek-ai/cordis'
import type { SwarmRuntime } from '../src/runtime.ts'
import { resolveConfig } from '../src/config.ts'
import type { BoardPost, Swarm } from '../src/types.ts'
import { SwarmStore } from '../src/store.ts'
import { registerSwarmRoute, SWARM_ROUTE } from '../src/web.ts'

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
function build(options: { readonly withWebServer?: boolean; readonly now?: () => number } = {}): Built {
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
      listDescendants: async () => [],
    },
    get: (name: string) => (name === 'webServer' && options.withWebServer !== false ? webServer : undefined),
  }
  const runtime: SwarmRuntime = {
    ctx: ctx as unknown as Context,
    store,
    config: resolveConfig({}),
  }
  return { runtime, routes, warnings, store, dispose: () => { for (const route of [...routes]) route.resource } }
}

/** Read one request through the registered resource. */
async function read(built: Built, path: string): Promise<{ status: number; body: Record<string, unknown> }> {
  const route = built.routes[0]
  if (route?.resource === undefined) throw new Error('no resource route registered')
  const response = await route.resource(new Request(`http://127.0.0.1:8080${path}`))
  return { status: response.status, body: await response.json() as Record<string, unknown> }
}

describe('registerSwarmRoute', () => {
  it('registers one authenticated prefix resource', () => {
    const built = build()
    const dispose = registerSwarmRoute(built.runtime)
    expect(built.routes).toHaveLength(1)
    expect(built.routes[0]).toMatchObject({ kind: 'prefix', path: SWARM_ROUTE, auth: 'required' })
    expect(typeof built.routes[0]?.resource).toBe('function')
    // Only a resource: the server enforces GET/HEAD on that path, and any other
    // method never reaches plugin code.
    expect(built.routes[0]?.handler).toBeUndefined()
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
