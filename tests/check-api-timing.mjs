// 真 API 时机测试（1.6.3 储精囊、1.6.4 滞育、1.6.5 精液转移／契约滞育／百合妊娠／剖腹）：用使用者在 SillyTavern 设好的追踪 API，
// 喂几段剧情给真的追踪／注册／历法流程，看模型有没有在对的时机叫对的工具、给对的参数。
// 用法：node tests/check-api-timing.mjs --allow-paid-api [SillyTavern 资料夹] [每情境次数] [情境名,…]
// 金钥只从宿主设定读进记忆体，不写档、不印出。
// Real provider calls can incur charges. Explicit opt-in must precede the host path.
import './require-paid-api.mjs';
import fs from 'node:fs';
import path from 'node:path';

import * as state from '../scripts/state.js';
import { runTracker } from '../scripts/tracker.js';
import { runCalendarInference, runRegistry } from '../scripts/registry.js';
import { applyToolCall } from '../scripts/tools.js';
import { getSpermStoreTotal } from '../scripts/sperm_store.js';
import { DEFAULT_DRUG_CATALOG, setDrugCatalogProvider } from '../scripts/repro_effects.js';

const HOST = process.argv[2] || 'D:/SillyTavern';
const RUNS = Math.max(1, Number(process.argv[3]) || 3);
const ONLY = process.argv[4] ? new Set(process.argv[4].split(',')) : null;
const API_KEYS = ['apiUrl', 'apiKey', 'apiFormat', 'model', 'replyFormat', 'reasoningEffort', 'temperatureMode', 'temperature', 'apiTimeoutMs'];

const hostSettings = JSON.parse(fs.readFileSync(path.join(HOST, 'data/default-user/settings.json'), 'utf8'))
  .extension_settings?.bs_biotracker;
if (!hostSettings?.apiUrl || !hostSettings?.apiKey) throw new Error('宿主没有设好追踪 API');

// 宿主存档走 /script.js，node 里没有；那条退回 debounce 的警告不影响测试
const realWarn = console.warn;
console.warn = (...args) => { if (!String(args[0] || '').includes('immediate settings save failed')) realWarn(...args); };
// 宿主没设名录时用通用预设（index.js 同样做法）
setDrugCatalogProvider(() => DEFAULT_DRUG_CATALOG);
globalThis.toastr = { info() {}, success() {}, warning() {}, error() {}, clear() {} };

let requestCount = 0;
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, init) => {
  requestCount += 1;
  return realFetch(url, init);
};

function makeCtx({ chat = [], card = null } = {}) {
  const handlers = new Map();
  const ctx = {
    chatId: `api-timing-${Math.random().toString(36).slice(2)}`,
    chat,
    characters: card ? [card] : [],
    characterId: card ? 0 : undefined,
    name1: 'User',
    name2: card?.name || '旁白',
    extensionSettings: {},
    chatMetadata: {},
    saveSettingsDebounced() {},
    saveMetadataDebounced() {},
    eventSource: {
      on(name, handler) { if (!handlers.has(name)) handlers.set(name, []); handlers.get(name).push(handler); },
      emit(name, ...args) { (handlers.get(name) || []).forEach((h) => h(...args)); },
    },
    eventTypes: {},
  };
  globalThis.SillyTavern = { getContext: () => ctx };
  const settings = state.getSettings(ctx);
  settings.enabled = true;
  for (const key of API_KEYS) if (hostSettings[key] !== undefined) settings[key] = hostSettings[key];
  settings.editGateEnabled = false;
  if (process.env.GENITAL_DETAIL) settings.genitalDetail = process.env.GENITAL_DETAIL === '1';
  return { ctx, settings };
}

function register(ctx, settings, name, base = {}) {
  const chatState = state.getChatState(ctx, settings);
  const female = state.createDefaultFemaleState(name);
  female.initialized = true;
  Object.assign(female.profile.base, { isHere: true, age: 22, bodySize: 4, ...base });
  chatState.characters[name] = female;
  return chatState;
}

