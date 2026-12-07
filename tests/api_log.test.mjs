// API 日志（1.6.2）：每次调用一笔、底下记每个实际发出的请求；出错时错误带上日志编号。
// 另外：文本请求的回包把答案放在 tool_calls 里（finish_reason: tool_calls、正文空）时照工具调用读回。
import assert from 'node:assert/strict';
import test, { afterEach, beforeEach } from 'node:test';

import { callOpenAICompatible, __nativeToolsDisabledForTest } from '../scripts/api.js';
import {
  API_LOG_MAX_CALLS,
  buildApiLogExport,
  clearApiLog,
  describeAttempt,
  describeTransport,
  diagnoseApiCall,
  finishApiLogCall,
  getApiLogCall,
  getApiLogCalls,
  recordApiExchange,
  redactLogSecrets,
  startApiLogCall,
  truncateLogText,
} from '../scripts/api_log.js';

const ORIGINAL_FETCH = globalThis.fetch;

beforeEach(() => {
  __nativeToolsDisabledForTest.clear();
  clearApiLog();
});

afterEach(() => {
  globalThis.fetch = ORIGINAL_FETCH;
});

const SETTINGS = {
  apiUrl: 'https://api.example.test/v1',
  apiKey: 'sk-very-secret-key',
  model: 'tool-model',
  replyFormat: 'tools',
};

const TOOL_DEFINITIONS = [
  { name: 'bsPassedTime', description: '推进时间', input_schema: { type: 'object', properties: { hour: { type: 'integer' } } } },
];

function trackerPayload() {
  return { tracked_females: ['艾拉'], recent_messages: [], available_tools: TOOL_DEFINITIONS };
}

function jsonResponse(data, status = 200) {
  return { ok: status >= 200 && status < 300, status, async text() { return JSON.stringify(data); } };
}

/** 调用了工具却没交检查清单、正文空：原生那一轮判成没发完，文本那一轮是中转把调用转成了 tool_calls */
function toolCallsOnly(hour = 3) {
  return {
    choices: [{
      message: { content: '', tool_calls: [{ id: 'c1', type: 'function', function: { name: 'bsPassedTime', arguments: JSON.stringify({ hour }) } }] },
      finish_reason: 'tool_calls',
    }],
    usage: { completion_tokens: 2318 },
  };
}

function installFetch(responses) {
  const calls = [];
  globalThis.fetch = async (url, options) => {
    calls.push({ url, body: JSON.parse(options.body) });
    return responses[Math.min(calls.length - 1, responses.length - 1)];
  };
  return calls;
}

test('文本请求的正文是空的、答案在 tool_calls 里：照工具调用读回，不再整轮报「没有返回可解析的 JSON」', async () => {
  const calls = installFetch([
    jsonResponse({ error: { message: 'tools is not supported' } }, 400),
    jsonResponse(toolCallsOnly(3)),
  ]);
  const result = await callOpenAICompatible(SETTINGS, trackerPayload(), 'SYSTEM', { flow: 'tracker', nativeTools: true });

  assert.deepEqual(result, { tool_calls: [{ name: 'bsPassedTime', arguments: { hour: 3 } }] }, '取文本那一轮读回的调用');
  assert.equal(calls.length, 2, '原生一次、文本一次，不再发纠错重试');
  assert.ok(calls[0].body.tools);
  assert.equal(calls[1].body.tools, undefined);

  const [log] = getApiLogCalls();
  assert.equal(log.status, 'ok');
  assert.equal(log.flow, 'tracker');
  assert.equal(log.exchanges.length, 2);
  assert.match(log.exchanges[0].phase, /原生工具/);
  assert.match(log.exchanges[1].phase, /文本 JSON/);
  assert.match(log.exchanges[1].responseText, /"finish_reason":"tool_calls"/, '记的是原始回包');
  assert.ok(log.notes.some((note) => /拒绝/.test(note)));
  assert.ok(log.notes.some((note) => /tool_calls 里/.test(note)));
});

test('正文有字时不拿 tool_calls 顶替：照旧走纠错重试', async () => {
  const withText = { choices: [{ message: { content: '我先推进时间。', tool_calls: toolCallsOnly().choices[0].message.tool_calls } }] };
  const fixed = { choices: [{ message: { content: JSON.stringify({ tool_calls: [], character_checks: [] }) } }] };
  const calls = installFetch([
    jsonResponse({ error: { message: 'tools is not supported' } }, 400),
    jsonResponse(withText),
    jsonResponse(fixed),
  ]);
  const result = await callOpenAICompatible(SETTINGS, trackerPayload(), 'SYSTEM', { flow: 'tracker', nativeTools: true });
  assert.deepEqual(result, { tool_calls: [], character_checks: [] });
  assert.equal(calls.length, 3);
});

test('失败时整笔标成失败，错误物件带上日志编号，每个请求都留着', async () => {
  installFetch([jsonResponse({ error: { message: 'bad key sk-very-secret-key' } }, 401)]);
  await assert.rejects(
    callOpenAICompatible({ ...SETTINGS, replyFormat: 'text' }, { recent_messages: [] }, 'SYSTEM', { flow: 'registry' }),
    (error) => {
      const log = getApiLogCall(error.bsApiLogId);
      assert.ok(log, '错误带着日志编号');
      assert.equal(log.status, 'error');
      assert.equal(log.flow, 'registry');
      assert.ok(log.exchanges.length >= 1);
      assert.equal(log.exchanges[0].status, 401);
      const dump = buildApiLogExport([log]);
      assert.equal(dump.includes('sk-very-secret-key'), false, 'key 不会出现在汇出档里');
      return true;
    },
  );
});

