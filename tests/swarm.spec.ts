/**
 * Behavioural tests for the command and the tools, run against a fake host:
 * no real agent, no real subagent process, and no harness import.
 */
import { describe, expect, it } from 'vitest'
import type { Context } from '@deepseek-ai/cordis'
import type { SubagentActivation } from '@deepseek-ai/dsh-subagent'
import type { ToolDefinition } from '@deepseek-ai/dsh-tools'
import { createSwarmCommand } from '../src/command.ts'
import { resolveConfig } from '../src/config.ts'
import { SwarmFiles } from '../src/persist.ts'
import type { SwarmRuntime } from '../src/runtime.ts'
import { SwarmStore } from '../src/store.ts'
import { createSwarmTools } from '../src/tools.ts'
import type { GateTimers } from '../src/types.ts'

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

/** Switches that make the fake host fail one part of its work. */
interface FakeOptions {
  readonly failSends?: boolean
  /** Message a failing send reports, so a test can make it arbitrarily long. */
  readonly sendError?: string
  /** Harness-style code a failing send carries. */
  readonly sendErrorCode?: string
  readonly failInterrupt?: boolean
  readonly failDispose?: boolean
  /** Make every member start fail, as a refusing provider does. */
  readonly failActivations?: boolean
  /** Rows always appended to the catalog read, such as diagnostics. */
  readonly extraRows?: readonly Record<string, unknown>[]
  /** Provider names registered with `continuable`. */
  readonly providers?: readonly string[]
  /** Provider names registered without it, so they cannot take a follow-up. */
  readonly oneShotProviders?: readonly string[]
  /** Sessions whose tree root is not resident, as after a host restart. */
  readonly unrecoverable?: readonly string[]
  readonly boardLimit?: number
  /** Directory board files go to; omitted leaves persistence off for the fake host. */
  readonly stateDir?: string
  readonly config?: Record<string, unknown>
  /** Timer seam the plan gate schedules on; omitted uses the process clock. */
  readonly timers?: GateTimers
}

/** The services one fake host provides, shared across a simulated reload. */
interface Services {
  readonly rootId: string
  readonly subagents: Record<string, unknown>
  readonly record: Recorded
  sessionOf(name: string): string
  /** Make a registered provider stop offering continuation. */
  dropContinuation(name: string): void
  /** Make every catalog read wait until {@link releaseCatalog}. */
  holdCatalog(): void
  /** Let held catalog reads continue. */
  releaseCatalog(): void
  /** Override what the catalog reports for one member's activity. */
  setActivity(name: string, value: 'running' | 'inactive'): void
}

/** Distinct tree roots, so one test's stop never covers another test's recovery. */
let hostSeq = 0

/**
 * Build the fake subagent service and its catalog.
 * @param options - failure switches and registered providers.
 * @returns the service, what it recorded, and the catalog it exposes.
 */
function createServices(options: FakeOptions = {}): Services {
  const host = ++hostSeq
  const rootId = `lead-${host}`
  const record: Recorded = { activations: [], sends: [], interrupts: [], disposed: [] }
  const activity = new Map<string, 'running' | 'inactive'>()
  const rows: Array<Record<string, unknown>> = []
  const providers = new Set(options.providers ?? ['spawn', 'fork'])
  const oneShot = new Set(options.oneShotProviders ?? [])
  let nextChild = 1
  let gate: Promise<void> | undefined
  let openGate: (() => void) | undefined

  const sessionOf = (name: string): string => {
    const row = rows.find(entry => entry.name === name)
    if (row === undefined) throw new Error(`no catalog entry named ${name}`)
    return String(row.id)
  }

  const subagents = {
    async startActivation(spec: Record<string, unknown>): Promise<SubagentActivation> {
      if (options.failActivations === true) throw new Error('the provider refused to start a child')
      record.activations.push(spec)
      // Session ids are unique per host, so one test's removed session cannot
      // collide with another test's member in this process.
      const childId = `child-${host}-${nextChild++}`
      const name = String(spec.name)
      activity.set(childId, 'running')
      rows.push({
        kind: 'child',
        id: childId,
        hasChildren: false,
        parentId: rootId,
        depth: 1,
        path: `lead/${name}`,
        mode: 'continuable',
        label: String(spec.label),
        name,
      })
      const activation = {
        childId,
        name,
        result: Promise.resolve({ output: [], stopReason: 'completed' }),
        async dispose(): Promise<void> {
          if (options.failDispose === true) throw new Error('teardown refused')
          record.disposed.push(name)
        },
      }
      return activation as unknown as SubagentActivation
    },
    async sendMessage(_sender: unknown, target: string, content: Array<{ text: string }>): Promise<unknown> {
      if (options.failSends === true) {
        throw Object.assign(
          new Error(options.sendError ?? 'delivery refused'),
          options.sendErrorCode === undefined ? {} : { code: options.sendErrorCode },
        )
      }
      record.sends.push({ target, text: content[0]?.text ?? '' })
      return { ok: true }
    },
    interrupt(target: string): void {
      if (options.failInterrupt === true) throw new Error('interrupt refused')
      record.interrupts.push(target)
      // An admitted interrupt leaves the target idle, which is what a stop
      // attempt can read back afterwards.
      activity.set(target, 'inactive')
    },
    rootOf(agent: { id: string }): { id: string } {
      if (options.unrecoverable?.includes(agent.id) === true) {
        throw new Error('agent has no active runtime owner')
      }
      return { id: rootId }
    },
    getProvider(name: string): Record<string, unknown> | undefined {
      if (oneShot.has(name)) return { name, capabilities: {}, inheritsParentContext: false }
      if (!providers.has(name)) return undefined
      return { name, capabilities: {}, inheritsParentContext: false, continuable: true }
    },
    async listDescendants(): Promise<Array<Record<string, unknown>>> {
      const waiting = gate
      if (waiting !== undefined) await waiting
      return [
        ...rows.map(row => ({ ...row, activity: activity.get(String(row.id)) ?? 'inactive' })),
        ...(options.extraRows ?? []),
      ]
    },
    capacityOf(): { running: number; limit: number } {
      return { running: 0, limit: 8 }
    },
  }
  return {
    rootId,
    subagents,
    record,
    sessionOf,
    dropContinuation(name: string): void {
      oneShot.add(name)
    },
    holdCatalog(): void {
      gate = new Promise<void>((resolve) => { openGate = resolve })
    },
    setActivity(name: string, value: 'running' | 'inactive'): void {
      const row = rows.find(entry => entry.name === name)
      if (row !== undefined) activity.set(String(row.id), value)
    },
    releaseCatalog(): void {
      const resolve = openGate
      gate = undefined
      openGate = undefined
      resolve?.()
    },
  }
}

/** One built host: the services, store, and runtime the plugin sees. */
function build(services: Services, options: FakeOptions) {
  const ctx = {
    tools: { register: () => () => {} },
    subagents: services.subagents,
    logger: { warn: () => {} },
  }
  const resolved = resolveConfig(options.config ?? {})
  const files = options.stateDir === undefined || !resolved.persist
    ? undefined
    : new SwarmFiles({
      dir: options.stateDir,
      days: resolved.persistDays,
      now: () => 1_000,
      warn: () => {},
    })
  const runtime: SwarmRuntime = {
    ctx: ctx as unknown as Context,
    store: new SwarmStore({ boardLimit: options.boardLimit ?? 50, now: () => 1_000 }),
    config: resolved,
    ...(files === undefined ? {} : { files }),
    ...(options.timers === undefined ? {} : { timers: options.timers }),
  }
  const steered: unknown[] = []
  const lead: FakeAgent = { id: services.rootId, steer: (message) => { steered.push(message) } }
  const tools = createSwarmTools(runtime)
  const def = (name: string): ToolDefinition => {
    const found = tools.find(candidate => candidate.name === name)
    if (found === undefined) throw new Error(`missing tool ${name}`)
    return found
  }
  const tool = (name: string) => {
    const found = def(name)
    return { execute: (args: unknown, exec: unknown) => found.execute(args, exec as never) }
  }
  const exec = (agent: FakeAgent) => ({ agent: agent as never, signal: new AbortController().signal })
  const agentOf = (name: string): FakeAgent => ({ id: services.sessionOf(name), steer: () => {} })
  const command = createSwarmCommand(runtime)
  return {
    runtime,
    lead,
    steered,
    record: services.record,
    tool,
    def,
    services,
    agentOf,
    childFor: agentOf,
    command: () => command,
    run: (rawInput: string) => command.handler({
      commandId: 'c1' as never,
      agent: lead as never,
      rawInput,
      attachments: [],
      signal: new AbortController().signal,
    }),
    post: (agent: FakeAgent, args: Record<string, unknown>) => tool('swarm_post').execute(args, exec(agent)),
    read: (agent: FakeAgent, args: Record<string, unknown>) => tool('swarm_read').execute(args, exec(agent)),
    status: (agent: FakeAgent) => tool('swarm_status').execute({}, exec(agent)),
    kill: (args: Record<string, unknown>) => tool('swarm_kill_member').execute(args, exec(lead)),
    addMember: async (agent: FakeAgent, args: Record<string, unknown>) => String(await tool('swarm_add_member').execute(args, exec(agent))),
    plan: async (args: Record<string, unknown>) => String(await tool('swarm_plan').execute(args, exec(lead))),
    verdict: async (agent: FakeAgent, args: Record<string, unknown>) => String(await tool('swarm_verdict').execute(args, exec(agent))),
  }
}

