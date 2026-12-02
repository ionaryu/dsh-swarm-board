/**
 * The model-facing swarm surface: one tool to add a member, one to speak on the
 * board, and three to read state, inspect it, and remove a member.
 *
 * Every tool reads the calling session's swarm, so the coordinator and its
 * members use the same definitions. Mentions are the only delivery path: a
 * post wakes the members it names and stays on the board for everyone else.
 * @module dsh-swarm-board/tools
 */

import type { AgentOptions } from '@deepseek-ai/dsh-agent'
import type { ReasoningEffortId } from '@deepseek-ai/dsh-llm'
import type { ToolDefinition } from '@deepseek-ai/dsh-tools'
import type { ResolvedConfig } from './config.ts'
import {
  COORDINATOR_NAME,
  memberNameProblem,
  RESERVED_NAMES,
  resolveRecipients,
  type RecipientResolution,
} from './mentions.ts'
import {
  boardHeader,
  boundReason,
  formatBoard,
  formatPost,
  formatStatus,
  memberBrief,
  summarizeDelivery,
  type BoardPage,
} from './prompt.ts'
import {
  asSessionId,
  errorCode,
  errorText,
  liveMembers,
  logWarn,
  memberActivity,
  providerProblem,
  persistSwarm,
  requireAgent,
  requireCoordinator,
  requireMemberSwarm,
  rowName,
  stopMember,
  type StopOutcome,
  type SwarmRuntime,
} from './runtime.ts'
import type { BoardPost, DeliveryOutcome, MemberRole, Swarm } from './types.ts'

/** The text-only result definition every swarm tool shares. */
const textOutput: ToolDefinition['output'] = {
  schema: { type: 'string' },
  render: (_args, value) => [
    { type: 'text', text: typeof value === 'string' ? value : JSON.stringify(value) },
  ],
}

/**
 * Names a swarm is currently starting.
 *
 * A member joins the swarm only when its activation resolves, so the membership
 * index cannot see an add that is still awaiting one. Kept per swarm, and
 * released by the call that reserved the name.
 */
const PENDING_NAMES = new WeakMap<Swarm, Set<string>>()

/**
 * The names one swarm is currently starting.
 * @param swarm - the swarm to inspect.
 * @returns its live reservation set, created on first use.
 */
function pendingNamesOf(swarm: Swarm): Set<string> {
  const existing = PENDING_NAMES.get(swarm)
  if (existing !== undefined) return existing
  const created = new Set<string>()
  PENDING_NAMES.set(swarm, created)
  return created
}

/**
 * Build the tools this plugin registers.
 * @param runtime - services, store, and configuration.
 * @returns the tool definitions, in registration order.
 */
export function createSwarmTools(runtime: SwarmRuntime): ToolDefinition[] {
  return [
    addMemberTool(runtime),
    postTool(runtime),
    readTool(runtime),
    statusTool(runtime),
    removeTool(runtime),
  ]
}

/**
 * `swarm_add_member`: start one named member inside the current swarm.
 * @param runtime - services, store, and configuration.
 * @returns the tool definition.
 */
