/**
 * What the panel can honestly derive from the payload: task progress, threads,
 * member groups, local search, and the running rows.
 *
 * Pure functions only, so every number the new layout prints is testable without
 * a DOM and cannot drift from the data it claims.
 * @module dsh-swarm-board/client/derive
 */

import type { SnapshotMember, SnapshotPost, SnapshotSwarm } from '../snapshot-types.ts'
import type { SwarmTranslate } from './locales.ts'

/** Members that count as work items: everyone the swarm still holds. */
function liveMembers(swarm: SnapshotSwarm): SnapshotMember[] {
  return swarm.members.filter(member => member.state !== 'killed')
}

/**
 * Progress over the swarm's work items.
 *
 * One member is one task: it counts as done once it has posted at least once on
 * this swarm's board, which is the only completion signal the payload carries
 * for a member. A removed member is no longer a work item.
 * @param swarm - the swarm view.
 * @returns the finished and pending members, and the total.
 */
export function taskProgress(swarm: SnapshotSwarm): {
  readonly done: readonly SnapshotMember[]
  readonly next: readonly SnapshotMember[]
  readonly total: number
} {
  const live = liveMembers(swarm)
  const done = live.filter(member => member.posts.count > 0)
  return {
    done,
    next: live.filter(member => member.posts.count === 0),
    total: live.length,
  }
}

/** The two groups the Members tab prints. */
export interface MemberGroups {
  readonly active: readonly SnapshotMember[]
  readonly standingBy: readonly SnapshotMember[]
}

/**
 * Split members by whether they are running a turn right now.
 * @param swarm - the swarm view.
 * @returns the running members and everyone else.
 */
export function memberGroups(swarm: SnapshotSwarm): MemberGroups {
  return {
    active: swarm.members.filter(member => member.state === 'running'),
    standingBy: swarm.members.filter(member => member.state !== 'running'),
  }
}

/**
 * Members that are running a turn, for the Running card.
 * @param swarm - the swarm view.
 * @returns the running members, in join order.
 */
export function runningMembers(swarm: SnapshotSwarm): SnapshotMember[] {
  return swarm.members.filter(member => member.state === 'running')
}

/** One member's thread card. */
export interface ThreadView {
  readonly member: SnapshotMember
  /** Posts this member sent, out of every post the board reports. */
  readonly fraction: string
  /** Head of its newest post, or null when it never posted. */
  readonly now: string | null
  /** Short accessible label for the card. */
  readonly label: string
}

/**
 * One thread per member that has a goal.
 *
 * A member whose brief is the recovery placeholder and whose session yielded no
 * goal has no goal to describe, so it gets no thread rather than an invented
 * one.
 * @param swarm - the swarm view.
 * @param t - translate function.
 * @returns the thread cards, in join order.
 */
export function threads(swarm: SnapshotSwarm, t: SwarmTranslate): ThreadView[] {
  return swarm.members
    .filter(member => !member.briefRecovered)
    .map(member => ({
      member,
      // A member with no posts says so once; the fraction would read "0 / 14
      // posts" next to the same "No posts yet" line.
      fraction: member.posts.count === 0
        ? t('threadNoPost')
        : t('threadFraction', { count: member.posts.count, total: swarm.board.written }),
      now: member.posts.lastText,
      label: t('threadLabel', { name: member.name }),
    }))
}

/**
 * Posts matching a local search.
 *
 * Case-insensitive over the sender, every recipient, and the body; an empty
 * query matches everything.
 * @param posts - posts to filter.
 * @param query - the search text.
 * @param failuresOnly - keep only posts with a failed delivery.
 * @returns the matching posts.
 */
export function filterPosts(
  posts: readonly SnapshotPost[],
  query: string,
  failuresOnly = false,
): SnapshotPost[] {
  const needle = query.trim().toLowerCase()
  return posts.filter((post) => {
    if (failuresOnly && !post.delivery.some(entry => entry.outcome === 'failed')) return false
    if (needle === '') return true
    return matches(needle, [post.from, post.text, ...post.to])
  })
}

/**
 * Members matching a local search.
 *
 * A member matches on its name, its brief and its session id, so the search
 * never depends on a translated word.
 * @param members - members to filter.
 * @param query - the search text.
 * @returns the matching members.
 */
export function filterMembers(members: readonly SnapshotMember[], query: string): SnapshotMember[] {
  const needle = query.trim().toLowerCase()
  if (needle === '') return [...members]
  return members.filter(member => matches(needle, [member.name, member.brief, member.sessionId]))
}

/** Whether any one field contains the needle. */
function matches(needle: string, fields: readonly string[]): boolean {
  return fields.some(field => field.toLowerCase().includes(needle))
}

/** One run of post text: plain, or the inside of a backtick pair. */
export interface TextSegment {
  readonly code: boolean
  readonly text: string
}

/**
 * Split post text into plain and inline-code runs.
 *
 * The board is markdown-ish prose written by agents, and backticks are the one
 * inline mark it reliably carries, so they become code chips rather than being
 * printed as punctuation.
 * @param text - the post body.
 * @returns the runs, in order; an unpaired backtick stays plain text.
 */
export function codeSegments(text: string): TextSegment[] {
  const segments: TextSegment[] = []
  const pattern = /`([^`]+)`/g
  let cursor = 0
  for (let match = pattern.exec(text); match !== null; match = pattern.exec(text)) {
    if (match.index > cursor) segments.push({ code: false, text: text.slice(cursor, match.index) })
    segments.push({ code: true, text: match[1] ?? '' })
    cursor = match.index + match[0].length
  }
  if (cursor < text.length) segments.push({ code: false, text: text.slice(cursor) })
  return segments
}
