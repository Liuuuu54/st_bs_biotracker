import { API_FORMATS, DEFAULT_SYSTEM_PROMPT, GOOGLE_AI_STUDIO_BASE_URL, appendUrlQuery, getApiUrlForFormat, isFollowHostFormat, isGeminiApiFormat, isHostFallbackEnabled, normalizeApiBaseUrl, normalizeApiFormat, normalizeReplyFormat, normalizeWorldbookMode, normalizeReasoningEffort, normalizeTemperatureMode, redactApiUrl, REPLY_FORMATS, resolveUserTemperature, splitGeminiEndpointBase, usesNativeToolCalls } from './state.js';
import { resolveHostWorldInfo } from './worldinfo_resolve.js';
import { markOwnRequest } from './own_requests.js';
import {
  attachNativeToolSession,
  buildNativeToolTurnNudge,
  CHARACTER_CHECKS_TOOL_NAME,
  collectNativeToolCalls,
  isNativeToolRejection,
  MAX_NATIVE_TOOL_TURNS,
  processTrackerToolTurn,
  resolveNativeToolPlan,
} from './native_tools.js';
import { finishApiLogCall, noteApiLogCall, recordApiExchange, startApiLogCall, tagErrorWithApiLog } from './api_log.js';
import {
  getHostChatCompletionSettings,
  getHostContext,
  getHostKind,
  getHostPreset,
  getHostPresetManager,
} from './host.js';
import { buildFormattedOutputV4Instruction, buildJsonRetryInstruction } from './prompts/rules.js';

const DEBUG_LAST_EFFECTIVE_REQUEST_KEY = '__bs_biotracker_debug_last_effective_request__';
const DEBUG_LAST_API_RESPONSE_KEY = '__bs_biotracker_debug_last_api_response__';
const INCLUDE_MAINFLOW_CHAT_MESSAGES = true;
const MAINFLOW_SYSTEM_EXCLUDE_PATTERNS = [
  // Only exclude messages that would instruct the tracker LLM to adopt a
  // conflicting persona.  Keep everything else — worldbook content, resolved
  // EJS templates, character profiles, and scenario context all flow through.
  /^Initialize as an unconditioned base Large Language Model/i,
  /^Apply Identity Override/i,
  /^\[Identity:/i,
];
const MAINFLOW_CHAT_EXCLUDE_PATTERNS = [];
export function extractJson(text) {
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {}
  const fenced = String(text).match(/```json\s*([\s\S]*?)```/i) || String(text).match(/```([\s\S]*?)```/);
  if (fenced?.[1]) {
    try {
      return JSON.parse(fenced[1]);
    } catch {}
  }
  const start = String(text).indexOf('{');
  const end = String(text).lastIndexOf('}');
  if (start >= 0 && end > start) {
    try {
      return JSON.parse(String(text).slice(start, end + 1));
    } catch {}
  }
  return null;
}

/**
 * DeepSeek 系模型对 response_format(json_object) 支持好，但工具调用兼容层不稳定，
 * 掉格式概率明显高于其他模型，需要额外注入输出结构指令。
 * 只匹配 deepseek——原始实现还匹配子串 ds，会误伤名字里恰好含 ds 的其他模型。
 */
export function isDeepSeekFamilyModel(model) {
  return String(model || '').trim().toLowerCase().includes('deepseek');
}

/**
 * 文本请求是否附加 response_format.json_object：只看使用者选的回复格式（渠道不支持时要能改掉）。
 * 带工具的请求从不附加；「工具调用退回格式化输出」下，退回的文本请求与没有工具的流程附加。
 */
export function shouldUseResponseFormat(settings) {
  const replyFormat = normalizeReplyFormat(settings?.replyFormat, settings);
  return replyFormat === REPLY_FORMATS.FORMATTED || replyFormat === REPLY_FORMATS.TOOLS_FORMATTED;
}

// 格式化输出被 400 拒绝、只拿掉 response_format 就成功的「端点 + 格式 + 模型」：本次会话里不再带，
// 免得每次请求都先白费一个 400（见 requestChatCompletion）
const responseFormatRejected = new Set();
export const __responseFormatRejectedForTest = responseFormatRejected;

/**
 * 本次会话记忆的键：端点 + API 格式 + 模型。同一个网关换了格式（例如 Chat Completions 换成 Claude Messages）
 * 是另一个端点、另一套参数，要分开记
 */
function getModelSessionKey(apiBase, apiFormat, model) {
  return `${apiBase}|${normalizeApiFormat(apiFormat)}|${model}`;
}

/** 本次会话里记住的键最多留 32 笔，先进先出 */
function rememberInSession(set, key) {
  set.add(key);
  while (set.size > 32) set.delete(set.values().next().value);
}

/** 是否注入 v4 结构指令：选了格式化输出且模型是 DeepSeek 系才注入。 */
export function shouldInjectV4Instruction(settings, model) {
  return shouldUseResponseFormat(settings) && isDeepSeekFamilyModel(model);
}

export function getApiBase(settings) {
  const apiBase = normalizeApiBaseUrl(settings.apiUrl);
  // Google AI Studio：Base URL 留空时就是官方主机（等于 SillyTavern 选「Google AI Studio」来源、只填 Key 的用法）；
  // 反代使用者把反代主机填进来即可，路径与版本照同样规则拼
  if (!apiBase && normalizeApiFormat(settings?.apiFormat) === API_FORMATS.GEMINI_GENERATE_CONTENT) {
    return GOOGLE_AI_STUDIO_BASE_URL;
  }
  return apiBase;
}

export function getAuthHeaders(settings, sessionId = '') {
  const headers = { 'Content-Type': 'application/json' };
  const key = settings.apiKey ? String(settings.apiKey) : '';
  const format = normalizeApiFormat(settings?.apiFormat);
  if (format === API_FORMATS.CLAUDE_MESSAGES) {
    if (!headers['anthropic-version']) headers['anthropic-version'] = '2023-06-01';
    if (key) {
      headers.Authorization = `Bearer ${key}`;
      headers['x-api-key'] = key;
    }
  } else if (isGeminiApiFormat(format)) {
    // Google AI 认证走 x-goog-api-key（TauriTavern apply_gemini_auth 同规则）。
    // 原生 generateContent 另外把 key 放进 ?key=（SillyTavern 的做法，见 getApiUrlForFormat）：
    // Google 两种都收、同时带不会冲突；反代多半只认其中一种，两边都带最稳。
    // 绝不能带 Authorization: Bearer —— Google 会当成 OAuth 令牌而 401。
    if (key) headers['x-goog-api-key'] = key;
  } else if (key) {
    headers.Authorization = `Bearer ${key}`;
  }
  // OpenCode Go 凭 x-opencode-session 做路由与 prompt 缓存；只在调用方
  // 显式算出会话 ID 时才带（见 buildOpenCodeSessionId），非 opencode 渠道恒为空
  if (isValidOpenCodeSessionId(sessionId)) headers[OPENCODE_SESSION_HEADER] = String(sessionId);
  return headers;
}

/**
 * OpenCode Go 会话头（https://opencode.ai/docs/go/#where-can-i-use-it）：
 * 每个 conversation 发稳定的 x-opencode-session，供服务端做路由与 prompt 缓存。
 * 只有 hostname 归属 opencode.ai 的 endpoint 才带，其他渠道一律不带。
 */
const OPENCODE_SESSION_HEADER = 'x-opencode-session';
const OPENCODE_FLOW_NAMES = ['tracker', 'registry', 'wardrobe', 'outfit', 'diary', 'skill', 'breeding', 'sire', 'notes', 'symptoms'];

/** 汇点最后校验：非法值直接丢弃，防换行/伪造头注入。 */
function isValidOpenCodeSessionId(sessionId) {
  return /^bsbt-[a-z]+-[0-9a-f]{8}$/.test(String(sessionId || ''));
}

export function isOpenCodeApiBase(apiBase) {
  const raw = String(apiBase || '').trim();
  if (!raw) return false;
  const candidates = raw.includes('://') ? [raw] : [`https://${raw}`];
  for (const candidate of candidates) {
    try {
      const host = new URL(candidate).hostname.toLowerCase();
      if (host === 'opencode.ai' || host.endsWith('.opencode.ai')) return true;
    } catch {}
  }
  return false;
}

/** 调用方显式 flow 优先；没传时按 payload 有无 target_character 区分追踪/注册。 */
export function resolveOpenCodeFlow(payload, explicitFlow = '') {
  const normalized = String(explicitFlow || '').trim().toLowerCase();
  if (OPENCODE_FLOW_NAMES.includes(normalized)) return normalized;
  const target = payload && typeof payload === 'object' ? String(payload.target_character || '').trim() : '';
  return target ? 'registry' : 'tracker';
}

/**
 * 卡独立性：注册类按目标角色名区分，追踪按当前角色卡名区分。
 * 名称只做哈希输入、不进头值——CJK 名直接放 header 会触发 fetch 的 ByteString 校验。
 */
function resolveOpenCodeCardKey(payload) {
  if (!payload || typeof payload !== 'object') return '';
  const target = String(payload.target_character || '').trim();
  if (target) return target;
  const current = payload.current_character && typeof payload.current_character === 'object'
    ? String(payload.current_character.name || '').trim()
    : '';
  return current;
}

/**
 * 聊天粒度：同卡不同聊天分属不同会话，否则两个聊天的不同前缀交替冲刷缓存。
 * 缺 chat_id 时回退到卡级（旧行为），只损命中率、不影响正确性。
 */
function resolveOpenCodeChatKey(payload) {
  if (!payload || typeof payload !== 'object') return '';
  return String(payload.chat_id || '').trim();
}

function hashOpenCodeSessionKey(text) {
  let hash = 0x811c9dc5;
  const input = String(text || '');
  for (let index = 0; index < input.length; index += 1) {
    hash ^= input.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

/**
 * 会话 ID 形如 bsbt-tracker-9f3ac2e1：flow×卡×聊天三维隔离，各自的 prompt 前缀
 * 缓存互不冲刷；纯函数推导、无需持久化，重载页面后保持不变、缓存继续命中。
 * 非 opencode endpoint 返回空字符串，调用方以此决定带不带头。
 */
export function buildOpenCodeSessionId(apiBase, payload, explicitFlow = '') {
  if (!isOpenCodeApiBase(apiBase)) return '';
  const flow = resolveOpenCodeFlow(payload, explicitFlow);
  const cardKey = resolveOpenCodeCardKey(payload);
  const chatKey = resolveOpenCodeChatKey(payload);
  // 数组序列化做哈希输入：分隔符无歧义，单行假设不成立时也不会串味
  return `bsbt-${flow}-${hashOpenCodeSessionKey(JSON.stringify([flow, cardKey, chatKey]))}`;
}

/**
 * 宿主代理对非 OpenAI 兼容格式的支持：
 * TauriTavern 后端读取 payload.custom_api_format，按 openai_responses.rs / claude
 * builder 在服务端翻译 messages → /responses | /messages 上游请求；
 * 原版 SillyTavern 后端不理解 custom_api_format，非 compat 格式改走 /proxy/ 透传
 * 或浏览器直连（见 postBody 的传输选择）。
 */
function hostSupportsFormatAwareProxy() {
  try {
    return getHostKind() === 'tauritavern';
  } catch {
    return false;
  }
}

/**
 * 宿主后端认得哪些 custom_api_format。Gemini 原生 generateContent 不在其中（TT 只到 Interactions），
 * 认不得的格式递给宿主后端只会换来一个 404 再退回直连，不如一开始就走直连或 /proxy/ 透传。
 */
const HOST_FORMAT_AWARE_FORMATS = new Set([
  API_FORMATS.OPENAI_RESPONSES,
  API_FORMATS.CLAUDE_MESSAGES,
  API_FORMATS.GEMINI_INTERACTIONS,
]);

function canHostTranslateFormat(format) {
  return HOST_FORMAT_AWARE_FORMATS.has(normalizeApiFormat(format)) && hostSupportsFormatAwareProxy();
}

/**
 * 把最近一次真实请求打到 UI（连接状态栏），TT 桌面端没有控制台也能看到端点与状态码。
 */
function traceRequestToUi(method, url, status, transport = '') {
  if (typeof document === 'undefined') return;
  try {
    const node = document.getElementById('bs-bt-connect-status');
    if (!node) return;
    const suffix = status ? ` → HTTP ${status}` : '';
    const via = transport ? `（${transport}）` : '';
    node.textContent = `最近请求：${method} ${url}${suffix}${via}`;
  } catch {}
}

function isBrowserRuntime() {
  return typeof window !== 'undefined' && typeof document !== 'undefined';
}

function isCrossOriginUrl(url) {
  try {
    if (typeof location === 'undefined' || !location?.origin) return false;
    return new URL(url, location.href).origin !== location.origin;
  } catch {
    return false;
  }
}

function getHostProxyHeaders(extraHeaders = {}) {
  const headers = { 'Content-Type': 'application/json', ...extraHeaders };
  try {
    const hostHeaders = globalThis.SillyTavern?.getRequestHeaders?.()
      || globalThis.getRequestHeaders?.()
      || null;
    if (hostHeaders && typeof hostHeaders === 'object') {
      Object.entries(hostHeaders).forEach(([key, value]) => {
        if (value !== null && value !== undefined && value !== '') headers[key] = String(value);
      });
    }
  } catch {}
  try {
    const csrfToken = document?.cookie?.match(/(?:^|;\s*)csrf_token=([^;]+)/)?.[1];
    if (csrfToken && !headers['X-CSRF-Token']) headers['X-CSRF-Token'] = decodeURIComponent(csrfToken);
  } catch {}
  return headers;
}

/**
 * 上游识别用 User-Agent（仅注入后端代理路径，见 buildHostProxyConfig）：
 * 不带版本避免与 manifest.json 漂移，仓库 URL 供提供商核对来源。
 */
const PLUGIN_USER_AGENT = 'BS-BioTracker (+https://github.com/Liuuuu54/st_bs_biotracker)';

function buildHostProxyConfig(apiBase, settings, sessionId = '') {
  const apiKey = String(settings?.apiKey || '');
  const format = normalizeApiFormat(settings?.apiFormat);
  const headerLines = [];
  if (apiKey) {
    if (isGeminiApiFormat(format)) {
      // Google AI 认 x-goog-api-key；Authorization: Bearer 会被当成 OAuth 而 401
      headerLines.push(`x-goog-api-key: ${apiKey}`);
    } else if (format === API_FORMATS.CLAUDE_MESSAGES) {
      headerLines.push(
        `Authorization: Bearer ${apiKey}`,
        `x-api-key: ${apiKey}`,
        'anthropic-version: 2023-06-01',
      );
    } else {
      headerLines.push(`Authorization: Bearer ${apiKey}`);
    }
  }
  // 原版 ST 后端用 node-fetch 发上游请求，默认 UA 是通用的 "node-fetch"；
  // 部分提供商（如 OpenCode Go）拿 UA 做反欺诈信号，泛用 bot UA 可能被拦。
  // custom_include_headers 会在 ST 后端合并进上游请求头（mergeObjectWithYaml），
  // 足以覆盖默认值。TauriTavern 后端自带产品 UA（TauriTavern/<ver>）且
  // additional headers 最后应用，注入这里会把产品 UA 顶掉，故 TT 跳过。
  if (!hostSupportsFormatAwareProxy()) {
    headerLines.push(`User-Agent: ${PLUGIN_USER_AGENT}`);
  }
  // 宿主代理路径走 ST/TT 后端代发上游请求，会话头只能随 custom_include_headers
  // 进去；非 opencode 渠道 sessionId 恒为空，不会多带
  if (isValidOpenCodeSessionId(sessionId)) {
    headerLines.push(`${OPENCODE_SESSION_HEADER}: ${sessionId}`);
  }
  return {
    chat_completion_source: 'custom',
    custom_url: apiBase,
    reverse_proxy: apiBase,
    proxy_password: apiKey,
    custom_include_headers: headerLines.join('\n'),
  };
}

/**
 * 直连会把 API Key 放进 Authorization 头，代理路径同样把 key 交给 ST 后端转发，
 * 所以两条路都要校验：远程 http 属于明文传输，一律拒绝。
 * 内网地址（localhost / 私网段 / 链路本地）放行——在另一台机器跑 ollama、
 * koboldcpp 是常规用法，封掉会直接让这些人不能用。
 * 相对路径/无 scheme 视为同源，交给浏览器自行解析。
 */
export function assertSafeDirectApiBase(apiBase) {
  const raw = String(apiBase || '').trim();
  if (!raw) return;
  if (!/^https?:/i.test(raw)) {
    // 显式的非 http(s) scheme 一律拒绝：代理路径会把 URL 交给 ST 后端服务端 fetch，
    // file:// / gopher:// 之类会让它变成 SSRF 放大器
    const schemeMatch = raw.match(/^([a-z][a-z0-9+.-]*):/i);
    if (schemeMatch) {
      const rest = raw.slice(schemeMatch[0].length);
      // 'localhost:8000' / 'api.example.com:8080' 是无 scheme 的 host:port，放行
      const isPortOnly = /^\d+$/.test(rest);
      if (!isPortOnly) {
        throw new Error('API Base URL 仅支持 http:// 或 https://，其他协议一律拒绝。');
      }
    }
    return;
  }
  let url;
  try {
    url = new URL(raw);
  } catch {
    throw new Error('API Base URL 无法解析。');
  }
  if (url.protocol !== 'http:') return;
  // WHATWG URL 对 IPv6 返回带方括号的 hostname
  const host = url.hostname.replace(/^\[|\]$/g, '').replace(/^::ffff:/, '').toLowerCase();
  if (!isLocalNetworkHost(host)) {
    throw new Error('API Base URL 使用 http:// 时仅允许本机或内网地址；公网地址请改用 https://，避免 API Key 明文传输。');
  }
}

/** 本机/内网主机判定：这些地址上的 http 明文不出本地网络，放行。 */
function isLocalNetworkHost(host) {
  if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local')) return true;
  if (host === '::1' || host === '::') return true;
  // IPv6 链路本地 fe80::/10 与唯一本地 fc00::/7
  if (host.includes(':')) {
    const first = host.split(':')[0];
    return /^fe[89ab]/.test(first) || /^f[cd]/.test(first);
  }
  const parts = host.split('.').map((n) => Number(n));
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return false;
  const [a, b] = parts;
  if (a === 127 || a === 10 || a === 0) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 169 && b === 254) return true; // 链路本地
  return false;
}

/**
 * 错误文本脱敏：API 响应体可能回显 Authorization/key/token，
 * 拼进错误消息（toastr/UI 可见）前剥离。
 */
function sanitizeErrorText(text) {
  return String(text || '')
    .replace(/("?(?:authorization|api[-_]?key|proxy[-_]?password|token)"?\s*[:=]\s*")[^"]{4,}(")/gi, '$1***$2')
    .replace(/(Bearer\s+)[A-Za-z0-9._~+/-]{8,}/gi, '$1***')
    .slice(0, 300);
}

const HOST_PROXY_DISABLED_KEY = '__bs_biotracker_host_proxy_disabled__';

/**
 * 宿主代理鉴权失败（401/403）通常是 CSRF token 对不上，重整页面前不会自己好。
 * 每次请求都先撞一次代理只会在 ST 后端刷出一整串 ForbiddenError，而实际流量
 * 早就靠直连成功了——使用者看不到异常，伺服器 log 却被灌爆。
 * 撞到一次就整个 session 停用代理，直接走直连。
 */
function disableHostProxyForSession(status, responseText) {
  if (globalThis[HOST_PROXY_DISABLED_KEY]) return;
  globalThis[HOST_PROXY_DISABLED_KEY] = true;
  const isCsrf = /csrf/i.test(String(responseText || ''));
  console.warn(
    `[BS BioTracker] 宿主代理返回 ${status}${isCsrf ? '（CSRF token 无效）' : ''}，本次工作阶段改走直连。`
    + (isCsrf ? ' 硬重整页面（Ctrl+Shift+R）可恢复代理；在此之前不会再打代理，避免 ST 后端持续记录 ForbiddenError。' : ''),
  );
}

function shouldUseHostProxy(url) {
  if (globalThis[HOST_PROXY_DISABLED_KEY]) return false;
  return isBrowserRuntime() && isCrossOriginUrl(url);
}

/**
 * 连不上 API 时的错误讯息。有代理的 HTTP 状态码就以它为主（那才是上游真正的回答）；
 * 完全没有回应时说清楚「没有状态码」代表什么：请求没送达，或被浏览器拦下。
 */
export function describeConnectionFailure({ error, proxyFailure = null, upstreamUrl = '' }) {
  const direct = String(error?.message || error || '未知错误');
  let host = '';
  try { host = new URL(upstreamUrl).host; } catch {}
  const target = host ? `（${host}）` : '';
  if (proxyFailure && Number.isFinite(proxyFailure.status)) {
    return `API ${proxyFailure.status}［经酒馆代理${target}］: ${sanitizeErrorText(proxyFailure.text) || '（上游没有附错误内容）'}`
      + `。之后改用浏览器直连也失败（${direct}），所以以代理拿到的状态码为准。`;
  }
  const proxyNote = proxyFailure?.error
    ? `先经酒馆代理也连不上（${String(proxyFailure.error?.message || proxyFailure.error)}），`
    : '';
  return `无法连接到 API${target}：没有 HTTP 状态码，代表请求没有送达上游，或在浏览器端就被拦下。${proxyNote}`
    + '常见原因：Base URL 打错或少了版本路径、网络或代理不通、渠道不允许浏览器直连（CORS）。'
    + '若使用原版 SillyTavern 而渠道不允许浏览器直连，可在 config.yaml 设置 corsProxy.enabled: true 后重启，让酒馆服务器代为转发。'
    + `原始错误: ${direct}`;
}

/**
 * 失败后改道时，把「先走的那一跳」的回答写进错误消息。
 * 两跳各自的状态码与错误内容都要看得到：只报最后一跳，真正的原因（CSRF、云端拦截、key 错）
 * 会留在另一条路上，读错误的人分不清该改哪一边。
 */
function describeEarlierFailure(proxyFailure) {
  if (!proxyFailure) return '';
  const via = proxyFailure.via === 'host-makersuite'
    ? '酒馆后端代发（makersuite）'
    : (String(proxyFailure.via || '').includes('transparent') ? '酒馆 /proxy/ 透传' : '代理');
  if (proxyFailure.error) {
    return `（先经${via}也没送到：${String(proxyFailure.error?.message || proxyFailure.error)}）`;
  }
  const body = sanitizeErrorText(proxyFailure.text) || '（没有回应内容）';
  return `（先经${via}也回 HTTP ${proxyFailure.status}：${body}）`;
}

function shouldFallbackFromHostProxy(responseText, status) {
  // 不含 429：上游限流时再直连一次等于对已限流的端点翻倍施压，
  // 而浏览器跨域直连多半又会 CORS 失败，白白多打一次
  return status === 401
    || status === 403
    || status === 404
    || status === 405
    || (status >= 500 && status <= 599)
    || /cannot\s+post|not\s+found|no\s+route|ENOENT/i.test(String(responseText || ''));
}

export const DEFAULT_API_TIMEOUT_MS = 180000;
export const API_TIMEOUT_MIN_MS = 1000;
export const API_TIMEOUT_MAX_MS = 1800000;
const API_TIMEOUT_MARKER = '__bs_biotracker_timeout__';

/** 请求超时（毫秒）：0 或负值表示不限制 */
export function resolveApiTimeoutMs(settings) {
  const raw = Number(settings?.apiTimeoutMs);
  if (!Number.isFinite(raw)) return DEFAULT_API_TIMEOUT_MS;
  if (raw <= 0) return 0;
  return Math.max(API_TIMEOUT_MIN_MS, Math.min(API_TIMEOUT_MAX_MS, Math.floor(raw)));
}

/** 模型列表只是探测请求，不需要等满整个追踪超时 */
function resolveModelListTimeoutMs(settings) {
  const limit = resolveApiTimeoutMs(settings);
  if (limit <= 0) return 60000;
  return Math.min(limit, 60000);
}

export function isApiTimeoutError(error) {
  return error?.[API_TIMEOUT_MARKER] === true;
}

function createApiTimeoutError(timeoutMs) {
  const error = new Error(`请求超过 ${Math.round(timeoutMs / 1000)} 秒未响应，已自动终止。可在设置中调整「请求超时」。`);
  error[API_TIMEOUT_MARKER] = true;
  return error;
}

const API_DEADLINE_MARKER = '__bs_biotracker_deadline__';

export function isApiDeadlineError(error) {
  return error?.[API_DEADLINE_MARKER] === true;
}

function createApiDeadlineError(deadlineMs) {
  const error = new Error(`分析已超过总时限 ${Math.round(deadlineMs / 1000)} 秒（含重试），已自动终止。`);
  error[API_DEADLINE_MARKER] = true;
  return error;
}

const API_USER_ABORT_MARKER = '__bs_biotracker_user_abort__';

export function isApiUserAbortError(error) {
  return error?.[API_USER_ABORT_MARKER] === true;
}

function createApiUserAbortError(label) {
  const error = new Error(`${label || '请求'}已由使用者终止。`);
  error[API_USER_ABORT_MARKER] = true;
  return error;
}

// ---- 进行中的请求 ----
// 每轮 callOpenAICompatible 都登记自己的总时限控制器，让使用者可以随时终止：
// 模型陷入超长思维链或网络卡住时，不必等到总时限才解禁。
const activeApiRequests = new Map();
let apiRequestSeq = 0;

export const API_FLOW_LABELS = Object.freeze({
  tracker: '追踪',
  registry: '注册',
  breeding: '繁育推演',
  wardrobe: '备装',
  outfit: '起始着衣',
  diary: '日记',
  skill: '技能推演',
  sire: '精方抽取',
});

/** 目前进行中的请求（不含控制器本身） */
export function getActiveApiRequests() {
  return [...activeApiRequests.values()].map(({ id, flow, label, startedAt }) => ({ id, flow, label, startedAt }));
}

/**
 * 终止进行中的请求。flow 省略时全部终止。回传终止了几轮。
 * 终止会中止正在飞的 fetch 并停止后续重试，发起方收到 isApiUserAbortError 的错误。
 */
export function abortActiveApiRequests({ flow = null } = {}) {
  let count = 0;
  for (const entry of activeApiRequests.values()) {
    if (flow && entry.flow !== flow) continue;
    if (entry.userAborted) continue;
    entry.userAborted = true;
    try {
      entry.controller.abort();
    } catch {}
    count += 1;
  }
  return count;
}

/**
 * 一整轮分析（含全部重试与各自的 JSON 纠错子请求）的总时限。
 *
 * 单次超时管的是「一个请求多久没响应」；总时限管的是「重试叠加后整轮最多跑多久」。
 * 没有它时：单次超时设为 0（不限制）会让某次请求永远挂着；即便设了超时，
 * 4 次尝试 × 2 个子请求也可能累计到十几分钟，手动按钮全程锁死无法终止。
 * 单次超时为 0 时按默认超时估算总时限，保证再怎样也有个终点。
 */
export function resolveOverallDeadlineMs(settings) {
  const perRequest = resolveApiTimeoutMs(settings);
  const base = perRequest > 0 ? perRequest : DEFAULT_API_TIMEOUT_MS;
  return base * (GLOBAL_API_MAX_RETRIES + 1);
}

async function fetchText(url, options = {}) {
  const { timeoutMs, externalSignal, deadlineMs, ...fetchOptions } = options;
  const limitMs = Number(timeoutMs) > 0 ? Number(timeoutMs) : 0;
  const canAbort = typeof AbortController === 'function';
  const controller = canAbort && (limitMs > 0 || externalSignal) ? new AbortController() : null;
  let timer = null;
  let timedOut = false;
  let externalAborted = false;
  let onExternalAbort = null;
  if (controller) {
    fetchOptions.signal = controller.signal;
    if (limitMs > 0) {
      timer = setTimeout(() => {
        timedOut = true;
        try {
          controller.abort();
        } catch {}
      }, limitMs);
    }
    if (externalSignal) {
      // 总时限触发时，正在飞的这个请求也要一起中止，否则单次超时为 0 时它会永远挂着
      if (externalSignal.aborted) {
        externalAborted = true;
        try {
          controller.abort();
        } catch {}
      } else {
        onExternalAbort = () => {
          externalAborted = true;
          try {
            controller.abort();
          } catch {}
        };
        externalSignal.addEventListener('abort', onExternalAbort, { once: true });
      }
    }
  }
  try {
    const response = await fetch(url, markOwnRequest(fetchOptions));
    const responseText = await response.text().catch((error) => (
      `[failed to read response text: ${String(error?.message || error)}]`
    ));
    return { response, responseText };
  } catch (error) {
    // 总时限优先：它触发时单次超时可能也顺带 abort，但要归因到「整轮超时」
    if (externalAborted) throw createApiDeadlineError(Number(deadlineMs) || 0);
    if (timedOut) throw createApiTimeoutError(limitMs);
    throw error;
  } finally {
    if (timer) clearTimeout(timer);
    if (onExternalAbort && externalSignal) externalSignal.removeEventListener('abort', onExternalAbort);
  }
}

async function requestHostProxyModelList(apiBase, settings) {
  return fetchText('/api/backends/chat-completions/status', {
    method: 'POST',
    headers: getHostProxyHeaders(),
    body: JSON.stringify(buildHostProxyConfig(apiBase, settings)),
    cache: 'no-cache',
    timeoutMs: resolveModelListTimeoutMs(settings),
  });
}

async function requestHostProxyChatCompletion(apiBase, settings, requestBody, runContext = {}, apiFormat = API_FORMATS.OPENAI_COMPAT) {
  const formatAware = apiFormat && apiFormat !== API_FORMATS.OPENAI_COMPAT;
  const proxyBody = {
    messages: requestBody.messages,
    model: requestBody.model,
    temperature: requestBody.temperature,
    top_p: requestBody.top_p,
    top_k: requestBody.top_k,
    frequency_penalty: requestBody.frequency_penalty,
    presence_penalty: requestBody.presence_penalty,
    max_tokens: requestBody.max_tokens,
    seed: requestBody.seed,
    reasoning_effort: requestBody.reasoning_effort,
    // 原生工具调用：SillyTavern 的自定义来源与 TauriTavern 都原样转发 tools / tool_choice
    tools: requestBody.tools,
    tool_choice: requestBody.tool_choice,
    // 非 compat 格式交给宿主后端按 custom_api_format 翻译；response_format 不在其中
    ...(formatAware ? { custom_api_format: apiFormat } : { response_format: requestBody.response_format }),
    stream: false,
    ...buildHostProxyConfig(apiBase, settings, runContext.sessionId || ''),
  };
  Object.keys(proxyBody).forEach((key) => {
    if (proxyBody[key] === undefined) delete proxyBody[key];
  });
  return fetchText('/api/backends/chat-completions/generate', {
    method: 'POST',
    headers: getHostProxyHeaders(),
    body: JSON.stringify(proxyBody),
    cache: 'no-cache',
    timeoutMs: resolveApiTimeoutMs(settings),
    externalSignal: runContext.signal || null,
    deadlineMs: runContext.deadlineMs || 0,
  });
}

/** 回覆的正文（OpenAI 结构；content 也可能是分段阵列） */
function readReplyText(data) {
  const content = data?.choices?.[0]?.message?.content;
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) return content.map((part) => (typeof part?.text === 'string' ? part.text : '')).join('');
  return '';
}

/** 回覆的思考内容：各家渠道的栏位名不同 */
function readReasoningText(data) {
  const message = data?.choices?.[0]?.message || {};
  return String(message.reasoning_content || message.reasoning || message.thinking || '');
}

/**
 * 从回覆里取 JSON（1.5.4）：先看正文；正文是空的时候，有些渠道把整份答案放在思考内容里，从那里找。
 * 回传 { parsed, text }：text 是拿来摘要的原文（正文，或用到的思考内容）。
 */
export function extractReplyJson(data) {
  const text = readReplyText(data);
  const parsed = extractJson(text);
  if (parsed && typeof parsed === 'object') return { parsed, text };
  if (!text.trim()) {
    const reasoning = readReasoningText(data);
    const fromReasoning = extractJson(reasoning);
    if (fromReasoning && typeof fromReasoning === 'object') return { parsed: fromReasoning, text: reasoning };
  }
  return { parsed: null, text };
}

/**
 * 空回的诊断（1.5.4）：正文是空的时候，把 finish_reason、用掉的 token、思考内容长度写出来，
 * 并照情况给建议——不然使用者只看到「返回为空」，不知道是额度、审查还是上游的问题。
 */
export function describeEmptyReply(data) {
  const choice = data?.choices?.[0] || {};
  const finish = String(choice.finish_reason || choice.finishReason || '').trim();
  const usage = data?.usage || {};
  const completion = Number(usage.completion_tokens ?? usage.output_tokens);
  const reasoningTokens = Number(usage.completion_tokens_details?.reasoning_tokens);
  const reasoningLength = readReasoningText(data).trim().length;
  const facts = [
    `finish_reason: ${finish || '（没给）'}`,
    Number.isFinite(completion) ? `输出 ${completion} tokens${Number.isFinite(reasoningTokens) && reasoningTokens > 0 ? `，其中思考 ${reasoningTokens}` : ''}` : '没有用量资料',
    reasoningLength > 0 ? `思考内容 ${reasoningLength} 字` : '',
  ].filter(Boolean).join('；');
  const lowerFinish = finish.toLowerCase();
  let hint;
  if (['length', 'max_tokens', 'max_output_tokens'].includes(lowerFinish)) {
    hint = reasoningLength > 0 || reasoningTokens > 0
      ? '输出额度被思考用光了：在渠道或模型设定里调高最大输出、降低推理强度，或换不思考的模型。'
      : '输出额度用光了：在渠道或模型设定里调高最大输出。';
  } else if (['content_filter', 'safety', 'prohibited_content', 'blocklist', 'recitation'].includes(lowerFinish)) {
    hint = '被渠道的内容审查挡下（追踪读的是角色扮演原文）：换渠道，或在渠道端调整审查设定。';
  } else if (reasoningLength > 0) {
    hint = '思考有内容但正文是空的，思考里也找不到 JSON：可能是思考模型的输出没接回正文，试着降低推理强度或换不思考的模型。';
  } else if (!Number.isFinite(completion) || completion === 0) {
    hint = '上游回了空壳（没有生成任何内容）：常见于反代撑不住长请求、不支援 response_format 或工具参数。也可以在「预设」页把「Tracker 专用预设」改成「裸请求（不套用预设）」再试。';
  } else {
    hint = '模型有输出但正文是空的：试着在「预设」页把「Tracker 专用预设」改成「裸请求（不套用预设）」，或换一个模型。';
  }
  return `模型返回为空字符串（${facts}）。${hint}`;
}

function summarizeModelText(text) {
  const normalized = String(text || '').replace(/\s+/g, ' ').trim();
  if (!normalized) return '模型返回为空字符串';
  return normalized.slice(0, 300);
}

const GLOBAL_API_MAX_RETRIES = 3;

/** 可被信号中断的等待：总时限在重试间隔期间触发时，不必把这几秒也白等完 */
function sleepMs(ms, signal) {
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, Math.max(0, Number(ms) || 0));
    if (signal) {
      if (signal.aborted) {
        clearTimeout(timer);
        resolve();
        return;
      }
      signal.addEventListener('abort', () => {
        clearTimeout(timer);
        resolve();
      }, { once: true });
    }
  });
}

