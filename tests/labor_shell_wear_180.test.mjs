// 1.8.0：产程中有实体蛋壳挡着的内膜，按时间的磨损只算一半；没有壳的一律照旧。
import assert from 'node:assert/strict';
import test, { afterEach } from 'node:test';

import * as state from '../scripts/state.js';
import { applyToolCall, setRoutineFetalEventsEnabled, SHELLED_LABOR_AMNION_WEAR } from '../scripts/tools.js';
import { reconcileNourishment } from '../scripts/nourishment.js';
import { setRacePhysiologyOverrides } from '../scripts/race_config.js';

setRoutineFetalEventsEnabled(false);
// 产程拉长，几小时内停在同一个分期
setRacePhysiologyOverrides({ 人类: { birthDifficulty: 10 } });
const REAL_RANDOM = Math.random;
afterEach(() => { Math.random = REAL_RANDOM; });

const RATE = { 第一产程: 0.35, 第二产程: 0.75 };

/** 从某个产程开头起步，推进后回传 profile；tune 在器官建好之后改状态 */
function labor(stage, fetuses, { days = 280, hours = [1], tune } = {}) {
  Math.random = () => 0.5;
  const chat = state.createEmptyChatState();
  const profile = {
    base: {
      stage, days: 0, isHere: true, age: 24, race: '人类', vitality: 100, libido: 0, uterinePressure: 60,
      psyStress: 0, vitalityLevel: 4, psyStressLevel: 4, eggs: 0, sperms: [], fertilizationDays: 0, latestSexDays: -1,
    },
    bio: { birthDifficulty: 10, breedTolerance: 1, gestationSpeciesSpeed: 1 },
    pregnant: {
      pregnantDays: days, effectivePregnantDays: days, fetusesCount: fetuses.length, fetalEnergyDrain: 1,
      laborPhase: null, laborBirthNumber: 0, laborHours: 0, effectiveLaborHours: 0, laborPain: 0, presentingEmbryoId: 1,
      // 节点磨损另有测试，这里先记成都磨过了，只剩按时间的磨损
      membraneWear: Object.fromEntries(fetuses.map((_, i) => [i + 1, ['engaged', 'firstStageDone', 'canal', 'crowned']])),
      fetuses: fetuses.map((over, i) => ({
        embryoId: i + 1, fusionCheckedWith: [], tags: [], fathers: '甲', race: '人类', fatherRace: '人类', gender: '女',
        weight: 1, tendencyAngle: 0, affinity: 0, amnionDurability: 100, health: 80, conceivedAtDays: 0, ...over,
      })),
    },
    experience: {}, immune: { metabolism: true }, metabolism: {}, skills: [], talents: [], children: [], notify: {},
  };
  chat.characters.A = { name: 'A', initialized: true, profile };
  reconcileNourishment(profile, { random: () => 0.99 });
  tune?.(profile.pregnant);
  for (const hour of hours) assert.equal(applyToolCall(chat, { name: 'bsPassedTime', arguments: { hour } }).applied, true);
  return chat.characters.A.profile;
}
const near = (actual, expected, label, tol = 1e-6) => assert.ok(Math.abs(actual - expected) <= tol, `${label}：${actual} ≠ ${expected}`);
/** 先露那一囊的磨损，换算成「每小时、每点胎儿负担」的倍率 */
function wearRatio(stage, fetuses, options) {
  const { pregnant } = labor(stage, fetuses, options);
  return (100 - pregnant.fetuses[0].amnionDurability) / (RATE[stage] * Math.max(1, pregnant.fetalEnergyDrain));
}

for (const stage of Object.keys(RATE)) {
  test(`${stage}：带壳的蛋减半，同壳整颗只算一次`, () => {
    near(wearRatio(stage, [{ embryoType: '卵生' }]), SHELLED_LABOR_AMNION_WEAR, '单颗蛋');
    const pair = [{ embryoType: '卵生', sacId: 1 }, { embryoType: '卵生', sacId: 1 }];
    near(wearRatio(stage, pair), SHELLED_LABOR_AMNION_WEAR, '双黄蛋');
    const { fetuses } = labor(stage, pair).pregnant;
    assert.equal(fetuses[0].amnionDurability, fetuses[1].amnionDurability, '同壳共用一份内膜');
  });

  test(`${stage}：胎转卵生转了卵才减半，没转卵的照旧`, () => {
    near(wearRatio(stage, [{ embryoType: '胎转卵生', shellFate: 'egg' }]), SHELLED_LABOR_AMNION_WEAR, '已转卵');
    near(wearRatio(stage, [{ embryoType: '胎转卵生', shellFate: 'live' }]), 1, '锁定生胎');
    near(wearRatio(stage, [{ embryoType: '胎转卵生', shellFate: 'candidate' }], { days: 150 }), 1, '还在等转卵');
  });

  test(`${stage}：没有蛋壳的膜照旧`, () => {
    for (const embryoType of ['胎生', '不定型', '卵胎生']) near(wearRatio(stage, [{ embryoType }]), 1, embryoType);
    near(wearRatio(stage, [{ embryoType: '卵生' }], { days: 180 }), 1, '壳还没长成');
    const lost = (pregnant) => { for (const organ of pregnant.nutrients) organ.integrity = 0; };
    near(wearRatio(stage, [{ embryoType: '卵生' }], { days: 190, tune: lost }), 1, '第 196 日以前失壳');
  });
}

test('混合妊娠：折扣只给那颗蛋，不分给同宫的胎生胎', () => {
  const wear = (types) => labor('第一产程', types.map((embryoType) => ({ embryoType }))).pregnant.fetuses.map((fetus) => 100 - fetus.amnionDurability);
  const [egg, live] = wear(['卵生', '胎生']);
  const [first, second] = wear(['胎生', '胎生']);
  near(egg / first, SHELLED_LABOR_AMNION_WEAR, '蛋减半');
  near(live, second, '旁边的胎生胎照旧');
});

test('一次推进与逐小时推进：减半后的磨损一致', () => {
  const jump = labor('第一产程', [{ embryoType: '卵生' }], { hours: [4] }).pregnant.fetuses[0].amnionDurability;
  const steps = labor('第一产程', [{ embryoType: '卵生' }], { hours: [1, 1, 1, 1] }).pregnant.fetuses[0].amnionDurability;
  near(jump, steps, '四小时', 0.01);
  near(100 - jump, 4 * 0.35 * SHELLED_LABOR_AMNION_WEAR, '四小时的磨损', 0.02);
});

test('快磨穿的膜：有壳的撑过这一小时，没有壳的破水', () => {
  const thin = { amnionDurability: 0.3 };
  assert.ok(labor('第一产程', [{ embryoType: '卵生', ...thin }]).pregnant.fetuses[0].amnionDurability > 0);
  assert.ok(labor('第一产程', [{ embryoType: '胎生', ...thin }]).pregnant.fetuses[0].amnionDurability <= 0);
});
