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
import type { ReactNode } from 'react'
import { CardBar, CardTop, cx } from './tasks-card.tsx'
import { styles } from './styles.ts'
import type { TasksAgentNode, TasksEdge, TasksNode } from './tasks-model.ts'
import type { GraphBox, GraphLayout } from './tasks-graph-layout.ts'

/** One edge as the canvas draws it. */
export interface DrawnEdge extends TasksEdge {
  /** The SVG path, in canvas units. */
  readonly path: string
  readonly fromBox: GraphBox
  readonly toBox: GraphBox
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
}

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
        props.selected === node.id && styles.nodeSettled,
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
        name={agent?.label ?? ''}
        body={agent?.body}
        extraClass={node.kind === 'fold' ? styles.cardNamePlain : undefined}
      />
      <CardBar state={agent?.state ?? 'idle'} verb={status.verb} detail={status.detail}>
        {node.kind === 'fold'
          ? (
            <button
              type="button"
              className={cx(styles.barFold)}
              onClick={(event: { stopPropagation?: () => void }) => {
                event.stopPropagation?.()
                props.onToggleFold()
              }}
            >
              {props.expanded ? props.collapseLabel : props.expandLabel}
              <span className={styles.barFoldGlyph} aria-hidden="true">{props.expanded ? '▴' : '▾'}</span>
            </button>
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
      <div
        className={cx(styles.canvas)}
        style={{ minHeight: `${String(Math.max(320, props.layout.height))}px` }}
      >
        <div
          className={cx(styles.canvasInner)}
          style={{ width: `${String(props.layout.width)}px`, height: `${String(props.layout.height)}px` }}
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
