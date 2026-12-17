// 1.7.5 孕液、宫颈封闭度与第三产程滞留：纯计算与第一批画面资料（plan/V175_FLUID_PLAN.md）。
import assert from 'node:assert/strict';
import test from 'node:test';

import {
  FLUID_UNIT_ML, advanceAfterbirth, applySealLoss, getAfterbirthOdds, getAfterbirthSeverity, getAfterbirthThreshold,
  getCrossedSealThresholds, getDefaultCervicalSeal, getFetusNormalFluid, getFluidCurve, getFluidGrade, getFluidMotionFactors,
  getFluidSupplyFactor, getFluidTendency, getFluidTendencyFromQuantile, getHatchDecay, getLeakRate, getSealLossRate, getShellDamage, getSharedSacFactor,
  getUterineScarFactor, integrateFluidSpan, resolveAfterbirthItem, sortAfterbirth, applyBellyFluid,
} from '../scripts/gestation_fluid.js';
import { getGestationPools } from '../scripts/tools.js';
import { computeUterusLayout } from '../scripts/uterus_layout.js';
import { P, buildScenarios, fetus, hatchThroughEngine, ovo, setup } from './v175_gestation_samples.mjs';

const near = (actual, expected, eps = 1e-6, msg = '') => assert.ok(Math.abs(actual - expected) <= eps, `${msg} ${actual} ≉ ${expected}`);
const TERM = 280;

// ── 曲线与正常量 ─────────────────────────────────────

test('足月标准单胎 N：胎生 800、卵生 160、已孵卵胎生 1600、成功转殼 160、不定型 800；V=N 皆判正常', () => {
  const cases = { F: 800, E: 160, H: 1600, A: 800, O: 800 };
  for (const [curve, expected] of Object.entries(cases)) {
    const n = getFetusNormalFluid({ curve, ownDays: TERM });
    near(n, expected, 1e-9, curve);
    assert.equal(getFluidGrade(n / n).key, 'normal');
  }
});

test('曲线节点间线性插值、0 周从零起、末节点后持平', () => {
  near(getFluidCurve('F', 0), 0);
  near(getFluidCurve('F', 4), 0.015);
  near(getFluidCurve('F', 38), 1.1);
  near(getFluidCurve('H', 41), 2.05);
  near(getFluidCurve('F', 52), 0.3125);
  near(getFluidCurve('F', 80), 0.3125);
  near(getFluidCurve('E', 60), 0.2);
});

test('标准量吃种族胎量倍率^0.8 与 √胎重；共囊修正只给同囊同殼', () => {
  near(getFetusNormalFluid({ curve: 'F', ownDays: TERM, bulkRatio: 0.5 }), 800 * 0.5 ** 0.8, 1e-9);
  near(getFetusNormalFluid({ curve: 'F', ownDays: TERM, weight: 2.25 }), 1200, 1e-9);
  near(getSharedSacFactor(2), 2 ** -0.2, 1e-12);
  assert.equal(getSharedSacFactor(3, false), 1);
  assert.equal(getSharedSacFactor(1), 1);
});

test('个体倾向分位：5%／90%／5% 三段线性；同一胎重算一致', () => {
  near(getFluidTendencyFromQuantile(0), 0.45);
  near(getFluidTendencyFromQuantile(0.025), 0.575);
  near(getFluidTendencyFromQuantile(0.05), 0.85);
  near(getFluidTendencyFromQuantile(0.5), 1);
  near(getFluidTendencyFromQuantile(0.95), 1.3);
  near(getFluidTendencyFromQuantile(1), 1.8);
  const a = fetus(7, { weight: 1, fathers: '甲' });
  const b = { ...a, weight: 2, health: 10, amnionDurability: 0, fathers: ['乙'], row: 1, lane: 3 };
  assert.equal(getFluidTendency(a, 'k1'), getFluidTendency(b, 'k1'), '胎重、膜况、换位、父名（字串或阵列）更正都不重抽');
  const values = new Set(Array.from({ length: 50 }, (_, i) => getFluidTendency(a, `k${i}`)));
  assert.ok(values.size > 40, '跨妊娠抽到不同值');
});

