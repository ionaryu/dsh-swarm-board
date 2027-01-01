/**
 * Model-facing text for the swarm: the coordinator's instructions, each
 * member's brief, and the board and status views the tools render.
 * @module dsh-swarm-board/prompt
 */

import { COORDINATOR_NAME, RESERVED_NAMES } from './mentions.ts'
import type {
  BoardPost,
  DeliveryOutcome,
  MemberRole,
  Swarm,
  SwarmMode,
  SwarmMember,
  UnreadableBranch,
} from './types.ts'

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
  /** Survey swarms brief the coordinator to define concepts and count votes. */
  readonly mode?: SwarmMode
  readonly maxMembers: number
  readonly provider: string
  /** Board name of the auditor the runtime started, when it started one. */
  readonly auditor?: string
  /** Plan gate settings, when the gate is on. */
  readonly gate?: {
    readonly maxObjections: number
    /** `user` means only the user approves, so a pass is not permission to start. */
    readonly approvalAuthority: 'auditor' | 'user' | 'escalation'
  }
}): string {
  const survey = input.mode === 'survey'
  return [
    `Swarm "${input.title}" is now running in this conversation${survey ? ' as a survey swarm' : ''}, and you are its coordinator.`,
    '',
    'Task:',
    input.task,
    '',
    ...(survey ? [
      'You do not do the research yourself, and you do not decide the answer. A survey settles its question by the members voting: you define the concepts, relay the work, run the tally, and report it. Split the question into concepts that cannot collide, give each one to its own member with `swarm_add_member`, and keep the swarm moving with `swarm_post`.',
      '',
      '- Every member gets a **concept card** with these five fields: **lens** (the angle it reads the question from), **starting source class** (what it reads first), **prior hypothesis** (what it expects to find), **falsification condition** (what would show it wrong), and **evaluation weighting** (what it counts as evidence). Write that card as the member\'s `concept`; no two members may share one, and `swarm_add_member` refuses a duplicate.',
      '- A brief states what the member owns, what it must not touch, and what done means, and it names the file path that member writes its findings to. Members start with no memory of this conversation, so put everything they need in the brief.',
      '- Publish the voting rules on the board before anyone votes: peer-only Borda (each ballot ranks the other live members, and no member scores itself), ties are reported and never broken, and a shared first place is never agreement: the tally calls it a collapse when the orders agree under it (re-assign the concepts with `swarm_concept`, which keeps each member and changes only its lens, and run the round again) or convergence when they differ (report it with its dissent instead of spending a round). Every live member votes, the auditor included.',
      '- A round needs at least three live members: with two, each ballot ranks the one other member and both end tied, so `swarm_tally` refuses and there is nothing to report as a decision.',
      '- Wake every voter in one batched round: one `swarm_post` that mentions them all asks for the ballots in the same turn, and a straggler is woken by name.',
      '- Then call `swarm_tally`. Report its table verbatim: every point total, the tie markers, the dissent, and the unanimity alarm when it fires.',
      '- Your only permitted actions are define, relay, tally, report. You do not choose or weight the answer, you do not re-rank the table, and you do not curate the summary: the ballots decide, and the table is what you report.',
    ] : [
      'You do not do the technical work yourself. Split the task into pieces that do not collide, give every piece its own member with `swarm_add_member`, and keep the swarm moving with `swarm_post`.',
      '',
      '- One member works on one piece, once, in a fresh context. Never hand a second piece, a later step, or a follow-up assignment to an existing member, even when the same files or track are involved: a long session gets worse as its context grows. New work gets a new member with a new name and its own fresh context.',
      '- Name each member after the one piece it owns (`parser`, `api-tests`, `docs`), not after a broad track that spans several steps. A brief must be finishable in the member\'s one run: do not write a brief that says "this turn only X, wait for my signal for Y". Plan X and Y as separate pieces, each with its own fresh member.',
      '- A brief states what the member owns, what it must not touch, and what done means. Members start with no memory of this conversation, so put everything they need in the brief.',
      '- A member\'s brief ends when its turn settles: you cannot wake it again. Only another member may mention a settled member, to ask about or fix the piece it already owns. If a member is blocked, finish that work with a fresh member that has what it needs.',
      '- Add a `verifier` member for every two to four workers. It reads the changes, runs the checks itself, and reports concrete failures to the owning member. Each round of verification is its own piece too: later verification gets a fresh verifier member.',
    ]),
    ...(input.gate === undefined ? [] : [
      '- This swarm is gated: you do not add members directly. `swarm_plan` carries the exact brief every member will start with, plus the user words the plan serves. Give each piece its own plan entry with its own fresh member name; never put several sequential steps in one entry. The runtime posts the plan and wakes @auditor; end your turn, and the verdict wakes you.',
      '- On `pass`, start each approved assignment with its own `swarm_add_member({planId, assignmentId})`. The brief is fixed by the plan, so there is no way to add one. Never deliver one assignment\'s brief to a member started for another assignment, and never send a later assignment or step to an existing member with `swarm_post` — the runtime refuses the coordinator\'s wake of a settled member. Work the plan does not hold is new work: submit a new plan with new assignments and fresh names. '
      + `On \`object\`, revise the plan with the auditor's \`fix\`; after ${input.gate.maxObjections} objections the plan goes to the user.`,
      '- While a plan is submitted or objected, your own mutating tools are refused. The approved members run the work.',
      ...(input.gate.approvalAuthority === 'user'
        ? ['- This swarm approves plans by the user alone: when the auditor passes, the plan still waits, and the user runs `/swarm approve <planId>`. Do not try to start a member before that arrives.']
        : []),
    ]),
    ...(input.auditor === undefined ? [] : [
      `- @${input.auditor} is the auditor, and it is already running. It restates the user's request in the user's own terms, then posts one \`AUDIT:\` line for every assignment you announce, naming the member it judged: \`pass\`, or \`object\` with the request words it relies on. `
      + 'The runtime hands it each assignment the moment that member starts, so do not announce the same assignment on the board: every wake costs one more verdict, and a second announcement of one assignment makes it judge that assignment twice. Mention it only to correct an assignment or to answer an objection. '
      + 'Read those lines. On `object`, either change the assignment and say what changed, or say in one line why the objection misreads the request; never leave one unanswered. '
      + 'If its `REQUEST:` restatement differs from your reading of the task, ask the user which is right before you add workers. Do not add a second auditor.',
    ]),
    '- Members coordinate only on the board. `@name` mentions deliver a post and wake that member; `@all` reaches everyone; `swarm_read` shows the history; `swarm_status` lists members and activity.',
    ...(survey
      ? ['- A finished member goes idle rather than away, and mentioning it wakes it again. Its completion notice reaches you as a new turn.']
      : ['- A settled member stays on the roster as idle, but the coordinator cannot wake it again: only another member may mention it for its own piece. Its completion notice reaches you as a new turn. Remove a settled member when its slot is needed.']),
    '- When only waiting remains, end your turn instead of polling. The next board post or completion notice starts a new turn.',
    '',
    'Rules the runtime enforces:',
    `- A member name starts with a lowercase letter and uses only lowercase letters, digits and "-", at most 32 characters. A name is lowercased before it is checked, "_" is refused, and these names are reserved and unusable: ${RESERVED_NAMES.join(', ')}. A name the subagent catalog already holds in this conversation stays taken even after its member is removed.`,
    `- At most ${input.maxMembers} live members at once, the auditor included; a further add is refused until one is removed.`,
    '- In a work swarm the coordinator cannot wake a member whose turn has settled (the auditor is exempt); new work needs a new member with a new name and a fresh context.',
    '- A verifier report must name the exact command it ran and that command\'s exit status. A report without both is not a verification.',
    '- One auditor per swarm: a second `auditor` is refused.',
    ...(survey
      ? ['- `concept` is required and must be new: two live members may not hold the same one, compared trimmed, lowercased, and single-spaced.']
      : []),
    '',
    ...(survey
      ? ['Report the tally table verbatim to the user, with the dissent and the unanimity alarm when it fires: what each member concluded, what the ranked table counts, and anything the round could not settle. You do not add a winner of your own.']
      : ['Report one consolidated result to the user: what changed, how it was verified, and anything the swarm could not finish.']),
    `Limits: every member runs in its own subagent session on the "${input.provider}" provider.`,
  ].join('\n')
}

