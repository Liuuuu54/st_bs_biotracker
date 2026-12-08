// 原生工具调用：追踪把工具定义放进 tools 参数、直接读回包的工具调用；备装与起始着衣各用一个提交工具，
// 参数沿用追踪工具的衣物定义。四种 API 格式都适用；上游不认 tools、模型没用工具、或调用没发完时
// 退回原本的文本 JSON 协议。格式化输出（response_format）已移除。
import assert from 'node:assert/strict';
import test, { afterEach, beforeEach } from 'node:test';

import { assembleGeminiSse, callOpenAICompatible, __nativeToolsDisabledForTest } from '../scripts/api.js';
import {
  buildNativeTrackerTools,
  buildStartingOutfitSubmitTool,
  buildWardrobePrepSubmitTool,
  CHARACTER_CHECKS_TOOL_NAME,
  isNativeToolRejection,
  MAX_NATIVE_TOOL_TURNS,
  readNativeToolCalls,
} from '../scripts/native_tools.js';
import { TOOL_DEFINITIONS as REAL_TOOL_DEFINITIONS } from '../scripts/tools.js';

const ORIGINAL_GLOBALS = {
  fetch: globalThis.fetch,
  window: globalThis.window,
  document: globalThis.document,
  location: globalThis.location,
  SillyTavern: globalThis.SillyTavern,
};

beforeEach(() => {
  __nativeToolsDisabledForTest.clear();
});

afterEach(() => {
  Object.entries(ORIGINAL_GLOBALS).forEach(([key, value]) => {
    if (value === undefined) delete globalThis[key];
    else globalThis[key] = value;
  });
  delete globalThis.__bs_biotracker_host_proxy_disabled__;
});

function jsonResponse(data, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    async text() {
      return typeof data === 'string' ? data : JSON.stringify(data);
    },
  };
}

const TOOL_DEFINITIONS = [
  {
    name: 'bsPassedTime',
    description: '推进时间',
    input_schema: { type: 'object', properties: { hour: { type: 'integer' } }, additionalProperties: false },
  },
  {
    name: 'bsUpdateCharacterStatus',
    description: '更新状态',
    input_schema: { type: 'object', properties: { female: { type: 'string' } }, required: ['female'] },
  },
];

function trackerPayload() {
  return { tracked_females: ['艾拉'], recent_messages: [], available_tools: TOOL_DEFINITIONS };
}

const SETTINGS = {
  apiUrl: 'https://api.example.test/v1',
  apiKey: 'secret',
  model: 'tool-model',
  replyFormat: 'tools',
};

function nativeToolResponse() {
  return {
    choices: [{
      message: {
        content: null,
        tool_calls: [
          { id: 'c1', type: 'function', function: { name: 'bsPassedTime', arguments: '{"hour":2}' } },
          { id: 'c2', type: 'function', function: { name: 'bsUpdateCharacterStatus', arguments: { female: '艾拉', options: { libido: 5 } } } },
          {
            id: 'c3',
            type: 'function',
            function: { name: CHARACTER_CHECKS_TOOL_NAME, arguments: JSON.stringify({ checks: [{ female: '艾拉', status: 'updated' }] }) },
          },
        ],
      },
      finish_reason: 'tool_calls',
    }],
  };
}

function textJsonResponse(result) {
  return { choices: [{ message: { content: JSON.stringify(result) } }] };
}

/** node 里没有 window，请求直连上游；按顺序回给定的回包并记下请求体 */
function installDirectFetch(responses) {
  const calls = [];
  globalThis.fetch = async (url, options) => {
    calls.push({ url, body: JSON.parse(options.body) });
    const next = responses[Math.min(calls.length - 1, responses.length - 1)];
    return typeof next === 'function' ? next() : next;
  };
  return calls;
}

// ---- 纯函数 ----

test('追踪工具定义转成 OpenAI 的 tools 参数，末尾加上提交逐角色检查的工具', () => {
  const tools = buildNativeTrackerTools(TOOL_DEFINITIONS);
  assert.deepEqual(tools.map((tool) => tool.function.name), ['bsPassedTime', 'bsUpdateCharacterStatus', CHARACTER_CHECKS_TOOL_NAME]);
  assert.equal(tools[0].type, 'function');
  assert.equal(tools[0].function.description, '推进时间');
  assert.deepEqual(tools[0].function.parameters, TOOL_DEFINITIONS[0].input_schema);
  const checks = tools.at(-1).function.parameters;
  assert.equal(checks.properties.checks.type, 'array');
  assert.deepEqual(checks.required, ['checks']);
  assert.deepEqual(buildNativeTrackerTools([]), [], '没有可用工具时不发 tools');
});

test('读回包里的工具调用：字符串与对象参数都认，检查清单单独取出，顺序不变', () => {
  const result = readNativeToolCalls(nativeToolResponse());
  assert.deepEqual(result.tool_calls, [
    { name: 'bsPassedTime', arguments: { hour: 2 } },
    { name: 'bsUpdateCharacterStatus', arguments: { female: '艾拉', options: { libido: 5 } } },
  ]);
  assert.deepEqual(result.character_checks, [{ female: '艾拉', status: 'updated' }]);
});

test('读回包：只交了检查清单也算有效；旧式 function_call 也认；坏参数原样留给工具层报错', () => {
  const checksOnly = readNativeToolCalls({ choices: [{ message: { tool_calls: [
    { type: 'function', function: { name: CHARACTER_CHECKS_TOOL_NAME, arguments: '{"checks":[{"female":"艾拉","status":"no_change"}]}' } },
  ] } }] });
  assert.deepEqual(checksOnly, { tool_calls: [], character_checks: [{ female: '艾拉', status: 'no_change' }] });

  const legacy = readNativeToolCalls({ choices: [{ message: { function_call: { name: 'bsPassedTime', arguments: '{"hour":1}' } } }] });
  assert.deepEqual(legacy.tool_calls, [{ name: 'bsPassedTime', arguments: { hour: 1 } }]);

  const broken = readNativeToolCalls({ choices: [{ message: { tool_calls: [
    { type: 'function', function: { name: 'bsPassedTime', arguments: '{"hour":' } },
  ] } }] });
  assert.deepEqual(broken.tool_calls, [{ name: 'bsPassedTime', arguments: '{"hour":' }]);
});

test('读回包：调用了检查清单工具就带 character_checks（参数坏了是空清单），没调用就不带', () => {
  const badChecks = readNativeToolCalls({ choices: [{ message: { tool_calls: [
    { type: 'function', function: { name: 'bsPassedTime', arguments: '{"hour":1}' } },
    { type: 'function', function: { name: CHARACTER_CHECKS_TOOL_NAME, arguments: '{"checks":"艾拉没变化"}' } },
  ] } }] });
  assert.deepEqual(badChecks.character_checks, []);

  const noChecks = readNativeToolCalls({ choices: [{ message: { tool_calls: [
    { type: 'function', function: { name: 'bsPassedTime', arguments: '{"hour":1}' } },
  ] } }] });
  assert.equal('character_checks' in noChecks, false);
});

test('读回包：没有工具调用回传 null', () => {
  assert.equal(readNativeToolCalls({ choices: [{ message: { content: '今天没有变化' } }] }), null);
  assert.equal(readNativeToolCalls({ choices: [{ message: { tool_calls: [] } }] }), null);
  assert.equal(readNativeToolCalls({ choices: [{ message: { tool_calls: [{ function: { name: '' } }] } }] }), null);
  assert.equal(readNativeToolCalls(null), null);
});

test('只有上游明确拒绝请求参数（400 / 422）才算不认 tools', () => {
  for (const status of [400, 422]) assert.equal(isNativeToolRejection({ status }), true, String(status));
  for (const status of [401, 403, 404, 429, 500, 502, undefined]) assert.equal(isNativeToolRejection({ status }), false, String(status));
});

// ---- 请求流程 ----

test('追踪请求：OpenAI 兼容格式下带 tools，不带 response_format，用户消息里不再重复工具定义', async () => {
  const calls = installDirectFetch([jsonResponse(nativeToolResponse())]);
  const result = await callOpenAICompatible(SETTINGS, trackerPayload(), 'SYSTEM', { flow: 'tracker', nativeTools: true });

  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'https://api.example.test/v1/chat/completions');
  const body = calls[0].body;
  assert.deepEqual(body.tools.map((tool) => tool.function.name), ['bsPassedTime', 'bsUpdateCharacterStatus', CHARACTER_CHECKS_TOOL_NAME]);
  assert.equal(body.response_format, undefined);
  assert.equal(body.tool_choice, undefined, '用 auto（不传）：开思考的模型不接受强制调用');
  const userPayload = JSON.parse(body.messages.at(-1).content);
  assert.equal(userPayload.available_tools, undefined);
  assert.deepEqual(userPayload.tracked_females, ['艾拉']);
  assert.match(body.messages[0].content, /^SYSTEM/);
  assert.match(body.messages[0].content, new RegExp(CHARACTER_CHECKS_TOOL_NAME));

  assert.deepEqual(result.tool_calls.map((call) => call.name), ['bsPassedTime', 'bsUpdateCharacterStatus']);
  assert.deepEqual(result.character_checks, [{ female: '艾拉', status: 'updated' }]);
});

test('上游拒绝 tools（400）：同一次改用文本 JSON 再要，之后这个模型直接走文本', async () => {
  const textResult = { tool_calls: [{ name: 'bsPassedTime', arguments: { hour: 1 } }], character_checks: [] };
  const calls = installDirectFetch([
    jsonResponse({ error: { message: 'Unrecognized request argument supplied: tools' } }, 400),
    jsonResponse(textJsonResponse(textResult)),
  ]);
  const result = await callOpenAICompatible(SETTINGS, trackerPayload(), 'SYSTEM', { flow: 'tracker', nativeTools: true });
  assert.deepEqual(result, textResult);
  assert.equal(calls.length, 2);
  assert.ok(calls[0].body.tools);
  assert.equal(calls[1].body.tools, undefined);
  assert.deepEqual(JSON.parse(calls[1].body.messages.at(-1).content).available_tools.map((tool) => tool.name), ['bsPassedTime', 'bsUpdateCharacterStatus']);
  assert.equal(calls[1].body.messages[0].content, 'SYSTEM', '文本协议沿用原本的系统提示词');

  const again = installDirectFetch([jsonResponse(textJsonResponse(textResult))]);
  await callOpenAICompatible(SETTINGS, trackerPayload(), 'SYSTEM', { flow: 'tracker', nativeTools: true });
  assert.equal(again.length, 1);
  assert.equal(again[0].body.tools, undefined, '被拒过的模型本次会话不再试 tools');

  const otherModel = installDirectFetch([jsonResponse(nativeToolResponse())]);
  await callOpenAICompatible({ ...SETTINGS, model: 'other-model' }, trackerPayload(), 'SYSTEM', { flow: 'tracker', nativeTools: true });
  assert.ok(otherModel[0].body.tools, '换了模型照样先试 tools');
});

test('400 不是因为工具（文本请求也被拒，例如账号区域限制）：不记为不支持工具，下次照样先试', async () => {
  const regionError = jsonResponse({ error: { message: 'This Go model requires Global regions.' } }, 400);
  const calls = installDirectFetch([regionError]);
  await assert.rejects(
    callOpenAICompatible(SETTINGS, trackerPayload(), 'SYSTEM', { flow: 'tracker', nativeTools: true }),
    /400/,
  );
  assert.equal(__nativeToolsDisabledForTest.size, 0);
  assert.equal(calls.filter((call) => call.body.tools).length, 1, '同一次调用里只试一次 tools，之后的重试直接走文本');
});

test('模型没用工具、正文也不是 JSON：先提醒模型继续用工具；连续两次未调工具再退回文本 JSON', async () => {
  const textResult = { tool_calls: [], character_checks: [{ female: '艾拉', status: 'no_change' }] };
  const calls = installDirectFetch([
    jsonResponse({ choices: [{ message: { content: '这一轮没有需要更新的地方。' } }] }),
    jsonResponse({ choices: [{ message: { content: '确实没有变化。' } }] }),
    jsonResponse(textJsonResponse(textResult)),
  ]);
  const result = await callOpenAICompatible(SETTINGS, trackerPayload(), 'SYSTEM', { flow: 'tracker', nativeTools: true });
  assert.deepEqual(result, textResult);
  assert.equal(calls.length, 3);
  assert.ok(calls[1].body.tools, '第二次仍是原生工具模式，附带提醒');
  assert.match(calls[1].body.messages.at(-1).content, new RegExp(CHARACTER_CHECKS_TOOL_NAME));
  assert.equal(calls[2].body.tools, undefined);
  assert.equal(__nativeToolsDisabledForTest.size, 0, '没被上游拒绝，下次照样先试 tools');
});

test('多轮工具调用：模型分多步调用工具，收到回执后再调用完成工具结束，不退回也不禁用工具', async () => {
  const calls = installDirectFetch([
    jsonResponse({ choices: [{ message: {
      content: null,
      reasoning_content: '先推进两小时',
      tool_calls: [{ id: 'c1', type: 'function', function: { name: 'bsPassedTime', arguments: '{"hour":2}' } }],
    }, finish_reason: 'tool_calls' }] }),
    jsonResponse({ choices: [{ message: {
      content: null,
      tool_calls: [{ id: 'c2', type: 'function', function: { name: 'bsUpdateCharacterStatus', arguments: '{"female":"艾拉","options":{"libido":5}}' } }],
    }, finish_reason: 'tool_calls' }] }),
    jsonResponse({ choices: [{ message: {
      content: null,
      tool_calls: [{ id: 'c3', type: 'function', function: { name: CHARACTER_CHECKS_TOOL_NAME, arguments: '{"checks":[{"female":"艾拉","status":"updated"}]}' } }],
    }, finish_reason: 'tool_calls' }] }),
  ]);
  const result = await callOpenAICompatible(SETTINGS, trackerPayload(), 'SYSTEM', { flow: 'tracker', nativeTools: true });
  assert.equal(calls.length, 3);
  assert.deepEqual(result, {
    tool_calls: [
      { name: 'bsPassedTime', arguments: { hour: 2 } },
      { name: 'bsUpdateCharacterStatus', arguments: { female: '艾拉', options: { libido: 5 } } },
    ],
    character_checks: [{ female: '艾拉', status: 'updated' }],
  });
  assert.equal(__nativeToolsDisabledForTest.size, 0);

  // 第二轮请求要带上第一轮的 assistant（含 reasoning_content 与 tool_calls）和 tool 回执
  const step2Messages = calls[1].body.messages;
  assert.equal(step2Messages.at(-2).role, 'assistant');
  assert.equal(step2Messages.at(-2).reasoning_content, '先推进两小时');
  assert.equal(step2Messages.at(-2).tool_calls[0].id, 'c1');
  assert.equal(step2Messages.at(-1).role, 'tool');
  assert.equal(step2Messages.at(-1).tool_call_id, 'c1');
  assert.equal(JSON.parse(step2Messages.at(-1).content).applied, true);
});

