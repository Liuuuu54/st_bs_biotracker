import assert from 'node:assert/strict';
import test, { afterEach } from 'node:test';

import { abortActiveApiRequests, assembleGeminiSse, callOpenAICompatible, fetchModelList, getActiveApiRequests, isApiDeadlineError, isApiTimeoutError, isApiUserAbortError, normalizeGeminiGenerateContentData, resolveApiTimeoutMs, resolveOverallDeadlineMs } from '../scripts/api.js';
import { getSettings, normalizeReasoningEffort, normalizeTemperatureMode, redactApiUrl, resolveUserTemperature } from '../scripts/state.js';

const ORIGINAL_GLOBALS = {
  fetch: globalThis.fetch,
  window: globalThis.window,
  document: globalThis.document,
  location: globalThis.location,
  SillyTavern: globalThis.SillyTavern,
};

afterEach(() => {
  Object.entries(ORIGINAL_GLOBALS).forEach(([key, value]) => {
    if (value === undefined) delete globalThis[key];
    else globalThis[key] = value;
  });
  // 宿主代理鉴权失败会整个 session 停用代理（见 disableHostProxyForSession），
  // 用例之间必须重置，否则前一个 403 案例会让后续案例直接跳过代理
  delete globalThis.__bs_biotracker_host_proxy_disabled__;
  // 重新领到的酒馆 CSRF token 也按工作阶段记住（见 refreshHostCsrfToken）
  delete globalThis.__bs_biotracker_host_csrf_token__;
  // 后端 makersuite 路线被证伪后同样按工作阶段记住（见 disableMakersuiteForSession）
  delete globalThis.__bs_biotracker_makersuite_disabled__;
});

function installBrowserHost(fetchImpl) {
  globalThis.window = {};
  globalThis.document = { cookie: 'csrf_token=test-csrf' };
  globalThis.location = {
    origin: 'http://localhost:8000',
    href: 'http://localhost:8000/',
  };
  globalThis.SillyTavern = {
    getContext: () => null,
    getRequestHeaders: () => ({ 'X-ST-Header': 'host-value' }),
  };
  globalThis.fetch = fetchImpl;
}

function jsonResponse(data, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    async text() {
      return JSON.stringify(data);
    },
  };
}

/** 原样回一段文字（SSE、Cloudflare 的 error code、ST 的 ForbiddenError…） */
function textResponse(body, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    async text() {
      return body;
    },
  };
}

test('fetchModelList uses the SillyTavern backend proxy for a cross-origin API', async () => {
  const calls = [];
  installBrowserHost(async (url, options) => {
    calls.push({ url, options });
    return jsonResponse({ response: JSON.stringify({ models: [{ name: 'grok-4' }, 'ollama-local'] }) });
  });

  const models = await fetchModelList({
    apiUrl: 'https://example-model-host.test/v1',
    apiKey: '',
  });

  assert.deepEqual(models, ['grok-4', 'ollama-local']);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, '/api/backends/chat-completions/status');
  assert.equal(calls[0].options.method, 'POST');
  assert.equal(calls[0].options.headers['X-ST-Header'], 'host-value');
  assert.equal(calls[0].options.headers['X-CSRF-Token'], 'test-csrf');
  const body = JSON.parse(calls[0].options.body);
  assert.equal(body.chat_completion_source, 'custom');
  assert.equal(body.custom_url, 'https://example-model-host.test/v1');
  assert.equal(body.reverse_proxy, 'https://example-model-host.test/v1');
  assert.equal(body.proxy_password, '');
  // 无密钥时 ST 后端代理仍应带自定义 UA（node-fetch 默认 UA 的覆盖与密钥无关）
  assert.equal(
    body.custom_include_headers,
    'User-Agent: BS-BioTracker (+https://github.com/Liuuuu54/st_bs_biotracker)',
  );
});

test('callOpenAICompatible sends chat completions through the SillyTavern backend proxy', async () => {
  const calls = [];
  installBrowserHost(async (url, options) => {
    calls.push({ url, options });
    return jsonResponse({
      choices: [{ message: { content: JSON.stringify({ operations: [] }) } }],
    });
  });

  const result = await callOpenAICompatible({
    apiUrl: 'https://example-model-host.test/v1/chat/completions',
    apiKey: 'secret-key',
    model: 'grok-compatible',
  }, { recent_messages: [] }, 'Return JSON.');

  assert.deepEqual(result, { operations: [] });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, '/api/backends/chat-completions/generate');
  const body = JSON.parse(calls[0].options.body);
  assert.equal(body.chat_completion_source, 'custom');
  assert.equal(body.custom_url, 'https://example-model-host.test/v1');
  assert.equal(body.proxy_password, 'secret-key');
  // ST 后端代理必须带自定义 UA（覆盖 node-fetch 默认），且不能破坏 Authorization 行
  assert.deepEqual(
    body.custom_include_headers.split('\n').sort(),
    [
      'Authorization: Bearer secret-key',
      'User-Agent: BS-BioTracker (+https://github.com/Liuuuu54/st_bs_biotracker)',
    ].sort(),
  );
  assert.equal(body.model, 'grok-compatible');
  assert.equal(body.stream, false);
  assert.deepEqual(body.response_format, { type: 'json_object' }, '默认格式化输出');
  assert.equal(Array.isArray(body.messages), true);
});

test('fetchModelList falls back to direct access when the SillyTavern proxy returns 403', async () => {
  const calls = [];
  installBrowserHost(async (url, options) => {
    calls.push({ url, options });
    if (url === '/api/backends/chat-completions/status') {
      return {
        ok: false,
        status: 403,
        async text() {
          return '<!DOCTYPE html><pre>Forbidden</pre>';
        },
      };
    }
    assert.equal(url, 'https://relay.example.test/v1/models');
    return jsonResponse({ data: [{ id: 'relay-model' }] });
  });

  const models = await fetchModelList({
    apiUrl: 'https://relay.example.test/v1',
    apiKey: 'relay-key',
  });

  assert.deepEqual(models, ['relay-model']);
  assert.deepEqual(calls.map((call) => call.url), [
    '/api/backends/chat-completions/status',
    'https://relay.example.test/v1/models',
  ]);
  assert.equal(calls[1].options.headers.Authorization, 'Bearer relay-key');
});

test('callOpenAICompatible falls back to direct access when the SillyTavern proxy returns 403', async () => {
  const calls = [];
  installBrowserHost(async (url, options) => {
    calls.push({ url, options });
    if (url === '/api/backends/chat-completions/generate') {
      return {
        ok: false,
        status: 403,
        async text() {
          return '<!DOCTYPE html><pre>Forbidden</pre>';
        },
      };
    }
    assert.equal(url, 'https://relay.example.test/v1/chat/completions');
    return jsonResponse({
      choices: [{ message: { content: JSON.stringify({ operations: [] }) } }],
    });
  });

  const result = await callOpenAICompatible({
    apiUrl: 'https://relay.example.test/v1',
    apiKey: 'relay-key',
    model: 'relay-model',
  }, { recent_messages: [] }, 'Return JSON.');

  assert.deepEqual(result, { operations: [] });
  assert.deepEqual(calls.map((call) => call.url), [
    '/api/backends/chat-completions/generate',
    'https://relay.example.test/v1/chat/completions',
  ]);
  assert.equal(calls[1].options.headers.Authorization, 'Bearer relay-key');
});

test('when the proxy answers with an HTTP error and direct access is blocked, the proxy status is reported', async () => {
  installBrowserHost(async (url) => {
    if (url === '/api/backends/chat-completions/generate') {
      return { ok: false, status: 404, async text() { return '{"error":{"message":"models/gemini-x is not found"}}'; } };
    }
    throw new TypeError('Failed to fetch');
  });
  await assert.rejects(
    callOpenAICompatible({ apiUrl: 'https://generativelanguage.googleapis.com/v1beta/openai', apiKey: 'k', model: 'gemini-x' }, { recent_messages: [] }, 'Return JSON.'),
    (error) => /^API 404［经酒馆代理（generativelanguage\.googleapis\.com）］/.test(error.message)
      && /is not found/.test(error.message) && /Failed to fetch/.test(error.message),
  );
});

