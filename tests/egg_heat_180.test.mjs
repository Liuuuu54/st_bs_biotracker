import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { describeCalendarStructure, listHeatSpans, normalizeCalendar, seasonOf, setCalendarProvider } from '../scripts/calendar.js';
import { accrueEggHeat, assignSexRoll, getDisclosedFetusSex, getEggHatchMinute, getHeatedMaleRatio, isSexSetByHeat, resolveHatchSex, startEggTiming } from '../scripts/egg_incubation.js';
import { createEmptyChatState, getChatState, getSettings } from '../scripts/state.js';
import { migrateCharacters } from '../scripts/state_migration.js';
import { getOrganOfFetus, reconcileNourishment } from '../scripts/nourishment.js';
import { buildMainFlowPrompt, buildTrackerPayload } from '../scripts/tracker.js';
import { applyToolCall, setRoutineFetalEventsEnabled } from '../scripts/tools.js';

const DAY = 1440;
const random = Math.random;
afterEach(() => { Math.random = random; setCalendarProvider(null); setRoutineFetalEventsEnabled(true); });

/** 自订历：一年一个月 yearDays 天，季节为 [开始日, 冷热] */
const custom = (seasons, yearDays = 360) => normalizeCalendar({ mode: 'custom', months: [yearDays], start: { year: 1, month: 1, day: 1 },
  seasons: seasons.map(([day, heat, name = '季']) => ({ name, month: 1, day, ...(heat ? { heat } : {}) })) });
const egg = (race, over = {}) => {
  const fetus = { embryoId: 1, embryoType: '卵生', race, gender: '女', ...over };
  const result = startEggTiming({ id: 'egg-x-1', members: [{ ...fetus }] }, 0);
  assignSexRoll(result.members[0], fetus, result.id, 'x');
  return result;
};
const ratioAfter = (race, cal, days = 30) => {
  const item = { ...egg(race), hatchDays: days };
  const done = accrueEggHeat(item, days * DAY, cal);
  return getHeatedMaleRatio(done, done.members[0]);
};

test('季节冷热：旧历法只认春夏秋冬，写明的优先，同名季节各自保留', () => {
  const heats = (seasons) => custom(seasons).seasons.map((item) => item.heat);
  assert.deepEqual(heats([[1, null, '春'], [90, null, '夏季'], [180, null, '秋天'], [270, null, '冬']]), ['mild', 'hot', 'mild', 'cool']);
  assert.deepEqual(heats([[1, null, '雨季'], [90, null, '霜降'], [180, 'cool', '夏'], [270, '乱写', '旱季']]), ['mild', 'mild', 'cool', 'mild']);
  const cal = custom([[1, 'cool', '雨季'], [100, 'hot', '旱季'], [200, 'hot', '雨季']]);
  assert.deepEqual(listHeatSpans(cal, 0, 360 * DAY).map((s) => [s.from / DAY, s.to / DAY, s.heat]), [[0, 99, 'cool'], [99, 199, 'hot'], [199, 360, 'hot']]);
  assert.equal(seasonOf(cal, { year: 1, month: 1, day: 150 }), '旱季');
  assert.match(describeCalendarStructure(cal), /旱季（1月100日起，热）/);
  assert.deepEqual(normalizeCalendar(cal), cal, '重复规范化不变');
});

test('没有历法、不分季：整段适中', () => {
  for (const cal of [null, custom([])]) assert.deepEqual(listHeatSpans(cal, 5, 99), [{ from: 5, to: 99, heat: 'mild' }]);
});

test('年初还没到第一季时沿用去年最后一季', () => {
  assert.deepEqual(listHeatSpans(custom([[50, 'mild'], [200, 'cool']]), 0, 60 * DAY).map((s) => [s.to / DAY, s.heat]), [[49, 'cool'], [60, 'mild']]);
});

