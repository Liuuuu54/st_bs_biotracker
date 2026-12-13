// 卵胎生（1.7.2）：卵黄动态消耗 → 宫内破殼 → 子宫乳 → 伴生卵补食 → 最后才判同胞相残；
// 另含卵胎生分娩讯号、敲壁索乳与催产、薄膜卵通过产道与带膜出生的公式。
// 纯计算：不碰 DOM、不依赖 tools.js；状态的读写由引擎负责。

import { getDefaultFetalGrowthShape, getFetalGrowth, getFetalGrowthRate } from './fetal_growth.js';

const clamp = (value, min, max, fallback = min) => {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, num));
};

/** 浮点尾差：扣到不足这个量就当成刚好耗尽 */
export const YOLK_EPSILON = 1e-10;
/** 标准初始卵黄与标准耗尽日 */
export const YOLK_STANDARD_RESERVE = 0.78;
export const YOLK_STANDARD_DAYS = 196;
/** 自身有效孕周（含起点、不含终点）对应的孕龄倍率；28 周起 2.5 */
export const YOLK_AGE_FACTORS = Object.freeze([0.25, 0.4, 0.6, 0.85, 1.1, 1.6, 2.2, 2.5]);
/** 活动档（安静／一般／好动／激烈）的消耗与需求倍率；沉睡另取 0.85 */
export const ACTIVITY_DEMAND = Object.freeze([0.95, 1, 1.1, 1.2]);
export const SLEEP_ACTIVITY = 0.85;

export function getActivityFactor(level, asleep = false) {
  if (asleep) return SLEEP_ACTIVITY;
  return ACTIVITY_DEMAND[Math.max(0, Math.min(3, Math.round(Number(level) || 0)))] ?? 1;
}

export function getYolkAgeFactor(ownDays) {
  const week = Math.floor(Math.max(0, Number(ownDays) || 0) / 7);
  return YOLK_AGE_FACTORS[Math.min(YOLK_AGE_FACTORS.length - 1, Math.floor(week / 4))];
}

/** 胎重倍率：clamp(√weight, 0.6, 1.8)，缺值 1 */
export function getWeightFactor(weight) {
  const value = Number(weight);
  return clamp(Math.sqrt(Number.isFinite(value) && value > 0 ? value : 1), 0.6, 1.8, 1);
}

/** 成长需求倍率：自身与该胚型基准生长型同一孕龄的成长速度差 */
export function getGrowthDemand(ownDays, shape, embryoType) {
  const rate = getFetalGrowthRate(ownDays, shape);
  const baseline = getFetalGrowthRate(ownDays, getDefaultFetalGrowthShape(embryoType));
  const value = 1 + 0.3 * ((Number(rate) || 0) - (Number(baseline) || 0));
  return Math.min(1.4, Math.max(0.6, value));
}

/**
 * 一胎在自身有效孕日 d0 → d1 之间的卵黄需求量（未扣存量）。
 * 每个完整有效孕日取该日中点的成长需求，日内按时间比例；孕周倍率在 7 的倍数处切开。
 * factors：{ shape, embryoType, weight, activity, metabolism }（活动、代谢为倍率）
 */
export function getYolkDemand(d0, d1, { shape = 'even', embryoType = '卵胎生', weight = 1, activity = 1, metabolism = 1 } = {}) {
  const from = Math.max(0, Number(d0) || 0);
  const to = Math.max(from, Number(d1) || 0);
  const scale = (YOLK_STANDARD_RESERVE / YOLK_STANDARD_DAYS) * getWeightFactor(weight) * (Number(activity) || 1) * (Number(metabolism) || 1);
  let total = 0;
  let cursor = from;
  while (cursor < to - 1e-12) {
    const dayStart = Math.floor(cursor + 1e-12);
    const end = Math.min(to, dayStart + 1);
    const demand = getGrowthDemand(dayStart + 0.5, shape, embryoType);
    total += (end - cursor) * getYolkAgeFactor(dayStart) * demand;
    cursor = end;
  }
  return total * scale;
}

/**
 * 从 reserve 扣 d0 → d1 的需求；扣到耗尽就停，回传 { reserve, depletedAt }（自身有效孕日，没耗尽为 null）。
 * 不足 YOLK_EPSILON 的尾差归零并当场判耗尽。
 */
