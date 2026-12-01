/**
 * What the panel says about live activity: the line under a node, the cadence of
 * the poll, and the ticker under the hive.
 *
 * Every line is a function of the payload, so a test can pin the wording and the
 * component only lays it out.
 * @module dsh-swarm-board/client/live
 */

import type { SnapshotMember, SnapshotPost, SnapshotSwarm } from '../snapshot-types.ts'
import { currentLine, relativeTime } from './format.ts'
import type { SwarmKey, SwarmTranslate } from './locales.ts'

/** Poll delay while any member is running. */
export const POLL_FAST_MS = 1000
/** Poll delay with nothing running. */
export const POLL_IDLE_MS = 2000
/**
 * Longest node subtitle kept, before the ellipsis.
 *
 * The bound is the node's own width: on a full ring the caption hangs between
 * two nodes, so a longer line would cross the next circle. The whole line stays
 * available as the node's tooltip, and the ticker names the running tool in full.
 */
export const SUBTITLE_CHARS = 18

/**
 * Poll delay for one observation.
 *
 * The loop itself pauses in a hidden document, so this only decides the cadence
 * of a visible panel.
 * @param running - members the last snapshot reported as running.
 * @returns the delay before the next read.
 */
export function pollInterval(running: number): number {
  return running > 0 ? POLL_FAST_MS : POLL_IDLE_MS
}

/**
 * The sequence to flash: a newest post that arrived after the panel already
 * showed one. The first observation does not flash, because nothing arrived
 * while the panel was open.
 * @param newest - the newest post in this snapshot, or null when the board is empty.
 * @param seen - the newest post the panel has already shown, or null before it has.
 * @returns the sequence to flash once, or null.
 */
export function arrivedSeq(newest: number | null, seen: number | null): number | null {
  if (newest === null || seen === null || newest === seen) return null
  return newest
}

/**
 * Clip one line to a bound, on a word boundary when there is one.
 * @param text - the line to clip.
 * @param max - longest result kept, ellipsis included.
 * @returns the line, or its head and an ellipsis.
 */
export function clipLine(text: string, max: number = SUBTITLE_CHARS): string {
  const value = text.trim()
  if (value.length <= max) return value
  const head = value.slice(0, Math.max(1, max - 1))
  const cut = head.lastIndexOf(' ')
  // A word boundary is preferred unless it would keep only the first word: at a
  // narrow bound that clipped "Running swarm_read" down to "Running…" and lost
  // the name that matters.
  const firstSpace = head.indexOf(' ')
  const kept = cut > firstSpace ? head.slice(0, cut) : head
  return `${kept.trimEnd()}…`
}

/** One participant's subtitle: what it is doing, in one clipped line. */
export interface SubtitleInput {
  /** The member, or `undefined` for the coordinator. */
  readonly member: SnapshotMember | undefined
  /** The swarm's coordinator, used when `member` is absent. */
  readonly coordinator: SnapshotSwarm['coordinator']
  /** The swarm's record, for the closed case. */
  readonly swarm: SnapshotSwarm
  readonly now: number
}

/**
 * Ordered pairs whose aggregate is new since the payload that was on screen.
 *
 * An edge is drawn once; only a pair that did not exist before, or whose newest
 * post is newer than the previous payload's, plays the entrance animation — a
 * repaint of the same board renders in its settled state.
 * @param previous - the board window the panel showed before, or null on first paint.
 * @param current - the board window to draw now.
 * @returns the ids of the edges that should animate in.
 */
export function newEdgePairs(
  previous: readonly SnapshotPost[] | null,
  current: readonly SnapshotPost[],
): ReadonlySet<string> {
  const newest = (posts: readonly SnapshotPost[]): Map<string, number> => {
    const pairs = new Map<string, number>()
    for (const post of posts) {
      if (post.notice) continue
      for (const to of post.to) {
        const key = `${post.from}->${to}`
        pairs.set(key, Math.max(pairs.get(key) ?? 0, post.seq))
      }
    }
    return pairs
  }
  const before = newest(previous ?? [])
  const entering = new Set<string>()
  for (const [key, seq] of newest(current)) {
    const seen = before.get(key)
    if (seen === undefined || seq > seen) entering.add(key)
  }
  return entering
}

/**
 * The subtitle under one node.
 *
 * A member reports its own session: a tool, the head of its last message, or
 * when its turn ended. The coordinator has no session of its own to read, so its
 * subtitle is the catalog's activity word. A stopped swarm says so once for
 * everyone, which is the fact that matters after a stop.
 * @param input - who to describe and when it is now.
 * @param t - translate function.
 * @returns the whole line; the caller clips it to the node's measured width.
 */
