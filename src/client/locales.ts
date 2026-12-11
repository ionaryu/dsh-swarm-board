/**
 * This plugin's panel copy, in English and Korean.
 *
 * One namespace owns every string the panel and its sidebar row show. The
 * Korean dictionary is typed against the English key set, so a missing
 * translation is a compile error, and English is the client's fallback locale
 * when the active language has no dictionary.
 * @module dsh-swarm-board/client/locales
 */

import type { LocaleService } from './context.ts'

/** This plugin's locale namespace. */
export const NS = 'swarm-board'

/** Every string the browser half shows, English first (sentence case). */
export const en = {
  panel: 'Swarm',
  live: 'Live',
  stop: 'Stop',
  stopping: 'Stopping…',
  stopAsk: 'Stop this swarm?',
  stopCancel: 'Cancel',
  stopFailed: 'Could not stop the swarm: {reason}',
  stoppedLine: 'The swarm was stopped. Its board is kept.',
  tabOverview: 'Overview',
  tabBoard: 'Board',
  tabMembers: 'Members',
  tabGraph: 'Graph',
  loading: 'Reading the swarm',
  goalCaption: 'Goal',
  runningCount: 'Running {count}',
  runningNone: 'Nothing is running right now',
  membersReported: '{done} of {total} members reported',
  boardRebuiltProgress: 'The board was rebuilt from the session log, so it holds only the coordinator\'s posts and members read as not reported yet.',
  tasksUpNext: 'Up next · {count}',
  threads: 'Threads',
  threadFraction: '{count} / {total} posts',
  threadLabel: 'Thread for @{name}',
  threadNow: 'Now: {text}',
  threadNoPost: 'No posts yet',
  team: 'The team',
  selectedMember: 'Selected member',
  searchPosts: 'Search posts',
  searchMembers: 'Search members',
  onlyFailures: 'Only failed deliveries',
  newPost: 'New',
  noMatch: 'No match',
  allReported: 'Every member has reported',
  noThreads: 'No threads yet',
  groupActive: 'Active',
  groupStandingBy: 'Standing by',
  graphSummary: '{posts} posts over {span}',
  graphEmpty: 'No posts to plot yet',
  graphReveal: 'Show up to post {seq}',
  graphLegendDone: 'Member posted',
  graphLegendNewest: 'Newest post',
  graphLegendWaiting: 'Waiting on a post',
  graphLegendFailed: 'Failed delivery',
  graphMode: 'Graph view',
  hiveMode: 'Hive',
  timelineMode: 'Timeline',
  hiveLabel: 'Swarm hive',
  hiveNodeLabel: '@{name}, {role}, {posts}',
  hiveCoordinatorLabel: '@{name}, coordinator, {posts}',
  hiveEmptyMembers: 'No members yet, so the hive holds only the coordinator.',
  hiveEmptyPosts: 'No posts yet, so nothing is connected.',
  tickerRunning: '@{name} is running {tool}',
  tickerPosted: '@{name} posted #{seq} · {ago}',
  tickerIdle: 'No activity yet',
  hiveGroupTitle: '{count} waiting',
  hiveGroupRoles: '{role} +{count}',
  hiveGroupLabel: '{count} waiting: {roles}',
  hiveGroupCollapse: 'Collapse group',
  openSession: 'Open session',
  close: 'Close',
  recoveredTitle: 'Recovered swarm',
  recoveredTask: 'The original task text is gone after the reload.',
  recoveredBase: 'Rebuilt from the subagent catalog after a reload.',
  recoveredGoalsOne: 'One member goal was recovered from its session.',
  recoveredGoals: '{count} member goals were recovered from their sessions.',
  recoveredBoard: 'The board was rebuilt from the session log.',
  boardRestored: 'Restored from disk: the members and the board are the ones this swarm saved.',
  recoveredGoalsMissingOne: 'One member goal could not be recovered.',
  recoveredGoalsMissing: '{count} member goals could not be recovered.',
  recoveredBoardMissing: 'No board posts could be recovered from the session log.',
  members: '{count} members',
  membersOne: '1 member',
  membersNone: 'No members yet',
  modeSurvey: 'Survey',
  ballotsLine: '{voted} of {live} ballots',
  posts: '{count} posts',
  postsOne: '1 post',
  postMeta: '#{seq} · {time}',
  dropped: '{count} dropped',
  undelivered: '{count} not delivered',
  statusActive: 'Active',
  statusClosed: 'Stopped',
  statusRecovered: 'Recovered',
  roleCoordinator: 'Coordinator',
  roleWorker: 'Worker',
  roleVerifier: 'Verifier',
  roleMonitor: 'Monitor',
  roleAuditor: 'Auditor',
  stateRunning: 'Running',
  stateWaiting: 'Waiting',
  stateKilled: 'Removed',
  stateUnknown: 'Activity unknown',
  activityRunning: 'Running',
  activityInactive: 'Idle',
  activityUnknown: 'Activity unknown',
  hubActivityUnknown: 'Unknown',
  goalLabel: 'Goal',
  briefUnavailable: 'This member was recovered after a reload, so its brief is gone.',
  currentTool: 'Running {tool}',
  currentSaid: 'Said: {text}',
  cardMainAgent: 'Main agent',
  cardRunning: 'Running',
  cardSaid: 'Said',
  cardExpand: 'Expand',
  cardCollapse: 'Collapse',
  currentIdle: 'Idle since {time}',
  currentIdleJustNow: 'Idle just now',
  currentUnknown: 'Working, though its session could not be read',
  thisConversation: 'this conversation',
  session: 'session {id}',
  board: 'Board',
  boardHeld: 'showing #{first}-#{last} of {written}',
  boardEmpty: 'No posts yet. The coordinator starts the board once it splits the work.',
  boardRebuilt: 'Rebuilt from the session log, so delivery may be incomplete.',
  boardToolsRecord: 'The swarm tools still read the live record, not this rebuilt board.',
  trimmed: 'Cut to fit the response: {posts} posts dropped, {text} characters per post.',
  notice: 'swarm',
  failure: 'not delivered: {names} — {reason}',
  postTruncated: 'Open the conversation to read the rest.',
  updated: 'Updated {time}',
  emptyTitle: 'No swarm in this conversation',
  emptyBody: 'Start one with {command}.',
  unreadable: '{count} branches could not be read',
  errorTitle: 'Cannot read the swarm',
  retry: 'Retry',
  authTitle: 'Not signed in',
  authBody: 'Reopen the URL that dsh web printed to sign in again.',
  timeNow: 'now',
  timeMinutes: '{count}m',
  timeSeconds: '{count}s',
  timeHours: '{count}h',
  timeDays: '{count}d',
} as const