export function consumeYolk(reserve, d0, d1, factors = {}) {
  let left = Math.max(0, Number(reserve) || 0);
  if (left <= YOLK_EPSILON) return { reserve: 0, depletedAt: Math.max(0, Number(d0) || 0) };
  const from = Math.max(0, Number(d0) || 0);
  const to = Math.max(from, Number(d1) || 0);
  let cursor = from;
  while (cursor < to - 1e-12) {
    const end = Math.min(to, Math.floor(cursor + 1e-12) + 1);
    const need = getYolkDemand(cursor, end, factors);
    if (need >= left - YOLK_EPSILON) {
      // 这一天中途耗尽：照比例回推时点
      const at = need > 0 ? cursor + (end - cursor) * Math.min(1, left / need) : end;
      return { reserve: 0, depletedAt: at };
    }
    left -= need;
    cursor = end;
  }
  return { reserve: left <= YOLK_EPSILON ? 0 : left, depletedAt: left <= YOLK_EPSILON ? to : null };
}

/** 同殼多黃先耗尽者等破殼期间每有效孕日扣的健康 */
export const WAITING_HEALTH_PER_DAY = -1.5;
/** 敲卵膜每次扣整殼完整度 */
export const MEMBRANE_KNOCK_COST = 0.05;
/** 强效固膜撑住的待破状态下，健康 < 40 的胎儿一次敲掉的完整度（饿急了衝破药膜自救） */
export const STRONG_MEMBRANE_KNOCK_COST = 0.08;

/**
 * 殼内待破的自主敲膜机率（未乘离场係数）：健康 ≥ 40 照原机率；
 * 健康 < 40 取 min(0.5, max(原机率 × 2, 健康 < 25 ? 0.40 : 0.25))（缺粮急迫保底）
 */
export function getMembraneKnockChance(base, health) {
  const p = Math.max(0, Number(base) || 0);
  const h = Number(health) || 0;
  if (h >= 40) return p;
  return Math.min(0.5, Math.max(p * 2, h < 25 ? 0.4 : 0.25));
}

/** 单次敲卵膜的损耗：强效固膜待破且健康 < 40 取 0.08，其余 0.05 */
export function getMembraneKnockCost({ strongHold = false, health = 50 } = {}) {
  return strongHold && (Number(health) || 0) < 40 ? STRONG_MEMBRANE_KNOCK_COST : MEMBRANE_KNOCK_COST;
}

// ── 子宫乳 ───────────────────────────────────────────

const NUTRITION_FACTORS = Object.freeze({ 无: 1.15, 低: 1.1, 中: 1, 高: 0.9, 满: 0.7, 爆: 0.45 });

/** 营养倍率：食慾、口渴与适用时 Flux 中最差一项的等级 */
export function getMilkNutritionFactor(level) {
  return NUTRITION_FACTORS[String(level || '中')] ?? 1;
}

/** 活力倍率：当前比例由高至低取首个符合档 */
export function getMilkVitalityFactor(ratio) {
  const r = clamp(ratio, 0, 10, 1);
  if (r >= 0.8) return 1.1;
  if (r >= 0.6) return 1.05;
  if (r >= 0.4) return 1;
  if (r >= 0.2) return 0.9;
  if (r >= 0.1) return 0.8;
  return 0.65;
}

/** 延产倍率：max(0.5, 1 − 0.01 × 延产有效天数) */
export function getMilkExtensionFactor(extensionDays) {
  const days = Math.max(0, Number(extensionDays) || 0);
  return days > 0 ? Math.max(0.5, 1 - 0.01 * days) : 1;
}

/** 母体供乳能力 K（明确断供为 0） */
export function getMilkCapacity({ nutrition = 1, vitality = 1, extension = 1, cutOff = false } = {}) {
  if (cutOff) return 0;
  return clamp(nutrition * vitality * extension, 0.25, 1.35, 1);
}

/** 每有效孕日一胎的乳养需求 D = 成长需求倍率 × 胎重倍率 × 活动倍率 × Δd */
export function getMilkDemand({ growthDemand = 1, weight = 1, activity = 1, days = 1 } = {}) {
  return Math.max(0, growthDemand * getWeightFactor(weight) * activity * Math.max(0, days));
}