test('供养修正开根号：双胎胎盘 0.5 → 0.707；封装卵液取 1；缺资料取 1', () => {
  near(getFluidSupplyFactor('amniotic', 0.5), Math.sqrt(0.5));
  near(getFluidSupplyFactor('amniotic', 0.1), Math.sqrt(0.5), 1e-12, '先夹限再开根号');
  near(getFluidSupplyFactor('uterineMilk', 1.35), Math.sqrt(1.35));
  assert.equal(getFluidSupplyFactor('egg', 0.2), 1);
  assert.equal(getFluidSupplyFactor('amniotic', null), 1);
  assert.equal(getFluidSupplyFactor('amniotic', ''), 1);
});

test('液量缺值：undefined、null、空字串都按估值；合法的 0 照留；破膜旧档估 240 mL、不重新涌出', () => {
  for (const missing of [undefined, null, '', '  ']) {
    const cs = setup([fetus(1, { fluidVolume: missing })], { days: TERM });
    const pool = getGestationPools(P(cs))[0];
    near(pool.volume, 800, 1e-9, String(missing));
    assert.equal(pool.estimated, true);
  }
  const zero = setup([fetus(1, { fluidVolume: 0 })], { days: TERM });
  assert.equal(getGestationPools(P(zero))[0].volume, 0);
  assert.equal(getGestationPools(P(zero))[0].estimated, false);
  const broken = setup([fetus(1, { amnionDurability: 0, fluidVolume: null })], { days: TERM });
  near(getGestationPools(P(broken))[0].volume, 240, 1e-9);
});

test('妊娠识别码从着床起就有，出生沿用', async () => {
  const { applyToolCall } = await import('../scripts/tools.js');
  const cs = setup([fetus(1)], { days: 100, stage: '孕中期', pregnant: { pregnancyKey: undefined } });
  delete P(cs).pregnant.pregnancyKey;
  applyToolCall(cs, { name: 'bsPassedTime', arguments: { hour: 1 } });
  const key = P(cs).pregnant.pregnancyKey;
  assert.ok(key);
  applyToolCall(cs, { name: 'bsPassedTime', arguments: { hour: 1 } });
  assert.equal(P(cs).pregnant.pregnancyKey, key);
});

test('液量分级边界', () => {
  const at = (r) => getFluidGrade(r).label;
  assert.equal(at(0), '近乎无液');
  assert.equal(at(0.1), '严重过少');
  assert.equal(at(0.4), '偏少');
  assert.equal(at(0.7), '正常');
  assert.equal(at(1.3), '正常');
  assert.equal(at(1.31), '偏多');
  assert.equal(at(1.7), '偏多');
  assert.equal(at(2.5), '过多');
  assert.equal(at(2.51), '严重过多');
  assert.equal(getFluidGrade(null), null);
});

// ── 封闭度 ───────────────────────────────────────────

test('封闭度损耗公式与一次跨多槛合并', () => {
  near(getSealLossRate({ stageRate: 8, pressure: 0, drain: 1, descent: 0 }), 4);
  near(getSealLossRate({ stageRate: 8, pressure: 1, drain: 3, descent: 1 }), 8 * 2 * 1.7 * 1.5);
  assert.equal(getSealLossRate({ stageRate: 0, pressure: 1 }), 0);
  const { seal, crossed } = applySealLoss(70, 10, 4);
  assert.equal(seal, 30);
  assert.deepEqual(crossed, [60, 40]);
  assert.deepEqual(getCrossedSealThresholds(5, 0), [0]);
  assert.deepEqual(getCrossedSealThresholds(0, 0), []);
  assert.deepEqual(applySealLoss(10, 5, 10).crossed, [0], '只降不升，跨到 0');
  assert.equal(getDefaultCervicalSeal('孕晚期'), 100);
  assert.equal(getDefaultCervicalSeal('产兆前驱'), 60);
  assert.equal(getDefaultCervicalSeal('第一产程'), 20);
  assert.equal(getDefaultCervicalSeal('第二产程'), 0);
});

// ── 外漏积分 ─────────────────────────────────────────

