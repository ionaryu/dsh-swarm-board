/**
 * In-memory swarm state for one host process.
 *
 * The swarm itself is conversation state the model owns; this store only
 * numbers the board, keeps member sessions addressable, and answers what a
 * member is allowed to do next. Session logs keep every delivered post and
 * every tool result, so the store never has to survive a restart for the
 * transcript to stay complete; it is rebuilt on demand from the subagent
 * catalog when a member keeps working after a reload.
 * @module dsh-swarm-board/store
 */

import type {
  Ballot,
  BoardPost,
  DeliveryOutcome,
  Swarm,
  SwarmMode,
  SwarmMember,
  UnreadableBranch,
} from './types.ts'

/** What one store keeps and how much of it. */
export interface SwarmStoreOptions {
  /** Retained posts per swarm, oldest dropped first. */
  readonly boardLimit: number
  /** Clock used for timestamps; tests supply a fixed one. */
  readonly now: () => number
}

/** A post before the store assigns its sequence number and delivery record. */
export type NewPost = Omit<BoardPost, 'seq' | 'delivery'>

/** The part of the board one store still holds, and how much it lost. */
export interface BoardSpan {
  /** Sequence of the oldest held post; 0 when nothing is held. */
  readonly first: number
  /** Sequence of the newest held post; 0 when nothing is held. */
  readonly last: number
  /** How many posts this swarm ever wrote. */
  readonly written: number
  /** How many of them the board limit dropped. */
  readonly dropped: number
}

