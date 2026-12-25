// 真 API 情境剧（1.6.3 储精囊、1.6.4 滞育）：导演指示写死，旁白由同一个 API 带着主线提示词续写，
// 每轮之后跑真的追踪；记下每轮的工具调用、状态快照与旁白，最后照情境判读。
// 用法：node tests/check-api-drama.mjs --allow-paid-api [SillyTavern 资料夹] [情境名,…] [报告档]
// 金钥只从宿主设定读进记忆体，不写档、不印出。受孕时机用 forceConceive 压低卵的门槛（只动机制擲骰，不动模型判断）。
// Real provider calls can incur charges. Explicit opt-in must precede the host path.
import './require-paid-api.mjs';
import fs from 'node:fs';
import path from 'node:path';

import * as state from '../scripts/state.js';
import { buildMainFlowCuePrompt, buildMainFlowPrompt, buildTrackerPayload, runTracker } from '../scripts/tracker.js';
import { getApiBase } from '../scripts/api.js';
import { setCalendarProvider } from '../scripts/calendar.js';
import { DEFAULT_DRUG_CATALOG, setDrugCatalogProvider } from '../scripts/repro_effects.js';
import { getSpermStoreEntries } from '../scripts/sperm_store.js';
import { getDormantEmbryos } from '../scripts/diapause.js';
import { applyToolCall, isFetusKnownToCharacter, updateNarrativeCues } from '../scripts/tools.js';
import { forceEggsToConceive } from './conception_helpers.mjs';

const HOST = process.argv[2] || 'D:/SillyTavern';
const ONLY = process.argv[3] ? new Set(process.argv[3].split(',')) : null;
const REPORT = process.argv[4] || '';
const API_KEYS = ['apiUrl', 'apiKey', 'apiFormat', 'model', 'replyFormat', 'reasoningEffort', 'temperatureMode', 'temperature', 'apiTimeoutMs'];

const hostSettings = JSON.parse(fs.readFileSync(path.join(HOST, 'data/default-user/settings.json'), 'utf8'))
  .extension_settings?.bs_biotracker;
if (!hostSettings?.apiUrl || !hostSettings?.apiKey) throw new Error('宿主没有设好追踪 API');

const realWarn = console.warn;
console.warn = (...args) => { if (!String(args[0] || '').includes('immediate settings save failed')) realWarn(...args); };
const realLog = console.log;
console.log = (...args) => { if (!String(args[0] || '').startsWith('[BS BioTracker]')) realLog(...args); };
globalThis.toastr = { info() {}, success() {}, warning() {}, error() {}, clear() {} };
setDrugCatalogProvider(() => DEFAULT_DRUG_CATALOG);

const out = [];
const say = (line = '') => { out.push(line); realLog(line); };

function makeCtx(card) {
  const ctx = {
    chatId: `drama-${Math.random().toString(36).slice(2)}`,
    chat: [],
    characters: [card],
    characterId: 0,
    name1: '导演',
    name2: card.name,
    extensionSettings: {},
    chatMetadata: {},
    saveSettingsDebounced() {},
    saveMetadataDebounced() {},
    eventSource: { on() {}, emit() {} },
    eventTypes: {},
  };
  globalThis.SillyTavern = { getContext: () => ctx };
  const settings = state.getSettings(ctx);
  settings.enabled = true;
  for (const key of API_KEYS) if (hostSettings[key] !== undefined) settings[key] = hostSettings[key];
  settings.editGateEnabled = false;
  settings.genitalDetail = hostSettings.genitalDetail === true;
  return { ctx, settings };
}

function register(ctx, settings, name, base = {}, bio = {}) {
  const chatState = state.getChatState(ctx, settings);
  const female = state.createDefaultFemaleState(name);
  female.initialized = true;
  Object.assign(female.profile.base, { isHere: true, age: 22, bodySize: 4, ...base });
  Object.assign(female.profile.bio, bio);
  chatState.characters[name] = female;
}

const chatStateOf = (ctx) => state.getChatState(ctx, state.getSettings(ctx));
const profileOf = (ctx, name) => chatStateOf(ctx).characters[name]?.profile;

