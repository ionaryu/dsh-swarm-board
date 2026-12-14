/**
 * Deployment configuration for the swarm plugin.
 *
 * Every value a deployment can reasonably vary is a validated field: the
 * plugin mounts with defaults, and a wrong value fails the load instead of
 * failing the first delegation.
 * @module dsh-swarm-board/config
 */

import { homedir } from 'node:os'
import { isAbsolute, join } from 'node:path'

/** Fully resolved configuration after defaults and validation. */
export interface ResolvedConfig {
  /** Subagent provider name that runs each member (`spawn`, `fork`, or an external one). */
  readonly provider: string
  /** Live member ceiling for one swarm, including the auditor, verifiers, and monitors. */
  readonly maxMembers: number
  /**
   * Start one `auditor` with every swarm, before the coordinator is instructed.
   *
   * The auditor has no veto; it restates the user's request and reports where
   * the coordinator's split drifts from it. Turning this off starts no auditor
   * automatically and does not brief the coordinator about one.
   */
  readonly auditor: boolean
  /**
   * Plan gate: members start only from an approved plan.
   *
   * `off` keeps the coordinator free to add members directly. `plan` requires
   * `swarm_plan` approval from the auditor, and lets the action gate deny the
   * coordinator's mutating tool calls.
   */
  readonly gate: 'off' | 'plan'
  /** How hard the action gate holds the coordinator's mutating tools. */
  readonly gateActions: 'off' | 'until-approved' | 'always'
  /** Offer an approval prompt instead of a refusal for gated tool calls. */
  readonly gateActionsAsk: boolean
  /** Extra tool names the action gate treats as read-only. */
  readonly extraReadOnlyTools: readonly string[]
  /** Who may bless a plan. */
  readonly approvalAuthority: 'auditor' | 'user' | 'escalation'
  /** What an escalation does without a human. */
  readonly escalationPolicy: 'wait-user' | 'fail-fast'
  /** Hard cap on one submitted plan before it is unavailable. */
  readonly approvalTimeoutMs: number
  /** How long the auditor may sit idle on a submitted plan before a nudge. */
  readonly verdictIdleNudgeMs: number
  /** How many nudges before the plan is unavailable. */
  readonly verdictNudges: number
  /** Consecutive objections that escalate a plan to the user. */
  readonly maxObjections: number
  /** Refuse removal of the auditor while the gate is on. */
  readonly rejectAuditorRemoval: boolean
  /** Retained board posts per swarm; oldest dropped first. */
  readonly boardLimit: number
  /** Longest member brief accepted. */
  readonly maxBriefChars: number
  /** Longest swarm task accepted. */
  readonly maxTaskChars: number
  /** Longest single board post accepted. */
  readonly maxPostChars: number
  /** Longest `swarm_read` page accepted, so one read cannot return the whole board. */
  readonly maxReadChars: number
  /** Agent preset every member starts from, when the provider supports presets. */
  readonly agentPreset?: string
  /** Model every member starts on, when the provider supports route selection. */
  readonly childModel?: string
  /** Reasoning effort for members, when the provider supports it. */
  readonly childReasoningEffort?: string
  /** Output-token ceiling for members, when the provider supports it. */
  readonly childMaxTokens?: number
  /** Keep the board on disk so it survives a reload and a host restart. */
  readonly persist: boolean
  /** Absolute directory the board files live in. */
  readonly stateDir: string
  /** Days a saved board is kept; 0 keeps every board. */
  readonly persistDays: number
}

/** The accepted configuration keys, reported when an unknown one is supplied. */
const KEYS = [
  'provider',
  'maxMembers',
  'auditor',
  'gate',
  'gateActions',
  'gateActionsAsk',
  'extraReadOnlyTools',
  'approvalAuthority',
  'escalationPolicy',
  'approvalTimeoutMs',
  'verdictIdleNudgeMs',
  'verdictNudges',
  'maxObjections',
  'rejectAuditorRemoval',
  'boardLimit',
  'maxBriefChars',
  'maxTaskChars',
  'maxPostChars',
  'maxReadChars',
  'agentPreset',
  'childModel',
  'childReasoningEffort',
  'childMaxTokens',
  'persist',
  'stateDir',
  'persistDays',
] as const

/** Where board files go when a deployment names no directory. */
export function defaultStateDir(): string {
  const home = process.env.DSH_HOME?.trim()
  const base = home === undefined || home === '' ? join(homedir(), '.dsh') : home
  return join(base, 'storages', 'swarm-board')
}

