/**
 * The panel's poll loop, framework-free so its disposal is testable.
 *
 * One self-rescheduling timeout, one in-flight request, and one optional
 * visibility subscription. `stop()` clears all three, and an answer that
 * arrives after `stop()` is dropped instead of reaching the component.
 * @module dsh-swarm-board/client/poll
 */

import type { SnapshotOutcome } from './api.ts'

/** The timer pair the loop uses; a test can supply fake timers. */
export interface PollTimer {
  setTimeout(run: () => void, delayMs: number): unknown
  clearTimeout(handle: unknown): void
}

/** One poll loop's inputs. */
export interface PollOptions {
  /**
   * Delay between two completed reads.
   *
   * A function is read before every schedule, so a caller can speed the loop up
   * while work is running without restarting it.
   */
  readonly interval: number | (() => number)
  /** One read; the signal is aborted when the loop stops or the next read starts. */
  readonly read: (signal: AbortSignal) => Promise<SnapshotOutcome>
  /** Receives every read that completes while the loop is running. */
  readonly apply: (outcome: SnapshotOutcome) => void
  /**
   * Whether reads may run now. A hidden document skips them; with a wake
   * subscription the loop sleeps until it is woken, otherwise it keeps ticking.
   */
  readonly visible?: () => boolean
  /** Subscribe to a wake signal (the document becoming visible); returns its unsubscribe. */
  readonly onVisible?: (wake: () => void) => () => void
  /** Timer implementation; defaults to the global one. */
  readonly timers?: PollTimer
}

/** The default timer, read from the global object so a test's fake timers apply. */
const GLOBAL_TIMER: PollTimer = {
  setTimeout: (run, delayMs) => globalThis.setTimeout(run, delayMs),
  clearTimeout: (handle) => {
    globalThis.clearTimeout(handle as ReturnType<typeof globalThis.setTimeout>)
  },
}

/**
 * Start polling until the returned function runs.
 * @param options - read, apply, visibility and timer choices.
 * @returns the disposer: it stops every timer, aborts the request in flight, and unsubscribes.
 */
export function startPolling(options: PollOptions): () => void {
  const timer = options.timers ?? GLOBAL_TIMER
  const visible = options.visible ?? (() => true)
  const delay = (): number => (typeof options.interval === 'function' ? options.interval() : options.interval)
  let stopped = false
  let handle: unknown
  let controller: AbortController | undefined
  // Every started read takes the next generation. A read a wake superseded
  // must not schedule: the newer read owns the next tick, and two timers would
  // otherwise double the cadence on each wake.
  let generation = 0

  const schedule = (delayMs: number): void => {
    if (stopped) return
    handle = timer.setTimeout(() => { void tick() }, delayMs)
  }

  const tick = async (): Promise<void> => {
    if (stopped) return
    if (!visible()) {
      // With a wake subscription the loop can sleep: the subscription restarts
      // it when the document becomes visible again. Without one, keeping the
      // cadence is the only way back.
      if (options.onVisible === undefined) schedule(delay())
      return
    }
    const mine = ++generation
    controller?.abort()
    const current = new AbortController()
    controller = current
    let outcome: SnapshotOutcome
    try {
      outcome = await options.read(current.signal)
    } catch (error) {
      outcome = { kind: 'error', message: error instanceof Error ? error.message : String(error) }
    }
    // A stopped loop must not push an answer into a component that may be gone,
    // and a superseded read leaves the schedule to the read that replaced it.
    if (stopped || mine !== generation) return
    options.apply(outcome)
    schedule(delay())
  }

  void tick()
  const offVisible = options.onVisible?.(() => {
    if (stopped) return
    timer.clearTimeout(handle)
    schedule(0)
  })

  return () => {
    if (stopped) return
    stopped = true
    timer.clearTimeout(handle)
    controller?.abort()
    offVisible?.()
  }
}
