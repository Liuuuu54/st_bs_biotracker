import { trackSidecarWrite } from './save_sync.js';

const EMPTY_LIST = Object.freeze([]);
const HOST_CHAT_VIEW_CACHE = new WeakMap();
// 以 fallback id 为键而非 ctx：宿主 getContext() 每次都回新物件，
// 按 ctx 缓存的话自取 ctx 的渲染路径会退回 fallback key，读到空的聊天状态。
const HOST_STABLE_CHAT_ID_CACHE = new Map();
const TAURI_HISTORY_PAGE_SIZE = 200;
const TAURI_STATE_NAMESPACE = 'bs-biotracker';
const TAURI_STATE_KEY = 'chat-state-v1';
// 只合并 0.05 秒内的连续存档：拖得越久，页面在写入前刷新就丢得越多（离开确认框跳出时页面脚本是暂停的，补存送不出去）
const TAURI_STATE_SAVE_DELAY_MS = 50;
const TAURI_STATE_SAVE_QUEUE = new Map();
// 同一聊天的 sidecar 写入必须严格按发起顺序完成。只取消尚未开始的防抖计时器
// 不够：较旧的 setJson/updateChatState 若已在飞，仍可能晚于新写入完成，把刚删除
// 的角色资料覆盖回来。
const TAURI_STATE_WRITE_CHAIN = new Map();
const TAURI_STATE_KNOWN_MISSING_IDS = new Set();
const TAURI_STATE_LOAD_INFLIGHT = new Map();
// 已经确认过存档内容（读到了资料，或确认过没有存档）的聊天。
// 在确认之前绝不允许用空状态回写 sidecar，详见 shouldSkipBlankHostChatStateSave。
const TAURI_STATE_HYDRATED_IDS = new Set();
const TAURI_HANDLE_WAIT_TIMEOUT_MS = 3000;
const TAURI_HANDLE_WAIT_INTERVAL_MS = 100;
let SILLYTAVERN_SCRIPT_MODULE_PROMISE = null;
const HOST_EVENT_TYPE_KEYS = Object.freeze({
  appReady: 'APP_READY',
  chatChanged: 'CHAT_CHANGED',
  chatCreated: 'CHAT_CREATED',
  chatDeleted: 'CHAT_DELETED',
  chatRenamed: 'CHAT_RENAMED',
  messageSent: 'MESSAGE_SENT',
  characterRenamed: 'CHARACTER_RENAMED',
  groupChatCreated: 'GROUP_CHAT_CREATED',
  groupChatDeleted: 'GROUP_CHAT_DELETED',
  settingsUpdated: 'SETTINGS_UPDATED',
  worldInfoEntriesLoaded: 'WORLDINFO_ENTRIES_LOADED',
});

export function getHostKind() {
  if (globalThis.__TAURITAVERN__) return 'tauritavern';
  if (globalThis.Luker?.getContext) return 'luker';
  return 'sillytavern';
}

export function getHostContext() {
  try {
    return globalThis.Luker?.getContext?.() || globalThis.SillyTavern?.getContext?.() || null;
  } catch (error) {
    console.warn('[BS BioTracker] unable to read host context', error);
    return null;
  }
}

export async function getHostAgentRunBarrier(ctx, message) {
  if (getHostKind() !== 'tauritavern') return { state: 'not_applicable', runId: '' };
  const runId = String(message?.extra?.tauritavern?.agent?.runId || '').trim();
  if (!runId) return { state: 'not_applicable', runId: '' };
  const ready = globalThis.__TAURITAVERN__?.ready || globalThis.__TAURITAVERN_MAIN_READY__;
  if (ready && typeof ready.then === 'function') await ready;
  const agentApi = getTauriTavernApi()?.agent;
  if (typeof agentApi?.readEvents !== 'function') return { state: 'pending', runId };
  try {
    const result = await agentApi.readEvents({ runId, limit: 500 });
    const events = Array.isArray(result?.events) ? result.events : [];
    const types = new Set(events.map((event) => String(event?.type || '')));
    if (types.has('run_completed')) return { state: 'completed', runId };
    if (types.has('run_cancelled') || types.has('run_failed')) return { state: 'aborted', runId };
    return { state: 'pending', runId };
  } catch (error) {
    console.warn('[BS BioTracker] unable to read TauriTavern agent run events', error);
    return { state: 'pending', runId };
  }
}

