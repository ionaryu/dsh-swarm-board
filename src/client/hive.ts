/**
 * The hive: a deterministic node-link view of the swarm.
 *
 * Every position is a function of the payload, so the same swarm always draws
 * the same graph and a test can assert exact coordinates. Nothing simulates
 * forces: the coordinator sits at the centre and the live members sit on one
 * ring at equal angles, starting at the top. Edges aggregate the posts that
 * actually happened — one per ordered pair of participants — so the drawing
 * states what the board recorded and nothing else.
 * @module dsh-swarm-board/client/hive
 */

import type { SnapshotMember, SnapshotPost, SnapshotSwarm } from '../snapshot-types.ts'

/** Viewbox the hive is drawn in; the SVG scales it to the panel width. */
export const HIVE_WIDTH = 640
/** Height of that viewbox, enough for the widest ring plus its labels. */
export const HIVE_HEIGHT = 360
/** Horizontal centre of the viewbox. */
export const HIVE_CENTER_X = 320
/** Vertical centre of the viewbox, leaving room for the labels below the ring. */
export const HIVE_CENTER_Y = 172
/** Radius of one member node in viewbox units. */
export const HIVE_NODE_RADIUS = 26
/** Radius of the coordinator node, which reads as the bigger centre. */
export const HIVE_COORDINATOR_RADIUS = 30
/** Ring radius for one member; it grows with the roster up to the cap. */
export const HIVE_FIRST_RING = 84
/** Added to the ring radius per member, so a full ring still has gaps. */
export const HIVE_RING_STEP = 6
/** Member count past which the ring stops growing. */
export const HIVE_MAX_RING = 8

/** Which way an edge runs relative to the coordinator. */
export type HiveDirection = 'out' | 'in' | 'peer'

/** One participant in the hive. */
export interface HiveNode {
  /** Board name, which is also the edge endpoint id. */
  readonly id: string
  readonly kind: 'coordinator' | 'member'
  readonly name: string
  /** `running` animates its ring; `waiting` draws a muted one. */
  readonly state: 'running' | 'waiting'
  /** Posts this participant sent, from the payload's own stats. */
  readonly posts: number
  readonly x: number
  readonly y: number
  readonly radius: number
  /** Pixel size of the avatar drawn inside the node. */
  readonly avatarSize: number
  /** Role of a member node; the coordinator has none. */
  readonly role: string | null
  /** The member this node stands for, or null for the coordinator. */
  readonly member: SnapshotMember | null
}

/** One aggregated directed pair: every post from `from` to `to`. */
export interface HiveEdge {
  readonly id: string
  readonly from: string
  readonly to: string
  readonly direction: HiveDirection
  /** Posts between this ordered pair. */
  readonly count: number
  /** Stroke width, one of three steps. */
  readonly width: number
  /** Quadratic path between the two node rims. */
  readonly path: string
  /** The newest post on this edge is the newest post of the board. */
  readonly newest: boolean
  /** That post's sequence, for the label. */
  readonly seq: number | null
  /** At least one post on this edge failed to reach its recipient. */
  readonly failed: boolean
  /** Why the newest failure happened, for the tooltip. */
  readonly reason: string | null
  /** The recipient never posted, so the edge reads as waiting. */
  readonly waiting: boolean
  /** Where the newest-post label sits on the curve. */
  readonly labelX: number
  readonly labelY: number
}

/** The whole drawing. */
export interface HiveGraph {
  readonly width: number
  readonly height: number
  readonly centerX: number
  readonly centerY: number
  /** Ring radius the members were placed on. */
  readonly ring: number
  /** Live members drawn, which is what the ring size followed. */
  readonly members: number
  readonly nodes: readonly HiveNode[]
  readonly edges: readonly HiveEdge[]
  readonly newestSeq: number | null
  /** How long the board's posts span, in milliseconds. */
  readonly span: number
}

