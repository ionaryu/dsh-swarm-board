/**
 * dsh-swarm-board — a `/swarm` command and a live swarm panel for DeepSeek Harness.
 *
 * `/swarm <task>` turns the conversation into a swarm coordinator: it splits
 * the task across named members, each running in its own subagent session, and
 * they coordinate on one shared board with `@name` mentions. `/swarm survey
 * <task>` rings the same change with one concept per member and a vote the
 * coordinator cannot overrule. The coordinator and every member get the same
 * nine tools, scoped by the session they run in.
 *
 * The panel's browser half reads one route this fiber registers; the route is
 * read-only and exists only where a web server is composed.
 *
 * The plugin holds no runtime import of a harness package; it uses the Cordis
 * context it is given and builds its messages as plain data, so a profile can
 * resolve `@deepseek-ai/*` however it likes.
 * @module dsh-swarm-board
 */

import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-commands'
import type {} from '@deepseek-ai/dsh-subagent'
import type {} from '@deepseek-ai/dsh-tools'
import { registerActionGate } from './action-gate.ts'
import { createSwarmCommand } from './command.ts'
import { resolveConfig } from './config.ts'
import { registerConfigProblem } from './problem.ts'
import { SwarmFiles } from './persist.ts'
import { logWarn, type SwarmRuntime } from './runtime.ts'
import { SwarmStore } from './store.ts'
import { createSwarmTools } from './tools.ts'
import { registerSwarmRoute } from './web.ts'

export const name = 'swarm-board'

/** The composition must provide a tool registry and the subagent service. */
export const inject = ['tools', 'subagents']

/**
 * One store per process.
 *
 * A host-side reload re-runs `apply()` but keeps loaded modules, so keeping the
 * record here is what lets the panel and `/swarm status` keep showing a live
 * swarm across one. The store holds no context, session object or timer, so it
 * cannot retain a disposed fiber; a full process restart still starts empty and
 * is covered by catalog recovery.
 */
let sharedStore: SwarmStore | undefined

/**
 * Register the swarm tools, the `/swarm` command, and the panel's read route.
 * @param ctx - plugin context; every registration is an effect of this fiber.
 * @param config - the row's configuration, validated here.
 * @returns when the plugin is ready.
 */
export function apply(ctx: Context, config?: unknown): void {
  let resolved: ReturnType<typeof resolveConfig>
  try {
    resolved = resolveConfig(config)
  } catch (error) {
    // A throw here would leave the composition with nothing registered and no
    // explanation anywhere the user looks; the degraded surface reports the
    // exact validation message from `/swarm` and from the panel instead.
    registerConfigProblem(ctx, error)
    return
  }
  // The first row's board limit owns the process-wide retention; changing it
  // takes a host restart, which the README states.
  sharedStore ??= new SwarmStore({ boardLimit: resolved.boardLimit, now: () => Date.now() })
  const store = sharedStore
  // Board files are per deployment, not per process: one collection for the
  // resolved directory, rebuilt on every apply so a changed stateDir is honoured.
  const files = resolved.persist
    ? new SwarmFiles({
      dir: resolved.stateDir,
      days: resolved.persistDays,
      now: () => Date.now(),
      warn: (message, error) => { logWarn({ ctx, store, config: resolved }, message, error) },
    })
    : undefined
  const runtime: SwarmRuntime = { ctx, store, config: resolved, ...(files === undefined ? {} : { files }) }
  // Retention runs once per load; a read-only directory reports one warning.
  if (files !== undefined) void files.prune()

  for (const tool of createSwarmTools(runtime)) ctx.tools.register(tool)

  // The action gate rides the shared tool-execution waterfall, so it only
  // exists where a plan gate does: turning it on must not silently change how
  // every other conversation's tool calls behave.
  if (resolved.gate === 'plan') registerActionGate(ctx, runtime)

  // Command surfaces exist in interactive Hosts only; a headless composition
  // still gets the tools, and the command appears when a registry is composed.
  ctx.inject(['commands'], (commandCtx) => {
    commandCtx.commands.register(createSwarmCommand(runtime))
  })

  // The panel's data path is optional in the same way: a composition without a
  // web server keeps every tool and the command, and simply has no panel.
  ctx.inject(['webServer'], (webCtx) => {
    const routeRuntime: SwarmRuntime = { ctx: webCtx, store, config: resolved, ...(files === undefined ? {} : { files }) }
    webCtx.effect(() => registerSwarmRoute(routeRuntime), 'swarm-board: snapshot route')
  })
}

export type { ResolvedConfig } from './config.ts'
