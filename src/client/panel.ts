/**
 * The live swarm panel.
 *
 * One poll loop per mounted panel: 2 s while the document is visible, skipped
 * while it is hidden, and disposed with the component (which is itself mounted
 * only while this panel is the selected main panel). The panel names exactly
 * one conversation — the one the user is looking at — and never asks for a
 * list. The header, the tabs and every tab's own filter are client state; the
 * data is always the host's payload.
 *
 * Every string comes from `props.translate`, the translator this plugin binds
 * for its own namespace. The panel deliberately does not read a synthesized
 * `t` seat: an installed bundle's declared `locale` namespace does not resolve
 * through the shell's seat, and the sidebar label proves the dictionaries and
 * `bind()` themselves are fine.
 * @module dsh-swarm-board/client/panel
 */

import { createElement as h, useEffect, useMemo, useRef, useState, type ReactElement, type ReactNode } from 'react'
import type { SnapshotSwarm } from '../snapshot-types.ts'
import { fetchSnapshot, postStop } from './api.ts'
import type { UseSessions } from './context.ts'
import { chipLabelKey, statusChip, titleOf } from './format.ts'
import type { SwarmTranslate } from './locales.ts'
import { mergeOutcome, type PanelState } from './panel-state.ts'
import { drawnCardIds, newParticipants, pollInterval } from './live.ts'
import { startPolling } from './poll.ts'
import { domStorage, mainViewSessionId, readStoredSessionId } from './session.ts'
import {
  boardView,
  footView,
  graphView,
  membersView,
  overviewView,
  type Chrome,
  type GraphMode,
} from './views.ts'

/** How often one visible panel re-reads the host. */

/** The four tabs; which one is showing is client state. */
export type PanelTab = 'overview' | 'board' | 'members' | 'graph'

/** The panel's injected face. */
export interface SwarmPanelInjected {
  /** Translator bound to this plugin's namespace by the browser half itself. */
  readonly translate: SwarmTranslate
  /**
   * Reveal one participant's own session.
   *
   * The browser half resolves the shell's navigation service when the action
   * runs, so a shell that offers none leaves it `undefined` and the panel shows
   * no action rather than a dead one.
   */
  readonly openSession?: (sessionId: string) => void
}

/** Props the panel is composed with: the injected face plus framework seats. */
export interface SwarmPanelProps extends SwarmPanelInjected {
  /** Selector hook over the Session list (root-scope standard prop). */
  readonly useSessions: UseSessions
}

/**
 * Render the live swarm of the conversation the user is looking at.
 * @param props - framework seats and the injected face.
 * @returns the panel element.
 */
