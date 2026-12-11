/**
 * Pure view helpers: every string the panel shows is built here, so the
 * component only maps values to elements and the helpers are testable without a
 * DOM.
 * @module dsh-swarm-board/client/format
 */

import type { SnapshotCurrent, SnapshotPost, SnapshotSwarm } from '../snapshot-types.ts'
import type { SwarmKey, SwarmTranslate } from './locales.ts'

/**
 * The swarm's headline.
 *
 * A swarm rebuilt from the catalog carries a host placeholder instead of its
 * lost title, and that placeholder is not copy a reader should ever see.
 * @param swarm - the swarm view.
 * @param t - translate function.
 * @returns the title text.
 */
export function titleOf(swarm: SnapshotSwarm, t: SwarmTranslate): string {
  return swarm.recoveredTitle ? t('recoveredTitle') : swarm.title
}

/**
 * The swarm's task text, or the recovered explanation when the original is gone.
 * @param swarm - the swarm view.
 * @param t - translate function.
 * @returns the task text.
 */
export function taskOf(swarm: SnapshotSwarm, t: SwarmTranslate): string {
  return swarm.recoveredTask ? t('recoveredTask') : swarm.task
}

/**
 * One member's brief, or its explanation when only the placeholder came back.
 * @param member - the member view.
 * @param t - translate function.
 * @returns the brief text.
 */
export function briefOf(member: SnapshotSwarm['members'][number], t: SwarmTranslate): string {
  return member.briefRecovered ? t('briefUnavailable') : member.brief
}

/**
 * What a recovered swarm still has, and what it genuinely lost.
 *
 * Every line is derived from the payload flags — `recovered`, each member's
 * `briefFromSession`/`briefRecovered`, and `boardFromSession` — so the note
 * cannot claim something the panel itself is showing.
 * @param swarm - the swarm view.
 * @param t - translate function.
 * @returns the note lines, empty when the swarm was not recovered.
 */
export function recoveredNotes(swarm: SnapshotSwarm, t: SwarmTranslate): string[] {
  // A board read from this deployment's file lost nothing: it is the record the
  // coordinator and every member were writing to, so one line says so.
  if (swarm.restored) return [t('boardRestored')]
  if (!swarm.recovered) return []
  const recoveredGoals = swarm.members.filter(member => member.briefFromSession).length
  const missingGoals = swarm.members.filter(member => member.briefRecovered).length
  const notes = [t('recoveredBase')]
  if (recoveredGoals > 0) {
    notes.push(recoveredGoals === 1
      ? t('recoveredGoalsOne')
      : t('recoveredGoals', { count: recoveredGoals }))
  }
  if (swarm.boardFromSession) notes.push(t('recoveredBoard'))
  if (missingGoals > 0) {
    notes.push(missingGoals === 1
      ? t('recoveredGoalsMissingOne')
      : t('recoveredGoalsMissing', { count: missingGoals }))
  }
  // An empty board after a reload is unknown history, not an empty board.
  if (!swarm.boardFromSession && swarm.posts.length === 0) notes.push(t('recoveredBoardMissing'))
  return notes
}

/**
 * The member's primary line: what it is doing right now.
 *
 * The host sends the bare facts — a tool name, the head of the last assistant
 * text, or the time the last turn ended — and the words around them live here.
 * @param current - the member's live activity, or null when unreadable.
 * @param now - current time in epoch milliseconds.
 * @param t - translate function.
 * @returns the line, or `undefined` when there is nothing to say.
 */
export function currentLine(
  current: SnapshotCurrent | null,
  now: number,
  t: SwarmTranslate,
): string | undefined {
  if (current === null) return undefined
  switch (current.kind) {
    case 'tool':
      return current.label === '' ? undefined : t('currentTool', { tool: current.label })
    case 'message':
      return current.snippet === '' ? undefined : t('currentSaid', { text: current.snippet })
    case 'idle':
      // Under a minute, "since now" would read wrong; the same boundary applies
      // everywhere this line is reused (the members rows and the hive subtitle).
      return now - current.at < 60_000
        ? t('currentIdleJustNow')
        : t('currentIdle', { time: relativeTime(current.at, now, t) })
  }
}

/** Which status chip the header shows. */
export type StatusChip = 'active' | 'closed' | 'recovered'

/**
 * The chip for one swarm: stopped wins, then recovery, then plain active.
 * @param swarm - the swarm to describe.
 * @returns the chip kind.
 */
export function statusChip(swarm: SnapshotSwarm): StatusChip {
  if (swarm.status === 'closed') return 'closed'
  return swarm.recovered ? 'recovered' : 'active'
}

/**
 * Dictionary key of one chip.
 * @param chip - the chip kind.
 * @returns the key.
 */
export function chipLabelKey(chip: StatusChip): SwarmKey {
  switch (chip) {
    case 'active': return 'statusActive'
    case 'closed': return 'statusClosed'
    case 'recovered': return 'statusRecovered'
  }
}

