/**
 * The swarm graph's model.
 *
 * Derived from dsh-better-sidebar (MIT) — https://github.com/omdsh-dev/DSH-better-sidebar
 * Copyright (c) 2026 dsh-external. See `licenses/dsh-better-sidebar.LICENSE`.
 *
 * The node and edge records, the fold rule and the aggregate id keep that
 * package's names and meaning, so its layout, card and stylesheet apply here
 * unchanged. What differs is the source: this plugin's snapshot already knows
 * every participant, its live activity and the board, so {@link buildSwarmModel}
 * maps that payload instead of projecting a session catalog.
 *
 * Sources vendored from that package: `tasks-model.ts`, `tasks-graph-layout.ts`,
 * `tasks-card.tsx`, `TasksGraph.tsx`, `tasks-layout-tween.ts`,
 * `tasks-view-glide.ts`, `tasks-canvas.module.css`, `tasks-graph.module.css`.
 * @module dsh-swarm-board/client/graph/tasks-model
 */
import type { SnapshotMember, SnapshotRole, SnapshotSwarm } from '../../snapshot-types.ts'

/** Display state of one agent node (drives the dot and the fold candidacy). */
export type TasksNodeState = 'running' | 'idle' | 'done' | 'error'

/**
 * Count the roles of one aggregate, the most common first.
 * @param members - the members folded into the aggregate.
 * @returns one entry per role, ties broken by role name.
 */
function roleCounts(members: readonly SnapshotMember[]): Array<{ readonly role: SnapshotRole, readonly count: number }> {
  const counts = new Map<SnapshotRole, number>()
  for (const member of members) counts.set(member.role, (counts.get(member.role) ?? 0) + 1)
  return [...counts.entries()]
    .map(([role, count]) => ({ role, count }))
    .sort((left, right) => right.count - left.count || left.role.localeCompare(right.role))
}

/** One agent card: the hub, a member, or a participant the board knows. */
export interface TasksAgentNode {
  kind: 'agent'
  /** Board name; the hub uses the coordinator's. */
  id: string
  /** The hub card has no parent. */
  parentId?: string
  /** The card's title line: `@name`, or the swarm's title on the hub. */
  label: string
  /** The identity chip beside the kind badge (`Main agent`, `Worker`, …). */
  chip?: string
  state: TasksNodeState
  /** The catalog's activity word, for the card's idle wording. */
  activity: 'running' | 'inactive'
  /** The card's own state word and detail, already translated. */
  statusVerb: string
  statusDetail: string
  /** The body line: the member's goal, or the swarm's task on the hub. */
  body?: string
  /** Tree depth: the hub is 0, every child 1. */
  depth: number
  /** How many board posts this participant sent. */
  posts: number
  /** The role the chip names, for the legend and the group rollup. */
  role?: SnapshotRole
  /** The board name without its `@`, when it differs from the title. */
  name?: string
}

/** Which state one fold aggregate holds; this panel folds the waiting members. */
export type TasksFoldKind = 'idle'

/** One fold aggregate: the waiting members of one parent. */
export interface TasksFoldNode {
  kind: 'fold'
  foldKind: TasksFoldKind
  id: string
  parentId: string
  depth: number
  count: number
  doneCount: number
  idleCount: number
  errorCount: number
  /** The members folded into this card, in roster order. */
  memberIds: string[]
  /** Up to two label previews for the collapsed subtitle. */
  previews: string[]
  /** The roles inside the aggregate, the most common first. */
  roles: Array<{ readonly role: SnapshotRole, readonly count: number }>
}

/** One node of the graph. */
export type TasksNode = TasksAgentNode | TasksFoldNode

/** The waiting members a fold needs before it appears. */
export const FOLD_IDLE_MIN = 3

/**
 * The id of one fold aggregate.
 * @param foldKind - which aggregate.
 * @param parentId - the parent whose children it folds.
 * @returns the aggregate's node id.
 */
export function foldGroupId(foldKind: TasksFoldKind, parentId: string): string {
  return `fold:${foldKind}:${parentId}`
}

/** What {@link buildSwarmModel} needs from the panel. */
export interface SwarmModelInput {
  readonly swarm: SnapshotSwarm
  /** Whether the user opened the waiting group. */
  readonly expanded: boolean
  /** The hub card's title (the swarm's own, with the recovered copy applied). */
  readonly title: string
  /** The hub card's body (the task, with the recovered copy applied). */
  readonly task: string
  /** The hub card's status row. */
  readonly hubStatus: { readonly verb: string, readonly detail: string }
  /**
   * Per-member status rows, keyed by board name: the panel builds them from the
   * same helper the cards use, so the model carries no presentation logic.
   */
  readonly statusOf: (member: SnapshotMember) => { readonly verb: string, readonly detail: string }
  /** The chip word for one role. */
  readonly roleLabel: (role: SnapshotRole) => string
}

/**
 * Build the graph's nodes from the swarm snapshot.
 *
 * The shape mirrors the reference package's model: one hub agent at depth 0, one
 * agent node per live member at depth 1, and — when three or more members have
 * never posted and are not running — one idle fold node instead of them. The
 * order is roster order, so the layout and the reading order agree.
 * @param input - the swarm, its hub copy and the per-member status rows.
 * @returns the node list, hub first.
 */
