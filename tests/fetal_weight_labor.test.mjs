// 胎重标签与胎重难产、小胎急产（1.7.1，并入 LABOR_FETAL_WEIGHT_PLAN）
import assert from 'node:assert/strict';
import test, { afterEach } from 'node:test';

import * as state from '../scripts/state.js';
import { applyToolCall, getLaborObstruction, resolveLaborPhaseHours } from '../scripts/tools.js';
import { getFetalGrowthLag, getFetalSizeTier } from '../scripts/fetal_size.js';
import { computePostpartumRecoveryDays } from '../scripts/race_config.js';

const REAL_RANDOM = Math.random;
afterEach(() => { Math.random = REAL_RANDOM; });

test('大小标签：倍数对称的一把尺', () => {
  const label = (w) => getFetalSizeTier(w).label;
  assert.equal(label(2.0), '超巨胎');
  assert.equal(label(1.99), '巨大胎');
  assert.equal(label(1.5), '巨大胎');
  assert.equal(label(1.25), '偏大');
  assert.equal(label(1.24), '');
  assert.equal(label(0.81), '');
  assert.equal(label(0.8), '偏小');
  assert.equal(label(2 / 3), '很小');
  assert.equal(label(0.5), '极小');
});

test('发育偏缓跟自己的潜力比：天生小不算', () => {
  assert.equal(getFetalGrowthLag({ weight: 0.6, weightAtConception: 0.6 }).label, '');
  assert.equal(getFetalGrowthLag({ weight: 0.75, weightAtConception: 1 }).label, '发育偏缓');
  assert.equal(getFetalGrowthLag({ weight: 0.6, weightAtConception: 1 }).label, '明显迟缓');
});

test('生过巨大胎、超巨胎：产后恢复 +10%／+20%', () => {
  const days = (largeFetusTier) => computePostpartumRecoveryDays({ largeFetusTier });
  assert.equal(days(0), 56);
  assert.equal(days(1), Math.round(56 * 1.1));
  assert.equal(days(2), Math.round(56 * 1.2));
});

const fetus = (embryoId, over = {}) => ({
  embryoId, fusionCheckedWith: [], tags: [], fathers: `父${embryoId}`, race: '人类', fatherRace: '人类',
  gender: '女', embryoType: '胎生', weight: 1, tendencyAngle: 0, affinity: 0, amnionDurability: 0, ...over,
});

function laborAt(stage, fetuses, { pregnant = {}, base = {}, realistic = true, bio = {}, experience = {} } = {}) {
  const chatState = state.createEmptyChatState();
  chatState.characters.A = {
    name: 'A', initialized: true,
    profile: {
      base: { stage, days: 0, isHere: true, age: 24, race: '人类', vitality: 100, libido: 0, uterinePressure: 120,
        psyStress: 0, vitalityLevel: 4, psyStressLevel: 4, eggs: 0, sperms: [], fertilizationDays: 0, latestSexDays: -1, ...base },
      bio: { birthDifficulty: 1, breedTolerance: 1, gestationSpeciesSpeed: 1, ...bio },
      pregnant: { pregnantDays: 280, effectivePregnantDays: 280, fetusesCount: fetuses.length, fetuses, fetalEnergyDrain: 1,
        laborPhase: null, laborBirthNumber: 0, laborHours: 0, effectiveLaborHours: 0, presentingEmbryoId: null, ...pregnant },
      experience, immune: { realisticLabor: realistic }, metabolism: {}, skills: [], talents: [], children: [], notify: {},
    },
  };
  return chatState;
}
const P = (chatState) => chatState.characters.A.profile;
const passHours = (chatState, hour) => applyToolCall(chatState, { name: 'bsPassedTime', arguments: { hour } });
const descending = (weight, options = {}) => laborAt('第二产程', [fetus(1, { descentStage: 0, weight })], {
  ...options, pregnant: { laborPhase: '胎体下降', laborBirthNumber: 1, presentingEmbryoId: 1, ...(options.pregnant || {}) },
});