/**
 * Validate a composition's raw `config` object and apply the documented defaults.
 * @param raw - the row's configuration, as the Loader parsed it.
 * @returns the resolved configuration.
 * @throws when a value has the wrong type, is out of range, names an unknown
 * key, or makes one post unable to fit one board read.
 */
export function resolveConfig(raw: unknown): ResolvedConfig {
  const input = readMapping(raw)
  const agentPreset = optionalText(input.agentPreset, 'agentPreset')
  const childModel = optionalText(input.childModel, 'childModel')
  const childReasoningEffort = optionalText(input.childReasoningEffort, 'childReasoningEffort')
  const childMaxTokens = optionalInteger(input.childMaxTokens, 'childMaxTokens')
  const maxReadChars = integer(input.maxReadChars, 'maxReadChars', 48000, 4000, 200000)
  const maxPostChars = integer(input.maxPostChars, 'maxPostChars', 4000, 200, 8000)
  const maxMembers = integer(input.maxMembers, 'maxMembers', 8, 1, 32)
  const gate = choice(input.gate, 'gate', ['off', 'plan'], 'off')
  // One accepted post must be readable, so the read budget cannot be the
  // smaller of the two: a load would otherwise accept posts no read may return.
  if (maxPostChars > maxReadChars) {
    throw invalid(
      `maxPostChars (${maxPostChars}) must not exceed maxReadChars (${maxReadChars}); `
      + 'one accepted post has to fit one board read',
    )
  }
  // The gate rests on an auditor, and the auditor takes a member slot of its
  // own: with one slot there is nobody to judge a plan and no room for the work
  // it would have approved, so the swarm could start and then never act. That
  // is a configuration mistake, and it fails here rather than at the first
  // `swarm_plan`.
  if (gate === 'plan' && maxMembers < 2) {
    throw invalid(
      `gate "plan" needs maxMembers of at least 2, because the auditor takes one slot `
      + `and the approved work needs another (got ${String(maxMembers)})`,
    )
  }
  return {
    provider: text(input.provider, 'provider') ?? 'spawn',
    maxMembers,
    auditor: optionalBoolean(input.auditor, 'auditor') ?? true,
    gate,
    gateActions: choice(input.gateActions, 'gateActions', ['off', 'until-approved', 'always'], 'always'),
    gateActionsAsk: optionalBoolean(input.gateActionsAsk, 'gateActionsAsk') ?? false,
    extraReadOnlyTools: stringList(input.extraReadOnlyTools, 'extraReadOnlyTools'),
    approvalAuthority: choice(
      input.approvalAuthority,
      'approvalAuthority',
      ['auditor', 'user', 'escalation'],
      'escalation',
    ),
    escalationPolicy: choice(input.escalationPolicy, 'escalationPolicy', ['wait-user', 'fail-fast'], 'wait-user'),
    approvalTimeoutMs: integer(input.approvalTimeoutMs, 'approvalTimeoutMs', 600_000, 5_000, 3_600_000),
    verdictIdleNudgeMs: integer(input.verdictIdleNudgeMs, 'verdictIdleNudgeMs', 45_000, 1_000, 600_000),
    verdictNudges: integer(input.verdictNudges, 'verdictNudges', 2, 0, 10),
    maxObjections: integer(input.maxObjections, 'maxObjections', 3, 1, 20),
    rejectAuditorRemoval: optionalBoolean(input.rejectAuditorRemoval, 'rejectAuditorRemoval') ?? true,
    boardLimit: integer(input.boardLimit, 'boardLimit', 200, 20, 2000),
    maxBriefChars: integer(input.maxBriefChars, 'maxBriefChars', 8000, 200, 20000),
    maxTaskChars: integer(input.maxTaskChars, 'maxTaskChars', 8000, 200, 20000),
    maxPostChars,
    maxReadChars,
    ...(agentPreset === undefined ? {} : { agentPreset }),
    ...(childModel === undefined ? {} : { childModel }),
    ...(childReasoningEffort === undefined ? {} : { childReasoningEffort }),
    ...(childMaxTokens === undefined ? {} : { childMaxTokens }),
    persist: optionalBoolean(input.persist, 'persist') ?? true,
    stateDir: absolutePath(input.stateDir, 'stateDir') ?? defaultStateDir(),
    persistDays: integer(input.persistDays, 'persistDays', 30, 0, 3650),
  }
}

