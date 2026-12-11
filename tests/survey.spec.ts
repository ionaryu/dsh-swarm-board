/**
 * Survey mode, run against a fake host and against the store directly: the
 * peer-only Borda math, concept distinctness, the `/swarm survey` command, and a
 * board that keeps its mode, concepts, and ballots across a restart.
 */
import { mkdtemp, readFile, readdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import type { Context } from '@deepseek-ai/cordis'
import type { SubagentActivation } from '@deepseek-ai/dsh-subagent'
import type { ToolDefinition } from '@deepseek-ai/dsh-tools'
import { createSwarmCommand } from '../src/command.ts'
import { resolveConfig } from '../src/config.ts'
import { PERSIST_VERSION, SwarmFiles, recordOf } from '../src/persist.ts'
import type { SwarmRuntime } from '../src/runtime.ts'
import { SwarmStore } from '../src/store.ts'
import { formatTally, tallyOf } from '../src/survey.ts'
import { createSwarmTools } from '../src/tools.ts'
import type { Ballot, Swarm } from '../src/types.ts'

interface FakeAgent {
  readonly id: string
  steer(message: unknown): void
}

interface Recorded {
  readonly activations: Array<Record<string, unknown>>
  readonly sends: Array<{ target: string; text: string }>
}

/** The services one fake host provides, shared across a simulated reload. */
interface Services {
  readonly rootId: string
  readonly subagents: Record<string, unknown>
  readonly record: Recorded
  sessionOf(name: string): string
}

/** Distinct tree roots, so one test's host never covers another test's recovery. */
let hostSeq = 0

/**
 * Build the fake subagent service and its catalog.
 * @returns the service, what it recorded, and the catalog it exposes.
 */
function createServices(): Services {
  const host = ++hostSeq
  const rootId = `survey-lead-${host}`
  const record: Recorded = { activations: [], sends: [] }
  const rows: Array<Record<string, unknown>> = []
  let nextChild = 1

  const sessionOf = (name: string): string => {
    const row = rows.find(entry => entry.name === name)
    if (row === undefined) throw new Error(`no catalog entry named ${name}`)
    return String(row.id)
  }

  const subagents = {
    async startActivation(spec: Record<string, unknown>): Promise<SubagentActivation> {
      record.activations.push(spec)
      const childId = `survey-child-${host}-${nextChild++}`
      const name = String(spec.name)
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
        async dispose(): Promise<void> {},
      }
      return activation as unknown as SubagentActivation
    },
    async sendMessage(_sender: unknown, target: string, content: Array<{ text: string }>): Promise<unknown> {
      record.sends.push({ target, text: content[0]?.text ?? '' })
      return { ok: true }
    },
    interrupt(): void {},
    rootOf(): { id: string } {
      return { id: rootId }
    },
    getProvider(name: string): Record<string, unknown> {
      return { name, capabilities: {}, inheritsParentContext: false, prepareContinuable: async () => ({}) }
    },
    async listDescendants(): Promise<Array<Record<string, unknown>>> {
      return rows.map(row => ({ ...row, activity: 'inactive' }))
    },
    capacityOf(): { running: number; limit: number } {
      return { running: 0, limit: 8 }
    },
  }
  return { rootId, subagents, record, sessionOf }
}

/** One built host: the services, store, runtime, tools, and command the plugin sees. */
function build(services: Services, config: Record<string, unknown> = {}, stateDir?: string) {
  const ctx = {
    tools: { register: () => () => {} },
    subagents: services.subagents,
    logger: { warn: () => {} },
  }
  const resolved = resolveConfig(config)
  const files = stateDir === undefined || !resolved.persist
    ? undefined
    : new SwarmFiles({ dir: stateDir, days: resolved.persistDays, now: () => 1_000, warn: () => {} })
  const runtime: SwarmRuntime = {
    ctx: ctx as unknown as Context,
    store: new SwarmStore({ boardLimit: 50, now: () => 1_000 }),
    config: resolved,
    ...(files === undefined ? {} : { files }),
  }
  const steered: unknown[] = []
  const lead: FakeAgent = { id: services.rootId, steer: (message) => { steered.push(message) } }
  const tools = createSwarmTools(runtime)
  const tool = (name: string) => {
    const found = tools.find(candidate => candidate.name === name)
    if (found === undefined) throw new Error(`missing tool ${name}`)
    return {
      def: found as ToolDefinition,
      execute: (args: unknown, exec: unknown) => found.execute(args, exec as never),
    }
  }
  const exec = (agent: FakeAgent) => ({ agent: agent as never, signal: new AbortController().signal })
  const agentOf = (name: string): FakeAgent => ({ id: services.sessionOf(name), steer: () => {} })
  const command = createSwarmCommand(runtime)
  return {
    runtime,
    lead,
    steered,
    record: services.record,
    services,
    agentOf,
    command,
    def: (name: string) => tool(name).def,
    run: (rawInput: string) => command.handler({
      commandId: 'c1' as never,
      agent: lead as never,
      rawInput,
      attachments: [],
      signal: new AbortController().signal,
    }),
    addMember: async (args: Record<string, unknown>) =>
      String(await tool('swarm_add_member').execute(args, exec(lead))),
    status: (agent: FakeAgent = lead) => tool('swarm_status').execute({}, exec(agent)),
    vote: async (agent: FakeAgent, args: Record<string, unknown>) =>
      String(await tool('swarm_vote').execute(args, exec(agent))),
    tally: async (agent: FakeAgent = lead, args: Record<string, unknown> = {}) =>
      String(await tool('swarm_tally').execute(args, exec(agent))),
    concept: async (args: Record<string, unknown>, agent: FakeAgent = lead) =>
      String(await tool('swarm_concept').execute(args, exec(agent))),
    kill: async (args: Record<string, unknown>) => String(await tool('swarm_kill_member').execute(args, exec(lead))),
  }
}

