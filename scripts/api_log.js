// API 日志（1.6.2）：最近几次 API 调用的原始请求与回应，只放在记忆体里，不写进存档。
// 一次调用（追踪一层、注册一次……）是一笔，底下是这次调用实际发出的每个请求：
// 原生工具、文本 JSON、「请只输出 JSON」纠错、全局重试、换道后的再送，各记一次。
// 出错时错误物件带上 bsApiLogId，提示框据此直接打开那一笔。

export const API_LOG_MAX_CALLS = 20;
/** 单份请求或回应超过这么长就截断（字元）：整段对话进请求时动辄几十万字，留头尾够看出问题 */
export const API_LOG_MAX_TEXT = 200000;
/** 一笔最多记几个请求：重试四轮、每轮三四个请求就到顶了 */
const MAX_EXCHANGES_PER_CALL = 24;

const calls = [];
const listeners = new Set();
let seq = 0;

function notify() {
  for (const listener of listeners) {
    try {
      listener();
    } catch {}
  }
}

export function subscribeApiLog(listener) {
  if (typeof listener !== 'function') return () => {};
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** 超长文字留头尾，中间写明截掉多少 */
export function truncateLogText(text, limit = API_LOG_MAX_TEXT) {
  const value = String(text ?? '');
  if (value.length <= limit) return value;
  const head = Math.floor(limit * 0.6);
  const tail = limit - head;
  return `${value.slice(0, head)}\n\n…（中间截掉 ${value.length - limit} 字）…\n\n${value.slice(value.length - tail)}`;
}

/**
 * 把 key 一类的秘密换成 ***：酒馆后端代发 Google AI Studio 时 key 在请求体的 proxy_password 里，
 * 有些中转也会把 key 回显在错误讯息里。太短的值不换，免得把正文里的常见字串误伤。
 */
export function redactLogSecrets(text, secrets = []) {
  let value = String(text ?? '');
  for (const secret of secrets) {
    const raw = String(secret || '').trim();
    if (raw.length < 6) continue;
    value = value.split(raw).join('***');
  }
  return value.replace(/("proxy_password"\s*:\s*")[^"]*(")/g, '$1***$2');
}

/** 开一笔调用；回传的物件交给 recordApiExchange／noteApiLogCall／finishApiLogCall */
export function startApiLogCall({ flow = '', label = '', model = '', format = '', secrets = [] } = {}) {
  const call = {
    id: ++seq,
    startedAt: Date.now(),
    endedAt: 0,
    flow: String(flow || ''),
    label: String(label || ''),
    model: String(model || ''),
    format: String(format || ''),
    status: 'pending',
    error: '',
    notes: [],
    exchanges: [],
  };
  // 秘密不放进笔里（汇出、复制都碰不到），只挂在不可列举的栏位上给记录时用
  Object.defineProperty(call, 'secrets', { value: secrets.filter(Boolean), enumerable: false });
  calls.unshift(call);
  if (calls.length > API_LOG_MAX_CALLS) calls.length = API_LOG_MAX_CALLS;
  notify();
  return call;
}

/** 记一个实际发出的请求；call 为空（没开日志）时什么都不做 */
export function recordApiExchange(call, exchange = {}) {
  if (!call) return null;
  if (call.exchanges.length >= MAX_EXCHANGES_PER_CALL) call.exchanges.shift();
  const clean = (text) => truncateLogText(redactLogSecrets(text, call.secrets));
  const entry = {
    at: Date.now(),
    phase: String(exchange.phase || ''),
    attempt: String(exchange.attempt || ''),
    transport: String(exchange.transport || ''),
    url: redactLogSecrets(exchange.url || '', call.secrets),
    status: Number.isFinite(Number(exchange.status)) ? Number(exchange.status) : 0,
    ok: Boolean(exchange.ok),
    durationMs: Math.max(0, Number(exchange.durationMs) || 0),
    requestText: clean(exchange.requestText),
    responseText: clean(exchange.responseText),
    error: clean(exchange.error),
    // 先经代理／酒馆后端失败、才改走这一条时，前一跳的回答（不是这次请求本身的错误）
    previousHop: clean(exchange.previousHop),
  };
  call.exchanges.push(entry);
  notify();
  return entry;
}

/** 给这笔加一句说明（改用文本协议、从 tool_calls 读回……） */
export function noteApiLogCall(call, note) {
  if (!call || !note) return;
  call.notes.push(String(note));
  notify();
}

export function finishApiLogCall(call, { error = null } = {}) {
  if (!call) return;
  call.endedAt = Date.now();
  call.status = error ? 'error' : 'ok';
  call.error = error ? redactLogSecrets(String(error?.message || error), call.secrets) : '';
  notify();
}

/** 错误物件挂上日志编号（已经挂了就不覆盖：内层的那一笔才是真正出错的地方） */
export function tagErrorWithApiLog(error, call) {
  if (!call || !error || typeof error !== 'object') return error;
  if (!error.bsApiLogId) {
    try {
      error.bsApiLogId = call.id;
    } catch {}
  }
  return error;
}

export function getApiLogCalls() {
  return calls.slice();
}

export function getApiLogCall(id) {
  return calls.find((call) => call.id === Number(id)) || null;
}

export function clearApiLog() {
  calls.length = 0;
  notify();
}

/** 汇出用的 JSON：给作者查问题时整份丢过去 */
export function buildApiLogExport(selected = calls, meta = {}) {
  return JSON.stringify({
    exportedAt: new Date().toISOString(),
    ...meta,
    calls: selected,
  }, null, 2);
}

// ---- 给玩家看的说法 ----

/** 走哪条路：程式里的代号换成中文 */
export function describeTransport(transport) {
  const raw = String(transport || '');
  if (!raw) return '';
  const [main, ...rest] = raw.split('+');
  const after = (status, from) => (status === 'error' ? `${from}连不上，改` : `${from}回 HTTP ${status}，改`);
  let text;
  let match;
  if (main === 'direct') text = '直连上游';
  else if (main === 'host-proxy') text = '经酒馆代理';
  else if (main === 'host-proxy-formatted') text = '经酒馆代理（由酒馆转换格式）';
  else if (main === 'host-proxy-transparent') text = '经酒馆 /proxy/ 透传';
  else if (main === 'host-makersuite') text = '酒馆后端代发（Google AI Studio）';
  else if (main === 'host-generate') text = '酒馆自己发送（跟随酒馆设定）';
  else if ((match = /^direct-after-proxy-(\w+)$/.exec(main))) text = `${after(match[1], '酒馆代理')}直连上游`;
  else if ((match = /^native-after-makersuite-(\w+)$/.exec(main))) text = `${after(match[1], '酒馆后端代发')}浏览器直连`;
  else text = main;
  if (rest.includes('host-proxy')) text += '，直连不通再经 /proxy/ 透传';
  return text;
}

/** 同一次请求被上游拒绝后的改送：primary 是第一次，不另外写 */
const ATTEMPT_LABELS = Object.freeze({
  primary: '',
  without_response_format: '拿掉格式化输出再送一次',
  without_response_format_and_extras: '再拿掉采样参数送一次',
  minimal: '只留模型与消息送一次',
});

export function describeAttempt(attempt) {
  const raw = String(attempt || '');
  return raw in ATTEMPT_LABELS ? ATTEMPT_LABELS[raw] : raw;
}

function parseJson(text) {
  const value = String(text || '').trim();
  if (!value || !/^[{[]/.test(value)) return null;
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}

/** 上游在错误回应里说了什么：各家放的位置不同（error.message、error 字串、message、detail） */
export function readUpstreamMessage(text) {
  const data = parseJson(text);
  if (data && typeof data === 'object') {
    const error = data.error;
    const message = (error && typeof error === 'object' ? (error.message || error.msg) : error)
      || data.message || data.detail || data.msg;
    if (message) return String(typeof message === 'string' ? message : JSON.stringify(message)).trim();
  }
  const plain = String(text || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  return plain.slice(0, 300);
}

/** 回应成功（2xx）却用不了的时候，正文长什么样 */
function describeOkReply(text) {
  const data = parseJson(text);
  const choice = data?.choices?.[0];
  if (!choice) return null;
  const message = choice.message || {};
  const content = typeof message.content === 'string' ? message.content : '';
  const finish = String(choice.finish_reason || '').toLowerCase();
  if (['length', 'max_tokens', 'max_output_tokens'].includes(finish)) {
    return { title: '输出额度用光，回覆被截断', hint: '在渠道或模型设定里调高最大输出，或降低推理强度、换不思考的模型。' };
  }
  if (['content_filter', 'safety', 'prohibited_content'].includes(finish)) {
    return { title: '被渠道的内容审查挡下', hint: '追踪读的是角色扮演原文：换渠道，或在渠道端调整审查设定。' };
  }
  if (!content.trim()) {
    return { title: '模型回了空的正文', hint: '常见于反代撑不住长请求或思考把输出额度用完。可以在「预设」页把「Tracker 专用预设」改成「裸请求（不套用预设）」，或换一个模型。' };
  }
  return { title: '模型回了文字，但不是可用的 JSON', hint: '在原始回应里看它写了什么。常见原因是预设或角色卡的规则压过了追踪指令：试试「裸请求（不套用预设）」或换一个模型。' };
}

/**
 * 这一笔的白话诊断：{ title, hint, upstream }。成功的调用回传 null。
 * 看的是最后一个请求（决定成败的那一个）；前一跳代理的失败不算，那只是改道前的一站。
 */
export function diagnoseApiCall(call) {
  if (!call || call.status !== 'error') return null;
  const error = String(call.error || '');
  const last = call.exchanges[call.exchanges.length - 1] || null;
  if (/终止|abort/i.test(error) && !last?.status) return { title: '请求被终止', hint: '是你按了终止，或整轮总时限到了。', upstream: '' };
  if (/超时|timeout|总时限|deadline/i.test(error)) {
    return { title: '请求超时', hint: '上游太久没回。可以在系统页调高「请求超时」，或换一个快一点的模型、渠道。', upstream: '' };
  }
  if (!last) return { title: '还没发出请求就失败了', hint: '多半是 API 网址或模型名称没填。错误讯息见上。', upstream: '' };
  const status = Number(last.status) || 0;
  if (!status) {
    return { title: '连不上 API', hint: '检查 API 网址是否正确、网路是否通；浏览器直连常被 CORS 挡下，可以改用酒馆代理或换一个开着 CORS 的中转。', upstream: readUpstreamMessage(last.error) };
  }
  const upstream = readUpstreamMessage(last.responseText || last.error);
  const text = upstream.toLowerCase();
  if (status >= 200 && status < 300) {
    const reply = describeOkReply(last.responseText);
    return reply ? { ...reply, upstream: '' } : { title: '请求成功但结果用不了', hint: '在原始回应里看它写了什么。', upstream: '' };
  }
  if (/model/.test(text) && /(not exist|not found|does not exist|supported .*model|invalid model|no such model|unknown model|not available|you passed)/.test(text)) {
    return { title: '模型名称不对：上游不认得这个模型', hint: '到系统页按「连接并拉取模型」，从清单里选一个。', upstream };
  }
  if (status === 401 || /(api key|apikey|api_key|unauthorized|authentication|invalid.*token|incorrect.*key)/.test(text)) {
    return { title: 'API Key 无效或没有权限', hint: '检查系统页的 API Key 有没有填错、是否过期，以及这个渠道的方案能不能用这个模型。', upstream };
  }
  if (status === 402 || /(insufficient|balance|quota|余额|额度|billing|credit)/.test(text)) {
    return { title: '额度或余额不足', hint: '到渠道那边充值或换一个有额度的 Key。', upstream };
  }
  if (status === 429 || /rate limit|too many requests/.test(text)) {
    return { title: '请求太频繁，被限流', hint: '等一下再试，或在追踪页把「每几条回复追踪一次」调大。', upstream };
  }
  if (/(content.?filter|safety|prohibited|sensitive|moderation|审查|违规)/.test(text)) {
    return { title: '被渠道的内容审查挡下', hint: '追踪读的是角色扮演原文：换渠道，或在渠道端调整审查设定。', upstream };
  }
  if (status === 403) {
    return { title: '上游拒绝了这个请求（403）', hint: '常见是 Key 没有这个模型的权限、来源 IP 被挡，或中转挂了浏览器指纹拦截。', upstream };
  }
  if (status === 404) {
    return { title: '找不到这个端点（404）', hint: '检查 API 网址与 API 格式：网址多半少了或多了一段路径（例如 /v1）。', upstream };
  }
  if (status === 400 || status === 422) {
    return { title: '上游不接受这个请求的参数', hint: '看下面上游的说法。常见是模型不支援某个参数（温度、格式化输出、工具）；换个模型或把回覆格式改成文本试试。', upstream };
  }
  if (status >= 500) {
    return { title: `上游服务出错（${status}）`, hint: '是渠道那边的问题，稍后再试或换一个渠道。', upstream };
  }
  return { title: `请求失败（HTTP ${status}）`, hint: '看下面上游的说法与原始回应。', upstream };
}
