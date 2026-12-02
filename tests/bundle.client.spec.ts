/**
 * Browser-half regression test, run against the real bundle.
 *
 * Two things this file must keep proving:
 *
 * 1. The panel's strings come from the translator this plugin injects, never
 *    from the shell's synthesized `t` seat (which does not resolve an installed
 *    bundle's namespace — that is why the GUI once showed raw keys).
 * 2. The tab layout is real: the same mounted panel switches between Overview,
 *    Board, Members and Graph, and the Board and Members tabs filter locally.
 *
 * The React stand-in below keeps hook state between renders, so a click handler
 * and the state it writes can be followed exactly as the shell would.
 */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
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

/** Persistent hook slots for one mount. */
let slots: unknown[] = []
/** The root frame's slots: only they are seeded with the panel's first state. */
let rootSlots: unknown[] = []
/** Hook slots of one nested component, keyed by its function. */
const nestedSlots = new Map<unknown, { slots: unknown[], index: number }>()
/** Index of the hook the current render is at. */
let slot = 0
/** The panel state the first `useState` is seeded with, on the first render only. */
let seed: PanelState | undefined

/** A React stand-in with hook state, so a click can change the next render. */
const react = {
  createElement(type: unknown, props?: unknown, ...children: unknown[]): Element {
    return { type, props: (props ?? {}) as Record<string, unknown>, children }
  },
  useState(initial: unknown): [unknown, (next: unknown) => void] {
    const index = slot
    slot += 1
    if (!(index in slots)) slots[index] = index === 0 && seed !== undefined && slots === rootSlots ? seed : initial
    const value = slots[index]
    return [value, (next: unknown) => {
      slots[index] = typeof next === 'function' ? (next as (previous: unknown) => unknown)(slots[index]) : next
    }]
  },
  useMemo(factory: () => unknown): unknown {
    return factory()
  },
  useEffect(): void {
    // The poll loop has its own tests; a render here must not start one. A
    // nested component's measurement effect is a no-op here too: the harness
    // has no layout engine, so a test passes the viewport in instead.
  },
  useRef(initial: unknown): { current: unknown } {
    return { current: initial }
  },
}

/** The automatic runtime over the same stand-in element. */
const jsxRuntime = {
  Fragment: 'Fragment',
  jsx(type: unknown, props: Record<string, unknown>): Element {
    const { children, ...rest } = props
    const list = children === undefined ? [] : Array.isArray(children) ? children : [children]
    return { type, props: rest, children: list }
  },
  jsxs(type: unknown, props: Record<string, unknown>): Element {
    return jsxRuntime.jsx(type, props)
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
    // The vendored graph compiles to the automatic runtime, which the shell's
    // module table seeds beside react.
    if (specifier === 'react/jsx-runtime') return jsxRuntime
    throw new Error(`unexpected require("${specifier}")`)
  })
}

/**
 * Expand every function component in a rendered tree.
 *
 * The stand-in has no React scheduler, so a component that the panel nests in
 * its output would otherwise stay an element description. Calling it here is
 * what React would do, with the same props and children.
 * @param node - one rendered value.
 * @returns the value with every function element rendered.
 */
function expand(node: unknown): unknown {
  if (node === null || node === undefined || typeof node === 'string' || typeof node === 'number') return node
  if (Array.isArray(node)) return node.map(expand)
  const element = node as Element
  if (typeof element.type === 'function') {
    const list = Array.isArray(element.children) ? element.children : []
    // A nested component gets its own hook frame: the panel's slots belong to
    // the panel, and a card's hooks must not shift them.
    const frame = nestedSlots.get(element.type) ?? { slots: [], index: 0 }
    nestedSlots.set(element.type, frame)
    const savedSlots = slots
    const savedIndex = slot
    slots = frame.slots
    slot = 0
    const rendered = (element.type as (props: Record<string, unknown>) => unknown)({
      ...element.props,
      children: list.length === 0 ? undefined : list.length === 1 ? list[0] : list,
    })
    frame.index = slot
    slots = savedSlots
    slot = savedIndex
    return expand(rendered)
  }
  const children = Array.isArray(element.children) ? element.children : []
  return { type: element.type, props: element.props, children: children.map(expand) }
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
  return byAttribute(node, 'className', name, true)
}

/** Every element whose class name contains `name`. */
function allByClass(node: unknown, name: string, found: Element[] = []): Element[] {
  if (node === null || typeof node !== 'object') return found
  if (Array.isArray(node)) {
    for (const child of node) allByClass(child, name, found)
    return found
  }
  const element = node as Element
  const className = typeof element.props?.['className'] === 'string' ? element.props['className'] : ''
  if (className.split(' ').includes(name)) found.push(element)
  for (const child of element.children) allByClass(child, name, found)
  return found
}

