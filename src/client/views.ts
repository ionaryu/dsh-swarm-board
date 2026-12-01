/**
 * The panel's four tab bodies.
 *
 * Each view is a pure function of the payload, its own local state, and the
 * translator, so a tab can be rendered, filtered or plotted in a test without a
 * browser. Nothing here invents a fact: every number and every row comes from a
 * payload field the host sent.
 * @module dsh-swarm-board/client/views
 */

import { createElement as h, type ReactElement } from 'react'
import type { SnapshotMember, SnapshotPost, SnapshotSwarm } from '../snapshot-types.ts'
import { avatar } from './avatar.ts'
import {
  codeSegments,
  filterMembers,
  filterPosts,
  memberGroups,
  runningMembers,
  taskProgress,
  threads,
} from './derive.ts'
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
  shortSession,
  statusChip,
  taskOf,
  titleOf,
} from './format.ts'
import { graphLayout, spanLabel } from './graph.ts'
import {
  GROUP_MIN,
  HUB_AVATAR_Y,
  HIVE_HEIGHT,
  HIVE_WIDTH,
  captionBaselines,
  hiveLayout,
  type HiveEdge,
  type HiveNode,
} from './hive.ts'
import { clipLine, hubActivityDetail, nodeSubtitle, tickerLine } from './live.ts'
import type { SwarmTranslate } from './locales.ts'

/** Everything one view needs beyond the payload. */
export interface Chrome {
  readonly t: SwarmTranslate
  /** Time this body was read, for every relative label. */
  readonly now: number
  /** The member the user picked in the team row, if any. */
  readonly selected: string | null
  /** Pick a member. */
  readonly select: (name: string) => void
  /** Reveal a participant's own session, when the shell offers navigation. */
  readonly openSession?: (sessionId: string) => void
}

/** Local state the Board tab owns. */
export interface BoardState {
  readonly query: string
  readonly setQuery: (query: string) => void
  readonly failuresOnly: boolean
  readonly toggleFailures: () => void
}

/** Local state the Members tab owns. */
export interface MembersState {
  readonly query: string
  readonly setQuery: (query: string) => void
}

/** Local state the Graph tab owns. */
export interface GraphState {
  /** How many of the plotted posts the timeline reveals. */
  readonly reveal: number
  readonly setReveal: (reveal: number) => void
  /** Which body the tab shows: the hive or the lane timeline. */
  readonly mode: GraphMode
  readonly setMode: (mode: GraphMode) => void
  /** The node or edge the pointer or keyboard focus is on, by id. */
  readonly hovered: string | null
  readonly setHovered: (id: string | null) => void
  /** The waiting group is expanded into its members. */
  readonly groupOpen: boolean
  readonly toggleGroup: () => void
  /** A post that arrived while the panel was open, flashed once. */
  readonly flashSeq: number | null
}

/** The two Graph bodies. */
export type GraphMode = 'hive' | 'timeline'

/** The name every board participant goes by for the coordinator. */
const COORDINATOR = 'lead'

/** A small caption line. */
function caption(text: string): ReactElement {
  return h('p', { className: 'sb-caption' }, text)
}

/** A member chip: avatar plus `@name`, clickable. */
function memberChip(member: SnapshotMember, chrome: Chrome): ReactElement {
  return h('button', {
    className: 'sb-memberChip',
    type: 'button',
    'data-selected': chrome.selected === member.name ? 'true' : undefined,
    title: `@${member.name}`,
    'aria-label': `@${member.name}`,
    onClick: () => { chrome.select(member.name) },
  }, avatar(member.name, { size: 20 }), h('span', { className: 'sb-chipName' }, `@${member.name}`))
}

/** The task line of one member: what it is doing, worded here. */
function taskLine(member: SnapshotMember, chrome: Chrome): string {
  const current = currentLine(member.current, chrome.now, chrome.t)
  return current ?? chrome.t('currentUnknown')
}

/**
 * The dim sub-line of a running row.
 *
 * The payload carries a tool name and the event time; the tool name already
 * reads in the task line, so the sub-line is when that event happened. A
 * member whose session could not be read has no sub-line at all.
 */
function subLine(member: SnapshotMember, chrome: Chrome): string | undefined {
  if (member.current === null) return undefined
  return relativeTime(member.current.at, chrome.now, chrome.t)
}

/**
 * One member's goal as it reads inline.
 *
 * The payload's summary is the assignment without the kickoff preamble; when it
 * is empty the member has no recoverable goal, so the panel's own explanation
 * stands in. The full brief travels as the element's tooltip.
 * @param member - the member view.
 * @param t - translate function.
 * @returns the inline goal text.
 */
function goalText(member: SnapshotMember, t: SwarmTranslate): string {
  return member.goalSummary !== '' ? member.goalSummary : briefOf(member, t)
}

