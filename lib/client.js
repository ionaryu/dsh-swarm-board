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
		  live: "Live",
		  stop: "Stop",
		  stopping: "Stopping\u2026",
		  stopAsk: "Stop this swarm?",
		  stopCancel: "Cancel",
		  stopFailed: "Could not stop the swarm: {reason}",
		  stoppedLine: "The swarm was stopped. Its board is kept.",
		  tabOverview: "Overview",
		  tabBoard: "Board",
		  tabMembers: "Members",
		  tabGraph: "Graph",
		  loading: "Reading the swarm",
		  goalCaption: "Goal",
		  runningCount: "Running {count}",
		  runningNone: "Nothing is running right now",
		  membersReported: "{done} of {total} members reported",
		  boardRebuiltProgress: "The board was rebuilt from the session log, so it holds only the coordinator's posts and members read as not reported yet.",
		  tasksUpNext: "Up next \xB7 {count}",
		  threads: "Threads",
		  threadFraction: "{count} / {total} posts",
		  threadLabel: "Thread for @{name}",
		  threadNow: "Now: {text}",
		  threadNoPost: "No posts yet",
		  team: "The team",
		  selectedMember: "Selected member",
		  searchPosts: "Search posts",
		  searchMembers: "Search members",
		  onlyFailures: "Only failed deliveries",
		  newPost: "New",
		  noMatch: "No match",
		  groupActive: "Active",
		  groupStandingBy: "Standing by",
		  graphSummary: "{posts} posts over {span}",
		  graphEmpty: "No posts to plot yet",
		  graphReveal: "Show up to post {seq}",
		  graphLegendDone: "Member posted",
		  graphLegendNewest: "Newest post",
		  graphLegendWaiting: "Waiting on a post",
		  graphLegendFailed: "Failed delivery",
		  graphMode: "Graph view",
		  hiveMode: "Hive",
		  timelineMode: "Timeline",
		  hiveLabel: "Swarm hive",
		  hiveNodeLabel: "@{name}, {role}, {posts}",
		  hiveCoordinatorLabel: "@{name}, coordinator, {posts}",
		  hiveEmptyMembers: "No members yet, so the hive holds only the coordinator.",
		  hiveEmptyPosts: "No posts yet, so nothing is connected.",
		  tickerRunning: "@{name} is running {tool}",
		  tickerPosted: "@{name} posted #{seq} \xB7 {ago}",
		  tickerIdle: "No activity yet",
		  hiveGroupTitle: "{count} waiting",
		  hiveGroupRoles: "{role} +{count}",
		  hiveGroupLabel: "{count} waiting: {roles}",
		  hiveGroupCollapse: "Collapse group",
		  openSession: "Open session",
		  close: "Close",
		  recoveredTitle: "Recovered swarm",
		  recoveredTask: "The original task text is gone after the reload.",
		  recoveredBase: "Rebuilt from the subagent catalog after a reload.",
		  recoveredGoalsOne: "One member goal was recovered from its session.",
		  recoveredGoals: "{count} member goals were recovered from their sessions.",
		  recoveredBoard: "The board was rebuilt from the session log.",
		  boardRestored: "Restored from disk: the members and the board are the ones this swarm saved.",
		  recoveredGoalsMissingOne: "One member goal could not be recovered.",
		  recoveredGoalsMissing: "{count} member goals could not be recovered.",
		  recoveredBoardMissing: "No board posts could be recovered from the session log.",
		  members: "{count} members",
		  membersOne: "1 member",
		  membersNone: "No members yet",
		  posts: "{count} posts",
		  postsOne: "1 post",
		  postMeta: "#{seq} \xB7 {time}",
		  dropped: "{count} dropped",
		  undelivered: "{count} not delivered",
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
		  hubActivityUnknown: "Unknown",
		  goalLabel: "Goal",
		  briefUnavailable: "This member was recovered after a reload, so its brief is gone.",
		  currentTool: "Running {tool}",
		  currentSaid: "Said: {text}",
		  cardMainAgent: "Main agent",
		  cardRunning: "Running",
		  cardSaid: "Said",
		  cardExpand: "Expand",
		  cardCollapse: "Collapse",
		  currentIdle: "Idle since {time}",
		  currentIdleJustNow: "Idle just now",
		  currentUnknown: "Working, though its session could not be read",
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
		  timeSeconds: "{count}s",
		  timeHours: "{count}h",
		  timeDays: "{count}d"
		};
		var ko = {
		  panel: "\uC2A4\uC6DC",
		  live: "\uC2E4\uC2DC\uAC04",
		  stop: "\uC911\uC9C0",
		  stopping: "\uC911\uC9C0 \uC911\u2026",
		  stopAsk: "\uC774 \uC2A4\uC6DC\uC744 \uC911\uC9C0\uD560\uAE4C\uC694?",
		  stopCancel: "\uCDE8\uC18C",
		  stopFailed: "\uC2A4\uC6DC\uC744 \uC911\uC9C0\uD558\uC9C0 \uBABB\uD588\uC2B5\uB2C8\uB2E4: {reason}",
		  stoppedLine: "\uC2A4\uC6DC\uC744 \uC911\uC9C0\uD588\uC2B5\uB2C8\uB2E4. \uBCF4\uB4DC\uB294 \uADF8\uB300\uB85C \uB0A8\uC544 \uC788\uC2B5\uB2C8\uB2E4.",
		  tabOverview: "\uAC1C\uC694",
		  tabBoard: "\uBCF4\uB4DC",
		  tabMembers: "\uBA64\uBC84",
		  tabGraph: "\uADF8\uB798\uD504",
		  loading: "\uC2A4\uC6DC\uC744 \uC77D\uB294 \uC911",
		  goalCaption: "\uBAA9\uD45C",
		  runningCount: "\uC2E4\uD589 \uC911 {count}",
		  runningNone: "\uC9C0\uAE08 \uC2E4\uD589 \uC911\uC778 \uBA64\uBC84\uAC00 \uC5C6\uC2B5\uB2C8\uB2E4",
		  membersReported: "\uBA64\uBC84 {done}/{total}\uBA85 \uBCF4\uACE0\uD568",
		  boardRebuiltProgress: "\uBCF4\uB4DC\uB294 \uC138\uC158 \uB85C\uADF8\uB85C \uB2E4\uC2DC \uB9CC\uB4E4\uC5C8\uAE30 \uB54C\uBB38\uC5D0 \uCF54\uB514\uB124\uC774\uD130\uC758 \uAC8C\uC2DC\uBB3C\uB9CC \uB4E4\uC5B4 \uC788\uC2B5\uB2C8\uB2E4. \uBA64\uBC84\uB294 \uC544\uC9C1 \uBCF4\uACE0\uD558\uC9C0 \uC54A\uC740 \uAC83\uC73C\uB85C \uD45C\uC2DC\uB429\uB2C8\uB2E4.",
		  tasksUpNext: "\uB2E4\uC74C \uCC28\uB840 \xB7 {count}",
		  threads: "\uC2A4\uB808\uB4DC",
		  threadFraction: "{count} / {total}\uAC1C \uAC8C\uC2DC\uBB3C",
		  threadLabel: "@{name} \uC2A4\uB808\uB4DC",
		  threadNow: "\uC9C0\uAE08: {text}",
		  threadNoPost: "\uC544\uC9C1 \uAC8C\uC2DC\uBB3C \uC5C6\uC74C",
		  team: "\uD300",
		  selectedMember: "\uC120\uD0DD\uB41C \uBA64\uBC84",
		  searchPosts: "\uAC8C\uC2DC\uBB3C \uAC80\uC0C9",
		  searchMembers: "\uBA64\uBC84 \uAC80\uC0C9",
		  onlyFailures: "\uC804\uB2EC \uC2E4\uD328\uB9CC \uBCF4\uAE30",
		  newPost: "\uC0C8 \uAC8C\uC2DC\uBB3C",
		  noMatch: "\uC77C\uCE58\uD558\uB294 \uD56D\uBAA9 \uC5C6\uC74C",
		  groupActive: "\uC2E4\uD589 \uC911",
		  groupStandingBy: "\uB300\uAE30 \uC911",
		  graphSummary: "\uAC8C\uC2DC\uBB3C {posts}\uAC1C \xB7 {span}",
		  graphEmpty: "\uD45C\uC2DC\uD560 \uAC8C\uC2DC\uBB3C\uC774 \uC5C6\uC2B5\uB2C8\uB2E4",
		  graphReveal: "\uAC8C\uC2DC\uBB3C {seq}\uAE4C\uC9C0 \uBCF4\uAE30",
		  graphLegendDone: "\uBA64\uBC84 \uBCF4\uACE0",
		  graphLegendNewest: "\uCD5C\uC2E0 \uAC8C\uC2DC\uBB3C",
		  graphLegendWaiting: "\uAC8C\uC2DC\uBB3C \uB300\uAE30",
		  graphLegendFailed: "\uC804\uB2EC \uC2E4\uD328",
		  graphMode: "\uADF8\uB798\uD504 \uBCF4\uAE30",
		  hiveMode: "\uD558\uC774\uBE0C",
		  timelineMode: "\uD0C0\uC784\uB77C\uC778",
		  hiveLabel: "\uC2A4\uC6DC \uD558\uC774\uBE0C",
		  hiveNodeLabel: "@{name}, {role}, {posts}",
		  hiveCoordinatorLabel: "@{name}, \uCF54\uB514\uB124\uC774\uD130, {posts}",
		  hiveEmptyMembers: "\uC544\uC9C1 \uBA64\uBC84\uAC00 \uC5C6\uC5B4 \uD558\uC774\uBE0C\uC5D0\uB294 \uCF54\uB514\uB124\uC774\uD130\uB9CC \uC788\uC2B5\uB2C8\uB2E4.",
		  hiveEmptyPosts: "\uC544\uC9C1 \uAC8C\uC2DC\uBB3C\uC774 \uC5C6\uC5B4 \uC5F0\uACB0\uB41C \uAC83\uC774 \uC5C6\uC2B5\uB2C8\uB2E4.",
		  tickerRunning: "@{name}\uC774(\uAC00) {tool} \uC2E4\uD589 \uC911",
		  tickerPosted: "@{name}\uC774(\uAC00) #{seq} \uAC8C\uC2DC\uBB3C \xB7 {ago}",
		  tickerIdle: "\uC544\uC9C1 \uD65C\uB3D9\uC774 \uC5C6\uC2B5\uB2C8\uB2E4",
		  hiveGroupTitle: "{count}\uBA85 \uB300\uAE30",
		  hiveGroupRoles: "{role} +{count}",
		  hiveGroupLabel: "{count}\uBA85 \uB300\uAE30: {roles}",
		  hiveGroupCollapse: "\uADF8\uB8F9 \uC811\uAE30",
		  openSession: "\uC138\uC158 \uC5F4\uAE30",
		  close: "\uB2EB\uAE30",
		  recoveredTitle: "\uBCF5\uAD6C\uB41C \uC2A4\uC6DC",
		  recoveredTask: "\uB2E4\uC2DC \uBD88\uB7EC\uC628 \uB4A4\uB77C \uC6D0\uB798 \uC791\uC5C5 \uB0B4\uC6A9\uC774 \uB0A8\uC544 \uC788\uC9C0 \uC54A\uC2B5\uB2C8\uB2E4.",
		  recoveredBase: "\uB2E4\uC2DC \uBD88\uB7EC\uC628 \uB4A4 \uC11C\uBE0C\uC5D0\uC774\uC804\uD2B8 \uCE74\uD0C8\uB85C\uADF8\uB85C \uBCF5\uAD6C\uD588\uC2B5\uB2C8\uB2E4.",
		  recoveredGoalsOne: "\uBA64\uBC84 \uBAA9\uD45C 1\uAC1C\uB97C \uC138\uC158\uC5D0\uC11C \uBCF5\uAD6C\uD588\uC2B5\uB2C8\uB2E4.",
		  recoveredGoals: "\uBA64\uBC84 \uBAA9\uD45C {count}\uAC1C\uB97C \uC138\uC158\uC5D0\uC11C \uBCF5\uAD6C\uD588\uC2B5\uB2C8\uB2E4.",
		  recoveredBoard: "\uBCF4\uB4DC\uB294 \uC138\uC158 \uB85C\uADF8\uB85C \uB2E4\uC2DC \uB9CC\uB4E4\uC5C8\uC2B5\uB2C8\uB2E4.",
		  boardRestored: "\uB514\uC2A4\uD06C\uC5D0\uC11C \uBCF5\uC6D0\uD588\uC2B5\uB2C8\uB2E4. \uBA64\uBC84\uC640 \uBCF4\uB4DC\uB294 \uC774 \uC2A4\uC6DC\uC774 \uC800\uC7A5\uD55C \uADF8\uB300\uB85C\uC785\uB2C8\uB2E4.",
		  recoveredGoalsMissingOne: "\uBA64\uBC84 \uBAA9\uD45C 1\uAC1C\uB97C \uBCF5\uAD6C\uD558\uC9C0 \uBABB\uD588\uC2B5\uB2C8\uB2E4.",
		  recoveredGoalsMissing: "\uBA64\uBC84 \uBAA9\uD45C {count}\uAC1C\uB97C \uBCF5\uAD6C\uD558\uC9C0 \uBABB\uD588\uC2B5\uB2C8\uB2E4.",
		  recoveredBoardMissing: "\uC138\uC158 \uB85C\uADF8\uC5D0\uC11C \uBCF4\uB4DC \uAC8C\uC2DC\uBB3C\uC744 \uCC3E\uC9C0 \uBABB\uD588\uC2B5\uB2C8\uB2E4.",
		  members: "\uBA64\uBC84 {count}\uBA85",
		  membersOne: "\uBA64\uBC84 1\uBA85",
		  membersNone: "\uC544\uC9C1 \uBA64\uBC84\uAC00 \uC5C6\uC2B5\uB2C8\uB2E4",
		  posts: "\uAC8C\uC2DC\uBB3C {count}\uAC1C",
		  postsOne: "\uAC8C\uC2DC\uBB3C 1\uAC1C",
		  postMeta: "#{seq} \xB7 {time}",
		  dropped: "{count}\uAC1C \uBC84\uB9BC",
		  undelivered: "{count}\uAC1C \uC804\uB2EC \uC2E4\uD328",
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
		  hubActivityUnknown: "\uC54C \uC218 \uC5C6\uC74C",
		  goalLabel: "\uBAA9\uD45C",
		  briefUnavailable: "\uB2E4\uC2DC \uBD88\uB7EC\uC628 \uB4A4 \uBCF5\uAD6C\uB41C \uBA64\uBC84\uB77C \uBE0C\uB9AC\uD504\uAC00 \uB0A8\uC544 \uC788\uC9C0 \uC54A\uC2B5\uB2C8\uB2E4.",
		  currentTool: "{tool} \uC2E4\uD589 \uC911",
		  currentSaid: "\uBC1C\uC5B8: {text}",
		  cardMainAgent: "\uBA54\uC778 \uC5D0\uC774\uC804\uD2B8",
		  cardRunning: "\uC2E4\uD589 \uC911",
		  cardSaid: "\uBC1C\uC5B8",
		  cardExpand: "\uD3BC\uCE58\uAE30",
		  cardCollapse: "\uC811\uAE30",
		  currentIdle: "{time} \uC804\uBD80\uD130 \uB300\uAE30 \uC911",
		  currentIdleJustNow: "\uBC29\uAE08\uAE4C\uC9C0 \uB300\uAE30",
		  currentUnknown: "\uC791\uC5C5 \uC911\uC774\uC9C0\uB9CC \uC138\uC158\uC744 \uC77D\uC9C0 \uBABB\uD588\uC2B5\uB2C8\uB2E4",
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
		  timeSeconds: "{count}\uCD08",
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
		var import_react4 = require("react");

		// src/client/api.ts
		var SNAPSHOT_PATH = "/__dsh-swarm-board/snapshot";
		var STOP_PATH = "/__dsh-swarm-board/stop";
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
		async function postStop(input) {
		  let response;
		  try {
		    response = await fetch(new URL(STOP_PATH, location.href), {
		      method: "POST",
		      signal: input.signal,
		      credentials: "same-origin",
		      headers: { accept: "application/json", "content-type": "application/json" },
		      body: JSON.stringify({ sessionId: input.sessionId })
		    });
		  } catch {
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
		  if (swarm.restored) return [t("boardRestored")];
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
		      return now - current.at < 6e4 ? t("currentIdleJustNow") : t("currentIdle", { time: relativeTime(current.at, now, t) });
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

		// src/client/graph/tasks-model.ts
		var FOLD_IDLE_MIN = 3;
		function foldGroupId(foldKind, parentId) {
		  return `fold:${foldKind}:${parentId}`;
		}
		function buildSwarmModel(input) {
		  const { swarm, expanded } = input;
		  const live = swarm.members.filter((member) => member.state !== "killed");
		  const waiting = live.filter((member) => member.posts.count === 0 && member.state !== "running");
		  const folded = expanded || waiting.length < FOLD_IDLE_MIN ? [] : waiting;
		  const foldedIds = new Set(folded.map((member) => member.name));
		  const hub = {
		    kind: "agent",
		    id: swarm.coordinator.name,
		    label: input.title,
		    chip: "",
		    state: swarm.status === "closed" ? "done" : swarm.coordinator.activity === "running" ? "running" : "idle",
		    activity: swarm.coordinator.activity === "running" ? "running" : "inactive",
		    statusVerb: input.hubStatus.verb,
		    statusDetail: input.hubStatus.detail,
		    body: input.task,
		    depth: 0,
		    posts: swarm.coordinator.posts.count
		  };
		  const nodes = [hub];
		  for (const member of live) {
		    if (foldedIds.has(member.name)) continue;
		    const status = input.statusOf(member);
		    nodes.push({
		      kind: "agent",
		      id: member.name,
		      parentId: hub.id,
		      label: `@${member.name}`,
		      chip: input.roleLabel(member.role),
		      state: member.state === "running" ? "running" : "idle",
		      activity: member.activity === "running" ? "running" : "inactive",
		      statusVerb: status.verb,
		      statusDetail: status.detail,
		      body: member.goalSummary === "" ? member.brief : member.goalSummary,
		      depth: 1,
		      posts: member.posts.count,
		      role: member.role,
		      name: member.name
		    });
		  }
		  if (folded.length > 0) {
		    nodes.push({
		      kind: "fold",
		      foldKind: "idle",
		      id: foldGroupId("idle", hub.id),
		      parentId: hub.id,
		      depth: 1,
		      count: folded.length,
		      doneCount: 0,
		      idleCount: folded.length,
		      errorCount: 0,
		      memberIds: folded.map((member) => member.name),
		      previews: folded.slice(0, 2).map((member) => `@${member.name}`)
		    });
		  }
		  return nodes;
		}
		function tasksEdges(nodes, swarm) {
		  const byId = new Map(nodes.map((node) => [node.id, node]));
		  const foldedInto = /* @__PURE__ */ new Map();
		  for (const node of nodes) {
		    if (node.kind !== "fold") continue;
		    for (const memberId of node.memberIds) foldedInto.set(memberId, node.id);
		  }
		  const endpoint = (name2) => byId.has(name2) ? name2 : foldedInto.get(name2);
		  const edges = [];
		  for (const node of nodes) {
		    if (node.parentId === void 0 || !byId.has(node.parentId)) continue;
		    edges.push({
		      from: node.parentId,
		      to: node.id,
		      kind: node.kind === "fold" ? "team" : "agent",
		      count: 0,
		      failed: false,
		      newest: false,
		      reason: null
		    });
		  }
		  if (swarm === void 0) return edges;
		  const newestSeq = newestPostSeq(swarm);
		  const index = new Map(edges.map((edge) => [`${edge.from}->${edge.to}`, edge]));
		  for (const post of swarm.posts) {
		    if (post.notice) continue;
		    const from = endpoint(post.from);
		    if (from === void 0) continue;
		    for (const recipient of post.to) {
		      const to = endpoint(recipient);
		      if (to === void 0 || to === from) continue;
		      const key = `${from}->${to}`;
		      const failure = post.delivery.find((entry) => entry.name === recipient && entry.outcome === "failed");
		      const reason = failure === void 0 ? null : failure.code === void 0 ? failure.reason ?? "failed" : `${failure.code}: ${failure.reason ?? "failed"}`;
		      const existing = index.get(key);
		      if (existing === void 0) {
		        const created = {
		          from,
		          to,
		          kind: "board",
		          count: 1,
		          failed: reason !== null,
		          newest: post.seq === newestSeq,
		          reason
		        };
		        index.set(key, created);
		        edges.push(created);
		        continue;
		      }
		      existing.count += 1;
		      if (reason !== null) {
		        existing.failed = true;
		        existing.reason = reason;
		      }
		      if (post.seq === newestSeq) existing.newest = true;
		    }
		  }
		  return edges;
		}
		function newestPostSeq(swarm) {
		  let newest = null;
		  for (const post of swarm.posts) {
		    if (post.notice) continue;
		    if (newest === null || post.seq > newest) newest = post.seq;
		  }
		  return newest;
		}

		// src/client/live.ts
		var POLL_FAST_MS = 1e3;
		var POLL_IDLE_MS = 2e3;
		var SUBTITLE_CHARS = 18;
		function pollInterval(running) {
		  return running > 0 ? POLL_FAST_MS : POLL_IDLE_MS;
		}
		function arrivedSeq(newest, seen) {
		  if (newest === null || seen === null || newest === seen) return null;
		  return newest;
		}
		function clipLine(text, max = SUBTITLE_CHARS) {
		  const value = text.trim();
		  if (value.length <= max) return value;
		  const head = value.slice(0, Math.max(1, max - 1));
		  const cut = head.lastIndexOf(" ");
		  const firstSpace = head.indexOf(" ");
		  const kept = cut > firstSpace ? head.slice(0, cut) : head;
		  return `${kept.trimEnd()}\u2026`;
		}
		function newEdgePairs(previous, current) {
		  const newest = (posts) => {
		    const pairs = /* @__PURE__ */ new Map();
		    for (const post of posts) {
		      if (post.notice) continue;
		      for (const to of post.to) {
		        const key = `${post.from}->${to}`;
		        pairs.set(key, Math.max(pairs.get(key) ?? 0, post.seq));
		      }
		    }
		    return pairs;
		  };
		  const before = newest(previous ?? []);
		  const entering = /* @__PURE__ */ new Set();
		  for (const [key, seq] of newest(current)) {
		    const seen = before.get(key);
		    if (seen === void 0 || seq > seen) entering.add(key);
		  }
		  return entering;
		}
		function cardStatus(input, t) {
		  if (input.swarm.status === "closed") return row(t("statusClosed"), "", "stopped");
		  if (input.member === void 0) {
		    const said2 = headOf(input.coordinator.posts.lastText);
		    const verb = t(hubActivityKey(input.coordinator.activity));
		    return row(verb, said2, input.coordinator.activity === "running" ? "running" : "idle");
		  }
		  const member = input.member;
		  const said = headOf(member.posts.lastText);
		  const current = member.current;
		  if (current !== null) {
		    if (current.kind === "tool") {
		      return row(t("cardRunning"), current.label === "" ? headOf(current.snippet) : current.label, "running");
		    }
		    if (current.kind === "message") return row(t("cardSaid"), headOf(current.snippet), "running");
		    const idle = input.now - current.at < 6e4 ? t("currentIdleJustNow") : t("currentIdle", { time: relativeTime(current.at, input.now, t) });
		    return row(idle, said, "idle");
		  }
		  if (member.state === "running") return row(t("cardRunning"), said, "running");
		  return row(t("stateWaiting"), said, "waiting");
		}
		function row(verb, detail, tone) {
		  const shown = clipLine(detail, CARD_DETAIL_CHARS);
		  return { verb, detail: shown, tone, text: shown === "" ? verb : `${verb} \xB7 ${shown}` };
		}
		var CARD_DETAIL_CHARS = 28;
		function headOf(text) {
		  return text === null ? "" : text.split(String.fromCharCode(10))[0] ?? "";
		}
		function drawnCardIds(swarm, expanded) {
		  return buildSwarmModel({
		    swarm,
		    expanded,
		    title: swarm.title,
		    task: swarm.task,
		    hubStatus: { verb: "", detail: "" },
		    statusOf: () => ({ verb: "", detail: "" }),
		    roleLabel: (role) => role
		  }).map((node) => node.id);
		}
		function newParticipants(previous, current) {
		  const before = new Set(previous ?? []);
		  return new Set(current.filter((id) => !before.has(id)));
		}
		function hubActivityKey(activity) {
		  if (activity === "running") return "activityRunning";
		  if (activity === "inactive") return "activityInactive";
		  return "hubActivityUnknown";
		}
		function tickerLine(swarm, now, t) {
		  const running = swarm.members.filter((member) => member.state === "running" && member.current?.kind === "tool" && member.current.label !== "").sort((left, right) => (right.current?.at ?? 0) - (left.current?.at ?? 0))[0];
		  if (running !== void 0 && running.current !== null) {
		    return {
		      kind: "running",
		      text: t("tickerRunning", { name: running.name, tool: running.current.label }),
		      at: running.current.at
		    };
		  }
		  const newest = newestPost(swarm.posts);
		  if (newest !== void 0) {
		    return {
		      kind: "posted",
		      text: t("tickerPosted", {
		        name: newest.from,
		        seq: newest.seq,
		        ago: tickerAge(newest.time, now, t)
		      }),
		      at: newest.time
		    };
		  }
		  const notice = newestNotice(swarm.posts);
		  if (notice !== void 0) {
		    return { kind: "notice", text: clipLine(notice.text, 96), at: notice.time };
		  }
		  return { kind: "idle", text: t("tickerIdle"), at: null };
		}
		function newestPost(posts) {
		  for (let index = posts.length - 1; index >= 0; index -= 1) {
		    const post = posts[index];
		    if (post.notice !== true) return post;
		  }
		  return void 0;
		}
		function newestNotice(posts) {
		  for (let index = posts.length - 1; index >= 0; index -= 1) {
		    const post = posts[index];
		    if (post.notice === true) return post;
		  }
		  return void 0;
		}
		function tickerAge(time, now, t) {
		  const delta = Math.max(0, now - time);
		  if (delta < 6e4) return t("timeSeconds", { count: Math.max(0, Math.round(delta / 1e3)) });
		  return relativeTime(time, now, t);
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
		  const delay = () => typeof options.interval === "function" ? options.interval() : options.interval;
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
		      schedule(delay());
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
		    schedule(delay());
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
		  for (const row2 of Object.values(state.byId)) {
		    if ((row2.retainedBy.mainView ?? 0) > 0) return row2.id;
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

		// src/client/views.ts
		var import_react3 = require("react");

		// src/client/avatar.ts
		var import_react2 = require("react");
		var AVATAR_GRID = 5;
		var HALF = 3;
		var MIN_CELLS = 5;
		var MAX_CELLS = 13;
		var ATTEMPTS = 8;
		var AVATAR_PALETTE = [
		  "var(--dsw-alias-brand-primary)",
		  "var(--dsw-alias-state-success-primary)",
		  "var(--dsw-alias-state-business-primary)",
		  "var(--dsw-alias-state-warn-primary)"
		];
		function avatarSeed(name2) {
		  let hash = 2166136261;
		  for (let index = 0; index < name2.length; index += 1) {
		    hash ^= name2.charCodeAt(index);
		    hash = Math.imul(hash, 16777619);
		  }
		  return hash >>> 0;
		}
		function avatarShape(name2) {
		  const seed = avatarSeed(name2);
		  let state = seed === 0 ? 1 : seed;
		  const next = () => {
		    state = Math.imul(state, 1664525) + 1013904223 >>> 0;
		    return state;
		  };
		  const first = buildGlyph(next);
		  let cells = first;
		  for (let attempt = 0; attempt < ATTEMPTS; attempt += 1) {
		    const filled = countCells(cells);
		    if (filled >= MIN_CELLS && filled <= MAX_CELLS) break;
		    cells = buildGlyph(next);
		  }
		  return { cells: clampGlyph(cells), color: seed % AVATAR_PALETTE.length };
		}
		function buildGlyph(next) {
		  const cells = new Array(AVATAR_GRID * AVATAR_GRID).fill(false);
		  for (let row2 = 0; row2 < AVATAR_GRID; row2 += 1) {
		    for (let column = 0; column < HALF; column += 1) {
		      if ((next() & 7) <= 2) continue;
		      cells[row2 * AVATAR_GRID + column] = true;
		      cells[row2 * AVATAR_GRID + (AVATAR_GRID - 1 - column)] = true;
		    }
		  }
		  return cells;
		}
		function countCells(cells) {
		  return cells.filter(Boolean).length;
		}
		function clampGlyph(cells) {
		  let filled = countCells(cells);
		  for (let index = 0; index < cells.length && filled > MAX_CELLS; index += 1) {
		    if (!cells[index]) continue;
		    const row2 = Math.floor(index / AVATAR_GRID);
		    const column = index % AVATAR_GRID;
		    const mirror = row2 * AVATAR_GRID + (AVATAR_GRID - 1 - column);
		    cells[index] = false;
		    cells[mirror] = false;
		    filled = countCells(cells);
		  }
		  for (let row2 = 0; row2 < AVATAR_GRID && filled < MIN_CELLS; row2 += 1) {
		    const index = row2 * AVATAR_GRID + 2;
		    if (cells[index]) continue;
		    cells[index] = true;
		    filled += 1;
		  }
		  return cells;
		}
		function avatar(name2, options) {
		  const shape = avatarShape(name2);
		  const rects = [];
		  for (let index = 0; index < shape.cells.length; index += 1) {
		    if (!shape.cells[index]) continue;
		    const row2 = Math.floor(index / AVATAR_GRID);
		    const column = index % AVATAR_GRID;
		    rects.push((0, import_react2.createElement)("rect", {
		      key: `${String(row2)}-${String(column)}`,
		      x: column,
		      y: row2,
		      width: 1,
		      height: 1
		    }));
		  }
		  return (0, import_react2.createElement)("svg", {
		    className: "sb-avatar",
		    viewBox: `0 0 ${String(AVATAR_GRID)} ${String(AVATAR_GRID)}`,
		    width: options.size,
		    height: options.size,
		    role: "img",
		    "aria-hidden": "true",
		    "data-avatar": name2,
		    "data-selected": options.selected === true ? "true" : void 0,
		    "data-large": options.large === true ? "true" : void 0,
		    style: { color: AVATAR_PALETTE[shape.color] },
		    shapeRendering: "crispEdges"
		  }, ...rects);
		}

		// src/client/derive.ts
		function liveMembers(swarm) {
		  return swarm.members.filter((member) => member.state !== "killed");
		}
		function taskProgress(swarm) {
		  const live = liveMembers(swarm);
		  const done = live.filter((member) => member.posts.count > 0);
		  return {
		    done,
		    next: live.filter((member) => member.posts.count === 0),
		    total: live.length
		  };
		}
		function memberGroups(swarm) {
		  return {
		    active: swarm.members.filter((member) => member.state === "running"),
		    standingBy: swarm.members.filter((member) => member.state !== "running")
		  };
		}
		function runningMembers(swarm) {
		  return swarm.members.filter((member) => member.state === "running");
		}
		function threads(swarm, t) {
		  return swarm.members.filter((member) => !member.briefRecovered).map((member) => ({
		    member,
		    // A member with no posts says so once; the fraction would read "0 / 14
		    // posts" next to the same "No posts yet" line.
		    fraction: member.posts.count === 0 ? t("threadNoPost") : t("threadFraction", { count: member.posts.count, total: swarm.board.written }),
		    now: member.posts.lastText,
		    label: t("threadLabel", { name: member.name })
		  }));
		}
		function filterPosts(posts, query, failuresOnly = false) {
		  const needle = query.trim().toLowerCase();
		  return posts.filter((post) => {
		    if (failuresOnly && !post.delivery.some((entry) => entry.outcome === "failed")) return false;
		    if (needle === "") return true;
		    return matches(needle, [post.from, post.text, ...post.to]);
		  });
		}
		function filterMembers(members, query) {
		  const needle = query.trim().toLowerCase();
		  if (needle === "") return [...members];
		  return members.filter((member) => matches(needle, [member.name, member.brief, member.sessionId]));
		}
		function matches(needle, fields) {
		  return fields.some((field) => field.toLowerCase().includes(needle));
		}
		function codeSegments(text) {
		  const segments = [];
		  const pattern = /`([^`]+)`/g;
		  let cursor = 0;
		  for (let match = pattern.exec(text); match !== null; match = pattern.exec(text)) {
		    if (match.index > cursor) segments.push({ code: false, text: text.slice(cursor, match.index) });
		    segments.push({ code: true, text: match[1] ?? "" });
		    cursor = match.index + match[0].length;
		  }
		  if (cursor < text.length) segments.push({ code: false, text: text.slice(cursor) });
		  return segments;
		}

		// src/client/graph.ts
		var PADDING_X = 8;
		var PADDING_Y = 10;
		function graphLayout(posts, participants, width, height) {
		  const known = new Set(participants.map((participant) => participant.id));
		  const plotted = posts.filter((post) => post.notice !== true && known.has(post.from)).slice().sort((left, right) => left.time - right.time);
		  const first = plotted[0]?.time ?? 0;
		  const last = plotted[plotted.length - 1]?.time ?? 0;
		  const span = Math.max(0, last - first);
		  const usable = Math.max(1, width - PADDING_X * 2);
		  const laneCount = Math.max(1, participants.length);
		  const laneGap = laneCount === 1 ? height / 2 : (height - PADDING_Y * 2) / (laneCount - 1);
		  const positions = /* @__PURE__ */ new Map();
		  const lanes = participants.map((participant, index) => {
		    const y = laneCount === 1 ? height / 2 : PADDING_Y + laneGap * index;
		    positions.set(participant.id, y);
		    return {
		      id: participant.id,
		      label: participant.label,
		      y,
		      count: plotted.filter((post) => post.from === participant.id).length
		    };
		  });
		  const nodes = [];
		  const edges = [];
		  const previous = /* @__PURE__ */ new Map();
		  for (let index = 0; index < plotted.length; index += 1) {
		    const post = plotted[index];
		    const lane = positions.get(post.from);
		    if (lane === void 0) continue;
		    const ratio = span === 0 ? 0.5 : (post.time - first) / span;
		    const node = {
		      id: `${post.from}-${String(post.seq)}`,
		      lane: post.from,
		      seq: post.seq,
		      x: PADDING_X + usable * ratio,
		      y: lane,
		      time: post.time,
		      newest: index === plotted.length - 1
		    };
		    const earlier = previous.get(post.from);
		    if (earlier !== void 0) {
		      edges.push({
		        id: `${String(earlier.seq)}-${String(post.seq)}`,
		        lane: post.from,
		        x1: earlier.x,
		        y1: earlier.y,
		        x2: node.x,
		        y2: node.y
		      });
		    }
		    previous.set(post.from, node);
		    nodes.push(node);
		  }
		  return { width, height, lanes, nodes, edges, span };
		}
		function spanLabel(span) {
		  const seconds = Math.max(0, Math.round(span / 1e3));
		  if (seconds < 60) return `${String(seconds)}s`;
		  const minutes = Math.round(seconds / 60);
		  if (minutes < 60) return `${String(minutes)}m`;
		  const hours = Math.round(minutes / 60);
		  if (hours < 24) return `${String(hours)}h`;
		  return `${String(Math.round(hours / 24))}d`;
		}

		// src/client/graph/tasks-graph-layout.ts
		var GRAPH_NODE_W = 190;
		var NODE_EDGE_H = 1;
		var NODE_CHROME_H = 2 * NODE_EDGE_H;
		var NODE_PAD_TOP = 6;
		var NODE_PAD_BOTTOM = 5;
		var NODE_BADGE_H = 14 + 2;
		var NODE_TITLE_LINE_H = 18;
		var NODE_TITLE_LINES = 2;
		var NODE_META_H = 14 + 2;
		var NODE_BAR_H = 26;
		var NODE_TEXT_LINE_H = 13;
		var NODE_TEXT_LEAD_H = 2;
		var NODE_TEXT_MAX_LINES = 3;
		var GRAPH_TEXT_MAX_H = NODE_TEXT_MAX_LINES * NODE_TEXT_LINE_H + NODE_TEXT_LEAD_H;
		var NODE_TASK_H = 15 + 3;
		var GRAPH_AGENT_NODE_H = NODE_CHROME_H + NODE_PAD_TOP + NODE_BADGE_H + NODE_TITLE_LINES * NODE_TITLE_LINE_H + NODE_PAD_BOTTOM + NODE_BAR_H;
		var GRAPH_NODE_H = GRAPH_AGENT_NODE_H + NODE_META_H;
		var GRAPH_GAP_X = 28;
		var GRAPH_GAP_Y = 53;
		var GRAPH_PAD = 16;
		var GRAPH_ROW_STRIDE = GRAPH_NODE_H + GRAPH_GAP_Y;
		function rowStrideFor(nodes) {
		  let tallest = GRAPH_AGENT_NODE_H;
		  for (const node of nodes) tallest = Math.max(tallest, nodeHeight(node));
		  return tallest + GRAPH_GAP_Y;
		}
		function nodeHeight(node) {
		  if (node.kind !== "agent") return GRAPH_AGENT_NODE_H;
		  const base = GRAPH_AGENT_NODE_H;
		  const lines = textTailLines(node.body);
		  const text = lines * NODE_TEXT_LINE_H + (lines === 0 ? 0 : NODE_TEXT_LEAD_H);
		  return base + text;
		}
		function textTailLines(text, cardWidth = GRAPH_NODE_W) {
		  if (text === void 0 || text === "") return 0;
		  const usable = Math.max(40, cardWidth - 18);
		  let units = 0;
		  for (const char of text) {
		    units += /[\u3000-\u9fff\uff00-\uffef]/.test(char) ? 10 : 5.5;
		  }
		  const lines = Math.ceil(units * 0.9 / usable);
		  return Math.max(1, Math.min(NODE_TEXT_MAX_LINES, lines));
		}
		function bands(children, cols) {
		  if (children.length <= cols) return [children.slice()];
		  const out = [];
		  for (let index = 0; index < children.length; index += cols) {
		    out.push(children.slice(index, index + cols));
		  }
		  return out;
		}
		function layoutTasksGraph(nodes, options = {}) {
		  const cols = Math.max(1, options.maxBandCols ?? 4);
		  const stride = rowStrideFor(nodes);
		  const nodeById = new Map(nodes.map((node) => [node.id, node]));
		  const roots = nodes.filter((node) => node.parentId === void 0 || !nodeById.has(node.parentId));
		  const childrenOf = /* @__PURE__ */ new Map();
		  for (const edge of tasksEdges(nodes)) {
		    const child = nodeById.get(edge.to);
		    if (child === void 0) continue;
		    const list = childrenOf.get(edge.from);
		    if (list === void 0) childrenOf.set(edge.from, [child]);
		    else list.push(child);
		  }
		  const order = [];
		  const pending = roots.slice();
		  while (pending.length > 0) {
		    const node = pending.pop();
		    order.push(node);
		    for (const child of childrenOf.get(node.id) ?? []) pending.push(child);
		  }
		  const subtrees = /* @__PURE__ */ new Map();
		  for (let index = order.length - 1; index >= 0; index -= 1) {
		    const node = order[index];
		    let width2 = GRAPH_NODE_W;
		    let rows = 1;
		    const children = childrenOf.get(node.id) ?? [];
		    for (const band of bands(children, cols)) {
		      let bandWidth = GRAPH_GAP_X * (band.length - 1);
		      let bandRows = 0;
		      for (const child of band) {
		        const subtree = subtrees.get(child.id);
		        bandWidth += subtree.width;
		        bandRows = Math.max(bandRows, subtree.rows);
		      }
		      width2 = Math.max(width2, bandWidth);
		      rows += bandRows;
		    }
		    subtrees.set(node.id, { width: width2, rows });
		  }
		  const boxes = /* @__PURE__ */ new Map();
		  const placements = [];
		  let offset = GRAPH_PAD;
		  for (const root of roots) {
		    const width2 = subtrees.get(root.id).width;
		    placements.push({ node: root, centerX: offset + width2 / 2, row: 0 });
		    offset += width2 + GRAPH_GAP_X;
		  }
		  placements.reverse();
		  let width = GRAPH_PAD * 2 + GRAPH_NODE_W;
		  let height = GRAPH_PAD * 2 + GRAPH_AGENT_NODE_H;
		  while (placements.length > 0) {
		    const { node, centerX, row: row2 } = placements.pop();
		    const box = {
		      id: node.id,
		      x: Math.round(centerX - GRAPH_NODE_W / 2),
		      y: GRAPH_PAD + row2 * stride,
		      w: GRAPH_NODE_W,
		      h: nodeHeight(node)
		    };
		    boxes.set(node.id, box);
		    width = Math.max(width, box.x + box.w + GRAPH_PAD);
		    height = Math.max(height, box.y + box.h + GRAPH_PAD);
		    const children = childrenOf.get(node.id) ?? [];
		    const next = [];
		    let bandRow = row2 + 1;
		    for (const band of bands(children, cols)) {
		      let bandWidth = GRAPH_GAP_X * (band.length - 1);
		      let bandRows = 0;
		      for (const child of band) {
		        const subtree = subtrees.get(child.id);
		        bandWidth += subtree.width;
		        bandRows = Math.max(bandRows, subtree.rows);
		      }
		      let cursor = centerX - bandWidth / 2;
		      for (const child of band) {
		        const childWidth = subtrees.get(child.id).width;
		        next.push({ node: child, centerX: cursor + childWidth / 2, row: bandRow });
		        cursor += childWidth + GRAPH_GAP_X;
		      }
		      bandRow += bandRows;
		    }
		    for (let index = next.length - 1; index >= 0; index -= 1) placements.push(next[index]);
		  }
		  return { boxes, width, height };
		}

		// src/client/graph/styles.ts
		var styles = {
		  "nodeTitle": "sbx_nodeTitle",
		  "nodeTitlePlain": "sbx_nodeTitlePlain",
		  "loading": "sbx_loading",
		  "graphView": "sbx_graphView",
		  "canvas": "sbx_canvas",
		  "canvasDragging": "sbx_canvasDragging",
		  "canvasInner": "sbx_canvasInner",
		  "edges": "sbx_edges",
		  "edge": "sbx_edge",
		  "edgeTeam": "sbx_edgeTeam",
		  "edgeWorkflow": "sbx_edgeWorkflow",
		  "edgeFold": "sbx_edgeFold",
		  "phaseFrame": "sbx_phaseFrame",
		  "phase0": "sbx_phase0",
		  "phase1": "sbx_phase1",
		  "phase2": "sbx_phase2",
		  "phase3": "sbx_phase3",
		  "phaseLabel": "sbx_phaseLabel",
		  "node": "sbx_node",
		  "nodeCurrent": "sbx_nodeCurrent",
		  "nodeTeam": "sbx_nodeTeam",
		  "nodeWorkflow": "sbx_nodeWorkflow",
		  "nodeSettled": "sbx_nodeSettled",
		  "nodeError": "sbx_nodeError",
		  "depth0": "sbx_depth0",
		  "depth1": "sbx_depth1",
		  "depth2": "sbx_depth2",
		  "depth3": "sbx_depth3",
		  "cardTop": "sbx_cardTop",
		  "cardBadges": "sbx_cardBadges",
		  "kindBadge": "sbx_kindBadge",
		  "kindChip": "sbx_kindChip",
		  "phaseBadge": "sbx_phaseBadge",
		  "cardName": "sbx_cardName",
		  "cardNamePlain": "sbx_cardNamePlain",
		  "cardText": "sbx_cardText",
		  "cardMeta": "sbx_cardMeta",
		  "cardBar": "sbx_cardBar",
		  "barDot": "sbx_barDot",
		  "barState": "sbx_barState",
		  "barActivity": "sbx_barActivity",
		  "barFoldGlyph": "sbx_barFoldGlyph",
		  "barAction": "sbx_barAction",
		  "barError": "sbx_barError",
		  "barFold": "sbx_barFold",
		  "nodeFold": "sbx_nodeFold",
		  "nodeHeader": "sbx_nodeHeader",
		  "nodeDot": "sbx_nodeDot",
		  "nodeGlyph": "sbx_nodeGlyph",
		  "treeGlyph": "sbx_treeGlyph",
		  "treeDot": "sbx_treeDot",
		  "nodeMeta": "sbx_nodeMeta",
		  "taskLine": "sbx_taskLine",
		  "taskGlyph": "sbx_taskGlyph",
		  "taskSubject": "sbx_taskSubject",
		  "taskState": "sbx_taskState",
		  "taskMore": "sbx_taskMore",
		  "live": "sbx_live",
		  "liveGlyph": "sbx_liveGlyph",
		  "liveTool": "sbx_liveTool",
		  "liveArgs": "sbx_liveArgs",
		  "liveText": "sbx_liveText",
		  "controls": "sbx_controls",
		  "controlBtn": "sbx_controlBtn",
		  "controlZoomLevel": "sbx_controlZoomLevel",
		  "controlBtnActive": "sbx_controlBtnActive",
		  "controlText": "sbx_controlText",
		  "treeView": "sbx_treeView",
		  "treeRow": "sbx_treeRow",
		  "treeRowActive": "sbx_treeRowActive",
		  "treeRowSettled": "sbx_treeRowSettled",
		  "treeKids": "sbx_treeKids",
		  "treeDisclosure": "sbx_treeDisclosure",
		  "treeChild": "sbx_treeChild",
		  "treeChildLast": "sbx_treeChildLast",
		  "treeChip": "sbx_treeChip",
		  "treeContent": "sbx_treeContent",
		  "treeTitle": "sbx_treeTitle",
		  "treeMeta": "sbx_treeMeta",
		  "treeFoldRow": "sbx_treeFoldRow",
		  "popCard": "sbx_popCard",
		  "popHead": "sbx_popHead",
		  "popFoot": "sbx_popFoot",
		  "jobPopTitle": "sbx_jobPopTitle",
		  "taskBody": "sbx_taskBody",
		  "taskHeadRow": "sbx_taskHeadRow",
		  "popTitle": "sbx_popTitle",
		  "jobPopMeta": "sbx_jobPopMeta",
		  "jobPopValue": "sbx_jobPopValue",
		  "jobPopActions": "sbx_jobPopActions",
		  "jobPopFollow": "sbx_jobPopFollow",
		  "jobPopFollowLabel": "sbx_jobPopFollowLabel",
		  "jobPopKillArmed": "sbx_jobPopKillArmed",
		  "popTitleRow": "sbx_popTitleRow",
		  "popGlyph": "sbx_popGlyph",
		  "popRows": "sbx_popRows",
		  "popKey": "sbx_popKey",
		  "popValue": "sbx_popValue",
		  "popValueMono": "sbx_popValueMono",
		  "popSection": "sbx_popSection",
		  "popList": "sbx_popList",
		  "popGroup": "sbx_popGroup",
		  "popListRow": "sbx_popListRow",
		  "popListLabel": "sbx_popListLabel",
		  "popActivityBlock": "sbx_popActivityBlock",
		  "popActivity": "sbx_popActivity",
		  "jumpMore": "sbx_jumpMore",
		  "jumpMoreButton": "sbx_jumpMoreButton",
		  "popActionIcon": "sbx_popActionIcon",
		  "jumpMenu": "sbx_jumpMenu",
		  "jumpMenuItem": "sbx_jumpMenuItem",
		  "popHint": "sbx_popHint",
		  "popError": "sbx_popError",
		  "taskMarkdown": "sbx_taskMarkdown",
		  "taskTextarea": "sbx_taskTextarea",
		  "taskForm": "sbx_taskForm",
		  "taskField": "sbx_taskField",
		  "taskFacts": "sbx_taskFacts",
		  "taskNote": "sbx_taskNote",
		  "taskInput": "sbx_taskInput",
		  "taskOwnerRow": "sbx_taskOwnerRow",
		  "taskOwnerPill": "sbx_taskOwnerPill",
		  "taskOwnerPillActive": "sbx_taskOwnerPillActive",
		  "taskDanger": "sbx_taskDanger",
		  "taskDangerArmed": "sbx_taskDangerArmed",
		  "teamBoard": "sbx_teamBoard",
		  "teamBoardBar": "sbx_teamBoardBar",
		  "teamBoardCount": "sbx_teamBoardCount",
		  "teamBoardChev": "sbx_teamBoardChev",
		  "teamBoardIcon": "sbx_teamBoardIcon",
		  "teamActions": "sbx_teamActions",
		  "teamMembers": "sbx_teamMembers",
		  "teamMemberName": "sbx_teamMemberName",
		  "teamTasks": "sbx_teamTasks",
		  "teamTaskRow": "sbx_teamTaskRow",
		  "teamTask": "sbx_teamTask",
		  "teamTaskSubject": "sbx_teamTaskSubject",
		  "teamTaskOwner": "sbx_teamTaskOwner",
		  "teamEmpty": "sbx_teamEmpty",
		  "jobsDrawer": "sbx_jobsDrawer",
		  "jobsDrawerBar": "sbx_jobsDrawerBar",
		  "jobsBigNum": "sbx_jobsBigNum",
		  "jobsDrawerCount": "sbx_jobsDrawerCount",
		  "jobsDrawerChev": "sbx_jobsDrawerChev",
		  "jobsAutoNote": "sbx_jobsAutoNote",
		  "jobsDrawerBody": "sbx_jobsDrawerBody",
		  "jobsRow": "sbx_jobsRow",
		  "jobsRowMain": "sbx_jobsRowMain",
		  "jobsLabel": "sbx_jobsLabel",
		  "jobsMeta": "sbx_jobsMeta",
		  "jobsKillSlot": "sbx_jobsKillSlot",
		  "jobsKill": "sbx_jobsKill",
		  "jobsKillError": "sbx_jobsKillError",
		  "viewEmptyHint": "sbx_viewEmptyHint"
		};

		// src/client/graph/tasks-card.tsx
		var import_jsx_runtime = require("react/jsx-runtime");
		function cx(...names) {
		  return names.filter((name2) => typeof name2 === "string" && name2 !== "").join(" ");
		}
		function depthClass(depth) {
		  if (depth <= 0) return styles.depth0;
		  if (depth === 1) return styles.depth1;
		  if (depth === 2) return styles.depth2;
		  return styles.depth3;
		}
		function dotClass() {
		  return cx(styles.barDot, "sbx-stateDot");
		}
		function CardTop(props) {
		  const { kind, chip, depth, name: name2, body } = props;
		  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: cx(styles.cardTop, depthClass(depth)), children: [
		    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: styles.cardBadges, children: [
		      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: styles.kindBadge, "data-card-kind": kind, children: props.badge }),
		      chip !== void 0 && chip !== "" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: styles.kindChip, children: chip })
		    ] }),
		    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: cx(styles.cardName, props.extraClass), title: name2, children: name2 }),
		    body !== void 0 && body !== "" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: styles.cardText, title: body, children: body })
		  ] });
		}
		function CardBar(props) {
		  const { state, verb, detail } = props;
		  return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: styles.cardBar, "data-state": state, children: props.children ?? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
		    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: dotClass(), "aria-hidden": "true" }),
		    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: styles.barState, children: verb }),
		    detail !== void 0 && detail !== "" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: styles.barActivity, title: detail, children: [
		      " \xB7 ",
		      detail
		    ] })
		  ] }) });
		}

		// src/client/graph/TasksGraph.tsx
		var import_jsx_runtime2 = require("react/jsx-runtime");
		var EDGE_STUB = 18;
		function edgePath(from, to) {
		  const startX = from.x + from.w / 2;
		  const startY = from.y + from.h;
		  const endX = to.x + to.w / 2;
		  const endY = to.y;
		  const midY = startY + (endY - startY) / 2;
		  return `M ${String(startX)} ${String(startY)} C ${String(startX)} ${String(midY + EDGE_STUB)} ${String(endX)} ${String(midY - EDGE_STUB)} ${String(endX)} ${String(endY)}`;
		}
		function EdgeShape(edge) {
		  return /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
		    "path",
		    {
		      className: cx(styles.edge, edge.kind === "team" && styles.edgeTeam, edge.kind === "board" && styles.edgeWorkflow),
		      "data-edge": `${edge.from}->${edge.to}`,
		      "data-newest": edge.newest ? "true" : void 0,
		      "data-error": edge.failed ? "true" : void 0,
		      "data-weight": edge.count >= 2 ? String(edge.count) : void 0,
		      d: edge.path,
		      fill: "none",
		      children: edge.reason === null ? null : /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("title", { children: edge.reason })
		    },
		    `${edge.from}->${edge.to}`
		  );
		}
		function NodeCard(node, props, box) {
		  const agent = node.kind === "agent" ? node : void 0;
		  const status = props.statusOf(node);
		  const interactive = node.kind === "agent" && node.depth > 0;
		  const activate = () => {
		    if (node.kind === "fold") props.onToggleFold();
		    else if (interactive) props.onSelect(node.id);
		  };
		  return /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)(
		    "div",
		    {
		      className: cx(
		        styles.node,
		        node.kind === "fold" && styles.nodeFold,
		        agent?.state === "running" && styles.nodeCurrent,
		        props.selected === node.id && styles.nodeSettled
		      ),
		      "data-node": node.id,
		      "data-kind": node.kind,
		      "data-state": agent?.state ?? "idle",
		      "data-selected": props.selected === node.id ? "true" : void 0,
		      "data-enter": props.entering.has(node.id) ? "true" : void 0,
		      "data-depth": String(node.depth),
		      style: { left: `${String(box.x)}px`, top: `${String(box.y)}px`, width: `${String(box.w)}px`, height: `${String(box.h)}px` },
		      role: interactive || node.kind === "fold" ? "button" : "group",
		      tabIndex: interactive || node.kind === "fold" ? 0 : -1,
		      "aria-label": agent?.label ?? props.badgeOf(node),
		      "aria-expanded": node.kind === "fold" ? props.expanded : void 0,
		      onClick: interactive || node.kind === "fold" ? activate : void 0,
		      onKeyDown: interactive || node.kind === "fold" ? (event) => {
		        if (event.key !== "Enter" && event.key !== " ") return;
		        event.preventDefault?.();
		        activate();
		      } : void 0,
		      onMouseEnter: () => {
		        props.onHover(node.id);
		      },
		      onMouseLeave: () => {
		        props.onHover(null);
		      },
		      onFocus: () => {
		        props.onHover(node.id);
		      },
		      onBlur: () => {
		        props.onHover(null);
		      },
		      children: [
		        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
		          CardTop,
		          {
		            kind: node.kind === "fold" ? "fold" : node.depth === 0 ? "main" : "teammate",
		            badge: props.badgeOf(node),
		            chip: props.chipOf(node),
		            depth: node.depth,
		            name: agent?.label ?? "",
		            body: agent?.body,
		            extraClass: node.kind === "fold" ? styles.cardNamePlain : void 0
		          }
		        ),
		        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(CardBar, { state: agent?.state ?? "idle", verb: status.verb, detail: status.detail, children: node.kind === "fold" ? /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)(
		          "button",
		          {
		            type: "button",
		            className: cx(styles.barFold),
		            onClick: (event) => {
		              event.stopPropagation?.();
		              props.onToggleFold();
		            },
		            children: [
		              props.expanded ? props.collapseLabel : props.expandLabel,
		              /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: styles.barFoldGlyph, "aria-hidden": "true", children: props.expanded ? "\u25B4" : "\u25BE" })
		            ]
		          }
		        ) : void 0 })
		      ]
		    },
		    node.id
		  );
		}
		function TasksGraph(props) {
		  const edges = [];
		  for (const edge of props.edges) {
		    const fromBox = props.layout.boxes.get(edge.from);
		    const toBox = props.layout.boxes.get(edge.to);
		    if (fromBox === void 0 || toBox === void 0) continue;
		    edges.push({ ...edge, fromBox, toBox, path: edgePath(fromBox, toBox) });
		  }
		  const dimmed = (edge) => {
		    if (props.hovered === null) return false;
		    return props.hovered !== edge.from && props.hovered !== edge.to;
		  };
		  return /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: cx(styles.graphView), "data-mode": "hive", children: /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: cx(styles.canvas), children: /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)(
		    "div",
		    {
		      className: cx(styles.canvasInner),
		      style: { width: `${String(props.layout.width)}px`, height: `${String(props.layout.height)}px` },
		      children: [
		        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("svg", { className: styles.edges, width: props.layout.width, height: props.layout.height, "aria-hidden": "true", children: edges.map((edge) => /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("g", { "data-dim": dimmed(edge) ? "true" : void 0, children: /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(EdgeShape, { ...edge }) }, `${edge.from}->${edge.to}`)) }),
		        props.nodes.map((node) => {
		          const box = props.layout.boxes.get(node.id);
		          return box === void 0 ? null : NodeCard(node, props, box);
		        })
		      ]
		    }
		  ) }) });
		}

		// src/client/views.ts
		var COORDINATOR = "lead";
		function caption(text) {
		  return (0, import_react3.createElement)("p", { className: "sb-caption" }, text);
		}
		function memberChip(member, chrome) {
		  return (0, import_react3.createElement)("button", {
		    className: "sb-memberChip",
		    type: "button",
		    "data-selected": chrome.selected === member.name ? "true" : void 0,
		    title: `@${member.name}`,
		    "aria-label": `@${member.name}`,
		    onClick: () => {
		      chrome.select(member.name);
		    }
		  }, avatar(member.name, { size: 20 }), (0, import_react3.createElement)("span", { className: "sb-chipName" }, `@${member.name}`));
		}
		function taskLine(member, chrome) {
		  const current = currentLine(member.current, chrome.now, chrome.t);
		  return current ?? chrome.t("currentUnknown");
		}
		function subLine(member, chrome) {
		  if (member.current === null) return void 0;
		  return relativeTime(member.current.at, chrome.now, chrome.t);
		}
		function goalText(member, t) {
		  return member.goalSummary !== "" ? member.goalSummary : briefOf(member, t);
		}
		function overviewView(swarm, chrome, progressOpen, toggleProgress) {
		  const { t } = chrome;
		  const progress = taskProgress(swarm);
		  const running = runningMembers(swarm);
		  const threadCards = threads(swarm, t);
		  const chip = statusChip(swarm);
		  const nodes = [
		    // GOAL
		    (0, import_react3.createElement)(
		      "section",
		      { className: "sb-card sb-goalCard", key: "goal" },
		      (0, import_react3.createElement)(
		        "div",
		        { className: "sb-cardHead" },
		        caption(t("goalCaption")),
		        (0, import_react3.createElement)("span", { className: "sb-chip", "data-status": chip }, t(chipLabelKey(chip)))
		      ),
		      (0, import_react3.createElement)("h2", { className: "sb-goalTitle", title: titleOf(swarm, t) }, titleOf(swarm, t)),
		      (0, import_react3.createElement)("p", { className: "sb-goalText" }, taskOf(swarm, t)),
		      swarm.recovered ? (0, import_react3.createElement)(
		        "div",
		        { className: "sb-recovered" },
		        ...recoveredNotes(swarm, t).map((line, index) => (0, import_react3.createElement)("p", {
		          className: "sb-recoveredLine",
		          key: `recovered-${String(index)}`
		        }, line))
		      ) : null,
		      (0, import_react3.createElement)("p", { className: "sb-meta" }, countsLine(swarm, t))
		    ),
		    // Running
		    (0, import_react3.createElement)(
		      "section",
		      { className: "sb-card", key: "running" },
		      (0, import_react3.createElement)(
		        "div",
		        { className: "sb-cardHead" },
		        (0, import_react3.createElement)("h3", { className: "sb-cardTitle" }, t("runningCount", { count: running.length })),
		        (0, import_react3.createElement)("span", { className: "sb-liveDot", "data-live": running.length > 0 ? "true" : void 0 })
		      ),
		      running.length === 0 ? (0, import_react3.createElement)("p", { className: "sb-muted" }, t("runningNone")) : (0, import_react3.createElement)("ul", { className: "sb-runRows" }, ...running.map((member) => (0, import_react3.createElement)(
		        "li",
		        {
		          className: "sb-runRow",
		          key: member.name,
		          "data-kind": member.current?.kind
		        },
		        (0, import_react3.createElement)("span", { className: "sb-spinner", "aria-hidden": "true" }),
		        (0, import_react3.createElement)(
		          "div",
		          { className: "sb-runBody" },
		          (0, import_react3.createElement)("p", { className: "sb-runTask", title: taskLine(member, chrome) }, taskLine(member, chrome)),
		          subLine(member, chrome) === void 0 ? null : (0, import_react3.createElement)("p", { className: "sb-runSub" }, subLine(member, chrome) ?? "")
		        ),
		        memberChip(member, chrome)
		      )))
		    ),
		    // Progress
		    (0, import_react3.createElement)(
		      "section",
		      { className: "sb-card", key: "progress" },
		      (0, import_react3.createElement)(
		        "button",
		        {
		          className: "sb-cardHead sb-cardToggle",
		          type: "button",
		          "aria-expanded": progressOpen ? "true" : "false",
		          onClick: toggleProgress
		        },
		        (0, import_react3.createElement)("span", { className: "sb-cardTitle" }, t("membersReported", { done: progress.done.length, total: progress.total })),
		        (0, import_react3.createElement)("span", { className: "sb-chevron", "data-open": progressOpen ? "true" : void 0 }, "\u203A")
		      ),
		      // A rebuilt board holds only the coordinator's posts, so "not reported
		      // yet" is the board's state rather than the members' work.
		      swarm.restored ? (0, import_react3.createElement)("p", { className: "sb-note", "data-note": "restored" }, t("boardRestored")) : swarm.boardFromSession ? (0, import_react3.createElement)("p", { className: "sb-note" }, t("boardRebuiltProgress")) : null,
		      progressOpen && progress.done.length > 0 ? (0, import_react3.createElement)("ul", { className: "sb-taskRows" }, ...progress.done.map((member) => (0, import_react3.createElement)(
		        "li",
		        {
		          className: "sb-taskRow",
		          key: `done-${member.name}`
		        },
		        (0, import_react3.createElement)("span", { className: "sb-check", "aria-hidden": "true" }, "\u2713"),
		        (0, import_react3.createElement)(
		          "div",
		          { className: "sb-taskBody" },
		          (0, import_react3.createElement)("p", { className: "sb-taskText", title: briefOf(member, t) }, goalText(member, t)),
		          (0, import_react3.createElement)("p", { className: "sb-taskSub" }, member.posts.lastText ?? t("threadNoPost"))
		        ),
		        memberChip(member, chrome)
		      ))) : null,
		      (0, import_react3.createElement)(
		        "div",
		        { className: "sb-upNext" },
		        caption(t("tasksUpNext", { count: progress.next.length })),
		        progress.next.length === 0 ? (0, import_react3.createElement)("p", { className: "sb-muted" }, t("noMatch")) : (0, import_react3.createElement)("ul", { className: "sb-nextRows" }, ...progress.next.map((member) => (0, import_react3.createElement)(
		          "li",
		          {
		            className: "sb-nextRow",
		            key: `next-${member.name}`
		          },
		          (0, import_react3.createElement)("span", { className: "sb-circle", "aria-hidden": "true" }),
		          (0, import_react3.createElement)(
		            "div",
		            { className: "sb-taskBody" },
		            (0, import_react3.createElement)("p", { className: "sb-taskText", title: briefOf(member, t) }, goalText(member, t))
		          ),
		          memberChip(member, chrome)
		        )))
		      )
		    )
		  ];
		  nodes.push((0, import_react3.createElement)(
		    "section",
		    { className: "sb-section", key: "threads" },
		    (0, import_react3.createElement)("h3", { className: "sb-sectionTitle" }, t("threads")),
		    threadCards.length === 0 ? (0, import_react3.createElement)("p", { className: "sb-muted" }, t("noMatch")) : (0, import_react3.createElement)("ul", { className: "sb-threads" }, ...threadCards.map((thread) => (0, import_react3.createElement)(
		      "li",
		      {
		        className: "sb-thread",
		        key: `thread-${thread.member.name}`,
		        "aria-label": thread.label
		      },
		      (0, import_react3.createElement)(
		        "div",
		        { className: "sb-threadHead" },
		        (0, import_react3.createElement)("span", { className: "sb-state", "data-state": thread.member.state }, t(memberStateKey(thread.member.state))),
		        (0, import_react3.createElement)("span", { className: "sb-threadFraction" }, thread.fraction)
		      ),
		      (0, import_react3.createElement)("p", { className: "sb-threadDesc", title: briefOf(thread.member, t) }, goalText(thread.member, t)),
		      thread.now === null ? null : (0, import_react3.createElement)("p", { className: "sb-threadNow" }, t("threadNow", { text: thread.now }))
		    )))
		  ));
		  nodes.push((0, import_react3.createElement)(
		    "section",
		    { className: "sb-section", key: "team" },
		    (0, import_react3.createElement)("h3", { className: "sb-sectionTitle" }, t("team")),
		    (0, import_react3.createElement)(
		      "div",
		      { className: "sb-coordinator" },
		      avatar(COORDINATOR, { size: 40, large: true }),
		      (0, import_react3.createElement)(
		        "div",
		        { className: "sb-coordinatorBody" },
		        (0, import_react3.createElement)("p", { className: "sb-name" }, `@${swarm.coordinator.name}`),
		        (0, import_react3.createElement)("p", { className: "sb-role" }, t("roleCoordinator")),
		        (0, import_react3.createElement)("p", { className: "sb-muted" }, t("thisConversation"))
		      )
		    ),
		    (0, import_react3.createElement)("ul", { className: "sb-teamRow" }, ...swarm.members.map((member) => (0, import_react3.createElement)(
		      "li",
		      {
		        className: "sb-teamCell",
		        key: `team-${member.name}`
		      },
		      (0, import_react3.createElement)("button", {
		        className: "sb-avatarButton",
		        type: "button",
		        "aria-label": `@${member.name}`,
		        "aria-pressed": chrome.selected === member.name ? "true" : "false",
		        "data-selected": chrome.selected === member.name ? "true" : void 0,
		        onClick: () => {
		          chrome.select(member.name);
		        }
		      }, avatar(member.name, { size: 40, selected: chrome.selected === member.name })),
		      (0, import_react3.createElement)("span", { className: "sb-teamName" }, `@${member.name}`)
		    )))
		  ));
		  return (0, import_react3.createElement)("div", { className: "sb-view sb-overview" }, ...nodes);
		}
		function boardView(swarm, chrome, state) {
		  const { t } = chrome;
		  const visible = filterPosts(swarm.posts, state.query, state.failuresOnly);
		  const ordered = visible.slice().sort((left, right) => right.seq - left.seq);
		  const nodes = [
		    (0, import_react3.createElement)(
		      "div",
		      { className: "sb-toolbar", key: "toolbar" },
		      (0, import_react3.createElement)("input", {
		        className: "sb-search",
		        type: "search",
		        placeholder: t("searchPosts"),
		        "aria-label": t("searchPosts"),
		        value: state.query,
		        onInput: (event) => {
		          state.setQuery(event.currentTarget.value);
		        }
		      }),
		      (0, import_react3.createElement)("button", {
		        className: "sb-iconButton",
		        type: "button",
		        title: t("onlyFailures"),
		        "aria-label": t("onlyFailures"),
		        "aria-pressed": state.failuresOnly ? "true" : "false",
		        "data-active": state.failuresOnly ? "true" : void 0,
		        onClick: state.toggleFailures
		      }, (0, import_react3.createElement)("svg", {
		        className: "sb-iconFilter",
		        width: 14,
		        height: 14,
		        viewBox: "0 0 14 14",
		        "aria-hidden": "true",
		        fill: "currentColor"
		      }, (0, import_react3.createElement)("path", { d: "M1.5 3h11L8.4 7.6v3.9L5.6 10V7.6z" })))
		    )
		  ];
		  if (swarm.boardFromSession) {
		    nodes.push((0, import_react3.createElement)("p", { className: "sb-note", key: "rebuilt" }, t("boardRebuilt")));
		    nodes.push((0, import_react3.createElement)("p", { className: "sb-note", key: "rebuiltRecord" }, t("boardToolsRecord")));
		  }
		  if (swarm.board.dropped > 0) {
		    nodes.push((0, import_react3.createElement)("p", { className: "sb-note", key: "held" }, t("boardHeld", {
		      first: swarm.board.heldFirst,
		      last: swarm.board.heldLast,
		      written: swarm.board.written
		    })));
		  }
		  if (ordered.length === 0) {
		    nodes.push((0, import_react3.createElement)("p", { className: "sb-empty", key: "empty" }, t("noMatch")));
		  } else {
		    const rows = [];
		    ordered.forEach((post, index) => {
		      if (index === 0 && ordered.length > 1) {
		        rows.push((0, import_react3.createElement)("li", { className: "sb-newDivider", key: "new-post" }, t("newPost")));
		      }
		      rows.push(postRow(post, chrome));
		    });
		    nodes.push((0, import_react3.createElement)("ol", { className: "sb-feed", key: "feed" }, ...rows));
		  }
		  return (0, import_react3.createElement)("div", { className: "sb-view sb-boardView" }, ...nodes);
		}
		function postRow(post, chrome) {
		  const { t } = chrome;
		  const head = postHead(post);
		  const failure = deliveryFailure(post, t);
		  const speaker = head.notice ? t("notice") : head.speaker;
		  return (0, import_react3.createElement)(
		    "li",
		    {
		      className: "sb-post",
		      key: `post-${String(post.seq)}`,
		      "data-notice": head.notice ? "true" : void 0
		    },
		    (0, import_react3.createElement)(
		      "div",
		      { className: "sb-postHead" },
		      avatar(head.notice ? "swarm" : head.speaker, { size: 20 }),
		      (0, import_react3.createElement)(
		        "div",
		        { className: "sb-postByline" },
		        (0, import_react3.createElement)(
		          "p",
		          { className: "sb-postBy" },
		          (0, import_react3.createElement)("span", { className: "sb-name" }, `@${speaker}`),
		          head.audience === void 0 ? null : (0, import_react3.createElement)("span", { className: "sb-audience" }, ` \u2192 ${head.audience}`)
		        ),
		        (0, import_react3.createElement)("p", { className: "sb-postMeta" }, t("postMeta", {
		          seq: head.seq,
		          time: relativeTime(post.time, chrome.now, t)
		        }))
		      )
		    ),
		    (0, import_react3.createElement)("p", { className: "sb-postText" }, ...codeSegments(post.text).map((segment, index) => segment.code ? (0, import_react3.createElement)("code", { className: "sb-code", key: `code-${String(index)}` }, segment.text) : segment.text)),
		    post.truncated ? (0, import_react3.createElement)("p", { className: "sb-note" }, t("postTruncated")) : null,
		    failure === void 0 ? null : (0, import_react3.createElement)("p", { className: "sb-failure" }, failure)
		  );
		}
		function membersView(swarm, chrome, state) {
		  const { t } = chrome;
		  const visible = filterMembers(swarm.members, state.query);
		  const groups = memberGroups({ ...swarm, members: visible });
		  const row2 = (member) => (0, import_react3.createElement)(
		    "li",
		    {
		      className: "sb-memberRow",
		      key: `member-${member.name}`,
		      "data-state": member.state,
		      "data-selected": chrome.selected === member.name ? "true" : void 0
		    },
		    avatar(member.name, { size: 20, selected: chrome.selected === member.name }),
		    (0, import_react3.createElement)(
		      "div",
		      { className: "sb-memberMain" },
		      (0, import_react3.createElement)(
		        "p",
		        { className: "sb-memberLine" },
		        (0, import_react3.createElement)("span", { className: "sb-name" }, `@${member.name}`),
		        (0, import_react3.createElement)("span", { className: "sb-role" }, t(memberRoleKey(member.role)))
		      ),
		      (0, import_react3.createElement)("p", { className: "sb-memberTask", title: briefOf(member, t) }, goalText(member, t)),
		      (0, import_react3.createElement)("p", { className: "sb-memberSub" }, member.posts.lastText ?? t("threadNoPost"))
		    ),
		    (0, import_react3.createElement)(
		      "div",
		      { className: "sb-memberRight" },
		      (0, import_react3.createElement)("p", { className: "sb-session", title: member.sessionId }, t("session", { id: shortSession(member.sessionId) })),
		      (0, import_react3.createElement)("p", { className: "sb-postCount" }, member.posts.count === 1 ? t("postsOne") : t("posts", { count: member.posts.count }))
		    )
		  );
		  const coordinator = (0, import_react3.createElement)(
		    "li",
		    {
		      className: "sb-memberRow sb-coordinatorRow",
		      key: "coordinator"
		    },
		    avatar(COORDINATOR, { size: 20, large: true }),
		    (0, import_react3.createElement)(
		      "div",
		      { className: "sb-memberMain" },
		      (0, import_react3.createElement)(
		        "p",
		        { className: "sb-memberLine" },
		        (0, import_react3.createElement)("span", { className: "sb-name" }, `@${swarm.coordinator.name}`),
		        (0, import_react3.createElement)("span", { className: "sb-role" }, t("roleCoordinator")),
		        (0, import_react3.createElement)(
		          "span",
		          { className: "sb-state", "data-state": swarm.coordinator.activity },
		          t(activityLabelKey(swarm.coordinator.activity))
		        )
		      ),
		      (0, import_react3.createElement)("p", { className: "sb-memberTask" }, t("thisConversation")),
		      (0, import_react3.createElement)("p", { className: "sb-memberSub" }, swarm.coordinator.posts.count === 1 ? t("postsOne") : t("posts", { count: swarm.coordinator.posts.count }))
		    ),
		    (0, import_react3.createElement)(
		      "div",
		      { className: "sb-memberRight" },
		      (0, import_react3.createElement)("p", { className: "sb-session", title: swarm.coordinator.sessionId }, t("thisConversation")),
		      (0, import_react3.createElement)("p", { className: "sb-postCount" }, swarm.coordinator.posts.count === 1 ? t("postsOne") : t("posts", { count: swarm.coordinator.posts.count }))
		    )
		  );
		  const group = (label, members, key) => (0, import_react3.createElement)(
		    "section",
		    { className: "sb-group", key },
		    (0, import_react3.createElement)("h3", { className: "sb-groupTitle" }, `${label} \xB7 ${String(members.length)}`),
		    (0, import_react3.createElement)("ul", { className: "sb-memberList" }, ...members.map(row2))
		  );
		  return (0, import_react3.createElement)(
		    "div",
		    { className: "sb-view sb-membersView" },
		    (0, import_react3.createElement)(
		      "div",
		      { className: "sb-toolbar" },
		      (0, import_react3.createElement)("input", {
		        className: "sb-search",
		        type: "search",
		        placeholder: t("searchMembers"),
		        "aria-label": t("searchMembers"),
		        value: state.query,
		        onInput: (event) => {
		          state.setQuery(event.currentTarget.value);
		        }
		      })
		    ),
		    (0, import_react3.createElement)("ul", { className: "sb-memberList sb-coordinatorList" }, coordinator),
		    group(t("groupActive"), groups.active, "active"),
		    group(t("groupStandingBy"), groups.standingBy, "standingBy")
		  );
		}
		var PLOT_WIDTH = 640;
		var PLOT_HEIGHT = 220;
		var PLOT_GUTTER = 96;
		function graphView(swarm, chrome, state, enteringEdges = /* @__PURE__ */ new Set(), enteringCards = /* @__PURE__ */ new Set()) {
		  const { t } = chrome;
		  const span = boardSpan(swarm.posts);
		  const modes = [
		    { mode: "hive", label: t("hiveMode") },
		    { mode: "timeline", label: t("timelineMode") }
		  ];
		  return (0, import_react3.createElement)(
		    "div",
		    { className: "sb-view sb-graphView", "data-mode": state.mode },
		    (0, import_react3.createElement)(
		      "div",
		      { className: "sb-graphHead" },
		      (0, import_react3.createElement)(
		        "div",
		        { className: "sb-graphLead" },
		        swarm.status === "closed" ? null : (0, import_react3.createElement)("span", { className: "sb-liveDot sb-liveDotPulse", "aria-hidden": "true", "data-open": "true" }),
		        (0, import_react3.createElement)("p", { className: "sb-graphSummary" }, t("graphSummary", {
		          posts: swarm.posts.length,
		          span: spanLabel(span)
		        }))
		      ),
		      (0, import_react3.createElement)(
		        "div",
		        { className: "sb-modes", role: "group", "aria-label": t("graphMode") },
		        ...modes.map((entry) => (0, import_react3.createElement)("button", {
		          className: "sb-mode",
		          key: entry.mode,
		          type: "button",
		          "data-mode": entry.mode,
		          "data-active": state.mode === entry.mode ? "true" : void 0,
		          "aria-pressed": state.mode === entry.mode,
		          onClick: () => {
		            state.setMode(entry.mode);
		          }
		        }, entry.label))
		      )
		    ),
		    // A rebuilt board holds only the coordinator's posts, which is exactly what
		    // the graph is missing, so it says so where the drawing starts.
		    swarm.restored ? (0, import_react3.createElement)("p", { className: "sb-note", "data-note": "restored" }, t("boardRestored")) : swarm.boardFromSession ? (0, import_react3.createElement)("p", { className: "sb-note" }, t("boardRebuiltProgress")) : null,
		    state.mode === "hive" ? hiveBody(swarm, chrome, state, enteringEdges, enteringCards) : timelineBody(swarm, chrome, state)
		  );
		}
		function boardSpan(posts) {
		  if (posts.length < 2) return 0;
		  return Math.max(0, posts[posts.length - 1].time - posts[0].time);
		}
		function hiveBody(swarm, chrome, state, enteringEdges, enteringCards) {
		  const { t } = chrome;
		  void enteringEdges;
		  const statusOf = (node) => {
		    if (node.kind === "fold") return { verb: t("stateWaiting"), detail: "" };
		    const member = node.depth === 0 ? void 0 : swarm.members.find((candidate) => candidate.name === node.id);
		    if (member === void 0) return cardStatus({ coordinator: swarm.coordinator, swarm, now: chrome.now }, t);
		    return cardStatus({ member, coordinator: swarm.coordinator, swarm, now: chrome.now }, t);
		  };
		  const model = buildSwarmModel({
		    swarm,
		    expanded: state.groupOpen,
		    title: titleOf(swarm, t),
		    task: taskOf(swarm, t),
		    hubStatus: cardStatus({ coordinator: swarm.coordinator, swarm, now: chrome.now }, t),
		    statusOf: (member) => cardStatus({ member, coordinator: swarm.coordinator, swarm, now: chrome.now }, t),
		    roleLabel: (role) => t(memberRoleKey(role))
		  });
		  const edges = tasksEdges(model, swarm);
		  const layout = layoutTasksGraph(model);
		  const legend = [
		    { key: "posted", text: t("graphLegendDone"), kind: "done" },
		    { key: "failed", text: t("graphLegendFailed"), kind: "failed" },
		    { key: "waiting", text: t("graphLegendWaiting"), kind: "waiting" }
		  ];
		  const ticker = tickerLine(swarm, chrome.now, t);
		  const waitingCount = swarm.members.filter((member) => member.state !== "killed" && member.state !== "running" && member.posts.count === 0).length;
		  const canCollapse = state.groupOpen && waitingCount >= FOLD_IDLE_MIN;
		  const selectedMember = chrome.selected === null ? void 0 : swarm.members.find((member) => member.name === chrome.selected);
		  return (0, import_react3.createElement)(
		    "div",
		    { className: "sb-hiveBody" },
		    (0, import_react3.createElement)("style", { key: "sbx-styles" }, styles.CSS),
		    swarm.members.length === 0 ? (0, import_react3.createElement)("p", { className: "sb-note" }, t("hiveEmptyMembers")) : null,
		    swarm.posts.length === 0 ? (0, import_react3.createElement)("p", { className: "sb-note" }, t("hiveEmptyPosts")) : null,
		    (0, import_react3.createElement)(TasksGraph, {
		      nodes: model,
		      edges,
		      layout,
		      badgeOf: (node) => node.kind === "fold" ? t("hiveGroupTitle", { count: node.count }) : node.depth === 0 ? t("cardMainAgent") : t(memberRoleKey(node.role ?? "worker")),
		      chipOf: () => void 0,
		      foldLabel: t("cardExpand"),
		      expandLabel: t("cardExpand"),
		      collapseLabel: t("cardCollapse"),
		      expanded: state.groupOpen,
		      entering: enteringCards,
		      selected: chrome.selected,
		      statusOf,
		      onSelect: (id) => {
		        chrome.select(id);
		      },
		      onToggleFold: state.toggleGroup,
		      hovered: state.hovered,
		      onHover: state.setHovered
		    }),
		    (0, import_react3.createElement)("p", { className: "sb-ticker", "data-kind": ticker.kind }, ticker.text),
		    canCollapse ? (0, import_react3.createElement)("button", { className: "sb-button sb-hiveCollapse", type: "button", onClick: state.toggleGroup }, t("hiveGroupCollapse")) : null,
		    (0, import_react3.createElement)("ul", { className: "sb-legend" }, ...legend.map((entry) => (0, import_react3.createElement)(
		      "li",
		      {
		        className: "sb-legendItem",
		        key: entry.key,
		        "data-kind": entry.kind
		      },
		      (0, import_react3.createElement)("span", { className: "sb-legendSwatch", "data-kind": entry.kind, "aria-hidden": "true" }),
		      entry.text
		    ))),
		    selectedMember === void 0 ? null : selectionCard(selectedMember, chrome)
		  );
		}
		function selectionCard(member, chrome) {
		  const { t } = chrome;
		  return (0, import_react3.createElement)(
		    "div",
		    { className: "sb-hiveSelection", "data-member": member.name },
		    (0, import_react3.createElement)(
		      "div",
		      { className: "sb-hiveSelectionHead" },
		      avatar(member.name, { size: 24 }),
		      (0, import_react3.createElement)(
		        "div",
		        { className: "sb-hiveSelectionWho" },
		        (0, import_react3.createElement)("p", { className: "sb-name" }, `@${member.name}`),
		        (0, import_react3.createElement)("p", { className: "sb-role" }, t(memberRoleKey(member.role)))
		      ),
		      (0, import_react3.createElement)("span", { className: "sb-state", "data-state": member.state }, t(memberStateKey(member.state))),
		      (0, import_react3.createElement)("button", {
		        className: "sb-iconButton",
		        type: "button",
		        "aria-label": t("close"),
		        onClick: () => {
		          chrome.select(member.name);
		        }
		      }, "\xD7")
		    ),
		    (0, import_react3.createElement)("p", { className: "sb-note" }, goalText(member, t)),
		    member.posts.lastText === null ? (0, import_react3.createElement)("p", { className: "sb-note" }, t("threadNoPost")) : (0, import_react3.createElement)("p", { className: "sb-threadNow" }, t("threadNow", { text: member.posts.lastText })),
		    chrome.openSession === void 0 ? null : (0, import_react3.createElement)("button", {
		      className: "sb-button sb-openSession",
		      type: "button",
		      onClick: () => {
		        chrome.openSession?.(member.sessionId);
		      }
		    }, t("openSession"))
		  );
		}
		function timelineBody(swarm, chrome, state) {
		  const { t } = chrome;
		  const lanes = [
		    { id: COORDINATOR, label: `@${swarm.coordinator.name}` },
		    ...swarm.members.map((member) => ({ id: member.name, label: `@${member.name}` }))
		  ];
		  const total = swarm.posts.length;
		  const revealed = total === 0 ? 0 : Math.max(1, Math.min(state.reveal <= 0 ? total : state.reveal, total));
		  const visible = swarm.posts.slice(0, revealed);
		  const layout = graphLayout(visible, lanes, PLOT_WIDTH - PLOT_GUTTER, PLOT_HEIGHT);
		  const newestSeq = layout.nodes[layout.nodes.length - 1]?.seq;
		  const parts = [];
		  for (const lane of layout.lanes) {
		    const dashed = lane.count === 0;
		    parts.push((0, import_react3.createElement)("line", {
		      key: `lane-${lane.id}`,
		      x1: 0,
		      y1: lane.y,
		      x2: layout.width,
		      y2: lane.y,
		      className: "sb-graphLane",
		      "data-empty": dashed ? "true" : void 0
		    }));
		    parts.push((0, import_react3.createElement)("text", {
		      key: `label-${lane.id}`,
		      className: "sb-graphLabel",
		      x: -6,
		      y: lane.y,
		      "text-anchor": "end",
		      "dominant-baseline": "middle"
		    }, lane.label));
		  }
		  for (const edge of layout.edges) {
		    parts.push((0, import_react3.createElement)("line", {
		      key: `edge-${edge.id}`,
		      className: "sb-graphEdge",
		      x1: edge.x1,
		      y1: edge.y1,
		      x2: edge.x2,
		      y2: edge.y2
		    }));
		  }
		  for (const node of layout.nodes) {
		    parts.push((0, import_react3.createElement)("circle", {
		      key: `node-${node.id}`,
		      className: "sb-graphNode",
		      "data-newest": node.seq === newestSeq ? "true" : void 0,
		      cx: node.x,
		      cy: node.y,
		      r: 4
		    }));
		  }
		  const legend = [
		    { key: "done", text: t("graphLegendDone"), kind: "done" },
		    { key: "newest", text: t("graphLegendNewest"), kind: "newest" },
		    { key: "waiting", text: t("graphLegendWaiting"), kind: "waiting" }
		  ];
		  return (0, import_react3.createElement)(
		    "div",
		    { className: "sb-timelineBody" },
		    (0, import_react3.createElement)(
		      "div",
		      { className: "sb-graphControls" },
		      (0, import_react3.createElement)("input", {
		        className: "sb-range",
		        type: "range",
		        min: 1,
		        max: Math.max(1, swarm.posts.length),
		        step: 1,
		        value: revealed,
		        "aria-label": t("graphReveal", { seq: swarm.posts[revealed - 1]?.seq ?? 0 }),
		        onInput: (event) => {
		          state.setReveal(Number(event.currentTarget.value));
		        }
		      }),
		      (0, import_react3.createElement)("button", {
		        className: "sb-button sb-liveButton",
		        type: "button",
		        onClick: () => {
		          state.setReveal(swarm.posts.length);
		        }
		      }, t("live"))
		    ),
		    swarm.posts.length === 0 ? (0, import_react3.createElement)("p", { className: "sb-empty" }, t("graphEmpty")) : (0, import_react3.createElement)("svg", {
		      className: "sb-graph",
		      viewBox: `-${String(PLOT_GUTTER)} 0 ${String(PLOT_WIDTH)} ${String(PLOT_HEIGHT)}`,
		      role: "img",
		      "aria-label": t("graphSummary", { posts: swarm.posts.length, span: spanLabel(layout.span) })
		    }, ...parts),
		    (0, import_react3.createElement)("ul", { className: "sb-legend" }, ...legend.map((entry) => (0, import_react3.createElement)(
		      "li",
		      {
		        className: "sb-legendItem",
		        key: entry.key,
		        "data-kind": entry.kind
		      },
		      (0, import_react3.createElement)("span", { className: "sb-legendSwatch", "data-kind": entry.kind, "aria-hidden": "true" }),
		      entry.text
		    )))
		  );
		}
		function footView(now, t) {
		  return (0, import_react3.createElement)("footer", { className: "sb-foot" }, t("updated", { time: clockTime(now) }));
		}

		// src/client/panel.ts
		function SwarmPanel(props) {
		  const t = props.translate;
		  const mainView = props.useSessions(mainViewSessionId);
		  const stored = (0, import_react4.useMemo)(
		    () => mainView === void 0 ? readStoredSessionId(domStorage()) : void 0,
		    [mainView]
		  );
		  const scoped = mainView ?? stored;
		  const [state, setState] = (0, import_react4.useState)({ kind: "loading" });
		  const [attempt, setAttempt] = (0, import_react4.useState)(0);
		  const [tab, setTab] = (0, import_react4.useState)("graph");
		  const [selected, setSelected] = (0, import_react4.useState)(null);
		  const [progressOpen, setProgressOpen] = (0, import_react4.useState)(true);
		  const [postQuery, setPostQuery] = (0, import_react4.useState)("");
		  const [failuresOnly, setFailuresOnly] = (0, import_react4.useState)(false);
		  const [memberQuery, setMemberQuery] = (0, import_react4.useState)("");
		  const [reveal, setReveal] = (0, import_react4.useState)(0);
		  const [graphMode, setGraphMode] = (0, import_react4.useState)("hive");
		  const [hovered, setHovered] = (0, import_react4.useState)(null);
		  const [groupOpen, setGroupOpen] = (0, import_react4.useState)(false);
		  const [stop, setStop] = (0, import_react4.useState)({ kind: "idle" });
		  const [stoppedLine, setStoppedLine] = (0, import_react4.useState)(false);
		  const [seenSeq, setSeenSeq] = (0, import_react4.useState)(null);
		  const [drawn] = (0, import_react4.useState)({
		    posts: null,
		    cards: null
		  });
		  const cadence = (0, import_react4.useMemo)(() => ({ running: 0 }), []);
		  (0, import_react4.useEffect)(() => {
		    if (scoped === void 0) {
		      setState({ kind: "loading" });
		      return;
		    }
		    setState({ kind: "loading" });
		    return startPolling({
		      interval: () => pollInterval(cadence.running),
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
		  const confirmStop = () => {
		    if (scoped === void 0) return;
		    setStop({ kind: "sending" });
		    const controller = new AbortController();
		    void postStop({ sessionId: scoped, signal: controller.signal }).then((outcome) => {
		      if (outcome.kind === "ok") {
		        setState({ kind: "ok", value: outcome.value.snapshot });
		        setStoppedLine(outcome.value.stopped);
		        setStop({ kind: "idle" });
		        return;
		      }
		      if (outcome.kind === "auth") {
		        setState({ kind: "auth" });
		        setStop({ kind: "idle" });
		        return;
		      }
		      setStop({ kind: "failed", message: outcome.message });
		    });
		  };
		  const body = state.kind === "ok" ? state.value : state.kind === "error" ? state.last : void 0;
		  const swarmOf = body?.swarm ?? null;
		  cadence.running = swarmOf?.counts.members.running ?? 0;
		  const newestSeq = swarmOf === null || swarmOf.posts.length === 0 ? null : swarmOf.posts[swarmOf.posts.length - 1].seq;
		  const flashSeq = arrivedSeq(newestSeq, seenSeq);
		  (0, import_react4.useEffect)(() => {
		    if (newestSeq === null || newestSeq === seenSeq) return;
		    setSeenSeq(newestSeq);
		  }, [newestSeq, seenSeq]);
		  const enteringEdges = newEdgePairs(drawn.posts, swarmOf?.posts ?? []);
		  const cardIds = swarmOf === null ? [] : drawnCardIds(swarmOf, groupOpen);
		  const enteringCards = newParticipants(drawn.cards, cardIds);
		  drawn.posts = swarmOf?.posts ?? null;
		  drawn.cards = cardIds;
		  const nodes = [];
		  if (state.kind === "error" && body !== void 0) {
		    nodes.push((0, import_react4.createElement)("p", { className: "sb-banner", key: "banner" }, `${t("errorTitle")}: ${state.message}`));
		  }
		  if (body === void 0) {
		    if (state.kind === "auth") nodes.push(authState(t));
		    else if (state.kind === "error") nodes.push(errorState(state.message, t, retry));
		    else nodes.push(loadingState(t));
		  } else if (body.swarm === null) {
		    nodes.push(emptyState(t));
		  } else {
		    const swarm = body.swarm;
		    const chrome = {
		      t,
		      now: body.generatedAt,
		      selected,
		      select: (name2) => {
		        setSelected((previous) => previous === name2 ? null : name2);
		      },
		      openSession: props.openSession
		    };
		    nodes.push(
		      header(swarm, t, stop, {
		        ask: () => {
		          setStop({ kind: "confirm" });
		        },
		        cancel: () => {
		          setStop({ kind: "idle" });
		        },
		        confirm: confirmStop
		      }),
		      stoppedLine ? (0, import_react4.createElement)("p", { className: "sb-note", key: "stopped" }, t("stoppedLine")) : null,
		      stop.kind === "failed" ? (0, import_react4.createElement)("p", { className: "sb-stopError", key: "stop-error" }, t("stopFailed", { reason: stop.message })) : null,
		      tabs(swarm, tab, setTab, t),
		      body.trim === null ? null : (0, import_react4.createElement)("p", { className: "sb-note", key: "trimmed" }, t("trimmed", {
		        posts: body.trim.droppedPosts,
		        text: body.trim.textChars
		      })),
		      view(swarm, tab, chrome, {
		        progressOpen,
		        toggleProgress: () => {
		          setProgressOpen((open) => !open);
		        },
		        board: {
		          query: postQuery,
		          setQuery: setPostQuery,
		          failuresOnly,
		          toggleFailures: () => {
		            setFailuresOnly((active) => !active);
		          }
		        },
		        members: { query: memberQuery, setQuery: setMemberQuery },
		        graph: {
		          entering: enteringEdges,
		          enteringCards,
		          reveal,
		          setReveal,
		          mode: graphMode,
		          setMode: setGraphMode,
		          hovered,
		          setHovered,
		          groupOpen,
		          toggleGroup: () => {
		            setGroupOpen((open) => !open);
		          },
		          flashSeq
		        }
		      })
		    );
		    if (swarm.unreadable.length > 0) {
		      nodes.push((0, import_react4.createElement)("p", { className: "sb-note", key: "unreadable" }, t("unreadable", { count: swarm.unreadable.length })));
		      for (const branch of swarm.unreadable) {
		        nodes.push((0, import_react4.createElement)(
		          "p",
		          { className: "sb-note", key: `unreadable-${branch.sessionId}` },
		          `${branch.path === void 0 ? branch.sessionId.slice(0, 8) : `@${branch.path}`} \u2014 ${branch.reason}`
		        ));
		      }
		    }
		    nodes.push(footView(body.generatedAt, t));
		  }
		  return (0, import_react4.createElement)("section", {
		    className: "sb-panel",
		    "data-panel": "swarm-board",
		    "aria-label": t("panel")
		  }, ...nodes);
		}
		function view(swarm, tab, chrome, state) {
		  switch (tab) {
		    case "overview":
		      return overviewView(swarm, chrome, state.progressOpen, state.toggleProgress);
		    case "board":
		      return boardView(swarm, chrome, state.board);
		    case "members":
		      return membersView(swarm, chrome, state.members);
		    case "graph":
		      return graphView(swarm, chrome, state.graph, state.graph.entering, state.graph.enteringCards);
		  }
		}
		function header(swarm, t, stop, actions) {
		  const chip = statusChip(swarm);
		  const label = t(chipLabelKey(chip));
		  const title = titleOf(swarm, t);
		  return (0, import_react4.createElement)(
		    "header",
		    { className: "sb-head", key: "head" },
		    (0, import_react4.createElement)("h1", { className: "sb-title", title }, title),
		    (0, import_react4.createElement)(
		      "div",
		      { className: "sb-headActions" },
		      (0, import_react4.createElement)(
		        "span",
		        {
		          className: "sb-liveChip",
		          "data-state": chip,
		          title: label
		        },
		        (0, import_react4.createElement)("span", { className: "sb-liveDot", "data-state": chip, "aria-hidden": "true" }),
		        label
		      ),
		      // A stopped swarm has nothing left to stop, so the action disappears
		      // instead of turning into a disabled control.
		      swarm.status === "closed" ? null : stopControl(stop, actions, t)
		    )
		  );
		}
		function stopControl(stop, actions, t) {
		  if (stop.kind === "confirm") {
		    return (0, import_react4.createElement)(
		      "span",
		      { className: "sb-stopConfirm" },
		      (0, import_react4.createElement)("span", { className: "sb-stopAsk" }, t("stopAsk")),
		      (0, import_react4.createElement)("button", {
		        className: "sb-stopButton",
		        type: "button",
		        "data-tone": "danger",
		        onClick: actions.confirm
		      }, t("stop")),
		      (0, import_react4.createElement)("button", {
		        className: "sb-stopButton",
		        type: "button",
		        onClick: actions.cancel
		      }, t("stopCancel"))
		    );
		  }
		  const sending = stop.kind === "sending";
		  return (0, import_react4.createElement)("button", {
		    className: "sb-stopButton",
		    type: "button",
		    disabled: sending,
		    "aria-busy": sending ? "true" : "false",
		    "data-tone": "quiet",
		    onClick: sending ? void 0 : actions.ask
		  }, sending ? t("stopping") : t("stop"));
		}
		function tabs(swarm, tab, setTab, t) {
		  const entries = [
		    { tab: "overview", label: t("tabOverview") },
		    { tab: "board", label: t("tabBoard"), count: swarm.counts.posts },
		    { tab: "members", label: t("tabMembers"), count: swarm.counts.members.total },
		    { tab: "graph", label: t("tabGraph") }
		  ];
		  return (0, import_react4.createElement)(
		    "nav",
		    { className: "sb-tabs", role: "tablist", key: "tabs" },
		    ...entries.map((entry) => (0, import_react4.createElement)(
		      "button",
		      {
		        className: "sb-tab",
		        type: "button",
		        role: "tab",
		        key: entry.tab,
		        "data-tab": entry.tab,
		        "data-active": entry.tab === tab ? "true" : void 0,
		        "aria-selected": entry.tab === tab ? "true" : "false",
		        onClick: () => {
		          setTab(entry.tab);
		        }
		      },
		      (0, import_react4.createElement)("span", { className: "sb-tabLabel" }, entry.label),
		      entry.count === void 0 ? null : (0, import_react4.createElement)("span", { className: "sb-tabCount" }, String(entry.count))
		    ))
		  );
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
		  return (0, import_react4.createElement)(
		    "div",
		    { className: "sb-loading", key: "loading" },
		    (0, import_react4.createElement)("p", { className: "sb-muted" }, t("loading")),
		    (0, import_react4.createElement)("div", { className: "sb-skeleton", "data-width": "wide" }),
		    (0, import_react4.createElement)("div", { className: "sb-skeleton", "data-width": "narrow" }),
		    (0, import_react4.createElement)("div", { className: "sb-skeleton" })
		  );
		}
		function authState(t) {
		  return (0, import_react4.createElement)(
		    "div",
		    { className: "sb-emptyState", key: "auth" },
		    (0, import_react4.createElement)("h1", { className: "sb-title" }, t("authTitle")),
		    (0, import_react4.createElement)("p", { className: "sb-goalText" }, t("authBody"))
		  );
		}
		function errorState(message, t, retry) {
		  return (0, import_react4.createElement)(
		    "div",
		    { className: "sb-emptyState", key: "error" },
		    (0, import_react4.createElement)("h1", { className: "sb-title" }, t("errorTitle")),
		    (0, import_react4.createElement)("p", { className: "sb-goalText" }, message),
		    (0, import_react4.createElement)("button", { className: "sb-button", type: "button", onClick: retry }, t("retry"))
		  );
		}
		function emptyState(t) {
		  return (0, import_react4.createElement)(
		    "div",
		    { className: "sb-emptyState", key: "empty" },
		    (0, import_react4.createElement)("h1", { className: "sb-title" }, t("emptyTitle")),
		    (0, import_react4.createElement)("p", { className: "sb-goalText" }, t("emptyBody", { command: "/swarm <task>" }))
		  );
		}

		// src/client/styles.ts
		var STYLE_ID = "dsh-swarm-board-style";
		var CSS = `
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
		  overflow-x: auto;
		  overflow-y: hidden;
		  padding-bottom: 4px;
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
		    inject: () => ({
		      translate: t,
		      // Resolved when the action runs, not when the panel registers: the shell
		      // provides its navigation service on its own schedule.
		      openSession: (sessionId) => {
		        const workspace = ctx.get("uiWorkspace");
		        workspace?.openSession?.(sessionId);
		      }
		    })
		  }, SwarmPanel));
		}

		return module.exports
	}
})
