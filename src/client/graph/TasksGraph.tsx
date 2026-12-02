/**
 * The swarm graph canvas: the vendored layered tree of cards.
 *
 * Derived from dsh-better-sidebar (MIT) — https://github.com/omdsh-dev/DSH-better-sidebar
 * Copyright (c) 2026 dsh-external. See `licenses/dsh-better-sidebar.LICENSE`.
 *
 * Local changes: the model is this plugin's swarm snapshot (hub, members, one
 * waiting fold), the copy comes from the injected translator, and the fit is a
 * plain natural-size canvas the panel scrolls — this panel has no zoom chrome to
 * preserve. The layout, the card anatomy, the fold rule and every class name come
 * from the vendored package unchanged.
 * @module dsh-swarm-board/client/graph/TasksGraph
 */
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { CardBar, CardTop, cx } from './tasks-card.tsx'
import { styles } from './styles.ts'
import type { TasksAgentNode, TasksEdge, TasksFoldNode, TasksNode } from './tasks-model.ts'
import { GRAPH_FIT_MIN_SCALE, GRAPH_NODE_H, GRAPH_NODE_W, GRAPH_PAD, type GraphBox, type GraphLayout } from './tasks-graph-layout.ts'
import { fitTransform, type ViewTransform } from './tasks-view-glide.ts'

/** One edge as the canvas draws it. */
export interface DrawnEdge extends TasksEdge {
  /** The SVG path, in canvas units. */
  readonly path: string
  readonly fromBox: GraphBox
  readonly toBox: GraphBox
}

/**
 * The inner layer's CSS transform: the fit's translation and scale.
 *
 * The layout's boxes are in unscaled units, so scaling the INNER layer keeps
 * every card's text at its design ratio and leaves the outer canvas, its hit
 * areas and the selection card in page pixels.
 * @param layout - the laid-out tree.
 * @param viewport - the measured canvas viewport, in page pixels.
 * @returns the CSS transform, or undefined before the first measure.
 */
export function innerTransform(
  layout: GraphLayout,
  viewport: { readonly width: number, readonly height: number } | undefined,
): { readonly css: string, readonly view: ViewTransform } | undefined {
  if (viewport === undefined || viewport.width <= 0 || viewport.height <= 0) return undefined
  if (!Number.isFinite(viewport.width) || !Number.isFinite(viewport.height)) return undefined
  const view = fitTransform({
    containerW: viewport.width,
    containerH: viewport.height,
    layoutW: layout.width,
    layoutH: layout.height,
    pad: GRAPH_PAD,
    minContentW: GRAPH_NODE_W,
    minContentH: GRAPH_NODE_H,
    margin: FIT_MARGIN,
    minScale: GRAPH_FIT_MIN_SCALE,
    maxScale: FIT_MAX_SCALE,
  })
  if (view === undefined) return undefined
  return {
    css: `translate(${String(Math.round(view.x))}px, ${String(Math.round(view.y))}px) scale(${String(Math.round(view.k * 1000) / 1000)})`,
    view,
  }
}

/** The graph's props. */
export interface TasksGraphProps {
  readonly nodes: readonly TasksNode[]
  readonly edges: readonly TasksEdge[]
  readonly layout: GraphLayout
  /** The badge and chip words, and the fold control's labels. */
  readonly badgeOf: (node: TasksNode) => string
  readonly chipOf: (node: TasksNode) => string | undefined
  readonly foldLabel: string
  readonly expandLabel: string
  readonly collapseLabel: string
  /**
   * The fold card's second line: the role rollup of the members it stands in
   * for. Their card expects a meta line there, so the panel supplies it.
   */
  readonly foldMeta: (node: TasksFoldNode) => string
  /** Whether the waiting group is open (the fold card is hidden then). */
  readonly expanded: boolean
  /** Cards new in this payload, so only they play the entrance. */
  readonly entering: ReadonlySet<string>
  /** The card the user selected, if any. */
  readonly selected: string | null
  /** What a card's status row says. */
  readonly statusOf: (node: TasksNode) => { readonly verb: string, readonly detail: string }
  readonly onSelect: (id: string) => void
  readonly onToggleFold: () => void
  /** Which card is hovered, for the edge dimming. */
  readonly hovered: string | null
  readonly onHover: (id: string | null) => void
  /**
   * The measured canvas viewport, in page pixels. The panel leaves this out and
   * the canvas measures itself; a test passes it so the fit is checkable
   * without a layout engine.
   */
  readonly viewport?: { readonly width: number, readonly height: number }
}

