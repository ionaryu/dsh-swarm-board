/**
 * The panel's stylesheet.
 *
 * One injected `<style>` node, semantic theme tokens only, no custom fonts and
 * no literal colors, so both color schemes and the user's font size work.
 * @module dsh-swarm-board/client/styles
 */

/** Id of the injected style node. */
const STYLE_ID = 'dsh-swarm-board-style'

/** Everything the panel draws. */
const CSS = `
.sb-panel {
  display: flex;
  flex-direction: column;
  gap: 16px;
  height: 100%;
  overflow: auto;
  padding: 20px 24px 32px;
  color: var(--dsw-alias-label-primary);
  font-family: var(--dsw-font-family);
  font-size: 13px;
  line-height: 1.5;
}
.sb-panel *, .sb-panel *::before, .sb-panel *::after { box-sizing: border-box; }
.sb-head { display: flex; flex-direction: column; gap: 6px; }
.sb-titleRow { display: flex; align-items: center; gap: 8px; min-width: 0; }
.sb-title {
  margin: 0;
  font-size: 15px;
  font-weight: 600;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.sb-chip {
  flex: none;
  padding: 1px 8px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 999px;
  font-size: 11px;
  color: var(--dsw-alias-label-secondary);
}
.sb-chip[data-status='active'] { color: var(--dsw-alias-state-success-primary); }
.sb-chip[data-status='closed'] { color: var(--dsw-alias-label-tertiary); }
.sb-chip[data-status='recovered'] { color: var(--dsw-alias-state-warn-primary); }
.sb-recoveredNote {
  margin: 0;
  padding-left: 8px;
  border-left: 2px solid var(--dsw-alias-state-warn-primary);
  font-size: 12px;
  color: var(--dsw-alias-label-secondary);
  word-break: break-word;
}
.sb-task {
  margin: 0;
  color: var(--dsw-alias-label-secondary);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  white-space: pre-wrap;
  word-break: break-word;
}
.sb-counts { margin: 0; font-size: 12px; color: var(--dsw-alias-label-tertiary); }
.sb-running { margin: 0; font-size: 12px; color: var(--dsw-alias-label-secondary); }
.sb-running[data-idle='true'] { color: var(--dsw-alias-label-tertiary); }
.sb-subhead {
  margin: 0 0 8px;
  font-size: 12px;
  font-weight: 600;
  color: var(--dsw-alias-label-secondary);
}
.sb-members { margin: 0; padding: 0; list-style: none; display: flex; flex-direction: column; gap: 8px; }
.sb-member {
  padding: 10px 12px;
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: var(--dsw-radius-sm);
  background: var(--dsw-alias-bg-layer-1);
}
.sb-member[data-state='running'] { border-color: var(--dsw-alias-border-selected); }
.sb-member[data-state='killed'] { opacity: 0.55; }
.sb-memberHead { display: flex; align-items: baseline; gap: 8px; flex-wrap: wrap; }
.sb-name { font-weight: 600; }
.sb-role, .sb-state { font-size: 11px; color: var(--dsw-alias-label-tertiary); }
.sb-state[data-state='running'] { color: var(--dsw-alias-state-success-primary); }
.sb-state[data-state='waiting'] { color: var(--dsw-alias-state-warn-primary); }
.sb-state[data-unknown='true'] { color: var(--dsw-alias-label-caption); }
.sb-brief {
  margin: 6px 0 0;
  font-size: 12px;
  color: var(--dsw-alias-label-secondary);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  word-break: break-word;
}
.sb-goal {
  margin-right: 6px;
  font-size: 10px;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: var(--dsw-alias-label-caption);
}
.sb-session { margin: 4px 0 0; font-size: 11px; color: var(--dsw-alias-label-caption); }
.sb-board {
  display: flex;
  flex-direction: column;
  padding-top: 12px;
  border-top: 1px solid var(--dsw-alias-border-l1);
}
.sb-feed {
  margin: 0;
  padding: 2px 12px;
  list-style: none;
  background: var(--dsw-alias-bg-layer-1);
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: var(--dsw-radius-sm);
}
.sb-post { padding: 10px 0; }
.sb-post + .sb-post { border-top: 1px solid var(--dsw-alias-border-l1); }
.sb-postHead { display: flex; align-items: baseline; gap: 8px; flex-wrap: wrap; }
.sb-seq { font-size: 11px; color: var(--dsw-alias-label-caption); font-variant-numeric: tabular-nums; }
.sb-speaker { font-weight: 600; font-size: 12px; }
.sb-audience { font-size: 12px; color: var(--dsw-alias-label-secondary); }
.sb-time { margin-left: auto; font-size: 11px; color: var(--dsw-alias-label-caption); }
.sb-text {
  margin: 4px 0 0;
  white-space: pre-wrap;
  word-break: break-word;
  display: -webkit-box;
  -webkit-line-clamp: 4;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.sb-post[data-notice='true'] .sb-text { color: var(--dsw-alias-label-tertiary); font-style: italic; }
.sb-failure { margin: 4px 0 0; font-size: 12px; color: var(--dsw-alias-state-warn-label); word-break: break-word; }
.sb-note { margin: 4px 0 0; font-size: 11px; color: var(--dsw-alias-label-tertiary); word-break: break-word; }
.sb-empty { margin: 0; font-size: 12px; color: var(--dsw-alias-label-tertiary); }
.sb-emptyState { display: flex; flex-direction: column; gap: 8px; padding-top: 8px; }
.sb-others { display: flex; flex-direction: column; }
.sb-othersList { margin: 0; padding: 0; list-style: none; display: flex; flex-direction: column; gap: 8px; }
.sb-other {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: var(--dsw-radius-sm);
}
.sb-other .sb-name { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.sb-other .sb-role { margin-left: auto; }
.sb-button {
  flex: none;
  height: 26px;
  padding: 0 10px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: var(--dsw-radius-xs);
  background: transparent;
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: 12px;
  cursor: pointer;
}
.sb-button:hover { background: var(--dsw-alias-interactive-bg-hover); }
.sb-button:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary);
  outline-offset: 1px;
}
.sb-banner {
  margin: 0;
  padding: 8px 12px;
  border: 1px solid var(--dsw-alias-state-warn-primary);
  border-radius: var(--dsw-radius-sm);
  font-size: 12px;
  color: var(--dsw-alias-state-warn-label);
  word-break: break-word;
}
.sb-foot { margin-top: auto; font-size: 11px; color: var(--dsw-alias-label-caption); }
.sb-loading { display: flex; flex-direction: column; gap: 8px; }
.sb-skeleton {
  height: 12px;
  border-radius: var(--dsw-radius-xs);
  background: var(--dsw-alias-bg-skeleton);
}
.sb-skeleton[data-width='wide'] { width: 60%; }
.sb-skeleton[data-width='narrow'] { width: 35%; }
`

/**
 * Inject the stylesheet once per page.
 * @returns nothing; a safe no-op outside a browser.
 */
export function ensureStyles(): void {
  if (typeof document === 'undefined') return
  if (document.getElementById(STYLE_ID) !== null) return
  const style = document.createElement('style')
  style.id = STYLE_ID
  style.textContent = CSS
  document.head.append(style)
}

/**
 * Remove the stylesheet this plugin injected.
 * @returns nothing; a safe no-op outside a browser.
 */
export function dropStyles(): void {
  if (typeof document === 'undefined') return
  document.getElementById(STYLE_ID)?.remove()
}