/**
 * One fake host, plus a way to simulate a plugin reload over the same services.
 * @param config - configuration overrides for this host.
 * @param stateDir - directory board files go to; omitted leaves persistence off.
 * @returns the host and a `reload()` that keeps only the files and the catalog.
 */
function harness(config: Record<string, unknown> = {}, stateDir?: string) {
  const services = createServices()
  const built = build(services, config, stateDir)
  return { ...built, services, reload: () => build(services, config, stateDir) }
}

/**
 * A host that starts no auditor, so a survey's electorate is exactly the members
 * a test added. The auditor's own seat in a round has its own test.
 * @param config - configuration overrides for this host.
 * @param stateDir - directory board files go to; omitted leaves persistence off.
 * @returns the host.
 */
function plainHarness(config: Record<string, unknown> = {}, stateDir?: string) {
  return harness({ auditor: false, ...config }, stateDir)
}

/**
 * A survey swarm with one member per name, held by a store a test can write to.
 * @param names - member names, in join order.
 * @returns the store and the swarm.
 */
function surveySwarm(names: readonly string[]): { readonly store: SwarmStore; readonly swarm: Swarm } {
  const store = new SwarmStore({ boardLimit: 50, now: () => 1_000 })
  const swarm = store.create({
    title: 'Compare the caches',
    task: 'Compare the caches',
    mode: 'survey',
    coordinatorId: 'coordinator',
    provider: 'spawn',
  })
  for (const name of names) {
    store.addMember(swarm, {
      name,
      role: 'worker',
      sessionId: `session-${name}`,
      brief: `Own ${name}`,
      concept: `lens ${name}`,
      createdAt: 1,
      state: 'waiting',
    })
  }
  return { store, swarm }
}

/**
 * Record one ballot per name, in the order the table lists them.
 * @param store - the store that owns the swarm.
 * @param swarm - the survey swarm.
 * @param ballots - rankings by author.
 */
function cast(store: SwarmStore, swarm: Swarm, ballots: Readonly<Record<string, readonly string[]>>): void {
  for (const [from, ranking] of Object.entries(ballots)) {
    const ballot: Ballot = { from, ranking, reasons: {}, at: 1_000 }
    store.recordBallot(swarm, ballot)
  }
}

/**
 * One temp directory per test.
 * @returns the absolute path.
 */
async function tempDir(): Promise<string> {
  return mkdtemp(join(tmpdir(), 'swarm-survey-'))
}