test('多轮工具调用：上游在第 2 步拒收 tool 消息（400）才退回文本 JSON；文本也失败时不记为停用', async () => {
  const calls = installDirectFetch([
    jsonResponse({ choices: [{ message: { tool_calls: [
      { id: 'c1', type: 'function', function: { name: 'bsPassedTime', arguments: '{"hour":2}' } },
    ] } }] }),
    jsonResponse({ error: { message: 'bad request: role tool not supported' } }, 400),
    jsonResponse({ error: { message: 'bad request' } }, 400),
  ]);
  await assert.rejects(
    callOpenAICompatible(SETTINGS, trackerPayload(), 'SYSTEM', { flow: 'tracker', nativeTools: true }),
    /400/,
  );
  assert.equal(calls.filter((call) => call.body.tools).length, 2);
  assert.equal(__nativeToolsDisabledForTest.size, 0);
});

test('模型没用工具、但正文是追踪 JSON：直接采用，不再多发请求', async () => {
  const textResult = { tool_calls: [{ name: 'bsPassedTime', arguments: { hour: 3 } }] };
  const calls = installDirectFetch([jsonResponse(textJsonResponse(textResult))]);
  const result = await callOpenAICompatible(SETTINGS, trackerPayload(), 'SYSTEM', { flow: 'tracker', nativeTools: true });
  assert.deepEqual(result, textResult);
  assert.equal(calls.length, 1);
});

test('回复格式不是「工具调用」（默认是格式化输出）：追踪请求照旧走文本 JSON，不带 tools', async () => {
  const state = await import('../scripts/state.js');
  assert.equal(state.DEFAULT_SETTINGS.replyFormat, 'formatted');
  const textResult = { tool_calls: [], character_checks: [] };
  for (const settings of [{ ...SETTINGS, replyFormat: undefined }, { ...SETTINGS, replyFormat: 'plain' }, { ...SETTINGS, replyFormat: 'formatted' }]) {
    const calls = installDirectFetch([jsonResponse(textJsonResponse(textResult))]);
    await callOpenAICompatible(settings, trackerPayload(), 'SYSTEM', { flow: 'tracker', nativeTools: true });
    assert.equal(calls.length, 1);
    assert.equal(calls[0].body.tools, undefined);
    assert.equal(calls[0].body.messages[0].content, 'SYSTEM', '系统提示词不加工具调用说明');
    assert.ok(JSON.parse(calls[0].body.messages.at(-1).content).available_tools, '工具定义照旧放在用户消息里');
  }
});

test('非追踪流程与没要求原生工具时：照旧走文本 JSON，不带 tools 也不带 response_format', async () => {
  const textResult = { tool_calls: [] };
  const registry = installDirectFetch([jsonResponse(textJsonResponse({ items: [] }))]);
  await callOpenAICompatible(SETTINGS, { target_character: '艾拉', available_tools: TOOL_DEFINITIONS }, 'SYSTEM', { flow: 'registry' });
  assert.equal(registry[0].body.tools, undefined);
  assert.equal(registry[0].body.response_format, undefined);

  const notAsked = installDirectFetch([jsonResponse(textJsonResponse(textResult))]);
  await callOpenAICompatible(SETTINGS, trackerPayload(), 'SYSTEM', { flow: 'tracker' });
  assert.equal(notAsked[0].body.tools, undefined, '没要求原生工具就不带');
});

test('OpenAI Responses 直连：工具写成 Responses 的函数格式（strict=false），回包的 function_call 项读回来', async () => {
  const calls = installDirectFetch([jsonResponse({
    status: 'completed',
    output: [
      { type: 'reasoning', summary: [] },
      { type: 'function_call', id: 'fc_1', call_id: 'call_1', name: 'bsPassedTime', arguments: '{"hour":2}' },
      { type: 'function_call', id: 'fc_2', call_id: 'call_2', name: CHARACTER_CHECKS_TOOL_NAME, arguments: '{"checks":[{"female":"艾拉","status":"updated"}]}' },
    ],
  })]);
  const result = await callOpenAICompatible({ ...SETTINGS, apiFormat: 'openai_responses' }, trackerPayload(), 'SYSTEM', { flow: 'tracker', nativeTools: true });
  assert.equal(calls[0].url, 'https://api.example.test/v1/responses');
  const body = calls[0].body;
  assert.deepEqual(body.tools[0], { type: 'function', name: 'bsPassedTime', description: '推进时间', parameters: TOOL_DEFINITIONS[0].input_schema, strict: false });
  assert.equal(body.tools.at(-1).name, CHARACTER_CHECKS_TOOL_NAME);
  assert.equal(body.text, undefined);
  assert.equal(JSON.parse(body.input.at(-1).content).available_tools, undefined);
  assert.deepEqual(result, { tool_calls: [{ name: 'bsPassedTime', arguments: { hour: 2 } }], character_checks: [{ female: '艾拉', status: 'updated' }] });
});

test('Claude Messages 直连：工具写成 name / input_schema，回包的 tool_use 块读回来', async () => {
  const calls = installDirectFetch([jsonResponse({
    content: [
      { type: 'text', text: '我来更新状态。' },
      { type: 'tool_use', id: 'toolu_1', name: 'bsPassedTime', input: { hour: 2 } },
      { type: 'tool_use', id: 'toolu_2', name: CHARACTER_CHECKS_TOOL_NAME, input: { checks: [{ female: '艾拉', status: 'updated' }] } },
    ],
    stop_reason: 'tool_use',
  })]);
  const result = await callOpenAICompatible({ ...SETTINGS, apiFormat: 'claude_messages' }, trackerPayload(), 'SYSTEM', { flow: 'tracker', nativeTools: true });
  assert.equal(calls[0].url, 'https://api.example.test/v1/messages');
  const body = calls[0].body;
  assert.deepEqual(body.tools[0], { name: 'bsPassedTime', description: '推进时间', input_schema: TOOL_DEFINITIONS[0].input_schema });
  assert.equal(body.tools.at(-1).name, CHARACTER_CHECKS_TOOL_NAME);
  assert.equal(body.tool_choice, undefined);
  assert.equal(JSON.parse(body.messages.at(-1).content).available_tools, undefined);
  assert.match(body.system, new RegExp(CHARACTER_CHECKS_TOOL_NAME));
  assert.deepEqual(result, { tool_calls: [{ name: 'bsPassedTime', arguments: { hour: 2 } }], character_checks: [{ female: '艾拉', status: 'updated' }] });
});

test('Gemini Interactions 直连：工具写成 function 步骤格式，requires_action 的 function_call 读回来、不因没有文字报错', async () => {
  const calls = installDirectFetch([jsonResponse({
    status: 'requires_action',
    steps: [
      { type: 'function_call', id: 'call_1', name: 'bsPassedTime', arguments: { hour: 2 } },
      { type: 'function_call', id: 'call_2', name: CHARACTER_CHECKS_TOOL_NAME, arguments: { checks: [{ female: '艾拉', status: 'updated' }] } },
    ],
  })]);
  const result = await callOpenAICompatible({ ...SETTINGS, apiUrl: 'https://gemini.example.test/v1beta', apiFormat: 'gemini_interactions' }, trackerPayload(), 'SYSTEM', { flow: 'tracker', nativeTools: true });
  assert.equal(calls[0].url, 'https://gemini.example.test/v1beta/interactions');
  const body = calls[0].body;
  assert.deepEqual(body.tools[0], { type: 'function', name: 'bsPassedTime', description: '推进时间', parameters: TOOL_DEFINITIONS[0].input_schema });
  assert.equal(body.tools.at(-1).name, CHARACTER_CHECKS_TOOL_NAME);
  assert.deepEqual(result, { tool_calls: [{ name: 'bsPassedTime', arguments: { hour: 2 } }], character_checks: [{ female: '艾拉', status: 'updated' }] });
});

test('Google AI Studio 直连：工具写成 functionDeclarations，functionCall 读回 tool_calls、不因没有文字报错', async () => {
  const calls = installDirectFetch([jsonResponse({
    candidates: [{
      content: {
        role: 'model',
        parts: [
          { functionCall: { name: 'bsPassedTime', args: { hour: 2 } } },
          { functionCall: { name: CHARACTER_CHECKS_TOOL_NAME, args: { checks: [{ female: '艾拉', status: 'updated' }] } } },
        ],
      },
      finishReason: 'STOP',
    }],
  })]);
  const result = await callOpenAICompatible(
    { ...SETTINGS, apiUrl: 'https://generativelanguage.googleapis.com', apiFormat: 'gemini_generate_content' },
    trackerPayload(),
    'SYSTEM',
    { flow: 'tracker', nativeTools: true },
  );
  // 模型在路径里，key 同时放在查询串（SillyTavern 的 ?key=）与请求头里
  assert.equal(
    calls[0].url,
    'https://generativelanguage.googleapis.com/v1beta/models/tool-model:generateContent?key=secret',
  );
  const body = calls[0].body;
  assert.deepEqual(
    body.tools[0].functionDeclarations[0],
    {
      name: 'bsPassedTime',
      description: '推进时间',
      // additionalProperties 这类 JSON Schema 方言在这里被滤掉：Gemini 多一个字段就整份 400
      parameters: { type: 'object', properties: { hour: { type: 'integer' } } },
    },
  );
  assert.equal(body.tools[0].functionDeclarations.at(-1).name, CHARACTER_CHECKS_TOOL_NAME);
  assert.deepEqual(body.toolConfig, { functionCallingConfig: { mode: 'AUTO' } });
  assert.equal(body.contents.at(-1).role, 'user');
  assert.deepEqual(result, { tool_calls: [{ name: 'bsPassedTime', arguments: { hour: 2 } }], character_checks: [{ female: '艾拉', status: 'updated' }] });
});

test('Google AI Studio：真实工具定义的 additionalProperties 全部滤掉、栏位与必填保留', async () => {
  const calls = installDirectFetch([jsonResponse({
    candidates: [{
      content: { parts: [{ functionCall: { name: CHARACTER_CHECKS_TOOL_NAME, args: { checks: [{ female: '艾拉', status: 'updated' }] } } }] },
      finishReason: 'STOP',
    }],
  })]);
  const payload = { tracked_females: ['艾拉'], recent_messages: [], available_tools: REAL_TOOL_DEFINITIONS };
  await callOpenAICompatible(
    { ...SETTINGS, apiUrl: 'https://generativelanguage.googleapis.com', apiFormat: 'gemini_generate_content' },
    payload,
    'SYSTEM',
    { flow: 'tracker', nativeTools: true },
  );
  const declarations = calls[0].body.tools[0].functionDeclarations;
  assert.ok(declarations.length > 5, '追踪工具的完整清单都在');
  // Gemini 的 Schema 是 OpenAPI 子集，多一个字段整份请求就 400
  assert.doesNotMatch(JSON.stringify(declarations), /additionalProperties/);
  declarations.forEach((declaration) => {
    assert.equal(typeof declaration.name, 'string');
    if (!declaration.parameters) return;
    assert.ok(Object.keys(declaration.parameters.properties || {}).length > 0, `${declaration.name} 不该剩下空 properties`);
  });
  // 嵌套栏位与必填清单不能因为过滤而丢
  assert.ok(declarations.some((declaration) => JSON.stringify(declaration).includes('"required"')));
});

test('原生格式下模型持续没用工具：提醒一次后仍不用工具则退回文本 JSON（Gemini 只回文字也不算失败）', async () => {
  const textResult = { tool_calls: [], character_checks: [] };
  const calls = installDirectFetch([
    jsonResponse({ status: 'completed', steps: [{ type: 'model_output', content: [{ type: 'text', text: '没有变化。' }] }] }),
    jsonResponse({ status: 'completed', steps: [{ type: 'model_output', content: [{ type: 'text', text: '依然没有变化。' }] }] }),
    jsonResponse({ status: 'completed', steps: [{ type: 'model_output', content: [{ type: 'text', text: JSON.stringify(textResult) }] }] }),
  ]);
  const result = await callOpenAICompatible({ ...SETTINGS, apiUrl: 'https://gemini.example.test/v1beta', apiFormat: 'gemini_interactions' }, trackerPayload(), 'SYSTEM', { flow: 'tracker', nativeTools: true });
  assert.deepEqual(result, textResult);
  assert.equal(calls.length, 3);
  assert.ok(calls[0].body.tools);
  assert.ok(calls[1].body.tools);
  assert.equal(calls[2].body.tools, undefined);
  assert.ok(JSON.parse(calls[2].body.input.at(-1).content[0].text).available_tools, '文本协议带回工具定义');
});

test('TauriTavern 格式感知代理：tools 以 OpenAI 格式交给后端翻译，回来的 OpenAI 结构原样读', async () => {
  const calls = [];
  globalThis.__TAURITAVERN__ = {};
  globalThis.window = {};
  globalThis.document = { cookie: '' };
  globalThis.location = { origin: 'http://tauri.localhost', href: 'http://tauri.localhost/' };
  globalThis.SillyTavern = { getContext: () => null, getRequestHeaders: () => ({}) };
  globalThis.fetch = async (url, options) => {
    calls.push({ url, body: JSON.parse(options.body) });
    return jsonResponse(nativeToolResponse());
  };
  try {
    for (const apiFormat of ['openai_responses', 'claude_messages', 'gemini_interactions']) {
      calls.length = 0;
      const result = await callOpenAICompatible({ ...SETTINGS, apiFormat }, trackerPayload(), 'SYSTEM', { flow: 'tracker', nativeTools: true });
      assert.equal(calls.length, 1, apiFormat);
      assert.equal(calls[0].url, '/api/backends/chat-completions/generate');
      assert.equal(calls[0].body.custom_api_format, apiFormat);
      assert.equal(calls[0].body.tools[0].type, 'function');
      assert.equal(calls[0].body.tools[0].function.name, 'bsPassedTime');
      assert.deepEqual(result.tool_calls.map((call) => call.name), ['bsPassedTime', 'bsUpdateCharacterStatus'], apiFormat);
      assert.deepEqual(result.character_checks, [{ female: '艾拉', status: 'updated' }], apiFormat);
    }
  } finally {
    delete globalThis.__TAURITAVERN__;
  }
});

