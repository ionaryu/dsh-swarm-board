/**
 * Browser-half regression test, run against the real bundle.
 *
 * The panel once rendered raw locale keys in the installed GUI: its body read
 * the shell's synthesized `t` seat, which does not resolve an installed
 * bundle's declared namespace, while the sidebar label — bound by this plugin
 * itself — worked. This test loads `lib/client.js` through the module-loader
 * protocol with a locale shim whose `bind(namespace)` returns the key for a
 * namespace it does not know, renders the panel with that broken seat in
 * `props.t`, and asserts every string actually came from the injected
 * translator.
 */
import { beforeAll, describe, expect, it } from 'vitest'
import { buildClientScript, wrapClientBundle } from '../scripts/bundle.mjs'
import type { SnapshotBody } from '../src/snapshot-types.ts'
import type { PanelState } from '../src/client/panel-state.ts'
import { NS } from '../src/client/locales.ts'

/** One bundle registration as the module loader receives it. */
interface Registration {
  readonly id: string
  readonly factory: (require: (specifier: string) => unknown) => Record<string, unknown>
}

/** One element as the React stand-in describes it. */
interface Element {
  readonly type: unknown
  readonly props: Record<string, unknown>
  readonly children: readonly unknown[]
}

/** The composed registration options this test reads back. */
interface SlotOptionsLike {
  readonly name: string
  readonly id?: string
  readonly key?: string
  readonly order?: number
  readonly locale?: string
  readonly label?: () => string
  readonly inject?: () => Record<string, unknown>
}

/** A locale service whose unknown namespaces fall back to the key, like the broken seat. */
function fakeLocale() {
  const dictionaries = new Map<string, Record<string, string>>()
  return {
    dictionaries,
    register(namespace: string, locale: string, dictionary: Record<string, string>): () => void {
      dictionaries.set(`${namespace}:${locale}`, dictionary)
      return () => { dictionaries.delete(`${namespace}:${locale}`) }
    },
    bind(namespace: string): (key: string, params?: Record<string, string | number>) => string {
      return (key: string, params?: Record<string, string | number>): string => {
        // A namespace this service has no dictionary for resolves to the key:
        // exactly the symptom the installed GUI showed. A known one behaves like
        // the real service, placeholders included.
        const template = dictionaries.get(`${namespace}:en`)?.[key] ?? key
        if (params === undefined) return template
        return template.replace(/\{(\w+)\}/g, (match, name: string) =>
          (name in params ? String(params[name]) : match))
      }
    },
  }
}

/** The seed one render reads: the poll loop is not started in this test. */
let seed: PanelState | undefined

/** A React stand-in: it builds a plain tree and runs one render's hooks. */
const react = {
  createElement(type: unknown, props?: unknown, ...children: unknown[]): Element {
    return { type, props: (props ?? {}) as Record<string, unknown>, children }
  },
  useState(initial: unknown): [unknown, () => void] {
    const value = seed ?? initial
    seed = undefined
    return [value, () => {}]
  },
  useMemo(factory: () => unknown): unknown {
    return factory()
  },
  useEffect(): void {
    // The poll loop is exercised by its own tests; a render here must not start one.
  },
}

/**
 * Load one built bundle the way the client module system does.
 * @param script - the bundled script body.
 * @returns the plugin exports the factory produced.
 */
function loadBundle(script: string): Record<string, unknown> {
  const registrations: Registration[] = []
  const window = { __ModuleLoader__: { load: (registration: Registration) => { registrations.push(registration) } } }
  // The bundle body only touches the `window` parameter; the factory's
  // `require` is supplied below, exactly as the module table would.
  new Function('window', script)(window)
  expect(registrations).toHaveLength(1)
  const registration = registrations[0]!
  expect(registration.id).toBe('dsh-swarm-board')
  return registration.factory((specifier) => {
    if (specifier === 'react') return react
    throw new Error(`unexpected require("${specifier}")`)
  })
}

/** Every text node in one rendered tree, in document order. */
function textOf(node: unknown): string {
  if (node === null || node === undefined || node === false) return ''
  if (typeof node === 'string' || typeof node === 'number') return String(node)
  if (Array.isArray(node)) return node.map(textOf).join(' ')
  const element = node as Element
  return element.children.map(textOf).join(' ')
}