/** The Overview tab. */
export function overviewView(
  swarm: SnapshotSwarm,
  chrome: Chrome,
  progressOpen: boolean,
  toggleProgress: () => void,
): ReactElement {
  const { t } = chrome
  const progress = taskProgress(swarm)
  const running = runningMembers(swarm)
  const threadCards = threads(swarm, t)
  const chip = statusChip(swarm)
  const nodes: unknown[] = [
    // GOAL
    h('section', { className: 'sb-card sb-goalCard', key: 'goal' },
      h('div', { className: 'sb-cardHead' },
        caption(t('goalCaption')),
        h('span', { className: 'sb-chip', 'data-status': chip }, t(chipLabelKey(chip))),
      ),
      h('h2', { className: 'sb-goalTitle', title: titleOf(swarm, t) }, titleOf(swarm, t)),
      h('p', { className: 'sb-goalText' }, taskOf(swarm, t)),
      swarm.recovered
        ? h('div', { className: 'sb-recovered' },
          ...recoveredNotes(swarm, t).map((line, index) => h('p', {
            className: 'sb-recoveredLine',
            key: `recovered-${String(index)}`,
          }, line)))
        : null,
      h('p', { className: 'sb-meta' }, countsLine(swarm, t)),
    ),
    // Running
    h('section', { className: 'sb-card', key: 'running' },
      h('div', { className: 'sb-cardHead' },
        h('h3', { className: 'sb-cardTitle' }, t('runningCount', { count: running.length })),
        h('span', { className: 'sb-liveDot', 'data-live': running.length > 0 ? 'true' : undefined }),
      ),
      running.length === 0
        ? h('p', { className: 'sb-muted' }, t('runningNone'))
        : h('ul', { className: 'sb-runRows' }, ...running.map(member => h('li', {
          className: 'sb-runRow',
          key: member.name,
          'data-kind': member.current?.kind,
        },
        h('span', { className: 'sb-spinner', 'aria-hidden': 'true' }),
        h('div', { className: 'sb-runBody' },
          h('p', { className: 'sb-runTask', title: taskLine(member, chrome) }, taskLine(member, chrome)),
          subLine(member, chrome) === undefined
            ? null
            : h('p', { className: 'sb-runSub' }, subLine(member, chrome) ?? ''),
        ),
        memberChip(member, chrome),
        ))),
    ),
    // Progress
    h('section', { className: 'sb-card', key: 'progress' },
      h('button', {
        className: 'sb-cardHead sb-cardToggle',
        type: 'button',
        'aria-expanded': progressOpen ? 'true' : 'false',
        onClick: toggleProgress,
      },
      h('span', { className: 'sb-cardTitle' }, t('membersReported', { done: progress.done.length, total: progress.total })),
      h('span', { className: 'sb-chevron', 'data-open': progressOpen ? 'true' : undefined }, '›'),
      ),
      // A rebuilt board holds only the coordinator's posts, so "not reported
      // yet" is the board's state rather than the members' work.
      swarm.restored
        ? h('p', { className: 'sb-note', 'data-note': 'restored' }, t('boardRestored'))
        : swarm.boardFromSession
          ? h('p', { className: 'sb-note' }, t('boardRebuiltProgress'))
        : null,
      progressOpen && progress.done.length > 0
        ? h('ul', { className: 'sb-taskRows' }, ...progress.done.map(member => h('li', {
          className: 'sb-taskRow',
          key: `done-${member.name}`,
        },
        h('span', { className: 'sb-check', 'aria-hidden': 'true' }, '✓'),
        h('div', { className: 'sb-taskBody' },
          h('p', { className: 'sb-taskText', title: briefOf(member, t) }, goalText(member, t)),
          h('p', { className: 'sb-taskSub' }, member.posts.lastText ?? t('threadNoPost')),
        ),
        memberChip(member, chrome),
        )))
        : null,
      h('div', { className: 'sb-upNext' },
        caption(t('tasksUpNext', { count: progress.next.length })),
        progress.next.length === 0
          ? h('p', { className: 'sb-muted' }, t('noMatch'))
          : h('ul', { className: 'sb-nextRows' }, ...progress.next.map(member => h('li', {
            className: 'sb-nextRow',
            key: `next-${member.name}`,
          },
          h('span', { className: 'sb-circle', 'aria-hidden': 'true' }),
          h('div', { className: 'sb-taskBody' },
            h('p', { className: 'sb-taskText', title: briefOf(member, t) }, goalText(member, t)),
          ),
          memberChip(member, chrome),
          ))),
      ),
    ),
  ]

  // Threads
  nodes.push(h('section', { className: 'sb-section', key: 'threads' },
    h('h3', { className: 'sb-sectionTitle' }, t('threads')),
    threadCards.length === 0
      ? h('p', { className: 'sb-muted' }, t('noMatch'))
      : h('ul', { className: 'sb-threads' }, ...threadCards.map(thread => h('li', {
        className: 'sb-thread',
        key: `thread-${thread.member.name}`,
        'aria-label': thread.label,
      },
      h('div', { className: 'sb-threadHead' },
        h('span', { className: 'sb-state', 'data-state': thread.member.state }, t(memberStateKey(thread.member.state))),
        h('span', { className: 'sb-threadFraction' }, thread.fraction),
      ),
      h('p', { className: 'sb-threadDesc', title: briefOf(thread.member, t) }, goalText(thread.member, t)),
      thread.now === null
        ? null
        : h('p', { className: 'sb-threadNow' }, t('threadNow', { text: thread.now })),
      ))),
  ))

  // The team
  nodes.push(h('section', { className: 'sb-section', key: 'team' },
    h('h3', { className: 'sb-sectionTitle' }, t('team')),
    h('div', { className: 'sb-coordinator' },
      avatar(COORDINATOR, { size: 40, large: true }),
      h('div', { className: 'sb-coordinatorBody' },
        h('p', { className: 'sb-name' }, `@${swarm.coordinator.name}`),
        h('p', { className: 'sb-role' }, t('roleCoordinator')),
        h('p', { className: 'sb-muted' }, t('thisConversation')),
      ),
    ),
    h('ul', { className: 'sb-teamRow' }, ...swarm.members.map(member => h('li', {
      className: 'sb-teamCell',
      key: `team-${member.name}`,
    },
    h('button', {
      className: 'sb-avatarButton',
      type: 'button',
      'aria-label': `@${member.name}`,
      'aria-pressed': chrome.selected === member.name ? 'true' : 'false',
      'data-selected': chrome.selected === member.name ? 'true' : undefined,
      onClick: () => { chrome.select(member.name) },
    }, avatar(member.name, { size: 40, selected: chrome.selected === member.name })),
    h('span', { className: 'sb-teamName' }, `@${member.name}`),
    ))),
  ))

  return h('div', { className: 'sb-view sb-overview' }, ...nodes)
}