/** Upper bound of the auto-fit scale: a two-node tree never balloons past it. */
const FIT_MAX_SCALE = 1.3
/** Breathing room the fit leaves around the content box, per axis. */
const FIT_MARGIN = 24

/** How far an edge leaves a card before it bends. */
const EDGE_STUB = 18

/**
 * The path between a parent card and its child.
 *
 * The reference canvas draws a bezier from the parent's bottom edge to the
 * child's top edge with a short vertical stub at each end, so a link reads as a
 * wire and never crosses the card it belongs to.
 * @param from - the parent's box.
 * @param to - the child's box.
 * @returns the SVG path.
 */
export function edgePath(from: GraphBox, to: GraphBox): string {
  const startX = from.x + from.w / 2
  const startY = from.y + from.h
  const endX = to.x + to.w / 2
  const endY = to.y
  const midY = startY + (endY - startY) / 2
  return `M ${String(startX)} ${String(startY)}`
    + ` C ${String(startX)} ${String(midY + EDGE_STUB)}`
    + ` ${String(endX)} ${String(midY - EDGE_STUB)}`
    + ` ${String(endX)} ${String(endY)}`
}

/**
 * Draw one edge.
 *
 * A pair that carried several posts is drawn heavier: the weight travels as an
 * inline `stroke-width` (a presentation attribute would lose to the vendored
 * `.edge` rule), and a count is something CSS cannot express.
 * @param edge - the drawn edge.
 * @returns the SVG path element.
 */
function EdgeShape(edge: DrawnEdge): ReactNode {
  return (
    <path
      key={`${edge.from}->${edge.to}`}
      className={cx(styles.edge, edge.kind === 'team' && styles.edgeTeam, edge.kind === 'board' && styles.edgeWorkflow)}
      data-edge={`${edge.from}->${edge.to}`}
      data-newest={edge.newest ? 'true' : undefined}
      data-error={edge.failed ? 'true' : undefined}
      data-weight={edge.count >= 2 ? String(edge.count) : undefined}
      style={edge.count >= 2 ? { strokeWidth: Math.min(3, 1.5 + (edge.count - 1) * 0.5) } : undefined}
      d={edge.path}
      fill="none"
    >
      {edge.reason === null ? null : <title>{edge.reason}</title>}
    </path>
  )
}

/**
 * One card on the canvas.
 * @param node - the node.
 * @param props - the graph's props, for the copy and the handlers.
 * @param box - where the layout put it.
 * @returns the card element.
 */
function NodeCard(node: TasksNode, props: TasksGraphProps, box: GraphBox): ReactNode {
  const agent = node.kind === 'agent' ? node : undefined
  const status = props.statusOf(node)
  const interactive = node.kind === 'agent' && node.depth > 0
  const activate = (): void => {
    if (node.kind === 'fold') props.onToggleFold()
    else if (interactive) props.onSelect(node.id)
  }
  return (
    <div
      key={node.id}
      className={cx(
        styles.node,
        node.kind === 'fold' && styles.nodeFold,
        agent?.state === 'running' && styles.nodeCurrent,
      )}
      data-node={node.id}
      data-kind={node.kind}
      data-state={agent?.state ?? 'idle'}
      data-selected={props.selected === node.id ? 'true' : undefined}
      data-enter={props.entering.has(node.id) ? 'true' : undefined}
      // A settled card must never hold the entrance's first frame: the panel
      // re-renders on every poll, so the flag states the decision explicitly.
      data-settled={props.entering.has(node.id) ? undefined : 'true'}
      data-depth={String(node.depth)}
      style={{
        left: `${String(box.x)}px`,
        top: `${String(box.y)}px`,
        width: `${String(box.w)}px`,
        height: `${String(box.h)}px`,
        // A settled card has no delay to sit behind, so nothing hides it.
        animationDelay: props.entering.has(node.id) ? undefined : '0s',
      }}
      role={interactive || node.kind === 'fold' ? 'button' : 'group'}
      tabIndex={interactive || node.kind === 'fold' ? 0 : -1}
      aria-label={agent?.label ?? props.badgeOf(node)}
      aria-expanded={node.kind === 'fold' ? props.expanded : undefined}
      onClick={interactive || node.kind === 'fold' ? activate : undefined}
      onKeyDown={interactive || node.kind === 'fold' ? (event: { key?: string, preventDefault?: () => void }) => {
        if (event.key !== 'Enter' && event.key !== ' ') return
        event.preventDefault?.()
        activate()
      } : undefined}
      onMouseEnter={() => { props.onHover(node.id) }}
      onMouseLeave={() => { props.onHover(null) }}
      onFocus={() => { props.onHover(node.id) }}
      onBlur={() => { props.onHover(null) }}
    >
      <CardTop
        kind={node.kind === 'fold' ? 'fold' : node.depth === 0 ? 'main' : 'teammate'}
        badge={props.badgeOf(node)}
        chip={props.chipOf(node)}
        depth={node.depth}
        name={agent?.label ?? (node.kind === 'fold' ? props.foldMeta(node) : '')}
        body={agent?.body}
        extraClass={node.kind === 'fold' ? styles.cardNamePlain : undefined}
      />
      <CardBar state={agent?.state ?? 'idle'} verb={status.verb} detail={status.detail}>
        {node.kind === 'fold'
          ? (
            // The card is the control (role="button", tabIndex, aria-expanded),
            // so the action row is its label, not a second interactive element
            // nested inside it: a button there would take the focus twice.
            <span className="sb-foldAction">
              <span className="sb-foldLabel">{props.expanded ? props.collapseLabel : props.expandLabel}</span>
              <span className="sb-foldChevron" aria-hidden="true">{props.expanded ? '▴' : '▾'}</span>
            </span>
            )
          : undefined}
      </CardBar>
    </div>
  )
}

