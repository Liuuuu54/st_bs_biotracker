// 1.8.0：同一段产程不管一次推几小时，蛋壳、内膜、健康与出生结果都要一样。
import assert from 'node:assert/strict';
import test, { afterEach } from 'node:test';

import * as state from '../scripts/state.js';
import { applyToolCall, LABOR_FETAL_HARM, resolveLaborPhaseHours, setRoutineFetalEventsEnabled } from '../scripts/tools.js';
import { reconcileNourishment } from '../scripts/nourishment.js';
import { setRacePhysiologyOverrides } from '../scripts/race_config.js';

setRoutineFetalEventsEnabled(false);
setRacePhysiologyOverrides({ 人类: { birthDifficulty: 5 } });
const REAL_RANDOM = Math.random;
afterEach(() => { Math.random = REAL_RANDOM; });

const STEPS = [1, 3, 6, 12];

/** 乱数固定 0.5：不同步长只差在时间怎么切 */
function pregnancy({ embryoType = '卵生', size = 1, shared = false, stage = '第二产程', phase = '胎体下降', fetus = {}, pregnant = {}, base = {}, immune = {}, bio = {} } = {}) {
  Math.random = () => 0.5;
  const fetuses = Array.from({ length: size }, (_, i) => ({
    embryoId: i + 1, fusionCheckedWith: [], tags: [], fathers: '甲', race: '人类', fatherRace: '人类', gender: '女',
    embryoType, weight: 1, tendencyAngle: 0, affinity: 0, amnionDurability: 100, health: 80, conceivedAtDays: 0,
    descentStage: stage === '产兆前驱' ? -1 : i && !shared ? -2 : 1, ...fetus,
  }));
  const chat = state.createEmptyChatState();
  const profile = {
    base: {
      stage, days: 0, isHere: true, age: 24, race: '人类', vitality: 100, libido: 0, uterinePressure: 90,
      psyStress: 10, vitalityLevel: 4, psyStressLevel: 4, eggs: 0, sperms: [], fertilizationDays: 0, latestSexDays: -1, ...base,
    },
    bio: { birthDifficulty: 5, breedTolerance: 1, gestationSpeciesSpeed: 1, ...bio },
    pregnant: {
      // 识别码固定，产后组织等照它抽的事才每次一样
      pregnancyKey: 'labor-step', pregnantDays: 280, effectivePregnantDays: 280, fetusesCount: size, fetuses, fetalEnergyDrain: 1,
      laborPhase: phase, laborBirthNumber: 1, laborHours: 0, effectiveLaborHours: 0, laborPain: 0,
      presentingEmbryoId: stage === '第二产程' ? 1 : null, prodromalRemainingHours: 0, prodromalDelayProgressHours: 0, ...pregnant,
    },
    experience: {}, immune: { metabolism: true, ...immune }, metabolism: {}, skills: [], talents: [], children: [], notify: {},
  };
  chat.characters.A = { name: 'A', initialized: true, profile };
  reconcileNourishment(profile);
  if (shared) for (const item of profile.pregnant.fetuses) item.sacId = 1;
  return chat;
}

const profileOf = (chat) => chat.characters.A.profile;
function advance(source, step, hours) {
  Math.random = () => 0.5;
  const chat = structuredClone(source);
  for (let at = 0; at < hours; at += step) {
    const result = applyToolCall(chat, { name: 'bsPassedTime', arguments: { hour: step } });
    assert.equal(result.applied, true, result.message);
  }
  return profileOf(chat);
}

