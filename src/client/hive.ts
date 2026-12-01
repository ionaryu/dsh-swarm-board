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
/**
 * Smallest ring the layout may place a node on.
 *
 * A ring node's label hangs below it, toward the coordinator, so the ring has to
 * clear the coordinator's circle plus that label, not just its radius: a single
 * ring node at a tighter radius put its caption on the coordinator's badge and
 * left the only edge as a hidden stub.
 */
export const HIVE_MIN_RING = 104
/** Ring radius for the first node; it grows from here with the roster. */
export const HIVE_FIRST_RING = HIVE_MIN_RING
/** Added to the ring radius per ring node, so a full ring keeps its gaps. */
export const HIVE_RING_STEP = 4
/** Ring node count past which the ring stops growing. */
export const HIVE_MAX_RING = 8
/** Largest ring the viewbox can hold with every label inside it. */
export const HIVE_MAX_RING_RADIUS = 108
/** Node id of the collapsed waiting group; never a member name. */
export const GROUP_ID = '__waiting'
/** Fewest never-posted members that collapse into one group node. */
export const GROUP_MIN = 3

/** Which way an edge runs relative to the coordinator. */
export type HiveDirection = 'out' | 'in' | 'peer'

/** The waiting group a collapsed hive draws in place of its members. */
export interface HiveGroup {
  readonly members: readonly SnapshotMember[]
  readonly size: number
  /** How many of each role are in the group, most common first. */
  readonly roles: ReadonlyArray<{ readonly role: SnapshotMember['role'], readonly count: number }>
}

/** One node before its caption and badge are placed. */
type UnmeasuredNode = Omit<HiveNode, 'labelChars' | 'labelSide' | 'badge'>

/** One participant in the hive. */
export interface HiveNode {
  /** Board name, which is also the edge endpoint id. */
  readonly id: string
  readonly kind: 'coordinator' | 'member' | 'group'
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
  /** The members collapsed into this node, when it is a group. */
  readonly group: HiveGroup | null
  /**
   * Which side of the circle its caption hangs on.
   *
   * A caption always leaves the ring outward: an upper node's caption sits above
   * it, a lower node's below it, so the corridor between the node and the centre
   * — where every edge runs — stays clear.
   */
  readonly labelSide: 'above' | 'below' | 'inside'
  /** Where the post-count badge sits, relative to the node centre. */
  readonly badge: { readonly x: number, readonly y: number }
  /**
   * Characters the subtitle may use before it would reach another node.
   *
   * A caption hangs under its node, so on a crowded ring it has less room than
   * on a small one; the view clips to this budget and keeps the whole line as
   * the tooltip.
   */
  readonly labelChars: number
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
  /** How this edge is painted. */
  readonly style: EdgeStyle
  /** Length of the drawn curve, for the draw-in animation. */
  readonly length: number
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
  /** Where the newest-post label sits, or null when the edge is too short to host one. */
  readonly labelX: number | null
  readonly labelY: number | null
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
  /** Members collapsed into the waiting group, or 0 when nothing is grouped. */
  readonly grouped: number
  /** The group the hive drew, when a group node is present. */
  readonly group: HiveGroup | null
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
  /** Draw every member individually instead of collapsing the waiting ones. */
  readonly expanded?: boolean
}

/** Round to a tenth, so a path string is stable and readable. */
function round(value: number): number {
  return Math.round(value * 10) / 10
}

/** Stroke width for one pair, in three steps. */
export function edgeWidth(count: number): number {
  if (count >= 4) return 2.5
  if (count >= 2) return 2
  return 1.5
}

/** Which paint one edge uses; the stylesheet owns the colour each one resolves to. */
export type EdgeTone = 'accent' | 'back' | 'peer' | 'warn' | 'grey'

/** How one edge is painted. */
export interface EdgeStyle {
  /** Colour family; the stylesheet maps it to a theme token. */
  readonly tone: EdgeTone
  /** Stroke width, by how many posts crossed the pair. */
  readonly width: number
  /** Stroke opacity; the only light one is the dashed waiting edge. */
  readonly opacity: number
  /** `none` draws a solid line; `waiting` draws the dashed one. */
  readonly dash: 'none' | 'waiting'
  /** The newest edge carries the flowing dash. */
  readonly animated: boolean
}

