/**
 * The vendored graph's model, adapted to this plugin's snapshot: the node
 * mapping, the fold rule, the connector weights and the layered layout.
 */
import { describe, expect, it } from 'vitest'
import { memberView, postView, swarmView } from './fixtures.ts'
import {
  FOLD_IDLE_MIN,
  buildSwarmModel,
  foldGroupId,
  newestPostSeq,
  tasksEdges,
} from '../src/client/graph/tasks-model.ts'
import { GRAPH_GAP_Y, GRAPH_NODE_W, layoutTasksGraph } from '../src/client/graph/tasks-graph-layout.ts'

/** One member with a post count and a state. */
function member(name: string, count = 0, state: 'running' | 'waiting' = 'waiting') {
  return memberView({
    name,
    state,
    posts: count === 0
      ? { count: 0, lastAt: null, lastSeq: null, lastText: null }
      : { count, lastAt: 10, lastSeq: 10, lastText: `${name} posted` },
  })
}

/** Build the model for one payload. */
function modelOf(members: ReturnType<typeof member>[], expanded = false, swarm = swarmView({ members })) {
  return buildSwarmModel({
    swarm,
    expanded,
    title: 'Audit trail',
    task: 'Add an audit trail',
    hubStatus: { verb: 'Idle', detail: 'kickoff' },
    statusOf: entry => ({ verb: entry.state === 'running' ? 'Running' : 'Waiting', detail: entry.goalSummary }),
    roleLabel: role => role === 'worker' ? 'Worker' : role,
  })
}

describe('buildSwarmModel', () => {
  it('maps the hub, then one agent node per member', () => {
    const model = modelOf([member('parser', 2, 'running'), member('docs', 1)])
    expect(model.map(node => node.id)).toEqual(['lead', 'parser', 'docs'])
    const [hub, parser, docs] = model
    expect(hub).toMatchObject({ kind: 'agent', depth: 0, label: 'Audit trail', body: 'Add an audit trail' })
    expect(hub?.kind === 'agent' ? hub.statusVerb : '').toBe('Idle')
    expect(parser).toMatchObject({ kind: 'agent', depth: 1, label: '@parser', parentId: 'lead', state: 'running' })
    expect(docs).toMatchObject({ parentId: 'lead', state: 'idle' })
  })

  it('carries the role chip, the goal and the status row of each member', () => {
    const model = modelOf([member('parser', 2, 'running')])
    const parser = model[1]!
    expect(parser.kind).toBe('agent')
    if (parser.kind !== 'agent') throw new Error('agent expected')
    expect(parser.chip).toBe('Worker')
    expect(parser.body).toBe('Own packages/parser')
    expect(parser.statusVerb).toBe('Running')
    expect(parser.statusDetail).toBe('Own packages/parser')
    expect(parser.posts).toBe(2)
  })

  it('falls back to the brief when a member has no goal summary', () => {
    const model = modelOf([memberView({ name: 'parser', goalSummary: '', brief: 'Own the lexer' })])
    const parser = model[1]!
    expect(parser.kind === 'agent' ? parser.body : '').toBe('Own the lexer')
  })

  it('draws no node for a removed member', () => {
    const model = modelOf([member('parser', 1), memberView({ name: 'gone', state: 'killed' })])
    expect(model.map(node => node.id)).toEqual(['lead', 'parser'])
  })

  it('folds three or more waiting members into one aggregate', () => {
    const model = modelOf(['one', 'two', 'three'].map(name => member(name)))
    expect(model).toHaveLength(2)
    const fold = model[1]!
    expect(fold.kind).toBe('fold')
    if (fold.kind !== 'fold') throw new Error('fold expected')
    expect(fold.id).toBe(foldGroupId('idle', 'lead'))
    expect(fold.count).toBe(3)
    expect(fold.memberIds).toEqual(['one', 'two', 'three'])
    expect(fold.previews).toEqual(['@one', '@two'])
  })

  it('carries the role counts behind the fold card\'s second line', () => {
    // Four workers and one verifier: the dominant role leads, and the count is
    // the whole group.
    const members = [
      member('w1'), member('w2'), member('w3'), member('w4'),
      memberView({ name: 'v1', role: 'verifier', state: 'waiting' }),
    ]
    const model = modelOf(members)
    const fold = model[1]!
    expect(fold.kind).toBe('fold')
    if (fold.kind !== 'fold') throw new Error('fold expected')
    expect(fold.count).toBe(5)
    expect(fold.roles).toEqual([
      { role: 'worker', count: 4 },
      { role: 'verifier', count: 1 },
    ])
  })

  it('keeps the fold threshold and expands back to individual nodes', () => {
    expect(FOLD_IDLE_MIN).toBe(3)
    const two = modelOf(['one', 'two'].map(name => member(name)))
    expect(two.map(node => node.kind)).toEqual(['agent', 'agent', 'agent'])
    const expanded = modelOf(['one', 'two', 'three'].map(name => member(name)), true)
    expect(expanded.map(node => node.id)).toEqual(['lead', 'one', 'two', 'three'])
  })

  it('never folds a running member or one that posted', () => {
    const model = modelOf([member('a'), member('b'), member('c'), member('run', 1, 'running'), member('talker', 2)])
    expect(model.map(node => node.id)).toEqual(['lead', 'run', 'talker', foldGroupId('idle', 'lead')])
  })

  it('reports a closed swarm as done', () => {
    const swarm = swarmView({ members: [member('parser', 1)], status: 'closed' })
    const model = modelOf([member('parser', 1)], false, swarm)
    expect(model[0]?.kind === 'agent' ? model[0].state : '').toBe('done')
  })
})

