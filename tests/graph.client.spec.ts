/**
 * Timeline geometry: one lane per participant, x by post time, a segment
 * between consecutive posts of the same sender, and lanes that keep their place
 * when they have nothing to plot.
 */
import { describe, expect, it } from 'vitest'
import { postView } from './fixtures.ts'
import { graphLayout, spanLabel } from '../src/client/graph.ts'

const LANES = [
  { id: 'lead', label: '@lead' },
  { id: 'parser', label: '@parser' },
  { id: 'docs', label: '@docs' },
]

describe('graphLayout', () => {
  it('places one node per post on its sender\'s lane, in time order', () => {
    const layout = graphLayout([
      postView({ seq: 1, from: 'lead', time: 1_000 }),
      postView({ seq: 2, from: 'parser', time: 2_000 }),
      postView({ seq: 3, from: 'lead', time: 3_000 }),
    ], LANES, 600, 200)
    expect(layout.nodes.map(node => [node.seq, node.lane])).toEqual([[1, 'lead'], [2, 'parser'], [3, 'lead']])
    // x grows with time, and lanes sit at fixed heights.
    expect(layout.nodes[0]!.x).toBeLessThan(layout.nodes[1]!.x)
    expect(layout.nodes[1]!.x).toBeLessThan(layout.nodes[2]!.x)
    const lead = layout.lanes.find(lane => lane.id === 'lead')!
    expect(layout.nodes[0]!.y).toBe(lead.y)
    expect(layout.nodes[0]!.y).not.toBe(layout.nodes[1]!.y)
    expect(layout.span).toBe(2_000)
  })

  it('connects only consecutive posts of the same sender', () => {
    const layout = graphLayout([
      postView({ seq: 1, from: 'lead', time: 1_000 }),
      postView({ seq: 2, from: 'parser', time: 2_000 }),
      postView({ seq: 3, from: 'lead', time: 3_000 }),
      postView({ seq: 4, from: 'lead', time: 4_000 }),
    ], LANES, 600, 200)
    expect(layout.edges.map(edge => edge.id)).toEqual(['1-3', '3-4'])
  })

  it('keeps a lane with no posts, for the waiting legend', () => {
    const layout = graphLayout([postView({ seq: 1, from: 'lead', time: 1_000 })], LANES, 600, 200)
    expect(layout.lanes.map(lane => [lane.id, lane.count])).toEqual([['lead', 1], ['parser', 0], ['docs', 0]])
    expect(layout.nodes).toHaveLength(1)
    // A single instant is centred rather than pinned to the left edge.
    expect(layout.nodes[0]!.x).toBeGreaterThan(0)
  })

  it('flags the newest node and drops notices and unknown senders', () => {
    const layout = graphLayout([
      postView({ seq: 1, from: 'lead', time: 1_000 }),
      postView({ seq: 2, from: 'swarm', time: 2_000, notice: true }),
      postView({ seq: 3, from: 'parser', time: 3_000 }),
      postView({ seq: 4, from: 'ghost', time: 4_000 }),
    ], LANES, 600, 200)
    expect(layout.nodes.map(node => node.seq)).toEqual([1, 3])
    expect(layout.nodes.filter(node => node.newest).map(node => node.seq)).toEqual([3])
  })

  it('handles an empty plot without NaN', () => {
    const layout = graphLayout([], LANES, 600, 200)
    expect(layout.nodes).toEqual([])
    expect(layout.edges).toEqual([])
    expect(layout.lanes).toHaveLength(3)
    expect(layout.span).toBe(0)
    for (const lane of layout.lanes) expect(Number.isFinite(lane.y)).toBe(true)
  })

  it('keeps board order between posts that share a millisecond', () => {
    // Two posts can land on the same clock tick; without the sequence tie-break
    // the segment that joins them would be drawn back to front.
    const layout = graphLayout([
      postView({ seq: 7, from: 'lead', time: 2_000 }),
      postView({ seq: 8, from: 'lead', time: 2_000 }),
      postView({ seq: 9, from: 'lead', time: 5_000 }),
    ], LANES, 600, 200)
    expect(layout.nodes.map(node => node.seq)).toEqual([7, 8, 9])
    for (const edge of layout.edges) expect(edge.x2).toBeGreaterThanOrEqual(edge.x1)
  })
})

describe('spanLabel', () => {
  it('reads in the unit that fits', () => {
    expect(spanLabel(45_000)).toBe('45s')
    expect(spanLabel(12 * 60_000)).toBe('12m')
    expect(spanLabel(3 * 3_600_000)).toBe('3h')
    expect(spanLabel(2 * 86_400_000)).toBe('2d')
  })
})
