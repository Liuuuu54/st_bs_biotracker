import { describeProlapse } from './prolapse.js';
import { describeAnalProlapse } from './anal_prolapse.js';
import { CARE_OPERATIONS } from './reproductive_care.js';
import { EARTH_YEAR_DAYS, describeCalendarForPrompt, describeCalendarStructure, describeCalendarToday, formatBirthday, getActiveCalendar, legalAge, toLocalYears } from './calendar.js';
import { describeSheathOffset, normalizeSheathOffset } from './body_size.js';
import { findWorldInfoMissingFromSnapshot, resolveHostWorldInfo, stripExcludedFromSnapshot } from './worldinfo_resolve.js';
import { isOwnRequest } from './own_requests.js';
import { getWorldbookEntryActivationMode, worldbookEntryKeywordsMatch } from './worldbook_match.js';
import { describePhysiology } from './speed_states.js';
import { getGestationEffectiveSpeed, getGestationSpeciesSpeed } from './state.js';
import { SPEED_STATE_LORE_EXAMPLES } from './encyclopedia_sheet.js';
import { describeBelief } from './cognition.js';
import { listAbsentNames, normalizeNarrativePerspective, projectCharacterPayload, projectNarrativeCues } from './perspective.js';
import { getDisabledSpecialToolNames, isRealisticWorld } from './world_mode.js';
import { describeDrugReliability, BASIC_REPRO_EFFECTS, REPRO_EFFECTS, REPRO_EFFECT_KEYS, getActiveDrugCatalog, hasCustomDrugCatalog, isEffectInCatalog } from './repro_effects.js';
import { MOOD_OWN_TEXT, MOOD_PARENTAL_TEXT, describePhysiologyTool, describeReproductiveInterventionTool } from './prompts/tool_definitions.js';
import { describeCycleCondition, describeFertility } from './egg_quality.js';
import { describeReproEffects, fertilityMultiplier } from './repro_effects.js';
import { getImplantationGestation, describeBroodCrisis, describeFetusMemoriesForTracker } from './tools.js';
import { listPregnancyCompanions, listPregnancyViews, describePmsSymptoms, describePregnancySymptoms, getLibidoCap, getNarrativeNeedLevels, getUterinePressureCap, isNeedHeld, isSpermStoreOpen, listPendingRoutineEvents, withoutDiaryReminder } from './tools.js';
import { syncCardSettings } from './card_settings.js';
import { getSelfTestKey, getSelfTestResult, mentionsSelfTest } from './self_test.js';
import { contraceptionLevels, naturalNoticeDays } from './reproductive.js';
import { MOOD_CONSTANT_AXES, MOOD_PREGNANCY_AXES, projectOwnMood } from './mood_axes.js';
import { getPersonKind, listSharedProfiles } from './person.js';
import { buildSireCharacter } from './sire_profile.js';
import { getGrowthWindow } from './growth_season.js';
import { buildSirePromptEntries, describeFirstPartner, describeSireSword, getGuardingSire, getSireQualityState, getSireRecord } from './sires.js';
import { formatIntimacyPromptLine, getIntimacyRanking } from './intimacy.js';
import { summarizeHatchingEggs, describeSecretMove, countPouchedEggs, describeEggCare, describeEggOutlook, getDisclosedFetusSex, getEggRemainingDays, hasEggTiming, listRescueStates, isHatchableEgg, getEggCare } from './egg_incubation.js';
import { describeEnvHeat, getEnvHeatInfo } from './environment.js';
import { TRACKER_SCOPE, projectHatchingEggs, stripFetalInternals, buildMainFlowCueBlock, buildMainFlowStatePrompt, buildTrackerSystemPrompt, DEFAULT_REGISTRY_DESCRIPTION_GUIDES, NATURAL_PREGNANCY_CUE, VITALITY_LEVEL_LABELS, PSY_STRESS_LEVEL_LABELS } from './prompts/rules.js';
import { summarizePendingRecords } from './record_notes.js';
import { nameHeldSymptoms } from './symptom_flavor.js';
import { normalizeNextSkillId, normalizeSkillCatalog } from './skill_config.js';
import { abortActiveApiRequests, callOpenAICompatible, isApiUserAbortError, resolveOverallDeadlineMs } from './api.js';
import { toastApiFailure } from './api_log_view.js';
import { classifyTailEdit, EDIT_GATE_BASELINE_MAX_CHARS, isEditGateConfigured, normalizeEditGateKeepFloors, requestEditGateDecision } from './edit_gate.js';
import { DEFAULT_WEAR_STATE, sanitizeWearState } from './wardrobe_config.js';
import { BODY_TARGET_KEYS, describeDerivedTransform, normalizeDerivedTransformLog } from './derived_transform.js';
import { calculatePregnancyPhysiology, describeBellySize, describePregnancyBurden, getAllocationAlpha, getAllocationText, getBuildText, getBustGrowthText, getCupLabel, getFrameText, getHipText, hasHumanFigure } from './maternal_body.js';
export { buildMovementCue } from './tools.js';
import { getFetalGrowthLag, getFetalSizeTier } from './fetal_size.js';
import { describeAfterbirthForPrompt, getGestationPools } from './tools.js';
import { getFluidGrade } from './gestation_fluid.js';
import { applyToolCallsResult, buildMovementCue, canFeelFetalMovement, describeOutfitClimate, describeBirthNote, describeFrailChild, describeFetusSupply, describeLaborRecord, describeReproductivePain, describeBackSide, describeFetalPosition, getBellySize, getCurrentBody, getFetusAmnionDurability, getLaborEffort, getLaborEffortMode, isFetusKnownToCharacter, TOOL_DEFINITIONS } from './tools.js';
import { buildCognitionWindow, buildFetalEventWindow, describeFetalResilience, getPrenatalCareKey, PRENATAL_CARE_LEVELS, getFetalHarmFactor, getFetalHealthTier, labelFetalEventTarget } from './fetal_health.js';
import {
  buildRecentMessages,
  buildSignature,
  cloneValue,
  refreshCurrentChatIfStale,
  DEFAULT_SETTINGS,
  DEFAULT_SYSTEM_PROMPT,
  getCharacterCard,
  getCharacterWorldBookName,
  isDiarySystemEnabled,
  normalizeDiaryRecentLimit,
  isSkillSystemEnabled,
  isWardrobeSystemEnabled,
  projectWorldbook,
  getCharacterWorldBookNameViaSTscript,
  getActiveGlobalWorldBookNames,
  getCharacterAdditionalWorldBookNames,
  getChatKey,
  getChatSignatureKey,
  getChatState,
  getPriorityCharacterNames,
  getRegisteredTargetNames,
  getSettings,
  getLatestMatchingSnapshot,
  getSnapshotRoster,
  isSnapshotBoundaryIntact,
  getWorldbookEntryDisplayName,
  hydrateChatStateFromHost,
  loadCharacterAdditionalWorldBooks,
  loadGlobalWorldBook,
  recordChatStateSnapshot,
  removeChatStateSnapshots,
  restoreChatStateFromSnapshot,
  saveSettings,
  shouldTriggerForMessage,
  worldbookSelectionMatches,
  normalizeWorldbookMode,
  getPsyStressInitByLevel,
  getVitalityInitByLevel,
  normalizeNarrativeDensity,
  normalizeNarrativeStyle,
  normalizeAutoTrackEveryReplies,
} from './state.js';
import { ANAL_BIRTH_CANAL_LAYOUTS, OUTLET_LAYOUT_LABELS, getMergedRacePhysiologyProfile, getCharacterOutletLayout, getDerivedTypeMetabolismExemptions, getRaceCanalTexture, pickDominantRaceName } from './race_config.js';
import { describeOutletLook, describePouch } from './outlet_look.js';
import { describeSpermStore } from './sperm_store.js';
import { getPouchView, hasPouch } from './belly_pouch.js';
import { canPouchChild, describePouchProgress, summarizePouchedYoung } from './pouch_care.js';
import { LABOR_STAGES, MENSTRUAL_STAGES, PREGNANCY_STAGES } from './stage_config.js';
import { describeFetusPlacenta } from './nourishment.js';
import { DESCRIPTION_FIELDS, descriptionListToObject, getStaleDescriptionFields } from './descriptions.js';
import { canLoadHostWorldInfo, getHostAgentRunBarrier, getHostChat, getHostExtensionSettings, getHostKind, loadHostWorldInfo, refreshHostChatView } from './host.js';

export const POLL_RUNTIME_KEY = '__bs_biotracker_poll__';
export const RUN_RUNTIME_KEY = '__bs_biotracker_running__';
export const RUN_STARTED_AT_KEY = '__bs_biotracker_running_started_at__';
/** 单条消息之外的准备工作（世界书、宿主上下文）也算在看门狗里，留一段余量 */
const RUN_WATCHDOG_MARGIN_MS = 120000;
const UPDATE_CUE_EVENT = 'bs-biotracker:update-cue';
const AFTER_AI_SETTLE_MS = 1400;
const MAINFLOW_CONTEXT_SNAPSHOT_KEY = '__bs_biotracker_mainflow_context_snapshot__';
const DEBUG_LAST_TRACKER_REQUEST_KEY = '__bs_biotracker_debug_last_tracker_request__';
const DEBUG_LAST_TRACKER_RESULT_KEY = '__bs_biotracker_debug_last_tracker_result__';
const DEBUG_MVU_GATE_KEY = '__bs_biotracker_debug_mvu_gate__';

// ---- MVU 额外模型解析兼容 ----
// MVU 变量框架开启「额外模型解析」时，正文出完后会再调一次 API 更新变量；
// 此时立刻发追踪请求会与 MVU 的更新请求重复消耗额度。
// 检测到该模式时，把追踪请求推迟到本轮变量更新结束（或确认本轮不会解析）后再发送。
// MVU 自己导出了事件常数表（Mvu.events），优先读它；读不到（MVU 尚未初始化）
// 才退回字面量——字面量只是兜底，事件名以 MVU 当前版本导出的为准
const MVU_VARIABLE_UPDATE_ENDED_EVENT = 'mag_variable_update_ended';
function getMvuVariableUpdateEndedEvent() {
  const exported = getMvuApi()?.events?.VARIABLE_UPDATE_ENDED;
  return typeof exported === 'string' && exported ? exported : MVU_VARIABLE_UPDATE_ENDED_EVENT;
}
/** 等待 MVU 开始解析的宽限期：宽限期内未开始即视为本轮不会解析 */
const MVU_EXTRA_WAIT_GRACE_MS = 4000;
/** 单轮等待的异常保护上限 */
const MVU_EXTRA_MAX_WAIT_MS = 120000;
/** 变量更新结束事件超过该时长即视为上一轮残留，防止重掷/改写后误放行 */
const MVU_EXTRA_ENDED_STALE_MS = 15000;

const mvuGateState = {
  eventInstalled: false,
  lastEndedKey: '',
  lastEndedContentKey: '',
  lastEndedAt: 0,
  pendingKey: '',
  pendingContentKey: '',
  pendingSince: 0,
  // fetch 钩子观测：正文之后出现的额外生成请求（MVU 额外模型解析的硬信号）
  fetchHooked: false,
  generateInFlight: 0,
  lastGenerateStartedAt: 0,
  sawGenerateThisRound: false,
  everSawMvuSignal: false,
};
// 仅测试用：允许用例直接读写门控状态
export const __mvuGateStateForTest = mvuGateState;
// 门控状态挂到全局，方便在真实 ST 的 console 里排查等待判定；
// 只有轮次键与消息签名（长度+哈希），不含聊天原文，故无需像 API 调试那样加开关
globalThis[DEBUG_MVU_GATE_KEY] = mvuGateState;

/** 心跳：每处理完一条消息就刷新，避免长队列被看门狗误判为卡死 */
function markTrackerRunProgress() {
  globalThis[RUN_STARTED_AT_KEY] = Date.now();
}

/**
 * 看门狗：请求若因为宿主代理挂起而永不返回，运行锁会一直留在 true，
 * 之后所有手动/自动分析都会被 already_running 挡掉。超过整轮总时限即视为死锁并放行。
 * 以总时限（含全部重试）为准，避免误判还在合法重试的长轮次、让 poll 抢跑造成并发。
 */
function isTrackerRunStale(settings) {
  const startedAt = Number(globalThis[RUN_STARTED_AT_KEY]);
  if (!Number.isFinite(startedAt) || startedAt <= 0) return true;
  const limitMs = resolveOverallDeadlineMs(settings) + RUN_WATCHDOG_MARGIN_MS;
  return Date.now() - startedAt > limitMs;
}

function getTrackerResumeIndexes(ctx, settings) {
  const chatKey = getChatKey(ctx);
  const snapshots = settings?.chatStates?.[chatKey]?.snapshots;
  if (!Array.isArray(snapshots)) return [0];
  return snapshots.map((snapshot) => {
    const count = Number(snapshot?.messageCount);
    return Number.isInteger(count) && count >= 0 ? count : null;
  }).filter((count) => count !== null);
}

/**
 * 失败后是否该挡下自动重试。
 *
 * 旧版只拿「失败那一楼的签名」去比「整段对话最后一楼的签名」：
 * 重放中间楼失败时两者永远对不上，于是轮询会无限重发同一个失败请求
 * （删掉最新一楼后特别容易触发，因为回放会从较早的楼开始）。
 * 改为记录失败当下整段对话的签名——只要对话没有任何变化，重试必然重复同一个失败。
 * 对话一有变动（新楼、改写、删楼）签名就变，自动重试随即恢复；手动分析不受此限。
 */
export function isFailedAutoRetryBlocked(ctx, chatState) {
  const chat = getHostChat(ctx);
  if (chat.length === 0) return false;
  const currentChatSignature = buildSignature(ctx, chat.length);
  const failedChatSignature = String(chatState?.lastFailedChatSignature || '');
  return Boolean(failedChatSignature) && failedChatSignature === currentChatSignature;
}

function getMvuApi() {
  // MVU 把全局对象挂到顶层 window（window.parent.Mvu / window.Mvu）
  const mvu = globalThis.Mvu || globalThis.parent?.Mvu;
  return mvu && typeof mvu === 'object' ? mvu : null;
}

export function getMvuSettings(ctx) {
  // TT 的 ctx.extensionSettings 与 SillyTavern.extensionSettings 未必是同一对象，
  // 多源读取，取第一个能用的
  const candidates = [
    getHostExtensionSettings(ctx)?.mvu_settings,
    globalThis.SillyTavern?.extensionSettings?.mvu_settings,
    globalThis.Luker?.getContext?.()?.extensionSettings?.mvu_settings,
  ];
  for (const candidate of candidates) {
    if (candidate && typeof candidate === 'object') return candidate;
  }
  return null;
}

export function isMvuExtraAnalysisEnabled(ctx, _settings) {
  const mvuSettings = getMvuSettings(ctx);
  if (!mvuSettings) return false;
  if (mvuSettings.更新方式 !== '额外模型解析') return false;
  // 旧版字段名为 自动触发额外模型解析，新版为 额外模型解析配置.启用自动请求
  const autoRequest = mvuSettings.额外模型解析配置?.启用自动请求 ?? mvuSettings.自动触发额外模型解析;
  return autoRequest !== false;
}

function getMvuRoundKey(ctx) {
  const chat = getHostChat(ctx);
  const last = chat[chat.length - 1];
  if (!last) return '';
  const lastId = last?.id !== undefined && last?.id !== null ? String(last.id) : '';
  return `${getChatKey(ctx)}:${chat.length}:${last.is_user ? 'user' : 'assistant'}:${lastId}`;
}

// 含内容签名的轮次指纹：同 id 被重掷/编辑后内容变化，指纹随之变化，
// 防止上一轮的「变量更新结束」事件被误当作新轮次已完成
function getMvuContentKey(ctx) {
  return buildSignature(ctx, getHostChat(ctx).length);
}

export function installMvuGateListener(ctx) {
  if (mvuGateState.eventInstalled) return;
  const handler = () => {
    const key = getMvuRoundKey(ctx);
    if (!key) return;
    mvuGateState.lastEndedKey = key;
    mvuGateState.lastEndedContentKey = getMvuContentKey(ctx);
    mvuGateState.lastEndedAt = Date.now();
  };
  let installed = false;
  const eventName = getMvuVariableUpdateEndedEvent();
  try {
    // MVU 自身的 eventEmit/eventOn 走同一套全局事件通道，优先使用；拿不到时退回宿主 eventSource
    if (typeof globalThis.eventOn === 'function') {
      globalThis.eventOn(eventName, handler);
      installed = true;
    } else if (ctx?.eventSource && typeof ctx.eventSource.on === 'function') {
      ctx.eventSource.on(eventName, handler);
      installed = true;
    }
  } catch (error) {
    console.warn('[BS BioTracker] 无法订阅 MVU 变量更新事件', error);
  }
  mvuGateState.eventInstalled = installed;
}

function isGenerateFetchRequest(input) {
  let url = '';
  try {
    if (typeof input === 'string') url = input;
    else if (input && typeof input === 'object' && 'url' in input) url = String(input.url);
    else if (input) url = String(input);
  } catch {}
  return /\/api\/backends\/chat-completions\/generate/.test(url);
}

/**
 * 从 fetch 参数解析请求体（init.body 字符串 JSON）。
 * Request 对象（.json()）是异步的，钩子里同步判断拿不到，保守返回 null——
 * 拿不到 body 时不判定为 MVU 请求（宁可漏判也不误判普通卡）。
 */
function parseFetchBody(init) {
  try {
    const raw = init?.body;
    if (typeof raw === 'string') {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') return parsed;
    }
  } catch {}
  return null;
}

/**
 * 判断该生成请求是否是 MVU 额外模型解析（而非 ST 主线生成）：
 * 只有请求体带 MVU 特征才计为 MVU 信号——否则普通 ST 卡的主线生成请求
 * 会被误判为「MVU 额外解析」而弹出等待提示并延迟追踪（用户实测误报）。
 * MVU 特征（invoke_extra_model.ts 实证）：`遵循<must>指令`（硬编码 user_input，
 * 以消息 content 进入 messages）、`<UpdateVariable>`（extra_model_task.txt 字面标签）、
 * `json_patch`（v4 格式化输出 task）。不用 `<must>` 单标签/自造词——普通卡
 * 系统提示词也可能含 `<must>...` 标签，会误判。
 */
export function isMvuExtraAnalysisRequest(input, init) {
  if (!isGenerateFetchRequest(input)) return false;
  const body = parseFetchBody(init);
  if (!body || typeof body !== 'object') return false;
  const messages = Array.isArray(body.messages) ? body.messages : [];
  const textParts = [
    body.user_input,
    ...messages.map((message) => {
      const content = message?.content;
      return typeof content === 'string' ? content : '';
    }),
  ].filter(Boolean).join('\n');
  return /遵循<must>指令|<UpdateVariable>|json_patch/i.test(textParts);
}

/**
 * 观测非本插件发出的生成请求（MVU 额外模型解析/其他扩展的二次调用）。
 * 不依赖 MVU 的设置或全局对象——TT 下这些常常读不到，
 * 但 MVU 的请求必然走页面里的 fetch，这是最可靠的运行时信号。
 * 本插件自己的请求由 own_requests.js 记下，不计数。
 */
export function installMvuFetchHook() {
  if (mvuGateState.fetchHooked || typeof globalThis.fetch !== 'function') return;
  const innerFetch = globalThis.fetch.bind(globalThis);
  globalThis.fetch = async (...args) => {
    // 只观测「确实带 MVU 特征」的额外解析请求——普通 ST 主线生成请求
    // 也走同一 generate 端点，若不加特征过滤会把无 MVU 卡误判为 MVU 环境
    if (!isOwnRequest(args[1]) && isMvuExtraAnalysisRequest(args[0], args[1])) {
      mvuGateState.generateInFlight += 1;
      mvuGateState.lastGenerateStartedAt = Date.now();
      mvuGateState.sawGenerateThisRound = true;
      try {
        return await innerFetch(...args);
      } finally {
        mvuGateState.generateInFlight -= 1;
        if (mvuGateState.generateInFlight < 0) mvuGateState.generateInFlight = 0;
      }
    }
    return innerFetch(...args);
  };
  mvuGateState.fetchHooked = true;
}

export function shouldWaitForMvuExtraAnalysis(ctx, _settings) {
  const chat = getHostChat(ctx);
  const last = chat[chat.length - 1];
  // 尾楼是使用者消息（例如手动分析）时没有 MVU 解析要等
  if (!last || last.is_user) return false;

  // fetch 钩子必须在首次评估前就装好：否则正文后第一时间启动的 MVU 请求会被漏观测
  installMvuFetchHook();

  // MVU 只在「优先实例」上把 Mvu 挂到 window.parent（见其 store 的 should_enable），
  // 所以全局不在场＝本轮没有激活的 MVU 实例＝不会有人做额外模型解析。
  const mvu = getMvuApi();
  const mvuPresent = mvu !== null;
  // 不在场就抹掉「见过 MVU 信号」的记忆：该标记是页面级粘性、生产路径上无人清除，
  // 停用 MVU 或换到没有 MVU 的卡之后它仍为真，会让每一轮都白等一次宽限期。
  if (!mvuPresent) mvuGateState.everSawMvuSignal = false;

  const mvuSettings = getMvuSettings(ctx);
  const method = mvuSettings?.更新方式;
  // 能读到设置且明确是随AI输出 → 不需要等待
  if (method === '随AI输出') return false;
  // 能读到设置且明确是额外模型解析但未开启自动请求 → 本轮不会自动解析，直接放行
  if (method === '额外模型解析') {
    const autoRequest = mvuSettings?.额外模型解析配置?.启用自动请求 ?? mvuSettings?.自动触发额外模型解析;
    if (autoRequest === false) return false;
  }
  // 设置是会话无关的持久态，会残留：mvu_settings 存在 SillyTavern.extensionSettings
  // （全局、跨卡跨聊天共享、MVU 落盘后无人清理），停用 MVU 或换到没有 MVU 的卡之后
  // 它依然在。只凭设置就认定「本环境有 MVU」，会把这类用户当成 MVU 用户——每轮白等
  // 宽限期，并让下面的 fetch 兜底信号生效（最长 120 秒）。故设置须与「全局在场」同时
  // 成立才算证据。
  const mvuCapable = Boolean(mvu && typeof mvu.isDuringExtraAnalysis === 'function');
  // 三种信号源全部不可用（fetch 被禁用、无 Mvu、设置读不到）→ 无从判断
  if (!mvuGateState.fetchHooked && !mvuCapable && method !== '额外模型解析') return false;
  if (mvuCapable) mvuGateState.everSawMvuSignal = true;
  if (mvuPresent && method === '额外模型解析') mvuGateState.everSawMvuSignal = true;

  installMvuGateListener(ctx);
  const roundKey = getMvuRoundKey(ctx);
  const contentKey = getMvuContentKey(ctx);
  if (!roundKey || !contentKey) return false;
  const now = Date.now();
  if (mvuGateState.pendingKey !== roundKey) {
    mvuGateState.pendingKey = roundKey;
    mvuGateState.pendingContentKey = contentKey;
    mvuGateState.pendingSince = now;
    mvuGateState.sawGenerateThisRound = false;
  } else if (mvuGateState.pendingContentKey !== contentKey) {
    // 同 id 消息被重掷/编辑：内容已变，视为新轮次，重新开启等待窗口，
    // 避免旧 pendingSince 过期导致宽限路径立即放行。
    // 但正文替换的落库同样会改变内容指纹：它的戳记晚于等待起点时只更新指纹、
    // 不重排等待起点，否则每次替换都会把宽限续满，MVU 结束后的追踪被越推越晚。
    mvuGateState.pendingContentKey = contentKey;
    if (!isReplacementAfter({ stampedAt: mvuGateState.pendingSince }, last)) {
      mvuGateState.pendingSince = now;
      mvuGateState.sawGenerateThisRound = false;
    }
  }

  // 信号 1：MVU 全局 API 报告正在解析
  const during = mvuCapable && mvu.isDuringExtraAnalysis() === true;
  // 信号 2：正文之后仍有非本插件的生成请求在飞行——仅作旧版 MVU（全局在场但它
  // 没有 isDuringExtraAnalysis 方法）的兜底。请求特征会被误命中：数据库正文替换/
  // 填表的请求体嵌着含 <UpdateVariable>、json_patch 字样的正文与提示词。
  // 两个前提缺一不可：只有全局在场才说明真有 MVU 可能在做解析（否则没人会解析，
  // 等下去纯属空转），且只有带不了权威标志的旧版才需要退而采信请求特征。
  const generateActive = mvuPresent && !mvuCapable && mvuGateState.generateInFlight > 0;
  // 生成请求只作为本轮「在飞」等待信号，不参与 everSawMvuSignal——
  // 否则普通 ST 主流请求也会让设备被标记为「见过 MVU 信号」，导致每轮白等宽限
  if (during) mvuGateState.everSawMvuSignal = true;

  // 结束事件与评估之间正文若被替换改写过（指纹对不上），只要替换戳晚于结束事件，
  // 说明 MVU 的产物已落定、无需再等宽限——直接放行，在最终正文上只追一轮
  const endedKeyMatch = mvuGateState.lastEndedKey === roundKey;
  const replacementAfterEnd = endedKeyMatch
    && isReplacementAfter({ stampedAt: mvuGateState.lastEndedAt }, last);
  const waiting = resolveMvuGateWaiting(roundKey, contentKey, now, during || generateActive, replacementAfterEnd);
  // 等待全程静默：MVU 解析结束紧接着就是追踪提示，中间再弹一条等待提示纯属噪音；
  // 排查时看 console 即可
  if (waiting) console.debug('[BS BioTracker] MVU 額外解析尚未結束，本輪追蹤推遲');
  return waiting;
}

