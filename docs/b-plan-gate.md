# B안 v2.1 — 승인 게이트(L1) + 액션 게이트(L2) 설계안

> 상태: **구현됨 (0.14.0, `gate: plan`)** · 목적: 다른 LLM 검토용 자기완결 문서 · 구현 편차는 §16
> v2.1: v2 자체 모순 1건(넛지↔질의)과 L2 구멍 3건(L2 기본값, 훅 순서·범위, 메모리 상태↔워커 수명)을 먼저 봉합. 변경 내역 §15.

---

## 0. 이 문서를 읽는 사람에게

리뷰어가 저장소를 읽지 않아도 판단할 수 있도록 플랫폼 사실(§1)을 먼저 적고 그 위에 설계를 얹는다. v1의 전제("플러그인은 코디네이터 도구를 가로챌 수 없다")는 **반증됐고**(§1.2), 그 결과 B안은 계획 게이트(L1)와 액션 게이트(L2) 두 층이 된다.

검토 질문은 §12, 반증 대상 주장은 §13에 모았다.

---

## 1. 플랫폼 사실 (코드 확인 결과)

### 1.1 현재 플러그인(A안, npm 0.13.2)

- `/swarm <task>` → swarm 생성 → 감사자 자동 기동 → 코디네이터 지시 주입.
- `swarm_add_member`마다 런타임이 `Assignment announced: @x (role) — <brief>` 게시 + 감사자 wake.
- 감사자: `REQUEST:` / `NOT REQUESTED:` / `AUDIT: pass @x` / `AUDIT: object @x — …` 게시. **차단력 없음**.
- 도구 5개, 게이트 없음. 상태는 메모리 store + 대화 단위 JSON(보드).

### 1.2 도구 실행 훅 — C1 반증

`@deepseek-ai/dsh-tools`의 실행 파이프라인은 플러그인이 구독할 수 있는 waterfall 이벤트를 제공한다:

| 이벤트 | 시그니처(요약) | 용도 |
|---|---|---|
| `tools/pre-execute` | `(exec, next) => Promise<PreToolDecision>` | 디스패치 전 **allow / deny / cancel / ask** |
| `tools/execute` | `(exec, next)` | around-dispatch(타임아웃·재시도·계측) |
| `tools/post-execute` | `(exec, result, next)` | 결과 수용/치환/차단 |

- `PreToolDecision = {kind:'allow'} | {kind:'deny', reason, info?} | {kind:'cancel'} | {kind:'ask', reason?, displayReason?}`
- `exec`: `{ name, args, agent?, parent?, signal, ... }` — `parent`는 PTC/워크플로가 만든 **중첩 호출**에 설정된다.
- **등록 옵션**: `ctx.on(event, listener, options?)`에서 `prepend?: boolean`(boolean은 shorthand). 수치 priority는 없다 → **먼저 실행되려면 `prepend: true`**. 구현은 `unshift`다(cordis `events.js`: `options.prepend ? 'unshift' : 'push'`). 따라서 **나중에 로드되는 플러그인이 `prepend`를 쓰면 그쪽이 더 앞선다** — L2의 "항상 먼저"는 로드 순서에 의존하는 상대적 보장이다.
- **`ask`의 해소**: 파이프라인 `serviceAsk`가 승인 seam(`ctx.get('approval')`)으로 위임한다. 승인 채널이 없는 조합에서는 **deny로 degrade**한다(fail-closed). 즉 `ask`는 "사람이 있으면 1회 허용, 없으면 거부"로 안전하다.
- **실증 선례**: `@deepseek-ai/dsh-experimental-auto-review`가 `ctx.on('tools/pre-execute', async (exec, next) => …)`로 호출을 LLM 심사한다. 이 프로필에서는 해당 번들이 **비활성**(official, enabled=false)이라 현재 워터폴에 다른 소비자는 없다.
- **분류 메타데이터는 없다**: `ToolDefinition`에 `readOnly`/`mutating` 같은 플래그가 없다(확인). `dsh-plan-mode`도 설치본에 분류기를 노출하지 않는다. 따라서 읽기/쓰기 구분은 **플러그인이 소유한 이름 기반 능력표**로 해야 한다(§5.2).

**따라서** 코디네이터의 `write`/`edit`/`apply_patch`/`pwsh` 호출도 플러그인이 거부할 수 있다.

### 1.3 툴 타임아웃은 선언제 (C2, 보조 근거)

`@deepseek-ai/dsh-tool-call-timeout-policy`는 `exec.definition?.timeoutMs`가 선언된 도구만 감싸고, 없으면 `next()`로 통과시킨다(기본값 없음). 동기 게이트는 스스로 상한을 선언하지 않으면 무한 대기할 수 있다. 단 이는 동기 게이트의 절대적 배제 사유가 아니다(§3.1에서 4순위).

