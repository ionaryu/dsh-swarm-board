/**
 * The client services and props this plugin's browser half reads.
 *
 * Declared locally rather than imported from the harness packages: the plugin
 * ships stand-alone, so those packages are not resolvable from the published
 * code, and the shapes below are the documented contract of the seats used.
 * @module dsh-swarm-board/client/context
 */

/** Translate one key of this plugin's locale namespace. */
export type Translate = (key: string, params?: Readonly<Record<string, string | number>>) => string

/** Selector hook over one client snapshot; the framework supplies the store. */
export interface SnapshotSelectorHook<T> {
  <S>(selector: (state: T) => S): S
}

/** One row of the Session list: identity plus local reference counts. */
export interface SessionRow {
  readonly id: string
  readonly retainedBy: { readonly mainView?: number }
}

/** The Session list and the references views hold on it. */
export interface SessionListState {
  readonly byId: Readonly<Record<string, SessionRow>>
}

/** Selector hook over the Session list. */
export type UseSessions = SnapshotSelectorHook<SessionListState>

/** One slot registration. */
export interface SlotOptions {
  readonly name: string
  /** List id; for `sidebar.panellist` it also keys the matching `main` panel. */
  readonly id?: string
  /** Keyed id; for `main` it is the panel the sidebar selects. */
  readonly key?: string
  /** Ascending position among the entries. */
  readonly order?: number
  /** Dictionary namespace; the renderer synthesizes the `t` seat from it. */
  readonly locale?: string
  /** Display label, re-read on every projection so it follows the locale. */
  readonly label?: () => string
  /** Registrant face whose members the renderer merges into the component props. */
  readonly inject?: () => object
}

/** The slot registry. */
export interface SlotsService {
  /** Run `factory` while the slot is declared; its disposer removes the contribution. */
  inject(name: string, factory: () => () => void): () => void
  register(options: SlotOptions, component: unknown): () => void
}

/** The client locale service. */
export interface LocaleService {
  /** Add one dictionary; the returned disposer removes it. */
  register(namespace: string, locale: string, dictionary: Record<string, string>): () => void
  /** Bind one namespace to a translate function that reads the active locale when called. */
  bind(namespace: string): Translate
}

/** The client plugin context. */
export interface ClientContext {
  readonly slots: SlotsService
  /** Run one setup and record its disposer as an effect of this fiber. */
  effect(run: () => void | (() => void), label?: string): unknown
  /** Read one service; `undefined` when it is not composed. */
  get(name: string): unknown
  readonly logger?: { warn(...args: unknown[]): void }
}
