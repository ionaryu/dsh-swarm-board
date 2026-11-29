/**
 * Behavioural tests for the command and the tools, run against a fake host:
 * no real agent, no real subagent process, and no harness import.
 */
import { describe, expect, it } from 'vitest'
import type { Context } from '@deepseek-ai/cordis'
import { createSwarmCommand } from '../src/command.ts'
import { resolveConfig } from '../src/config.ts'
import type { SwarmRuntime } from '../src/runtime.ts'
import { SwarmStore } from '../src/store.ts'
import { createSwarmTools } from '../src/tools.ts'
import type { SubagentActivation } from '@deepseek-ai/dsh-subagent'

interface FakeAgent {
  readonly id: string
  steer(message: unknown): void
}

interface Recorded {
  readonly activations: Array<Record<string, unknown>>
  readonly sends: Array<{ target: string; text: string }>
  readonly interrupts: string[]
  readonly disposed: string[]
}

/** One fake host: the services, store, and runtime the plugin sees. */
function harness(options: { failSends?: boolean } = {}): {
  runtime: SwarmRuntime
  lead: FakeAgent
  steered: unknown[]
  record: Recorded
  addMember(agent: FakeAgent, args: Record<string, unknown>): Promise<string>
  tool(name: string): { execute(args: unknown, exec: unknown): Promise<unknown> }
  command(): ReturnType<typeof createSwarmCommand>
  childFor(name: string): FakeAgent
} {
  const record: Recorded = { activations: [], sends: [], interrupts: [], disposed: [] }
  const activity = new Map<string, 'running' | 'inactive'>()
  const memberSessions = new Set<string>()
  const nameById = new Map<string, string>()
  let nextChild = 1
  const subagents = {
    async startActivation(spec: Record<string, unknown>): Promise<SubagentActivation> {
      record.activations.push(spec)
      const childId = `child-${nextChild++}`
      activity.set(childId, 'running')
      memberSessions.add(childId)
      const name = String(spec.name)
      nameById.set(childId, name)
      const activation = {
        childId,
        name,
        result: Promise.resolve({ output: [], stopReason: 'completed' }),
        async dispose(): Promise<void> {
          record.disposed.push(name)
        },
      }
      return activation as unknown as SubagentActivation
    },
    async sendMessage(_sender: unknown, target: string, content: Array<{ text: string }>): Promise<unknown> {
      if (options.failSends === true) throw new Error('delivery refused')
      record.sends.push({ target, text: content[0]?.text ?? '' })
      return { ok: true }
    },
    interrupt(target: string): void {
      record.interrupts.push(target)
    },
    rootOf(): { id: string } {
      return { id: 'session-lead' }
    },
    namesOf(agent: { id: string }): { self: string; parent: string } {
      if (!memberSessions.has(agent.id)) throw new Error('no catalog entry for this session')
      return { self: 'lead/parser', parent: 'lead' }
    },
    async listDescendants(): Promise<Array<Record<string, unknown>>> {
      return [...activity].map(([id, state]) => ({
        kind: 'child',
        id,
        activity: state,
        hasChildren: false,
        parentId: 'session-lead',
        depth: 1,
        path: `lead/${nameById.get(id) ?? id}`,
      }))
    },
    capacityOf(): { running: number; limit: number } {
      return { running: 0, limit: 8 }
    },
  }
  const ctx = {
    tools: { register: () => () => {} },
    subagents,
    logger: { warn: () => {} },
  }
  const runtime: SwarmRuntime = {
    ctx: ctx as unknown as Context,
    store: new SwarmStore({ boardLimit: 50, now: () => 1_000 }),
    config: resolveConfig({}),
  }
  const steered: unknown[] = []
  const lead: FakeAgent = { id: 'session-lead', steer: (message) => { steered.push(message) } }
  const tools = createSwarmTools(runtime)
  const tool = (name: string) => {
    const found = tools.find(candidate => candidate.name === name)
    if (found === undefined) throw new Error(`missing tool ${name}`)
    return { execute: (args: unknown, exec: unknown) => found.execute(args, exec as never) }
  }
  const exec = (agent: FakeAgent) => ({ agent: agent as never, signal: new AbortController().signal })
  const childFor = (name: string): FakeAgent => {
    const swarm = runtime.store.forCoordinator('session-lead')
    const member = swarm?.members.get(name)
    if (member === undefined) throw new Error(`no member ${name}`)
    return { id: member.sessionId, steer: () => {} }
  }
  return {
    runtime,
    lead,
    steered,
    record,
    childFor,
    tool,
    command: () => createSwarmCommand(runtime),
    addMember: async (agent, args) => String(await tool('swarm_add_member').execute(args, exec(agent))),
  }
}

