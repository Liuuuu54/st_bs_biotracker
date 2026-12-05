// 1.6.3 储精囊：射进来自动收一小份；bsDrainSperm 的 store／release 两个方向；只照卵方的半衰期衰减，
// 存着的月经、排精都带不走，放回子宫才跟一般精液一样；放出来的照常受精并记下是多久以前存的；孕中期起封住。
import assert from 'node:assert/strict';
import test from 'node:test';
import * as state from '../scripts/state.js';
import { applyToolCall, isSpermStoreOpen } from '../scripts/tools.js';
import { enablePooledConception } from '../scripts/pooled_reproduction.js';
import { normalizeSireRecord } from '../scripts/sires.js';
import { SPERM_STORE_AUTO_SHARE, SPERM_STORE_CAPACITY, SPERM_STORE_LEAK_RATE_BOOST, getSpermStorageDays, getSpermStoreCapacity, getSpermStoreTotal } from '../scripts/sperm_store.js';
import { getRacePhysiologyProfile } from '../scripts/race_config.js';

const call = (chat, name, args) => applyToolCall(chat, { name, arguments: args });
const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `${a} != ${b}`);

function fixture({ storageDays = 7, race = '人类', eggs = 1, threshold = 0.08 } = {}) {
  const chat = state.createEmptyChatState();
  const mother = state.createDefaultFemaleState('母方');
  mother.initialized = true;
  Object.assign(mother.profile.base, { age: 24, race, bodySize: 4, stage: '卵泡期', days: 3, eggs });
  if (storageDays !== null) mother.profile.base.spermStorageDays = storageDays;
  mother.profile.cooldown.naturalOvulationUsed = true;
  chat.characters['母方'] = mother;
  chat.sires.A = normalizeSireRecord({ race: '人类', spermQuality: 1, bodySize: 4, alwaysPeak: true });
  chat.sires.B = normalizeSireRecord({ race: '人类', spermQuality: 4, bodySize: 4, alwaysPeak: true });
  enablePooledConception(mother.profile.base, 0, { seed: 'sperm-store-fixture' });
  for (const egg of mother.profile.base.spermPool.eggs) egg.threshold = egg.remainingHazard = threshold;
  return chat;
}
function deposit(chat, amount, male = 'A') {
  assert.equal(call(chat, 'bsAddSperm', { female: '母方', male, race: '人类', action: 'insert', amount: 0 }).applied, true);
  const result = call(chat, 'bsAddSperm', { female: '母方', male, race: '人类', action: 'deposit', amount });
  assert.equal(result.applied, true);
  call(chat, 'bsAddSperm', { female: '母方', male, race: '人类', action: 'withdraw', amount: 0 });
  return result;
}
const P = (chat) => chat.characters['母方'].profile;
const uterus = (chat) => (P(chat).base.spermContacts || []).reduce((sum, source) => sum + source.value, 0);
const stored = (chat) => getSpermStoreTotal(P(chat).base);

test('物种：鸟、爬虫、虫、媚魔、星繭族能储精，人类不能；个体写明的优先', () => {
  assert.equal(getRacePhysiologyProfile('鸟族').spermStorageDays, 7);
  assert.equal(getRacePhysiologyProfile('龟族').spermStorageDays, 240);
  assert.equal(getRacePhysiologyProfile('媚魔').spermStorageDays, 30);
  assert.equal(getRacePhysiologyProfile('星繭族').spermStorageDays, 365);
  assert.equal(getRacePhysiologyProfile('人类').spermStorageDays, 0);
  assert.equal(getSpermStorageDays({ base: { race: '鸟族' } }), 7);
  assert.equal(getSpermStorageDays({ base: { race: '人类' } }), 0);
  assert.equal(getSpermStorageDays({ base: { race: '人类', spermStorageDays: 30 } }), 30);
  assert.equal(getSpermStorageDays({ base: { race: '鸟族', spermStorageDays: 0 } }), 0, '个体写明不能储精');
});

test('射进来时自动收一小份进储精囊，不进子宫；没有储精囊的照旧全进子宫', () => {
  const chat = fixture();
  const result = deposit(chat, 20);
  near(stored(chat), 20 * SPERM_STORE_AUTO_SHARE);
  near(uterus(chat), 20 * (1 - SPERM_STORE_AUTO_SHARE));
  assert.match(result.message, /储精囊自动收了/);

  const human = fixture({ storageDays: null });
  deposit(human, 20);
  assert.equal(stored(human), 0);
  near(uterus(human), 20);
});

