// 1.8.0：胎体下降拖长只算实际花在下降上的时数；提前走完、带进娩出的时间不算下降。
import assert from 'node:assert/strict';
import test, { afterEach } from 'node:test';

import * as state from '../scripts/state.js';
import { applyToolCall, LABOR_FETAL_HARM, resolveLaborPhaseHours, setRoutineFetalEventsEnabled } from '../scripts/tools.js';
import { reconcileNourishment } from '../scripts/nourishment.js';
import { setRacePhysiologyOverrides } from '../scripts/race_config.js';

setRoutineFetalEventsEnabled(false);
// 产程拉长，几小时的推进才停得在下降或娩出途中
setRacePhysiologyOverrides({ 人类: { birthDifficulty: 10 } });
const REAL_RANDOM = Math.random;
afterEach(() => { Math.random = REAL_RANDOM; });

/**
 * 停在第 1 胎下降途中：left 是离门槛还差的有效时数，over 是已下降时数减去「预期 × 2」。
 * 乱数固定 0.5，其余条件相同，只改 over 就能看出这段扣了多少。
 */
function descending({ embryoType = '胎生', left, over, pressure = 75, fetus = {}, realistic = false, size = 1 }) {
  Math.random = () => 0.5;
  const fetuses = Array.from({ length: size }, (_, i) => ({
    embryoId: i + 1, fusionCheckedWith: [], tags: [], fathers: '甲', race: '人类', fatherRace: '人类', gender: '女',
    embryoType, weight: 1, tendencyAngle: 0, affinity: 0, amnionDurability: 100, health: 80, conceivedAtDays: 0,
    descentStage: i ? -2 : 1, ...fetus,
  }));
  const chat = state.createEmptyChatState();
  const profile = {
    base: {
      stage: '第二产程', days: 0, isHere: true, age: 24, race: '人类', vitality: 100, libido: 0, uterinePressure: pressure,
      psyStress: 10, vitalityLevel: 4, psyStressLevel: 4, eggs: 0, sperms: [], fertilizationDays: 0, latestSexDays: -1,
    },
    bio: { birthDifficulty: 10, breedTolerance: 1, gestationSpeciesSpeed: 1 },
    pregnant: {
      pregnantDays: 280, effectivePregnantDays: 280, fetusesCount: size, fetuses, fetalEnergyDrain: 1,
      laborPhase: '胎体下降', laborBirthNumber: 1, laborHours: 0, effectiveLaborHours: 0, laborPain: 0, presentingEmbryoId: 1,
      prodromalRemainingHours: 0, prodromalDelayProgressHours: 0,
      // 蛋壳走到下降为止的节点都磨过了，门槛不会在推进时再变
      membraneWear: { 1: ['engaged', 'firstStageDone', 'canal'] },
    },
    experience: {}, immune: { realisticLabor: realistic, metabolism: true }, metabolism: {}, skills: [], talents: [], children: [], notify: {},
  };
  chat.characters.A = { name: 'A', initialized: true, profile };
  reconcileNourishment(profile);
  const threshold = resolveLaborPhaseHours(profile, '第二产程', '胎体下降');
  const descentHours = Math.max(0, threshold * LABOR_FETAL_HARM.prolongedFactor + over);
  if (left !== undefined) profile.pregnant.effectiveLaborHours = threshold - left;
  profile.pregnant.fetuses[0].laborRecord = { complications: [], injuries: [], descentHours };
  return { chat, descentHours };
}
const pass = (chat, hour) => {
  const result = applyToolCall(chat, { name: 'bsPassedTime', arguments: { hour } });
  assert.equal(result.applied, true, result.message);
  return chat.characters.A.profile;
};
const near = (actual, expected, tol, label) => assert.ok(Math.abs(actual - expected) <= tol, `${label}：${actual} ≠ ${expected}`);
const EARLY = -Infinity; // 才刚开始下降，当作不扣伤的对照

for (const embryoType of ['胎生', '卵生']) {
  const strength = (profile) => (embryoType === '卵生'
    ? profile.pregnant.nutrients[0].integrity
    : profile.pregnant.fetuses[0].health / 100);

  test(`${embryoType}：下降提前走完，带进娩出的时间不算下降、也不扣伤`, () => {
    const run = (over) => {
      const { chat, descentHours } = descending({ embryoType, left: 0.5, over });
      const profile = pass(chat, 3);
      assert.equal(profile.pregnant.laborPhase, '胎体娩出');
      return { profile, used: profile.pregnant.fetuses[0].laborRecord.descentHours - descentHours };
    };
    const { profile, used } = run(0);
    assert.ok(used > 0.3 && used < 1.5, `实际下降 ${used}`);
    near(used + profile.pregnant.laborHours, 3, 0.02, '下降加娩出等于经过的时间');
    near(strength(run(EARLY).profile) - strength(profile), used * LABOR_FETAL_HARM.prolongedPerHour, 0.0011, '只扣实际下降的时数');
    assert.ok(profile.pregnant.fetuses[0].laborRecord.complications.includes('prolonged_second_stage'));
  });

  test(`${embryoType}：没走完下降时整段都算，跨过界线只扣超出的部分`, () => {
    const run = (over) => {
      const { chat, descentHours } = descending({ embryoType, over });
      const profile = pass(chat, 2);
      assert.equal(profile.pregnant.laborPhase, '胎体下降');
      near(profile.pregnant.fetuses[0].laborRecord.descentHours - descentHours, 2, 0.011, '两小时都在下降');
      return strength(profile);
    };
    const control = run(EARLY);
    near(control - run(0), 0.02, 0.0011, '已经超时，两小时全扣');
    near(control - run(-1.5), 0.005, 0.0011, '只有最后半小时超出');
  });
}

test('走完下降时还没拖过界线：带走的时间不会被误记成第二产程延长', () => {
  const { chat } = descending({ left: 0.5, over: -1.5 });
  const [fetus] = pass(chat, 3).pregnant.fetuses;
  assert.deepEqual(fetus.laborRecord.complications, []);
});

test('分次推进与一次推进：下降时数各算一次，不重复', () => {
  const { chat, descentHours } = descending({ left: 2.5, over: 0 });
  let profile;
  for (let hour = 0; hour < 5; hour += 1) profile = pass(chat, 1);
  assert.equal(profile.pregnant.laborPhase, '胎体娩出');
  near(profile.pregnant.fetuses[0].laborRecord.descentHours - descentHours + profile.pregnant.laborHours, 5, 0.06, '下降加娩出等于经过的时间');
});

test('急产快速通道：娩出前先把这段下降结清，只扣一次', () => {
  const run = (over) => {
    const { chat } = descending({ over, pressure: 9999, size: 2 });
    const profile = pass(chat, 4);
    assert.equal(profile.children.length, 1, '一次急产只生先露胎');
    return profile.children[0].birth;
  };
  const late = run(0);
  const control = run(EARLY);
  assert.deepEqual(late.complications, ['prolonged_second_stage']);
  assert.deepEqual(control.complications, []);
  near(control.healthRatio - late.healthRatio, 0.04, 0.0101, '四小时扣 4%');
});

test('硬阻塞：只算卡住的伤，不再叠下降拖长', () => {
  const { chat, descentHours } = descending({ over: 0, pressure: 120, realistic: true, fetus: { tendencyAngle: 90, descentStage: -1 } });
  const [fetus] = pass(chat, 3).pregnant.fetuses;
  assert.equal(fetus.laborRecord.obstructedHours, 3);
  assert.equal(fetus.laborRecord.descentHours, descentHours);
  assert.deepEqual(fetus.laborRecord.complications, ['transverse']);
});
