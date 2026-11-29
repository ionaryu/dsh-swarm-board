/**
 * Projection tests: the panel's wire body is built from the store plus one
 * catalog read, with every bound the route promises applied here.
 */
import { describe, expect, it } from 'vitest'
import type { Context } from '@deepseek-ai/cordis'
import type { MemberActivity, StatusReport } from '../src/prompt.ts'
import type { SwarmRuntime } from '../src/runtime.ts'
import { resolveConfig } from '../src/config.ts'
import {
  buildSwarmView,
  createActivityReader,
  createRecoverer,
  parseSnapshotQuery,
  readSnapshot,
  type SnapshotDeps,
} from '../src/snapshot.ts'
import { SwarmStore } from '../src/store.ts'
import type { Swarm } from '../src/types.ts'

const NOW = 1_700_000_000_000

/** One catalog row, in the shape the subagent service returns. */
type CatalogRow =
  | { readonly kind: 'child'; readonly id: string; readonly depth: number; readonly activity: 'running' | 'inactive'; readonly label?: string; readonly name?: string }
  | { readonly kind: 'diagnostic'; readonly id: string; readonly reason: 'corrupt' | 'unsupported' | 'unavailable'; readonly path?: string }

/** A store plus the runtime services the projection reads. */
function build(options: {
  readonly boardLimit?: number
  readonly rows?: readonly CatalogRow[]
  readonly onList?: () => void
} = {}): { runtime: SwarmRuntime; store: SwarmStore } {
  const store = new SwarmStore({ boardLimit: options.boardLimit ?? 50, now: () => NOW })
  const ctx = {
    logger: { warn: () => {} },
    subagents: {
      rootOf: () => ({ id: 'coordinator' }),
      listDescendants: async () => {
        options.onList?.()
        return options.rows ?? []
      },
    },
  }
  const runtime: SwarmRuntime = {
    ctx: ctx as unknown as Context,
    store,
    // The store may trim harder than the configuration allows, so the runtime
    // config keeps its documented floor.
    config: resolveConfig({ boardLimit: Math.max(20, options.boardLimit ?? 50) }),
  }
  return { runtime, store }
}

/** The activity report a test wants the projection to see. */
function report(
  activity: Readonly<Record<string, MemberActivity>>,
  unreadable?: StatusReport['unreadable'],
): StatusReport {
  return { activity: new Map(Object.entries(activity)), unreadable, maxChars: 4000 }
}

/** A swarm with one coordinator and the members a test adds. */
function swarmOf(store: SwarmStore, title = 'Audit trail', coordinatorId = 'coordinator'): Swarm {
  return store.create({ title, task: 'Add an audit trail to the tool runner', coordinatorId, provider: 'spawn' })
}

/** Deps that answer from a fixed report and never recover. */
function depsOf(activity: StatusReport, recover?: SnapshotDeps['recover']): SnapshotDeps {
  return {
    readActivity: async () => activity,
    recover: recover ?? (async () => undefined),
  }
}

