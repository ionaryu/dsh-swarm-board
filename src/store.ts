/**
 * In-memory swarm state for one host process.
 *
 * The swarm itself is conversation state the model owns; this store only
 * numbers the board, keeps member sessions addressable, and answers what a
 * member is allowed to do next. Session logs keep every delivered post and
 * every tool result, so the store never has to survive a restart for the
 * transcript to stay complete; it is rebuilt on demand from the subagent
 * catalog when a member keeps working after a reload.
 * @module dsh-swarm/store
 */

import type { BoardPost, Swarm, SwarmMember } from './types.ts'

/** What one store keeps and how much of it. */
export interface SwarmStoreOptions {
  /** Retained posts per swarm, oldest dropped first. */
  readonly boardLimit: number
  /** Clock used for timestamps; tests supply a fixed one. */
  readonly now: () => number
}

/** A post before the store assigns its sequence number. */
export type NewPost = Omit<BoardPost, 'seq'>

/** Swarms owned by this process, indexed by coordinator and member session. */
export class SwarmStore {
  private readonly byCoordinator = new Map<string, Swarm>()
  private readonly byMember = new Map<string, Swarm>()
  private readonly options: SwarmStoreOptions

  /**
   * @param options - retention and clock choices.
   */
  constructor(options: SwarmStoreOptions) {
    this.options = options
  }

  /** The current time, in epoch milliseconds. */
  now(): number {
    return this.options.now()
  }

  /**
   * Start a swarm for one conversation.
   * @param input - title, task, owning coordinator session, and subagent provider.
   * @returns the created swarm.
   */
  create(input: {
    readonly title: string
    readonly task: string
    readonly coordinatorId: string
    readonly provider: string
  }): Swarm {
    const swarm: Swarm = {
      title: input.title,
      task: input.task,
      coordinatorId: input.coordinatorId,
      provider: input.provider,
      createdAt: this.now(),
      members: new Map(),
      posts: [],
      closed: false,
      nextSeq: 1,
    }
    this.byCoordinator.set(input.coordinatorId, swarm)
    return swarm
  }

  /**
   * Find the swarm a conversation coordinates.
   * @param sessionId - the coordinator's session id.
   * @returns the swarm, or undefined when this conversation has none.
   */
  forCoordinator(sessionId: string): Swarm | undefined {
    return this.byCoordinator.get(sessionId)
  }

  /**
   * Find the swarm a member belongs to.
   * @param sessionId - a member's session id.
   * @returns the swarm, or undefined when the session is no member.
   */
  forMember(sessionId: string): Swarm | undefined {
    return this.byMember.get(sessionId)
  }

  /**
   * Find the swarm addressable from one session, coordinator or member.
   * @param sessionId - the calling session id.
   * @returns the swarm, or undefined when the session is outside every swarm.
   */
  for(sessionId: string): Swarm | undefined {
    return this.forCoordinator(sessionId) ?? this.forMember(sessionId)
  }

  /**
   * Register a live member and index its session.
   * @param swarm - the owning swarm.
   * @param member - the member to add.
   */
  addMember(swarm: Swarm, member: SwarmMember): void {
    swarm.members.set(member.name, member)
    this.byMember.set(member.sessionId, swarm)
  }

  /**
   * Append one post, assigning the next sequence number and trimming the board.
   * @param swarm - the owning swarm.
   * @param post - the post body, sender, recipients, and time.
   * @returns the stored post with its sequence number.
   */
  append(swarm: Swarm, post: NewPost): BoardPost {
    const stored: BoardPost = { ...post, seq: swarm.nextSeq }
    swarm.nextSeq += 1
    swarm.posts.push(stored)
    const excess = swarm.posts.length - this.options.boardLimit
    if (excess > 0) swarm.posts.splice(0, excess)
    return stored
  }

  /**
   * Mark a swarm finished so later commands can start another.
   * @param swarm - the swarm to close.
   */
  close(swarm: Swarm): void {
    swarm.closed = true
  }
}