/** The Board tab. */
export function boardView(swarm: SnapshotSwarm, chrome: Chrome, state: BoardState): ReactElement {
  const { t } = chrome
  const visible = filterPosts(swarm.posts, state.query, state.failuresOnly)
  // Newest first, with a "New" divider before the newest post.
  const ordered = visible.slice().sort((left, right) => right.seq - left.seq)
  const nodes: unknown[] = [
    h('div', { className: 'sb-toolbar', key: 'toolbar' },
      h('input', {
        className: 'sb-search',
        type: 'search',
        placeholder: t('searchPosts'),
        'aria-label': t('searchPosts'),
        value: state.query,
        onInput: (event: { currentTarget: { value: string } }) => { state.setQuery(event.currentTarget.value) },
      }),
      h('button', {
        className: 'sb-iconButton',
        type: 'button',
        title: t('onlyFailures'),
        'aria-label': t('onlyFailures'),
        'aria-pressed': state.failuresOnly ? 'true' : 'false',
        'data-active': state.failuresOnly ? 'true' : undefined,
        onClick: state.toggleFailures,
      }, h('svg', {
        className: 'sb-iconFilter',
        width: 14,
        height: 14,
        viewBox: '0 0 14 14',
        'aria-hidden': 'true',
        fill: 'currentColor',
      }, h('path', { d: 'M1.5 3h11L8.4 7.6v3.9L5.6 10V7.6z' }))),
    ),
  ]
  if (swarm.boardFromSession) {
    nodes.push(h('p', { className: 'sb-note', key: 'rebuilt' }, t('boardRebuilt')))
    nodes.push(h('p', { className: 'sb-note', key: 'rebuiltRecord' }, t('boardToolsRecord')))
  }
  if (swarm.board.dropped > 0) {
    nodes.push(h('p', { className: 'sb-note', key: 'held' }, t('boardHeld', {
      first: swarm.board.heldFirst,
      last: swarm.board.heldLast,
      written: swarm.board.written,
    })))
  }
  if (ordered.length === 0) {
    nodes.push(h('p', { className: 'sb-empty', key: 'empty' }, t('noMatch')))
  } else {
    const rows: unknown[] = []
    ordered.forEach((post, index) => {
      if (index === 0 && ordered.length > 1) {
        rows.push(h('li', { className: 'sb-newDivider', key: 'new-post' }, t('newPost')))
      }
      rows.push(postRow(post, chrome))
    })
    nodes.push(h('ol', { className: 'sb-feed', key: 'feed' }, ...rows))
  }
  return h('div', { className: 'sb-view sb-boardView' }, ...nodes)
}

