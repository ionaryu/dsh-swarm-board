/**
 * Lookups shared by the command and the tools: which swarm a session belongs
 * to, what state its members are in, and how to reach the subagent service.
 *
 * Membership survives a plugin reload through two sources: this process's
 * store, and the subagent catalog of the conversation's tree root. The catalog
 * read is the durable one — it loads no Agent, so it still answers when every
 * activation is gone.
 * @module dsh-swarm-board/runtime
 */

import type { Context } from '@deepseek-ai/cordis'
import type { Agent } from '@deepseek-ai/dsh-agent'
import type { SubagentDescendantListEntry } from '@deepseek-ai/dsh-subagent'
import type { ToolRunContext } from '@deepseek-ai/dsh-tools'
import type { ResolvedConfig } from './config.ts'
import { COORDINATOR_NAME } from './mentions.ts'
import type { MemberActivity, StatusReport } from './prompt.ts'
import type { SwarmFiles } from './persist.ts'
import type { SwarmStore } from './store.ts'
import type { GateTimers, MemberRole, Swarm, SwarmMember, UnreadableBranch } from './types.ts'

/** A catalog row that reports an unreadable or unsupported branch. */
type DiagnosticRow = Extract<SubagentDescendantListEntry, { kind: 'diagnostic' }>

/** Everything one tool or command call reads besides its own arguments. */
export interface SwarmRuntime {
  readonly ctx: Context
  readonly store: SwarmStore
  /** Board files, when persistence is on. */
  readonly files?: SwarmFiles
  readonly config: ResolvedConfig
  /** Timer seam for the plan gate; tests drive it directly. */
  readonly timers?: GateTimers
}

/** A session id in the branding the subagent service expects. */
export type SessionIdLike = Parameters<Context['subagents']['sendMessage']>[1]

/**
 * Title a swarm reports when its record was rebuilt from the catalog.
 *
 * The panel compares a swarm's title with this value to decide whether it has
 * its own recovered copy to show instead, so the placeholder never reaches a
 * reader as body text.
 */
export const RECOVERED_TITLE = '(recovered swarm)'

/** Task a swarm reports when its record was rebuilt from the catalog. */
export const RECOVERED_TASK = '(task text unavailable after reload)'

/** Brief each recovered member carries: its original brief lived in the lost store. */
export const RECOVERED_BRIEF = '(brief unavailable after reload; ask the coordinator to restate the work)'

/**
 * Tree roots a human stopped in this process.
 *
 * Module scope on purpose: a plugin reload re-runs `apply()` but keeps loaded
 * modules, so this set is the only memory that stops `/swarm stop` from being
 * undone by the recovery path in the same process.
 */
const STOPPED_ROOTS = new Set<string>()

/**
 * Member sessions removed in this process.
 *
 * Module scope for the same reason as STOPPED_ROOTS: the subagent catalog is
 * append-only and keeps removed children, so without this memory a reload would
 * put a removed member back on the board.
 */
const KILLED_SESSIONS = new Set<string>()

/**
 * Most ids one process-wide memory keeps.
 *
 * A host outlives any number of conversations, and these two sets only have to
 * remember the trees that are still reachable, so they are bounded: the entry an
 * id displaces belongs to a tree old enough that recovery would not find it.
 */
const MEMORY_LIMIT = 4096

/**
 * Remember one id, dropping the oldest when the memory is full.
 * @param memory - the set to write.
 * @param id - the id to remember, moved to the newest position.
 */
function remember(memory: Set<string>, id: string): void {
  // Re-inserting keeps a repeated id at the newest position, so the eviction
  // below only ever drops something nothing has mentioned in a long time.
  memory.delete(id)
  memory.add(id)
  if (memory.size <= MEMORY_LIMIT) return
  const oldest = memory.values().next()
  if (oldest.done !== true) memory.delete(oldest.value)
}

/**
 * Remember that a conversation's swarm was stopped by its user.
 * @param rootId - the coordinator session id at the root of the subagent tree.
 */
