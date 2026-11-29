window.__ModuleLoader__.load({
	id: "dsh-swarm-board",
	factory: (require) => {
		var module = { exports: {} }
		var exports = module.exports
		"use strict";
		var __defProp = Object.defineProperty;
		var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
		var __getOwnPropNames = Object.getOwnPropertyNames;
		var __hasOwnProp = Object.prototype.hasOwnProperty;
		var __export = (target, all) => {
		  for (var name2 in all)
		    __defProp(target, name2, { get: all[name2], enumerable: true });
		};
		var __copyProps = (to, from, except, desc) => {
		  if (from && typeof from === "object" || typeof from === "function") {
		    for (let key of __getOwnPropNames(from))
		      if (!__hasOwnProp.call(to, key) && key !== except)
		        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
		  }
		  return to;
		};
		var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

		// src/client/index.ts
		var index_exports = {};
		__export(index_exports, {
		  PANEL_ID: () => PANEL_ID,
		  PANEL_ORDER: () => PANEL_ORDER,
		  apply: () => apply,
		  inject: () => inject,
		  name: () => name
		});
		module.exports = __toCommonJS(index_exports);

		// src/client/icon.ts
		var import_react = require("react");
		function SwarmIcon(props) {
		  const size = typeof props.size === "number" && props.size > 0 ? props.size : 20;
		  return (0, import_react.createElement)(
		    "svg",
		    {
		      xmlns: "http://www.w3.org/2000/svg",
		      width: size,
		      height: size,
		      viewBox: "0 0 20 20",
		      fill: "none",
		      stroke: "currentColor",
		      "stroke-width": 1.3,
		      "stroke-linecap": "round",
		      "aria-hidden": "true",
		      focusable: "false"
		    },
		    (0, import_react.createElement)("path", { d: "M6.1 5.9 8.9 14.1M13.9 5.9 11.1 14.1M6.4 5.2h7.2" }),
		    (0, import_react.createElement)("circle", { cx: 5, cy: 5, r: 2.4 }),
		    (0, import_react.createElement)("circle", { cx: 15, cy: 5, r: 2.4 }),
		    (0, import_react.createElement)("circle", { cx: 10, cy: 15.2, r: 2.4 })
		  );
		}

		// src/client/locales.ts
		var NS = "swarm-board";
		var en = {
		  panel: "Swarm",
		  loading: "Reading the swarm",
		  recoveredTitle: "Recovered swarm",
		  recoveredTask: "The original task text is gone after the reload.",
		  recoveredBase: "Rebuilt from the subagent catalog after a reload.",
		  recoveredGoalsOne: "One member goal was recovered from its session.",
		  recoveredGoals: "{count} member goals were recovered from their sessions.",
		  recoveredBoard: "The board was rebuilt from the session log.",
		  recoveredGoalsMissingOne: "One member goal could not be recovered.",
		  recoveredGoalsMissing: "{count} member goals could not be recovered.",
		  recoveredBoardMissing: "No board posts could be recovered from the session log.",
		  members: "{count} members",
		  membersOne: "1 member",
		  membersNone: "No members yet",
		  posts: "{count} posts",
		  postsOne: "1 post",
		  dropped: "{count} dropped",
		  undelivered: "{count} not delivered",
		  runningNow: "Running now: {names}",
		  nothingRunning: "No member is running",
		  statusActive: "Active",
		  statusClosed: "Stopped",
		  statusRecovered: "Recovered",
		  roleCoordinator: "Coordinator",
		  roleWorker: "Worker",
		  roleVerifier: "Verifier",
		  roleMonitor: "Monitor",
		  stateRunning: "Running",
		  stateWaiting: "Waiting",
		  stateKilled: "Removed",
		  stateUnknown: "Activity unknown",
		  activityRunning: "Running",
		  activityInactive: "Idle",
		  activityUnknown: "Activity unknown",
		  goalLabel: "Goal",
		  briefUnavailable: "This member was recovered after a reload, so its brief is gone.",
		  currentTool: "Running {tool}",
		  currentSaid: "Said: {text}",
		  currentIdle: "Idle since {time}",
		  thisConversation: "this conversation",
		  session: "session {id}",
		  board: "Board",
		  boardHeld: "showing #{first}-#{last} of {written}",
		  boardEmpty: "No posts yet. The coordinator starts the board once it splits the work.",
		  boardRebuilt: "Rebuilt from the session log, so delivery may be incomplete.",
		  boardToolsRecord: "The swarm tools still read the live record, not this rebuilt board.",
		  trimmed: "Cut to fit the response: {posts} posts dropped, {text} characters per post.",
		  notice: "swarm",
		  failure: "not delivered: {names} \u2014 {reason}",
		  postTruncated: "Open the conversation to read the rest.",
		  updated: "Updated {time}",
		  emptyTitle: "No swarm in this conversation",
		  emptyBody: "Start one with {command}.",
		  unreadable: "{count} branches could not be read",
		  errorTitle: "Cannot read the swarm",
		  retry: "Retry",
		  authTitle: "Not signed in",
		  authBody: "Reopen the URL that dsh web printed to sign in again.",
		  timeNow: "now",
		  timeMinutes: "{count}m",
		  timeHours: "{count}h",
		  timeDays: "{count}d"
		};
		var ko = {
		  panel: "\uC2A4\uC6DC",
		  loading: "\uC2A4\uC6DC\uC744 \uC77D\uB294 \uC911",
		  recoveredTitle: "\uBCF5\uAD6C\uB41C \uC2A4\uC6DC",
		  recoveredTask: "\uB2E4\uC2DC \uBD88\uB7EC\uC628 \uB4A4\uB77C \uC6D0\uB798 \uC791\uC5C5 \uB0B4\uC6A9\uC774 \uB0A8\uC544 \uC788\uC9C0 \uC54A\uC2B5\uB2C8\uB2E4.",
		  recoveredBase: "\uB2E4\uC2DC \uBD88\uB7EC\uC628 \uB4A4 \uC11C\uBE0C\uC5D0\uC774\uC804\uD2B8 \uCE74\uD0C8\uB85C\uADF8\uB85C \uBCF5\uAD6C\uD588\uC2B5\uB2C8\uB2E4.",
		  recoveredGoalsOne: "\uBA64\uBC84 \uBAA9\uD45C 1\uAC1C\uB97C \uC138\uC158\uC5D0\uC11C \uBCF5\uAD6C\uD588\uC2B5\uB2C8\uB2E4.",
		  recoveredGoals: "\uBA64\uBC84 \uBAA9\uD45C {count}\uAC1C\uB97C \uC138\uC158\uC5D0\uC11C \uBCF5\uAD6C\uD588\uC2B5\uB2C8\uB2E4.",
		  recoveredBoard: "\uBCF4\uB4DC\uB294 \uC138\uC158 \uB85C\uADF8\uB85C \uB2E4\uC2DC \uB9CC\uB4E4\uC5C8\uC2B5\uB2C8\uB2E4.",
		  recoveredGoalsMissingOne: "\uBA64\uBC84 \uBAA9\uD45C 1\uAC1C\uB97C \uBCF5\uAD6C\uD558\uC9C0 \uBABB\uD588\uC2B5\uB2C8\uB2E4.",
		  recoveredGoalsMissing: "\uBA64\uBC84 \uBAA9\uD45C {count}\uAC1C\uB97C \uBCF5\uAD6C\uD558\uC9C0 \uBABB\uD588\uC2B5\uB2C8\uB2E4.",
		  recoveredBoardMissing: "\uC138\uC158 \uB85C\uADF8\uC5D0\uC11C \uBCF4\uB4DC \uAC8C\uC2DC\uBB3C\uC744 \uCC3E\uC9C0 \uBABB\uD588\uC2B5\uB2C8\uB2E4.",
		  members: "\uBA64\uBC84 {count}\uBA85",
		  membersOne: "\uBA64\uBC84 1\uBA85",
		  membersNone: "\uC544\uC9C1 \uBA64\uBC84\uAC00 \uC5C6\uC2B5\uB2C8\uB2E4",
		  posts: "\uAC8C\uC2DC\uBB3C {count}\uAC1C",
		  postsOne: "\uAC8C\uC2DC\uBB3C 1\uAC1C",
		  dropped: "{count}\uAC1C \uBC84\uB9BC",
		  undelivered: "{count}\uAC1C \uC804\uB2EC \uC2E4\uD328",
		  runningNow: "\uC2E4\uD589 \uC911: {names}",
		  nothingRunning: "\uC2E4\uD589 \uC911\uC778 \uBA64\uBC84\uAC00 \uC5C6\uC2B5\uB2C8\uB2E4",
		  statusActive: "\uC2E4\uD589 \uC911",
		  statusClosed: "\uC911\uC9C0\uB428",
		  statusRecovered: "\uBCF5\uAD6C\uB428",
		  roleCoordinator: "\uCF54\uB514\uB124\uC774\uD130",
		  roleWorker: "\uC6CC\uCEE4",
		  roleVerifier: "\uAC80\uC99D\uC790",
		  roleMonitor: "\uBAA8\uB2C8\uD130",
		  stateRunning: "\uC2E4\uD589 \uC911",
		  stateWaiting: "\uB300\uAE30 \uC911",
		  stateKilled: "\uC81C\uC678\uB428",
		  stateUnknown: "\uD65C\uB3D9 \uC54C \uC218 \uC5C6\uC74C",
		  activityRunning: "\uC2E4\uD589 \uC911",
		  activityInactive: "\uB300\uAE30",
		  activityUnknown: "\uD65C\uB3D9 \uC54C \uC218 \uC5C6\uC74C",
		  goalLabel: "\uBAA9\uD45C",
		  briefUnavailable: "\uB2E4\uC2DC \uBD88\uB7EC\uC628 \uB4A4 \uBCF5\uAD6C\uB41C \uBA64\uBC84\uB77C \uBE0C\uB9AC\uD504\uAC00 \uB0A8\uC544 \uC788\uC9C0 \uC54A\uC2B5\uB2C8\uB2E4.",
		  currentTool: "{tool} \uC2E4\uD589 \uC911",
		  currentSaid: "\uBC1C\uC5B8: {text}",
		  currentIdle: "{time} \uC804\uBD80\uD130 \uB300\uAE30 \uC911",
		  thisConversation: "\uC774 \uB300\uD654",
		  session: "\uC138\uC158 {id}",
		  board: "\uBCF4\uB4DC",
		  boardHeld: "#{first}\u2013#{last} / {written}\uAC1C \uD45C\uC2DC",
		  boardEmpty: "\uC544\uC9C1 \uAC8C\uC2DC\uBB3C\uC774 \uC5C6\uC2B5\uB2C8\uB2E4. \uCF54\uB514\uB124\uC774\uD130\uAC00 \uC791\uC5C5\uC744 \uB098\uB204\uBA74 \uBCF4\uB4DC\uAC00 \uC2DC\uC791\uB429\uB2C8\uB2E4.",
		  boardRebuilt: "\uC138\uC158 \uB85C\uADF8\uB85C \uB2E4\uC2DC \uB9CC\uB4E4\uC5C8\uAE30 \uB54C\uBB38\uC5D0 \uC804\uB2EC \uC5EC\uBD80\uAC00 \uC77C\uBD80 \uBE60\uC838 \uC788\uC744 \uC218 \uC788\uC2B5\uB2C8\uB2E4.",
		  boardToolsRecord: "\uC2A4\uC6DC \uB3C4\uAD6C\uB294 \uC774 \uBCF5\uAD6C\uB41C \uBCF4\uB4DC\uAC00 \uC544\uB2C8\uB77C \uC2E4\uC2DC\uAC04 \uAE30\uB85D\uC744 \uC77D\uC2B5\uB2C8\uB2E4.",
		  trimmed: "\uC751\uB2F5 \uD06C\uAE30\uC5D0 \uB9DE\uAC8C \uC904\uC600\uC2B5\uB2C8\uB2E4: \uAC8C\uC2DC\uBB3C {posts}\uAC1C \uBC84\uB9BC, \uAC8C\uC2DC\uBB3C\uB2F9 {text}\uC790.",
		  notice: "\uC2A4\uC6DC",
		  failure: "\uC804\uB2EC \uC2E4\uD328: {names} \u2014 {reason}",
		  postTruncated: "\uB098\uBA38\uC9C0\uB294 \uB300\uD654\uC5D0\uC11C \uD655\uC778\uD558\uC138\uC694.",
		  updated: "\uC5C5\uB370\uC774\uD2B8 {time}",
		  emptyTitle: "\uC774 \uB300\uD654\uC5D0\uB294 \uC2A4\uC6DC\uC774 \uC5C6\uC2B5\uB2C8\uB2E4",
		  emptyBody: "{command} \uB85C \uC2DC\uC791\uD558\uC138\uC694.",
		  unreadable: "\uC77D\uC9C0 \uBABB\uD55C \uBD84\uAE30 {count}\uAC1C",
		  errorTitle: "\uC2A4\uC6DC\uC744 \uC77D\uC744 \uC218 \uC5C6\uC2B5\uB2C8\uB2E4",
		  retry: "\uB2E4\uC2DC \uC2DC\uB3C4",
		  authTitle: "\uB85C\uADF8\uC778\uB418\uC5B4 \uC788\uC9C0 \uC54A\uC2B5\uB2C8\uB2E4",
		  authBody: "dsh web \uC774 \uCD9C\uB825\uD55C URL\uC744 \uB2E4\uC2DC \uC5F4\uC5B4 \uB85C\uADF8\uC778\uD558\uC138\uC694.",
		  timeNow: "\uBC29\uAE08",
		  timeMinutes: "{count}\uBD84",
		  timeHours: "{count}\uC2DC\uAC04",
		  timeDays: "{count}\uC77C"
		};
		function installDictionaries(locale, schedule) {
		  schedule(() => {
		    const offEnglish = locale.register(NS, "en", { ...en });
		    const offKorean = locale.register(NS, "ko", { ...ko });
		    return () => {
		      offEnglish();
		      offKorean();
		    };
		  });
		  return locale.bind(NS);
		}
		function englishOnly() {
		  return (key, params) => fill(en[key], params);
		}
		function fill(template, params) {
		  if (template === void 0) return "";
		  if (params === void 0) return template;
		  return template.replace(/\{(\w+)\}/g, (match, name2) => name2 in params ? String(params[name2]) : match);
		}
		function translatorFor(locale, ctx) {
		  if (locale === void 0) return englishOnly();
		  return installDictionaries(locale, (run) => {
		    ctx.effect(run, "swarm-board: dictionaries");
		  });
		}

		// src/client/panel.ts
		var import_react2 = require("react");

		// src/client/api.ts
		var SNAPSHOT_PATH = "/__dsh-swarm-board/snapshot";
		var POSTS = "50";
		var TEXT_CHARS = "800";
		var BRIEF_CHARS = "320";
		async function fetchSnapshot(input) {
		  const url = new URL(SNAPSHOT_PATH, location.href);
		  url.searchParams.set("sessionId", input.sessionId);
		  url.searchParams.set("posts", POSTS);
		  url.searchParams.set("text", TEXT_CHARS);
		  url.searchParams.set("brief", BRIEF_CHARS);
		  let response;
		  try {
		    response = await fetch(url, {
		      signal: input.signal,
		      credentials: "same-origin",
		      headers: { accept: "application/json" }
		    });
		  } catch (error) {
		    if (error.name === "AbortError") return { kind: "aborted" };
		    return { kind: "error", message: "network" };
		  }
		  if (response.status === 401 || response.status === 403 || response.status === 503) return { kind: "auth" };
		  const envelope = await response.json().catch(() => null);
		  if (!response.ok || envelope?.ok !== true || envelope.value === void 0) {
		    const detail = typeof envelope?.error === "string" ? envelope.error : `HTTP ${String(response.status)}`;
		    return { kind: "error", message: detail };
		  }
		  return { kind: "ok", value: envelope.value };
		}

		// src/client/format.ts
		function titleOf(swarm, t) {
		  return swarm.recoveredTitle ? t("recoveredTitle") : swarm.title;
		}
		function taskOf(swarm, t) {
		  return swarm.recoveredTask ? t("recoveredTask") : swarm.task;
		}
		function briefOf(member, t) {
		  return member.briefRecovered ? t("briefUnavailable") : member.brief;
		}
		function recoveredNotes(swarm, t) {
		  if (!swarm.recovered) return [];
		  const recoveredGoals = swarm.members.filter((member) => member.briefFromSession).length;
		  const missingGoals = swarm.members.filter((member) => member.briefRecovered).length;
		  const notes = [t("recoveredBase")];
		  if (recoveredGoals > 0) {
		    notes.push(recoveredGoals === 1 ? t("recoveredGoalsOne") : t("recoveredGoals", { count: recoveredGoals }));
		  }
		  if (swarm.boardFromSession) notes.push(t("recoveredBoard"));
		  if (missingGoals > 0) {
		    notes.push(missingGoals === 1 ? t("recoveredGoalsMissingOne") : t("recoveredGoalsMissing", { count: missingGoals }));
		  }
		  if (!swarm.boardFromSession && swarm.posts.length === 0) notes.push(t("recoveredBoardMissing"));
		  return notes;
		}
		function currentLine(current, now, t) {
		  if (current === null) return void 0;
		  switch (current.kind) {
		    case "tool":
		      return current.label === "" ? void 0 : t("currentTool", { tool: current.label });
		    case "message":
		      return current.snippet === "" ? void 0 : t("currentSaid", { text: current.snippet });
		    case "idle":
		      return t("currentIdle", { time: relativeTime(current.at, now, t) });
		  }
		}
		function statusChip(swarm) {
		  if (swarm.status === "closed") return "closed";
		  return swarm.recovered ? "recovered" : "active";
		}
		function chipLabelKey(chip) {
		  switch (chip) {
		    case "active":
		      return "statusActive";
		    case "closed":
		      return "statusClosed";
		    case "recovered":
		      return "statusRecovered";
		  }
		}
		function countsLine(swarm, t) {
		  const total = swarm.counts.members.total;
		  const posts = swarm.counts.posts;
		  const parts = [
		    total === 0 ? t("membersNone") : total === 1 ? t("membersOne") : t("members", { count: total }),
		    posts === 1 ? t("postsOne") : t("posts", { count: posts })
		  ];
		  if (swarm.counts.dropped > 0) parts.push(t("dropped", { count: swarm.counts.dropped }));
		  if (swarm.counts.failedDeliveries > 0) parts.push(t("undelivered", { count: swarm.counts.failedDeliveries }));
		  return parts.join(" \xB7 ");
		}
		function runningLine(swarm, t) {
		  if (swarm.running.length === 0) return t("nothingRunning");
		  return t("runningNow", { names: swarm.running.map((name2) => `@${name2}`).join(", ") });
		}
		function memberRoleKey(role) {
		  switch (role) {
		    case "worker":
		      return "roleWorker";
		    case "verifier":
		      return "roleVerifier";
		    case "monitor":
		      return "roleMonitor";
		  }
		}
		function memberStateKey(state) {
		  switch (state) {
		    case "running":
		      return "stateRunning";
		    case "waiting":
		      return "stateWaiting";
		    case "killed":
		      return "stateKilled";
		  }
		}
		function activityLabelKey(activity) {
		  switch (activity) {
		    case "running":
		      return "activityRunning";
		    case "inactive":
		      return "activityInactive";
		    case "unknown":
		      return "activityUnknown";
		  }
		}
		function deliveryFailure(post, t) {
		  const failed = post.delivery.filter((entry) => entry.outcome === "failed");
		  if (failed.length === 0) return void 0;
		  const names = failed.map((entry) => `@${entry.name}`).join(", ");
		  const reasons = [];
		  for (const entry of failed) {
		    const reason = entry.code === void 0 ? entry.reason ?? "" : entry.reason === void 0 ? entry.code : `${entry.code}: ${entry.reason}`;
		    if (reason !== "" && !reasons.includes(reason)) reasons.push(reason);
		  }
		  return t("failure", { names, reason: reasons.join("; ") });
		}
		function postHead(post) {
		  return {
		    seq: `#${post.seq}`,
		    speaker: post.from,
		    audience: post.to.length === 0 ? void 0 : post.to.map((name2) => `@${name2}`).join(", "),
		    notice: post.notice
		  };
		}
		function relativeTime(time, now, t) {
		  const delta = Math.max(0, now - time);
		  if (delta < 45e3) return t("timeNow");
		  const minutes = Math.round(delta / 6e4);
		  if (minutes < 60) return t("timeMinutes", { count: minutes });
		  const hours = Math.round(minutes / 60);
		  if (hours < 24) return t("timeHours", { count: hours });
		  return t("timeDays", { count: Math.round(hours / 24) });
		}
		var CLOCK = new Intl.DateTimeFormat(void 0, {
		  hour: "2-digit",
		  minute: "2-digit",
		  second: "2-digit"
		});
		function clockTime(time) {
		  return CLOCK.format(time);
		}
		function shortSession(id) {
		  return id.length > 8 ? `${id.slice(0, 8)}\u2026` : id;
		}

		// src/client/panel-state.ts
		function mergeOutcome(previous, outcome) {
		  switch (outcome.kind) {
		    case "ok":
		      return { kind: "ok", value: outcome.value };
		    case "aborted":
		      return previous;
		    case "auth":
		      return { kind: "auth" };
		    case "error":
		      return {
		        kind: "error",
		        message: outcome.message,
		        ...previous.kind === "ok" ? { last: previous.value } : {}
		      };
		  }
		}

		// src/client/poll.ts
		var GLOBAL_TIMER = {
		  setTimeout: (run, delayMs) => globalThis.setTimeout(run, delayMs),
		  clearTimeout: (handle) => {
		    globalThis.clearTimeout(handle);
		  }
		};
		function startPolling(options) {
		  const timer = options.timers ?? GLOBAL_TIMER;
		  const visible = options.visible ?? (() => true);
		  let stopped = false;
		  let handle;
		  let controller;
		  let generation = 0;
		  const schedule = (delayMs) => {
		    if (stopped) return;
		    handle = timer.setTimeout(() => {
		      void tick();
		    }, delayMs);
		  };
		  const tick = async () => {
		    if (stopped) return;
		    if (!visible()) {
		      schedule(options.interval);
		      return;
		    }
		    const mine = ++generation;
		    controller?.abort();
		    const current = new AbortController();
		    controller = current;
		    let outcome;
		    try {
		      outcome = await options.read(current.signal);
		    } catch (error) {
		      outcome = { kind: "error", message: error instanceof Error ? error.message : String(error) };
		    }
		    if (stopped || mine !== generation) return;
		    options.apply(outcome);
		    schedule(options.interval);
		  };
		  void tick();
		  const offVisible = options.onVisible?.(() => {
		    if (stopped) return;
		    timer.clearTimeout(handle);
		    schedule(0);
		  });
		  return () => {
		    if (stopped) return;
		    stopped = true;
		    timer.clearTimeout(handle);
		    controller?.abort();
		    offVisible?.();
		  };
		}

		// src/client/session.ts
		var CURRENT_SESSION_KEY = "dsh.sessions.current";
		function mainViewSessionId(state) {
		  for (const row of Object.values(state.byId)) {
		    if ((row.retainedBy.mainView ?? 0) > 0) return row.id;
		  }
		  return void 0;
		}
		function readStoredSessionId(storage) {
		  if (storage === void 0) return void 0;
		  let raw;
		  try {
		    raw = storage.getItem(CURRENT_SESSION_KEY);
		  } catch {
		    return void 0;
		  }
		  if (raw === null || raw === "") return void 0;
		  let parsed;
		  try {
		    parsed = JSON.parse(raw);
		  } catch {
		    return void 0;
		  }
		  if (typeof parsed !== "object" || parsed === null) return void 0;
		  const record = parsed;
		  if (typeof record.sessionId === "string" && record.sessionId !== "") return record.sessionId;
		  const child = record.subagentAddress?.childSessionId;
		  return typeof child === "string" && child !== "" ? child : void 0;
		}
		function domStorage() {
		  try {
		    return typeof localStorage === "undefined" ? void 0 : localStorage;
		  } catch {
		    return void 0;
		  }
		}

		// src/client/panel.ts
		var POLL_INTERVAL_MS = 2e3;
		function SwarmPanel(props) {
		  const t = props.translate;
		  const mainView = props.useSessions(mainViewSessionId);
		  const stored = (0, import_react2.useMemo)(
		    () => mainView === void 0 ? readStoredSessionId(domStorage()) : void 0,
		    [mainView]
		  );
		  const scoped = mainView ?? stored;
		  const [state, setState] = (0, import_react2.useState)({ kind: "loading" });
		  const [attempt, setAttempt] = (0, import_react2.useState)(0);
		  (0, import_react2.useEffect)(() => {
		    if (scoped === void 0) {
		      setState({ kind: "loading" });
		      return;
		    }
		    setState({ kind: "loading" });
		    return startPolling({
		      interval: POLL_INTERVAL_MS,
		      read: (signal) => fetchSnapshot({ sessionId: scoped, signal }),
		      apply: (outcome) => {
		        setState((previous) => mergeOutcome(previous, outcome));
		      },
		      visible: () => typeof document === "undefined" || document.visibilityState === "visible",
		      onVisible: subscribeVisibility
		    });
		  }, [scoped, attempt]);
		  const retry = () => {
		    setAttempt((count) => count + 1);
		  };
		  const body = state.kind === "ok" ? state.value : state.kind === "error" ? state.last : void 0;
		  const nodes = [];
		  if (state.kind === "error" && body !== void 0) {
		    nodes.push((0, import_react2.createElement)("p", { className: "sb-banner", key: "banner" }, `${t("errorTitle")}: ${state.message}`));
		  }
		  if (body === void 0) {
		    if (state.kind === "auth") nodes.push(authState(t));
		    else if (state.kind === "error") nodes.push(errorState(state.message, t, retry));
		    else nodes.push(loadingState(t));
		  } else if (body.swarm === null) {
		    nodes.push(emptyState(t));
		  } else {
		    nodes.push(...swarmState(body, body.swarm, t));
		  }
		  return (0, import_react2.createElement)("section", {
		    className: "sb-panel",
		    "data-panel": "swarm-board",
		    "aria-label": t("panel")
		  }, ...nodes);
		}
		function subscribeVisibility(wake) {
		  if (typeof document === "undefined") return () => {
		  };
		  const listener = () => {
		    if (document.visibilityState === "visible") wake();
		  };
		  document.addEventListener("visibilitychange", listener);
		  return () => {
		    document.removeEventListener("visibilitychange", listener);
		  };
		}
		function loadingState(t) {
		  return (0, import_react2.createElement)(
		    "div",
		    { className: "sb-loading", key: "loading" },
		    (0, import_react2.createElement)("p", { className: "sb-counts" }, t("loading")),
		    (0, import_react2.createElement)("div", { className: "sb-skeleton", "data-width": "wide" }),
		    (0, import_react2.createElement)("div", { className: "sb-skeleton", "data-width": "narrow" }),
		    (0, import_react2.createElement)("div", { className: "sb-skeleton" })
		  );
		}
		function authState(t) {
		  return (0, import_react2.createElement)(
		    "div",
		    { className: "sb-emptyState", key: "auth" },
		    (0, import_react2.createElement)("h1", { className: "sb-title" }, t("authTitle")),
		    (0, import_react2.createElement)("p", { className: "sb-task" }, t("authBody"))
		  );
		}
		function errorState(message, t, retry) {
		  return (0, import_react2.createElement)(
		    "div",
		    { className: "sb-emptyState", key: "error" },
		    (0, import_react2.createElement)("h1", { className: "sb-title" }, t("errorTitle")),
		    (0, import_react2.createElement)("p", { className: "sb-task" }, message),
		    (0, import_react2.createElement)("button", { className: "sb-button", type: "button", onClick: retry }, t("retry"))
		  );
		}
		function emptyState(t) {
		  return (0, import_react2.createElement)(
		    "div",
		    { className: "sb-emptyState", key: "empty" },
		    (0, import_react2.createElement)("h1", { className: "sb-title" }, t("emptyTitle")),
		    (0, import_react2.createElement)("p", { className: "sb-task" }, t("emptyBody", { command: "/swarm <task>" }))
		  );
		}
		function swarmState(body, swarm, t) {
		  const chip = statusChip(swarm);
		  const title = titleOf(swarm, t);
		  const task = taskOf(swarm, t);
		  const now = body.generatedAt;
		  const nodes = [
		    (0, import_react2.createElement)(
		      "header",
		      { className: "sb-head", key: "head" },
		      (0, import_react2.createElement)(
		        "div",
		        { className: "sb-titleRow" },
		        (0, import_react2.createElement)("h1", { className: "sb-title", title }, title),
		        (0, import_react2.createElement)("span", { className: "sb-chip", "data-status": chip }, t(chipLabelKey(chip)))
		      ),
		      // The recovered state is the chip plus these data-driven lines: each one
		      // states what the payload actually holds, so the note cannot claim a loss
		      // the panel contradicts.
		      swarm.recovered ? (0, import_react2.createElement)(
		        "div",
		        { className: "sb-recovered" },
		        ...recoveredNotes(swarm, t).map((line, index) => (0, import_react2.createElement)("p", {
		          className: "sb-recoveredLine",
		          key: `recovered-${String(index)}`
		        }, line))
		      ) : null,
		      (0, import_react2.createElement)("p", { className: "sb-task", title: task }, task),
		      (0, import_react2.createElement)("p", { className: "sb-counts" }, countsLine(swarm, t))
		    ),
		    (0, import_react2.createElement)("p", {
		      className: "sb-running",
		      key: "running",
		      "data-idle": swarm.running.length === 0 ? "true" : void 0
		    }, runningLine(swarm, t)),
		    body.trim === null ? null : trimNote(body.trim, t),
		    (0, import_react2.createElement)(
		      "ul",
		      { className: "sb-members", key: "members" },
		      coordinatorRow(swarm, t),
		      ...swarm.members.map((member) => memberRow(member, now, t))
		    ),
		    boardState(body, swarm, t)
		  ];
		  if (swarm.unreadable.length > 0) {
		    nodes.push((0, import_react2.createElement)("p", { className: "sb-note", key: "unreadable" }, t("unreadable", { count: swarm.unreadable.length })));
		    for (const branch of swarm.unreadable) {
		      nodes.push((0, import_react2.createElement)(
		        "p",
		        { className: "sb-note", key: `unreadable-${branch.sessionId}` },
		        `${branch.path === void 0 ? shortSession(branch.sessionId) : `@${branch.path}`} \u2014 ${branch.reason}`
		      ));
		    }
		  }
		  nodes.push(footState(body, t));
		  return nodes;
		}
		function trimNote(trim, t) {
		  return (0, import_react2.createElement)("p", { className: "sb-note", key: "trimmed" }, t("trimmed", {
		    posts: trim.droppedPosts,
		    text: trim.textChars
		  }));
		}
		function coordinatorRow(swarm, t) {
		  return (0, import_react2.createElement)(
		    "li",
		    { className: "sb-member", key: "coordinator", "data-state": swarm.coordinator.activity },
		    (0, import_react2.createElement)(
		      "div",
		      { className: "sb-memberHead" },
		      (0, import_react2.createElement)("span", { className: "sb-name" }, `@${swarm.coordinator.name}`),
		      (0, import_react2.createElement)("span", { className: "sb-role" }, t("roleCoordinator")),
		      (0, import_react2.createElement)(
		        "span",
		        { className: "sb-state", "data-state": swarm.coordinator.activity },
		        t(activityLabelKey(swarm.coordinator.activity))
		      )
		    ),
		    (0, import_react2.createElement)("p", { className: "sb-session", title: swarm.coordinator.sessionId }, t("thisConversation"))
		  );
		}
		function memberRow(member, now, t) {
		  const brief = briefOf(member, t);
		  const current = currentLine(member.current, now, t);
		  return (0, import_react2.createElement)(
		    "li",
		    { className: "sb-member", key: member.name, "data-state": member.state },
		    (0, import_react2.createElement)(
		      "div",
		      { className: "sb-memberHead" },
		      (0, import_react2.createElement)("span", { className: "sb-name" }, `@${member.name}`),
		      (0, import_react2.createElement)("span", { className: "sb-role" }, t(memberRoleKey(member.role))),
		      (0, import_react2.createElement)("span", {
		        className: "sb-state",
		        "data-state": member.state,
		        "data-unknown": member.activity === "unknown" ? "true" : void 0,
		        title: member.activity === "unknown" ? t("stateUnknown") : void 0
		      }, t(memberStateKey(member.state)))
		    ),
		    // What the member is doing now is the row's primary line; its brief is
		    // standing context underneath.
		    current === void 0 ? null : (0, import_react2.createElement)("p", {
		      className: "sb-current",
		      "data-kind": member.current?.kind,
		      title: member.current?.kind === "message" ? member.current.snippet : void 0
		    }, current),
		    (0, import_react2.createElement)(
		      "p",
		      {
		        className: "sb-brief",
		        title: member.briefTruncated && !member.briefRecovered ? brief : void 0
		      },
		      (0, import_react2.createElement)("span", { className: "sb-goal" }, t("goalLabel")),
		      " ",
		      brief
		    ),
		    (0, import_react2.createElement)("p", { className: "sb-session", title: member.sessionId }, t("session", { id: shortSession(member.sessionId) }))
		  );
		}
		function boardState(body, swarm, t) {
		  const posts = [...swarm.posts].reverse();
		  const nodes = [(0, import_react2.createElement)("h2", { className: "sb-subhead", key: "subhead" }, t("board"))];
		  if (swarm.boardFromSession) {
		    nodes.push((0, import_react2.createElement)("p", { className: "sb-note", key: "rebuilt" }, t("boardRebuilt")));
		    nodes.push((0, import_react2.createElement)("p", { className: "sb-note", key: "rebuiltRecord" }, t("boardToolsRecord")));
		  }
		  if (swarm.board.dropped > 0) {
		    nodes.push((0, import_react2.createElement)("p", { className: "sb-note", key: "held" }, t("boardHeld", {
		      first: swarm.board.heldFirst,
		      last: swarm.board.heldLast,
		      written: swarm.board.written
		    })));
		  }
		  if (posts.length === 0) {
		    nodes.push((0, import_react2.createElement)("p", { className: "sb-empty", key: "empty" }, t("boardEmpty")));
		  } else {
		    nodes.push((0, import_react2.createElement)(
		      "ol",
		      { className: "sb-feed", key: "feed" },
		      ...posts.map((post) => postRow(post, body.generatedAt, t))
		    ));
		  }
		  return (0, import_react2.createElement)("section", { className: "sb-board", key: "board" }, ...nodes);
		}
		function postRow(post, now, t) {
		  const head = postHead(post);
		  const failure = deliveryFailure(post, t);
		  const speaker = head.notice ? t("notice") : `@${head.speaker}`;
		  return (0, import_react2.createElement)(
		    "li",
		    { className: "sb-post", key: post.seq, "data-notice": head.notice ? "true" : void 0 },
		    (0, import_react2.createElement)(
		      "div",
		      { className: "sb-postHead" },
		      (0, import_react2.createElement)("span", { className: "sb-seq" }, head.seq),
		      (0, import_react2.createElement)("span", { className: "sb-speaker" }, speaker),
		      head.audience === void 0 ? null : (0, import_react2.createElement)("span", { className: "sb-audience" }, `\u2192 ${head.audience}`),
		      (0, import_react2.createElement)("span", { className: "sb-time" }, relativeTime(post.time, now, t))
		    ),
		    (0, import_react2.createElement)("p", { className: "sb-text" }, post.text),
		    post.truncated ? (0, import_react2.createElement)("p", { className: "sb-note" }, t("postTruncated")) : null,
		    failure === void 0 ? null : (0, import_react2.createElement)("p", { className: "sb-failure" }, failure)
		  );
		}
		function footState(body, t) {
		  return (0, import_react2.createElement)("footer", { className: "sb-foot", key: "foot" }, t("updated", { time: clockTime(body.generatedAt) }));
		}

		// src/client/styles.ts
		var STYLE_ID = "dsh-swarm-board-style";
		var CSS = `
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
		.sb-recovered {
		  display: flex;
		  flex-direction: column;
		  gap: 2px;
		  padding-left: 8px;
		  border-left: 2px solid var(--dsw-alias-state-warn-primary);
		}
		.sb-recoveredLine {
		  margin: 0;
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
		.sb-current {
		  margin: 6px 0 0;
		  font-size: 12px;
		  color: var(--dsw-alias-label-primary);
		  display: -webkit-box;
		  -webkit-line-clamp: 2;
		  -webkit-box-orient: vertical;
		  overflow: hidden;
		  word-break: break-word;
		}
		.sb-current[data-kind='tool'] { font-variant-numeric: tabular-nums; }
		.sb-current[data-kind='idle'] { color: var(--dsw-alias-label-tertiary); }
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
		`;
		function ensureStyles() {
		  if (typeof document === "undefined") return;
		  if (document.getElementById(STYLE_ID) !== null) return;
		  const style = document.createElement("style");
		  style.id = STYLE_ID;
		  style.textContent = CSS;
		  document.head.append(style);
		}
		function dropStyles() {
		  if (typeof document === "undefined") return;
		  document.getElementById(STYLE_ID)?.remove();
		}

		// src/client/index.ts
		var PANEL_ID = "dsh-swarm-board";
		var PANEL_ORDER = 40;
		var name = "swarm-board";
		var inject = ["slots"];
		function apply(ctx) {
		  const locale = ctx.get("locale");
		  const t = translatorFor(locale, ctx);
		  ctx.effect(() => {
		    ensureStyles();
		    return dropStyles;
		  }, "swarm-board: styles");
		  ctx.slots.inject("sidebar.panellist", () => ctx.slots.register({
		    name: "sidebar.panellist",
		    id: PANEL_ID,
		    order: PANEL_ORDER,
		    locale: NS,
		    label: () => t("panel")
		  }, SwarmIcon));
		  ctx.slots.inject("main", () => ctx.slots.register({
		    name: "main",
		    key: PANEL_ID,
		    inject: () => ({ translate: t })
		  }, SwarmPanel));
		}

		return module.exports
	}
})