export function nodeSubtitle(input: SubtitleInput, t: SwarmTranslate): string {
  if (input.swarm.status === 'closed') return t('statusClosed')
  if (input.member === undefined) return t(hubActivityKey(input.coordinator.activity))
  return currentLine(input.member.current, input.now, t)
    ?? (input.member.state === 'running' ? t('stateRunning') : t('stateWaiting'))
}

/**
 * The full sentence for the hub's activity, for the node's tooltip.
 *
 * The caption inside the hub's circle has room for a word, not a phrase, so the
 * tooltip is where the whole statement stays readable.
 * @param activity - the catalog's answer.
 * @param t - translate function.
 * @returns the full line.
 */
export function hubActivityDetail(activity: SnapshotSwarm['coordinator']['activity'], t: SwarmTranslate): string {
  return t(activityKeyOf(activity))
}

/**
 * Dictionary key of the hub's caption word.
 * @param activity - the catalog's answer.
 * @returns the key of the short form.
 */
function hubActivityKey(activity: SnapshotSwarm['coordinator']['activity']): SwarmKey {
  if (activity === 'running') return 'activityRunning'
  if (activity === 'inactive') return 'activityInactive'
  return 'hubActivityUnknown'
}

/**
 * Dictionary key of the coordinator's activity.
 * @param activity - the catalog's answer.
 * @returns the key.
 */
function activityKeyOf(activity: SnapshotSwarm['coordinator']['activity']): SwarmKey {
  switch (activity) {
    case 'running': return 'activityRunning'
    case 'inactive': return 'activityInactive'
    case 'unknown': return 'activityUnknown'
  }
}

/** The one-line ticker under the hive. */
export interface Ticker {
  readonly kind: 'running' | 'posted' | 'notice' | 'idle'
  readonly text: string
  /** Event time of the line, or null for the idle line. */
  readonly at: number | null
}

/**
 * The newest event as one line.
 *
 * A running member with a live tool wins, because that is the activity the hive
 * cannot otherwise show; otherwise the newest post, then plain idle.
 * @param swarm - the swarm as read.
 * @param now - current time in epoch milliseconds.
 * @param t - translate function.
 * @returns the ticker line.
 */
export function tickerLine(swarm: SnapshotSwarm, now: number, t: SwarmTranslate): Ticker {
  const running = swarm.members
    .filter(member => member.state === 'running' && member.current?.kind === 'tool' && member.current.label !== '')
    .sort((left, right) => (right.current?.at ?? 0) - (left.current?.at ?? 0))[0]
  if (running !== undefined && running.current !== null) {
    return {
      kind: 'running',
      text: t('tickerRunning', { name: running.name, tool: running.current.label }),
      at: running.current.at,
    }
  }
  const newest = newestPost(swarm.posts)
  if (newest !== undefined) {
    return {
      kind: 'posted',
      text: t('tickerPosted', {
        name: newest.from,
        seq: newest.seq,
        ago: tickerAge(newest.time, now, t),
      }),
      at: newest.time,
    }
  }
  // A notice names who and what on its own ("@alpha joined as worker"), and it
  // is activity: leaving it out made the ticker deny the header's post count.
  const notice = newestNotice(swarm.posts)
  if (notice !== undefined) {
    return { kind: 'notice', text: clipLine(notice.text, 96), at: notice.time }
  }
  return { kind: 'idle', text: t('tickerIdle'), at: null }
}

/**
 * The newest post, skipping runtime notices.
 * @param posts - the board's posts, in board order.
 * @returns the newest real post, or undefined when there is none.
 */
function newestPost(posts: readonly SnapshotPost[]): SnapshotPost | undefined {
  for (let index = posts.length - 1; index >= 0; index -= 1) {
    const post = posts[index]!
    if (post.notice !== true) return post
  }
  return undefined
}

/**
 * The newest runtime notice.
 * @param posts - the board's posts, in board order.
 * @returns the newest notice, or undefined when there is none.
 */
function newestNotice(posts: readonly SnapshotPost[]): SnapshotPost | undefined {
  for (let index = posts.length - 1; index >= 0; index -= 1) {
    const post = posts[index]!
    if (post.notice === true) return post
  }
  return undefined
}

/**
 * A short age for the ticker, in seconds under a minute.
 * @param time - event time in epoch milliseconds.
 * @param now - current time in epoch milliseconds.
 * @param t - translate function.
 * @returns `4s`, `2m`, `3h` or `2d`.
 */
export function tickerAge(time: number, now: number, t: SwarmTranslate): string {
  const delta = Math.max(0, now - time)
  if (delta < 60_000) return t('timeSeconds', { count: Math.max(0, Math.round(delta / 1000)) })
  return relativeTime(time, now, t)
}
