/**
 * The panel's two routes.
 *
 * The snapshot is a prefix registration answered by a Fetch resource: same
 * origin as the page, so the browser's session cookie rides along and no CORS
 * surface exists. The stop is an exact-path handler registration, because a
 * resource answers GET and HEAD only and this endpoint mutates.
 *
 * Both routes read one conversation per request and require its id: there is no
 * parameterless listing. This process is assumed to serve one user's sessions
 * (the host's own single-owner premise), so a credentialed read of a named
 * conversation is exactly the authority the page already needs; neither route
 * enumerates what else the process holds.
 *
 * The stop route is a mutation, so it carries its own CSRF defence even though
 * the host admitted the credential: it requires `Sec-Fetch-Site: same-origin`,
 * or a matching `Origin` host for clients that send no Fetch metadata, before it
 * reads a body. It then requires a JSON content type and a bounded body, so a
 * cross-site form post (which cannot set that header or that content type) has
 * no path in.
 * @module dsh-swarm-board/web
 */

import type { IncomingMessage, ServerResponse } from 'node:http'
import type { Context } from '@deepseek-ai/cordis'
import type { SwarmRuntime } from './runtime.ts'
import { createSessionFacts } from './sessions.ts'
import {
  createActivityReader,
  createRecoverer,
  parseSnapshotQuery,
  readSnapshot,
  sessionIdProblem,
  type SnapshotDeps,
  type SnapshotQuery,
} from './snapshot.ts'
import type { StopBody } from './snapshot-types.ts'
import { stopSwarm } from './stop.ts'

/** Absolute prefix of the panel's endpoints. */
export const SWARM_ROUTE = '/__dsh-swarm-board'

/** The read endpoint under the prefix. */
export const SNAPSHOT_PATH = `${SWARM_ROUTE}/snapshot`

/** The mutation endpoint, registered as its own exact path so it can answer POST. */
export const STOP_PATH = `${SWARM_ROUTE}/stop`

/** Largest JSON body the stop endpoint accepts, in bytes. */
export const STOP_BODY_LIMIT = 4 * 1024

/** Bounds the stop response asks the snapshot for; the host validates and defaults them. */
const STOP_SNAPSHOT: Omit<SnapshotQuery, 'sessionId'> = { posts: 50, textChars: 800, briefChars: 320 }

/**
 * The slice of the host `webServer` service this plugin uses.
 *
 * Declared locally so the host bundle needs no harness import at all, not even
 * a type-only one that would have to resolve at build time.
 */
interface WebResourceRoute {
  readonly kind: 'prefix'
  readonly path: string
  /** Credential policy; `required` is the host default and the only value these routes allow. */
  readonly auth: 'required'
  /** Answers GET and HEAD through the server's resource path. */
  resource(request: Request, peer?: unknown): Promise<Response>
}

/** One exact-path route that owns its Node response, so it can answer any method. */
interface WebHandlerRoute {
  readonly kind: 'exact'
  readonly path: string
  readonly auth: 'required'
  handler(request: IncomingMessage, response: ServerResponse, peer?: unknown): void | Promise<void>
}

/** The service shape `ctx.get('webServer')` resolves to. */
interface WebServerService {
  register(route: WebResourceRoute | WebHandlerRoute): () => void
}

/**
 * Register the panel's routes on the host web server.
 * @param runtime - services, store and configuration owned by `apply`.
 * @returns the combined disposer, or a no-op when no web server is composed.
 */