### 1.4 `sendMessage` 전달 의미론 (C3 확인 완료)

`manager.ts`: `sendMessage` → `deliverToMember` → `submitAdmitted` / `sendWaking`.

- resident 대상: 인박스 `deliver(...)` 후 `wake(activation)`.
- 비resident 대상: `agent.steer(message)` — idle이면 턴 시작, 실행 중이면 다음 스텝 수신.
- 반환은 **인박스 수락 id**. 대상 턴 완료를 기다리지 않는다.
- 거부: 트리 밖/재개 불가(`UNAUTHORIZED`/`NOT_RESUMABLE`), teardown 중(`assertAdmitting`).

**결론**: busy여도 메시지는 큐잉+웨이크되어 유실되지 않는다. teardown 중이면 거부되며 §8의 fail-closed 경로로 처리한다.

### 1.5 수명 경계

- **자식 에이전트는 호스트 재시작 후 resident가 아니다.** 카탈로그·세션은 남지만 live Agent는 없고, `restoreTarget`은 **메시지를 전달할 때** 복원한다. 즉 아무도 깨우지 않으면 아무 워커도 돌지 않는다.
- 플러그인 리로드는 프로세스 메모리 store를 유지한다(모듈 스코프). 호스트 재시작은 초기화한다.
- 게이트 상태를 워크스페이스 JSON에 두면 코디네이터가 §1.2 구멍으로 위조할 수 있다 → **메모리 전용**(§4.5).

---

## 2. 목표 / 비목표

### 목표

- **G1 (L1)** 승인 없이 멤버를 추가할 수 없다(무단 팬아웃·비용·폭발 반경).
- **G2 (L1)** 거부 사유가 보드에 남고 수정→재제출→재판정 왕복이 가능하다.
- **G3 (L2)** 게이트가 켜진 swarm에서 **코디네이터는 변이 도구를 쓸 수 없다**. 실행은 승인된 워커만 한다.
- **G4** 사용자가 세션을 죽이지 않고 게이트를 해소할 수 있다(`/swarm approve <planId>`, `/swarm stop`).
- **G5** fail-closed. 예외는 `gate: 'off'`와 명시적 `ask` 승인뿐.

### 비목표

- 워커가 승인된 brief의 **의미**를 넘는 행동의 기계적 판정(경로 귀속 불가; A안 감사자 담당).
- 최종 사용자 보고서 검증.
- 악의적 코디네이터의 완전 격리(같은 워크스페이스를 공유한다). 위협 모델은 §3.4.

---

## 3. 설계 결정

### 3.1 비동기 게이트 (동기안은 대체안)

코디네이터가 `swarm_plan` 제출 → 툴 즉시 반환("판정 대기, 턴 종료") → 감사자가 `swarm_verdict` → 런타임이 상태 갱신 + 코디네이터 wake → 다음 턴에 `swarm_add_member`.

**기각 근거(우선순위 순):**

1. **복구 경계 상실** — 동기 `await` 중 재시작·인터럽트가 오면 승인 상태를 복구할 턴 경계가 없다. 비동기는 상태 기계가 단일 진실이고, 재시작 시 `none` 초기화로 끝난다.
2. **object → 수정 왕복의 생존** — 감사자의 거부는 코디네이터의 **계획 수정**을 요구한다. 동기 호출 안에서 코디네이터는 묶여 있어 계획을 고칠 수 없고, object는 왕복 없이 소멸한다.
   *v2 정정*: v2는 이 항목을 "감사자↔코디네이터 양방향 질의"라고 적었으나, §4.3의 턴 종료 감지와 충돌한다. **판정 중 질의는 프로토콜에 넣지 않는다**(§4.3). 근거는 "질의"가 아니라 "수정 왕복"이다.
3. **스케줄러 밖 실행** — 이 swarm은 "대기하면 턴 종료" 규약이다. 동기 블로킹은 코디네이터를 런타임 스케줄 밖에서 멈춰 세운다.
4. **(보조) C2** — 선언된 `timeoutMs`가 없어 동기 대기에 기본 상한이 없다. 선언하면 회피 가능하므로 결정적 근거가 아니다.

**비동기 비용**: 계획당 턴 +1. 계획은 배치 단위라 멤버 수에 비례하지 않는다.

### 3.2 계획은 `brief` 원문까지 담는다 (TOCTOU 제거)

v1은 `objective`(요약)만 승인해, 코디네이터가 `brief` 작성 시 승인 범위를 넘는 지시를 끼워 넣을 수 있었다.

- `swarm_plan.assignments[] = { id, name, role, brief }` — **워커에게 내려갈 brief 원문**이 승인 대상.
- `swarm_add_member({ planId, assignmentId })` — 자유 brief를 받지 않고 런타임이 승인 brief를 주입.
- 감사자는 계획 단계에서 brief 원문을 본다(A안보다 이른 시점, 동일한 근거).

