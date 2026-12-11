/**
 * View-helper tests: every string the panel shows is built by these helpers, so
 * both dictionaries and every branch are covered without a DOM.
 */
import { describe, expect, it } from 'vitest'
import type { SnapshotPost, SnapshotSwarm } from '../src/snapshot-types.ts'
import { postView } from './fixtures.ts'
import {
  activityLabelKey,
  briefOf,
  chipLabelKey,
  clockTime,
  countsLine,
  currentLine,
  deliveryFailure,
  memberRoleKey,
  memberStateKey,
  postHead,
  recoveredNotes,
  relativeTime,
  shortSession,
  statusChip,
  taskOf,
  titleOf,
} from '../src/client/format.ts'
import { dictionaryTranslator, en, ko } from '../src/client/locales.ts'

const EN = dictionaryTranslator(en)
const KO = dictionaryTranslator(ko)

/** A participant that never posted. */
const NO_POSTS = { count: 0, lastAt: null, lastSeq: null, lastText: null } as const

/** A swarm view with nothing in it, plus whatever a test overrides. */
function swarmView(overrides: Partial<SnapshotSwarm> = {}): SnapshotSwarm {
  return {
    title: 'Audit trail',
    task: 'Add an audit trail',
    provider: 'spawn',
    status: 'active',
    recovered: false,
    recoveredTitle: false,
    recoveredTask: false,
    boardFromSession: false,
  restored: false,
    createdAt: 1,
    coordinator: { sessionId: 'coordinator', name: 'lead', activity: 'running', posts: NO_POSTS },
    board: { written: 0, heldFirst: 0, heldLast: 0, dropped: 0, limit: 200 },
    counts: {
      members: { total: 0, running: 0, waiting: 0, killed: 0, unknown: 0 },
      posts: 0,
      dropped: 0,
      failedDeliveries: 0,
    },
    running: [],
    members: [],
    posts: [],
    unreadable: [],
    ...overrides,
  }
}

/** One board post. */
function post(overrides: Partial<SnapshotPost> = {}): SnapshotPost {
  return { seq: 3, from: 'lead', to: ['parser'], text: 'start', truncated: false, time: 1_000, notice: false, delivery: [], ...overrides }
}

describe('status chip', () => {
  it('puts stopped before recovered before active', () => {
    expect(statusChip(swarmView())).toBe('active')
    expect(statusChip(swarmView({ recovered: true }))).toBe('recovered')
    expect(statusChip(swarmView({ status: 'closed' }))).toBe('closed')
    expect(statusChip(swarmView({ status: 'closed', recovered: true }))).toBe('closed')
  })

  it('names the chip in both languages', () => {
    expect(chipLabelKey('active')).toBe('statusActive')
    expect(EN(chipLabelKey('recovered'))).toBe('Recovered')
    expect(KO(chipLabelKey('closed'))).toBe('중지됨')
  })
})

describe('recovered copy', () => {
  it('replaces the host parentheticals with the panel\'s own copy', () => {
    const recovered = swarmView({
      recovered: true,
      recoveredTitle: true,
      recoveredTask: true,
      title: '(recovered swarm)',
      task: '(task text unavailable after reload)',
    })
    expect(titleOf(recovered, EN)).toBe('Recovered swarm')
    expect(taskOf(recovered, EN)).toBe('The original task text is gone after the reload.')
    expect(titleOf(recovered, KO)).toBe('복구된 스웜')
    expect(taskOf(recovered, KO)).toBe('다시 불러온 뒤라 원래 작업 내용이 남아 있지 않습니다.')
  })

  it('keeps a live title and task verbatim', () => {
    const live = swarmView()
    expect(titleOf(live, EN)).toBe('Audit trail')
    expect(taskOf(live, EN)).toBe('Add an audit trail')
  })

  it('replaces a recovered brief but keeps a restated one', () => {
    const recovered: SnapshotSwarm['members'][number] = {
      name: 'parser',
      role: 'worker',
      state: 'waiting',
      activity: 'unknown',
      sessionId: 'child-1',
      brief: '(brief unavailable after reload; ask the coordinator to restate the work)',
      briefTruncated: false,
      briefRecovered: true,
      briefFromSession: false,
      goalSummary: '',
      current: null,
      posts: NO_POSTS,
      createdAt: 1,
    }
    expect(briefOf(recovered, EN)).toBe('This member was recovered after a reload, so its brief is gone.')
    expect(briefOf({ ...recovered, brief: 'Own the parser', briefRecovered: false }, EN)).toBe('Own the parser')
  })
})

