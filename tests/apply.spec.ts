/**
 * Wiring test: `apply` registers the five tools, the `/swarm` command, and the
 * panel's read route on the services the host provides, and keeps each optional
 * surface optional for compositions that lack it.
 */
import { describe, expect, it } from 'vitest'
import type { Context } from '@deepseek-ai/cordis'
import type { CommandDefinition } from '@deepseek-ai/dsh-commands'
import type { ToolDefinition } from '@deepseek-ai/dsh-tools'
import { apply } from '../src/index.ts'

/** The route registration the fake web server received. */
interface RouteLike {
  readonly kind: string
  readonly path: string
  readonly auth?: string
  resource?(request: Request): Promise<Response>
}

interface Wiring {
  readonly tools: ToolDefinition[]
  readonly commands: CommandDefinition[]
  readonly injected: string[][]
  readonly routes: RouteLike[]
  readonly warnings: string[]
}

interface HostOptions {
  readonly withCommands?: boolean
  readonly withWebServer?: boolean
}

function host(options: HostOptions = {}): { ctx: Context; wiring: Wiring } {
  const wiring: Wiring = { tools: [], commands: [], injected: [], routes: [], warnings: [] }
  const subagents = {
    rootOf: () => ({ id: 'session-lead' }),
    listDescendants: async () => [],
    capacityOf: () => ({ running: 0, limit: 8 }),
    getProvider: (name: string) => ({
      name,
      capabilities: {},
      inheritsParentContext: false,
      prepareContinuable: async () => ({}),
    }),
  }
  const webServer = {
    register: (route: RouteLike) => {
      wiring.routes.push(route)
      return () => {
        const at = wiring.routes.indexOf(route)
        if (at >= 0) wiring.routes.splice(at, 1)
      }
    },
  }
  const services: Record<string, unknown> = { webServer }
  /** A scoped context: `inject` promises the named services and an effect seat. */
  const scoped = (available: readonly string[]): Record<string, unknown> => ({
    ...Object.fromEntries(available.map(name => [name, services[name]])),
    get: (name: string) => (available.includes(name) ? services[name] : undefined),
    logger: { warn: (...args: unknown[]) => { wiring.warnings.push(args.map(String).join(' ')) } },
    effect: (callback: () => (() => void) | void) => {
      const dispose = callback()
      return () => {
        if (typeof dispose === 'function') dispose()
      }
    },
  })
  const ctx = {
    tools: {
      register: (definition: ToolDefinition) => {
        wiring.tools.push(definition)
        return () => {}
      },
    },
    subagents,
    logger: { warn: (...args: unknown[]) => { wiring.warnings.push(args.map(String).join(' ')) } },
    effect: (callback: () => (() => void) | void) => {
      const dispose = callback()
      return () => {
        if (typeof dispose === 'function') dispose()
      }
    },
    get: (name: string) => services[name],
    inject: (names: string[], callback: (context: unknown) => void) => {
      wiring.injected.push(names)
      const available = names.filter((name) => {
        if (name === 'commands') return options.withCommands !== false
        if (name === 'webServer') return options.withWebServer !== false
        return true
      })
      if (available.length !== names.length) return
      if (names.includes('commands')) {
        services.commands = {
          register: (definition: CommandDefinition) => {
            wiring.commands.push(definition)
            return () => {}
          },
        }
      }
      callback(scoped(available))
    },
  }
  return { ctx: ctx as unknown as Context, wiring }
}

describe('apply', () => {
  it('registers the swarm tools, the /swarm command, and the read route', () => {
    const { ctx, wiring } = host()
    apply(ctx)
    expect(wiring.tools.map(tool => tool.name)).toEqual([
      'swarm_add_member',
      'swarm_post',
      'swarm_read',
      'swarm_status',
      'swarm_kill_member',
    ])
    expect(wiring.injected).toEqual([['commands'], ['webServer']])
    expect(wiring.commands.map(command => command.name)).toEqual(['swarm'])
    // The read resource and the exact stop handler, both credentialed.
    expect(wiring.routes).toHaveLength(2)
    expect(wiring.routes[0]).toMatchObject({
      kind: 'prefix',
      path: '/__dsh-swarm-board',
      auth: 'required',
    })
    expect(wiring.routes[1]).toMatchObject({
      kind: 'exact',
      path: '/__dsh-swarm-board/stop',
      auth: 'required',
    })
  })

  it('passes the configured provider into the command help', async () => {
    const { ctx, wiring } = host()
    apply(ctx, { provider: 'fork', maxMembers: 3 })
    const help = await wiring.commands[0]?.handler({
      commandId: 'c1' as never,
      agent: { id: 'session-lead' } as never,
      rawInput: '',
      attachments: [],
      signal: new AbortController().signal,
    })
    expect(help?.text).toContain('"fork" subagent provider')
    expect(help?.text).toContain('at most 3 at once')
  })

  it('fails the load on an invalid configuration', () => {
    const { ctx } = host()
    expect(() => apply(ctx, { maxMembers: 0 })).toThrow(/dsh-swarm-board: maxMembers/)
  })

  it('keeps the tools when no command surface is composed', () => {
    const { ctx, wiring } = host({ withCommands: false })
    apply(ctx)
    expect(wiring.tools).toHaveLength(5)
    expect(wiring.commands).toHaveLength(0)
    expect(wiring.routes).toHaveLength(2)
  })

  it('keeps the tools and the command when no web server is composed', () => {
    const { ctx, wiring } = host({ withWebServer: false })
    apply(ctx)
    expect(wiring.tools).toHaveLength(5)
    expect(wiring.commands.map(command => command.name)).toEqual(['swarm'])
    expect(wiring.routes).toHaveLength(0)
  })
})