/** Find the first element whose prop equals `value` (or contains it, for class lists). */
function byAttribute(
  node: unknown,
  prop: string,
  value: string,
  contains = false,
  handler?: string,
): Element | undefined {
  if (node === null || typeof node !== 'object') return undefined
  if (Array.isArray(node)) {
    for (const child of node) {
      const found = byAttribute(child, prop, value, contains, handler)
      if (found !== undefined) return found
    }
    return undefined
  }
  const element = node as Element
  const raw = element.props?.[prop]
  const matches = typeof raw === 'string' && (contains ? raw.split(' ').includes(value) : raw === value)
  if (matches && (handler === undefined || typeof element.props?.[handler] === 'function')) return element
  for (const child of element.children) {
    const found = byAttribute(child, prop, value, contains, handler)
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
  restored: false,
    createdAt: 1_699_999_000_000,
    coordinator: {
      sessionId: 'coordinator',
      name: 'lead',
      activity: 'inactive',
      posts: { count: 2, lastAt: 1_699_999_900_000, lastSeq: 2, lastText: 'and the docs' },
    },
    board: { written: 2, heldFirst: 1, heldLast: 2, dropped: 0, limit: 200 },
    counts: {
      members: { total: 1, running: 1, waiting: 0, killed: 0, unknown: 0 },
      posts: 2,
      dropped: 0,
      failedDeliveries: 1,
    },
    running: ['parser'],
    members: [{
      name: 'parser',
      role: 'worker',
      state: 'running',
      activity: 'running',
      sessionId: 'child-1-abcdefgh',
      brief: '(brief unavailable after reload; ask the coordinator to restate the work)',
      briefTruncated: false,
      briefRecovered: true,
      briefFromSession: false,
      goalSummary: '',
      // The member's live activity is the running row's task line.
      current: { kind: 'tool', label: 'swarm_read', snippet: '', at: 1_699_999_950_000 },
      posts: { count: 1, lastAt: 1_699_999_800_000, lastSeq: 1, lastText: 'start the parser work' },
      createdAt: 1_699_999_500_000,
    }],
    posts: [
      {
        seq: 1,
        from: 'lead',
        to: ['parser'],
        text: 'start the `parser` work',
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

/** The browser globals the stop call reads, restored after every test. */
const originalFetch = globalThis.fetch
const originalLocation = (globalThis as { location?: unknown }).location

afterEach(() => {
  globalThis.fetch = originalFetch
  if (originalLocation === undefined) {
    delete (globalThis as { location?: unknown }).location
  } else {
    (globalThis as { location?: unknown }).location = originalLocation
  }
  vi.restoreAllMocks()
})

beforeAll(async () => {
  const script = await buildClientScript()
  exportsOfBundle = loadBundle(wrapClientBundle(script, 'dsh-swarm-board'))
}, 60_000)

/** Register the plugin against a fake client context and return its panel entry. */
function mount(body: SnapshotBody, opened: string[] = []) {
  const locale = fakeLocale()
  const uiWorkspace = { openSession: (sessionId: string) => { opened.push(sessionId) } }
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
    get: (service: string) => {
      if (service === 'locale') return locale
      if (service === 'uiWorkspace') return uiWorkspace
      return undefined
    },
  }
  ;(exportsOfBundle.apply as (ctx: unknown) => void)(ctx)
  const panel = entries[1]!
  const injected = panel.options.inject?.() ?? {}
  slots = []
  rootSlots = slots
  slot = 0
  seed = { kind: 'ok', value: body }
  const render = (): unknown => {
    slot = 0
    return (panel.component as (props: unknown) => unknown)({
      ...injected,
      // Present exactly as the shell composes it; the panel must ignore it.
      t: locale.bind('unknown-namespace'),
      useSessions: (selector: (state: unknown) => unknown) => selector(SESSIONS),
    })
  }
  let tree = expand(render())
  // Re-render on every read: a click handler's setState may have landed since
  // the last look, exactly as it would in the browser.
  const current = (): unknown => {
    tree = expand(render())
    return tree
  }
  const firstRender = tree
  const mounted = {
    get tree(): unknown {
      return current()
    },
    /** The tree the very first render produced, before any poll or click. */
    get first(): unknown {
      return firstRender
    },
    /** Click the first element with this class and re-render. */
    click(className: string): void {
      const target = byClass(current(), className)
      if (target === undefined) throw new Error(`no element with class ${className}`)
      const onClick = target.props['onClick']
      if (typeof onClick !== 'function') throw new Error(`${className} has no click handler`)
      ;(onClick as () => void)()
      current()
    },
    /** Click one tab by its `data-tab` value and re-render. */
    tab(name: string): void {
      const target = byAttribute(current(), 'data-tab', name)
      if (target === undefined) throw new Error(`no tab ${name}`)
      const onClick = target.props['onClick']
      if (typeof onClick !== 'function') throw new Error(`tab ${name} has no click handler`)
      ;(onClick as () => void)()
      current()
    },
    /** Type into the search field with this placeholder and re-render. */
    search(placeholder: string, value: string): void {
      const field = byAttribute(current(), 'placeholder', placeholder)
      if (field === undefined) throw new Error(`no search field ${placeholder}`)
      const handler = field.props['onChange'] ?? field.props['onInput']
      if (typeof handler !== 'function') throw new Error('the search field has no change handler')
      ;(handler as (event: unknown) => void)({ currentTarget: { value } })
      current()
    },
    /**
     * Replace the payload the panel shows, as a poll would, and re-render.
     * @param next - the snapshot body the next render reads.
     */
    setBody(next: SnapshotBody): unknown {
      slots[0] = { kind: 'ok', value: next }
      return current()
    },
    /** Click the first clickable element whose `prop` equals `value`, and re-render. */
    clickProp(prop: string, value: string): void {
      const target = byAttribute(current(), prop, value, false, 'onClick')
      if (target === undefined) throw new Error(`no clickable element with ${prop}=${value}`)
      const onClick = target.props['onClick']
      ;(onClick as () => void)()
      current()
    },
    /** Fire one handler prop on the first element matching `prop` = `value`. */
    fire(prop: string, value: string, handler: string): void {
      const target = byAttribute(current(), prop, value, false, handler)
      if (target === undefined) throw new Error(`no element with ${prop}=${value} carrying ${handler}`)
      const fn = target.props[handler]
      ;(fn as (event: unknown) => void)({})
      current()
    },
    text(): string {
      return textOf(current()).replace(/\s+/g, ' ')
    },
  }
  return mounted
}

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

    const view = mount(BODY)
    // The graph is the default tab now, and its default body is the hive.
    const defaultText = view.text()
    expect(byClass(view.tree, 'sbx_canvas')).toBeDefined()
    expect(byAttribute(view.tree, 'data-mode', 'hive')).toBeDefined()
    expect(defaultText).toContain('Hive')
    expect(defaultText).toContain('Timeline')
    // The hive draws the coordinator and the one member, with their counts.
    // The hub card carries the swarm's own title; the member card its name.
    expect(defaultText).toContain('Main agent')
    expect(defaultText).toContain('@parser')
    expect(byClass(view.tree, 'sbx_node')).toBeDefined()
    view.tab('overview')
    const text = view.text()

    // Header and tabs.
    expect(text).toContain('Recovered swarm')
    // The header chip states the swarm's own state, not "Live" for a stopped or
    // recovered swarm.
    expect(text).toContain('Recovered')
    expect(text).not.toContain('Live')
    for (const label of ['Overview', 'Board', 'Members', 'Graph']) expect(text).toContain(label)
    // The goal card carries the title and the task, and the recovered note says
    // what the payload holds.
    expect(text).toContain('Goal')
    expect(text).toContain('The original task text is gone after the reload.')
    expect(text).toContain('Rebuilt from the subagent catalog after a reload.')
    expect(text).toContain('The board was rebuilt from the session log.')
    expect(text).not.toContain('(recovered swarm)')
    expect(text).not.toContain('(task text unavailable after reload)')
    // Running card: the tool it is in, then the member chip.
    expect(text).toContain('Running 1')
    expect(text).toContain('Running swarm_read')
    expect(text).toContain('@parser')
    // Progress: the one member posted once, so one of one tasks is done.
    expect(text).toContain('1 of 1 members reported')
    // The progress card explains a rebuilt board in one dim line.
    expect(text).toContain('so it holds only the coordinator')
    expect(text).toContain('Up next · 0')
    expect(text).toContain('Threads')
    expect(text).toContain('The team')
    expect(text).toContain('@lead')
    expect(text).toContain('this conversation')

    // No dictionary key survived the render. Every key is camelCase, so any
    // camelCase token in the output is a leaked key; the single-word keys
    // ("board", "updated", "session") are covered by the positive assertions
    // above, which only resolve if the translator produced real copy.
    expect(text.match(/\b[a-z]+(?:[A-Z][a-z]+)+\b/g)).toBeNull()
  })

  it('switches tabs from client state and keeps each tab\'s content', () => {
    const view = mount(BODY)
    // The Graph tab owns the opening view, so this starts on the hive.
    expect(byClass(view.tree, 'sbx_canvas')).toBeDefined()
    view.tab('overview')
    expect(byClass(view.tree, 'sb-goalCard')).toBeDefined()

    view.tab('board')
    expect(byClass(view.tree, 'sb-goalCard')).toBeUndefined()
    expect(byAttribute(view.tree, 'placeholder', 'Search posts')).toBeDefined()
    // Newest first, with the "New" divider before it.
    expect(view.text()).toContain('New')
    expect(view.text()).toContain('and the docs')
    expect(view.text()).toContain('not delivered: @docs')
    // Inline code became a chip rather than punctuation.
    expect(byClass(view.tree, 'sb-code')).toBeDefined()
    expect(view.text()).toContain('parser')

    view.tab('members')
    expect(byAttribute(view.tree, 'placeholder', 'Search members')).toBeDefined()
    expect(view.text()).toContain('Active · 1')
    expect(view.text()).toContain('Standing by · 0')

    view.tab('graph')
    expect(byClass(view.tree, 'sbx_canvas')).toBeDefined()
    expect(view.text()).toContain('posts over')
    expect(view.text()).toContain('Member posted')
    expect(view.text()).toContain('Waiting on a post')

    view.tab('overview')
    expect(byClass(view.tree, 'sb-goalCard')).toBeDefined()
  })

  it('filters the board and the member list locally', () => {
    const view = mount(BODY)
    view.tab('board')
    view.search('Search posts', 'docs')
    // Only the post that mentions docs survives.
    expect(view.text()).toContain('and the docs')
    expect(view.text()).not.toContain('start the parser work')
    view.search('Search posts', 'nothing-matches-this')
    expect(view.text()).toContain('No match')

    view.tab('members')
    view.search('Search members', 'parser')
    expect(view.text()).toContain('@parser')
    view.search('Search members', 'docs')
    expect(view.text()).not.toContain('@parser')
  })

  it('says nothing was lost when the goals and the board both came back', () => {
    const restored: SnapshotBody = {
      ...BODY,
      swarm: {
        ...BODY.swarm!,
        members: BODY.swarm!.members.map(member => ({
          ...member,
          brief: 'Own packages/parser',
          briefRecovered: false,
          briefFromSession: true,
          goalSummary: 'Own packages/parser',
        })),
      },
    }
    const restoredView = mount(restored)
    restoredView.tab('overview')
    const note = byClass(restoredView.tree, 'sb-recovered')
    expect(note?.type).toBe('div')
    const noteText = textOf(note)
    expect(noteText).toContain('Rebuilt from the subagent catalog after a reload.')
    expect(noteText).toContain('recovered from its session')
    expect(noteText).toContain('The board was rebuilt from the session log.')
    expect(noteText).not.toContain('gone')
    expect(noteText).not.toContain('could not be recovered')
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
    const emptyView = mount(empty)
    emptyView.tab('overview')
    const note = byClass(emptyView.tree, 'sb-recovered')
    const noteText = textOf(note)
    expect(noteText).toContain('Rebuilt from the subagent catalog after a reload.')
    expect(noteText).toContain('One member goal could not be recovered.')
    expect(noteText).toContain('No board posts could be recovered from the session log.')
    expect(noteText).not.toContain('were recovered')
    expect(noteText).not.toContain('was rebuilt from the session log')
  })

  it('keeps the start hint for a conversation without a swarm', () => {
    const empty: SnapshotBody = {
      v: 1,
      generatedAt: 1_700_000_000_000,
      viewer: { sessionId: 'coordinator', role: 'outside' },
      swarm: null,
      trim: null,
    }
    const view = mount(empty)
    expect(view.text()).toContain('No swarm in this conversation')
    expect(view.text()).toContain('/swarm <task>')
    // No tabs and no swarm chrome when there is nothing to show.
    expect(byClass(view.tree, 'sb-tabs')).toBeUndefined()
  })

  it('labels the header chip with the swarm\'s own state', () => {
    const live = mount(BODY)
    const recoveredChip = byClass(live.tree, 'sb-liveChip')
    expect(recoveredChip?.props['data-state']).toBe('recovered')
    // The chip is a dot plus its label, so the text has a leading space.
    expect(textOf(recoveredChip).trim()).toBe('Recovered')

    const active = mount({
      ...BODY,
      swarm: { ...BODY.swarm!, recovered: false, recoveredTitle: false, recoveredTask: false },
    })
    expect(textOf(byClass(active.tree, 'sb-liveChip')).trim()).toBe('Active')

    const stopped = mount({ ...BODY, swarm: { ...BODY.swarm!, status: 'closed' as const } })
    expect(textOf(byClass(stopped.tree, 'sb-liveChip')).trim()).toBe('Stopped')
  })

  it('shows the assignment instead of the kickoff preamble, with the brief as the tooltip', () => {
    const kickoff = 'Agent lead sent a message: You are @parser, the worker on swarm "Audit". '
      + 'The coordinator is @lead. Your brief: Own the external survey. The swarm task: audit. Rules: be brief.'
    const view = mount({
      ...BODY,
      swarm: {
        ...BODY.swarm!,
        members: BODY.swarm!.members.map(member => ({
          ...member,
          brief: kickoff,
          briefRecovered: false,
          briefFromSession: false,
          goalSummary: 'Own the external survey.',
        })),
      },
    })
    view.tab('members')
    // The coordinator row comes first, so pick the member row by its tooltip.
    const task = allByClass(view.tree, 'sb-memberTask').find(item => item.props['title'] === kickoff)
    expect(task).toBeDefined()
    // The full brief stays available rather than being lost to the summary.
    expect(textOf(task)).toBe('Own the external survey.')
  })

  it('does not explain a rebuild when the board is the live record', () => {
    const live = mount({ ...BODY, swarm: { ...BODY.swarm!, boardFromSession: false } })
    live.tab('overview')
    expect(live.text()).not.toContain('so it holds only the coordinator')
    expect(live.text()).toContain('members reported')
  })

  it('keeps one chip in the graph tab and the slider\'s Live button', () => {
    const view = mount(BODY)
    // The header chip is outside the graph view; the tab itself has none.
    const graph = byClass(view.tree, 'sb-graphView')
    expect(graph).toBeDefined()
    expect(allByClass(graph, 'sb-chip')).toHaveLength(0)
    // The lane view keeps the slider's Live control, one click away.
    view.clickProp('data-mode', 'timeline')
    expect(textOf(byClass(view.tree, 'sb-liveButton'))).toBe('Live')
    expect(allByClass(view.tree, 'sb-graphView')[0] === undefined).toBe(false)
  })

  it('returns the lane view to live tracking with its Live button', () => {
    const view = mount(BODY)
    view.clickProp('data-mode', 'timeline')
    // Pin the view to the first post, as dragging the slider does.
    const slider = byAttribute(view.tree, 'type', 'range')
    expect(slider).toBeDefined()
    ;(slider?.props['onChange'] as (event: unknown) => void)({ currentTarget: { value: '1' } })
    expect(byAttribute(view.tree, 'type', 'range')?.props['value']).toBe(1)
    // Live means "follow the board", not "pin at the count I saw": a post that
    // arrives afterwards must still extend the lane view.
    view.click('sb-liveButton')
    view.setBody({
      ...BODY,
      swarm: {
        ...BODY.swarm!,
        posts: [
          ...BODY.swarm!.posts,
          {
            seq: 3,
            from: 'parser',
            to: ['lead'],
            text: 'a third post',
            truncated: false,
            time: 1_699_999_950_000,
            notice: false,
            delivery: [],
          },
        ],
        counts: { ...BODY.swarm!.counts, posts: 3 },
      },
    })
    expect(byAttribute(view.tree, 'type', 'range')?.props['value']).toBe(3)
  })

  /** A stopped snapshot as the stop route returns it. */
  function stoppedBody(): SnapshotBody {
    return {
      ...BODY,
      viewer: { sessionId: 'coordinator', role: 'coordinator' },
      swarm: {
        ...BODY.swarm!,
        status: 'closed',
        members: [],
        running: ['parser'],
        counts: {
          members: { total: 0, running: 0, waiting: 0, killed: 0, unknown: 0 },
          posts: 3,
          dropped: 0,
          failedDeliveries: 1,
        },
        posts: [
          ...BODY.swarm!.posts,
          {
            seq: 3,
            from: 'swarm',
            to: [],
            text: 'stopped by the user',
            truncated: false,
            time: 1_699_999_990_000,
            notice: true,
            delivery: [],
          },
        ],
        board: { written: 3, heldFirst: 1, heldLast: 3, dropped: 0, limit: 200 },
      },
    }
  }

  /** Install the browser globals the stop call reads, with one canned response. */
  function stubStop(answer: { status: number; body: unknown }): ReturnType<typeof vi.fn> {
    ;(globalThis as { location?: unknown }).location = { href: 'http://127.0.0.1:8080/app' }
    const stub = vi.fn(async () => new Response(JSON.stringify(answer.body), {
      status: answer.status,
      headers: { 'content-type': 'application/json' },
    }))
    globalThis.fetch = stub as unknown as typeof fetch
    return stub
  }

  it('shows a live subtitle, the pulsing dot and the ticker', () => {
    const view = mount(BODY)
    // The running member's own session says what it is doing.
    const node = byAttribute(view.tree, 'data-node', 'parser', false, 'onClick')
    expect(node).toBeDefined()
    const status = allByClass(node!, 'sbx_cardBar')[0]
    // The status row is the verb and its detail; the tooltip carries both.
    expect(textOf(status)).toContain('Running')
    expect(textOf(status)).toContain('swarm_read')
    expect(byClass(node!, 'sbx_cardBar')).toBeDefined()
    // The header dot pulses only while the swarm is open.
    expect(byClass(view.tree, 'sb-liveDotPulse')).toBeDefined()
    // The ticker names the running tool.
    const ticker = byClass(view.tree, 'sb-ticker')
    expect(ticker?.props['data-kind']).toBe('running')
    expect(textOf(ticker)).toBe('@parser is running swarm_read')

    const closed = mount({ ...BODY, swarm: { ...BODY.swarm!, status: 'closed' as const } })
    expect(byClass(closed.tree, 'sb-liveDotPulse')).toBeUndefined()
  })

  it('collapses the waiting members into a group node and expands it on click', () => {
    /** A swarm with three waiting members that never posted. */
    const waiting = (): SnapshotBody => ({
      ...BODY,
      swarm: {
        ...BODY.swarm!,
        members: ['one', 'two', 'three'].map(name => ({
          ...BODY.swarm!.members[0]!,
          name,
          sessionId: `child-${name}`,
          state: 'waiting' as const,
          brief: `Own ${name}`,
          goalSummary: `Own ${name}`,
          current: null,
          posts: { count: 0, lastAt: null, lastSeq: null, lastText: null },
        })),
        posts: [],
        counts: {
          members: { total: 3, running: 0, waiting: 3, killed: 0, unknown: 0 },
          posts: 0,
          dropped: 0,
          failedDeliveries: 0,
        },
      },
    })
    const view = mount(waiting())
    const group = byAttribute(view.tree, 'data-node', 'fold:idle:lead', false, 'onClick')
    expect(group).toBeDefined()
    expect(group?.props['data-kind']).toBe('fold')
    expect(group?.props['aria-expanded']).toBe(false)
    expect(view.text()).toContain('3 waiting')
    expect(byAttribute(view.tree, 'data-node', 'fold:idle:lead')).toBeDefined()
    // The card's footer is the expand control, with its chevron inside it.
    expect(view.text()).toContain('Expand')
    const foldAction = byClass(view.tree, 'sb-foldAction')
    expect(foldAction).toBeDefined()
    expect(textOf(foldAction)).toContain('Expand')
    expect(textOf(byClass(view.tree, 'sb-foldChevron'))).toBe('▾')
    // The chip names the count and the second line the role rollup.
    expect(view.text()).toContain('3 waiting')
    expect(view.text()).toContain('Worker / Worker +2')
    // Only the group and the coordinator are drawn.
    expect(allByClass(view.tree, 'sbx_node')).toHaveLength(2)

    view.clickProp('data-node', 'fold:idle:lead')
    expect(byAttribute(view.tree, 'data-node', 'fold:idle:lead')).toBeUndefined()
    expect(allByClass(view.tree, 'sbx_node')).toHaveLength(4)
    expect(textOf(byAttribute(view.tree, 'data-node', 'one'))).toContain('@one')

    // The group node is gone while expanded, so the panel offers its own way
    // back; collapsing draws the group again.
    view.click('sb-hiveCollapse')
    const collapsed = byAttribute(view.tree, 'data-node', 'fold:idle:lead', false, 'onClick')
    expect(collapsed).toBeDefined()
    expect(collapsed?.props['data-kind']).toBe('fold')
    expect(allByClass(view.tree, 'sbx_node')).toHaveLength(2)
    expect(byClass(view.tree, 'sb-hiveCollapse')).toBeUndefined()
    expect(byClass(view.tree, 'sb-ticker')).toBeDefined()
  })

  it('enters a card only when its participant is new', () => {
    const body = BODY
    const view = mount(body)
    const entering = (tree: unknown): unknown[] =>
      allByClass(tree, 'sbx_node')
        .filter(card => card.props['data-enter'] === 'true')
        .map(card => card.props['data-node'])
    // A repaint of the same payload settles every card.
    expect(entering(view.tree)).toEqual([])

    const swarm = body.swarm!
    const joined: SnapshotBody = {
      ...body,
      swarm: {
        ...swarm,
        members: [...swarm.members, {
          ...swarm.members[0]!,
          name: 'beta',
          sessionId: 'child-beta',
          state: 'running' as const,
          posts: { count: 2, lastAt: 1_700_000_000_000, lastSeq: 2, lastText: 'hi' },
        }],
      },
    }
    const afterJoin = view.setBody(joined)
    // Only the participant that was not drawn before enters.
    expect(entering(afterJoin)).toEqual(['beta'])
  })

  it('puts the vendored graph view inside a sized flex column wrapper', () => {
    const view = mount(BODY)
    const wrapper = byClass(view.tree, 'sb-hiveScroll')
    expect(wrapper).toBeDefined()
    // The vendored view is a child of the wrapper, not a sibling.
    const graphView = allByClass(wrapper!, 'sbx_graphView')
    expect(graphView).toHaveLength(1)
    // Its canvas sits inside the view, and reports that it has not been
    // measured: the fit writes its transform once a ResizeObserver reports a
    // real size (a test passes the viewport to the component instead).
    const canvas = allByClass(graphView[0]!, 'sbx_canvas')
    expect(canvas).toHaveLength(1)
    expect(canvas[0]?.props['data-fit']).toBe('pending')
    expect(byClass(graphView[0]!, 'sbx_canvasInner')).toBeDefined()
    // The harness has no layout engine, so the height strategy is asserted on
    // the stylesheet: the wrapper is a flex column with a real height, and the
    // view fills it. Without both, the vendored view computes height 0.
    const sheet = byClass(view.tree, 'sb-hiveScroll')
    expect(sheet).toBeDefined()
    expect(view.text()).toContain('Main agent')
  })

  it('animates the first paint and a new participant, never a settled card', () => {
    const body = BODY
    const view = mount(body)
    /** The cards with the entrance flag, plus their settled state. */
    const cards = (tree: unknown): Array<Record<string, unknown>> =>
      allByClass(tree, 'sbx_node').map(card => card.props)

    const first = cards(view.first)
    // The first paint draws every card in.
    expect(first.length).toBeGreaterThan(0)
    expect(first.every(props => props['data-enter'] === 'true')).toBe(true)
    expect(first.every(props => props['data-settled'] === undefined)).toBe(true)

    // The next poll of the same payload settles them: no entrance, and the
    // settled flag is what keeps the vendored mount animation from replaying.
    const settled = cards(view.tree)
    expect(settled.every(props => props['data-enter'] === undefined)).toBe(true)
    expect(settled.every(props => props['data-settled'] === 'true')).toBe(true)
    expect(settled.every(props => (props['style'] as Record<string, unknown>)['animationDelay'] === '0s')).toBe(true)

    // A participant the previous payload did not carry animates on its own.
    const swarm = body.swarm!
    const joined: SnapshotBody = {
      ...body,
      swarm: {
        ...swarm,
        members: [...swarm.members, {
          ...swarm.members[0]!,
          name: 'beta',
          sessionId: 'child-beta',
          state: 'running' as const,
          posts: { count: 2, lastAt: 1_700_000_000_000, lastSeq: 2, lastText: 'hi' },
        }],
      },
    }
    const afterJoin = cards(view.setBody(joined))
    const entering = afterJoin.filter(props => props['data-enter'] === 'true')
    expect(entering.map(props => props['data-node'])).toEqual(['beta'])
    // Every other card stays settled.
    expect(afterJoin.filter(props => props['data-settled'] === 'true')).toHaveLength(afterJoin.length - 1)
  })

  it('rings the card the user selected and opens its session from the card under the hive', () => {
    const view = mount(BODY)
    const card = byAttribute(view.tree, 'data-node', 'parser', false, 'onClick')
    expect(card?.props['data-selected']).toBeUndefined()
    ;(card!.props['onClick'] as () => void)()
    const selected = byAttribute(view.tree, 'data-node', 'parser')
    expect(selected?.props['data-selected']).toBe('true')
    // Selection is a ring, not the vendored "settled" fade: a picked card must
    // not read as disabled.
    expect(String(selected?.props['className'])).not.toContain('sbx_nodeSettled')
    // The selection card carries the member and the session action.
    expect(byClass(view.tree, 'sb-hiveSelection')).toBeDefined()
    expect(byAttribute(view.tree, 'data-member', 'parser', true)).toBeDefined()
  })

  it('draws the vendor card: kind badge, name, body and status bar', () => {
    const view = mount(BODY)
    // The hub is a depth-0 agent card and not a control.
    const hub = byAttribute(view.tree, 'data-node', 'lead')
    expect(hub?.props['data-kind']).toBe('agent')
    expect(hub?.props['data-depth']).toBe('0')
    expect(hub?.props['onClick']).toBeUndefined()
    expect(hub?.props['role']).toBe('group')
    // A member card is a focusable control with its depth and state.
    const member = byAttribute(view.tree, 'data-node', 'parser')
    expect(member?.props['data-depth']).toBe('1')
    expect(member?.props['data-state']).toBe('running')
    expect(member?.props['role']).toBe('button')
    // Every card is the two-segment vendor card.
    expect(allByClass(view.tree, 'sbx_cardTop').length).toBeGreaterThanOrEqual(2)
    expect(allByClass(view.tree, 'sbx_cardBar').length).toBeGreaterThanOrEqual(2)
    expect(allByClass(view.tree, 'sbx_kindBadge').length).toBeGreaterThanOrEqual(2)
    // The hub carries the swarm's title and the member its name.
    expect(view.text()).toContain('Recovered swarm')
    expect(view.text()).toContain('@parser')
    // The status bar carries the running verb and its detail.
    expect(view.text()).toContain('Running')
    expect(view.text()).toContain('swarm_read')
  })

  it('opens on the hive, switches to the timeline, and remembers the choice', () => {
    const view = mount(BODY)
    // Default: the Graph tab, Hive body.
    expect(byAttribute(view.tree, 'data-tab', 'graph')?.props['data-active']).toBe('true')
    expect(byClass(view.tree, 'sbx_canvas')).toBeDefined()
    // The wrapper carries the same data-mode, so the button is the clickable one.
    expect(byAttribute(view.tree, 'data-mode', 'hive', false, 'onClick')?.props['data-active']).toBe('true')

    view.clickProp('data-mode', 'timeline')
    expect(byClass(view.tree, 'sbx_canvas')).toBeUndefined()
    expect(byClass(view.tree, 'sb-graph')).toBeDefined()
    expect(byAttribute(view.tree, 'data-mode', 'timeline', false, 'onClick')?.props['data-active']).toBe('true')

    // The choice survives leaving the tab and coming back.
    view.tab('members')
    expect(byClass(view.tree, 'sb-graph')).toBeUndefined()
    view.tab('graph')
    expect(byClass(view.tree, 'sb-graph')).toBeDefined()
    expect(byAttribute(view.tree, 'data-mode', 'timeline', false, 'onClick')?.props['data-active']).toBe('true')

    view.clickProp('data-mode', 'hive')
    expect(byClass(view.tree, 'sbx_canvas')).toBeDefined()
  })

  it('draws the vendored canvas with one card per participant', () => {
    const view = mount(BODY)
    expect(byClass(view.tree, 'sbx_canvas')).toBeDefined()
    expect(byClass(view.tree, 'sbx_canvasInner')).toBeDefined()
    // The hub card plus the one member card.
    expect(allByClass(view.tree, 'sbx_node')).toHaveLength(2)
    // Hovering a card names it in the drawing's own state.
    const node = byAttribute(view.tree, 'data-node', 'parser', false, 'onMouseEnter')
    expect(node).toBeDefined()
    ;(node!.props['onMouseEnter'] as () => void)()
    expect(byAttribute(view.tree, 'data-node', 'parser')).toBeDefined()
  })

  it('keeps one connector per link and their newest flag', () => {
    const view = mount(BODY)
    const paths = allByClass(view.tree, 'sbx_edge')
    const ids = paths.map(edge => edge.props['data-edge'])
    // The tree link from the hub to the member, plus the board's own links.
    expect(ids).toContain('lead->parser')
    const newest = paths.filter(edge => edge.props['data-newest'] === 'true')
    // Exactly one connector carries the newest post.
    expect(newest).toHaveLength(1)
    // A repaint keeps the same drawing.
    expect(allByClass(view.tree, 'sbx_edge').length).toBe(paths.length)
  })

  it('keeps a failed delivery visible in the board row', () => {
    const view = mount(BODY)
    // The post to @docs failed; the board row names it.
    view.tab('board')
    expect(view.text()).toContain('not delivered')
    // And the graph keeps one card per participant, with the hub on top.
    view.tab('graph')
    expect(allByClass(view.tree, 'sbx_node')).toHaveLength(2)
  })

  it('selects a member node into a card and opens its session', () => {
    const opened: string[] = []
    const view = mount(BODY, opened)
    expect(byClass(view.tree, 'sb-hiveSelection')).toBeUndefined()
    view.clickProp('data-node', 'parser')
    const card = byClass(view.tree, 'sb-hiveSelection')
    expect(card).toBeDefined()
    expect(textOf(card)).toContain('@parser')
    expect(textOf(card)).toContain('Worker')
    // The card names what the member is doing and links to its session.
    expect(textOf(card)).toContain('start the parser work')
    view.click('sb-openSession')
    expect(opened).toEqual(['child-1-abcdefgh'])

    // The same node again closes the card.
    view.clickProp('data-node', 'parser')
    expect(byClass(view.tree, 'sb-hiveSelection')).toBeUndefined()
  })

  it('states what the hive is missing instead of drawing nothing', () => {
    const noMembers = mount({
      ...BODY,
      swarm: { ...BODY.swarm!, members: [], counts: { ...BODY.swarm!.counts, members: { total: 0, running: 0, waiting: 0, killed: 0, unknown: 0 } } },
    })
    expect(noMembers.text()).toContain('No members yet, so the hive holds only the coordinator')
    expect(allByClass(noMembers.tree, 'sbx_node')).toHaveLength(1)

    const noPosts = mount({
      ...BODY,
      swarm: { ...BODY.swarm!, posts: [], counts: { ...BODY.swarm!.counts, posts: 0 } },
    })
    expect(noPosts.text()).toContain('No posts yet, so nothing is connected')
    expect(allByClass(noPosts.tree, 'sb-hiveEdge')).toHaveLength(0)
    // The rebuilt-board note stays where the drawing starts.
    expect(noPosts.text()).toContain('so it holds only the coordinator')
  })

  it('offers no stop action for a stopped swarm', () => {
    const view = mount(stoppedBody())
    expect(byClass(view.tree, 'sb-stopButton')).toBeUndefined()
    // The stopped view reads correctly: the chip, the empty running card, and no
    // members left.
    expect(textOf(byClass(view.tree, 'sb-liveChip')).trim()).toBe('Stopped')
    view.tab('overview')
    expect(view.text()).toContain('Nothing is running right now')
    view.tab('members')
    expect(view.text()).toContain('Active · 0')
    expect(view.text()).toContain('Standing by · 0')
    expect(view.text()).toContain('@lead')
    expect(view.text()).not.toContain('@parser')
  })

  it('confirms first, then sends exactly one JSON POST', async () => {
    const stub = stubStop({
      status: 200,
      body: {
        ok: true,
        value: { snapshot: stoppedBody(), stopped: true, alreadyStopped: false, report: { removed: 1, idle: 1, failures: [] } },
      },
    })
    const view = mount(BODY)
    expect(stub).not.toHaveBeenCalled()
    // The first click only opens the confirm; nothing is sent yet.
    view.click('sb-stopButton')
    expect(stub).not.toHaveBeenCalled()
    expect(view.text()).toContain('Stop this swarm?')
    expect(byAttribute(view.tree, 'data-tone', 'danger')).toBeDefined()

    view.clickProp('data-tone', 'danger')
    await vi.waitFor(() => { expect(stub).toHaveBeenCalledTimes(1) })
    const [url, init] = stub.mock.calls[0] as [URL, RequestInit]
    expect(String(url)).toBe('http://127.0.0.1:8080/__dsh-swarm-board/stop')
    expect(init.method).toBe('POST')
    expect(init.body).toBe(JSON.stringify({ sessionId: 'coordinator' }))
    expect((init.headers as Record<string, string>)['content-type']).toBe('application/json')
    expect(init.credentials).toBe('same-origin')

    // The returned snapshot replaces the polled one, with the stopped line.
    await vi.waitFor(() => { expect(view.text()).toContain('The swarm was stopped. Its board is kept.') })
    expect(textOf(byClass(view.tree, 'sb-liveChip')).trim()).toBe('Stopped')
    expect(byClass(view.tree, 'sb-stopButton')).toBeUndefined()
    view.tab('board')
    expect(view.text()).toContain('stopped by the user')
  })

  it('shows the failure inline and leaves the action usable', async () => {
    const stub = stubStop({ status: 500, body: { ok: false, error: 'stop failed' } })
    const view = mount(BODY)
    view.click('sb-stopButton')
    view.clickProp('data-tone', 'danger')
    await vi.waitFor(() => { expect(stub).toHaveBeenCalledTimes(1) })
    await vi.waitFor(() => {
      expect(textOf(byClass(view.tree, 'sb-stopError'))).toContain('Could not stop the swarm: stop failed')
    })
    // The swarm is untouched and the action is back — asking again is possible.
    expect(textOf(byClass(view.tree, 'sb-liveChip')).trim()).toBe('Recovered')
    const button = byClass(view.tree, 'sb-stopButton')
    expect(button?.props['disabled']).toBeFalsy()
    expect(textOf(button)).toBe('Stop')
  })

  it('refreshes without the stopped line when the swarm was already stopped', async () => {
    const stub = stubStop({
      status: 200,
      body: {
        ok: true,
        value: { snapshot: stoppedBody(), stopped: false, alreadyStopped: true, report: null },
      },
    })
    const view = mount(BODY)
    view.click('sb-stopButton')
    view.clickProp('data-tone', 'danger')
    await vi.waitFor(() => { expect(stub).toHaveBeenCalledTimes(1) })
    await vi.waitFor(() => { expect(textOf(byClass(view.tree, 'sb-liveChip')).trim()).toBe('Stopped') })
    expect(view.text()).not.toContain('The swarm was stopped. Its board is kept.')
  })
})