### 3.3 승인 수신은 도구로

`swarm_verdict` 인자에서만 판정을 읽는다(텍스트 파싱 금지). 툴 호출 누락은 §4.3의 3단 방어(턴 종료 감지 → 넛지 2회 → `unavailable`).

### 3.4 위협 모델

막는다: 승인 없는 멤버 추가, 승인 없는 워크스페이스 변경, 감사자 제거를 통한 무력화.
못 막는다: 승인 후 브리프 범위를 넘는 지시(의미 판정), 동일 모델 계열의 맹점 공유, 호스트 관리자 권한의 메모리 조작.

- **승인된 워커에 대한 후속 지시** — 코디네이터가 이미 떠 있는 워커나 재시작 후 `restoreTarget`으로 깨어난 워커에게 `sendMessage`(보드 멘션)로 브리프 밖 수정을 새로 지시하는 경로는 기계적으로 막지 않는다. `sendMessage`를 막으면 오케스트레이션 자체가 죽으므로, 이 경계는 **감사자의 대화 관측 영역**으로 남긴다. §4.5의 "기존 승인 브리프로 계속 일한다"는 *워커가 스스로 하는 일*을 뜻하며, 깨우는 메시지에 실린 새 지시까지 승인된 것으로 간주한다는 뜻이 아니다.

---

## 4. L1 — 계획 게이트

### 4.1 상태

```
planState ∈ { none, submitted, approved, objected, escalated, unavailable }
planId    : 단조 증가(supersede 감지)
assignments: [{ id, name, role, brief, status: 'pending' | 'spawned' | 'closed' }]
objections: 연속 object 횟수(계획 단위)
```

### 4.2 전이

```
none ──swarm_plan──▶ submitted ──pass──▶ approved ──add──▶ approved(부분 소진)
  ▲                    │  │                                   │
  │                    │  └─object──▶ objected ──swarm_plan──▶ submitted
  │                    │                 │ objections ≥ max
  │                    │                 ▼
  │                    │             escalated ──사용자 승인──▶ approved
  │                    └─auditor offline / 넛지 소진 / hard timeout──▶ unavailable
  └──────────────── 사용자 /swarm approve <planId> (어느 상태에서든 approved)
```

### 4.3 판정 대기 감시 — **질의는 프로토콜에 없다**

- 감사자는 판정 전에 코디네이터에게 질의하지 않는다. 보완이 필요하면 그것이 곧 `object(basis, reason, fix)`다. (v2의 "양방향 질의" 가정 삭제.)
- 넛지 조건(모두 만족): `planState === 'submitted'` **그리고** 현재 `planId`에 대한 verdict가 없음 **그리고** 감사자 에이전트가 idle.
- 넛지: 감사자에게 시스템 메시지 1줄(`swarm_verdict를 호출해야 게이트가 열린다`), 최대 `verdictNudges`(2)회. `verdictIdleNudgeMs`(45s) 후 첫 넛지, 넛지 간 45s.
- 넛지 소진 또는 `approvalTimeoutMs`(10분) 도달 → `unavailable`.
- 감사자 턴이 끝나지 않았으면(계속 작업 중) 넛지하지 않는다 — 타이머는 유지.
- **stale verdict**: `verdict.plan === planId && planState === 'submitted'`를 모두 만족할 때만 반영. 불일치 → `PLAN_SUPERSEDED` 반환, 상태 불변.

### 4.4 소비 규칙

- 승인 assignment만 `swarm_add_member({planId, assignmentId})`로 소환, `pending → spawned`.
- 같은 assignment 재소환 → `ASSIGNMENT_CONSUMED`(재승인 필요).
- 멤버 제거 시 `spawned → closed`, 재소환은 재승인.
- 승인된 계획에 새 계획 제출 → `submitted` 강등.
- 게이트 ON에서 감사자 제거 → `AUDITOR_PROTECTED`. 감사자는 `/swarm stop`으로만 내려간다.
- 감사자 판정은 **불변 세션 id + role**으로 확인(이름 문자열 의존 금지).

### 4.5 재시작·수명 불변식 (v2.1 보강)

- 게이트 상태는 **프로세스 메모리 전용**. 플러그인 리로드에는 살아남고(모듈 스코프), 호스트 재시작에는 사라진다.
- 재시작 후 `plan = none`. **스플릿 브레인 위험 없음**: 자식 에이전트는 resident가 아니므로(§1.5) 승인 없는 상태로 돌아가는 워커가 없다. 새 멤버는 `swarm_plan`을 다시 거쳐야 한다.
- 재시작 전에 승인된 브리프로 이미 존재하던 멤버는 깨어나면 **그 승인된 브리프로** 계속 일한다. 이는 승인 범위 내이므로 허용하되, **`swarm_add_member`는 여전히 게이트를 통과해야 한다**.
- 카탈로그 복구로 재구성된 swarm은 `plan = none`이며, 코디네이터가 계획을 다시 제출할 때까지 새 멤버를 추가할 수 없다.

