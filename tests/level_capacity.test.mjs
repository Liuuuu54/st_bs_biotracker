// 1.7.0 子宫各层容量：不看孕期阶段、看总胎量。胎量 1（一个足月胎）以内不设限，到 2（足月双胎）收到底：
// 每层最多容纳全部胎量的宫顶 40%、宫中 50%、低位 40%；每层至少容得下一个单位（一胎，或同一颗蛋整组）。
// 挤不下的往相邻层挪，胎动也不能挤进已满的层。
import assert from 'node:assert/strict';
import test, { afterEach } from 'node:test';

import * as state from '../scripts/state.js';
import { applyToolCall } from '../scripts/tools.js';
import { reconcileNourishment } from '../scripts/nourishment.js';

const REAL_RANDOM = Math.random;
afterEach(() => { Math.random = REAL_RANDOM; });

const fetus = (embryoId, over = {}) => ({
  embryoId, fusionCheckedWith: [], tags: [], fathers: `父${embryoId}`, race: '人类', fatherRace: '人类',
  gender: '女', embryoType: '胎生', weight: 1, tendencyAngle: 0, affinity: 0, amnionDurability: 100, ...over,
});

function setup(stage, fetuses, days = 230) {
  const chatState = state.createEmptyChatState();
  chatState.characters.A = {
    name: 'A', initialized: true,
    profile: {
      base: {
        stage, days: 0, isHere: true, age: 24, race: '人类', vitality: 100, libido: 0, uterinePressure: 10,
        psyStress: 0, vitalityLevel: 4, psyStressLevel: 4, eggs: 0, sperms: [], fertilizationDays: 0, latestSexDays: -1,
      },
      bio: { birthDifficulty: 1, breedTolerance: 1, gestationSpeciesSpeed: 1 },
      pregnant: {
        pregnantDays: days, effectivePregnantDays: days, fetusesCount: fetuses.length, fetuses, fetalEnergyDrain: 1,
        laborPhase: null, laborBirthNumber: 0, laborHours: 0, effectiveLaborHours: 0, presentingEmbryoId: null,
        prodromalRemainingHours: 48,
      },
      experience: {}, immune: {}, metabolism: {}, skills: [], talents: [], children: [], notify: {},
    },
  };
  return chatState;
}
const P = (chatState) => chatState.characters.A.profile;
const touch = (chatState) => applyToolCall(chatState, { name: 'bsSetCharacterPresence', arguments: { female: 'A', isPresent: true } });
const depths = (chatState) => P(chatState).pregnant.fetuses.map((f) => f.descentStage);
const perLevel = (chatState) => [-3, -2, -1].map((level) => depths(chatState).filter((value) => value === level).length);
const many = (count, over = {}) => Array.from({ length: count }, (_, i) => fetus(i + 1, over));

test('孕晚五胞胎全挤在宫顶：摊成宫顶 2、宫中 2、低位 1', () => {
  const chatState = setup('孕晚期', many(5, { descentStage: -3 }));
  touch(chatState);
  assert.deepEqual(perLevel(chatState), [2, 2, 1]);
});

test('孕晚双胎不能同层：编号大的被挤到相邻层', () => {
  const chatState = setup('孕晚期', many(2, { descentStage: -3 }));
  touch(chatState);
  assert.deepEqual(depths(chatState), [-3, -2]);
});

test('孕晚三胞胎都压在低位：各占一层', () => {
  const chatState = setup('临产期', many(3, { descentStage: -1 }));
  touch(chatState);
  assert.deepEqual(perLevel(chatState), [1, 1, 1]);
  assert.equal(depths(chatState)[0], -1, '最早的一胎留在低位');
});

test('单胎不受容量影响；总胎量未满一个足月胎时不设限，与孕期阶段无关', () => {
  const single = setup('逾期', [fetus(1, { descentStage: -1 })], 300);
  touch(single);
  assert.deepEqual(depths(single), [-1]);
  const twinsMid = setup('孕中期', many(2, { descentStage: -3 }), 150); // 胎量约 0.48
  touch(twinsMid);
  assert.deepEqual(depths(twinsMid), [-3, -3]);
  const twinsEarlyLate = setup('孕晚期', many(2, { descentStage: -3 }), 196); // 刚进孕晚，胎量约 0.94
  touch(twinsEarlyLate);
  assert.deepEqual(depths(twinsEarlyLate), [-3, -3], '刚进孕晚的双胎还挤得下');
});

test('五胞胎孕中就开始摊开，但还没收到底', () => {
  const chatState = setup('孕中期', many(5, { descentStage: -3 }), 150); // 胎量约 1.2
  touch(chatState);
  const [top] = perLevel(chatState);
  assert.ok(top < 5, '宫顶不再五胎全挤');
  // 1.7.2 起一格一胎：宫顶只有 A、B 两格，五胎同一排时宫顶最多两胎，其余摊到宫中、低位
  assert.ok(top <= 2, `宫顶 ${top} 胎`);
  const fetuses = P(chatState).pregnant.fetuses;
  assert.equal(new Set(fetuses.map((f) => `${f.row}:${f.lane}:${f.descentStage}`)).size, 5, '一格一胎');
});

test('大小悬殊时小的先被挪：两个小胎一起挤进低位，大胎独占宫中', () => {
  // 胎量 3:1:1 → 0.6／0.2／0.2；宫中装不下大胎加任一小胎，低位容得下两个小胎（0.4）
  const chatState = setup('孕晚期', [fetus(1, { weight: 3, descentStage: -2 }), fetus(2, { descentStage: -2 }), fetus(3, { descentStage: -2 })]);
  touch(chatState);
  assert.deepEqual(depths(chatState), [-2, -1, -1]);
});

test('同一颗蛋里的几胎算一个单位，一起占一层、不会被拆开', () => {
  const chatState = setup('孕晚期', [
    fetus(1, { embryoType: '卵生', descentStage: -3, identicalGroup: 1, identicalSplit: 'sac' }),
    fetus(2, { embryoType: '卵生', descentStage: -3, identicalGroup: 1, identicalSplit: 'sac' }),
    fetus(3, { embryoType: '卵生', descentStage: -3 }),
  ]);
  reconcileNourishment(P(chatState));
  const [a, b, c] = P(chatState).pregnant.fetuses;
  assert.equal(a.sacId, b.sacId, '前提：同卵双胎在同一颗蛋里');
  assert.notEqual(a.sacId, c.sacId);
  touch(chatState);
  const [d1, d2, d3] = depths(chatState);
  assert.equal(d1, d2, '同一颗蛋整组同层');
  assert.notEqual(d1, d3, '另一颗蛋被挤开');
});

test('胎动不能挤进已满的层：双胎一在宫中一在低位时，宫中那胎下不去', () => {
  Math.random = () => 0; // 每天都掷出「往下」
  const chatState = setup('孕晚期', [fetus(1, { descentStage: -2 }), fetus(2, { descentStage: -1 })], 220);
  applyToolCall(chatState, { name: 'bsPassedTime', arguments: { day: 3 } });
  assert.deepEqual(depths(chatState), [-2, -1]);
  assert.doesNotMatch(String(P(chatState).notify.secondly || ''), /第1胎下降到子宫低位/);
});
