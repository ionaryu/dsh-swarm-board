/**
 * Survey mode: concept cards, private ballots, and the peer-only Borda tally.
 *
 * A survey settles its question by the members' votes rather than by the
 * coordinator's judgement, so everything that touches a ballot lives here and is
 * deterministic: the same ballots always produce the same table, ties are
 * reported instead of broken, and the tally never names a winner. Concept
 * distinctness is checked here too, because a survey whose members share a lens
 * has nothing to compare.
 * @module dsh-swarm-board/survey
 */

import { clip } from './prompt.ts'
import { liveMembers } from './runtime.ts'
import type { Ballot, Swarm } from './types.ts'

/** Longest sentence one ballot may attach to one ranked name. */
export const BALLOT_REASON_MAX_CHARS = 200

/** The ballot signature the last successful tally counted, per swarm. */
const LAST_TALLY = new WeakMap<Swarm, string>()

/**
 * Fold a concept card onto the form distinctness compares.
 * @param concept - the concept as the coordinator wrote it.
 * @returns the text trimmed, lowercased, and single-spaced.
 */
export function normalizeConcept(concept: string): string {
  return concept.replace(/\s+/g, ' ').trim().toLowerCase()
}

/**
 * Why one concept may not be given to another member, if it may not.
 * @param swarm - the swarm the member would join.
 * @param concept - the concept card the coordinator wants to assign.
 * @returns the refusal naming the member that already holds it, or undefined.
 */
export function conceptProblem(swarm: Swarm, concept: string): string | undefined {
  const normalized = normalizeConcept(concept)
  for (const member of liveMembers(swarm)) {
    if (member.concept === undefined) continue
    if (normalizeConcept(member.concept) === normalized) {
      return `@${member.name} already holds that concept; every member of a survey needs its own concept card`
    }
  }
  return undefined
}

/** One validated ballot as a voter cast it. */
export interface BallotDraft {
  /** The other live members, best first. */
  readonly ranking: readonly string[]
  /** One sentence per ranked name, keyed by board name. */
  readonly reasons: Readonly<Record<string, string>>
}

/**
 * Read and validate one ballot from the arguments a member supplied.
 *
 * The ranking must be a permutation of the live members other than the voter:
 * self is excluded, a removed or unknown name is refused, and a duplicate or a
 * missing name is refused with the name that is missing.
 * @param swarm - the swarm that holds the round.
 * @param voter - the board name of the member voting.
 * @param raw - the `ranking` and `reasons` arguments as received.
 * @returns the ranking and reasons in the form the swarm records.
 * @throws when the ranking is not a permutation of the other live members, or a
 * reason is empty, names an unranked member, or is longer than
 * {@link BALLOT_REASON_MAX_CHARS}.
 */
export function readBallot(
  swarm: Swarm,
  voter: string,
  raw: { readonly ranking: unknown; readonly reasons?: unknown },
): BallotDraft {
  if (!Array.isArray(raw.ranking)) throw new Error('ranking must be an array of member names')
  const candidates = ballotCandidates(swarm, voter)
  const ranking: string[] = []
  for (const entry of raw.ranking as readonly unknown[]) {
    if (typeof entry !== 'string' || entry.trim() === '') {
      throw new Error('ranking must be an array of member names')
    }
    const name = entry.trim().replace(/^@/, '').toLowerCase()
    if (name === voter) {
      throw new Error(`ranking must not include you (@${voter}): a ballot ranks the other live members`)
    }
    if (ranking.includes(name)) throw new Error(`ranking lists @${name} twice`)
    const member = swarm.members.get(name)
    if (member === undefined || member.state === 'killed') {
      throw new Error(`ranking names @${name}, which is not a live member of this swarm`)
    }
    ranking.push(name)
  }
  const missing = candidates.filter(name => !ranking.includes(name))
  if (missing.length > 0) {
    throw new Error(
      `ranking must rank every other live member exactly once; missing ${missing.map(name => `@${name}`).join(', ')}`,
    )
  }
  return { ranking, reasons: readReasons(raw.reasons, ranking) }
}