/** Solid edges stay clearly visible; a waiting edge is the one muted line. */
export const EDGE_OPACITY = 0.8
/** A failed delivery reads at full strength. */
export const EDGE_OPACITY_FAILED = 0.9
/** The dashed waiting edge is muted, but never invisible. */
export const EDGE_OPACITY_WAITING = 0.35

/**
 * The paint contract of one edge.
 *
 * Kept pure and separate from the stylesheet so a test can catch an edge that
 * would render invisible: a solid edge never takes the muted waiting tone, and
 * only the newest and waiting edges carry a dash.
 * @param input - direction, failure, waiting and weight of one pair.
 * @returns its tone, width, opacity, dash and whether it animates.
 */
export function edgeStyle(input: {
  readonly direction: HiveDirection
  readonly failed: boolean
  readonly waiting: boolean
  readonly count: number
  readonly newest: boolean
}): EdgeStyle {
  const width = edgeWidth(input.count)
  const dash = input.waiting ? 'waiting' : 'none'
  if (input.failed) {
    return { tone: 'warn', width, opacity: EDGE_OPACITY_FAILED, dash, animated: input.newest }
  }
  if (input.waiting) {
    return { tone: 'grey', width, opacity: EDGE_OPACITY_WAITING, dash, animated: input.newest }
  }
  const tone: EdgeTone = input.direction === 'out' ? 'accent' : input.direction === 'in' ? 'back' : 'peer'
  return { tone, width, opacity: EDGE_OPACITY, dash, animated: input.newest }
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
  // A member that never posted and is not working is waiting; three or more of
  // them collapse into one node, unless the user expanded the group. A member
  // that starts running leaves this set on its own, which pops it out.
  const waiting = live.filter(member => member.posts.count === 0 && member.state !== 'running')
  const grouped = input.expanded === true || waiting.length < GROUP_MIN ? [] : waiting
  const groupedIds = new Set(grouped.map(member => member.name))
  const ringed = live.filter(member => !groupedIds.has(member.name))
  const group = grouped.length === 0
    ? null
    : {
      members: grouped,
      size: grouped.length,
      roles: roleCounts(grouped),
    }
  const slots = ringed.length + (group === null ? 0 : 1)
  const ring = Math.min(
    HIVE_MIN_RING + Math.max(slots - 1, 0) * HIVE_RING_STEP,
    HIVE_MAX_RING_RADIUS,
  )

  const coordinator: UnmeasuredNode = {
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
    group: null,
  }
  const nodes: UnmeasuredNode[] = [coordinator]
  const angleOf = (index: number): number => -Math.PI / 2 + (index * 2 * Math.PI) / Math.max(slots, 1)
  ringed.forEach((member, index) => {
    // Start at the top and go clockwise, so one member is always directly above
    // the coordinator and the layout reads the same on every render.
    const angle = angleOf(index)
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
      group: null,
    })
  })
  if (group !== null) {
    const angle = angleOf(ringed.length)
    nodes.push({
      id: GROUP_ID,
      kind: 'group',
      name: GROUP_ID,
      state: 'waiting',
      posts: 0,
      x: round(centerX + ring * Math.cos(angle)),
      y: round(centerY + ring * Math.sin(angle)),
      radius: HIVE_NODE_RADIUS,
      avatarSize: 28,
      role: null,
      member: null,
      group,
    })
  }

  const withBudget = nodes.map(node => {
    // Everything off the centre's horizontal line captions away from it; the hub
    // has no outward side, and every edge starts at its rim, so its caption sits
    // inside its own circle.
    const labelSide = node.kind === 'coordinator'
      ? 'inside' as const
      : node.y < centerY ? 'above' as const : 'below' as const
    const placement = { ...node, labelSide }
    return {
      ...placement,
      labelChars: node.kind === 'coordinator'
        ? HUB_CAPTION_CHARS
        : labelCharsFor(placement, nodes.map(other => ({ ...other, labelSide }))),
      badge: badgeAt(placement, centerX, centerY),
    }
  })
  const byId = new Map(withBudget.map(node => [node.id, node]))
  const pairs = aggregate(input.posts, withBudget, groupedIds)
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
    const direction: HiveDirection = pair.from === coordinator.id
      ? 'out'
      : pair.to === coordinator.id ? 'in' : 'peer'
    // A peer edge would otherwise pass straight through the hub, whose caption
    // lives inside its circle; it arcs wide enough to clear it.
    const geometry = curveBetween(from, to, pair.from <= pair.to ? 1 : -1, direction === 'peer')
    const label = pair.newestSeq === newestSeq && (direction !== 'peer' || geometry.length >= EDGE_LABEL_MIN_LENGTH)
      ? edgeLabelAt(geometry, centerX, centerY)
      : null

    // Waiting describes this aggregate, not the member's own record: an edge
    // that carries posts is involvement, even when the recipient never posted
    // (a group of waiting members is addressed by the coordinator all the time).
    const waiting = pair.count === 0
    const newest = newestSeq !== null && pair.newestSeq === newestSeq
    const style = edgeStyle({ direction, failed: pair.reason !== null, waiting, count: pair.count, newest })
    edges.push({
      id: `${pair.from}->${pair.to}`,
      from: pair.from,
      to: pair.to,
      direction,
      count: pair.count,
      width: style.width,
      style,
      length: geometry.length,
      path: geometry.path,
      newest,
      seq: pair.newestSeq,
      failed: pair.reason !== null,
      reason: pair.reason,
      waiting,
      // Beside the curve, never on it: the label turns ninety degrees off the
      // edge's direction, on the side away from the hub, and then far enough
      // from the hub that no caption inside it can reach.
      labelX: label?.x ?? null,
      labelY: label?.y ?? null,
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
    grouped: grouped.length,
    group,
    nodes: withBudget,
    edges,
    newestSeq,
    span: Math.max(0, span),
  }
}

