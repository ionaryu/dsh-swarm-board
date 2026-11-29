/**
 * The live swarm panel.
 *
 * One poll loop per mounted panel: 2 s while the document is visible, skipped
 * while it is hidden, and disposed with the component (which is itself mounted
 * only while this panel is the selected main panel). The panel names exactly
 * one conversation — the one the user is looking at — and never asks for a
 * list.
 *
 * Every string comes from `props.translate`, the translator this plugin binds
 * for its own namespace. The panel deliberately does not read a synthesized
 * `t` seat: an installed bundle's declared `locale` namespace does not resolve
 * through the shell's seat, and the sidebar label proves the dictionaries and
 * `bind()` themselves are fine.
 * @module dsh-swarm-board/client/panel
 */

import { createElement as h, useEffect, useMemo, useState, type ReactElement } from 'react'
import type { SnapshotBody, SnapshotMember, SnapshotPost, SnapshotSwarm, SnapshotTrim } from '../snapshot-types.ts'
import { fetchSnapshot } from './api.ts'
import type { UseSessions } from './context.ts'
import {
  activityLabelKey,
  briefOf,
  chipLabelKey,
  clockTime,
  countsLine,
  currentLine,
  deliveryFailure,
  memberRoleKey,
  memberStateKey,
  postHead,
  recoveredNotes,
  relativeTime,
  runningLine,
  shortSession,
  statusChip,
  taskOf,
  titleOf,
} from './format.ts'
import type { SwarmTranslate } from './locales.ts'
import { mergeOutcome, type PanelState } from './panel-state.ts'
import { startPolling } from './poll.ts'
import { domStorage, mainViewSessionId, readStoredSessionId } from './session.ts'

/** How often one visible panel re-reads the host. */
export const POLL_INTERVAL_MS = 2_000

/** The panel's injected face. */
export interface SwarmPanelInjected {
  /** Translator bound to this plugin's namespace by the browser half itself. */
  readonly translate: SwarmTranslate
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

  useEffect(() => {
    // No conversation to ask about yet: wait for the shell to name one rather
    // than reading something else.
    if (scoped === undefined) {
      setState({ kind: 'loading' })
      return
    }
    setState({ kind: 'loading' })
    return startPolling({
      interval: POLL_INTERVAL_MS,
      read: signal => fetchSnapshot({ sessionId: scoped, signal }),
      apply: outcome => { setState(previous => mergeOutcome(previous, outcome)) },
      visible: () => typeof document === 'undefined' || document.visibilityState === 'visible',
      onVisible: subscribeVisibility,
    })
  }, [scoped, attempt])

  const retry = (): void => { setAttempt(count => count + 1) }
  const body = state.kind === 'ok' ? state.value : state.kind === 'error' ? state.last : undefined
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
    nodes.push(...swarmState(body, body.swarm, t))
  }
  return h('section', {
    className: 'sb-panel',
    'data-panel': 'swarm-board',
    'aria-label': t('panel'),
  }, ...nodes)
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
    h('p', { className: 'sb-counts' }, t('loading')),
    h('div', { className: 'sb-skeleton', 'data-width': 'wide' }),
    h('div', { className: 'sb-skeleton', 'data-width': 'narrow' }),
    h('div', { className: 'sb-skeleton' }),
  )
}

/** The refused-credential state. */
function authState(t: SwarmTranslate): ReactElement {
  return h('div', { className: 'sb-emptyState', key: 'auth' },
    h('h1', { className: 'sb-title' }, t('authTitle')),
    h('p', { className: 'sb-task' }, t('authBody')),
  )
}

/** A failed read with no earlier body to fall back to. */
function errorState(message: string, t: SwarmTranslate, retry: () => void): ReactElement {
  return h('div', { className: 'sb-emptyState', key: 'error' },
    h('h1', { className: 'sb-title' }, t('errorTitle')),
    h('p', { className: 'sb-task' }, message),
    h('button', { className: 'sb-button', type: 'button', onClick: retry }, t('retry')),
  )
}