/**
 * The graph canvas: one SVG edge layer under the cards, both at layout
 * coordinates, inside a wrapper the panel scrolls.
 * @param props - the nodes, their layout, and the card copy.
 * @returns the canvas element.
 */
export function TasksGraph(props: TasksGraphProps): ReactNode {
  const canvasRef = useRef<HTMLDivElement | null>(null)
  const [measured, setMeasured] = useState<{ width: number, height: number } | undefined>(props.viewport)
  // The fit needs the container's size: it is measured once on mount and again
  // whenever the panel is resized, so a narrow panel keeps its tree readable.
  useEffect(() => {
    const node = canvasRef.current
    if (node === null || typeof ResizeObserver === 'undefined') return
    let last: { readonly width: number, readonly height: number } | undefined
    const apply = (width: number, height: number): void => {
      const next = { width: Math.round(width), height: Math.round(height) }
      // The observer fires on every layout pass; re-measuring the same box must
      // not schedule a render whose only input is unchanged.
      if (last !== undefined && last.width === next.width && last.height === next.height) return
      last = next
      setMeasured(next)
    }
    const observer = new ResizeObserver((entries) => {
      const box = entries[0]?.contentRect
      if (box !== undefined) apply(box.width, box.height)
    })
    observer.observe(node)
    apply(node.clientWidth, node.clientHeight)
    return () => { observer.disconnect() }
  }, [])
  // A settled fit: the transform is written, never tweened here, so a user's
  // reduced-motion preference has nothing to switch off.
  const fitted = innerTransform(props.layout, props.viewport ?? measured)
  const edges: DrawnEdge[] = []
  for (const edge of props.edges) {
    const fromBox = props.layout.boxes.get(edge.from)
    const toBox = props.layout.boxes.get(edge.to)
    if (fromBox === undefined || toBox === undefined) continue
    edges.push({ ...edge, fromBox, toBox, path: edgePath(fromBox, toBox) })
  }
  const dimmed = (edge: TasksEdge): boolean => {
    if (props.hovered === null) return false
    return props.hovered !== edge.from && props.hovered !== edge.to
  }
  return (
    <div className={cx(styles.graphView)} data-mode="hive">
      <div className={cx(styles.canvas)} ref={canvasRef} data-fit={fitted === undefined ? 'pending' : 'settled'}>
        <div
          className={cx(styles.canvasInner)}
          style={{
            width: `${String(props.layout.width)}px`,
            height: `${String(props.layout.height)}px`,
            ...(fitted === undefined ? {} : { transform: fitted.css }),
          }}
        >
          <svg className={styles.edges} width={props.layout.width} height={props.layout.height} aria-hidden="true">
            {edges.map(edge => (
              <g key={`${edge.from}->${edge.to}`} data-dim={dimmed(edge) ? 'true' : undefined}>
                <EdgeShape {...edge} />
              </g>
            ))}
          </svg>
          {props.nodes.map((node) => {
            const box = props.layout.boxes.get(node.id)
            return box === undefined ? null : NodeCard(node, props, box)
          })}
        </div>
      </div>
    </div>
  )
}

/** Re-export the agent record for callers that build nodes. */
export type { TasksAgentNode }
