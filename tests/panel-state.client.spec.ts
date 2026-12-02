/**
 * Panel-state tests: a body survives a transient failure, an abort changes
 * nothing, and a refused credential replaces the panel.
 */
import { describe, expect, it } from 'vitest'
import type { SnapshotBody } from '../src/snapshot-types.ts'
import { mergeOutcome, type PanelState } from '../src/client/panel-state.ts'

const BODY: SnapshotBody = {
  v: 1,
  generatedAt: 5,
  viewer: { sessionId: 'coordinator', role: 'coordinator' },
  swarm: null,
  trim: null,
}

const OTHER: SnapshotBody = { ...BODY, generatedAt: 9 }

describe('mergeOutcome', () => {
  it('replaces the state with a fresh body', () => {
    const next = mergeOutcome({ kind: 'loading' }, { kind: 'ok', value: BODY })
    expect(next).toEqual({ kind: 'ok', value: BODY })
  })

  it('keeps the previous state on an abort', () => {
    const previous: PanelState = { kind: 'ok', value: BODY }
    expect(mergeOutcome(previous, { kind: 'aborted' })).toBe(previous)
    const loading: PanelState = { kind: 'loading' }
    expect(mergeOutcome(loading, { kind: 'aborted' })).toBe(loading)
  })

  it('drops the body when the credential is refused', () => {
    expect(mergeOutcome({ kind: 'ok', value: BODY }, { kind: 'auth' })).toEqual({ kind: 'auth' })
  })

  it('keeps the last good body under a failure banner', () => {
    const next = mergeOutcome({ kind: 'ok', value: BODY }, { kind: 'error', message: 'network' })
    expect(next).toEqual({ kind: 'error', message: 'network', last: BODY })
  })

  it('does not invent a body for a first-load failure', () => {
    expect(mergeOutcome({ kind: 'loading' }, { kind: 'error', message: 'HTTP 500' }))
      .toEqual({ kind: 'error', message: 'HTTP 500' })
  })

  it('replaces a stale body on the next success', () => {
    const failed: PanelState = { kind: 'error', message: 'network', last: BODY }
    expect(mergeOutcome(failed, { kind: 'ok', value: OTHER })).toEqual({ kind: 'ok', value: OTHER })
  })

  it('keeps the last good body across repeated failures', () => {
    const first = mergeOutcome({ kind: 'ok', value: BODY }, { kind: 'error', message: 'first' })
    const second = mergeOutcome(first, { kind: 'error', message: 'second' })
    // A second failed poll must not blank a board the panel is still showing.
    expect(second).toEqual({ kind: 'error', message: 'second', last: BODY })
    expect(mergeOutcome(second, { kind: 'error', message: 'third' }))
      .toEqual({ kind: 'error', message: 'third', last: BODY })
  })
})
