/**
 * The message this plugin submits to the model.
 *
 * `createUserMessage` lives in the harness, but this plugin keeps no runtime
 * import of harness packages: a profile can resolve `@deepseek-ai/*` to a
 * different copy than the one the session loop uses. The function it replaces
 * only stamps a fresh uuid and deep-freezes, so the message is built here as
 * plain data and declared into the merge-extensible source map at compile time.
 * @module dsh-swarm-board/message
 */

import { randomUUID } from 'node:crypto'
import type { ContextFormed, MessageId, UserMessage } from '@deepseek-ai/dsh-llm'
import type {} from '@deepseek-ai/dsh-llm/types'

declare module '@deepseek-ai/dsh-llm/types' {
  interface MessageSourceMap {
    /** Swarm instructions and board notices, attributed to this plugin. */
    swarm: { kind: 'swarm' } & ContextFormed
  }
}

/** The maximum characters a `notice` summary may carry. */
export const SUMMARY_MAX_CHARS = 120

/**
 * Bound a one-line account to {@link SUMMARY_MAX_CHARS}.
 * @param summary - the account, of any length.
 * @returns the account, ellipsized when it exceeds the bound.
 */
export function boundSummary(summary: string): string {
  return summary.length <= SUMMARY_MAX_CHARS ? summary : `${summary.slice(0, SUMMARY_MAX_CHARS - 1)}…`
}

/** How the submitted message is presented in a transcript. */
export type SwarmMessageForm =
  | { readonly form: 'instructions' }
  | { readonly form: 'notice'; readonly summary: string }

/**
 * Build one identified, frozen user-role message attributed to this plugin.
 * @param text - the exact model-facing text.
 * @param form - the presentation form the transcript uses for this message.
 * @returns the message to hand to `agent.steer()`.
 */
export function swarmMessage(text: string, form: SwarmMessageForm): UserMessage {
  const source = form.form === 'notice'
    ? { kind: 'swarm' as const, form: 'notice' as const, summary: boundSummary(form.summary) }
    : { kind: 'swarm' as const, form: 'instructions' as const }
  return deepFreeze({
    id: randomUUID() as MessageId,
    role: 'user',
    content: [{ type: 'text' as const, text }],
    source,
  } satisfies UserMessage)
}

/**
 * Freeze a value and every nested object or array it owns.
 * @param value - the value to freeze in place.
 * @returns the same value, now immutable.
 */
function deepFreeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null && !Object.isFrozen(value)) {
    Object.freeze(value)
    for (const child of Object.values(value)) deepFreeze(child)
  }
  return value
}