describe('the peer-only Borda tally', () => {
  it('counts points from every voter except the candidate, and never from itself', () => {
    const { store, swarm } = surveySwarm(['a', 'b', 'c'])
    cast(store, swarm, { a: ['b', 'c'], b: ['a', 'c'], c: ['a', 'b'] })
    const tally = tallyOf(swarm)
    expect(tally.voters).toEqual(['a', 'b', 'c'])
    // A ballot over two candidates gives 2 points for first, 1 for second.
    expect(tally.scoredBy).toBe(2)
    expect(tally.maxPoints).toBe(4)
    expect(tally.candidates.map(candidate => [candidate.name, candidate.points, candidate.firstPlaces]))
      .toEqual([['a', 4, 2], ['b', 3, 1], ['c', 2, 0]])
    // Every point cast is counted once: 3 ballots of 2 + 1 points.
    expect(tally.candidates.reduce((sum, candidate) => sum + candidate.points, 0)).toBe(9)
    // A ballot ranks the other members, so a candidate never scores itself.
    for (const ballot of tally.ballots) expect(ballot.ranking).not.toContain(ballot.from)
    expect(tally.candidates.map(candidate => candidate.rank)).toEqual([1, 2, 3])
    expect(tally.candidates.some(candidate => candidate.tied)).toBe(false)
  })

  it('reports equal totals as one shared rank instead of breaking the tie', () => {
    const { store, swarm } = surveySwarm(['a', 'b', 'c'])
    // Every candidate is first on one ballot and last on the other, so all tie.
    cast(store, swarm, { a: ['b', 'c'], b: ['c', 'a'], c: ['a', 'b'] })
    const tally = tallyOf(swarm)
    expect(tally.candidates.map(candidate => [candidate.name, candidate.points, candidate.rank, candidate.tied]))
      .toEqual([['a', 3, 1, true], ['b', 3, 1, true], ['c', 3, 1, true]])
  })

  it('keeps a lower tie tied and lists it in join order', () => {
    const { store, swarm } = surveySwarm(['a', 'b', 'c', 'd'])
    cast(store, swarm, { a: ['b', 'c', 'd'], b: ['a', 'd', 'c'], c: ['a', 'b', 'd'], d: ['a', 'b', 'c'] })
    const tally = tallyOf(swarm)
    expect(tally.candidates.map(candidate => [candidate.name, candidate.points, candidate.rank, candidate.tied]))
      .toEqual([['a', 9, 1, false], ['b', 7, 2, false], ['c', 4, 3, true], ['d', 4, 3, true]])
  })

  it('collects the dissent: who ranked a candidate last, and who did not rank it first', () => {
    const { store, swarm } = surveySwarm(['a', 'b', 'c'])
    cast(store, swarm, { a: ['b', 'c'], b: ['a', 'c'], c: ['a', 'b'] })
    const tally = tallyOf(swarm)
    const a = tally.candidates.find(candidate => candidate.name === 'a')
    // a is ranked by b and c, and both put it first; its own ballot cannot.
    expect(a?.firstPlaces).toBe(2)
    expect(a?.last).toEqual([])
    expect(a?.notFirst).toEqual([])
    const c = tally.candidates.find(candidate => candidate.name === 'c')
    expect(c?.last).toEqual(['a', 'b'])
    expect(c?.notFirst).toEqual(['a', 'b'])
    const b = tally.candidates.find(candidate => candidate.name === 'b')
    expect(b?.last).toEqual(['c'])
    expect(b?.notFirst).toEqual(['c'])
  })

  it('separates a shared first place from a collapse, and calls neither agreement', () => {
    const { store, swarm } = surveySwarm(['a', 'b', 'c'])
    cast(store, swarm, { a: ['b', 'c'], b: ['a', 'c'], c: ['a', 'b'] })
    const tally = tallyOf(swarm)
    expect(tally.unanimousFirst).toBe('a')
    // Every ballot ranks one of the other two, so no two ballots share two candidates.
    expect(tally.orderAgreement).toBeUndefined()
    expect(tally.alarm).toBe('convergence')
    const text = formatTally(swarm, tally, 4_000)
    expect(text).toContain('Convergence alarm: every ballot that ranked @a put it first (2 of 2)')
    expect(text).toContain('the lenses stayed apart and still landed on the same first choice')
    expect(text).toContain('Not a result to report as agreement either way.')
    expect(text).toContain('ask the user before spending another round')
  })

  it('calls an agreeing order under a shared first place a collapse to run again', () => {
    const { store, swarm } = surveySwarm(['a', 'b', 'c', 'd'])
    cast(store, swarm, { a: ['b', 'c', 'd'], b: ['a', 'c', 'd'], c: ['a', 'b', 'd'], d: ['a', 'b', 'c'] })
    const tally = tallyOf(swarm)
    expect(tally.unanimousFirst).toBe('a')
    expect(tally.orderAgreement).toBe(1)
    expect(tally.alarm).toBe('collapse')
    const text = formatTally(swarm, tally, 4_000)
    expect(text).toContain('Collapse alarm: every ballot that ranked @a put it first (3 of 3)')
    expect(text).toContain('the orders agree, so the lenses produced one answer')
    expect(text).toContain('Re-assign the concept cards so they diverge and run the round again')
  })

  it('does not alarm when the first places are split', () => {
    const { store, swarm } = surveySwarm(['a', 'b', 'c'])
    cast(store, swarm, { a: ['b', 'c'], b: ['c', 'a'], c: ['a', 'b'] })
    const tally = tallyOf(swarm)
    expect(tally.unanimousFirst).toBeUndefined()
    expect(tally.alarm).toBe('none')
    expect(formatTally(swarm, tally, 4_000)).not.toContain('alarm')
  })

  it('quotes the ballots, the points, the ties and the dissent in one table', () => {
    const { store, swarm } = surveySwarm(['a', 'b', 'c'])
    cast(store, swarm, { a: ['b', 'c'], b: ['a', 'c'], c: ['a', 'b'] })
    const text = formatTally(swarm, tallyOf(swarm), 4_000)
    expect(text).toContain('Tally of survey swarm "Compare the caches": 3 live members voted, 3 ballots')
    expect(text).toContain('Peer-only Borda')
    expect(text).toContain('- @a: @b > @c')
    expect(text).toContain('1. @a — 4 points, first on 2 of 2 ballots')
    expect(text).toContain('3. @c — 2 points, first on 0 of 2 ballots')
    expect(text).toContain('Dissent')
    expect(text).toContain('- @c: ranked last on 2 of 2 ballots (@a, @b); not first on 2 of 2 ballots (@a, @b).')
    // The table is a count, not a recommendation.
    expect(text).not.toMatch(/recommend|winner|should/i)
  })
})

