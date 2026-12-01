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
		function nodeSubtitle(input, t) {
		  if (input.swarm.status === "closed") return t("statusClosed");
		  if (input.member === void 0) return t(hubActivityKey(input.coordinator.activity));
		  return currentLine(input.member.current, input.now, t) ?? (input.member.state === "running" ? t("stateRunning") : t("stateWaiting"));
		}
		function hubActivityDetail(activity, t) {
		  return t(activityKeyOf(activity));
		}
		function hubActivityKey(activity) {
		  if (activity === "running") return "activityRunning";
		  if (activity === "inactive") return "activityInactive";
		  return "hubActivityUnknown";
		}
		function activityKeyOf(activity) {
		  switch (activity) {
		    case "running":
		      return "activityRunning";
		    case "inactive":
		      return "activityInactive";
		    case "unknown":
		      return "activityUnknown";
		  }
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
		  for (let row = 0; row < AVATAR_GRID; row += 1) {
		    for (let column = 0; column < HALF; column += 1) {
		      if ((next() & 7) <= 2) continue;
		      cells[row * AVATAR_GRID + column] = true;
		      cells[row * AVATAR_GRID + (AVATAR_GRID - 1 - column)] = true;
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
		    const row = Math.floor(index / AVATAR_GRID);
		    const column = index % AVATAR_GRID;
		    const mirror = row * AVATAR_GRID + (AVATAR_GRID - 1 - column);
		    cells[index] = false;
		    cells[mirror] = false;
		    filled = countCells(cells);
		  }
		  for (let row = 0; row < AVATAR_GRID && filled < MIN_CELLS; row += 1) {
		    const index = row * AVATAR_GRID + 2;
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
		    const row = Math.floor(index / AVATAR_GRID);
		    const column = index % AVATAR_GRID;
		    rects.push((0, import_react2.createElement)("rect", {
		      key: `${String(row)}-${String(column)}`,
		      x: column,
		      y: row,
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

		// src/client/hive.ts
		var HIVE_WIDTH = 640;
		var HIVE_HEIGHT = 400;
		var HIVE_CENTER_Y = 200;
		var HIVE_NODE_RADIUS = 26;
		var HIVE_COORDINATOR_RADIUS = 44;
		var HUB_AVATAR_SIZE = 22;
		var HUB_AVATAR_Y = -18;
		var HUB_NAME_Y = 9;
		var HUB_SUBTITLE_Y = 22;
		var HUB_NAME_CHARS = 13;
		var HUB_CAPTION_CHARS = 12;
		var HIVE_MIN_RING = 114;
		var HIVE_RING_STEP = 4;
		var HIVE_MAX_RING_RADIUS = 126;
		var GROUP_ID = "__waiting";
		var GROUP_MIN = 3;
		var CAPTION_RIM = 6;
		var CAPTION_GAP = 6;
		var CAPTION_TEXT_TOP = 14;
		var CAPTION_TEXT_BOTTOM = 3;
		var CAPTION_LINE = 13;
		function captionBands(side, radius) {
		  if (side === "inside") {
		    return {
		      title: { top: HUB_NAME_Y - CAPTION_TEXT_TOP, bottom: HUB_NAME_Y + CAPTION_TEXT_BOTTOM },
		      subtitle: { top: HUB_SUBTITLE_Y - CAPTION_TEXT_TOP, bottom: HUB_SUBTITLE_Y + CAPTION_TEXT_BOTTOM },
		      name: HUB_NAME_Y,
		      subtitleBaseline: HUB_SUBTITLE_Y
		    };
		  }
		  const edge = radius + CAPTION_RIM + CAPTION_GAP;
		  const height = CAPTION_TEXT_TOP + CAPTION_TEXT_BOTTOM;
		  if (side === "above") {
		    const subtitleBottom = -edge;
		    const subtitleBaseline2 = subtitleBottom - CAPTION_TEXT_BOTTOM;
		    const titleBaseline = subtitleBaseline2 - CAPTION_LINE;
		    return {
		      title: { top: titleBaseline - CAPTION_TEXT_TOP, bottom: titleBaseline + CAPTION_TEXT_BOTTOM },
		      subtitle: { top: subtitleBottom - height, bottom: subtitleBottom },
		      name: titleBaseline,
		      subtitleBaseline: subtitleBaseline2
		    };
		  }
		  const titleTop = edge;
		  const name2 = titleTop + CAPTION_TEXT_TOP;
		  const subtitleBaseline = name2 + CAPTION_LINE;
		  return {
		    title: { top: titleTop, bottom: titleTop + height },
		    subtitle: { top: subtitleBaseline - CAPTION_TEXT_TOP, bottom: subtitleBaseline + CAPTION_TEXT_BOTTOM },
		    name: name2,
		    subtitleBaseline
		  };
		}
		function round(value) {
		  return Math.round(value * 10) / 10;
		}
		function edgeWidth(count) {
		  if (count >= 4) return 2.5;
		  if (count >= 2) return 2;
		  return 1.5;
		}
		var EDGE_OPACITY = 0.8;
		var EDGE_OPACITY_FAILED = 0.9;
		var EDGE_OPACITY_WAITING = 0.35;
		function edgeStyle(input) {
		  const width = edgeWidth(input.count);
		  const dash = input.waiting ? "waiting" : "none";
		  if (input.failed) return { tone: "warn", width, opacity: EDGE_OPACITY_FAILED, dash, animated: input.newest };
		  if (input.waiting) return { tone: "grey", width, opacity: EDGE_OPACITY_WAITING, dash, animated: input.newest };
		  const tone = input.direction === "out" ? "accent" : input.direction === "in" ? "back" : "peer";
		  return { tone, width, opacity: EDGE_OPACITY, dash, animated: input.newest };
		}
		function captionBaselines(side, radius) {
		  const bands = captionBands(side, radius);
		  return { name: bands.name, subtitle: bands.subtitleBaseline };
		}
		function captionBoxes(node) {
		  const bands = captionBands(node.labelSide, node.radius);
		  const line = (chars, band) => {
		    const width = Math.max(36, chars * CHAR_WIDTH);
		    const anchorX = node.x + node.captionX;
		    const x1 = node.captionAnchor === "middle" ? anchorX - width / 2 : node.captionAnchor === "start" ? anchorX : anchorX - width;
		    return { x1, y1: node.y + band.top, x2: x1 + width, y2: node.y + band.bottom };
		  };
		  const title = node.kind === "group" ? 9 : node.name.length + 1;
		  const boxes = [line(Math.min(title, node.nameChars), bands.title)];
		  if (node.labelChars > 0) boxes.push(line(node.labelChars, bands.subtitle));
		  return boxes;
		}
		function hiveLayout(input) {
		  const width = input.width ?? HIVE_WIDTH;
		  const height = input.height ?? HIVE_HEIGHT;
		  const centerX = width / 2;
		  const centerY = HIVE_CENTER_Y * (height / HIVE_HEIGHT);
		  const live = input.members.filter((member) => member.state !== "killed");
		  const waiting = live.filter((member) => member.posts.count === 0 && member.state !== "running");
		  const grouped = input.expanded === true || waiting.length < GROUP_MIN ? [] : waiting;
		  const groupedIds = new Set(grouped.map((member) => member.name));
		  const ringed = live.filter((member) => !groupedIds.has(member.name));
		  const group = grouped.length === 0 ? null : {
		    members: grouped,
		    size: grouped.length,
		    roles: roleCounts(grouped)
		  };
		  const slots = ringed.length + (group === null ? 0 : 1);
		  const ring = Math.min(
		    HIVE_MIN_RING + Math.max(slots - 1, 0) * HIVE_RING_STEP,
		    HIVE_MAX_RING_RADIUS
		  );
		  const coordinator = {
		    id: input.coordinator.name,
		    kind: "coordinator",
		    name: input.coordinator.name,
		    state: input.coordinator.activity === "running" ? "running" : "waiting",
		    posts: input.coordinator.posts.count,
		    x: round(centerX),
		    y: round(centerY),
		    radius: HIVE_COORDINATOR_RADIUS,
		    avatarSize: HUB_AVATAR_SIZE,
		    role: null,
		    member: null,
		    group: null
		  };
		  const nodes = [coordinator];
		  const angleOf = (index) => -Math.PI / 2 + index * 2 * Math.PI / Math.max(slots, 1);
		  ringed.forEach((member, index) => {
		    const angle = angleOf(index);
		    nodes.push({
		      id: member.name,
		      kind: "member",
		      name: member.name,
		      state: member.state === "running" ? "running" : "waiting",
		      posts: member.posts.count,
		      x: round(centerX + ring * Math.cos(angle)),
		      y: round(centerY + ring * Math.sin(angle)),
		      radius: HIVE_NODE_RADIUS,
		      avatarSize: 28,
		      role: member.role,
		      member,
		      group: null
		    });
		  });
		  if (group !== null) {
		    const angle = angleOf(ringed.length);
		    nodes.push({
		      id: GROUP_ID,
		      kind: "group",
		      name: GROUP_ID,
		      state: "waiting",
		      posts: 0,
		      x: round(centerX + ring * Math.cos(angle)),
		      y: round(centerY + ring * Math.sin(angle)),
		      radius: HIVE_NODE_RADIUS,
		      avatarSize: 28,
		      role: null,
		      member: null,
		      group
		    });
		  }
		  const byId = new Map(nodes.map((node) => [node.id, node]));
		  const pairs = aggregate(input.posts, nodes, groupedIds);
		  const curves = /* @__PURE__ */ new Map();
		  for (const [key, pair] of pairs) {
		    const from = byId.get(pair.from);
		    const to = byId.get(pair.to);
		    if (from === void 0 || to === void 0) continue;
		    const direction = pair.from === coordinator.id ? "out" : pair.to === coordinator.id ? "in" : "peer";
		    curves.set(key, curveBetween(
		      from,
		      to,
		      pair.from <= pair.to ? 1 : -1,
		      direction === "peer" ? { x: centerX, y: centerY } : void 0
		    ));
		  }
		  const edgeSamples = [...curves.values()].flatMap((curve) => sampleCurve(curve));
		  const placementOf = /* @__PURE__ */ new Map();
		  for (const node of nodes) {
		    if (node.kind === "coordinator") {
		      placementOf.set(node.id, { labelSide: "inside", labelChars: HUB_CAPTION_CHARS, captionX: 0, captionAnchor: "middle" });
		      continue;
		    }
		    placementOf.set(node.id, chooseCaption(node, nodes, placementOf, edgeSamples, width, centerX, centerY));
		  }
		  const withPlacement = nodes.map((node) => {
		    const placement = placementOf.get(node.id) ?? {
		      labelSide: "below",
		      labelChars: 0,
		      captionX: 0,
		      captionAnchor: "middle"
		    };
		    const placed = { ...node, ...placement };
		    return {
		      ...placed,
		      nameChars: node.kind === "coordinator" ? HUB_NAME_CHARS : SUBTITLE_MAX_CHARS,
		      badge: badgeAt(placed, centerX, centerY)
		    };
		  });
		  const byPlaced = new Map(withPlacement.map((node) => [node.id, node]));
		  const edges = [];
		  let newestSeq = null;
		  for (const post of input.posts) {
		    if (post.notice) continue;
		    if (newestSeq === null || post.seq > newestSeq) newestSeq = post.seq;
		  }
		  const newestKey = pickNewestEdge(input.posts, newestSeq, pairs, groupedIds);
		  for (const [key, pair] of pairs) {
		    const from = byPlaced.get(pair.from);
		    const to = byPlaced.get(pair.to);
		    if (from === void 0 || to === void 0) continue;
		    const geometry = curves.get(key);
		    if (geometry === void 0) continue;
		    const direction = pair.from === coordinator.id ? "out" : pair.to === coordinator.id ? "in" : "peer";
		    const isNewest = key === newestKey;
		    const label = isNewest && (direction !== "peer" || geometry.length >= EDGE_LABEL_MIN_LENGTH) ? edgeLabelAt(geometry, centerX, centerY) : null;
		    const waiting2 = pair.count === 0;
		    const newest = isNewest;
		    const style = edgeStyle({ direction, failed: pair.reason !== null, waiting: waiting2, count: pair.count, newest });
		    edges.push({
		      id: `${pair.from}->${pair.to}`,
		      from: pair.from,
		      to: pair.to,
		      direction,
		      count: pair.count,
		      width: style.width,
		      style,
		      length: geometry.length,
		      path: geometry.path,
		      newest,
		      seq: pair.newestSeq,
		      failed: pair.reason !== null,
		      reason: pair.reason,
		      waiting: waiting2,
		      labelX: label?.x ?? null,
		      labelY: label?.y ?? null
		    });
		  }
		  const span = input.posts.length === 0 ? 0 : (input.posts[input.posts.length - 1]?.time ?? 0) - (input.posts[0]?.time ?? 0);
		  return {
		    width,
		    height,
		    centerX: round(centerX),
		    centerY: round(centerY),
		    ring,
		    members: live.length,
		    grouped: grouped.length,
		    group,
		    nodes: withPlacement,
		    edges,
		    newestSeq,
		    span: Math.max(0, span)
		  };
		}
		var SUBTITLE_MAX_CHARS = 18;
		var CHAR_WIDTH = 5.8;
		var BADGE_GAP = 10;
		function badgeAt(node, centerX, centerY) {
		  if (node.kind === "coordinator") {
		    return { x: round(node.radius * 0.55), y: round(-node.radius * 0.55) };
		  }
		  const outward = Math.atan2(node.y - centerY, node.x - centerX);
		  const wanted = node.labelSide === "above" ? 1 : -1;
		  const candidates = [outward + Math.PI / 2, outward - Math.PI / 2];
		  const angle = candidates.find((candidate) => Math.sign(round(Math.sin(candidate) * 10)) === wanted) ?? candidates[0];
		  const distance = node.radius + BADGE_GAP;
		  return {
		    x: round(Math.cos(angle) * distance),
		    y: round(Math.sin(angle) * distance)
		  };
		}
		function captionBand(node) {
		  const bands = captionBands(node.labelSide, node.radius);
		  return {
		    top: Math.min(bands.title.top, bands.subtitle.top),
		    bottom: Math.max(bands.title.bottom, bands.subtitle.bottom)
		  };
		}
		function sampleCurve(curve, steps = 24) {
		  const points = [];
		  for (let step = 0; step <= steps; step += 1) {
		    const t = step / steps;
		    const u = 1 - t;
		    points.push({
		      x: u * u * curve.start.x + 2 * u * t * curve.control.x + t * t * curve.end.x,
		      y: u * u * curve.start.y + 2 * u * t * curve.control.y + t * t * curve.end.y
		    });
		  }
		  return points;
		}
		var CAPTION_NARROW_CHARS = 8;
		function chooseCaption(node, nodes, chosen, edgeSamples, width, centerX, centerY) {
		  const outward = node.y < centerY ? "above" : "below";
		  const other = outward === "above" ? "below" : "above";
		  const measured = nodes.map((entry) => ({
		    ...entry,
		    labelSide: chosen.get(entry.id)?.labelSide ?? (entry.kind === "coordinator" ? "inside" : entry.y < centerY ? "above" : "below")
		  }));
		  const onSide = Math.abs(node.y - centerY) <= node.radius + 2;
		  const candidates = [];
		  if (onSide) {
		    const right = node.x >= centerX;
		    const offset = (right ? 1 : -1) * (node.radius + CAPTION_RIM + CAPTION_GAP);
		    const anchorX = node.x + offset;
		    const room = right ? width - 6 - anchorX : anchorX - 6;
		    const chars = Math.min(SUBTITLE_MAX_CHARS, Math.floor(room / CHAR_WIDTH));
		    if (chars >= 6) {
		      candidates.push({ labelSide: outward, labelChars: chars, captionX: offset, captionAnchor: right ? "start" : "end" });
		    }
		  }
		  candidates.push({ labelSide: outward, labelChars: labelCharsFor({ ...node, labelSide: outward }, measured), captionX: 0, captionAnchor: "middle" });
		  candidates.push({ labelSide: other, labelChars: labelCharsFor({ ...node, labelSide: other }, measured), captionX: 0, captionAnchor: "middle" });
		  const fits = (candidate) => {
		    const placed = {
		      ...node,
		      ...candidate,
		      nameChars: Math.min(SUBTITLE_MAX_CHARS, candidate.labelChars),
		      badge: { x: 0, y: 0 }
		    };
		    const boxes = captionBoxes(placed);
		    const inside = boxes.every((box) => box.x1 >= 4 && box.x2 <= width - 4 && box.y1 >= 0 && box.y2 <= HIVE_HEIGHT);
		    const clearEdges = boxes.every((box) => !edgeSamples.some((point) => pointHits(box, point)));
		    const clearCircles = boxes.every((box) => nodes.every((entry) => entry.id === node.id ? !boxHitsOwnCircle(box, node) : !circleHits(box, entry)));
		    return inside && clearEdges && clearCircles;
		  };
		  for (const candidate of candidates) {
		    if (candidate.labelChars === 0) continue;
		    if (fits(candidate)) return candidate;
		  }
		  for (const candidate of candidates) {
		    if (candidate.labelChars === 0) continue;
		    const short = { ...candidate, labelChars: Math.min(candidate.labelChars, CAPTION_NARROW_CHARS) };
		    if (fits(short)) return short;
		  }
		  return { labelSide: outward, labelChars: 0, captionX: 0, captionAnchor: "middle" };
		}
		function boxHitsOwnCircle(box, node) {
		  const nearestX = Math.min(Math.max(node.x, box.x1), box.x2);
		  const nearestY = Math.min(Math.max(node.y, box.y1), box.y2);
		  return Math.hypot(node.x - nearestX, node.y - nearestY) < node.radius + CAPTION_RIM + CAPTION_GAP;
		}
		function circleHits(box, node) {
		  const nearestX = Math.min(Math.max(node.x, box.x1), box.x2);
		  const nearestY = Math.min(Math.max(node.y, box.y1), box.y2);
		  return Math.hypot(node.x - nearestX, node.y - nearestY) < node.radius + CAPTION_RIM + CAPTION_GAP;
		}
		function pointHits(box, point, margin = 4) {
		  return point.x >= box.x1 - margin && point.x <= box.x2 + margin && point.y >= box.y1 - margin && point.y <= box.y2 + margin;
		}
		function labelCharsFor(node, others) {
		  const band = captionBand(node);
		  const bandTop = band.top;
		  const bandBottom = band.bottom;
		  let half = Number.POSITIVE_INFINITY;
		  for (const other of others) {
		    if (other.id === node.id) continue;
		    const dy = other.y - node.y;
		    const radius = other.radius + CAPTION_RIM + CAPTION_GAP;
		    const otherBand = captionBand(other);
		    const bandOverlap = !(other.y + otherBand.bottom < node.y + bandTop || other.y + otherBand.top > node.y + bandBottom);
		    if (bandOverlap) half = Math.min(half, Math.abs(other.x - node.x) / 2 - 3);
		    if (dy + radius < bandTop || dy - radius > bandBottom) continue;
		    const gap = dy < bandTop ? bandTop - dy : dy - bandBottom;
		    const reach = Math.sqrt(Math.max(0, radius * radius - gap * gap));
		    half = Math.min(half, Math.abs(other.x - node.x) - reach);
		  }
		  const budget = half === Number.POSITIVE_INFINITY ? SUBTITLE_MAX_CHARS : Math.floor(half * 2 / CHAR_WIDTH);
		  if (budget < 6) return 0;
		  return Math.min(SUBTITLE_MAX_CHARS, budget);
		}
		function pickNewestEdge(posts, newestSeq, pairs, groupedIds) {
		  if (newestSeq === null) return null;
		  const endpoint = (name2) => groupedIds.has(name2) ? GROUP_ID : name2;
		  for (const post of posts) {
		    if (post.notice || post.seq !== newestSeq) continue;
		    const from = endpoint(post.from);
		    for (const recipient of post.to) {
		      const key = `${from}->${endpoint(recipient)}`;
		      if (pairs.has(key)) return key;
		    }
		  }
		  for (const [key, pair] of pairs) {
		    if (pair.newestSeq === newestSeq) return key;
		  }
		  return null;
		}
		var EDGE_LABEL_GAP = 20;
		var EDGE_LABEL_MIN_LENGTH = 70;
		function edgeLabelAt(curve, centerX, centerY) {
		  const at = (sign2) => Math.hypot(
		    curve.labelX + curve.normalX * EDGE_LABEL_GAP * sign2 - centerX,
		    curve.labelY + curve.normalY * EDGE_LABEL_GAP * sign2 - centerY
		  );
		  const sign = at(1) >= at(-1) ? 1 : -1;
		  let x = curve.labelX + curve.normalX * EDGE_LABEL_GAP * sign;
		  let y = curve.labelY + curve.normalY * EDGE_LABEL_GAP * sign;
		  for (let step = 0; step < 3 && Math.hypot(x - centerX, y - centerY) < 82; step += 1) {
		    const nextX = x + curve.normalX * EDGE_LABEL_GAP * sign;
		    const nextY = y + curve.normalY * EDGE_LABEL_GAP * sign;
		    if (Math.hypot(nextX - centerX, nextY - centerY) <= Math.hypot(x - centerX, y - centerY)) break;
		    x = nextX;
		    y = nextY;
		  }
		  return { x: round(x), y: round(y) };
		}
		var HUB_EDGE_CLEARANCE = HIVE_COORDINATOR_RADIUS + 14;
		function bendBetween(startX, startY, endX, endY, length, side, hub) {
		  if (hub === void 0) return Math.min(46, length * 0.16) * side;
		  const ux = (endX - startX) / length;
		  const uy = (endY - startY) / length;
		  const midX = (startX + endX) / 2;
		  const midY = (startY + endY) / 2;
		  const away = (midX - hub.x) * -uy + (midY - hub.y) * ux >= 0 ? 1 : -1;
		  const distance = Math.hypot(midX - hub.x, midY - hub.y);
		  const needed = Math.max(2 * (HUB_EDGE_CLEARANCE - distance), 0);
		  return Math.min(160, Math.max(length * 0.36, needed)) * away;
		}
		function roleCounts(members) {
		  const counts = /* @__PURE__ */ new Map();
		  for (const member of members) counts.set(member.role, (counts.get(member.role) ?? 0) + 1);
		  return [...counts.entries()].map(([role, count]) => ({ role, count })).sort((left, right) => right.count - left.count || left.role.localeCompare(right.role));
		}
		function aggregate(posts, nodes, groupedIds) {
		  const known = new Set(nodes.map((node) => node.id));
		  const endpoint = (name2) => groupedIds.has(name2) ? GROUP_ID : name2;
		  const pairs = /* @__PURE__ */ new Map();
		  for (const post of posts) {
		    const sender = endpoint(post.from);
		    if (post.notice === true || !known.has(sender)) continue;
		    for (const recipient of post.to) {
		      const target = endpoint(recipient);
		      if (target === sender || !known.has(target)) continue;
		      const key = `${sender}->${target}`;
		      const failure = post.delivery.find((entry) => entry.name === recipient && entry.outcome === "failed");
		      const reason = failure === void 0 ? void 0 : failure.code === void 0 ? failure.reason ?? "failed" : `${failure.code}: ${failure.reason ?? "failed"}`;
		      const current = pairs.get(key);
		      if (current === void 0) {
		        pairs.set(key, { from: sender, to: target, count: 1, newestSeq: post.seq, reason: reason ?? null });
		        continue;
		      }
		      pairs.set(key, {
		        from: current.from,
		        to: current.to,
		        count: current.count + 1,
		        newestSeq: Math.max(current.newestSeq ?? post.seq, post.seq),
		        // Keep the newest failure's reason: a later delivered post does not
		        // erase an earlier failure, but a later failure is the current one.
		        reason: reason ?? current.reason
		      });
		    }
		  }
		  return pairs;
		}
		function curveBetween(from, to, side, hub) {
		  const dx = to.x - from.x;
		  const dy = to.y - from.y;
		  const length = Math.hypot(dx, dy);
		  if (length === 0) {
		    return {
		      path: `M ${String(from.x)} ${String(from.y)}`,
		      start: { x: from.x, y: from.y },
		      control: { x: from.x, y: from.y },
		      end: { x: to.x, y: to.y },
		      labelX: from.x,
		      labelY: from.y,
		      length: 0,
		      normalX: 0,
		      normalY: -1,
		      bulge: 0
		    };
		  }
		  const ux = dx / length;
		  const uy = dy / length;
		  const startX = from.x + ux * (from.radius + 4);
		  const startY = from.y + uy * (from.radius + 4);
		  const endX = to.x - ux * (to.radius + 4);
		  const endY = to.y - uy * (to.radius + 4);
		  const bend = bendBetween(startX, startY, endX, endY, length, side, hub);
		  const controlX = (startX + endX) / 2 - uy * bend;
		  const controlY = (startY + endY) / 2 + ux * bend;
		  return {
		    path: `M ${String(round(startX))} ${String(round(startY))} Q ${String(round(controlX))} ${String(round(controlY))} ${String(round(endX))} ${String(round(endY))}`,
		    start: { x: startX, y: startY },
		    control: { x: controlX, y: controlY },
		    end: { x: endX, y: endY },
		    // Quadratic midpoint: the point at t = 0.5.
		    labelX: (startX + 2 * controlX + endX) / 4,
		    labelY: (startY + 2 * controlY + endY) / 4,
		    length: Math.hypot(endX - startX, endY - startY),
		    normalX: -uy,
		    normalY: ux,
		    bulge: bend
		  };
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
		  const row = (member) => (0, import_react3.createElement)(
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
		    (0, import_react3.createElement)("ul", { className: "sb-memberList" }, ...members.map(row))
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
		function graphView(swarm, chrome, state, enteringEdges = /* @__PURE__ */ new Set()) {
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
		    state.mode === "hive" ? hiveBody(swarm, chrome, state, enteringEdges) : timelineBody(swarm, chrome, state)
		  );
		}
		function boardSpan(posts) {
		  if (posts.length < 2) return 0;
		  return Math.max(0, posts[posts.length - 1].time - posts[0].time);
		}
		function hiveBody(swarm, chrome, state, enteringEdges) {
		  const { t } = chrome;
		  const graph = hiveLayout({
		    coordinator: swarm.coordinator,
		    members: swarm.members,
		    posts: swarm.posts,
		    expanded: state.groupOpen
		  });
		  const selected = chrome.selected === null ? void 0 : graph.nodes.find((node) => node.kind === "member" && node.id === chrome.selected)?.member ?? void 0;
		  const dimmed = (edge) => {
		    if (state.hovered === null) return false;
		    if (state.hovered === edge.id) return false;
		    return state.hovered !== edge.from && state.hovered !== edge.to;
		  };
		  const legend = [
		    { key: "posted", text: t("graphLegendDone"), kind: "done" },
		    { key: "failed", text: t("graphLegendFailed"), kind: "failed" },
		    { key: "waiting", text: t("graphLegendWaiting"), kind: "waiting" }
		  ];
		  const ticker = tickerLine(swarm, chrome.now, t);
		  const waitingCount = swarm.members.filter((member) => member.state !== "killed" && member.state !== "running" && member.posts.count === 0).length;
		  const canCollapse = state.groupOpen && waitingCount >= GROUP_MIN;
		  return (0, import_react3.createElement)(
		    "div",
		    { className: "sb-hiveBody" },
		    graph.members === 0 ? (0, import_react3.createElement)("p", { className: "sb-note" }, t("hiveEmptyMembers")) : null,
		    swarm.posts.length === 0 ? (0, import_react3.createElement)("p", { className: "sb-note" }, t("hiveEmptyPosts")) : null,
		    (0, import_react3.createElement)(
		      "svg",
		      {
		        className: "sb-hive",
		        viewBox: `0 0 ${String(HIVE_WIDTH)} ${String(HIVE_HEIGHT)}`,
		        role: "group",
		        "aria-label": t("hiveLabel"),
		        preserveAspectRatio: "xMidYMid meet"
		      },
		      ...graph.edges.map((edge) => hiveEdge(edge, dimmed(edge), state, enteringEdges.has(edge.id))),
		      ...graph.nodes.map((node) => hiveNode(node, swarm, chrome, state, selected?.name))
		    ),
		    // One line that changes even when the geometry does not.
		    (0, import_react3.createElement)("p", { className: "sb-ticker", "data-kind": ticker.kind }, ticker.text),
		    canCollapse ? (0, import_react3.createElement)("button", {
		      className: "sb-button sb-hiveCollapse",
		      type: "button",
		      onClick: state.toggleGroup
		    }, t("hiveGroupCollapse")) : null,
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
		    selected === void 0 ? null : selectionCard(selected, chrome)
		  );
		}
		function hiveEdge(edge, dim, state, enters) {
		  return (0, import_react3.createElement)(
		    "g",
		    {
		      key: `edge-${edge.id}`,
		      className: "sb-hiveEdgeGroup",
		      "data-edge": edge.id,
		      // Only a pair that is new in this payload draws in; a settled edge must not
		      // replay the entrance on every poll.
		      "data-enter": enters ? "true" : void 0,
		      "data-dim": dim ? "true" : void 0,
		      "data-flash": state.flashSeq !== null && edge.seq === state.flashSeq ? "true" : void 0,
		      tabIndex: 0,
		      role: "img",
		      "aria-label": edgeAria(edge),
		      onMouseEnter: () => {
		        state.setHovered(edge.id);
		      },
		      onMouseLeave: () => {
		        state.setHovered(null);
		      },
		      onFocus: () => {
		        state.setHovered(edge.id);
		      },
		      onBlur: () => {
		        state.setHovered(null);
		      }
		    },
		    (0, import_react3.createElement)("path", { className: "sb-hiveEdgeHit", d: edge.path }),
		    (0, import_react3.createElement)("path", {
		      className: "sb-hiveEdge",
		      // The paint contract decides tone, width, opacity and dash; the stylesheet
		      // only maps a tone to a theme token.
		      "data-tone": edge.style.tone,
		      "data-dash": edge.style.dash,
		      "data-animated": edge.style.animated ? "true" : void 0,
		      d: edge.path,
		      "stroke-width": edge.style.width,
		      fill: "none",
		      // The drawn length feeds the draw-in animation, and the opacity is the
		      // contract's number rather than a stylesheet guess.
		      style: { opacity: edge.style.opacity, "--sb-edge-len": `${String(edge.length)}px` }
		    }, edge.reason === null ? null : (0, import_react3.createElement)("title", null, edge.reason)),
		    edge.newest && edge.labelX !== null && edge.labelY !== null ? (0, import_react3.createElement)("text", {
		      className: "sb-hiveSeq",
		      x: edge.labelX,
		      y: edge.labelY,
		      "text-anchor": "middle",
		      "dominant-baseline": "middle"
		    }, `#${String(edge.seq ?? "")}`) : null
		  );
		}
		function edgeAria(edge) {
		  return `@${edge.from} -> @${edge.to}: ${String(edge.count)}`;
		}
		function hiveNode(node, swarm, chrome, state, selected) {
		  const { t } = chrome;
		  const member = node.member;
		  const group = node.group;
		  const posts = t(node.posts === 1 ? "postsOne" : "posts", { count: node.posts });
		  const band = captionBaselines(node.labelSide, node.radius);
		  const subtitle = clipLine(group !== null ? groupSubtitle(group.roles, group.size, t) : nodeSubtitle({ member: member ?? void 0, coordinator: swarm.coordinator, swarm, now: chrome.now }, t), node.labelChars);
		  const title = group === null ? `@${node.name}` : t("hiveGroupTitle", { count: group.size });
		  const label = group !== null ? t("hiveGroupLabel", { count: group.size, roles: groupRoles(group.roles, t) }) : member === null ? t("hiveCoordinatorLabel", { name: node.name, posts }) : t("hiveNodeLabel", { name: node.name, role: t(memberRoleKey(member.role)), posts });
		  const interactive = member !== null || group !== null;
		  const activate = () => {
		    if (group !== null) state.toggleGroup();
		    else if (member !== null) chrome.select(node.id);
		  };
		  return (0, import_react3.createElement)(
		    "g",
		    {
		      key: `node-${node.id}`,
		      className: "sb-hiveNode",
		      "data-node": node.id,
		      "data-kind": node.kind,
		      "data-state": node.state,
		      "data-selected": selected === node.id ? "true" : void 0,
		      "data-group": group === null ? void 0 : state.groupOpen ? "open" : "closed",
		      transform: `translate(${String(node.x)} ${String(node.y)})`,
		      tabIndex: interactive ? 0 : -1,
		      role: interactive ? "button" : "img",
		      "aria-label": label,
		      "aria-pressed": member === null ? void 0 : selected === node.id,
		      "aria-expanded": group === null ? void 0 : state.groupOpen,
		      // The caption inside the hub's circle is a word; the tooltip keeps the whole
		      // statement, including the full activity phrase.
		      title: node.kind === "coordinator" && swarm.status !== "closed" ? `${title} \xB7 ${hubActivityDetail(swarm.coordinator.activity, t)}` : `${title} \xB7 ${subtitle}`,
		      onMouseEnter: () => {
		        state.setHovered(node.id);
		      },
		      onMouseLeave: () => {
		        state.setHovered(null);
		      },
		      onFocus: () => {
		        state.setHovered(node.id);
		      },
		      onBlur: () => {
		        state.setHovered(null);
		      },
		      onClick: interactive ? activate : void 0,
		      onKeyDown: interactive ? (event) => {
		        if (event.key !== "Enter" && event.key !== " ") return;
		        event.preventDefault?.();
		        activate();
		      } : void 0
		    },
		    // The body carries the entrance animation, so the group's own translate
		    // attribute is never overridden by a CSS transform.
		    (0, import_react3.createElement)(
		      "g",
		      { className: "sb-hiveNodeBody" },
		      (0, import_react3.createElement)("circle", { className: "sb-hiveRing", r: node.radius + 5 }),
		      (0, import_react3.createElement)("circle", { className: "sb-hiveDisc", r: node.radius }),
		      group === null ? (0, import_react3.createElement)("g", {
		        className: "sb-hiveAvatar",
		        // The hub's avatar owns the top band of its disc; a ring node's avatar
		        // fills the middle of its circle.
		        transform: node.labelSide === "inside" ? `translate(${String(-node.avatarSize / 2)} ${String(HUB_AVATAR_Y - node.avatarSize / 2)})` : `translate(${String(-node.avatarSize / 2)} ${String(-node.avatarSize / 2)})`
		      }, avatar(node.name, { size: node.avatarSize, large: node.kind === "coordinator" })) : (0, import_react3.createElement)("path", {
		        className: "sb-hiveGroupGlyph",
		        d: "M -6 -3 L 0 3 L 6 -3",
		        fill: "none",
		        "stroke-width": 2,
		        "stroke-linecap": "round",
		        "stroke-linejoin": "round"
		      }),
		      // The layout decided which side the caption hangs on and where the badge
		      // sits, so nothing here can drift back into the edge corridor.
		      (0, import_react3.createElement)("text", {
		        className: "sb-hiveName",
		        x: node.captionX,
		        y: band.name,
		        "text-anchor": node.captionAnchor
		      }, clipLine(title, node.nameChars)),
		      // A ring that leaves no room hides the subtitle instead of writing it over
		      // a neighbour; the tooltip and the ticker still carry the line.
		      node.labelChars === 0 ? null : (0, import_react3.createElement)("text", {
		        className: "sb-hiveSubtitle",
		        x: node.captionX,
		        y: band.subtitle,
		        "text-anchor": node.captionAnchor
		      }, subtitle),
		      node.posts === 0 ? null : (0, import_react3.createElement)(
		        "g",
		        {
		          className: "sb-hiveBadge",
		          "data-side": node.labelSide,
		          transform: `translate(${String(node.badge.x)} ${String(node.badge.y)})`
		        },
		        (0, import_react3.createElement)("circle", { r: 9 }),
		        (0, import_react3.createElement)("text", { y: 3.5, "text-anchor": "middle" }, String(node.posts))
		      )
		    )
		  );
		}
		function groupRoles(roles, t) {
		  return roles.map((entry) => `${t(memberRoleKey(entry.role))} \xD7${String(entry.count)}`).join(", ");
		}
		function groupSubtitle(roles, size, t) {
		  const first = roles[0];
		  if (first === void 0) return "";
		  return t("hiveGroupRoles", { role: t(memberRoleKey(first.role)), count: size - 1 });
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
		  const [drawn] = (0, import_react4.useState)({ posts: null });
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
		  drawn.posts = swarmOf?.posts ?? null;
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
		      return graphView(swarm, chrome, state.graph, state.graph.entering);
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
		.sb-hive {
		  display: block;
		  width: 100%;
		  height: auto;
		  /* Beyond this the drawing would only scale up, so it stays centred instead. */
		  max-width: 760px;
		  margin: 0 auto;
		  border: 1px solid var(--dsw-alias-border-l1);
		  border-radius: var(--sb-radius);
		  background: var(--dsw-alias-bg-layer-1);
		}
		.sb-hiveEdge {
		  stroke: var(--sb-edge-accent);
		  stroke-linecap: round;
		  /* A solid edge is the default; only the newest and waiting edges carry a
		     dash, so the graph never reads as bare nodes. */
		  stroke-dasharray: none;
		  stroke-dashoffset: 0;
		}
		/* The draw-in belongs to a pair that is new in this payload: a settled edge has
		   no animation at all, so a repoll cannot make the graph flicker. */
		.sb-hiveEdgeGroup[data-enter='true'] .sb-hiveEdge:not([data-animated='true']) {
		  animation: sb-draw 380ms ease-out;
		}
		.sb-hiveEdge[data-tone='back'] { stroke: var(--sb-edge-back); }
		.sb-hiveEdge[data-tone='peer'] { stroke: var(--sb-edge-peer); }
		.sb-hiveEdge[data-tone='warn'] { stroke: var(--sb-edge-warn); }
		.sb-hiveEdge[data-tone='grey'] { stroke: var(--sb-edge-grey); }
		.sb-hiveEdge[data-dash='waiting'] { stroke-dasharray: 4 3; }
		.sb-hiveEdge[data-animated='true'] {
		  stroke-dasharray: 7 4;
		  animation: sb-flow 1.1s linear infinite;
		}
		.sb-hiveEdgeHit { fill: none; stroke: transparent; stroke-width: 14; pointer-events: stroke; cursor: pointer; }
		.sb-hiveEdgeGroup { transition: opacity 120ms ease; }
		/* Hover and focus dim on the group, so the contract's own opacity stays. */
		.sb-hiveEdgeGroup[data-dim='true'] { opacity: 0.16; }
		.sb-hiveEdgeGroup:focus-visible { outline: none; }
		.sb-hiveEdgeGroup:focus-visible .sb-hiveEdge {
		  stroke-width: 3;
		  filter: brightness(1.2);
		}
		.sb-hiveSeq {
		  fill: var(--dsw-alias-label-secondary);
		  font-size: 10px;
		  font-variant-numeric: tabular-nums;
		  pointer-events: none;
		}
		.sb-hiveNode { cursor: pointer; }
		.sb-hiveNode[data-kind='coordinator'] { cursor: default; }
		.sb-hiveRing { fill: none; stroke: var(--dsw-alias-border-l2); stroke-width: 2; }
		.sb-hiveNode[data-kind='coordinator'] .sb-hiveRing { stroke: var(--sb-accent); stroke-width: 2.5; }
		.sb-hiveNode[data-state='running'] .sb-hiveRing {
		  stroke: var(--dsw-alias-state-success-primary);
		  animation: sb-pulse 1.8s ease-in-out infinite;
		}
		.sb-hiveNode[data-selected='true'] .sb-hiveRing { stroke: var(--sb-accent); stroke-width: 3; }
		.sb-hiveDisc { fill: var(--dsw-alias-bg-layer-2); }
		.sb-hiveAvatar rect { fill: currentColor; }
		.sb-hiveName {
		  fill: var(--dsw-alias-label-secondary);
		  font-size: 11px;
		  font-family: var(--dsw-font-family);
		  pointer-events: none;
		}
		.sb-hiveNode:hover .sb-hiveName,
		.sb-hiveNode[data-selected='true'] .sb-hiveName { fill: var(--dsw-alias-label-primary); }
		.sb-hiveBadge circle {
		  fill: var(--dsw-alias-bg-layer-2);
		  stroke: var(--dsw-alias-border-l2);
		  stroke-width: 1;
		}
		.sb-hiveBadge text {
		  fill: var(--dsw-alias-label-secondary);
		  font-size: 9px;
		  font-variant-numeric: tabular-nums;
		  font-family: var(--dsw-font-family);
		}
		.sb-hiveSubtitle {
		  fill: var(--dsw-alias-label-tertiary);
		  font-size: 9px;
		  font-family: var(--dsw-font-family);
		  pointer-events: none;
		}
		.sb-hiveGroupGlyph {
		  stroke: var(--dsw-alias-label-secondary);
		  fill: none;
		  pointer-events: none;
		}
		.sb-hiveNode[data-kind='group']:hover .sb-hiveGroupGlyph { stroke: var(--dsw-alias-accent, var(--sb-accent)); }
		.sb-hiveNode[data-kind='group'] .sb-hiveRing {
		  stroke: var(--dsw-alias-border-l2);
		  stroke-dasharray: 4 3;
		}
		.sb-hiveNode[data-kind='group']:hover .sb-hiveRing { stroke: var(--sb-accent); }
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
		.sb-hiveNodeBody {
		  animation: sb-node-in 240ms ease-out both;
		  transform-box: fill-box;
		  transform-origin: center;
		}
		.sb-hiveEdgeGroup[data-flash='true'] { animation: sb-flash 700ms ease-out 1; }
		@keyframes sb-node-in {
		  from { opacity: 0; transform: scale(0.86); }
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
		@media (prefers-reduced-motion: reduce) {
		  .sb-hiveNodeBody { animation: none; }
		  .sb-hiveEdge, .sb-hiveEdge[data-animated='true'], .sb-hiveEdgeGroup[data-flash='true'] { animation: none; }
		  .sb-hiveNode[data-state='running'] .sb-hiveRing { animation: none; stroke-opacity: 1; }
		  .sb-liveDotPulse { animation: none; }
		}
		.sb-hiveNode:focus-visible { outline: none; }
		.sb-hiveNode:focus-visible .sb-hiveRing { stroke: var(--sb-accent); stroke-width: 3; }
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
