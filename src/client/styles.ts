/**
 * The panel's stylesheet.
 *
 * One injected `<style>` node, semantic theme tokens only, no custom fonts and
 * no literal colors, so both color schemes and the user's font size work. The
 * two pixel sizes are exact multiples of the avatar grid, which is what keeps
 * the glyphs crisp.
 * @module dsh-swarm-board/client/styles
 */

/** Id of the injected style node. */
import { CSS as GRAPH_CSS } from './graph/styles.ts'

/** Id of the panel's own stylesheet node. */
const STYLE_ID = 'dsh-swarm-board-style'

/** Everything the panel draws. */
const CSS = `
.sb-panel {
  display: flex;
  flex-direction: column;
  gap: 14px;
  height: 100%;
  overflow: auto;
  padding: 18px 22px 28px;
  color: var(--dsw-alias-label-primary);
  font-family: var(--dsw-font-family);
  font-size: 13px;
  line-height: 1.5;
  /* One radius and one accent for every card in the panel. */
  --sb-radius: var(--dsw-radius-md);
  --sb-gap: 12px;
  --sb-accent: var(--dsw-alias-state-business-primary);
  --sb-muted: var(--dsw-alias-label-tertiary);
  /* Edge tones are chosen to stay visible on the card: the accent and its
     partner are saturated, and only the dashed waiting edge is muted. */
  --sb-edge-accent: var(--dsw-alias-state-business-primary);
  --sb-edge-back: var(--dsw-alias-state-success-primary);
  --sb-edge-peer: var(--dsw-alias-label-secondary);
  --sb-edge-warn: var(--dsw-alias-state-warn-primary);
  --sb-edge-grey: var(--dsw-alias-label-tertiary);
}
.sb-panel *, .sb-panel *::before, .sb-panel *::after { box-sizing: border-box; }
.sb-head { display: flex; align-items: center; gap: 12px; justify-content: space-between; }
.sb-headActions { display: flex; align-items: center; gap: 8px; flex: none; }
.sb-stopConfirm { display: inline-flex; align-items: center; gap: 6px; }
.sb-stopAsk { font-size: 12px; color: var(--dsw-alias-label-secondary); }
.sb-stopButton {
  flex: none;
  height: 26px;
  padding: 0 10px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: var(--dsw-radius-xs);
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  font: inherit;
  font-size: 12px;
  cursor: pointer;
}
.sb-stopButton:hover:not(:disabled) { background: var(--dsw-alias-interactive-bg-hover); }
.sb-stopButton[data-tone='danger'] {
  border-color: var(--dsw-alias-state-error-primary);
  color: var(--dsw-alias-state-error-primary);
}
.sb-stopButton:disabled { cursor: default; opacity: 0.6; }
.sb-stopButton:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 1px; }
.sb-stopError {
  margin: 0;
  font-size: 12px;
  color: var(--dsw-alias-state-warn-label);
  word-break: break-word;
}
.sb-title {
  margin: 0;
  min-width: 0;
  font-size: 16px;
  font-weight: 600;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.sb-liveChip {
  flex: none;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 3px 10px;
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: 999px;
  background: var(--dsw-alias-bg-layer-1);
  font-size: 11px;
  color: var(--dsw-alias-label-secondary);
}
.sb-liveDot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--dsw-alias-state-success-primary);
}
.sb-liveDot[data-state='closed'] { background: var(--dsw-alias-label-caption); }
.sb-liveDot[data-state='recovered'] { background: var(--dsw-alias-state-warn-primary); }
.sb-liveChip[data-state='active'] { color: var(--dsw-alias-state-success-primary); }
.sb-liveChip[data-state='closed'] { color: var(--dsw-alias-label-tertiary); }
.sb-liveChip[data-state='recovered'] { color: var(--dsw-alias-state-warn-primary); }
.sb-tabs {
  display: flex;
  gap: 4px;
  border-bottom: 1px solid var(--dsw-alias-border-l1);
}
.sb-tab {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 7px 10px 8px;
  border: 0;
  border-bottom: 2px solid transparent;
  background: transparent;
  color: var(--dsw-alias-label-tertiary);
  font: inherit;
  font-size: 13px;
  cursor: pointer;
}
.sb-tab:hover { color: var(--dsw-alias-label-primary); }
.sb-tab[data-active='true'] {
  color: var(--dsw-alias-label-primary);
  border-bottom-color: var(--dsw-alias-brand-primary);
}
.sb-tabCount {
  padding: 0 5px;
  border-radius: 999px;
  background: var(--dsw-alias-bg-layer-1);
  border: 1px solid var(--dsw-alias-border-l1);
  font-size: 10px;
  color: var(--dsw-alias-label-tertiary);
  font-variant-numeric: tabular-nums;
}
.sb-view { display: flex; flex-direction: column; gap: 14px; }
.sb-card {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 14px;
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: var(--sb-radius);
  background: var(--dsw-alias-bg-layer-1);
}
.sb-cardHead { display: flex; align-items: center; gap: 8px; justify-content: space-between; }
.sb-cardTitle { margin: 0; font-size: 13px; font-weight: 600; }
.sb-cardToggle {
  width: 100%;
  padding: 0;
  border: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  cursor: pointer;
  text-align: left;
}
.sb-chevron {
  flex: none;
  font-size: 14px;
  color: var(--dsw-alias-label-tertiary);
  transform: rotate(90deg);
  transition: transform 120ms ease;
}
.sb-chevron[data-open='true'] { transform: rotate(-90deg); }
@media (prefers-reduced-motion: reduce) { .sb-chevron { transition: none; } }
.sb-caption {
  margin: 0;
  font-size: 10px;
  font-weight: 600;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--dsw-alias-label-caption);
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
.sb-goalCard { gap: 8px; }
.sb-goalTitle { margin: 0; font-size: 20px; font-weight: 650; line-height: 1.25; word-break: break-word; }
.sb-goalText { margin: 0; color: var(--dsw-alias-label-secondary); word-break: break-word; }
.sb-meta { margin: 2px 0 0; font-size: 11px; color: var(--dsw-alias-label-tertiary); }
.sb-muted { margin: 0; font-size: 12px; color: var(--dsw-alias-label-tertiary); word-break: break-word; }
.sb-recovered {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding-left: 8px;
  border-left: 2px solid var(--dsw-alias-state-warn-primary);
}
.sb-recoveredLine { margin: 0; font-size: 12px; color: var(--dsw-alias-label-secondary); word-break: break-word; }
.sb-runRows, .sb-taskRows, .sb-nextRows { margin: 0; padding: 0; list-style: none; display: flex; flex-direction: column; gap: 2px; }
.sb-runRow {
  display: grid;
  grid-template-columns: 14px minmax(0, 1fr) auto;
  align-items: center;
  gap: 10px;
  padding: 8px 0;
}
.sb-runRow + .sb-runRow { border-top: 1px solid var(--dsw-alias-border-l1); }
.sb-runBody { min-width: 0; }
.sb-runTask { margin: 0; font-size: 13px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.sb-runSub { margin: 0; font-size: 11px; color: var(--dsw-alias-label-tertiary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.sb-spinner {
  width: 12px;
  height: 12px;
  border: 2px solid var(--dsw-alias-border-l2);
  border-top-color: var(--dsw-alias-brand-primary);
  border-radius: 50%;
  animation: sb-spin 900ms linear infinite;
}
@keyframes sb-spin { to { transform: rotate(360deg); } }
@media (prefers-reduced-motion: reduce) { .sb-spinner { animation: none; } }
.sb-taskRows { gap: 6px; }
.sb-taskRow, .sb-nextRow {
  display: grid;
  grid-template-columns: 14px minmax(0, 1fr) auto;
  align-items: center;
  gap: 10px;
}
.sb-check { color: var(--dsw-alias-state-success-primary); font-size: 12px; }
.sb-circle {
  width: 10px;
  height: 10px;
  border: 1.5px solid var(--dsw-alias-border-l2);
  border-radius: 50%;
}
.sb-taskBody { min-width: 0; }
.sb-taskText { margin: 0; font-size: 12px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.sb-taskSub { margin: 0; font-size: 11px; color: var(--dsw-alias-label-tertiary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.sb-upNext { display: flex; flex-direction: column; gap: 6px; margin-top: 4px; }
.sb-memberChip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 2px 8px 2px 2px;
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: 999px;
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  font: inherit;
  font-size: 11px;
  cursor: pointer;
}
.sb-memberChip:hover, .sb-memberChip[data-selected='true'] {
  border-color: var(--dsw-alias-border-selected);
  color: var(--dsw-alias-label-primary);
}
.sb-chipName { font-size: 11px; }
.sb-section { display: flex; flex-direction: column; gap: 10px; }
.sb-sectionTitle { margin: 0; font-size: 13px; font-weight: 600; color: var(--dsw-alias-label-secondary); }
.sb-threads { margin: 0; padding: 0; list-style: none; display: grid; gap: 10px; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); }
.sb-thread {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 12px;
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: var(--sb-radius);
  background: var(--dsw-alias-bg-layer-1);
}
.sb-threadHead { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.sb-threadFraction { font-size: 11px; color: var(--dsw-alias-label-tertiary); font-variant-numeric: tabular-nums; }
.sb-threadDesc { margin: 0; font-size: 12px; word-break: break-word; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.sb-threadNow { margin: 0; font-size: 11px; color: var(--dsw-alias-label-tertiary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.sb-coordinator {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px;
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: var(--sb-radius);
  background: var(--dsw-alias-bg-layer-1);
}
.sb-coordinatorBody { display: flex; flex-direction: column; gap: 1px; min-width: 0; }
.sb-teamRow { margin: 0; padding: 0; list-style: none; display: flex; gap: 14px; flex-wrap: wrap; }
.sb-teamCell { display: flex; flex-direction: column; align-items: center; gap: 4px; }
.sb-teamName { font-size: 11px; color: var(--dsw-alias-label-tertiary); max-width: 72px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.sb-avatarButton {
  padding: 0;
  border: 0;
  border-radius: 10px;
  background: transparent;
  cursor: pointer;
}
.sb-avatar {
  display: block;
  border-radius: 6px;
  background: var(--dsw-alias-bg-layer-1);
}
.sb-avatar rect { fill: currentColor; }
.sb-avatar[data-selected='true'] { outline: 2px solid var(--dsw-alias-border-selected); outline-offset: 1px; }
.sb-avatar[data-large='true'] { border-radius: 10px; }
.sb-avatarButton:hover .sb-avatar { outline: 1px solid var(--dsw-alias-border-l2); outline-offset: 1px; }
.sb-toolbar { display: flex; align-items: center; gap: 8px; }
.sb-search {
  flex: 1 1 auto;
  min-width: 0;
  height: 30px;
  padding: 0 10px;
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: var(--sb-radius);
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: 12px;
}
.sb-search::placeholder { color: var(--dsw-alias-label-caption); }
.sb-search:focus-visible, .sb-iconButton:focus-visible, .sb-tab:focus-visible,
.sb-memberChip:focus-visible, .sb-avatarButton:focus-visible, .sb-cardToggle:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary);
  outline-offset: 1px;
}
.sb-iconButton {
  flex: none;
  width: 30px;
  height: 30px;
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: var(--sb-radius);
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-secondary);
  font: inherit;
  font-size: 14px;
  cursor: pointer;
}
.sb-iconButton[data-active='true'] {
  border-color: var(--dsw-alias-state-warn-primary);
  color: var(--dsw-alias-state-warn-primary);
}
.sb-iconFilter { display: block; }
.sb-feed { margin: 0; padding: 0; list-style: none; }
.sb-newDivider {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 0;
  font-size: 10px;
  font-weight: 600;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--dsw-alias-brand-primary);
}
.sb-newDivider::after {
  content: '';
  flex: 1 1 auto;
  height: 1px;
  background: var(--dsw-alias-border-l1);
}
.sb-post { padding: 10px 0; }
.sb-post + .sb-post { border-top: 1px solid var(--dsw-alias-border-l1); }
.sb-postHead { display: flex; align-items: flex-start; gap: 8px; }
.sb-postByline { min-width: 0; }
.sb-postBy { margin: 0; font-size: 12px; }
.sb-audience { color: var(--dsw-alias-label-tertiary); }
.sb-postMeta { margin: 0; font-size: 11px; color: var(--dsw-alias-label-caption); font-variant-numeric: tabular-nums; }
.sb-postText {
  margin: 6px 0 0;
  white-space: pre-wrap;
  word-break: break-word;
  font-size: 13px;
}
.sb-code {
  padding: 0 4px;
  border-radius: var(--dsw-radius-xs);
  background: var(--dsw-alias-interactive-bg-hover);
  font-family: var(--dsw-font-family-mono, ui-monospace, monospace);
  font-size: 12px;
}
.sb-failure { margin: 6px 0 0; font-size: 12px; color: var(--dsw-alias-state-warn-label); word-break: break-word; }
.sb-note { margin: 0; font-size: 11px; color: var(--dsw-alias-label-tertiary); word-break: break-word; }
.sb-empty { margin: 0; font-size: 12px; color: var(--dsw-alias-label-tertiary); }
.sb-group { display: flex; flex-direction: column; gap: 6px; }
.sb-groupTitle { margin: 0; font-size: 10px; font-weight: 600; letter-spacing: 0.08em; text-transform: uppercase; color: var(--dsw-alias-label-caption); }
.sb-memberList { margin: 0; padding: 0; list-style: none; display: flex; flex-direction: column; }
.sb-memberRow {
  display: grid;
  grid-template-columns: 20px minmax(0, 1fr) auto;
  align-items: center;
  gap: 10px;
  padding: 9px 0;
  border-top: 1px solid var(--dsw-alias-border-l1);
}
.sb-memberRow[data-state='killed'] { opacity: 0.55; }
.sb-memberRow[data-selected='true'] { background: var(--dsw-alias-interactive-bg-hover); }
.sb-coordinatorList .sb-memberRow { border-top: 0; }
.sb-memberMain { min-width: 0; }
.sb-memberLine { margin: 0; display: flex; align-items: baseline; gap: 6px; flex-wrap: wrap; }
.sb-name { font-weight: 600; font-size: 12px; }
.sb-role { font-size: 11px; color: var(--dsw-alias-label-tertiary); }
.sb-memberTask { margin: 1px 0 0; font-size: 12px; color: var(--dsw-alias-label-secondary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.sb-memberSub { margin: 0; font-size: 11px; color: var(--dsw-alias-label-caption); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.sb-memberRight { text-align: right; }
.sb-session { margin: 0; font-size: 11px; color: var(--dsw-alias-label-caption); }
.sb-postCount { margin: 0; font-size: 11px; color: var(--dsw-alias-label-tertiary); font-variant-numeric: tabular-nums; }
.sb-state { font-size: 11px; color: var(--dsw-alias-label-tertiary); }
.sb-state[data-state='running'] { color: var(--dsw-alias-state-success-primary); }
.sb-state[data-state='waiting'] { color: var(--dsw-alias-state-warn-primary); }
.sb-state[data-state='killed'] { color: var(--dsw-alias-label-caption); }
.sb-graphHead { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.sb-graphLead { display: flex; align-items: center; gap: 8px; min-width: 0; }
.sb-graphSummary { margin: 0; font-size: 12px; color: var(--dsw-alias-label-secondary); font-variant-numeric: tabular-nums; }
.sb-graphControls { display: flex; align-items: center; gap: 10px; }
.sb-range { flex: 1 1 auto; min-width: 0; accent-color: var(--dsw-alias-brand-primary); }
.sb-graph {
  width: 100%;
  height: auto;
  padding: 8px 10px;
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: var(--sb-radius);
  background: var(--dsw-alias-bg-layer-1);
}
.sb-graphLane { stroke: var(--dsw-alias-border-l1); stroke-width: 1; }
.sb-graphLane[data-empty='true'] { stroke-dasharray: 4 4; }
.sb-graphEdge { stroke: var(--dsw-alias-state-success-primary); stroke-width: 1.5; opacity: 0.55; }
.sb-graphNode { fill: var(--dsw-alias-state-success-primary); }
.sb-graphNode[data-newest='true'] { fill: var(--dsw-alias-brand-primary); }
.sb-graphLabel { fill: var(--dsw-alias-label-tertiary); font-size: 11px; }
.sb-legend { margin: 0; padding: 0; list-style: none; display: flex; gap: 14px; flex-wrap: wrap; }
.sb-legendItem { display: inline-flex; align-items: center; gap: 6px; font-size: 11px; color: var(--dsw-alias-label-tertiary); }
.sb-legendSwatch { width: 8px; height: 8px; border-radius: 50%; background: var(--dsw-alias-state-success-primary); }
.sb-legendSwatch[data-kind='newest'] { background: var(--dsw-alias-brand-primary); }
.sb-legendSwatch[data-kind='waiting'] { background: transparent; border: 1px dashed var(--dsw-alias-border-l2); }
.sb-legendSwatch[data-kind='failed'] { background: var(--dsw-alias-state-warn-primary); }
.sb-modes {
  display: inline-flex;
  flex: none;
  gap: 2px;
  padding: 2px;
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: 999px;
  background: var(--dsw-alias-bg-layer-1);
}
.sb-mode {
  height: 22px;
  padding: 0 10px;
  border: 0;
  border-radius: 999px;
  background: transparent;
  color: var(--dsw-alias-label-tertiary);
  font: inherit;
  font-size: 11px;
  cursor: pointer;
}
.sb-mode:hover { color: var(--dsw-alias-label-primary); }
.sb-mode[data-active='true'] {
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-primary);
}
.sb-mode:focus-visible { outline: 2px solid var(--sb-accent); outline-offset: 1px; }
.sb-hiveBody { display: flex; flex-direction: column; gap: 10px; }
/* The canvas: a dotted grid with no frame, and real cards on top of it. */
.sb-hiveScroll {
  /* The vendored view is a flex child sized by flex:1 and min-height:0, and its
     canvas is absolutely positioned inside it. A block wrapper gives that view
     height 0, so it clips every card: the wrapper has to supply the height and
     the column context, and the view then fills it. Overflow stays here, so a
     tree deeper than the box scrolls instead of spilling onto the ticker. */
  display: flex;
  flex-direction: column;
  height: min(64vh, 520px);
  min-height: 320px;
  overflow: auto;
  padding-bottom: 4px;
}
/* The fold card's action row: their bar reserves a 16px icon cell, so a worded
   action escaped the card's right edge. The row takes the bar's free width,
   clamps its label, and pins the chevron inside the bar's own padding. */
.sb-hiveScroll .sbx_cardBar > .sb-foldAction {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 4px;
  margin: 0;
  padding: 0;
  border: 0;
  background: none;
  color: var(--dsw-alias-state-business-primary);
  font: inherit;
  text-align: left;
  cursor: pointer;
}
.sb-hiveScroll .sb-foldLabel {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.sb-hiveScroll .sb-foldChevron {
  flex: none;
  margin-left: auto;
  color: var(--dsw-alias-label-tertiary);
}
.sb-hiveScroll .sbx_cardBar > * {
  min-width: 0;
}
.sb-hiveScroll .sbx_graphView {
  flex: 1;
  min-height: 0;
}
.sb-hiveScroll .sbx_canvas {
  min-height: 100%;
}
.sb-hiveCanvas {
  position: relative;
  border-radius: var(--sb-radius);
  background-color: var(--dsw-alias-bg-layer-1);
  background-image: radial-gradient(var(--dsw-alias-border-l2) 1px, transparent 1px);
  background-size: 16px 16px;
  background-position: 0 0;
}
.sb-hiveEdges {
  position: absolute;
  inset: 0;
  pointer-events: none;
}
.sb-hiveEdge {
  stroke: var(--sb-edge-accent);
  stroke-linecap: round;
  /* Round dots: a zero-length dash with a round cap, at a six-unit pitch. */
  stroke-dasharray: 0 6;
  stroke-dashoffset: 0;
  fill: none;
}
.sb-hiveEdge[data-tone='back'] { stroke: var(--sb-edge-back); }
.sb-hiveEdge[data-tone='peer'] { stroke: var(--sb-edge-peer); }
.sb-hiveEdge[data-tone='warn'] { stroke: var(--sb-edge-warn); }
.sb-hiveEdge[data-tone='grey'] { stroke: var(--sb-edge-grey); }
.sb-hiveEdge[data-animated='true'] {
  stroke-dasharray: 0 7;
  animation: sb-flow 1.4s linear infinite;
}
.sb-hiveEdgeHit { fill: none; stroke: transparent; stroke-width: 16; pointer-events: stroke; cursor: pointer; }
.sb-hiveEdgeGroup { transition: opacity 120ms ease; pointer-events: stroke; }
/* Hover and focus dim on the group, so the contract's own opacity stays. */
.sb-hiveEdgeGroup[data-dim='true'] { opacity: 0.22; }
.sb-hiveEdgeGroup[data-hovered='true'] { opacity: 1; }
.sb-hiveEdgeGroup[data-hovered='true'] .sb-hiveEdge { stroke-width: 2; }
.sb-hiveEdgeGroup:focus-visible { outline: none; }
.sb-hiveEdgeGroup[data-enter='true'] .sb-hiveEdge:not([data-animated='true']) {
  animation: sb-draw 380ms ease-out;
}
.sb-hiveSeq {
  fill: var(--dsw-alias-label-secondary);
  font-size: 10px;
  font-variant-numeric: tabular-nums;
  pointer-events: none;
}

/* One card. */
.sb-card {
  position: absolute;
  display: flex;
  flex-direction: column;
  gap: 8px;
  box-sizing: border-box;
  padding: 14px 16px 12px;
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: 14px;
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-primary);
  font-family: var(--dsw-font-family);
  cursor: pointer;
  transition: transform 140ms ease, box-shadow 140ms ease, border-color 140ms ease;
}
.sb-card[data-kind='coordinator'], .sb-card[data-kind='member'] { cursor: pointer; }
.sb-card[data-kind='coordinator'] { cursor: default; }
.sb-card[data-state='running'] {
  border: 2px solid var(--sb-accent);
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--sb-accent) 14%, transparent);
}
.sb-card[data-kind='group'], .sb-card[data-state='waiting'] { border-style: dashed; }
.sb-card[data-kind='coordinator'] { border-style: solid; }
.sb-card:hover { transform: translateY(-2px); box-shadow: 0 6px 18px color-mix(in srgb, var(--dsw-alias-label-primary) 10%, transparent); }
.sb-card[data-selected='true'] { box-shadow: 0 0 0 2px var(--sb-accent); }
.sb-card:focus-visible { outline: 2px solid var(--sb-accent); outline-offset: 2px; }
.sb-cardChip {
  align-self: flex-start;
  padding: 2px 8px;
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: 6px;
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-secondary);
  font-size: 13px;
  line-height: 18px;
  white-space: nowrap;
}
.sb-cardTitle {
  margin: 0;
  font-size: 20px;
  font-weight: 600;
  line-height: 1.35;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  overflow-wrap: anywhere;
}
.sb-cardBody {
  margin: 0;
  font-size: 15px;
  line-height: 1.4;
  color: var(--dsw-alias-label-tertiary);
  display: -webkit-box;
  -webkit-line-clamp: 3;
  -webkit-box-orient: vertical;
  overflow: hidden;
  overflow-wrap: anywhere;
}
.sb-cardRule {
  height: 1px;
  margin: 2px -16px 0;
  background: var(--dsw-alias-border-l1);
}
.sb-cardStatus {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  font-size: 15px;
  line-height: 20px;
  color: var(--sb-accent);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.sb-cardDot {
  flex: none;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  border: 2px solid currentColor;
}
.sb-cardStatus[data-tone='running'] .sb-cardDot {
  background: var(--dsw-alias-state-success-primary);
  border-color: var(--dsw-alias-state-success-primary);
  animation: sb-pulse 1.8s ease-in-out infinite;
}
.sb-cardStatus[data-tone='idle'] { color: var(--dsw-alias-label-tertiary); }
.sb-cardStatus[data-tone='waiting'] { color: var(--dsw-alias-label-tertiary); }
.sb-cardStatus[data-tone='stopped'] { color: var(--dsw-alias-label-tertiary); }
.sb-cardVerb { flex: none; font-weight: 500; }
.sb-cardDetail { min-width: 0; overflow: hidden; text-overflow: ellipsis; color: var(--dsw-alias-label-secondary); }
.sb-cardFooter {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 15px;
  line-height: 20px;
  color: var(--dsw-alias-label-secondary);
}
.sb-cardChevron { color: var(--dsw-alias-label-tertiary); }
/* Motion: cards enter only when their participant is new. */
.sb-card[data-enter='true'] { animation: sb-card-in 220ms ease-out both; }
@keyframes sb-card-in {
  from { opacity: 0; transform: scale(0.96); }
  to { opacity: 1; transform: scale(1); }
}
@media (prefers-reduced-motion: reduce) {
  .sb-card, .sb-card[data-enter='true'] { animation: none; transition: none; }
  .sb-cardStatus[data-tone='running'] .sb-cardDot, .sb-card[data-enter='true'] { animation: none; }
  .sb-hiveEdge, .sb-hiveEdge[data-animated='true'], .sb-hiveEdgeGroup[data-enter='true'] .sb-hiveEdge, .sb-liveDotPulse { animation: none; }
  .sb-card:hover { transform: none; }
}
.sb-ticker {
  margin: 0;
  font-size: 11px;
  color: var(--dsw-alias-label-tertiary);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.sb-ticker[data-kind='running'] { color: var(--dsw-alias-label-secondary); }
.sb-hiveCollapse { align-self: flex-start; }
.sb-liveDotPulse { animation: sb-dot 1.6s ease-in-out infinite; }
/* Motion: entrance, edge draw-in, newest flow, one-shot flash. */
.sb-hiveEdgeGroup[data-flash='true'] { animation: sb-flash 700ms ease-out 1; }
  to { opacity: 1; transform: scale(1); }
}
@keyframes sb-dot {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.35; }
}
@keyframes sb-flash {
  0% { opacity: 0.35; }
  35% { opacity: 1; }
  100% { opacity: 0.7; }
}

.sb-hiveSelection {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px 14px;
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: var(--sb-radius);
  background: var(--dsw-alias-bg-layer-1);
}
.sb-hiveSelectionHead { display: flex; align-items: center; gap: 8px; }
.sb-hiveSelectionWho { display: flex; flex-direction: column; min-width: 0; }
.sb-hiveSelection .sb-iconButton { margin-left: auto; }
.sb-openSession { align-self: flex-start; }
@keyframes sb-pulse {
  0%, 100% { stroke-opacity: 0.45; }
  50% { stroke-opacity: 1; }
}
@keyframes sb-flow { to { stroke-dashoffset: -11; } }
@keyframes sb-draw {
  from {
    stroke-dasharray: var(--sb-edge-len) var(--sb-edge-len);
    stroke-dashoffset: var(--sb-edge-len);
  }
  to {
    stroke-dasharray: var(--sb-edge-len) var(--sb-edge-len);
    stroke-dashoffset: 0;
  }
}
.sb-button {
  flex: none;
  height: 30px;
  padding: 0 12px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: var(--dsw-radius-xs);
  background: transparent;
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: 12px;
  cursor: pointer;
}
.sb-button:hover { background: var(--dsw-alias-interactive-bg-hover); }
.sb-liveButton { height: 24px; padding: 0 10px; font-size: 11px; }
.sb-banner {
  margin: 0;
  padding: 8px 12px;
  border: 1px solid var(--dsw-alias-state-warn-primary);
  border-radius: var(--sb-radius);
  font-size: 12px;
  color: var(--dsw-alias-state-warn-label);
  word-break: break-word;
}
.sb-emptyState { display: flex; flex-direction: column; gap: 8px; padding-top: 8px; }
.sb-foot { margin-top: auto; font-size: 11px; color: var(--dsw-alias-label-caption); }
.sb-loading { display: flex; flex-direction: column; gap: 8px; }
.sb-skeleton {
  height: 12px;
  border-radius: var(--dsw-radius-xs);
  background: var(--dsw-alias-bg-skeleton);
}
.sb-skeleton[data-width='wide'] { width: 60%; }
.sb-skeleton[data-width='narrow'] { width: 35%; }

/* ── The vendored card's entrance ───────────────────────────────────────────
   Their sheet animates every card on mount with dsh-card-in 300ms backwards.
   This panel re-renders on every poll, so a settled card may never hold that
   animation: it would sit on the keyframe's first frame, opacity 0. Only a
   participant this payload did not draw before plays the entrance. */
.sb-hiveScroll .sbx_node[data-settled='true'] {
  animation: none;
  animation-delay: 0s;
  opacity: 1;
}
.sb-hiveScroll .sbx_node[data-enter='true'] {
  animation: dsh-card-in 300ms cubic-bezier(0.2, 0.9, 0.25, 1.06) backwards;
  animation-delay: 0s;
}
@media (prefers-reduced-motion: reduce) {
  .sb-hiveScroll .sbx_node,
  .sb-hiveScroll .sbx_node[data-enter='true'] {
    animation: none;
    opacity: 1;
  }
}
`

