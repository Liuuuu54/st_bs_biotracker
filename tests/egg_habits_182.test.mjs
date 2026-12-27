// 1.8.2 新蛋的初始照护（P01～P05）：照产蛋者的习性派一次，之后放下、交接、读档都不重派。
import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { setCalendarProvider } from '../scripts/calendar.js';
import { EGG_HATCH_DAYS, countPouchedEggs, describeEggCare, getEggCare, getEggHabit, getEggRemainingDays, settleEgg } from '../scripts/egg_incubation.js';
import { getOrganOfFetus } from '../scripts/nourishment.js';
import { ALL_BUILTIN_RACES, getEmbryoTypeByRace } from '../scripts/race_config.js';
import { getEggLocation, setRoutineFetalEventsEnabled } from '../scripts/tools.js';
import * as state from '../scripts/state.js';
import { buildMainFlowPrompt, buildTrackerPayload } from '../scripts/tracker.js';
import { forceEggsToConceive } from './conception_helpers.mjs';
import { DAY, calendar, call, carrier, chatWith, egg, eggOf, fetus, near, ok, pass, person, profile, reload } from './helpers_182.mjs';

const random = Math.random;
afterEach(() => { Math.random = random; setCalendarProvider(null); setRoutineFetalEventsEnabled(true); });

/** 照稽核表抄一份，不从程式读 */
const TABLE = {
  sire: '企鹅族 陆行鸟',
  brood: '原兽族 鸟族 怪鸟类 仙鹤 夜枭 鸡蛇族 赛壬 百足氏 天狗 拜亚基 狗头人 穹鹏族 蜂鸟',
  pouch: '虾蟹族 足具虫族',
  nest: '群居虫人 蜥蜴人 恐龙族 宝箱怪 阿拉克涅 杜鹃族 冢雉族 鳄族',
  natural: '怪植类 爱那温 怪虫类 沙虫族 怪爬虫类 触手怪 蜻蛉族 怪蕈类 玛坦戈 米戈 海蛞蝓族 龟族 深潜者 伊斯族 禾灵 脉望 怪鱼类 飞棍 蚊魔 蚯蚓族 树妖 蝗魔 长生民 鲎族 独居虫人',
};
const HABITS = Object.entries(TABLE).flatMap(([habit, names]) => names.split(' ').map((race) => [race, habit]));

/** 母（孕母）怀着 fetuses，岳只登记精方；还没生 */
function expecting(race, { base = {}, fetuses = [{}], sire = {}, days = 270, partners = ['岳'], clues = true } = {}) {
  Math.random = () => 0.99;
  setRoutineFetalEventsEnabled(false);
  const chat = chatWith([carrier('母', days, fetuses.map((over, i) => fetus(i + 1, { embryoType: '卵生', race, fatherRace: race, fathers: '岳', gender: '女', ...over })), { race, ...base }), person('澄', { pouch: true })]);
  if (sire) chat.sires.岳 = { name: '岳', race, isHere: true, ...sire };
  // 她知道的线索：受孕当时记下的亲密对象；之后仍有往来不影响
  if (clues) for (const item of chat.characters.母.profile.pregnant.fetuses) item.fatherClues = [...partners];
  profile(chat, '母').intimacy = Object.fromEntries(partners.map((name) => [name, { count: 1, effective: 1, lastMinutes: 0, lastInsertMinutes: 0 }]));
  const { pregnant } = profile(chat, '母');
  for (const item of pregnant.fetuses) Object.assign(getOrganOfFetus(pregnant, item), { kind: 'yolk', reserve: 0.9, integrity: 0.9 });
  return chat;
}
const deliver = (chat) => { ok(chat, 'bsChildbirth', { female: '母', mode: 'surgical' }); return profile(chat, '母').hatchingEggs; };
const lay = (race, options) => { const chat = expecting(race, options); return { chat, eggs: deliver(chat) }; };
const careOf = (item) => { const { site, holder } = getEggCare(item); return [site, holder]; };
const settled = (chat, id) => settleEgg(eggOf(chat, id), chat.minutesPassed, null, { owner: '母' });

test('P01 名单：50 个卵生族各一次，2／13／2／8／25', () => {
  assert.deepEqual(Object.values(TABLE).map((names) => names.split(' ').length), [2, 13, 2, 8, 25]);
  assert.deepEqual(HABITS.map(([race]) => race).sort(), ALL_BUILTIN_RACES.filter((race) => getEmbryoTypeByRace(race) === '卵生').sort());
  for (const [race, habit] of HABITS) assert.equal(getEggHabit(race), habit, race);
});

