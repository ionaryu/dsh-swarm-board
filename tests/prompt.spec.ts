import { describe, expect, it } from 'vitest'
import { coordinatorBrief, formatBoard, formatPost, formatStatus, memberBrief, titleFromTask } from '../src/prompt.ts'
import type { BoardPost, Swarm } from '../src/types.ts'

function post(seq: number, from: string, to: string[], text: string): BoardPost {
  return { seq, from, to, text, time: seq }
}

function swarm(): Swarm {
  return {
    title: 'tests',
    task: 'Add tests for the parser',
    coordinatorId: 'coordinator',
    provider: 'spawn',
    createdAt: 0,
    members: new Map([
      ['parser', { name: 'parser', role: 'worker', sessionId: 'child-00000001', brief: 'b', createdAt: 1, state: 'waiting' }],
      ['verifier', { name: 'verifier', role: 'verifier', sessionId: 'child-00000002', brief: 'b', createdAt: 2, state: 'killed' }],
    ]),
    posts: [post(1, 'lead', ['parser'], 'start')],
    closed: false,
    nextSeq: 2,
  }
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
    expect(formatPost(post(7, 'api-tests', ['verifier', 'lead'], 'done'))).toBe('[#7] @api-tests → @verifier, @lead: done')
  })

  it('marks runtime notices', () => {
    expect(formatPost(post(2, 'swarm', [], '@parser joined as worker'))).toBe('[#2] swarm: @parser joined as worker')
  })
})

describe('formatBoard', () => {
  it('reports an empty board and an empty page differently', () => {
    expect(formatBoard([], { total: 0, oldestSeq: 1 })).toBe('The board is empty.')
    expect(formatBoard([], { total: 4, oldestSeq: 3 })).toBe('No posts after #2.')
  })

  it('lists posts oldest first under a header', () => {
    const text = formatBoard([post(1, 'lead', [], 'a'), post(2, 'lead', [], 'b')], { total: 2, oldestSeq: 1 })
    expect(text.split('\n')).toEqual([
      'Board: 2 posts shown, newest #2 of #2.',
      '[#1] @lead: a',
      '[#2] @lead: b',
    ])
  })
})

describe('formatStatus', () => {
  it('lists the coordinator, member states, and the newest post', () => {
    const text = formatStatus(swarm(), new Map([['child-00000001', 'running']]))
    expect(text).toContain('Swarm "tests" — 2 members, 1 post.')
    expect(text).toContain('@lead (coordinator) — this conversation')
    expect(text).toContain('@parser (worker) — running')
    expect(text).toContain('@verifier (verifier) — killed')
    expect(text).toContain('Last post: [#1] @lead → @parser: start')
  })
})

describe('briefs', () => {
  it('tells the coordinator not to do the work itself and names the limits', () => {
    const text = coordinatorBrief({ title: 'tests', task: 'Add tests', maxMembers: 4, provider: 'spawn' })
    expect(text).toContain('you are its coordinator')
    expect(text).toContain('You do not do the technical work yourself')
    expect(text).toContain('at most 4 members')
    expect(text).toContain('swarm_add_member')
  })

  it('gives a member its brief, the task, and the board rules', () => {
    const text = memberBrief({ name: 'parser', role: 'worker', title: 'tests', task: 'Add tests', brief: 'Own src/parse.ts' })
    expect(text).toContain('You are @parser, the worker on swarm "tests"')
    expect(text).toContain('Own src/parse.ts')
    expect(text).toContain('swarm_post')
    expect(text).not.toContain('As the verifier')
  })

  it('adds the role-specific rule for a verifier', () => {
    const text = memberBrief({ name: 'checker', role: 'verifier', title: 'tests', task: 'Add tests', brief: 'Check the diff' })
    expect(text).toContain('As the verifier')
  })
})