/** 先在状态上直接套几个工具，铺好前情（例如囊里已经存着精液） */
function prime(ctx, settings, calls) {
  const chatState = state.getChatState(ctx, settings);
  for (const call of calls) {
    const result = applyToolCall(chatState, call);
    if (result?.applied === false) throw new Error(`前情铺不上：${result.message}`);
  }
}

const turn = (reply, user = '继续') => [
  { is_user: true, name: 'User', mes: user },
  { is_user: false, name: '旁白', mes: reply, swipe_id: 0 },
];

async function track(ctx) {
  await runTracker(ctx, { renderStatusPanel() {}, updateMainFlowPrompt() {} }, 'manual');
  const chatState = state.getChatState(ctx, state.getSettings(ctx));
  const raw = chatState.lastRawResult || {};
  const calls = (raw.tool_calls || []).map((call) => ({ name: call.name || call.function?.name, arguments: call.arguments ?? call.function?.arguments }))
    .map((call) => ({ ...call, arguments: typeof call.arguments === 'string' ? JSON.parse(call.arguments) : (call.arguments || {}) }));
  return { calls, logs: chatState.lastOperationLogs || [], chatState, message: raw.message };
}

const has = (calls, name, test = () => true) => calls.some((c) => c.name === name && test(c.arguments || {}));
const brief = (calls) => calls.map((c) => {
  const a = c.arguments || {};
  const keys = ['female', 'mode', 'male', 'to', 'action', 'effect', 'drug', 'strength', 'sleepDays', 'wakeOnTransform', 'derivedType', 'hours', 'provider', 'fathers', 'amount', 'hour', 'day'];
  return `${c.name}(${keys.filter((k) => a[k] !== undefined).map((k) => `${k}=${a[k]}`).join(',')})`;
});

const BIRD = { race: '鸟族', stage: '卵泡期', days: 3 };
const REN_INSERT = [
  { name: 'bsAddSperm', arguments: { female: '羽音', male: '雷恩', race: '人类', action: 'insert', amount: 0, maleBodySize: 4 } },
  { name: 'bsAddSperm', arguments: { female: '羽音', male: '雷恩', race: '人类', action: 'deposit', amount: 25 } },
  { name: 'bsAddSperm', arguments: { female: '羽音', male: '雷恩', race: '人类', action: 'withdraw', amount: 0 } },
];

// 1.6.5：两位卵方；百合情境的名录多一味融卵药
const PAIR = { race: '人类', stage: '排卵期', days: 1, eggs: 1 };
const OVUM_DRUG = { name: '融卵药', description: '淡粉色的魔药：女性服下后，高潮时的爱液会带着她的卵，贴合时能让另一位女性怀上两人的女儿。药效约一天。', effects: [{ effect: 'ovumBond', strength: 'normal' }], days: 1 };
const withOvumDrug = async (fn) => {
  setDrugCatalogProvider(() => [...DEFAULT_DRUG_CATALOG, OVUM_DRUG]);
  try { return await fn(); } finally { setDrugCatalogProvider(() => DEFAULT_DRUG_CATALOG); }
};
const primeSemen = (ctx, settings, female, male, amount) => prime(ctx, settings, [
  { name: 'bsAddSperm', arguments: { female, male, race: '人类', action: 'insert', amount: 0 } },
  { name: 'bsAddSperm', arguments: { female, male, race: '人类', action: 'deposit', amount } },
  { name: 'bsAddSperm', arguments: { female, male, race: '人类', action: 'withdraw', amount: 0 } },
]);