describe('live activity line', () => {
  const NOW = 10_000_000

  it('words a tool, a message and idle in both languages', () => {
    expect(currentLine({ kind: 'tool', label: 'swarm_read', snippet: '', at: NOW }, NOW, EN))
      .toBe('Running swarm_read')
    expect(currentLine({ kind: 'message', label: '', snippet: 'checking the parser', at: NOW }, NOW, EN))
      .toBe('Said: checking the parser')
    expect(currentLine({ kind: 'idle', label: '', snippet: '', at: NOW - 120_000 }, NOW, EN))
      .toBe('Idle since 2m')
    expect(currentLine({ kind: 'tool', label: 'swarm_read', snippet: '', at: NOW }, NOW, KO))
      .toBe('swarm_read 실행 중')
    expect(currentLine({ kind: 'idle', label: '', snippet: '', at: NOW - 120_000 }, NOW, KO))
      .toBe('2분 전부터 대기 중')
  })

  it('says nothing without facts', () => {
    expect(currentLine(null, NOW, EN)).toBeUndefined()
    expect(currentLine({ kind: 'tool', label: '', snippet: '', at: NOW }, NOW, EN)).toBeUndefined()
    expect(currentLine({ kind: 'message', label: '', snippet: '', at: NOW }, NOW, EN)).toBeUndefined()
  })
})

describe('recovered notes', () => {
  /** One member of a recovered swarm, with whatever recovery state a test needs. */
  function member(overrides: Partial<SnapshotSwarm['members'][number]> = {}): SnapshotSwarm['members'][number] {
    return {
      name: 'parser',
      role: 'worker',
      state: 'waiting',
      activity: 'inactive',
      sessionId: 'child-1',
      brief: '(brief unavailable after reload; ask the coordinator to restate the work)',
      briefTruncated: false,
      briefRecovered: true,
      briefFromSession: false,
      goalSummary: '',
      current: null,
      posts: NO_POSTS,
      createdAt: 1,
      ...overrides,
    }
  }

  it('states only what the payload still holds', () => {
    const swarm = swarmView({
      recovered: true,
      boardFromSession: true,
      posts: [post()],
      members: [
        member({ name: 'parser', brief: 'Own the parser', briefFromSession: true, briefRecovered: false }),
        member({ name: 'docs', brief: 'Own the docs', briefFromSession: true, briefRecovered: false }),
      ],
    })
    expect(recoveredNotes(swarm, EN)).toEqual([
      'Rebuilt from the subagent catalog after a reload.',
      '2 member goals were recovered from their sessions.',
      'The board was rebuilt from the session log.',
    ])
    expect(recoveredNotes(swarm, EN).join(' ')).not.toContain('gone')
    expect(recoveredNotes(swarm, EN).join(' ')).not.toContain('could not be recovered')
    expect(recoveredNotes(swarm, KO)[1]).toBe('멤버 목표 2개를 세션에서 복구했습니다.')
  })

  it('says what is missing when neither the goals nor the board came back', () => {
    const swarm = swarmView({
      recovered: true,
      boardFromSession: false,
      posts: [],
      members: [member()],
    })
    expect(recoveredNotes(swarm, EN)).toEqual([
      'Rebuilt from the subagent catalog after a reload.',
      'One member goal could not be recovered.',
      'No board posts could be recovered from the session log.',
    ])
  })

  it('reports a restored board in one line and drops the rebuilt copy', () => {
    const restored = swarmView({ restored: true, recovered: true, boardFromSession: true, posts: [postView({})] })
    expect(recoveredNotes(restored, EN)).toEqual([EN('boardRestored')])
    expect(recoveredNotes(restored, KO)).toEqual([KO('boardRestored')])
    // A restored board is the full record, so no rebuilt line is claimed.
    expect(recoveredNotes(restored, EN).join(' ')).not.toContain(EN('recoveredBoard'))
    // A live board still reports nothing.
    expect(recoveredNotes(swarmView({}), EN)).toEqual([])
  })

  it('keeps the base line only when the panel has nothing to report, and nothing at all for a live swarm', () => {
    // Recovered, then it posted and briefed a member again: nothing is lost.
    const bare = swarmView({
      recovered: true,
      boardFromSession: false,
      posts: [post()],
      members: [member({ brief: 'Own the parser', briefRecovered: false })],
    })
    expect(recoveredNotes(bare, EN)).toEqual(['Rebuilt from the subagent catalog after a reload.'])
    expect(recoveredNotes(swarmView(), EN)).toEqual([])
  })
})