test('P01 逐族实际产蛋：条件齐全时的初始照护，不凭空多出巢、照护时间或秘密', () => {
  for (const [race, habit] of HABITS) {
    const { chat, eggs } = lay(race, { base: { pouch: habit === 'pouch' } });
    assert.equal(eggs.length, 1, race);
    const expected = { sire: ['brood', '岳'], brood: ['brood', null], pouch: ['pouch', null] }[habit] || ['environment', null];
    assert.deepEqual(careOf(eggs[0]), expected, race);
    assert.equal(chat.nests?.length || 0, 0, race);
    for (const key of ['newlyLaid', 'incubation', 'secrecy', 'location']) assert.equal(eggs[0][key], undefined, `${race} ${key}`);
    assert.equal(eggs[0].hatchDays, EGG_HATCH_DAYS[race], race);
  }
});

test('P02 精方优先：缺席、没登记、线索不足、几位都可能、在别人体内都由产蛋者先孵', () => {
  const mine = ['brood', null];
  for (const race of ['企鹅族', '陆行鸟']) {
    assert.deepEqual(careOf(lay(race).eggs[0]), ['brood', '岳']);
    assert.deepEqual(careOf(lay(race, { sire: { isHere: false } }).eggs[0]), mine, '缺席');
    assert.deepEqual(careOf(lay(race, { sire: null }).eggs[0]), mine, '没登记');
    assert.deepEqual(careOf(lay(race, { partners: [] }).eggs[0]), mine, '只有遗传资料，没有线索');
    assert.deepEqual(careOf(lay(race, { partners: ['岳', '路人'] }).eggs[0]), mine, '还有一位没登记的');
    assert.deepEqual(careOf(lay(race, { base: { isHere: false } }).eggs[0]), mine, '产蛋者不在场，不当成两人在一起');
    // 精方也是卵方、正在别人体内
    const chat = expecting(race, { partners: ['澄'] });
    Object.assign(profile(chat, '澄').base, { wombReturnHost: '母' });
    assert.deepEqual(careOf(deliver(chat)[0]), mine, '不能照护');
  }
});

test('P02 共壳认定冲突给产蛋者；各自认定了不同人的蛋各交各的', () => {
  const shared = { sacId: 'sac-1', identicalGroup: 1 };
  const { eggs } = lay('企鹅族', { fetuses: [{ ...shared, selectedFather: '岳' }, { ...shared, selectedFather: '澄' }] });
  assert.deepEqual([eggs.length, eggs[0].members.length, careOf(eggs[0])], [1, 2, ['brood', null]]);
  const apart = lay('企鹅族', { fetuses: [{ selectedFather: '岳' }, { selectedFather: '澄' }, { selectedFather: '路人' }, {}] }).eggs;
  assert.deepEqual(apart.map((item) => careOf(item)[1]), ['岳', '澄', null, null]);
});

test('F01 霜认定岳、生父是玄：岳知情在场就由岳抱孵，缺席或不知情由产蛋者先孵，绝不改派玄；认定与亲缘不变', () => {
  for (const race of ['企鹅族', '陆行鸟']) {
    const run = (change = () => {}) => {
      const chat = expecting(race, { fetuses: [{ fathers: '玄', selectedFather: '岳' }], partners: ['岳', '玄'] });
      chat.sires.玄 = { name: '玄', race, isHere: true };
      change(chat); deliver(chat); return chat;
    };
    const eggIn = (chat) => profile(chat, '母').hatchingEggs[0];
    const chat = run();
    assert.deepEqual(careOf(eggIn(chat)), ['brood', '岳']);
    assert.deepEqual([eggIn(chat).members[0].fathers, eggIn(chat).members[0].childRecord.selectedFather], ['玄', '岳']);
    assert.equal(careOf(eggIn(run((c) => { c.sires.岳.isHere = false; })))[1], null);
    assert.equal(careOf(eggIn(run((c) => { c.couvade = { pairs: [{ partner: '岳', carrier: '母', preg: 'key-母', knows: false }], reactions: [] }; })))[1], null);
    assert.equal(careOf(eggIn(run((c) => { c.pregnancyViews = [{ holder: '岳', subject: '母', preg: 'key-母', belief: { pregnancyBelief: 'convinced', fetuses: [{ id: 'b1', father: '玄' }] }, cognitionRecords: [] }]; })))[1], null, '岳以为是玄的');
    // 明示交接优先，之后读档也不重派
    ok(chat, 'bsIncubateEgg', { eggIds: [eggIn(chat).id], site: 'brood', holder: '玄' });
    const again = reload(chat); pass(again, DAY);
    assert.deepEqual(careOf(eggIn(again)), ['brood', '玄']);
  }
});