test('原版 SillyTavern 后端代理：tools 跟着转发，不再带 response_format', async () => {
  const calls = [];
  globalThis.window = {};
  globalThis.document = { cookie: 'csrf_token=test-csrf' };
  globalThis.location = { origin: 'http://localhost:8000', href: 'http://localhost:8000/' };
  globalThis.SillyTavern = { getContext: () => null, getRequestHeaders: () => ({}) };
  globalThis.fetch = async (url, options) => {
    calls.push({ url, body: JSON.parse(options.body) });
    return jsonResponse(nativeToolResponse());
  };
  const result = await callOpenAICompatible(SETTINGS, trackerPayload(), 'SYSTEM', { flow: 'tracker', nativeTools: true });
  assert.equal(calls[0].url, '/api/backends/chat-completions/generate');
  assert.equal(calls[0].body.chat_completion_source, 'custom');
  assert.deepEqual(calls[0].body.tools.map((tool) => tool.function.name).at(-1), CHARACTER_CHECKS_TOOL_NAME);
  assert.equal('response_format' in calls[0].body, false);
  assert.equal(result.tool_calls.length, 2);
});

test('追踪全流程：模型用原生工具调用回包，状态照常结算，检查清单照常记下', async () => {
  const state = await import('../scripts/state.js');
  const { runTracker } = await import('../scripts/tracker.js');
  const ctx = {
    chatId: 'native-tools-chat',
    chat: [
      { is_user: true, name: 'User', mes: '我们休息一下吧。' },
      { is_user: false, name: 'Alice', mes: '两人在旅店里休息了两个小时。', swipe_id: 0 },
    ],
    extensionSettings: {},
    saveSettingsDebounced() {},
  };
  globalThis.SillyTavern = { getContext: () => ctx };
  const settings = state.getSettings(ctx);
  Object.assign(settings, { enabled: true, apiUrl: 'https://api.example.test/v1', apiKey: 'k', model: 'tool-model', replyFormat: 'tools' });
  const ella = { ...state.createDefaultFemaleState('艾拉'), initialized: true };
  // 预设周期随机：落进经前窗口会多一次症状命名请求，钉在卵泡期开头
  Object.assign(ella.profile.base, { stage: '卵泡期', days: 0 });
  state.getChatState(ctx, settings).characters['艾拉'] = ella;
  const bodies = [];
  globalThis.fetch = async (_url, options) => {
    bodies.push(JSON.parse(options.body));
    return jsonResponse({ choices: [{ message: { tool_calls: [
      { id: 'a', type: 'function', function: { name: 'bsPassedTime', arguments: '{"hour":2}' } },
      { id: 'b', type: 'function', function: { name: CHARACTER_CHECKS_TOOL_NAME, arguments: '{"checks":[{"female":"艾拉","status":"updated"}]}' } },
    ] } }] });
  };

  await runTracker(ctx, { renderStatusPanel() {}, updateMainFlowPrompt() {} }, 'manual');

  assert.equal(bodies.length, 1);
  assert.ok(bodies[0].tools.some((tool) => tool.function.name === 'bsPassedTime'), '追踪请求带上了 tools');
  const chatState = state.getChatState(ctx, state.getSettings(ctx));
  assert.equal(chatState.minutesPassed, 120);
  assert.deepEqual(chatState.lastRawResult.tool_calls.map((call) => call.name), ['bsPassedTime']);
  assert.deepEqual(chatState.lastRawResult.character_checks, [{ female: '艾拉', status: 'updated' }]);
});

test('上游回「invalid argument」拒绝 tools 时，不退成丢掉工具定义的最小请求，而是改用完整的文本协议', async () => {
  const textResult = { tool_calls: [] };
  const calls = installDirectFetch([
    jsonResponse({ error: { message: 'Invalid argument: tools is not supported' } }, 400),
    jsonResponse(textJsonResponse(textResult)),
  ]);
  await callOpenAICompatible(SETTINGS, trackerPayload(), 'SYSTEM', { flow: 'tracker', nativeTools: true });
  assert.equal(calls.length, 2);
  assert.equal(calls[1].body.tools, undefined);
  assert.ok(JSON.parse(calls[1].body.messages.at(-1).content).available_tools, '第二个请求要带回工具定义');
});

// ---- 备装与起始着衣：一个提交工具交整份结果 ----

const REAL_SCHEMAS = Object.fromEntries(REAL_TOOL_DEFINITIONS.map((tool) => [tool.name, tool.input_schema]));
const WARDROBE_TOOL = buildWardrobePrepSubmitTool(REAL_TOOL_DEFINITIONS);
const OUTFIT_TOOL = buildStartingOutfitSubmitTool(REAL_TOOL_DEFINITIONS);
const FIT = { masking: 'medium', support: 'normal', capacity: 'loose', convenience: 'normal' };

function submitToolResponse(name, args) {
  return { choices: [{ message: { content: null, tool_calls: [
    { id: 's1', type: 'function', function: { name, arguments: JSON.stringify(args) } },
  ] }, finish_reason: 'tool_calls' }] };
}

test('备装与起始着衣的提交工具：参数沿用追踪工具的衣物定义，档位枚举一致', () => {
  assert.equal(WARDROBE_TOOL.name, 'bsSubmitWardrobePrep');
  const wardrobe = WARDROBE_TOOL.parameters;
  assert.deepEqual(wardrobe.properties.items.items, REAL_SCHEMAS.bsAddWardrobeItem.properties.item);
  assert.deepEqual(wardrobe.properties.remove.items.properties.id, REAL_SCHEMAS.bsChangeOutfit.properties.discardItemIds.items);
  assert.equal(wardrobe.properties.remove.items.properties.reason.type, 'string');
  assert.deepEqual(wardrobe.required, ['items', 'remove']);

  assert.equal(OUTFIT_TOOL.name, 'bsSubmitStartingOutfit');
  const current = OUTFIT_TOOL.parameters.properties.currentOutfit;
  assert.deepEqual(current.properties.main, REAL_SCHEMAS.bsChangeOutfit.properties.main);
  assert.deepEqual(current.properties.accessories, REAL_SCHEMAS.bsChangeOutfit.properties.accessories);
  assert.deepEqual(current.properties.wearState, REAL_SCHEMAS.bsChangeOutfit.properties.wearState);
  assert.equal(current.properties.nude.type, 'boolean');
  assert.deepEqual(OUTFIT_TOOL.parameters.required, ['currentOutfit']);

  assert.equal(buildWardrobePrepSubmitTool([]), null, '找不到衣物定义就不提供工具');
  assert.equal(buildStartingOutfitSubmitTool([]), null);
});

test('备装：选了工具调用时只带一个提交工具，调用的参数就是结果', async () => {
  const prep = { items: [{ name: '孕妇连衣裙', note: '浅蓝棉质', slot: 'main', fitProfile: FIT }], remove: [{ id: 3, reason: '孕后期穿不下' }] };
  const calls = installDirectFetch([jsonResponse(submitToolResponse(WARDROBE_TOOL.name, prep))]);
  const result = await callOpenAICompatible(SETTINGS, { target_character: '艾拉', existing_wardrobe: null }, 'SYSTEM', { flow: 'wardrobe', nativeSubmitTool: WARDROBE_TOOL });
  assert.deepEqual(result, prep);
  assert.equal(calls.length, 1);
  const body = calls[0].body;
  assert.deepEqual(body.tools.map((tool) => tool.function.name), [WARDROBE_TOOL.name]);
  assert.deepEqual(body.tools[0].function.parameters, WARDROBE_TOOL.parameters);
  assert.match(body.messages[0].content, /^SYSTEM/);
  assert.match(body.messages[0].content, new RegExp(WARDROBE_TOOL.name));
  assert.equal(JSON.parse(body.messages.at(-1).content).target_character, '艾拉', '用户消息照旧');
});

test('提交工具：没选工具调用不带 tools；模型直接回 JSON 照用；回一段话退回文本请求', async () => {
  const prep = { items: [], remove: [{ id: 2, reason: '撑破了' }] };
  const payload = { target_character: '艾拉' };
  const off = installDirectFetch([jsonResponse(textJsonResponse(prep))]);
  await callOpenAICompatible({ ...SETTINGS, replyFormat: 'plain' }, payload, 'SYSTEM', { flow: 'wardrobe', nativeSubmitTool: WARDROBE_TOOL });
  assert.equal(off.length, 1);
  assert.equal(off[0].body.tools, undefined);
  assert.equal(off[0].body.messages[0].content, 'SYSTEM');

  const jsonReply = installDirectFetch([jsonResponse(textJsonResponse(prep))]);
  assert.deepEqual(await callOpenAICompatible(SETTINGS, payload, 'SYSTEM', { flow: 'wardrobe', nativeSubmitTool: WARDROBE_TOOL }), prep);
  assert.equal(jsonReply.length, 1);

  const prose = installDirectFetch([
    jsonResponse({ choices: [{ message: { content: '好的，我来整理衣柜。' } }] }),
    jsonResponse(textJsonResponse(prep)),
  ]);
  assert.deepEqual(await callOpenAICompatible(SETTINGS, payload, 'SYSTEM', { flow: 'wardrobe', nativeSubmitTool: WARDROBE_TOOL }), prep);
  assert.equal(prose.length, 2);
  assert.equal(prose[1].body.tools, undefined);
  assert.equal(prose[1].body.messages[0].content, 'SYSTEM', '文本请求用原本的系统提示词');
});

test('多轮第 2 步被上游 400 拒收只让追踪改用文本；首轮拒绝 tools 则其他流程也改用文本', async () => {
  installDirectFetch([
    jsonResponse({ choices: [{ message: { tool_calls: [{ id: 'c1', type: 'function', function: { name: 'bsPassedTime', arguments: '{"hour":1}' } }] } }] }),
    jsonResponse({ error: { message: 'tool role is not supported' } }, 400),
    jsonResponse(textJsonResponse({ tool_calls: [], character_checks: [] })),
  ]);
  await callOpenAICompatible(SETTINGS, trackerPayload(), 'SYSTEM', { flow: 'tracker', nativeTools: true });
  const prep = { items: [], remove: [] };
  const wardrobe = installDirectFetch([jsonResponse(submitToolResponse(WARDROBE_TOOL.name, prep))]);
  await callOpenAICompatible(SETTINGS, { target_character: '艾拉' }, 'SYSTEM', { flow: 'wardrobe', nativeSubmitTool: WARDROBE_TOOL });
  assert.ok(wardrobe[0].body.tools, '同一个模型的单次备装提交工具照样先试');
  const trackerAgain = installDirectFetch([jsonResponse(textJsonResponse({ tool_calls: [], character_checks: [] }))]);
  await callOpenAICompatible(SETTINGS, trackerPayload(), 'SYSTEM', { flow: 'tracker', nativeTools: true });
  assert.equal(trackerAgain[0].body.tools, undefined, '追踪在本次会话直接走文本');

  __nativeToolsDisabledForTest.clear();
  installDirectFetch([
    jsonResponse({ error: { message: 'tools is not supported' } }, 400),
    jsonResponse(textJsonResponse(prep)),
  ]);
  await callOpenAICompatible(SETTINGS, { target_character: '艾拉' }, 'SYSTEM', { flow: 'wardrobe', nativeSubmitTool: WARDROBE_TOOL });
  const tracker = installDirectFetch([jsonResponse(textJsonResponse({ tool_calls: [] }))]);
  await callOpenAICompatible(SETTINGS, trackerPayload(), 'SYSTEM', { flow: 'tracker', nativeTools: true });
  assert.equal(tracker.length, 1);
  assert.equal(tracker[0].body.tools, undefined, '上游不认 tools，追踪也直接走文本');
});

test('备装与起始着衣全流程：请求带上提交工具，回来的结果照常校验', async () => {
  const state = await import('../scripts/state.js');
  const { runRegistryOutfitInference, runRegistryWardrobeInference } = await import('../scripts/registry.js');
  const ctx = {
    chatId: 'native-submit-chat',
    name1: '雷恩',
    name2: '艾拉',
    characterId: 0,
    characters: [{ name: '艾拉', description: '旅行中的冒险者', avatar: 'ella.png' }],
    chat: [{ is_user: true, name: '雷恩', mes: '去成衣店看看吧。' }],
    extensionSettings: {},
    saveSettingsDebounced() {},
  };
  globalThis.SillyTavern = { getContext: () => ctx };
  const settings = state.getSettings(ctx);
  Object.assign(settings, { apiUrl: 'https://api.example.test/v1', apiKey: 'k', model: 'tool-model', replyFormat: 'tools' });
  state.getChatState(ctx, settings).characters['艾拉'] = { ...state.createDefaultFemaleState('艾拉'), initialized: true };
  const outfit = { nude: false, main: { name: '旅行斗篷套装', note: '深绿羊毛', parts: ['斗篷', '长裙'], fitProfile: FIT }, accessories: [], wearState: '整齐' };
  const prep = { items: [{ name: '孕妇连衣裙', note: '浅蓝棉质', slot: 'main', fitProfile: FIT }], remove: [] };
  const bodies = [];
  globalThis.fetch = async (_url, options) => {
    const body = JSON.parse(options.body);
    bodies.push(body);
    const name = body.tools?.[0]?.function?.name;
    return jsonResponse(name === OUTFIT_TOOL.name
      ? submitToolResponse(name, { currentOutfit: outfit })
      : submitToolResponse(name, prep));
  };

  assert.deepEqual(await runRegistryOutfitInference(ctx, { targetName: '艾拉' }), outfit);
  assert.deepEqual(await runRegistryWardrobeInference(ctx, { targetName: '艾拉' }), prep);
  assert.deepEqual(bodies.map((body) => body.tools.map((tool) => tool.function.name)), [[OUTFIT_TOOL.name], [WARDROBE_TOOL.name]]);
});

// ---- PR #18 审查：参数坏了整批退回；本次会话记忆分 API 格式 ----

function brokenArgsResponse(passedTimeArgs, checksArgs) {
  return { choices: [{ message: { content: null, tool_calls: [
    { id: 'c1', type: 'function', function: { name: 'bsPassedTime', arguments: passedTimeArgs } },
    { id: 'c2', type: 'function', function: { name: CHARACTER_CHECKS_TOOL_NAME, arguments: checksArgs } },
  ] }, finish_reason: 'tool_calls' }] };
}