describe('swarm_vote', () => {
  it('records a ballot and reports only the count of members that voted', async () => {
    const h = plainHarness()
    await h.run('survey Compare the caches')
    await h.addMember({ name: 'a', brief: 'Own a', concept: 'lens a' })
    await h.addMember({ name: 'b', brief: 'Own b', concept: 'lens b' })
    const text = await h.vote(h.agentOf('a'), { ranking: ['b'] })
    expect(text).toContain('Ballot recorded for @a')
    expect(text).toContain('1 of 2 live members have voted')
    // A ballot never reveals what anybody else put where.
    expect(text).not.toContain('@b')
    const swarm = h.runtime.store.forCoordinator(h.lead.id)
    expect(swarm?.ballots.get('a')?.ranking).toEqual(['b'])
  })

  it('replaces an earlier ballot instead of adding a second one', async () => {
    const h = plainHarness()
    await h.run('survey Compare the caches')
    await h.addMember({ name: 'a', brief: 'Own a', concept: 'lens a' })
    await h.addMember({ name: 'b', brief: 'Own b', concept: 'lens b' })
    await h.vote(h.agentOf('a'), { ranking: ['b'] })
    await h.vote(h.agentOf('a'), { ranking: ['b'], reasons: { b: 'its evidence held' } })
    const text = await h.vote(h.agentOf('a'), { ranking: ['b'], reasons: { b: 'it held up' } })
    expect(text).toContain('It replaces the ballot you recorded earlier')
    const swarm = h.runtime.store.forCoordinator(h.lead.id)
    expect(swarm?.ballots.size).toBe(1)
    expect(swarm?.ballots.get('a')?.reasons).toEqual({ b: 'it held up' })
  })

  it('refuses a ballot that is not a permutation of the other live members', async () => {
    const h = plainHarness()
    await h.run('survey Compare the caches')
    await h.addMember({ name: 'a', brief: 'Own a', concept: 'lens a' })
    await h.addMember({ name: 'b', brief: 'Own b', concept: 'lens b' })
    await h.addMember({ name: 'c', brief: 'Own c', concept: 'lens c' })
    const a = h.agentOf('a')
    await expect(h.vote(a, { ranking: ['b', 'b'] })).rejects.toThrow(/lists @b twice/)
    await expect(h.vote(a, { ranking: ['a', 'b'] })).rejects.toThrow(/must not include you/)
    await expect(h.vote(a, { ranking: ['b', 'ghost'] })).rejects.toThrow(/not a live member/)
    await expect(h.vote(a, { ranking: ['b'] })).rejects.toThrow(/missing @c/)
    await expect(h.vote(a, { ranking: 'b' })).rejects.toThrow(/array of member names/)
    await expect(h.vote(a, { ranking: ['b', 'c'], reasons: { b: 'x'.repeat(201) } }))
      .rejects.toThrow(/longer than 200/)
    await expect(h.vote(a, { ranking: ['b', 'c'], reasons: { ghost: 'x' } }))
      .rejects.toThrow(/not in your ranking/)
    await expect(h.vote(a, { ranking: ['b', 'c'] })).resolves.toContain('Ballot recorded for @a')
  })

  it('refuses the coordinator, and refuses in a work swarm', async () => {
    const h = plainHarness()
    await h.run('survey Compare the caches')
    await h.addMember({ name: 'a', brief: 'Own a', concept: 'lens a' })
    await h.addMember({ name: 'b', brief: 'Own b', concept: 'lens b' })
    await expect(h.vote(h.lead, { ranking: ['a', 'b'] }))
      .rejects.toThrow(/the coordinator does not vote/)
    const work = plainHarness()
    await work.run('Divide the work')
    await work.addMember({ name: 'a', brief: 'Own a' })
    await expect(work.vote(work.agentOf('a'), { ranking: [] }))
      .rejects.toThrow(/survey tool/)
  })

  it('gives a survey member its concept and the voting rules', async () => {
    const h = plainHarness()
    await h.run('survey Compare the caches')
    await h.addMember({ name: 'a', brief: 'Write findings to notes/a.md', concept: 'lens: cost pressure' })
    const prompt = (h.record.activations[0]?.prompt as Array<{ text: string }>)[0]?.text ?? ''
    expect(prompt).toContain('Your concept card:')
    expect(prompt).toContain('lens: cost pressure')
    expect(prompt).toContain('do not read, restate, or extend another member\'s concept')
    expect(prompt).toContain('Write your findings to the file path your brief names')
    expect(prompt).toContain('Every claim carries its source and how you checked it')
    expect(prompt).toContain('`swarm_vote`')
    expect(prompt).toContain('Do not read the ballots of others before you vote')
    expect(prompt).toContain('never yourself')
  })
})

