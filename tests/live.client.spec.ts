/**
 * The live lines: a node subtitle, the poll cadence, and the ticker. Every
 * string here is derived from the payload, so the wording is pinned rather than
 * eyeballed in a browser.
 */
import { describe, expect, it } from 'vitest'
import { memberView, postView, swarmView } from './fixtures.ts'
import {
  cardStatus,
  drawnCardIds,
  newParticipants,
  POLL_FAST_MS,
  POLL_IDLE_MS,
  SUBTITLE_CHARS,
  arrivedSeq,
  clipLine,
  hubActivityDetail,
  newEdgePairs,
  nodeSubtitle,
  pollInterval,
  tickerAge,
  tickerLine,
} from '../src/client/live.ts'
import { dictionaryTranslator, en, ko } from '../src/client/locales.ts'

const EN = dictionaryTranslator(en)
const KO = dictionaryTranslator(ko)
const NOW = 1_700_000_000_000

/** One member with a live activity. */
function withCurrent(current: ReturnType<typeof memberView>['current'], patch: Parameters<typeof memberView>[0] = {}) {
  return memberView({ current, ...patch })
}

describe('pollInterval', () => {
  it('speeds up while anything is running and idles otherwise', () => {
    expect(pollInterval(0)).toBe(POLL_IDLE_MS)
    expect(pollInterval(1)).toBe(POLL_FAST_MS)
    expect(pollInterval(5)).toBe(POLL_FAST_MS)
    expect(POLL_FAST_MS).toBeLessThan(POLL_IDLE_MS)
  })
})

describe('arrivedSeq', () => {
  it('flashes only a post that arrived after an earlier one was shown', () => {
    expect(arrivedSeq(4, null)).toBeNull()
    expect(arrivedSeq(4, 4)).toBeNull()
    expect(arrivedSeq(5, 4)).toBe(5)
    expect(arrivedSeq(null, 4)).toBeNull()
    expect(arrivedSeq(4, null)).toBeNull()
  })
})

describe('clipLine', () => {
  it('keeps short lines and clips long ones on a word', () => {
    expect(clipLine('Running swarm_read')).toBe('Running swarm_read')
    const clipped = clipLine('Running an extremely long tool name that cannot fit')
    expect(clipped.length).toBeLessThanOrEqual(SUBTITLE_CHARS)
    expect(clipped.endsWith('…')).toBe(true)
    // The cut fell on a space, so the last kept word is whole.
    expect(clipped).toBe('Running an…')
    // But a short first word does not swallow the rest of the line.
    expect(clipLine('Running swarm_read', 12)).toBe('Running swa…')
    // One unbroken token has no boundary, so it is cut where it falls.
    expect(clipLine('x'.repeat(40))).toHaveLength(SUBTITLE_CHARS)
  })
})

describe('newEdgePairs', () => {
  const post = (seq: number, from: string, to: string[]) => ({
    seq, from, to, text: 'x', truncated: false, time: seq, notice: false, delivery: [],
  })

  it('marks every pair on the first paint', () => {
    const current = [post(1, 'lead', ['alpha'])]
    expect([...newEdgePairs(null, current)]).toEqual(['lead->alpha'])
  })

  it('marks nothing when the board repaints unchanged', () => {
    const current = [post(1, 'lead', ['alpha']), post(2, 'alpha', ['beta'])]
    expect([...newEdgePairs(current, current)]).toEqual([])
    // A fresh array with the same content is still the same board.
    expect([...newEdgePairs([...current], [...current])]).toEqual([])
  })

  it('marks only the pair a new post landed on', () => {
    const before = [post(1, 'lead', ['alpha']), post(2, 'alpha', ['beta'])]
    const after = [...before, post(3, 'lead', ['gamma'])]
    expect([...newEdgePairs(before, after)]).toEqual(['lead->gamma'])
    // The same pair again is not new, but a newer post on it is.
    expect([...newEdgePairs(before, [...before, post(4, 'lead', ['alpha'])])]).toEqual(['lead->alpha'])
    expect([...newEdgePairs(after, [...after, post(5, 'alpha', ['beta'])])]).toEqual(['alpha->beta'])
  })

  it('ignores runtime notices', () => {
    const before = [post(1, 'lead', ['alpha'])]
    const after = [post(1, 'lead', ['alpha']), { ...post(2, 'swarm', ['lead']), notice: true }]
    expect([...newEdgePairs(before, after)]).toEqual([])
  })
})