export function registerSwarmRoute(runtime: SwarmRuntime): () => void {
  const webServer = runtime.ctx.get('webServer') as WebServerService | undefined
  if (webServer === undefined || typeof webServer.register !== 'function') {
    runtime.ctx.logger.warn('dsh-swarm-board: no web server is composed, so the swarm panel has no data route')
    return () => {}
  }
  // Every cache lives exactly as long as this registration.
  const deps: SnapshotDeps = {
    readActivity: createActivityReader(runtime),
    recover: createRecoverer(runtime),
    facts: createSessionFacts(runtime),
  }
  const disposeSnapshot = webServer.register({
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
        const value = await readSnapshot(runtime, query, deps)
        return json(200, { ok: true, value })
      } catch (error) {
        runtime.ctx.logger.warn('dsh-swarm-board: building the panel snapshot failed: %s', errorText(error))
        return json(500, { ok: false, error: 'snapshot failed' })
      }
    },
  })
  const disposeStop = webServer.register({
    kind: 'exact',
    path: STOP_PATH,
    auth: 'required',
    async handler(request: IncomingMessage, response: ServerResponse): Promise<void> {
      await handleStop(runtime, deps, request, response)
    },
  })
  return () => {
    disposeStop()
    disposeSnapshot()
  }
}

/**
 * Register the panel route as a refusal, for a plugin that could not start.
 *
 * The body carries the reason in `error`, which the panel renders instead of a
 * bare status code, so an invalid configuration is visible in the sidebar.
 * @param ctx - plugin context owning the registration.
 * @param message - the configuration problem to report.
 * @returns the registration's disposer.
 */
export function registerProblemRoute(ctx: Context, message: string): () => void {
  const webServer = ctx.get('webServer') as WebServerService | undefined
  if (webServer === undefined || typeof webServer.register !== 'function') return () => {}
  return webServer.register({
    kind: 'prefix',
    path: SWARM_ROUTE,
    auth: 'required',
    async resource(): Promise<Response> {
      return json(500, { ok: false, error: message })
    },
  })
}

/**
 * Answer one stop request.
 *
 * The order is deliberate: refuse the method, then prove the request came from
 * this page, then read a bounded JSON body — a cross-site request fails before
 * anything is parsed or stopped.
 * @param runtime - services, store and configuration.
 * @param deps - the snapshot readers this registration owns.
 * @param request - the Node request.
 * @param response - the Node response.
 * @returns when the response is written.
 */
async function handleStop(
  runtime: SwarmRuntime,
  deps: SnapshotDeps,
  request: IncomingMessage,
  response: ServerResponse,
): Promise<void> {
  if (request.method !== 'POST') {
    sendJson(response, 405, { ok: false, error: 'method not allowed' }, { allow: 'POST' })
    return
  }
  if (!sameOrigin(request)) {
    sendJson(response, 403, { ok: false, error: 'cross-origin request refused' })
    return
  }
  // The media type alone: `application/json` is what a cross-site form cannot
  // claim, and a parameter (`; charset=utf-8`) does not change the answer.
  const mediaType = (header(request, 'content-type') ?? '').split(';')[0]?.trim().toLowerCase() ?? ''
  if (mediaType !== 'application/json') {
    sendJson(response, 415, { ok: false, error: 'content-type must be application/json' })
    return
  }
  let payload: unknown
  try {
    payload = JSON.parse(await readBody(request, STOP_BODY_LIMIT))
  } catch (error) {
    if (error instanceof BodyTooLarge) {
      sendJson(response, 413, { ok: false, error: 'request body too large' })
      return
    }
    sendJson(response, 400, { ok: false, error: 'invalid JSON body' })
    return
  }
  const requested = typeof payload === 'object' && payload !== null && !Array.isArray(payload)
    ? (payload as { readonly sessionId?: unknown }).sessionId
    : undefined
  const problem = typeof requested === 'string' ? sessionIdProblem(requested) : 'sessionId is required'
  if (problem !== undefined) {
    sendJson(response, 400, { ok: false, error: problem })
    return
  }
  const sessionId = requested as string
  try {
    // The same resolution the snapshot uses: a member session stops the swarm
    // its coordinator owns, and an unknown conversation has nothing to stop.
    let swarm = runtime.store.for(sessionId)
    if (swarm === undefined) {
      const rootId = await settle(deps.facts.root(sessionId), sessionId)
      swarm = await deps.recover(rootId)
    }
    if (swarm === undefined) {
      sendJson(response, 404, { ok: false, error: 'no swarm in that conversation' })
      return
    }
    if (swarm.closed) {
      const snapshot = await readSnapshot(runtime, { sessionId, ...STOP_SNAPSHOT }, deps)
      const value: StopBody = { snapshot, stopped: false, alreadyStopped: true, report: null }
      sendJson(response, 200, { ok: true, value })
      return
    }
    // The panel is a user operation, not an agent in the target's ancestry, so
    // it stops with the host's own user authority.
    const report = await stopSwarm(runtime, swarm, { kind: 'user' })
    const snapshot = await readSnapshot(runtime, { sessionId, ...STOP_SNAPSHOT }, deps)
    const value: StopBody = { snapshot, stopped: true, alreadyStopped: false, report }
    sendJson(response, 200, { ok: true, value })
  } catch (error) {
    runtime.ctx.logger.warn('dsh-swarm-board: stopping the swarm failed: %s', errorText(error))
    sendJson(response, 500, { ok: false, error: 'stop failed' })
  }
}