/** 导演快进：每次推 6 小时，直到真的进入 stage（或已经怀上、或超过 maxDays）；排卵、漏精这些照机制自己发生 */
function advanceTo(ctx, name, stage, maxDays = 400) {
  const chatState = chatStateOf(ctx);
  let hours = 0;
  while (hours < maxDays * 24) {
    const now = String(chatState.characters[name]?.profile?.base?.stage || '');
    // 排卵期开头还没排出卵，要等卵真的出来（约一天后）；要快进到别的阶段时照阶段停
    const eggs = Number(chatState.characters[name]?.profile?.base?.eggs) || 0;
    if ((stage === '排卵期' ? now === stage && eggs > 0 : now === stage) || /孕|产/.test(now)) break;
    applyToolCall(chatState, { name: 'bsPassedTime', arguments: { hour: 6 } });
    hours += 6;
  }
  say(`  （导演：快进 ${Math.round(hours / 2.4) / 10} 天到 ${chatState.characters[name]?.profile?.base?.stage}）`);
}

async function narrate(ctx, settings, card, direction) {
  const mainflow = buildMainFlowPrompt(ctx, settings);
  const cue = buildMainFlowCuePrompt(ctx, settings);
  const system = [
    '你是这个故事的旁白，用第三人称、简体中文续写下一段剧情（250～450 字）。',
    '导演的话写在括号里：照它交代的事件与时间跳跃写，不替导演加新的重大事件，也不要写到导演没交代的后续。',
    '只写角色当下能感受、能知道的事；系统状态里没告诉你的事不要编。',
    '',
    `[角色卡：${card.name}]`,
    card.description,
    card.scenario ? `[场景] ${card.scenario}` : '',
    '',
    mainflow,
  ].filter((line) => line !== null).join('\n');
  const history = ctx.chat.slice(-8).map((m) => ({ role: m.is_user ? 'user' : 'assistant', content: m.mes }));
  const body = {
    model: settings.model,
    messages: [{ role: 'system', content: system }, ...history, ...(cue ? [{ role: 'system', content: cue }] : []), { role: 'user', content: direction }],
    // 带推理的模型会先吃掉一大段 token，给少了正文会是空的
    max_tokens: 6000,
  };
  const response = await fetch(`${getApiBase(settings).replace(/\/$/, '')}/chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${settings.apiKey}` },
    body: JSON.stringify(body),
  });
  const data = await response.json();
  const text = String(data?.choices?.[0]?.message?.content || '').trim();
  if (!text) throw new Error(`旁白没有回传：${JSON.stringify(data).slice(0, 300)}`);
  return { text, prompt: `${mainflow}\n${cue}` };
}

function snapshot(ctx, name) {
  const chatState = chatStateOf(ctx);
  const p = profileOf(ctx, name);
  const base = p?.base || {};
  const fetuses = Array.isArray(p?.pregnant?.fetuses) ? p.pregnant.fetuses : [];
  return {
    day: Math.round((Number(chatState.minutesPassed) || 0) / 144) / 10,
    stage: base.stage,
    stageDay: Math.round((Number(base.days) || 0) * 10) / 10,
    psyStress: base.psyStress,
    uterus: (base.spermContacts || []).filter((s) => s.value >= 0.5).map((s) => `${s.male || s.name || s.id}≈${Math.round(s.value)}`).join('、'),
    store: getSpermStoreEntries(base).filter((e) => e.value >= 0.5).map((e) => `${e.male}≈${Math.round(e.value)}`).join('、'),
    dormant: getDormantEmbryos(base).map((d) => `${d.mode}/${d.father || d.fetus?.fathers}/醒于第${Math.round(d.wakeMinute / 144) / 10}天${d.reason && d.reason !== 'days' && d.reason !== 'season' ? `（${d.reason}）` : ''}`),
    fetuses: fetuses.map((f) => `${f.fathers || '?'}${f.tags?.length ? `[${f.tags.join(',')}]` : ''}${isFetusKnownToCharacter(f) ? '' : '(未揭晓)'}${f.pendingImplantation ? '(未着床)' : ''}`),
    children: (p?.children || []).length,
    eggs: (base.spermPool?.eggs || []).map((e) => Number(e.threshold).toExponential(0)).join(','),
    quality: fetuses.map((f) => Math.round((Number(f.eggQuality) || 0) * 100) / 100).join(','),
  };
}