/**
 * The names one voter may rank: the live members other than that voter.
 * @param swarm - the swarm that holds the round.
 * @param voter - the board name of the member voting.
 * @returns the candidate names, in join order.
 */
export function ballotCandidates(swarm: Swarm, voter: string): string[] {
  return liveMembers(swarm).filter(member => member.name !== voter).map(member => member.name)
}

/**
 * The live members that have not voted yet.
 * @param swarm - the swarm to inspect.
 * @returns their names, in join order.
 */
export function missingBallots(swarm: Swarm): string[] {
  return liveMembers(swarm).filter(member => !swarm.ballots.has(member.name)).map(member => member.name)
}

/**
 * The voters whose ballot no longer ranks the current candidates exactly.
 *
 * A member added or removed after a ballot was cast leaves that ballot stale:
 * the round has to be voted again rather than silently re-weighted.
 * @param swarm - the swarm to inspect.
 * @returns the voters to wake, in join order.
 */
export function staleBallots(swarm: Swarm): string[] {
  const live = liveMembers(swarm)
  const names = live.map(member => member.name)
  return live
    .filter((member) => {
      const ballot = swarm.ballots.get(member.name)
      if (ballot === undefined) return false
      const candidates = names.filter(name => name !== member.name)
      return ballot.ranking.length !== candidates.length
        || candidates.some(name => !ballot.ranking.includes(name))
    })
    .map(member => member.name)
}

/** One candidate's place in a tally. */
export interface TallyCandidate {
  readonly name: string
  /** Peer-only Borda points: every voter but the candidate itself scored it. */
  readonly points: number
  /** Ballots that put this candidate first. */
  readonly firstPlaces: number
  /** Ballots that ranked this candidate at all: every voter except the candidate. */
  readonly rankedBy: number
  /** Shared 1-based rank; candidates with equal points share one. */
  readonly rank: number
  /** Another candidate holds the same points, so this rank is a tie. */
  readonly tied: boolean
  /** Voters that put this candidate last. */
  readonly last: readonly string[]
  /** Voters that did not put this candidate first. */
  readonly notFirst: readonly string[]
}

/** One tally over the ballots a survey swarm holds. */
export interface Tally {
  /** The live members that voted, in join order. */
  readonly voters: readonly string[]
  readonly candidates: readonly TallyCandidate[]
  /** Ballots that ranked each candidate: every voter except the candidate. */
  readonly scoredBy: number
  /** Points one candidate can reach: {@link scoredBy} ballots of at most `voters - 1`. */
  readonly maxPoints: number
  readonly ballots: readonly Ballot[]
  /** The name every ballot ranked first, when they all agree on one. */
  readonly unanimousFirst?: string
  /**
   * Mean pairwise agreement of the ballots' orders below the first place, from
   * 0 (every comparable pair is inverted) to 1 (every ballot orders the shared
   * candidates the same way). Absent when no two ballots rank two candidates in
   * common, which is the usual case in a two-member round.
   */
  readonly orderAgreement?: number
  /**
   * What the ballots say about the round itself.
   *
   * `collapse` is a shared first place with a shared order under it: the lenses
   * produced one answer. `convergence` is a shared first place with orders that
   * differ: the lenses stayed apart and still landed on the same first choice.
   * Neither is a result to report as agreement; they differ in whether another
   * round with new concept cards could change anything.
   */
  readonly alarm: TallyAlarm
}

/** How the ballots fell: no alarm, genuine convergence, or a collapsed round. */
export type TallyAlarm = 'none' | 'convergence' | 'collapse'

/**
 * Order agreement at or above this reads as a collapsed round.
 *
 * A shared first place alone is ordinary when the candidate set is small; a
 * shared order under it is what says the lenses stopped being different.
 */
export const COLLAPSE_AGREEMENT = 0.75

/**
 * Count the ballots a survey swarm holds.
 *
 * Peer-only Borda: candidates are the live members, each ballot ranks the
 * candidates other than its author, and a ballot over `M` candidates gives rank
 * position `r` (0-based) `M - r` points. A candidate is therefore scored by
 * every voter except itself. Equal totals share one rank and are never broken.
 * @param swarm - the swarm whose ballots to count.
 * @returns the ballots, the totals, and the dissent each candidate drew.
 */
