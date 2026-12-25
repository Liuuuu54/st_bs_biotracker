// 1.7.6 调适面板与注册变速栏的本机浏览器检查（mock host，不碰真实聊天）；需要 Chrome 与 Node 22+。
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as sleep } from 'node:timers/promises';
const root = fileURLToPath(new URL('../', import.meta.url));
const artifacts = mkdtempSync(join(tmpdir(), 'biotracker-pace-'));
const server = createServer((request, response) => {
  try {
    const path = resolve(root, '.' + decodeURIComponent(new URL(request.url, 'http://localhost').pathname));
    if (!path.startsWith(resolve(root) + sep)) throw Error('Outside root');
    let body = readFileSync(path);
    if (path.endsWith('ui-harness.html')) body = Buffer.from(body.toString().replace("await import('/index.js');", `
      const { getChatKey } = await import('/scripts/state.js');
      window.profileOf = (name) => ctx.extensionSettings.bs_biotracker.chatStates[getChatKey(ctx)].characters[name].profile;
      window.toasts = [];
      globalThis.toastr = Object.fromEntries(['success','error','info','warning'].map((kind) => [kind, (text) => window.toasts.push(kind + ':' + text)]));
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
  await until("!!document.querySelector('[data-nav-view=\"track-list\"]') && document.querySelector('#bs-biotracker-modal')?.getBoundingClientRect().width>0", 'panel');
  await evaluate(`
    window.panel = () => document.querySelector('[data-pace-for="望舒"]');
    window.put = (key, value) => { const node = panel().querySelector(key); node.value = value; node.dispatchEvent(new Event('change', { bubbles: true })); };
    document.querySelector('[data-nav-view="track-list"]').click();
    [...document.querySelectorAll('.bs-bt-track-character-button')].find((b) => b.querySelector('.bs-bt-track-character-name').textContent === '望舒').click();
    document.querySelector('[data-track-tab="overview"]')?.click();`);
  await until('!!panel()', 'pace panel');
  check(await evaluate('!panel().open'), '预设收合');
  await evaluate("panel().querySelector('summary').click()"); await sleep(100);
  await evaluate(`put('[data-pace-own="gestationDays"]','10'); put('[data-pace-own="gestation"]',''); put('[data-pace-own="labor"]','2'); panel().querySelector('[data-pace-action="own"]').click()`);
  check(await evaluate("profileOf('望舒').bio.gestationTargetDays===10 && profileOf('望舒').bio.laborSpeedMultiplier===2"), '个体倍率写入');
  check(await evaluate("panel().open && panel().textContent.includes('整个孕期约 10 天')"), '重画后仍展开，合计更新');
  await evaluate(`put('[data-pace-state="name"]','低温蛰伏'); put('[data-pace-state="reason"]','寒潮'); put('[data-pace-state="need"]','0.3'); put('[data-pace-state="duration"]','timed')`);
  check(await evaluate(`!panel().querySelector('[data-pace-state="hours"]').hidden && panel().querySelector('[data-pace-state="condition"]').hidden`), '限时才显示小时');
  await evaluate(`put('[data-pace-state="hours"]','12'); panel().querySelector('[data-pace-action="state"]').click()`);
  check(await evaluate("profileOf('望舒').speedStates[0].source==='player' && profileOf('望舒').speedStates[0].need===0.3"), '新增状态');
  await evaluate("panel().querySelector('[data-pace-edit]').click()");
  check(await evaluate(`panel().querySelector('[data-pace-state="hours"]').value==='12' && panel().querySelector('[data-pace-state="name"]').value==='低温蛰伏'`), '编辑带回表单');
  await evaluate("panel().scrollIntoView({block:'start'})"); await sleep(200); await shot('wide.png');
  await call('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }); await sleep(300);
  await evaluate("panel().scrollIntoView({block:'start'})"); await sleep(200); await shot('narrow.png');
  check(await evaluate('panel().scrollWidth <= panel().clientWidth + 1'), '手机宽度不横向溢出');
  await evaluate(`put('[data-pace-own="need"]','99'); panel().querySelector('[data-pace-action="own"]').click()`);
  check(await evaluate("toasts.at(-1).startsWith('warning:') && profileOf('望舒').bio.needSpeedMultiplier===undefined"), '超出范围有提示且不写入');
  await evaluate("panel().querySelector('[data-pace-clear]').click()");
  check(await evaluate("!(profileOf('望舒').speedStates||[]).length"), '解除状态');
  await evaluate("panel().querySelector('[data-pace-action=\"reset\"]').click()");
  check(await evaluate("profileOf('望舒').bio.gestationTargetDays===undefined && profileOf('望舒').bio.gestationModifierMultiplier===1"), '重设');
  check(await evaluate(`(() => { const t = document.getElementById('bs-bt-register-gestation-modifier'), row = document.getElementById('bs-bt-register-gestation-days-row');
    const before = row.hidden; t.checked = true; t.dispatchEvent(new Event('change')); return before && !row.hidden && !!document.getElementById('bs-bt-register-labor-speed') && !!document.getElementById('bs-bt-register-need-speed'); })()`), '注册栏位：勾了才出现目标天数');
  check(!errors.length, '没有页面错误 ' + errors.join('\n'));
  console.log('screenshots:', artifacts);
} finally { ws?.close(); chrome.kill(); server.close(); }
