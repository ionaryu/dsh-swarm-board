/**
 * The browser half.
 *
 * One sidebar entry and one main panel, registered behind the slots they
 * belong to. The row's click is the sidebar's, so this half only supplies the
 * glyph and the metadata; the panel polls the read-only route the host half
 * registers and renders what it finds.
 * @module dsh-swarm-board/client
 */

import type { ClientContext, LocaleService } from './context.ts'
import { SwarmIcon } from './icon.ts'
import { NS, translatorFor } from './locales.ts'
import { SwarmPanel, type SwarmPanelInjected } from './panel.ts'
import { dropStyles, ensureStyles } from './styles.ts'

/** Panel id: the sidebar list id and the `main` key are the same string. */
export const PANEL_ID = 'dsh-swarm-board'

/**
 * Sidebar order. Shipped rows today: 0 Plugins, 10 Automation tasks,
 * 20 Context Insights, 20 Task Board, 30 Free Search.
 */
export const PANEL_ORDER = 40

/** Plugin name; the client module loader overwrites it with the module id. */
export const name = 'swarm-board'

/** Slots is the only hard seat; ordering waits for the shell that declares it. */
export const inject = ['slots']

/** The workspace service face this plugin reads for the "open" action. */
interface WorkspaceService {
  openSession?(target: string): void
}

/**
 * Register the sidebar entry, the panel, their stylesheet and the dictionaries.
 * @param ctx - client plugin context.
 * @returns nothing; every registration is an effect of this fiber.
 */
export function apply(ctx: ClientContext): void {
  const locale = ctx.get('locale') as LocaleService | undefined
  const t = translatorFor(locale, ctx)
  const workspace = ctx.get('uiWorkspace') as WorkspaceService | undefined
  // Without the workspace service the panel still renders; only the button that
  // navigates to another conversation is withheld.
  const openSession = typeof workspace?.openSession === 'function'
    ? (sessionId: string): void => { workspace.openSession?.(sessionId) }
    : undefined

  ctx.effect(() => {
    ensureStyles()
    return dropStyles
  }, 'swarm-board: styles')

  ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
    name: 'sidebar.panellist',
    id: PANEL_ID,
    order: PANEL_ORDER,
    locale: NS,
    label: () => t('panel'),
  }, SwarmIcon))

  // The panel gets our own translator through the inject face instead of the
  // shell's synthesized `t` seat: an installed bundle's declared namespace does
  // not resolve through that seat, and `bind()` itself is what the sidebar
  // label already proves works. No `locale` option here, so no seat is
  // synthesized for this entry at all.
  ctx.slots.inject('main', () => ctx.slots.register({
    name: 'main',
    key: PANEL_ID,
    inject: (): SwarmPanelInjected => ({ translate: t, openSession }),
  }, SwarmPanel))
}
