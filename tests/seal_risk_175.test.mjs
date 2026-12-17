// 1.7.5 第六阶段：封闭度额外损耗、低封闭度发动门槛折扣、孕晚期开钟前独立危险率、三级硬卡明示。
import assert from 'node:assert/strict';
import test from 'node:test';

import {
  applyToolCall, getFetusBulk, getGestationPools, getPregnancyPressureRisk, getReferenceFetalDrain, getSealOnsetDiscount,
  getSealPretermHazard, getSealStrain, getUterinePressureCap, settleGestationFluid,
} from '../scripts/tools.js';
import { getSealLossRate, SEAL_STAGE_RATES } from '../scripts/gestation_fluid.js';
import { getMergedRacePhysiologyProfile, getNormalLitterSize, getEmbryoTypeByRace, getFetalBulkRatioByRace } from '../scripts/race_config.js';
import { P, fetus, setup, setPoolRatio } from './v175_gestation_samples.mjs';

const near = (a, b, eps = 1e-6, msg = '') => assert.ok(Math.abs(a - b) <= eps, `${msg} ${a} ≉ ${b}`);
const pass = (cs, hour) => applyToolCall(cs, { name: 'bsPassedTime', arguments: { hour } });
const withRandom = (value, fn) => { const saved = Math.random; Math.random = () => value; try { return fn(); } finally { Math.random = saved; } };
const span = (stage, hours, { speed = 1, days = 200, from = 0 } = {}) => ({ stage, fromMinute: from, toMinute: from + hours * 60, effectiveDaysStart: days, gestationSpeed: speed });

test('额外损耗：常态单胎为 0；低位大胎按母体单胎份量算，被包含或待着床胎不算；羊水超 1.3 倍计 A', () => {
  const cs = setup([fetus(1)], { days: 150, stage: '孕中期' });
  pass(cs, 1);
  assert.equal(getSealStrain(P(cs)).extra, 0);

  const big = setup([fetus(1, { weight: 3, descentStage: -1 }), fetus(2, { weight: 3, descentStage: -1, pendingImplantation: true })], { days: 230 });
  const p = P(big);
  const unit = Math.max(1, getFetalBulkRatioByRace('人类'));
  const expected = Math.max(0, Math.min(1, (getFetusBulk(p, p.pregnant.fetuses[0]) / unit - 1) / 1.5));
  assert.ok(expected > 0);
  near(getSealStrain(p).bulk, expected, 1e-9, 'L 只看已着床低位胎');
  p.pregnant.fetuses[0].descentStage = -2;
  assert.equal(getSealStrain(p).bulk, 0, '高位不算');

  const wet = setup([fetus(1)], { days: 230 });
  setPoolRatio(P(wet), 'e1', 2);
  const pool = getGestationPools(P(wet), { withTarget: false }).find((item) => item.key === 'e1');
  near(getSealStrain(P(wet)).fluid, Math.min(1, (pool.volume - 1.3 * pool.normal) / 800), 1e-9, 'A');
});

test('B：同族常态胎负担不超载；混血母体参考值带血统（常态胎数、耐性、参考胎与母体）', () => {
  const race = '精灵x人类';
  const bloodline = { 精灵: 0.25, 人类: 0.75 };
  const n = Math.max(1, Math.round(getNormalLitterSize(race, bloodline)));
  const kids = Array.from({ length: n }, (_, i) => fetus(i + 1, { race, bloodline, fatherRace: race, embryoType: getEmbryoTypeByRace(race, bloodline, bloodline) }));
  const cs = setup(kids, { days: 200, race });
  const p = P(cs);
  p.base.bloodline = bloodline;
  p.bio.breedTolerance = getMergedRacePhysiologyProfile(race, bloodline).breedTolerance;
  pass(cs, 1);
  const ref = getReferenceFetalDrain(P(cs));
  near(P(cs).pregnant.fetalEnergyDrain, ref, 1e-6, '同血统常态胎＝参考负担');
  assert.equal(getSealStrain(P(cs)).burden, 0);
  const noBloodline = getReferenceFetalDrain({ ...P(cs), base: { ...P(cs).base, bloodline: null } });
  assert.ok(Math.abs(noBloodline - ref) > 1e-6, '不带血统会偏');
  // 超载：实际 = 参考 × 2 → (5 − 2.5) / 3 的平方（参考 / 2.5 ≥ 1 时）
  const q = structuredClone(P(cs));
  q.pregnant.fetalEnergyDrain = Math.max(ref, 2.5) * 2;
  near(getSealStrain(q).burden, (2.5 / 3) ** 2, 1e-9);
});