/** One board post: who, to whom, when, the body, and any failed delivery. */
function postRow(post: SnapshotPost, chrome: Chrome): ReactElement {
  const { t } = chrome
  const head = postHead(post)
  const failure = deliveryFailure(post, t)
  const speaker = head.notice ? t('notice') : head.speaker
  return h('li', {
    className: 'sb-post',
    key: `post-${String(post.seq)}`,
    'data-notice': head.notice ? 'true' : undefined,
  },
  h('div', { className: 'sb-postHead' },
    avatar(head.notice ? 'swarm' : head.speaker, { size: 20 }),
    h('div', { className: 'sb-postByline' },
      h('p', { className: 'sb-postBy' },
        h('span', { className: 'sb-name' }, `@${speaker}`),
        head.audience === undefined ? null : h('span', { className: 'sb-audience' }, ` → ${head.audience}`),
      ),
      h('p', { className: 'sb-postMeta' }, t('postMeta', {
        seq: head.seq,
        time: relativeTime(post.time, chrome.now, t),
      })),
    ),
  ),
  h('p', { className: 'sb-postText' }, ...codeSegments(post.text).map((segment, index) => (segment.code
    ? h('code', { className: 'sb-code', key: `code-${String(index)}` }, segment.text)
    : segment.text))),
  post.truncated ? h('p', { className: 'sb-note' }, t('postTruncated')) : null,
  failure === undefined ? null : h('p', { className: 'sb-failure' }, failure),
  )
}

/** The Members tab. */
export function membersView(swarm: SnapshotSwarm, chrome: Chrome, state: MembersState): ReactElement {
  const { t } = chrome
  const visible = filterMembers(swarm.members, state.query)
  const groups = memberGroups({ ...swarm, members: visible })
  const row = (member: SnapshotMember): ReactElement => h('li', {
    className: 'sb-memberRow',
    key: `member-${member.name}`,
    'data-state': member.state,
    'data-selected': chrome.selected === member.name ? 'true' : undefined,
  },
  avatar(member.name, { size: 20, selected: chrome.selected === member.name }),
  h('div', { className: 'sb-memberMain' },
    h('p', { className: 'sb-memberLine' },
      h('span', { className: 'sb-name' }, `@${member.name}`),
      h('span', { className: 'sb-role' }, t(memberRoleKey(member.role))),
    ),
    h('p', { className: 'sb-memberTask', title: briefOf(member, t) }, goalText(member, t)),
    h('p', { className: 'sb-memberSub' }, member.posts.lastText ?? t('threadNoPost')),
  ),
  h('div', { className: 'sb-memberRight' },
    h('p', { className: 'sb-session', title: member.sessionId }, t('session', { id: shortSession(member.sessionId) })),
    h('p', { className: 'sb-postCount' }, member.posts.count === 1 ? t('postsOne') : t('posts', { count: member.posts.count })),
  ),
  )
  const coordinator: ReactElement = h('li', {
    className: 'sb-memberRow sb-coordinatorRow',
    key: 'coordinator',
  },
  avatar(COORDINATOR, { size: 20, large: true }),
  h('div', { className: 'sb-memberMain' },
    h('p', { className: 'sb-memberLine' },
      h('span', { className: 'sb-name' }, `@${swarm.coordinator.name}`),
      h('span', { className: 'sb-role' }, t('roleCoordinator')),
      h('span', { className: 'sb-state', 'data-state': swarm.coordinator.activity },
        t(activityLabelKey(swarm.coordinator.activity))),
    ),
    h('p', { className: 'sb-memberTask' }, t('thisConversation')),
    h('p', { className: 'sb-memberSub' }, swarm.coordinator.posts.count === 1
      ? t('postsOne')
      : t('posts', { count: swarm.coordinator.posts.count })),
  ),
  h('div', { className: 'sb-memberRight' },
    h('p', { className: 'sb-session', title: swarm.coordinator.sessionId }, t('thisConversation')),
    h('p', { className: 'sb-postCount' }, swarm.coordinator.posts.count === 1
      ? t('postsOne')
      : t('posts', { count: swarm.coordinator.posts.count })),
  ),
  )
  const group = (label: string, members: readonly SnapshotMember[], key: string): ReactElement =>
    h('section', { className: 'sb-group', key },
      h('h3', { className: 'sb-groupTitle' }, `${label} · ${String(members.length)}`),
      h('ul', { className: 'sb-memberList' }, ...members.map(row)),
    )
  return h('div', { className: 'sb-view sb-membersView' },
    h('div', { className: 'sb-toolbar' },
      h('input', {
        className: 'sb-search',
        type: 'search',
        placeholder: t('searchMembers'),
        'aria-label': t('searchMembers'),
        value: state.query,
        onInput: (event: { currentTarget: { value: string } }) => { state.setQuery(event.currentTarget.value) },
      }),
    ),
    h('ul', { className: 'sb-memberList sb-coordinatorList' }, coordinator),
    group(t('groupActive'), groups.active, 'active'),
    group(t('groupStandingBy'), groups.standingBy, 'standingBy'),
  )
}