describe('/swarm command', () => {
  it('starts a swarm and submits the coordinator instructions', async () => {
    const h = harness()
    const result = await h.command().handler({
      commandId: 'c1' as never,
      agent: h.lead as never,
      rawInput: 'Add tests for the parser and the formatter',
      attachments: [],
      signal: new AbortController().signal,
    })
    expect(result.kind).toBe('success')
    expect(result.text).toContain('Swarm "Add tests for the parser and the formatter" started')
    expect(h.runtime.store.forCoordinator('session-lead')?.title).toBe('Add tests for the parser and the formatter')
    const brief = (h.steered[0] as { content: Array<{ text: string }> }).content[0]?.text ?? ''
    expect(brief).toContain('you are its coordinator')
    expect(brief).toContain('swarm_add_member')
  })

  it('refuses a second swarm while one is running', async () => {
    const h = harness()
    const handler = h.command().handler
    await handler({ commandId: 'c1' as never, agent: h.lead as never, rawInput: 'first', attachments: [], signal: new AbortController().signal })
    const second = await handler({ commandId: 'c2' as never, agent: h.lead as never, rawInput: 'second', attachments: [], signal: new AbortController().signal })
    expect(second.kind).toBe('error')
    expect(second.text).toContain('still running')
  })

  it('reports usage with no task and status afterwards', async () => {
    const h = harness()
    const handler = h.command().handler
    const usage = await handler({ commandId: 'c1' as never, agent: h.lead as never, rawInput: '', attachments: [], signal: new AbortController().signal })
    expect(usage.text).toContain('/swarm <task>')
    await handler({ commandId: 'c2' as never, agent: h.lead as never, rawInput: 'do work', attachments: [], signal: new AbortController().signal })
    await h.addMember(h.lead, { name: 'parser', brief: 'Own the parser' })
    const status = await handler({ commandId: 'c3' as never, agent: h.lead as never, rawInput: 'status', attachments: [], signal: new AbortController().signal })
    expect(status.text).toContain('Swarm "do work"')
    expect(status.text).toContain('@parser (worker) — running')
  })

  it('stops every member and closes the swarm', async () => {
    const h = harness()
    const handler = h.command().handler
    await handler({ commandId: 'c1' as never, agent: h.lead as never, rawInput: 'do work', attachments: [], signal: new AbortController().signal })
    await h.addMember(h.lead, { name: 'parser', brief: 'Own the parser' })
    const stopped = await handler({ commandId: 'c2' as never, agent: h.lead as never, rawInput: 'stop', attachments: [], signal: new AbortController().signal })
    expect(stopped.text).toContain('1 member removed')
    expect(h.record.interrupts).toHaveLength(1)
    expect(h.record.disposed).toEqual(['parser'])
    expect(h.runtime.store.forCoordinator('session-lead')?.closed).toBe(true)
  })
})

