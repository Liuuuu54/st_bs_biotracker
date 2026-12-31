import {
  CHARACTER_CHECKS_TOOL, CHARACTER_CHECKS_TOOL_NAME, STARTING_OUTFIT_TOOL_NAME, WARDROBE_PREP_TOOL_NAME, buildNativeToolInstruction,
  buildStartingOutfitSubmitTool, buildSubmitToolInstruction, buildWardrobePrepSubmitTool,
} from './prompts/tool_definitions.js';
export { CHARACTER_CHECKS_TOOL_NAME, STARTING_OUTFIT_TOOL_NAME, WARDROBE_PREP_TOOL_NAME, buildNativeToolInstruction, buildStartingOutfitSubmitTool, buildWardrobePrepSubmitTool };
// 原生工具调用：工具定义放进请求的 tools 参数，模型直接回 tool_calls，不再靠正文里的一段 JSON。
// 各家对 response_format 的支持参差（原版 SillyTavern 的自定义来源甚至不转发它），
// tools 却是 SillyTavern、TauriTavern 与主流中转都会原样转发的参数。
// - 追踪：每个动作一个工具，另加提交检查清单的工具。
// - 备装、起始着衣：一个提交工具交整份结果，参数沿用追踪工具的衣物定义。
// 四种 API 格式都启用（直连时由 api.js 翻成各家的工具格式）；上游不认 tools、模型没用工具、
// 或调用没发完时，由 api.js 退回原本的文本 JSON 协议，所以任何渠道都不会比以前差。

/** 追踪工具定义（name / description / input_schema）转成 OpenAI 的 tools 参数，末尾加上检查清单工具 */
export function buildNativeTrackerTools(toolDefinitions) {
  const tools = (Array.isArray(toolDefinitions) ? toolDefinitions : [])
    .filter((tool) => tool && typeof tool.name === 'string' && tool.name.trim())
    .map((tool) => ({
      type: 'function',
      function: {
        name: tool.name.trim(),
        description: String(tool.description || ''),
        parameters: tool.input_schema && typeof tool.input_schema === 'object'
          ? tool.input_schema
          : { type: 'object', properties: {} },
      },
    }));
  return tools.length ? [...tools, CHARACTER_CHECKS_TOOL] : [];
}

/** 参数可能是 JSON 字符串或对象；解析不了就原样留下，由各流程的方案决定怎么处理（追踪整批退回、提交工具当作没交） */
function parseToolArguments(raw) {
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) return raw;
  if (typeof raw !== 'string' || !raw.trim()) return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : raw;
  } catch {
    return raw;
  }
}

/** 回包里的具名工具调用 [{ name, args }]（args 已尝试解析）；一个都没有时回传 null */
function collectToolCalls(data) {
  const message = data?.choices?.[0]?.message;
  if (!message || typeof message !== 'object') return null;
  const rawCalls = Array.isArray(message.tool_calls) && message.tool_calls.length
    ? message.tool_calls
    : (message.function_call ? [{ function: message.function_call }] : []);
  const calls = [];
  for (const call of rawCalls) {
    const fn = call?.function && typeof call.function === 'object' ? call.function : call;
    const name = String(fn?.name || '').trim();
    if (name) calls.push({ name, args: parseToolArguments(fn?.arguments) });
  }
  return calls.length ? calls : null;
}

/** 检查清单的内容；旧名 character_checks 也收 */
const readChecksList = (args) => (args && typeof args === 'object' ? (args.checks ?? args.character_checks) : null);

/** 工具调用转成追踪器原本的 { tool_calls, character_checks } */
function toTrackerResult(calls) {
  const toolCalls = [];
  const checks = [];
  let checksReported = false;
  for (const { name, args } of calls) {
    if (name === CHARACTER_CHECKS_TOOL_NAME) {
      checksReported = true;
      const list = readChecksList(args);
      if (Array.isArray(list)) checks.push(...list);
      continue;
    }
    toolCalls.push({ name, arguments: args });
  }
  const result = { tool_calls: toolCalls };
  // 调用了检查清单工具就带上 character_checks（参数坏了是空清单）：api.js 以它判断本轮的调用已经发完
  if (checksReported) result.character_checks = checks;
  return result;
}

/**
 * 读回包里的原生工具调用，转成追踪器原本的 { tool_calls, character_checks }。
 * 没有任何具名工具调用时回传 null，由调用方改看正文或退回文本协议。
 */
export function readNativeToolCalls(data) {
  const calls = collectToolCalls(data);
  return calls ? toTrackerResult(calls) : null;
}

