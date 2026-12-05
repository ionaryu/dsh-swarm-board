/**
 * The model-facing swarm surface: one tool to add a member, one to speak on the
 * board, and three to read state, inspect it, and remove a member.
 *
 * Every tool reads the calling session's swarm, so the coordinator and its
 * members use the same definitions. Mentions are the only delivery path: a
 * post wakes the members it names and stays on the board for everyone else.
 * @module dsh-swarm-board/tools
 */

import type { ToolDefinition } from '@deepseek-ai/dsh-tools'
import { wakeAuditor } from './audit.ts'
import {
  BASIS_MAX_CHARS,
  applyVerdict,
  closeAssignment,
  markSpawned,
  planStatusLine,
  submitPlan,
  takeAssignment,
  type PlanDraft,
} from './gate.ts'
import { deliverPost } from './deliver.ts'
import {
  COORDINATOR_NAME,
  memberNameProblem,
  RESERVED_NAMES,
  resolveRecipients,
  type RecipientResolution,
} from './mentions.ts'
import { startMember, takenNames } from './member.ts'
import {
  boardHeader,
  formatBoard,
  formatPost,
  formatStatus,
  summarizeDelivery,
  type BoardPage,
} from './prompt.ts'
import {
  auditorOf,
  liveMembers,
  logWarn,
  memberActivity,
  providerProblem,
  persistSwarm,
  requireAgent,
  requireCoordinator,
  requireMemberSwarm,
  stopMember,
  type StopOutcome,
  type SwarmRuntime,
} from './runtime.ts'
import type { BoardPost, MemberRole, Swarm } from './types.ts'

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
    planTool(runtime),
    verdictTool(runtime),
    postTool(runtime),
    readTool(runtime),
    statusTool(runtime),
    removeTool(runtime),
  ]
}

/**
 * `swarm_plan`: submit the exact split for the auditor's approval.
 * @param runtime - services, store, and configuration.
 * @returns the tool definition.
 */
function planTool(runtime: SwarmRuntime): ToolDefinition {
  return {
    name: 'swarm_plan',
    description:
      'Submit the swarm\'s split for approval. Each assignment carries the exact brief its member will start with, '
      + 'so approving the plan approves that text. The runtime posts the plan, wakes the auditor, and returns at once: '
      + 'end your turn and the verdict wakes you. Only the coordinator may submit a plan. Requires the plan gate.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: ['assignments', 'basis'],
      properties: {
        assignments: {
          type: 'array',
          description: 'One entry per member to start. At most maxMembers - 1 (the auditor takes one slot).',
          items: {
            type: 'object',
            additionalProperties: false,
            required: ['id', 'name', 'role', 'brief'],
            properties: {
              id: {
                type: 'string',
                description: 'Plan-local id (`a1`, `a2`, ...), reused when this entry is revised.',
              },
              name: {
                type: 'string',
                description: `Board name for the member. Lowercase letters, digits and "-", starting with a letter; reserved: ${RESERVED_NAMES.join(', ')}.`,
              },
              role: {
                type: 'string',
                enum: ['worker', 'verifier', 'monitor'],
                description: 'worker carries out the piece; verifier reads the work and runs the checks; monitor stays idle until the board goes quiet.',
              },
              brief: {
                type: 'string',
                description: 'What this member owns, what it must not touch, and what done means. This is the approved text.',
              },
            },
          },
        },
        basis: {
          type: 'string',
          description: 'The part of the user\'s request this plan serves, quoted from the request.',
        },
      },
    },
    output: textOutput,
    async execute(args, exec) {
      const agent = requireAgent(exec)
      const swarm = await requireCoordinator(runtime, agent)
      if (runtime.config.gate !== 'plan') {
        throw new Error('the plan gate is off; add members directly with swarm_add_member')
      }
      const draft = readPlanDraft(asRecord(args), runtime)
      return (await submitPlan(runtime, swarm, agent, draft, exec.signal)).text
    },
  }
}

/**
 * `swarm_verdict`: answer one submitted plan.
 * @param runtime - services, store, and configuration.
 * @returns the tool definition.
 */