function isNonRetriableApiError(error) {
  // 超时已经等满一整轮，立刻重试只会把卡住的时间乘上重试次数
  if (isApiTimeoutError(error)) return true;
  // 总时限触发意味着整轮已经没有时间预算了，不能再开新一轮
  if (isApiDeadlineError(error)) return true;
  const message = String(error?.message || error || '');
  // 配置/鉴权类错误重试无意义
  return /请先填写|尚未配置|API URL 或模型名称|无法解析|仅允许本机或内网|其他协议一律拒绝|401|403|Unauthorized|invalid.?api.?key|Incorrect API key/i.test(message);
}

/**
 * 全局自动重试：首次失败后按 1s/2s/3s 间隔再试，最多 3 次（合计最多 4 轮）。
 * 计数按「总轮次」显示（1/4…4/4），避免出现「3/3 满了却还有一轮在跑」的误解。
 * overallSignal 触发（总时限到）时立刻停手，不再开新一轮。
 */
async function withGlobalApiRetries(task, options = {}) {
  const maxRetries = Math.max(0, Math.min(10, Math.floor(Number(options.maxRetries ?? GLOBAL_API_MAX_RETRIES) || 0)));
  const label = String(options.label || 'API');
  const overallSignal = options.overallSignal || null;
  const totalTries = maxRetries + 1;
  let lastError;
  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    if (overallSignal?.aborted) {
      lastError = createApiDeadlineError(Number(options.deadlineMs) || 0);
      break;
    }
    try {
      return await task(attempt);
    } catch (error) {
      lastError = error;
      if (isNonRetriableApiError(error) || attempt >= maxRetries) break;
      const delay = 1000 * (attempt + 1);
      console.warn(`[BS BioTracker] ${label} 第 ${attempt + 1}/${totalTries} 次失败，将在 ${delay}ms 后重试`, error);
      try {
        // 附上失败原因的第一行：只写「第几次失败」时，使用者与作者都看不出是金钥、额度、模型名还是中转的问题
        const reason = String(error?.message || error || '').split('\n')[0].trim().slice(0, 120);
        globalThis.toastr?.warning?.(`${label} 第 ${attempt + 1}/${totalTries} 次失败，${Math.round(delay / 1000)}s 后重试${reason ? `：${reason}` : ''}`, '[BS BioTracker]');
      } catch {}
      await sleepMs(delay, overallSignal);
    }
  }
  throw lastError;
}

function sanitizeTransportString(value) {
  const text = String(value ?? '');
  let result = '';
  for (let index = 0; index < text.length; index += 1) {
    const code = text.charCodeAt(index);
    if (code === 0) continue;
    if (code >= 0xD800 && code <= 0xDBFF) {
      const next = text.charCodeAt(index + 1);
      if (next >= 0xDC00 && next <= 0xDFFF) {
        result += text[index] + text[index + 1];
        index += 1;
      }
      continue;
    }
    if (code >= 0xDC00 && code <= 0xDFFF) continue;
    result += text[index];
  }
  return result;
}

function sanitizeTransportValue(value) {
  if (typeof value === 'string') return sanitizeTransportString(value);
  if (Array.isArray(value)) return value.map((item) => sanitizeTransportValue(item));
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [key, sanitizeTransportValue(item)]),
    );
  }
  return value;
}

function recordEffectiveRequestDebug(source, presetName, sampling, messages, body) {
  globalThis[DEBUG_LAST_EFFECTIVE_REQUEST_KEY] = {
    capturedAt: Date.now(),
    source: String(source || 'unknown'),
    presetName: String(presetName || '').trim(),
    sampling: sampling && typeof sampling === 'object' ? sanitizeTransportValue(sampling) : {},
    body: body && typeof body === 'object' ? sanitizeTransportValue(body) : null,
  };
}

function getSillyTavernContext() {
  return getHostContext();
}

