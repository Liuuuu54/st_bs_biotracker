// 1.7.3 B 胎转卵生与蓄养型胎盘。执行：node --test tools/test-placenta-conversion.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  SHELL_RESERVE_UNIT, getStorageModifiers, getOrganStorageModifiers, applyStorageBoost, getConversionThreshold,
  decideConversionCandidate, applyShellEvent, settleConversionSac, convertSac, splitPlacentaAfterConversion,
  settleLiveReserve, getStorageGain, estimateLegacyShellReserve, getConversionRoute, getConvertedShellStart,
} from '../scripts/placenta_conversion.js';
import { getShellMaturity } from '../scripts/egg_development.js';

const near = (actual, expected, eps = 1e-9, msg) => assert.ok(Math.abs(actual - expected) <= eps, `${msg ?? ''} ${actual} ≠ ${expected}`);

/** 从受孕逐段推进到出事件；step 为段长。回传 { event, day, members } */
function runSac(members, { step = 1, care = 'normal', fate, brokenAtDay = null, draw = 'candidate', until = 260 } = {}) {
  let state = members.map((m) => ({ shellReserve: 0, ...m, ownDays: m.ownDays ?? 0 }));
  let day = state[0].ownDays;
  let current = fate;
  while (day < until) {
    const days = Math.min(step, until - day);
    const membraneBrokenAt = brokenAtDay == null ? null : (brokenAtDay - day <= days ? Math.max(0, brokenAtDay - day) : null);
    const r = settleConversionSac({ members: state.map((m) => ({ ...m, days })), fate: current, care, membraneBrokenAt });
    state = state.map((m, i) => ({ ...m, shellReserve: r.members[i].shellReserve, ownDays: m.ownDays + r.elapsed }));
    day += r.elapsed;
    if (r.event?.type === 'candidateDue') { current = draw; continue; }
    if (r.event) return { event: r.event, day, members: state };
    if (r.elapsed === 0) break;
  }
  return { event: null, day, members: state };
}

test('健康 20／50／80：直判线与中间抽签', () => {
  const draw = (health, roll, extra = {}) => decideConversionCandidate({ members: [{ health }], random: () => roll, ...extra });
  assert.equal(draw(20, 0).fate, 'live');
  assert.equal(draw(20, 0).roll, null, '直判不抽签');
  assert.equal(draw(80, 0.999).fate, 'candidate');
  const mid = draw(50, 0.49);
  near(mid.chance, 0.5, 1e-12);
  assert.equal(mid.fate, 'candidate');
  assert.equal(draw(50, 0.5).fate, 'live');
  near(decideConversionCandidate({ members: [{ health: 50, eventMod: 0.15 }], random: () => 0 }).chance, 0.65, 1e-12);
  assert.equal(draw(90, 0, { membraneBroken: true }).reason, 'membrane', '已破膜优先');
  // 共囊取成员平均健康与平均事件，不因胎数加成
  near(decideConversionCandidate({ members: [{ health: 30 }, { health: 70 }], random: () => 0 }).chance, 0.5, 1e-12);
});

test('shell 事件每胎每日最多一次', () => {
  const a = applyShellEvent({ eventMod: 0, storyDay: 5, direction: 1 });
  near(a.eventMod, 0.15, 1e-12);
  const b = applyShellEvent({ ...a, storyDay: 5, direction: -1 });
  assert.equal(b.applied, false);
  near(applyShellEvent({ ...a, storyDay: 6, direction: -1 }).eventMod, 0, 1e-12);
});

test('动态门槛：demand = 1 时第 140、168、196 日为 0.78、0.615、0.45，夹 0.35～0.90', () => {
  near(getConversionThreshold(140, 1), 0.78, 1e-12);
  near(getConversionThreshold(168, 1), 0.615, 1e-12);
  near(getConversionThreshold(196, 1), 0.45, 1e-12);
  assert.equal(getConversionThreshold(140, 1.4), 0.9);
  assert.equal(getConversionThreshold(196, 0.6), 0.35);
});