function addMemberTool(runtime: SwarmRuntime): ToolDefinition {
  return {
    name: 'swarm_add_member',
    description:
      'Add a named member to the current swarm and start its first turn. The member runs in its own subagent session '
      + 'with a clean context, so its brief must carry everything it needs. Only the swarm coordinator may add members.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: ['name', 'brief'],
      properties: {
        name: {
          type: 'string',
          description: `Board name, used by @mentions: 1-32 characters of lowercase letters, digits or "-", starting with a letter (a name is lowercased before it is checked). Reserved: ${RESERVED_NAMES.join(', ')}.`,
        },
        role: {
          type: 'string',
          enum: ['worker', 'verifier', 'monitor'],
          description: 'worker carries out the piece; verifier reads the work and runs the checks; monitor stays idle until the board goes quiet. Defaults to worker.',
        },
        brief: {
          type: 'string',
          description: 'What this member owns, what it must not touch, and what done means. It starts with no memory of this conversation.',
        },
        model: {
          type: 'string',
          description: 'Optional model id for this member, when the configured provider supports choosing one.',
        },
      },
    },
    output: textOutput,
    async execute(args, exec) {
      const agent = requireAgent(exec)
      const swarm = await requireCoordinator(runtime, agent)
      const input = asRecord(args)
      const name = requiredName(input.name)
      const role = roleOf(input.role)
      const brief = requiredText(input.brief, 'brief', runtime.config.maxBriefChars)
      const model = optionalText(input.model, 'model', 200)

      const providerIssue = providerProblem(runtime, swarm.provider)
      if (providerIssue !== undefined) throw new Error(`cannot add a member: ${providerIssue}`)

      // A name is a member only after its activation resolves, and a model that
      // asks for two members in one turn calls this tool twice before either
      // resolves. The reservation makes the second call see the first one, so
      // the name check and the member limit cannot both be passed twice.
      const pending = pendingNamesOf(swarm)
      if (pending.has(name)) throw new Error(`@${name} is already being added right now; wait for it to start`)
      if (swarm.members.has(name)) {
        throw new Error(`@${name} is already a member of this swarm; pick another name`)
      }
      // The limit is checked before the reservation, so a burst of calls is
      // refused in arrival order: reserving first would let a later call win
      // and refuse a caller that was inside the limit when it arrived.
      const live = liveMembers(swarm)
      if (live.length + pending.size >= runtime.config.maxMembers) {
        throw new Error(
          `this swarm already has ${live.length + pending.size} members running or starting (maxMembers); `
          + 'remove one or wait for a start to finish before adding another',
        )
      }
      pending.add(name)
      try {
        if ((await takenNames(runtime, swarm)).has(name)) {
          throw new Error(
            `@${name} is already carried by a subagent in this conversation's tree, such as a member of an earlier swarm here. `
            + 'That catalog is append-only, so removing a member never frees its name; use a different name.',
          )
        }
        const capacity = capacityOf(runtime, agent)
        if (capacity !== undefined && capacity.running >= capacity.limit) {
          throw new Error(`every subagent slot is busy (${capacity.running}/${capacity.limit}); wait for a member to settle before adding another`)
        }

        const agentOptions = childAgentOptions(runtime.config, model)
        const activation = await runtime.ctx.subagents.startActivation({
          provider: swarm.provider,
          label: role,
          name,
          parent: agent,
          signal: exec.signal,
          delivery: 'parent',
          prompt: [{
            type: 'text',
            text: memberBrief({
              name,
              role,
              title: swarm.title,
              task: swarm.task,
              brief,
              roster: live.map(member => ({ name: member.name, role: member.role })),
            }),
          }],
          ...(agentOptions === undefined ? {} : { agentOptions }),
          ...(runtime.config.agentPreset === undefined ? {} : { agentPreset: runtime.config.agentPreset }),
        })

        const member = {
          name,
          role,
          sessionId: activation.childId,
          brief,
          createdAt: runtime.store.now(),
          state: 'running' as const,
          run: activation,
        }
        runtime.store.addMember(swarm, member)
        // The member is in the swarm now, so its reservation has done its job:
        // holding it through the save below would count this join twice in the
        // `live + pending` limit while the file is being written.
        pending.delete(name)
        runtime.store.append(swarm, {
          from: 'swarm',
          to: [],
          text: `@${name} joined as ${role}`,
          time: runtime.store.now(),
          notice: true,
        })
        await persistSwarm(runtime, swarm)

        const settle = (stopReason: string): void => {
          const current = swarm.members.get(name)
          if (current === undefined || current.state === 'killed') return
          current.state = 'waiting'
          runtime.store.append(swarm, {
            from: 'swarm',
            to: [],
            text: `@${name} settled (${stopReason})`,
            time: runtime.store.now(),
            notice: true,
          })
          // This runs after the tool returned, so the save cannot be awaited here.
          void persistSwarm(runtime, swarm)
        }
        void activation.result.then(
          result => settle(result.stopReason),
          (error: unknown) => settle(`error: ${errorText(error)}`),
        )

        return `Started @${name} as ${role}. Its first turn is running; you get its completion notice when it settles.`
      } finally {
        pending.delete(name)
      }
    },
  }
}

/**
 * `swarm_post`: speak on the shared board.
 * @param runtime - services, store, and configuration.
 * @returns the tool definition.
 */
