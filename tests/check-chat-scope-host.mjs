// Same-named chats on two cards, chat rename, card rename and deletion on a real SillyTavern; no model is called.
// Uses a temporary data folder. Usage: node tests/check-chat-scope-host.mjs D:/SillyTavern sillytavern
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, symlinkSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as sleep } from 'node:timers/promises';

const kind = process.argv[3];
if (kind !== 'sillytavern') throw Error('Provide a host root and kind');
const tauri = kind === 'tauritavern';
const hostRoot = tauri ? '' : resolve(process.argv[2] || '');
const repoRoot = fileURLToPath(new URL('../', import.meta.url));
const artifacts = mkdtempSync(join(tmpdir(), 'biotracker-scope-' + kind + '-'));
const dataRoot = tauri ? join(process.env.APPDATA, 'com.tauritavern.client', 'data') : join(artifacts, 'data');
const extensionName = tauri ? 'st_bs_biotracker' : 'st_bs_biotracker_scope_test';
const base = '/scripts/extensions/third-party/' + extensionName;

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
    ctx: () => SillyTavern.getContext(),
    wait: (ms = 300) => new Promise(ok => setTimeout(ok, ms)),
    async until(test) { for (let i = 0; i < 100; i++) { if (await test()) return; await this.wait(100); } throw Error('Timed out: ' + test); },
    st: () => import('/script.js'),
    mod: () => import('${base}/scripts/state.js'),
    async states() { const s = await this.mod(); return s.getSettings(this.ctx()).chatStates; },
    async keys() { return Object.keys(await this.states()).sort(); },
    async open(name) {
      const id = this.ctx().characters.findIndex(card => card.name === name);
      await this.ctx().selectCharacterById(id);
      await this.until(() => String(this.ctx().characterId) === String(id) && this.ctx().getCurrentChatId() && this.ctx().chat.length > 0);
      await this.wait(500);
    },
    async names() { const s = await this.mod(); return Object.keys(s.getChatState(this.ctx(), s.getSettings(this.ctx())).characters); },
    async register(name) {
      const s = await this.mod(); const r = await import('${base}/scripts/registry.js'); const ctx = this.ctx();
      const chat = s.getChatState(ctx, s.getSettings(ctx));
      r.applyRegistryResult(chat, { name, profile: { base: { race: '人类', age: 24 } } });
      s.recordChatStateSnapshot(ctx, chat, { reason: 'registry' });
      s.saveSettings(ctx); await this.wait(2000);
    },
    async rename(to) {
      const ctx = this.ctx(); const st = await this.st();
      await st.renameGroupOrCharacterChat({ characterId: ctx.characterId, oldFileName: ctx.getCurrentChatId(), newFileName: to, loader: false });
      await this.wait(800);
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

  results.setup = await pageA.evaluate(`(async()=>{
    for (const name of ['卡甲', '卡乙']) {
      const card = { spec: 'chara_card_v2', spec_version: '2.0', data: { name, description: '临时角色', personality: '', scenario: '', first_mes: name + '的开场', mes_example: '', creator_notes: '', system_prompt: '', post_history_instructions: '', alternate_greetings: [], tags: [], creator: 'test', character_version: '1', extensions: {} } };
      const form = new FormData(); form.set('file_type', 'json'); form.set('avatar', new File([JSON.stringify(card)], name + '.json', { type: 'application/json' }));
      const headers = { ...__p.ctx().getRequestHeaders() }; delete headers['Content-Type']; delete headers['content-type'];
      if (!(await fetch('/api/characters/import', { method: 'POST', headers, body: form })).ok) throw Error('Card import failed');
    }
    await __p.ctx().getCharacters();
    for (const [card, who] of [['卡甲', '甲女'], ['卡乙', '乙女']]) { await __p.open(card); await __p.ctx().saveChat(); await __p.register(who); await __p.rename('第一章'); }
    return __p.keys();
  })()`);
  results.sameName = await pageA.evaluate(`(async()=>{ const b = await __p.names(); await __p.open('卡甲'); return { a: await __p.names(), b, keys: await __p.keys() }; })()`);
  // Legacy layout: put 卡甲's state back under the bare file name, as 1.7.5 stored it, and reload
  await pageA.evaluate(`(async()=>{ const all = await __p.states(); const key = '卡甲.png/第一章'; all['第一章'] = all[key]; delete all[key]; await (await __p.st()).saveSettings(); })()`);
  await pageA.rpc('Page.reload'); await sleep(1500); await boot(pageA);
  results.legacy = await pageA.evaluate(`(async()=>{ await __p.open('卡乙'); const b = await __p.names(); const kept = await __p.keys(); await __p.open('卡甲'); return { b, kept, a: await __p.names(), keys: await __p.keys() }; })()`);
  results.cardRename = await pageA.evaluate(`(async()=>{ await (await __p.st()).renameCharacter('卡丙', { silent: true, renameChats: false }); await __p.wait(1500); return { names: await __p.names(), keys: await __p.keys() }; })()`);
  // Delete 卡乙's same-named chat while 卡丙 is open
  results.remove = await pageA.evaluate(`(async()=>{ const id = __p.ctx().characters.findIndex(card => card.name === '卡乙'); await (await __p.st()).deleteCharacterChatByName(id, '第一章'); await __p.wait(1500); return { names: await __p.names(), keys: await __p.keys() }; })()`);
  await pageA.rpc('Page.reload'); await sleep(1500); await boot(pageA);
  results.reload = await pageA.evaluate(`(async()=>{ await __p.open('卡丙'); return { names: await __p.names(), keys: await __p.keys() }; })()`);
  const same = (value, expected) => JSON.stringify(value) === JSON.stringify([...expected].sort());
  results.checks = {
    sameName: same(results.sameName.a, ['甲女']) && same(results.sameName.b, ['乙女']) && same(results.sameName.keys, ['卡甲.png/第一章', '卡乙.png/第一章']),
    legacy: same(results.legacy.b, ['乙女']) && results.legacy.kept.includes('第一章') && same(results.legacy.a, ['甲女']) && same(results.legacy.keys, ['卡甲.png/第一章', '卡乙.png/第一章']),
    cardRename: same(results.cardRename.names, ['甲女']) && same(results.cardRename.keys, ['卡丙.png/第一章', '卡乙.png/第一章']),
    remove: same(results.remove.names, ['甲女']) && same(results.remove.keys, ['卡丙.png/第一章']),
    reload: same(results.reload.names, ['甲女']) && same(results.reload.keys, ['卡丙.png/第一章']),
  };
  results.pass = Object.values(results.checks).every(Boolean);
  if (!results.pass) process.exitCode = 1;
  results.exceptions = exceptions.filter(Boolean);
  results.artifacts = artifacts;
  console.log(JSON.stringify(results, null, 2));
} catch (error) {
  console.log(JSON.stringify({ kind, error: error.message, results, exceptions, artifacts }, null, 2));
  process.exitCode = 1;
} finally {
  if (serverLog) writeFileSync(join(artifacts, 'server.log'), serverLog);
  try { pageA?.ws.close(); } catch {}
  browser?.kill(); server?.kill();
}