test('供给差异试算：两段型 R₀ 对应转卵日、转前 S 与新卵黄', () => {
  const table = [[1.3, 145.03, 0.75, 0.868], [1.1, 156.27, 0.684, 0.797], [1, 162.57, 0.647, 0.757],
    [0.9, 169.4, 0.607, 0.713], [0.7, 184.94, 0.515, 0.615], [0.6, 193.83, 0.463, 0.558]];
  for (const [R0, day, S, reserve] of table) {
    const r = runSac([{ embryoId: 1, shape: 'valley', R0 }]);
    assert.equal(r.event.type, 'convert', `R0 ${R0}`);
    near(r.day, day, 5e-3, `R0 ${R0} day`);
    near(r.members[0].shellReserve, S, 5e-4, `R0 ${R0} S`);
    const out = convertSac({ placentaIntegrity: 1, members: r.members, conversionDay: r.day });
    near(out.eggs[0].reserve, reserve, 5e-4, `R0 ${R0} reserve`);
  }
  const fail = runSac([{ embryoId: 1, shape: 'valley', R0: 0.5 }]);
  assert.deepEqual([fail.event.type, fail.event.reason], ['lockLive', 'deadline']);
  near(fail.day, 196, 1e-9);
  near(fail.members[0].shellReserve, 0.39, 1e-9);
});

test('六种生长型达标日（供给 100%／80%）', () => {
  const table = { human: [174.65, 188.16], early: [173, 184.74], even: [173.29, 185.86], late: [168.32, 183.6], peak: [182.87, 193.06], valley: [162.57, 176.83] };
  for (const [shape, [full, low]] of Object.entries(table)) {
    near(runSac([{ embryoId: 1, shape, R0: 1 }]).day, full, 5e-3, `${shape} 100%`);
    near(runSac([{ embryoId: 1, shape, R0: 0.8 }]).day, low, 5e-3, `${shape} 80%`);
  }
});

test('六档蓄养倍率只修正蓄养增量：入候选后达标日', () => {
  const expected = { abusive: 165.92, neglect: 164.23, unaware: 163.23, normal: 162.57, attentive: 161.6, devoted: 160.63 };
  for (const [care, day] of Object.entries(expected)) near(runSac([{ embryoId: 1, shape: 'valley', R0: 1 }], { care }).day, day, 5e-3, care);
});

test('逐时、逐日、跨周快进与读档续算得到同一转换点', () => {
  const ref = runSac([{ embryoId: 1, shape: 'human', R0: 0.93 }], { step: 300 });
  for (const step of [1 / 24, 1, 7, 13.7]) {
    const r = runSac([{ embryoId: 1, shape: 'human', R0: 0.93 }], { step });
    near(r.day, ref.day, 1e-6, `step ${step}`);
    near(r.members[0].shellReserve, ref.members[0].shellReserve, 1e-9);
  }
});

test('140 日前足量也不离壁；第 140 日当刻转换；第 196 日刚好达标仍转换', () => {
  const rich = runSac([{ embryoId: 1, shape: 'valley', R0: 1.8 }]);
  assert.equal(rich.event.type, 'convert');
  near(rich.day, 140, 1e-9);
  // 第 196 日 S = U × 196 × R₀ = 0.45 → R₀ = 0.45 / 0.78
  const edge = runSac([{ embryoId: 1, shape: 'valley', R0: 0.45 / 0.78 + 1e-9 }]);
  assert.equal(edge.event.type, 'convert');
  near(edge.day, 196, 1e-6);
});

test('同刻破膜优先于转换；候选前破膜也锁定生胎', () => {
  const base = runSac([{ embryoId: 1, shape: 'valley', R0: 1 }]);
  const same = runSac([{ embryoId: 1, shape: 'valley', R0: 1 }], { brokenAtDay: base.day });
  assert.deepEqual([same.event.type, same.event.reason], ['lockLive', 'membrane']);
  const early = runSac([{ embryoId: 1, shape: 'valley', R0: 1 }], { brokenAtDay: 60 });
  near(early.day, 60, 1e-9);
  assert.equal(early.event.reason, 'membrane');
  const after = runSac([{ embryoId: 1, shape: 'valley', R0: 1 }], { brokenAtDay: base.day + 1 });
  assert.equal(after.event.type, 'convert');
});

