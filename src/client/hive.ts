/**
 * The hive graph's geometry: a pure layout of the swarm into nodes and edges.
 *
 * Every coordinate is a function of the payload alone, so the same swarm always
 * draws the same graph; the view only paints what this returns. Captions, badges
 * and the newest post's sequence label are placed here too, because their
 * positions have to stay clear of the circles and of every edge's corridor.
 */
import type {
  SnapshotMember,
  SnapshotPost,
  SnapshotRole,
  SnapshotSwarm,
} from '../snapshot-types.ts'

/** Width the layout is designed for, in viewbox units. */
export const HIVE_WIDTH = 640
/**
 * Height the layout is designed for, in viewbox units.
 *
 * A ring node's caption needs 57 units above it (and 59 below), so the taller box
 * is what lets the ring hold a 36-unit spoke between the rim of the hub and the
 * rim of a member without a caption leaving the drawing.
 */
export const HIVE_HEIGHT = 400
/** The centre the coordinator sits on. */
export const HIVE_CENTER_X = 320
export const HIVE_CENTER_Y = 200
/** Radius of a member (or group) circle. */
export const HIVE_NODE_RADIUS = 26
/** Radius of the coordinator node, which reads as the bigger centre. */
export const HIVE_COORDINATOR_RADIUS = 44
/** Avatar size inside the hub, and the band it owns at the top of the disc. */
export const HUB_AVATAR_SIZE = 22
/** Centre of the hub's avatar band, relative to the node centre. */
export const HUB_AVATAR_Y = -18
/** Baseline of the hub's name band. */
export const HUB_NAME_Y = 9
/** Baseline of the hub's subtitle band. */
export const HUB_SUBTITLE_Y = 22
/** Characters the hub's two caption lines may use inside its disc. */
export const HUB_NAME_CHARS = 13
export const HUB_CAPTION_CHARS = 12
/**
 * Smallest ring the layout may place a node on.
 *
 * A caption leaves its node outward, into the space beyond the ring, so the ring
 * has to clear the hub's circle plus that caption: a tighter ring put a single
 * waiting group's caption on the coordinator's badge and left the only edge as a
 * stub hidden under both circles.
 */
export const HIVE_MIN_RING = 114
/** Ring radius for the first node; it grows from here with the roster. */
export const HIVE_FIRST_RING = HIVE_MIN_RING
/** Added to the ring radius per ring node, so a full ring keeps its gaps. */
export const HIVE_RING_STEP = 4
/** Ring node count past which the ring stops growing. */
export const HIVE_MAX_RING = 8
/** Largest ring the viewbox can hold with a caption above the top node. */
/* istanbul ignore next -- documented bound, asserted by the geometry tests */
export const HIVE_MAX_RING_RADIUS = 126
/** Id of the node that stands in for the members collapsed into a group. */
export const GROUP_ID = '__waiting'
/** Members with no posts that are folded into the group, at least. */
export const GROUP_MIN = 3

/** Which way an edge points relative to the coordinator. */
export type HiveDirection = 'out' | 'in' | 'peer'

/** One of the palette entries an edge can paint with. */
export type HiveTone = 'accent' | 'back' | 'peer' | 'warn' | 'grey'

/** One member count rolled up into the group node. */
export interface HiveGroupRole {
  readonly role: SnapshotRole
  readonly count: number
}

/** The members collapsed into the group node. */
export interface HiveGroup {
  readonly members: readonly SnapshotMember[]
  readonly size: number
  readonly roles: readonly HiveGroupRole[]
}

/** Everything the view needs to paint one edge. */
export interface HiveEdgeStyle {
  readonly tone: HiveTone
  readonly width: number
  readonly opacity: number
  readonly dash: 'none' | 'waiting'
  readonly animated: boolean
}

/** One node before its caption budget is measured. */
type UnmeasuredNode = Omit<HiveNode, 'labelChars' | 'nameChars' | 'labelSide' | 'badge' | 'captionX' | 'captionAnchor'>