describe('buildSwarmView', () => {
  it('shapes members, the coordinator and the counts the header prints', () => {
    const { store } = build()
    const swarm = swarmOf(store)
    const brief = 'Own packages/parser, do not touch packages/api, done means three green tests.'
    store.addMember(swarm, { name: 'parser', role: 'worker', sessionId: 'child-1', brief, createdAt: NOW, state: 'running' })
    const activity = report({ coordinator: 'running', 'child-1': 'running' })
    const view = buildSwarmView(swarm, activity, { posts: 50, textChars: 800, briefChars: 40, boardLimit: 50 })
    expect(view.title).toBe('Audit trail')
    expect(view.task).toBe('Add an audit trail to the tool runner')
    expect(view.provider).toBe('spawn')
    expect(view.status).toBe('active')
    expect(view.recovered).toBe(false)
    expect(view.coordinator).toEqual({ sessionId: 'coordinator', name: 'lead', activity: 'running' })
    expect(view.members).toHaveLength(1)
    const member = view.members[0]!
    expect(member).toMatchObject({
      name: 'parser',
      role: 'worker',
      state: 'running',
      activity: 'running',
      sessionId: 'child-1',
      briefTruncated: true,
      createdAt: NOW,
    })
    expect(member.brief.length).toBe(40)
    expect(member.brief.endsWith('…')).toBe(true)
    expect(view.running).toEqual(['parser'])
    expect(view.counts.members).toEqual({ total: 1, running: 1, waiting: 0, killed: 0, unknown: 0 })
    expect(view.counts.posts).toBe(0)
    expect(view.unreadable).toEqual([])
  })

  it('keeps a killed member in the list and out of the running line', () => {
    const { store } = build()
    const swarm = swarmOf(store)
    store.addMember(swarm, { name: 'parser', role: 'worker', sessionId: 'child-1', brief: 'b', createdAt: NOW, state: 'running' })
    store.addMember(swarm, { name: 'api-tests', role: 'verifier', sessionId: 'child-2', brief: 'b', createdAt: NOW, state: 'running' })
    store.killMember(swarm, 'api-tests')
    const view = buildSwarmView(swarm, report({ 'child-1': 'running' }), { posts: 50, textChars: 800, briefChars: 320, boardLimit: 50 })
    expect(view.members.map(member => [member.name, member.state])).toEqual([['parser', 'running'], ['api-tests', 'killed']])
    expect(view.running).toEqual(['parser'])
    expect(view.counts.members).toEqual({ total: 2, running: 1, waiting: 0, killed: 1, unknown: 0 })
  })

  it('maps an inactive session to waiting and an unreadable one to the recorded state', () => {
    const { store } = build()
    const swarm = swarmOf(store)
    store.addMember(swarm, { name: 'parser', role: 'worker', sessionId: 'child-1', brief: 'b', createdAt: NOW, state: 'running' })
    store.addMember(swarm, { name: 'docs', role: 'monitor', sessionId: 'child-2', brief: 'b', createdAt: NOW, state: 'waiting' })
    // child-3 is not in the report at all, which is how a failed catalog read looks.
    store.addMember(swarm, { name: 'ghost', role: 'worker', sessionId: 'child-3', brief: 'b', createdAt: NOW, state: 'running' })
    const view = buildSwarmView(swarm, report({ 'child-1': 'inactive' }), { posts: 50, textChars: 800, briefChars: 320, boardLimit: 50 })
    expect(view.members.map(member => [member.name, member.state, member.activity])).toEqual([
      ['parser', 'waiting', 'inactive'],
      ['docs', 'waiting', 'unknown'],
      ['ghost', 'running', 'unknown'],
    ])
    // The raw answer is what the panel marks; the printed state is the recorded one.
    expect(view.counts.members.unknown).toBe(2)
  })

  it('projects the newest post window in order, clipping text and flagging the cut', () => {
    const { store } = build()
    const swarm = swarmOf(store)
    for (const index of [1, 2, 3, 4, 5]) {
      store.append(swarm, { from: 'lead', to: ['parser'], text: `post ${String(index)} ${'x'.repeat(30)}`, time: NOW + index })
    }
    const view = buildSwarmView(swarm, report({}), { posts: 2, textChars: 20, briefChars: 320, boardLimit: 50 })
    expect(view.posts.map(post => post.seq)).toEqual([4, 5])
    expect(view.posts[0]?.truncated).toBe(true)
    expect(view.posts[0]?.text.length).toBe(20)
    expect(view.posts[0]?.to).toEqual(['parser'])
    expect(view.counts.posts).toBe(2)
    expect(view.board).toEqual({ written: 5, heldFirst: 1, heldLast: 5, dropped: 0, limit: 50 })
  })

  it('keeps a short post unclipped and reports the board limit', () => {
    const { store } = build({ boardLimit: 2 })
    const swarm = swarmOf(store)
    for (const index of [1, 2, 3]) {
      store.append(swarm, { from: 'lead', to: [], text: `p${String(index)}`, time: NOW + index })
    }
    const view = buildSwarmView(swarm, report({}), { posts: 50, textChars: 800, briefChars: 320, boardLimit: 2 })
    // The store dropped #1, and the retained window is what the view sees.
    expect(view.posts.map(post => post.seq)).toEqual([2, 3])
    expect(view.posts.every(post => !post.truncated)).toBe(true)
    expect(view.board).toEqual({ written: 3, heldFirst: 2, heldLast: 3, dropped: 1, limit: 2 })
    expect(view.counts.dropped).toBe(1)
  })

  it('counts failed deliveries and keeps their code and reason', () => {
    const { store } = build()
    const swarm = swarmOf(store)
    const post = store.append(swarm, { from: 'lead', to: ['parser', 'docs'], text: 'go', time: NOW })
    store.setDelivery(swarm, post, [
      { name: 'parser', sessionId: 'child-1', outcome: 'delivered' },
      { name: 'docs', outcome: 'failed', code: 'NOT_CONTINUABLE', reason: 'session does not accept follow-up input' },
    ])
    const view = buildSwarmView(swarm, report({}), { posts: 50, textChars: 800, briefChars: 320, boardLimit: 50 })
    expect(view.counts.failedDeliveries).toBe(1)
    expect(view.posts[0]?.delivery).toEqual([
      { name: 'parser', sessionId: 'child-1', outcome: 'delivered' },
      { name: 'docs', outcome: 'failed', code: 'NOT_CONTINUABLE', reason: 'session does not accept follow-up input' },
    ])
  })

  it('carries a notice flag and the unreadable branches it was given', () => {
    const { store } = build()
    const swarm = swarmOf(store)
    store.append(swarm, { from: 'swarm', to: [], text: 'stopped by the user', time: NOW, notice: true })
    const view = buildSwarmView(
      swarm,
      report({}, [{ sessionId: 'child-9', reason: 'corrupt', path: 'parser/sub' }]),
      { posts: 50, textChars: 800, briefChars: 320, boardLimit: 50 },
    )
    expect(view.posts[0]?.notice).toBe(true)
    expect(view.unreadable).toEqual([{ sessionId: 'child-9', reason: 'corrupt', path: 'parser/sub' }])
  })

  it('flags the recovery placeholders so the panel can show its own copy', () => {
    const { store } = build()
    const swarm = store.create({
      title: '(recovered swarm)',
      task: '(task text unavailable after reload)',
      coordinatorId: 'coordinator',
      provider: 'spawn',
      recovered: true,
    })
    store.addMember(swarm, {
      name: 'parser',
      role: 'worker',
      sessionId: 'child-1',
      brief: '(brief unavailable after reload; ask the coordinator to restate the work)',
      createdAt: NOW,
      state: 'waiting',
    })
    const view = buildSwarmView(swarm, report({}), { posts: 50, textChars: 800, briefChars: 320, boardLimit: 50 })
    expect(view.recovered).toBe(true)
    expect(view.recoveredTitle).toBe(true)
    expect(view.recoveredTask).toBe(true)
    expect(view.members[0]?.briefRecovered).toBe(true)
    // A live swarm keeps its real title, task and briefs unflagged.
    const live = swarmOf(store)
    store.addMember(live, { name: 'docs', role: 'worker', sessionId: 'child-2', brief: 'Own the docs', createdAt: NOW, state: 'running' })
    const liveView = buildSwarmView(live, report({}), { posts: 50, textChars: 800, briefChars: 320, boardLimit: 50 })
    expect(liveView.recoveredTitle).toBe(false)
    expect(liveView.recoveredTask).toBe(false)
    expect(liveView.members[0]?.briefRecovered).toBe(false)
  })
})