test('判生胎抽签结果不进窗口；已转卵／生胎不再累积', () => {
  const live = runSac([{ embryoId: 1, shape: 'valley', R0: 1 }], { draw: 'live', until: 200 });
  assert.equal(live.event, null);
  const r = settleConversionSac({ members: [{ embryoId: 1, ownDays: 150, days: 5, shellReserve: 0.5 }], fate: 'egg' });
  assert.equal(r.members[0].shellReserve, 0.5);
});

test('共囊异需求：比较囊内平均 S 与平均门槛，共用一次结果', () => {
  const sac = runSac([{ embryoId: 1, shape: 'valley', R0: 1 }, { embryoId: 2, shape: 'peak', R0: 1 }]);
  assert.equal(sac.event.type, 'convert');
  const solo = runSac([{ embryoId: 1, shape: 'valley', R0: 1 }]);
  assert.ok(sac.day > solo.day, '高需求成员拖慢整囊');
});

test('离壁转卵：A = 0.60 时新壳 0.88、内膜满值、初始成熟度 0；A = 0 整囊生胎', () => {
  const out = convertSac({ placentaIntegrity: 1, members: [{ embryoId: 7, shellReserve: 0.6, amnionDurability: 60 }], conversionDay: 170 });
  assert.equal(out.ok, true);
  near(out.eggs[0].integrity, 0.88, 1e-12);
  assert.equal(out.eggs[0].amnionDurability, 100);
  assert.equal(getShellMaturity({ ownDays: 170, shellStart: out.eggs[0].shellStart, avgReserve: out.eggs[0].reserve }), 0);
  assert.equal(convertSac({ members: [{ embryoId: 7, shellReserve: 0.6, amnionDurability: 0 }] }).reason, 'membrane');
  // I 只修正组织收益：0.12 × I × (0.5 + 0.5B)
  const half = convertSac({ placentaIntegrity: 0.5, members: [{ embryoId: 7, shellReserve: 0.78 }] });
  near(half.members[0].gain, 0.06, 1e-12);
});

test('无重复收益：已转卵成员不再兑现；同殼同黄取个体移交平均', () => {
  assert.equal(convertSac({ members: [{ embryoId: 1, shellReserve: 0.7, shellFate: 'egg' }] }).reason, 'alreadyConverted');
  const mcma = convertSac({ shared: 'all', sacId: 4, members: [{ embryoId: 4, shellReserve: 0.9 }, { embryoId: 5, shellReserve: 1 }] });
  assert.equal(mcma.eggs.length, 1);
  assert.deepEqual(mcma.eggs[0].embryoIds, [4, 5]);
  near(mcma.eggs[0].reserve, (mcma.members[0].transfer + mcma.members[1].transfer) / 2, 1e-12);
  assert.ok(mcma.members.every((m) => m.transfer <= 1));
  const mcda = convertSac({ shared: 'outer', members: [{ embryoId: 4, shellReserve: 0.6 }, { embryoId: 5, shellReserve: 0.7 }] });
  assert.equal(mcda.eggs.length, 2);
  assert.ok(mcda.eggs.every((egg) => egg.sacId === null));
});

test('共胎盘分批离壁：剩余份额重新正规化，最后一名转出时收掉胎盘', () => {
  const placenta = { id: 9, embryoIds: [1, 2, 3], shares: { 1: 0.5, 2: 0.3, 3: 0.2 } };
  const first = splitPlacentaAfterConversion({ placenta, leaving: [1] });
  assert.equal(first.action, 'keep');
  near(first.shares[2], 0.6, 1e-12);
  near(first.shares[3], 0.4, 1e-12);
  const second = splitPlacentaAfterConversion({ placenta: { ...placenta, embryoIds: first.embryoIds, shares: first.shares }, leaving: [2, 3] });
  assert.deepEqual(second, { action: 'retire', embryoIds: [], shares: {} });
  assert.deepEqual(splitPlacentaAfterConversion({ placenta: { embryoIds: [1, 2] }, leaving: [] }).shares, { 1: 0.5, 2: 0.5 });
});

