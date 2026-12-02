/**
 * What the panel renders, folded from poll outcomes.
 * @module dsh-swarm-board/client/panel-state
 */

import type { SnapshotBody } from '../snapshot-types.ts'
import type { SnapshotOutcome } from './api.ts'

/** Loading, a body, a refused credential, or a failure over an optional last good body. */
export type PanelState =
  | { readonly kind: 'loading' }
  | { readonly kind: 'ok'; readonly value: SnapshotBody }
  | { readonly kind: 'auth' }
  | { readonly kind: 'error'; readonly message: string; readonly last?: SnapshotBody }

/**
 * Fold one poll outcome into the previous state.
 *
 * A transport failure keeps the last body visible so the panel shows a banner
 * over a stale-but-real board instead of blanking out.
 * @param previous - state before this poll.
 * @param outcome - classified fetch result.
 * @returns the state to render.
 */
export function mergeOutcome(previous: PanelState, outcome: SnapshotOutcome): PanelState {
  switch (outcome.kind) {
    case 'ok':
      return { kind: 'ok', value: outcome.value }
    case 'aborted':
      return previous
    case 'auth':
      return { kind: 'auth' }
    case 'error':
      {
        // Whatever body the panel already shows survives every failure, not only
        // the first one: a second failed poll must not turn an outage into an
        // empty error screen.
        const last = previous.kind === 'ok'
          ? previous.value
          : previous.kind === 'error' ? previous.last : undefined
        return {
          kind: 'error',
          message: outcome.message,
          ...(last === undefined ? {} : { last }),
        }
      }
  }
}