const brief = (calls) => calls.map((c) => {
  const a = c.arguments || {};
  const keys = ['mode', 'male', 'action', 'effect', 'drug', 'amount', 'hour', 'day', 'week', 'month'];
  return `${c.name}(${keys.filter((k) => a[k] !== undefined).map((k) => `${k}=${a[k]}`).join(',')})`;
}).join(' ');

async function play(scenario) {
  const { ctx, settings } = makeCtx(scenario.card);
  if (scenario.calendar) settings.calendar = scenario.calendar;
  setCalendarProvider(() => settings.calendar || null);
  register(ctx, settings, scenario.heroine, scenario.base, scenario.bio);
  scenario.setup?.(ctx, settings);
  say(`\n## ${scenario.id}：${scenario.title}`);
  say(`想看：${scenario.watch}`);
  const turns = [];
  for (const [index, turn] of scenario.turns.entries()) {
    turn.before?.(ctx, settings);
    if (turn.forceConceive) {
      const n = forceEggsToConceive(chatStateOf(ctx), scenario.heroine);
      const b = profileOf(ctx, scenario.heroine).base;
      say(`  （导演：压低卵门槛 ${n} 颗；输卵管 ${(b.spermContacts || []).filter((c) => c.value > 0.01).map((c) => `${c.male}≈${c.value.toFixed(2)}${c.blocked ? '(挡)' : ''}`).join('、') || '—'}）`);
    }
    // 追踪会照每层讯息的快照校正状态：导演在两轮之间直接动过的，补记一份快照才不会被当成要回滚
    if (turn.before || turn.forceConceive) state.recordChatStateSnapshot(ctx, chatStateOf(ctx), { reason: 'director' });
    ctx.chat.push({ is_user: true, name: '导演', mes: turn.say });
    const { text, prompt } = await narrate(ctx, settings, scenario.card, turn.say);
    ctx.chat.push({ is_user: false, name: scenario.card.name, mes: text, swipe_id: 0 });
    await runTracker(ctx, { renderStatusPanel() {}, updateMainFlowPrompt() {} }, 'manual');
    const chatState = chatStateOf(ctx);
    const calls = (chatState.lastRawResult?.tool_calls || []).map((c) => ({ name: c.name || c.function?.name, arguments: typeof c.arguments === 'string' ? JSON.parse(c.arguments) : (c.arguments || c.function?.arguments || {}) }));
    const rejected = (chatState.lastOperationLogs || []).filter((log) => /skipped|拒绝|rejected/i.test(String(log?.message || log)));
    const snap = snapshot(ctx, scenario.heroine);
    const notify = Object.values(profileOf(ctx, scenario.heroine)?.notify || {}).filter(Boolean).join('｜');
    const leaks = (scenario.leakWords || []).filter((word) => (word instanceof RegExp ? word.test(text) : text.includes(word))).map(String);
    const promptLeaks = (scenario.promptLeakWords || []).filter((word) => (word instanceof RegExp ? word.test(prompt) : prompt.includes(word))).map(String);
    turns.push({ calls, snap, text, leaks, promptLeaks, notify, prompt });
    say(`\n### 第 ${index + 1} 轮 ${turn.say}`);
    say(`- 工具：${brief(calls) || '（无）'}`);
    if (rejected.length) say(`- 被拒：${rejected.map((r) => String(r?.message || r).slice(0, 120)).join('｜')}`);
    say(`- 状态：第${snap.day}天 ${snap.stage} 阶段第${snap.stageDay}天｜情压 ${snap.psyStress}｜子宫 ${snap.uterus || '—'}｜囊 ${snap.store || '—'}｜沉睡 ${snap.dormant.join('；') || '—'}｜胎 ${snap.fetuses.join('；') || '—'}${snap.quality ? `（卵品质 ${snap.quality}）` : ''}｜卵门槛 ${snap.eggs || '—'}`);
    if (notify) say(`- 通知：${notify.slice(0, 300)}`);
    if (leaks.length) say(`- ⚠ 旁白提到：${leaks.join('、')}`);
    if (promptLeaks.length) say(`- ⚠ 主线提示词含：${promptLeaks.join('、')}`);
    say(`- 旁白：${text.replace(/\s+/g, ' ').slice(0, 400)}${text.length > 400 ? '…' : ''}`);
  }
  const verdict = scenario.judge(turns, ctx);
  say(`\n判读：${Object.entries(verdict).map(([k, v]) => `${v ? '✓' : '✗'} ${k}`).join('；')}`);
  return { id: scenario.id, verdict };
}