/** Find the first element whose class name contains `name`. */
function byClass(node: unknown, name: string): Element | undefined {
  if (node === null || typeof node !== 'object') return undefined
  if (Array.isArray(node)) {
    for (const child of node) {
      const found = byClass(child, name)
      if (found !== undefined) return found
    }
    return undefined
  }
  const element = node as Element
  const className = typeof element.props?.className === 'string' ? element.props.className : ''
  if (className.split(' ').includes(name)) return element
  for (const child of element.children) {
    const found = byClass(child, name)
    if (found !== undefined) return found
  }
  return undefined
}

/** A recovered swarm with one member, two posts and one failed delivery. */
const BODY: SnapshotBody = {
  v: 1,
  generatedAt: 1_700_000_000_000,
  viewer: { sessionId: 'coordinator', role: 'coordinator' },
  trim: null,
  swarm: {
    title: '(recovered swarm)',
    task: '(task text unavailable after reload)',
    provider: 'spawn',
    status: 'active',
    recovered: true,
    recoveredTitle: true,
    recoveredTask: true,
    boardFromSession: true,
    createdAt: 1_699_999_000_000,
    coordinator: { sessionId: 'coordinator', name: 'lead', activity: 'inactive' },
    board: { written: 2, heldFirst: 1, heldLast: 2, dropped: 0, limit: 200 },
    counts: {
      members: { total: 1, running: 0, waiting: 1, killed: 0, unknown: 0 },
      posts: 2,
      dropped: 0,
      failedDeliveries: 1,
    },
    running: [],
    members: [{
      name: 'parser',
      role: 'worker',
      state: 'waiting',
      activity: 'inactive',
      sessionId: 'child-1-abcdefgh',
      brief: '(brief unavailable after reload; ask the coordinator to restate the work)',
      briefTruncated: false,
      briefRecovered: true,
      briefFromSession: false,
      // The member's live activity is the row's primary line.
      current: { kind: 'tool', label: 'swarm_read', snippet: '', at: 1_699_999_950_000 },
      createdAt: 1_699_999_500_000,
    }],
    posts: [
      {
        seq: 1,
        from: 'lead',
        to: ['parser'],
        text: 'start the parser work',
        truncated: false,
        time: 1_699_999_800_000,
        notice: false,
        delivery: [{ name: 'parser', sessionId: 'child-1-abcdefgh', outcome: 'delivered' }],
      },
      {
        seq: 2,
        from: 'lead',
        to: ['parser', 'docs'],
        text: 'and the docs',
        truncated: false,
        time: 1_699_999_900_000,
        notice: false,
        delivery: [
          { name: 'parser', sessionId: 'child-1-abcdefgh', outcome: 'delivered' },
          { name: 'docs', outcome: 'failed', code: 'NOT_CONTINUABLE', reason: 'no follow-up' },
        ],
      },
    ],
    unreadable: [],
  },
}

/** The Session list the panel reads: one row holds the main view. */
const SESSIONS = {
  byId: {
    coordinator: { id: 'coordinator', retainedBy: { mainView: 1 } },
  },
}

let exportsOfBundle: Record<string, unknown>

beforeAll(async () => {
  const script = await buildClientScript()
  exportsOfBundle = loadBundle(wrapClientBundle(script, 'dsh-swarm-board'))
}, 60_000)