/** Widest a caption may get, in characters. */
export const SUBTITLE_MAX_CHARS = 18
/** Narrowest a caption may get, in characters; below this it is omitted. */
export const SUBTITLE_MIN_CHARS = 0
/** Horizontal room one character takes at the caption's size, in viewbox units. */
const CHAR_WIDTH = 5.8

/**
 * Caption character budget inside the coordinator's circle.
 *
 * Every edge starts at the hub's rim, so a hub caption cannot hang outside it
 * without sitting in some spoke's corridor; it lives inside the disc instead.
 */
export const HUB_CAPTION_CHARS = 7

/** How far a caption sits from its circle's edge, in viewbox units. */
const CAPTION_OFFSET = 10
/** Line height between a caption's title and its subtitle. */
const CAPTION_LINE = 13
/** How far outside the circle a badge's centre sits. */
const BADGE_GAP = 10

/**
 * Where a node's badge sits.
 *
 * A ring node's badge goes outward, sixty degrees off its outward radial, so it
 * is neither on the corridor toward the centre nor in the caption's band. The
 * coordinator has no outward side and every edge starts at its rim, so its badge
 * sits inside its own circle, where no stroke can reach it.
 * @param node - the node, already given its caption side.
 * @param centerX - the ring centre.
 * @param centerY - the ring centre.
 * @returns the badge centre, relative to the node.
 */
function badgeAt(
  node: UnmeasuredNode & { readonly labelSide: 'above' | 'below' | 'inside' },
  centerX: number,
  centerY: number,
): { x: number, y: number } {
  if (node.kind === 'coordinator') return { x: round(node.radius * 0.6), y: round(-node.radius * 0.6) }
  const outward = Math.atan2(node.y - centerY, node.x - centerX)
  // The caption occupies the outward side, so the badge turns off it.
  const angle = outward + (node.labelSide === 'above' ? -1 : 1) * (Math.PI / 3)
  const distance = node.radius + BADGE_GAP
  return {
    x: round(Math.cos(angle) * distance),
    y: round(Math.sin(angle) * distance),
  }
}

/**
 * The vertical band one node's caption occupies, relative to its centre.
 * @param node - the node with its caption side.
 * @returns the band's top and bottom offsets.
 */
function captionBand(node: UnmeasuredNode & { readonly labelSide: 'above' | 'below' | 'inside' }): { top: number, bottom: number } {
  const near = node.radius + CAPTION_OFFSET
  const far = near + CAPTION_LINE
  if (node.labelSide === 'inside') return { top: -2, bottom: 19 }
  return node.labelSide === 'above'
    ? { top: -far - 8, bottom: -near + 2 }
    : { top: near - 8, bottom: far + 2 }
}