/**
 * The first prompt of one member. It carries the whole context that member has.
 * @param input - member identity, its brief, the swarm it joined, and its peers.
 * @returns the exact text the member starts with.
 */
export function memberBrief(input: {
  readonly name: string
  readonly role: MemberRole
  /** Survey members get a concept card and the voting rules. */
  readonly mode?: SwarmMode
  readonly title: string
  readonly task: string
  readonly brief: string
  /** The concept card this member owns, in a survey swarm. */
  readonly concept?: string
  /** Live members at spawn time, excluding this one. */
  readonly roster: readonly { readonly name: string; readonly role: MemberRole }[]
}): string {
  const survey = input.mode === 'survey'
  const roleRules: Record<MemberRole, readonly string[]> = {
    worker: [],
    verifier: [
      'As the verifier, read the changes and run the checks yourself. Every report you post must name the exact command you ran and its exit status; a report without both is not a verification. Report concrete failures to the owning member; do not rewrite their work.',
    ],
    monitor: [
      'As the monitor, stay idle. If the board goes quiet before the work is finished, post one nudge naming what is still open.',
    ],
    auditor: [
      'You are the auditor: your subject is the coordinator, not the work. You cannot block anything — the coordinator alone decides — so your only power is to state, in the user\'s own terms, what was asked and where the swarm has drifted from it.',
      'Your first turn: post one `swarm_post` that starts `REQUEST:` and restates what the user asked for in one to three sentences, then `NOT REQUESTED:` and lists what the task does not ask for. Name no assignments yet, because the coordinator has announced none. Then end your turn.',
      'Every later turn: post exactly one line — `AUDIT: pass @<who>` when the thing in front of you serves the request and adds nothing, or `AUDIT: object @<who> — <what diverges> | request: <the words it relies on> | fix: <one line>`. `<who>` is the member whose assignment you judged, or `@lead` for the coordinator\'s own statement: name exactly one, because your turns can arrive in a different order than the assignments did and the coordinator has to know which one you answered. Then end your turn; a pass needs no explanation.',
      'Object when the coordinator reads the task as something the user did not ask for, when a member is handed work the request never mentioned, when a requirement in the request has no owner, or when one assignment bundles several sequential pieces that one member would work through across turns: each piece needs its own assignment and its own fresh member. Do not object to how the work is done, to its style, or to a preference of your own: an auditor that invents requirements is the same failure in the other direction.',
      'Restate an ignored objection once, with the request line it relies on and the same `@<who>`, then drop it; never repeat an item a third time. That line is your whole report, so do not also write the completion report the rules above ask for.',
      'When the runtime hands you a plan, answer it with `swarm_verdict`, not with a board post: `pass`, or `object` with the user words it violates (`basis`), what diverges (`reason`) and the smallest correction (`fix`). Approve the briefs as written — what you pass is exactly what the member starts with, and no later turn re-reads it.',
    ],
  }
  const roster = input.roster.length === 0
    ? ['No other member existed when you were added; the coordinator adds them as the split grows.']
    : input.roster.map(member => `- @${member.name} (${member.role})`)
  // A survey's rules come last: they are what this mode adds on top of the role.
  const surveyRules = [
    ...(input.concept === undefined ? [] : [
      'Your concept is the one above, and it is your whole lens: read, measure, and reason from it, and do not read, restate, or extend another member\'s concept.',
      'Write your findings to the file path your brief names, and post one digest on the board when that file is complete. Every claim carries its source and how you checked it; a claim without both is not a finding.',
    ]),
    'Vote when the coordinator wakes you to vote, with `swarm_vote`: rank the other live members by how well their conclusions survive your own falsification condition, best first, each exactly once, and never yourself.',
    'Do not read the ballots of others before you vote. A ballot is private: `swarm_vote` records it in the swarm, the board keeps the discussion, and a tally is the only place a vote becomes visible.',
    'A ballot wake is the one answer that is not a board post: cast it with `swarm_vote` and post no line for it.',
  ]
  return [
    `You are @${input.name}, the ${input.role} on swarm "${input.title}". The coordinator is @${COORDINATOR_NAME}.`,
    '',
    'Your brief:',
    input.brief,
    ...(survey && input.concept !== undefined
      ? [
          '',
          'Your concept card:',
          input.concept,
        ]
      : []),
    '',
    'The swarm task:',
    input.task,
    '',
    'Members at the time you were added:',
    ...roster,
    '',
    'Rules:',
    '- Do only what your brief assigns; leave everything another member owns alone.',
    '- Your brief is your whole job and your first turn is when you do it: finish it now instead of waiting for a later signal from the coordinator. If something blocks you, post exactly what is blocked and end your turn.',
    '- Only the coordinator adds or removes members. You cannot, so ask for a change on the board.',
    '- Talk on the board with `swarm_post`. Mention `@lead` when you are blocked, done, or handing something back; mention a member by `@name` to ask or report. `swarm_read` shows the history.',
    '- Do not message members privately; everything the swarm knows stays on the board.',
    '- When your piece is done, post a short report — what changed and how you checked it — then end your turn with a concise summary. The coordinator reads that summary when you settle.',
    ...roleRules[input.role],
    ...(survey ? surveyRules : []),
  ].join('\n')
}