describe('concept cards', () => {
  it('requires a concept in a survey and records it', async () => {
    const h = plainHarness()
    await h.run('survey Compare the caches')
    await expect(h.addMember({ name: 'a', brief: 'Own a' })).rejects.toThrow(/concept must be a non-empty string/)
    expect(h.record.activations).toEqual([])
    await expect(h.addMember({ name: 'a', brief: 'Own a', concept: 'lens: cost pressure' }))
      .resolves.toContain('Started @a')
    expect(h.runtime.store.forCoordinator(h.lead.id)?.members.get('a')?.concept).toBe('lens: cost pressure')
  })

  it('refuses a duplicate concept and names the member that holds it', async () => {
    const h = plainHarness()
    await h.run('survey Compare the caches')
    await h.addMember({ name: 'a', brief: 'Own a', concept: 'Lens:  Cost   Pressure' })
    const refusal = await h.addMember({ name: 'b', brief: 'Own b', concept: ' lens: cost pressure ' })
      .catch((error: Error) => error.message)
    expect(refusal).toContain('@a already holds that concept')
    expect(h.record.activations).toHaveLength(1)
    await expect(h.addMember({ name: 'b', brief: 'Own b', concept: 'lens: latency' }))
      .resolves.toContain('Started @b')
  })

  it('records an optional concept in a work swarm, and still refuses a duplicate', async () => {
    const h = plainHarness()
    await h.run('Divide the work')
    await expect(h.addMember({ name: 'a', brief: 'Own a' })).resolves.toContain('Started @a')
    await expect(h.addMember({ name: 'b', brief: 'Own b', concept: 'lens: cost pressure' }))
      .resolves.toContain('Started @b')
    // Distinctness is a rule of the field, in both modes; only the requirement
    // that every member holds one is survey-only.
    await expect(h.addMember({ name: 'c', brief: 'Own c', concept: 'lens: cost pressure' }))
      .rejects.toThrow(/@b already holds that concept/)
    // A work swarm records the concept but does not brief the member about it.
    const prompt = (h.record.activations[1]?.prompt as Array<{ text: string }>)[0]?.text ?? ''
    expect(prompt).not.toContain('Your concept card:')
  })
})

describe('/swarm survey', () => {
  it('starts a survey swarm and briefs the coordinator to define concepts and count votes', async () => {
    const h = harness()
    const result = await h.run('survey Compare the caches')
    expect(result.kind).toBe('success')
    expect(result.text).toContain('Swarm "Compare the caches" started in survey mode.')
    expect(result.text).toContain('Every member gets its own concept')
    const swarm = h.runtime.store.forCoordinator(h.lead.id)
    expect(swarm?.mode).toBe('survey')
    expect(swarm?.task).toBe('Compare the caches')
    const brief = (h.steered[0] as { content: Array<{ text: string }> }).content[0]?.text ?? ''
    expect(brief).toContain('as a survey swarm')
    expect(brief).toContain('concept card')
    for (const field of ['lens', 'starting source class', 'prior hypothesis', 'falsification condition', 'evaluation weighting']) {
      expect(brief).toContain(field)
    }
    expect(brief).toContain('no two members may share one')
    expect(brief).toContain('Publish the voting rules')
    expect(brief).toContain('ties are reported and never broken')
    expect(brief).toContain('a shared first place is never agreement')
    expect(brief).toContain('run the round again')
    expect(brief).toContain('report it with its dissent')
    expect(brief).toContain('one batched round')
    expect(brief).toContain('swarm_tally')
    expect(brief).toContain('define, relay, tally, report')
    expect(brief).toContain('do not choose')
    expect(brief).toContain('do not re-rank')
    expect(brief).toContain('do not curate the summary')
  })

  it('keeps the plain command on the work mode', async () => {
    const h = harness()
    const result = await h.run('Add tests for the parser')
    expect(result.text).toContain('Swarm "Add tests for the parser" started.')
    expect(h.runtime.store.forCoordinator(h.lead.id)?.mode).toBe('work')
    const brief = (h.steered[0] as { content: Array<{ text: string }> }).content[0]?.text ?? ''
    expect(brief).not.toContain('survey')
  })

  it('answers `/swarm survey` with the mode help and starts nothing', async () => {
    const h = harness()
    const result = await h.run('survey')
    expect(result.kind).toBe('success')
    expect(result.text).toContain('/swarm survey <task>')
    expect(result.text).toContain('every member gets its own concept')
    expect(h.runtime.store.forCoordinator(h.lead.id)).toBeUndefined()
  })

  it('runs status and stop on the conversation\'s swarm in either mode', async () => {
    const h = plainHarness()
    await h.run('survey Compare the caches')
    await h.addMember({ name: 'a', brief: 'Own a', concept: 'lens a' })
    await h.addMember({ name: 'b', brief: 'Own b', concept: 'lens b' })
    const status = await h.run('survey status')
    expect(status.text).toContain('Swarm "Compare the caches" (survey)')
    expect(status.text).toContain('Ballots: 0 of 2 live members have voted; missing @a, @b.')
    await h.vote(h.agentOf('b'), { ranking: ['a'] })
    expect((await h.run('status')).text).toContain('Ballots: 1 of 2 live members have voted; missing @a.')
    const stopped = await h.run('survey stop')
    expect(stopped.text).toContain('2 members removed')
    expect(h.runtime.store.forCoordinator(h.lead.id)?.closed).toBe(true)
  })

  it('blocks a second swarm in either direction while one is running', async () => {
    const first = harness()
    await first.run('Divide the work')
    const second = await first.run('survey Compare the caches')
    expect(second.kind).toBe('error')
    expect(second.text).toContain('still running')
    const third = plainHarness()
    await third.run('survey Compare the caches')
    const fourth = await third.run('Divide the work')
    expect(fourth.kind).toBe('error')
    expect(fourth.text).toContain('still running')
  })
})