describe('swarm_add_member', () => {
  it('starts one named member with its brief and records it', async () => {
    const h = harness()
    await h.command().handler({ commandId: 'c1' as never, agent: h.lead as never, rawInput: 'do work', attachments: [], signal: new AbortController().signal })
    const text = await h.addMember(h.lead, { name: '@Parser', role: 'verifier', brief: 'Check the diff' })
    expect(text).toContain('Started @parser as verifier')
    const spec = h.record.activations[0]
    expect(spec?.name).toBe('parser')
    expect(spec?.label).toBe('verifier')
    expect(spec?.delivery).toBe('parent')
    expect((spec?.prompt as Array<{ text: string }>)[0]?.text).toContain('Check the diff')
    expect(h.runtime.store.forCoordinator('session-lead')?.members.get('parser')?.role).toBe('verifier')
  })

  it('rejects a duplicate name, a reserved name, and a missing swarm', async () => {
    const h = harness()
    await expect(h.addMember(h.lead, { name: 'parser', brief: 'x' })).rejects.toThrow(/no active swarm/)
    await h.command().handler({ commandId: 'c1' as never, agent: h.lead as never, rawInput: 'do work', attachments: [], signal: new AbortController().signal })
    await h.addMember(h.lead, { name: 'parser', brief: 'x' })
    await expect(h.addMember(h.lead, { name: 'parser', brief: 'y' })).rejects.toThrow(/already a member/)
    await expect(h.addMember(h.lead, { name: 'lead', brief: 'x' })).rejects.toThrow(/reserved/)
    await expect(h.addMember(h.lead, { name: 'x', brief: '   ' })).rejects.toThrow(/brief/)
  })

  it('marks the member waiting when it settles', async () => {
    const h = harness()
    await h.command().handler({ commandId: 'c1' as never, agent: h.lead as never, rawInput: 'do work', attachments: [], signal: new AbortController().signal })
    await h.addMember(h.lead, { name: 'parser', brief: 'x' })
    await Promise.resolve()
    await Promise.resolve()
    const swarm = h.runtime.store.forCoordinator('session-lead')
    expect(swarm?.members.get('parser')?.state).toBe('waiting')
    expect(swarm?.posts.map(post => post.text)).toContain('@parser settled (completed)')
  })

  it('refuses a name an earlier swarm in the conversation already used', async () => {
    const h = harness()
    const handler = h.command().handler
    const run = (rawInput: string, id: string) => handler({
      commandId: id as never,
      agent: h.lead as never,
      rawInput,
      attachments: [],
      signal: new AbortController().signal,
    })
    await run('first swarm', 'c1')
    await h.addMember(h.lead, { name: 'scout', brief: 'x' })
    await run('stop', 'c2')
    await run('second swarm', 'c3')
    await expect(h.addMember(h.lead, { name: 'scout', brief: 'y' })).rejects.toThrow(/already carried by a subagent/)
    await expect(h.addMember(h.lead, { name: 'scout-2', brief: 'y' })).resolves.toContain('Started @scout-2')
  })
})