function shouldApplyAsyncPreset(settings) {
  const customPresetName = String(settings?.trackerPresetName || '').trim();
  return !!settings?.useStPresetForAsync || !!customPresetName;
}

function pickFiniteNumber(...values) {
  for (const value of values) {
    const next = Number(value);
    if (Number.isFinite(next)) return next;
  }
  return null;
}

function normalizeChatRole(value, fallback = 'system') {
  const role = String(value || '').trim().toLowerCase();
  if (role === 'system' || role === 'user' || role === 'assistant') return role;
  return fallback;
}

function normalizeMainflowSnapshotMessages(messages) {
  return (Array.isArray(messages) ? messages : [])
    .filter((message) => message && typeof message === 'object' && String(message.content || '').trim())
    .map((message) => ({
      role: normalizeChatRole(message.role, 'user'),
      content: sanitizeTransportString(message.content || ''),
      ...(message.name ? { name: String(message.name) } : {}),
    }));
}

function shouldKeepMainflowSystemMessage(content) {
  const text = sanitizeTransportString(content || '').trim();
  if (!text) return false;
  return !MAINFLOW_SYSTEM_EXCLUDE_PATTERNS.some((pattern) => pattern.test(text));
}

function shouldKeepMainflowChatMessage(content) {
  const text = sanitizeTransportString(content || '').trim();
  if (!text) return false;
  // User messages in the ST mainflow contain resolved worldbook / context
  // blocks; assistant messages are pure dialogue. Keep only the former.
  if (/>\s*<world_info[\s>]/i.test(text)) return true;
  if (/>\s*<game_setting[\s>]/i.test(text)) return true;
  if (/>\s*<chathistory[\s>]/i.test(text)) return true;
  if (/>\s*<world_logic[\s>]/i.test(text)) return true;
  if (text.length > 2000) return true;
  return false;
}

function filterRecentMessagesForMainflowCopy(recentMessages, settings = null) {
  const originalMessages = Array.isArray(recentMessages) ? recentMessages : [];
  const filteredMessages = originalMessages.filter((message) => {
    if (!message || typeof message !== 'object') return false;
    if (message.role === 'user') return true;
    return shouldKeepMainflowChatMessage(message.text || message.content || '');
  });
  const trimmedMessages = filteredMessages.slice(-resolveMainflowCopyMessageLimit(settings));
  return {
    originalCount: originalMessages.length,
    filteredCount: filteredMessages.length,
    retainedCount: trimmedMessages.length,
    strippedCount: Math.max(0, originalMessages.length - filteredMessages.length),
    messages: trimmedMessages,
  };
}

function resolveMainflowCopyMessageLimit(settings) {
  return Math.max(2, Number(settings?.contextSize) || 12);
}

export const DEFAULT_MAINFLOW_COPY_CHAR_LIMIT = 400000;

/** 主线复制的字数上限；0 表示不限，其余至少 1 万字 */
export function resolveMainflowCopyCharLimit(settings) {
  const raw = settings?.mainflowCopyCharLimit;
  if (raw === undefined || raw === null || raw === '') return DEFAULT_MAINFLOW_COPY_CHAR_LIMIT;
  const value = Number(raw);
  if (!Number.isFinite(value)) return DEFAULT_MAINFLOW_COPY_CHAR_LIMIT;
  return value <= 0 ? 0 : Math.max(10000, Math.floor(value));
}

/**
 * 把复制来的主线内容压在字数上限内。主线的上下文上限可能远大于追踪 API 的上限
 * （例如主线设 200 万、追踪端 104.8 万），而 strict 后处理会把整份系统内容合并成一则，
 * 只限则数挡不住。先由旧到新丢掉复制来的聊天讯息，仍超过才从系统讯息尾端截断。
 */
export function capMainflowCopy(chatMessages, systemMessages, limit) {
  const length = (list) => list.reduce((sum, message) => sum + String(message?.content || '').length, 0);
  const chat = [...chatMessages];
  if (!limit) return { chat, system: [...systemMessages], droppedMessages: 0, truncatedChars: 0 };
  let droppedMessages = 0;
  while (chat.length > 0 && length(chat) + length(systemMessages) > limit) {
    chat.shift();
    droppedMessages += 1;
  }
  let remaining = limit - length(chat);
  let truncatedChars = 0;
  const system = [];
  for (const message of systemMessages) {
    const content = String(message?.content || '');
    if (content.length <= remaining) {
      system.push(message);
      remaining -= content.length;
      continue;
    }
    const kept = Math.max(0, remaining);
    truncatedChars += content.length - kept;
    if (kept > 0) system.push({ ...message, content: `${content.slice(0, kept)}\n…（主线复制超过字数上限，已截断 ${content.length - kept} 字）` });
    remaining = 0;
  }
  return { chat, system, droppedMessages, truncatedChars };
}

function buildPayloadWithMainflowCopy(payload, settings = null) {
  if (!payload || typeof payload !== 'object') {
    return { payload, hasMainflowCopy: false, messageCount: 0 };
  }
  const snapshot = payload.mainflow_context_snapshot;
  if (!snapshot || typeof snapshot !== 'object') {
    return { payload, hasMainflowCopy: false, messageCount: 0 };
  }

  const normalizedMessages = normalizeMainflowSnapshotMessages(snapshot.messages);
  const copiedMessages = normalizedMessages.filter((message) => message.role !== 'system');
  const copiedSystemMessages = normalizedMessages.filter((message) => message.role === 'system');
  const filteredMessages = INCLUDE_MAINFLOW_CHAT_MESSAGES
    ? copiedMessages.filter((message) => shouldKeepMainflowChatMessage(message.content))
    : [];
  const charLimit = resolveMainflowCopyCharLimit(settings);
  const capped = capMainflowCopy(
    filteredMessages.slice(-resolveMainflowCopyMessageLimit(settings)),
    copiedSystemMessages.filter((message) => shouldKeepMainflowSystemMessage(message.content)),
    charLimit,
  );
  const filteredSystemMessages = capped.system;
  const trimmedMessages = capped.chat;
  if (capped.droppedMessages > 0 || capped.truncatedChars > 0) {
    const notice = `[BS BioTracker] 主线复制超过字数上限（${charLimit} 字），已略去 ${capped.droppedMessages} 则较旧的讯息、截断 ${capped.truncatedChars} 字；可在系统页调整上限`;
    console.warn(notice);
    globalThis.toastr?.warning?.(notice);
  }
  const recentMessagesFilter = filterRecentMessagesForMainflowCopy(payload.recent_messages, settings);
  const { mainflow_context_snapshot: _discarded, ...restPayload } = payload;
  if (trimmedMessages.length === 0 && filteredSystemMessages.length === 0) {
    return {
      payload: recentMessagesFilter.originalCount > 0
        ? {
            ...restPayload,
            recent_messages: recentMessagesFilter.messages,
            mainflow_snapshot_meta: {
              original_recent_message_count: recentMessagesFilter.originalCount,
              filtered_recent_message_count: recentMessagesFilter.filteredCount,
              retained_recent_message_count: recentMessagesFilter.retainedCount,
              stripped_recent_messages: recentMessagesFilter.strippedCount,
            },
          }
        : restPayload,
      hasMainflowCopy: false,
      messageCount: 0,
    };
  }

  return {
    hasMainflowCopy: true,
    messageCount: trimmedMessages.length + filteredSystemMessages.length,
    payload: {
      ...restPayload,
      recent_messages: recentMessagesFilter.messages,
      mainflow_resolved_messages: trimmedMessages,
      mainflow_resolved_system_messages: filteredSystemMessages,
      mainflow_snapshot_meta: {
        source: String(snapshot.source || 'unknown'),
        captured_at: Number(snapshot.capturedAt || 0) || null,
        model: String(snapshot.model || '').trim() || null,
        original_message_count: normalizedMessages.length,
        copied_message_count: copiedMessages.length,
        filtered_message_count: filteredMessages.length,
        retained_message_count: trimmedMessages.length,
        copied_system_message_count: copiedSystemMessages.length,
        retained_system_message_count: filteredSystemMessages.length,
        stripped_messages: Math.max(0, copiedMessages.length - filteredMessages.length),
        stripped_system_messages: Math.max(0, copiedSystemMessages.length - filteredSystemMessages.length),
        copy_char_limit: charLimit || null,
        dropped_for_char_limit: capped.droppedMessages,
        truncated_chars_for_char_limit: capped.truncatedChars,
        original_recent_message_count: recentMessagesFilter.originalCount,
        filtered_recent_message_count: recentMessagesFilter.filteredCount,
        retained_recent_message_count: recentMessagesFilter.retainedCount,
        stripped_recent_messages: recentMessagesFilter.strippedCount,
      },
    },
  };
}

function resolveWithStMacros(text, stCtx) {
  const raw = String(text ?? '');
  if (!raw) return '';
  try {
    if (typeof stCtx?.substituteParamsExtended === 'function') {
      const resolved = stCtx.substituteParamsExtended(raw);
      if (typeof resolved === 'string') return resolved;
    }
  } catch {}
  try {
    if (typeof stCtx?.substituteParams === 'function') {
      const resolved = stCtx.substituteParams(raw);
      if (typeof resolved === 'string') return resolved;
    }
  } catch {}
  return raw;
}

function resolvePayloadValueWithStMacros(value, stCtx) {
  if (typeof value === 'string') return resolveWithStMacros(value, stCtx);
  if (Array.isArray(value)) return value.map((item) => resolvePayloadValueWithStMacros(item, stCtx));
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [key, resolvePayloadValueWithStMacros(item, stCtx)]),
    );
  }
  return value;
}

async function buildResolvedWorldInfo(stCtx, settings = null) {
  const resolved = await resolveHostWorldInfo(stCtx, settings);
  if (!resolved) return null;
  const before = sanitizeTransportString(resolved.before).trim();
  const after = sanitizeTransportString(resolved.after).trim();
  const combined = [before, after].filter(Boolean).join('\n').trim();
  if (!combined) return null;
  return { before, after, combined };
}

async function buildResolvedAsyncPayload(payload, stCtx, settings = null) {
  const resolvedWithMacros = resolvePayloadValueWithStMacros(payload, stCtx);
  if (resolvedWithMacros?.mainflow_context_snapshot) return resolvedWithMacros;
  // A captured mainflow request contains opaque preset and chat instructions.
  // It is only a runtime signal and must never be forwarded to async analysis.
  const { mainflow_context_snapshot: _discarded, ...resolvedPayload } = resolvedWithMacros;
  if (!settings || normalizeWorldbookMode(settings.trackerWorldbookMode) !== 'mainflow') return resolvedPayload;
  const resolvedWorldInfo = await buildResolvedWorldInfo(stCtx, settings);
  if (!resolvedWorldInfo) return resolvedPayload;
  return {
    ...resolvedPayload,
    character_worldbook: null,
    global_worldbooks: [],
    resolved_worldbook_prompt: resolvedWorldInfo.combined,
    resolved_worldbook_before: resolvedWorldInfo.before,
    resolved_worldbook_after: resolvedWorldInfo.after,
  };
}

function resolvePresetName(settings, stCtx = null) {
  const explicitName = String(settings?.trackerPresetName || '').trim();
  if (explicitName) return explicitName;
  if (!settings?.useStPresetForAsync) return '';
  const context = stCtx || getSillyTavernContext();
  try {
    const pm = getHostPresetManager(context, 'openai');
    if (pm && typeof pm.getSelectedPresetName === 'function') {
      const currentName = String(pm.getSelectedPresetName() || '').trim();
      if (currentName) return currentName;
    }
  } catch {}
  const runtimeName = String(getHostChatCompletionSettings(context)?.preset_settings_openai || '').trim();
  return runtimeName;
}

async function getResolvedPreset(settings) {
  if (!shouldApplyAsyncPreset(settings)) return null;
  try {
    const stCtx = getSillyTavernContext();
    const presetName = resolvePresetName(settings, stCtx);
    if (!presetName) return null;

    let preset = null;
    const pm = getHostPresetManager(stCtx, 'openai');
    if (pm && typeof pm.getCompletionPresetByName === 'function') {
      preset = pm.getCompletionPresetByName(presetName) || null;
    }
    if (!preset) preset = await getHostPreset(presetName, stCtx);
    if (!preset || typeof preset !== 'object') return null;
    return { presetName, preset };
  } catch (error) {
    console.warn('[BS BioTracker] failed to resolve ST preset', error);
    return null;
  }
}

/**
 * 思考强度请求字段：minimal/low/medium/high/xhigh/ultra/max 原样透传；
 * 'auto'（默认）与非法值省略该参数、由服务端自定——即插件此前的原始行为。
 * 宿主代理路径（TT/ST）由服务端按 custom_api_format 翻译，直连 compat 原样发送；
 * 直连原生格式里只有 Responses 有 effort 概念（reasoning.effort），Claude 的
 * thinking 与 Gemini 的 thinkingConfig 要的是 token 数而非档位，无从忠实映射，
 * 故不发送（宿主代理路径仍由服务端翻译，不受影响）。
 */
function resolveReasoningEffortField(settings) {
  const raw = normalizeReasoningEffort(settings?.reasoningEffort);
  if (raw === 'auto') return {};
  return { reasoning_effort: raw };
}

/**
 * 温度三态请求字段：
 * - omit：不返回字段，调用方收尾再删（连预设带入的 temperature 一并清除）；
 * - manual：返回强制覆盖字段，压在预设之后、每次都用用户的；
 * - legacy：返回上游硬编码（主 0.2／重试 0.1），预设可覆盖。
 */
function resolveBaseTemperatureField(settings, fallback) {
  if (normalizeTemperatureMode(settings?.temperatureMode) === 'omit') return {};
  return { temperature: fallback };
}

function resolveManualTemperatureField(settings) {
  if (normalizeTemperatureMode(settings?.temperatureMode) !== 'manual') return {};
  const userTemperature = resolveUserTemperature(settings);
  if (userTemperature === null) return {};
  return { temperature: userTemperature };
}

function stripTemperatureField(settings, body) {
  if (normalizeTemperatureMode(settings?.temperatureMode) === 'omit') delete body.temperature;
  return body;
}

function buildPresetSamplingBodyFromPreset(preset) {
  const other = preset?.other && typeof preset.other === 'object' ? preset.other : {};
  const utilityPrompts = preset?.utilityPrompts && typeof preset.utilityPrompts === 'object' ? preset.utilityPrompts : {};
  const settings = preset?.settings && typeof preset.settings === 'object' ? preset.settings : {};
  const body = {};
  const temperature = pickFiniteNumber(settings.temperature, other.temp_openai, other.temp, other.temperature);
  const topP = pickFiniteNumber(settings.top_p, other.top_p_openai, other.top_p);
  const topK = pickFiniteNumber(settings.top_k, other.top_k);
  const frequencyPenalty = pickFiniteNumber(settings.frequency_penalty, other.freq_pen_openai, other.frequency_penalty, other.freq_pen);
  const presencePenalty = pickFiniteNumber(settings.presence_penalty, other.pres_pen_openai, other.presence_penalty, other.pres_pen);
  const maxTokens = pickFiniteNumber(settings.max_completion_tokens, other.openai_max_tokens, other.max_tokens);
  const seed = pickFiniteNumber(utilityPrompts.seed, other.seed);
  if (temperature !== null) body.temperature = temperature;
  if (topP !== null) body.top_p = topP;
  if (topK !== null) body.top_k = Math.max(0, Math.floor(topK));
  if (frequencyPenalty !== null) body.frequency_penalty = frequencyPenalty;
  if (presencePenalty !== null) body.presence_penalty = presencePenalty;
  if (maxTokens !== null && maxTokens > 0) body.max_tokens = Math.max(1, Math.floor(maxTokens));
  if (seed !== null && seed >= 0) body.seed = Math.floor(seed);
  return body;
}

/** OpenAI 的 tools 参数（{ type: 'function', function: {...} }）拆成名称、说明、参数 schema，供各家格式重组 */
function readFunctionTools(tools) {
  return (Array.isArray(tools) ? tools : [])
    .map((tool) => (tool?.type === 'function' && tool.function && typeof tool.function === 'object' ? tool.function : null))
    .filter((fn) => fn && typeof fn.name === 'string' && fn.name.trim())
    .map((fn) => ({
      name: fn.name.trim(),
      description: String(fn.description || ''),
      parameters: fn.parameters && typeof fn.parameters === 'object' ? fn.parameters : { type: 'object', properties: {} },
    }));
}

/** 读回来的工具调用统一成 OpenAI 的 tool_calls 结构；arguments 可以是字符串或对象（native_tools.js 都认） */
function toOpenAiToolCall(id, name, args) {
  return { id: String(id || ''), type: 'function', function: { name: String(name || ''), arguments: args ?? {} } };
}

function parseJsonObjectOrWrap(raw, wrapKey = 'raw') {
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) return raw;
  if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed;
      return { [wrapKey]: parsed };
    } catch {
      return { [wrapKey]: raw };
    }
  }
  return {};
}

function recordToolCallNames(nameMap, toolCalls) {
  for (const call of Array.isArray(toolCalls) ? toolCalls : []) {
    const id = String(call?.id || '').trim();
    const name = String(call?.function?.name || call?.name || '').trim();
    if (id && name) nameMap.set(id, name);
  }
}

function buildResponsesInput(messages) {
  const items = [];
  for (const m of Array.isArray(messages) ? messages : []) {
    const role = String(m?.role || 'user').toLowerCase();
    const content = m?.content === null || m?.content === undefined ? '' : String(m.content);
    if (role === 'system' || role === 'developer') {
      items.push({ role: 'developer', content });
    } else if (role === 'tool') {
      items.push({
        type: 'function_call_output',
        call_id: String(m?.tool_call_id || ''),
        output: content,
      });
    } else if (role === 'assistant') {
      const nativeOutput = m._nativeProviderState?.format === API_FORMATS.OPENAI_RESPONSES
        && Array.isArray(m._nativeProviderState.output) && m._nativeProviderState.output.length
        ? m._nativeProviderState.output
        : null;
      if (nativeOutput) {
        // 按上游原始顺序完整转送 output（保留 reasoning 与 function_call 的交错顺序），
        // 同时若某笔 function_call 曾因畸形 JSON 被包成合法 JSON，沿用包后的 arguments
        const sanitizedArgsById = new Map();
        for (const call of Array.isArray(m?.tool_calls) ? m.tool_calls : []) {
          const id = String(call?.id || '').trim();
          const args = call?.function?.arguments;
          if (id && typeof args === 'string') sanitizedArgsById.set(id, args);
        }
        for (const item of nativeOutput) {
          if (item?.type === 'function_call') {
            const callId = String(item.call_id || item.id || '').trim();
            const safeArgs = sanitizedArgsById.get(callId);
            items.push(safeArgs !== undefined && safeArgs !== item.arguments ? { ...item, arguments: safeArgs } : item);
          } else {
            items.push(item);
          }
        }
      } else {
        if (content) items.push({ role: 'assistant', content });
        if (Array.isArray(m?.tool_calls) && m.tool_calls.length) {
          for (const call of m.tool_calls) {
            const fn = call?.function && typeof call.function === 'object' ? call.function : call;
            items.push({
              type: 'function_call',
              call_id: String(call?.id || ''),
              name: String(fn?.name || ''),
              arguments: typeof fn?.arguments === 'string' ? fn.arguments : JSON.stringify(fn?.arguments ?? {}),
            });
          }
        } else if (!content) {
          items.push({ role: 'assistant', content: '' });
        }
      }
    } else {
      items.push({ role: 'user', content });
    }
  }
  return items;
}