export function tallyOf(swarm: Swarm): Tally {
  const voters = liveMembers(swarm).map(member => member.name)
  const ballots = voters.flatMap((name) => {
    const ballot = swarm.ballots.get(name)
    return ballot === undefined ? [] : [ballot]
  })
  const points = new Map<string, number>(voters.map(name => [name, 0]))
  const firstPlaces = new Map<string, number>(voters.map(name => [name, 0]))
  const ranked = new Map<string, number>(voters.map(name => [name, 0]))
  const last = new Map<string, string[]>(voters.map(name => [name, []]))
  const notFirst = new Map<string, string[]>(voters.map(name => [name, []]))
  for (const ballot of ballots) {
    const size = ballot.ranking.length
    ballot.ranking.forEach((name, position) => {
      if (!points.has(name)) return
      points.set(name, (points.get(name) ?? 0) + size - position)
      ranked.set(name, (ranked.get(name) ?? 0) + 1)
      if (position === 0) firstPlaces.set(name, (firstPlaces.get(name) ?? 0) + 1)
      else notFirst.get(name)?.push(ballot.from)
      if (position === size - 1) last.get(name)?.push(ballot.from)
    })
  }
  const ordered = [...voters].sort((left, right) => {
    const difference = (points.get(right) ?? 0) - (points.get(left) ?? 0)
    // Join order only lists candidates that share a total; it never ranks them.
    return difference !== 0 ? difference : voters.indexOf(left) - voters.indexOf(right)
  })
  const candidates: TallyCandidate[] = []
  let rank = 0
  let previous: number | undefined
  for (const [index, name] of ordered.entries()) {
    const current = points.get(name) ?? 0
    if (previous === undefined || current !== previous) rank = index + 1
    previous = current
    candidates.push({
      name,
      points: current,
      firstPlaces: firstPlaces.get(name) ?? 0,
      rankedBy: ranked.get(name) ?? 0,
      rank,
      tied: voters.filter(other => (points.get(other) ?? 0) === current).length > 1,
      last: last.get(name) ?? [],
      notFirst: notFirst.get(name) ?? [],
    })
  }
  const scoredBy = Math.max(0, voters.length - 1)
  // Peer-only ballots cannot all name the same first place: the candidate that
  // would collect them cannot vote for itself. The workable reading of unanimity
  // is therefore "first on every ballot that ranked it", and it only says
  // something when exactly one candidate reaches it — a two-member round makes
  // every candidate first on the one ballot that ranks it. Two ballots being
  // literally identical needs no check: each author's list excludes its author,
  // so two distinct authors can never produce the same one.
  const unanimousNames = ballots.length > 1
    ? voters.filter(name => (ranked.get(name) ?? 0) > 0 && firstPlaces.get(name) === ranked.get(name))
    : []
  const unanimous = ballots.length === 0
    ? undefined
    : unanimousNames.length === 1 ? unanimousNames[0] : undefined
  const orderAgreement = agreementOf(ballots)
  // A shared first place on its own is ordinary in a small candidate set, so the
  // orders under it decide whether the round collapsed or merely converged.
  const alarm: TallyAlarm = unanimous === undefined
    ? 'none'
    : orderAgreement !== undefined && orderAgreement >= COLLAPSE_AGREEMENT ? 'collapse' : 'convergence'
  return {
    voters,
    candidates,
    scoredBy,
    maxPoints: scoredBy * scoredBy,
    ballots,
    alarm,
    ...(orderAgreement === undefined ? {} : { orderAgreement }),
    ...(unanimous === undefined ? {} : { unanimousFirst: unanimous }),
  }
}

/**
 * Render one tally for the coordinator to report verbatim.
 * @param swarm - the swarm the tally counted.
 * @param tally - the counted table.
 * @param maxChars - longest one ballot line may carry.
 * @returns the table, the dissent, and the unanimity alarm when it fires.
 */
