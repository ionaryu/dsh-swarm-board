/**
 * The action gate: while a plan gate is on, the coordinator cannot change the
 * workspace with its own tools.
 *
 * The policy rides `tools/pre-execute`, the shared waterfall that runs before a
 * call is dispatched, so it applies to the coordinator's harness tools and to
 * any nested program calls it makes. It reads a read-only allowlist instead of a
 * denylist: a tool this plugin has never heard of is treated as a mutation, so a
 * new or MCP tool cannot slip through unaudited.
 * @module dsh-swarm-board/action-gate
 */

import type { Context } from '@deepseek-ai/cordis'
import type { PreToolDecision, ToolExecution } from '@deepseek-ai/dsh-tools'
import type {} from '@deepseek-ai/dsh-tools'
import { logWarn, type SwarmRuntime } from './runtime.ts'

/**
 * Tools that only read: the coordinator may use them while a plan is pending.
 *
 * The list is an allowlist because the tool set is open (MCP servers add tools
 * at runtime) and an unknown tool cannot be proven harmless.
 */
const READ_ONLY_TOOLS: ReadonlySet<string> = new Set([
  'ask_user_question',
  'cache_search',
  'cordis_inspect',
  'domain_search',
  'free_search_test',
  'get_goal',
  'glob',
  'grep',
  'job_list',
  'job_output',
  'list_agents',
  'multi_search',
  'platform_search',
  'present',
  'read',
  'research',
  'skill',
  'swarm_read',
  'swarm_status',
  'todo_write',
  'video_search',
  'wait_agent',
  'weather',
  'web_fetch',
  'web_search',
])

/** Tool prefixes that never change the workspace. */
const READ_ONLY_PREFIXES: readonly string[] = ['read_mcp_resource', 'list_mcp_resource']

/**
 * Program-entry tools that carry a program to the code runtime.
 *
 * A PTC agent reaches every tool through one of these entries, including the
 * coordination surface (`swarm_plan`, `swarm_status`, `swarm_read`). Refusing
 * the entry itself would lock the coordinator out of the plan gate, so the
 * entry passes and the program's own tool calls are judged one by one: each
 * arrives through this same pipeline as a nested call with its own name.
 * Direct filesystem access by the program is not a tool call; the session
 * sandbox, not this gate, bounds it.
 */
const PROGRAM_ENTRY_TOOLS: ReadonlySet<string> = new Set(['run_code', 'cua_run_code'])

/**
 * Whether one call may change the workspace.
 * @param name - the called tool's name.
 * @param extra - deployment-added read-only names.
 * @returns true when the gate should judge the call as a mutation.
 */
export function isMutating(name: string, extra: readonly string[] = []): boolean {
  if (READ_ONLY_TOOLS.has(name) || extra.includes(name)) return false
  if (READ_ONLY_PREFIXES.some(prefix => name.startsWith(prefix))) return false
  // `swarm_*` is this plugin's own coordination surface, including the gate.
  if (name.startsWith('swarm_')) return false
  return true
}

/** What one tool call's gate decision was, for tests and logs. */
export type ActionDecision = PreToolDecision | undefined

/**
 * Decide one tool call against the coordinator's plan state.
 * @param runtime - services, store, and configuration.
 * @param exec - the pending call.
 * @returns the decision, or undefined to let the call run.
 */
export function actionDecision(runtime: SwarmRuntime, exec: ToolExecution): ActionDecision {
  const config = runtime.config
  if (config.gate !== 'plan' || config.gateActions === 'off') return undefined
  // The program entry is the only direct tool a PTC agent has, so it must be
  // allowed through for the coordinator to submit (or inspect) a plan at all.
  if (PROGRAM_ENTRY_TOOLS.has(exec.name)) return undefined
  const agent = exec.agent
  const mutating = isMutating(exec.name, config.extraReadOnlyTools)
  if (!mutating) return undefined

  // A call with no owner cannot be attributed to the coordinator, so it is
  // judged by its effect: an unattributable mutation is refused while the gate
  // is on, which is the fail-closed side of the trade.
  if (agent === undefined) {
    return refuse(runtime, undefined, exec.name)
  }
  const swarm = runtime.store.forCoordinator(agent.id)
  if (swarm === undefined || swarm.closed) return undefined
  if (config.gateActions === 'until-approved' && swarm.plan?.state === 'approved') return undefined
  return refuse(runtime, swarm.plan, exec.name)
}

/**
 * Build the refusal, or the approval prompt when the deployment asks for one.
 * @param runtime - services, store, and configuration.
 * @param plan - the live plan, when the swarm has one.
 * @param tool - the refused tool's name.
 * @returns the decision this call settles with.
 */
function refuse(
  runtime: SwarmRuntime,
  plan: { readonly planId: number; readonly state: string } | undefined,
  tool: string,
): PreToolDecision {
  const where = plan === undefined
    ? 'no plan is submitted'
    : `plan #${plan.planId} is ${plan.state}`
  const reason = `the coordinator cannot change the workspace while ${where}. `
    + `"${tool}" is refused. Submit the work with swarm_plan and let approved members run it, `
    + 'or ask the user with ask_user_question.'
  if (!runtime.config.gateActionsAsk) return { kind: 'deny', reason }
  return {
    kind: 'ask',
    reason,
    displayReason: {
      en: `Allow "${tool}" for the coordinator without an approved plan?`,
      ko: `승인된 계획 없이 코디네이터의 "${tool}" 호출을 허용할까요?`,
    },
  }
}

/**
 * Register the action gate on the tool-execution waterfall.
 *
 * The listener prepends so it runs before any other policy: a later listener
 * that answers without delegating would otherwise let a refused call through.
 * @param ctx - plugin context owning the registration.
 * @param runtime - services, store, and configuration.
 */
export function registerActionGate(ctx: Context, runtime: SwarmRuntime): void {
  ctx.on('tools/pre-execute', async (exec, next) => {
    try {
      const decision = actionDecision(runtime, exec)
      return decision ?? next()
    } catch (error) {
      // A broken gate must not wedge every tool call in the process.
      logWarn(runtime, 'the action gate failed to judge a call', error)
      return next()
    }
  }, { prepend: true })
}
