// 1.7.6 跨人怀孕认知只读 UI（卵方心情页＋纯精方单页）无头 Chrome 假宿主验收；
// 仅用 mock host，不碰真实聊天、不发外部 API。需要 Chrome 与 Node 22+。
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as sleep } from 'node:timers/promises';

const root = fileURLToPath(new URL('../', import.meta.url));
const artifacts = mkdtempSync(join(tmpdir(), 'biotracker-cross-views-'));
const server = createServer((request, response) => {
  try {
    const filePath = resolve(root, '.' + decodeURIComponent(new URL(request.url, 'http://localhost').pathname));
    if (!filePath.startsWith(resolve(root) + sep)) throw Error('Outside root');
    let body = readFileSync(filePath);
    if (filePath.endsWith('ui-harness.html')) {
      body = Buffer.from(body.toString().replace("await import('/index.js');", `
        const stateMod = await import('/scripts/state.js');
        window.stateMod = stateMod;
        window.chat = () => ctx.extensionSettings.bs_biotracker.chatStates[stateMod.getChatKey(ctx)];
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
  await until("!!window.chat && document.querySelector('#bs-biotracker-modal')?.getBoundingClientRect().width > 0", 'panel');

  await evaluate(`(() => {
    const c = chat();
    const mk = (name, isHere = true) => {
      const ch = stateMod.createDefaultFemaleState(name);
      ch.initialized = true;
      ch.profile.base.isHere = isHere;
      ch.profile.base.stage = '孕中期';
      c.characters[name] = ch;
    };
    mk('甲', true);
    mk('甲乙', true);
    mk('小乙', false);
    mk('空角色', true);
    for (let i = 1; i <= 25; i++) mk('多角' + i, i <= 20);
    const pureSire = Object.keys(c.sires).find((name) => !c.characters[name]) || '纯精方丙';
    if (!c.sires[pureSire]) c.sires[pureSire] = { name: pureSire, race: '人类', isHere: true };
    window.pureSire = pureSire;

    const xss = '<img src=x onerror="window.__xssFired=true"><script>window.__xssFired=true</script>';
    c.characters['甲'].profile.belief = { pregnancyBelief: 'unaware', special: '甲本人的私密认知' };
    c.characters['甲'].profile.cognitionRecords = [{ id: 1, time: '昨日', method: 'perception', content: '甲本人滚动历史条目' }];

    c.pregnancyViews = [
      // 甲 -> 小乙（对象离场 + XSS + 多条方向历史）
      {
        holder: '甲',
        subject: '小乙',
        belief: {
          pregnancyBelief: 'convinced',
          gestationDays: 95,
          fetusCount: 2,
          dueDate: '深秋 ' + xss,
          pregnancyHealth: '安稳',
          stale: true,
          fetuses: [{ id: 'f1', gender: '女', father: '莱昂 ' + xss, alive: true }],
        },
        cognitionRecords: [
          { id: 1, time: '第一日', method: 'informed', content: '小乙临行前告诉甲怀了双胎 ' + xss, pin: true },
          { id: 2, time: '第五日', method: 'guess', content: '甲估算小乙现在大概三个多月了' },
        ],
        cognitionSummary: { count: 3, from: '早先', to: '前日', methods: { guess: 3 } },
      },
      // 纯精方 -> 甲（他人对甲的看法）
      {
        holder: pureSire,
        subject: '甲',
        belief: { pregnancyBelief: 'suspected', fetusCount: 1 },
        cognitionRecords: [
          { id: 3, time: '今晨', method: 'perception', content: '纯精方观察到甲有些反胃' },
        ],
      },
      // 纯精方 -> 小乙（对象离场，供精方单页验收）
      {
        holder: pureSire,
        subject: '小乙',
        belief: { pregnancyBelief: 'convinced', gestationDays: 100 },
        cognitionRecords: [
          { id: 4, time: '三日前', method: 'informed', content: '听闻离场的小乙怀孕了' },
        ],
      },
      // 同名片段隔离测试：甲乙 -> 望舒（绝不可出现在 甲 的心情页）
      {
        holder: '甲乙',
        subject: '小乙',
        belief: { pregnancyBelief: 'denied' },
        cognitionRecords: [
          { id: 5, time: '今日', method: 'guess', content: '甲乙专属记录_不可串到甲' },
        ],
      },
      // 25 笔跨人看法（验证不受提示 20 笔截断）
      ...Array.from({ length: 25 }, (_, idx) => ({
        holder: '甲乙',
        subject: '多角' + (idx + 1),
        belief: { pregnancyBelief: 'convinced', fetusCount: 1 },
        cognitionRecords: [{ id: 100 + idx, time: '第' + (idx + 1) + '日', method: 'informed', content: '记录#' + (idx + 1) }],
      })),
    ];

    window.openMood = (name) => {
      document.querySelector('[data-nav-view="track-list"]').click();
      document.querySelector('#bs-bt-track-kind-tabs [data-track-kind="female"]')?.click();
      [...document.querySelectorAll('.bs-bt-track-character-button')]
        .find((b) => b.querySelector('.bs-bt-track-character-name')?.textContent === name)?.click();
      document.querySelector('[data-track-tab="diary"]')?.click();
    };
    window.openSire = (name) => {
      document.querySelector('[data-nav-view="track-list"]').click();
      document.querySelector('#bs-bt-track-kind-tabs [data-track-kind="sire"]')?.click();
      [...document.querySelectorAll('.bs-bt-track-character-button')]
        .find((b) => b.querySelector('.bs-bt-track-character-name')?.textContent === name)?.click();
    };
  })()`);

  // 1. 甲的心情页：本人认知、对别人的看法、别人对她的看法、方向历史清楚分开 + XSS 转义 + 不串同名片段 甲乙
  await evaluate("openMood('甲')");
  await sleep(200);
  check(await evaluate(`(() => {
    const selfBelief = document.querySelector('[data-cognition-section="belief"]')?.textContent || '';
    const selfHistory = document.querySelector('[data-cognition-section="history"]')?.textContent || '';
    const cross = document.querySelector('[data-cognition-section="cross-views"]');
    const out = cross?.querySelector('[data-cross-views-group="outgoing"]');
    const inc = cross?.querySelector('[data-cross-views-group="incoming"]');
    return !window.__xssFired
      && selfBelief.includes('甲本人的私密认知')
      && selfHistory.includes('甲本人滚动历史条目')
      && !selfHistory.includes('小乙临行前告诉甲')
      && out?.textContent.includes('甲 → 小乙')
      && out?.textContent.includes('对象离场')
      && out?.textContent.includes('陈旧待核')
      && out?.textContent.includes('<script>')
      && inc?.textContent.includes(pureSire + ' → 甲')
      && inc?.textContent.includes('纯精方')
      && !cross?.textContent.includes('甲乙专属记录_不可串到甲');
  })()`), '卵方心情页清晰分开本人认知、对别人看法与别人对她看法，且不串同名片段与无 XSS');

  // 展开方向历史确认可见全部条目与更早摘要
  await evaluate("document.querySelector('[data-cognition-section=\"cross-views\"] .bs-bt-cross-view-history > summary')?.click()");
  await sleep(100);
  check(await evaluate(`(() => {
    const h = document.querySelector('[data-cognition-section="cross-views"] .bs-bt-cross-view-history');
    return h?.open && h.textContent.includes('小乙临行前告诉甲怀了双胎') && h.textContent.includes('甲估算小乙现在大概三个多月了') && h.textContent.includes('早先');
  })()`), '展开方向历史完整显示该方向记录与更早摘要');
  await evaluate("document.querySelector('[data-cognition-section=\"cross-views\"]')?.scrollIntoView({ block: 'start' })");
  await sleep(100);
  await shot('mood-cross-wide.png');

  // 2. 手机 390px 宽度不横向溢出
  await call('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await sleep(250);
  await evaluate("document.querySelector('[data-cognition-section=\"cross-views\"]')?.scrollIntoView({ block: 'start' })");
  await sleep(100);
  check(await evaluate("document.getElementById('bs-bt-track-content').scrollWidth <= document.getElementById('bs-bt-track-content').clientWidth + 2"), '手机 390px 下跨人认知卡片不横向溢出');
  await shot('mood-cross-narrow.png');

  // 3. 25+ 笔跨人看法（甲乙共 26 笔 outgoing）完整显示，不受提示词 20 笔截断
  await call('Emulation.setDeviceMetricsOverride', { width: 1400, height: 1000, deviceScaleFactor: 1, mobile: false });
  await evaluate("openMood('甲乙')");
  await sleep(200);
  check(await evaluate(`(() => {
    const cards = document.querySelectorAll('[data-cognition-section="cross-views"] [data-cross-views-group="outgoing"] .bs-bt-cross-view-card');
    return cards.length === 26;
  })()`), '保存的 26 笔跨人看法全数呈现，不受提示词 20 笔截断');

  // 4. 空角色无跨人看法时正确降级显示
  await evaluate("openMood('空角色')");
  await sleep(150);
  check(await evaluate("document.querySelector('[data-cognition-section=\"cross-views\"]')?.textContent.includes('暂无跨人怀孕看法记录')"), '无跨人看法角色呈现空态提示');

  // 5. 纯精方单页显示「对他人的怀孕看法（只读）」与离场对象徽章
  await evaluate("openSire(pureSire)");
  await sleep(200);
  check(await evaluate(`(() => {
    const sec = document.querySelector('[data-sire-cognition-section="cross-views"]');
    const cards = sec?.querySelectorAll('.bs-bt-cross-view-card') || [];
    return cards.length === 2
      && sec.textContent.includes(pureSire + ' → 甲')
      && sec.textContent.includes(pureSire + ' → 小乙')
      && sec.textContent.includes('对象离场')
      && !sec.textContent.includes('别人对她的看法');
  })()`), '纯精方单页正确显示对他人的怀孕看法（只读）与离场对象徽章');
  await evaluate("document.querySelector('[data-sire-cognition-section=\"cross-views\"]')?.scrollIntoView({ block: 'start' })");
  await sleep(100);
  await shot('sire-cross-views.png');

  check(!errors.length, '没有页面错误 ' + errors.join('\n'));
  console.log('screenshots:', artifacts);
} finally {
  ws?.close();
  chrome.kill();
  server.close();
}
