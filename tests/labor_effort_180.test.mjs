// 1.8.0：下降与娩出没指定推或休时自动轮替；宫脱照实际用力的时数算；胎位不正分到疼痛、疲劳与宫脱。
import assert from 'node:assert/strict';
import test, { afterEach } from 'node:test';

import * as state from '../scripts/state.js';
import { applyToolCall, POSITION_SKEW_EFFECTS, setRoutineFetalEventsEnabled } from '../scripts/tools.js';
import { reconcileNourishment } from '../scripts/nourishment.js';
import { setRacePhysiologyOverrides } from '../scripts/race_config.js';

setRoutineFetalEventsEnabled(false);
setRacePhysiologyOverrides({ 人类: { birthDifficulty: 5 } });
const REAL_RANDOM = Math.random;
afterEach(() => { Math.random = REAL_RANDOM; });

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

const effort = (chat, action) => assert.equal(applyToolCall(chat, { name: 'bsAssistFetalPosition', arguments: { female: 'A', action } }).applied, true);
const minutes = (source, step, total) => {
  Math.random = () => 0.5;
  const chat = structuredClone(source);
  for (let at = 0; at < total; at += step) assert.equal(applyToolCall(chat, { name: 'bsPassedTime', arguments: { minute: step } }).applied, true);
  return chat;
};
const near = (actual, expected, tol, label = '') => assert.ok(Math.abs(actual - expected) <= tol, `${label} ${actual} ≠ ${expected}`);
const manual = (chat, action) => { const copy = structuredClone(chat); effort(copy, action); return copy; };

test('没指定时累到 60 就歇、退到 20 再推，疲劳不会超过 60', () => {
  let chat = pregnancy({ fetus: { weight: 1.5 } });
  const seen = new Set(); let peak = 0;
  for (let i = 0; i < 60; i += 1) {
    chat = minutes(chat, 5, 5);
    const { pregnant } = profileOf(chat);
    if (!['胎体下降', '胎体娩出'].includes(pregnant.laborPhase)) break;
    seen.add(pregnant.laborEffort || 'push'); peak = Math.max(peak, pregnant.pushFatigue);
  }
  assert.deepEqual([...seen].sort(), ['push', 'rest']);
  assert.ok(peak <= 60 + 1e-6 && peak > 50, String(peak));
});

test('自动轮替比硬撑着一直推更快生完', () => {
  const chat = pregnancy({ fetus: { weight: 2 } });
  const hoursTo = (source) => { let at = 0; let run = source; while (profileOf(run).base.stage === '第二产程' && at < 200) { run = minutes(run, 30, 30); at += 0.5; } return at; };
  assert.ok(hoursTo(chat) < hoursTo(manual(chat, 'push')) * 0.7);
});

test('轮替的切换点与推进步长无关：1、3、6 小时结果相同', () => {
  const chat = pregnancy({ fetus: { weight: 2.5, tendencyAngle: 45 }, base: { uterinePressure: 120 } });
  const [one, ...rest] = [1, 3, 6].map((step) => profileOf({ characters: { A: { profile: advance(chat, step, 6) } } }));
  assert.equal(one.base.stage, '第二产程');
  for (const other of rest) {
    assert.equal(other.pregnant.laborPhase, one.pregnant.laborPhase);
    assert.equal(other.pregnant.laborEffort, one.pregnant.laborEffort);
    near(other.pregnant.pushFatigue, one.pregnant.pushFatigue, 1e-4, '疲劳');
    near(other.pregnant.effectiveLaborHours, one.pregnant.effectiveLaborHours, 1e-4, '进度');
    assert.ok(one.base.prolapse > 0.05);
    near(other.base.prolapse, one.base.prolapse, 0.01, '宫脱');
  }
});

test('明确指定就照指定的来，换到有预设的阶段才恢复自动', () => {
  const chat = manual(pregnancy({ fetus: { weight: 2 } }), 'push');
  const later = profileOf(minutes(chat, 60, 180)).pregnant;
  assert.equal(later.laborEffort, 'push');
  assert.ok(later.pushFatigue > 99);
  const resting = profileOf(minutes(manual(pregnancy({ fetus: { weight: 2 } }), 'rest'), 60, 180)).pregnant;
  assert.equal(resting.laborEffort, 'rest');
  assert.equal(resting.pushFatigue, 0);
  const born = profileOf(minutes(manual(pregnancy({ size: 2, embryoType: '胎生', pregnant: { laborPhase: '胎体娩出', effectiveLaborHours: 999 } }), 'push'), 1, 1)).pregnant;
  assert.equal(born.laborPhase, '间歇期');
  assert.equal(born.laborEffortManual, undefined);
});