function postTool(runtime: SwarmRuntime): ToolDefinition {
  return {
    name: 'swarm_post',
    description:
      'Post one message to the shared board. Every member named in `to` or mentioned as `@name` in the text is woken with '
      + 'the post; `@all` reaches the coordinator and every live member. A post without recipients stays on the board for '
      + '`swarm_read` and wakes nobody. The result reports which recipients accepted the post and which did not.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: ['text'],
      properties: {
        text: {
          type: 'string',
          description: 'The message. Keep it to what the recipients need; use `@name` mentions for hand-offs, questions, and reports.',
        },
        to: {
          type: 'array',
          items: { type: 'string' },
          description: 'Recipients in addition to the mentions in `text`: member names, `lead`, or a group (`all`, `workers`, `verifiers`, `monitors`).',
        },
      },
    },
    output: textOutput,
    async execute(args, exec) {
      const agent = requireAgent(exec)
      const { swarm, name: from } = await requireMemberSwarm(runtime, agent)
      const input = asRecord(args)
      const text = requiredText(input.text, 'text', runtime.config.maxPostChars)
      const explicit = optionalStringList(input.to, 'to')

      const resolution = resolveRecipients({
        members: [...swarm.members.values()],
        text,
        ...(explicit === undefined ? {} : { explicit }),
      })
      const post = runtime.store.append(swarm, {
        from,
        to: resolution.to,
        text,
        time: runtime.store.now(),
      })
      const delivery = await deliver(runtime, swarm, post, agent, exec.signal)
      const stored = runtime.store.setDelivery(swarm, post, delivery)
      await persistSwarm(runtime, swarm)
      return describeDelivery(stored, resolution)
    },
  }
}

/**
 * `swarm_read`: read the board, oldest first.
 * @param runtime - services, store, and configuration.
 * @returns the tool definition.
 */
function readTool(runtime: SwarmRuntime): ToolDefinition {
  return {
    name: 'swarm_read',
    description:
      'Read the shared board. Returns the newest posts this swarm still holds, oldest first, filtered by sequence, '
      + 'sender, or recipient. The header reports the window the board holds and what the board limit dropped; the page '
      + 'is bounded by the configured read budget as well as `limit`.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        since: {
          type: 'integer',
          description: 'Only posts with a higher sequence number than this (0 or more); omit for the whole board.',
        },
        limit: {
          type: 'integer',
          description: 'Newest posts to return, 1-100. Defaults to 40.',
        },
        mentioning: {
          type: 'string',
          description: 'Only posts this participant sent or received: a member name, or `lead`.',
        },
      },
    },
    output: textOutput,
    async execute(args, exec) {
      const { swarm } = await requireMemberSwarm(runtime, requireAgent(exec))
      const input = asRecord(args)
      const since = optionalInteger(input.since, 'since') ?? 0
      if (since < 0) throw new Error('since must be 0 or more')
      const requestedLimit = optionalInteger(input.limit, 'limit') ?? 40
      // `slice(-0)` is `slice(0)` and `slice(5)` after a negative limit would
      // skip the oldest posts, so a non-positive limit must not reach the slice.
      if (requestedLimit < 1) throw new Error('limit must be 1 or more')
      const limit = Math.min(requestedLimit, 100)
      const mentioning = mentioningOf(input.mentioning)
      const matching = swarm.posts.filter((post) => {
        if (post.seq <= since) return false
        if (mentioning === undefined) return true
        return post.from === mentioning || post.to.includes(mentioning)
      })
      const span = runtime.store.span(swarm)
      const page = {
        written: span.written,
        heldFirst: span.first,
        heldLast: span.last,
        dropped: span.dropped,
        afterSeq: since,
        maxChars: runtime.config.maxPostChars,
      }
      const fitted = fitPage(matching.slice(-limit), {
        page,
        maxReadChars: runtime.config.maxReadChars,
      })
      return formatBoard(fitted.posts, { ...page, budgetTrimmed: fitted.budgetTrimmed })
    },
  }
}

/**
 * `swarm_status`: membership activity and board position.
 * @param runtime - services, store, and configuration.
 * @returns the tool definition.
 */
function statusTool(runtime: SwarmRuntime): ToolDefinition {
  return {
    name: 'swarm_status',
    description:
      'Show the current swarm: its title and task, every member with role and activity, any catalog branch that could '
      + 'not be read, and the newest board post.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {},
    },
    output: textOutput,
    async execute(args, exec) {
      const { swarm } = await requireMemberSwarm(runtime, requireAgent(exec))
      void args
      return formatStatus(swarm, await memberActivity(runtime, swarm))
    },
  }
}