/** One delivery failure and the names it affected. */
export interface DeliveryFailure {
  /** Recipients whose send failed for this reason. */
  readonly names: readonly string[]
  /** Short, de-duplicated reason. */
  readonly reason: string
}

/**
 * Split a post's delivery record into what arrived and why the rest did not.
 * @param delivery - per-recipient outcomes recorded with the post.
 * @returns delivered names, and failures grouped by reason.
 */
export function summarizeDelivery(delivery: readonly DeliveryOutcome[]): {
  readonly delivered: readonly string[]
  readonly failed: readonly DeliveryFailure[]
} {
  const delivered: string[] = []
  const byReason = new Map<string, string[]>()
  for (const entry of delivery) {
    if (entry.outcome === 'delivered') {
      if (!delivered.includes(entry.name)) delivered.push(entry.name)
      continue
    }
    const reason = failureReason(entry)
    const names = byReason.get(reason) ?? []
    if (!names.includes(entry.name)) names.push(entry.name)
    byReason.set(reason, names)
  }
  return { delivered, failed: [...byReason].map(([reason, names]) => ({ names, reason })) }
}

/** Longest stored and rendered delivery failure reason. */
export const REASON_MAX_CHARS = 120

/**
 * Bound one delivery failure reason, for the record and for display.
 * @param text - the reason as the harness reported it.
 * @returns single-spaced text of at most {@link REASON_MAX_CHARS} characters.
 */