test('外漏系数：完整羊膜与封装液为 0；孵后宫腔液封闭度 ≥ 60 不漏', () => {
  assert.equal(getLeakRate({ kind: 'intact', seal: 0, pressure: 1 }), 0);
  assert.equal(getLeakRate({ kind: 'cavity', seal: 60 }), 0);
  near(getLeakRate({ kind: 'cavity', seal: 30 }), 0.35 * 0.5 * 0.5);
  near(getLeakRate({ kind: 'ruptured', seal: 100 }), 0.35 * 0.5 * 0.2);
  near(getLeakRate({ kind: 'ruptured', seal: 0, pressure: 1, descent: 1 }), 0.35 * 2 * 0.15);
});

test('闭式积分守恒：期初 + 净回补 = 期末 + 外漏；q=0 时不动', () => {
  const r = integrateFluidSpan({ volume: 500, target: 900, refill: 1 / 24, leak: 0.1, hours: 7 });
  near(500 + r.refill, r.volume + r.leaked, 1e-9);
  assert.ok(r.leaked > 0);
  assert.deepEqual(integrateFluidSpan({ volume: 300, target: 900, refill: 0, leak: 0, hours: 10 }), { volume: 300, leaked: 0, refill: 0 });
  const absorb = integrateFluidSpan({ volume: 900, target: 300, refill: 1 / 24, leak: 0, hours: 24 });
  assert.ok(absorb.refill < 0, '目标低于存量时净回补为负（吸收）');
});

test('固定参数：一次跳 6 小时与六次 1 小时、不规则分钟切段误差 < 0.01 mL', () => {
  const params = { target: 1600, refill: 1.3 / 24, leak: getLeakRate({ kind: 'ruptured', seal: 20, pressure: 0.6, descent: 0.4 }) };
  const once = integrateFluidSpan({ volume: 700, hours: 6, ...params });
  let v = 700, leaked = 0;
  for (let i = 0; i < 6; i += 1) {
    const step = integrateFluidSpan({ volume: v, hours: 1, ...params });
    v = step.volume;
    leaked += step.leaked;
  }
  assert.ok(Math.abs(v - once.volume) < 0.01 && Math.abs(leaked - once.leaked) < 0.01);
  const minutes = [7, 53, 61, 3, 116, 120];
  v = 700; leaked = 0;
  for (const m of minutes) {
    const step = integrateFluidSpan({ volume: v, hours: m / 60, ...params });
    v = step.volume;
    leaked += step.leaked;
  }
  assert.ok(Math.abs(v - once.volume) < 0.01 && Math.abs(leaked - once.leaked) < 0.01);
});

test('孕肚液量修正与三个胎动倍率', () => {
  near(applyBellyFluid(7, 800, 800), 7);
  near(applyBellyFluid(7, 1600, 800), 7.8);
  assert.equal(applyBellyFluid(14.9, 99999, 0), 15);
  const dry = getFluidMotionFactors(0);
  assert.deepEqual(dry, { activity: 0.25, impact: Math.min(1.8, 1 / Math.sqrt(0.1)), turn: 0.25 });
  assert.deepEqual(getFluidMotionFactors(1), { activity: 1, impact: 1, turn: 1 });
});

// ── 第三产程滞留 ─────────────────────────────────────

test('计划 §7.2 的三个例子', () => {
  const D = getShellDamage(0.4);
  near(D, 0.5);
  near(getAfterbirthOdds('shellFragment', { D }).P, 0.0875, 1e-12);
  near(getHatchDecay(28), 0.25);
  near(getAfterbirthOdds('hatchMembrane', { M: getHatchDecay(28) }).P, 0.25);
  const X = getUterineScarFactor({ surgical: 1 });
  const { Q } = getAfterbirthOdds('placenta', { X, L: 1 });
  near(Q, 0.21, 1e-12);
  near(0.1 * Q, 0.021, 1e-12, '3 级总机率 2.1%');
  near(getHatchDecay(0), 1);
  near(getHatchDecay(56), 0.0625);
});