/** 竞争权重 C = √weight × 活动 × clamp(0.75 + health/200, 0.75, 1.15) */
export function getMilkCompetition({ weight = 1, activity = 1, health = 50 } = {}) {
  return Math.sqrt(Math.max(0.01, Number(weight) || 1)) * activity * clamp(0.75 + (Number(health) || 0) / 200, 0.75, 1.15, 1);
}

export const MILK_INTAKE_CAP = 1.35;

/**
 * 子宫乳基础池：N ≤ L0 时为 L0；超出后 min(L0 × 2.5, √(L0 × N))。
 * N 为已破殼、靠子宫乳的胎数，L0 为母体种族正常胎数。
 */
export function getMilkBasePool(normalLitter, count) {
  const L0 = Math.max(1, Number(normalLitter) || 1);
  const N = Math.max(0, Number(count) || 0);
  if (N <= L0) return L0;
  return Math.min(L0 * 2.5, Math.sqrt(L0 * N));
}

/** 母体子宫乳适应性五档（由上而下取首个符合） */
export const MILK_ADAPTATION = Object.freeze({
  surrogateSame: 0.78,
  surrogateCross: 0.68,
  pure: 1.1,
  mixedSame: 1,
  mixedCross: 0.85,
});

/**
 * 适应性档位：surrogate 为代孕（fetus.provider），motherOvovivi 为母体本身是卵胎生，
 * pure 为母胎单一相同纯种。回传 { tier, factor }。
 */
export function getMilkAdaptation({ surrogate = false, motherOvovivi = false, pure = false } = {}) {
  let tier;
  if (surrogate) tier = motherOvovivi ? 'surrogateSame' : 'surrogateCross';
  else if (!motherOvovivi) tier = 'mixedCross';
  else tier = pure ? 'pure' : 'mixedSame';
  return { tier, factor: MILK_ADAPTATION[tier] };
}

const adaptOf = (entry) => {
  const value = Number(entry?.adapt);
  return value > 0 ? value : 1;
};

/**
 * 分乳：按 0.70 × D/ΣD + 0.30 × C/ΣC 分配，每胎最多 1.35 × D / adapt，超额在未达上限者间重算再分，剩余不囤积。
 * entries：[{ demand, competition, adapt? }]；回传各胎实得量阵列（原始乳量，未乘适应性）。
 */
export function distributeMilk(entries, supply) {
  const got = entries.map(() => 0);
  let left = Math.max(0, Number(supply) || 0);
  let open = entries.map((entry, i) => (entry.demand > 0 ? i : -1)).filter((i) => i >= 0);
  for (let round = 0; round < entries.length + 2 && left > 1e-12 && open.length; round += 1) {
    const sumD = open.reduce((sum, i) => sum + entries[i].demand, 0);
    const sumC = open.reduce((sum, i) => sum + Math.max(0, entries[i].competition), 0);
    let used = 0;
    const next = [];
    for (const i of open) {
      const weight = 0.7 * (sumD > 0 ? entries[i].demand / sumD : 0) + 0.3 * (sumC > 0 ? Math.max(0, entries[i].competition) / sumC : 1 / open.length);
      const cap = (MILK_INTAKE_CAP * entries[i].demand) / adaptOf(entries[i]);
      const take = Math.min(cap - got[i], left * weight);
      got[i] += take;
      used += take;
      if (cap - got[i] > 1e-12) next.push(i);
    }
    left -= used;
    open = next;
    if (used <= 1e-12) break;
  }
  return got;
}

/** 供需比 R = clamp(got × adapt / D, 0, 1.35) */
export function getMilkRatio(got, demand, adapt = 1) {
  if (!(demand > 0)) return null;
  const a = Number(adapt) > 0 ? Number(adapt) : 1;
  return clamp((got * a) / demand, 0, MILK_INTAKE_CAP, 0);
}

/** 每有效孕日的健康变动 δ(R) */
export function getMilkHealthDelta(ratio) {
  const r = clamp(ratio, 0, MILK_INTAKE_CAP, 0);
  return r >= 1 ? 2 * (r - 1) : -6 * (1 - r) ** 2;
}

// ── 敲壁索乳与催产 ───────────────────────────────────

