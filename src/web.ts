/**
 * The panel's read route.
 *
 * One prefix registration on the host web server, answered by a Fetch
 * resource: same origin as the page, so the browser's session cookie rides
 * along and no CORS surface exists. The route only reads.
 *
 * The route reads one conversation per request and requires its id: there is
 * no parameterless listing. This process is assumed to serve one user's
 * sessions (the host's own single-owner premise), so a credentialed read of a
 * named conversation is exactly the authority the page already needs; the
 * route never enumerates what else the process holds.
 * @module dsh-swarm-board/web
 */

import type { SwarmRuntime } from './runtime.ts'
import { createSessionFacts } from './sessions.ts'
import { createActivityReader, createRecoverer, parseSnapshotQuery, readSnapshot } from './snapshot.ts'

/** Absolute prefix of the panel's endpoints. */
export const SWARM_ROUTE = '/__dsh-swarm-board'

/** The one endpoint under the prefix. */
const SNAPSHOT_PATH = `${SWARM_ROUTE}/snapshot`

/**
 * The slice of the host `webServer` service this plugin uses.
 *
 * Declared locally so the host bundle needs no harness import at all, not even
 * a type-only one that would have to resolve at build time.
 */
interface WebRoute {
  readonly kind: 'prefix'
  readonly path: string
  /** Credential policy; `required` is the host default and the only value this route allows. */
  readonly auth: 'required'
  /** Answers GET and HEAD through the server's resource path. */
  resource(request: Request, peer?: unknown): Promise<Response>
}

/** The service shape `ctx.get('webServer')` resolves to. */
interface WebServerService {
  register(route: WebRoute): () => void
}

/**
 * Register the snapshot route on the host web server.
 * @param runtime - services, store and configuration owned by `apply`.
 * @returns the route disposer, or a no-op when no web server is composed.
 */
export function registerSwarmRoute(runtime: SwarmRuntime): () => void {
  const webServer = runtime.ctx.get('webServer') as WebServerService | undefined
  if (webServer === undefined || typeof webServer.register !== 'function') {
    runtime.ctx.logger.warn('dsh-swarm-board: no web server is composed, so the swarm panel has no data route')
    return () => {}
  }
  // Every cache lives exactly as long as this route registration.
  const readActivity = createActivityReader(runtime)
  const recover = createRecoverer(runtime)
  const facts = createSessionFacts(runtime)
  return webServer.register({
    kind: 'prefix',
    path: SWARM_ROUTE,
    auth: 'required',
    async resource(request: Request): Promise<Response> {
      const url = new URL(request.url)
      if (url.pathname !== SNAPSHOT_PATH) {
        return json(404, { ok: false, error: 'unknown route' })
      }
      const query = parseSnapshotQuery(url)
      if ('error' in query) return json(400, { ok: false, error: query.error })
      try {
        const value = await readSnapshot(runtime, query, { readActivity, recover, facts })
        return json(200, { ok: true, value })
      } catch (error) {
        runtime.ctx.logger.warn('dsh-swarm-board: building the panel snapshot failed: %s', errorText(error))
        return json(500, { ok: false, error: 'snapshot failed' })
      }
    },
  })
}

/** Answer one request with a JSON body and no cache. */
function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
    },
  })
}

/** Read a human-readable message from an unknown failure. */
function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}