function verdictTool(runtime: SwarmRuntime): ToolDefinition {
  return {
    name: 'swarm_verdict',
    description:
      'Answer the plan the runtime handed you. `pass` approves the briefs as written and frees the coordinator to '
      + 'start them; `object` refuses until the plan is revised. Give the user words the verdict rests on: an objection '
      + 'without them is refused. Only the auditor may answer a plan.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: ['plan', 'verdict', 'basis'],
      properties: {
        plan: {
          type: 'integer',
          description: 'The plan id you are answering, as the wake named it.',
        },
        verdict: {
          type: 'string',
          enum: ['pass', 'object'],
          description: 'pass approves the plan; object refuses it until it is revised.',
        },
        basis: {
          type: 'string',
          description: 'The user words this verdict rests on, quoted from the request. Required for pass and object alike.',
        },
        reason: {
          type: 'string',
          description: 'For object: what in the plan diverges from the request.',
        },
        fix: {
          type: 'string',
          description: 'For object: the smallest correction that would make the plan serve the request.',
        },
      },
    },
    output: textOutput,
    async execute(args, exec) {
      const agent = requireAgent(exec)
      const { swarm, name } = await requireMemberSwarm(runtime, agent)
      const member = swarm.members.get(name)
      if (member?.role !== 'auditor') {
        throw new Error('AUDITOR_ONLY: only the auditor answers a plan')
      }
      if (runtime.config.gate !== 'plan') {
        throw new Error('the plan gate is off; there is no plan to answer')
      }
      const input = asRecord(args)
      const planId = requiredInteger(input.plan, 'plan')
      const verdict = input.verdict === 'pass' || input.verdict === 'object'
        ? input.verdict
        : (() => { throw new Error('verdict must be pass or object') })()
      return applyVerdict(runtime, swarm, agent, {
        planId,
        verdict,
        // An empty basis is refused by the gate with its own code, so the
        // auditor sees BASIS_REQUIRED rather than a generic argument error.
        basis: typeof input.basis === 'string' ? input.basis.slice(0, BASIS_MAX_CHARS) : '',
        ...(optionalText(input.reason, 'reason', 1_000) === undefined
          ? {}
          : { reason: optionalText(input.reason, 'reason', 1_000) as string }),
        ...(optionalText(input.fix, 'fix', 1_000) === undefined
          ? {}
          : { fix: optionalText(input.fix, 'fix', 1_000) as string }),
      }, exec.signal)
    },
  }
}

/**
 * `swarm_add_member`: start one named member inside the current swarm.
 * @param runtime - services, store, and configuration.
 * @returns the tool definition.
 */
