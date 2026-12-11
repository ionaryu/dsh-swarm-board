/**
 * File persistence for one deployment's swarm boards.
 *
 * The plugin cannot use the platform's storage domain without a runtime import
 * of a harness package, so it writes plain JSON files of its own: one file per
 * coordinator session, replaced atomically so a crash leaves either the old
 * board or the new one, never half of either. Writes are serialized per file,
 * and every failure is reported as a warning: a board that cannot be saved must
 * never fail the tool call that produced it.
 * @module dsh-swarm-board/persist
 */

import { mkdir, readdir, readFile, rename, stat, unlink, writeFile } from 'node:fs/promises'
import { basename, join } from 'node:path'
import type { Ballot, BoardPost, MemberRole, Swarm, SwarmMember, SwarmMode } from './types.ts'

/** Format version this build writes and reads; any other is ignored. */
export const PERSIST_VERSION = 1

/** Milliseconds in one day, for the retention window. */
const DAY_MS = 86_400_000

/** Distinguishes the temporary files of concurrent writers in one process. */
let writeCounter = 0

/** One member as the file records it. */
export interface PersistedMember {
  readonly name: string
  readonly role: SwarmMember['role']
  readonly sessionId: string
  readonly brief: string
  /** The concept card the member owns; a work swarm writes none. */
  readonly concept?: string
  readonly createdAt: number
  readonly state: SwarmMember['state']
}

/** One ballot as the file records it. */
export interface PersistedBallot {
  readonly from: string
  readonly ranking: readonly string[]
  readonly reasons: Readonly<Record<string, string>>
  readonly at: number
}

/** One post as the file records it. */
export interface PersistedPost {
  readonly seq: number
  readonly from: string
  readonly to: readonly string[]
  readonly text: string
  readonly time: number
  readonly notice?: true
  readonly delivery?: readonly {
    readonly name: string
    readonly sessionId?: string
    readonly outcome: 'delivered' | 'failed'
    readonly code?: string
    readonly reason?: string
  }[]
}

/** The saved record of one swarm. */
export interface PersistedSwarm {
  readonly v: typeof PERSIST_VERSION
  /** When the file was last written, in epoch milliseconds. */
  readonly savedAt: number
  readonly swarm: {
    /**
     * The session that coordinates this board.
     *
     * A member session looks its board up by membership, so the owner cannot be
     * inferred from the caller: a file that named the caller would make that
     * member the coordinator after a restore. Files written before this field
     * existed are owned by their file name (see {@link StoredRecord}).
     */
    readonly coordinatorId: string
    readonly title: string
    readonly task: string
    readonly provider: string
    readonly createdAt: number
    readonly closed: boolean
    /** Posts the board limit had dropped when this file was written. */
    readonly dropped: number
    readonly members: readonly PersistedMember[]
    readonly posts: readonly PersistedPost[]
    /** Which mode the swarm ran; a file from before survey omits it and means `work`. */
    readonly mode?: SwarmMode
    /** Ballots cast; a file from before survey omits them and means none. */
    readonly ballots?: readonly PersistedBallot[]
  }
}

/**
 * A record as it may appear on disk.
 *
 * `coordinatorId` and `dropped` were added after the first release, so a file
 * written by an older build lacks them; reading such a file is not corruption,
 * and the read fills both in before handing the record on.
 */
type StoredRecord = Omit<PersistedSwarm, 'swarm'> & {
  readonly swarm: Omit<PersistedSwarm['swarm'], 'coordinatorId' | 'dropped'> & {
    readonly coordinatorId?: string
    readonly dropped?: number
  }
}

/** What one files collection needs to know. */
export interface SwarmFilesOptions {
  /** Directory holding one file per coordinator session. */
  readonly dir: string
  /** Days a file is kept; 0 keeps every file. */
  readonly days: number
  /** Clock, for retention and for the saved timestamp. */
  readonly now: () => number
  /** Reports a failure that must not fail the caller. */
  readonly warn: (message: string, error?: unknown) => void
}

/** One swarm file collection on disk. */
export class SwarmFiles {
  private readonly options: SwarmFilesOptions
  /** One write chain per file, so two saves never interleave. */
  private readonly chains = new Map<string, Promise<void>>()

  /**
   * @param options - directory, retention, clock, and the warning sink.
   */
  constructor(options: SwarmFilesOptions) {
    this.options = options
  }

  /** The directory this collection writes to. */
  get dir(): string {
    return this.options.dir
  }

  /**
   * The file one coordinator's board lives in.
   * @param coordinatorId - the coordinator's session id.
   * @returns the absolute path, with path separators and odd characters removed.
   */
  pathFor(coordinatorId: string): string {
    const safe = coordinatorId.replace(/[^A-Za-z0-9._-]/g, '_')
    return join(this.options.dir, `${safe}.json`)
  }

