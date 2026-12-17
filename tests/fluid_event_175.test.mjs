// 1.7.5 补充：胎盘供应羊水的分拆供给、bsFetalEvent 羊水增减一次性事件。
import assert from 'node:assert/strict';
import test from 'node:test';

import { applyToolCall, getGestationPools, getNourishmentSnapshot } from '../scripts/tools.js';
import { getOrganOfFetus, getOrganSupply } from '../scripts/nourishment.js';
import { getFluidSupplyFactor, getPlacentaFluidSupply } from '../scripts/gestation_fluid.js';
import { FETAL_EVENT_FLUID, normalizeFetalEventList } from '../scripts/fetal_health.js';
import { P, fetus, ovo, setup } from './v175_gestation_samples.mjs';

const near = (actual, expected, eps = 1e-6, msg = '') => assert.ok(Math.abs(actual - expected) <= eps, `${msg} ${actual} ≉ ${expected}`);
const pool = (cs, key) => getGestationPools(P(cs)).find((item) => item.key === key);
const event = (cs, args, sourceId = '') => applyToolCall(cs, { name: 'bsFetalEvent', sourceId,
  arguments: { female: 'A', time: '第一天', content: '法术让羊水起了变化', change: 'significant_decrease', kind: 'fluid_decrease', ...args } });

test('分拆供给公式：C、P 各自截断，上限 √1.2', () => {
  near(getPlacentaFluidSupply({}), 1);
  near(getPlacentaFluidSupply({ share: 0 }), 0.7, 1e-9, 'C=0 只剩 0.7');
  near(getPlacentaFluidSupply({ efficiency: 0.1 }), Math.sqrt(0.5), 1e-9, 'P 下限 0.5');
  near(getPlacentaFluidSupply({ share: 5, efficiency: 5 }), Math.sqrt(1.2), 1e-9, '上限');
  near(getPlacentaFluidSupply({ share: 0.5, crowding: 0.8, integrity: 0.9 }), (0.7 + 0.3 * 0.4) * Math.sqrt(0.9), 1e-9);
});

test('引擎：胎盘胎的羊水供给照分拆公式；卵胎生殼内液沿用旧规则', () => {
  const cs = setup([fetus(1), fetus(2)], { days: 200 });
  const profile = P(cs);
  const snapshot = getNourishmentSnapshot(profile);
  for (const f of profile.pregnant.fetuses) {
    const organ = getOrganOfFetus(profile.pregnant, f);
    assert.equal(organ.kind, 'placenta');
    const { parts } = getOrganSupply(profile, f, organ, { shareFactor: snapshot.shareFactors.get(f.embryoId) });
    const expected = getPlacentaFluidSupply({ share: parts.overload, crowding: parts.crowding, efficiency: parts.efficiency,
      integrity: parts.integrity, placement: parts.placement, compressed: parts.compressed });
    near(pool(cs, `e${f.embryoId}`).supply, expected, 1e-9, `第${f.embryoId}胎`);
  }
  const egg = setup([ovo(1)], { days: 120 });
  const eggPool = getGestationPools(P(egg))[0];
  assert.equal(eggPool.medium, 'egg');
  assert.ok(eggPool.supply <= Math.sqrt(1.2) + 1e-9);
  near(eggPool.supply, getFluidSupplyFactor('egg', eggPool.supply ** 2), 1e-9, '旧规则 √supply');
});

test('羊水减少：只改池存量（中 25% N），健康、亲和、胎膜、胎盘不动；来源防重、同日同类防重', () => {
  const cs = setup([fetus(1, { fluidVolume: 0 })], { days: 200 });
  const N = pool(cs, 'e1').normal;
  P(cs).pregnant.fetuses[0].fluidVolume = N;
  const before = JSON.parse(JSON.stringify(P(cs)));
  const out = event(cs, {}, 'src-1');
  assert.equal(out.applied, true, out.message);
  near(pool(cs, 'e1').volume, N * (1 - FETAL_EVENT_FLUID.significant), 0.11);
  const f = P(cs).pregnant.fetuses[0];
  const was = before.pregnant.fetuses[0];
  for (const key of ['health', 'affinity', 'amnionDurability']) assert.deepEqual(f[key], was[key], key);
  assert.deepEqual(P(cs).pregnant.nutrients, before.pregnant.nutrients, '胎盘');
  assert.equal(P(cs).base.uterinePressure, before.base.uterinePressure);
  assert.match(P(cs).notify.secondly, /羊水减少了（明显）/);
  const recorded = P(cs).pregnant.fetuses[0].fluidVolume;
  assert.equal(event(cs, {}, 'src-1').unchanged, true, '同来源重放');
  const again = event(cs, {}, 'src-2');
  assert.match(again.message, /no effect.*already had fluid_decrease counted today/);
  assert.equal(P(cs).pregnant.fetuses[0].fluidVolume, recorded);
  assert.equal(normalizeFetalEventList(P(cs).pregnant.fetalEvents).filter((e) => e.kind === 'fluid_decrease').length, 2, '存档保留事件');
  cs.minutesPassed += 1440;
  assert.equal(event(cs, {}, 'src-3').applied, true);
  assert.ok(P(cs).pregnant.fetuses[0].fluidVolume < recorded, '隔天可再记');
});