/**
 * How many characters a node's caption may use before it would touch another
 * node's circle.
 *
 * The caption band runs from the title's top to the subtitle's descender. A
 * node only constrains it when that circle reaches the band, and then only in
 * the horizontal direction, so a caption under a top node is not limited by the
 * coordinator below it.
 * @param node - the node whose caption is measured.
 * @param others - every node, including this one.
 * @returns the character budget, between the two bounds.
 */
function labelCharsFor(
  node: UnmeasuredNode & { readonly labelSide: 'above' | 'below' | 'inside' },
  others: ReadonlyArray<UnmeasuredNode & { readonly labelSide: 'above' | 'below' | 'inside' }>,
): number {
  const band = captionBand(node)
  const bandTop = band.top
  const bandBottom = band.bottom
  let half = Number.POSITIVE_INFINITY
  for (const other of others) {
    if (other.id === node.id) continue
    const dy = other.y - node.y
    const radius = other.radius + 5
    // Two captions on the same line share the space between their nodes.
    const otherBand = captionBand(other)
    const bandOverlap = !(other.y + otherBand.bottom < node.y + bandTop || other.y + otherBand.top > node.y + bandBottom)
    if (bandOverlap) half = Math.min(half, Math.abs(other.x - node.x) / 2 - 3)
    if (dy + radius < bandTop || dy - radius > bandBottom) continue
    // Vertical distance from that circle's centre to the caption band.
    const gap = dy < bandTop ? bandTop - dy : dy - bandBottom
    const reach = Math.sqrt(Math.max(0, radius * radius - gap * gap))
    half = Math.min(half, Math.abs(other.x - node.x) - reach - 4)
  }
  const budget = half === Number.POSITIVE_INFINITY ? SUBTITLE_MAX_CHARS : Math.floor((half * 2) / CHAR_WIDTH)
  if (budget < 6) return 0
  return Math.min(SUBTITLE_MAX_CHARS, budget)
}

/**
 * Where the newest-edge sequence label goes.
 *
 * The label sits beside the curve, never on it, and never inside the hub's
 * caption: the offset direction is chosen away from the centre, then pushed out
 * until it clears the hub's disc.
 * @param curve - the edge's geometry.
 * @param centerX - the ring centre.
 * @param centerY - the ring centre.
 * @returns the label position.
 */
function edgeLabelAt(curve: Curve, centerX: number, centerY: number): { x: number, y: number } {
  // The side farther from the hub: a peer edge can wrap around the hub, and a
  // label on the wrapped side would land inside its circle.
  const at = (sign: number): number => Math.hypot(
    curve.labelX + curve.normalX * EDGE_LABEL_GAP * sign - centerX,
    curve.labelY + curve.normalY * EDGE_LABEL_GAP * sign - centerY,
  )
  const sign = at(1) >= at(-1) ? 1 : -1
  let x = curve.labelX + curve.normalX * EDGE_LABEL_GAP * sign
  let y = curve.labelY + curve.normalY * EDGE_LABEL_GAP * sign
  // Away from the hub when the first spot is still inside its reach, and only
  // while that keeps moving outward: pushing blindly could cross the curve.
  for (let step = 0; step < 3 && Math.hypot(x - centerX, y - centerY) < 82; step += 1) {
    const nextX = x + curve.normalX * EDGE_LABEL_GAP * sign
    const nextY = y + curve.normalY * EDGE_LABEL_GAP * sign
    if (Math.hypot(nextX - centerX, nextY - centerY) <= Math.hypot(x - centerX, y - centerY)) break
    x = nextX
    y = nextY
  }
  return { x: round(x), y: round(y) }
}

/**
 * Count the roles in one group, most common first.
 * @param members - the grouped members.
 * @returns one entry per role present.
 */