/** The vendored graph's own sheet, injected beside the panel's. */
const GRAPH_STYLE_ID = 'dsh-swarm-board-graph-style'

/** Every stylesheet this plugin owns, in injection order. */
const SHEETS: ReadonlyArray<{ readonly id: string, readonly css: string }> = [
  { id: STYLE_ID, css: CSS },
  { id: GRAPH_STYLE_ID, css: GRAPH_CSS },
]

/**
 * Inject both stylesheets once per page.
 *
 * The vendored graph brings its own CSS modules, generated into a string; a
 * panel that injects only its own sheet renders the graph unstyled. Each sheet
 * keeps its own id, so a reload replaces rather than duplicates them.
 * @returns nothing; a safe no-op outside a browser.
 */
export function ensureStyles(): void {
  if (typeof document === 'undefined') return
  for (const sheet of SHEETS) {
    if (document.getElementById(sheet.id) !== null) continue
    const style = document.createElement('style')
    style.id = sheet.id
    style.textContent = sheet.css
    document.head.append(style)
  }
}

/**
 * Remove every stylesheet this plugin injected.
 * @returns nothing; a safe no-op outside a browser.
 */
export function dropStyles(): void {
  if (typeof document === 'undefined') return
  for (const sheet of SHEETS) document.getElementById(sheet.id)?.remove()
}

/**
 * The ids of the style nodes this plugin owns.
 * @returns the ids, panel sheet first.
 */
export function styleIds(): string[] {
  return SHEETS.map(sheet => sheet.id)
}