test('F02 岳与玄都可能、没认定：整窝由产蛋者先孵；调换隐藏的生父，对外看到的完全一样', () => {
  const see = (fathers, options = {}) => {
    const chat = expecting('企鹅族', { fetuses: fathers.map((name) => ({ fathers: name })), partners: ['岳', '玄'], ...options });
    chat.sires.玄 = { name: '玄', race: '企鹅族', isHere: true };
    options.change?.(chat);
    const eggs = deliver(chat);
    return { care: eggs.map(careOf), notify: profile(chat, '母').notify, cues: chat.narrativeCues };
  };
  const both = see(['岳', '玄']);
  assert.deepEqual(both.care, [['brood', null], ['brood', null]]);
  for (const fathers of [['玄', '岳'], ['玄', '玄'], ['岳', '岳']]) assert.deepEqual(see(fathers), both);
  for (const change of [(c) => { c.sires.玄.isHere = false; }, (c) => { c.sires.岳.isHere = false; }]) {
    assert.deepEqual(see(['岳', '玄'], { change }).care, both.care, '另一位缺席不代表疑义消失');
  }
  assert.deepEqual(see(['岳', '玄'], { partners: [] }).care, both.care, '纪录不足');
  // 只有一位可能时照线索，不照遗传
  assert.deepEqual(see(['玄', '岳'], { partners: ['岳'] }).care, [['brood', '岳'], ['brood', '岳']]);
});

/** 第 30 日受孕、第 300 日产蛋，隐藏的生父是玄；seen 是 { 名字: 最后往来的日子 }，clues 是受孕当时记下的人 */
function layAt300(race, seen, { clues = null, change = () => {} } = {}) {
  const chat = expecting(race, { fetuses: [{ fathers: '玄', ...(clues ? { fatherClues: clues } : {}) }], partners: Object.keys(seen), clues: false });
  chat.sires.玄 = { name: '玄', race, isHere: true };
  chat.minutesPassed = 300 * DAY;
  for (const [name, day] of Object.entries(seen)) Object.assign(profile(chat, '母').intimacy[name], { count: 2, lastMinutes: day * DAY, lastInsertMinutes: day * DAY });
  change(chat, profile(chat, '母'));
  return careOf(deliver(chat)[0]);
}

test('F02 受孕后才有的往来不算线索；只剩最后时间、证明不了受孕时有往来就由产蛋者先孵', () => {
  const mine = ['brood', null];
  for (const race of ['企鹅族', '陆行鸟']) {
    assert.deepEqual(layAt300(race, {}), mine);
    assert.deepEqual(layAt300(race, { 岳: 30 }), ['brood', '岳'], '受孕当时');
    assert.deepEqual(layAt300(race, { 岳: 299 }), mine, '产前一天才有');
    assert.deepEqual(layAt300(race, { 岳: 5 }, { change: (chat, own) => { own.base.spermStorageDays = 0; } }), mine, '不能储精，受孕前太久');
    assert.deepEqual(layAt300(race, { 岳: 30, 玄: 299 }), mine, '玄受孕前有没有往来说不准');
    // 有受孕当时的纪录：之后仍有往来、或之后才出现的人都不影响
    assert.deepEqual(layAt300(race, { 岳: 299 }, { clues: ['岳'] }), ['brood', '岳'], '前后都有');
    assert.deepEqual(layAt300(race, { 岳: 299, 玄: 299 }, { clues: ['岳'] }), ['brood', '岳']);
    assert.deepEqual(layAt300(race, { 岳: 299 }, { clues: [] }), mine);
    assert.deepEqual(layAt300(race, { 岳: 30 }, { clues: ['岳', '玄'] }), mine, '多候选');
    // 明确认定优先，保密照旧
    const claim = (chat, own) => { own.pregnant.fetuses[0].selectedFather = '岳'; };
    assert.deepEqual(layAt300(race, { 玄: 299 }, { change: claim }), ['brood', '岳']);
    assert.deepEqual(layAt300(race, { 玄: 299 }, { change: (chat, own) => { claim(chat, own); chat.couvade = { pairs: [{ partner: '岳', carrier: '母', preg: 'key-母', knows: false }], reactions: [] }; } }), mine);
    // 储精囊：受孕前存的算，之后才存的说不准
    const store = (day) => (chat, own) => { own.base.spermStorageDays = 30; own.base.spermStore = { lastMinute: 300 * DAY, entries: [{ male: '岳', race, value: 5, storedAtMinute: day * DAY }] }; };
    assert.deepEqual(layAt300(race, {}, { change: store(20) }), ['brood', '岳']);
    assert.deepEqual(layAt300(race, {}, { change: store(299) }), mine);
    // 自然受精留有准确时刻，优先于孕日推算
    assert.deepEqual(layAt300(race, { 岳: 40 }, { change: (chat, own) => { own.pregnant.fetuses[0].pooledConception = { atMinute: 41 * DAY }; } }), ['brood', '岳']);
  }
});