function resolveMvuGateWaiting(roundKey, contentKey, now, signalActive, replacementAfterEnd) {
  if (signalActive) return now - mvuGateState.pendingSince < MVU_EXTRA_MAX_WAIT_MS;
  // 本轮变量更新已结束（事件新鲜且内容指纹一致）→ 放行
  if (mvuGateState.lastEndedKey === roundKey
    && now - mvuGateState.lastEndedAt < MVU_EXTRA_ENDED_STALE_MS
    && (mvuGateState.lastEndedContentKey === contentKey || replacementAfterEnd)) return false;
  // 从没见过任何 MVU 信号（非 MVU 卡）→ 不等待；见过 → 宽限期内等信号出现
  if (!mvuGateState.everSawMvuSignal) return false;
  return now - mvuGateState.pendingSince < MVU_EXTRA_WAIT_GRACE_MS;
}

// ---- 主生成忙碌闸门 / 静默正文替换吸收 ----
// 「异步追踪 + MVU 额外模型解析 + 数据库正文替换」同时开启时，一轮回复会被追三遍：
// 主生成没完就对着残缺正文抢发一轮（宿主串流期间按 chunk 往 mes 写半成品，
// chunk 间隙一超过 settle 稳定窗就被判成「说完了」）、正文替换用
// setChatMessages 原地静默改写同楼层 mes 又不发任何宿主事件，快照的边界签名
// 失配被当成新内容又追一轮。对应两条规则：
// 1. 轮询在「宿主主生成在飞」时不发追踪。判据只用两个权威信号源的并集：
//    停止按钮 DOM 旗标（document.body.dataset.generating，ST/TT 同源，重掷/
//    续写/群成员/借道 Generate 的生成都会点亮）与未闭合的 generation_started
//    事件（带超时自愈）。不使用 ctx.streamingProcessor：插件持有的是加载时的
//    一次性 getContext() 快照，该字段指望不上。也不把「带 MVU 特征的 fetch 在
//    飞」当忙碌信号：正文替换与填表请求的 body 本就会嵌进含 <UpdateVariable>
//    的正文，被特征命中，TT 实测会把整条数据库后处理排进追踪前面、拖出约两
//    分钟延迟。MVU 额外模型解析的等待仍由既有兼容门控负责（TT 走带停止按钮的
//    Generate 管线，dataset 信号同样会覆盖它这一程）；兼容开关语义原样不变。
// 2. 正文替换会把毫秒时间戳 `_acu_last_optimized_at` 写进该楼层的 extra——
//    shujuku 与 shujuku-rebuild 皆然，只有正文替换写它、随消息持久化、跨页面
//    重载有效。楼层已有追踪回执、且该时间戳晚于回执时，正文差异就是替换改写：
//    就地重锚签名、不重发请求（恒开、无提示）。手动编辑、重掷、续写、换楼层都
//    不会盖出这个时间戳，照常走追踪路径；若宿主事件计数之类的内存态一律不作为
//    判据（重载即归零，会把编辑后的合法改动误判成「无痕」而吞掉）。将来若出现
//    不打此标记的其他静默写回者，宁可多追一轮也不漏，方向安全。

const HOST_BUSY_STALE_MS_KEY = '__bs_biotracker_host_busy_stale_ms__';
/** 两个数据库正文替换落库时在楼层 extra 上盖的毫秒时间戳（唯一写者） */
const CONTENT_REPLACEMENT_MARK_KEY = '_acu_last_optimized_at';

const hostRunState = {
  listenersInstalled: false,
  generationDepth: 0,
  generationBusySince: 0,
  // 编辑/抽卡事件计数：吸收判定要求「回执之后没有编辑事件」。持久化到
  // settings.hostMutSeqCounter 并在载入时回填，重载后继续单调递增——纯内存
  // 计数重载归零会把「重载后的手动编辑」误判成无痕而吞掉追踪。
  mutSeq: 0,
  ctxRef: null,
  // 已抵消过一次写回通知的替换戳：每个戳只认一次，之后同楼层的 MESSAGE_UPDATED 照常计为编辑
  absorbedReplacementStamps: new Set(),
};

/** 替换戳盖上后多久内到达的 MESSAGE_UPDATED 才算替换自己的写回通知（降级写回要先存档再通知） */
const REPLACEMENT_WRITEBACK_NOTICE_WINDOW_MS = 30000;
export const __hostRunStateForTest = hostRunState;
// 与 MVU 门控同法：挂到全局方便在真实宿主的 console 里排查触发问题
globalThis.__bs_biotracker_debug_host_run__ = hostRunState;

function resolveHostEventName(ctx, typeKey, fallback) {
  const types = ctx?.eventTypes || ctx?.event_types;
  const resolved = types?.[typeKey];
  return typeof resolved === 'string' && resolved ? resolved : fallback;
}

function markHostGenerationStart(...args) {
  // dry-run（token 计数拼 prompt）只发 STARTED 不发 ENDED：按钮从没显示过，
  // 两家宿主 hideStopButton 的 NOOP 守卫都会吞掉 ENDED。计入深度等于把自动追踪
  // 卡到 600 秒自愈。两家 STARTED 的最后一个事件参数都是 dryRun（ST/TT 一致），
  // 只在这个确切形状下跳过，其它一律照计。
  if (args.length > 0 && args[args.length - 1] === true) return;
  hostRunState.generationDepth += 1;
  if (hostRunState.generationDepth === 1) hostRunState.generationBusySince = Date.now();
}

function markHostGenerationEnd() {
  // 宿主 GENERATION_ENDED 只在停止按钮真的从显示转隐藏时发、嵌套不去重：一轮群里
  // 连续生成可能 STARTED 多次、ENDED 一次。把 ended/stopped 当作「宿主自认生成
  // 已全部结束」的权威信号直接清空深度（dataset 旗标仍是独立信号，真在飞时
  // 不会假清空），否则计数只增不减会把追踪卡死到看门狗上限。
  hostRunState.generationDepth = 0;
  hostRunState.generationBusySince = 0;
}

/**
 * 数据库正文替换在宿主没有 setChatMessages 时（TT 与 ST 本体都没有）走降级写回：
 * 改 mes、盖戳、存档后发 MESSAGE_UPDATED(楼层号)。这一发是替换自己的写回通知，
 * 不是编辑——计入编辑会让紧接着的静默吸收被否决，正文优化后再追一轮。
 * 只认「带楼层号、该楼刚盖上新戳、该戳没抵消过」的那一发；其余照常计为编辑。
 */
function isReplacementWritebackNotice(messageIndex) {
  const index = Number(messageIndex);
  if (!Number.isInteger(index) || index < 0) return false;
  const ctx = hostRunState.ctxRef;
  if (!ctx) return false;
  const stamp = readReplacementMarkMs(getHostChat(ctx)[index]);
  if (!stamp || Date.now() - stamp > REPLACEMENT_WRITEBACK_NOTICE_WINDOW_MS) return false;
  const absorbed = hostRunState.absorbedReplacementStamps;
  if (absorbed.has(stamp)) return false;
  absorbed.add(stamp);
  if (absorbed.size > 32) absorbed.delete(absorbed.values().next().value);
  return true;
}

function bumpHostMutSeqUnlessReplacementNotice(messageIndex) {
  if (isReplacementWritebackNotice(messageIndex)) return;
  bumpHostMutSeq();
}

function bumpHostMutSeq() {
  // 先回填再自增：重载后「首次轮询（hydrate）之前就来了编辑事件」时，
  // 不回填会把持久化的大计数覆成小值，令锚点比对失效、编辑被吞
  const ctx = hostRunState.ctxRef;
  let settings = null;
  try {
    settings = ctx ? getSettings(ctx) : null;
    if (settings) hydrateHostMutSeq(settings);
  } catch {}
  hostRunState.mutSeq += 1;
  // 立即持久化：编辑事件是低频人工操作，直接存不心疼；不存的话「编辑后未及
  // 保存就重载」会让下一会话的回填值偏小、编辑痕迹丢失
  try {
    if (settings && ctx) {
      settings.hostMutSeqCounter = hostRunState.mutSeq;
      saveSettings(ctx);
    }
  } catch {}
}

/** 从持久化存档回填编辑计数（重载后 max(内存, 存档) 起步，保持单调）。 */
export function hydrateHostMutSeq(settings) {
  const persisted = Number(settings?.hostMutSeqCounter);
  if (Number.isFinite(persisted) && persisted > hostRunState.mutSeq) hostRunState.mutSeq = persisted;
}

export function installHostRunWatchers(ctx) {
  if (hostRunState.listenersInstalled) return;
  const source = ctx?.eventSource;
  if (!source || typeof source.on !== 'function') return;
  hostRunState.ctxRef = ctx;
  // 安装即回填持久计数：首个编辑事件即使在任何轮询评估之前到达，
  // 也在正确的基准上自增，不会把存档里的大计数覆成小值
  try {
    hydrateHostMutSeq(getSettings(ctx));
  } catch {}
  // 无论订到第几个都标记为已安装、不再重试：宿主 eventSource.on 实际不会抛，
  // 万一抛了也只可能缺一腿，重复叠加监听反而会把深度计数订乱
  hostRunState.listenersInstalled = true;
  try {
    source.on(resolveHostEventName(ctx, 'GENERATION_STARTED', 'generation_started'), markHostGenerationStart);
    source.on(resolveHostEventName(ctx, 'GENERATION_STOPPED', 'generation_stopped'), markHostGenerationEnd);
    source.on(resolveHostEventName(ctx, 'GENERATION_ENDED', 'generation_ended'), markHostGenerationEnd);
    source.on(resolveHostEventName(ctx, 'MESSAGE_EDITED', 'message_edited'), bumpHostMutSeq);
    source.on(resolveHostEventName(ctx, 'MESSAGE_SWIPED', 'message_swiped'), bumpHostMutSeq);
    // 酒馆助手 ts_edit / JS-Runner 等程序化编辑只发 MESSAGE_UPDATED（不发 EDITED），
    // /role /name 与编辑取消也走这里：漏订会让「替换后脚本改正文」被当成替换吞掉。
    // 取消编辑会误前进计数 → 该轮替换不被吸收、多追一次，方向安全。
    // 宿主 setChatMessages(refresh:'affected') 只发 *_MESSAGE_RENDERED；数据库降级写回
    // 自己发的那一发 MESSAGE_UPDATED 由 isReplacementWritebackNotice 识别后不计。
    source.on(resolveHostEventName(ctx, 'MESSAGE_UPDATED', 'message_updated'), bumpHostMutSeqUnlessReplacementNotice);
  } catch (error) {
    console.warn('[BS BioTracker] 無法訂閱宿主生成/編輯事件', error);
  }
}

function hostDatasetGenerating() {
  try {
    return globalThis.document?.body?.dataset?.generating === 'true';
  } catch {
    return false;
  }
}

/**
 * 宿主主生成是否仍在进行（不该发追踪）：停止按钮 DOM 旗标与未闭合的
 * generation started 两源并集，任一即忙；事件源带超时自愈。
 * 特意不含任何「插件级 fetch 观测」信号：数据库正文替换/填表的请求体常嵌着
 * 含 <UpdateVariable> 的正文，会被 MVU 特征误命中，把它们当作忙碌会把追踪
 * 排到整条数据库后处理之后（TT 实测拖出约两分钟的延迟）。MVU 额外模型解析
 * 的等待由既有的兼容门控 shouldWaitForMvuExtraAnalysis 负责（TT 上它走带停止
 * 按钮的 Generate 管线，dataset 信号同样会覆盖其在飞阶段），兼容开关语义不动。
 */
export function getHostBusyDetail(ctx) {
  void ctx;
  // dataset 旗标是停止按钮的权威状态，没有超时自愈：真在生成时必须等，
  // 卡死时则会一直挡——面板上要能区分它和事件计数
  if (hostDatasetGenerating()) return { busy: true, source: 'dataset' };
  if (hostRunState.generationDepth > 0) {
    const staleMs = Number(globalThis[HOST_BUSY_STALE_MS_KEY]) || 600000;
    if (Date.now() - hostRunState.generationBusySince > staleMs) {
      // 漏收 ended（页面切换/宿主早隐藏停止按钮）时不能永久卡死追踪
      hostRunState.generationDepth = 0;
      hostRunState.generationBusySince = 0;
    } else {
      return { busy: true, source: 'depth', depth: hostRunState.generationDepth };
    }
  }
  return { busy: false, source: '' };
}

export function isHostGenerationBusy(ctx) {
  return getHostBusyDetail(ctx).busy;
}

/** 楼层上正文替换盖的毫秒时间戳；没盖过返回 0。 */
function readReplacementMarkMs(message) {
  const raw = Number(message?.extra?.[CONTENT_REPLACEMENT_MARK_KEY]);
  return Number.isFinite(raw) && raw > 0 ? raw : 0;
}

function getFloorAnchorFields(message) {
  return {
    anchorVersion: 1,
    // ST/TT 的消息对象没有 id 字段（只有 MVU 的 setChatMessages 形参叫 message_id，
    // 且那是传参不是落库字段）：有就比对、没有就跳过该项，绝不能以它为必要条件
    tailMessageId: message?.id === undefined || message?.id === null
      ? (message?.message_id === undefined || message?.message_id === null ? '' : String(message.message_id))
      : String(message.id),
    tailSwipeId: message?.swipe_id === undefined || message?.swipe_id === null ? '' : String(message.swipe_id),
    tailTime: getFloorTimeFingerprint(message),
    tailName: String(message?.name || ''),
    // 盖锚时刻的编辑计数与当时已见的替换戳值：吸收要求「之后没有编辑事件」
    // 且「戳值相对锚点前进过」——只认戳晚于回执会把「替换后的手动编辑」一起吞掉
    hostMutSeq: hostRunState.mutSeq,
    replacementStamp: readReplacementMarkMs(message),
    // 内存侧锚点时刻（在飞比对用）；快照持久化侧用 createdAt
    stampedAt: Date.now(),
  };
}

function sameFloorIdentity(stamp, currentFloor) {
  if (!currentFloor) return false;
  // id 两边都有才比：都没有（ST/TT 真机常态）时不以此拒绝
  const stampId = String(stamp?.tailMessageId || '');
  const currentId = String(currentFloor.id ?? currentFloor.message_id ?? '');
  if (stampId && currentId && stampId !== currentId) return false;
  if (String(currentFloor.swipe_id ?? '') !== String(stamp?.tailSwipeId ?? '')) return false;
  // 旧快照没有 tailName 时跳过该项（v1 锚点继续有效，不做版本迁移）
  const stampName = String(stamp?.tailName || '');
  if (stampName && String(currentFloor.name || '') !== stampName) return false;
  return true;
}

/**
 * 楼层当前的替换戳是否「相对锚点前进过」= 锚点之后确有新的替换写回。
 * 锚点带 replacementStamp（吸收快照记录了当时已见的戳值）时要求戳值严格大于它
 * ——戳没前进而内容变了必然不是替换（是编辑或其他写回者），不得吸收；
 * 旧锚点没有该字段（tracker 回执）时回退「戳晚于锚点时刻」判定。
 */
function isReplacementAfter(snapshot, currentFloor) {
  const stamp = readReplacementMarkMs(currentFloor);
  if (!stamp) return false;
  const lastSeen = Number(snapshot?.replacementStamp);
  if (Number.isFinite(lastSeen) && lastSeen > 0) return stamp > lastSeen;
  const anchorAtMs = Number(snapshot?.createdAt) || Number(snapshot?.stampedAt);
  if (!anchorAtMs) return false;
  return stamp > anchorAtMs;
}

/** 可作重锚基准的快照：追踪回执，以及在它之上静默重锚过的（正文替换、改了但不用重追的编辑） */
const REPLACEMENT_ANCHOR_REASONS = Object.freeze(['tracker', 'silent_replace', 'edit_adopted']);
/** 实际按正文追踪（或正文替换后沿用）的快照；修改判断记下的正文绑在它上面 */
const TRACKED_ANCHOR_REASONS = Object.freeze(['tracker', 'silent_replace']);

function findReplacementAnchorSnapshot(chatState, count, reasons = REPLACEMENT_ANCHOR_REASONS) {
  const snapshots = Array.isArray(chatState?.snapshots) ? chatState.snapshots : [];
  for (let index = snapshots.length - 1; index >= 0; index -= 1) {
    const snapshot = snapshots[index];
    if (!reasons.includes(String(snapshot?.reason || ''))) continue;
    if (Number(snapshot?.messageCount) !== count) continue;
    return snapshot;
  }
  return null;
}

/**
 * 尾楼正文一变，getChatState 就认不出这一楼的快照（边界签名对不上），会把状态退回更早的快照。
 * 静默重锚前先取回这一楼最新的快照，否则这一楼追踪出的变化（时间推进、性行为结算……）会被丢掉。
 */
function restoreLatestFloorSnapshot(chatState, count) {
  const snapshots = Array.isArray(chatState?.snapshots) ? chatState.snapshots : [];
  for (let index = snapshots.length - 1; index >= 0; index -= 1) {
    if (Number(snapshots[index]?.messageCount) !== count) continue;
    restoreChatStateFromSnapshot(chatState, snapshots[index]);
    return true;
  }
  return false;
}

/**
 * 数据库正文替换的静默吸收：追踪回执所在楼层带着「相对锚点前进过的替换戳」、
 * 且锚点之后没有编辑/抽卡事件时，就地重锚快照与 lastProcessedSignature，
 * 下一轮不再发出追踪请求。返回 true = 本轮轮询已被吸收。恒生效、无开关、无提示。
 * 只认「戳晚于回执」会把「替换后用户又手动编辑」一起吞掉（编辑不动戳），
 * 因此编辑事件计数与戳值前进是必要条件；两者皆有持久化，跨重载成立。
 */
export function tryAdoptSilentTailReplacement(ctx, settings, chatState) {
  hydrateHostMutSeq(settings);
  const chat = getHostChat(ctx);
  const count = chat.length;
  if (count <= 0) return false;
  const last = chat[count - 1];
  if (!last || last.is_user) return false;
  if (!readReplacementMarkMs(last)) return false;
  const currentSignature = buildSignature(ctx, count);
  if (currentSignature && currentSignature === String(chatState?.lastProcessedSignature || '')) return false;
  const snapshot = findReplacementAnchorSnapshot(chatState, count);
  if (!snapshot || Number(snapshot.anchorVersion) !== 1) return false;
  if (!sameFloorIdentity(snapshot, last)) return false;
  if (!isReplacementAfter(snapshot, last)) return false;
  const stampSeq = Number(snapshot.hostMutSeq);
  if (Number.isFinite(stampSeq) && stampSeq >= 0 && hostRunState.mutSeq > stampSeq) return false;
  if (isHostGenerationBusy(ctx)) return false;
  settings.hostMutSeqCounter = hostRunState.mutSeq;
  restoreLatestFloorSnapshot(chatState, count);
  const anchored = recordChatStateSnapshot(ctx, chatState, {
    messageCount: count,
    reason: 'silent_replace',
    ...getFloorAnchorFields(last),
  });
  // 替换后的正文就是使用者看到的那一版，之后的手动修改拿它来比
  rememberEditGateBaseline(settings, chatState, anchored, last);
  chatState.lastProcessedSignature = currentSignature;
  saveSettings(ctx);
  console.debug('[BS BioTracker] 偵測到正文替換回寫（替换戳前进且无编辑事件），已重新锚定，未重發請求');
  return true;
}

// ---- 手动修改尾楼后的重追判断（scripts/edit_gate.js） ----
// 追踪时记下这一楼的正文；使用者改了这一楼以后，先问决策模型改动有没有动到生理相关的事实，
// 没动到就像正文替换一样静默重锚、不重发追踪。只管尾楼：更早的楼层多半已不在追踪上下文里。
// 判断请求不在轮询里等：发出后本轮先跳过，结论回来后由下一轮轮询取用；
// 进度与结论按「聊天 + 记下的正文 + 当前正文」缓存，同一处改动只问一次。
const editGateRuns = new Map();
export const __editGateRunsForTest = editGateRuns;

/** 楼层的生成时刻：重新生成会换一条新讯息（swipe_id 可能仍是 0），手动编辑不动它 */
function getFloorTimeFingerprint(message) {
  const normalize = (value) => {
    if (value === undefined || value === null || value === '') return '';
    const ms = value instanceof Date ? value.getTime() : Date.parse(String(value));
    // 存档读回来是字符串、内存里可能是 Date：都换成毫秒数再比，读不出来就比原字符串
    return Number.isFinite(ms) ? String(ms) : String(value);
  };
  return `${normalize(message?.send_date)}|${normalize(message?.gen_started)}`;
}

/**
 * 记下这一楼追踪时的正文，连同更早几楼的一起保留最近几楼（高级参数可调）。
 * 只在开了修改判断时记；关着时顺手清掉旧的。这一楼及之后的旧记录一律作废（那些楼已被删掉或重来）。
 * 用快照的边界签名把正文与那份追踪快照绑在一起：这一楼重新追踪过，旧正文自然失效。
 */
function rememberEditGateBaseline(settings, chatState, snapshot, message) {
  // 早期测试版只记一楼的字段
  delete chatState.editGateBaseline;
  if (settings?.editGateEnabled !== true) {
    delete chatState.editGateBaselines;
    return;
  }
  const messageCount = Number(snapshot?.messageCount);
  const previous = Array.isArray(chatState.editGateBaselines) ? chatState.editGateBaselines : [];
  const kept = previous.filter((item) => Number(item?.messageCount) < messageCount);
  const text = String(message?.mes || '');
  const boundarySignature = String(snapshot?.boundarySignature || '');
  if (boundarySignature && text.length <= EDIT_GATE_BASELINE_MAX_CHARS) {
    kept.push({ messageCount, boundarySignature, floorTime: getFloorTimeFingerprint(message), text });
  }
  chatState.editGateBaselines = kept.slice(-normalizeEditGateKeepFloors(settings.editGateKeepFloors));
}

function rememberEditGateRun(key, entry) {
  editGateRuns.set(key, entry);
  while (editGateRuns.size > 32) editGateRuns.delete(editGateRuns.keys().next().value);
}

function startEditGateDecision(key, settings, before, after) {
  rememberEditGateRun(key, { status: 'pending', reason: 'decision' });
  requestEditGateDecision(settings, before, after)
    .then((decision) => {
      rememberEditGateRun(key, { status: decision.retrack ? 'retrack' : 'adopt', reason: 'decision', decision });
      console.debug('[BS BioTracker] 修改判断结果', decision);
    })
    .catch((error) => {
      const message = String(error?.message || error);
      rememberEditGateRun(key, { status: 'retrack', reason: 'error', error: message });
      console.warn('[BS BioTracker] 修改判断失败，照常重新追踪', error);
      globalThis.toastr?.warning?.(`[BS BioTracker] 修改判断失败，照常重新追踪：${message}`);
    });
}

/**
 * 回传 null = 不归修改判断管（没开、不是尾楼的同一条讯息、没记下正文……），照常走追踪；
 * { action: 'pending' } = 正在问决策模型，本轮先跳过；
 * { action: 'retrack' } = 要重追，照常走追踪；{ action: 'adopted' } = 已沿用上次的结果、重锚完毕。
 */