test('定级顺序：碎殼与薄膜最高 2 级；游离核 Q=0 只留正常待排', () => {
  assert.equal(getAfterbirthSeverity(0.5, 0.3, 3), 0);
  assert.equal(getAfterbirthSeverity(0.01, 0.3, 3), 3);
  assert.equal(getAfterbirthSeverity(0.01, 0.3, 2), 2);
  assert.equal(getAfterbirthSeverity(0.1, 0.3, 3), 2);
  assert.equal(getAfterbirthSeverity(0.2, 0.3, 3), 1);
  assert.deepEqual(resolveAfterbirthItem({ id: 'symbioticCore:9', source: 'looseCore', rolls: { keep: 0.99, grade: 0 } }),
    { id: 'symbioticCore:9', type: 'symbioticCore', severity: 0 });
  assert.equal(resolveAfterbirthItem({ id: 'eggMembrane:s8', source: 'birthMembrane', factors: { D: 0 }, rolls: { keep: 0, grade: 0 } }), null);
  const a = resolveAfterbirthItem({ id: 'placenta:3', source: 'placenta', pregnancySeed: 'p1' });
  const b = resolveAfterbirthItem({ id: 'placenta:3', source: 'placenta', pregnancySeed: 'p1' });
  assert.deepEqual(a, b, '同一妊娠与来源键重算一致');
});

test('逐件排出（§8.8）：B=0.5、无乏力；0.875 小时后只剩 3 级核，在场真实模式跳 24 小时仍停住', () => {
  const items = [
    { id: 'symbioticCore:9', type: 'symbioticCore', severity: 3 },
    { id: 'eggMembrane:s8', type: 'eggMembrane', severity: 1 },
    { id: 'placenta:3', type: 'placenta', severity: 0 },
  ];
  assert.deepEqual(sortAfterbirth(items).map((i) => i.id), ['placenta:3', 'eggMembrane:s8', 'symbioticCore:9']);
  const step = advanceAfterbirth(items, { hours: 0.875, baseHours: 0.5 });
  assert.deepEqual(step.queue.map((i) => i.id), ['symbioticCore:9']);
  assert.deepEqual(step.expelled.map((i) => i.id), ['placenta:3', 'eggMembrane:s8']);
  const stuck = advanceAfterbirth(step.queue, { hours: 24, baseHours: 0.5 });
  assert.equal(stuck.blocked, true);
  assert.equal(stuck.queue.length, 1);
  assert.equal(stuck.expelled.length, 0);
  // 离场或关闭真实分娩：按 2 级速度通过（0.5 × 1 × 8 = 4 小时），保留原级别
  const away = advanceAfterbirth(step.queue, { hours: 4, baseHours: 0.5, hardStop: false });
  assert.deepEqual(away.expelled, [{ id: 'symbioticCore:9', type: 'symbioticCore', severity: 3 }]);
  near(getAfterbirthThreshold({ type: 'placenta', severity: 0, baseHours: 0.5, atony: 5 }), 1);
  const partial = advanceAfterbirth(items, { hours: 0.3, baseHours: 0.5 });
  near(partial.progress, 0.3);
  assert.equal(partial.expelled.length, 0);
});

// ── 液池与画面资料（第一批：子宫乳） ─────────────────

test('子宫乳看实际宫内孵化：人类母体与卵胎生母体画同一套宫腔乳液池', () => {
  const scenes = Object.fromEntries(buildScenarios().map((s) => [s.id, s.layout.gestationView]));
  assert.deepEqual(scenes.A3, scenes.A3b);
  assert.equal(scenes.A3.pools[0].medium, 'uterineMilk');
  assert.equal(scenes.A1.pools[0].medium, 'egg');
  assert.equal(scenes.A3.pools[0].key, 'cavity');
});

