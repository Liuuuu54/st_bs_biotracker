// v1.6.3 + v1.6.4 real-host smoke; no model is called. Tool calls are fed through applyToolCallsResult like a tracker round.
// Usage: node tests/check-v164-host.mjs D:/SillyTavern sillytavern
//        node tests/check-v164-host.mjs D:/Luker luker
//        node tests/check-v164-host.mjs - tauritavern   (drives the user's installed TauriTavern on WebView2
//                                                       debug port 9333; back up its data folder first)
// S1: the registration page has the sperm-storage select
// S2: store into the sac and release it with tool calls; base.spermStore survives a reload
// S3: the API log close button stays inside a phone-sized viewport
// D1: a dormant implant (sleepDays) is accepted during pseudo-pregnancy and survives a reload
// D2: the main-flow injection never mentions the sleeping embryo; the track page does not list it
// D3: the calendar keeps diapauseWakes and the calendar page has the wake-season box;
//     the world settings have the diapause rate field
// D4: after time passes the embryo wakes during the pseudo-pregnancy (implants or misses, never stays asleep)
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, symlinkSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as sleep } from 'node:timers/promises';

const kind = process.argv[3];
if (!['sillytavern', 'luker', 'tauritavern'].includes(kind)) throw Error('Provide a host root and kind');
const tauri = kind === 'tauritavern';
const hostRoot = tauri ? '' : resolve(process.argv[2] || '');
const repoRoot = fileURLToPath(new URL('../', import.meta.url));
const artifacts = mkdtempSync(join(tmpdir(), 'biotracker-v164-' + kind + '-'));
const dataRoot = tauri ? join(process.env.APPDATA, 'com.tauritavern.client', 'data') : join(artifacts, 'data');
const extensionName = tauri ? 'st_bs_biotracker' : 'st_bs_biotracker_v164_test';
const base = '/scripts/extensions/third-party/' + extensionName;
const CARD = 'BS冒烟164';