/** What one swarm is created from. */
export interface NewSwarm {
  readonly title: string
  readonly task: string
  /** Which mode the swarm runs; `work` when the caller does not name one. */
  readonly mode?: SwarmMode
  readonly coordinatorId: string
  readonly provider: string
  /** Membership came from the subagent catalog, not from this process's memory. */
  readonly recovered?: boolean
  /** The board came from its file on disk rather than from this session's log. */
  readonly restored?: boolean
  /** Unreadable catalog branches the recovery read reported. */
  readonly unreadable?: readonly UnreadableBranch[]
}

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
  create(input: NewSwarm): Swarm {
    const swarm: Swarm = {
      title: input.title,
      task: input.task,
      mode: input.mode ?? 'work',
      coordinatorId: input.coordinatorId,
      provider: input.provider,
      createdAt: this.now(),
      members: new Map(),
      ballots: new Map(),
      posts: [],
      closed: false,
      nextSeq: 1,
      droppedPosts: 0,
      recovered: input.recovered ?? false,
      restored: input.restored ?? false,
      ...(input.unreadable === undefined ? {} : { unreadable: input.unreadable }),
    }
    this.byCoordinator.set(input.coordinatorId, swarm)
    return swarm
  }

  /**
   * Rebuild a swarm from its saved record.
   *
   * The sequence counter continues after the newest saved post, so a restored
   * board keeps numbering without reusing a number a member already saw.
   * @param input - the saved fields and the posts the file held.
   * @returns the restored swarm, indexed for its coordinator and members.
   */
  restore(input: {
    readonly title: string
    readonly task: string
    /** Which mode the swarm ran; a file from before survey restores as `work`. */
    readonly mode?: SwarmMode
    readonly coordinatorId: string
    readonly provider: string
    readonly createdAt: number
    readonly closed: boolean
    /** Posts the saved board had already dropped; an older file omits it. */
    readonly droppedPosts?: number
    /** Ballots the saved record held; an older file omits them. */
    readonly ballots?: readonly Ballot[]
    readonly members: readonly SwarmMember[]
    readonly posts: readonly BoardPost[]
  }): Swarm {
    const swarm: Swarm = {
      title: input.title,
      task: input.task,
      mode: input.mode ?? 'work',
      coordinatorId: input.coordinatorId,
      provider: input.provider,
      createdAt: input.createdAt,
      members: new Map(),
      ballots: new Map((input.ballots ?? []).map(ballot => [ballot.from, ballot])),
      posts: [...input.posts],
      closed: input.closed,
      nextSeq: (input.posts.at(-1)?.seq ?? 0) + 1,
      droppedPosts: input.droppedPosts ?? 0,
      recovered: false,
      restored: true,
    }
    this.byCoordinator.set(input.coordinatorId, swarm)
    for (const member of input.members) {
      swarm.members.set(member.name, member)
      // A killed member owns no live session, so it must not answer for one.
      if (member.state !== 'killed') this.byMember.set(member.sessionId, swarm)
    }
    // The limit can have changed while the process was down, and a restored
    // board must not start out larger than the one the store enforces.
    this.trim(swarm)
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
   * Mark a member removed and stop resolving its session to this swarm.
   *
   * The member record stays so the board can report it and so its name keeps
   * failing for replacement work; only the session index is dropped, which is
   * what makes a later tool call from that session unreachable. A ballot the
   * member cast goes with it: a removed member is no longer part of the round.
   * @param swarm - the owning swarm.
   * @param name - the member to remove.
   * @returns the removed member, or undefined when no member has that name.
   */
  killMember(swarm: Swarm, name: string): SwarmMember | undefined {
    const member = swarm.members.get(name)
    if (member === undefined) return undefined
    member.state = 'killed'
    swarm.ballots.delete(name)
    if (this.byMember.get(member.sessionId) === swarm) this.byMember.delete(member.sessionId)
    return member
  }

  /**
   * Record one ballot, replacing the voter's earlier one.
   * @param swarm - the owning swarm.
   * @param ballot - the ballot as its author cast it.
   */
  recordBallot(swarm: Swarm, ballot: Ballot): void {
    swarm.ballots.set(ballot.from, ballot)
  }

  /**
   * Replace one live member's concept card.
   *
   * A survey re-runs a round with new lenses, and a member that already exists
   * can take the new card: only the member record changes, so the session keeps
   * its history instead of being torn down and started again.
   * @param swarm - the owning swarm.
   * @param name - the member whose card changes.
   * @param concept - the new card, already validated as distinct.
   * @returns the member, or undefined when no live member has that name.
   */
  setConcept(swarm: Swarm, name: string, concept: string): SwarmMember | undefined {
    const member = swarm.members.get(name)
    if (member === undefined || member.state === 'killed') return undefined
    member.concept = concept
    return member
  }

  /**
   * Append one post, assigning the next sequence number and trimming the board.
   * @param swarm - the owning swarm.
   * @param post - the post body, sender, recipients, and time.
   * @returns the stored post with its sequence number and an empty delivery record.
   */
  append(swarm: Swarm, post: NewPost): BoardPost {
    const stored: BoardPost = { ...post, seq: swarm.nextSeq, delivery: [] }
    swarm.nextSeq += 1
    swarm.posts.push(stored)
    this.trim(swarm)
    return stored
  }

  /**
   * Record what delivery reached for one stored post.
   * @param swarm - the owning swarm.
   * @param post - the post as {@link append} returned it.
   * @param delivery - one outcome per recipient.
   * @returns the stored post carrying the delivery record.
   */
  setDelivery(swarm: Swarm, post: BoardPost, delivery: readonly DeliveryOutcome[]): BoardPost {
    const stored: BoardPost = { ...post, delivery }
    const at = swarm.posts.indexOf(post)
    if (at >= 0) swarm.posts[at] = stored
    return stored
  }

  /**
   * Describe the retained board window and what the limit dropped.
   * @param swarm - the swarm to inspect.
   * @returns the held span, the number of posts ever written, and the dropped count.
   */
  span(swarm: Swarm): BoardSpan {
    return {
      first: swarm.posts[0]?.seq ?? 0,
      last: swarm.posts[swarm.posts.length - 1]?.seq ?? 0,
      written: swarm.nextSeq - 1,
      dropped: swarm.droppedPosts,
    }
  }

  /**
   * Mark a swarm finished so later commands can start another.
   * @param swarm - the swarm to close.
   */
  close(swarm: Swarm): void {
    swarm.closed = true
  }

  /**
   * Drop the oldest posts beyond the configured limit and count them.
   * @param swarm - the swarm whose board to trim.
   */
  private trim(swarm: Swarm): void {
    const excess = swarm.posts.length - this.options.boardLimit
    if (excess <= 0) return
    swarm.posts.splice(0, excess)
    swarm.droppedPosts += excess
  }
}