export function formatTally(swarm: Swarm, tally: Tally, maxChars: number): string {
  const perBallot = Math.max(0, tally.voters.length - 1)
  const lines = [
    `Tally of survey swarm "${swarm.title}": ${tally.voters.length} live members voted, `
      + `${tally.ballots.length} ballots, each ranking ${perBallot} candidate${perBallot === 1 ? '' : 's'}.`,
    'Peer-only Borda: a ballot ranks the live members other than its author, and for a ballot over M candidates rank '
      + `position r (0-based) earns M - r, so no candidate is scored by its own ballot. A candidate can reach ${tally.maxPoints} points here.`,
    '',
    'Ballots:',
    ...tally.ballots.map(ballot => ballotLine(ballot, maxChars)),
    '',
    'Ranking (ties are reported, never broken: equal points share a rank, and the order inside a tie is join order and means nothing):',
    ...tally.candidates.map(candidate => candidateLine(candidate, tally.scoredBy)),
    ...(tally.orderAgreement === undefined
      ? ['Order agreement below the first place: not measurable, because no two ballots ranked two candidates in common.']
      : [`Order agreement below the first place: ${tally.orderAgreement.toFixed(2)} `
        + '(mean pairwise agreement over the candidates two ballots both rank; 1 is the same order).']),
    '',
    'Dissent (which voters ranked each candidate last, and which did not rank it first):',
    ...tally.candidates.map(candidate => dissentLine(candidate, tally.scoredBy)),
  ]
  if (tally.alarm !== 'none' && tally.unanimousFirst !== undefined) {
    const rankedBy = tally.candidates.find(candidate => candidate.name === tally.unanimousFirst)?.rankedBy ?? 0
    const agreement = tally.orderAgreement === undefined
      ? 'the ballots share too few candidates to compare their orders'
      : `the mean order agreement below it is ${tally.orderAgreement.toFixed(2)}`
    const shared = `every ballot that ranked @${tally.unanimousFirst} put it first (${String(rankedBy)} of `
      + `${String(tally.scoredBy)})`
    const warning = 'Not a result to report as agreement either way.'
    lines.push('', tally.alarm === 'collapse'
      ? `Collapse alarm: ${shared}, and ${agreement}: the orders agree, so the lenses produced one answer. ${warning} `
        + 'Re-assign the concept cards so they diverge and run the round again.'
      : `Convergence alarm: ${shared}, but ${agreement}: the lenses stayed apart and still landed on the same first `
        + `choice. ${warning} Report the concentration and the dissent, and ask the user before spending another `
        + 'round, because new concept cards are unlikely to change a shared top choice.')
  }
  return lines.join('\n')
}

/**
 * The signature of the ballots a swarm currently holds.
 * @param swarm - the swarm to inspect.
 * @returns one stable string per ballot, sorted, so an unchanged set signs alike.
 */
export function tallySignature(swarm: Swarm): string {
  return [...swarm.ballots.values()]
    .map(ballot => `${ballot.from}:${String(ballot.at)}:${ballot.ranking.join(',')}`)
    .sort()
    .join('\n')
}

/**
 * Whether the ballots were already tallied unchanged.
 * @param swarm - the swarm to inspect.
 * @returns true when the same ballots were counted and no new one arrived since.
 */
export function tallyRepeated(swarm: Swarm): boolean {
  return LAST_TALLY.get(swarm) === tallySignature(swarm)
}

/**
 * Remember the ballots one tally counted.
 *
 * The guard is per process: a reload forgets the last table, which is why
 * `swarm_tally` also accepts an explicit `revote`.
 * @param swarm - the swarm that was tallied.
 */
export function markTallied(swarm: Swarm): void {
  LAST_TALLY.set(swarm, tallySignature(swarm))
}

/** One ballot as the tally quotes it. */
function ballotLine(ballot: Ballot, maxChars: number): string {
  const ranking = ballot.ranking.length === 0
    ? '(no other live member to rank)'
    : ballot.ranking.map(name => `@${name}`).join(' > ')
  const reasons = Object.entries(ballot.reasons).map(([name, reason]) => `@${name}: ${reason}`).join('; ')
  return clip(`- @${ballot.from}: ${ranking}${reasons === '' ? '' : ` (${reasons})`}`, maxChars)
}