test('各族方向：全程冷热偏 30 个百分点，适中与非感温族不变', () => {
  const table = { 龟族: [80, 20], 冢雉族: [80, 20], 怪爬虫类: [20, 20], 怪鱼类: [20, 80] };
  for (const [race, [cool, hot]] of Object.entries(table)) {
    assert.equal(ratioAfter(race, custom([[1, 'cool']])), cool, race);
    assert.equal(ratioAfter(race, custom([[1, 'hot']])), hot, race);
    assert.equal(ratioAfter(race, custom([[1, 'mild']])), 50, race);
  }
  assert.equal(isSexSetByHeat({ race: '蜥蜴人', embryoType: '卵生', gender: '男' }), true);
  for (const over of [{ race: '鸟族' }, { sexFixed: true }, { gender: '双' }, { chimera: {} }, { ovumFusion: true }, { embryoType: '卵胎生' }]) {
    assert.equal(isSexSetByHeat({ race: '龟族', embryoType: '卵生', gender: '女', ...over }), false, JSON.stringify(over));
  }
  assert.equal(isSexSetByHeat({ race: '龟族x人类', bloodline: { 龟族: 0.8, 人类: 0.2 }, embryoType: '卵生', gender: '女' }), true);
  assert.equal(isSexSetByHeat({ race: '龟族x人类', bloodline: { 龟族: 0.2, 人类: 0.8 }, embryoType: '卵生', gender: '女' }), false);
});

test('只看中间三分之一：30 天的蛋 4 天适中、6 天热，龟族雌率 68%', () => {
  assert.ok(Math.abs(ratioAfter('龟族', custom([[1, 'mild'], [15, 'hot']])) - 32) < 1e-9);
  assert.equal(ratioAfter('龟族', custom([[1, 'hot'], [11, 'mild'], [21, 'hot']])), 50);
});

test('逐日、跳时、不规则分钟累计完全相同；中途换历法只影响往后', () => {
  const cal = custom([[1, 'cool'], [40, 'hot'], [55, 'mild'], [60, 'cool']], 70);
  const run = (steps) => {
    let item = egg('龟族');
    for (let now = 0, i = 0; now < getEggHatchMinute(item); i += 1) { now += steps[i % steps.length]; item = accrueEggHeat(item, now, cal); }
    return item.heat;
  };
  const once = run([999999]);
  assert.ok(once.cool > 0 && once.hot > 0);
  assert.deepEqual(run([DAY]), once);
  assert.deepEqual(run([7, 4321, 613]), once);
  const half = accrueEggHeat(egg('龟族'), 50 * DAY, custom([[1, 'cool']]));
  const changed = accrueEggHeat(half, 101 * DAY, custom([[1, 'mild']]));
  assert.equal(changed.heat.cool, half.heat.cool);
});

test('抽样值：全程适中必为原性别；大量样本在冷热下贴近目标比例；同卵同值', () => {
  let coldMale = 0;
  let hotMale = 0;
  const total = 6000;
  for (let i = 0; i < total; i += 1) {
    const fetus = { embryoId: i, embryoType: '卵生', race: '龟族', gender: i % 2 ? '男' : '女' };
    const item = { ...startEggTiming({ id: `egg-${i}`, members: [{ ...fetus }] }, 0), hatchDays: 30 };
    assignSexRoll(item.members[0], fetus, item.id, 'k');
    const at = (heat) => { const done = accrueEggHeat(item, 30 * DAY, custom([[1, heat]])); return resolveHatchSex(done, done.members[0]); };
    assert.equal(at('mild'), fetus.gender);
    if (at('cool') === '男') coldMale += 1;
    if (at('hot') === '男') hotMale += 1;
  }
  assert.ok(Math.abs(coldMale / total - 0.8) < 0.03, String(coldMale / total));
  assert.ok(Math.abs(hotMale / total - 0.2) < 0.03, String(hotMale / total));
  const rolls = [1, 2].map((embryoId) => { const m = {}; assignSexRoll(m, { embryoId, identicalGroup: 4, race: '龟族', embryoType: '卵生', gender: '女' }, `egg-${embryoId}`, 'k'); return m.sexRoll; });
  assert.equal(rolls[0], rolls[1]);
});