/** Plot width in view units; the SVG scales uniformly to the card width. */
const PLOT_WIDTH = 640
/** Plot height in view units. */
const PLOT_HEIGHT = 220
/** Left gutter reserved for lane labels. */
const PLOT_GUTTER = 96

/** The Graph tab: one header with the board's totals and the body switch. */
export function graphView(
  swarm: SnapshotSwarm,
  chrome: Chrome,
  state: GraphState,
  enteringEdges: ReadonlySet<string> = new Set(),
): ReactElement {
  const { t } = chrome
  const span = boardSpan(swarm.posts)
  const modes: Array<{ mode: GraphMode; label: string }> = [
    { mode: 'hive', label: t('hiveMode') },
    { mode: 'timeline', label: t('timelineMode') },
  ]
  return h('div', { className: 'sb-view sb-graphView', 'data-mode': state.mode },
    h('div', { className: 'sb-graphHead' },
      h('div', { className: 'sb-graphLead' },
        swarm.status === 'closed'
          ? null
          : h('span', { className: 'sb-liveDot sb-liveDotPulse', 'aria-hidden': 'true', 'data-open': 'true' }),
        h('p', { className: 'sb-graphSummary' }, t('graphSummary', {
          posts: swarm.posts.length,
          span: spanLabel(span),
        })),
      ),
      h('div', { className: 'sb-modes', role: 'group', 'aria-label': t('graphMode') },
        ...modes.map(entry => h('button', {
          className: 'sb-mode',
          key: entry.mode,
          type: 'button',
          'data-mode': entry.mode,
          'data-active': state.mode === entry.mode ? 'true' : undefined,
          'aria-pressed': state.mode === entry.mode,
          onClick: () => { state.setMode(entry.mode) },
        }, entry.label)),
      ),
    ),
    // A rebuilt board holds only the coordinator's posts, which is exactly what
    // the graph is missing, so it says so where the drawing starts.
    swarm.restored
      ? h('p', { className: 'sb-note', 'data-note': 'restored' }, t('boardRestored'))
      : swarm.boardFromSession ? h('p', { className: 'sb-note' }, t('boardRebuiltProgress')) : null,
    state.mode === 'hive'
      ? hiveBody(swarm, chrome, state, enteringEdges)
      : timelineBody(swarm, chrome, state),
  )
}

/** How long the board's posts span, in milliseconds. */
function boardSpan(posts: readonly SnapshotPost[]): number {
  if (posts.length < 2) return 0
  return Math.max(0, posts[posts.length - 1]!.time - posts[0]!.time)
}

/** The hive body: the node-link drawing, its ticker, legend and selection card. */
function hiveBody(
  swarm: SnapshotSwarm,
  chrome: Chrome,
  state: GraphState,
  enteringEdges: ReadonlySet<string>,
): ReactElement {
  const { t } = chrome
  const graph = hiveLayout({
    coordinator: swarm.coordinator,
    members: swarm.members,
    posts: swarm.posts,
    expanded: state.groupOpen,
  })
  const selected = chrome.selected === null
    ? undefined
    : graph.nodes.find(node => node.kind === 'member' && node.id === chrome.selected)?.member ?? undefined
  const dimmed = (edge: HiveEdge): boolean => {
    if (state.hovered === null) return false
    if (state.hovered === edge.id) return false
    return state.hovered !== edge.from && state.hovered !== edge.to
  }
  const legend: Array<{ key: string; text: string; kind: string }> = [
    { key: 'posted', text: t('graphLegendDone'), kind: 'done' },
    { key: 'failed', text: t('graphLegendFailed'), kind: 'failed' },
    { key: 'waiting', text: t('graphLegendWaiting'), kind: 'waiting' },
  ]
  const ticker = tickerLine(swarm, chrome.now, t)
  // The group node disappears while expanded, so the way back is its own
  // control; it appears only when collapsing would really collapse something.
  const waitingCount = swarm.members
    .filter(member => member.state !== 'killed' && member.state !== 'running' && member.posts.count === 0)
    .length
  const canCollapse = state.groupOpen && waitingCount >= GROUP_MIN
  return h('div', { className: 'sb-hiveBody' },
    graph.members === 0
      ? h('p', { className: 'sb-note' }, t('hiveEmptyMembers'))
      : null,
    swarm.posts.length === 0
      ? h('p', { className: 'sb-note' }, t('hiveEmptyPosts'))
      : null,
    h('svg', {
      className: 'sb-hive',
      viewBox: `0 0 ${String(HIVE_WIDTH)} ${String(HIVE_HEIGHT)}`,
      role: 'group',
      'aria-label': t('hiveLabel'),
      preserveAspectRatio: 'xMidYMid meet',
    },
    ...graph.edges.map(edge => hiveEdge(edge, dimmed(edge), state, enteringEdges.has(edge.id))),
    ...graph.nodes.map(node => hiveNode(node, swarm, chrome, state, selected?.name)),
    ),
    // One line that changes even when the geometry does not.
    h('p', { className: 'sb-ticker', 'data-kind': ticker.kind }, ticker.text),
    canCollapse
      ? h('button', {
        className: 'sb-button sb-hiveCollapse',
        type: 'button',
        onClick: state.toggleGroup,
      }, t('hiveGroupCollapse'))
      : null,
    h('ul', { className: 'sb-legend' }, ...legend.map(entry => h('li', {
      className: 'sb-legendItem',
      key: entry.key,
      'data-kind': entry.kind,
    },
    h('span', { className: 'sb-legendSwatch', 'data-kind': entry.kind, 'aria-hidden': 'true' }),
    entry.text,
    ))),
    selected === undefined ? null : selectionCard(selected, chrome),
  )
}

