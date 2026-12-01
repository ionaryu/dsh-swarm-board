/**
 * The hive's geometry and edge derivation. Every coordinate and count here is
 * a function of the payload, so these assertions are exact rather than
 * approximate: the same swarm must always draw the same graph.
 */
import { describe, expect, it } from 'vitest'
import { memberView, postView, swarmView } from './fixtures.ts'
import {
  GROUP_ID,
  GROUP_MIN,
  HIVE_CENTER_X,
  HIVE_CENTER_Y,
  HIVE_COORDINATOR_RADIUS,
  HIVE_NODE_RADIUS,
  EDGE_OPACITY,
  EDGE_OPACITY_FAILED,
  EDGE_OPACITY_WAITING,
  edgeStyle,
  edgeWidth,
  hiveLayout,
} from '../src/client/hive.ts'

/** One member that posted `count` times. */
function member(name: string, count: number, state: 'running' | 'waiting' = 'waiting') {
  return memberView({
    name,
    state,
    posts: count === 0
      ? { count: 0, lastAt: null, lastSeq: null, lastText: null }
      : { count, lastAt: 10, lastSeq: 10, lastText: `${name} posted` },
  })
}

/** Lay out a swarm of `names.length` members with the given posts, ungrouped. */
function layoutOf(names: readonly string[], posts: ReturnType<typeof postView>[] = []) {
  const swarm = swarmView({ members: names.map(name => member(name, 0)) })
  // Expanded draws every member, which is what the ring assertions describe;
  // grouping has its own tests below.
  return hiveLayout({ coordinator: swarm.coordinator, members: swarm.members, posts, expanded: true })
}