/** 每个成员的结果：待孵的看蛋，直接出生的看孩子，还在肚里的看胎儿与器官 */
function outcome(profile) {
  return {
    stage: profile.base.stage,
    phase: profile.pregnant?.laborPhase ?? null,
    progress: [profile.pregnant?.laborHours ?? 0, profile.pregnant?.effectiveLaborHours ?? 0],
    days: profile.pregnant?.effectivePregnantDays,
    eggs: (profile.hatchingEggs || []).map((egg) => ({
      laid: egg.laidAtMinute, shell: egg.shellIntegrity, membrane: egg.amnionDurability / 100,
      members: egg.members.map((member) => ({ id: member.embryoId, health: member.health, reserve: member.reserve, days: member.ownDays })),
    })),
    children: profile.children.map((child) => ({ name: child.name, health: child.birth?.healthRatio, injuries: child.birth?.injuries, complications: child.birth?.complications })),
    fetuses: (profile.pregnant?.fetuses || []).map((fetus) => ({ id: fetus.embryoId, health: fetus.health, membrane: fetus.amnionDurability / 100, depth: fetus.descentStage, angle: fetus.tendencyAngle })),
    organs: (profile.pregnant?.nutrients || []).map((organ) => organ.integrity),
  };
}

/** 数字容许 tol，其余（顺序、成员、阶段、并发症）必须一样 */
function same(actual, expected, tol, path = '') {
  if (typeof expected === 'number') {
    const limit = path.endsWith('laid') ? 1 : tol;
    assert.ok(typeof actual === 'number' && Math.abs(actual - expected) <= limit, `${path}：${actual} ≠ ${expected}`);
  } else if (expected && typeof expected === 'object') {
    assert.deepEqual(Object.keys(actual || {}), Object.keys(expected), path);
    for (const key of Object.keys(expected)) same(actual[key], expected[key], tol, `${path}.${key}`);
  } else assert.equal(actual, expected, path);
}

function compare(chat, hours, tol = 2e-5) {
  const results = STEPS.map((step) => outcome(advance(chat, step, hours)));
  results.forEach((result, i) => same(result, results[0], tol, `每次 ${STEPS[i]} 小时`));
  return results[0];
}

/** 停在下降途中，再走一小时就拖过界线；壳一边扣，门槛一边降 */
function prolonged(options = {}) {
  const chat = pregnancy(options);
  const { pregnant } = profileOf(chat);
  const threshold = resolveLaborPhaseHours(profileOf(chat), '第二产程', '胎体下降');
  Object.assign(pregnant, { pushFatigue: 100, effectiveLaborHours: threshold * 0.4 });
  const descentHours = threshold * LABOR_FETAL_HARM.prolongedFactor - 1.3;
  for (const fetus of pregnant.fetuses) fetus.laborRecord = { complications: [], injuries: [], descentHours };
  return chat;
}

for (const [label, options] of [['单胎蛋', {}], ['同壳双胎', { size: 2, shared: true }], ['胎生', { embryoType: '胎生' }]]) {
  test(`${label}：下降拖长后每次推 1、3、6、12 小时，伤势与出生结果相同`, () => {
    const hours = options.size > 1 ? 144 : 48;
    const result = compare(prolonged(options), hours);
    if (options.embryoType) assert.deepEqual(result.children[0].complications, ['prolonged_second_stage']);
    else {
      assert.equal(result.eggs.length, 1);
      assert.equal(result.eggs[0].members.length, options.size || 1);
      const untouched = pregnancy(options);
      profileOf(untouched).pregnant.pushFatigue = 100;
      profileOf(untouched).pregnant.effectiveLaborHours = resolveLaborPhaseHours(profileOf(untouched), '第二产程', '胎体下降') * 0.4;
      assert.ok(result.eggs[0].shell < outcome(advance(untouched, 1, hours)).eggs[0].shell - 0.01, '真的因为拖长扣了壳');
    }
  });
}

test('薄膜卵：下降途中内膜变薄让门槛下降，步长不影响结果', () => {
  // 孕中期还没成硬壳，难度看内膜剩多少
  const chat = pregnancy({ base: { uterinePressure: 40 }, pregnant: { pregnantDays: 170, effectivePregnantDays: 170, fetalEnergyDrain: 2, pushFatigue: 100, laborEffortManual: true, laborEffort: 'push' } });
  for (const organ of profileOf(chat).pregnant.nutrients) organ.integrity = 0;
  const before = resolveLaborPhaseHours(profileOf(chat), '第二产程', '胎体下降');
  const halfway = advance(chat, 1, 12);
  assert.equal(halfway.pregnant.laborPhase, '胎体下降');
  assert.ok(resolveLaborPhaseHours(halfway, '第二产程', '胎体下降') < before - 1e-3, '内膜变薄，门槛真的降了');
  for (const hours of [24, 36, 60]) compare(chat, hours, 2e-3);
});