let server = null; let serverLog = ''; let port = 0; let browser = null; let browserPort = 0;
if (!tauri) {
  const extensionRoot = join(dataRoot, 'default-user', 'extensions');
  mkdirSync(extensionRoot, { recursive: true });
  symlinkSync(repoRoot, join(extensionRoot, extensionName), 'junction');
  const defaults = JSON.parse(readFileSync(join(hostRoot, 'default/content/settings.json'), 'utf8'));
  defaults.firstRun = false;
  defaults.extension_settings ||= {};
  defaults.extension_settings.disabledExtensions = readdirSync(join(hostRoot, 'public/scripts/extensions/third-party')).map(name => 'third-party/' + name);
  writeFileSync(join(dataRoot, 'default-user', 'settings.json'), JSON.stringify(defaults));
  const socket = createServer(); await new Promise(ok => socket.listen(0, '127.0.0.1', ok));
  port = socket.address().port; await new Promise(ok => socket.close(ok));
  const configPath = join(artifacts, 'config.yaml');
  writeFileSync(configPath, `dataRoot: ${JSON.stringify(dataRoot.replaceAll('\\', '/'))}\nport: ${port}\nlisten: false\nenableIPv6: false\nenableIPv4: true\nenableUserAccounts: false\nbasicAuthMode: false\nenableServerPlugins: false\nextensions:\n  enabled: true\n  autoUpdate: false\n  models:\n    autoDownload: false\n`);
  server = spawn(process.execPath, ['server.js', '--configPath', configPath, '--dataRoot', dataRoot, '--port', String(port), '--browserLaunchEnabled', 'false', '--listen', 'false'], { cwd: hostRoot, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
  server.stdout.on('data', value => { serverLog += value; }); server.stderr.on('data', value => { serverLog += value; });
}

const exceptions = [];
const dialogs = [];
// 「确定离开？」对话框：等 0.8 秒再按离开，模拟真人反应的时间
const DIALOG_ACCEPT_DELAY_MS = 800;
async function connect(wsUrl, label) {
  const ws = new WebSocket(wsUrl);
  const pending = new Map(); let sequence = 0;
  await new Promise((ok, fail) => { ws.addEventListener('open', ok, { once: true }); ws.addEventListener('error', fail, { once: true }); });
  ws.addEventListener('message', event => {
    const m = JSON.parse(event.data);
    if (pending.has(m.id)) { const task = pending.get(m.id); pending.delete(m.id); m.error ? task.reject(Error('CDP failed: ' + JSON.stringify(m.error))) : task.resolve(m.result); }
    else if (m.method === 'Runtime.exceptionThrown') exceptions.push(label + ': ' + (m.params.exceptionDetails?.exception?.description || m.params.exceptionDetails?.text));
    else if (m.method === 'Page.javascriptDialogOpening') {
      dialogs.push(label + ': ' + m.params.type);
      setTimeout(() => { rpc('Page.handleJavaScriptDialog', { accept: true }).catch(() => {}); }, DIALOG_ACCEPT_DELAY_MS);
    }
  });
  const rpc = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++sequence; pending.set(id, { resolve, reject }); ws.send(JSON.stringify({ id, method, params }));
    setTimeout(() => { if (pending.delete(id)) reject(Error('Timeout ' + method)); }, 30000).unref();
  });
  const evaluate = async (expression) => {
    const r = await rpc('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  };
  await rpc('Runtime.enable'); await rpc('Page.enable');
  return { ws, rpc, evaluate };
}

const PRELUDE = `
  window.__p = {
    ctx: () => (globalThis.Luker || globalThis.SillyTavern).getContext(),
    assert: (condition, message) => { if (!condition) throw Error(message); },
    wait: (ms = 300) => new Promise(ok => setTimeout(ok, ms)),
    async mods() {
      return { s: await import('${base}/scripts/state.js'), r: await import('${base}/scripts/registry.js'), h: await import('${base}/scripts/host.js'), t: await import('${base}/scripts/tools.js'), c: await import('${base}/scripts/calendar.js') };
    },
    async openCard(chatId = localStorage.getItem('v164-chat')) {
      const ctx = this.ctx();
      await ctx.getCharacters();
      const id = ctx.characters.findIndex(card => card.name === '${CARD}');
      this.assert(id >= 0, 'Test card not listed');
      await ctx.selectCharacterById(id);
      const { h, s } = await this.mods();
      for (let i = 0; i < 100 && (!h.getHostChatId(this.ctx()) || h.isPlaceholderHostChatId(this.ctx())); i++) await this.wait(100);
      if (chatId && this.ctx().getCurrentChatId() !== chatId) {
        await this.ctx().openCharacterChat(chatId);
        for (let i = 0; i < 100 && this.ctx().getCurrentChatId() !== chatId; i++) await this.wait(100);
      }
      this.assert(!chatId || this.ctx().getCurrentChatId() === chatId, 'Could not reopen chat ' + chatId);
      localStorage.setItem('v164-chat', this.ctx().getCurrentChatId());
      await s.hydrateChatStateFromHost(this.ctx(), s.getSettings(this.ctx()));
      return this.ctx().getCurrentChatId();
    },
    async state() {
      const { s } = await this.mods();
      const ctx = this.ctx();
      await s.hydrateChatStateFromHost(ctx, s.getSettings(ctx));
      return s.getChatState(ctx, s.getSettings(ctx));
    },
    cuePrompt() {
      const prompts = this.ctx().extensionPrompts || {};
      return String(prompts['bs_biotracker_mainflow_cues']?.value || '');
    },
    mainPrompt() {
      const prompts = this.ctx().extensionPrompts || {};
      return Object.entries(prompts).filter(([key]) => key.startsWith('bs_biotracker')).map(([, item]) => String(item?.value || '')).join(' ');
    },
  };
  true`;

async function boot(page) {
  for (let i = 0; i < 600; i++) {
    try { if (await page.evaluate("!!document.querySelector('#bs-biotracker-menu-item') && !!(globalThis.Luker||globalThis.SillyTavern)?.getContext")) break; } catch {}
    await sleep(100);
  }
  await page.evaluate(PRELUDE);
  // 插件比宿主读完设定更早挂上；宿主设定就绪前它会把所有存档都改排成延迟存档，真实使用者碰不到这段
  for (let i = 0; i < 300; i++) {
    try { if (await page.evaluate("(async()=>{ try { return (await import('/script.js')).settingsReady !== false; } catch { return true; } })()")) break; } catch {}
    await sleep(100);
  }
}
// 用页面自己的 location.reload()：CDP 的 Page.reload 不触发 beforeunload，量不到离开前的补存
async function reload(page) {
  // 真实使用者一定点过页面；Chrome 要有过使用者操作，离开时才会跳确认框
  for (const type of ['mousePressed', 'mouseReleased']) await page.rpc('Input.dispatchMouseEvent', { type, x: 5, y: 5, button: 'left', clickCount: 1 });
  await page.rpc('Runtime.evaluate', { expression: 'setTimeout(() => location.reload(), 0); true' });
  await sleep(1500);
  await boot(page);
  await page.evaluate('__p.openCard()');
  await sleep(500);
}

const results = { kind };
let pageA;
try {
  if (!tauri) {
    let ready = false;
    for (let i = 0; i < 1200; i++) {
      if (server.exitCode !== null) throw Error('Host exited during startup');
      try { ready = (await fetch('http://127.0.0.1:' + port + '/')).ok; } catch {}
      if (ready) break; await sleep(100);
    }
    if (!ready) throw Error('Host startup timed out');
    const profile = join(artifacts, 'browser');
    browser = spawn(process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe', ['--headless=new', '--remote-debugging-port=0', '--user-data-dir=' + profile, '--no-first-run', 'about:blank'], { windowsHide: true, stdio: 'ignore' });
    for (let i = 0; i < 80; i++) { try { browserPort = readFileSync(join(profile, 'DevToolsActivePort'), 'utf8').split('\n')[0]; break; } catch {} await sleep(100); }
    if (!browserPort) throw Error('Browser startup timed out');
  }
  const listPort = tauri ? 9333 : browserPort;
  let targets = [];
  for (let i = 0; i < 300 && !targets.some(t => t.type === 'page'); i++) { try { targets = await (await fetch(`http://127.0.0.1:${listPort}/json/list`)).json(); } catch {} await sleep(200); }
  pageA = await connect(targets.find(t => t.type === 'page').webSocketDebuggerUrl, 'A');
  if (tauri) await pageA.rpc('Page.reload', { ignoreCache: true });
  else await pageA.rpc('Page.navigate', { url: `http://127.0.0.1:${port}/` });
  await sleep(1500);
  await boot(pageA);

  // Card import and chat
  await pageA.evaluate(`(async()=>{
    const { ctx, assert } = __p;
    localStorage.removeItem('v164-chat');
    await ctx().getCharacters();
    if (!ctx().characters.some(card => card.name === '${CARD}')) {
      const card = { spec: 'chara_card_v2', spec_version: '2.0', data: { name: '${CARD}', description: '1.6.4 冒烟用临时角色。', personality: '', scenario: '', first_mes: '复现开始。', mes_example: '', creator_notes: '', system_prompt: '', post_history_instructions: '', alternate_greetings: [], tags: [], creator: 'test', character_version: '1.1.5', extensions: {} } };
      const form = new FormData(); form.set('file_type', 'json'); form.set('avatar', new File([JSON.stringify(card)], 'v164.json', { type: 'application/json' }));
      const headers = { ...ctx().getRequestHeaders() }; delete headers['Content-Type']; delete headers['content-type'];
      assert((await fetch('/api/characters/import', { method: 'POST', headers, body: form })).ok, 'Card import failed');
    }
    await __p.openCard(null);
    await ctx().saveChat?.();
    return true;
  })()`);

  // Turn the extension on (injection only runs when enabled)
  results.enabled = await pageA.evaluate(`(async()=>{
    const { s } = await __p.mods();
    const enabled = document.getElementById('bs-bt-enabled');
    if (enabled && !enabled.checked) { enabled.checked = true; enabled.dispatchEvent(new Event('change', { bubbles: true })); }
    document.getElementById('bs-bt-save')?.click();
    await __p.wait(500);
    await s.saveSettingsNow?.(__p.ctx());
    return s.getSettings(__p.ctx()).enabled === true;
  })()`);

  // S1 + D3 (UI parts): registration select, calendar wake-season box, diapause rate field
  results.ui = await pageA.evaluate(`(async()=>{
    const select = document.getElementById('bs-bt-register-sperm-storage');
    return {
      spermStorageSelect: !!select,
      spermStorageOptions: select ? [...select.options].map(o => o.value) : [],
      calendarDiapauseBox: !!document.getElementById('bs-bt-calendar-diapause'),
      diapauseRateField: document.getElementById('bs-bt-reproductive-diapauseRate')?.value ?? 'missing (field renders when the world tab opens)',
    };
  })()`);

  // Round 1: register a bird girl (can store sperm) and a human in pseudo-pregnancy; store, release, plant a dormant embryo
  results.round1 = await pageA.evaluate(`(async()=>{
    const { s, r, t, c } = await __p.mods();
    const ctx = __p.ctx();
    const settings = s.getSettings(ctx);
    settings.calendar = { mode: 'gregorian', start: { year: 2026, month: 1, day: 1, hour: 8, minute: 0 },
      seasons: [{ name: '春', month: 3, day: 1 }, { name: '夏', month: 6, day: 1 }, { name: '秋', month: 9, day: 1 }, { name: '冬', month: 12, day: 1 }],
      diapauseWakes: { 熊人族: { season: '春' } } };
    const chat = s.getChatState(ctx, settings);
    r.applyRegistryResult(chat, { name: '羽音', profile: { base: { race: '鸟族', age: 22, isHere: true, stage: '卵泡期', days: 3, vitalityLevel: 4, psyStressLevel: 4 } } });
    r.applyRegistryResult(chat, { name: '小雨', profile: { base: { race: '人类', age: 24, isHere: true, stage: '卵泡期', days: 3, vitalityLevel: 4, psyStressLevel: 4 } } });
    const rain = chat.characters['小雨'].profile;
    rain.base.stage = '假孕期'; rain.base.days = 5;
    rain.pregnant = { ...(rain.pregnant || {}), fetuses: [], fetusesCount: 0, pregnantDays: 5, effectivePregnantDays: 0 };
    s.recordChatStateSnapshot(ctx, chat, { reason: 'registry' });
    await s.saveSettingsNow(ctx);
    const calls = [
      { name: 'bsAddSperm', arguments: { female: '羽音', male: '骑士', race: '人类', action: 'insert', amount: 0 } },
      { name: 'bsAddSperm', arguments: { female: '羽音', male: '骑士', race: '人类', action: 'deposit', amount: 30 } },
      { name: 'bsDrainSperm', arguments: { female: '羽音', amount: 5, mode: 'store' } },
      { name: 'bsImplantEmbryo', arguments: { female: '小雨', provider: '深渊之触', race: '触手怪', fathers: '深渊之触', sleepDays: 2 } },
    ];
    const outcome = t.applyToolCallsResult(ctx, { tool_calls: calls }, 'v164');
    const after = s.getChatState(ctx, s.getSettings(ctx));
    s.recordChatStateSnapshot(ctx, after, { reason: 'tracker' });
    await s.saveSettingsNow(ctx);
    const bird = after.characters['羽音'].profile.base;
    const human = after.characters['小雨'].profile.base;
    return {
      messages: (outcome?.logs || []).map(x => String(x?.message || '').slice(0, 160)),
      birdStorageDays: bird.spermStorageDays ?? '(race default)',
      sacTotal: (bird.spermStore?.entries || []).reduce((sum, e) => sum + (Number(e.value) || 0), 0),
      dormant: (human.dormantEmbryos || []).map(x => ({ mode: x.mode, wakeMinute: x.wakeMinute, father: x.father })),
      stage: human.stage,
      calendarWakes: c.getActiveCalendar()?.diapauseWakes || null,
    };
  })()`);

  await sleep(3000);
  await reload(pageA);

  // S2 / D1 / D2 / D3 after reload
  results.afterReload = await pageA.evaluate(`(async()=>{
    const chat = await __p.state();
    const { c } = await __p.mods();
    for (let i = 0; i < 30 && !__p.mainPrompt(); i++) await __p.wait(200);
    const bird = chat.characters['羽音']?.profile?.base || {};
    const human = chat.characters['小雨']?.profile?.base || {};
    const prompt = __p.mainPrompt();
    return {
      sacTotal: (bird.spermStore?.entries || []).reduce((sum, e) => sum + (Number(e.value) || 0), 0),
      dormant: (human.dormantEmbryos || []).length,
      stage: human.stage,
      calendarWakes: c.getActiveCalendar()?.diapauseWakes || null,
      mainPromptLength: prompt.length,
      mainPromptLeaks: (prompt.match(/沉睡|滞育|潜伏的胚体|dormantEmbryos/g) || []),
      pageLeaks: (document.body.innerText.match(/沉睡胚胎/g) || []).length,
    };
  })()`);

  // S2 release + D4 wake: release the sac, then pass two days so the dormant embryo wakes during the pseudo-pregnancy
  results.round2 = await pageA.evaluate(`(async()=>{
    const { s, t } = await __p.mods();
    const ctx = __p.ctx();
    const calls = [
      { name: 'bsDrainSperm', arguments: { female: '羽音', amount: 3, mode: 'release' } },
      { name: 'bsPassedTime', arguments: { day: 2 } },
    ];
    const outcome = t.applyToolCallsResult(ctx, { tool_calls: calls }, 'v164-2');
    const after = s.getChatState(ctx, s.getSettings(ctx));
    s.recordChatStateSnapshot(ctx, after, { reason: 'tracker' });
    await s.saveSettingsNow(ctx);
    const human = after.characters['小雨'].profile;
    const bird = after.characters['羽音'].profile.base;
    return {
      messages: (outcome?.logs || []).map(x => String(x?.message || '').slice(0, 160)),
      sacTotal: (bird.spermStore?.entries || []).reduce((sum, e) => sum + (Number(e.value) || 0), 0),
      stage: human.base.stage,
      dormant: (human.base.dormantEmbryos || []).length,
      fetuses: (human.pregnant?.fetuses || []).map(f => ({ fathers: f.fathers, tags: f.tags })),
      notify: human.notify,
    };
  })()`);

  await sleep(3000);
  await reload(pageA);
  results.afterReload2 = await pageA.evaluate(`(async()=>{
    const chat = await __p.state();
    for (let i = 0; i < 30 && !__p.mainPrompt(); i++) await __p.wait(200);
    const human = chat.characters['小雨']?.profile || {};
    const prompt = __p.mainPrompt();
    return {
      stage: human.base?.stage,
      dormant: (human.base?.dormantEmbryos || []).length,
      fetuses: (human.pregnant?.fetuses || []).length,
      mainPromptLeaks: (prompt.match(/沉睡|滞育|潜伏的胚体|dormantEmbryos/g) || []),
    };
  })()`);

  // S3: API log close button on a phone-sized viewport
  await pageA.rpc('Emulation.setDeviceMetricsOverride', { width: 390, height: 700, deviceScaleFactor: 2, mobile: true });
  await sleep(800);
  results.S3 = await pageA.evaluate(`(async()=>{
    document.querySelectorAll('.bs-bt-apilog').forEach(n => n.remove());
    const button = document.getElementById('bs-bt-track-open-api-log');
    if (!button) return 'button missing';
    button.click(); await __p.wait(500);
    const close = document.querySelector('.bs-bt-apilog [data-apilog-close].menu_button');
    if (!close) return 'viewer not opened';
    const rect = close.getBoundingClientRect();
    const dialog = close.closest('.bs-bt-apilog-dialog').getBoundingClientRect();
    const hit = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2);
    const inside = rect.top >= 0 && rect.left >= 0 && rect.bottom <= innerHeight && rect.right <= innerWidth
      && dialog.height > innerHeight / 2 && close.contains(hit);
    if (inside) hit.click();
    const closed = close.closest('.bs-bt-apilog').hidden;
    return { inside: inside && closed, dialogHeight: dialog.height, closed, top: Math.round(rect.top), bottom: Math.round(rect.bottom), viewport: [innerWidth, innerHeight] };
  })()`);
  await pageA.rpc('Emulation.clearDeviceMetricsOverride');

  // Verdicts
  const r1 = results.round1, a1 = results.afterReload, r2 = results.round2, a2 = results.afterReload2;
  results.verdict = {
    S1: results.ui.spermStorageSelect,
    S2: r1.sacTotal > 0 && Math.abs(a1.sacTotal - r1.sacTotal) < 1e-6 && r2.sacTotal < a1.sacTotal,
    S3: results.S3?.inside === true,
    D1: r1.dormant.length === 1 && r1.stage === '假孕期' && a1.dormant === 1,
    D2: a1.mainPromptLength > 0 && a1.mainPromptLeaks.length === 0 && a1.pageLeaks === 0 && a2.mainPromptLeaks.length === 0,
    D3: !!a1.calendarWakes?.熊人族 && results.ui.calendarDiapauseBox,
    D4: r2.dormant === 0 && (r2.stage === '孕早期' || (r2.stage === '胚前期' && a2.fetuses > 0) || r2.stage === '假孕期') && a2.dormant === 0 && a2.stage === r2.stage,
  };
  if (Object.values(results.verdict).some(v => v !== true)) process.exitCode = 1;

  // Clean up the test card and its chat state on the installed TauriTavern
  if (tauri) {
    await pageA.evaluate(`(async()=>{
      const ctx = __p.ctx(); const { s } = await __p.mods();
      await ctx.executeSlashCommandsWithOptions?.('/closechat');
      await ctx.getCharacters();
      const card = ctx.characters.find(c => c.name === '${CARD}');
      if (card) await fetch('/api/characters/delete', { method: 'POST', headers: ctx.getRequestHeaders(), body: JSON.stringify({ avatar_url: card.avatar, delete_chats: true }) });
      return true;
    })()`);
  }
  results.unloadDialogs = dialogs;
  results.exceptions = exceptions.filter(Boolean);
  results.artifacts = artifacts;
  console.log(JSON.stringify(results, null, 2));
} catch (error) {
  console.log(JSON.stringify({ kind, error: error.message, results, exceptions, artifacts }, null, 2));
  process.exitCode = 1;
} finally {
  if (serverLog) writeFileSync(join(artifacts, 'server.log'), serverLog);
  for (const page of [pageA]) { try { page?.ws.close(); } catch {} }
  browser?.kill(); server?.kill();
}