describe('cardStatus', () => {
  const swarm = swarmView({})
  const member = (overrides: { kind: 'tool' | 'message' | 'idle', label?: string, snippet?: string }, patch: Parameters<typeof withCurrent>[1] = {}) =>
    withCurrent({ kind: overrides.kind, label: overrides.label ?? '', snippet: overrides.snippet ?? '', at: NOW - 1_000 }, patch)

  it('reports a running tool as a verb and its detail', () => {
    const row = cardStatus({
      member: member({ kind: 'tool', label: 'mcp__playwright__browser_snapshot_file', snippet: '' }),
      coordinator: swarm.coordinator,
      swarm,
      now: NOW,
    }, EN)
    expect(row.verb).toBe('Running')
    expect(row.detail).toBe('mcp__playwright__browser_sn…')
    expect(row.tone).toBe('running')
    expect(row.text).toBe('Running · mcp__playwright__browser_sn…')
  })

  it('reports a said line and an idle time, with the last post head as the detail', () => {
    const said = cardStatus({
      member: member({ kind: 'message', label: '', snippet: 'the lexer is done' }),
      coordinator: swarm.coordinator,
      swarm,
      now: NOW,
    }, EN)
    expect(said).toMatchObject({ verb: 'Said', detail: 'the lexer is done', tone: 'running' })

    const posted = withCurrent(
      { kind: 'idle', label: '', snippet: '', at: NOW - 5_000 },
      { posts: { count: 2, lastAt: NOW, lastSeq: 2, lastText: 'ready for review\nand more' } },
    )
    const idle = cardStatus({ member: posted, coordinator: swarm.coordinator, swarm, now: NOW }, EN)
    expect(idle.verb).toBe('Idle just now')
    expect(idle.detail).toBe('ready for review')
    expect(idle.tone).toBe('idle')
    expect(idle.text).toBe('Idle just now · ready for review')

    const later = cardStatus({
      member: withCurrent({ kind: 'idle', label: '', snippet: '', at: NOW - 120_000 }),
      coordinator: swarm.coordinator,
      swarm,
      now: NOW,
    }, EN)
    expect(later.verb).toBe('Idle since 2m')
    expect(later.detail).toBe('')
    expect(later.text).toBe('Idle since 2m')
  })

  it('reports a running member with nothing read, a waiting member, and a stopped swarm', () => {
    const running = cardStatus({
      member: withCurrent(null, { state: 'running' }),
      coordinator: swarm.coordinator,
      swarm,
      now: NOW,
    }, EN)
    expect(running).toMatchObject({ verb: 'Running', tone: 'running' })

    const waiting = cardStatus({
      member: withCurrent(null, { state: 'waiting' }),
      coordinator: swarm.coordinator,
      swarm,
      now: NOW,
    }, EN)
    expect(waiting).toMatchObject({ verb: 'Waiting', tone: 'waiting' })

    const closed = cardStatus({
      member: withCurrent(null, { state: 'waiting' }),
      coordinator: swarm.coordinator,
      swarm: { ...swarm, status: 'closed' },
      now: NOW,
    }, KO)
    expect(closed).toMatchObject({ verb: KO('statusClosed'), tone: 'stopped' })
  })

  it('reports the hub word and its own newest post', () => {
    const hub = cardStatus({
      coordinator: { ...swarm.coordinator, activity: 'unknown', posts: { count: 3, lastAt: NOW, lastSeq: 3, lastText: 'kickoff sent' } },
      swarm,
      now: NOW,
    }, EN)
    expect(hub.verb).toBe('Unknown')
    expect(hub.detail).toBe('kickoff sent')
    expect(hub.tone).toBe('idle')

    const running = cardStatus({
      coordinator: { ...swarm.coordinator, activity: 'running', posts: { count: 0, lastAt: null, lastSeq: null, lastText: null } },
      swarm,
      now: NOW,
    }, EN)
    expect(running).toMatchObject({ verb: 'Running', detail: '', tone: 'running', text: 'Running' })
  })
})

describe('newParticipants', () => {
  it('marks every card on the first paint', () => {
    expect([...newParticipants(null, ['lead', 'a'])]).toEqual(['lead', 'a'])
  })

  it('marks only the participant that was not drawn before', () => {
    expect([...newParticipants(['lead', 'a'], ['lead', 'a'])]).toEqual([])
    expect([...newParticipants(['lead', 'a'], ['lead', 'a', 'b'])]).toEqual(['b'])
  })

  it('leaves a killed member out of the cards it reads', () => {
    const swarm = swarmView({
      members: [memberView({ name: 'parser', state: 'running' }), memberView({ name: 'gone', state: 'killed' })],
    })
    expect(drawnCardIds(swarm, false)).toEqual(['lead', 'parser'])
  })

  it('reads the cards a payload draws, including the group', () => {
    const waiting = swarmView({
      members: ['one', 'two', 'three'].map(name => memberView({ name, state: 'waiting' })),
    })
    expect(drawnCardIds(waiting, false)).toEqual(['lead', 'fold:idle:lead'])
    expect(drawnCardIds(waiting, true)).toEqual(['lead', 'one', 'two', 'three'])
    const live = swarmView({ members: [memberView({ name: 'parser', state: 'running' })] })
    expect(drawnCardIds(live, false)).toEqual(['lead', 'parser'])
  })
})

