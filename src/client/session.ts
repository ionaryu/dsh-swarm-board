/**
 * Which conversation the panel is showing.
 *
 * A root-scoped panel is handed no `sessionId`. The live answer is the row the
 * Workspace navigation retained as the main view; when nothing is retained yet
 * (a cold page load), the selection the Workspace persisted is the next best
 * answer; without either, the panel shows the cross-conversation view.
 * @module dsh-swarm-board/client/session
 */

import type { SessionListState } from './context.ts'

/** Key the Workspace navigation persists its selection under. */
export const CURRENT_SESSION_KEY = 'dsh.sessions.current'

/** The read surface of `localStorage`, so a test can pass its own. */
export interface StorageLike {
  getItem(key: string): string | null
}

/**
 * The Session the main view holds.
 * @param state - the Session list snapshot.
 * @returns its id, or `undefined` when the main view holds none.
 */
export function mainViewSessionId(state: SessionListState): string | undefined {
  for (const row of Object.values(state.byId)) {
    if ((row.retainedBy.mainView ?? 0) > 0) return row.id
  }
  return undefined
}

/**
 * Read the selection the Workspace persisted.
 *
 * The record is `{ sessionId?, subagentAddress? }`; a view of a subagent Session
 * stores the address instead of the id, and its child id is the one the swarm
 * store indexes by member. Best-effort: a blocked or unreadable store answers
 * `undefined`.
 * @param storage - the storage to read, usually `localStorage`.
 * @returns the Session id, or `undefined` when the record names none.
 */
export function readStoredSessionId(storage: StorageLike | undefined): string | undefined {
  if (storage === undefined) return undefined
  let raw: string | null
  try {
    raw = storage.getItem(CURRENT_SESSION_KEY)
  } catch {
    // Storage access can throw when the browser denies it; the panel has fallbacks.
    return undefined
  }
  if (raw === null || raw === '') return undefined
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    // A record this build cannot read is treated as absent.
    return undefined
  }
  if (typeof parsed !== 'object' || parsed === null) return undefined
  const record = parsed as { sessionId?: unknown; subagentAddress?: { childSessionId?: unknown } }
  if (typeof record.sessionId === 'string' && record.sessionId !== '') return record.sessionId
  const child = record.subagentAddress?.childSessionId
  return typeof child === 'string' && child !== '' ? child : undefined
}

/**
 * The conversation the panel should ask about.
 * @param state - the Session list snapshot.
 * @param storage - the storage holding the persisted selection.
 * @returns the Session id, or `undefined` for the cross-conversation view.
 */
export function resolveSessionId(state: SessionListState, storage: StorageLike | undefined): string | undefined {
  return mainViewSessionId(state) ?? readStoredSessionId(storage)
}

/**
 * The browser's `localStorage`, when there is one.
 * @returns the storage, or `undefined` outside a browser.
 */
export function domStorage(): StorageLike | undefined {
  try {
    return typeof localStorage === 'undefined' ? undefined : localStorage
  } catch {
    // Reading the global itself can throw under a denied-storage policy.
    return undefined
  }
}