test('F02 真的受孕：当下记住可能的人，孕期再往来、储精放出、读档都不改；送给模型的资料不带这份纪录', () => {
  Math.random = () => 0.5;
  setRoutineFetalEventsEnabled(false);
  let chat = chatWith([person('母', { race: '企鹅族', bodySize: 4, stage: '卵泡期', days: 3, eggs: 1, spermStorageDays: 7 })]);
  for (const name of ['岳', '玄']) chat.sires[name] = { name, race: '企鹅族', isHere: true, spermQuality: 1, bodySize: 4 };
  const meet = (male) => { for (const [action, amount] of [['insert', 0], ['deposit', 20], ['withdraw', 0]]) ok(chat, 'bsAddSperm', { female: '母', male, race: '企鹅族', action, amount }); };
  forceEggsToConceive(chat, '母', { seed: 'clues' });
  meet('岳'); pass(chat, 60);
  const first = () => profile(chat, '母').pregnant.fetuses[0];
  assert.deepEqual(first()?.fatherClues, ['岳']);
  chat = reload(chat); meet('玄'); pass(chat, 60);
  assert.deepEqual(first().fatherClues, ['岳']);
  const ctx = { chatId: 'c', characters: [], chat: [{ name: '用户', is_user: true, mes: '……' }], name1: '用户', name2: '母', extensionSettings: { bs_biotracker: { enabled: true, chatStates: { c: chat } } }, saveSettingsDebounced() {} };
  const host = globalThis.SillyTavern; globalThis.SillyTavern = { getContext: () => ctx };
  try { assert.doesNotMatch(JSON.stringify([buildTrackerPayload(ctx, state.getSettings(ctx)), buildMainFlowPrompt(ctx, state.getSettings(ctx))]), /fatherClues/); } finally { globalThis.SillyTavern = host; }
});

test('F02 分次产蛋：先生的那胎带着的线索，后面几胎仍要算进去', () => {
  const chat = expecting('企鹅族', { fetuses: [{ fathers: '玄' }, { fathers: '玄' }] });
  chat.sires.玄 = { name: '玄', race: '企鹅族', isHere: true };
  const { pregnant } = profile(chat, '母');
  pregnant.fetuses[0].fatherClues = ['玄']; pregnant.fetuses[1].fatherClues = ['岳'];
  profile(chat, '母').base.stage = '第二产程';
  for (let i = 0; i < 200 && (profile(chat, '母').hatchingEggs || []).length < 2; i += 1) pass(chat, 30);
  const eggs = profile(chat, '母').hatchingEggs;
  assert.deepEqual(eggs.map(careOf), [['brood', null], ['brood', null]]);
  assert.notEqual(eggs[0].laidAtMinute, eggs[1].laidAtMinute);
});

test('P02 保密：她认定别人、他还没相信或明写不知情，都不交给他；他已相信才交', () => {
  const believe = (pregnancyBelief) => (chat) => { chat.pregnancyViews = [{ holder: '岳', subject: '母', preg: 'key-母', belief: { pregnancyBelief }, cognitionRecords: [] }]; };
  const after = (change) => { const chat = expecting('企鹅族'); change(chat); return careOf(deliver(chat)[0])[1]; };
  assert.equal(after((chat) => { profile(chat, '母').pregnant.fetuses[0].selectedFather = '路人'; }), null, '认定是没登记的人');
  assert.equal(after((chat) => { profile(chat, '母').pregnant.fetuses[0].selectedFather = '澄'; }), '澄', '认定澄就由澄抱孵，不给生父');
  assert.equal(after((chat) => { profile(chat, '母').pregnant.fetuses[0].selectedFather = '岳'; }), '岳');
  assert.equal(after(believe('unaware')), null);
  assert.equal(after(believe('suspected')), null);
  assert.equal(after(believe('convinced')), '岳');
  assert.equal(after((chat) => { chat.couvade = { pairs: [{ partner: '岳', carrier: '母', preg: 'key-母', knows: false }], reactions: [] }; }), null, '明写不知情');
  assert.equal(after((chat) => { chat.couvade = { pairs: [{ partner: '岳', carrier: '母', preg: '上一次', knows: false }], reactions: [] }; }), '岳', '上一次怀孕的不算');
});