export function subscribeHostEvent(ctx, eventName, handler) {
  const eventSource = ctx?.eventSource;
  const eventTypeKey = HOST_EVENT_TYPE_KEYS[eventName];
  const eventType = eventTypeKey ? ctx?.event_types?.[eventTypeKey] : null;
  if (!eventSource || !eventType || typeof eventSource.on !== 'function' || typeof handler !== 'function') return null;
  const safeHandler = (...args) => {
    try {
      const result = handler(...args);
      if (result && typeof result.catch === 'function') {
        result.catch((error) => console.error(`[BS BioTracker] host event ${eventName} failed`, error));
      }
    } catch (error) {
      console.error(`[BS BioTracker] host event ${eventName} failed`, error);
    }
  };
  eventSource.on(eventType, safeHandler);
  let active = true;
  return () => {
    if (!active) return;
    active = false;
    // SillyTavern 的 EventEmitter 只有 removeListener，没有 off
    if (typeof eventSource.off === 'function') eventSource.off(eventType, safeHandler);
    else if (typeof eventSource.removeListener === 'function') eventSource.removeListener(eventType, safeHandler);
  };
}

export function replaceHostEventSubscription(ctx, eventName, previousUnsubscribe, handler) {
  if (typeof previousUnsubscribe === 'function') previousUnsubscribe();
  return subscribeHostEvent(ctx, eventName, handler);
}

export function getHostChat(ctx) {
  const cached = ctx && typeof ctx === 'object' ? HOST_CHAT_VIEW_CACHE.get(ctx) : null;
  if (cached?.chatId === getHostChatId(ctx) && Array.isArray(cached.messages)) return cached.messages;
  return Array.isArray(ctx?.chat) ? ctx.chat : EMPTY_LIST;
}

export function hasAbsoluteHostChatView(ctx) {
  const cached = ctx && typeof ctx === 'object' ? HOST_CHAT_VIEW_CACHE.get(ctx) : null;
  return Boolean(cached?.chatId === getHostChatId(ctx) && cached.absolute === true);
}

function assignHistoryPage(target, page) {
  const startIndex = Math.max(0, Number(page?.startIndex) || 0);
  const messages = Array.isArray(page?.messages) ? page.messages : EMPTY_LIST;
  for (let index = 0; index < messages.length; index += 1) {
    target[startIndex + index] = messages[index];
  }
}

export async function refreshHostChatView(ctx, options = {}, retriesLeft = 2) {
  if (getHostKind() !== 'tauritavern') return getHostChat(ctx);
  const ready = globalThis.__TAURITAVERN__?.ready || globalThis.__TAURITAVERN_MAIN_READY__;
  if (ready && typeof ready.then === 'function') await ready;
  const api = getTauriTavernApi()?.chat;
  if (!api?.current?.windowInfo || !api?.current?.handle) return getHostChat(ctx);

  const info = await api.current.windowInfo();
  const totalCount = Math.max(0, Number(info?.totalCount) || 0);
  const contextSize = Math.max(2, Number(options.contextSize) || 12);
  const resumeIndexes = Array.isArray(options.resumeIndexes) ? options.resumeIndexes : [options.afterIndex];
  const afterIndex = resumeIndexes.reduce((latest, value) => {
    const index = Number(value);
    return Number.isInteger(index) && index >= 0 && index <= totalCount && index > latest ? index : latest;
  }, 0);
  const requiredStartIndex = Math.max(0, afterIndex - contextSize);
  const minimumTailSize = Math.max(contextSize, totalCount - requiredStartIndex);
  const handle = api.current.handle();
  const startChatId = getHostChatId(ctx);
  let page = await handle.history.tail({ limit: Math.min(TAURI_HISTORY_PAGE_SIZE, Math.max(1, minimumTailSize)) });
  const messages = new Array(totalCount);
  assignHistoryPage(messages, page);

  while (page?.hasMoreBefore && Number(page.startIndex) > requiredStartIndex) {
    // 翻页是异步的，期间宿主可能被切到另一个聊天：继续翻只会把两个聊天的楼层混在一起
    page = await handle.history.before(page, { limit: TAURI_HISTORY_PAGE_SIZE });
    assignHistoryPage(messages, page);
    if (getHostChatId(ctx) !== startChatId) break;
  }

  // 中途切换聊天 → 本轮结果作废，不写缓存；重试有限次，避免用户连续切聊天时无限递归
  if (getHostChatId(ctx) !== startChatId) {
    if (retriesLeft > 0) return refreshHostChatView(ctx, options, retriesLeft - 1);
    return getHostChat(ctx);
  }

  HOST_CHAT_VIEW_CACHE.set(ctx, {
    absolute: true,
    chatId: startChatId,
    messages,
    loadedStartIndex: Math.max(0, Number(page?.startIndex) || 0),
    totalCount,
  });
  return messages;
}

export function getHostCharacters(ctx) {
  return Array.isArray(ctx?.characters) ? ctx.characters : EMPTY_LIST;
}

/**
 * 聊天删除事件里被删的是哪个聊天。SillyTavern 传的是聊天档名字串（不含 .jsonl），
 * 其他宿主可能包成物件。认不出来就回空字串、不清任何资料：以前退回「目前开着的聊天」，
 * 结果删掉别的聊天时，正在玩的这个聊天的追踪状态被整个清空。
 */
