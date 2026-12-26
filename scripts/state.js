import { normalizeExperience, normalizeCognitionRecords, normalizePaternityClaims, normalizeReproductiveSettings } from './reproductive.js';
import { stripVariableUpdateBlocks } from './variable_isolation.js';
import { syncCardSettings, importCardSkillSeed } from './card_settings.js';
import { DEFAULT_DIARY_WRITING_PROMPT, LEGACY_DIARY_WRITING_PROMPT, DEFAULT_REGISTRY_DESCRIPTION_GUIDES, DEFAULT_SYSTEM_PROMPT, DEFAULT_WARDROBE_PREP_PROMPT, LEGACY_NORMAL_DESCRIPTION_GUIDE, LEGACY_NORMAL_DESCRIPTION_GUIDE_WITH_SYMPTOMS, LEGACY_PREGNANT_DESCRIPTION_GUIDE, LEGACY_PREGNANT_DESCRIPTION_GUIDE_V12, LEGACY_SIRE_DESCRIPTION_GUIDE } from './prompts/rules.js';
import { isLegacySystemPrompt } from './prompts/legacy_system_prompts.js';
import {
  buildEmptyPsychologyGroup,
  normalizePsychologyGroup,
  normalizePsychologyStageProfiles,
  PSY_MENS_FIELDS,
  PSY_MENS_BOOL_FIELDS,
  PSY_PREG_FIELDS,
  PSY_PREG_BOOL_FIELDS,
} from './registry_psy_config.js';
import { DORMANCY_STAGE, GESTATION_SPEED_MAX, GESTATION_SPEED_MIN, LABOR_STAGES, MENSTRUAL_STAGES, MENSTRUAL_STAGE_DAYS, POSTTERM_START_DAYS, PREGNANCY_STAGE_DAYS, PREGNANCY_STAGES } from './stage_config.js';
import { normalizeNextSkillId, normalizeSkillCatalog, normalizeSkillHistory, normalizeSkillList, normalizeTalentList } from './skill_config.js';
import { dropExpiredBoons, getBoonConflictKeys, normalizePregnancyBoons } from './pregnancy_boons.js';
import { GESTATION_MODIFIER_MAX, LABOR_SPEED_MAX, NEED_SPEED_MAX, normalizeSpeedStates, normalizeTargetDays, resolveGestationSpeed } from './speed_states.js';
import { moveContraceptiveRates } from './repro_effects.js';
import { CHAT_STATE_SCHEMA_VERSION, assignPresetSkillBodies, getChatStateSchemaVersion, migrateCharacters, normalizeCharacterBloodlines, renameStoredRaces } from './state_migration.js';
import { backfillSireVirginity, createEmptySires, normalizeSires, pruneFutaSireRecord } from './sires.js';
import { normalizePregnancyViews } from './pregnancy_views.js';
import { normalizeCouvade, syncCouvadeSwitch } from './couvade.js';
import { normalizeBelief, normalizeLastExam } from './cognition.js';
import { normalizeNarrativePerspective } from './perspective.js';
import { setProlapseEnabled } from './prolapse.js';
import { setAnalProlapseEnabled } from './anal_prolapse.js';
import { assignMissingSireSeasonOrigins, startMissingSireReserveClocks } from './season_phase.js';
import { normalizeFetalEventList, normalizeFetalHealthFields } from './fetal_health.js';
import { createBodyBaseFields } from './maternal_body.js';
import { getRaceOutletLayout, normalizeOutletLayout } from './race_config.js';
import { announceSavedRevisions, claimChatRevision, clearHostSettingsPendingUpTo, markHostSettingsPending, queueRevisionAnnouncement, readLatestChatRevision } from './save_sync.js';
import {
  createDefaultWardrobeItem,
  DEFAULT_WEAR_STATE,
  normalizeTransientOutfitItems,
  normalizeWardrobeItem,
  normalizeWardrobeItemId,
  sanitizeWearState,
  WARDROBE_BELLY_DIMENSIONS,
} from './wardrobe_config.js';
import { exportNests, restoreNests } from './environment.js';
import {
  buildScopedChatKey,
  canLoadHostWorldInfo,
  getHostChat,
  getHostChatFileId,
  getHostChatId,
  getHostChatSignatureId,
  GROUP_CHAT_SCOPE,
  getHostCharacters,
  getHostContext,
  getHostExtensionSettings,
  getHostKind,
  isHostChatStateConfirmed,
  isPlaceholderHostChatId,
  PLACEHOLDER_CHAT_KEY_PATTERN,
  getHostWorldBook,
  hasAbsoluteHostChatView,
  listHostCharacterChatFiles,
  loadHostWorldInfo,
  loadHostChatState,
  resolveHostChatId,
  saveHostSettings,
  saveHostSettingsImmediately,
  flushHostChatStateSave,
  scheduleHostChatStateSave,
} from './host.js';
/** 描写密度（1.6.2 叙事导演）：写不写进剧情，不是累积速度 */
export const NARRATIVE_DENSITIES = Object.freeze(['story', 'balanced', 'immersive']);
export function normalizeNarrativeDensity(value) {
  return NARRATIVE_DENSITIES.includes(value) ? value : 'balanced';
}

/** 导演文风（1.6.7）：最多 500 字，去头尾空白 */
export const NARRATIVE_STYLE_MAX = 500;
export function normalizeNarrativeStyle(value) {
  return typeof value === 'string' ? value.trim().slice(0, NARRATIVE_STYLE_MAX) : '';
}

export { DEFAULT_SYSTEM_PROMPT, DEFAULT_WARDROBE_PREP_PROMPT };

export const MODULE_NAME = 'bs_biotracker';
const MAX_CHAT_STATE_SNAPSHOTS = 24;
const MAX_RAW_RESULT_TEXT_LENGTH = 600;
const MAX_SNAPSHOT_DEBUG_ITEMS = 24;
const MIN_CHAT_INHERIT_MESSAGE_COUNT = 2;
const MESSAGE_DIGEST_SEED = 2166136261;
const SNAPSHOT_FULL_INTERVAL = 8;
const SNAPSHOT_PATCH_SIZE_RATIO = 0.85;
const SNAPSHOT_DELETE_SENTINEL_KEY = '__bs_bt_deleted__';
const SNAPSHOT_ARRAY_APPEND_KEY = '__bs_bt_array_append__';
const RESTORED_SNAPSHOT_RUNTIME_KEY = Symbol('bsBtRestoredSnapshotKey');
let worldInfoModulePromise = null;

export const THEME_CONFIG = {
  retro: {},
  cultivation: {},
  fantasy: {},
  'cyber-egypt': {},
  wasteland: {},
  sakura: {},
  holo: {},
  gothic: {},
  steampunk: {},
  eldritch: {},
  ink: {},
  constructivism: {},
  iphone: {},
};

export const API_FORMATS = Object.freeze({
  OPENAI_COMPAT: 'openai_compat',
  CLAUDE_MESSAGES: 'claude_messages',
  OPENAI_RESPONSES: 'openai_responses',
  GEMINI_INTERACTIONS: 'gemini_interactions',
  // Google AI Studio 的经典原生端点：/v1beta/models/<模型>:generateContent
  GEMINI_GENERATE_CONTENT: 'gemini_generate_content',
  // 最后兜底：不用这里的网址与金钥，直接借酒馆主聊天正在用的连接与模型
  FOLLOW_HOST: 'follow_host',
});

/** Google AI Studio 原生主机。选了 Gemini 原生格式、Base URL 又留空时按这个走，等于 SillyTavern 的「Google AI Studio」来源 */
export const GOOGLE_AI_STUDIO_BASE_URL = 'https://generativelanguage.googleapis.com';
/** Gemini 原生端点的默认 API 版本（SillyTavern 的 gemini.apiVersion 默认值也是 v1beta） */
export const GEMINI_DEFAULT_API_VERSION = 'v1beta';

export function normalizeApiFormat(value) {
  const raw = String(value || '').trim().toLowerCase();
  if (raw === API_FORMATS.FOLLOW_HOST
    || raw === 'follow'
    || raw === 'host'
    || raw === 'tavern'
    || raw === 'sillytavern'
    || raw === 'follow_host') return API_FORMATS.FOLLOW_HOST;
  if (raw === API_FORMATS.OPENAI_RESPONSES || raw === 'responses' || raw === 'openai_responses' || raw === 'custom_openai_responses') return API_FORMATS.OPENAI_RESPONSES;
  if (raw === API_FORMATS.CLAUDE_MESSAGES || raw === 'claude' || raw === 'messages' || raw === 'claude_messages' || raw === 'custom_claude_messages' || raw === 'anthropic') return API_FORMATS.CLAUDE_MESSAGES;
  // 先认「原生 generateContent」：'gemini' 这个旧别名继续指向 Interactions，免得改造后旧存档换意思
  if (raw === API_FORMATS.GEMINI_GENERATE_CONTENT
    || raw === 'generate_content'
    || raw === 'gemini_generate_content'
    || raw === 'gemini_generatecontent'
    || raw === 'gemini_generate'
    || raw === 'google'
    || raw === 'google_ai_studio'
    || raw === 'google_gemini'
    || raw === 'makersuite') return API_FORMATS.GEMINI_GENERATE_CONTENT;
  if (raw === API_FORMATS.GEMINI_INTERACTIONS || raw === 'gemini' || raw === 'interactions' || raw === 'gemini_interactions') return API_FORMATS.GEMINI_INTERACTIONS;
  return API_FORMATS.OPENAI_COMPAT;
}

/** 两个 Gemini 格式都靠 x-goog-api-key 鉴权、也都不吃 response_format，需要分别判断时用这个 */
export function isGeminiApiFormat(value) {
  const fmt = normalizeApiFormat(value);
  return fmt === API_FORMATS.GEMINI_INTERACTIONS || fmt === API_FORMATS.GEMINI_GENERATE_CONTENT;
}

/** 「跟随酒馆设定」：不碰这里填的网址与金钥，直接借酒馆主聊天正在用的连接与模型 */
export function isFollowHostFormat(value) {
  return normalizeApiFormat(value) === API_FORMATS.FOLLOW_HOST;
}

/**
 * 主连接彻底失败时，要不要最后再用酒馆设定试一次。
 * 默认关：主聊天常是比较贵的模型，失败后自动改用它会花掉使用者没预期的额度，所以做成 opt-in。
 */
export function isHostFallbackEnabled(settings) {
  return settings?.hostFallbackEnabled === true;
}

// 思考强度（reasoning_effort）档位：'auto'（默认）与非法值都省略该参数、
// 由服务端自定——即插件此前的原始行为，存量使用者零影响
export const REASONING_EFFORTS = Object.freeze(['minimal', 'low', 'medium', 'high', 'xhigh', 'ultra', 'max', 'auto']);

export function normalizeReasoningEffort(value) {
  const raw = String(value || '').trim().toLowerCase();
  if (REASONING_EFFORTS.includes(raw)) return raw;
  return 'auto';
}

/**
 * 手填温度解析：有限数值（含 0.2）一律视为有效配置，钳制到 0~2；
 * null/空/非法视为未配置。0.2 是否等同默认由 temperatureMode 决定，
 * 本函数不做判断——manual 档下 0.2 与其他值一视同仁。
 */
export function resolveUserTemperature(settings) {
  const rawInput = settings?.temperature;
  const raw = typeof rawInput === 'string' ? rawInput.trim() : rawInput;
  if (raw === '' || raw == null) return null;
  const num = Number(raw);
  if (!Number.isFinite(num)) return null;
  return Math.max(0, Math.min(2, num));
}

// 溫度三態：'legacy' 沿用舊預設（預設，主 0.2／重試 0.1，預設可覆蓋）、
// 'omit' 完全不傳 temperature（給不接受該參數的模型）、
// 'manual' 每次都用手填值（含覆蓋預設）。
export const TEMPERATURE_MODES = Object.freeze(['legacy', 'omit', 'manual']);

export function normalizeTemperatureMode(value) {
  const raw = String(value || '').trim().toLowerCase();
  if (TEMPERATURE_MODES.includes(raw)) return raw;
  return 'legacy';
}

/**
 * Base URL 归一化：去掉结尾斜线，以及使用者可能连着端点一起贴上来的尾段。
 * 贴成完整端点（/chat/completions、/models、…:generateContent）时退回主机 + 版本，后面按格式重拼。
 */
export function normalizeApiBaseUrl(value) {
  let base = String(value || '').trim().replace(/\/+$/, '');
  base = base.replace(/\/(chat\/completions|responses|messages|interactions|models)$/i, '');
  // Gemini 原生端点的模型在路径里：…/models/<模型>:generateContent 或 …/tunedModels/<模型>:generateContent
  base = base.replace(/\/(?:models|tunedModels)\/[^/]+:(?:stream)?generateContent$/i, '');
  return base.replace(/\/+$/, '');
}

/** Gemini 原生端点要 API 版本：base 已以 /v1、/v1beta 结尾就沿用，否则补默认版本 */
export function splitGeminiEndpointBase(apiBase) {
  const base = String(apiBase || '').trim().replace(/\/+$/, '');
  const match = base.match(/\/(v1(?:beta|alpha)?\d*)$/i);
  if (match) {
    return { base: base.slice(0, -match[0].length).replace(/\/+$/, ''), version: match[1] };
  }
  return { base, version: GEMINI_DEFAULT_API_VERSION };
}

/**
 * Gemini 原生端点把模型放在路径里：`gemini-2.5-pro` → `models/gemini-2.5-pro:generateContent`。
 * 模型清单回来的是 `models/…` 这种带前缀的名字，微调模型是 `tunedModels/…`（本身的斜线要保留），两种都照原样用。
 */
export function buildGeminiModelPath(model, action = 'generateContent') {
  const raw = String(model || '').trim().replace(/^\/+/, '');
  const path = /^(?:models|tunedModels)\//i.test(raw) ? raw : `models/${raw}`;
  return `${path}:${action}`;
}

/** 追加查询参数：已有查询串时用 &；值为空时不加（免得写出空的 key=） */
export function appendUrlQuery(url, name, value) {
  const text = String(url || '');
  if (!value) return text;
  const separator = text.includes('?') ? '&' : '?';
  return `${text}${separator}${name}=${encodeURIComponent(String(value))}`;
}