// 模型有时把原生检查工具写进正文 JSON。只拆清单，原样保留动作、顺序和额外字段。
export function extractInlineCharacterChecks(result) {
  if (!Array.isArray(result?.tool_calls)) return result;
  const checks = [];
  const actions = result.tool_calls.filter(call => {
    const fn = call?.function ?? call;
    if (fn?.name !== CHARACTER_CHECKS_TOOL_NAME) return true;
    const list = readChecksList(parseToolArguments(fn.arguments ?? fn.args ?? fn));
    if (Array.isArray(list)) checks.push(...list);
    return false;
  });
  if (actions.length === result.tool_calls.length) return result;
  const existing = [result.character_checks, result.characterChecks, result.checks, result.data?.character_checks, result.data?.characterChecks].find(Array.isArray);
  const merged = new Map();
  for (const entry of [...checks, ...(existing || [])]) {
    const name = String(entry?.female ?? entry?.name ?? '').trim();
    if (name) merged.set(name, entry);
  }
  return { ...result, tool_calls: actions, character_checks: [...merged.values()] };
}

function isTrackerResultShape(value) {
  return Boolean(value) && typeof value === 'object'
    && (Array.isArray(value.tool_calls) || Array.isArray(value.character_checks));
}

function isJsonObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

/**
 * 追踪的方案。read 回传 { result }（可用）、{ invalid, toolCalls }（有参数解析不了）、
 * { incomplete, toolCalls }（调用没发完）或 null（没用工具）。
 * - 任一工具（含检查清单）的参数解析不了就整批不用：派发下去那一项会被工具层略过，该楼却已标成追踪完成。
 * - 检查清单不是阵列（字串、漏给）也整批不用；空阵列是有效的清单。
 * - 检查清单工具是「本轮调用已全部发出」的标记：有调用却没交检查清单，多半是模型调用一个就停下
 *   等工具结果（实测 GPT、Kimi 常这样），其余更新全落掉了，不能用这份残缺结果。
 */
function buildTrackerToolPlan(payload) {
  const tools = buildNativeTrackerTools(payload?.available_tools);
  if (!tools.length) return null;
  return {
    tools,
    instruction: buildNativeToolInstruction(),
    omitPayloadKeys: ['available_tools'],
    read(data) {
      const calls = collectToolCalls(data);
      if (!calls) return null;
      const invalid = calls.filter((call) => !isJsonObject(call.args)
        || (call.name === CHARACTER_CHECKS_TOOL_NAME && !Array.isArray(readChecksList(call.args))));
      if (invalid.length) return { invalid: true, toolCalls: invalid.map((call) => call.name) };
      const native = toTrackerResult(calls);
      return Array.isArray(native.character_checks) ? { result: native } : { incomplete: true, toolCalls: native.tool_calls };
    },
    acceptsContent: isTrackerResultShape,
  };
}

/** 提交类流程的方案：只有一个工具，调用一次就是整份结果，不会有调用没发完的情况 */
function buildSubmitToolPlan(tool) {
  const name = String(tool?.name || '').trim();
  if (!name || !isJsonObject(tool.parameters)) return null;
  return {
    tools: [{ type: 'function', function: { name, description: String(tool.description || ''), parameters: tool.parameters } }],
    instruction: buildSubmitToolInstruction(name),
    omitPayloadKeys: [],
    read(data) {
      const call = readNativeToolCalls(data)?.tool_calls.find((entry) => entry.name === name);
      // 参数解析不了（原样留下的字符串）就当没交，改发文本请求
      return call && isJsonObject(call.arguments) ? { result: call.arguments } : null;
    },
    acceptsContent: isJsonObject,
  };
}

/**
 * 这次请求的原生工具调用方案：tools、接在系统提示词末尾的说明、要从用户消息里拿掉的栏位、读回包的方式。
 * options.nativeSubmitTool（备装、起始着衣）给一个提交工具；options.nativeTools=true 是追踪。
 * 没有可用方案时回传 null，照旧走文本 JSON。
 */
export function resolveNativeToolPlan(options, payload) {
  if (options?.nativeSubmitTool) return buildSubmitToolPlan(options.nativeSubmitTool);
  if (options?.nativeTools === true && !payload?.target_character) return buildTrackerToolPlan(payload);
  return null;
}

/** 上游明确拒绝了请求参数（多半是不认 tools）：只有这种情况才改用文本协议，鉴权、限流、服务端错误照常报错重试 */
export function isNativeToolRejection(error) {
  const status = Number(error?.status);
  return status === 400 || status === 422;
}