/** One key of the dictionary. */
export type SwarmKey = keyof typeof en

/** English dictionary with its literal key set. */
export type SwarmDictionary = { readonly [K in SwarmKey]: string }

/** The Korean dictionary, complete by type. */
export const ko: SwarmDictionary = {
  panel: '스웜',
  live: '실시간',
  stop: '중지',
  stopping: '중지 중…',
  stopAsk: '이 스웜을 중지할까요?',
  stopCancel: '취소',
  stopFailed: '스웜을 중지하지 못했습니다: {reason}',
  stoppedLine: '스웜을 중지했습니다. 보드는 그대로 남아 있습니다.',
  tabOverview: '개요',
  tabBoard: '보드',
  tabMembers: '멤버',
  tabGraph: '그래프',
  loading: '스웜을 읽는 중',
  goalCaption: '목표',
  runningCount: '실행 중 {count}',
  runningNone: '지금 실행 중인 멤버가 없습니다',
  membersReported: '멤버 {done}/{total}명 보고함',
  boardRebuiltProgress: '보드는 세션 로그로 다시 만들었기 때문에 코디네이터의 게시물만 들어 있습니다. 멤버는 아직 보고하지 않은 것으로 표시됩니다.',
  tasksUpNext: '다음 차례 · {count}',
  threads: '스레드',
  threadFraction: '{count} / {total}개 게시물',
  threadLabel: '@{name} 스레드',
  threadNow: '지금: {text}',
  threadNoPost: '아직 게시물 없음',
  team: '팀',
  selectedMember: '선택된 멤버',
  searchPosts: '게시물 검색',
  searchMembers: '멤버 검색',
  onlyFailures: '전달 실패만 보기',
  newPost: '새 게시물',
  noMatch: '일치하는 항목 없음',
  allReported: '모든 멤버가 보고했습니다',
  noThreads: '아직 스레드가 없습니다',
  groupActive: '실행 중',
  groupStandingBy: '대기 중',
  graphSummary: '게시물 {posts}개 · {span}',
  graphEmpty: '표시할 게시물이 없습니다',
  graphReveal: '게시물 {seq}까지 보기',
  graphLegendDone: '멤버 보고',
  graphLegendNewest: '최신 게시물',
  graphLegendWaiting: '게시물 대기',
  graphLegendFailed: '전달 실패',
  graphMode: '그래프 보기',
  hiveMode: '하이브',
  timelineMode: '타임라인',
  hiveLabel: '스웜 하이브',
  hiveNodeLabel: '@{name}, {role}, {posts}',
  hiveCoordinatorLabel: '@{name}, 코디네이터, {posts}',
  hiveEmptyMembers: '아직 멤버가 없어 하이브에는 코디네이터만 있습니다.',
  hiveEmptyPosts: '아직 게시물이 없어 연결된 것이 없습니다.',
  tickerRunning: '@{name}이(가) {tool} 실행 중',
  tickerPosted: '@{name}이(가) #{seq} 게시물 · {ago}',
  tickerIdle: '아직 활동이 없습니다',
  hiveGroupTitle: '{count}명 대기',
  hiveGroupRoles: '{role} +{count}',
  hiveGroupLabel: '{count}명 대기: {roles}',
  hiveGroupCollapse: '그룹 접기',
  openSession: '세션 열기',
  close: '닫기',
  recoveredTitle: '복구된 스웜',
  recoveredTask: '다시 불러온 뒤라 원래 작업 내용이 남아 있지 않습니다.',
  recoveredBase: '다시 불러온 뒤 서브에이전트 카탈로그로 복구했습니다.',
  recoveredGoalsOne: '멤버 목표 1개를 세션에서 복구했습니다.',
  recoveredGoals: '멤버 목표 {count}개를 세션에서 복구했습니다.',
  recoveredBoard: '보드는 세션 로그로 다시 만들었습니다.',
  boardRestored: '디스크에서 복원했습니다. 멤버와 보드는 이 스웜이 저장한 그대로입니다.',
  recoveredGoalsMissingOne: '멤버 목표 1개를 복구하지 못했습니다.',
  recoveredGoalsMissing: '멤버 목표 {count}개를 복구하지 못했습니다.',
  recoveredBoardMissing: '세션 로그에서 보드 게시물을 찾지 못했습니다.',
  members: '멤버 {count}명',
  membersOne: '멤버 1명',
  membersNone: '아직 멤버가 없습니다',
  modeSurvey: '조사',
  ballotsLine: '투표 {voted}/{live}',
  posts: '게시물 {count}개',
  postsOne: '게시물 1개',
  postMeta: '#{seq} · {time}',
  dropped: '{count}개 버림',
  undelivered: '{count}개 전달 실패',
  statusActive: '실행 중',
  statusClosed: '중지됨',
  statusRecovered: '복구됨',
  roleCoordinator: '코디네이터',
  roleWorker: '워커',
  roleVerifier: '검증자',
  roleMonitor: '모니터',
  roleAuditor: '감사자',
  stateRunning: '실행 중',
  stateWaiting: '대기 중',
  stateKilled: '제외됨',
  stateUnknown: '활동 알 수 없음',
  activityRunning: '실행 중',
  activityInactive: '대기',
  activityUnknown: '활동 알 수 없음',
  hubActivityUnknown: '알 수 없음',
  goalLabel: '목표',
  briefUnavailable: '다시 불러온 뒤 복구된 멤버라 브리프가 남아 있지 않습니다.',
  currentTool: '{tool} 실행 중',
  currentSaid: '발언: {text}',
  cardMainAgent: '메인 에이전트',
  cardRunning: '실행 중',
  cardSaid: '발언',
  cardExpand: '펼치기',
  cardCollapse: '접기',
  currentIdle: '{time} 전부터 대기 중',
  currentIdleJustNow: '방금까지 대기',
  currentUnknown: '작업 중이지만 세션을 읽지 못했습니다',
  thisConversation: '이 대화',
  session: '세션 {id}',
  board: '보드',
  boardHeld: '#{first}–#{last} / {written}개 표시',
  boardEmpty: '아직 게시물이 없습니다. 코디네이터가 작업을 나누면 보드가 시작됩니다.',
  boardRebuilt: '세션 로그로 다시 만들었기 때문에 전달 여부가 일부 빠져 있을 수 있습니다.',
  boardToolsRecord: '스웜 도구는 이 복구된 보드가 아니라 실시간 기록을 읽습니다.',
  trimmed: '응답 크기에 맞게 줄였습니다: 게시물 {posts}개 버림, 게시물당 {text}자.',
  notice: '스웜',
  failure: '전달 실패: {names} — {reason}',
  postTruncated: '나머지는 대화에서 확인하세요.',
  updated: '업데이트 {time}',
  emptyTitle: '이 대화에는 스웜이 없습니다',
  emptyBody: '{command} 로 시작하세요.',
  unreadable: '읽지 못한 분기 {count}개',
  errorTitle: '스웜을 읽을 수 없습니다',
  retry: '다시 시도',
  authTitle: '로그인되어 있지 않습니다',
  authBody: 'dsh web 이 출력한 URL을 다시 열어 로그인하세요.',
  timeNow: '방금',
  timeMinutes: '{count}분',
  timeSeconds: '{count}초',
  timeHours: '{count}시간',
  timeDays: '{count}일',
}