test('追踪：任一工具参数解析不了（即使同轮交了检查清单）也不结束，把错误返给模型让下一步修正', async () => {
  const goodChecks = '{"checks":[{"female":"艾拉","status":"updated"}]}';
  // 1) 动作工具参数坏了 + 同轮交了检查清单 -> 不结束，第 2 步模型补交正确的动作与检查清单后成功
  const calls1 = installDirectFetch([
    jsonResponse(brokenArgsResponse('{"hour":', goodChecks)),
    jsonResponse(nativeToolResponse()),
  ]);
  const res1 = await callOpenAICompatible(SETTINGS, trackerPayload(), 'SYSTEM', { flow: 'tracker', nativeTools: true });
  assert.equal(calls1.length, 2);
  assert.ok(calls1[1].body.tools, '仍在多轮工具调用中，没有立刻退回文本');
  const toolMsgs1 = calls1[1].body.messages.filter((m) => m.role === 'tool');
  assert.equal(toolMsgs1.length, 2);
  assert.equal(JSON.parse(toolMsgs1[0].content).ok, false);
  assert.equal(JSON.parse(toolMsgs1[1].content).finished, false);
  assert.deepEqual(res1.tool_calls.map((c) => c.name), ['bsPassedTime', 'bsUpdateCharacterStatus']);
  assert.equal(__nativeToolsDisabledForTest.size, 0);

  // 2) 检查清单参数坏了 -> 同样不结束，把错误返给模型；第 2 步只补交检查清单即可完成且保留第 1 步已执行的动作
  const calls2 = installDirectFetch([
    jsonResponse(brokenArgsResponse('{"hour":2}', '{"checks":[{"female":')),
    jsonResponse({ choices: [{ message: { tool_calls: [
      { id: 'c3', type: 'function', function: { name: CHARACTER_CHECKS_TOOL_NAME, arguments: goodChecks } },
    ] } }] }),
  ]);
  const res2 = await callOpenAICompatible(SETTINGS, trackerPayload(), 'SYSTEM', { flow: 'tracker', nativeTools: true });
  assert.equal(calls2.length, 2);
  assert.deepEqual(res2, {
    tool_calls: [{ name: 'bsPassedTime', arguments: { hour: 2 } }],
    character_checks: [{ female: '艾拉', status: 'updated' }],
  });
  assert.equal(__nativeToolsDisabledForTest.size, 0);
});

test('追踪全流程：工具参数坏了时由文本请求补上，时间照常推进', async () => {
  const state = await import('../scripts/state.js');
  const { runTracker } = await import('../scripts/tracker.js');
  const ctx = {
    chatId: 'native-tools-broken-args',
    chat: [
      { is_user: true, name: 'User', mes: '我们休息一下吧。' },
      { is_user: false, name: 'Alice', mes: '两人在旅店里休息了两个小时。', swipe_id: 0 },
    ],
    extensionSettings: {},
    saveSettingsDebounced() {},
  };
  globalThis.SillyTavern = { getContext: () => ctx };
  const settings = state.getSettings(ctx);
  Object.assign(settings, { enabled: true, apiUrl: 'https://api.example.test/v1', apiKey: 'k', model: 'tool-model', replyFormat: 'tools' });
  const ella = { ...state.createDefaultFemaleState('艾拉'), initialized: true };
  // 预设周期随机：落进经前窗口会多一次症状命名请求，钉在卵泡期开头
  Object.assign(ella.profile.base, { stage: '卵泡期', days: 0 });
  state.getChatState(ctx, settings).characters['艾拉'] = ella;
  const replies = [
    brokenArgsResponse('{"hour":', '{"checks":[{"female":"艾拉","status":"updated"}]}'),
    textJsonResponse({ tool_calls: [{ name: 'bsPassedTime', arguments: { hour: 2 } }], character_checks: [{ female: '艾拉', status: 'updated' }] }),
  ];
  let index = 0;
  globalThis.fetch = async () => jsonResponse(replies[Math.min(index++, replies.length - 1)]);

  await runTracker(ctx, { renderStatusPanel() {}, updateMainFlowPrompt() {} }, 'manual');

  assert.equal(index, 2);
  assert.equal(state.getChatState(ctx, state.getSettings(ctx)).minutesPassed, 120);
});

test('不接受工具的记忆分 API 格式：同一个网关的 Chat Completions 拒过工具，换成 Claude Messages 照样先试', async () => {
  installDirectFetch([
    jsonResponse({ error: { message: 'tools is not supported' } }, 400),
    jsonResponse(textJsonResponse({ tool_calls: [] })),
  ]);
  await callOpenAICompatible(SETTINGS, trackerPayload(), 'SYSTEM', { flow: 'tracker', nativeTools: true });
  assert.equal(__nativeToolsDisabledForTest.size, 1);

  const sameFormat = installDirectFetch([jsonResponse(textJsonResponse({ tool_calls: [] }))]);
  await callOpenAICompatible(SETTINGS, trackerPayload(), 'SYSTEM', { flow: 'tracker', nativeTools: true });
  assert.equal(sameFormat[0].body.tools, undefined, '同一个格式仍记得');

  const claude = installDirectFetch([jsonResponse({
    content: [{ type: 'tool_use', id: 't1', name: CHARACTER_CHECKS_TOOL_NAME, input: { checks: [] } }],
  })]);
  await callOpenAICompatible({ ...SETTINGS, apiFormat: 'claude_messages' }, trackerPayload(), 'SYSTEM', { flow: 'tracker', nativeTools: true });
  assert.ok(claude[0].body.tools, '换了 API 格式是另一条路，照样先试工具');
});

// ---- 多轮工具调用：上限退回、五种 API 格式多轮序列化、暂存态全流程 ----

test('多轮工具调用：超过最大步数上限仍未调用完成工具才退回文本 JSON，且不禁用工具', async () => {
  const stepReply = jsonResponse({ choices: [{ message: { tool_calls: [
    { id: 'loop', type: 'function', function: { name: 'bsPassedTime', arguments: '{"hour":1}' } },
  ] } }] });
  const textResult = { tool_calls: [{ name: 'bsPassedTime', arguments: { hour: 2 } }], character_checks: [] };
  const calls = installDirectFetch([
    ...Array.from({ length: MAX_NATIVE_TOOL_TURNS }, () => stepReply),
    jsonResponse(textJsonResponse(textResult)),
  ]);
  const result = await callOpenAICompatible(SETTINGS, trackerPayload(), 'SYSTEM', { flow: 'tracker', nativeTools: true });
  assert.deepEqual(result, textResult);
  assert.equal(calls.length, MAX_NATIVE_TOOL_TURNS + 1);
  // 倒数第二轮回执附带提示，提醒下一轮是最后一次机会
  const penultimateToolMsg = calls[MAX_NATIVE_TOOL_TURNS - 1].body.messages.at(-1);
  assert.equal(penultimateToolMsg.role, 'tool');
  assert.match(JSON.parse(penultimateToolMsg.content).hint, new RegExp(CHARACTER_CHECKS_TOOL_NAME));
  assert.equal(calls.at(-1).body.tools, undefined, '达上限后改走文本 JSON');
  assert.equal(__nativeToolsDisabledForTest.size, 0, '达上限不记为停用工具');
});

test('多轮工具调用：OpenAI Responses / Claude Messages / Gemini Interactions / Google AI Studio 四种原生格式多轮回传', async () => {
  // 1) OpenAI Responses
  const respCalls = installDirectFetch([
    jsonResponse({ status: 'completed', output: [{ type: 'function_call', call_id: 'rc_1', name: 'bsPassedTime', arguments: '{"hour":1}' }] }),
    jsonResponse({ status: 'completed', output: [{ type: 'function_call', call_id: 'rc_2', name: CHARACTER_CHECKS_TOOL_NAME, arguments: '{"checks":[{"female":"艾拉","status":"updated"}]}' }] }),
  ]);
  const respResult = await callOpenAICompatible({ ...SETTINGS, apiFormat: 'openai_responses' }, trackerPayload(), 'SYSTEM', { flow: 'tracker', nativeTools: true });
  assert.equal(respCalls.length, 2);
  assert.deepEqual(respResult.tool_calls, [{ name: 'bsPassedTime', arguments: { hour: 1 } }]);
  assert.equal(respCalls[1].body.input.at(-2).type, 'function_call');
  assert.equal(respCalls[1].body.input.at(-2).call_id, 'rc_1');
  assert.equal(respCalls[1].body.input.at(-1).type, 'function_call_output');
  assert.equal(respCalls[1].body.input.at(-1).call_id, 'rc_1');

  // 2) Claude Messages（保留 thinking 块并合并 tool_result 到单条 user 消息）
  const claudeCalls = installDirectFetch([
    jsonResponse({
      content: [
        { type: 'thinking', thinking: '先推进时间', signature: 'sig-1' },
        { type: 'tool_use', id: 'tu_1', name: 'bsPassedTime', input: { hour: 1 } },
        { type: 'tool_use', id: 'tu_2', name: 'bsUpdateCharacterStatus', input: { female: '艾拉', options: { libido: 3 } } },
      ],
      stop_reason: 'tool_use',
    }),
    jsonResponse({
      content: [{ type: 'tool_use', id: 'tu_3', name: CHARACTER_CHECKS_TOOL_NAME, input: { checks: [{ female: '艾拉', status: 'updated' }] } }],
      stop_reason: 'tool_use',
    }),
  ]);
  const claudeResult = await callOpenAICompatible({ ...SETTINGS, apiFormat: 'claude_messages' }, trackerPayload(), 'SYSTEM', { flow: 'tracker', nativeTools: true });
  assert.equal(claudeCalls.length, 2);
  assert.equal(claudeResult.tool_calls.length, 2);
  const claudeAssistant = claudeCalls[1].body.messages.at(-2);
  assert.equal(claudeAssistant.role, 'assistant');
  assert.equal(claudeAssistant.content[0].type, 'thinking');
  assert.equal(claudeAssistant.content[0].signature, 'sig-1');
  const claudeUserToolResult = claudeCalls[1].body.messages.at(-1);
  assert.equal(claudeUserToolResult.role, 'user');
  assert.equal(claudeUserToolResult.content.length, 2);
  assert.equal(claudeUserToolResult.content[0].type, 'tool_result');
  assert.equal(claudeUserToolResult.content[0].tool_use_id, 'tu_1');
  assert.equal(claudeUserToolResult.content[1].tool_use_id, 'tu_2');

  // 3) Gemini Interactions
  const interCalls = installDirectFetch([
    jsonResponse({ status: 'requires_action', steps: [{ type: 'function_call', id: 'gi_1', name: 'bsPassedTime', arguments: { hour: 2 } }] }),
    jsonResponse({ status: 'requires_action', steps: [{ type: 'function_call', id: 'gi_2', name: CHARACTER_CHECKS_TOOL_NAME, arguments: { checks: [{ female: '艾拉', status: 'updated' }] } }] }),
  ]);
  const interResult = await callOpenAICompatible({ ...SETTINGS, apiUrl: 'https://gemini.example.test/v1beta', apiFormat: 'gemini_interactions' }, trackerPayload(), 'SYSTEM', { flow: 'tracker', nativeTools: true });
  assert.equal(interCalls.length, 2);
  assert.deepEqual(interResult.tool_calls, [{ name: 'bsPassedTime', arguments: { hour: 2 } }]);
  assert.equal(interCalls[1].body.input.at(-2).type, 'function_call');
  assert.equal(interCalls[1].body.input.at(-1).type, 'function_result');
  assert.equal(interCalls[1].body.input.at(-1).call_id, 'gi_1');
  assert.equal(interCalls[1].body.input.at(-1).name, 'bsPassedTime');

  // 4) Google AI Studio（保留 thoughtSignature 并把 functionResponse 合并进 user）
  const studioCalls = installDirectFetch([
    jsonResponse({
      candidates: [{
        content: {
          role: 'model',
          parts: [
            { functionCall: { name: 'bsPassedTime', args: { hour: 2 } }, thoughtSignature: 'tsig-abc' },
          ],
        },
        finishReason: 'STOP',
      }],
    }),
    jsonResponse({
      candidates: [{
        content: {
          role: 'model',
          parts: [
            { functionCall: { name: CHARACTER_CHECKS_TOOL_NAME, args: { checks: [{ female: '艾拉', status: 'updated' }] } } },
          ],
        },
        finishReason: 'STOP',
      }],
    }),
  ]);
  const studioResult = await callOpenAICompatible(
    { ...SETTINGS, apiUrl: 'https://generativelanguage.googleapis.com', apiFormat: 'gemini_generate_content' },
    trackerPayload(),
    'SYSTEM',
    { flow: 'tracker', nativeTools: true },
  );
  assert.equal(studioCalls.length, 2);
  assert.deepEqual(studioResult.tool_calls, [{ name: 'bsPassedTime', arguments: { hour: 2 } }]);
  const modelTurn = studioCalls[1].body.contents.at(-2);
  assert.equal(modelTurn.role, 'model');
  assert.equal(modelTurn.parts[0].thoughtSignature, 'tsig-abc');
  const userTurn = studioCalls[1].body.contents.at(-1);
  assert.equal(userTurn.role, 'user');
  assert.equal(userTurn.parts[0].functionResponse.name, 'bsPassedTime');
  assert.equal(userTurn.parts[0].functionResponse.response.applied, true);
});