test('a request that never gets a response says there is no status code and why', async () => {
  installBrowserHost(async () => { throw new TypeError('Failed to fetch'); });
  await assert.rejects(
    callOpenAICompatible({ apiUrl: 'https://relay.example.test/v1', apiKey: 'k', model: 'm' }, { recent_messages: [] }, 'Return JSON.'),
    (error) => /没有 HTTP 状态码/.test(error.message) && /先经酒馆代理也连不上/.test(error.message)
      && /relay\.example\.test/.test(error.message) && /原始错误: Failed to fetch/.test(error.message),
  );
});

test('callOpenAICompatible aborts a hanging request instead of waiting forever', async () => {
  const calls = [];
  installBrowserHost((url, options) => {
    calls.push({ url, options });
    return new Promise((_resolve, reject) => {
      options.signal?.addEventListener('abort', () => {
        const error = new Error('The operation was aborted.');
        error.name = 'AbortError';
        reject(error);
      });
    });
  });

  await assert.rejects(
    callOpenAICompatible({
      apiUrl: 'https://relay.example.test/v1',
      apiKey: 'relay-key',
      model: 'relay-model',
      apiTimeoutMs: 1000,
    }, { recent_messages: [] }, 'Return JSON.'),
    (error) => isApiTimeoutError(error) && /自动终止/.test(error.message),
  );

  // 超时不重试，只发一次；也不会退回直连再卡一轮
  assert.deepEqual(calls.map((call) => call.url), ['/api/backends/chat-completions/generate']);
});

test('resolveApiTimeoutMs clamps input and treats 0 as unlimited', () => {
  assert.equal(resolveApiTimeoutMs({}), 180000);
  assert.equal(resolveApiTimeoutMs({ apiTimeoutMs: 0 }), 0);
  assert.equal(resolveApiTimeoutMs({ apiTimeoutMs: 500 }), 1000);
  assert.equal(resolveApiTimeoutMs({ apiTimeoutMs: 99999999 }), 1800000);
});

test('resolveOverallDeadlineMs bounds even an unlimited per-request timeout', () => {
  // 一整轮 = (maxRetries 3 + 1) 次，所以是单次超时的 4 倍
  assert.equal(resolveOverallDeadlineMs({}), 180000 * 4);
  assert.equal(resolveOverallDeadlineMs({ apiTimeoutMs: 30000 }), 120000);
  // 单次超时设为 0（不限制）时仍有终点，不会永远挂着
  assert.equal(resolveOverallDeadlineMs({ apiTimeoutMs: 0 }), 180000 * 4);
});

test('the retry counter counts total tries so 3/3 can no longer hide a 4th attempt', async () => {
  const warnings = [];
  const previousToastr = globalThis.toastr;
  globalThis.toastr = { warning: (message) => warnings.push(String(message)) };
  const badContent = { choices: [{ message: { content: '这不是 JSON' } }] };
  const goodContent = { choices: [{ message: { content: JSON.stringify({ operations: [] }) } }] };
  let call = 0;
  installBrowserHost(async () => {
    call += 1;
    // 第 1 轮的 primary + JSON 纠错子请求都坏 → 触发一次重试；第 2 轮 primary 就好
    return jsonResponse(call <= 2 ? badContent : goodContent);
  });

  try {
    const result = await callOpenAICompatible({
      apiUrl: 'https://relay.example.test/v1',
      apiKey: 'k',
      model: 'm',
      apiTimeoutMs: 180000,
    }, { recent_messages: [] }, 'Return JSON.');
    assert.deepEqual(result, { operations: [] });
    assert.equal(warnings.length, 1, '应只重试一次');
    // 分母是总轮次 4，而不是旧的 maxRetries 3
    assert.match(warnings[0], /第 1\/4 次失败/);
    assert.doesNotMatch(warnings[0], /\/3 /);
  } finally {
    if (previousToastr === undefined) delete globalThis.toastr;
    else globalThis.toastr = previousToastr;
  }
});

test('the overall deadline terminates a run that keeps failing, without hanging forever', async () => {
  const badContent = { choices: [{ message: { content: '仍然不是 JSON' } }] };
  let calls = 0;
  installBrowserHost(async () => {
    calls += 1;
    return jsonResponse(badContent);
  });

  // 单次超时 1s → 总时限 4s。响应很快但一直坏，重试在第 3 次的 3s 间隔里撞上总时限，
  // 循环下一轮开头发现已到点，抛出总时限错误而不是继续无止境地试。
  await assert.rejects(
    callOpenAICompatible({
      apiUrl: 'https://relay.example.test/v1',
      apiKey: 'k',
      model: 'm',
      apiTimeoutMs: 1000,
    }, { recent_messages: [] }, 'Return JSON.'),
    (error) => isApiDeadlineError(error) && /总时限/.test(error.message),
  );
  assert.ok(calls > 0 && calls < 20, `请求次数应有界，实际 ${calls}`);
});

const RESPONSES_RESULT = {
  output: [{
    type: 'message',
    role: 'assistant',
    content: [{ type: 'output_text', text: JSON.stringify({ operations: [] }) }],
  }],
};

test('openai_responses format on vanilla SillyTavern goes through the /proxy/ transparent proxy', async () => {
  const calls = [];
  installBrowserHost(async (url, options) => {
    calls.push({ url, options });
    return jsonResponse(RESPONSES_RESULT);
  });

  const result = await callOpenAICompatible({
    apiUrl: 'https://opencode.example.test/zen/go/v1',
    apiKey: 'go-key',
    model: 'muse-spark-1.2-contributor',
    apiFormat: 'openai_responses',
  }, { recent_messages: [] }, 'Return JSON.');

  assert.deepEqual(result, { operations: [] });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, '/proxy/https://opencode.example.test/zen/go/v1/responses');
  const body = JSON.parse(calls[0].options.body);
  assert.equal(body.model, 'muse-spark-1.2-contributor');
  assert.equal(body.store, false);
  assert.equal(Array.isArray(body.input), true);
  assert.equal(body.input[0].role, 'developer');
  assert.deepEqual(body.text, { format: { type: 'json_object' } }, '默认格式化输出');
  assert.equal(calls[0].options.headers.Authorization, 'Bearer go-key');
  assert.equal(calls[0].options.headers['X-CSRF-Token'], 'test-csrf');
});

test('openai_responses format falls back to direct when the transparent proxy is disabled (404)', async () => {
  const calls = [];
  installBrowserHost(async (url, options) => {
    calls.push({ url, options });
    if (url.startsWith('/proxy/')) {
      return {
        ok: false,
        status: 404,
        async text() {
          return 'CORS proxy is disabled. Enable it in config.yaml or use the --corsProxy flag.';
        },
      };
    }
    return jsonResponse(RESPONSES_RESULT);
  });

  const result = await callOpenAICompatible({
    apiUrl: 'https://opencode.example.test/zen/go/v1',
    apiKey: 'go-key',
    model: 'muse-spark-1.2-contributor',
    apiFormat: 'openai_responses',
  }, { recent_messages: [] }, 'Return JSON.');

  assert.deepEqual(result, { operations: [] });
  assert.deepEqual(calls.map((call) => call.url), [
    '/proxy/https://opencode.example.test/zen/go/v1/responses',
    'https://opencode.example.test/zen/go/v1/responses',
  ]);
});

test('openai_responses format on TauriTavern uses the format-aware host proxy', async () => {
  const calls = [];
  globalThis.__TAURITAVERN__ = {};
  try {
    installBrowserHost(async (url, options) => {
      calls.push({ url, options });
      return jsonResponse({ choices: [{ message: { content: JSON.stringify({ operations: [] }) } }] });
    });

    const result = await callOpenAICompatible({
      apiUrl: 'https://opencode.example.test/zen/go/v1',
      apiKey: 'go-key',
      model: 'muse-spark-1.2-contributor',
      apiFormat: 'openai_responses',
    }, { recent_messages: [] }, 'Return JSON.');

    assert.deepEqual(result, { operations: [] });
    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, '/api/backends/chat-completions/generate');
    const body = JSON.parse(calls[0].options.body);
    assert.equal(body.custom_api_format, 'openai_responses');
    assert.equal(body.model, 'muse-spark-1.2-contributor');
    assert.equal(Array.isArray(body.messages), true);
  } finally {
    delete globalThis.__TAURITAVERN__;
  }
});

