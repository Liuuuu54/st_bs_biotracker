// 分娩时钟（1.7.1）：讯号比＝Σ 器官（效率 × 完整度，共用算 √胎数块）÷ 种族正常窝数，
// 发动孕日＝足月 × 讯号比^(−k)；时钟提前到了，孕晚期也照足月方式发动（＝早产），流产保护挡得住。
import assert from 'node:assert/strict';
import test, { afterEach } from 'node:test';

import * as state from '../scripts/state.js';
import { applyToolCall, getLaborClockShift, getLaborSignal, setRoutineFetalEventsEnabled } from '../scripts/tools.js';
import { idealPlacentas } from './ideal_placentas.mjs';

setRoutineFetalEventsEnabled(false);
const REAL_RANDOM = Math.random;
afterEach(() => { Math.random = REAL_RANDOM; });

const fetus = (embryoId, over = {}) => ({ embryoId, fathers: '甲', race: '人类', gender: '女', embryoType: '胎生', weight: 1, tendencyAngle: 0, affinity: 0, ...over });

function profileOf(count, { days = 250, stage = '孕晚期', nutrients, embryoType = '胎生', immune = {}, base = {} } = {}) {
  const pregnant = { pregnantDays: days, effectivePregnantDays: days, fetusesCount: count, fetalEnergyDrain: 0,
    fetuses: Array.from({ length: count }, (_, i) => fetus(i + 1, { embryoType })) };
  if (nutrients) pregnant.nutrients = nutrients;
  else idealPlacentas(pregnant);
  return {
    base: { stage, days: 0, isHere: true, age: 24, race: '人类', vitality: 100, libido: 20, uterinePressure: 0, psyStress: 0,
      vitalityLevel: 4, psyStressLevel: 4, eggs: 0, sperms: [], fertilizationDays: 0, ...base },
    bio: { birthDifficulty: 1, breedTolerance: 1 }, pregnant,
    experience: {}, immune: { metabolism: true, ...immune }, metabolism: {}, skills: [], talents: [], children: [], notify: {},
  };
}

const near = (actual, expected, tol, label) => assert.ok(Math.abs(actual - expected) < tol, `${label}：${actual} ≠ ${expected}`);

test('讯号比：人类单胎 1、双胎 2；单胎时钟不平移', () => {
  near(getLaborSignal(profileOf(1)).ratio, 1, 1e-9, '单胎');
  near(getLaborClockShift(profileOf(1)), 0, 1e-9, '单胎平移');
  const twins = getLaborSignal(profileOf(2));
  near(twins.ratio, 2, 1e-9, '双胎');
  assert.equal(twins.k, 0.11);
  near(getLaborClockShift(profileOf(2)), 280 * (2 ** -0.11 - 1), 1e-9, '双胎提前约 20 天');
});

test('共用胎盘算 √胎数块；功能差的胎盘讯号弱、略晚（k 0.05）', () => {
  const shared = [{ id: 1, kind: 'placenta', embryoIds: [1, 2], state: 'active', integrity: 1, efficiency: 1, position: { side: 0, height: -3, face: 'posterior' } }];
  near(getLaborSignal(profileOf(2, { nutrients: shared })).ratio, Math.SQRT2, 1e-9, '单绒双胎');
  const weak = [{ id: 1, kind: 'placenta', embryoIds: [1], state: 'active', integrity: 0.8, efficiency: 0.5, position: { side: 0, height: -3, face: 'posterior' } }];
  const signal = getLaborSignal(profileOf(1, { nutrients: weak }));
  near(signal.ratio, 0.4, 1e-9, '弱胎盘');
  assert.equal(signal.k, 0.05);
  assert.ok(getLaborClockShift(profileOf(1, { nutrients: weak })) > 0, '弱胎盘往后');
  assert.ok(getLaborClockShift(profileOf(1, { nutrients: weak })) < 280 * 0.05, '最多晚约 5%');
});

test('卵生每颗蛋讯号 1、k 一律 0.05', () => {
  const eggs = [1, 2].map((id) => ({ id, kind: 'yolk', embryoIds: [id], state: 'active', integrity: 1, efficiency: 1, position: { side: 0, height: 0, face: 'cavity' } }));
  const signal = getLaborSignal(profileOf(2, { embryoType: '卵生', nutrients: eggs }));
  near(signal.ratio, 2, 1e-9, '两颗蛋');
  assert.equal(signal.k, 0.05);
});

function crowdedAt(count, options) {
  const chatState = state.createEmptyChatState();
  chatState.characters.A = { name: 'A', initialized: true, profile: profileOf(count, options) };
  chatState.characters.A.profile.base.uterinePressure = 9999; // 夹到上限：过 66%
  return chatState;
}
const passHour = (chatState) => applyToolCall(chatState, { name: 'bsPassedTime', arguments: { hour: 1 } });
const stageOf = (chatState) => chatState.characters.A.profile.base.stage;

test('双胎 36 周时钟已到：宫压满了照足月方式发动（早产）', () => {
  Math.random = () => 0;
  const chatState = crowdedAt(2, { days: 252 });
  passHour(chatState); // 先示警
  passHour(chatState);
  assert.equal(stageOf(chatState), '产兆前驱');
});

test('单胎 36 周时钟未到：宫压满了只掷早产机率（乱数 0 不发动）', () => {
  Math.random = () => 0;
  const chatState = crowdedAt(1, { days: 252 });
  passHour(chatState);
  passHour(chatState);
  assert.equal(stageOf(chatState), '孕晚期');
});

test('流产保护挡住时钟提前的孕晚期发动', () => {
  Math.random = () => 0;
  const chatState = crowdedAt(2, { days: 252, immune: { miscarriage: true } });
  passHour(chatState);
  passHour(chatState);
  assert.equal(stageOf(chatState), '孕晚期');
});

test('保胎把提前的那段打折：双胎 34 周 4 天，没吃药时钟已到、中效（提前 20 天变 14 天）还没到', () => {
  Math.random = () => 0;
  const reproEffects = [{ name: '保胎药', effect: 'amnion', strength: 'normal', fromMinutes: 0, untilMinutes: 1e12 }];
  for (const [base, expected] of [[{}, '产兆前驱'], [{ reproEffects }, '孕晚期']]) {
    const chatState = crowdedAt(2, { days: 242, base });
    passHour(chatState);
    passHour(chatState);
    assert.equal(stageOf(chatState), expected);
  }
});

test('一口气跳 80 天不会拖过发动：途中照时钟发动、生完（在场与离场都一样）', () => {
  for (const isHere of [true, false]) {
    const chatState = state.createEmptyChatState();
    chatState.characters.A = { name: 'A', initialized: true, profile: profileOf(2, { days: 224, base: { isHere } }) };
    applyToolCall(chatState, { name: 'bsPassedTime', arguments: { day: 80 } });
    const profile = chatState.characters.A.profile;
    assert.ok(!['孕晚期', '临产期', '逾期'].includes(profile.base.stage), `${isHere ? '在场' : '离场'}：还停在 ${profile.base.stage}`);
    assert.equal(profile.children.length, 2);
  }
});
