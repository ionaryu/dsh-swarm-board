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
  scope: 'conversation',
  viewer: { sessionId: 'coordinator', role: 'coordinator' },
  swarm: null,
  others: [],
}

const OTHER: SnapshotBody = { ...BODY, generatedAt: 9, scope: 'all' }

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
})
