/**
 * Lookups shared by the command and the tools: which swarm a session belongs
 * to, what state its members are in, and how to reach the subagent service.
 * @module dsh-swarm/runtime
 */

import type { Context } from '@deepseek-ai/cordis'
import type { Agent } from '@deepseek-ai/dsh-agent'
import type { ToolRunContext } from '@deepseek-ai/dsh-tools'
import type { ResolvedConfig } from './config.ts'
import { COORDINATOR_NAME } from './mentions.ts'
import type { MemberActivity } from './prompt.ts'
import type { SwarmStore } from './store.ts'
import type { Swarm, SwarmMember } from './types.ts'

/** Everything one tool or command call reads besides its own arguments. */
export interface SwarmRuntime {
  readonly ctx: Context
  readonly store: SwarmStore
  readonly config: ResolvedConfig
}

/** A session id in the branding the subagent service expects. */
export type SessionIdLike = Parameters<Context['subagents']['sendMessage']>[1]

/**
 * Brand a stored session id for a subagent-service call.
 * @param id - the session id as the store holds it.
 * @returns the same id for the service.
 */
export function asSessionId(id: string): SessionIdLike {
  return id as SessionIdLike
}

/**
 * Recover the calling agent from a tool execution.
 * @param exec - the tool execution context.
 * @returns the calling agent.
 * @throws when the call has no owning agent, which leaves swarm state unaddressable.
 */
export function requireAgent(exec: ToolRunContext): Agent {
  if (exec.agent === undefined) {
    throw new Error('swarm tools need a calling agent session')
  }
  return exec.agent
}

/**
 * Find the swarm this agent coordinates.
 * @param runtime - services, store, and configuration.
 * @param agent - the calling agent.
 * @returns the live swarm.
 * @throws when this conversation has no open swarm.
 */
export function requireCoordinator(runtime: SwarmRuntime, agent: Agent): Swarm {
  const swarm = runtime.store.forCoordinator(agent.id)
  if (swarm === undefined || swarm.closed) {
    throw new Error('this conversation has no active swarm; start one with `/swarm <task>`')
  }
  return swarm
}

/**
 * Resolve the swarm and board name of the calling agent.
 * @param runtime - services, store, and configuration.
 * @param agent - the calling agent, coordinator or member.
 * @returns the swarm and the caller's board name.
 * @throws when the caller belongs to no open swarm.
 */
export function requireMemberSwarm(
  runtime: SwarmRuntime,
  agent: Agent,
): { readonly swarm: Swarm; readonly name: string } {
  const swarm = runtime.store.for(agent.id)
  if (swarm !== undefined && !swarm.closed) {
    if (swarm.coordinatorId === agent.id) return { swarm, name: COORDINATOR_NAME }
    const member = [...swarm.members.values()].find(entry => entry.sessionId === agent.id)
    if (member !== undefined) return { swarm, name: member.name }
  }
  const adopted = adoptMember(runtime, agent)
  if (adopted !== undefined) return adopted
  throw new Error('this session is not a member of an active swarm')
}

/**
 * Re-register a member that kept working after this process lost its in-memory
 * swarm index, using the subagent catalog's names.
 * @param runtime - services, store, and configuration.
 * @param agent - the calling agent.
 * @returns the adopted swarm and name, or undefined when the agent is no member.
 */
function adoptMember(
  runtime: SwarmRuntime,
  agent: Agent,
): { readonly swarm: Swarm; readonly name: string } | undefined {
  try {
    const names = runtime.ctx.subagents.namesOf(agent)
    if (names.parent === undefined) return undefined
    const root = runtime.ctx.subagents.rootOf(agent)
    const swarm = runtime.store.forCoordinator(root.id)
    if (swarm === undefined || swarm.closed) return undefined
    const name = names.self.split('/').pop() ?? names.self
    const known = swarm.members.get(name)
    if (known !== undefined) {
      return known.sessionId === agent.id ? { swarm, name } : undefined
    }
    const member: SwarmMember = {
      name,
      role: 'worker',
      sessionId: agent.id,
      brief: '(recovered after reload)',
      createdAt: runtime.store.now(),
      state: 'running',
    }
    runtime.store.addMember(swarm, member)
    return { swarm, name }
  } catch (error) {
    logWarn(runtime, 'could not recover membership from the subagent catalog', error)
    return undefined
  }
}

/**
 * The members that can still be addressed: everyone not killed.
 * @param swarm - the swarm to inspect.
 * @returns live members in join order.
 */
export function liveMembers(swarm: Swarm): SwarmMember[] {
  return [...swarm.members.values()].filter(member => member.state !== 'killed')
}

/**
 * Read current member activity from the subagent runtime.
 * @param runtime - services, store, and configuration.
 * @param swarm - the swarm to inspect.
 * @returns activity by member session id; unknown when the catalog is unreadable.
 */
export async function memberActivity(
  runtime: SwarmRuntime,
  swarm: Swarm,
): Promise<ReadonlyMap<string, MemberActivity>> {
  const activity = new Map<string, MemberActivity>()
  for (const member of swarm.members.values()) activity.set(member.sessionId, 'unknown')
  try {
    const rows = await runtime.ctx.subagents.listDescendants(asSessionId(swarm.coordinatorId))
    for (const row of rows) {
      if (row.kind !== 'child') continue
      activity.set(row.id, row.activity)
    }
  } catch (error) {
    logWarn(runtime, 'could not read subagent activity', error)
  }
  return activity
}

/**
 * Report a contained failure without failing the caller.
 * @param runtime - services, store, and configuration.
 * @param message - what failed.
 * @param error - the failure.
 */
export function logWarn(runtime: SwarmRuntime, message: string, error: unknown): void {
  runtime.ctx.logger.warn(`dsh-swarm: %s: %s`, message, errorText(error))
}

/**
 * Read a human-readable message from an unknown failure.
 * @param error - the caught value.
 * @returns its message, or the value as text.
 */
export function errorText(error: unknown): string {
  if (error instanceof Error) return error.message
  return String(error)
}
