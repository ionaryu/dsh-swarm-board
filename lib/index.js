// src/mentions.ts
var COORDINATOR_NAME = "lead";
var COORDINATOR_ALIASES = /* @__PURE__ */ new Set(["lead", "coordinator"]);
var GROUP_ROLES = {
  workers: "worker",
  verifiers: "verifier",
  monitors: "monitor",
  auditors: "auditor"
};
var GROUP_ALIASES = /* @__PURE__ */ new Set(["all", "everyone", ...Object.keys(GROUP_ROLES)]);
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
var MENTION = /(?<![\w@.])@([A-Za-z0-9][A-Za-z0-9_-]*)/g;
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
      for (const member2 of input.members) {
        if (member2.state !== "killed") add(member2.name);
      }
      continue;
    }
    const group = GROUP_ROLES[name2];
    if (group !== void 0) {
      for (const member2 of input.members) {
        if (member2.role === group && member2.state !== "killed") add(member2.name);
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

// src/runtime.ts
var RECOVERED_TITLE = "(recovered swarm)";
var RECOVERED_TASK = "(task text unavailable after reload)";
var RECOVERED_BRIEF = "(brief unavailable after reload; ask the coordinator to restate the work)";
var STOPPED_ROOTS = /* @__PURE__ */ new Set();
var KILLED_SESSIONS = /* @__PURE__ */ new Set();
var MEMORY_LIMIT = 4096;
function remember(memory, id) {
  memory.delete(id);
  memory.add(id);
  if (memory.size <= MEMORY_LIMIT) return;
  const oldest = memory.values().next();
  if (oldest.done !== true) memory.delete(oldest.value);
}
function markStoppedRoot(rootId) {
  remember(STOPPED_ROOTS, rootId);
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
  const restored = await restoreSwarm(runtime, agent.id);
  if (restored !== void 0) {
    if (restored.coordinatorId === agent.id) {
      if (restored.closed) throw stoppedError();
      return restored;
    }
    const member = memberOf(restored, agent.id);
    if (member !== void 0) throw memberCoordinatorError(member);
  }
  const own = rootSwarm(runtime, agent);
  if (own !== void 0) {
    const member = memberOf(own, agent.id);
    if (member !== void 0) throw memberCoordinatorError(member);
    if (own.closed) throw stoppedError();
    throw new Error(
      "this session runs in the swarm's subagent tree but is not a member of its swarm; only the coordinator adds or removes members"
    );
  }
  const recovered = await recoverSwarm(runtime, agent);
  if (recovered !== void 0) {
    if (recovered.name === COORDINATOR_NAME) {
      if (recovered.swarm.closed) throw stoppedError();
      return recovered.swarm;
    }
    throw new Error(
      `this session is @${recovered.name}, a member of the swarm, not its coordinator; only the coordinator adds or removes members`
    );
  }
  throw new Error("this conversation has no active swarm; start one with `/swarm <task>`");
}
async function resolveSwarm(runtime, agent) {
  const known = runtime.store.forCoordinator(agent.id);
  if (known !== void 0) return known;
  const restored = await restoreSwarm(runtime, agent.id);
  if (restored !== void 0) return restored.coordinatorId === agent.id ? restored : void 0;
  const recovered = await recoverSwarm(runtime, agent);
  return recovered !== void 0 && recovered.name === COORDINATOR_NAME ? recovered.swarm : void 0;
}
async function requireMemberSwarm(runtime, agent) {
  const swarm = runtime.store.for(agent.id) ?? await restoreSwarm(runtime, agent.id) ?? rootSwarm(runtime, agent);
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
  const known = runtime.store.forCoordinator(rootId) ?? await restoreSwarm(runtime, rootId);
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
async function restoreSwarm(runtime, sessionId) {
  const files = runtime.files;
  if (files === void 0) return void 0;
  const record = await files.loadForSession(sessionId);
  if (record === void 0) return void 0;
  const coordinatorId = record.swarm.coordinatorId;
  const concurrent = runtime.store.forCoordinator(coordinatorId);
  if (concurrent !== void 0) return concurrent;
  const swarm = runtime.store.restore({
    coordinatorId,
    title: record.swarm.title,
    task: record.swarm.task,
    mode: record.swarm.mode ?? "work",
    provider: record.swarm.provider,
    createdAt: record.swarm.createdAt,
    closed: record.swarm.closed,
    droppedPosts: record.swarm.dropped,
    ballots: (record.swarm.ballots ?? []).map((ballot) => ({
      from: ballot.from,
      ranking: [...ballot.ranking],
      reasons: { ...ballot.reasons },
      at: ballot.at
    })),
    members: record.swarm.members.map((member) => ({
      name: member.name,
      role: member.role,
      sessionId: member.sessionId,
      brief: member.brief,
      ...member.concept === void 0 ? {} : { concept: member.concept },
      createdAt: member.createdAt,
      state: member.state
    })),
    posts: record.swarm.posts.map((post) => ({
      seq: post.seq,
      from: post.from,
      to: [...post.to],
      text: post.text,
      time: post.time,
      ...post.notice === true ? { notice: true } : {},
      delivery: (post.delivery ?? []).map((entry) => ({
        name: entry.name,
        ...entry.sessionId === void 0 ? {} : { sessionId: entry.sessionId },
        outcome: entry.outcome,
        ...entry.code === void 0 ? {} : { code: entry.code },
        ...entry.reason === void 0 ? {} : { reason: entry.reason }
      }))
    }))
  });
  return swarm;
}
async function persistSwarm(runtime, swarm) {
  const files = runtime.files;
  if (files === void 0) return;
  try {
    await files.save(swarm);
  } catch (error) {
    logWarn(runtime, "could not save the swarm board to disk", error);
  }
}
function liveMembers(swarm) {
  return [...swarm.members.values()].filter((member) => member.state !== "killed");
}
function auditorOf(swarm) {
  for (const member of swarm.members.values()) {
    if (member.role === "auditor" && member.state !== "killed") return member;
  }
  return void 0;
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
async function stopMember(runtime, swarm, member, authority) {
  const was = await activityOf(runtime, swarm, member.sessionId);
  runtime.store.killMember(swarm, member.name);
  remember(KILLED_SESSIONS, member.sessionId);
  const failures = [];
  let interrupted = false;
  try {
    runtime.ctx.subagents.interrupt(asSessionId(member.sessionId), authority);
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
  if (provider.continuable !== true) {
    return `subagent provider "${name2}" cannot take a follow-up message, and a member is woken by a mention; the subagent service refuses such a child with "does not accept follow-up input" (NOT_CONTINUABLE). Use a provider that declares continuable, such as "spawn" or "fork".`;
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
  return label === "worker" || label === "verifier" || label === "monitor" || label === "auditor" ? label : void 0;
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
function memberCoordinatorError(member) {
  if (member.state === "killed") return removedError(member.name);
  return new Error(
    `this session is @${member.name}, a member of the swarm, not its coordinator; only the coordinator adds or removes members`
  );
}
function stoppedError() {
  return new Error("this conversation's swarm is stopped; start one with `/swarm <task>`");
}

// src/action-gate.ts
var READ_ONLY_TOOLS = /* @__PURE__ */ new Set([
  "ask_user_question",
  "cache_search",
  "cordis_inspect",
  "domain_search",
  "free_search_test",
  "get_goal",
  "glob",
  "grep",
  "job_list",
  "job_output",
  "list_agents",
  "multi_search",
  "platform_search",
  "present",
  "read",
  "research",
  "skill",
  "swarm_read",
  "swarm_status",
  "todo_write",
  "video_search",
  "wait_agent",
  "weather",
  "web_fetch",
  "web_search"
]);
var READ_ONLY_PREFIXES = ["read_mcp_resource", "list_mcp_resource"];
var PROGRAM_ENTRY_TOOLS = /* @__PURE__ */ new Set(["run_code", "cua_run_code"]);
function isMutating(name2, extra = []) {
  if (READ_ONLY_TOOLS.has(name2) || extra.includes(name2)) return false;
  if (READ_ONLY_PREFIXES.some((prefix) => name2.startsWith(prefix))) return false;
  if (name2.startsWith("swarm_")) return false;
  return true;
}
function actionDecision(runtime, exec) {
  const config = runtime.config;
  if (config.gate !== "plan" || config.gateActions === "off") return void 0;
  if (PROGRAM_ENTRY_TOOLS.has(exec.name)) return void 0;
  const agent = exec.agent;
  const mutating = isMutating(exec.name, config.extraReadOnlyTools);
  if (!mutating) return void 0;
  if (agent === void 0) {
    return refuse(runtime, void 0, exec.name);
  }
  const swarm = runtime.store.forCoordinator(agent.id);
  if (swarm === void 0 || swarm.closed) return void 0;
  if (config.gateActions === "until-approved" && swarm.plan?.state === "approved") return void 0;
  return refuse(runtime, swarm.plan, exec.name);
}
function refuse(runtime, plan, tool) {
  const where = plan === void 0 ? "no plan is submitted" : `plan #${plan.planId} is ${plan.state}`;
  const reason = `the coordinator cannot change the workspace while ${where}. "${tool}" is refused. Submit the work with swarm_plan and let approved members run it, or ask the user with ask_user_question.`;
  if (!runtime.config.gateActionsAsk) return { kind: "deny", reason };
  return {
    kind: "ask",
    reason,
    displayReason: {
      en: `Allow "${tool}" for the coordinator without an approved plan?`,
      ko: `\uC2B9\uC778\uB41C \uACC4\uD68D \uC5C6\uC774 \uCF54\uB514\uB124\uC774\uD130\uC758 "${tool}" \uD638\uCD9C\uC744 \uD5C8\uC6A9\uD560\uAE4C\uC694?`
    }
  };
}
function registerActionGate(ctx, runtime) {
  ctx.on("tools/pre-execute", async (exec, next) => {
    try {
      const decision = actionDecision(runtime, exec);
      return decision ?? next();
    } catch (error) {
      logWarn(runtime, "the action gate failed to judge a call", error);
      return next();
    }
  }, { prepend: true });
}

// src/prompt.ts
function clip(text2, max) {
  if (text2.length <= max) return text2;
  return `${text2.slice(0, Math.max(1, max - 1))}\u2026`;
}
function titleFromTask(task) {
  const firstLine2 = task.split(/\r?\n/, 1)[0] ?? task;
  const flat = firstLine2.replace(/[#*`>]/g, "").replace(/\s+/g, " ").trim();
  return clip(flat === "" ? "swarm" : flat, 60);
}
function coordinatorBrief(input) {
  const survey = input.mode === "survey";
  return [
    `Swarm "${input.title}" is now running in this conversation${survey ? " as a survey swarm" : ""}, and you are its coordinator.`,
    "",
    "Task:",
    input.task,
    "",
    ...survey ? [
      "You do not do the research yourself, and you do not decide the answer. A survey settles its question by the members voting: you define the concepts, relay the work, run the tally, and report it. Split the question into concepts that cannot collide, give each one to its own member with `swarm_add_member`, and keep the swarm moving with `swarm_post`.",
      "",
      "- Every member gets a **concept card** with these five fields: **lens** (the angle it reads the question from), **starting source class** (what it reads first), **prior hypothesis** (what it expects to find), **falsification condition** (what would show it wrong), and **evaluation weighting** (what it counts as evidence). Write that card as the member's `concept`; no two members may share one, and `swarm_add_member` refuses a duplicate.",
      "- A brief states what the member owns, what it must not touch, and what done means, and it names the file path that member writes its findings to. Members start with no memory of this conversation, so put everything they need in the brief.",
      "- Publish the voting rules on the board before anyone votes: peer-only Borda (each ballot ranks the other live members, and no member scores itself), ties are reported and never broken, and a shared first place is never agreement: the tally calls it a collapse when the orders agree under it (re-assign the concepts with `swarm_concept`, which keeps each member and changes only its lens, and run the round again) or convergence when they differ (report it with its dissent instead of spending a round). Every live member votes, the auditor included.",
      "- A round needs at least three live members: with two, each ballot ranks the one other member and both end tied, so `swarm_tally` refuses and there is nothing to report as a decision.",
      "- Wake every voter in one batched round: one `swarm_post` that mentions them all asks for the ballots in the same turn, and a straggler is woken by name.",
      "- Then call `swarm_tally`. Report its table verbatim: every point total, the tie markers, the dissent, and the unanimity alarm when it fires.",
      "- Your only permitted actions are define, relay, tally, report. You do not choose or weight the answer, you do not re-rank the table, and you do not curate the summary: the ballots decide, and the table is what you report."
    ] : [
      "You do not do the technical work yourself. Split the task into pieces that do not collide, give every piece its own member with `swarm_add_member`, and keep the swarm moving with `swarm_post`.",
      "",
      "- One member works on one piece, once, in a fresh context. Never hand a second piece, a later step, or a follow-up assignment to an existing member, even when the same files or track are involved: a long session gets worse as its context grows. New work gets a new member with a new name and its own fresh context.",
      '- Name each member after the one piece it owns (`parser`, `api-tests`, `docs`), not after a broad track that spans several steps. A brief must be finishable in the member\'s one run: do not write a brief that says "this turn only X, wait for my signal for Y". Plan X and Y as separate pieces, each with its own fresh member.',
      "- A brief states what the member owns, what it must not touch, and what done means. Members start with no memory of this conversation, so put everything they need in the brief.",
      "- A member's brief ends when its turn settles: you cannot wake it again. Only another member may mention a settled member, to ask about or fix the piece it already owns. If a member is blocked, finish that work with a fresh member that has what it needs.",
      "- Add a `verifier` member for every two to four workers. It reads the changes, runs the checks itself, and reports concrete failures to the owning member. Each round of verification is its own piece too: later verification gets a fresh verifier member."
    ],
    ...input.gate === void 0 ? [] : [
      "- This swarm is gated: you do not add members directly. `swarm_plan` carries the exact brief every member will start with, plus the user words the plan serves. Give each piece its own plan entry with its own fresh member name; never put several sequential steps in one entry. The runtime posts the plan and wakes @auditor; end your turn, and the verdict wakes you.",
      `- On \`pass\`, start each approved assignment with its own \`swarm_add_member({planId, assignmentId})\`. The brief is fixed by the plan, so there is no way to add one. Never deliver one assignment's brief to a member started for another assignment, and never send a later assignment or step to an existing member with \`swarm_post\` \u2014 the runtime refuses the coordinator's wake of a settled member. Work the plan does not hold is new work: submit a new plan with new assignments and fresh names. On \`object\`, revise the plan with the auditor's \`fix\`; after ${input.gate.maxObjections} objections the plan goes to the user.`,
      "- While a plan is submitted or objected, your own mutating tools are refused. The approved members run the work.",
      ...input.gate.approvalAuthority === "user" ? ["- This swarm approves plans by the user alone: when the auditor passes, the plan still waits, and the user runs `/swarm approve <planId>`. Do not try to start a member before that arrives."] : []
    ],
    ...input.auditor === void 0 ? [] : [
      `- @${input.auditor} is the auditor, and it is already running. It restates the user's request in the user's own terms, then posts one \`AUDIT:\` line for every assignment you announce, naming the member it judged: \`pass\`, or \`object\` with the request words it relies on. The runtime hands it each assignment the moment that member starts, so do not announce the same assignment on the board: every wake costs one more verdict, and a second announcement of one assignment makes it judge that assignment twice. Mention it only to correct an assignment or to answer an objection. Read those lines. On \`object\`, either change the assignment and say what changed, or say in one line why the objection misreads the request; never leave one unanswered. If its \`REQUEST:\` restatement differs from your reading of the task, ask the user which is right before you add workers. Do not add a second auditor.`
    ],
    "- Members coordinate only on the board. `@name` mentions deliver a post and wake that member; `@all` reaches everyone; `swarm_read` shows the history; `swarm_status` lists members and activity.",
    ...survey ? ["- A finished member goes idle rather than away, and mentioning it wakes it again. Its completion notice reaches you as a new turn."] : ["- A settled member stays on the roster as idle, but the coordinator cannot wake it again: only another member may mention it for its own piece. Its completion notice reaches you as a new turn. Remove a settled member when its slot is needed."],
    "- When only waiting remains, end your turn instead of polling. The next board post or completion notice starts a new turn.",
    "",
    "Rules the runtime enforces:",
    `- A member name starts with a lowercase letter and uses only lowercase letters, digits and "-", at most 32 characters. A name is lowercased before it is checked, "_" is refused, and these names are reserved and unusable: ${RESERVED_NAMES.join(", ")}. A name the subagent catalog already holds in this conversation stays taken even after its member is removed.`,
    `- At most ${input.maxMembers} live members at once, the auditor included; a further add is refused until one is removed.`,
    "- In a work swarm the coordinator cannot wake a member whose turn has settled (the auditor is exempt); new work needs a new member with a new name and a fresh context.",
    "- A verifier report must name the exact command it ran and that command's exit status. A report without both is not a verification.",
    "- One auditor per swarm: a second `auditor` is refused.",
    ...survey ? ["- `concept` is required and must be new: two live members may not hold the same one, compared trimmed, lowercased, and single-spaced."] : [],
    "",
    ...survey ? ["Report the tally table verbatim to the user, with the dissent and the unanimity alarm when it fires: what each member concluded, what the ranked table counts, and anything the round could not settle. You do not add a winner of your own."] : ["Report one consolidated result to the user: what changed, how it was verified, and anything the swarm could not finish."],
    `Limits: every member runs in its own subagent session on the "${input.provider}" provider.`
  ].join("\n");
}
function memberBrief(input) {
  const survey = input.mode === "survey";
  const roleRules = {
    worker: [],
    verifier: [
      "As the verifier, read the changes and run the checks yourself. Every report you post must name the exact command you ran and its exit status; a report without both is not a verification. Report concrete failures to the owning member; do not rewrite their work."
    ],
    monitor: [
      "As the monitor, stay idle. If the board goes quiet before the work is finished, post one nudge naming what is still open."
    ],
    auditor: [
      "You are the auditor: your subject is the coordinator, not the work. You cannot block anything \u2014 the coordinator alone decides \u2014 so your only power is to state, in the user's own terms, what was asked and where the swarm has drifted from it.",
      "Your first turn: post one `swarm_post` that starts `REQUEST:` and restates what the user asked for in one to three sentences, then `NOT REQUESTED:` and lists what the task does not ask for. Name no assignments yet, because the coordinator has announced none. Then end your turn.",
      "Every later turn: post exactly one line \u2014 `AUDIT: pass @<who>` when the thing in front of you serves the request and adds nothing, or `AUDIT: object @<who> \u2014 <what diverges> | request: <the words it relies on> | fix: <one line>`. `<who>` is the member whose assignment you judged, or `@lead` for the coordinator's own statement: name exactly one, because your turns can arrive in a different order than the assignments did and the coordinator has to know which one you answered. Then end your turn; a pass needs no explanation.",
      "Object when the coordinator reads the task as something the user did not ask for, when a member is handed work the request never mentioned, when a requirement in the request has no owner, or when one assignment bundles several sequential pieces that one member would work through across turns: each piece needs its own assignment and its own fresh member. Do not object to how the work is done, to its style, or to a preference of your own: an auditor that invents requirements is the same failure in the other direction.",
      "Restate an ignored objection once, with the request line it relies on and the same `@<who>`, then drop it; never repeat an item a third time. That line is your whole report, so do not also write the completion report the rules above ask for.",
      "When the runtime hands you a plan, answer it with `swarm_verdict`, not with a board post: `pass`, or `object` with the user words it violates (`basis`), what diverges (`reason`) and the smallest correction (`fix`). Approve the briefs as written \u2014 what you pass is exactly what the member starts with, and no later turn re-reads it."
    ]
  };
  const roster = input.roster.length === 0 ? ["No other member existed when you were added; the coordinator adds them as the split grows."] : input.roster.map((member) => `- @${member.name} (${member.role})`);
  const surveyRules = [
    ...input.concept === void 0 ? [] : [
      "Your concept is the one above, and it is your whole lens: read, measure, and reason from it, and do not read, restate, or extend another member's concept.",
      "Write your findings to the file path your brief names, and post one digest on the board when that file is complete. Every claim carries its source and how you checked it; a claim without both is not a finding."
    ],
    "Vote when the coordinator wakes you to vote, with `swarm_vote`: rank the other live members by how well their conclusions survive your own falsification condition, best first, each exactly once, and never yourself.",
    "Do not read the ballots of others before you vote. A ballot is private: `swarm_vote` records it in the swarm, the board keeps the discussion, and a tally is the only place a vote becomes visible.",
    "A ballot wake is the one answer that is not a board post: cast it with `swarm_vote` and post no line for it."
  ];
  return [
    `You are @${input.name}, the ${input.role} on swarm "${input.title}". The coordinator is @${COORDINATOR_NAME}.`,
    "",
    "Your brief:",
    input.brief,
    ...survey && input.concept !== void 0 ? [
      "",
      "Your concept card:",
      input.concept
    ] : [],
    "",
    "The swarm task:",
    input.task,
    "",
    "Members at the time you were added:",
    ...roster,
    "",
    "Rules:",
    "- Do only what your brief assigns; leave everything another member owns alone.",
    "- Your brief is your whole job and your first turn is when you do it: finish it now instead of waiting for a later signal from the coordinator. If something blocks you, post exactly what is blocked and end your turn.",
    "- Only the coordinator adds or removes members. You cannot, so ask for a change on the board.",
    "- Talk on the board with `swarm_post`. Mention `@lead` when you are blocked, done, or handing something back; mention a member by `@name` to ask or report. `swarm_read` shows the history.",
    "- Do not message members privately; everything the swarm knows stays on the board.",
    "- When your piece is done, post a short report \u2014 what changed and how you checked it \u2014 then end your turn with a concise summary. The coordinator reads that summary when you settle.",
    ...roleRules[input.role],
    ...survey ? surveyRules : []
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
function formatConceptNotice(name2, title, concept) {
  return [
    `[concept reassigned] @${name2}, swarm "${title}" runs this round under a new concept card.`,
    "",
    "Your new concept card:",
    concept,
    "",
    "Everything else about your assignment stands. Read this card as your whole lens, do not carry over the previous one, and vote on the other members' conclusions with `swarm_vote` when the coordinator wakes you."
  ].join("\n");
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
  const mode = swarm.mode === "survey" ? " (survey)" : "";
  const live = members.filter((member) => member.state !== "killed").length;
  const roster = live === members.length ? `${String(members.length)} member${members.length === 1 ? "" : "s"}` : `${String(members.length)} member${members.length === 1 ? "" : "s"} (${String(live)} live)`;
  const lines = [
    `Swarm "${swarm.title}"${mode} \u2014 ${roster}, ${flags.join(", ")}.`,
    `Task: ${clip(swarm.task.replace(/\s+/g, " ").trim(), 400)}`,
    ...report.plan === void 0 ? [] : [report.plan],
    ...swarm.mode === "survey" ? [ballotLine(swarm)] : [],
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
function ballotLine(swarm) {
  const live = [...swarm.members.values()].filter((member) => member.state !== "killed");
  const missing = live.filter((member) => !swarm.ballots.has(member.name)).map((member) => `@${member.name}`);
  if (live.length === 0) return "Ballots: no live member to vote.";
  if (missing.length === 0) return `Ballots: all ${String(live.length)} live members have voted.`;
  return `Ballots: ${String(live.length - missing.length)} of ${String(live.length)} live members have voted; missing ${missing.join(", ")}.`;
}
function describeBranch(branch, swarm) {
  const where = branch.path === void 0 ? `session ${shortSession(branch.sessionId)}` : `@${branch.path} (session ${shortSession(branch.sessionId)})`;
  const effect = branch.reason === "unsupported" ? "unknown child mode; its readable catalog was still traversed, so its descendants are counted" : branch.sessionId === swarm.coordinatorId ? "the root catalog could not be read, so activity is unknown" : "that branch stopped, so members behind it are not listed or counted";
  return `${where} \u2014 ${branch.reason}: ${effect}`;
}
function shortSession(id) {
  return id.length > 8 ? `${id.slice(0, 8)}\u2026` : id;
}

// src/deliver.ts
async function deliverPost(runtime, swarm, post, sender, signal) {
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
async function sendDirect(runtime, swarm, name2, text2, sender, signal) {
  const targetId = name2 === COORDINATOR_NAME ? swarm.coordinatorId : swarm.members.get(name2)?.sessionId;
  if (targetId === void 0) return { ok: false, reason: "no session for that name" };
  if (targetId === sender.id) return { ok: false, reason: "the sender is the target" };
  try {
    await runtime.ctx.subagents.sendMessage(
      sender,
      asSessionId(targetId),
      [{ type: "text", text: text2 }],
      { signal }
    );
    return { ok: true };
  } catch (error) {
    const code = errorCode(error);
    const reason = boundReason(errorText(error));
    return { ok: false, reason: code === void 0 ? reason : `${code}: ${reason}` };
  }
}

// src/member.ts
async function startMember(runtime, input) {
  const agentOptions = childAgentOptions(runtime.config, input.model);
  const activation = await runtime.ctx.subagents.startActivation({
    provider: input.swarm.provider,
    label: input.role,
    name: input.name,
    parent: input.coordinator,
    signal: input.signal,
    delivery: "parent",
    prompt: [{
      type: "text",
      text: memberBrief({
        name: input.name,
        role: input.role,
        mode: input.swarm.mode,
        title: input.swarm.title,
        task: input.swarm.task,
        brief: input.brief,
        ...input.concept === void 0 ? {} : { concept: input.concept },
        roster: liveMembers(input.swarm).map((member2) => ({ name: member2.name, role: member2.role }))
      })
    }],
    ...agentOptions === void 0 ? {} : { agentOptions },
    ...runtime.config.agentPreset === void 0 ? {} : { agentPreset: runtime.config.agentPreset }
  });
  const member = {
    name: input.name,
    role: input.role,
    sessionId: activation.childId,
    brief: input.brief,
    ...input.concept === void 0 ? {} : { concept: input.concept },
    createdAt: runtime.store.now(),
    state: "running",
    run: activation
  };
  runtime.store.addMember(input.swarm, member);
  runtime.store.append(input.swarm, {
    from: "swarm",
    to: [],
    text: `@${input.name} joined as ${input.role}`,
    time: runtime.store.now(),
    notice: true
  });
  await persistSwarm(runtime, input.swarm);
  const settle3 = (stopReason) => {
    const current = input.swarm.members.get(input.name);
    if (current === void 0 || current.state === "killed") return;
    current.state = "waiting";
    runtime.store.append(input.swarm, {
      from: "swarm",
      to: [],
      text: `@${input.name} settled (${stopReason})`,
      time: runtime.store.now(),
      notice: true
    });
    void persistSwarm(runtime, input.swarm);
  };
  void activation.result.then(
    (result) => settle3(result.stopReason),
    (error) => settle3(`error: ${errorText(error)}`)
  );
  return member;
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
async function takenNames(runtime, coordinatorId) {
  const names = /* @__PURE__ */ new Set();
  try {
    const rows = await runtime.ctx.subagents.listDescendants(asSessionId(coordinatorId));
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

// src/audit.ts
var AUDITOR_BRIEF = "Hold the user's request as the standard. Restate it before work starts, then judge every assignment the coordinator announces: does it serve what the user asked for, and does it add anything the user did not ask for? Report on the board only. Do not do the work, and do not add or remove members.";
function auditWakeText(swarm, joined, maxChars) {
  const roster = liveMembers(swarm).map((member) => `@${member.name} (${member.role})`).join(", ");
  const instruction = `Post one line: \`AUDIT: pass @<who>\`, or \`AUDIT: object @<who> \u2014 <what diverges> | request: <the words it relies on> | fix: <one line>\`. <who> is @${joined.name} when you judge this assignment. Do not do the work.`;
  const budget = Math.max(120, maxChars - roster.length - instruction.length - 80);
  return clip([
    `Assignment announced: @${joined.name} (${joined.role}) \u2014 ${clip(joined.brief, budget)}`,
    `Split now: ${roster}`,
    instruction
  ].join("\n"), maxChars);
}
async function wakeAuditor(runtime, swarm, joined, sender, signal) {
  const auditor = auditorOf(swarm);
  if (auditor === void 0 || auditor.name === joined.name) return void 0;
  const post = runtime.store.append(swarm, {
    from: "swarm",
    to: [auditor.name],
    text: auditWakeText(swarm, joined, runtime.config.maxPostChars),
    time: runtime.store.now()
  });
  const delivery = await deliverPost(runtime, swarm, post, sender, signal);
  const stored = runtime.store.setDelivery(swarm, post, delivery);
  await persistSwarm(runtime, swarm);
  return stored;
}
async function startSwarmAuditor(runtime, swarm, coordinator, signal) {
  if (runtime.config.maxMembers < 2) {
    return {
      problem: `maxMembers is ${runtime.config.maxMembers}, so an auditor would leave no slot for the work`
    };
  }
  try {
    const member = await startMember(runtime, {
      swarm,
      coordinator,
      name: await auditorName(runtime, swarm),
      role: "auditor",
      brief: AUDITOR_BRIEF,
      signal
    });
    return { member };
  } catch (error) {
    logWarn(runtime, "could not start the auditor", error);
    return { problem: errorText(error) };
  }
}
async function auditorName(runtime, swarm) {
  const taken = await takenNames(runtime, swarm.coordinatorId);
  for (let attempt = 1; attempt <= 20; attempt += 1) {
    const name2 = attempt === 1 ? "auditor" : `auditor-${attempt}`;
    if (!taken.has(name2)) return name2;
  }
  throw new Error("every auditor name this conversation could use is already taken in the subagent catalog");
}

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

// src/gate.ts
var WAKE_MAX_CHARS = 12e3;
var BASIS_MAX_CHARS = 1e3;
var TIMERS = /* @__PURE__ */ new WeakMap();
var GLOBAL_TIMERS = {
  setTimeout: (callback, ms) => setTimeout(callback, ms),
  clearTimeout: (handle) => {
    clearTimeout(handle);
  }
};
function planProblem(swarm, draft, runtime) {
  const { config } = runtime;
  if (draft.assignments.length === 0) return "a plan needs at least one assignment";
  const audited = config.auditor || auditorOf(swarm) !== void 0;
  const slots = Math.max(1, config.maxMembers - (audited ? 1 : 0));
  if (draft.assignments.length > slots) {
    return `a plan may hold at most ${slots} assignments here (maxMembers ${config.maxMembers}, the auditor takes one slot)`;
  }
  if (draft.basis.trim() === "") return "basis must quote the part of the user's request this plan serves";
  if (draft.basis.length > BASIS_MAX_CHARS) return `basis is longer than ${BASIS_MAX_CHARS} characters`;
  const ids = /* @__PURE__ */ new Set();
  const names = /* @__PURE__ */ new Set();
  for (const assignment of draft.assignments) {
    if (!/^[a-z][a-z0-9-]{0,31}$/.test(assignment.id)) {
      return `assignment id "${assignment.id}" must start with a lowercase letter and use only lowercase letters, digits or "-" (at most 32 characters)`;
    }
    if (ids.has(assignment.id)) return `assignment id "${assignment.id}" appears twice`;
    ids.add(assignment.id);
    if (names.has(assignment.name)) return `@${assignment.name} appears twice in one plan`;
    names.add(assignment.name);
    if (swarm.members.has(assignment.name)) {
      return `@${assignment.name} is already a member of this swarm; each assignment starts a fresh member in a new context \u2014 give new work a new name`;
    }
    if (assignment.role === "auditor") return "an auditor cannot be planned; the runtime starts it";
    if (assignment.brief.trim() === "") return `assignment ${assignment.id} needs a brief`;
    if (assignment.brief.length > config.maxBriefChars) {
      return `assignment ${assignment.id} brief is longer than ${config.maxBriefChars} characters`;
    }
  }
  return void 0;
}
function clearGateTimers(swarm) {
  const scheduled = TIMERS.get(swarm);
  if (scheduled === void 0) return;
  TIMERS.delete(swarm);
  for (const handle of scheduled.nudges) GLOBAL_TIMERS.clearTimeout(handle);
  if (scheduled.cap !== void 0) GLOBAL_TIMERS.clearTimeout(scheduled.cap);
}
function clearNudgeTimers(swarm) {
  const scheduled = TIMERS.get(swarm);
  if (scheduled === void 0) return;
  for (const handle of scheduled.nudges) GLOBAL_TIMERS.clearTimeout(handle);
  scheduled.nudges.length = 0;
}
async function submitPlan(runtime, swarm, coordinator, draft, signal) {
  if (auditorOf(swarm) === void 0) {
    throw new Error(
      "AUDITOR_OFFLINE: the swarm has no auditor to judge a plan; /swarm stop and start again"
    );
  }
  if (swarm.plan?.state === "submitted") {
    throw new Error(`PLAN_PENDING: plan #${swarm.plan.planId} is still awaiting the auditor`);
  }
  const problem = planProblem(swarm, draft, runtime);
  if (problem !== void 0) throw new Error(`plan refused: ${problem}`);
  const taken = await takenNames(runtime, swarm.coordinatorId);
  for (const assignment of draft.assignments) {
    if (taken.has(assignment.name)) {
      throw new Error(
        `plan refused: @${assignment.name} is already carried by a subagent in this conversation's tree; each assignment starts a fresh member in a new context \u2014 give new work a new name`
      );
    }
  }
  const plan = {
    planId: (swarm.plan?.planId ?? 0) + 1,
    state: "submitted",
    basis: draft.basis.trim(),
    assignments: draft.assignments.map((assignment) => ({
      id: assignment.id,
      name: assignment.name,
      role: assignment.role,
      brief: assignment.brief,
      status: "pending"
    })),
    // Objections are counted across revisions of the plan, not per plan id:
    // an objected plan is revised by a new submission, and a pushback that is
    // never resolved is what escalates.
    objections: swarm.plan?.objections ?? 0,
    submittedAt: runtime.store.now(),
    nudges: 0
  };
  swarm.plan = plan;
  const stored = appendPost(runtime, swarm, {
    from: COORDINATOR_NAME,
    to: [],
    text: clip(`PLAN #${plan.planId}
${planBody(plan)}
Basis: ${plan.basis}`, runtime.config.maxPostChars)
  });
  await persistSwarm(runtime, swarm);
  await wakeAuditorWithPlan(runtime, swarm, coordinator, plan, signal);
  schedule(runtime, swarm, coordinator);
  void stored;
  return {
    plan,
    text: `Plan #${plan.planId} submitted (${plan.assignments.map((a) => a.id).join(", ")}). End your turn: the verdict wakes you.`
  };
}
async function applyVerdict(runtime, swarm, auditor, input, signal) {
  const plan = swarm.plan;
  if (plan === void 0) throw new Error("NO_PLAN: no plan is waiting for a verdict");
  if (plan.planId !== input.planId) {
    throw new Error(
      `PLAN_SUPERSEDED: plan #${input.planId} is no longer live (the current plan is #${plan.planId})`
    );
  }
  if (plan.state !== "submitted") {
    throw new Error(`PLAN_NOT_PENDING: plan #${plan.planId} is already ${plan.state}`);
  }
  if (plan.verdict !== void 0) {
    throw new Error(
      `PLAN_NOT_PENDING: plan #${plan.planId} was already answered (${plan.verdict.verdict}); submit a revised plan with swarm_plan, or approve this one with /swarm approve`
    );
  }
  const basis = input.basis.trim();
  if (basis === "") throw new Error("BASIS_REQUIRED: quote the part of the request the verdict rests on");
  if (input.verdict === "object" && (input.reason === void 0 || input.fix === void 0)) {
    throw new Error("an objection needs both reason (what diverges) and fix (the smallest correction)");
  }
  const by = memberNameOf(swarm, auditor.id) ?? "auditor";
  const verdict = {
    verdict: input.verdict,
    basis,
    at: runtime.store.now(),
    by,
    ...input.reason === void 0 ? {} : { reason: input.reason },
    ...input.fix === void 0 ? {} : { fix: input.fix }
  };
  plan.verdict = verdict;
  if (input.verdict === "pass") {
    if (runtime.config.approvalAuthority === "user") {
      plan.state = "submitted";
      clearNudgeTimers(swarm);
    } else {
      plan.state = "approved";
      plan.objections = 0;
      clearGateTimers(swarm);
    }
  } else {
    clearGateTimers(swarm);
    plan.objections += 1;
    const overLimit = plan.objections >= runtime.config.maxObjections;
    const failFast = overLimit && runtime.config.escalationPolicy === "fail-fast";
    plan.state = failFast ? "unavailable" : overLimit ? "escalated" : "objected";
    if (failFast) {
      plan.unavailable = `escalated after ${plan.objections} objections; this deployment fails fast`;
    }
  }
  const line = input.verdict === "pass" ? `AUDIT: pass @plan#${plan.planId} \u2014 ${clip(basis, 200)}` : `AUDIT: object @plan#${plan.planId} \u2014 ${clip(verdict.reason ?? "", 400)} | basis: ${clip(basis, 200)} | fix: ${clip(verdict.fix ?? "", 200)}`;
  await postAndDeliver(runtime, swarm, auditor, "swarm", [COORDINATOR_NAME], line, signal);
  await persistSwarm(runtime, swarm);
  if (plan.state === "approved") {
    return `Plan #${plan.planId} approved. Add ${plan.assignments.map((a) => a.id).join(", ")} with swarm_add_member.`;
  }
  if (input.verdict === "pass" && runtime.config.approvalAuthority === "user") {
    return `Plan #${plan.planId} passed the auditor and is waiting for the user: they approve it with /swarm approve ${plan.planId}. Nothing starts until they do.`;
  }
  if (plan.state === "escalated") {
    await escalate(runtime, swarm, auditor);
    return `Plan #${plan.planId} objected ${plan.objections} times, so it is escalated to the user. Wait for the user to approve or revise it.`;
  }
  if (plan.state === "unavailable") {
    return `Plan #${plan.planId} objected ${plan.objections} times and this deployment fails fast, so it is unavailable. Stop and report what the user has to decide.`;
  }
  return `Plan #${plan.planId} objected: ${verdict.reason ?? ""} Fix: ${verdict.fix ?? ""} Submit a revised plan with swarm_plan.`;
}
async function approvePlan(runtime, swarm, caller, planId, signal) {
  const plan = swarm.plan;
  if (plan === void 0) throw new Error("no plan is waiting for approval");
  if (runtime.config.approvalAuthority === "auditor") {
    throw new Error(
      "this swarm approves plans by the auditor alone (`approvalAuthority: auditor`); the user cannot override it"
    );
  }
  if (plan.planId !== planId) throw new Error(`plan #${planId} is not the live plan (it is #${plan.planId})`);
  if (plan.state === "approved") return `Plan #${planId} is already approved.`;
  plan.state = "approved";
  plan.unavailable = void 0;
  clearGateTimers(swarm);
  appendPost(runtime, swarm, {
    from: "swarm",
    to: [],
    text: `plan #${plan.planId} approved by the user`,
    notice: true
  });
  await persistSwarm(runtime, swarm);
  notifyCoordinator(runtime, swarm, caller, `The user approved plan #${plan.planId}. Add ${plan.assignments.filter((a) => a.status === "pending").map((a) => a.id).join(", ")} with swarm_add_member.`);
  void signal;
  return `Plan #${planId} approved by the user; the coordinator was told to add its members.`;
}
function takeAssignment(swarm, planId, assignmentId) {
  const plan = swarm.plan;
  if (plan === void 0) throw new Error("PLAN_NOT_APPROVED: submit a plan with swarm_plan first");
  if (plan.planId !== planId) {
    throw new Error(`PLAN_MISMATCH: plan #${planId} was superseded by #${plan.planId}`);
  }
  if (plan.state !== "approved") {
    throw new Error(`PLAN_NOT_APPROVED: plan #${planId} is ${plan.state}, not approved`);
  }
  const assignment = plan.assignments.find((entry) => entry.id === assignmentId);
  if (assignment === void 0) {
    throw new Error(`PLAN_MISMATCH: "${assignmentId}" is not in plan #${planId}`);
  }
  if (assignment.status !== "pending") {
    throw new Error(`ASSIGNMENT_CONSUMED: "${assignmentId}" is already ${assignment.status}; re-submit the plan to run it again`);
  }
  return assignment;
}
function markSpawned(swarm, assignmentId) {
  closeOrOpen(swarm, assignmentId, "spawned");
}
function closeAssignment(swarm, name2) {
  const plan = swarm.plan;
  if (plan === void 0) return;
  for (const assignment of plan.assignments) {
    if (assignment.name === name2 && assignment.status === "spawned") assignment.status = "closed";
  }
}
function planStatusLine(swarm) {
  const plan = swarm.plan;
  if (plan === void 0) return void 0;
  const counts = countAssignments(plan);
  const where = `plan #${plan.planId}: ${plan.state} (${counts})`;
  if (plan.state === "objected") return `${where} \u2014 ${clip(plan.verdict?.fix ?? plan.verdict?.reason ?? "", 200)}`;
  if (plan.state === "unavailable") return `${where} \u2014 ${clip(plan.unavailable ?? "", 200)}`;
  if (plan.state === "submitted") {
    if (plan.verdict?.verdict === "pass") {
      return `${where} \u2014 passed by @${plan.verdict.by}, waiting for the user`;
    }
    const auditor = auditorOf(swarm)?.name ?? "auditor";
    const nudged = plan.nudges > 0 ? ` (${plan.nudges} nudge${plan.nudges === 1 ? "" : "s"})` : "";
    return `${where} \u2014 awaiting @${auditor}${nudged}`;
  }
  if (plan.state === "escalated") return `${where} \u2014 escalated to the user`;
  return where;
}
function planBody(plan) {
  return plan.assignments.map((assignment) => `- ${assignment.id} @${assignment.name} (${assignment.role}): ${assignment.brief}`).join("\n");
}
function countAssignments(plan) {
  const pending = plan.assignments.filter((entry) => entry.status === "pending").length;
  const spawned = plan.assignments.filter((entry) => entry.status === "spawned").length;
  const closed = plan.assignments.filter((entry) => entry.status === "closed").length;
  const parts = [];
  if (spawned > 0) parts.push(`${spawned} spawned`);
  if (pending > 0) parts.push(`${pending} pending`);
  if (closed > 0) parts.push(`${closed} closed`);
  return parts.length === 0 ? "no assignments" : parts.join(", ");
}
async function wakeAuditorWithPlan(runtime, swarm, coordinator, plan, signal) {
  const auditor = auditorOf(swarm);
  if (auditor === void 0) {
    await markUnavailable(runtime, swarm, "the swarm has no auditor to judge the plan", coordinator);
    return;
  }
  const text2 = clip([
    `Plan #${plan.planId} is submitted for approval.`,
    planBody(plan),
    `Basis: ${plan.basis}`,
    "Answer with swarm_verdict: pass, or object with the user words it violates and the smallest fix."
  ].join("\n"), WAKE_MAX_CHARS);
  const result = await sendDirect(runtime, swarm, auditor.name, text2, coordinator, signal);
  if (!result.ok) {
    logWarn(runtime, `could not wake @${auditor.name} with plan #${plan.planId}`, result.reason ?? "delivery refused");
  }
}
function schedule(runtime, swarm, coordinator) {
  clearGateTimers(swarm);
  const timers = runtime.timers ?? GLOBAL_TIMERS;
  const scheduled = { nudges: [] };
  scheduled.nudges.push(timers.setTimeout(() => {
    void runNudge(runtime, swarm, coordinator, timers).catch((error) => {
      logWarn(runtime, "plan nudge failed", error);
    });
  }, runtime.config.verdictIdleNudgeMs));
  scheduled.cap = timers.setTimeout(() => {
    void runHardCap(runtime, swarm, coordinator).catch((error) => {
      logWarn(runtime, "plan timeout failed", error);
    });
  }, runtime.config.approvalTimeoutMs);
  TIMERS.set(swarm, scheduled);
}
async function runNudge(runtime, swarm, coordinator, timers) {
  const plan = swarm.plan;
  if (plan === void 0 || plan.state !== "submitted" || swarm.closed) return;
  if (plan.verdict !== void 0) return;
  const auditor = auditorOf(swarm);
  if (auditor === void 0) {
    await markUnavailable(runtime, swarm, "the auditor is gone", coordinator);
    return;
  }
  const activity = (await memberActivity(runtime, swarm)).activity.get(auditor.sessionId);
  if (activity === "running") {
    scheduleNudge(runtime, swarm, coordinator, timers);
    return;
  }
  if (plan.nudges >= runtime.config.verdictNudges) {
    await markUnavailable(runtime, swarm, `no verdict after ${plan.nudges} nudge${plan.nudges === 1 ? "" : "s"}`, coordinator);
    return;
  }
  plan.nudges += 1;
  await sendDirect(
    runtime,
    swarm,
    auditor.name,
    `Plan #${plan.planId} is still waiting. Call swarm_verdict for plan #${plan.planId}; nothing can start until it is answered.`,
    coordinator,
    new AbortController().signal
  );
  scheduleNudge(runtime, swarm, coordinator, timers);
}
function scheduleNudge(runtime, swarm, coordinator, timers) {
  const handle = timers.setTimeout(() => {
    void runNudge(runtime, swarm, coordinator, timers).catch((error) => {
      logWarn(runtime, "plan nudge failed", error);
    });
  }, runtime.config.verdictIdleNudgeMs);
  const scheduled = TIMERS.get(swarm);
  if (scheduled === void 0) TIMERS.set(swarm, { nudges: [handle] });
  else scheduled.nudges.push(handle);
}
async function runHardCap(runtime, swarm, coordinator) {
  const plan = swarm.plan;
  if (plan === void 0 || plan.state !== "submitted" || swarm.closed) return;
  const waited = `${runtime.config.approvalTimeoutMs}ms`;
  await markUnavailable(
    runtime,
    swarm,
    plan.verdict === void 0 ? `no verdict within ${waited}` : `the auditor passed it and no approval arrived within ${waited}`,
    coordinator
  );
}
async function markUnavailable(runtime, swarm, reason, coordinator) {
  const plan = swarm.plan;
  if (plan === void 0) return;
  plan.state = "unavailable";
  plan.unavailable = reason;
  clearGateTimers(swarm);
  appendPost(runtime, swarm, {
    from: "swarm",
    to: [],
    text: `plan #${plan.planId} is unavailable: ${reason}`,
    notice: true
  });
  await persistSwarm(runtime, swarm);
  if (coordinator !== void 0) {
    notifyCoordinator(runtime, swarm, coordinator, `Plan #${plan.planId} is unavailable (${reason}). Submit a revised plan with swarm_plan, or ask the user to approve it with /swarm approve.`);
  } else {
    steerToCoordinator(runtime, swarm, `Plan #${plan.planId} is unavailable (${reason}). Submit a revised plan with swarm_plan, or ask the user to approve it with /swarm approve.`);
  }
}
async function escalate(runtime, swarm, caller) {
  const plan = swarm.plan;
  if (plan === void 0) return;
  appendPost(runtime, swarm, {
    from: "swarm",
    to: [],
    text: `plan #${plan.planId} escalated: ${plan.objections} objections`,
    notice: true
  });
  await persistSwarm(runtime, swarm);
  notifyCoordinator(runtime, swarm, caller, `Plan #${plan.planId} was objected ${plan.objections} times and is escalated. Ask the user to approve it (/swarm approve) or to revise the request.`);
}
function notifyCoordinator(runtime, swarm, caller, text2) {
  if (caller.id === swarm.coordinatorId) {
    steer(runtime, caller, text2);
    return;
  }
  steerToCoordinator(runtime, swarm, text2, caller);
}
function steerToCoordinator(runtime, swarm, text2, caller) {
  let root;
  try {
    root = caller === void 0 ? void 0 : runtime.ctx.subagents.rootOf(caller);
  } catch (error) {
    logWarn(runtime, "could not reach the coordinator to report the plan", error);
  }
  if (root === void 0 || root.id !== swarm.coordinatorId) {
    logWarn(runtime, "no live coordinator to report the plan", "the root is not resident");
    return;
  }
  steer(runtime, root, text2);
}
function steer(runtime, agent, text2) {
  try {
    agent.steer(swarmMessage(text2, { form: "notice", summary: text2 }));
  } catch (error) {
    logWarn(runtime, "could not steer a plan notice to the coordinator", error);
  }
}
function appendPost(runtime, swarm, input) {
  return runtime.store.append(swarm, {
    from: input.from,
    to: [...input.to],
    text: input.text,
    time: runtime.store.now(),
    ...input.notice === true ? { notice: true } : {}
  });
}
async function postAndDeliver(runtime, swarm, sender, from, to, text2, signal) {
  const post = appendPost(runtime, swarm, {
    from,
    to,
    text: clip(text2, runtime.config.maxPostChars)
  });
  const delivery = await deliverPost(runtime, swarm, post, sender, signal);
  return runtime.store.setDelivery(swarm, post, delivery);
}
function memberNameOf(swarm, sessionId) {
  for (const member of swarm.members.values()) {
    if (member.sessionId === sessionId) return member.name;
  }
  return void 0;
}
function closeOrOpen(swarm, assignmentId, status) {
  const plan = swarm.plan;
  if (plan === void 0) return;
  for (const assignment of plan.assignments) {
    if (assignment.id === assignmentId) assignment.status = status;
  }
}

// src/stop.ts
async function stopSwarm(runtime, swarm, authority) {
  const failures = [];
  let removed = 0;
  let idle = 0;
  for (const member of liveMembers(swarm)) {
    const outcome = await stopMember(runtime, swarm, member, authority);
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
  await persistSwarm(runtime, swarm);
  return { removed, idle, failures };
}

// src/command.ts
function createSwarmCommand(runtime) {
  return {
    name: "swarm",
    description: "Start a swarm: a coordinator splits the task across named members that coordinate on a shared board",
    input: { hint: "<task> | survey <task> | status | stop | approve <planId>" },
    async handler({ agent, rawInput, signal }) {
      const { mode, body } = parseRequest(rawInput.trim());
      const request = body;
      if (request === "" || request === "help") {
        return { kind: "success", text: usage(runtime, await resolveSwarm(runtime, agent)) };
      }
      if (request === "status") {
        const swarm2 = await resolveSwarm(runtime, agent);
        if (swarm2 === void 0) return { kind: "success", text: "No swarm in this conversation." };
        const report = await memberActivity(runtime, swarm2);
        const plan = planStatusLine(swarm2);
        return { kind: "success", text: formatStatus(swarm2, plan === void 0 ? report : { ...report, plan }) };
      }
      if (request === "stop") {
        const swarm2 = await resolveSwarm(runtime, agent);
        if (swarm2 === void 0) return { kind: "success", text: "No swarm in this conversation." };
        if (swarm2.closed) return { kind: "success", text: `Swarm "${swarm2.title}" is already stopped.` };
        return { kind: "success", text: stopText(swarm2, await stopSwarm(runtime, swarm2, { kind: "ancestor", agent })) };
      }
      if (request === "approve" || request.startsWith("approve ")) {
        const swarm2 = await resolveSwarm(runtime, agent);
        if (swarm2 === void 0) return { kind: "success", text: "No swarm in this conversation." };
        if (swarm2.closed) return { kind: "success", text: `Swarm "${swarm2.title}" is already stopped.` };
        const planId = Number.parseInt(request.slice("approve".length).trim(), 10);
        if (!Number.isInteger(planId)) {
          return {
            kind: "error",
            text: "Use `/swarm approve <planId>` with the plan number `/swarm status` shows."
          };
        }
        try {
          return { kind: "success", text: await approvePlan(runtime, swarm2, agent, planId, signal) };
        } catch (error) {
          return { kind: "error", text: `Could not approve plan #${planId}: ${errorText(error)}` };
        }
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
      if (runtime.config.gate === "plan" && !runtime.config.auditor) {
        return {
          kind: "error",
          text: "The plan gate needs an auditor to judge plans: set `auditor: true`, or turn `gate` off."
        };
      }
      const title = titleFromTask(request);
      const swarm = runtime.store.create({
        title,
        task: request,
        mode,
        coordinatorId: agent.id,
        provider: runtime.config.provider
      });
      await persistSwarm(runtime, swarm);
      const auditor = runtime.config.auditor ? await startSwarmAuditor(runtime, swarm, agent, signal) : {};
      if (runtime.config.gate === "plan" && auditor.member === void 0) {
        runtime.store.close(swarm);
        await persistSwarm(runtime, swarm);
        return {
          kind: "error",
          text: `Could not start the swarm: the plan gate needs an auditor to judge plans and none started (${auditor.problem ?? "unknown reason"}).`
        };
      }
      try {
        agent.steer(swarmMessage(
          coordinatorBrief({
            title,
            task: request,
            mode,
            maxMembers: runtime.config.maxMembers,
            provider: runtime.config.provider,
            ...auditor.member === void 0 ? {} : { auditor: auditor.member.name },
            ...runtime.config.gate === "plan" ? {
              gate: {
                maxObjections: runtime.config.maxObjections,
                approvalAuthority: runtime.config.approvalAuthority
              }
            } : {}
          }),
          { form: "instructions" }
        ));
      } catch (error) {
        if (auditor.member !== void 0) {
          await stopMember(runtime, swarm, auditor.member, { kind: "ancestor", agent });
        }
        runtime.store.close(swarm);
        await persistSwarm(runtime, swarm);
        logWarn(runtime, "could not submit the coordinator instructions", error);
        return { kind: "error", text: `Could not start the swarm: ${errorText(error)}` };
      }
      clearStoppedRoot(agent.id);
      const audit = describeAuditor(runtime, auditor);
      const survey = mode === "survey";
      return {
        kind: "success",
        text: `Swarm "${title}" started${survey ? " in survey mode" : ""}.${audit === "" ? "" : ` ${audit}`} ` + (survey ? "Every member gets its own concept, the members vote, and the coordinator applies the tally; use /swarm status to watch it and /swarm stop to end it." : "The coordinator now splits the task into named members on a shared board; use /swarm status to watch it and /swarm stop to end it.")
      };
    }
  };
}
function parseRequest(input) {
  if (input === "survey") return { mode: "survey", body: "" };
  if (input.startsWith("survey ")) return { mode: "survey", body: input.slice("survey".length).trim() };
  return { mode: "work", body: input };
}
function describeAuditor(runtime, auditor) {
  if (auditor.member !== void 0) {
    return `@${auditor.member.name} audits the split against the user's request.`;
  }
  if (!runtime.config.auditor) return "";
  return `No auditor started (${auditor.problem ?? "unknown reason"}), so the split is unaudited.`;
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
    "Swarm: one coordinator runs a task across named members that coordinate on a shared board.",
    "",
    "- `/swarm <task>` starts a swarm for this conversation: the coordinator divides the work.",
    "- `/swarm survey <task>` starts a survey swarm: every member gets its own concept, the members vote, and the coordinator applies the tally.",
    "- `/swarm status` shows members, activity, and the newest post.",
    "- `/swarm stop` stops every member and ends the swarm.",
    "- `/swarm survey` with no task, and `/swarm survey status` and `/swarm survey stop`, mean the same as the plain forms.",
    ...runtime.config.gate === "plan" ? [
      "- `/swarm approve <planId>` approves the pending plan on your authority, without stopping the swarm.",
      "",
      "The plan gate is on: the coordinator submits a plan with the exact member briefs, the auditor answers it, and no member starts until the plan is approved."
    ] : [],
    "",
    `Members run on the "${runtime.config.provider}" subagent provider, at most ${runtime.config.maxMembers} at once.`
  ];
  if (existing !== void 0) {
    lines.push("", `This conversation owns swarm "${existing.title}"${existing.closed ? " (stopped)" : ""}.`);
  }
  return lines.join("\n");
}

// src/config.ts
import { homedir } from "node:os";
import { isAbsolute, join } from "node:path";
var KEYS = [
  "provider",
  "maxMembers",
  "auditor",
  "gate",
  "gateActions",
  "gateActionsAsk",
  "extraReadOnlyTools",
  "approvalAuthority",
  "escalationPolicy",
  "approvalTimeoutMs",
  "verdictIdleNudgeMs",
  "verdictNudges",
  "maxObjections",
  "rejectAuditorRemoval",
  "boardLimit",
  "maxBriefChars",
  "maxTaskChars",
  "maxPostChars",
  "maxReadChars",
  "agentPreset",
  "childModel",
  "childReasoningEffort",
  "childMaxTokens",
  "persist",
  "stateDir",
  "persistDays"
];
function defaultStateDir() {
  const home = process.env.DSH_HOME?.trim();
  const base = home === void 0 || home === "" ? join(homedir(), ".dsh") : home;
  return join(base, "storages", "swarm-board");
}
function resolveConfig(raw) {
  const input = readMapping(raw);
  const agentPreset = optionalText(input.agentPreset, "agentPreset");
  const childModel = optionalText(input.childModel, "childModel");
  const childReasoningEffort = optionalText(input.childReasoningEffort, "childReasoningEffort");
  const childMaxTokens = optionalInteger(input.childMaxTokens, "childMaxTokens");
  const maxReadChars = integer(input.maxReadChars, "maxReadChars", 48e3, 4e3, 2e5);
  const maxPostChars = integer(input.maxPostChars, "maxPostChars", 4e3, 200, 8e3);
  const maxMembers = integer(input.maxMembers, "maxMembers", 8, 1, 32);
  const gate = choice(input.gate, "gate", ["off", "plan"], "off");
  if (maxPostChars > maxReadChars) {
    throw invalid(
      `maxPostChars (${maxPostChars}) must not exceed maxReadChars (${maxReadChars}); one accepted post has to fit one board read`
    );
  }
  if (gate === "plan" && maxMembers < 2) {
    throw invalid(
      `gate "plan" needs maxMembers of at least 2, because the auditor takes one slot and the approved work needs another (got ${String(maxMembers)})`
    );
  }
  return {
    provider: text(input.provider, "provider") ?? "spawn",
    maxMembers,
    auditor: optionalBoolean(input.auditor, "auditor") ?? true,
    gate,
    gateActions: choice(input.gateActions, "gateActions", ["off", "until-approved", "always"], "always"),
    gateActionsAsk: optionalBoolean(input.gateActionsAsk, "gateActionsAsk") ?? false,
    extraReadOnlyTools: stringList(input.extraReadOnlyTools, "extraReadOnlyTools"),
    approvalAuthority: choice(
      input.approvalAuthority,
      "approvalAuthority",
      ["auditor", "user", "escalation"],
      "escalation"
    ),
    escalationPolicy: choice(input.escalationPolicy, "escalationPolicy", ["wait-user", "fail-fast"], "wait-user"),
    approvalTimeoutMs: integer(input.approvalTimeoutMs, "approvalTimeoutMs", 6e5, 5e3, 36e5),
    verdictIdleNudgeMs: integer(input.verdictIdleNudgeMs, "verdictIdleNudgeMs", 45e3, 1e3, 6e5),
    verdictNudges: integer(input.verdictNudges, "verdictNudges", 2, 0, 10),
    maxObjections: integer(input.maxObjections, "maxObjections", 3, 1, 20),
    rejectAuditorRemoval: optionalBoolean(input.rejectAuditorRemoval, "rejectAuditorRemoval") ?? true,
    boardLimit: integer(input.boardLimit, "boardLimit", 200, 20, 2e3),
    maxBriefChars: integer(input.maxBriefChars, "maxBriefChars", 8e3, 200, 2e4),
    maxTaskChars: integer(input.maxTaskChars, "maxTaskChars", 8e3, 200, 2e4),
    maxPostChars,
    maxReadChars,
    ...agentPreset === void 0 ? {} : { agentPreset },
    ...childModel === void 0 ? {} : { childModel },
    ...childReasoningEffort === void 0 ? {} : { childReasoningEffort },
    ...childMaxTokens === void 0 ? {} : { childMaxTokens },
    persist: optionalBoolean(input.persist, "persist") ?? true,
    stateDir: absolutePath(input.stateDir, "stateDir") ?? defaultStateDir(),
    persistDays: integer(input.persistDays, "persistDays", 30, 0, 3650)
  };
}
function optionalBoolean(value, key) {
  if (value === void 0) return void 0;
  if (typeof value !== "boolean") throw invalid(`${key} must be true or false`);
  return value;
}
function choice(value, key, options, fallback) {
  if (value === void 0) return fallback;
  if (typeof value !== "string" || !options.includes(value)) {
    throw invalid(`${key} must be one of ${options.join(", ")}`);
  }
  return value;
}
function stringList(value, key) {
  if (value === void 0) return [];
  if (!Array.isArray(value)) throw invalid(`${key} must be a list of non-empty strings`);
  return value.map((entry) => {
    if (typeof entry !== "string" || entry.trim() === "") {
      throw invalid(`${key} must be a list of non-empty strings`);
    }
    return entry.trim();
  });
}
function absolutePath(value, key) {
  const path = optionalText(value, key);
  if (path === void 0) return void 0;
  if (!isAbsolute(path)) throw invalid(`${key} must be an absolute path`);
  return path;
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

// src/lru.ts
var LruCache = class {
  /**
   * @param limit - most entries kept at once; must be positive.
   */
  constructor(limit) {
    this.limit = limit;
    if (!Number.isInteger(limit) || limit < 1) throw new Error("lru: limit must be a positive integer");
  }
  entries = /* @__PURE__ */ new Map();
  /** Entries currently held. */
  get size() {
    return this.entries.size;
  }
  /**
   * Read one entry, marking it most recently used.
   * @param key - entry key.
   * @returns the value, or `undefined` when absent.
   */
  get(key) {
    const value = this.entries.get(key);
    if (value === void 0) return void 0;
    this.entries.delete(key);
    this.entries.set(key, value);
    return value;
  }
  /**
   * Store one entry, evicting the least recently read when the limit is reached.
   * @param key - entry key.
   * @param value - value to store.
   */
  set(key, value) {
    this.entries.delete(key);
    this.entries.set(key, value);
    if (this.entries.size <= this.limit) return;
    const oldest = this.entries.keys().next();
    if (!oldest.done) this.entries.delete(oldest.value);
  }
  /**
   * Drop one entry.
   * @param key - entry key.
   * @returns whether an entry was held under it.
   */
  delete(key) {
    return this.entries.delete(key);
  }
  /** Drop every entry. */
  clear() {
    this.entries.clear();
  }
};
var TtlLruCache = class {
  /**
   * @param limit - most entries kept at once.
   * @param ttlMs - how long one entry stays usable.
   */
  constructor(limit, ttlMs) {
    this.ttlMs = ttlMs;
    this.entries = new LruCache(limit);
  }
  entries;
  /** Entries currently held, expired or not. */
  get size() {
    return this.entries.size;
  }
  /**
   * Read one unexpired entry.
   * @param key - entry key.
   * @param now - current time in epoch milliseconds.
   * @returns the entry, or `undefined` when absent or expired.
   */
  get(key, now = Date.now()) {
    const hit = this.entries.get(key);
    if (hit === void 0) return void 0;
    if (hit.at + this.ttlMs > now) return hit;
    this.entries.delete(key);
    return void 0;
  }
  /**
   * Store one entry.
   * @param key - entry key.
   * @param value - value to store.
   * @param now - current time in epoch milliseconds.
   */
  set(key, value, now = Date.now()) {
    this.entries.set(key, { at: now, value });
  }
};

// src/sessions.ts
var TAIL_EVENTS = 40;
var BOARD_POSTS_MAX = 400;
var BOARD_CALL_MARGIN = 8;
var BOARD_READ_CONCURRENCY = 8;
var BOARD_CONTEXT_AFTER = 4;
var SNIPPET_CHARS = 160;
var GOAL_CHARS = 320;
var SESSION_FACT_TTL_MS = 5e3;
var SESSION_FACT_CACHE_LIMIT = 32;
var ROOT_HOP_LIMIT = 8;
var POST_TOOL = "swarm_post";
function createSessionFacts(runtime) {
  const currents = new TtlLruCache(SESSION_FACT_CACHE_LIMIT, SESSION_FACT_TTL_MS);
  const goals = new TtlLruCache(SESSION_FACT_CACHE_LIMIT, SESSION_FACT_TTL_MS);
  const boards = new TtlLruCache(SESSION_FACT_CACHE_LIMIT, SESSION_FACT_TTL_MS);
  const roots = new TtlLruCache(SESSION_FACT_CACHE_LIMIT, SESSION_FACT_TTL_MS * 6);
  const service = () => {
    const query = runtime.ctx.get("sessionQuery");
    if (query === void 0 || typeof query.listEvents !== "function" || typeof query.readEvent !== "function") {
      return void 0;
    }
    return query;
  };
  return {
    async current(sessionId) {
      const hit = currents.get(sessionId);
      if (hit !== void 0) return hit.value;
      const query = service();
      if (query === void 0) return null;
      const value = await readCurrent(query, sessionId).catch(() => null);
      currents.set(sessionId, value);
      return value;
    },
    async goal(sessionId) {
      const hit = goals.get(sessionId);
      if (hit !== void 0) return hit.value;
      const query = service();
      if (query === void 0) return void 0;
      const value = await readGoal(query, sessionId).catch(() => void 0);
      goals.set(sessionId, value);
      return value;
    },
    async board(coordinatorId, limit) {
      const hit = boards.get(coordinatorId);
      if (hit !== void 0) return hit.value;
      const query = service();
      if (query === void 0) return void 0;
      const value = await readBoard(query, coordinatorId, limit).catch(() => void 0);
      boards.set(coordinatorId, value);
      return value;
    },
    async root(sessionId) {
      const hit = roots.get(sessionId);
      if (hit !== void 0) return hit.value;
      const query = service();
      if (query === void 0) return sessionId;
      const value = await readRoot(query, sessionId).catch(() => sessionId);
      roots.set(sessionId, value);
      return value;
    }
  };
}
async function readCurrent(query, sessionId) {
  const records = await query.listEvents(sessionId);
  const tail = records.slice(-TAIL_EVENTS);
  for (let index = tail.length - 1; index >= 0; index -= 1) {
    const record = tail[index];
    if (record === void 0) continue;
    if (record.type === "turn/end") {
      return { kind: "idle", label: "", snippet: "", at: record.time };
    }
    if (record.type !== "tool/call" && record.type !== "assistant/message") continue;
    const event = await readOne(query, sessionId, record.seq);
    if (event === void 0) return null;
    if (record.type === "tool/call") {
      const call = toolCallOf(event);
      return call === void 0 ? null : { kind: "tool", label: call.name, snippet: "", at: event.time };
    }
    const text2 = messageTextOf(event.data);
    if (text2 === "") continue;
    return { kind: "message", label: "", snippet: clip(text2, SNIPPET_CHARS), at: event.time };
  }
  return null;
}
async function readGoal(query, sessionId) {
  const records = await query.listEvents(sessionId);
  const users = records.filter((record) => record.type === "user/message");
  const first = users[0];
  if (first === void 0) return void 0;
  const window = await query.readEvent({ sessionId, seq: first.seq });
  const inherited = window.inheritedEventCount ?? 0;
  const candidate = users.find((record) => record.seq >= inherited) ?? first;
  const event = candidate.seq === first.seq ? window.target : await readOne(query, sessionId, candidate.seq);
  const text2 = event === void 0 ? "" : messageTextOf(event.data);
  return text2 === "" ? void 0 : clip(text2, GOAL_CHARS);
}
async function readBoard(query, coordinatorId, limit) {
  const wanted = Math.min(limit, BOARD_POSTS_MAX);
  const candidates = await findPostCandidates(query, coordinatorId, wanted);
  if (candidates.length === 0) return void 0;
  const outcomes = /* @__PURE__ */ new Map();
  const found = [];
  for (let start = 0; start < candidates.length; start += BOARD_READ_CONCURRENCY) {
    const batch = candidates.slice(start, start + BOARD_READ_CONCURRENCY);
    const windows = await Promise.all(batch.map((seq) => readWindow(query, coordinatorId, seq)));
    for (const window of windows) {
      if (window === void 0) continue;
      for (const event of window.events) {
        const outcome = toolResultOf(event);
        if (outcome !== void 0) outcomes.set(outcome.callId, outcome);
      }
      const call = toolCallOf(window.target);
      if (call === void 0 || call.name !== POST_TOOL) continue;
      const parsed = parsePostArguments(call.arguments);
      if (parsed === void 0) continue;
      found.push({ event: window.target, text: parsed.text, to: parsed.to, callId: call.callId });
      if (found.length >= wanted) break;
    }
    if (found.length >= wanted) break;
  }
  if (found.length === 0) return void 0;
  const posts = found.sort((left, right) => left.event.seq - right.event.seq).map((entry) => {
    const recipients = recipientsOf(entry.to, outcomes.get(entry.callId));
    return {
      seq: 0,
      from: COORDINATOR_NAME,
      to: recipients.names,
      text: entry.text,
      time: entry.event.time,
      delivery: recipients.delivery
    };
  });
  return posts.slice(-wanted).map((post, index) => ({ ...post, seq: index + 1 }));
}
async function findPostCandidates(query, sessionId, wanted) {
  const cap = Math.min(wanted + BOARD_CALL_MARGIN, BOARD_POSTS_MAX);
  if (typeof query.filterEvents === "function") {
    try {
      const hits = await query.filterEvents(sessionId, [
        { kind: "type", values: ["tool/call"] },
        { kind: "text", text: POST_TOOL }
      ]);
      const matched = hits.filter((hit) => firstLine(hit.text) === POST_TOOL).map((hit) => hit.seq).sort((left, right) => left - right);
      return matched.slice(-cap).reverse();
    } catch {
    }
  }
  const records = await query.listEvents(sessionId);
  const calls = records.filter((record) => record.type === "tool/call").map((record) => record.seq).sort((left, right) => left - right);
  return calls.slice(-BOARD_POSTS_MAX).reverse();
}
function firstLine(text2) {
  const newline = text2.indexOf("\n");
  return (newline < 0 ? text2 : text2.slice(0, newline)).trim();
}
async function readWindow(query, sessionId, seq) {
  try {
    return await query.readEvent({ sessionId, seq, after: BOARD_CONTEXT_AFTER });
  } catch {
    return void 0;
  }
}
async function readOne(query, sessionId, seq) {
  try {
    return (await query.readEvent({ sessionId, seq })).target;
  } catch {
    return void 0;
  }
}
async function readRoot(query, sessionId) {
  if (typeof query.readTitleSnapshot !== "function") return sessionId;
  let current = sessionId;
  for (let hop = 0; hop < ROOT_HOP_LIMIT; hop += 1) {
    const observation = await query.readTitleSnapshot(current);
    const parent = observation.session.parentSession;
    if (parent === void 0 || parent === "") return current;
    current = parent;
  }
  return current;
}
function parsePostArguments(raw) {
  if (raw === "") return void 0;
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return void 0;
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return void 0;
  const record = parsed;
  if (typeof record.text !== "string" || record.text === "") return void 0;
  const to = Array.isArray(record.to) ? record.to.filter((name2) => typeof name2 === "string") : [];
  return { text: record.text, to };
}
function recipientsOf(declared, outcome) {
  if (outcome === void 0) {
    return { names: dedupe(declared), delivery: [] };
  }
  const parsed = parseDelivery(outcome.text);
  if (outcome.isError) {
    const names2 = parsed.delivered.length + parsed.failed.length > 0 ? dedupe([...parsed.delivered, ...parsed.failed.map((entry) => entry.name)]) : dedupe(declared);
    return {
      names: names2,
      delivery: names2.map((name2) => ({
        name: name2,
        outcome: "failed",
        ...outcome.code === void 0 ? {} : { code: outcome.code },
        ...outcome.reason === void 0 ? {} : { reason: outcome.reason }
      }))
    };
  }
  const names = dedupe([...parsed.delivered, ...parsed.failed.map((entry) => entry.name)]);
  return {
    names: names.length > 0 ? names : dedupe(declared),
    delivery: [
      ...parsed.delivered.map((name2) => ({ name: name2, outcome: "delivered" })),
      ...parsed.failed.map((entry) => ({
        name: entry.name,
        outcome: "failed",
        reason: clip(entry.reason, 120)
      }))
    ]
  };
}
function parseDelivery(text2) {
  const deliveredClause = /Delivered to ([^.]+)\./.exec(text2)?.[1];
  const delivered = deliveredClause === void 0 ? [] : namesIn(deliveredClause);
  const failed = [];
  const marker = text2.indexOf("Not delivered:");
  if (marker >= 0) {
    const clause = text2.slice(marker + "Not delivered:".length);
    const entry = /(@[A-Za-z0-9_-]+(?:,\s*@[A-Za-z0-9_-]+)*)\s*\(((?:[^()]|\([^()]*\))*)\)/g;
    for (const match of clause.matchAll(entry)) {
      const names = namesIn(match[1] ?? "");
      const reason = (match[2] ?? "").trim();
      for (const name2 of names) failed.push({ name: name2, reason });
    }
  }
  return { delivered, failed };
}
function namesIn(list) {
  return list.split(",").map((part) => part.trim().replace(/^@/, "")).filter((name2) => name2 !== "");
}
function dedupe(names) {
  const seen = /* @__PURE__ */ new Set();
  const result = [];
  for (const name2 of names) {
    if (seen.has(name2)) continue;
    seen.add(name2);
    result.push(name2);
  }
  return result;
}
function toolCallOf(event) {
  if (event.type !== "tool/call") return void 0;
  const data = asRecord(event.data);
  if (data === void 0) return void 0;
  const { callId, name: name2, arguments: raw } = data;
  if (typeof callId !== "string" || typeof name2 !== "string") return void 0;
  return { callId, name: name2, arguments: typeof raw === "string" ? raw : "" };
}
function toolResultOf(event) {
  if (event.type !== "tool/result") return void 0;
  const data = asRecord(event.data);
  const message = asRecord(data?.message);
  const source = asRecord(message?.source);
  const callId = typeof message?.toolCallId === "string" ? message.toolCallId : typeof source?.callId === "string" ? source.callId : void 0;
  if (callId === void 0) return void 0;
  const error = asRecord(data?.error);
  return {
    callId,
    isError: message?.isError === true,
    text: messageTextOf(data),
    ...typeof error?.code === "string" ? { code: error.code } : {},
    ...typeof error?.reason === "string" ? { reason: clip(error.reason, 120) } : {}
  };
}
function messageTextOf(data) {
  const record = asRecord(data);
  if (record === void 0) return "";
  const direct = textOfContent(record.content);
  if (direct !== "") return direct;
  const message = asRecord(record.message);
  return message === void 0 ? "" : textOfContent(message.content);
}
function textOfContent(content) {
  if (typeof content === "string") return content.trim();
  if (!Array.isArray(content)) return "";
  const parts = [];
  for (const block of content) {
    const record = asRecord(block);
    if (record?.type === "text" && typeof record.text === "string") parts.push(record.text);
  }
  return parts.join("\n").trim();
}
function asRecord(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? value : void 0;
}

// src/snapshot.ts
var DEFAULT_POSTS = 50;
var DEFAULT_TEXT_CHARS = 800;
var DEFAULT_BRIEF_CHARS = 320;
var ACTIVITY_TTL_MS = 1e3;
var RECOVERY_TTL_MS = 5e3;
var ROUTE_CACHE_LIMIT = 32;
var BODY_BUDGET_BYTES = 256 * 1024;
function sessionIdProblem(sessionId) {
  if (sessionId === "") return "sessionId is required";
  if (sessionId.length > 200 || /\s/.test(sessionId)) {
    return "sessionId must be 1-200 characters without whitespace";
  }
  return void 0;
}
function parseSnapshotQuery(url) {
  const sessionId = url.searchParams.get("sessionId") ?? "";
  const problem = sessionIdProblem(sessionId);
  if (problem !== void 0) return { error: problem };
  const posts = integerParam(url, "posts", DEFAULT_POSTS, 0, 200);
  if ("error" in posts) return posts;
  const text2 = integerParam(url, "text", DEFAULT_TEXT_CHARS, 80, 4e3);
  if ("error" in text2) return text2;
  const brief = integerParam(url, "brief", DEFAULT_BRIEF_CHARS, 40, 2e3);
  if ("error" in brief) return brief;
  return { sessionId, posts: posts.value, textChars: text2.value, briefChars: brief.value };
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
  const cache = new TtlLruCache(ROUTE_CACHE_LIMIT, ttlMs);
  return async (swarm) => {
    const hit = cache.get(swarm.coordinatorId);
    if (hit !== void 0) return hit.value;
    const report = await memberActivity(runtime, swarm);
    cache.set(swarm.coordinatorId, report);
    return report;
  };
}
function createRecoverer(runtime, ttlMs = RECOVERY_TTL_MS) {
  const cache = new TtlLruCache(ROUTE_CACHE_LIMIT, ttlMs);
  return async (rootId) => {
    const known = runtime.store.forCoordinator(rootId);
    if (known !== void 0) return known;
    const hit = cache.get(rootId);
    if (hit !== void 0) return hit.value;
    const swarm = await recoverFromRoot(runtime, rootId);
    if (swarm === void 0) cache.set(rootId, void 0);
    return swarm;
  };
}
async function readSnapshot(runtime, query, deps) {
  const requested = query.sessionId;
  let swarm = runtime.store.for(requested);
  if (swarm === void 0) {
    const rootId = await settle(deps.facts.root(requested), requested);
    swarm = await deps.recover(rootId);
  }
  const generatedAt = runtime.store.now();
  if (swarm === void 0) {
    return { v: 1, generatedAt, viewer: viewerOf(void 0, requested), swarm: null, trim: null };
  }
  const report = await deps.readActivity(swarm);
  const facts = await gatherFacts(runtime, swarm, deps.facts);
  const fitted = fitBudget(swarm, report, facts, {
    posts: query.posts,
    textChars: query.textChars,
    briefChars: query.briefChars,
    boardLimit: runtime.config.boardLimit
  }, deps.bodyBudget ?? BODY_BUDGET_BYTES);
  return {
    v: 1,
    generatedAt,
    viewer: viewerOf(swarm, requested),
    swarm: fitted.view,
    trim: fitted.trim
  };
}
async function gatherFacts(runtime, swarm, facts) {
  const live = [...swarm.members.values()].filter((member) => member.state !== "killed");
  const currents = /* @__PURE__ */ new Map();
  const goals = /* @__PURE__ */ new Map();
  await Promise.all(live.map(async (member) => {
    currents.set(member.sessionId, await settle(facts.current(member.sessionId), null));
    if (member.brief !== RECOVERED_BRIEF) return;
    const goal = await settle(facts.goal(member.sessionId), void 0);
    if (goal !== void 0) goals.set(member.sessionId, goal);
  }));
  const board = swarm.recovered && swarm.posts.length === 0 ? await settle(facts.board(swarm.coordinatorId, runtime.config.boardLimit), void 0) : void 0;
  return {
    current: currents,
    goals,
    ...board === void 0 ? {} : { board }
  };
}
async function settle(reading, fallback) {
  try {
    return await reading;
  } catch {
    return fallback;
  }
}
function fitBudget(swarm, report, facts, requested, budget) {
  let options = requested;
  let view = buildSwarmView(swarm, report, options, facts);
  const fullWindow = view.posts.length;
  for (let step = 0; step < 32 && byteSize(view) > budget; step += 1) {
    if (options.posts > 1) options = { ...options, posts: Math.floor(options.posts / 2) };
    else if (options.posts > 0 && options.textChars > 100) {
      options = { ...options, textChars: Math.floor(options.textChars / 2) };
    } else if (options.briefChars > 80) options = { ...options, briefChars: Math.floor(options.briefChars / 2) };
    else if (options.posts > 0) options = { ...options, posts: 0 };
    else break;
    view = buildSwarmView(swarm, report, options, facts);
  }
  const trimmed = options.posts !== requested.posts || options.textChars !== requested.textChars || options.briefChars !== requested.briefChars;
  if (!trimmed) return { view, trim: null };
  return {
    view,
    trim: {
      droppedPosts: Math.max(0, fullWindow - view.posts.length),
      textChars: options.textChars,
      briefChars: options.briefChars
    }
  };
}
function byteSize(view) {
  return Buffer.byteLength(JSON.stringify(view), "utf8") + 512;
}
function buildSwarmView(swarm, report, options, facts = {}) {
  const rebuilt = swarm.posts.length === 0 && facts.board !== void 0 && facts.board.length > 0;
  const source = rebuilt ? facts.board ?? [] : swarm.posts;
  const board = boardView(swarm, source, rebuilt, options.boardLimit);
  const held = options.posts === 0 ? [] : source.slice(-options.posts);
  const posts = held.map((post) => postView(post, options.textChars));
  const stats = postStatsOf(source);
  const listed = swarm.closed ? [] : [...swarm.members.values()];
  const liveRoster = [...swarm.members.values()].filter((member) => member.state !== "killed");
  const missingBallots2 = liveRoster.filter((member) => !swarm.ballots.has(member.name)).map((member) => member.name);
  const members = listed.map((member) => memberView(member, report, options.briefChars, facts, stats.get(member.name) ?? EMPTY_POST_STATS));
  return {
    title: swarm.title,
    task: swarm.task,
    provider: swarm.provider,
    status: swarm.closed ? "closed" : "active",
    mode: swarm.mode,
    ...swarm.mode === "survey" ? {
      ballots: {
        voted: liveRoster.length - missingBallots2.length,
        live: liveRoster.length,
        missing: missingBallots2
      }
    } : {},
    recovered: swarm.recovered,
    // The placeholders are host text; these flags let the panel replace them
    // with its own localized copy instead of printing a parenthetical.
    recoveredTitle: swarm.title === RECOVERED_TITLE,
    recoveredTask: swarm.task === RECOVERED_TASK,
    boardFromSession: rebuilt,
    restored: swarm.restored,
    createdAt: swarm.createdAt,
    coordinator: {
      sessionId: swarm.coordinatorId,
      name: COORDINATOR_NAME,
      activity: report.activity.get(swarm.coordinatorId) ?? "unknown",
      posts: stats.get(COORDINATOR_NAME) ?? EMPTY_POST_STATS
    },
    board,
    counts: countsView(members, posts, board),
    running: members.filter((member) => member.state === "running").map((member) => member.name),
    members,
    posts,
    unreadable: (report.unreadable ?? []).map(unreadableView)
  };
}
function memberView(member, report, briefChars, facts, posts) {
  const activity = report.activity.get(member.sessionId) ?? "unknown";
  const recoveredBrief = member.brief === RECOVERED_BRIEF;
  const goal = recoveredBrief ? facts.goals?.get(member.sessionId) : void 0;
  const briefSource = goal ?? member.brief;
  const brief = clip(briefSource, briefChars);
  return {
    name: member.name,
    role: member.role,
    state: effectiveState(member, activity),
    activity,
    sessionId: member.sessionId,
    brief,
    briefTruncated: brief !== briefSource,
    briefRecovered: recoveredBrief && goal === void 0,
    briefFromSession: goal !== void 0,
    // A placeholder has no assignment to summarize.
    goalSummary: recoveredBrief && goal === void 0 ? "" : summarizeGoal(briefSource),
    current: facts.current?.get(member.sessionId) ?? null,
    posts,
    createdAt: member.createdAt
  };
}
var GOAL_SUMMARY_CHARS = 120;
var BRIEF_INTRODUCERS = ["your brief:", "own:", "task:"];
var BRIEF_SECTIONS = ["the swarm task:", "members at the time", "rules:"];
function summarizeGoal(brief, max = GOAL_SUMMARY_CHARS) {
  const text2 = brief.replace(/\s+/g, " ").trim();
  if (text2 === "") return "";
  const introduced = afterIntroducer(text2);
  const summary = clipAtWord(introduced ?? firstSentence(text2), max);
  return summary === "" ? clipAtWord(text2, max) : summary;
}
function afterIntroducer(text2) {
  const lower = text2.toLowerCase();
  let best;
  for (const marker of BRIEF_INTRODUCERS) {
    const at = lower.indexOf(marker);
    if (at < 0) continue;
    if (best === void 0 || at < best.at) best = { at, end: at + marker.length };
  }
  if (best === void 0) return void 0;
  const rest = text2.slice(best.end);
  const lowerRest = rest.toLowerCase();
  let stop = rest.length;
  for (const section of BRIEF_SECTIONS) {
    const at = lowerRest.indexOf(section);
    if (at >= 0) stop = Math.min(stop, at);
  }
  return rest.slice(0, stop).trim();
}
function firstSentence(text2) {
  const match = /^(.+?[.!?])(?:\s|$)/.exec(text2);
  return (match?.[1] ?? text2).trim();
}
function clipAtWord(text2, max) {
  const value = text2.trim();
  if (value.length <= max) return value;
  const head = value.slice(0, Math.max(1, max - 1));
  const cut = head.lastIndexOf(" ");
  const kept = cut > 0 ? head.slice(0, cut) : head;
  return `${kept.trimEnd()}\u2026`;
}
var POST_STATS_CHARS = 120;
var EMPTY_POST_STATS = { count: 0, lastAt: null, lastSeq: null, lastText: null };
function postStatsOf(source) {
  const counts = /* @__PURE__ */ new Map();
  const newest = /* @__PURE__ */ new Map();
  for (const post of source) {
    if (post.notice === true) continue;
    counts.set(post.from, (counts.get(post.from) ?? 0) + 1);
    const current = newest.get(post.from);
    if (current === void 0 || post.seq >= current.seq) newest.set(post.from, post);
  }
  const stats = /* @__PURE__ */ new Map();
  for (const [name2, count] of counts) {
    const last = newest.get(name2);
    stats.set(name2, {
      count,
      lastAt: last?.time ?? null,
      lastSeq: last?.seq ?? null,
      lastText: last === void 0 ? null : clip(last.text, POST_STATS_CHARS)
    });
  }
  return stats;
}
function boardView(swarm, source, rebuilt, limit) {
  return {
    written: rebuilt ? source.length : swarm.nextSeq - 1,
    heldFirst: source[0]?.seq ?? 0,
    heldLast: source[source.length - 1]?.seq ?? 0,
    dropped: rebuilt ? 0 : swarm.droppedPosts,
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
  if (swarm === void 0) return { sessionId, role: "outside" };
  if (swarm.coordinatorId === sessionId) return { sessionId, role: "coordinator" };
  for (const member of swarm.members.values()) {
    if (member.sessionId === sessionId) return { sessionId, role: "member", member: member.name };
  }
  return { sessionId, role: "outside" };
}

// src/web.ts
var SWARM_ROUTE = "/__dsh-swarm-board";
var SNAPSHOT_PATH = `${SWARM_ROUTE}/snapshot`;
var STOP_PATH = `${SWARM_ROUTE}/stop`;
var STOP_BODY_LIMIT = 4 * 1024;
var STOP_SNAPSHOT = { posts: 50, textChars: 800, briefChars: 320 };
function registerSwarmRoute(runtime) {
  const webServer = runtime.ctx.get("webServer");
  if (webServer === void 0 || typeof webServer.register !== "function") {
    runtime.ctx.logger.warn("dsh-swarm-board: no web server is composed, so the swarm panel has no data route");
    return () => {
    };
  }
  const deps = {
    readActivity: createActivityReader(runtime),
    recover: createRecoverer(runtime),
    facts: createSessionFacts(runtime)
  };
  const disposeSnapshot = webServer.register({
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
        const value = await readSnapshot(runtime, query, deps);
        return json(200, { ok: true, value });
      } catch (error) {
        runtime.ctx.logger.warn("dsh-swarm-board: building the panel snapshot failed: %s", errorText2(error));
        return json(500, { ok: false, error: "snapshot failed" });
      }
    }
  });
  const disposeStop = webServer.register({
    kind: "exact",
    path: STOP_PATH,
    auth: "required",
    async handler(request, response) {
      await handleStop(runtime, deps, request, response);
    }
  });
  return () => {
    disposeStop();
    disposeSnapshot();
  };
}
function registerProblemRoute(ctx, message) {
  const webServer = ctx.get("webServer");
  if (webServer === void 0 || typeof webServer.register !== "function") return () => {
  };
  return webServer.register({
    kind: "prefix",
    path: SWARM_ROUTE,
    auth: "required",
    async resource() {
      return json(500, { ok: false, error: message });
    }
  });
}
async function handleStop(runtime, deps, request, response) {
  if (request.method !== "POST") {
    sendJson(response, 405, { ok: false, error: "method not allowed" }, { allow: "POST" });
    return;
  }
  if (!sameOrigin(request)) {
    sendJson(response, 403, { ok: false, error: "cross-origin request refused" });
    return;
  }
  const mediaType = (header(request, "content-type") ?? "").split(";")[0]?.trim().toLowerCase() ?? "";
  if (mediaType !== "application/json") {
    sendJson(response, 415, { ok: false, error: "content-type must be application/json" });
    return;
  }
  let payload;
  try {
    payload = JSON.parse(await readBody(request, STOP_BODY_LIMIT));
  } catch (error) {
    if (error instanceof BodyTooLarge) {
      sendJson(response, 413, { ok: false, error: "request body too large" });
      return;
    }
    sendJson(response, 400, { ok: false, error: "invalid JSON body" });
    return;
  }
  const requested = typeof payload === "object" && payload !== null && !Array.isArray(payload) ? payload.sessionId : void 0;
  const problem = typeof requested === "string" ? sessionIdProblem(requested) : "sessionId is required";
  if (problem !== void 0) {
    sendJson(response, 400, { ok: false, error: problem });
    return;
  }
  const sessionId = requested;
  try {
    let swarm = runtime.store.for(sessionId);
    if (swarm === void 0) {
      const rootId = await settle2(deps.facts.root(sessionId), sessionId);
      swarm = await deps.recover(rootId);
    }
    if (swarm === void 0) {
      sendJson(response, 404, { ok: false, error: "no swarm in that conversation" });
      return;
    }
    if (swarm.closed) {
      const snapshot2 = await readSnapshot(runtime, { sessionId, ...STOP_SNAPSHOT }, deps);
      const value2 = { snapshot: snapshot2, stopped: false, alreadyStopped: true, report: null };
      sendJson(response, 200, { ok: true, value: value2 });
      return;
    }
    const report = await stopSwarm(runtime, swarm, { kind: "user" });
    const snapshot = await readSnapshot(runtime, { sessionId, ...STOP_SNAPSHOT }, deps);
    const value = { snapshot, stopped: true, alreadyStopped: false, report };
    sendJson(response, 200, { ok: true, value });
  } catch (error) {
    runtime.ctx.logger.warn("dsh-swarm-board: stopping the swarm failed: %s", errorText2(error));
    sendJson(response, 500, { ok: false, error: "stop failed" });
  }
}
function header(request, name2) {
  const value = request.headers[name2];
  return typeof value === "string" ? value : void 0;
}
function sameOrigin(request) {
  const site = header(request, "sec-fetch-site");
  if (site !== void 0) {
    return site.trim().toLowerCase() === "same-origin";
  }
  const origin = header(request, "origin");
  const host = header(request, "host");
  if (origin === void 0 || host === void 0) return false;
  try {
    return new URL(origin).host.toLowerCase() === host.toLowerCase();
  } catch {
    return false;
  }
}
var BodyTooLarge = class extends Error {
};
function readBody(request, limit) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    let tooLarge = false;
    request.on("data", (chunk) => {
      size += chunk.length;
      if (size > limit) tooLarge = true;
      if (!tooLarge) chunks.push(chunk);
    });
    request.on("end", () => {
      if (tooLarge) reject(new BodyTooLarge("body too large"));
      else resolve(Buffer.concat(chunks).toString("utf8"));
    });
    request.on("error", () => {
      reject(new Error("request body"));
    });
  });
}
async function settle2(reading, fallback) {
  try {
    return await reading;
  } catch {
    return fallback;
  }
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
function sendJson(response, status, body, headers = {}) {
  const payload = JSON.stringify(body);
  response.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "content-length": Buffer.byteLength(payload),
    ...headers
  });
  response.end(payload);
}
function errorText2(error) {
  return error instanceof Error ? error.message : String(error);
}

// src/problem.ts
function registerConfigProblem(ctx, error) {
  const message = `dsh-swarm-board configuration is invalid: ${errorText3(error)}. The plugin did not start, so /swarm and the panel are unavailable until the row's config is fixed.`;
  logError(ctx, message);
  ctx.inject(["commands"], (commandCtx) => {
    commandCtx.commands.register({
      name: "swarm",
      description: "Report the configuration error that stopped the swarm plugin",
      input: { hint: "" },
      async handler() {
        return { kind: "error", text: message };
      }
    });
  });
  ctx.inject(["webServer"], (webCtx) => {
    webCtx.effect(
      () => registerProblemRoute(webCtx, message),
      "swarm-board: configuration problem route"
    );
  });
}
function logError(ctx, message) {
  const logger = ctx.logger;
  try {
    if (typeof logger?.error === "function") logger.error(message);
    else logger?.warn?.(message);
  } catch {
  }
}
function errorText3(error) {
  return error instanceof Error ? error.message : String(error);
}

// src/persist.ts
import { mkdir, readdir, readFile, rename, stat, unlink, writeFile } from "node:fs/promises";
import { basename, join as join2 } from "node:path";
var PERSIST_VERSION = 1;
var DAY_MS = 864e5;
var writeCounter = 0;
var SwarmFiles = class {
  options;
  /** One write chain per file, so two saves never interleave. */
  chains = /* @__PURE__ */ new Map();
  /**
   * @param options - directory, retention, clock, and the warning sink.
   */
  constructor(options) {
    this.options = options;
  }
  /** The directory this collection writes to. */
  get dir() {
    return this.options.dir;
  }
  /**
   * The file one coordinator's board lives in.
   * @param coordinatorId - the coordinator's session id.
   * @returns the absolute path, with path separators and odd characters removed.
   */
  pathFor(coordinatorId) {
    const safe = coordinatorId.replace(/[^A-Za-z0-9._-]/g, "_");
    return join2(this.options.dir, `${safe}.json`);
  }
  /**
   * Read one coordinator's saved board.
   * @param coordinatorId - the coordinator's session id.
   * @returns the record, or undefined when there is none, when it is unreadable,
   * or when it was written by a format this build does not know.
   */
  async load(coordinatorId) {
    return this.readFile(this.pathFor(coordinatorId));
  }
  /**
   * Read the saved board that names one session, coordinator or member.
   * @param sessionId - the session to look up.
   * @returns the record, or undefined when no file mentions that session.
   */
  async loadForSession(sessionId) {
    const own = await this.load(sessionId);
    if (own !== void 0) return own;
    let names;
    try {
      names = await readdir(this.options.dir);
    } catch (error) {
      if (codeOf(error) !== "ENOENT") this.options.warn("could not list the swarm state directory", error);
      return void 0;
    }
    for (const name2 of names) {
      if (!name2.endsWith(".json")) continue;
      const record = await this.readFile(join2(this.options.dir, name2));
      if (record === void 0) continue;
      if (record.swarm.coordinatorId === sessionId) return record;
      if (record.swarm.members.some((member) => member.sessionId === sessionId)) return record;
    }
    return void 0;
  }
  /**
   * Write one swarm's board, replacing the previous file atomically.
   *
   * The save is queued behind any earlier save of the same file so two calls
   * cannot interleave their temporary files; the promise resolves once this
   * board is on disk, which is what makes a returned post durable.
   * @param swarm - the swarm to save.
   * @returns when the file has been replaced, or when a failure was reported.
   */
  async save(swarm) {
    const path = this.pathFor(swarm.coordinatorId);
    const record = recordOf(swarm, this.options.now());
    const previous = this.chains.get(path) ?? Promise.resolve();
    const next = previous.then(async () => {
      await this.write(path, record);
    });
    const settled = next.catch(() => void 0);
    this.chains.set(path, settled);
    try {
      await next;
    } finally {
      if (this.chains.get(path) === settled) this.chains.delete(path);
    }
  }
  /**
   * Delete files older than the retention window.
   *
   * Called once when the plugin mounts: a deployment that keeps its state
   * directory for years still prunes, and a read-only directory only produces
   * one warning.
   * @returns when the sweep finished, whatever it managed to delete.
   */
  async prune() {
    if (this.options.days <= 0) return;
    const cutoff = this.options.now() - this.options.days * DAY_MS;
    let names;
    try {
      names = await readdir(this.options.dir);
    } catch (error) {
      if (codeOf(error) !== "ENOENT") this.options.warn("could not list the swarm state directory to prune it", error);
      return;
    }
    for (const name2 of names) {
      if (!name2.endsWith(".json")) continue;
      const path = join2(this.options.dir, name2);
      try {
        const info = await stat(path);
        if (info.mtimeMs < cutoff) await unlink(path);
      } catch (error) {
        if (codeOf(error) === "ENOENT") continue;
        this.options.warn(`could not prune ${name2} from the swarm state directory`, error);
      }
    }
  }
  /**
   * Read and validate one record.
   * @param path - the file to read.
   * @returns the record, or undefined when it is missing, corrupt, or of an
   * unknown version. A corrupt file is renamed so the next read starts clean.
   */
  async readFile(path) {
    let text2;
    try {
      text2 = await readFile(path, "utf8");
    } catch (error) {
      if (codeOf(error) !== "ENOENT") this.options.warn(`could not read ${path}`, error);
      return void 0;
    }
    let parsed;
    try {
      parsed = JSON.parse(text2);
    } catch (error) {
      this.options.warn(`${path} is not valid JSON, so the board it held was ignored`, error);
      await this.renameCorrupt(path);
      return void 0;
    }
    if (typeof parsed !== "object" || parsed === null || !("v" in parsed)) {
      this.options.warn(`${path} has no format version, so the board it held was ignored`);
      await this.renameCorrupt(path);
      return void 0;
    }
    const version = parsed.v;
    if (version !== PERSIST_VERSION) {
      this.options.warn(`${path} uses format ${String(version)}, which this build does not read; it was ignored`);
      return void 0;
    }
    const record = parsed;
    if (!isRecord(record)) {
      this.options.warn(`${path} is not a swarm board, so it was ignored`);
      await this.renameCorrupt(path);
      return void 0;
    }
    return {
      ...record,
      swarm: {
        ...record.swarm,
        coordinatorId: record.swarm.coordinatorId ?? ownerOf(path),
        dropped: record.swarm.dropped ?? 0,
        // A file written before survey existed is a work swarm with no ballots.
        mode: record.swarm.mode ?? "work",
        ballots: record.swarm.ballots ?? []
      }
    };
  }
  /**
   * Write one record through a temporary file and a rename.
   * @param path - the destination.
   * @param record - the board to write.
   * @returns when the rename finished.
   */
  async write(path, record) {
    const temporary = `${path}.${String(process.pid)}.${String(++writeCounter)}.tmp`;
    try {
      await mkdir(this.options.dir, { recursive: true });
      await writeFile(temporary, `${JSON.stringify(record)}
`, "utf8");
      await renameRetrying(temporary, path);
    } catch (error) {
      this.options.warn(`could not save the swarm board to ${path}`, error);
      try {
        await unlink(temporary);
      } catch {
      }
    }
  }
  /**
   * Move an unreadable file aside so it is read once, not on every load.
   * @param path - the file to rename.
   * @returns when the rename finished.
   */
  async renameCorrupt(path) {
    try {
      await rename(path, `${path}.corrupt`);
    } catch (error) {
      if (codeOf(error) === "ENOENT") return;
      this.options.warn(`could not move the unreadable swarm file ${path} aside`, error);
    }
  }
};
function recordOf(swarm, savedAt) {
  return {
    v: PERSIST_VERSION,
    savedAt,
    swarm: {
      coordinatorId: swarm.coordinatorId,
      title: swarm.title,
      task: swarm.task,
      provider: swarm.provider,
      createdAt: swarm.createdAt,
      closed: swarm.closed,
      dropped: swarm.droppedPosts,
      members: [...swarm.members.values()].map((member) => ({
        name: member.name,
        role: member.role,
        sessionId: member.sessionId,
        brief: member.brief,
        // A work swarm records no concept unless one was given to the member.
        ...member.concept === void 0 ? {} : { concept: member.concept },
        createdAt: member.createdAt,
        state: member.state
      })),
      posts: swarm.posts.map((post) => postOf(post)),
      // The new fields stay out of the file when they carry nothing, so a work
      // swarm writes the same record it wrote before survey existed.
      ...swarm.mode === "work" ? {} : { mode: swarm.mode },
      ...swarm.ballots.size === 0 ? {} : { ballots: [...swarm.ballots.values()].map((ballot) => ballotOf(ballot)) }
    }
  };
}
function ballotOf(ballot) {
  return {
    from: ballot.from,
    ranking: [...ballot.ranking],
    reasons: { ...ballot.reasons },
    at: ballot.at
  };
}
function postOf(post) {
  const record = {
    seq: post.seq,
    from: post.from,
    to: [...post.to],
    text: post.text,
    time: post.time,
    ...post.notice === true ? { notice: true } : {}
  };
  return post.delivery.length === 0 ? record : {
    ...record,
    delivery: post.delivery.map((entry) => ({
      name: entry.name,
      ...entry.sessionId === void 0 ? {} : { sessionId: entry.sessionId },
      outcome: entry.outcome,
      ...entry.code === void 0 ? {} : { code: entry.code },
      ...entry.reason === void 0 ? {} : { reason: entry.reason }
    }))
  };
}
function isRecord(record) {
  const swarm = record.swarm;
  if (swarm === null || typeof swarm !== "object") return false;
  if (swarm.coordinatorId !== void 0 && (typeof swarm.coordinatorId !== "string" || swarm.coordinatorId === "")) return false;
  if (swarm.dropped !== void 0 && !(Number.isInteger(swarm.dropped) && swarm.dropped >= 0)) return false;
  if (swarm.mode !== void 0 && swarm.mode !== "work" && swarm.mode !== "survey") return false;
  if (typeof swarm.title !== "string" || typeof swarm.task !== "string") return false;
  if (typeof swarm.provider !== "string" || typeof swarm.createdAt !== "number") return false;
  if (typeof swarm.closed !== "boolean") return false;
  if (!Array.isArray(swarm.members) || !Array.isArray(swarm.posts)) return false;
  for (const member of swarm.members) {
    if (typeof member?.name !== "string" || typeof member.sessionId !== "string") return false;
    if (!isMemberRole(member.role)) return false;
    if (member.state !== "running" && member.state !== "waiting" && member.state !== "killed") return false;
    if (typeof member.brief !== "string" || typeof member.createdAt !== "number") return false;
    if (member.concept !== void 0 && (typeof member.concept !== "string" || member.concept === "")) return false;
  }
  if (swarm.ballots !== void 0) {
    if (!Array.isArray(swarm.ballots)) return false;
    for (const ballot of swarm.ballots) {
      if (ballot === null || typeof ballot !== "object") return false;
      if (typeof ballot.from !== "string" || ballot.from === "") return false;
      if (typeof ballot.at !== "number") return false;
      if (!Array.isArray(ballot.ranking)) return false;
      if (!ballot.ranking.every((name2) => typeof name2 === "string" && name2 !== "")) return false;
      if (ballot.reasons === null || typeof ballot.reasons !== "object" || Array.isArray(ballot.reasons)) return false;
      if (Object.values(ballot.reasons).some((reason) => typeof reason !== "string")) return false;
    }
  }
  for (const post of swarm.posts) {
    if (typeof post?.seq !== "number" || typeof post.from !== "string" || typeof post.text !== "string") return false;
    if (typeof post.time !== "number" || !Array.isArray(post.to)) return false;
    if (!post.to.every((name2) => typeof name2 === "string")) return false;
    if (post.notice !== void 0 && post.notice !== true) return false;
    if (post.delivery === void 0) continue;
    if (!Array.isArray(post.delivery)) return false;
    for (const entry of post.delivery) {
      if (entry === null || typeof entry !== "object") return false;
      if (typeof entry.name !== "string") return false;
      if (entry.outcome !== "delivered" && entry.outcome !== "failed") return false;
      if (entry.sessionId !== void 0 && typeof entry.sessionId !== "string") return false;
      if (entry.code !== void 0 && typeof entry.code !== "string") return false;
      if (entry.reason !== void 0 && typeof entry.reason !== "string") return false;
    }
  }
  return true;
}
function isMemberRole(value) {
  return value === "worker" || value === "verifier" || value === "monitor" || value === "auditor";
}
async function renameRetrying(temporary, path) {
  for (let attempt = 0; ; attempt += 1) {
    try {
      await rename(temporary, path);
      return;
    } catch (error) {
      const code = codeOf(error);
      const retryable = code === "EPERM" || code === "EBUSY" || code === "EACCES";
      if (!retryable || attempt >= 2) throw error;
      await new Promise((resolve) => {
        setTimeout(resolve, 10 * (attempt + 1));
      });
    }
  }
}
function ownerOf(path) {
  const name2 = basename(path);
  return name2.endsWith(".json") ? name2.slice(0, -".json".length) : name2;
}
function codeOf(error) {
  if (typeof error !== "object" || error === null || !("code" in error)) return void 0;
  const code = error.code;
  return typeof code === "string" ? code : void 0;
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
      mode: input.mode ?? "work",
      coordinatorId: input.coordinatorId,
      provider: input.provider,
      createdAt: this.now(),
      members: /* @__PURE__ */ new Map(),
      ballots: /* @__PURE__ */ new Map(),
      posts: [],
      closed: false,
      nextSeq: 1,
      droppedPosts: 0,
      recovered: input.recovered ?? false,
      restored: input.restored ?? false,
      ...input.unreadable === void 0 ? {} : { unreadable: input.unreadable }
    };
    this.byCoordinator.set(input.coordinatorId, swarm);
    return swarm;
  }
  /**
   * Rebuild a swarm from its saved record.
   *
   * The sequence counter continues after the newest saved post, so a restored
   * board keeps numbering without reusing a number a member already saw.
   * @param input - the saved fields and the posts the file held.
   * @returns the restored swarm, indexed for its coordinator and members.
   */
  restore(input) {
    const swarm = {
      title: input.title,
      task: input.task,
      mode: input.mode ?? "work",
      coordinatorId: input.coordinatorId,
      provider: input.provider,
      createdAt: input.createdAt,
      members: /* @__PURE__ */ new Map(),
      ballots: new Map((input.ballots ?? []).map((ballot) => [ballot.from, ballot])),
      posts: [...input.posts],
      closed: input.closed,
      nextSeq: (input.posts.at(-1)?.seq ?? 0) + 1,
      droppedPosts: input.droppedPosts ?? 0,
      recovered: false,
      restored: true
    };
    this.byCoordinator.set(input.coordinatorId, swarm);
    for (const member of input.members) {
      swarm.members.set(member.name, member);
      if (member.state !== "killed") this.byMember.set(member.sessionId, swarm);
    }
    this.trim(swarm);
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
   * what makes a later tool call from that session unreachable. A ballot the
   * member cast goes with it: a removed member is no longer part of the round.
   * @param swarm - the owning swarm.
   * @param name - the member to remove.
   * @returns the removed member, or undefined when no member has that name.
   */
  killMember(swarm, name2) {
    const member = swarm.members.get(name2);
    if (member === void 0) return void 0;
    member.state = "killed";
    swarm.ballots.delete(name2);
    if (this.byMember.get(member.sessionId) === swarm) this.byMember.delete(member.sessionId);
    return member;
  }
  /**
   * Record one ballot, replacing the voter's earlier one.
   * @param swarm - the owning swarm.
   * @param ballot - the ballot as its author cast it.
   */
  recordBallot(swarm, ballot) {
    swarm.ballots.set(ballot.from, ballot);
  }
  /**
   * Replace one live member's concept card.
   *
   * A survey re-runs a round with new lenses, and a member that already exists
   * can take the new card: only the member record changes, so the session keeps
   * its history instead of being torn down and started again.
   * @param swarm - the owning swarm.
   * @param name - the member whose card changes.
   * @param concept - the new card, already validated as distinct.
   * @returns the member, or undefined when no live member has that name.
   */
  setConcept(swarm, name2, concept) {
    const member = swarm.members.get(name2);
    if (member === void 0 || member.state === "killed") return void 0;
    member.concept = concept;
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

// src/survey.ts
var BALLOT_REASON_MAX_CHARS = 200;
var LAST_TALLY = /* @__PURE__ */ new WeakMap();
function normalizeConcept(concept) {
  return concept.replace(/\s+/g, " ").trim().toLowerCase();
}
function conceptProblem(swarm, concept) {
  const normalized = normalizeConcept(concept);
  for (const member of liveMembers(swarm)) {
    if (member.concept === void 0) continue;
    if (normalizeConcept(member.concept) === normalized) {
      return `@${member.name} already holds that concept; every member of a survey needs its own concept card`;
    }
  }
  return void 0;
}
function readBallot(swarm, voter, raw) {
  if (!Array.isArray(raw.ranking)) throw new Error("ranking must be an array of member names");
  const candidates = ballotCandidates(swarm, voter);
  const ranking = [];
  for (const entry of raw.ranking) {
    if (typeof entry !== "string" || entry.trim() === "") {
      throw new Error("ranking must be an array of member names");
    }
    const name2 = entry.trim().replace(/^@/, "").toLowerCase();
    if (name2 === voter) {
      throw new Error(`ranking must not include you (@${voter}): a ballot ranks the other live members`);
    }
    if (ranking.includes(name2)) throw new Error(`ranking lists @${name2} twice`);
    const member = swarm.members.get(name2);
    if (member === void 0 || member.state === "killed") {
      throw new Error(`ranking names @${name2}, which is not a live member of this swarm`);
    }
    ranking.push(name2);
  }
  const missing = candidates.filter((name2) => !ranking.includes(name2));
  if (missing.length > 0) {
    throw new Error(
      `ranking must rank every other live member exactly once; missing ${missing.map((name2) => `@${name2}`).join(", ")}`
    );
  }
  return { ranking, reasons: readReasons(raw.reasons, ranking) };
}
function ballotCandidates(swarm, voter) {
  return liveMembers(swarm).filter((member) => member.name !== voter).map((member) => member.name);
}
function missingBallots(swarm) {
  return liveMembers(swarm).filter((member) => !swarm.ballots.has(member.name)).map((member) => member.name);
}
function staleBallots(swarm) {
  const live = liveMembers(swarm);
  const names = live.map((member) => member.name);
  return live.filter((member) => {
    const ballot = swarm.ballots.get(member.name);
    if (ballot === void 0) return false;
    const candidates = names.filter((name2) => name2 !== member.name);
    return ballot.ranking.length !== candidates.length || candidates.some((name2) => !ballot.ranking.includes(name2));
  }).map((member) => member.name);
}
var COLLAPSE_AGREEMENT = 0.75;
function tallyOf(swarm) {
  const voters = liveMembers(swarm).map((member) => member.name);
  const ballots = voters.flatMap((name2) => {
    const ballot = swarm.ballots.get(name2);
    return ballot === void 0 ? [] : [ballot];
  });
  const points = new Map(voters.map((name2) => [name2, 0]));
  const firstPlaces = new Map(voters.map((name2) => [name2, 0]));
  const ranked = new Map(voters.map((name2) => [name2, 0]));
  const last = new Map(voters.map((name2) => [name2, []]));
  const notFirst = new Map(voters.map((name2) => [name2, []]));
  for (const ballot of ballots) {
    const size = ballot.ranking.length;
    ballot.ranking.forEach((name2, position) => {
      if (!points.has(name2)) return;
      points.set(name2, (points.get(name2) ?? 0) + size - position);
      ranked.set(name2, (ranked.get(name2) ?? 0) + 1);
      if (position === 0) firstPlaces.set(name2, (firstPlaces.get(name2) ?? 0) + 1);
      else notFirst.get(name2)?.push(ballot.from);
      if (position === size - 1) last.get(name2)?.push(ballot.from);
    });
  }
  const ordered = [...voters].sort((left, right) => {
    const difference = (points.get(right) ?? 0) - (points.get(left) ?? 0);
    return difference !== 0 ? difference : voters.indexOf(left) - voters.indexOf(right);
  });
  const candidates = [];
  let rank = 0;
  let previous;
  for (const [index, name2] of ordered.entries()) {
    const current = points.get(name2) ?? 0;
    if (previous === void 0 || current !== previous) rank = index + 1;
    previous = current;
    candidates.push({
      name: name2,
      points: current,
      firstPlaces: firstPlaces.get(name2) ?? 0,
      rankedBy: ranked.get(name2) ?? 0,
      rank,
      tied: voters.filter((other) => (points.get(other) ?? 0) === current).length > 1,
      last: last.get(name2) ?? [],
      notFirst: notFirst.get(name2) ?? []
    });
  }
  const scoredBy = Math.max(0, voters.length - 1);
  const unanimousNames = ballots.length > 1 ? voters.filter((name2) => (ranked.get(name2) ?? 0) > 0 && firstPlaces.get(name2) === ranked.get(name2)) : [];
  const unanimous = ballots.length === 0 ? void 0 : unanimousNames.length === 1 ? unanimousNames[0] : void 0;
  const orderAgreement = agreementOf(ballots);
  const alarm = unanimous === void 0 ? "none" : orderAgreement !== void 0 && orderAgreement >= COLLAPSE_AGREEMENT ? "collapse" : "convergence";
  return {
    voters,
    candidates,
    scoredBy,
    maxPoints: scoredBy * scoredBy,
    ballots,
    alarm,
    ...orderAgreement === void 0 ? {} : { orderAgreement },
    ...unanimous === void 0 ? {} : { unanimousFirst: unanimous }
  };
}
function formatTally(swarm, tally, maxChars) {
  const perBallot = Math.max(0, tally.voters.length - 1);
  const lines = [
    `Tally of survey swarm "${swarm.title}": ${tally.voters.length} live members voted, ${tally.ballots.length} ballots, each ranking ${perBallot} candidate${perBallot === 1 ? "" : "s"}.`,
    `Peer-only Borda: a ballot ranks the live members other than its author, and for a ballot over M candidates rank position r (0-based) earns M - r, so no candidate is scored by its own ballot. A candidate can reach ${tally.maxPoints} points here.`,
    "",
    "Ballots:",
    ...tally.ballots.map((ballot) => ballotLine2(ballot, maxChars)),
    "",
    "Ranking (ties are reported, never broken: equal points share a rank, and the order inside a tie is join order and means nothing):",
    ...tally.candidates.map((candidate) => candidateLine(candidate, tally.scoredBy)),
    ...tally.orderAgreement === void 0 ? ["Order agreement below the first place: not measurable, because no two ballots ranked two candidates in common."] : [`Order agreement below the first place: ${tally.orderAgreement.toFixed(2)} (mean pairwise agreement over the candidates two ballots both rank; 1 is the same order).`],
    "",
    "Dissent (which voters ranked each candidate last, and which did not rank it first):",
    ...tally.candidates.map((candidate) => dissentLine(candidate, tally.scoredBy))
  ];
  if (tally.alarm !== "none" && tally.unanimousFirst !== void 0) {
    const rankedBy = tally.candidates.find((candidate) => candidate.name === tally.unanimousFirst)?.rankedBy ?? 0;
    const agreement = tally.orderAgreement === void 0 ? "the ballots share too few candidates to compare their orders" : `the mean order agreement below it is ${tally.orderAgreement.toFixed(2)}`;
    const shared = `every ballot that ranked @${tally.unanimousFirst} put it first (${String(rankedBy)} of ${String(tally.scoredBy)})`;
    const warning = "Not a result to report as agreement either way.";
    lines.push("", tally.alarm === "collapse" ? `Collapse alarm: ${shared}, and ${agreement}: the orders agree, so the lenses produced one answer. ${warning} Re-assign the concept cards so they diverge and run the round again.` : `Convergence alarm: ${shared}, but ${agreement}: the lenses stayed apart and still landed on the same first choice. ${warning} Report the concentration and the dissent, and ask the user before spending another round, because new concept cards are unlikely to change a shared top choice.`);
  }
  return lines.join("\n");
}
function tallySignature(swarm) {
  return [...swarm.ballots.values()].map((ballot) => `${ballot.from}:${String(ballot.at)}:${ballot.ranking.join(",")}`).sort().join("\n");
}
function tallyRepeated(swarm) {
  return LAST_TALLY.get(swarm) === tallySignature(swarm);
}
function markTallied(swarm) {
  LAST_TALLY.set(swarm, tallySignature(swarm));
}
function ballotLine2(ballot, maxChars) {
  const ranking = ballot.ranking.length === 0 ? "(no other live member to rank)" : ballot.ranking.map((name2) => `@${name2}`).join(" > ");
  const reasons = Object.entries(ballot.reasons).map(([name2, reason]) => `@${name2}: ${reason}`).join("; ");
  return clip(`- @${ballot.from}: ${ranking}${reasons === "" ? "" : ` (${reasons})`}`, maxChars);
}
function candidateLine(candidate, scoredBy) {
  const tie = candidate.tied ? " (tied)" : "";
  return `${String(candidate.rank)}. @${candidate.name} \u2014 ${String(candidate.points)} points, first on ${String(candidate.firstPlaces)} of ${String(scoredBy)} ballots${tie}`;
}
function dissentLine(candidate, scoredBy) {
  const last = candidate.last.length === 0 ? "" : ` (${candidate.last.map((name2) => `@${name2}`).join(", ")})`;
  const notFirst = candidate.notFirst.length === 0 ? "" : ` (${candidate.notFirst.map((name2) => `@${name2}`).join(", ")})`;
  return `- @${candidate.name}: ranked last on ${String(candidate.last.length)} of ${String(scoredBy)} ballots${last}; not first on ${String(candidate.notFirst.length)} of ${String(scoredBy)} ballots${notFirst}.`;
}
function agreementOf(ballots) {
  const scores = [];
  for (let left = 0; left < ballots.length; left += 1) {
    for (let right = left + 1; right < ballots.length; right += 1) {
      const first = ballots[left];
      const second = ballots[right];
      const position = new Map(second.ranking.map((name2, at) => [name2, at]));
      const shared = first.ranking.filter((name2) => position.has(name2));
      if (shared.length < 2) continue;
      let concordant = 0;
      let discordant = 0;
      for (let above = 0; above < shared.length; above += 1) {
        for (let below = above + 1; below < shared.length; below += 1) {
          const one = shared[above];
          const other = shared[below];
          const firstOrder = first.ranking.indexOf(one) - first.ranking.indexOf(other);
          const secondOrder = (position.get(one) ?? 0) - (position.get(other) ?? 0);
          if (firstOrder === 0 || secondOrder === 0) continue;
          if (Math.sign(firstOrder) === Math.sign(secondOrder)) concordant += 1;
          else discordant += 1;
        }
      }
      const pairs = concordant + discordant;
      if (pairs > 0) scores.push((concordant - discordant) / pairs);
    }
  }
  if (scores.length === 0) return void 0;
  const mean = scores.reduce((sum, value) => sum + value, 0) / scores.length;
  return (mean + 1) / 2;
}
function readReasons(value, ranking) {
  if (value === void 0 || value === null) return {};
  if (typeof value !== "object" || Array.isArray(value)) {
    throw new Error("reasons must be an object mapping a ranked member name to one sentence");
  }
  const reasons = {};
  for (const [key, entry] of Object.entries(value)) {
    const name2 = key.trim().replace(/^@/, "").toLowerCase();
    if (!ranking.includes(name2)) throw new Error(`reasons names @${name2}, which is not in your ranking`);
    if (typeof entry !== "string" || entry.trim() === "") {
      throw new Error(`reasons.@${name2} must be a non-empty string`);
    }
    if (entry.length > BALLOT_REASON_MAX_CHARS) {
      throw new Error(`reasons.@${name2} is longer than ${BALLOT_REASON_MAX_CHARS} characters`);
    }
    reasons[name2] = entry.trim();
  }
  return reasons;
}

// src/tools.ts
var textOutput = {
  schema: { type: "string" },
  render: (_args, value) => [
    { type: "text", text: typeof value === "string" ? value : JSON.stringify(value) }
  ]
};
var PENDING_NAMES = /* @__PURE__ */ new WeakMap();
function pendingNamesOf(swarm) {
  const existing = PENDING_NAMES.get(swarm);
  if (existing !== void 0) return existing;
  const created = /* @__PURE__ */ new Set();
  PENDING_NAMES.set(swarm, created);
  return created;
}
function createSwarmTools(runtime) {
  return [
    addMemberTool(runtime),
    planTool(runtime),
    verdictTool(runtime),
    postTool(runtime),
    readTool(runtime),
    statusTool(runtime),
    voteTool(runtime),
    tallyTool(runtime),
    conceptTool(runtime),
    removeTool(runtime)
  ];
}
function planTool(runtime) {
  return {
    name: "swarm_plan",
    description: "Submit the swarm's split for approval. Each assignment carries the exact brief its member will start with, so approving the plan approves that text. Give every piece its own assignment with a fresh member name; never bundle sequential steps or stages into one member, and never reuse an existing member's name. The runtime posts the plan, wakes the auditor, and returns at once: end your turn and the verdict wakes you. Only the coordinator may submit a plan. Requires the plan gate.",
    parameters: {
      type: "object",
      additionalProperties: false,
      required: ["assignments", "basis"],
      properties: {
        assignments: {
          type: "array",
          description: "One entry per fresh member to start: one piece per entry, finished in that member's one run. At most maxMembers - 1 (the auditor takes one slot).",
          items: {
            type: "object",
            additionalProperties: false,
            required: ["id", "name", "role", "brief"],
            properties: {
              id: {
                type: "string",
                description: "Plan-local id (`a1`, `a2`, ...), reused when this entry is revised."
              },
              name: {
                type: "string",
                description: `Board name for the member. A fresh name: not an existing member and not already carried by a subagent in this conversation; new work gets a new member in a fresh context. Lowercase letters, digits and "-", starting with a letter; reserved: ${RESERVED_NAMES.join(", ")}.`
              },
              role: {
                type: "string",
                enum: ["worker", "verifier", "monitor"],
                description: "worker carries out the piece; verifier reads the work and runs the checks; monitor stays idle until the board goes quiet."
              },
              brief: {
                type: "string",
                description: "What this member owns, what it must not touch, and what done means. This is the approved text. Finishable in this one run: do not stage later work for the same member."
              }
            }
          }
        },
        basis: {
          type: "string",
          description: "The part of the user's request this plan serves, quoted from the request."
        }
      }
    },
    output: textOutput,
    async execute(args, exec) {
      const agent = requireAgent(exec);
      const swarm = await requireCoordinator(runtime, agent);
      if (runtime.config.gate !== "plan") {
        throw new Error("the plan gate is off; add members directly with swarm_add_member");
      }
      const draft = readPlanDraft(asRecord2(args), runtime);
      return (await submitPlan(runtime, swarm, agent, draft, exec.signal)).text;
    }
  };
}
function verdictTool(runtime) {
  return {
    name: "swarm_verdict",
    description: "Answer the plan the runtime handed you. `pass` approves the briefs as written and frees the coordinator to start them; `object` refuses until the plan is revised. Give the user words the verdict rests on: an objection without them is refused. Only the auditor may answer a plan.",
    parameters: {
      type: "object",
      additionalProperties: false,
      required: ["plan", "verdict", "basis"],
      properties: {
        plan: {
          type: "integer",
          description: "The plan id you are answering, as the wake named it."
        },
        verdict: {
          type: "string",
          enum: ["pass", "object"],
          description: "pass approves the plan; object refuses it until it is revised."
        },
        basis: {
          type: "string",
          description: "The user words this verdict rests on, quoted from the request. Required for pass and object alike."
        },
        reason: {
          type: "string",
          description: "For object: what in the plan diverges from the request."
        },
        fix: {
          type: "string",
          description: "For object: the smallest correction that would make the plan serve the request."
        }
      }
    },
    output: textOutput,
    async execute(args, exec) {
      const agent = requireAgent(exec);
      const { swarm, name: name2 } = await requireMemberSwarm(runtime, agent);
      const member = swarm.members.get(name2);
      if (member?.role !== "auditor") {
        throw new Error("AUDITOR_ONLY: only the auditor answers a plan");
      }
      if (runtime.config.gate !== "plan") {
        throw new Error("the plan gate is off; there is no plan to answer");
      }
      const input = asRecord2(args);
      const planId = requiredInteger(input.plan, "plan");
      if (input.verdict !== "pass" && input.verdict !== "object") {
        throw new Error("verdict must be pass or object");
      }
      const reason = optionalText2(input.reason, "reason", 1e3);
      const fix = optionalText2(input.fix, "fix", 1e3);
      return applyVerdict(runtime, swarm, agent, {
        planId,
        verdict: input.verdict,
        // An empty basis is refused by the gate with its own code, so the
        // auditor sees BASIS_REQUIRED rather than a generic argument error.
        basis: typeof input.basis === "string" ? input.basis.slice(0, BASIS_MAX_CHARS) : "",
        ...reason === void 0 ? {} : { reason },
        ...fix === void 0 ? {} : { fix }
      }, exec.signal);
    }
  };
}
function addMemberTool(runtime) {
  const gated = runtime.config.gate === "plan";
  return {
    name: "swarm_add_member",
    description: gated ? "Start one member from an approved plan. Pass the plan id and assignment id; the runtime starts the member with the exact brief the auditor approved, so no new brief can be written here. Only a plan the auditor passed is usable, and each assignment starts once. Each assignment is its own member in a fresh context: never hand a second piece or a later step to an existing member. In a survey swarm, pass the member's own `concept` card too: two live members may not share one." : "Add a named member to the current swarm and start its first turn. The member runs in its own subagent session with a clean context, so its brief must carry everything it needs. One member is one piece of work: new work gets a new member with a new name, never a follow-up to an existing member. Only the swarm coordinator may add members. A swarm keeps at most one auditor, and the runtime may already have started it. In a survey swarm `concept` is required: every member gets its own concept card, and two live members may not share one.",
    parameters: {
      type: "object",
      additionalProperties: false,
      required: gated ? ["planId", "assignmentId"] : ["name", "brief"],
      properties: gated ? {
        planId: {
          type: "integer",
          description: "The approved plan the assignment belongs to."
        },
        assignmentId: {
          type: "string",
          description: "One assignment id from that plan (`a1`, `a2`, ...). It starts once; a closed assignment needs a new plan."
        },
        concept: {
          type: "string",
          description: "The member's concept card: its lens, starting source class, prior hypothesis, falsification condition, and evaluation weighting. Required in a survey swarm; a work swarm only records it."
        },
        model: {
          type: "string",
          description: "Optional model id for this member, when the configured provider supports choosing one."
        }
      } : {
        name: {
          type: "string",
          description: `Board name, used by @mentions: 1-32 characters of lowercase letters, digits or "-", starting with a letter (a name is lowercased before it is checked). Reserved: ${RESERVED_NAMES.join(", ")}.`
        },
        role: {
          type: "string",
          enum: ["worker", "verifier", "monitor", "auditor"],
          description: "worker carries out the piece; verifier reads the work and runs the checks; monitor stays idle until the board goes quiet; auditor compares the split with the user's request and reports drift, at most one. Defaults to worker."
        },
        brief: {
          type: "string",
          description: "What this member owns, what it must not touch, and what done means. It starts with no memory of this conversation."
        },
        concept: {
          type: "string",
          description: "The member's concept card: its lens, starting source class, prior hypothesis, falsification condition, and evaluation weighting. Required in a survey swarm; a work swarm only records it."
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
      const input = asRecord2(args);
      const model = optionalText2(input.model, "model", 200);
      const concept = optionalText2(input.concept, "concept", runtime.config.maxBriefChars);
      if (swarm.mode === "survey" && concept === void 0) {
        throw new Error("concept must be a non-empty string: every member of a survey gets its own concept card");
      }
      if (concept !== void 0) {
        const problem = conceptProblem(swarm, concept);
        if (problem !== void 0) throw new Error(`concept: ${problem}`);
      }
      const spec = gated ? plannedSpec(swarm, input) : freeSpec(input, runtime);
      const { name: name2, role, brief } = spec;
      const providerIssue = providerProblem(runtime, swarm.provider);
      if (providerIssue !== void 0) throw new Error(`cannot add a member: ${providerIssue}`);
      const pending = pendingNamesOf(swarm);
      if (pending.has(name2)) throw new Error(`@${name2} is already being added right now; wait for it to start`);
      if (swarm.members.has(name2)) {
        throw new Error(`@${name2} is already a member of this swarm; pick another name`);
      }
      if (role === "auditor" && auditorOf(swarm) !== void 0) {
        throw new Error(
          "this swarm already has an auditor; one auditor reports on the coordinator, and its verdicts are on the board"
        );
      }
      const live = liveMembers(swarm);
      const starting = [...pending].filter((pendingName) => !swarm.members.has(pendingName));
      if (live.length + starting.length >= runtime.config.maxMembers) {
        throw new Error(
          `this swarm already has ${live.length + starting.length} members running or starting (maxMembers); remove one or wait for a start to finish before adding another`
        );
      }
      pending.add(name2);
      try {
        if ((await takenNames(runtime, swarm.coordinatorId)).has(name2)) {
          throw new Error(
            `@${name2} is already carried by a subagent in this conversation's tree, such as a member of an earlier swarm here. That catalog is append-only, so removing a member never frees its name; use a different name.`
          );
        }
        const capacity = capacityOf(runtime, agent);
        if (capacity !== void 0 && capacity.running >= capacity.limit) {
          throw new Error(`every subagent slot is busy (${capacity.running}/${capacity.limit}); wait for a member to settle before adding another`);
        }
        const member = await startMember(runtime, {
          swarm,
          coordinator: agent,
          name: name2,
          role,
          brief,
          ...concept === void 0 ? {} : { concept },
          signal: exec.signal,
          ...model === void 0 ? {} : { model }
        });
        if (spec.assignmentId !== void 0) markSpawned(swarm, spec.assignmentId);
        pending.delete(name2);
        await wakeAuditor(runtime, swarm, member, agent, exec.signal);
        return `Started @${name2} as ${role}. Its first turn is running; you get its completion notice when it settles.`;
      } finally {
        pending.delete(name2);
      }
    }
  };
}
function postTool(runtime) {
  return {
    name: "swarm_post",
    description: "Post one message to the shared board. Every member named in `to` or mentioned as `@name` in the text is woken with the post; `@all` reaches the coordinator and every live member. A post without recipients stays on the board for `swarm_read` and wakes nobody. In a work swarm the coordinator cannot wake a member whose turn already settled (the auditor is exempt): new work needs a new member in a fresh context. The result reports which recipients accepted the post and which did not.",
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
          description: "Recipients in addition to the mentions in `text`: member names, `lead`, or a group (`all`, `workers`, `verifiers`, `monitors`, `auditors`)."
        }
      }
    },
    output: textOutput,
    async execute(args, exec) {
      const agent = requireAgent(exec);
      const { swarm, name: from } = await requireMemberSwarm(runtime, agent);
      const input = asRecord2(args);
      const text2 = requiredText(input.text, "text", runtime.config.maxPostChars);
      const explicit = optionalStringList(input.to, "to");
      const resolution = resolveRecipients({
        members: [...swarm.members.values()],
        text: text2,
        ...explicit === void 0 ? {} : { explicit }
      });
      if (from === COORDINATOR_NAME && swarm.mode === "work") {
        const settled = resolution.to.map((name2) => swarm.members.get(name2)).filter((member) => member !== void 0 && member.role !== "auditor" && member.state === "waiting");
        if (settled.length > 0) {
          const names = settled.map((member) => `@${member.name}`).join(", ");
          const verb = settled.length === 1 ? "has" : "have";
          const fresh = runtime.config.gate === "plan" ? "submit a new plan with a new assignment and fresh name, then start it with swarm_add_member" : "start a fresh one with swarm_add_member under a new name";
          throw new Error(
            `${names} ${verb} already settled; the coordinator cannot wake a settled member or hand it another piece. New work starts in a fresh member with a new name and a new context: ${fresh}. Another member may still mention it about the piece it already owns.`
          );
        }
      }
      const post = runtime.store.append(swarm, {
        from,
        to: resolution.to,
        text: text2,
        time: runtime.store.now()
      });
      const delivery = await deliverPost(runtime, swarm, post, agent, exec.signal);
      const stored = runtime.store.setDelivery(swarm, post, delivery);
      await persistSwarm(runtime, swarm);
      return describeDelivery(stored, resolution);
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
          description: "Only posts with a higher sequence number than this (0 or more); omit for the whole board."
        },
        limit: {
          type: "integer",
          description: "Newest posts to return, 1-100. Defaults to 40."
        },
        mentioning: {
          type: "string",
          description: "Only posts this participant sent or received: a member name, or `lead`."
        }
      }
    },
    output: textOutput,
    async execute(args, exec) {
      const { swarm } = await requireMemberSwarm(runtime, requireAgent(exec));
      const input = asRecord2(args);
      const since = optionalInteger2(input.since, "since") ?? 0;
      if (since < 0) throw new Error("since must be 0 or more");
      const requestedLimit = optionalInteger2(input.limit, "limit") ?? 40;
      if (requestedLimit < 1) throw new Error("limit must be 1 or more");
      const limit = Math.min(requestedLimit, 100);
      const mentioning = mentioningOf(input.mentioning);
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
      const report = await memberActivity(runtime, swarm);
      const plan = planStatusLine(swarm);
      return formatStatus(swarm, plan === void 0 ? report : { ...report, plan });
    }
  };
}
function voteTool(runtime) {
  return {
    name: "swarm_vote",
    description: "Record your ballot in a survey swarm. `ranking` is your preference order over the conclusions of the other live members, best first: each of them exactly once, no duplicates, and never yourself. `reasons` may attach one short sentence to any name you ranked. A later vote replaces your earlier ballot. No member sees your ranking before the tally \u2014 the result reports only that yours was recorded and how many live members have voted \u2014 and the tally then quotes every ballot so the decision is auditable. Any live member may vote; the coordinator may not. Survey swarms only.",
    parameters: {
      type: "object",
      additionalProperties: false,
      required: ["ranking"],
      properties: {
        ranking: {
          type: "array",
          items: { type: "string" },
          description: "The other live members, best first: each exactly once, no duplicates, and never yourself."
        },
        reasons: {
          type: "object",
          additionalProperties: { type: "string" },
          description: "Optional one-sentence reason per ranked name, at most 200 characters each, and only for names in `ranking`."
        }
      }
    },
    output: textOutput,
    async execute(args, exec) {
      const { swarm, name: name2 } = await requireMemberSwarm(runtime, requireAgent(exec));
      if (swarm.mode !== "survey") {
        throw new Error(
          "swarm_vote is a survey tool: this swarm divides work instead of voting, so it has no ballots to cast"
        );
      }
      if (name2 === COORDINATOR_NAME) {
        throw new Error(
          `the coordinator does not vote: @${name2} defines the concepts and counts the ballots, and only the members decide`
        );
      }
      const input = asRecord2(args);
      const ballot = readBallot(swarm, name2, { ranking: input.ranking, reasons: input.reasons });
      const replacing = swarm.ballots.has(name2);
      runtime.store.recordBallot(swarm, {
        from: name2,
        ranking: ballot.ranking,
        reasons: ballot.reasons,
        at: runtime.store.now()
      });
      await persistSwarm(runtime, swarm);
      const live = liveMembers(swarm);
      const voted = live.filter((member) => swarm.ballots.has(member.name)).length;
      return `Ballot recorded for @${name2}.${replacing ? " It replaces the ballot you recorded earlier." : ""} ${String(voted)} of ${String(live.length)} live members have voted.`;
    }
  };
}
function tallyTool(runtime) {
  return {
    name: "swarm_tally",
    description: "Count the survey's ballots, deterministically and peer-only. Coordinator only, survey swarms only. Refuses while any live member has not voted, naming who is missing, and refuses a ballot that no longer ranks the live members exactly. Points: each ballot ranks the live members other than its author, and for a ballot over M candidates rank position r (0-based) earns M - r, so no candidate is scored by its own ballot. Returns total points per candidate, first-place counts, the voter count, and the full ranking with ties preserved: equal totals share a rank and are never broken. Also returns the dissent (which voters ranked a candidate last or never first), a unanimity alarm the mean order agreement under the first place, and an alarm that fires when every voter that ranked a candidate put it first: `collapse` when the orders agree under it, meaning the lenses produced one answer and the round is run again with new concept cards, and `convergence` when they differ, meaning the lenses stayed apart and shared a top choice, which is reported with its dissent rather than spent again. Neither is a result to report as agreement. The ballots themselves are returned too, so the decision is auditable. It computes and never recommends, re-ranks, or picks a winner, and it posts nothing. It refuses to repeat a tally over the same ballots: an added or replaced ballot changes that set, and `revote: true` re-counts the same one deliberately. The guard is per process, so a plugin reload forgets the last table and a tally then runs again.",
    parameters: {
      type: "object",
      additionalProperties: false,
      properties: {
        revote: {
          type: "boolean",
          description: "Count the same ballots again even though no new one arrived since the last tally. Omit it otherwise: a stale table must not be mistaken for a fresh one."
        }
      }
    },
    output: textOutput,
    async execute(args, exec) {
      const agent = requireAgent(exec);
      const swarm = await requireCoordinator(runtime, agent);
      if (swarm.mode !== "survey") {
        throw new Error(
          "swarm_tally is a survey tool: this swarm divides work instead of voting, so it has no ballots to count"
        );
      }
      const input = asRecord2(args);
      const revote = optionalBoolean2(input.revote, "revote") ?? false;
      if (liveMembers(swarm).length < 3) {
        throw new Error(
          "a tally needs at least three live members: with two, each ballot ranks the one other member and both end tied, so the round cannot decide anything. Add a member and wake it to vote"
        );
      }
      const missing = missingBallots(swarm);
      if (missing.length > 0) {
        throw new Error(`not every live member has voted; missing ${missing.map((name2) => `@${name2}`).join(", ")}`);
      }
      const stale = staleBallots(swarm);
      if (stale.length > 0) {
        throw new Error(
          "these ballots no longer rank the live members exactly, so wake them to vote again: " + stale.map((name2) => `@${name2}`).join(", ")
        );
      }
      if (!revote && tallyRepeated(swarm)) {
        throw new Error(
          "TALLY_REPEATED: these ballots were already counted and nothing changed since; wake a voter for a new ballot, or pass revote: true to count them again"
        );
      }
      const tally = tallyOf(swarm);
      markTallied(swarm);
      return formatTally(swarm, tally, runtime.config.maxPostChars);
    }
  };
}
function conceptTool(runtime) {
  return {
    name: "swarm_concept",
    description: "Replace one live member's concept card and wake that member with the new card, so a survey re-runs a round with new lenses without removing and re-creating the member. The card must be new among the live members. Coordinator only, survey swarms only. The member keeps its session, its board history and its place in the round; only the lens changes. A wake that fails is reported, and the card is recorded anyway.",
    parameters: {
      type: "object",
      additionalProperties: false,
      required: ["name", "concept"],
      properties: {
        name: {
          type: "string",
          description: "The live member whose concept card changes."
        },
        concept: {
          type: "string",
          description: "The new card: its lens, starting source class, prior hypothesis, falsification condition, and evaluation weighting."
        }
      }
    },
    output: textOutput,
    async execute(args, exec) {
      const agent = requireAgent(exec);
      const swarm = await requireCoordinator(runtime, agent);
      if (swarm.mode !== "survey") {
        throw new Error(
          "swarm_concept is a survey tool: this swarm divides work instead of running concept rounds, so it has no card to replace"
        );
      }
      const input = asRecord2(args);
      const name2 = requiredName(input.name);
      const concept = requiredText(input.concept, "concept", runtime.config.maxBriefChars);
      const member = swarm.members.get(name2);
      if (member === void 0 || member.state === "killed") {
        throw new Error(`@${name2} is not a live member of this swarm, so it has no card to replace`);
      }
      const wanted = normalizeConcept(concept);
      for (const other of liveMembers(swarm)) {
        if (other.name === name2 || other.concept === void 0) continue;
        if (normalizeConcept(other.concept) === wanted) {
          throw new Error(`concept: @${other.name} already holds that concept; every live member needs its own card`);
        }
      }
      const previous = member.concept;
      runtime.store.setConcept(swarm, name2, concept);
      runtime.store.append(swarm, {
        from: "swarm",
        to: [],
        text: `@${name2} concept reassigned`,
        time: runtime.store.now(),
        notice: true
      });
      await persistSwarm(runtime, swarm);
      const sent = await sendDirect(runtime, swarm, name2, formatConceptNotice(name2, swarm.title, concept), agent, exec.signal);
      const replaced = previous === void 0 ? "Assigned" : "Replaced";
      return sent.ok ? `${replaced} the concept card of @${name2} and woke it with the new one. It keeps its session, its board history and its place in the round.` : `${replaced} the concept card of @${name2}, but it was not woken (${sent.reason ?? "no reason reported"}); the card is recorded, so mention it by name to deliver it.`;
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
      const input = asRecord2(args);
      const name2 = requiredName(input.name);
      const reason = optionalText2(input.reason, "reason", 200);
      const member = swarm.members.get(name2);
      if (member === void 0) throw new Error(`@${name2} is not a member of this swarm`);
      if (member.state === "killed") {
        return `@${name2} was already removed. Its name stays taken in the subagent catalog; use a different name for replacement work.`;
      }
      if (runtime.config.gate === "plan" && runtime.config.rejectAuditorRemoval && member.role === "auditor") {
        throw new Error(
          "AUDITOR_PROTECTED: the auditor leaves only with `/swarm stop`, because the plan gate rests on it"
        );
      }
      const outcome = await stopMember(runtime, swarm, member, { kind: "ancestor", agent });
      closeAssignment(swarm, name2);
      runtime.store.append(swarm, {
        from: "swarm",
        to: [],
        text: `@${name2} was removed${reason === void 0 ? "" : ` (${reason})`}`,
        time: runtime.store.now(),
        notice: true
      });
      await persistSwarm(runtime, swarm);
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
function asRecord2(args) {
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
function mentioningOf(value) {
  if (value === void 0 || value === null) return void 0;
  if (typeof value !== "string") throw new Error("mentioning must be a string");
  if (value.length > 64) throw new Error("mentioning is longer than 64 characters");
  const name2 = value.trim().replace(/^@/, "").trim().toLowerCase();
  if (name2 === "") return void 0;
  return name2 === "coordinator" ? COORDINATOR_NAME : name2;
}
function optionalInteger2(value, key) {
  if (value === void 0 || value === null) return void 0;
  if (typeof value !== "number" || !Number.isInteger(value)) {
    throw new Error(`${key} must be an integer`);
  }
  return value;
}
function optionalBoolean2(value, key) {
  if (value === void 0 || value === null) return void 0;
  if (typeof value !== "boolean") throw new Error(`${key} must be true or false`);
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
function plannedSpec(swarm, input) {
  const planId = requiredInteger(input.planId, "planId");
  const assignmentId = requiredText(input.assignmentId, "assignmentId", 32);
  const assignment = takeAssignment(swarm, planId, assignmentId);
  return {
    name: assignment.name,
    role: assignment.role,
    brief: assignment.brief,
    assignmentId: assignment.id
  };
}
function freeSpec(input, runtime) {
  return {
    name: requiredName(input.name),
    role: roleOf(input.role),
    brief: requiredText(input.brief, "brief", runtime.config.maxBriefChars)
  };
}
function readPlanDraft(input, runtime) {
  const raw = input.assignments;
  if (!Array.isArray(raw) || raw.length === 0) throw new Error("assignments must be a non-empty array");
  const assignments = raw.map((entry, index) => {
    if (typeof entry !== "object" || entry === null || Array.isArray(entry)) {
      throw new Error(`assignments[${index}] must be an object`);
    }
    const row = entry;
    return {
      id: requiredText(row.id, `assignments[${index}].id`, 32).toLowerCase(),
      name: requiredName(row.name),
      role: roleOf(row.role),
      brief: requiredText(row.brief, `assignments[${index}].brief`, runtime.config.maxBriefChars)
    };
  });
  return { assignments, basis: requiredText(input.basis, "basis", BASIS_MAX_CHARS) };
}
function requiredInteger(value, key) {
  const parsed = optionalInteger2(value, key);
  if (parsed === void 0) throw new Error(`${key} must be an integer`);
  return parsed;
}
function roleOf(value) {
  if (value === void 0 || value === null) return "worker";
  if (value === "worker" || value === "verifier" || value === "monitor" || value === "auditor") return value;
  throw new Error("role must be worker, verifier, monitor, or auditor");
}

// src/index.ts
var name = "swarm-board";
var inject = ["tools", "subagents"];
var sharedStore;
function apply(ctx, config) {
  let resolved;
  try {
    resolved = resolveConfig(config);
  } catch (error) {
    registerConfigProblem(ctx, error);
    return;
  }
  sharedStore ??= new SwarmStore({ boardLimit: resolved.boardLimit, now: () => Date.now() });
  const store = sharedStore;
  const files = resolved.persist ? new SwarmFiles({
    dir: resolved.stateDir,
    days: resolved.persistDays,
    now: () => Date.now(),
    warn: (message, error) => {
      logWarn({ ctx, store, config: resolved }, message, error);
    }
  }) : void 0;
  const runtime = { ctx, store, config: resolved, ...files === void 0 ? {} : { files } };
  if (files !== void 0) void files.prune();
  for (const tool of createSwarmTools(runtime)) ctx.tools.register(tool);
  if (resolved.gate === "plan") registerActionGate(ctx, runtime);
  ctx.inject(["commands"], (commandCtx) => {
    commandCtx.commands.register(createSwarmCommand(runtime));
  });
  ctx.inject(["webServer"], (webCtx) => {
    const routeRuntime = { ctx: webCtx, store, config: resolved, ...files === void 0 ? {} : { files } };
    webCtx.effect(() => registerSwarmRoute(routeRuntime), "swarm-board: snapshot route");
  });
}
export {
  apply,
  inject,
  name
};
