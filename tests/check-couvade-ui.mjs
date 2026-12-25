// 1.7.6 伴孕反应开关的本机浏览器检查（mock host，不碰真实聊天、不发模型请求）；需要 Chrome 与 Node 22+。
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as sleep } from 'node:timers/promises';
const root = fileURLToPath(new URL('../', import.meta.url));
const artifacts = mkdtempSync(join(tmpdir(), 'biotracker-couvade-'));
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
  await call('Emulation.setDeviceMetricsOverride', { width: 1400, height: 1000, deviceScaleFactor: 1, mobile: false });
  await call('Page.navigate', { url: `http://127.0.0.1:${server.address().port}/tests/ui-harness.html` });
  const ready = () => until("!!window.cueText && !!document.querySelector('#bs-bt-couvade-enabled') && document.querySelector('#bs-biotracker-modal')?.getBoundingClientRect().width>0", 'panel');
  await ready();
  check(await evaluate("document.getElementById('bs-bt-couvade-enabled').checked && config().couvadeEnabled===true"), '预设开启并回填');
  check(await evaluate(`(() => { const row = document.getElementById('bs-bt-couvade-enabled').closest('details'); return row.querySelector('summary').textContent === '功能与画面开关' && row.contains(document.getElementById('bs-bt-belly-closeup')); })()`), '放在「功能与画面开关」同一组');
  await evaluate(`(() => {
    const c = chat(), now = c.minutesPassed = Number(c.minutesPassed) || 0, sire = Object.keys(c.sires).find((name) => !c.characters[name]);
    const carrier = '望舒';
    window.sire = sire;
    const item = (partner, key) => ({ partner, carrier, preg: 'ui', key, until: now + 5000, since: now });
    window.other = Object.keys(c.characters).find((name) => name !== carrier);
    c.couvade = { pairs: [{ partner: sire, carrier, living: true }], reactions: [item(sire, 'nausea'), item(sire, 'legCramp'), item(other, 'thirsty')] };
    c.narrativeCues = ['伴孕：' + sire + '起了反应', '需求：别的提示'];
    window.badges = (root) => [...document.querySelectorAll(root + ' [data-symptom-badge^="couvade:"]')].map((node) => node.dataset.symptomBadge);
    window.openCharacter = (name) => { document.querySelector('[data-nav-view="track-list"]').click(); document.querySelector('#bs-bt-track-kind-tabs [data-track-kind="female"]').click();
      [...document.querySelectorAll('.bs-bt-track-character-button')].find((b) => b.querySelector('.bs-bt-track-character-name').textContent === name).click(); document.querySelector('[data-track-tab="overview"]')?.click(); };
    window.openSire = () => { document.querySelector('[data-nav-view="track-list"]').click(); document.querySelector('#bs-bt-track-kind-tabs [data-track-kind="sire"]').click();
      [...document.querySelectorAll('.bs-bt-track-character-button')].find((b) => b.querySelector('.bs-bt-track-character-name').textContent === sire)?.click(); };
    window.toggle = (on) => { const box = document.getElementById('bs-bt-couvade-enabled'); box.checked = on; box.dispatchEvent(new Event('change', { bubbles: true })); document.getElementById('bs-bt-save').click(); save(); };
  })()`);
  await evaluate('openCharacter(other)'); await sleep(200);
  check(await evaluate("badges('#bs-bt-track-content').join()==='couvade:thirsty'"), '卵方概览出现伴孕小标');
  await evaluate("document.querySelector('#bs-bt-track-content [data-symptom-badge^=\"couvade:\"]').click()"); await sleep(100);
  check(await evaluate("document.querySelector('.bs-bt-symptom-bubble')?.textContent.includes('伴孕') && document.querySelector('.bs-bt-symptom-bubble').textContent.includes('望舒')"), '点开看得到来源');
  await shot('character.png');
  await evaluate('openSire()'); await sleep(200);
  check(await evaluate("badges('#bs-bt-track-sire-content').join()==='couvade:nausea,couvade:legCramp'"), '精方单页出现伴孕小标');
  await shot('sire.png');
  check(await evaluate("cueText().includes('伴孕') && toolText().includes('companion')"), '开着：导演提示与工具参数都在');
  check(await evaluate("document.getElementById('bs-bt-pseudo-pregnancy-enabled').checked && config().pseudoPregnancyEnabled===true"), '假孕默认开启');
  await evaluate("document.getElementById('bs-bt-pseudo-pregnancy-enabled').checked = false; document.getElementById('bs-bt-save').click(); save()"); await sleep(200);
  check(await evaluate("config().pseudoPregnancyEnabled===false && config().couvadeEnabled===true"), '单独关闭假孕不影响伴孕');
  await evaluate('toggle(false)'); await sleep(200);
  check(await evaluate("config().couvadeEnabled===false && !cueText().includes('伴孕') && cueText().includes('别的提示') && !/companion|bond/.test(toolText())"), '关掉：只收掉伴孕的提示与工具参数');
  await evaluate('openSire()'); await sleep(200);
  check(await evaluate("badges('#bs-biotracker-modal').length===0"), '关掉：小标不见');
  await call('Page.reload'); await sleep(500); await ready();
  check(await evaluate("!document.getElementById('bs-bt-couvade-enabled').checked && config().couvadeEnabled===false && !cueText().includes('伴孕')"), '重新整理后仍是关的，表单照回填');
  await evaluate("document.getElementById('bs-bt-couvade-enabled').checked = true; document.getElementById('bs-bt-save').click()"); await sleep(200);
  check(await evaluate("config().couvadeEnabled===true && !cueText().includes('伴孕') && chat().couvade.reactions.length===3 && toolText().includes('companion')"), '重开：还没过期的反应留着，旧提示不重送');
  await evaluate("document.querySelector('[data-nav-view=\"system\"]')?.click(); document.getElementById('bs-bt-couvade-enabled').closest('details').open = true; document.getElementById('bs-bt-couvade-enabled').scrollIntoView({block:'center'})"); await sleep(200); await shot('system.png');
  check(await evaluate("!document.getElementById('bs-bt-pseudo-pregnancy-enabled').checked && config().pseudoPregnancyEnabled===false"), '假孕重载回填且不随伴孕重开');
  await evaluate("document.getElementById('bs-bt-pseudo-pregnancy-enabled').checked = true; document.getElementById('bs-bt-save').click()"); await sleep(200);
  check(await evaluate("config().pseudoPregnancyEnabled===true && config().couvadeEnabled===true"), '假孕可重新开启');
  check(!errors.length, '没有页面错误 ' + errors.join('\n'));
  console.log('screenshots:', artifacts);
} finally { ws?.close(); chrome.kill(); server.close(); }