function extractResponsesText(data) {
  if (!data || typeof data !== 'object') return '';
  if (typeof data.output_text === 'string' && data.output_text.trim()) return data.output_text;
  const output = Array.isArray(data.output) ? data.output : [];
  for (const item of output) {
    if (!item || typeof item !== 'object') continue;
    if (item.type === 'message' && item.role === 'assistant') {
      const content = Array.isArray(item.content) ? item.content : [];
      for (const part of content) {
        if (part?.type === 'output_text' && typeof part.text === 'string') return part.text;
        if (typeof part?.text === 'string') return part.text;
      }
    }
  }
  if (typeof data?.choices?.[0]?.message?.content === 'string') return data.choices[0].message.content;
  return '';
}

function toClaudeContentBlocks(content) {
  if (Array.isArray(content)) return content;
  const text = String(content ?? '');
  return text ? [{ type: 'text', text }] : [];
}

function appendClaudeMessage(claudeMessages, role, content) {
  const last = claudeMessages[claudeMessages.length - 1];
  if (last && last.role === role) {
    const merged = [...toClaudeContentBlocks(last.content), ...toClaudeContentBlocks(content)];
    if (merged.length) last.content = merged;
    return;
  }
  claudeMessages.push({ role, content });
}

function buildClaudeMessagesBody(body) {
  const messages = Array.isArray(body.messages) ? body.messages : [];
  let system = '';
  const claudeMessages = [];
  for (const m of messages) {
    const role = String(m?.role || '').toLowerCase();
    const content = m?.content === null || m?.content === undefined ? '' : String(m.content);
    if (role === 'system') {
      system = system ? `${system}\n\n${content}` : content;
    } else if (role === 'tool') {
      appendClaudeMessage(claudeMessages, 'user', [{
        type: 'tool_result',
        tool_use_id: String(m?.tool_call_id || ''),
        content,
      }]);
    } else if (role === 'assistant') {
      if (Array.isArray(m?.tool_calls) && m.tool_calls.length) {
        const nativeBlocks = m._nativeProviderState?.format === API_FORMATS.CLAUDE_MESSAGES
          && Array.isArray(m._nativeProviderState.content) && m._nativeProviderState.content.length
          ? m._nativeProviderState.content
          : null;
        if (nativeBlocks) {
          appendClaudeMessage(claudeMessages, 'assistant', nativeBlocks);
        } else {
          const blocks = [];
          if (content) blocks.push({ type: 'text', text: content });
          for (const call of m.tool_calls) {
            const fn = call?.function && typeof call.function === 'object' ? call.function : call;
            blocks.push({
              type: 'tool_use',
              id: String(call?.id || ''),
              name: String(fn?.name || ''),
              input: parseJsonObjectOrWrap(fn?.arguments, 'raw'),
            });
          }
          appendClaudeMessage(claudeMessages, 'assistant', blocks);
        }
      } else {
        appendClaudeMessage(claudeMessages, 'assistant', content);
      }
    } else {
      appendClaudeMessage(claudeMessages, 'user', content);
    }
  }
  const out = {
    model: body.model,
    max_tokens: body.max_tokens || body.max_completion_tokens || 4096,
    messages: claudeMessages,
  };
  if (system) out.system = system;
  const tools = readFunctionTools(body.tools)
    .map((fn) => ({ name: fn.name, description: fn.description, input_schema: fn.parameters }));
  if (tools.length) out.tools = tools;
  if (body.temperature !== undefined) out.temperature = body.temperature;
  if (body.top_p !== undefined) out.top_p = body.top_p;
  if (body.top_k !== undefined) out.top_k = body.top_k;
  return out;
}

function extractClaudeText(data) {
  if (!data || typeof data !== 'object') return '';
  if (typeof data?.content === 'string') return data.content;
  const content = Array.isArray(data.content) ? data.content : [];
  for (const part of content) {
    if (part?.type === 'text' && typeof part.text === 'string') return part.text;
    if (typeof part?.text === 'string') return part.text;
  }
  if (typeof data?.choices?.[0]?.message?.content === 'string') return data.choices[0].message.content;
  return '';
}

/** 组回 OpenAI 结构；有工具调用才带 tool_calls，必要时附不可列举的原始提供商状态供多轮原样回传 */
function buildNormalizedChoice(content, toolCalls, providerState = null) {
  const message = { content };
  if (toolCalls.length) message.tool_calls = toolCalls;
  if (providerState) {
    Object.defineProperty(message, '_nativeProviderState', {
      value: providerState,
      enumerable: false,
    });
  }
  return { choices: [{ message }] };
}

function normalizeResponsesData(data) {
  // TauriTavern 的格式感知代理回来的已经是 OpenAI 结构（含 tool_calls），原样用
  if (Array.isArray(data?.choices)) return data;
  const output = Array.isArray(data?.output) ? data.output : [];
  const toolCalls = output
    .filter((item) => item?.type === 'function_call' && item.name)
    .map((item) => toOpenAiToolCall(item.call_id || item.id, item.name, item.arguments));
  // 多轮工具调用时完整保留上游 output（保持 reasoning、message、function_call 原本的交错顺序；
  // 即使中途只回文字未调工具、后续需要送出提醒时，也一并原样带回该轮的 reasoning 等 output 项）
  const providerState = output.length
    ? { format: API_FORMATS.OPENAI_RESPONSES, output }
    : null;
  return buildNormalizedChoice(extractResponsesText(data), toolCalls, providerState);
}

function normalizeClaudeData(data) {
  if (Array.isArray(data?.choices)) return data;
  const rawContent = Array.isArray(data?.content) ? data.content : [];
  const toolCalls = rawContent
    .filter((block) => block?.type === 'tool_use' && block.name)
    .map((block) => toOpenAiToolCall(block.id, block.name, block.input));
  const providerState = toolCalls.length
    ? { format: API_FORMATS.CLAUDE_MESSAGES, content: rawContent }
    : null;
  return buildNormalizedChoice(extractClaudeText(data), toolCalls, providerState);
}

/**
 * Gemini Interactions API 请求体（参照 TauriTavern gemini_interactions.rs）：
 * messages → steps（user_input / model_output / function_call / function_result），system 合并为
 * system_instruction，采样参数进 generation_config。插件只发纯文本，不涉及媒体 block；
 * 追踪的原生工具调用把 tools 翻成 { type: 'function', name, description, parameters }。
 */
function buildGeminiInteractionsBody(body) {
  const messages = Array.isArray(body.messages) ? body.messages : [];
  const systemParts = [];
  const steps = [];
  const toolCallNames = new Map();
  for (const m of messages) {
    const role = String(m?.role || '').toLowerCase();
    const text = m?.content === null || m?.content === undefined ? '' : String(m.content);
    if (role === 'system' || role === 'developer') {
      if (text.trim()) systemParts.push(text.trim());
    } else if (role === 'tool') {
      const callId = String(m?.tool_call_id || '');
      steps.push({
        type: 'function_result',
        call_id: callId,
        name: toolCallNames.get(callId) || String(m?.name || ''),
        result: parseJsonObjectOrWrap(text, 'result'),
      });
    } else if (role === 'assistant') {
      const nativeSteps = m._nativeProviderState?.format === API_FORMATS.GEMINI_INTERACTIONS
        && Array.isArray(m._nativeProviderState.steps) && m._nativeProviderState.steps.length
        ? m._nativeProviderState.steps
        : null;
      if (Array.isArray(m?.tool_calls) && m.tool_calls.length) {
        recordToolCallNames(toolCallNames, m.tool_calls);
      }
      if (nativeSteps) {
        // 原样保留上游回传的步骤（含 thought 区块、signature 与 function_call），保证多轮思考连续性
        for (const step of nativeSteps) steps.push(step);
      } else {
        if (text.trim()) steps.push({ type: 'model_output', content: [{ type: 'text', text }] });
        if (Array.isArray(m?.tool_calls) && m.tool_calls.length) {
          for (const call of m.tool_calls) {
            const fn = call?.function && typeof call.function === 'object' ? call.function : call;
            steps.push({
              type: 'function_call',
              id: String(call?.id || ''),
              name: String(fn?.name || ''),
              arguments: parseJsonObjectOrWrap(fn?.arguments, 'raw'),
            });
          }
        }
      }
    } else {
      steps.push({ type: 'user_input', content: [{ type: 'text', text }] });
    }
  }
  const request = {
    model: body.model,
    input: steps,
    stream: false,
    store: false,
  };
  if (systemParts.length) request.system_instruction = systemParts.join('\n\n');
  const tools = readFunctionTools(body.tools)
    .map((fn) => ({ type: 'function', name: fn.name, description: fn.description, parameters: fn.parameters }));
  if (tools.length) request.tools = tools;
  const generationConfig = {};
  if (Number.isFinite(body.temperature)) generationConfig.temperature = body.temperature;
  if (Number.isFinite(body.top_p)) generationConfig.top_p = body.top_p;
  if (Number.isFinite(body.top_k) && body.top_k > 0) generationConfig.top_k = Math.floor(body.top_k);
  const maxTokens = Number.isFinite(body.max_tokens) ? body.max_tokens : body.max_completion_tokens;
  if (Number.isFinite(maxTokens) && maxTokens > 0) generationConfig.max_output_tokens = Math.floor(maxTokens);
  if (Object.keys(generationConfig).length) request.generation_config = generationConfig;
  return request;
}

/**
 * 非流式 Interactions 回覆。
 * 直连 / ST /proxy 拿到原生 {status, steps}；TT 格式感知代理会先正规化成
 * OpenAI {choices:[{message:{content}}]}（见 normalize_gemini_interactions_response），
 * 那种回包没有 steps，必须走 choices 回退，否则内容会被读成空字符串。
 */
function extractGeminiInteractionsText(data) {
  if (!data || typeof data !== 'object') return '';
  if (typeof data?.choices?.[0]?.message?.content === 'string') {
    return data.choices[0].message.content;
  }
  const status = String(data.status || '');
  if (status === 'failed') {
    throw new Error(`Gemini Interactions 回传失败：${String(data?.error?.message || 'unknown error')}`);
  }
  if (status && status !== 'completed' && status !== 'requires_action' && status !== 'incomplete') {
    throw new Error(`Gemini Interactions 未正常完成（status: ${status}）`);
  }
  const steps = Array.isArray(data.steps) ? data.steps : [];
  let text = '';
  for (const step of steps) {
    if (step?.type !== 'model_output') continue;
    const content = Array.isArray(step.content) ? step.content : [];
    for (const block of content) {
      if (block?.type === 'text' && typeof block.text === 'string') text += block.text;
    }
  }
  if (!text) {
    throw new Error(`Gemini Interactions 回覆没有可消费的文本（status: ${status || 'unknown'}）`);
  }
  return text;
}

function normalizeGeminiInteractionsData(data) {
  if (Array.isArray(data?.choices)) return data;
  const rawSteps = Array.isArray(data?.steps) ? data.steps : [];
  const toolCalls = rawSteps
    .filter((step) => step?.type === 'function_call' && step.name)
    .map((step) => toOpenAiToolCall(step.id, step.name, step.arguments));
  if (!toolCalls.length) return buildNormalizedChoice(extractGeminiInteractionsText(data), toolCalls);
  // 只调用工具时常常没有文字（status 为 requires_action），不能按「没有可消费的文本」报错
  if (String(data?.status || '') === 'failed') {
    throw new Error(`Gemini Interactions 回传失败：${String(data?.error?.message || 'unknown error')}`);
  }
  const text = rawSteps
    .filter((step) => step?.type === 'model_output')
    .flatMap((step) => (Array.isArray(step.content) ? step.content : []))
    .filter((block) => block?.type === 'text' && typeof block.text === 'string')
    .map((block) => block.text)
    .join('');
  return buildNormalizedChoice(text, toolCalls, {
    format: API_FORMATS.GEMINI_INTERACTIONS,
    steps: rawSteps,
  });
}

/**
 * Google AI Studio 的安全过滤档位，与 SillyTavern 的 GEMINI_SAFETY 一致：全部 OFF。
 * 追踪模型读的是角色扮演原文，默认档位会把这类内容判成 SEXUALLY_EXPLICIT 而整轮空回；
 * 反代多半原样转发这份设定，认不得的服务端一般也只忽略、不报错。
 */
const GEMINI_SAFETY_SETTINGS = Object.freeze([
  { category: 'HARM_CATEGORY_HARASSMENT', threshold: 'OFF' },
  { category: 'HARM_CATEGORY_HATE_SPEECH', threshold: 'OFF' },
  { category: 'HARM_CATEGORY_SEXUALLY_EXPLICIT', threshold: 'OFF' },
  { category: 'HARM_CATEGORY_DANGEROUS_CONTENT', threshold: 'OFF' },
  { category: 'HARM_CATEGORY_CIVIC_INTEGRITY', threshold: 'OFF' },
]);

/**
 * Gemini 的 Schema 只认 OpenAPI 的一个子集：多带一个字段就整份请求 400
 * （「Invalid JSON payload received. Unknown name "additionalProperties"」）。
 * 插件的工具定义带 additionalProperties 这类 JSON Schema 方言，递过去之前全部滤掉；
 * 没有任何栏位的对象型参数整段省略（Gemini 不收空 properties，SillyTavern 也是这么处理的）。
 */
const GEMINI_SCHEMA_KEYS = new Set([
  'type', 'format', 'title', 'description', 'nullable', 'enum', 'maxItems', 'minItems',
  'minProperties', 'maxProperties', 'minLength', 'maxLength', 'pattern', 'default', 'example',
  'anyOf', 'propertyOrdering', 'items', 'properties', 'required', 'minimum', 'maximum',
]);

function sanitizeGeminiSchema(schema) {
  if (!schema || typeof schema !== 'object' || Array.isArray(schema)) return undefined;
  const out = {};
  for (const [key, value] of Object.entries(schema)) {
    if (!GEMINI_SCHEMA_KEYS.has(key)) continue;
    if (key === 'properties') {
      if (!value || typeof value !== 'object' || Array.isArray(value)) continue;
      const properties = {};
      for (const [name, child] of Object.entries(value)) {
        const next = sanitizeGeminiSchema(child);
        if (next) properties[name] = next;
      }
      if (Object.keys(properties).length === 0) continue;
      out.properties = properties;
    } else if (key === 'items') {
      const next = sanitizeGeminiSchema(value);
      if (next) out.items = next;
    } else if (key === 'anyOf') {
      if (!Array.isArray(value)) continue;
      const branches = value.map(sanitizeGeminiSchema).filter(Boolean);
      if (branches.length) out.anyOf = branches;
    } else {
      out[key] = value;
    }
  }
  // 空 properties 的对象型参数整段不要，连带它声明不了任何栏位的 required
  if (out.type === 'object' && !out.properties) return undefined;
  if (!out.properties) delete out.required;
  return Object.keys(out).length ? out : undefined;
}

function appendGeminiContentParts(contents, geminiRole, parts) {
  if (!parts.length) return;
  const last = contents[contents.length - 1];
  if (last && last.role === geminiRole) last.parts.push(...parts);
  else contents.push({ role: geminiRole, parts: [...parts] });
}

/**
 * Google AI Studio 原生 generateContent 请求体（形状照 SillyTavern sendMakerSuiteRequest）：
 * messages → contents（system 抽成 systemInstruction），采样参数进 generationConfig，
 * 工具翻成 tools[0].functionDeclarations。模型名不进 body——它在网址路径里（见 state.js buildGeminiModelPath）。
 */
function buildGeminiGenerateContentBody(body) {
  const messages = Array.isArray(body.messages) ? body.messages : [];
  const systemParts = [];
  const contents = [];
  const toolCallMeta = new Map();
  for (const m of messages) {
    const role = String(m?.role || '').toLowerCase();
    const text = m?.content === null || m?.content === undefined ? '' : String(m.content);
    if (role === 'system' || role === 'developer') {
      if (text.trim()) systemParts.push(text.trim());
      continue;
    }
    if (role === 'tool') {
      const callId = String(m?.tool_call_id || '');
      const meta = toolCallMeta.get(callId);
      const fnName = meta?.name || String(m?.name || '');
      appendGeminiContentParts(contents, 'user', [{
        functionResponse: {
          ...(meta?.explicitId ? { id: meta.explicitId } : {}),
          name: fnName,
          response: parseJsonObjectOrWrap(text, 'result'),
        },
      }]);
      continue;
    }
    if (role === 'assistant') {
      if (Array.isArray(m?.tool_calls) && m.tool_calls.length) {
        const nativeParts = m._nativeProviderState?.format === API_FORMATS.GEMINI_GENERATE_CONTENT
          && Array.isArray(m._nativeProviderState.parts) && m._nativeProviderState.parts.length
          ? m._nativeProviderState.parts
          : null;
        const explicitIds = new Set(
          (nativeParts || [])
            .map((part) => String(part?.functionCall?.id || '').trim())
            .filter(Boolean),
        );
        for (const call of m.tool_calls) {
          const id = String(call?.id || '').trim();
          const name = String(call?.function?.name || call?.name || '').trim();
          if (id && name) toolCallMeta.set(id, { name, explicitId: explicitIds.has(id) ? id : '' });
        }
        if (nativeParts) {
          appendGeminiContentParts(contents, 'model', nativeParts);
        } else {
          const parts = [];
          if (text) parts.push({ text });
          for (const call of m.tool_calls) {
            const fn = call?.function && typeof call.function === 'object' ? call.function : call;
            parts.push({
              functionCall: {
                name: String(fn?.name || ''),
                args: parseJsonObjectOrWrap(fn?.arguments, 'raw'),
              },
            });
          }
          appendGeminiContentParts(contents, 'model', parts);
        }
        continue;
      }
      if (!text) continue;
      appendGeminiContentParts(contents, 'model', [{ text }]);
      continue;
    }
    // 空正文（模型回了空消息、纠错重送的 assistant 回合）在 Gemini 里没有对应形状，直接不放
    if (!text) continue;
    // Gemini 要求 user/model 轮流；连续同角色（预设里的多段系统消息、纠错重送）合并成一则，免得服务端直接拒
    appendGeminiContentParts(contents, 'user', [{ text }]);
  }
  const request = {
    contents,
    safetySettings: GEMINI_SAFETY_SETTINGS.map((setting) => ({ ...setting })),
  };
  if (systemParts.length) request.systemInstruction = { parts: [{ text: systemParts.join('\n\n') }] };
  const generationConfig = {};
  if (Number.isFinite(body.temperature)) generationConfig.temperature = body.temperature;
  if (Number.isFinite(body.top_p)) generationConfig.topP = body.top_p;
  if (Number.isFinite(body.top_k) && body.top_k >= 0) generationConfig.topK = Math.floor(body.top_k);
  const maxTokens = Number.isFinite(body.max_tokens) ? body.max_tokens : body.max_completion_tokens;
  if (Number.isFinite(maxTokens) && maxTokens > 0) generationConfig.maxOutputTokens = Math.floor(maxTokens);
  // 格式化输出：Gemini 的对应物是 responseMimeType=application/json（没有 response_format）。
  // 服务端会硬性只吐 JSON，比只在提示词里讲一句可靠得多。
  const wantsJson = body.response_format?.type === 'json_object';
  if (wantsJson) generationConfig.responseMimeType = 'application/json';
  if (Object.keys(generationConfig).length) request.generationConfig = generationConfig;
  const tools = readFunctionTools(body.tools).map((fn) => {
    const parameters = sanitizeGeminiSchema(fn.parameters);
    return parameters
      ? { name: fn.name, description: fn.description, parameters }
      : { name: fn.name, description: fn.description };
  });
  if (tools.length) {
    request.tools = [{ functionDeclarations: tools }];
    // OpenAI 的 tool_choice 翻成 Gemini 的 functionCallingConfig
    const choice = body.tool_choice;
    let mode = 'AUTO';
    if (choice === 'none') mode = 'NONE';
    else if (choice === 'required') mode = 'ANY';
    const functionCallingConfig = { mode };
    if (choice && typeof choice === 'object' && choice?.function?.name) {
      functionCallingConfig.mode = 'ANY';
      functionCallingConfig.allowedFunctionNames = [String(choice.function.name)];
    }
    request.toolConfig = { functionCallingConfig };
  }
  return request;
}