function roleCounts(
  members: readonly SnapshotMember[],
): ReadonlyArray<{ readonly role: SnapshotMember['role'], readonly count: number }> {
  const counts = new Map<SnapshotMember['role'], number>()
  for (const member of members) counts.set(member.role, (counts.get(member.role) ?? 0) + 1)
  return [...counts.entries()]
    .map(([role, count]) => ({ role, count }))
    .sort((left, right) => right.count - left.count || left.role.localeCompare(right.role))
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
 *
 * A recipient inside the waiting group is drawn on the group node, so every post
 * to a grouped member becomes part of that sender's edge to the group.
 * @param posts - drawable posts in board order.
 * @param nodes - every node, used to keep only known endpoints.
 * @param groupedIds - members drawn on the group node instead of themselves.
 * @returns the pairs in first-occurrence order.
 */
function aggregate(
  posts: readonly SnapshotPost[],
  nodes: readonly HiveNode[],
  groupedIds: ReadonlySet<string>,
): ReadonlyMap<string, PairAggregate> {
  const known = new Set(nodes.map(node => node.id))
  const endpoint = (name: string): string => (groupedIds.has(name) ? GROUP_ID : name)
  const pairs = new Map<string, PairAggregate>()
  for (const post of posts) {
    const sender = endpoint(post.from)
    // A notice is not a post, and a sender with no node (a removed member) is
    // not drawn.
    if (post.notice === true || !known.has(sender)) continue
    for (const recipient of post.to) {
      const target = endpoint(recipient)
      // A self-addressed post is not an edge, and an unknown endpoint was never
      // a node.
      if (target === sender || !known.has(target)) continue
      const key = `${sender}->${target}`
      const failure = post.delivery.find(entry => entry.name === recipient && entry.outcome === 'failed')
      const reason = failure === undefined
        ? undefined
        : failure.code === undefined ? failure.reason ?? 'failed' : `${failure.code}: ${failure.reason ?? 'failed'}`
      const current = pairs.get(key)
      if (current === undefined) {
        pairs.set(key, {
          from: sender,
          to: target,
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

/** How far the newest-edge label sits off its curve, in viewbox units. */
const EDGE_LABEL_GAP = 20
/** Below this curve length a peer edge has no room for the label beside it. */
const EDGE_LABEL_MIN_LENGTH = 70

/** A quadratic curve and its midpoint. */
interface Curve {
  readonly path: string
  readonly labelX: number
  readonly labelY: number
  /** Unit normal of the curve's direction, for the label's offset. */
  readonly normalX: number
  readonly normalY: number
  /** Which side the curve bulges toward, along that normal. */
  readonly bulge: number
  /** Length of the chord the curve spans, used by the draw-in animation. */
  readonly length: number
}

/**
 * Curve between two node rims, bent to one side.
 * @param from - the source node.
 * @param to - the target node.
 * @param side - which way to bend; opposite for the reverse pair, so both read.
 * @returns the path and the label point.
 */
function curveBetween(from: HiveNode, to: HiveNode, side: number, aroundHub: boolean): Curve {
  const dx = to.x - from.x
  const dy = to.y - from.y
  const length = Math.hypot(dx, dy)
  /* istanbul ignore next -- two distinct nodes are never at the same point */
  if (length === 0) {
    return {
      path: `M ${String(from.x)} ${String(from.y)}`,
      labelX: from.x,
      labelY: from.y,
      length: 0,
      normalX: 0,
      normalY: -1,
      bulge: 0,
    }
  }
  const ux = dx / length
  const uy = dy / length
  const startX = from.x + ux * (from.radius + 4)
  const startY = from.y + uy * (from.radius + 4)
  const endX = to.x - ux * (to.radius + 4)
  const endY = to.y - uy * (to.radius + 4)
  const bend = (aroundHub ? Math.min(96, length * 0.36) : Math.min(46, length * 0.16)) * side
  const controlX = (startX + endX) / 2 - uy * bend
  const controlY = (startY + endY) / 2 + ux * bend
  return {
    path: `M ${String(round(startX))} ${String(round(startY))} Q ${String(round(controlX))} ${String(round(controlY))} ${String(round(endX))} ${String(round(endY))}`,
    // Quadratic midpoint: the point at t = 0.5.
    labelX: (startX + 2 * controlX + endX) / 4,
    labelY: (startY + 2 * controlY + endY) / 4,
    length: Math.hypot(endX - startX, endY - startY),
    normalX: -uy,
    normalY: ux,
    bulge: bend,
  }
}