test('蓄养强化：全额四项倍率 1.20／0.70／0.60／0.75，压迫 20% 降为 12%', () => {
  const m = getStorageModifiers(0.78);
  assert.deepEqual([m.supply, m.trauma, m.compression, m.aging].map((v) => +v.toFixed(6)), [1.2, 0.7, 0.6, 0.75]);
  const boost = applyStorageBoost({ base: 1, compressionLoss: 0.2, shellReserve: 0.78 });
  near(boost.R0, 0.8, 1e-12);
  near(boost.R, (1 - 0.12) * 1.2, 1e-12);
  // 器官本身以连结成员平均 B 修正一次，普通胎生按 0
  near(getOrganStorageModifiers([0.78, 0]).trauma, 1 - 0.3 * 0.5, 1e-12);
});

test('共同预算固定案例：R₀ = 0.5、B养 = 1 时一天增加 0.5U', () => {
  near(getStorageGain({ ownDays: 100, days: 1, R0: 0.5, care: 'normal', shape: 'valley' }), 0.5 * SHELL_RESERVE_UNIT, 1e-15);
  const r = settleConversionSac({ members: [{ embryoId: 1, ownDays: 100, days: 1, shellReserve: 0.2, shape: 'valley', shareFactor: 0.5 }], fate: 'candidate', care: 'normal' });
  near(r.members[0].gained, 0.5 * SHELL_RESERVE_UNIT, 1e-15);
});

test('锁定生胎：只存过补、缺口才取，同段不边存边取，备糧耗尽为止', () => {
  const store = settleLiveReserve({ shellReserve: 0.3, R0: 1.2, R: 1.3, ownDays: 210, days: 1, care: 'normal', shape: 'valley' });
  near(store.stored, 0.2 * SHELL_RESERVE_UNIT, 1e-12);
  assert.equal(store.used, 0);
  const use = settleLiveReserve({ shellReserve: 0.3, R0: 0.6, R: 0.7, ownDays: 210, days: 1, shape: 'valley' });
  near(use.used, SHELL_RESERVE_UNIT * 0.3, 1e-12);
  near(use.supply, 1, 1e-12);
  const dry = settleLiveReserve({ shellReserve: 0.0001, R0: 0.5, R: 0.5, ownDays: 210, days: 1, shape: 'valley' });
  assert.equal(dry.shellReserve, 0);
  assert.ok(dry.supply < 1);
  assert.equal(settleLiveReserve({ shellReserve: 0.3, R0: 0.5, R: 0.5, days: 0 }).used, 0, '孕龄暂停不存不取');
});

test('旧档补估、转换日补值与供养途径', () => {
  near(estimateLegacyShellReserve({ ownDays: 300, R0: 1, care: 'normal', shape: 'valley' }), 0.78, 1e-12);
  assert.equal(getConvertedShellStart(undefined), 196);
  assert.equal(getConvertedShellStart(162.57), 162.57);
  assert.equal(getConversionRoute('egg'), 'reserve');
  assert.equal(getConversionRoute('candidate'), 'placenta');
  assert.equal(getConversionRoute('live'), 'placenta');
});

test('接 D 预算：一般卵储满且胎转卵成功后 N = 3，r = √(1/3)', async () => {
  const { allocateNourishment } = await import('../scripts/nourishment_budget.js');
  const { getEggRoute } = await import('../scripts/egg_development.js');
  const entries = [
    { embryoId: 1, nutrientId: 11, route: 'placenta' },
    { embryoId: 2, route: 'milk', demand: 1 },
    { embryoId: 3, nutrientId: 13, route: getEggRoute({ ownDays: 250, reserve: 1, shellStart: 196 }) },
    { embryoId: 4, nutrientId: 14, route: getConversionRoute('egg') },
    { embryoId: 5, nutrientId: 15, route: 'amorphous' },
  ];
  const b = allocateNourishment({ normalLitter: 1, days: 1, entries });
  assert.equal(b.count, 3);
  near(b.baseFactor, Math.sqrt(1 / 3), 1e-12);
  // 储满前与转卵前：五型各一胎，每胎 0.5
  entries[2].route = getEggRoute({ ownDays: 100, reserve: 0.3, shellStart: 196 });
  entries[3].route = getConversionRoute('candidate');
  assert.equal(entries[2].route, 'deposition');
  const all = allocateNourishment({ normalLitter: 1, days: 1, entries });
  near(all.total, 2.5, 1e-12);
  near(all.shareFactors.get(3), 0.5, 1e-12);
  near(all.shareFactors.get(4), 0.5, 1e-12);
});