test('只照半衰期衰减：逐日与一次跳一样；存着的月经、排精都带不走', () => {
  const daily = fixture();
  deposit(daily, 20);
  const jump = JSON.parse(JSON.stringify(daily));
  for (let day = 0; day < 7; day += 1) call(daily, 'bsPassedTime', { day: 1 });
  call(jump, 'bsPassedTime', { day: 7 });
  near(stored(daily), 3 / 2, 1e-4);
  near(stored(jump), stored(daily), 1e-9);

  const chat = fixture();
  deposit(chat, 20);
  assert.equal(call(chat, 'bsDrainSperm', { female: '母方', amount: 999 }).applied, true);
  assert.equal(uterus(chat), 0);
  near(stored(chat), 3);
  // 走过一整个月经期
  call(chat, 'bsPassedTime', { day: 30 });
  assert.ok(stored(chat) > 0, '月经后囊里还有');
});

test('store 把子宫里的收进去、release 放回来；没有储精囊的拒绝', () => {
  const chat = fixture();
  deposit(chat, 20);
  const before = uterus(chat);
  const storeResult = call(chat, 'bsDrainSperm', { female: '母方', amount: 10, mode: 'store' });
  assert.equal(storeResult.applied, true);
  near(uterus(chat), before - 10);
  near(stored(chat), 3 + 10);
  const releaseResult = call(chat, 'bsDrainSperm', { female: '母方', amount: 5, mode: 'release' });
  assert.equal(releaseResult.applied, true);
  near(stored(chat), 8);
  near(uterus(chat), before - 5);
  assert.ok(P(chat).base.spermContacts.some((source) => Number.isFinite(source.storedAtMinute) && source.value > 0));
  assert.match(releaseResult.message, /A（/);

  const human = fixture({ storageDays: null });
  deposit(human, 20);
  for (const mode of ['store', 'release']) {
    const refused = call(human, 'bsDrainSperm', { female: '母方', amount: 5, mode });
    assert.equal(refused.applied, false);
    assert.match(refused.message, /没有储精囊/);
  }
});

test('放出来的精子受孕：胎儿与通知记下是多久以前存的', () => {
  const chat = fixture({ eggs: 1, threshold: 0.02 });
  deposit(chat, 40);
  call(chat, 'bsDrainSperm', { female: '母方', amount: 999, mode: 'store' });
  // 囊装不下的那些照常排掉
  call(chat, 'bsDrainSperm', { female: '母方', amount: 999 });
  assert.equal(uterus(chat), 0);
  assert.ok(stored(chat) > 0);
  call(chat, 'bsPassedTime', { hour: 2 });
  assert.equal(P(chat).pregnant.fetuses.length, 0, '囊里的不会受孕');
  call(chat, 'bsDrainSperm', { female: '母方', amount: 999, mode: 'release' });
  call(chat, 'bsPassedTime', { day: 1 });
  const fetus = P(chat).pregnant.fetuses[0];
  assert.ok(fetus, '放出来之后受孕');
  assert.ok(fetus.fromSpermStore && fetus.fromSpermStore.storedAtMinute === 0);
});

test('囊比子宫小：只收得下空着的那些，满了拒绝；自动收的也不超过', () => {
  const chat = fixture();
  assert.equal(getSpermStoreCapacity(P(chat)), SPERM_STORE_CAPACITY, '人类体型 4 级：未孕子宫的五分之一');
  deposit(chat, 80);
  near(stored(chat), 80 * SPERM_STORE_AUTO_SHARE);
  const before = uterus(chat);
  const result = call(chat, 'bsDrainSperm', { female: '母方', amount: 999, mode: 'store' });
  assert.equal(result.applied, true);
  near(stored(chat), SPERM_STORE_CAPACITY);
  near(uterus(chat), before - (SPERM_STORE_CAPACITY - 80 * SPERM_STORE_AUTO_SHARE), 1e-6);
  assert.match(result.message, /囊装满了/);
  const refused = call(chat, 'bsDrainSperm', { female: '母方', amount: 5, mode: 'store' });
  assert.equal(refused.applied, false);
  assert.match(refused.message, /满了/);
  const uterusBefore = uterus(chat);
  deposit(chat, 20);
  near(stored(chat), SPERM_STORE_CAPACITY, 1e-6);
  near(uterus(chat), uterusBefore + 20, 1e-6);
});