test('claude_messages format converts to Anthropic shape through the transparent proxy', async () => {
  const calls = [];
  installBrowserHost(async (url, options) => {
    calls.push({ url, options });
    return jsonResponse({ content: [{ type: 'text', text: JSON.stringify({ operations: [] }) }] });
  });

  const result = await callOpenAICompatible({
    apiUrl: 'https://opencode.example.test/zen/go/v1',
    apiKey: 'go-key',
    model: 'qwen3.8-max',
    apiFormat: 'claude_messages',
  }, { recent_messages: [] }, 'Return JSON.');

  assert.deepEqual(result, { operations: [] });
  assert.equal(calls[0].url, '/proxy/https://opencode.example.test/zen/go/v1/messages');
  const body = JSON.parse(calls[0].options.body);
  assert.equal(typeof body.system, 'string');
  assert.ok(body.max_tokens >= 1);
  assert.equal(body.messages.every((m) => m.role === 'user' || m.role === 'assistant'), true);
  assert.equal(calls[0].options.headers['x-api-key'], 'go-key');
  assert.equal(calls[0].options.headers['anthropic-version'], '2023-06-01');
});

const GEMINI_RESULT = {
  status: 'completed',
  steps: [{
    type: 'model_output',
    content: [{ type: 'text', text: JSON.stringify({ operations: [] }) }],
  }],
};

test('gemini_interactions format builds steps + system_instruction and injects /v1beta', async () => {
  const calls = [];
  installBrowserHost(async (url, options) => {
    calls.push({ url, options });
    return jsonResponse(GEMINI_RESULT);
  });

  const result = await callOpenAICompatible({
    // 裸主机名（无 /v1 或 /v1beta）：插件必须自动补 /v1beta，与 TauriTavern build_gemini_url 一致
    apiUrl: 'https://generativelanguage.googleapis.com',
    apiKey: 'goog-key',
    model: 'gemini-2.5-pro',
    apiFormat: 'gemini_interactions',
  }, { recent_messages: [] }, 'Return JSON.');

  assert.deepEqual(result, { operations: [] });
  assert.equal(calls[0].url, '/proxy/https://generativelanguage.googleapis.com/v1beta/interactions');
  const body = JSON.parse(calls[0].options.body);
  assert.equal(body.model, 'gemini-2.5-pro');
  assert.equal(body.stream, false);
  assert.equal(body.store, false);
  assert.equal(typeof body.system_instruction, 'string');
  assert.ok(body.system_instruction.length > 0);
  assert.equal(Array.isArray(body.input), true);
  assert.equal(body.input.every((s) => s.type === 'user_input' || s.type === 'model_output'), true);
  assert.equal(body.input.some((s) => s.type === 'user_input'), true);
  assert.ok(body.input.every((s) => Array.isArray(s.content) && s.content.every((b) => b.type === 'text')));
  assert.equal(calls[0].options.headers['x-goog-api-key'], 'goog-key');
  assert.equal(calls[0].options.headers.Authorization, undefined);
});

test('gemini_interactions keeps an explicit /v1beta base without double-prefixing', async () => {
  const calls = [];
  installBrowserHost(async (url, options) => {
    calls.push({ url, options });
    return jsonResponse(GEMINI_RESULT);
  });

  await callOpenAICompatible({
    apiUrl: 'https://generativelanguage.googleapis.com/v1beta',
    apiKey: 'goog-key',
    model: 'gemini-2.5-pro',
    apiFormat: 'gemini_interactions',
  }, { recent_messages: [] }, 'Return JSON.');

  assert.equal(calls[0].url, '/proxy/https://generativelanguage.googleapis.com/v1beta/interactions');
});

test('gemini_interactions on TauriTavern accepts already-normalized OpenAI choices', async () => {
  const calls = [];
  globalThis.__TAURITAVERN__ = {};
  try {
    installBrowserHost(async (url, options) => {
      calls.push({ url, options });
      return jsonResponse({ choices: [{ message: { content: JSON.stringify({ operations: [] }) } }] });
    });

    const result = await callOpenAICompatible({
      apiUrl: 'https://generativelanguage.googleapis.com/v1beta',
      apiKey: 'goog-key',
      model: 'gemini-2.5-pro',
      apiFormat: 'gemini_interactions',
    }, { recent_messages: [] }, 'Return JSON.');

    assert.deepEqual(result, { operations: [] });
    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, '/api/backends/chat-completions/generate');
    const body = JSON.parse(calls[0].options.body);
    assert.equal(body.custom_api_format, 'gemini_interactions');
    assert.equal(Array.isArray(body.messages), true);
    assert.equal(body.custom_include_headers, 'x-goog-api-key: goog-key');
    assert.doesNotMatch(body.custom_include_headers, /Authorization/);
  } finally {
    delete globalThis.__TAURITAVERN__;
  }
});

test('gemini_interactions rejects a completed response with no model_output text', async () => {
  installBrowserHost(async () => jsonResponse({
    status: 'completed',
    steps: [{ type: 'thought', signature: '' }],
  }));

  await assert.rejects(
    callOpenAICompatible({
      apiUrl: 'https://generativelanguage.googleapis.com/v1beta',
      apiKey: 'goog-key',
      model: 'gemini-2.5-pro',
      apiFormat: 'gemini_interactions',
      apiTimeoutMs: 1000,
    }, { recent_messages: [] }, 'Return JSON.'),
    (error) => /没有可消费的文本|总时限/.test(error.message),
  );
});

test('gemini_interactions surfaces a failed status as a retriable error', async () => {
  installBrowserHost(async () => jsonResponse({
    status: 'failed',
    error: { message: 'model overloaded' },
  }));

  await assert.rejects(
    callOpenAICompatible({
      apiUrl: 'https://generativelanguage.googleapis.com/v1beta',
      apiKey: 'goog-key',
      model: 'gemini-2.5-pro',
      apiFormat: 'gemini_interactions',
      apiTimeoutMs: 1000,
    }, { recent_messages: [] }, 'Return JSON.'),
    // failed 是可重试的上游错误：可能直接抛出，也可能在重试链里撞上总时限
    (error) => /Gemini Interactions 回传失败|总时限/.test(error.message),
  );
});

const GEMINI_GENERATE_CONTENT_RESULT = {
  candidates: [{
    content: { role: 'model', parts: [{ text: JSON.stringify({ operations: [] }) }] },
    finishReason: 'STOP',
  }],
};

/** node 里没有 window：请求走浏览器原生协议直连上游，按顺序回包并记下每次请求 */
function installDirectFetch(responses) {
  const calls = [];
  globalThis.fetch = async (url, options) => {
    calls.push({ url, options });
    const next = responses[Math.min(calls.length - 1, responses.length - 1)];
    return typeof next === 'function' ? next() : next;
  };
  return calls;
}

test('Google AI Studio：浏览器里先交给酒馆后端的 makersuite 源，由服务端代发与翻译', async () => {
  const calls = [];
  installBrowserHost(async (url, options) => {
    calls.push({ url, options });
    return jsonResponse({ choices: [{ message: { content: JSON.stringify({ operations: [] }) } }] });
  });

  const result = await callOpenAICompatible({
    // 使用者截图里的那种反代：代理预设 + 代理密码
    apiUrl: 'https://relay.example/proxy',
    apiKey: 'relay-password',
    model: 'gemini-2.5-pro',
    apiFormat: 'gemini_generate_content',
  }, { recent_messages: [] }, 'Return JSON.');

  assert.deepEqual(result, { operations: [] });
  assert.equal(calls.length, 1, '一条请求就够，不用再走浏览器原生协议');
  assert.equal(calls[0].url, '/api/backends/chat-completions/generate');
  assert.equal(calls[0].options.headers['X-CSRF-Token'], 'test-csrf');
  const body = JSON.parse(calls[0].options.body);
  assert.equal(body.chat_completion_source, 'makersuite');
  assert.equal(body.reverse_proxy, 'https://relay.example/proxy', '反代主机就是 Base URL');
  assert.equal(body.proxy_password, 'relay-password', '代理密码就是这一页的 API Key');
  assert.equal(body.model, 'gemini-2.5-pro');
  assert.equal(body.use_sysprompt, true, '系统提示词要 ST 放进 systemInstruction');
  assert.equal(body.stream, false, '不声明串流：反代对非串流请求会一直等到内容出来');
  assert.equal(body.responseMimeType, 'application/json', '格式化输出翻成 responseMimeType');
  assert.equal(Array.isArray(body.messages), true);
  assert.equal(body.contents, undefined, '原生协议那份请求体不发给酒馆后端');
});

