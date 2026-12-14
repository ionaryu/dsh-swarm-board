import { describe, expect, it } from 'vitest'
import { join } from 'node:path'
import { defaultStateDir, resolveConfig } from '../src/config.ts'

describe('resolveConfig', () => {
  it('applies the documented defaults', () => {
    expect(resolveConfig(undefined)).toEqual({
      provider: 'spawn',
      maxMembers: 8,
      auditor: true,
      gate: 'off',
      gateActions: 'always',
      gateActionsAsk: false,
      extraReadOnlyTools: [],
      approvalAuthority: 'escalation',
      escalationPolicy: 'wait-user',
      approvalTimeoutMs: 600_000,
      verdictIdleNudgeMs: 45_000,
      verdictNudges: 2,
      maxObjections: 3,
      rejectAuditorRemoval: true,
      boardLimit: 200,
      maxBriefChars: 8000,
      maxTaskChars: 8000,
      maxPostChars: 4000,
      maxReadChars: 48000,
      persist: true,
      stateDir: defaultStateDir(),
      persistDays: 30,
    })
  })

  it('resolves the state directory from the environment', () => {
    const previous = process.env.DSH_HOME
    try {
      process.env.DSH_HOME = 'C:/dsh-home'
      expect(defaultStateDir()).toBe(join('C:/dsh-home', 'storages', 'swarm-board'))
    } finally {
      if (previous === undefined) delete process.env.DSH_HOME
      else process.env.DSH_HOME = previous
    }
  })

  it('validates the persistence fields', () => {
    expect(resolveConfig({ persist: false }).persist).toBe(false)
    expect(resolveConfig({ persistDays: 0 }).persistDays).toBe(0)
    expect(resolveConfig({ stateDir: '/var/lib/swarm-board' }).stateDir).toBe('/var/lib/swarm-board')
    expect(() => resolveConfig({ persist: 'yes' })).toThrow(/persist/)
    expect(() => resolveConfig({ persistDays: -1 })).toThrow(/persistDays/)
    expect(() => resolveConfig({ persistDays: 5000 })).toThrow(/persistDays/)
    expect(() => resolveConfig({ stateDir: '' })).toThrow(/stateDir/)
    expect(() => resolveConfig({ stateDir: 'relative/boards' })).toThrow(/absolute/)
  })

  it('accepts configured values and trims strings', () => {
    const config = resolveConfig({ provider: ' fork ', maxMembers: 3, childModel: 'fast', childMaxTokens: 4096 })
    expect(config.provider).toBe('fork')
    expect(config.maxMembers).toBe(3)
    expect(config.childModel).toBe('fast')
    expect(config.childMaxTokens).toBe(4096)
  })

  it('starts an auditor unless the deployment turns it off', () => {
    expect(resolveConfig(undefined).auditor).toBe(true)
    expect(resolveConfig({ auditor: false }).auditor).toBe(false)
    expect(() => resolveConfig({ auditor: 'yes' })).toThrow(/auditor/)
  })

  it('rejects unknown keys, out-of-range numbers, and empty strings', () => {
    expect(() => resolveConfig({ providers: 'spawn' })).toThrow(/unknown key "providers"/)
    expect(() => resolveConfig({ maxMembers: 0 })).toThrow(/maxMembers/)
    expect(() => resolveConfig({ maxMembers: 2.5 })).toThrow(/maxMembers/)
    expect(() => resolveConfig({ boardLimit: 5 })).toThrow(/boardLimit/)
    expect(() => resolveConfig({ agentPreset: '  ' })).toThrow(/agentPreset/)
    expect(() => resolveConfig({ childMaxTokens: -1 })).toThrow(/childMaxTokens/)
    expect(() => resolveConfig({ maxTaskChars: 'lots' })).toThrow(/maxTaskChars/)
    expect(() => resolveConfig({ maxReadChars: 100 })).toThrow(/maxReadChars/)
  })

  it('rejects a read budget smaller than the post bound it must return', () => {
    expect(() => resolveConfig({ maxPostChars: 5000, maxReadChars: 4000 }))
      .toThrow(/maxPostChars \(5000\).*maxReadChars \(4000\)/)
    // Equal is allowed: one post fits one read, framing aside.
    const equal = resolveConfig({ maxPostChars: 4000, maxReadChars: 4000 })
    expect(equal.maxPostChars).toBe(4000)
    expect(equal.maxReadChars).toBe(4000)
  })

  it('rejects a plan gate with no room for the auditor and its work', () => {
    // The auditor takes one of the member slots, so one slot leaves nothing to
    // approve: the swarm would start and every plan would be refused.
    expect(() => resolveConfig({ gate: 'plan', maxMembers: 1 })).toThrow(/maxMembers of at least 2/)
    // Two is the smallest workable size, and one slot is fine without the gate.
    expect(resolveConfig({ gate: 'plan', maxMembers: 2 }).maxMembers).toBe(2)
    expect(resolveConfig({ maxMembers: 1 }).maxMembers).toBe(1)
  })
})
