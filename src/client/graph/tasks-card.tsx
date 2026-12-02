/**
 * The graph's two-segment node card: a TOP segment saying what the node is
 * (kind badge, identity chip, name, body line) and a BOTTOM bar saying what it
 * is doing (state dot, activity word and detail, or the fold action).
 *
 * Derived from dsh-better-sidebar (MIT) — https://github.com/omdsh-dev/DSH-better-sidebar
 * Copyright (c) 2026 dsh-external. See `licenses/dsh-better-sidebar.LICENSE`.
 *
 * Local changes: the badge and chip words come from this plugin's translator,
 * the state dot and chevron are plain spans instead of the host's primitives,
 * and the body line replaces the reference's mono meta plus text tail — this
 * panel has an assignment and a live status, not a token tally.
 * @module dsh-swarm-board/client/graph/tasks-card
 */
import type { ReactNode } from 'react'
import type { TasksNodeState } from './tasks-model.ts'
import { styles } from './styles.ts'

/** The dot's tone, keyed by the node's display state. */
export function dotTone(state: TasksNodeState): 'running' | 'idle' | 'done' | 'error' {
  return state
}

/** The kinds of card this graph draws. */
export type CardKind = 'main' | 'teammate' | 'fold'

/** Which aggregate a fold card is. */
export type CardFoldKind = 'idle'

/** Join class names, dropping the empty ones. */
export function cx(...names: Array<string | undefined | false>): string {
  return names.filter((name): name is string => typeof name === 'string' && name !== '').join(' ')
}

/**
 * The depth class of a node's group colour (levels past 3 share the last one).
 * @param depth - tree depth, 0 for the hub.
 * @returns the class name, if the stylesheet defines one.
 */
export function depthClass(depth: number): string | undefined {
  if (depth <= 0) return styles.depth0
  if (depth === 1) return styles.depth1
  if (depth === 2) return styles.depth2
  return styles.depth3
}

/**
 * The state dot's tone class.
 * @param state - the node's display state.
 * @returns the class the stylesheet paints that state with.
 */
export function dotClass(): string {
  return cx(styles.barDot)
}

/** The top segment: the node's identity. */
export function CardTop(props: {
  kind: CardKind
  /** Folded member count, for the aggregate's badge. */
  count?: number
  /** The badge's word, already translated. */
  badge: string
  /** The identity chip (`Main agent`, `Worker`, …), omitted for the aggregate. */
  chip?: string
  depth: number
  /** The card's title line. */
  name: string
  /** The body line under the title. */
  body?: string
  /** Extra class for the name (the aggregate recedes one rung). */
  extraClass?: string
}): ReactNode {
  const { kind, chip, depth, name, body } = props
  return (
    <span className={cx(styles.cardTop, depthClass(depth))}>
      <span className={styles.cardBadges}>
        <span className={styles.kindBadge} data-card-kind={kind}>{props.badge}</span>
        {chip !== undefined && chip !== '' && <span className={styles.kindChip}>{chip}</span>}
      </span>
      <span className={cx(styles.cardName, props.extraClass)} title={name}>{name}</span>
      {body !== undefined && body !== '' && (
        <span className={styles.cardText} title={body}>{body}</span>
      )}
    </span>
  )
}

/** The bottom bar: the node's activity, its state word, or the fold action. */
export function CardBar(props: {
  state: TasksNodeState
  /** The activity verb, already translated. */
  verb: string
  /** The activity detail, already translated and clipped. */
  detail?: string
  /** Whether the node is executing (the state dot's running tone). */
  running?: boolean
  /** Replace the whole bar's content (the aggregate's action row). */
  children?: ReactNode
}): ReactNode {
  const { state, verb, detail } = props
  // The vendored sheet sweeps a highlight across a running card's bar, keyed on
  // this flag; nothing set it before, so the sweep never played.
  const running = props.running === true || state === 'running'
  return (
    <span className={styles.cardBar} data-state={state} data-running={running ? 'true' : undefined}>
      {props.children ?? (
        <>
          <span className={dotClass()} data-tone={dotTone(state)} aria-hidden="true" />
          <span className={styles.barState}>{verb}</span>
          {detail !== undefined && detail !== '' && (
            <span className={styles.barActivity} title={detail}> · {detail}</span>
          )}
        </>
      )}
    </span>
  )
}
