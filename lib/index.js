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
var RESERVED_NAMES = /* @__PURE__ */ new Set([
  ...COORDINATOR_ALIASES,
  "user",
  "human",
  ...GROUP_ALIASES
]);
var MEMBER_NAME = /^[a-z][a-z0-9_-]{0,23}$/;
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
    return `"${name2}" must be lowercase, start with a letter, and use only letters, digits, "-" or "_" (at most 24 characters)`;
  }
  if (RESERVED_NAMES.has(name2)) return `"${name2}" is reserved by the board`;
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
var DELIVERED_POST_MAX_CHARS = 4e3;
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
    `- Add a \`verifier\` member for every two to four workers. It reads the changes, runs the checks itself, and reports concrete failures to the owning member.`,
    "- Members coordinate only on the board. `@name` mentions deliver a post and wake that member; `@all` reaches everyone; `swarm_read` shows the history; `swarm_status` lists members and activity.",
    "- A finished member goes idle rather than away, and mentioning it wakes it again. Its completion notice reaches you as a new turn.",
    "- When only waiting remains, end your turn instead of polling. The next board post or completion notice starts a new turn.",
    "",
    "Report one consolidated result to the user: what changed, how it was verified, and anything the swarm could not finish.",
    `Limits: at most ${input.maxMembers} members; each runs in its own subagent session on the "${input.provider}" provider.`
  ].join("\n");
}
function memberBrief(input) {
  const roleRules = {
    worker: [],
    verifier: [
      "As the verifier, read the changes and run the checks yourself. Report concrete failures to the owning member; do not rewrite their work."
    ],
    monitor: [
      "As the monitor, stay idle. If the board goes quiet before the work is finished, post one nudge naming what is still open."
    ]
  };
  return [
    `You are @${input.name}, the ${input.role} on swarm "${input.title}". The coordinator is @${COORDINATOR_NAME}.`,
    "",
    "Your brief:",
    input.brief,
    "",
    "The swarm task:",
    input.task,
    "",
    "Rules:",
    "- Do only what your brief assigns; leave everything another member owns alone.",
    "- Talk on the board with `swarm_post`. Mention `@lead` when you are blocked, done, or handing something back; mention a member by `@name` to ask or report. `swarm_read` shows the history.",
    "- Do not message members privately; everything the swarm knows stays on the board.",
    "- When your piece is done, post a short report \u2014 what changed and how you checked it \u2014 then end your turn with a concise summary. The coordinator reads that summary when you settle.",
    ...roleRules[input.role]
  ].join("\n");
}
function formatPost(post) {
  const speaker = post.from === "swarm" ? "swarm" : `@${post.from}`;
  const audience = post.to.length === 0 ? "" : ` \u2192 ${post.to.map((name2) => `@${name2}`).join(", ")}`;
  return `[#${post.seq}] ${speaker}${audience}: ${clip(post.text, DELIVERED_POST_MAX_CHARS)}`;
}
function formatBoard(posts, input) {
  if (posts.length === 0) {
    return input.total === 0 ? "The board is empty." : `No posts after #${input.oldestSeq - 1}.`;
  }
  const head = `Board: ${posts.length} post${posts.length === 1 ? "" : "s"} shown, newest #${posts[posts.length - 1]?.seq ?? 0} of #${input.total}.`;
  return [head, ...posts.map(formatPost)].join("\n");
}
function formatStatus(swarm, activity) {
  const members = [...swarm.members.values()];
  const lines = [
    `Swarm "${swarm.title}" \u2014 ${members.length} member${members.length === 1 ? "" : "s"}, ${swarm.posts.length} post${swarm.posts.length === 1 ? "" : "s"}${swarm.closed ? ", closed" : ""}.`,
    `Task: ${clip(swarm.task.replace(/\s+/g, " ").trim(), 400)}`,
    "",
    `@${COORDINATOR_NAME} (coordinator) \u2014 this conversation`
  ];
  for (const member of members) {
    lines.push(describeMember(member, activity.get(member.sessionId) ?? "unknown"));
  }
  const last = swarm.posts[swarm.posts.length - 1];
  if (last !== void 0) lines.push("", `Last post: ${formatPost(last)}`);
  return lines.join("\n");
}
function describeMember(member, activity) {
  const state = member.state === "killed" ? "killed" : activity === "running" ? "running" : activity === "inactive" ? "waiting" : member.state;
  const session = member.sessionId.length > 8 ? `${member.sessionId.slice(0, 8)}\u2026` : member.sessionId;
  return `@${member.name} (${member.role}) \u2014 ${state}, session ${session}`;
}

