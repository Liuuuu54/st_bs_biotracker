import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { setCalendarProvider } from '../scripts/calendar.js';
import { accrueEggHeat, accrueThermalSex, assignSexRoll, getDisclosedFetusSex, getHeatedMaleRatio, getThermalMaleRatio, getThermalPhase, getThermalSexRule, isSexSetByHeat, resolveThermalSex, startThermalSex } from '../scripts/egg_incubation.js';
import { getRacePhysiologyProfile, setRacePhysiologyOverrides } from '../scripts/race_config.js';
import { getChatState, getSettings } from '../scripts/state.js';
import { buildMainFlowPrompt, buildTrackerPayload } from '../scripts/tracker.js';
import { setRoutineFetalEventsEnabled } from '../scripts/tools.js';
import { DAY, calendar, call, carrier, chatWith, egg, fetus, member, near, ok, pass, profile, reload, runSteps } from './helpers_182.mjs';

const random = Math.random;
/** 种族资料还没合入时，用自订物种顶着；蛙族照合入后的数值 50 */
function useRaces() {
  setRacePhysiologyOverrides({ 蛙族: { genderRatio: 50 }, ...(getRacePhysiologyProfile('鳄族') ? {} : { 鳄族: { custom: true, embryoType: '卵生', genderRatio: 50 } }) });
}
afterEach(() => { Math.random = random; setCalendarProvider(null); setRoutineFetalEventsEnabled(true); setRacePhysiologyOverrides({}); });
const always = (heat) => calendar([[1, heat]]);

test('体外 6 族、体内 10 族：全程冷／适中／热的雄率', () => {
  useRaces();
  const egg6 = { 龟族: [80, 20], 冢雉族: [80, 20], 怪爬虫类: [20, 20], 蜥蜴人: [20, 20], 鳄族: [20, 20], 怪鱼类: [20, 80] };
  for (const [race, [cool, hot]] of Object.entries(egg6)) for (const [heat, expected] of [['cool', cool], ['mild', 50], ['hot', hot]]) {
    const item = egg('e', { members: [member(1, { race })] });
    assignSexRoll(item.members[0], { embryoId: 1, race, embryoType: '卵生', gender: '女' }, 'e', 'k');
    near(getHeatedMaleRatio(accrueEggHeat(item, 30 * DAY, always(heat)), item.members[0]), expected, 1e-6, `${race}${heat}`);
  }
  const womb10 = { 渊蛟族: [20, 20], 避役族: [20, 20], 鱼人: [50, 80], 人鱼: [50, 80], 鲛人: [50, 80], 蝾螈族: [50, 80], 蛙族: [50, 80], 河童: [50, 80], 本耶普: [35, 50], 宝石人: [65, 35] };
  for (const [race, [cool, hot]] of Object.entries(womb10)) for (const [heat, expected] of [['cool', cool], ['mild', 50], ['hot', hot]]) {
    const item = fetus(1, { race, embryoType: race === '宝石人' ? '不定型' : '卵胎生' });
    startThermalSex(item, 'k');
    accrueThermalSex(item, { fromMinute: 0, toMinute: 280 * DAY, fromDay: 0, toDay: 280 }, always(heat));
    near(getThermalMaleRatio(item.thermalSex), expected, 1e-6, `${race}${heat}`);
  }
});

test('按有效孕程加权：渊蛟族六成偏冷是 32%；本耶普冷一半 42.5%，中间插入停滞段不变；宝石人冷热各半抵消', () => {
  const ratio = (race, parts, embryoType = '卵胎生') => {
    const item = fetus(1, { race, embryoType });
    startThermalSex(item, 'k');
    let [minute, day] = [0, 0];
    for (const [days, minutes, heat] of parts) {
      accrueThermalSex(item, { fromMinute: minute, toMinute: minute + minutes, fromDay: day, toDay: day + days }, always(heat));
      minute += minutes; day += days;
    }
    return getThermalMaleRatio(item.thermalSex);
  };
  const w = 280 / 3;
  near(ratio('渊蛟族', [[w, 9e4, 'hot'], [w * 0.6, 3e4, 'cool'], [w * 0.4 + w, 9e4, 'mild']]), 32);
  near(ratio('本耶普', [[w, 9e4, 'mild'], [w / 2, 9e4, 'cool'], [w / 2 + w, 5e4, 'mild']]), 42.5);
  near(ratio('本耶普', [[w, 9e4, 'mild'], [w / 4, 9e4, 'cool'], [0, 5e5, 'cool'], [w / 4, 1e4, 'cool'], [w / 2 + w, 5e4, 'mild']]), 42.5);
  near(ratio('宝石人', [[w, 9e4, 'cool'], [w / 2, 9e4, 'cool'], [w / 2, 100, 'hot'], [w, 5e4, 'hot']], '不定型'), 50);
});

test('资格：混血看主血脉，双性、无性、固定、嵌合、双母、胚型不合都排除；雌雄同体满 25% 就不感温', () => {
  useRaces();
  assert.equal(isSexSetByHeat(fetus(1)), true);
  for (const over of [{ sexFixed: true }, { gender: '双' }, { gender: '无' }, { chimera: {} }, { ovumFusion: true }, { embryoType: '卵生' }, { embryoType: '胎转卵生' }, { race: '人类' }]) {
    assert.equal(isSexSetByHeat(fetus(1, over)), false, JSON.stringify(over));
  }
  assert.equal(isSexSetByHeat(fetus(1, { race: '史萊姆', embryoType: '不定型' })), false);
  const mix = (share) => getThermalSexRule('蛙族x海蛞蝓族', { 蛙族: 1 - share, 海蛞蝓族: share }, '卵胎生');
  assert.equal(mix(0.24)?.baseRatio, 50);
  assert.equal(mix(0.25), null);
  for (const race of ['西方龙', '东方龙', '海德拉', '摩羯', '恐龙族', '腔棘鱼']) assert.equal(getThermalSexRule(race), null, race);
  setRacePhysiologyOverrides({ 蛙族: { genderRatio: null } });
  assert.equal(getThermalSexRule('蛙族'), null, '明确覆写成双性的照覆写');
  for (const name of ['蛙人', '蛙族']) { useRaces(); assert.equal(getThermalSexRule(name)?.hot, 30, name); }
});