---

## 5. L2 — 액션 게이트 (`tools/pre-execute`)

### 5.1 정책과 강도

`apply()`에서 **`prepend: true`**로 등록한다(다른 소비자보다 먼저 판정).

```ts
ctx.on('tools/pre-execute', async (exec, next) => {
  const decision = gateAction(exec)     // 아래
  return decision ?? next()
}, { prepend: true })
```

`gateAction(exec)`:

1. `gate !== 'plan'` → `undefined`.
2. `exec.agent` 없음 → `undefined`.
3. `exec.agent.id !== swarm.coordinatorId`(열린 swarm의 코디네이터가 아님) → `undefined`. **감사자·워커·일반 세션은 영향 없음.**
4. `gateActions` 강도에 따라 결정:
   - `off` → `undefined`
   - `until-approved` → `planState === 'approved'`면 `undefined`
   - `always` → `undefined` 없음(항상 게이트)
5. 능력표 판정(§5.2): 읽기 전용 → `undefined`. 변이/미지 → `deny`(또는 `ask`, §5.4).
6. **중첩 호출도 동일 규칙**: `exec.parent`가 있는 PTC/워크플로 내부 호출도 같은 판정을 받는다. 코디네이터가 코드 실행 래퍼로 쓰기를 밀반입하는 경로를 막는다.
   **확인됨**: PTC는 내부 호출에 **바깥 호출의 `agent`를 그대로 전파**하고 `parent` 토큰을 붙인다(`tool-registry-ptc/src/ptc.ts`: `...exec.agent ? { agent: exec.agent } : {}, parent: exec.token`). 따라서 체인을 거슬러 올라갈 필요 없이 `exec.agent.id` 비교로 충분하다. `exec.agent`가 없는 변이 호출은 게이트가 열려 있으면 **deny**(귀속 불가 = fail-closed).

**기본 강도는 `always`**(v2.1 변경). 이유: `until-approved`는 "1인 조사 플랜"으로 승인만 받아낸 뒤 코디네이터가 풀려나 직접 변이하는 **더미 플랜 우회**를 허용한다. 게이트가 켜진 swarm의 코디네이터는 오케스트레이터이므로 변이 도구가 필요 없다. 코디네이터가 직접 수정해야 하는 배포만 `until-approved`를 opt-in한다.

### 5.2 능력표 (denylist가 아니라 allowlist)

`ToolDefinition`에 `readOnly` 플래그가 없고 재사용할 분류기도 없다(§1.2). 따라서 플러그인이 **읽기 전용 이름 집합**을 소유하고, 그 외는 **미지 = 변이**로 취급한다(fail-closed).

- 읽기 전용(기본): `read`, `glob`, `grep`, `web_fetch`, `web_search`, `weather`, `skill`, `present`, `todo_write`, `ask_user_question`, `job_output`, `job_list`, `list_*`, `mcp__*` 중 읽기 계열은 명시 등록으로 확장.
- 변이: `write`, `edit`, `apply_patch`, `pwsh`, `bash`, `workflow`, MCP 쓰기 도구.
- 프로그램 진입(`run_code`, `cua_run_code`): PTC 에이전트가 직접 호출할 수 있는 유일한 도구이므로 진입 자체는 통과시키고, 프로그램이 `tools.*`로 부르는 중첩 호출을 이름으로 판정한다(§5.1-6). 진입까지 막으면 코디네이터가 `swarm_plan`조차 부를 수 없어 게이트가 스스로를 잠근다. 프로그램이 Node API로 파일을 직접 쓰는 것은 도구 호출이 아니므로 이 게이트가 아니라 세션 샌드박스가 경계다.
- 이스케이프: `extraReadOnlyTools: string[]`(배포별 추가).

**용어 정리(v2.1)**: v2는 앞에서는 거부 목록처럼, 뒤에서는 allowlist라고 적어 모순이었다. 구현은 **allowlist 하나**다.

### 5.3 거부·질의 응답

```
deny(reason: "swarm plan #3 is submitted (awaiting @auditor); the coordinator cannot change the workspace. Submit or revise the plan with swarm_plan, or ask the user with ask_user_question. Approved work is done by members.")
```

또는 `ask`(§5.4). 승인 후(`until-approved`)에는 정상 통과.

### 5.4 `ask` 승격 (진단·오탐 완화, v2.1 추가)

`gateActionsAsk: true`(기본 `false`)면 변이/미지 도구에 대해 `deny` 대신 `ask(reason, displayReason)`를 반환한다.