test('Google AI Studio：交给酒馆后端时反代网址去掉版本段（版本由 ST 自己补，免得叠成两层）', async () => {
  const calls = [];
  installBrowserHost(async (url, options) => {
    calls.push({ url, options });
    return jsonResponse({ choices: [{ message: { content: '{"operations":[]}' } }] });
  });

  await callOpenAICompatible({
    apiUrl: 'https://my-relay.example/v1beta',
    apiKey: 'relay-password',
    model: 'gemini-2.5-pro',
    apiFormat: 'gemini_generate_content',
  }, { recent_messages: [] }, 'Return JSON.');

  const body = JSON.parse(calls[0].options.body);
  assert.equal(body.reverse_proxy, 'https://my-relay.example', 'ST 会补 /v1beta/models/…');
});

test('Google AI Studio：走酒馆后端时不试原生工具调用（ST 只把正文放回 choices），直接用文本协议', async () => {
  const calls = [];
  installBrowserHost(async (url, options) => {
    calls.push({ url, options });
    return jsonResponse({ choices: [{ message: { content: JSON.stringify({ tool_calls: [], character_checks: [] }) } }] });
  });

  const result = await callOpenAICompatible({
    apiUrl: 'https://relay.example/proxy',
    apiKey: 'relay-password',
    model: 'gemini-2.5-pro',
    apiFormat: 'gemini_generate_content',
    replyFormat: 'tools',
  }, {
    tracked_females: ['艾拉'],
    recent_messages: [],
    available_tools: [{ name: 'bsPassedTime', description: '推进时间', input_schema: { type: 'object', properties: { hour: { type: 'integer' } } } }],
  }, 'Return JSON.', { flow: 'tracker', nativeTools: true });

  assert.deepEqual(result, { tool_calls: [], character_checks: [] });
  assert.equal(calls.length, 1, '一轮就完成，不浪费一次注定读不回来的工具调用');
  const body = JSON.parse(calls[0].options.body);
  assert.equal(body.tools, undefined, '不往 ST 递 tools：它翻得出请求，却不会把 functionCall 放回 choices');
});

test('Google AI Studio：酒馆后端不认这个来源时，退回浏览器原生协议', async () => {
  const calls = [];
  installBrowserHost(async (url, options) => {
    calls.push({ url, options });
    if (url === '/api/backends/chat-completions/generate') return jsonResponse({ error: true }, 404);
    return jsonResponse(GEMINI_GENERATE_CONTENT_RESULT);
  });

  const result = await callOpenAICompatible({
    apiUrl: 'https://generativelanguage.googleapis.com',
    apiKey: 'AIza-test',
    model: 'gemini-2.5-flash',
    apiFormat: 'gemini_generate_content',
  }, { recent_messages: [] }, 'Return JSON.');

  assert.deepEqual(result, { operations: [] });
  assert.equal(calls.length, 2, '先撞一次酒馆后端，退回原生协议');
  // 原生协议先走浏览器直连：对外开放的反代一般对浏览器放行，酒馆的 /proxy/ 反而可能被云端挡住
  assert.equal(
    calls[1].url,
    'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=AIza-test',
  );
  assert.equal(calls[1].options.headers['x-goog-api-key'], 'AIza-test');
  assert.equal(calls[1].options.headers.Authorization, undefined, 'Google 把 Bearer 当 OAuth 令牌，不能带');
  const body = JSON.parse(calls[1].options.body);
  assert.equal(body.model, undefined, '模型在路径里，不进 body');
  assert.equal(body.messages, undefined);
  assert.equal(body.contents[0].role, 'user');
  assert.equal(body.systemInstruction.parts[0].text, 'Return JSON.');
  assert.equal(body.generationConfig.temperature, 0.2);
  assert.equal(body.generationConfig.responseMimeType, 'application/json');
  assert.deepEqual(body.safetySettings.map((setting) => setting.threshold), ['OFF', 'OFF', 'OFF', 'OFF', 'OFF']);
});

test('Google AI Studio：直连被 CORS 挡下时改走酒馆 /proxy/ 透传', async () => {
  const calls = [];
  installBrowserHost(async (url, options) => {
    calls.push({ url, options });
    if (url === '/api/backends/chat-completions/generate') return jsonResponse({ error: true }, 404);
    if (String(url).startsWith('https://')) throw new TypeError('Failed to fetch');
    return jsonResponse(GEMINI_GENERATE_CONTENT_RESULT);
  });

  const result = await callOpenAICompatible({
    apiUrl: 'https://relay.example',
    apiKey: 'relay-key',
    model: 'gemini-2.5-pro',
    apiFormat: 'gemini_generate_content',
  }, { recent_messages: [] }, 'Return JSON.');

  assert.deepEqual(result, { operations: [] });
  assert.deepEqual(calls.map((call) => call.url), [
    '/api/backends/chat-completions/generate',
    'https://relay.example/v1beta/models/gemini-2.5-pro:generateContent?key=relay-key',
    '/proxy/https://relay.example/v1beta/models/gemini-2.5-pro:generateContent?key=relay-key',
  ]);
});

test('Google AI Studio：后端回 4xx 后本次工作阶段不再撞它，原生直连一次就够', async () => {
  const calls = [];
  installBrowserHost(async (url, options) => {
    calls.push({ url, options });
    if (url === '/api/backends/chat-completions/generate') {
      return jsonResponse('ForbiddenError: invalid csrf token', 403);
    }
    return jsonResponse(GEMINI_GENERATE_CONTENT_RESULT);
  });
  const settings = {
    apiUrl: 'https://relay.example/proxy', apiKey: 'relay-password', model: 'gemini-2.5-pro', apiFormat: 'gemini_generate_content',
  };

  await callOpenAICompatible(settings, { recent_messages: [] }, 'Return JSON.');
  assert.deepEqual(calls.map((call) => call.url), [
    '/api/backends/chat-completions/generate',
    '/csrf-token',
    'https://relay.example/proxy/v1beta/models/gemini-2.5-pro:generateContent?key=relay-password',
  ], '后端被拒、重新领 token 也领不到后改浏览器直连，不绕 /proxy/');

  calls.length = 0;
  await callOpenAICompatible(settings, { recent_messages: [] }, 'Return JSON.');
  assert.deepEqual(calls.map((call) => call.url), [
    'https://relay.example/proxy/v1beta/models/gemini-2.5-pro:generateContent?key=relay-password',
  ], '本次工作阶段不再先撞后端');
});

test('Google AI Studio：两跳都失败时，错误里同时写明后端与原生那一跳的回答', async () => {
  installBrowserHost(async (url) => {
    if (url === '/api/backends/chat-completions/generate') {
      return jsonResponse('ForbiddenError: invalid csrf token', 403);
    }
    return jsonResponse('error code: 1010', 403);
  });

  await assert.rejects(
    callOpenAICompatible({
      apiUrl: 'https://relay.example/proxy', apiKey: 'relay-password', model: 'gemini-2.5-pro', apiFormat: 'gemini_generate_content',
    }, { recent_messages: [] }, 'Return JSON.'),
    (error) => /API 403/.test(error.message)
      && /先经酒馆后端代发（makersuite）被酒馆拒绝：HTTP 403，CSRF token 已失效/.test(error.message)
      && /1010/.test(error.message),
  );
});

