// 症状小标气泡在各主题、手机宽度下的本机浏览器检查（mock host，不碰真实聊天、不发模型请求）；需要 Chrome 与 Node 22+。
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as sleep } from 'node:timers/promises';
const root = fileURLToPath(new URL('../', import.meta.url));
const artifacts = mkdtempSync(join(tmpdir(), 'biotracker-bubble-'));
const server = createServer((request, response) => {
  try {
    const path = resolve(root, '.' + decodeURIComponent(new URL(request.url, 'http://localhost').pathname));
    if (!path.startsWith(resolve(root) + sep)) throw Error('Outside root');
    let body = readFileSync(path);
    if (path.endsWith('ui-harness.html')) body = Buffer.from(body.toString().replace("await import('/index.js');", `
      const { getChatKey } = await import('/scripts/state.js');
      const cues = await import('/scripts/tracker.js');
      window.chat = () => ctx.extensionSettings.bs_biotracker.chatStates[getChatKey(ctx)];
      window.config = () => ctx.extensionSettings.bs_biotracker;
      window.cueText = () => cues.buildMainFlowCuePrompt(ctx, config());
      window.toolText = () => JSON.stringify(cues.buildTrackerPayload(ctx, config(), 'manual').available_tools.find((tool) => tool.name === 'bsRecordExperience'));
      // 重新整理后照真实宿主：设定从存档 JSON 读回来
      const saved = sessionStorage.getItem('saved');
      if (saved) ctx.extensionSettings.bs_biotracker = JSON.parse(saved);
      window.save = () => sessionStorage.setItem('saved', JSON.stringify(config()));
      await import('/index.js');`));
    response.setHeader('Content-Type', path.endsWith('.html') ? 'text/html;charset=utf-8' : path.endsWith('.css') ? 'text/css' : 'text/javascript;charset=utf-8');
    response.end(body);
  } catch { response.writeHead(404); response.end(); }
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const chrome = spawn(process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe', ['--headless=new', '--remote-debugging-port=0', '--user-data-dir=' + artifacts, '--no-first-run', '--disable-background-networking', 'about:blank'], { windowsHide: true, stdio: 'ignore' });
let ws, sequence = 0;
const pending = new Map(), errors = [];
const call = (method, params = {}) => new Promise((done, reject) => {
  const id = ++sequence; pending.set(id, { done, reject }); ws.send(JSON.stringify({ id, method, params }));
  setTimeout(() => { if (pending.delete(id)) reject(Error('Timeout: ' + method)); }, 15000).unref();
});
async function evaluate(expression) {
  const result = await call('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (result.exceptionDetails) throw Error(JSON.stringify(result.exceptionDetails));
  return result.result.value;
}
const until = async (expression, label) => { for (let i = 0; i < 150; i++) { if (await evaluate(expression)) return; await sleep(100); } throw Error('Timeout: ' + label); };
const check = (ok, label) => { if (!ok) throw Error(label); console.log('ok', label); };
const shot = async (name) => writeFileSync(join(artifacts, name), Buffer.from((await call('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
try {
  let port; for (let i = 0; i < 100; i++) { try { port = readFileSync(join(artifacts, 'DevToolsActivePort'), 'utf8').split('\n')[0]; break; } catch {} await sleep(100); }
  if (!port) throw Error('Chrome did not start');
  const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  ws = new WebSocket(targets.find((t) => t.type === 'page').webSocketDebuggerUrl);
  await new Promise((ok, fail) => { ws.addEventListener('open', ok, { once: true }); ws.addEventListener('error', fail, { once: true }); });
  ws.addEventListener('message', (event) => { const m = JSON.parse(event.data); if (pending.has(m.id)) { const task = pending.get(m.id); pending.delete(m.id); m.error ? task.reject(Error(JSON.stringify(m.error))) : task.done(m.result); } else if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text); });
  await call('Runtime.enable'); await call('Page.enable');
  await call('Emulation.setDeviceMetricsOverride', { width: 390, height: 760, deviceScaleFactor: 1, mobile: true });
  await call('Page.navigate', { url: `http://127.0.0.1:${server.address().port}/tests/ui-harness.html` });
  const ready = () => until("!!window.cueText && !!document.querySelector('#bs-bt-couvade-enabled') && document.querySelector('#bs-biotracker-modal')?.getBoundingClientRect().width>0", 'panel');
  await ready();
  const css = readFileSync(join(root, 'style.css'), 'utf8');
  const themes = [...new Set([...css.matchAll(/#bs-biotracker-settings\.theme-([a-z-]+), \.bs-bt-floating-sphere/g)].map((match) => match[1]))];
  check(themes.length >= 13, '找到全部主题');
  await evaluate(`(() => {
    const c = chat(), now = c.minutesPassed = Number(c.minutesPassed) || 0, carrier = '望舒';
    const other = Object.keys(c.characters).find((name) => name !== carrier);
    const item = (key) => ({ partner: other, carrier, preg: 'ui', key, until: now + 5000, since: now });
    c.couvade = { pairs: [], reactions: [item('thirsty'), item('nausea')] };
    document.querySelector('[data-nav-view="track-list"]').click(); document.querySelector('#bs-bt-track-kind-tabs [data-track-kind="female"]').click();
    [...document.querySelectorAll('.bs-bt-track-character-button')].find((b) => b.querySelector('.bs-bt-track-character-name').textContent === other).click();
    document.querySelector('[data-track-tab="overview"]')?.click();
  })()`);
  await sleep(200);
  const failed = [];
  for (const theme of themes) {
    const result = await evaluate(`(async () => {
      const panel = document.getElementById('bs-biotracker-settings'), screen = document.getElementById('bs-bt-screen');
      panel.className = panel.className.replace(/theme-[a-z-]+/, 'theme-${theme}');
      await new Promise((ok) => setTimeout(ok, 60));
      // 等完才取：面板会定时重画，先取的小标可能已经被换掉
      const badges = [...document.querySelectorAll('#bs-bt-track-content [data-symptom-badge]')];
      badges[0].scrollIntoView({ block: 'center', behavior: 'instant' });
      const out = [];
      for (const badge of badges) {
        const before = screen.getBoundingClientRect().height;
        badge.click();
        const bubble = document.querySelector('.bs-bt-symptom-bubble'), b = bubble.getBoundingClientRect(), s = screen.getBoundingClientRect(), a = badge.getBoundingClientRect();
        const inside = b.top >= s.top - 1 && b.bottom <= s.bottom + 1 && b.left >= s.left - 1 && b.right <= s.right + 1;
        const near = Math.min(Math.abs(b.top - a.bottom), Math.abs(a.top - b.bottom)) < 14;
        bubble.style.pointerEvents = 'auto';
        const onTop = bubble.contains(document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2));
        out.push({ position: getComputedStyle(bubble).position, inside, near, onTop, steady: Math.abs(s.height - before) < 1 });
        bubble.style.pointerEvents = '';
      }
      return out;
    })()`);
    const ok = result.length > 0 && result.every((item) => item.position === 'fixed' && item.inside && item.near && item.onTop && item.steady);
    console.log(ok ? 'ok' : 'FAIL', theme, ok ? '' : JSON.stringify(result));
    if (!ok) failed.push(theme);
    await shot(theme + '.png');
  }
  check(!failed.length, '气泡在每个主题都贴着小标、不撑动机身');
  check(!errors.length, '没有脚本错误');
} finally { ws?.close(); chrome.kill(); server.close(); }
