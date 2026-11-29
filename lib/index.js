// src/message.ts
import { randomUUID } from "node:crypto";
var SUMMARY_MAX_CHARS = 120;
function boundSummary(summary) {
  return summary.length <= SUMMARY_MAX_CHARS ? summary : `${summary.slice(0, SUMMARY_MAX_CHARS - 1)}\u2026`;
}
function swarmMessage(text2, form) {
  const source = form.form === "notice" ? { kind: "swarm", form: "notice", summary: boundSummary(form.summary) } : { kind: "swarm", form: "instructions" };
  return deepFreeze({
    id: randomUUID(),
    role: "user",
    content: [{ type: "text", text: text2 }],
    source
  });
}
function deepFreeze(value) {
  if (typeof value === "object" && value !== null && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const child of Object.values(value)) deepFreeze(child);
  }
  return value;
}

// src/mentions.ts
var COORDINATOR_NAME = "lead";
var COORDINATOR_ALIASES = /* @__PURE__ */ new Set(["lead", "coordinator"]);
var GROUP_ALIASES = /* @__PURE__ */ new Set(["all", "everyone", "workers", "verifiers", "monitors"]);
var NOTICE_NAME = "swarm";
var RESERVED_NAMES = [.../* @__PURE__ */ new Set([
  ...COORDINATOR_ALIASES,
  NOTICE_NAME,
  "user",
  "human",
  ...GROUP_ALIASES
])];
var RESERVED = new Set(RESERVED_NAMES);
var MEMBER_NAME = /^[a-z][a-z0-9-]{0,31}$/;
var MENTION = /(?<![\w@.])@([A-Za-z0-9][A-Za-z0-9._-]*)/g;
function extractMentions(text2) {
  const names = [];
  for (const match of text2.matchAll(MENTION)) {
    const name2 = (match[1] ?? "").toLowerCase();
    if (name2 !== "" && !names.includes(name2)) names.push(name2);
  }
  return names;
}
function memberNameProblem(name2) {
  if (name2.length === 0) return "the name is empty";
  if (!MEMBER_NAME.test(name2)) {
    return `"${name2}" must start with a lowercase letter and use only lowercase letters, digits or "-" (at most 32 characters)`;
  }
  if (RESERVED.has(name2)) {
    return `"${name2}" is reserved by the board (${RESERVED_NAMES.join(", ")})`;
  }
  return void 0;
}
function resolveRecipients(input) {
  const to = [];
  const unknown = [];
  const killed = [];
  const add = (name2) => {
    if (!to.includes(name2)) to.push(name2);
  };
  const addMember = (member) => {
    if (member.state === "killed") {
      if (!killed.includes(member.name)) killed.push(member.name);
      return;
    }
    add(member.name);
  };
  const candidates = [
    ...extractMentions(input.text),
    ...(input.explicit ?? []).map((entry) => entry.trim().replace(/^@/, "").toLowerCase())
  ];
  for (const name2 of candidates) {
    if (name2 === "") continue;
    if (COORDINATOR_ALIASES.has(name2)) {
      add(COORDINATOR_NAME);
      continue;
    }
    if (name2 === "all" || name2 === "everyone") {
      add(COORDINATOR_NAME);
      for (const member2 of input.members) addMember(member2);
      continue;
    }
    const group = name2 === "workers" ? "worker" : name2 === "verifiers" ? "verifier" : name2 === "monitors" ? "monitor" : void 0;
    if (group !== void 0) {
      for (const member2 of input.members) {
        if (member2.role === group) addMember(member2);
      }
      continue;
    }
    const member = input.members.find((candidate) => candidate.name === name2);
    if (member === void 0) {
      if (!unknown.includes(name2)) unknown.push(name2);
      continue;
    }
    addMember(member);
  }
  return { to, unknown, killed };
}

