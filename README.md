# dsh-swarm-board

**English** · [简体中文](https://github.com/ionaryu/dsh-swarm-board/blob/main/README.zh-CN.md) · [한국어](https://github.com/ionaryu/dsh-swarm-board/blob/main/README.ko.md)

## Summary

DeepSeek Harness can already run several agents, but a conversation has no way to hand one task to a team and watch them work. This plugin adds the missing command: `/swarm <task>` turns the current conversation into a **coordinator**, which splits the task across named members that each run in their own subagent session and coordinate on **one shared board** with `@name` mentions. A member that finishes goes idle instead of away, a mention wakes it again, and its completion notice brings the coordinator back. Every swarm also runs one **auditor**: a member that restates what the user actually asked for and reports where the coordinator's split drifts from it, so a misread task or an unrequested extra is said out loud instead of discovered at the end. A **Swarm** row in the left sidebar opens a live panel for the conversation you are reading: the swarm's title and task, its members with role, state, what each is doing right now and the goal it was given, and the board feed with every failed delivery — all of it rebuilt from the session logs after a reload, because the work was already there.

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
# From npm (published from CI with a provenance attestation).
dsh plugin --profile web add dsh-swarm-board

# From GitHub: the repository commits its built lib/index.js, so no build runs.
dsh plugin --profile web add github:ionaryu/dsh-swarm-board

# From a local checkout — a development-only install.
dsh plugin --profile web add file:<path-to-checkout>
```

This release supports both DeepSeek Harness lines: `0.3.x` (from `0.3.0-rc.1`) and `0.4.x` (from `0.4.0-alpha.1`), verified through `0.4.0-rc.1`. Its declared peer ranges cover both, and the plugin runs on either runtime.

In the Web GUI, **Plugins** → **Add plugin** installs a local directory the same way. The bundle mounts one row (`swarm-board`) and needs no configuration to start.

### Commands

| Command | What it does |
|---|---|
| `/swarm <task>` | Starts a swarm. The coordinator gets instructions and splits the task into members. |
| `/swarm survey <task>` | Starts a survey swarm. Every member gets its own concept, the members vote, and the coordinator applies the tally. |
| `/swarm status` | Shows the members, their activity, and the newest board post. |
| `/swarm stop` | Removes every live member, reports any session it could not confirm stopped, and closes the swarm. |
| `/swarm approve <planId>` | Approves the pending plan on the user's authority, without stopping the swarm. Only the plan gate registers it. |
| `/swarm` | Help, plus whether this conversation already owns a swarm. |

One swarm runs per conversation at a time, and only the conversation root can start, inspect, or stop it; a delegated member is refused.

A swarm starts only on a subagent provider that can take a follow-up message, because a mention is a follow-up: the provider must declare `continuable`, which `spawn` and `fork` do. A one-shot provider — such as ACP, Codex, or Claude Code, or any provider registered without it — cannot run members, so `/swarm <task>` refuses to start on one and names the reason instead of failing on the first mention. `swarm_add_member` re-checks, because a provider row can be added or removed after the plugin loads.

`/swarm status` answers with one of three states: no swarm in this conversation (no record, and nothing the catalog can rebuild), a swarm with `Members: none.`, or one line per member with role, activity, and session id. Any catalog branch the read could not describe gets its own `Unreadable:` line naming the branch, its reason (`corrupt`, `unsupported`, or `unavailable`), and what that reason means for the listing, so an unreadable branch never reads as an absent member. A swarm rebuilt after a reload also says that its board history was not restored.

The `/swarm` result line appears in the Chat tab. The coordinator brief is a plugin-attributed `instructions`-form message, so the conversation shows it as context rather than as a human turn, and the **Trajectory** view shows its full text.

### Configuration

Every field is optional and validated when the row loads.

| Field | Default | Meaning |
|---|---|---|
| `provider` | `spawn` | Subagent provider that runs members. It must declare `continuable`; `fork` makes children inherit the conversation. |
| `maxMembers` | `8` | Live member ceiling for one swarm (1–32). |
| `auditor` | `true` | Start one `auditor` with every swarm, before the coordinator is instructed, and tell the coordinator to answer its verdicts. `false` starts none and drops that instruction; the role is still addable by hand. A swarm with `maxMembers` < 2 gets none, because the auditor would leave no slot for the work. |
| `gate` | `off` | `plan` turns on the plan gate: the coordinator submits `swarm_plan` with the exact member briefs, the auditor answers it, and no member starts until the plan is approved. Requires `auditor: true` and `maxMembers` of at least 2, because the auditor takes one slot and the approved work needs another. |
| `gateActions` | `always` | How hard the action gate holds the coordinator's own tools while the gate is on: `always`, `until-approved`, or `off`. |
| `gateActionsAsk` | `false` | Offer an approval prompt instead of a refusal for a gated tool call; without an approval channel it degrades to a refusal. |
| `extraReadOnlyTools` | `[]` | Extra tool names the action gate treats as read-only. |
| `approvalAuthority` | `escalation` | `auditor` (its pass is the approval), `user` (a human approves), or `escalation` (the auditor decides, and repeated objections or an unavailable plan go to the user). |
| `escalationPolicy` | `wait-user` | What an escalation does without a human: wait, or fail the plan immediately (`fail-fast`). |
| `approvalTimeoutMs` | `600000` | Hard cap on one submitted plan before it is marked unavailable. |
| `verdictIdleNudgeMs` | `45000` | How long an idle auditor is left alone before the runtime nudges it. |
| `verdictNudges` | `2` | Nudges before a plan is marked unavailable. |
| `maxObjections` | `3` | Consecutive objections before the plan escalates to the user. |
| `rejectAuditorRemoval` | `true` | Refuse `swarm_kill_member` on the auditor while the gate is on: it is what the gate rests on. |
| `boardLimit` | `200` | Retained board posts per swarm (20–2000); oldest dropped first, and read and status report the window still held and the count dropped. |
| `maxBriefChars` | `8000` | Longest member brief accepted (200–20000). |
| `maxTaskChars` | `8000` | Longest swarm task accepted (200–20000). |
| `maxPostChars` | `4000` | Longest single board post accepted, and the text bound of every board view (200–8000). |
| `maxReadChars` | `48000` | Character budget for one board page, so a read cannot return the whole board (4000–200000, and it must cover `maxPostChars`). It trims older posts rather than clipping a kept one, so a page carrying one post larger than the budget still returns it whole, marked only by `(read budget reached)` in the header. |
| `agentPreset` | — | Agent preset every member starts from, when the provider supports presets. |
| `childModel` | — | Model every member starts on, when the provider supports route selection. |
| `childReasoningEffort` | — | Reasoning effort for members. |
| `childMaxTokens` | — | Output-token ceiling for members. |
| `persist` | `true` | Keep each swarm's board in a file, so it survives a plugin reload and a host restart. `false` disables reading, writing and pruning. |
| `stateDir` | `<dsh home>/storages/swarm-board` | Absolute directory the board files live in. The DSH home is `DSH_HOME` when set, else `~/.dsh`. |
| `persistDays` | `30` | Days a saved board is kept before the mount's sweep deletes it (0–3650); `0` keeps every board. |

```yaml
- id: swarm-board
  config:
    provider: fork
    maxMembers: 6
    childModel: deepseek-v4.1-flash
```

### Persistence

Each swarm's board is written to `<stateDir>/<coordinatorSessionId>.json`, one file per conversation, so it outlives a plugin reload and a host restart. The plugin writes those files itself instead of using the platform's storage domain, which would need a runtime import of a harness package.

The record holds the coordinator session the board belongs to, the title, task, provider, creation time, the closed flag, the count the board limit has dropped, every member (name, role, session, brief, join time, state) and the retained posts (sequence, sender, recipients, text, time, notice, delivery). A survey swarm also records its mode, each member's concept card, and every ballot; a file written before survey existed restores as a work swarm with no concepts and no ballots. The sequence counter is not saved: a restore continues at the saved board's newest sequence plus one, so no member sees a number twice. Writes happen after every mutation — start, add member, post, remove, stop — and the tool call that caused one waits for it, so a returned post is already on disk; each write is atomic (a unique `.tmp` beside the file, then rename) and serialized per file. A failed write is a warning, never a failed tool call.

A restore reads the file before it asks the subagent catalog: the catalog knows who exists, not what was said. A file-restored swarm keeps its members, its board, its numbering and its closed state, and the tools read it like any live swarm, so `swarm_read` and `swarm_status` answer from the saved board instead of from a log-rebuilt view. The recorded owner is the coordinator, whatever session happened to trigger the read: a board restored through a member's session still belongs to its coordinator, so a member cannot reach the coordinator's tools by reading first. The current `boardLimit` is applied to the restored window, and the saved dropped count continues from there. Only when no file exists does the catalog recovery path run. A corrupt file — including one whose delivery record is malformed — is renamed `.corrupt` and ignored; a file written by a newer format is ignored and left untouched, never guessed at, and a file from an older build (before the owner field) is read as owned by the coordinator its file name carries. Mounting the plugin prunes files older than `persistDays`, once, with a warning if the sweep fails.

```yaml
- id: swarm-board
  config:
    persist: true
    stateDir: /var/lib/dsh/swarm-boards
    persistDays: 14
```

### The graph

The Graph tab draws the swarm as the Tasks graph of [dsh-better-sidebar](https://github.com/omdsh-dev/DSH-better-sidebar) (MIT, see `licenses/dsh-better-sidebar.LICENSE`): a layered top-down tree of two-segment cards on a canvas, the hub card at the top, one card per live member below it, and a fold card standing in for three or more members that never posted. Every card carries a kind badge (`Main agent`, `Worker`, `Verifier`, `Monitor`, `Auditor`), the name (the swarm's own title on the hub), the assignment, and a status bar with the state dot and the verb plus its detail. Connectors are the vendored bezier wires: a link is as heavy as the board traffic it carries and the newest post's link is the accent one.

The vendored sources live in `src/client/graph/` and keep their module names (`tasks-model.ts`, `tasks-graph-layout.ts`, `tasks-card.tsx`, `TasksGraph.tsx`, `styles.ts`). What changed is the input: the model is built from this plugin's snapshot — the hub, the members, the fold — instead of a session catalog, and the copy comes from the injected translator. The stylesheet is generated from the reference's CSS modules by `scripts/vendor-css.mjs`, which prefixes every class with `sbx_` so nothing collides with the panel's own sheet; regenerate it with `node scripts/vendor-css.mjs`.

### Tools

The plugin registers ten tools; the coordinator and its members see the same ones, and each call acts on the swarm of the session that makes it. `swarm_plan` and `swarm_verdict` exist in every composition, and refuse themselves when the plan gate is off; `swarm_vote` and `swarm_tally` refuse themselves in a work swarm.

| Tool | Purpose |
|---|---|
| `swarm_add_member` | Starts one named member (`name`, `role`, `brief`, optional `model`). Roles are `worker`, `verifier`, `monitor`, and `auditor`; a swarm keeps at most one auditor, and the runtime may already have started it. With the plan gate on it instead takes (`planId`, `assignmentId`) and starts the approved brief. In a survey swarm it also takes that member's own `concept` card, which must be new. Every member is a fresh context for one piece: each assignment starts its own member, and new work takes a new member with a new name instead of a follow-up to an existing one. Coordinator only. |
| `swarm_plan` | Submits the split for approval: one entry per fresh member with the exact brief it will start with, plus the request words the plan serves. One assignment never bundles sequential steps for one member, and an assignment's name must be new to the swarm and to the conversation's subagent catalog. Returns at once; the verdict wakes the coordinator. Coordinator only, plan gate only. |
| `swarm_verdict` | Answers the live plan: `pass`, or `object` with the user words it violates (`basis`), what diverges (`reason`) and the smallest correction (`fix`). Auditor only, plan gate only. |
| `swarm_post` | Posts to the board and wakes the members named in `to` or mentioned as `@name`. In a work swarm the coordinator cannot wake a member whose turn already settled (the auditor is exempt): new work needs a fresh member, while another member may still mention a settled one about its own piece. |
| `swarm_read` | Reads the newest posts the board still holds, filtered by sequence or by sender and recipient. |
| `swarm_status` | Shows title, task, members with activity, unreadable branches, and the newest post. |
| `swarm_vote` | Records one member's ballot in a survey swarm: its preference order over the other live members, with an optional one-sentence reason per name. No member sees another's ranking before the tally; the tally then quotes every ballot so the decision is auditable. Any live member may vote; the coordinator may not. Survey swarms only. |
| `swarm_tally` | Counts the survey's peer-only Borda ballots: points, first places, ties, and the dissent, with the ballots themselves. Refuses while a live member has not voted, and below three live members, because two ballots of one candidate each always tie. Coordinator only, survey swarms only, and it computes without ever picking a winner. |
| `swarm_concept` | Replaces one live member's concept card and wakes it with the new card, so a round re-runs with new lenses without removing the member. Coordinator only, survey swarms only. |
| `swarm_kill_member` | Removes one member and reports what each stop step confirmed. Coordinator only. |

A name is lowercased and then validated with the subagent runtime's own rule: a lowercase letter, then up to 31 more lowercase letters, digits, or `-` — 32 characters at most. `lead` (the coordinator), `coordinator`, `swarm` (the name runtime notices are posted from), `user`, `human`, and the group aliases `all`, `everyone`, `workers`, `verifiers`, `monitors`, `auditors` are reserved. A name must also be unused in the swarm and unused by any direct child the coordinator already has: the subagent catalog is append-only, so removing a member never frees its name, and replacement work needs a different one. `swarm_add_member` also refuses a member beyond `maxMembers`, refuses a second auditor, and refuses while every subagent slot is busy. A plan assignment takes a fresh name for the same reason, and in a work swarm the coordinator's post that would wake a settled member (other than the auditor) is refused: new work always gets a fresh member.

A concept is one text field on the member and is compared trimmed, lowercased, and single-spaced: two live members may not hold the same one, because a survey with two equal lenses has nothing left to compare. In a work swarm the field is optional and is only recorded.

### Survey mode

`/swarm survey <task>` runs the other mode. The coordinator still splits the question, but each member gets a **concept card** instead of a piece of work: the lens it reads the question from, the class of source it starts with, its prior hypothesis, the condition that would falsify it, and how it weighs evidence. No two members may hold the same concept, so the swarm compares several readings of one question instead of one reading repeated.

- A member collects read-only, writes its findings to the file the coordinator names, and posts one digest in which every claim carries its source and how it was checked.
- The coordinator publishes the voting rules before anyone votes, wakes every voter in one batched round, and then calls `swarm_tally`. It does not vote, choose, or re-rank: the ballots decide, and its job is to report the table verbatim.
- A ballot is peer-only and private until the tally: each member ranks the other live members, no member scores itself, and `swarm_vote` reports only how many have voted. A later vote replaces the earlier one, and the tally that settles the round quotes every ballot so the decision is auditable.
- The tally is code rather than judgement: equal totals share a rank and are never broken, and a shared first place — one name first on every ballot that ranked it — is never reported as agreement. The tally also measures the order agreement under it and names the case: `collapse` when the orders agree (re-assign the concept cards and run the round again) or `convergence` when they differ (report it with its dissent instead of spending another round).

Every live member votes, the auditor included, so the tally refuses until all of them have. A member added or removed after a vote has to be voted again, because its ballot no longer ranks the current roster. A round needs at least three live members: with two, each ballot ranks the one other member and both end tied, so there is nothing to decide.

### The auditor

The auditor is the one member whose subject is the coordinator rather than the work. It starts with the swarm (`auditor: false` turns it off) and runs on a fixed brief the coordinator never writes, because an auditor whose standards were drafted by the member it audits would inherit the very misreading it exists to catch.

It works in two turns of a fixed shape. Its first turn posts a `REQUEST:` restatement of what the user asked for, in the user's terms, followed by a `NOT REQUESTED:` list of what the task does not ask for. Every later turn — one per member the coordinator adds — answers with exactly one line: `AUDIT: pass @<who>`, or `AUDIT: object @<who> — <what diverges> | request: <the words it relies on> | fix: <one line>`. `<who>` names what was judged — a member, or `@lead` for the coordinator's own statement — because an auditor's turns can arrive in a different order than the assignments did, and the coordinator has to know which one a verdict answers. The runtime posts the assignment it is judging as a `swarm` notice addressed to it, so the board shows what was judged next to the verdict.

On its own it cannot block anything: the coordinator alone adds members, and its verdict is a board post. The pressure is that the coordinator is told to answer every `object` — either by changing the assignment or by saying in one line why the objection misreads the request — and that an objection about what the user asked for is a question for the user, not a debate with the auditor. An objection the coordinator ignores is restated once and then dropped, so a wrong verdict costs one post rather than a loop. Turning on the plan gate is what gives this role teeth (§[The plan gate](#the-plan-gate)); up to that point it names drift late rather than preventing it.

The runtime is the one that wakes the auditor, once per member that starts, so the coordinator is told not to announce the same assignment on the board as well: a second announcement of one assignment is a second wake, and the auditor answers each wake, which produced two identical `AUDIT: pass @file-writer` lines in a live run before that line existed. The coordinator mentions the auditor to correct an assignment or to answer an objection, not to announce one.

The cost is one auditor turn per member added, plus its first turn. A swarm with `maxMembers` < 2 starts none and reports why in the `/swarm` result instead of failing.

<a id="the-plan-gate"></a>
### The plan gate

`gate: plan` turns the auditor from a reviewer into a gate. The coordinator no longer adds whoever it likes: it submits `swarm_plan` with one entry per member, each carrying **the exact brief that member will start with**, plus the request words the plan serves. Every entry is one piece for its own fresh member: the runtime refuses a name already held by a member or any subagent in the conversation, and once a member's turn settles the coordinator cannot wake it again — later work is a new plan with a new assignment and a fresh name. The runtime posts the plan, hands the auditor the full text (not a digest — a board post is bounded, so the wake carries it), and returns immediately; the coordinator ends its turn and the verdict wakes it.

The auditor answers with `swarm_verdict`, a tool rather than prose: the state machine reads the arguments, so a malformed sentence cannot approve anything. `pass` approves the briefs as written; `object` carries the user words the plan violates, what diverges, and the smallest fix, and the coordinator must revise the plan. Every verdict needs a `basis` — the request line it rests on — for both pass and object, so a rubber stamp has to quote something. Objections are counted across revisions, so a plan that keeps coming back is what escalates; `maxObjections` (3) objections send it to the user, who approves with `/swarm approve <planId>` or stops the swarm.

Who approves depends on `approvalAuthority`. `escalation` (the default) and `auditor` let a `pass` approve the plan outright; `auditor` additionally refuses `/swarm approve`, so the human cannot overrule the auditor. `user` makes the auditor's `pass` a recommendation: the plan stays `submitted`, the coordinator is told in its instructions not to start anything yet, and `/swarm approve <planId>` is the only approval — which is also the way to overrule an `object` you disagree with, or a plan the auditor left pending. A plan nobody answers still fails on its timers either way, so a swarm cannot park forever waiting for a human who is not coming.

With `escalationPolicy: fail-fast`, a plan that reaches `maxObjections` becomes `unavailable` instead of `escalated`: a deployment that runs without a human fails visibly rather than waiting for an approval nobody will give.

The auditor holds the **task text** as the standard, not the conversation that follows it. A scope change the user asks for mid-swarm does not travel to the auditor's context: when the coordinator folds it into a new plan, the auditor judges it against the request and objects — which is what a live run showed, where the objection quoted the coordinator's own basis line back as "not the user's request". Raising the scope is therefore an explicit act: the user approves the plan (`/swarm approve <planId>`) or starts a new swarm with the new task.

Nothing waits inside a tool call. A submitted plan gets two timers: an idle nudge (`verdictIdleNudgeMs`, at most `verdictNudges`) and a hard cap (`approvalTimeoutMs`), after which the plan is `unavailable` and the coordinator is told to revise or ask the user. A late verdict for a superseded plan is refused (`PLAN_SUPERSEDED`), an assignment starts once (`ASSIGNMENT_CONSUMED`), and the auditor cannot be removed while the gate is on (`AUDITOR_PROTECTED`) because it is what the gate rests on.

The gate also holds the coordinator's own tools. While the gate is on, `tools/pre-execute` — the harness's shared policy waterfall — refuses the coordinator's mutating calls, so it cannot simply write the change itself while the plan is pending (`gateActions: always`), or until the plan is approved (`until-approved`), or not at all (`off`). The gate registers **prepended**, so it judges before any other policy in the chain rather than after it; that ordering is relative to load order, since cordis has one `prepend` and no numeric priority. Classification is an allowlist owned here: readers pass, this plugin's own `swarm_*` tools pass, and anything the plugin has never heard of — a new harness tool, an MCP server's tool — counts as a mutation. `extraReadOnlyTools` extends the reader set, and `gateActionsAsk: true` turns a refusal into an approval prompt (which degrades to a refusal when no approval channel is composed). Program-entry tools (`run_code`, `cua_run_code`) are the exception: a PTC agent reaches every tool only through them, so the entry passes while each tool the program calls is still judged by name; direct file access from a program is not a tool call and stays with the session sandbox.

Plan state lives in memory only. It survives a plugin reload and is gone after a host restart, and that is safe because child agents are not resident after a restart: nothing runs until something wakes it, and a new member needs a new plan. A member that already had an approved brief keeps that brief: another member may still wake it about its own piece, but the coordinator cannot wake a settled member or widen its brief — later work is a new plan and a new member.

`swarm_post` records what each delivery returned: the recipient's name and session id, `delivered` or `failed`, and on failure the harness error code with a short reason. The result repeats that record, so silence never looks like success — a post that reached nobody says so, a post addressed only to its own sender says it woke nobody, and a mention of an unknown name or of a removed member is reported rather than delivered. In a work swarm a coordinator post that would wake a settled member (other than the auditor) is refused with the fresh-member instruction, and nothing is appended or delivered; another member may still mention that member about its own piece. `swarm_read` and `swarm_status` append the same failure note to the post they show. A post with no recipients stays on the board and wakes nobody.

`swarm_read` returns the newest posts the board still holds, oldest first: `since` sets a sequence floor, `mentioning` keeps the posts one name sent or received, and `limit` defaults to 40 and caps at 100. The page is also bounded by `maxReadChars`, which keeps the newest posts and always keeps at least one, but the budget is a target rather than a ceiling: it trims older posts, never clips a post it keeps, and a page whose single post is already that large still returns that post whole, with the header and any delivery note pushing the page slightly over. The header prints the retained window (`the board holds #3–#22 of #22 written`), the posts the board limit dropped, and `(read budget reached)` when the budget trimmed the page or what it kept still exceeds it; `swarm_status` prints the same window.

`swarm_kill_member` marks the member removed and unhooks its session from the swarm before it stops anything, so that session's board tools are refused from that moment and its name stays taken. The result reports each step separately: whether a running turn had the cancel signal issued, and whether the activation's teardown resolved. A member rebuilt from the catalog has no activation handle left to release, so the only confirmation available for it is a catalog read after the cancel signal. When the result cannot confirm that the session stopped, it says so, gives the reason, and says the session may still be running. Removing a member does not free its name.

### Panel

The **Swarm** row sits in the left sidebar with the other panel rows (Plugins, Automation tasks, Context Insights, Task Board, Free Search). It opens a read-only panel for the swarm of the conversation the main view is showing, and shows:

| Part | What it reports |
|---|---|
| Header | The swarm title on the left; the swarm's state chip and, while it is open, a **Stop** action on the right. The chip reads **Active** with a green dot, **Stopped** with a muted one, **Recovered** with an amber one. **Stop** asks "Stop this swarm?" inline with **Stop** and **Cancel** (no native dialog), is disabled while the request is in flight, and shows the reason inline when the host refuses. A stopped swarm shows no action; stopping from the panel leaves one line saying the swarm was stopped and its board is kept. |
| Tabs | **Overview**, **Board** with the post count, **Members** with the member count, and **Graph**, which opens first. The tab is client state; switching tabs re-reads nothing. |
| Overview | A **GOAL** card — the caption, the title large, the task as its description, the recovered notes when the swarm was rebuilt, and the counts. A **Running N** card whose rows show a spinner, the member's current work (its tool as "Running <tool>", or its last assistant text), that event's age, and a member chip with its pixel avatar. A progress card, "X of Y members reported", that expands to the reported rows (green check, assignment, newest post, member chip) and an **Up next · n** block with hollow circles; when the board was rebuilt from the session log it says so under its own header, because only the coordinator's posts are in that board. A **Threads** section with one card per member that has a goal: its state, its posts against all board posts ("3 / 14 posts", or "No posts yet" once when it has none), its assignment, and its newest post as the "Now" line. A **The team** section: the coordinator's card (large avatar, role, this conversation) and a row of member avatars labelled @name, the selected one outlined. A survey swarm adds its mode and ballot progress to the meta line under the task (`Survey · 4 members · 7 posts · 2 of 4 ballots`). |
| Board | A search field and a filter button (failed deliveries only), then the posts newest first: avatar, `@sender → @recipients`, `#seq · age`, the body with inline code chips, and a warn-colored line for every failed delivery with the harness code and reason. A **New** divider separates the newest post. A runtime notice is drawn as a notice. When the store lost the board, the tab says it was rebuilt from the session log and that the swarm tools still read the live record. |
| Members | A search field, the coordinator row, then **Active · n** and **Standing by · n**: avatar, @name, role, the member's assignment (the full brief as the tooltip), a sub-line with its newest post (or "No posts yet"), and the session with its post count on the right. |
| Graph | One header with a pulsing live dot while the swarm is open, "N posts over Xm" and a **Hive | Timeline** switch, defaulting to the hive, plus the honest note when the board was rebuilt from the session log. **Hive**: a dotted canvas with the hub card above one row of participant cards. Each participant is a card — a role chip (`Main agent`, `Worker`, `Verifier`, `Monitor`, `Auditor`), the name (the swarm title on the hub, `@name` on a member), a clipped goal line, a hairline and a status row of a dot, a verb and a detail (`Running swarm_read`, `Idle just now · ready`, `Waiting`); a running card carries the accent border and a pulsing dot, a waiting or group card a dashed muted border. Three or more members that never posted and are not running collapse into a group card (`5 waiting`, `worker / worker +4`) with an Expand footer that swaps it for the individual cards. Connectors are dotted curves in the corridors between the cards: the hub connects through the band under it, member-to-member links dip below the row, only a connector new in this payload draws in, and only the newest carries the flow and its `#seq` label. Cards are real DOM elements over one SVG connector layer at the same coordinates, the canvas scrolls horizontally rather than shrinking a card, and hovering a card lifts it and keeps its own connectors while dimming the rest; selecting a member card rings it and opens the card under the drawing. | Cut response | When a request for the largest window still exceeds the response budget, the panel says how many posts and how many characters per post it had to cut. |
| Footer | When this snapshot was read. |

Every number is derived from the payload and nothing else: a work item is one live member, and it counts as reported once that member has posted on this swarm's board (the only completion signal the payload carries for a member); the Running card shows exactly the members the catalog reports as running; a thread exists only for a member with a goal; the timeline plots only real posts, on the sender's own lane. Inline goals are the payload's summary of the assignment — the kickoff preamble stripped host-side, the full brief kept as the tooltip. Avatars are synthesized from the member's name — a symmetric 5×5 glyph in one of four theme colors — so the same name always draws the same mark at 20 px and 40 px, with no image assets. A recovered board rebuilt from the coordinator's log carries only the coordinator's posts, so a member's count stays zero until it posts again; the progress card says that in one line rather than inventing the missing senders.

The panel reads one route the host half registers — `GET /__dsh-swarm-board/snapshot?sessionId=<id>` — and polls it every second while any member is running and every two seconds otherwise, pausing completely in a hidden tab. Switching to another panel unmounts it, which also stops the poll. The route requires the browser's signed-in peer (the same cookie the rest of the GUI uses) and requires a conversation id: it answers `200` with `{"swarm": null}` for a conversation without a swarm, `400` for a missing or malformed parameter, `404` for an unknown path under the prefix, and `401`/`403`/`503` when the request is not admitted. It answers about the one conversation it was asked for, never enumerates the others, and never receives a cross-origin request or adds CORS headers. Every response is capped at 256 KiB; a request that would exceed it is cut (posts first, then per-post text, then briefs) and reports the cut.

Which conversation it shows comes from the main view's reference, so it follows the user: a conversation with no `/swarm` yet shows the start hint, and viewing a member's own session shows the member's swarm (the id is resolved to its coordinator root first). After a plugin reload or a host restart, the panel rebuilds the swarm from the subagent catalog the same way `/swarm status` does, and additionally reads the session logs for what the store lost: each member's current work, its goal, and the board.

The **Stop** action calls one mutation the host half registers — `POST /__dsh-swarm-board/stop` with `{"sessionId":"<id>"}`. The route resolves the id exactly like the snapshot (a member session stops the swarm its coordinator owns) and calls the same function `/swarm stop` calls, so the two paths cannot drift: every live member is removed, the stop is remembered so recovery cannot rebuild the swarm, a runtime notice goes on the board, and the record is closed. Because a resource answers GET and HEAD only, this endpoint is its own exact-path handler route; it requires the same signed-in peer as the read, and adds a CSRF defence for a mutation — a request without `Sec-Fetch-Site: same-origin` and without an `Origin` whose host matches the request host is refused with `403` before any body is read. It then requires `application/json` (`415` otherwise), reads at most 4 KiB (`413` beyond that), and validates the id (`400`). An unknown conversation is `404`; an already stopped swarm is `200` with `alreadyStopped: true` and no work done. Success is `200` with the fresh snapshot plus `stopped: true` and the stop report — how many members were removed, how many were confirmed idle, and the ones whose session could not be confirmed stopped. Nothing is cached, and every error is a JSON body. A stopped swarm's snapshot lists no members: they were removed when it closed, so the panel reads as a finished run rather than a roster of the removed.

### What the panel reads from the session logs

The board, the member goals and every member's current work are all already in the durable session logs, so a reload does not have to lose them. When the host composes the `sessionQuery` service (a profile without it still gets the panel, without these details), the panel's route reads:

| Detail | Read | Bound |
|---|---|---|
| A member's current work | The tail of that member's log: the newest `tool/call`, `assistant/message`, or `turn/end` decides between a running tool name, the head of the last assistant text, and idle since the turn ended. | Last 40 events, cached 5 s per member; a failed read shows nothing and never fails the panel. |
| A recovered member's goal | The first `user/message` of its session, skipping a fork's inherited prefix, so a rebuilt member shows the work it was given instead of a placeholder. | First 320 characters, cached 5 s. |
| A board the store lost | One semantic scan of the coordinator session for `tool/call` events whose text names `swarm_post`, so distance in the log does not matter; each hit is then read with a small trailing window to pair its `tool/result` by call id, numbered in event order. | One scan plus at most `boardLimit` + 8 reads (never more than 401), eight at a time, cached 5 s, and never more than 400 posts. |

A rebuilt board's delivery record is read back out of this plugin's own result text, so a post whose result never reached the log shows no delivery rather than a guessed one, and a call that failed reports every recipient as failed with the harness code.

The panel's copy is localized through the client locale service in English and Korean, and it draws only with the host theme's semantic tokens, so both color schemes and the user's font size apply.

-----

<a id="understand-the-implementation"></a>
## Understand the implementation

<details>
<summary>Implementation internals — click to expand</summary>

`src/index.ts` validates the row's configuration and registers the tools on `ctx.tools`, then registers the command inside `ctx.inject(['commands'], …)` so a headless composition keeps the tools without a command surface, and the panel's route inside `ctx.inject(['webServer'], …)` so a composition without a web server keeps everything else. The plugin declares `inject = ['tools', 'subagents']`. The store is one module-scope record per process, because a host-side reload re-runs `apply()` but keeps loaded modules; the first row's `boardLimit` therefore owns retention until a host restart.

`src/command.ts` owns `/swarm`. Starting a swarm creates the records in `src/store.ts` and submits the coordinator brief with `agent.steer`, so the command itself creates no model turn and the coordinator work is an ordinary conversation step. `status` and `stop` read or tear down the same records without submitting anything, including a swarm rebuilt from the catalog after a reload.

`src/tools.ts` implements the ten tools over the public subagent service. `swarm_add_member` checks the provider, the name, the member ceiling, and the tree's free subagent slots, then calls `ctx.subagents.startActivation` with `delivery: 'parent'`, so the coordinator receives the runtime's own completion notice; the returned activation is retained so removal can `interrupt` and `dispose` it. `swarm_post` numbers the post, resolves recipients in `src/mentions.ts`, delivers one message per recipient with `ctx.subagents.sendMessage`, and stores the per-recipient outcome on the post. `swarm_read` fits the selected posts to `maxReadChars` before rendering them.

`src/runtime.ts` maps a calling session to its swarm: the coordinator by the swarm's owner id, a member by its recorded child id. When this process has no record, the swarm is rebuilt from the subagent catalog the coordinator's session owns: `rootOf` resolves the live tree root, `listDescendants` reads that root's `subagentCatalog` projection without loading an Agent, and only direct children labelled `worker`, `verifier`, `monitor`, or `auditor` become members. The rebuild needs at least one such child and never starts or wakes anyone. A module-scope record of stopped tree roots and removed sessions keeps recovery from undoing a `/swarm stop` or a removal inside the same process, because the catalog itself is append-only and still lists both.

`src/snapshot.ts` projects the store plus one catalog read into the panel's body: members with the state `/swarm status` prints and the raw activity beside it, the newest post window with each text and brief bounded and flagged when cut, the retained board window, the counts, the failed deliveries already recorded on each post, and the session-log facts beside them. It also owns the two cached catalog readers — member activity (one read per second, shared by every tab) and catalog-only recovery (a miss is remembered for five seconds, so a conversation without a swarm does not read the catalog on every poll) — the byte-budget ladder, and the session id to coordinator-root resolution. `src/sessions.ts` owns every session-log read: the tail window that decides what a member is doing, the goal of a recovered member, the board rebuild, and the root walk; each is bounded, cached for five seconds in an LRU of 32 entries, and contained so a failed read costs one line rather than the body. The board rebuild scans the whole session once through `filterEvents` — documents, not events — and then reads only the matching calls, so a conversation of any length rebuilds its board without reading it event by event; a host without the scanner falls back to the `tool/call` headers from one `listEvents` call and stops reading as soon as the board limit is reached. `src/lru.ts` is the count- and time-bounded cache both use. `src/web.ts` serves the body over a `prefix` resource route with the default `required` credential policy; it reads nothing else and mutates nothing.

The route reads exactly one conversation per request and requires its id; there is no parameterless listing. This process serves one user's sessions — the host's own single-owner premise — so a credentialed read of a named conversation is the authority the page already has, and the route never enumerates what else the process holds. Caches are per route registration, bounded to 32 entries each, so a long-lived host cannot accumulate state for conversations nobody is watching.

The browser half lives in `src/client/`: `index.ts` registers the sidebar row and the `main` panel under the same id, plus one stylesheet effect and one dictionary effect; `panel.ts` renders the header, the tabs and the four views, owns the poll, and keeps the tab, the selection and each tab's filter as client state; `views.ts` renders one tab body each; `derive.ts` derives task progress, groups, threads, search and code segments; `graph.ts` lays out the lane timeline; `avatar.ts` synthesizes the pixel avatars; `session.ts` resolves which conversation to ask about (the main view's reference, then the Workspace's persisted selection, then the cross-conversation view); `locale`-bound copy lives in `locales.ts`, and the view helpers in `format.ts` build every string so they are testable without a DOM. The panel takes its translator through the registration's `inject` face rather than the renderer-synthesized `t` seat: an installed bundle's declared `locale` namespace does not resolve through that seat, while `bind()` on the locale service — which the sidebar label already uses — does, and one source keeps every string working. `build.mjs` bundles it as CommonJS wrapped in `window.__ModuleLoader__.load({ id, factory })`, leaving React and the other platform modules to the client module table's `require`; the build options live in `scripts/bundle.mjs` so the browser-half regression test exercises the same artifact.

The plugin keeps no runtime import of a harness package. Messages are built with `crypto.randomUUID()` in `src/message.ts`, which declares its own `swarm` source kind into the merge-extensible message source map; `@deepseek-ai/*` appears only in type positions and dev dependencies. A profile can therefore resolve harness packages however it likes without the plugin loading a second copy.

</details>

-----

<a id="model-experience"></a>
## Model Experience

### Coordinator

#### What the model sees

`/swarm <task>` submits one user-role message attributed to the plugin: the swarm title, the task verbatim, and the coordination rules (one member per non-colliding piece, one piece per member in a fresh context — never a second piece or later step on an existing member, a brief that finishes in one run, brief format, one verifier per two to four workers that must name the command it ran and that command's exit status, board-only communication, end the turn instead of polling, one consolidated report), plus the rules the runtime enforces: the name rule, the live-member ceiling, the one-auditor rule, and that the coordinator cannot wake a settled work member. When an auditor started, the brief also names it, states that its `AUDIT:` lines must be answered, and says that a restatement of the request which differs from the coordinator's own reading is a question for the user. With `gate: plan` it also replaces the add-member rules with the plan rules: submit the exact briefs with one fresh member per piece and end the turn, start each approved assignment by id, revise on `object`, never send a later step to an existing member, and treat its own mutating tools as refused until the plan is approved — plus, under `approvalAuthority: user`, the wait for `/swarm approve`. A survey swarm swaps the split for the concept rules: every member gets a five-field concept card, the voting rules are published before anyone votes, every voter is woken in one batched round, and the tally is reported verbatim, because the coordinator does not choose or re-rank. Later turns arrive as relay messages from members, as the runtime's completion notices, and as tool results.

#### Token effect

The brief is one message; each member's work happens in its own context. Every delivered post and notice appends to the coordinator transcript until compaction.

#### KV Cache effect

The brief is append-only after the existing history. Tool schemas are fixed at registration, so the cached prefix survives unless the composition changes.

### Members

#### What the model sees

Each member starts from its brief: its name, role, the coordinator's name, the swarm task, its own ownership and no-touch rules, the roster of members that existed when it was added, the board rules, and its role-specific rule. In a work swarm it is also told to finish its brief in this first turn instead of waiting for a later signal from the coordinator. It sees the tools, never the conversation. The auditor's role rule is the longest and the only one that replaces the completion report: its first turn restates the request, and every later turn is one `AUDIT:` line. A survey member also gets its own concept card and the voting rules: it works only that lens, writes findings to the named path with a source and a check per claim, and votes with `swarm_vote` without reading another ballot first.

#### Token effect

An independent context per member; the parent pays only for the brief it wrote.

#### KV Cache effect

Independent of the parent's prefix.

### Tools

#### What the model sees

Ten schemas with one line of behavior and parameter rules on the parameters. Results are text: delivery outcomes, board pages, status lines with their unreadable branches, ballot counts, tally tables, and removal reports.

#### Token effect

Ten schemas per request for agents in a swarm; there is no system-prompt section.

## Known Limitations and Deferred Work

<a id="known-limitations-and-deferred-work"></a>

- **The board is one file per conversation, and the catalog is still the membership fallback.** The file holds membership, the board and the closed flag, so a restart resumes exactly where the swarm stopped; a conversation whose file is gone falls back to the subagent catalog, which needs a live tree root and at least one direct child labelled `worker`, `verifier`, `monitor`, or `auditor`. That fallback rebuilds membership only: its title and task are placeholders, every brief is the recovery placeholder, and its board is empty until members post again. The per-process memory that keeps a stop from reviving a swarm is still memory, so a host restart relies on the saved closed flag instead. A file the process cannot write is a warning, and that swarm simply does not persist.
- **Member names stay reserved in the conversation.** A member's child session outlives its swarm, and the catalog never forgets a name, so adding a second member with a name an earlier swarm here used is refused with an explicit message; pick another name.
- **No automatic monitor.** The `monitor` role exists and is briefed, but nothing wakes it on a quiet board; the coordinator must mention it.
- **The auditor only bites when the gate is on.** With `gate: off` its verdict is a board post the coordinator may ignore: the plugin names drift late rather than blocking it. With `gate: plan` it holds the member start and the coordinator's mutating tools, but three edges remain. It judges plans and assignments, not the coordinator's final report to the user. Its per-assignment `AUDIT:` line is prose the runtime never parses, so a malformed verdict costs a turn rather than a refusal (only the plan verdict, a tool call, is structural). And a coordinator that already holds an approved brief can still send that member instructions outside it — `sendMessage` is the orchestration itself, so that boundary stays with the auditor's reading rather than with a refusal.
- **Stopping a swarm does not undo a member's in-flight work.** `interrupt` is fire-and-return: the cancel signal is issued before the stop returns, but the member keeps running until it observes it, so a write already in flight can land after the result reports every member removed. The files are the member's work, not the plugin's, and nothing here reverts them — check the working tree after a stop if the swarm was mid-edit.
- **Members share the workspace.** No per-member working copies are created, so overlapping edits collide exactly as they would with parallel subagents.
- **Board tools must reach the member's preset.** The plugin registers them at profile scope, which every agent inherits; a member preset that restricts tools would leave the member unable to post, and it would fall back to its final summary in the completion notice.
- **One swarm per conversation**, and only the conversation root can start or remove members.
- **The ring has a floor.** A caption leaves its node outward, into the space beyond the ring, so the ring radius never drops below 104: at 90 a single waiting group sat too close to the coordinator, its caption crossed the coordinator's badge and the only edge was a 26 px stub hidden under both circles. The ring grows four units per slot up to 108, the most the 360-unit viewbox holds with a caption above the top node, and each node's caption gets its own character budget measured from the nearest circle, caption or edge it could touch, and its side is chosen against the edges it could cross — the whole line stays in the tooltip, and a caption with no room is omitted rather than drawn over a neighbour.
- **A node subtitle is one clipped line, not a transcript.** It shows the member's current tool, the head of its last message, or how long ago its turn ended, clipped to 18 characters with a tooltip carrying the full line; the coordinator, whose own session the panel does not read, shows its catalog activity word instead. The waiting group collapses only when it would hold at least three members, and the ring stops growing at eight nodes, so an expanded group beyond that is legible but tight. The hive is a ring, not a force-directed graph. Positions are a function of the roster, so the same swarm always draws the same picture and a test can assert every coordinate: the ring radius grows with the member count up to eight and stops there, which keeps a larger swarm readable rather than piling nodes up. There is no simulation, so a member's position says nothing about its activity. The timeline keeps playback by slider only: it reveals the log up to a chosen post and the Live button restores all of it, with no play/pause pretending to advance on its own.
- **A progress row is a member, and "reported" means it posted.** The payload has no per-member task list, so one live member is one row and a member counts as reported once it has posted on this swarm's board. A board rebuilt from the coordinator's log carries no member posts, so every member reads as not reported yet until it posts again — the card says that in one line.
- **The panel stops but does not start or post.** The **Stop** action is the only mutation, and it stops through the host's own user authority rather than an agent in the target's ancestry: the request was admitted by the host's credential policy and carries no Agent, so it does not go through the tool's ancestry check. `/swarm <task>` and the tools remain the way to start a swarm or talk on its board. A post's text is bounded to 800 characters for the wire (the panel asks for that bound) and a cut post is marked, so reading the rest means opening the conversation.
- **The panel needs a web server and a signed-in browser peer.** A headless composition keeps the tools and the command and simply has no row. A profile that composes no authentication provider refuses the route's `required` policy, and the panel says so instead of the plugin weakening the route.
- **`boardLimit` is fixed for the life of the host process**, because the store outlives a plugin reload by design; changing it takes a host restart.
- **Deferred work, not present in this version:** the plan state in the panel (the board and `swarm_status` show it, the panel does not yet), per-assignment approval so a single bad brief does not need a whole new plan, path-level verification of a worker's writes against its brief, a wake budget so a coordinator that adds eight members costs eight auditor turns rather than a coalesced one, refusal of overlapping write scopes at add time, per-worker worktrees, a wait that parks a member at zero idle tokens until a mention arrives, a verifier command gate that refuses a completion naming no command and exit status, and lazy tool surfacing that registers the ten tools only once a swarm starts.
- **A survey's tally guard is per process, and its concepts are only as distinct as their text.** The refusal to repeat a tally over unchanged ballots lives in memory, so a reload forgets it and `revote: true` is the explicit way to ask for the same table again. Concepts are compared trimmed, lowercased, and single-spaced, so two paraphrases of one lens pass as different ones: the check catches a copy, not a synonym. And every live member votes, the auditor included, so a survey swarm with an auditor needs that ballot too before the tally will run.