test('Google AI Studio 串流：SSE 逐块拼回一份 generateContent 回覆（文字拼段、thought 与工具调用分开）', () => {
  const sse = [
    'data: {"candidates":[{"content":{"role":"model","parts":[{"text":"{\\"operations\\":"}]}}]}',
    '',
    'data: {"candidates":[{"content":{"role":"model","parts":[{"text":"[]}"}]}}]}',
    '',
    // 思考摘要单独一段，不能混进要解析的 JSON
    'data: {"candidates":[{"content":{"role":"model","parts":[{"text":"想一想","thought":true}]}}]}',
    '',
    // 工具调用在串流里是整块到的
    'data: {"candidates":[{"content":{"role":"model","parts":[{"functionCall":{"name":"bsPassedTime","args":{"hour":2}}}]},"finishReason":"STOP"}],"usageMetadata":{"totalTokenCount":42}}',
    '',
  ].join('\n');

  const assembled = assembleGeminiSse(sse);
  const parts = assembled.candidates[0].content.parts;
  assert.deepEqual(parts[0], { text: '{"operations":[]}' }, '同一段文字要拼成一个 part');
  assert.deepEqual(parts[1], { thought: true, text: '想一想' });
  assert.deepEqual(parts[2], { functionCall: { name: 'bsPassedTime', args: { hour: 2 } } });
  assert.equal(assembled.candidates[0].finishReason, 'STOP');
  assert.equal(assembled.usageMetadata.totalTokenCount, 42);

  // 拼好的回覆与整份 JSON 走同一条正规化
  const normalized = normalizeGeminiGenerateContentData(assembled);
  assert.equal(normalized.choices[0].message.content, '{"operations":[]}');
  assert.equal(normalized.choices[0].message.tool_calls[0].function.name, 'bsPassedTime');
  assert.equal(assembleGeminiSse('not sse at all'), null);
});

test('Google AI Studio：中转硬回 SSE 时拼回整份再解析（插件自己从不请求串流）', async () => {
  const sse = [
    'data: {"candidates":[{"content":{"role":"model","parts":[{"text":"{\\"operations\\":"}]}}]}',
    '',
    'data: {"candidates":[{"content":{"role":"model","parts":[{"text":"[]}"}]},"finishReason":"STOP"}]}',
    '',
  ].join('\n');
  const calls = installDirectFetch([textResponse(sse)]);

  const result = await callOpenAICompatible({
    apiUrl: 'https://generativelanguage.googleapis.com',
    apiKey: 'AIza-test',
    model: 'gemini-2.5-flash',
    apiFormat: 'gemini_generate_content',
  }, { recent_messages: [] }, 'Return JSON.');

  assert.deepEqual(result, { operations: [] });
  assert.equal(
    calls[0].url,
    'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=AIza-test',
    '请求的是非串流端点：反代对没声明串流的请求会一直等到内容出来',
  );
});

test('Google AI Studio：交给酒馆后端时也不声明串流', async () => {
  const calls = [];
  installBrowserHost(async (url, options) => {
    calls.push({ url, options });
    return jsonResponse({ choices: [{ message: { content: '{"operations":[]}' } }] });
  });

  const result = await callOpenAICompatible({
    apiUrl: 'https://relay.example/proxy',
    apiKey: 'relay-password',
    model: 'gemini-2.5-pro',
    apiFormat: 'gemini_generate_content',
  }, { recent_messages: [] }, 'Return JSON.');

  assert.deepEqual(result, { operations: [] });
  assert.equal(JSON.parse(calls[0].options.body).stream, false);
});

/** 让宿主提供 generateRaw / generateQuietPrompt：模拟酒馆的生成接口 */
function installHostGeneration({ generateRaw = null, generateQuietPrompt = null, chatCompletionSettings = null } = {}) {
  globalThis.SillyTavern = {
    getRequestHeaders: () => ({ 'X-ST-Header': 'host-value' }),
    getContext: () => ({
      ...(generateRaw ? { generateRaw } : {}),
      ...(generateQuietPrompt ? { generateQuietPrompt } : {}),
      ...(chatCompletionSettings ? { chatCompletionSettings } : {}),
    }),
  };
}

test('跟随酒馆设定：不走 HTTP，直接借酒馆的 generateRaw，回覆照常解析成 JSON', async () => {
  const calls = [];
  installBrowserHost(async (url, options) => {
    calls.push({ url, options });
    return jsonResponse(GEMINI_GENERATE_CONTENT_RESULT);
  });
  const rawCalls = [];
  installHostGeneration({
    generateRaw: async (args) => {
      rawCalls.push(args);
      return JSON.stringify({ operations: [] });
    },
    chatCompletionSettings: { chat_completion_source: 'makersuite', google_model: 'gemini-2.5-pro' },
  });

  const result = await callOpenAICompatible({
    apiUrl: '', apiKey: '', model: '', apiFormat: 'follow_host',
  }, { recent_messages: [] }, 'Return JSON.');

  assert.deepEqual(result, { operations: [] });
  assert.equal(calls.length, 0, '完全不碰自己填的网址与金钥');
  assert.equal(rawCalls.length, 1);
  assert.equal(rawCalls[0].systemPrompt, 'Return JSON.');
  assert.deepEqual(JSON.parse(rawCalls[0].prompt), { recent_messages: [] });
  // 模型清单也直接沿用酒馆那条连接
  assert.deepEqual(await fetchModelList({ apiFormat: 'follow_host' }), ['gemini-2.5-pro']);
});

test('跟随酒馆设定：没有 generateRaw 的版本退回 generateQuietPrompt；两者都没有就说清楚', async () => {
  installBrowserHost(async () => jsonResponse(GEMINI_GENERATE_CONTENT_RESULT));
  const quietCalls = [];
  installHostGeneration({
    generateQuietPrompt: async (args) => {
      quietCalls.push(args);
      return '```json\n{"operations":[]}\n```';
    },
  });

  const result = await callOpenAICompatible({ apiFormat: 'follow_host' }, { recent_messages: [] }, 'Return JSON.');
  assert.deepEqual(result, { operations: [] }, '围栏里的 JSON 也要认');
  assert.equal(quietCalls.length, 1);
  assert.equal(quietCalls[0].skipWIAN, true);
  assert.match(quietCalls[0].quietPrompt, /^Return JSON\./);

  installHostGeneration({});
  await assert.rejects(
    callOpenAICompatible({ apiFormat: 'follow_host' }, { recent_messages: [] }, 'Return JSON.'),
    /没有提供「跟随酒馆设定」所需的生成接口/,
  );
});

test('最后兜底：主连接 401 时改借酒馆设定完成，返回酒馆那次的结果', async () => {
  const calls = [];
  installBrowserHost(async (url, options) => {
    calls.push({ url, options });
    return jsonResponse({ error: { message: 'invalid api key' } }, 401);
  });
  const rawCalls = [];
  installHostGeneration({
    generateRaw: async (args) => {
      rawCalls.push(args);
      return JSON.stringify({ operations: [{ rescued: true }] });
    },
  });

  const result = await callOpenAICompatible({
    apiUrl: 'https://relay.example/v1beta',
    apiKey: 'bad-key',
    model: 'gemini-2.5-pro',
    apiFormat: 'gemini_generate_content',
    hostFallbackEnabled: true,
  }, { recent_messages: [] }, 'Return JSON.');

  assert.deepEqual(result, { operations: [{ rescued: true }] });
  // 主连接两跳都失败：酒馆后端代发一次，退回原生直连一次（401 不重试）
  assert.equal(calls.length, 2);
  assert.equal(rawCalls.length, 1, '然后用酒馆设定跑了一次');
});

test('最后兜底：默认关（opt-in），主连接失败也不换道', async () => {
  installBrowserHost(async () => jsonResponse({ error: { message: 'invalid api key' } }, 401));
  const rawCalls = [];
  installHostGeneration({
    generateRaw: async (args) => {
      rawCalls.push(args);
      return JSON.stringify({ operations: [] });
    },
  });

  await assert.rejects(
    callOpenAICompatible({
      apiUrl: 'https://relay.example/v1beta',
      apiKey: 'bad-key',
      model: 'gemini-2.5-pro',
      apiFormat: 'gemini_generate_content',
    }, { recent_messages: [] }, 'Return JSON.'),
    /API 401/,
  );
  assert.equal(rawCalls.length, 0, '默认不动用主聊天的模型与额度');
});