/**
 * A clock the plan gate schedules on, so a nudge or the hard cap can be fired.
 * @returns the timer seam and an `advance` that runs everything now due.
 */
function fakeClock(): { timers: GateTimers; advance(ms: number): Promise<void> } {
  let now = 0
  const queue: Array<{ at: number; run: () => void; cancelled: boolean }> = []
  const timers: GateTimers = {
    setTimeout: (callback, ms) => {
      const entry = { at: now + ms, run: callback, cancelled: false }
      queue.push(entry)
      return entry
    },
    clearTimeout: (handle) => { (handle as { cancelled: boolean }).cancelled = true },
  }
  return {
    timers,
    async advance(ms: number): Promise<void> {
      now += ms
      for (;;) {
        const due = queue
          .filter(entry => !entry.cancelled && entry.at <= now)
          .sort((left, right) => left.at - right.at)[0]
        if (due === undefined) return
        due.cancelled = true
        due.run()
        // The scheduled work is async (it reads the catalog); let it settle
        // before the next due timer runs.
        for (let tick = 0; tick < 4; tick += 1) await new Promise(resolve => setTimeout(resolve, 0))
      }
    },
  }
}

/**
 * One fake host plus a way to simulate a plugin reload over the same services.
 * @param options - failure switches and registered providers.
 * @returns the host and a `reload()` that keeps only the durable catalog.
 */
function harness(options: FakeOptions = {}) {
  const services = createServices(options)
  const built = build(services, options)
  return { ...built, services, reload: () => build(services, options) }
}

/**
 * A host whose swarms start without the auditor.
 *
 * Tests that count activations, board sequences, or free member slots are about
 * the mechanism underneath, so they run with the auditor off. The auditor's own
 * tests use {@link harness}, which is the shipping default.
 * @param options - failure switches and registered providers.
 * @returns the host.
 */
function plainHarness(options: FakeOptions = {}) {
  return harness({ ...options, config: { auditor: false, ...(options.config ?? {}) } })
}

describe('/swarm command', () => {
  it('starts a swarm and submits the coordinator instructions', async () => {
    const h = harness()
    const result = await h.run('Add tests for the parser and the formatter')
    expect(result.kind).toBe('success')
    expect(result.text).toContain('Swarm "Add tests for the parser and the formatter" started')
    expect(h.runtime.store.forCoordinator(h.lead.id)?.title).toBe('Add tests for the parser and the formatter')
    const brief = (h.steered[0] as { content: Array<{ text: string }> }).content[0]?.text ?? ''
    expect(brief).toContain('you are its coordinator')
    expect(brief).toContain('swarm_add_member')
  })

  it('refuses a second swarm while one is running', async () => {
    const h = harness()
    await h.run('first')
    const second = await h.run('second')
    expect(second.kind).toBe('error')
    expect(second.text).toContain('still running')
  })

  it('reports usage with no task and status afterwards', async () => {
    const h = harness()
    const usage = await h.run('')
    expect(usage.text).toContain('/swarm <task>')
    await h.run('do work')
    await h.addMember(h.lead, { name: 'parser', brief: 'Own the parser' })
    const status = await h.run('status')
    expect(status.text).toContain('Swarm "do work"')
    expect(status.text).toContain('@parser (worker) — running')
  })

  it('stops every member and closes the swarm', async () => {
    const h = harness()
    await h.run('do work')
    await h.addMember(h.lead, { name: 'parser', brief: 'Own the parser' })
    const stopped = await h.run('stop')
    // The auditor is a member like any other, so stopping the swarm stops it too.
    expect(stopped.text).toContain('2 members removed')
    expect(h.record.interrupts).toHaveLength(2)
    expect(h.record.disposed).toEqual(['auditor', 'parser'])
    expect(h.runtime.store.forCoordinator(h.lead.id)?.closed).toBe(true)
  })

  it('fails fast when the configured provider is not registered', async () => {
    const h = harness({ config: { provider: 'spwan' } })
    const result = await h.run('do work')
    expect(result.kind).toBe('error')
    expect(result.text).toContain('"spwan"')
    expect(result.text).toContain('providers are configured in the profile')
    expect(h.runtime.store.forCoordinator(h.lead.id)).toBeUndefined()
  })

  it('refuses a provider whose children cannot take a follow-up message', async () => {
    const h = harness({ config: { provider: 'acp' }, oneShotProviders: ['acp'] })
    const result = await h.run('do work')
    expect(result.kind).toBe('error')
    expect(result.text).toContain('"acp"')
    expect(result.text).toContain('NOT_CONTINUABLE')
    expect(result.text).toContain('does not accept follow-up input')
  })
})

describe('the auditor', () => {
  it('starts before the coordinator is instructed, and is named to it', async () => {
    const h = harness()
    const result = await h.run('Add tests for the parser')
    expect(result.kind).toBe('success')
    expect(result.text).toContain('@auditor audits the split against the user\'s request')
    // The auditor is the swarm's first child, so it exists before any assignment.
    expect(h.record.activations[0]?.name).toBe('auditor')
    expect(h.record.activations[0]?.label).toBe('auditor')
    expect(h.runtime.store.forCoordinator(h.lead.id)?.members.get('auditor')?.role).toBe('auditor')
    const prompt = (h.record.activations[0]?.prompt as Array<{ text: string }>)[0]?.text ?? ''
    expect(prompt).toContain('Add tests for the parser')
    expect(prompt).toContain('your subject is the coordinator')
    const brief = (h.steered[0] as { content: Array<{ text: string }> }).content[0]?.text ?? ''
    expect(brief).toContain('@auditor is the auditor')
    expect(brief).toContain('One auditor per swarm')
  })

  it('starts none when the deployment turns it off', async () => {
    const h = harness({ config: { auditor: false } })
    const result = await h.run('do work')
    expect(result.text).not.toContain('audits the split')
    expect(h.runtime.store.forCoordinator(h.lead.id)?.members.size).toBe(0)
    expect(h.record.activations).toEqual([])
    const brief = (h.steered[0] as { content: Array<{ text: string }> }).content[0]?.text ?? ''
    expect(brief).not.toContain('is the auditor')
  })

  it('reports why it did not start instead of failing the swarm', async () => {
    const h = harness({ config: { maxMembers: 1 } })
    const result = await h.run('do work')
    expect(result.kind).toBe('success')
    expect(result.text).toContain('No auditor started')
    expect(result.text).toContain('maxMembers is 1')
  })

  it('wakes with each assignment the coordinator announces', async () => {
    const h = harness()
    await h.run('do work')
    await h.addMember(h.lead, { name: 'parser', brief: 'Own the parser, and also rewrite the docs' })
    const swarm = h.runtime.store.forCoordinator(h.lead.id)
    const auditorId = swarm?.members.get('auditor')?.sessionId
    const wake = h.record.sends.find(send => send.target === auditorId)
    expect(wake?.text).toContain('Assignment announced: @parser (worker)')
    expect(wake?.text).toContain('rewrite the docs')
    expect(wake?.text).toContain('`AUDIT: pass @<who>`')
    // The wake names the subject, so the verdict can name it back.
    expect(wake?.text).toContain('<who> is @parser when you judge this assignment')
    // The wake is a board post, so a reader sees what the auditor was asked to judge.
    const post = swarm?.posts.find(entry => entry.text.startsWith('Assignment announced:'))
    expect(post?.from).toBe('swarm')
    expect(post?.to).toEqual(['auditor'])
  })

  it('is not woken by its own arrival, because there is no split to judge yet', async () => {
    const h = harness()
    await h.run('do work')
    const swarm = h.runtime.store.forCoordinator(h.lead.id)
    expect(swarm?.posts.some(post => post.text.startsWith('Assignment announced:'))).toBe(false)
    expect(h.record.sends).toEqual([])
  })

  it('keeps the wake inside one post, however long the assignment is', async () => {
    const h = harness({ config: { maxPostChars: 400 } })
    await h.run('do work')
    await h.addMember(h.lead, { name: 'parser', brief: 'x'.repeat(7000) })
    const post = h.runtime.store.forCoordinator(h.lead.id)?.posts
      .find(entry => entry.text.startsWith('Assignment announced:'))
    expect(post?.text).toContain('Assignment announced: @parser')
    expect(post?.text.length).toBeLessThanOrEqual(400)
  })

  it('still adds the member when the auditor cannot be reached', async () => {
    const h = harness({ failSends: true })
    await h.run('do work')
    await expect(h.addMember(h.lead, { name: 'parser', brief: 'x' }))
      .resolves.toContain('Started @parser')
    const post = h.runtime.store.forCoordinator(h.lead.id)?.posts
      .find(entry => entry.text.startsWith('Assignment announced:'))
    expect(post?.delivery[0]).toMatchObject({ name: 'auditor', outcome: 'failed', reason: 'delivery refused' })
  })

  it('refuses a second auditor, and takes a replacement once the first is removed', async () => {
    const h = harness()
    await h.run('do work')
    await expect(h.addMember(h.lead, { name: 'audit-two', role: 'auditor', brief: 'x' }))
      .rejects.toThrow(/already has an auditor/)
    await h.kill({ name: 'auditor' })
    // Removing frees the role, never the catalog name.
    await expect(h.addMember(h.lead, { name: 'auditor-2', role: 'auditor', brief: 'y' }))
      .resolves.toContain('Started @auditor-2 as auditor')
  })

  it('takes a free name when this conversation already used one', async () => {
    const h = harness()
    await h.run('first')
    await h.run('stop')
    const second = await h.run('second')
    expect(second.text).toContain('@auditor-2 audits the split')
  })

  it('keeps its role through catalog recovery', async () => {
    const first = harness()
    await first.run('do work')
    await first.addMember(first.lead, { name: 'parser', brief: 'x' })
    const second = first.reload()
    const status = await second.run('status')
    expect(status.text).toContain('@auditor (auditor)')
  })
})