function addMemberTool(runtime: SwarmRuntime): ToolDefinition {
  const gated = runtime.config.gate === 'plan'
  return {
    name: 'swarm_add_member',
    description:
      (gated
        ? 'Start one member from an approved plan. Pass the plan id and assignment id; the runtime starts the member '
          + 'with the exact brief the auditor approved, so no new brief can be written here. Only a plan the auditor '
          + 'passed is usable, and each assignment starts once.'
        : 'Add a named member to the current swarm and start its first turn. The member runs in its own subagent session '
          + 'with a clean context, so its brief must carry everything it needs. Only the swarm coordinator may add members. '
          + 'A swarm keeps at most one auditor, and the runtime may already have started it.'),
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: gated ? ['planId', 'assignmentId'] : ['name', 'brief'],
      properties: gated
        ? {
            planId: {
              type: 'integer',
              description: 'The approved plan the assignment belongs to.',
            },
            assignmentId: {
              type: 'string',
              description: 'One assignment id from that plan (`a1`, `a2`, ...). It starts once; a closed assignment needs a new plan.',
            },
            model: {
              type: 'string',
              description: 'Optional model id for this member, when the configured provider supports choosing one.',
            },
          }
        : {
            name: {
              type: 'string',
              description: `Board name, used by @mentions: 1-32 characters of lowercase letters, digits or "-", starting with a letter (a name is lowercased before it is checked). Reserved: ${RESERVED_NAMES.join(', ')}.`,
            },
            role: {
              type: 'string',
              enum: ['worker', 'verifier', 'monitor', 'auditor'],
              description: 'worker carries out the piece; verifier reads the work and runs the checks; monitor stays idle until the board goes quiet; auditor compares the split with the user\'s request and reports drift, at most one. Defaults to worker.',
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
      const model = optionalText(input.model, 'model', 200)
      const spec = gated ? plannedSpec(swarm, input) : freeSpec(input, runtime)
      const { name, role, brief } = spec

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
      // One auditor per swarm: a second one would judge the same split twice and
      // spend a member slot the work needs. A removed auditor frees the role,
      // not its name, so replacement work still takes a new name.
      if (role === 'auditor' && auditorOf(swarm) !== undefined) {
        throw new Error(
          'this swarm already has an auditor; one auditor reports on the coordinator, and its verdicts are on the board',
        )
      }
      // The limit is checked before the reservation, so a burst of calls is
      // refused in arrival order: reserving first would let a later call win
      // and refuse a caller that was inside the limit when it arrived.
      //
      // A name stops being a reservation the moment its member is recorded, and
      // that happens before the join is saved. Counting a reservation whose
      // member already exists would charge one join to the limit twice and
      // refuse an add that fits while the file is being written.
      const live = liveMembers(swarm)
      const starting = [...pending].filter(pendingName => !swarm.members.has(pendingName))
      if (live.length + starting.length >= runtime.config.maxMembers) {
        throw new Error(
          `this swarm already has ${live.length + starting.length} members running or starting (maxMembers); `
          + 'remove one or wait for a start to finish before adding another',
        )
      }
      pending.add(name)
      try {
        if ((await takenNames(runtime, swarm.coordinatorId)).has(name)) {
          throw new Error(
            `@${name} is already carried by a subagent in this conversation's tree, such as a member of an earlier swarm here. `
            + 'That catalog is append-only, so removing a member never frees its name; use a different name.',
          )
        }
        const capacity = capacityOf(runtime, agent)
        if (capacity !== undefined && capacity.running >= capacity.limit) {
          throw new Error(`every subagent slot is busy (${capacity.running}/${capacity.limit}); wait for a member to settle before adding another`)
        }

        const member = await startMember(runtime, {
          swarm,
          coordinator: agent,
          name,
          role,
          brief,
          signal: exec.signal,
          ...(model === undefined ? {} : { model }),
        })
        if (spec.assignmentId !== undefined) markSpawned(swarm, spec.assignmentId)
        // The member is in the swarm now, and the limit above no longer counts
        // this name as a reservation; the delete only keeps the set tidy.
        pending.delete(name)
        // The auditor judges each assignment as it is announced, and this post
        // is the only path that reaches it without the coordinator asking.
        await wakeAuditor(runtime, swarm, member, agent, exec.signal)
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
          description: 'Recipients in addition to the mentions in `text`: member names, `lead`, or a group (`all`, `workers`, `verifiers`, `monitors`, `auditors`).',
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
      const delivery = await deliverPost(runtime, swarm, post, agent, exec.signal)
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
      const report = await memberActivity(runtime, swarm)
      const plan = planStatusLine(swarm)
      return formatStatus(swarm, plan === undefined ? report : { ...report, plan })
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
      if (runtime.config.gate === 'plan' && runtime.config.rejectAuditorRemoval && member.role === 'auditor') {
        throw new Error(
          'AUDITOR_PROTECTED: the auditor leaves only with `/swarm stop`, because the plan gate rests on it',
        )
      }

      const outcome = await stopMember(runtime, swarm, member, { kind: 'ancestor', agent })
      closeAssignment(swarm, name)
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

/** The member one add starts, resolved from a plan or from the arguments. */
interface MemberSpec {
  readonly name: string
  readonly role: MemberRole
  readonly brief: string
  /** Set when the member comes from an approved plan. */
  readonly assignmentId?: string
}

/**
 * Read the member an approved assignment starts.
 * @param swarm - the swarm the plan governs.
 * @param input - the tool arguments.
 * @returns the name, role and brief the auditor approved.
 * @throws when the plan or assignment is not usable.
 */
function plannedSpec(swarm: Swarm, input: Record<string, unknown>): MemberSpec {
  const planId = requiredInteger(input.planId, 'planId')
  const assignmentId = requiredText(input.assignmentId, 'assignmentId', 32)
  const assignment = takeAssignment(swarm, planId, assignmentId)
  return {
    name: assignment.name,
    role: assignment.role,
    brief: assignment.brief,
    assignmentId: assignment.id,
  }
}

/**
 * Read the member an ungated add starts.
 * @param input - the tool arguments.
 * @param runtime - services, store, and configuration.
 * @returns the name, role and brief the caller supplied.
 */
function freeSpec(input: Record<string, unknown>, runtime: SwarmRuntime): MemberSpec {
  return {
    name: requiredName(input.name),
    role: roleOf(input.role),
    brief: requiredText(input.brief, 'brief', runtime.config.maxBriefChars),
  }
}

/**
 * Read one submitted plan from the tool arguments.
 * @param input - the tool arguments.
 * @param runtime - services, store, and configuration.
 * @returns the draft, with one entry per assignment.
 */
function readPlanDraft(input: Record<string, unknown>, runtime: SwarmRuntime): PlanDraft {
  const raw = input.assignments
  if (!Array.isArray(raw) || raw.length === 0) throw new Error('assignments must be a non-empty array')
  const assignments = raw.map((entry, index) => {
    if (typeof entry !== 'object' || entry === null || Array.isArray(entry)) {
      throw new Error(`assignments[${index}] must be an object`)
    }
    const row = entry as Record<string, unknown>
    return {
      id: requiredText(row.id, `assignments[${index}].id`, 32).toLowerCase(),
      name: requiredName(row.name),
      role: roleOf(row.role),
      brief: requiredText(row.brief, `assignments[${index}].brief`, runtime.config.maxBriefChars),
    }
  })
  return { assignments, basis: requiredText(input.basis, 'basis', BASIS_MAX_CHARS) }
}

/**
 * Read one required integer argument.
 * @param value - the supplied value.
 * @param key - the parameter name, for the error.
 * @returns the integer.
 */
function requiredInteger(value: unknown, key: string): number {
  const parsed = optionalInteger(value, key)
  if (parsed === undefined) throw new Error(`${key} must be an integer`)
  return parsed
}

/**
 * Read one member role.
 * @param value - the supplied value.
 * @returns the role; `worker` when omitted.
 */
function roleOf(value: unknown): MemberRole {
  if (value === undefined || value === null) return 'worker'
  if (value === 'worker' || value === 'verifier' || value === 'monitor' || value === 'auditor') return value
  throw new Error('role must be worker, verifier, monitor, or auditor')
}
