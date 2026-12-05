/**
 * Mention parsing and recipient resolution for the shared board.
 *
 * A board post reaches the members it mentions; everything else stays on the
 * board for `swarm_read`. Mentions are resolved against the live membership,
 * so a removed member is reported instead of silently skipped.
 * @module dsh-swarm-board/mentions
 */

import type { MemberRole, SwarmMember } from './types.ts'

/** The coordinator's board name; the harness names every subagent-tree root `lead`. */
export const COORDINATOR_NAME = 'lead'

/** How a member may be addressed in addition to `lead`. */
const COORDINATOR_ALIASES = new Set(['lead', 'coordinator'])

/**
 * Group token → the role that token addresses.
 *
 * The board's vocabulary is one entry per role, so a role added to
 * {@link MemberRole} is addressed by a group token in the same change.
 */
const GROUP_ROLES: Readonly<Record<string, MemberRole>> = {
  workers: 'worker',
  verifiers: 'verifier',
  monitors: 'monitor',
  auditors: 'auditor',
}

/** Structured audiences a mention may reach in one token. */
const GROUP_ALIASES = new Set(['all', 'everyone', ...Object.keys(GROUP_ROLES)])

/**
 * The name runtime notices are posted from. It is not a member name: reserving
 * it keeps a post's sender unambiguous.
 */
export const NOTICE_NAME = 'swarm'

/**
 * Names a member may not take because the board gives them another meaning.
 * The tool description and the refusal both render this list, so neither can
 * advertise a narrower set than the check enforces.
 */
export const RESERVED_NAMES: readonly string[] = [...new Set([
  ...COORDINATOR_ALIASES,
  NOTICE_NAME,
  'user',
  'human',
  ...GROUP_ALIASES,
])]

/** The same names, for the membership check itself. */
const RESERVED = new Set(RESERVED_NAMES)

/**
 * Member names: the subagent runtime's own rule — 1–32 lowercase letters,
 * digits, or hyphens, starting with a letter.
 * @see `@deepseek-ai/dsh-subagent` `isAgentName`
 */
const MEMBER_NAME = /^[a-z][a-z0-9-]{0,31}$/

/**
 * `@name` after a boundary that is not a word character, `@`, or a dot.
 *
 * The name is the member-name alphabet: a trailing `.` belongs to the sentence
 * around the mention, not to the name, so "handing off to @lead." resolves
 * `lead` instead of the non-member `lead.`.
 */
const MENTION = /(?<![\w@.])@([A-Za-z0-9][A-Za-z0-9_-]*)/g

/**
 * List the names mentioned in a post, lowercased and in first-mention order.
 * @param text - the post body.
 * @returns the mentioned tokens, deduplicated.
 */
export function extractMentions(text: string): string[] {
  const names: string[] = []
  for (const match of text.matchAll(MENTION)) {
    const name = (match[1] ?? '').toLowerCase()
    if (name !== '' && !names.includes(name)) names.push(name)
  }
  return names
}

/**
 * Check one candidate member name against the board's naming rule.
 * @param name - the candidate, as the model supplied it.
 * @returns the problem, or `undefined` when the name is usable.
 */
export function memberNameProblem(name: string): string | undefined {
  if (name.length === 0) return 'the name is empty'
  if (!MEMBER_NAME.test(name)) {
    return `"${name}" must start with a lowercase letter and use only lowercase letters, digits or "-" (at most 32 characters)`
  }
  if (RESERVED.has(name)) {
    return `"${name}" is reserved by the board (${RESERVED_NAMES.join(', ')})`
  }
  return undefined
}

/** The recipients one post resolves to, plus what could not be reached. */
export interface RecipientResolution {
  /** Member names and `lead`, deduplicated, in mention order. */
  readonly to: readonly string[]
  /** Mentioned names that are no member of this swarm. */
  readonly unknown: readonly string[]
  /** Mentioned members that were removed; they cannot be woken again. */
  readonly killed: readonly string[]
}

/** Everything recipient resolution reads. */
export interface RecipientInput {
  readonly members: readonly SwarmMember[]
  /** The post body, whose `@name` mentions count as recipients. */
  readonly text: string
  /** Names supplied explicitly alongside the body. */
  readonly explicit?: readonly string[]
}

/**
 * Resolve mentions and explicit recipients into the addresses one post reaches.
 * @param input - membership, post body, and any explicit recipients.
 * @returns the resolved recipients and the mentions that reached nobody.
 */
export function resolveRecipients(input: RecipientInput): RecipientResolution {
  const to: string[] = []
  const unknown: string[] = []
  const killed: string[] = []
  const add = (name: string): void => {
    if (!to.includes(name)) to.push(name)
  }
  const addMember = (member: SwarmMember): void => {
    if (member.state === 'killed') {
      if (!killed.includes(member.name)) killed.push(member.name)
      return
    }
    add(member.name)
  }

  const candidates = [
    ...extractMentions(input.text),
    ...(input.explicit ?? []).map(entry => entry.trim().replace(/^@/, '').toLowerCase()),
  ]

  for (const name of candidates) {
    if (name === '') continue
    if (COORDINATOR_ALIASES.has(name)) {
      add(COORDINATOR_NAME)
      continue
    }
    if (name === 'all' || name === 'everyone') {
      add(COORDINATOR_NAME)
      // A group token reaches the live members and says nothing about the
      // removed ones: reporting every removal on every `@all` post would be
      // noise the author did not ask for.
      for (const member of input.members) {
        if (member.state !== 'killed') add(member.name)
      }
      continue
    }
    const group = GROUP_ROLES[name]
    if (group !== undefined) {
      for (const member of input.members) {
        if (member.role === group && member.state !== 'killed') add(member.name)
      }
      continue
    }
    const member = input.members.find(candidate => candidate.name === name)
    if (member === undefined) {
      if (!unknown.includes(name)) unknown.push(name)
      continue
    }
    addMember(member)
  }

  return { to, unknown, killed }
}
