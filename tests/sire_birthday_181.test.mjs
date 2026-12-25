// 精方个人生日定锚（1.8.1）：变强、变弱、退路、扶她读卵方年龄、时间推进后生日不漂
import assert from 'node:assert/strict';
import test, { afterEach } from 'node:test';

import * as state from '../scripts/state.js';
import { averageYearDays, earthAgeForBirthday, nextBirthdayMinutes, normalizeCalendar, setCalendarProvider } from '../scripts/calendar.js';
import { DERIVED_TYPE_RACES, getDerivedTypeSireCycleProfile, setDerivedTypeOverrides } from '../scripts/race_config.js';
import { buildSirePromptEntries, getSireQualityState, getSpermCycleFactor, upsertSireRecord } from '../scripts/sires.js';
import { applyToolCall } from '../scripts/tools.js';

const DAY = 1440;
const gregorian = { mode: 'gregorian', start: { year: 2025, month: 1, day: 1, hour: 0 } };
const custom = { mode: 'custom', months: [{ name: '霜月', days: 40 }, { name: '火月', days: 50 }], start: { year: 5, month: 1, day: 1 } };
afterEach(() => { setCalendarProvider(null); setDerivedTypeOverrides({}); });
const near = (a, b, note = '', tolerance = 1e-6) => assert.ok(Math.abs(a - b) < tolerance, `${note} ${a} ≠ ${b}`);

/** 生日落在 10 天后的精方 */
function withSire(derivedType, raw = gregorian, extra = {}) {
  setCalendarProvider(() => raw);
  const cal = normalizeCalendar(raw);
  const chat = state.createEmptyChatState();
  const age = earthAgeForBirthday(30, cal, 0, { month: 1, day: 11 });
  upsertSireRecord(chat, '凯', { race: `[${derivedType}]人类`, age, ...extra });
  return { chat, cal, at: nextBirthdayMinutes(age, cal, 0) };
}
// 换到那一刻的存档：时钟与年龄一起走
const conditionAt = (chat, minutesPassed) => {
  const sires = Object.fromEntries(Object.entries(chat.sires).map(([name, sire]) => [name, { ...sire, age: sire.age + minutesPassed / DAY / 365 }]));
  return buildSirePromptEntries({ ...chat, minutesPassed, sires }).find((item) => item.name === '凯')?.condition || '';
};

test('幅度算式：负值只在峰期内变弱，平滑起伏遇负值当 0，最低 ×0.2', () => {
  near(getSpermCycleFactor(0.5, { amplitude: -0.4, peakDays: 3, cycleDays: 365 }), 0.6);
  assert.equal(getSpermCycleFactor(0.2, { amplitude: -0.4, peakDays: 3, cycleDays: 365 }), 1);
  near(getSpermCycleFactor(0.5, { amplitude: -5, peakDays: 3 }), 0.2);
  for (const f of [0, 0.25, 0.5]) near(getSpermCycleFactor(f, { amplitude: -0.4 }), 1);
});

test('内建：神祇、器灵、咒缚生日变强，不死变弱；其余衍生不变', () => {
  const expected = { 神祇: 0.5, 器灵: 0.4, 咒缚: 0.6, 不死: -0.4 };
  for (const type of DERIVED_TYPE_RACES) assert.equal(getDerivedTypeSireCycleProfile(type).sireCycleAnchor, type in expected ? 'birthday' : 'default', type);
  for (const raw of [gregorian, custom]) {
    for (const [type, amplitude] of Object.entries(expected)) {
      const { chat, cal, at } = withSire(type, raw);
      const peak = getSireQualityState(chat, '凯', { minutesPassed: at });
      near(peak.cycle, 1 + amplitude, type);
      near(peak.cycleDays, averageYearDays(cal));
      assert.equal(peak.cycleBirthday, true);
      for (const offset of [-2, 2, 30]) near(getSireQualityState(chat, '凯', { minutesPassed: at + offset * DAY }).cycle, 1, `${type} ${offset}`);
      near(getSireQualityState(chat, '凯', { minutesPassed: at + averageYearDays(cal) * DAY }).cycle, 1 + amplitude, `${type} 隔年`, 1e-4);
    }
  }
});

test('提示词：窗口内写短叙述，变弱也写；叙述清空就写通用的', () => {
  const strong = withSire('神祇');
  assert.match(conditionAt(strong.chat, strong.at), /诞辰祭日/);
  assert.doesNotMatch(conditionAt(strong.chat, strong.at + 5 * DAY), /诞辰/);
  const weak = withSire('不死');
  assert.match(conditionAt(weak.chat, weak.at), /生辰/);
  assert.doesNotMatch(conditionAt(weak.chat, weak.at + 5 * DAY), /生辰/);
  setDerivedTypeOverrides({ 不死: { sireCyclePrompt: '' } });
  assert.match(conditionAt(weak.chat, weak.at), /精力低谷/);
});

test('没有历法或没填年龄：恒定 ×1，不报错', () => {
  const { chat, at } = withSire('神祇');
  setCalendarProvider(null);
  assert.deepEqual([getSireQualityState(chat, '凯', { minutesPassed: at }).cycle, getSireQualityState(chat, '凯').cycleBirthdayMissing], [1, 'calendar']);
  const ageless = withSire('神祇', gregorian, { age: null });
  const now = getSireQualityState(ageless.chat, '凯', { minutesPassed: ageless.at });
  assert.deepEqual([now.cycle, now.cycleBirthdayMissing, now.cycleBirthday], [1, 'age', false]);
});

test('时间真的推进到生日：年龄跟着长，高峰仍落在同一天', () => {
  const { chat, at } = withSire('神祇');
  chat.characters.A = Object.assign(state.createDefaultFemaleState('A'), { initialized: true });
  applyToolCall(chat, { name: 'bsPassedTime', arguments: { minute: Math.round(at) } });
  near(getSireQualityState(chat, '凯').cycle, 1.5, '', 1e-3);
});

test('扶她照卵方的衍生与年龄', () => {
  const { chat, at } = withSire('神祇', gregorian, { age: null });
  const ch = Object.assign(state.createDefaultFemaleState('凯'), { initialized: true });
  Object.assign(ch.profile.base, { race: '人类', derivedType: '神祇', age: earthAgeForBirthday(24, normalizeCalendar(gregorian), 0, { month: 1, day: 11 }) });
  chat.characters.凯 = ch;
  near(getSireQualityState(chat, '凯', { minutesPassed: at }).cycle, 1.5);
});

test('百科：任一衍生可改用生日或改回，幅度夹在 −0.8～3，乱填的定锚不收', () => {
  setDerivedTypeOverrides({ 血族: { sireCycleAnchor: 'birthday', sireCycleAmplitude: -9, sireCyclePeakDays: 5 }, 神祇: { sireCycleAnchor: 'default', sireCycleAmplitude: 9 }, 机械: { sireCycleAnchor: 'moon' } });
  assert.deepEqual([getDerivedTypeSireCycleProfile('血族').sireCycleAmplitude, getDerivedTypeSireCycleProfile('神祇').sireCycleAmplitude], [-0.8, 3]);
  assert.equal(getDerivedTypeSireCycleProfile('神祇').sireCycleAnchor, 'default');
  assert.equal(getDerivedTypeSireCycleProfile('机械').sireCycleAnchor, 'default');
  const { chat, at } = withSire('血族');
  near(getSireQualityState(chat, '凯', { minutesPassed: at }).cycle, 0.2);
});