/**
 * One request header, lowercased by Node already.
 * @param request - the Node request.
 * @param name - the header name.
 * @returns the header, or undefined when absent or repeated.
 */
function header(request: IncomingMessage, name: string): string | undefined {
  const value = request.headers[name]
  return typeof value === 'string' ? value : undefined
}

/**
 * Whether a mutation came from this page.
 *
 * `Sec-Fetch-Site` is the browser's own statement about the initiator, which a
 * page cannot forge; for clients that send no Fetch metadata, a matching
 * `Origin` host is the fallback. Neither present is a refusal.
 * @param request - the Node request.
 * @returns true when the request is same-origin.
 */
function sameOrigin(request: IncomingMessage): boolean {
  const site = header(request, 'sec-fetch-site')
  if (site !== undefined) {
    // The browser's own statement, which a page cannot forge, is the answer.
    // A `same-site` request is another origin on the same site (another port,
    // or the same host under another scheme), and its `Origin` host can match
    // this server's `Host`; falling through would accept it.
    return site.trim().toLowerCase() === 'same-origin'
  }
  const origin = header(request, 'origin')
  const host = header(request, 'host')
  if (origin === undefined || host === undefined) return false
  try {
    return new URL(origin).host.toLowerCase() === host.toLowerCase()
  } catch {
    // A malformed Origin is not a matching one.
    return false
  }
}

/** Signals a request body over the endpoint's limit. */
class BodyTooLarge extends Error {}

/**
 * Read a request body without letting it grow past a bound.
 *
 * An oversized body is drained rather than cut off, so the refusal is still a
 * well-formed response on the same connection.
 * @param request - the Node request.
 * @param limit - largest accepted body in bytes.
 * @returns the body as UTF-8 text.
 */
function readBody(request: IncomingMessage, limit: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = []
    let size = 0
    let tooLarge = false
    request.on('data', (chunk: Buffer) => {
      size += chunk.length
      if (size > limit) tooLarge = true
      if (!tooLarge) chunks.push(chunk)
    })
    request.on('end', () => {
      if (tooLarge) reject(new BodyTooLarge('body too large'))
      else resolve(Buffer.concat(chunks).toString('utf8'))
    })
    request.on('error', () => { reject(new Error('request body')) })
  })
}

/**
 * Await one optional read, folding a failure into a fallback.
 * @param reading - the pending read.
 * @param fallback - value to use when it fails.
 * @returns the value, or the fallback.
 */
async function settle<T>(reading: Promise<T>, fallback: T): Promise<T> {
  try {
    return await reading
  } catch {
    return fallback
  }
}

/** Answer one Fetch resource request with a JSON body and no cache. */
function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
    },
  })
}

/** Answer one Node handler request with a JSON body and no cache. */
function sendJson(
  response: ServerResponse,
  status: number,
  body: unknown,
  headers: Readonly<Record<string, string>> = {},
): void {
  const payload = JSON.stringify(body)
  response.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'content-length': Buffer.byteLength(payload),
    ...headers,
  })
  response.end(payload)
}

/** Read a human-readable message from an unknown failure. */
function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}