test('追踪全流程多轮纠错：第 1 步未先 insert 就 deposit 收到真实跳过回执，第 2 步自纠后成功落盘；同时离场角色重返时回传完整状态', async () => {
  const state = await import('../scripts/state.js');
  const { runTracker } = await import('../scripts/tracker.js');
  const ctx = {
    chatId: 'native-tools-multiturn-real',
    chat: [
      { is_user: true, name: 'User', mes: '幕外子回来了，之后发生了亲密互动。' },
      { is_user: false, name: 'Alice', mes: '两人亲密了一番，幕外子也赶回旅店会合。', swipe_id: 0 },
    ],
    extensionSettings: {},
    saveSettingsDebounced() {},
  };
  globalThis.SillyTavern = { getContext: () => ctx };
  const settings = state.getSettings(ctx);
  Object.assign(settings, { enabled: true, apiUrl: 'https://api.example.test/v1', apiKey: 'k', model: 'tool-model', replyFormat: 'tools' });
  const ella = { ...state.createDefaultFemaleState('艾拉'), initialized: true };
  Object.assign(ella.profile.base, { stage: '卵泡期', days: 0 });
  const offscreen = { ...state.createDefaultFemaleState('幕外子'), initialized: true };
  Object.assign(offscreen.profile.base, { stage: '黄体期', days: 2, isHere: false, vitality: 65 });
  const chatState = state.getChatState(ctx, settings);
  chatState.characters['艾拉'] = ella;
  chatState.characters['幕外子'] = offscreen;

  const bodies = [];
  const replies = [
    // 第 1 步：忘记先 insert 直接 deposit（应被真实引擎跳过）+ 把幕外子设回在场（应返回她的完整状态投影）
    { choices: [{ message: { tool_calls: [
      { id: 't1', type: 'function', function: { name: 'bsAddSperm', arguments: JSON.stringify({ female: '艾拉', male: '雷恩', race: '人类', action: 'deposit', amount: 20 }) } },
      { id: 't2', type: 'function', function: { name: 'bsSetCharacterPresence', arguments: JSON.stringify({ female: '幕外子', isPresent: true }) } },
    ] } }] },
    // 第 2 步：看到回执后补上 insert -> deposit，并更新幕外子活力，再提交检查清单结束
    { choices: [{ message: { tool_calls: [
      { id: 't3', type: 'function', function: { name: 'bsAddSperm', arguments: JSON.stringify({ female: '艾拉', male: '雷恩', race: '人类', action: 'insert', amount: 0 }) } },
      { id: 't4', type: 'function', function: { name: 'bsAddSperm', arguments: JSON.stringify({ female: '艾拉', male: '雷恩', race: '人类', action: 'deposit', amount: 20 }) } },
      { id: 't5', type: 'function', function: { name: 'bsUpdateCharacterStatus', arguments: JSON.stringify({ female: '幕外子', options: { vitality: -10 } }) } },
      { id: 't6', type: 'function', function: { name: CHARACTER_CHECKS_TOOL_NAME, arguments: JSON.stringify({ checks: [{ female: '艾拉', status: 'updated' }, { female: '幕外子', status: 'updated' }] }) } },
    ] } }] },
  ];
  globalThis.fetch = async (_url, options) => {
    bodies.push(JSON.parse(options.body));
    return jsonResponse(replies[Math.min(bodies.length - 1, replies.length - 1)]);
  };

  await runTracker(ctx, { renderStatusPanel() {}, updateMainFlowPrompt() {} }, 'manual');

  assert.equal(bodies.length, 2);
  const step2Tools = bodies[1].messages.filter((m) => m.role === 'tool');
  assert.equal(step2Tools.length, 2);
  const spermFeedback = JSON.parse(step2Tools[0].content);
  assert.equal(spermFeedback.applied, false, '第 1 步未 insert 的 deposit 收到真实跳过回执');
  const presenceFeedback = JSON.parse(step2Tools[1].content);
  assert.equal(presenceFeedback.applied, true);
  assert.equal(presenceFeedback.character_state.profile.base.vitality, 65, '离场角色设回在场时顺带返回她的完整状态投影');

  const finalState = state.getChatState(ctx, state.getSettings(ctx));
  assert.equal(finalState.characters['艾拉'].profile.base.sperms[0].value, 20);
  assert.equal(finalState.characters['幕外子'].profile.base.isHere, true);
  assert.equal(finalState.characters['幕外子'].profile.base.vitality, 55);
});

test('追踪全流程暂存态隔离：多轮途中楼层被改写时整份暂存结果作废，真实 chatState 丝毫未动', async () => {
  const state = await import('../scripts/state.js');
  const { runTracker } = await import('../scripts/tracker.js');
  const ctx = {
    chatId: 'native-tools-discard-staged',
    chat: [
      { is_user: true, name: 'User', mes: '休息一下。' },
      { is_user: false, name: 'Alice', mes: '两人休息了三小时。', swipe_id: 0 },
    ],
    extensionSettings: {},
    saveSettingsDebounced() {},
  };
  globalThis.SillyTavern = { getContext: () => ctx };
  const settings = state.getSettings(ctx);
  Object.assign(settings, { enabled: true, apiUrl: 'https://api.example.test/v1', apiKey: 'k', model: 'tool-model', replyFormat: 'tools' });
  const ella = { ...state.createDefaultFemaleState('艾拉'), initialized: true };
  Object.assign(ella.profile.base, { stage: '卵泡期', days: 0 });
  state.getChatState(ctx, settings).characters['艾拉'] = ella;

  let callNum = 0;
  globalThis.fetch = async () => {
    callNum += 1;
    if (callNum === 1) {
      return jsonResponse({ choices: [{ message: { tool_calls: [
        { id: 'c1', type: 'function', function: { name: 'bsPassedTime', arguments: '{"hour":3}' } },
      ] } }] });
    }
    // 第 2 步返回前模拟用户改写了该楼正文
    ctx.chat[1].mes = '用户在中途改写了这一楼！';
    return jsonResponse({ choices: [{ message: { tool_calls: [
      { id: 'c2', type: 'function', function: { name: CHARACTER_CHECKS_TOOL_NAME, arguments: '{"checks":[{"female":"艾拉","status":"updated"}]}' } },
    ] } }] });
  };

  const outcome = await runTracker(ctx, { renderStatusPanel() {}, updateMainFlowPrompt() {} }, 'manual');
  assert.equal(outcome.reason, 'message_changed_during_run');
  assert.equal(state.getChatState(ctx, state.getSettings(ctx)).minutesPassed, 0, '真实状态未被暂存执行污染');
});

test('追踪全流程暂存态隔离：多轮第 2 步被上游 400 拒绝并退回文本 JSON 时，第 1 步暂存的时间推进不会叠加', async () => {
  const state = await import('../scripts/state.js');
  const { runTracker } = await import('../scripts/tracker.js');
  const ctx = {
    chatId: 'native-tools-fallback-staged',
    chat: [
      { is_user: true, name: 'User', mes: '休息一小时。' },
      { is_user: false, name: 'Alice', mes: '两人休息了一小时。', swipe_id: 0 },
    ],
    extensionSettings: {},
    saveSettingsDebounced() {},
  };
  globalThis.SillyTavern = { getContext: () => ctx };
  const settings = state.getSettings(ctx);
  Object.assign(settings, { enabled: true, apiUrl: 'https://api.example.test/v1', apiKey: 'k', model: 'tool-model', replyFormat: 'tools' });
  const ella = { ...state.createDefaultFemaleState('艾拉'), initialized: true };
  Object.assign(ella.profile.base, { stage: '卵泡期', days: 0 });
  state.getChatState(ctx, settings).characters['艾拉'] = ella;

  const replies = [
    jsonResponse({ choices: [{ message: { tool_calls: [
      { id: 'c1', type: 'function', function: { name: 'bsPassedTime', arguments: '{"hour":5}' } },
    ] } }] }),
    jsonResponse({ error: { message: 'role tool unsupported' } }, 400),
    jsonResponse(textJsonResponse({ tool_calls: [{ name: 'bsPassedTime', arguments: { hour: 1 } }], character_checks: [{ female: '艾拉', status: 'updated' }] })),
  ];
  let idx = 0;
  globalThis.fetch = async () => replies[Math.min(idx++, replies.length - 1)];

  await runTracker(ctx, { renderStatusPanel() {}, updateMainFlowPrompt() {} }, 'manual');
  assert.equal(idx, 3);
  assert.equal(state.getChatState(ctx, state.getSettings(ctx)).minutesPassed, 60, '只应用文本退回的 1 小时，不叠加第 1 步暂存的 5 小时');
});

// ---- PR #20 Review 修复验证 ----

test('畸形工具参数回传包成合法 JSON；若紧接着仍遇 400 不整场停用工具', async () => {
  const textResult = { tool_calls: [{ name: 'bsPassedTime', arguments: { hour: 2 } }], character_checks: [{ female: '艾拉', status: 'updated' }] };
  const calls = installDirectFetch([
    jsonResponse({ choices: [{ message: { tool_calls: [
      { id: 'bad1', type: 'function', function: { name: 'bsPassedTime', arguments: '{"hour":' } },
    ] } }] }),
    jsonResponse({ error: { message: 'invalid tool call history' } }, 400),
    jsonResponse(textJsonResponse(textResult)),
  ]);
  const result = await callOpenAICompatible(SETTINGS, trackerPayload(), 'SYSTEM', { flow: 'tracker', nativeTools: true });
  assert.deepEqual(result, textResult);
  assert.equal(calls.length, 3);
  const echoedAssistant = calls[1].body.messages.find((m) => m.role === 'assistant');
  assert.doesNotThrow(() => JSON.parse(echoedAssistant.tool_calls[0].function.arguments), '回传的 arguments 必须是合法 JSON');
  assert.equal(JSON.parse(echoedAssistant.tool_calls[0].function.arguments)._invalid_raw_arguments, '{"hour":');
  assert.equal(__nativeToolsDisabledForTest.size, 0, '上一轮有非法参数导致的 400 不应整场禁用原生工具');
});

test('多轮工具耗尽退回文本后，同一次调用的全局重试直接走文本，不重复重跑多轮工具', async () => {
  const textResult = { tool_calls: [], character_checks: [] };
  const calls = installDirectFetch([
    jsonResponse({ choices: [{ message: { content: '第一句纯文本' } }] }),
    jsonResponse({ choices: [{ message: { content: '第二句纯文本' } }] }),
    jsonResponse({ error: { message: 'upstream 500' } }, 500),
    jsonResponse(textJsonResponse(textResult)),
  ]);
  const result = await callOpenAICompatible(SETTINGS, trackerPayload(), 'SYSTEM', { flow: 'tracker', nativeTools: true });
  assert.deepEqual(result, textResult);
  assert.equal(calls.length, 4);
  assert.ok(calls[0].body.tools);
  assert.ok(calls[1].body.tools);
  assert.equal(calls[2].body.tools, undefined, '第 1 次全局尝试退回文本');
  assert.equal(calls[3].body.tools, undefined, '第 2 次全局重试直接走文本，不再重跑多轮工具');
});

test('跨轮 fetusIndex 锚定初始快照：第 1 步移除第 0 胎后，第 2 步仍能用 fetusIndex=1 操作原第 1 胎', async () => {
  const state = await import('../scripts/state.js');
  const { runTracker } = await import('../scripts/tracker.js');
  const ctx = {
    chatId: 'native-tools-fetus-index-anchor',
    chat: [
      { is_user: true, name: 'User', mes: '失去了一胎，她轻轻抚摸剩下的孩子。' },
      { is_user: false, name: 'Alice', mes: '她流掉了第一胎，随后轻声安抚腹中留下的那一胎。', swipe_id: 0 },
    ],
    extensionSettings: {},
    saveSettingsDebounced() {},
  };
  globalThis.SillyTavern = { getContext: () => ctx };
  const settings = state.getSettings(ctx);
  Object.assign(settings, { enabled: true, apiUrl: 'https://api.example.test/v1', apiKey: 'k', model: 'tool-model', replyFormat: 'tools' });
  const ella = { ...state.createDefaultFemaleState('艾拉'), initialized: true };
  ella.profile.base.stage = '孕中期';
  ella.profile.base.days = 150;
  ella.profile.pregnant = {
    pregnantDays: 150,
    effectivePregnantDays: 150,
    fetusesCount: 2,
    fetalEnergyDrain: 1,
    amnionDurability: 100,
    fetuses: [
      { embryoId: 101, fathers: '雷恩', race: '人类', gender: '女', embryoType: '胎生', weight: 1, tendencyAngle: 0, affinity: 0 },
      { embryoId: 102, fathers: '雷恩', race: '人类', gender: '男', embryoType: '胎生', weight: 1, tendencyAngle: 0, affinity: 0 },
    ],
  };
  state.getChatState(ctx, settings).characters['艾拉'] = ella;

  const bodies = [];
  const replies = [
    { choices: [{ message: { tool_calls: [
      { id: 'c1', type: 'function', function: { name: 'bsAbortion', arguments: JSON.stringify({ female: '艾拉', fetusIndex: 0, purpose: 'miscarriage', force: true }) } },
    ] } }] },
    { choices: [{ message: { tool_calls: [
      { id: 'c2', type: 'function', function: { name: 'bsFetalEvent', arguments: JSON.stringify({ female: '艾拉', fetusIndex: 1, time: '第1天', kind: 'bonding', change: 'slight_increase', content: '轻声安抚腹中胎儿' }) } },
      { id: 'c3', type: 'function', function: { name: CHARACTER_CHECKS_TOOL_NAME, arguments: JSON.stringify({ checks: [{ female: '艾拉', status: 'updated' }] }) } },
    ] } }] },
  ];
  globalThis.fetch = async (_url, options) => {
    bodies.push(JSON.parse(options.body));
    return jsonResponse(replies[Math.min(bodies.length - 1, replies.length - 1)]);
  };

  await runTracker(ctx, { renderStatusPanel() {}, updateMainFlowPrompt() {} }, 'manual');
  const finalState = state.getChatState(ctx, state.getSettings(ctx));
  const remaining = finalState.characters['艾拉'].profile.pregnant.fetuses;
  assert.equal(remaining.length, 1);
  assert.equal(remaining[0].embryoId, 102);
  assert.ok(remaining[0].affinity > 0, '第 2 步传入的 fetusIndex=1 应准确重映射到幸存的原第 1 胎（embryoId=102）');
});

