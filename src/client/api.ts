/**
 * The panel's one read: the host's snapshot route.
 * @module dsh-swarm-board/client/api
 */

import type { SnapshotBody, StopBody } from '../snapshot-types.ts'

/** One poll outcome: a body, silence after cancellation, or a reason the panel can word. */
export type SnapshotOutcome =
  | { readonly kind: 'ok'; readonly value: SnapshotBody }
  | { readonly kind: 'aborted' }
  | { readonly kind: 'auth' }
  | { readonly kind: 'error'; readonly message: string }

/** Absolute path of the route, which the host serves at the origin root. */
export const SNAPSHOT_PATH = '/__dsh-swarm-board/snapshot'

/** Absolute path of the stop endpoint. */
export const STOP_PATH = '/__dsh-swarm-board/stop'

/** Bounds the panel asks for; the host validates and defaults them. */
const POSTS = '50'
const TEXT_CHARS = '800'
const BRIEF_CHARS = '320'

/**
 * Read one snapshot from the host route.
 *
 * Same origin, so the browser's signed-in cookie is sent; the route never
 * answers a cross-origin request, and this call adds no CORS surface.
 * @param input - target conversation and cancellation.
 * @returns a parsed body or a classified failure.
 */
export async function fetchSnapshot(input: {
  readonly sessionId: string
  readonly signal: AbortSignal
}): Promise<SnapshotOutcome> {
  const url = new URL(SNAPSHOT_PATH, location.href)
  // The route names one conversation and refuses to guess; this call always
  // supplies the id and never asks for a list.
  url.searchParams.set('sessionId', input.sessionId)
  url.searchParams.set('posts', POSTS)
  url.searchParams.set('text', TEXT_CHARS)
  url.searchParams.set('brief', BRIEF_CHARS)
  let response: Response
  try {
    response = await fetch(url, {
      signal: input.signal,
      credentials: 'same-origin',
      headers: { accept: 'application/json' },
    })
  } catch (error) {
    if ((error as { name?: unknown }).name === 'AbortError') return { kind: 'aborted' }
    return { kind: 'error', message: 'network' }
  }
  // The route's policy is `required`: 401 is a missing credential, 503 a host
  // with no authentication provider, 403 a refused origin.
  if (response.status === 401 || response.status === 403 || response.status === 503) return { kind: 'auth' }
  const envelope = await response.json().catch(() => null) as
    | { ok?: unknown; value?: SnapshotBody; error?: unknown }
    | null
  if (!response.ok || envelope?.ok !== true || envelope.value === undefined) {
    const detail = typeof envelope?.error === 'string' ? envelope.error : `HTTP ${String(response.status)}`
    return { kind: 'error', message: detail }
  }
  return { kind: 'ok', value: envelope.value }
}

/** One stop outcome: a stopped snapshot, silence, a refused credential, or a reason. */
export type StopOutcome =
  | { readonly kind: 'ok'; readonly value: StopBody }
  | { readonly kind: 'auth' }
  | { readonly kind: 'error'; readonly message: string }

/**
 * Stop the swarm of one conversation.
 *
 * Same origin and the browser's signed-in cookie, exactly like the read, plus a
 * JSON body: the host refuses anything without a same-origin signal, so this
 * call is the one shape the route accepts.
 * @param input - target conversation and cancellation.
 * @returns the stopped snapshot or a classified failure.
 */
export async function postStop(input: {
  readonly sessionId: string
  readonly signal: AbortSignal
}): Promise<StopOutcome> {
  let response: Response
  try {
    response = await fetch(new URL(STOP_PATH, location.href), {
      method: 'POST',
      signal: input.signal,
      credentials: 'same-origin',
      headers: { accept: 'application/json', 'content-type': 'application/json' },
      body: JSON.stringify({ sessionId: input.sessionId }),
    })
  } catch {
    return { kind: 'error', message: 'network' }
  }
  if (response.status === 401 || response.status === 403 || response.status === 503) return { kind: 'auth' }
  const envelope = await response.json().catch(() => null) as
    | { ok?: unknown; value?: StopBody; error?: unknown }
    | null
  if (!response.ok || envelope?.ok !== true || envelope.value === undefined) {
    const detail = typeof envelope?.error === 'string' ? envelope.error : `HTTP ${String(response.status)}`
    return { kind: 'error', message: detail }
  }
  return { kind: 'ok', value: envelope.value }
}
