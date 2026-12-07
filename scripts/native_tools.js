import {
  CHARACTER_CHECKS_TOOL, CHARACTER_CHECKS_TOOL_NAME, STARTING_OUTFIT_TOOL_NAME, WARDROBE_PREP_TOOL_NAME, buildNativeToolInstruction,
  buildStartingOutfitSubmitTool, buildSubmitToolInstruction, buildWardrobePrepSubmitTool,
} from './prompts/tool_definitions.js';
export { CHARACTER_CHECKS_TOOL_NAME, STARTING_OUTFIT_TOOL_NAME, WARDROBE_PREP_TOOL_NAME, buildNativeToolInstruction, buildStartingOutfitSubmitTool, buildWardrobePrepSubmitTool };
// 原生工具调用：工具定义放进请求的 tools 参数，模型直接回 tool_calls，不再靠正文里的一段 JSON。
// 各家对 response_format 的支持参差（原版 SillyTavern 的自定义来源甚至不转发它），
// tools 却是 SillyTavern、TauriTavern 与主流中转都会原样转发的参数。
// - 追踪：每个动作一个工具，另加完成本轮更新并提交检查清单的工具（bsReportCharacterChecks）；
//   支持多轮调用，每轮把真实执行结果（或参数错误）返给模型，直到调用完成工具才结束。
// - 备装、起始着衣：一个提交工具交整份结果，参数沿用追踪工具的衣物定义。
// 五种 API 格式都启用（直连时由 api.js 翻成各家的工具格式）；上游拒绝 tools／多轮工具消息
// 或多轮无法完成时，由 api.js 退回原本的文本 JSON 协议，所以任何渠道都不会比以前差。

/** 追踪多轮工具调用的最大轮次，避免死循环或耗尽整轮总时限 */
export const MAX_NATIVE_TOOL_TURNS = 8;

const NATIVE_TOOL_SESSION_KEY = Symbol.for('bs_biotracker.native_tool_session');

/** 把已暂存执行的工具会话挂在结果物件上（不可列举，不影响 JSON 序列化与深比较） */
export function attachNativeToolSession(result, session) {
  if (!result || typeof result !== 'object' || !session) return result;
  Object.defineProperty(result, NATIVE_TOOL_SESSION_KEY, {
    value: session,
    enumerable: false,
    configurable: true,
  });
  return result;
}

/** 取出挂在结果物件上的暂存工具会话；未走暂存多轮执行时返回 null */
export function getNativeToolSession(result) {
  return result && typeof result === 'object' ? (result[NATIVE_TOOL_SESSION_KEY] || null) : null;
}

/** 追踪工具定义（name / description / input_schema）转成 OpenAI 的 tools 参数，末尾加上完成/检查清单工具 */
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

/** 参数可能是 JSON 字符串或对象；解析不了就原样留下，由各流程决定怎么处理（多轮追踪报错让模型修正、提交工具当作没交） */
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

function serializeRawArguments(raw, parsed) {
  if (typeof raw === 'string') return raw.trim() ? raw : '{}';
  try {
    return JSON.stringify(parsed && typeof parsed === 'object' ? parsed : {});
  } catch {
    return '{}';
  }
}

/** 回包里的具名工具调用 [{ id, name, args, rawArguments }]（args 已尝试解析）；一个都没有时回传 null */
export function collectNativeToolCalls(data, turnIndex = 1) {
  const message = data?.choices?.[0]?.message;
  if (!message || typeof message !== 'object') return null;
  const rawCalls = Array.isArray(message.tool_calls) && message.tool_calls.length
    ? message.tool_calls
    : (message.function_call ? [{ function: message.function_call }] : []);
  const calls = [];
  for (let index = 0; index < rawCalls.length; index += 1) {
    const call = rawCalls[index];
    const fn = call?.function && typeof call.function === 'object' ? call.function : call;
    const name = String(fn?.name || '').trim();
    if (!name) continue;
    const rawArgs = fn?.arguments;
    const args = parseToolArguments(rawArgs);
    const id = String(call?.id || '').trim() || `call_t${turnIndex}_${index + 1}`;
    const validArgs = isJsonObject(args);
    const entry = {
      id,
      name,
      args,
      // 畸形参数（无法解析为 JSON 对象）回传给上游时包成合法 JSON，避免严格校验的网关直接回 400
      rawArguments: validArgs
        ? serializeRawArguments(rawArgs, args)
        : JSON.stringify({ _invalid_raw_arguments: String(rawArgs ?? '') }),
      ...(call?.extra_content && typeof call.extra_content === 'object' ? { extra_content: call.extra_content } : {}),
    };
    calls.push(entry);
  }
  return calls.length ? calls : null;
}

