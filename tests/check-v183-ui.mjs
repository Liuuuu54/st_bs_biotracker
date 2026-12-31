// v1.8.3 前端交互无头 Chrome 验收脚本（mock 宿主 + ui-harness.html，桌面 1400px + 手机 390px）。
// 覆盖：共用四页注册、身份切换草稿保留与换人隔离、补登横幅、精方四页/卵方五页追踪与双身份切页、
// 心情开关三处同步与双雷达图（含关闭保留日记与认知）、共用外观实时预览与草稿隔离、撤除胎动命令、背景刷新与 390px 零溢出。
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as sleep } from 'node:timers/promises';

const root = fileURLToPath(new URL('../', import.meta.url));
const artifacts = mkdtempSync(join(tmpdir(), 'biotracker-v183-ui-'));
const evidenceDir = process.env.V183_EVIDENCE_DIR || artifacts;
mkdirSync(evidenceDir, { recursive: true });

const server = createServer((request, response) => {
  // 本地 127.0.0.1 假 OpenAI 响应，仅用于无头 UI 测试真实点击注册按钮并验证 runPersonRegistry 闭环与失败回滚，绝不呼叫付費 API
  const urlObj = new URL(request.url, 'http://localhost');
  if (request.method === 'POST' && urlObj.pathname.endsWith('/chat/completions')) {
    const chunks = [];
    request.on('data', (chunk) => chunks.push(chunk));
    request.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8');
      if (raw.includes('失败回滚角色')) {
        response.writeHead(500, { 'Content-Type': 'application/json;charset=utf-8' });
        response.end(JSON.stringify({ error: { message: 'mock registry failure for rollback check' } }));
        return;
      }
      const isSireOnly = raw.includes('精方');
      const content = isSireOnly && !raw.includes('egg_registry') && raw.includes('新精方丙')
        ? JSON.stringify({
          age: 26,
          currentOutfit: { nude: false, main: { name: '蓝外套', note: '深蓝', parts: [], fitProfile: { masking: 'medium', capacity: 'fitted', warmth: 'normal', access: 'normal' } }, accessories: [], wearState: '整齐' },
          diary: { time: '初一', content: '今天第一次到这里。' },
          skillSetup: { skillDefinitions: [{ name: '雕刻', description: '刻木' }, { name: '绘图', description: '绘制图样' }], initialSkills: [{ skill: '雕刻', level: 2 }], initialTalents: [{ skill: '绘图', level: 1 }] },
          bodySize: 5,
          isHere: true,
          spermQuality: 1.5,
          swordOffset: 0.25,
          semenVolume: 1.2,
          descriptions: [{ name: '外貌', value: '本地假模型生成的纯精方档案。' }],
        })
        : JSON.stringify({
          base: {
            race: '人类',
            stage: '卵泡期',
            age: 24,
            bodySize: 4,
            isHere: true,
            vitalityLevel: 4,
            psyStressLevel: 4,
            physique: 'female',
            frame: 50,
            muscle: 50,
            build: 50,
            bust: 40,
            hip: 50,
          },
          descriptions: { normalDescription: [{ name: '外貌', value: '本地假模型生成的双身份档案。' }] },
        });
      response.writeHead(200, { 'Content-Type': 'application/json;charset=utf-8' });
      response.end(JSON.stringify({
        choices: [{ message: { content } }],
      }));
    });
    return;
  }
  try {
    const filePath = resolve(root, '.' + decodeURIComponent(urlObj.pathname));
    if (!filePath.startsWith(resolve(root) + sep)) throw Error('Outside root');
    let body = readFileSync(filePath);
    if (filePath.endsWith('ui-harness.html')) {
      body = Buffer.from(body.toString().replace("await import('/index.js');", `
        const { getChatKey, getChatState } = await import('/scripts/state.js');
        const { CORE_INTEGRATION, CORE_CALL_HITS } = await import('/scripts/ui_v183_adapter.js');
        const __listeners = new Map();
        ctx.event_types = { CHAT_CHANGED: 'chat_changed', MESSAGE_RECEIVED: 'message_received', ...ctx.event_types };
        ctx.eventSource = {
          on(ev, fn) { if (!__listeners.has(ev)) __listeners.set(ev, new Set()); __listeners.get(ev).add(fn); },
          off(ev, fn) { __listeners.get(ev)?.delete(fn); },
          removeListener(ev, fn) { __listeners.get(ev)?.delete(fn); },
          once(ev, fn) { const w = (...a) => { this.off(ev, w); fn(...a); }; this.on(ev, w); },
          emit(ev, ...args) { for (const fn of [...(__listeners.get(ev) || [])]) fn(...args); },
        };
        window.__ctx = ctx;
        window.__coreIntegration = CORE_INTEGRATION;
        window.__coreCallHits = CORE_CALL_HITS;
        window.__reloadChatState = () => {
          const key = getChatKey(ctx);
          const raw = JSON.parse(JSON.stringify(ctx.extensionSettings.bs_biotracker.chatStates[key]));
          ctx.extensionSettings.bs_biotracker.chatStates[key] = raw;
          const reloaded = getChatState(ctx, ctx.extensionSettings.bs_biotracker);
          ctx.eventSource.emit('chat_changed');
          return reloaded;
        };
        window.chat = () => ctx.extensionSettings.bs_biotracker.chatStates[getChatKey(ctx)];
        window.createDefaultFemaleState = createDefaultFemaleState;
        await import('/index.js');
      `));
    }
    const contentType = filePath.endsWith('.html')
      ? 'text/html;charset=utf-8'
      : filePath.endsWith('.css')
        ? 'text/css;charset=utf-8'
        : filePath.endsWith('.json')
          ? 'application/json;charset=utf-8'
          : filePath.endsWith('.bin')
            ? 'application/octet-stream'
            : 'text/javascript;charset=utf-8';
    response.setHeader('Content-Type', contentType);
    response.end(body);
  } catch {
    response.writeHead(404);
    response.end();
  }
});

await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const chrome = spawn(
  process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  ['--headless=new', '--remote-debugging-port=0', '--user-data-dir=' + artifacts, '--no-first-run', '--disable-background-networking', 'about:blank'],
  { windowsHide: true, stdio: 'ignore' },
);

let ws;
let sequence = 0;
const pending = new Map();
const errors = [];

const call = (method, params = {}) => new Promise((done, reject) => {
  const id = ++sequence;
  pending.set(id, { done, reject });
  ws.send(JSON.stringify({ id, method, params }));
  setTimeout(() => { if (pending.delete(id)) reject(Error('Timeout: ' + method)); }, 15000).unref();
});