test('孕早期窗口内照常；孕中期起封住，囊里的照样留着', () => {
  const chat = fixture();
  deposit(chat, 20);
  const profile = P(chat);
  profile.base.stage = '孕早期';
  profile.pregnant.effectivePregnantDays = 10;
  assert.equal(isSpermStoreOpen(profile), true);
  profile.base.stage = '孕中期';
  profile.pregnant.effectivePregnantDays = 120;
  assert.equal(isSpermStoreOpen(profile), false);
  const refused = call(chat, 'bsDrainSperm', { female: '母方', amount: 1, mode: 'release' });
  assert.equal(refused.applied, false);
  assert.match(refused.message, /宫颈黏液栓/);
  near(stored(chat), 3);
  profile.base.stage = '产后恢复';
  assert.equal(isSpermStoreOpen(profile), false);
});

test('male 只收／只放那位精方的；囊里没有他的就拒绝并列出囊里有谁', () => {
  const chat = fixture();
  deposit(chat, 20, 'A');
  deposit(chat, 20, 'B');
  const groups = () => Object.fromEntries(P(chat).base.spermStore.entries.map((entry) => [entry.male, entry.value]));
  near(groups().A, 3);
  near(groups().B, 3);
  const uterusOf = (male) => P(chat).base.spermContacts.filter((source) => source.male === male).reduce((sum, source) => sum + source.value, 0);
  const bBefore = uterusOf('B');
  assert.equal(call(chat, 'bsDrainSperm', { female: '母方', amount: 5, mode: 'store', male: 'A' }).applied, true);
  near(groups().A, 8);
  near(uterusOf('B'), bBefore, 1e-9);
  const release = call(chat, 'bsDrainSperm', { female: '母方', amount: 4, mode: 'release', male: 'B' });
  assert.equal(release.applied, true);
  near(groups().A, 8);
  assert.equal(groups().B, undefined, '放完的那份拿掉');
  const refused = call(chat, 'bsDrainSperm', { female: '母方', amount: 1, mode: 'release', male: '丙' });
  assert.equal(refused.applied, false);
  assert.match(refused.message, /没有 丙 的（囊里有：A）/);
});

test('自然排卵时囊里自己漏出两成回输卵管，之后照常参与受精', () => {
  const chat = fixture({ eggs: 0 });
  deposit(chat, 40);
  call(chat, 'bsDrainSperm', { female: '母方', amount: 999 });
  near(stored(chat), 6);
  const profile = P(chat);
  profile.base.stage = '排卵期';
  profile.base.days = 0;
  profile.cooldown.naturalOvulationUsed = false;
  // 自然排卵落在日界
  call(chat, 'bsPassedTime', { day: 1 });
  assert.ok(P(chat).cooldown.naturalOvulationUsed, '排过卵');
  assert.ok(uterus(chat) > 0, '排卵时有精子从囊里出来');
  assert.ok(P(chat).base.spermContacts.some((source) => Number.isFinite(source.storedAtMinute) && source.value > 0));
  // 衰减一天（7 天减半）再漏两成
  near(stored(chat), 6 * 0.5 ** (1 / 7) * 0.8, 1e-3);
});

test('混血看主血统，不加权：主血统会储精就是完整的囊，不会就没有', () => {
  assert.equal(getSpermStorageDays({ base: { race: '鸟族x人类', bloodline: { 鸟族: 0.75, 人类: 0.25 } } }), 7);
  assert.equal(getSpermStorageDays({ base: { race: '鸟族x人类', bloodline: { 鸟族: 0.25, 人类: 0.75 } } }), 0);
  // 平手随母（同育儿袋、外口布局）：没有母亲资料时取 bloodline 里写在后面的那一族
  assert.equal(getSpermStorageDays({ base: { race: '人类x龟族', bloodline: { 人类: 0.5, 龟族: 0.5 } } }), 240);
  assert.equal(getSpermStorageDays({ base: { race: '龟族x人类', bloodline: { 龟族: 0.5, 人类: 0.5 } } }), 0);
});