/** 工具调用转成追踪器原本的 { tool_calls, character_checks } */
function toTrackerResult(calls) {
  const toolCalls = [];
  const checks = [];
  let checksReported = false;
  for (const { name, args } of calls) {
    if (name === CHARACTER_CHECKS_TOOL_NAME) {
      checksReported = true;
      const list = args && typeof args === 'object' ? (args.checks ?? args.character_checks) : null;
      if (Array.isArray(list)) checks.push(...list);
      continue;
    }
    toolCalls.push({ name, arguments: args });
  }
  const result = { tool_calls: toolCalls };
  // 调用了检查清单工具就带上 character_checks（参数坏了是空清单）：用于判断本轮的调用已经发完
  if (checksReported) result.character_checks = checks;
  return result;
}

/**
 * 读回包里的原生工具调用，转成追踪器原本的 { tool_calls, character_checks }。
 * 没有任何具名工具调用时回传 null，由调用方改看正文或退回文本协议。
 */
export function readNativeToolCalls(data) {
  const calls = collectNativeToolCalls(data);
  return calls ? toTrackerResult(calls) : null;
}

function isTrackerResultShape(value) {
  return Boolean(value) && typeof value === 'object'
    && (Array.isArray(value.tool_calls) || Array.isArray(value.character_checks));
}

function isJsonObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

/** 模型在多轮工具调用中途回了纯文本、未调用任何工具时的提示 */
export function buildNativeToolTurnNudge() {
  return `请不要直接输出纯文本说明。请继续使用工具完成本轮追踪更新；如果更新已全部完成或本轮无需更新，请调用 ${CHARACTER_CHECKS_TOOL_NAME} 提交逐角色检查清单以结束本轮。`;
}

/** 未提供暂存执行器时的预设会话（单元测试或独立调用 api.js 时使用） */
function createDefaultTrackerToolSession() {
  return {
    beginTurn() {},
    executeCall(call) {
      return {
        applied: true,
        message: `${call.name} 已记录。全部更新完成后请调用 ${CHARACTER_CHECKS_TOOL_NAME} 提交逐角色检查清单以结束本轮。`,
      };
    },
  };
}

function readToolActionKey(args) {
  return args && typeof args === 'object' && typeof args.action === 'string' ? args.action.trim() : '';
}

function recordPendingFailure(pendingFailures, entry, turn) {
  if (!Array.isArray(pendingFailures)) return;
  // 若同工具（及同 action）在前序轮次已有待修记录，且模型本轮重调依然失败，原地刷新该笔待修记录以免重复膨胀；
  // 同轮出现的多笔失败（turn === item.turn）各自独立登记，不能互相合并。
  const existingIndex = pendingFailures.findIndex(
    (item) => item.turn < turn && item.name === entry.name && (!item.action || !entry.action || item.action === entry.action),
  );
  if (existingIndex >= 0) {
    pendingFailures[existingIndex] = { ...entry, turn };
    return;
  }
  pendingFailures.push({ ...entry, turn });
}

function resolveOnePendingFailure(pendingFailures, name, action) {
  if (!Array.isArray(pendingFailures) || !pendingFailures.length) return;
  // 优先匹配同工具且同 action 的待修记录，其次匹配无 action 约束的解析失败记录；每次成功只消掉一笔
  let matchIndex = pendingFailures.findIndex(
    (item) => item.name === name && item.action && action && item.action === action,
  );
  if (matchIndex < 0) {
    matchIndex = pendingFailures.findIndex(
      (item) => item.name === name && (!item.action || item.action === action),
    );
  }
  if (matchIndex >= 0) pendingFailures.splice(matchIndex, 1);
}

function formatPendingFailures(pendingFailures) {
  return pendingFailures
    .map((item) => {
      const target = item.action ? `${item.name}(${item.action})` : item.name;
      return `${target}[${item.id}]（${item.kind === 'parse' ? '参数解析失败' : '执行未生效'}）`;
    })
    .join('、');
}

