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

/**
 * Send one message straight to a member, without storing it on the board.
 *
 * Used where a post's bounded text would cut what the reader must see, such as
 * a plan's full briefs on their way to the auditor. The send is accepted or
 * refused as a whole: a failure is reported, never thrown.
 * @param runtime - services, store, and configuration.
 * @param swarm - the swarm the addressee belongs to.
 * @param name - the addressee's board name, or `lead`.
 * @param text - the message body.
 * @param sender - the agent sending it.
 * @param signal - caller cancellation, forwarded to the send.
 * @returns whether the send was accepted, and the reason when it was not.
 */
export async function sendDirect(
  runtime: SwarmRuntime,
  swarm: Swarm,
  name: string,
  text: string,
  sender: Agent,
  signal: AbortSignal,
): Promise<{ readonly ok: boolean; readonly reason?: string }> {
  const targetId = name === COORDINATOR_NAME
    ? swarm.coordinatorId
    : swarm.members.get(name)?.sessionId
  if (targetId === undefined) return { ok: false, reason: 'no session for that name' }
  if (targetId === sender.id) return { ok: false, reason: 'the sender is the target' }
  try {
    await runtime.ctx.subagents.sendMessage(
      sender,
      asSessionId(targetId),
      [{ type: 'text', text }],
      { signal },
    )
    return { ok: true }
  } catch (error) {
    const code = errorCode(error)
    const reason = boundReason(errorText(error))
    return { ok: false, reason: code === undefined ? reason : `${code}: ${reason}` }
  }
}