/** No swarm in this conversation: the start hint. */
function emptyState(t: SwarmTranslate): ReactElement {
  return h('div', { className: 'sb-emptyState', key: 'empty' },
    h('h1', { className: 'sb-title' }, t('emptyTitle')),
    h('p', { className: 'sb-task' }, t('emptyBody', { command: '/swarm <task>' })),
  )
}

/** One live swarm: header, running line, members, board and footer. */
function swarmState(body: SnapshotBody, swarm: SnapshotSwarm, t: SwarmTranslate): unknown[] {
  const chip = statusChip(swarm)
  const title = titleOf(swarm, t)
  const task = taskOf(swarm, t)
  const now = body.generatedAt
  const nodes: unknown[] = [
    h('header', { className: 'sb-head', key: 'head' },
      h('div', { className: 'sb-titleRow' },
        h('h1', { className: 'sb-title', title }, title),
        h('span', { className: 'sb-chip', 'data-status': chip }, t(chipLabelKey(chip))),
      ),
      // The recovered state is the chip plus these data-driven lines: each one
      // states what the payload actually holds, so the note cannot claim a loss
      // the panel contradicts.
      swarm.recovered
        ? h('div', { className: 'sb-recovered' },
          ...recoveredNotes(swarm, t).map((line, index) => h('p', {
            className: 'sb-recoveredLine',
            key: `recovered-${String(index)}`,
          }, line)))
        : null,
      h('p', { className: 'sb-task', title: task }, task),
      h('p', { className: 'sb-counts' }, countsLine(swarm, t)),
    ),
    h('p', {
      className: 'sb-running',
      key: 'running',
      'data-idle': swarm.running.length === 0 ? 'true' : undefined,
    }, runningLine(swarm, t)),
    body.trim === null ? null : trimNote(body.trim, t),
    h('ul', { className: 'sb-members', key: 'members' },
      coordinatorRow(swarm, t),
      ...swarm.members.map(member => memberRow(member, now, t)),
    ),
    boardState(body, swarm, t),
  ]
  if (swarm.unreadable.length > 0) {
    nodes.push(h('p', { className: 'sb-note', key: 'unreadable' }, t('unreadable', { count: swarm.unreadable.length })))
    for (const branch of swarm.unreadable) {
      nodes.push(h('p', { className: 'sb-note', key: `unreadable-${branch.sessionId}` },
        `${branch.path === undefined ? shortSession(branch.sessionId) : `@${branch.path}`} — ${branch.reason}`))
    }
  }
  nodes.push(footState(body, t))
  return nodes
}

/** How much the byte budget cut out of this response. */
function trimNote(trim: SnapshotTrim, t: SwarmTranslate): ReactElement {
  return h('p', { className: 'sb-note', key: 'trimmed' }, t('trimmed', {
    posts: trim.droppedPosts,
    text: trim.textChars,
  }))
}

/** The coordinator's own row, read from the conversation the reader is in. */
function coordinatorRow(swarm: SnapshotSwarm, t: SwarmTranslate): ReactElement {
  return h('li', { className: 'sb-member', key: 'coordinator', 'data-state': swarm.coordinator.activity },
    h('div', { className: 'sb-memberHead' },
      h('span', { className: 'sb-name' }, `@${swarm.coordinator.name}`),
      h('span', { className: 'sb-role' }, t('roleCoordinator')),
      h('span', { className: 'sb-state', 'data-state': swarm.coordinator.activity },
        t(activityLabelKey(swarm.coordinator.activity))),
    ),
    h('p', { className: 'sb-session', title: swarm.coordinator.sessionId }, t('thisConversation')),
  )
}

