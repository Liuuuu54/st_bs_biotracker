// 1.7.3 A 一般卵生与共用蛋体规则。执行：node --test tools/test-egg-development.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  EGG_CARE_TABLE, getEggCareFactors, getShellStartDay, getSharedShellStartDay, getDepositionRate,
  settleEggDeposition, getEggRoute, getShellMaturity, getShellStrength, describeShell,
  getNaturalShellRepair, getDrugShellRepair, applyEggImpact, getOffscreenEggDamage, applyShellNodeWear,
  getShellNodeWear, canHatchExUtero, resolveEggBirthForm, getEggPassageLoad, getEggPassageForm,
  getClutchMaturity, getEggMaturitySignal, getEggClockMultiplier, getEggPosttermFloor, collectEggUnits,
  resolveEggKnock, capEggKnockPressure, settleLostShellYolk, buildHatchHandoff, getEggDepositionHealthDelta,
} from '../scripts/egg_development.js';

const near = (actual, expected, eps = 1e-9, msg) => assert.ok(Math.abs(actual - expected) <= eps, `${msg ?? ''} ${actual} ≠ ${expected}`);
const SHAPES = ['early', 'even', 'human', 'late', 'peak', 'valley'];

/** 从受孕逐段沉积到 to，step 为段长 */
function grow(shape, to, { supply = 1, care = 'normal', step = 1, quality = 1 } = {}) {
  const S = getShellStartDay(shape);
  let reserve = 0;
  for (let d = 0; d < to - 1e-12; d += step) {
    const days = Math.min(step, to - d);
    reserve = settleEggDeposition({ reserve, care, members: [{ embryoId: 1, ownDays: d, days, shape, shareFactor: supply, quality }] }).reserve;
  }
  return { S, reserve };
}

test('六档安胎表：未设定取未察觉，B养 = 1 + (K − 1) × 0.5', () => {
  assert.equal(getEggCareFactors(undefined), EGG_CARE_TABLE.unaware);
  assert.equal(getEggCareFactors('???'), EGG_CARE_TABLE.unaware);
  for (const row of Object.values(EGG_CARE_TABLE)) near(row.nourish, 1 + (row.K - 1) * 0.5, 1e-12);
});

test('结壳起日与第 238／280 日试算表（K = 1、品质 1、无外伤）', () => {
  const table = {
    early: [196, 0.582, 0.78, 1, 0.546, 0.91],
    even: [205, 0.522, 0.764, 0.994, 0.534, 0.906],
    human: [218, 0.399, 0.746, 0.987, 0.522, 0.901],
    late: [224, 0.324, 0.789, 1, 0.552, 0.912],
    peak: [196, 0.564, 0.707, 0.972, 0.495, 0.89],
    valley: [217, 0.424, 0.826, 1, 0.578, 0.922],
  };
  for (const [shape, [S, m238, r280, m280, r70, m70]] of Object.entries(table)) {
    assert.equal(getShellStartDay(shape), S, shape);
    const at238 = grow(shape, 238);
    near(getShellMaturity({ ownDays: 238, shellStart: S, avgReserve: at238.reserve }), m238, 5e-4, `${shape} 238`);
    const full = grow(shape, 280);
    near(full.reserve, r280, 5e-4, `${shape} 280 reserve`);
    near(getShellStrength(getShellMaturity({ ownDays: 280, shellStart: S, avgReserve: full.reserve }), 1), m280, 5e-4, `${shape} 280 M`);
    const low = grow(shape, 280, { supply: 0.7 });
    near(low.reserve, r70, 5e-4, `${shape} 70% reserve`);
    near(getShellMaturity({ ownDays: 280, shellStart: S, avgReserve: low.reserve }), m70, 5e-4, `${shape} 70% M`);
  }
});

test('早熟型第 196 日：存量 0.624、成熟度 1%、完整度 1，不报裂壳', () => {
  const { reserve, S } = grow('early', 196);
  near(reserve, 0.624, 1e-9);
  const view = describeShell({ ownDays: 196, shellStart: S, avgReserve: reserve, integrity: 1 });
  assert.equal(view.maturity, 0.01);
  assert.equal(view.stage, 'forming');
  assert.equal(view.grade, 'intact');
  assert.equal(view.knockable, true);
});