/**
 * `swarm_kill_member`: remove one member for good.
 * @param runtime - services, store, and configuration.
 * @returns the tool definition.
 */
function removeTool(runtime: SwarmRuntime): ToolDefinition {
  return {
    name: 'swarm_kill_member',
    description:
      'Remove a member from the swarm permanently: its cancel signal is issued and its activation is released when that '
      + 'succeeds, and later mentions of it fail. The result reports each step, so a session that did not stop is never '
      + 'reported as stopped. Only the coordinator may remove members. Remove a member only after it has landed its work.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: ['name'],
      properties: {
        name: {
          type: 'string',
          description: 'The member to remove.',
        },
        reason: {
          type: 'string',
          description: 'Optional short reason recorded on the board.',
        },
      },
    },
    output: textOutput,
    async execute(args, exec) {
      const agent = requireAgent(exec)
      const swarm = await requireCoordinator(runtime, agent)
      const input = asRecord(args)
      const name = requiredName(input.name)
      const reason = optionalText(input.reason, 'reason', 200)
      const member = swarm.members.get(name)
      if (member === undefined) throw new Error(`@${name} is not a member of this swarm`)
      if (member.state === 'killed') {
        return `@${name} was already removed. Its name stays taken in the subagent catalog; use a different name for replacement work.`
      }

      const outcome = await stopMember(runtime, swarm, member, { kind: 'ancestor', agent })
      runtime.store.append(swarm, {
        from: 'swarm',
        to: [],
        text: `@${name} was removed${reason === undefined ? '' : ` (${reason})`}`,
        time: runtime.store.now(),
        notice: true,
      })
      await persistSwarm(runtime, swarm)
      return describeRemoval(outcome)
    },
  }
}

/**
 * Describe one removal from what each step reported.
 * @param outcome - the steps' outcomes.
 * @returns the tool result text.
 */
function describeRemoval(outcome: StopOutcome): string {
  const before = outcome.was === 'running'
    ? 'It was running a turn, so the cancel signal was issued.'
    : outcome.was === 'inactive'
      ? 'It was idle, so no turn needed cancelling.'
      : 'Its activity could not be read, so whether a turn was running is unknown.'
  const tail = 'It can no longer use swarm tools, mentions of it fail, and its name stays taken in the subagent catalog: use a different name for replacement work.'
  if (outcome.interrupted && outcome.released) {
    return `Removed @${outcome.name}. ${before} Its session is released. ${tail}`
  }
  if (outcome.interrupted && outcome.idleWithoutActivation) {
    return `Removed @${outcome.name}. ${before} It has no activation left to release, and the catalog reports it idle, so it is no longer running. ${tail}`
  }
  return `Removed @${outcome.name} from the board, but I cannot confirm its session stopped: ${outcome.failures.join('; ')}. Its session may still be running. ${before} ${tail}`
}

/**
 * Deliver one post to the members it addresses.
 * @param runtime - services, store, and configuration.
 * @param swarm - the swarm the post belongs to.
 * @param post - the stored post.
 * @param sender - the agent that wrote it.
 * @param signal - caller cancellation, forwarded to each send.
 * @returns one outcome per recipient, in resolution order.
 */