test('P03 习性看产蛋者，孵期看蛋：混血主血统、别族的蛋、旧名、未知族、胎转卵生', () => {
  const crocodile = lay('企鹅族', { fetuses: [{ race: '鳄族', fatherRace: '鳄族' }] });
  assert.deepEqual([careOf(crocodile.eggs[0]), crocodile.eggs[0].hatchDays], [['brood', '岳'], 84]);
  const penguin = lay('鳄族', { fetuses: [{ race: '企鹅族', fatherRace: '企鹅族' }] });
  assert.deepEqual([careOf(penguin.eggs[0]), penguin.eggs[0].hatchDays], [['environment', null], 50]);
  assert.equal(getEggHabit('人类x仙鹤', { 人类: 0.25, 仙鹤: 0.75 }), 'brood');
  assert.equal(getEggHabit('人类x仙鹤', { 人类: 0.75, 仙鹤: 0.25 }), null);
  assert.equal(getEggHabit('甲壳族'), 'pouch', '旧名');
  assert.equal(getEggHabit('不死民'), 'natural', '改名前的写法');
  assert.equal(getEggHabit('没听过的族'), null);
  assert.equal(getEggHabit('西方龙'), null, '胎转卵生照旧放在环境里');
  assert.deepEqual(careOf(lay('西方龙', { fetuses: [{ embryoType: '胎转卵生' }] }).eggs[0]), ['environment', null]);
});

test('P03 只派一次：放下、精方回来、读档、换时间都不重派；既有蛋不动，也没有零分钟纪录', () => {
  let { chat, eggs: [{ id }] } = lay('企鹅族');
  profile(chat, '澄').hatchingEggs = [egg('old', { hatchDays: 400 })];
  ok(chat, 'bsIncubateEgg', { eggIds: [id], site: 'environment' });
  assert.equal(eggOf(chat, id).incubation, undefined, '同一分钟放下不记照护');
  chat.sires.岳.isHere = false; pass(chat, DAY); chat = reload(chat);
  chat.sires.岳.isHere = true; pass(chat, DAY);
  assert.deepEqual(careOf(eggOf(chat, id)), ['environment', null]);
  assert.deepEqual(careOf(eggOf(chat, 'old')), ['environment', null]);
});

test('产程中自然娩出：从娩出那一分钟起就由精方抱孵，切段推进结果一样', () => {
  const run = (step) => {
    let chat = expecting('企鹅族', { days: 280, base: { stage: '第二产程' } });
    for (let i = 0; i < 40 && !profile(chat, '母').hatchingEggs?.length; i += 1) { pass(chat, step); chat = reload(chat); }
    const [item] = profile(chat, '母').hatchingEggs;
    assert.deepEqual(careOf(item), ['brood', '岳']);
    const [row] = settled(chat, item.id).incubation?.caregivers || [{ broodMinutes: 0 }];
    assert.equal(row.broodMinutes, chat.minutesPassed - item.laidAtMinute);
  };
  run(60); run(1440);
});

test('P04 企鹅蛋 50 日：岳抱 20 日、母抱 30 日，第 50 日离壳，摘要两人、亲缘不变', () => {
  for (const step of [50, 1]) {
    let { chat, eggs: [{ id }] } = lay('企鹅族');
    const go = (days) => { for (let left = days; left > 0; left -= step) { pass(chat, Math.min(step, left) * DAY); chat = reload(chat); } };
    go(20);
    ok(chat, 'bsIncubateEgg', { eggIds: [id], site: 'brood', holder: '母' });
    assert.equal(describeEggCare(eggOf(chat, id), '母'), '母抱孵');
    go(29); assert.equal(profile(chat, '母').children.length, 0);
    go(1);
    const [child] = profile(chat, '母').children;
    assert.equal(child.fathers, '岳');
    assert.deepEqual(child.incubation, { caregivers: [{ name: '岳', broodDays: 20, pouchDays: 0 }, { name: '母', broodDays: 30, pouchDays: 0 }], hatchedBy: '母' });
  }
});