describe('swarm_add_member', () => {
  it('starts one named member with its brief and records it', async () => {
    const h = harness()
    await h.run('do work')
    const text = await h.addMember(h.lead, { name: '@Parser', role: 'verifier', brief: 'Check the diff' })
    expect(text).toContain('Started @parser as verifier')
    const spec = h.record.activations.find(entry => entry.name === 'parser')
    expect(spec?.name).toBe('parser')
    expect(spec?.label).toBe('verifier')
    expect(spec?.delivery).toBe('parent')
    expect((spec?.prompt as Array<{ text: string }>)[0]?.text).toContain('Check the diff')
    expect(h.runtime.store.forCoordinator(h.lead.id)?.members.get('parser')?.role).toBe('verifier')
  })

  it('rejects a duplicate name, a reserved name, and a missing swarm', async () => {
    const h = harness()
    await expect(h.addMember(h.lead, { name: 'parser', brief: 'x' })).rejects.toThrow(/no active swarm/)
    await h.run('do work')
    await h.addMember(h.lead, { name: 'parser', brief: 'x' })
    await expect(h.addMember(h.lead, { name: 'parser', brief: 'y' })).rejects.toThrow(/already a member/)
    await expect(h.addMember(h.lead, { name: 'lead', brief: 'x' })).rejects.toThrow(/reserved/)
    await expect(h.addMember(h.lead, { name: 'x', brief: '   ' })).rejects.toThrow(/brief/)
  })

  it('applies the runtime name rule: no "_", no over-long name, no reserved notice name', async () => {
    const h = harness()
    await h.run('do work')
    await expect(h.addMember(h.lead, { name: 'api_tests', brief: 'x' })).rejects.toThrow(/lowercase letters, digits or "-"/)
    await expect(h.addMember(h.lead, { name: 'swarm', brief: 'x' })).rejects.toThrow(/reserved/)
    await expect(h.addMember(h.lead, { name: `a${'b'.repeat(32)}`, brief: 'x' })).rejects.toThrow(/32 characters/)
    await expect(h.addMember(h.lead, { name: 'api-tests', brief: 'x' })).resolves.toContain('Started @api-tests')
    // The tool lowercases before checking, matching what the brief now says.
    await expect(h.addMember(h.lead, { name: 'Checker', brief: 'x' })).resolves.toContain('Started @checker')
  })

  it('advertises the same reserved names it enforces', async () => {
    const h = harness()
    await h.run('do work')
    const parameters = h.def('swarm_add_member').parameters as {
      readonly properties?: { readonly name?: { readonly description?: string } }
    }
    const description = parameters.properties?.name?.description ?? ''
    for (const reserved of ['lead', 'coordinator', 'swarm', 'user', 'human', 'everyone']) {
      expect(description).toContain(reserved)
    }
    expect(description).toContain('1-32 characters')
    expect(description).toContain('lowercased')
    const refusal = await h.addMember(h.lead, { name: 'human', brief: 'x' }).catch((error: Error) => error.message)
    expect(refusal).toContain('reserved by the board')
    expect(refusal).toContain('coordinator')
    expect(refusal).toContain('human')
  })

  it('does not let a grandchild name block a top-level member name', async () => {
    const h = harness({
      extraRows: [{
        kind: 'child',
        id: 'deep-1',
        hasChildren: false,
        parentId: 'child-of-lead',
        depth: 2,
        path: 'lead/other/parser',
        mode: 'continuable',
        label: 'worker',
        name: 'parser',
      }],
    })
    await h.run('do work')
    await expect(h.addMember(h.lead, { name: 'parser', brief: 'x' })).resolves.toContain('Started @parser')
  })

  it('refuses two concurrent adds of one name, and one past maxMembers', async () => {
    const h = plainHarness({ config: { maxMembers: 2 } })
    await h.run('do work')
    // Both calls pass the membership check before either activation resolves;
    // the name reservation is what keeps them from both starting.
    const same = await Promise.allSettled([
      h.addMember(h.lead, { name: 'parser', brief: 'x' }),
      h.addMember(h.lead, { name: 'parser', brief: 'y' }),
    ])
    expect(same.map(entry => entry.status)).toEqual(['fulfilled', 'rejected'])
    expect(String((same[1] as PromiseRejectedResult).reason))
      .toMatch(/being added/)
    expect(h.record.activations).toHaveLength(1)
    // A burst past maxMembers is refused at the call that arrived when the
    // swarm was already full, never at the call that was inside the limit when
    // it arrived.
    const limited = await Promise.allSettled([
      h.addMember(h.lead, { name: 'docs', brief: 'x' }),
      h.addMember(h.lead, { name: 'checks', brief: 'y' }),
    ])
    expect(limited.map(entry => entry.status)).toEqual(['fulfilled', 'rejected'])
    expect(String((limited[1] as PromiseRejectedResult).reason))
      .toMatch(/maxMembers/)
    expect(h.runtime.store.forCoordinator(h.lead.id)?.members.size).toBe(2)
  })

  it('gives the new member the live roster and says only the coordinator changes it', async () => {
    const h = plainHarness()
    await h.run('do work')
    await h.addMember(h.lead, { name: 'parser', brief: 'Own the parser' })
    await h.addMember(h.lead, { name: 'checker', role: 'verifier', brief: 'Check it' })
    const briefOf = (index: number): string =>
      (h.record.activations[index]?.prompt as Array<{ text: string }>)[0]?.text ?? ''
    expect(briefOf(0)).toContain('No other member existed when you were added')
    expect(briefOf(1)).toContain('- @parser (worker)')
    expect(briefOf(1)).toContain('Only the coordinator adds or removes members')
  })

  it('marks the member waiting when it settles', async () => {
    const h = harness()
    await h.run('do work')
    await h.addMember(h.lead, { name: 'parser', brief: 'x' })
    await Promise.resolve()
    await Promise.resolve()
    const swarm = h.runtime.store.forCoordinator(h.lead.id)
    expect(swarm?.members.get('parser')?.state).toBe('waiting')
    expect(swarm?.posts.map(post => post.text)).toContain('@parser settled (completed)')
  })

  it('re-checks continuability when a member is added', async () => {
    const h = plainHarness()
    await h.run('do work')
    h.services.dropContinuation('spawn')
    await expect(h.addMember(h.lead, { name: 'parser', brief: 'x' }))
      .rejects.toThrow(/cannot take a follow-up message/)
    expect(h.record.activations).toHaveLength(0)
  })

  it('refuses a name an earlier swarm in the conversation already used', async () => {
    const h = harness()
    await h.run('first swarm')
    await h.addMember(h.lead, { name: 'scout', brief: 'x' })
    await h.run('stop')
    await h.run('second swarm')
    const rejected = await h.addMember(h.lead, { name: 'scout', brief: 'y' })
      .catch((error: Error) => error.message)
    expect(rejected).toContain('already carried by a subagent')
    expect(rejected).toContain('never frees its name')
    await expect(h.addMember(h.lead, { name: 'scout-2', brief: 'y' })).resolves.toContain('Started @scout-2')
  })
})

