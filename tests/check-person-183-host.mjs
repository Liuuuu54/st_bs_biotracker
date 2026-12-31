// 1.8.3 纯精方／双身份的真实宿主检查：体格与心情的存读档、季度成长、转化、介面操作，以及 1.8.2 旧档中途升级续跑。
//   node tests/check-person-183-host.mjs D:/SillyTavern [--only=core,speed,mood,pouch,ui,old] [--old=<1.8.2 扩充资料夹>]
// 用临时资料目录另开一个酒馆；模型一律接本机空壳转送，不读金钥、不碰供应商、不计费。
// old 段先用 --old 那一版跑出存档，再把扩充换成这一份续跑，拿全程跑旧版的同一份存档对照。没给 --old 就略过并注明。
import { spawn } from 'node:child_process';
import { createServer as createHttp } from 'node:http';
import { createServer } from 'node:net';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, symlinkSync, unlinkSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as sleep } from 'node:timers/promises';
import { DAY, carrier, egg, fetus, member, person } from './helpers_182.mjs';
import { getOrganOfFetus } from '../scripts/nourishment.js';

const option = (name) => process.argv.find((item) => item.startsWith(`--${name}=`))?.slice(name.length + 3) || '';
const hostRoot = resolve(process.argv[2] || '');
const oldRoot = option('old') ? resolve(option('old')) : '';
const only = (option('only') || 'core,speed,mood,pouch,ui,old').split(',');
const repoRoot = fileURLToPath(new URL('../', import.meta.url));
const artifacts = mkdtempSync(join(tmpdir(), 'biotracker-person-183-'));
const dataRoot = join(artifacts, 'data');
const extension = 'st_bs_biotracker_person_test';
const base = `/scripts/extensions/third-party/${extension}`;
const CARD = 'BS人物实测';
const freePort = async () => { const s = createServer(); await new Promise((ok) => s.listen(0, '127.0.0.1', ok)); const { port } = s.address(); await new Promise((ok) => s.close(ok)); return port; };
const results = [], traffic = [];
const check = (ok, label, detail = '') => { results.push({ ok: Boolean(ok), label, ...(detail !== '' ? { detail } : {}) }); console.log(ok ? 'ok' : 'NOT OK', label, ok || detail === '' ? '' : JSON.stringify(detail)); if (!ok) process.exitCode = 1; };
const same = (a, b, label) => check(JSON.stringify(a) === JSON.stringify(b), label, { 实际: a, 应为: b });

// ---- 空壳转送：回脚本指定的内容 ----
let reply = {};
const relayPort = await freePort();
const relay = createHttp(async (request, response) => {
  for await (const chunk of request) void chunk;
  if (request.method !== 'POST') { response.writeHead(204); response.end(); return; } // 浏览器预检不算模型请求
  traffic.push(request.url);
  response.writeHead(200, { 'Content-Type': 'application/json' });
  response.end(JSON.stringify({ choices: [{ message: { content: JSON.stringify(reply) } }] }));
});
await new Promise((ok) => relay.listen(relayPort, '127.0.0.1', ok));

