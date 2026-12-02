/**
 * Poll-loop tests: the cadence, the hidden-document pause, and disposal — the
 * one place a leak could hide.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { SnapshotBody } from '../src/snapshot-types.ts'
import type { SnapshotOutcome } from '../src/client/api.ts'
import { startPolling } from '../src/client/poll.ts'

/** A body with nothing in it; the loop never inspects one. */
const EMPTY_BODY: SnapshotBody = {
  v: 1,
  generatedAt: 0,
  viewer: { sessionId: 'coordinator', role: 'outside' },
  swarm: null,
  trim: null,
}

const OK: SnapshotOutcome = { kind: 'ok', value: EMPTY_BODY }

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
})

describe('startPolling', () => {
  it('reads once immediately and then every interval', async () => {
    const read = vi.fn(async () => OK)
    const stop = startPolling({ interval: 2_000, read, apply: () => {} })
    expect(read).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(2_000)
    expect(read).toHaveBeenCalledTimes(2)
    await vi.advanceTimersByTimeAsync(6_000)
    expect(read).toHaveBeenCalledTimes(5)
    stop()
  })

  it('stops reading and leaves no timer behind once disposed', async () => {
    const read = vi.fn(async () => OK)
    const apply = vi.fn()
    const stop = startPolling({ interval: 2_000, read, apply })
    await vi.advanceTimersByTimeAsync(2_000)
    expect(read).toHaveBeenCalledTimes(2)
    stop()
    expect(vi.getTimerCount()).toBe(0)
    await vi.advanceTimersByTimeAsync(30_000)
    expect(read).toHaveBeenCalledTimes(2)
    expect(apply).toHaveBeenCalledTimes(2)
  })

  it('is idempotent', async () => {
    const read = vi.fn(async () => OK)
    const stop = startPolling({ interval: 2_000, read, apply: () => {} })
    stop()
    stop()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('does not read while the document is hidden but keeps its cadence', async () => {
    let visible = false
    const read = vi.fn(async () => OK)
    const stop = startPolling({ interval: 2_000, read, apply: () => {}, visible: () => visible })
    expect(read).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(6_000)
    expect(read).not.toHaveBeenCalled()
    visible = true
    await vi.advanceTimersByTimeAsync(2_000)
    expect(read).toHaveBeenCalledTimes(1)
    stop()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('reads immediately when the document becomes visible again', async () => {
    let wake: (() => void) | undefined
    let visible = false
    const read = vi.fn(async () => OK)
    const stop = startPolling({
      interval: 2_000,
      read,
      apply: () => {},
      visible: () => visible,
      onVisible: (listener) => {
        wake = listener
        return () => { wake = undefined }
      },
    })
    visible = true
    wake?.()
    await vi.advanceTimersByTimeAsync(0)
    expect(read).toHaveBeenCalledTimes(1)
    stop()
    expect(wake).toBeUndefined()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('sleeps while hidden when a wake subscription exists', async () => {
    let wake: (() => void) | undefined
    let visible = false
    const read = vi.fn(async () => OK)
    const stop = startPolling({
      interval: 2_000,
      read,
      apply: () => {},
      visible: () => visible,
      onVisible: (listener) => {
        wake = listener
        return () => { wake = undefined }
      },
    })
    // A hidden document with a wake subscription holds no timer at all.
    expect(vi.getTimerCount()).toBe(0)
    await vi.advanceTimersByTimeAsync(10_000)
    expect(read).not.toHaveBeenCalled()
    expect(vi.getTimerCount()).toBe(0)
    visible = true
    wake?.()
    await vi.advanceTimersByTimeAsync(0)
    expect(read).toHaveBeenCalledTimes(1)
    // The cadence is back once the loop is awake.
    await vi.advanceTimersByTimeAsync(2_000)
    expect(read).toHaveBeenCalledTimes(2)
    stop()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('drops an answer that arrives after disposal', async () => {
    let release: ((outcome: SnapshotOutcome) => void) | undefined
    const read = (): Promise<SnapshotOutcome> => new Promise((resolve) => { release = resolve })
    const apply = vi.fn()
    const stop = startPolling({ interval: 2_000, read, apply })
    stop()
    release?.(OK)
    await vi.advanceTimersByTimeAsync(10)
    expect(apply).not.toHaveBeenCalled()
  })

  it('reports a throwing read as an error instead of stopping the loop', async () => {
    const read = vi.fn(async () => { throw new Error('boom') })
    const apply = vi.fn()
    const stop = startPolling({ interval: 2_000, read, apply })
    await vi.advanceTimersByTimeAsync(0)
    expect(apply).toHaveBeenCalledWith({ kind: 'error', message: 'boom' })
    await vi.advanceTimersByTimeAsync(2_000)
    expect(read).toHaveBeenCalledTimes(2)
    stop()
  })

  it('aborts the request in flight when disposed', async () => {
    let signal: AbortSignal | undefined
    const read = (input: AbortSignal): Promise<SnapshotOutcome> => {
      signal = input
      return new Promise(() => {})
    }
    const stop = startPolling({ interval: 2_000, read, apply: () => {} })
    expect(signal?.aborted).toBe(false)
    stop()
    expect(signal?.aborted).toBe(true)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('leaves one timer when a wake supersedes a read in flight', async () => {
    let wake: (() => void) | undefined
    const resolvers: Array<(outcome: SnapshotOutcome) => void> = []
    const read = (signal: AbortSignal): Promise<SnapshotOutcome> => new Promise((resolve) => {
      resolvers.push(resolve)
      signal.addEventListener('abort', () => { resolve({ kind: 'aborted' }) })
    })
    const apply = vi.fn()
    const stop = startPolling({
      interval: 2_000,
      read,
      apply,
      onVisible: (listener) => {
        wake = listener
        return () => { wake = undefined }
      },
    })
    expect(resolvers).toHaveLength(1)
    // Return to the tab while the first read is still unanswered.
    wake?.()
    await vi.advanceTimersByTimeAsync(0)
    expect(resolvers).toHaveLength(2)
    // The superseded read answers late; it must not schedule a second timer.
    await vi.advanceTimersByTimeAsync(0)
    resolvers[1]?.(OK)
    await vi.advanceTimersByTimeAsync(0)
    expect(apply).toHaveBeenCalledTimes(1)
    expect(vi.getTimerCount()).toBe(1)
    await vi.advanceTimersByTimeAsync(2_000)
    expect(resolvers).toHaveLength(3)
    stop()
    expect(vi.getTimerCount()).toBe(0)
  })
})
