/**
 * Wiring test: `apply` registers the five tools and the `/swarm` command on the
 * services the host provides, and keeps the command optional for headless
 * compositions.
 */
import { describe, expect, it } from 'vitest'
import type { Context } from '@deepseek-ai/cordis'
import type { CommandDefinition } from '@deepseek-ai/dsh-commands'
import type { ToolDefinition } from '@deepseek-ai/dsh-tools'
import { apply } from '../src/index.ts'

interface Wiring {
  readonly tools: ToolDefinition[]
  readonly commands: CommandDefinition[]
  readonly injected: string[][]
}

function host(options: { withCommands?: boolean } = {}): { ctx: Context; wiring: Wiring } {
  const wiring: Wiring = { tools: [], commands: [], injected: [] }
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
  const ctx = {
    tools: {
      register: (definition: ToolDefinition) => {
        wiring.tools.push(definition)
        return () => {}
      },
    },
    subagents,
    logger: { warn: () => {} },
    effect: (callback: () => void) => {
      callback()
      return () => {}
    },
    inject: (names: string[], callback: (scoped: unknown) => void) => {
      wiring.injected.push(names)
      if (options.withCommands === false) return
      callback({
        commands: {
          register: (definition: CommandDefinition) => {
            wiring.commands.push(definition)
            return () => {}
          },
        },
      })
    },
  }
  return { ctx: ctx as unknown as Context, wiring }
}

describe('apply', () => {
  it('registers the swarm tools and the /swarm command', () => {
    const { ctx, wiring } = host()
    apply(ctx)
    expect(wiring.tools.map(tool => tool.name)).toEqual([
      'swarm_add_member',
      'swarm_post',
      'swarm_read',
      'swarm_status',
      'swarm_kill_member',
    ])
    expect(wiring.injected).toEqual([['commands']])
    expect(wiring.commands.map(command => command.name)).toEqual(['swarm'])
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
  })
})