/** Inputs the hive draws from, all already on the snapshot. */
export interface HiveInput {
  readonly coordinator: SnapshotSwarm['coordinator']
  readonly members: readonly SnapshotMember[]
  readonly posts: readonly SnapshotPost[]
  readonly width?: number
  readonly height?: number
}

/** Round to a tenth, so a path string is stable and readable. */
function round(value: number): number {
  return Math.round(value * 10) / 10
}

/** Stroke width for one pair, in three steps. */
export function edgeWidth(count: number): number {
  if (count >= 4) return 3
  if (count >= 2) return 2
  return 1.25
}

/**
 * Lay the swarm out as a hive.
 * @param input - coordinator, live-or-not members, posts and the viewbox size.
 * @returns nodes with exact positions and the aggregated edges.
 */
export function hiveLayout(input: HiveInput): HiveGraph {
  const width = input.width ?? HIVE_WIDTH
  const height = input.height ?? HIVE_HEIGHT
  const centerX = width / 2
  const centerY = HIVE_CENTER_Y * (height / HIVE_HEIGHT)
  // Removed members are gone from the team, so they are not drawn.
  const live = input.members.filter(member => member.state !== 'killed')
  const ring = HIVE_FIRST_RING + Math.min(live.length, HIVE_MAX_RING) * HIVE_RING_STEP

  const coordinator: HiveNode = {
    id: input.coordinator.name,
    kind: 'coordinator',
    name: input.coordinator.name,
    state: input.coordinator.activity === 'running' ? 'running' : 'waiting',
    posts: input.coordinator.posts.count,
    x: round(centerX),
    y: round(centerY),
    radius: HIVE_COORDINATOR_RADIUS,
    avatarSize: 32,
    role: null,
    member: null,
  }
  const nodes: HiveNode[] = [coordinator]
  live.forEach((member, index) => {
    // Start at the top and go clockwise, so one member is always directly above
    // the coordinator and the layout reads the same on every render.
    const angle = -Math.PI / 2 + (index * 2 * Math.PI) / Math.max(live.length, 1)
    nodes.push({
      id: member.name,
      kind: 'member',
      name: member.name,
      state: member.state === 'running' ? 'running' : 'waiting',
      posts: member.posts.count,
      x: round(centerX + ring * Math.cos(angle)),
      y: round(centerY + ring * Math.sin(angle)),
      radius: HIVE_NODE_RADIUS,
      avatarSize: 28,
      role: member.role,
      member,
    })
  })

  const byId = new Map(nodes.map(node => [node.id, node]))
  const pairs = aggregate(input.posts, nodes)
  const edges: HiveEdge[] = []
  let newestSeq: number | null = null
  for (const post of input.posts) {
    if (post.notice) continue
    if (newestSeq === null || post.seq > newestSeq) newestSeq = post.seq
  }
  for (const pair of pairs.values()) {
    const from = byId.get(pair.from)
    const to = byId.get(pair.to)
    /* istanbul ignore next -- the aggregation only records known endpoints */
    if (from === undefined || to === undefined) continue
    const geometry = curveBetween(from, to, pair.from <= pair.to ? 1 : -1)
    const direction: HiveDirection = pair.from === coordinator.id
      ? 'out'
      : pair.to === coordinator.id ? 'in' : 'peer'
    const target = byId.get(pair.to)
    const waiting = direction !== 'in' && (target?.posts ?? 0) === 0
    edges.push({
      id: `${pair.from}->${pair.to}`,
      from: pair.from,
      to: pair.to,
      direction,
      count: pair.count,
      width: edgeWidth(pair.count),
      path: geometry.path,
      newest: newestSeq !== null && pair.newestSeq === newestSeq,
      seq: pair.newestSeq,
      failed: pair.reason !== null,
      reason: pair.reason,
      waiting,
      labelX: round(geometry.labelX),
      labelY: round(geometry.labelY),
    })
  }

  const span = input.posts.length === 0
    ? 0
    : input.posts[input.posts.length - 1]!.time - input.posts[0]!.time
  return {
    width,
    height,
    centerX: round(centerX),
    centerY: round(centerY),
    ring,
    members: live.length,
    nodes,
    edges,
    newestSeq,
    span: Math.max(0, span),
  }
}