export function extractDeletedChatKey(payload) {
  if (typeof payload === 'string') return payload.replace(/\.jsonl$/i, '').trim();
  const candidates = [
    payload?.chatId,
    payload?.chat_id,
    payload?.id,
    payload?.data?.chatId,
    payload?.data?.chat_id,
    payload?.data?.id,
  ];
  for (const candidate of candidates) {
    const value = String(candidate || '').trim();
    if (value) return value;
  }
  return '';
}

export function getHostChatId(ctx) {
  const fallbackId = getFallbackHostChatId(ctx);
  if (getHostKind() === 'tauritavern') {
    const stableId = HOST_STABLE_CHAT_ID_CACHE.get(fallbackId);
    if (stableId) return stableId;
  }
  return fallbackId;
}

/**
 * 聊天档本身的 id（宿主的 getCurrentChatId）。TauriTavern 的稳定 id 解析出来前后，getHostChatId 会从它换成稳定 id，
 * 但聊天没换；要判断「等待期间是不是切到别的聊天」就比这个。
 */
export function getHostChatFileId(ctx) {
  return getFallbackHostChatId(ctx);
}

/** 群组聊天档放在宿主共用的资料夹，档名在群组之间本来就不重复，共用一个归属 */
export const GROUP_CHAT_SCOPE = 'group';

/** 聊天键＝归属／聊天档名。档名只在同一张角色卡内唯一；档名不能含斜线，所以不会拆错 */
export function buildScopedChatKey(scope, chatFileName) {
  return scope ? `${scope}/${chatFileName}` : String(chatFileName);
}

/**
 * 目前聊天归谁：角色卡的 avatar 档名，或群组。取不到回空字串，键就只有档名。
 * 插件长期握着启动时的 ctx，它的 characterId 停在当时，但 getCurrentChatId 是即时的；
 * 所以同一个宿主就改看即时的 ctx，免得把聊天算到别张卡上。
 */
export function getHostChatScope(ctx) {
  const live = getHostContext();
  const runtime = live && ctx?.extensionSettings && live.extensionSettings === ctx.extensionSettings ? live : ctx;
  if (runtime?.groupId !== undefined && runtime?.groupId !== null && String(runtime.groupId)) return GROUP_CHAT_SCOPE;
  return String(getHostCharacters(runtime)[runtime?.characterId]?.avatar || '');
}

/**
 * 不含归属的聊天 id。讯息签名与送给模型的 chat_id 用它：签名存在存档里，
 * 若跟着键的格式变，升级或角色卡改名后会被当成新讯息而重复追踪。
 */
export function getHostChatSignatureId(ctx) {
  const chatId = getHostChatId(ctx);
  const prefix = buildScopedChatKey(getHostChatScope(ctx) || '', '');
  return prefix && chatId.startsWith(prefix) ? chatId.slice(prefix.length) : chatId;
}

/** 某张角色卡现有的聊天档名（不含 .jsonl）；卡片资料夹已不在回空阵列，问不到回 null */
export async function listHostCharacterChatFiles(ctx, avatar) {
  try {
    const headers = typeof ctx?.getRequestHeaders === 'function' ? ctx.getRequestHeaders() : { 'Content-Type': 'application/json' };
    const response = await fetch('/api/characters/chats', { method: 'POST', headers, body: JSON.stringify({ avatar_url: avatar, simple: true }) });
    if (!response.ok) return null;
    const data = await response.json();
    if (data?.error === true) return [];
    return Object.values(data || {}).map((entry) => String(entry?.file_name || '').replace(/\.jsonl$/i, ''));
  } catch (error) {
    console.warn('[BS BioTracker] unable to list character chats', error);
    return null;
  }
}

function getFallbackHostChatId(ctx) {
  try {
    const currentChatId = ctx?.getCurrentChatId?.();
    if (currentChatId !== undefined && currentChatId !== null && String(currentChatId)) {
      return buildScopedChatKey(getHostChatScope(ctx), currentChatId);
    }
  } catch (error) {
    console.warn('[BS BioTracker] unable to read current chat id', error);
  }
  if (ctx?.chatId !== undefined && ctx?.chatId !== null && String(ctx.chatId)) return buildScopedChatKey(getHostChatScope(ctx), ctx.chatId);
  return `${ctx?.characterId ?? 'char'}:${ctx?.groupId ?? 'solo'}`;
}

/** 临时键的样子：角色索引或 char，冒号后接 solo 或群组 id（ST 群组 id 是时间戳数字） */
export const PLACEHOLDER_CHAT_KEY_PATTERN = /^(?:\d+|char):(?:solo|\d+)$/;

/** 宿主还没给聊天 id 时的临时键（角色索引:群组）；切卡瞬间常见，不能当成一个真的聊天 */
export function isPlaceholderHostChatId(ctx, chatId = getHostChatId(ctx)) {
  return chatId === `${ctx?.characterId ?? 'char'}:${ctx?.groupId ?? 'solo'}`;
}