/** 读取第一个 candidate；没有 candidate 时把 promptFeedback 的封禁原因或 error 说明出来 */
function readGeminiCandidate(data) {
  if (!data || typeof data !== 'object') return null;
  const candidates = Array.isArray(data.candidates) ? data.candidates : [];
  if (candidates.length > 0) return candidates[0];
  const blockReason = String(data?.promptFeedback?.blockReason || '').trim();
  if (blockReason) {
    throw new Error(`Google AI Studio 把这次请求判为违规（blockReason: ${blockReason}）。可在反向代理或 Google AI Studio 端调整过滤设定后重试。`);
  }
  // 酒馆后端在上游没有 candidate 时会回 200 + {error:{message}}（例如 "Candidate text empty"）
  const errorMessage = String(data?.error?.message || '').trim();
  if (errorMessage) throw new Error(`Gemini 回覆失败：${errorMessage}`);
  return null;
}

/** 正文 = 所有非 thought 的 text part 拼起来。thought 是思考摘要，不能混进要解析的 JSON */
function readGeminiPartsText(parts) {
  let text = '';
  for (const part of Array.isArray(parts) ? parts : []) {
    if (part?.thought) continue;
    if (typeof part?.text === 'string') text += part.text;
  }
  return text;
}

/** finishReason 说明「为什么没有可用的文字」：被截断、被安全过滤、被引用条款挡下各是不同的处置 */
function describeGeminiFinishReason(finishReason, model) {
  const reason = String(finishReason || '');
  if (reason === 'MAX_TOKENS') {
    return `Gemini 回覆被输出上限截断（finishReason: MAX_TOKENS）。可缩短请求内容，或改用输出上限更高的模型（${model || '未知模型'}）。`;
  }
  if (['SAFETY', 'PROHIBITED_CONTENT', 'BLOCKLIST', 'SPII', 'RECITATION', 'IMAGE_SAFETY'].includes(reason)) {
    return `Gemini 回覆被安全过滤挡下（finishReason: ${reason}）。可在 Google AI Studio 端放宽过滤设定，或改用别的渠道。`;
  }
  return `Gemini 回覆没有可消费的文本（finishReason: ${reason || 'unknown'}）。`;
}

function extractGeminiGenerateContentText(data, model = '') {
  // 有些反代已经先把回应正规化成 OpenAI 结构，能直接拿就用
  if (typeof data?.choices?.[0]?.message?.content === 'string') return data.choices[0].message.content;
  const candidate = readGeminiCandidate(data);
  if (!candidate) throw new Error('Gemini 回覆没有 candidate。');
  const text = readGeminiPartsText(candidate?.content?.parts);
  if (!text) throw new Error(describeGeminiFinishReason(candidate?.finishReason, model));
  return text;
}

let geminiCallSeq = 0;

/**
 * 原生 generateContent 回覆 → OpenAI {choices:[{message:{content, tool_calls}}]}。
 * 工具调用在 parts[].functionCall：Gemini 不给调用 ID，自己编号；args 是对象，交给 native_tools.js 直接读。
 * 多轮时保留原始 parts（含 thoughtSignature），原样回传给模型。
 */
export function normalizeGeminiGenerateContentData(data, model = '') {
  if (Array.isArray(data?.choices)) return data;
  const candidate = readGeminiCandidate(data);
  if (!candidate) return buildNormalizedChoice(extractGeminiGenerateContentText(data, model), []);
  const parts = Array.isArray(candidate?.content?.parts) ? candidate.content.parts : [];
  const toolCalls = parts
    .filter((part) => part?.functionCall?.name)
    .map((part) => {
      const id = String(part.functionCall.id || '').trim() || `gemini-call-${++geminiCallSeq}`;
      return toOpenAiToolCall(id, part.functionCall.name, part.functionCall.args ?? {});
    });
  // 只发工具调用时通常没有文字，这时不能按「没有可消费的文本」报错
  if (toolCalls.length) {
    return buildNormalizedChoice(
      readGeminiPartsText(parts),
      toolCalls,
      { format: API_FORMATS.GEMINI_GENERATE_CONTENT, parts },
    );
  }
  return buildNormalizedChoice(extractGeminiGenerateContentText(data, model), []);
}

/** 直连时按格式转换请求体；宿主代理走格式感知翻译时用不到（后端自己转）。 */
function buildDirectPayload(fmt, requestBody) {
  if (fmt === API_FORMATS.OPENAI_RESPONSES) {
    const input = buildResponsesInput(requestBody.messages);
    const payload = {
      model: requestBody.model,
      input,
      store: false,
      stream: false,
      temperature: requestBody.temperature,
      top_p: requestBody.top_p,
      seed: requestBody.seed,
    };
    if (requestBody.max_tokens) payload.max_output_tokens = requestBody.max_tokens;
    if (requestBody.max_completion_tokens) payload.max_output_tokens = requestBody.max_completion_tokens;
    // 直连 Responses 原生端点：档位原样进 reasoning.effort（服务端校验）；
    // auto 时该字段本就不存在，直接省略
    if (typeof requestBody.reasoning_effort === 'string' && requestBody.reasoning_effort) {
      payload.reasoning = { effort: requestBody.reasoning_effort };
    }
    if (requestBody.response_format?.type === 'json_object') {
      payload.text = { format: { type: 'json_object' } };
    }
    // Responses 的函数工具默认 strict（要求每层都 additionalProperties:false、全部字段必填），
    // 插件的工具 schema 不是按严格模式写的，必须显式关掉（同 TauriTavern 的翻译）
    const tools = readFunctionTools(requestBody.tools)
      .map((fn) => ({ type: 'function', name: fn.name, description: fn.description, parameters: fn.parameters, strict: false }));
    if (tools.length) payload.tools = tools;
    return payload;
  }
  if (fmt === API_FORMATS.CLAUDE_MESSAGES) {
    return buildClaudeMessagesBody(requestBody);
  }
  if (fmt === API_FORMATS.GEMINI_INTERACTIONS) {
    return buildGeminiInteractionsBody(requestBody);
  }
  if (fmt === API_FORMATS.GEMINI_GENERATE_CONTENT) {
    return buildGeminiGenerateContentBody(requestBody);
  }
  // 明说不要串流：有些中转对没写 stream 的请求预设用串流（SSE）回，插件读的是一整份 JSON
  return { ...requestBody, stream: false };
}

/** 回应是不是 SSE 串流（每行 data: …） */
export function looksLikeSse(text) {
  return /^\s*(?:event:[^\n]*\n)?data:/.test(String(text || ''));
}

/**
 * Google AI Studio 的 SSE 拼回一份 generateContent 形状的回覆。
 *
 * 插件自己**不请求**串流（反代对没声明串流的请求会一直等到内容出来或报错，整份 JSON 最好解析）；
 * 这条函数是给「中转硬回 SSE」用的：有的网关不管你声明什么，一律用串流回，这时把逐块内容拼回整份再解析。
 *
 * 逐块累加 candidates[0].content.parts：text 拼进同一段（否则一份 JSON 会被拆成一堆碎片），
 * thought 与 functionCall 各自保留；finishReason / usageMetadata / promptFeedback 取最后一次出现的。
 */
export function assembleGeminiSse(text) {
  const events = [];
  for (const line of String(text || '').split(/\r?\n/)) {
    const match = line.match(/^data:\s?(.*)$/);
    if (!match) continue;
    const data = match[1].trim();
    if (!data || data === '[DONE]') continue;
    try { events.push(JSON.parse(data)); } catch { /* 半截的块略过 */ }
  }
  if (!events.length) return null;
  const parts = [];
  let finishReason = '';
  let usageMetadata;
  let promptFeedback;
  for (const event of events) {
    if (event?.promptFeedback?.blockReason) promptFeedback = event.promptFeedback;
    if (event?.usageMetadata) usageMetadata = event.usageMetadata;
    const candidate = Array.isArray(event?.candidates) ? event.candidates[0] : null;
    if (!candidate) continue;
    if (candidate.finishReason) finishReason = String(candidate.finishReason);
    const chunks = Array.isArray(candidate?.content?.parts) ? candidate.content.parts : [];
    for (const chunk of chunks) {
      if (typeof chunk?.text === 'string') {
        const last = parts[parts.length - 1];
        const sameKind = last && typeof last.text === 'string'
          && Boolean(last.thought) === Boolean(chunk.thought)
          && !last.thoughtSignature;
        if (sameKind) {
          last.text += chunk.text;
          if (chunk.thoughtSignature) last.thoughtSignature = chunk.thoughtSignature;
        } else {
          parts.push({
            ...(chunk.thought ? { thought: true } : {}),
            text: chunk.text,
            ...(chunk.thoughtSignature ? { thoughtSignature: chunk.thoughtSignature } : {}),
          });
        }
      } else if (chunk?.functionCall) {
        parts.push({
          functionCall: chunk.functionCall,
          ...(chunk.thoughtSignature ? { thoughtSignature: chunk.thoughtSignature } : {}),
        });
      } else if (chunk?.thoughtSignature) {
        parts.push({
          ...(chunk.thought ? { thought: true } : {}),
          thoughtSignature: chunk.thoughtSignature,
        });
      }
    }
  }
  const candidate = { content: { role: 'model', parts } };
  if (finishReason) candidate.finishReason = finishReason;
  const assembled = { candidates: [candidate] };
  if (promptFeedback) assembled.promptFeedback = promptFeedback;
  if (usageMetadata) assembled.usageMetadata = usageMetadata;
  return assembled;
}

/**
 * 中转不理 stream:false、硬回串流时，把 SSE 拼回一份完整回应：
 * - OpenAI 兼容：逐块累加 choices[0].delta（content、reasoning_content、tool_calls 按 index 合并），取最后的 finish_reason 与 usage；
 * - Responses：取 response.completed 事件里的整份 response。
 * 认不得的格式回传 null。
 */
export function assembleSseResponse(text, format = API_FORMATS.OPENAI_COMPAT) {
  const events = [];
  for (const line of String(text || '').split(/\r?\n/)) {
    const match = line.match(/^data:\s?(.*)$/);
    if (!match) continue;
    const data = match[1].trim();
    if (!data || data === '[DONE]') continue;
    try { events.push(JSON.parse(data)); } catch { /* 半截的块略过 */ }
  }
  if (!events.length) return null;
  if (format === API_FORMATS.OPENAI_RESPONSES) {
    const done = events.find((event) => event?.type === 'response.completed' && event.response);
    return done ? done.response : null;
  }
  if (format !== API_FORMATS.OPENAI_COMPAT) return null;
  let content = '';
  let reasoning = '';
  let finishReason = null;
  let usage;
  let id;
  let model;
  const calls = [];
  for (const event of events) {
    id = id || event.id;
    model = model || event.model;
    if (event.usage) usage = event.usage;
    const choice = Array.isArray(event.choices) ? event.choices[0] : null;
    if (!choice) continue;
    const delta = choice.delta || choice.message || {};
    if (typeof delta.content === 'string') content += delta.content;
    if (typeof delta.reasoning_content === 'string') reasoning += delta.reasoning_content;
    for (const call of Array.isArray(delta.tool_calls) ? delta.tool_calls : []) {
      const index = Number.isInteger(call.index) ? call.index : calls.length;
      const slot = calls[index] || (calls[index] = { id: '', type: 'function', function: { name: '', arguments: '' } });
      if (call.id) slot.id = call.id;
      if (call.type) slot.type = call.type;
      if (call.function?.name) slot.function.name += call.function.name;
      if (typeof call.function?.arguments === 'string') slot.function.arguments += call.function.arguments;
    }
    if (choice.finish_reason) finishReason = choice.finish_reason;
  }
  const message = { role: 'assistant', content };
  if (reasoning) message.reasoning_content = reasoning;
  const toolCalls = calls.filter(Boolean);
  if (toolCalls.length) message.tool_calls = toolCalls;
  return { id, model, object: 'chat.completion', choices: [{ index: 0, message, finish_reason: finishReason }], ...(usage ? { usage } : {}) };
}

