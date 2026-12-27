// 1.8.2 新蛋的初始照护（P01～P05）：照产蛋者的习性派一次，之后放下、交接、读档都不重派。
import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { setCalendarProvider } from '../scripts/calendar.js';
import { EGG_HATCH_DAYS, countPouchedEggs, describeEggCare, getEggCare, getEggHabit, getEggRemainingDays, settleEgg } from '../scripts/egg_incubation.js';
import { getOrganOfFetus } from '../scripts/nourishment.js';
import { ALL_BUILTIN_RACES, getEmbryoTypeByRace } from '../scripts/race_config.js';
import { getEggLocation, setRoutineFetalEventsEnabled } from '../scripts/tools.js';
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
function expecting(race, { base = {}, fetuses = [{}], sire = {}, days = 270 } = {}) {
  Math.random = () => 0.99;
  setRoutineFetalEventsEnabled(false);
  const chat = chatWith([carrier('母', days, fetuses.map((over, i) => fetus(i + 1, { embryoType: '卵生', race, fatherRace: race, fathers: '岳', gender: '女', ...over })), { race, ...base }), person('澄', { pouch: true })]);
  if (sire) chat.sires.岳 = { name: '岳', race, isHere: true, ...sire };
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

test('P02 精方优先：缺席、没登记、不明、多父、在别人体内都由产蛋者先孵', () => {
  const mine = ['brood', null];
  for (const race of ['企鹅族', '陆行鸟']) {
    assert.deepEqual(careOf(lay(race).eggs[0]), ['brood', '岳']);
    assert.deepEqual(careOf(lay(race, { sire: { isHere: false } }).eggs[0]), mine, '缺席');
    assert.deepEqual(careOf(lay(race, { sire: null }).eggs[0]), mine, '没登记');
    assert.deepEqual(careOf(lay(race, { fetuses: [{ fathers: '未知' }] }).eggs[0]), mine, '不明');
    assert.deepEqual(careOf(lay(race, { fetuses: [{ fathers: '岳 × 澄' }] }).eggs[0]), mine, '融合胎两位父亲');
    assert.deepEqual(careOf(lay(race, { base: { isHere: false } }).eggs[0]), mine, '产蛋者不在场，不当成两人在一起');
    // 精方也是卵方、正在别人体内
    const chat = expecting(race, { fetuses: [{ fathers: '澄' }] });
    Object.assign(profile(chat, '澄').base, { wombReturnHost: '母' });
    assert.deepEqual(careOf(deliver(chat)[0]), mine, '不能照护');
  }
});

test('P02 共壳两位父亲给产蛋者；同一窝不同蛋各看各的父亲', () => {
  const shared = { sacId: 'sac-1', identicalGroup: 1 };
  const { eggs } = lay('企鹅族', { fetuses: [{ ...shared }, { ...shared, fathers: '澄' }] });
  assert.deepEqual([eggs.length, eggs[0].members.length, careOf(eggs[0])], [1, 2, ['brood', null]]);
  const apart = lay('企鹅族', { fetuses: [{}, { fathers: '澄' }, { fathers: '路人' }] }).eggs;
  assert.deepEqual(apart.map((item) => careOf(item)[1]), ['岳', '澄', null]);
});

test('P02 保密：她认定别人、他还没相信或明写不知情，都不交给他；他已相信才交', () => {
  const believe = (pregnancyBelief) => (chat) => { chat.pregnancyViews = [{ holder: '岳', subject: '母', preg: 'key-母', belief: { pregnancyBelief }, cognitionRecords: [] }]; };
  const after = (change) => { const chat = expecting('企鹅族'); change(chat); return careOf(deliver(chat)[0])[1]; };
  assert.equal(after((chat) => { profile(chat, '母').pregnant.fetuses[0].selectedFather = '澄'; }), null, '认定是别人的');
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
