# dsh-swarm

## Summary

DeepSeek Harness can already run several agents, but a conversation has no way to hand one task to a team and watch them work. This plugin adds the missing command: `/swarm <task>` turns the current conversation into a **coordinator**, which splits the task across named members that each run in their own subagent session and coordinate on **one shared board** with `@name` mentions. A member that finishes goes idle instead of away, a mention wakes it again, and its completion notice brings the coordinator back. The swarm lives in the transcript: every board post, brief, and member result is a normal session message, so there is nothing extra to install on the client.

## Table of Contents

- [Use this package](#use-this-package)
- [Understand the implementation](#understand-the-implementation)
- [Model Experience](#model-experience)
- [Known Limitations and Deferred Work](#known-limitations-and-deferred-work)

-----

<a id="use-this-package"></a>
## Use this package

### Install

```sh
# From GitHub: the repository commits its built lib/index.js, so no build runs.
dsh plugin --profile web add github:ionaryu/dsh-swarm

# From a local checkout — the path used during development.
dsh plugin --profile web add file:E:/dsh-plugins/dsh-swarm
```

In the Web GUI, **Plugins** → **Add plugin** installs a local directory the same way. The bundle mounts one row (`swarm`) and needs no configuration to start.

### Commands

| Command | What it does |
|---|---|
| `/swarm <task>` | Starts a swarm. The coordinator gets instructions and splits the task into members. |
| `/swarm status` | Shows members, their activity, and the newest board post. |
| `/swarm stop` | Interrupts every member, disposes its execution, and closes the swarm. |
| `/swarm` | Help, plus whether this conversation already owns a swarm. |

One swarm runs per conversation at a time. Only the conversation root can coordinate; a delegated member is refused.

The `/swarm` result line appears in the Chat tab. The coordinator brief itself is a plugin-attributed message, so the Chat tab leaves it out and the **Trajectory** view shows its full text.

### Configuration

Every field is optional and validated when the row loads.

| Field | Default | Meaning |
|---|---|---|
| `provider` | `spawn` | Subagent provider that runs members. Use `fork` for children that inherit the conversation, or an external provider for one-shot work. |
| `maxMembers` | `8` | Live member ceiling for one swarm (1–32). |
| `boardLimit` | `200` | Retained board posts per swarm (20–2000); oldest dropped first. |
| `maxBriefChars` | `8000` | Longest member brief accepted (200–20000). |
| `maxTaskChars` | `8000` | Longest swarm task accepted (200–20000). |
| `maxPostChars` | `4000` | Longest single board post accepted (200–8000). |
| `agentPreset` | — | Agent preset every member starts from, when the provider supports presets. |
| `childModel` | — | Model every member starts on, when the provider supports route selection. |
| `childReasoningEffort` | — | Reasoning effort for members. |
| `childMaxTokens` | — | Output-token ceiling for members. |

```yaml
- id: swarm
  config:
    provider: fork
    maxMembers: 6
    childModel: deepseek-v4.1-flash
```

### Tools

The plugin registers five tools; the coordinator and its members see the same ones, and each call acts on the swarm of the session that makes it.

| Tool | Purpose |
|---|---|
| `swarm_add_member` | Starts one named member (`name`, `role`, `brief`, optional `model`). Coordinator only. |
| `swarm_post` | Posts to the board and wakes the members named in `to` or mentioned as `@name`. |
| `swarm_read` | Reads the board, optionally from a sequence number or filtered by member. |
| `swarm_status` | Shows title, task, members with activity, and the newest post. |
| `swarm_kill_member` | Stops and removes one member. Coordinator only. |

-----

<a id="understand-the-implementation"></a>
## Understand the implementation

<details>
<summary>Implementation internals — click to expand</summary>

`src/index.ts` validates the row's configuration and registers the tools on `ctx.tools`, then registers the command inside `ctx.inject(['commands'], …)` so a headless composition keeps the tools without a command surface. The plugin declares `inject = ['tools', 'subagents']`.

`src/command.ts` owns `/swarm`. Starting a swarm creates the records in `src/store.ts` and submits the coordinator brief with `agent.steer`, so the command itself creates no model turn and the coordinator work is an ordinary conversation step. `status` and `stop` read or tear down the same records without submitting anything.

`src/tools.ts` implements the five tools over the public subagent service. `swarm_add_member` calls `ctx.subagents.startActivation` with `delivery: 'parent'`, so the coordinator receives the runtime's own completion notice; the returned activation is retained so removal can `interrupt` and `dispose` it. `swarm_post` numbers the post, resolves recipients in `src/mentions.ts`, and delivers it to each one with `ctx.subagents.sendMessage`, which stamps the durable `agent-message` source and wakes an idle member. Posts that mention nobody stay on the board and wake nobody.

`src/runtime.ts` maps a calling session to its swarm: the coordinator by the swarm's owner id, a member by its recorded child id. When a process restart has emptied the in-memory index, a member is re-adopted from `ctx.subagents.namesOf` and `rootOf`, so its board tools keep working.

The plugin keeps no runtime import of a harness package. Messages are built with `crypto.randomUUID()` in `src/message.ts`, which declares its own `swarm` source kind into the merge-extensible message source map; `@deepseek-ai/*` appears only in type positions and dev dependencies. A profile can therefore resolve harness packages however it likes without the plugin loading a second copy.

</details>

-----

<a id="model-experience"></a>
## Model Experience

### Coordinator

#### What the model sees

`/swarm <task>` submits one user-role message attributed to the plugin: the swarm title, the task verbatim, and the coordination rules (one member per non-colliding piece, brief format, one verifier per two to four workers, board-only communication, end the turn instead of polling, one consolidated report). Later turns arrive as relay messages from members, as the runtime's completion notices, and as tool results.

#### Token effect

The brief is one message; each member's work happens in its own context. Every delivered post and notice appends to the coordinator transcript until compaction.

#### KV Cache effect

The brief is append-only after the existing history. Tool schemas are fixed at registration, so the cached prefix survives unless the composition changes.

### Members

#### What the model sees

Each member starts from its brief: its name, role, the coordinator's name, the swarm task, its own ownership and no-touch rules, the board rules, and its role-specific rule. It sees the tools, never the conversation.

#### Token effect

An independent context per member; the parent pays only for the brief it wrote.

#### KV Cache effect

Independent of the parent's prefix.

### Tools

#### What the model sees

Five schemas with one line of behavior and parameter rules on the parameters. Results are text: delivery outcomes, board pages, and status lines.

#### Token effect

Five schemas per request for agents in a swarm; there is no system-prompt section.

## Known Limitations and Deferred Work

<a id="known-limitations-and-deferred-work"></a>

- **The board index is per process.** Numbering, member roles, and recovered names live in memory; after a host restart, `swarm_read` starts empty and `/swarm status` reports no swarm, although every delivered post remains in the session logs. The coordinator's own swarm cannot be re-adopted.
- **Member names stay reserved in the conversation.** A member's child session outlives its swarm, so adding a second member with a name an earlier swarm used is refused with an explicit message; pick another name.
- **No automatic monitor.** The `monitor` role exists and is briefed, but nothing wakes it on a quiet board; the coordinator must mention it.
- **Members share the workspace.** No per-member working copies are created, so overlapping edits collide exactly as they would with parallel subagents.
- **Board tools must reach the member's preset.** The plugin registers them at profile scope, which every agent inherits; a member preset that restricts tools would leave the member unable to post, and it would fall back to its final summary in the completion notice.
- **Continuable providers only.** Mentions wake members on in-process `spawn`/`fork` children. An external provider (ACP, Codex, Claude Code) runs one task and cannot take follow-up messages, so verifier hand-backs do not work there.
- **One swarm per conversation**, and only the conversation root can start or remove members.