/** One aggregated edge, with its hit area, tooltip and newest-post label. */
function hiveEdge(edge: HiveEdge, dim: boolean, state: GraphState, enters: boolean): ReactElement {
  return h('g', {
    key: `edge-${edge.id}`,
    className: 'sb-hiveEdgeGroup',
    'data-edge': edge.id,
    // Only a pair that is new in this payload draws in; a settled edge must not
    // replay the entrance on every poll.
    'data-enter': enters ? 'true' : undefined,
    'data-dim': dim ? 'true' : undefined,
    'data-flash': state.flashSeq !== null && edge.seq === state.flashSeq ? 'true' : undefined,
    tabIndex: 0,
    role: 'img',
    'aria-label': edgeAria(edge),
    onMouseEnter: () => { state.setHovered(edge.id) },
    onMouseLeave: () => { state.setHovered(null) },
    onFocus: () => { state.setHovered(edge.id) },
    onBlur: () => { state.setHovered(null) },
  },
  h('path', { className: 'sb-hiveEdgeHit', d: edge.path }),
  h('path', {
    className: 'sb-hiveEdge',
    // The paint contract decides tone, width, opacity and dash; the stylesheet
    // only maps a tone to a theme token.
    'data-tone': edge.style.tone,
    'data-dash': edge.style.dash,
    'data-animated': edge.style.animated ? 'true' : undefined,
    d: edge.path,
    'stroke-width': edge.style.width,
    fill: 'none',
    // The drawn length feeds the draw-in animation, and the opacity is the
    // contract's number rather than a stylesheet guess.
    style: { opacity: edge.style.opacity, '--sb-edge-len': `${String(edge.length)}px` },
  }, edge.reason === null ? null : h('title', null, edge.reason)),
  edge.newest && edge.labelX !== null && edge.labelY !== null
    ? h('text', {
      className: 'sb-hiveSeq',
      x: edge.labelX,
      y: edge.labelY,
      'text-anchor': 'middle',
      'dominant-baseline': 'middle',
    }, `#${String(edge.seq ?? '')}`)
    : null,
  )
}

/** Accessible name of one edge: who posted to whom, and how often. */
function edgeAria(edge: HiveEdge): string {
  return `@${edge.from} -> @${edge.to}: ${String(edge.count)}`
}

/**
 * One node: its state ring, its avatar or group count, its name, its live
 * subtitle and its post count.
 */