export async function resolveHostChatId(ctx) {
  const fallbackId = getFallbackHostChatId(ctx);
  if (getHostKind() !== 'tauritavern') return fallbackId;
  const cached = HOST_STABLE_CHAT_ID_CACHE.get(fallbackId);
  if (cached) return cached;
  const ready = globalThis.__TAURITAVERN__?.ready || globalThis.__TAURITAVERN_MAIN_READY__;
  if (ready && typeof ready.then === 'function') await ready;
  const handle = getCurrentTauriChatHandle();
  if (typeof handle?.stableId !== 'function') return fallbackId;
  try {
    const stableId = String(await handle.stableId() || '').trim();
    if (!stableId) return fallbackId;
    HOST_STABLE_CHAT_ID_CACHE.set(fallbackId, stableId);
    return stableId;
  } catch (error) {
    console.warn('[BS BioTracker] unable to resolve TauriTavern stable chat id', error);
    return fallbackId;
  }
}

export function getHostExtensionSettings(ctx) {
  if (!ctx || typeof ctx !== 'object') return null;
  if (!ctx.extensionSettings || typeof ctx.extensionSettings !== 'object') ctx.extensionSettings = {};
  return ctx.extensionSettings;
}

export function saveHostSettings(ctx) {
  try {
    ctx?.saveSettingsDebounced?.();
  } catch (error) {
    console.warn('[BS BioTracker] unable to save host settings', error);
  }
}

async function loadSillyTavernScriptModule() {
  if (!SILLYTAVERN_SCRIPT_MODULE_PROMISE) {
    // host.js 位于 public/scripts/extensions/third-party/<extension>/scripts。
    // 动态载入避免 TT／Luker 在启动时解析原版 ST 专用模组。
    SILLYTAVERN_SCRIPT_MODULE_PROMISE = import('../../../../../script.js').catch((error) => {
      SILLYTAVERN_SCRIPT_MODULE_PROMISE = null;
      throw error;
    });
  }
  return SILLYTAVERN_SCRIPT_MODULE_PROMISE;
}

/**
 * 原生 SillyTavern 的 saveSettingsDebounced 有约一秒等待窗；删除后立刻换页或重载时，
 * 计时器可能尚未执行。破坏性操作改用 ST 导出的 saveSettings，并等待请求结束。
 * ctx.saveSettings 是向前相容与测试入口；当前官方 context 未公开时动态载入 script.js。
 */
export async function saveHostSettingsImmediately(ctx) {
  if (getHostKind() !== 'sillytavern') return;
  try {
    if (typeof ctx?.saveSettings === 'function') {
      await ctx.saveSettings();
      return;
    }
    const module = await loadSillyTavernScriptModule();
    if (typeof module?.saveSettings !== 'function') {
      throw new Error('SillyTavern saveSettings is unavailable');
    }
    // ST 的 saveSettings 会自行捕获 fetch 错误，因此用成功事件确认这次写入。
    const savedEvent = module?.event_types?.SETTINGS_UPDATED;
    const eventSource = module?.eventSource;
    const canConfirmSave = Boolean(savedEvent && typeof eventSource?.on === 'function');
    let didSave = false;
    const markSaved = () => { didSave = true; };
    if (canConfirmSave) eventSource.on(savedEvent, markSaved);
    try {
      await module.saveSettings();
    } finally {
      if (canConfirmSave && typeof eventSource?.off === 'function') {
        eventSource.off(savedEvent, markSaved);
      }
    }
    if (canConfirmSave && !didSave) {
      throw new Error('SillyTavern settings save did not complete successfully');
    }
  } catch (error) {
    console.warn('[BS BioTracker] unable to save SillyTavern settings immediately', error);
    throw error;
  }
}

export function getHostChatCompletionSettings(ctx = null) {
  const runtime = ctx || getHostContext();
  const settings = runtime?.chatCompletionSettings;
  return settings && typeof settings === 'object' ? settings : null;
}

export function canLoadHostWorldInfo(ctx) {
  return typeof ctx?.loadWorldInfo === 'function';
}

export async function loadHostWorldInfo(ctx, name) {
  if (!canLoadHostWorldInfo(ctx)) return null;
  return ctx.loadWorldInfo(String(name || ''));
}

export async function getHostWorldBook(name, scope = 'global') {
  const worldBookApi = globalThis.ST_API?.worldBook;
  if (typeof worldBookApi?.get !== 'function') return null;
  const result = await worldBookApi.get({ name: String(name || ''), scope: String(scope || 'global') });
  return result?.worldBook || null;
}

/** chat 要是宿主扫描用的字串阵列（见 api.js 的 buildWorldInfoScanChat）；第三个参数是 isDryRun */
export async function getHostWorldInfoPrompt(ctx, chat, maxContext, isDryRun = true) {
  if (typeof ctx?.getWorldInfoPrompt !== 'function') return null;
  return ctx.getWorldInfoPrompt(chat, maxContext, isDryRun);
}