/**
 * Read one optional boolean.
 * @param value - the configured value.
 * @param key - the configuration key, for the error.
 * @returns the boolean, or undefined when the key is omitted.
 */
function optionalBoolean(value: unknown, key: string): boolean | undefined {
  if (value === undefined) return undefined
  if (typeof value !== 'boolean') throw invalid(`${key} must be true or false`)
  return value
}

/**
 * Read one enumerated string.
 * @param value - the configured value.
 * @param key - the configuration key, for the error.
 * @param options - the accepted values, in documented order.
 * @param fallback - the value used when the key is omitted.
 * @returns the configured value, or the default.
 */
function choice<T extends string>(value: unknown, key: string, options: readonly T[], fallback: T): T {
  if (value === undefined) return fallback
  if (typeof value !== 'string' || !(options as readonly string[]).includes(value)) {
    throw invalid(`${key} must be one of ${options.join(', ')}`)
  }
  return value as T
}

/**
 * Read an optional list of non-empty strings.
 * @param value - the configured value.
 * @param key - the configuration key, for the error.
 * @returns the trimmed entries, or an empty list when the key is omitted.
 */
function stringList(value: unknown, key: string): readonly string[] {
  if (value === undefined) return []
  if (!Array.isArray(value)) throw invalid(`${key} must be a list of non-empty strings`)
  return value.map((entry) => {
    if (typeof entry !== 'string' || entry.trim() === '') {
      throw invalid(`${key} must be a list of non-empty strings`)
    }
    return entry.trim()
  })
}

/**
 * Read one optional absolute directory path.
 * @param value - the configured value.
 * @param key - the configuration key, for the error.
 * @returns the path, or undefined when the key is omitted.
 */
function absolutePath(value: unknown, key: string): string | undefined {
  const path = optionalText(value, key)
  if (path === undefined) return undefined
  if (!isAbsolute(path)) throw invalid(`${key} must be an absolute path`)
  return path
}

/**
 * Validate the raw configuration object and reject unknown keys.
 * @param raw - the row's configuration.
 * @returns the same object, as a mapping.
 */
function readMapping(raw: unknown): Record<string, unknown> {
  if (raw === undefined || raw === null) return {}
  if (typeof raw !== 'object' || Array.isArray(raw)) {
    throw invalid('config must be a mapping of the documented keys')
  }
  const input = raw as Record<string, unknown>
  for (const key of Object.keys(input)) {
    if (!(KEYS as readonly string[]).includes(key)) {
      throw invalid(`unknown key "${key}"; accepted keys are ${KEYS.join(', ')}`)
    }
  }
  return input
}

/**
 * Build the error a rejected configuration reports.
 * @param message - what is wrong.
 * @returns the error to throw.
 */
function invalid(message: string): Error {
  return new Error(`dsh-swarm-board: ${message}`)
}

/**
 * Read one optional non-empty string.
 * @param value - the configured value.
 * @param key - the configuration key, for the error.
 * @returns the trimmed string, or undefined when the key is omitted.
 */
function optionalText(value: unknown, key: string): string | undefined {
  if (value === undefined) return undefined
  if (typeof value !== 'string' || value.trim() === '') {
    throw invalid(`${key} must be a non-empty string`)
  }
  return value.trim()
}

/**
 * Read one required-or-defaulted string.
 * @param value - the configured value.
 * @param key - the configuration key, for the error.
 * @returns the configured string, or undefined when the key is omitted.
 */
function text(value: unknown, key: string): string | undefined {
  return optionalText(value, key)
}

/**
 * Read one optional positive integer.
 * @param value - the configured value.
 * @param key - the configuration key, for the error.
 * @returns the integer, or undefined when the key is omitted.
 */
function optionalInteger(value: unknown, key: string): number | undefined {
  if (value === undefined) return undefined
  if (typeof value !== 'number' || !Number.isInteger(value) || value <= 0) {
    throw invalid(`${key} must be a positive integer`)
  }
  return value
}

/**
 * Read one bounded integer with a default.
 * @param value - the configured value.
 * @param key - the configuration key, for the error.
 * @param fallback - the value used when the key is omitted.
 * @param min - smallest accepted value.
 * @param max - largest accepted value.
 * @returns the configured or default integer.
 */
function integer(value: unknown, key: string, fallback: number, min: number, max: number): number {
  if (value === undefined) return fallback
  if (typeof value !== 'number' || !Number.isInteger(value) || value < min || value > max) {
    throw invalid(`${key} must be an integer from ${min} to ${max}`)
  }
  return value
}