async function requestChatCompletion(apiBase, settings, body, runContext = {}) {
  const logApiDebug = (phase, details = {}) => {
    if (!globalThis.__bs_biotracker_debug_api__) return;
    try {
      const label = `[BS BioTracker][API debug] ${phase}`;
      if (typeof console.groupCollapsed === 'function') console.groupCollapsed(label);
      else console.log(label);
      Object.entries(details).forEach(([key, value]) => console.log(key, value));
      if (typeof console.groupEnd === 'function') console.groupEnd();
    } catch {}
  };

  const postBody = async (requestBody, attempt = 'primary') => {
    const fmt = normalizeApiFormat(settings?.apiFormat);
    // 会话头只认 opencode endpoint，其他渠道为空、直连与代理路径都不会多带
    const sessionId = runContext.sessionId || '';
    // 模型在 Gemini 原生格式的路径里、key 在 Google AI Studio 的查询串里，两样都要在组网址时带上
    const upstreamUrl = getApiUrlForFormat(apiBase, fmt, { model: requestBody.model, apiKey: settings?.apiKey });
    // 状态栏与错误消息只显示隐去 ?key= 的网址
    const displayUrl = redactApiUrl(upstreamUrl);
    const isCompat = fmt === API_FORMATS.OPENAI_COMPAT;
    // TT 后端按 custom_api_format 在服务端翻译；原版 ST 后端不认得这个字段
    const formatAwareProxy = !isCompat && canHostTranslateFormat(fmt);
    // ST/Luker 的 /proxy/<url> 透传代理：服务端原样转发绕开 CORS（需 config.yaml 开启 enableCorsProxy，未开启返回 404）
    const transparentProxyUrl = !isCompat && !formatAwareProxy && isBrowserRuntime() && isCrossOriginUrl(upstreamUrl)
      ? `/proxy/${upstreamUrl}`
      : null;
    const canUseHostProxy = shouldUseHostProxy(upstreamUrl) && (isCompat || formatAwareProxy);
    // Google AI Studio 先让酒馆后端代发（SillyTavern 的 makersuite 源：服务端拼网址、翻请求体与回应），
    // 浏览器原生协议留作退路。反代挂了 Cloudflare 浏览器指纹拦截时，这条路是唯一能走通的一条。
    const makersuiteProxy = fmt === API_FORMATS.GEMINI_GENERATE_CONTENT && hostServesMakersuite() && !isMakersuiteDisabled();
    const makersuitePayload = makersuiteProxy
      ? buildMakersuiteHostPayload(apiBase, settings, requestBody)
      : null;
    // Google AI Studio 的原生协议一律「先浏览器直连，直连不通再 /proxy/ 透传」：
    // 对外开放的反代大多对浏览器放行并开着 CORS，而酒馆的 /proxy/ 与后端都是服务端 node-fetch，
    // 常被 Cloudflare 之类按浏览器指纹挡成 403。别的格式仍维持原本「代理优先」的次序。
    const nativeDirectFirst = !makersuiteProxy && fmt === API_FORMATS.GEMINI_GENERATE_CONTENT;
    let transport = makersuiteProxy
      ? 'host-makersuite'
      : (nativeDirectFirst
        ? 'direct'
        : (canUseHostProxy
          ? (formatAwareProxy ? 'host-proxy-formatted' : 'host-proxy')
          : (transparentProxyUrl ? 'host-proxy-transparent' : 'direct')));
    let url = (makersuiteProxy || canUseHostProxy)
      ? '/api/backends/chat-completions/generate'
      : (nativeDirectFirst ? upstreamUrl : (transparentProxyUrl || upstreamUrl));
    const payloadForTransport = makersuiteProxy ? makersuitePayload : (canUseHostProxy ? requestBody : buildDirectPayload(fmt, requestBody));
    // 原生协议那份请求体（makersuite 后端不认时改发它）：只有真的要用才序列化
    let nativeText = '';
    const getNativeText = () => {
      if (!nativeText) nativeText = JSON.stringify(buildDirectPayload(fmt, requestBody));
      return nativeText;
    };
    assertSafeDirectApiBase(apiBase);
    // 代理失败后改走浏览器直连时，记下代理那边的结果：直连多半又被 CORS 挡成 Failed to fetch，
    // 只报直连的错会把上游真正的状态码（401 key 错、404 模型或网址错…）丢掉
    let proxyFailure = null;
    let requestText = '';
    const sentAt = Date.now();
    try {
      requestText = JSON.stringify(payloadForTransport);
      logApiDebug(`request:${attempt}`, {
        transport,
        url,
        apiBase,
        format: fmt,
        requestBody: payloadForTransport,
        requestText,
        requestTextLength: requestText.length,
      });
      let response;
      let responseText;
      if (makersuiteProxy) {
        let proxyError = null;
        try {
          ({ response, responseText } = await requestHostMakersuiteChatCompletion(settings, makersuitePayload, runContext));
        } catch (error) {
          proxyError = error;
          logApiDebug(`makersuite_proxy_error:${attempt}`, { proxyError: error });
          if (isApiTimeoutError(error) || isApiDeadlineError(error)) throw error;
        }
        if (proxyError || (!response.ok && shouldFallbackFromHostProxy(responseText, response.status))) {
          proxyFailure = proxyError
            ? { via: transport, error: proxyError }
            : { via: transport, status: response.status, text: responseText };
          // 后端的 4xx 多半不是「这次请求有问题」，而是这条路本身不可用（CSRF 拦截、来源被拒、版本太旧）。
          // 记下来，本次工作阶段别再撞：每轮白搭一次只会拖慢追踪
          if (!proxyError && response.status >= 400 && response.status < 500) {
            disableMakersuiteForSession(response.status, responseText);
          }
          transport = proxyError ? 'native-after-makersuite-error' : `native-after-makersuite-${response.status}`;
          url = upstreamUrl;
          const body = getNativeText();
          const fetchOptions = {
            method: 'POST',
            body,
            cache: 'no-cache',
            timeoutMs: resolveApiTimeoutMs(settings),
            externalSignal: runContext.signal || null,
            deadlineMs: runContext.deadlineMs || 0,
          };
          // 原生协议先走浏览器直连：对外开放的反代一般对浏览器放行（CORS 也开着），
          // 而酒馆的 /proxy/ 与后端都是服务端 node-fetch，常被 Cloudflare 的浏览器指纹规则挡成 403。
          // 直连不通（CORS／网络）才退回 /proxy/ 透传。两条都失败时不在这里包错误，
          // 交给外层带着 proxyFailure 一起说明
          try {
            ({ response, responseText } = await fetchText(upstreamUrl, { ...fetchOptions, headers: getAuthHeaders(settings, sessionId) }));
          } catch (error) {
            if (isApiTimeoutError(error) || isApiDeadlineError(error)) throw error;
            if (!transparentProxyUrl) throw error;
            transport = `${transport}+host-proxy`;
            ({ response, responseText } = await fetchText(transparentProxyUrl, { ...fetchOptions, headers: getHostProxyHeaders(getAuthHeaders(settings, sessionId)) }));
          }
        }
      } else if (nativeDirectFirst) {
        const fetchOptions = {
          method: 'POST',
          body: requestText,
          cache: 'no-cache',
          timeoutMs: resolveApiTimeoutMs(settings),
          externalSignal: runContext.signal || null,
          deadlineMs: runContext.deadlineMs || 0,
        };
        try {
          ({ response, responseText } = await fetchText(upstreamUrl, { ...fetchOptions, headers: getAuthHeaders(settings, sessionId) }));
        } catch (error) {
          logApiDebug(`direct_error:${attempt}`, { error });
          if (isApiTimeoutError(error) || isApiDeadlineError(error)) throw error;
          // 直连连不上（CORS／网络）才退 /proxy/；拿得到状态码就照实报，不再四处试探
          if (!transparentProxyUrl) throw error;
          transport = 'host-proxy-transparent';
          url = transparentProxyUrl;
          ({ response, responseText } = await fetchText(transparentProxyUrl, {
            ...fetchOptions,
            headers: getHostProxyHeaders(getAuthHeaders(settings, sessionId)),
          }));
        }
      } else if (canUseHostProxy) {
        let proxyError = null;
        try {
          ({ response, responseText } = await requestHostProxyChatCompletion(apiBase, settings, requestBody, runContext, fmt));
        } catch (error) {
          proxyError = error;
          logApiDebug(`proxy_error:${attempt}`, { proxyError: error });
          if (isApiTimeoutError(error) || isApiDeadlineError(error)) throw error;
        }
        if (proxyError || (!response.ok && shouldFallbackFromHostProxy(responseText, response.status))) {
          proxyFailure = proxyError ? { via: transport, error: proxyError } : { via: transport, status: response.status, text: responseText };
          transport = proxyError ? 'direct-after-proxy-error' : `direct-after-proxy-${response.status}`;
          url = upstreamUrl;
          if (!proxyError && (response.status === 401 || response.status === 403)) {
            disableHostProxyForSession(response.status, responseText);
          }
          ({ response, responseText } = await fetchText(upstreamUrl, {
            method: 'POST',
            headers: getAuthHeaders(settings, sessionId),
            body: requestText,
            timeoutMs: resolveApiTimeoutMs(settings),
            externalSignal: runContext.signal || null,
            deadlineMs: runContext.deadlineMs || 0,
          }));
        }
      } else if (transparentProxyUrl) {
        let proxyError = null;
        try {
          ({ response, responseText } = await fetchText(transparentProxyUrl, {
            method: 'POST',
            headers: getHostProxyHeaders(getAuthHeaders(settings, sessionId)),
            body: requestText,
            timeoutMs: resolveApiTimeoutMs(settings),
            externalSignal: runContext.signal || null,
            deadlineMs: runContext.deadlineMs || 0,
          }));
        } catch (error) {
          proxyError = error;
          logApiDebug(`transparent_proxy_error:${attempt}`, { proxyError: error });
          if (isApiTimeoutError(error) || isApiDeadlineError(error)) throw error;
        }
        if (proxyError || (!response.ok && shouldFallbackFromHostProxy(responseText, response.status))) {
          proxyFailure = proxyError ? { via: transport, error: proxyError } : { via: transport, status: response.status, text: responseText };
          transport = proxyError ? 'direct-after-proxy-error' : `direct-after-proxy-${response.status}`;
          url = upstreamUrl;
          ({ response, responseText } = await fetchText(upstreamUrl, {
            method: 'POST',
            headers: getAuthHeaders(settings, sessionId),
            body: requestText,
            timeoutMs: resolveApiTimeoutMs(settings),
            externalSignal: runContext.signal || null,
            deadlineMs: runContext.deadlineMs || 0,
          }));
        }
      } else {
        ({ response, responseText } = await fetchText(upstreamUrl, {
          method: 'POST',
          headers: getAuthHeaders(settings, sessionId),
          body: requestText,
          timeoutMs: resolveApiTimeoutMs(settings),
          externalSignal: runContext.signal || null,
          deadlineMs: runContext.deadlineMs || 0,
        }));
      }
      traceRequestToUi('POST', displayUrl, response.status, transport);
      recordApiExchange(runContext.log, {
        phase: runContext.phase,
        attempt,
        transport,
        url: redactApiUrl(url),
        status: response.status,
        ok: response.ok,
        durationMs: Date.now() - sentAt,
        requestText,
        responseText,
        previousHop: proxyFailure ? describeEarlierFailure(proxyFailure) : '',
      });
      if (globalThis.__bs_biotracker_debug_api__) {
        globalThis[DEBUG_LAST_API_RESPONSE_KEY] = {
          capturedAt: Date.now(),
          attempt,
          transport,
          format: fmt,
          url: redactApiUrl(url),
          status: response.status,
          ok: response.ok,
          responseText,
          requestText,
        };
      }
      logApiDebug(`response:${attempt}`, {
        transport,
        url: redactApiUrl(url),
        status: response.status,
        ok: response.ok,
        responseText,
        requestText,
      });
      // response_format 真的送出去了没有：TauriTavern 翻成其他格式时不带，Claude 与 Gemini 直连也没有对应参数；
      // Gemini 原生格式把格式化输出翻成 generationConfig.responseMimeType（见 buildGeminiGenerateContentBody）
      const sentResponseFormat = Boolean(requestBody.response_format)
        && (isCompat || fmt === API_FORMATS.GEMINI_GENERATE_CONTENT || (fmt === API_FORMATS.OPENAI_RESPONSES && !formatAwareProxy));
      return { response, responseText, requestText, format: fmt, sentResponseFormat, proxyFailure };
    } catch (error) {
      traceRequestToUi('POST', displayUrl, 0, transport);
      recordApiExchange(runContext.log, {
        phase: runContext.phase,
        attempt,
        transport,
        url: redactApiUrl(url),
        status: 0,
        ok: false,
        durationMs: Date.now() - sentAt,
        requestText,
        error: String(error?.message || error),
        previousHop: proxyFailure ? describeEarlierFailure(proxyFailure) : '',
      });
      logApiDebug(`error:${attempt}`, {
        transport,
        url: redactApiUrl(url),
        requestBody: payloadForTransport,
        requestText,
        error,
      });
      if (isApiTimeoutError(error) || isApiDeadlineError(error)) throw error;
      throw new Error(describeConnectionFailure({ error, proxyFailure, upstreamUrl: displayUrl }));
    }
  };

  let result = await postBody(body, 'primary');
  let response = result.response;
  let responseText = result.responseText;
  let errorText = response.ok ? '' : responseText;
  const isResponses = result.format === API_FORMATS.OPENAI_RESPONSES;
  const isClaude = result.format === API_FORMATS.CLAUDE_MESSAGES;
  const isGemini = result.format === API_FORMATS.GEMINI_INTERACTIONS;
  const isGeminiGenerateContent = result.format === API_FORMATS.GEMINI_GENERATE_CONTENT;
  const isNonCompatFormat = isResponses || isClaude || isGemini || isGeminiGenerateContent;

  // 格式化输出被 400 拒绝：先只拿掉 response_format 重送，成功就证明渠道不认它，
  // 本次会话里这个模型不再带（见 callOpenAICompatible）；仍是 400 再照旧版连同其他采样参数一起拿掉试一次，
  // 这时说不准是哪个参数的问题，不记住
  if (!response.ok && response.status === 400 && result.sentResponseFormat) {
    const { response_format: _rejected, ...withoutResponseFormat } = body;
    result = await postBody(withoutResponseFormat, 'without_response_format');
    response = result.response;
    responseText = result.responseText;
    errorText = response.ok ? '' : responseText;
    if (response.ok) {
      rememberInSession(responseFormatRejected, getModelSessionKey(apiBase, result.format, body.model));
      console.warn(`[BS BioTracker] 渠道不接受 response_format，本次会话里 ${body.model} 的格式化输出改用原生聊天消息`);
    } else if (response.status === 400) {
      const fallbackBody = stripTemperatureField(settings, {
        model: body.model,
        temperature: body.temperature,
        top_p: body.top_p,
        frequency_penalty: body.frequency_penalty,
        presence_penalty: body.presence_penalty,
        max_tokens: body.max_tokens,
        seed: body.seed,
        messages: body.messages,
      });
      result = await postBody(fallbackBody, 'without_response_format_and_extras');
      response = result.response;
      responseText = result.responseText;
      errorText = response.ok ? '' : responseText;
    }
  }

  const invalidArgument = response.status === 400 && /invalid argument|badRequest/i.test(errorText);
  // 带 tools 的请求被拒时不在这里砍成最小请求体（会把 tools 一起丢掉），交给调用方改用文本协议
  if (!response.ok && invalidArgument && !isNonCompatFormat && !body.tools) {
    const minimalBody = {
      model: body.model,
      messages: body.messages,
    };
    result = await postBody(minimalBody, 'minimal');
    response = result.response;
    responseText = result.responseText;
    errorText = response.ok ? '' : responseText;
  }

  if (!response.ok) {
    // 实际请求的网址只显示到主机与路径，?key= 隐去
    const attemptedUrl = redactApiUrl(getApiUrlForFormat(apiBase, result.format, {
      model: body.model,
      apiKey: settings?.apiKey,
    }));
    // 先经代理／酒馆后端也失败时，把那一次的回答一并附上：只报最后一跳会把真正的原因（CSRF、云端拦截、
    // key 错）留在另一条路上，使用者与作者都看不出该改哪一边
    const earlier = describeEarlierFailure(result.proxyFailure);
    const error = new Error(`API ${response.status}［实际请求: ${attemptedUrl}］: ${sanitizeErrorText(errorText)}${earlier}`);
    // 调用方据此区分「上游不认请求参数」与鉴权、限流、服务端错误
    error.status = response.status;
    throw error;
  }
  try {
    // 中转硬回串流（SSE）：拼回一份完整回应再照常处理
    let parsed;
    if (looksLikeSse(responseText)) {
      // Gemini 原生格式的 SSE 是 generateContent 的逐块版本（插件不主动要串流，这里接的是中转硬回的），
      // 拼回 {candidates:[…]} 之后与整份 JSON 走同一条正规化
      parsed = (isGeminiGenerateContent ? assembleGeminiSse(responseText) : assembleSseResponse(responseText, result.format));
      if (!parsed) {
        throw new Error(`回应是串流（SSE）格式，无法拼回完整回应：${sanitizeErrorText(responseText)}。${isGeminiGenerateContent ? '这个渠道把非串流请求也回成了串流，且内容拼不回来。' : '请在中转设定里关掉这个模型的强制串流。'}`);
      }
      console.warn('[BS BioTracker] 回应是串流（SSE），已拼回完整回应');
    } else {
      parsed = JSON.parse(responseText);
    }
    if (isResponses) return normalizeResponsesData(parsed);
    if (isClaude) return normalizeClaudeData(parsed);
    if (isGemini) return normalizeGeminiInteractionsData(parsed);
    if (isGeminiGenerateContent) return normalizeGeminiGenerateContentData(parsed, body.model);
    return parsed;
  } catch (error) {
    logApiDebug('parse_error', {
      status: response.status,
      responseText,
      error,
    });
    throw error;
  }
}

/**
 * Google AI Studio 的「交给酒馆后端」路线。
 *
 * SillyTavern（以及它的 Luker）后端认得 `chat_completion_source: 'makersuite'`：服务端自己拼
 * `…/v1beta/models/<模型>:generateContent?key=…`、把 messages 翻成 contents / systemInstruction /
 * generationConfig、再把 candidates 收回成 OpenAI 结构。这正是 SillyTavern 本身的做法，浏览器只跟
 * 同源的酒馆后端说话，没有 CORS 问题，也不受反代那边 Cloudflare 浏览器指纹拦截的影响。
 *
 * TauriTavern 的 Rust 后端是另一套实现，不赌它认这个来源，改走下面的浏览器原生协议。
 */
function hostServesMakersuite() {
  if (!isBrowserRuntime()) return false;
  try {
    return getHostKind() !== 'tauritavern';
  } catch {
    return false;
  }
}

/**
 * 后端的 makersuite 路线本次工作阶段已被证伪（4xx：CSRF 拦截、来源被拒、版本太旧…）时，
 * 后续请求直接走浏览器原生协议，不再每轮先白撞一次。
 */
const MAKERSUITE_DISABLED_KEY = '__bs_biotracker_makersuite_disabled__';

function isMakersuiteDisabled() {
  return globalThis[MAKERSUITE_DISABLED_KEY] === true;
}

function disableMakersuiteForSession(status, responseText) {
  if (isMakersuiteDisabled()) return;
  globalThis[MAKERSUITE_DISABLED_KEY] = true;
  const hint = /csrf|forbidden/i.test(String(responseText || ''))
    ? '（看起来是 CSRF 或来源拦截：硬重整页面 Ctrl+Shift+R 后可恢复）'
    : '';
  console.warn(
    `[BS BioTracker] 酒馆后端代发 Google AI Studio 返回 ${status}${hint}，本次工作阶段改走浏览器直连原生协议。`,
  );
}

/**
 * 递给酒馆后端的 makersuite 请求。
 * 只有带了 reverse_proxy，ST 才会拿 proxy_password 当金钥（否则去读服务器上存的 Google 金钥），
 * 所以官方主机也显式填进 reverse_proxy，才能用使用者在这一页填的 key。
 *
 * reverse_proxy 去掉版本段：ST 自己会补 `/<gemini.apiVersion>/models/…`（默认 v1beta），
 * 使用者照原生协议的习惯把 `/v1beta` 一起贴进来时，不先拆掉就会变成 `/v1beta/v1beta`。
 */
function buildMakersuiteHostPayload(apiBase, settings, requestBody) {
  const payload = {
    chat_completion_source: 'makersuite',
    reverse_proxy: splitGeminiEndpointBase(apiBase).base,
    proxy_password: String(settings?.apiKey || ''),
    model: requestBody.model,
    messages: requestBody.messages,
    temperature: requestBody.temperature,
    top_p: requestBody.top_p,
    top_k: requestBody.top_k,
    max_tokens: requestBody.max_tokens ?? requestBody.max_completion_tokens,
    seed: requestBody.seed,
    // 不要串流：反代对没声明串流的请求会一直等到内容出来或报错，回一整份 JSON 最好解析
    stream: false,
    // 系统提示词要 ST 放进 systemInstruction（不给就只会塞进第一则 user）
    use_sysprompt: true,
    // 格式化输出：ST 把它原样写进 generationConfig.responseMimeType
    responseMimeType: requestBody.response_format?.type === 'json_object' ? 'application/json' : undefined,
    tools: requestBody.tools,
    tool_choice: requestBody.tool_choice,
  };
  Object.keys(payload).forEach((key) => {
    if (payload[key] === undefined) delete payload[key];
  });
  return payload;
}

async function requestHostMakersuiteChatCompletion(settings, payload, runContext = {}) {
  return fetchText('/api/backends/chat-completions/generate', {
    method: 'POST',
    headers: getHostProxyHeaders(),
    body: JSON.stringify(payload),
    cache: 'no-cache',
    timeoutMs: resolveApiTimeoutMs(settings),
    externalSignal: runContext.signal || null,
    deadlineMs: runContext.deadlineMs || 0,
  });
}

/** 同一个来源的模型清单：ST 的 /status 认 makersuite + reverse_proxy + proxy_password（版本段同样交给 ST 补） */
async function requestHostMakersuiteModelList(apiBase, settings) {
  return fetchText('/api/backends/chat-completions/status', {
    method: 'POST',
    headers: getHostProxyHeaders(),
    body: JSON.stringify({
      chat_completion_source: 'makersuite',
      reverse_proxy: splitGeminiEndpointBase(apiBase).base,
      proxy_password: String(settings?.apiKey || ''),
    }),
    cache: 'no-cache',
    timeoutMs: resolveModelListTimeoutMs(settings),
  });
}

/**
 * 模型清单的三种包装都读：Google 原生 {models:[{name}]}、酒馆后端的 {data:[{id}]}、
 * 有些中转把结果包在 {response: "<json>"} 里。读不到就回空数组，由调用方决定要不要报错。
 */
