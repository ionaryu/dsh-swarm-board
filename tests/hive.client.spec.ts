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
  HIVE_MAX_RING_RADIUS,
  HIVE_MIN_RING,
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

/** A swarm of `count` waiting members that never posted. */
function waitingSwarmOf(count: number, running = 0) {
  const names = Array.from({ length: count }, (_, index) => `m${String(index)}`)
  return swarmView({
    members: names.map((name, index) => member(name, 0, index < running ? 'running' : 'waiting')),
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

  it('counts an edge to a member that never posted as involvement, not as waiting', () => {
    // Waiting describes the aggregate: posts sent to a member are involvement,
    // so the edge is solid even though the member itself never posted.
    const toDocs = graph.edges.find(edge => edge.id === 'lead->docs')
    expect(toDocs?.waiting).toBe(false)
    expect(toDocs?.style).toMatchObject({ dash: 'none', tone: 'accent', opacity: 0.8 })
    expect(toDocs?.count).toBe(3)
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
      ['lead->docs', 'accent', 'none'],
    ])
    // The path length the draw-in needs is real, not a placeholder.
    expect(graph.edges.every(edge => edge.length > 0)).toBe(true)
  })
})

/** The circle a node actually paints, including its ring stroke. */
function drawnRadius(node: { radius: number }): number {
  return node.radius + 5
}

/** The worst-case box a node's name and subtitle can occupy, in viewbox units. */
function labelBox(node: { x: number, y: number, radius: number, labelChars: number }): { x1: number, y1: number, x2: number, y2: number } {
  // The caption is clipped to the node's own budget; the box runs from the
  // title's top to the subtitle's descender.
  const half = Math.max(20, node.labelChars * 2.9)
  return {
    x1: node.x - half,
    y1: node.y + node.radius + 15 - 10,
    x2: node.x + half,
    y2: node.y + node.radius + 26 + 4,
  }
}

/** Whether a box touches a circle. */
function boxHitsCircle(
  box: { x1: number, y1: number, x2: number, y2: number },
  node: { x: number, y: number, radius: number },
): boolean {
  const nearestX = Math.min(Math.max(node.x, box.x1), box.x2)
  const nearestY = Math.min(Math.max(node.y, box.y1), box.y2)
  return Math.hypot(node.x - nearestX, node.y - nearestY) < drawnRadius(node)
}

describe('hiveLayout geometry invariants', () => {
  /** One swarm per ring size, with the group either collapsed or expanded. */
  function cases(): Array<{ name: string, graph: ReturnType<typeof hiveLayout> }> {
    const out: Array<{ name: string, graph: ReturnType<typeof hiveLayout> }> = []
    for (let count = 1; count <= 8; count += 1) {
      const swarm = waitingSwarmOf(count)
      out.push({
        name: `${String(count)} waiting`,
        graph: hiveLayout({ coordinator: swarm.coordinator, members: swarm.members, posts: [] }),
      })
      out.push({
        name: `${String(count)} expanded`,
        graph: hiveLayout({ coordinator: swarm.coordinator, members: swarm.members, posts: [], expanded: true }),
      })
    }
    return out
  }

  it('never places two painted circles on top of each other', () => {
    for (const { name, graph } of cases()) {
      for (let left = 0; left < graph.nodes.length; left += 1) {
        for (let right = left + 1; right < graph.nodes.length; right += 1) {
          const a = graph.nodes[left]!
          const b = graph.nodes[right]!
          const distance = Math.hypot(a.x - b.x, a.y - b.y)
          expect(distance, `${name}: ${a.id} and ${b.id}`).toBeGreaterThanOrEqual(drawnRadius(a) + drawnRadius(b) + 4)
        }
      }
    }
  })

  it('keeps every label box clear of every other node circle', () => {
    for (const { name, graph } of cases()) {
      for (const node of graph.nodes) {
        const box = labelBox(node)
        for (const other of graph.nodes) {
          if (other.id === node.id) continue
          expect(boxHitsCircle(box, other), `${name}: ${node.id}'s label and ${other.id}`).toBe(false)
        }
      }
    }
  })

  it('holds the minimum ring and stays inside the viewbox, labels included', () => {
    for (const { name, graph } of cases()) {
      expect(graph.ring, name).toBeGreaterThanOrEqual(HIVE_MIN_RING)
      expect(graph.ring, name).toBeLessThanOrEqual(HIVE_MAX_RING_RADIUS)
      for (const node of graph.nodes) {
        expect(node.x - drawnRadius(node), `${name}: ${node.id} left`).toBeGreaterThanOrEqual(0)
        expect(node.x + drawnRadius(node), `${name}: ${node.id} right`).toBeLessThanOrEqual(graph.width)
        expect(node.y - drawnRadius(node), `${name}: ${node.id} top`).toBeGreaterThanOrEqual(0)
        const box = labelBox(node)
        expect(box.y2, `${name}: ${node.id} label bottom`).toBeLessThanOrEqual(graph.height)
      }
    }
  })

  it('gives a single ring node real space above the coordinator', () => {
    // One waiting group on its own, with the posts the recovered swarm had sent
    // to those members: exactly the reported shape.
    const swarm = waitingSwarmOf(5)
    const posts = Array.from({ length: 14 }, (_, index) => postView({
      seq: index + 1,
      from: 'lead',
      to: ['m0'],
      time: 1_000 + index,
    }))
    const graph = hiveLayout({ coordinator: swarm.coordinator, members: swarm.members, posts })
    expect(graph.nodes.map(node => node.kind)).toEqual(['coordinator', 'group'])
    const group = graph.nodes[1]!
    const coordinator = graph.nodes[0]!
    expect(graph.ring).toBe(HIVE_MIN_RING)
    expect([group.x, group.y]).toEqual([HIVE_CENTER_X, HIVE_CENTER_Y - HIVE_MIN_RING])
    // The node the edge is drawn between clears both circles and leaves a line.
    const gap = graph.ring - drawnRadius(group) - drawnRadius(coordinator)
    expect(gap).toBeGreaterThan(30)
    const edge = graph.edges.find(candidate => candidate.to === GROUP_ID)
    // The aggregate carries 14 posts, so it reads as involvement: solid, at the
    // heaviest weight, in the coordinator's direction colour.
    expect(edge?.count).toBe(14)
    expect(edge?.style).toMatchObject({ tone: 'accent', dash: 'none', opacity: 0.8, width: 2.5 })
    expect(edge?.waiting).toBe(false)
    expect(edge?.length ?? 0).toBeGreaterThan(30)
    // The node itself still reports that none of those members posted.
    expect(group.posts).toBe(0)
    expect(group.group?.size).toBe(5)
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
    // The members posted none of their own, but the posts sent to them are the
    // edge's involvement: solid, weighted, direction-coloured.
    expect(toGroup?.waiting).toBe(false)
    expect(toGroup?.style).toMatchObject({ tone: 'accent', dash: 'none', opacity: 0.8, width: 2 })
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