/** One aggregated ordered pair. */
interface PairAggregate {
  readonly from: string
  readonly to: string
  readonly count: number
  /** Newest post sequence on this pair. */
  readonly newestSeq: number | null
  /** Reason of the newest failed delivery to `to`, when there was one. */
  readonly reason: string | null
}

/**
 * Aggregate posts into ordered pairs.
 * @param posts - drawable posts in board order.
 * @param nodes - every node, used to keep only known recipients.
 * @returns the pairs in first-occurrence order.
 */
function aggregate(
  posts: readonly SnapshotPost[],
  nodes: readonly HiveNode[],
): ReadonlyMap<string, PairAggregate> {
  const known = new Set(nodes.map(node => node.id))
  const pairs = new Map<string, PairAggregate>()
  for (const post of posts) {
    // A notice is not a post, and a sender with no node (a removed member) is
    // not drawn.
    if (post.notice === true || !known.has(post.from)) continue
    for (const recipient of post.to) {
      // A self-addressed post is not an edge, and an unknown recipient was
      // never a node.
      if (recipient === post.from || !known.has(recipient)) continue
      const key = `${post.from}->${recipient}`
      const failure = post.delivery.find(entry => entry.name === recipient && entry.outcome === 'failed')
      const reason = failure === undefined
        ? undefined
        : failure.code === undefined ? failure.reason ?? 'failed' : `${failure.code}: ${failure.reason ?? 'failed'}`
      const current = pairs.get(key)
      if (current === undefined) {
        pairs.set(key, {
          from: post.from,
          to: recipient,
          count: 1,
          newestSeq: post.seq,
          reason: reason ?? null,
        })
        continue
      }
      pairs.set(key, {
        from: current.from,
        to: current.to,
        count: current.count + 1,
        newestSeq: Math.max(current.newestSeq ?? post.seq, post.seq),
        // Keep the newest failure's reason: a later delivered post does not
        // erase an earlier failure, but a later failure is the current one.
        reason: reason ?? current.reason,
      })
    }
  }
  return pairs
}

/** A quadratic curve and its midpoint. */
interface Curve {
  readonly path: string
  readonly labelX: number
  readonly labelY: number
}

/**
 * Curve between two node rims, bent to one side.
 * @param from - the source node.
 * @param to - the target node.
 * @param side - which way to bend; opposite for the reverse pair, so both read.
 * @returns the path and the label point.
 */
function curveBetween(from: HiveNode, to: HiveNode, side: number): Curve {
  const dx = to.x - from.x
  const dy = to.y - from.y
  const length = Math.hypot(dx, dy)
  /* istanbul ignore next -- two distinct nodes are never at the same point */
  if (length === 0) return { path: `M ${String(from.x)} ${String(from.y)}`, labelX: from.x, labelY: from.y }
  const ux = dx / length
  const uy = dy / length
  const startX = from.x + ux * (from.radius + 4)
  const startY = from.y + uy * (from.radius + 4)
  const endX = to.x - ux * (to.radius + 4)
  const endY = to.y - uy * (to.radius + 4)
  const bend = Math.min(46, length * 0.16) * side
  const controlX = (startX + endX) / 2 - uy * bend
  const controlY = (startY + endY) / 2 + ux * bend
  return {
    path: `M ${String(round(startX))} ${String(round(startY))} Q ${String(round(controlX))} ${String(round(controlY))} ${String(round(endX))} ${String(round(endY))}`,
    // Quadratic midpoint: the point at t = 0.5.
    labelX: (startX + 2 * controlX + endX) / 4,
    labelY: (startY + 2 * controlY + endY) / 4,
  }
}
