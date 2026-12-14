/**
 * Post timeline geometry.
 *
 * The Graph tab plots what the payload actually holds: x is post time, y is one
 * lane per participant, a node per post, and a segment between two consecutive
 * posts of the same sender. Nothing here knows about the DOM, so the layout is
 * testable directly.
 * @module dsh-swarm-board/client/graph
 */

import type { SnapshotPost } from '../snapshot-types.ts'

/** One horizontal lane, one per participant. */
export interface GraphLaneInfo {
  /** Participant name; the coordinator's board name is `lead`. */
  readonly id: string
  /** Label the lane prints. */
  readonly label: string
  /** Lane centre in plot units. */
  readonly y: number
  /** Posts this participant sent inside the plotted window. */
  readonly count: number
}

/** One post as a node on its lane. */
export interface GraphNodeInfo {
  readonly id: string
  readonly lane: string
  readonly seq: number
  readonly x: number
  readonly y: number
  readonly time: number
  /** The newest post plotted, which the legend calls "just now". */
  readonly newest: boolean
}

/** One segment between two consecutive posts of the same sender. */
export interface GraphEdgeInfo {
  readonly id: string
  readonly lane: string
  readonly x1: number
  readonly y1: number
  readonly x2: number
  readonly y2: number
}

/** The whole plot. */
export interface GraphLayout {
  readonly width: number
  readonly height: number
  readonly lanes: readonly GraphLaneInfo[]
  readonly nodes: readonly GraphNodeInfo[]
  readonly edges: readonly GraphEdgeInfo[]
  /** Milliseconds between the first and the last plotted post. */
  readonly span: number
}

/** Horizontal padding so a node on the first or last instant stays visible. */
const PADDING_X = 8
/** Vertical padding so an edge-less lane is not clipped. */
const PADDING_Y = 10

/**
 * Lay out one post timeline.
 *
 * Lanes are ordered as given and keep their position even with no posts, which
 * is how a waiting participant is drawn rather than dropped.
 * @param posts - posts to plot, in any order.
 * @param participants - one `{ id, label }` per lane, in display order.
 * @param width - plot width in CSS pixels.
 * @param height - plot height in CSS pixels.
 * @returns the plot geometry.
 */
export function graphLayout(
  posts: readonly SnapshotPost[],
  participants: readonly { readonly id: string; readonly label: string }[],
  width: number,
  height: number,
): GraphLayout {
  // Only what can be drawn decides the timeline: a notice is not a post, and a
  // sender with no lane would otherwise stretch the time axis.
  const known = new Set(participants.map(participant => participant.id))
  const plotted = posts
    .filter(post => post.notice !== true && known.has(post.from))
    .slice()
    // Sequence breaks a tie: two posts can share a millisecond, and an
    // arbitrary order between them draws the segment that joins them backwards.
    .sort((left, right) => left.time - right.time || left.seq - right.seq)
  const first = plotted[0]?.time ?? 0
  const last = plotted[plotted.length - 1]?.time ?? 0
  const span = Math.max(0, last - first)
  const usable = Math.max(1, width - PADDING_X * 2)
  const laneCount = Math.max(1, participants.length)
  const laneGap = laneCount === 1 ? height / 2 : (height - PADDING_Y * 2) / (laneCount - 1)

  const positions = new Map<string, number>()
  const lanes = participants.map((participant, index) => {
    const y = laneCount === 1 ? height / 2 : PADDING_Y + laneGap * index
    positions.set(participant.id, y)
    return {
      id: participant.id,
      label: participant.label,
      y,
      count: plotted.filter(post => post.from === participant.id).length,
    }
  })

  const nodes: GraphNodeInfo[] = []
  const edges: GraphEdgeInfo[] = []
  const previous = new Map<string, GraphNodeInfo>()
  for (let index = 0; index < plotted.length; index += 1) {
    const post = plotted[index]!
    const lane = positions.get(post.from)
    // A sender with no lane in the legend (a removed member) is not plotted
    // rather than piled onto another lane.
    if (lane === undefined) continue
    const ratio = span === 0 ? 0.5 : (post.time - first) / span
    const node: GraphNodeInfo = {
      id: `${post.from}-${String(post.seq)}`,
      lane: post.from,
      seq: post.seq,
      x: PADDING_X + usable * ratio,
      y: lane,
      time: post.time,
      newest: index === plotted.length - 1,
    }
    const earlier = previous.get(post.from)
    if (earlier !== undefined) {
      edges.push({
        id: `${String(earlier.seq)}-${String(post.seq)}`,
        lane: post.from,
        x1: earlier.x,
        y1: earlier.y,
        x2: node.x,
        y2: node.y,
      })
    }
    previous.set(post.from, node)
    nodes.push(node)
  }

  return { width, height, lanes, nodes, edges, span }
}

/**
 * A compact duration for the timeline subtitle.
 * @param span - milliseconds.
 * @returns `45s`, `12m`, `3h` or `2d`.
 */
export function spanLabel(span: number): string {
  const seconds = Math.max(0, Math.round(span / 1000))
  if (seconds < 60) return `${String(seconds)}s`
  const minutes = Math.round(seconds / 60)
  if (minutes < 60) return `${String(minutes)}m`
  const hours = Math.round(minutes / 60)
  if (hours < 24) return `${String(hours)}h`
  return `${String(Math.round(hours / 24))}d`
}