/**
 * The header's count line: members, posts, and any loss the board reports.
 * @param swarm - the swarm to describe.
 * @param t - translate function.
 * @returns the line.
 */
export function countsLine(swarm: SnapshotSwarm, t: SwarmTranslate): string {
  const total = swarm.counts.members.total
  const posts = swarm.counts.posts
  const parts = [
    ...(swarm.mode === 'survey' ? [t('modeSurvey')] : []),
    total === 0 ? t('membersNone') : total === 1 ? t('membersOne') : t('members', { count: total }),
    posts === 1 ? t('postsOne') : t('posts', { count: posts }),
    ...(swarm.ballots === undefined
      ? []
      : [t('ballotsLine', { voted: swarm.ballots.voted, live: swarm.ballots.live })]),
  ]
  if (swarm.counts.dropped > 0) parts.push(t('dropped', { count: swarm.counts.dropped }))
  if (swarm.counts.failedDeliveries > 0) parts.push(t('undelivered', { count: swarm.counts.failedDeliveries }))
  return parts.join(' · ')
}

/**
 * Dictionary key of one role.
 * @param role - the member role.
 * @returns the key.
 */
export function memberRoleKey(role: SnapshotSwarm['members'][number]['role']): SwarmKey {
  switch (role) {
    case 'worker': return 'roleWorker'
    case 'verifier': return 'roleVerifier'
    case 'monitor': return 'roleMonitor'
    case 'auditor': return 'roleAuditor'
  }
}

/**
 * Dictionary key of one effective state.
 * @param state - the member state.
 * @returns the key.
 */
export function memberStateKey(state: SnapshotSwarm['members'][number]['state']): SwarmKey {
  switch (state) {
    case 'running': return 'stateRunning'
    case 'waiting': return 'stateWaiting'
    case 'killed': return 'stateKilled'
  }
}

/**
 * Dictionary key of one raw activity.
 * @param activity - the catalog's answer.
 * @returns the key.
 */
export function activityLabelKey(activity: SnapshotSwarm['coordinator']['activity']): SwarmKey {
  switch (activity) {
    case 'running': return 'activityRunning'
    case 'inactive': return 'activityInactive'
    case 'unknown': return 'activityUnknown'
  }
}

/**
 * Describe one post's failed deliveries.
 *
 * The host already bounds each reason, and the failure list is what the reader
 * needs to see: a member that was addressed and never woke.
 * @param post - the post to describe.
 * @param t - translate function.
 * @returns the line, or `undefined` when every delivery landed.
 */
export function deliveryFailure(post: SnapshotPost, t: SwarmTranslate): string | undefined {
  const failed = post.delivery.filter(entry => entry.outcome === 'failed')
  if (failed.length === 0) return undefined
  const names = failed.map(entry => `@${entry.name}`).join(', ')
  const reasons: string[] = []
  for (const entry of failed) {
    const reason = entry.code === undefined
      ? entry.reason ?? ''
      : entry.reason === undefined ? entry.code : `${entry.code}: ${entry.reason}`
    if (reason !== '' && !reasons.includes(reason)) reasons.push(reason)
  }
  return t('failure', { names, reason: reasons.join('; ') })
}

/**
 * One post's head parts.
 * @param post - the post.
 * @returns the sequence label, the speaker, the audience and the time.
 */
export function postHead(post: SnapshotPost): {
  readonly seq: string
  readonly speaker: string
  readonly audience: string | undefined
  readonly notice: boolean
} {
  return {
    seq: `#${post.seq}`,
    speaker: post.from,
    audience: post.to.length === 0 ? undefined : post.to.map(name => `@${name}`).join(', '),
    notice: post.notice,
  }
}

/**
 * A compact relative time for one event.
 * @param time - event time in epoch milliseconds.
 * @param now - current time in epoch milliseconds.
 * @param t - translate function.
 * @returns `now`, `5m`, `3h` or `2d`.
 */
export function relativeTime(time: number, now: number, t: SwarmTranslate): string {
  const delta = Math.max(0, now - time)
  if (delta < 45_000) return t('timeNow')
  const minutes = Math.round(delta / 60_000)
  if (minutes < 60) return t('timeMinutes', { count: minutes })
  const hours = Math.round(minutes / 60)
  if (hours < 24) return t('timeHours', { count: hours })
  return t('timeDays', { count: Math.round(hours / 24) })
}

/** A clock time for the footer. */
const CLOCK = new Intl.DateTimeFormat(undefined, {
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
})

/**
 * One wall-clock label.
 * @param time - epoch milliseconds.
 * @returns `HH:MM:SS` in the browser's locale.
 */
export function clockTime(time: number): string {
  return CLOCK.format(time)
}

/**
 * Shorten a session id for a caption.
 * @param id - the full id.
 * @returns the first eight characters, ellipsized when longer.
 */
export function shortSession(id: string): string {
  return id.length > 8 ? `${id.slice(0, 8)}…` : id
}
