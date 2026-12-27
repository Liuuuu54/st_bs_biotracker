// 袋内育幼的真实酒馆宿主检查：概览、精方页、经历页的移交／全部移交／交还／首次托付，族谱、草稿、换角色与聊天、重载、到期。
// node tests/check-pouch-care-host.mjs D:/SillyTavern [--phone]
// 用临时资料目录另开一个酒馆；自动追踪只接本机空壳转送，不读金钥、不碰供应商、不计费。
import { spawn } from 'node:child_process';
import { createServer as createHttp } from 'node:http';
import { createServer } from 'node:net';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, symlinkSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as sleep } from 'node:timers/promises';
import { DAY, carrier, egg, fetus, person } from './helpers_182.mjs';

const hostRoot = resolve(process.argv[2] || '');
let reply = [];
const repoRoot = fileURLToPath(new URL('../', import.meta.url));
const artifacts = mkdtempSync(join(tmpdir(), 'biotracker-pouch-ui-'));
const dataRoot = join(artifacts, 'data');
const extension = 'st_bs_biotracker_egg_test';
const base = `/scripts/extensions/third-party/${extension}`;
const freePort = async () => { const s = createServer(); await new Promise((ok) => s.listen(0, '127.0.0.1', ok)); const { port } = s.address(); await new Promise((ok) => s.close(ok)); return port; };
const results = [], traffic = [];
const check = (ok, label, detail = '') => { results.push({ ok: Boolean(ok), label, ...(detail !== '' ? { detail } : {}) }); console.log(ok ? 'ok' : 'NOT OK', label, ok || detail === '' ? '' : JSON.stringify(detail)); if (!ok) process.exitCode = 1; };

// ---- 空壳转送：回脚本指定的内容 ----
const relayPort = await freePort();
const relay = createHttp(async (request, response) => {
  for await (const chunk of request) void chunk;
  if (request.method !== 'POST') { response.writeHead(204); response.end(); return; } // 浏览器预检不算模型请求
  traffic.push({ path: request.url });
  response.writeHead(200, { 'Content-Type': 'application/json' });
  response.end(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ tool_calls: reply, character_checks: [] }) } }] }));
});
await new Promise((ok) => relay.listen(relayPort, '127.0.0.1', ok));

// ---- 隔离宿主 ----
const extensionRoot = join(dataRoot, 'default-user', 'extensions');
mkdirSync(extensionRoot, { recursive: true });
symlinkSync(repoRoot, join(extensionRoot, extension), 'junction');
const defaults = JSON.parse(readFileSync(join(hostRoot, 'default/content/settings.json'), 'utf8'));
defaults.firstRun = false;
defaults.extension_settings ||= {};
defaults.extension_settings.disabledExtensions = readdirSync(join(hostRoot, 'public/scripts/extensions/third-party')).map((name) => 'third-party/' + name);
defaults.extension_settings.bs_biotracker = { enabled: true, autoTrackEnabled: false, diarySystemEnabled: false, skillSystemEnabled: false, editGateEnabled: false,
  calendar: { enabled: true, mode: 'custom', months: [360], start: { year: 1, month: 1, day: 1, hour: 0 }, seasons: [{ name: '寒季', month: 1, day: 1, heat: 'cool' }] },
  apiUrl: `http://127.0.0.1:${relayPort}`, apiKey: 'relay-dummy-key', model: 'dry', replyFormat: 'formatted' };