  /**
   * Read one coordinator's saved board.
   * @param coordinatorId - the coordinator's session id.
   * @returns the record, or undefined when there is none, when it is unreadable,
   * or when it was written by a format this build does not know.
   */
  async load(coordinatorId: string): Promise<PersistedSwarm | undefined> {
    return this.readFile(this.pathFor(coordinatorId))
  }

  /**
   * Read the saved board that names one session, coordinator or member.
   * @param sessionId - the session to look up.
   * @returns the record, or undefined when no file mentions that session.
   */
  async loadForSession(sessionId: string): Promise<PersistedSwarm | undefined> {
    const own = await this.load(sessionId)
    if (own !== undefined) return own
    let names: string[]
    try {
      names = await readdir(this.options.dir)
    } catch (error) {
      // A missing directory is the same as an empty one.
      if (codeOf(error) !== 'ENOENT') this.options.warn('could not list the swarm state directory', error)
      return undefined
    }
    for (const name of names) {
      if (!name.endsWith('.json')) continue
      const record = await this.readFile(join(this.options.dir, name))
      if (record === undefined) continue
      if (record.swarm.coordinatorId === sessionId) return record
      if (record.swarm.members.some(member => member.sessionId === sessionId)) return record
    }
    return undefined
  }

  /**
   * Write one swarm's board, replacing the previous file atomically.
   *
   * The save is queued behind any earlier save of the same file so two calls
   * cannot interleave their temporary files; the promise resolves once this
   * board is on disk, which is what makes a returned post durable.
   * @param swarm - the swarm to save.
   * @returns when the file has been replaced, or when a failure was reported.
   */
  async save(swarm: Swarm): Promise<void> {
    const path = this.pathFor(swarm.coordinatorId)
    const record = recordOf(swarm, this.options.now())
    const previous = this.chains.get(path) ?? Promise.resolve()
    const next = previous.then(async () => {
      await this.write(path, record)
    })
    const settled = next.catch(() => undefined)
    this.chains.set(path, settled)
    try {
      await next
    } finally {
      // Only the newest save of a file owns its chain entry: an older save that
      // finishes later must not delete the queue behind it, and a finished
      // entry must not stay in the map for the life of the process.
      if (this.chains.get(path) === settled) this.chains.delete(path)
    }
  }

  /**
   * Delete files older than the retention window.
   *
   * Called once when the plugin mounts: a deployment that keeps its state
   * directory for years still prunes, and a read-only directory only produces
   * one warning.
   * @returns when the sweep finished, whatever it managed to delete.
   */
  async prune(): Promise<void> {
    if (this.options.days <= 0) return
    const cutoff = this.options.now() - this.options.days * DAY_MS
    let names: string[]
    try {
      names = await readdir(this.options.dir)
    } catch (error) {
      if (codeOf(error) !== 'ENOENT') this.options.warn('could not list the swarm state directory to prune it', error)
      return
    }
    for (const name of names) {
      if (!name.endsWith('.json')) continue
      const path = join(this.options.dir, name)
      try {
        const info = await stat(path)
        if (info.mtimeMs < cutoff) await unlink(path)
      } catch (error) {
        if (codeOf(error) === 'ENOENT') continue
        this.options.warn(`could not prune ${name} from the swarm state directory`, error)
      }
    }
  }

  /**
   * Read and validate one record.
   * @param path - the file to read.
   * @returns the record, or undefined when it is missing, corrupt, or of an
   * unknown version. A corrupt file is renamed so the next read starts clean.
   */
  private async readFile(path: string): Promise<PersistedSwarm | undefined> {
    let text: string
    try {
      text = await readFile(path, 'utf8')
    } catch (error) {
      if (codeOf(error) !== 'ENOENT') this.options.warn(`could not read ${path}`, error)
      return undefined
    }
    let parsed: unknown
    try {
      parsed = JSON.parse(text)
    } catch (error) {
      this.options.warn(`${path} is not valid JSON, so the board it held was ignored`, error)
      await this.renameCorrupt(path)
      return undefined
    }
    if (typeof parsed !== 'object' || parsed === null || !('v' in parsed)) {
      this.options.warn(`${path} has no format version, so the board it held was ignored`)
      await this.renameCorrupt(path)
      return undefined
    }
    const version = (parsed as { v: unknown }).v
    if (version !== PERSIST_VERSION) {
      // A newer build's file is left untouched: guessing its meaning would
      // restore a board this build cannot read.
      this.options.warn(`${path} uses format ${String(version)}, which this build does not read; it was ignored`)
      return undefined
    }
    const record = parsed as StoredRecord
    if (!isRecord(record)) {
      this.options.warn(`${path} is not a swarm board, so it was ignored`)
      await this.renameCorrupt(path)
      return undefined
    }
    // A file from before the owner field existed is owned by the coordinator
    // whose name the file carries; that is the only identity it recorded.
    return {
      ...record,
      swarm: {
        ...record.swarm,
        coordinatorId: record.swarm.coordinatorId ?? ownerOf(path),
        dropped: record.swarm.dropped ?? 0,
        // A file written before survey existed is a work swarm with no ballots.
        mode: record.swarm.mode ?? 'work',
        ballots: record.swarm.ballots ?? [],
      },
    }
  }

