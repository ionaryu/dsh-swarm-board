/**
 * Unit tests for the plan gate's state machine and the action gate's policy.
 *
 * The end-to-end flows (plan → verdict → member start, nudges, user approval)
 * live in `swarm.spec.ts` against the fake host; these tests pin the decisions
 * themselves, where a table of inputs can be exhaustive.
 */
import { describe, expect, it, vi } from 'vitest'
import { actionDecision, isMutating, registerActionGate } from '../src/action-gate.ts'
import { resolveConfig } from '../src/config.ts'
import { markSpawned, planProblem, planStatusLine, takeAssignment, type PlanDraft } from '../src/gate.ts'
import type { SwarmRuntime } from '../src/runtime.ts'
import { SwarmStore } from '../src/store.ts'
import type { Swarm } from '../src/types.ts'

/**
 * One runtime over a real store, so membership and board behave as in the host.
 * @param config - gate settings this test needs.
 * @returns the runtime and the swarm it owns.
 */
function host(config: Record<string, unknown> = {}): { runtime: SwarmRuntime; swarm: Swarm } {
  const store = new SwarmStore({ boardLimit: 50, now: () => 1_000 })
  const swarm = store.create({
    title: 'gate',
    task: 'do the thing',
    coordinatorId: 'coordinator',
    provider: 'spawn',
  })
  const runtime = {
    ctx: {} as unknown as SwarmRuntime['ctx'],
    store,
    config: resolveConfig({ gate: 'plan', ...config }),
  }
  return { runtime, swarm }
}

/** An assignment the tests reuse. */
const ASSIGNMENT = { id: 'a1', name: 'parser', role: 'worker' as const, brief: 'Own the parser' }

describe('isMutating', () => {
  it('treats harness writers and unknown tools as mutations', () => {
    for (const name of ['write', 'edit', 'apply_patch', 'pwsh', 'bash', 'workflow', 'mcp__github__x']) {
      expect(isMutating(name)).toBe(true)
    }
  })

  it('lets readers and the swarm surface through', () => {
    for (const name of ['read', 'glob', 'grep', 'web_fetch', 'swarm_post', 'swarm_plan', 'list_mcp_resources']) {
      expect(isMutating(name)).toBe(false)
    }
  })

  it('accepts deployment additions', () => {
    expect(isMutating('my_reader')).toBe(true)
    expect(isMutating('my_reader', ['my_reader'])).toBe(false)
  })
})

describe('actionDecision', () => {
  /**
   * Ask the gate about one call.
   * @param config - configuration overrides.
   * @param exec - the call under test.
   * @param plan - the plan the swarm holds, if any.
   * @returns the decision.
   */
  function decide(
    config: Record<string, unknown>,
    exec: { name: string; agent?: { id: string }; parent?: unknown },
    plan?: Swarm['plan'],
  ) {
    const { runtime, swarm } = host(config)
    if (plan !== undefined) swarm.plan = plan
    return actionDecision(runtime, exec as never)
  }

  /** A submitted plan, as the gate stores one. */
  const submitted = {
    planId: 3,
    state: 'submitted' as const,
    basis: 'the user asked',
    assignments: [{ ...ASSIGNMENT, status: 'pending' as const }],
    objections: 0,
    submittedAt: 0,
    nudges: 0,
  }

  it('does nothing when the gate is off', () => {
    expect(decide({ gate: 'off' }, { name: 'write', agent: { id: 'coordinator' } })).toBeUndefined()
    expect(decide({ gateActions: 'off' }, { name: 'write', agent: { id: 'coordinator' } })).toBeUndefined()
  })

  it('refuses the coordinator and leaves readers alone', () => {
    expect(decide({}, { name: 'write', agent: { id: 'coordinator' } })).toMatchObject({ kind: 'deny' })
    expect(decide({}, { name: 'read', agent: { id: 'coordinator' } })).toBeUndefined()
  })

  it('leaves members and other conversations alone', () => {
    expect(decide({}, { name: 'write', agent: { id: 'child-1' } })).toBeUndefined()
    expect(decide({}, { name: 'write', agent: { id: 'someone-else' } })).toBeUndefined()
  })

  it('holds until approval, or always, depending on the strength', () => {
    const approved = { ...submitted, state: 'approved' as const }
    expect(decide({ gateActions: 'until-approved' }, { name: 'write', agent: { id: 'coordinator' } }, approved))
      .toBeUndefined()
    expect(decide({ gateActions: 'always' }, { name: 'write', agent: { id: 'coordinator' } }, approved))
      .toMatchObject({ kind: 'deny' })
  })

  it('names the plan state in the refusal', () => {
    const decision = decide({}, { name: 'pwsh', agent: { id: 'coordinator' } }, submitted)
    expect(decision).toMatchObject({ kind: 'deny' })
    expect((decision as { reason: string }).reason).toContain('plan #3 is submitted')
    expect((decision as { reason: string }).reason).toContain('swarm_plan')
  })

  it('offers an approval prompt when the deployment asks for one', () => {
    const decision = decide({ gateActionsAsk: true }, { name: 'write', agent: { id: 'coordinator' } }, submitted)
    expect(decision).toMatchObject({ kind: 'ask' })
    expect((decision as { displayReason: Record<string, string> }).displayReason.ko).toContain('허용')
  })

  it('refuses an unattributable mutation', () => {
    expect(decide({}, { name: 'write' })).toMatchObject({ kind: 'deny' })
    expect(decide({}, { name: 'read' })).toBeUndefined()
  })

  it('judges nested program calls the same way', () => {
    expect(decide({}, { name: 'write', agent: { id: 'coordinator' }, parent: {} })).toMatchObject({ kind: 'deny' })
  })

  it('lets a PTC program entry through instead of locking the coordinator out', () => {
    for (const name of ['run_code', 'cua_run_code']) {
      expect(decide({}, { name, agent: { id: 'coordinator' } })).toBeUndefined()
      expect(decide({ gateActions: 'always' }, { name, agent: { id: 'coordinator' } }, submitted)).toBeUndefined()
    }
  })

  it('still lets a program reach the plan gate and coordination surface', () => {
    for (const name of ['swarm_plan', 'swarm_status', 'swarm_read', 'ask_user_question']) {
      expect(decide({}, { name, agent: { id: 'coordinator' }, parent: {} })).toBeUndefined()
    }
  })
})