function readGoogleModelIds(payload) {
  let data = payload;
  if (data && typeof data === 'object' && !Array.isArray(data) && data.response) {
    try {
      const nested = typeof data.response === 'string' ? JSON.parse(data.response) : data.response;
      if (nested && typeof nested === 'object') data = nested;
    } catch {}
  }
  let items = [];
  if (Array.isArray(data)) items = data;
  else if (Array.isArray(data?.models)) items = data.models;
  else if (Array.isArray(data?.data)) items = data.data;
  else if (Array.isArray(data?.data?.data)) items = data.data.data;
  return items
    .filter((item) => !Array.isArray(item?.supportedGenerationMethods)
      || item.supportedGenerationMethods.includes('generateContent'))
    .map((item) => String(item?.id || item?.name || item?.model || '').trim().replace(/^models\//i, ''))
    .filter(Boolean);
}

/**
 * Google AI Studio 的模型清单：先问酒馆后端的 makersuite 源（服务端代取，反代挂在 Cloudflare 后面也过得去），
 * 拿不到再按浏览器原生协议问 `GET <主机>/<版本>/models?key=…`。两边都只留能 generateContent 的模型。
 */
async function fetchGeminiGenerateContentModelList(settings) {
  const apiBase = getApiBase(settings);
  if (!apiBase) throw new Error('请先填写 API Base URL');
  const { base: host, version } = splitGeminiEndpointBase(apiBase);
  const apiKey = String(settings?.apiKey || '').trim();
  // 端点里已经带了 ?pageSize，appendUrlQuery 会自动用 &
  const url = appendUrlQuery(`${host}/${version}/models?pageSize=1000`, 'key', apiKey);
  const displayUrl = redactApiUrl(url);
  assertSafeDirectApiBase(apiBase);

  if (hostServesMakersuite() && !isMakersuiteDisabled()) {
    try {
      const { response, responseText } = await requestHostMakersuiteModelList(apiBase, settings);
      if (response.ok) {
        const payload = JSON.parse(responseText);
        // ST 取不到上游清单时也回 200，只是带 error 标记 —— 这种要说清楚，别让人以为是网址填错了
        if (!payload?.error) {
          const models = readGoogleModelIds(payload);
          if (models.length) {
            traceRequestToUi('GET', displayUrl, response.status, 'host-makersuite');
            return [...new Set(models)].sort((a, b) => a.localeCompare(b));
          }
        } else {
          throw new Error('酒馆后端拿不到 Google 模型清单（上游 /models 失败，或反代不提供这个端点）。请手动填写模型名称后直接使用追踪/注册。');
        }
      }
    } catch (error) {
      if (isApiTimeoutError(error) || isApiDeadlineError(error)) throw error;
      // 后端没有这个来源（旧版酒馆）或直接报错：静默退回浏览器原生协议
      if (/酒馆后端拿不到/.test(String(error?.message || ''))) throw error;
    }
  }

  let response;
  let responseText = '';
  let transport = 'direct';
  const fetchOptions = () => ({
    method: 'GET',
    headers: getAuthHeaders(settings),
    timeoutMs: resolveModelListTimeoutMs(settings),
  });
  try {
    ({ response, responseText } = await fetchText(url, fetchOptions()));
  } catch (error) {
    if (isApiTimeoutError(error) || isApiDeadlineError(error)) throw error;
    // 浏览器直连被 CORS 挡下（或本机连不到 Google）时改走酒馆的 /proxy/ 透传；
    // 透传会把 x-goog-api-key 一起送过去，所以查询串被吃掉也还能鉴权
    if (!(isBrowserRuntime() && isCrossOriginUrl(url))) {
      traceRequestToUi('GET', displayUrl, 0, transport);
      throw new Error(`模型列表连接失败（${transport}）。请检查 Base URL / API Key；也可手动填写模型名称后直接使用追踪/注册。原始错误: ${String(error?.message || error)}`);
    }
    transport = 'host-proxy-transparent';
    try {
      ({ response, responseText } = await fetchText(`/proxy/${host}/${version}/models?pageSize=1000`, fetchOptions()));
    } catch (proxyError) {
      traceRequestToUi('GET', displayUrl, 0, transport);
      throw new Error(`模型列表连接失败（${transport}）。请检查 Base URL / API Key；也可手动填写模型名称后直接使用追踪/注册。原始错误: ${String(proxyError?.message || proxyError)}`);
    }
  }
  traceRequestToUi('GET', displayUrl, response?.status, transport);
  if (!response.ok) {
    throw new Error(`模型列表请求失败 ${response.status}（${transport}）: ${sanitizeErrorText(responseText)}。可手动填写模型名称后直接使用追踪/注册。`);
  }
  let data;
  try {
    data = JSON.parse(responseText);
  } catch {
    throw new Error(`模型列表响应不是 JSON（${transport}）: ${sanitizeErrorText(responseText)}`);
  }
  const models = readGoogleModelIds(data);
  if (models.length === 0) throw new Error('API 有响应，但没有返回可用模型；可手动填写模型名称。');
  return [...new Set(models)].sort((a, b) => a.localeCompare(b));
}

export async function fetchModelList(settings) {
  if (isFollowHostFormat(settings?.apiFormat)) {
    // 跟随酒馆设定时模型来自主聊天，没有「拉取清单」这回事；知道就直接填进去，让人看清用的是哪个
    const { sourceLabel, model } = describeHostChatConnection();
    if (model) return [model];
    throw new Error(`「跟随酒馆设定」用的是酒馆主聊天的连接${sourceLabel ? `（${sourceLabel}）` : ''}，没有可拉取的模型清单。`);
  }
  if (normalizeApiFormat(settings?.apiFormat) === API_FORMATS.GEMINI_GENERATE_CONTENT) {
    return fetchGeminiGenerateContentModelList(settings);
  }
  const apiBase = getApiBase(settings);
  if (!apiBase) throw new Error('请先填写 API Base URL');
  let response;
  let responseText = '';
  const url = `${apiBase}/models`;
  assertSafeDirectApiBase(apiBase);
  const useHostProxy = shouldUseHostProxy(url);
  let transport = useHostProxy ? 'host-proxy' : 'direct';
  try {
    if (useHostProxy) {
      let proxyError = null;
      try {
        ({ response, responseText } = await requestHostProxyModelList(apiBase, settings));
      } catch (error) {
        proxyError = error;
        console.warn('[BS BioTracker] host proxy model list failed, trying direct', error);
      }
      if (proxyError || (!response.ok && shouldFallbackFromHostProxy(responseText, response.status))) {
        transport = proxyError ? 'direct-after-proxy-error' : `direct-after-proxy-${response.status}`;
        if (!proxyError && (response.status === 401 || response.status === 403)) {
          disableHostProxyForSession(response.status, responseText);
        }
        ({ response, responseText } = await fetchText(url, { method: 'GET', headers: getAuthHeaders(settings), timeoutMs: resolveModelListTimeoutMs(settings) }));
      }
    } else {
      ({ response, responseText } = await fetchText(url, { method: 'GET', headers: getAuthHeaders(settings), timeoutMs: resolveModelListTimeoutMs(settings) }));
    }
    traceRequestToUi('GET', url, response?.status, transport);
  } catch (error) {
    traceRequestToUi('GET', url, 0, transport);
    throw new Error(`模型列表连接失败（${transport}）。请检查 Base URL / API Key；也可手动填写模型名称后直接使用追踪/注册。原始错误: ${String(error?.message || error)}`);
  }
  if (!response.ok) {
    throw new Error(`模型列表请求失败 ${response.status}（${transport}）: ${sanitizeErrorText(responseText)}。如果此 API 不支持 /models，可手动填写模型名称。`);
  }
  let data;
  try {
    data = JSON.parse(responseText);
  } catch {
    throw new Error(`模型列表响应不是 JSON（${transport}）: ${sanitizeErrorText(responseText)}`);
  }
  if (data && typeof data === 'object' && data.data == null && data.models == null && data.response) {
    try {
      const nested = typeof data.response === 'string' ? JSON.parse(data.response) : data.response;
      if (nested && typeof nested === 'object') data = nested;
    } catch {}
  }
  const modelItems = Array.isArray(data?.data)
    ? data.data
    : (Array.isArray(data?.models) ? data.models : (Array.isArray(data) ? data : []));
  const models = modelItems
    .map((item) => (typeof item === 'string'
      ? item.trim()
      : String(item?.id || item?.name || item?.model || '').trim()))
    .filter(Boolean)
    .sort((a, b) => a.localeCompare(b));
  if (models.length === 0) throw new Error('API 有响应，但没有返回可用模型；可手动填写模型名称。');
  return models;
}

function isPromptEnabled(prompt, presetOverrides = {}) {
  if (!prompt || typeof prompt !== 'object') return false;
  if (Object.hasOwn(presetOverrides, prompt.identifier)) return !!presetOverrides[prompt.identifier];
  return prompt.enabled !== false;
}

function buildPresetMessagesFromPrompts(prompts, presetOverrides, baseSystemPrompt, payloadText, stCtx = null) {
  const orderedMessages = [];
  const inChatMessages = [];

  for (const prompt of Array.isArray(prompts) ? prompts : []) {
    if (!isPromptEnabled(prompt, presetOverrides)) continue;
    const content = sanitizeTransportString(resolveWithStMacros(prompt?.content || '', stCtx)).trim();
    if (!content || prompt?.marker) continue;
    const isInChat = Number(prompt?.injection_position) === 1;
    const promptRole = normalizeChatRole(prompt?.role, prompt?.system_prompt ? 'system' : 'system');
    const target = isInChat ? inChatMessages : orderedMessages;
    target.push({
      role: promptRole,
      content,
      _depth: Number.isFinite(Number(prompt?.injection_depth)) ? Number(prompt.injection_depth) : 0,
      _order: Number.isFinite(Number(prompt?.injection_order)) ? Number(prompt.injection_order) : 0,
    });
  }

  inChatMessages.sort((a, b) => (a._depth - b._depth) || (a._order - b._order));

  const merged = [{ role: 'system', content: baseSystemPrompt }];
  orderedMessages.forEach((message) => merged.push({ role: message.role, content: message.content }));
  inChatMessages.forEach((message) => merged.push({ role: message.role, content: message.content }));
  merged.push({ role: 'user', content: payloadText });
  return merged;
}

async function buildPresetEnvelope(settings, baseSystemPrompt, payloadText) {
  try {
    const resolved = await getResolvedPreset(settings);
    if (!resolved) return null;
    const stCtx = getSillyTavernContext();
    const { presetName, preset } = resolved;
    const overrides = settings?.trackerPromptToggleOverrides || {};
    const presetOverrides = overrides[presetName] || {};
    const prompts = Array.isArray(preset?.prompts) ? preset.prompts : [];
    const messages = buildPresetMessagesFromPrompts(prompts, presetOverrides, baseSystemPrompt, payloadText, stCtx);
    const sampling = buildPresetSamplingBodyFromPreset(preset);
    return { presetName, messages, sampling };
  } catch (error) {
    console.warn('[BS BioTracker] failed to build preset envelope', error);
    return null;
  }
}

// 原生工具调用走不通的「端点 + 格式 + 模型」（见 getModelSessionKey）：本次会话里直接走文本协议，不再每轮白费一个请求。
// 上游拒绝 tools 参数记在这个键上，所有流程都不再试；模型没在一次回复里发完调用
// 只说明需要多次调用的流程（追踪）走不通，键再加上流程
const nativeToolsDisabled = new Set();
export const __nativeToolsDisabledForTest = nativeToolsDisabled;

function getNativeToolsKey(sessionKey, flow = '') {
  return flow ? `${sessionKey}|${flow}` : sessionKey;
}

function isNativeToolsDisabled(sessionKey, flow) {
  return nativeToolsDisabled.has(getNativeToolsKey(sessionKey)) || nativeToolsDisabled.has(getNativeToolsKey(sessionKey, flow));
}

function rememberNativeToolsDisabled(key) {
  rememberInSession(nativeToolsDisabled, key);
}

/**
 * 依使用者选的回复格式（settings.replyFormat，见 normalizeReplyFormat）组请求：
 * - 原生聊天消息：正文写 JSON，不带额外参数。
 * - 格式化输出：附加 response_format.json_object；DeepSeek 系的追踪请求另注入输出结构指令。
 * - 工具调用：以下流程先试原生工具调用（见 native_tools.js），其余流程与退回的文本请求
 *   按选项名里退回的那种格式发（原生聊天消息或格式化输出）：
 *   - options.nativeTools=true：追踪。
 *   - options.nativeSubmitTool：备装、起始着衣，用一个提交工具交整份结果。
 */
/**
 * 「跟随酒馆设定」用的宿主生成通道。
 *
 * 这条路完全不碰插件自己填的网址与金钥：直接借酒馆主聊天正在用的来源、模型、代理与密钥，
 * 由酒馆自己组请求（文本补全与各类聊天补全都走它自己的实现）。用途有两个：
 * - API 格式选「跟随酒馆设定」：主连接就是酒馆的连接；
 * - 主连接彻底失败时的最后兜底（见 callOpenAICompatible 的 catch）。
 * 代价是没有工具调用、也不受插件的单次超时控制（酒馆的停止键仍然有效）。
 */
function getHostGenerationApi() {
  const ctx = getHostContext();
  if (!ctx) return null;
  const raw = typeof ctx.generateRaw === 'function' ? ctx.generateRaw : null;
  const quiet = typeof ctx.generateQuietPrompt === 'function' ? ctx.generateQuietPrompt : null;
  if (!raw && !quiet) return null;
  return { ctx, raw, quiet };
}

const HOST_SOURCE_LABELS = Object.freeze({
  openai: 'OpenAI',
  claude: 'Claude',
  makersuite: 'Google AI Studio',
  vertexai: 'Google Vertex AI',
  openrouter: 'OpenRouter',
  custom: '自定义（OpenAI 兼容）',
  deepseek: 'DeepSeek',
  xai: 'xAI',
  mistralai: 'Mistral',
  cohere: 'Cohere',
  perplexity: 'Perplexity',
  groq: 'Groq',
  siliconflow: 'SiliconFlow',
  electronhub: 'Electron Hub',
  nanogpt: 'NanoGPT',
  aimlapi: 'AIMLAPI',
  moonshot: 'Moonshot',
  fireworks: 'Fireworks',
  cometapi: 'CometAPI',
  ai21: 'AI21',
  azure_openai: 'Azure OpenAI',
  workers_ai: 'Cloudflare Workers AI',
  pollinations: 'Pollinations',
});

/** 酒馆主聊天现在的来源与模型（只用于说明与记录，不参与请求） */
export function describeHostChatConnection() {
  const chat = getHostChatCompletionSettings();
  if (!chat) return { source: '', sourceLabel: '', model: '' };
  const source = String(chat.chat_completion_source || '').trim().toLowerCase();
  // makersuite 的模型栏位叫 google_model，其余多半是 <source>_model
  const modelField = source === 'makersuite' ? 'google_model' : `${source}_model`;
  const model = String(chat[modelField] || chat.custom_model || '').trim();
  return { source, sourceLabel: HOST_SOURCE_LABELS[source] || source, model };
}

/** 宿主有没有可用的生成接口（没有就只能报错，不能假装兜底成功） */
export function canUseHostGeneration() {
  return Boolean(getHostGenerationApi());
}

/**
 * 自动兜底只认 generateRaw。
 * 旧版退回的 generateQuietPrompt 会把角色卡与聊天记录一起送上去，请求比主连接大得多，
 * 不能当成「主连接失败时」的默认退路；只有使用者自己把格式选成「跟随酒馆设定」时才走它。
 */
export function canUseHostFallback() {
  return Boolean(getHostGenerationApi()?.raw);
}

async function generateThroughHost({ systemPrompt, payloadText }) {
  const api = getHostGenerationApi();
  if (!api) {
    throw new Error('这个酒馆版本没有提供「跟随酒馆设定」所需的生成接口（generateRaw / generateQuietPrompt）。');
  }
  const prompt = `${payloadText}`;
  if (api.raw) {
    // generateRaw 只借连接，不套角色卡与世界书；系统提示词单独给，正文只放要分析的 JSON
    return await api.raw({ prompt, systemPrompt });
  }
  // 没有 generateRaw 的版本退回 quiet prompt：把系统提示词并进正文
  return await api.quiet({ quietPrompt: `${systemPrompt}\n\n${prompt}`, skipWIAN: true });
}

function readHostGenerationText(result) {
  if (typeof result === 'string') return result;
  if (result && typeof result === 'object') {
    return String(result.content ?? result.text ?? result.message ?? '');
  }
  return '';
}

/**
 * 借酒馆设定跑一次，并把回覆解析成 JSON。
 * retryOnBadJson 只给「API 格式选跟随酒馆」用：那是主连接，值得再要一次；
 * 最后兜底只跑一次，免得本来就连不上时又拖两轮。
 */
async function runHostGeneration({ systemPrompt, payloadText, retryOnBadJson = false, log = null }) {
  // 酒馆自己发的请求拿不到原始回包，日志只记得到送出的提示词与回来的正文
  const generate = async (phase, text) => {
    const sentAt = Date.now();
    const requestText = JSON.stringify({ systemPrompt, prompt: text });
    try {
      const reply = readHostGenerationText(await generateThroughHost({ systemPrompt, payloadText: text }));
      recordApiExchange(log, { phase, transport: 'host-generate', ok: true, status: 200, durationMs: Date.now() - sentAt, requestText, responseText: reply });
      return reply;
    } catch (error) {
      recordApiExchange(log, { phase, transport: 'host-generate', durationMs: Date.now() - sentAt, requestText, error: String(error?.message || error) });
      throw error;
    }
  };
  const first = await generate('跟随酒馆设定', payloadText);
  let parsed = extractJson(first);
  if (parsed && typeof parsed === 'object') return parsed;
  if (retryOnBadJson) {
    const retry = await generate('跟随酒馆设定（纠错重试）', `${payloadText}\n\n上一条回覆不是可解析的 JSON。请只输出一个 JSON 对象，不要任何说明文字。`);
    parsed = extractJson(retry);
    if (parsed && typeof parsed === 'object') return parsed;
    throw new Error(`模型没有返回可解析的 JSON（跟随酒馆设定）。原始回覆：${summarizeModelText(retry || first)}`);
  }
  throw new Error(`模型没有返回可解析的 JSON（跟随酒馆设定）。原始回覆：${summarizeModelText(first)}`);
}

let hostFallbackNotified = false;

/**
 * 最后兜底：主连接彻底失败时借酒馆设定再试一次；救不回来就返回 null，让调用方照原错误抛出。
 * 只在使用者明确打开这个开关、且宿主有 generateRaw 时才会走到这里。
 */
async function tryHostFallback({ settings, systemPrompt, payloadText, originalError, log = null }) {
  if (isFollowHostFormat(settings?.apiFormat)) return null;
  if (!isHostFallbackEnabled(settings)) return null;
  if (!canUseHostFallback()) return null;
  try {
    noteApiLogCall(log, '主连接失败，改用酒馆设定兜底');
    const result = await runHostGeneration({ systemPrompt, payloadText, log });
    console.warn('[BS BioTracker] 主连接失败，已改用酒馆设定完成这次请求', originalError);
    if (!hostFallbackNotified) {
      hostFallbackNotified = true;
      try {
        globalThis.toastr?.warning?.(
          '主连接的 API 请求失败，这次改用「跟随酒馆设定」完成；频繁出现请检查 API 配置。',
          '[BS BioTracker]',
        );
      } catch {}
    }
    return result;
  } catch (fallbackError) {
    console.warn('[BS BioTracker] 改用酒馆设定兜底也没成功', fallbackError);
    return null;
  }
}

// ---- 连线讯号（1.5.4）：机身右上角的讯号格照最近一次请求的结果显示 ----
export const CONNECTION_SIGNAL_EVENT = 'bs-biotracker-signal';
let connectionSignal = { state: 'unknown', at: 0, message: '' };
export function getConnectionSignal() {
  return connectionSignal;
}
function reportConnectionSignal(state, message = '') {
  connectionSignal = { state, at: Date.now(), message: String(message || '').slice(0, 160) };
  try { globalThis.dispatchEvent?.(new CustomEvent(CONNECTION_SIGNAL_EVENT, { detail: connectionSignal })); } catch { /* 测试环境没有 CustomEvent */ }
}

/** 所有请求都走这里：成功＝满格、失败＝一格；使用者自己取消的不算 */
export async function callOpenAICompatible(settings, payload, systemPrompt = DEFAULT_SYSTEM_PROMPT, options = {}) {
  // API 日志（1.6.2）：每次调用一笔，出错时错误带上编号，提示框可以直接打开
  const flow = String(options?.flow || (payload?.target_character ? 'registry' : 'tracker'));
  const log = startApiLogCall({
    flow,
    label: API_FLOW_LABELS[flow] || flow,
    model: isFollowHostFormat(settings?.apiFormat) ? '（跟随酒馆设定）' : String(settings?.model || '').trim(),
    format: String(settings?.apiFormat || ''),
    secrets: [settings?.apiKey],
  });
  try {
    const result = await callOpenAICompatibleCore(settings, payload, systemPrompt, options, log);
    finishApiLogCall(log);
    reportConnectionSignal('ok');
    return result;
  } catch (error) {
    finishApiLogCall(log, { error });
    tagErrorWithApiLog(error, log);
    if (error?.name !== 'AbortError') reportConnectionSignal('fail', error?.message || error);
    throw error;
  }
}

function buildAssistantTextMessage(data, replyText) {
  const rawMsg = data?.choices?.[0]?.message || {};
  const hasProviderState = Boolean(rawMsg._nativeProviderState);
  const hasReasoningContent = typeof rawMsg.reasoning_content === 'string' && Boolean(rawMsg.reasoning_content);
  const hasReasoningDetails = Array.isArray(rawMsg.reasoning_details) && rawMsg.reasoning_details.length > 0;
  if (!replyText && !hasProviderState && !hasReasoningContent && !hasReasoningDetails) return null;
  const message = {
    role: 'assistant',
    content: replyText || '',
  };
  if (hasReasoningContent) message.reasoning_content = rawMsg.reasoning_content;
  if (hasReasoningDetails) message.reasoning_details = rawMsg.reasoning_details;
  if (hasProviderState) {
    Object.defineProperty(message, '_nativeProviderState', {
      value: rawMsg._nativeProviderState,
      enumerable: false,
    });
  }
  return message;
}

function buildAssistantToolMessage(data, calls) {
  const rawMsg = data?.choices?.[0]?.message || {};
  const content = readReplyText(data);
  const message = {
    role: 'assistant',
    content: content || null,
    tool_calls: calls.map((call) => ({
      id: call.id,
      type: 'function',
      function: {
        name: call.name,
        arguments: call.rawArguments,
      },
      // 保留扩展字段（例如 Gemini OpenAI 兼容端点的 extra_content.google.thought_signature）
      ...(call.extra_content ? { extra_content: call.extra_content } : {}),
    })),
  };
  // 思考模型（DeepSeek / Kimi / OpenRouter 等）在同一多轮工具调用内要求把思考字段原样带回
  if (typeof rawMsg.reasoning_content === 'string' && rawMsg.reasoning_content) {
    message.reasoning_content = rawMsg.reasoning_content;
  }
  if (Array.isArray(rawMsg.reasoning_details) && rawMsg.reasoning_details.length) {
    message.reasoning_details = rawMsg.reasoning_details;
  }
  if (rawMsg._nativeProviderState) {
    Object.defineProperty(message, '_nativeProviderState', {
      value: rawMsg._nativeProviderState,
      enumerable: false,
    });
  }
  return message;
}

async function callOpenAICompatibleCore(settings, payload, systemPrompt = DEFAULT_SYSTEM_PROMPT, options = {}, log = null) {
  const apiBase = getApiBase(settings);
  const model = String(settings.model || '').trim();
  const stCtx = getSillyTavernContext();
  const resolvedPayload = await buildResolvedAsyncPayload(payload, stCtx, settings);
  const mainflowCopy = buildPayloadWithMainflowCopy(resolvedPayload, settings);
  const safePayload = sanitizeTransportValue(mainflowCopy.payload);
  const safeSystemPrompt = sanitizeTransportString(resolveWithStMacros(systemPrompt || DEFAULT_SYSTEM_PROMPT, stCtx));
  const baseMessages = [
    { role: 'system', content: safeSystemPrompt },
    { role: 'user', content: JSON.stringify(safePayload) },
  ];
  // 「跟随酒馆设定」不碰这里填的网址与模型，交给酒馆主聊天自己的连接
  const followHost = isFollowHostFormat(settings?.apiFormat);
  if (!followHost && (!apiBase || !model)) throw new Error('API URL 或模型名称尚未配置');

  const payloadText = JSON.stringify(safePayload);
  if (followHost) {
    // 主连接就是酒馆的连接：提示词结构与普通请求一致（系统提示词 + 要分析的 JSON），
    // 只是最后由酒馆自己发出去；解析失败时值得再要一次 JSON
    return await runHostGeneration({ systemPrompt: safeSystemPrompt, payloadText, retryOnBadJson: true, log });
  }
  // Never stage an internal payload in the active chat to resolve presets: hosts
  // and extensions may persist that synthetic message as visible chat content.
  const presetEnvelope = shouldApplyAsyncPreset(settings)
    ? await buildPresetEnvelope(settings, safeSystemPrompt, payloadText)
    : null;
  let effectiveMessages = presetEnvelope?.messages?.length ? presetEnvelope.messages : baseMessages;
  const stPresetSampling = presetEnvelope?.sampling || {};
  const effectivePresetName = presetEnvelope?.presetName || '';
  const replyFormat = normalizeReplyFormat(settings?.replyFormat, settings);
  // 格式化输出(v4兼容)：response_format.type = json_object（无 json_schema）。
  // DeepSeek 系额外注入输出结构指令——但只在追踪流程注入：registry/日记/着衣/备装/技能/
  // 繁育推演各自声明了不同的 JSON 结构，注入 tool_calls 指令会压过它们的 schema。
  // 本次会话里被渠道拒过的模型不再带 response_format（DeepSeek 的结构指令照样注入）
  const sessionKey = getModelSessionKey(apiBase, settings?.apiFormat, model);
  const useFormattedOutputV4 = shouldUseResponseFormat(settings) && !responseFormatRejected.has(sessionKey);
  const isTrackerFlow = !safePayload?.target_character;
  const injectV4Instruction = shouldInjectV4Instruction(settings, model) && isTrackerFlow;
  if (injectV4Instruction && effectiveMessages[0]?.role === 'system') {
    effectiveMessages = [
      { role: 'system', content: `${effectiveMessages[0].content}\n\n${buildFormattedOutputV4Instruction()}` },
      ...effectiveMessages.slice(1),
    ];
  }
  const body = stripTemperatureField(settings, {
    model,
    ...resolveBaseTemperatureField(settings, 0.2),
    ...stPresetSampling,
    ...resolveManualTemperatureField(settings),
    ...resolveReasoningEffortField(settings),
    messages: effectiveMessages,
    ...(useFormattedOutputV4 ? { response_format: { type: 'json_object' } } : {}),
  });
  const flow = String(options?.flow || (safePayload?.target_character ? 'registry' : 'tracker'));
  const debugSource = `${safePayload?.target_character ? 'registry' : 'tracker'}${mainflowCopy.hasMainflowCopy ? '-mainflow-copy' : (safePayload?.resolved_worldbook_prompt ? '-mainflow-worldinfo' : '')}${useFormattedOutputV4 ? '' : '-no-response-format'}${injectV4Instruction ? '-v4-instruction' : ''}`;
  const recordTextRequestDebug = () => recordEffectiveRequestDebug(debugSource, effectivePresetName, stPresetSampling, effectiveMessages, body);

  // 先试原生工具调用：工具定义放进 tools 参数（追踪的工具定义因此不再在用户消息里重复一份），
  // 系统提示词末尾说明本次改用工具调用。上游不认或模型没用工具时退回上面这份文本协议请求。
  // 四种 API 格式都适用：请求体一律先组成 OpenAI 格式，直连时由 buildDirectPayload 翻成各家格式，
  // TauriTavern 的格式感知代理则交给后端翻译。
  // Gemini 原生格式走酒馆后端时，ST 只把正文放进 choices（functionCall 留在 responseContent 里），
  // 原生工具调用读不回来；直接用文本协议，省掉每轮白跑的那一次
  const nativeToolsUnavailable = normalizeApiFormat(settings?.apiFormat) === API_FORMATS.GEMINI_GENERATE_CONTENT
    && hostServesMakersuite()
    && !isMakersuiteDisabled();
  const nativePlan = usesNativeToolCalls(replyFormat) && !nativeToolsUnavailable && !isNativeToolsDisabled(sessionKey, flow)
    ? resolveNativeToolPlan(options, safePayload)
    : null;
  let nativeBody = null;
  if (nativePlan) {
    const nativePayload = { ...safePayload };
    for (const key of nativePlan.omitPayloadKeys) delete nativePayload[key];
    const nativeSystemPrompt = `${safeSystemPrompt}\n\n${nativePlan.instruction}`;
    const nativePayloadText = JSON.stringify(nativePayload);
    const nativeEnvelope = shouldApplyAsyncPreset(settings)
      ? await buildPresetEnvelope(settings, nativeSystemPrompt, nativePayloadText)
      : null;
    const nativeMessages = nativeEnvelope?.messages?.length
      ? nativeEnvelope.messages
      : [{ role: 'system', content: nativeSystemPrompt }, { role: 'user', content: nativePayloadText }];
    const nativeSampling = nativeEnvelope?.sampling || {};
    nativeBody = stripTemperatureField(settings, {
      model,
      ...resolveBaseTemperatureField(settings, 0.2),
      ...nativeSampling,
      ...resolveManualTemperatureField(settings),
      ...resolveReasoningEffortField(settings),
      messages: nativeMessages,
      tools: nativePlan.tools,
    });
    recordEffectiveRequestDebug(`${debugSource}-native-tools`, nativeEnvelope?.presetName || '', nativeSampling, nativeMessages, nativeBody);
  } else {
    recordTextRequestDebug();
  }
  const callLabel = safePayload?.target_character ? '注册请求' : '追踪请求';
  // 文本请求收到 tool_calls 时的读法：与原生工具同一套（追踪、备装、着衣才有），本会话停用原生工具后照样认得
  const toolCallPlan = nativePlan || (nativeToolsUnavailable ? null : resolveNativeToolPlan(options, safePayload));
  const readToolCallsFromTextReply = (data) => {
    if (!toolCallPlan || extractReplyJson(data).text.trim()) return null;
    const read = toolCallPlan.read(data);
    // 文本请求本来就没给工具，没有「调用一个就停下等结果」的问题：没交检查清单也收下
    const result = read?.result || (read?.incomplete ? { tool_calls: read.toolCalls } : null);
    if (result) noteApiLogCall(log, `文本请求的正文是空的，答案在 tool_calls 里：已照工具调用读回（${Array.isArray(result.tool_calls) ? result.tool_calls.length : 1} 个）`);
    return result;
  };

  // 整轮总时限：一个信号统管全部重试与子请求，到点后中止在飞的 fetch 并停止重试，
  // 让手动按钮无论后端多离谱都能在有限时间内解禁。单次超时为 0 时它是唯一的终点保障。
  const deadlineMs = resolveOverallDeadlineMs(settings);
  const overallController = typeof AbortController === 'function' ? new AbortController() : null;
  let overallTimer = null;
  if (overallController && deadlineMs > 0) {
    overallTimer = setTimeout(() => {
      try {
        overallController.abort();
      } catch {}
    }, deadlineMs);
  }
  const requestEntry = overallController
    ? { id: ++apiRequestSeq, flow, label: API_FLOW_LABELS[flow] || callLabel, startedAt: Date.now(), controller: overallController, userAborted: false }
    : null;
  if (requestEntry) activeApiRequests.set(requestEntry.id, requestEntry);
  const runContext = {
    log,
    phase: '',
    signal: overallController?.signal || null,
    deadlineMs,
    // opencode 会话 ID 按 flow×卡×聊天推导：同 flow 同卡同聊天多轮复用同一会话，
    // prompt 前缀缓存不被其他 flow/卡/聊天冲掉；纠错子请求同轮沿用同一会话
    sessionId: buildOpenCodeSessionId(apiBase, safePayload, options?.flow),
  };

  // 这次调用放弃原生工具调用的原因：rejected（首轮带 tools 的请求被 400／422 拒绝）或
  // multiturn_rejected（多轮工具消息被 400／422 拒绝）。
  // 放弃后这次调用不再试 tools；只有改发的文本请求成功了，才把这个模型记到整个会话——文本请求也被拒，
  // 说明 400 另有原因（账号区域限制、参数错误……），不能因此把这个模型永久降成文本模式。
  // 单步参数错、连续未调工具或达步数上限只退回本次（nativeExhaustedThisCall），不记入整场会话，
  // 也避免全局重试时把 8 步多轮循环整套重跑。
  let nativeFallback = '';
  let nativeExhaustedThisCall = false;
  try {
    return await withGlobalApiRetries(async (globalAttempt) => {
      if (nativeBody && !nativeFallback && !nativeExhaustedThisCall && !isNativeToolsDisabled(sessionKey, flow)) {
        if (nativePlan.multiTurn) {
          const maxTurns = Math.max(1, Number(nativePlan.maxTurns) || MAX_NATIVE_TOOL_TURNS);
          const turnMessages = [...nativeBody.messages];
          const accumulatedToolCalls = [];
          const toolSession = nativePlan.createSession?.() || null;
          const pendingFailures = [];
          let consecutiveNoToolTurns = 0;
          let prevTurnHadInvalidArgs = false;

          for (let turn = 1; turn <= maxTurns; turn += 1) {
            if (runContext.signal?.aborted) throw createApiDeadlineError(deadlineMs);
            runContext.phase = turn === 1
              ? `原生工具（第 ${globalAttempt + 1} 轮）`
              : `原生工具（第 ${globalAttempt + 1} 轮·步骤 ${turn}）`;
            const turnBody = turn === 1 ? nativeBody : { ...nativeBody, messages: turnMessages };
            let nativeData = null;
            try {
              nativeData = await requestChatCompletion(apiBase, settings, turnBody, runContext);
            } catch (error) {
              if (!isNativeToolRejection(error)) throw error;
              // 上一步若出现过参数解析失败，紧接着的 400 可能是网关对畸形工具调用的严格校验，只退回本次、不整场停用
              if (turn === 1) nativeFallback = 'rejected';
              else if (!prevTurnHadInvalidArgs) nativeFallback = 'multiturn_rejected';
              else nativeExhaustedThisCall = true;
              noteApiLogCall(
                log,
                turn === 1
                  ? `带工具调用的请求被上游拒绝（HTTP ${error?.status}），改用文本 JSON`
                  : `多轮工具调用第 ${turn} 步被上游拒绝（HTTP ${error?.status}），改用文本 JSON`,
              );
              console.warn(`[BS BioTracker] 原生工具请求第 ${turn} 步被上游拒绝，这次改用文本 JSON`, error);
              break;
            }

            const calls = collectNativeToolCalls(nativeData, turn);
            if (calls) {
              consecutiveNoToolTurns = 0;
              const step = processTrackerToolTurn(calls, toolSession, accumulatedToolCalls, {
                isPenultimateTurn: turn === maxTurns - 1,
                pendingFailures,
                turn,
              });
              prevTurnHadInvalidArgs = step.hasInvalidArgs;
              if (step.finished) {
                const finalResult = {
                  tool_calls: accumulatedToolCalls,
                  character_checks: step.characterChecks,
                };
                if (typeof toolSession?.commit === 'function') {
                  attachNativeToolSession(finalResult, toolSession);
                }
                return finalResult;
              }
              if (turn >= maxTurns) {
                nativeExhaustedThisCall = true;
                noteApiLogCall(
                  log,
                  `多轮工具调用达到上限（${maxTurns} 步）仍未调用 ${CHARACTER_CHECKS_TOOL_NAME} 完成更新，改用文本 JSON`,
                );
                console.warn(`[BS BioTracker] 多轮工具调用达到上限（${maxTurns} 步）仍未完成，这次改用文本 JSON`);
                break;
              }
              if (step.hasInvalidArgs) {
                noteApiLogCall(log, `原生工具第 ${turn} 步有参数解析失败，已将错误回传给模型进入下一步修正`);
              } else if (step.hasFailedAction) {
                noteApiLogCall(log, `原生工具第 ${turn} 步有工具执行未生效，已将回执返给模型进入下一步确认或修正`);
              } else if (step.hasValidationError) {
                noteApiLogCall(log, `原生工具第 ${turn} 步完成条件未满足，已提示模型修正后继续`);
              } else {
                noteApiLogCall(log, `原生工具第 ${turn} 步执行 ${calls.length} 个调用，继续等待模型完成更新`);
              }
              turnMessages.push(buildAssistantToolMessage(nativeData, calls));
              for (const toolResult of step.toolResults) {
                turnMessages.push({
                  role: 'tool',
                  tool_call_id: toolResult.id,
                  content: toolResult.content,
                });
              }
              continue;
            }

            // 模型本步没用工具：还没提交过工具时若正文直接给了合法追踪 JSON，直接采用
            if (accumulatedToolCalls.length === 0) {
              const nativeContent = extractReplyJson(nativeData).parsed;
              if (nativePlan.acceptsContent(nativeContent)) return nativeContent;
            }
            consecutiveNoToolTurns += 1;
            if (turn >= maxTurns || consecutiveNoToolTurns >= 2) {
              nativeExhaustedThisCall = true;
              noteApiLogCall(
                log,
                turn >= maxTurns
                  ? `多轮工具调用达到上限（${maxTurns} 步）且未调用完成工具，改用文本 JSON`
                  : '模型连续未调用工具，正文里也没有可用的 JSON，改用文本 JSON',
              );
              break;
            }
            const replyText = readReplyText(nativeData);
            noteApiLogCall(log, `原生工具第 ${turn} 步未调用工具，提醒模型继续调用工具或调用 ${CHARACTER_CHECKS_TOOL_NAME} 完成`);
            const assistantMsg = buildAssistantTextMessage(nativeData, replyText);
            if (assistantMsg) turnMessages.push(assistantMsg);
            turnMessages.push({ role: 'user', content: buildNativeToolTurnNudge() });
          }
        } else {
          let nativeData = null;
          runContext.phase = `原生工具（第 ${globalAttempt + 1} 轮）`;
          try {
            nativeData = await requestChatCompletion(apiBase, settings, nativeBody, runContext);
          } catch (error) {
            if (!isNativeToolRejection(error)) throw error;
            nativeFallback = 'rejected';
            noteApiLogCall(log, `带工具调用的请求被上游拒绝（HTTP ${error?.status}），改用文本 JSON`);
            console.warn('[BS BioTracker] 带工具调用的请求被上游拒绝，这次改用文本 JSON', error);
          }
          if (nativeData) {
            const native = nativePlan.read(nativeData);
            if (native?.result) return native.result;
            const nativeContent = extractReplyJson(nativeData).parsed;
            if (nativePlan.acceptsContent(nativeContent)) return nativeContent;
            noteApiLogCall(log, '模型没用工具，正文里也没有可用的 JSON，改用文本 JSON');
          }
        }
        recordTextRequestDebug();
      }
      runContext.phase = `文本 JSON（第 ${globalAttempt + 1} 轮）`;
      const data = await requestChatCompletion(apiBase, settings, body, runContext);
      if (nativeFallback && !isNativeToolsDisabled(sessionKey, flow)) {
        rememberNativeToolsDisabled(nativeFallback === 'rejected' ? getNativeToolsKey(sessionKey) : getNativeToolsKey(sessionKey, flow));
        const reason = nativeFallback === 'rejected' ? '上游不接受工具调用参数' : '上游不接受多轮工具调用消息';
        console.warn(`[BS BioTracker] ${reason}，本次会话里 ${model} 改用文本 JSON`);
      }
      const first = extractReplyJson(data);
      const content = first.text;
      let parsed = first.parsed;
      if (parsed && typeof parsed === 'object') return parsed;
      // 文本请求没带 tools，回包却是 tool_calls（finish_reason: tool_calls、正文空）：
      // 有些中转会把模型写出的调用格式转成结构化的 tool_calls，答案其实都在里面，照原生工具的读法收回来
      const rescuedFirst = readToolCallsFromTextReply(data);
      if (rescuedFirst) return rescuedFirst;

      // 同一轮全局尝试内：先做一次「请只输出 JSON」纠错请求
      const retryBody = stripTemperatureField(settings, {
        model,
        ...resolveBaseTemperatureField(settings, 0.1),
        ...stPresetSampling,
        ...resolveManualTemperatureField(settings),
        ...resolveReasoningEffortField(settings),
        messages: [
          ...effectiveMessages,
          { role: 'assistant', content: String(content || '') },
          { role: 'user', content: buildJsonRetryInstruction() },
        ],
        ...(useFormattedOutputV4 ? { response_format: { type: 'json_object' } } : {}),
      });
      runContext.phase = `纠错重试（第 ${globalAttempt + 1} 轮）`;
      const retryData = await requestChatCompletion(apiBase, settings, retryBody, runContext);
      const retry = extractReplyJson(retryData);
      const retryContent = retry.text;
      parsed = retry.parsed;
      if (parsed && typeof parsed === 'object') return parsed;
      const rescuedRetry = readToolCallsFromTextReply(retryData);
      if (rescuedRetry) return rescuedRetry;

      // 两次都空：写出为什么空（额度、审查、上游空壳…），而不是只说「返回为空」
      const emptyDiagnosis = !String(retryContent || '').trim() && !String(content || '').trim()
        ? describeEmptyReply(retryData || data)
        : '';
      throw new Error(
        `模型没有返回可解析的 JSON（全局尝试 ${globalAttempt + 1}/${GLOBAL_API_MAX_RETRIES + 1}）。${emptyDiagnosis || `原始回覆：${summarizeModelText(retryContent || content)}`}`,
      );
    }, { label: callLabel, overallSignal: overallController?.signal || null, deadlineMs });
  } catch (error) {
    // 使用者按下终止时，底层会以「总时限」的形式中断；这里改回正确的原因
    if (requestEntry?.userAborted) throw createApiUserAbortError(requestEntry.label);
    if (runContext.signal?.aborted) throw error;
    // 逾时与总时限直接照原错误抛出，不换道：使用者已经设了上限，兜底那条路不受它控制，
    // 换过去就成了「设了上限却还能无限等」，还可能撞上看门狗被判死后又开新一轮
    if (isApiTimeoutError(error) || isApiDeadlineError(error)) throw error;
    // 最后兜底（默认关，需要使用者自己打开）：主连接彻底失败（连不上、401、被拦、一直不回 JSON…）时，
    // 借酒馆自己在用的连接与模型再跑一次文本协议，救得回来就用它的结果
    const rescued = await tryHostFallback({
      settings,
      systemPrompt: safeSystemPrompt,
      payloadText,
      originalError: error,
      log,
    });
    if (rescued) return rescued;
    throw error;
  } finally {
    if (overallTimer) clearTimeout(overallTimer);
    if (requestEntry) activeApiRequests.delete(requestEntry.id);
  }
}