function hiveNode(
  node: HiveNode,
  swarm: SnapshotSwarm,
  chrome: Chrome,
  state: GraphState,
  selected: string | undefined,
): ReactElement {
  const { t } = chrome
  const member = node.member
  const group = node.group
  const posts = t(node.posts === 1 ? 'postsOne' : 'posts', { count: node.posts })
  // The layout measured how much room this node's caption has before it would
  // reach another circle; the ticker and the tooltip carry the whole line.
  const band = captionBaselines(node.labelSide, node.radius)
  const subtitle = clipLine(group !== null
    ? groupSubtitle(group.roles, group.size, t)
    : nodeSubtitle({ member: member ?? undefined, coordinator: swarm.coordinator, swarm, now: chrome.now }, t), node.labelChars)
  const title = group === null ? `@${node.name}` : t('hiveGroupTitle', { count: group.size })
  const label = group !== null
    ? t('hiveGroupLabel', { count: group.size, roles: groupRoles(group.roles, t) })
    : member === null
      ? t('hiveCoordinatorLabel', { name: node.name, posts })
      : t('hiveNodeLabel', { name: node.name, role: t(memberRoleKey(member.role)), posts })
  const interactive = member !== null || group !== null
  const activate = (): void => {
    if (group !== null) state.toggleGroup()
    else if (member !== null) chrome.select(node.id)
  }
  return h('g', {
    key: `node-${node.id}`,
    className: 'sb-hiveNode',
    'data-node': node.id,
    'data-kind': node.kind,
    'data-state': node.state,
    'data-selected': selected === node.id ? 'true' : undefined,
    'data-group': group === null ? undefined : state.groupOpen ? 'open' : 'closed',
    transform: `translate(${String(node.x)} ${String(node.y)})`,
    tabIndex: interactive ? 0 : -1,
    role: interactive ? 'button' : 'img',
    'aria-label': label,
    'aria-pressed': member === null ? undefined : selected === node.id,
    'aria-expanded': group === null ? undefined : state.groupOpen,
    // The caption inside the hub's circle is a word; the tooltip keeps the whole
    // statement, including the full activity phrase.
    title: node.kind === 'coordinator' && swarm.status !== 'closed'
      ? `${title} · ${hubActivityDetail(swarm.coordinator.activity, t)}`
      : `${title} · ${subtitle}`,
    onMouseEnter: () => { state.setHovered(node.id) },
    onMouseLeave: () => { state.setHovered(null) },
    onFocus: () => { state.setHovered(node.id) },
    onBlur: () => { state.setHovered(null) },
    onClick: interactive ? activate : undefined,
    onKeyDown: interactive
      ? (event: { key?: string, preventDefault?: () => void }) => {
        if (event.key !== 'Enter' && event.key !== ' ') return
        event.preventDefault?.()
        activate()
      }
      : undefined,
  },
  // The body carries the entrance animation, so the group's own translate
  // attribute is never overridden by a CSS transform.
  h('g', { className: 'sb-hiveNodeBody' },
    h('circle', { className: 'sb-hiveRing', r: node.radius + 5 }),
    h('circle', { className: 'sb-hiveDisc', r: node.radius }),
    group === null
      ? h('g', {
        className: 'sb-hiveAvatar',
        // The hub's avatar owns the top band of its disc; a ring node's avatar
        // fills the middle of its circle.
        transform: node.labelSide === 'inside'
          ? `translate(${String(-node.avatarSize / 2)} ${String(HUB_AVATAR_Y - node.avatarSize / 2)})`
          : `translate(${String(-node.avatarSize / 2)} ${String(-node.avatarSize / 2)})`,
      }, avatar(node.name, { size: node.avatarSize, large: node.kind === 'coordinator' }))
      // The caption already says "5 waiting", so the circle carries the expand
      // affordance instead of repeating the count.
      : h('path', {
        className: 'sb-hiveGroupGlyph',
        d: 'M -6 -3 L 0 3 L 6 -3',
        fill: 'none',
        'stroke-width': 2,
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
      }),
    // The layout decided which side the caption hangs on and where the badge
    // sits, so nothing here can drift back into the edge corridor.
    h('text', {
      className: 'sb-hiveName',
      x: node.captionX,
      y: band.name,
      'text-anchor': node.captionAnchor,
    }, clipLine(title, node.nameChars)),
    // A ring that leaves no room hides the subtitle instead of writing it over
    // a neighbour; the tooltip and the ticker still carry the line.
    node.labelChars === 0
      ? null
      : h('text', {
        className: 'sb-hiveSubtitle',
        x: node.captionX,
        y: band.subtitle,
        'text-anchor': node.captionAnchor,
      }, subtitle),
    node.posts === 0
      ? null
      : h('g', {
        className: 'sb-hiveBadge',
        'data-side': node.labelSide,
        transform: `translate(${String(node.badge.x)} ${String(node.badge.y)})`,
      },
      h('circle', { r: 9 }),
      h('text', { y: 3.5, 'text-anchor': 'middle' }, String(node.posts)),
      ),
  ),
  )
}

/** The role breakdown of a group as one line: the most common role, then the rest. */
function groupRoles(
  roles: ReadonlyArray<{ readonly role: SnapshotMember['role'], readonly count: number }>,
  t: SwarmTranslate,
): string {
  return roles.map(entry => `${t(memberRoleKey(entry.role))} ×${String(entry.count)}`).join(', ')
}

/** The group's subtitle: the most common role, then how many others. */
function groupSubtitle(
  roles: ReadonlyArray<{ readonly role: SnapshotMember['role'], readonly count: number }>,
  size: number,
  t: SwarmTranslate,
): string {
  const first = roles[0]
  if (first === undefined) return ''
  return t('hiveGroupRoles', { role: t(memberRoleKey(first.role)), count: size - 1 })
}

/** The card under the hive for the member the user picked. */
function selectionCard(member: SnapshotMember, chrome: Chrome): ReactElement {
  const { t } = chrome
  return h('div', { className: 'sb-hiveSelection', 'data-member': member.name },
    h('div', { className: 'sb-hiveSelectionHead' },
      avatar(member.name, { size: 24 }),
      h('div', { className: 'sb-hiveSelectionWho' },
        h('p', { className: 'sb-name' }, `@${member.name}`),
        h('p', { className: 'sb-role' }, t(memberRoleKey(member.role))),
      ),
      h('span', { className: 'sb-state', 'data-state': member.state }, t(memberStateKey(member.state))),
      h('button', {
        className: 'sb-iconButton',
        type: 'button',
        'aria-label': t('close'),
        onClick: () => { chrome.select(member.name) },
      }, '×'),
    ),
    h('p', { className: 'sb-note' }, goalText(member, t)),
    member.posts.lastText === null
      ? h('p', { className: 'sb-note' }, t('threadNoPost'))
      : h('p', { className: 'sb-threadNow' }, t('threadNow', { text: member.posts.lastText })),
    chrome.openSession === undefined
      ? null
      : h('button', {
        className: 'sb-button sb-openSession',
        type: 'button',
        onClick: () => { chrome.openSession?.(member.sessionId) },
      }, t('openSession')),
  )
}