test('晚期薄壳保底，重击与产道磨损不清零，破膜和宫内孵出优先', () => {
  const late = { ownDays: 196, shellStart: 224, integrity: 0.02 };
  assert.equal(getShellMaturity({ ...late, ownDays: 195.99 }), 0);
  assert.equal(getShellMaturity(late), 0.01);
  const hit = applyEggImpact({ ...late, damage: 1 });
  assert.equal(hit.integrity, 0.01);
  assert.equal(hit.lostNow, false);
  assert.equal(applyShellNodeWear({ ...late, node: 'canal', integrity: hit.integrity }).wear, 0);
  assert.equal(resolveEggBirthForm(late).form, 'egg');
  assert.equal(resolveEggBirthForm({ ...late, ownDays: 195 }).form, 'membrane');
  assert.equal(resolveEggBirthForm({ ...late, amnionDurability: 0 }).form, 'hatchling');
  assert.equal(resolveEggBirthForm({ ...late, hatchedInUtero: true }).form, 'hatchling');
});

test('逐时、逐日、跨周快进与一次结算结果一致；孕速只影响到达时间', () => {
  for (const shape of SHAPES) {
    const ref = grow(shape, 280, { step: 280 }).reserve;
    near(grow(shape, 280, { step: 1 }).reserve, ref, 1e-9, shape);
    near(grow(shape, 280, { step: 1 / 24 }).reserve, ref, 1e-9, shape);
    near(grow(shape, 280, { step: 7.3 }).reserve, ref, 1e-9, shape);
  }
  // 暂停（days = 0）不累积
  const r = settleEggDeposition({ reserve: 0.3, members: [{ embryoId: 1, ownDays: 100, days: 0, shape: 'early' }] });
  assert.equal(r.reserve, 0.3);
});

test('共同预算固定案例：fᵢ = 0.5、Q = K = 1 时沉积 0.5 × rate', () => {
  const S = getShellStartDay('early');
  const r = settleEggDeposition({ care: 'normal', reserve: 0, members: [{ embryoId: 1, ownDays: 100, days: 1, shape: 'early', shareFactor: 0.5 }] });
  near(r.deposited, 0.5 * getDepositionRate(100, S), 1e-12);
  assert.equal(r.route, 'deposition');
});

test('六档 K 各乘一次：早熟型第 280 日存量', () => {
  const expected = { abusive: 0.702, neglect: 0.741, unaware: 0.7644, normal: 0.78, attentive: 0.8034, devoted: 0.8268 };
  for (const [care, value] of Object.entries(expected)) near(grow('early', 280, { care }).reserve, value, 1e-9, care);
});

test('同殼同黄只加一次各胎增量平均；supplyShare 只影响个别分食', () => {
  const m = (embryoId, shareFactor) => ({ embryoId, ownDays: 100, days: 1, shape: 'early', shareFactor });
  const single = settleEggDeposition({ care: 'normal', members: [m(1, 1)] }).deposited;
  const shared = settleEggDeposition({ care: 'normal', members: [m(1, 1.2), m(2, 0.8)] });
  near(shared.deposited, single, 1e-12);
  near(shared.perMember[0].amount, 1.2 * single, 1e-12);
  // 同殼多黄（outer）各自一颗卵黄器官：分别结算、分别入账
  const a = settleEggDeposition({ care: 'normal', reserve: 0.2, members: [m(1, 1)] });
  const b = settleEggDeposition({ care: 'normal', reserve: 0.4, members: [m(2, 0.5)] });
  near(a.reserve - 0.2, single, 1e-12);
  near(b.reserve - 0.4, 0.5 * single, 1e-12);
});

test('沉积资格与储满切段：未开始、沉积中、储满、280 后、失壳', () => {
  assert.equal(getEggRoute({ ownDays: 20, reserve: 0, shellStart: 196 }), 'reserve');
  assert.equal(getEggRoute({ ownDays: 100, reserve: 0.3, shellStart: 196 }), 'deposition');
  assert.equal(getEggRoute({ ownDays: 100, reserve: 1, shellStart: 196 }), 'reserve');
  assert.equal(getEggRoute({ ownDays: 280, reserve: 0.5, shellStart: 196 }), 'reserve');
  assert.equal(getEggRoute({ ownDays: 100, reserve: 0.3, shellStart: 196, shellLost: true }), 'reserve');
  const r = settleEggDeposition({ care: 'devoted', reserve: 0.999, members: [{ embryoId: 1, ownDays: 250, days: 5, shape: 'early', shareFactor: 1.3 }] });
  assert.equal(r.reserve, 1);
  assert.equal(r.route, 'reserve');
  assert.ok(r.fullAt > 0 && r.fullAt < 5, `fullAt ${r.fullAt}`);
  assert.equal(settleEggDeposition({ reserve: 0.5, shellLost: true, members: [{ embryoId: 1, ownDays: 100, days: 1 }] }).deposited, 0);
});

