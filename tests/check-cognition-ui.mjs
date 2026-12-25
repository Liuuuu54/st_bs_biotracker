// 1.7.6 叙事视角开关与心情页（认知现况／最新产检 GM 对照／滚动历史）的本机无头 Chrome 假宿主验收；
// 仅用 mock host 与 fixture，不碰真实聊天、不呼叫外部 API，不视为真实 API 验收。需要 Chrome 与 Node 22+。
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as sleep } from 'node:timers/promises';

const root = fileURLToPath(new URL('../', import.meta.url));
const artifacts = mkdtempSync(join(tmpdir(), 'biotracker-cognition-'));
const server = createServer((request, response) => {
  try {
    const filePath = resolve(root, '.' + decodeURIComponent(new URL(request.url, 'http://localhost').pathname));
    if (!filePath.startsWith(resolve(root) + sep)) throw Error('Outside root');
    let body = readFileSync(filePath);
    if (filePath.endsWith('ui-harness.html')) {
      body = Buffer.from(body.toString().replace("await import('/index.js');", `
        const { getChatKey } = await import('/scripts/state.js');
        const rules = await import('/scripts/prompts/rules.js');
        window.chat = () => ctx.extensionSettings.bs_biotracker.chatStates[getChatKey(ctx)];
        window.config = () => ctx.extensionSettings.bs_biotracker;
        window.buildPromptWithPerspective = (payload) => rules.buildMainFlowStatePrompt({
          ...payload,
          narrative_perspective: config().narrativePerspective || 'gm',
        });
        const saved = sessionStorage.getItem('saved');
        if (saved) ctx.extensionSettings.bs_biotracker = JSON.parse(saved);
        window.save = () => sessionStorage.setItem('saved', JSON.stringify(config()));
        await import('/index.js');
      `));
    }
    response.setHeader('Content-Type', filePath.endsWith('.html') ? 'text/html;charset=utf-8' : filePath.endsWith('.css') ? 'text/css' : 'text/javascript;charset=utf-8');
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
  for (let i = 0; i < 150; i++) {
    if (await evaluate(expression)) return;
    await sleep(100);
  }
  throw Error('Timeout: ' + label);
};
const check = (ok, label) => {
  if (!ok) throw Error(label);
  console.log('ok', label);
};
const shot = async (name) => writeFileSync(join(artifacts, name), Buffer.from((await call('Page.captureScreenshot', { format: 'png' })).data, 'base64'));

try {
  let port;
  for (let i = 0; i < 100; i++) {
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

  const ready = () => until("!!document.querySelector('#bs-bt-narrative-perspective') && document.querySelector('#bs-biotracker-modal')?.getBoundingClientRect().width > 0", 'panel');
  await ready();

  // 1. System 页：叙事视角存在、位于导演与叙事表现抽屉、默认 gm、与描写密度独立、保存重整回填
  check(await evaluate(`(() => {
    const el = document.getElementById('bs-bt-narrative-perspective');
    const drawer = el.closest('details');
    return el.value === 'gm' && drawer?.querySelector('summary')?.textContent === '导演与叙事表现'
      && drawer.contains(document.getElementById('bs-bt-narrative-density'));
  })()`), 'System 页叙事视角位于「导演与叙事表现」且预设为全知 GM');

  await evaluate(`(() => {
    const p = document.getElementById('bs-bt-narrative-perspective');
    const d = document.getElementById('bs-bt-narrative-density');
    p.value = 'character';
    d.value = 'story';
    document.getElementById('bs-bt-save').click();
    save();
  })()`);
  await sleep(150);
  check(await evaluate("config().narrativePerspective === 'character' && config().narrativeDensity === 'story'"), '保存后视角与描写密度各自独立落盘');

  await call('Page.reload');
  await sleep(400);
  await ready();
  check(await evaluate("document.getElementById('bs-bt-narrative-perspective').value === 'character' && document.getElementById('bs-bt-narrative-density').value === 'story'"), '页面重整后视角与描写密度正确回填');

  await evaluate(`(() => {
    document.getElementById('bs-bt-narrative-density').value = 'immersive';
    document.getElementById('bs-bt-save').click();
    save();
  })()`);
  await sleep(120);
  check(await evaluate("config().narrativePerspective === 'character' && config().narrativeDensity === 'immersive'"), '单独修改描写密度不影响叙事视角');

  // 展开 System 抽屉截一张图
  await evaluate(`(() => {
    document.querySelector('#bs-bt-system-button')?.click();
    const drawer = document.getElementById('bs-bt-narrative-perspective').closest('details');
    drawer.open = true;
    drawer.scrollIntoView({ block: 'center' });
  })()`);
  await sleep(200);
  await shot('system-perspective.png');

  // 2. 心情页：分别注入未知旧档、多胎+陈旧+长文本+XSS、假孕三组 fixture 检查三区块呈现
  await evaluate(`(() => {
    const c = chat();
    const names = Object.keys(c.characters);
    window.chLegacy = names[0];
    window.chRich = names[1] || names[0];
    window.chPseudo = names[2] || names[0];

    // 旧档／未知
    const pLegacy = c.characters[chLegacy].profile;
    delete pLegacy.belief;
    delete pLegacy.lastExam;
    pLegacy.cognitionRecords = [];
    delete pLegacy.cognitionSummary;

    // 多胎 + 陈旧 + 长文本 + XSS 注入
    const pRich = c.characters[chRich].profile;
    const xss = '<img src=x onerror="window.__xssFired=true"><script>window.__xssFired=true</script>';
    const longTxt = '乡下产婆反复听诊半晌，最后笃定地说只是单胎且胎位略偏左，嘱咐多歇息少劳累。'.repeat(6);
    pRich.belief = {
      pregnancyBelief: 'convinced',
      stale: true,
      gestationDays: 98,
      fetusCount: 2,
      gestationSpeed: 1.25,
      dueDate: '深秋初雪 ' + xss,
      reproductionType: '自认普通胎生',
      pregnancyHealth: '自觉安稳',
      special: longTxt,
      fetuses: [
        { id: 'bf-1', embryoId: 11, gender: '女', race: '人类', father: '莱昂 ' + xss, health: '平稳', alive: true, gestationDays: 98 },
        { id: 'bf-2', gender: '男', race: '未知', father: '未定', health: '疑为误诊', alive: false },
      ],
    };
    pRich.lastExam = {
      female: chRich,
      time: '旅途第十二日 ' + xss,
      checkup: longTxt + ' ' + xss,
      truth: 'GM 对照：实际三胎，真实遗传父方为神秘魔尊。' + xss,
    };
    pRich.cognitionRecords = [
      { id: 1, time: '旅途第十日', method: 'perception', content: '连续晨呕，开始怀疑自己怀孕。' },
      { id: 2, time: '旅途第十二日', method: 'prenatal', content: '产婆诊察后确信怀了双胎。', pin: true },
    ];
    pRich.cognitionSummary = { total: 3, notes: '跨周期旧要点：曾以为只是受寒。' };

    // 假孕角色
    const pPseudo = c.characters[chPseudo].profile;
    pPseudo.base.stage = '假孕期';
    pPseudo.belief = { pregnancyBelief: 'convinced', gestationDays: 42, fetusCount: 1, special: '深信腹中已有身孕' };
    pPseudo.lastExam = { female: chPseudo, time: '昨日', checkup: '草药师听脉含糊，顺口说像是喜脉', truth: '实为自然假孕，无胚胎' };
    pPseudo.cognitionRecords = [{ id: 5, time: '昨日', method: 'informed', content: '听草药师这么一说，彻底确信自己怀上了。', pin: true }];

    window.openMood = (name) => {
      document.querySelector('[data-nav-view="track-list"]').click();
      document.querySelector('#bs-bt-track-kind-tabs [data-track-kind="female"]')?.click();
      const btn = [...document.querySelectorAll('.bs-bt-track-character-button')]
        .find((b) => b.querySelector('.bs-bt-track-character-name')?.textContent === name);
      btn?.click();
      document.querySelector('[data-track-tab="diary"]')?.click();
    };
  })()`);

  // 检查未知旧档角色
  await evaluate('openMood(chLegacy)');
  await sleep(180);
  check(await evaluate(`(() => {
    const b = document.querySelector('[data-cognition-section="belief"]')?.textContent || '';
    const e = document.querySelector('[data-cognition-section="last-exam"]')?.textContent || '';
    const h = document.querySelector('[data-cognition-section="history"]')?.textContent || '';
    return b.includes('怀孕认知：未知') && e.includes('暂无最近检查记录') && h.includes('暂无认知纪录');
  })()`), '心情页正确呈现未知／旧档三区块');

  // 检查多胎 + 陈旧 + 长文本 + XSS 角色
  await evaluate('openMood(chRich)');
  await sleep(200);
  check(await evaluate(`(() => {
    const b = document.querySelector('[data-cognition-section="belief"]');
    const e = document.querySelector('[data-cognition-section="last-exam"]');
    const h = document.querySelector('[data-cognition-section="history"]');
    return !window.__xssFired
      && b.textContent.includes('确信怀孕')
      && b.textContent.includes('陈旧待核')
      && b.textContent.includes('主观胎儿清单（2）')
      && b.textContent.includes('已关联')
      && b.textContent.includes('未关联')
      && b.textContent.includes('<script>')
      && e.textContent.includes('检查经过与口头诊断（checkup）')
      && e.textContent.includes('GM 客观对照（truth・不代表任何人知情）')
      && e.textContent.includes('实际三胎')
      && h.textContent.includes('旅途第十二日');
  })()`), '心情页分开呈现多胎认知现况、最新产检 GM 对照与滚动历史，且 XSS 完全转义');
  await shot('mood-rich-wide.png');

  // 手机窄屏不溢出检查
  await call('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await sleep(250);
  check(await evaluate(`(() => {
    const box = document.getElementById('bs-bt-track-content');
    return box.scrollWidth <= box.clientWidth + 2;
  })()`), '手机 390px 宽度下长文本认知现况与产检对照不横向溢出');
  await shot('mood-rich-narrow.png');

  // 检查假孕角色
  await call('Emulation.setDeviceMetricsOverride', { width: 1400, height: 1000, deviceScaleFactor: 1, mobile: false });
  await evaluate('openMood(chPseudo)');
  await sleep(180);
  check(await evaluate(`(() => {
    const b = document.querySelector('[data-cognition-section="belief"]')?.textContent || '';
    const e = document.querySelector('[data-cognition-section="last-exam"]')?.textContent || '';
    return b.includes('确信怀孕') && b.includes('GM 阶段：假孕期') && e.includes('实为自然假孕，无胚胎');
  })()`), '心情页正确区分假孕者的主观确信与 GM 阶段／对照');
  await shot('mood-pseudo.png');

  // 确认前端拿到的视角设定能直接驱动 rules.buildMainFlowStatePrompt（用 fixture）
  check(await evaluate(`(() => {
    const fixture = {
      existing_state: {
        [chRich]: {
          name: chRich,
          profile: {
            base: { isHere: true, stage: '孕中期', days: 98, race: '人类' },
            belief: chat().characters[chRich].profile.belief,
            lastExam: chat().characters[chRich].profile.lastExam,
            pregnant: { fetusesCount: 3, fetuses: [{ embryoId: 11, fathers: '神秘魔尊', embryoType: '胎生' }] },
          },
        },
      },
    };
    const charPrompt = buildPromptWithPerspective(fixture);
    document.querySelector('#bs-bt-system-button')?.click();
    document.getElementById('bs-bt-narrative-perspective').value = 'gm';
    document.getElementById('bs-bt-save').click();
    const gmPrompt = buildPromptWithPerspective(fixture);
    return !charPrompt.includes('神秘魔尊') && !charPrompt.includes('实际三胎') && !charPrompt.includes('"lastExam"')
      && gmPrompt.includes('神秘魔尊') && gmPrompt.includes('实际三胎') && gmPrompt.includes('"lastExam"');
  })()`), '切换 narrativePerspective 后主线提示词即时生效（character 防剧透 / gm 保留对照）');

  check(!errors.length, '没有页面错误 ' + errors.join('\n'));
  console.log('screenshots:', artifacts);
} finally {
  ws?.close();
  chrome.kill();
  server.close();
}