test('秘密隐去：key 本身与 proxy_password 栏位都换成 ***，太短的值不动', () => {
  assert.equal(redactLogSecrets('{"proxy_password":"abc"}'), '{"proxy_password":"***"}');
  assert.equal(redactLogSecrets('Bearer sk-123456 again sk-123456', ['sk-123456']), 'Bearer *** again ***');
  assert.equal(redactLogSecrets('a b c', ['a']), 'a b c');
});

test('超长文字留头尾并写明截掉多少', () => {
  const text = 'x'.repeat(50) + 'y'.repeat(50);
  const cut = truncateLogText(text, 20);
  assert.ok(cut.startsWith('x'.repeat(12)));
  assert.ok(cut.endsWith('y'.repeat(8)));
  assert.match(cut, /截掉 80 字/);
});

test('只留最近的几笔，最新的在最前面；秘密不随笔汇出', () => {
  for (let i = 0; i < API_LOG_MAX_CALLS + 5; i += 1) {
    const call = startApiLogCall({ flow: 'tracker', secrets: ['top-secret-value'] });
    recordApiExchange(call, { requestText: 'key=top-secret-value', status: 200, ok: true });
    finishApiLogCall(call);
  }
  const calls = getApiLogCalls();
  assert.equal(calls.length, API_LOG_MAX_CALLS);
  assert.ok(calls[0].id > calls[1].id);
  assert.equal(calls[0].exchanges[0].requestText, 'key=***');
  assert.equal(buildApiLogExport(calls).includes('top-secret-value'), false);
  assert.equal(recordApiExchange(null, {}), null, '没开日志时什么都不做');
});


/** 造一笔失败的调用：最后一个请求回 status 与 body */
function failedCall(status, body, { error = '上游错误', previousHop = '' } = {}) {
  const call = startApiLogCall({ flow: 'tracker' });
  recordApiExchange(call, { status, ok: status >= 200 && status < 300, responseText: typeof body === 'string' ? body : JSON.stringify(body), previousHop });
  finishApiLogCall(call, { error: new Error(error) });
  return call;
}

test('白话诊断：照最后一个请求的状态码与上游说法分类，并带出上游原话', () => {
  const model = diagnoseApiCall(failedCall(400, { error: { message: 'The supported API model names are deepseek-flash, but you passed foo.' } }));
  assert.match(model.title, /模型名称不对/);
  assert.match(model.upstream, /you passed foo/);
  assert.match(diagnoseApiCall(failedCall(401, { error: { message: 'Incorrect API key provided' } })).title, /API Key/);
  assert.match(diagnoseApiCall(failedCall(402, { error: 'Insufficient Balance' })).title, /余额/);
  assert.match(diagnoseApiCall(failedCall(429, { error: { message: 'Rate limit reached' } })).title, /限流/);
  assert.match(diagnoseApiCall(failedCall(404, '<html>Not Found</html>')).title, /404/);
  assert.match(diagnoseApiCall(failedCall(503, 'upstream unavailable')).title, /上游服务出错/);
  assert.match(diagnoseApiCall(failedCall(0, '', { error: 'Failed to fetch' })).title, /连不上/);
  assert.match(diagnoseApiCall(failedCall(200, { choices: [{ message: { content: '' }, finish_reason: 'length' }] })).title, /输出额度/);
  assert.match(diagnoseApiCall(failedCall(200, { choices: [{ message: { content: '好的' }, finish_reason: 'stop' }] })).title, /不是可用的 JSON/);
  const timeout = startApiLogCall({});
  finishApiLogCall(timeout, { error: new Error('追踪请求超时（180 秒）') });
  assert.match(diagnoseApiCall(timeout).title, /超时/);
});

test('前一跳代理的 403 不算这次的错误：诊断看的是改道后真正的回答', () => {
  const call = failedCall(400, { error: { message: 'model foo does not exist' } }, { previousHop: '（先经代理也回 HTTP 403：Forbidden）' });
  assert.match(diagnoseApiCall(call).title, /模型名称不对/);
  assert.equal(call.exchanges[0].error, '');
  assert.match(call.exchanges[0].previousHop, /403/);
});

test('成功的调用没有诊断', () => {
  const call = startApiLogCall({});
  finishApiLogCall(call);
  assert.equal(diagnoseApiCall(call), null);
});

test('路线与改送的代号换成中文', () => {
  assert.equal(describeTransport('direct'), '直连上游');
  assert.equal(describeTransport('direct-after-proxy-403'), '酒馆代理回 HTTP 403，改直连上游');
  assert.equal(describeTransport('direct-after-proxy-error'), '酒馆代理连不上，改直连上游');
  assert.equal(describeTransport('native-after-makersuite-error+host-proxy'), '酒馆后端代发连不上，改浏览器直连，直连不通再经 /proxy/ 透传');
  assert.equal(describeAttempt('primary'), '');
  assert.equal(describeAttempt('without_response_format'), '拿掉格式化输出再送一次');
});