async function evaluate(expression) {
  const result = await call('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (result.exceptionDetails) throw Error(JSON.stringify(result.exceptionDetails));
  return result.result.value;
}

const until = async (expression, label) => {
  for (let i = 0; i < 150; i += 1) {
    if (await evaluate(expression)) return;
    await sleep(100);
  }
  throw Error(`Timeout: ${label}; runtimeErrors=${JSON.stringify(errors)}`);
};

const check = (ok, label) => {
  if (!ok) throw Error(`FAIL: ${label}`);
  console.log('ok', label);
};

const shot = async (name) => {
  const out = join(evidenceDir, name);
  writeFileSync(out, Buffer.from((await call('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
  return out;
};

try {
  let port;
  for (let i = 0; i < 100; i += 1) {
    try { port = readFileSync(join(artifacts, 'DevToolsActivePort'), 'utf8').split('\n')[0]; break; } catch {}
    await sleep(100);
  }
  if (!port) throw Error('Chrome did not start');
  const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  ws = new WebSocket(targets.find((t) => t.type === 'page').webSocketDebuggerUrl);
  await new Promise((ok, fail) => { ws.addEventListener('open', ok, { once: true }); ws.addEventListener('error', fail, { once: true }); });
  ws.addEventListener('message', (event) => {
    const m = JSON.parse(event.data);
    if (pending.has(m.id)) {
      const task = pending.get(m.id);
      pending.delete(m.id);
      m.error ? task.reject(Error(JSON.stringify(m.error))) : task.done(m.result);
    } else if (m.method === 'Runtime.exceptionThrown') {
      errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
    }
  });

  await call('Runtime.enable');
  await call('Page.enable');
  await call('Emulation.setDeviceMetricsOverride', { width: 1400, height: 1000, deviceScaleFactor: 1, mobile: false });
  await call('Page.navigate', { url: `http://127.0.0.1:${server.address().port}/tests/ui-harness.html` });

  await until("!!document.querySelector('#bs-bt-register-tabs') && document.querySelector('#bs-biotracker-modal')?.getBoundingClientRect().width > 0", 'panel ready');

  // 注入 v1.8.3 样本（完全对齐 V183_CORE_API.md §9 结构）
  await evaluate(`(() => {
    const c = chat();
    c.sires['莉亚'] = {
      name: '莉亚',
      race: '人类',
      isHere: true,
      spermQuality: 1.5,
      swordOffset: 0.5,
      profile: {
        base: {
          physique: 'female', frame: 25, muscle: 65, build: 44, bust: 35, hip: 54,
          vitality: 105, vitalityLevel: 4, psyStress: 45, psyStressLevel: 4, libido: 72,
          bodyChangedAtMinute: null,
        },
        immune: { metabolism: true },
        psychology: {
          version: 183,
          enabled: true,
          constant: { mastery: 62, conceptionDesire: null, impregnationDesire: 0, autonomy: 88, confidence: 55 },
          pregnancy: null,
          archives: [],
        },
        diary: [{ time: '第一日', content: '纯精方自己的日记记录。' }],
        cognitionRecords: [{ id: 101, time: '第一日', method: 'informed', content: '得知塞拉斯怀孕。' }],
      },
      descriptions: { normalDescription: [{ name: '外貌', value: '女体格纯精方测试样本。' }] },
    };

    const silas = createDefaultFemaleState('塞拉斯');
    silas.initialized = true;
    Object.assign(silas.profile.base, {
      race: '人类', stage: '孕中期', physique: 'male', frame: 75, muscle: 82, build: 56, bust: 0, hip: 48, bodyChangedAtMinute: 500,
    });
    Object.assign(silas.profile.pregnant, {
      pregnancyKey: 'preg-silas-v183',
      pregnantDays: 145,
      effectivePregnantDays: 145,
      fetusesCount: 1,
      fetuses: [{ embryoId: 301, race: '人类', weight: 1, health: 88, fathers: '莉亚', conceivedAtDays: 0 }],
    });
    silas.profile.psychology = {
      version: 183,
      enabled: true,
      constant: { mastery: 65, conceptionDesire: 35, impregnationDesire: null, autonomy: 70, confidence: 75 },
      pregnancy: { preg: 'preg-silas-v183', acceptance: 80, pregnancyEnjoyment: 25, stance: 15, parentalResponsibility: 92, birthConfidence: 40 },
      archives: [],
    };
    c.characters['塞拉斯'] = silas;

    const erin = createDefaultFemaleState('艾琳');
    erin.initialized = true;
    Object.assign(erin.profile.base, {
      race: '精灵', stage: '孕晚期', physique: 'female', frame: 0, muscle: 0, build: 32, bust: 40, hip: 50, bodyChangedAtMinute: 900,
    });
    Object.assign(erin.profile.pregnant, {
      pregnancyKey: 'preg-erin-v183',
      pregnantDays: 215,
      effectivePregnantDays: 215,
      fetusesCount: 1,
      fetuses: [{ embryoId: 302, race: '精灵', weight: 1, health: 92, fathers: '莉亚', conceivedAtDays: 0 }],
    });
    erin.profile.psychology = {
      version: 183,
      enabled: true,
      constant: { mastery: 78, conceptionDesire: 100, impregnationDesire: 0, autonomy: 66, confidence: 64 },
      pregnancy: { preg: 'preg-erin-v183', acceptance: 90, pregnancyEnjoyment: 82, stance: 45, parentalResponsibility: 86, birthConfidence: null },
      archives: [],
    };
    erin.profile.diary = [{ time: '第二日', content: '双身份本人日记内容。' }];
    erin.profile.cognitionRecords = [{ id: 201, time: '第二日', method: 'experience', content: '双身份本人认知纪录。' }];
    c.characters['艾琳'] = erin;
    c.sires['艾琳'] = { spermQuality: 2, swordOffset: 0, reserve: 1 };
  })()`);

  check(await evaluate(`(() => {
    const el = id => document.getElementById('bs-bt-' + id);
    const settings = window.__ctx.extensionSettings.bs_biotracker;
    const toggle = el('retrack-edit');
    const gate = el('edit-gate-enabled');
    if (!toggle.checked || gate.disabled) return false;
    toggle.click();
    if (settings.retrackOnEdit !== false || !gate.disabled) return false;
    toggle.click();
    const source = el('edit-source');
    for (const key of ['openai', 'gemini', 'openai-decisions', 'tracker', 'systemone']) {
      source.value = key;
      source.dispatchEvent(new Event('change'));
      if (settings.editGateSource !== key || el('edit-' + key).hidden) return false;
      if (key === 'gemini' || key === 'openai-decisions') {
        const model = el('edit-' + key + '-model');
        model.value = key + '-custom';
        model.dispatchEvent(new Event('change'));
        el('edit-save').click();
      }
    }
    if (settings.editGeminiModel !== 'gemini-custom' || settings.editOpenAIDecisionsModel !== 'openai-decisions-custom') return false;
    for (const [key, name] of [['gemini', 'gemini-decision-2'], ['openai-decisions', 'gpt-6-luna']]) {
      const model = el('edit-' + key + '-model');
      model.value = name;
      model.dispatchEvent(new Event('change'));
    }
    const example = el('edit-example');
    example.value = 'custom';
    example.dispatchEvent(new Event('change'));
    return !gate.disabled && !el('edit-custom').hidden && example.options.length === 5;
  })()`), '修改重追开关、决策来源与五种测试输入');

  check(await evaluate(`(async () => {
    const el = id => document.getElementById('bs-bt-edit-' + id);
    const change = (id, value) => {
      el(id).value = value;
      el(id).dispatchEvent(new Event('change'));
    };
    const original = window.fetch;
    let calls = 0;
    try {
      change('source', 'openai');
      change('chat-url', 'https://decision.invalid/v1');
      change('chat-model', 'test');
      change('chat-key', 'dummy');
      window.fetch = async (url, init) => {
        if (!String(init?.body).includes('修改前这一处')) return original(url, init);
        calls++;
        const scores = { sex:0, contraception:0, time:0, clothing:0, presence:0, body:0, eating:0, excretion:0, sleep:0, hygiene:0 };
        if (init.body.includes('一天后') || init.body.includes('天')) scores.time = 1;
        if (init.body.includes('脱下')) scores.clothing = 1;
        return Response.json({ choices:[{ message:{ content:JSON.stringify(scores) } }] });
      };
      el('before').value = '清风吹拂';
      el('after').value = '微风吹拂';
      for (const kind of ['style', 'image', 'time', 'clothes', 'custom']) {
        change('example', kind);
        el('gate-test').click();
        for (let i = 0; i < 100 && el('gate-test').disabled; i++) await new Promise(r => setTimeout(r, 10));
        const status = el('gate-test-status');
        if (!status.textContent.includes('判断为') || status.dataset.kind === 'error') throw Error(kind + status.textContent);
      }
      if (calls !== 5) return false;
      change('source', 'gemini');
      change('gemini-key', 'standalone-test');
      change('example', 'image');
      window.fetch = async (url, init) => {
        calls++;
        if (url !== 'https://generativelanguage.googleapis.com/v1beta/decisions'
          || init.headers['x-goog-api-key'] !== 'standalone-test' || init.headers.Authorization) throw Error('incorrect endpoint');
        const { questions, model } = JSON.parse(init.body);
        if (model !== 'gemini-decision-2' || Object.keys(questions).length !== 10) throw Error('incorrect payload');
        return Response.json({ answers: Object.fromEntries(Object.keys(questions).map(k =>
          [k, { choice: 'unchanged', probabilities: { changed: .02, unchanged: .98 } }])) });
      };
      el('gate-test').click();
      for (let i = 0; i < 100 && el('gate-test').disabled; i++) await new Promise(r => setTimeout(r, 10));
      return calls === 6 && el('gate-test-status').textContent.includes('沿用上次结果');
    } finally {
      window.fetch = original;
      change('source', 'systemone');
    }
  })()`), '逐例测试决策接口，每次仅发送所选案例');

  // 1. 共用四页注册：页签、默认页、身份切换保留草稿、换人隔离草稿、补登横幅、玩家/NPC 心情预设
  await evaluate("document.querySelector('[data-nav-view=\"register\"]').click()");
  await sleep(150);
  check(await evaluate(`(() => {
    const tabs = [...document.querySelectorAll('#bs-bt-register-tabs [data-register-tab]')].map((n) => n.dataset.registerTab);
    const active = document.querySelector('#bs-bt-register-tabs [data-register-tab].is-active')?.dataset.registerTab;
    return JSON.stringify(tabs) === JSON.stringify(['registry', 'outfit', 'diary', 'skills']) && active === 'registry';
  })()`), '注册页收为四页且默认开启「注册」');

  // 输入新 NPC 名字并切换身份，确认同人草稿保留、体格与骨架不被重置
  check(await evaluate(`(() => {
    const nameInput = document.getElementById('bs-bt-register-name');
    const notesInput = document.getElementById('bs-bt-register-custom-notes');
    const physiqueSel = document.getElementById('bs-bt-register-physique');
    nameInput.value = '新角色甲';
    nameInput.dispatchEvent(new Event('input', { bubbles: true }));
    notesInput.value = '甲的专属草稿';
    physiqueSel.value = 'male';
    document.querySelector('[data-register-frame-preset="0"]').click();
    const npcMoodDefault = document.getElementById('bs-bt-register-mood-enabled').checked;

    // 切至精方再切回双身份，草稿与体格/骨架保持不变
    document.querySelector('[data-register-role="sire"]').click();
    const sireSectionShown = !document.querySelector('[data-register-role-section="sire"]').hidden;
    const eggSectionHidden = document.querySelector('[data-register-role-section="egg"]').hidden;
    document.querySelector('[data-register-role="dual"]').click();
    const bothShown = !document.querySelector('[data-register-role-section="sire"]').hidden
      && !document.querySelector('[data-register-role-section="egg"]').hidden;
    const keptDraft = notesInput.value === '甲的专属草稿' && physiqueSel.value === 'male'
      && document.querySelector('#bs-bt-register-frame [data-role="range"]').value === '0';

    // 切换为玩家名：默认心情开关 OFF，且隔离掉甲的草稿
    nameInput.value = '旅人';
    nameInput.dispatchEvent(new Event('input', { bubbles: true }));
    const playerMoodDefault = document.getElementById('bs-bt-register-mood-enabled').checked;
    const isolatedPhysique = physiqueSel.value === '';

    // 切为已有卵方「塞拉斯」并选双身份：显示补登精方横幅
    nameInput.value = '塞拉斯';
    nameInput.dispatchEvent(new Event('input', { bubbles: true }));
    const banner = document.getElementById('bs-bt-register-supplement-banner');
    const supplementVisible = !banner.hidden && banner.textContent.includes('补登精方身份');

    return npcMoodDefault === true && sireSectionShown && eggSectionHidden && bothShown && keptDraft
      && playerMoodDefault === false && isolatedPhysique && supplementVisible;
  })()`), '注册页身份切换保留同人草稿、换人隔离、NPC/玩家预设开关及补登精方横幅');
  await shot('v183-register-desktop.png');

  // 1.5 实际点击注册按钮：卵方「塞拉斯」补登精方 + 失败回滚不半写 + 真实 runPersonRegistry 命中与重载保留
  await evaluate(`(() => {
    // 配置本地 mock API 地址（仅指向本测试 127.0.0.1 端口，绝不外连）
    const s = window.__ctx.extensionSettings.bs_biotracker;
    s.apiUrl = location.origin + '/v1';
    s.apiKey = 'local-mock-key';
    s.model = 'local-mock-model';
    const urlInput = document.getElementById('bs-bt-api-url');
    const keyInput = document.getElementById('bs-bt-api-key');
    const modelInput = document.getElementById('bs-bt-model');
    if (urlInput) urlInput.value = s.apiUrl;
    if (keyInput) keyInput.value = s.apiKey;
    if (modelInput) modelInput.value = s.model;
    // 此时名字仍是「塞拉斯」、角色为「双身份」→ 处于补登精方模式；直接点击真实注册按钮
    document.getElementById('bs-bt-register-run').click();
  })()`);
  await until("Boolean(chat().sires['塞拉斯']) && !document.getElementById('bs-bt-register-run')?.disabled", 'supplement sire submit');
  check(await evaluate(`(() => {
    window.__reloadChatState();
    const c = chat();
    return Boolean(c.sires['塞拉斯'])
      && Boolean(c.characters['塞拉斯'])
      && c.characters['塞拉斯'].profile.base.frame === 75
      && c.characters['塞拉斯'].profile.base.muscle === 82
      && (!window.__coreIntegration.personRegistry || window.__coreCallHits.runPersonRegistry >= 1);
  })()`), '实际点击注册完成卵方补登精方（命中 runPersonRegistry，保留既有体态并在重载后存续）');

  // 1.6 实际点击注册触发本地 500 失败：验证双身份失败回滚，不留半写角色或精方
  await evaluate(`(() => {
    const nameInput = document.getElementById('bs-bt-register-name');
    nameInput.value = '失败回滚角色';
    nameInput.dispatchEvent(new Event('input', { bubbles: true }));
    document.querySelector('[data-register-role="dual"]').click();
    document.getElementById('bs-bt-register-run').click();
  })()`);
  await until("document.getElementById('bs-bt-register-status')?.dataset.state === 'error' && !document.getElementById('bs-bt-register-run')?.disabled", 'register rollback error');
  check(await evaluate(`(() => {
    const c = chat();
    return !c.characters['失败回滚角色'] && !c.sires['失败回滚角色'];
  })()`), '实际注册提交失败时不半写（卵方与精方皆无残留）');

  // 1.7 实际点击注册新建纯精方「新精方丙」（走本地 127.0.0.1 假模型响应，含 0 骨架与女体格），重载后复验
  await evaluate(`(() => {
    const nameInput = document.getElementById('bs-bt-register-name');
    nameInput.value = '新精方丙';
    nameInput.dispatchEvent(new Event('input', { bubbles: true }));
    document.querySelector('[data-register-role="sire"]').click();
    document.getElementById('bs-bt-register-physique').value = 'female';
    document.querySelector('[data-register-frame-preset="0"]').click();
    document.getElementById('bs-bt-register-pouch').value = 'on';
    const speed = document.getElementById('bs-bt-register-need-speed');
    if (speed.closest('[hidden]') || !speed.getClientRects().length) throw Error('纯精方需求倍率不可见');
    speed.value = '0';
    const bundle = document.getElementById('bs-bt-register-run-bundle');
    if (bundle.hidden || !bundle.getClientRects().length) throw Error('纯精方一次注册入口不可见');
    bundle.click();
  })()`);
  await until("Boolean(chat().sires['新精方丙']) && !document.getElementById('bs-bt-register-run-bundle')?.disabled", 'new pure sire register');
  check(await evaluate(`(() => {
    window.__reloadChatState();
    const s = chat().sires['新精方丙'];
    if (s.profile.bio?.needSpeedMultiplier !== 0) throw Error('纯精方需求倍率 0 重载后未保留');
    if (!s.profile.wardrobe.items.some(i => i.name === '蓝外套') || !s.profile.diary?.length || !s.skills?.length || !s.talents?.length) throw Error('纯精方打包未写入着衣、日记、技能、天赋');
    return Boolean(s && s.pouch === true && s.profile && s.profile.base.physique === 'female' && s.profile.base.frame === 0);
  })()`), '实际点击注册新建纯精方（命中 runPersonRegistry，保留女体格与 0 骨架且重载存续）');

  await evaluate("document.querySelector('[data-nav-view=skill-catalog]').click()");
  check(await evaluate(`(() => {
    const sire = chat().sires['新精方丙'];
    const skillId = sire.skills[0].skillId;
    const talentId = sire.talents[0].skillId;
    const locked = id => document.querySelector('[data-skill-definition-delete="' + id + '"]')?.disabled;
    return skillId !== talentId && locked(skillId) && locked(talentId);
  })()`), '纯精方独立持有的技能和天赋均禁止从图鉴删除');

  // 1.8 打开共用衣柜人物清单：验证 person.listPersons 命中、双身份只列一次且包含纯精方
  await evaluate("document.querySelector('[data-nav-view=\"wardrobe\"]')?.click()");
  await sleep(140);
  check(await evaluate(`(() => {
    const names = [...document.querySelectorAll('#bs-bt-wardrobe-list [data-wardrobe-character]')].map((el) => el.getAttribute('data-wardrobe-character'));
    const erinCount = names.filter((v) => v === '艾琳').length;
    return erinCount === 1 && names.includes('莉亚') && names.includes('新精方丙');
  })()`), '共用衣柜人物清单经 person.listPersons 去重（双身份只列一次且包含纯精方）');

  // 2. 精卵统一追踪清单（不拆卵方／精方页签、双身份只列一次）+ 纯精方（女体格「莉亚」）共享五页且妊娠页签禁用
  await evaluate(`(() => {
    document.querySelector('[data-nav-view="track-list"]').click();
  })()`);
  await sleep(150);
  check(await evaluate(`(() => {
    const noKindTabs = !document.getElementById('bs-bt-track-kind-tabs');
    const btns = [...document.querySelectorAll('#bs-bt-track-character-list .bs-bt-track-character-button')];
    const names = btns.map((el) => el.querySelector('.bs-bt-track-character-name')?.textContent);
    const erinBtn = btns.find((el) => el.querySelector('.bs-bt-track-character-name')?.textContent === '艾琳');
    const leahBtn = btns.find((el) => el.querySelector('.bs-bt-track-character-name')?.textContent === '莉亚');
    const erinCount = names.filter((n) => n === '艾琳').length;
    const hasDualIcon = Boolean(erinBtn?.querySelector('[data-role-icon="dual"] svg'));
    const hasSireIcon = Boolean(leahBtn?.querySelector('[data-role-icon="sire"] svg'));
    const leahStage = leahBtn?.querySelector('.bs-bt-track-character-stage')?.textContent || '';
    const erinStage = erinBtn?.querySelector('.bs-bt-track-character-stage')?.textContent || '';
    return noKindTabs && erinCount === 1 && names.includes('莉亚') && names.includes('塞拉斯') && names.includes('新精方丙')
      && hasDualIcon && hasSireIcon && /存量|品质锁定/.test(leahStage) && !erinStage.includes('双身份');
  })()`), '追踪清单精卵统一合并去重、右上角显示精/卵/双身份图标且纯精方右下角显示季节/存量');

  await evaluate(`(() => {
    const btn = [...document.querySelectorAll('.bs-bt-track-character-button')]
      .find((b) => b.querySelector('.bs-bt-track-character-name')?.textContent === '莉亚');
    btn?.click();
  })()`);
  await sleep(250);
  check(await evaluate(`(() => {
    const tabs = [...document.querySelectorAll('#bs-bt-track-tabs .bs-bt-track-tab')].map((n) => n.dataset.trackTab);
    const pregTab = document.querySelector('#bs-bt-track-tabs [data-track-tab="pregnancy"]');
    const content = document.getElementById('bs-bt-track-content');
    const overviewText = content?.textContent || '';
    const hasEnvOrPace = Boolean(content?.querySelector('.bs-bt-env-heat-group, .bs-bt-pace'));
    // 尝试点击被禁用的妊娠页签，不应切走
    pregTab?.click();
    const stillOverview = document.querySelector('#bs-bt-track-tabs .bs-bt-track-tab.is-active')?.dataset.trackTab === 'overview';
    return JSON.stringify(tabs) === JSON.stringify(['overview', 'description', 'pregnancy', 'experience', 'diary'])
      && Boolean(pregTab?.disabled)
      && stillOverview
      && !hasEnvOrPace
      && overviewText.includes('代谢免疫')
      && overviewText.includes('精方存量与恢复');
  })()`), '纯精方共享五页追踪、妊娠页签禁用且概览只读（无环境温度与调适）');

  // 展开精方存量明细，背景刷新保留展开态，切至描述页检查共用体格特写画布与体态摘要（无子宫图、无重复技能区）
  await evaluate(`(() => {
    const details = document.querySelector('#bs-bt-track-content [data-sire-reserve-details]');
    if (details) details.open = true;
    chat().minutesPassed = (Number(chat().minutesPassed) || 0) + 15;
    window.__ctx.eventSource.emit('message_received');
  })()`);
  await sleep(120);
  check(await evaluate("Boolean(document.querySelector('#bs-bt-track-content [data-sire-reserve-details]')?.open)"), '背景刷新保留精方概览已展开的存量明细');

  await evaluate("document.querySelector('#bs-bt-track-tabs [data-track-tab=\"description\"]').click()");
  await until(`(() => {
    const canvas = document.querySelector('#bs-bt-track-content canvas.bs-bt-belly-canvas');
    if (!canvas || !canvas.width || !canvas.height) return false;
    const data = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
    const first = (data[0] << 24) | (data[1] << 16) | (data[2] << 8) | data[3];
    for (let i = 4; i < data.length; i += 16) {
      const px = (data[i] << 24) | (data[i + 1] << 16) | (data[i + 2] << 8) | data[i + 3];
      if (px !== first && data[i + 3] > 0) return true;
    }
    return false;
  })()`, 'sire belly canvas painted');
  check(await evaluate(`(() => {
    const content = document.getElementById('bs-bt-track-content');
    const canvas = content.querySelector('canvas.bs-bt-belly-canvas');
    const hasWomb = Boolean(content.querySelector('[data-womb-host], [data-vulva-host]'));
    const hasDuplicateSkill = content.textContent.includes('技能与天赋');
    return canvas && canvas.width > 0 && !hasWomb && !hasDuplicateSkill
      && content.textContent.includes('女体格')
      && content.textContent.includes('纤细（25）')
      && content.textContent.includes('发达（65）');
  })()`), '女体格纯精方描述页渲染共用像素特写与骨架/肌肉读数，且无子宫图或重复技能区');
  await shot('v183-sire-description-desktop.png');

  // 2.5 纯精方四页完整变量面板（变量 / 调试 / 快照 / 外观）与外观预览
  await evaluate(`(() => {
    document.querySelector('#bs-bt-track-tabs [data-track-tab="overview"]').click();
    document.querySelector('#bs-bt-track-content [data-sire-full-state]').click();
  })()`);
  await sleep(160);
  check(await evaluate(`(() => {
    const tabs = [...document.querySelectorAll('#bs-bt-full-state-tabs [data-full-state-tab]')]
      .filter((n) => !n.hidden)
      .map((n) => n.dataset.fullStateTab);
    return JSON.stringify(tabs) === JSON.stringify(['variables', 'debug', 'history', 'appearance']);
  })()`), '纯精方变量页完整显示四页（变量、调试、快照、外观）');
  await evaluate("document.querySelector('#bs-bt-full-state-tabs [data-full-state-tab=\"appearance\"]').click()");
  await until(`(() => {
    const canvas = document.querySelector('#bs-bt-full-state-appearance [data-appearance-belly-host] canvas.bs-bt-belly-canvas');
    if (!canvas || !canvas.width || !canvas.height) return false;
    const data = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
    const first = (data[0] << 24) | (data[1] << 16) | (data[2] << 8) | data[3];
    for (let i = 4; i < data.length; i += 16) {
      const px = (data[i] << 24) | (data[i + 1] << 16) | (data[i + 2] << 8) | data[i + 3];
      if (px !== first && data[i + 3] > 0) return true;
    }
    return false;
  })()`, 'pure sire appearance canvas painted');
  check(await evaluate(`(() => {
    const host = document.getElementById('bs-bt-full-state-appearance');
    // 在纯精方莉亚处制造未套用草稿，后续切至双身份艾琳确认草稿完全隔离
    const frameRange = host.querySelector('[data-appearance-body="frame"]');
    frameRange.value = '18';
    frameRange.dispatchEvent(new Event('input', { bubbles: true }));
    return Boolean(host.querySelector('[data-appearance-dirty-badge]')?.textContent.includes('未套用'))
      && !host.querySelector('[data-appearance-color="vulvaColor"]')
      && !host.querySelector('[data-display-scale="clitSize"]');
  })()`), '纯精方外观页实时预览绘出像素并隐藏卵方专用颜色项');

  // 2.6 实际滑动骨架与肌肉前后画布像素差异验证（切为男体格 + 0 胸 + 适中体重以便骨架与肌肉明暗都明显变化）
  const pixelDiffResult = await evaluate(`(async () => {
    const host = document.getElementById('bs-bt-full-state-appearance');
    const snap = () => {
      const c = host.querySelector('[data-appearance-belly-host] canvas.bs-bt-belly-canvas');
      return { w: c.width, h: c.height, data: new Uint8Array(c.getContext('2d').getImageData(0, 0, c.width, c.height).data) };
    };
    const countDiff = (a, b) => {
      if (a.w !== b.w || a.h !== b.h) return Math.abs(a.w * a.h - b.w * b.h) + 999;
      let diff = 0;
      for (let i = 0; i < a.data.length; i += 4) {
        if (a.data[i] !== b.data[i] || a.data[i + 1] !== b.data[i + 1] || a.data[i + 2] !== b.data[i + 2] || a.data[i + 3] !== b.data[i + 3]) diff += 1;
      }
      return diff;
    };
    const waitFrame = () => new Promise((r) => setTimeout(r, 80));

    host.querySelector('[data-appearance-physique="male"]').click();
    const setSlider = (key, val) => {
      const input = host.querySelector(\`[data-appearance-body="\${key}"]\`);
      input.value = String(val);
      input.dispatchEvent(new Event('input', { bubbles: true }));
    };
    setSlider('bust', 0);
    setSlider('build', 40);
    setSlider('frame', 0);
    setSlider('muscle', 50);
    await waitFrame();
    const beforeFrame = snap();
    setSlider('frame', 100);
    await waitFrame();
    const afterFrame = snap();
    const frameDiff = countDiff(beforeFrame, afterFrame);

    setSlider('frame', 50);
    setSlider('muscle', 0);
    await waitFrame();
    const beforeMuscle = snap();
    setSlider('muscle', 95);
    await waitFrame();
    const afterMuscle = snap();
    const muscleDiff = countDiff(beforeMuscle, afterMuscle);

    // 还原莉亚的未套用草稿状态供后续换人隔离验证（同时测纯精方共用字段写入与重载）
    setSlider('frame', 18);
    setSlider('muscle', 88);
    setSlider('build', 46);
    setSlider('bust', 0);
    setSlider('hip', 52);
    await waitFrame();
    return { frameDiff, muscleDiff, coreIntegration: window.__coreIntegration };
  })()`);
  check(pixelDiffResult.frameDiff > 0 && pixelDiffResult.muscleDiff > 0, `滑动骨架与肌肉前后画布像素均发生变化 (frameDiff=${pixelDiffResult.frameDiff}, muscleDiff=${pixelDiffResult.muscleDiff})`);

  // 2.7 纯精方共用字段写入 + 调试项核对（产乳体质、无痛即为爽、环境温度、需求单轴推进倍率与状态、忍着、精方药物）+ 模拟存盘重载
  await evaluate(`(() => {
    const host = document.getElementById('bs-bt-full-state-appearance');
    host.querySelector('[data-appearance-apply]').click();
    document.querySelector('#bs-bt-full-state-tabs [data-full-state-tab="debug"]').click();
  })()`);
  await sleep(140);
  check(await evaluate(`(() => {
    const panel = document.getElementById('bs-bt-full-state-debug-panel');
    const noPainPleasure = !panel.textContent.includes('痛即为爽');
    const hasLactating = Boolean(panel.querySelector('[data-debug-sire-immune="lactating"]'));
    const hasEnvHeat = Boolean(panel.querySelector('.bs-bt-env-heat-group'));
    const paceEl = panel.querySelector('[data-pace-for="莉亚"][data-pace-need-only="true"]');
    const paceOnlyNeed = Boolean(paceEl)
      && Boolean(paceEl.querySelector('[data-pace-own="need"]'))
      && !paceEl.querySelector('[data-pace-own="gestation"]')
      && !paceEl.querySelector('[data-pace-own="labor"]');
    const hasDrug = Boolean(panel.querySelector('[data-debug-action="drug-take"]'));
    return noPainPleasure && hasLactating && hasEnvHeat && paceOnlyNeed && hasDrug;
  })()`), '纯精方调试页不含痛即为爽，包含产乳体质、环境温度、需求单轴推进倍率与状态与精方适用药物');

  await evaluate(`(() => {
    const panel = document.getElementById('bs-bt-full-state-debug-panel');
    panel?.querySelector('[data-debug-sire-immune="metabolism"]')?.click();
  })()`);
  await sleep(120);
  await evaluate(`(() => {
    const panel = document.getElementById('bs-bt-full-state-debug-panel');
    // 关闭代谢免疫后应出现「忍着」；勾选尿意并套用
    const urineBox = panel?.querySelector('[data-holding-need="urine"]');
    if (urineBox) urineBox.checked = true;
    panel?.querySelector('[data-holding-apply]')?.click();
  })()`);
  await sleep(120);
  await evaluate(`(() => {
    const panel = document.getElementById('bs-bt-full-state-debug-panel');
    panel?.querySelector('[data-debug-sire-immune="lactating"]')?.click();
    panel?.querySelector('[data-mood-toggle-entry="debug"]')?.click();
    panel?.querySelector('[data-debug-sire-presence]')?.click();
    // 测试纯精方需求单轴倍率与具名状态套用（经核心 applyPersonPace 写入）
    const needInput = panel?.querySelector('[data-pace-for="莉亚"] [data-pace-own="need"]');
    if (needInput) needInput.value = '2';
    panel?.querySelector('[data-pace-for="莉亚"] [data-pace-action="own"]')?.click();
  })()`);
  await sleep(120);
  await evaluate(`(() => {
    const panel = document.getElementById('bs-bt-full-state-debug-panel');
    const pace = panel?.querySelector('[data-pace-for="莉亚"]');
    if (pace) {
      pace.querySelector('[data-pace-state="name"]').value = '专注加速';
      pace.querySelector('[data-pace-state="reason"]').value = '训练期';
      pace.querySelector('[data-pace-state="need"]').value = '3';
      const dur = pace.querySelector('[data-pace-state="duration"]');
      dur.value = 'timed';
      dur.dispatchEvent(new Event('change'));
      pace.querySelector('[data-pace-state="hours"]').value = '4';
      pace.querySelector('[data-pace-action="state"]')?.click();
    }
    window.__reloadChatState();
  })()`);
  await sleep(160);
  check(await evaluate(`(() => {
    const sire = chat().sires['莉亚'];
    const base = sire?.profile?.base;
    const paceSurvived = !window.__coreIntegration.personPace
      || (sire.profile.bio?.needSpeedMultiplier === 2
        && Array.isArray(sire.profile.speedStates)
        && sire.profile.speedStates.some((st) => st.name === '专注加速' && st.need === 3)
        && window.__coreCallHits.applyPersonPace >= 2);
    const survived = Boolean(base)
      && base.physique === 'male'
      && base.frame === 18
      && base.muscle === 88
      && base.build === 46
      && base.bust === 0
      && base.hip === 52
      && sire.profile.immune?.metabolism === false
      && sire.profile.immune?.lactating === true
      && sire.profile.immune?.painPleasure === undefined
      && Boolean(sire.profile.metabolism?.holding?.urine)
      && paceSurvived
      && sire.profile.psychology?.enabled === false
      && sire.isHere === false
      && Array.isArray(sire.profile.diary) && sire.profile.diary.length === 1
      && Array.isArray(sire.profile.cognitionRecords) && sire.profile.cognitionRecords.length === 1;
    // 在莉亚外观页再制造一个未套用草稿，供下方切至艾琳检验跨人草稿隔离
    document.querySelector('#bs-bt-full-state-tabs [data-full-state-tab="appearance"]').click();
    const frameRange = document.querySelector('#bs-bt-full-state-appearance [data-appearance-body="frame"]');
    if (frameRange) {
      frameRange.value = '77';
      frameRange.dispatchEvent(new Event('input', { bubbles: true }));
    }
    return survived;
  })()`), '纯精方共用字段（体态基准、代谢免疫、产乳体质、无痛即为爽、忍着、需求倍率与具名状态、心情开关、在场、日记与认知）写入并重载规整后完整保留');

  await evaluate("document.querySelector('[data-full-state-back]').click()");
  await sleep(120);

  // 3. 双身份「艾琳」：统一五页追踪（妊娠可用、概览只读含精方区块、无双页跳转钮）与双雷达图切换
  await evaluate(`(() => {
    document.querySelector('#bs-bt-track-back').click();
    const btn = [...document.querySelectorAll('.bs-bt-track-character-button')]
      .find((b) => b.querySelector('.bs-bt-track-character-name')?.textContent === '艾琳');
    btn?.click();
  })()`);
  await sleep(180);
  check(await evaluate(`(() => {
    const pregTab = document.querySelector('#bs-bt-track-tabs [data-track-tab="pregnancy"]');
    const content = document.getElementById('bs-bt-track-content');
    const overviewHasSire = content?.textContent.includes('精方（扶她）') || false;
    const overviewReadOnly = !content?.querySelector('.bs-bt-env-heat-group, .bs-bt-pace');
    document.querySelector('#bs-bt-track-tabs [data-track-tab="description"]').click();
    const descNoDupSkills = !document.getElementById('bs-bt-track-content')?.textContent.includes('技能与天赋');
    document.querySelector('#bs-bt-track-tabs [data-track-tab="pregnancy"]').click();
    const pregActive = document.querySelector('#bs-bt-track-tabs .bs-bt-track-tab.is-active')?.dataset.trackTab === 'pregnancy';
    return !pregTab?.disabled && overviewHasSire && overviewReadOnly && descNoDupSkills && pregActive;
  })()`), '双身份统一五页追踪：妊娠可用、概览只读含精方区块、描述页无重复技能区');

  // 挂载 V183_CORE_API.md §9.3 的 pregnancyViews[*].parental 样本并进入统一心情页
  await evaluate(`(() => {
    const c = chat();
    c.pregnancyViews = [
      ...(Array.isArray(c.pregnancyViews) ? c.pregnancyViews.filter((v) => v.holder !== '艾琳') : []),
      {
        holder: '艾琳',
        subject: '塞拉斯',
        preg: 'preg-silas-v183',
        belief: { pregnancyBelief: 'convinced', fetusCount: 1 },
        parental: { parentalIdentity: 92, offspringAnticipation: 0, parentalDisclosure: 20, parentalResponsibility: 84, partnerCare: 100 },
        cognitionRecords: [{ id: 1, time: '昨日', method: 'informed', content: '塞拉斯告知已怀胎。' }],
      },
      {
        holder: '艾琳',
        subject: '索菲亚',
        preg: 'preg-sophia-v183',
        belief: { pregnancyBelief: 'convinced', fetusCount: 1 },
        parental: { parentalIdentity: 58, offspringAnticipation: 96, parentalDisclosure: null, parentalResponsibility: 45, partnerCare: 18 },
        cognitionRecords: [],
      },
    ];
    document.querySelector('#bs-bt-track-tabs [data-track-tab="diary"]').click();
  })()`);
  await sleep(200);
  check(await evaluate(`(() => {
    const content = document.getElementById('bs-bt-track-content');
    const radars = content.querySelectorAll('[data-mood-radar]');
    const select = content.querySelector('[data-mood-context-select]');
    const hasUnknown = content.textContent.includes('未明');
    const hasZero = content.querySelector('[data-mood-axis="impregnationDesire"] strong')?.textContent === '0';
    const noMoodToggleInTrack = !content.querySelector('[data-mood-toggle-entry="track"]');
    // 切换至对象「塞拉斯」的亲职五轴
    const silasOpt = [...select.options].find((o) => o.textContent.includes('塞拉斯'));
    select.value = silasOpt.value;
    select.dispatchEvent(new Event('change', { bubbles: true }));
    const afterContent = document.getElementById('bs-bt-track-content');
    const stillTwoRadars = afterContent.querySelectorAll('[data-mood-radar]').length === 2;
    const normalStillFive = afterContent.querySelectorAll('[data-mood-radar="normal"] [data-mood-axis]').length === 5;
    const switchedToParental = afterContent.textContent.includes('亲职认同') && afterContent.textContent.includes('孕伴关怀');
    return radars.length === 2 && select && select.options.length === 3 && hasUnknown && hasZero
      && noMoodToggleInTrack && stillTwoRadars && normalStillFive && switchedToParental;
  })()`), '双身份多情境心情页只读、最多两张雷达图且单选单切换亲职五轴');
  await shot('v183-mood-dual-desktop.png');

  // 4. 点角色底部「变量 → 调试」：确认环境温度、调适与繁育心情开关均位于调试页；关闭心情后返回追踪确认隐藏雷达但保留日记与认知
  await evaluate(`(() => {
    document.querySelector('#bs-bt-track-tabs [data-track-tab="overview"]').click();
    document.querySelector('#bs-bt-track-content [data-character-full-state]').click();
    document.querySelector('#bs-bt-full-state-tabs [data-full-state-tab="debug"]').click();
  })()`);
  await sleep(180);
  check(await evaluate(`(() => {
    const panel = document.getElementById('bs-bt-full-state-debug-panel');
    const hasEnvHeat = Boolean(panel?.querySelector('.bs-bt-env-heat-group'));
    const paceFold = [...(panel?.querySelectorAll('details.bs-bt-full-state-fold > summary') || [])].find((s) => s.textContent.trim() === '推进倍率与状态');
    const noLegacyGestationMod = !panel?.textContent.includes('妊娠变速效果');
    const debugBtn = panel?.querySelector('[data-mood-toggle-entry="debug"]');
    const noFetalDebug = !document.body.textContent.includes('胎儿自主活动调试');
    return hasEnvHeat && Boolean(paceFold) && noLegacyGestationMod && Boolean(debugBtn) && debugBtn.textContent.includes('ON') && noFetalDebug;
  })()`), '变量页「调试」承接环境温度、推进倍率与状态（移除旧妊娠变速效果）与繁育心情开关，且无胎儿自主活动调试入口');

  await evaluate(`(() => {
    document.querySelector('#bs-bt-full-state-debug-panel [data-mood-toggle-entry="debug"]').click();
    document.querySelector('[data-full-state-back]').click();
    document.querySelector('#bs-bt-track-tabs [data-track-tab="diary"]').click();
  })()`);
  await sleep(180);
  check(await evaluate(`(() => {
    const content = document.getElementById('bs-bt-track-content');
    const noRadars = content.querySelectorAll('[data-mood-radar]').length === 0;
    const hasOffNotice = Boolean(content.querySelector('[data-mood-off-notice]'));
    const keptDiary = content.textContent.includes('双身份本人日记内容');
    const keptCognition = content.textContent.includes('双身份本人认知纪录');
    return noRadars && hasOffNotice && keptDiary && keptCognition;
  })()`), '调试页关闭繁育心情后追踪页隐藏雷达图并保留本人日记与认知纪录');

  // 重新打开艾琳变量页进入外观分栏
  await evaluate(`(() => {
    document.querySelector('#bs-bt-track-tabs [data-track-tab="overview"]').click();
    document.querySelector('#bs-bt-track-content [data-character-full-state]').click();
  })()`);
  await sleep(140);

  // 5. 共用外观页实时像素预览与套用（纯精方与双身份均可使用，换人隔离草稿，套用不改季度锚点）
  await evaluate("document.querySelector('#bs-bt-full-state-tabs [data-full-state-tab=\"appearance\"]').click()");
  await until(`(() => {
    const canvas = document.querySelector('#bs-bt-full-state-appearance [data-appearance-belly-host] canvas.bs-bt-belly-canvas');
    if (!canvas || !canvas.width || !canvas.height) return false;
    const data = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
    const first = (data[0] << 24) | (data[1] << 16) | (data[2] << 8) | data[3];
    for (let i = 4; i < data.length; i += 16) {
      const px = (data[i] << 24) | (data[i + 1] << 16) | (data[i + 2] << 8) | data[i + 3];
      if (px !== first && data[i + 3] > 0) return true;
    }
    return false;
  })()`, 'appearance preview canvas painted');
  check(await evaluate(`(() => {
    const host = document.getElementById('bs-bt-full-state-appearance');
    const frameRange = host.querySelector('[data-appearance-body="frame"]');
    const isolatedFromLeah = Number(frameRange.value) === 0
      && Boolean(host.querySelector('[data-appearance-dirty-badge]')?.textContent.includes('与当前档案一致'));
    const physiqueMale = host.querySelector('[data-appearance-physique="male"]');
    physiqueMale.click();
    frameRange.value = '42';
    frameRange.dispatchEvent(new Event('input', { bubbles: true }));
    const dirty = host.querySelector('[data-appearance-dirty-badge]')?.textContent.includes('未套用');
    host.querySelector('[data-appearance-apply]').click();
    const base = chat().characters['艾琳'].profile.base;
    return isolatedFromLeah && dirty && base.physique === 'male' && base.frame === 42 && base.bust === 40 && base.bodyChangedAtMinute === 900;
  })()`), '外观页换人隔离草稿，切换底模与调整骨架实时预览并套用，不写回孕期增量且不改季度锚点');
  await shot('v183-appearance-desktop.png');

  // 6. 390px 手机窄屏布局验收（心情双雷达、外观编辑器、共用注册均零横向溢出）
  await call('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await sleep(250);
  check(await evaluate(`(() => {
    const panel = document.getElementById('bs-bt-full-state-appearance-panel');
    return panel.scrollWidth <= panel.clientWidth + 2;
  })()`), '390px 手机宽度下外观编辑器无横向溢出');
  await shot('v183-appearance-390px.png');

  // 切回艾琳开启心情并检查 390px 心情双雷达无横向溢出
  await evaluate(`(() => {
    document.querySelector('#bs-bt-full-state-tabs [data-full-state-tab="debug"]').click();
    document.querySelector('#bs-bt-full-state-debug-panel [data-mood-toggle-entry="debug"]').click();
    document.querySelector('[data-full-state-back]').click();
    document.querySelector('#bs-bt-track-tabs [data-track-tab="diary"]').click();
  })()`);
  await sleep(250);
  check(await evaluate(`(() => {
    const box = document.getElementById('bs-bt-track-content');
    const radars = box.querySelectorAll('[data-mood-radar]').length;
    return radars === 2 && box.scrollWidth <= box.clientWidth + 2;
  })()`), '390px 手机宽度下双雷达心情页无横向溢出');
  await shot('v183-mood-dual-390px.png');

  // 切回注册页检查 390px 无横向溢出
  await evaluate("document.querySelector('[data-nav-view=\"register\"]').click()");
  await sleep(200);
  check(await evaluate(`(() => {
    const view = document.getElementById('bs-bt-view-register');
    return view.scrollWidth <= view.clientWidth + 2;
  })()`), '390px 手机宽度下共用四页注册无横向溢出');
  await shot('v183-register-390px.png');

  check(errors.length === 0, `零运行时错误 (${errors.join('; ')})`);
  const hitSummary = await evaluate('({ integration: window.__coreIntegration, hits: window.__coreCallHits })');
  console.log('CORE_INTEGRATION:', JSON.stringify(hitSummary.integration));
  console.log('CORE_CALL_HITS:', JSON.stringify(hitSummary.hits));
  if (hitSummary.integration.person && hitSummary.integration.appearance && hitSummary.integration.mood && hitSummary.integration.personRegistry) {
    for (const key of ['personGet', 'personList', 'personSetNeedImmunity', 'appearanceGetDraft', 'appearancePreview', 'appearanceApply', 'moodGetView', 'moodSetEnabled', 'growthAvailability', 'runPersonRegistry', 'applyPersonPace']) {
      check(hitSummary.hits[key] > 0, `真实核心接口命中 ${key}=${hitSummary.hits[key]}`);
    }
  }
  console.log('V183_EVIDENCE_DIR:', evidenceDir);
} finally {
  try { ws?.close(); } catch {}
  try { chrome?.kill(); } catch {}
  server.close();
}