test('多轮并发修改保护与原型安全：中途手动改活力或注册新角色时直接作废暂存结果、不重跑旧工具，且保留 sires null 原型', async () => {
  const state = await import('../scripts/state.js');
  const { runTracker } = await import('../scripts/tracker.js');

  // 场景 1：第二轮前用户手动把艾拉活力从 65 改成 52，且新注册了贝拉 -> 检测到冲突后直接作废，绝不覆写也不重跑
  const ctx1 = {
    chatId: 'native-tools-concurrent-edit-1',
    chat: [
      { is_user: true, name: 'User', mes: '休息一小时。' },
      { is_user: false, name: 'Alice', mes: '两人休息了一小时。', swipe_id: 0 },
    ],
    extensionSettings: {},
    saveSettingsDebounced() {},
  };
  globalThis.SillyTavern = { getContext: () => ctx1 };
  const settings1 = state.getSettings(ctx1);
  Object.assign(settings1, { enabled: true, apiUrl: 'https://api.example.test/v1', apiKey: 'k', model: 'tool-model', replyFormat: 'tools' });
  const ella1 = { ...state.createDefaultFemaleState('艾拉'), initialized: true };
  Object.assign(ella1.profile.base, { stage: '卵泡期', days: 0, vitality: 65 });
  const chatState1 = state.getChatState(ctx1, settings1);
  chatState1.characters['艾拉'] = ella1;
  chatState1.sires['雷恩'] = { name: '雷恩', race: '人类', age: 25 };
  chatState1.saveRevision = 10;

  let callNum1 = 0;
  globalThis.fetch = async () => {
    callNum1 += 1;
    if (callNum1 === 1) {
      return jsonResponse({ choices: [{ message: { tool_calls: [
        { id: 'c1', type: 'function', function: { name: 'bsPassedTime', arguments: '{"hour":1}' } },
      ] } }] });
    }
    const live = state.getChatState(ctx1, state.getSettings(ctx1));
    live.characters['艾拉'].profile.base.vitality = 52;
    live.characters['贝拉'] = { ...state.createDefaultFemaleState('贝拉'), initialized: true };
    live.saveRevision = 15;
    return jsonResponse({ choices: [{ message: { tool_calls: [
      { id: 'c2', type: 'function', function: { name: CHARACTER_CHECKS_TOOL_NAME, arguments: '{"checks":[{"female":"艾拉","status":"updated"}]}' } },
    ] } }] });
  };

  const outcome1 = await runTracker(ctx1, { renderStatusPanel() {}, updateMainFlowPrompt() {} }, 'manual');
  const finalState1 = state.getChatState(ctx1, state.getSettings(ctx1));
  assert.equal(outcome1.skipped, true);
  assert.equal(outcome1.reason, 'concurrent_state_change');
  assert.equal(finalState1.minutesPassed, 0, '并发冲突作废本次暂存，不写入旧时间推进');
  assert.equal(finalState1.characters['艾拉'].profile.base.vitality, 52, '手动修改的活力 52 完整保留');
  assert.ok(finalState1.characters['贝拉'], '并发新增的角色保留');
  assert.ok(finalState1.saveRevision >= 15, 'saveRevision 不会被回退');
  assert.equal(finalState1.lastProcessedSignature || '', '', '未标成已追踪，待下次用最新状态重新分析');
  assert.equal(Object.getPrototypeOf(finalState1.sires), null, 'sires 维持 null 原型');

  // 场景 2：首轮对尚未注册的角色贝拉扣活力失败；第 2 轮前用户注册了贝拉（活力 80），第 2 轮模型改对艾拉更新并完成
  // 若并发时重跑整批旧工具，首轮对贝拉的扣活力会被错误套用到刚注册的贝拉身上；作废后贝拉保持原样
  const ctx2 = {
    chatId: 'native-tools-concurrent-edit-2',
    chat: [
      { is_user: true, name: 'User', mes: '两人有些疲惫。' },
      { is_user: false, name: 'Alice', mes: '艾拉显得有些累了。', swipe_id: 0 },
    ],
    extensionSettings: {},
    saveSettingsDebounced() {},
  };
  globalThis.SillyTavern = { getContext: () => ctx2 };
  const settings2 = state.getSettings(ctx2);
  Object.assign(settings2, { enabled: true, apiUrl: 'https://api.example.test/v1', apiKey: 'k', model: 'tool-model', replyFormat: 'tools' });
  const ella2 = { ...state.createDefaultFemaleState('艾拉'), initialized: true };
  Object.assign(ella2.profile.base, { stage: '卵泡期', days: 0, vitality: 80 });
  state.getChatState(ctx2, settings2).characters['艾拉'] = ella2;

  let callNum2 = 0;
  globalThis.fetch = async () => {
    callNum2 += 1;
    if (callNum2 === 1) {
      return jsonResponse({ choices: [{ message: { tool_calls: [
        { id: 'd1', type: 'function', function: { name: 'bsUpdateCharacterStatus', arguments: '{"female":"贝拉","options":{"vitality":-20}}' } },
      ] } }] });
    }
    const live = state.getChatState(ctx2, state.getSettings(ctx2));
    const bella = { ...state.createDefaultFemaleState('贝拉'), initialized: true };
    bella.profile.base.vitality = 80;
    live.characters['贝拉'] = bella;
    return jsonResponse({ choices: [{ message: { tool_calls: [
      { id: 'd2', type: 'function', function: { name: 'bsUpdateCharacterStatus', arguments: '{"female":"艾拉","options":{"vitality":-10}}' } },
      { id: 'd3', type: 'function', function: { name: CHARACTER_CHECKS_TOOL_NAME, arguments: '{"checks":[{"female":"艾拉","status":"updated"}]}' } },
    ] } }] });
  };

  const outcome2 = await runTracker(ctx2, { renderStatusPanel() {}, updateMainFlowPrompt() {} }, 'manual');
  const finalState2 = state.getChatState(ctx2, state.getSettings(ctx2));
  assert.equal(outcome2.skipped, true);
  assert.equal(outcome2.reason, 'concurrent_state_change');
  assert.equal(finalState2.characters['贝拉'].profile.base.vitality, 80, '新注册的贝拉绝不被旧暂存批次里的失败调用误改');
});

test('日记开关设为 0 时（原生多轮工具流程）：拒绝 bsWriteDiary 写入，bsPassedTime 跨日也不产生写日记提醒', async () => {
  const state = await import('../scripts/state.js');
  const { runTracker } = await import('../scripts/tracker.js');
  const ctx = {
    chatId: 'native-tools-diary-disabled',
    chat: [
      { is_user: true, name: 'User', mes: '过了一整天。' },
      { is_user: false, name: 'Alice', mes: '一天过去，艾拉睡了一觉。', swipe_id: 0 },
    ],
    extensionSettings: {},
    saveSettingsDebounced() {},
  };
  globalThis.SillyTavern = { getContext: () => ctx };
  const settings = state.getSettings(ctx);
  Object.assign(settings, {
    enabled: true,
    apiUrl: 'https://api.example.test/v1',
    apiKey: 'k',
    model: 'tool-model',
    replyFormat: 'tools',
    diaryRecentLimit: 0,
  });
  const ella = { ...state.createDefaultFemaleState('艾拉'), initialized: true };
  Object.assign(ella.profile.base, { stage: '卵泡期', days: 0 });
  state.getChatState(ctx, settings).characters['艾拉'] = ella;

  const bodies = [];
  const replies = [
    { choices: [{ message: { tool_calls: [
      { id: 'dr1', type: 'function', function: { name: 'bsWriteDiary', arguments: '{"female":"艾拉","time":"第1天","content":"今天过得很平静。"}' } },
      { id: 'dr2', type: 'function', function: { name: 'bsPassedTime', arguments: '{"day":1}' } },
    ] } }] },
    { choices: [{ message: { tool_calls: [
      { id: 'dr3', type: 'function', function: { name: CHARACTER_CHECKS_TOOL_NAME, arguments: '{"checks":[{"female":"艾拉","status":"updated"}]}' } },
    ] } }] },
  ];
  globalThis.fetch = async (_url, options) => {
    bodies.push(JSON.parse(options.body));
    return jsonResponse(replies[Math.min(bodies.length - 1, replies.length - 1)]);
  };

  await runTracker(ctx, { renderStatusPanel() {}, updateMainFlowPrompt() {} }, 'manual');
  assert.equal(bodies.length, 2);
  const step2Tools = bodies[1].messages.filter((m) => m.role === 'tool');
  const diaryFeedback = JSON.parse(step2Tools[0].content);
  assert.equal(diaryFeedback.applied, false);
  assert.match(diaryFeedback.message, /日记系统已在系统页关闭/);

  const finalState = state.getChatState(ctx, state.getSettings(ctx));
  assert.equal(finalState.minutesPassed, 1440);
  assert.equal(finalState.characters['艾拉'].profile.diary.length, 0, '日记设为 0 时绝不写入日记');
  assert.equal(
    String(finalState.characters['艾拉'].profile.notify?.thirdly || '').includes('bsWriteDiary'),
    false,
    '日记设为 0 时跨日也不发出写日记提醒',
  );
});

test('工具更新失败与未修正解析错误不被完成清单盖过：同批失败挡下结束、首轮解析失败次轮仅交清单同样挡下', async () => {
  const state = await import('../scripts/state.js');
  const { runTracker } = await import('../scripts/tracker.js');

  // 场景 A：同批里 bsAddSperm(deposit) 未先 insert 失败（applied=false），同时附带 bsReportCharacterChecks
  // 不应直接标成已追踪，而是把失败原因返给模型让第 2 步修正后再结束
  const ctxA = {
    chatId: 'native-tools-same-turn-failure',
    chat: [
      { is_user: true, name: 'User', mes: '两人亲密了一番。' },
      { is_user: false, name: 'Alice', mes: '雷恩在艾拉体内留下了痕迹。', swipe_id: 0 },
    ],
    extensionSettings: {},
    saveSettingsDebounced() {},
  };
  globalThis.SillyTavern = { getContext: () => ctxA };
  const settingsA = state.getSettings(ctxA);
  Object.assign(settingsA, { enabled: true, apiUrl: 'https://api.example.test/v1', apiKey: 'k', model: 'tool-model', replyFormat: 'tools' });
  const ellaA = { ...state.createDefaultFemaleState('艾拉'), initialized: true };
  Object.assign(ellaA.profile.base, { stage: '卵泡期', days: 0 });
  state.getChatState(ctxA, settingsA).characters['艾拉'] = ellaA;

  const bodiesA = [];
  const repliesA = [
    { choices: [{ message: { tool_calls: [
      { id: 'a1', type: 'function', function: { name: 'bsAddSperm', arguments: JSON.stringify({ female: '艾拉', male: '雷恩', race: '人类', action: 'deposit', amount: 20 }) } },
      { id: 'a2', type: 'function', function: { name: CHARACTER_CHECKS_TOOL_NAME, arguments: JSON.stringify({ checks: [{ female: '艾拉', status: 'updated' }] }) } },
    ] } }] },
    { choices: [{ message: { tool_calls: [
      { id: 'a3', type: 'function', function: { name: 'bsAddSperm', arguments: JSON.stringify({ female: '艾拉', male: '雷恩', race: '人类', action: 'insert', amount: 0 }) } },
      { id: 'a4', type: 'function', function: { name: 'bsAddSperm', arguments: JSON.stringify({ female: '艾拉', male: '雷恩', race: '人类', action: 'deposit', amount: 20 }) } },
      { id: 'a5', type: 'function', function: { name: CHARACTER_CHECKS_TOOL_NAME, arguments: JSON.stringify({ checks: [{ female: '艾拉', status: 'updated' }] }) } },
    ] } }] },
  ];
  globalThis.fetch = async (_url, options) => {
    bodiesA.push(JSON.parse(options.body));
    return jsonResponse(repliesA[Math.min(bodiesA.length - 1, repliesA.length - 1)]);
  };

  await runTracker(ctxA, { renderStatusPanel() {}, updateMainFlowPrompt() {} }, 'manual');
  assert.equal(bodiesA.length, 2, '第 1 步同批失败被挡下，给了第 2 步修正机会');
  const turn2ToolsA = bodiesA[1].messages.filter((m) => m.role === 'tool');
  assert.equal(JSON.parse(turn2ToolsA[0].content).applied, false);
  assert.equal(JSON.parse(turn2ToolsA[1].content).finished, false);
  assert.equal(state.getChatState(ctxA, state.getSettings(ctxA)).characters['艾拉'].profile.base.sperms[0].value, 20);

  // 场景 B：第 1 步参数解析失败，第 2 步只交完成清单不补交失败工具 -> 仍被挡下；第 3 步补交后才完成
  const callsB = installDirectFetch([
    jsonResponse({ choices: [{ message: { tool_calls: [
      { id: 'b1', type: 'function', function: { name: 'bsPassedTime', arguments: '{"hour":' } },
    ] } }] }),
    jsonResponse({ choices: [{ message: { tool_calls: [
      { id: 'b2', type: 'function', function: { name: CHARACTER_CHECKS_TOOL_NAME, arguments: '{"checks":[{"female":"艾拉","status":"updated"}]}' } },
    ] } }] }),
    jsonResponse({ choices: [{ message: { tool_calls: [
      { id: 'b3', type: 'function', function: { name: 'bsPassedTime', arguments: '{"hour":2}' } },
      { id: 'b4', type: 'function', function: { name: CHARACTER_CHECKS_TOOL_NAME, arguments: '{"checks":[{"female":"艾拉","status":"updated"}]}' } },
    ] } }] }),
  ]);
  const resB = await callOpenAICompatible(SETTINGS, trackerPayload(), 'SYSTEM', { flow: 'tracker', nativeTools: true });
  assert.equal(callsB.length, 3, '第 2 步只交完成清单被拒，第 3 步补交 bsPassedTime 后才结束');
  const blockedCheckFeedback = JSON.parse(callsB[2].body.messages.at(-1).content);
  assert.equal(blockedCheckFeedback.finished, false);
  assert.match(blockedCheckFeedback.error, /bsPassedTime/);
  assert.deepEqual(resB, {
    tool_calls: [{ name: 'bsPassedTime', arguments: { hour: 2 } }],
    character_checks: [{ female: '艾拉', status: 'updated' }],
  });

  // 场景 C：第 1 步参数解析失败后模型一直只交完成清单不修正 -> 达上限后退回文本 JSON，绝不静默丢掉更新
  const checksOnlyReply = jsonResponse({ choices: [{ message: { tool_calls: [
    { id: 'c_only', type: 'function', function: { name: CHARACTER_CHECKS_TOOL_NAME, arguments: '{"checks":[{"female":"艾拉","status":"updated"}]}' } },
  ] } }] });
  const textFallback = { tool_calls: [{ name: 'bsPassedTime', arguments: { hour: 2 } }], character_checks: [{ female: '艾拉', status: 'updated' }] };
  const callsC = installDirectFetch([
    jsonResponse({ choices: [{ message: { tool_calls: [
      { id: 'c_bad', type: 'function', function: { name: 'bsPassedTime', arguments: '{"hour":' } },
    ] } }] }),
    ...Array.from({ length: MAX_NATIVE_TOOL_TURNS - 1 }, () => checksOnlyReply),
    jsonResponse(textJsonResponse(textFallback)),
  ]);
  const resC = await callOpenAICompatible(SETTINGS, trackerPayload(), 'SYSTEM', { flow: 'tracker', nativeTools: true });
  assert.deepEqual(resC, textFallback);
  assert.equal(callsC.length, MAX_NATIVE_TOOL_TURNS + 1);
  assert.equal(callsC.at(-1).body.tools, undefined, '未修正解析错误一直只交清单时最终退回文本 JSON');

  // 场景 D：首轮执行失败（applied=false，且首轮未带完成清单），次轮只交完成清单 -> 同样挡下，直到真正补做成功才结束
  const ctxD = {
    chatId: 'native-tools-cross-turn-exec-failure',
    chat: [
      { is_user: true, name: 'User', mes: '亲密互动。' },
      { is_user: false, name: 'Alice', mes: '雷恩在艾拉体内留下了痕迹。', swipe_id: 0 },
    ],
    extensionSettings: {},
    saveSettingsDebounced() {},
  };
  globalThis.SillyTavern = { getContext: () => ctxD };
  const settingsD = state.getSettings(ctxD);
  Object.assign(settingsD, { enabled: true, apiUrl: 'https://api.example.test/v1', apiKey: 'k', model: 'tool-model', replyFormat: 'tools' });
  const ellaD = { ...state.createDefaultFemaleState('艾拉'), initialized: true };
  Object.assign(ellaD.profile.base, { stage: '卵泡期', days: 0 });
  state.getChatState(ctxD, settingsD).characters['艾拉'] = ellaD;

  const bodiesD = [];
  const repliesD = [
    // 第 1 步：只调用失败的 deposit（不带完成清单）
    { choices: [{ message: { tool_calls: [
      { id: 'd1', type: 'function', function: { name: 'bsAddSperm', arguments: JSON.stringify({ female: '艾拉', male: '雷恩', race: '人类', action: 'deposit', amount: 20 }) } },
    ] } }] },
    // 第 2 步：不修正失败，直接只交完成清单 -> 应被挡下
    { choices: [{ message: { tool_calls: [
      { id: 'd2', type: 'function', function: { name: CHARACTER_CHECKS_TOOL_NAME, arguments: JSON.stringify({ checks: [{ female: '艾拉', status: 'updated' }] }) } },
    ] } }] },
    // 第 3 步：先补 insert + deposit，再交完成清单 -> 成功结束
    { choices: [{ message: { tool_calls: [
      { id: 'd3', type: 'function', function: { name: 'bsAddSperm', arguments: JSON.stringify({ female: '艾拉', male: '雷恩', race: '人类', action: 'insert', amount: 0 }) } },
      { id: 'd4', type: 'function', function: { name: 'bsAddSperm', arguments: JSON.stringify({ female: '艾拉', male: '雷恩', race: '人类', action: 'deposit', amount: 20 }) } },
      { id: 'd5', type: 'function', function: { name: CHARACTER_CHECKS_TOOL_NAME, arguments: JSON.stringify({ checks: [{ female: '艾拉', status: 'updated' }] }) } },
    ] } }] },
  ];
  globalThis.fetch = async (_url, options) => {
    bodiesD.push(JSON.parse(options.body));
    return jsonResponse(repliesD[Math.min(bodiesD.length - 1, repliesD.length - 1)]);
  };

  await runTracker(ctxD, { renderStatusPanel() {}, updateMainFlowPrompt() {} }, 'manual');
  assert.equal(bodiesD.length, 3, '首轮执行失败后次轮仅交完成清单必须挡下');
  const blockedExecFeedback = JSON.parse(bodiesD[2].messages.at(-1).content);
  assert.equal(blockedExecFeedback.finished, false);
  assert.match(blockedExecFeedback.error, /bsAddSperm\(deposit\)/);
  assert.equal(state.getChatState(ctxD, state.getSettings(ctxD)).characters['艾拉'].profile.base.sperms[0].value, 20);

  // 场景 E：两笔同名呼叫的参数都坏掉时，只补交一笔不能把两笔待修记录都清掉；补齐两笔才允许结束
  const callsE = installDirectFetch([
    jsonResponse({ choices: [{ message: { tool_calls: [
      { id: 'e1', type: 'function', function: { name: 'bsUpdateCharacterStatus', arguments: '{"female":"艾拉",' } },
      { id: 'e2', type: 'function', function: { name: 'bsUpdateCharacterStatus', arguments: '{"female":"贝拉",' } },
    ] } }] }),
    // 第 2 步：只补交 1 笔 + 完成清单 -> 仍剩 1 笔待修，不能结束
    jsonResponse({ choices: [{ message: { tool_calls: [
      { id: 'e3', type: 'function', function: { name: 'bsUpdateCharacterStatus', arguments: '{"female":"艾拉","options":{"libido":5}}' } },
      { id: 'e4', type: 'function', function: { name: CHARACTER_CHECKS_TOOL_NAME, arguments: '{"checks":[{"female":"艾拉","status":"updated"}]}' } },
    ] } }] }),
    // 第 3 步：补交第 2 笔 + 完成清单 -> 2 笔待修全部清零，允许结束
    jsonResponse({ choices: [{ message: { tool_calls: [
      { id: 'e5', type: 'function', function: { name: 'bsUpdateCharacterStatus', arguments: '{"female":"贝拉","options":{"vitality":-5}}' } },
      { id: 'e6', type: 'function', function: { name: CHARACTER_CHECKS_TOOL_NAME, arguments: '{"checks":[{"female":"艾拉","status":"updated"}]}' } },
    ] } }] }),
  ]);
  const resE = await callOpenAICompatible(SETTINGS, trackerPayload(), 'SYSTEM', { flow: 'tracker', nativeTools: true });
  assert.equal(callsE.length, 3, '两笔同名损坏只补一笔时不能提前结束');
  const blockedDuplicateFeedback = JSON.parse(callsE[2].body.messages.at(-1).content);
  assert.equal(blockedDuplicateFeedback.finished, false);
  assert.match(blockedDuplicateFeedback.error, /e2/);
  assert.deepEqual(resE.tool_calls, [
    { name: 'bsUpdateCharacterStatus', arguments: { female: '艾拉', options: { libido: 5 } } },
    { name: 'bsUpdateCharacterStatus', arguments: { female: '贝拉', options: { vitality: -5 } } },
  ]);
});