/** One participant in the hive. */
export interface HiveNode {
  readonly id: string
  readonly kind: 'coordinator' | 'member' | 'group'
  readonly name: string
  readonly state: 'running' | 'waiting'
  /** Posts this participant sent; the group reports none of its own. */
  readonly posts: number
  readonly x: number
  readonly y: number
  readonly radius: number
  /** Pixel size of the avatar drawn inside the node. */
  readonly avatarSize: number
  /** Characters the title may use before it would leave its band. */
  readonly nameChars: number
  readonly role: SnapshotRole | null
  readonly member: SnapshotMember | null
  /** The members collapsed into this node, when it is a group. */
  readonly group: HiveGroup | null
  /**
   * Which side of the circle its caption hangs on.
   *
   * A caption always leaves the ring outward: an upper node's caption sits above
   * it, a lower node's below it, so the corridor between the node and the centre
   * — where every edge runs — stays clear. The hub has no outward side, and every
   * edge starts at its rim, so its caption sits inside its own circle.
   */
  readonly labelSide: 'above' | 'below' | 'inside'
  /** Where the post-count badge sits, relative to the node centre. */
  readonly badge: { readonly x: number, readonly y: number }
  /** The x offset, from the node centre, both caption lines are anchored at. */
  readonly captionX: number
  /** How the caption lines are anchored at `captionX`. */
  readonly captionAnchor: 'start' | 'middle' | 'end'
  /**
   * Characters the subtitle may use before it would reach another node.
   *
   * Zero means the ring leaves no room, and the view omits the line rather than
   * writing it over a neighbour.
   */
  readonly labelChars: number
}

/** One post window rolled up into an edge. */
export interface HiveEdge {
  readonly id: string
  readonly from: string
  readonly to: string
  readonly direction: HiveDirection
  readonly count: number
  readonly width: number
  readonly style: HiveEdgeStyle
  readonly length: number
  readonly path: string
  readonly newest: boolean
  readonly seq: number | null
  readonly failed: boolean
  readonly reason: string | null
  /** The aggregate carries no posts at all, which is what a waiting edge means. */
  readonly waiting: boolean
  /**
   * Where the newest post's sequence label sits, or null when nothing on this
   * edge is newest or the curve is too short to host the label beside it.
   */
  readonly labelX: number | null
  readonly labelY: number | null
}

/** The whole graph. */
export interface HiveGraph {
  readonly width: number
  readonly height: number
  readonly centerX: number
  readonly centerY: number
  readonly ring: number
  /** Members drawn, including those inside the group node. */
  readonly members: number
  /** Members collapsed into the group node. */
  readonly grouped: number
  readonly group: HiveGroup | null
  readonly nodes: readonly HiveNode[]
  readonly edges: readonly HiveEdge[]
  readonly newestSeq: number | null
  /** Time between the oldest and newest post in the window. */
  readonly span: number
}

/** What the layout draws. */
export interface HiveInput {
  readonly coordinator: SnapshotSwarm['coordinator']
  readonly members: readonly SnapshotMember[]
  readonly posts: readonly SnapshotPost[]
  /** The user opened the group, so every member gets its own node. */
  readonly expanded?: boolean
  readonly width?: number
  readonly height?: number
}

/** Outer edge of a node's state ring, measured from the circle's radius. */
export const CAPTION_RIM = 6
/** Clear space between that rim and a caption's box. */
export const CAPTION_GAP = 6
/** How far a caption's box reaches above its baseline (rendered ascent). */
export const CAPTION_TEXT_TOP = 14
/** How far a caption's box reaches below its baseline (rendered descender). */
export const CAPTION_TEXT_BOTTOM = 3
/** Baseline-to-baseline distance inside one caption. */
export const CAPTION_LINE = 13

/** The caption bands of one node, in box space. */
export interface CaptionBands {
  /** Top and bottom of the title's box. */
  readonly title: { readonly top: number, readonly bottom: number }
  /** Top and bottom of the subtitle's box. */
  readonly subtitle: { readonly top: number, readonly bottom: number }
  /** Baseline of the title. */
  readonly name: number
  /** Baseline of the subtitle. */
  readonly subtitleBaseline: number
}

/**
 * The caption bands of one node, in box space.
 *
 * The first band starts a rim and a gap clear of the circle's *rendered* edge —
 * radius plus the state ring's stroke — so the title box never sits on the ring
 * no matter what the text's ascent is.
 * @param side - where the caption sits relative to its circle.
 * @param radius - the circle's radius, without its ring.
 * @returns the two bands and their baselines.
 */