/** 显示与日志用：隐去 ?key= 的值（Gemini 原生端点把密钥放在查询串里） */
export function redactApiUrl(url) {
  return String(url || '').replace(/([?&]key=)[^&#\s]*/gi, '$1***');
}

export function getApiEndpointSuffix(format, model = '') {
  switch (normalizeApiFormat(format)) {
    case API_FORMATS.OPENAI_RESPONSES: return '/responses';
    case API_FORMATS.CLAUDE_MESSAGES: return '/messages';
    case API_FORMATS.GEMINI_INTERACTIONS: return '/interactions';
    // 模型在路径里；版本号由 getApiUrlForFormat 补
    case API_FORMATS.GEMINI_GENERATE_CONTENT: return `/${buildGeminiModelPath(model)}`;
    case API_FORMATS.OPENAI_COMPAT:
    default: return '/chat/completions';
  }
}

/**
 * 实际要打的网址。options.model 给 Gemini 原生格式用（模型在路径里），
 * options.apiKey 给 Google AI Studio 用（照 SillyTavern 带上 ?key=，见 api.js getAuthHeaders 的说明）。
 *
 * 一律用非串流的 :generateContent：反代对「没声明串流」的请求会一直等到内容出来或报错，
 * 拿到的是一整份 JSON，插件这边也只需要整份 JSON（有的中转硬回 SSE，解析侧仍会拼回来）。
 */
export function getApiUrlForFormat(apiBase, format, options = {}) {
  const base = String(apiBase || '').trim().replace(/\/+$/, '');
  const fmt = normalizeApiFormat(format);
  const model = String(options?.model || '').trim();
  if (fmt === API_FORMATS.GEMINI_GENERATE_CONTENT) {
    const { base: host, version } = splitGeminiEndpointBase(base);
    // 反代只要把主机换掉即可：https://my-relay.example → …/v1beta/models/<模型>:generateContent
    const url = `${host}/${version}/${buildGeminiModelPath(model)}`;
    return appendUrlQuery(url, 'key', options?.apiKey);
  }
  // Google AI 原生端点必须带 API 版本；base 已以 /v1 或 /v1beta 结尾时直接拼接（与 TauriTavern build_gemini_url 一致）
  if (fmt === API_FORMATS.GEMINI_INTERACTIONS && !/\/(v1|v1beta)$/i.test(base)) {
    return `${base}/v1beta/interactions`;
  }
  return `${base}${getApiEndpointSuffix(fmt, model)}`;
}

export const DEFAULT_SETTINGS = Object.freeze({
  theme: 'retro',
  deviceSize: 'phone',
  fontSize: 'standard',
  // 悬浮球（1.5.0）：大小 small／standard／large；常驻＝一进酒馆就显示，不必先从魔法棒选单打开面板
  sphereSize: 'standard',
  sphereAlways: true,
  // 背光（1.6.7）：单色液晶主题可换背光颜色，按主题各存一份，例如 { retro: 'blue' }；可选的颜色见 index.js THEME_BACKLIGHTS
  themeBacklight: {},
  // 只有 iphone 主题会读这几项：其余是固定美术风格，配色是主题本身的一部分（背光除外）
  iphoneBase: 'light',
  iphoneAccent: '#0a84ff',
  iphoneCase: '#c8c2b8',
  iphoneFont: 'system',
  enabled: false,
  // AI 回复后自动追踪；关掉只停自动分析，注入与手动分析照常（enabled 才是总开关）
  autoTrackEnabled: true,
  // 时间推进：关掉就冻结整条时间轴，追踪模型不得调用 bsPassedTime（使用者手动推进不受影响）
  timeFlowEnabled: true,
  // 手动改了尾楼后先问决策模型要不要重追（scripts/edit_gate.js）；只填自定义的决策接口
  editGateEnabled: false,
  // 最新一楼不追踪（1.6.4）：自动追踪停在最后一条 AI 回复之前，等下一条出来再追
  trackSkipLatest: false,
  editGateApiUrl: '',
  editGateApiKey: '',
  editGateModel: '',
  editGateKeepFloors: 3,
  editGateThresholdPercent: 60,
  useStPresetForAsync: false,
  trackerPresetName: '',
  trackerPromptToggles: {},
  trackerPromptToggleOverrides: {},
  apiUrl: '',
  apiFormat: API_FORMATS.OPENAI_COMPAT,
  apiKey: '',
  // 主连接彻底失败时最后改用酒馆设定（跟随主聊天的来源与模型）再试一次；默认关，见 isHostFallbackEnabled
  hostFallbackEnabled: false,
  apiProfiles: [],
  model: 'gpt-4.1-mini',
  modelOptions: [],
  reasoningEffort: 'auto',
  temperature: null,
  temperatureMode: 'legacy',
  // 回复格式（见 normalizeReplyFormat）；默认沿用旧版的格式化输出
  replyFormat: 'formatted',
  raceCatalogSelection: null,
  worldBaselinePrompt: '',
  realisticWorld: false,
  // 对话历法（1.5.2）：null＝没设，照旧显示「第 N 天」；角色卡可以覆盖
  calendar: null,
  // 药物名录（1.5.3）：null＝没设（写实世界退回预设名录）；角色卡可以覆盖
  drugCatalog: null,
  specialTools: { implantEmbryo: true, wombReturn: true, extendPregnancy: true },
  reproductiveSettings: normalizeReproductiveSettings(),
  pollMs: 1800,
  apiTimeoutMs: 180000,
  contextSize: 12,
  // 追踪周期：每 N 条 AI 回复自动追踪一次（1 = 每条回复后都追踪）
  autoTrackEveryReplies: 1,
  mainflowCopyCharLimit: 400000,
  trackerTokenBudget: 8192,
  wombAnimation: true,
  // 生殖器细节（1.6.0）：外阴分页、处女膜、外口与剑外形的提示词、肛交／双穴／3P 与剑锁住。预设关，系统页打开才有
  genitalDetail: false,
  // 描写密度（1.6.2 叙事导演）：story 剧情优先、balanced 平衡（预设）、immersive 沉浸（不在镜头外自理，需求全送）
  narrativeDensity: 'balanced',
  // 叙事视角（1.7.6）：gm 全知旁白、character 角色视角
  narrativePerspective: 'gm',
  // 导演文风（1.6.7，系统页）：接在本楼生理提示后面的写法要求，只管怎么写
  narrativeStyle: '',
  // 孕体特写（身体侧面像素画）
  bellyCloseup: true,
  // 身体与内视图保留原色（1.8.1）：开着时无论主题是单色还是半彩，孕体特写、外阴正面与子宫剖面都维持种族／自订原色，只留背景跟主题
  keepOriginalColors: false,
  wardrobeSystemEnabled: true,
  skillSystemEnabled: true,
  pseudoPregnancyEnabled: true,
  // 宫脱（1.8.0 起可关）：关着时不累积、不显示，工具与提示词也不提
  prolapseEnabled: true,
  // 脱肛（含痔疮与肛裂，1.8.1 独立开关）：关着时不累积、不显示，画面与提示词也不提
  analProlapseEnabled: true,
  // 伴孕反应（1.7.6）：关掉就不抽、不呈现，含「比本人还严重」彩蛋
  couvadeEnabled: true,
  lukerMultiAgentManualOnly: true,
  diaryRecentLimit: 5,
  diaryWritingPrompt: DEFAULT_DIARY_WRITING_PROMPT,
  wardrobePrepPrompt: '',
  targetNames: '',
  trackerWorldbookMode: 'mainflow',
  trackerWorldbookExcludeNames: '',
  trackerWorldbookIncludeNames: '',
  trackerGlobalWorldbookExcludeNames: '',
  trackerGlobalWorldbookIncludeNames: '',
  systemPrompt: DEFAULT_SYSTEM_PROMPT,
  registryCustomNotes: '',
  registrySkillPrompt: '',
  registryOutfitPrompt: '',
  registryDescriptionGuides: DEFAULT_REGISTRY_DESCRIPTION_GUIDES,
  racePhysiologyOverrides: {},
  derivedTypeOverrides: {},
  // 全域角色库：卵方与精方的基础资料，新聊天手动带入（见 character_library.js）
  characterLibrary: {},
  chatStates: {},
});

const VITALITY_CAPS = Object.freeze({
  1: 50,
  2: 75,
  3: 100,
  4: 125,
  5: 150,
  6: 175,
  7: 200,
});

const PSY_STRESS_CAPS = Object.freeze({
  1: 20,
  2: 50,
  3: 80,
  4: 110,
  5: 140,
  6: 170,
  7: 200,
});

function clampLevel(value, fallback = 4) {
  const next = Number(value);
  if (!Number.isFinite(next)) return fallback;
  return Math.max(1, Math.min(7, Math.round(next)));
}

function sanitizeNumber(value, { min = -999999, max = 999999 } = {}) {
  const next = Number(value);
  if (!Number.isFinite(next)) return null;
  return Math.max(min, Math.min(max, next));
}

function pickFirstString(obj, paths) {
  for (const path of paths) {
    const keys = String(path || '').split('.');
    let current = obj;
    for (const key of keys) {
      if (!current || typeof current !== 'object') {
        current = undefined;
        break;
      }
      current = current[key];
    }
    if (typeof current === 'string' && current.trim()) return current.trim();
  }
  return '';
}

function normalizePsychologyState(value) {
  const stageProfiles = normalizePsychologyStageProfiles(value?.stageProfiles);
  return {
    ...(value || {}),
    mens: normalizePsychologyGroup(value?.mens, PSY_MENS_FIELDS, { booleanFields: PSY_MENS_BOOL_FIELDS, stageProfiles: stageProfiles.mens }),
    preg: normalizePsychologyGroup(value?.preg, PSY_PREG_FIELDS, { booleanFields: PSY_PREG_BOOL_FIELDS, stageProfiles: stageProfiles.preg }),
    stageProfiles,
  };
}

function normalizeWardrobeState(value) {
  const items = [];
  for (const source of (Array.isArray(value?.items) ? value.items : [])) {
    const item = normalizeWardrobeItem(source);
    if (!item || items.some((existing) => existing.id === item.id)) continue;
    items.push(item);
  }
  if (!items.some((item) => item.id === 0)) items.unshift(createDefaultWardrobeItem());
  return { enabled: true, items };
}

function normalizePregFitState(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const normalizeGap = (gapValue) => {
    const next = Number(gapValue);
    if (!Number.isFinite(next)) return 0;
    return Math.max(-20, Math.min(20, next));
  };
  const gapSource = value.gap && typeof value.gap === 'object' ? value.gap : {};
  // 孕肚大小是身体量（tools.js getBellySize），即时算出不存；旧档的 pregWearPressure 在这里丢弃
  const totalsSource = value.totals && typeof value.totals === 'object' ? value.totals : null;
  const cap = Number(value.cap) === 15 ? 15 : 10;
  return {
    ...(totalsSource ? { totals: Object.fromEntries(WARDROBE_BELLY_DIMENSIONS.map((key) => [key, Math.max(0, Math.min(15, Number(totalsSource[key]) || 0))])) } : {}),
    cap,
    gap: {
      masking: normalizeGap(gapSource.masking),
      capacity: normalizeGap(gapSource.capacity),
    },
  };
}

function normalizeOutfitState(value, wardrobe) {
  const wardrobeItems = Array.isArray(wardrobe?.items) ? wardrobe.items : [];
  const transientItems = normalizeTransientOutfitItems(value?.transientItems);
  const availableItems = [...wardrobeItems, ...transientItems];
  const hasItem = (id, slot = '') => availableItems.some((item) => item.id === id && (!slot || item.slot === slot));
  const requestedMainId = value?.mainItemId === null || value?.mainItemId === undefined
    ? null
    : normalizeWardrobeItemId(value.mainItemId, null);
  const mainItemId = requestedMainId !== null && hasItem(requestedMainId, 'main') ? requestedMainId : null;
  const accessoryItemIds = Array.isArray(value?.accessoryItemIds)
    ? value.accessoryItemIds
      .map((item) => normalizeWardrobeItemId(item))
      .filter((id, index, list) => id !== null && list.indexOf(id) === index && hasItem(id, 'accessory'))
    : [];
  return {
    mainItemId,
    accessoryItemIds,
    transientItems,
    wearState: sanitizeWearState(value?.wearState),
    pregFit: normalizePregFitState(value?.pregFit),
  };
}

// ---- 画面事件 ----
// 子宫图的特写演出只播「最近一个」事件：每个角色只记最后一笔 { type, seq }，
// seq 单调递增，介面记住自己播到第几号，比它新才播。不随追踪轮次清空，也不进 prompt。
// 异期受孕、孕中孕与孕期追加的代孕胚胎在揭晓前是隐藏的，它们的受孕与着床都不发事件，免得特写剧透。
export const VISUAL_CUE_TYPES = Object.freeze([
  'insert', 'insertCondom', 'ejaculate', 'ejaculateCondom', 'condomBreak', 'condomOverflow', 'ovulation',
  'fertilization', 'surrogacy', 'chimera', 'rebirth',
  'implantation', 'implantationFailed', 'rupture', 'falseContraction', 'deflower',
  // 只在孕体特写上演的（子宫图不演）：高潮、两胎互动
  'orgasm', 'siblingKick', 'siblingShove', 'siblingCuddle',
  // 储精囊（1.6.3）：收进去、放出来
  'spermStore', 'spermRelease',
  // 孕液与封闭度（1.7.5）：持续外流、见红、产后组织排出
  'gestationLeak', 'bloodyShow', 'afterbirthExit',
]);

// 一轮追踪可能连发好几个事件，但只留一个：同一轮里顺位低的不盖掉顺位高的（数字大的优先）。
// 破水 ＞ 套子破裂、撑爆 ＞ 破处 ＞ 射精 ＞ 插入 ＞ 排卵、受精、着床等 ＞ 高潮 ＞ 两胎互动 ＞ 假宫缩。
const VISUAL_CUE_PRIORITY = Object.freeze({
  rupture: 8,
  afterbirthExit: 7.5,
  bloodyShow: 4.5,
  gestationLeak: 3.5,
  condomBreak: 7, condomOverflow: 7,
  ejaculate: 6, ejaculateCondom: 6,
  // 破处（1.6.0）一辈子只有一次，同一轮又射精时也留破处（实机：插入与射精几乎总在同一轮）
  deflower: 6.5,
  insert: 5, insertCondom: 5,
  ovulation: 4, fertilization: 4, spermStore: 4, spermRelease: 4, surrogacy: 4, chimera: 4, rebirth: 4, implantation: 4, implantationFailed: 4,
  orgasm: 3,
  siblingKick: 2, siblingShove: 2, siblingCuddle: 2,
  falseContraction: 1,
});
/** 多久以内发的事件算同一轮（一轮追踪的工具呼叫是连着套用的）；事件的 at 是套用当下的时间 */
export const VISUAL_CUE_ROUND_MS = 10000;

export function getVisualCuePriority(type) {
  return VISUAL_CUE_PRIORITY[type] || 0;
}

/** 1.7.5 演出参数白名单：分囊破水、外流、见红与产后组织要知道演哪个池、哪一件 */
const VISUAL_CUE_MEDIA = Object.freeze(['amniotic', 'egg', 'uterineMilk', 'symbiotic']);
export function normalizeVisualCuePayload(value) {
  if (!value || typeof value !== 'object') return null;
  const out = {};
  for (const key of ['poolKey', 'itemId', 'tissueType']) {
    if (typeof value[key] === 'string' && value[key].trim()) out[key] = value[key].trim().slice(0, 80);
  }
  if (VISUAL_CUE_MEDIA.includes(value.medium)) out.medium = value.medium;
  const amount = Number(value.amountMl);
  if (value.amountMl !== null && value.amountMl !== '' && Number.isFinite(amount) && amount >= 0) out.amountMl = amount;
  for (const key of ['withRupture', 'bloody']) if (typeof value[key] === 'boolean') out[key] = value[key];
  return Object.keys(out).length ? out : null;
}

/** 事件牵涉到的两胎（两胎互动用）：[动手的, 被动的] 的 embryoId；不是两个不同的整数就不记 */
function normalizeVisualCueFetuses(value) {
  if (!Array.isArray(value) || value.length !== 2) return null;
  const ids = value.map(Number);
  return ids.every(Number.isInteger) && ids[0] !== ids[1] ? ids : null;
}

export function setVisualCue(profile, type, { now = Date.now(), fetuses = null, payload = null, round = null } = {}) {
  if (!profile || typeof profile !== 'object' || !VISUAL_CUE_TYPES.includes(type)) return null;
  const current = profile.visualCue;
  // 同一轮里顺位比现有的低：不盖。旧存档的事件没有 at，一律当成上一轮的。
  // 1.7.5 第四阶段：两边都带工具批次 round 时以批次为准，否则照 10 秒窗
  const batch = typeof round === 'string' && round ? round.slice(0, 64) : null;
  const sameRound = current && (batch && typeof current.round === 'string'
    ? current.round === batch
    : Number.isFinite(current.at) && now - current.at >= 0 && now - current.at < VISUAL_CUE_ROUND_MS);
  if (sameRound && getVisualCuePriority(type) < getVisualCuePriority(current.type)) return current;
  const seq = Number.isInteger(current?.seq) ? current.seq + 1 : 1;
  const pair = normalizeVisualCueFetuses(fetuses);
  const extra = normalizeVisualCuePayload(payload);
  profile.visualCue = { type, seq, at: now, ...(batch ? { round: batch } : {}), ...(pair ? { fetuses: pair } : {}), ...(extra ? { payload: extra } : {}) };
  return profile.visualCue;
}

function normalizeVisualCue(value) {
  if (!value || typeof value !== 'object' || !VISUAL_CUE_TYPES.includes(value.type)) return null;
  if (!(Number.isInteger(value.seq) && value.seq > 0)) return null;
  const pair = normalizeVisualCueFetuses(value.fetuses);
  const extra = normalizeVisualCuePayload(value.payload);
  return { type: value.type, seq: value.seq, ...(Number.isFinite(value.at) ? { at: value.at } : {}),
    ...(typeof value.round === 'string' && value.round ? { round: value.round.slice(0, 64) } : {}), ...(pair ? { fetuses: pair } : {}), ...(extra ? { payload: extra } : {}) };
}

export function normalizeCharacterPsychologyState(characterState) {
  if (!characterState || typeof characterState !== 'object') return characterState;
  if (!characterState.profile || typeof characterState.profile !== 'object') return characterState;
  normalizeCharacterBloodlines(characterState);
  characterState.profile.psychology = normalizePsychologyState(characterState.profile.psychology);
  characterState.profile.experience = normalizeExperience(characterState.profile.experience);
  characterState.profile.cognitionRecords = normalizeCognitionRecords(characterState.profile.cognitionRecords);
  for (const [key, normalize] of [['belief', normalizeBelief], ['lastExam', normalizeLastExam]]) {
    if (characterState.profile[key] === undefined) continue;
    const value = normalize(characterState.profile[key]);
    if (value) characterState.profile[key] = value;
    else delete characterState.profile[key];
  }
  for (const child of (characterState.profile.children || [])) {
    if (child.selectedFather === undefined) child.selectedFather = null;
    if (child.paternityClaims !== undefined) child.paternityClaims = normalizePaternityClaims(child.paternityClaims);
  }
  characterState.profile.skills = normalizeSkillList(characterState.profile.skills);
  characterState.profile.talents = normalizeTalentList(characterState.profile.talents);
  characterState.profile.skillHistory = normalizeSkillHistory(characterState.profile.skillHistory);
  characterState.profile.visualCue = normalizeVisualCue(characterState.profile.visualCue);
  characterState.profile.base = characterState.profile.base && typeof characterState.profile.base === 'object'
    ? characterState.profile.base
    : {};
  const penetrationState = ['idle', 'inserted', 'spent'].includes(characterState.profile.base.penetrationState)
    ? characterState.profile.base.penetrationState
    : 'idle';
  const penetrationSource = String(characterState.profile.base.penetrationSource || '').trim();
  characterState.profile.base.penetrationState = penetrationState !== 'idle' && penetrationSource
    ? penetrationState
    : 'idle';
  characterState.profile.base.penetrationSource = characterState.profile.base.penetrationState === 'idle'
    ? null
    : penetrationSource;
  // 体型契合只在插入期间有意义；来源换人或拔出后的残留一律清掉
  const penetrationFit = characterState.profile.base.penetrationFit;
  if (penetrationFit !== undefined && (characterState.profile.base.penetrationState === 'idle'
    || !penetrationFit || typeof penetrationFit !== 'object' || penetrationFit.male !== characterState.profile.base.penetrationSource)) {
    characterState.profile.base.penetrationFit = null;
  }
  // 剑锁住（1.6.0）：只在射精后、还没拔出时留着
  if (characterState.profile.base.penetrationLocked !== undefined
    && !(characterState.profile.base.penetrationLocked === true && characterState.profile.base.penetrationState === 'spent')) {
    delete characterState.profile.base.penetrationLocked;
  }
  // 育儿袋（1.6.0）：注册时决定的布林，没填照种族
  if (characterState.profile.base.pouch !== undefined && typeof characterState.profile.base.pouch !== 'boolean') {
    delete characterState.profile.base.pouch;
  }
  // 育儿袋里的幼体（1.6.0）：只在产后恢复期留着，格式不对就不存
  const pouchBrood = characterState.profile.base.pouchBrood;
  if (pouchBrood !== undefined && !(characterState.profile.base.stage === '产后恢复' && pouchBrood && typeof pouchBrood === 'object'
    && Number(pouchBrood.count) >= 1 && ['fetus', 'egg', 'blob'].includes(pouchBrood.kind))) {
    delete characterState.profile.base.pouchBrood;
  }
  // 肛门那一格（1.6.0）：肛门分开的布局才有；开发中用过的 penetrationChannel=anal（产道那一格插着肛门）搬过来
  const pbase = characterState.profile.base;
  if (pbase.penetrationChannel === 'anal' && pbase.penetrationState !== 'idle' && pbase.penetrationSource && !pbase.analPenetration) {
    pbase.analPenetration = {
      state: pbase.penetrationState, source: pbase.penetrationSource, condom: pbase.penetrationCondom === true,
      ...(pbase.penetrationLocked === true ? { locked: true } : {}), ...(pbase.penetrationFit ? { fit: pbase.penetrationFit } : {}),
    };
    Object.assign(pbase, { penetrationState: 'idle', penetrationSource: null, penetrationCondom: false, penetrationFit: null });
    delete pbase.penetrationLocked;
  }
  const slot = pbase.analPenetration;
  if (slot !== undefined && !(slot && typeof slot === 'object' && ['inserted', 'spent'].includes(slot.state) && String(slot.source || '').trim()
    && !['cloaca', 'anal'].includes(normalizeOutletLayout(pbase.outletLayout) || getRaceOutletLayout(pbase.race || '人类', pbase.bloodline || null, null, null, pbase)))) {
    delete pbase.analPenetration;
  }
  // 产道那一格的通道只剩双剑双穴（both），只在插入期间留着；肛内残精是非负数，没有就不存
  if (pbase.penetrationState === 'idle' || pbase.penetrationChannel !== 'both') {
    delete pbase.penetrationChannel;
  }
  const analSemen = Number(characterState.profile.base.analSemen);
  if (characterState.profile.base.analSemen !== undefined && !(Number.isFinite(analSemen) && analSemen > 0)) {
    delete characterState.profile.base.analSemen;
  }
  // 外口布局（1.6.0）：选填，没填照种族；认不得的值不存
  if (characterState.profile.base.outletLayout !== undefined) {
    const outletLayout = normalizeOutletLayout(characterState.profile.base.outletLayout);
    if (outletLayout) characterState.profile.base.outletLayout = outletLayout;
    else delete characterState.profile.base.outletLayout;
  }
  if (characterState.profile.childSource && typeof characterState.profile.childSource === 'object' && !Array.isArray(characterState.profile.childSource)) {
    const motherName = String(characterState.profile.childSource.motherName || '').trim();
    const childIndex = Number(characterState.profile.childSource.childIndex);
    if (motherName && Number.isInteger(childIndex) && childIndex >= 0) {
      const normalizedChildSource = {
        motherName,
        childIndex,
      };
      if (Array.isArray(characterState.profile.childSource.inheritedTalents)) {
        normalizedChildSource.inheritedTalents = normalizeTalentList(characterState.profile.childSource.inheritedTalents);
      }
      characterState.profile.childSource = normalizedChildSource;
    } else {
      delete characterState.profile.childSource;
    }
  }
  if (Array.isArray(characterState.profile.children)) {
    characterState.profile.children = characterState.profile.children.map((child) => ({ ...child, talents: normalizeTalentList(child?.talents) }));
  }
  if (Array.isArray(characterState.profile.pregnant?.fetuses)) {
    characterState.profile.pregnant.fetuses = characterState.profile.pregnant.fetuses
      .map((fetus) => normalizeFetalHealthFields({ ...fetus, talents: normalizeTalentList(fetus?.talents) }));
  }
  if (characterState.profile.pregnant && typeof characterState.profile.pregnant === 'object') {
    characterState.profile.pregnant.fetalEvents = normalizeFetalEventList(characterState.profile.pregnant.fetalEvents);
  }
  // 1.3.0 起母胎互动工具移除，它的每小时冷却也不再使用；两胎互动改用 siblingInteractionUsed
  if (characterState.profile.cooldown && typeof characterState.profile.cooldown === 'object') {
    delete characterState.profile.cooldown.maternalFetalInteractionUsed;
  }
  characterState.profile.wardrobe = normalizeWardrobeState(characterState.profile.wardrobe);
  characterState.profile.outfit = normalizeOutfitState(characterState.profile.outfit, characterState.profile.wardrobe);
  const metabolism = characterState.profile.metabolism;
  const pregnant = characterState.profile.pregnant;
  if (
    pregnant?.blockage?.key
    && pregnant.blockage.key === pregnant.acceleration?.key
  ) {
    pregnant.acceleration = null;
  }
  normalizeSpeedFields(characterState.profile);
  if (pregnant && typeof pregnant === 'object') {
    // 1.7.6：扩容换成妊娠增益；增益与阻塞、快积不能落在同一项需求
    delete pregnant.expansion;
    if (pregnant.boons) {
      const boons = normalizePregnancyBoons(pregnant.boons);
      const taken = [pregnant.blockage?.key, pregnant.acceleration?.key];
      if (boons?.need && getBoonConflictKeys(boons.need.key).some((key) => taken.includes(key))) delete boons.need;
      pregnant.boons = boons && (boons.need || boons.halo) ? boons : null;
    }
  }
  if (metabolism && typeof metabolism === 'object' && !Array.isArray(metabolism)) {
    for (const key of ['sleep', 'milk', 'odor', 'companionship', 'excretion', 'hunger', 'urine', 'stool', 'food', 'thirst']) {
      if (metabolism[key] === undefined) continue;
      metabolism[key] = sanitizeNumber(metabolism[key], { min: 0, max: 150 }) ?? 0;
    }
    // 合计的容量与同步记号（引擎写的）跟着夹回，否则会被当成有人改过合计值
    for (const key of ['excretionCap', 'hungerCap', 'excretionSynced', 'hungerSynced']) {
      if (Number(metabolism[key]) > 150) metabolism[key] = 150;
    }
    if (metabolism.flux !== undefined) metabolism.flux = sanitizeNumber(metabolism.flux, { min: -150, max: 150 }) ?? 0;
  }
  return characterState;
}

export function getVitalityInitByLevel(level) {
  return VITALITY_CAPS[clampLevel(level)] || VITALITY_CAPS[4];
}

export function getPsyStressInitByLevel(level) {
  return Math.floor((PSY_STRESS_CAPS[clampLevel(level)] || PSY_STRESS_CAPS[4]) / 2);
}

function randomInt(min, max) {
  const nextMin = Math.ceil(min);
  const nextMax = Math.floor(max);
  return Math.floor(Math.random() * (nextMax - nextMin + 1)) + nextMin;
}

/**
 * 注册时的初始月经阶段。先按「乏情期占整季的时间比例」决定是否正在乏情：天使一年有八成多在乏情，
 * 不能一注册就是发情期。不在乏情时照旧从活动周期四期等机率抽，并抽本季已经跑完几轮。
 * bio 没有乏情天数的（人类与多数物种）不会抽到乏情期。
 *
 * phase（0～1，见 season_phase.js）：同族对齐。有季节时由相位决定在不在乏情、乏情第几天、本季第几轮；
 * 这一轮里落在哪一期、第几天仍随机，排卵日不会整齐划一。没有季节的物种忽略 phase。
 */
export function deriveMenstrualStageState(bio = {}, random = Math.random, { phase = null } = {}) {
  const ratio = Math.max(0.1, Math.min(20, Number(bio?.menstrualLengthRatio) || 1));
  const dormancy = Math.max(0, Number(bio?.dormancyDays) || 0);
  const cycles = Math.max(1, Math.round(Number(bio?.seasonCycles) || 1));
  const cycleLength = Object.values(MENSTRUAL_STAGE_DAYS).reduce((sum, days) => sum + days * ratio, 0);
  const activeSeason = cycleLength * cycles;
  const stages = Object.keys(MENSTRUAL_STAGE_DAYS);
  const pickActive = () => {
    const stage = stages[Math.min(stages.length - 1, Math.floor(random() * stages.length))];
    return { stage, days: Math.floor(random() * (MENSTRUAL_STAGE_DAYS[stage] + 1)) };
  };
  const aligned = Number(phase);
  if (dormancy > 0 && phase !== null && Number.isFinite(aligned)) {
    const t = Math.max(0, Math.min(0.999999, aligned)) * (activeSeason + dormancy);
    if (t >= activeSeason) {
      return { stage: DORMANCY_STAGE, days: Math.min(Math.max(0, Math.ceil(dormancy) - 1), Math.floor(t - activeSeason)), seasonCycle: 0 };
    }
    return { ...pickActive(), seasonCycle: Math.min(cycles - 1, Math.floor(t / cycleLength)) };
  }
  if (dormancy > 0 && random() * (activeSeason + dormancy) >= activeSeason) {
    return { stage: DORMANCY_STAGE, days: Math.floor(random() * dormancy), seasonCycle: 0 };
  }
  const picked = pickActive();
  return { ...picked, seasonCycle: dormancy > 0 ? Math.min(cycles - 1, Math.floor(random() * cycles)) : 0 };
}

export function derivePregnancyStageState(pregnantDays, gestationSpeed = 1, { extensionUntilDays = null, rightContinuous = false } = {}) {
  const actualPregnantDays = Math.max(0, Number(pregnantDays) || 0);
  const speed = Math.max(0.1, Number(gestationSpeed) || 1);
  // 延产期按到期日黏住，不随孕日推回逾期；到期与否由时间推进处理（到期就进产兆前驱并清掉到期日）
  if (extensionUntilDays !== null && extensionUntilDays !== undefined && Number.isFinite(Number(extensionUntilDays))) {
    return { stage: '延产期', days: Math.max(0, actualPregnantDays - POSTTERM_START_DAYS) };
  }
  const stageNames = ['胚前期', '孕早期', '孕中期', '孕晚期', '临产期'];
  let totalPregnancyDays = 0;
  for (const stageName of stageNames) totalPregnancyDays += PREGNANCY_STAGE_DAYS[stageName] / speed;

  const atBoundary = (value) => Math.abs(actualPregnantDays - value)
    <= 32 * Number.EPSILON * Math.max(1, actualPregnantDays, value);
  if (actualPregnantDays > totalPregnancyDays || (rightContinuous && atBoundary(totalPregnancyDays))) {
    return {
      stage: '逾期',
      days: actualPregnantDays - totalPregnancyDays,
    };
  }

  let stage = '胚前期';
  let baseDays = 0;
  let currentStageDays = 0;
  for (const stageName of stageNames) {
    const stageLimit = PREGNANCY_STAGE_DAYS[stageName] / speed;
    const nextBaseDays = baseDays + stageLimit;
    // 实验生殖时间线在边界已完成换段；默认模式保留阶段末端仍归旧阶段的行为。
    const inside = rightContinuous ? actualPregnantDays < nextBaseDays && !atBoundary(nextBaseDays)
      : actualPregnantDays >= baseDays && actualPregnantDays <= nextBaseDays;
    if (inside) {
      stage = stageName;
      currentStageDays = actualPregnantDays - baseDays;
      break;
    }
    baseDays = nextBaseDays;
  }
  return { stage, days: currentStageDays };
}

export function getGestationSpeciesSpeed(profile) {
  const baseSpeed = Number(profile?.bio?.gestationSpeciesSpeed);
  if (Number.isFinite(baseSpeed) && baseSpeed > 0) return Math.max(GESTATION_SPEED_MIN, Math.min(GESTATION_SPEED_MAX, baseSpeed));
  return 1;
}

export function getGestationModifierMultiplier(profile) {
  const multiplier = Number(profile?.bio?.gestationModifierMultiplier);
  if (Number.isFinite(multiplier) && multiplier >= 0) return Math.max(0, Math.min(GESTATION_MODIFIER_MAX, multiplier));
  return 1;
}

export function getGestationEffectiveSpeed(profile) {
  const hasSpeciesSpeed = Number.isFinite(Number(profile?.bio?.gestationSpeciesSpeed));
  const hasModifierMultiplier = Number.isFinite(Number(profile?.bio?.gestationModifierMultiplier));
  if (hasSpeciesSpeed || hasModifierMultiplier) {
    return resolveGestationSpeed(profile, getGestationSpeciesSpeed(profile) * getGestationModifierMultiplier(profile));
  }
  const effectiveSpeed = Number(profile?.bio?.gestationEffectiveSpeed);
  return resolveGestationSpeed(profile, Number.isFinite(effectiveSpeed) && effectiveSpeed >= 0 ? effectiveSpeed : 1);
}

/** 个体倍率与具名状态（1.7.6）：缺值＝1 不补，只整理写坏的 */
function normalizeSpeedFields(profile) {
  if (profile.speedStates !== undefined) {
    profile.speedStates = normalizeSpeedStates(profile.speedStates);
    if (!profile.speedStates.length) delete profile.speedStates;
  }
  const bio = profile.bio;
  if (!bio || typeof bio !== 'object') return;
  for (const [key, max] of [['laborSpeedMultiplier', LABOR_SPEED_MAX], ['needSpeedMultiplier', NEED_SPEED_MAX]]) {
    if (bio[key] === undefined) continue;
    const value = bio[key] === null || bio[key] === '' ? NaN : Number(bio[key]);
    if (!Number.isFinite(value) || value < 0 || value === 1) delete bio[key];
    else bio[key] = Math.min(max, value);
  }
  if (bio.gestationTargetDays !== undefined) {
    const days = normalizeTargetDays(bio.gestationTargetDays);
    if (days === null) delete bio.gestationTargetDays;
    else bio.gestationTargetDays = days;
  }
}

/** 载入、回溯时把已经过期的增益拿掉；now 是这组角色自己所在的系统时钟（聊天本体或那一层快照） */
function dropExpiredEffects(characters, now) {
  for (const character of Object.values(characters || {})) dropExpiredBoons(character?.profile, Number(now) || 0);
}

export function syncCharacterStageFromProfile(characterState, { seasonPhase = null } = {}) {
  const next = characterState;
  const profile = next?.profile || {};
  const base = profile.base || {};
  const pregnant = profile.pregnant || {};
  const bio = profile.bio || {};
  const fetuses = Array.isArray(pregnant.fetuses) ? pregnant.fetuses : [];
  const currentStage = String(base.stage || '');

  if (fetuses.length > 0) {
    const pregnantDays = Math.max(0, Number(pregnant.pregnantDays) || 0);
    const effectivePregnantDays = Math.max(0, Number(pregnant.effectivePregnantDays) || 0);
    // 刚移入／刚受精时 fertilizationDays 可以正好是 0；只要产科孕日仍为 0，就尚未着床。
    if (pregnantDays <= 0 && effectivePregnantDays <= 0) {
      const fallbackStage = PREGNANCY_STAGES.includes(currentStage) ? '排卵期' : currentStage;
      next.profile.base = {
        ...base,
        stage: fallbackStage || '排卵期',
        days: Math.max(0, Number(base.days) || 0),
      };
      return next;
    }

    if (currentStage === '产兆前驱' || LABOR_STAGES.includes(currentStage)) {
      next.profile.base = {
        ...base,
        days: Math.max(0, Number(base.days) || 0),
      };
      return next;
    }

    const derived = derivePregnancyStageState(pregnant.effectivePregnantDays, 1,
      { ...pregnant, rightContinuous: true });
    next.profile.base = {
      ...base,
      stage: derived.stage,
      days: derived.days,
    };
    return next;
  }

  if (
    MENSTRUAL_STAGES.includes(currentStage)
    || currentStage === '假孕期'
    || currentStage === '产兆前驱'
    || currentStage === '产后恢复'
    || LABOR_STAGES.includes(currentStage)
    || currentStage === '无经期'
    || currentStage === '未激活'
    // 胎内回归的过渡阶段：不列进来会掉到下面的 deriveMenstrualStageState，
    // 被重设成月经阶段，回归状态就此消失
    || currentStage === '回归期'
  ) {
    next.profile.base = {
      ...base,
      days: Math.max(0, Number(base.days) || 0),
    };
    return next;
  }

  const derived = deriveMenstrualStageState(next.profile.bio, Math.random, { phase: seasonPhase });
  next.profile.base = {
    ...base,
    stage: derived.stage,
    days: derived.days,
    seasonCycle: derived.seasonCycle,
  };
  return next;
}

export function getContextSafe() {
  return getHostContext();
}

export function cloneValue(value) {
  if (typeof globalThis.structuredClone === 'function') return globalThis.structuredClone(value);
  return JSON.parse(JSON.stringify(value));
}

function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function createSnapshotDeleteSentinel() {
  return { [SNAPSHOT_DELETE_SENTINEL_KEY]: true };
}

function isSnapshotDeleteSentinel(value) {
  return isPlainObject(value) && value[SNAPSHOT_DELETE_SENTINEL_KEY] === true;
}

function createSnapshotArrayAppendPatch(previousList, nextList) {
  if (!Array.isArray(previousList) || !Array.isArray(nextList)) return null;
  if (nextList.length <= previousList.length) return null;
  for (let index = 0; index < previousList.length; index += 1) {
    if (!areSnapshotArrayItemsEqual(previousList[index], nextList[index])) return null;
  }
  return {
    [SNAPSHOT_ARRAY_APPEND_KEY]: true,
    length: previousList.length,
    items: cloneValue(nextList.slice(previousList.length)),
  };
}

function isSnapshotArrayAppendPatch(value) {
  return isPlainObject(value)
    && value[SNAPSHOT_ARRAY_APPEND_KEY] === true
    && Number.isInteger(value.length)
    && Array.isArray(value.items);
}

function applySnapshotArrayAppendPatch(previousValue, patch) {
  const base = Array.isArray(previousValue) ? cloneValue(previousValue).slice(0, Math.max(0, patch.length)) : [];
  return base.concat(cloneValue(patch.items));
}

function areSnapshotArrayItemsEqual(left, right) {
  if (left === right) return true;
  return JSON.stringify(left) === JSON.stringify(right);
}

function areSnapshotArraysEqual(left, right) {
  if (!Array.isArray(left) || !Array.isArray(right)) return false;
  if (left.length !== right.length) return false;
  for (let index = 0; index < left.length; index += 1) {
    if (!areSnapshotArrayItemsEqual(left[index], right[index])) return false;
  }
  return true;
}

/**
 * 孩子记录的稳定标识。此前只能用「母亲名 + children 阵列索引」引用，
 * 改名或搬移孩子都会让引用失联（搬移时得手动修正索引）。
 * 有了 id，血缘关系图与注册来源都能靠它连线。
 */
export function createChildId() {
  return `c-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function createEmptyChatState() {
  return {
    schemaVersion: CHAT_STATE_SCHEMA_VERSION,
    lastAttemptedSignature: '',
    lastProcessedSignature: '',
    // 失败当下「整段对话」的签名，用来判断是否该挡下自动重试
    lastFailedChatSignature: '',
    lastRunAt: 0,
    sceneSummary: '',
    minutesPassed: 0,
    skillBaselinePrompt: '',
    skillCatalog: [],
    nextSkillId: 1,
    cardSkillSeedApplied: false,
    // null-proto：角色名直接作键，模型吐出 constructor/toString/__proto__ 之类的名字时
    // 不会取到继承来的内建属性（那会让本该 skip 的调用变成拿函数当角色对象崩掉）
    characters: Object.create(null),
    // 精方档案（scripts/sires.js），同样 null-proto、名字作键
    sires: createEmptySires(),
    // 停用的身体档（1.5.1 性转）：失去子宫的卵方、失去阴茎的精方，保留不删、换回来时恢复；不追踪、不进提示词
    dormant: { characters: {}, sires: {} },
    lastRawResult: null,
    lastOperationLogs: [],
    snapshots: [],
  };
}

export function createDefaultFemaleState(name = '') {
  const vitalityLevel = 4;
  const psyStressLevel = 4;
  const character = {
    name: String(name || '').trim(),
    initialized: false,
    profile: {
      visualCue: null,
      cooldown: {
        orgasmOvulationUsed: false,
        naturalOvulationUsed: false,
        pregnancyPressureWarning: false,
        siblingInteractionUsed: false,
      },
      base: {
        isHere: true,
        // 自理档位（1.6.2 叙事导演）：镜头外拖到哪一级才处理；注册时照角色卡判断
        selfCareLevel: 'normal',
        days: 0,
        fertilizationDays: 0,
        latestSexDays: null,
        penetrationState: 'idle',
        penetrationSource: null,
        age: null,
        stage: null,
        race: '人类',
        derivedType: null,
        sperms: [],
        eggs: 0,
        // 卵子品质（1.5.3）：个人基准、这一轮的卵、这一轮的周期长度系数
        eggQuality: 1,
        cycleEggQuality: 1,
        cycleLengthFactor: 1,
        libido: 0,
        uterinePressure: 0,
        vitality: getVitalityInitByLevel(vitalityLevel),
        psyStress: getPsyStressInitByLevel(psyStressLevel),
        vitalityLevel,
        psyStressLevel,
        uterineAtony: 0,
        // 宫脱（1.6.0，prolapse.js）：0–4，整数部分是分级
        prolapse: 0,
        seasonCycle: 0,
        // 鞘偏移（1.2.4）：实际舒适的深度，−1～+1
        sheathOffset: 0,
        // 身体基准与倾向（1.3.1，maternal_body.js）：体重、胸、臀、母体倾向、胸臀增长倾向；注册时再按角色卡或抽样填
        ...createBodyBaseFields(),
      },
      pregnant: {
        pregnantDays: 0,
        effectivePregnantDays: 0,
        laborHours: 0,
        effectiveLaborHours: 0,
        laborPhase: null,
        laborBirthNumber: 0,
        deliveredCount: 0,
        extensionCount: 0,
        extensionUntilDays: null,
        presentingEmbryoId: null,
        laborPain: 0,
        prodromalOriginStage: null,
        prodromalRemainingHours: 0,
        prodromalDelayProgressHours: 0,
        fetusesCount: 0,
        fetalEnergyDrain: 0,
        blockage: null,
        acceleration: null,
        boons: null,
        fetuses: [],
      },
      experience: {
        virginity: null,
        latestSexPartner: null,
        emotionalMates: [],
        marriageMates: [],
        pregnantExperience: 0,
        naturalBirthExperience: 0,
        surgicalBirthExperience: 0,
        miscarriageExperience: 0,
        abortionExperience: 0,
      },
      psychology: {
        mens: buildEmptyPsychologyGroup(PSY_MENS_FIELDS, PSY_MENS_BOOL_FIELDS),
        preg: buildEmptyPsychologyGroup(PSY_PREG_FIELDS, PSY_PREG_BOOL_FIELDS),
        stageProfiles: {},
      },
      cognitionRecords: [],
      children: [],
      skills: [],
      talents: [],
      skillHistory: [],
      diary: [],
      bio: {
        menstrualLengthRatio: 1.0,
        dormancyDays: 0,
        seasonCycles: 1,
        gestationSpeciesSpeed: 1.0,
        gestationEffectiveSpeed: 1.0,
        gestationModifierMultiplier: 1.0,
        gestationModifierName: '',
        gestationModifierDescription: '',
        birthDifficulty: 1.0,
        breedTolerance: 1.0,
        impregnationDifficulty: 1.0,
        orgasmOvulationAmount: 1,
        identicalProbability: 5,
        recoveryDays: 56,
      },
      metabolism: {
        excretion: 0,
        hunger: 0,
        sleep: 0,
        milk: 0,
        odor: 0,
        companionship: 0,
        flux: 0,
      },
      descriptions: {
        normalDescription: [],
        pregnantDescription: [],
      },
      wardrobe: {
        enabled: true,
        items: [createDefaultWardrobeItem()],
      },
      outfit: {
        mainItemId: null,
        accessoryItemIds: [],
        transientItems: [],
        wearState: DEFAULT_WEAR_STATE,
        pregFit: null,
      },
      notify: {
        firstly: '',
        secondly: '',
        thirdly: '',
      },
      immune: {
        metabolism: false,
        miscarriage: false,
        realisticLabor: false,
        crossSpecies: false,
        // 痛即为爽（1.4.2）：天生把分娩、妊娠、月经的痛感受为快感，只改描写
        painPleasure: false,
        // 产乳体质（1.5.4）：不怀孕也能产奶，与孕期、产后叠加
        lactating: false,
        // 宫脱免疫（1.6.0）：宫压、产程、插入、剧情都不会让子宫脱垂
        prolapse: false,
      },
      // 显示用的外观（1.4.3）：孕体特写的肤色、乳头色、乳晕大小、肚脐、妊娠纹，null 照预设；只给画面用，不送提示词
      display: { skinColor: null, nippleColor: null, nippleSize: null, navel: null, navelSize: null, stretchMarks: null, anusShape: null, vulvaMaturity: null, vulvaTraces: null },
    },
  };
  return syncCharacterStageFromProfile(normalizeCharacterPsychologyState(character));
}

/**
 * 回复格式：模型怎么交回结果。
 * - plain：原生聊天消息，正文写一段 JSON，不带额外参数，任何渠道都能用。
 * - formatted：格式化输出，请求附加 response_format.json_object，能减少掉格式，渠道不支持时回 400 会去掉重送。
 * - tools：工具调用退回原生消息（见 native_tools.js），对较新的模型有帮助；禁止代码用途的公益站不要选。
 *   工具调用不成时退回的文本请求、以及没有工具的流程按原生聊天消息发。
 * - tools_formatted：工具调用退回格式化输出，同 tools，但上面那些文本请求按格式化输出发。
 */
export const REPLY_FORMATS = Object.freeze({ PLAIN: 'plain', FORMATTED: 'formatted', TOOLS: 'tools', TOOLS_FORMATTED: 'tools_formatted' });

/** 回复格式是否先试工具调用 */
export function usesNativeToolCalls(replyFormat) {
  return replyFormat === REPLY_FORMATS.TOOLS || replyFormat === REPLY_FORMATS.TOOLS_FORMATTED;
}

/**
 * 按旧设定推断：旧「格式化输出」开关（formattedOutputV4）关着的是 plain，
 * 勾了「工具调用」（nativeToolCalls）的是 tools，工具调用又勾了「退回时用格式化输出」（toolFallbackFormatted）
 * 的是 tools_formatted，其余沿用旧版默认的 formatted
 */
export function normalizeReplyFormat(value, legacy = null) {
  if (value === REPLY_FORMATS.TOOLS && legacy?.toolFallbackFormatted === true) return REPLY_FORMATS.TOOLS_FORMATTED;
  if (Object.values(REPLY_FORMATS).includes(value)) return value;
  if (legacy?.nativeToolCalls === true) return REPLY_FORMATS.TOOLS;
  if (legacy?.formattedOutputV4 === false) return REPLY_FORMATS.PLAIN;
  return REPLY_FORMATS.FORMATTED;
}

const API_PROFILE_LIMIT = 30;
const API_PROFILE_FIELDS = Object.freeze([
  'apiUrl', 'apiFormat', 'apiKey', 'model', 'temperatureMode', 'temperature', 'reasoningEffort', 'replyFormat',
  // 主线复制的字数上限要跟着这组 API 的上下文大小走
  'mainflowCopyCharLimit',
]);

/**
 * 已命名的连接配置组：名称唯一（去头尾空白后比对）。
 * 保存系统页分隔线以上的整段连接设定：端点、格式、Key、模型、温度、思考强度与回复格式
 */
/**
 * 追踪周期：每 N 条 AI 回复自动追踪一次。
 * 1（预设）＝每次 AI 回复后都更新，与原行为一致；2 以上则攒够 N 条才发一次请求，
 * 中间只待命，省下逐楼请求。「立即分析当前对话」不受这个限制。
 */
export function normalizeAutoTrackEveryReplies(value) {
  if (value === undefined || value === null || value === '') return 1;
  const number = Number(value);
  if (!Number.isFinite(number)) return 1;
  return Math.min(20, Math.max(1, Math.floor(number)));
}

/** 主线复制字数上限：缺值用预设 40 万，0 表示不限，其余至少 1 万字（与 api.js 的解析一致） */
export function normalizeMainflowCopyCharLimit(value) {
  if (value === undefined || value === null || value === '') return 400000;
  const number = Number(value);
  if (!Number.isFinite(number)) return 400000;
  return number <= 0 ? 0 : Math.max(10000, Math.floor(number));
}

export function normalizeApiProfiles(list) {
  const seen = new Set();
  const profiles = [];
  for (const entry of (Array.isArray(list) ? list : [])) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
    const name = String(entry.name || '').trim().slice(0, 40);
    if (!name || seen.has(name)) continue;
    seen.add(name);
    profiles.push({
      name,
      apiUrl: String(entry.apiUrl || '').trim(),
      apiFormat: normalizeApiFormat(entry.apiFormat),
      apiKey: String(entry.apiKey || '').trim(),
      model: String(entry.model || '').trim(),
      temperatureMode: normalizeTemperatureMode(entry.temperatureMode),
      temperature: resolveUserTemperature(entry),
      reasoningEffort: normalizeReasoningEffort(entry.reasoningEffort),
      replyFormat: normalizeReplyFormat(entry.replyFormat, entry),
      mainflowCopyCharLimit: normalizeMainflowCopyCharLimit(entry.mainflowCopyCharLimit),
    });
    if (profiles.length >= API_PROFILE_LIMIT) break;
  }
  return profiles;
}

/** 以当前连接设定新增或覆盖同名配置组，回传是否为覆盖 */
export function saveApiProfile(settings, name) {
  const trimmed = String(name || '').trim().slice(0, 40);
  if (!trimmed) throw new Error('请先输入配置组名称');
  const profiles = normalizeApiProfiles(settings.apiProfiles);
  const index = profiles.findIndex((profile) => profile.name === trimmed);
  if (index < 0 && profiles.length >= API_PROFILE_LIMIT) throw new Error(`最多保存 ${API_PROFILE_LIMIT} 组`);
  const profile = { name: trimmed, ...Object.fromEntries(API_PROFILE_FIELDS.map((field) => [field, settings[field]])) };
  if (index >= 0) profiles[index] = profile;
  else profiles.push(profile);
  settings.apiProfiles = normalizeApiProfiles(profiles);
  return index >= 0;
}

/** 把配置组套回当前连接设定；换端点后旧的模型列表不再适用，一并清空 */
export function applyApiProfile(settings, name) {
  const profile = normalizeApiProfiles(settings.apiProfiles).find((entry) => entry.name === String(name || '').trim());
  if (!profile) throw new Error('找不到这个配置组');
  for (const field of API_PROFILE_FIELDS) settings[field] = profile[field];
  settings.modelOptions = [];
  return profile;
}

export function deleteApiProfile(settings, name) {
  const trimmed = String(name || '').trim();
  const profiles = normalizeApiProfiles(settings.apiProfiles);
  const next = profiles.filter((profile) => profile.name !== trimmed);
  if (next.length === profiles.length) throw new Error('找不到这个配置组');
  settings.apiProfiles = next;
}

/** 着衣系统总开关：关闭时衣柜页、注册着衣页与 tracker 的衣柜工具、说明、状态全部停用，资料保留 */
export function isWardrobeSystemEnabled(settings) {
  return settings?.wardrobeSystemEnabled !== false;
}

/** 技能系统总开关：关闭时技能页、注册技能页与 tracker 的技能工具、图鉴、说明、技能／天赋状态全部停用，资料保留 */
export function isSkillSystemEnabled(settings) {
  return settings?.skillSystemEnabled !== false;
}

export function normalizeDiaryRecentLimit(value) {
  const limit = Number(value);
  return Math.max(0, Math.min(20, Math.floor(Number.isFinite(limit) ? limit : DEFAULT_SETTINGS.diaryRecentLimit)));
}

export function isDiarySystemEnabled(settings) {
  return normalizeDiaryRecentLimit(settings?.diaryRecentLimit) > 0;
}

/**
 * 世界书模式只有主流（宿主触发的条目，可排除）与参考（只送手动勾选的条目）。
 * 1.1.6 起拿掉的「正常模式」（送全部启用条目再排除）并入主流模式，排除名单照旧沿用。
 */
export function normalizeWorldbookMode(value) {
  return String(value || '').trim() === 'allowlist_all' ? 'allowlist_all' : 'mainflow';
}

export function getSettings(ctx) {
  const root = getHostExtensionSettings(ctx);
  if (!root) throw new Error('[BS BioTracker] host extension settings are unavailable');
  let shouldSave = false;
  if (!root[MODULE_NAME]) root[MODULE_NAME] = cloneValue(DEFAULT_SETTINGS);
  const settings = root[MODULE_NAME];
  // 1.8.0：避孕药与事后药的成功率从世界基准搬进药物名录，只搬一次
  const repro = settings.reproductiveSettings;
  if (repro && typeof repro === 'object' && ('pillReliability' in repro || 'emergencyEffectiveness' in repro)) {
    const { pillReliability, emergencyEffectiveness, ...rest } = repro;
    settings.drugCatalog = moveContraceptiveRates(settings.drugCatalog, { pill: pillReliability, emergency: emergencyEffectiveness });
    settings.reproductiveSettings = rest;
    shouldSave = true;
  }
  const useHostChatStore = ['tauritavern', 'luker'].includes(getHostKind());
  if (useHostChatStore) {
    // TT/Luker 下 chatStates 与宿主 sidecar 绑定，属性描述符可能特殊（旧数据/宿主注入）。
    // 重定义失败不该拖垮整个设置读取——否则连主题切换这种纯 UI 操作都会「点了没反应」。
    try {
      const descriptor = Object.getOwnPropertyDescriptor(settings, 'chatStates');
      const runtimeChatStates = descriptor && descriptor.enumerable === false && settings.chatStates && typeof settings.chatStates === 'object'
        ? settings.chatStates
        : {};
      if (descriptor) delete settings.chatStates;
      Object.defineProperty(settings, 'chatStates', {
        value: runtimeChatStates,
        writable: true,
        configurable: true,
        enumerable: false,
      });
      if (!descriptor || descriptor.enumerable !== false) shouldSave = true;
    } catch (error) {
      console.warn('[BS BioTracker] unable to normalize chatStates for host store, continuing', error);
    }
  }
  // 1.1.6 前 enabled 只管自动追踪，关掉时注入照常；拆成总开关与自动追踪后，
  // 旧的「关」换成「总开关开、自动追踪关」，行为与更新前一样
  if (settings.autoTrackEnabled === undefined && settings.enabled === false) {
    settings.enabled = true;
    settings.autoTrackEnabled = false;
    shouldSave = true;
  }
  // 「回复格式」取代旧的「格式化输出」开关、「工具调用」与「退回时用格式化输出」勾选：先按旧值推断，再删掉旧键
  const replyFormat = normalizeReplyFormat(settings.replyFormat, settings);
  if (settings.replyFormat !== replyFormat) {
    settings.replyFormat = replyFormat;
    shouldSave = true;
  }
  for (const key of ['formattedOutputV4', 'nativeToolCalls', 'toolFallbackFormatted']) {
    if (Object.prototype.hasOwnProperty.call(settings, key)) {
      delete settings[key];
      shouldSave = true;
    }
  }
  for (const [key, value] of Object.entries(DEFAULT_SETTINGS)) {
    if (useHostChatStore && key === 'chatStates') continue;
    if (settings[key] === undefined) {
      settings[key] = cloneValue(value);
      shouldSave = true;
    }
  }
  if (!settings.chatStates || typeof settings.chatStates !== 'object') {
    settings.chatStates = {};
    shouldSave = true;
  }
  if (settings.trackerWorldbookMode !== normalizeWorldbookMode(settings.trackerWorldbookMode)) {
    settings.trackerWorldbookMode = normalizeWorldbookMode(settings.trackerWorldbookMode);
    shouldSave = true;
  }
  // 触发时机已固定为 AI 回复后（见 shouldTriggerForMessage），旧设定里的选项不再有作用
  if (Object.prototype.hasOwnProperty.call(settings, 'triggerTiming')) {
    delete settings.triggerTiming;
    shouldSave = true;
  }
  // 描述完整更新已改为固定规则（见 prompts/rules.js），旧开关不再有作用
  if (Object.prototype.hasOwnProperty.call(settings, 'requireFullDescriptionUpdates')) {
    delete settings.requireFullDescriptionUpdates;
    shouldSave = true;
  }
  // 旧版切卡时留下的临时键空壳（见 getChatState）：只清完全没有资料的，有内容的一律保留
  for (const key of Object.keys(settings.chatStates)) {
    if (PLACEHOLDER_CHAT_KEY_PATTERN.test(key) && isChatStateEffectivelyEmpty(settings.chatStates[key])) {
      delete settings.chatStates[key];
      shouldSave = true;
    }
  }
  if (!Array.isArray(settings.modelOptions)) {
    settings.modelOptions = [];
    shouldSave = true;
  }
  // 1.7.6：存着的是某一版旧原厂追踪提示就换新（旧句会把纯产检当照料、羊水导向 bsFetalEvent）；使用者改写过的不动
  if (settings.systemPrompt !== DEFAULT_SYSTEM_PROMPT && isLegacySystemPrompt(settings.systemPrompt)) {
    settings.systemPrompt = DEFAULT_SYSTEM_PROMPT;
    shouldSave = true;
  }
  // 1.5.1：还是旧预设（「至少三段」）的换成新预设；使用者改写过的不动
  if (!String(settings.diaryWritingPrompt || '').trim() || String(settings.diaryWritingPrompt).trim() === LEGACY_DIARY_WRITING_PROMPT) {
    settings.diaryWritingPrompt = DEFAULT_DIARY_WRITING_PROMPT;
    shouldSave = true;
  }
  const diaryRecentLimit = normalizeDiaryRecentLimit(settings.diaryRecentLimit);
  if (settings.diaryRecentLimit !== diaryRecentLimit) {
    settings.diaryRecentLimit = diaryRecentLimit;
    shouldSave = true;
  }
  const rawApiTimeoutMs = Number(settings.apiTimeoutMs);
  const apiTimeoutMs = !Number.isFinite(rawApiTimeoutMs)
    ? DEFAULT_SETTINGS.apiTimeoutMs
    : (rawApiTimeoutMs <= 0 ? 0 : Math.max(1000, Math.min(1800000, Math.floor(rawApiTimeoutMs))));
  if (settings.apiTimeoutMs !== apiTimeoutMs) {
    settings.apiTimeoutMs = apiTimeoutMs;
    shouldSave = true;
  }
  const rawTrackerTokenBudget = Number(settings.trackerTokenBudget);
  const trackerTokenBudget = Math.max(500, Math.min(100000, Math.floor(Number.isFinite(rawTrackerTokenBudget) ? rawTrackerTokenBudget : DEFAULT_SETTINGS.trackerTokenBudget)));
  if (settings.trackerTokenBudget !== trackerTokenBudget) {
    settings.trackerTokenBudget = trackerTokenBudget;
    shouldSave = true;
  }
  const wombAnimation = settings.wombAnimation !== false;
  if (settings.wombAnimation !== wombAnimation) {
    settings.wombAnimation = wombAnimation;
    shouldSave = true;
  }
  const genitalDetail = settings.genitalDetail === true;
  if (settings.genitalDetail !== genitalDetail) {
    settings.genitalDetail = genitalDetail;
    shouldSave = true;
  }
  const narrativeDensity = normalizeNarrativeDensity(settings.narrativeDensity);
  if (settings.narrativeDensity !== narrativeDensity) {
    settings.narrativeDensity = narrativeDensity;
    shouldSave = true;
  }
  const narrativePerspective = normalizeNarrativePerspective(settings.narrativePerspective);
  if (settings.narrativePerspective !== narrativePerspective) {
    settings.narrativePerspective = narrativePerspective;
    shouldSave = true;
  }
  const apiProfiles = normalizeApiProfiles(settings.apiProfiles);
  if (JSON.stringify(apiProfiles) !== JSON.stringify(settings.apiProfiles)) {
    settings.apiProfiles = apiProfiles;
    shouldSave = true;
  }
  const keepOriginalColors = settings.keepOriginalColors === true;
  if (settings.keepOriginalColors !== keepOriginalColors) {
    settings.keepOriginalColors = keepOriginalColors;
    shouldSave = true;
  }
  for (const key of ['wardrobeSystemEnabled', 'skillSystemEnabled', 'pseudoPregnancyEnabled', 'couvadeEnabled', 'prolapseEnabled', 'analProlapseEnabled']) {
    const enabled = settings[key] !== false;
    if (settings[key] !== enabled) {
      settings[key] = enabled;
      shouldSave = true;
    }
  }
  setProlapseEnabled(settings.prolapseEnabled);
  setAnalProlapseEnabled(settings.analProlapseEnabled);
  const lukerMultiAgentManualOnly = settings.lukerMultiAgentManualOnly !== false;
  if (settings.lukerMultiAgentManualOnly !== lukerMultiAgentManualOnly) {
    settings.lukerMultiAgentManualOnly = lukerMultiAgentManualOnly;
    shouldSave = true;
  }
  if (!settings.registryDescriptionGuides || typeof settings.registryDescriptionGuides !== 'object') {
    settings.registryDescriptionGuides = cloneValue(DEFAULT_REGISTRY_DESCRIPTION_GUIDES);
    shouldSave = true;
  } else {
    const mergedGuides = {
      ...cloneValue(DEFAULT_REGISTRY_DESCRIPTION_GUIDES),
      ...settings.registryDescriptionGuides,
    };
    // 没改过的旧预设换成 1.2.0 的（带 *）；使用者改过就不动。比对忽略缩排与空行：编辑框存回去的版本没有缩排
    const sameGuide = (a, b) => String(a || '').split(/\r?\n/).map((line) => line.trim()).filter(Boolean).join('\n')
      === String(b || '').split(/\r?\n/).map((line) => line.trim()).filter(Boolean).join('\n');
    if (
      sameGuide(mergedGuides.normalDescription, LEGACY_NORMAL_DESCRIPTION_GUIDE)
      || sameGuide(mergedGuides.normalDescription, LEGACY_NORMAL_DESCRIPTION_GUIDE_WITH_SYMPTOMS)
    ) {
      mergedGuides.normalDescription = DEFAULT_REGISTRY_DESCRIPTION_GUIDES.normalDescription;
    }
    if (
      sameGuide(mergedGuides.pregnantDescription, LEGACY_PREGNANT_DESCRIPTION_GUIDE)
      || sameGuide(mergedGuides.pregnantDescription, LEGACY_PREGNANT_DESCRIPTION_GUIDE_V12)
    ) {
      mergedGuides.pregnantDescription = DEFAULT_REGISTRY_DESCRIPTION_GUIDES.pregnantDescription;
    }
    if (sameGuide(mergedGuides.sireDescription, LEGACY_SIRE_DESCRIPTION_GUIDE)) {
      mergedGuides.sireDescription = DEFAULT_REGISTRY_DESCRIPTION_GUIDES.sireDescription;
    }
    if (JSON.stringify(mergedGuides) !== JSON.stringify(settings.registryDescriptionGuides)) shouldSave = true;
    settings.registryDescriptionGuides = mergedGuides;
  }
  const normalizedApiFormat = normalizeApiFormat(settings.apiFormat);
  if (settings.apiFormat !== normalizedApiFormat) {
    settings.apiFormat = normalizedApiFormat;
    shouldSave = true;
  }
  const normalizedReasoningEffort = normalizeReasoningEffort(settings.reasoningEffort);
  if (settings.reasoningEffort !== normalizedReasoningEffort) {
    settings.reasoningEffort = normalizedReasoningEffort;
    shouldSave = true;
  }
  // temperature 存储归一：null 表示未配置；有限数值（含 0.2）钳制到 0~2 后保留。
  // 0.2 是否等同默认由 temperatureMode 决定，这里只做数值归一。
  const normalizedStoredTemperature = resolveUserTemperature(settings);
  if (settings.temperature !== normalizedStoredTemperature) {
    settings.temperature = normalizedStoredTemperature;
    shouldSave = true;
  }
  const normalizedTemperatureMode = normalizeTemperatureMode(settings.temperatureMode);
  if (settings.temperatureMode !== normalizedTemperatureMode) {
    settings.temperatureMode = normalizedTemperatureMode;
    shouldSave = true;
  }
  if (shouldSave) saveHostSettings(ctx);
  syncCardSettings(ctx, settings);
  return settings;
}

// ── 跨分页同步（见 save_sync.js）──────────────────────
// 宿主整份写回插件资料：另一个分页存过更新的版本后，这个分页手上的旧副本一写就会把它盖掉。
// 只有内容真的变了才领新版本号（载入时的例行存档不抢号）。存档时：
// - 过期而且自己没改过的聊天：先从宿主读回，不拿旧副本覆盖
// - 过期但自己刚有改动（两边都改了）：以这个分页为准，使用者刚在这里操作
// 「改过」以上次同步时的内容杂凑判断。
const STALE_REFRESH_ATTEMPTS = 3;
const STALE_REFRESH_RETRY_MS = 1000;
const syncedChatHashes = new Map();
let staleRefreshInFlight = null;

function getStoredChatStates(ctx) {
  const chatStates = getHostExtensionSettings(ctx)?.[MODULE_NAME]?.chatStates;
  return chatStates && typeof chatStates === 'object' ? chatStates : null;
}

/**
 * 内容杂凑，不含版本号本身，也不含插件自己记的暂存栏位：闲着的分页只是等 AI 正文稳定，
 * 不能因此被当成「这个分页刚改过」，拿手上的旧副本强制盖掉别的分页的追踪结果。
 */
const VOLATILE_CHAT_STATE_KEYS = Object.freeze(['saveRevision', 'pendingAssistantSignature', 'pendingAssistantUpdatedAt']);
/** 组主线提示时顺手补写的症状风味标记（见 tools.js 的 syncSymptomFlavorIdentity）：可重算，只是打开聊天也会写 */
const VOLATILE_PROFILE_KEYS = Object.freeze(['symptomFlavorIdentity', 'symptomFlavorBand', 'symptomFlavorFetalRaces']);

function hashChatState(chatState) {
  const stable = chatState ? { ...chatState } : null;
  if (stable) {
    for (const key of VOLATILE_CHAT_STATE_KEYS) stable[key] = undefined;
    stable.characters = Object.fromEntries(Object.entries(stable.characters || {}).map(([name, character]) => {
      if (!character?.profile) return [name, character];
      const profile = { ...character.profile };
      for (const key of VOLATILE_PROFILE_KEYS) delete profile[key];
      return [name, { ...character, profile }];
    }));
  }
  const text = JSON.stringify(stable) || '';
  let hash = 2166136261;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return `${(hash >>> 0).toString(36)}:${text.length}`;
}

/** 把记忆体里的内容记为「已与宿主同步」：载入、切换聊天、读回或写入后呼叫 */
export function markChatStatesSynced(ctx, keys = null) {
  const chatStates = getStoredChatStates(ctx);
  if (!chatStates) return;
  for (const key of keys || Object.keys(chatStates)) {
    if (chatStates[key]) syncedChatHashes.set(key, hashChatState(chatStates[key]));
  }
}

function isChatStateDirty(key, chatState) {
  if (!chatState) return false;
  // 这个分页还没记过基准：视为没改过，宁可读回也不拿可能过期的副本去覆盖
  if (!syncedChatHashes.has(key)) return false;
  return syncedChatHashes.get(key) !== hashChatState(chatState);
}

export function findStaleChatKeys(ctx) {
  const chatStates = getStoredChatStates(ctx);
  if (!chatStates) return [];
  return Object.entries(chatStates)
    .filter(([key, chatState]) => readLatestChatRevision(key) > (Number(chatState?.saveRevision) || 0))
    .map(([key]) => key);
}

/** 过期且自己没改过的聊天才需要读回；自己刚改过的留给这次存档覆盖 */
function findStaleCleanChatKeys(ctx) {
  const chatStates = getStoredChatStates(ctx) || {};
  return findStaleChatKeys(ctx).filter((key) => !isChatStateDirty(key, chatStates[key]));
}

/**
 * 从宿主读回指定聊天的最新存档。SillyTavern 读 settings.json；TauriTavern／Luker 以聊天旁档案为准：
 * 当前聊天直接读回，其他聊天丢掉记忆体里的旧副本，下次打开时再从档案载入。回传有更新的聊天键。
 */
export async function refreshChatStatesFromHost(ctx, keys) {
  const chatStates = getStoredChatStates(ctx);
  if (!chatStates || !Array.isArray(keys) || keys.length === 0) return [];
  // 自己刚改过的聊天不读回，免得把这个分页的新改动洗掉
  const targets = keys.filter((key) => !isChatStateDirty(key, chatStates[key]));
  if (targets.length === 0) return [];
  const refreshed = [];
  const isNewer = (stored, key) => stored && (Number(stored.saveRevision) || 0) >= (Number(chatStates[key]?.saveRevision) || 0);
  if (getHostKind() === 'sillytavern') {
    try {
      const headers = typeof ctx?.getRequestHeaders === 'function' ? ctx.getRequestHeaders() : { 'Content-Type': 'application/json' };
      const response = await fetch('/api/settings/get', { method: 'POST', headers, body: '{}' });
      if (!response.ok) return [];
      const data = await response.json();
      const onDisk = JSON.parse(data?.settings || '{}')?.extension_settings?.[MODULE_NAME]?.chatStates || {};
      for (const key of targets) {
        if (!isNewer(onDisk[key], key)) continue;
        chatStates[key] = onDisk[key];
        refreshed.push(key);
      }
    } catch (error) {
      console.warn('[BS BioTracker] unable to refresh chat states from SillyTavern settings', error);
      return [];
    }
  } else {
    const currentKey = getChatKey(ctx);
    for (const key of targets) {
      if (key !== currentKey) {
        delete chatStates[key];
        syncedChatHashes.delete(key);
        refreshed.push(key);
        continue;
      }
      const stored = await loadHostChatState(ctx);
      if (!isNewer(stored, key)) continue;
      chatStates[key] = stored;
      refreshed.push(key);
    }
  }
  markChatStatesSynced(ctx, refreshed.filter((key) => chatStates[key]));
  if (refreshed.length > 0 && typeof globalThis.dispatchEvent === 'function' && typeof globalThis.CustomEvent === 'function') {
    globalThis.dispatchEvent(new CustomEvent('bs-biotracker:chat-states-refreshed', { detail: { keys: refreshed } }));
  }
  return refreshed;
}

/** 当前聊天被别的分页存过更新的版本、这个分页又没改过：先读回再用，不拿旧副本去追踪 */
export async function refreshCurrentChatIfStale(ctx) {
  const chatKey = getChatKey(ctx);
  if (!findStaleChatKeys(ctx).includes(chatKey)) return false;
  return (await refreshChatStatesFromHost(ctx, [chatKey])).includes(chatKey);
}

/** 过期又没改过的聊天先读回；多次读回仍过期（对方还没写完）时以宿主内容为准放行，以免永远存不了档 */
async function refreshStaleChatStatesBeforeSave(ctx) {
  if (staleRefreshInFlight) return staleRefreshInFlight;
  staleRefreshInFlight = (async () => {
    try {
      for (let attempt = 0; attempt < STALE_REFRESH_ATTEMPTS; attempt += 1) {
        const stale = findStaleCleanChatKeys(ctx);
        if (stale.length === 0) return;
        await refreshChatStatesFromHost(ctx, stale);
        if (findStaleCleanChatKeys(ctx).length === 0) return;
        await new Promise((resolve) => setTimeout(resolve, STALE_REFRESH_RETRY_MS));
      }
      const chatStates = getStoredChatStates(ctx);
      for (const key of findStaleCleanChatKeys(ctx)) {
        if (chatStates?.[key]) chatStates[key].saveRevision = readLatestChatRevision(key);
      }
    } finally {
      staleRefreshInFlight = null;
    }
  })();
  return staleRefreshInFlight;
}

/** 当前聊天有改动才领新版本号；占位键不记 */
function claimCurrentChatRevision(ctx) {
  const chatKey = getChatKey(ctx);
  const chatState = getStoredChatStates(ctx)?.[chatKey];
  if (!chatState || isPlaceholderHostChatId(ctx, chatKey)) return { chatKey, chatState, revision: null };
  // 基准不存在时（这个分页第一次存这个聊天）也算有改动，领号后记下基准
  const changed = !syncedChatHashes.has(chatKey) || isChatStateDirty(chatKey, chatState);
  if (!changed) return { chatKey, chatState, revision: null };
  const claim = claimChatRevision(chatKey, chatState.saveRevision, { force: true });
  if (claim.latest && claim.latest > (Number(chatState.saveRevision) || 0)) {
    console.warn(`[BS BioTracker] chat ${chatKey} was also changed in another tab; keeping this tab's changes`);
  }
  chatState.saveRevision = claim.revision;
  syncedChatHashes.set(chatKey, hashChatState(chatState));
  queueRevisionAnnouncement(chatKey, claim.revision);
  return { chatKey, chatState, revision: claim.revision };
}

/**
 * SillyTavern 的设定存档：宿主自己的延迟是 1 秒，存档前还要先压缩整份设定；页面在这之前刷新就丢资料，
 * 而离开确认框跳出时页面脚本是暂停的，补存来不及送出。插件的存档改为只合并 0.05 秒内的连续存档，
 * 随即呼叫宿主的立即存档，并依序送出，避免较旧的内容后到而盖掉较新的。
 * TauriTavern／Luker 不走这里：宿主设定照旧延迟，聊天状态另存在聊天旁档案。
 */
const HOST_SETTINGS_COALESCE_MS = 50;
let hostSettingsSaveTimer = null;
let hostSettingsSaveChain = Promise.resolve();

function scheduleHostSettingsSave(ctx) {
  markHostSettingsPending();
  if (getHostKind() !== 'sillytavern') {
    saveHostSettings(ctx);
    return;
  }
  clearTimeout(hostSettingsSaveTimer);
  hostSettingsSaveTimer = setTimeout(() => {
    hostSettingsSaveTimer = null;
    hostSettingsSaveChain = hostSettingsSaveChain.catch(() => {}).then(async () => {
      const startedAt = Date.now();
      try {
        await saveHostSettingsImmediately(ctx);
        clearHostSettingsPendingUpTo(startedAt);
      } catch (error) {
        // 立即存档不可用（例如宿主没开放）时退回宿主自己的延迟存档，资料仍会写入，只是慢一点
        console.warn('[BS BioTracker] immediate settings save failed; falling back to the host debounce', error);
        saveHostSettings(ctx);
      }
    });
  }, HOST_SETTINGS_COALESCE_MS);
}

function writeSettingsDeferred(ctx) {
  const { chatKey, chatState, revision } = claimCurrentChatRevision(ctx);
  scheduleHostSettingsSave(ctx);
  if (chatState) scheduleHostChatStateSave(ctx, chatState, revision ? () => announceSavedRevisions({ [chatKey]: revision }) : null);
}

export function saveSettings(ctx) {
  if (findStaleCleanChatKeys(ctx).length > 0) {
    void refreshStaleChatStatesBeforeSave(ctx).then(() => writeSettingsDeferred(ctx));
    return;
  }
  writeSettingsDeferred(ctx);
}

/** 保存全局设置，并等待 ST 立即存档或当前聊天的 TT／Luker sidecar 真正写入。 */
export async function saveSettingsNow(ctx) {
  if (findStaleCleanChatKeys(ctx).length > 0) await refreshStaleChatStatesBeforeSave(ctx);
  const { chatKey, chatState, revision } = claimCurrentChatRevision(ctx);
  clearTimeout(hostSettingsSaveTimer);
  hostSettingsSaveTimer = null;
  markHostSettingsPending();
  // 延后写入保留为收敛写：若已有旧的 ST 设置请求在飞，它会在稍后用当前状态再写一次。
  saveHostSettings(ctx);
  const startedAt = Date.now();
  // 呼叫端在等这次写入（删除、注销等），立刻送出；之后排程的存档接在它后面
  const immediate = saveHostSettingsImmediately(ctx);
  hostSettingsSaveChain = immediate.catch(() => {});
  await immediate;
  clearHostSettingsPendingUpTo(startedAt);
  if (chatState) await flushHostChatStateSave(ctx, chatState, revision ? () => announceSavedRevisions({ [chatKey]: revision }) : null);
}

/**
 * TauriTavern 的稳定 id 解析出来时，同一个聊天的 key 从聊天档名换成稳定 id。
 * 换之前写在档名 key 下的状态（例如手机上开了新聊天马上按注册，注册请求还在等 API）要跟着搬过去：
 * 否则面板改读稳定 id、看到的是空的，注册像没发生过。稳定 id 下已经有资料时不覆盖。
 */
function adoptChatStateFromFileKey(ctx, settings, fileKey, stableKey) {
  if (!fileKey || fileKey === stableKey || isPlaceholderHostChatId(ctx, fileKey)) return;
  const pending = settings.chatStates[fileKey];
  if (!pending) return;
  const current = settings.chatStates[stableKey];
  if (current && !isChatStateEffectivelyEmpty(current)) return;
  settings.chatStates[stableKey] = pending;
  delete settings.chatStates[fileKey];
}

/**
 * 1.7.6 前 SillyTavern 的聊天键只有档名，两张卡的同名聊天共用一格。打开聊天时把旧格搬到带归属的新键：
 * 旧格有快照就要有一个对得上这个聊天的讯息，否则它属于另一张卡的同名聊天，原样留给对方。
 */
function adoptUnscopedChatState(ctx, settings, chatKey) {
  if (getHostKind() !== 'sillytavern' || isPlaceholderHostChatId(ctx, chatKey)) return false;
  const legacyKey = getHostChatSignatureId(ctx);
  const legacy = legacyKey === chatKey ? null : settings.chatStates[legacyKey];
  if (!legacy || !isChatStateEffectivelyEmpty(settings.chatStates[chatKey])) return false;
  // 第 0 则的快照不含任何讯息，证明不了属于谁
  const snapshots = (Array.isArray(legacy.snapshots) ? legacy.snapshots : []).filter((snapshot) => Number(snapshot?.messageCount) > 0);
  const chatLength = getHostChat(ctx).length;
  const belongsHere = snapshots.length === 0 || snapshots.some((snapshot) => {
    const count = Number(snapshot.messageCount);
    if (count > chatLength) return false;
    // 前文改过时整段摘要对不上，边界那一则对得上也算
    return (snapshot.messageDigest && snapshot.messageDigest === buildMessageDigest(ctx, count))
      || (snapshot.boundarySignature && snapshot.boundarySignature === buildBoundaryMessageSignature(ctx, count));
  });
  if (!belongsHere) return false;
  settings.chatStates[chatKey] = legacy;
  delete settings.chatStates[legacyKey];
  return true;
}

/** 与宿主存档时的档名清理一致：改名事件带的是使用者输入的原文 */
function toChatFileName(value) {
  return String(value || '').replace(/\.jsonl$/i, '').replace(/[/?<>\\:*|"\x00-\x1f\x80-\x9f]/g, '').trim();
}

/** 聊天改名：旧键的状态搬到新键。新键已从聊天档接回较新的版本时只清旧键。回传有没有变动 */
export function renameChatStateKey(settings, { avatarId, groupId, oldFileName, newFileName } = {}) {
  const chatStates = settings?.chatStates;
  const scope = groupId ? GROUP_CHAT_SCOPE : String(avatarId || '');
  const from = buildScopedChatKey(scope, toChatFileName(oldFileName));
  const to = buildScopedChatKey(scope, toChatFileName(newFileName));
  if (!scope || !toChatFileName(oldFileName) || !toChatFileName(newFileName) || from === to || !chatStates?.[from]) return false;
  const source = chatStates[from];
  const target = chatStates[to];
  if (!target || isChatStateEffectivelyEmpty(target) || (Number(source.saveRevision) || 0) > (Number(target.saveRevision) || 0)) {
    chatStates[to] = source;
  }
  delete chatStates[from];
  return true;
}

/**
 * 角色卡改名（avatar 档名跟着变）：这张卡的聊天键全部改用新归属。
 * 事件发出时宿主还停在旧卡名，立刻删旧键会让期间的读取建出空状态、写进聊天档；
 * 所以先让新旧键指向同一份，等宿主切到新卡名后再用 dropCharacterChatStates 清旧键。
 */
export function copyCharacterChatStates(settings, oldAvatar, newAvatar) {
  if (!oldAvatar || !newAvatar || oldAvatar === newAvatar) return false;
  const chatStates = settings?.chatStates || {};
  const prefix = buildScopedChatKey(oldAvatar, '');
  const keys = Object.keys(chatStates).filter((key) => key.startsWith(prefix));
  for (const key of keys) chatStates[buildScopedChatKey(newAvatar, key.slice(prefix.length))] = chatStates[key];
  return keys.length > 0;
}

export function dropCharacterChatStates(settings, avatar) {
  const chatStates = settings?.chatStates || {};
  const prefix = buildScopedChatKey(avatar, '');
  const keys = Object.keys(chatStates).filter((key) => key.startsWith(prefix));
  for (const key of keys) delete chatStates[key];
  return keys.length > 0;
}

/**
 * 聊天删除后要清掉哪些键。SillyTavern 的删除事件只有档名、没有角色卡，
 * 所以向宿主查证哪张卡的这个档真的不在了；查不到就保留，不冒险清掉别张卡的同名聊天。
 */
export async function findDeletedChatStateKeys(ctx, settings, chatName, { group = false } = {}) {
  const chatStates = settings?.chatStates || {};
  const has = (key) => Object.prototype.hasOwnProperty.call(chatStates, key);
  if (!chatName) return [];
  const gone = [];
  if (group) {
    const key = buildScopedChatKey(GROUP_CHAT_SCOPE, chatName);
    if (has(key)) gone.push(key);
  } else {
    const suffix = `/${chatName}`;
    for (const key of Object.keys(chatStates)) {
      if (!key.endsWith(suffix)) continue;
      const scope = key.slice(0, -suffix.length);
      if (!scope || scope === GROUP_CHAT_SCOPE) continue;
      const files = await listHostCharacterChatFiles(ctx, scope);
      if (files && !files.includes(chatName)) gone.push(key);
    }
  }
  // 只有档名的键：其他宿主的聊天 id，或升级后还没打开过的旧格。已找到被删的那格时，同名旧格属于别张卡
  if (gone.length === 0 && has(chatName)) gone.push(chatName);
  return gone;
}

/** 讯息签名与送给模型的聊天 id，不含角色卡归属（见 getHostChatSignatureId） */
export function getChatSignatureKey(ctx) {
  return getHostChatSignatureId(ctx);
}

/** 目前开着的聊天档 id；等 API 的请求回来时拿它比对，确认还是同一个聊天（见 getHostChatFileId） */
export function getChatFileKey(ctx) {
  return getHostChatFileId(ctx);
}

export async function hydrateChatStateFromHost(ctx, settings) {
  if (!settings?.chatStates || typeof settings.chatStates !== 'object') return false;
  const keyBefore = getChatKey(ctx);
  const initialKey = await resolveHostChatId(ctx);
  adoptChatStateFromFileKey(ctx, settings, keyBefore, initialKey);
  if (adoptUnscopedChatState(ctx, settings, initialKey)) saveHostSettings(ctx);
  const localState = settings.chatStates[initialKey];
  const localEmpty = !localState || isChatStateEffectivelyEmpty(localState);
  // ST 的聊天 metadata 是可携副本：本地有资料时，只有它的版本较新（别台电脑存过、汇入覆盖）才采用；
  // TT／Luker 的聊天旁档案本来就是唯一真源，本地有资料就不再读
  if (!localEmpty && getHostKind() !== 'sillytavern') return false;
  const storedState = await loadHostChatState(ctx);
  if (!storedState) return false;
  if (!localEmpty && !((Number(storedState.saveRevision) || 0) > (Number(localState.saveRevision) || 0))) return false;
  // 载入过程本身可能才等到宿主句柄就绪，这时稳定 id 才算得出来。
  // 必须用最终的 key 落盘：否则资料会留在 fallback key 下，
  // 而面板之后是用稳定 id 去读的，等于载入了却还是显示「没有注册角色」。
  const chatKey = await resolveHostChatId(ctx);
  settings.chatStates[chatKey] = storedState;
  saveHostSettings(ctx);
  return true;
}

export function getChatKey(ctx) {
  return getHostChatId(ctx);
}

export function getChatState(ctx, settings) {
  const chatKey = getChatKey(ctx);
  if (!settings.chatStates[chatKey] && !adoptUnscopedChatState(ctx, settings, chatKey)) {
    // 临时键只是切卡过渡，不是真的聊天：给一份不落盘的空状态，
    // 写进设定的话每次切卡都会留下一份无主空壳；也不复制分支资料
    if (isPlaceholderHostChatId(ctx, chatKey)) return createEmptyChatState();
    settings.chatStates[chatKey] = createEmptyChatState();
    inheritChatStateFromMatchingChat(ctx, settings);
  }
  const chatState = settings.chatStates[chatKey];
  let shouldSave = false;
  // 系统开关跟随当前设置，不随聊天快照回滚。
  Object.defineProperty(chatState, 'pseudoPregnancyEnabled', {
    configurable: true, writable: true, enumerable: false, value: settings.pseudoPregnancyEnabled !== false,
  });
  // 存档是 JSON，每次读回来 characters 都是普通物件，要重建为 null-proto（见 createEmptyChatState）
  const rawCharacters = chatState.characters;
  if (!rawCharacters || typeof rawCharacters !== 'object') {
    chatState.characters = Object.create(null);
    shouldSave = true;
  } else if (Object.getPrototypeOf(rawCharacters) !== null) {
    const migrated = Object.create(null);
    for (const key of Object.keys(rawCharacters)) {
      migrated[key] = rawCharacters[key];
    }
    chatState.characters = migrated;
    shouldSave = true;
  }
  if (migrateChatStateSchema(chatState)) shouldSave = true;
  // 精方档案同 characters：读回来要重建成 null-proto
  if (!chatState.sires || typeof chatState.sires !== 'object' || Object.getPrototypeOf(chatState.sires) !== null) {
    chatState.sires = normalizeSires(chatState.sires, Number(chatState.minutesPassed) || 0);
    shouldSave = true;
  }
  // 扶她的精方档案只留精子品质（先建精方、后注册卵方的旧资料在这里清一次）
  for (const name of Object.keys(chatState.sires)) {
    if (!Object.prototype.hasOwnProperty.call(chatState.characters || {}, name)) continue;
    const before = JSON.stringify(chatState.sires[name]);
    pruneFutaSireRecord(chatState, name);
    if (JSON.stringify(chatState.sires[name]) !== before) shouldSave = true;
  }
  if (backfillSireVirginity(chatState)) shouldSave = true;
  if (chatState.nests !== undefined) restoreNests(chatState, chatState);
  const normalizedSkillCatalog = normalizeSkillCatalog(chatState.skillCatalog);
  if (JSON.stringify(chatState.skillCatalog || []) !== JSON.stringify(normalizedSkillCatalog)) shouldSave = true;
  chatState.skillCatalog = normalizedSkillCatalog;
  const normalizedSkillBaselinePrompt = String(chatState.skillBaselinePrompt || '');
  if (chatState.skillBaselinePrompt !== normalizedSkillBaselinePrompt) shouldSave = true;
  chatState.skillBaselinePrompt = normalizedSkillBaselinePrompt;
  const normalizedNextSkillId = normalizeNextSkillId(chatState.skillCatalog, chatState.nextSkillId);
  if (chatState.nextSkillId !== normalizedNextSkillId) shouldSave = true;
  chatState.nextSkillId = normalizedNextSkillId;
  if (!Array.isArray(chatState.snapshots)) chatState.snapshots = [];
  if (!Array.isArray(chatState.lastOperationLogs)) chatState.lastOperationLogs = [];
  const sanitizedCurrentPayload = sanitizeSnapshotPayload(chatState);
  if (
    chatState.lastAttemptedSignature !== sanitizedCurrentPayload.lastAttemptedSignature
    || chatState.lastProcessedSignature !== sanitizedCurrentPayload.lastProcessedSignature
    || JSON.stringify(chatState.lastRawResult || null) !== JSON.stringify(sanitizedCurrentPayload.lastRawResult || null)
    || JSON.stringify(chatState.lastOperationLogs || []) !== JSON.stringify(sanitizedCurrentPayload.lastOperationLogs || [])
  ) {
    chatState.lastAttemptedSignature = sanitizedCurrentPayload.lastAttemptedSignature;
    chatState.lastProcessedSignature = sanitizedCurrentPayload.lastProcessedSignature;
    chatState.lastRawResult = sanitizedCurrentPayload.lastRawResult;
    chatState.lastOperationLogs = sanitizedCurrentPayload.lastOperationLogs;
    shouldSave = true;
  }
  if (chatState.snapshots.length > MAX_CHAT_STATE_SNAPSHOTS) {
    trimChatStateSnapshots(chatState);
    shouldSave = true;
  }
  if (shouldSave) saveSettings(ctx);
  const canRestoreSnapshot = getHostKind() !== 'tauritavern' || hasAbsoluteHostChatView(ctx);
  const latestSnapshot = canRestoreSnapshot ? getLatestMatchingSnapshot(ctx, chatState) : null;
  if (latestSnapshot) {
    const latestSnapshotKey = getSnapshotRuntimeKey(latestSnapshot);
    if (chatState[RESTORED_SNAPSHOT_RUNTIME_KEY] !== latestSnapshotKey) {
      restoreChatStateFromSnapshot(chatState, latestSnapshot);
      markRestoredSnapshot(chatState, latestSnapshot);
    }
  }
  const characters = chatState.characters;
  if (characters && typeof characters === 'object') {
    for (const item of Object.values(characters)) {
      normalizeCharacterPsychologyState(item);
      if (item?.profile && !Array.isArray(item.profile.diary)) item.profile.diary = [];
    }
    dropExpiredEffects(characters, chatState.minutesPassed);
  }
  if (chatState.pregnancyViews !== undefined) {
    const views = normalizePregnancyViews(chatState.pregnancyViews);
    if (views) chatState.pregnancyViews = views;
    else delete chatState.pregnancyViews;
  }
  syncCouvadeSwitch(chatState, settings?.couvadeEnabled);
  // A pending sidecar may contain old data: never seed or save its blank placeholder.
  if (isHostChatStateConfirmed(ctx) && getHostChatId(ctx)) {
    const seed = importCardSkillSeed(ctx, settings, chatState);
    if (seed.applied || seed.processed) {
      recordChatStateSnapshot(ctx, chatState, { reason: 'card_skill_seed' });
      saveSettings(ctx);
      if (seed.applied) globalThis.toastr?.info?.(`已从角色卡带入 ${seed.created} 个技能。`);
    }
  }
  return chatState;
}

/**
 * 存档结构升版：角色与每一层楼层快照都要迁移，否则回溯楼层会把旧结构带回来。
 * 快照是差异链，逐层还原成完整内容、迁移后再按原本的中继资料重新串回去。
 */
function migrateChatStateSchema(chatState) {
  const fromVersion = getChatStateSchemaVersion(chatState);
  if (fromVersion >= CHAT_STATE_SCHEMA_VERSION) return false;
  // Existing chats (including empty ones) must not acquire author seeds on upgrade.
  if (fromVersion < 6) chatState.cardSkillSeedApplied = true;
  // v8 → v9（1.2.0 精方注册）：新增顶层 sires；旧存档与旧快照没有精方，一律从空表开始
  if (fromVersion < 9) chatState.sires = normalizeSires(chatState.sires, Number(chatState.minutesPassed) || 0);
  // v9 → v10（1.2.1 改名）：精方档案的种族与血统比例跟角色一起换新名
  if (fromVersion < 10) renameStoredRaces(chatState.sires);
  // v14 → v15（1.3.1）：海妖改名斯库拉，精方档案一起换
  if (fromVersion < 15) renameStoredRaces(chatState.sires);
  // v15 → v16（1.4.1）：怪菌类改名怪蕈类
  if (fromVersion < 16) renameStoredRaces(chatState.sires);
  // v22 → v23（1.7.4）：心魇→图帕、华根蕴桃→华根蕴果、熊人族→乌尔萨、鼠人→啮齿族、夺心魔→触手怪
  if (fromVersion < 23) renameStoredRaces(chatState.sires);
  // v23 → v24（三巨兽改名）：比蒙族→洪兽族、雷鸟→穹鹏族、利维亚桑族→渊蛟族
  if (fromVersion < 24) renameStoredRaces(chatState.sires);
  // v27 → v28（1.8.2）：甲壳族→虾蟹族、蚊族→蚊魔
  if (fromVersion < 28) renameStoredRaces(chatState.sires);
  // v16 → v17（1.4.2）：技能图鉴的内置预设补上适用身体
  if (fromVersion < 17) assignPresetSkillBodies(chatState.skillCatalog);
  // v11 → v12（1.2.4 精方周期）：剑偏移、存量由正规化补预设；季节起点对齐同族已注册者，没有就用名字杂凑
  if (fromVersion < 12) {
    startMissingSireReserveClocks(chatState.sires, chatState.minutesPassed);
    chatState.sires = normalizeSires(chatState.sires, Number(chatState.minutesPassed) || 0);
    assignMissingSireSeasonOrigins(chatState);
  }
  migrateCharacters(chatState.characters, fromVersion, { minutesPassed: Number(chatState.minutesPassed) || 0 });
  // 停用的身体档以前没有逐版迁移；从 v25 → v26 起一起迁
  migrateCharacters(chatState.dormant?.characters, Math.max(25, fromVersion), { minutesPassed: Number(chatState.minutesPassed) || 0 });
  if (Array.isArray(chatState.snapshots) && chatState.snapshots.length > 0) {
    const source = chatState.snapshots;
    const cache = new Map();
    const rebuiltCache = new Map();
    const rebuilt = [];
    for (let index = 0; index < source.length; index += 1) {
      const payload = materializeSnapshotPayloadAt(source, index, cache);
      if (fromVersion < 6) payload.cardSkillSeedApplied = true;
      if (fromVersion < 10 && payload.sires) renameStoredRaces(payload.sires);
      if (fromVersion < 15 && payload.sires) renameStoredRaces(payload.sires);
      if (fromVersion < 16 && payload.sires) renameStoredRaces(payload.sires);
      if (fromVersion < 23 && payload.sires) renameStoredRaces(payload.sires);
      if (fromVersion < 24 && payload.sires) renameStoredRaces(payload.sires);
      if (fromVersion < 28 && payload.sires) renameStoredRaces(payload.sires);
      if (fromVersion < 17) assignPresetSkillBodies(payload.skillCatalog);
      const characters = unpackSnapshotCharacters(payload.characters, false, true);
      if (fromVersion < 12 && payload.sires) {
        startMissingSireReserveClocks(payload.sires, payload.minutesPassed);
        assignMissingSireSeasonOrigins({ characters, sires: payload.sires, minutesPassed: payload.minutesPassed });
      }
      migrateCharacters(characters, fromVersion, { minutesPassed: Number(payload.minutesPassed) || 0 });
      migrateCharacters(payload.dormant?.characters, Math.max(25, fromVersion), { minutesPassed: Number(payload.minutesPassed) || 0 });
      rebuilt.push(createStoredSnapshotState(rebuilt, { ...payload, characters: packSnapshotCharacters(characters) }, source[index], rebuiltCache));
    }
    chatState.snapshots = rebuilt;
  }
  chatState.schemaVersion = CHAT_STATE_SCHEMA_VERSION;
  return true;
}

export function isChatStateEffectivelyEmpty(chatState) {
  if (!chatState || typeof chatState !== 'object') return true;
  const hasCharacters = Object.keys(chatState.characters || {}).length > 0 || Object.keys(chatState.sires || {}).length > 0;
  const hasSkillCatalog = Array.isArray(chatState.skillCatalog) && chatState.skillCatalog.length > 0;
  const hasSkillBaseline = Boolean(String(chatState.skillBaselinePrompt || '').trim());
  const hasConsumedSkillIds = Number(chatState.nextSkillId) > 1;
  const hasSnapshots = Array.isArray(chatState.snapshots) && chatState.snapshots.length > 0;
  const hasSceneSummary = Boolean(String(chatState.sceneSummary || '').trim());
  const hasMinutesPassed = Number(chatState.minutesPassed) > 0;
  const hasNests = Array.isArray(chatState.nests) && chatState.nests.length > 0;
  return !(hasNests || hasCharacters || hasSkillCatalog || hasSkillBaseline || hasConsumedSkillIds || hasSnapshots || hasSceneSummary || hasMinutesPassed || chatState.cardSkillSeedApplied === true);
}

export function inheritChatStateFromMatchingChat(ctx, settings) {
  const chatKey = getChatKey(ctx);
  const currentChat = getHostChat(ctx);
  if (!chatKey || currentChat.length === 0) return { inherited: false, reason: 'empty_chat' };
  if (currentChat.length < MIN_CHAT_INHERIT_MESSAGE_COUNT) return { inherited: false, reason: 'chat_too_short' };

  if (!settings.chatStates || typeof settings.chatStates !== 'object') settings.chatStates = {};
  if (!settings.chatStates[chatKey]) settings.chatStates[chatKey] = createEmptyChatState();
  const currentState = settings.chatStates[chatKey];
  if (!isChatStateEffectivelyEmpty(currentState)) return { inherited: false, reason: 'state_exists' };

  const currentMessageCount = currentChat.length;
  const digestCache = new Map();
  const getDigestForCount = (count) => {
    if (!digestCache.has(count)) digestCache.set(count, buildMessageDigest(ctx, count));
    return digestCache.get(count);
  };
  let bestMatch = null;

  for (const [candidateKey, candidateState] of Object.entries(settings.chatStates)) {
    if (candidateKey === chatKey || !candidateState || typeof candidateState !== 'object') continue;
    const candidateSnapshots = Array.isArray(candidateState.snapshots) ? candidateState.snapshots : [];
    for (const snapshot of candidateSnapshots) {
      const count = Number.isInteger(snapshot?.messageCount) ? snapshot.messageCount : 0;
      if (count <= 0 || count !== currentMessageCount) continue;
      if (String(snapshot?.messageDigest || '') !== getDigestForCount(count)) continue;
      if (!bestMatch || count > bestMatch.count || (count === bestMatch.count && (snapshot.createdAt || 0) > (bestMatch.snapshot?.createdAt || 0))) {
        bestMatch = { candidateKey, candidateState, snapshot, count };
      }
    }
  }

  if (!bestMatch?.snapshot) return { inherited: false, reason: 'no_matching_snapshot' };

  const inheritedSnapshots = (Array.isArray(bestMatch.candidateState.snapshots) ? bestMatch.candidateState.snapshots : [])
    .filter((snapshot) => {
      const count = Number.isInteger(snapshot?.messageCount) ? snapshot.messageCount : 0;
      if (count <= 0 || count > currentMessageCount) return false;
      return String(snapshot?.messageDigest || '') === getDigestForCount(count);
    })
    .map((snapshot) => cloneValue(snapshot));

  currentState.snapshots = inheritedSnapshots;
  trimChatStateSnapshots(currentState);
  restoreChatStateFromSnapshot(currentState, bestMatch.snapshot);

  return {
    inherited: true,
    fromChatKey: bestMatch.candidateKey,
    messageCount: bestMatch.count,
  };
}

/**
 * 世界书过滤后要送给模型的形状：只挑书名与通过筛选的条目，重新组一个新物件。
 * 不能用 {...book} 展开原物件——SillyTavern 载入的世界书带着 originalData（完整的原始条目），
 * 展开会把被排除的条目连同整本书原封不动带进请求。认不得的形状一律不送，宁可少送也不整本外泄。
 */
export function projectWorldbook(value, keepEntry) {
  if (!value || typeof value !== 'object') return null;
  if (Array.isArray(value)) return value.filter(keepEntry);
  const nested = value.worldBook && typeof value.worldBook === 'object' ? value.worldBook : null;
  const source = value.entries ?? nested?.entries;
  const rawName = typeof value.name === 'string' ? value.name : nested?.name;
  const named = typeof rawName === 'string' && rawName.trim() ? { name: rawName } : {};
  if (Array.isArray(source)) return { ...named, entries: source.filter(keepEntry) };
  if (source && typeof source === 'object') {
    return { ...named, entries: Object.fromEntries(Object.entries(source).filter(([, entry]) => keepEntry(entry))) };
  }
  return null;
}

function hasWorldBookEntries(value) {
  if (!value || typeof value !== 'object') return false;
  if (Array.isArray(value)) return value.length > 0;
  if (Array.isArray(value.entries)) return value.entries.length > 0;
  return Boolean(value.entries && typeof value.entries === 'object' && Object.keys(value.entries).length > 0);
}

export function getCharacterCard(ctx) {
  const card = getResolvedCharacter(ctx)?.card;
  if (!card) return {};
  return {
    name: card.name || '',
    description: card.description || '',
    personality: card.personality || '',
    scenario: card.scenario || '',
    first_mes: card.first_mes || '',
    mes_example: card.mes_example || '',
    worldBook: hasWorldBookEntries(card.worldBook) ? card.worldBook : null,
  };
}

export function getCharacterWorldBookName(ctx) {
  const card = getResolvedCharacter(ctx)?.card;
  if (!card || typeof card !== 'object') return '';
  return pickFirstString(card, [
    'data.extensions.world',
    'data.extensions.worldbook',
    'extensions.world',
    'extensions.worldbook',
    'world',
    'character_book',
    'worldBook.name',
  ]);
}

/**
 * 清洗世界书条目显示名。
 * 数据库 skill 化后 comment 常变成「条目名\n\n<!-- ACU_SKILL_META_START ... -->」；
 * 若直接用整段 comment，排除名单按行拆分会把名字拆碎，导致勾选后匹配失败。
 */
export function sanitizeWorldbookEntryDisplayName(value) {
  let text = String(value ?? '');
  if (!text) return '';
  text = text.replace(/<!--[\s\S]*?-->/g, ' ');
  text = text.replace(/ACU_SKILL_META_(?:START|END)/gi, ' ');
  const firstLine = text
    .split(/\r?\n+/)
    .map((line) => line.trim())
    .find((line) => line.length > 0);
  return String(firstLine || '').trim();
}

export function getWorldbookEntryDisplayName(entry) {
  if (entry == null) return '';
  if (typeof entry === 'string' || typeof entry === 'number') {
    return sanitizeWorldbookEntryDisplayName(entry);
  }
  if (typeof entry !== 'object') return '';
  const raw = entry.name || entry.comment || entry.title || entry.displayName || entry.uid || '';
  return sanitizeWorldbookEntryDisplayName(raw);
}

/** 排除/白名单匹配：完整「书名 :: 条目名」或裸条目名任一命中即可 */
export function worldbookSelectionMatches(selectedSet, selectionName, entryName = '') {
  if (!selectedSet || typeof selectedSet.has !== 'function') return false;
  const full = String(selectionName || '').trim();
  const bare = String(entryName || '').trim();
  if (full && selectedSet.has(full)) return true;
  if (bare && selectedSet.has(bare)) return true;
  if (full.includes(' :: ')) {
    const onlyEntry = full.split(' :: ').slice(1).join(' :: ').trim();
    if (onlyEntry && selectedSet.has(onlyEntry)) return true;
  }
  return false;
}

export function getCharacterAvatarBaseName(ctx) {
  const card = getResolvedCharacter(ctx)?.card;
  if (!card || typeof card !== 'object') return '';
  const avatar = pickFirstString(card, ['avatar', 'data.avatar', 'img', 'filename']);
  if (avatar) return avatar.replace(/\.[^/.]+$/, '').trim();
  return String(card.name || '').trim();
}

export function getResolvedCharacter(ctx) {
  const characters = getHostCharacters(ctx);
  const directId = Number.isInteger(ctx?.characterId) ? ctx.characterId : null;
  if (directId !== null && characters[directId]) {
    return { id: directId, card: characters[directId], source: 'characterId' };
  }

  const assistantMessages = getHostChat(ctx)
    .filter((message) => message && !message.is_user && !message.is_system)
    .slice()
    .reverse();
  const preferredNames = [];
  for (const message of assistantMessages) {
    const name = String(message?.name || '').trim();
    if (name && !preferredNames.includes(name)) preferredNames.push(name);
  }
  const fallbackName = String(ctx?.name2 || '').trim();
  if (fallbackName && !preferredNames.includes(fallbackName)) preferredNames.push(fallbackName);

  for (const targetName of preferredNames) {
    const matchedId = characters.findIndex((item) => String(item?.name || '').trim() === targetName);
    if (matchedId >= 0) {
      return { id: matchedId, card: characters[matchedId], source: 'chatName' };
    }
  }
  return { id: null, card: null, source: 'none' };
}

export async function getCharacterWorldBookNameViaSTscript() {
  if (typeof globalThis.STscript !== 'function') return '';
  try {
    const result = await globalThis.STscript('/getcharbook');
    const name = String(result?.pipe ?? result ?? '').trim();
    return name;
  } catch (error) {
    console.warn('[BS BioTracker] /getcharbook failed', error);
    return '';
  }
}

async function getWorldInfoModule() {
  if (globalThis.__bsBtWorldInfoModuleOverride__ !== undefined) return globalThis.__bsBtWorldInfoModuleOverride__;
  if (!worldInfoModulePromise) {
    const moduleUrl = new URL('../../../../world-info.js', import.meta.url).href;
    worldInfoModulePromise = import(moduleUrl).catch((error) => {
      console.warn('[BS BioTracker] import world-info module failed', error);
      return null;
    });
  }
  return worldInfoModulePromise;
}

function pushWorldBookNames(target, list) {
  for (const item of Array.isArray(list) ? list : []) {
    const name = String(item || '').trim();
    if (name && !target.includes(name)) target.push(name);
  }
}

/** 世界书设置对象的候选来源：正规扩展与酒馆助手 iframe 注入环境的布局都覆盖 */
function collectWorldInfoRoots(worldInfoModule = null) {
  const roots = [];
  const pushRoot = (root) => {
    if (root && typeof root === 'object' && !roots.includes(root)) roots.push(root);
  };
  pushRoot(worldInfoModule?.world_info);
  try { pushRoot(globalThis.world_info); } catch {}
  try { pushRoot(globalThis.world_info_settings?.world_info); } catch {}
  try { pushRoot(globalThis.power_user?.world_info); } catch {}
  try {
    const ctx = getHostContext();
    pushRoot(ctx?.world_info);
    pushRoot(ctx?.worldInfoSettings?.world_info);
  } catch {}
  try {
    const parentWin = globalThis.parent && globalThis.parent !== globalThis ? globalThis.parent : null;
    if (parentWin) {
      pushRoot(parentWin.world_info);
      pushRoot(parentWin.world_info_settings?.world_info);
    }
  } catch {}
  return roots;
}

export async function getActiveGlobalWorldBookNames() {
  const names = [];

  // 1) 经典 ST：world-info.js 模组的 selected_world_info（酒馆助手 iframe 注入时常 import 失败）
  const worldInfoModule = await getWorldInfoModule();
  pushWorldBookNames(names, worldInfoModule?.selected_world_info);

  // 2) 运行时全局
  try { pushWorldBookNames(names, globalThis.selected_world_info); } catch {}

  // 3) world_info.globalSelect（ST/TT 设置里的启用全域书）
  for (const root of collectWorldInfoRoots(worldInfoModule)) {
    pushWorldBookNames(names, root?.globalSelect);
  }

  // 4) 页面上的全域世界书多选框（若存在）
  try {
    const select = document.querySelector?.('#world_info');
    if (select?.selectedOptions) {
      pushWorldBookNames(names, Array.from(select.selectedOptions).map((option) => option.textContent || option.label || option.value));
    }
  } catch {}

  // 5) 酒馆助手 API
  for (const fn of [globalThis.getLorebookSettings, globalThis.TavernHelper?.getLorebookSettings]) {
    if (typeof fn !== 'function') continue;
    try {
      const lorebookSettings = await Promise.resolve(fn());
      pushWorldBookNames(names, lorebookSettings?.selected_global_lorebooks);
      pushWorldBookNames(names, lorebookSettings?.selected_world_info);
    } catch {}
  }

  return names;
}

function matchCharLoreEntry(entry, avatarBaseName, cardName) {
  if (!entry || typeof entry !== 'object') return false;
  const entryName = String(entry.name || '').trim();
  if (!entryName) return false;
  const entryBaseName = entryName.replace(/\.[^/.]+$/, '');
  if (avatarBaseName && (entryName === avatarBaseName || entryBaseName === avatarBaseName)) return true;
  if (cardName && (entryName === cardName || entryBaseName === cardName)) return true;
  return false;
}

/**
 * 角色附加知识书（charLore / extraBooks）名称列表。
 * 与主世界书 data.extensions.world 分开存储，旧版只读主书会漏掉。
 */
export async function getCharacterAdditionalWorldBookNames(ctx) {
  const names = [];

  // 1) 酒馆助手 API（iframe 注入环境；可能为 async）
  for (const fn of [globalThis.getCharLorebooks, globalThis.TavernHelper?.getCharLorebooks]) {
    if (typeof fn !== 'function') continue;
    try {
      const books = await Promise.resolve(fn({ type: 'all' }));
      if (books && typeof books === 'object') {
        pushWorldBookNames(names, books.additional);
        pushWorldBookNames(names, books.extraBooks);
      }
    } catch {}
  }

  // 2) world_info.charLore（world-info 模组与各运行时全局）
  const worldInfoModule = await getWorldInfoModule();
  const avatarBaseName = getCharacterAvatarBaseName(ctx);
  const cardName = String(getResolvedCharacter(ctx)?.card?.name || '').trim();
  for (const root of collectWorldInfoRoots(worldInfoModule)) {
    if (!Array.isArray(root?.charLore)) continue;
    const entry = root.charLore.find((item) => matchCharLoreEntry(item, avatarBaseName, cardName));
    if (entry) pushWorldBookNames(names, entry.extraBooks);
  }

  // 主世界书名不要混进附加列表
  const primary = String(getCharacterWorldBookName(ctx) || '').trim();
  return names.filter((name) => name && name !== primary);
}

/**
 * 加载角色附加知识书，返回带 source 标记的书列表。
 * filterBook 由调用方注入，避免 state ↔ registry/tracker 循环依赖。
 */
export async function loadCharacterAdditionalWorldBooks(ctx, { loadBook, filterBook, recentMessages = [] } = {}) {
  const names = await getCharacterAdditionalWorldBookNames(ctx);
  if (!names.length) return [];
  const load = typeof loadBook === 'function' ? loadBook : async (name) => loadGlobalWorldBook(ctx, name);
  const books = await Promise.all(names.map(async (name) => {
    try {
      let worldBook = await load(name);
      if (!worldBook) return null;
      if (typeof filterBook === 'function') worldBook = filterBook(worldBook, name, recentMessages);
      if (!worldBook) return null;
      const hasEntries = (Array.isArray(worldBook.entries) && worldBook.entries.length > 0)
        || (worldBook.entries && typeof worldBook.entries === 'object' && Object.keys(worldBook.entries).length > 0);
      if (!hasEntries) return null;
      return { ...worldBook, name, source: 'character_additional' };
    } catch (error) {
      console.warn(`[BS BioTracker] load character additional worldbook "${name}" failed`, error);
      return null;
    }
  }));
  return books.filter(Boolean);
}

export async function loadGlobalWorldBook(ctx, name) {
  const normalizedName = String(name || '').trim();
  if (!normalizedName) return null;
  if (canLoadHostWorldInfo(ctx)) {
    try {
      return await loadHostWorldInfo(ctx, normalizedName);
    } catch (error) {
      console.warn(`[BS BioTracker] load active global worldbook "${normalizedName}" failed`, error);
    }
  }
  try {
    const worldBook = await getHostWorldBook(normalizedName, 'global');
    if (worldBook) return worldBook;
  } catch (error) {
    console.warn(`[BS BioTracker] host get active global worldbook "${normalizedName}" failed`, error);
  }
  // 附加知识书有时只能按 character scope 取到
  try {
    const worldBook = await getHostWorldBook(normalizedName, 'character');
    if (worldBook) return worldBook;
  } catch {}
  return null;
}

export function getTargetNames(ctx, settings) {
  const names = String(settings.targetNames || '')
    .split(/[\n,，]+/)
    .map((item) => item.trim())
    .filter(Boolean);
  return [...new Set(names)];
}

export function getRegisteredTargetNames(ctx, settings, chatState = null) {
  const state = chatState || getChatState(ctx, settings);
  return Object.entries(state?.characters || {})
    .filter(([, item]) => item?.initialized)
    .map(([name]) => name);
}

/**
 * 追踪重点是提示模型优先检查的角色，不是过滤器；未点名的已注册角色仍会同步推进。
 */
export function getPriorityCharacterNames(ctx, settings, chatState = null) {
  const state = chatState || getChatState(ctx, settings);
  const targetNames = getTargetNames(ctx, settings);
  if (targetNames.length === 0) return [];
  return targetNames
    .map((name) => resolveRegisteredCharacterName(state, name))
    .filter((name, index, list) => name && list.indexOf(name) === index);
}

function normalizeCharacterLookupName(value) {
  return String(value || '').replace(/\s+/g, ' ').trim().toLocaleLowerCase();
}

export function resolveRegisteredCharacterName(chatState, targetName, options = {}) {
  const requireInitialized = options.requireInitialized !== false;
  const rawName = String(targetName || '').trim();
  if (!rawName) return '';
  const characters = chatState?.characters && typeof chatState.characters === 'object' ? chatState.characters : {};
  const isUsable = (entry) => entry && (!requireInitialized || entry.initialized === true);
  if (isUsable(characters[rawName])) return rawName;
  const normalized = normalizeCharacterLookupName(rawName);
  for (const [name, entry] of Object.entries(characters)) {
    if (!isUsable(entry)) continue;
    if (normalizeCharacterLookupName(name) === normalized) return name;
    if (normalizeCharacterLookupName(entry?.name) === normalized) return name;
  }
  return '';
}

/**
 * settledBefore：这个绝对楼层之前的讯息已经被追踪结算过，标上 already_settled，供上下文理解、不得重复结算；
 * 其余是这一轮要结算的新讯息，明确标上 new_message。只靠「没有 already_settled」表示新讯息时，
 * 模型有时会把最后一则也当成已结算，整轮回报无变化。
 */
export function buildRecentMessages(ctx, settings, endIndexExclusive = null, settledBefore = null) {
  const count = Math.max(2, Number(settings.contextSize) || 12);
  const chat = getHostChat(ctx);
  const end = Number.isInteger(endIndexExclusive) ? Math.max(0, Math.min(chat.length, endIndexExclusive)) : chat.length;
  const start = Math.max(0, end - count);
  return chat.slice(start, end).map((message, offset) => ({
    name: message.name || (message.is_user ? ctx.name1 : ctx.name2) || '',
    role: message.is_user ? 'user' : 'assistant',
    // 变量系统写在讯息里的更新区块（MVU、小白 X）不是剧情，留着会干扰判断
    text: stripVariableUpdateBlocks(message.mes || ''),
    ...(Number.isInteger(settledBefore) && start + offset < settledBefore ? { already_settled: true } : { new_message: true }),
  }));
}

export function buildMessageSignature(ctx, message) {
  if (!message) return '';
  return [
    message.is_user ? 'user' : 'assistant',
    String(message.name || (message.is_user ? ctx.name1 : ctx.name2) || ''),
    String(message.mes || ''),
  ].join('|');
}

function hashStringFNV1a(value, seed = MESSAGE_DIGEST_SEED) {
  let hash = seed >>> 0;
  const text = String(value || '');
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  return hash >>> 0;
}

function foldMessageSignatureDigest(seed, signature) {
  let hash = seed >>> 0;
  hash ^= hashStringFNV1a(signature, MESSAGE_DIGEST_SEED);
  hash = Math.imul(hash, 16777619) >>> 0;
  return hash >>> 0;
}

export function buildMessageDigest(ctx, endIndexExclusive = null) {
  const chat = getHostChat(ctx);
  const end = Number.isInteger(endIndexExclusive) ? Math.max(0, Math.min(chat.length, endIndexExclusive)) : chat.length;
  let hash = MESSAGE_DIGEST_SEED;
  for (let index = 0; index < end; index += 1) {
    hash = foldMessageSignatureDigest(hash, buildMessageSignature(ctx, chat[index]));
  }
  return hash.toString(16).padStart(8, '0');
}

/**
 * 快照涵盖到的最后一则讯息的签名（杂凑过，避免快照膨胀）。
 *
 * 不用整段前缀 digest：TT 的聊天视图是稀疏阵列（`new Array(totalCount)` 只填入已载入的窗口），
 * 对 0..count 做前缀杂凑会把未载入的洞一起算进去，结果随载入范围而变。
 * 边界这一则才是决定快照有效性的关键，而且通常就在已载入范围内。
 */
export function buildBoundaryMessageSignature(ctx, messageCount) {
  const chat = getHostChat(ctx);
  const index = Math.floor(Number(messageCount) || 0) - 1;
  if (index < 0 || index >= chat.length) return '';
  const message = chat[index];
  // 稀疏视图未载入处取不到讯息，回传空字串代表「无从比对」
  if (!message) return '';
  return hashStringFNV1a(buildMessageSignature(ctx, message)).toString(16).padStart(8, '0');
}

/**
 * 快照的边界讯息是否仍与当前聊天一致。
 *
 * 只比 messageCount 会让「删楼后长度恰好对上」的旧快照被当成完全匹配，
 * 于是从一个内容已经不同的基准继续跑，后续对账一路错下去。
 *
 * 但两种情况无从比对：旧快照没有这个栏位；TT 稀疏视图该位置尚未载入。
 * 这时维持原本只比 messageCount 的行为——宁可放行，也不要误判为失效而触发不必要的整段回放。
 */
export function isSnapshotBoundaryIntact(ctx, snapshot, messageCount) {
  const recorded = String(snapshot?.boundarySignature || '');
  if (!recorded) return true;
  const current = buildBoundaryMessageSignature(ctx, messageCount);
  if (!current) return true;
  return recorded === current;
}

function createSnapshotCharacterBaseline(name = '') {
  return {
    name: String(name || '').trim(),
    initialized: false,
    profile: {
      visualCue: null,
      cooldown: {
        orgasmOvulationUsed: false,
        naturalOvulationUsed: false,
        pregnancyPressureWarning: false,
        siblingInteractionUsed: false,
      },
      base: {
        isHere: true,
        days: 0,
        fertilizationDays: 0,
        latestSexDays: null,
        penetrationState: 'idle',
        penetrationSource: null,
        age: null,
        stage: null,
        race: '人类',
        derivedType: null,
        sperms: [],
        eggs: 0,
        // 卵子品质（1.5.3）：个人基准、这一轮的卵、这一轮的周期长度系数
        eggQuality: 1,
        cycleEggQuality: 1,
        cycleLengthFactor: 1,
        libido: 0,
        uterinePressure: 0,
        vitality: getVitalityInitByLevel(4),
        psyStress: getPsyStressInitByLevel(4),
        vitalityLevel: 4,
        psyStressLevel: 4,
        uterineAtony: 0,
        // 宫脱（1.6.0，prolapse.js）：0–4，整数部分是分级
        prolapse: 0,
        seasonCycle: 0,
        // 鞘偏移（1.2.4）：实际舒适的深度，−1～+1
        sheathOffset: 0,
        // 身体基准与倾向（1.3.1，maternal_body.js）：体重、胸、臀、母体倾向、胸臀增长倾向；注册时再按角色卡或抽样填
        ...createBodyBaseFields(),
      },
      pregnant: {
        pregnantDays: 0,
        effectivePregnantDays: 0,
        laborHours: 0,
        effectiveLaborHours: 0,
        laborPhase: null,
        laborBirthNumber: 0,
        deliveredCount: 0,
        extensionCount: 0,
        extensionUntilDays: null,
        presentingEmbryoId: null,
        laborPain: 0,
        prodromalOriginStage: null,
        prodromalRemainingHours: 0,
        prodromalDelayProgressHours: 0,
        fetusesCount: 0,
        fetalEnergyDrain: 0,
        blockage: null,
        acceleration: null,
        boons: null,
        fetuses: [],
      },
      experience: {
        virginity: null,
        latestSexPartner: null,
        emotionalMates: [],
        marriageMates: [],
        pregnantExperience: 0,
        naturalBirthExperience: 0,
        surgicalBirthExperience: 0,
        miscarriageExperience: 0,
        abortionExperience: 0,
      },
      psychology: {
        mens: buildEmptyPsychologyGroup(PSY_MENS_FIELDS, PSY_MENS_BOOL_FIELDS),
        preg: buildEmptyPsychologyGroup(PSY_PREG_FIELDS, PSY_PREG_BOOL_FIELDS),
        stageProfiles: {},
      },
      cognitionRecords: [],
      children: [],
      skills: [],
      talents: [],
      skillHistory: [],
      diary: [],
      bio: {
        menstrualLengthRatio: 1.0,
        dormancyDays: 0,
        seasonCycles: 1,
        gestationSpeciesSpeed: 1.0,
        gestationEffectiveSpeed: 1.0,
        gestationModifierMultiplier: 1.0,
        gestationModifierName: '',
        gestationModifierDescription: '',
        birthDifficulty: 1.0,
        breedTolerance: 1.0,
        impregnationDifficulty: 1.0,
        orgasmOvulationAmount: 1,
        identicalProbability: 5,
        recoveryDays: 56,
      },
      metabolism: {
        excretion: 0,
        hunger: 0,
        sleep: 0,
        flux: 0,
        milk: 0,
        odor: 0,
        companionship: 0,
      },
      descriptions: {
        normalDescription: [],
        pregnantDescription: [],
      },
      wardrobe: {
        enabled: true,
        items: [createDefaultWardrobeItem()],
      },
      outfit: {
        mainItemId: null,
        accessoryItemIds: [],
        transientItems: [],
        wearState: DEFAULT_WEAR_STATE,
        pregFit: null,
      },
      notify: {
        firstly: '',
        secondly: '',
        thirdly: '',
      },
      immune: {
        metabolism: false,
        miscarriage: false,
        realisticLabor: false,
        crossSpecies: false,
        // 痛即为爽（1.4.2）：天生把分娩、妊娠、月经的痛感受为快感，只改描写
        painPleasure: false,
        // 产乳体质（1.5.4）：不怀孕也能产奶，与孕期、产后叠加
        lactating: false,
        // 宫脱免疫（1.6.0）：宫压、产程、插入、剧情都不会让子宫脱垂
        prolapse: false,
      },
      // 显示用的外观（1.4.3）：孕体特写的肤色、乳头色、乳晕大小、肚脐、妊娠纹，null 照预设；只给画面用，不送提示词
      display: { skinColor: null, nippleColor: null, nippleSize: null, navel: null, navelSize: null, stretchMarks: null, anusShape: null, vulvaMaturity: null, vulvaTraces: null },
    },
  };
}

function compactSnapshotRecord(value) {
  if (!isPlainObject(value)) return value;
  const result = {};
  for (const [key, entry] of Object.entries(value)) {
    if (entry === undefined || entry === null || entry === '') continue;
    result[key] = entry;
  }
  return result;
}

function compactSnapshotArrayEntries(list) {
  if (!Array.isArray(list)) return [];
  return list
    .filter((item) => item && typeof item === 'object')
    .map((item) => compactSnapshotRecord(item));
}

const SNAPSHOT_RUNTIME_CARRY_KEYS = Object.freeze(['hourCarryMinutes', 'dayCarryMinutes', 'lifestyleWeekCarryMinutes']);

function normalizeCharacterForSnapshot(character, name = '') {
  const next = cloneValue(character || {});
  next.name = String(next.name || name || '').trim();
  next.initialized = Boolean(next.initialized);
  next.profile = next.profile && typeof next.profile === 'object' ? next.profile : {};
  next.profile.psychology = normalizePsychologyState(next.profile.psychology);
  next.profile.base = next.profile.base && typeof next.profile.base === 'object' ? next.profile.base : {};
  next.profile.pregnant = next.profile.pregnant && typeof next.profile.pregnant === 'object' ? next.profile.pregnant : {};
  next.profile.children = compactSnapshotArrayEntries(next.profile.children);
  next.profile.diary = compactSnapshotArrayEntries(next.profile.diary);
  next.profile.pregnant.fetuses = compactSnapshotArrayEntries(next.profile.pregnant.fetuses);
  next.profile.base.sperms = compactSnapshotArrayEntries(next.profile.base.sperms);
  next.profile.descriptions = compactSnapshotRecord(next.profile.descriptions || {});
  next.profile.notify = compactSnapshotRecord(next.profile.notify || {});
  delete next.updatedAt;
  // runtime 只留两类：
  // - 孕前原值：回溯楼层后少了它，分娩时会把孕期调整过的耐受当成原值还原回去，永久偏掉
  // - 时间零头（不满一小时、一天、一周的分钟）：追踪每一轮开始都从快照还原，零头不进快照就每轮归零，
  //   每轮只推进几十分钟时永远凑不满一小时，产程胎动、停滞、快速通道等每小时事件与跨日提醒都不会发生
  const runtime = next.runtime || {};
  delete next.runtime;
  const kept = {};
  if (runtime.originalPregnancyBio && typeof runtime.originalPregnancyBio === 'object') kept.originalPregnancyBio = runtime.originalPregnancyBio;
  for (const key of SNAPSHOT_RUNTIME_CARRY_KEYS) {
    const value = Number(runtime[key]);
    if (Number.isFinite(value) && value > 0) kept[key] = value;
  }
  if (Object.keys(kept).length > 0) next.runtime = kept;
  return next;
}

function packSnapshotCharacters(characters) {
  const source = characters && typeof characters === 'object' ? characters : {};
  const packed = {};
  for (const [name, item] of Object.entries(source)) {
    const normalized = normalizeCharacterForSnapshot(item, name);
    const baseline = createSnapshotCharacterBaseline(normalized.name || name);
    const patch = buildStateDeltaPatch(baseline, normalized);
    packed[name] = patch && typeof patch === 'object' ? patch : {};
  }
  return packed;
}

/** 快照里的角色一律存成「相对预设角色的差异」（default_delta_v1），这里还原 */
function unpackSnapshotCharacters(characters, normalize = true, legacy = false) {
  if (!characters || typeof characters !== 'object') return {};
  const unpacked = {};
  for (const [name, item] of Object.entries(characters)) {
    const baseline = createSnapshotCharacterBaseline(name);
    if (legacy) {
      for (const key of ['emotionalMates', 'marriageMates', 'unclassifiedLossExperience', 'abortionExperience']) delete baseline.profile.experience[key];
      baseline.profile.experience.emotionalMate = null;
      baseline.profile.experience.marriageMate = null;
    }
    const restored = applyStateDeltaPatch(baseline, item && typeof item === 'object' ? item : {});
    unpacked[name] = normalize ? normalizeCharacterPsychologyState(restored) : restored;
  }
  return unpacked;
}

function exportChatStateSnapshotPayload(chatState) {
  return {
    snapshotSchema: 'packed_v2',
    charactersFormat: 'default_delta_v1',
    skillBaselinePrompt: String(chatState.skillBaselinePrompt || ''),
    skillCatalog: normalizeSkillCatalog(chatState.skillCatalog),
    nextSkillId: normalizeNextSkillId(chatState.skillCatalog, chatState.nextSkillId),
    cardSkillSeedApplied: chatState.cardSkillSeedApplied === true,
    lastAttemptedSignature: sanitizeStoredSignature(chatState.lastAttemptedSignature),
    lastProcessedSignature: sanitizeStoredSignature(chatState.lastProcessedSignature),
    lastRunAt: chatState.lastRunAt || 0,
    sceneSummary: chatState.sceneSummary || '',
    minutesPassed: chatState.minutesPassed || 0,
    ...exportNests(chatState),
    characters: packSnapshotCharacters(chatState.characters),
    // 精方档案进快照，删楼回溯与卵方一样还原；转成普通物件才能做差异比对
    sires: cloneValue({ ...normalizeSires(chatState.sires, chatState.minutesPassed || 0) }),
    dormant: cloneValue(chatState.dormant && typeof chatState.dormant === 'object' ? chatState.dormant : { characters: {}, sires: {} }),
    lastRawResult: summarizeRawResult(chatState.lastRawResult),
    lastOperationLogs: summarizeOperationLogs(chatState.lastOperationLogs),
    // 叙事导演（1.6.2）：这一楼的生理提示与冷却跟着楼层走，删楼、重骰才不会拿到被删那一楼的提示
    narrativeCues: Array.isArray(chatState.narrativeCues) ? [...chatState.narrativeCues] : [],
    narrativeDirector: cloneValue(chatState.narrativeDirector && typeof chatState.narrativeDirector === 'object' ? chatState.narrativeDirector : {}),
    // 伴孕反应（1.7.6）：固定抽值与还在的反应跟着楼层走
    ...(chatState.couvade ? { couvade: cloneValue(chatState.couvade) } : {}),
    // 跨角色的妊娠认知（1.7.6）
    ...(chatState.pregnancyViews ? { pregnancyViews: cloneValue(chatState.pregnancyViews) } : {}),
  };
}

function sanitizeStoredSignature(value) {
  const text = String(value || '');
  if (!text) return '';
  if (text.length <= 120) return text;
  return `hash:${hashStringFNV1a(text, MESSAGE_DIGEST_SEED).toString(16).padStart(8, '0')}`;
}

function normalizeSnapshotToolArguments(value) {
  if (value === undefined) return undefined;
  if (typeof value === 'string') {
    try {
      const parsed = JSON.parse(value);
      return parsed && typeof parsed === 'object' ? summarizeSnapshotDebugValue(parsed) : value.slice(0, MAX_RAW_RESULT_TEXT_LENGTH);
    } catch {
      return value.slice(0, MAX_RAW_RESULT_TEXT_LENGTH);
    }
  }
  if (value && typeof value === 'object') return summarizeSnapshotDebugValue(value);
  return value;
}

function summarizeSnapshotDebugValue(value, depth = 0) {
  if (typeof value === 'string') return value.slice(0, MAX_RAW_RESULT_TEXT_LENGTH);
  if (!value || typeof value !== 'object') return value;
  if (depth >= 8) return '[Object]';
  if (Array.isArray(value)) return value.slice(0, MAX_SNAPSHOT_DEBUG_ITEMS).map((item) => summarizeSnapshotDebugValue(item, depth + 1));
  const result = {};
  for (const [key, child] of Object.entries(value)) {
    result[key] = summarizeSnapshotDebugValue(child, depth + 1);
  }
  return result;
}

export function summarizeRawResult(value) {
  if (!value || typeof value !== 'object') return null;
  const toolCalls = Array.isArray(value.tool_calls)
    ? value.tool_calls.map((call) => {
        const item = { name: String(call?.name || '') };
        const args = normalizeSnapshotToolArguments(call?.arguments);
        if (args !== undefined) item.arguments = args;
        return item;
      })
    : [];
  const characterChecks = Array.isArray(value.character_checks)
    ? value.character_checks.slice(0, MAX_SNAPSHOT_DEBUG_ITEMS).map((check) => ({
        female: String(check?.female || ''),
        status: String(check?.status || ''),
      }))
    : [];
  const coverage = value.character_check_coverage && typeof value.character_check_coverage === 'object'
    ? summarizeSnapshotDebugValue(value.character_check_coverage)
    : undefined;
  const message = typeof value.message === 'string' ? value.message.slice(0, MAX_RAW_RESULT_TEXT_LENGTH) : undefined;
  const error = typeof value.error === 'string' ? value.error.slice(0, MAX_RAW_RESULT_TEXT_LENGTH) : undefined;
  const result = {};
  if (message) result.message = message;
  if (error) result.error = error;
  if (toolCalls.length > 0) result.tool_calls = toolCalls;
  if (characterChecks.length > 0) result.character_checks = characterChecks;
  if (coverage) result.character_check_coverage = coverage;
  return Object.keys(result).length > 0 ? result : null;
}

export function summarizeOperationLogs(value) {
  if (!Array.isArray(value)) return [];
  return value.slice(0, MAX_SNAPSHOT_DEBUG_ITEMS).map((item) => {
    const log = {
      name: String(item?.name || ''),
      applied: Boolean(item?.applied),
      message: String(item?.message || '').slice(0, MAX_RAW_RESULT_TEXT_LENGTH),
    };
    if (item?.notify && typeof item.notify === 'object') log.notify = summarizeSnapshotDebugValue(item.notify);
    const args = normalizeSnapshotToolArguments(item?.arguments);
    if (args !== undefined) log.arguments = args;
    return log;
  });
}

function sanitizeSnapshotPayload(payload) {
  const next = cloneValue(payload || createEmptyChatState());
  next.skillCatalog = normalizeSkillCatalog(next.skillCatalog);
  next.nextSkillId = normalizeNextSkillId(next.skillCatalog, next.nextSkillId);
  next.lastAttemptedSignature = sanitizeStoredSignature(next.lastAttemptedSignature);
  next.lastProcessedSignature = sanitizeStoredSignature(next.lastProcessedSignature);
  next.lastRawResult = summarizeRawResult(next.lastRawResult);
  next.lastOperationLogs = summarizeOperationLogs(next.lastOperationLogs);
  return next;
}

function buildStateDeltaPatch(previousValue, nextValue) {
  if (previousValue === nextValue) return undefined;
  if (Array.isArray(previousValue) || Array.isArray(nextValue)) {
    if (areSnapshotArraysEqual(previousValue, nextValue)) return undefined;
    const appendPatch = createSnapshotArrayAppendPatch(previousValue, nextValue);
    return appendPatch || cloneValue(nextValue);
  }
  if (!isPlainObject(previousValue) || !isPlainObject(nextValue)) {
    return JSON.stringify(previousValue) === JSON.stringify(nextValue) ? undefined : cloneValue(nextValue);
  }

  const patch = {};
  let changed = false;
  const keys = new Set([...Object.keys(previousValue), ...Object.keys(nextValue)]);
  for (const key of keys) {
    if (!Object.prototype.hasOwnProperty.call(nextValue, key)) {
      patch[key] = createSnapshotDeleteSentinel();
      changed = true;
      continue;
    }
    if (!Object.prototype.hasOwnProperty.call(previousValue, key)) {
      patch[key] = cloneValue(nextValue[key]);
      changed = true;
      continue;
    }
    const childPatch = buildStateDeltaPatch(previousValue[key], nextValue[key]);
    if (childPatch !== undefined) {
      patch[key] = childPatch;
      changed = true;
    }
  }
  return changed ? patch : undefined;
}

function applyStateDeltaPatch(previousValue, deltaPatch) {
  if (deltaPatch === undefined) return cloneValue(previousValue);
  if (isSnapshotDeleteSentinel(deltaPatch)) return undefined;
  if (isSnapshotArrayAppendPatch(deltaPatch)) return applySnapshotArrayAppendPatch(previousValue, deltaPatch);
  if (Array.isArray(deltaPatch) || !isPlainObject(deltaPatch)) return cloneValue(deltaPatch);

  const base = isPlainObject(previousValue) ? cloneValue(previousValue) : {};
  for (const [key, value] of Object.entries(deltaPatch)) {
    if (isSnapshotDeleteSentinel(value)) {
      delete base[key];
      continue;
    }
    const nextValue = applyStateDeltaPatch(base[key], value);
    if (nextValue === undefined) delete base[key];
    else base[key] = nextValue;
  }
  return base;
}

function getSerializedSize(value) {
  try {
    return JSON.stringify(value).length;
  } catch {
    return Number.MAX_SAFE_INTEGER;
  }
}

function shouldStoreFullSnapshot(snapshotIndex, fullPayload, deltaPatch) {
  if (snapshotIndex <= 0) return true;
  if (snapshotIndex % SNAPSHOT_FULL_INTERVAL === 0) return true;
  if (deltaPatch === undefined) return false;
  const fullSize = getSerializedSize(fullPayload);
  const patchSize = getSerializedSize(deltaPatch);
  if (!Number.isFinite(fullSize) || fullSize <= 0) return true;
  return patchSize >= Math.floor(fullSize * SNAPSHOT_PATCH_SIZE_RATIO);
}

function trimChatStateSnapshots(chatState) {
  if (!Array.isArray(chatState?.snapshots)) return;
  if (chatState.snapshots.length <= MAX_CHAT_STATE_SNAPSHOTS) return;
  const startIndex = chatState.snapshots.length - MAX_CHAT_STATE_SNAPSHOTS;
  const materializedFirstPayload = materializeSnapshotPayloadAt(chatState.snapshots, startIndex);
  chatState.snapshots = chatState.snapshots.slice(startIndex);
  if (chatState.snapshots[0]) {
    chatState.snapshots[0] = {
      messageCount: Number.isInteger(chatState.snapshots[0].messageCount) ? chatState.snapshots[0].messageCount : 0,
      messageDigest: String(chatState.snapshots[0].messageDigest || ''),
      boundarySignature: String(chatState.snapshots[0].boundarySignature || ''),
      reason: String(chatState.snapshots[0].reason || 'state'),
      createdAt: Number(chatState.snapshots[0].createdAt || Date.now()),
      anchorVersion: Number(chatState.snapshots[0].anchorVersion) || 0,
      tailMessageId: String(chatState.snapshots[0].tailMessageId || ''),
      tailSwipeId: String(chatState.snapshots[0].tailSwipeId || ''),
      tailName: String(chatState.snapshots[0].tailName || ''),
      hostMutSeq: Number.isFinite(Number(chatState.snapshots[0].hostMutSeq)) ? Number(chatState.snapshots[0].hostMutSeq) : -1,
      replacementStamp: Number.isFinite(Number(chatState.snapshots[0].replacementStamp)) ? Number(chatState.snapshots[0].replacementStamp) : 0,
      snapshotMode: 'full',
      stateSnapshot: materializedFirstPayload,
    };
  }
}

/**
 * 移除符合条件的快照。快照可能只存「与前一份的差异」，所以被移除的后面那一份要先还原成完整快照。
 */
export function removeChatStateSnapshots(chatState, shouldRemove) {
  const snapshots = Array.isArray(chatState?.snapshots) ? chatState.snapshots : [];
  const removed = snapshots.map((snapshot, index) => Boolean(shouldRemove(snapshot, index)));
  if (!removed.includes(true)) return;
  const cache = new Map();
  const kept = [];
  snapshots.forEach((snapshot, index) => {
    if (removed[index]) return;
    if (!removed[index - 1] || snapshot?.snapshotMode !== 'patch') {
      kept.push(snapshot);
      return;
    }
    const { stateDelta: _delta, ...rest } = snapshot;
    kept.push({ ...rest, snapshotMode: 'full', stateSnapshot: materializeSnapshotPayloadAt(snapshots, index, cache) });
  });
  chatState.snapshots = kept;
}

function findSnapshotIndex(chatState, snapshot) {
  const snapshots = Array.isArray(chatState?.snapshots) ? chatState.snapshots : [];
  if (!snapshot || typeof snapshot !== 'object') return -1;
  const directIndex = snapshots.indexOf(snapshot);
  if (directIndex >= 0) return directIndex;
  return snapshots.findIndex((item) =>
    item
    && item.createdAt === snapshot.createdAt
    && item.messageCount === snapshot.messageCount
    && item.reason === snapshot.reason
    && String(item.messageDigest || '') === String(snapshot.messageDigest || ''));
}

function materializeSnapshotPayloadAt(snapshots, index, cache = new Map()) {
  if (!Array.isArray(snapshots) || index < 0 || index >= snapshots.length) return createEmptyChatState();
  if (cache.has(index)) return cloneValue(cache.get(index));

  const snapshot = snapshots[index];
  let payload;
  if (snapshot?.snapshotMode === 'patch') {
    const previousPayload = materializeSnapshotPayloadAt(snapshots, index - 1, cache);
    payload = applyStateDeltaPatch(previousPayload, snapshot.stateDelta || {});
  } else {
    payload = snapshot?.stateSnapshot ? cloneValue(snapshot.stateSnapshot) : createEmptyChatState();
  }

  cache.set(index, cloneValue(payload));
  return payload;
}

function createStoredSnapshotState(snapshots, payload, metadata = {}, cache = new Map()) {
  const snapshotIndex = Array.isArray(snapshots) ? snapshots.length : 0;
  const normalizedPayload = sanitizeSnapshotPayload(payload);
  const previousPayload = snapshotIndex > 0 ? materializeSnapshotPayloadAt(snapshots, snapshotIndex - 1, cache) : null;
  const deltaPatch = previousPayload ? buildStateDeltaPatch(previousPayload, normalizedPayload) : undefined;
  const baseRecord = {
    messageCount: Number.isInteger(metadata.messageCount) ? Math.max(0, metadata.messageCount) : 0,
    messageDigest: String(metadata.messageDigest || ''),
    boundarySignature: String(metadata.boundarySignature || ''),
    reason: String(metadata.reason || 'state'),
    createdAt: Number(metadata.createdAt || Date.now()),
    // 靜默正文替換識別錨點（anchorVersion 1）：記錄邊界樓層的身分、「當時的編輯
    // 事件計數」與「當時已見的替換戳值」。舊快照沒有這些欄位（anchorVersion 0）
    // → 永遠走原本的判定，零回歸。
    anchorVersion: Number(metadata.anchorVersion) || 0,
    tailMessageId: metadata.tailMessageId === undefined || metadata.tailMessageId === null ? '' : String(metadata.tailMessageId),
    tailSwipeId: metadata.tailSwipeId === undefined || metadata.tailSwipeId === null ? '' : String(metadata.tailSwipeId),
    tailName: metadata.tailName === undefined || metadata.tailName === null ? '' : String(metadata.tailName),
    hostMutSeq: Number.isFinite(Number(metadata.hostMutSeq)) ? Number(metadata.hostMutSeq) : -1,
    replacementStamp: Number.isFinite(Number(metadata.replacementStamp)) ? Number(metadata.replacementStamp) : 0,
  };

  if (shouldStoreFullSnapshot(snapshotIndex, normalizedPayload, deltaPatch)) {
    return {
      ...baseRecord,
      snapshotMode: 'full',
      stateSnapshot: normalizedPayload,
    };
  }

  return {
    ...baseRecord,
    snapshotMode: 'patch',
    stateDelta: deltaPatch || {},
  };
}

function getSnapshotRuntimeKey(snapshot) {
  if (!snapshot || typeof snapshot !== 'object') return '';
  return [
    Number.isInteger(snapshot.messageCount) ? snapshot.messageCount : 0,
    String(snapshot.messageDigest || ''),
    String(snapshot.reason || ''),
    Number(snapshot.createdAt || 0),
  ].join('|');
}

function markRestoredSnapshot(chatState, snapshot) {
  if (!chatState || typeof chatState !== 'object') return;
  Object.defineProperty(chatState, RESTORED_SNAPSHOT_RUNTIME_KEY, {
    value: getSnapshotRuntimeKey(snapshot),
    configurable: true,
    enumerable: false,
    writable: true,
  });
}

// ---- 状态回溯（唯读） ----
// 楼层快照本来就为了重抽、删楼时对账而保存（最近 MAX_CHAT_STATE_SNAPSHOTS 份）。
// 以下函数只把快照还原成复本给介面查看，不改动任何状态，也不会触发回滚。

/** 快照清单，最新的排最前面 */
export function listChatStateSnapshots(chatState) {
  const snapshots = Array.isArray(chatState?.snapshots) ? chatState.snapshots : [];
  return snapshots.map((snapshot, index) => ({
    index,
    messageCount: Number.isInteger(snapshot?.messageCount) ? snapshot.messageCount : 0,
    reason: String(snapshot?.reason || 'state'),
    createdAt: Number(snapshot?.createdAt) || 0,
  })).reverse();
}

/** 某份快照当时的角色、精方与技能目录（复本） */
export function getSnapshotRoster(chatState, index) {
  const payload = materializeSnapshotPayloadAt(chatState?.snapshots, index);
  const characters = unpackSnapshotCharacters(payload.characters);
  dropExpiredEffects(characters, payload.minutesPassed);
  return {
    characters,
    sires: { ...normalizeSires(payload.sires, payload.minutesPassed || 0) },
    skillCatalog: normalizeSkillCatalog(payload.skillCatalog),
  };
}

/** 某份快照当时某个角色的完整状态（复本）；那时还没有这个角色则回传 null */
export function getSnapshotCharacter(chatState, index, name) {
  const snapshots = Array.isArray(chatState?.snapshots) ? chatState.snapshots : [];
  if (!Number.isInteger(index) || index < 0 || index >= snapshots.length) return null;
  const payload = materializeSnapshotPayloadAt(snapshots, index);
  const characters = unpackSnapshotCharacters(payload.characters);
  dropExpiredEffects(characters, payload.minutesPassed);
  const character = characters?.[name];
  return character ? cloneValue(character) : null;
}

/** 日历页（1.5.2）：每份快照当时的故事分钟与某角色的档案（复本），旧到新；那时还没有这个角色的快照略过 */
export function listSnapshotCharacterTimeline(chatState, name) {
  const snapshots = Array.isArray(chatState?.snapshots) ? chatState.snapshots : [];
  const cache = new Map();
  const result = [];
  for (let index = 0; index < snapshots.length; index += 1) {
    const payload = materializeSnapshotPayloadAt(snapshots, index, cache);
    const character = unpackSnapshotCharacters(payload.characters)?.[name];
    dropExpiredBoons(character?.profile, Number(payload.minutesPassed) || 0);
    if (character?.profile) result.push({ minutes: Number(payload.minutesPassed) || 0, profile: cloneValue(character.profile) });
  }
  return result;
}

/** 某份快照当时的精方档案；旧快照没有精方表时回传 null */
export function getSnapshotSire(chatState, index, name) {
  const snapshots = Array.isArray(chatState?.snapshots) ? chatState.snapshots : [];
  if (!Number.isInteger(index) || index < 0 || index >= snapshots.length) return null;
  const sires = materializeSnapshotPayloadAt(snapshots, index).sires;
  const sire = sires && typeof sires === 'object' && Object.prototype.hasOwnProperty.call(sires, name) ? sires[name] : null;
  return sire ? cloneValue(sire) : null;
}

/** 逐栏位比对两份状态，回传有变化的叶节点 { path, before, after }；阵列以索引为路径 */
export function diffStateValues(before, after, prefix = '') {
  const isContainer = (value) => value !== null && typeof value === 'object';
  if (!isContainer(before) || !isContainer(after) || Array.isArray(before) !== Array.isArray(after)) {
    return JSON.stringify(before) === JSON.stringify(after) ? [] : [{ path: prefix || '(整体)', before, after }];
  }
  const keys = [...new Set([...Object.keys(before), ...Object.keys(after)])];
  const changes = [];
  for (const key of keys) {
    const path = prefix ? (Array.isArray(before) ? `${prefix}[${key}]` : `${prefix}.${key}`) : key;
    changes.push(...diffStateValues(before[key], after[key], path));
  }
  return changes;
}

export function restoreChatStateFromSnapshot(chatState, snapshot) {
  if (!snapshot) return;
  const snapshotIndex = findSnapshotIndex(chatState, snapshot);
  const payload = snapshotIndex >= 0
    ? materializeSnapshotPayloadAt(chatState.snapshots, snapshotIndex)
    : (snapshot?.stateSnapshot ? cloneValue(snapshot.stateSnapshot) : createEmptyChatState());
  chatState.lastAttemptedSignature = payload.lastAttemptedSignature || '';
  chatState.lastProcessedSignature = payload.lastProcessedSignature || '';
  chatState.lastRunAt = payload.lastRunAt || 0;
  chatState.sceneSummary = payload.sceneSummary || '';
  chatState.minutesPassed = payload.minutesPassed || 0;
  // 1.8.2 以前的快照没有巢穴
  restoreNests(chatState, payload);
  if (payload.skillBaselinePrompt !== undefined) chatState.skillBaselinePrompt = String(payload.skillBaselinePrompt || '');
  if (payload.skillCatalog !== undefined) chatState.skillCatalog = normalizeSkillCatalog(payload.skillCatalog);
  if (payload.nextSkillId !== undefined) chatState.nextSkillId = normalizeNextSkillId(chatState.skillCatalog, payload.nextSkillId);
  if (payload.cardSkillSeedApplied !== undefined) chatState.cardSkillSeedApplied = payload.cardSkillSeedApplied === true;
  chatState.characters = unpackSnapshotCharacters(payload.characters);
  dropExpiredEffects(chatState.characters, chatState.minutesPassed);
  // 1.2.0 以前的快照没有精方，还原成空表
  chatState.sires = normalizeSires(payload.sires, payload.minutesPassed || 0);
  // 1.5.1 以前的快照没有停用档，还原成空的
  chatState.dormant = payload.dormant && typeof payload.dormant === 'object' ? cloneValue(payload.dormant) : { characters: {}, sires: {} };
  chatState.lastRawResult = payload.lastRawResult || null;
  chatState.lastOperationLogs = Array.isArray(payload.lastOperationLogs) ? payload.lastOperationLogs : [];
  // 1.6.2 以前的快照没有生理提示：还原成空的
  chatState.narrativeCues = Array.isArray(payload.narrativeCues) ? [...payload.narrativeCues] : [];
  chatState.narrativeDirector = payload.narrativeDirector && typeof payload.narrativeDirector === 'object' ? cloneValue(payload.narrativeDirector) : {};
  const views = normalizePregnancyViews(payload.pregnancyViews);
  if (views) chatState.pregnancyViews = views;
  else delete chatState.pregnancyViews;
  const couvade = normalizeCouvade(payload.couvade);
  if (couvade) chatState.couvade = couvade;
  else delete chatState.couvade;
  // 快照可能是开着的时候记的：现在关着就照关的处理
  syncCouvadeSwitch(chatState, chatState.couvadeEnabled);
}

export function recordChatStateSnapshot(ctx, chatState, options = {}) {
  if (!Array.isArray(chatState.snapshots)) chatState.snapshots = [];
  const messageCount = Number.isInteger(options.messageCount)
    ? Math.max(0, options.messageCount)
    : getHostChat(ctx).length;
  const snapshot = createStoredSnapshotState(
    chatState.snapshots,
    exportChatStateSnapshotPayload(chatState),
    {
      messageCount,
      messageDigest: hasAbsoluteHostChatView(ctx) ? '' : buildMessageDigest(ctx, messageCount),
      // 前缀 digest 在 TT 稀疏视图下无法计算，边界签名两种宿主都能用
      boundarySignature: buildBoundaryMessageSignature(ctx, messageCount),
      reason: String(options.reason || 'state'),
      createdAt: Date.now(),
      anchorVersion: options.anchorVersion,
      tailMessageId: options.tailMessageId,
      tailSwipeId: options.tailSwipeId,
      tailName: options.tailName,
      hostMutSeq: options.hostMutSeq,
      replacementStamp: options.replacementStamp,
    },
  );
  chatState.snapshots.push(snapshot);
  trimChatStateSnapshots(chatState);
  markRestoredSnapshot(chatState, snapshot);
  return snapshot;
}

export function getLatestMatchingSnapshot(ctx, chatState, messageCount = null) {
  const chatLength = getHostChat(ctx).length;
  const requestedCount = Number.isInteger(messageCount)
    ? Math.max(0, Math.min(chatLength, messageCount))
    : null;
  const snapshots = Array.isArray(chatState.snapshots) ? chatState.snapshots : [];
  for (let index = snapshots.length - 1; index >= 0; index -= 1) {
    const snapshot = snapshots[index];
    const count = Number.isInteger(snapshot?.messageCount) ? snapshot.messageCount : 0;
    if (requestedCount !== null) {
      if (count !== requestedCount) continue;
    } else if (count > chatLength) {
      continue;
    }
    // 长度对上还不够：边界讯息被删除或改写时，这个快照的基准已经不成立
    if (!isSnapshotBoundaryIntact(ctx, snapshot, count)) continue;
    return snapshot;
  }
  return null;
}

export function buildSignature(ctx, endIndexExclusive = null) {
  const chat = getHostChat(ctx);
  const end = Number.isInteger(endIndexExclusive) ? Math.max(0, Math.min(chat.length, endIndexExclusive)) : chat.length;
  const last = chat[end - 1];
  if (!last) return '';
  const content = String(last.mes || '');
  return [
    getChatSignatureKey(ctx),
    end,
    last.is_user ? 'user' : 'assistant',
    String(last.name || ''),
    content.length,
    hashStringFNV1a(content, MESSAGE_DIGEST_SEED).toString(16).padStart(8, '0'),
  ].join('|');
}

/**
 * 自动追踪只在 AI 回复定稿后进行。旧版另有 after_user（使用者一送出就追踪），但那时主线已经组好提示、
 * 正在生成：追踪结果赶不上这一轮，AI 这轮写的事也要等下次送出才被记录，还会与主线复制、MVU 解析抢时序
 */
export function shouldTriggerForMessage(lastMessage) {
  return Boolean(lastMessage) && !lastMessage.is_user;
}
