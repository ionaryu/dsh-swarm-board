/**
 * Session-selection tests: the main view's reference first, the persisted
 * Workspace selection second, and the cross-conversation view when both are
 * absent.
 */
import { describe, expect, it } from 'vitest'
import type { SessionListState } from '../src/client/context.ts'
import {
  CURRENT_SESSION_KEY,
  domStorage,
  mainViewSessionId,
  readStoredSessionId,
  resolveSessionId,
  type StorageLike,
} from '../src/client/session.ts'

/** A Session list snapshot with the given rows. */
function listOf(rows: ReadonlyArray<{ id: string; mainView?: number }>): SessionListState {
  return {
    byId: Object.fromEntries(rows.map(row => [row.id, {
      id: row.id,
      retainedBy: row.mainView === undefined ? {} : { mainView: row.mainView },
    }])),
  }
}

/** A storage holding one value, or throwing when read. */
function storageWith(value: string | null | Error): StorageLike {
  return {
    getItem(key: string): string | null {
      expect(key).toBe(CURRENT_SESSION_KEY)
      if (value instanceof Error) throw value
      return value
    },
  }
}

describe('mainViewSessionId', () => {
  it('returns the row the main view retained', () => {
    expect(mainViewSessionId(listOf([{ id: 'a' }, { id: 'b', mainView: 1 }, { id: 'c' }]))).toBe('b')
  })

  it('answers undefined when nothing is retained', () => {
    expect(mainViewSessionId(listOf([{ id: 'a' }, { id: 'b' }]))).toBeUndefined()
    expect(mainViewSessionId(listOf([]))).toBeUndefined()
  })

  it('takes the first retained row when two are held', () => {
    expect(mainViewSessionId(listOf([{ id: 'a', mainView: 1 }, { id: 'b', mainView: 1 }]))).toBe('a')
  })
})

describe('readStoredSessionId', () => {
  it('reads the persisted session id', () => {
    expect(readStoredSessionId(storageWith(JSON.stringify({ sessionId: 'saved' })))).toBe('saved')
  })

  it('falls back to the subagent address child id', () => {
    const stored = JSON.stringify({
      subagentAddress: { parentSessionId: 'p', childSessionId: 'c', mode: 'continuable' },
    })
    expect(readStoredSessionId(storageWith(stored))).toBe('c')
  })

  it('prefers the direct session id over an address', () => {
    const stored = JSON.stringify({ sessionId: 'direct', subagentAddress: { childSessionId: 'c' } })
    expect(readStoredSessionId(storageWith(stored))).toBe('direct')
  })

  it('treats a missing, empty, unreadable or blocked record as absent', () => {
    expect(readStoredSessionId(undefined)).toBeUndefined()
    expect(readStoredSessionId(storageWith(null))).toBeUndefined()
    expect(readStoredSessionId(storageWith(''))).toBeUndefined()
    expect(readStoredSessionId(storageWith('{'))).toBeUndefined()
    expect(readStoredSessionId(storageWith('"text"'))).toBeUndefined()
    expect(readStoredSessionId(storageWith(JSON.stringify({ sessionId: '' })))).toBeUndefined()
    expect(readStoredSessionId(storageWith(JSON.stringify({ sessionId: 7 })))).toBeUndefined()
    expect(readStoredSessionId(storageWith(new Error('denied')))).toBeUndefined()
  })
})

describe('resolveSessionId', () => {
  it('prefers the main view over the stored selection', () => {
    expect(resolveSessionId(listOf([{ id: 'live', mainView: 1 }]), storageWith(JSON.stringify({ sessionId: 'stale' })))).toBe('live')
  })

  it('falls back to the stored selection when the main view holds nothing', () => {
    expect(resolveSessionId(listOf([]), storageWith(JSON.stringify({ sessionId: 'saved' })))).toBe('saved')
  })

  it('answers undefined so the panel asks for the cross-conversation view', () => {
    expect(resolveSessionId(listOf([]), undefined)).toBeUndefined()
  })
})

describe('domStorage', () => {
  it('answers undefined without a browser storage', () => {
    expect(domStorage()).toBeUndefined()
  })
})
