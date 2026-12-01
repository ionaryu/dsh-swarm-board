/**
 * The canvas fit: where the tree sits inside the measured viewport.
 *
 * The rule is the vendored one — scale the CONTENT box (not the padded canvas)
 * to the container, never below the readability floor and never above the cap,
 * then centre it on both axes.
 */
import { describe, expect, it } from 'vitest'
import { GRAPH_FIT_MIN_SCALE, GRAPH_NODE_H, GRAPH_NODE_W, GRAPH_PAD, layoutTasksGraph } from '../src/client/graph/tasks-graph-layout.ts'
import { fitTransform } from '../src/client/graph/tasks-view-glide.ts'
import { innerTransform } from '../src/client/graph/TasksGraph.tsx'
import { buildSwarmModel } from '../src/client/graph/tasks-model.ts'
import { memberView, swarmView } from './fixtures.ts'

/** Their constants, as the graph passes them. */
const FIT = {
  pad: GRAPH_PAD,
  minContentW: GRAPH_NODE_W,
  minContentH: GRAPH_NODE_H,
  margin: 24,
  minScale: GRAPH_FIT_MIN_SCALE,
  maxScale: 1.3,
}

/** One fit over a container and a layout extent. */
function fit(containerW: number, containerH: number, layoutW: number, layoutH: number) {
  return fitTransform({ containerW, containerH, layoutW, layoutH, ...FIT })
}

describe('fitTransform', () => {
  it('caps a small tree instead of ballooning it', () => {
    const view = fit(956, 420, 230, 240)!
    expect(view.k).toBe(FIT.maxScale)
    // The content is centred on both axes.
    const contentW = Math.max(FIT.minContentW, 230 - FIT.pad * 2)
    expect(view.x).toBeCloseTo((956 - contentW * view.k) / 2 - FIT.pad * view.k, 5)
  })

  it('shrinks a wide tree to fit the width', () => {
    const view = fit(1400, 800, 1600, 400)!
    const contentW = 1600 - FIT.pad * 2
    expect(view.k).toBeCloseTo((1400 - FIT.margin * 2) / contentW, 5)
    expect(view.k).toBeGreaterThanOrEqual(FIT.minScale)
    expect(view.k).toBeLessThan(1)
  })

  it('fits a tall tree by its height when that is the tighter axis', () => {
    const view = fit(1600, 700, 400, 800)!
    const contentH = 800 - FIT.pad * 2
    expect(view.k).toBeCloseTo((700 - FIT.margin * 2) / contentH, 5)
  })

  it('never goes below the readability floor', () => {
    const view = fit(200, 200, 4000, 4000)!
    expect(view.k).toBe(FIT.minScale)
  })

  it('centres vertically with a floor at half the margin', () => {
    const view = fit(600, 200, 260, 300)!
    expect(view.y).toBeGreaterThanOrEqual(FIT.margin / 2 - FIT.pad)
  })

  it('does nothing before the container has a size', () => {
    // The panel mounts hidden at zero size; a fit then must not divide by zero.
    expect(fit(0, 0, 400, 300)).toBeUndefined()
    expect(fit(0, 420, 400, 300)).toBeUndefined()
  })

  it('measures at least one card of content', () => {
    // A layout that is only padding still fits as one card wide.
    const view = fit(956, 420, FIT.pad * 2, FIT.pad * 2)!
    expect(view.k).toBe(FIT.maxScale)
  })
})

describe('innerTransform', () => {
  /** One small swarm, laid out. */
  const model = buildSwarmModel({
    swarm: swarmView({ members: [memberView({ name: 'parser', state: 'running' })] }),
    expanded: false,
    title: 'Audit trail',
    task: 'Add an audit trail',
    hubStatus: { verb: 'Idle', detail: '' },
    statusOf: () => ({ verb: 'Running', detail: '' }),
    roleLabel: role => role,
  })
  const layout = layoutTasksGraph(model)

  it('writes a translate and a scale for the inner layer', () => {
    const fitted = innerTransform(layout, { width: 956, height: 420 })!
    expect(fitted.css).toMatch(/^translate\(-?\d+px, -?\d+px\) scale\([\d.]+\)$/)
    expect(fitted.view.k).toBeGreaterThan(0)
  })

  it('is undefined until the canvas has been measured', () => {
    expect(innerTransform(layout, { width: 0, height: 0 })).toBeUndefined()
    expect(innerTransform(layout, undefined)).toBeUndefined()
  })

  it('keeps the layout boxes in unscaled units', () => {
    // The fit transforms the layer; the boxes themselves never move or scale,
    // so hit areas and the selection card stay in page pixels.
    const before = [...layout.boxes.values()].map(box => `${String(box.x)},${String(box.y)},${String(box.w)}`)
    innerTransform(layout, { width: 320, height: 240 })
    const after = [...layout.boxes.values()].map(box => `${String(box.x)},${String(box.y)},${String(box.w)}`)
    expect(after).toEqual(before)
  })
})
