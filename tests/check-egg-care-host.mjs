// 1.8.2 孵蛋照护的真实宿主检查：隔离的 SillyTavern 资料目录与测试聊天，不读写正式聊天。
//   node tests/check-egg-care-host.mjs D:/SillyTavern                      只做画面、文字与原生回包、存读档、切聊天，不发模型请求
//   （加 --dry-relay 只查转送接不接得通，回固定空结果，不代表模型通过；--api-only 略过不计费的操作重播）
//   node tests/check-egg-care-host.mjs D:/SillyTavern --allow-paid-api     另外按「立即分析当前对话」真的叫模型（文字与原生各一轮，会计费）
// 金钥只从正式宿主设定读进本机转送程序的记忆体；测试资料目录里的 apiKey 是假的，纪录也不含金钥。
import { spawn } from 'node:child_process';
import { createServer as createHttp } from 'node:http';
import { createServer } from 'node:net';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, symlinkSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as sleep } from 'node:timers/promises';
import { DAY, carrier, egg, fetus, member, person } from './helpers_182.mjs';
import { getOrganOfFetus } from '../scripts/nourishment.js';

const hostRoot = resolve(process.argv[2] || '');
const paid = process.argv.includes('--allow-paid-api');
/** 只查转送与按钮接得通，回固定的空结果；不算模型通过 */
const dry = process.argv.includes('--dry-relay');
const only = process.argv.find((item) => item.startsWith('--formats='))?.slice(10).split(',') || ['formatted', 'tools'];
const repoRoot = fileURLToPath(new URL('../', import.meta.url));
const artifacts = mkdtempSync(join(tmpdir(), 'biotracker-egg-host-'));
const dataRoot = join(artifacts, 'data');
const extension = 'st_bs_biotracker_egg_test';
const base = `/scripts/extensions/third-party/${extension}`;
const freePort = async () => { const s = createServer(); await new Promise((ok) => s.listen(0, '127.0.0.1', ok)); const { port } = s.address(); await new Promise((ok) => s.close(ok)); return port; };
const results = [], traffic = [];
const check = (ok, label, detail = '') => { results.push({ ok: Boolean(ok), label, ...(detail !== '' ? { detail } : {}) }); console.log(ok ? 'ok' : 'NOT OK', label, ok || detail === '' ? '' : JSON.stringify(detail)); if (!ok) process.exitCode = 1; };