test('P04 携带、原地放下、放进有名字的巢是三个位置；只调冷热不算放下', () => {
  const { chat, eggs: [{ id }] } = lay('企鹅族');
  const place = () => getEggLocation(chat, '母', eggOf(chat, id));
  ok(chat, 'bsTransferEgg', { eggIds: [id], destination: { type: 'carried', name: '澄' } });
  assert.deepEqual([place(), careOf(eggOf(chat, id))], [{ type: 'carried', name: '澄' }, ['environment', null]]);
  ok(chat, 'bsIncubateEgg', { eggIds: [id], heat: 'hot' });
  assert.equal(place().type, 'carried');
  ok(chat, 'bsIncubateEgg', { eggIds: [id], site: 'environment' });
  assert.deepEqual([place(), getEggCare(eggOf(chat, id)).heat, chat.nests?.length || 0], [{ type: 'none' }, null, 0]);
  assert.equal(call(chat, 'bsIncubateEgg', { eggIds: [id], site: 'environment' }).applied, false, '已经放着，重送不动');
  ok(chat, 'bsIncubateEgg', { eggIds: [id], site: 'brood', holder: '澄' });
  ok(chat, 'bsIncubateEgg', { eggIds: [id], site: 'environment' });
  assert.equal(place().type, 'none', '抱着的人放下也是原地');
  ok(chat, 'bsTransferEgg', { eggIds: [id], destination: '冰崖' });
  assert.equal(place().name, '冰崖');
  ok(chat, 'bsIncubateEgg', { eggIds: [id], site: 'environment', heat: 'cool' });
  assert.equal(place().name, '冰崖', '在巢里明写环境孵不会离巢');
  ok(chat, 'bsTransferEgg', { eggIds: [id], destination: { type: 'unknown' } });
  assert.equal(call(chat, 'bsIncubateEgg', { eggIds: [id], heat: 'cool' }).applied, true);
  assert.equal(place().type, 'unknown', '下落不明的不会因为调冷热就找回来');
});

test('P05 鳄族守巢换衣改温不影响蛋；虾蟹族袋孵 14 日，第 7 日放下则第 21 日；没有袋就环境孵', () => {
  setCalendarProvider(() => calendar([[1, 'cool']]));
  const guard = (events) => {
    const { chat, eggs: [{ id }] } = lay('鳄族');
    ok(chat, 'bsTransferEgg', { eggIds: [id], destination: '水畔温床' });
    pass(chat, 40 * DAY); if (events) { ok(chat, 'bsUpdateCharacterStatus', { female: '母', options: { envHeat: 'hot' } }); ok(chat, 'bsChangeOutfit', { female: '母', mainItemId: 0, accessoryItemIds: [] }); }
    pass(chat, 43 * DAY);
    assert.equal(profile(chat, '母').children.length, 0);
    const { heat } = eggOf(chat, id);
    pass(chat, DAY);
    assert.equal(profile(chat, '母').children.length, 1);
    assert.equal(profile(chat, '母').children[0].incubation, undefined);
    return heat;
  };
  assert.deepEqual(guard(true), guard(false));

  const crab = (putDownAt, hatchAt, pouch = true) => {
    const { chat, eggs: [{ id }] } = lay('虾蟹族', { base: { pouch } });
    assert.equal(countPouchedEggs(chat.characters, '母'), pouch ? 1 : 0);
    if (putDownAt) { pass(chat, putDownAt * DAY); ok(chat, 'bsIncubateEgg', { eggIds: [id], site: 'environment' }); near(getEggRemainingDays(eggOf(chat, id), chat.minutesPassed), hatchAt - putDownAt); }
    pass(chat, (hatchAt - (putDownAt || 0)) * DAY - 1);
    assert.equal(profile(chat, '母').children.length, 0);
    pass(chat, 1);
    assert.equal(profile(chat, '母').children.length, 1);
  };
  crab(0, 14); crab(7, 21); crab(0, 28, false);
});

test('P05 杜鹃族没有明写就只留在原地，不换别人的蛋', () => {
  const chat = expecting('杜鹃族');
  profile(chat, '澄').hatchingEggs = [egg('host')];
  const [cuckoo] = deliver(chat);
  assert.deepEqual([careOf(cuckoo), getEggLocation(chat, '母', cuckoo).type, cuckoo.secrecy], [['environment', null], 'none', undefined]);
  assert.equal(profile(chat, '澄').hatchingEggs.length, 1);
  assert.equal(chat.nests?.length || 0, 0);
});