test('同壳异生长型共同起日（定案）：取平均起日', () => {
  assert.equal(getSharedShellStartDay([196, 218]), 207);
  assert.equal(getSharedShellStartDay([]), 196);
});

test('自然修壳：Y = 1、M = 0.5 时一般 0.003、悉心 0.0045；门槛与停用条件', () => {
  // 早熟型 S = 196，M = 0.5 且 Y = 1 → progress = 0.5 → d = 231
  const at = (care, integrity = 0.8, extra = {}) => getNaturalShellRepair({ integrity, ownDays: 230.5, days: 1, shellStart: 196, avgReserve: 0.78, care, ...extra });
  near(at('normal').repaired, 0.003, 1e-4);
  near(at('devoted').repaired, 0.0045, 1.5e-4);
  assert.equal(at('normal', 0.749).repaired, 0);
  assert.ok(at('normal', 0.75).repaired > 0);
  assert.equal(at('normal', 0.8, { inLabor: true }).repaired, 0);
  assert.equal(getNaturalShellRepair({ integrity: 0.8, ownDays: 270, days: 1, shellStart: 196, avgReserve: 0.78 }).repaired, 0, 'M = 1');
  assert.equal(getNaturalShellRepair({ integrity: 0.8, ownDays: 150, days: 1, shellStart: 196, avgReserve: 0.78 }).repaired, 0, '未结壳');
  assert.equal(at('normal', 0.9999).integrity <= 1, true);
});

test('保胎药修壳：I > 0 且已结壳，不乘安胎倍率、不过 1、不重建失壳', () => {
  near(getDrugShellRepair({ integrity: 0.3, repairPerDay: 0.02, days: 2 }).integrity, 0.34, 1e-12);
  assert.equal(getDrugShellRepair({ integrity: 0, repairPerDay: 0.03, days: 5 }).integrity, 0);
  assert.equal(getDrugShellRepair({ integrity: 0.5, repairPerDay: 0.03, days: 5, started: false }).repaired, 0);
  assert.equal(getDrugShellRepair({ integrity: 0.99, repairPerDay: 0.03, days: 5 }).integrity, 1);
});

test('外力：I = 0.01 遭 D = 0.04 当次失壳、卵黄原量保留；未结壳只漏卵黄；失壳后转薄膜', () => {
  const hit = applyEggImpact({ damage: 0.04, reserve: 0.6, integrity: 0.01, started: true });
  assert.equal(hit.integrity, 0);
  assert.equal(hit.lostNow, true);
  assert.equal(hit.reserve, 0.6);
  const soft = applyEggImpact({ damage: 0.04, reserve: 0.5, integrity: 1, started: false });
  near(soft.reserveLost, 0.5 * 0.3 * 0.04, 1e-12);
  assert.equal(soft.integrity, 1);
  assert.equal(applyEggImpact({ damage: 0.12, reserve: 0.5, integrity: 0 }).path, 'membrane');
  // 失壳后再算一次不会复活
  const again = applyEggImpact({ damage: 0, reserve: 0.6, integrity: hit.integrity });
  assert.equal(again.integrity, 0);
  assert.equal(again.lostNow, false);
});

test('镜头外伤壳：D = 基础 × 敏感度 × 承受 × 档位，已折减者不重乘', () => {
  near(getOffscreenEggDamage({ base: 0.04, sensitivity: 1.5, tolerance: 0.8, care: 'abusive' }), 0.04 * 1.5 * 0.8 * 1.3, 1e-12);
  near(getOffscreenEggDamage({ base: 0.04, sensitivity: 1.5, tolerance: 0.8, care: 'devoted', preScaled: true }), 0.04 * 0.75, 1e-12);
  near(getOffscreenEggDamage({ base: 0.12, overwork: true, care: 'normal' }), 0.06, 1e-12);
});