test('最后兜底：请求逾时不换道（兜底那条路不受本页超时控制）', async () => {
  installBrowserHost((url, options) => new Promise((_resolve, reject) => {
    options.signal?.addEventListener('abort', () => {
      const error = new Error('The operation was aborted.');
      error.name = 'AbortError';
      reject(error);
    });
  }));
  const rawCalls = [];
  installHostGeneration({
    generateRaw: async (args) => {
      rawCalls.push(args);
      return JSON.stringify({ operations: [] });
    },
  });

  await assert.rejects(
    callOpenAICompatible({
      apiUrl: 'https://relay.example/v1beta',
      apiKey: 'k',
      model: 'gemini-2.5-pro',
      apiFormat: 'gemini_generate_content',
      hostFallbackEnabled: true,
      apiTimeoutMs: 1000,
    }, { recent_messages: [] }, 'Return JSON.'),
    (error) => isApiTimeoutError(error),
  );
  assert.equal(rawCalls.length, 0, '设了上限就不该换成一条不受上限约束的路');
});

test('最后兜底：宿主只有 generateQuietPrompt 时不兜底（那条路会连角色卡一起送）', async () => {
  installBrowserHost(async () => jsonResponse({ error: { message: 'invalid api key' } }, 401));
  const quietCalls = [];
  installHostGeneration({
    generateQuietPrompt: async (args) => {
      quietCalls.push(args);
      return JSON.stringify({ operations: [] });
    },
  });

  await assert.rejects(
    callOpenAICompatible({
      apiUrl: 'https://relay.example/v1beta',
      apiKey: 'bad-key',
      model: 'gemini-2.5-pro',
      apiFormat: 'gemini_generate_content',
      hostFallbackEnabled: true,
    }, { recent_messages: [] }, 'Return JSON.'),
    /API 401/,
  );
  assert.equal(quietCalls.length, 0, '自动兜底只认 generateRaw');
});

test('Google AI Studio 原生协议：Base URL 留空就用官方主机', async () => {
  const calls = installDirectFetch([jsonResponse(GEMINI_GENERATE_CONTENT_RESULT)]);

  await callOpenAICompatible({
    apiUrl: '',
    apiKey: 'AIza-test',
    model: 'gemini-2.5-flash',
    apiFormat: 'gemini_generate_content',
  }, { recent_messages: [] }, 'Return JSON.');

  assert.equal(
    calls[0].url,
    'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=AIza-test',
  );
});

test('Google AI Studio 原生协议：反代主机照同样规则拼路径，带 /v1 或 /v1beta 的网址不会叠两层版本', async () => {
  const calls = installDirectFetch([jsonResponse(GEMINI_GENERATE_CONTENT_RESULT)]);
  const settings = (apiUrl) => ({
    apiUrl, apiKey: 'relay-key', model: 'gemini-2.5-pro', apiFormat: 'gemini_generate_content',
  });

  await callOpenAICompatible(settings('https://my-relay.example/v1beta'), { recent_messages: [] }, 'Return JSON.');
  assert.equal(calls[0].url, 'https://my-relay.example/v1beta/models/gemini-2.5-pro:generateContent?key=relay-key');

  calls.length = 0;
  await callOpenAICompatible(settings('https://my-relay.example/v1'), { recent_messages: [] }, 'Return JSON.');
  assert.equal(calls[0].url, 'https://my-relay.example/v1/models/gemini-2.5-pro:generateContent?key=relay-key');

  calls.length = 0;
  await callOpenAICompatible(settings('https://my-relay.example'), { recent_messages: [] }, 'Return JSON.');
  assert.equal(calls[0].url, 'https://my-relay.example/v1beta/models/gemini-2.5-pro:generateContent?key=relay-key');
});

test('Google AI Studio 原生协议：把整条端点贴进 Base URL 也认得（主机、版本、模型照旧重拼）', async () => {
  const calls = installDirectFetch([jsonResponse(GEMINI_GENERATE_CONTENT_RESULT)]);

  await callOpenAICompatible({
    apiUrl: 'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-pro:generateContent',
    apiKey: 'AIza-test',
    model: 'gemini-2.5-pro',
    apiFormat: 'gemini_generate_content',
  }, { recent_messages: [] }, 'Return JSON.');

  assert.equal(
    calls[0].url,
    'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-pro:generateContent?key=AIza-test',
  );
});

test('Google AI Studio：状态栏与错误消息里的网址隐去 ?key=', () => {
  assert.equal(
    redactApiUrl('https://generativelanguage.googleapis.com/v1beta/models/x:generateContent?key=AIza-secret'),
    'https://generativelanguage.googleapis.com/v1beta/models/x:generateContent?key=***',
  );
  assert.equal(
    redactApiUrl('https://relay.example/v1beta/models/x:generateContent?alt=sse&key=sk-1'),
    'https://relay.example/v1beta/models/x:generateContent?alt=sse&key=***',
  );
  assert.equal(redactApiUrl('https://relay.example/v1/models'), 'https://relay.example/v1/models');
});

test('Google AI Studio 回应：跳过 thought、正文逐段拼接，工具调用读成 tool_calls', () => {
  const withThought = normalizeGeminiGenerateContentData({
    candidates: [{
      content: { parts: [{ text: '先想一下', thought: true }, { text: '{"operations":' }, { text: '[]}' }] },
      finishReason: 'STOP',
    }],
  });
  assert.deepEqual(withThought.choices[0].message, { content: '{"operations":[]}' });

  const withTools = normalizeGeminiGenerateContentData({
    candidates: [{
      content: { parts: [{ functionCall: { name: 'bsPassedTime', args: { hour: 2 } } }] },
      finishReason: 'STOP',
    }],
  });
  assert.equal(withTools.choices[0].message.content, '', '只有工具调用时没有文字，不能报错');
  assert.equal(withTools.choices[0].message.tool_calls[0].function.name, 'bsPassedTime');
  assert.deepEqual(withTools.choices[0].message.tool_calls[0].function.arguments, { hour: 2 });
});

test('Google AI Studio 回应异常分开报：没有 candidate、被封禁、被截断', () => {
  assert.throws(() => normalizeGeminiGenerateContentData({}), /没有 candidate/);
  assert.throws(
    () => normalizeGeminiGenerateContentData({ promptFeedback: { blockReason: 'SAFETY' } }),
    /blockReason: SAFETY/,
  );
  assert.throws(
    () => normalizeGeminiGenerateContentData({ candidates: [{ content: { parts: [] }, finishReason: 'MAX_TOKENS' }] }),
    /MAX_TOKENS/,
  );
  assert.throws(
    () => normalizeGeminiGenerateContentData({ candidates: [{ content: { parts: [] }, finishReason: 'SAFETY' }] }),
    /安全过滤/,
  );
});

test('Google AI Studio：模型清单先问酒馆后端，只留能 generateContent 的', async () => {
  const calls = [];
  installBrowserHost(async (url, options) => {
    calls.push({ url, options });
    return jsonResponse({ data: [{ id: 'gemini-2.5-pro' }, { id: 'gemini-2.5-flash' }] });
  });

  const models = await fetchModelList({
    apiUrl: 'https://relay.example/proxy',
    apiKey: 'relay-password',
    apiFormat: 'gemini_generate_content',
  });

  assert.deepEqual(models, ['gemini-2.5-flash', 'gemini-2.5-pro']);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, '/api/backends/chat-completions/status');
  const body = JSON.parse(calls[0].options.body);
  assert.equal(body.chat_completion_source, 'makersuite');
  assert.equal(body.reverse_proxy, 'https://relay.example/proxy');
  assert.equal(body.proxy_password, 'relay-password');
});

test('Google AI Studio：酒馆后端取不到清单时说明原因（不假装是网址填错）', async () => {
  installBrowserHost(async () => jsonResponse({ error: true, bypass: true, data: { data: [] } }));

  await assert.rejects(
    fetchModelList({ apiUrl: 'https://relay.example/proxy', apiKey: 'relay-password', apiFormat: 'gemini_generate_content' }),
    /酒馆后端拿不到 Google 模型清单/,
  );
});