describe('nodeSubtitle', () => {
  const swarm = swarmView({})

  it('reports a running tool and a said line for a member', () => {
    expect(nodeSubtitle({
      member: withCurrent({ kind: 'tool', label: 'swarm_read', snippet: '', at: NOW - 2_000 }),
      coordinator: swarm.coordinator,
      swarm,
      now: NOW,
    }, EN)).toBe('Running swarm_read')
    expect(nodeSubtitle({
      member: withCurrent({ kind: 'message', label: '', snippet: 'ok', at: NOW - 2_000 }),
      coordinator: swarm.coordinator,
      swarm,
      now: NOW,
    }, EN)).toBe('Said: ok')
  })

  it('keeps the hub caption to a word and the whole phrase in its detail', () => {
    const hub = { ...swarm.coordinator, activity: 'unknown' as const }
    const short = nodeSubtitle({ member: undefined, coordinator: hub, swarm, now: NOW }, EN)
    // The caption inside the hub's circle has room for a word, not a phrase.
    expect(short).toBe('Unknown')
    expect(short.length).toBeLessThanOrEqual(9)
    // The tooltip keeps the whole statement.
    expect(hubActivityDetail('unknown', EN)).toBe('Activity unknown')
    expect(hubActivityDetail('unknown', KO)).toBe('활동 알 수 없음')
    expect(nodeSubtitle({ member: undefined, coordinator: { ...hub, activity: 'inactive' }, swarm, now: NOW }, KO)).toBe('대기')
  })

  it('says "just now" under a minute and keeps the minute form above it', () => {
    const at = (offset: number) => withCurrent({ kind: 'idle', label: '', snippet: '', at: NOW - offset })
    const subtitle = (offset: number) => nodeSubtitle({
      member: at(offset),
      coordinator: swarm.coordinator,
      swarm,
      now: NOW,
    }, EN)
    expect(subtitle(59_999)).toBe('Idle just now')
    expect(subtitle(60_000)).toBe('Idle since 1m')
    expect(subtitle(0)).toBe('Idle just now')
    expect(nodeSubtitle({
      member: at(59_999),
      coordinator: swarm.coordinator,
      swarm,
      now: NOW,
    }, KO)).toBe('방금까지 대기')
  })

  it('shows idle time, waiting, and a running member with nothing read', () => {
    expect(nodeSubtitle({
      member: withCurrent({ kind: 'idle', label: '', snippet: '', at: NOW - 120_000 }),
      coordinator: swarm.coordinator,
      swarm,
      now: NOW,
    // The panel's existing idle wording, kept: it states when the turn ended.
    }, EN)).toBe('Idle since 2m')
    expect(nodeSubtitle({
      member: memberView({ current: null, state: 'waiting' }),
      coordinator: swarm.coordinator,
      swarm,
      now: NOW,
    }, EN)).toBe('Waiting')
    expect(nodeSubtitle({
      member: memberView({ current: null, state: 'running' }),
      coordinator: swarm.coordinator,
      swarm,
      now: NOW,
    }, EN)).toBe('Running')
  })

  it('gives the coordinator its activity word, and everyone Stopped once closed', () => {
    const active = swarmView({})
    expect(nodeSubtitle({ coordinator: active.coordinator, member: undefined, swarm: active, now: NOW }, EN))
      .toBe('Running')
    const idle = swarmView({ coordinator: { ...active.coordinator, activity: 'inactive' } })
    expect(nodeSubtitle({ coordinator: idle.coordinator, member: undefined, swarm: idle, now: NOW }, EN))
      .toBe('Idle')
    const closed = swarmView({ status: 'closed' })
    expect(nodeSubtitle({
      coordinator: closed.coordinator,
      member: withCurrent({ kind: 'tool', label: 'swarm_read', snippet: '', at: NOW }),
      swarm: closed,
      now: NOW,
    }, EN)).toBe('Stopped')
  })

  it('returns the whole subtitle line for the caller to clip', () => {
    const long = nodeSubtitle({
      member: withCurrent({ kind: 'message', label: '', snippet: 'the parser now reads every token', at: NOW }),
      coordinator: swarm.coordinator,
      swarm,
      now: NOW,
    }, KO)
    // The layout decides the budget, so the line leaves here whole.
    expect(long).toContain('the parser now reads every token')
    expect(clipLine(long, 12).length).toBeLessThanOrEqual(12)
    expect(clipLine(long, 12).endsWith('…')).toBe(true)
  })
})

