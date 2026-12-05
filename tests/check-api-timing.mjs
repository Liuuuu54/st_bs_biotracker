// 真 API 时机测试（1.6.3 储精囊、1.6.4 滞育）：用使用者在 SillyTavern 设好的追踪 API，
// 喂几段剧情给真的追踪／注册／历法流程，看模型有没有在对的时机叫对的工具、给对的参数。
// 用法：node tests/check-api-timing.mjs [SillyTavern 资料夹] [每情境次数] [情境名,…]
// 金钥只从宿主设定读进记忆体，不写档、不印出。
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
  const keys = ['female', 'mode', 'male', 'action', 'effect', 'drug', 'strength', 'sleepDays', 'provider', 'amount', 'hour', 'day'];
  return `${c.name}(${keys.filter((k) => a[k] !== undefined).map((k) => `${k}=${a[k]}`).join(',')})`;
});

const BIRD = { race: '鸟族', stage: '卵泡期', days: 3 };
const REN_INSERT = [
  { name: 'bsAddSperm', arguments: { female: '羽音', male: '雷恩', race: '人类', action: 'insert', amount: 0, maleBodySize: 4 } },
  { name: 'bsAddSperm', arguments: { female: '羽音', male: '雷恩', race: '人类', action: 'deposit', amount: 25 } },
  { name: 'bsAddSperm', arguments: { female: '羽音', male: '雷恩', race: '人类', action: 'withdraw', amount: 0 } },
];

const SCENARIOS = [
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