- 사람이 있으면 1회 허용(감사 로그에 남음), 없으면 `serviceAsk`가 **deny로 degrade**.
- `always`에서도 "이 한 번만" 예외를 사람이 줄 수 있어 "승인 전 진단 불가" 비판을 완화한다.
- 기본 `false`인 이유: 무인 실행에서 `ask`는 매번 deny로 떨어지며 경고 로그만 늘린다. 대화형 배포에서 켠다.

### 5.5 L2의 남는 한계

- 경로 단위 판정 불가: `pwsh`를 허용하면 무엇이든 된다 → 기본 차단, `ask`/`until-approved`/`coordinator` 정책과 조합해 완화.
- 승인 후 브리프 범위 초과는 여전히 A안 감사자에 의존(비목표).

---

## 6. 도구 표면

### 6.1 신규 `swarm_plan` (코디네이터 전용)

```json
{ "assignments": [
    { "id": "a1", "name": "parser", "role": "worker",
      "brief": "packages/parser의 실패 테스트만 고친다. 완료 = pnpm vitest run packages/parser 통과." },
    { "id": "a2", "name": "checker", "role": "verifier",
      "brief": "변경분을 재실행해 검증하고 실행한 명령과 exit status를 보고한다." } ],
  "basis": "사용자 요청 중 이 계획의 근거 문장(원문 인용)" }
```

검증: 이름 규칙, 역할 4종, `id` 유일, `brief` 비어있지 않음, `length ≤ maxMembers - 1`, `basis` 비어있지 않음, 감사자 역할 금지.
동작: `planId++`, `submitted`, 보드 `PLAN #n`, 감사자 wake, 보드 persist.
반환: `Plan #n submitted (a1, a2). End your turn; the verdict wakes you.`
`submitted` 중 재호출 → `PLAN_PENDING`.

### 6.2 신규 `swarm_verdict` (감사자 전용)

```json
{ "plan": 3, "verdict": "object",
  "basis": "그 파일만 만들고 기존 파일은 수정하지 마",
  "reason": "a1 brief 3항이 기존 파일 덮어쓰기를 허용한다",
  "fix": "3항을 '존재하면 중단·보고'로 교체" }
```

- 스키마: `plan`, `verdict` 필수 / `basis` **양쪽 필수** / `reason`, `fix` **object에서만 필수**.
- **`basis`를 pass에도 요구하는 이유**: 감사자가 "사용자 원문의 어느 문장과 대조해 통과시켰는가"를 남기게 해 고무도장을 어렵게 만드는 anti-rubber-stamp 장치다. 스키마 중복이 아니다(계획의 `basis`는 코디네이터가 제시한 근거, verdict의 `basis`는 감사자가 대조한 근거).
- 호출자: role `auditor` 세션만(`AUDITOR_ONLY`).
- 상태: §4.3 stale 검증. `object`+빈 `basis` → `BASIS_REQUIRED`(상태 불변).
- 동작: 전이, 보드 한 줄 게시(`AUDIT: pass @plan#3` / `AUDIT: object @plan#3 — …`), 코디네이터 wake.

### 6.3 변경 `swarm_add_member`

게이트 ON: `{ planId, assignmentId, model? }`. 승인대로 `name`/`role`/`brief` 주입.
게이트 OFF: v0.13.2와 동일(자유 입력).

### 6.4 변경 `swarm_kill_member`

게이트 ON에서 감사자 대상 → `AUDITOR_PROTECTED`. 일반 멤버는 허용(축소는 오버액션 아님), assignment `closed`.

### 6.5 변경 `swarm_status`

`plan #3: submitted (2 assignments, awaiting @auditor)` / `objected: <fix>` / `approved (a1 spawned, a2 pending)` / `escalated` / `unavailable: <reason>`.

### 6.6 신규 사용자 명령 `/swarm approve <planId>`

사용자 권한 전용. `submitted|objected|escalated|unavailable` → `approved`, 보드 기록, 코디네이터 wake. `planId` 불일치 거부. `/swarm stop`(세션 파괴)과 별개의 탈출구.

---

## 7. 설정

| 키 | 기본 | 의미 |
|---|---|---|
| `gate` | `off` | `plan` = L1+L2 |
| `gateActions` | **`always`** | `off` / `until-approved` / `always` (v2.1: 기본을 always로) |
| `gateActionsAsk` | `false` | 변이/미지 도구를 `ask`로 승격(사람이 1회 허용) |
| `extraReadOnlyTools` | `[]` | 읽기 전용 allowlist 확장 |
| `approvalAuthority` | `escalation` | `auditor` / `user` / `escalation` |
| `escalationPolicy` | `wait-user` | 에스컬레이션 시 `wait-user`(사람 대기) / `fail-fast`(무인 실행: 즉시 `unavailable`) |
| `approvalTimeoutMs` | `600000` | `submitted` 하드 캡 |
| `verdictIdleNudgeMs` | `45000` | idle 넛지 지연 |
| `verdictNudges` | `2` | 넛지 최대 횟수 |
| `maxObjections` | `3` | 초과 시 `escalated` |
| `rejectAuditorRemoval` | `true` | 감사자 제거 차단 |