/** 自身有效孕週对应的索乳倍率 M、基础宫压比例 b 与加压条件 */
export function getWallKnockTier(ownDays) {
  const week = Math.max(0, Number(ownDays) || 0) / 7;
  if (week < 32) return { milk: 1, pressure: 0, condition: 'none' };
  if (week < 36) return { milk: 0.9, pressure: 0.005, condition: 'short' };
  if (week < 38) return { milk: 0.75, pressure: 0.015, condition: 'shortNoEgg' };
  if (week < 40) return { milk: 0.5, pressure: 0.025, condition: 'shortNoEgg' };
  if (week < 42) return { milk: 0.25, pressure: 0.03, condition: 'always' };
  return { milk: 0, pressure: 0.04, condition: 'always' };
}

/**
 * 单次敲壁（敲击前快照）：回传 { Q 单次索乳量, P 单次额外宫压 }。
 * dayDemand 为该胎一个有效孕日的需求；capacity 为母体供乳能力 K；pressureCap 为宫压上限。
 */
export function getWallKnockEffect({ ownDays, ratio, health = 50, weight = 1, activity = 1, capacity = 1, dayDemand = 1, pressureCap = 50, hasEgg = false } = {}) {
  const tier = getWallKnockTier(ownDays);
  const r = Number.isFinite(Number(ratio)) ? Number(ratio) : 1;
  const L = clamp(1 - r, 0, 1, 0);
  const V = clamp((Number(health) || 0) / 40, 0.25, 1, 1);
  const F = clamp(Math.sqrt(Math.max(0.01, Number(weight) || 1)) * activity * V, 0.15, 1.5, 1);
  const Q = dayDemand > 0 && r < 1 ? dayDemand * 0.15 * F * (0.5 + 0.5 * L) * capacity * tier.milk : 0;
  const week = Math.max(0, Number(ownDays) || 0) / 7;
  const U = week < 40 ? 0.5 + 0.5 * L : 1;
  const short = r < 1;
  const pressurize = tier.condition === 'always' || (tier.condition === 'short' && short) || (tier.condition === 'shortNoEgg' && short && !hasEgg);
  const P = pressurize ? pressureCap * tier.pressure * F * U : 0;
  return { Q, P, F, L, tier };
}

/** 六小时限额的段号（故事分钟 → 00～06、06～12、12～18、18～24） */
export function getKnockQuotaWindow(minutes) {
  return Math.floor(Math.max(0, Number(minutes) || 0) / 360);
}

export const KNOCK_MILK_QUOTA_SHARE = 0.2;
export const KNOCK_PRESSURE_QUOTA_SHARE = 0.06;

/**
 * 协同敲擊：同轮 n 胎各贡献乘 1/√n，超过剩余额度时等比例缩减。
 * values 为各胎原始量，remaining 为本段剩余额度；回传限幅后的各胎量。
 */
export function scaleCooperativeKnocks(values, remaining) {
  const active = values.filter((value) => value > 0).length;
  if (!active) return values.map(() => 0);
  const scaled = values.map((value) => (value > 0 ? value / Math.sqrt(active) : 0));
  const total = scaled.reduce((sum, value) => sum + value, 0);
  const room = Math.max(0, Number(remaining) || 0);
  if (total <= room || total <= 0) return scaled;
  return scaled.map((value) => value * (room / total));
}

/**
 * 额外乳量分配：60% 优先给敲壁者、40% 与没用完的优先份额交全窩（70% 需求、30% 竞争），
 * 只补到 R = 1（吸收量同样乘 adapt 计入 R）。entries：[{ demand, got, competition, knocked, extra, adapt? }]
 * （extra 为该胎限幅后的 Q，got 为原始乳量）。回传各胎额外吸收的原始乳量阵列。
 */
