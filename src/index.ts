/**
 * dsh-swarm-board — a `/swarm` command for DeepSeek Harness.
 *
 * `/swarm <task>` turns the conversation into a swarm coordinator: it splits
 * the task across named members, each running in its own subagent session, and
 * they coordinate on one shared board with `@name` mentions. The coordinator
 * and every member get the same five tools, scoped by the session they run in.
 *
 * The plugin holds no runtime import of a harness package; it uses the Cordis
 * context it is given and builds its messages as plain data, so a profile can
 * resolve `@deepseek-ai/*` however it likes.
 * @module dsh-swarm-board
 */

import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-commands'
import type {} from '@deepseek-ai/dsh-subagent'
import { createSwarmCommand } from './command.ts'
import { resolveConfig } from './config.ts'
import type { SwarmRuntime } from './runtime.ts'
import { SwarmStore } from './store.ts'
import { createSwarmTools } from './tools.ts'

export const name = 'swarm'

/** The composition must provide a tool registry and the subagent service. */
export const inject = ['tools', 'subagents']

/**
 * Register the swarm tools and the `/swarm` command.
 * @param ctx - plugin context; every registration is an effect of this fiber.
 * @param config - the row's configuration, validated here.
 * @returns when the plugin is ready.
 */
export function apply(ctx: Context, config?: unknown): void {
  const resolved = resolveConfig(config)
  const store = new SwarmStore({ boardLimit: resolved.boardLimit, now: () => Date.now() })
  const runtime: SwarmRuntime = { ctx, store, config: resolved }

  for (const tool of createSwarmTools(runtime)) ctx.tools.register(tool)

  // Command surfaces exist in interactive Hosts only; a headless composition
  // still gets the tools, and the command appears when a registry is composed.
  ctx.inject(['commands'], (commandCtx) => {
    commandCtx.commands.register(createSwarmCommand(runtime))
  })
}

export type { ResolvedConfig } from './config.ts'