export function getHostPresetManager(ctx = null, apiId = 'openai') {
  const runtime = ctx || getHostContext();
  if (typeof runtime?.getPresetManager !== 'function') return null;
  return runtime.getPresetManager(apiId);
}

export async function listHostPresets() {
  const presetApi = globalThis.ST_API?.preset;
  return typeof presetApi?.list === 'function' ? presetApi.list() : null;
}

export async function getHostPreset(name, ctx = null) {
  const presetName = String(name || '').trim();
  if (!presetName) return null;
  const presetApi = globalThis.ST_API?.preset;
  if (typeof presetApi?.get === 'function') {
    const result = await presetApi.get({ name: presetName });
    if (result?.preset && typeof result.preset === 'object') return result.preset;
  }
  if (globalThis.openai_settings && typeof globalThis.openai_settings === 'object') {
    const preset = globalThis.openai_settings[presetName];
    if (preset && typeof preset === 'object') return preset;
  }
  const settings = getHostChatCompletionSettings(ctx);
  if (settings?.[presetName] && typeof settings[presetName] === 'object') return settings[presetName];
  if (settings?.presets?.[presetName] && typeof settings.presets[presetName] === 'object') return settings.presets[presetName];
  return null;
}

export async function registerHostExtensionMenuItem(options) {
  const uiApi = globalThis.ST_API?.ui;
  if (typeof uiApi?.registerExtensionsMenuItem !== 'function') return false;
  await uiApi.registerExtensionsMenuItem(options);
  return true;
}

export function getTauriTavernApi() {
  const api = globalThis.__TAURITAVERN__?.api;
  return api && typeof api === 'object' ? api : null;
}

function cloneHostValue(value) {
  if (typeof globalThis.structuredClone === 'function') return globalThis.structuredClone(value);
  return JSON.parse(JSON.stringify(value));
}

function getCurrentTauriChatHandle() {
  const api = getTauriTavernApi()?.chat;
  if (typeof api?.current?.handle !== 'function') return null;
  // TT 2.3 在还没开聊天（欢迎页）时直接抛错；没有聊天就没有句柄，不能让存设定跟着失败
  try { return api.current.handle(); } catch { return null; }
}

/**
 * 保守判空：只有确认不含任何用户资料才算空。
 * 判错方向要偏「非空」——把真资料误判为空会导致存档被洗掉，反之只是多写一次。
 * 不复用 state.js 的 isChatStateEffectivelyEmpty，因为 state.js 依赖本模块，反向 import 会成环。
 */
function isHostChatStateBlank(chatState) {
  if (!chatState || typeof chatState !== 'object') return true;
  const characters = chatState.characters;
  if (characters && typeof characters === 'object' && Object.keys(characters).length > 0) return false;
  if (Array.isArray(chatState.skillCatalog) && chatState.skillCatalog.length > 0) return false;
  if (Array.isArray(chatState.snapshots) && chatState.snapshots.length > 0) return false;
  return true;
}

/**
 * 防止空状态覆盖既有存档。
 *
 * TT／Luker 上 chatStates 不进全局设置，per-chat sidecar 是唯一真源，每次重开都靠 hydrate 读回来。
 * 一旦 hydrate 没成功（store 未就绪、宿主抛 Failed to resolve active character id 等），
 * 内存里就是一份刚建出来的空状态；而 getChatState 归一化时会顺手 saveSettings，
 * 把这份空状态按 handle 写进该聊天的 sidecar，真正的注册资料就此被洗掉。
 *
 * 因此：没确认过这个聊天存了什么之前，空状态一律不写。
 * 确认过之后（读到资料，或确认没有存档）才放行，使用者主动「清除」仍能正常落盘。
 */
function shouldSkipBlankHostChatStateSave(chatId, chatState) {
  if (!isHostChatStateBlank(chatState)) return false;
  // 未确认：不能拿空的覆盖；确认过本来就没有存档：没有东西要清，不留空档案
  return !TAURI_STATE_HYDRATED_IDS.has(chatId) || TAURI_STATE_KNOWN_MISSING_IDS.has(chatId);
}

/**
 * 是否已经确认过当前聊天的存档内容。
 * 原生宿主不依赖 sidecar，永远视为已确认；TT／Luker 未确认時代表这次载入没有定论，
 * 呼叫端应该稍后重试，而不是把面板当成「没有注册角色」。
 */
export function isHostChatStateConfirmed(ctx) {
  const hostKind = getHostKind();
  if (hostKind !== 'tauritavern' && hostKind !== 'luker') return true;
  return TAURI_STATE_HYDRATED_IDS.has(getHostChatId(ctx));
}

/**
 * 等待当前聊天的 store 句柄就绪。
 * 重开存档时 TT 主体可能已经 ready，但该聊天的 handle 还没挂上；
 * 原本直接当成「没有存档」返回，面板就会显示成未注册。这里给一段有限等待。
 */