test('产程节点：壳磨损按同殼胎重与宫压，磨破外壳当次不扣内膜', () => {
  near(getShellNodeWear('engaged', 1, 0), 0.02 * 0.85, 1e-12);
  near(getShellNodeWear('crowned', 4, 1), 0.08 * 1.5 * 1.15, 1e-12);
  assert.equal(getShellNodeWear('prodromal', 3, 1), 0);
  const r = applyShellNodeWear({ node: 'canal', totalWeight: 1, pressureRatio: 0.5, integrity: 0.03 });
  assert.equal(r.lostNow, true);
  assert.equal(r.membraneWear, 0);
  assert.equal(applyShellNodeWear({ node: 'canal', integrity: 0 }).path, 'membrane');
});

test('成熟度 25% 边界：M = 0、0.249、0.25 与出生形式互斥', () => {
  assert.equal(canHatchExUtero({ maturity: 0, started: false }), false);
  assert.equal(canHatchExUtero({ maturity: 0.249 }), false);
  assert.equal(canHatchExUtero({ maturity: 0.25 }), true);
  assert.deepEqual(resolveEggBirthForm({ maturity: 0.25 }), { form: 'egg', reason: null });
  assert.deepEqual(resolveEggBirthForm({ maturity: 0.249 }), { form: 'membrane', reason: 'immature' });
  assert.deepEqual(resolveEggBirthForm({ maturity: 0, started: false }), { form: 'membrane', reason: 'unshelled' });
  assert.deepEqual(resolveEggBirthForm({ maturity: 0.9, integrity: 0 }), { form: 'membrane', reason: 'shellLost' }, '失壳但满膜');
  assert.deepEqual(resolveEggBirthForm({ maturity: 0.9, integrity: 0, amnionDurability: 0 }), { form: 'hatchling', reason: 'membraneRuptured' }, '先失壳再破膜');
  assert.deepEqual(resolveEggBirthForm({ hatchedInUtero: true, maturity: 0.9 }), { form: 'hatchling', reason: 'hatched' });
  assert.equal(resolveEggBirthForm({ maturity: 0.95, integrity: 0.3 }).form, 'egg', '成熟裂壳仍可孵');
  assert.equal(resolveEggBirthForm({ maturity: 0.3, integrity: 1 }).form, 'egg', '完好软壳');
});

test('同殼计重：0.8 + 0.9 以 1.7 计一次；薄膜形式改用 1.7.2 阻力，不叠乘', () => {
  near(getEggPassageLoad({ weights: [0.8, 0.9], maturity: 1, integrity: 1 }), 1.7, 1e-12);
  near(getEggPassageLoad({ weights: [1.2, 1.2, 1.2], maturity: 0.5, integrity: 0.5 }), 3.6 * (0.8 + 0.2 * 0.25), 1e-12);
  assert.equal(getEggPassageForm({ maturity: 0.2, integrity: 1 }), 'membrane');
  near(getEggPassageLoad({ weights: [0.8, 0.9], maturity: 0.9, integrity: 0, amnionDurability: 100 }), 1.7 * 0.85, 1e-12);
});

test('卵生分娩时钟：四颗 1、0.95、0.80、0.40 → M = 0.85125，倍率 0.878125', () => {
  near(getClutchMaturity([1, 0.95, 0.8, 0.4]), 0.85125, 1e-12);
  near(getEggMaturitySignal(0.85125), 0.878125, 1e-12);
  assert.equal(getEggMaturitySignal(0.4), 0);
  near(getEggMaturitySignal(1), 1.15, 1e-12);
  // 同殼三黄一份讯号，三颗独立蛋三份
  assert.equal(collectEggUnits([{ embryoId: 1, sacId: 1, maturity: 0.9 }, { embryoId: 2, sacId: 1, maturity: 0.9 }, { embryoId: 3, sacId: 1, maturity: 0.9 }]).length, 1);
  assert.equal(getEggClockMultiplier({ eggs: [1, 2, 3].map((embryoId) => ({ embryoId, maturity: 0.9 })) }).signal, 3);
  // 逾期下限取较大值、不相加
  near(getEggPosttermFloor(283.5), 0.625, 1e-12);
  assert.equal(getEggPosttermFloor(279), 0);
  assert.equal(getEggPosttermFloor(400), 1.15);
  const late = getEggClockMultiplier({ eggs: [{ embryoId: 1, maturity: 0.5 }], maternalDays: 294 });
  assert.equal(late.multiplier, 1);
  assert.equal(getEggClockMultiplier({ eggs: [] }).multiplier, 1);
});