async function deliver(
  runtime: SwarmRuntime,
  swarm: Swarm,
  post: BoardPost,
  sender: Parameters<SwarmRuntime['ctx']['subagents']['sendMessage']>[0],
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
 * Describe one stored post for its author, including what delivery reached.
 * @param post - the stored post.
 * @param resolution - the recipient resolution that produced the addresses.
 * @returns the tool result text.
 */
function describeDelivery(post: BoardPost, resolution: RecipientResolution): string {
  const { delivered, failed } = summarizeDelivery(post.delivery)
  const parts = [`Posted #${post.seq}.`]
  if (delivered.length > 0) {
    parts.push(`Delivered to ${delivered.map(name => `@${name}`).join(', ')}.`)
  } else if (post.to.length === 0) {
    parts.push('No recipients: the post stays on the board for `swarm_read`.')
  } else if (failed.length === 0) {
    parts.push('No member was woken: the post addressed only its sender.')
  }
  if (failed.length > 0) {
    parts.push(
      `Not delivered: ${failed.map(entry => `${entry.names.map(name => `@${name}`).join(', ')} (${entry.reason})`).join('; ')}.`,
    )
  }
  if (resolution.unknown.length > 0) parts.push(`No member named ${resolution.unknown.map(name => `@${name}`).join(', ')}.`)
  if (resolution.killed.length > 0) {
    parts.push(`Already removed, so mentions of ${resolution.killed.map(name => `@${name}`).join(', ')} fail.`)
  }
  return parts.join(' ')
}

/**
 * Keep the newest posts that fit one read.
 *
 * `limit` alone cannot bound a result: a page of maximum-length posts would
 * return the whole board, and a post's rendered delivery note is part of what
 * the caller receives. The budget therefore counts the exact rendered lines
 * plus the header, is spent newest first, and always keeps at least one post so
 * a single oversized post is still readable.
 * @param posts - the selected posts, oldest first.
 * @param input - the page the header describes and the configured read budget.
 * @returns the kept posts, oldest first, and whether the budget cut the page.
 */
function fitPage(
  posts: readonly BoardPost[],
  input: {
    readonly page: Omit<BoardPage, 'budgetTrimmed'>
    readonly maxReadChars: number
  },
): { readonly posts: BoardPost[]; readonly budgetTrimmed: boolean } {
  if (posts.length === 0) return { posts: [], budgetTrimmed: false }
  // Line lengths include the trailing newline; the header is measured with the
  // trim flag on, so the check never undercounts the final result.
  const lines = posts.map(post => formatPost(post, input.page.maxChars).length + 1)
  const suffix = new Array<number>(posts.length + 1).fill(0)
  for (let index = posts.length - 1; index >= 0; index -= 1) {
    suffix[index] = (suffix[index + 1] ?? 0) + (lines[index] ?? 0)
  }
  let keep = posts.length
  const fits = (count: number): boolean => boardHeader(count, { ...input.page, budgetTrimmed: true }).length
    + (suffix[posts.length - count] ?? 0) <= input.maxReadChars
  while (keep > 1 && !fits(keep)) keep -= 1
  return {
    posts: posts.slice(posts.length - keep),
    // The single kept post can still exceed the budget on its own (framing and
    // a delivery note), and that page still has to say the budget was reached.
    budgetTrimmed: keep < posts.length || !fits(keep),
  }
}

/**
 * Read the swarm's subagent capacity, when the runtime can report it.
 * @param runtime - services, store, and configuration.
 * @param agent - the coordinator.
 * @returns occupied slots and the limit, or undefined when unavailable.
 */
function capacityOf(
  runtime: SwarmRuntime,
  agent: Parameters<SwarmRuntime['ctx']['subagents']['capacityOf']>[0],
): { readonly running: number; readonly limit: number } | undefined {
  try {
    return runtime.ctx.subagents.capacityOf(agent)
  } catch (error) {
    logWarn(runtime, 'could not read subagent capacity', error)
    return undefined
  }
}

/**
 * Names already carried by the coordinator's direct children.
 *
 * A child outlives this plugin's membership index, so a name an earlier swarm
 * of the same conversation used stays reserved in the subagent catalog even
 * after the swarm closed. The catalog is append-only, so a removed name is
 * never freed. Only direct children count: the runtime scopes name uniqueness
 * per creator, so a grandchild's name does not collide with a member's.
 * @param runtime - services, store, and configuration.
 * @param swarm - the swarm the new member joins.
 * @returns the names held by the coordinator's direct children.
 */
async function takenNames(runtime: SwarmRuntime, swarm: Swarm): Promise<ReadonlySet<string>> {
  const names = new Set<string>()
  try {
    const rows = await runtime.ctx.subagents.listDescendants(asSessionId(swarm.coordinatorId))
    for (const row of rows) {
      if (row.kind !== 'child' || row.depth !== 1) continue
      const name = rowName(row)
      if (name !== undefined) names.add(name)
    }
  } catch (error) {
    logWarn(runtime, 'could not read subagent names', error)
  }
  return names
}

/**
 * Build the member route overrides, when the deployment configured any.
 * @param config - resolved configuration.
 * @param model - a per-call model id, when the coordinator chose one.
 * @returns the agent options, or undefined when nothing overrides the inherited route.
 */
function childAgentOptions(config: ResolvedConfig, model?: string): AgentOptions | undefined {
  const selected = model ?? config.childModel
  const options: AgentOptions = {
    ...(selected === undefined ? {} : { model: selected }),
    ...(config.childReasoningEffort === undefined
      ? {}
      : { reasoningEffort: config.childReasoningEffort as ReasoningEffortId }),
    ...(config.childMaxTokens === undefined ? {} : { maxTokens: config.childMaxTokens }),
  }
  return Object.keys(options).length === 0 ? undefined : options
}

/**
 * Read one required argument object.
 * @param args - the model-supplied arguments.
 * @returns the arguments as a mapping.
 */
function asRecord(args: unknown): Record<string, unknown> {
  if (typeof args !== 'object' || args === null || Array.isArray(args)) {
    throw new Error('arguments must be an object')
  }
  return args as Record<string, unknown>
}

/**
 * Read and validate a required non-empty string argument.
 * @param value - the supplied value.
 * @param key - the parameter name, for the error.
 * @param max - longest accepted value.
 * @returns the trimmed value.
 */
function requiredText(value: unknown, key: string, max: number): string {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new Error(`${key} must be a non-empty string`)
  }
  if (value.length > max) throw new Error(`${key} is longer than ${max} characters`)
  return value.trim()
}