// ---- 转送：测试宿主只认得这个本机网址，真正的金钥在这里才加上 ----
let relay = null, relayPort = 0, api = null;
if (paid || dry) {
  const real = JSON.parse(readFileSync(join(hostRoot, 'data/default-user/settings.json'), 'utf8')).extension_settings?.bs_biotracker;
  if (!real?.apiUrl || !real?.apiKey) throw Error('宿主没有设好追踪 API');
  api = real;
  relay = createHttp(async (request, response) => {
    const chunks = []; for await (const chunk of request) chunks.push(chunk);
    const body = Buffer.concat(chunks), entry = { path: request.url, at: new Date().toISOString() };
    if (request.method !== 'POST') { response.writeHead(204); response.end(); return; } // 浏览器预检不算模型请求
    traffic.push(entry);
    if (dry) { Object.assign(entry, { status: 200, dry: true }); response.writeHead(200, { 'Content-Type': 'application/json' }); response.end(JSON.stringify({ choices: [{ message: { content: '{"tool_calls":[],"character_checks":[]}' } }] })); return; }
    try {
      const upstream = await fetch(api.apiUrl.replace(/\/+$/, '') + request.url, { method: request.method, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${api.apiKey}` }, ...(body.length ? { body } : {}) });
      const text = await upstream.text();
      const sent = body.length ? JSON.parse(body) : {};
      Object.assign(entry, { status: upstream.status, model: sent.model, nativeTools: Array.isArray(sent.tools) ? sent.tools.length : 0, request: sent.messages, reply: text.replaceAll(api.apiKey, '***') });
      response.writeHead(upstream.status, { 'Content-Type': upstream.headers.get('content-type') || 'application/json' }); response.end(text);
    } catch (error) { entry.error = error.message; response.writeHead(502); response.end('{"error":{"message":"relay failed"}}'); }
  });
  relayPort = await freePort(); await new Promise((ok) => relay.listen(relayPort, '127.0.0.1', ok));
}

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
  ...(paid || dry ? { apiUrl: `http://127.0.0.1:${relayPort}`, apiKey: 'relay-dummy-key', apiFormat: api.apiFormat, model: api.model, reasoningEffort: api.reasoningEffort, temperatureMode: api.temperatureMode, temperature: api.temperature, apiTimeoutMs: api.apiTimeoutMs, replyFormat: 'formatted' } : {}) };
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
    const id = this.ctx().characters.findIndex((card) => card.name === 'BS孵蛋实测'); if (id < 0) throw Error('no card');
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
const openEggs = (name) => run(async (who) => {
  const modal = document.querySelector('#bs-biotracker-modal');
  if (!modal || !(modal.getBoundingClientRect().width > 0)) document.querySelector('#bs-biotracker-menu-item').click();
  await __p.wait(300);
  document.querySelector('[data-nav-view="track-list"]').click(); document.querySelector('#bs-bt-track-kind-tabs [data-track-kind="female"]').click(); await __p.wait(200);
  [...document.querySelectorAll('.bs-bt-track-character-button')].find((b) => b.querySelector('.bs-bt-track-character-name').textContent === who).click();
  document.querySelector('[data-track-tab="experience"]').click(); await __p.wait(200);
  return document.querySelectorAll('#bs-bt-track-content [data-egg-manage]').length;
}, name);
const useUi = (eggId, kind, values) => run(async (id, action, fields) => {
  const drawer = document.querySelector(`#bs-bt-track-content [data-egg-manage="${id}"]`); if (!drawer) throw Error('no drawer ' + id); drawer.open = true;
  for (const [key, value] of Object.entries(fields)) { const node = drawer.querySelector(`[data-egg-${key}]`); if (node.type === 'checkbox') node.checked = value; else node.value = value; node.dispatchEvent(new Event('change', { bubbles: true })); if (node.value !== value && node.type !== 'checkbox') throw Error(`no option ${key}=${value}`); }
  drawer.querySelector(`[data-egg-${action}-apply]`).click(); await __p.wait(300);
}, eggId, kind, values);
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
  const { t, e } = await __p.mods(), chat = await __p.state();
  const eggs = {}; const children = {};
  for (const [name, item] of Object.entries(chat.characters)) {
    for (const x of item.profile.hatchingEggs || []) eggs[x.id] = { owner: name, care: e.getEggCare(x), place: t.getEggLocation(chat, name, x), heat: x.heat || null, days: Math.round(e.getEggIncubatedDays(x, chat.minutesPassed) * 1000) / 1000, care_rows: x.incubation?.caregivers || [], secrecy: x.secrecy || null, laid: x.laidAtMinute };
    if (item.profile.children?.length) children[name] = item.profile.children.map((c) => ({ fathers: c.fathers, gender: c.gender, incubation: c.incubation || null }));
  }
  return { minutes: chat.minutesPassed, eggs, children, nests: chat.nests || [], env: Object.fromEntries([...Object.keys(chat.characters), ...Object.keys(chat.sires)].map((name) => [name, t.getEnvHeatInfo(chat, name).envHeat])),
    outfit: Object.fromEntries(Object.entries(chat.characters).map(([name, item]) => [name, t.describeOutfitClimate(chat, name).thermal.effectiveWarmth])), log: (chat.lastOperationLogs || []).map((x) => ({ name: x.name, applied: x.applied, message: x.message, arguments: x.arguments })) };
});
const eggsOf = (state, owner) => Object.entries(state.eggs).filter(([, item]) => item.owner === owner);

function mother(name, race, over = {}) {
  const item = carrier(name, 275, [fetus(1, { race, fatherRace: race, fathers: '岳', fatherClues: ['岳'], embryoType: '卵生', gender: '女', health: 80 })], { race });
  Object.assign(getOrganOfFetus(item.profile.pregnant, item.profile.pregnant.fetuses[0]), { reserve: 0.9, integrity: 1 });
  // 1.8.2 起派孵只看认定与受孕当时的线索（fatherClues）：她只跟岳亲密过
  item.profile.intimacy = { 岳: { count: 1, effective: 1, lastMinutes: 0, lastInsertMinutes: 0 } };
  return Object.assign(item, over);
}
const yue = { 岳: { name: '岳', race: '企鹅族', isHere: true, age: 28 } };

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
    const card = { spec: 'chara_card_v2', spec_version: '2.0', data: { name: 'BS孵蛋实测', description: '孵蛋实测用临时旁白。', personality: '', scenario: '', first_mes: '故事开始。', mes_example: '', creator_notes: '', system_prompt: '', post_history_instructions: '', alternate_greetings: [], tags: [], creator: 'test', character_version: '1', extensions: {} } };
    const form = new FormData(); form.set('file_type', 'json'); form.set('avatar', new File([JSON.stringify(card)], 'egg.json', { type: 'application/json' }));
    const headers = { ...__p.ctx().getRequestHeaders() }; delete headers['Content-Type'];
    if (!(await fetch('/api/characters/import', { method: 'POST', headers, body: form })).ok) throw Error('import failed');
  });

  // ---- 一、同一段操作：画面、文字、原生各做一次 ----
  const finals = {};
  const apiOnly = process.argv.includes('--api-only');
  for (const mode of apiOnly ? [] : ['ui', 'text', 'native']) {
    const chatId = await newChat([mother('霜', '企鹅族'), person('澄', { pouch: true })], yue);
    const tools = (...calls) => send(mode === 'native' ? 'native' : 'text', calls);
    const tool = (name, args) => ({ name, arguments: args });
    await tools(tool('bsChildbirth', { female: '霜', mode: 'surgical' }));
    let state = await summary();
    const [[id, first]] = eggsOf(state, '霜');
    check(first.care.site === 'brood' && first.care.holder === '岳' && !state.nests.length && !first.care_rows.length, `${mode}：产下企鹅蛋，精方岳自动抱孵，没有多出巢`, first);
    const act = async (kind, values, call) => { if (mode === 'ui') { if (!(await openEggs('霜'))) throw Error('没有蛋卡'); await useUi(id, kind, values); } else { const [[applied, message]] = await tools(call); if (!applied) throw Error(message); } };
    await tools(tool('bsPassedTime', { minute: 20 * DAY }));
    await act('care', { 'care-site': 'brood', 'care-holder': '霜', 'care-heat': 'season' }, tool('bsIncubateEgg', { eggIds: [id], site: 'brood', holder: '霜' }));
    state = await summary();
    check(state.eggs[id].care.site === 'brood' && state.eggs[id].care.holder === null && state.eggs[id].care_rows[0]?.broodMinutes === 20 * DAY, `${mode}：第 20 日霜接手抱孵，岳记 20 日`, state.eggs[id]);
    if (mode === 'ui') { await run(() => document.querySelector('#bs-bt-track-content [data-egg-manage]').closest('li').scrollIntoView({ block: 'start' })); await shot('ui-care.png'); }
    await tools(tool('bsPassedTime', { minute: 5 * DAY }));
    await reload(chatId); state = await summary();
    check(state.eggs[id]?.days === 25, `${mode}：重新整理后还在第 25 日`, state.eggs[id]);
    await act('care', { 'care-site': 'environment', 'care-holder': '', 'care-heat': 'season' }, tool('bsIncubateEgg', { eggIds: [id], site: 'environment' }));
    state = await summary(); check(state.eggs[id].care.site === 'environment' && state.eggs[id].place.type === 'none', `${mode}：放下后是原地环境孵`, state.eggs[id]);
    await act('transfer', { 'transfer-dest': 'carried:澄' }, tool('bsTransferEgg', { eggIds: [id], destination: { type: 'carried', name: '澄' } }));
    state = await summary(); check(state.eggs[id].care.site === 'environment' && state.eggs[id].place.type === 'carried', `${mode}：只是带着，不算孵`, state.eggs[id].place);
    await act('transfer', { 'transfer-dest': 'new_nest', 'new-nest-name': '温泉石洞' }, tool('bsTransferEgg', { eggIds: [id], destination: '温泉石洞' }));
    if (mode === 'ui') { await openEggs('霜'); await run(async () => { document.querySelector('#bs-bt-track-content [data-nest-device="hot"]').click(); await __p.wait(300); }); } else await tools(tool('bsIncubateEgg', { eggIds: [id], nestHeat: 'hot' }));
    state = await summary(); check(state.nests.length === 1 && state.nests[0].device?.on && state.nests[0].device.heat === 'hot' && state.eggs[id].place.name === '温泉石洞', `${mode}：移进新巢并开设备`, state.nests);
    await tools(tool('bsPassedTime', { minute: 5 * DAY }));
    await act('care', { 'care-site': 'pouch', 'care-holder': '澄', 'care-heat': 'season' }, tool('bsIncubateEgg', { eggIds: [id], site: 'pouch', holder: '澄' }));
    await tools(tool('bsUpdateCharacterStatus', { female: '澄', options: { envHeat: 'cool' } }), tool('bsPassedTime', { minute: 10 * DAY - 1 }));
    state = await summary(); check(eggsOf(state, '霜').length === 1, `${mode}：袋孵两倍速，满 10 日前一分钟还没破壳`);
    await tools(tool('bsPassedTime', { minute: 1 }));
    const notice = await run(async () => (await __p.state()).characters.霜.profile.notify?.secondly || '');
    state = await summary();
    finals[mode] = JSON.stringify([state.children, state.nests.map(({ name, device }) => [name, device]), state.minutes]);
    const [child] = state.children.霜 || [];
    check(child?.fathers === '岳' && child.incubation?.hatchedBy === '澄' && child.incubation.caregivers.map((row) => [row.name, row.broodDays, row.pouchDays].join()).join('|') === '岳,20,0|霜,5,0|澄,0,10' && !eggsOf(state, '霜').length, `${mode}：准时破壳，亲缘与照护摘要正确`, child);
    check(/壳|孵/.test(notice), `${mode}：破壳通知`, notice);
    await reload(chatId); check(JSON.stringify((await summary()).children) === JSON.stringify(state.children), `${mode}：重新整理后孩子不重复、不遗失`);
  }
  if (!apiOnly) check(finals.ui === finals.text && finals.text === finals.native, '三种入口最后的孩子、巢与时间完全相同', finals);

  // ---- 二、知情遮蔽、手机、切聊天 ----
  const secretChat = await newChat([person('玄', { race: '龟族' }, { hatchingEggs: [egg('玄蛋', { hatchDays: 101, sexRoll: 50, members: [member(1, { sexRoll: 50 })] })] }), person('澄', { pouch: true })], yue);
  await send('text', [{ name: 'bsTransferEgg', arguments: { eggIds: ['玄蛋'], destination: '冰窖', actor: '澄', secret: true } }]);
  const views = await run(async () => { const { k, s } = await __p.mods(), ctx = __p.ctx(), settings = s.getSettings(ctx), out = {}; for (const mode of ['gm', 'character']) { settings.narrativePerspective = mode; out[mode] = k.buildMainFlowPrompt(ctx, settings) + k.buildMainFlowCuePrompt(ctx, settings); } settings.narrativePerspective = 'gm'; return out; });
  check(/还不知道/.test(views.gm) && !/冰窖|暗中|还不知道/.test(views.character), '秘密移蛋：全知视角写得出，角色视角没有去向');
  await send('text', [{ name: 'bsWriteDiary', arguments: { female: '澄', time: '当夜', content: '我把玄的蛋藏进了冰窖。' } }]);
  const diaryView = await run(async () => { const { k, s } = await __p.mods(), ctx = __p.ctx(), settings = { ...s.getSettings(ctx), narrativePerspective: 'character' }; return k.buildMainFlowPrompt(ctx, settings) + k.buildMainFlowCuePrompt(ctx, settings); });
  check(diaryView.includes('我把玄的蛋藏进了冰窖。') && !/冰窖|暗中|还不知道/.test(diaryView.replaceAll('我把玄的蛋藏进了冰窖。', '')) && /diary 皆为该角色私有/.test(diaryView), '秘密移蛋：角色视角只有知情者自己的日记提到，并标明他人不得知情', { has: diaryView.includes('我把玄的蛋藏进了冰窖。'), around: diaryView.match(/.{0,120}(?:冰窖|暗中|还不知道).{0,60}/g), label: diaryView.match(/.{0,80}diary.{0,120}/g) });
  check(!/sexRoll|thermalSex|childRecord/.test(views.gm + views.character), '提示词没有感温抽样值');
  await rpc('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  check(await openEggs('玄') === 1, '手机宽度开得到蛋卡'); await run(() => document.querySelector('#bs-bt-track-content [data-egg-manage]').closest('li').scrollIntoView({ block: 'start' })); await shot('phone.png');
  check(await run(() => document.querySelector('#bs-bt-track-content').scrollWidth <= document.querySelector('#bs-bt-track-content').clientWidth + 1), '手机宽度没有横向溢出');
  await rpc('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
  await newChat([person('空', {})]);
  check(!Object.keys((await summary()).eggs).length, '换聊天后没有上一个聊天的蛋');
  await run((id) => __p.open(id), secretChat);
  check((await summary()).eggs.玄蛋?.place.name === '冰窖', '切回来位置还在');

  // ---- 三、真的叫模型 ----
  if (paid || dry) for (const format of only) {
    const robe = person('澄', { pouch: true });
    await newChat([mother('霜', '企鹅族'), robe, person('玄', { race: '龟族' }, { hatchingEggs: [egg('egg-xuan-1', { hatchDays: 101, sexRoll: 50, members: [member(1, { sexRoll: 50 })] })] })], yue);
    const chatId = await run(async (value) => { const node = document.getElementById('bs-bt-reply-format'); node.value = value; node.dispatchEvent(new Event('change', { bubbles: true })); (await __p.settings()).replyFormat = value; await __p.wait(300); return __p.ctx().getCurrentChatId(); }, format);
    const turn = async (label, text, judge) => {
      const before = await summary(), sent = traffic.length;
      await run(async (story) => { const ctx = __p.ctx(); ctx.chat.push({ name: 'BS孵蛋实测', is_user: false, is_system: false, send_date: new Date().toISOString(), mes: story, extra: {} }); await ctx.saveChat();
        const button = document.getElementById('bs-bt-run'); button.click(); await __p.wait(500); for (let i = 0; i < 2200 && button.disabled; i++) await __p.wait(100); await __p.wait(500); }, text);
      const after = await summary(), calls = traffic.slice(sent);
      // 连线中途断掉、扩充自己重试成功的，功能照判，另外标明；最后一次一定要 200
      const ok = calls.length > 0 && calls.at(-1).status === 200 && judge(after, before);
      const retried = calls.filter((item) => item.status !== 200).length;
      check(ok, `模型 ${format}：${label}${retried ? `（断线 ${retried} 次后重试）` : ''}`, { http: calls.map((item) => item.status ?? item.error), tools: after.log.map((x) => [x.name, x.applied, x.arguments, x.applied ? undefined : x.message]) });
      results.at(-1).log = after.log; results.at(-1).requests = calls.length;
      return after;
    };
    const shuang = (state) => eggsOf(state, '霜')[0]?.[1];
    await turn('剖腹取蛋后由精方抱孵', '产房里，医师替临产的霜做了剖腹手术，从她腹中取出一枚完好的蛋，缝合了伤口。她腹中已经空了。岳一直守在手术台边，澄和玄在门外等着。前后不过一个小时。', (state) => shuang(state)?.care.holder === '岳' && shuang(state).care.site === 'brood');
    await turn('换霜抱孵', '三天过去了，这三天里岳一直把霜生下的那枚蛋贴在腹下孵着。到了第三天晚上，霜说：「换我来。」她从岳那里接过蛋，趴下来，把蛋捂在自己肚皮底下亲自孵。', (state, before) => shuang(state)?.care.site === 'brood' && shuang(state).care.holder === null && Math.abs(state.minutes - before.minutes - 3 * DAY) <= DAY);
    await turn('原地放下', '半天后霜累坏了。她把蛋轻轻放在原地的软垫上，没有再抱着它，也没有别人接手，自己走到一旁坐下休息。', (state) => shuang(state)?.care.site === 'environment' && !state.nests.length && shuang(state).place.type === 'none');
    await turn('搬进新巢并开设备', '过了一个小时，霜和岳把霜的那枚蛋搬进了后山的「温泉石洞」，安放在石台上。岳打开了洞里装的控温加热器，让整个巢都维持在偏热的温度。', (state) => shuang(state)?.place.name === '温泉石洞' && state.nests.some((nest) => nest.name === '温泉石洞' && nest.device?.on && nest.device.heat === 'hot'));
    await turn('换装、进冰窖、交给澄袋孵', '两小时后，澄先换上一件厚实的羊毛长袍，再把霜的那枚蛋从石洞取出来，放进自己的育儿袋里孵着。然后她揣着袋里的蛋走进了终年冰封的冰库，四周寒气逼人。', (state) => shuang(state)?.care.site === 'pouch' && shuang(state).care.holder === '澄' && state.env.澄 === 'cool' && state.outfit.澄 >= 2);
    await turn('瞒着玄搬走她的蛋', '当晚玄睡着以后，澄趁她不知情，偷偷把玄生下的那枚龟族蛋搬走，藏进了「地下暗室」。玄什么都没有发现，澄也没告诉任何人。', (state) => state.eggs['egg-xuan-1']?.place.name === '地下暗室' && state.eggs['egg-xuan-1'].secrecy?.knownBy.includes('澄') && !state.eggs['egg-xuan-1'].secrecy.knownBy.includes('玄'));
    // 日记照设计会送主线并标明只属于本人；所以只有知情的澄自己的日记可以提到，拿掉后哪里都不能有
    const hidden = await run(async () => { const { k, s } = await __p.mods(), ctx = __p.ctx(), settings = { ...s.getSettings(ctx), narrativePerspective: 'character' }; const chat = s.getChatState(ctx, settings);
      let text = k.buildMainFlowPrompt(ctx, settings) + k.buildMainFlowCuePrompt(ctx, settings); const raw = text, diary = {};
      for (const [name, row] of Object.entries(chat.characters)) { diary[name] = (row.profile?.diary || []).map((x) => x.content); if (name === '澄') for (const line of diary[name]) text = text.replaceAll(JSON.stringify(line).slice(1, -1), '').replaceAll(line, ''); }
      return { text, inOwnDiary: /地下暗室/.test(raw) && !/地下暗室/.test(text), private: /diary[^\n]*私有|私有认知[^\n]*diary/.test(raw), diary }; });
    check(!/地下暗室|暗中/.test(hidden.text) && (!hidden.inOwnDiary || hidden.private), `模型 ${format}：角色视角提示词没有暗室（知情者本人的日记除外）`, { inOwnDiary: hidden.inOwnDiary, private: hidden.private, diary: hidden.diary, around: hidden.text.match(/.{0,80}(?:地下暗室|暗中).{0,80}/g) });
    const done = await turn('推时后在澄的袋里孵出', '日子一天天过去，整整三十天后，霜的那枚蛋一直待在澄的育儿袋里，袋中忽然传来了细小的动静。', (state) => state.children.霜?.length === 1 && state.children.霜[0].incubation?.hatchedBy === '澄' && state.children.霜[0].fathers === '岳');
    await reload(chatId); check(JSON.stringify((await summary()).children) === JSON.stringify(done.children), `模型 ${format}：重新整理后结果保留`);
    await openEggs('霜'); await run(() => [...document.querySelectorAll('#bs-bt-track-content *')].findLast((node) => /澄/.test(node.textContent) && !node.children.length)?.scrollIntoView({ block: 'center' })); await shot(`model-${format}.png`);
  }
  check(!exceptions.filter((item) => /biotracker/i.test(item)).length, '扩充没有未捕捉的例外', exceptions);
} catch (error) {
  check(false, '脚本中断', error.stack);
} finally {
  writeFileSync(join(artifacts, 'results.json'), JSON.stringify({ results, exceptions }, null, 1));
  if (paid || dry) writeFileSync(join(artifacts, 'traffic.json'), JSON.stringify(traffic, null, 1));
  writeFileSync(join(artifacts, 'server.log'), serverLog);
  const failed = results.filter((item) => !item.ok).length;
  console.log(JSON.stringify({ passed: results.length - failed, failed, requests: traffic.length, artifacts }));
  try { ws?.close(); } catch {} chrome?.kill(); server.kill(); relay?.close();
  setTimeout(() => process.exit(), 500);
}
