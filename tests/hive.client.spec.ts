/**
 * The hive's geometry and edge derivation. Every coordinate and count here is
 * a function of the payload, so these assertions are exact rather than
 * approximate: the same swarm must always draw the same graph.
 */
import { describe, expect, it } from 'vitest'
import { memberView, postView, swarmView } from './fixtures.ts'
import {
  CAPTION_GAP,
  CAPTION_RIM,
  GROUP_ID,
  HUB_AVATAR_SIZE,
  HUB_AVATAR_Y,
  captionBaselines,
  captionBoxes,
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
    // Only the newest edge is labelled; a short peer arc between adjacent nodes
    // has no room beside it and carries none.
    for (const edge of graph.edges) {
      if (!edge.newest) {
        expect([edge.labelX, edge.labelY]).toEqual([null, null])
        continue
      }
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

/** One box in viewbox units. */
interface Box {
  readonly x1: number
  readonly y1: number
  readonly x2: number
  readonly y2: number
}

/** The post-count badge of one node, when it is drawn. */
function badgeBox(node: Node): Box | null {
  if (node.posts === 0) return null
  return { x1: node.x + node.badge.x - 9, y1: node.y + node.badge.y - 9, x2: node.x + node.badge.x + 9, y2: node.y + node.badge.y + 9 }
}

/** The box around the newest edge's sequence label. */
function seqBox(edge: Edge): Box | null {
  if (edge.labelX === null || edge.labelY === null) return null
  return { x1: edge.labelX - 13, y1: edge.labelY - 7, x2: edge.labelX + 13, y2: edge.labelY + 7 }
}

/** Sample points along one edge's quadratic, which is what a reader sees. */
function edgeSamples(edge: Edge): Array<{ x: number, y: number }> {
  const numbers = [...edge.path.matchAll(/-?\d+(?:\.\d+)?/g)].map(match => Number(match[0]))
  const [x0, y0, cx, cy, x1, y1] = numbers as [number, number, number, number, number, number]
  const points: Array<{ x: number, y: number }> = []
  for (let step = 0; step <= 40; step += 1) {
    const t = step / 40
    const u = 1 - t
    points.push({
      x: u * u * x0 + 2 * u * t * cx + t * t * x1,
      y: u * u * y0 + 2 * u * t * cy + t * t * y1,
    })
  }
  return points
}

/** Whether a box contains a point, with a stroke's worth of margin. */
function boxHolds(box: Box, point: { x: number, y: number }, margin = 3): boolean {
  return point.x >= box.x1 - margin && point.x <= box.x2 + margin
    && point.y >= box.y1 - margin && point.y <= box.y2 + margin
}

/** Whether two boxes overlap. */
function boxesOverlap(a: Box, b: Box): boolean {
  return a.x1 < b.x2 && b.x1 < a.x2 && a.y1 < b.y2 && b.y1 < a.y2
}

/** Whether a box touches a node's own drawn circle. */
function boxHitsOwnCircle(box: Box, node: { x: number, y: number, radius: number }): boolean {
  return boxHitsCircle(box, node)
}

/** Whether a box touches a circle. */
function boxHitsCircle(box: Box, node: { x: number, y: number, radius: number }): boolean {
  const nearestX = Math.min(Math.max(node.x, box.x1), box.x2)
  const nearestY = Math.min(Math.max(node.y, box.y1), box.y2)
  return Math.hypot(node.x - nearestX, node.y - nearestY) < drawnRadius(node)
}

type Node = ReturnType<typeof hiveLayout>['nodes'][number]
type Edge = ReturnType<typeof hiveLayout>['edges'][number]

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
        expect(node.x - drawnRadius(node)).toBeGreaterThanOrEqual(0)
        expect(node.x + drawnRadius(node)).toBeLessThanOrEqual(graph.width)
        // Room for the caption on whichever side the layout chose.
        for (const box of captionBoxes(node)) {
          expect(box.y1).toBeGreaterThanOrEqual(0)
          expect(box.y2).toBeLessThanOrEqual(graph.height)
        }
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

describe('hiveLayout rendered clearance', () => {
  /** Outer edge of a ring node's state ring, in viewbox units. */
  function renderedRim(node: Node): number {
    return node.radius + CAPTION_RIM
  }

  /** Distance from a box to a circle's centre. */
  function distanceToCentre(box: Box, centre: { x: number, y: number }): number {
    const nearestX = Math.min(Math.max(centre.x, box.x1), box.x2)
    const nearestY = Math.min(Math.max(centre.y, box.y1), box.y2)
    return Math.hypot(centre.x - nearestX, centre.y - nearestY)
  }

  /** Running members with a badge, so the ring and the count are both drawn. */
  function runningSwarm(count: number) {
    const members = Array.from({ length: count }, (_, index) => member(`m${String(index)}`, 2, index % 2 === 0 ? 'running' : 'waiting'))
    return swarmView({ members })
  }

  it('keeps every caption a gap clear of its own ring, its badge and its neighbours', () => {
    for (let count = 1; count <= 8; count += 1) {
      const swarm = runningSwarm(count)
      const posts = Array.from({ length: count }, (_, index) => postView({
        seq: index + 1,
        from: 'lead',
        to: [`m${String(index)}`],
        time: 1_000 + index,
      }))
      for (const expanded of [false, true]) {
        const graph = hiveLayout({ coordinator: swarm.coordinator, members: swarm.members, posts, expanded })
        for (const node of graph.nodes) {
          for (const box of captionBoxes(node)) {
            if (node.kind === 'coordinator') continue
            // Clear of its own rendered rim by the full gap.
            expect(
              distanceToCentre(box, node),
              `${String(count)} ${String(expanded)}: ${node.id}'s caption and its ring`,
            ).toBeGreaterThanOrEqual(renderedRim(node) + CAPTION_GAP)
            // Clear of its own badge.
            const badge = badgeBox(node)
            if (badge !== null) {
              expect(boxesOverlap(box, badge), `${String(count)}: ${node.id}'s caption and its badge`).toBe(false)
            }
            // Clear of every other node's rendered rim by the same gap.
            for (const other of graph.nodes) {
              if (other.id === node.id) continue
              expect(
                distanceToCentre(box, other),
                `${String(count)} ${String(expanded)}: ${node.id}'s caption and ${other.id}`,
              ).toBeGreaterThanOrEqual(renderedRim(other) + CAPTION_GAP)
            }
          }
        }
      }
    }
  })
})

describe('hiveLayout newest edge', () => {
  it('marks exactly one edge when a post has four recipients', () => {
    const swarm = waitingSwarmOf(4)
    const posts = [postView({ seq: 1, from: 'lead', to: ['m0', 'm1', 'm2', 'm3'] })]
    const graph = hiveLayout({ coordinator: swarm.coordinator, members: swarm.members, posts, expanded: true })
    const newest = graph.edges.filter(edge => edge.newest)
    expect(newest).toHaveLength(1)
    // The first recipient in the post's own order wins, deterministically.
    expect(newest[0]?.id).toBe('lead->m0')
    expect(graph.edges.filter(edge => edge.labelX !== null)).toHaveLength(1)
    expect(graph.edges.filter(edge => edge.seq === 1 && edge.newest)).toHaveLength(1)
    // Everything else keeps its ordinary paint: solid, direction-coloured.
    for (const edge of graph.edges) {
      if (edge.newest) continue
      expect(edge.style.dash).toBe('none')
      expect(edge.style.tone).toBe('accent')
      expect([edge.labelX, edge.labelY]).toEqual([null, null])
    }
  })

  it('picks the later post when two posts land on different pairs', () => {
    const swarm = waitingSwarmOf(3)
    const posts = [
      postView({ seq: 1, from: 'lead', to: ['m0'] }),
      postView({ seq: 2, from: 'lead', to: ['m2'] }),
    ]
    const graph = hiveLayout({ coordinator: swarm.coordinator, members: swarm.members, posts, expanded: true })
    const newest = graph.edges.filter(edge => edge.newest).map(edge => edge.id)
    expect(newest).toEqual(['lead->m2'])
    expect(graph.edges.find(edge => edge.id === 'lead->m0')?.newest).toBe(false)
  })

  it('flows only the newest edge and leaves the waiting aggregate dashed', () => {
    const swarm = waitingSwarmOf(4)
    const posts = [
      postView({ seq: 1, from: 'lead', to: ['m0'] }),
      postView({ seq: 2, from: 'lead', to: ['m1'] }),
    ]
    const graph = hiveLayout({ coordinator: swarm.coordinator, members: swarm.members, posts, expanded: true })
    const animated = graph.edges.filter(edge => edge.style.animated)
    expect(animated.map(edge => edge.id)).toEqual(['lead->m1'])
    expect(animated[0]?.style.dash).toBe('none')
    // A zero-post aggregate keeps the dashed grey paint the contract reserves.
    expect(edgeStyle({ direction: 'out', failed: false, waiting: true, count: 1, newest: false }))
      .toMatchObject({ tone: 'grey', dash: 'waiting', opacity: EDGE_OPACITY_WAITING })
  })

  it('keeps a rim-to-rim spoke of at least 36 units at every ring size', () => {
    for (let count = 1; count <= 8; count += 1) {
      const swarm = waitingSwarmOf(count)
      for (const expanded of [false, true]) {
        const graph = hiveLayout({ coordinator: swarm.coordinator, members: swarm.members, posts: [], expanded })
        const hubTrim = graph.nodes.find(node => node.kind === 'coordinator')!.radius + 4
        const memberTrim = graph.nodes.find(node => node.kind === 'member' || node.kind === 'group')!.radius + 4
        const gap = graph.ring - hubTrim - memberTrim
        expect(gap, `${String(count)} ring nodes`).toBeGreaterThanOrEqual(36)
      }
    }
  })
})

describe('hiveLayout caption order and hub bands', () => {
  /** The hub's avatar band, in viewbox units. */
  function hubAvatarBox(node: Node): Box {
    return {
      x1: node.x - HUB_AVATAR_SIZE / 2,
      y1: node.y + HUB_AVATAR_Y - HUB_AVATAR_SIZE / 2,
      x2: node.x + HUB_AVATAR_SIZE / 2,
      y2: node.y + HUB_AVATAR_Y + HUB_AVATAR_SIZE / 2,
    }
  }

  it('reads the title above the subtitle on both sides', () => {
    const upper = layoutOf(['a', 'b', 'c', 'd']).nodes.find(node => node.labelSide === 'above')!
    const lower = layoutOf(['a', 'b', 'c', 'd']).nodes.find(node => node.labelSide === 'below')!
    expect(upper).toBeDefined()
    expect(lower).toBeDefined()
    for (const node of [upper, lower]) {
      const band = captionBaselines(node.labelSide, node.radius)
      // In screen coordinates a smaller y is higher up: the title is on top.
      expect(band.name, node.id).toBeLessThan(band.subtitle)
      const [title, subtitle] = captionBoxes(node)
      expect(title).toBeDefined()
      expect(subtitle).toBeDefined()
      expect(title!.y1).toBeLessThan(subtitle!.y1)
      expect(title!.y1).toBeLessThan(subtitle!.y2)
    }
  })

  it('keeps the hub\'s avatar and caption bands apart', () => {
    for (const count of [0, 1, 4, 8]) {
      const swarm = waitingSwarmOf(count)
      const graph = hiveLayout({
        coordinator: swarm.coordinator,
        members: swarm.members,
        posts: Array.from({ length: count }, (_, index) => postView({ seq: index + 1, from: 'lead', to: [`m${String(index)}`] })),
      })
      const hub = graph.nodes.find(node => node.kind === 'coordinator')!
      expect(hub.labelSide).toBe('inside')
      const [name, subtitle] = captionBoxes(hub)
      const avatar = hubAvatarBox(hub)
      expect(name).toBeDefined()
      expect(subtitle).toBeDefined()
      // The avatar owns the top band; the two caption lines are one block below it.
      expect(boxesOverlap(avatar, name!)).toBe(false)
      expect(boxesOverlap(avatar, subtitle!)).toBe(false)
      expect(name!.y1).toBeGreaterThan(avatar.y2)
      // Every band stays inside the disc.
      for (const box of [avatar, name!, subtitle!]) {
        for (const corner of [{ x: box.x1, y: box.y1 }, { x: box.x2, y: box.y1 }, { x: box.x1, y: box.y2 }, { x: box.x2, y: box.y2 }]) {
          expect(Math.hypot(corner.x - hub.x, corner.y - hub.y)).toBeLessThanOrEqual(hub.radius)
        }
      }
    }
  })
})

describe('hiveLayout corridor clearance', () => {
  /** Posts from the coordinator to every ring node, plus one member-to-member. */
  function spokePosts(count: number) {
    const posts: ReturnType<typeof postView>[] = []
    let seq = 1
    for (let index = 0; index < count; index += 1) {
      posts.push(postView({ seq, from: 'lead', to: [`m${String(index)}`], time: 1_000 + seq }))
      seq += 1
    }
    if (count >= 2) {
      posts.push(postView({ seq, from: 'm0', to: ['m1'], time: 1_000 + seq }))
      seq += 1
    }
    return posts
  }

  /** Every drawn label of one graph: captions, badges and edge sequences. */
  function labelsOf(graph: ReturnType<typeof hiveLayout>): Array<{ name: string, box: Box, owner: string }> {
    const labels: Array<{ name: string, box: Box, owner: string }> = []
    for (const node of graph.nodes) {
      // The two caption lines are measured separately: each line's own width is
      // what the drawing has to clear, and only same-node lines may overlap.
      captionBoxes(node).forEach((box, index) => {
        labels.push({ name: `${node.id}#${String(index)}`, box, owner: node.id })
      })
      const badge = badgeBox(node)
      if (badge !== null) labels.push({ name: `${node.id}:badge`, box: badge, owner: node.id })
    }
    for (const edge of graph.edges) {
      const box = edge.newest ? seqBox(edge) : null
      if (box !== null) labels.push({ name: `${edge.id}:seq`, box, owner: edge.id })
    }
    return labels
  }

  /** Collapsed and expanded layouts of 1..8 waiting members, with edges. */
  function cases(): Array<{ name: string, graph: ReturnType<typeof hiveLayout> }> {
    const out: Array<{ name: string, graph: ReturnType<typeof hiveLayout> }> = []
    for (let count = 1; count <= 8; count += 1) {
      const swarm = waitingSwarmOf(count)
      const posts = spokePosts(count)
      out.push({ name: `${String(count)} collapsed`, graph: hiveLayout({ coordinator: swarm.coordinator, members: swarm.members, posts }) })
      out.push({ name: `${String(count)} expanded`, graph: hiveLayout({ coordinator: swarm.coordinator, members: swarm.members, posts, expanded: true }) })
    }
    return out
  }

  it('holds the ring bounds for every case', () => {
    for (const { name, graph } of cases()) {
      expect(graph.ring, name).toBeGreaterThanOrEqual(HIVE_MIN_RING)
      expect(graph.ring, name).toBeLessThanOrEqual(HIVE_MAX_RING_RADIUS)
    }
  })

  it('keeps every caption off its own circle and inside the viewbox', () => {
    for (const { name, graph } of cases()) {
      for (const node of graph.nodes) {
        if (node.kind === 'coordinator') continue
        for (const box of captionBoxes(node)) {
          expect(boxHitsOwnCircle(box, node), `${name}: ${node.id}'s caption and its own circle`).toBe(false)
          expect(box.x1, `${name}: ${node.id} left`).toBeGreaterThanOrEqual(0)
          expect(box.x2, `${name}: ${node.id} right`).toBeLessThanOrEqual(graph.width)
          expect(box.y1, `${name}: ${node.id} top`).toBeGreaterThanOrEqual(0)
          expect(box.y2, `${name}: ${node.id} bottom`).toBeLessThanOrEqual(graph.height)
        }
      }
    }
  })

  it('starts a side caption outside its own rim', () => {
    const swarm = waitingSwarmOf(4)
    const graph = hiveLayout({ coordinator: swarm.coordinator, members: swarm.members, posts: [], expanded: true })
    const right = graph.nodes.find(node => node.kind === 'member' && node.x > graph.centerX && Math.abs(node.y - graph.centerY) < 1)
    const left = graph.nodes.find(node => node.kind === 'member' && node.x < graph.centerX && Math.abs(node.y - graph.centerY) < 1)
    expect(right).toBeDefined()
    expect(left).toBeDefined()
    for (const [node, anchor] of [[right!, 'start'], [left!, 'end']] as const) {
      expect(node.captionAnchor).toBe(anchor)
      // The anchor sits a gap outside the rim, on the side away from the centre.
      const rim = node.radius + 5
      expect(Math.abs(node.captionX)).toBeGreaterThanOrEqual(rim)
      for (const box of captionBoxes(node)) {
        expect(boxHitsOwnCircle(box, node)).toBe(false)
      }
    }
  })

  it('keeps every caption clear of every other node circle', () => {
    for (const { name, graph } of cases()) {
      for (const node of graph.nodes) {
        for (const box of captionBoxes(node)) {
          for (const other of graph.nodes) {
            if (other.id === node.id) continue
            expect(boxHitsCircle(box, other), `${name}: ${node.id}'s caption and ${other.id}`).toBe(false)
          }
        }
      }
    }
  })

  it('keeps every caption, badge and sequence label off every edge', () => {
    for (const { name, graph } of cases()) {
      const samples = graph.edges.flatMap(edge => edgeSamples(edge).map(point => ({ edge: edge.id, point })))
      for (const label of labelsOf(graph)) {
        for (const sample of samples) {
          expect(boxHolds(label.box, sample.point), `${name}: ${label.name} crosses ${sample.edge}`).toBe(false)
        }
      }
    }
  })

  it('never overlaps two labels', () => {
    for (const { name, graph } of cases()) {
      const labels = labelsOf(graph)
      for (let left = 0; left < labels.length; left += 1) {
        for (let right = left + 1; right < labels.length; right += 1) {
          // A node's own two caption lines sit as one text block.
          if (labels[left]!.owner === labels[right]!.owner) continue
          expect(
            boxesOverlap(labels[left]!.box, labels[right]!.box),
            `${name}: ${labels[left]!.name} and ${labels[right]!.name}`,
          ).toBe(false)
        }
      }
    }
  })

  it('keeps badges off their own caption and off the corridor', () => {
    const swarm = waitingSwarmOf(5)
    const graph = hiveLayout({ coordinator: swarm.coordinator, members: swarm.members, posts: spokePosts(5) })
    const group = graph.nodes.find(node => node.kind === 'group')!
    expect(group.posts).toBe(0)
    // The group's badge is only drawn with posts, so give it one for the check.
    const withBadge = { ...group, posts: 5 }
    const badge = badgeBox(withBadge)!
    for (const caption of captionBoxes(group)) {
      expect(boxesOverlap(badge, caption)).toBe(false)
    }
    for (const edge of graph.edges) {
      expect(edgeSamples(edge).some(point => boxHolds(badge, point))).toBe(false)
    }
  })

  it('puts the newest sequence label beside its edge, not on it', () => {
    const swarm = waitingSwarmOf(1)
    const graph = hiveLayout({
      coordinator: swarm.coordinator,
      members: swarm.members,
      posts: [postView({ seq: 14, from: 'lead', to: ['m0'], time: 1_000 })],
    })
    const edge = graph.edges[0]!
    const box = seqBox(edge)
    expect(box).not.toBeNull()
    // Off the curve by the layout's gap, and clear of the coordinator's caption.
    expect(edgeSamples(edge).some(point => boxHolds(box!, point))).toBe(false)
    for (const node of graph.nodes) {
      for (const caption of captionBoxes(node)) expect(boxesOverlap(box!, caption)).toBe(false)
    }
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
