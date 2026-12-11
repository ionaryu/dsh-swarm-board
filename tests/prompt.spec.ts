import { describe, expect, it } from 'vitest'
import {
  coordinatorBrief,
  formatBoard,
  formatPost,
  formatStatus,
  memberBrief,
  titleFromTask,
} from '../src/prompt.ts'
import { RESERVED_NAMES } from '../src/mentions.ts'
import type { BoardPost, Swarm } from '../src/types.ts'

function post(
  seq: number,
  from: string,
  to: string[],
  text: string,
  delivery: BoardPost['delivery'] = [],
): BoardPost {
  return { seq, from, to, text, time: seq, delivery }
}

function swarm(): Swarm {
  return {
    title: 'tests',
    task: 'Add tests for the parser',
    coordinatorId: 'coordinator',
    provider: 'spawn',
    createdAt: 0,
    mode: 'work',
    members: new Map([
      ['parser', { name: 'parser', role: 'worker', sessionId: 'child-00000001', brief: 'b', createdAt: 1, state: 'waiting' }],
      ['verifier', { name: 'verifier', role: 'verifier', sessionId: 'child-00000002', brief: 'b', createdAt: 2, state: 'killed' }],
    ]),
    ballots: new Map(),
    posts: [post(1, 'lead', ['parser'], 'start')],
    closed: false,
    nextSeq: 2,
    droppedPosts: 0,
    recovered: false,
  restored: false,
  }
}

/** A board page holding one post, as the read tool builds it. */
const page = {
  written: 1,
  heldFirst: 1,
  heldLast: 1,
  dropped: 0,
  afterSeq: 0,
  maxChars: 4000,
}

describe('titleFromTask', () => {
  it('uses the first line, strips markdown, and bounds the length', () => {
    expect(titleFromTask('## Add tests\nmore detail')).toBe('Add tests')
    expect(titleFromTask('')).toBe('swarm')
    expect(titleFromTask('x'.repeat(200))).toHaveLength(60)
  })
})

describe('formatPost', () => {
  it('names the sender, recipients, and sequence', () => {
    expect(formatPost(post(7, 'api-tests', ['verifier', 'lead'], 'done'), 4000)).toBe('[#7] @api-tests → @verifier, @lead: done')
  })

  it('marks runtime notices', () => {
    expect(formatPost(post(2, 'swarm', [], '@parser joined as worker'), 4000)).toBe('[#2] swarm: @parser joined as worker')
  })

  it('marks a recipient the post never reached', () => {
    const undelivered = post(3, 'lead', ['parser'], 'take this', [
      { name: 'parser', sessionId: 'child-1', outcome: 'failed', code: 'UNAUTHORIZED', reason: 'no live owner' },
    ])
    expect(formatPost(undelivered, 4000)).toBe('[#3] @lead → @parser: take this — not delivered: @parser (UNAUTHORIZED: no live owner)')
  })

  it('cuts the text at the configured bound', () => {
    expect(formatPost(post(4, 'lead', [], 'x'.repeat(20)), 10)).toBe('[#4] @lead: xxxxxxxxx…')
  })
})

describe('formatBoard', () => {
  it('reports an empty board and a page with nothing after the floor differently', () => {
    expect(formatBoard([], { ...page, written: 0 })).toBe('The board is empty.')
    expect(formatBoard([], { ...page, written: 4, heldFirst: 1, heldLast: 4, afterSeq: 4 }))
      .toBe('No posts held after #4; the board holds #1–#4 of #4 written.')
  })

  it('lists posts oldest first under a header naming the held window', () => {
    const text = formatBoard(
      [post(1, 'lead', [], 'a'), post(2, 'lead', [], 'b')],
      { ...page, written: 2, heldFirst: 1, heldLast: 2 },
    )
    expect(text.split('\n')).toEqual([
      'Board: 2 posts shown; the board holds #1–#2 of #2 written.',
      '[#1] @lead: a',
      '[#2] @lead: b',
    ])
  })

  it('says what the board limit dropped and when the read budget cut the page', () => {
    const text = formatBoard(
      [post(3, 'lead', [], 'c')],
      { ...page, written: 5, heldFirst: 3, heldLast: 5, dropped: 2, budgetTrimmed: true },
    )
    expect(text.split('\n')[0])
      .toBe('Board: 1 post shown (read budget reached); the board holds #3–#5 of #5 written; 2 older posts dropped at boardLimit.')
  })
})

