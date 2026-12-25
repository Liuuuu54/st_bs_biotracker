// 1.6.2 镜头外胎儿事件：产前护理改管事件频率与方向；周回归一律往 50；种子抽、推进怎么切都一样；
// 推进结束写成一条待补写，追踪模型用 bsFetalEvent 的 routineId 补一句，两轮没补换成通用句。
import assert from 'node:assert/strict';
import test from 'node:test';

import * as state from '../scripts/state.js';
import { ageRoutineFetalEvents, applyRoutineFetalEffect, applyToolCall, drawRoutineFetalWeek, listPendingRoutineEvents, ROUTINE_FILL_ROUNDS } from '../scripts/tools.js';
import { PRENATAL_CARE_LEVELS } from '../scripts/fetal_health.js';
import { normalizeReproductiveSettings } from '../scripts/reproductive.js';
import { enablePooledConception } from '../scripts/pooled_reproduction.js';

function setup(level, seed = 'routine-seed', days = 14) {
  const chatState = state.createEmptyChatState();
  chatState.reproductiveSettings = normalizeReproductiveSettings({});
  chatState.characters.A = {
    name: 'A', initialized: true,
    profile: {
      base: {
        stage: '孕早期', days: 0, isHere: true, age: 24, race: '人类', vitality: 100, libido: 20, uterinePressure: 0, psyStress: 0,
        vitalityLevel: 4, psyStressLevel: 4, eggs: 0, sperms: [], fertilizationDays: 0, latestSexDays: -1,
      },
      bio: { birthDifficulty: 1, breedTolerance: 1, impregnationDifficulty: 1 },
      pregnant: {
        pregnantDays: days, effectivePregnantDays: days, fetusesCount: 1, fetalEnergyDrain: 0, nutritionBurst: {},
        ...(level ? { prenatalCare: level } : {}),
        fetuses: [{ embryoId: 1, fathers: '甲', race: '人类', gender: '女', embryoType: '胎生', weight: 1, tendencyAngle: 0, affinity: 0, health: 50 }],
      },
      belief: { pregnancyBelief: 'convinced' },
      experience: {}, immune: { metabolism: true, labor: true, miscarriage: true }, metabolism: {}, cooldown: {}, skills: [], talents: [], children: [], notify: {},
    },
  };
  enablePooledConception(chatState.characters.A.profile.base, 0, { seed });
  return chatState;
}

const P = (chatState) => chatState.characters.A.profile;
const pass = (chatState, day) => applyToolCall(chatState, { name: 'bsPassedTime', arguments: { day } });

test('周回归六档一律往 50；档位只决定镜头外事件的频率与方向', () => {
  for (const level of Object.values(PRENATAL_CARE_LEVELS)) assert.equal(level.target, 50);
  const sample = (key) => {
    let positive = 0;
    let negative = 0;
    const profile = P(setup(key, `sample-${key}`));
    for (let week = 1; week <= 400; week += 1) {
      for (const event of drawRoutineFetalWeek(profile, week)) {
        if (event.change.endsWith('increase')) positive += 1;
        else negative += 1;
      }
    }
    return { positive, negative, perWeek: (positive + negative) / 400 };
  };
  const devoted = sample('devoted');
  assert.equal(devoted.negative, 0);
  assert.ok(Math.abs(devoted.perWeek - PRENATAL_CARE_LEVELS.devoted.routine.perWeek) < 0.3);
  const unaware = sample('unaware');
  assert.ok(unaware.negative > unaware.positive * 3, '未察觉以无意间的不利举动为主');
  const neglect = sample('neglect');
  assert.equal(neglect.positive, 0);
});

test('同一种子同一孕周抽出一样的事件；类别只用不必有人、有药、有法术的日常', () => {
  const profile = P(setup('abusive'));
  assert.deepEqual(drawRoutineFetalWeek(profile, 7), drawRoutineFetalWeek(profile, 7));
  const kinds = new Set();
  for (let week = 1; week <= 200; week += 1) for (const event of drawRoutineFetalWeek(profile, week)) kinds.add(event.kind);
  for (const kind of kinds) assert.ok(['overexertion', 'substance', 'other_harm'].includes(kind), kind);
});

test('推进怎么切都一样：逐日与一次跳 28 天，胎儿健康与事件次数相同', () => {
  const daily = setup('neglect', 'slice');
  for (let day = 0; day < 28; day += 1) pass(daily, 1);
  const jump = setup('neglect', 'slice');
  pass(jump, 28);
  const count = (chatState) => (P(chatState).pregnant.fetalEvents || [])
    .filter((event) => event.origin === 'routine')
    .reduce((sum, event) => sum + event.routine.positive + event.routine.negative, 0);
  assert.equal(count(daily), count(jump));
  assert.ok(Math.abs(P(daily).pregnant.fetuses[0].health - P(jump).pregnant.fetuses[0].health) < 1e-6);
});