function evaluateEditedTail(ctx, settings, chatState) {
  const skipEdits = settings?.retrackOnEdit === false;
  if (!skipEdits && settings?.editGateEnabled !== true) return null;
  const chat = getHostChat(ctx);
  const count = chat.length;
  const last = chat[count - 1];
  if (!last || last.is_user) return null;
  const currentSignature = buildSignature(ctx, count);
  if (!currentSignature || currentSignature === String(chatState?.lastProcessedSignature || '')) return null;
  if (skipEdits) {
    // 同一条回复的插件追加也算编辑。真正续写/重新生成会更新宿主生成时间。
    const previous = findReplacementAnchorSnapshot(chatState, count);
    if (!previous || !sameFloorIdentity(previous, last) || previous.tailTime !== getFloorTimeFingerprint(last)) return null;
    return adoptEditedTail(ctx, settings, chatState, last, count, currentSignature, 'disabled');
  }
  const baselines = Array.isArray(chatState?.editGateBaselines) ? chatState.editGateBaselines : [];
  const baseline = baselines.find((item) => Number(item?.messageCount) === count);
  if (!baseline || typeof baseline.text !== 'string') return null;
  const anchor = findReplacementAnchorSnapshot(chatState, count, TRACKED_ANCHOR_REASONS);
  if (!anchor || !baseline.boundarySignature || String(anchor.boundarySignature || '') !== baseline.boundarySignature) return null;
  if (!sameFloorIdentity(anchor, last)) return null;
  if (String(baseline.floorTime || '') !== getFloorTimeFingerprint(last)) return null;
  const after = String(last.mes || '');
  const key = `${getChatKey(ctx)}|${baseline.boundarySignature}|${currentSignature}`;
  let run = editGateRuns.get(key);
  if (!run) {
    const kind = classifyTailEdit(baseline.text, after);
    if (kind === 'needs_decision' && isEditGateConfigured(settings)) {
      startEditGateDecision(key, settings, baseline.text, after);
      return { action: 'pending' };
    }
    if (kind === 'same' || kind === 'cosmetic') run = { status: 'adopt', reason: kind };
    else run = { status: 'retrack', reason: kind === 'needs_decision' ? 'not_configured' : kind };
    rememberEditGateRun(key, run);
  }
  if (run.status === 'pending') return { action: 'pending' };
  if (run.status !== 'adopt') return { action: 'retrack', reason: run.reason };
  return adoptEditedTail(ctx, settings, chatState, last, count, currentSignature, run.reason);
}

function adoptEditedTail(ctx, settings, chatState, last, count, currentSignature, reason) {
  settings.hostMutSeqCounter = hostRunState.mutSeq;
  restoreLatestFloorSnapshot(chatState, count);
  recordChatStateSnapshot(ctx, chatState, {
    messageCount: count,
    reason: 'edit_adopted',
    ...getFloorAnchorFields(last),
  });
  // 记下的正文不跟着换：之后再改，仍拿追踪时那一版来比，几次小改累积起来也不会漏
  chatState.lastProcessedSignature = currentSignature;
  saveSettings(ctx);
  if (reason === 'decision') {
    globalThis.toastr?.info?.('[BS BioTracker] 这次修改没有动到生理相关的内容，沿用上次的追踪结果');
  } else if (reason === 'cosmetic') {
    globalThis.toastr?.info?.('[BS BioTracker] 只改了空白或标点，沿用上次的追踪结果');
  }
  return { action: 'adopted', reason };
}

/** 宿主的楼层编辑框还开着：开了「自动保存编辑」时每打一个字都会写回正文，要等编辑完再追 */
function isHostMessageEditorOpen() {
  try {
    return Boolean(globalThis.document?.querySelector?.('#curEditTextarea'));
  } catch {
    return false;
  }
}

function getVitalityLevelText(level) {
  return VITALITY_LEVEL_LABELS[Math.max(1, Math.min(7, Math.round(Number(level) || 4))) - 1];
}

function getPsyStressLevelText(level) {
  return PSY_STRESS_LEVEL_LABELS[Math.max(1, Math.min(7, Math.round(Number(level) || 4))) - 1];
}

function getTendencyAngleText(angle) {
  const value = Number(angle);
  if (!Number.isFinite(value)) return '未知';
  if ((value >= 0 && value <= 15) || (value >= 345 && value <= 360)) return '头位(头朝下)';
  if ((value >= 165 && value <= 195)) return '臀位(臀部朝下)';
  if ((value >= 75 && value <= 105)) return '横位(←)';
  if ((value >= 255 && value <= 285)) return '横位(→)';
  if (value > 15 && value < 75) return '斜位(↗)';
  if (value > 105 && value < 165) return '斜位(↖)';
  if (value > 195 && value < 255) return '斜位(↙)';
  if (value > 285 && value < 345) return '斜位(↘)';
  return '斜位';
}

function getDiaryRecentLimit(settings, characterCount) {
  const singleLimit = normalizeDiaryRecentLimit(settings?.diaryRecentLimit);
  if (singleLimit <= 0) return 0;
  return characterCount > 1 ? Math.max(1, Math.floor(singleLimit / 2)) : singleLimit;
}

/**
 * 年龄存的是地球年（经过天数 ÷ 365）；有历法时送给模型的换成当地的岁（1.5.2），
 * 与角色卡、世界书写的「她 18 岁」同一把尺。孩子与精方一样换。
 */
const localYears = (value, calendar) => (Number.isFinite(Number(value)) && value !== null ? Math.round(toLocalYears(Number(value), calendar) * 10) / 10 : value);
function localizeStateAges(state, calendar, nowMinutes = 0) {
  if (!calendar || !state || typeof state !== 'object') return state;
  for (const item of Object.values(state)) {
    const profile = item?.profile;
    if (!profile) continue;
    // 本人：法定岁数（整数）＋生日（1.5.3）
    if (profile.base && profile.base.age !== undefined && profile.base.age !== null && Number.isFinite(Number(profile.base.age))) {
      const earth = Number(profile.base.age);
      profile.base.age = legalAge(earth, calendar);
      const birthday = formatBirthday(earth, calendar, nowMinutes);
      if (birthday) profile.base.birthday = birthday;
    }
    if (Array.isArray(profile.children)) profile.children = profile.children.map((child) => (child && child.age !== undefined ? { ...child, age: localYears(child.age, calendar) } : child));
  }
  return state;
}
function localizeSireAges(entries, calendar, forMainFlow) {
  if (forMainFlow) return entries.map(entry => entry?.age == null ? entry : { ...entry, age: narrativeAge(entry.age, calendar) });
  if (!calendar || !Array.isArray(entries)) return entries;
  return entries.map((entry) => (entry && entry.age !== undefined ? { ...entry, age: entry.age === null ? null : legalAge(Number(entry.age), calendar) } : entry));
}

/** 有没有人开着繁育心情（1.8.3）：卵方与纯精方都算；没有人开就不送 psychology 参数与说明 */
export function hasMoodEnabled(chatState) {
  return listSharedProfiles(chatState).some(({ profile }) => profile.psychology?.enabled === true);
}

function hasPregnancyStageCharacter(existingState = {}) {
  return Object.values(existingState || {}).some((item) => {
    const stage = String(item?.profile?.base?.stage || '');
    return PREGNANCY_STAGES.includes(stage) || stage === '产兆前驱' || LABOR_STAGES.includes(stage);
  });
}

function hasAnyFetus(existingState = {}) {
  return Object.values(existingState || {}).some((item) => (
    Array.isArray(item?.profile?.pregnant?.fetuses) && item.profile.pregnant.fetuses.length > 0
  ));
}

/** 能用 bsIncubateEgg、bsTransferEgg 指名的蛋 */
function listTrackedEggs(profile) {
  return (Array.isArray(profile?.hatchingEggs) ? profile.hatchingEggs : []).filter((egg) => egg?.id && isHatchableEgg(egg) && hasEggTiming(egg));
}

/** 有没有人的育儿袋能接手幼体 */
function hasPouchCarer(existingState = {}, sires = {}) {
  return [...Object.values(existingState || {}).map((item) => item?.profile?.base), ...Object.values(sires || {})].some((base) => base && hasPouch(base));
}

/** 能用 bsTransferEgg 的 childIds 指名的幼体；没有人有袋时不列 */
function listTransferableChildren(profile, minute, pouchReady) {
  return pouchReady && Array.isArray(profile?.children) ? profile.children.filter((child) => canPouchChild(child, minute)) : [];
}

export function getTrackerToolDefinitions(settings, existingState = {}, chatState = null) {
  const diaryEnabled = isDiarySystemEnabled(settings);
  const pouchReady = hasPouchCarer(existingState, chatState?.sires);
  const hasPouchChildren = Object.values(existingState || {}).some((item) => listTransferableChildren(item?.profile, Math.max(0, Number(chatState?.minutesPassed) || 0), pouchReady).length > 0);
  const hasEggs = Object.values(existingState || {}).some((item) => listTrackedEggs(item?.profile).length > 0);
  const wardrobeEnabled = isWardrobeSystemEnabled(settings);
  const skillEnabled = isSkillSystemEnabled(settings);
  const moodEnabled = hasMoodEnabled(chatState || { characters: existingState });
  const hiddenTools = new Set();
  if (!diaryEnabled) hiddenTools.add('bsWriteDiary');
  // 胎位操作只对体内有胎儿的角色有意义；第三产程胎儿都生完了，仍要靠它推／休
  if (!hasAnyFetus(existingState) && !hasLaborEffortCharacter(existingState)) hiddenTools.add('bsAssistFetalPosition');
  if (!hasAnyFetus(existingState)) hiddenTools.add('bsFetalEvent');
  // 只有幼体可托付时留 bsTransferEgg；它不需要 bsIncubateEgg
  if (!hasEggs) hiddenTools.add('bsIncubateEgg');
  if (!hasEggs && !hasPouchChildren) hiddenTools.add('bsTransferEgg');
  if (!wardrobeEnabled) {
    hiddenTools.add('bsAddWardrobeItem');
    hiddenTools.add('bsChangeOutfit');
  }
  if (!skillEnabled) hiddenTools.add('bsTrainSkill');
  // 没有人在妊娠阶段（胚前期起、含产兆前驱与产程）时，延产与手术分娩用不到；bsAbortion 留着（事后避孕在着床前用）
  if (!hasPregnancyStageCharacter(existingState)) {
    hiddenTools.add('bsExtendPregnancy');
    hiddenTools.add('bsChildbirth');
  }
  for (const name of getDisabledSpecialToolNames(settings)) hiddenTools.add(name);
  if (settings?.timeFlowEnabled === false) hiddenTools.add('bsPassedTime');
  // 写实世界没有衍生类型，也不送转化
  // 写实世界没有衍生类型，但身体转化照样能用
  const derivedOff = hiddenTools.has('bsPhysiology:derived') || isRealisticWorld(settings);
  const bodyOff = hiddenTools.has('bsPhysiology:body');
  const allowedEffects = getAllowedReproEffects(settings);
  return TOOL_DEFINITIONS.filter((tool) => !hiddenTools.has(tool?.name)).map((tool) => {
    if (tool.name === 'bsRecordExperience') {
      const base = settings?.couvadeEnabled === false ? withoutCompanionAction(tool) : tool;
      return moodEnabled ? base : withoutPsychology(base);
    }
    if (tool.name === 'bsPhysiology') return withAllowedPhysiology(tool, { derivedOff, bodyOff, outletOff: settings?.genitalDetail !== true });
    if (tool.name === 'bsReproductiveIntervention') return withAllowedEffects(tool, allowedEffects, settings?.pseudoPregnancyEnabled !== false);
    const shown = tool.name === 'bsAddSperm' && settings?.genitalDetail !== true ? withoutGenitalDetail(tool) : tool;
    const prolapseOff = settings?.prolapseEnabled === false;
    const analOff = settings?.analProlapseEnabled === false;
    return prolapseOff || analOff ? withoutProlapse(shown, { prolapseOff, analOff }) : shown;
  });
}

/** 宫脱／脱肛关着（1.8.0／1.8.1）：按开关分别拿掉处置目标与 bsAddSperm 的相关说明／参数 */
function withoutProlapse(tool, { prolapseOff = true, analOff = true } = {}) {
  if (!['bsAddSperm', 'bsReproductiveCare'].includes(tool.name)) return tool;
  const properties = { ...(tool.input_schema?.properties || {}) };
  let description = String(tool.description || '');
  if (tool.name === 'bsAddSperm') {
    if (prolapseOff && analOff) {
      delete properties.vigor;
      delete properties.minutes;
    } else if (properties.vigor) {
      properties.vigor = {
        ...properties.vigor,
        description: prolapseOff
          ? properties.vigor.description.replace('剑明显比鞘大时，做得越久、越激烈越容易宫脱；肛门则是脱肛。', '剑明显比鞘大时，肛交做得越久、越激烈越容易脱肛。')
          : properties.vigor.description.replace('；肛门则是脱肛', ''),
      };
    }
    if (properties.forced) {
      const forcedNote = prolapseOff && analOff ? '' : prolapseOff ? '（肛门脱肛与撕裂）' : '（产道加重宫脱）';
      properties.forced = { ...properties.forced, description: properties.forced.description.replace('（产道加重宫脱、肛门脱肛与撕裂）', forcedNote) };
    }
    if (prolapseOff && analOff) {
      description = description
        .replace('肛交的剑太大算脱肛、不算宫脱，也不算破处。', '肛交不算破处。')
        .replace(/；剑明显比鞘大时会加重宫脱[^。]*。/, '。');
    } else if (prolapseOff) {
      description = description
        .replace('肛交的剑太大算脱肛、不算宫脱，也不算破处。', '肛交的剑太大算脱肛，也不算破处。')
        .replace(/；剑明显比鞘大时会加重宫脱[^。]*。/, '；肛交剑明显比鞘大时会加重脱肛，抽送越久、越激烈（minutes、vigor）越重。');
    } else if (analOff) {
      description = description.replace('肛交的剑太大算脱肛、不算宫脱，也不算破处。', '肛交不算宫脱，也不算破处。');
    }
  } else {
    const hidden = new Set([...(prolapseOff ? ['prolapse'] : []), ...(analOff ? ['analProlapse'] : [])]);
    if (prolapseOff && analOff) {
      delete properties.hours;
    } else if (properties.hours) {
      properties.hours = {
        ...properties.hours,
        description: prolapseOff
          ? properties.hours.description.replace('prolapse、', '')
          : properties.hours.description.replace('、analProlapse', ''),
      };
    }
    const targets = Object.keys(CARE_OPERATIONS).filter((target) => !hidden.has(target));
    properties.target = { ...properties.target, enum: targets };
    properties.operation = { ...properties.operation, enum: [...new Set(targets.flatMap((target) => CARE_OPERATIONS[target]))] };
    if (prolapseOff) description = description.replace(/prolapse 宫脱：[^。]*。/, '');
    if (analOff) description = description.replace(/analProlapse 脱肛[^。]*。/, '');
    const kept = ['prolapse', 'analProlapse'].filter((target) => !hidden.has(target));
    const degreeList = ['policy', ...kept];
    const fetusList = ['policy', 'cervix', ...kept];
    const joinList = (items) => (items.length <= 1 ? items[0] : `${items.slice(0, -1).join('、')} 与 ${items[items.length - 1]}`);
    description = description
      .replace('除 policy、prolapse 与 analProlapse 外', `除 ${joinList(degreeList)} 外`)
      .replace('policy、cervix、prolapse 与 analProlapse 不给', `${joinList(fetusList)} 不给`);
  }
  return { ...tool, description, input_schema: { ...tool.input_schema, properties } };
}

/** 生殖器细节关着（1.6.0）：bsAddSperm 只记产道，不给肛交、双穴与硬拔 */
function withoutGenitalDetail(tool) {
  const properties = { ...(tool.input_schema?.properties || {}) };
  delete properties.channel;
  delete properties.forced;
  const description = String(tool.description || '')
    .replace('记录生殖道或肛门内的插入', '记录生殖道内的插入')
    .replace('而且没有射进产道或肛门（', '而且没有射进产道（')
    .replace(/肛交照样用本工具[^]*?也不算破处。/, '')
    .replace(/；但精方的剑射精后锁住[^]*?肛门照样能插）。/, '。')
    .replace(/（双剑两处、触手怪不限）/, '');
  return { ...tool, description, input_schema: { ...tool.input_schema, properties } };
}

/**
 * 生殖干预能用哪些效果（1.5.3）：「生殖药物」关掉只剩切换阶段与事后避孕；写实世界只留现实存在的；
 * 助孕、促分裂、促嵌合这类奇幻效果要名录里有药带它才开放
 */
export function getAllowedReproEffects(settings, { forCatalog = false } = {}) {
  const drugsOn = !getDisabledSpecialToolNames(settings).includes('bsReproductiveIntervention:drugs');
  const realistic = isRealisticWorld(settings);
  const catalog = forCatalog ? [] : getActiveDrugCatalog();
  // forCatalog：拟定名录时能写哪些效果——只看开关与写实世界，不看目前名录有没有
  return REPRO_EFFECT_KEYS.filter((key) => (drugsOn ? true : BASIC_REPRO_EFFECTS.includes(key))
    && (!realistic || REPRO_EFFECTS[key].realistic)
    && (forCatalog || !REPRO_EFFECTS[key].catalogOnly || isEffectInCatalog(key, catalog)));
}

/** 只送开放的效果：enum 与说明都只留这几种（没开放的效果说明不占 token） */
function withAllowedEffects(tool, allowed, pseudoEnabled) {
  if (pseudoEnabled && allowed.length === REPRO_EFFECT_KEYS.length) return tool;
  const properties = { ...(tool.input_schema?.properties || {}) };
  properties.effect = { ...properties.effect, enum: allowed };
  return { ...tool, description: describeReproductiveInterventionTool(allowed, pseudoEnabled), input_schema: { ...tool.input_schema, properties } };
}

/** 伴孕反应关掉时（1.7.6）：bsRecordExperience 拿掉 companion 与它的参数、说明 */
function withoutCompanionAction(tool) {
  const properties = { ...(tool.input_schema?.properties || {}) };
  delete properties.bond;
  properties.action = { ...properties.action, enum: (properties.action?.enum || []).filter((value) => value !== 'companion') };
  return { ...tool, description: String(tool.description || '').replace(/companion 记伴侣[^]*?没明写就不要记。/, ''), input_schema: { ...tool.input_schema, properties } };
}

/** 没有人开着繁育心情时：bsRecordExperience 拿掉 psychology、parentalBasis 与提到它们的说明（给了也不会套用） */
function withoutPsychology(tool) {
  const properties = { ...(tool.input_schema?.properties || {}) };
  delete properties.psychology;
  delete properties.parentalBasis;
  return { ...tool, description: String(tool.description || '').replace(MOOD_OWN_TEXT, '').replace(MOOD_PARENTAL_TEXT, ''), input_schema: { ...tool.input_schema, properties } };
}

/** 产程栏位与临产宫压的说明从孕晚期送到产后恢复 */
const LABOR_GUIDE_STAGES = new Set(['孕晚期', '临产期', '逾期', '延产期', '产兆前驱', ...LABOR_STAGES, '产后恢复']);

/**
 * 系统提示词的状态说明要送哪几段（1.7.6）。看完整状态、含不在场的人：角色进出场时提示词不变，快取才留得住；
 * 主观看不见的异期胎不算进来历，免得说明本身露出伏笔。
 */
export function describeTrackerScope(existingState = {}) {
  const profiles = Object.values(existingState || {}).map((item) => item?.profile).filter(Boolean);
  // 还没有任何角色资料（空聊天）时不裁剪
  if (!profiles.length) return null;
  const stageOf = (profile) => String(profile.base?.stage || '');
  const isWombReturn = (profile) => stageOf(profile) === '回归期' || Boolean(profile.pregnant?.wombReturn);
  const records = profiles.flatMap((profile) => [
    ...(profile.pregnant?.fetuses || []).filter(isFetusKnownToCharacter), ...(profile.children || []),
  ]).filter(Boolean);
  return {
    pregnancy: profiles.some((profile) => shouldSendPregnantState(profile.base, profile.pregnant) || isWombReturn(profile)),
    labor: profiles.some((profile) => LABOR_GUIDE_STAGES.has(stageOf(profile))),
    wombReturn: profiles.some(isWombReturn),
    extension: profiles.some((profile) => stageOf(profile) === '延产期' || Number(profile.pregnant?.extensionCount) > 0 || Number(profile.base?.uterineAtony) > 0),
    origin: records.some((record) => record.provider || record.providerSources?.length || record.chimera || record.ovumFusion || record.identicalGroup
      || Number(record.conceivedAtDays) > 0 || (record.nestedInEmbryoId ?? null) !== null),
    children: profiles.some((profile) => profile.children?.length > 0),
    childOrigins: ['ovumFusion', 'identicalGroup'].filter((key) => profiles.some((profile) => (profile.children || []).some((child) => child?.[key]))),
  };
}

/** 衍生转化、身体转化（含胎儿性转）关掉时，或生殖器细节关着时：bsPhysiology 拿掉那几个 action、参数与说明 */
function withAllowedPhysiology(tool, { derivedOff, bodyOff, outletOff }) {
  if (!derivedOff && !bodyOff && !outletOff) return tool;
  const properties = { ...(tool.input_schema?.properties || {}) };
  const drop = [...(derivedOff ? ['derivedType'] : []), ...(bodyOff ? ['body', 'fetusIndex', 'gender', ...BODY_TARGET_KEYS] : []), ...(bodyOff || outletOff ? ['outletLayout'] : []), ...(derivedOff && bodyOff ? ['hours', 'partner'] : [])];
  for (const key of drop) delete properties[key];
  properties.action = { ...properties.action, enum: ['state', ...(derivedOff ? [] : ['derived']), ...(bodyOff ? [] : ['body', 'fetus'])] };
  return { ...tool, description: describePhysiologyTool({ derived: !derivedOff, body: !bodyOff }), input_schema: { ...tool.input_schema, properties } };
}

function getRecentDiaryEntries(profile, limit) {
  if (limit <= 0 || !Array.isArray(profile?.diary)) return [];
  return profile.diary.slice(-limit);
}

// 主线逐胎资料不带种族，必须在原档上按可见成员另算。不能直接读已计入隐藏胎儿的 bio。
function visiblePregnancyPhysiology(characters, stateView) {
  const entries = [];
  for (const [name, view] of Object.entries(stateView)) {
    const stage = view?.profile?.base?.stage;
    if (!view?.profile?.pregnant?.fetuses?.length || MENSTRUAL_STAGES.includes(stage)) continue;
    const { profile, runtime } = characters[name];
    const visible = profile.pregnant.fetuses.filter(isFetusKnownToCharacter);
    if (!visible.length) continue;
    // 无孕前快照的旧档可能已经扣过耐受，隐藏胎儿存在时不能倒用整窝数据。
    const { base, pregnant } = profile;
    const original = runtime?.originalPregnancyBio
      ?? getMergedRacePhysiologyProfile(base.race, base.bloodline)
      ?? { birthDifficulty: 1, breedTolerance: 1 };
    entries.push([name, {
      ...calculatePregnancyPhysiology(base, visible, original),
      vitalityLevel: base.vitalityLevel,
      deliveredCount: pregnant.deliveredCount,
    }]);
  }
  return Object.fromEntries(entries);
}

function shouldSendPregnantState(base = {}, pregnant = {}, forMainFlow = false) {
  const stage = String(base.stage || '');
  if (forMainFlow && MENSTRUAL_STAGES.includes(stage)) return false;
  const hasFetuses = Array.isArray(pregnant.fetuses) && pregnant.fetuses.length > 0;
  return hasFetuses
    || PREGNANCY_STAGES.includes(stage)
    || stage === '产兆前驱'
    || LABOR_STAGES.includes(stage)
    || stage === '产后恢复'
    || stage === '假孕期';
}

/** 妊娠症状（1.5.4；1.6.7 含纯体感 somatic 与异种自由池）：{key, severity} 模型读不出是什么，改送文字；开代谢免疫时仍保留 somatic */
function getPromptFacingMetabolismSymptoms(pregnant = {}, flavors = null, { metabolismImmune = false, somaticBandPool = null } = {}) {
  const symptoms = describePregnancySymptoms(pregnant, flavors, { metabolismImmune, somaticBandPool });
  return symptoms.length ? { symptoms } : {};
}

