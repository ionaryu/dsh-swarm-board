/**
 * Stopping a swarm, in one place.
 *
 * `/swarm stop` and the panel's stop route both call {@link stopSwarm}, so the
 * two paths cannot drift into different teardowns: remove every live member,
 * remember the stop so recovery cannot rebuild the swarm in this process, post
 * the runtime notice, and close the record. The notice and the close are the
 * part a reader sees later, so they happen in the same order on both paths.
 * @module dsh-swarm-board/stop
 */

import {
  liveMembers,
  markStoppedRoot,
  persistSwarm,
  stopMember,
  type StopAuthority,
  type SwarmRuntime,
} from './runtime.ts'
import type { StopReport } from './snapshot-types.ts'
import type { Swarm } from './types.ts'

/**
 * Stop a swarm: remove every live member, then close it.
 * @param runtime - services, store, and configuration.
 * @param swarm - the swarm to stop.
 * @param authority - who authorized the stop.
 * @returns how many removals were attempted and which sessions may still run.
 */
export async function stopSwarm(
  runtime: SwarmRuntime,
  swarm: Swarm,
  authority: StopAuthority,
): Promise<StopReport> {
  const failures: string[] = []
  let removed = 0
  let idle = 0
  for (const member of liveMembers(swarm)) {
    const outcome = await stopMember(runtime, swarm, member, authority)
    removed += 1
    if (outcome.idleWithoutActivation) idle += 1
    if (!(outcome.interrupted && (outcome.released || outcome.idleWithoutActivation))) {
      failures.push(`@${outcome.name}: ${outcome.failures.join('; ')}`)
    }
  }
  // Remember the stop so recovery cannot rebuild this swarm in the same process.
  markStoppedRoot(swarm.coordinatorId)
  runtime.store.append(swarm, {
    from: 'swarm',
    to: [],
    text: 'stopped by the user',
    time: runtime.store.now(),
    notice: true,
  })
  runtime.store.close(swarm)
  // The closed record is what a restart reads: the swarm stays stopped.
  await persistSwarm(runtime, swarm)
  return { removed, idle, failures }
}