export function markStoppedRoot(rootId: string): void {
  remember(STOPPED_ROOTS, rootId)
}

/**
 * Forget a stop, because the conversation started a new swarm for that root.
 * @param rootId - the coordinator session id at the root of the subagent tree.
 */
export function clearStoppedRoot(rootId: string): void {
  STOPPED_ROOTS.delete(rootId)
}

/**
 * Whether this process already stopped the swarm of one tree root.
 * @param rootId - the coordinator session id at the root of the subagent tree.
 * @returns true when recovery must not rebuild that swarm.
 */
function isStoppedRoot(rootId: string): boolean {
  return STOPPED_ROOTS.has(rootId)
}

/**
 * Whether this process already removed one member session from its swarm.
 * @param sessionId - the member session id.
 * @returns true when recovery must neither list nor resolve that session again.
 */
function isKilledSession(sessionId: string): boolean {
  return KILLED_SESSIONS.has(sessionId)
}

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
 * Find the swarm this agent coordinates, recovering it from the subagent
 * catalog when this process lost its record.
 * @param runtime - services, store, and configuration.
 * @param agent - the calling agent.
 * @returns the live swarm.
 * @throws when this conversation has no open swarm, or when the caller is a member.
 */
export async function requireCoordinator(runtime: SwarmRuntime, agent: Agent): Promise<Swarm> {
  const known = runtime.store.forCoordinator(agent.id)
  if (known !== undefined) {
    if (known.closed) throw stoppedError()
    return known
  }
  // A board is restorable through a member's session too, so a restore answers
  // this call only when this session is the coordinator the board names.
  const restored = await restoreSwarm(runtime, agent.id)
  if (restored !== undefined) {
    if (restored.coordinatorId === agent.id) {
      if (restored.closed) throw stoppedError()
      return restored
    }
    const member = memberOf(restored, agent.id)
    if (member !== undefined) throw memberCoordinatorError(member)
  }
  const own = rootSwarm(runtime, agent)
  if (own !== undefined) {
    const member = memberOf(own, agent.id)
    if (member !== undefined) throw memberCoordinatorError(member)
    if (own.closed) throw stoppedError()
    throw new Error(
      'this session runs in the swarm\'s subagent tree but is not a member of its swarm; only the coordinator adds or removes members',
    )
  }
  const recovered = await recoverSwarm(runtime, agent)
  if (recovered !== undefined) {
    if (recovered.name === COORDINATOR_NAME) {
      if (recovered.swarm.closed) throw stoppedError()
      return recovered.swarm
    }
    throw new Error(
      `this session is @${recovered.name}, a member of the swarm, not its coordinator; only the coordinator adds or removes members`,
    )
  }
  throw new Error('this conversation has no active swarm; start one with `/swarm <task>`')
}

/**
 * Find the swarm this conversation owns, recovering it when its record is gone.
 * @param runtime - services, store, and configuration.
 * @param agent - the calling agent.
 * @returns the swarm, or undefined when this conversation has none.
 */
export async function resolveSwarm(runtime: SwarmRuntime, agent: Agent): Promise<Swarm | undefined> {
  const known = runtime.store.forCoordinator(agent.id)
  if (known !== undefined) return known
  const restored = await restoreSwarm(runtime, agent.id)
  // A member can restore the board and still owns nothing: `/swarm stop` must
  // not end a swarm from a member's side of the tree.
  if (restored !== undefined) return restored.coordinatorId === agent.id ? restored : undefined
  const recovered = await recoverSwarm(runtime, agent)
  return recovered !== undefined && recovered.name === COORDINATOR_NAME ? recovered.swarm : undefined
}

/**
 * Resolve the swarm and board name of the calling agent.
 * @param runtime - services, store, and configuration.
 * @param agent - the calling agent, coordinator or member.
 * @returns the swarm and the caller's board name.
 * @throws when the caller belongs to no open swarm, or was removed from one.
 */