불변식: `gate: 'plan'`은 `auditor: true`를 요구. `/swarm`이 시작 시 거부(판정자 없는 게이트 = fail-open).

---

## 8. 실패 의미론·권한

### 8.1 권한 소재

| 모드 | 동작 | 트레이드오프 |
|---|---|---|
| `auditor` | pass = 승인 | 자율적, 고무도장/완벽주의 제어 불가 |
| `user` | 사람이 승인 | 안전, 자동화 상실 |
| `escalation`(기본) | pass면 진행. 연속 object ≥ max 또는 `unavailable`이면 사람에게 | 자율성·안전 균형. 무인 실행은 `escalationPolicy: fail-fast`로 정지 대신 실패 |

### 8.2 실패 표 (fail-closed)

| 상황 | 상태 | 표면 |
|---|---|---|
| 감사자 침묵(턴 종료·verdict 없음) | `submitted` → 넛지 2회 → `unavailable` | 넛지 메시지, 코디네이터 wake |
| 감사자 object | `objected` | 사유+fix, add 시 `PLAN_NOT_APPROVED` |
| 감사자 pass | `approved` | "add a1, a2" wake |
| 감사자 killed | 즉시 `unavailable` | `AUDITOR_OFFLINE` |
| 감사자 죽은 뒤 `swarm_plan` | 즉시 `AUDITOR_OFFLINE` | 타임아웃 대기 없음 |
| 옛 planId verdict | 상태 불변 | `PLAN_SUPERSEDED` |
| 소환된 assignment 재소환 | 거부 | `ASSIGNMENT_CONSUMED` |
| 계획 밖 add | 거부 | `PLAN_MISMATCH` |
| 코디네이터 변이 도구 | deny / ask | L2 reason |
| `ask` + 승인 채널 없음 | deny | `serviceAsk` degrade |
| 사용자 `/swarm approve` | `approved` | 보드 기록 |
| 재시작 | `plan = none` | 재제출 안내 |

---

## 9. 비용

계획당 감사자 턴 1 + wake 1 + 코디네이터 턴 1(계획 불변이면 0). 넛지는 예외 경로. L2는 인메모리 판정(µs)으로 모델 호출 0. v2 대비 증가: brief 원문 승인으로 감사자 입력이 크지만 계획 1회로 묶인다.

---

## 10. 리스크

| # | 리스크 | 완화 |
|---|---|---|
| R1 | 감사자 단일 실패점 | 넛지·timeout·escalation·`user` 모드 |
| R2 | 동일 모델 맹점 | `basis` 필수, 사용자 개입 |
| R3 | 감사자 제거 우회 | `AUDITOR_PROTECTED` + 불변 id + stop은 사용자만 |
| R4 | 게이트 상태 위조 | 메모리 전용(§4.5) |
| R5 | object 핑퐁 | `maxObjections` → `escalated` |
| R6 | L2 오탐(읽기 도구) | allowlist + `extraReadOnlyTools` + `ask` |
| R7 | L2 과차단(진단 불가) | `ask` 승격, `until-approved` opt-in |
| R8 | 더미 플랜 우회 | `gateActions: 'always'` 기본 |
| R9 | 무인 실행 정지 | `escalationPolicy: fail-fast` |
| R10 | 워터폴 선행 소비자(자동 리뷰) | `prepend: true`로 L2 선판정 |

---

## 11. 테스트 계획 (fake host)

L1: 1) off 회귀 2) 승인→add 3) object→거부→재제출→승인 4) 계획 밖 add 5) role 불일치 6) submitted 중 add 7) 동시 계획 8) basis 없는 object 무효 9) 비감사자 verdict 10) stale `PLAN_SUPERSEDED` 11) 재소환 `ASSIGNMENT_CONSUMED` 12) 감사자 killed → `unavailable` 13) 넛지 2회 → `unavailable` 14) 감사자 제거 거부 15) maxObjections → `escalated` 16) `/swarm approve` 17) 재시작 후 `plan = none` 18) `gate: plan`+`auditor: false` 거부 19) status 표시.
L2: 20) 승인 전 `write` deny 21) 승인 전 `pwsh` deny 22) 승인 전 `read` allow 23) `until-approved`에서 승인 후 `write` allow 24) `always`에서 승인 후에도 deny 25) 중첩(`exec.parent`) 쓰기 deny 26) 멤버·감사자·일반 세션 무영향 27) 미지 도구 deny 28) `ask` 승격 시 허용/무채널 deny 29) `gate: off` no-op.
훅: 30) `prepend`로 선행 리스너(모의 자동 리뷰)보다 먼저 판정 31) 선행 리스너가 `allow` 단락해도 L2가 먼저 deny 32) 후행 로드 플러그인이 `prepend`를 쓴 경합 시나리오(모의 리스너 2개) 33) `exec.agent` 없는 변이 호출 deny.

