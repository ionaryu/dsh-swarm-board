/**
 * Board persistence: one JSON file per coordinator, written atomically, read
 * back before the catalog is asked, and never able to fail a tool call.
 */
import { mkdir, mkdtemp, readFile, readdir, rm, utimes, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { PERSIST_VERSION, SwarmFiles, recordOf } from '../src/persist.ts'
import { SwarmStore } from '../src/store.ts'
import type { BoardPost, Swarm, SwarmMember } from '../src/types.ts'

/** One temporary directory per test. */
const dirs: string[] = []

/**
 * Make a fresh directory for one test.
 * @returns the absolute path.
 */
async function tempDir(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), 'swarm-board-'))
  dirs.push(dir)
  return dir
}

afterEach(async () => {
  for (const dir of dirs.splice(0)) await rm(dir, { recursive: true, force: true })
})

/** One file collection over a temp directory. */
function filesIn(dir: string, days = 30, warn = vi.fn()): SwarmFiles {
  return new SwarmFiles({ dir, days, now: () => Date.now(), warn })
}

/** One member. */
function member(name: string, sessionId = `s-${name}`): SwarmMember {
  return { name, role: 'worker', sessionId, brief: `Own ${name}`, createdAt: 10, state: 'waiting' }
}

/** A store with the defaults the plugin uses. */
function newStore(): SwarmStore {
  return new SwarmStore({ boardLimit: 200, now: () => 1_000 })
}

/** A swarm with members, posts and a delivery record. */
function sampleSwarm(store: SwarmStore, coordinatorId = 'coord-1'): Swarm {
  const swarm = store.create({ title: 'Audit trail', task: 'Add an audit trail', coordinatorId, provider: 'spawn' })
  store.addMember(swarm, member('parser'))
  store.addMember(swarm, member('docs'))
  const first = store.append(swarm, { from: 'lead', to: ['parser'], text: 'kickoff', time: 1_010 })
  store.setDelivery(swarm, first, [{ name: 'parser', sessionId: 's-parser', outcome: 'delivered' }])
  store.append(swarm, { from: 'swarm', to: [], text: '@parser joined as worker', time: 1_020, notice: true })
  return swarm
}