test('宫内孵化（真实引擎）：殼内液等量移入宫腔池、登记一张候选残膜、不算母亲破水', () => {
  // 1、2 同殼
  const cs = setup([ovo(1, { sacId: 1 }), ovo(2, { sacId: 1 }), ovo(3)], { days: 200 });
  const before = getGestationPools(P(cs)).reduce((sum, pool) => sum + pool.volume, 0);
  const profile = hatchThroughEngine(cs);
  const pools = getGestationPools(profile);
  assert.deepEqual(pools.map((p) => p.key), ['cavity']);
  const after = pools[0].volume;
  // 孵化本身守恒；同一小时内宫腔池按目标回补 a = 1/24，上限 (T − V)(1 − e^(−1/24))
  const refillCap = Math.max(0, pools[0].target - before) * (1 - Math.exp(-1 / 24)) + 1;
  assert.ok(after >= before * 0.99 && after <= before + refillCap, `孵化前后总量 ${before} → ${after}（回补上限 ${refillCap}）`);
  assert.ok(pools[0].ratio < 0.7, '剛孵属正常过渡：低于 H 的正常量');
  const ids = profile.pregnant.afterbirth.map((item) => item.id).sort();
  assert.deepEqual(ids, ['eggMembrane:e3', 'eggMembrane:s1'], '同殼多黄只登记一膜');
  assert.ok(profile.pregnant.afterbirth.every((item) => item.hatchedAtDays > 199 && item.hatchedAtDays < 201));
  assert.equal(profile.pregnant.ruptureNoticed ?? null, null);
  const view = computeUterusLayout(profile).gestationView;
  assert.deepEqual(view.afterbirth, [], '候选残膜孕期不投影');
  // 主案 §3：孵化未满 1 有效孕日、V < 0.7N ≤ T、有回补且不外漏（孕晚期封闭度 100）才写「孵后正在补充」
  const floor = 0.7 * pools[0].normal;
  assert.equal(Boolean(view.pools[0].refilling), pools[0].volume < floor && floor <= pools[0].target, '孵后正在补充');
  assert.ok(profile.pregnant.lastHatchedAtDays > 199);
});

test('混合妊娠（§9.1 范例）与共池隐藏成员', () => {
  const scenes = Object.fromEntries(buildScenarios().map((s) => [s.id, s.layout.gestationView]));
  const c1 = scenes.C1;
  assert.equal(c1.cervicalSeal, 35);
  assert.deepEqual(c1.pools.map((p) => [p.key, p.medium, p.ruptured]), [['e1', 'amniotic', true], ['cavity', 'uterineMilk', false], ['e3', 'egg', false]]);
  near(c1.pools[0].ratio, 0.55, 1e-3);
  assert.deepEqual(scenes.C3.pools.map((p) => [p.key, p.embryoIds]), [['s1', [1, 2]]]);
  assert.deepEqual(scenes.C4.pools.map((p) => p.key), ['cavity'], '三胎共乳只有一个池');
  assert.deepEqual(scenes.C5.pools[0].embryoIds, [1, 2], '未察觉成员不露身份');
  assert.ok(scenes.C5.pools[0].volumeMl > scenes.C4.pools[0].volumeMl * 0.85, '量含未察觉成员');
});

test('没有妊娠时 gestationView 为 null；旧档缺液量以 N 估（已破羊膜 0.3N）、不写回', () => {
  const empty = computeUterusLayout({ base: { stage: '卵泡期', race: '人类', sperms: [] }, pregnant: { fetuses: [] } });
  assert.equal(empty.gestationView, null);
  const cs = setup([fetus(1, { amnionDurability: -5 })], { days: TERM, stage: '第一产程' });
  const pool = getGestationPools(P(cs))[0];
  near(pool.volume, pool.normal * 0.3, 1e-9);
  assert.equal(pool.estimated, true);
  assert.equal(P(cs).pregnant.fetuses[0].fluidVolume, undefined);
  assert.equal(computeUterusLayout(P(cs)).gestationView.cervicalSeal, 20);
});

test('第三产程只投影已定级的待排项，按排出顺序', () => {
  const cs = setup([], { days: TERM, stage: '第三产程', pregnant: { cervicalSeal: 0, afterbirth: [
    { id: 'symbioticCore:9', type: 'symbioticCore', severity: 3 },
    { id: 'eggMembrane:s8', type: 'eggMembrane', hatchedAtDays: 200 },
    { id: 'placenta:3', type: 'placenta', severity: 0 },
  ] } });
  const view = computeUterusLayout(P(cs)).gestationView;
  assert.deepEqual(view.afterbirth.map((i) => i.id), ['placenta:3', 'symbioticCore:9']);
  assert.deepEqual(view.pools, []);
});

test('标准单位为 800 mL', () => assert.equal(FLUID_UNIT_ML, 800));