describe('swarm_concept', () => {
  it('replaces a live member card without recreating the member', async () => {
    const h = plainHarness()
    await h.run('survey Compare the caches')
    await h.addMember({ name: 'a', brief: 'Own a', concept: 'lens a' })
    const before = h.runtime.store.forCoordinator(h.lead.id)
    const sessionId = before?.members.get('a')?.sessionId
    const text = await h.concept({ name: 'a', concept: 'lens a2' })
    expect(text).toContain('concept card of @a')
    const after = h.runtime.store.forCoordinator(h.lead.id)
    expect(after?.members.get('a')?.concept).toBe('lens a2')
    // The same session keeps the member: only the lens changed.
    expect(after?.members.get('a')?.sessionId).toBe(sessionId)
  })

  it('refuses a card another live member holds, and a work swarm', async () => {
    const h = plainHarness()
    await h.run('survey Compare the caches')
    await h.addMember({ name: 'a', brief: 'Own a', concept: 'lens a' })
    await h.addMember({ name: 'b', brief: 'Own b', concept: 'lens b' })
    await expect(h.concept({ name: 'b', concept: '  LENS   A  ' })).rejects.toThrow(/already holds that concept/)
    const work = plainHarness()
    await work.run('Divide the work')
    await expect(work.concept({ name: 'a', concept: 'lens' })).rejects.toThrow(/survey tool/)
  })

  it('belongs to the coordinator only', async () => {
    const h = plainHarness()
    await h.run('survey Compare the caches')
    await h.addMember({ name: 'a', brief: 'Own a', concept: 'lens a' })
    await expect(h.concept({ name: 'a', concept: 'lens a2' }, h.agentOf('a'))).rejects.toThrow(/not its coordinator/)
  })
})

