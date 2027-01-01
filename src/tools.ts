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
import { deliverPost, sendDirect } from './deliver.ts'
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
  formatConceptNotice,
  formatBoard,
  formatPost,
  formatStatus,
  summarizeDelivery,
  type BoardPage,
} from './prompt.ts'
import {
  conceptProblem,
  formatTally,
  markTallied,
  missingBallots,
  normalizeConcept,
  readBallot,
  staleBallots,
  tallyOf,
  tallyRepeated,
} from './survey.ts'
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
import type { BoardPost, MemberRole, Swarm, SwarmMember } from './types.ts'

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
    voteTool(runtime),
    tallyTool(runtime),
    conceptTool(runtime),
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
      + 'so approving the plan approves that text. Give every piece its own assignment with a fresh member name; '
      + 'never bundle sequential steps or stages into one member, and never reuse an existing member\'s name. '
      + 'The runtime posts the plan, wakes the auditor, and returns at once: end your turn and the verdict wakes you. '
      + 'Only the coordinator may submit a plan. Requires the plan gate.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: ['assignments', 'basis'],
      properties: {
        assignments: {
          type: 'array',
          description: 'One entry per fresh member to start: one piece per entry, finished in that member\'s one run. At most maxMembers - 1 (the auditor takes one slot).',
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
                description: `Board name for the member. A fresh name: not an existing member and not already carried by a subagent in this conversation; new work gets a new member in a fresh context. Lowercase letters, digits and "-", starting with a letter; reserved: ${RESERVED_NAMES.join(', ')}.`,
              },
              role: {
                type: 'string',
                enum: ['worker', 'verifier', 'monitor'],
                description: 'worker carries out the piece; verifier reads the work and runs the checks; monitor stays idle until the board goes quiet.',
              },
              brief: {
                type: 'string',
                description: 'What this member owns, what it must not touch, and what done means. This is the approved text. Finishable in this one run: do not stage later work for the same member.',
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
      if (input.verdict !== 'pass' && input.verdict !== 'object') {
        throw new Error('verdict must be pass or object')
      }
      const reason = optionalText(input.reason, 'reason', 1_000)
      const fix = optionalText(input.fix, 'fix', 1_000)
      return applyVerdict(runtime, swarm, agent, {
        planId,
        verdict: input.verdict,
        // An empty basis is refused by the gate with its own code, so the
        // auditor sees BASIS_REQUIRED rather than a generic argument error.
        basis: typeof input.basis === 'string' ? input.basis.slice(0, BASIS_MAX_CHARS) : '',
        ...(reason === undefined ? {} : { reason }),
        ...(fix === undefined ? {} : { fix }),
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
          + 'passed is usable, and each assignment starts once. Each assignment is its own member in a fresh context: '
          + 'never hand a second piece or a later step to an existing member. In a survey swarm, pass the member\'s own `concept` card '
          + 'too: two live members may not share one.'
        : 'Add a named member to the current swarm and start its first turn. The member runs in its own subagent session '
          + 'with a clean context, so its brief must carry everything it needs. One member is one piece of work: new work '
          + 'gets a new member with a new name, never a follow-up to an existing member. Only the swarm coordinator may add members. '
          + 'A swarm keeps at most one auditor, and the runtime may already have started it. In a survey swarm `concept` '
          + 'is required: every member gets its own concept card, and two live members may not share one.'),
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
            concept: {
              type: 'string',
              description: 'The member\'s concept card: its lens, starting source class, prior hypothesis, falsification condition, and evaluation weighting. Required in a survey swarm; a work swarm only records it.',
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
            concept: {
              type: 'string',
              description: 'The member\'s concept card: its lens, starting source class, prior hypothesis, falsification condition, and evaluation weighting. Required in a survey swarm; a work swarm only records it.',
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
      const concept = optionalText(input.concept, 'concept', runtime.config.maxBriefChars)
      if (swarm.mode === 'survey' && concept === undefined) {
        throw new Error('concept must be a non-empty string: every member of a survey gets its own concept card')
      }
      if (concept !== undefined) {
        const problem = conceptProblem(swarm, concept)
        if (problem !== undefined) throw new Error(`concept: ${problem}`)
      }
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
          ...(concept === undefined ? {} : { concept }),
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
      + '`swarm_read` and wakes nobody. In a work swarm the coordinator cannot wake a member whose turn already settled '
      + '(the auditor is exempt): new work needs a new member in a fresh context. The result reports which recipients accepted the post and which did not.',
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
      // A work member gets one brief, once, in a fresh context. The coordinator
      // is the one who assigns work, so it is the one who must not wake a member
      // whose turn already settled: a second piece handed to the same session
      // carries all of its old context, and in a gated swarm it would also
      // bypass the plan the new work needed. Other members may still mention a
      // settled member to fix the piece it already owns.
      if (from === COORDINATOR_NAME && swarm.mode === 'work') {
        const settled = resolution.to
          .map(name => swarm.members.get(name))
          .filter((member): member is SwarmMember =>
            member !== undefined && member.role !== 'auditor' && member.state === 'waiting')
        if (settled.length > 0) {
          const names = settled.map(member => `@${member.name}`).join(', ')
          const verb = settled.length === 1 ? 'has' : 'have'
          const fresh = runtime.config.gate === 'plan'
            ? 'submit a new plan with a new assignment and fresh name, then start it with swarm_add_member'
            : 'start a fresh one with swarm_add_member under a new name'
          throw new Error(
            `${names} ${verb} already settled; the coordinator cannot wake a settled member or hand it another piece. `
            + `New work starts in a fresh member with a new name and a new context: ${fresh}. `
            + 'Another member may still mention it about the piece it already owns.',
          )
        }
      }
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
 * `swarm_vote`: cast one private ballot in a survey swarm.
 * @param runtime - services, store, and configuration.
 * @returns the tool definition.
 */
function voteTool(runtime: SwarmRuntime): ToolDefinition {
  return {
    name: 'swarm_vote',
    description:
      'Record your ballot in a survey swarm. `ranking` is your preference order over the conclusions of the other live '
      + 'members, best first: each of them exactly once, no duplicates, and never yourself. `reasons` may attach one short '
      + 'sentence to any name you ranked. A later vote replaces your earlier ballot. No member sees your ranking before the '
      + 'tally — the result reports only that yours was recorded and how many live members have voted — and the tally then '
      + 'quotes every ballot so the decision is auditable. Any live member may '
      + 'vote; the coordinator may not. Survey swarms only.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: ['ranking'],
      properties: {
        ranking: {
          type: 'array',
          items: { type: 'string' },
          description: 'The other live members, best first: each exactly once, no duplicates, and never yourself.',
        },
        reasons: {
          type: 'object',
          additionalProperties: { type: 'string' },
          description: 'Optional one-sentence reason per ranked name, at most 200 characters each, and only for names in `ranking`.',
        },
      },
    },
    output: textOutput,
    async execute(args, exec) {
      const { swarm, name } = await requireMemberSwarm(runtime, requireAgent(exec))
      if (swarm.mode !== 'survey') {
        throw new Error(
          'swarm_vote is a survey tool: this swarm divides work instead of voting, so it has no ballots to cast',
        )
      }
      if (name === COORDINATOR_NAME) {
        throw new Error(
          `the coordinator does not vote: @${name} defines the concepts and counts the ballots, and only the members decide`,
        )
      }
      const input = asRecord(args)
      const ballot = readBallot(swarm, name, { ranking: input.ranking, reasons: input.reasons })
      const replacing = swarm.ballots.has(name)
      runtime.store.recordBallot(swarm, {
        from: name,
        ranking: ballot.ranking,
        reasons: ballot.reasons,
        at: runtime.store.now(),
      })
      await persistSwarm(runtime, swarm)
      const live = liveMembers(swarm)
      const voted = live.filter(member => swarm.ballots.has(member.name)).length
      return `Ballot recorded for @${name}.${replacing ? ' It replaces the ballot you recorded earlier.' : ''} `
        + `${String(voted)} of ${String(live.length)} live members have voted.`
    },
  }
}

/**
 * `swarm_tally`: count the survey's ballots, without deciding anything else.
 * @param runtime - services, store, and configuration.
 * @returns the tool definition.
 */
function tallyTool(runtime: SwarmRuntime): ToolDefinition {
  return {
    name: 'swarm_tally',
    description:
      'Count the survey\'s ballots, deterministically and peer-only. Coordinator only, survey swarms only. Refuses while '
      + 'any live member has not voted, naming who is missing, and refuses a ballot that no longer ranks the live members '
      + 'exactly. Points: each ballot ranks the live members other than its author, and for a ballot over M candidates rank '
      + 'position r (0-based) earns M - r, so no candidate is scored by its own ballot. Returns total points per candidate, '
      + 'first-place counts, the voter count, and the full ranking with ties preserved: equal totals share a rank and are '
      + 'never broken. Also returns the dissent (which voters ranked a candidate last or never first), a unanimity alarm '
      + 'the mean order agreement under the first place, and an alarm that fires when every voter that ranked a candidate '
      + 'put it first: `collapse` when the orders agree under it, meaning the lenses produced one answer and the round is '
      + 'run again with new concept cards, and `convergence` when they differ, meaning the lenses stayed apart and shared '
      + 'a top choice, which is reported with its dissent rather than spent again. Neither is a result to report as '
      + 'agreement. The ballots themselves are returned too, so the decision is auditable. It computes and never '
      + 'recommends, re-ranks, or picks a winner, and it posts nothing. It refuses to repeat a tally over the same ballots: '
      + 'an added or replaced ballot changes that set, and `revote: true` re-counts the same one deliberately. The guard is '
      + 'per process, so a plugin reload forgets the last table and a tally then runs again.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        revote: {
          type: 'boolean',
          description: 'Count the same ballots again even though no new one arrived since the last tally. Omit it otherwise: a stale table must not be mistaken for a fresh one.',
        },
      },
    },
    output: textOutput,
    async execute(args, exec) {
      const agent = requireAgent(exec)
      const swarm = await requireCoordinator(runtime, agent)
      if (swarm.mode !== 'survey') {
        throw new Error(
          'swarm_tally is a survey tool: this swarm divides work instead of voting, so it has no ballots to count',
        )
      }
      const input = asRecord(args)
      const revote = optionalBoolean(input.revote, 'revote') ?? false
      if (liveMembers(swarm).length < 3) {
        throw new Error(
          'a tally needs at least three live members: with two, each ballot ranks the one other member and both end tied, '
          + 'so the round cannot decide anything. Add a member and wake it to vote',
        )
      }
      const missing = missingBallots(swarm)
      if (missing.length > 0) {
        throw new Error(`not every live member has voted; missing ${missing.map(name => `@${name}`).join(', ')}`)
      }
      const stale = staleBallots(swarm)
      if (stale.length > 0) {
        throw new Error(
          'these ballots no longer rank the live members exactly, so wake them to vote again: '
          + stale.map(name => `@${name}`).join(', '),
        )
      }
      if (!revote && tallyRepeated(swarm)) {
        throw new Error(
          'TALLY_REPEATED: these ballots were already counted and nothing changed since; wake a voter for a new ballot, '
          + 'or pass revote: true to count them again',
        )
      }
      const tally = tallyOf(swarm)
      markTallied(swarm)
      return formatTally(swarm, tally, runtime.config.maxPostChars)
    },
  }
}

/**
 * `swarm_concept`: replace one live member's concept card and tell it the new one.
 * @param runtime - services, store, and configuration.
 * @returns the tool definition.
 */
function conceptTool(runtime: SwarmRuntime): ToolDefinition {
  return {
    name: 'swarm_concept',
    description:
      'Replace one live member\'s concept card and wake that member with the new card, so a survey re-runs a round with '
      + 'new lenses without removing and re-creating the member. The card must be new among the live members. Coordinator '
      + 'only, survey swarms only. The member keeps its session, its board history and its place in the round; only the '
      + 'lens changes. A wake that fails is reported, and the card is recorded anyway.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: ['name', 'concept'],
      properties: {
        name: {
          type: 'string',
          description: 'The live member whose concept card changes.',
        },
        concept: {
          type: 'string',
          description: 'The new card: its lens, starting source class, prior hypothesis, falsification condition, and evaluation weighting.',
        },
      },
    },
    output: textOutput,
    async execute(args, exec) {
      const agent = requireAgent(exec)
      const swarm = await requireCoordinator(runtime, agent)
      if (swarm.mode !== 'survey') {
        throw new Error(
          'swarm_concept is a survey tool: this swarm divides work instead of running concept rounds, so it has no card to replace',
        )
      }
      const input = asRecord(args)
      const name = requiredName(input.name)
      const concept = requiredText(input.concept, 'concept', runtime.config.maxBriefChars)
      const member = swarm.members.get(name)
      if (member === undefined || member.state === 'killed') {
        throw new Error(`@${name} is not a live member of this swarm, so it has no card to replace`)
      }
      const wanted = normalizeConcept(concept)
      for (const other of liveMembers(swarm)) {
        if (other.name === name || other.concept === undefined) continue
        if (normalizeConcept(other.concept) === wanted) {
          throw new Error(`concept: @${other.name} already holds that concept; every live member needs its own card`)
        }
      }
      const previous = member.concept
      runtime.store.setConcept(swarm, name, concept)
      runtime.store.append(swarm, {
        from: 'swarm',
        to: [],
        text: `@${name} concept reassigned`,
        time: runtime.store.now(),
        notice: true,
      })
      await persistSwarm(runtime, swarm)
      // The record alone would leave the member working from the card it was
      // started with, so the wake is what makes the replacement real.
      const sent = await sendDirect(runtime, swarm, name, formatConceptNotice(name, swarm.title, concept), agent, exec.signal)
      const replaced = previous === undefined ? 'Assigned' : 'Replaced'
      return sent.ok
        ? `${replaced} the concept card of @${name} and woke it with the new one. It keeps its session, its board history and its place in the round.`
        : `${replaced} the concept card of @${name}, but it was not woken (${sent.reason ?? 'no reason reported'}); the card is recorded, so mention it by name to deliver it.`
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
 * Read an optional boolean argument.
 * @param value - the supplied value.
 * @param key - the parameter name, for the error.
 * @returns the boolean, or undefined when omitted.
 */
function optionalBoolean(value: unknown, key: string): boolean | undefined {
  if (value === undefined || value === null) return undefined
  if (typeof value !== 'boolean') throw new Error(`${key} must be true or false`)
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