  /**
   * Write one record through a temporary file and a rename.
   * @param path - the destination.
   * @param record - the board to write.
   * @returns when the rename finished.
   */
  private async write(path: string, record: PersistedSwarm): Promise<void> {
    // A unique temporary name: two hosts sharing one state directory would
    // otherwise write the same temporary file and corrupt each other's board.
    const temporary = `${path}.${String(process.pid)}.${String(++writeCounter)}.tmp`
    try {
      await mkdir(this.options.dir, { recursive: true })
      await writeFile(temporary, `${JSON.stringify(record)}\n`, 'utf8')
      await renameRetrying(temporary, path)
    } catch (error) {
      this.options.warn(`could not save the swarm board to ${path}`, error)
      try {
        await unlink(temporary)
      } catch {
        // Nothing to clean up: the write never created a temporary file.
      }
    }
  }

  /**
   * Move an unreadable file aside so it is read once, not on every load.
   * @param path - the file to rename.
   * @returns when the rename finished.
   */
  private async renameCorrupt(path: string): Promise<void> {
    try {
      await rename(path, `${path}.corrupt`)
    } catch (error) {
      if (codeOf(error) === 'ENOENT') return
      this.options.warn(`could not move the unreadable swarm file ${path} aside`, error)
    }
  }
}

/**
 * Build the record one swarm saves as.
 * @param swarm - the swarm to record.
 * @param savedAt - the write's timestamp.
 * @returns the record, with delivery outcomes the empty case omits.
 */
export function recordOf(swarm: Swarm, savedAt: number): PersistedSwarm {
  return {
    v: PERSIST_VERSION,
    savedAt,
    swarm: {
      coordinatorId: swarm.coordinatorId,
      title: swarm.title,
      task: swarm.task,
      provider: swarm.provider,
      createdAt: swarm.createdAt,
      closed: swarm.closed,
      dropped: swarm.droppedPosts,
      members: [...swarm.members.values()].map(member => ({
        name: member.name,
        role: member.role,
        sessionId: member.sessionId,
        brief: member.brief,
        // A work swarm records no concept unless one was given to the member.
        ...(member.concept === undefined ? {} : { concept: member.concept }),
        createdAt: member.createdAt,
        state: member.state,
      })),
      posts: swarm.posts.map(post => postOf(post)),
      // The new fields stay out of the file when they carry nothing, so a work
      // swarm writes the same record it wrote before survey existed.
      ...(swarm.mode === 'work' ? {} : { mode: swarm.mode }),
      ...(swarm.ballots.size === 0 ? {} : { ballots: [...swarm.ballots.values()].map(ballot => ballotOf(ballot)) }),
    },
  }
}

/**
 * One ballot as the file records it.
 * @param ballot - the stored ballot.
 * @returns the ballot, with its ranking and reasons copied.
 */
function ballotOf(ballot: Ballot): PersistedBallot {
  return {
    from: ballot.from,
    ranking: [...ballot.ranking],
    reasons: { ...ballot.reasons },
    at: ballot.at,
  }
}

/**
 * One post as the file records it.
 * @param post - the stored post.
 * @returns the post, without the fields an ordinary post leaves empty.
 */
function postOf(post: BoardPost): PersistedPost {
  const record: PersistedPost = {
    seq: post.seq,
    from: post.from,
    to: [...post.to],
    text: post.text,
    time: post.time,
    ...(post.notice === true ? { notice: true as const } : {}),
  }
  return post.delivery.length === 0
    ? record
    : {
      ...record,
      delivery: post.delivery.map(entry => ({
        name: entry.name,
        ...(entry.sessionId === undefined ? {} : { sessionId: entry.sessionId }),
        outcome: entry.outcome,
        ...(entry.code === undefined ? {} : { code: entry.code }),
        ...(entry.reason === undefined ? {} : { reason: entry.reason }),
      })),
    }
}

/**
 * Whether a parsed file has the fields a board needs.
 * @param record - the parsed value.
 * @returns whether it can be restored.
 */