describe('readSnapshot', () => {
  it('answers the coordinator session with its swarm', async () => {
    const { runtime, store } = build()
    swarmOf(store)
    const body = await readSnapshot(runtime, {
      sessionId: 'coordinator',
      view: 'conversation',
      posts: 50,
      textChars: 800,
      briefChars: 320,
    }, depsOf(report({ coordinator: 'running' })))
    expect(body.v).toBe(1)
    expect(body.scope).toBe('conversation')
    expect(body.viewer).toEqual({ sessionId: 'coordinator', role: 'coordinator' })
    expect(body.swarm?.title).toBe('Audit trail')
    expect(body.others).toEqual([])
    expect(body.generatedAt).toBe(NOW)
  })

  it('resolves a member session to its swarm and names the member', async () => {
    const { runtime, store } = build()
    const swarm = swarmOf(store)
    store.addMember(swarm, { name: 'parser', role: 'worker', sessionId: 'child-1', brief: 'b', createdAt: NOW, state: 'waiting' })
    const body = await readSnapshot(runtime, {
      sessionId: 'child-1',
      view: 'conversation',
      posts: 50,
      textChars: 800,
      briefChars: 320,
    }, depsOf(report({})))
    expect(body.viewer).toEqual({ sessionId: 'child-1', role: 'member', member: 'parser' })
    expect(body.swarm?.members).toHaveLength(1)
  })

  it('answers a conversation with no swarm as a null swarm plus the other conversations', async () => {
    const { runtime, store } = build()
    swarmOf(store, 'Other work')
    const body = await readSnapshot(runtime, {
      sessionId: 'stranger',
      view: 'conversation',
      posts: 50,
      textChars: 800,
      briefChars: 320,
    }, depsOf(report({})))
    expect(body.viewer).toEqual({ sessionId: 'stranger', role: 'outside' })
    expect(body.swarm).toBeNull()
    expect(body.others).toHaveLength(1)
    expect(body.others[0]).toMatchObject({ title: 'Other work', coordinatorSessionId: 'coordinator', status: 'active', members: 0, running: 0 })
  })

  it('lists every swarm and no swarm body for the cross-conversation view', async () => {
    const { runtime, store } = build()
    swarmOf(store, 'First')
    const second = swarmOf(store, 'Second', 'other-coordinator')
    store.append(second, { from: 'lead', to: [], text: 'later', time: NOW + 10 })
    const body = await readSnapshot(runtime, { view: 'all', posts: 50, textChars: 800, briefChars: 320 }, depsOf(report({})))
    expect(body.scope).toBe('all')
    expect(body.viewer).toEqual({ role: 'outside' })
    expect(body.swarm).toBeNull()
    // Most recently active first.
    expect(body.others.map(other => other.title)).toEqual(['Second', 'First'])
    expect(body.others[0]?.updatedAt).toBe(NOW + 10)
  })

  it('recovers a swarm whose record was lost', async () => {
    const { runtime, store } = build()
    const calls: string[] = []
    const body = await readSnapshot(runtime, {
      sessionId: 'coordinator',
      view: 'conversation',
      posts: 50,
      textChars: 800,
      briefChars: 320,
    }, depsOf(report({}), async (rootId) => {
      calls.push(rootId)
      // The record is gone, so the recoverer rebuilds it before answering.
      return swarmOf(store, 'Recovered')
    }))
    expect(calls).toEqual(['coordinator'])
    expect(body.swarm?.title).toBe('Recovered')
    expect(body.others).toEqual([])
  })
})