export function boundReason(text: string): string {
  return clip(text.replace(/\s+/g, ' ').trim(), REASON_MAX_CHARS)
}

/**
 * One short, de-duplicated label for a failed delivery.
 * @param entry - the failed outcome.
 * @returns the harness code with its message, or the message alone.
 */
function failureReason(entry: DeliveryOutcome): string {
  const detail = entry.reason === undefined ? '' : boundReason(entry.reason)
  if (entry.code === undefined) return detail === '' ? 'not delivered' : detail
  return detail === '' ? entry.code : `${entry.code}: ${detail}`
}

/**
 * The message one member receives when its concept card is replaced.
 *
 * A survey re-runs a round with new lenses instead of new people, so the member
 * must read the new card as its whole lens and keep its own vote independent.
 * @param name - the member whose card changed.
 * @param title - the swarm it belongs to.
 * @param concept - the new concept card.
 * @returns the exact text the member is woken with.
 */
export function formatConceptNotice(name: string, title: string, concept: string): string {
  return [
    `[concept reassigned] @${name}, swarm "${title}" runs this round under a new concept card.`,
    '',
    'Your new concept card:',
    concept,
    '',
    'Everything else about your assignment stands. Read this card as your whole lens, do not carry over the previous '
      + 'one, and vote on the other members\' conclusions with `swarm_vote` when the coordinator wakes you.',
  ].join('\n')
}

/**
 * One board post as delivered to a recipient.
 * @param post - the stored post.
 * @param maxChars - longest text kept before it is cut.
 * @returns a single delivery block carrying any failed delivery.
 */
export function formatPost(post: BoardPost, maxChars: number): string {
  const speaker = post.from === 'swarm' ? 'swarm' : `@${post.from}`
  const audience = post.to.length === 0 ? '' : ` → ${post.to.map(name => `@${name}`).join(', ')}`
  const { failed } = summarizeDelivery(post.delivery)
  const undelivered = failed.length === 0
    ? ''
    : ` — not delivered: ${failed.map(entry => `${entry.names.map(name => `@${name}`).join(', ')} (${entry.reason})`).join('; ')}`
  return `[#${post.seq}] ${speaker}${audience}: ${clip(post.text, maxChars)}${undelivered}`
}

