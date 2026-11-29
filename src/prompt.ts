/**
 * Model-facing text for the swarm: the coordinator's instructions, each
 * member's brief, and the board and status views the tools render.
 * @module dsh-swarm/prompt
 */

import { COORDINATOR_NAME } from './mentions.ts'
import type { BoardPost, MemberRole, Swarm, SwarmMember } from './types.ts'

/** Longest board text delivered in one mention before it is cut. */
const DELIVERED_POST_MAX_CHARS = 4000

/**
 * Shorten text to a bound, marking the cut.
 * @param text - the text to shorten.
 * @param max - maximum characters to keep.
 * @returns the text, or its head followed by an ellipsis.
 */
export function clip(text: string, max: number): string {
  if (text.length <= max) return text
  return `${text.slice(0, Math.max(1, max - 1))}…`
}

/**
 * Collapse a task into a one-line title.
 * @param task - the task the user submitted.
 * @returns at most 60 characters, single-spaced.
 */
export function titleFromTask(task: string): string {
  const firstLine = task.split(/\r?\n/, 1)[0] ?? task
  const flat = firstLine.replace(/[#*`>]/g, '').replace(/\s+/g, ' ').trim()
  return clip(flat === '' ? 'swarm' : flat, 60)
}

/**
 * The instructions that turn the current conversation into the coordinator.
 * @param input - swarm identity, the task, and the member budget.
 * @returns the exact text submitted to the coordinator.
 */
export function coordinatorBrief(input: {
  readonly title: string
  readonly task: string
  readonly maxMembers: number
  readonly provider: string
}): string {
  return [
    `Swarm "${input.title}" is now running in this conversation, and you are its coordinator.`,
    '',
    'Task:',
    input.task,
    '',
    'You do not do the technical work yourself. Split the task into pieces that do not collide, add one member per piece with `swarm_add_member`, and keep the swarm moving with `swarm_post`.',
    '',
    '- Give each file, package, or investigation track its own member, named after what it owns (`parser`, `api-tests`, `docs`).',
    '- A brief states what the member owns, what it must not touch, and what done means. Members start with no memory of this conversation, so put everything they need in the brief.',
    `- Add a \`verifier\` member for every two to four workers. It reads the changes, runs the checks itself, and reports concrete failures to the owning member.`,
    '- Members coordinate only on the board. `@name` mentions deliver a post and wake that member; `@all` reaches everyone; `swarm_read` shows the history; `swarm_status` lists members and activity.',
    '- A finished member goes idle rather than away, and mentioning it wakes it again. Its completion notice reaches you as a new turn.',
    '- When only waiting remains, end your turn instead of polling. The next board post or completion notice starts a new turn.',
    '',
    'Report one consolidated result to the user: what changed, how it was verified, and anything the swarm could not finish.',
    `Limits: at most ${input.maxMembers} members; each runs in its own subagent session on the "${input.provider}" provider.`,
  ].join('\n')
}

/**
 * The first prompt of one member. It carries the whole context that member has.
 * @param input - member identity, its brief, and the swarm it joined.
 * @returns the exact text the member starts with.
 */
export function memberBrief(input: {
  readonly name: string
  readonly role: MemberRole
  readonly title: string
  readonly task: string
  readonly brief: string
}): string {
  const roleRules: Record<MemberRole, readonly string[]> = {
    worker: [],
    verifier: [
      'As the verifier, read the changes and run the checks yourself. Report concrete failures to the owning member; do not rewrite their work.',
    ],
    monitor: [
      'As the monitor, stay idle. If the board goes quiet before the work is finished, post one nudge naming what is still open.',
    ],
  }
  return [
    `You are @${input.name}, the ${input.role} on swarm "${input.title}". The coordinator is @${COORDINATOR_NAME}.`,
    '',
    'Your brief:',
    input.brief,
    '',
    'The swarm task:',
    input.task,
    '',
    'Rules:',
    '- Do only what your brief assigns; leave everything another member owns alone.',
    '- Talk on the board with `swarm_post`. Mention `@lead` when you are blocked, done, or handing something back; mention a member by `@name` to ask or report. `swarm_read` shows the history.',
    '- Do not message members privately; everything the swarm knows stays on the board.',
    '- When your piece is done, post a short report — what changed and how you checked it — then end your turn with a concise summary. The coordinator reads that summary when you settle.',
    ...roleRules[input.role],
  ].join('\n')
}

/**
 * One board post as delivered to a recipient.
 * @param post - the stored post.
 * @returns a single delivery block, cut when it exceeds the delivery bound.
 */
export function formatPost(post: BoardPost): string {
  const speaker = post.from === 'swarm' ? 'swarm' : `@${post.from}`
  const audience = post.to.length === 0 ? '' : ` → ${post.to.map(name => `@${name}`).join(', ')}`
  return `[#${post.seq}] ${speaker}${audience}: ${clip(post.text, DELIVERED_POST_MAX_CHARS)}`
}

/**
 * The board as `swarm_read` returns it.
 * @param posts - posts to show, oldest first.
 * @param input - total posts retained and the filter that selected these.
 * @returns a readable board page.
 */
export function formatBoard(
  posts: readonly BoardPost[],
  input: { readonly total: number; readonly oldestSeq: number },
): string {
  if (posts.length === 0) {
    return input.total === 0
      ? 'The board is empty.'
      : `No posts after #${input.oldestSeq - 1}.`
  }
  const head = `Board: ${posts.length} post${posts.length === 1 ? '' : 's'} shown, newest #${posts[posts.length - 1]?.seq ?? 0} of #${input.total}.`
  return [head, ...posts.map(formatPost)].join('\n')
}

/**
 * Member activity the subagent runtime reported for one session.
 */
export type MemberActivity = 'running' | 'inactive' | 'unknown'

/**
 * The swarm overview as `/swarm status` and `swarm_status` return it.
 * @param swarm - the swarm to describe.
 * @param activity - current activity by member session id.
 * @returns the status text.
 */
export function formatStatus(
  swarm: Swarm,
  activity: ReadonlyMap<string, MemberActivity>,
): string {
  const members = [...swarm.members.values()]
  const lines = [
    `Swarm "${swarm.title}" — ${members.length} member${members.length === 1 ? '' : 's'}, ${swarm.posts.length} post${swarm.posts.length === 1 ? '' : 's'}${swarm.closed ? ', closed' : ''}.`,
    `Task: ${clip(swarm.task.replace(/\s+/g, ' ').trim(), 400)}`,
    '',
    `@${COORDINATOR_NAME} (coordinator) — this conversation`,
  ]
  for (const member of members) {
    lines.push(describeMember(member, activity.get(member.sessionId) ?? 'unknown'))
  }
  const last = swarm.posts[swarm.posts.length - 1]
  if (last !== undefined) lines.push('', `Last post: ${formatPost(last)}`)
  return lines.join('\n')
}

/**
 * One member line of the status view.
 * @param member - the member to describe.
 * @param activity - its current activity.
 * @returns the line.
 */
function describeMember(member: SwarmMember, activity: MemberActivity): string {
  const state = member.state === 'killed'
    ? 'killed'
    : activity === 'running' ? 'running' : activity === 'inactive' ? 'waiting' : member.state
  const session = member.sessionId.length > 8 ? `${member.sessionId.slice(0, 8)}…` : member.sessionId
  return `@${member.name} (${member.role}) — ${state}, session ${session}`
}