test('额外损耗进封闭度：固定超载每有效孕日一个 extra，乘速度；延产期冻结', () => {
  const make = (stage, drainScale) => {
    const cs = setup([fetus(1)], { days: 230, stage, pregnant: { cervicalSeal: 80 } });
    const p = P(cs);
    p.pregnant.fetalEnergyDrain = Math.max(getReferenceFetalDrain(p), 2.5) * drainScale;
    return p;
  };
  const probe = make('孕晚期', 2);
  const strain = getSealStrain(probe);
  near(strain.burden, (2.5 / 3) ** 2, 1e-9);
  assert.equal(strain.bulk, 0);
  assert.equal(strain.fluid, 0);
  const loss = (stage, speed, days = 1) => {
    const p = make(stage, 2);
    const base = getSealLossRate({ stageRate: SEAL_STAGE_RATES[stage] ?? 0, pressure: 0, drain: p.pregnant.fetalEnergyDrain, descent: 0 });
    settleGestationFluid(p, [span(stage, 24 * days, { speed, days: 230 })]);
    return { actual: 80 - p.pregnant.cervicalSeal, base: 24 * days * base * speed };
  };
  for (const [speed, days] of [[1, 1], [1, 3], [2, 1]]) {
    const { actual, base } = loss('孕晚期', speed, days);
    near(actual - base, strain.extra * speed * days, 1e-5, `速度 ${speed}、${days} 天`);
  }
  const mid = loss('孕中期', 1);
  near(mid.actual - mid.base, strain.extra, 1e-5, '孕中期同样计');
  const frozen = make('延产期', 2);
  settleGestationFluid(frozen, [span('延产期', 24, { days: 230 })]);
  assert.equal(frozen.pregnant.cervicalSeal, 80, '延产冻结');
});

test('高水量回落：A 逐小时读，一次推 24 小时与拆 24 步结果一致，且损耗低于开头水量的固定值', () => {
  const make = () => {
    const cs = setup([fetus(1)], { days: 230, pregnant: { cervicalSeal: 80 } });
    setPoolRatio(P(cs), 'e1', 2);
    return P(cs);
  };
  const once = make();
  const startExtra = getSealStrain(once).extra;
  settleGestationFluid(once, [span('孕晚期', 24, { days: 230 })]);
  const steps = make();
  for (let h = 0; h < 24; h += 1) settleGestationFluid(steps, [span('孕晚期', 1, { from: h * 60, days: 230 + h / 24 })]);
  near(steps.pregnant.cervicalSeal, once.pregnant.cervicalSeal, 1e-5, '拆步');
  const vol = (p) => getGestationPools(p, { withTarget: false })[0].volume;
  near(vol(steps), vol(once), 1e-4, '水量');
  const plain = setup([fetus(1)], { days: 230, pregnant: { cervicalSeal: 80 } });
  settleGestationFluid(P(plain), [span('孕晚期', 24, { days: 230 })]);
  const added = P(plain).pregnant.cervicalSeal - once.pregnant.cervicalSeal;
  assert.ok(added > 0 && added < startExtra, `回落中的额外损耗 ${added} 应小于开头 ${startExtra}`);
});

test('发动门槛折扣：只在开钟后，0.20 × clip((40 − S)/40)；UI 风险、在场与离场发动、前驱补宫压照旧', () => {
  const at = (stage, seal, days) => P(setup([fetus(1)], { days, stage, pregnant: { cervicalSeal: seal } }));
  near(getSealOnsetDiscount(at('临产期', 0, 265)), 0.2);
  near(getSealOnsetDiscount(at('临产期', 20, 265)), 0.1);
  assert.equal(getSealOnsetDiscount(at('临产期', 40, 265)), 0);
  assert.equal(getSealOnsetDiscount(at('孕晚期', 0, 230)), 0, '时钟未开不折');

  const risk = (seal, ratio) => { const p = at('临产期', seal, 265); p.base.uterinePressure = ratio * getUterinePressureCap(p); return getPregnancyPressureRisk(p); };
  assert.equal(risk(100, 0.35), null);
  assert.equal(risk(0, 0.35)?.type, 'labor');
  assert.equal(risk(0, 0.5)?.imminent, true, '0.46 起即将发动');
  assert.equal(risk(100, 0.5)?.imminent, false);

  const onset = (seal, ratio, here) => {
    const cs = setup([fetus(1)], { days: 265, stage: '临产期', pregnant: { cervicalSeal: seal } });
    const p = P(cs);
    p.base.isHere = here;
    p.cooldown.pregnancyPressureWarning = true;
    p.base.uterinePressure = ratio * getUterinePressureCap(p);
    withRandom(0, () => pass(cs, 0.05));
    return P(cs);
  };
  assert.equal(onset(100, 0.47, true).base.stage, '临产期');
  const started = onset(0, 0.47, true);
  assert.equal(started.base.stage, '产兆前驱');
  assert.ok(started.base.uterinePressure >= Math.ceil(getUterinePressureCap(started) * 0.66), '前驱补宫压照旧到 0.66');
  assert.equal(started.pregnant.prodromalRemainingHours, 48, '前驱 48h');
  assert.equal(onset(100, 0.31, false).base.stage, '临产期');
  assert.equal(onset(0, 0.31, false).base.stage, '产兆前驱', '离场 0.5 → 0.3');
});