test('别名重返在场与 bsPassedTime 回执：传 {{user}} 别名照样回传 character_state，推进时间只汇报在场角色的阶段变化', async () => {
  const state = await import('../scripts/state.js');
  const { runTracker } = await import('../scripts/tracker.js');
  const ctx = {
    chatId: 'native-tools-alias-and-changes',
    name1: '主角子',
    chat: [
      { is_user: true, name: '主角子', mes: '过了十天，我也回来了。' },
      { is_user: false, name: 'Alice', mes: '十天过去，主角子重新归队。', swipe_id: 0 },
    ],
    extensionSettings: {},
    saveSettingsDebounced() {},
  };
  globalThis.SillyTavern = { getContext: () => ctx };
  const settings = state.getSettings(ctx);
  Object.assign(settings, { enabled: true, apiUrl: 'https://api.example.test/v1', apiKey: 'k', model: 'tool-model', replyFormat: 'tools' });
  const ella = { ...state.createDefaultFemaleState('艾拉'), initialized: true };
  Object.assign(ella.profile.base, { stage: '排卵期', days: 0 });
  const hero = { ...state.createDefaultFemaleState('主角子'), initialized: true };
  Object.assign(hero.profile.base, { stage: '排卵期', days: 0, isHere: false, vitality: 72 });
  const chatState = state.getChatState(ctx, settings);
  chatState.characters['艾拉'] = ella;
  chatState.characters['主角子'] = hero;

  const bodies = [];
  const replies = [
    { choices: [{ message: { tool_calls: [
      { id: 'c1', type: 'function', function: { name: 'bsPassedTime', arguments: '{"day":10}' } },
      { id: 'c2', type: 'function', function: { name: 'bsSetCharacterPresence', arguments: '{"female":"{{user}}","isPresent":true}' } },
    ] } }] },
    { choices: [{ message: { tool_calls: [
      { id: 'c3', type: 'function', function: { name: CHARACTER_CHECKS_TOOL_NAME, arguments: '{"checks":[{"female":"艾拉","status":"updated"},{"female":"主角子","status":"present"}]}' } },
    ] } }] },
  ];
  globalThis.fetch = async (_url, options) => {
    bodies.push(JSON.parse(options.body));
    return jsonResponse(replies[Math.min(bodies.length - 1, replies.length - 1)]);
  };

  await runTracker(ctx, { renderStatusPanel() {}, updateMainFlowPrompt() {} }, 'manual');
  assert.equal(bodies.length, 2);
  const step2Tools = bodies[1].messages.filter((m) => m.role === 'tool');
  const timeFeedback = JSON.parse(step2Tools[0].content);
  assert.equal(timeFeedback.applied, true);
  assert.ok(Array.isArray(timeFeedback.changes) && timeFeedback.changes.some((c) => c.female === '艾拉' && c.beforeStage === '排卵期'));
  assert.equal(timeFeedback.changes.some((c) => c.female === '主角子'), false, '推进时间时仍离场的角色不放进 changes 摘要');

  const presenceFeedback = JSON.parse(step2Tools[1].content);
  assert.equal(presenceFeedback.applied, true);
  assert.equal(presenceFeedback.character_state.name, '主角子', '传入 {{user}} 别名时也能正确识别离场重返并返回状态投影');
});

test('协议边界：OpenAI 兼容保留扩展字段；Responses 原样带回 reasoning 项；Gemini Interactions 原样带回 thought 区块与签章；Google AI Studio 透传真实 functionCall.id；SSE 保留 thoughtSignature', async () => {
  // 1) OpenAI compat extra_content + reasoning_details
  const compatCalls = installDirectFetch([
    jsonResponse({ choices: [{ message: {
      content: null,
      reasoning_details: [{ type: 'reasoning.text', text: 'thought' }],
      tool_calls: [{
        id: 'ec_1',
        type: 'function',
        function: { name: 'bsPassedTime', arguments: '{"hour":1}' },
        extra_content: { google: { thought_signature: 'gsig-1' } },
      }],
    } }] }),
    jsonResponse({ choices: [{ message: { tool_calls: [
      { id: 'ec_2', type: 'function', function: { name: CHARACTER_CHECKS_TOOL_NAME, arguments: '{"checks":[]}' } },
    ] } }] }),
  ]);
  await callOpenAICompatible(SETTINGS, trackerPayload(), 'SYSTEM', { flow: 'tracker', nativeTools: true });
  const echoedCompat = compatCalls[1].body.messages.at(-2);
  assert.deepEqual(echoedCompat.reasoning_details, [{ type: 'reasoning.text', text: 'thought' }]);
  assert.deepEqual(echoedCompat.tool_calls[0].extra_content, { google: { thought_signature: 'gsig-1' } });

  // 2) OpenAI Responses：按上游原始顺序完整转送 output（交错的 reasoning 与 function_call 顺序不被重排）
  const interleavedOutput = [
    { type: 'reasoning', id: 'rs_1', summary: [{ type: 'summary_text', text: '先推进一小时' }], encrypted_content: 'enc-blob-1' },
    { type: 'function_call', id: 'fc_1', call_id: 'rc_1', name: 'bsPassedTime', arguments: '{"hour":1}' },
    { type: 'reasoning', id: 'rs_2', summary: [{ type: 'summary_text', text: '再调性欲' }], encrypted_content: 'enc-blob-2' },
    { type: 'function_call', id: 'fc_2', call_id: 'rc_2', name: 'bsUpdateCharacterStatus', arguments: '{"female":"艾拉","options":{"libido":3}}' },
  ];
  const respCalls = installDirectFetch([
    jsonResponse({ status: 'completed', output: interleavedOutput }),
    jsonResponse({
      status: 'completed',
      output: [{ type: 'function_call', call_id: 'rc_3', name: CHARACTER_CHECKS_TOOL_NAME, arguments: '{"checks":[]}' }],
    }),
  ]);
  await callOpenAICompatible({ ...SETTINGS, apiFormat: 'openai_responses' }, trackerPayload(), 'SYSTEM', { flow: 'tracker', nativeTools: true });
  const respInput = respCalls[1].body.input;
  // 末尾 6 项应为：原序 4 项 output + 对应 2 项 function_call_output
  assert.deepEqual(respInput.slice(-6, -2), interleavedOutput, 'Responses 第二轮应按原顺序完整转送交错的 reasoning 与 function_call');
  assert.equal(respInput.at(-2).type, 'function_call_output');
  assert.equal(respInput.at(-2).call_id, 'rc_1');
  assert.equal(respInput.at(-1).type, 'function_call_output');
  assert.equal(respInput.at(-1).call_id, 'rc_2');

  // 3) Gemini Interactions：原样带回 thought 区块与签章，以及 function_call / function_result
  const interThoughtSteps = [
    { type: 'thought', summary: [{ type: 'text', text: '先检查时间流逝' }], signature: 'inter-sig-1' },
    { type: 'model_output', content: [{ type: 'thought', text: '内部思考', signature: 'inter-sig-2' }, { type: 'text', text: '准备推进时间' }] },
    { type: 'function_call', id: 'gi_1', name: 'bsPassedTime', arguments: { hour: 2 }, thought_signature: 'inter-sig-3' },
  ];
  const interCalls = installDirectFetch([
    jsonResponse({ status: 'requires_action', steps: interThoughtSteps }),
    jsonResponse({ status: 'requires_action', steps: [
      { type: 'function_call', id: 'gi_2', name: CHARACTER_CHECKS_TOOL_NAME, arguments: { checks: [{ female: '艾拉', status: 'updated' }] } },
    ] }),
  ]);
  await callOpenAICompatible(
    { ...SETTINGS, apiUrl: 'https://gemini.example.test/v1beta', apiFormat: 'gemini_interactions' },
    trackerPayload(),
    'SYSTEM',
    { flow: 'tracker', nativeTools: true },
  );
  const interInput = interCalls[1].body.input;
  assert.deepEqual(interInput.slice(-4, -1), interThoughtSteps, 'Gemini Interactions 第二轮原样带回 thought 区块与签章');
  assert.equal(interInput.at(-1).type, 'function_result');
  assert.equal(interInput.at(-1).call_id, 'gi_1');
  assert.equal(interInput.at(-1).name, 'bsPassedTime');

  // 4) Google AI Studio functionCall.id -> functionResponse.id (explicit ID echoed, synthetic ID omitted)
  const studioCalls = installDirectFetch([
    jsonResponse({
      candidates: [{
        content: {
          role: 'model',
          parts: [
            { functionCall: { id: 'fc-real-1', name: 'bsPassedTime', args: { hour: 1 } } },
            { functionCall: { name: 'bsUpdateCharacterStatus', args: { female: '艾拉', options: { libido: 1 } } } },
          ],
        },
        finishReason: 'STOP',
      }],
    }),
    jsonResponse({
      candidates: [{
        content: { role: 'model', parts: [{ functionCall: { name: CHARACTER_CHECKS_TOOL_NAME, args: { checks: [] } } }] },
        finishReason: 'STOP',
      }],
    }),
  ]);
  await callOpenAICompatible(
    { ...SETTINGS, apiUrl: 'https://generativelanguage.googleapis.com', apiFormat: 'gemini_generate_content' },
    trackerPayload(),
    'SYSTEM',
    { flow: 'tracker', nativeTools: true },
  );
  const frParts = studioCalls[1].body.contents.at(-1).parts;
  assert.equal(frParts[0].functionResponse.id, 'fc-real-1', '上游自带 id 时透传给 functionResponse');
  assert.equal('id' in frParts[1].functionResponse, false, '本地自编 id 不写入 functionResponse');

  // 5) assembleGeminiSse 保留 thought/text 与 functionCall 上的 thoughtSignature
  const sse = [
    'data: ' + JSON.stringify({ candidates: [{ content: { parts: [{ thought: true, text: '先想' }] } }] }),
    'data: ' + JSON.stringify({ candidates: [{ content: { parts: [{ thought: true, text: '一下', thoughtSignature: 'sig-thought' }] } }] }),
    'data: ' + JSON.stringify({ candidates: [{ content: { parts: [{ functionCall: { name: 'bsPassedTime', args: { hour: 1 } }, thoughtSignature: 'sig-fc' }] }, finishReason: 'STOP' }] }),
  ].join('\n\n');
  const assembled = assembleGeminiSse(sse);
  assert.deepEqual(assembled.candidates[0].content.parts, [
    { thought: true, text: '先想一下', thoughtSignature: 'sig-thought' },
    { functionCall: { name: 'bsPassedTime', args: { hour: 1 } }, thoughtSignature: 'sig-fc' },
  ]);
});