describe('hiveLayout positions', () => {
  it('places the coordinator at the centre and one member per ring slot', () => {
    for (let count = 1; count <= 8; count += 1) {
      const names = Array.from({ length: count }, (_, index) => `m${String(index)}`)
      const graph = layoutOf(names)
      const [center, ...members] = graph.nodes
      expect(center?.kind).toBe('coordinator')
      expect([center?.x, center?.y]).toEqual([HIVE_CENTER_X, HIVE_CENTER_Y])
      expect(center?.radius).toBe(HIVE_COORDINATOR_RADIUS)
      expect(members).toHaveLength(count)
      expect(graph.members).toBe(count)
      // Every member sits exactly on the ring.
      for (const node of members) {
        const distance = Math.hypot(node.x - HIVE_CENTER_X, node.y - HIVE_CENTER_Y)
        expect(Math.abs(distance - graph.ring)).toBeLessThan(0.2)
        expect(node.radius).toBe(HIVE_NODE_RADIUS)
      }
      // One member sits directly above the centre, and the angles are equal.
      expect(members[0]?.x).toBe(HIVE_CENTER_X)
      expect(members[0]!.y).toBeLessThan(HIVE_CENTER_Y)
      const angles = members.map(node => Math.atan2(node.y - HIVE_CENTER_Y, node.x - HIVE_CENTER_X))
      const step = (2 * Math.PI) / count
      for (let index = 1; index < angles.length; index += 1) {
        // atan2 wraps at ±π, so the gap is compared modulo a full turn.
        const delta = angles[index]! - angles[index - 1]!
        const wrapped = ((delta % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)
        // Coordinates are rounded to a tenth, so the angle is exact to that.
        expect(Math.abs(wrapped - step)).toBeLessThan(0.002)
      }
    }
  })

  it('grows the ring with the roster and keeps every node inside the viewbox', () => {
    const one = layoutOf(['solo'])
    const eight = layoutOf(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'])
    expect(eight.ring).toBeGreaterThan(one.ring)
    for (const graph of [one, eight]) {
      for (const node of graph.nodes) {
        expect(node.x - node.radius).toBeGreaterThanOrEqual(0)
        expect(node.x + node.radius).toBeLessThanOrEqual(graph.width)
        // Room for the name under the node.
        expect(node.y + node.radius + 16).toBeLessThanOrEqual(graph.height)
      }
    }
  })

  it('is stable for the same input', () => {
    const first = layoutOf(['parser', 'docs'])
    const second = layoutOf(['parser', 'docs'])
    expect(second).toEqual(first)
  })

  it('draws no node for a removed member', () => {
    const swarm = swarmView({
      members: [member('parser', 1), memberView({ name: 'gone', state: 'killed' })],
    })
    const graph = hiveLayout({ coordinator: swarm.coordinator, members: swarm.members, posts: [] })
    expect(graph.nodes.map(node => node.id)).toEqual(['lead', 'parser'])
    expect(graph.members).toBe(1)
  })
})

describe('hiveLayout edges', () => {
  const swarm = swarmView({
    members: [member('parser', 3, 'running'), member('docs', 0)],
  })
  const posts = [
    postView({ seq: 1, from: 'lead', to: ['parser', 'docs'] }),
    postView({ seq: 2, from: 'parser', to: ['lead'] }),
    postView({ seq: 3, from: 'lead', to: ['parser'], text: 'again' }),
    postView({ seq: 4, from: 'lead', to: ['docs'], text: 'nudge' }),
    postView({ seq: 5, from: 'lead', to: ['docs'], text: 'nudge 2' }),
    postView({ seq: 6, from: 'swarm', to: [], notice: true, text: 'a notice' }),
  ]
  const graph = hiveLayout({ coordinator: swarm.coordinator, members: swarm.members, posts })

  it('aggregates one edge per ordered pair, multi-recipient posts included', () => {
    expect(graph.edges.map(edge => [edge.from, edge.to, edge.count])).toEqual([
      ['lead', 'parser', 2],
      ['lead', 'docs', 3],
      ['parser', 'lead', 1],
    ])
  })

  it('classifies direction and weights the stroke in three steps', () => {
    const out = graph.edges.find(edge => edge.id === 'lead->parser')
    const inbound = graph.edges.find(edge => edge.id === 'parser->lead')
    expect(out?.direction).toBe('out')
    expect(inbound?.direction).toBe('in')
    expect(out?.width).toBe(edgeWidth(2))
    expect(graph.edges.find(edge => edge.id === 'lead->docs')?.width).toBe(edgeWidth(3))
    expect(edgeWidth(1)).toBeLessThan(edgeWidth(2))
    expect(edgeWidth(2)).toBeLessThan(edgeWidth(4))
  })

  it('draws an edge to a member that never posted as waiting', () => {
    expect(graph.edges.find(edge => edge.id === 'lead->docs')?.waiting).toBe(true)
    expect(graph.edges.find(edge => edge.id === 'lead->parser')?.waiting).toBe(false)
    // A member that never posted has no outbound edge at all.
    expect(graph.edges.some(edge => edge.from === 'docs')).toBe(false)
  })

  it('highlights the newest post and labels it with its sequence', () => {
    const newest = graph.edges.filter(edge => edge.newest)
    expect(newest.map(edge => [edge.id, edge.seq])).toEqual([['lead->docs', 5]])
    expect(graph.newestSeq).toBe(5)
    for (const edge of graph.edges) {
      expect(edge.labelX).toBeGreaterThan(0)
      expect(edge.labelY).toBeGreaterThan(0)
    }
  })

  it('marks a failed delivery with its reason, and a later success keeps it', () => {
    const failed = hiveLayout({
      coordinator: swarm.coordinator,
      members: swarm.members,
      posts: [
        postView({
          seq: 1,
          from: 'lead',
          to: ['parser'],
          delivery: [{ name: 'parser', outcome: 'failed', code: 'NOT_CONTINUABLE', reason: 'no follow-up' }],
        }),
        postView({ seq: 2, from: 'lead', to: ['parser'], text: 'retry' }),
      ],
    })
    const edge = failed.edges.find(candidate => candidate.id === 'lead->parser')
    expect(edge?.failed).toBe(true)
    expect(edge?.reason).toBe('NOT_CONTINUABLE: no follow-up')
    expect(edge?.count).toBe(2)
  })

  it('skips notices, unknown senders and unknown recipients', () => {
    const withNoise = hiveLayout({
      coordinator: swarm.coordinator,
      members: swarm.members,
      posts: [
        postView({ seq: 1, from: 'swarm', to: ['parser'], notice: true }),
        postView({ seq: 2, from: 'ghost', to: ['parser'] }),
        postView({ seq: 3, from: 'lead', to: ['nobody'] }),
        postView({ seq: 4, from: 'lead', to: ['lead'] }),
      ],
    })
    expect(withNoise.edges).toEqual([])
    expect(withNoise.newestSeq).toBe(4)
  })
})

describe('edgeStyle', () => {
  /** A normal edge to a member that has posted. */
  const normal = {
    direction: 'out' as const,
    failed: false,
    waiting: false,
    count: 1,
    newest: false,
  }

  it('keeps a normal edge solid, saturated and visible', () => {
    const style = edgeStyle(normal)
    expect(style).toEqual({ tone: 'accent', width: 1.5, opacity: EDGE_OPACITY, dash: 'none', animated: false })
    // The regression this guards: a solid edge must never take the muted tone
    // or a dash, and its opacity must stay high enough to see.
    expect(style.tone).not.toBe('grey')
    expect(style.dash).toBe('none')
    expect(style.opacity).toBeGreaterThanOrEqual(0.8)
  })

  it('colours the direction of a visible edge', () => {
    expect(edgeStyle({ ...normal, direction: 'in' }).tone).toBe('back')
    expect(edgeStyle({ ...normal, direction: 'peer' }).tone).toBe('peer')
    expect(edgeStyle({ ...normal, direction: 'in' }).dash).toBe('none')
    expect(edgeStyle({ ...normal, direction: 'peer' }).dash).toBe('none')
  })

  it('marks a failure in warn and a waiting target as the one muted dashed edge', () => {
    const failed = edgeStyle({ ...normal, failed: true, count: 4 })
    expect(failed.tone).toBe('warn')
    expect(failed.opacity).toBe(EDGE_OPACITY_FAILED)
    expect(failed.width).toBe(2.5)
    const waiting = edgeStyle({ ...normal, waiting: true })
    expect(waiting.tone).toBe('grey')
    expect(waiting.opacity).toBe(EDGE_OPACITY_WAITING)
    expect(waiting.dash).toBe('waiting')
    // Failed and waiting at once keeps the dash and the warn colour.
    const both = edgeStyle({ ...normal, failed: true, waiting: true })
    expect([both.tone, both.dash]).toEqual(['warn', 'waiting'])
  })

  it('animates only the newest edge and widens by weight', () => {
    expect(edgeStyle({ ...normal, newest: true }).animated).toBe(true)
    expect(edgeStyle({ ...normal, count: 2 }).width).toBe(2)
    expect(edgeStyle({ ...normal, count: 9 }).width).toBe(2.5)
    expect(edgeStyle({ ...normal, count: 1 }).width).toBeLessThan(edgeStyle({ ...normal, count: 2 }).width)
  })

  it('paints every aggregated edge through the contract', () => {
    const swarm = swarmView({ members: [member('parser', 1), member('docs', 0)] })
    const posts = [
      postView({ seq: 1, from: 'lead', to: ['parser'] }),
      postView({ seq: 2, from: 'lead', to: ['docs'] }),
    ]
    const graph = hiveLayout({ coordinator: swarm.coordinator, members: swarm.members, posts })
    expect(graph.edges.map(edge => [edge.id, edge.style.tone, edge.style.dash])).toEqual([
      ['lead->parser', 'accent', 'none'],
      ['lead->docs', 'grey', 'waiting'],
    ])
    // The path length the draw-in needs is real, not a placeholder.
    expect(graph.edges.every(edge => edge.length > 0)).toBe(true)
  })
})

describe('hiveLayout grouping', () => {
  /** A swarm of waiting members that never posted. */
  function waitingSwarm(count: number, running = 0) {
    const names = Array.from({ length: count }, (_, index) => `m${String(index)}`)
    return swarmView({
      members: names.map((name, index) => member(name, 0, index < running ? 'running' : 'waiting')),
    })
  }

  it('never groups one or two waiting members', () => {
    for (const count of [1, 2]) {
      const swarm = waitingSwarm(count)
      const graph = hiveLayout({ coordinator: swarm.coordinator, members: swarm.members, posts: [] })
      expect(graph.group).toBeNull()
      expect(graph.nodes.map(node => node.id)).toEqual(['lead', ...swarm.members.map(member => member.name)])
    }
    expect(GROUP_MIN).toBe(3)
  })

  it('collapses three or more into one dashed group node', () => {
    const swarm = waitingSwarm(5)
    const graph = hiveLayout({ coordinator: swarm.coordinator, members: swarm.members, posts: [] })
    expect(graph.grouped).toBe(5)
    expect(graph.group?.size).toBe(5)
    expect(graph.group?.roles).toEqual([{ role: 'worker', count: 5 }])
    const group = graph.nodes.find(node => node.kind === 'group')
    expect(group?.id).toBe(GROUP_ID)
    expect(group?.posts).toBe(0)
    // Only the coordinator and the group are drawn.
    expect(graph.nodes.map(node => node.kind)).toEqual(['coordinator', 'group'])
  })

  it('draws every member when expanded', () => {
    const swarm = waitingSwarm(5)
    const graph = hiveLayout({ coordinator: swarm.coordinator, members: swarm.members, posts: [], expanded: true })
    expect(graph.group).toBeNull()
    expect(graph.grouped).toBe(0)
    expect(graph.nodes.map(node => node.id)).toEqual(['lead', ...swarm.members.map(member => member.name)])
  })

  it('pops a member out of the group as soon as it starts running', () => {
    const swarm = waitingSwarm(4, 1)
    const graph = hiveLayout({ coordinator: swarm.coordinator, members: swarm.members, posts: [] })
    // The running member is drawn on its own; the three others stay grouped.
    expect(graph.grouped).toBe(3)
    expect(graph.nodes.filter(node => node.kind === 'member').map(node => node.id)).toEqual(['m0'])
    expect(graph.group?.members.map(member => member.name)).toEqual(['m1', 'm2', 'm3'])
    // And a group of two would no longer be a group at all.
    const twoLeft = waitingSwarm(3, 1)
    expect(hiveLayout({ coordinator: twoLeft.coordinator, members: twoLeft.members, posts: [] }).group).toBeNull()
  })

  it('draws posts to grouped members on the group edge', () => {
    const swarm = waitingSwarm(3)
    const posts = [
      postView({ seq: 1, from: 'lead', to: ['m0'] }),
      postView({ seq: 2, from: 'lead', to: ['m1', 'm2'] }),
    ]
    const graph = hiveLayout({ coordinator: swarm.coordinator, members: swarm.members, posts })
    const toGroup = graph.edges.find(edge => edge.to === GROUP_ID)
    expect(toGroup?.from).toBe('lead')
    expect(toGroup?.count).toBe(3)
    expect(toGroup?.direction).toBe('out')
    // Nobody in the group posted, so the edge reads as waiting.
    expect(toGroup?.waiting).toBe(true)
    expect(graph.edges.some(edge => edge.to === 'm0')).toBe(false)
    // Expanding moves the posts back onto the individual members.
    const expanded = hiveLayout({ coordinator: swarm.coordinator, members: swarm.members, posts, expanded: true })
    expect(expanded.edges.map(edge => [edge.from, edge.to, edge.count]).sort()).toEqual([
      ['lead', 'm0', 1],
      ['lead', 'm1', 1],
      ['lead', 'm2', 1],
    ])
  })
})

describe('hiveLayout empty states', () => {
  it('draws the coordinator alone when no member joined', () => {
    const swarm = swarmView({ members: [] })
    const graph = hiveLayout({ coordinator: swarm.coordinator, members: swarm.members, posts: [] })
    expect(graph.nodes.map(node => node.kind)).toEqual(['coordinator'])
    expect(graph.members).toBe(0)
    expect(graph.edges).toEqual([])
    expect(graph.newestSeq).toBeNull()
    expect(graph.span).toBe(0)
  })

  it('draws nodes but no edges on an empty board', () => {
    const swarm = swarmView({ members: [member('parser', 0)] })
    const graph = hiveLayout({ coordinator: swarm.coordinator, members: swarm.members, posts: [] })
    expect(graph.nodes).toHaveLength(2)
    expect(graph.edges).toEqual([])
  })
})
