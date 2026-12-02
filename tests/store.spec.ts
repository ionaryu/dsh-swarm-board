import { describe, expect, it } from 'vitest'
import { SwarmStore } from '../src/store.ts'
import type { SwarmMember } from '../src/types.ts'

function member(name: string, sessionId: string): SwarmMember {
  return { name, role: 'worker', sessionId, brief: 'brief', createdAt: 0, state: 'running' }
}

describe('SwarmStore', () => {
  it('numbers posts per swarm and trims the oldest beyond the limit', () => {
    const store = new SwarmStore({ boardLimit: 2, now: () => 1 })
    const swarm = store.create({ title: 't', task: 'task', coordinatorId: 'c', provider: 'spawn' })
    store.append(swarm, { from: 'lead', to: [], text: 'one', time: 1 })
    store.append(swarm, { from: 'lead', to: [], text: 'two', time: 2 })
    const last = store.append(swarm, { from: 'lead', to: [], text: 'three', time: 3 })
    expect(last.seq).toBe(3)
    expect(swarm.posts.map(post => post.text)).toEqual(['two', 'three'])
    expect(swarm.nextSeq).toBe(4)
  })

  it('counts what the limit dropped and reports the held window', () => {
    const store = new SwarmStore({ boardLimit: 2, now: () => 1 })
    const swarm = store.create({ title: 't', task: 'task', coordinatorId: 'c', provider: 'spawn' })
    expect(store.span(swarm)).toEqual({ first: 0, last: 0, written: 0, dropped: 0 })
    store.append(swarm, { from: 'lead', to: [], text: 'one', time: 1 })
    store.append(swarm, { from: 'lead', to: [], text: 'two', time: 2 })
    store.append(swarm, { from: 'lead', to: [], text: 'three', time: 3 })
    store.append(swarm, { from: 'lead', to: [], text: 'four', time: 4 })
    expect(store.span(swarm)).toEqual({ first: 3, last: 4, written: 4, dropped: 2 })
  })

  it('records delivery on the stored post', () => {
    const store = new SwarmStore({ boardLimit: 10, now: () => 1 })
    const swarm = store.create({ title: 't', task: 'task', coordinatorId: 'c', provider: 'spawn' })
    const post = store.append(swarm, { from: 'lead', to: ['parser'], text: 'hi', time: 1 })
    expect(post.delivery).toEqual([])
    const stored = store.setDelivery(swarm, post, [
      { name: 'parser', sessionId: 'child-1', outcome: 'failed', code: 'UNAUTHORIZED', reason: 'no live owner' },
    ])
    expect(swarm.posts[0]).toBe(stored)
    expect(stored.delivery).toHaveLength(1)
  })

  it('finds a swarm by coordinator and by member session', () => {
    const store = new SwarmStore({ boardLimit: 10, now: () => 1 })
    const swarm = store.create({ title: 't', task: 'task', coordinatorId: 'coordinator', provider: 'spawn' })
    store.addMember(swarm, member('parser', 'child-1'))
    expect(store.for('coordinator')).toBe(swarm)
    expect(store.for('child-1')).toBe(swarm)
    expect(store.for('stranger')).toBeUndefined()
  })

  it('stops resolving a session once its member is killed', () => {
    const store = new SwarmStore({ boardLimit: 10, now: () => 1 })
    const swarm = store.create({ title: 't', task: 'task', coordinatorId: 'coordinator', provider: 'spawn' })
    store.addMember(swarm, member('parser', 'child-1'))
    expect(store.killMember(swarm, 'parser')?.state).toBe('killed')
    expect(store.for('child-1')).toBeUndefined()
    expect(swarm.members.get('parser')?.state).toBe('killed')
    expect(store.killMember(swarm, 'ghost')).toBeUndefined()
  })

  it('reports the clock it owns', () => {
    const store = new SwarmStore({ boardLimit: 10, now: () => 42 })
    expect(store.now()).toBe(42)
  })

  it('replaces a coordinator record in place and keeps other conversations', () => {
    const store = new SwarmStore({ boardLimit: 10, now: () => 1 })
    store.create({ title: 'first', task: 't', coordinatorId: 'c1', provider: 'spawn' })
    const second = store.create({ title: 'second', task: 't', coordinatorId: 'c2', provider: 'spawn' })
    // A second swarm for the same conversation replaces the record, so one
    // conversation never maps to two swarms.
    const replacement = store.create({ title: 'replacement', task: 't', coordinatorId: 'c1', provider: 'spawn' })
    expect(store.forCoordinator('c1')).toBe(replacement)
    expect(store.forCoordinator('c2')).toBe(second)
  })

  it('applies the current board limit and keeps the dropped count on restore', () => {
    const store = new SwarmStore({ boardLimit: 2, now: () => 1 })
    const restored = store.restore({
      title: 't',
      task: 'task',
      coordinatorId: 'coordinator',
      provider: 'spawn',
      createdAt: 1,
      closed: false,
      droppedPosts: 4,
      members: [],
      posts: [5, 6, 7].map(seq => ({ seq, from: 'lead', to: [], text: `post ${String(seq)}`, time: seq, delivery: [] })),
    })
    // A board saved under a larger limit must not restore above this one's.
    expect(restored.posts.map(post => post.seq)).toEqual([6, 7])
    expect(restored.droppedPosts).toBe(5)
    expect(store.span(restored)).toEqual({ first: 6, last: 7, written: 7, dropped: 5 })
  })
})
