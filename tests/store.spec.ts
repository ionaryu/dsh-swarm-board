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

  it('finds a swarm by coordinator and by member session', () => {
    const store = new SwarmStore({ boardLimit: 10, now: () => 1 })
    const swarm = store.create({ title: 't', task: 'task', coordinatorId: 'coordinator', provider: 'spawn' })
    store.addMember(swarm, member('parser', 'child-1'))
    expect(store.for('coordinator')).toBe(swarm)
    expect(store.for('child-1')).toBe(swarm)
    expect(store.for('stranger')).toBeUndefined()
  })

  it('reports the clock it owns', () => {
    const store = new SwarmStore({ boardLimit: 10, now: () => 42 })
    expect(store.now()).toBe(42)
  })
})