export function distributeKnockMilk(entries) {
  const absorbed = entries.map(() => 0);
  const room = (i) => Math.max(0, entries[i].demand / adaptOf(entries[i]) - entries[i].got - absorbed[i]);
  let pool = 0;
  entries.forEach((entry, i) => {
    const q = Math.max(0, entry.extra || 0);
    const priority = Math.min(0.6 * q, room(i));
    absorbed[i] += priority;
    pool += q - priority;
  });
  for (let round = 0; round < entries.length + 2 && pool > 1e-12; round += 1) {
    const open = entries.map((_, i) => i).filter((i) => room(i) > 1e-12);
    if (!open.length) break;
    const sumD = open.reduce((sum, i) => sum + entries[i].demand, 0);
    const sumC = open.reduce((sum, i) => sum + entries[i].competition, 0);
    let used = 0;
    for (const i of open) {
      const weight = 0.7 * (sumD > 0 ? entries[i].demand / sumD : 0) + 0.3 * (sumC > 0 ? entries[i].competition / sumC : 1 / open.length);
      const take = Math.min(room(i), pool * weight);
      absorbed[i] += take;
      used += take;
    }
    pool -= used;
    if (used <= 1e-12) break;
  }
  return absorbed;
}

/** 鏡頭外自主敲壁机率 */
export function getAutonomousWallKnockChance({ level = 1, ratio = 1, health = 50, ownDays = 0 } = {}) {
  const base = [0, 0.02, 0.05, 0.1][Math.max(0, Math.min(3, Math.round(Number(level) || 0)))];
  const r = Number.isFinite(Number(ratio)) ? Number(ratio) : 1;
  const milk = r >= 1 ? 0 : r >= 0.9 ? 1 : r >= 0.7 ? 1.5 : r >= 0.5 ? 2 : 3;
  const h = Number(health) || 0;
  const vigor = h >= 50 ? 1 : h >= 40 ? 1.25 : h >= 25 ? 1.5 : h >= 10 ? 1.75 : 2;
  const week = Math.max(0, Number(ownDays) || 0) / 7;
  const labor = week < 40 ? 0 : week < 42 ? 1.5 : 2.5;
  return Math.min(0.5, base * Math.max(milk * vigor, labor));
}

// ── 卵胎生分娩讯号 ───────────────────────────────────

const MATURITY_POINTS = Object.freeze([[196, 0.1], [210, 0.25], [224, 0.45], [238, 0.65], [252, 0.85], [259, 0.95], [266, 1], [280, 1.1], [294, 1.2]]);
const POSTTERM_FLOOR_POINTS = Object.freeze([[280, 0.5], [287, 0.75], [294, 1], [301, 1.15]]);

function interpolate(points, x) {
  if (x <= points[0][0]) return points[0][1];
  for (let i = 1; i < points.length; i += 1) {
    const [x1, y1] = points[i];
    const [x0, y0] = points[i - 1];
    if (x <= x1) return y0 + (y1 - y0) * ((x - x0) / (x1 - x0));
  }
  return points.at(-1)[1];
}

/** 孕齡成熟度 A：d < 196 为 0，之后照表线性插值，294 后 1.20 */
export function getOvoviviMaturity(ownDays) {
  const d = Math.max(0, Number(ownDays) || 0);
  if (d < 196) return 0;
  return interpolate(MATURITY_POINTS, d);
}

/** 个体讯号 A × G × H */
export function getOvoviviSignal({ ownDays, shape = 'even', hatched = false, reserve = 0 } = {}) {
  const A = getOvoviviMaturity(ownDays);
  const G = clamp(1 + 0.3 * (getFetalGrowth(ownDays, shape) - getFetalGrowth(ownDays, 'even')), 0.9, 1.1, 1);
  const H = hatched ? 1 : 0.2 + 0.4 * clamp(1 - (Number(reserve) || 0) / 0.2, 0, 1, 0);
  return A * G * H;
}

/** 幼体群成熟倍率 = 0.75 × 平均 + 0.25 × 最大 */
export function getBroodMultiplier(signals) {
  const list = signals.filter((value) => Number.isFinite(value));
  if (!list.length) return 0;
  const mean = list.reduce((sum, value) => sum + value, 0) / list.length;
  return 0.75 * mean + 0.25 * Math.max(...list);
}

/** 逾期补偿下限（母体有效孕日）：未满 280 无下限 */
export function getPosttermFloor(maternalDays) {
  const d = Math.max(0, Number(maternalDays) || 0);
  if (d < 280) return 0;
  return interpolate(POSTTERM_FLOOR_POINTS, d);
}