export async function requireMemberSwarm(
  runtime: SwarmRuntime,
  agent: Agent,
): Promise<{ readonly swarm: Swarm; readonly name: string }> {
  const swarm = runtime.store.for(agent.id) ?? await restoreSwarm(runtime, agent.id) ?? rootSwarm(runtime, agent)
  if (swarm !== undefined) {
    if (swarm.coordinatorId === agent.id) {
      if (swarm.closed) throw stoppedError()
      return { swarm, name: COORDINATOR_NAME }
    }
    if (swarm.closed) throw stoppedError()
    const member = memberOf(swarm, agent.id)
    if (member !== undefined) {
      if (member.state === 'killed') throw removedError(member.name)
      return { swarm, name: member.name }
    }
    throw new Error('this session is not a member of an active swarm')
  }
  const recovered = await recoverSwarm(runtime, agent)
  if (recovered !== undefined) return recovered
  throw new Error('this session is not a member of an active swarm')
}

/** One recovered swarm and the caller's name on it. */
interface RecoveredSwarm {
  readonly swarm: Swarm
  /** The caller's board name: `lead` when it is the root, else its member name. */
  readonly name: string
}

/**
 * Rebuild one swarm from the subagent catalog of the caller's tree root.
 *
 * The catalog is the durable membership record: `rootOf` resolves the tree
 * root from live runtime ownership (a member whose root is not resident gets
 * the service's documented error, never a fabricated swarm), and
 * `listDescendants` reads the root's `subagentCatalog` projection without
 * loading an Agent. Recovery never starts a child and never wakes anyone.
 * @param runtime - services, store, and configuration.
 * @param agent - the calling agent, coordinator root or member.
 * @returns the rebuilt swarm and the caller's name, or undefined when there is
 * nothing to recover: no live tree root, a stopped or still-recorded swarm, an
 * unreadable catalog, or no catalog member to seed membership from.
 */
async function recoverSwarm(runtime: SwarmRuntime, agent: Agent): Promise<RecoveredSwarm | undefined> {
  let root: Agent
  try {
    root = runtime.ctx.subagents.rootOf(agent)
  } catch (error) {
    logWarn(runtime, 'could not resolve the subagent tree root, so no swarm was recovered', error)
    return undefined
  }
  const swarm = await recoverFromRoot(runtime, root.id)
  if (swarm === undefined) return undefined
  if (agent.id === root.id) return { swarm, name: COORDINATOR_NAME }
  const member = memberOf(swarm, agent.id)
  if (member === undefined || member.state === 'killed') return undefined
  return { swarm, name: member.name }
}

/**
 * Rebuild one swarm from the subagent catalog of a conversation tree root.
 *
 * The catalog is the durable membership record: it is read with
 * `listDescendants`, which loads no Agent, so this answers after a reload when
 * every activation is gone. Recovery never starts a child and never wakes
 * anyone. The panel's read route has no Agent to resolve a root from, which is
 * why this takes the root id rather than a caller.
 * @param runtime - services, store, and configuration.
 * @param rootId - the coordinator session id at the root of the tree.
 * @returns the swarm this root owns, known or rebuilt, or undefined when there
 * is nothing to recover: a stopped swarm, an unreadable catalog, or no catalog
 * member to seed membership from.
 */