describe('parseSnapshotQuery', () => {
  const parse = (search: string) => parseSnapshotQuery(new URL(`http://host/__dsh-swarm-board/snapshot${search}`))

  it('applies the documented defaults', () => {
    expect(parse('?sessionId=abc')).toEqual({
      sessionId: 'abc',
      view: 'conversation',
      posts: 50,
      textChars: 800,
      briefChars: 320,
    })
    expect(parse('')).toEqual({ view: 'all', posts: 50, textChars: 800, briefChars: 320 })
  })

  it('accepts explicit bounds and view=all', () => {
    expect(parse('?sessionId=abc&posts=0&text=80&brief=40')).toMatchObject({ posts: 0, textChars: 80, briefChars: 40 })
    expect(parse('?view=all')).toEqual({ view: 'all', posts: 50, textChars: 800, briefChars: 320 })
  })

  it('rejects every malformed parameter by name', () => {
    expect(parse('?sessionId=a%20b')).toEqual({ error: 'sessionId must be 1-200 characters without whitespace' })
    expect(parse('?posts=abc')).toEqual({ error: 'posts must be an integer' })
    expect(parse('?posts=201')).toEqual({ error: 'posts must be 0-200' })
    expect(parse('?text=79')).toEqual({ error: 'text must be 80-4000' })
    expect(parse('?brief=2001')).toEqual({ error: 'brief must be 40-2000' })
    expect(parse('?view=recent')).toEqual({ error: 'view must be "all" when present' })
    expect(parse('?view=all&sessionId=abc')).toEqual({ error: 'view=all cannot be combined with sessionId' })
  })
})

describe('catalog readers', () => {
  it('reuses one activity read across calls and reads again after the TTL', async () => {
    let reads = 0
    const { runtime, store } = build({ onList: () => { reads += 1 } })
    const swarm = swarmOf(store)
    const reader = createActivityReader(runtime, 1_000)
    const first = await reader(swarm)
    const second = await reader(swarm)
    expect(reads).toBe(1)
    expect(second).toBe(first)
    expect(first.activity.get('coordinator')).toBeUndefined()
  })

  it('remembers a failed recovery so a poll loop does not re-read every tick', async () => {
    let reads = 0
    const { runtime } = build({ onList: () => { reads += 1 } })
    const recover = createRecoverer(runtime, 1_000)
    expect(await recover('coordinator')).toBeUndefined()
    expect(await recover('coordinator')).toBeUndefined()
    expect(reads).toBe(1)
  })

  it('builds a recovered swarm from labelled catalog children', async () => {
    const { runtime } = build({
      rows: [
        { kind: 'child', id: 'child-1', depth: 1, activity: 'running', label: 'worker', name: 'parser' },
        { kind: 'child', id: 'child-2', depth: 1, activity: 'inactive', label: 'verifier', name: 'tests' },
        { kind: 'child', id: 'child-3', depth: 1, activity: 'running', label: 'subagent' },
      ],
    })
    const recovered = await createRecoverer(runtime, 1_000)('coordinator')
    expect(recovered?.recovered).toBe(true)
    expect([...recovered?.members.values() ?? []].map(member => [member.name, member.state])).toEqual([
      ['parser', 'running'],
      ['tests', 'waiting'],
    ])
    expect(runtime.store.forCoordinator('coordinator')).toBe(recovered)
  })
})