describe('countsLine', () => {
  it('counts members and posts', () => {
    const view = swarmView({
      counts: {
        members: { total: 3, running: 2, waiting: 1, killed: 0, unknown: 0 },
        posts: 7,
        dropped: 0,
        failedDeliveries: 0,
      },
    })
    expect(countsLine(view, EN)).toBe('3 members · 7 posts')
    expect(countsLine(view, KO)).toBe('멤버 3명 · 게시물 7개')
  })

  it('adds the loss the board and the deliveries report', () => {
    const view = swarmView({
      counts: {
        members: { total: 1, running: 0, waiting: 1, killed: 0, unknown: 0 },
        posts: 2,
        dropped: 4,
        failedDeliveries: 1,
      },
    })
    expect(countsLine(view, EN)).toBe('1 member · 2 posts · 4 dropped · 1 not delivered')
  })

  it('names the mode and the ballot progress of a survey swarm', () => {
    const view = swarmView({
      mode: 'survey',
      ballots: { voted: 2, live: 4, missing: ['a', 'b'] },
      counts: {
        members: { total: 4, running: 2, waiting: 2, killed: 0, unknown: 0 },
        posts: 7,
        dropped: 0,
        failedDeliveries: 0,
      },
    })
    expect(countsLine(view, EN)).toBe('Survey · 4 members · 7 posts · 2 of 4 ballots')
    expect(countsLine(view, KO)).toBe('조사 · 멤버 4명 · 게시물 7개 · 투표 2/4')
  })

  it('says nothing about ballots for a work swarm', () => {
    const view = swarmView({
      counts: {
        members: { total: 1, running: 0, waiting: 1, killed: 0, unknown: 0 },
        posts: 2,
        dropped: 0,
        failedDeliveries: 0,
      },
    })
    expect(countsLine(view, EN)).not.toContain('ballot')
    expect(countsLine(view, EN)).not.toContain('Survey')
  })

  it('singularizes one post', () => {
    const view = swarmView({
      counts: {
        members: { total: 2, running: 1, waiting: 1, killed: 0, unknown: 0 },
        posts: 1,
        dropped: 0,
        failedDeliveries: 0,
      },
    })
    expect(countsLine(view, EN)).toBe('2 members · 1 post')
    expect(countsLine(view, KO)).toBe('멤버 2명 · 게시물 1개')
  })

  it('says so when no member exists yet', () => {
    expect(countsLine(swarmView(), EN)).toBe('No members yet · 0 posts')
    expect(countsLine(swarmView(), KO)).toBe('아직 멤버가 없습니다 · 게시물 0개')
  })
})

describe('keys', () => {
  it('map roles, states and activity', () => {
    expect(memberRoleKey('worker')).toBe('roleWorker')
    expect(memberRoleKey('verifier')).toBe('roleVerifier')
    expect(memberRoleKey('monitor')).toBe('roleMonitor')
    expect(memberStateKey('running')).toBe('stateRunning')
    expect(memberStateKey('waiting')).toBe('stateWaiting')
    expect(memberStateKey('killed')).toBe('stateKilled')
    expect(activityLabelKey('inactive')).toBe('activityInactive')
    expect(activityLabelKey('unknown')).toBe('activityUnknown')
  })
})