/**
 * Read an optional non-empty string argument.
 * @param value - the supplied value.
 * @param key - the parameter name, for the error.
 * @param max - longest accepted value.
 * @returns the trimmed value, or undefined when omitted.
 */
function optionalText(value: unknown, key: string, max: number): string | undefined {
  if (value === undefined || value === null) return undefined
  return requiredText(value, key, max)
}

/**
 * Read the `mentioning` filter as the board name it names.
 *
 * The filter matches a sender and the recipients a post lists, which are
 * lowercased board names; a model that writes `@Lead` or `coordinator` means
 * the same participant as `lead`. A bare `@` filters nothing.
 * @param value - the supplied value.
 * @returns the board name, or undefined when no filter was asked for.
 */
function mentioningOf(value: unknown): string | undefined {
  if (value === undefined || value === null) return undefined
  if (typeof value !== 'string') throw new Error('mentioning must be a string')
  if (value.length > 64) throw new Error('mentioning is longer than 64 characters')
  const name = value.trim().replace(/^@/, '').trim().toLowerCase()
  if (name === '') return undefined
  return name === 'coordinator' ? COORDINATOR_NAME : name
}

/**
 * Read an optional integer argument.
 * @param value - the supplied value.
 * @param key - the parameter name, for the error.
 * @returns the integer, or undefined when omitted.
 */
function optionalInteger(value: unknown, key: string): number | undefined {
  if (value === undefined || value === null) return undefined
  if (typeof value !== 'number' || !Number.isInteger(value)) {
    throw new Error(`${key} must be an integer`)
  }
  return value
}

/**
 * Read an optional list of non-empty strings.
 * @param value - the supplied value.
 * @param key - the parameter name, for the error.
 * @returns the entries, or undefined when omitted.
 */
function optionalStringList(value: unknown, key: string): string[] | undefined {
  if (value === undefined || value === null) return undefined
  if (!Array.isArray(value)) throw new Error(`${key} must be an array of strings`)
  return value.map((entry) => {
    if (typeof entry !== 'string') throw new Error(`${key} must be an array of strings`)
    return entry
  })
}

/**
 * Read and validate one member name.
 * @param value - the supplied value.
 * @returns the normalized name.
 */
function requiredName(value: unknown): string {
  if (typeof value !== 'string') throw new Error('name must be a string')
  const name = value.trim().replace(/^@/, '').toLowerCase()
  const problem = memberNameProblem(name)
  if (problem !== undefined) throw new Error(`name: ${problem}`)
  return name
}

/**
 * Read one member role.
 * @param value - the supplied value.
 * @returns the role; `worker` when omitted.
 */
function roleOf(value: unknown): MemberRole {
  if (value === undefined || value === null) return 'worker'
  if (value === 'worker' || value === 'verifier' || value === 'monitor') return value
  throw new Error('role must be worker, verifier, or monitor')
}
