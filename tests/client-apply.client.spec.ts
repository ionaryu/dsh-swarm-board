/**
 * Registration tests for the browser half: the sidebar row and the panel share
 * one id, both leave with the fiber, and the dictionaries are effects.
 */
import { describe, expect, it, vi } from 'vitest'
import { apply, inject, name, PANEL_ID, PANEL_ORDER } from '../src/client/index.ts'
import type { ClientContext, SlotOptions } from '../src/client/context.ts'
import { NS } from '../src/client/locales.ts'

interface Entry {
  readonly slot: string
  readonly options: SlotOptions
  readonly component: unknown
}

/** A locale service that records what it was given. */
function fakeLocale() {
  const registered: Array<{ namespace: string; locale: string; dictionary: Record<string, string> }> = []
  const disposed: string[] = []
  return {
    registered,
    disposed,
    register(namespace: string, locale: string, dictionary: Record<string, string>): () => void {
      registered.push({ namespace, locale, dictionary })
      let live = true
      return () => {
        if (!live) return
        live = false
        disposed.push(locale)
      }
    },
    bind(namespace: string): (key: string) => string {
      return (key: string) => `${namespace}:${key}`
    },
  }
}

/** A client context that records slots, effects and service reads. */
function fakeContext(options: {
  readonly locale?: ReturnType<typeof fakeLocale>
  readonly workspace?: { openSession(target: string): void }
} = {}) {
  const entries: Entry[] = []
  const effects: Array<{ label: string; dispose: () => void }> = []
  const ctx: ClientContext = {
    slots: {
      inject: (_slot: string, factory: () => () => void) => factory(),
      register: (slotOptions: SlotOptions, component: unknown) => {
        const entry: Entry = { slot: slotOptions.name, options: slotOptions, component }
        entries.push(entry)
        return () => {
          const at = entries.indexOf(entry)
          if (at >= 0) entries.splice(at, 1)
        }
      },
    },
    effect: (run: () => void | (() => void), label?: string) => {
      const dispose = run()
      if (typeof dispose === 'function') effects.push({ label: label ?? '', dispose })
      return () => {}
    },
    get: (service: string) => {
      if (service === 'locale') return options.locale
      if (service === 'uiWorkspace') return options.workspace
      return undefined
    },
  }
  return { ctx, entries, effects }
}

describe('client plugin exports', () => {
  it('declares its name and the slots seat', () => {
    expect(name).toBe('swarm-board')
    expect(inject).toEqual(['slots'])
    expect(PANEL_ID).toBe('dsh-swarm-board')
    expect(PANEL_ORDER).toBe(40)
  })
})

describe('apply', () => {
  it('registers the sidebar row and the panel under the same id', () => {
    const { ctx, entries } = fakeContext()
    apply(ctx)
    expect(entries.map(entry => entry.slot)).toEqual(['sidebar.panellist', 'main'])
    const icon = entries[0]!
    expect(icon.options).toMatchObject({ id: PANEL_ID, order: PANEL_ORDER, locale: NS })
    expect(icon.options.label?.()).toBe('Swarm')
    const panel = entries[1]!
    expect(panel.options).toMatchObject({ key: PANEL_ID })
    expect(typeof panel.options.inject).toBe('function')
    // The panel declares no locale namespace: its strings come from the
    // injected translator, not from a shell-synthesized seat.
    expect(panel.options.locale).toBeUndefined()
  })

  it('injects its own translator into the panel', () => {
    const { ctx, entries } = fakeContext()
    apply(ctx)
    const injected = entries[1]?.options.inject?.() as { translate?: (key: string) => string }
    expect(typeof injected.translate).toBe('function')
    expect(injected.translate?.('panel')).toBe('Swarm')
  })

  it('installs the stylesheet as one effect', () => {
    const { ctx, effects } = fakeContext()
    apply(ctx)
    expect(effects.map(effect => effect.label)).toContain('swarm-board: styles')
  })

  it('registers both dictionaries as one removable effect', () => {
    const locale = fakeLocale()
    const { ctx, effects } = fakeContext({ locale })
    apply(ctx)
    expect(locale.registered.map(entry => [entry.namespace, entry.locale])).toEqual([
      [NS, 'en'],
      [NS, 'ko'],
    ])
    expect(locale.registered[0]?.dictionary.panel).toBe('Swarm')
    expect(locale.registered[1]?.dictionary.panel).toBe('스웜')
    const dictionaryEffect = effects.find(effect => effect.label === 'swarm-board: dictionaries')
    expect(dictionaryEffect).toBeDefined()
    dictionaryEffect?.dispose()
    expect(locale.disposed).toEqual(['en', 'ko'])
    // The label follows the locale service, so a live shell shows its language.
    expect(effects.length).toBe(2)
  })

  it('hands the panel the workspace navigator when the shell provides one', () => {
    const openSession = vi.fn()
    const { ctx, entries } = fakeContext({ workspace: { openSession } })
    apply(ctx)
    const injected = entries[1]?.options.inject?.() as {
      openSession?: (id: string) => void
      translate?: (key: string) => string
    }
    injected.openSession?.('session-2')
    expect(openSession).toHaveBeenCalledWith('session-2')
  })

  it('withholds the navigator when the shell has no workspace service', () => {
    const { ctx, entries } = fakeContext()
    apply(ctx)
    const injected = entries[1]?.options.inject?.() as { openSession?: (id: string) => void }
    expect(injected.openSession).toBeUndefined()
  })

  it('falls back to English without a locale service', () => {
    const { ctx, entries } = fakeContext()
    apply(ctx)
    expect(entries[0]?.options.label?.()).toBe('Swarm')
  })
})
