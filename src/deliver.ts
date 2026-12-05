/**
 * Reaching the members one board post addresses.
 *
 * A post is stored before it is delivered and keeps its own delivery record, so
 * the board can always say what arrived. Each recipient is one send: a failure
 * is recorded with its reason and never fails the caller, because the post is
 * already on the board for `swarm_read`.
 * @module dsh-swarm-board/deliver
 */

import type { Agent } from '@deepseek-ai/dsh-agent'
import { COORDINATOR_NAME } from './mentions.ts'
import { boundReason, formatPost } from './prompt.ts'
import { asSessionId, errorCode, errorText, type SwarmRuntime } from './runtime.ts'
import type { BoardPost, DeliveryOutcome, Swarm } from './types.ts'

/**
 * Deliver one post to the members it addresses.
 * @param runtime - services, store, and configuration.
 * @param swarm - the swarm the post belongs to.
 * @param post - the stored post.
 * @param sender - the agent that wrote it.
 * @param signal - caller cancellation, forwarded to each send.
 * @returns one outcome per recipient, in resolution order.
 */
export async function deliverPost(
  runtime: SwarmRuntime,
  swarm: Swarm,
  post: BoardPost,
  sender: Agent,
  signal: AbortSignal,
): Promise<DeliveryOutcome[]> {
  const outcomes: DeliveryOutcome[] = []
  for (const name of post.to) {
    if (name === post.from) continue
    const targetId = name === COORDINATOR_NAME
      ? swarm.coordinatorId
      : swarm.members.get(name)?.sessionId
    if (targetId === undefined) {
      outcomes.push({ name, outcome: 'failed', reason: 'no session for that name' })
      continue
    }
    try {
      await runtime.ctx.subagents.sendMessage(
        sender,
        asSessionId(targetId),
        [{ type: 'text', text: formatPost(post, runtime.config.maxPostChars) }],
        { signal },
      )
      outcomes.push({ name, sessionId: targetId, outcome: 'delivered' })
    } catch (error) {
      const code = errorCode(error)
      outcomes.push({
        name,
        sessionId: targetId,
        outcome: 'failed',
        ...(code === undefined ? {} : { code }),
        reason: boundReason(errorText(error)),
      })
    }
  }
  return outcomes
}