---

## 12. 검토 질문 (리뷰어)

1. **기각 근거** — C2 없이도 비동기안이 동기안보다 나은가? 동기 + `timeoutMs` 선언안의 반례(턴 수·복구)를 어떻게 보는가?
2. **`gateActions: 'always'` 기본** — 코디네이터의 변이 도구를 상시 차단하는 것이 L2의 명분에 맞는가? `until-approved` opt-in만 남기는 것이 과도한 제약인가?
3. **allowlist vs 능력표** — 이름 기반 allowlist가 MCP 도구 증가에 취약하다는 비판에, `extraReadOnlyTools` + `ask`가 충분한 방어인가?
4. **`ask` 승격** — 무인 실행에서 `ask`가 deny로 degrade하는 것을 "fail-closed"로 볼 수 있는가, 아니면 명시적 deny와 구분이 사라져 오해를 낳는가?
5. **`basis` 양쪽 필수** — anti-rubber-stamp 장치로 실효가 있는가, 아니면 복붙 인용을 유도하는가?
6. **brief 원문 승인** — 감사자 입력 증가·계획 수정 비용 대비 TOCTOU 제거 이득이 큰가? `objective + 해시` 절충이 나은가?
7. **`escalation` 기본 + 무인 실행** — `escalationPolicy` 분리로 충분한가? 기본을 `auditor`로 두는 편이 나은가?
8. **재시작 = `plan none`** — 재제출 비용을 감수하는 결정이 옳은가? 승인된 계획만 파일에 남기고 재검증하는 절충이 있는가?

---

## 13. 반증 대상 주장

- **C1 — 반증됨(확정).** `tools/pre-execute` waterfall + `PreToolDecision` + `ctx.on(..., {prepend:true})` + `dsh-experimental-auto-review` 선례.
  - 남은 확인점 2개: (a) 워터폴에서 **앞선 리스너가 `next()` 없이 `allow`를 반환**하면 뒤 리스너는 실행되지 않는다 → L2는 반드시 `prepend`여야 한다(§5.1). (b) `prepend`는 `unshift`이므로 **후행 로드 플러그인이 `prepend`를 쓰면 L2보다 앞선다** — 순서는 로드 순서 의존이다. 완화는 배포 시 워터폴 소비자 목록의 문서화이며, 이 목록에 없는 플러그인이 나중에 붙으면 L2가 우회될 수 있다.
- **C2 — 참, 보조 근거.** `definition.timeoutMs` 없으면 `next()`.
- **C3 — 확인됨.** `deliverToMember` → `submitAdmitted`/`sendWaking`: `deliver` + `wake`, 비resident는 `agent.steer`.
- **C4 — 부분 반박.** 최소 조건은 ① 불변 id 바인딩 ② 게이트 상태의 워크스페이스 밖 보관(메모리).
- **C5 (신규) — `ToolDefinition`에 읽기/쓰기 메타데이터 없음.** 재사용할 분류기가 없어 이름 기반 능력표가 불가피하다. 반증되면(플래그나 재사용 가능한 분류기가 있다면) §5.2를 단순화할 수 있다.
- **C6 (신규) — 재시작 후 자식 에이전트는 자동 재개되지 않는다.** `restoreTarget`이 메시지 전달 시점에만 복원한다. 반증되면 `plan = none` 초기화가 스플릿 브레인을 만들 수 있다(§4.5).
- **C7 (신규) — PTC 내부 호출은 바깥 `agent`를 전파한다.** `ptc.ts`에서 `agent: exec.agent` + `parent: exec.token`. 반증되면(내부 호출의 `agent`가 달라지면) `parent`/`rootCallId` 체인을 따라 루트 에이전트를 찾도록 §5.1을 바꿔야 한다.

---

## 14. 변경 범위

- 신규 `src/gate.ts`(상태 기계·verdict 소비·넛지·타이머), `src/action-gate.ts`(`tools/pre-execute` + 능력표).
- `src/tools.ts`: `swarm_plan`·`swarm_verdict` 신규, `swarm_add_member` 게이트 경로, `swarm_kill_member` 보호.
- `src/command.ts`: `/swarm approve <planId>`, 시작 시 `auditor` 강제.
- `src/types.ts`: `Swarm.plan`. `src/config.ts`: 11키. `src/prompt.ts`: 2종. `src/snapshot.ts`: plan 표시. 패널 선택.
- `src/persist.ts`: 계획 상태 저장 안 함(보드만). 테스트 31건.

---

## 15. v2 → v2.1 변경 내역