function getAmnionTag(durability) {
  if (durability <= 0) return '已破';
  if (durability <= 33) return '膜危';
  if (durability <= 66) return '膜薄';
  return '完整';
}

/**
 * 每胎羊膜的精确耐久只留在引擎与 UI。可见胎囊全部相同时只送一个 amnionDurability；
 * 出现差异时不送母体层数值，改在「非完整」的胎儿上标 膜薄／膜危／已破。
 */
function getPromptFacingAmnion(pregnant, visibleFetuses) {
  const values = new Map();
  for (const fetus of visibleFetuses) {
    const durability = getFetusAmnionDurability(pregnant, fetus);
    if (durability !== null) values.set(fetus, Math.round(durability));
  }
  const distinct = new Set(values.values());
  if (distinct.size <= 1) return { uniform: distinct.size === 1 ? [...distinct][0] : null, tags: new Map() };
  const tags = new Map();
  for (const [fetus, durability] of values) {
    const tag = getAmnionTag(durability);
    if (tag !== '完整') tags.set(fetus, tag);
  }
  return { uniform: null, tags };
}

// 仅给追踪模型。指向它实际收到的胎儿序号，不暴露池键、隐藏成员或精确液量。
function describeVisiblePools(profile, visibleFetuses) {
  const orders = new Map(visibleFetuses.map((f, i) => [Number(f.embryoId), i + 1]));
  const labels = { amniotic: '羊水', egg: '卵内液', uterineMilk: '宫内已孵·宫腔液', symbiotic: '共生介质' };
  const out = [];
  for (const pool of getGestationPools(profile, { withTarget: false })) {
    const members = pool.members.map(m => orders.get(m.embryoId)).filter(Boolean);
    if (!members.length) continue;
    const grade = pool.medium === 'egg' ? '' : getFluidGrade(pool.ratio)?.label;
    const status = [labels[pool.medium], pool.ruptured && '已破水', grade && grade !== '正常' && grade].filter(Boolean);
    if (members.length === 1 && pool.medium === 'amniotic' && status.length === 1) continue;
    out.push(`第${members.join('、')}胎${members.length > 1 ? '共用' : ''}${status.join('·')}`);
  }
  return out.join('；');
}

/** 延产过才送延产次数；还在延产期才送到期日（有效孕日） */
function getPromptFacingExtensionState(pregnant = {}) {
  const count = Math.max(0, Math.floor(Number(pregnant.extensionCount) || 0));
  if (count <= 0) return {};
  const until = pregnant.extensionUntilDays;
  return {
    extensionCount: count,
    ...(until !== null && until !== undefined && Number.isFinite(Number(until)) ? { extensionUntilDays: Number(until) } : {}),
  };
}

function hasLaborEffortCharacter(existingState) {
  return Object.values(existingState || {}).some((character) => {
    const profile = character?.profile || {};
    return Boolean(getLaborEffortMode(String(profile.base?.stage || ''), String(profile.pregnant?.laborPhase || '')));
  });
}

function getPromptFacingLaborState(base = {}, pregnant = {}) {
  const stage = String(base.stage || '');
  if (stage !== '产兆前驱' && !LABOR_STAGES.includes(stage)) return {};
  return {
    laborHours: Number.isFinite(Number(pregnant.laborHours)) ? Number(pregnant.laborHours) : 0,
    effectiveLaborHours: Number.isFinite(Number(pregnant.effectiveLaborHours)) ? Number(pregnant.effectiveLaborHours) : 0,
    laborPhase: pregnant.laborPhase ?? null,
    laborBirthNumber: Number.isFinite(Number(pregnant.laborBirthNumber)) ? Number(pregnant.laborBirthNumber) : 0,
    laborPain: Number.isFinite(Number(pregnant.laborPain)) ? Number(pregnant.laborPain) : 0,
    ...(getLaborEffortMode(stage, String(pregnant.laborPhase || '')) ? {
      laborEffort: getLaborEffort(pregnant, stage),
      pushFatigue: Number.isFinite(Number(pregnant.pushFatigue)) ? Math.round(Number(pregnant.pushFatigue)) : 0,
    } : {}),
  };
}

function getOutfitCurrentWearText(profile) {
  const wardrobe = profile?.wardrobe;
  const outfit = profile?.outfit;
  if (!wardrobe?.enabled || !outfit || typeof outfit !== 'object') return '';
  const availableItems = [
    ...(Array.isArray(wardrobe.items) ? wardrobe.items : []),
    ...(Array.isArray(outfit.transientItems) ? outfit.transientItems : []),
  ];
  const findItem = (id) => availableItems.find((entry) => entry?.id === id) || null;
  const itemName = (id) => {
    const found = findItem(id);
    if (found?.name) return String(found.name);
    return id === 0 ? '全裸' : `未知衣物#${id}`;
  };
  const mainId = outfit.mainItemId ?? null;
  const wearState = sanitizeWearState(outfit.wearState);
  const stateSuffix = wearState !== DEFAULT_WEAR_STATE ? `（${wearState}）` : '';
  const accessoryIds = Array.isArray(outfit.accessoryItemIds) ? outfit.accessoryItemIds : [];
  const innerNames = [];
  const outerNames = [];
  for (const id of accessoryIds) {
    (findItem(id)?.category === 'underwear' ? innerNames : outerNames).push(itemName(id));
  }
  if (mainId === null) {
    const accessories = [...innerNames, ...outerNames];
    return accessories.length > 0 ? `衣着未记录；已知配件：${accessories.join(' + ')}` : '衣着未记录';
  }
  if (mainId === 0 && (innerNames.length > 0 || outerNames.length > 0)) {
    return `仅着：${[...innerNames, ...outerNames].join(' + ')}${stateSuffix}`;
  }
  const base = [itemName(mainId) + stateSuffix, ...outerNames].join(' + ');
  return innerNames.length > 0 ? `${base}（内着：${innerNames.join('、')}）` : base;
}

function buildSlimWardrobeItem(entry) {
  return {
    id: entry?.id,
    name: entry?.name,
    slot: entry?.slot,
    ...(entry?.category ? { category: entry.category } : {}),
  };
}

// 四维数值只在孕期窗口（真妊娠/产兆前驱/产程/产后恢复）有机械消费者（pregFit）；
// 窗口外的 payload 衣物瘦身为 id/name/slot/note，四维仍保存在持久化状态中。
function isWearFitWindowActive(base = {}) {
  const stage = String(base?.stage || '');
  return PREGNANCY_STAGES.includes(stage)
    || stage === '产兆前驱'
    || LABOR_STAGES.includes(stage)
    || stage === '产后恢复';
}

function buildNarrativeWardrobeItem(entry) {
  return {
    id: entry?.id,
    name: entry?.name,
    slot: entry?.slot,
    note: entry?.note,
    ...(Array.isArray(entry?.parts) && entry.parts.length > 0 ? { parts: entry.parts } : {}),
    ...(entry?.fitProfile ? { fitProfile: entry.fitProfile } : {}),
    ...(entry?.category ? { category: entry.category } : {}),
    ...(Array.isArray(entry?.effects) ? { effects: entry.effects } : {}),
  };
}

/** 身材文字：骨架、体重×肌肉、罩杯（孕期附比孕前大几个罩杯）、臀部；男体格没有隆起时不写罩杯 */
function describeFigureForPrompt(sourceProfile) {
  const body = getCurrentBody(sourceProfile || {});
  // 非人形没有罩杯与臀可言，只送胖瘦
  if (!hasHumanFigure(sourceProfile?.base)) return getBuildText(body.build, body.muscle);
  const growth = getBustGrowthText(body.increments.bust);
  return [
    `${body.physique === 'male' ? '男' : '女'}体格`,
    `骨架${getFrameText(body.frame)}`,
    getBuildText(body.build, body.muscle),
    body.physique === 'male' && !(body.bust > 0) ? '平胸' : `${getCupLabel(body.bust)}罩杯${growth ? `（${growth}）` : ''}`,
    `臀部${getHipText(body.hip)}`,
  ].join('，');
}

/** 长期身材变化本季还能不能记（bsGrowBody）；只给追踪模型 */
function describeBodyGrowth(base, minutesPassed) {
  const { available, nextUnlockText } = getGrowthWindow(base?.bodyChangedAtMinute, minutesPassed);
  return available ? '本季可记一次' : `本季已记过，下次 ${nextUnlockText}`;
}

/** 心情：追踪模型看数值、文字与还没有初值的轴；主线只看有数值的文字。关着或没有内容回 null */
function describeMoodForPrompt(profile, kind, forMainFlow) {
  const mood = projectOwnMood(profile, kind);
  if (!mood) return null;
  const view = {};
  for (const [group, axes] of [['constant', MOOD_CONSTANT_AXES], ['pregnancy', MOOD_PREGNANCY_AXES]]) {
    if (!mood[group]) continue;
    const known = Object.entries(mood[group]).filter(([, value]) => value);
    const values = Object.fromEntries(known.map(([key, value]) => (forMainFlow ? [axes[key].label, value.text] : [key, value])));
    if (known.length) view[group] = values;
    const unknown = Object.keys(mood[group]).filter((key) => !mood[group][key]);
    if (!forMainFlow && unknown.length) (view.unknownAxes ||= []).push(...unknown);
  }
  return Object.keys(view).length ? view : null;
}

function buildPromptFacingCharacterState(item, diaryLimit = 0, wardrobeOn = true, minutesPassed = 0, reproductiveSettings = null, guardingSireOf = () => '', forMainFlow = false, kind = 'egg') {
  const next = cloneValue(item);
  const profile = next?.profile || {};
  const base = profile.base || {};
  const pregnant = profile.pregnant || {};
  const immune = profile.immune || {};
  const metabolism = profile.metabolism || {};
  const inCycle = MENSTRUAL_STAGES.includes(String(base.stage || ''));
  const sendPregnantState = shouldSendPregnantState(base, pregnant, forMainFlow);

  // 卵子品质（1.5.3）：与精方的 virility／condition 一样给文字；怀孕、产后不送（这时用不到）
  const fertility = inCycle ? describeFertility(base.eggQuality) : '';
  const cycleCondition = inCycle ? describeCycleCondition({ eggQuality: base.eggQuality, cycleEggQuality: base.cycleEggQuality, boosted: fertilityMultiplier(item.profile) > 1 }) : '';
  profile.base = {
    ...base,
    vitalityLevelText: getVitalityLevelText(base.vitalityLevel),
    psyStressLevelText: getPsyStressLevelText(base.psyStressLevel),
    ...(fertility ? { fertility } : {}),
    ...(cycleCondition ? { cycleCondition } : {}),
  };
  // 生效中的药（1.5.4）：原始纪录（分钟戳）模型读不懂，改送「避孕药（避孕药·一般，剩 29 天）」这种文字
  delete profile.base.reproEffects;
  delete profile.base.drugResponses;
  const activeDrugs = describeReproEffects(item.profile, minutesPassed);
  if (activeDrugs.length) profile.base.activeDrugs = activeDrugs;
  // 聚合 view 会继承 contact 元数据；pooled 提示词只取叙事字段，阻断历史/审计旁路。
  // next 已深拷贝，权威 contacts 与持久化聚合 view 均保持原样；legacy 不改。
  if (base.spermPool?.model === 'pooled-v1' && Array.isArray(base.sperms)) {
    profile.base.sperms = base.sperms.map((source) => ({
      male: source?.male,
      race: source?.race,
      bloodline: source?.bloodline,
      bloodlineSource: source?.bloodlineSource,
      derivedType: source?.derivedType,
      bodySize: source?.bodySize,
      quality: source?.quality,
      value: source?.value,
      blocked: source?.blocked,
    }));
  }
  // 整个混合池只供机械结算：包括种子、卵风险预算、索引，以及 segment 中的锚点和冻结来源，均不进入模型视角。
  delete profile.base.spermPool;
  // 流产后泌乳比例只供机械结算
  delete profile.base.postpartumMilkScale;
  // 上次给胎动提示的时间（叙事导演冷却）只供机械结算
  delete profile.base.movementCueAt;
  // 等叙事导演取用的系统事件（1.6.7）：走本楼生理提示，不在状态里重复
  delete profile.base.narrativeEvents;
  // 宫缩提示的冷却记号（1.6.7）只供机械结算
  delete profile.base.laborCueKey;
  delete profile.base.laborCueFloor;
  // 产程卡住／停滞已给过主线的记号（1.6.7）只供机械结算
  delete profile.base.obstructionCued;
  delete profile.base.laborStallCued;
  // 身材变化提示的上一份快照（1.6.7）只供机械结算
  delete profile.base.bodyCueSnapshot;
  delete profile.base.bodyCueHeld;
  // 经前症状（1.6.7）：只送文字；窗口内没中的不送
  const pmsText = describePmsSymptoms(item?.profile);
  if (pmsText.length) profile.base.pms = pmsText;
  else delete profile.base.pms;
  // 症状风味（1.6.7）已经并进症状文字；命名走追踪后的另一次请求（symptom_flavor.js）
  delete profile.symptomFlavors;
  delete profile.symptomFlavorIdentity;
  delete profile.symptomFlavorFetalRaces;
  delete profile.symptomFlavorBand;
  delete profile.symptomFlavorCarryover;
  delete profile.somaticBandPool;
  // 子宫乏力只在反复延产后才有；没有就不送
  if (!(Number(base.uterineAtony) > 0)) delete profile.base.uterineAtony;
  // 宫脱（1.6.0）只送文字，0 度不送
  for (const key of ['prolapse', 'prolapseSupportUntil', 'prolapseRestUntil']) delete profile.base[key];
  const prolapseText = describeProlapse(item.profile, minutesPassed);
  if (prolapseText) profile.base.prolapse = prolapseText;
  // 脱肛与肛裂（1.8.1）
  for (const key of ['analProlapse', 'analProlapseSupportUntil', 'analProlapseRestUntil', 'analFissureUntil']) delete profile.base[key];
  const analText = describeAnalProlapse(item.profile, minutesPassed);
  if (analText) profile.base.analProlapse = analText;
  // 育儿袋（1.6.0）：原始栏位不送；有袋的那一句由 buildTrackerStateView 写（要看得到别人托付的蛋）
  delete profile.base.pouch;
  // 储精囊（1.6.3）：有能力才送一句，原始栏位不送
  delete profile.base.spermStore;
  delete profile.base.spermStorageDays;
  const spermStoreText = describeSpermStore(item.profile, minutesPassed, { open: isSpermStoreOpen(item.profile) });
  if (spermStoreText) profile.base.spermStore = spermStoreText;
  // 沉睡胚胎（1.6.4）：系统层，她不知道，也没有工具能叫醒，提示词一律不送（同异期胎揭晓前）
  delete profile.base.dormantEmbryos;
  // 肛内残精（1.6.0）：取整，没有就不送
  if (Number(base.analSemen) >= 1) profile.base.analSemen = Math.round(Number(base.analSemen));
  else delete profile.base.analSemen;
  // 外口布局（1.6.0）：分离开口不送，其他送文字；非血肉的通道纹理才送，免得模型写成湿热肉壁
  delete profile.base.outletLayout;
  const outletLayout = getCharacterOutletLayout(base);
  if (outletLayout !== 'separate') profile.base.outletLayout = OUTLET_LAYOUT_LABELS[outletLayout];
  const canalTexture = getRaceCanalTexture(base.race || '人类', base.bloodline || null, base);
  if (canalTexture) profile.base.canalTexture = canalTexture;
  // 外口的样子（1.6.0）：外阴分页画出来、跟人类明显不同的才送（口缘、口上方与外缘的装饰）
  const outletLook = describeOutletLook(base);
  if (outletLook) profile.base.outletLook = outletLook;
  // 鞘偏移只送文字（偏浅、很深…），适中不送；模型看不懂偏移数字
  delete profile.base.sheathOffset;
  if (normalizeSheathOffset(base.sheathOffset) !== 0) profile.base.sheath = describeSheathOffset(base.sheathOffset);
  // 身材只送文字（1.3.1）：数值、母体倾向与增长倾向不外露
  for (const key of ['physique', 'frame', 'muscle', 'build', 'bust', 'hip', 'allocationBias', 'bustGain', 'hipGain', 'bodyChangedAtMinute', 'bodyChangedAtAge']) delete profile.base[key];
  profile.base.figure = describeFigureForPrompt(item?.profile);
  if (!forMainFlow) profile.base.bodyGrowth = describeBodyGrowth(base, minutesPassed);

  if (!sendPregnantState) {
    delete profile.pregnant;
  } else if (Array.isArray(pregnant.fetuses)) {
    const visibleFetuses = pregnant.fetuses.filter(isFetusKnownToCharacter);
    const amnion = getPromptFacingAmnion(pregnant, visibleFetuses);
    const fluidState = !forMainFlow && visibleFetuses.length ? describeVisiblePools(item.profile, visibleFetuses) : '';
    // 事件只用角色已知的编号指认；全部胎儿的事件写「全部」，不透露还没揭晓的那一胎
    const fetalEventWindow = buildFetalEventWindow(pregnant, reproductiveSettings, {
      minutesPassed,
      labelFetuses: (event) => labelFetalEventTarget(event, visibleFetuses),
    });
    profile.pregnant = {
      pregnantDays: Number.isFinite(Number(pregnant.pregnantDays)) ? Number(pregnant.pregnantDays) : 0,
      effectivePregnantDays: Number.isFinite(Number(pregnant.effectivePregnantDays)) ? Number(pregnant.effectivePregnantDays) : 0,
      ...getPromptFacingLaborState(base, pregnant),
      // 1.7.5：第三产程待排的产后组织（只给追踪模型；主线只收排出、受阻事件）
      ...(!forMainFlow && describeAfterbirthForPrompt(item?.profile) ? { afterbirth: describeAfterbirthForPrompt(item?.profile), laborPhaseText: '产后组织排出' } : {}),
      ...getPromptFacingExtensionState(pregnant),
      ...(amnion.uniform === null ? {} : { amnionDurability: amnion.uniform }),
      ...(fluidState ? { fluidState } : {}),
      ...getPromptFacingMetabolismSymptoms(pregnant, item?.profile?.symptomFlavors, { metabolismImmune: Boolean(immune.metabolism), somaticBandPool: item?.profile?.somaticBandPool }),
      ...(fetalEventWindow ? { fetalEvents: fetalEventWindow } : {}),
      ...(describeBroodCrisis(pregnant) ? { broodCrisis: describeBroodCrisis(pregnant) } : {}),
      // 待补写的镜头外胎儿事件（1.6.2）：数值已结算，追踪模型用 bsFetalEvent 给 routineId 补一句
      ...(listPendingRoutineEvents(profile).length ? { pendingOffscreen: listPendingRoutineEvents(profile) } : {}),
      // 产前护理（文字）：没设定时是「未察觉」，有着床的胎儿才送
      ...(visibleFetuses.some((fetus) => !fetus?.pendingImplantation)
        ? { prenatalCare: `${PRENATAL_CARE_LEVELS[getPrenatalCareKey(pregnant, item?.profile?.belief)].label}${pregnant.prenatalCare || forMainFlow ? '' : '（没设方针，照她的认知推的）'}` }
        : {}),
      fetuses: visibleFetuses.map((fetus) => {
        const {
          embryoId: _embryoId, fatherClues: _fatherClues, contactIds: _contactIds, contactMinutes: _contactMinutes, contactEmbryos: _contactEmbryos, fusionCheckedWith: _fusionCheckedWith, nutrition: _nutrition, amnionDurability: _amnion,
          // 健康只送文字刻度，数值与见底旗标不外露
          health: _health, healthWarned: _healthWarned, healthWarnedAt: _healthWarnedAt, healthCollapsed: _healthCollapsed, spermQuality: _spermQuality,
          // 位置只送紧凑的文字摘要（positionText）；数值、解绑与阻塞旗标不外露
          descentStage: _descentStage, nestedInEmbryoId: hostId, nestedReleased: _nestedReleased, backSide: _backSide,
          inletIntruder: _inletIntruder, shoulderDystocia: _shoulderDystocia, shoulderRelieved: _shoulderRelieved,
          // 产程经过只送文字（labor），时数不外露
          laborRecord: _laborRecord,
          // 供养器官（1.7.0）：编号、份额与胎重基准不外露，只送 placenta 白话
          nutrientId: _nutrientId, sacId: _sacId, supplyShare: _supplyShare, linkEfficiency: _linkEfficiency, weightAtConception: _weightAtConception, identicalSplit: _identicalSplit, drugBias: _drugBias,
          // 1.7.1：原始记忆不外露；敲器官冷却与头盆不称旗标不外露
          memories: _memories, knockReadyAt: _knockReadyAt, angleSeen: _angleSeen, cephalopelvic: _cephalopelvic,
          // 1.7.2：宫内格位只送 positionText，带膜出生的暂存不外露
          row: _row, lane: _lane, birthMembrane: _birthMembrane,
          // 1.8.0：旧孕程冻结的孕速只供结算
          legacyEggSpeed: _legacyEggSpeed,
          ...visibleFetus
        } = fetus;
        // 1.7.3：转卵储备、候选与临时判定都留在存档。追踪只需要已确定的结果。
        // 性别由孵化温度决定的，破壳前不送原抽值
        if (visibleFetus.gender !== undefined) visibleFetus.gender = getDisclosedFetusSex(fetus);
        stripFetalInternals(visibleFetus);
        const hostOrder = hostId && !fetus.nestedReleased
          ? visibleFetuses.findIndex(other => other.embryoId === hostId) + 1 : 0;
        const decision = !forMainFlow && fetus.embryoType === '胎转卵生'
          ? ({ egg: '已转卵', live: '已定生胎' })[fetus.shellFate] : '';
        const placenta = [
          decision,
          describeFetusPlacenta(pregnant, fetus, (embryoId) => visibleFetuses.findIndex((other) => other.embryoId === embryoId) + 1),
        ].filter(Boolean).join('，');
        const size = fetus.pendingImplantation ? '' : getFetalSizeTier(fetus.weight).label;
        const growth = fetus.pendingImplantation ? '' : getFetalGrowthLag(fetus).label;
        const supply = describeFetusSupply(profile, fetus);
        return {
          ...visibleFetus,
          // 1.7.1：大小标签、比自己潜力小（发育偏缓）、器官供给差
          ...(size ? { size } : {}),
          ...(growth ? { growth } : {}),
          ...(supply ? { supply } : {}),
          ...(placenta ? { placenta } : {}),
          // 1.7.2：胎儿记忆送追蹤模型选互动对象与意图（白话、手足用角色已知的编号）
          ...((() => {
            if (forMainFlow) return {};
            const lines = describeFetusMemoriesForTracker(fetus, (embryoId) => {
              const index = visibleFetuses.findIndex((other) => other.embryoId === embryoId);
              return index >= 0 ? `第${index + 1}胎` : '';
            });
            // 大窩节流：五胎以上每胎只送强度最高的三条（未满五胎最多五条）；存档与注册不受影响
            const kept = lines.slice(0, visibleFetuses.length >= 5 ? 3 : 5);
            return kept.length ? { memories: kept } : {};
          })()),
          ...(LABOR_STAGES.includes(String(base.stage || '')) && fetus.embryoId === pregnant.presentingEmbryoId ? { presenting: true } : {}),
          positionText: hostOrder ? `在第${hostOrder}胎体内` : describeFetalPosition(pregnant, fetus),
          ...(fetus.pendingImplantation ? {} : { health: getFetalHealthTier(fetus).label }),
          // 耐受只在明显偏离时送：顽强（强壮母体、高品质精子、强韧的胎儿族、雄核孽种）或脆弱
          ...(fetus.pendingImplantation || !describeFetalResilience(getFetalHarmFactor(profile, fetus)) ? {} : { resilience: describeFetalResilience(getFetalHarmFactor(profile, fetus)) }),
          // 胎儿守护（精方作弊）：父方在场时健康会慢慢回到平稳
          ...(!fetus.pendingImplantation && guardingSireOf(fetus) ? { guarded: `父方${guardingSireOf(fetus)}在场庇护` } : {}),
          ...(describeBackSide(fetus) ? { backSideText: describeBackSide(fetus) } : {}),
          // 没有伴生卵就不送，省 token 也免得模型以为要描写 0 枚卵
          companionEggCount: Number(fetus?.companionEggCount) > 0 ? Number(fetus.companionEggCount) : undefined,
          ...(amnion.tags.has(fetus) ? { amnion: amnion.tags.get(fetus) } : {}),
          tendencyAngleText: getTendencyAngleText(fetus?.tendencyAngle),
          ...(describeLaborRecord(fetus.laborRecord) ? { labor: describeLaborRecord(fetus.laborRecord) } : {}),
          race: undefined,
        };
      }),
    };
  } else {
    profile.pregnant = {
      pregnantDays: Number.isFinite(Number(pregnant.pregnantDays)) ? Number(pregnant.pregnantDays) : 0,
      effectivePregnantDays: Number.isFinite(Number(pregnant.effectivePregnantDays)) ? Number(pregnant.effectivePregnantDays) : 0,
      ...getPromptFacingLaborState(base, pregnant),
      ...(!forMainFlow && describeAfterbirthForPrompt(item?.profile) ? { afterbirth: describeAfterbirthForPrompt(item?.profile), laborPhaseText: '产后组织排出' } : {}),
      ...getPromptFacingMetabolismSymptoms(pregnant, item?.profile?.symptomFlavors, { metabolismImmune: Boolean(immune.metabolism), somaticBandPool: item?.profile?.somaticBandPool }),
      fetuses: [],
    };
  }

  if (base.derivedType) {
    const exemptions = new Set(getDerivedTypeMetabolismExemptions(base.derivedType));
    const includeNeed = (key) => (exemptions.has(key) ? {} : { [key]: metabolism[key] ?? 0 });
    const includePools = (key) => (exemptions.has(key) ? {} : poolView(metabolism, key));
    profile.metabolism = {
      flux: Number.isFinite(Number(metabolism.flux)) ? Number(metabolism.flux) : 0,
      ...includeNeed('excretion'),
      ...includePools('excretion'),
      ...includeNeed('hunger'),
      ...includePools('hunger'),
      ...includeNeed('sleep'),
      ...includeNeed('milk'),
      ...includeNeed('odor'),
      ...includeNeed('companionship'),
    };
  } else {
    profile.metabolism = {
      excretion: metabolism.excretion ?? 0,
      ...poolView(metabolism, 'excretion'),
      hunger: metabolism.hunger ?? 0,
      ...poolView(metabolism, 'hunger'),
      sleep: metabolism.sleep ?? 0,
      milk: metabolism.milk ?? 0,
      odor: metabolism.odor ?? 0,
      companionship: metabolism.companionship ?? 0,
    };
  }

  // 孕肚大小是身体量，衣柜关着也送；没有孕肚（月经期、假孕）不送
  // 读原档：这里的 profile.pregnant 已经换成送给模型的精简版
  const bellySize = getBellySize(item?.profile);
  if (profile.pregnant && bellySize > 0) profile.pregnant.bellySize = Number(bellySize.toFixed(1));
  // 孕期对行动的拖累：照后台的 fetalEnergyDrain（已除承载耐受、乘胎儿索取）；产后回缩与胎内回归不算
  const carrying = (Array.isArray(item?.profile?.pregnant?.fetuses) ? item.profile.pregnant.fetuses : []).some((fetus) => fetus && !fetus.pendingImplantation);
  if (profile.pregnant && bellySize > 0 && carrying && String(item?.profile?.base?.stage || '') !== '产后恢复') {
    profile.pregnant.burden = describePregnancyBurden(item?.profile?.pregnant?.fetalEnergyDrain, bellySize);
  }
  // 生殖疼痛（分娩、妊娠、月经）：有痛才送，例如「3（月经）」
  const reproPain = describeReproductivePain(item?.profile);
  if (reproPain) profile.pain = reproPain;
  // 胎动感知看胎量（tools.js canFeelFetalMovement），有着床胎儿才送
  if (profile.pregnant && (item?.profile?.pregnant?.fetuses || []).some((fetus) => fetus && !fetus.pendingImplantation)) {
    profile.pregnant.fetalMovementFelt = canFeelFetalMovement(item.profile);
    // 胎动提示（1.5.3）：感觉得到时附上每一胎今天的动静（安静／一般／好动／激烈，每个故事日掷一次）
    if (profile.pregnant.fetalMovementFelt) {
      const cue = buildMovementCue(item.profile, minutesPassed);
      if (cue.text) {
        // 要求正文带一笔的推送改由叙事导演（本楼生理提示）给，见 tools.js collectMovementCue
        profile.pregnant.movementCue = cue.text;
      }
    }
  }
  // 母胎分配只在有着床胎儿时送文字
  if (profile.pregnant && (item?.profile?.pregnant?.fetuses || []).some((fetus) => fetus && !fetus.pendingImplantation)) {
    profile.pregnant.allocation = getAllocationText(getAllocationAlpha(item.profile));
  }

  if (profile.wardrobe?.enabled && profile.outfit && typeof profile.outfit === 'object') {
    profile.outfit.currentWearText = getOutfitCurrentWearText(profile);
    const wardrobeItems = Array.isArray(profile.wardrobe.items) ? profile.wardrobe.items : [];
    const transientItems = Array.isArray(profile.outfit.transientItems) ? profile.outfit.transientItems : [];
    const currentIds = new Set([
      ...(profile.outfit.mainItemId === null || profile.outfit.mainItemId === undefined ? [] : [profile.outfit.mainItemId]),
      ...(Array.isArray(profile.outfit.accessoryItemIds) ? profile.outfit.accessoryItemIds : []),
    ]);
    profile.outfit.currentItems = [...wardrobeItems, ...transientItems]
      .filter((entry) => currentIds.has(entry?.id))
      .map((entry) => {
        const narrative = buildNarrativeWardrobeItem(entry);
        return isWearFitWindowActive(base)
          ? { ...narrative, masking: entry?.masking, capacity: entry?.capacity, warmth: entry?.warmth, access: entry?.access }
          : narrative;
      });
    profile.wardrobe.items = wardrobeItems.map(buildSlimWardrobeItem);
    profile.outfit.transientItems = transientItems.map((entry) => ({ ...buildSlimWardrobeItem(entry), source: entry?.source }));
  }

  if (!wardrobeOn) {
    delete profile.wardrobe;
    delete profile.outfit;
  }
  // 孕态描述只在妊娠相关阶段有用；月经阶段照送等于每人白占一两百 token
  if (!sendPregnantState && profile.descriptions) delete profile.descriptions.pregnantDescription;
  // 存档是带 updatedAt 的阵列；模型只看 { 字段名: 内容 }，另附超过一天没更新的字段名供点名
  if (profile.descriptions && typeof profile.descriptions === 'object') {
    const stale = {};
    for (const field of DESCRIPTION_FIELDS) {
      if (profile.descriptions[field] === undefined) continue;
      const names = getStaleDescriptionFields(profile.descriptions[field], minutesPassed);
      if (names.length > 0) stale[field] = names;
      profile.descriptions[field] = descriptionListToObject(profile.descriptions[field]);
    }
    if (Object.keys(stale).length > 0) profile.staleDescriptionFields = stale;
  }

  if (sendPregnantState && pregnant.noticeSample && base.isHere !== false) {
    // Existing gestational clocks include the LMP offset; natural cues use post-conception age.
    const age = Math.max(0, Number(pregnant.effectivePregnantDays) - (pregnant.noticeSample.obstetricOffsetDays ?? 14));
    const count = (pregnant.fetuses || []).filter((x) => !x.nestedInEmbryoId && !x.pendingImplantation).length;
    if (age >= naturalNoticeDays(pregnant.noticeSample, count)) profile.naturalPregnancyCue = NATURAL_PREGNANCY_CUE;
  }
  delete profile.pregnant?.noticeSample;
  delete profile.pregnant?.experienceBeforePregnancy;
  delete profile.pregnant?.fatherClues;
  // 认知纪录只送窗口：最近几条加钉选；更早的并成一行摘要（条数读生殖世界基准）
  const cognitionWindow = buildCognitionWindow(profile.cognitionRecords, profile.cognitionSummary, reproductiveSettings);
  profile.cognitionRecords = cognitionWindow.records.map(({ time, method, content, sequence, minutesPassed, storyDayIndex, pin }) =>
    ({ time, method, content, sequence, minutesPassed, storyDayIndex, ...(pin ? { pin: true } : {}) }));
  delete profile.cognitionSummary;
  if (cognitionWindow.earlier) profile.cognitionEarlier = cognitionWindow.earlier;
  delete profile.reproductiveOperations;
  delete profile.reproductiveMigration;
  delete profile.base?.spermContacts;
  delete profile.base?.nextSpermContactId;
  // 审计元数据按白名单提供既成事实；不 spread 整个对象
  for (const holder of (Array.isArray(profile.pregnant?.fetuses) ? profile.pregnant.fetuses : [])) {
    if (!holder || typeof holder !== 'object') continue;
    const minute = holder.pooledConception?.minute;
    delete holder.conceptionEvent;
    delete holder.pooledConception;
    if (typeof minute === 'number' && Number.isFinite(minute)) holder.pooledConception = { minute };
  }
  if (Array.isArray(profile.children)) profile.children = profile.children.map((child) => projectChildForPrompt(child, item?.name));
  projectHatchingEggs(profile);
  // 身体步调（1.7.6）：只送文字；原始状态、计时零头与个体倍率不送。百科有节律范例的种族，另给追踪模型参考
  Object.assign(profile, getPromptFacingPhysiology(item?.profile, minutesPassed, forMainFlow));
  delete profile.speedStates;
  delete profile.needRateCarry;
  if (profile.pregnant) for (const key of ['prodromalSealLoss', 'boonCare']) delete profile.pregnant[key];
  delete profile.bio;
  // immune 只留 metabolism 与 crossSpecies：前者让 prompt 不发本人的需求与衍生需求说明，
  // 后者让异种精液的核型判定照免疫写
  // 产乳体质（1.5.4）：让模型知道她不怀孕也会产奶
  const promptImmune = { ...(immune.metabolism ? { metabolism: true } : {}), ...(immune.crossSpecies ? { crossSpecies: true } : {}), ...(immune.lactating ? { lactating: true } : {}) };
  if (Object.keys(promptImmune).length > 0) profile.immune = promptImmune;
  else delete profile.immune;
  delete profile.cooldown;
  delete profile.visualCue;
  // 本轮排出的产后组织只给画面；主线另由事件得知
  delete profile.afterbirthRound;
  delete profile.fluidRound;
  delete profile.pregnant?.leakNotice;
  // 显示用的颜色只给画面用，不送提示词
  delete profile.display;
  // 衍生转化（1.5.0）：经历只送最近 3 笔的一句话；转化中、血脉排斥只送剩多久，不送扣量数字
  const transformLog = normalizeDerivedTransformLog(profile.derivedTransforms);
  if (transformLog.length) profile.derivedTransforms = transformLog.slice(-3).map((record) => `${record.time ? `${record.time}：` : ''}${describeDerivedTransform(record)}`);
  else delete profile.derivedTransforms;
  if (profile.base?.transforming) {
    const t = profile.base.transforming;
    const left = Math.max(0, (Number(t.untilMinutes) - minutesPassed) / 60);
    const body = t.kind === 'body' || t.body;
    profile.base.transforming = `${body ? `身体正在转化：${describeDerivedTransform(t)}` : `正在转化成${t.to || '无衍生'}（${describeDerivedTransform(t)}）`}，约剩 ${Math.ceil(left)} 小时`;
  }
  if (profile.pregnant?.rejectionCrisis) {
    const crisis = profile.pregnant.rejectionCrisis;
    profile.pregnant.rejectionCrisis = `血脉排斥中（由${crisis.fromType || '无衍生'}转为${crisis.toType || '无衍生'}），约剩 ${Math.ceil(Number(crisis.remainingHours) || 0)} 小时：腹中翻搅、胎动异常，胎儿健康持续下降；安抚（bsFetalEvent bonding）、安胎与治疗能帮忙`;
  }
  if (immune.metabolism) delete profile.metabolism;
  const mood = describeMoodForPrompt(item?.profile, kind, forMainFlow);
  if (mood) profile.psychology = mood;
  else delete profile.psychology;
  projectSubjective(profile, item?.profile, forMainFlow);
  profile.diary = getRecentDiaryEntries(item?.profile || {}, diaryLimit);
  // 性爱纪录只送契合度前三名的一行，原始汇总值是系统内部的
  delete profile.intimacy;
  const familiarity = formatIntimacyPromptLine(getIntimacyRanking(item?.profile, { minutesPassed, reproductiveSettings }));
  if (familiarity) profile.bodyFamiliarity = familiarity;

  delete next.updatedAt;
  delete next.runtime;

  next.profile = profile;
  return next;
}