describe('planProblem', () => {
  /**
   * Check one draft.
   * @param draft - the plan to check.
   * @param config - configuration overrides.
   * @returns the problem message, or undefined.
   */
  function check(draft: PlanDraft, config: Record<string, unknown> = {}): string | undefined {
    const { runtime, swarm } = host(config)
    return planProblem(swarm, draft, runtime)
  }

  it('accepts a well-formed plan', () => {
    expect(check({ assignments: [ASSIGNMENT], basis: 'they asked for it' })).toBeUndefined()
  })

  it('refuses an empty plan or an empty basis', () => {
    expect(check({ assignments: [], basis: 'b' })).toMatch(/at least one assignment/)
    expect(check({ assignments: [ASSIGNMENT], basis: '   ' })).toMatch(/basis/)
  })

  it('refuses duplicated ids and names', () => {
    expect(check({ assignments: [ASSIGNMENT, { ...ASSIGNMENT, name: 'other' }], basis: 'b' }))
      .toMatch(/appears twice/)
    expect(check({ assignments: [ASSIGNMENT, { ...ASSIGNMENT, id: 'a2' }], basis: 'b' }))
      .toMatch(/@parser appears twice/)
  })

  it('refuses a planned auditor, an empty brief and too many assignments', () => {
    expect(check({ assignments: [{ ...ASSIGNMENT, role: 'auditor' }], basis: 'b' })).toMatch(/auditor cannot be planned/)
    expect(check({ assignments: [{ ...ASSIGNMENT, brief: '  ' }], basis: 'b' })).toMatch(/needs a brief/)
    expect(check({ assignments: [ASSIGNMENT, { ...ASSIGNMENT, id: 'a2', name: 'b' }], basis: 'b' }, { maxMembers: 2 }))
      .toMatch(/at most 1 assignments/)
  })

  it('refuses to plan new work onto a member name that already exists', () => {
    const { runtime, swarm } = host()
    runtime.store.addMember(swarm, {
      name: 'parser', role: 'worker', sessionId: 'child-1', brief: 'Old piece', createdAt: 1, state: 'waiting',
    })
    const reused = planProblem(swarm, { assignments: [ASSIGNMENT], basis: 'b' }, runtime)
    expect(reused).toMatch(/@parser is already a member of this swarm/)
    expect(reused).toMatch(/fresh member in a new context/)
    // A removed member still held a session, so its name cannot start a fresh one either.
    swarm.members.get('parser')!.state = 'killed'
    expect(planProblem(swarm, { assignments: [ASSIGNMENT], basis: 'b' }, runtime))
      .toMatch(/@parser is already a member/)
  })
})

describe('takeAssignment', () => {
  it('refuses without an approved plan and follows consumption', () => {
    const { swarm } = host()
    expect(() => takeAssignment(swarm, 1, 'a1')).toThrow(/PLAN_NOT_APPROVED/)
    swarm.plan = {
      planId: 1,
      state: 'submitted',
      basis: 'b',
      assignments: [{ ...ASSIGNMENT, status: 'pending' as const }],
      objections: 0,
      submittedAt: 0,
      nudges: 0,
    }
    expect(() => takeAssignment(swarm, 1, 'a1')).toThrow(/PLAN_NOT_APPROVED/)
    swarm.plan.state = 'approved'
    expect(() => takeAssignment(swarm, 2, 'a1')).toThrow(/PLAN_MISMATCH/)
    expect(() => takeAssignment(swarm, 1, 'ghost')).toThrow(/PLAN_MISMATCH/)
    markSpawned(swarm, 'a1')
    expect(() => takeAssignment(swarm, 1, 'a1')).toThrow(/ASSIGNMENT_CONSUMED/)
  })
})

describe('planStatusLine', () => {
  it('says nothing without a plan and tracks the state', () => {
    const { swarm } = host()
    expect(planStatusLine(swarm)).toBeUndefined()
    swarm.plan = {
      planId: 2,
      state: 'submitted',
      basis: 'b',
      assignments: [{ ...ASSIGNMENT, status: 'pending' as const }],
      objections: 0,
      submittedAt: 0,
      nudges: 1,
    }
    expect(planStatusLine(swarm)).toBe('plan #2: submitted (1 pending) — awaiting @auditor (1 nudge)')
    swarm.plan.state = 'objected'
    swarm.plan.verdict = { verdict: 'object', basis: 'u', reason: 'r', fix: 'tighten it', at: 1, by: 'auditor' }
    expect(planStatusLine(swarm)).toContain('tighten it')
  })
})

describe('registerActionGate', () => {
  it('prepends a policy on the tool-execution waterfall', () => {
    const { runtime } = host()
    const on = vi.fn(() => () => {})
    const ctx = { on } as unknown as SwarmRuntime['ctx']
    registerActionGate(ctx, runtime)
    expect(on).toHaveBeenCalledTimes(1)
    const [event, , options] = on.mock.calls[0] as unknown as [string, unknown, { prepend?: boolean }]
    expect(event).toBe('tools/pre-execute')
    expect(options).toEqual({ prepend: true })
  })
})