// ---- 隔离宿主 ----
const extensionRoot = join(dataRoot, 'default-user', 'extensions'), link = join(extensionRoot, extension);
mkdirSync(extensionRoot, { recursive: true });
symlinkSync(repoRoot, link, 'junction');
/** 换成另一版扩充：只换连结，不动两边的档案 */
const useExtension = (root) => { unlinkSync(link); symlinkSync(root, link, 'junction'); };
const defaults = JSON.parse(readFileSync(join(hostRoot, 'default/content/settings.json'), 'utf8'));
defaults.firstRun = false;
defaults.extension_settings ||= {};
defaults.extension_settings.disabledExtensions = readdirSync(join(hostRoot, 'public/scripts/extensions/third-party')).map((name) => 'third-party/' + name);
// 四季各 90 天，故事第 0 分钟是春季第一天
defaults.extension_settings.bs_biotracker = { enabled: true, autoTrackEnabled: false, diarySystemEnabled: false, skillSystemEnabled: false, editGateEnabled: false,
  calendar: { enabled: true, mode: 'custom', months: [90, 90, 90, 90], start: { year: 1, month: 1, day: 1, hour: 0 }, seasons: ['春', '夏', '秋', '冬'].map((name, i) => ({ name, month: i + 1, day: 1, heat: 'mild' })) },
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
const run = (fn, ...args) => evaluate(`(${fn})(...${JSON.stringify(args)})`, 120000);
const shot = async (name) => writeFileSync(join(artifacts, name), Buffer.from((await rpc('Page.captureScreenshot', { format: 'png' })).data, 'base64'));

const PRELUDE = `window.__p = {
  ctx: () => SillyTavern.getContext(), wait: (ms) => new Promise((ok) => setTimeout(ok, ms)),
  mod: (name) => import('${base}/scripts/' + name + '.js'),
  async settings() { return (await this.mod('state')).getSettings(this.ctx()); },
  async state() { const s = await this.mod('state'), c = this.ctx(); await s.hydrateChatStateFromHost(c, s.getSettings(c)); return s.getChatState(c, s.getSettings(c)); },
  async save(reason = 'test') { const s = await this.mod('state'), c = this.ctx(); s.recordChatStateSnapshot(c, s.getChatState(c, s.getSettings(c)), { reason }); await s.saveSettingsNow(c); },
  async open(chatId) {
    const h = await this.mod('host'); await this.ctx().getCharacters();
    const id = this.ctx().characters.findIndex((card) => card.name === '${CARD}'); if (id < 0) throw Error('no card');
    await this.ctx().selectCharacterById(id);
    for (let i = 0; i < 100 && (!h.getHostChatId(this.ctx()) || h.isPlaceholderHostChatId(this.ctx())); i++) await this.wait(100);
    if (chatId && this.ctx().getCurrentChatId() !== chatId) { await this.ctx().openCharacterChat(chatId); for (let i = 0; i < 100 && this.ctx().getCurrentChatId() !== chatId; i++) await this.wait(100); }
    await this.state(); return this.ctx().getCurrentChatId();
  },
}; true`;
async function boot(chatId = null) {
  for (let i = 0; i < 900; i++) { try { if (await evaluate("!!document.querySelector('#bs-biotracker-menu-item') && !!globalThis.SillyTavern?.getContext")) break; } catch {} await sleep(100); }
  await evaluate(PRELUDE);
  for (let i = 0; i < 300; i++) { try { if (await evaluate("(async()=>(await import('/script.js')).settingsReady !== false)()")) break; } catch {} await sleep(100); }
  return chatId ? run((id) => __p.open(id), chatId) : null;
}
async function reload(chatId) { await sleep(1800); await rpc('Runtime.evaluate', { expression: 'setTimeout(() => location.reload(), 0); true' }); await sleep(1500); await boot(chatId); }

/** 新开一个测试聊天；extra 直接并进聊天状态 */
const newChat = (people = [], extra = {}) => run(async (list, more) => {
  await __p.open(null); await __p.ctx().executeSlashCommandsWithOptions('/newchat'); await __p.wait(1500);
  const chat = await __p.state();
  for (const item of list) chat.characters[item.name] = item;
  Object.assign(chat, more); await __p.save();
  return __p.ctx().getCurrentChatId();
}, people, extra);
/** 文字或原生回包走正式解析再套用 */
const send = (mode, ...calls) => run(async (kind, list) => {
  const [a, n, t, k] = [await __p.mod('api'), await __p.mod('native_tools'), await __p.mod('tools'), await __p.mod('tracker')];
  const parsed = kind === 'text' ? a.extractJson('```json\n' + JSON.stringify({ tool_calls: list }) + '\n```')
    : n.readNativeToolCalls({ choices: [{ message: { tool_calls: list.map((c, i) => ({ id: 'c' + i, type: 'function', function: { name: c.name, arguments: JSON.stringify(c.arguments) } })) } }] });
  const { logs } = t.applyToolCallsResult(__p.ctx(), { tool_calls: parsed.tool_calls.map(k.normalizeTrackerCall) }, `test:${Math.random()}`);
  await __p.save(); return logs.map((log) => [log.applied, log.message]);
}, mode, calls);
const tool = (name, args) => ({ name, arguments: args });
const pass = (minute) => send('text', tool('bsPassedTime', { minute }));
/** 真的按「立即分析当前对话」，回包由空壳转送给 */
async function track(...calls) {
  reply = { tool_calls: calls, character_checks: [] };
  return run(async (card) => {
    const ctx = __p.ctx(); ctx.chat.push({ name: card, is_user: false, is_system: false, send_date: new Date().toISOString(), mes: `风吹过屋檐。${Math.random()}`, extra: {} }); await ctx.saveChat();
    const button = document.getElementById('bs-bt-run'); button.click(); await __p.wait(400); for (let i = 0; i < 300 && button.disabled; i++) await __p.wait(100); await __p.wait(400);
    return ((await __p.state()).lastOperationLogs || []).map((log) => [log.applied, log.message]);
  }, CARD);
}
/** 一个人的共用资料：身体、心情、季度、存放位置 */
const look = (...names) => run(async (list) => {
  const chat = await __p.state(), { getPerson } = await __p.mod('person'), { getMoodView } = await __p.mod('mood'), { getGrowthAvailability } = await __p.mod('growth_season');
  const out = {};
  for (const name of list) {
    const who = getPerson(chat, name); if (!who) { out[name] = null; continue; }
    const b = who.profile.base, view = getMoodView(chat, name), grow = getGrowthAvailability(chat, name);
    out[name] = { kind: who.kind, body: Object.fromEntries(['physique', 'frame', 'muscle', 'build', 'bust', 'hip', 'bodyChangedAtMinute', 'vitalityLevel', 'age'].map((key) => [key, b[key] ?? null])),
      mood: { enabled: view.enabled, stored: who.profile.psychology.constant, shown: view.constant.map((x) => [x.key, x.value]), contexts: view.contexts.map((x) => [x.kind, x.subject, x.items.map((i) => i.value)]) },
      grow: [grow.available, grow.nextUnlockMinute], sire: who.record ? { quality: who.record.spermQuality, offset: who.record.swordOffset, ownProfile: Boolean(who.record.profile) } : null,
      immune: Boolean(who.profile.immune?.metabolism), diary: (who.profile.diary || []).map((x) => x.content), color: who.profile.display?.skinColor ?? null };
  }
  return out;
}, names);
/** 重新整理、换聊天再切回来，前后都要一样 */
async function survives(chatId, label, ...names) {
  const before = await look(...names);
  await reload(chatId); same(await look(...names), before, `${label}：重新整理后不变`);
  return before;
}

// ================= core =================
const EGG = { name: '月', profile: { base: { race: '人类', age: 24, stage: '卵泡期', physique: 'male', frame: 75, muscle: 70, build: 40, bust: 10, hip: 45, vitalityLevel: 5 }, psychology: { constant: { mastery: 33, autonomy: 66 } } } };
const SIRE = { age: 30, bodySize: 4.5, physique: 'female', frame: 35, muscle: 90, build: 55, bust: 30, hip: 60, vitalityLevel: 6, psyStressLevel: 2, spermQuality: 2, isHere: true, mood: { mastery: 20, impregnationDesire: 70 }, descriptions: { 外貌: '银发' } };
const register = (model, options) => { reply = model; return run(async (args) => { const { runPersonRegistry } = await __p.mod('registry'); try { await runPersonRegistry(__p.ctx(), args); return ''; } catch (error) { return error.message; } }, options); };
const grow = (who, extra) => tool('bsGrowBody', { ...who, time: '某日', reason: '这一季的变化', ...extra });
const body = (female, extra) => tool('bsPhysiology', { action: 'body', time: '某日', content: '身子变了个样', female, ...extra });
const feel = (female, psychology) => tool('bsRecordExperience', { female, action: 'cognition', time: '某日', method: 'perception', content: '心里动了一下', psychology });

async function coreSection() {
  const chatId = await newChat();
  const errors = [await register(SIRE, { identity: 'sire', targetName: '霜', declaredRace: '精灵', body: { muscle: 0 } }),
    await register(EGG, { identity: 'dual', targetName: '月', declaredRace: '人类', mood: { constant: { impregnationDesire: 0, conceptionDesire: 100 } }, sire: { spermQuality: 3 } })];
  same(errors, ['', ''], '核心：两种身份注册成功');
  let now = await survives(chatId, '核心：注册', '霜', '月');
  same([now.霜.kind, now.霜.body.physique, now.霜.body.frame, now.霜.body.muscle, now.霜.sire.ownProfile, now.霜.mood.stored.mastery, now.霜.mood.stored.conceptionDesire], ['sire', 'female', 35, 0, true, 20, null], '纯精方：体格与心情写在精方档，0 与未知分得开');
  same([now.月.kind, now.月.body.physique, now.月.body.frame, now.月.sire, now.月.mood.shown.length, now.月.mood.stored.impregnationDesire, now.月.mood.stored.conceptionDesire], ['dual', 'male', 75, { quality: 3, offset: 0, ownProfile: false }, 5, 0, 100], '双身份：共用资料只有卵方一份，精方档没有第二份');

  // 季度成长：真的按追踪钮
  let logs = await track(grow({ male: '霜' }, { frame: 5, muscle: 5 }), grow({ female: '月' }, { muscle: -10, eggQuality: 0.1 }), feel('霜', { impregnationDesire: 'slight_increase' }), feel('月', { mastery: 'slight_decrease' }));
  check(logs.length >= 4 && logs.every(([ok]) => ok), '追踪钮：纯精方与双身份成长、心情都套用', logs);
  now = await survives(chatId, '季度成长与心情', '霜', '月');
  same([now.霜.body.frame, now.霜.body.muscle, now.霜.body.bodyChangedAtMinute, now.霜.grow, now.霜.mood.stored.impregnationDesire], [40, 5, 0, [false, 90 * DAY], 72], '纯精方：35＋5＝40 不吸附，第 0 分钟的纪录算数，锁到换季');
  same([now.月.body.muscle, now.月.body.bodyChangedAtMinute, now.月.grow, now.月.mood.stored.mastery], [60, 0, [false, 90 * DAY], 31], '双身份：成长与心情写进共用那一份');
  logs = await send('native', grow({ male: '霜' }, { frame: 5 }), grow({ female: '月' }, { frame: 5 }));
  check(logs.every(([ok]) => !ok), '重新整理后同一季第二次仍被拒绝', logs);
  logs = await send('text', feel('霜', { impregnationDesire: 'severe_increase' }));
  same((await look('霜')).霜.mood.stored.impregnationDesire, 72, '重新整理后同一天第二次心情变动不算');
  await pass(90 * DAY - 1);
  logs = await send('text', grow({ male: '霜' }, { frame: 5 }));
  same([logs[0][0], (await look('霜')).霜.grow[0]], [false, false], '换季前一分钟仍锁');
  await pass(1); await reload(chatId);
  same((await look('霜', '月')).霜.grow, [true, null], '换季当分钟解锁');
  logs = await send('native', grow({ male: '霜' }, { frame: 5 }), grow({ female: '月' }, { frame: -5 }));
  now = await look('霜', '月');
  same([logs.map(([ok]) => ok), now.霜.body.frame, now.月.body.frame, now.霜.grow, now.月.grow], [[true, true], 45, 70, [false, 180 * DAY], [false, 180 * DAY]], '新一季两人各成长一次');

  // 转化：立即、延时跨重载、长出子宫、移除身份
  logs = await send('text', body('霜', { physique: 'male', bust: 0 }), body('月', { physique: 'female', frame: 0, hours: 10 }));
  check(logs.every(([ok]) => ok), '转化：立即与延时都受理', logs);
  now = await survives(chatId, '转化进行中', '霜', '月');
  same([now.霜.body.physique, now.霜.body.frame, now.霜.body.bust, now.霜.body.hip, now.霜.grow[0], now.月.body.physique, now.月.body.frame], ['male', 45, 0, 60, false, 'male', 70], '立即转化只改指定栏位、不还季度次数；延时的还没变');
  await pass(5 * 60); await reload(chatId); await pass(6 * 60);
  same([(await look('月')).月.body.physique, (await look('月')).月.body.frame], ['female', 0], '延时转化跨重新整理后准时完成，0 有效');
  await run(async () => { const { applyAppearance } = await __p.mod('appearance'); applyAppearance(await __p.state(), '月', { frame: 33 }); await __p.save('appearance'); });
  await pass(3 * DAY); await reload(chatId);
  same((await look('月')).月.body.frame, 33, '延时转化只套一次');
  const before = (await look('霜')).霜;
  logs = await send('native', body('霜', { body: 'gainWomb' })); now = await survives(chatId, '纯精方长出子宫', '霜');
  same([logs[0][0], now.霜.kind, now.霜.sire.ownProfile, now.霜.body, now.霜.mood.stored.impregnationDesire, now.霜.grow[0]], [true, 'dual', false, before.body, 72, false], '转成双身份：体格、心情、季度次数都跟着走');
  await run(async () => { const { removeIdentity } = await __p.mod('person'); const chat = await __p.state(); removeIdentity(chat, '霜', 'egg'); removeIdentity(chat, '月', 'egg'); await __p.save(); });
  now = await survives(chatId, '移除卵方身份', '霜', '月');
  same([now.霜.kind, now.霜.sire.ownProfile, now.霜.body.physique, now.霜.body.frame, now.霜.mood.stored.impregnationDesire, now.霜.grow[0], now.月.kind, now.月.body.frame, now.月.mood.stored.conceptionDesire], ['sire', true, 'male', 45, 72, false, 'sire', 33, 100], '变回纯精方：共用资料留着，季度仍锁');

  // 换聊天、快照还原
  const kept = await look('霜', '月');
  await newChat(); same(await look('霜', '月'), { 霜: null, 月: null }, '新聊天没有别的聊天的人');
  await run((id) => __p.open(id), chatId); same(await look('霜', '月'), kept, '切回来资料还在');
  const restored = await run(async () => { const s = await __p.mod('state'), chat = await __p.state(), at = chat.snapshots.findLastIndex((x, i) => { const b = s.getSnapshotSire(chat, i, '霜')?.profile?.base; return b?.frame === 35 && b.bodyChangedAtMinute == null; }); s.restoreChatStateFromSnapshot(chat, chat.snapshots[at]); await __p.save(); return at; });
  now = await survives(chatId, '还原到成长前的快照', '霜');
  same([restored >= 0, now.霜.kind, now.霜.body.physique, now.霜.body.frame, now.霜.body.bodyChangedAtMinute, now.霜.grow], [true, 'sire', 'female', 35, null, [true, null]], '快照还原：身份、体格与季度次数一起回到当时');
}

/** 纯精方的需求倍率：注册填写、具名变速、免疫、跨重载与换聊天、补登与移除 */
async function speedSection() {
  const chatId = await newChat();
  // 沉浸：需求不自理，才能直接比累积量
  await run(async () => { (await __p.settings()).narrativeDensity = 'immersive'; await __p.save(); });
  const paces = (...names) => run(async (list) => { const chat = await __p.state(), { getPersonProfile, getPersonKind } = await __p.mod('person'); return list.map((name) => { const p = getPersonProfile(chat, name); return [getPersonKind(chat, name), p.bio?.needSpeedMultiplier ?? null, (p.speedStates || []).map((x) => x.name), Boolean(p.immune?.metabolism), 'painPleasure' in (p.immune || {})]; }); }, names);
  const odor = (...names) => run(async (list) => { const chat = await __p.state(), { getPersonProfile } = await __p.mod('person'); return list.map((name) => getPersonProfile(chat, name).metabolism.odor); }, names);
  const pace = (name, action, fields) => run(async (args) => { const { applyPersonPace } = await __p.mod('pace_panel'); const result = applyPersonPace(await __p.state(), ...args); await __p.save('manual_pace'); return result.ok; }, [name, action, fields]);
  same([await register(SIRE, { identity: 'sire', targetName: '停', needSpeedMultiplier: 0 }), await register(SIRE, { identity: 'sire', targetName: '快', needSpeedMultiplier: 2 }), await register(SIRE, { identity: 'sire', targetName: '平' })], ['', '', ''], '倍率：三位纯精方注册成功');
  const sent = traffic.length, refused = await register(SIRE, { identity: 'sire', targetName: '错', needSpeedMultiplier: 11 });
  check(/needSpeedMultiplier/.test(refused) && traffic.length === sent && (await look('错')).错 === null, '倍率越界：没送请求、没建档', refused);
  await reload(chatId);
  same(await paces('停', '快', '平'), [['sire', 0, [], true, false], ['sire', 2, [], true, false], ['sire', null, [], true, false]], '重新整理后 0、2、没填分得清，仍是免疫，没有痛即为爽');
  await pass(120); same(await odor('停', '快', '平'), [0, 0, 0], '免疫时不累积');
  await run(async () => { const { setNeedImmunity } = await __p.mod('person'); const chat = await __p.state(); for (const name of ['停', '快', '平']) setNeedImmunity(chat, name, false); await __p.save(); });
  await pass(120); let [stop, fast, plain] = await odor('停', '快', '平');
  check(stop === 0 && plain > 0 && Math.abs(fast - plain * 2) < 0.03, '解除免疫后照倍率累积', [stop, fast, plain]);
  same([await pace('平', 'state', { name: '药效', need: 4, duration: 'timed', hours: 2 }), await pace('平', 'own', { labor: 2 })], [true, false], '纯精方可加需求变速，分娩速度拒绝');
  await pass(60); await reload(chatId); same((await paces('平'))[0][2], ['药效'], '限时变速跨重新整理还在');
  await pass(60); same((await paces('平'))[0][2], [], '到期就解除'); const after = (await odor('平'))[0];
  check(Math.abs(after - plain * 5) < 0.06, '两小时照四倍累积', [plain, after]);
  await run(async () => { (await __p.settings()).narrativeDensity = 'balanced'; await __p.save(); });
  same([await register({ ...EGG, name: '快' }, { identity: 'egg', targetName: '快' }), await register({ ...EGG, name: '停' }, { identity: 'egg', targetName: '停', needSpeedMultiplier: 3 })], ['', ''], '补登卵方成功');
  await reload(chatId); same((await paces('快', '停')).map((x) => x.slice(0, 2)), [['dual', 2], ['dual', 3]], '补登：没填沿用，填了照填的');
  await run(async () => { const { removeIdentity } = await __p.mod('person'); const chat = await __p.state(); removeIdentity(chat, '快', 'egg'); removeIdentity(chat, '停', 'sire'); await __p.save(); });
  await newChat(); await run((id) => __p.open(id), chatId);
  same((await paces('快', '停')).map((x) => x.slice(0, 2)), [['sire', 2], ['egg', 3]], '移除任一身份、换聊天再回来，倍率跟着人');
}

/** 有袋的双身份正在代孵、代育：移除卵方后袋里照旧 */
async function pouchSection() {
  const baby = fetus(1, { race: '袋兽族', fatherRace: '袋兽族', fathers: '父', embryoType: '胎生' });
  const chatId = await newChat([person('澄', { pouch: true }), carrier('澜', 280, [baby], { race: '袋兽族' }), person('玄', { race: '龟族' }, { hatchingEggs: [egg('袋蛋', { hatchDays: 101, sexRoll: 50, members: [member(1, { sexRoll: 50 })] })] })]);
  await run(async () => { const { upsertSireRecord } = await __p.mod('sires'); upsertSireRecord(await __p.state(), '澄', { spermQuality: 1 }); await __p.save(); });
  let logs = await send('text', tool('bsChildbirth', { female: '澜', mode: 'surgical' }), tool('bsIncubateEgg', { eggIds: ['袋蛋'], site: 'pouch', holder: '澄' }));
  const id = (await brood()).children.澜[0].id;
  logs = [...logs, ...await send('native', tool('bsTransferEgg', { childIds: [id], destination: { type: 'pouch', name: '澄' } }))];
  check(logs.every(([ok]) => ok), '双身份袋孵与代育都受理', logs);
  await pass(5 * DAY);
  await run(async () => { const { removeIdentity } = await __p.mod('person'); removeIdentity(await __p.state(), '澄', 'egg'); await __p.save(); });
  await reload(chatId); await pass(5 * DAY);
  let now = await brood();
  same([(await look('澄')).澄.kind, now.eggs.袋蛋?.care.site, now.eggs.袋蛋?.care.holder, now.eggs.袋蛋?.days, now.children.澜[0].pouch.holder], ['sire', 'pouch', '澄', 20, '澄'], '移除卵方后：袋里的蛋与幼体都还在，照两倍速孵');
  await pass(41 * DAY); now = await brood();
  same([now.children.玄?.[0].incubation.hatchedBy, now.children.澜[0].pouch.holder], ['澄', '澄'], '变回纯精方后在袋里破壳，代育继续');
}

/** 本胎与亲职心情：双身份怀着孩子，同时关注别人的妊娠；纯精方关注两人 */
async function moodSection() {
  const waiting = (name, race = '人类') => { const item = carrier(name, 150, [fetus(1, { race, fatherRace: race, fathers: '霜', embryoType: '胎生' })], { race }); item.profile.psychology = { version: 183, enabled: true, constant: {} }; return item; };
  const chatId = await newChat([waiting('岚'), waiting('月')]);
  await run(async () => { const chat = await __p.state(), { upsertSireRecord } = await __p.mod('sires'); upsertSireRecord(chat, '霜', { race: '人类', age: 30 }); upsertSireRecord(chat, '月', { spermQuality: 2 }); chat.sires.霜.profile.psychology.enabled = true; await __p.save(); });
  const care = (female, subject, parentalBasis, psychology) => { const call = feel(female, psychology); Object.assign(call.arguments, { subject, parentalBasis }); return call; };
  const logs = await track(feel('月', { acceptance: 90, birthConfidence: 0 }), care('月', '岚', 'coparent', { partnerCare: 70 }), care('霜', '岚', 'claims', { partnerCare: 100, offspringAnticipation: 0 }), care('霜', '月', 'named', { partnerCare: 0 }));
  check(logs.length >= 4 && logs.every(([ok]) => ok), '追踪钮：本胎与亲职心情都套用', logs);
  let now = await survives(chatId, '本胎与亲职心情', '霜', '月');
  same([now.月.mood.contexts, now.霜.mood.contexts], [[['self', '月', [90, null, null, null, 0]], ['partner', '岚', [null, null, null, null, 70]]], [['partner', '岚', [null, 0, null, null, 100]], ['partner', '月', [null, null, null, null, 0]]]], '双身份本胎与亲职各一份，纯精方两份，0 与未知分得开');
  await run(async () => { const { setMoodEnabled } = await __p.mod('mood'); const chat = await __p.state(); setMoodEnabled(chat, '月', false); setMoodEnabled(chat, '霜', false); await __p.save(); });
  now = await survives(chatId, '关闭心情', '霜', '月'); same([now.月.mood.contexts, now.霜.mood.contexts, now.月.mood.enabled], [[], [], false], '关闭后重新整理仍关闭、不显示');
  await run(async () => { const { setMoodEnabled } = await __p.mod('mood'); const chat = await __p.state(); setMoodEnabled(chat, '月', true); setMoodEnabled(chat, '霜', true); await __p.save(); });
  await send('text', tool('bsAbortion', { female: '月', purpose: 'termination' }));
  now = await survives(chatId, '妊娠结束', '霜', '月');
  same([now.月.mood.contexts.map((x) => x[1]), now.霜.mood.contexts.map((x) => x[1])], [['岚'], ['岚']], '重开后数值还在；结束的那一胎两边都封存');
}

// ================= ui =================
const openPerson = (name) => run(async (who) => {
  const modal = document.querySelector('#bs-biotracker-modal');
  if (!modal || !(modal.getBoundingClientRect().width > 0)) document.querySelector('#bs-biotracker-menu-item').click();
  await __p.wait(300); document.querySelector('[data-nav-view="track-list"]').click(); await __p.wait(200);
  [...document.querySelectorAll('.bs-bt-track-character-button')].filter((b) => b.checkVisibility()).find((b) => b.querySelector('.bs-bt-track-character-name')?.textContent.trim() === who).click(); await __p.wait(200);
}, name);
/** 注册页：填表后按注册；model 是空壳回的内容。回传状态列文字 */
async function registerByUi(model, form) {
  reply = model; const sent = traffic.length;
  const status = await run(async (f) => {
    const modal = document.querySelector('#bs-biotracker-modal');
    if (!modal || !(modal.getBoundingClientRect().width > 0)) document.querySelector('#bs-biotracker-menu-item').click();
    document.querySelector('[data-nav-view="register"]').click(); await __p.wait(200);
    const set = (id, value) => { const node = document.getElementById(id); node.value = value; for (const type of ['input', 'change']) node.dispatchEvent(new Event(type, { bubbles: true })); };
    const slide = (id, value) => { const node = document.getElementById(id), manual = node.querySelector('[data-role="manual"]'), range = node.querySelector('[data-role="range"]'); manual.checked = true; manual.dispatchEvent(new Event('change', { bubbles: true })); range.value = String(value); range.dispatchEvent(new Event('input', { bubbles: true })); };
    set('bs-bt-register-name', f.name); await __p.wait(100);
    document.querySelector(`[data-register-role="${f.role}"]`).click(); await __p.wait(100);
    if (f.race) set('bs-bt-register-race', f.race);
    if (f.physique) set('bs-bt-register-physique', f.physique);
    for (const [id, value] of Object.entries(f.slides || {})) slide(id, value);
    const run = document.getElementById('bs-bt-register-run'); run.click(); await __p.wait(300);
    for (let i = 0; i < 200 && run.disabled; i++) await __p.wait(100);
    await __p.wait(300); return document.getElementById('bs-bt-register-status').textContent;
  }, form);
  return { status, requests: traffic.length - sent };
}
/** 最后一份快照里有没有跟目前一样（重骰、删楼时会用它还原） */
const snapshotMatches = (name) => run(async (who) => {
  const s = await __p.mod('state'), { getPersonProfile, getPersonKind } = await __p.mod('person'), live = await __p.state(), copy = JSON.parse(JSON.stringify(live));
  if (!copy.snapshots.length) return '没有快照';
  s.restoreChatStateFromSnapshot(copy, copy.snapshots.at(-1));
  const pick = (chat) => { const p = getPersonProfile(chat, who); return p && JSON.stringify([getPersonKind(chat, who), ['physique', 'frame', 'muscle', 'build', 'bust', 'hip'].map((key) => p.base[key] ?? null), p.psychology.enabled, p.psychology.constant]); };
  return pick(copy) === pick(live) ? '' : { 快照: pick(copy), 目前: pick(live) };
}, name);

async function uiSection() {
  const chatId = await newChat();
  // 注册页三种路径
  let done = await registerByUi(SIRE, { name: '霜', role: 'sire', race: '精灵', slides: { 'bs-bt-register-frame': 0, 'bs-bt-register-mood-mastery': 0 } });
  let now = await look('霜');
  check(now.霜?.kind === 'sire' && done.requests === 1, '介面注册纯精方：成功且只送一次请求', { ...done, now });
  same([now.霜?.body.frame, now.霜?.mood.stored.mastery, now.霜?.mood.enabled], [0, 0, true], '介面注册纯精方：指定的 0 与心情开关写入');
  same([now.霜?.body.physique, now.霜?.body.muscle, now.霜?.body.bust, now.霜?.body.hip, now.霜?.body.vitalityLevel, now.霜?.mood.stored.impregnationDesire], ['female', 90, 30, 60, 6, 70], '介面注册纯精方：没指定的体格、活力与心情采用模型判断');
  same(await snapshotMatches('霜'), '', '介面注册纯精方：最后一份快照与目前相同');
  done = await registerByUi(EGG, { name: '月', role: 'dual', race: '人类', slides: { 'bs-bt-register-muscle': 0, 'bs-bt-register-mood-impregnation': 0, 'bs-bt-sire-quality': 1 } });
  now = await look('月');
  check(now.月?.kind === 'dual' && done.requests === 1, '介面注册双身份：两边都有且只送一次请求', { ...done, now });
  same([now.月?.body.physique, now.月?.body.muscle, now.月?.body.frame, now.月?.mood.stored.impregnationDesire, now.月?.mood.stored.autonomy, now.月?.sire?.ownProfile], ['male', 0, 75, 0, 66, false], '介面注册双身份：指定值与模型判断各就各位');
  same(await snapshotMatches('月'), '', '介面注册双身份：最后一份快照与目前相同');
  await survives(chatId, '介面注册', '霜', '月');
  // 补登：精方 → 双身份，共用资料保留
  const before = (await look('霜')).霜;
  done = await registerByUi({ ...EGG, name: '霜' }, { name: '霜', role: 'dual' });
  now = await look('霜');
  const known = Object.fromEntries(Object.entries(before.mood.stored).filter(([, value]) => value !== null)); // 未知的可以由模型补上
  same([now.霜?.kind, now.霜?.body, now.霜?.mood.enabled, Object.fromEntries(Object.keys(known).map((key) => [key, now.霜?.mood.stored[key]])), now.霜?.sire?.quality], ['dual', before.body, before.mood.enabled, known, before.sire.quality], '介面补登卵方：体格、心情、精子品质保留');
  same(await snapshotMatches('霜'), '', '介面补登卵方：最后一份快照与目前相同');

  // 外观页与心情开关：纯精方、双身份各一次
  await register(SIRE, { identity: 'sire', targetName: '岳', inferSire: false, body: { physique: 'female', frame: 25, build: 44 }, mood: { enabled: true, constant: { mastery: 62 } } });
  await register({ ...EGG, name: '澄' }, { identity: 'dual', targetName: '澄', declaredRace: '人类', body: { physique: 'female' }, mood: { constant: { conceptionDesire: 0 } } });
  for (const [name, side] of [['岳', 'sire'], ['澄', 'female']]) {
    await run(() => document.querySelector('[data-nav-view="register"]').click()); await openPerson(name);
    const start = (await look(name))[name];
    await run(async () => {
      document.querySelector('#bs-bt-track-tabs [data-track-tab="overview"]').click(); await __p.wait(150);
      document.querySelector('#bs-bt-track-content :is([data-character-full-state], [data-sire-full-state])').click(); await __p.wait(250);
      document.querySelector('#bs-bt-full-state-tabs [data-full-state-tab="appearance"]').click(); await __p.wait(400);
      const host = document.getElementById('bs-bt-full-state-appearance');
      host.querySelector('[data-appearance-physique="male"]').click();
      for (const [key, value] of [['frame', 100], ['muscle', 0], ['bust', 0]]) { const node = host.querySelector(`[data-appearance-body="${key}"]`); node.value = String(value); node.dispatchEvent(new Event('input', { bubbles: true })); }
      host.querySelector('[data-appearance-apply]').click(); await __p.wait(300);
    });
    await shot(`appearance-${side}.png`);
    await run(async () => { document.querySelector('#bs-bt-full-state-tabs [data-full-state-tab="debug"]').click(); await __p.wait(250); document.querySelector('#bs-bt-full-state-debug-panel button[data-mood-toggle-entry="debug"]').click(); await __p.wait(300); });
    now = (await survives(chatId, `介面外观与心情开关（${name}）`, name))[name];
    same([now.body.physique, now.body.frame, now.body.muscle, now.body.bust, now.body.build, now.body.bodyChangedAtMinute], ['male', 100, 0, 0, start.body.build, start.body.bodyChangedAtMinute], `介面外观（${name}）：套用后不动别的栏位与季度次数`);
    same([now.mood.enabled, now.mood.shown.length, now.mood.stored], [!start.mood.enabled, 0, start.mood.stored], `介面心情开关（${name}）：关掉后不显示，数值还在`);
  }
  // 双身份在变量页注销卵方：精方那侧要留住共用资料
  await run(async () => { const { updatePersonProfile } = await __p.mod('person'); updatePersonProfile(await __p.state(), '澄', (profile) => { profile.diary = [{ time: '某日', content: '双身份的日记' }]; }); await __p.save(); });
  const dual = (await look('澄')).澄;
  await run(() => document.querySelector('[data-nav-view="register"]').click()); await openPerson('澄');
  await run(async () => { document.querySelector('#bs-bt-track-content [data-character-full-state]').click(); await __p.wait(300); document.getElementById('bs-bt-full-state-unregister').click(); await __p.wait(200); document.getElementById('bs-bt-full-state-confirm-yes').click(); await __p.wait(800); });
  now = (await look('澄')).澄;
  same([now?.kind, now?.body.physique, now?.body.frame, now?.body.muscle, now?.mood.enabled, now?.diary], ['sire', dual.body.physique, dual.body.frame, dual.body.muscle, dual.mood.enabled, dual.diary], '介面注销双身份的卵方：共用资料留给精方');
  // 角色库：带进已经有快照的聊天
  await run(async () => { const { saveSireToLibrary } = await __p.mod('character_library'); saveSireToLibrary(await __p.settings(), await __p.state(), '岳'); await __p.save(); });
  await newChat();
  await run(async () => { document.querySelector('[data-nav-view="track-list"]').click(); document.querySelector('[data-nav-view="register"]').click(); await __p.wait(300); const pick = document.getElementById('bs-bt-library-select'); if (![...pick.options].some((o) => o.value === '岳')) pick.add(new Option('岳', '岳')); pick.value = '岳'; document.getElementById('bs-bt-library-import').click(); await __p.wait(500); });
  now = (await look('岳')).岳;
  same([now?.kind, now?.mood.enabled], ['sire', true], '介面从角色库带入精方：留得住，NPC 心情预设开');
}

// ================= old =================
const STEPS = [5 * DAY, 5 * DAY + 1, 20 * DAY, 40 * DAY, 100 * DAY];
const world = () => {
  const layer = carrier('霜', 275, [fetus(1, { race: '企鹅族', fatherRace: '企鹅族', fathers: '岳', fatherClues: ['岳'], health: 80, embryoType: '卵生' })], { race: '企鹅族' });
  Object.assign(getOrganOfFetus(layer.profile.pregnant, layer.profile.pregnant.fetuses[0]), { reserve: 0.9, integrity: 1 });
  layer.profile.intimacy = { 岳: { count: 1, effective: 1, lastMinutes: 0, lastInsertMinutes: 0 } };
  const baby = (i) => fetus(i, { race: '袋兽族', fatherRace: '袋兽族', fathers: '岳', embryoType: '胎生', gender: i % 2 ? '女' : '男' });
  const mind = { psychology: { enabled: true, mens: { mastery_value: 0, desire_value: 80, autonomy_value: null } } };
  return [layer, carrier('澜', 280, [baby(1), baby(2)], { race: '袋兽族' }), person('澄', { pouch: true }), person('月', { build: 30, bust: 45, hip: 55 }, mind),
    person('玄', { race: '龟族' }, { hatchingEggs: [egg('巢蛋', { hatchDays: 101, sexRoll: 50, members: [member(1, { sexRoll: 50 })] }), egg('袋蛋', { hatchDays: 101, sexRoll: 50, members: [member(1, { sexRoll: 50 })] })] })];
};
/** 蛋、孩子、袋育：两版都读得到的栏位 */
const brood = () => run(async () => {
  const chat = await __p.state(), t = await __p.mod('tools'), e = await __p.mod('egg_incubation'), round = (x) => Math.round(x * 1000) / 1000, eggs = {}, children = {};
  for (const [name, item] of Object.entries(chat.characters)) {
    for (const x of item.profile.hatchingEggs || []) eggs[x.id] = { owner: name, care: e.getEggCare(x), place: t.getEggLocation(chat, name, x), days: round(e.getEggIncubatedDays(x, chat.minutesPassed)), rows: x.incubation?.caregivers || [], heat: x.heat || null };
    if (item.profile.children?.length) children[name] = item.profile.children.map((c) => ({ id: c.id, race: c.race, fathers: c.fathers, gender: c.gender, age: round(c.age ?? 0), incubation: c.incubation || null, pouch: c.pouchCare || null }));
  }
  return { minutes: chat.minutesPassed, eggs, children };
});
/** 破壳当下才给的孩子编号是随机的，新旧版对照时不比 */
const plain = (value) => JSON.parse(JSON.stringify(value, (key, item) => (key === 'id' ? undefined : item)));
async function oldSection() {
  if (!oldRoot) { console.log('略过 old：没有给 --old=<1.8.2 扩充资料夹>'); results.push({ ok: true, label: '略过旧档升级', skipped: true }); return; }
  useExtension(oldRoot); await reload(null);
  const control = await newChat(world());
  await run(async () => { const chat = await __p.state(), { upsertSireRecord } = await __p.mod('sires');
    upsertSireRecord(chat, '岳', { race: '企鹅族', age: 28, bodySize: 4, spermQuality: 1.2, semenVolume: 2, isHere: true, descriptions: [{ name: '外貌', value: '银发' }] }); upsertSireRecord(chat, '月', { spermQuality: 2, swordOffset: 1 }); await __p.save(); });
  let logs = await send('text', tool('bsChildbirth', { female: '霜', mode: 'surgical' }), tool('bsChildbirth', { female: '澜', mode: 'surgical' }), tool('bsIncubateEgg', { eggIds: ['袋蛋'], site: 'pouch', holder: '澄' }), tool('bsTransferEgg', { eggIds: ['巢蛋'], destination: '石洞' }));
  check(logs.every(([ok]) => ok), '旧版：产蛋、入袋、袋孵、进巢', logs);
  await pass(20 * DAY + 7);
  const mid = await brood();
  check(Object.keys(mid.eggs).length === 3 && mid.children.澜?.length === 2 && mid.children.澜.every((c) => c.pouch), '旧版：三枚蛋与两名袋内幼体都在', mid);
  // 复制成第二个聊天：一份全程旧版，一份中途升级
  const copy = await run(async () => { const json = JSON.stringify(await __p.state()); await __p.ctx().executeSlashCommandsWithOptions('/newchat'); await __p.wait(1500); const chat = await __p.state(), { saveRevision, ...rest } = JSON.parse(json); void saveRevision; Object.assign(chat, rest); await __p.save(); return [__p.ctx().getCurrentChatId(), chat.schemaVersion, chat.sires.岳.profile === undefined]; });
  same([copy[1], copy[2]], [28, true], '升级前的存档是 schema 28，精方还没有共用资料');
  await run((id) => __p.open(id), control);
  const expected = []; for (const step of STEPS) { await pass(step); expected.push(await brood()); }
  await sleep(1800);

  useExtension(repoRoot); await reload(copy[0]);
  same(await run(async () => (await __p.state()).schemaVersion), 29, '换成新版后存档升到 29');
  same(await brood(), mid, '升级当下：蛋的天数、照护、位置与袋内幼体不变');
  let now = await look('岳', '月');
  same([now.岳.kind, now.岳.sire, now.岳.body.physique, now.岳.body.frame, now.岳.body.bust, now.岳.body.bodyChangedAtMinute, now.岳.grow[0]], ['sire', { quality: 1.2, offset: 0, ownProfile: true }, 'male', 50, 0, null, true], '旧纯精方：补上男体格预设，季度未用');
  same([now.月.kind, now.月.sire, now.月.body.physique, now.月.body.build, now.月.body.bust, now.月.body.hip, now.月.mood.stored.mastery, now.月.mood.stored.conceptionDesire, now.月.mood.stored.autonomy], ['dual', { quality: 2, offset: 1, ownProfile: false }, 'female', 30, 45, 55, 0, 80, null], '旧双身份：身材与心情沿用，0 与未知分得开');
  await survives(copy[0], '升级后', '岳', '月'); same(await brood(), mid, '再载入一次蛋与幼体不二次换算');
  logs = await send('native', grow({ male: '岳' }, { frame: 5 }), grow({ female: '月' }, { muscle: 5 }));
  check(logs.every(([ok]) => ok), '升级后两人都能成长', logs);
  for (const [i, step] of STEPS.entries()) { await pass(step); if (i === 1) await reload(copy[0]); same(plain(await brood()), plain(expected[i]), `续跑到第 ${Math.floor(expected[i].minutes / DAY)} 日：与全程旧版相同`); }
  now = await brood(); check(!Object.keys(now.eggs).length && now.children.澜.length === 2, '三枚蛋都破壳，幼体没有多也没有少', now);
  // 旧快照：退回升级前
  await run(async () => { const s = await __p.mod('state'), chat = await __p.state(), at = chat.snapshots.findLast((x, i) => { const sire = s.getSnapshotSire(chat, i, '岳'); return sire && sire.profile?.base?.bodyChangedAtMinute == null; }); s.restoreChatStateFromSnapshot(chat, at); await __p.save(); });
  await reload(copy[0]); now = await look('岳', '月');
  same([now.岳.kind, now.岳.sire.ownProfile, now.岳.body.frame, now.岳.grow[0], now.月.body.muscle, now.月.grow[0]], ['sire', true, 50, true, 50, true], '还原升级前的旧快照：补齐新栏位，成长退回');
  same((await brood()).eggs, mid.eggs, '还原升级前的旧快照：蛋回到当时');
}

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
  await rpc('Runtime.enable'); await rpc('Page.enable'); await rpc('Network.enable'); await rpc('Network.setCacheDisabled', { cacheDisabled: true }); // 换版后不能吃到旧模组
  await rpc('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
  await rpc('Page.navigate', { url: `http://127.0.0.1:${port}/` }); await sleep(1500); await boot();
  await run(async (name) => {
    const card = { spec: 'chara_card_v2', spec_version: '2.0', data: { name, description: '实测用临时旁白。', personality: '', scenario: '', first_mes: '故事开始。', mes_example: '', creator_notes: '', system_prompt: '', post_history_instructions: '', alternate_greetings: [], tags: [], creator: 'test', character_version: '1', extensions: {} } };
    const form = new FormData(); form.set('file_type', 'json'); form.set('avatar', new File([JSON.stringify(card)], 'person.json', { type: 'application/json' }));
    const headers = { ...__p.ctx().getRequestHeaders() }; delete headers['Content-Type'];
    if (!(await fetch('/api/characters/import', { method: 'POST', headers, body: form })).ok) throw Error('import failed');
  }, CARD);
  for (const [name, section] of [['core', coreSection], ['speed', speedSection], ['mood', moodSection], ['pouch', pouchSection], ['ui', uiSection], ['old', oldSection]]) {
    if (!only.includes(name)) continue;
    try { await section(); } catch (error) { check(false, `${name} 段中断`, error.stack); }
  }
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