test('一次推进的事件写成一条待补写；补写只换内容；没补两轮换成通用句', () => {
  const chatState = setup('abusive', 'fill');
  pass(chatState, 21);
  const pending = listPendingRoutineEvents(P(chatState));
  assert.equal(pending.length, 1);
  assert.equal(pending[0].direction, '不利');
  assert.equal(pending[0].aware, true);
  const entry = P(chatState).pregnant.fetalEvents.find((event) => event.origin === 'routine');
  assert.match(entry.content, /^（镜头外 21 天，待补写）/);
  const healthBefore = P(chatState).pregnant.fetuses[0].health;

  const filled = applyToolCall(chatState, { name: 'bsFetalEvent', arguments: { female: 'A', time: '今天', kind: 'rest', change: 'severe_increase', content: '搬了几趟重货，熬了好几夜', routineId: pending[0].routineId } });
  assert.equal(filled.applied, true);
  assert.equal(P(chatState).pregnant.fetuses[0].health, healthBefore, '数值早已结算，模型填的 kind、change 不采用');
  assert.equal(listPendingRoutineEvents(P(chatState)).length, 0);
  assert.match(P(chatState).pregnant.fetalEvents.find((event) => event.origin === 'routine').content, /^（镜头外 21 天）搬了几趟重货/);

  const unfilled = setup('abusive', 'fallback');
  pass(unfilled, 21);
  const before = new Set(listPendingRoutineEvents(P(unfilled)).map((item) => `A:${item.routineId}`));
  for (let round = 0; round < ROUTINE_FILL_ROUNDS; round += 1) ageRoutineFetalEvents(unfilled, before);
  const fallback = P(unfilled).pregnant.fetalEvents.find((event) => event.origin === 'routine');
  assert.equal(fallback.pending, false);
  assert.match(fallback.content, /日常作息的起伏/);
});

test('镜头外事件不占「同类一天一次」的名额，也不让剧情的照料递减', () => {
  const chatState = setup('devoted', 'quota');
  pass(chatState, 21);
  const result = applyToolCall(chatState, { name: 'bsFetalEvent', arguments: { female: 'A', time: '今天', kind: 'rest', change: 'slight_increase', content: '午后小睡' } });
  assert.equal(result.applied, true);
  const story = P(chatState).pregnant.fetalEvents.at(-1);
  assert.equal(story.counted, true);
});

test('校准：足月胎重照档位排序，落在 1.7.1 重新校准的数值附近', () => {
  const term = (level, seed) => {
    const chatState = setup(level, `calib-${seed}`);
    for (let guard = 0; guard < 60; guard += 1) {
      const p = P(chatState);
      if (Number(p.pregnant?.effectivePregnantDays) >= 266 || !['胚前期', '孕早期', '孕中期', '孕晚期'].includes(p.base.stage)) break;
      pass(chatState, 7);
    }
    return Number(P(chatState).pregnant.fetuses[0].weight);
  };
  const mean = (level) => {
    let sum = 0;
    for (let seed = 0; seed < 6; seed += 1) sum += term(level, seed);
    return sum / 6;
  };
  // 1.7.1：胎盘随机着床、往大长的斜率放缓，认真安胎不再每胎巨大胎（原本用心 1.197、悉心安胎 1.716）
  const reference = { abusive: 0.593, neglect: 0.776, unaware: 0.919, normal: 0.991, attentive: 1.101, devoted: 1.34 };
  const means = Object.fromEntries(Object.keys(reference).map((level) => [level, mean(level)]));
  for (const [level, expected] of Object.entries(reference)) {
    assert.ok(Math.abs(means[level] / expected - 1) < 0.08, `${level} ${means[level].toFixed(3)} ≈ ${expected}`);
  }
  assert.ok(means.abusive < means.neglect && means.neglect < means.unaware && means.unaware < means.normal
    && means.normal < means.attentive && means.attentive < means.devoted);
});

test('镜头外的日常过劳也先由母体吸收（承受系数），但不扣器官；作息、毒物不打折', () => {
  const loss = (tolerance, kind) => {
    const profile = P(setup('neglect'));
    profile.bio.breedTolerance = tolerance;
    profile.pregnant.nutrients = [{ id: 1, kind: 'placenta', embryoIds: [1], state: 'active', integrity: 1, efficiency: 1, position: { side: 0, height: -3, face: 'posterior' } }];
    const effects = applyRoutineFetalEffect(profile, kind, 'significant_decrease', '孕中期');
    assert.equal(profile.pregnant.nutrients[0].integrity, 1);
    return -effects['1'];
  };
  assert.ok(Math.abs(loss(4, 'overexertion') - loss(1, 'overexertion') * 0.25) < 1e-6);
  assert.equal(loss(4, 'other_harm'), loss(1, 'other_harm'));
  assert.equal(loss(4, 'substance'), loss(1, 'substance'));
});