export async function recoverFromRoot(runtime: SwarmRuntime, rootId: string): Promise<Swarm | undefined> {
  // An existing record owns its own truth, and a stopped swarm must not come back.
  const known = runtime.store.forCoordinator(rootId) ?? await restoreSwarm(runtime, rootId)
  if (known !== undefined) return known
  if (isStoppedRoot(rootId)) return undefined

  let rows: SubagentDescendantListEntry[]
  try {
    rows = await runtime.ctx.subagents.listDescendants(asSessionId(rootId))
  } catch (error) {
    logWarn(runtime, 'could not read the subagent catalog, so no swarm was recovered', error)
    return undefined
  }

  // The catalog read awaits, so another call may have recovered this root in
  // the meantime. Joining that record keeps one coordinator owning one swarm;
  // without this check the later caller overwrites byCoordinator while the
  // earlier swarm's members stay indexed by session.
  const concurrent = runtime.store.forCoordinator(rootId)
  if (concurrent !== undefined) return concurrent

  const members: SwarmMember[] = []
  const unreadable: UnreadableBranch[] = []
  for (const row of rows) {
    if (row.kind === 'diagnostic') {
      unreadable.push(branchOf(row))
      continue
    }
    if (row.depth !== 1) continue
    // A member this process removed stays removed: the catalog still lists it.
    if (isKilledSession(row.id)) continue
    const role = swarmRole(row.label)
    const name = role === undefined ? undefined : rowName(row)
    if (role === undefined || name === undefined) continue
    members.push({
      name,
      role,
      sessionId: row.id,
      brief: RECOVERED_BRIEF,
      createdAt: runtime.store.now(),
      state: row.activity === 'running' ? 'running' : 'waiting',
    })
  }
  // A conversation that never ran this plugin has no labelled children, so it
  // must not acquire a swarm just because it was read.
  if (members.length === 0) return undefined

  const swarm = runtime.store.create({
    title: RECOVERED_TITLE,
    task: RECOVERED_TASK,
    coordinatorId: rootId,
    provider: runtime.config.provider,
    recovered: true,
    unreadable,
  })
  for (const member of members) runtime.store.addMember(swarm, member)
  return swarm
}

/**
 * Restore one swarm from its saved board.
 *
 * A board on disk is the deployment's own record of work that outlived this
 * process, so it is read before the catalog is asked: the catalog knows who
 * exists, not what was said.
 * @param runtime - services, store, and configuration.
 * @param sessionId - a coordinator or member session id.
 * @returns the restored swarm, or undefined when no file names this session.
 */
export async function restoreSwarm(runtime: SwarmRuntime, sessionId: string): Promise<Swarm | undefined> {
  const files = runtime.files
  if (files === undefined) return undefined
  const record = await files.loadForSession(sessionId)
  if (record === undefined) return undefined
  const coordinatorId = record.swarm.coordinatorId
  // The read awaits, so another call may have restored this board in the
  // meantime. Joining that record keeps one coordinator owning one swarm: a
  // second `store.restore` would overwrite `byCoordinator` while the first
  // swarm stayed indexed by its members' sessions.
  const concurrent = runtime.store.forCoordinator(coordinatorId)
  if (concurrent !== undefined) return concurrent
  const swarm = runtime.store.restore({
    coordinatorId,
    title: record.swarm.title,
    task: record.swarm.task,
    mode: record.swarm.mode ?? 'work',
    provider: record.swarm.provider,
    createdAt: record.swarm.createdAt,
    closed: record.swarm.closed,
    droppedPosts: record.swarm.dropped,
    ballots: (record.swarm.ballots ?? []).map(ballot => ({
      from: ballot.from,
      ranking: [...ballot.ranking],
      reasons: { ...ballot.reasons },
      at: ballot.at,
    })),
    members: record.swarm.members.map(member => ({
      name: member.name,
      role: member.role,
      sessionId: member.sessionId,
      brief: member.brief,
      ...(member.concept === undefined ? {} : { concept: member.concept }),
      createdAt: member.createdAt,
      state: member.state,
    })),
    posts: record.swarm.posts.map(post => ({
      seq: post.seq,
      from: post.from,
      to: [...post.to],
      text: post.text,
      time: post.time,
      ...(post.notice === true ? { notice: true as const } : {}),
      delivery: (post.delivery ?? []).map(entry => ({
        name: entry.name,
        ...(entry.sessionId === undefined ? {} : { sessionId: entry.sessionId }),
        outcome: entry.outcome,
        ...(entry.code === undefined ? {} : { code: entry.code }),
        ...(entry.reason === undefined ? {} : { reason: entry.reason }),
      })),
    })),
  })
  return swarm
}

