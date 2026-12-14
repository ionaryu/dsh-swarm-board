/**
 * Small bounded caches for the panel's read path.
 *
 * Every cache the route keeps is bounded twice: by entry count (so a long-lived
 * host cannot accumulate state for conversations nobody watches) and, where a
 * value goes stale, by a time-to-live. Values may themselves be `undefined`
 * (a session with no goal, a conversation with no posts), so entries are stored
 * wrapped rather than relying on `undefined` as a miss.
 * @module dsh-swarm-board/lru
 */

/** One stored value with the time it was read. */
export interface Cached<V> {
  readonly at: number
  readonly value: V
}

/** Insertion-ordered map that evicts the least recently read entry first. */
export class LruCache<K, V> {
  private readonly entries = new Map<K, V>()

  /**
   * @param limit - most entries kept at once; must be positive.
   */
  constructor(private readonly limit: number) {
    if (!Number.isInteger(limit) || limit < 1) throw new Error('lru: limit must be a positive integer')
  }

  /** Entries currently held. */
  get size(): number {
    return this.entries.size
  }

  /**
   * Read one entry, marking it most recently used.
   * @param key - entry key.
   * @returns the value, or `undefined` when absent.
   */
  get(key: K): V | undefined {
    const value = this.entries.get(key)
    if (value === undefined) return undefined
    // Refresh recency: delete then re-set moves the key to the end.
    this.entries.delete(key)
    this.entries.set(key, value)
    return value
  }

  /**
   * Store one entry, evicting the least recently read when the limit is reached.
   * @param key - entry key.
   * @param value - value to store.
   */
  set(key: K, value: V): void {
    this.entries.delete(key)
    this.entries.set(key, value)
    if (this.entries.size <= this.limit) return
    const oldest = this.entries.keys().next()
    if (!oldest.done) this.entries.delete(oldest.value)
  }

  /**
   * Drop one entry.
   * @param key - entry key.
   * @returns whether an entry was held under it.
   */
  delete(key: K): boolean {
    return this.entries.delete(key)
  }

  /** Drop every entry. */
  clear(): void {
    this.entries.clear()
  }
}

/** A count-bounded cache whose entries also expire. */
export class TtlLruCache<K, V> {
  private readonly entries: LruCache<K, Cached<V>>

  /**
   * @param limit - most entries kept at once.
   * @param ttlMs - how long one entry stays usable.
   */
  constructor(limit: number, private readonly ttlMs: number) {
    this.entries = new LruCache(limit)
  }

  /** Entries currently held, expired or not. */
  get size(): number {
    return this.entries.size
  }

  /**
   * Read one unexpired entry.
   * @param key - entry key.
   * @param now - current time in epoch milliseconds.
   * @returns the entry, or `undefined` when absent or expired.
   */
  get(key: K, now: number = Date.now()): Cached<V> | undefined {
    const hit = this.entries.get(key)
    if (hit === undefined) return undefined
    if (hit.at + this.ttlMs > now) return hit
    // An expired entry is dropped rather than left to age in place. Keeping it
    // would charge the limit for a dead value, and the read above has just
    // marked it most recently used, so it would outlive entries still in use.
    this.entries.delete(key)
    return undefined
  }

  /**
   * Store one entry.
   * @param key - entry key.
   * @param value - value to store.
   * @param now - current time in epoch milliseconds.
   */
  set(key: K, value: V, now: number = Date.now()): void {
    this.entries.set(key, { at: now, value })
  }
}