describe('swarm_tally', () => {
  it('counts the ballots and refuses a second tally over the same set', async () => {
    const h = plainHarness()
    await h.run('survey Compare the caches')
    await h.addMember({ name: 'a', brief: 'Own a', concept: 'lens a' })
    await h.addMember({ name: 'b', brief: 'Own b', concept: 'lens b' })
    await h.addMember({ name: 'c', brief: 'Own c', concept: 'lens c' })
    await h.vote(h.agentOf('a'), { ranking: ['b', 'c'] })
    await h.vote(h.agentOf('b'), { ranking: ['a', 'c'] })
    await h.vote(h.agentOf('c'), { ranking: ['a', 'b'] })
    const text = await h.tally()
    expect(text).toContain('Tally of survey swarm "Compare the caches": 3 live members voted, 3 ballots')
    expect(text).toContain('1. @a — 4 points')
    expect(text).toContain('Convergence alarm')
    // A stale table must not be mistaken for a fresh one.
    await expect(h.tally()).rejects.toThrow(/TALLY_REPEATED/)
    // A replaced ballot makes the set new again.
    await h.vote(h.agentOf('a'), { ranking: ['c', 'b'] })
    await expect(h.tally()).resolves.toContain('Tally of survey swarm')
    // And `revote` recounts the same set deliberately.
    await expect(h.tally(h.lead, { revote: true })).resolves.toContain('Tally of survey swarm')
  })

  it('refuses while a live member has not voted, naming who is missing', async () => {
    const h = plainHarness()
    await h.run('survey Compare the caches')
    await h.addMember({ name: 'a', brief: 'Own a', concept: 'lens a' })
    await h.addMember({ name: 'b', brief: 'Own b', concept: 'lens b' })
    await h.addMember({ name: 'c', brief: 'Own c', concept: 'lens c' })
    await h.vote(h.agentOf('a'), { ranking: ['b', 'c'] })
    await h.vote(h.agentOf('c'), { ranking: ['a', 'b'] })
    await expect(h.tally()).rejects.toThrow(/not every live member has voted; missing @b/)
  })

  it('refuses a round too small to decide anything', async () => {
    const h = plainHarness()
    await h.run('survey Compare the caches')
    await h.addMember({ name: 'a', brief: 'Own a', concept: 'lens a' })
    await h.addMember({ name: 'b', brief: 'Own b', concept: 'lens b' })
    await h.vote(h.agentOf('a'), { ranking: ['b'] })
    await h.vote(h.agentOf('b'), { ranking: ['a'] })
    // Two ballots of one candidate each always tie, so the round cannot decide.
    await expect(h.tally()).rejects.toThrow(/a tally needs at least three live members/)
  })

  it('refuses a ballot that predates the current membership', async () => {
    const h = plainHarness()
    await h.run('survey Compare the caches')
    await h.addMember({ name: 'a', brief: 'Own a', concept: 'lens a' })
    await h.addMember({ name: 'b', brief: 'Own b', concept: 'lens b' })
    await h.vote(h.agentOf('a'), { ranking: ['b'] })
    await h.addMember({ name: 'c', brief: 'Own c', concept: 'lens c' })
    await h.vote(h.agentOf('b'), { ranking: ['a', 'c'] })
    await h.vote(h.agentOf('c'), { ranking: ['a', 'b'] })
    await expect(h.tally()).rejects.toThrow(/no longer rank the live members exactly, so wake them to vote again: @a/)
  })

  it('belongs to the coordinator, and only to a survey swarm', async () => {
    const h = plainHarness()
    await h.run('survey Compare the caches')
    await h.addMember({ name: 'a', brief: 'Own a', concept: 'lens a' })
    await h.addMember({ name: 'b', brief: 'Own b', concept: 'lens b' })
    await h.vote(h.agentOf('a'), { ranking: ['b'] })
    await h.vote(h.agentOf('b'), { ranking: ['a'] })
    await expect(h.tally(h.agentOf('a'))).rejects.toThrow(/not its coordinator/)
    const work = plainHarness()
    await work.run('Divide the work')
    await expect(work.tally()).rejects.toThrow(/survey tool/)
  })

  it('counts the auditor as a live member, because the rule covers every member', async () => {
    const h = harness()
    await h.run('survey Compare the caches')
    await h.addMember({ name: 'a', brief: 'Own a', concept: 'lens a' })
    await h.addMember({ name: 'b', brief: 'Own b', concept: 'lens b' })
    await h.vote(h.agentOf('a'), { ranking: ['b', 'auditor'] })
    await h.vote(h.agentOf('b'), { ranking: ['a', 'auditor'] })
    await expect(h.tally()).rejects.toThrow(/missing @auditor/)
    // The auditor learns from its own brief that a ballot wake is answered with the tool.
    const auditorPrompt = (h.record.activations[0]?.prompt as Array<{ text: string }>)[0]?.text ?? ''
    expect(auditorPrompt).toContain('`swarm_vote`')
    expect(auditorPrompt).toContain('A ballot wake is the one answer that is not a board post')
    await h.vote(h.agentOf('auditor'), { ranking: ['a', 'b'] })
    const text = await h.tally()
    expect(text).toContain('3 live members voted, 3 ballots')
    // The auditor is a candidate like any member, so its conclusion is ranked too.
    expect(text).toContain('@auditor —')
  })
})