/** One member: name, role, state, what it is doing now, its brief, its session. */
function memberRow(member: SnapshotMember, now: number, t: SwarmTranslate): ReactElement {
  const brief = briefOf(member, t)
  const current = currentLine(member.current, now, t)
  return h('li', { className: 'sb-member', key: member.name, 'data-state': member.state },
    h('div', { className: 'sb-memberHead' },
      h('span', { className: 'sb-name' }, `@${member.name}`),
      h('span', { className: 'sb-role' }, t(memberRoleKey(member.role))),
      h('span', {
        className: 'sb-state',
        'data-state': member.state,
        'data-unknown': member.activity === 'unknown' ? 'true' : undefined,
        title: member.activity === 'unknown' ? t('stateUnknown') : undefined,
      }, t(memberStateKey(member.state))),
    ),
    // What the member is doing now is the row's primary line; its brief is
    // standing context underneath.
    current === undefined
      ? null
      : h('p', {
        className: 'sb-current',
        'data-kind': member.current?.kind,
        title: member.current?.kind === 'message' ? member.current.snippet : undefined,
      }, current),
    h('p', {
      className: 'sb-brief',
      title: member.briefTruncated && !member.briefRecovered ? brief : undefined,
    },
    h('span', { className: 'sb-goal' }, t('goalLabel')),
    ' ',
    brief,
    ),
    h('p', { className: 'sb-session', title: member.sessionId }, t('session', { id: shortSession(member.sessionId) })),
  )
}

/** The board: a feed card, newest post first, each with its failed deliveries. */
function boardState(body: SnapshotBody, swarm: SnapshotSwarm, t: SwarmTranslate): ReactElement {
  const posts = [...swarm.posts].reverse()
  const nodes: unknown[] = [h('h2', { className: 'sb-subhead', key: 'subhead' }, t('board'))]
  if (swarm.boardFromSession) {
    nodes.push(h('p', { className: 'sb-note', key: 'rebuilt' }, t('boardRebuilt')))
    // The rebuilt board is a view of the log: the record the tools read is
    // still empty, and saying so is cheaper than pretending the two agree.
    nodes.push(h('p', { className: 'sb-note', key: 'rebuiltRecord' }, t('boardToolsRecord')))
  }
  if (swarm.board.dropped > 0) {
    nodes.push(h('p', { className: 'sb-note', key: 'held' }, t('boardHeld', {
      first: swarm.board.heldFirst,
      last: swarm.board.heldLast,
      written: swarm.board.written,
    })))
  }
  if (posts.length === 0) {
    nodes.push(h('p', { className: 'sb-empty', key: 'empty' }, t('boardEmpty')))
  } else {
    nodes.push(h('ol', { className: 'sb-feed', key: 'feed' },
      ...posts.map(post => postRow(post, body.generatedAt, t))))
  }
  return h('section', { className: 'sb-board', key: 'board' }, ...nodes)
}

/** One board post. */
function postRow(post: SnapshotPost, now: number, t: SwarmTranslate): ReactElement {
  const head = postHead(post)
  const failure = deliveryFailure(post, t)
  const speaker = head.notice ? t('notice') : `@${head.speaker}`
  return h('li', { className: 'sb-post', key: post.seq, 'data-notice': head.notice ? 'true' : undefined },
    h('div', { className: 'sb-postHead' },
      h('span', { className: 'sb-seq' }, head.seq),
      h('span', { className: 'sb-speaker' }, speaker),
      head.audience === undefined ? null : h('span', { className: 'sb-audience' }, `→ ${head.audience}`),
      h('span', { className: 'sb-time' }, relativeTime(post.time, now, t)),
    ),
    h('p', { className: 'sb-text' }, post.text),
    post.truncated ? h('p', { className: 'sb-note' }, t('postTruncated')) : null,
    failure === undefined ? null : h('p', { className: 'sb-failure' }, failure),
  )
}

/** When this body was read. */
function footState(body: SnapshotBody, t: SwarmTranslate): ReactElement {
  return h('footer', { className: 'sb-foot', key: 'foot' }, t('updated', { time: clockTime(body.generatedAt) }))
}