test('敲击分流：未结壳敲卵黄、试壳、催产 2.4%、停手线与失壳', () => {
  const yolk = resolveEggKnock({ ownDays: 150, shellStart: 196, reserve: 0.3 });
  assert.equal(yolk.branch, 'yolk');
  near(yolk.reserve, 0.28, 1e-12);
  assert.equal(yolk.health, 1.5);
  assert.equal(yolk.integrity, 1);
  assert.equal(resolveEggKnock({ ownDays: 150, shellStart: 196, reserve: 0.019 }).branch, 'blocked');
  const probe = resolveEggKnock({ ownDays: 220, shellStart: 196, reserve: 0.7, integrity: 0.9, pressureCap: 100 });
  assert.equal(probe.branch, 'probe');
  assert.equal(probe.pressure, 0);
  near(probe.integrity, 0.8975, 1e-12);
  // 早熟型 S = 196、Y = 1：M = 0.8 → progress 0.8 → d = 252
  const induce = resolveEggKnock({ ownDays: 252, shellStart: 196, reserve: 0.78, integrity: 1, pressureCap: 100, u: 0 });
  assert.equal(induce.branch, 'induce');
  near(induce.pressure, 2.4, 1e-9);
  near(induce.integrity, 0.995, 1e-12);
  assert.equal(resolveEggKnock({ ownDays: 252, shellStart: 196, reserve: 0.78, integrity: 0.39 }).branch, 'blocked');
  assert.equal(resolveEggKnock({ ownDays: 252, shellStart: 196, reserve: 0.78, integrity: 0 }).reason, 'shellLost');
  assert.equal(resolveEggKnock({ ownDays: 252, shellStart: 196, reserve: 0.78, pressureCap: 100, extensionLocked: true }).pressure, 0);
  assert.equal(resolveEggKnock({ ownDays: 252, shellStart: 196, phaseAllowed: false }).branch, 'blocked');
  // 单蛋限幅：同壳三名一起敲，合计不超过上限 3%
  const capped = capEggKnockPressure([2.4, 2.4, 2.4], { pressureCap: 100 });
  near(capped.reduce((a, b) => a + b, 0), 3, 1e-12);
  near(capEggKnockPressure([2.4], { pressureCap: 100, used: 2 })[0], 1, 1e-12);
});

test('孕期失壳：停止沉积、按 1.7.2 消耗剩余卵黄，耗尽或破膜才孵出', () => {
  const slow = settleLostShellYolk({ reserve: 0.5, ownDays: 200, days: 1 });
  assert.equal(slow.hatchAt, null);
  assert.ok(slow.reserve < 0.5);
  const empty = settleLostShellYolk({ reserve: 0.01, ownDays: 200, days: 10 });
  assert.equal(empty.reason, 'depleted');
  assert.ok(empty.hatchAt > 200 && empty.hatchAt < 210);
  assert.equal(settleLostShellYolk({ reserve: 0.5, ownDays: 200, days: 1, amnionDurability: 0 }).reason, 'membrane');
  // 失壳后 route 改为只用存量，不再计入 N
  assert.equal(getEggRoute({ ownDays: 200, reserve: 0.5, shellStart: 196, shellLost: true }), 'reserve');
});

test('1.8 交接包只带必要资料，存量封顶 1', () => {
  const pack = buildHatchHandoff({ sacId: 3, maturity: 0.9, integrity: 0.7, members: [{ embryoId: 3, ownDays: 270, weight: 1.1, health: 60, reserve: 1.2 }] });
  assert.equal(pack.members[0].reserve, 1);
  assert.equal(pack.amnionDurability, 100);
});

test('缺粮健康收支（定案）：实得不足才扣，储满或只用存量不扣', () => {
  assert.equal(getEggDepositionHealthDelta({ supply: 1, demand: 1 }), 0);
  near(getEggDepositionHealthDelta({ supply: 0.5, demand: 1 }), -0.75, 1e-12);
  assert.equal(getEggDepositionHealthDelta({ supply: 0.2, depositing: false }), 0);
});