export function SwarmPanel(props: SwarmPanelProps): ReactElement {
  const t = props.translate
  const mainView = props.useSessions(mainViewSessionId)
  const stored = useMemo(
    () => (mainView === undefined ? readStoredSessionId(domStorage()) : undefined),
    [mainView],
  )
  const scoped = mainView ?? stored
  const [state, setState] = useState<PanelState>({ kind: 'loading' })
  const [attempt, setAttempt] = useState(0)
  // Client state: the tab, the selected member, and each tab's own filter.
  const [tab, setTab] = useState<PanelTab>('graph')
  const [selected, setSelected] = useState<string | null>(null)
  const [progressOpen, setProgressOpen] = useState(true)
  const [postQuery, setPostQuery] = useState('')
  const [failuresOnly, setFailuresOnly] = useState(false)
  const [memberQuery, setMemberQuery] = useState('')
  const [reveal, setReveal] = useState(0)
  const [graphMode, setGraphMode] = useState<GraphMode>('hive')
  const [hovered, setHovered] = useState<string | null>(null)
  const [groupOpen, setGroupOpen] = useState(false)
  // The stop action is a small state machine so the two-step confirm, the
  // in-flight lock and the inline failure never depend on a native dialog.
  const [stop, setStop] = useState<StopState>({ kind: 'idle' })
  /** One line under the header after this panel stopped the swarm itself. */
  const [stoppedLine, setStoppedLine] = useState(false)
  // The cards the panel drew last, so only a genuinely new participant animates.
  // The holder is state so it survives renders. It is written during render on
  // purpose: the browser half's tests render without effects, so an effect would
  // leave the record empty there, and a lost entrance animation is the only
  // thing a development-only second render can cost.
  const [drawn] = useState<{ cards: readonly string[] | null }>({ cards: null })
  // The stop request in flight, so a conversation switch or an unmount aborts it
  // and a late answer cannot paint over whatever the panel shows now.
  const stopRequest = useRef<AbortController | undefined>(undefined)
  // The conversation this render belongs to, read by an answer that started in
  // an earlier render. Written during render because the value is a fact about
  // this render, not something to react to.
  const scopeRef = useRef<string | undefined>(scoped)
  scopeRef.current = scoped
  // The conversation the panel last reset its client state for; the first run
  // is the mount, not a switch.
  const resetScope = useRef<string | undefined>(scoped)
  // The poll reads this holder on every schedule, so a running member speeds the
  // loop up without restarting it.
  const cadence = useMemo(() => ({ running: 0 }), [])

  // Everything the panel derives belongs to one conversation: a switch starts
  // clean, so the previous conversation's stop banner or selection is not shown
  // as this one's, and the request still in flight is dropped with it.
  useEffect(() => {
    if (resetScope.current !== scoped) {
      resetScope.current = scoped
      setStop({ kind: 'idle' })
      setStoppedLine(false)
      setSelected(null)
      setHovered(null)
      setReveal(0)
      // The filters belong to the conversation they were typed against: a
      // failure filter left on would make the next conversation's board read
      // as empty.
      setPostQuery('')
      setMemberQuery('')
      setFailuresOnly(false)
      setGroupOpen(false)
      drawn.cards = null
    }
    return () => {
      // A switch and an unmount both end the request this conversation started.
      stopRequest.current?.abort()
      stopRequest.current = undefined
    }
  }, [scoped])

  useEffect(() => {
    // No conversation to ask about yet: wait for the shell to name one rather
    // than reading something else.
    if (scoped === undefined) {
      setState({ kind: 'loading' })
      return
    }
    setState({ kind: 'loading' })
    return startPolling({
      interval: () => pollInterval(cadence.running),
      read: signal => fetchSnapshot({ sessionId: scoped, signal }),
      apply: outcome => { setState(previous => mergeOutcome(previous, outcome)) },
      visible: () => typeof document === 'undefined' || document.visibilityState === 'visible',
      onVisible: subscribeVisibility,
    })
  }, [scoped, attempt])

  const retry = (): void => { setAttempt(count => count + 1) }
  const confirmStop = (): void => {
    if (scoped === undefined) return
    const target = scoped
    stopRequest.current?.abort()
    const controller = new AbortController()
    stopRequest.current = controller
    setStop({ kind: 'sending' })
    void postStop({ sessionId: target, signal: controller.signal }).then((outcome) => {
      // An answer for a request that was replaced, or for a conversation the
      // panel has left, must not reach this render's state.
      if (stopRequest.current !== controller || scopeRef.current !== target) return
      stopRequest.current = undefined
      if (outcome.kind === 'ok') {
        // The fresh snapshot replaces the polled one without waiting a tick.
        setState({ kind: 'ok', value: outcome.value.snapshot })
        setStoppedLine(outcome.value.stopped)
        setStop({ kind: 'idle' })
        return
      }
      if (outcome.kind === 'auth') {
        setState({ kind: 'auth' })
        setStop({ kind: 'idle' })
        return
      }
      setStop({ kind: 'failed', message: outcome.message })
    })
  }
  const body = state.kind === 'ok' ? state.value : state.kind === 'error' ? state.last : undefined
  const swarmOf = body?.swarm ?? null
  cadence.running = swarmOf?.counts.members.running ?? 0
  // Only a participant that was not on the canvas before plays the entrance.
  const cardIds = swarmOf === null ? [] : drawnCardIds(swarmOf, groupOpen)
  const enteringCards = newParticipants(drawn.cards, cardIds)
  drawn.cards = cardIds
  const nodes: unknown[] = []
  if (state.kind === 'error' && body !== undefined) {
    nodes.push(h('p', { className: 'sb-banner', key: 'banner' }, `${t('errorTitle')}: ${state.message}`))
  }
  if (body === undefined) {
    if (state.kind === 'auth') nodes.push(authState(t))
    else if (state.kind === 'error') nodes.push(errorState(state.message, t, retry))
    else nodes.push(loadingState(t))
  } else if (body.swarm === null) {
    nodes.push(emptyState(t))
  } else {
    const swarm = body.swarm
    const chrome: Chrome = {
      t,
      now: body.generatedAt,
      selected,
      select: (name: string) => { setSelected(previous => (previous === name ? null : name)) },
      openSession: props.openSession,
    }
    nodes.push(
      header(swarm, t, stop, {
        ask: () => { setStop({ kind: 'confirm' }) },
        cancel: () => { setStop({ kind: 'idle' }) },
        confirm: confirmStop,
      }),
      stoppedLine ? h('p', { className: 'sb-note', key: 'stopped' }, t('stoppedLine')) : null,
      stop.kind === 'failed'
        ? h('p', { className: 'sb-stopError', key: 'stop-error' }, t('stopFailed', { reason: stop.message }))
        : null,
      tabs(swarm, tab, setTab, t),
      body.trim === null
        ? null
        : h('p', { className: 'sb-note', key: 'trimmed' }, t('trimmed', {
          posts: body.trim.droppedPosts,
          text: body.trim.textChars,
        })),
      view(swarm, tab, chrome, {
        progressOpen,
        toggleProgress: () => { setProgressOpen(open => !open) },
        board: {
          query: postQuery,
          setQuery: setPostQuery,
          failuresOnly,
          toggleFailures: () => { setFailuresOnly(active => !active) },
        },
        members: { query: memberQuery, setQuery: setMemberQuery },
        graph: {
          enteringCards,
          reveal,
          setReveal,
          mode: graphMode,
          setMode: setGraphMode,
          hovered,
          setHovered,
          groupOpen,
          toggleGroup: () => { setGroupOpen(open => !open) },
        },
      }),
    )
    if (swarm.unreadable.length > 0) {
      nodes.push(h('p', { className: 'sb-note', key: 'unreadable' }, t('unreadable', { count: swarm.unreadable.length })))
      for (const branch of swarm.unreadable) {
        // The view dedupes branches by session and reason, so the key must too.
        nodes.push(h('p', { className: 'sb-note', key: `unreadable-${branch.sessionId}-${branch.reason}` },
          `${branch.path === undefined ? branch.sessionId.slice(0, 8) : `@${branch.path}`} — ${branch.reason}`))
      }
    }
    nodes.push(footView(body.generatedAt, t))
  }
  return h('section', {
    className: 'sb-panel',
    'data-panel': 'swarm-board',
    'aria-label': t('panel'),
  }, ...nodes as ReactNode[])
}

