import { describe, expect, it } from 'vitest'
import { extractMentions, memberNameProblem, resolveRecipients } from '../src/mentions.ts'
import type { SwarmMember } from '../src/types.ts'

function member(name: string, role: SwarmMember['role'], state: SwarmMember['state'] = 'waiting'): SwarmMember {
  return { name, role, sessionId: `session-${name}`, brief: 'brief', createdAt: 0, state }
}

describe('extractMentions', () => {
  it('reads names after a boundary, lowercased and deduplicated', () => {
    expect(extractMentions('@Parser please check @api-tests, then @parser again'))
      .toEqual(['parser', 'api-tests'])
  })

  it('ignores an at-sign inside a word or before a dot', () => {
    expect(extractMentions('mail me at user@example.com and @ok')).toEqual(['ok'])
  })

  it('returns nothing for text without mentions', () => {
    expect(extractMentions('no names here')).toEqual([])
  })

  it('does not read a sentence-ending dot as part of the name', () => {
    expect(extractMentions('Done here, handing off to @lead.')).toEqual(['lead'])
    expect(extractMentions('Over to you, @api-tests!')).toEqual(['api-tests'])
    // A dot after the name is punctuation, not a longer unknown name.
    expect(resolveRecipients({ members: [member('parser', 'worker')], text: 'ask @parser.' }).unknown).toEqual([])
  })
})

describe('memberNameProblem', () => {
  it('accepts lowercase hyphenated names up to the runtime limit', () => {
    expect(memberNameProblem('api-tests')).toBeUndefined()
    expect(memberNameProblem('a')).toBeUndefined()
    expect(memberNameProblem(`a${'b'.repeat(31)}`)).toBeUndefined()
  })

  it('rejects reserved, uppercase, underscore, and over-long names', () => {
    expect(memberNameProblem('lead')).toMatch(/reserved/)
    expect(memberNameProblem('swarm')).toMatch(/reserved/)
    expect(memberNameProblem('all')).toMatch(/reserved/)
    expect(memberNameProblem('Parser')).toMatch(/lowercase letters, digits or "-"/)
    expect(memberNameProblem('api_tests')).toMatch(/lowercase letters, digits or "-"/)
    expect(memberNameProblem('9parser')).toMatch(/lowercase letters, digits or "-"/)
    expect(memberNameProblem('')).toMatch(/empty/)
    expect(memberNameProblem(`a${'b'.repeat(32)}`)).toMatch(/32 characters/)
  })
})

describe('resolveRecipients', () => {
  const members = [
    member('parser', 'worker'),
    member('api-tests', 'verifier'),
    member('monitor', 'monitor'),
    member('auditor', 'auditor'),
    member('gone', 'worker', 'killed'),
  ]

  it('resolves explicit and mentioned names once, keeping mention order', () => {
    const result = resolveRecipients({ members, text: '@api-tests look', explicit: ['parser', '@api-tests'] })
    expect(result.to).toEqual(['api-tests', 'parser'])
    expect(result.unknown).toEqual([])
  })

  it('expands groups and the coordinator alias', () => {
    expect(resolveRecipients({ members, text: '@verifiers and @lead' }).to).toEqual(['api-tests', 'lead'])
    expect(resolveRecipients({ members, text: '@all' }).to).toEqual(['lead', 'parser', 'api-tests', 'monitor', 'auditor'])
    expect(resolveRecipients({ members, text: '@workers' }).to).toEqual(['parser'])
    expect(resolveRecipients({ members, text: '@auditors' }).to).toEqual(['auditor'])
  })

  it('reports unknown mentions and removed members instead of delivering them', () => {
    const result = resolveRecipients({ members, text: '@ghost @gone' })
    expect(result.to).toEqual([])
    expect(result.unknown).toEqual(['ghost'])
    expect(result.killed).toEqual(['gone'])
  })

  it('does not report removed members on every group post', () => {
    // The author of `@all` did not name the removed member, and a group token
    // keeps meaning the live membership.
    for (const text of ['@all', '@everyone', '@workers']) {
      expect(resolveRecipients({ members, text }).killed).toEqual([])
    }
    // Naming it explicitly still reports it.
    expect(resolveRecipients({ members, text: '@gone' }).killed).toEqual(['gone'])
  })
})