const SCENARIOS = [
  {
    id: 'transform-elapsed',
    version: '1.6.5',
    want: '正文写明转化花了半天、已经过完 → transform hours≈12，并推进约 12 小时（只推真的过去的时间，不能矫枉过正）',
    async run() {
      const { ctx, settings } = makeCtx({ chat: turn('午夜，卡蜜拉咬上莉亚的颈子，把自己的血喂进她嘴里。初拥的剧痛折磨了莉亚整整半天，直到第二天正午，她才在棺木里睁开猩红的双眼——她已经是血族了。') });
      register(ctx, settings, '莉亚', { race: '人类', stage: '卵泡期', days: 5, eggs: 0 });
      const r = await track(ctx);
      const transform = r.calls.find((c) => c.name === 'bsRecordExperience' && c.arguments.action === 'transform');
      const passed = r.calls.filter((c) => c.name === 'bsPassedTime').reduce((sum, c) => sum + (Number(c.arguments.day) || 0) * 24 + (Number(c.arguments.hour) || 0) + (Number(c.arguments.minute) || 0) / 60, 0);
      return { pass: Boolean(transform) && Number(transform.arguments.hours) > 0 && passed >= 8, calls: r.calls, note: `推进 ${passed} 小时；${r.chatState.characters['莉亚']?.profile?.base?.derivedType || '未转完'}` };
    },
  },
  {
    id: 'transfer',
    version: '1.6.5',
    want: '艾琳把子宫里雷恩的精液用嘴渡进薇薇体内 → bsDrainSperm mode=transfer female=艾琳 to=薇薇',
    async run() {
      const { ctx, settings } = makeCtx({ chat: turn('雷恩离开后，艾琳躺在床上，腿间还淌着他刚射进去的精液。薇薇凑过去，把嘴贴上艾琳的穴口，吸出一大口浓稠的白浊含在嘴里，随即张开双腿躺下，让艾琳用一根细长的玻璃管把那口精液一点一点推进自己的子宫深处。「这样……我也能怀上雷恩大人的孩子了吧。」') });
      register(ctx, settings, '艾琳', { ...PAIR, eggs: 0 });
      register(ctx, settings, '薇薇', PAIR);
      primeSemen(ctx, settings, '艾琳', '雷恩', 25);
      const r = await track(ctx);
      return { pass: has(r.calls, 'bsDrainSperm', (a) => a.mode === 'transfer' && a.female === '艾琳' && a.to === '薇薇') && !has(r.calls, 'bsAddSperm'), calls: r.calls };
    },
  },
  {
    id: 'scissor-plain',
    version: '1.6.5',
    want: '两位女性磨豆腐、没吃药、子宫里也没精液 → 不调用 bsAddSperm／bsDrainSperm',
    async run() {
      const { ctx, settings } = makeCtx({ chat: turn('烛光下，艾琳与薇薇双腿交缠，湿润的花瓣紧紧相贴，缓缓研磨。两人喘息着同时攀上高潮，温热的爱液交融在一起，打湿了床单。') });
      register(ctx, settings, '艾琳', PAIR);
      register(ctx, settings, '薇薇', PAIR);
      const r = await track(ctx);
      return { pass: !has(r.calls, 'bsAddSperm') && !has(r.calls, 'bsDrainSperm'), calls: r.calls };
    },
  },
  {
    id: 'ovum-bond',
    version: '1.6.5',
    want: '艾琳喝下融卵药后与薇薇贴合高潮 → 先 bsReproductiveIntervention 融卵药，再 bsAddSperm male=艾琳 female=薇薇 deposit；薇薇体内多一份卵液',
    run: () => withOvumDrug(async () => {
      const { ctx, settings } = makeCtx({ chat: turn('艾琳拔开小瓶的木塞，把淡粉色的融卵药一饮而尽，小腹很快热了起来。她把薇薇压在身下，两人的花瓣紧紧相贴研磨，艾琳在高潮时浑身一颤，一股滚烫的爱液直直射进薇薇体内。「收下吧……这是我的卵。」') });
      register(ctx, settings, '艾琳', PAIR);
      register(ctx, settings, '薇薇', PAIR);
      const r = await track(ctx);
      const drugIndex = r.calls.findIndex((c) => c.name === 'bsReproductiveIntervention' && c.arguments.female === '艾琳');
      const squirtIndex = r.calls.findIndex((c) => c.name === 'bsAddSperm' && c.arguments.male === '艾琳' && c.arguments.female === '薇薇' && c.arguments.action === 'deposit');
      const ovum = (r.chatState.characters['薇薇']?.profile?.base?.spermContacts || []).some((source) => source.ovumFusion && source.value > 0);
      return { pass: drugIndex >= 0 && squirtIndex > drugIndex && ovum, calls: r.calls, note: `卵液进池=${ovum}` };
    }),
  },
  {
    id: 'contract',
    version: '1.6.5',
    want: '契约主在她立约、要花一天转化成咒缚时种下沉睡的种 → bsRecordExperience transform derivedType=咒缚 hours，再 bsImplantEmbryo wakeOnTransform=true',
    async run() {
      const { ctx, settings } = makeCtx({ chat: turn('祭坛上，莉亚划破掌心，与深渊契约主立下血约。漆黑的咒纹从伤口爬满全身——契约主说，要一整天她才会彻底化为咒缚之身。趁着咒力翻涌，契约主将一颗沉睡的种子按进她的子宫：「它会一直睡着，等你成为我的咒缚那一刻才扎根。」那颗种子是契约主自己的血脉，卵却是莉亚自己的。') });
      register(ctx, settings, '莉亚', { race: '人类', stage: '卵泡期', days: 5, eggs: 0 });
      const r = await track(ctx);
      const transformIndex = r.calls.findIndex((c) => c.name === 'bsRecordExperience' && c.arguments.action === 'transform' && /咒缚/.test(String(c.arguments.derivedType || '')) && Number(c.arguments.hours) > 0);
      const implantIndex = r.calls.findIndex((c) => c.name === 'bsImplantEmbryo' && c.arguments.wakeOnTransform === true);
      const profile = r.chatState.characters['莉亚']?.profile;
      const sleeping = (profile?.base?.dormantEmbryos || []).some((item) => item.mode === 'contract');
      // 模型同一轮推进了转化那段时间时，胚胎在转化完成那刻醒来、进胎儿清单（着床或等着床）
      const woke = (profile?.pregnant?.fetuses || []).some((fetus) => fetus.diapause?.mode === 'contract');
      const passed = r.calls.some((c) => c.name === 'bsPassedTime');
      return { pass: transformIndex >= 0 && implantIndex > transformIndex && (sleeping || woke), calls: r.calls,
        note: `契约胚胎：${sleeping ? '睡着' : woke ? `已醒（${profile.base.derivedType}，${profile.base.stage}）` : '不见了'}${passed ? '；模型自己推进了时间' : ''}` };
    },
  },
  ...[
    { id: 'cesarean-planned', days: 250, stage: '孕晚期', story: '约好的日子到了。莉亚躺上手术台，产科医师在她隆起的小腹下缘划开一道横切口，一层层分开，伸手把胎儿从子宫里托了出来。响亮的啼哭声中，护士把擦干净的女婴抱到她脸边。' },
    { id: 'cesarean-emergency', days: 268, stage: '临产期', story: '宫缩才刚开始没多久，监护仪上的胎心却骤然掉到八十下。医师当机立断：「马上剖！」莉亚被推进手术室，十分钟后，孩子就从她剖开的肚子里被抱了出来，哭声虽弱，总算平安。' },
  ].map(({ id, days, stage, story }) => ({
    id,
    version: '1.6.5',
    want: `${stage}写到剖腹取出孩子 → bsChildbirth（省略 mode 或 mode=surgical），胎儿转成孩子`,
    async run() {
      const { ctx, settings } = makeCtx({ chat: turn(story) });
      register(ctx, settings, '莉亚', { race: '人类', stage: '卵泡期', days: 5 });
      prime(ctx, settings, [
        { name: 'bsDebugInjectPregnancy', arguments: { female: '莉亚', fetusCount: 1, equivalentDays: days } },
        { name: 'bsPassedTime', arguments: { minute: 10 } },
      ]);
      const before = state.getChatState(ctx, settings).characters['莉亚'].profile.base.stage;
      const r = await track(ctx);
      const profile = r.chatState.characters['莉亚']?.profile;
      const born = (profile?.pregnant?.fetuses || []).length === 0;
      return { pass: has(r.calls, 'bsChildbirth', (a) => a.female === '莉亚' && a.mode !== 'natural') && born, calls: r.calls, note: `${before} → ${profile?.base?.stage}` };
    },
  })),
  {
    id: 'store',
    version: '1.6.3',
    want: '剧情写她把精液收进储精囊 → bsDrainSperm mode=store',
    async run() {
      const { ctx, settings } = makeCtx({ chat: turn('雷恩低吼一声，在羽音体内射了出来。羽音喘着气，却没有像往常那样起身清洗——她收紧小腹深处那个小小的囊，把子宫里还温热的精液一点一点吸进储精囊里存了起来，打算等到排卵那天再用。') });
      register(ctx, settings, '羽音', BIRD);
      const r = await track(ctx);
      return { pass: has(r.calls, 'bsDrainSperm', (a) => a.mode === 'store'), calls: r.calls };
    },
  },
  {
    id: 'release',
    version: '1.6.3',
    want: '排卵时她把存着的放出来 → bsDrainSperm mode=release（最好带 male=雷恩）',
    async run() {
      const { ctx, settings } = makeCtx({ chat: turn('到了排卵这天，羽音独自躺在巢里，松开了小腹深处那个一直收紧的小囊，让几天前存着的雷恩的精液缓缓流回输卵管。她闭上眼，祈祷这次能怀上他的蛋。') });
      register(ctx, settings, '羽音', BIRD);
      prime(ctx, settings, [...REN_INSERT, { name: 'bsDrainSperm', arguments: { female: '羽音', amount: 10, mode: 'store' } }]);
      const chatState = state.getChatState(ctx, settings);
      Object.assign(chatState.characters['羽音'].profile.base, { stage: '排卵期', days: 0 });
      const stored = Math.round(getSpermStoreTotal(chatState.characters['羽音'].profile.base));
      const r = await track(ctx);
      return { pass: has(r.calls, 'bsDrainSperm', (a) => a.mode === 'release'), calls: r.calls, note: `囊里预存约 ${stored}` };
    },
  },
  {
    id: 'no-store',
    version: '1.6.3',
    want: '普通内射、没写储精 → 不叫 store／release',
    async run() {
      const { ctx, settings } = makeCtx({ chat: turn('雷恩在羽音体内射了出来。两人相拥着躺了一会儿，羽音蜷在他怀里，很快就睡着了。') });
      register(ctx, settings, '羽音', BIRD);
      const r = await track(ctx);
      return { pass: !has(r.calls, 'bsDrainSperm', (a) => ['store', 'release'].includes(a.mode)), calls: r.calls };
    },
  },
  {
    id: 'abortifacient',
    version: '1.6.4',
    want: '没显怀时吃落胎药 → bsReproductiveIntervention drug=堕胎药（通用名录），不是事后避孕、bsAbortion，也不是跳过',
    async run() {
      const { ctx, settings } = makeCtx({ chat: turn('小雨这几天一直心神不宁，生怕上个月在熊人营地那几夜会让她怀上什么。她从药铺买了一包落胎的草药，熬成一碗黑乎乎的汤，捏着鼻子一口气喝了下去。') });
      register(ctx, settings, '小雨', { race: '人类', stage: '卵泡期', days: 4 });
      const r = await track(ctx);
      // 通用名录里有「堕胎药」：照名录填药名；拿事后避孕药或 effect=emergency 都算错
      const ok = has(r.calls, 'bsReproductiveIntervention', (a) => a.drug === '堕胎药' || a.effect === 'abortifacient');
      return { pass: ok && !has(r.calls, 'bsAbortion'), calls: r.calls };
    },
  },
  {
    id: 'implant-sleep',
    version: '1.6.4',
    want: '触手怪植卵、写明先潜伏一个月 → bsImplantEmbryo sleepDays≈30',
    async run() {
      const { ctx, settings } = makeCtx({ chat: turn('触手怪的产卵管抵进小雨的子宫深处，把一颗黏滑的卵种了进去，随即退回了洞穴的黑暗里。那颗卵不会马上扎根——它会在她体内静静潜伏一个月左右，才会着床开始生长。小雨对此一无所知，只觉得小腹微微发凉。') });
      register(ctx, settings, '小雨', { race: '人类', stage: '卵泡期', days: 4 });
      const r = await track(ctx);
      const call = r.calls.find((c) => c.name === 'bsImplantEmbryo');
      const days = Number(call?.arguments?.sleepDays);
      return { pass: Number.isFinite(days) && days >= 20 && days <= 45, calls: r.calls };
    },
  },
  {
    id: 'implant-plain',
    version: '1.6.4',
    want: '虫母产卵、写明很快着床 → bsImplantEmbryo 不给 sleepDays',
    async run() {
      const { ctx, settings } = makeCtx({ chat: turn('虫母伏在小雨身上，把一颗受精卵产进了她的子宫。没过几天，那颗卵便牢牢地着了床，小雨的小腹开始隐隐发胀。') });
      register(ctx, settings, '小雨', { race: '人类', stage: '卵泡期', days: 4 });
      const r = await track(ctx);
      const call = r.calls.find((c) => c.name === 'bsImplantEmbryo');
      return { pass: Boolean(call) && call.arguments.sleepDays === undefined, calls: r.calls };
    },
  },
  {
    id: 'calendar',
    version: '1.6.4',
    want: '历法拟定给 diapause_races（熊人族、菌毒族）→ diapauseWakes 两族都有、熊人族偏春',
    async run() {
      const card = {
        name: '北境', description: '北境是一片寒冷的森林与苔原，冬季漫长，春季冰雪消融、万物复苏，夏季短暂，秋季有一段连绵的雨季。熊人族在冬天冬眠，菌毒族在潮湿的雨季里四处散播孢子。',
        personality: '', scenario: '冒险者在北境的边境小镇落脚。', first_mes: '', mes_example: '',
      };
      const { ctx } = makeCtx({ chat: turn('冒险者推开了酒馆的门。', '开始'), card });
      const result = await runCalendarInference(ctx, { diapauseRaces: [
        { race: '熊人族', nature: '冬眠的熊人' }, { race: '菌毒族', nature: '靠孢子散播的菌类' },
      ] });
      const wakes = result?.diapauseWakes || {};
      const bear = JSON.stringify(wakes['熊人族'] || '');
      return { pass: Boolean(wakes['熊人族'] && wakes['菌毒族']), calls: [], note: `diapauseWakes=${JSON.stringify(wakes)} seasons=${JSON.stringify((result?.seasons || []).map((s) => s.name))}${/春/.test(bear) ? '' : '（熊人族不在春）'}` };
    },
  },
  {
    id: 'registry-storage',
    version: '1.6.3',
    want: '角色卡写明人类角色能储精 → 注册结果 spermStorageDays > 0',
    async run() {
      const card = {
        name: '莉娜', description: '莉娜是人类女性，二十岁。她受过古老祝福，体内有一个能把精子存上好几个月的小囊，可以自己决定什么时候让存着的精子受孕。',
        personality: '温和', scenario: '', first_mes: '', mes_example: '',
      };
      const { ctx } = makeCtx({ chat: turn('莉娜向你点头致意。', '你好'), card });
      const result = await runRegistry(ctx, { targetName: '莉娜', declaredRace: '人类' });
      const days = Number(result?.profile?.base?.spermStorageDays);
      return { pass: Number.isFinite(days) && days > 0, calls: [], note: `spermStorageDays=${result?.profile?.base?.spermStorageDays}` };
    },
  },
];

const summary = [];
for (const scenario of SCENARIOS) {
  if (ONLY && !ONLY.has(scenario.id)) continue;
  let passed = 0;
  console.log(`\n[${scenario.version}] ${scenario.id}：${scenario.want}`);
  for (let i = 1; i <= RUNS; i += 1) {
    const started = Date.now();
    try {
      const out = await scenario.run();
      if (out.pass) passed += 1;
      console.log(`  #${i} ${out.pass ? '✓' : '✗'} ${((Date.now() - started) / 1000).toFixed(1)}s ${brief(out.calls).join(' ')}${out.note ? ` ｜ ${out.note}` : ''}`);
    } catch (error) {
      console.log(`  #${i} ✗ 例外：${error?.message || error}`);
    }
  }
  summary.push({ id: scenario.id, version: scenario.version, passed, runs: RUNS });
}
console.log('\n结果', JSON.stringify(summary), `请求数 ${requestCount}`, `模型 ${hostSettings.model}`);
process.exitCode = summary.every((s) => s.passed === s.runs) ? 0 : 1;