/**
 * 先确认 sidecar 是否存在，避免直接 getJson 触发宿主的 not-found 弹窗。
 *
 * TauriTavern 把 store 读取 miss 当成后端错误：新聊天第一次探测时，
 * 使用者会看到一个红色的「后端错误 Failed to get chat store json …」，
 * 虽然不影响功能，但很吓人。后端其实提供了 list_character_chat_store_keys，
 * 只是前端包装的方法名未知，因此这里做特性探测：
 * 探得到就先列 key 再决定要不要读；探不到就回退成原本的直接读取。
 *
 * @returns {Promise<boolean|null>} true/false 为确定结果，null 表示无从检查
 */
async function tauriChatStoreHasKey(handle, namespace, key) {
  const store = handle?.store;
  if (!store) return null;
  const lister = [store.listKeys, store.list, store.keys, store.listJsonKeys]
    .find((candidate) => typeof candidate === 'function');
  if (!lister) return null;
  try {
    const result = await lister.call(store, { namespace });
    const keys = Array.isArray(result)
      ? result
      : (Array.isArray(result?.keys) ? result.keys : null);
    if (!keys) return null;
    return keys.some((entry) => String(entry?.key ?? entry) === key);
  } catch {
    // 列举本身失败就当作无从检查，交回原本的读取路径
    return null;
  }
}

async function waitForTauriChatStoreHandle(timeoutMs = TAURI_HANDLE_WAIT_TIMEOUT_MS) {
  let handle = getCurrentTauriChatHandle();
  if (typeof handle?.store?.getJson === 'function') return handle;
  const deadline = Date.now() + Math.max(0, Number(timeoutMs) || 0);
  while (Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, TAURI_HANDLE_WAIT_INTERVAL_MS));
    handle = getCurrentTauriChatHandle();
    if (typeof handle?.store?.getJson === 'function') return handle;
  }
  return null;
}

// Luker 2.8 的 getChatState／updateChatState 回 {ok, state|reason, hint} 信封、失败不抛错；
// 2.7 及更早直接回 payload。ok:false 当成读写失败抛出：读取失败不能当成「没有存档」去写空，写入失败不能当成已保存。
function unwrapLukerStateResult(result) {
  if (!result || typeof result !== 'object' || typeof result.ok !== 'boolean' || 'version' in result) return result;
  if (!result.ok) throw new Error(`Luker chat state ${result.reason || 'error'}${result.hint ? `: ${result.hint}` : ''}`);
  return result.state;
}

/**
 * SillyTavern：聊天状态另存一份在聊天档的 metadata（chat_metadata.bs_biotracker），汇出、汇入、
 * 改名与分支都带着走；settings.json 那份照旧是跨分页同步与日常读写的依据（见 state.js 的 hydrateChatStateFromHost）。
 * 一律重新取宿主内容：ST 换聊天时 chat_metadata 会换成另一个物件，手上的旧 ctx 指的是上一个聊天。
 */
const ST_METADATA_KEY = 'bs_biotracker';

function getStCurrentChatId(runtime) {
  try {
    const id = runtime?.getCurrentChatId?.();
    if (id !== undefined && id !== null && String(id)) return buildScopedChatKey(getHostChatScope(runtime), id);
  } catch {}
  return runtime?.chatId !== undefined && runtime?.chatId !== null && String(runtime.chatId)
    ? buildScopedChatKey(getHostChatScope(runtime), runtime.chatId)
    : '';
}

/** 聊天档 metadata 里的那份（三个宿主都写）；没有或格式不对回 null */
function readMetadataChatStateCopy() {
  const stored = getHostContext()?.chatMetadata?.[ST_METADATA_KEY];
  return stored?.version === 1 && stored.chatState && typeof stored.chatState === 'object' ? cloneHostValue(stored.chatState) : null;
}

/** 写进聊天档 metadata；metaChatId 是排程当下的聊天，写入时已换聊天就不写 */
function writeMetadataChatStateCopy(metaChatId, payload) {
  const runtime = getHostContext();
  if (!metaChatId || getStCurrentChatId(runtime) !== metaChatId) return;
  const metadata = runtime?.chatMetadata;
  if (!metadata || typeof metadata !== 'object' || typeof runtime.saveMetadataDebounced !== 'function') return;
  metadata[ST_METADATA_KEY] = payload;
  runtime.saveMetadataDebounced();
}

function loadStMetadataChatState() {
  const chatId = getStCurrentChatId(getHostContext());
  if (!chatId) return null;
  const stored = readMetadataChatStateCopy();
  TAURI_STATE_HYDRATED_IDS.add(chatId);
  if (stored) {
    TAURI_STATE_KNOWN_MISSING_IDS.delete(chatId);
    return stored;
  }
  TAURI_STATE_KNOWN_MISSING_IDS.add(chatId);
  return null;
}