/**
 * 她的认知与最近一次检查（1.7.6）。追踪模型拿到主观胎儿的 id 与可见序号，才能更新同一笔；
 * 系统栏位（周期轮次、离场分钟、内部编号）都不送。关联的那一胎不可见或已不在，就只是没有序号，不声张。
 */
function projectSubjective(view, source, forMainFlow) {
  const away = source?.base?.isHere === false;
  // 不在场的人心里怎么想、检查了什么，主线这一楼用不到
  if (forMainFlow && away) { delete view.belief; delete view.lastExam; return; }
  const visible = (Array.isArray(source?.pregnant?.fetuses) ? source.pregnant.fetuses : []).filter(isFetusKnownToCharacter);
  const belief = describeBelief(source, { labelOf: forMainFlow ? null : (id) => visible.findIndex((fetus) => fetus?.embryoId === id) });
  if (belief) view.belief = belief;
  else delete view.belief;
  if (away) delete view.lastExam;
  else if (source?.lastExam) view.lastExam = { ...source.lastExam };
}

function getPromptFacingPhysiology(source, minutesPassed, forMainFlow) {
  const physiology = describePhysiology(source, { now: minutesPassed, gestationSpeed: getGestationEffectiveSpeed(source), speciesSpeed: getGestationSpeciesSpeed(source), forModel: !forMainFlow });
  const lore = forMainFlow ? null : SPEED_STATE_LORE_EXAMPLES[pickDominantRaceName(source?.base?.race || '人类', source?.base?.bloodline || null)];
  return {
    ...(physiology ? { physiology } : {}),
    ...(lore ? { physiologyReference: lore.rows.map((row) => `${row.label}：${row.value}。${row.note}`) } : {}),
  };
}

function buildOffscreenCharacterState(item, diaryLimit = 0, wardrobeOn = true, forMainFlow = false, minutesPassed = 0) {
  const profile = item?.profile || {};
  const base = profile.base || {};
  const pregnant = profile.pregnant || {};
  const notify = profile.notify || {};
  const metabolismImmune = profile.immune?.metabolism === true;
  const hasFetuses = Array.isArray(pregnant.fetuses) && pregnant.fetuses.length > 0;
  const sendPregnantState = shouldSendPregnantState(base, pregnant, forMainFlow);
  return {
    name: item?.name || '',
    initialized: Boolean(item?.initialized),
    offscreen: true,
    profile: {
      base: {
        isHere: false,
        stage: base.stage ?? null,
        days: base.days ?? 0,
        age: base.age ?? null,
        race: base.race ?? null,
        derivedType: base.derivedType ?? null,
      },
      ...(sendPregnantState ? {
        pregnant: {
          pregnantDays: pregnant.pregnantDays ?? 0,
          effectivePregnantDays: pregnant.effectivePregnantDays ?? 0,
          ...getPromptFacingLaborState(base, pregnant),
          ...getPromptFacingExtensionState(pregnant),
          fetusesCount: hasFetuses ? pregnant.fetuses.filter(isFetusKnownToCharacter).length : 0,
          ...(getBellySize(profile) > 0 ? { bellySize: Number(getBellySize(profile).toFixed(1)) } : {}),
          ...getPromptFacingMetabolismSymptoms(pregnant, profile.symptomFlavors, { metabolismImmune, somaticBandPool: profile.somaticBandPool }),
          ...(listPendingRoutineEvents(profile).length ? { pendingOffscreen: listPendingRoutineEvents(profile) } : {}),
        },
      } : {}),
      ...(metabolismImmune || profile.immune?.crossSpecies || profile.immune?.lactating ? { immune: { ...(metabolismImmune ? { metabolism: true } : {}), ...(profile.immune?.crossSpecies ? { crossSpecies: true } : {}), ...(profile.immune?.lactating ? { lactating: true } : {}) } } : {}),
      ...(wardrobeOn && profile.wardrobe?.enabled ? {
        wardrobe: {
          enabled: true,
          items: (Array.isArray(profile.wardrobe.items) ? profile.wardrobe.items : []).map(buildSlimWardrobeItem),
        },
        outfit: {
          mainItemId: profile.outfit?.mainItemId ?? null,
          accessoryItemIds: Array.isArray(profile.outfit?.accessoryItemIds) ? [...profile.outfit.accessoryItemIds] : [],
          wearState: sanitizeWearState(profile.outfit?.wearState),
          ...(Array.isArray(profile.outfit?.transientItems) && profile.outfit.transientItems.length > 0
            ? { transientItems: profile.outfit.transientItems.map(buildSlimWardrobeItem) }
            : {}),
          currentWearText: getOutfitCurrentWearText(profile),
        },
      } : {}),
      ...getPromptFacingPhysiology(profile, minutesPassed, forMainFlow),
      // 追踪模型仍要处理她幕外的变化，只留认知本身；主线不送
      ...(() => { const view = {}; projectSubjective(view, profile, forMainFlow); return view; })(),
      diary: forMainFlow ? [] : getRecentDiaryEntries(profile, diaryLimit),
      skills: Array.isArray(profile.skills) ? profile.skills : [],
      talents: Array.isArray(profile.talents) ? profile.talents : [],
      skillHistory: Array.isArray(profile.skillHistory) ? profile.skillHistory.slice(-10) : [],
      notify: Object.values(notify).some((value) => String(value || '').trim()) ? notify : undefined,
    },
  };
}

/** 空值要保留的栏位：outfit.mainItemId=null 表示「衣着未记录」，与省略不同 */
const KEEP_EMPTY_KEYS = new Set(['mainItemId']);

/**
 * 删掉值为 null、空字串、空阵列或空物件的栏位（递回）；阵列元素本身不删，下标不变。
 * 多人时这些预设空值每人都要占几十 token，省略即代表「无」
 */
function pruneEmptyFields(value) {
  if (Array.isArray(value)) return value.map(pruneEmptyFields);
  if (!value || typeof value !== 'object') return value;
  const out = {};
  for (const [key, raw] of Object.entries(value)) {
    const next = pruneEmptyFields(raw);
    const empty = next === null || next === undefined || next === ''
      || (Array.isArray(next) && next.length === 0)
      || (typeof next === 'object' && next !== null && !Array.isArray(next) && Object.keys(next).length === 0);
    if (empty && !KEEP_EMPTY_KEYS.has(key)) continue;
    out[key] = next;
  }
  return out;
}

/** 技能系统关闭时，技能、天赋与技能纪录一律不送（角色、胎儿、孩子都一样），资料本身保留 */
/**
 * 孩子纪录送提示词只留「一般人妈妈本来就知道的事」（白名单，顺序不动：工具用 childIndex 指孩子）。
 * 出生纪录只常驻一句白话（birthNote）；胎重比、孕期 log、胎儿记忆、天赋、父方细节这些
 * BioTracker 运行特有的内容只当注册材料（registry.js 的 source_child），系统用的编号一律不送
 */
const PROMPT_CHILD_FIELDS = Object.freeze([
  'name', 'gender', 'age', 'race', 'bloodline', 'derivedType', 'fathers', 'selectedFather', 'paternityClaims',
  'ovumFusion', 'provider', 'identicalGroup', 'tags', 'registeredAs',
]);
function projectChildForPrompt(child, owner) {
  if (!child || typeof child !== 'object') return child;
  const view = {};
  for (const key of PROMPT_CHILD_FIELDS) if (child[key] !== undefined) view[key] = child[key];
  const birthNote = describeBirthNote(child.birth);
  if (birthNote) view.birthNote = birthNote;
  const frail = describeFrailChild(child);
  if (frail) view.frail = frail;
  if (child.pouchCare?.holder) view.pouch = `在${child.pouchCare.holder}的育儿袋里`;
  // 蛋被暗中移走、蛋主还不知道的孩子：全知视角照送并注明，角色视角整笔拿掉（perspective.js）
  const secret = describeSecretMove(child.secrecy, owner);
  if (secret) view.secret = `蛋${secret}`;
  return view;
}

function stripSkillFields(view) {
  const profile = view?.profile;
  if (!profile || typeof profile !== 'object') return view;
  delete profile.skills;
  delete profile.talents;
  delete profile.skillHistory;
  delete profile.childSource;
  for (const fetus of (Array.isArray(profile.pregnant?.fetuses) ? profile.pregnant.fetuses : [])) {
    if (fetus && typeof fetus === 'object') delete fetus.talents;
  }
  for (const child of (Array.isArray(profile.children) ? profile.children : [])) {
    if (child && typeof child === 'object') delete child.talents;
  }
  return view;
}

// ---- 主线状态文字化（1.5.3）----
// 写剧情的模型看裸数字读不出轻重（宫压 40 是轻是重要看上限，上限又随孕程变），
// 主线这份把数值换成照各自上限判定的分级文字，用不到的数值直接拿掉；追踪模型那份照旧给数字（它要算增减）。
const tier = (ratio, steps) => steps.find(([limit]) => ratio < limit)?.[1] ?? steps[steps.length - 1][1];
const ratioOf = (value, cap) => Math.max(0, Number(value) || 0) / Math.max(1, Number(cap) || 1);
const VITALITY_TIERS = [[0.1, '虚脱'], [0.3, '筋疲力尽'], [0.55, '疲惫'], [0.8, '尚有精神'], [Infinity, '精力充沛']];
// 情压的初始值就是上限的一半（平常的状态），一半上下都算平稳
const STRESS_TIERS = [[0.25, '放松'], [0.6, '平稳'], [0.75, '紧绷'], [0.9, '焦虑不安'], [Infinity, '濒临崩溃']];
const LIBIDO_TIERS = [[0.15, '平静'], [0.4, '微有欲念'], [0.7, '情动'], [0.95, '欲火难耐'], [Infinity, '到了顶点']];
const PRESSURE_TIERS = [[0.15, '松弛'], [0.33, '偶尔发紧'], [0.5, '明显发紧'], [0.66, '紧绷发硬（宫压危机）'], [Infinity, '剧烈紧缩（宫压危机）']];
const CONTRACTION_TIERS = [[0.33, '宫缩轻'], [0.66, '宫缩规律有力'], [Infinity, '宫缩强烈']];
const LABOR_PRESSURE_STAGES = ['产兆前驱', '第一产程', '第二产程', '第三产程'];

function describeAmnion(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return undefined;
  if (num <= 0) return '已破';
  return num >= 70 ? '完好' : num >= 40 ? '变薄' : '很薄';
}

/**
 * 主线的胎儿份量（1.7.1 照 fetal_size.js 的尺）：只写份量感，不写公斤数与医学名词；
 * 真实分娩模式下巨大胎以上补一句可能卡住
 */
function describeFetalSize(weight, realistic = false) {
  const num = Number(weight);
  if (!Number.isFinite(num)) return undefined;
  const { tier, label } = getFetalSizeTier(num);
  if (!label) return '适中';
  return realistic && tier >= 2 ? `${label}（生产时可能卡住）` : label;
}

function describeAffinity(value) {
  const num = Number(value) || 0;
  return num >= 20 ? '亲近' : num >= 5 ? '略亲' : num > -5 ? '一般' : num > -20 ? '疏离' : '排斥';
}

function describeSpermAmount(value) {
  const num = Number(value) || 0;
  return num < 10 ? '残留少许' : num < 40 ? '一些' : num < 100 ? '不少' : '大量';
}

/** 合并的需求（泄意、食意）底下的两池：任一池忍着就算忍着 */
const NARRATIVE_NEED_CHILDREN = Object.freeze({ excretion: ['urine', 'stool'], hunger: ['food', 'thirst'] });

/**
 * 描写密度（1.6.2 叙事导演）：「沉浸」之外，日常需求已在镜头外处理，主线只看忍着的需求与到爆的需求
 * （分级字串可能带括号，例如「爆（尿意）」）。
 */