/** Everything one tab needs beyond the payload and the chrome. */
interface ViewState {
  readonly progressOpen: boolean
  readonly toggleProgress: () => void
  readonly board: {
    readonly query: string
    readonly setQuery: (query: string) => void
    readonly failuresOnly: boolean
    readonly toggleFailures: () => void
  }
  readonly members: { readonly query: string; readonly setQuery: (query: string) => void }
  readonly graph: {
    /** Cards whose participant is new in this payload. */
    readonly enteringCards: ReadonlySet<string>
    readonly reveal: number
    readonly setReveal: (reveal: number) => void
    readonly mode: GraphMode
    readonly setMode: (mode: GraphMode) => void
    readonly hovered: string | null
    readonly setHovered: (id: string | null) => void
    readonly groupOpen: boolean
    readonly toggleGroup: () => void
  }
}

/** The tab body for one tab. */
function view(swarm: SnapshotSwarm, tab: PanelTab, chrome: Chrome, state: ViewState): ReactElement {
  switch (tab) {
    case 'overview': return overviewView(swarm, chrome, state.progressOpen, state.toggleProgress)
    case 'board': return boardView(swarm, chrome, state.board)
    case 'members': return membersView(swarm, chrome, state.members)
    case 'graph': return graphView(swarm, chrome, state.graph, state.graph.enteringCards)
  }
}

/** Where the stop action is in its two-step confirm. */
type StopState =
  | { readonly kind: 'idle' }
  | { readonly kind: 'confirm' }
  | { readonly kind: 'sending' }
  | { readonly kind: 'failed'; readonly message: string }

/** What the stop control asks of the panel. */
interface StopActions {
  readonly ask: () => void
  readonly cancel: () => void
  readonly confirm: () => void
}

/** Title on the left; the state chip and the stop action on the right. */
function header(
  swarm: SnapshotSwarm,
  t: SwarmTranslate,
  stop: StopState,
  actions: StopActions,
): ReactElement {
  const chip = statusChip(swarm)
  const label = t(chipLabelKey(chip))
  const title = titleOf(swarm, t)
  return h('header', { className: 'sb-head', key: 'head' },
    h('h1', { className: 'sb-title', title }, title),
    h('div', { className: 'sb-headActions' },
      h('span', {
        className: 'sb-liveChip',
        'data-state': chip,
        title: label,
      },
      h('span', { className: 'sb-liveDot', 'data-state': chip, 'aria-hidden': 'true' }),
      label,
      ),
      // A stopped swarm has nothing left to stop, so the action disappears
      // instead of turning into a disabled control.
      swarm.status === 'closed' ? null : stopControl(stop, actions, t),
    ),
  )
}