export function captionBands(side: 'above' | 'below' | 'inside', radius: number): CaptionBands {
  if (side === 'inside') {
    return {
      title: { top: HUB_NAME_Y - CAPTION_TEXT_TOP, bottom: HUB_NAME_Y + CAPTION_TEXT_BOTTOM },
      subtitle: { top: HUB_SUBTITLE_Y - CAPTION_TEXT_TOP, bottom: HUB_SUBTITLE_Y + CAPTION_TEXT_BOTTOM },
      name: HUB_NAME_Y,
      subtitleBaseline: HUB_SUBTITLE_Y,
    }
  }
  const edge = radius + CAPTION_RIM + CAPTION_GAP
  const height = CAPTION_TEXT_TOP + CAPTION_TEXT_BOTTOM
  if (side === 'above') {
    // Title on top, so its baseline is the farther one.
    const subtitleBottom = -edge
    const subtitleBaseline = subtitleBottom - CAPTION_TEXT_BOTTOM
    const titleBaseline = subtitleBaseline - CAPTION_LINE
    return {
      title: { top: titleBaseline - CAPTION_TEXT_TOP, bottom: titleBaseline + CAPTION_TEXT_BOTTOM },
      subtitle: { top: subtitleBottom - height, bottom: subtitleBottom },
      name: titleBaseline,
      subtitleBaseline,
    }
  }
  const titleTop = edge
  const name = titleTop + CAPTION_TEXT_TOP
  const subtitleBaseline = name + CAPTION_LINE
  return {
    title: { top: titleTop, bottom: titleTop + height },
    subtitle: { top: subtitleBaseline - CAPTION_TEXT_TOP, bottom: subtitleBaseline + CAPTION_TEXT_BOTTOM },
    name,
    subtitleBaseline,
  }
}

/** Which caption line a side's band holds first, from the outside inward. */
export interface CaptionBand {
  /** Baseline of the title line. */
  readonly name: number
  /** Baseline of the subtitle line. */
  readonly subtitle: number
}

/** Round to a tenth, so coordinates stay small in the DOM. */
function round(value: number): number {
  return Math.round(value * 10) / 10
}

/**
 * Stroke width for one edge's post count.
 * @param count - posts on the edge.
 * @returns the width, in viewbox units.
 */
export function edgeWidth(count: number): number {
  if (count >= 4) return 2.5
  if (count >= 2) return 2
  return 1.5
}

/** Opacity of an ordinary edge. */
export const EDGE_OPACITY = 0.8
/** Opacity of an edge whose delivery failed. */
export const EDGE_OPACITY_FAILED = 0.9
/** Opacity of an aggregate that carries no posts. */
export const EDGE_OPACITY_WAITING = 0.35

/** What one edge paints with. */
export interface EdgeStyleInput {
  readonly direction: HiveDirection
  readonly failed: boolean
  readonly waiting: boolean
  readonly count: number
  readonly newest: boolean
}

/**
 * Decide an edge's paint from its aggregate.
 *
 * Direction sets the tone, a failed delivery takes the warn tone, and a grey
 * dashed stroke is reserved for an aggregate with no posts at all — posts sent
 * to a member are involvement even when the member itself never posted.
 * @param input - the aggregate's facts.
 * @returns the paint the view maps onto tokens.
 */
export function edgeStyle(input: EdgeStyleInput): HiveEdgeStyle {
  const width = edgeWidth(input.count)
  const dash = input.waiting ? 'waiting' : 'none'
  if (input.failed) return { tone: 'warn', width, opacity: EDGE_OPACITY_FAILED, dash, animated: input.newest }
  if (input.waiting) return { tone: 'grey', width, opacity: EDGE_OPACITY_WAITING, dash, animated: input.newest }
  const tone = input.direction === 'out' ? 'accent' : input.direction === 'in' ? 'back' : 'peer'
  return { tone, width, opacity: EDGE_OPACITY, dash, animated: input.newest }
}

/**
 * Baseline of each caption line for one caption side.
 *
 * The title always reads first and the subtitle second, whichever side the
 * caption hangs on: above a circle that means the title is the topmost line, so
 * it takes the farther baseline.
 * @param side - where the caption sits relative to its circle.
 * @param radius - the node's drawn radius.
 * @returns the two baselines, relative to the node centre.
 */
export function captionBaselines(side: 'above' | 'below' | 'inside', radius: number): CaptionBand {
  const bands = captionBands(side, radius)
  return { name: bands.name, subtitle: bands.subtitleBaseline }
}

/**
 * The two caption lines of one node, in viewbox units.
 * @param node - the node, with its caption side and budget.
 * @returns the title's box and the subtitle's box, or just the title when the
 * subtitle has no budget.
 */