// src/prompt.ts
function clip(text2, max) {
  if (text2.length <= max) return text2;
  return `${text2.slice(0, Math.max(1, max - 1))}\u2026`;
}
function titleFromTask(task) {
  const firstLine = task.split(/\r?\n/, 1)[0] ?? task;
  const flat = firstLine.replace(/[#*`>]/g, "").replace(/\s+/g, " ").trim();
  return clip(flat === "" ? "swarm" : flat, 60);
}
function coordinatorBrief(input) {
  return [
    `Swarm "${input.title}" is now running in this conversation, and you are its coordinator.`,
    "",
    "Task:",
    input.task,
    "",
    "You do not do the technical work yourself. Split the task into pieces that do not collide, add one member per piece with `swarm_add_member`, and keep the swarm moving with `swarm_post`.",
    "",
    "- Give each file, package, or investigation track its own member, named after what it owns (`parser`, `api-tests`, `docs`).",
    "- A brief states what the member owns, what it must not touch, and what done means. Members start with no memory of this conversation, so put everything they need in the brief.",
    "- Add a `verifier` member for every two to four workers. It reads the changes, runs the checks itself, and reports concrete failures to the owning member.",
    "- Members coordinate only on the board. `@name` mentions deliver a post and wake that member; `@all` reaches everyone; `swarm_read` shows the history; `swarm_status` lists members and activity.",
    "- A finished member goes idle rather than away, and mentioning it wakes it again. Its completion notice reaches you as a new turn.",
    "- When only waiting remains, end your turn instead of polling. The next board post or completion notice starts a new turn.",
    "",
    "Rules `swarm_add_member` enforces:",
    `- A member name starts with a lowercase letter and uses only lowercase letters, digits and "-", at most 32 characters. A name is lowercased before it is checked, "_" is refused, and these names are reserved and unusable: ${RESERVED_NAMES.join(", ")}. A name the subagent catalog already holds in this conversation stays taken even after its member is removed.`,
    `- At most ${input.maxMembers} live members at once; a further add is refused until one is removed.`,
    "- A verifier report must name the exact command it ran and that command's exit status. A report without both is not a verification.",
    "",
    "Report one consolidated result to the user: what changed, how it was verified, and anything the swarm could not finish.",
    `Limits: every member runs in its own subagent session on the "${input.provider}" provider.`
  ].join("\n");
}
function memberBrief(input) {
  const roleRules = {
    worker: [],
    verifier: [
      "As the verifier, read the changes and run the checks yourself. Every report you post must name the exact command you ran and its exit status; a report without both is not a verification. Report concrete failures to the owning member; do not rewrite their work."
    ],
    monitor: [
      "As the monitor, stay idle. If the board goes quiet before the work is finished, post one nudge naming what is still open."
    ]
  };
  const roster = input.roster.length === 0 ? ["No other member existed when you were added; the coordinator adds them as the split grows."] : input.roster.map((member) => `- @${member.name} (${member.role})`);
  return [
    `You are @${input.name}, the ${input.role} on swarm "${input.title}". The coordinator is @${COORDINATOR_NAME}.`,
    "",
    "Your brief:",
    input.brief,
    "",
    "The swarm task:",
    input.task,
    "",
    "Members at the time you were added:",
    ...roster,
    "",
    "Rules:",
    "- Do only what your brief assigns; leave everything another member owns alone.",
    "- Only the coordinator adds or removes members. You cannot, so ask for a change on the board.",
    "- Talk on the board with `swarm_post`. Mention `@lead` when you are blocked, done, or handing something back; mention a member by `@name` to ask or report. `swarm_read` shows the history.",
    "- Do not message members privately; everything the swarm knows stays on the board.",
    "- When your piece is done, post a short report \u2014 what changed and how you checked it \u2014 then end your turn with a concise summary. The coordinator reads that summary when you settle.",
    ...roleRules[input.role]
  ].join("\n");
}
function summarizeDelivery(delivery) {
  const delivered = [];
  const byReason = /* @__PURE__ */ new Map();
  for (const entry of delivery) {
    if (entry.outcome === "delivered") {
      if (!delivered.includes(entry.name)) delivered.push(entry.name);
      continue;
    }
    const reason = failureReason(entry);
    const names = byReason.get(reason) ?? [];
    if (!names.includes(entry.name)) names.push(entry.name);
    byReason.set(reason, names);
  }
  return { delivered, failed: [...byReason].map(([reason, names]) => ({ names, reason })) };
}
var REASON_MAX_CHARS = 120;
function boundReason(text2) {
  return clip(text2.replace(/\s+/g, " ").trim(), REASON_MAX_CHARS);
}
function failureReason(entry) {
  const detail = entry.reason === void 0 ? "" : boundReason(entry.reason);
  if (entry.code === void 0) return detail === "" ? "not delivered" : detail;
  return detail === "" ? entry.code : `${entry.code}: ${detail}`;
}
function formatPost(post, maxChars) {
  const speaker = post.from === "swarm" ? "swarm" : `@${post.from}`;
  const audience = post.to.length === 0 ? "" : ` \u2192 ${post.to.map((name2) => `@${name2}`).join(", ")}`;
  const { failed } = summarizeDelivery(post.delivery);
  const undelivered = failed.length === 0 ? "" : ` \u2014 not delivered: ${failed.map((entry) => `${entry.names.map((name2) => `@${name2}`).join(", ")} (${entry.reason})`).join("; ")}`;
  return `[#${post.seq}] ${speaker}${audience}: ${clip(post.text, maxChars)}${undelivered}`;
}
function heldWindow(page) {
  const held = `the board holds #${page.heldFirst}\u2013#${page.heldLast} of #${page.written} written`;
  const dropped = page.dropped === 0 ? "" : `; ${page.dropped} older post${page.dropped === 1 ? "" : "s"} dropped at boardLimit`;
  return `${held}${dropped}`;
}
function boardHeader(count, page) {
  const shown = `${count} post${count === 1 ? "" : "s"} shown${page.budgetTrimmed === true ? " (read budget reached)" : ""}`;
  return `Board: ${shown}; ${heldWindow(page)}.`;
}
function formatBoard(posts, page) {
  if (page.written === 0) return "The board is empty.";
  if (posts.length === 0) {
    return `No posts held after #${page.afterSeq}; ${heldWindow(page)}.`;
  }
  return [
    boardHeader(posts.length, page),
    ...posts.map((post) => formatPost(post, page.maxChars))
  ].join("\n");
}
function formatStatus(swarm, report) {
  const members = [...swarm.members.values()];
  const written = swarm.nextSeq - 1;
  const held = swarm.posts.length === 0 ? written === 0 ? "empty board" : `empty board of #${written} written` : `board #${swarm.posts[0].seq}\u2013#${swarm.posts[swarm.posts.length - 1].seq} of #${written} written`;
  const dropped = swarm.droppedPosts === 0 ? "" : `, ${swarm.droppedPosts} post${swarm.droppedPosts === 1 ? "" : "s"} dropped at boardLimit`;
  const flags = [
    held + dropped,
    ...swarm.recovered ? ["recovered from the catalog after reload"] : [],
    ...swarm.closed ? ["closed"] : []
  ];
  const lines = [
    `Swarm "${swarm.title}" \u2014 ${members.length} member${members.length === 1 ? "" : "s"}, ${flags.join(", ")}.`,
    `Task: ${clip(swarm.task.replace(/\s+/g, " ").trim(), 400)}`,
    "",
    `@${COORDINATOR_NAME} (coordinator) \u2014 this conversation`
  ];
  if (members.length === 0) lines.push("Members: none.");
  for (const member of members) {
    lines.push(describeMember(member, report.activity.get(member.sessionId) ?? "unknown"));
  }
  if (swarm.recovered) {
    lines.push("", "Board history was not restored: this swarm was rebuilt from the subagent catalog after a reload, so posts from before it are gone.");
  }
  for (const branch of report.unreadable ?? []) lines.push(`Unreadable: ${describeBranch(branch, swarm)}`);
  const last = swarm.posts[swarm.posts.length - 1];
  if (last !== void 0) lines.push("", `Last post: ${formatPost(last, report.maxChars)}`);
  return lines.join("\n");
}
function effectiveState(member, activity) {
  if (member.state === "killed") return "killed";
  if (activity === "running") return "running";
  if (activity === "inactive") return "waiting";
  return member.state;
}
function describeMember(member, activity) {
  return `@${member.name} (${member.role}) \u2014 ${effectiveState(member, activity)}, session ${shortSession(member.sessionId)}`;
}
function describeBranch(branch, swarm) {
  const where = branch.path === void 0 ? `session ${shortSession(branch.sessionId)}` : `@${branch.path} (session ${shortSession(branch.sessionId)})`;
  const effect = branch.reason === "unsupported" ? "unknown child mode; its readable catalog was still traversed, so its descendants are counted" : branch.sessionId === swarm.coordinatorId ? "the root catalog could not be read, so activity is unknown" : "that branch stopped, so members behind it are not listed or counted";
  return `${where} \u2014 ${branch.reason}: ${effect}`;
}
function shortSession(id) {
  return id.length > 8 ? `${id.slice(0, 8)}\u2026` : id;
}

// src/runtime.ts
var RECOVERED_TITLE = "(recovered swarm)";
var RECOVERED_TASK = "(task text unavailable after reload)";
var RECOVERED_BRIEF = "(brief unavailable after reload; ask the coordinator to restate the work)";
var STOPPED_ROOTS = /* @__PURE__ */ new Set();
var KILLED_SESSIONS = /* @__PURE__ */ new Set();
function markStoppedRoot(rootId) {
  STOPPED_ROOTS.add(rootId);
}
function clearStoppedRoot(rootId) {
  STOPPED_ROOTS.delete(rootId);
}
function isStoppedRoot(rootId) {
  return STOPPED_ROOTS.has(rootId);
}
function isKilledSession(sessionId) {
  return KILLED_SESSIONS.has(sessionId);
}
function asSessionId(id) {
  return id;
}
function requireAgent(exec) {
  if (exec.agent === void 0) {
    throw new Error("swarm tools need a calling agent session");
  }
  return exec.agent;
}
async function requireCoordinator(runtime, agent) {
  const known = runtime.store.forCoordinator(agent.id);
  if (known !== void 0) {
    if (known.closed) throw stoppedError();
    return known;
  }
  const own = rootSwarm(runtime, agent);
  if (own !== void 0) {
    const member = memberOf(own, agent.id);
    if (member !== void 0) {
      if (member.state === "killed") throw removedError(member.name);
      throw new Error(
        `this session is @${member.name}, a member of the swarm, not its coordinator; only the coordinator adds or removes members`
      );
    }
    if (own.closed) throw stoppedError();
    throw new Error(
      "this session runs in the swarm's subagent tree but is not a member of its swarm; only the coordinator adds or removes members"
    );
  }
  const recovered = await recoverSwarm(runtime, agent);
  if (recovered !== void 0) {
    if (recovered.name === COORDINATOR_NAME) return recovered.swarm;
    throw new Error(
      `this session is @${recovered.name}, a member of the swarm, not its coordinator; only the coordinator adds or removes members`
    );
  }
  throw new Error("this conversation has no active swarm; start one with `/swarm <task>`");
}
async function resolveSwarm(runtime, agent) {
  const known = runtime.store.forCoordinator(agent.id);
  if (known !== void 0) return known;
  const recovered = await recoverSwarm(runtime, agent);
  return recovered !== void 0 && recovered.name === COORDINATOR_NAME ? recovered.swarm : void 0;
}
async function requireMemberSwarm(runtime, agent) {
  const swarm = runtime.store.for(agent.id) ?? rootSwarm(runtime, agent);
  if (swarm !== void 0) {
    if (swarm.coordinatorId === agent.id) {
      if (swarm.closed) throw stoppedError();
      return { swarm, name: COORDINATOR_NAME };
    }
    if (swarm.closed) throw stoppedError();
    const member = memberOf(swarm, agent.id);
    if (member !== void 0) {
      if (member.state === "killed") throw removedError(member.name);
      return { swarm, name: member.name };
    }
    throw new Error("this session is not a member of an active swarm");
  }
  const recovered = await recoverSwarm(runtime, agent);
  if (recovered !== void 0) return recovered;
  throw new Error("this session is not a member of an active swarm");
}
async function recoverSwarm(runtime, agent) {
  let root;
  try {
    root = runtime.ctx.subagents.rootOf(agent);
  } catch (error) {
    logWarn(runtime, "could not resolve the subagent tree root, so no swarm was recovered", error);
    return void 0;
  }
  const swarm = await recoverFromRoot(runtime, root.id);
  if (swarm === void 0) return void 0;
  if (agent.id === root.id) return { swarm, name: COORDINATOR_NAME };
  const member = memberOf(swarm, agent.id);
  if (member === void 0 || member.state === "killed") return void 0;
  return { swarm, name: member.name };
}
async function recoverFromRoot(runtime, rootId) {
  const known = runtime.store.forCoordinator(rootId);
  if (known !== void 0) return known;
  if (isStoppedRoot(rootId)) return void 0;
  let rows;
  try {
    rows = await runtime.ctx.subagents.listDescendants(asSessionId(rootId));
  } catch (error) {
    logWarn(runtime, "could not read the subagent catalog, so no swarm was recovered", error);
    return void 0;
  }
  const concurrent = runtime.store.forCoordinator(rootId);
  if (concurrent !== void 0) return concurrent;
  const members = [];
  const unreadable = [];
  for (const row of rows) {
    if (row.kind === "diagnostic") {
      unreadable.push(branchOf(row));
      continue;
    }
    if (row.depth !== 1) continue;
    if (isKilledSession(row.id)) continue;
    const role = swarmRole(row.label);
    const name2 = role === void 0 ? void 0 : rowName(row);
    if (role === void 0 || name2 === void 0) continue;
    members.push({
      name: name2,
      role,
      sessionId: row.id,
      brief: RECOVERED_BRIEF,
      createdAt: runtime.store.now(),
      state: row.activity === "running" ? "running" : "waiting"
    });
  }
  if (members.length === 0) return void 0;
  const swarm = runtime.store.create({
    title: RECOVERED_TITLE,
    task: RECOVERED_TASK,
    coordinatorId: rootId,
    provider: runtime.config.provider,
    recovered: true,
    unreadable
  });
  for (const member of members) runtime.store.addMember(swarm, member);
  return swarm;
}
function liveMembers(swarm) {
  return [...swarm.members.values()].filter((member) => member.state !== "killed");
}
async function memberActivity(runtime, swarm) {
  const activity = /* @__PURE__ */ new Map();
  for (const member of swarm.members.values()) activity.set(member.sessionId, "unknown");
  const unreadable = [...swarm.unreadable ?? []];
  try {
    const rows = await runtime.ctx.subagents.listDescendants(asSessionId(swarm.coordinatorId));
    for (const row of rows) {
      if (row.kind === "diagnostic") {
        unreadable.push(branchOf(row));
        continue;
      }
      activity.set(row.id, row.activity);
    }
  } catch (error) {
    logWarn(runtime, "could not read subagent activity", error);
    unreadable.push({ sessionId: swarm.coordinatorId, reason: "unavailable" });
  }
  return {
    activity,
    unreadable: dedupeBranches(unreadable),
    maxChars: runtime.config.maxPostChars
  };
}
async function stopMember(runtime, swarm, member, coordinator) {
  const was = await activityOf(runtime, swarm, member.sessionId);
  runtime.store.killMember(swarm, member.name);
  KILLED_SESSIONS.add(member.sessionId);
  const failures = [];
  let interrupted = false;
  try {
    runtime.ctx.subagents.interrupt(asSessionId(member.sessionId), { kind: "ancestor", agent: coordinator });
    interrupted = true;
  } catch (error) {
    failures.push(`interrupt failed: ${short(errorText(error))}`);
  }
  let released = false;
  if (member.run === void 0) {
    failures.push("no activation handle for this session, so nothing released it");
  } else {
    try {
      await member.run.dispose();
      released = true;
    } catch (error) {
      failures.push(`teardown failed: ${short(errorText(error))}`);
    }
  }
  const after = member.run !== void 0 || !interrupted ? void 0 : await activityOf(runtime, swarm, member.sessionId);
  const idleWithoutActivation = after === "inactive";
  return { name: member.name, was, interrupted, released, idleWithoutActivation, failures };
}
function providerProblem(runtime, name2) {
  let provider;
  try {
    provider = runtime.ctx.subagents.getProvider(name2);
  } catch (error) {
    logWarn(runtime, `could not look up the "${name2}" subagent provider`, error);
    return void 0;
  }
  if (provider === void 0) {
    return `no subagent provider named "${name2}" is registered; providers are configured in the profile that loads this plugin`;
  }
  if (provider.prepareContinuable === void 0) {
    return `subagent provider "${name2}" cannot take a follow-up message, and a member is woken by a mention; the subagent service refuses such a child with "does not accept follow-up input" (NOT_CONTINUABLE). Use a provider that implements prepareContinuable, such as "spawn" or "fork".`;
  }
  return void 0;
}
function logWarn(runtime, message, error) {
  runtime.ctx.logger.warn(`dsh-swarm-board: %s: %s`, message, errorText(error));
}
function errorText(error) {
  if (error instanceof Error) return error.message;
  return String(error);
}
function errorCode(error) {
  if (typeof error !== "object" || error === null) return void 0;
  if (!("code" in error)) return void 0;
  const code = error.code;
  return typeof code === "string" && code !== "" ? code : void 0;
}
function rootSwarm(runtime, agent) {
  try {
    return runtime.store.forCoordinator(runtime.ctx.subagents.rootOf(agent).id);
  } catch {
    return void 0;
  }
}
function memberOf(swarm, sessionId) {
  for (const member of swarm.members.values()) {
    if (member.sessionId === sessionId) return member;
  }
  return void 0;
}
async function activityOf(runtime, swarm, sessionId) {
  try {
    const rows = await runtime.ctx.subagents.listDescendants(asSessionId(swarm.coordinatorId));
    for (const row of rows) {
      if (row.kind === "child" && row.id === sessionId) return row.activity;
    }
  } catch (error) {
    logWarn(runtime, `could not read the catalog activity of ${sessionId}`, error);
  }
  return "unknown";
}
function branchOf(row) {
  return {
    sessionId: row.id,
    reason: row.reason,
    ...row.path === void 0 ? {} : { path: row.path }
  };
}
function dedupeBranches(branches) {
  const seen = /* @__PURE__ */ new Set();
  const result = [];
  for (const branch of branches) {
    const key = `${branch.sessionId}:${branch.reason}`;
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(branch);
  }
  return result;
}
function rowName(row) {
  if (row.kind !== "child") return void 0;
  if (!("name" in row)) return void 0;
  return typeof row.name === "string" && row.name !== "" ? row.name : void 0;
}
function swarmRole(label) {
  return label === "worker" || label === "verifier" || label === "monitor" ? label : void 0;
}
function short(text2) {
  const flat = text2.replace(/\s+/g, " ").trim();
  return flat.length <= 160 ? flat : `${flat.slice(0, 159)}\u2026`;
}
function removedError(name2) {
  return new Error(
    `@${name2} was removed from the swarm: it can no longer use swarm tools, mentions of it fail, and its name stays taken. If the removal could not confirm the stop, its session may still be running.`
  );
}
function stoppedError() {
  return new Error("this conversation's swarm is stopped; start one with `/swarm <task>`");
}

// src/command.ts
function createSwarmCommand(runtime) {
  return {
    name: "swarm",
    description: "Start a swarm: a coordinator splits the task across named members that coordinate on a shared board",
    input: { hint: "<task> | status | stop" },
    async handler({ agent, rawInput }) {
      const request = rawInput.trim();
      if (request === "" || request === "help") {
        return { kind: "success", text: usage(runtime, runtime.store.forCoordinator(agent.id)) };
      }
      if (request === "status") {
        const swarm2 = await resolveSwarm(runtime, agent);
        if (swarm2 === void 0) return { kind: "success", text: "No swarm in this conversation." };
        return { kind: "success", text: formatStatus(swarm2, await memberActivity(runtime, swarm2)) };
      }
      if (request === "stop") {
        const swarm2 = await resolveSwarm(runtime, agent);
        if (swarm2 === void 0) return { kind: "success", text: "No swarm in this conversation." };
        if (swarm2.closed) return { kind: "success", text: `Swarm "${swarm2.title}" is already stopped.` };
        return { kind: "success", text: stopText(swarm2, await stopSwarm(runtime, swarm2, agent)) };
      }
      const existing = await resolveSwarm(runtime, agent);
      if (existing !== void 0 && !existing.closed) {
        return {
          kind: "error",
          text: `Swarm "${existing.title}" is still running. Use /swarm status to inspect it or /swarm stop before starting another.`
        };
      }
      const providerIssue = providerProblem(runtime, runtime.config.provider);
      if (providerIssue !== void 0) {
        return { kind: "error", text: `Cannot start a swarm: ${providerIssue}.` };
      }
      if (request.length > runtime.config.maxTaskChars) {
        return { kind: "error", text: `The task is longer than ${runtime.config.maxTaskChars} characters; shorten it first.` };
      }
      if (!isCoordinatorRoot(runtime, agent)) {
        return { kind: "error", text: "Only a conversation root can start a swarm; a delegated member cannot." };
      }
      const title = titleFromTask(request);
      const swarm = runtime.store.create({
        title,
        task: request,
        coordinatorId: agent.id,
        provider: runtime.config.provider
      });
      try {
        agent.steer(swarmMessage(
          coordinatorBrief({
            title,
            task: request,
            maxMembers: runtime.config.maxMembers,
            provider: runtime.config.provider
          }),
          { form: "instructions" }
        ));
      } catch (error) {
        runtime.store.close(swarm);
        logWarn(runtime, "could not submit the coordinator instructions", error);
        return { kind: "error", text: `Could not start the swarm: ${errorText(error)}` };
      }
      clearStoppedRoot(agent.id);
      return {
        kind: "success",
        text: `Swarm "${title}" started. The coordinator now splits the task into named members on a shared board; use /swarm status to watch it and /swarm stop to end it.`
      };
    }
  };
}
async function stopSwarm(runtime, swarm, coordinator) {
  const failures = [];
  let removed = 0;
  let idle = 0;
  for (const member of liveMembers(swarm)) {
    const outcome = await stopMember(runtime, swarm, member, coordinator);
    removed += 1;
    if (outcome.idleWithoutActivation) idle += 1;
    if (!(outcome.interrupted && (outcome.released || outcome.idleWithoutActivation))) {
      failures.push(`@${outcome.name}: ${outcome.failures.join("; ")}`);
    }
  }
  markStoppedRoot(swarm.coordinatorId);
  runtime.store.append(swarm, {
    from: "swarm",
    to: [],
    text: "stopped by the user",
    time: runtime.store.now(),
    notice: true
  });
  runtime.store.close(swarm);
  return { removed, idle, failures };
}
function stopText(swarm, report) {
  const members = report.removed === 0 ? "it had no live members" : `${report.removed} member${report.removed === 1 ? "" : "s"} removed`;
  const parts = [`Swarm "${swarm.title}" stopped; ${members}.`];
  if (swarm.recovered) {
    parts.push("This swarm was rebuilt from the subagent catalog, so its board history was already gone.");
  }
  if (report.idle > 0) {
    parts.push(
      `${report.idle} of them had no activation left to release and the catalog reports ${report.idle === 1 ? "it" : "them"} idle, so ${report.idle === 1 ? "it is" : "they are"} no longer running.`
    );
  }
  if (report.failures.length > 0) {
    parts.push(`These sessions may still be running: ${report.failures.join("; ")}.`);
  } else if (report.removed > 0) {
    parts.push("No member session is still running.");
  }
  return parts.join(" ");
}
function isCoordinatorRoot(runtime, agent) {
  try {
    return runtime.ctx.subagents.rootOf(agent).id === agent.id;
  } catch (error) {
    logWarn(runtime, "could not resolve the subagent tree root", error);
    return true;
  }
}
function usage(runtime, existing) {
  const lines = [
    "Swarm: one coordinator splits a task across named members that coordinate on a shared board.",
    "",
    "- `/swarm <task>` starts a swarm for this conversation.",
    "- `/swarm status` shows members, activity, and the newest post.",
    "- `/swarm stop` stops every member and ends the swarm.",
    "",
    `Members run on the "${runtime.config.provider}" subagent provider, at most ${runtime.config.maxMembers} at once.`
  ];
  if (existing !== void 0) {
    lines.push("", `This conversation owns swarm "${existing.title}"${existing.closed ? " (stopped)" : ""}.`);
  }
  return lines.join("\n");
}

// src/config.ts
var KEYS = [
  "provider",
  "maxMembers",
  "boardLimit",
  "maxBriefChars",
  "maxTaskChars",
  "maxPostChars",
  "maxReadChars",
  "agentPreset",
  "childModel",
  "childReasoningEffort",
  "childMaxTokens"
];
function resolveConfig(raw) {
  const input = readMapping(raw);
  const agentPreset = optionalText(input.agentPreset, "agentPreset");
  const childModel = optionalText(input.childModel, "childModel");
  const childReasoningEffort = optionalText(input.childReasoningEffort, "childReasoningEffort");
  const childMaxTokens = optionalInteger(input.childMaxTokens, "childMaxTokens");
  const maxReadChars = integer(input.maxReadChars, "maxReadChars", 48e3, 4e3, 2e5);
  const maxPostChars = integer(input.maxPostChars, "maxPostChars", 4e3, 200, 8e3);
  if (maxPostChars > maxReadChars) {
    throw invalid(
      `maxPostChars (${maxPostChars}) must not exceed maxReadChars (${maxReadChars}); one accepted post has to fit one board read`
    );
  }
  return {
    provider: text(input.provider, "provider") ?? "spawn",
    maxMembers: integer(input.maxMembers, "maxMembers", 8, 1, 32),
    boardLimit: integer(input.boardLimit, "boardLimit", 200, 20, 2e3),
    maxBriefChars: integer(input.maxBriefChars, "maxBriefChars", 8e3, 200, 2e4),
    maxTaskChars: integer(input.maxTaskChars, "maxTaskChars", 8e3, 200, 2e4),
    maxPostChars,
    maxReadChars,
    ...agentPreset === void 0 ? {} : { agentPreset },
    ...childModel === void 0 ? {} : { childModel },
    ...childReasoningEffort === void 0 ? {} : { childReasoningEffort },
    ...childMaxTokens === void 0 ? {} : { childMaxTokens }
  };
}
function readMapping(raw) {
  if (raw === void 0 || raw === null) return {};
  if (typeof raw !== "object" || Array.isArray(raw)) {
    throw invalid("config must be a mapping of the documented keys");
  }
  const input = raw;
  for (const key of Object.keys(input)) {
    if (!KEYS.includes(key)) {
      throw invalid(`unknown key "${key}"; accepted keys are ${KEYS.join(", ")}`);
    }
  }
  return input;
}
function invalid(message) {
  return new Error(`dsh-swarm-board: ${message}`);
}
function optionalText(value, key) {
  if (value === void 0) return void 0;
  if (typeof value !== "string" || value.trim() === "") {
    throw invalid(`${key} must be a non-empty string`);
  }
  return value.trim();
}
function text(value, key) {
  return optionalText(value, key);
}
function optionalInteger(value, key) {
  if (value === void 0) return void 0;
  if (typeof value !== "number" || !Number.isInteger(value) || value <= 0) {
    throw invalid(`${key} must be a positive integer`);
  }
  return value;
}
function integer(value, key, fallback, min, max) {
  if (value === void 0) return fallback;
  if (typeof value !== "number" || !Number.isInteger(value) || value < min || value > max) {
    throw invalid(`${key} must be an integer from ${min} to ${max}`);
  }
  return value;
}

// src/store.ts
var SwarmStore = class {
  byCoordinator = /* @__PURE__ */ new Map();
  byMember = /* @__PURE__ */ new Map();
  options;
  /**
   * @param options - retention and clock choices.
   */
  constructor(options) {
    this.options = options;
  }
  /** The current time, in epoch milliseconds. */
  now() {
    return this.options.now();
  }
  /**
   * Start a swarm for one conversation.
   * @param input - title, task, owning coordinator session, and subagent provider.
   * @returns the created swarm.
   */
  create(input) {
    const swarm = {
      title: input.title,
      task: input.task,
      coordinatorId: input.coordinatorId,
      provider: input.provider,
      createdAt: this.now(),
      members: /* @__PURE__ */ new Map(),
      posts: [],
      closed: false,
      nextSeq: 1,
      droppedPosts: 0,
      recovered: input.recovered ?? false,
      ...input.unreadable === void 0 ? {} : { unreadable: input.unreadable }
    };
    this.byCoordinator.set(input.coordinatorId, swarm);
    return swarm;
  }
  /**
   * Find the swarm a conversation coordinates.
   * @param sessionId - the coordinator's session id.
   * @returns the swarm, or undefined when this conversation has none.
   */
  forCoordinator(sessionId) {
    return this.byCoordinator.get(sessionId);
  }
  /**
   * Find the swarm a member belongs to.
   * @param sessionId - a member's session id.
   * @returns the swarm, or undefined when the session is no member.
   */
  forMember(sessionId) {
    return this.byMember.get(sessionId);
  }
  /**
   * Find the swarm addressable from one session, coordinator or member.
   * @param sessionId - the calling session id.
   * @returns the swarm, or undefined when the session is outside every swarm.
   */
  for(sessionId) {
    return this.forCoordinator(sessionId) ?? this.forMember(sessionId);
  }
  /**
   * Every swarm this process holds, in creation order.
   *
   * Read-only listing for the panel's cross-conversation view; it neither
   * creates nor recovers anything.
   * @returns the swarms, oldest first.
   */
  swarms() {
    return [...this.byCoordinator.values()];
  }
  /**
   * Register a live member and index its session.
   * @param swarm - the owning swarm.
   * @param member - the member to add.
   */
  addMember(swarm, member) {
    swarm.members.set(member.name, member);
    this.byMember.set(member.sessionId, swarm);
  }
  /**
   * Mark a member removed and stop resolving its session to this swarm.
   *
   * The member record stays so the board can report it and so its name keeps
   * failing for replacement work; only the session index is dropped, which is
   * what makes a later tool call from that session unreachable.
   * @param swarm - the owning swarm.
   * @param name - the member to remove.
   * @returns the removed member, or undefined when no member has that name.
   */
  killMember(swarm, name2) {
    const member = swarm.members.get(name2);
    if (member === void 0) return void 0;
    member.state = "killed";
    if (this.byMember.get(member.sessionId) === swarm) this.byMember.delete(member.sessionId);
    return member;
  }
  /**
   * Append one post, assigning the next sequence number and trimming the board.
   * @param swarm - the owning swarm.
   * @param post - the post body, sender, recipients, and time.
   * @returns the stored post with its sequence number and an empty delivery record.
   */
  append(swarm, post) {
    const stored = { ...post, seq: swarm.nextSeq, delivery: [] };
    swarm.nextSeq += 1;
    swarm.posts.push(stored);
    this.trim(swarm);
    return stored;
  }
  /**
   * Record what delivery reached for one stored post.
   * @param swarm - the owning swarm.
   * @param post - the post as {@link append} returned it.
   * @param delivery - one outcome per recipient.
   * @returns the stored post carrying the delivery record.
   */
  setDelivery(swarm, post, delivery) {
    const stored = { ...post, delivery };
    const at = swarm.posts.indexOf(post);
    if (at >= 0) swarm.posts[at] = stored;
    return stored;
  }
  /**
   * Describe the retained board window and what the limit dropped.
   * @param swarm - the swarm to inspect.
   * @returns the held span, the number of posts ever written, and the dropped count.
   */
  span(swarm) {
    return {
      first: swarm.posts[0]?.seq ?? 0,
      last: swarm.posts[swarm.posts.length - 1]?.seq ?? 0,
      written: swarm.nextSeq - 1,
      dropped: swarm.droppedPosts
    };
  }
  /**
   * Mark a swarm finished so later commands can start another.
   * @param swarm - the swarm to close.
   */
  close(swarm) {
    swarm.closed = true;
  }
  /**
   * Drop the oldest posts beyond the configured limit and count them.
   * @param swarm - the swarm whose board to trim.
   */
  trim(swarm) {
    const excess = swarm.posts.length - this.options.boardLimit;
    if (excess <= 0) return;
    swarm.posts.splice(0, excess);
    swarm.droppedPosts += excess;
  }
};

// src/tools.ts
var textOutput = {
  schema: { type: "string" },
  render: (_args, value) => [
    { type: "text", text: typeof value === "string" ? value : JSON.stringify(value) }
  ]
};
function createSwarmTools(runtime) {
  return [
    addMemberTool(runtime),
    postTool(runtime),
    readTool(runtime),
    statusTool(runtime),
    removeTool(runtime)
  ];
}
function addMemberTool(runtime) {
  return {
    name: "swarm_add_member",
    description: "Add a named member to the current swarm and start its first turn. The member runs in its own subagent session with a clean context, so its brief must carry everything it needs. Only the swarm coordinator may add members.",
    parameters: {
      type: "object",
      additionalProperties: false,
      required: ["name", "brief"],
      properties: {
        name: {
          type: "string",
          description: `Board name, used by @mentions: 1-32 characters of lowercase letters, digits or "-", starting with a letter (a name is lowercased before it is checked). Reserved: ${RESERVED_NAMES.join(", ")}.`
        },
        role: {
          type: "string",
          enum: ["worker", "verifier", "monitor"],
          description: "worker carries out the piece; verifier reads the work and runs the checks; monitor stays idle until the board goes quiet. Defaults to worker."
        },
        brief: {
          type: "string",
          description: "What this member owns, what it must not touch, and what done means. It starts with no memory of this conversation."
        },
        model: {
          type: "string",
          description: "Optional model id for this member, when the configured provider supports choosing one."
        }
      }
    },
    output: textOutput,
    async execute(args, exec) {
      const agent = requireAgent(exec);
      const swarm = await requireCoordinator(runtime, agent);
      const input = asRecord(args);
      const name2 = requiredName(input.name);
      const role = roleOf(input.role);
      const brief = requiredText(input.brief, "brief", runtime.config.maxBriefChars);
      const model = optionalText2(input.model, "model", 200);
      const providerIssue = providerProblem(runtime, swarm.provider);
      if (providerIssue !== void 0) throw new Error(`cannot add a member: ${providerIssue}`);
      if (swarm.members.has(name2)) {
        throw new Error(`@${name2} is already a member of this swarm; pick another name`);
      }
      if ((await takenNames(runtime, swarm)).has(name2)) {
        throw new Error(
          `@${name2} is already carried by a subagent in this conversation's tree, such as a member of an earlier swarm here. That catalog is append-only, so removing a member never frees its name; use a different name.`
        );
      }
      const live = liveMembers(swarm);
      if (live.length >= runtime.config.maxMembers) {
        throw new Error(`this swarm already has ${live.length} live members (maxMembers); remove one before adding another`);
      }
      const capacity = capacityOf(runtime, agent);
      if (capacity !== void 0 && capacity.running >= capacity.limit) {
        throw new Error(`every subagent slot is busy (${capacity.running}/${capacity.limit}); wait for a member to settle before adding another`);
      }
      const agentOptions = childAgentOptions(runtime.config, model);
      const activation = await runtime.ctx.subagents.startActivation({
        provider: swarm.provider,
        label: role,
        name: name2,
        parent: agent,
        signal: exec.signal,
        delivery: "parent",
        prompt: [{
          type: "text",
          text: memberBrief({
            name: name2,
            role,
            title: swarm.title,
            task: swarm.task,
            brief,
            roster: live.map((member2) => ({ name: member2.name, role: member2.role }))
          })
        }],
        ...agentOptions === void 0 ? {} : { agentOptions },
        ...runtime.config.agentPreset === void 0 ? {} : { agentPreset: runtime.config.agentPreset }
      });
      const member = {
        name: name2,
        role,
        sessionId: activation.childId,
        brief,
        createdAt: runtime.store.now(),
        state: "running",
        run: activation
      };
      runtime.store.addMember(swarm, member);
      runtime.store.append(swarm, {
        from: "swarm",
        to: [],
        text: `@${name2} joined as ${role}`,
        time: runtime.store.now(),
        notice: true
      });
      const settle = (stopReason) => {
        const current = swarm.members.get(name2);
        if (current === void 0 || current.state === "killed") return;
        current.state = "waiting";
        runtime.store.append(swarm, {
          from: "swarm",
          to: [],
          text: `@${name2} settled (${stopReason})`,
          time: runtime.store.now(),
          notice: true
        });
      };
      void activation.result.then(
        (result) => settle(result.stopReason),
        (error) => settle(`error: ${errorText(error)}`)
      );
      return `Started @${name2} as ${role}. Its first turn is running; you get its completion notice when it settles.`;
    }
  };
}
function postTool(runtime) {
  return {
    name: "swarm_post",
    description: "Post one message to the shared board. Every member named in `to` or mentioned as `@name` in the text is woken with the post; `@all` reaches the coordinator and every live member. A post without recipients stays on the board for `swarm_read` and wakes nobody. The result reports which recipients accepted the post and which did not.",
    parameters: {
      type: "object",
      additionalProperties: false,
      required: ["text"],
      properties: {
        text: {
          type: "string",
          description: "The message. Keep it to what the recipients need; use `@name` mentions for hand-offs, questions, and reports."
        },
        to: {
          type: "array",
          items: { type: "string" },
          description: "Recipients in addition to the mentions in `text`: member names, `lead`, or a group (`all`, `workers`, `verifiers`, `monitors`)."
        }
      }
    },
    output: textOutput,
    async execute(args, exec) {
      const agent = requireAgent(exec);
      const { swarm, name: from } = await requireMemberSwarm(runtime, agent);
      const input = asRecord(args);
      const text2 = requiredText(input.text, "text", runtime.config.maxPostChars);
      const explicit = optionalStringList(input.to, "to");
      const resolution = resolveRecipients({
        members: [...swarm.members.values()],
        text: text2,
        ...explicit === void 0 ? {} : { explicit }
      });
      const post = runtime.store.append(swarm, {
        from,
        to: resolution.to,
        text: text2,
        time: runtime.store.now()
      });
      const delivery = await deliver(runtime, swarm, post, agent, exec.signal);
      return describeDelivery(runtime.store.setDelivery(swarm, post, delivery), resolution);
    }
  };
}
function readTool(runtime) {
  return {
    name: "swarm_read",
    description: "Read the shared board. Returns the newest posts this swarm still holds, oldest first, filtered by sequence, sender, or recipient. The header reports the window the board holds and what the board limit dropped; the page is bounded by the configured read budget as well as `limit`.",
    parameters: {
      type: "object",
      additionalProperties: false,
      properties: {
        since: {
          type: "integer",
          description: "Only posts with a higher sequence number than this; omit for the whole board."
        },
        limit: {
          type: "integer",
          description: "Newest posts to return, at most 100. Defaults to 40."
        },
        mentioning: {
          type: "string",
          description: "Only posts this member sent or received."
        }
      }
    },
    output: textOutput,
    async execute(args, exec) {
      const { swarm } = await requireMemberSwarm(runtime, requireAgent(exec));
      const input = asRecord(args);
      const since = optionalInteger2(input.since, "since") ?? 0;
      const limit = Math.min(optionalInteger2(input.limit, "limit") ?? 40, 100);
      const mentioning = optionalText2(input.mentioning, "mentioning", 64)?.replace(/^@/, "");
      const matching = swarm.posts.filter((post) => {
        if (post.seq <= since) return false;
        if (mentioning === void 0) return true;
        return post.from === mentioning || post.to.includes(mentioning);
      });
      const span = runtime.store.span(swarm);
      const page = {
        written: span.written,
        heldFirst: span.first,
        heldLast: span.last,
        dropped: span.dropped,
        afterSeq: since,
        maxChars: runtime.config.maxPostChars
      };
      const fitted = fitPage(matching.slice(-limit), {
        page,
        maxReadChars: runtime.config.maxReadChars
      });
      return formatBoard(fitted.posts, { ...page, budgetTrimmed: fitted.budgetTrimmed });
    }
  };
}
function statusTool(runtime) {
  return {
    name: "swarm_status",
    description: "Show the current swarm: its title and task, every member with role and activity, any catalog branch that could not be read, and the newest board post.",
    parameters: {
      type: "object",
      additionalProperties: false,
      properties: {}
    },
    output: textOutput,
    async execute(args, exec) {
      const { swarm } = await requireMemberSwarm(runtime, requireAgent(exec));
      void args;
      return formatStatus(swarm, await memberActivity(runtime, swarm));
    }
  };
}
function removeTool(runtime) {
  return {
    name: "swarm_kill_member",
    description: "Remove a member from the swarm permanently: its cancel signal is issued and its activation is released when that succeeds, and later mentions of it fail. The result reports each step, so a session that did not stop is never reported as stopped. Only the coordinator may remove members. Remove a member only after it has landed its work.",
    parameters: {
      type: "object",
      additionalProperties: false,
      required: ["name"],
      properties: {
        name: {
          type: "string",
          description: "The member to remove."
        },
        reason: {
          type: "string",
          description: "Optional short reason recorded on the board."
        }
      }
    },
    output: textOutput,
    async execute(args, exec) {
      const agent = requireAgent(exec);
      const swarm = await requireCoordinator(runtime, agent);
      const input = asRecord(args);
      const name2 = requiredName(input.name);
      const reason = optionalText2(input.reason, "reason", 200);
      const member = swarm.members.get(name2);
      if (member === void 0) throw new Error(`@${name2} is not a member of this swarm`);
      if (member.state === "killed") {
        return `@${name2} was already removed. Its name stays taken in the subagent catalog; use a different name for replacement work.`;
      }
      const outcome = await stopMember(runtime, swarm, member, agent);
      runtime.store.append(swarm, {
        from: "swarm",
        to: [],
        text: `@${name2} was removed${reason === void 0 ? "" : ` (${reason})`}`,
        time: runtime.store.now(),
        notice: true
      });
      return describeRemoval(outcome);
    }
  };
}
function describeRemoval(outcome) {
  const before = outcome.was === "running" ? "It was running a turn, so the cancel signal was issued." : outcome.was === "inactive" ? "It was idle, so no turn needed cancelling." : "Its activity could not be read, so whether a turn was running is unknown.";
  const tail = "It can no longer use swarm tools, mentions of it fail, and its name stays taken in the subagent catalog: use a different name for replacement work.";
  if (outcome.interrupted && outcome.released) {
    return `Removed @${outcome.name}. ${before} Its session is released. ${tail}`;
  }
  if (outcome.interrupted && outcome.idleWithoutActivation) {
    return `Removed @${outcome.name}. ${before} It has no activation left to release, and the catalog reports it idle, so it is no longer running. ${tail}`;
  }
  return `Removed @${outcome.name} from the board, but I cannot confirm its session stopped: ${outcome.failures.join("; ")}. Its session may still be running. ${before} ${tail}`;
}
async function deliver(runtime, swarm, post, sender, signal) {
  const outcomes = [];
  for (const name2 of post.to) {
    if (name2 === post.from) continue;
    const targetId = name2 === COORDINATOR_NAME ? swarm.coordinatorId : swarm.members.get(name2)?.sessionId;
    if (targetId === void 0) {
      outcomes.push({ name: name2, outcome: "failed", reason: "no session for that name" });
      continue;
    }
    try {
      await runtime.ctx.subagents.sendMessage(
        sender,
        asSessionId(targetId),
        [{ type: "text", text: formatPost(post, runtime.config.maxPostChars) }],
        { signal }
      );
      outcomes.push({ name: name2, sessionId: targetId, outcome: "delivered" });
    } catch (error) {
      const code = errorCode(error);
      outcomes.push({
        name: name2,
        sessionId: targetId,
        outcome: "failed",
        ...code === void 0 ? {} : { code },
        reason: boundReason(errorText(error))
      });
    }
  }
  return outcomes;
}
function describeDelivery(post, resolution) {
  const { delivered, failed } = summarizeDelivery(post.delivery);
  const parts = [`Posted #${post.seq}.`];
  if (delivered.length > 0) {
    parts.push(`Delivered to ${delivered.map((name2) => `@${name2}`).join(", ")}.`);
  } else if (post.to.length === 0) {
    parts.push("No recipients: the post stays on the board for `swarm_read`.");
  } else if (failed.length === 0) {
    parts.push("No member was woken: the post addressed only its sender.");
  }
  if (failed.length > 0) {
    parts.push(
      `Not delivered: ${failed.map((entry) => `${entry.names.map((name2) => `@${name2}`).join(", ")} (${entry.reason})`).join("; ")}.`
    );
  }
  if (resolution.unknown.length > 0) parts.push(`No member named ${resolution.unknown.map((name2) => `@${name2}`).join(", ")}.`);
  if (resolution.killed.length > 0) {
    parts.push(`Already removed, so mentions of ${resolution.killed.map((name2) => `@${name2}`).join(", ")} fail.`);
  }
  return parts.join(" ");
}
function fitPage(posts, input) {
  if (posts.length === 0) return { posts: [], budgetTrimmed: false };
  const lines = posts.map((post) => formatPost(post, input.page.maxChars).length + 1);
  const suffix = new Array(posts.length + 1).fill(0);
  for (let index = posts.length - 1; index >= 0; index -= 1) {
    suffix[index] = (suffix[index + 1] ?? 0) + (lines[index] ?? 0);
  }
  let keep = posts.length;
  const fits = (count) => boardHeader(count, { ...input.page, budgetTrimmed: true }).length + (suffix[posts.length - count] ?? 0) <= input.maxReadChars;
  while (keep > 1 && !fits(keep)) keep -= 1;
  return {
    posts: posts.slice(posts.length - keep),
    // The single kept post can still exceed the budget on its own (framing and
    // a delivery note), and that page still has to say the budget was reached.
    budgetTrimmed: keep < posts.length || !fits(keep)
  };
}
function capacityOf(runtime, agent) {
  try {
    return runtime.ctx.subagents.capacityOf(agent);
  } catch (error) {
    logWarn(runtime, "could not read subagent capacity", error);
    return void 0;
  }
}
async function takenNames(runtime, swarm) {
  const names = /* @__PURE__ */ new Set();
  try {
    const rows = await runtime.ctx.subagents.listDescendants(asSessionId(swarm.coordinatorId));
    for (const row of rows) {
      if (row.kind !== "child" || row.depth !== 1) continue;
      const name2 = rowName(row);
      if (name2 !== void 0) names.add(name2);
    }
  } catch (error) {
    logWarn(runtime, "could not read subagent names", error);
  }
  return names;
}
function childAgentOptions(config, model) {
  const selected = model ?? config.childModel;
  const options = {
    ...selected === void 0 ? {} : { model: selected },
    ...config.childReasoningEffort === void 0 ? {} : { reasoningEffort: config.childReasoningEffort },
    ...config.childMaxTokens === void 0 ? {} : { maxTokens: config.childMaxTokens }
  };
  return Object.keys(options).length === 0 ? void 0 : options;
}
function asRecord(args) {
  if (typeof args !== "object" || args === null || Array.isArray(args)) {
    throw new Error("arguments must be an object");
  }
  return args;
}
function requiredText(value, key, max) {
  if (typeof value !== "string" || value.trim() === "") {
    throw new Error(`${key} must be a non-empty string`);
  }
  if (value.length > max) throw new Error(`${key} is longer than ${max} characters`);
  return value.trim();
}
function optionalText2(value, key, max) {
  if (value === void 0 || value === null) return void 0;
  return requiredText(value, key, max);
}
function optionalInteger2(value, key) {
  if (value === void 0 || value === null) return void 0;
  if (typeof value !== "number" || !Number.isInteger(value)) {
    throw new Error(`${key} must be an integer`);
  }
  return value;
}
function optionalStringList(value, key) {
  if (value === void 0 || value === null) return void 0;
  if (!Array.isArray(value)) throw new Error(`${key} must be an array of strings`);
  return value.map((entry) => {
    if (typeof entry !== "string") throw new Error(`${key} must be an array of strings`);
    return entry;
  });
}
function requiredName(value) {
  if (typeof value !== "string") throw new Error("name must be a string");
  const name2 = value.trim().replace(/^@/, "").toLowerCase();
  const problem = memberNameProblem(name2);
  if (problem !== void 0) throw new Error(`name: ${problem}`);
  return name2;
}
function roleOf(value) {
  if (value === void 0 || value === null) return "worker";
  if (value === "worker" || value === "verifier" || value === "monitor") return value;
  throw new Error("role must be worker, verifier, or monitor");
}

// src/snapshot.ts
var DEFAULT_POSTS = 50;
var DEFAULT_TEXT_CHARS = 800;
var DEFAULT_BRIEF_CHARS = 320;
var OTHERS_LIMIT = 5;
var ACTIVITY_TTL_MS = 1e3;
var RECOVERY_TTL_MS = 5e3;
function parseSnapshotQuery(url) {
  const view = url.searchParams.get("view");
  if (view !== null && view !== "all") return { error: 'view must be "all" when present' };
  const sessionId = url.searchParams.get("sessionId") ?? "";
  if (sessionId !== "" && (sessionId.length > 200 || /\s/.test(sessionId))) {
    return { error: "sessionId must be 1-200 characters without whitespace" };
  }
  if (view === "all" && sessionId !== "") {
    return { error: "view=all cannot be combined with sessionId" };
  }
  const posts = integerParam(url, "posts", DEFAULT_POSTS, 0, 200);
  if ("error" in posts) return posts;
  const text2 = integerParam(url, "text", DEFAULT_TEXT_CHARS, 80, 4e3);
  if ("error" in text2) return text2;
  const brief = integerParam(url, "brief", DEFAULT_BRIEF_CHARS, 40, 2e3);
  if ("error" in brief) return brief;
  return {
    ...sessionId === "" ? {} : { sessionId },
    view: view === "all" || sessionId === "" ? "all" : "conversation",
    posts: posts.value,
    textChars: text2.value,
    briefChars: brief.value
  };
}
function integerParam(url, name2, fallback, min, max) {
  const raw = url.searchParams.get(name2);
  if (raw === null) return { value: fallback };
  if (!/^\d+$/.test(raw)) return { error: `${name2} must be an integer` };
  const value = Number(raw);
  if (value < min || value > max) return { error: `${name2} must be ${String(min)}-${String(max)}` };
  return { value };
}
function createActivityReader(runtime, ttlMs = ACTIVITY_TTL_MS) {
  const cache = /* @__PURE__ */ new Map();
  return async (swarm) => {
    const hit = cache.get(swarm.coordinatorId);
    const now = Date.now();
    if (hit !== void 0 && hit.at + ttlMs > now) return hit.report;
    const report = await memberActivity(runtime, swarm);
    cache.set(swarm.coordinatorId, { at: now, report });
    return report;
  };
}
function createRecoverer(runtime, ttlMs = RECOVERY_TTL_MS) {
  const cache = /* @__PURE__ */ new Map();
  return async (rootId) => {
    const hit = cache.get(rootId);
    const now = Date.now();
    if (hit !== void 0 && hit.at + ttlMs > now) return hit.swarm;
    const swarm = await recoverFromRoot(runtime, rootId);
    cache.set(rootId, { at: now, swarm });
    return swarm;
  };
}
async function readSnapshot(runtime, query, deps) {
  const requested = query.sessionId;
  let swarm = requested === void 0 ? void 0 : runtime.store.for(requested);
  if (swarm === void 0 && requested !== void 0 && query.view === "conversation") {
    swarm = await deps.recover(requested);
  }
  if (query.view === "all" || swarm === void 0) {
    return {
      v: 1,
      generatedAt: runtime.store.now(),
      scope: query.view,
      viewer: viewerOf(void 0, requested),
      swarm: null,
      others: await summarizeOthers(runtime, deps, requested)
    };
  }
  const report = await deps.readActivity(swarm);
  return {
    v: 1,
    generatedAt: runtime.store.now(),
    scope: "conversation",
    viewer: viewerOf(swarm, requested),
    swarm: buildSwarmView(swarm, report, {
      posts: query.posts,
      textChars: query.textChars,
      briefChars: query.briefChars,
      boardLimit: runtime.config.boardLimit
    }),
    others: []
  };
}
function buildSwarmView(swarm, report, options) {
  const members = [...swarm.members.values()].map((member) => memberView(member, report, options.briefChars));
  const board = boardView(swarm, options.boardLimit);
  const held = options.posts === 0 ? [] : swarm.posts.slice(-options.posts);
  const posts = held.map((post) => postView(post, options.textChars));
  return {
    title: swarm.title,
    task: swarm.task,
    provider: swarm.provider,
    status: swarm.closed ? "closed" : "active",
    recovered: swarm.recovered,
    // The placeholders are host text; these flags let the panel replace them
    // with its own localized copy instead of printing a parenthetical.
    recoveredTitle: swarm.title === RECOVERED_TITLE,
    recoveredTask: swarm.task === RECOVERED_TASK,
    createdAt: swarm.createdAt,
    coordinator: {
      sessionId: swarm.coordinatorId,
      name: COORDINATOR_NAME,
      activity: report.activity.get(swarm.coordinatorId) ?? "unknown"
    },
    board,
    counts: countsView(members, posts, board),
    running: members.filter((member) => member.state === "running").map((member) => member.name),
    members,
    posts,
    unreadable: (report.unreadable ?? []).map(unreadableView)
  };
}
function memberView(member, report, briefChars) {
  const activity = report.activity.get(member.sessionId) ?? "unknown";
  const brief = clip(member.brief, briefChars);
  return {
    name: member.name,
    role: member.role,
    state: effectiveState(member, activity),
    activity,
    sessionId: member.sessionId,
    brief,
    briefTruncated: brief !== member.brief,
    briefRecovered: member.brief === RECOVERED_BRIEF,
    createdAt: member.createdAt
  };
}
function boardView(swarm, limit) {
  return {
    written: swarm.nextSeq - 1,
    heldFirst: swarm.posts[0]?.seq ?? 0,
    heldLast: swarm.posts[swarm.posts.length - 1]?.seq ?? 0,
    dropped: swarm.droppedPosts,
    limit
  };
}
function postView(post, textChars) {
  const text2 = clip(post.text, textChars);
  return {
    seq: post.seq,
    from: post.from,
    to: [...post.to],
    text: text2,
    truncated: text2 !== post.text,
    time: post.time,
    notice: post.notice === true,
    delivery: post.delivery.map(deliveryView)
  };
}
function deliveryView(entry) {
  return {
    name: entry.name,
    outcome: entry.outcome,
    ...entry.sessionId === void 0 ? {} : { sessionId: entry.sessionId },
    ...entry.code === void 0 ? {} : { code: entry.code },
    ...entry.reason === void 0 ? {} : { reason: entry.reason }
  };
}
function unreadableView(branch) {
  return {
    sessionId: branch.sessionId,
    reason: branch.reason,
    ...branch.path === void 0 ? {} : { path: branch.path }
  };
}
function countsView(members, posts, board) {
  const count = (predicate) => members.filter(predicate).length;
  return {
    members: {
      total: members.length,
      running: count((member) => member.state === "running"),
      waiting: count((member) => member.state === "waiting"),
      killed: count((member) => member.state === "killed"),
      unknown: count((member) => member.state !== "killed" && member.activity === "unknown")
    },
    posts: posts.length,
    dropped: board.dropped,
    failedDeliveries: posts.reduce(
      (total, post) => total + post.delivery.filter((entry) => entry.outcome === "failed").length,
      0
    )
  };
}
function viewerOf(swarm, sessionId) {
  if (sessionId === void 0) return { role: "outside" };
  if (swarm === void 0) return { sessionId, role: "outside" };
  if (swarm.coordinatorId === sessionId) return { sessionId, role: "coordinator" };
  for (const member of swarm.members.values()) {
    if (member.sessionId === sessionId) return { sessionId, role: "member", member: member.name };
  }
  return { sessionId, role: "outside" };
}
async function summarizeOthers(runtime, deps, exclude) {
  const selected = runtime.store.swarms().filter((swarm) => swarm.coordinatorId !== exclude).map((swarm) => ({ swarm, updatedAt: lastActivityAt(swarm) })).sort((left, right) => right.updatedAt - left.updatedAt).slice(0, OTHERS_LIMIT);
  return await Promise.all(selected.map(async ({ swarm, updatedAt }) => {
    const report = await deps.readActivity(swarm);
    const members = [...swarm.members.values()];
    return {
      title: swarm.title,
      coordinatorSessionId: swarm.coordinatorId,
      status: swarm.closed ? "closed" : "active",
      recovered: swarm.recovered,
      members: members.length,
      running: members.filter((member) => effectiveState(member, report.activity.get(member.sessionId) ?? "unknown") === "running").length,
      updatedAt
    };
  }));
}
function lastActivityAt(swarm) {
  return swarm.posts[swarm.posts.length - 1]?.time ?? swarm.createdAt;
}

// src/web.ts
var SWARM_ROUTE = "/__dsh-swarm-board";
var SNAPSHOT_PATH = `${SWARM_ROUTE}/snapshot`;
function registerSwarmRoute(runtime) {
  const webServer = runtime.ctx.get("webServer");
  if (webServer === void 0 || typeof webServer.register !== "function") {
    runtime.ctx.logger.warn("dsh-swarm-board: no web server is composed, so the swarm panel has no data route");
    return () => {
    };
  }
  const readActivity = createActivityReader(runtime);
  const recover = createRecoverer(runtime);
  return webServer.register({
    kind: "prefix",
    path: SWARM_ROUTE,
    auth: "required",
    async resource(request) {
      const url = new URL(request.url);
      if (url.pathname !== SNAPSHOT_PATH) {
        return json(404, { ok: false, error: "unknown route" });
      }
      const query = parseSnapshotQuery(url);
      if ("error" in query) return json(400, { ok: false, error: query.error });
      try {
        const value = await readSnapshot(runtime, query, { readActivity, recover });
        return json(200, { ok: true, value });
      } catch (error) {
        runtime.ctx.logger.warn("dsh-swarm-board: building the panel snapshot failed: %s", errorText2(error));
        return json(500, { ok: false, error: "snapshot failed" });
      }
    }
  });
}
function json(status, body) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store"
    }
  });
}
function errorText2(error) {
  return error instanceof Error ? error.message : String(error);
}

// src/index.ts
var name = "swarm-board";
var inject = ["tools", "subagents"];
var sharedStore;
function apply(ctx, config) {
  const resolved = resolveConfig(config);
  sharedStore ??= new SwarmStore({ boardLimit: resolved.boardLimit, now: () => Date.now() });
  const store = sharedStore;
  const runtime = { ctx, store, config: resolved };
  for (const tool of createSwarmTools(runtime)) ctx.tools.register(tool);
  ctx.inject(["commands"], (commandCtx) => {
    commandCtx.commands.register(createSwarmCommand(runtime));
  });
  ctx.inject(["webServer"], (webCtx) => {
    const routeRuntime = { ctx: webCtx, store, config: resolved };
    webCtx.effect(() => registerSwarmRoute(routeRuntime), "swarm-board: snapshot route");
  });
}
export {
  apply,
  inject,
  name
};