test('开钟前危险率：S<20 才有，按有效孕日积分；分段跳时与一次推进同量，冻结不长', () => {
  near(getSealPretermHazard(0), 0.025);
  near(getSealPretermHazard(10), 0.025 / 4);
  assert.equal(getSealPretermHazard(20), 0);
  const hazard = (spans, seal = 0) => settleGestationFluid(P(setup([fetus(1)], { days: 200, pregnant: { cervicalSeal: seal } })), spans).pretermHazard;
  near(hazard([span('孕晚期', 24)]), 0.025, 1e-9);
  near(hazard([0, 1, 2, 3].map((i) => span('孕晚期', 6, { from: i * 360 }))), 0.025, 1e-9);
  near(hazard([span('孕晚期', 24, { speed: 2 })]), 0.05, 1e-9);
  assert.equal(hazard([span('孕晚期', 24, { speed: 0 })]), 0, '有效时间冻结');
  assert.equal(hazard([span('孕晚期', 24)], 50), 0);
  assert.equal(hazard([span('孕中期', 24, { days: 150 })]), 0, '孕中期不算');
  // 开钟后的部分不算：258.5 → 259.5 只算前半天
  near(hazard([span('孕晚期', 24, { days: 258.5 })]), 0.0125, 1e-9, '跨开钟');
});

test('开钟前危险率发动：只进产兆前驱；免疫挡下；推时中途开钟仍保留开钟前暴露', () => {
  const run = ({ days = 200, seal = 0, random, immune = false, guarded = false, hours = 24 }) => {
    const cs = setup([fetus(1)], { days, pregnant: { cervicalSeal: seal } });
    if (immune) P(cs).immune.miscarriage = true;
    if (guarded) P(cs).base.reproEffects = [{ name: '保胎', effect: 'amnion', strength: 'strong', fromMinutes: 0, untilMinutes: 2880 }];
    withRandom(random, () => pass(cs, hours));
    return P(cs);
  };
  // 一天 ∫h = 0.025 → 机率 1 − e^−0.025 ≈ 0.0247；乱数从顶端判
  const hit = run({ random: 0.98 });
  assert.equal(hit.base.stage, '产兆前驱');
  assert.equal(hit.pregnant.prodromalOriginStage, '孕晚期');
  assert.ok(!hit.fluidRound?.ruptureIds?.length && hit.pregnant.fetuses.every((f) => Number(f.amnionDurability) > 0), '不直接破水');
  assert.equal(run({ random: 0.97 }).base.stage, '孕晚期');
  assert.equal(run({ random: 0.98, guarded: true }).base.stage, '孕晚期', '强效保胎降低风险');
  assert.equal(run({ random: 0.99, guarded: true }).base.stage, '产兆前驱', '保胎仍有残余风险');
  assert.equal(run({ random: 0.98, immune: true }).base.stage, '孕晚期', '流产免疫');
  assert.equal(run({ random: 0.98, seal: 30 }).base.stage, '孕晚期');
  // 258.5 → 259.5：终点已开钟，前半天 ∫h = 0.0125（机率 ≈ 0.0124）照掷，不丢
  const crossed = run({ days: 258.5, random: 0.99 });
  assert.equal(crossed.base.stage, '产兆前驱');
  assert.equal(run({ days: 258.5, random: 0.985 }).base.stage === '产兆前驱', false, '只算开钟前那段');
});