test('羊水增多：重 +50% N；之后自然趋近原目标，不留持久变量', () => {
  const cs = setup([fetus(1, { fluidVolume: 0 })], { days: 200 });
  const { normal: N, target } = pool(cs, 'e1');
  P(cs).pregnant.fetuses[0].fluidVolume = N;
  event(cs, { kind: 'fluid_increase', change: 'severe_increase' });
  near(pool(cs, 'e1').volume, 1.5 * N, 0.11);
  assert.equal(Object.keys(P(cs).pregnant).some((key) => /fluid(Event|Boost|Bias)/i.test(key)), false);
  assert.equal(pool(cs, 'e1').target, target, '目标不变');
  applyToolCall(cs, { name: 'bsPassedTime', arguments: { hour: 48 } });
  const after = pool(cs, 'e1');
  assert.ok(Math.abs(after.volume - after.target) < Math.abs(1.5 * N - after.target), '回落趋近目标');
});

test('下限 0：减到见底照实写；已是 0 不算生效', () => {
  const cs = setup([fetus(1, { fluidVolume: 0 })], { days: 200 });
  const N = pool(cs, 'e1').normal;
  P(cs).pregnant.fetuses[0].fluidVolume = 0.1 * N;
  const out = event(cs, { change: 'severe_decrease' });
  assert.equal(P(cs).pregnant.fetuses[0].fluidVolume, 0);
  assert.match(out.message, /见底/);
  assert.match(P(cs).notify.secondly, /已见底/);
  cs.minutesPassed += 1440;
  P(cs).notify = {};
  const zero = event(cs, { change: 'slight_decrease' });
  assert.match(zero.message, /no effect.*already at 0 mL/);
  assert.equal(P(cs).notify.secondly, undefined, '没变就不发叙事');
  assert.equal(P(cs).pregnant.fetalEvents.at(-1).counted, false);
});

test('共囊一次；省略 fetusIndex 每个羊膜囊各一次', () => {
  const cs = setup([fetus(1, { sacId: 1 }), fetus(2, { sacId: 1 }), fetus(3)], { days: 200 });
  const s1 = pool(cs, 's1');
  const e3 = pool(cs, 'e3');
  event(cs, { fetusIndex: 1 });
  near(pool(cs, 's1').volume, s1.volume - 0.25 * s1.normal, 0.11, '共囊只扣一次');
  near(pool(cs, 'e3').volume, e3.volume, 1e-9, '别囊不动');
  const cs2 = setup([fetus(1, { sacId: 1 }), fetus(2, { sacId: 1 }), fetus(3)], { days: 200 });
  event(cs2, { kind: 'fluid_increase', change: 'slight_increase' });
  near(pool(cs2, 's1').volume, s1.volume + 0.1 * s1.normal, 0.11);
  near(pool(cs2, 'e3').volume, e3.volume + 0.1 * e3.normal, 0.11);
  assert.match(P(cs2).notify.secondly, /^羊水增多了/);
});

test('同日共囊第一名已娩出、第二名仍在：池键已变（s1→e2）仍按成员认出已记过，不再增减', () => {
  const cs = setup([fetus(1, { sacId: 1 }), fetus(2, { sacId: 1 })], { days: 200 });
  assert.equal(event(cs, { fetusIndex: 0 }, 'a').applied, true);
  const effects = P(cs).pregnant.fetalEvents.at(-1).effects;
  assert.deepEqual(Object.keys(effects), ['1']);
  assert.equal(effects['1'].pool, 's1');
  assert.deepEqual(effects['1'].members, [1, 2]);
  P(cs).pregnant.fetuses.splice(0, 1);
  const left = P(cs).pregnant.fetuses[0].fluidVolume;
  const out = event(cs, { fetusIndex: 0 }, 'b');
  assert.match(out.message, /no effect.*第1胎 already had fluid_decrease counted today/);
  assert.equal(P(cs).pregnant.fetuses[0].fluidVolume, left);
});

test('部分生效：只说真的变了的池，回报列出未变的池', () => {
  const cs = setup([fetus(1), fetus(2)], { days: 200 });
  event(cs, { fetusIndex: 0 }, 'a');
  P(cs).notify = {};
  const out = event(cs, {}, 'b');
  assert.match(out.message, /第2胎 .*mL.*Not changed: 第1胎 already had/);
  assert.doesNotMatch(out.message, /e\d|s\d/, '回传不用池键');
  assert.match(P(cs).notify.secondly, /^第2胎的羊水减少了/);
});

test('非法目标：卵壳液、孕中孕内胎、越界序号都不误改', () => {
  const egg = setup([ovo(1)], { days: 120 });
  assert.equal(event(egg, { fetusIndex: 0 }).applied, false);
  assert.equal(event(egg, {}).applied, false, '没有羊水池');
  const nest = setup([fetus(1), fetus(2, { nestedInEmbryoId: 1 })], { days: 200 });
  const v1 = pool(nest, 'e1').volume;
  const out = event(nest, { fetusIndex: 1 });
  assert.equal(out.applied, false);
  assert.match(out.message, /enclosed/);
  assert.equal(event(nest, { fetusIndex: 5 }).applied, false);
  near(pool(nest, 'e1').volume, v1, 1e-9);
  assert.equal((P(nest).pregnant.fetalEvents || []).length, 0);
});