/** One candidate's row of the ranking. */
function candidateLine(candidate: TallyCandidate, scoredBy: number): string {
  const tie = candidate.tied ? ' (tied)' : ''
  return `${String(candidate.rank)}. @${candidate.name} — ${String(candidate.points)} points, `
    + `first on ${String(candidate.firstPlaces)} of ${String(scoredBy)} ballots${tie}`
}

/** One candidate's row of the dissent block. */
function dissentLine(candidate: TallyCandidate, scoredBy: number): string {
  const last = candidate.last.length === 0
    ? ''
    : ` (${candidate.last.map(name => `@${name}`).join(', ')})`
  const notFirst = candidate.notFirst.length === 0
    ? ''
    : ` (${candidate.notFirst.map(name => `@${name}`).join(', ')})`
  return `- @${candidate.name}: ranked last on ${String(candidate.last.length)} of ${String(scoredBy)} ballots${last}; `
    + `not first on ${String(candidate.notFirst.length)} of ${String(scoredBy)} ballots${notFirst}.`
}

/**
 * Mean pairwise agreement of the ballots' orders, below the first place included.
 *
 * Two ballots are compared only on the candidates both ranked, and their shared
 * candidates are scored by how many pairs they order the same way against how
 * many they invert. A single pair is enough to compare; ballots with fewer than
 * two candidates in common are skipped, which is why a two-member round reports
 * no agreement at all.
 * @param ballots - the ballots to compare, in join order.
 * @returns the mean agreement from 0 to 1, or undefined when nothing compares.
 */
function agreementOf(ballots: readonly Ballot[]): number | undefined {
  const scores: number[] = []
  for (let left = 0; left < ballots.length; left += 1) {
    for (let right = left + 1; right < ballots.length; right += 1) {
      const first = ballots[left] as Ballot
      const second = ballots[right] as Ballot
      const position = new Map(second.ranking.map((name, at) => [name, at]))
      const shared = first.ranking.filter(name => position.has(name))
      if (shared.length < 2) continue
      let concordant = 0
      let discordant = 0
      for (let above = 0; above < shared.length; above += 1) {
        for (let below = above + 1; below < shared.length; below += 1) {
          const one = shared[above] as string
          const other = shared[below] as string
          const firstOrder = first.ranking.indexOf(one) - first.ranking.indexOf(other)
          const secondOrder = (position.get(one) ?? 0) - (position.get(other) ?? 0)
          if (firstOrder === 0 || secondOrder === 0) continue
          if (Math.sign(firstOrder) === Math.sign(secondOrder)) concordant += 1
          else discordant += 1
        }
      }
      const pairs = concordant + discordant
      if (pairs > 0) scores.push((concordant - discordant) / pairs)
    }
  }
  if (scores.length === 0) return undefined
  const mean = scores.reduce((sum, value) => sum + value, 0) / scores.length
  return (mean + 1) / 2
}

/**
 * Read one `reasons` argument against the ranking it explains.
 * @param value - the supplied object.
 * @param ranking - the names the voter ranked.
 * @returns one bounded sentence per ranked name.
 * @throws when the value is not a mapping, or an entry is empty, names an
 * unranked member, or is longer than {@link BALLOT_REASON_MAX_CHARS}.
 */
function readReasons(value: unknown, ranking: readonly string[]): Readonly<Record<string, string>> {
  if (value === undefined || value === null) return {}
  if (typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('reasons must be an object mapping a ranked member name to one sentence')
  }
  const reasons: Record<string, string> = {}
  for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
    const name = key.trim().replace(/^@/, '').toLowerCase()
    if (!ranking.includes(name)) throw new Error(`reasons names @${name}, which is not in your ranking`)
    if (typeof entry !== 'string' || entry.trim() === '') {
      throw new Error(`reasons.@${name} must be a non-empty string`)
    }
    if (entry.length > BALLOT_REASON_MAX_CHARS) {
      throw new Error(`reasons.@${name} is longer than ${BALLOT_REASON_MAX_CHARS} characters`)
    }
    reasons[name] = entry.trim()
  }
  return reasons
}
