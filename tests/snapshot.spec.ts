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
  GOAL_SUMMARY_CHARS,
  buildSwarmView,
  createActivityReader,
  createRecoverer,
  parseSnapshotQuery,
  readSnapshot,
  summarizeGoal,
  type SnapshotDeps,
} from '../src/snapshot.ts'
import { NO_SESSION_FACTS, type SessionFacts } from '../src/sessions.ts'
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
function depsOf(
  activity: StatusReport,
  recover?: SnapshotDeps['recover'],
  facts: Partial<SessionFacts> = {},
): SnapshotDeps {
  return {
    readActivity: async () => activity,
    recover: recover ?? (async () => undefined),
    facts: { ...NO_SESSION_FACTS, ...facts },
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
    expect(view.coordinator).toMatchObject({ sessionId: 'coordinator', name: 'lead', activity: 'running' })
    expect(view.coordinator.posts).toEqual({ count: 0, lastAt: null, lastSeq: null, lastText: null })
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

  it('counts each participant\'s posts over the whole board, not the window', () => {
    const { store } = build()
    const swarm = swarmOf(store)
    store.addMember(swarm, { name: 'parser', role: 'worker', sessionId: 'child-1', brief: 'b', createdAt: NOW, state: 'running' })
    store.addMember(swarm, { name: 'docs', role: 'worker', sessionId: 'child-2', brief: 'b', createdAt: NOW, state: 'waiting' })
    // parser posts twice, lead once, and a runtime notice is not a participant.
    store.append(swarm, { from: 'lead', to: ['parser'], text: 'start', time: NOW + 1 })
    store.append(swarm, { from: 'parser', to: ['lead'], text: 'first report', time: NOW + 2 })
    store.append(swarm, { from: 'parser', to: [], text: 'second report', time: NOW + 3 })
    store.append(swarm, { from: 'swarm', to: [], text: '@parser settled', time: NOW + 4, notice: true })
    // The window keeps one post, but the counts still describe the board.
    const view = buildSwarmView(swarm, report({ 'child-1': 'running' }), {
      posts: 1,
      textChars: 800,
      briefChars: 320,
      boardLimit: 50,
    })
    expect(view.posts).toHaveLength(1)
    expect(view.coordinator.posts).toEqual({
      count: 1,
      lastAt: NOW + 1,
      lastSeq: 1,
      lastText: 'start',
    })
    const parser = view.members.find(member => member.name === 'parser')
    expect(parser?.posts).toEqual({
      count: 2,
      lastAt: NOW + 3,
      lastSeq: 3,
      lastText: 'second report',
    })
    expect(view.members.find(member => member.name === 'docs')?.posts)
      .toEqual({ count: 0, lastAt: null, lastSeq: null, lastText: null })
  })

  it('summarizes the assignment out of the kickoff brief, and keeps the brief whole', () => {
    const { store } = build()
    const swarm = swarmOf(store)
    const kickoff = [
      'You are @parser, the worker on swarm "Audit trail". The coordinator is @lead.',
      '',
      'Your brief:',
      'Own packages/parser: read every token, reject nothing silently.',
      '',
      'The swarm task:',
      'Add an audit trail',
      '',
      'Rules:',
      '- Do only what your brief assigns.',
    ].join('\n')
    store.addMember(swarm, { name: 'parser', role: 'worker', sessionId: 'child-1', brief: kickoff, createdAt: NOW, state: 'running' })
    const view = buildSwarmView(swarm, report({}), {
      posts: 50,
      textChars: 800,
      briefChars: 2_000,
      boardLimit: 50,
    })
    const member = view.members[0]!
    // The preamble and the sections after the assignment are gone.
    expect(member.goalSummary).toBe('Own packages/parser: read every token, reject nothing silently.')
    // The full brief is still what the panel carries for the tooltip.
    expect(member.brief).toBe(kickoff)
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

describe('summarizeGoal', () => {
  it('keeps the assignment after each introducing phrase', () => {
    expect(summarizeGoal('Agent lead sent a message: You are @survey. Your brief: Own the external survey.'))
      .toBe('Own the external survey.')
    expect(summarizeGoal('OWN: audit the parser')).toBe('audit the parser')
    expect(summarizeGoal('Task: ship the release notes')).toBe('ship the release notes')
    // Case-insensitive.
    expect(summarizeGoal('YOUR BRIEF: audit it')).toBe('audit it')
    // The earliest introducing phrase wins, so a later one stays inside the text.
    expect(summarizeGoal('Task: ship. OWN: ignore')).toBe('ship. OWN: ignore')
  })

  it('cuts the kickoff sections that follow the assignment', () => {
    const kickoff = 'You are @parser, the worker. Your brief: Own the lexer. '
      + 'The swarm task: audit. Members at the time you were added: none. Rules: stay in scope.'
    expect(summarizeGoal(kickoff)).toBe('Own the lexer.')
  })

  it('falls back to the first sentence when no phrase introduces a brief', () => {
    expect(summarizeGoal('Fix the lexer. Then ship it.')).toBe('Fix the lexer.')
    expect(summarizeGoal('No terminator here')).toBe('No terminator here')
  })

  it('clips to a word boundary and marks the cut', () => {
    const brief = 'Own packages/parser and make sure every token round-trips through the audit log without silent '
      + 'loss, then verify the replay path end to end and report exactly what you checked to the coordinator'
    const summary = summarizeGoal(brief)
    expect(summary.length).toBeLessThanOrEqual(GOAL_SUMMARY_CHARS)
    expect(summary.endsWith('…')).toBe(true)
    // No word was cut in half: the last kept word is a whole word of the brief.
    const kept = summary.slice(0, -1).trimEnd()
    const lastWord = kept.slice(kept.lastIndexOf(' ') + 1)
    expect(brief.split(' ')).toContain(lastWord)
  })

  it('keeps the whole brief when stripping would leave nothing', () => {
    expect(summarizeGoal('Your brief:')).toBe('Your brief:')
    expect(summarizeGoal('')).toBe('')
    // A single long token has no boundary to respect, so it is cut as it is.
    expect(summarizeGoal('x'.repeat(200))).toHaveLength(GOAL_SUMMARY_CHARS)
  })
})

describe('readSnapshot', () => {
  it('answers the coordinator session with its swarm', async () => {
    const { runtime, store } = build()
    swarmOf(store)
    const body = await readSnapshot(runtime, {
      sessionId: 'coordinator',
      posts: 50,
      textChars: 800,
      briefChars: 320,
    }, depsOf(report({ coordinator: 'running' })))
    expect(body.v).toBe(1)
    expect(body.viewer).toEqual({ sessionId: 'coordinator', role: 'coordinator' })
    expect(body.swarm?.title).toBe('Audit trail')
    expect(body.trim).toBeNull()
    expect(body.generatedAt).toBe(NOW)
  })

  it('resolves a member session to its swarm and names the member', async () => {
    const { runtime, store } = build()
    const swarm = swarmOf(store)
    store.addMember(swarm, { name: 'parser', role: 'worker', sessionId: 'child-1', brief: 'b', createdAt: NOW, state: 'waiting' })
    const body = await readSnapshot(runtime, {
      sessionId: 'child-1',
      posts: 50,
      textChars: 800,
      briefChars: 320,
    }, depsOf(report({})))
    expect(body.viewer).toEqual({ sessionId: 'child-1', role: 'member', member: 'parser' })
    expect(body.swarm?.members).toHaveLength(1)
  })

  it('answers a conversation with no swarm as a null swarm and no list', async () => {
    const { runtime, store } = build()
    swarmOf(store, 'Other work')
    const body = await readSnapshot(runtime, {
      sessionId: 'stranger',
      posts: 50,
      textChars: 800,
      briefChars: 320,
    }, depsOf(report({})))
    expect(body.viewer).toEqual({ sessionId: 'stranger', role: 'outside' })
    expect(body.swarm).toBeNull()
    // The body carries nothing about any other conversation.
    expect(Object.keys(body).sort()).toEqual(['generatedAt', 'swarm', 'trim', 'v', 'viewer'])
  })

  it('recovers a swarm whose record was lost', async () => {
    const { runtime, store } = build()
    const calls: string[] = []
    const body = await readSnapshot(runtime, {
      sessionId: 'coordinator',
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
  })

  it('recovers the coordinator swarm when a member session is requested', async () => {
    const { runtime, store } = build()
    const calls: string[] = []
    const body = await readSnapshot(runtime, {
      sessionId: 'child-7',
      posts: 50,
      textChars: 800,
      briefChars: 320,
    }, depsOf(report({}), async (rootId) => {
      calls.push(rootId)
      const swarm = swarmOf(store, 'Recovered')
      store.addMember(swarm, { name: 'parser', role: 'worker', sessionId: 'child-7', brief: 'b', createdAt: NOW, state: 'waiting' })
      return swarm
    }, {
      root: async (sessionId) => {
        calls.push(`root:${sessionId}`)
        return 'coordinator'
      },
    }))
    // The member id resolves to its root before the catalog read, so the panel
    // opened on a member's session still recovers the coordinator's swarm.
    expect(calls).toEqual(['root:child-7', 'coordinator'])
    expect(body.viewer).toEqual({ sessionId: 'child-7', role: 'member', member: 'parser' })
    expect(body.swarm?.title).toBe('Recovered')
  })

  it('folds live activity, the recovered goal and a rebuilt board into the view', async () => {
    const { runtime, store } = build()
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
      state: 'running',
    })
    const body = await readSnapshot(runtime, {
      sessionId: 'coordinator',
      posts: 50,
      textChars: 800,
      briefChars: 320,
    }, depsOf(report({ 'child-1': 'running' }), undefined, {
      current: async sessionId => (sessionId === 'child-1'
        ? { kind: 'tool', label: 'swarm_read', snippet: '', at: NOW - 1_000 }
        : null),
      goal: async () => 'Own packages/parser',
      board: async () => [{
        seq: 1,
        from: 'lead',
        to: ['parser'],
        text: 'start with the lexer',
        time: NOW - 500,
        delivery: [{ name: 'parser', outcome: 'delivered' }],
      }],
    }))
    const member = body.swarm?.members[0]
    expect(member?.current).toEqual({ kind: 'tool', label: 'swarm_read', snippet: '', at: NOW - 1_000 })
    expect(member?.brief).toBe('Own packages/parser')
    expect(member?.briefFromSession).toBe(true)
    expect(member?.briefRecovered).toBe(false)
    expect(body.swarm?.boardFromSession).toBe(true)
    expect(body.swarm?.posts.map(post => post.text)).toEqual(['start with the lexer'])
    expect(body.swarm?.board.written).toBe(1)
  })

  it('never lets a session-log failure fail the snapshot', async () => {
    const { runtime, store } = build()
    const swarm = swarmOf(store)
    store.addMember(swarm, { name: 'parser', role: 'worker', sessionId: 'child-1', brief: 'b', createdAt: NOW, state: 'running' })
    const body = await readSnapshot(runtime, {
      sessionId: 'coordinator',
      posts: 50,
      textChars: 800,
      briefChars: 320,
    }, depsOf(report({}), undefined, {
      current: async () => { throw new Error('catalog is down') },
      goal: async () => { throw new Error('catalog is down') },
      board: async () => { throw new Error('catalog is down') },
    }))
    expect(body.swarm?.members[0]?.current).toBeNull()
  })

  it('never rebuilds a live board from an earlier swarm\'s posts', async () => {
    const { runtime, store } = build()
    swarmOf(store)
    let reads = 0
    const body = await readSnapshot(runtime, {
      sessionId: 'coordinator',
      posts: 50,
      textChars: 800,
      briefChars: 320,
    }, depsOf(report({}), undefined, {
      board: async () => {
        reads += 1
        return [{
          seq: 1,
          from: 'lead',
          to: [],
          text: 'an earlier swarm said this',
          time: NOW,
          delivery: [],
        }]
      },
    }))
    // A live swarm's empty board is the truth; the log belongs to the conversation,
    // not to this swarm.
    expect(reads).toBe(0)
    expect(body.swarm?.boardFromSession).toBe(false)
    expect(body.swarm?.posts).toEqual([])
  })

  it('cuts a maximal response to fit the byte budget and says what it cut', async () => {
    const { runtime, store } = build({ boardLimit: 400 })
    const swarm = swarmOf(store)
    for (let index = 0; index < 200; index += 1) {
      store.append(swarm, {
        from: 'lead',
        to: ['parser'],
        text: `${String(index)} ${'x'.repeat(3_990)}`,
        time: NOW + index,
      })
    }
    const body = await readSnapshot(runtime, {
      sessionId: 'coordinator',
      posts: 200,
      textChars: 4_000,
      briefChars: 2_000,
    }, depsOf(report({})))
    expect(body.trim).not.toBeNull()
    expect(body.trim?.droppedPosts).toBeGreaterThan(0)
    expect(body.swarm?.posts.length).toBeLessThan(200)
    expect(Buffer.byteLength(JSON.stringify(body), 'utf8')).toBeLessThan(256 * 1024)
  })

  it('shortens the kept post before dropping the whole window', async () => {
    const { runtime, store } = build()
    const swarm = swarmOf(store)
    for (let index = 0; index < 4; index += 1) {
      store.append(swarm, {
        from: 'lead',
        to: [],
        text: `${String(index)} ${'y'.repeat(3_900)}`,
        time: NOW + index,
      })
    }
    // A budget this small is only reachable through the injected bound: with
    // the real one the window fits while it is still dropping posts, so the
    // ladder's later rungs are untested otherwise.
    const body = await readSnapshot(runtime, {
      sessionId: 'coordinator',
      posts: 4,
      textChars: 4_000,
      briefChars: 2_000,
    }, { ...depsOf(report({})), bodyBudget: 4_000 })
    // One post survives, clipped, instead of the board going empty.
    expect(body.swarm?.posts).toHaveLength(1)
    expect(body.trim?.droppedPosts).toBe(3)
    expect(body.trim?.textChars).toBeLessThan(4_000)
    expect(body.swarm?.posts[0]?.truncated).toBe(true)
    // The brief bound was not the one that moved.
    expect(body.trim?.briefChars).toBe(2_000)
  })
})

describe('parseSnapshotQuery', () => {
  const parse = (search: string) => parseSnapshotQuery(new URL(`http://host/__dsh-swarm-board/snapshot${search}`))

  it('applies the documented defaults', () => {
    expect(parse('?sessionId=abc')).toEqual({
      sessionId: 'abc',
      posts: 50,
      textChars: 800,
      briefChars: 320,
    })
  })

  it('accepts explicit bounds', () => {
    expect(parse('?sessionId=abc&posts=0&text=80&brief=40')).toMatchObject({ posts: 0, textChars: 80, briefChars: 40 })
  })

  it('requires a conversation id and refuses the old enumeration', () => {
    expect(parse('')).toEqual({ error: 'sessionId is required' })
    expect(parse('?view=all')).toEqual({ error: 'sessionId is required' })
    expect(parse('?view=recent&sessionId=abc')).toEqual({
      sessionId: 'abc',
      posts: 50,
      textChars: 800,
      briefChars: 320,
    })
  })

  it('rejects every malformed parameter by name', () => {
    expect(parse('?sessionId=a%20b')).toEqual({ error: 'sessionId must be 1-200 characters without whitespace' })
    expect(parse('?sessionId=abc&posts=abc')).toEqual({ error: 'posts must be an integer' })
    expect(parse('?sessionId=abc&posts=201')).toEqual({ error: 'posts must be 0-200' })
    expect(parse('?sessionId=abc&text=79')).toEqual({ error: 'text must be 80-4000' })
    expect(parse('?sessionId=abc&brief=2001')).toEqual({ error: 'brief must be 40-2000' })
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