test('三级硬卡：通知与叙事明示组织、无法自行排出、等待或用力无法解除、需医疗手术取出；手术清除不记经验', () => {
  const cs = setup([], { days: 280, stage: '第三产程', pregnant: {
    laborPhase: '供养器官娩出', effectiveLaborHours: 0, laborHours: 0, laborEffort: 'push', pushFatigue: 0, cervicalSeal: 0,
    afterbirth: [{ id: 'placenta:1', type: 'placenta', severity: 3 }],
  } });
  const p = P(cs);
  p.immune = { ...p.immune, realisticLabor: true };
  p.base.uterineAtony = 0;
  p.experience = { naturalBirthExperience: 0, surgicalBirthExperience: 0 };
  pass(cs, 2);
  const text = '胎盘植入宫壁，无法自行排出，需手术取出。等待或用力都无效。';
  assert.ok(String(P(cs).notify.secondly).includes(text), P(cs).notify.secondly);
  assert.ok((P(cs).base.narrativeEvents || []).some((e) => String(e).includes(text)), '主线叙事');
  const result = applyToolCall(cs, { name: 'bsChildbirth', arguments: { female: 'A', mode: 'surgical' } });
  assert.ok(result.applied, result.message);
  assert.equal(P(cs).pregnant.laborPhase, '产后观察');
  assert.deepEqual(P(cs).experience, { naturalBirthExperience: 0, surgicalBirthExperience: 0 });
});

test('宫颈机能不全（孕中期）：同一危险率另记，松开＝流产（整个妊娠）；免疫挡下；孕晚期照旧早产', () => {
  const settle = (stage, days, seal = 0) => settleGestationFluid(P(setup([fetus(1)], { days, stage, pregnant: { cervicalSeal: seal } })), [span(stage, 24, { days })]);
  const mid = settle('孕中期', 150);
  near(mid.midHazard, 0.025, 1e-9);
  assert.equal(mid.pretermHazard, 0);
  near(settle('孕晚期', 200).pretermHazard, 0.025, 1e-9);
  assert.equal(settle('孕晚期', 200).midHazard, 0);
  assert.equal(settle('孕中期', 150, 30).midHazard, 0);

  const run = (random, { immune = false } = {}) => {
    const cs = setup([fetus(1), fetus(2)], { days: 150, stage: '孕中期', pregnant: { cervicalSeal: 0 } });
    if (immune) P(cs).immune.miscarriage = true;
    withRandom(random, () => pass(cs, 24));
    return P(cs);
  };
  const lost = run(0.98);
  assert.equal(lost.base.stage, '产后恢复');
  assert.equal(lost.experience.miscarriageExperience, 1);
  assert.ok(!(lost.pregnant?.fetuses?.length), '整个妊娠流掉');
  assert.match(lost.notify.secondly, /宫颈提早松开/);
  assert.ok(lost.base.narrativeEvents.some((e) => /流产了/.test(e)));
  assert.equal(run(0.97).base.stage, '孕中期');
  assert.equal(run(0.98, { immune: true }).base.stage, '孕中期', '流产免疫');
});

test('宫颈提早松软示警：孕中期跨过 40、20 各报一次（只报最低一道），开钟后不报', () => {
  const run = (seal, { stage = '孕中期', days = 150 } = {}) => {
    const cs = setup([fetus(1)], { days, stage, pregnant: { cervicalSeal: seal } });
    setPoolRatio(P(cs), 'e1', 2.5);
    withRandom(0, () => pass(cs, 24));
    return P(cs);
  };
  const forty = run(40.02);
  assert.ok(forty.pregnant.cervicalSeal < 40);
  assert.match(forty.notify.secondly, /宫颈提早变软了，有流产的风险/);
  assert.ok(forty.base.narrativeEvents.some((e) => /下腹有些坠胀/.test(e)));
  const twenty = run(20.02);
  assert.match(twenty.notify.secondly, /明显松软，随时可能流产/);
  assert.ok(twenty.base.narrativeEvents.some((e) => /淡淡的粉色/.test(e)));
  const late = run(20.02, { stage: '孕晚期', days: 230 });
  assert.match(late.notify.secondly, /随时可能早产/);
  assert.doesNotMatch(String(run(20.02, { stage: '临产期', days: 265 }).notify.secondly || ''), /随时可能/, '开钟后不报');
  const quiet = run(60);
  assert.doesNotMatch(String(quiet.notify.secondly || ''), /宫颈/);
});