describe('tickerLine', () => {
  it('prefers the newest running tool', () => {
    const swarm = swarmView({
      members: [
        memberView({
          name: 'scout',
          state: 'running',
          current: { kind: 'tool', label: 'swarm_post', snippet: '', at: NOW - 1_000 },
        }),
        memberView({
          name: 'older',
          state: 'running',
          current: { kind: 'tool', label: 'swarm_read', snippet: '', at: NOW - 9_000 },
        }),
      ],
      posts: [postView({ seq: 3, from: 'lead', to: ['scout'], time: NOW - 5_000 })],
    })
    const line = tickerLine(swarm, NOW, EN)
    expect(line.kind).toBe('running')
    expect(line.text).toBe('@scout is running swarm_post')
    expect(line.at).toBe(NOW - 1_000)
  })

  it('falls back to the newest post with a short age', () => {
    const swarm = swarmView({
      members: [memberView({ name: 'scout', activity: 'inactive' })],
      posts: [
        postView({ seq: 1, from: 'lead', to: ['scout'], time: NOW - 60_000 }),
        postView({ seq: 4, from: 'scout', to: ['lead'], time: NOW - 4_000 }),
        postView({ seq: 5, from: 'swarm', to: [], notice: true, time: NOW - 1_000 }),
      ],
    })
    const line = tickerLine(swarm, NOW, EN)
    expect(line.kind).toBe('posted')
    // The notice is not a post, so the newest real one wins.
    expect(line.text).toBe('@scout posted #4 · 4s')
  })

  it('shows the newest notice when no real post exists, and prefers a real post', () => {
    const noticesOnly = swarmView({
      members: [memberView({ name: 'alpha', state: 'waiting' })],
      posts: [
        postView({ seq: 1, from: 'swarm', to: [], notice: true, text: '@alpha joined as worker', time: NOW - 3_000 }),
        postView({ seq: 2, from: 'swarm', to: [], notice: true, text: '@alpha settled (done)', time: NOW - 2_000 }),
      ],
    })
    const notice = tickerLine(noticesOnly, NOW, EN)
    expect(notice.kind).toBe('notice')
    expect(notice.text).toBe('@alpha settled (done)')
    expect(notice.at).toBe(NOW - 2_000)

    // A real post outranks a notice, and a running tool outranks both.
    const withPost = swarmView({
      members: [memberView({ name: 'alpha', state: 'waiting' })],
      posts: [
        postView({ seq: 1, from: 'swarm', to: [], notice: true, text: '@alpha joined as worker', time: NOW - 9_000 }),
        postView({ seq: 2, from: 'lead', to: ['alpha'], text: 'go', time: NOW - 5_000 }),
      ],
    })
    expect(tickerLine(withPost, NOW, EN).kind).toBe('posted')
    const withRunning = swarmView({
      members: [memberView({
        name: 'alpha',
        state: 'running',
        current: { kind: 'tool', label: 'swarm_read', snippet: '', at: NOW - 1_000 },
      })],
      posts: [postView({ seq: 2, from: 'lead', to: ['alpha'], time: NOW - 5_000 })],
    })
    expect(tickerLine(withRunning, NOW, EN).kind).toBe('running')
  })

  it('falls back to idle when nothing happened', () => {
    const swarm = swarmView({ members: [], posts: [] })
    const line = tickerLine(swarm, NOW, EN)
    expect(line.kind).toBe('idle')
    expect(line.text).toBe('No activity yet')
    expect(line.at).toBeNull()
    // A running member whose current work is a message does not claim the line.
    const message = swarmView({
      members: [memberView({
        name: 'scout',
        state: 'running',
        current: { kind: 'message', label: '', snippet: 'thinking', at: NOW - 1_000 },
      })],
    })
    expect(tickerLine(message, NOW, EN).kind).toBe('idle')
  })

  it('reads minutes once the age passes a minute', () => {
    expect(tickerAge(NOW - 4_000, NOW, EN)).toBe('4s')
    expect(tickerAge(NOW - 120_000, NOW, EN)).toBe('2m')
    expect(tickerAge(NOW - 120_000, NOW, KO)).toBe('2분')
  })
})