describe('survey persistence', () => {
  it('round-trips the mode, the concepts, and the ballots', async () => {
    const dir = await tempDir()
    const files = new SwarmFiles({ dir, days: 30, now: () => Date.now(), warn: () => {} })
    const { store, swarm } = surveySwarm(['a', 'b'])
    store.recordBallot(swarm, { from: 'a', ranking: ['b'], reasons: { b: 'its evidence held' }, at: 1_000 })
    store.recordBallot(swarm, { from: 'b', ranking: ['a'], reasons: {}, at: 1_000 })
    await files.save(swarm)

    const record = await files.load('coordinator')
    expect(record?.v).toBe(PERSIST_VERSION)
    expect(record?.swarm.mode).toBe('survey')
    expect(record?.swarm.members[0]?.concept).toBe('lens a')
    expect(record?.swarm.ballots).toHaveLength(2)

    const restored = new SwarmStore({ boardLimit: 50, now: () => 1_000 }).restore({
      title: record!.swarm.title,
      task: record!.swarm.task,
      mode: record!.swarm.mode,
      coordinatorId: 'coordinator',
      provider: record!.swarm.provider,
      createdAt: record!.swarm.createdAt,
      closed: record!.swarm.closed,
      ballots: (record!.swarm.ballots ?? []).map(ballot => ({ ...ballot, ranking: [...ballot.ranking], reasons: { ...ballot.reasons } })),
      members: record!.swarm.members.map(entry => ({ ...entry })),
      posts: record!.swarm.posts.map(post => ({ ...post, to: [...post.to], delivery: post.delivery ?? [] })),
    })
    expect(restored.mode).toBe('survey')
    expect(restored.members.get('a')?.concept).toBe('lens a')
    expect(restored.ballots.get('a')?.reasons).toEqual({ b: 'its evidence held' })
    expect([...restored.ballots.keys()]).toEqual(['a', 'b'])
    expect(tallyOf(restored).candidates.map(candidate => candidate.name)).toEqual(['a', 'b'])
  })

  it('writes the same record a work swarm wrote before survey existed', async () => {
    const dir = await tempDir()
    const files = new SwarmFiles({ dir, days: 30, now: () => Date.now(), warn: () => {} })
    const store = new SwarmStore({ boardLimit: 50, now: () => 1_000 })
    const swarm = store.create({ title: 'Audit trail', task: 'Add an audit trail', coordinatorId: 'coordinator', provider: 'spawn' })
    store.addMember(swarm, { name: 'parser', role: 'worker', sessionId: 's-parser', brief: 'Own parser', createdAt: 10, state: 'waiting' })
    await files.save(swarm)
    const record = recordOf(swarm, 1)
    expect(Object.keys(record.swarm).sort())
      .toEqual(['closed', 'coordinatorId', 'createdAt', 'dropped', 'members', 'posts', 'provider', 'task', 'title'])
    expect(Object.keys(record.swarm.members[0] ?? {}).sort())
      .toEqual(['brief', 'createdAt', 'name', 'role', 'sessionId', 'state'])
    const saved = JSON.parse(await readFile(files.pathFor('coordinator'), 'utf8')) as { swarm: { mode?: string } }
    expect(saved.swarm.mode).toBeUndefined()
    expect((await readdir(dir))).toEqual(['coordinator.json'])
  })

  it('restores a file from before survey as a work swarm with no ballots', async () => {
    const dir = await tempDir()
    const files = new SwarmFiles({ dir, days: 30, now: () => Date.now(), warn: () => {} })
    const legacy = {
      v: PERSIST_VERSION,
      savedAt: 1,
      swarm: {
        coordinatorId: 'coordinator',
        title: 'Audit trail',
        task: 'Add an audit trail',
        provider: 'spawn',
        createdAt: 10,
        closed: false,
        dropped: 0,
        members: [{ name: 'parser', role: 'worker', sessionId: 's-parser', brief: 'Own parser', createdAt: 10, state: 'waiting' }],
        posts: [],
      },
    }
    const { writeFile } = await import('node:fs/promises')
    await writeFile(join(dir, 'coordinator.json'), JSON.stringify(legacy), 'utf8')
    const record = await files.load('coordinator')
    expect(record?.swarm.mode).toBe('work')
    expect(record?.swarm.ballots).toEqual([])
    expect(record?.swarm.members[0]?.concept).toBeUndefined()
    const restored = new SwarmStore({ boardLimit: 50, now: () => 1_000 }).restore({
      title: record!.swarm.title,
      task: record!.swarm.task,
      coordinatorId: 'coordinator',
      provider: record!.swarm.provider,
      createdAt: record!.swarm.createdAt,
      closed: record!.swarm.closed,
      members: record!.swarm.members.map(entry => ({ ...entry })),
      posts: [],
    })
    expect(restored.mode).toBe('work')
    expect(restored.ballots.size).toBe(0)
  })

  it('ignores a ballot whose shape this build never writes', async () => {
    const dir = await tempDir()
    const files = new SwarmFiles({ dir, days: 30, now: () => Date.now(), warn: () => {} })
    const { store, swarm } = surveySwarm(['a', 'b'])
    cast(store, swarm, { a: ['b'], b: ['a'] })
    const record = recordOf(swarm, 1)
    const broken = {
      ...record,
      swarm: { ...record.swarm, ballots: [{ ...record.swarm.ballots?.[0], ranking: 'b' }] },
    }
    const { writeFile } = await import('node:fs/promises')
    await writeFile(join(dir, 'coordinator.json'), JSON.stringify(broken), 'utf8')
    expect(await files.load('coordinator')).toBeUndefined()
    expect(await readdir(dir)).toContain('coordinator.json.corrupt')
  })

  it('restores a survey swarm through the runtime after a restart', async () => {
    const stateDir = await tempDir()
    const first = plainHarness({}, stateDir)
    await first.run('survey Compare the caches')
    await first.addMember({ name: 'a', brief: 'Own a', concept: 'lens a' })
    await first.addMember({ name: 'b', brief: 'Own b', concept: 'lens b' })
    await first.vote(first.agentOf('a'), { ranking: ['b'] })
    const restarted = first.reload()
    const status = await restarted.status()
    expect(status).toContain('(survey)')
    expect(status).toContain('Ballots: 1 of 2 live members have voted; missing @b.')
    const swarm = restarted.runtime.store.forCoordinator(restarted.lead.id)
    expect(swarm?.mode).toBe('survey')
    expect(swarm?.members.get('a')?.concept).toBe('lens a')
    expect(swarm?.ballots.get('a')?.ranking).toEqual(['b'])
  })
})