function filterNarrativeNeeds(levels, source, density) {
  if (density === 'immersive') return levels;
  return Object.fromEntries(Object.entries(levels).filter(([key, level]) => {
    const text = String(level || '');
    if (/(^|:)爆/.test(text)) return true;
    const children = NARRATIVE_NEED_CHILDREN[key] || [key];
    return children.some((child) => isNeedHeld(source, child));
  }));
}

// 只格式化主线副本；从原始年龄取日龄，避免当地岁数四舍五入后丢失新生儿的天数。
function narrativeAge(earthAge, calendar) {
  if (earthAge == null || !Number.isFinite(Number(earthAge))) return earthAge;
  const years = legalAge(earthAge, calendar);
  if (years >= 1) return years;
  const days = Math.floor(Number(earthAge) * EARTH_YEAR_DAYS + 1e-9);
  if (days < 1) return '刚出生';
  const months = Math.floor(toLocalYears(earthAge, calendar) * (calendar?.months?.length || 12) + 1e-9);
  return months ? `${months}个月` : `${days}天`;
}

/** 一位角色的主线状态：view 是送出的那份（会被改写），source 是原始档案（拿上限） */
function narrateProfileNumbers(view, source, density = 'balanced') {
  const base = view?.base;
  const raw = source?.base || {};
  const calendar = getActiveCalendar();
  if (Array.isArray(view.children)) {
    view.children = view.children.map((child, index) => child?.age == null ? child
      : { ...child, age: narrativeAge(source?.children?.[index]?.age ?? child.age, calendar) });
  }
  if (base) {
    if (base.age != null) base.age = narrativeAge(raw.age ?? base.age, calendar);
    const stage = String(raw.stage || base.stage || '');
    if (base.vitality !== undefined) base.vitality = tier(ratioOf(raw.vitality, getVitalityInitByLevel(raw.vitalityLevel)), VITALITY_TIERS);
    if (base.psyStress !== undefined) base.psyStress = tier(ratioOf(raw.psyStress, getPsyStressInitByLevel(raw.psyStressLevel) * 2), STRESS_TIERS);
    if (base.libido !== undefined) base.libido = tier(ratioOf(raw.libido, getLibidoCap(source)), LIBIDO_TIERS);
    if (base.uterinePressure !== undefined) {
      base.uterinePressure = tier(ratioOf(raw.uterinePressure, getUterinePressureCap(source)), LABOR_PRESSURE_STAGES.includes(stage) ? CONTRACTION_TIERS : PRESSURE_TIERS);
    }
    for (const key of ['eggQuality', 'cycleEggQuality', 'cycleLengthFactor', 'eggs', 'fertilizationDays', 'seasonCycle', 'vitalityLevel', 'psyStressLevel']) delete base[key];
    if (Array.isArray(base.sperms)) base.sperms = base.sperms.map((sperm) => (sperm && typeof sperm === 'object' && sperm.value !== undefined ? { ...sperm, value: describeSpermAmount(sperm.value) } : sperm));
  }
  if (view.metabolism && typeof view.metabolism === 'object') {
    // 两池数值只给追踪模型；主线看合并后的分级，主导的那一池已经写在括号里
    const levels = filterNarrativeNeeds(getNarrativeNeedLevels(source), source, density);
    view.metabolism = Object.fromEntries(Object.entries(levels).filter(([, level]) => level !== '无'));
    if (!Object.keys(view.metabolism).length) delete view.metabolism;
  }
  const pregnant = view.pregnant;
  if (pregnant && typeof pregnant === 'object') {
    delete pregnant.effectivePregnantDays;
    delete pregnant.pendingOffscreen; // 仅供追踪补写镜头外事件
    if (pregnant.amnionDurability !== undefined) pregnant.amnionDurability = describeAmnion(pregnant.amnionDurability);
    if (pregnant.bellySize !== undefined) pregnant.bellySize = describeBellySize(pregnant.bellySize);
    if (pregnant.pushFatigue !== undefined) {
      const fatigue = Number(pregnant.pushFatigue) || 0;
      pregnant.pushFatigue = fatigue >= 60 ? '力竭' : fatigue >= 30 ? '疲惫' : '还有余力';
    }
    if (Array.isArray(pregnant.fetuses)) {
      for (const fetus of pregnant.fetuses) {
        if (!fetus || typeof fetus !== 'object') continue;
        if (fetus.weight !== undefined) fetus.weight = describeFetalSize(fetus.weight, Boolean(source?.immune?.realisticLabor));
        // 大小已写进 weight；供养是成因，主线只写体感
        delete fetus.size;
        delete fetus.supply;
        if (fetus.affinity !== undefined) fetus.affinity = describeAffinity(fetus.affinity);
        if (fetus.amnionDurability !== undefined) fetus.amnionDurability = describeAmnion(fetus.amnionDurability);
        delete fetus.eggQuality;
        // 血统的录入来源不参与叙事。父方单一种族已写在 fatherRace，混血比例仍保留。
        delete fetus.bloodlineSource;
        delete fetus.fatherBloodlineSource;
        if (fetus.fatherRace && fetus.fatherBloodline?.[fetus.fatherRace] === 1
          && Object.keys(fetus.fatherBloodline).length === 1) delete fetus.fatherBloodline;
        if (fetus.conceivedAtDays === 0) delete fetus.conceivedAtDays;
        if (fetus.tendencyAngleText) delete fetus.tendencyAngle;
        if (!(Number(fetus.maternalDerivedTypeProgress) > 0)) delete fetus.maternalDerivedTypeProgress;
        else fetus.maternalDerivedTypeProgress = `${Math.round(Number(fetus.maternalDerivedTypeProgress) * 100)}%`;
      }
    }
  }
  return view;
}

/** 主线用：每位角色的数值换成文字（只动送出的那份，不碰存档） */
export function narrateStateNumbers(state, sourceCharacters = {}, density = 'balanced') {
  for (const [name, item] of Object.entries(state || {})) {
    const source = sourceCharacters?.[name]?.profile;
    if (item?.profile && source) narrateProfileNumbers(item.profile, source, density);
  }
  return state;
}

/** 追踪模型看两池的数值（1.5.4）：才判断得出该写小便还是大号、吃东西还是喝水 */
function poolView(metabolism = {}, parent) {
  const pools = parent === 'excretion' ? ['urine', 'stool'] : ['food', 'thirst'];
  return Object.fromEntries(pools.map((pool) => [pool, Math.round(Number(metabolism[pool]) || 0)]));
}

/** 胎父认定纪录只增不改，模型只需要最近几笔的时间与白描，来源与系统分钟数不外露 */
const PROMPT_PATERNITY_CLAIM_LIMIT = 3;
function trimPaternityClaims(view) {
  const profile = view?.profile;
  if (!profile || typeof profile !== 'object') return view;
  const holders = [
    ...(Array.isArray(profile.pregnant?.fetuses) ? profile.pregnant.fetuses : []),
    ...(Array.isArray(profile.children) ? profile.children : []),
  ];
  for (const holder of holders) {
    if (!holder || typeof holder !== 'object' || !Array.isArray(holder.paternityClaims)) continue;
    holder.paternityClaims = holder.paternityClaims.slice(-PROMPT_PATERNITY_CLAIM_LIMIT).map(({ time, content }) => ({ time, content }));
  }
  return view;
}

/** 身边的冷热与衣着条件（1.8.2）：只写客观事实，觉得冷热由模型照种族与个性写 */
function projectClimate(view, chatState, name, wardrobeOn) {
  delete view.envHeat;
  delete view.envHeatUntilMinute;
  const environment = describeEnvHeat(getEnvHeatInfo(chatState, name));
  if (environment) view.environment = environment;
  const { thermal, access } = describeOutfitClimate(chatState, name);
  if (thermal.highBellyHeat && view.pregnant) view.pregnant.bellyHeat = '孕腹明显产热';
  if (!wardrobeOn || !view.outfit || !thermal.known) return;
  view.outfit.climate = [
    `保暖${thermal.effectiveWarmth < 0.5 ? '很差' : thermal.effectiveWarmth < 2 ? '普通' : '足够'}`,
    thermal.drafty ? '衣料撑开或敞着，漏风' : '',
    `掀解${access.label}`,
    access.hardToVent ? '天热时不易临时解扣散热' : '',
  ].filter(Boolean).join('，');
}

function buildTrackerStateView(existingState, settings = null, minutesPassed = 0, reproductiveSettings = null, guardingSireOf = () => '', swordOf = () => '', forMainFlow = false, insertedFirstOf = () => undefined, chatState = { characters: existingState }) {
  const characterCount = Object.keys(existingState || {}).length;
  const diaryLimit = getDiaryRecentLimit(settings, characterCount);
  const wardrobeOn = isWardrobeSystemEnabled(settings);
  const skillOn = isSkillSystemEnabled(settings);
  const pouchReady = hasPouchCarer(existingState, chatState.sires);
  return Object.fromEntries(
    Object.entries(existingState).map(([name, item]) => {
      const view = item?.profile?.base?.isHere === false
        ? buildOffscreenCharacterState(item, diaryLimit, wardrobeOn, forMainFlow, minutesPassed)
        : buildPromptFacingCharacterState(item, diaryLimit, wardrobeOn, minutesPassed, reproductiveSettings, guardingSireOf, forMainFlow, getPersonKind(chatState, name) || 'egg');
      // 待孵蛋：追踪模型要编号才能指名；母体在镜头外也送，蛋可能正由在场的人孵
      const eggs = forMainFlow ? [] : listTrackedEggs(item?.profile);
      if (eggs.length) {
        view.profile.hatchingEggList = eggs.map((egg) => ({ id: egg.id, race: [...new Set(egg.members.map((member) => member.race))].join('、'),
          care: describeEggCare(egg, name, chatState.nests),
          ...(getEggCare(egg).nestId ? { nestId: getEggCare(egg).nestId } : {}),
          ...(egg.shellIntegrity < 1 ? { shell: `${Math.round(egg.shellIntegrity * 100)}%` } : {}),
          ...(describeSecretMove(egg.secrecy, name) ? { secret: describeSecretMove(egg.secrecy, name) } : {}),
          ...(egg.breach ? { rescue: listRescueStates(egg, minutesPassed) } : { daysLeft: Math.ceil(getEggRemainingDays(egg, minutesPassed)), ...(egg.pretermDays > 0 ? { pretermExtraDays: egg.pretermDays } : {}) }),
          ...(describeEggOutlook(egg, minutesPassed) ? { risk: describeEggOutlook(egg, minutesPassed) } : {}) }));
      }
      // 可托付的幼体：编号给 bsTransferEgg 的 childIds 用；holder 是现在由谁放在袋里
      const young = forMainFlow ? [] : listTransferableChildren(item?.profile, minutesPassed, pouchReady);
      if (young.length) {
        view.profile.pouchChildList = young.map((child) => ({ id: child.id, ...(child.name ? { name: child.name } : {}), gender: child.gender, race: child.race,
          ageDays: Math.floor(describePouchProgress(child.pouchCare, minutesPassed).passed), holder: child.pouchCare.holder || '不在袋里', daysLeft: Math.ceil(describePouchProgress(child.pouchCare, minutesPassed).left) }));
      }
      if (view?.profile?.hatchingEggs) view.profile.hatchingEggs = summarizeHatchingEggs(item?.profile?.hatchingEggs, name, chatState.nests);
      if (view?.profile && view.offscreen !== true) projectClimate(view.profile, chatState, name, wardrobeOn);
      // 袋里的蛋照实际由谁带着，不看是谁生的
      if (view?.profile?.base && view.offscreen !== true) {
        const inPouch = summarizePouchedYoung(existingState, name, minutesPassed);
        const pouchView = getPouchView(item?.profile?.base, countPouchedEggs(existingState, name), inPouch);
        const pouch = describePouch(pouchView && { ...pouchView, names: inPouch?.names });
        if (pouch) view.profile.base.pouch = pouch;
      }
      if (!diaryLimit && view?.profile?.notify) view.profile.notify = withoutDiaryReminder(view.profile.notify);
      // 双身份的授精动量提示（1.8.3）：只给追踪模型参考，引擎不乘
      const hint = !forMainFlow && view?.profile?.base && view.offscreen !== true ? getSireQualityState(chatState, name, { minutesPassed })?.amountHint : '';
      if (hint) view.profile.base.amountHint = hint;
      // 扶她、孕夫自己的剑（1.6.0）：大小与外形，同名精方档案才有
      const sword = item?.profile?.base?.isHere === false ? '' : swordOf(name);
      if (sword && view?.profile?.base) view.profile.base.sword = sword;
      // 生殖器细节关着（1.6.0）：外口、外观、内壁与肛门那一格都不送；储精囊是生殖功能、不是外观，照送（1.6.4）
      if (settings?.genitalDetail !== true && view?.profile?.base) {
        for (const key of ['outletLayout', 'outletLook', 'canalTexture', 'analPenetration', 'penetrationChannel', 'analSemen', 'penetrationLocked']) delete view.profile.base[key];
      }
      // 肛门初次与插入方的初次（1.8.1）：转成文字另组一份，不改档案
      if (view?.profile?.experience) {
        const { analVirginity, ...experience } = view.profile.experience;
        const hasAnus = settings?.genitalDetail === true && !ANAL_BIRTH_CANAL_LAYOUTS.has(getCharacterOutletLayout(item?.profile?.base || {}));
        const inserted = insertedFirstOf(name);
        view.profile = { ...view.profile, experience: {
          ...experience,
          ...(hasAnus && analVirginity !== undefined ? { analVirginity: describeFirstPartner(analVirginity) } : {}),
          ...(inserted !== undefined ? { swordVirginity: describeFirstPartner(inserted) } : {}),
        } };
      }
      return [name, pruneEmptyFields(trimPaternityClaims(skillOn ? view : stripSkillFields(view)))];
    }),
  );
}

/** 在场纯精方与卵方共用的那些状态（1.8.3）：同一套投影，只挑他有的；不在场的维持摘要 */
const SIRE_BASE_FIELDS = Object.freeze(['figure', 'bodyGrowth', 'vitality', 'vitalityLevelText', 'psyStress', 'psyStressLevelText', 'libido', 'selfCareLevel']);
const SIRE_PROFILE_FIELDS = Object.freeze(['metabolism', 'immune', 'psychology', 'cognitionRecords', 'cognitionEarlier', 'diary', 'wardrobe', 'outfit', 'notify']);
function addSirePersonStates(entries, chatState, settings, forMainFlow) {
  const minutesPassed = Number(chatState.minutesPassed) || 0;
  const diaryLimit = getDiaryRecentLimit(settings, Object.keys(chatState.characters || {}).length + entries.length);
  const wardrobeOn = isWardrobeSystemEnabled(settings);
  const density = normalizeNarrativeDensity(settings?.narrativeDensity);
  return entries.map((entry) => {
    const record = entry.isHere ? getSireRecord(chatState, entry.name) : null;
    if (!record) return entry;
    const source = buildSireCharacter(entry.name, record);
    const { profile } = buildPromptFacingCharacterState(source, diaryLimit, wardrobeOn, minutesPassed, chatState.reproductiveSettings, () => '', forMainFlow, 'sire');
    if (forMainFlow) narrateProfileNumbers(profile, source.profile, density);
    projectClimate(profile, chatState, entry.name, wardrobeOn);
    if (!diaryLimit && profile.notify) profile.notify = withoutDiaryReminder(profile.notify);
    const pickFields = (from, keys) => Object.fromEntries(keys.filter((key) => from?.[key] !== undefined).map((key) => [key, from[key]]));
    const amountHint = forMainFlow ? '' : getSireQualityState(chatState, entry.name, { minutesPassed })?.amountHint;
    return { ...entry, ...pruneEmptyFields({ ...pickFields(profile.base, SIRE_BASE_FIELDS), ...pickFields(profile, SIRE_PROFILE_FIELDS), ...(amountHint ? { amountHint } : {}) }) };
  });
}

function parseTrackerWorldbookExcludeNames(settings) {
  return new Set(
    String(settings?.trackerWorldbookExcludeNames || '')
      .split(/\r?\n+/)
      .map((item) => item.trim())
      .filter(Boolean),
  );
}

function parseTrackerWorldbookIncludeNames(settings) {
  return new Set(
    String(settings?.trackerWorldbookIncludeNames || '')
      .split(/\r?\n+/)
      .map((item) => item.trim())
      .filter(Boolean),
  );
}

function parseTrackerGlobalWorldbookExcludeNames(settings) {
  return new Set(
    String(settings?.trackerGlobalWorldbookExcludeNames || '')
      .split(/\r?\n+/)
      .map((item) => item.trim())
      .filter(Boolean),
  );
}

function parseTrackerGlobalWorldbookIncludeNames(settings) {
  return new Set(
    String(settings?.trackerGlobalWorldbookIncludeNames || '')
      .split(/\r?\n+/)
      .map((item) => item.trim())
      .filter(Boolean),
  );
}

function formatGlobalWorldbookSelectionName(bookName, entryName) {
  return `${String(bookName || '').trim()} :: ${String(entryName || '').trim()}`;
}

function filterTrackerWorldbookEntries(value, excludedNames, settings = null, recentMessages = [], options = {}) {
  if (!value || typeof value !== 'object') return null;
  const mode = normalizeWorldbookMode(settings?.trackerWorldbookMode);
  const globalBookName = String(options.globalBookName || '').trim();
  // characterScopeLists：附加知识书带书名前缀，但白名单仍走角色侧名单
  const includedNames = globalBookName && options.characterScopeLists !== true
    ? parseTrackerGlobalWorldbookIncludeNames(settings)
    : parseTrackerWorldbookIncludeNames(settings);
  const normalizeEntryName = (entry) => getWorldbookEntryDisplayName(entry);

  const keepEntry = (entry) => {
    const name = normalizeEntryName(entry);
    const selectionName = globalBookName ? formatGlobalWorldbookSelectionName(globalBookName, name) : name;
    if (mode === 'allowlist_all') return Boolean(name) && worldbookSelectionMatches(includedNames, selectionName, name);
    if (entry?.enabled === false || entry?.disable === true) return false;
    if (name && worldbookSelectionMatches(excludedNames, selectionName, name)) return false;
    const activationMode = getWorldbookEntryActivationMode(entry);
    if (activationMode === 'always' || activationMode === 'constant') return true;
    if (activationMode === 'keyword' || activationMode === 'selective') return worldbookEntryKeywordsMatch(entry, recentMessages);
    return false;
  };

  return projectWorldbook(value, keepEntry);
}

async function getFilteredGlobalWorldbooks(ctx, settings, recentMessages = []) {
  const boundName = String(getCharacterWorldBookName(ctx) || await getCharacterWorldBookNameViaSTscript() || '').trim();
  try {
    const names = (await getActiveGlobalWorldBookNames()).filter((name) => name !== boundName);
    const excludedNames = parseTrackerGlobalWorldbookExcludeNames(settings);
    const books = await Promise.all(names.map(async (name) => {
      try {
        const worldBook = await loadGlobalWorldBook(ctx, name);
        return filterTrackerWorldbookEntries(worldBook || null, excludedNames, settings, recentMessages, { globalBookName: name });
      } catch (error) {
        console.warn(`[BS BioTracker] load global worldbook "${name}" for tracker failed`, error);
        return null;
      }
    }));
    return books.filter((book) => book && ((Array.isArray(book.entries) && book.entries.length > 0) || (book.entries && typeof book.entries === 'object' && Object.keys(book.entries).length > 0)));
  } catch (error) {
    console.warn('[BS BioTracker] load active global worldbooks for tracker failed', error);
    return [];
  }
}

// 附加知识书走角色侧排除名单，条目以「书名 :: 条目名」参与匹配
async function getCharacterAdditionalWorldbooksForTracker(ctx, settings, recentMessages = []) {
  const excludedNames = parseTrackerWorldbookExcludeNames(settings);
  return loadCharacterAdditionalWorldBooks(ctx, {
    recentMessages,
    filterBook: (worldBook, bookName, messages) => filterTrackerWorldbookEntries(
      worldBook,
      excludedNames,
      settings,
      messages,
      { globalBookName: bookName, characterScopeLists: true },
    ),
  });
}

function mergeTrackerWorldbookLists(...lists) {
  const seen = new Set();
  const merged = [];
  for (const list of lists) {
    for (const book of Array.isArray(list) ? list : []) {
      if (!book || typeof book !== 'object') continue;
      const key = String(book.name || '').trim();
      if (key && seen.has(key)) continue;
      if (key) seen.add(key);
      merged.push(book);
    }
  }
  return merged;
}

export function getMainflowContextSnapshot(ctx) {
  const snapshot = globalThis[MAINFLOW_CONTEXT_SNAPSHOT_KEY];
  if (!snapshot || typeof snapshot !== 'object') return null;
  // 快照必须绑定当前聊天：无绑定（旧格式）或绑定不一致的快照一律视为失效
  const snapshotChatKey = String(snapshot.chatKey || '');
  if (!snapshotChatKey || snapshotChatKey !== getChatKey(ctx)) return null;
  const messages = Array.isArray(snapshot.messages)
    ? snapshot.messages
      .filter((message) => message && typeof message === 'object' && String(message.content || '').trim())
      .map((message) => ({
        role: String(message.role || 'user'),
        content: String(message.content || ''),
        name: message.name ? String(message.name) : undefined,
      }))
    : [];
  if (messages.length === 0) return null;
  return {
    source: String(snapshot.source || 'st_request'),
    capturedAt: Number(snapshot.capturedAt || 0) || null,
    model: snapshot.model ? String(snapshot.model) : '',
    messages,
  };
}

/**
 * 快照是「产生这则回复的那次请求」，保留了主流各扩充处理后的样子，但有两个缺口：
 * 回复里才触发的条目不在里面、排除名单管不到。用宿主试算这一刻的世界书补上：
 * 被排除条目的原文从快照删掉，快照里没有的纯文字新触发条目另外附上。
 */
async function repairMainflowSnapshotWorldInfo(ctx, settings, payload) {
  const resolved = await resolveHostWorldInfo(ctx, settings, { collectEntries: true });
  if (!resolved) return;
  const { snapshot, stripped, unmatched } = stripExcludedFromSnapshot(ctx, payload.mainflow_context_snapshot, resolved.removedEntries);
  if (snapshot.messages.length > 0) payload.mainflow_context_snapshot = snapshot;
  if (unmatched.length > 0) {
    console.warn(`[BS BioTracker] 这些被排除的条目含模板语法，主流渲染后无法从快照中辨认删除：${unmatched.join('、')}`);
  }
  const missing = findWorldInfoMissingFromSnapshot(ctx, payload.mainflow_context_snapshot, resolved);
  if (missing.length > 0) payload.mainflow_new_worldinfo = missing.map(({ name, content }) => ({ name, content }));
  if (stripped.length > 0 || missing.length > 0) {
    console.debug('[BS BioTracker] mainflow snapshot world info repaired', { stripped, added: missing.map((item) => item.name) });
  }
}

/**
 * 剧情正在验孕时，才把在场的人各自会看到的结果给主线。
 * 角色视角只给被点名的（或唯一在场的），免得顺带透露别人的怀孕。
 */
function projectSelfTests(ctx, characters, key, perspective) {
  if (key === 'none') return {};
  const text = (Array.isArray(ctx?.chat) ? ctx.chat : []).filter((message) => message && !message.is_system).slice(-2).map((message) => String(message.mes || '')).join('\n');
  if (!mentionsSelfTest(text)) return {};
  const detail = perspective !== 'character';
  const present = Object.entries(characters).filter(([, item]) => item?.profile?.base?.isHere !== false && item?.profile?.base);
  const shown = detail || present.length === 1 ? present : present.filter(([name]) => text.includes(name));
  const results = Object.fromEntries(shown.map(([name, { profile }]) => [name, getSelfTestResult(profile, key, { detail, implantDay: getImplantationGestation(profile).days })]));
  return Object.keys(results).length ? { self_test_results: results } : {};
}