test('追踪途中关闭日记（diaryRecentLimit 设为 0）：提交前比对发现开关已变，直接作废暂存结果，不写入日记也不留跨日提醒', async () => {
  const state = await import('../scripts/state.js');
  const { runTracker } = await import('../scripts/tracker.js');
  const ctx = {
    chatId: 'native-tools-diary-disabled-midrun',
    chat: [
      { is_user: true, name: 'User', mes: '过了一整天。' },
      { is_user: false, name: 'Alice', mes: '一天过去，艾拉记下日记后睡了一觉。', swipe_id: 0 },
    ],
    extensionSettings: {},
    saveSettingsDebounced() {},
  };
  globalThis.SillyTavern = { getContext: () => ctx };
  const settings = state.getSettings(ctx);
  Object.assign(settings, {
    enabled: true,
    apiUrl: 'https://api.example.test/v1',
    apiKey: 'k',
    model: 'tool-model',
    replyFormat: 'tools',
    diaryRecentLimit: 5,
  });
  const ella = { ...state.createDefaultFemaleState('艾拉'), initialized: true };
  Object.assign(ella.profile.base, { stage: '卵泡期', days: 0 });
  state.getChatState(ctx, settings).characters['艾拉'] = ella;

  let callNum = 0;
  globalThis.fetch = async () => {
    callNum += 1;
    if (callNum === 1) {
      return jsonResponse({ choices: [{ message: { tool_calls: [
        { id: 'dm1', type: 'function', function: { name: 'bsWriteDiary', arguments: '{"female":"艾拉","time":"第1天","content":"今天过得很平静。"}' } },
        { id: 'dm2', type: 'function', function: { name: 'bsPassedTime', arguments: '{"day":1}' } },
      ] } }] });
    }
    // 第二轮回复前用户把日记开关设为 0
    state.getSettings(ctx).diaryRecentLimit = 0;
    return jsonResponse({ choices: [{ message: { tool_calls: [
      { id: 'dm3', type: 'function', function: { name: CHARACTER_CHECKS_TOOL_NAME, arguments: '{"checks":[{"female":"艾拉","status":"updated"}]}' } },
    ] } }] });
  };

  const outcome = await runTracker(ctx, { renderStatusPanel() {}, updateMainFlowPrompt() {} }, 'manual');
  const finalState = state.getChatState(ctx, state.getSettings(ctx));
  assert.equal(outcome.skipped, true);
  assert.equal(outcome.reason, 'concurrent_state_change');
  assert.equal(finalState.minutesPassed, 0, '作废后不写入暂存时间推进');
  assert.equal(finalState.characters['艾拉'].profile.diary.length, 0, '中途关闭日记后绝不写入暂存日记');
  assert.equal(
    String(finalState.characters['艾拉'].profile.notify?.thirdly || '').includes('bsWriteDiary'),
    false,
    '中途关闭日记后绝不留下跨日写日记提醒',
  );
  assert.equal(finalState.lastProcessedSignature || '', '', '未标成已追踪，待下次用最新设置重新分析');
});

test('待修失败按目标角色对应：更新另一个角色不能清掉先前的失败记录，必须修正原目标才允许结束', async () => {
  const state = await import('../scripts/state.js');
  const { runTracker } = await import('../scripts/tracker.js');

  // 场景 1：首轮艾拉名字打错（艾啦）更新失败；次轮只更新贝拉并交完成清单 -> 仍挡下；第 3 轮修正艾拉后才完成
  const ctx1 = {
    chatId: 'native-tools-target-mismatch-typo',
    chat: [
      { is_user: true, name: 'User', mes: '艾拉和贝拉都很累。' },
      { is_user: false, name: 'Alice', mes: '艾拉和贝拉各自休息了一会儿。', swipe_id: 0 },
    ],
    extensionSettings: {},
    saveSettingsDebounced() {},
  };
  globalThis.SillyTavern = { getContext: () => ctx1 };
  const settings1 = state.getSettings(ctx1);
  Object.assign(settings1, { enabled: true, apiUrl: 'https://api.example.test/v1', apiKey: 'k', model: 'tool-model', replyFormat: 'tools' });
  const ella1 = { ...state.createDefaultFemaleState('艾拉'), initialized: true };
  Object.assign(ella1.profile.base, { stage: '卵泡期', days: 0, vitality: 80 });
  const bella1 = { ...state.createDefaultFemaleState('贝拉'), initialized: true };
  Object.assign(bella1.profile.base, { stage: '卵泡期', days: 0, vitality: 80 });
  const chatState1 = state.getChatState(ctx1, settings1);
  chatState1.characters['艾拉'] = ella1;
  chatState1.characters['贝拉'] = bella1;

  const bodies1 = [];
  const replies1 = [
    // 第 1 步：艾拉名字打错成「艾啦」
    { choices: [{ message: { tool_calls: [
      { id: 'tm1', type: 'function', function: { name: 'bsUpdateCharacterStatus', arguments: '{"female":"艾啦","options":{"vitality":-10}}' } },
    ] } }] },
    // 第 2 步：只更新贝拉并交完成清单 -> 不能清掉艾啦的失败记录
    { choices: [{ message: { tool_calls: [
      { id: 'tm2', type: 'function', function: { name: 'bsUpdateCharacterStatus', arguments: '{"female":"贝拉","options":{"vitality":-5}}' } },
      { id: 'tm3', type: 'function', function: { name: CHARACTER_CHECKS_TOOL_NAME, arguments: '{"checks":[{"female":"艾拉","status":"no_change"},{"female":"贝拉","status":"updated"}]}' } },
    ] } }] },
    // 第 3 步：补做艾拉的更新并交完成清单 -> 清掉失败并完成
    { choices: [{ message: { tool_calls: [
      { id: 'tm4', type: 'function', function: { name: 'bsUpdateCharacterStatus', arguments: '{"female":"艾拉","options":{"vitality":-10}}' } },
      { id: 'tm5', type: 'function', function: { name: CHARACTER_CHECKS_TOOL_NAME, arguments: '{"checks":[{"female":"艾拉","status":"updated"},{"female":"贝拉","status":"updated"}]}' } },
    ] } }] },
  ];
  globalThis.fetch = async (_url, options) => {
    bodies1.push(JSON.parse(options.body));
    return jsonResponse(replies1[Math.min(bodies1.length - 1, replies1.length - 1)]);
  };

  await runTracker(ctx1, { renderStatusPanel() {}, updateMainFlowPrompt() {} }, 'manual');
  assert.equal(bodies1.length, 3, '次轮仅更新贝拉必须被挡下，直到第 3 轮修正艾拉才结束');
  const blockedCheck1 = JSON.parse(bodies1[2].messages.at(-1).content);
  assert.equal(blockedCheck1.finished, false);
  assert.match(blockedCheck1.error, /艾啦/);
  const final1 = state.getChatState(ctx1, state.getSettings(ctx1));
  assert.equal(final1.characters['艾拉'].profile.base.vitality, 70);
  assert.equal(final1.characters['贝拉'].profile.base.vitality, 75);

  // 场景 2：首轮对艾拉的 bsAddSperm(deposit) 未先 insert 失败；次轮只对贝拉成功执行 insert+deposit 并交完成清单 -> 仍挡下
  const ctx2 = {
    chatId: 'native-tools-target-mismatch-sperm',
    chat: [
      { is_user: true, name: 'User', mes: '亲密互动。' },
      { is_user: false, name: 'Alice', mes: '雷恩分别与艾拉和贝拉亲密互动。', swipe_id: 0 },
    ],
    extensionSettings: {},
    saveSettingsDebounced() {},
  };
  globalThis.SillyTavern = { getContext: () => ctx2 };
  const settings2 = state.getSettings(ctx2);
  Object.assign(settings2, { enabled: true, apiUrl: 'https://api.example.test/v1', apiKey: 'k', model: 'tool-model', replyFormat: 'tools' });
  const ella2 = { ...state.createDefaultFemaleState('艾拉'), initialized: true };
  Object.assign(ella2.profile.base, { stage: '卵泡期', days: 0 });
  const bella2 = { ...state.createDefaultFemaleState('贝拉'), initialized: true };
  Object.assign(bella2.profile.base, { stage: '卵泡期', days: 0 });
  const chatState2 = state.getChatState(ctx2, settings2);
  chatState2.characters['艾拉'] = ella2;
  chatState2.characters['贝拉'] = bella2;

  const bodies2 = [];
  const replies2 = [
    { choices: [{ message: { tool_calls: [
      { id: 'sp1', type: 'function', function: { name: 'bsAddSperm', arguments: JSON.stringify({ female: '艾拉', male: '雷恩', race: '人类', action: 'deposit', amount: 20 }) } },
    ] } }] },
    { choices: [{ message: { tool_calls: [
      { id: 'sp2', type: 'function', function: { name: 'bsAddSperm', arguments: JSON.stringify({ female: '贝拉', male: '雷恩', race: '人类', action: 'insert', amount: 0 }) } },
      { id: 'sp3', type: 'function', function: { name: 'bsAddSperm', arguments: JSON.stringify({ female: '贝拉', male: '雷恩', race: '人类', action: 'deposit', amount: 15 }) } },
      { id: 'sp4', type: 'function', function: { name: CHARACTER_CHECKS_TOOL_NAME, arguments: JSON.stringify({ checks: [{ female: '艾拉', status: 'no_change' }, { female: '贝拉', status: 'updated' }] }) } },
    ] } }] },
    { choices: [{ message: { tool_calls: [
      { id: 'sp5', type: 'function', function: { name: 'bsAddSperm', arguments: JSON.stringify({ female: '艾拉', male: '雷恩', race: '人类', action: 'insert', amount: 0 }) } },
      { id: 'sp6', type: 'function', function: { name: 'bsAddSperm', arguments: JSON.stringify({ female: '艾拉', male: '雷恩', race: '人类', action: 'deposit', amount: 20 }) } },
      { id: 'sp7', type: 'function', function: { name: CHARACTER_CHECKS_TOOL_NAME, arguments: JSON.stringify({ checks: [{ female: '艾拉', status: 'updated' }, { female: '贝拉', status: 'updated' }] }) } },
    ] } }] },
  ];
  globalThis.fetch = async (_url, options) => {
    bodies2.push(JSON.parse(options.body));
    return jsonResponse(replies2[Math.min(bodies2.length - 1, replies2.length - 1)]);
  };

  await runTracker(ctx2, { renderStatusPanel() {}, updateMainFlowPrompt() {} }, 'manual');
  assert.equal(bodies2.length, 3, '对贝拉执行同名同 action 成功不能清掉艾拉的待修失败');
  const blockedCheck2 = JSON.parse(bodies2[2].messages.at(-1).content);
  assert.equal(blockedCheck2.finished, false);
  assert.match(blockedCheck2.error, /艾拉/);
  const final2 = state.getChatState(ctx2, state.getSettings(ctx2));
  assert.equal(final2.characters['艾拉'].profile.base.sperms[0].value, 20);
  assert.equal(final2.characters['贝拉'].profile.base.sperms[0].value, 15);
});

test('OpenAI Responses 中途只回文字未调工具时：送出提醒的下一轮仍按原顺序带回该轮的 reasoning 与 message output', async () => {
  const textOnlyOutput = [
    { type: 'reasoning', id: 'rs_nudge_1', summary: [{ type: 'summary_text', text: '先梳理本轮情节' }], encrypted_content: 'enc-nudge-1' },
    { type: 'message', id: 'msg_nudge_1', role: 'assistant', content: [{ type: 'output_text', text: '本轮先观察一下。' }] },
  ];
  const respCalls = installDirectFetch([
    jsonResponse({ status: 'completed', output: textOnlyOutput }),
    jsonResponse({
      status: 'completed',
      output: [{ type: 'function_call', call_id: 'rc_done', name: CHARACTER_CHECKS_TOOL_NAME, arguments: '{"checks":[{"female":"艾拉","status":"no_change"}]}' }],
    }),
  ]);
  const res = await callOpenAICompatible(
    { ...SETTINGS, apiFormat: 'openai_responses' },
    trackerPayload(),
    'SYSTEM',
    { flow: 'tracker', nativeTools: true },
  );
  assert.equal(respCalls.length, 2);
  assert.deepEqual(res.character_checks, [{ female: '艾拉', status: 'no_change' }]);
  const step2Input = respCalls[1].body.input;
  // 倒数第 3、2 项应原样保留 textOnlyOutput（reasoning + message），倒数第 1 项为系统提醒 user 消息
  assert.deepEqual(step2Input.slice(-3, -1), textOnlyOutput, '纯文字提醒分支必须按原顺序带回 reasoning 与 message output');
  assert.equal(step2Input.at(-1).role, 'user');
  assert.match(step2Input.at(-1).content, new RegExp(CHARACTER_CHECKS_TOOL_NAME));
});