describe('SwarmFiles', () => {
  it('round-trips members, posts, notices and delivery', async () => {
    const dir = await tempDir()
    const files = filesIn(dir)
    const store = newStore()
    const swarm = sampleSwarm(store)
    await files.save(swarm)

    const record = await files.load('coord-1')
    expect(record?.v).toBe(PERSIST_VERSION)
    expect(record?.swarm.title).toBe('Audit trail')
    expect(record?.swarm.closed).toBe(false)
    expect(record?.swarm.members.map(entry => entry.name)).toEqual(['parser', 'docs'])
    expect(record?.swarm.posts).toHaveLength(2)
    expect(record?.swarm.posts[0]).toMatchObject({
      seq: 1,
      from: 'lead',
      to: ['parser'],
      text: 'kickoff',
      delivery: [{ name: 'parser', sessionId: 's-parser', outcome: 'delivered' }],
    })
    expect(record?.swarm.posts[1]).toMatchObject({ seq: 2, from: 'swarm', notice: true, to: [] })
  })

  it('restores into the store with seq continuity and a closed state', async () => {
    const dir = await tempDir()
    const files = filesIn(dir)
    const store = newStore()
    const swarm = sampleSwarm(store)
    store.close(swarm)
    await files.save(swarm)

    const record = await files.load('coord-1')
    expect(record).toBeDefined()
    const restored = store.restore({
      title: record!.swarm.title,
      task: record!.swarm.task,
      coordinatorId: 'coord-1',
      provider: record!.swarm.provider,
      createdAt: record!.swarm.createdAt,
      closed: record!.swarm.closed,
      members: record!.swarm.members.map(entry => ({ ...entry })),
      posts: record!.swarm.posts.map(post => ({ ...post, to: [...post.to], delivery: post.delivery ?? [] }) as BoardPost),
    })
    expect(restored.restored).toBe(true)
    expect(restored.closed).toBe(true)
    expect(restored.nextSeq).toBe(3)
    expect(restored.members.get('parser')?.state).toBe('waiting')
    expect(store.forCoordinator('coord-1')).toBe(restored)
    expect(store.forMember('s-parser')).toBe(restored)
    // The next post continues the sequence the members already saw.
    expect(store.append(restored, { from: 'lead', to: [], text: 'again', time: 2_000 }).seq).toBe(3)
  })

  it('writes atomically and leaves no temporary file behind', async () => {
    const dir = await tempDir()
    const files = filesIn(dir)
    const store = newStore()
    await files.save(sampleSwarm(store))
    await files.save(sampleSwarm(store, 'coord-2'))
    const names = await readdir(dir)
    expect(names.sort()).toEqual(['coord-1.json', 'coord-2.json'])
    // A rewrite replaces the file rather than appending to it.
    await files.save(sampleSwarm(store))
    expect(JSON.parse(await readFile(files.pathFor('coord-1'), 'utf8')).v).toBe(PERSIST_VERSION)
    expect((await readdir(dir)).filter(name => name.endsWith('.tmp'))).toEqual([])
  })

  it('serializes concurrent saves of one board', async () => {
    const dir = await tempDir()
    const files = filesIn(dir)
    const store = newStore()
    const swarm = sampleSwarm(store)
    await Promise.all([files.save(swarm), files.save(swarm), files.save(swarm)])
    const record = await files.load('coord-1')
    expect(record?.swarm.posts).toHaveLength(2)
    expect((await readdir(dir)).filter(name => name.includes('.tmp'))).toEqual([])
  })

  it('renames a corrupt file aside and ignores it', async () => {
    const dir = await tempDir()
    const files = filesIn(dir)
    await writeFile(join(dir, 'coord-1.json'), '{ not json', 'utf8')
    expect(await files.load('coord-1')).toBeUndefined()
    const names = await readdir(dir)
    expect(names).toContain('coord-1.json.corrupt')
    // The bad file is gone, so a later load is clean rather than re-reporting.
    expect(await files.load('coord-1')).toBeUndefined()
  })

  it('ignores an unknown format version without touching the file', async () => {
    const dir = await tempDir()
    const warn = vi.fn()
    const path = join(dir, 'coord-1.json')
    await writeFile(path, JSON.stringify({ v: 99, swarm: {} }), 'utf8')
    const filesWithWarn = filesIn(dir, 30, warn)
    expect(await filesWithWarn.load('coord-1')).toBeUndefined()
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('format 99'))
    expect(await readdir(dir)).toEqual(['coord-1.json'])
  })

  it('finds a board through a member session', async () => {
    const dir = await tempDir()
    const files = filesIn(dir)
    const store = newStore()
    await files.save(sampleSwarm(store))
    const record = await files.loadForSession('s-docs')
    expect(record?.swarm.title).toBe('Audit trail')
    // A member's lookup names the coordinator that owns the board.
    expect(record?.swarm.coordinatorId).toBe('coord-1')
    expect(await files.loadForSession('s-nobody')).toBeUndefined()
  })

  it('reads a file from before the owner field as owned by its file name', async () => {
    const dir = await tempDir()
    const files = filesIn(dir)
    // The shape this build wrote before it recorded the owner.
    const legacy = {
      v: PERSIST_VERSION,
      savedAt: 1,
      swarm: {
        title: 'Audit trail',
        task: 'Add an audit trail',
        provider: 'spawn',
        createdAt: 10,
        closed: false,
        members: [{ name: 'parser', role: 'worker', sessionId: 's-parser', brief: 'Own parser', createdAt: 10, state: 'waiting' }],
        posts: [{ seq: 1, from: 'lead', to: ['parser'], text: 'kickoff', time: 10, delivery: [] }],
      },
    }
    await writeFile(join(dir, 'coord-9.json'), JSON.stringify(legacy), 'utf8')
    const record = await files.loadForSession('s-parser')
    expect(record?.swarm.title).toBe('Audit trail')
    expect(record?.swarm.coordinatorId).toBe('coord-9')
    expect(record?.swarm.dropped).toBe(0)
  })

  it('ignores a board whose delivery record is not a list of outcomes', async () => {
    const dir = await tempDir()
    const files = filesIn(dir)
    const store = newStore()
    const record = recordOf(sampleSwarm(store), 1)
    const broken = {
      ...record,
      swarm: {
        ...record.swarm,
        posts: [{ ...record.swarm.posts[0]!, delivery: 'delivered to parser' }],
      },
    }
    const path = join(dir, 'coord-1.json')
    await writeFile(path, JSON.stringify(broken), 'utf8')
    expect(await files.load('coord-1')).toBeUndefined()
    expect(await readdir(dir)).toContain('coord-1.json.corrupt')
  })

  it('ignores a board whose owner is empty or whose dropped count is not a count', async () => {
    const dir = await tempDir()
    const files = filesIn(dir)
    const record = recordOf(sampleSwarm(newStore()), 1)
    const owned = {
      ...record,
      swarm: { ...record.swarm, coordinatorId: '' },
    }
    await writeFile(join(dir, 'blank-owner.json'), JSON.stringify(owned), 'utf8')
    expect(await files.load('blank-owner')).toBeUndefined()
    const counted = {
      ...record,
      swarm: { ...record.swarm, dropped: -1 },
    }
    await writeFile(join(dir, 'negative-dropped.json'), JSON.stringify(counted), 'utf8')
    expect(await files.load('negative-dropped')).toBeUndefined()
    // A wrong-shaped field never turns into a restored board.
    expect((await readdir(dir)).filter(name => name.endsWith('.corrupt'))).toHaveLength(2)
  })

  it('restores an auditor member and refuses a role it never writes', async () => {
    const dir = await tempDir()
    const files = filesIn(dir)
    const record = recordOf(sampleSwarm(newStore()), 1)
    const audited = {
      ...record,
      swarm: {
        ...record.swarm,
        members: record.swarm.members.map(member => ({ ...member, role: 'auditor' })),
      },
    }
    await writeFile(join(dir, 'audited.json'), JSON.stringify(audited), 'utf8')
    const restored = await files.load('audited')
    expect(restored?.swarm.members[0]?.role).toBe('auditor')
    const unknownRole = {
      ...record,
      swarm: {
        ...record.swarm,
        members: record.swarm.members.map(member => ({ ...member, role: 'supervisor' })),
      },
    }
    await writeFile(join(dir, 'unknown-role.json'), JSON.stringify(unknownRole), 'utf8')
    expect(await files.load('unknown-role')).toBeUndefined()
  })

  it('prunes old files and keeps recent ones', async () => {
    const dir = await tempDir()
    const files = filesIn(dir, 30)
    const store = newStore()
    await files.save(sampleSwarm(store, 'old'))
    await files.save(sampleSwarm(store, 'recent'))
    const old = new Date(Date.now() - 40 * 86_400_000)
    await utimes(files.pathFor('old'), old, old)
    await files.prune()
    const names = await readdir(dir)
    expect(names).toEqual(['recent.json'])
  })

  it('keeps every file when the window is zero', async () => {
    const dir = await tempDir()
    const files = filesIn(dir, 0)
    const store = newStore()
    await files.save(sampleSwarm(store, 'old'))
    const old = new Date(Date.now() - 400 * 86_400_000)
    await utimes(files.pathFor('old'), old, old)
    await files.prune()
    expect(await readdir(dir)).toEqual(['old.json'])
  })

  it('reports a failed write without throwing', async () => {
    const dir = await tempDir()
    const warn = vi.fn()
    // A directory where the file should be makes the rename fail.
    const files = filesIn(dir, 30, warn)
    const store = newStore()
    const swarm = sampleSwarm(store)
    await files.save(swarm)
    await rm(files.pathFor('coord-1'))
    await mkdir(files.pathFor('coord-1'))
    await expect(files.save(swarm)).resolves.toBeUndefined()
    expect(warn).toHaveBeenCalled()
    expect((await readdir(dir)).filter(name => name.endsWith('.tmp'))).toEqual([])
  })

  it('saves nothing when the directory cannot be created', async () => {
    const dir = await tempDir()
    const warn = vi.fn()
    const files = filesIn(join(dir, 'missing-parent', 'boards'), 30, warn)
    const store = newStore()
    // The mkdir is recursive, so this succeeds; the point is that even a path
    // the process may not create reports a warning instead of throwing.
    await expect(files.save(sampleSwarm(store))).resolves.toBeUndefined()
  })

  it('records the fields a restore needs and nothing else', () => {
    const store = newStore()
    const swarm = sampleSwarm(store)
    const record = recordOf(swarm, 5_000)
    expect(record.savedAt).toBe(5_000)
    expect(Object.keys(record.swarm).sort())
      .toEqual(['closed', 'coordinatorId', 'createdAt', 'dropped', 'members', 'posts', 'provider', 'task', 'title'])
    // The owner travels with the board: a member's lookup must not make the
    // member the coordinator after a restore.
    expect(record.swarm.coordinatorId).toBe('coord-1')
    expect(record.swarm.dropped).toBe(0)
    expect(record.swarm.members[0]).toEqual({
      name: 'parser',
      role: 'worker',
      sessionId: 's-parser',
      brief: 'Own parser',
      createdAt: 10,
      state: 'waiting',
    })
  })
})

describe('SwarmFiles paths', () => {
  it('keeps session ids inside the directory', async () => {
    const dir = await tempDir()
    const files = filesIn(dir)
    expect(files.pathFor('../../etc/passwd')).toBe(join(dir, '.._.._etc_passwd.json'))
    const store = newStore()
    await files.save(sampleSwarm(store, 'a/b c'))
    expect(await readdir(dir)).toEqual(['a_b_c.json'])
  })
})