/** Everything the panel and the sidebar row ask for. */
export type SwarmTranslate = (key: SwarmKey, params?: Readonly<Record<string, string | number>>) => string

/**
 * Install both dictionaries as effects of the calling fiber.
 *
 * Both languages are registered in this one effect, so a reload that disposes
 * the previous fiber removes them before the next apply adds them again; the
 * locale service throws on a duplicate `(namespace, locale)`.
 * @param locale - the client locale service.
 * @param schedule - registers one setup with its disposer (`ctx.effect`).
 * @returns the translate function bound to the namespace.
 */
export function installDictionaries(
  locale: LocaleService,
  schedule: (run: () => () => void) => void,
): SwarmTranslate {
  schedule(() => {
    const offEnglish = locale.register(NS, 'en', { ...en })
    const offKorean = locale.register(NS, 'ko', { ...ko })
    return () => {
      offEnglish()
      offKorean()
    }
  })
  return locale.bind(NS) as SwarmTranslate
}

/**
 * Translator used when the shell composes no locale service.
 * @returns a translate function over the English dictionary.
 */
export function englishOnly(): SwarmTranslate {
  return (key, params) => fill(en[key], params)
}

/**
 * Substitute `{name}` placeholders.
 * @param template - the dictionary entry.
 * @param params - values by placeholder name.
 * @returns the rendered text, or `undefined` for an unknown key.
 */
export function fill(
  template: string | undefined,
  params?: Readonly<Record<string, string | number>>,
): string {
  if (template === undefined) return ''
  if (params === undefined) return template
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in params ? String(params[name]) : match)
}

/** A translate function over one dictionary, for tests and the no-locale fallback. */
export function dictionaryTranslator(dictionary: SwarmDictionary): SwarmTranslate {
  return (key, params) => fill(dictionary[key], params)
}

/** The locale service bound to this namespace, or the English-only fallback. */
export function translatorFor(locale: LocaleService | undefined, ctx: {
  effect(run: () => void | (() => void), label?: string): unknown
}): SwarmTranslate {
  if (locale === undefined) return englishOnly()
  return installDictionaries(locale, run => { ctx.effect(run, 'swarm-board: dictionaries') })
}