/** The lane timeline, unchanged, without a second copy of the tab's header. */
function timelineBody(swarm: SnapshotSwarm, chrome: Chrome, state: GraphState): ReactElement {
  const { t } = chrome
  const lanes = [
    { id: COORDINATOR, label: `@${swarm.coordinator.name}` },
    ...swarm.members.map(member => ({ id: member.name, label: `@${member.name}` })),
  ]
  const total = swarm.posts.length
  // The slider counts posts revealed; 0 means "everything", which is what the
  // Live button restores.
  const revealed = total === 0 ? 0 : Math.max(1, Math.min(state.reveal <= 0 ? total : state.reveal, total))
  const visible = swarm.posts.slice(0, revealed)
  const layout = graphLayout(visible, lanes, PLOT_WIDTH - PLOT_GUTTER, PLOT_HEIGHT)
  const newestSeq = layout.nodes[layout.nodes.length - 1]?.seq
  const parts: ReactElement[] = []
  for (const lane of layout.lanes) {
    const dashed = lane.count === 0
    parts.push(h('line', {
      key: `lane-${lane.id}`,
      x1: 0,
      y1: lane.y,
      x2: layout.width,
      y2: lane.y,
      className: 'sb-graphLane',
      'data-empty': dashed ? 'true' : undefined,
    }))
    parts.push(h('text', {
      key: `label-${lane.id}`,
      className: 'sb-graphLabel',
      x: -6,
      y: lane.y,
      'text-anchor': 'end',
      'dominant-baseline': 'middle',
    }, lane.label))
  }
  for (const edge of layout.edges) {
    parts.push(h('line', {
      key: `edge-${edge.id}`,
      className: 'sb-graphEdge',
      x1: edge.x1,
      y1: edge.y1,
      x2: edge.x2,
      y2: edge.y2,
    }))
  }
  for (const node of layout.nodes) {
    parts.push(h('circle', {
      key: `node-${node.id}`,
      className: 'sb-graphNode',
      'data-newest': node.seq === newestSeq ? 'true' : undefined,
      cx: node.x,
      cy: node.y,
      r: 4,
    }))
  }
  const legend: Array<{ key: string; text: string; kind: string }> = [
    { key: 'done', text: t('graphLegendDone'), kind: 'done' },
    { key: 'newest', text: t('graphLegendNewest'), kind: 'newest' },
    { key: 'waiting', text: t('graphLegendWaiting'), kind: 'waiting' },
  ]
  return h('div', { className: 'sb-timelineBody' },
    h('div', { className: 'sb-graphControls' },
      h('input', {
        className: 'sb-range',
        type: 'range',
        min: 1,
        max: Math.max(1, swarm.posts.length),
        step: 1,
        value: revealed,
        'aria-label': t('graphReveal', { seq: swarm.posts[revealed - 1]?.seq ?? 0 }),
        onInput: (event: { currentTarget: { value: string } }) => {
          state.setReveal(Number(event.currentTarget.value))
        },
      }),
      h('button', {
        className: 'sb-button sb-liveButton',
        type: 'button',
        onClick: () => { state.setReveal(swarm.posts.length) },
      }, t('live')),
    ),
    swarm.posts.length === 0
      ? h('p', { className: 'sb-empty' }, t('graphEmpty'))
      : h('svg', {
        className: 'sb-graph',
        viewBox: `-${String(PLOT_GUTTER)} 0 ${String(PLOT_WIDTH)} ${String(PLOT_HEIGHT)}`,
        role: 'img',
        'aria-label': t('graphSummary', { posts: swarm.posts.length, span: spanLabel(layout.span) }),
      }, ...parts),
    h('ul', { className: 'sb-legend' }, ...legend.map(entry => h('li', {
      className: 'sb-legendItem',
      key: entry.key,
      'data-kind': entry.kind,
    },
    h('span', { className: 'sb-legendSwatch', 'data-kind': entry.kind, 'aria-hidden': 'true' }),
    entry.text,
    ))),
  )
}

/** When this body was read. */
export function footView(now: number, t: SwarmTranslate): ReactElement {
  return h('footer', { className: 'sb-foot' }, t('updated', { time: clockTime(now) }))
}
