/**
 * The model-facing swarm surface: one tool to add a member, one to speak on the
 * board, and three to read state, inspect it, and remove a member.
 *
 * Every tool reads the calling session's swarm, so the coordinator and its
 * members use the same definitions. Mentions are the only delivery path: a
 * post wakes the members it names and stays on the board for everyone else.
 * @module dsh-swarm/tools
 */

import type { AgentOptions } from '@deepseek-ai/dsh-agent'
import type { ReasoningEffortId } from '@deepseek-ai/dsh-llm'
import type { ToolDefinition } from '@deepseek-ai/dsh-tools'
import type { ResolvedConfig } from './config.ts'
import { COORDINATOR_NAME, memberNameProblem, resolveRecipients } from './mentions.ts'
import {
  clip,
  formatBoard,
  formatPost,
  formatStatus,
  memberBrief,
} from './prompt.ts'
import {
  asSessionId,
  errorText,
  liveMembers,
  logWarn,
  memberActivity,
  requireAgent,
  requireCoordinator,
  requireMemberSwarm,
  type SwarmRuntime,
} from './runtime.ts'
import type { BoardPost, MemberRole, Swarm, SwarmMember } from './types.ts'

/** The text-only result definition every swarm tool shares. */
const textOutput: ToolDefinition['output'] = {
  schema: { type: 'string' },
  render: (_args, value) => [
    { type: 'text', text: typeof value === 'string' ? value : JSON.stringify(value) },
  ],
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
          description: 'Board name, used by @mentions: lowercase, starts with a letter, then letters, digits, "-" or "_", at most 24 characters. `lead`, `all`, and the group names are reserved.',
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
      const swarm = requireCoordinator(runtime, agent)
      const input = asRecord(args)
      const name = requiredName(input.name)
      const role = roleOf(input.role)
      const brief = requiredText(input.brief, 'brief', runtime.config.maxBriefChars)
      const model = optionalText(input.model, 'model', 200)

      if (swarm.members.has(name)) {
        throw new Error(`@${name} is already a member of this swarm; pick another name`)
      }
      if ((await takenNames(runtime, swarm)).has(name)) {
        throw new Error(
          `@${name} is already carried by a subagent in this conversation's tree, such as a member of an earlier swarm here; pick another name`,
        )
      }
      const live = liveMembers(swarm)
      if (live.length >= runtime.config.maxMembers) {
        throw new Error(`this swarm already has ${live.length} live members (maxMembers); remove one before adding another`)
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
          }),
        }],
        ...(agentOptions === undefined ? {} : { agentOptions }),
        ...(runtime.config.agentPreset === undefined ? {} : { agentPreset: runtime.config.agentPreset }),
      })

      const member: SwarmMember = {
        name,
        role,
        sessionId: activation.childId,
        brief,
        createdAt: runtime.store.now(),
        state: 'running',
        run: activation,
      }
      runtime.store.addMember(swarm, member)
      runtime.store.append(swarm, {
        from: 'swarm',
        to: [],
        text: `@${name} joined as ${role}`,
        time: runtime.store.now(),
        notice: true,
      })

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
      }
      void activation.result.then(
        result => settle(result.stopReason),
        (error: unknown) => settle(`error: ${errorText(error)}`),
      )

      return `Started @${name} as ${role}. Its first turn is running; you get its completion notice when it settles.`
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
      + '`swarm_read` and wakes nobody.',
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
      const { swarm, name: from } = requireMemberSwarm(runtime, agent)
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
      return describeDelivery(post, delivery, resolution)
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
      + 'sender, or recipient.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        since: {
          type: 'integer',
          description: 'Only posts with a higher sequence number than this; omit for the whole board.',
        },
        limit: {
          type: 'integer',
          description: 'Newest posts to return, at most 100. Defaults to 40.',
        },
        mentioning: {
          type: 'string',
          description: 'Only posts this member sent or received.',
        },
      },
    },
    output: textOutput,
    execute(args, exec) {
      const { swarm } = requireMemberSwarm(runtime, requireAgent(exec))
      const input = asRecord(args)
      const since = optionalInteger(input.since, 'since') ?? 0
      const limit = Math.min(optionalInteger(input.limit, 'limit') ?? 40, 100)
      const mentioning = optionalText(input.mentioning, 'mentioning', 64)?.replace(/^@/, '')
      const selected = swarm.posts.filter((post) => {
        if (post.seq <= since) return false
        if (mentioning === undefined) return true
        return post.from === mentioning || post.to.includes(mentioning)
      }).slice(-limit)
      const total = swarm.posts[swarm.posts.length - 1]?.seq ?? 0
      return Promise.resolve(formatBoard(selected, { total, oldestSeq: since + 1 }))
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
      'Show the current swarm: its title and task, every member with role and activity, and the newest board post.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {},
    },
    output: textOutput,
    async execute(args, exec) {
      const { swarm } = requireMemberSwarm(runtime, requireAgent(exec))
      void args
      const activity = await memberActivity(runtime, swarm)
      return formatStatus(swarm, activity)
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
      'Remove a member from the swarm permanently: its session is stopped and later mentions of it fail. Only the '
      + 'coordinator may remove members. Remove a member only after it has landed its work.',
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
      const swarm = requireCoordinator(runtime, agent)
      const input = asRecord(args)
      const name = requiredName(input.name)
      const reason = optionalText(input.reason, 'reason', 200)
      const member = swarm.members.get(name)
      if (member === undefined) throw new Error(`@${name} is not a member of this swarm`)
      if (member.state === 'killed') return `@${name} was already removed.`

      member.state = 'killed'
      try {
        runtime.ctx.subagents.interrupt(asSessionId(member.sessionId), { kind: 'ancestor', agent })
      } catch (error) {
        logWarn(runtime, `could not interrupt @${name}`, error)
      }
      try {
        await member.run?.dispose()
      } catch (error) {
        logWarn(runtime, `could not dispose @${name}`, error)
      }
      runtime.store.append(swarm, {
        from: 'swarm',
        to: [],
        text: `@${name} was removed${reason === undefined ? '' : ` (${reason})`}`,
        time: runtime.store.now(),
        notice: true,
      })
      return `Removed @${name}. Its session is stopped and further mentions fail; add a new member for that work.`
    },
  }
}