function layEggs(count = 12, over = {}) {
  Math.random = () => 0.99;
  setRoutineFetalEventsEnabled(false);
  const chat = createEmptyChatState();
  chat.characters.A = { name: 'A', initialized: true, profile: {
    base: { race: '人类', stage: '孕晚期', days: 0, age: 24, isHere: true, vitality: 100, vitalityLevel: 4, psyStress: 0, psyStressLevel: 4, uterinePressure: 0, eggs: 0, sperms: [] },
    pregnant: { pregnantDays: 270, effectivePregnantDays: 270, fetusesCount: count, prenatalCare: 'normal', pregnancyKey: 'heat',
      fetuses: Array.from({ length: count }, (_, i) => ({ embryoId: i + 1, embryoType: '卵生', weight: 1, health: 50, amnionDurability: 100, conceivedAtDays: 0,
        race: '龟族', fathers: '父', fatherRace: '龟族', gender: i % 2 ? '男' : '女', tags: [], fusionCheckedWith: [], tendencyAngle: 0, ...over })) },
    bio: { gestationSpeciesSpeed: 1, breedTolerance: 1, birthDifficulty: 1 }, belief: { pregnancyBelief: 'convinced' },
    experience: {}, immune: { metabolism: true }, metabolism: {}, cooldown: {}, skills: [], talents: [], children: [], notify: {},
  } };
  const p = chat.characters.A.profile;
  reconcileNourishment(p);
  for (const f of p.pregnant.fetuses) Object.assign(getOrganOfFetus(p.pregnant, f), { reserve: 0.9, integrity: 0.9 });
  return chat;
}
const run = (chat, name, args) => { const r = applyToolCall(chat, { name, arguments: args }); assert.ok(r.applied, r.message); };

test('端到端：热季孵出的龟族按结果改性别，逐日与跳时一致，读档不重抽；指定过的不改', () => {
  setCalendarProvider(() => custom([[1, 'hot']]));
  const sexes = (step, over) => {
    let chat = layEggs(12, over);
    run(chat, 'bsChildbirth', { female: 'A', mode: 'surgical' });
    assert.equal(chat.characters.A.profile.hatchingEggs.length, 12);
    while (chat.minutesPassed < 102 * DAY) {
      run(chat, 'bsPassedTime', { minute: Math.min(step, 102 * DAY - chat.minutesPassed) });
      chat = JSON.parse(JSON.stringify(chat));
    }
    const { children } = chat.characters.A.profile;
    assert.equal(children.length, 12);
    return children.map((child) => child.gender);
  };
  const jump = sexes(999999);
  assert.ok(jump.filter((g) => g === '女').length > 6, jump.join(''));
  assert.deepEqual(sexes(3 * DAY + 7), jump);
  assert.deepEqual(sexes(999999, { sexFixed: true }), Array.from({ length: 12 }, (_, i) => (i % 2 ? '男' : '女')));
});

test('破壳前不透露原抽值：追踪与主线都写未定，指定后照指定；旧存档已知的性别保留', () => {
  const chat = layEggs(1);
  const fetus = () => chat.characters.A.profile.pregnant.fetuses[0];
  const ctx = { chatId: 'heat', chat: [{ is_user: false, name: 'N', mes: '旅途中。' }], characters: [], name1: 'U', name2: 'N', extensionSettings: {}, saveSettingsDebounced() {} };
  const settings = getSettings(ctx);
  getChatState(ctx, settings).characters.A = chat.characters.A;
  assert.equal(getDisclosedFetusSex(fetus()), '未定');
  const read = () => {
    const seen = buildTrackerPayload(ctx, settings).existing_state.A.profile.pregnant.fetuses[0];
    assert.equal(seen.sexFixed, undefined);
    const main = buildMainFlowPrompt(ctx, settings);
    assert.doesNotMatch(main, /sexFixed/);
    return [seen.gender, JSON.parse(main.match(/\[当前已注册角色状态\]\n(.+)/)[1]).A.profile.pregnant.fetuses[0].gender];
  };
  assert.deepEqual(read(), ['未定', '未定']);
  run(chat, 'bsRecordExperience', { female: 'A', action: 'transform', kind: 'fetus', time: '今天', content: '喝下丹药', fetusIndex: 0, gender: '女' });
  assert.doesNotMatch(JSON.stringify(chat.characters.A.profile.notify), /由女/);
  getChatState(ctx, settings).characters.A = chat.characters.A;
  assert.deepEqual(read(), ['女', '女']);
  const old = layEggs(1);
  migrateCharacters(old.characters, 26, { minutesPassed: 0 });
  assert.equal(getDisclosedFetusSex(old.characters.A.profile.pregnant.fetuses[0]), '女');
});