writeFileSync(join(dataRoot, 'default-user', 'settings.json'), JSON.stringify(defaults));
const port = await freePort(), configPath = join(artifacts, 'config.yaml');
writeFileSync(configPath, `dataRoot: ${JSON.stringify(dataRoot.replaceAll('\\', '/'))}\nport: ${port}\nlisten: false\nenableIPv6: false\nenableIPv4: true\nenableUserAccounts: false\nbasicAuthMode: false\nenableServerPlugins: false\nextensions:\n  enabled: true\n  autoUpdate: false\n  models:\n    autoDownload: false\n`);
let serverLog = '';
const server = spawn(process.execPath, ['server.js', '--configPath', configPath, '--dataRoot', dataRoot, '--port', String(port), '--browserLaunchEnabled', 'false', '--listen', 'false'], { cwd: hostRoot, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
for (const stream of [server.stdout, server.stderr]) stream.on('data', (value) => { serverLog += value; });
let chrome, ws, sequence = 0;
const pending = new Map(), exceptions = [];
const rpc = (method, params = {}, timeout = 30000) => new Promise((done, reject) => { const id = ++sequence; pending.set(id, { done, reject }); ws.send(JSON.stringify({ id, method, params })); setTimeout(() => { if (pending.delete(id)) reject(Error('Timeout ' + method)); }, timeout).unref(); });
async function evaluate(expression, timeout) {
  const r = await rpc('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true, userGesture: true }, timeout);
  if (r.exceptionDetails) throw Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
  return r.result.value;
}
/** 在页面里跑 fn(...args) */
const run = (fn, ...args) => evaluate(`(${fn})(...${JSON.stringify(args)})`, 240000);
const shot = async (name) => writeFileSync(join(artifacts, name), Buffer.from((await rpc('Page.captureScreenshot', { format: 'png' })).data, 'base64'));

const PRELUDE = `window.__p = {
  ctx: () => SillyTavern.getContext(), wait: (ms) => new Promise((ok) => setTimeout(ok, ms)),
  async mods() { const m = async (n) => import('${base}/scripts/' + n + '.js'); return { s: await m('state'), h: await m('host'), t: await m('tools'), k: await m('tracker'), a: await m('api'), n: await m('native_tools'), e: await m('egg_incubation') }; },
  async settings() { const { s } = await this.mods(); return s.getSettings(this.ctx()); },
  async state() { const { s } = await this.mods(); const c = this.ctx(); await s.hydrateChatStateFromHost(c, s.getSettings(c)); return s.getChatState(c, s.getSettings(c)); },
  async open(chatId) {
    const { h } = await this.mods(); await this.ctx().getCharacters();
    const id = this.ctx().characters.findIndex((card) => card.name === 'BS育幼实测'); if (id < 0) throw Error('no card');
    await this.ctx().selectCharacterById(id);
    for (let i = 0; i < 100 && (!h.getHostChatId(this.ctx()) || h.isPlaceholderHostChatId(this.ctx())); i++) await this.wait(100);
    if (chatId && this.ctx().getCurrentChatId() !== chatId) { await this.ctx().openCharacterChat(chatId); for (let i = 0; i < 100 && this.ctx().getCurrentChatId() !== chatId; i++) await this.wait(100); }
    await this.state(); return this.ctx().getCurrentChatId();
  },
  prompts() { return Object.entries(this.ctx().extensionPrompts || {}).filter(([key]) => /biotracker/i.test(key)).map(([, item]) => String(item?.value || '')).join('\\n'); },
}; true`;
async function boot(chatId = null) {
  for (let i = 0; i < 900; i++) { try { if (await evaluate("!!document.querySelector('#bs-biotracker-menu-item') && !!globalThis.SillyTavern?.getContext")) break; } catch {} await sleep(100); }
  await evaluate(PRELUDE);
  for (let i = 0; i < 300; i++) { try { if (await evaluate("(async()=>(await import('/script.js')).settingsReady !== false)()")) break; } catch {} await sleep(100); }
  return chatId ? run((id) => __p.open(id), chatId) : null;
}
async function reload(chatId) { await sleep(2500); await rpc('Runtime.evaluate', { expression: 'setTimeout(() => location.reload(), 0); true' }); await sleep(1500); await boot(chatId); }

/** 新开一个测试聊天并放进角色 */
async function newChat(characters, sires = {}, minutesPassed = 0) {
  return run(async (people, fathers, now) => {
    await __p.open(null);
    await __p.ctx().executeSlashCommandsWithOptions('/newchat'); await __p.wait(1500);
    const { s } = await __p.mods(), chat = await __p.state(), ctx = __p.ctx();
    for (const item of people) chat.characters[item.name] = item;
    for (const [name, sire] of Object.entries(fathers)) chat.sires[name] = sire;
    chat.minutesPassed = now;
    s.recordChatStateSnapshot(ctx, chat, { reason: 'test' }); await s.saveSettingsNow(ctx);
    return ctx.getCurrentChatId();
  }, characters, sires, minutesPassed);
}
const openPage = (name, kind = 'female', tab = 'overview') => run(async (who, side, page) => {
  const modal = document.querySelector('#bs-biotracker-modal');
  if (!modal || !(modal.getBoundingClientRect().width > 0)) document.querySelector('#bs-biotracker-menu-item').click();
  await __p.wait(300);
  document.querySelector('[data-nav-view="track-list"]').click(); document.querySelector(`#bs-bt-track-kind-tabs [data-track-kind="${side}"]`).click(); await __p.wait(200);
  [...document.querySelectorAll('.bs-bt-track-character-button')].filter((b) => b.checkVisibility()).find((b) => b.textContent.includes(who)).click();
  if (side === 'female') document.querySelector(`[data-track-tab="${page}"]`).click();
  await __p.wait(200);
}, name, kind, tab);
/** 文字或原生回包走正式解析再套用 */
const send = (mode, calls) => run(async (kind, list) => {
  const { a, n, t, k, s } = await __p.mods(), ctx = __p.ctx();
  const parsed = kind === 'text' ? a.extractJson('```json\n' + JSON.stringify({ tool_calls: list }) + '\n```')
    : n.readNativeToolCalls({ choices: [{ message: { tool_calls: list.map((c, i) => ({ id: 'c' + i, type: 'function', function: { name: c.name, arguments: JSON.stringify(c.arguments) } })) } }] });
  const { logs, chatState } = t.applyToolCallsResult(ctx, { tool_calls: parsed.tool_calls.map(k.normalizeTrackerCall) }, `test:${Math.random()}`);
  s.recordChatStateSnapshot(ctx, chatState, { reason: 'test' }); await s.saveSettingsNow(ctx);
  return logs.map((log) => [log.applied, log.message]);
}, mode, calls);
const summary = () => run(async () => {
  const chat = await __p.state(), children = {};
  for (const [name, item] of Object.entries(chat.characters)) for (const c of item.profile.children || []) children[c.id] = { owner: name, name: c.name, ...c.pouchCare };
  return { minutes: chat.minutesPassed, children, eggs: Object.values(chat.characters).flatMap((item) => (item.profile.hatchingEggs || []).map((x) => ({ id: x.id, care: x.care }))) };
});

try {
  let ready = false;
  for (let i = 0; i < 1200 && !ready; i++) { if (server.exitCode !== null) throw Error('Host exited'); try { ready = (await fetch(`http://127.0.0.1:${port}/`)).ok; } catch {} if (!ready) await sleep(100); }
  const browserProfile = join(artifacts, 'browser');
  chrome = spawn(process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe', ['--headless=new', '--remote-debugging-port=0', '--user-data-dir=' + browserProfile, '--no-first-run', '--disable-background-networking', 'about:blank'], { windowsHide: true, stdio: 'ignore' });
  let debug; for (let i = 0; i < 100 && !debug; i++) { try { debug = readFileSync(join(browserProfile, 'DevToolsActivePort'), 'utf8').split('\n')[0]; } catch { await sleep(100); } }
  const targets = await (await fetch(`http://127.0.0.1:${debug}/json/list`)).json();
  ws = new WebSocket(targets.find((t) => t.type === 'page').webSocketDebuggerUrl);
  await new Promise((ok, fail) => { ws.addEventListener('open', ok, { once: true }); ws.addEventListener('error', fail, { once: true }); });
  ws.addEventListener('message', (event) => { const m = JSON.parse(event.data);
    if (pending.has(m.id)) { const task = pending.get(m.id); pending.delete(m.id); m.error ? task.reject(Error(JSON.stringify(m.error))) : task.done(m.result); }
    else if (m.method === 'Runtime.exceptionThrown') exceptions.push(m.params.exceptionDetails?.exception?.description || m.params.exceptionDetails?.text);
    else if (m.method === 'Page.javascriptDialogOpening') rpc('Page.handleJavaScriptDialog', { accept: true }).catch(() => {}); });
  await rpc('Runtime.enable'); await rpc('Page.enable');
  await rpc('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
  await rpc('Page.navigate', { url: `http://127.0.0.1:${port}/` }); await sleep(1500); await boot();
  await run(async () => {
    const card = { spec: 'chara_card_v2', spec_version: '2.0', data: { name: 'BS育幼实测', description: '育幼实测用临时旁白。', personality: '', scenario: '', first_mes: '故事开始。', mes_example: '', creator_notes: '', system_prompt: '', post_history_instructions: '', alternate_greetings: [], tags: [], creator: 'test', character_version: '1', extensions: {} } };
    const form = new FormData(); form.set('file_type', 'json'); form.set('avatar', new File([JSON.stringify(card)], 'egg.json', { type: 'application/json' }));
    const headers = { ...__p.ctx().getRequestHeaders() }; delete headers['Content-Type'];
    if (!(await fetch('/api/characters/import', { method: 'POST', headers, body: form })).ok) throw Error('import failed');
  });

  const phone = process.argv.includes('--phone'), tag = phone ? '手机' : '桌面';
  if (phone) await rpc('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  const page = { female: '#bs-bt-track-content ', sire: '#bs-bt-track-sire-content ' };
  let side = 'female';
  const open = async (name, kind = 'female', tab = 'overview') => { side = kind; await openPage(name, kind, tab); };
  const watch = () => run(() => { window.__toasts = []; for (const kind of ['info', 'success', 'warning', 'error']) { const old = toastr[kind].__old || toastr[kind]; toastr[kind] = (...a) => { window.__toasts.push([kind, String(a[0])]); return old.apply(toastr, a); }; toastr[kind].__old = old; } });
  const toasts = () => run(() => window.__toasts.splice(0));
  /** 真的用滑鼠点；先确认那一点没有被别的东西盖住 */
  const tap = async (selector) => { const at = await run(async (sel) => { toastr.remove(); document.getElementById('toast-container')?.remove(); const node = document.querySelector(sel); if (!node) return { error: 'missing' }; node.scrollIntoView({ block: 'center' }); await __p.wait(80); const r = node.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2, top = document.elementFromPoint(x, y); return { x, y, hit: node === top || node.contains(top), what: top?.className }; }, page[side] + selector);
    if (at.error || !at.hit) throw Error(`点不到 ${selector} ${JSON.stringify(at)}`);
    for (const type of ['mousePressed', 'mouseReleased']) await rpc('Input.dispatchMouseEvent', { type, x: at.x, y: at.y, button: 'left', clickCount: 1 }); await sleep(350); };
  const pick = (selector, value) => run(async (sel, val) => { const node = document.querySelector(sel + ' select'); node.value = val; if (node.value !== val) throw Error(`no option ${val}`); node.dispatchEvent(new Event('change', { bubbles: true })); await __p.wait(80); }, page[side] + selector, value);
  const child = (id) => `[data-pouch-child="${id}"]`;
  const give = async (id, name) => { await pick(child(id), name); await tap(`${child(id)} [data-pouch-move]`); };
  const look = () => run((sel) => { const root = document.querySelector(sel.trim()), box = root.querySelector('.bs-bt-pouch'), edge = root.getBoundingClientRect().left + root.clientWidth; if (!box) return null;
    return { title: box.querySelector('.bs-bt-track-section-title').textContent.trim(), open: box.open, text: box.innerText, rows: [...box.querySelectorAll('[data-pouch-child]')].map((li) => ({ id: li.dataset.pouchChild, text: li.innerText, options: [...li.querySelectorAll('option')].map((o) => o.value).filter(Boolean), picked: li.querySelector('select')?.value ?? null, back: Boolean(li.querySelector('[data-pouch-return]')) })),
      sideways: [root, ...box.querySelectorAll('*')].filter((n) => n.checkVisibility?.() && n.getBoundingClientRect().right > edge + 2).map((n) => [n.className, Math.round(n.getBoundingClientRect().right - edge)]),
      small: [...box.querySelectorAll('button, select')].filter((n) => n.checkVisibility() && (n.getBoundingClientRect().height < 28 || n.scrollWidth - n.clientWidth > 1)).map((n) => [n.textContent.trim().slice(0, 12), Math.round(n.getBoundingClientRect().height)]) }; }, page[side]);
  const round = async (calls) => { reply = calls; const sent = traffic.length;
    await run(async () => { const ctx = __p.ctx(); ctx.chat.push({ name: 'BS育幼实测', is_user: false, is_system: false, send_date: new Date().toISOString(), mes: `风吹过屋檐。${Math.random()}`, extra: {} }); await ctx.saveChat(); (await __p.settings()).autoTrackEnabled = true; });
    for (let i = 0; i < 150 && traffic.length === sent; i++) await sleep(200); await sleep(2500); await run(async () => { (await __p.settings()).autoTrackEnabled = false; }); return traffic.length - sent; };
  const baby = (i, race) => fetus(i, { race, fatherRace: race, fathers: '岳', embryoType: '胎生', gender: i % 2 ? '女' : '男' });
  const cast = () => [carrier('霜', 280, [baby(1, '袋兽族'), baby(2, '袋兽族')], { race: '袋兽族' }), carrier('凛', 280, [baby(1, '人类')], { race: '人类' }), person('悠', { race: '史萊姆', age: 5 }, { hatchingEggs: [egg('e', { hatchDays: 400, incubatedDays: 5, care: { site: 'pouch', holder: '霜' } })] })];
  const sires = () => ({ 岳: { name: '岳', race: '袋兽族', isHere: true, age: 28 } });

  const chatA = await newChat(cast(), sires()); await watch();
  let logs = await send('text', ['霜', '凛'].map((female) => ({ name: 'bsChildbirth', arguments: { female, mode: 'surgical' } })));
  check(logs.every(([ok]) => ok), `${tag}：剖宫产生下三名`, logs);
  let now = await summary();
  const [a, b] = Object.keys(now.children).filter((id) => now.children[id].owner === '霜'), human = Object.keys(now.children).find((id) => now.children[id].owner === '凛');
  check(now.children[a].holder === '霜' && now.children[a].days === 168 && now.children[human].holder === null && now.children[human].days === 56, `${tag}：有袋的生母自动入袋，没有袋的等托付`, now.children);

  await open('霜'); let ui = await look();
  check(/幼体 2 名、待孵蛋 1 枚/.test(ui.title) && !ui.open, `${tag}：概览平时只留一行摘要`, ui);
  await tap('.bs-bt-pouch summary'); ui = await look();
  check(ui.open && ui.rows.length === 2 && ui.rows.every((row) => row.options.join() === '悠,岳' && !row.back && /168 天/.test(row.text)), `${tag}：展开后逐名列出，只能选别的有袋者`, ui.rows);
  check(!ui.sideways.length && !ui.small.length, `${tag}：没有超出右缘，按钮文字没有被切`, { sideways: ui.sideways, small: ui.small });
  await shot(`pouch-${phone ? 'phone' : 'desktop'}-overview.png`);
  await toasts(); await tap(`${child(a)} [data-pouch-move]`);
  check((await toasts()).some(([kind, text]) => kind === 'warning' && /先选择/.test(text)) && (await summary()).children[a].holder === '霜', `${tag}：没选人不会动`);

  await pick(child(a), '悠'); check(await round([{ name: 'bsPassedTime', arguments: { day: 10 } }]) > 0, `${tag}：自动追踪推进 10 天`); ui = await look();
  check(ui.open && ui.rows[0].picked === '悠' && /第 10 天/.test(ui.rows[0].text), `${tag}：刷新后仍展开，选好的接手者还在`, ui.rows);
  await tap(`${child(a)} [data-pouch-move]`); now = await summary(); ui = await look();
  check(now.children[a].holder === '悠' && now.children[a].caregivers.some((row) => row.name === '霜' && row.minutes === 10 * DAY) && now.children[b].holder === '霜' && now.eggs[0].care.holder === '霜' && /幼体 1 名、待孵蛋 1 枚/.test(ui.title), `${tag}：只移交一名，另一名与蛋不动`, now);
  await open('悠'); await tap('.bs-bt-pouch summary'); ui = await look();
  check(ui.rows.length === 1 && ui.rows[0].back && /代育/.test(ui.rows[0].text) && /生母：霜/.test(ui.rows[0].text) && /158 天后/.test(ui.rows[0].text) && /霜/.test(ui.rows[0].text), `${tag}：接手者的概览写出代育、生母、剩余与已照护`, ui.rows);

  await open('霜'); await pick(child(b), '岳'); await open('悠'); await open('霜'); ui = await look();
  check(ui.rows[0].picked === '', `${tag}：换角色不带草稿`, ui.rows); await give(b, '岳');
  await open('岳', 'sire'); ui = await look(); check(/幼体 1 名/.test(ui?.title || ''), `${tag}：精方页也有袋内一览`, ui);
  await tap('.bs-bt-pouch summary'); await shot(`pouch-${phone ? 'phone' : 'desktop'}-sire.png`); ui = await look(); check(!ui.sideways.length && !ui.small.length, `${tag}：精方页没有超出右缘`, ui);
  await tap(`${child(b)} [data-pouch-return]`); check((await summary()).children[b].holder === '霜' && /空/.test((await look()).title), `${tag}：精方页交还生母`);
  await open('悠'); await tap(`${child(a)} [data-pouch-return]`); check((await summary()).children[a].holder === '霜', `${tag}：概览交还生母`);
  await open('霜'); await pick('.bs-bt-pouch-all', '悠'); await tap('.bs-bt-pouch-all [data-pouch-move]'); now = await summary(); ui = await look();
  check(now.children[a].holder === '悠' && now.children[b].holder === '悠' && now.eggs[0].care.holder === '霜' && /· 待孵蛋 1 枚/.test(ui.title), `${tag}：全部移交只移幼体，蛋留在原处`, { now, ui });
  await tap('[data-pouch-eggs]'); check(await run(() => /悠/.test(document.querySelector('#bs-bt-track-title, .bs-bt-track-name')?.textContent || document.querySelector('#bs-bt-track-content').closest('.bs-bt-view, section, div').textContent) && Boolean(document.querySelector('#bs-bt-track-content .bs-bt-hatching-eggs')?.checkVisibility())), `${tag}：查看待孵蛋跳到蛋主的经历页`);

  await open('凛', 'female', 'experience'); ui = await look(); check(ui.rows.length === 1 && /不在袋里/.test(ui.rows[0].text) && ui.rows[0].options.join() === '霜,悠,岳' && !ui.sideways.length, `${tag}：没有袋的生母从经历页托付`, ui);
  await run(() => document.querySelector('#bs-bt-track-content .bs-bt-pouch').scrollIntoView({ block: 'center' })); await shot(`pouch-${phone ? 'phone' : 'desktop'}-entrust.png`);
  await give(human, '岳'); now = await summary(); ui = await look();
  check(now.children[human].holder === '岳' && now.children[human].bornMinute === 0 && !now.children[human].caregivers.length && /由岳育幼/.test(ui.text) && ui.rows[0].picked === null, `${tag}：首次托付，之前的天数不计`, { child: now.children[human], ui });

  await open('霜');
  const warned = await run(async () => { document.querySelector('#bs-bt-track-content [data-character-full-state]').click(); await __p.wait(300);
    const button = [...document.querySelectorAll('#bs-biotracker-modal button')].find((b) => b.checkVisibility() && b.textContent.includes('注销当前角色')); button?.click(); await __p.wait(300); const box = document.getElementById('bs-bt-full-state-confirm'); return { shown: box.checkVisibility(), text: document.getElementById('bs-bt-full-state-confirm-text').textContent }; });
  check(warned.shown && /注销角色 霜 吗？名下的 2 个孩子会一并删除，包括正由别人育幼的 2 名/.test(warned.text) && Object.keys((await summary()).children).length === 3, `${tag}：注销确认列出会一并删除的孩子，没确认不会删`, warned);
  await shot(`pouch-${phone ? 'phone' : 'desktop'}-unregister.png`);

  const chatB = await newChat([person('霜', { race: '袋兽族' })], sires()); await watch(); await open('霜'); ui = await look();
  check(chatB !== chatA && /空/.test(ui.title) && !ui.rows.length, `${tag}：换聊天不带别人的幼体`, ui);
  await reload(chatA); await watch(); if (phone) await rpc('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  now = await summary(); check(now.children[a].holder === '悠' && now.children[human].holder === '岳', `${tag}：重载网页后照护者不变`, now.children);
  logs = await send('native', [{ name: 'bsTransferEgg', arguments: { childIds: [a], destination: { type: 'pouch', name: '霜' } } }, { name: 'bsPassedTime', arguments: { day: 158 } }]); now = await summary();
  check(logs.every(([ok]) => ok) && [a, b].every((id) => now.children[id].endedAt === 168 * DAY && now.children[id].end === 'weaned') && now.children[human].endedAt === 56 * DAY, `${tag}：原生移交后快转，各自在自己的期限离袋`, { logs, now });
  await open('悠'); check(/空/.test((await look()).title), `${tag}：到期后袋子空了`);
  await open('凛', 'female', 'experience'); check(await look() === null, `${tag}：离袋后经历页不再给托付`);
  check(!exceptions.filter((item) => /biotracker/i.test(item)).length, '扩充没有未捕捉的例外', exceptions);
} catch (error) {
  check(false, '脚本中断', error.stack);
} finally {
  writeFileSync(join(artifacts, 'results.json'), JSON.stringify({ results, exceptions }, null, 1));
  writeFileSync(join(artifacts, 'server.log'), serverLog);
  const failed = results.filter((item) => !item.ok).length;
  console.log(JSON.stringify({ passed: results.length - failed, failed, requests: traffic.length, artifacts }));
  try { ws?.close(); } catch {} chrome?.kill(); server.kill(); relay.close();
  setTimeout(() => process.exit(), 500);
}