test('超巨胎在真实模式下降时判一次头盆不称：卡在入口，只能手术产', () => {
  Math.random = () => 0.999;
  const chatState = descending(2.5);
  passHours(chatState, 1);
  assert.equal(P(chatState).pregnant.fetuses[0].cephalopelvic, true);
  assert.equal(getLaborObstruction(P(chatState))?.type, 'cephalopelvic');
  assert.match(String(P(chatState).notify.firstly), /手术产/);
  passHours(chatState, 30);
  assert.equal(P(chatState).children.length, 0, '普通时间推进解不开');
  const surgery = applyToolCall(chatState, { name: 'bsChildbirth', arguments: { female: 'A' } });
  assert.equal(surgery.applied, true, surgery.message);
  assert.equal(P(chatState).children.length, 1);
});

test('头盆不称只判一次；乱数 0、非真实模式、未到超巨胎、离场都不卡', () => {
  Math.random = () => 0;
  const lucky = descending(2.5);
  passHours(lucky, 1);
  assert.equal(P(lucky).pregnant.fetuses[0].cephalopelvic, false, '判过了，记成 false 不重抽');
  Math.random = () => 0.999;
  passHours(lucky, 1);
  assert.equal(P(lucky).pregnant.fetuses[0].cephalopelvic, false);
  for (const [label, chatState] of [
    ['非真实模式', descending(2.5, { realistic: false })],
    ['巨大胎', descending(1.9)],
    ['离场', descending(2.5, { base: { isHere: false } })],
  ]) {
    passHours(chatState, 1);
    assert.equal(P(chatState).pregnant.fetuses[0]?.cephalopelvic, undefined, label);
  }
});

test('承载耐受与经产抵消偏大难产：耐受 4 倍、经产 3 次时 3.0 的超巨胎机率约 0.32 × 0.25 × 0.55', () => {
  // 乱数 0.96：机率要超过 4% 才会卡；打折后约 4.4%，刚好卡；再给耐受 5 倍就不卡
  Math.random = () => 0.96;
  const stuck = descending(3.0, { bio: { breedTolerance: 4 }, experience: { naturalBirthExperience: 3 } });
  passHours(stuck, 1);
  assert.equal(P(stuck).pregnant.fetuses[0].cephalopelvic, true);
  const free = descending(3.0, { bio: { breedTolerance: 5 }, experience: { naturalBirthExperience: 3 } });
  passHours(free, 1);
  assert.equal(P(free).pregnant.fetuses[0].cephalopelvic, false);
});

test('巨大胎的肩难产：活力与宫压正常也可能在先露部出来时卡住', () => {
  Math.random = () => 0.999;
  const chatState = laborAt('第二产程', [fetus(1, { descentStage: 2, weight: 1.6 })], {
    pregnant: { laborPhase: '胎体娩出', laborBirthNumber: 1, presentingEmbryoId: 1 },
  });
  passHours(chatState, 3);
  assert.equal(P(chatState).pregnant.fetuses[0]?.shoulderDystocia, true);
  assert.equal(P(chatState).children.length, 0);
  const normal = laborAt('第二产程', [fetus(1, { descentStage: 2, weight: 1.4 })], {
    pregnant: { laborPhase: '胎体娩出', laborBirthNumber: 1, presentingEmbryoId: 1 },
  });
  passHours(normal, 3);
  assert.equal(P(normal).children.length, 1, '偏大不给硬难产');
});

test('第一产程：小的开得快（× 胎重^0.5），大的不放慢', () => {
  const hours = (weight) => resolveLaborPhaseHours(P(laborAt('第一产程', [fetus(1, { weight })])), '第一产程', '潜伏期', undefined, { fullStage: true });
  assert.ok(Math.abs(hours(0.5) / hours(1) - Math.sqrt(0.5)) < 1e-9);
  assert.equal(hours(2), hours(1));
});

test('小胎急产：很小、宫缩够强时，真实模式也会一口气开全', () => {
  Math.random = () => 0.999;
  const chatState = laborAt('第一产程', [fetus(1, { descentStage: 0, weight: 0.4 })], {
    pregnant: { laborPhase: '潜伏期', presentingEmbryoId: 1 }, base: { uterinePressure: 9999 },
  });
  passHours(chatState, 1);
  assert.equal(P(chatState).base.stage, '第二产程');
  assert.match(String(P(chatState).notify.secondly), /很小/);
  const normal = laborAt('第一产程', [fetus(1, { descentStage: 0, weight: 0.8 })], {
    pregnant: { laborPhase: '潜伏期', presentingEmbryoId: 1 }, base: { uterinePressure: 9999 },
  });
  passHours(normal, 1);
  assert.equal(P(normal).base.stage, '第一产程', '偏小不急产');
});