test('抽样固定：全程适中必为原性别，同卵同值，大量样本贴近比例，重建不重抽', () => {
  let male = 0;
  for (let i = 0; i < 4000; i += 1) {
    const item = fetus(i, { gender: i % 2 ? '男' : '女' });
    const cold = structuredClone(item);
    for (const [target, heat] of [[item, 'hot'], [cold, 'cool']]) {
      startThermalSex(target, 'k');
      accrueThermalSex(target, { fromMinute: 0, toMinute: DAY * 280, fromDay: 0, toDay: 280 }, always(heat));
      resolveThermalSex(target);
      assert.equal(target.thermalSex, undefined);
      assert.equal(target.sexFixed, true);
    }
    assert.equal(cold.gender, i % 2 ? '男' : '女', '人鱼偏冷没有偏移');
    if (item.gender === '男') male += 1;
  }
  near(male / 4000, 0.8, 0.03);
  const twins = [1, 2].map((id) => { const item = fetus(id, { identicalGroup: 3 }); startThermalSex(item, 'k'); return item.thermalSex.roll; });
  assert.equal(twins[0], twins[1]);
});

const mermaids = (days = 80, count = 6) => { Math.random = () => 0.99; setRoutineFetalEventsEnabled(false);
  return chatWith([carrier('鳞', days, Array.from({ length: count }, (_, i) => fetus(i + 1, { gender: i % 2 ? '男' : '女' })), { race: '人鱼' })]); };
const heatOf = (chat) => profile(chat, '鳞').pregnant.fetuses.map((item) => [item.thermalSex.cool, item.thermalSex.hot].map((value) => Math.round(value * 1e6) / 1e6));

test('引擎：推时累计她身边的冷热，逐日、不规则、快转加读档完全相同；局部环境只算到午夜', () => {
  setCalendarProvider(() => calendar([[1, 'cool'], [30, 'hot'], [60, 'mild'], [100, 'cool']]));
  const events = [[20 * DAY + 600, (chat) => ok(chat, 'bsUpdateCharacterStatus', { female: '鳞', options: { envHeat: 'hot' } })]];
  const run = (steps) => heatOf(runSteps(() => mermaids(), 115 * DAY, steps, events));
  const once = run([1e9]);
  assert.ok(once[0][0] > 5 && once[0][1] > 24, JSON.stringify(once[0]));
  const same = (other, note) => other.forEach((row, i) => row.forEach((value, j) => near(value, once[i][j], 1e-4, note)));
  same(run([DAY]), '逐日');
  same(run([7, 4321, 613, 9000]), '不规则');
  // 设热的那天从 10:00 到午夜 14 小时，人鱼孕速 0.8
  const plain = heatOf(runSteps(() => mermaids(), 115 * DAY, [1e9]));
  near(once[0][1] - plain[0][1], 14 / 24 * 0.8, 1e-4);
});

test('出生前一律未定，内部栏位不外流；剖宫取出时定案，窗口没走完的当适中', () => {
  setCalendarProvider(() => always('hot'));
  const ctx = { chatId: 'womb', chat: [{ is_user: false, name: 'N', mes: '旅途中。' }], characters: [], name1: 'U', name2: 'N', extensionSettings: {}, saveSettingsDebounced() {} };
  const settings = getSettings(ctx);
  const chat = getChatState(ctx, settings);
  chat.characters.鳞 = mermaids().characters.鳞;
  pass(chat, 60 * DAY);
  const fetuses = profile(chat, '鳞').pregnant.fetuses;
  assert.ok(fetuses.every((item) => item.thermalSex && getDisclosedFetusSex(item) === '未定'));
  assert.equal(getThermalPhase(fetuses[0], 140), 'during');
  const payload = JSON.stringify(buildTrackerPayload(ctx, settings).existing_state);
  assert.match(payload, /"gender":"未定"/);
  for (const text of [payload, buildMainFlowPrompt(ctx, settings)]) assert.doesNotMatch(text, /thermalSex|"roll"|sexFixed/);
  const expected = fetuses.map((item) => [item.embryoId, item.thermalSex.roll < getThermalMaleRatio(item.thermalSex) ? '男' : '女']);
  ok(chat, 'bsChildbirth', { female: '鳞', mode: 'surgical' });
  assert.deepEqual(profile(chat, '鳞').children.map((child) => [child.birthEmbryoId, child.gender]).sort((a, b) => a[0] - b[0]), expected);
  assert.ok(profile(chat, '鳞').children.every((child) => child.thermalSex === undefined));
});

test('剧情指定性别后固定，不再受冷热影响', () => {
  setCalendarProvider(() => always('hot'));
  const chat = mermaids(80, 1);
  pass(chat, 20 * DAY);
  ok(chat, 'bsRecordExperience', { female: '鳞', action: 'transform', kind: 'fetus', time: '今天', content: '神迹', fetusIndex: 0, gender: '女' });
  assert.equal(getDisclosedFetusSex(profile(chat, '鳞').pregnant.fetuses[0]), '女');
  pass(chat, 60 * DAY);
  ok(chat, 'bsChildbirth', { female: '鳞', mode: 'surgical' });
  assert.equal(profile(chat, '鳞').children[0].gender, '女');
});