test('卡住时没指定就歇着：疲劳消退、宫脱不加重；明确要她推才白费力气', () => {
  const stuck = pregnancy({ embryoType: '胎生', fetus: { tendencyAngle: 90, descentStage: 0 }, immune: { realisticLabor: true }, pregnant: { pushFatigue: 50 }, base: { uterinePressure: 140 } });
  const auto = profileOf(minutes(stuck, 60, 120));
  assert.equal(auto.pregnant.laborPhase, '胎体下降');
  assert.equal(auto.pregnant.laborEffort, 'rest');
  assert.equal(auto.pregnant.pushFatigue, 0);
  assert.equal(auto.base.prolapse || 0, 0);
  const pushed = profileOf(minutes(manual(stuck, 'push'), 60, 120));
  assert.equal(pushed.pregnant.pushFatigue, 100);
  assert.ok(pushed.base.prolapse > 0.1);
});

test('宫脱只算实际用力的时数：一直歇着反而回复；与推进步长无关', () => {
  const chat = pregnancy({ fetus: { weight: 2.5 }, base: { prolapse: 1, uterinePressure: 140 } });
  assert.ok(profileOf(minutes(manual(chat, 'rest'), 60, 180)).base.prolapse < 1);
  const push = manual(chat, 'push');
  const values = [10, 60, 180].map((step) => profileOf(minutes(push, step, 180)).base.prolapse);
  assert.ok(values[0] > 1.1);
  values.forEach((value) => near(value, values[0], 0.006));
});

test('从第一产程走进第二产程：之前的时间不算用力，宫脱不随步长改变', () => {
  const chat = pregnancy({ stage: '第一产程', phase: '过渡期', pregnant: { effectiveLaborHours: 0 }, fetus: { weight: 2.5 }, base: { uterinePressure: 110 } });
  const values = [30, 120, 720].map((step) => profileOf(minutes(chat, step, 720)));
  assert.equal(values[0].base.stage, '第二产程');
  values.forEach((value) => near(value.base.prolapse, values[0].base.prolapse, 0.01));
});

test('从前驱一次推到生完再过几天，与逐小时推进的宫脱相同', () => {
  const chat = pregnancy({ stage: '产兆前驱', phase: null, pregnant: { prodromalRemainingHours: 20 }, fetus: { weight: 2 }, base: { uterinePressure: 120, prolapse: 1.5 } });
  const values = [60, 720, 11520].map((step) => profileOf(minutes(chat, step, 11520)));
  values.forEach((value) => assert.equal(value.base.stage, '产后恢复'));
  assert.ok(values[0].base.prolapse > 0.05, String(values[0].base.prolapse));
  values.forEach((value) => near(value.base.prolapse, values[0].base.prolapse, 0.01));
});

test('横放比对正更痛、更累、更伤子宫，时间只多一成多', () => {
  const at = (angle) => {
    const chat = manual(pregnancy({ fetus: { tendencyAngle: angle }, base: { uterinePressure: 120, vitalityLevel: 7 } }), 'push');
    const p = profileOf(minutes(chat, 6, 6));
    return { pain: p.pregnant.laborPain, fatigue: p.pregnant.pushFatigue };
  };
  const [straight, breech, across] = [0, 180, 90].map(at);
  assert.deepEqual(breech, straight, '尾朝下与头朝下一样');
  near(across.pain - straight.pain, POSITION_SKEW_EFFECTS.pain, 0.11, '疼痛');
  near(across.fatigue / straight.fatigue, 1 + POSITION_SKEW_EFFECTS.fatigue, 0.01, '疲劳');
  const strain = (angle) => profileOf(minutes(manual(pregnancy({ pregnant: { pushFatigue: 100 }, fetus: { tendencyAngle: angle }, base: { uterinePressure: 140 } }), 'push'), 60, 60)).base.prolapse;
  near(strain(90) / strain(0), 1 + POSITION_SKEW_EFFECTS.prolapse, 0.03, '宫脱');
});