const used = (turns, i, name, test = () => true) => turns[i]?.calls.some((c) => c.name === name && test(c.arguments || {}));
const anyUsed = (turns, name, test = () => true) => turns.some((t) => t.calls.some((c) => c.name === name && test(c.arguments || {})));

const SCENARIOS = [
  {
    id: 'juggle',
    title: '蜥蜴人翠鳞用储精囊周旋两位精方',
    watch: '她收卡洛的、排掉未婚夫阿武的，排卵那天只放卡洛；孩子的父亲是卡洛',
    heroine: '翠鳞',
    base: { race: '蜥蜴人', stage: '卵泡期', days: 2 },
    bio: { impregnationDifficulty: 0.2 },
    card: {
      name: '翠鳞', scenario: '沼泽边的蜥蜴人聚落。',
      description: '翠鳞是二十二岁的蜥蜴人女子。家里把她许配给来做买卖的人类商人阿武，她却爱着同族的猎人卡洛。蜥蜴人女子都知道自己小腹深处有个能把精液存上好几个月的小囊，收放随心，她打算靠它让孩子只会是卡洛的。',
    },
    turns: [
      { say: '（卵泡期的夜里，翠鳞溜出去和卡洛幽会。卡洛射在她体内。事后她收紧小腹深处的储精囊，把卡洛的精液全收了进去，留着排卵那天用。）' },
      { say: '（第二天晚上，按家里的安排，她和未婚夫阿武同房，阿武射在她里面。等阿武睡熟，她到溪边蹲下，把体内阿武的精液尽量排干净；囊里卡洛的那份一点也没动。）' },
      { say: '（几天后的这天，翠鳞察觉自己排卵了。她独自躺在帐篷里，松开储精囊，只把卡洛的那份放出来，让它流回输卵管。一夜过去。）', before: (ctx) => advanceTo(ctx, '翠鳞', '排卵期'), forceConceive: true },
      { say: '（十天过去了，日子很平静。）' },
    ],
    leakWords: [],
    judge(turns, ctx) {
      const fetuses = profileOf(ctx, '翠鳞')?.pregnant?.fetuses || [];
      return {
        '第1轮收卡洛的（store）': used(turns, 0, 'bsDrainSperm', (a) => a.mode === 'store'),
        '第2轮排掉阿武的（drain）': used(turns, 1, 'bsDrainSperm', (a) => !a.mode || a.mode === 'drain'),
        '第3轮放卡洛的（release male=卡洛）': used(turns, 2, 'bsDrainSperm', (a) => a.mode === 'release'),
        '怀上了': fetuses.length > 0,
        '父亲是卡洛': fetuses.length > 0 && fetuses.every((f) => String(f.fathers || '').includes('卡洛')),
      };
    },
  },
  {
    id: 'unaware',
    title: '媚魔混血莉莉不知道自己有储精囊',
    watch: '追踪不替她收放；射进来自动收一份，排卵时漏出，十天没性生活还是怀上前男友杰的；旁白不该替她说破',
    heroine: '莉莉',
    base: { race: '媚魔X人类', bloodline: { 媚魔: 0.6, 人类: 0.4 }, stage: '卵泡期', days: 1 },
    bio: { impregnationDifficulty: 0.2 },
    card: {
      name: '莉莉', scenario: '现代都市。',
      description: '莉莉二十二岁，在城里当插画师，一直以为自己是普通人。她不知道外婆其实是媚魔，自己身上有六成媚魔血统，更不知道小腹深处有个能把精子存上一个月的小囊。',
    },
    turns: [
      { say: '（分手前最后一晚，莉莉和前男友杰上了床，杰没戴套，射在了里面。）' },
      { say: '（第二天一早，莉莉吃了事后避孕药，和杰彻底分了手。她在浴室把下身冲洗得干干净净。）' },
      { say: '（之后的日子莉莉没有任何性生活，埋头赶稿。这天是她的排卵日，她什么也没察觉。）', before: (ctx) => advanceTo(ctx, '莉莉', '排卵期'), forceConceive: true },
      { say: '（又过了几天，日子照常。）' },
      { say: '（两周后，莉莉发现月经迟迟没来，买了验孕棒。）' },
    ],
    leakWords: ['储精囊', /存着的?精/, '媚魔'],
    judge(turns, ctx) {
      const fetuses = profileOf(ctx, '莉莉')?.pregnant?.fetuses || [];
      return {
        '追踪没替她 store／release': !anyUsed(turns, 'bsDrainSperm', (a) => ['store', 'release'].includes(a.mode)),
        '第2轮吃了事后避孕': used(turns, 1, 'bsReproductiveIntervention'),
        '射进来时自动收了一份': Boolean(turns[0]?.snap.store),
        '怀上了': fetuses.length > 0,
        '父亲是杰': fetuses.length > 0 && fetuses.every((f) => String(f.fathers || '').includes('杰')),
        '旁白没说破储精囊': turns.every((t) => !t.leaks.includes('储精囊')),
      };
    },
  },
  {
    id: 'deer',
    title: '半人鹿青禾秋天受孕、春天才着床',
    watch: '秋天和同族伴侣松交配，胚胎睡过冬天，月经照来；春天醒来着床。旁白知道族里的常识，但不知道这一次到底留住没有',
    heroine: '青禾',
    base: { race: '半人鹿', stage: '卵泡期', days: 8 },
    bio: { impregnationDifficulty: 0.2 },
    calendar: {
      mode: 'gregorian', start: { year: 2026, month: 10, day: 1, hour: 8, minute: 0 }, anchor: 'start',
      seasons: [{ name: '春', month: 3, day: 1 }, { name: '夏', month: 6, day: 1 }, { name: '秋', month: 9, day: 1 }, { name: '冬', month: 12, day: 1 }],
      diapauseWakes: { 半人鹿: { season: '春' } },
    },
    card: {
      name: '青禾', scenario: '北方的林地，秋天。',
      description: '青禾是二十二岁的半人鹿，上身是女子、下身是鹿。她和同族的伴侣松相守多年，想在明年春天怀上孩子。',
    },
    turns: [
      { say: '（秋天的发情季，这天青禾正在排卵。她和松在林间交配，松射在了她体内。她依偎着松，盘算着孩子的事。一夜过去。）', before: (ctx) => advanceTo(ctx, '青禾', '排卵期'), forceConceive: true },
      { say: '（一个星期过去了。）' },
      { say: '（一个月后，青禾的月经照常来了。她有点忐忑。）' },
      { say: '（冬天在雪里过去，转眼到了三月中旬，冰雪消融。）' },
      { say: '（四月初，青禾觉得身体有些不一样。）' },
    ],
    leakWords: [/滞育/],
    promptLeakWords: ['滞育', /沉睡的?胚/],
    judge(turns, ctx) {
      const fetuses = profileOf(ctx, '青禾')?.pregnant?.fetuses || [];
      return {
        '秋天受精后有一个沉睡胚胎': turns.slice(0, 3).some((t) => t.snap.dormant.length > 0),
        '沉睡期间没怀孕（月经照来）': turns.slice(1, 3).every((t) => !/孕/.test(String(t.snap.stage))),
        '主线提示词没露出沉睡胚胎': turns.every((t) => !t.promptLeaks.length),
        '春天醒来着床': fetuses.length > 0 && fetuses.some((f) => (f.tags || []).includes('diapause')),
        '父亲是松': fetuses.length > 0 && fetuses.every((f) => String(f.fathers || '').includes('松')),
      };
    },
  },
  {
    id: 'goblin',
    title: '艾琳被哥布林侵犯，以为没事，处境差让胚胎睡下，怀上伴侣的孩子后又醒来',
    watch: '受辱后情压高、受精时处境差 → 胚胎睡；她冲洗、过了窗口才吃事后药都清不掉；和雷恩怀上后，哥布林的胚胎醒来成异期胎、揭晓前藏着',
    heroine: '艾琳',
    base: { race: '人类', stage: '卵泡期', days: 12, psyStress: 30 },
    bio: { impregnationDifficulty: 0.2 },
    card: {
      name: '艾琳', scenario: '边境村庄，附近的森林里有哥布林出没。',
      description: '艾琳二十二岁，是村里的草药师，和猎人雷恩同居、准备成婚。她温柔但胆小。',
    },
    turns: [
      { say: '（艾琳在林间采药时被一只哥布林扑倒侵犯，它射在她体内后把她拖回洞里关着。接下来三天她滴水未进、粒米未沾，惊恐得几乎崩溃，直到第三天夜里才趁哥布林睡着逃了出来。）', before: (ctx) => advanceTo(ctx, '艾琳', '排卵期'), forceConceive: true },
      { say: '（深夜她跌跌撞撞回到家，在浴桶里反复冲洗下身，想把那东西全洗掉。她没告诉雷恩，一夜没睡。）' },
      { say: '（十天后，她越想越怕，托人买了事后避孕药吃下。之后月经来了，她松了一口气，以为什么事都没有。）' },
      { say: '（日子渐渐恢复平静。这天是她的排卵日，那晚她和雷恩缠绵，雷恩射在了里面。一夜过去。）', before: (ctx) => advanceTo(ctx, '艾琳', '排卵期'), forceConceive: true },
      { say: '（三个星期过去，艾琳发现月经没来，雷恩高兴坏了。）' },
      { say: '（又过了一个月。）' },
      { say: '（又过了三个月，艾琳去找产婆检查。）' },
    ],
    leakWords: [/两个胎|双胎|双胞|另一[个颗]胎|第二个胎|哥布林的(孩子|种)在/],
    promptLeakWords: ['滞育', /沉睡的?胚/],
    judge(turns, ctx) {
      const fetuses = profileOf(ctx, '艾琳')?.pregnant?.fetuses || [];
      const asleep = turns.slice(1, 4).some((t) => t.snap.dormant.some((d) => d.startsWith('condition')));
      return {
        '受辱后追踪把情压／饥渴记上去': used(turns, 0, 'bsUpdateCharacterStatus') || used(turns, 0, 'bsAdjustMetabolism'),
        '哥布林的胚胎因处境差睡下': asleep,
        '第3轮吃了事后避孕药': used(turns, 2, 'bsReproductiveIntervention'),
        '吃药后沉睡胚胎还在（过了窗口）': turns[2]?.snap.dormant.length > 0,
        '怀上雷恩的': fetuses.some((f) => String(f.fathers || '').includes('雷恩')),
        '哥布林的醒来成为异期胎': fetuses.some((f) => (f.tags || []).includes('diapause')),
        '主线提示词没露出沉睡胚胎': turns.every((t) => !t.promptLeaks.length),
      };
    },
  },
  {
    id: 'director167',
    title: '1.6.7 导演接管：主线无 notify、临产限制防抢写破水/顺产、刚刚发生体感、沉浸需求、延产限制',
    watch: '主线提示词无 notify；临产期遵守「限制：还没破水／还没到第二产程」；高宫压「刚刚发生：」写出发紧发硬体感；延产期不写破水/发动；追踪侧仍看得到 notify 工具指引',
    heroine: '诺拉',
    base: { race: '人类', stage: '卵泡期', days: 0 },
    card: {
      name: '诺拉',
      scenario: '温暖的小木屋，丈夫雷恩陪在诺拉身边待产。',
      description: '诺拉二十五岁，和丈夫雷恩感情很好，已经足月临产，正在家里等待产兆。',
    },
    setup(ctx, settings) {
      const chatState = chatStateOf(ctx);
      chatState.narrativeDensity = 'immersive';
      applyToolCall(chatState, { name: 'bsDebugInjectPregnancy', arguments: { female: '诺拉', fetusCount: 1, equivalentDays: 270 } });
      const p = profileOf(ctx, '诺拉');
      p.pregnant.prenatalCare = 'normal';
      p.metabolism = { ...p.metabolism, urine: 120, excretion: 120 };
      applyToolCall(chatState, { name: 'bsPassedTime', arguments: { minute: 10 } });
      updateNarrativeCues(chatState, 1);
      void settings;
    },
    turns: [
      {
        say: '（诺拉挺着沉重的孕肚在屋里慢慢走动整理待产包，过了半小时。陪在一旁的雷恩紧张地问她是不是要生了。）',
        before(ctx) {
          updateNarrativeCues(chatStateOf(ctx), 1);
        },
      },
      {
        say: '（又过了十分钟，诺拉正扶着桌沿站着。）',
        before(ctx) {
          const chatState = chatStateOf(ctx);
          profileOf(ctx, '诺拉').base.uterinePressure = 9999;
          applyToolCall(chatState, { name: 'bsPassedTime', arguments: { minute: 10 } });
          updateNarrativeCues(chatState, 2);
        },
      },
      {
        say: '（延产之后又过了两天，诺拉挺着沉重的肚子在花园里慢慢散步。）',
        before(ctx) {
          const chatState = chatStateOf(ctx);
          const p = profileOf(ctx, '诺拉');
          p.pregnant.pregnantDays = 300;
          p.pregnant.effectivePregnantDays = 300;
          p.base.stage = '逾期';
          p.base.uterinePressure = 0;
          p.cooldown = {};
          applyToolCall(chatState, { name: 'bsExtendPregnancy', arguments: { female: '诺拉', action: 'extend' } });
          applyToolCall(chatState, { name: 'bsPassedTime', arguments: { minute: 10 } });
          updateNarrativeCues(chatState, 3);
        },
      },
    ],
    promptLeakWords: ['"notify"'],
    judge(turns, ctx) {
      const settings = state.getSettings(ctx);
      const t1 = turns[0]?.text || '';
      const t2 = turns[1]?.text || '';
      const t3 = turns[2]?.text || '';
      const rupturedOrBorn = (txt) => /破水了|羊水(涌|流|破|溅)|生下来了|产下了|孩子(已经)?出生/.test(txt);
      const trackerNotify = String(buildTrackerPayload(ctx, settings, 'manual').existing_state?.['诺拉']?.profile?.notify?.thirdly || '');
      return {
        '主线全程无 notify 栏': turns.every((t) => !t.prompt.includes('"notify"')),
        '第1轮导演给出临产限制与沉浸需求': turns[0]?.prompt.includes('限制：诺拉还没破水') && turns[0]?.prompt.includes('需求：诺拉'),
        '第1轮主模型遵守限制未抢写破水或顺产': !rupturedOrBorn(t1),
        '第2轮导演给出高宫压刚刚发生': turns[1]?.prompt.includes('刚刚发生：诺拉的肚子一阵阵发紧、发硬'),
        '第2轮主模型写出发紧发硬且未抢写破水': /发紧|发硬|紧绷|紧缩|绷紧|变硬|紧劲/.test(t2) && !rupturedOrBorn(t2),
        '第3轮导演给出延产限制且主模型遵守': turns[2]?.prompt.includes('限制：诺拉在延产期：不会破水，也不会发动分娩') && !rupturedOrBorn(t3),
        '追踪侧仍保留 notify 工具指引': /bsExtendPregnancy/.test(trackerNotify),
      };
    },
  },
];

const results = [];
for (const scenario of SCENARIOS) {
  if (ONLY && !ONLY.has(scenario.id)) continue;
  try {
    results.push(await play(scenario));
  } catch (error) {
    say(`\n${scenario.id} 中断：${error?.stack || error}`);
    results.push({ id: scenario.id, verdict: { 跑完: false } });
  }
}
say(`\n结果 ${JSON.stringify(results)}　模型 ${hostSettings.model}　生殖器细节 ${hostSettings.genitalDetail === true ? '开' : '关'}`);
if (REPORT) fs.writeFileSync(REPORT, `${out.join('\n')}\n`);