/**
 * 处理多轮追踪中某一轮模型发出的工具调用：
 * - 先执行本轮所有非检查清单动作并产生对应 tool 回执，再统一判定 bsReportCharacterChecks；
 * - 按个别调用记录尚未修正的失败（pendingFailures）：
 *   - 参数无法解析为 JSON 对象、或非系统关闭导致的执行失败（applied=false），都会逐笔登记为待修项；
 *   - 每次同工具（匹配 action）的合法调用成功（applied=true）只消掉一笔对应待修项，避免两笔同名失败被补交一笔全清掉；
 *   - 只要本轮有新失败或 pendingFailures 尚未清空，均拒绝 bsReportCharacterChecks 提前结束，把待修清单返给模型修正；
 * - 只有无解析错误、无失败动作、无未修正待修项，且 bsReportCharacterChecks 的 checks 为合法数组时，才标记 finished=true。
 */
export function processTrackerToolTurn(
  calls,
  session,
  accumulatedToolCalls,
  { isPenultimateTurn = false, pendingFailures = null, turn = 1 } = {},
) {
  session?.beginTurn?.();
  const toolResults = new Array(calls.length);
  let hasInvalidArgs = false;
  let hasFailedAction = false;
  let hasValidationError = false;
  let finished = false;
  let characterChecks = null;

  // 第一遍：先处理全部动作工具（确保即使模型把检查清单排在失败工具前面也能挡住结束）
  for (let index = 0; index < calls.length; index += 1) {
    const call = calls[index];
    if (call.name === CHARACTER_CHECKS_TOOL_NAME) continue;

    if (!isJsonObject(call.args)) {
      hasInvalidArgs = true;
      hasValidationError = true;
      recordPendingFailure(pendingFailures, {
        id: call.id,
        name: call.name,
        action: '',
        kind: 'parse',
        reason: '参数不是合法的 JSON 对象',
      }, turn);
      toolResults[index] = {
        id: call.id,
        name: call.name,
        content: JSON.stringify({
          ok: false,
          error: '工具参数不是合法的 JSON 对象，无法解析。请修正参数格式后重新调用该工具。',
        }),
      };
      continue;
    }

    const callAction = readToolActionKey(call.args);
    const execResult = session
      ? session.executeCall({ name: call.name, arguments: call.args })
      : { applied: true, message: `${call.name} 已记录。` };
    accumulatedToolCalls.push({ name: call.name, arguments: call.args });
    if (execResult?.applied) {
      resolveOnePendingFailure(pendingFailures, call.name, callAction);
    } else if (!execResult?.disabledBySystem) {
      hasFailedAction = true;
      recordPendingFailure(pendingFailures, {
        id: call.id,
        name: call.name,
        action: callAction,
        kind: 'exec',
        reason: String(execResult?.message || '执行未生效'),
      }, turn);
    }
    const payload = {
      applied: Boolean(execResult?.applied),
      message: String(execResult?.message || ''),
      ...(execResult?.character_state ? { character_state: execResult.character_state } : {}),
      ...(execResult?.changes ? { changes: execResult.changes } : {}),
      ...(execResult?.calendar_today ? { calendar_today: execResult.calendar_today } : {}),
    };
    toolResults[index] = { id: call.id, name: call.name, content: JSON.stringify(payload) };
  }

  // 第二遍：处理 bsReportCharacterChecks（保持与 calls 一一对应的原顺序）
  for (let index = 0; index < calls.length; index += 1) {
    const call = calls[index];
    if (call.name !== CHARACTER_CHECKS_TOOL_NAME) continue;

    if (!isJsonObject(call.args)) {
      hasInvalidArgs = true;
      hasValidationError = true;
      finished = false;
      characterChecks = null;
      toolResults[index] = {
        id: call.id,
        name: call.name,
        content: JSON.stringify({
          ok: false,
          finished: false,
          error: `工具参数不是合法的 JSON 对象，无法解析。请修正参数格式后重新调用 ${CHARACTER_CHECKS_TOOL_NAME}。`,
        }),
      };
      continue;
    }

    if (hasInvalidArgs) {
      hasValidationError = true;
      finished = false;
      characterChecks = null;
      toolResults[index] = {
        id: call.id,
        name: call.name,
        content: JSON.stringify({
          ok: false,
          finished: false,
          error: `本轮有其他工具调用的参数解析失败，尚未完成追踪。请先修正失败的工具调用，再重新调用 ${CHARACTER_CHECKS_TOOL_NAME} 结束本轮。`,
        }),
      };
      continue;
    }

    if (hasFailedAction) {
      hasValidationError = true;
      finished = false;
      characterChecks = null;
      toolResults[index] = {
        id: call.id,
        name: call.name,
        content: JSON.stringify({
          ok: false,
          finished: false,
          error: `本轮有工具调用执行未生效（applied=false），尚未结束追踪。请先根据上方失败原因修正或补做对应调用，再重新调用 ${CHARACTER_CHECKS_TOOL_NAME} 结束本轮。`,
        }),
      };
      continue;
    }

    if (Array.isArray(pendingFailures) && pendingFailures.length > 0) {
      hasValidationError = true;
      finished = false;
      characterChecks = null;
      const pending = formatPendingFailures(pendingFailures);
      toolResults[index] = {
        id: call.id,
        name: call.name,
        content: JSON.stringify({
          ok: false,
          finished: false,
          error: `尚有 ${pendingFailures.length} 笔前序失败的工具调用未修正成功：${pending}。请先逐笔修正并成功执行对应调用，再调用 ${CHARACTER_CHECKS_TOOL_NAME} 结束本轮。`,
        }),
      };
      continue;
    }

    const list = call.args.checks ?? call.args.character_checks;
    if (!Array.isArray(list)) {
      hasValidationError = true;
      finished = false;
      characterChecks = null;
      toolResults[index] = {
        id: call.id,
        name: call.name,
        content: JSON.stringify({
          ok: false,
          finished: false,
          error: `checks 必须是数组，每项包含 female 与 status（no_change/updated/present/offscreen）。请按格式重新调用 ${CHARACTER_CHECKS_TOOL_NAME}。`,
        }),
      };
      continue;
    }

    if (!hasValidationError) {
      finished = true;
      characterChecks = list;
    }
    toolResults[index] = {
      id: call.id,
      name: call.name,
      content: JSON.stringify({ ok: true, finished: true, message: '逐角色检查清单已记录，本轮追踪完成。' }),
    };
  }

  if (!finished && isPenultimateTurn && toolResults.length > 0) {
    const last = toolResults[toolResults.length - 1];
    try {
      const parsed = JSON.parse(last.content);
      parsed.hint = `下一轮是最后一次工具调用机会，请完成剩余更新并调用 ${CHARACTER_CHECKS_TOOL_NAME} 结束本轮。`;
      last.content = JSON.stringify(parsed);
    } catch {}
  }

  return { finished, characterChecks, hasInvalidArgs, hasFailedAction, hasValidationError, toolResults };
}