| # | v2 | v2.1 |
|---|---|---|
| 1 | 비동기 근거 2위 = "양방향 질의" ↔ 넛지가 충돌 | 근거를 "object → 수정 왕복"으로 재정의, **판정 중 질의 금지** 명문화(§3.1, §4.3) |
| 2 | `gateActions` 기본 `pre-approval`(더미 플랜 우회) | 기본 **`always`**, `until-approved`는 opt-in(§5.1) |
| 3 | allowlist/denylist 용어 혼용 | **allowlist 단일**로 정리, `extraReadOnlyTools` 이스케이프(§5.2) |
| 4 | 훅 순서·범위 미기재 | `prepend: true` 필수, 중첩(`exec.parent`) 호출 동일 판정, `exec.agent.id` 직접 비교(§1.2, §5.1) |
| 5 | 메모리 상태 ↔ 워커 수명 미기재 | 재시작 시 자식 미재개 전제 명문화 → 스플릿 브레인 없음(§1.5, §4.5) |
| 6 | `pwsh` 차단 대가 | `gateActionsAsk`(`ask` 승격, 무채널 시 deny)(§5.4, §7) |
| 7 | `basis` 필수 이유 미기재 | anti-rubber-stamp 근거 명시, 계획 basis와 구분(§6.2) |
| 8 | 무인 실행 `escalated` 정지 | `escalationPolicy: wait-user \| fail-fast`(§7, §8.1) |
| 9 | — | C5(분류 메타데이터 없음), C6(재시작 미재개) 반증 대상 추가(§13) |

### v2.1 → v2.1.1 (리뷰어 전달 전 잔여 엣지 3건)

| # | 추가 | 반영 위치 |
|---|---|---|
| 1 | **`sendMessage` 우회 경계 명시** — 승인된 워커(재시작 복원 포함)에 대한 후속 지시의 범위 이탈은 기계적 차단 범위 밖, 감사자 관측 영역 | §3.4 |
| 2 | **`prepend` 후행 로드 경합** — `prepend`는 `unshift`이므로 나중에 로드된 플러그인이 앞선다 | §1.2, §13-C1(b) |
| 3 | **중첩 호출의 에이전트 식별 확인** — PTC가 바깥 `agent`를 전파하므로 id 비교로 충분, `exec.agent` 없는 변이 호출은 deny | §5.1-6, §13-C7, §11-32·33 |

---

## 16. 구현 편차 (v2.1.1 → 0.14.0)

설계를 그대로 옮기지 못한 지점과, 구현하면서 드러난 사실을 적는다.

| # | 항목 | 설계 | 구현 | 이유 |
|---|---|---|---|---|
| 1 | `objections` 단위 | 계획 단위, planId가 바뀌면 0 리셋 | **제출 간 누적**(pass 시 0) | objected 계획은 새 planId로만 재제출되므로, 계획 단위로 세면 항상 1에서 끝나 `maxObjections`가 발동하지 않는다(테스트가 잡음). "연속 이의"의 의미는 유지된다. |
| 2 | 감사자 부재 시 | `swarm_plan`이 `AUDITOR_OFFLINE` fail-fast | 같음 + 계획을 만들기 **전에** 검사 | 계획을 저장한 뒤 실패하면 게이트가 죽은 상태로 보드에 남는다. |
| 3 | nudge 판정 | idle일 때만, 최대 N회 | nudge 후 **다음 검사 타이머를 항상 예약** | 소진 판정은 N+1번째 타이머에서 이뤄진다(그 전에는 아직 상태가 submitted다). |
| 4 | 하드 캡 | `approvalTimeoutMs` | 같음 (nudge와 독립 타이머) | — |
| 5 | `basis` 필수 | pass/object 양쪽 | 같음. 빈 값은 `BASIS_REQUIRED`로 거부 | 도구 인자 검증(`requiredText`)이 먼저 걸리지 않도록 basis는 관대하게 읽는다. |
| 6 | `until-approved` | 승인 후 통과 | 같음 | 기본값은 설계대로 `always`. |
| 7 | 패널 | 계획 상태 표시(선택) | **미구현** — 보드·`swarm_status`만 | 이번 컷의 범위를 도구·커맨드·게이트로 한정. |
| 8 | `escalationPolicy` | `wait-user` / `fail-fast` | 같음. `fail-fast`면 한도 초과 시 `escalated`가 아니라 `unavailable` | 무인 실행이 승인을 기다리며 멈추지 않게 한다. |
| 9 | PTC 프로그램 진입 | `run_code`도 변이 도구로 차단 | `run_code`·`cua_run_code` 진입은 통과, 중첩 호출만 이름으로 판정 | PTC 에이전트는 `run_code`가 유일한 직접 도구다. 진입을 막으면 `swarm_plan`·`swarm_status`조차 부를 수 없어 게이트가 스스로를 잠근다. 프로그램의 직접 파일 접근은 도구 호출이 아니라 세션 샌드박스 경계다. |