/** What one delivery attempt reached. */
interface DeliveryReport {
  readonly delivered: readonly string[]
  readonly undelivered: readonly string[]
}

/**
 * Deliver one post to the members it addresses.
 * @param runtime - services, store, and configuration.
 * @param swarm - the swarm the post belongs to.
 * @param post - the stored post.
 * @param sender - the agent that wrote it.
 * @param signal - caller cancellation, forwarded to each send.
 * @returns which recipients accepted the post and which did not.
 */
async function deliver(
  runtime: SwarmRuntime,
  swarm: Swarm,
  post: BoardPost,
  sender: Parameters<SwarmRuntime['ctx']['subagents']['sendMessage']>[0],
  signal: AbortSignal,
): Promise<DeliveryReport> {
  const delivered: string[] = []
  const undelivered: string[] = []
  for (const name of post.to) {
    if (name === post.from) continue
    const targetId = name === COORDINATOR_NAME
      ? swarm.coordinatorId
      : swarm.members.get(name)?.sessionId
    if (targetId === undefined) {
      undelivered.push(`@${name} (no session)`)
      continue
    }
    try {
      await runtime.ctx.subagents.sendMessage(
        sender,
        asSessionId(targetId),
        [{ type: 'text', text: formatPost(post) }],
        { signal },
      )
      delivered.push(name)
    } catch (error) {
      undelivered.push(`@${name} (${errorText(error)})`)
    }
  }
  return { delivered, undelivered }
}

/**
 * Describe one stored post for its author, including what delivery reached.
 * @param post - the stored post.
 * @param delivery - the delivery outcome.
 * @param resolution - the recipient resolution that produced the addresses.
 * @returns the tool result text.
 */
function describeDelivery(
  post: BoardPost,
  delivery: DeliveryReport,
  resolution: ReturnType<typeof resolveRecipients>,
): string {
  const parts = [`Posted #${post.seq}.`]
  if (delivery.delivered.length > 0) {
    parts.push(`Delivered to ${delivery.delivered.map(name => `@${name}`).join(', ')}.`)
  } else if (post.to.length === 0) {
    parts.push('No recipients: the post stays on the board for `swarm_read`.')
  }
  if (delivery.undelivered.length > 0) parts.push(`Not delivered: ${delivery.undelivered.join(', ')}.`)
  if (resolution.unknown.length > 0) parts.push(`No member named ${resolution.unknown.map(name => `@${name}`).join(', ')}.`)
  if (resolution.killed.length > 0) parts.push(`Removed and unreachable: ${resolution.killed.map(name => `@${name}`).join(', ')}.`)
  return parts.join(' ')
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
 * Names already carried by subagents under this coordinator.
 *
 * A child outlives this plugin's membership index, so a name an earlier swarm
 * of the same conversation used stays reserved in the subagent runtime even
 * after the swarm closed. Checking the catalog turns that collision into one
 * actionable message instead of the runtime's start failure.
 * @param runtime - services, store, and configuration.
 * @param swarm - the swarm the new member joins.
 * @returns the leaf names of every named child under the coordinator.
 */
async function takenNames(runtime: SwarmRuntime, swarm: Swarm): Promise<ReadonlySet<string>> {
  const names = new Set<string>()
  try {
    const rows = await runtime.ctx.subagents.listDescendants(asSessionId(swarm.coordinatorId))
    for (const row of rows) {
      if (row.kind !== 'child' || row.path === undefined) continue
      const leaf = row.path.split('/').pop()
      if (leaf !== undefined && leaf !== '') names.add(leaf)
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

/** Re-exported for the command module, which renders the same views. */
export { clip }
