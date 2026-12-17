// 1.7.5：保胎减缓宫颈封闭度流失（不回升）；催产促宫颈成熟、成功率看封闭度、产程中加强宫缩。
import assert from 'node:assert/strict';
import test, { afterEach } from 'node:test';

import { applyToolCall, getUterinePressureCap, settleGestationFluid } from '../scripts/tools.js';
import { INDUCE_CHANCE, getInduceSealFactor, setDrugCatalogProvider } from '../scripts/repro_effects.js';
import { P, fetus, setup } from './v175_gestation_samples.mjs';

const REAL_RANDOM = Math.random;
afterEach(() => { Math.random = REAL_RANDOM; setDrugCatalogProvider(null); });
const near = (a, b, eps = 1e-6, msg = '') => assert.ok(Math.abs(a - b) <= eps, `${msg} ${a} ≉ ${b}`);
const drugs = () => setDrugCatalogProvider(() => [
  { name: '催生散', effects: [{ effect: 'induce', strength: 'normal' }] },
  { name: '强催生散', effects: [{ effect: 'induce', strength: 'strong' }] },
]);
const act = (cs, drug) => applyToolCall(cs, { name: 'bsReproductiveIntervention', arguments: { female: 'A', drug } });
const span = (stage, hours, from = 0, days = 265) => ({ stage, fromMinute: from, toMinute: from + hours * 60, effectiveDaysStart: days, gestationSpeed: 1 });
const amnion = (strength, until = 1e12) => [{ name: '保胎药', effect: 'amnion', strength, fromMinutes: 0, untilMinutes: until }];

test('保胎：孕期封闭度流失乘 0.7 / 0.5 / 0.3，药效过期那一刻起照常；不回升；产兆前驱起无效', () => {
  const loss = (stage, effects, hours = 24) => {
    const cs = setup([fetus(1)], { days: 265, stage, pregnant: { cervicalSeal: 80 } });
    if (effects) P(cs).base.reproEffects = effects;
    settleGestationFluid(P(cs), [span(stage, hours)]);
    return 80 - P(cs).pregnant.cervicalSeal;
  };
  const plain = loss('临产期');
  assert.ok(plain > 0);
  for (const [strength, factor] of [['light', 0.7], ['normal', 0.5], ['strong', 0.3]]) near(loss('临产期', amnion(strength)), plain * factor, 1e-9, strength);
  near(loss('临产期', amnion('normal', 12 * 60)), plain * 0.75, 1e-9, '半天有药');
  const prodromal = loss('产兆前驱', null, 2);
  near(loss('产兆前驱', amnion('strong'), 2), prodromal, 1e-12, '产兆前驱起无效');
  const cs = setup([fetus(1)], { days: 265, stage: '临产期', pregnant: { cervicalSeal: 30 } });
  P(cs).base.reproEffects = amnion('strong');
  settleGestationFluid(P(cs), [span('临产期', 24)]);
  assert.ok(P(cs).pregnant.cervicalSeal <= 30, '不回升');
});

test('催产：先促宫颈成熟（发不发动都降），成功率乘宫颈成熟度系数', () => {
  drugs();
  near(getInduceSealFactor(100), 0.5);
  near(getInduceSealFactor(70), 0.75);
  near(getInduceSealFactor(40), 1);
  near(getInduceSealFactor(0), 1);
  // 临产期封闭度 100 → 80：机率 0.7 × 1 × (0.5 + 0.5 × 20/60) ≈ 0.4667
  const chance = INDUCE_CHANCE.normal * getInduceSealFactor(80);
  Math.random = () => chance + 1e-6;
  const miss = setup([fetus(1)], { days: 265, stage: '临产期', pregnant: { cervicalSeal: 100 } });
  assert.equal(act(miss, '催生散').applied, true);
  assert.equal(P(miss).base.stage, '临产期');
  near(P(miss).pregnant.cervicalSeal, 80, 1e-9, '没发动也软化');
  assert.match(P(miss).notify.secondly, /宫颈倒是软了一些/);
  Math.random = () => chance - 1e-6;
  const hit = setup([fetus(1)], { days: 265, stage: '临产期', pregnant: { cervicalSeal: 100 } });
  act(hit, '催生散');
  assert.equal(P(hit).base.stage, '产兆前驱');
  // 第二剂：封闭度 80 → 60，系数变大；同一个乱数这次发动
  Math.random = () => 0.6;
  assert.ok(INDUCE_CHANCE.normal * getInduceSealFactor(60) < 0.6, '0.6 仍不够');
  Math.random = () => INDUCE_CHANCE.normal * getInduceSealFactor(60) - 1e-6;
  act(miss, '催生散');
  assert.equal(P(miss).base.stage, '产兆前驱', '再用一剂更容易发动');
  // 强效降 30，夹在 0
  Math.random = () => 0.999;
  const low = setup([fetus(1)], { days: 265, stage: '临产期', pregnant: { cervicalSeal: 10 } });
  act(low, '强催生散');
  assert.equal(P(low).pregnant.cervicalSeal, 0);
});

test('产程中催产＝加强宫缩：宫压拉到上限几成，不降回；胎儿生完后不可用', () => {
  drugs();
  const cs = setup([fetus(1)], { days: 280, stage: '第一产程', pregnant: { laborPhase: '潜伏期', cervicalSeal: 15 } });
  const cap = getUterinePressureCap(P(cs));
  P(cs).base.uterinePressure = cap * 0.4;
  const result = act(cs, '催生散');
  assert.equal(result.applied, true, result.message);
  near(P(cs).base.uterinePressure, cap * 0.85, 1e-9);
  assert.equal(P(cs).base.stage, '第一产程');
  assert.equal(P(cs).pregnant.cervicalSeal, 15, '产程中不改封闭度');
  assert.match(P(cs).notify.secondly, /宫缩变得又强又密/);
  P(cs).base.uterinePressure = cap * 0.9;
  act(cs, '催生散');
  near(P(cs).base.uterinePressure, cap * 0.9, 1e-9, '已够强不降回');
  assert.match(P(cs).notify.secondly, /本来就够强/);
  const third = setup([], { days: 280, stage: '第三产程', pregnant: { laborPhase: '供养器官娩出', afterbirth: [] } });
  assert.equal(act(third, '催生散').applied, false);
});