/**
 * 追踪的方案：支持多轮工具调用（multiTurn=true），每轮由 api.js 走 processTrackerToolTurn 执行并返还回执；
 * read 保留给文本请求偶尔回出 tool_calls 时的救援读法。
 */
function buildTrackerToolPlan(payload, options) {
  const tools = buildNativeTrackerTools(payload?.available_tools);
  if (!tools.length) return null;
  return {
    tools,
    multiTurn: true,
    maxTurns: MAX_NATIVE_TOOL_TURNS,
    instruction: buildNativeToolInstruction(),
    omitPayloadKeys: ['available_tools'],
    createSession() {
      return typeof options?.nativeToolSessionFactory === 'function'
        ? options.nativeToolSessionFactory()
        : createDefaultTrackerToolSession();
    },
    read(data) {
      const calls = collectNativeToolCalls(data);
      if (!calls) return null;
      const invalid = calls.filter((call) => !isJsonObject(call.args));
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
    multiTurn: false,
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
  if (options?.nativeTools === true && !payload?.target_character) return buildTrackerToolPlan(payload, options);
  return null;
}

/** 上游明确拒绝了请求参数（多半是不认 tools 或多轮 tool 消息）：只有这种情况才改用文本协议，鉴权、限流、服务端错误照常报错重试 */
export function isNativeToolRejection(error) {
  const status = Number(error?.status);
  return status === 400 || status === 422;
}