export function buildTrackerPayload(ctx, settings, reason = 'manual', endIndexExclusive = null, settledBefore = null) {
  settings = syncCardSettings(ctx, settings);
  const currentCharacter = getCharacterCard(ctx);
  const chatState = getChatState(ctx, settings);
  const existingState = chatState.characters || {};
  const recentMessages = buildRecentMessages(ctx, settings, endIndexExclusive, settledBefore);
  const useMainflowMode = normalizeWorldbookMode(settings?.trackerWorldbookMode) === 'mainflow';
  let mainflowContextSnapshot = useMainflowMode ? getMainflowContextSnapshot(ctx) : null;
  if (mainflowContextSnapshot && settings?.useStPresetForAsync) {
    mainflowContextSnapshot = {
      ...mainflowContextSnapshot,
      messages: mainflowContextSnapshot.messages.filter((m) => m.role !== 'system'),
    };
    if (mainflowContextSnapshot.messages.length === 0) mainflowContextSnapshot = null;
  }
  const filteredWorldBook = filterTrackerWorldbookEntries(
    currentCharacter.worldBook || null,
    parseTrackerWorldbookExcludeNames(settings),
    settings,
    recentMessages,
  );
  const payloadWorldBook = mainflowContextSnapshot ? null : filteredWorldBook;
  const diaryEnabled = getDiaryRecentLimit(settings, Object.keys(existingState || {}).length) > 0;
  const moodEnabled = hasMoodEnabled(chatState);
  const forMainFlow = reason === 'mainflow';
  const minutes = Number(chatState.minutesPassed) || 0;
  const stateView = localizeStateAges(buildTrackerStateView(
    existingState, settings, minutes, chatState.reproductiveSettings,
    fetus => getGuardingSire(chatState, fetus),
    name => {
      const sire = getSireRecord(chatState, name);
      return sire ? describeSireSword(sire, minutes, existingState[name]?.profile?.base?.race || '人类', { detail: settings?.genitalDetail === true }) : '';
    },
    forMainFlow,
    name => getSireRecord(chatState, name)?.virginity,
    chatState,
  ), getActiveCalendar(), minutes);
  // 栏位顺序就是送出的顺序（1.5.4）：服务商的提示快取只认「从开头起完全相同」的那一段，
  // 所以同一个聊天里不变的放前面（工具定义、设定、角色卡），每轮会变的放最后（状态、今天、最近对话）
  const { description: _cardDescription, worldBook: _cardWorldBook, ...cardRest } = currentCharacter;
  const perspective = normalizeNarrativePerspective(settings?.narrativePerspective);
  const cues = forMainFlow ? projectNarrativeCues(chatState, perspective) : [];
  const payload = {
    [TRACKER_SCOPE]: forMainFlow ? null : describeTrackerScope(existingState),
    chat_id: getChatSignatureKey(ctx),
    // ── 同一个聊天里不变 ──
    available_tools: getTrackerToolDefinitions(settings, existingState, chatState),
    diary_enabled: diaryEnabled,
    race_catalog_selection: settings?.raceCatalogSelection || null,
    realistic_world: isRealisticWorld(settings),
    disabled_special_tools: getDisabledSpecialToolNames(settings),
    // 药物名录（1.5.3）：只送名称与说明；名录外的药 bsReproductiveIntervention 会拒绝
    ...(() => {
      const allowed = getAllowedReproEffects(settings);
      const drugs = getActiveDrugCatalog().filter((drug) => drug.effects.every((entry) => allowed.includes(entry.effect)));
      if (!drugs.length) return {};
      return {
        drug_catalog: drugs.map((drug) => ({ name: drug.name, description: [drug.description, describeDrugReliability(drug)].filter(Boolean).join(' 药效：') })),
        // 卡片或使用者自订的名录：主线也送药名，剧情才会用到这个世界的药
        ...(hasCustomDrugCatalog() ? { drug_catalog_custom: true } : {}),
      };
    })(),
    ...(settings?.timeFlowEnabled === false ? { time_frozen: true } : {}),
    world_baseline_prompt: String(settings?.worldBaselinePrompt || '').trim(),
    // 叙事导演（1.6.2）：主线用的描写密度与这一楼的生理提示（上一轮追踪结束时算好）
    ...(forMainFlow ? {
      narrative_density: normalizeNarrativeDensity(settings?.narrativeDensity),
      visible_pregnancy_physiology: visiblePregnancyPhysiology(existingState, stateView),
      narrative_perspective: perspective,
      ...(cues.length ? { narrative_cues: cues } : {}),
    } : {}),
    contraception_levels: contraceptionLevels(settings?.reproductiveSettings, getActiveDrugCatalog()),
    self_test: getSelfTestKey(settings?.reproductiveSettings?.selfTestLevel ?? -1),
    ...(moodEnabled ? { breeding_psychology_enabled: true } : {}),
    wardrobe_enabled: isWardrobeSystemEnabled(settings),
    skill_enabled: isSkillSystemEnabled(settings),
    ...(isSkillSystemEnabled(settings) ? {
      skill_baseline_prompt: String(chatState.skillBaselinePrompt || '').trim(),
      skill_catalog: Array.isArray(chatState.skillCatalog) ? chatState.skillCatalog : [],
    } : {}),
    // 对话历法本身（1.5.4 拆开）：今天是哪天放在最后的 calendar_today
    ...(getActiveCalendar() ? { calendar_rules: describeCalendarStructure(getActiveCalendar()) } : {}),
    // 角色卡：描述与世界书只送一份（以前 current_character 里还夹着同样的两份）
    current_character: cardRest,
    character_description: currentCharacter.description || '',
    character_worldbook_name: getCharacterWorldBookName(ctx) || null,
    // ── 跟着关键字变（世界书按最近对话筛条目）；附加书与全局书稍后才填，先占好位置 ──
    character_worldbook: payloadWorldBook,
    character_additional_worldbook_names: [],
    global_worldbooks: [],
    // ── 每轮都变 ──
    reason,
    mainflow_context_snapshot: mainflowContextSnapshot,
    tracked_females: getRegisteredTargetNames(ctx, settings, chatState),
    // 伴侣知情（1.7.6）：一笔只管「这位伴侣知不知道这位的怀孕」，共用配偶时各记各的；抽值与反应不送。
    // 追踪模型用来补纪录；全知旁白只拿知情那一项，当作谁知道谁的范围
    // 1.7.6 只送两人都在场、剧情明写过的；没写过的不列
    ...(() => { const rows = listPregnancyCompanions(chatState); const companions = forMainFlow ? rows.filter((row) => row.knows !== undefined).map(({ pregnant, partner, knows }) => ({ female: pregnant, partner, knows })) : rows; return companions.length ? { pregnancy_companions: companions } : {}; })(),
    ...(() => { const views = listPregnancyViews(chatState, !forMainFlow ? 'tracker' : perspective); return views.length ? { pregnancy_views: views } : {}; })(),
    priority_character_names: getPriorityCharacterNames(ctx, settings, chatState),
    registered_sires: localizeSireAges(addSirePersonStates(buildSirePromptEntries(chatState, {
      genitalDetail: settings?.genitalDetail === true,
      recentText: recentMessages.map((message) => message.text).join('\n'),
      guide: settings?.registryDescriptionGuides?.sireDescription ?? DEFAULT_REGISTRY_DESCRIPTION_GUIDES.sireDescription,
    }), chatState, settings, forMainFlow), getActiveCalendar(), forMainFlow),
    existing_state: forMainFlow
      ? narrateStateNumbers(stateView, existingState, normalizeNarrativeDensity(settings?.narrativeDensity))
      : stateView,
    // 主线用：今天＋历法本身（主线提示词不在这里拼快取顺序）
    ...(getActiveCalendar() ? { calendar_note: describeCalendarForPrompt(getActiveCalendar(), Number(chatState.minutesPassed) || 0), calendar_today: describeCalendarToday(getActiveCalendar(), Number(chatState.minutesPassed) || 0) } : {}),
    recent_operation_results: (chatState.lastOperationLogs || []).filter((log) => (['bsAddSperm', 'bsAbortion'].includes(log.name) || (log.name === 'bsReproductiveIntervention' && String(log.message || '').includes('事后避孕'))) && Object.entries(existingState).some(([name, item]) => name === String(log.arguments?.female || '').trim() && item.profile?.base?.isHere !== false)).map(({ name, applied, message, arguments: args }) => ({ name, female: String(args?.female || '').trim(), applied, message })),
    recent_messages: recentMessages,
    ...(forMainFlow ? projectSelfTests(ctx, existingState, getSelfTestKey(settings?.reproductiveSettings?.selfTestLevel ?? -1), perspective) : {}),
  };
  return forMainFlow && perspective === 'character' ? projectCharacterPayload(payload, chatState, { listSymptomTexts: listPerceivedSymptoms }) : payload;
}

/** 角色视角：她身上感觉得到的症状原文；是哪一种怀孕反应不写 */
function listPerceivedSymptoms(profile) {
  const symptoms = getPromptFacingMetabolismSymptoms(profile?.pregnant || {}, profile?.symptomFlavors, { metabolismImmune: profile?.immune?.metabolism === true, somaticBandPool: profile?.somaticBandPool }).symptoms;
  return Array.isArray(symptoms) ? symptoms : [];
}

export function buildMainFlowPrompt(ctx, settings) {
  const chatState = getChatState(ctx, settings);
  reconcileChatStateSnapshots(ctx, chatState, settings);
  return buildMainFlowStatePrompt(buildTrackerPayload(ctx, settings, 'mainflow'));
}

/** 本楼生理提示（1.6.2）：单独注入在最近一则讯息之前；状态照旧由 buildMainFlowPrompt 注入在较深处 */
export function buildMainFlowCuePrompt(ctx, settings) {
  const chatState = getChatState(ctx, settings);
  reconcileChatStateSnapshots(ctx, chatState, settings);
  // 导演提示存的是全知文字；每次送出时才照当下的视角、在场与认知过滤，不重跑导演
  const perspective = normalizeNarrativePerspective(settings?.narrativePerspective);
  return buildMainFlowCueBlock(projectNarrativeCues(chatState, perspective), normalizeNarrativeStyle(settings?.narrativeStyle), { perspective, offscreenNames: listAbsentNames(chatState) });
}

/** 有些模型不包 arguments，把参数直接写在 name 旁边：其余栏位就是参数 */
function readFlatArguments(call) {
  const { name, tool_name, tool, operation, id, type, function: _function, ...rest } = call;
  return rest;
}

export function normalizeTrackerCall(call) {
  if (!call || typeof call !== 'object') return call;
  const functionCall = call.function && typeof call.function === 'object' ? call.function : null;
  return {
    ...call,
    name: String(call.name || call.tool_name || call.tool || call.operation || functionCall?.name || '').trim(),
    arguments: call.arguments ?? call.args ?? call.parameters ?? call.params ?? functionCall?.arguments ?? readFlatArguments(call),
  };
}

function getTrackerToolCalls(result) {
  const candidates = [
    result?.tool_calls,
    result?.toolCalls,
    result?.calls,
    result?.operations,
    result?.actions,
    result?.data?.tool_calls,
    result?.data?.toolCalls,
    result?.data?.operations,
  ];
  const calls = candidates.find((value) => Array.isArray(value));
  return Array.isArray(calls) ? calls.map(normalizeTrackerCall) : [];
}

function getCharacterChecks(result) {
  const candidates = [
    result?.character_checks,
    result?.characterChecks,
    result?.checks,
    result?.data?.character_checks,
    result?.data?.characterChecks,
  ];
  const checks = candidates.find((value) => Array.isArray(value));
  if (!Array.isArray(checks)) return [];
  return checks.map((check) => ({
    female: String(check?.female || check?.name || '').trim(),
    status: String(check?.status || check?.result || '').trim(),
  })).filter((check) => check.female);
}

function buildCharacterCheckCoverage(expectedNames, checks) {
  const expected = [...new Set((Array.isArray(expectedNames) ? expectedNames : []).map((name) => String(name || '').trim()).filter(Boolean))];
  const checked = [...new Set((Array.isArray(checks) ? checks : []).map((check) => String(check?.female || '').trim()).filter(Boolean))];
  return {
    expected,
    checked,
    missing: expected.filter((name) => !checked.includes(name)),
  };
}

function normalizeTrackerResult(result) {
  if (!result || typeof result !== 'object') {
    throw new Error('Tracker response must be a JSON object.');
  }
  return {
    ...result,
    tool_calls: getTrackerToolCalls(result),
    character_checks: getCharacterChecks(result),
  };
}

/**
 * 用 lastProcessedSignature 定位「上次处理到哪一楼」。
 * 快照因为删楼／改写而失效时，仍能靠它找到续跑点，不必从第 0 楼重来。
 */
function findProcessedResumeCount(ctx, chatState, chatLength) {
  const processed = String(chatState?.lastProcessedSignature || '');
  if (!processed) return null;
  for (let count = chatLength; count >= 1; count -= 1) {
    if (buildSignature(ctx, count) === processed) return count;
  }
  return null;
}

/** 最近一次实际分析（非 skip 记帐）的快照所涵盖的楼层数；找不到时回 0，等同全部视为新内容 */
function getLastAnalyzedMessageCount(chatState, upTo) {
  let best = 0;
  for (const snapshot of Array.isArray(chatState?.snapshots) ? chatState.snapshots : []) {
    const count = Number.isInteger(snapshot?.messageCount) ? snapshot.messageCount : 0;
    if (count <= upTo && count > best && String(snapshot?.reason || '') !== 'skip') best = count;
  }
  return best;
}

function reconcileChatStateSnapshots(ctx, chatState, settings) {
  const matchedSnapshot = getLatestMatchingSnapshot(ctx, chatState);
  if (matchedSnapshot) {
    restoreChatStateFromSnapshot(chatState, matchedSnapshot);
    return { nextMessageIndex: matchedSnapshot.messageCount };
  }
  // 没有可用快照时绝不从第 0 楼重跑整个聊天：每一楼都是一次 LLM 请求，
  // 长对话可以跑上几十分钟看起来完全卡死；而且缺少基准可回滚，
  // 从头重放等于把历史变化重复叠加到当前状态上。
  // 回放上限取 contextSize——payload 本来就只带这么多条，更早的楼没有对应上下文可分析。
  const chatLength = getHostChat(ctx).length;
  const budget = Math.max(1, Math.floor(Number(settings?.contextSize) || DEFAULT_SETTINGS.contextSize));
  const floorIndex = Math.max(0, chatLength - budget);
  const resumeCount = findProcessedResumeCount(ctx, chatState, chatLength);
  if (resumeCount !== null) return { nextMessageIndex: Math.max(resumeCount, floorIndex) };
  return { nextMessageIndex: floorIndex };
}

/** 已经含有这一楼分析结果的快照：追踪本身，以及在它之上重锚的 */
// tracker_pending_psychology 只有 1.8.3 以前的快照会有
const ANALYZED_SNAPSHOT_REASONS = Object.freeze(['tracker_pending_psychology', ...REPLACEMENT_ANCHOR_REASONS]);

function isAnalyzedFloorSnapshot(snapshot, count) {
  return Number(snapshot?.messageCount) === count && ANALYZED_SNAPSHOT_REASONS.includes(String(snapshot?.reason || ''));
}

/**
 * 手动重跑尾楼的基准：这一楼第一次分析之前，最近的那份快照。
 * 上一楼不一定有快照（关掉自动追踪、每隔几楼才追踪一次），所以往更早的找；
 * 这一楼分析前另有注册或手动修改的，用改过之后的那份，才不会把它们一起退掉。
 */
function findManualReplayBase(ctx, chatState, count) {
  const snapshots = Array.isArray(chatState?.snapshots) ? chatState.snapshots : [];
  let baseIndex = -1;
  for (let index = snapshots.length - 1; index >= 0; index -= 1) {
    const floor = Number(snapshots[index]?.messageCount) || 0;
    if (floor < count && isSnapshotBoundaryIntact(ctx, snapshots[index], floor)) {
      baseIndex = index;
      break;
    }
  }
  for (let index = baseIndex + 1; index < snapshots.length; index += 1) {
    if (Number(snapshots[index]?.messageCount) !== count || isAnalyzedFloorSnapshot(snapshots[index], count)) break;
    baseIndex = index;
  }
  return snapshots[baseIndex] || null;
}

/**
 * 这一楼分析过之后才注册的角色与精方：退回分析前的基准时那时还没有他们，要另外带过去。
 * 取注册后、下一次分析前的状态，重复分析才不会叠加；注册后又注销的、由追踪模型变出来的（性别转变）都不带。
 */
function collectLateRegistrations(chatState, baseSnapshot, count) {
  const snapshots = chatState.snapshots;
  const baseIndex = snapshots.indexOf(baseSnapshot);
  const late = { characters: {}, sires: {}, skillCatalog: [] };
  if (!snapshots.slice(baseIndex + 1).some((item) => Number(item?.messageCount) === count && !isAnalyzedFloorSnapshot(item, count))) return late;
  const base = getSnapshotRoster(chatState, baseIndex);
  const settled = { characters: new Set(Object.keys(base.characters)), sires: new Set(Object.keys(base.sires)) };
  for (let index = baseIndex + 1; index < snapshots.length; index += 1) {
    if (Number(snapshots[index]?.messageCount) !== count) continue;
    const analyzed = isAnalyzedFloorSnapshot(snapshots[index], count);
    const roster = getSnapshotRoster(chatState, index);
    for (const kind of ['characters', 'sires']) {
      // 分析过后才出现在快照里的，或已经被下一次分析结算过的，到此为止
      if (analyzed) Object.keys(roster[kind]).forEach((name) => settled[kind].add(name));
      for (const [name, value] of Object.entries(roster[kind])) {
        if (settled[kind].has(name) || !Object.prototype.hasOwnProperty.call(chatState[kind] || {}, name)) continue;
        late[kind][name] = value;
        if (kind !== 'characters') continue;
        const skillIds = new Set((Array.isArray(value.profile?.skills) ? value.profile.skills : []).map((skill) => Number(skill?.skillId)));
        late.skillCatalog.push(...roster.skillCatalog.filter((definition) => skillIds.has(definition.id)));
      }
    }
  }
  return late;
}

function prepareManualReplay(ctx, chatState, chatLength) {
  if (chatLength <= 0) {
    return { nextMessageIndex: 0 };
  }
  const nextMessageIndex = chatLength - 1;
  const baseSnapshot = findManualReplayBase(ctx, chatState, chatLength);
  if (baseSnapshot) {
    const late = collectLateRegistrations(chatState, baseSnapshot, chatLength);
    restoreChatStateFromSnapshot(chatState, baseSnapshot);
    Object.assign(chatState.characters, late.characters);
    Object.assign(chatState.sires, late.sires);
    chatState.skillCatalog = normalizeSkillCatalog([...(chatState.skillCatalog || []), ...late.skillCatalog]);
    chatState.nextSkillId = normalizeNextSkillId(chatState.skillCatalog, chatState.nextSkillId);
    return { nextMessageIndex };
  }
  // 没有基准可退：这一楼没分析过就照目前状态分析；分析过的再跑一次会把同一楼叠加上去，不能跑
  const processed = String(chatState?.lastProcessedSignature || '');
  const alreadyAnalyzed = (processed && processed === buildSignature(ctx, chatLength))
    || (chatState?.snapshots || []).some((snapshot) => isAnalyzedFloorSnapshot(snapshot, chatLength));
  return { nextMessageIndex, missingBase: Boolean(alreadyAnalyzed) };
}

/**
 * 同一楼重复分析时只留第一份与最新一份追踪快照，免得一再重跑把分析前的基准挤出保留份数。
 * 第一份要留着：它标出「这一楼从哪里开始分析过」。正文不同的（其他 swipe）与手动修改的都不动。
 */
function dropSupersededFloorSnapshots(ctx, chatState, count) {
  const first = (chatState.snapshots || []).findIndex((snapshot) => isAnalyzedFloorSnapshot(snapshot, count));
  if (first < 0) return;
  removeChatStateSnapshots(chatState, (snapshot, index) => index > first
    && isAnalyzedFloorSnapshot(snapshot, count)
    && isSnapshotBoundaryIntact(ctx, snapshot, count));
}

/**
 * 自动追踪这一轮处理到哪里（不含）。开了「最新一楼不追踪」（1.6.4）就停在最后一条 AI 回复之前：
 * 最新一楼还可能重 roll、被铅笔或自动修文改掉，等下一条 AI 回复出来才算定案（同数据库插件的「最新层不填表」）。
 * 它后面的使用者楼层也一起等。手动分析不经过这里，照样分析到最新一楼。
 */
export function getAutoTrackEnd(chat, settings) {
  const list = Array.isArray(chat) ? chat : [];
  if (settings?.trackSkipLatest !== true) return list.length;
  for (let index = list.length - 1; index >= 0; index -= 1) {
    if (shouldTriggerForMessage(list[index])) return index;
  }
  return list.length;
}

function hasPendingChatHistory(ctx, chatState, settings = null) {
  const matchedSnapshot = getLatestMatchingSnapshot(ctx, chatState);
  const chat = getHostChat(ctx);
  if (settings?.trackSkipLatest === true) {
    // 手动分析过最新一楼时快照会比截止点还新，那就没有待追踪的
    return !matchedSnapshot || matchedSnapshot.messageCount < getAutoTrackEnd(chat, settings);
  }
  return !matchedSnapshot || matchedSnapshot.messageCount !== chat.length;
}

function emitTrackerUpdateCue(detail = {}) {
  globalThis.dispatchEvent?.(new CustomEvent(UPDATE_CUE_EVENT, { detail }));
}

// ---- 追踪进行中提示 ----
// 浮球脉动是「事后」才闪、且无变化时不闪，面板里的状态文字在手机上也看不见，
// 于是整轮追踪期间没有任何可见反馈。用一条常驻 toast 顶住，结束时换成结果提示。
let trackerBusyToast = null;

function showTrackerBusyToast() {
  if (trackerBusyToast) return;
  try {
    // timeOut/extendedTimeOut = 0：不自动消失，由本轮结束时显式清掉。
    // 点一下就终止本轮（模型陷入超长思维链或网络卡住时不必干等总时限）；
    // tapToDismiss 关掉，免得误点只是把提示关了、请求却还在跑
    trackerBusyToast = globalThis.toastr?.info?.('追踪更新中…（点此终止）', '[BS BioTracker]', {
      timeOut: 0,
      extendedTimeOut: 0,
      tapToDismiss: false,
      onclick: () => abortActiveApiRequests({ flow: 'tracker' }),
    }) || null;
  } catch {
    trackerBusyToast = null;
  }
}

function clearTrackerBusyToast() {
  if (!trackerBusyToast) return;
  try {
    globalThis.toastr?.clear?.(trackerBusyToast);
  } catch {
    // toastr 缺失或已被宿主清空时无需处理
  }
  trackerBusyToast = null;
}

function notifyTrackerDone(hasChanges) {
  try {
    globalThis.toastr?.success?.(
      hasChanges ? '追踪完成，状态已更新' : '追踪完成，本轮无状态变化',
      '[BS BioTracker]',
      { timeOut: 3000 },
    );
  } catch {
    // 无 toastr 的环境静默即可
  }
}

function recordTrackerRequestDebug(systemPrompt, payload) {
  globalThis[DEBUG_LAST_TRACKER_REQUEST_KEY] = {
    capturedAt: Date.now(),
    systemPrompt,
    payload,
    messages: [
      { role: 'system', content: String(systemPrompt || '') },
      { role: 'user', content: JSON.stringify(payload, null, 2) },
    ],
  };
}

function recordTrackerResultDebug(result, error = null) {
  globalThis[DEBUG_LAST_TRACKER_RESULT_KEY] = {
    capturedAt: Date.now(),
    ok: !error,
    result: result ?? null,
    error: error ? String(error?.message || error) : null,
  };
}

function buildStreamingGuardSignature(ctx) {
  const chat = getHostChat(ctx);
  const last = chat[chat.length - 1];
  if (!last) return '';
  const content = String(last.mes || '');
  return [
    getChatKey(ctx),
    chat.length,
    last.is_user ? 'user' : 'assistant',
    String(last.name || ''),
    content.length,
    content.slice(0, 180),
    content.slice(-120),
  ].join('|');
}

function isAfterAiMessageSettled(ctx, settings, chatState) {
  const chat = getHostChat(ctx);
  const lastMessage = chat[chat.length - 1];
  if (!lastMessage || lastMessage.is_user) {
    delete chatState.pendingAssistantSignature;
    delete chatState.pendingAssistantUpdatedAt;
    return true;
  }

  // 串流开始时宿主会先补上一个空的助手楼层，内容要过一阵子才写进 mes。
  // 空字串会「稳定」地空着，而 buildStreamingGuardSignature 只比对内容有没有变，
  // 于是撑过 settle 时间后被误判成已完成，对着空白楼层发出一次无意义的追踪请求
  // （使用者回报的「串流一开始就触发一次」）。空白助手楼层一律视为尚未就绪。
  if (!String(lastMessage.mes || '').trim()) {
    delete chatState.pendingAssistantSignature;
    delete chatState.pendingAssistantUpdatedAt;
    return false;
  }

  const signature = buildStreamingGuardSignature(ctx);
  const now = Date.now();
  if (chatState.pendingAssistantSignature !== signature) {
    chatState.pendingAssistantSignature = signature;
    chatState.pendingAssistantUpdatedAt = now;
    saveSettings(ctx);
    return false;
  }

  const updatedAt = Number(chatState.pendingAssistantUpdatedAt || 0);
  if (!Number.isFinite(updatedAt) || now - updatedAt < AFTER_AI_SETTLE_MS) return false;
  return true;
}