test('内膜照经过的时数磨：极短的一段不补到下限，很久的一段也不封顶', () => {
  const wear = (chat, minutes) => {
    Math.random = () => 0.5;
    const copy = structuredClone(chat);
    assert.equal(applyToolCall(copy, { name: 'bsPassedTime', arguments: { minute: minutes } }).applied, true);
    assert.equal(profileOf(copy).base.stage, '第一产程');
    return 100 - profileOf(copy).pregnant.fetuses[0].amnionDurability;
  };
  // 难度拉高，第一产程才撑得过一天多
  const chat = pregnancy({ embryoType: '胎生', stage: '第一产程', phase: '潜伏期', fetus: { descentStage: 0 }, bio: { birthDifficulty: 60 } });
  const hourly = wear(chat, 60);
  assert.ok(hourly > 0);
  assert.ok(Math.abs(wear(chat, 6) - hourly / 10) < 1e-6, '六分钟只磨十分之一小时');
  assert.ok(Math.abs(wear(chat, 60 * 40) - hourly * 40) < 1e-6, '四十小时就磨四十小时');
});

test('孕日逐小时累加：同一孕周只结算一次', () => {
  // 从第 277 天逐小时累加，走到第 40 周（280 天）时会差一点点尾数
  const chat = pregnancy({
    stage: '产兆前驱', phase: null,
    pregnant: { effectivePregnantDays: 277, pregnantDays: 277, prodromalRemainingHours: 96, healthSettledWeek: 39, prenatalCare: 'abusive' },
  });
  const health = STEPS.map((step) => advance(chat, step, 84).pregnant.fetuses[0].health);
  assert.ok(health[0] < 80, '第 40 周结算过');
  for (const value of health) assert.ok(Math.abs(value - health[0]) < 1e-3, health.join('／'));
  const days = advance(chat, 1, 72).pregnant.effectivePregnantDays;
  assert.equal(days, 280, '走到整天就是整天');
});

test('产兆前驱中途进入产程：孕日停在前驱结束那一刻', () => {
  const chat = pregnancy({ embryoType: '胎生', stage: '产兆前驱', phase: null, pregnant: { prodromalRemainingHours: 5 } });
  const at = STEPS.map((step) => advance(chat, step, 12).pregnant.pregnantDays);
  for (const days of at) assert.ok(Math.abs(days - (280 + 5 / 24)) < 1e-6, at.join('／'));
});

test('分壳双胎：第一胎娩出后，第二胎的位置、负担与间歇期照当下算', () => {
  const result = compare(pregnancy({ size: 2, stage: '产兆前驱', phase: null, pregnant: { prodromalRemainingHours: 24 } }), 240);
  assert.deepEqual(result.eggs.map((egg) => egg.members.length), [1, 1]);
});

test('急产不变：宫压满时每次推进只急产一次，用掉整段时间', () => {
  const chat = pregnancy({ embryoType: '胎生', size: 3, base: { uterinePressure: 9999 } });
  const profile = advance(chat, 12, 12);
  assert.equal(profile.children.length, 1);
  assert.equal(profile.pregnant.fetuses.length, 2);
  assert.equal(profile.pregnant.laborPhase, '胎体下降');
  assert.equal(profile.pregnant.laborHours, 0, '剩下的时间不再推进下一胎');
  assert.equal(profile.pregnant.pushFatigue, 30);
});

test('一次推很久只留当下的进度，不逐小时堆叠通知', () => {
  const chat = pregnancy();
  profileOf(chat).pregnant.pushFatigue = 100;
  const text = String(advance(chat, 12, 12).notify.secondly);
  assert.ok((text.match(/进度/g) || []).length <= 1, text);
});