// src/runtime.ts
function asSessionId(id) {
  return id;
}
function requireAgent(exec) {
  if (exec.agent === void 0) {
    throw new Error("swarm tools need a calling agent session");
  }
  return exec.agent;
}
function requireCoordinator(runtime, agent) {
  const swarm = runtime.store.forCoordinator(agent.id);
  if (swarm === void 0 || swarm.closed) {
    throw new Error("this conversation has no active swarm; start one with `/swarm <task>`");
  }
  return swarm;
}
function requireMemberSwarm(runtime, agent) {
  const swarm = runtime.store.for(agent.id);
  if (swarm !== void 0 && !swarm.closed) {
    if (swarm.coordinatorId === agent.id) return { swarm, name: COORDINATOR_NAME };
    const member = [...swarm.members.values()].find((entry) => entry.sessionId === agent.id);
    if (member !== void 0) return { swarm, name: member.name };
  }
  const adopted = adoptMember(runtime, agent);
  if (adopted !== void 0) return adopted;
  throw new Error("this session is not a member of an active swarm");
}
function adoptMember(runtime, agent) {
  try {
    const names = runtime.ctx.subagents.namesOf(agent);
    if (names.parent === void 0) return void 0;
    const root = runtime.ctx.subagents.rootOf(agent);
    const swarm = runtime.store.forCoordinator(root.id);
    if (swarm === void 0 || swarm.closed) return void 0;
    const name2 = names.self.split("/").pop() ?? names.self;
    const known = swarm.members.get(name2);
    if (known !== void 0) {
      return known.sessionId === agent.id ? { swarm, name: name2 } : void 0;
    }
    const member = {
      name: name2,
      role: "worker",
      sessionId: agent.id,
      brief: "(recovered after reload)",
      createdAt: runtime.store.now(),
      state: "running"
    };
    runtime.store.addMember(swarm, member);
    return { swarm, name: name2 };
  } catch (error) {
    logWarn(runtime, "could not recover membership from the subagent catalog", error);
    return void 0;
  }
}
function liveMembers(swarm) {
  return [...swarm.members.values()].filter((member) => member.state !== "killed");
}
async function memberActivity(runtime, swarm) {
  const activity = /* @__PURE__ */ new Map();
  for (const member of swarm.members.values()) activity.set(member.sessionId, "unknown");
  try {
    const rows = await runtime.ctx.subagents.listDescendants(asSessionId(swarm.coordinatorId));
    for (const row of rows) {
      if (row.kind !== "child") continue;
      activity.set(row.id, row.activity);
    }
  } catch (error) {
    logWarn(runtime, "could not read subagent activity", error);
  }
  return activity;
}
function logWarn(runtime, message, error) {
  runtime.ctx.logger.warn(`dsh-swarm: %s: %s`, message, errorText(error));
}
function errorText(error) {
  if (error instanceof Error) return error.message;
  return String(error);
}