describe('formatStatus', () => {
  it('lists the coordinator, member states, and the newest post', () => {
    const text = formatStatus(swarm(), { activity: new Map([['child-00000001', 'running']]), maxChars: 4000 })
    // The fixture's verifier is killed, so the roster says how many are live.
    expect(text).toContain('Swarm "tests" — 2 members (1 live), board #1–#1 of #1 written.')
    expect(text).toContain('@lead (coordinator) — this conversation')
    expect(text).toContain('@parser (worker) — running')
    expect(text).toContain('@verifier (verifier) — killed')
    expect(text).toContain('Last post: [#1] @lead → @parser: start')
  })

  it('counts a roster with no removed member without a live suffix', () => {
    const allLive: Swarm = {
      ...swarm(),
      members: new Map([
        ['parser', { name: 'parser', role: 'worker', sessionId: 'child-00000001', brief: 'b', createdAt: 1, state: 'waiting' }],
      ]),
    }
    const text = formatStatus(allLive, { activity: new Map(), maxChars: 4000 })
    expect(text).toContain('Swarm "tests" — 1 member, board #1–#1 of #1 written.')
    expect(text).not.toContain('(1 live)')
  })

  it('says a swarm has no members, and one recovered swarm lost its board', () => {
    const empty: Swarm = { ...swarm(), members: new Map(), posts: [], nextSeq: 1, recovered: true }
    const text = formatStatus(empty, { activity: new Map(), maxChars: 4000 })
    expect(text).toContain('Members: none.')
    expect(text).toContain('empty board, recovered from the catalog after reload')
    expect(text).toContain('Board history was not restored')
  })

  it('reports each catalog branch it could not describe', () => {
    const text = formatStatus(swarm(), {
      activity: new Map(),
      maxChars: 4000,
      unreadable: [
        { sessionId: 'deadbeef-0001', reason: 'corrupt' },
        { sessionId: 'deadbeef-0002', reason: 'unsupported', path: 'lead/odd' },
      ],
    })
    expect(text).toContain('Unreadable: session deadbeef… — corrupt: that branch stopped, so members behind it are not listed or counted')
    expect(text).toContain('Unreadable: @lead/odd (session deadbeef…) — unsupported: unknown child mode; its readable catalog was still traversed')
  })
})

describe('briefs', () => {
  it('tells the coordinator not to do the work itself and names the enforced rules', () => {
    const text = coordinatorBrief({ title: 'tests', task: 'Add tests', maxMembers: 4, provider: 'spawn' })
    expect(text).toContain('you are its coordinator')
    expect(text).toContain('You do not do the technical work yourself')
    expect(text).toContain('At most 4 live members at once')
    expect(text).toContain('lowercase letters, digits and "-", at most 32 characters')
    expect(text).toContain('lowercased before it is checked')
    // The brief renders the same reserved set the membership check enforces.
    expect(text).toContain(RESERVED_NAMES.join(', '))
    expect(text).toContain('human')
    expect(text).toContain('workers')
    expect(text).toContain('exit status')
    expect(text).toContain('swarm_add_member')
  })

  it('gives a member its brief, the task, the roster, and the board rules', () => {
    const text = memberBrief({
      name: 'parser',
      role: 'worker',
      title: 'tests',
      task: 'Add tests',
      brief: 'Own src/parse.ts',
      roster: [{ name: 'checker', role: 'verifier' }],
    })
    expect(text).toContain('You are @parser, the worker on swarm "tests"')
    expect(text).toContain('Own src/parse.ts')
    expect(text).toContain('- @checker (verifier)')
    expect(text).toContain('Only the coordinator adds or removes members')
    expect(text).toContain('swarm_post')
    expect(text).not.toContain('As the verifier')
  })

  it('says so when the member is the first one', () => {
    const text = memberBrief({ name: 'parser', role: 'worker', title: 'tests', task: 'Add tests', brief: 'b', roster: [] })
    expect(text).toContain('No other member existed when you were added')
  })

  it('adds the role-specific rule for a verifier', () => {
    const text = memberBrief({
      name: 'checker',
      role: 'verifier',
      title: 'tests',
      task: 'Add tests',
      brief: 'Check the diff',
      roster: [],
    })
    expect(text).toContain('As the verifier')
    expect(text).toContain('exact command you ran and its exit status')
  })

  it('binds the auditor to the user\'s words, not to the work', () => {
    const text = memberBrief({
      name: 'auditor',
      role: 'auditor',
      title: 'tests',
      task: 'Add tests for the parser only',
      brief: 'audit',
      roster: [],
    })
    expect(text).toContain('your subject is the coordinator, not the work')
    expect(text).toContain('Add tests for the parser only')
    expect(text).toContain('`REQUEST:`')
    expect(text).toContain('`NOT REQUESTED:`')
    expect(text).toContain('`AUDIT: pass @<who>`')
    expect(text).toContain('`AUDIT: object @<who>')
    // The verdict names what it judged: the auditor's turns can arrive in a
    // different order than the assignments did.
    expect(text).toContain('name exactly one')
    expect(text).toContain('@lead` for the coordinator\'s own statement')
    // It cannot block, so the brief must not promise a veto.
    expect(text).toContain('You cannot block anything')
    // The generic completion report is replaced, not doubled.
    expect(text).toContain('do not also write the completion report')
    expect(text).not.toContain('As the verifier')
  })

  it('names the auditor to the coordinator only when one runs', () => {
    const withAuditor = coordinatorBrief({
      title: 'tests',
      task: 'Add tests',
      maxMembers: 4,
      provider: 'spawn',
      auditor: 'auditor',
    })
    expect(withAuditor).toContain('@auditor is the auditor, and it is already running')
    expect(withAuditor).toContain('`AUDIT:`')
    expect(withAuditor).toContain('naming the member it judged')
    // The runtime already wakes the auditor per assignment, so a second
    // announcement of the same assignment would cost a duplicate verdict.
    expect(withAuditor).toContain('do not announce the same assignment on the board')
    expect(withAuditor).toContain('Mention it only to correct an assignment or to answer an objection')
    expect(withAuditor).toContain('One auditor per swarm')
    const without = coordinatorBrief({ title: 'tests', task: 'Add tests', maxMembers: 4, provider: 'spawn' })
    expect(without).not.toContain('is the auditor')
  })
})