export function buildSwarmModel(input: SwarmModelInput): TasksNode[] {
  const { swarm, expanded } = input
  const live = swarm.members.filter(member => member.state !== 'killed')
  const waiting = live.filter(member => member.posts.count === 0 && member.state !== 'running')
  const folded = expanded || waiting.length < FOLD_IDLE_MIN ? [] : waiting
  const foldedIds = new Set(folded.map(member => member.name))
  const hub: TasksAgentNode = {
    kind: 'agent',
    id: swarm.coordinator.name,
    label: input.title,
    chip: '',
    state: swarm.status === 'closed' ? 'done' : swarm.coordinator.activity === 'running' ? 'running' : 'idle',
    activity: swarm.coordinator.activity === 'running' ? 'running' : 'inactive',
    statusVerb: input.hubStatus.verb,
    statusDetail: input.hubStatus.detail,
    body: input.task,
    depth: 0,
    posts: swarm.coordinator.posts.count,
  }
  const nodes: TasksNode[] = [hub]
  for (const member of live) {
    if (foldedIds.has(member.name)) continue
    const status = input.statusOf(member)
    nodes.push({
      kind: 'agent',
      id: member.name,
      parentId: hub.id,
      label: `@${member.name}`,
      chip: input.roleLabel(member.role),
      state: member.state === 'running' ? 'running' : 'idle',
      activity: member.activity === 'running' ? 'running' : 'inactive',
      statusVerb: status.verb,
      statusDetail: status.detail,
      body: member.goalSummary === '' ? member.brief : member.goalSummary,
      depth: 1,
      posts: member.posts.count,
      role: member.role,
      name: member.name,
    })
  }
  if (folded.length > 0) {
    nodes.push({
      kind: 'fold',
      foldKind: 'idle',
      id: foldGroupId('idle', hub.id),
      parentId: hub.id,
      depth: 1,
      count: folded.length,
      doneCount: 0,
      idleCount: folded.length,
      errorCount: 0,
      memberIds: folded.map(member => member.name),
      previews: folded.slice(0, 2).map(member => `@${member.name}`),
      roles: roleCounts(folded),
    })
  }
  return nodes
}

/** One edge of the graph: the tree link, weighted by the board when there is one. */
export interface TasksEdge {
  from: string
  to: string
  /** Visual class: a board link the newest post took, or the plain tree link. */
  kind: 'agent' | 'team' | 'board'
  /** Posts sent along this link (0 for a tree link nothing was posted on). */
  count: number
  failed: boolean
  newest: boolean
  reason: string | null
}

/**
 * Derive the edge list: one per child, plus the board's own links.
 *
 * Every member has a tree link to the hub; a post along it counts, so the link
 * still says how much traffic the pair carried. A post between two members is a
 * link the tree has no row for, and it is drawn from the board alone — the fold
 * card takes its members' posts, as it stands in for them.
 * @param nodes - the built model.
 * @param swarm - the payload, for the board and its latest sequence.
 * @returns the edges, tree links first.
 */
export function tasksEdges(nodes: readonly TasksNode[], swarm?: SnapshotSwarm): TasksEdge[] {
  const byId = new Map(nodes.map(node => [node.id, node]))
  const foldedInto = new Map<string, string>()
  for (const node of nodes) {
    if (node.kind !== 'fold') continue
    for (const memberId of node.memberIds) foldedInto.set(memberId, node.id)
  }
  const endpoint = (name: string): string | undefined =>
    byId.has(name) ? name : foldedInto.get(name)
  const edges: TasksEdge[] = []
  for (const node of nodes) {
    if (node.parentId === undefined || !byId.has(node.parentId)) continue
    edges.push({
      from: node.parentId,
      to: node.id,
      kind: node.kind === 'fold' ? 'team' : 'agent',
      count: 0,
      failed: false,
      newest: false,
      reason: null,
    })
  }
  if (swarm === undefined) return edges
  const newestSeq = newestPostSeq(swarm)
  const index = new Map(edges.map(edge => [`${edge.from}->${edge.to}`, edge]))
  for (const post of swarm.posts) {
    if (post.notice) continue
    const from = endpoint(post.from)
    if (from === undefined) continue
    for (const recipient of post.to) {
      const to = endpoint(recipient)
      if (to === undefined || to === from) continue
      const key = `${from}->${to}`
      const failure = post.delivery.find(entry => entry.name === recipient && entry.outcome === 'failed')
      const reason = failure === undefined
        ? null
        : failure.code === undefined ? failure.reason ?? 'failed' : `${failure.code}: ${failure.reason ?? 'failed'}`
      const existing = index.get(key)
      if (existing === undefined) {
        const created: TasksEdge = {
          from,
          to,
          kind: 'board',
          count: 1,
          failed: reason !== null,
          newest: post.seq === newestSeq,
          reason,
        }
        index.set(key, created)
        edges.push(created)
        continue
      }
      existing.count += 1
      if (reason !== null) {
        existing.failed = true
        existing.reason = reason
      }
      if (post.seq === newestSeq) existing.newest = true
    }
  }
  return edges
}

/**
 * The newest real post's sequence, notices excluded.
 * @param swarm - the payload.
 * @returns the sequence, or null on an empty board.
 */
export function newestPostSeq(swarm: SnapshotSwarm): number | null {
  let newest: number | null = null
  for (const post of swarm.posts) {
    if (post.notice) continue
    if (newest === null || post.seq > newest) newest = post.seq
  }
  return newest
}