async function processTrackerMessage(ctx, settings, chatState, deps, reason, messageIndex, settledBefore = null) {
  const chat = getHostChat(ctx);
  const message = chat[messageIndex];
  const shouldTrigger = reason === 'manual' ? true : shouldTriggerForMessage(message);
  if (!shouldTrigger) {
    // 触发时机不符的楼层只记一笔 skip 快照，不发请求；这是纯记帐流程，必须全程静默
    recordChatStateSnapshot(ctx, chatState, { messageCount: messageIndex + 1, reason: 'skip' });
    saveSettings(ctx);
    return { triggered: false };
  }

  // 确定要发请求了才亮提示：after_ai 下使用者自己发言也会走一轮空跑，
  // 在 runTracker 开头就亮会让使用者看到「输入时也在追踪」的假象
  showTrackerBusyToast();

  const payload = buildTrackerPayload(ctx, settings, reason, messageIndex + 1, settledBefore);
  if (payload.mainflow_context_snapshot) {
    payload.character_worldbook_name = null;
  } else if (!payload.character_worldbook && !payload.character_worldbook_name) {
    payload.character_worldbook_name = await getCharacterWorldBookNameViaSTscript();
  }
  if (!payload.character_worldbook && payload.character_worldbook_name && canLoadHostWorldInfo(ctx)) {
    try {
      const loadedWorldBook = await loadHostWorldInfo(ctx, payload.character_worldbook_name);
      payload.character_worldbook = filterTrackerWorldbookEntries(
        loadedWorldBook || null,
        parseTrackerWorldbookExcludeNames(settings),
        settings,
        payload.recent_messages,
      );
    } catch (error) {
      console.warn('[BS BioTracker] loadWorldInfo for tracker failed', error);
    }
  }
  if (payload.mainflow_context_snapshot) {
    payload.character_additional_worldbook_names = [];
    payload.global_worldbooks = [];
    await repairMainflowSnapshotWorldInfo(ctx, settings, payload);
  } else {
    const additionalBooks = await getCharacterAdditionalWorldbooksForTracker(ctx, settings, payload.recent_messages);
    const globalBooks = await getFilteredGlobalWorldbooks(ctx, settings, payload.recent_messages);
    payload.character_additional_worldbook_names = await getCharacterAdditionalWorldBookNames(ctx);
    // 附加知识书与全局启用书合并传输，按书名去重
    payload.global_worldbooks = mergeTrackerWorldbookLists(globalBooks, additionalBooks);
  }
  chatState.lastRunAt = Date.now();
  const attemptedSignature = buildSignature(ctx, messageIndex + 1);
  chatState.lastAttemptedSignature = attemptedSignature;
  saveSettings(ctx);
  // 记下发出请求那一刻楼层的样子与编辑计数：返回时正文若有变化，用它区分
  // 「重掷/编辑/删楼的合法改动」与「正文替换的静默改写（替换戳前进且无编辑事件）」
  hydrateHostMutSeq(settings);
  const preCallFloorStamp = getFloorAnchorFields(chat[messageIndex]);
  const systemPrompt = buildTrackerSystemPrompt(settings.systemPrompt || DEFAULT_SYSTEM_PROMPT, settings.registryDescriptionGuides || null, payload);
  recordTrackerRequestDebug(systemPrompt, payload);
  const rawResult = await callOpenAICompatible(
    settings,
    payload,
    systemPrompt,
    // 回复格式选了工具调用时先试原生工具调用，不行再退回文本 JSON（见 api.js / native_tools.js）
    { flow: 'tracker', nativeTools: true }
  );
  recordTrackerResultDebug(rawResult);

  // 请求往返期间使用者可能删除或改写了这一楼。此时结果已经不对应任何现存讯息，
  // 照样套用会把状态写到不存在的楼上，还会记下一个与聊天对不起来的快照，
  // 后续对账便一路错下去。先把宿主视图刷新到最新再比对签名，不一致就整份作废。
  try {
    await refreshHostChatView(ctx, {
      resumeIndexes: getTrackerResumeIndexes(ctx, settings),
      contextSize: settings.contextSize,
    });
  } catch (error) {
    console.warn('[BS BioTracker] 分析后刷新聊天视图失败，改用现有视图比对', error);
  }
  const postCallSignature = buildSignature(ctx, messageIndex + 1);
  // 在飞期间正文被改写：只有「替换戳相对发出时前进、且没有编辑/抽卡事件、
  // 同楼层同身份」才算正文替换（分析对象仍是替换前正文，结果对剧情有效）——
  // 沿用结果、就地重锚；替换后又手改（编辑事件）、或重掷/删楼照旧作废整份结果。
  const currentFloorAfterCall = getHostChat(ctx)[messageIndex];
  const silentReplacementDuringRun = postCallSignature !== attemptedSignature
    && getHostChat(ctx).length === messageIndex + 1
    && sameFloorIdentity(preCallFloorStamp, currentFloorAfterCall)
    && isReplacementAfter(preCallFloorStamp, currentFloorAfterCall)
    && hostRunState.mutSeq === preCallFloorStamp.hostMutSeq
    && !isHostGenerationBusy(ctx);
  if (postCallSignature !== attemptedSignature && !silentReplacementDuringRun) {
    console.warn('[BS BioTracker] 该消息在分析期间被修改或删除，本次结果已作废');
    chatState.lastRawResult = {
      message: '该消息在分析期间被修改或删除，本次结果已作废，未写入任何状态。',
      tool_calls: [],
    };
    chatState.lastOperationLogs = [];
    chatState.lastAttemptedSignature = '';
    saveSettings(ctx);
    return { discarded: true };
  }
  if (silentReplacementDuringRun) {
    console.debug('[BS BioTracker] 追踪进行期间正文被静默替换，沿用本次结果并改按替换后正文重新锚定');
  }

  const result = normalizeTrackerResult(rawResult);
  result.character_check_coverage = buildCharacterCheckCoverage(payload.tracked_females, result.character_checks);
  applyToolCallsResult(ctx, result, attemptedSignature);
  const branchKey = getChatKey(ctx);
  const acceptedSignature = silentReplacementDuringRun ? postCallSignature : attemptedSignature;
  chatState.lastProcessedSignature = acceptedSignature;
  if (reason === 'manual') dropSupersededFloorSnapshots(ctx, chatState, messageIndex + 1);
  // 纪录堆这一轮有条目并进摘要时，另发一次请求整理要点；要在记快照之前，结果才会跟着快照走
  await summarizePendingRecords(settings, chatState, () => getChatKey(ctx) === branchKey && buildSignature(ctx, messageIndex + 1) === acceptedSignature);
  // 导演为了等命名压着的身体变化、经前提示：另发一次请求照种族命名，再补进这一楼的提示（失败照原文补）
  await nameHeldSymptoms(syncCardSettings(ctx, settings), chatState, () => getChatKey(ctx) === branchKey && buildSignature(ctx, messageIndex + 1) === acceptedSignature);
  if (getChatKey(ctx) !== branchKey || buildSignature(ctx, messageIndex + 1) !== acceptedSignature) return { discarded: true, triggered: true };
  chatState.lastProcessedSignature = silentReplacementDuringRun ? postCallSignature : attemptedSignature;
  chatState.lastFailedChatSignature = '';
  settings.hostMutSeqCounter = hostRunState.mutSeq;
  const trackedFloor = getHostChat(ctx)[messageIndex];
  const trackedSnapshot = recordChatStateSnapshot(ctx, chatState, {
    messageCount: messageIndex + 1,
    reason: 'tracker',
    ...getFloorAnchorFields(trackedFloor),
  });
  rememberEditGateBaseline(settings, chatState, trackedSnapshot, trackedFloor);
  saveSettings(ctx);
  return { discarded: false, triggered: true };
}

/**
 * 轮询跳过原因显形：下面几条自动独有的早退原本全程静默，面板停在旧结果上，
 * 使用者分不清「已追完」「正在等」还是「被某道门卡死」（自动不可用、手动可用
 * 时只能瞎猜）。状态放在模块级 Map 里按聊天隔离，天然暂态：不进 chatState、
 * 不持久化、不进快照，更不改写 lastRawResult／lastOperationLogs——成功追踪的
 * 结果不会被下一轮待命 poll 冲掉。同聊天＋同原因＋同文案＋同来源才去重，
 * 忙碌来源切换（停止按钮→事件计数）或层数变化都会刷新提示。
 */
const pollWaitByChat = new Map();
export const __pollWaitByChatForTest = pollWaitByChat;

export function getPollWaitStatus(ctx) {
  return pollWaitByChat.get(String(getChatKey(ctx) || '')) || null;
}

export function clearPollWaitStatus(ctx) {
  pollWaitByChat.delete(String(getChatKey(ctx) || ''));
}

/**
 * 追踪周期：自上次分析以来新增的「会被追踪」的楼层数。
 * 判据与逐楼分析用的 shouldTriggerForMessage 完全一致（非使用者楼层都算，系统／旁白也算——
 * 那些楼层本来也会各发一次请求），所以计数不会出现「算了却不分析」的偏差。
 * 续跑点用 lastProcessedSignature 定位（与重放逻辑同一把尺），找不到就退回最近一次实质分析的快照。
 */
function countPendingTrackableFloors(ctx, chatState, end = null) {
  const chat = getHostChat(ctx);
  const chatLength = chat.length;
  const stop = Number.isInteger(end) ? Math.min(end, chatLength) : chatLength;
  const resumeCount = findProcessedResumeCount(ctx, chatState, chatLength);
  const start = Number.isInteger(resumeCount) ? resumeCount : getLastAnalyzedMessageCount(chatState, chatLength);
  let count = 0;
  for (let index = Math.max(0, start); index < stop; index += 1) {
    if (shouldTriggerForMessage(chat[index])) count += 1;
  }
  return count;
}

/** 还差几条楼层才够一个周期；够了回 0（1 = 每条回复后都追踪，因此总是 0） */
export function resolveTrackPeriodShortfall(pendingFloors, everyReplies) {
  const every = normalizeAutoTrackEveryReplies(everyReplies);
  if (every <= 1) return 0;
  const pending = Math.max(0, Math.floor(Number(pendingFloors) || 0));
  return Math.max(0, every - pending);
}

export function recordPollSkip(ctx, deps, reason, message, opts = {}) {
  const chatKey = String(getChatKey(ctx) || '');
  const source = String(opts?.source || '');
  const prev = pollWaitByChat.get(chatKey);
  if (prev && prev.reason === reason && prev.message === message && prev.source === source) {
    prev.updatedAt = Date.now();
    return { skipped: true, reason };
  }
  pollWaitByChat.set(chatKey, { reason, message, source, updatedAt: Date.now() });
  // 按聊天隔离的暂态条目：聊天数有界，换聊天只保留最近若干个
  while (pollWaitByChat.size > 50) {
    pollWaitByChat.delete(pollWaitByChat.keys().next().value);
  }
  deps.renderStatusPanel(ctx);
  return { skipped: true, reason };
}

export async function runTracker(ctx, deps, reason = 'manual') {
  const settings = getSettings(ctx);
  await hydrateChatStateFromHost(ctx, settings);
  // 别的分页存过更新的版本：先读回，免得在旧副本上追踪、存档时又把它盖回去
  await refreshCurrentChatIfStale(ctx);
  await refreshHostChatView(ctx, {
    resumeIndexes: getTrackerResumeIndexes(ctx, settings),
    contextSize: settings.contextSize,
  });
  const chatState = getChatState(ctx, settings);
  const registeredTargets = getRegisteredTargetNames(ctx, settings, chatState);
  const chat = getHostChat(ctx);
  const lastMessage = chat[chat.length - 1];
  if (!lastMessage) {
    clearPollWaitStatus(ctx);
    chatState.lastRawResult = {
      message: '当前对话没有可分析的消息，已跳过追踪。',
      tool_calls: [],
    };
    chatState.lastOperationLogs = [];
    saveSettings(ctx);
    deps.renderStatusPanel(ctx);
    return { skipped: true, reason: 'empty_chat' };
  }
  if (globalThis[RUN_RUNTIME_KEY]) {
    if (!isTrackerRunStale(settings)) {
      // 上一轮的结果仍属于那一轮：后续的整理请求会在锁内等候一阵子，期间每次轮询都会走到这里，
      // 若清掉 lastOperationLogs，刚结算的避孕结果就进不了下一轮的承接提示
      if (reason === 'poll') {
        return recordPollSkip(ctx, deps, 'already_running', '上一轮追踪仍在执行，自动追踪等待中。');
      }
      return { skipped: true, reason: 'already_running' };
    }
    console.warn('[BS BioTracker] 上一轮追踪已超时未结束，强制释放运行锁');
    globalThis[RUN_RUNTIME_KEY] = null;
  }
  // 只登记了精方也要追踪（1.8.3）：精方同样有状态、日记与认知
  if (registeredTargets.length === 0 && Object.keys(chatState.sires || {}).length === 0) {
    clearPollWaitStatus(ctx);
    chatState.lastRawResult = {
      message: '尚无已注册角色，跳过分析。',
      tool_calls: [],
    };
    chatState.lastOperationLogs = [];
    saveSettings(ctx);
    deps.renderStatusPanel(ctx);
    deps.updateMainFlowPrompt?.(ctx);
    return { skipped: true, reason: 'no_registered_targets' };
  }
  if (reason === 'poll' && getHostKind() === 'luker' && settings.lukerMultiAgentManualOnly !== false) {
    clearPollWaitStatus(ctx);
    chatState.lastRawResult = {
      message: 'Luker 多智能体安全模式已开启，自动追踪暂停；请在编排完成后手动分析。',
      tool_calls: [],
    };
    chatState.lastOperationLogs = [];
    saveSettings(ctx);
    deps.renderStatusPanel(ctx);
    return { skipped: true, reason: 'luker_multi_agent_manual' };
  }
  if (reason === 'poll') {
    // 主连接没说完话就绝不追踪：从根上消灭「开始吐字时抢发一轮」。
    // 两路信号分开展示：dataset 是停止按钮的权威状态（无自愈，卡死会一直挡），
    // depth 是生成事件计数（600 秒自愈）。「卡在正文生成阶段」时面板直接指明是哪一路。
    const busyDetail = getHostBusyDetail(ctx);
    if (busyDetail.busy) {
      return recordPollSkip(
        ctx,
        deps,
        'host_generation_in_flight',
        busyDetail.source === 'depth'
          ? `宿主生成事件未闭合（${Number(busyDetail.depth) || 0} 层），自动追踪等待中。`
          : '宿主仍在生成中（停止按钮未释放），自动追踪等待中。',
        { source: busyDetail.source || '' },
      );
    }
    if (isHostMessageEditorOpen()) {
      return recordPollSkip(ctx, deps, 'message_editing', '正在编辑楼层内容，保存后再追踪。');
    }
  }
  if (reason === 'poll') {
    const agentBarrier = await getHostAgentRunBarrier(ctx, lastMessage);
    if (agentBarrier.state === 'pending') {
      return recordPollSkip(
        ctx,
        deps,
        'agent_run_pending',
        `TauriTavern Agent run ${agentBarrier.runId} 尚未完成，自动追踪将等待最终提交。`,
        { source: 'agent' },
      );
    }
    if (agentBarrier.state === 'aborted') {
      return recordPollSkip(
        ctx,
        deps,
        'agent_run_aborted',
        `TauriTavern Agent run ${agentBarrier.runId} 已取消或失败，未自动追踪该提交；可手动分析。`,
        { source: 'agent' },
      );
    }
  }
  if (reason === 'poll' && !isAfterAiMessageSettled(ctx, settings, chatState)) {
    return recordPollSkip(ctx, deps, 'message_not_settled', '等待 AI 正文稳定后再追踪。');
  }
  if (reason === 'poll' && !hasPendingChatHistory(ctx, chatState, settings)) {
    return recordPollSkip(ctx, deps, 'no_pending_history', settings.trackSkipLatest === true
      ? '最新一楼等下一条 AI 回复出来再追踪，自动追踪待命中。'
      : '没有新的可追踪内容，自动追踪待命中。');
  }
  if (reason === 'poll') {
    // 追踪周期（预设 1 = 每条 AI 回复后都追踪）：设成 N 时攒够 N 层才触发，
    // 中间只待命。注意这不减少请求数——触发后仍是逐层分析，只是延后并集中处理；
    // 手动分析不经过这里，随时可以插队
    const everyReplies = normalizeAutoTrackEveryReplies(settings.autoTrackEveryReplies);
    if (everyReplies > 1) {
      const pending = countPendingTrackableFloors(ctx, chatState, getAutoTrackEnd(getHostChat(ctx), settings));
      const shortfall = resolveTrackPeriodShortfall(pending, everyReplies);
      if (shortfall > 0) {
        return recordPollSkip(
          ctx,
          deps,
          'waiting_track_period',
          `追踪周期为每 ${everyReplies} 条楼层一次，还差 ${shortfall} 条（现有 ${pending} 条待追踪，触发后逐层分析）。`,
        );
      }
    }
  }
  if (reason === 'poll' && shouldWaitForMvuExtraAnalysis(ctx, settings)) {
    return recordPollSkip(ctx, deps, 'waiting_mvu_extra_analysis', '等待 MVU 额外解析结束后再追踪。');
  }
  if (reason === 'poll' && tryAdoptSilentTailReplacement(ctx, settings, chatState)) {
    // 正文替换的无痕改写：静默重锚，不发请求也不弹任何提示；上一轮待命提示作废
    clearPollWaitStatus(ctx);
    deps.renderStatusPanel(ctx);
    deps.updateMainFlowPrompt?.(ctx);
    return { skipped: true, reason: 'silent_tail_replacement' };
  }
  if (reason === 'poll') {
    const editOutcome = evaluateEditedTail(ctx, settings, chatState);
    if (editOutcome?.action === 'pending') {
      return recordPollSkip(ctx, deps, 'edit_gate_pending', '正在判断这次修改要不要重新追踪生理数据。');
    }
    if (editOutcome?.action === 'adopted') {
      clearPollWaitStatus(ctx);
      deps.renderStatusPanel(ctx);
      deps.updateMainFlowPrompt?.(ctx);
      return { skipped: true, reason: 'edit_adopted' };
    }
  }
  if (reason === 'poll' && isFailedAutoRetryBlocked(ctx, chatState)) {
    return recordPollSkip(
      ctx,
      deps,
      'failed_message_blocked',
      '上次自动追踪失败，对话无变化时暂停自动重试；可手动分析或等待新消息。',
    );
  }
  // 门控全部通过、真正要干活了：上一轮待命的暂态提示作废，后续面板只展示真实结果
  clearPollWaitStatus(ctx);
  const runToken = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  globalThis[RUN_RUNTIME_KEY] = runToken;
  markTrackerRunProgress();
  try {
    const { nextMessageIndex, missingBase = false } =
      reason === 'manual' ? prepareManualReplay(ctx, chatState, chat.length) : reconcileChatStateSnapshots(ctx, chatState, settings);
    if (missingBase) {
      globalThis.toastr?.warning?.('[BS BioTracker] 这一楼已经分析过，但找不到分析前的快照可以退回，再分析会重复叠加，所以没有执行。请等下一楼再分析，或在完整变量页手动修改');
      return { skipped: true, reason: 'no_replay_base' };
    }
    let processedCount = 0;
    let triggeredCount = 0;
    let discarded = false;
    // 已经实际送去分析过的楼层边界：之前的讯息只供上下文，不得重复结算；跳过的使用者楼层不算
    let settledBefore = getLastAnalyzedMessageCount(chatState, nextMessageIndex);
    const end = reason === 'manual' ? chat.length : getAutoTrackEnd(chat, settings);
    for (let index = nextMessageIndex; index < end; index += 1) {
      markTrackerRunProgress();
      const outcome = await processTrackerMessage(ctx, settings, chatState, deps, reason, index, settledBefore);
      if (outcome?.triggered) settledBefore = index + 1;
      // 聊天在分析途中被改动：后面的索引已经不可信，交给下一轮重新对账
      if (outcome?.discarded) {
        discarded = true;
        break;
      }
      if (outcome?.triggered) triggeredCount += 1;
      processedCount += 1;
    }
    deps.renderStatusPanel(ctx);
    deps.updateMainFlowPrompt?.(ctx);
    if (discarded) return { skipped: true, reason: 'message_changed_during_run', processedCount };
    if (reason === 'poll' && processedCount === 0) return;
    const toolCalls = Array.isArray(chatState.lastRawResult?.tool_calls) ? chatState.lastRawResult.tool_calls : [];
    emitTrackerUpdateCue({
      hasChanges: toolCalls.length > 0,
      processedCount,
      reason,
    });
    clearTrackerBusyToast();
    // 整轮都是 skip 记帐时不提示——使用者没有发起任何追踪，不该看到「追踪完成」
    if (triggeredCount > 0) notifyTrackerDone(toolCalls.length > 0);
    return { skipped: false, processedCount, triggeredCount, toolCalls };
  } catch (error) {
    console.error('[BS BioTracker] runTracker failed', error);
    recordTrackerResultDebug(null, error);
    // 记下失败当下「整段对话」的签名：只要对话没变，自动重试就该被挡住。
    // 失败可能发生在回放的中间楼，只比对尾楼会让轮询无限重发。
    chatState.lastFailedChatSignature = buildSignature(ctx, getHostChat(ctx).length);
    clearPollWaitStatus(ctx);
    chatState.lastRawResult = {
      error: String(error?.message || error),
      tool_calls: [],
    };
    chatState.lastOperationLogs = [];
    saveSettings(ctx);
    deps.renderStatusPanel(ctx);
    // 使用者主动终止不是错误；与失败一样在对话没变化前不自动重试，免得刚按掉又自己发出去
    toastApiFailure(error, { warning: isApiUserAbortError(error) });
    throw error;
  } finally {
    // 中途放弃（对话被改动）与失败路径都会走到这里，常驻提示不能留在屏幕上
    clearTrackerBusyToast();
    // 被看门狗判死的旧轮次可能在新一轮开始后才走到这里，不能清掉别人的锁
    if (globalThis[RUN_RUNTIME_KEY] === runToken) {
      globalThis[RUN_RUNTIME_KEY] = null;
      globalThis[RUN_STARTED_AT_KEY] = 0;
    }
  }
}

export async function poll(ctx, deps) {
  const settings = getSettings(ctx);
  if (!settings.enabled) {
    return recordPollSkip(ctx, deps, 'disabled', 'BioTracker 已停用（系统页总开关）。');
  }
  if (settings.autoTrackEnabled === false) {
    return recordPollSkip(ctx, deps, 'auto_off', '自动追踪已关闭，按「立即分析当前对话」手动分析。');
  }
  await runTracker(ctx, deps, 'poll');
}

export function resetPoller(ctx, deps) {
  if (globalThis[POLL_RUNTIME_KEY]) clearInterval(globalThis[POLL_RUNTIME_KEY]);
  // 尽早安装 MVU 生成请求钩子，避免正文后第一时间启动的 MVU 请求漏观测
  installMvuFetchHook();
  // 变量更新结束事件监听同样必须提前装：忙碌闸门会跳过解析期间的门控评估，
  // 若等第一次评估才订事件，mag_variable_update_ended 早已错过、只能靠宽限干等
  installMvuGateListener(ctx);
  // 宿主 generation/编辑/swipe 事件监听同样只装一次：忙碌闸门与静默替换判定都靠它
  installHostRunWatchers(ctx);
  const settings = getSettings(ctx);
  globalThis[POLL_RUNTIME_KEY] = setInterval(() => {
    deps.updateClock(settings);
    poll(ctx, deps).catch((error) => console.error('[BS BioTracker] poll failed', error));
  }, Math.max(800, Number(settings.pollMs) || DEFAULT_SETTINGS.pollMs));
}