test('Google AI Studio：酒馆后端没有这个端点时，退回浏览器原生 /models', async () => {
  const calls = [];
  installBrowserHost(async (url, options) => {
    calls.push({ url, options });
    if (url === '/api/backends/chat-completions/status') return jsonResponse({ error: true }, 404);
    return jsonResponse({
      models: [
        { name: 'models/gemini-2.5-pro', supportedGenerationMethods: ['generateContent', 'countTokens'] },
        { name: 'models/text-embedding-004', supportedGenerationMethods: ['embedContent'] },
        { name: 'tunedModels/my-model', supportedGenerationMethods: ['generateContent'] },
      ],
    });
  });

  const models = await fetchModelList({
    apiUrl: 'https://generativelanguage.googleapis.com',
    apiKey: 'AIza-test',
    apiFormat: 'gemini_generate_content',
  });

  assert.deepEqual(models, ['gemini-2.5-pro', 'tunedModels/my-model'], '去掉 models/ 前缀，tunedModels 保留路径');
  assert.equal(calls.length, 2);
  assert.equal(calls[1].url, 'https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000&key=AIza-test');
  assert.equal(calls[1].options.method, 'GET');
  assert.equal(calls[1].options.headers['x-goog-api-key'], 'AIza-test');
});

test('normalizeReasoningEffort accepts 8 levels with auto fallback', () => {
  assert.equal(normalizeReasoningEffort('high'), 'high');
  assert.equal(normalizeReasoningEffort('XHigh'), 'xhigh');
  assert.equal(normalizeReasoningEffort('Minimal'), 'minimal');
  assert.equal(normalizeReasoningEffort('Ultra'), 'ultra');
  assert.equal(normalizeReasoningEffort('Auto'), 'auto');
  assert.equal(normalizeReasoningEffort(undefined), 'auto');
  assert.equal(normalizeReasoningEffort(''), 'auto');
  // 已移除的 False 档：旧存档残留值按非法处理，回退 auto（不传参）
  assert.equal(normalizeReasoningEffort('false'), 'auto');
});

function proxyBodyOf(calls) {
  assert.equal(calls[0].url, '/api/backends/chat-completions/generate');
  return JSON.parse(calls[0].options.body);
}

test('reasoning effort defaults to auto: parameter omitted on the host proxy body', async () => {
  const calls = [];
  installBrowserHost(async (url, options) => {
    calls.push({ url, options });
    return jsonResponse({
      choices: [{ message: { content: JSON.stringify({ operations: [] }) } }],
    });
  });

  await callOpenAICompatible({
    apiUrl: 'https://example-model-host.test/v1/chat/completions',
    apiKey: 'secret-key',
    model: 'grok-compatible',
  }, { recent_messages: [] }, 'Return JSON.');

  // 默认 Auto = 不传 reasoning_effort——与插件引入该选项之前的请求体完全一致，
  // 存量使用者零影响
  assert.equal('reasoning_effort' in proxyBodyOf(calls), false);
});

test('reasoning effort auto/removed-false/invalid omit; levels pass through', async () => {
  for (const [setting, expected, present] of [
    ['auto', undefined, false],
    // 已移除的 False 档：残留值回退 auto（省略），不会把 false 传给上游
    ['false', undefined, false],
    ['minimal', 'minimal', true],
    ['high', 'high', true],
    ['ultra', 'ultra', true],
    ['max', 'max', true],
  ]) {
    const calls = [];
    installBrowserHost(async (url, options) => {
      calls.push({ url, options });
      return jsonResponse({
        choices: [{ message: { content: JSON.stringify({ operations: [] }) } }],
      });
    });
    await callOpenAICompatible({
      apiUrl: 'https://example-model-host.test/v1/chat/completions',
      apiKey: 'secret-key',
      model: 'grok-compatible',
      reasoningEffort: setting,
    }, { recent_messages: [] }, 'Return JSON.');
    const body = proxyBodyOf(calls);
    assert.equal('reasoning_effort' in body, present, `${setting} present=${present}`);
    if (present) assert.equal(body.reasoning_effort, expected);
  }
});

test('reasoning effort rides the format-aware host proxy for non-compat formats', async () => {
  const calls = [];
  globalThis.__TAURITAVERN__ = {};
  try {
    installBrowserHost(async (url, options) => {
      calls.push({ url, options });
      return jsonResponse({ choices: [{ message: { content: JSON.stringify({ operations: [] }) } }] });
    });

    await callOpenAICompatible({
      apiUrl: 'https://opencode.example.test/zen/go/v1',
      apiKey: 'go-key',
      model: 'muse-spark-1.2-contributor',
      apiFormat: 'openai_responses',
      reasoningEffort: 'xhigh',
    }, { recent_messages: [] }, 'Return JSON.');

    const body = proxyBodyOf(calls);
    assert.equal(body.custom_api_format, 'openai_responses');
    assert.equal(body.reasoning_effort, 'xhigh');
  } finally {
    delete globalThis.__TAURITAVERN__;
  }
});

test('direct Responses payload carries reasoning.effort; direct Claude omits it', async () => {
  // Responses 直连（透传代理 404 回退）：档位进 reasoning.effort
  const responsesCalls = [];
  installBrowserHost(async (url, options) => {
    responsesCalls.push({ url, options });
    if (url.startsWith('/proxy/')) {
      return { ok: false, status: 404, async text() { return 'disabled'; } };
    }
    return jsonResponse(RESPONSES_RESULT);
  });
  await callOpenAICompatible({
    apiUrl: 'https://opencode.example.test/zen/go/v1',
    apiKey: 'go-key',
    model: 'muse-spark-1.2-contributor',
    apiFormat: 'openai_responses',
    reasoningEffort: 'high',
  }, { recent_messages: [] }, 'Return JSON.');
  const responsesBody = JSON.parse(responsesCalls[responsesCalls.length - 1].options.body);
  assert.deepEqual(responsesBody.reasoning, { effort: 'high' });

  // Claude 直连原生格式没有档位概念（thinking 要 token 数）：不发送，不编造
  const claudeCalls = [];
  installBrowserHost(async (url, options) => {
    claudeCalls.push({ url, options });
    return jsonResponse({ content: [{ type: 'text', text: JSON.stringify({ operations: [] }) }] });
  });
  await callOpenAICompatible({
    apiUrl: 'https://opencode.example.test/zen/go/v1',
    apiKey: 'go-key',
    model: 'qwen3.8-max',
    apiFormat: 'claude_messages',
    reasoningEffort: 'high',
  }, { recent_messages: [] }, 'Return JSON.');
  const claudeBody = JSON.parse(claudeCalls[0].options.body);
  assert.equal('reasoning_effort' in claudeBody, false);
  assert.equal('reasoning' in claudeBody, false);
  assert.equal('thinking' in claudeBody, false);
});

async function collectTemperaturesThroughJsonRetry(settings) {
  const temps = [];
  let calls = 0;
  installBrowserHost(async (url, options) => {
    calls += 1;
    temps.push(JSON.parse(options.body).temperature);
    // 首轮回非 JSON，逼出同轮 JSON 纠错重试
    const content = calls === 1 ? 'not json' : JSON.stringify({ operations: [] });
    return jsonResponse({ choices: [{ message: { content } }] });
  });
  await callOpenAICompatible({
    apiUrl: 'https://relay.example.test/v1',
    apiKey: 'k',
    model: 'm',
    apiTimeoutMs: 180000,
    ...settings,
  }, { recent_messages: [] }, 'Return JSON.');
  return temps;
}

test('normalizeTemperatureMode defaults to legacy with three states', () => {
  assert.equal(normalizeTemperatureMode('omit'), 'omit');
  assert.equal(normalizeTemperatureMode('Manual'), 'manual');
  assert.equal(normalizeTemperatureMode('legacy'), 'legacy');
  assert.equal(normalizeTemperatureMode(undefined), 'legacy');
  assert.equal(normalizeTemperatureMode(''), 'legacy');
  assert.equal(normalizeTemperatureMode('auto'), 'legacy');
});