function isRecord(record: StoredRecord): boolean {
  const swarm = record.swarm
  if (swarm === null || typeof swarm !== 'object') return false
  // An empty owner names nobody, and a dropped count is a count of posts.
  if (swarm.coordinatorId !== undefined
    && (typeof swarm.coordinatorId !== 'string' || swarm.coordinatorId === '')) return false
  if (swarm.dropped !== undefined && !(Number.isInteger(swarm.dropped) && swarm.dropped >= 0)) return false
  if (swarm.mode !== undefined && swarm.mode !== 'work' && swarm.mode !== 'survey') return false
  if (typeof swarm.title !== 'string' || typeof swarm.task !== 'string') return false
  if (typeof swarm.provider !== 'string' || typeof swarm.createdAt !== 'number') return false
  if (typeof swarm.closed !== 'boolean') return false
  if (!Array.isArray(swarm.members) || !Array.isArray(swarm.posts)) return false
  for (const member of swarm.members) {
    if (typeof member?.name !== 'string' || typeof member.sessionId !== 'string') return false
    if (!isMemberRole(member.role)) return false
    if (member.state !== 'running' && member.state !== 'waiting' && member.state !== 'killed') return false
    if (typeof member.brief !== 'string' || typeof member.createdAt !== 'number') return false
    if (member.concept !== undefined && (typeof member.concept !== 'string' || member.concept === '')) return false
  }
  if (swarm.ballots !== undefined) {
    if (!Array.isArray(swarm.ballots)) return false
    for (const ballot of swarm.ballots) {
      if (ballot === null || typeof ballot !== 'object') return false
      if (typeof ballot.from !== 'string' || ballot.from === '') return false
      if (typeof ballot.at !== 'number') return false
      if (!Array.isArray(ballot.ranking)) return false
      if (!ballot.ranking.every((name: unknown) => typeof name === 'string' && name !== '')) return false
      if (ballot.reasons === null || typeof ballot.reasons !== 'object' || Array.isArray(ballot.reasons)) return false
      if (Object.values(ballot.reasons).some((reason: unknown) => typeof reason !== 'string')) return false
    }
  }
  for (const post of swarm.posts) {
    if (typeof post?.seq !== 'number' || typeof post.from !== 'string' || typeof post.text !== 'string') return false
    if (typeof post.time !== 'number' || !Array.isArray(post.to)) return false
    if (!post.to.every((name: unknown) => typeof name === 'string')) return false
    if (post.notice !== undefined && post.notice !== true) return false
    if (post.delivery === undefined) continue
    if (!Array.isArray(post.delivery)) return false
    for (const entry of post.delivery) {
      if (entry === null || typeof entry !== 'object') return false
      if (typeof entry.name !== 'string') return false
      if (entry.outcome !== 'delivered' && entry.outcome !== 'failed') return false
      if (entry.sessionId !== undefined && typeof entry.sessionId !== 'string') return false
      if (entry.code !== undefined && typeof entry.code !== 'string') return false
      if (entry.reason !== undefined && typeof entry.reason !== 'string') return false
    }
  }
  return true
}

/**
 * Whether a parsed role field is one this plugin writes.
 * @param value - the parsed value.
 * @returns whether it is a member role.
 */
function isMemberRole(value: unknown): value is MemberRole {
  return value === 'worker' || value === 'verifier' || value === 'monitor' || value === 'auditor'
}

/**
 * Rename a temporary file over its destination, riding out a sharing violation.
 *
 * Windows refuses a rename while another handle holds the destination open for
 * reading, which a concurrent `loadForSession` can do; retrying briefly turns
 * that into the save it would have been a moment later instead of a warning.
 * @param temporary - the file just written.
 * @param path - the destination.
 * @returns when the destination was replaced.
 */
async function renameRetrying(temporary: string, path: string): Promise<void> {
  for (let attempt = 0; ; attempt += 1) {
    try {
      await rename(temporary, path)
      return
    } catch (error) {
      const code = codeOf(error)
      const retryable = code === 'EPERM' || code === 'EBUSY' || code === 'EACCES'
      if (!retryable || attempt >= 2) throw error
      await new Promise<void>((resolve) => { setTimeout(resolve, 10 * (attempt + 1)) })
    }
  }
}

/**
 * The coordinator a file is named after.
 *
 * Only legacy files need this: the file name is a sanitized session id, which
 * is exact for the ids the host issues.
 * @param path - the file's path.
 * @returns the owner the file name records.
 */
function ownerOf(path: string): string {
  const name = basename(path)
  return name.endsWith('.json') ? name.slice(0, -'.json'.length) : name
}

/**
 * The `code` one node error reports, when it carries one.
 * @param error - the thrown value.
 * @returns the error code, or undefined.
 */
function codeOf(error: unknown): string | undefined {
  if (typeof error !== 'object' || error === null || !('code' in error)) return undefined
  const code = (error as { code?: unknown }).code
  return typeof code === 'string' ? code : undefined
}
