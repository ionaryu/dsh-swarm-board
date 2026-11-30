/**
 * Derivations the redesign prints: task progress, member groups, threads, local
 * search and the inline-code split. Every number here must come from the
 * payload, so each case states exactly which field decided it.
 */
import { describe, expect, it } from 'vitest'
import { memberView, postView, swarmView } from './fixtures.ts'
import {
  codeSegments,
  filterMembers,
  filterPosts,
  memberGroups,
  runningMembers,
  taskProgress,
  threads,
} from '../src/client/derive.ts'
import { dictionaryTranslator, en, ko } from '../src/client/locales.ts'

const EN = dictionaryTranslator(en)
const KO = dictionaryTranslator(ko)

describe('taskProgress', () => {
  it('counts a member as done once it posted, and the rest as up next', () => {
    const swarm = swarmView({
      members: [
        memberView({ name: 'parser', posts: { count: 2, lastAt: 5, lastSeq: 2, lastText: 'done' } }),
        memberView({ name: 'docs' }),
        memberView({ name: 'verify', posts: { count: 1, lastAt: 6, lastSeq: 3, lastText: 'ok' } }),
      ],
    })
    const progress = taskProgress(swarm)
    expect(progress.done.map(member => member.name)).toEqual(['parser', 'verify'])
    expect(progress.next.map(member => member.name)).toEqual(['docs'])
    expect(progress.total).toBe(3)
  })

  it('does not count a removed member as a work item', () => {
    const swarm = swarmView({
      members: [
        memberView({ name: 'parser', state: 'killed', posts: { count: 1, lastAt: 5, lastSeq: 1, lastText: 'x' } }),
        memberView({ name: 'docs' }),
      ],
    })
    const progress = taskProgress(swarm)
    expect(progress.total).toBe(1)
    expect(progress.done).toHaveLength(0)
    expect(progress.next.map(member => member.name)).toEqual(['docs'])
  })
})

describe('memberGroups', () => {
  it('puts running members in active and everyone else on standby', () => {
    const swarm = swarmView({
      members: [
        memberView({ name: 'parser', state: 'running' }),
        memberView({ name: 'docs', state: 'waiting' }),
        memberView({ name: 'old', state: 'killed' }),
      ],
    })
    const groups = memberGroups(swarm)
    expect(groups.active.map(member => member.name)).toEqual(['parser'])
    expect(groups.standingBy.map(member => member.name)).toEqual(['docs', 'old'])
    expect(runningMembers(swarm).map(member => member.name)).toEqual(['parser'])
  })
})

describe('threads', () => {
  it('gives one thread per member with a goal, its fraction and its newest post', () => {
    const swarm = swarmView({
      board: { written: 9, heldFirst: 1, heldLast: 9, dropped: 0, limit: 200 },
      members: [
        memberView({
          name: 'parser',
          posts: { count: 3, lastAt: 10, lastSeq: 7, lastText: 'lexer done' },
        }),
        memberView({ name: 'docs', brief: 'Own the docs', posts: { count: 0, lastAt: null, lastSeq: null, lastText: null } }),
      ],
    })
    const cards = threads(swarm, EN)
    expect(cards.map(card => [card.member.name, card.fraction, card.now])).toEqual([
      ['parser', '3 / 9 posts', 'lexer done'],
      ['docs', 'No posts yet', null],
    ])
    expect(threads(swarm, KO)[0]?.fraction).toBe('3 / 9개 게시물')
    // The card carries a short accessible label of its own.
    expect(threads(swarm, EN)[0]?.label).toBe('Thread for @parser')
  })

  it('skips a member whose goal was never recovered', () => {
    const swarm = swarmView({
      members: [
        memberView({ name: 'parser', briefRecovered: true }),
        memberView({ name: 'docs', brief: 'Own the docs' }),
      ],
    })
    expect(threads(swarm, EN).map(card => card.member.name)).toEqual(['docs'])
  })
})

describe('filterPosts', () => {
  const posts = [
    postView({ seq: 1, from: 'lead', to: ['parser'], text: 'start the parser' }),
    postView({ seq: 2, from: 'parser', to: ['lead'], text: 'the LEXER is done' }),
    postView({
      seq: 3,
      from: 'lead',
      to: ['parser', 'docs'],
      text: 'and the docs',
      delivery: [{ name: 'docs', outcome: 'failed', code: 'NOT_CONTINUABLE', reason: 'no follow-up' }],
    }),
  ]

  it('matches sender, recipient and body, case-insensitively', () => {
    // Matches the recipient in 1 and 3 and the sender in 2.
    expect(filterPosts(posts, 'PARSER').map(post => post.seq)).toEqual([1, 2, 3])
    expect(filterPosts(posts, 'docs').map(post => post.seq)).toEqual([3])
    expect(filterPosts(posts, 'lexer').map(post => post.seq)).toEqual([2])
    expect(filterPosts(posts, '   ').map(post => post.seq)).toEqual([1, 2, 3])
  })

  it('keeps only posts with a failed delivery when asked', () => {
    expect(filterPosts(posts, '', true).map(post => post.seq)).toEqual([3])
  })
})

describe('filterMembers', () => {
  const members = [
    memberView({ name: 'parser', brief: 'Own packages/parser' }),
    memberView({ name: 'docs', brief: 'Own the API docs', sessionId: 'child-2-xyz' }),
  ]

  it('matches name and brief, case-insensitively', () => {
    expect(filterMembers(members, 'PARSER').map(member => member.name)).toEqual(['parser'])
    expect(filterMembers(members, 'api docs').map(member => member.name)).toEqual(['docs'])
    expect(filterMembers(members, '').map(member => member.name)).toEqual(['parser', 'docs'])
  })
})

describe('codeSegments', () => {
  it('splits backticked runs into code and leaves the rest plain', () => {
    expect(codeSegments('run `npm test` then `ship`')).toEqual([
      { code: false, text: 'run ' },
      { code: true, text: 'npm test' },
      { code: false, text: ' then ' },
      { code: true, text: 'ship' },
    ])
    expect(codeSegments('no code here')).toEqual([{ code: false, text: 'no code here' }])
    // An unpaired backtick stays plain text rather than opening a chip.
    expect(codeSegments('half `open')).toEqual([{ code: false, text: 'half `open' }])
  })
})
