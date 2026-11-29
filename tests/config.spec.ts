import { describe, expect, it } from 'vitest'
import { resolveConfig } from '../src/config.ts'

describe('resolveConfig', () => {
  it('applies the documented defaults', () => {
    expect(resolveConfig(undefined)).toEqual({
      provider: 'spawn',
      maxMembers: 8,
      boardLimit: 200,
      maxBriefChars: 8000,
      maxTaskChars: 8000,
      maxPostChars: 4000,
      maxReadChars: 48000,
    })
  })

  it('accepts configured values and trims strings', () => {
    const config = resolveConfig({ provider: ' fork ', maxMembers: 3, childModel: 'fast', childMaxTokens: 4096 })
    expect(config.provider).toBe('fork')
    expect(config.maxMembers).toBe(3)
    expect(config.childModel).toBe('fast')
    expect(config.childMaxTokens).toBe(4096)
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
})