export async function loadHostChatState(ctx = null) {
  const hostKind = getHostKind();
  if (hostKind === 'sillytavern') return loadStMetadataChatState();
  if (hostKind === 'luker') {
    const runtime = ctx || getHostContext();
    if (typeof runtime?.getChatState !== 'function') return null;
    try {
      const stored = unwrapLukerStateResult(await runtime.getChatState(TAURI_STATE_NAMESPACE));
      // 读到了（无论有没有资料）就算确认过内容，之后才允许写空
      const lukerChatId = getHostChatId(ctx);
      TAURI_STATE_HYDRATED_IDS.add(lukerChatId);
      if (stored?.version === 1 && stored.chatState && typeof stored.chatState === 'object') {
        TAURI_STATE_KNOWN_MISSING_IDS.delete(lukerChatId);
        return cloneHostValue(stored.chatState);
      }
      // 聊天旁没有：汇入的聊天只带着聊天档，从它的 metadata 接回
      const copy = readMetadataChatStateCopy();
      if (copy) {
        TAURI_STATE_KNOWN_MISSING_IDS.delete(lukerChatId);
        return copy;
      }
      TAURI_STATE_KNOWN_MISSING_IDS.add(lukerChatId);
    } catch (error) {
      // 读取失败＝内容未知，保持未确认状态，避免拿空的覆盖掉
      console.warn('[BS BioTracker] unable to load Luker chat state', error);
    }
    return null;
  }
  if (hostKind !== 'tauritavern') return null;
  const ready = globalThis.__TAURITAVERN__?.ready || globalThis.__TAURITAVERN_MAIN_READY__;
  if (ready && typeof ready.then === 'function') await ready;
  // 句柄还没挂上时不当成「没有存档」：等一小段时间，超时则维持未确认让呼叫端重试
  const handle = await waitForTauriChatStoreHandle();
  if (!handle) return null;
  // TT surfaces every backend store miss as an error toast, so remember chats
  // without stored state and skip repeat probes until our own save creates one.
  const chatId = await resolveHostChatId(ctx);
  // 聊天旁没有存档时（汇入的聊天拿到新的稳定 ID）从聊天档 metadata 接回
  const fallbackToMetadata = () => {
    const copy = readMetadataChatStateCopy();
    if (copy) TAURI_STATE_KNOWN_MISSING_IDS.delete(chatId);
    return copy;
  };
  if (TAURI_STATE_KNOWN_MISSING_IDS.has(chatId)) {
    TAURI_STATE_HYDRATED_IDS.add(chatId);
    return fallbackToMetadata();
  }
  const inflight = TAURI_STATE_LOAD_INFLIGHT.get(chatId);
  if (inflight) return inflight;
  const loadPromise = (async () => {
    // 能事先确认不存在时就不要读，省下宿主那个吓人的 not-found 错误弹窗
    const exists = await tauriChatStoreHasKey(handle, TAURI_STATE_NAMESPACE, TAURI_STATE_KEY);
    if (exists === false) {
      TAURI_STATE_KNOWN_MISSING_IDS.add(chatId);
      TAURI_STATE_HYDRATED_IDS.add(chatId);
      return fallbackToMetadata();
    }
    try {
      const stored = await handle.store.getJson({ namespace: TAURI_STATE_NAMESPACE, key: TAURI_STATE_KEY });
      // 读到了（无论有没有资料）就算确认过内容，之后才允许写空
      TAURI_STATE_HYDRATED_IDS.add(chatId);
      if (stored?.version === 1 && stored.chatState && typeof stored.chatState === 'object') {
        return cloneHostValue(stored.chatState);
      }
      return fallbackToMetadata();
    } catch (error) {
      if (/not found/i.test(String(error?.message || error))) {
        // 确认这个聊天没有存档，写空无害
        TAURI_STATE_KNOWN_MISSING_IDS.add(chatId);
        TAURI_STATE_HYDRATED_IDS.add(chatId);
        return fallbackToMetadata();
      } else {
        // 其它错误＝内容未知（store 未就绪、宿主报错等），保持未确认，避免拿空的覆盖掉
        console.warn('[BS BioTracker] unable to load TauriTavern chat state', error);
      }
    }
    return null;
  })();
  TAURI_STATE_LOAD_INFLIGHT.set(chatId, loadPromise);
  try {
    return await loadPromise;
  } finally {
    TAURI_STATE_LOAD_INFLIGHT.delete(chatId);
  }
}

function enqueueHostChatStateWrite(chatId, write) {
  const previous = TAURI_STATE_WRITE_CHAIN.get(chatId) || Promise.resolve();
  const current = previous.catch(() => {}).then(write);
  TAURI_STATE_WRITE_CHAIN.set(chatId, current);
  const cleanup = () => {
    if (TAURI_STATE_WRITE_CHAIN.get(chatId) === current) TAURI_STATE_WRITE_CHAIN.delete(chatId);
  };
  void current.then(cleanup, cleanup);
  return current;
}