export function captionBoxes(node: HiveNode): Array<{ x1: number, y1: number, x2: number, y2: number }> {
  const bands = captionBands(node.labelSide, node.radius)
  const line = (chars: number, band: { top: number, bottom: number }) => {
    const width = Math.max(36, chars * CHAR_WIDTH)
    const anchorX = node.x + node.captionX
    const x1 = node.captionAnchor === 'middle'
      ? anchorX - width / 2
      : node.captionAnchor === 'start' ? anchorX : anchorX - width
    return { x1, y1: node.y + band.top, x2: x1 + width, y2: node.y + band.bottom }
  }
  const title = node.kind === 'group' ? 9 : node.name.length + 1
  const boxes = [line(Math.min(title, node.nameChars), bands.title)]
  if (node.labelChars > 0) boxes.push(line(node.labelChars, bands.subtitle))
  return boxes
}

/**
 * Lay the swarm out as a hive: the coordinator at the centre, everyone else on
 * a ring around it, with the members that never posted folded into one node.
 * @param input - the swarm and the board window to draw.
 * @returns the graph the view paints.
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
    avatarSize: HUB_AVATAR_SIZE,
    role: null,
    member: null,
    group: null,
  }
  const nodes: UnmeasuredNode[] = [coordinator]
  /** Angle of the ring slot, straight up for the first one. */
  const angleOf = (index: number): number => -Math.PI / 2 + index * 2 * Math.PI / Math.max(slots, 1)
  ringed.forEach((member, index) => {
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

  const byId = new Map(nodes.map(node => [node.id, node]))
  const pairs = aggregate(input.posts, nodes, groupedIds)
  // Captions are placed against the edges they could cross, so the curves come
  // first: they depend only on the node positions.
  const curves = new Map<string, Curve>()
  for (const [key, pair] of pairs) {
    const from = byId.get(pair.from)
    const to = byId.get(pair.to)
    /* istanbul ignore next -- the aggregation only records known endpoints */
    if (from === undefined || to === undefined) continue
    const direction: HiveDirection = pair.from === coordinator.id
      ? 'out'
      : pair.to === coordinator.id ? 'in' : 'peer'
    curves.set(key, curveBetween(
      from,
      to,
      pair.from <= pair.to ? 1 : -1,
      direction === 'peer' ? { x: centerX, y: centerY } : undefined,
    ))
  }
  const edgeSamples = [...curves.values()].flatMap(curve => sampleCurve(curve))
  const placementOf = new Map<string, CaptionPlacement>()
  for (const node of nodes) {
    if (node.kind === 'coordinator') {
      placementOf.set(node.id, { labelSide: 'inside', labelChars: HUB_CAPTION_CHARS, captionX: 0, captionAnchor: 'middle' })
      continue
    }
    placementOf.set(node.id, chooseCaption(node, nodes, placementOf, edgeSamples, width, centerX, centerY))
  }
  const withPlacement = nodes.map(node => {
    const placement = placementOf.get(node.id) ?? {
      labelSide: 'below' as const,
      labelChars: 0,
      captionX: 0,
      captionAnchor: 'middle' as const,
    }
    const placed = { ...node, ...placement }
    return {
      ...placed,
      nameChars: node.kind === 'coordinator' ? HUB_NAME_CHARS : SUBTITLE_MAX_CHARS,
      badge: badgeAt(placed, centerX, centerY),
    }
  })
  const byPlaced = new Map(withPlacement.map(node => [node.id, node]))
  const edges: HiveEdge[] = []
  let newestSeq: number | null = null
  for (const post of input.posts) {
    if (post.notice) continue
    if (newestSeq === null || post.seq > newestSeq) newestSeq = post.seq
  }
  // One edge, not every edge that shares the newest post: a post to four
  // recipients produces four aggregates with the same seq, and only the first
  // recipient in the post's own order carries the flow and the label.
  const newestKey = pickNewestEdge(input.posts, newestSeq, pairs, groupedIds)
  for (const [key, pair] of pairs) {
    const from = byPlaced.get(pair.from)
    const to = byPlaced.get(pair.to)
    /* istanbul ignore next -- the aggregation only records known endpoints */
    if (from === undefined || to === undefined) continue
    const geometry = curves.get(key)
    /* istanbul ignore next -- every pair got a curve above */
    if (geometry === undefined) continue
    const direction: HiveDirection = pair.from === coordinator.id
      ? 'out'
      : pair.to === coordinator.id ? 'in' : 'peer'
    const isNewest = key === newestKey
    const label = isNewest && (direction !== 'peer' || geometry.length >= EDGE_LABEL_MIN_LENGTH)
      ? edgeLabelAt(geometry, centerX, centerY)
      : null
    // Waiting describes this aggregate, not the member's own record: an edge
    // that carries posts is involvement, even when the recipient never posted
    // (a group of waiting members is addressed by the coordinator all the time).
    const waiting = pair.count === 0
    const newest = isNewest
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
      labelX: label?.x ?? null,
      labelY: label?.y ?? null,
    })
  }
  const span = input.posts.length === 0
    ? 0
    : (input.posts[input.posts.length - 1]?.time ?? 0) - (input.posts[0]?.time ?? 0)
  return {
    width,
    height,
    centerX: round(centerX),
    centerY: round(centerY),
    ring,
    members: live.length,
    grouped: grouped.length,
    group,
    nodes: withPlacement,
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
/** How far outside the circle a badge's centre sits. */
const BADGE_GAP = 10

/**
 * Where a node's badge sits.
 *
 * A ring node's badge goes outward, sixty degrees off its outward radial, so it
 * is neither on the corridor toward the centre nor in the caption's band. The
 * coordinator has no outward side and every edge starts at its rim, so its badge
 * sits inside its own circle, off the caption's bands.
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
  if (node.kind === 'coordinator') {
    // Above the avatar band and to its right, so it touches no caption line, and
    // inside the ring stroke so the badge stays on the disc.
    return { x: round(node.radius * 0.55), y: round(-node.radius * 0.55) }
  }
  const outward = Math.atan2(node.y - centerY, node.x - centerX)
  // The badge sits tangentially, on the half of the circle the caption does not
  // own: above the circle for a caption below it, and the other way round. That
  // keeps it out of the caption's band without putting it in the corridor.
  const wanted = node.labelSide === 'above' ? 1 : -1
  const candidates = [outward + Math.PI / 2, outward - Math.PI / 2]
  const angle = candidates.find(candidate => Math.sign(round(Math.sin(candidate) * 10)) === wanted)
    ?? candidates[0]!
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
  const bands = captionBands(node.labelSide, node.radius)
  return {
    top: Math.min(bands.title.top, bands.subtitle.top),
    bottom: Math.max(bands.title.bottom, bands.subtitle.bottom),
  }
}

/** Sample points along a quadratic, which is what a reader sees. */
function sampleCurve(curve: Curve, steps = 24): HivePoint[] {
  const points: HivePoint[] = []
  for (let step = 0; step <= steps; step += 1) {
    const t = step / steps
    const u = 1 - t
    points.push({
      x: u * u * curve.start.x + 2 * u * t * curve.control.x + t * t * curve.end.x,
      y: u * u * curve.start.y + 2 * u * t * curve.control.y + t * t * curve.end.y,
    })
  }
  return points
}

/** One node's caption placement. */
interface CaptionPlacement {
  readonly labelSide: 'above' | 'below' | 'inside'
  readonly labelChars: number
  readonly captionX: number
  readonly captionAnchor: 'start' | 'middle' | 'end'
}

/** Characters a caption keeps when its full budget would touch something. */
const CAPTION_NARROW_CHARS = 8

/**
 * Choose a node's caption side, anchor and budget.
 *
 * The outward side is preferred — above for an upper node, below for a lower one
 * — and the other side is taken when the preferred one would put a caption on an
 * edge or on another node's circle. A node whose captions both collide keeps the
 * preferred side with whatever room it has.
 * @param node - the node to place.
 * @param nodes - every node.
 * @param chosen - sides already chosen, used when measuring against neighbours.
 * @param edgeSamples - the points every edge passes through.
 * @param centerX - the ring centre.
 * @param centerY - the ring centre.
 * @returns the side and the character budget.
 */
function chooseCaption(
  node: UnmeasuredNode,
  nodes: readonly UnmeasuredNode[],
  chosen: ReadonlyMap<string, CaptionPlacement>,
  edgeSamples: readonly HivePoint[],
  width: number,
  centerX: number,
  centerY: number,
): CaptionPlacement {
  const outward = node.y < centerY ? 'above' as const : 'below' as const
  const other = outward === 'above' ? 'below' as const : 'above' as const
  const measured = nodes.map(entry => ({
    ...entry,
    labelSide: chosen.get(entry.id)?.labelSide
      ?? (entry.kind === 'coordinator' ? 'inside' as const : entry.y < centerY ? 'above' as const : 'below' as const),
  }))
  // A left or right node hangs its caption off that side, starting beyond the
  // rim, because a caption centred on such a node writes across its own circle.
  const onSide = Math.abs(node.y - centerY) <= node.radius + 2
  const candidates: CaptionPlacement[] = []
  if (onSide) {
    const right = node.x >= centerX
    const offset = (right ? 1 : -1) * (node.radius + CAPTION_RIM + CAPTION_GAP)
    const anchorX = node.x + offset
    const room = right ? width - 6 - anchorX : anchorX - 6
    const chars = Math.min(SUBTITLE_MAX_CHARS, Math.floor(room / CHAR_WIDTH))
    if (chars >= 6) {
      candidates.push({ labelSide: outward, labelChars: chars, captionX: offset, captionAnchor: right ? 'start' : 'end' })
    }
  }
  candidates.push({ labelSide: outward, labelChars: labelCharsFor({ ...node, labelSide: outward }, measured), captionX: 0, captionAnchor: 'middle' })
  candidates.push({ labelSide: other, labelChars: labelCharsFor({ ...node, labelSide: other }, measured), captionX: 0, captionAnchor: 'middle' })

  /**
   * Whether one candidate's caption fits the drawing.
   * @param candidate - the placement to test.
   * @returns whether every line stays inside, off the edges and off every circle.
   */
  const fits = (candidate: CaptionPlacement): boolean => {
    const placed: HiveNode = {
      ...node,
      ...candidate,
      nameChars: Math.min(SUBTITLE_MAX_CHARS, candidate.labelChars),
      badge: { x: 0, y: 0 },
    }
    const boxes = captionBoxes(placed)
    const inside = boxes.every(box => box.x1 >= 4 && box.x2 <= width - 4 && box.y1 >= 0 && box.y2 <= HIVE_HEIGHT)
    const clearEdges = boxes.every(box => !edgeSamples.some(point => pointHits(box, point)))
    // A caption must not write over any circle, including its own.
    const clearCircles = boxes.every(box => nodes.every(entry => entry.id === node.id
      ? !boxHitsOwnCircle(box, node)
      : !circleHits(box, entry)))
    return inside && clearEdges && clearCircles
  }
  for (const candidate of candidates) {
    if (candidate.labelChars === 0) continue
    if (fits(candidate)) return candidate
  }
  // A crowded ring can still host a shortened caption; only when even that
  // would touch something does the node go without one, keeping the tooltip.
  for (const candidate of candidates) {
    if (candidate.labelChars === 0) continue
    const short = { ...candidate, labelChars: Math.min(candidate.labelChars, CAPTION_NARROW_CHARS) }
    if (fits(short)) return short
  }
  return { labelSide: outward, labelChars: 0, captionX: 0, captionAnchor: 'middle' }
}

/** Whether a box touches the node's own drawn circle. */
function boxHitsOwnCircle(box: { x1: number, y1: number, x2: number, y2: number }, node: UnmeasuredNode): boolean {
  const nearestX = Math.min(Math.max(node.x, box.x1), box.x2)
  const nearestY = Math.min(Math.max(node.y, box.y1), box.y2)
  return Math.hypot(node.x - nearestX, node.y - nearestY) < node.radius + CAPTION_RIM + CAPTION_GAP
}

/** Whether a box touches another node's drawn circle. */
function circleHits(box: { x1: number, y1: number, x2: number, y2: number }, node: UnmeasuredNode): boolean {
  const nearestX = Math.min(Math.max(node.x, box.x1), box.x2)
  const nearestY = Math.min(Math.max(node.y, box.y1), box.y2)
  return Math.hypot(node.x - nearestX, node.y - nearestY) < node.radius + CAPTION_RIM + CAPTION_GAP
}

/** Whether a sampling point is inside one box, with a stroke's worth of margin. */
function pointHits(box: { x1: number, y1: number, x2: number, y2: number }, point: HivePoint, margin = 4): boolean {
  return point.x >= box.x1 - margin && point.x <= box.x2 + margin
    && point.y >= box.y1 - margin && point.y <= box.y2 + margin
}

/**
 * How many characters a node's caption may use before it would touch another
 * node's circle or another caption.
 *
 * The caption band runs from the title's top to the subtitle's descender. A node
 * only constrains it when that circle reaches the band, and then only in the
 * horizontal direction, so a caption under a top node is not limited by the
 * coordinator below it; two captions on the same line share the space between
 * them.
 * @param node - the node whose caption is measured.
 * @param others - every node, including this one.
 * @returns the character budget, or 0 when there is no room for a caption.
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
    // A caption clears the other circle's rendered rim by the whole gap.
    const radius = other.radius + CAPTION_RIM + CAPTION_GAP
    // Two captions on the same line share the space between their nodes.
    const otherBand = captionBand(other)
    const bandOverlap = !(other.y + otherBand.bottom < node.y + bandTop || other.y + otherBand.top > node.y + bandBottom)
    if (bandOverlap) half = Math.min(half, Math.abs(other.x - node.x) / 2 - 3)
    if (dy + radius < bandTop || dy - radius > bandBottom) continue
    // Vertical distance from that circle's centre to the caption band.
    const gap = dy < bandTop ? bandTop - dy : dy - bandBottom
    const reach = Math.sqrt(Math.max(0, radius * radius - gap * gap))
    half = Math.min(half, Math.abs(other.x - node.x) - reach)
  }
  const budget = half === Number.POSITIVE_INFINITY ? SUBTITLE_MAX_CHARS : Math.floor((half * 2) / CHAR_WIDTH)
  if (budget < 6) return 0
  return Math.min(SUBTITLE_MAX_CHARS, budget)
}

/**
 * The one edge that carries the newest styling.
 *
 * A post with several recipients aggregates into several edges that all share
 * its seq, so the choice is made by the post's own recipient order: the first
 * recipient that produced a drawn edge wins. A post whose pairs are all gone
 * falls back to the first aggregate that still carries the newest seq.
 * @param posts - the board window.
 * @param newestSeq - the newest real post's sequence, or null.
 * @param pairs - the aggregates, in insertion order.
 * @param groupedIds - names folded into the group node.
 * @returns the winning pair's key, or null when there is no newest post.
 */
function pickNewestEdge(
  posts: readonly SnapshotPost[],
  newestSeq: number | null,
  pairs: ReadonlyMap<string, Pair>,
  groupedIds: ReadonlySet<string>,
): string | null {
  if (newestSeq === null) return null
  const endpoint = (name: string): string => groupedIds.has(name) ? GROUP_ID : name
  for (const post of posts) {
    if (post.notice || post.seq !== newestSeq) continue
    const from = endpoint(post.from)
    for (const recipient of post.to) {
      const key = `${from}->${endpoint(recipient)}`
      if (pairs.has(key)) return key
    }
  }
  for (const [key, pair] of pairs) {
    if (pair.newestSeq === newestSeq) return key
  }
  return null
}

/** How far the newest-edge label sits off its curve, in viewbox units. */
const EDGE_LABEL_GAP = 20
/** Below this curve length a peer edge has no room for the label beside it. */
const EDGE_LABEL_MIN_LENGTH = 70

/**
 * Where the newest-edge sequence label goes.
 *
 * The label sits beside the curve, never on it, and never inside the hub's
 * caption: the side farther from the hub is chosen first, then pushed outward
 * while that moves it further from the centre.
 * @param curve - the edge's geometry.
 * @param centerX - the ring centre.
 * @param centerY - the ring centre.
 * @returns the label position.
 */
function edgeLabelAt(curve: Curve, centerX: number, centerY: number): { x: number, y: number } {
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

/** How clear of the hub's rim a peer edge keeps, in viewbox units. */
const HUB_EDGE_CLEARANCE = HIVE_COORDINATOR_RADIUS + 14

/**
 * How far a curve bends, and toward which side.
 *
 * A peer edge bends away from the hub, wide enough that its apex clears the rim
 * plus a gap, because the hub's caption lives inside its circle; a chord that
 * already passes well clear keeps the proportional bend.
 * @param startX - the trimmed start point.
 * @param startY - the trimmed start point.
 * @param endX - the trimmed end point.
 * @param endY - the trimmed end point.
 * @param length - distance between the trimmed ends.
 * @param side - which side a radial edge bends toward.
 * @param hub - the coordinator's centre, for a peer edge.
 * @returns the signed bend distance.
 */
function bendBetween(
  startX: number,
  startY: number,
  endX: number,
  endY: number,
  length: number,
  side: number,
  hub?: { readonly x: number, readonly y: number },
): number {
  if (hub === undefined) return Math.min(46, length * 0.16) * side
  const ux = (endX - startX) / length
  const uy = (endY - startY) / length
  const midX = (startX + endX) / 2
  const midY = (startY + endY) / 2
  // Pending toward the farther side keeps the apex off the hub.
  const away = (midX - hub.x) * -uy + (midY - hub.y) * ux >= 0 ? 1 : -1
  const distance = Math.hypot(midX - hub.x, midY - hub.y)
  const needed = Math.max(2 * (HUB_EDGE_CLEARANCE - distance), 0)
  return Math.min(160, Math.max(length * 0.36, needed)) * away
}

/**
 * Count the roles in one group, most common first.
 * @param members - the members inside the group.
 * @returns the role counts, ties broken by role name.
 */
function roleCounts(members: readonly SnapshotMember[]): HiveGroupRole[] {
  const counts = new Map<SnapshotRole, number>()
  for (const member of members) counts.set(member.role, (counts.get(member.role) ?? 0) + 1)
  return [...counts.entries()]
    .map(([role, count]) => ({ role, count }))
    .sort((left, right) => right.count - left.count || left.role.localeCompare(right.role))
}

/** One ordered pair's rolled-up posts. */
interface Pair {
  readonly from: string
  readonly to: string
  readonly count: number
  readonly newestSeq: number | null
  readonly reason: string | null
}

/**
 * Roll the board window up into one edge per ordered pair, with the members
 * inside the group reported as the group's endpoint.
 * @param posts - the board window.
 * @param nodes - every drawn node.
 * @param groupedIds - names folded into the group node.
 * @returns one entry per ordered pair.
 */
function aggregate(
  posts: readonly SnapshotPost[],
  nodes: ReadonlyArray<Pick<HiveNode, 'id'>>,
  groupedIds: ReadonlySet<string>,
): Map<string, Pair> {
  const known = new Set(nodes.map(node => node.id))
  const endpoint = (name: string): string => groupedIds.has(name) ? GROUP_ID : name
  const pairs = new Map<string, Pair>()
  for (const post of posts) {
    const sender = endpoint(post.from)
    if (post.notice === true || !known.has(sender)) continue
    for (const recipient of post.to) {
      const target = endpoint(recipient)
      if (target === sender || !known.has(target)) continue
      const key = `${sender}->${target}`
      const failure = post.delivery.find(entry => entry.name === recipient && entry.outcome === 'failed')
      const reason = failure === undefined
        ? undefined
        : failure.code === undefined ? failure.reason ?? 'failed' : `${failure.code}: ${failure.reason ?? 'failed'}`
      const current = pairs.get(key)
      if (current === undefined) {
        pairs.set(key, { from: sender, to: target, count: 1, newestSeq: post.seq, reason: reason ?? null })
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

/** A point in viewbox units. */
export interface HivePoint {
  readonly x: number
  readonly y: number
}

/** A quadratic curve and the points the layout needs from it. */
interface Curve {
  readonly path: string
  readonly start: HivePoint
  readonly control: HivePoint
  readonly end: HivePoint
  readonly labelX: number
  readonly labelY: number
  /** Unit normal of the curve's direction, for the label's offset. */
  readonly normalX: number
  readonly normalY: number
  /** Which side the curve bulges toward, along that normal. */
  readonly bulge: number
  readonly length: number
}

/**
 * The curve between two nodes, trimmed clear of both circles.
 * @param from - the sender's node.
 * @param to - the recipient's node.
 * @param side - which side the curve bends toward, for a radial edge.
 * @param hub - the coordinator's centre, which a peer edge has to bend around.
 * @returns the path, its midpoint and its normal.
 */
function curveBetween(
  from: Pick<HiveNode, 'x' | 'y' | 'radius'>,
  to: Pick<HiveNode, 'x' | 'y' | 'radius'>,
  side: number,
  hub?: { readonly x: number, readonly y: number },
): Curve {
  const dx = to.x - from.x
  const dy = to.y - from.y
  const length = Math.hypot(dx, dy)
  if (length === 0) {
    return {
      path: `M ${String(from.x)} ${String(from.y)}`,
      start: { x: from.x, y: from.y },
      control: { x: from.x, y: from.y },
      end: { x: to.x, y: to.y },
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
  const bend = bendBetween(startX, startY, endX, endY, length, side, hub)
  const controlX = (startX + endX) / 2 - uy * bend
  const controlY = (startY + endY) / 2 + ux * bend
  return {
    path: `M ${String(round(startX))} ${String(round(startY))} Q ${String(round(controlX))} ${String(round(controlY))} ${String(round(endX))} ${String(round(endY))}`,
    start: { x: startX, y: startY },
    control: { x: controlX, y: controlY },
    end: { x: endX, y: endY },
    // Quadratic midpoint: the point at t = 0.5.
    labelX: (startX + 2 * controlX + endX) / 4,
    labelY: (startY + 2 * controlY + endY) / 4,
    length: Math.hypot(endX - startX, endY - startY),
    normalX: -uy,
    normalY: ux,
    bulge: bend,
  }
}