// src/command.ts
function createSwarmCommand(runtime) {
  return {
    name: "swarm",
    description: "Start a swarm: a coordinator splits the task across named members that coordinate on a shared board",
    input: { hint: "<task> | status | stop" },
    async handler({ agent, rawInput }) {
      const request = rawInput.trim();
      const existing = runtime.store.forCoordinator(agent.id);
      if (request === "" || request === "help") {
        return { kind: "success", text: usage(runtime, existing) };
      }
      if (request === "status") {
        if (existing === void 0) return { kind: "success", text: "No swarm in this conversation." };
        const activity = await memberActivity(runtime, existing);
        return { kind: "success", text: formatStatus(existing, activity) };
      }
      if (request === "stop") {
        if (existing === void 0) return { kind: "success", text: "No swarm in this conversation." };
        if (existing.closed) return { kind: "success", text: `Swarm "${existing.title}" is already stopped.` };
        const removed = await stopSwarm(runtime, existing, agent);
        return {
          kind: "success",
          text: `Swarm "${existing.title}" stopped${removed === 0 ? "" : `; ${removed} member${removed === 1 ? "" : "s"} removed`}.`
        };
      }
      if (existing !== void 0 && !existing.closed) {
        return {
          kind: "error",
          text: `Swarm "${existing.title}" is still running. Use /swarm status to inspect it or /swarm stop before starting another.`
        };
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
      return {
        kind: "success",
        text: `Swarm "${title}" started. The coordinator now splits the task into named members on a shared board; use /swarm status to watch it and /swarm stop to end it.`
      };
    }
  };
}
async function stopSwarm(runtime, swarm, coordinator) {
  let removed = 0;
  for (const member of swarm.members.values()) {
    if (member.state === "killed") continue;
    member.state = "killed";
    removed += 1;
    try {
      runtime.ctx.subagents.interrupt(
        member.sessionId,
        { kind: "ancestor", agent: coordinator }
      );
    } catch (error) {
      logWarn(runtime, `could not interrupt @${member.name}`, error);
    }
    try {
      await member.run?.dispose();
    } catch (error) {
      logWarn(runtime, `could not dispose @${member.name}`, error);
    }
  }
  runtime.store.append(swarm, {
    from: "swarm",
    to: [],
    text: "stopped by the user",
    time: runtime.store.now(),
    notice: true
  });
  runtime.store.close(swarm);
  return removed;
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
  return {
    provider: text(input.provider, "provider") ?? "spawn",
    maxMembers: integer(input.maxMembers, "maxMembers", 8, 1, 32),
    boardLimit: integer(input.boardLimit, "boardLimit", 200, 20, 2e3),
    maxBriefChars: integer(input.maxBriefChars, "maxBriefChars", 8e3, 200, 2e4),
    maxTaskChars: integer(input.maxTaskChars, "maxTaskChars", 8e3, 200, 2e4),
    maxPostChars: integer(input.maxPostChars, "maxPostChars", 4e3, 200, 8e3),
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
  return new Error(`dsh-swarm: ${message}`);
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
      nextSeq: 1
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
   * Register a live member and index its session.
   * @param swarm - the owning swarm.
   * @param member - the member to add.
   */
  addMember(swarm, member) {
    swarm.members.set(member.name, member);
    this.byMember.set(member.sessionId, swarm);
  }
  /**
   * Append one post, assigning the next sequence number and trimming the board.
   * @param swarm - the owning swarm.
   * @param post - the post body, sender, recipients, and time.
   * @returns the stored post with its sequence number.
   */
  append(swarm, post) {
    const stored = { ...post, seq: swarm.nextSeq };
    swarm.nextSeq += 1;
    swarm.posts.push(stored);
    const excess = swarm.posts.length - this.options.boardLimit;
    if (excess > 0) swarm.posts.splice(0, excess);
    return stored;
  }
  /**
   * Mark a swarm finished so later commands can start another.
   * @param swarm - the swarm to close.
   */
  close(swarm) {
    swarm.closed = true;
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
          description: 'Board name, used by @mentions: lowercase, starts with a letter, then letters, digits, "-" or "_", at most 24 characters. `lead`, `all`, and the group names are reserved.'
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
      const swarm = requireCoordinator(runtime, agent);
      const input = asRecord(args);
      const name2 = requiredName(input.name);
      const role = roleOf(input.role);
      const brief = requiredText(input.brief, "brief", runtime.config.maxBriefChars);
      const model = optionalText2(input.model, "model", 200);
      if (swarm.members.has(name2)) {
        throw new Error(`@${name2} is already a member of this swarm; pick another name`);
      }
      if ((await takenNames(runtime, swarm)).has(name2)) {
        throw new Error(
          `@${name2} is already carried by a subagent in this conversation's tree, such as a member of an earlier swarm here; pick another name`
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
            brief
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
    description: "Post one message to the shared board. Every member named in `to` or mentioned as `@name` in the text is woken with the post; `@all` reaches the coordinator and every live member. A post without recipients stays on the board for `swarm_read` and wakes nobody.",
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
      const { swarm, name: from } = requireMemberSwarm(runtime, agent);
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
      return describeDelivery(post, delivery, resolution);
    }
  };
}
function readTool(runtime) {
  return {
    name: "swarm_read",
    description: "Read the shared board. Returns the newest posts this swarm still holds, oldest first, filtered by sequence, sender, or recipient.",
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
    execute(args, exec) {
      const { swarm } = requireMemberSwarm(runtime, requireAgent(exec));
      const input = asRecord(args);
      const since = optionalInteger2(input.since, "since") ?? 0;
      const limit = Math.min(optionalInteger2(input.limit, "limit") ?? 40, 100);
      const mentioning = optionalText2(input.mentioning, "mentioning", 64)?.replace(/^@/, "");
      const selected = swarm.posts.filter((post) => {
        if (post.seq <= since) return false;
        if (mentioning === void 0) return true;
        return post.from === mentioning || post.to.includes(mentioning);
      }).slice(-limit);
      const total = swarm.posts[swarm.posts.length - 1]?.seq ?? 0;
      return Promise.resolve(formatBoard(selected, { total, oldestSeq: since + 1 }));
    }
  };
}
function statusTool(runtime) {
  return {
    name: "swarm_status",
    description: "Show the current swarm: its title and task, every member with role and activity, and the newest board post.",
    parameters: {
      type: "object",
      additionalProperties: false,
      properties: {}
    },
    output: textOutput,
    async execute(args, exec) {
      const { swarm } = requireMemberSwarm(runtime, requireAgent(exec));
      void args;
      const activity = await memberActivity(runtime, swarm);
      return formatStatus(swarm, activity);
    }
  };
}
function removeTool(runtime) {
  return {
    name: "swarm_kill_member",
    description: "Remove a member from the swarm permanently: its session is stopped and later mentions of it fail. Only the coordinator may remove members. Remove a member only after it has landed its work.",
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
      const swarm = requireCoordinator(runtime, agent);
      const input = asRecord(args);
      const name2 = requiredName(input.name);
      const reason = optionalText2(input.reason, "reason", 200);
      const member = swarm.members.get(name2);
      if (member === void 0) throw new Error(`@${name2} is not a member of this swarm`);
      if (member.state === "killed") return `@${name2} was already removed.`;
      member.state = "killed";
      try {
        runtime.ctx.subagents.interrupt(asSessionId(member.sessionId), { kind: "ancestor", agent });
      } catch (error) {
        logWarn(runtime, `could not interrupt @${name2}`, error);
      }
      try {
        await member.run?.dispose();
      } catch (error) {
        logWarn(runtime, `could not dispose @${name2}`, error);
      }
      runtime.store.append(swarm, {
        from: "swarm",
        to: [],
        text: `@${name2} was removed${reason === void 0 ? "" : ` (${reason})`}`,
        time: runtime.store.now(),
        notice: true
      });
      return `Removed @${name2}. Its session is stopped and further mentions fail; add a new member for that work.`;
    }
  };
}
async function deliver(runtime, swarm, post, sender, signal) {
  const delivered = [];
  const undelivered = [];
  for (const name2 of post.to) {
    if (name2 === post.from) continue;
    const targetId = name2 === COORDINATOR_NAME ? swarm.coordinatorId : swarm.members.get(name2)?.sessionId;
    if (targetId === void 0) {
      undelivered.push(`@${name2} (no session)`);
      continue;
    }
    try {
      await runtime.ctx.subagents.sendMessage(
        sender,
        asSessionId(targetId),
        [{ type: "text", text: formatPost(post) }],
        { signal }
      );
      delivered.push(name2);
    } catch (error) {
      undelivered.push(`@${name2} (${errorText(error)})`);
    }
  }
  return { delivered, undelivered };
}
function describeDelivery(post, delivery, resolution) {
  const parts = [`Posted #${post.seq}.`];
  if (delivery.delivered.length > 0) {
    parts.push(`Delivered to ${delivery.delivered.map((name2) => `@${name2}`).join(", ")}.`);
  } else if (post.to.length === 0) {
    parts.push("No recipients: the post stays on the board for `swarm_read`.");
  }
  if (delivery.undelivered.length > 0) parts.push(`Not delivered: ${delivery.undelivered.join(", ")}.`);
  if (resolution.unknown.length > 0) parts.push(`No member named ${resolution.unknown.map((name2) => `@${name2}`).join(", ")}.`);
  if (resolution.killed.length > 0) parts.push(`Removed and unreachable: ${resolution.killed.map((name2) => `@${name2}`).join(", ")}.`);
  return parts.join(" ");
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
      if (row.kind !== "child" || row.path === void 0) continue;
      const leaf = row.path.split("/").pop();
      if (leaf !== void 0 && leaf !== "") names.add(leaf);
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

// src/index.ts
var name = "swarm";
var inject = ["tools", "subagents"];
function apply(ctx, config) {
  const resolved = resolveConfig(config);
  const store = new SwarmStore({ boardLimit: resolved.boardLimit, now: () => Date.now() });
  const runtime = { ctx, store, config: resolved };
  for (const tool of createSwarmTools(runtime)) ctx.tools.register(tool);
  ctx.inject(["commands"], (commandCtx) => {
    commandCtx.commands.register(createSwarmCommand(runtime));
  });
}
export {
  apply,
  inject,
  name
};