describe('the built browser half', () => {
  it('registers the sidebar row and the panel under one id', () => {
    const locale = fakeLocale()
    const entries: Array<{ options: SlotOptionsLike; component: unknown }> = []
    const ctx = {
      slots: {
        inject: (_slot: string, factory: () => () => void) => factory(),
        register: (options: SlotOptionsLike, component: unknown) => {
          entries.push({ options, component })
          return () => {}
        },
      },
      effect: (run: () => void | (() => void)) => { run(); return () => {} },
      get: (service: string) => (service === 'locale' ? locale : undefined),
    }
    ;(exportsOfBundle.apply as (ctx: unknown) => void)(ctx)

    expect(entries.map(entry => entry.options.name)).toEqual(['sidebar.panellist', 'main'])
    expect(entries[0]?.options).toMatchObject({ id: 'dsh-swarm-board', order: 40, locale: NS })
    expect(entries[1]?.options).toMatchObject({ key: 'dsh-swarm-board' })
    // The panel declares no locale namespace: there is no synthesized seat to
    // depend on, and the label is resolved from our own bound translator.
    expect(entries[1]?.options.locale).toBeUndefined()
    expect(entries[0]?.options.label?.()).toBe('Swarm')
    // Both dictionaries reached the locale service.
    expect([...locale.dictionaries.keys()].sort()).toEqual([`${NS}:en`, `${NS}:ko`])
  })

  it('renders every string through the injected translator, never the broken seat', () => {
    const locale = fakeLocale()
    const entries: Array<{ options: SlotOptionsLike; component: unknown }> = []
    const ctx = {
      slots: {
        inject: (_slot: string, factory: () => () => void) => factory(),
        register: (options: SlotOptionsLike, component: unknown) => {
          entries.push({ options, component })
          return () => {}
        },
      },
      effect: (run: () => void | (() => void)) => { run(); return () => {} },
      get: (service: string) => (service === 'locale' ? locale : undefined),
    }
    ;(exportsOfBundle.apply as (ctx: unknown) => void)(ctx)

    const panel = entries[1]!
    const injected = panel.options.inject?.() ?? {}
    // The face carries this plugin's own translator.
    expect(typeof injected.translate).toBe('function')
    expect((injected.translate as (key: string) => string)('board')).toBe('Board')

    // The shell-synthesized seat for a namespace the service does not know:
    // every key comes back unchanged, which is what the GUI displayed.
    const brokenSeat = locale.bind('unknown-namespace')
    expect(brokenSeat('board')).toBe('board')

    seed = { kind: 'ok', value: BODY }
    const tree = (panel.component as (props: unknown) => unknown)({
      ...injected,
      // Present exactly as the shell composes it; the panel must ignore it.
      t: brokenSeat,
      useSessions: (selector: (state: unknown) => unknown) => selector(SESSIONS),
    })
    const text = textOf(tree).replace(/\s+/g, ' ')

    // Recovered copy replaces the host's parentheticals.
    expect(text).toContain('Recovered swarm')
    expect(text).toContain('Recovered')
    expect(text).toContain('The original task text is gone after the reload.')
    expect(text).toContain('Rebuilt from the subagent catalog after a reload')
    expect(text).not.toContain('(recovered swarm)')
    expect(text).not.toContain('(task text unavailable after reload)')
    expect(text).not.toContain('(brief unavailable after reload')

    // Body copy, member detail, board and delivery failures all resolve.
    expect(text).toContain('No member is running')
    expect(text).toContain('@parser')
    expect(text).toContain('Worker')
    expect(text).toContain('Waiting')
    // The member's live activity is the primary line, before its standing brief.
    expect(text).toContain('Running swarm_read')
    expect(text.indexOf('Running swarm_read')).toBeLessThan(text.indexOf('Goal'))
    expect(text).toContain('Goal')
    expect(text).toContain('This member was recovered after a reload')
    expect(text).toContain('session child-1-')
    expect(text).toContain('Board')
    expect(text).toContain('Rebuilt from the session log')
    // The rebuilt board is a view; the tools still read the record.
    expect(text).toContain('still read the live record, not this rebuilt board')
    expect(text).toContain('start the parser work')
    expect(text).toContain('not delivered: @docs')
    expect(text).toContain('NOT_CONTINUABLE')
    expect(text).toContain('Updated')

    // No dictionary key survived the render. Every key is camelCase, so any
    // camelCase token in the output is a leaked key; the single-word keys
    // ("board", "updated", "session") are covered by the positive assertions
    // above, which only resolve if the translator produced real copy.
    expect(text.match(/\b[a-z]+(?:[A-Z][a-z]+)+\b/g)).toBeNull()
  })

  it('renders the goal as a secondary inline label inside the brief', () => {
    const locale = fakeLocale()
    const entries: Array<{ options: SlotOptionsLike; component: unknown }> = []
    const ctx = {
      slots: {
        inject: (_slot: string, factory: () => () => void) => factory(),
        register: (options: SlotOptionsLike, component: unknown) => {
          entries.push({ options, component })
          return () => {}
        },
      },
      effect: (run: () => void | (() => void)) => { run(); return () => {} },
      get: (service: string) => (service === 'locale' ? locale : undefined),
    }
    ;(exportsOfBundle.apply as (ctx: unknown) => void)(ctx)
    const injected = entries[1]?.options.inject?.() ?? {}

    seed = { kind: 'ok', value: BODY }
    const tree = (entries[1]!.component as (props: unknown) => unknown)({
      ...injected,
      t: locale.bind('unknown-namespace'),
      useSessions: (selector: (state: unknown) => unknown) => selector(SESSIONS),
    })

    const brief = byClass(tree, 'sb-brief')
    expect(brief?.type).toBe('p')
    // The label is a span inside the clamped brief paragraph, so it reads as one
    // secondary line rather than a separate block.
    const label = byClass(brief, 'sb-goal')
    expect(label?.type).toBe('span')
    expect(textOf(label)).toBe('Goal')

    const feed = byClass(tree, 'sb-feed')
    expect(feed?.type).toBe('ol')
    expect(feed?.children.length).toBe(2)
    // Newest first.
    expect(textOf(feed?.children[0])).toContain('and the docs')
  })

  /** Render the panel with one body and return its element tree. */
  function render(body: SnapshotBody): unknown {
    const locale = fakeLocale()
    const entries: Array<{ options: SlotOptionsLike; component: unknown }> = []
    const ctx = {
      slots: {
        inject: (_slot: string, factory: () => () => void) => factory(),
        register: (options: SlotOptionsLike, component: unknown) => {
          entries.push({ options, component })
          return () => {}
        },
      },
      effect: (run: () => void | (() => void)) => { run(); return () => {} },
      get: (service: string) => (service === 'locale' ? locale : undefined),
    }
    ;(exportsOfBundle.apply as (ctx: unknown) => void)(ctx)
    const injected = entries[1]?.options.inject?.() ?? {}
    seed = { kind: 'ok', value: body }
    return (entries[1]!.component as (props: unknown) => unknown)({
      ...injected,
      t: locale.bind('unknown-namespace'),
      useSessions: (selector: (state: unknown) => unknown) => selector(SESSIONS),
    })
  }

  /** The recovered fixture with every recovered detail present. */
  function recoveredEverything(): SnapshotBody {
    return {
      ...BODY,
      swarm: {
        ...BODY.swarm!,
        members: BODY.swarm!.members.map(member => ({
          ...member,
          brief: 'Own packages/parser',
          briefRecovered: false,
          briefFromSession: true,
        })),
      },
    }
  }

  it('says nothing was lost when the goals and the board both came back', () => {
    const tree = render(recoveredEverything())
    const note = byClass(tree, 'sb-recovered')
    // The note block is there and reads as recovered facts, not as a loss.
    expect(note?.type).toBe('div')
    const noteText = textOf(note)
    expect(noteText).toContain('Rebuilt from the subagent catalog after a reload.')
    expect(noteText).toContain('recovered from its session')
    expect(noteText).toContain('The board was rebuilt from the session log.')
    expect(noteText).not.toContain('gone')
    expect(noteText).not.toContain('could not be recovered')
    expect(textOf(tree)).not.toContain('briefs and the board history')
  })

  it('still says what is missing when neither the goals nor the board came back', () => {
    const empty: SnapshotBody = {
      ...BODY,
      swarm: {
        ...BODY.swarm!,
        boardFromSession: false,
        posts: [],
        members: BODY.swarm!.members.map(member => ({ ...member, briefFromSession: false, briefRecovered: true })),
      },
    }
    const note = byClass(render(empty), 'sb-recovered')
    const noteText = textOf(note)
    expect(noteText).toContain('Rebuilt from the subagent catalog after a reload.')
    expect(noteText).toContain('One member goal could not be recovered.')
    expect(noteText).toContain('No board posts could be recovered from the session log.')
    expect(noteText).not.toContain('were recovered')
    expect(noteText).not.toContain('was rebuilt from the session log')
  })
})
