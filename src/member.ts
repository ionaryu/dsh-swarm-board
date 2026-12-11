/**
 * Starting one member: the activation, the membership record, the join notice,
 * and the settle notice that follows the member's turn.
 *
 * `swarm_add_member` and the auditor a swarm starts with create a member the
 * same way, so a member's first prompt, the name it holds, and what the board
 * says about it cannot drift between the two paths.
 * @module dsh-swarm-board/member
 */

import type { Agent, AgentOptions } from '@deepseek-ai/dsh-agent'
import type { ReasoningEffortId } from '@deepseek-ai/dsh-llm'
import type { ResolvedConfig } from './config.ts'
import { memberBrief } from './prompt.ts'
import {
  asSessionId,
  errorText,
  liveMembers,
  logWarn,
  persistSwarm,
  rowName,
  type SwarmRuntime,
} from './runtime.ts'
import type { MemberRole, Swarm, SwarmMember } from './types.ts'

/** What one member start needs. */
export interface StartMemberInput {
  /** The swarm the member joins. */
  readonly swarm: Swarm
  /** The coordinator, which is the parent its activation is created under. */
  readonly coordinator: Agent
  /** Board name the member holds; the caller owns the uniqueness check. */
  readonly name: string
  readonly role: MemberRole
  /** What the member owns, what it must not touch, and what done means. */
  readonly brief: string
  /** The concept card the member owns; a survey member gets its own lens. */
  readonly concept?: string
  /** Cancellation of the start, forwarded from the call that asked for it. */
  readonly signal: AbortSignal
  /** A per-call model id, when the caller chose one over the configured one. */
  readonly model?: string
}

/**
 * Start one member and record it in the swarm.
 *
 * The activation must resolve before the member exists: `startActivation`
 * establishes the child, so its refusal leaves the swarm exactly as it was.
 * @param runtime - services, store, and configuration.
 * @param input - identity, brief, and the agent to start under.
 * @returns the recorded member.
 * @throws when the provider refuses to start the child.
 */
export async function startMember(
  runtime: SwarmRuntime,
  input: StartMemberInput,
): Promise<SwarmMember> {
  const agentOptions = childAgentOptions(runtime.config, input.model)
  const activation = await runtime.ctx.subagents.startActivation({
    provider: input.swarm.provider,
    label: input.role,
    name: input.name,
    parent: input.coordinator,
    signal: input.signal,
    delivery: 'parent',
    prompt: [{
      type: 'text',
      text: memberBrief({
        name: input.name,
        role: input.role,
        mode: input.swarm.mode,
        title: input.swarm.title,
        task: input.swarm.task,
        brief: input.brief,
        ...(input.concept === undefined ? {} : { concept: input.concept }),
        roster: liveMembers(input.swarm).map(member => ({ name: member.name, role: member.role })),
      }),
    }],
    ...(agentOptions === undefined ? {} : { agentOptions }),
    ...(runtime.config.agentPreset === undefined ? {} : { agentPreset: runtime.config.agentPreset }),
  })

  const member: SwarmMember = {
    name: input.name,
    role: input.role,
    sessionId: activation.childId,
    brief: input.brief,
    ...(input.concept === undefined ? {} : { concept: input.concept }),
    createdAt: runtime.store.now(),
    state: 'running',
    run: activation,
  }
  runtime.store.addMember(input.swarm, member)
  runtime.store.append(input.swarm, {
    from: 'swarm',
    to: [],
    text: `@${input.name} joined as ${input.role}`,
    time: runtime.store.now(),
    notice: true,
  })
  await persistSwarm(runtime, input.swarm)

  const settle = (stopReason: string): void => {
    const current = input.swarm.members.get(input.name)
    if (current === undefined || current.state === 'killed') return
    current.state = 'waiting'
    runtime.store.append(input.swarm, {
      from: 'swarm',
      to: [],
      text: `@${input.name} settled (${stopReason})`,
      time: runtime.store.now(),
      notice: true,
    })
    // This runs after the tool returned, so the save cannot be awaited here.
    void persistSwarm(runtime, input.swarm)
  }
  void activation.result.then(
    result => settle(result.stopReason),
    (error: unknown) => settle(`error: ${errorText(error)}`),
  )

  return member
}

/**
 * Build the member route overrides, when the deployment configured any.
 * @param config - resolved configuration.
 * @param model - a per-call model id, when the caller chose one.
 * @returns the agent options, or undefined when nothing overrides the inherited route.
 */
export function childAgentOptions(config: ResolvedConfig, model?: string): AgentOptions | undefined {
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
 * Names already carried by the coordinator's direct children.
 *
 * A child outlives this plugin's membership index, so a name an earlier swarm
 * of the same conversation used stays reserved in the subagent catalog even
 * after the swarm closed. The catalog is append-only, so a removed name is
 * never freed. Only direct children count: the runtime scopes name uniqueness
 * per creator, so a grandchild's name does not collide with a member's.
 * @param runtime - services, store, and configuration.
 * @param coordinatorId - the session id of the coordinator that owns the children.
 * @returns the names held by the coordinator's direct children.
 */
export async function takenNames(runtime: SwarmRuntime, coordinatorId: string): Promise<ReadonlySet<string>> {
  const names = new Set<string>()
  try {
    const rows = await runtime.ctx.subagents.listDescendants(asSessionId(coordinatorId))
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
