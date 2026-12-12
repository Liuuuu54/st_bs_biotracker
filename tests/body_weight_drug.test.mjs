import test from 'node:test';
import assert from 'node:assert/strict';
import { applyBodyWeightDrugs } from '../scripts/tools.js';
import { bodyWeightDrugDose, BODY_WEIGHT_DRUG_BUILD_PER_DAY, BODY_WEIGHT_DRUG_FETAL_PER_DAY, DEFAULT_DRUG_CATALOG } from '../scripts/repro_effects.js';

const DAY = 1440;
const drug = (effect, strength = 'normal', days = 30, from = 0) => ({ name: effect, effect, strength, fromMinutes: from, untilMinutes: from + days * DAY });

function profileOf({ stage = '卵泡期', build = 50, bias = 0, fetuses = [], effects = [] } = {}) {
  return {
    base: { stage, build, allocationBias: bias, race: '人类', reproEffects: effects },
    pregnant: { fetuses, effectivePregnantDays: 140 },
  };
}
const fetus = () => ({ race: '人类', weight: 1, health: 50 });

test('体重药：没怀孕时全给母亲，10 天一般强度加 2', () => {
  const profile = profileOf({ effects: [drug('gain')] });
  applyBodyWeightDrugs(profile, { nowMinutes: 10 * DAY, deltaMinutes: 10 * DAY });
  assert.equal(profile.base.build, 50 + BODY_WEIGHT_DRUG_BUILD_PER_DAY.normal * 10);
});

test('体重药：减重往下，夹在 0', () => {
  const profile = profileOf({ build: 1, effects: [drug('lose', 'strong')] });
  applyBodyWeightDrugs(profile, { nowMinutes: 10 * DAY, deltaMinutes: 10 * DAY });
  assert.equal(profile.base.build, 0);
});

test('体重药：只算药效期间那一段，重复吃同一种不叠加', () => {
  const profile = { base: { reproEffects: [drug('gain', 'normal', 5), drug('gain', 'normal', 5, DAY), drug('gain', 'strong', 1, 2 * DAY)] } };
  const dose = bodyWeightDrugDose(profile, 0, 10 * DAY);
  // 0–2 天一般、2–3 天强、3–6 天一般，之后没药
  const expected = BODY_WEIGHT_DRUG_BUILD_PER_DAY.normal * 5 + BODY_WEIGHT_DRUG_BUILD_PER_DAY.strong;
  assert.ok(Math.abs(dose.gain.build - expected) < 1e-9);
  assert.equal(dose.lose.build, 0);
});

test('体重药：怀孕平衡体质对半分，胎重跟着长', () => {
  const profile = profileOf({ stage: '孕中期', fetuses: [fetus()], effects: [drug('gain')] });
  applyBodyWeightDrugs(profile, { nowMinutes: 10 * DAY, deltaMinutes: 10 * DAY });
  assert.ok(Math.abs(profile.base.build - (50 + BODY_WEIGHT_DRUG_BUILD_PER_DAY.normal * 10 * 0.5)) < 0.011);
  assert.ok(Math.abs(profile.pregnant.fetuses[0].weight - Math.exp(BODY_WEIGHT_DRUG_FETAL_PER_DAY.normal * 10 * 0.5)) < 0.002);
});

test('体重药：偏养宝增重大半给胎儿，偏养母减重胎儿掉得多', () => {
  const babyGain = profileOf({ stage: '孕中期', bias: 1, fetuses: [fetus()], effects: [drug('gain')] });
  const motherGain = profileOf({ stage: '孕中期', bias: -1, fetuses: [fetus()], effects: [drug('gain')] });
  const tick = { nowMinutes: 10 * DAY, deltaMinutes: 10 * DAY };
  applyBodyWeightDrugs(babyGain, tick);
  applyBodyWeightDrugs(motherGain, tick);
  assert.ok(babyGain.pregnant.fetuses[0].weight > motherGain.pregnant.fetuses[0].weight);
  assert.ok(babyGain.base.build < motherGain.base.build);

  const babyLose = profileOf({ stage: '孕中期', bias: 1, fetuses: [fetus()], effects: [drug('lose')] });
  const motherLose = profileOf({ stage: '孕中期', bias: -1, fetuses: [fetus()], effects: [drug('lose')] });
  applyBodyWeightDrugs(babyLose, tick);
  applyBodyWeightDrugs(motherLose, tick);
  assert.ok(motherLose.pregnant.fetuses[0].weight < babyLose.pregnant.fetuses[0].weight);
  assert.ok(babyLose.base.build < motherLose.base.build);
});

test('体重药：胎重夹在 3', () => {
  const profile = profileOf({ stage: '孕中期', bias: 1, fetuses: [{ ...fetus(), weight: 2.99 }], effects: [drug('gain', 'strong', 60)] });
  applyBodyWeightDrugs(profile, { nowMinutes: 60 * DAY, deltaMinutes: 60 * DAY });
  assert.equal(profile.pregnant.fetuses[0].weight, 3);
});

test('体重药：通用名录有增重药与减重药', () => {
  const names = DEFAULT_DRUG_CATALOG.map((item) => item.name);
  assert.ok(names.includes('增重药') && names.includes('减重药'));
});