describe('tasksEdges', () => {
  it('links every child to the hub, in model order', () => {
    const members = [member('parser', 1), member('docs', 1)]
    const model = modelOf(members)
    const edges = tasksEdges(model)
    expect(edges.map(edge => `${edge.from}->${edge.to}`)).toEqual(['lead->parser', 'lead->docs'])
    expect(edges.every(edge => edge.kind === 'agent' && edge.count === 0)).toBe(true)
  })

  it('weights a link by its posts and marks the newest one', () => {
    const members = [member('parser', 2), member('docs', 1)]
    const swarm = swarmView({
      members,
      posts: [
        postView({ seq: 1, from: 'lead', to: ['parser'] }),
        postView({ seq: 2, from: 'lead', to: ['parser'] }),
        postView({ seq: 3, from: 'lead', to: ['docs'] }),
      ],
    })
    const edges = tasksEdges(modelOf(members, false, swarm), swarm)
    const parser = edges.find(edge => edge.to === 'parser')!
    const docs = edges.find(edge => edge.to === 'docs')!
    expect(parser.count).toBe(2)
    expect(docs.count).toBe(1)
    // The newest post went to @docs.
    expect(docs.newest).toBe(true)
    expect(parser.newest).toBe(false)
    expect(newestPostSeq(swarm)).toBe(3)
  })

  it('draws a member-to-member link the tree has no row for', () => {
    const members = [member('parser', 1), member('docs', 1)]
    const swarm = swarmView({
      members,
      posts: [postView({ seq: 1, from: 'parser', to: ['docs'] })],
    })
    const edges = tasksEdges(modelOf(members, false, swarm), swarm)
    const peer = edges.find(edge => edge.from === 'parser' && edge.to === 'docs')!
    expect(peer.kind).toBe('board')
    expect(peer.count).toBe(1)
  })

  it('marks a failed delivery on its link', () => {
    const members = [member('parser', 1)]
    const swarm = swarmView({
      members,
      posts: [postView({
        seq: 1,
        from: 'lead',
        to: ['parser'],
        delivery: [{ name: 'parser', outcome: 'failed', code: 'NOT_CONTINUABLE', reason: 'no follow-up' }],
      })],
    })
    const edge = tasksEdges(modelOf(members, false, swarm), swarm).find(candidate => candidate.to === 'parser')!
    expect(edge.failed).toBe(true)
    expect(edge.reason).toBe('NOT_CONTINUABLE: no follow-up')
  })

  it('routes a folded member\'s posts to the aggregate', () => {
    const members = ['one', 'two', 'three'].map(name => member(name))
    const swarm = swarmView({
      members,
      posts: [postView({ seq: 1, from: 'lead', to: ['one', 'two'] })],
    })
    const edges = tasksEdges(modelOf(members, false, swarm), swarm)
    const toFold = edges.find(edge => edge.to === foldGroupId('idle', 'lead'))!
    expect(toFold.count).toBe(2)
    expect(toFold.kind).toBe('team')
  })
})

describe('layoutTasksGraph', () => {
  it('puts the hub above its children and inside the canvas', () => {
    const model = modelOf([member('parser', 1), member('docs', 1)])
    const layout = layoutTasksGraph(model)
    const hub = layout.boxes.get('lead')!
    for (const id of ['parser', 'docs']) {
      const box = layout.boxes.get(id)!
      expect(box.y).toBeGreaterThan(hub.y)
      expect(box.x).toBeGreaterThanOrEqual(0)
      expect(box.x + box.w).toBeLessThanOrEqual(layout.width)
      expect(box.y + box.h).toBeLessThanOrEqual(layout.height)
    }
    expect(hub.w).toBe(GRAPH_NODE_W)
  })

  it('keeps the row pitch above the tallest card', () => {
    const model = modelOf([member('parser', 1), member('docs', 1)])
    const layout = layoutTasksGraph(model)
    const hub = layout.boxes.get('lead')!
    const child = layout.boxes.get('parser')!
    expect(child.y - (hub.y + hub.h)).toBeGreaterThanOrEqual(GRAPH_GAP_Y)
  })

  it('wraps a wide sibling band instead of widening one row', () => {
    const members = Array.from({ length: 8 }, (_, index) => member(`m${String(index)}`, 1))
    const model = modelOf(members)
    const layout = layoutTasksGraph(model, { maxBandCols: 4 })
    const ys = new Set([...layout.boxes.entries()]
      .filter(([id]) => id !== 'lead')
      .map(([, box]) => box.y))
    // Eight children in bands of four: two rows below the hub.
    expect(ys.size).toBe(2)
  })

  it('is deterministic for the same model', () => {
    const model = modelOf([member('parser', 1), member('docs', 1)])
    const first = layoutTasksGraph(model)
    const second = layoutTasksGraph(model)
    expect([...first.boxes.entries()]).toEqual([...second.boxes.entries()])
    expect(first.width).toBe(second.width)
    expect(first.height).toBe(second.height)
  })

  it('draws no box for a node outside the model edges', () => {
    const model = modelOf([member('parser', 1)])
    const layout = layoutTasksGraph(model)
    expect(layout.boxes.size).toBe(2)
  })
})
