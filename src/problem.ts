/**
 * The plugin's degraded surface: what it registers when its configuration is
 * invalid.
 *
 * `resolveConfig` refuses a value outside its documented range, and letting
 * that throw out of `apply()` used to leave the composition with no tools, no
 * command and no panel route — the host stayed healthy, the conversation was
 * unaffected, and nothing said why `/swarm` had stopped existing. The panel
 * fetch answered 404 ("Cannot read the swarm") without a reason.
 *
 * Registering a reporting surface instead keeps the failure where the user
 * looks: the command that would have started a swarm answers with the exact
 * validation message, and the panel route answers 500 with the same words, so
 * the sidebar shows the reason rather than a bare status code. Nothing else is
 * registered — a half-built runtime would be worse than none.
 * @module dsh-swarm-board/problem
 */

import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-commands'
import { registerProblemRoute } from './web.ts'

/**
 * Register the reporting surface for an unusable configuration.
 * @param ctx - plugin context; each registration is an effect of this fiber.
 * @param error - the validation failure `resolveConfig` raised.
 */
export function registerConfigProblem(ctx: Context, error: unknown): void {
  const message = 'dsh-swarm-board configuration is invalid: '
    + `${errorText(error)}. The plugin did not start, so /swarm and the panel are unavailable until the row's config is fixed.`
  logError(ctx, message)

  // The command is the place a user looks when `/swarm` does nothing.
  ctx.inject(['commands'], (commandCtx) => {
    commandCtx.commands.register({
      name: 'swarm',
      description: 'Report the configuration error that stopped the swarm plugin',
      input: { hint: '' },
      async handler() {
        return { kind: 'error', text: message }
      },
    })
  })

  // The panel reads `error` from the body and shows it, so the sidebar stops
  // being a 404 with no explanation.
  ctx.inject(['webServer'], (webCtx) => {
    webCtx.effect(
      () => registerProblemRoute(webCtx, message),
      'swarm-board: configuration problem route',
    )
  })
}

/**
 * Log the failure at error level, falling back to a warning.
 * @param ctx - plugin context.
 * @param message - the text to log.
 */
function logError(ctx: Context, message: string): void {
  const logger = ctx.logger as { error?: (...args: unknown[]) => void; warn?: (...args: unknown[]) => void }
  try {
    if (typeof logger?.error === 'function') logger.error(message)
    else logger?.warn?.(message)
  } catch {
    // A logger that refuses the call cannot hide the message: the command and
    // the panel both carry it.
  }
}

/**
 * Read a human-readable message from an unknown failure.
 * @param error - the caught value.
 * @returns its message.
 */
function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}