describe('deliveryFailure', () => {
  it('answers undefined when every delivery landed', () => {
    expect(deliveryFailure(post({ delivery: [{ name: 'parser', outcome: 'delivered' }] }), EN)).toBeUndefined()
    expect(deliveryFailure(post(), EN)).toBeUndefined()
  })

  it('names the recipients and the reason, code included', () => {
    const entry = post({
      delivery: [
        { name: 'parser', outcome: 'failed', code: 'NOT_CONTINUABLE', reason: 'session does not accept follow-up input' },
        { name: 'docs', outcome: 'delivered' },
      ],
    })
    expect(deliveryFailure(entry, EN))
      .toBe('not delivered: @parser — NOT_CONTINUABLE: session does not accept follow-up input')
    expect(deliveryFailure(entry, KO))
      .toBe('전달 실패: @parser — NOT_CONTINUABLE: session does not accept follow-up input')
  })

  it('keeps a code without a reason and a reason without a code', () => {
    const codeOnly = post({ delivery: [{ name: 'a', outcome: 'failed', code: 'NOT_FOUND' }] })
    expect(deliveryFailure(codeOnly, EN)).toBe('not delivered: @a — NOT_FOUND')
    const reasonOnly = post({ delivery: [{ name: 'b', outcome: 'failed', reason: 'no live owner' }] })
    expect(deliveryFailure(reasonOnly, EN)).toBe('not delivered: @b — no live owner')
    const bare = post({ delivery: [{ name: 'c', outcome: 'failed' }] })
    expect(deliveryFailure(bare, EN)).toBe('not delivered: @c — ')
  })

  it('lists every failed name and de-duplicates reasons', () => {
    const many = post({
      delivery: [
        { name: 'a', outcome: 'failed', reason: 'timeout' },
        { name: 'b', outcome: 'failed', reason: 'timeout' },
        { name: 'c', outcome: 'failed', reason: 'gone' },
      ],
    })
    expect(deliveryFailure(many, EN)).toBe('not delivered: @a, @b, @c — timeout; gone')
  })
})

describe('postHead', () => {
  it('labels the sequence, speaker and audience', () => {
    expect(postHead(post())).toEqual({ seq: '#3', speaker: 'lead', audience: '@parser', notice: false })
  })

  it('omits the audience for a notice', () => {
    expect(postHead(post({ from: 'swarm', to: [], notice: true })))
      .toEqual({ seq: '#3', speaker: 'swarm', audience: undefined, notice: true })
  })
})

describe('relativeTime', () => {
  const now = 100_000_000

  it('renders now, minutes, hours and days', () => {
    expect(relativeTime(now - 5_000, now, EN)).toBe('now')
    expect(relativeTime(now - 5 * 60_000, now, EN)).toBe('5m')
    expect(relativeTime(now - 3 * 3_600_000, now, EN)).toBe('3h')
    expect(relativeTime(now - 2 * 86_400_000, now, EN)).toBe('2d')
  })

  it('follows the active dictionary', () => {
    expect(relativeTime(now - 5 * 60_000, now, KO)).toBe('5분')
    expect(relativeTime(now - 2 * 86_400_000, now, KO)).toBe('2일')
  })

  it('clamps a clock that is ahead of the body', () => {
    expect(relativeTime(now + 60_000, now, EN)).toBe('now')
  })
})

describe('labels', () => {
  it('formats a clock time', () => {
    expect(clockTime(1_700_000_000_000)).toMatch(/\d/)
    expect(clockTime(1_700_000_000_000)).not.toMatch(/Invalid/)
  })

  it('shortens a session id only when it is long', () => {
    expect(shortSession('abcd1234')).toBe('abcd1234')
    expect(shortSession('abcd1234efgh')).toBe('abcd1234…')
  })
})