/** The stop button, its inline confirm, its in-flight lock and its retry. */
function stopControl(stop: StopState, actions: StopActions, t: SwarmTranslate): ReactElement {
  if (stop.kind === 'confirm') {
    return h('span', { className: 'sb-stopConfirm' },
      h('span', { className: 'sb-stopAsk' }, t('stopAsk')),
      h('button', {
        className: 'sb-stopButton',
        type: 'button',
        'data-tone': 'danger',
        onClick: actions.confirm,
      }, t('stop')),
      h('button', {
        className: 'sb-stopButton',
        type: 'button',
        onClick: actions.cancel,
      }, t('stopCancel')),
    )
  }
  const sending = stop.kind === 'sending'
  return h('button', {
    className: 'sb-stopButton',
    type: 'button',
    disabled: sending,
    'aria-busy': sending ? 'true' : 'false',
    'data-tone': 'quiet',
    onClick: sending ? undefined : actions.ask,
  }, sending ? t('stopping') : t('stop'))
}

/** The tab bar, with a count on the tabs that have one. */
function tabs(
  swarm: SnapshotSwarm,
  tab: PanelTab,
  setTab: (tab: PanelTab) => void,
  t: SwarmTranslate,
): ReactElement {
  const entries: Array<{ tab: PanelTab; label: string; count?: number }> = [
    { tab: 'overview', label: t('tabOverview') },
    { tab: 'board', label: t('tabBoard'), count: swarm.counts.posts },
    { tab: 'members', label: t('tabMembers'), count: swarm.counts.members.total },
    { tab: 'graph', label: t('tabGraph') },
  ]
  return h('nav', { className: 'sb-tabs', role: 'tablist', key: 'tabs' },
    ...entries.map(entry => h('button', {
      className: 'sb-tab',
      type: 'button',
      role: 'tab',
      key: entry.tab,
      'data-tab': entry.tab,
      'data-active': entry.tab === tab ? 'true' : undefined,
      'aria-selected': entry.tab === tab ? 'true' : 'false',
      onClick: () => { setTab(entry.tab) },
    },
    h('span', { className: 'sb-tabLabel' }, entry.label),
    entry.count === undefined ? null : h('span', { className: 'sb-tabCount' }, String(entry.count)),
    )),
  )
}

/** Subscribe to the document becoming visible again. */
function subscribeVisibility(wake: () => void): () => void {
  if (typeof document === 'undefined') return () => {}
  const listener = (): void => {
    if (document.visibilityState === 'visible') wake()
  }
  document.addEventListener('visibilitychange', listener)
  return () => { document.removeEventListener('visibilitychange', listener) }
}

/** The first-load state. */
function loadingState(t: SwarmTranslate): ReactElement {
  return h('div', { className: 'sb-loading', key: 'loading' },
    h('p', { className: 'sb-muted' }, t('loading')),
    h('div', { className: 'sb-skeleton', 'data-width': 'wide' }),
    h('div', { className: 'sb-skeleton', 'data-width': 'narrow' }),
    h('div', { className: 'sb-skeleton' }),
  )
}

/** The refused-credential state. */
function authState(t: SwarmTranslate): ReactElement {
  return h('div', { className: 'sb-emptyState', key: 'auth' },
    h('h1', { className: 'sb-title' }, t('authTitle')),
    h('p', { className: 'sb-goalText' }, t('authBody')),
  )
}

/** A failed read with no earlier body to fall back to. */
function errorState(message: string, t: SwarmTranslate, retry: () => void): ReactElement {
  return h('div', { className: 'sb-emptyState', key: 'error' },
    h('h1', { className: 'sb-title' }, t('errorTitle')),
    h('p', { className: 'sb-goalText' }, message),
    h('button', { className: 'sb-button', type: 'button', onClick: retry }, t('retry')),
  )
}

/** No swarm in this conversation: the start hint. */
function emptyState(t: SwarmTranslate): ReactElement {
  return h('div', { className: 'sb-emptyState', key: 'empty' },
    h('h1', { className: 'sb-title' }, t('emptyTitle')),
    h('p', { className: 'sb-goalText' }, t('emptyBody', { command: '/swarm <task>' })),
  )
}