test('temperature default and legacy follow upstream logic: 0.2 primary, 0.1 retry', async () => {
  assert.deepEqual(await collectTemperaturesThroughJsonRetry({}), [0.2, 0.1]);
  assert.deepEqual(await collectTemperaturesThroughJsonRetry({ temperature: null }), [0.2, 0.1]);
  assert.deepEqual(await collectTemperaturesThroughJsonRetry({ temperatureMode: 'legacy' }), [0.2, 0.1]);
  // 非 manual 档的裸 0.2 仍走上游逻辑（0.2 是否固定由档位决定）
  assert.deepEqual(await collectTemperaturesThroughJsonRetry({ temperature: 0.2 }), [0.2, 0.1]);
});

test('temperature omit mode sends no temperature on primary or retry', async () => {
  const bodies = [];
  let calls = 0;
  installBrowserHost(async (url, options) => {
    calls += 1;
    bodies.push(JSON.parse(options.body));
    const content = calls === 1 ? 'not json' : JSON.stringify({ operations: [] });
    return jsonResponse({ choices: [{ message: { content } }] });
  });
  await callOpenAICompatible({
    apiUrl: 'https://relay.example.test/v1',
    apiKey: 'k',
    model: 'm',
    apiTimeoutMs: 180000,
    temperatureMode: 'omit',
  }, { recent_messages: [] }, 'Return JSON.');
  assert.equal(bodies.length, 2);
  for (const body of bodies) assert.equal('temperature' in body, false);
});

test('manual temperature wins on both primary and retry', async () => {
  assert.deepEqual(
    await collectTemperaturesThroughJsonRetry({ temperatureMode: 'manual', temperature: 1 }),
    [1, 1],
  );
  // manual 档无有效数字时回落上游逻辑，不发残缺值
  assert.deepEqual(
    await collectTemperaturesThroughJsonRetry({ temperatureMode: 'manual' }),
    [0.2, 0.1],
  );
});

test('fresh settings default to legacy temperature mode without a stored temperature', () => {
  const ctx = { chatId: 'temp-fresh', extensionSettings: { bs_biotracker: {} }, saveSettingsDebounced() {} };
  globalThis.SillyTavern = { getContext: () => ctx };
  // 新用户／未配过 → legacy＋null，走上游逻辑
  const fresh = getSettings(ctx);
  assert.equal(fresh.temperatureMode, 'legacy');
  assert.equal(fresh.temperature, null);
});

test('manual 0.2 is fixed like any other value: [0.2, 0.2]', async () => {
  // 手动档下 0.2 与其他值一视同仁：主请求与纠错重试都固定 0.2，预设不可覆盖
  assert.deepEqual(
    await collectTemperaturesThroughJsonRetry({ temperatureMode: 'manual', temperature: 0.2 }),
    [0.2, 0.2],
  );
  assert.equal(resolveUserTemperature({ temperature: 0.2 }), 0.2);
  assert.equal(resolveUserTemperature({ temperature: null }), null);
  assert.equal(resolveUserTemperature({}), null);
  assert.equal(resolveUserTemperature({ temperature: 1 }), 1);
});

// ---- 使用者终止 ----
function installHangingHost(calls) {
  installBrowserHost((url, options) => {
    calls.push({ url, options });
    return new Promise((_resolve, reject) => {
      options.signal?.addEventListener('abort', () => {
        const error = new Error('The operation was aborted.');
        error.name = 'AbortError';
        reject(error);
      });
    });
  });
}

const hangingSettings = { apiUrl: 'https://relay.example.test/v1', apiKey: 'k', model: 'm', apiTimeoutMs: 0 };

test('使用者终止：进行中的请求立刻中断、不重试，错误标记为使用者终止', async () => {
  const calls = [];
  installHangingHost(calls);
  const pending = callOpenAICompatible(hangingSettings, { recent_messages: [] }, 'Return JSON.', { flow: 'diary' });
  await new Promise((resolve) => setTimeout(resolve, 10));
  assert.deepEqual(getActiveApiRequests().map((request) => [request.flow, request.label]), [['diary', '日记']]);
  assert.equal(abortActiveApiRequests({ flow: 'diary' }), 1);
  await assert.rejects(pending, (error) => isApiUserAbortError(error) && !isApiDeadlineError(error) && /日记已由使用者终止/.test(error.message));
  assert.equal(calls.length, 1, '终止后不再重试');
  assert.deepEqual(getActiveApiRequests(), [], '结束后从进行中清单移除');
});

test('只终止指定流程：其他流程的请求照常进行', async () => {
  const calls = [];
  installHangingHost(calls);
  const tracker = callOpenAICompatible(hangingSettings, { recent_messages: [] }, 'Return JSON.', { flow: 'tracker' });
  const diary = callOpenAICompatible(hangingSettings, { recent_messages: [] }, 'Return JSON.', { flow: 'diary' });
  await new Promise((resolve) => setTimeout(resolve, 10));
  assert.equal(abortActiveApiRequests({ flow: 'tracker' }), 1);
  await assert.rejects(tracker, (error) => isApiUserAbortError(error));
  assert.deepEqual(getActiveApiRequests().map((request) => request.flow), ['diary'], '日记仍在进行');
  assert.equal(abortActiveApiRequests(), 1, '不指定流程时全部终止');
  await assert.rejects(diary, (error) => isApiUserAbortError(error));
});

test('酒馆 CSRF 失效：重新领一次 token 重送成功，之后的请求沿用新 token', async () => {
  const calls = [];
  let valid = 'fresh-token';
  installBrowserHost(async (url, options) => {
    calls.push({ url, token: options?.headers?.['X-CSRF-Token'] });
    if (url === '/csrf-token') return { ok: true, status: 200, async json() { return { token: valid }; }, async text() { return ''; } };
    if (url === '/api/backends/chat-completions/generate') {
      if (options.headers['X-CSRF-Token'] !== valid) return textResponse('ForbiddenError: \u001b[31mInvalid CSRF token. Please refresh the page and try again.\u001b[39m', 403);
      return jsonResponse({ choices: [{ message: { content: '{"operations":[]}' } }] });
    }
    return textResponse('should not direct', 500);
  });
  const settings = { apiUrl: 'https://relay.example/v1', apiKey: 'k', model: 'm' };
  const result = await callOpenAICompatible(settings, { recent_messages: [] }, 'Return JSON.');
  assert.deepEqual(result, { operations: [] });
  assert.deepEqual(calls.map((call) => [call.url, call.token]), [
    ['/api/backends/chat-completions/generate', 'test-csrf'],
    ['/csrf-token', undefined],
    ['/api/backends/chat-completions/generate', 'fresh-token'],
  ]);
  calls.length = 0;
  await callOpenAICompatible(settings, { recent_messages: [] }, 'Return JSON.');
  assert.deepEqual(calls.map((call) => [call.url, call.token]), [['/api/backends/chat-completions/generate', 'fresh-token']], '不再先撞旧 token');
});

test('酒馆 CSRF 失效且补救不成：错误明说是酒馆拒绝、要重新整理，不贴 HTML、不说是上游的状态码', async () => {
  installBrowserHost(async (url) => {
    if (url === '/csrf-token') return { ok: true, status: 200, async json() { return { token: 'still-bad' }; }, async text() { return ''; } };
    if (url === '/api/backends/chat-completions/generate') {
      return textResponse('<!DOCTYPE html><html><body><pre>ForbiddenError: Invalid CSRF token. Please refresh the page and try again.</pre></body></html>', 403);
    }
    throw new TypeError('Failed to fetch');
  });
  await assert.rejects(
    callOpenAICompatible({ apiUrl: 'https://odyfree.example/v1', apiKey: 'k', model: 'm' }, { recent_messages: [] }, 'Return JSON.'),
    (error) => /酒馆拒绝了这次请求/.test(error.message) && /重新整理酒馆页面/.test(error.message)
      && /Failed to fetch/.test(error.message) && !/DOCTYPE/.test(error.message) && !/以代理拿到的状态码为准/.test(error.message),
  );
});