test('注册页的储精囊选单盖过模型：有＝照种族（种族不会就 30 天），没有＝0', async () => {
  const { runRegistry } = await import('../scripts/registry.js');
  const original = globalThis.fetch;
  const register = async (name, race, spermStorage, modelDays) => {
    const ctx = {
      chatId: `sperm-store-register-${name}`, name1: 'User', name2: name, characterId: 0,
      characters: [{ name, description: '角色卡', avatar: 'card.png' }], chat: [{ is_user: false, name, mes: '剧情。' }],
      extensionSettings: {}, saveSettingsDebounced() {},
    };
    globalThis.SillyTavern = { getContext: () => ctx };
    const settings = state.getSettings(ctx);
    settings.apiUrl = 'https://example.test/v1';
    settings.model = 'test-model';
    globalThis.fetch = async () => ({ ok: true, status: 200, async text() {
      return JSON.stringify({ choices: [{ message: { content: JSON.stringify({ name, profile: { base: { age: 24, race, ...(modelDays === undefined ? {} : { spermStorageDays: modelDays }) } } }) } }] });
    } });
    const character = await runRegistry(ctx, { targetName: name, declaredRace: race, spermStorage });
    return character.profile.base.spermStorageDays;
  };
  try {
    assert.equal(await register('甲', '人类', 'on'), 30, '人类本来不会：给预设 30 天');
    assert.equal(await register('乙', '龟族', 'on'), 240, '会储精的照种族');
    assert.equal(await register('丙', '龟族', 'off', 240), 0, '选没有就盖过模型');
    assert.equal(await register('丁', '人类', null, 12), 12, '交给模型就照模型');
  } finally {
    globalThis.fetch = original;
    delete globalThis.SillyTavern;
  }
});

test('储精囊是生殖功能、不是外观：生殖器细节关着时追踪模型照样看得到囊', async () => {
  const { buildTrackerPayload } = await import('../scripts/tracker.js');
  const chat = fixture();
  P(chat).base.isHere = true;
  deposit(chat, 20, '雷恩');
  call(chat, 'bsDrainSperm', { female: '母方', amount: 10, mode: 'store' });
  const ctx = {
    chatId: 'store-chat', characters: [], chat: [{ name: '用户', is_user: true, mes: '……' }], name1: '用户', name2: '母方',
    extensionSettings: { bs_biotracker: { enabled: true, genitalDetail: false, chatStates: { 'store-chat': chat } } },
    saveSettingsDebounced() {},
  };
  globalThis.SillyTavern = { getContext: () => ctx };
  try {
    const sent = buildTrackerPayload(ctx, state.getSettings(ctx)).existing_state['母方'].profile.base;
    assert.match(sent.spermStore, /有储精囊，囊里约 \d+/);
  } finally {
    delete globalThis.SillyTavern;
  }
});

test('排卵时自己漏出的那份受孕力乘倍数；她主动放出来的不加，漏出的再收回囊里也不带标记', () => {
  const chat = fixture({ eggs: 0 });
  deposit(chat, 40);
  call(chat, 'bsDrainSperm', { female: '母方', amount: 10, mode: 'store' });
  call(chat, 'bsDrainSperm', { female: '母方', amount: 999 });
  const profile = P(chat);
  profile.base.stage = '排卵期';
  profile.base.days = 0;
  profile.cooldown.naturalOvulationUsed = false;
  call(chat, 'bsPassedTime', { day: 1 });
  const leaked = P(chat).base.spermContacts.filter((source) => source.storeLeak && source.value > 0);
  assert.ok(leaked.length > 0, '漏出的那份带标记');
  call(chat, 'bsDrainSperm', { female: '母方', amount: 2, mode: 'release' });
  call(chat, 'bsPassedTime', { hour: 1 });
  const seg = P(chat).base.spermPool.segment;
  const leakRate = seg.sourceRates[seg.sources.findIndex((source) => source.storeLeak && source.value > 0)];
  const releaseRate = seg.sourceRates[seg.sources.findIndex((source) => !source.storeLeak && Number.isFinite(source.storedAtMinute) && source.value > 0)];
  assert.ok(releaseRate > 0);
  near(leakRate / releaseRate, SPERM_STORE_LEAK_RATE_BOOST, 1e-6);
  call(chat, 'bsDrainSperm', { female: '母方', amount: 999, mode: 'store' });
  assert.ok(P(chat).base.spermStore.entries.every((entry) => !entry.storeLeak));
});