describe('swarm_post', () => {
  it('delivers a member post to the coordinator it mentions', async () => {
    const h = plainHarness()
    await h.run('do work')
    await h.addMember(h.lead, { name: 'parser', brief: 'x' })
    const text = String(await h.post(h.childFor('parser'), { text: '@lead the parser is done' }))
    expect(text).toMatch(/Posted #\d+/)
    expect(text).toContain('Delivered to @lead')
    expect(h.record.sends).toHaveLength(1)
    expect(h.record.sends[0]?.target).toBe(h.lead.id)
    expect(h.record.sends[0]?.text).toMatch(/^\[#\d+\] @parser → @lead: @lead the parser is done$/)
  })

  it('keeps a post with no recipients on the board', async () => {
    const h = harness()
    await h.run('do work')
    const text = String(await h.post(h.lead, { text: 'no mentions here' }))
    expect(text).toContain('No recipients')
    expect(h.record.sends).toEqual([])
  })

  it('says when a post addressed only its sender', async () => {
    const h = plainHarness()
    await h.run('do work')
    await h.addMember(h.lead, { name: 'parser', brief: 'x' })
    const text = String(await h.post(h.lead, { text: '@lead a note to myself' }))
    expect(text).toContain('the post addressed only its sender')
    expect(h.record.sends).toEqual([])
  })

  it('reports unknown mentions, removed members, and refused delivery', async () => {
    const h = harness({ failSends: true })
    await h.run('do work')
    await h.addMember(h.lead, { name: 'parser', brief: 'x' })
    await h.addMember(h.lead, { name: 'checker', brief: 'y' })
    const text = String(await h.post(h.childFor('checker'), { text: '@parser @ghost' }))
    expect(text).toContain('No member named @ghost')
    expect(text).toContain('Not delivered: @parser (delivery refused)')
  })

  it('records a delivery failure on the post and shows it in a later read', async () => {
    const h = harness({ failSends: true })
    await h.run('do work')
    await h.addMember(h.lead, { name: 'parser', brief: 'x' })
    await h.addMember(h.lead, { name: 'checker', brief: 'y' })
    await h.post(h.childFor('checker'), { text: '@parser take this', to: ['parser'] })
    const swarm = h.runtime.store.forCoordinator(h.lead.id)
    const stored = swarm?.posts.find(post => post.text === '@parser take this')
    expect(stored?.delivery).toHaveLength(1)
    expect(stored?.delivery[0]).toMatchObject({ name: 'parser', outcome: 'failed', reason: 'delivery refused' })
    expect(stored?.delivery[0]?.sessionId).toBe(h.services.sessionOf('parser'))
    const page = String(await h.read(h.lead, {}))
    expect(page).toContain('not delivered: @parser (delivery refused)')
  })

  it('records the harness error code of a refused delivery', async () => {
    const h = harness({ failSends: true, sendError: 'no live owner', sendErrorCode: 'UNAUTHORIZED' })
    await h.run('do work')
    await h.addMember(h.lead, { name: 'parser', brief: 'x' })
    await h.addMember(h.lead, { name: 'checker', brief: 'y' })
    const text = String(await h.post(h.childFor('checker'), { text: '@parser take', to: ['parser'] }))
    expect(text).toContain('UNAUTHORIZED')
    const stored = h.runtime.store.forCoordinator(h.lead.id)?.posts.find(post => post.text === '@parser take')
    expect(stored?.delivery[0]).toMatchObject({ code: 'UNAUTHORIZED', outcome: 'failed' })
    expect(String(await h.read(h.lead, {}))).toContain('(UNAUTHORIZED: no live owner)')
  })

  it('accepts and delivers an 8000-character post under one bound', async () => {
    const h = plainHarness({ config: { maxPostChars: 8000 } })
    await h.run('do work')
    await h.addMember(h.lead, { name: 'parser', brief: 'x' })
    await h.addMember(h.lead, { name: 'checker', brief: 'y' })
    const text = `${'a'.repeat(4000)}${'b'.repeat(4000)}`
    const result = String(await h.post(h.childFor('checker'), { text, to: ['parser'] }))
    expect(result).toContain('Delivered to @parser')
    const delivered = h.record.sends[0]?.text ?? ''
    expect(delivered).toContain('b'.repeat(100))
    expect(delivered).not.toContain('…')
  })

  it('refuses the coordinator wake of a settled work member, while another member may still mention it', async () => {
    const h = harness()
    await h.run('do work')
    await h.addMember(h.lead, { name: 'parser', brief: 'Own the parser' })
    await Promise.resolve()
    await Promise.resolve()
    const swarm = h.runtime.store.forCoordinator(h.lead.id)
    expect(swarm?.members.get('parser')?.state).toBe('waiting')
    const postsBefore = swarm?.posts.length ?? 0
    const sendsBefore = h.record.sends.length
    const refusal = await h.post(h.lead, { text: '@parser now do the next piece' })
      .catch((error: Error) => error.message)
    expect(refusal).toContain('@parser has already settled')
    expect(refusal).toContain('the coordinator cannot wake a settled member or hand it another piece')
    expect(refusal).toContain('New work starts in a fresh member with a new name and a new context')
    expect(refusal).toContain('swarm_add_member')
    expect(swarm?.posts.length).toBe(postsBefore)
    expect(h.record.sends.length).toBe(sendsBefore)
    // A verifier (or any other member) may still wake it about the piece it owns.
    await h.addMember(h.lead, { name: 'checker', role: 'verifier', brief: 'Check the parser' })
    const fixed = String(await h.post(h.childFor('checker'), { text: '@parser fix the parse error in your piece' }))
    expect(fixed).toContain('Delivered to @parser')
  })

  it('points the coordinator at a fresh plan when the settled guard fires in a gated work swarm', async () => {
    const h = harness({ timers: fakeClock().timers, config: { gate: 'plan' } })
    await h.run('do work')
    await h.plan({
      assignments: [{ id: 'a1', name: 'parser', role: 'worker', brief: 'Own the parser' }],
      basis: 'the user asked',
    })
    await h.verdict(h.agentOf('auditor'), { plan: 1, verdict: 'pass', basis: 'their words' })
    await h.addMember(h.lead, { planId: 1, assignmentId: 'a1' })
    await Promise.resolve()
    await Promise.resolve()
    const refusal = await h.post(h.lead, { text: '@parser now do the next piece' })
      .catch((error: Error) => error.message)
    expect(refusal).toContain('submit a new plan with a new assignment and fresh name')
  })

  it('lets the coordinator mention a settled auditor', async () => {
    const h = harness()
    await h.run('do work')
    await Promise.resolve()
    await Promise.resolve()
    const text = String(await h.post(h.lead, { text: '@auditor answer the objection' }))
    expect(text).toContain('Delivered to @auditor')
  })
})

describe('swarm_read and swarm_status', () => {
  it('reads the board with a sequence floor and a member filter', async () => {
    const h = plainHarness()
    await h.run('do work')
    await h.addMember(h.lead, { name: 'parser', brief: 'x' })
    await h.addMember(h.lead, { name: 'checker', brief: 'y' })
    await h.post(h.childFor('checker'), { text: '@parser one', to: ['parser'] })
    await h.post(h.childFor('parser'), { text: '@lead two' })
    const page = String(await h.read(h.lead, { since: 4 }))
    expect(page).toContain('of #6 written')
    expect(page).not.toContain('#1]')
    const mine = String(await h.read(h.lead, { mentioning: 'parser' }))
    expect(mine).toContain('one')
    expect(mine).toContain('two')
  })

  it('shows activity from the subagent runtime', async () => {
    const h = harness()
    await h.run('do work')
    await h.addMember(h.lead, { name: 'parser', brief: 'x' })
    const status = String(await h.status(h.lead))
    expect(status).toContain('@parser (worker) — running')
  })

  it('refuses a non-positive limit and a negative floor instead of slicing oddly', async () => {
    const h = harness()
    await h.run('do work')
    await h.addMember(h.lead, { name: 'parser', brief: 'x' })
    for (let index = 0; index < 3; index += 1) await h.post(h.lead, { text: `note ${index}` })
    // `slice(-0)` is `slice(0)`, which used to return the whole board.
    await expect(h.read(h.lead, { limit: 0 })).rejects.toThrow(/limit must be 1 or more/)
    // A negative limit used to skip the oldest posts and return the rest.
    await expect(h.read(h.lead, { limit: -2 })).rejects.toThrow(/limit must be 1 or more/)
    await expect(h.read(h.lead, { since: -1 })).rejects.toThrow(/since must be 0 or more/)
    // The documented bounds still work.
    const page = String(await h.read(h.lead, { limit: 1 }))
    expect(page).toContain('1 post shown')
  })

  it('matches the mentioning filter the way mentions are written', async () => {
    const h = harness()
    await h.run('do work')
    await h.addMember(h.lead, { name: 'parser', brief: 'x' })
    await h.addMember(h.lead, { name: 'checker', brief: 'y' })
    await h.post(h.childFor('checker'), { text: '@parser one', to: ['parser'] })
    await h.post(h.childFor('checker'), { text: '@lead two', to: ['lead'] })
    // A board name is lowercase, but a model may write it as a mention.
    const upper = String(await h.read(h.lead, { mentioning: '@Parser' }))
    expect(upper).toContain('one')
    // The coordinator alias names the same participant.
    const alias = String(await h.read(h.lead, { mentioning: 'coordinator' }))
    expect(alias).toContain('two')
    // A bare `@` filters nothing instead of matching no post.
    const bare = String(await h.read(h.lead, { mentioning: '@' }))
    expect(bare).toContain('one')
    expect(bare).toContain('two')
  })

  it('says a swarm has no members instead of showing an empty list', async () => {
    const h = plainHarness()
    await h.run('do work')
    const status = String(await h.status(h.lead))
    expect(status).toContain('Members: none.')
  })

  it('reports the retained window and the posts the board limit dropped', async () => {
    const h = plainHarness({ boardLimit: 20 })
    await h.run('do work')
    for (let index = 0; index < 22; index += 1) await h.post(h.lead, { text: `note ${index}` })
    const page = String(await h.read(h.lead, {}))
    const swarm = h.runtime.store.forCoordinator(h.lead.id)
    expect(swarm?.droppedPosts).toBe(2)
    expect(swarm?.posts[0]?.seq).toBe(3)
    expect(page).toContain('the board holds #3–#22 of #22 written')
    expect(page).toContain('2 older posts dropped at boardLimit')
    const status = String(await h.status(h.lead))
    expect(status).toContain('#3–#22 of #22 written, 2 posts dropped at boardLimit')
  })

  it('bounds one read by the configured read budget', async () => {
    const h = harness({ config: { maxReadChars: 4000, maxPostChars: 2000 } })
    await h.run('do work')
    for (let index = 0; index < 5; index += 1) await h.post(h.lead, { text: `${index}`.padEnd(1200, 'x') })
    const page = String(await h.read(h.lead, {}))
    expect(page).toContain('read budget reached')
    expect(page).toContain('3 posts shown')
    expect(page).not.toContain('[#1]')
    expect(page).not.toContain('[#2]')
  })

  it('flags the budget when the one kept post still exceeds it', async () => {
    const h = harness({ config: { maxPostChars: 4000, maxReadChars: 4000 } })
    await h.run('do work')
    await h.post(h.lead, { text: 'x'.repeat(4000) })
    const page = String(await h.read(h.lead, {}))
    expect(page).toContain('1 post shown (read budget reached)')
    // The page is over budget, so the flag is what keeps the header honest.
    expect(page.length).toBeGreaterThan(4000)
  })

  it('counts the rendered delivery note in the read budget', async () => {
    const h = harness({
      failSends: true,
      sendError: 'send failed '.repeat(500),
      config: { maxReadChars: 4000, maxPostChars: 1000 },
    })
    await h.run('do work')
    await h.addMember(h.lead, { name: 'parser', brief: 'x' })
    await h.addMember(h.lead, { name: 'checker', brief: 'y' })
    for (let index = 0; index < 8; index += 1) {
      await h.post(h.childFor('checker'), { text: `${index}:${'x'.repeat(490)}`, to: ['parser'] })
    }
    const page = String(await h.read(h.lead, {}))
    expect(page.length).toBeLessThanOrEqual(4000)
    expect(page).toContain('read budget reached')
    const stored = h.runtime.store.forCoordinator(h.lead.id)?.posts.find(post => post.text.startsWith('5:'))
    expect((stored?.delivery[0]?.reason ?? '').length).toBeLessThanOrEqual(120)
  })

  it('lists catalog branches it could not read instead of dropping them', async () => {
    const h = harness({
      extraRows: [{
        kind: 'diagnostic',
        id: 'broken-1',
        reason: 'corrupt',
        parentId: 'whatever',
        depth: 1,
        path: 'lead/broken',
      }],
    })
    await h.run('do work')
    const status = String(await h.status(h.lead))
    expect(status).toContain('Unreadable: @lead/broken (session broken-1) — corrupt: that branch stopped')
  })

  it('rejects a session outside the swarm', async () => {
    const h = harness()
    await h.run('do work')
    await expect(
      h.post({ id: 'stranger', steer: () => {} }, { text: 'hi' }),
    ).rejects.toThrow(/not a member/)
  })
})

describe('recovery after a plugin reload', () => {
  it('recovers a member session from the subagent catalog', async () => {
    const first = harness()
    await first.run('do work')
    await first.addMember(first.lead, { name: 'parser', brief: 'Own the parser' })
    const second = first.reload()
    const text = String(await second.post(second.agentOf('parser'), { text: '@lead back again' }))
    expect(text).toContain('Posted #1')
    expect(text).toContain('Delivered to @lead')
    const swarm = second.runtime.store.forCoordinator(second.lead.id)
    expect(swarm?.recovered).toBe(true)
    expect(swarm?.members.get('parser')?.brief).toContain('after reload')
    expect(second.record.sends.at(-1)?.target).toBe(second.lead.id)
  })

  it('recovers the coordinator and says the board history is gone', async () => {
    const first = harness()
    await first.run('do work')
    await first.addMember(first.lead, { name: 'parser', brief: 'x' })
    await first.post(first.agentOf('parser'), { text: '@lead start' })
    const second = first.reload()
    const status = await second.run('status')
    expect(status.text).toContain('Swarm "(recovered swarm)"')
    expect(status.text).toContain('recovered from the catalog after reload')
    expect(status.text).toContain('Board history was not restored')
    expect(status.text).toContain('@parser (worker) — running')
  })

  it('does not adopt a plain subagent child as a swarm member', async () => {
    const h = harness({
      extraRows: [
        { kind: 'child', id: 'sub-1', hasChildren: false, parentId: 'whatever', depth: 1, path: 'lead/explore', mode: 'one-shot', label: 'explore' },
        { kind: 'child', id: 'sub-2', hasChildren: false, parentId: 'whatever', depth: 2, path: 'lead/parser/deep', mode: 'continuable', label: 'worker', name: 'deep' },
      ],
    })
    await expect(h.post({ id: 'sub-1', steer: () => {} }, { text: 'hi' })).rejects.toThrow(/not a member/)
    expect(h.runtime.store.forCoordinator(h.lead.id)).toBeUndefined()
  })

  it('carries diagnostic rows into a recovered swarm', async () => {
    const first = harness({
      extraRows: [{
        kind: 'diagnostic',
        id: 'broken-9',
        reason: 'unavailable',
        parentId: 'whatever',
        depth: 1,
        path: 'lead/broken',
      }],
    })
    await first.run('do work')
    await first.addMember(first.lead, { name: 'parser', brief: 'x' })
    const second = first.reload()
    const status = await second.run('status')
    expect(status.text).toContain('recovered from the catalog after reload')
    expect(status.text).toContain('Unreadable: @lead/broken (session broken-9) — unavailable')
  })

  it('does not recover a member-less swarm, even when the catalog reports a branch', async () => {
    const h = harness({
      extraRows: [{
        kind: 'diagnostic',
        id: 'broken-1',
        reason: 'corrupt',
        parentId: 'whatever',
        depth: 1,
        path: 'lead/broken',
      }],
    })
    const status = await h.run('status')
    expect(status.text).toBe('No swarm in this conversation.')
    expect(h.runtime.store.forCoordinator(h.lead.id)).toBeUndefined()
  })

  it('refuses recovery for a session whose tree root is not resident', async () => {
    const first = harness()
    await first.run('do work')
    await first.addMember(first.lead, { name: 'parser', brief: 'x' })
    const orphaned = harness({ unrecoverable: [first.services.sessionOf('parser')] })
    await expect(
      orphaned.post({ id: first.services.sessionOf('parser'), steer: () => {} }, { text: 'hi' }),
    ).rejects.toThrow(/not a member/)
    expect(orphaned.runtime.store.forCoordinator(orphaned.lead.id)).toBeUndefined()
  })

  it('does not revive a member it removed before the reload', async () => {
    const first = harness()
    await first.run('do work')
    await first.addMember(first.lead, { name: 'parser', brief: 'x' })
    await first.addMember(first.lead, { name: 'checker', brief: 'y' })
    await first.kill({ name: 'parser' })
    const second = first.reload()
    const status = await second.run('status')
    expect(status.text).toContain('@checker (worker)')
    expect(status.text).not.toContain('@parser')
    await expect(second.post(second.agentOf('parser'), { text: '@lead hi' })).rejects.toThrow(/not a member/)
  })

  it('does not resurrect a swarm the user stopped in this process', async () => {
    const first = harness()
    await first.run('do work')
    await first.addMember(first.lead, { name: 'parser', brief: 'x' })
    await first.run('stop')
    const second = first.reload()
    const status = await second.run('status')
    expect(status.text).toBe('No swarm in this conversation.')
    await expect(second.post(second.agentOf('parser'), { text: 'hi' })).rejects.toThrow(/not a member/)
  })

  it('stops a recovered swarm and says what that could not do', async () => {
    const first = plainHarness()
    await first.run('do work')
    await first.addMember(first.lead, { name: 'parser', brief: 'x' })
    const second = first.reload()
    const stopped = await second.run('stop')
    expect(stopped.text).toContain('1 member removed')
    expect(stopped.text).toContain('rebuilt from the subagent catalog')
    expect(stopped.text).toContain('no longer running')
    expect(stopped.text).not.toContain('may still be running')
    expect(second.runtime.store.forCoordinator(second.lead.id)?.closed).toBe(true)
  })

  it('recovers one swarm when two callers enter together', async () => {
    const first = harness()
    await first.run('do work')
    await first.addMember(first.lead, { name: 'parser', brief: 'x' })
    const second = first.reload()
    second.services.holdCatalog()
    // Issue the member's call first: it must resume first, so an unshared
    // record would leave the coordinator reading an orphaned board.
    const postPromise = second.post(second.agentOf('parser'), { text: '@lead racing' })
    const statusPromise = second.status(second.lead)
    second.services.releaseCatalog()
    const [posted] = await Promise.all([postPromise, statusPromise])
    expect(String(posted)).toContain('Posted #')
    const swarm = second.runtime.store.forCoordinator(second.lead.id)
    expect(swarm).toBeDefined()
    expect(second.runtime.store.for(second.services.sessionOf('parser'))).toBe(swarm)
    expect(String(await second.read(second.lead, {}))).toContain('@lead racing')
  })

  it('recovers a swarm started after a stop in the same process', async () => {
    const first = harness()
    await first.run('first swarm')
    await first.addMember(first.lead, { name: 'parser', brief: 'x' })
    await first.run('stop')
    await first.run('second swarm')
    await first.addMember(first.lead, { name: 'checker', brief: 'y' })
    const second = first.reload()
    const status = await second.run('status')
    expect(status.text).toContain('@checker (worker)')
    expect(status.text).not.toContain('@parser')
    const posted = String(await second.post(second.agentOf('checker'), { text: '@lead alive' }))
    expect(posted).toContain('Delivered to @lead')
  })

  it('tells a subagent of the swarm that it is not one of its members', async () => {
    const h = harness()
    await h.run('do work')
    await expect(h.addMember({ id: 'plain-sub', steer: () => {} }, { name: 'helper', brief: 'x' }))
      .rejects.toThrow(/not a member of its swarm/)
  })
})

describe('swarm_kill_member', () => {
  it('interrupts and disposes one member, then refuses later mentions', async () => {
    const h = harness()
    await h.run('do work')
    await h.addMember(h.lead, { name: 'parser', brief: 'x' })
    const text = String(await h.kill({ name: 'parser', reason: 'landed' }))
    expect(text).toContain('Removed @parser')
    expect(text).toContain('It was running a turn, so the cancel signal was issued')
    expect(text).toContain('Its session is released')
    expect(h.record.interrupts).toHaveLength(1)
    expect(h.record.disposed).toEqual(['parser'])
    const swarm = h.runtime.store.forCoordinator(h.lead.id)
    expect(swarm?.members.get('parser')?.state).toBe('killed')
    const again = String(await h.kill({ name: 'parser' }))
    expect(again).toContain('already removed')
  })

  it('refuses swarm tools from the removed member session', async () => {
    const h = harness()
    await h.run('do work')
    await h.addMember(h.lead, { name: 'parser', brief: 'x' })
    await h.kill({ name: 'parser' })
    await expect(h.post(h.childFor('parser'), { text: '@lead still here' })).rejects.toThrow(/removed from the swarm/)
    expect(h.runtime.store.for(h.services.sessionOf('parser'))).toBeUndefined()
  })

  it('refuses all five tools from a removed member session', async () => {
    const h = harness()
    await h.run('do work')
    await h.addMember(h.lead, { name: 'parser', brief: 'x' })
    await h.kill({ name: 'parser' })
    const killed = { id: h.services.sessionOf('parser'), steer: () => {} }
    const call = (name: string, args: Record<string, unknown>) =>
      h.tool(name).execute(args, { agent: killed as never, signal: new AbortController().signal })
    const calls: Array<[string, Record<string, unknown>]> = [
      ['swarm_add_member', { name: 'helper', brief: 'x' }],
      ['swarm_post', { text: 'hi' }],
      ['swarm_read', {}],
      ['swarm_status', {}],
      ['swarm_kill_member', { name: 'helper' }],
    ]
    for (const [name, args] of calls) {
      await expect(call(name, args), name).rejects.toThrow(/removed from the swarm/)
    }
  })

  it('reports a failed interrupt instead of claiming the session stopped', async () => {
    const h = harness({ failInterrupt: true })
    await h.run('do work')
    await h.addMember(h.lead, { name: 'parser', brief: 'x' })
    const text = String(await h.kill({ name: 'parser' }))
    expect(text).toContain('cannot confirm its session stopped')
    expect(text).toContain('interrupt failed: interrupt refused')
    expect(text).toContain('may still be running')
    expect(text).not.toContain('Its session is released')
  })

  it('agrees with the removal result when it refuses a removed session', async () => {
    const h = harness({ failInterrupt: true })
    await h.run('do work')
    await h.addMember(h.lead, { name: 'parser', brief: 'x' })
    const removal = String(await h.kill({ name: 'parser' }))
    const refusal = await h.post(h.childFor('parser'), { text: 'hi' }).catch((error: Error) => error.message)
    for (const claim of ['can no longer use swarm tools', 'name stays taken', 'may still be running']) {
      expect(removal, claim).toContain(claim)
      expect(refusal, claim).toContain(claim)
    }
  })

  it('reports a failed teardown instead of claiming the session stopped', async () => {
    const h = harness({ failDispose: true })
    await h.run('do work')
    await h.addMember(h.lead, { name: 'parser', brief: 'x' })
    const text = String(await h.kill({ name: 'parser' }))
    expect(text).toContain('cannot confirm its session stopped')
    expect(text).toContain('teardown failed: teardown refused')
  })

  it('confirms a recovered member is idle instead of leaving its stop unconfirmed', async () => {
    const first = harness()
    await first.run('do work')
    await first.addMember(first.lead, { name: 'parser', brief: 'x' })
    const second = first.reload()
    const text = String(await second.kill({ name: 'parser' }))
    expect(text).toContain('Removed @parser')
    expect(text).toContain('no activation left to release')
    expect(text).toContain('no longer running')
    expect(text).not.toContain('may still be running')
  })

  it('allows only the coordinator to remove members', async () => {
    const h = harness()
    await h.run('do work')
    await h.addMember(h.lead, { name: 'parser', brief: 'x' })
    await expect(
      h.tool('swarm_kill_member').execute({ name: 'parser' }, { agent: h.childFor('parser') as never, signal: new AbortController().signal }),
    ).rejects.toThrow(/not its coordinator/)
  })
})

describe('board persistence', () => {
  /**
   * One temp directory per test.
   * @returns the absolute path.
   */
  async function tempDir(): Promise<string> {
    const { mkdtemp } = await import('node:fs/promises')
    const { tmpdir } = await import('node:os')
    const { join } = await import('node:path')
    return mkdtemp(join(tmpdir(), 'swarm-restore-'))
  }

  it('restores the saved board for the tools after a restart', async () => {
    const stateDir = await tempDir()
    const first = harness({ stateDir })
    await first.run('Audit the parser and the formatter')
    const parser = await first.addMember(first.lead, { name: 'parser', role: 'worker', brief: 'Own the parser' })
    expect(parser).toContain('Started @parser')
    // A member post is on disk before the tool returns.
    const posted = await first.post(first.agentOf('parser'), { text: 'parser is ready' })
    expect(posted).toContain('#')

    // A host restart: the in-memory store is gone, the files and the catalog stay.
    // The same conversation, reloaded: the store is new, the files and the
    // catalog are the ones it wrote before.
    const restarted = first.reload()
    const status = await restarted.status(restarted.lead)
    // The file held the real title, not the catalog's recovery placeholder.
    expect(status).toContain('Audit the parser and the formatter')
    expect(status).not.toContain('(recovered swarm)')
    // The help text resolves the same board: a restored swarm is still this
    // conversation's, even though the store lost it.
    const help = await restarted.run('')
    expect(help.text).toContain('This conversation owns swarm "Audit the parser and the formatter"')
    // The tools read the restored board rather than the log-rebuilt one.
    const read = await restarted.read(restarted.lead, {})
    expect(read).toContain('parser is ready')
    // The sequence continues after the newest saved post, whatever it was.
    const { readdir, readFile } = await import('node:fs/promises')
    const [file] = await readdir(stateDir)
    const saved = JSON.parse(await readFile(`${stateDir}/${file ?? ''}`, 'utf8')) as {
      swarm: { posts: { seq: number }[] }
    }
    const highest = Math.max(...saved.swarm.posts.map(post => post.seq))
    const again = await restarted.post(restarted.agentOf('parser'), { text: 'carry on', to: ['lead'] })
    expect(again).toContain(`#${String(highest + 1)}`)
  })

  it('restores a stopped swarm as stopped', async () => {
    const stateDir = await tempDir()
    const first = harness({ stateDir })
    await first.run('Audit the parser')
    await first.addMember(first.lead, { name: 'parser', role: 'worker', brief: 'Own the parser' })
    await first.run('stop')
    const restarted = first.reload()
    // A closed board restores closed: the tools refuse it exactly as they refuse
    // a stopped swarm in memory, rather than offering it as active.
    await expect(restarted.status(restarted.lead)).rejects.toThrow(/stopped/)
  })

  it('keeps the coordinator when a member session restores the board', async () => {
    const stateDir = await tempDir()
    const first = harness({ stateDir })
    await first.run('Audit the parser')
    await first.addMember(first.lead, { name: 'parser', role: 'worker', brief: 'Own the parser' })
    const restarted = first.reload()
    const parser = restarted.agentOf('parser')
    // The member's own tool call is what restores the board, so the restored
    // record must keep the coordinator the file names rather than adopt the
    // session that happened to read it.
    expect(await restarted.post(parser, { text: 'parser is ready' })).toContain('#')
    expect(restarted.runtime.store.forCoordinator(restarted.lead.id)?.coordinatorId).toBe(restarted.lead.id)
    // A member must not gain the coordinator's powers through the restore.
    await expect(restarted.addMember(parser, { name: 'docs', brief: 'x' }))
      .rejects.toThrow(/member of the swarm, not its coordinator/)
    // And the board still lives in the coordinator's one file.
    const { readdir } = await import('node:fs/promises')
    expect(await readdir(stateDir)).toEqual([`${restarted.lead.id}.json`])
  })

  it('does not count a starting member twice while its join is being saved', async () => {
    const stateDir = await tempDir()
    const h = plainHarness({ stateDir, config: { maxMembers: 2 } })
    await h.run('do work')
    const files = h.runtime.files
    if (files === undefined) throw new Error('persistence expected')
    const save = files.save.bind(files)
    let releaseSave: (() => void) | undefined
    const held = new Promise<void>((resolve) => { releaseSave = resolve })
    let signalArrival: (() => void) | undefined
    const arrived = new Promise<void>((resolve) => { signalArrival = resolve })
    let first = true
    files.save = async (swarm) => {
      if (first) {
        first = false
        signalArrival?.()
        await held
      }
      return save(swarm)
    }
    const parser = h.addMember(h.lead, { name: 'parser', brief: 'x' })
    // The first add is now a member and is waiting on its join file.
    await arrived
    const docs = h.addMember(h.lead, { name: 'docs', brief: 'y' })
    releaseSave?.()
    await expect(parser).resolves.toContain('Started @parser')
    // The second member still fits: a join that already happened is not also
    // a reservation, or maxMembers would count it twice and refuse this add.
    await expect(docs).resolves.toContain('Started @docs')
    expect(h.runtime.store.forCoordinator(h.lead.id)?.members.size).toBe(2)
  })

  it('writes nothing when persistence is off', async () => {
    const stateDir = await tempDir()
    const first = harness({ stateDir, config: { persist: false } })
    await first.run('Audit the parser')
    await first.addMember(first.lead, { name: 'parser', role: 'worker', brief: 'Own the parser' })
    const { readdir } = await import('node:fs/promises')
    expect(await readdir(stateDir)).toEqual([])
  })

  it('keeps the tool working when the board cannot be saved', async () => {
    const stateDir = await tempDir()
    const { writeFile } = await import('node:fs/promises')
    const { join } = await import('node:path')
    // A file where the directory should be: every save fails, every tool works.
    const blocked = join(stateDir, 'blocked')
    await writeFile(blocked, 'not a directory', 'utf8')
    const first = harness({ stateDir: blocked })
    await first.run('Audit the parser')
    const added = await first.addMember(first.lead, { name: 'parser', role: 'worker', brief: 'Own the parser' })
    expect(added).toContain('Started @parser')
    expect(await first.status(first.lead)).toContain('parser')
  })
})

describe('the plan gate', () => {
  const ASSIGNMENT = { id: 'a1', name: 'parser', role: 'worker', brief: 'Own the parser' }

  /**
   * A host with the plan gate on and a clock the test drives.
   * @param config - gate settings this test needs.
   * @returns the host and its clock.
   */
  function gated(config: Record<string, unknown> = {}) {
    const clock = fakeClock()
    const h = harness({ timers: clock.timers, config: { gate: 'plan', ...config } })
    return { ...h, clock }
  }

  it('refuses a plan when the gate is off', async () => {
    const h = harness()
    await h.run('do work')
    await expect(h.plan({ assignments: [ASSIGNMENT], basis: 'b' })).rejects.toThrow(/gate is off/)
  })

  it('starts a member only from an approved assignment', async () => {
    const h = gated()
    await h.run('do work')
    expect(await h.plan({ assignments: [ASSIGNMENT], basis: 'the user asked for the parser' }))
      .toContain('Plan #1 submitted (a1)')
    // The wake carried the brief itself, not a digest of it.
    expect(h.record.sends.at(-1)?.text).toContain('- a1 @parser (worker): Own the parser')
    await expect(h.addMember(h.lead, { planId: 1, assignmentId: 'a1' })).rejects.toThrow(/PLAN_NOT_APPROVED/)
    expect(await h.verdict(h.agentOf('auditor'), { plan: 1, verdict: 'pass', basis: 'their words' }))
      .toContain('Plan #1 approved')
    expect(await h.addMember(h.lead, { planId: 1, assignmentId: 'a1' })).toContain('Started @parser as worker')
    const spec = h.record.activations.find(entry => entry.name === 'parser')
    expect((spec?.prompt as Array<{ text: string }>)[0]?.text).toContain('Own the parser')
    expect(h.runtime.store.forCoordinator(h.lead.id)?.plan?.assignments[0]?.status).toBe('spawned')
  })

  it('answers only the live plan, and only as the auditor', async () => {
    const h = gated()
    await h.run('do work')
    await h.plan({ assignments: [ASSIGNMENT], basis: 'b' })
    await expect(h.verdict(h.lead, { plan: 1, verdict: 'pass', basis: 'b' })).rejects.toThrow(/AUDITOR_ONLY/)
    await expect(h.verdict(h.agentOf('auditor'), { plan: 9, verdict: 'pass', basis: 'b' }))
      .rejects.toThrow(/PLAN_SUPERSEDED/)
  })

  it('refuses an objection with no user words, and one with no fix', async () => {
    const h = gated()
    await h.run('do work')
    await h.plan({ assignments: [ASSIGNMENT], basis: 'b' })
    const auditor = h.agentOf('auditor')
    await expect(h.verdict(auditor, { plan: 1, verdict: 'object', basis: '  ', reason: 'r', fix: 'f' }))
      .rejects.toThrow(/BASIS_REQUIRED/)
    await expect(h.verdict(auditor, { plan: 1, verdict: 'object', basis: 'b', reason: 'r' }))
      .rejects.toThrow(/reason/)
  })

  it('keeps the members stopped until a revised plan passes', async () => {
    const h = gated()
    await h.run('do work')
    const auditor = h.agentOf('auditor')
    await h.plan({ assignments: [ASSIGNMENT], basis: 'b' })
    expect(await h.verdict(auditor, { plan: 1, verdict: 'object', basis: 'u', reason: 'too broad', fix: 'one file' }))
      .toContain('objected')
    await expect(h.addMember(h.lead, { planId: 1, assignmentId: 'a1' })).rejects.toThrow(/PLAN_NOT_APPROVED/)
    await h.plan({ assignments: [{ ...ASSIGNMENT, brief: 'One file only' }], basis: 'b' })
    // The late verdict for plan #1 is refused instead of approving plan #2.
    await expect(h.verdict(auditor, { plan: 1, verdict: 'pass', basis: 'u' })).rejects.toThrow(/PLAN_SUPERSEDED/)
    expect(await h.verdict(auditor, { plan: 2, verdict: 'pass', basis: 'u' })).toContain('approved')
    expect(await h.addMember(h.lead, { planId: 2, assignmentId: 'a1' })).toContain('Started @parser')
    await expect(h.addMember(h.lead, { planId: 2, assignmentId: 'a1' })).rejects.toThrow(/ASSIGNMENT_CONSUMED/)
  })

  it('escalates after the objection limit', async () => {
    const h = gated({ maxObjections: 2 })
    await h.run('do work')
    const auditor = h.agentOf('auditor')
    await h.plan({ assignments: [ASSIGNMENT], basis: 'b' })
    await h.verdict(auditor, { plan: 1, verdict: 'object', basis: 'u', reason: 'r', fix: 'f' })
    await h.plan({ assignments: [ASSIGNMENT], basis: 'b' })
    expect(await h.verdict(auditor, { plan: 2, verdict: 'object', basis: 'u', reason: 'r', fix: 'f' }))
      .toContain('escalated')
    expect(h.runtime.store.forCoordinator(h.lead.id)?.plan?.state).toBe('escalated')
  })

  it('nudges an idle auditor and fails the plan when the nudges run out', async () => {
    const h = gated({ verdictIdleNudgeMs: 1_000, verdictNudges: 2, approvalTimeoutMs: 60_000 })
    await h.run('do work')
    await h.plan({ assignments: [ASSIGNMENT], basis: 'b' })
    const swarm = h.runtime.store.forCoordinator(h.lead.id)
    // A busy auditor is left alone.
    await h.clock.advance(1_000)
    expect(swarm?.plan?.nudges).toBe(0)
    h.services.setActivity('auditor', 'inactive')
    await h.clock.advance(1_000)
    expect(swarm?.plan?.nudges).toBe(1)
    expect(h.record.sends.some(send => send.text.includes('still waiting'))).toBe(true)
    await h.clock.advance(1_000)
    expect(swarm?.plan?.nudges).toBe(2)
    await h.clock.advance(1_000)
    expect(swarm?.plan?.state).toBe('unavailable')
    expect(swarm?.plan?.unavailable).toMatch(/nudge/)
    expect(JSON.stringify(h.steered)).toContain('unavailable')
  })

  it('fails the plan at the hard cap', async () => {
    const h = gated({ verdictIdleNudgeMs: 1_000, verdictNudges: 0, approvalTimeoutMs: 5_000 })
    await h.run('do work')
    await h.plan({ assignments: [ASSIGNMENT], basis: 'b' })
    await h.clock.advance(5_000)
    const plan = h.runtime.store.forCoordinator(h.lead.id)?.plan
    expect(plan?.state).toBe('unavailable')
    expect(plan?.unavailable).toMatch(/5000ms/)
  })

  it('lets the user approve a plan without stopping the swarm', async () => {
    const h = gated()
    await h.run('do work')
    await h.plan({ assignments: [ASSIGNMENT], basis: 'b' })
    const approved = await h.run('approve 1')
    expect(approved.kind).toBe('success')
    expect(approved.text).toContain('approved by the user')
    expect(await h.addMember(h.lead, { planId: 1, assignmentId: 'a1' })).toContain('Started @parser')
    const wrong = await h.run('approve 7')
    expect(wrong.kind).toBe('error')
  })

  it('protects the auditor while the gate is on', async () => {
    const h = gated()
    await h.run('do work')
    await expect(h.kill({ name: 'auditor' })).rejects.toThrow(/AUDITOR_PROTECTED/)
  })

  it('refuses to start a gated swarm without an auditor', async () => {
    const h = harness({ config: { gate: 'plan', auditor: false } })
    const result = await h.run('do work')
    expect(result.kind).toBe('error')
    expect(result.text).toContain('needs an auditor')
  })

  it('closes a gated swarm whose auditor could not start', async () => {
    // The gate rests on the auditor: a swarm that cannot judge a plan would
    // accept a task and then refuse every plan, so it is closed instead.
    const h = harness({ config: { gate: 'plan' }, failActivations: true })
    const result = await h.run('do work')
    expect(result.kind).toBe('error')
    expect(result.text).toContain('needs an auditor')
    expect(h.runtime.store.forCoordinator(h.lead.id)?.closed).toBe(true)
    // Nothing was instructed, so the conversation did not become a coordinator.
    expect(h.steered).toHaveLength(0)
  })

  it('says the plan is pending in status, and tells the coordinator how to start', async () => {
    const h = gated()
    await h.run('do work')
    const brief = (h.steered[0] as { content: Array<{ text: string }> }).content[0]?.text ?? ''
    expect(brief).toContain('This swarm is gated')
    expect(brief).toContain('swarm_plan')
    await h.plan({ assignments: [ASSIGNMENT], basis: 'b' })
    expect(await h.status(h.lead)).toContain('plan #1: submitted (1 pending)')
  })

  it('forgets the plan across a reload', async () => {
    const first = gated()
    await first.run('do work')
    await first.plan({ assignments: [ASSIGNMENT], basis: 'b' })
    const second = first.reload()
    await second.run('status')
    expect(second.runtime.store.forCoordinator(second.lead.id)?.plan).toBeUndefined()
  })

  it('refuses a plan that reuses a member name and accepts a fresh name for new work', async () => {
    const h = gated()
    await h.run('do work')
    await h.plan({ assignments: [ASSIGNMENT], basis: 'b' })
    await h.verdict(h.agentOf('auditor'), { plan: 1, verdict: 'pass', basis: 'u' })
    await h.addMember(h.lead, { planId: 1, assignmentId: 'a1' })
    await expect(h.plan({ assignments: [{ ...ASSIGNMENT, id: 'a2', brief: 'Next piece' }], basis: 'b' }))
      .rejects.toThrow(/@parser is already a member of this swarm/)
    expect(await h.plan({
      assignments: [{ ...ASSIGNMENT, id: 'a2', name: 'parser-2', brief: 'Next piece' }],
      basis: 'b',
    })).toContain('Plan #2 submitted (a2)')
  })

  it('refuses a plan assignment whose name an earlier swarm in the conversation used', async () => {
    const h = gated()
    await h.run('first')
    await h.plan({ assignments: [ASSIGNMENT], basis: 'b' })
    await h.verdict(h.agentOf('auditor'), { plan: 1, verdict: 'pass', basis: 'u' })
    await h.addMember(h.lead, { planId: 1, assignmentId: 'a1' })
    await h.run('stop')
    await h.run('second')
    await expect(h.plan({ assignments: [ASSIGNMENT], basis: 'b' }))
      .rejects.toThrow(/already carried by a subagent/)
  })
})

describe('the plan gate without a human', () => {
  it('fails a plan that keeps getting objected when the deployment fails fast', async () => {
    const clock = fakeClock()
    const h = harness({
      timers: clock.timers,
      config: { gate: 'plan', maxObjections: 1, escalationPolicy: 'fail-fast' },
    })
    await h.run('do work')
    await h.plan({ assignments: [{ id: 'a1', name: 'parser', role: 'worker', brief: 'Own the parser' }], basis: 'b' })
    const line = await h.verdict(h.agentOf('auditor'), {
      plan: 1, verdict: 'object', basis: 'u', reason: 'too broad', fix: 'one file',
    })
    expect(line).toContain('unavailable')
    const plan = h.runtime.store.forCoordinator(h.lead.id)?.plan
    expect(plan?.state).toBe('unavailable')
    expect(plan?.unavailable).toMatch(/fails fast/)
  })
})

describe('the plan gate with user authority', () => {
  it('keeps a passed plan waiting until the user approves it', async () => {
    const clock = fakeClock()
    const h = harness({
      timers: clock.timers,
      config: { gate: 'plan', approvalAuthority: 'user', approvalTimeoutMs: 60_000 },
    })
    await h.run('do work')
    await h.plan({ assignments: [{ id: 'a1', name: 'parser', role: 'worker', brief: 'Own the parser' }], basis: 'b' })
    const passed = await h.verdict(h.agentOf('auditor'), { plan: 1, verdict: 'pass', basis: 'their words' })
    expect(passed).toContain('waiting for the user')
    const swarm = h.runtime.store.forCoordinator(h.lead.id)
    // A pass is a recommendation here, so the plan is still not startable.
    expect(swarm?.plan?.state).toBe('submitted')
    await expect(h.addMember(h.lead, { planId: 1, assignmentId: 'a1' })).rejects.toThrow(/PLAN_NOT_APPROVED/)
    expect(await h.run('approve 1')).toMatchObject({ kind: 'success' })
    expect(await h.addMember(h.lead, { planId: 1, assignmentId: 'a1' })).toContain('Started @parser')
  })

  it('still fails a plan nobody answers', async () => {
    const clock = fakeClock()
    const h = harness({
      timers: clock.timers,
      config: { gate: 'plan', approvalAuthority: 'user', verdictNudges: 9, approvalTimeoutMs: 20_000 },
    })
    await h.run('do work')
    await h.plan({ assignments: [{ id: 'a1', name: 'parser', role: 'worker', brief: 'Own the parser' }], basis: 'b' })
    await clock.advance(20_000)
    const plan = h.runtime.store.forCoordinator(h.lead.id)?.plan
    expect(plan?.state).toBe('unavailable')
    expect(plan?.unavailable).toMatch(/20000ms/)
  })

  it('refuses a user override when the auditor alone approves', async () => {
    const h = harness({ config: { gate: 'plan', approvalAuthority: 'auditor' } })
    await h.run('do work')
    await h.plan({ assignments: [{ id: 'a1', name: 'parser', role: 'worker', brief: 'Own the parser' }], basis: 'b' })
    const result = await h.run('approve 1')
    expect(result.kind).toBe('error')
    expect(result.text).toContain('approvalAuthority')
  })

  it('stops nudging an auditor that has already passed the plan', async () => {
    const clock = fakeClock()
    const h = harness({
      timers: clock.timers,
      config: {
        gate: 'plan',
        approvalAuthority: 'user',
        verdictIdleNudgeMs: 1_000,
        verdictNudges: 2,
        approvalTimeoutMs: 600_000,
      },
    })
    await h.run('do work')
    await h.plan({ assignments: [{ id: 'a1', name: 'parser', role: 'worker', brief: 'Own the parser' }], basis: 'b' })
    await h.verdict(h.agentOf('auditor'), { plan: 1, verdict: 'pass', basis: 'their words' })
    const sent = h.record.sends.length
    await clock.advance(1_000)
    // The auditor answered; a nudge would ask for a verdict that already exists,
    // and every wake costs a turn.
    expect(h.record.sends.length).toBe(sent)
    const plan = h.runtime.store.forCoordinator(h.lead.id)?.plan
    expect(plan?.nudges).toBe(0)
    expect(plan?.state).toBe('submitted')
  })

  it('says the auditor passed when the hard cap is what fails the plan', async () => {
    const clock = fakeClock()
    const h = harness({
      timers: clock.timers,
      config: {
        gate: 'plan',
        approvalAuthority: 'user',
        verdictIdleNudgeMs: 1_000,
        verdictNudges: 2,
        approvalTimeoutMs: 20_000,
      },
    })
    await h.run('do work')
    await h.plan({ assignments: [{ id: 'a1', name: 'parser', role: 'worker', brief: 'Own the parser' }], basis: 'b' })
    await h.verdict(h.agentOf('auditor'), { plan: 1, verdict: 'pass', basis: 'their words' })
    await clock.advance(20_000)
    const plan = h.runtime.store.forCoordinator(h.lead.id)?.plan
    expect(plan?.state).toBe('unavailable')
    // The verdict exists, so the record must not deny it.
    expect(plan?.verdict?.verdict).toBe('pass')
    expect(plan?.unavailable).toMatch(/passed it and no approval/)
    expect(plan?.unavailable).not.toMatch(/no verdict/)
  })

  it('refuses a second verdict on a plan it already answered', async () => {
    const clock = fakeClock()
    const h = harness({
      timers: clock.timers,
      config: { gate: 'plan', approvalAuthority: 'user', approvalTimeoutMs: 600_000 },
    })
    await h.run('do work')
    await h.plan({ assignments: [{ id: 'a1', name: 'parser', role: 'worker', brief: 'Own the parser' }], basis: 'b' })
    await h.verdict(h.agentOf('auditor'), { plan: 1, verdict: 'pass', basis: 'their words' })
    await expect(h.verdict(h.agentOf('auditor'), {
      plan: 1, verdict: 'object', basis: 'their words', reason: 'too broad', fix: 'narrow it',
    })).rejects.toThrow(/PLAN_NOT_PENDING/)
    // The pass it already gave stands.
    const plan = h.runtime.store.forCoordinator(h.lead.id)?.plan
    expect(plan?.verdict?.verdict).toBe('pass')
    expect(plan?.objections).toBe(0)
  })
})