/**
 * 混合妊娠的全窩倍率：1 + Σ 各路讯号占比 × (该路倍率 − 1)；不存在的分支略过，总讯号为零取 1。
 * branches：[{ signal, multiplier }]（胎盘路倍率 1）
 */
export function getMixedTermMultiplier(branches) {
  const total = branches.reduce((sum, branch) => sum + Math.max(0, branch.signal || 0), 0);
  if (!(total > 0)) return 1;
  return 1 + branches.reduce((sum, branch) => sum + (Math.max(0, branch.signal || 0) / total) * ((branch.multiplier ?? 1) - 1), 0);
}

// ── 薄膜卵通过产道与带膜出生 ─────────────────────────

/** 薄膜卵通过阻力：总胎重 × (0.70 + 0.15 × integrity)；不回写个体 */
export function getMembranePassageLoad(totalWeight, integrity) {
  return Math.max(0, Number(totalWeight) || 0) * (0.7 + 0.15 * clamp(integrity, 0, 1, 1));
}

/** 首次跨越各产程节点的额外卵膜损耗（基础值） */
export const MEMBRANE_NODE_WEAR = Object.freeze({ prodromal: 0, engaged: 0.05, firstStageDone: 0.1, canal: 0.15, crowned: 0.2 });

/**
 * 实际节点损耗 = 基础 × clamp(√总胎重, 0.75, 1.5) × (0.85 + 0.30 × u)，
 * u = clamp(宫压 / 宫压上限, 0, 1)：宫缩越强，卵膜磨得越多。
 */
export function getMembraneNodeWear(node, totalWeight, pressureRatio = 0) {
  const base = MEMBRANE_NODE_WEAR[node] || 0;
  if (!(base > 0)) return 0;
  const load = clamp(Math.sqrt(Math.max(0, Number(totalWeight) || 0)), 0.75, 1.5, 1);
  const u = clamp(pressureRatio, 0, 1, 0);
  return base * load * (0.85 + 0.3 * u);
}

/** 带膜出生的健康补正：min(10, reserve × 10) */
export function getMembraneBirthBonus(reserve) {
  return Math.min(10, Math.max(0, Number(reserve) || 0) * 10);
}

// ── 伴生卵补食 ───────────────────────────────────────

/**
 * 一颗伴生卵回复的健康点：clamp(eggBulk × 100, 4, 18)；eggBulk 为未乘成长的原始卵体积，没有卵为 0。
 */
export function getEggHealthGain(eggBulk) {
  const raw = Math.max(0, Number(eggBulk) || 0);
  return raw > 0 ? clamp(raw * 100, 4, 18, 4) : 0;
}

/** 实际取食条件：eggBulk > 0 且 B > 0 且 R < 1 且（健康 ≤ 40 或 50 − 健康 ≥ 收益） */
export function shouldEatCompanionEgg({ eggBulk, bulk, ratio, health }) {
  const gain = getEggHealthGain(eggBulk);
  const h = Number(health) || 0;
  return gain > 0 && Number(bulk) > 0 && Number(ratio) < 1 && (h <= 40 || 50 - h >= gain);
}

/** 缺乳时的觅食档（健康比例）：hold／watch／seek／contest／urgent／rescue */
export function getForagingTier(healthRatio) {
  const r = Number(healthRatio) || 0;
  if (r >= 0.7) return 'hold';
  if (r >= 0.5) return 'watch';
  if (r >= 0.4) return 'seek';
  if (r > 0.25) return 'contest';
  if (r > 0.1) return 'urgent';
  return 'rescue';
}

/** 伴生卵的代谢转换效率：多数能量用于维生 */
export const EGG_WEIGHT_EFFICIENCY = 0.25;

/**
 * 吃下一颗卵换回取食者的胎重增量 efficiency × B / (成长 × 体积比)（单胎上限 3 由呼叫端截）。
 * 伴生卵 efficiency 取 0.25；同胞相残的整胎换算传 1。
 */
export function getEggWeightGain(bulk, growthRatio, bulkRatio, efficiency = EGG_WEIGHT_EFFICIENCY) {
  const denominator = (Number(growthRatio) || 0) * (Number(bulkRatio) || 0);
  if (!(denominator > 0)) return 0;
  return (Math.max(0, Number(efficiency) || 0) * Math.max(0, Number(bulk) || 0)) / denominator;
}