/**
 * Write one swarm's board to disk, reporting a failure without failing the call.
 *
 * Every mutation goes through here, so a post a tool returns has already been
 * saved: the caller's transcript and the file agree, and a restart resumes from
 * the same board.
 * @param runtime - services, store, and configuration.
 * @param swarm - the swarm to save.
 * @returns when the save finished, successful or not.
 */
export async function persistSwarm(runtime: SwarmRuntime, swarm: Swarm): Promise<void> {
  const files = runtime.files
  if (files === undefined) return
  try {
    await files.save(swarm)
  } catch (error) {
    logWarn(runtime, 'could not save the swarm board to disk', error)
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
 * The live auditor of one swarm: the member that reports on the coordinator.
 *
 * One swarm keeps at most one, and a removed auditor stops answering for the
 * role, so replacement work starts a member under a new name.
 * @param swarm - the swarm to inspect.
 * @returns the auditor, or undefined when the swarm runs without one.
 */
export function auditorOf(swarm: Swarm): SwarmMember | undefined {
  for (const member of swarm.members.values()) {
    if (member.role === 'auditor' && member.state !== 'killed') return member
  }
  return undefined
}

/**
 * Read current member activity and catalog diagnostics from the subagent runtime.
 * @param runtime - services, store, and configuration.
 * @param swarm - the swarm to inspect.
 * @returns activity by member session id, plus every branch the read could not describe.
 */
export async function memberActivity(runtime: SwarmRuntime, swarm: Swarm): Promise<StatusReport> {
  const activity = new Map<string, MemberActivity>()
  for (const member of swarm.members.values()) activity.set(member.sessionId, 'unknown')
  const unreadable: UnreadableBranch[] = [...swarm.unreadable ?? []]
  try {
    const rows = await runtime.ctx.subagents.listDescendants(asSessionId(swarm.coordinatorId))
    for (const row of rows) {
      if (row.kind === 'diagnostic') {
        unreadable.push(branchOf(row))
        continue
      }
      activity.set(row.id, row.activity)
    }
  } catch (error) {
    logWarn(runtime, 'could not read subagent activity', error)
    unreadable.push({ sessionId: swarm.coordinatorId, reason: 'unavailable' })
  }
  return {
    activity,
    unreadable: dedupeBranches(unreadable),
    maxChars: runtime.config.maxPostChars,
  }
}

/** What removing one member actually did. */
export interface StopOutcome {
  /** The member's board name. */
  readonly name: string
  /** The activity the catalog reported before the attempt. */
  readonly was: MemberActivity
  /** The cancel signal was issued without an error. */
  readonly interrupted: boolean
  /** The activation's teardown resolved, releasing the session. */
  readonly released: boolean
  /**
   * No activation survived, but the catalog read after the attempt reports the
   * session idle — the only confirmation available for a recovered member.
   */
  readonly idleWithoutActivation: boolean
  /** What did not work, as short statements. */
  readonly failures: readonly string[]
}

/**
 * Who authorized one member stop.
 *
 * `ancestor` is the exact live agent from the target's creation ancestry, which
 * is what a tool call and `/swarm stop` hold. `user` is the host's own trusted
 * user operation, which is what the panel's stop route holds: the request was
 * admitted by the host's credential policy and carries no Agent at all.
 */
export type StopAuthority =
  | { readonly kind: 'ancestor'; readonly agent: Agent }
  | { readonly kind: 'user' }

/**
 * Remove one member: mark it killed, index its session out, then stop its work.
 *
 * The return values are not proof of anything: `interrupt` is a fire-and-return
 * signal that silently no-ops for a non-resident target, and `dispose` resolves
 * for an already-closed activation. Correctness therefore comes from reporting
 * each step, not from the fact that no error was thrown.
 * @param runtime - services, store, and configuration.
 * @param swarm - the owning swarm.
 * @param member - the member to remove.
 * @param authority - who authorized the stop.
 * @returns what each step reported.
 */
export async function stopMember(
  runtime: SwarmRuntime,
  swarm: Swarm,
  member: SwarmMember,
  authority: StopAuthority,
): Promise<StopOutcome> {
  const was = await activityOf(runtime, swarm, member.sessionId)
  // Remove it from the swarm first so a tool call from that session cannot slip in.
  runtime.store.killMember(swarm, member.name)
  remember(KILLED_SESSIONS, member.sessionId)
  const failures: string[] = []
  let interrupted = false
  try {
    runtime.ctx.subagents.interrupt(asSessionId(member.sessionId), authority)
    interrupted = true
  } catch (error) {
    failures.push(`interrupt failed: ${short(errorText(error))}`)
  }
  let released = false
  if (member.run === undefined) {
    failures.push('no activation handle for this session, so nothing released it')
  } else {
    try {
      await member.run.dispose()
      released = true
    } catch (error) {
      failures.push(`teardown failed: ${short(errorText(error))}`)
    }
  }
  // A recovered member has no activation to release, so confirm its state the
  // only way left: read the catalog again after the cancel signal was issued.
  const after = member.run !== undefined || !interrupted
    ? undefined
    : await activityOf(runtime, swarm, member.sessionId)
  const idleWithoutActivation = after === 'inactive'
  return { name: member.name, was, interrupted, released, idleWithoutActivation, failures }
}

/**
 * Why the configured subagent provider cannot run swarm members.
 *
 * A provider starts children with `start`, but only one that declares
 * `continuable: true` gives them follow-up input — and a mention is a
 * follow-up. Checking at `/swarm <task>` names the problem while a human is
 * present to fix the profile; the tools re-check because a provider row can be
 * added or removed after this plugin loads.
 * @param runtime - services, store, and configuration.
 * @param name - the configured provider name.
 * @returns the problem, or undefined when the provider can run members.
 */
export function providerProblem(runtime: SwarmRuntime, name: string): string | undefined {
  let provider: ReturnType<Context['subagents']['getProvider']>
  try {
    provider = runtime.ctx.subagents.getProvider(name)
  } catch (error) {
    logWarn(runtime, `could not look up the "${name}" subagent provider`, error)
    return undefined
  }
  if (provider === undefined) {
    return `no subagent provider named "${name}" is registered; providers are configured in the profile that loads this plugin`
  }
  if (provider.continuable !== true) {
    return `subagent provider "${name}" cannot take a follow-up message, and a member is woken by a mention; `
      + 'the subagent service refuses such a child with "does not accept follow-up input" (NOT_CONTINUABLE). '
      + `Use a provider that declares continuable, such as "spawn" or "fork".`
  }
  return undefined
}

/**
 * Report a contained failure without failing the caller.
 * @param runtime - services, store, and configuration.
 * @param message - what failed.
 * @param error - the failure.
 */
export function logWarn(runtime: SwarmRuntime, message: string, error: unknown): void {
  runtime.ctx.logger.warn(`dsh-swarm-board: %s: %s`, message, errorText(error))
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

/**
 * Read a harness error code from an unknown failure.
 * @param error - the caught value.
 * @returns its `code`, when the failure carried a string one.
 */
export function errorCode(error: unknown): string | undefined {
  if (typeof error !== 'object' || error === null) return undefined
  if (!('code' in error)) return undefined
  const code = error.code
  return typeof code === 'string' && code !== '' ? code : undefined
}

/**
 * The swarm recorded for this agent's tree root, without creating one.
 *
 * A root lookup failure is not logged here: every caller goes on to report the
 * outcome, and recovery logs the same failure with the context that matters.
 * @param runtime - services, store, and configuration.
 * @param agent - a session in the tree.
 * @returns its root's swarm, or undefined when the root cannot be resolved or has none.
 */
function rootSwarm(runtime: SwarmRuntime, agent: Agent): Swarm | undefined {
  try {
    return runtime.store.forCoordinator(runtime.ctx.subagents.rootOf(agent).id)
  } catch {
    // The root is not resident (a host restart, or a session outside any tree).
    return undefined
  }
}

/**
 * Find one member by the session it runs in.
 * @param swarm - the swarm to search.
 * @param sessionId - the session id to match.
 * @returns the member, killed or not.
 */
function memberOf(swarm: Swarm, sessionId: string): SwarmMember | undefined {
  for (const member of swarm.members.values()) {
    if (member.sessionId === sessionId) return member
  }
  return undefined
}

/**
 * Read one child's activity from the catalog.
 * @param runtime - services, store, and configuration.
 * @param swarm - the swarm the child belongs to.
 * @param sessionId - the child session to look up.
 * @returns its activity, or `unknown` when the catalog cannot answer.
 */
async function activityOf(
  runtime: SwarmRuntime,
  swarm: Swarm,
  sessionId: string,
): Promise<MemberActivity> {
  try {
    const rows = await runtime.ctx.subagents.listDescendants(asSessionId(swarm.coordinatorId))
    for (const row of rows) {
      if (row.kind === 'child' && row.id === sessionId) return row.activity
    }
  } catch (error) {
    logWarn(runtime, `could not read the catalog activity of ${sessionId}`, error)
  }
  return 'unknown'
}

/**
 * Build a branch record from one diagnostic row.
 * @param row - the diagnostic row.
 * @returns the branch record.
 */
function branchOf(row: DiagnosticRow): UnreadableBranch {
  return {
    sessionId: row.id,
    reason: row.reason,
    ...(row.path === undefined ? {} : { path: row.path }),
  }
}

/**
 * Keep one record per session and reason.
 * @param branches - branches collected from the swarm and the current read.
 * @returns distinct branches.
 */
function dedupeBranches(branches: readonly UnreadableBranch[]): UnreadableBranch[] {
  const seen = new Set<string>()
  const result: UnreadableBranch[] = []
  for (const branch of branches) {
    const key = `${branch.sessionId}:${branch.reason}`
    if (seen.has(key)) continue
    seen.add(key)
    result.push(branch)
  }
  return result
}

/**
 * Read a row's member name. Only named modes carry one; historical entries and
 * the one-shot mode do not.
 * @param row - a child row of the catalog.
 * @returns its name, or undefined when the row has none.
 */
export function rowName(row: SubagentDescendantListEntry): string | undefined {
  if (row.kind !== 'child') return undefined
  if (!('name' in row)) return undefined
  return typeof row.name === 'string' && row.name !== '' ? row.name : undefined
}

/**
 * Interpret a catalog label as a swarm role. Only children this plugin labelled
 * are swarm members; a conversation's plain `subagent` children must not join.
 * @param label - the row's durable creation label.
 * @returns the role, or undefined when the label is not one of them.
 */
function swarmRole(label: string | undefined): MemberRole | undefined {
  return label === 'worker' || label === 'verifier' || label === 'monitor' || label === 'auditor'
    ? label
    : undefined
}

/**
 * Bound one failure reason for a tool result.
 * @param text - the reason.
 * @returns at most 160 characters.
 */
function short(text: string): string {
  const flat = text.replace(/\s+/g, ' ').trim()
  return flat.length <= 160 ? flat : `${flat.slice(0, 159)}…`
}

/**
 * The error a tool call reports from a removed member's session.
 * @param name - the member name.
 * @returns the error to throw.
 */
function removedError(name: string): Error {
  return new Error(
    `@${name} was removed from the swarm: it can no longer use swarm tools, mentions of it fail, and its name stays `
    + 'taken. If the removal could not confirm the stop, its session may still be running.',
  )
}

/**
 * The error a member's session reports when it asks to coordinate.
 * @param member - the member this session runs.
 * @returns the error to throw.
 */
function memberCoordinatorError(member: SwarmMember): Error {
  if (member.state === 'killed') return removedError(member.name)
  return new Error(
    `this session is @${member.name}, a member of the swarm, not its coordinator; only the coordinator adds or removes members`,
  )
}

/**
 * The error a tool call reports after its swarm was stopped.
 * @returns the error to throw.
 */
function stoppedError(): Error {
  return new Error('this conversation\'s swarm is stopped; start one with `/swarm <task>`')
}