/** How much of the board one read or status view describes. */
export interface BoardPage {
  /** Newest post this swarm ever wrote; 0 for a fresh board. */
  readonly written: number
  /** Sequence of the oldest held post; 0 when nothing is held. */
  readonly heldFirst: number
  /** Sequence of the newest held post; 0 when nothing is held. */
  readonly heldLast: number
  /** Posts the board limit dropped. */
  readonly dropped: number
  /** Only posts after this sequence were selected. */
  readonly afterSeq: number
  /** Longest post text shown before it is cut. */
  readonly maxChars: number
  /** The read character budget, not the limit, cut the page. */
  readonly budgetTrimmed?: boolean
}

/**
 * The retained window and the loss it reports, as both board views phrase it.
 * @param page - retained window and dropped count.
 * @returns the shared window text.
 */
function heldWindow(page: BoardPage): string {
  const held = `the board holds #${page.heldFirst}–#${page.heldLast} of #${page.written} written`
  const dropped = page.dropped === 0
    ? ''
    : `; ${page.dropped} older post${page.dropped === 1 ? '' : 's'} dropped at boardLimit`
  return `${held}${dropped}`
}

/**
 * The header line above one board page, without its posts.
 * @param count - posts the page shows.
 * @param page - retained window, filter floor, and flags.
 * @returns the header text.
 */
export function boardHeader(count: number, page: BoardPage): string {
  const shown = `${count} post${count === 1 ? '' : 's'} shown${page.budgetTrimmed === true ? ' (read budget reached)' : ''}`
  return `Board: ${shown}; ${heldWindow(page)}.`
}

/**
 * The board as `swarm_read` returns it.
 * @param posts - selected posts, oldest first.
 * @param page - retained window, filter floor, and text bound.
 * @returns a readable board page naming the window the store still holds.
 */
export function formatBoard(posts: readonly BoardPost[], page: BoardPage): string {
  if (page.written === 0) return 'The board is empty.'
  if (posts.length === 0) {
    return `No posts held after #${page.afterSeq}; ${heldWindow(page)}.`
  }
  return [
    boardHeader(posts.length, page),
    ...posts.map(post => formatPost(post, page.maxChars)),
  ].join('\n')
}

/**
 * Member activity the subagent runtime reported for one session.
 */
export type MemberActivity = 'running' | 'inactive' | 'unknown'

/** What the catalog read reported about one swarm's membership. */
export interface StatusReport {
  /** Current activity by member session id. */
  readonly activity: ReadonlyMap<string, MemberActivity>
  /** Branches the catalog could not describe; their members are not counted. */
  readonly unreadable?: readonly UnreadableBranch[]
  /** Longest post text shown before it is cut. */
  readonly maxChars: number
  /** One line describing the plan, when the swarm has one. */
  readonly plan?: string
}

/**
 * The swarm overview as `/swarm status` and `swarm_status` return it.
 * @param swarm - the swarm to describe.
 * @param report - current activity and the branches that could not be read.
 * @returns the status text.
 */