describe('swarm_post', () => {
  it('delivers a member post to the coordinator it mentions', async () => {
    const h = harness()
    await h.command().handler({ commandId: 'c1' as never, agent: h.lead as never, rawInput: 'do work', attachments: [], signal: new AbortController().signal })
    await h.addMember(h.lead, { name: 'parser', brief: 'x' })
    const text = String(await h.tool('swarm_post').execute(
      { text: '@lead the parser is done' },
      { agent: h.childFor('parser') as never, signal: new AbortController().signal },
    ))
    expect(text).toMatch(/Posted #\d+/)
    expect(text).toContain('Delivered to @lead')
    expect(h.record.sends).toHaveLength(1)
    expect(h.record.sends[0]?.target).toBe('session-lead')
    expect(h.record.sends[0]?.text).toMatch(/^\[#\d+\] @parser → @lead: @lead the parser is done$/)
  })

  it('keeps a post with no recipients on the board', async () => {
    const h = harness()
    await h.command().handler({ commandId: 'c1' as never, agent: h.lead as never, rawInput: 'do work', attachments: [], signal: new AbortController().signal })
    const text = String(await h.tool('swarm_post').execute(
      { text: 'no mentions here' },
      { agent: h.lead as never, signal: new AbortController().signal },
    ))
    expect(text).toContain('No recipients')
    expect(h.record.sends).toEqual([])
  })

  it('reports unknown mentions, removed members, and refused delivery', async () => {
    const h = harness({ failSends: true })
    await h.command().handler({ commandId: 'c1' as never, agent: h.lead as never, rawInput: 'do work', attachments: [], signal: new AbortController().signal })
    await h.addMember(h.lead, { name: 'parser', brief: 'x' })
    const text = String(await h.tool('swarm_post').execute(
      { text: '@parser @ghost' },
      { agent: h.lead as never, signal: new AbortController().signal },
    ))
    expect(text).toContain('No member named @ghost')
    expect(text).toContain('Not delivered: @parser (delivery refused)')
  })
})

describe('swarm_read and swarm_status', () => {
  it('reads the board with a sequence floor and a member filter', async () => {
    const h = harness()
    await h.command().handler({ commandId: 'c1' as never, agent: h.lead as never, rawInput: 'do work', attachments: [], signal: new AbortController().signal })
    await h.addMember(h.lead, { name: 'parser', brief: 'x' })
    await h.tool('swarm_post').execute({ text: '@parser one', to: ['parser'] }, { agent: h.lead as never, signal: new AbortController().signal })
    await h.tool('swarm_post').execute({ text: '@lead two' }, { agent: h.childFor('parser') as never, signal: new AbortController().signal })
    const page = String(await h.tool('swarm_read').execute({ since: 2 }, { agent: h.lead as never, signal: new AbortController().signal }))
    expect(page).toContain('newest #4')
    expect(page).not.toContain('#1]')
    const mine = String(await h.tool('swarm_read').execute({ mentioning: 'parser' }, { agent: h.lead as never, signal: new AbortController().signal }))
    expect(mine).toContain('one')
    expect(mine).toContain('two')
  })

  it('shows activity from the subagent runtime', async () => {
    const h = harness()
    await h.command().handler({ commandId: 'c1' as never, agent: h.lead as never, rawInput: 'do work', attachments: [], signal: new AbortController().signal })
    await h.addMember(h.lead, { name: 'parser', brief: 'x' })
    const status = String(await h.tool('swarm_status').execute({}, { agent: h.lead as never, signal: new AbortController().signal }))
    expect(status).toContain('@parser (worker) — running')
  })

  it('rejects a session outside the swarm', async () => {
    const h = harness()
    await h.command().handler({ commandId: 'c1' as never, agent: h.lead as never, rawInput: 'do work', attachments: [], signal: new AbortController().signal })
    await expect(
      h.tool('swarm_post').execute({ text: 'hi' }, { agent: { id: 'stranger' } as never, signal: new AbortController().signal }),
    ).rejects.toThrow(/not a member/)
  })
})

describe('swarm_kill_member', () => {
  it('interrupts and disposes one member, then refuses later mentions', async () => {
    const h = harness()
    await h.command().handler({ commandId: 'c1' as never, agent: h.lead as never, rawInput: 'do work', attachments: [], signal: new AbortController().signal })
    await h.addMember(h.lead, { name: 'parser', brief: 'x' })
    const text = String(await h.tool('swarm_kill_member').execute({ name: 'parser', reason: 'landed' }, { agent: h.lead as never, signal: new AbortController().signal }))
    expect(text).toContain('Removed @parser')
    expect(h.record.interrupts).toHaveLength(1)
    expect(h.record.disposed).toEqual(['parser'])
    const swarm = h.runtime.store.forCoordinator('session-lead')
    expect(swarm?.members.get('parser')?.state).toBe('killed')
    const again = String(await h.tool('swarm_kill_member').execute({ name: 'parser' }, { agent: h.lead as never, signal: new AbortController().signal }))
    expect(again).toContain('already removed')
  })

  it('allows only the coordinator to remove members', async () => {
    const h = harness()
    await h.command().handler({ commandId: 'c1' as never, agent: h.lead as never, rawInput: 'do work', attachments: [], signal: new AbortController().signal })
    await h.addMember(h.lead, { name: 'parser', brief: 'x' })
    await expect(
      h.tool('swarm_kill_member').execute({ name: 'parser' }, { agent: h.childFor('parser') as never, signal: new AbortController().signal }),
    ).rejects.toThrow(/no active swarm/)
  })
})
