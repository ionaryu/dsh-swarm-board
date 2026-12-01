/**
 * The live lines: a node subtitle, the poll cadence, and the ticker. Every
 * string here is derived from the payload, so the wording is pinned rather than
 * eyeballed in a browser.
 */
import { describe, expect, it } from 'vitest'
import { memberView, postView, swarmView } from './fixtures.ts'
import {
  POLL_FAST_MS,
  POLL_IDLE_MS,
  SUBTITLE_CHARS,
  arrivedSeq,
  clipLine,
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
    expect(clipped.slice(0, -1).trimEnd()).toBe('Running an…'.slice(0, -1).trimEnd())
    // One unbroken token has no boundary, so it is cut where it falls.
    expect(clipLine('x'.repeat(40))).toHaveLength(SUBTITLE_CHARS)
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
      member: withCurrent({ kind: 'message', label: '', snippet: 'lexer done', at: NOW - 2_000 }),
      coordinator: swarm.coordinator,
      swarm,
      now: NOW,
    }, EN)).toBe('Said: lexer done')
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

  it('clips a long subtitle in both languages', () => {
    const long = nodeSubtitle({
      member: withCurrent({ kind: 'message', label: '', snippet: 'the parser now reads every token', at: NOW }),
      coordinator: swarm.coordinator,
      swarm,
      now: NOW,
    }, KO)
    expect(long.length).toBeLessThanOrEqual(SUBTITLE_CHARS)
    expect(long.endsWith('…')).toBe(true)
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