export function formatStatus(swarm: Swarm, report: StatusReport): string {
  const members = [...swarm.members.values()]
  const written = swarm.nextSeq - 1
  const held = swarm.posts.length === 0
    ? written === 0 ? 'empty board' : `empty board of #${written} written`
    : `board #${swarm.posts[0].seq}–#${swarm.posts[swarm.posts.length - 1].seq} of #${written} written`
  const dropped = swarm.droppedPosts === 0
    ? ''
    : `, ${swarm.droppedPosts} post${swarm.droppedPosts === 1 ? '' : 's'} dropped at boardLimit`
  const flags = [
    held + dropped,
    ...(swarm.recovered ? ['recovered from the catalog after reload'] : []),
    ...(swarm.closed ? ['closed'] : []),
  ]
  const mode = swarm.mode === 'survey' ? ' (survey)' : ''
  // A removed member stays in the roster so the board can report it, but it is
  // no longer a participant: a count that ignored that read as four members
  // beside a ballot line about one live member.
  const live = members.filter(member => member.state !== 'killed').length
  const roster = live === members.length
    ? `${String(members.length)} member${members.length === 1 ? '' : 's'}`
    : `${String(members.length)} member${members.length === 1 ? '' : 's'} (${String(live)} live)`
  const lines = [
    `Swarm "${swarm.title}"${mode} — ${roster}, ${flags.join(', ')}.`,
    `Task: ${clip(swarm.task.replace(/\s+/g, ' ').trim(), 400)}`,
    ...(report.plan === undefined ? [] : [report.plan]),
    ...(swarm.mode === 'survey' ? [ballotLine(swarm)] : []),
    '',
    `@${COORDINATOR_NAME} (coordinator) — this conversation`,
  ]
  if (members.length === 0) lines.push('Members: none.')
  for (const member of members) {
    lines.push(describeMember(member, report.activity.get(member.sessionId) ?? 'unknown'))
  }
  if (swarm.recovered) {
    lines.push('', 'Board history was not restored: this swarm was rebuilt from the subagent catalog after a reload, so posts from before it are gone.')
  }
  for (const branch of report.unreadable ?? []) lines.push(`Unreadable: ${describeBranch(branch, swarm)}`)
  const last = swarm.posts[swarm.posts.length - 1]
  if (last !== undefined) lines.push('', `Last post: ${formatPost(last, report.maxChars)}`)
  return lines.join('\n')
}

/** The state one member is in, as both the status view and the panel print it. */
export type EffectiveState = 'running' | 'waiting' | 'killed'

/**
 * Read a member's state from its record and the catalog's activity.
 *
 * Removal wins because the store owns it; otherwise the catalog answers, and a
 * catalog that could not describe the session falls back to the state the
 * member was created with.
 * @param member - the member record.
 * @param activity - the activity the catalog reported for its session.
 * @returns the state to print.
 */
export function effectiveState(member: SwarmMember, activity: MemberActivity): EffectiveState {
  if (member.state === 'killed') return 'killed'
  if (activity === 'running') return 'running'
  if (activity === 'inactive') return 'waiting'
  return member.state
}

/**
 * One member line of the status view.
 * @param member - the member to describe.
 * @param activity - its current activity.
 * @returns the line.
 */
function describeMember(member: SwarmMember, activity: MemberActivity): string {
  return `@${member.name} (${member.role}) — ${effectiveState(member, activity)}, session ${shortSession(member.sessionId)}`
}

/**
 * The ballot line a survey swarm's status view carries.
 * @param swarm - the survey swarm to describe.
 * @returns how many live members voted, and which of them is still missing.
 */
function ballotLine(swarm: Swarm): string {
  const live = [...swarm.members.values()].filter(member => member.state !== 'killed')
  const missing = live
    .filter(member => !swarm.ballots.has(member.name))
    .map(member => `@${member.name}`)
  if (live.length === 0) return 'Ballots: no live member to vote.'
  if (missing.length === 0) return `Ballots: all ${String(live.length)} live members have voted.`
  return `Ballots: ${String(live.length - missing.length)} of ${String(live.length)} live members have voted; missing ${missing.join(', ')}.`
}

/**
 * One unreadable catalog branch, with what its reason means for the listing.
 * @param branch - the diagnostic row.
 * @param swarm - the swarm being described, so a failed root read is not
 * reported as missing members that the store still knows.
 * @returns the line body.
 */
function describeBranch(branch: UnreadableBranch, swarm: Swarm): string {
  const where = branch.path === undefined
    ? `session ${shortSession(branch.sessionId)}`
    : `@${branch.path} (session ${shortSession(branch.sessionId)})`
  const effect = branch.reason === 'unsupported'
    ? 'unknown child mode; its readable catalog was still traversed, so its descendants are counted'
    : branch.sessionId === swarm.coordinatorId
      ? 'the root catalog could not be read, so activity is unknown'
      : 'that branch stopped, so members behind it are not listed or counted'
  return `${where} — ${branch.reason}: ${effect}`
}

/**
 * Shorten a session id for display.
 * @param id - the full session id.
 * @returns the first eight characters, ellipsized when longer.
 */
function shortSession(id: string): string {
  return id.length > 8 ? `${id.slice(0, 8)}…` : id
}