function prepareHostChatStateSave(ctx, chatState) {
  const hostKind = getHostKind();
  if (!chatState || typeof chatState !== 'object') return null;
  if (hostKind === 'sillytavern') {
    const chatId = getStCurrentChatId(ctx || getHostContext());
    if (!chatId || typeof (ctx || getHostContext())?.saveMetadataDebounced !== 'function') return null;
    // 还没读过这个聊天的 metadata 时不拿空状态去盖（汇入的聊天第一次打开，本地还是空的）
    if (shouldSkipBlankHostChatStateSave(chatId, chatState)) return null;
    TAURI_STATE_KNOWN_MISSING_IDS.delete(chatId);
    const payload = { version: 1, chatState: cloneHostValue(chatState) };
    // 排程到写入之间换了聊天：不能把上一个聊天的状态写进这个聊天
    return { chatId, hostKind, write: async () => writeMetadataChatStateCopy(chatId, payload) };
  }
  if (hostKind === 'luker') {
    if (typeof ctx?.updateChatState !== 'function') return null;
    const chatId = getHostChatId(ctx);
    if (shouldSkipBlankHostChatStateSave(chatId, chatState)) return null;
    TAURI_STATE_KNOWN_MISSING_IDS.delete(chatId);
    const payload = { version: 1, chatState: cloneHostValue(chatState) };
    // Luker 汇出聊天不带 getChatState 的资料：另写一份进聊天档 metadata，汇出汇入才接得回来
    const metaChatId = getStCurrentChatId(ctx || getHostContext());
    return {
      chatId,
      hostKind,
      write: async () => {
        unwrapLukerStateResult(await ctx.updateChatState(TAURI_STATE_NAMESPACE, () => payload));
        writeMetadataChatStateCopy(metaChatId, payload);
      },
    };
  }
  if (hostKind !== 'tauritavern') return null;
  const handle = getCurrentTauriChatHandle();
  if (typeof handle?.store?.setJson !== 'function') return null;
  const chatId = getHostChatId(ctx);
  if (shouldSkipBlankHostChatStateSave(chatId, chatState)) return null;
  TAURI_STATE_KNOWN_MISSING_IDS.delete(chatId);
  const payload = { version: 1, chatState: cloneHostValue(chatState) };
  // TT 的聊天旁档案按稳定 ID 存，汇出的聊天档不带：另写一份进聊天档 metadata
  const metaChatId = getStCurrentChatId(ctx || getHostContext());
  return {
    chatId,
    hostKind,
    write: async () => {
      await handle.store.setJson({ namespace: TAURI_STATE_NAMESPACE, key: TAURI_STATE_KEY, value: payload });
      writeMetadataChatStateCopy(metaChatId, payload);
    },
  };
}

function warnHostChatStateSaveFailure(entry, error) {
  const hostName = entry?.hostKind === 'luker' ? 'Luker' : entry?.hostKind === 'sillytavern' ? 'SillyTavern chat metadata' : 'TauriTavern';
  console.warn(`[BS BioTracker] unable to save ${hostName} chat state`, error);
}

/** onWritten：确实写进聊天旁档案后呼叫，用来通知其他分页同步 */
export function scheduleHostChatStateSave(ctx, chatState, onWritten = null) {
  const entry = prepareHostChatStateSave(ctx, chatState);
  if (!entry) return;
  const { chatId } = entry;
  const previous = TAURI_STATE_SAVE_QUEUE.get(chatId);
  if (previous?.timer) clearTimeout(previous.timer);
  const timer = setTimeout(() => {
    const queued = TAURI_STATE_SAVE_QUEUE.get(chatId);
    if (!queued || queued.timer !== timer) return;
    TAURI_STATE_SAVE_QUEUE.delete(chatId);
    trackSidecarWrite(enqueueHostChatStateWrite(chatId, queued.entry.write), queued.onWritten)
      .catch((error) => warnHostChatStateSaveFailure(queued.entry, error));
  }, TAURI_STATE_SAVE_DELAY_MS);
  TAURI_STATE_SAVE_QUEUE.set(chatId, { entry, timer, onWritten });
}

/** 排程中、还没开始写的聊天旁存档数 */
export function getQueuedHostChatStateSaveCount() {
  return TAURI_STATE_SAVE_QUEUE.size;
}

/**
 * 取消尚未开始的防抖保存，把当前状态排到同聊天既有写入之后，并等待真正落盘。
 * 用于注销／清除等不能在写入完成前宣告成功的破坏性操作。
 */
export async function flushHostChatStateSave(ctx, chatState, onWritten = null) {
  const entry = prepareHostChatStateSave(ctx, chatState);
  if (!entry) return false;
  const pending = TAURI_STATE_SAVE_QUEUE.get(entry.chatId);
  if (pending?.timer) clearTimeout(pending.timer);
  TAURI_STATE_SAVE_QUEUE.delete(entry.chatId);
  await trackSidecarWrite(enqueueHostChatStateWrite(entry.chatId, entry.write), onWritten);
  return true;
}
