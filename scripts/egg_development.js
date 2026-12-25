// 一般卵生与共用蛋体规则（1.7.3 A）：卵黄两段沉积、结壳起日、壳成熟度与强度、六档安胎修壳与伤壳、
// 外壳损伤与失壳、未结壳早产、出生形式与 1.8 交接、卵生分娩时钟、敲卵黄／试壳／催产。
// 纯计算：不碰 DOM、不读写存档、不依赖 tools.js；段首快照与预算份额由 D（nourishment_budget.js）提供，
// 回传结果与下一个状态变更时点，由整合端统一写回。随机来源一律由呼叫端传入。
//
// 时间基准：全部依每胎自身有效孕日 d（ownDays）；days 为本段有效孕日增量，不再乘孕速。

import { TERM_START_DAYS, PREGNANCY_STAGE_DAYS } from './stage_config.js';
import { getFetalGrowth } from './fetal_growth.js';
import { consumeYolk, getGrowthDemand, getMembranePassageLoad, YOLK_EPSILON } from './ovovivi.js';

const clamp = (value, min, max, fallback = min) => {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, num));
};
const num = (value, fallback = 0) => (Number.isFinite(Number(value)) ? Number(value) : fallback);
const EPS = 1e-12;

// ── 常数 ─────────────────────────────────────────────

/** 标准卵黄目标与上限：超过 0.78 的部分保留至 1.8，存量最多 1 */
export const EGG_YOLK_TARGET = 0.78;
export const EGG_YOLK_MAX = 1;
/** 沉积窗口：第 35 日前不累积，第 280 日停止（延产不再补满） */
export const EGG_DEPOSIT_START = 35;
export const EGG_DEPOSIT_END = 280;
/** 结壳前累积 80%（0.624），结壳期间累积 20%（0.156） */
export const EGG_PRE_SHELL_YOLK = 0.624;
export const EGG_SHELL_YOLK = 0.156;
/** 自然结壳进度完成点（非强制产卵日） */
export const EGG_SHELL_COMPLETE_DAY = 266;
/** 结壳起日：早熟型基准 196，范围 168～224 */
export const EGG_SHELL_START_BASE = 196;
export const EGG_SHELL_START_MIN = 168;
export const EGG_SHELL_START_MAX = 224;
/** 体外孵化最低成熟度（与 0.80 主动催产门槛分开） */
export const EGG_HATCHABLE_MATURITY = 0.25;
export const EGG_INDUCE_MATURITY = 0.8;
/** 内膜满耐久（对应 tools.js AMNION_INTACT） */
export const EGG_AMNION_INTACT = 100;
/** 一般卵生的胚型与基准生长型 */
export const EGG_EMBRYO_TYPE = '卵生';
export const EGG_BASELINE_SHAPE = 'early';

/**
 * 卵生系六档安胎（未设定取未察觉）：
 * K 一般卵生累积、nourish 胎转卵蓄养 B养（= 1 + (K − 1) × 0.5）、repair 自然修壳倍率、wear 镜头外伤壳倍率。
 */
export const EGG_CARE_TABLE = Object.freeze({
  abusive: Object.freeze({ K: 0.9, nourish: 0.95, repair: 0.4, wear: 1.3 }),
  neglect: Object.freeze({ K: 0.95, nourish: 0.975, repair: 0.65, wear: 1.15 }),
  unaware: Object.freeze({ K: 0.98, nourish: 0.99, repair: 0.85, wear: 1.05 }),
  normal: Object.freeze({ K: 1, nourish: 1, repair: 1, wear: 1 }),
  attentive: Object.freeze({ K: 1.03, nourish: 1.015, repair: 1.2, wear: 0.9 }),
  devoted: Object.freeze({ K: 1.06, nourish: 1.03, repair: 1.5, wear: 0.75 }),
});
export const EGG_DEFAULT_CARE = 'unaware';

/** 档位键或已查好的系数物件都可传；未知取未察觉 */
export function getEggCareFactors(care) {
  if (care && typeof care === 'object') return { ...EGG_CARE_TABLE[EGG_DEFAULT_CARE], ...care };
  return EGG_CARE_TABLE[care] || EGG_CARE_TABLE[EGG_DEFAULT_CARE];
}

// ── 结壳起日与沉积速率 ───────────────────────────────

/** 结壳起日 S：以第 196 日的胎量比例对照早熟型，取最接近的整个有效孕日 */
export function getShellStartDay(shape) {
  const delta = getFetalGrowth(EGG_SHELL_START_BASE, EGG_BASELINE_SHAPE) - getFetalGrowth(EGG_SHELL_START_BASE, shape || EGG_BASELINE_SHAPE);
  return Math.round(clamp(EGG_SHELL_START_BASE + 56 * delta, EGG_SHELL_START_MIN, EGG_SHELL_START_MAX));
}

/**
 * 同壳异生长型的共同结壳起日（2026-12-13 定案）：取各黄起日的算术平均再取整。
 * 各黄的沉积仍用自己的 S 切两段；只有壳的成熟进度用共同起日，一颗壳只算一次成熟。
 */
export function getSharedShellStartDay(starts) {
  const list = (Array.isArray(starts) ? starts : []).map(Number).filter(Number.isFinite);
  if (!list.length) return EGG_SHELL_START_BASE;
  return Math.round(list.reduce((sum, s) => sum + s, 0) / list.length);
}

/** 每有效孕日的基础沉积速率（未乘供给、品质、安胎、需求） */
export function getDepositionRate(ownDays, shellStart) {
  const d = num(ownDays);
  const S = num(shellStart, EGG_SHELL_START_BASE);
  if (d < EGG_DEPOSIT_START || d >= EGG_DEPOSIT_END) return 0;
  return d < S ? EGG_PRE_SHELL_YOLK / (S - EGG_DEPOSIT_START) : EGG_SHELL_YOLK / (EGG_DEPOSIT_END - S);
}

/** 一般卵生成长需求倍率（基准早熟型），取日中点 */
export function getEggDemand(ownDays, shape) {
  return getGrowthDemand(ownDays, shape || EGG_BASELINE_SHAPE, EGG_EMBRYO_TYPE);
}

/** 器官品质 Q = clamp(quality, 0.6, 1.3)；供给已含品质时传 1 */
export function getEggQuality(quality) {
  return clamp(quality, 0.6, 1.3, 1);
}

/** 下一个沉积边界（35、S、280 中大于 ownDays 者；没有则 null） */
export function getEggNextBoundary(ownDays, shellStart) {
  const d = num(ownDays);
  return [EGG_DEPOSIT_START, num(shellStart, EGG_SHELL_START_BASE), EGG_DEPOSIT_END].find((b) => b > d + EPS) ?? null;
}

/**
 * 段首资格：仍可沉积时 route = 'deposition'（计入 N），否则 'reserve'（只用存量，不占份额）。
 * 未开始（d < 35）、已到 280、储满（reserve ≥ 1）或已失壳都不沉积。
 */
export function getEggRoute({ ownDays, reserve = 0, shellStart, shellLost = false } = {}) {
  if (shellLost) return 'reserve';
  if (num(reserve) >= EGG_YOLK_MAX - YOLK_EPSILON) return 'reserve';
  return getDepositionRate(ownDays, shellStart) > 0 ? 'deposition' : 'reserve';
}

/**
 * 单胎在 d → d + days 的沉积增量（不含存量封顶）：每个完整有效孕日取日中点需求，并在 35、S、280 切段。
 * supply 为实得供给倍率（D 的 fᵢ × 其他途径倍率），Q、K 各乘一次。
 * 回传 { amount, pieces: [{ from, to, amount }] }（pieces 供求储满时点）。
 */
export function getDepositionAmount({ ownDays, days, shellStart, shape, supply = 1, quality = 1, care } = {}) {
  const from = Math.max(0, num(ownDays));
  const to = from + Math.max(0, num(days));
  const S = num(shellStart, getShellStartDay(shape));
  const scale = Math.max(0, num(supply)) * getEggQuality(quality) * getEggCareFactors(care).K;
  const pieces = [];
  let amount = 0;
  let cursor = from;
  while (cursor < to - EPS) {
    const dayEnd = Math.floor(cursor + EPS) + 1;
    const boundary = getEggNextBoundary(cursor, S);
    const end = Math.min(to, dayEnd, boundary ?? Infinity);
    const rate = getDepositionRate(cursor, S);
    const piece = rate > 0 ? (rate * (end - cursor) * scale) / getEggDemand(Math.floor(cursor + EPS) + 0.5, shape) : 0;
    if (piece > 0) pieces.push({ from: cursor, to: end, amount: piece });
    amount += piece;
    cursor = end;
  }
  return { amount, pieces };
}

/** 依各段增量求存量在何时（段内偏移 days）达到 cap；达不到回 null */
function findFillOffset(start, pieces, from, cap, average = 1) {
  let level = start;
  for (const piece of pieces) {
    const add = piece.amount / average;
    if (level + add >= cap - YOLK_EPSILON) {
      const ratio = add > 0 ? clamp((cap - level) / add, 0, 1) : 0;
      return piece.from + (piece.to - piece.from) * ratio - from;
    }
    level += add;
  }
  return null;
}

/**
 * 一颗卵黄器官在本段的沉积（一般卵生，§A 两段累积）。
 * segment：D 的段首参数 { embryoId, nutrientId, sacId, ownDays, days, storyHours, shareFactor } 加上
 *   shape、quality、supplyFactor（shareFactor 以外的途径倍率，预设 1；供给已含品质时 quality 传 1）。
 * 单黄：传一名成员。同殼同黄（all）：members 多名，每段取各胎增量的平均、只加一次。
 * 同殼多黄（outer）：每颗卵黄各自呼叫。
 * 回传 { reserve, deposited, perMember: [{ embryoId, amount }], route, fullAt, nextBoundary }；
 * fullAt 为段内储满的偏移（有效孕日），供 D 切段重算 N。
 */
export function settleEggDeposition({ reserve = 0, members = [], care, shellStart, shellLost = false } = {}) {
  const start = clamp(reserve, 0, EGG_YOLK_MAX, 0);
  const list = Array.isArray(members) ? members : [members];
  if (!list.length || shellLost || start >= EGG_YOLK_MAX - YOLK_EPSILON) {
    return { reserve: start, deposited: 0, perMember: list.map((m) => ({ embryoId: m?.embryoId, amount: 0 })), route: 'reserve', fullAt: null, nextBoundary: null };
  }
  const results = list.map((m) => {
    const S = num(shellStart ?? m.shellStart, getShellStartDay(m.shape));
    const supply = num(m.shareFactor, 1) * num(m.supplyFactor, 1);
    return { m, S, ...getDepositionAmount({ ownDays: m.ownDays, days: m.days, shellStart: S, shape: m.shape, supply, quality: m.quality, care }) };
  });
  const average = results.reduce((sum, r) => sum + r.amount, 0) / results.length;
  const next = Math.min(start + average, EGG_YOLK_MAX);
  // 储满时点：同黄时各胎同段同步，用第一名成员的切片按平均比例推估
  const lead = results[0];
  const scale = lead.amount > 0 ? average / lead.amount : 0;
  const fullAt = next >= EGG_YOLK_MAX - YOLK_EPSILON && scale > 0
    ? findFillOffset(start, lead.pieces, num(lead.m.ownDays), EGG_YOLK_MAX, 1 / scale)
    : null;
  const endDays = num(lead.m.ownDays) + num(lead.m.days);
  return {
    reserve: next >= EGG_YOLK_MAX - YOLK_EPSILON ? EGG_YOLK_MAX : next,
    deposited: next - start,
    perMember: results.map((r) => ({ embryoId: r.m.embryoId, amount: r.amount })),
    route: getEggRoute({ ownDays: endDays, reserve: next, shellStart: lead.S }),
    fullAt,
    nextBoundary: getEggNextBoundary(endDays, lead.S),
  };
}

// ── 壳成熟、强度、通过产道 ───────────────────────────

/** 自然结壳进度：(d − S) / (266 − S)，夹 0～1 */
export function getShellProgress(ownDays, shellStart) {
  const S = num(shellStart, EGG_SHELL_START_BASE);
  if (S >= EGG_SHELL_COMPLETE_DAY) return num(ownDays) >= S ? 1 : 0;
  return clamp((num(ownDays) - S) / (EGG_SHELL_COMPLETE_DAY - S), 0, 1, 0);
}

/** 卵黄饱满度 Y = clamp(壳内平均 reserve / 0.78, 0, 1) */
export function getYolkFullness(avgReserve) {
  return clamp(num(avgReserve) / EGG_YOLK_TARGET, 0, 1, 0);
}

// 孕晚期起至少有一层薄壳，保留可显示的 1%，不移动卵黄沉积窗口。
export function shellFloor(ownDays) {
  return num(ownDays) >= TERM_START_DAYS - PREGNANCY_STAGE_DAYS.孕晚期 ? 0.01 : 0;
}

/** 壳自然成熟度 M = progress × (0.7 + 0.3 × Y)；不乘 integrity */
export function getShellMaturity({ ownDays, shellStart, avgReserve = 0 } = {}) {
  return Math.max(shellFloor(ownDays), getShellProgress(ownDays, shellStart) * (0.7 + 0.3 * getYolkFullness(avgReserve)));
}

/** 壳强度 = M × integrity */
export function getShellStrength(maturity, integrity) {
  return clamp(maturity, 0, 1, 0) * clamp(integrity, 0, 1, 1);
}

/** 壳已开始形成（孕晚期或 progress > 0）。失壳（integrity ≤ 0）另判，不因重算成熟度复活 */
export function isShellStarted(ownDays, shellStart) {
  return shellFloor(ownDays) > 0 || getShellProgress(ownDays, shellStart) > 0;
}

export function isShellLost(integrity) {
  return num(integrity, 1) <= 0;
}

/** 内膜耐久比例 A = clamp(amnionDurability / 100, 0, 1)，缺值取满 */
export function getAmnionRatio(amnionDurability) {
  return clamp(num(amnionDurability, EGG_AMNION_INTACT) / EGG_AMNION_INTACT, 0, 1, 1);
}

/**
 * 整颗蛋通过产道的等效负担：同殼胎重总和 × (0.8 + 0.2 × shellStrength)。只给通过阻力用，不回写个体。
 * 孕晚期以前未达硬壳条件（M < 0.25、已失壳）时改用 1.7.2 薄膜卵阻力，二者择一、不叠乘。
 */
export function getEggPassageLoad({ ownDays, weights = [], maturity = 0, integrity = 1, amnionDurability = EGG_AMNION_INTACT } = {}) {
  const total = (Array.isArray(weights) ? weights : [weights]).reduce((sum, w) => sum + Math.max(0, num(w)), 0);
  if (getEggPassageForm({ ownDays, maturity, integrity }) === 'shell') return total * (0.8 + 0.2 * getShellStrength(maturity, integrity));
  return getMembranePassageLoad(total, getAmnionRatio(amnionDurability));
}

/** 产程通过形式：成熟度 ≥ 0.25 且壳在 → 'shell'；否则 'membrane'（薄膜卵） */
export function getEggPassageForm({ ownDays, maturity = 0, integrity = 1 } = {}) {
  if (shellFloor(ownDays) > 0) return 'shell';
  return (num(maturity) >= EGG_HATCHABLE_MATURITY && !isShellLost(integrity)) ? 'shell' : 'membrane';
}

/** 发育阶段（成熟度栏） */
export function getShellStage(maturity) {
  const M = num(maturity);
  if (M <= 0) return 'unshelled';
  if (M < 0.25) return 'forming';
  if (M < 0.6) return 'soft';
  if (M < 0.8) return 'semiHard';
  if (M < 0.95) return 'hard';
  return 'mature';
}
export const SHELL_STAGE_LABELS = Object.freeze({
  unshelled: '未结壳', forming: '结壳初期', soft: '软壳', semiHard: '半硬壳', hard: '硬壳', mature: '成熟硬壳',
});

/** 损伤分级（完整度栏）：未结壳（started=false）且壳未失时不报裂痕 */
export function getShellDamageGrade(integrity, started = true) {
  const I = num(integrity, 1);
  if (I <= 0) return 'lost';
  if (!started) return 'intact';
  if (I >= 0.9) return 'intact';
  if (I >= 0.75) return 'worn';
  if (I >= 0.5) return 'microcrack';
  if (I >= 0.25) return 'cracked';
  return 'critical';
}
export const SHELL_DAMAGE_LABELS = Object.freeze({
  intact: '完好', worn: '磨损', microcrack: '微裂', cracked: '龟裂', critical: '濒临破裂', lost: '已失壳',
});

/** 显示用：两栏独立查表 */
export function describeShell({ ownDays, shellStart, avgReserve = 0, integrity = 1 } = {}) {
  const started = isShellStarted(ownDays, shellStart);
  integrity = clamp(integrity, shellFloor(ownDays), 1, 1);
  const lost = isShellLost(integrity);
  const maturity = lost ? 0 : getShellMaturity({ ownDays, shellStart, avgReserve });
  const stage = lost ? 'lost' : getShellStage(maturity);
  const grade = getShellDamageGrade(integrity, started);
  return {
    maturity,
    strength: lost ? 0 : getShellStrength(maturity, integrity),
    stage,
    stageLabel: lost ? SHELL_DAMAGE_LABELS.lost : SHELL_STAGE_LABELS[stage],
    grade,
    gradeLabel: SHELL_DAMAGE_LABELS[grade],
    knockable: !lost && started,
  };
}

// ── 修壳与伤壳 ───────────────────────────────────────

/**
 * 自然修壳：已开始长壳、未进产兆前驱或产程、integrity ≥ 0.75 才修。
 * 每有效孕日 0.006 × 修壳倍率 × (0.5 + 0.5 × Y) × (1 − M)，M 取每个有效日分段的段中点，封顶 1。
 * 回传 { integrity, repaired }。
 */
export function getNaturalShellRepair({ integrity = 1, ownDays, days, shellStart, avgReserve = 0, care, inLabor = false } = {}) {
  const I = clamp(integrity, 0, 1, 1);
  const from = Math.max(0, num(ownDays));
  const to = from + Math.max(0, num(days));
  if (inLabor || I < 0.75 || I >= 1 || to <= from) return { integrity: I, repaired: 0 };
  const factor = getEggCareFactors(care).repair * (0.5 + 0.5 * getYolkFullness(avgReserve));
  let total = 0;
  let cursor = from;
  while (cursor < to - EPS) {
    const end = Math.min(to, Math.floor(cursor + EPS) + 1);
    const mid = (cursor + end) / 2;
    if (isShellStarted(mid, shellStart)) {
      const M = getShellMaturity({ ownDays: mid, shellStart, avgReserve });
      total += 0.006 * factor * Math.max(0, 1 - M) * (end - cursor);
    }
    cursor = end;
  }
  const next = Math.min(1, I + total);
  return { integrity: next, repaired: next - I };
}

/**
 * 保胎药修壳：已结壳且 I > 0 才修，每药效日 repairPerDay（0.01／0.02／0.03），
 * 不受成熟度与 0.75 门槛限制、不乘安胎倍率；不补卵黄、不加成熟度、不重建失壳。
 */
export function getDrugShellRepair({ integrity = 1, repairPerDay = 0, days = 0, started = true } = {}) {
  const I = clamp(integrity, 0, 1, 1);
  if (!started || I <= 0 || I >= 1) return { integrity: I, repaired: 0 };
  const next = Math.min(1, I + Math.max(0, num(repairPerDay)) * Math.max(0, num(days)));
  return { integrity: next, repaired: next - I };
}

/** 外伤基础损伤（待模拟校准）；过劳取一半 */
export const EGG_INJURY_DAMAGE = Object.freeze({ light: 0.01, moderate: 0.04, severe: 0.12 });
/** 手足推挤：合法推挤得手 0.01，强力推挤或巨蛋挤压 0.02 */
export const EGG_SIBLING_PUSH_DAMAGE = Object.freeze({ push: 0.01, strong: 0.02 });
/** 试壳每次直接扣、成熟催产敲壳扣的范围 */
export const EGG_PROBE_KNOCK_WEAR = 0.0025;
export const EGG_INDUCE_KNOCK_WEAR = Object.freeze({ min: 0.005, max: 0.01 });
/** 未结壳时单次损失卵黄的比例系数：reserve × clamp(0.30 × D, 0, 1) */
export const EGG_UNSHELLED_LEAK = 0.3;

/**
 * 镜头外伤壳的有效损伤 D = 事件基础损伤 × 物理敏感度 × 母体承受系数 × 伤壳倍率。
 * preScaled：原伤害已含敏感度／承受／过劳折减时传 true，不再重乘那两项（伤壳倍率仍乘一次）。
 */
export function getOffscreenEggDamage({ base = 0, sensitivity = 1, tolerance = 1, care, overwork = false, preScaled = false } = {}) {
  const raw = Math.max(0, num(base)) * (overwork ? 0.5 : 1);
  const scaled = preScaled ? raw : raw * Math.max(0, num(sensitivity, 1)) * Math.max(0, num(tolerance, 1));
  return scaled * getEggCareFactors(care).wear;
}

/**
 * 一次外力作用在一颗蛋上（每事件每蛋一次；同殼共用存量只扣一次，由整合端以实体蛋呼叫）：
 * - 已失壳：不处理，回 { path: 'membrane' }，交 1.7.2 薄膜规则；
 * - 未结壳（started=false）：只漏卵黃 reserve × clamp(0.3 × D, 0, 1)，不扣 integrity、不出裂痕；
 * - 已结壳：I新 = max(孕晚期保底值, I − D)，不分摊到内膜、不额外扣卵黄；从 > 0 降到 0 时 lostNow = true。
 * 回传 { path, reserve, integrity, reserveLost, integrityLost, lostNow }。
 */
export function applyEggImpact({ ownDays, damage = 0, reserve = 0, integrity = 1, started = true } = {}) {
  const D = Math.max(0, num(damage));
  const R = clamp(reserve, 0, EGG_YOLK_MAX, 0);
  const I = clamp(integrity, shellFloor(ownDays), 1, 1);
  if (I <= 0) return { path: 'membrane', reserve: R, integrity: 0, reserveLost: 0, integrityLost: 0, lostNow: false };
  if (!started) {
    const lost = R * clamp(EGG_UNSHELLED_LEAK * D, 0, 1);
    return { path: 'yolk', reserve: R - lost, integrity: I, reserveLost: lost, integrityLost: 0, lostNow: false };
  }
  const next = Math.max(shellFloor(ownDays), I - D);
  return { path: 'shell', reserve: R, integrity: next, reserveLost: 0, integrityLost: I - next, lostNow: next <= 0 };
}

/** 完整蛋外壳的产程节点基础损耗（前驱为 0） */
export const SHELL_NODE_WEAR = Object.freeze({ prodromal: 0, engaged: 0.02, firstStageDone: 0.04, canal: 0.06, crowned: 0.08 });

/** 节点实扣 = 基础 × clamp(√同殼胎重总和, 0.75, 1.5) × (0.85 + 0.30 × u)；u 为宫压比例 */
export function getShellNodeWear(node, totalWeight, pressureRatio = 0) {
  const base = SHELL_NODE_WEAR[node] || 0;
  if (!(base > 0)) return 0;
  const load = clamp(Math.sqrt(Math.max(0, num(totalWeight))), 0.75, 1.5, 1);
  return base * load * (0.85 + 0.3 * clamp(pressureRatio, 0, 1, 0));
}

/**
 * 首次跨越一个产程节点：壳在时只扣壳，当次磨破外壳也不再扣同一事件的内膜（membraneWear = 0）；
 * 已失壳时回 path='membrane'，由整合端套 1.7.2 薄膜损耗（getMembraneNodeWear）于未经历的节点。
 */
export function applyShellNodeWear({ ownDays, node, totalWeight = 1, pressureRatio = 0, integrity = 1 } = {}) {
  const I = clamp(integrity, shellFloor(ownDays), 1, 1);
  if (I <= 0) return { path: 'membrane', integrity: 0, wear: 0, lostNow: false, membraneWear: 0 };
  const wear = getShellNodeWear(node, totalWeight, pressureRatio);
  const next = Math.max(shellFloor(ownDays), I - wear);
  return { path: 'shell', integrity: next, wear: I - next, lostNow: next <= 0, membraneWear: 0 };
}

// ── 失壳后的卵黄与宫内孵出 ───────────────────────────

/**
 * 孕期失壳后的一段：停止沉积、结壳与修壳，依 1.7.2 动态消耗现有卵黄（需求倍率仍以原胚型基准计）。
 * 只在整颗卵黄耗尽或内膜破裂时孵出；正常尚未累积卵黄的蛋（未失壳）不会走到这里。
 * factors 同 ovovivi.consumeYolk（shape、weight、activity、metabolism）；embryoType 预设一般卵生。
 * 回传 { reserve, hatchAt（自身有效孕日，未孵出为 null）, reason }。
 */
export function settleLostShellYolk({ reserve = 0, ownDays, days, amnionDurability = EGG_AMNION_INTACT, factors = {} } = {}) {
  const d0 = Math.max(0, num(ownDays));
  if (getAmnionRatio(amnionDurability) <= 0) return { reserve: clamp(reserve, 0, 1, 0), hatchAt: d0, reason: 'membrane' };
  const result = consumeYolk(reserve, d0, d0 + Math.max(0, num(days)), { embryoType: EGG_EMBRYO_TYPE, shape: EGG_BASELINE_SHAPE, ...factors });
  return { reserve: result.reserve, hatchAt: result.depletedAt, reason: result.depletedAt == null ? null : 'depleted' };
}

// ── 出生形式与 1.8 交接 ──────────────────────────────

/** 孕晚期薄壳也交接；此前仍需具备完整蛋体。内膜破裂另判 */
export function canHatchExUtero({ ownDays, started = true, maturity = 0, integrity = 1, amnionDurability = EGG_AMNION_INTACT } = {}) {
  if (getAmnionRatio(amnionDurability) <= 0) return false;
  if (shellFloor(ownDays) > 0) return true;
  return Boolean(started) && getEggPassageForm({ maturity, integrity }) === 'shell';
}

/**
 * 一个分娩单位实际开始娩出（手术产看取出时）的出生形式，三选一、互斥：
 * - 'egg'：符合体外孵化 → 维持生蛋，交接 1.8；
 * - 'membrane'：未结壳／成熟度不足／已失壳但内膜完整 → 1.7.2 带膜出生，逐名建孩子纪录；
 * - 'hatchling'：已宫内孵出或产程中破膜 → 幼体出生，不补带膜收益、不进 1.8。
 * reason：'hatched'、'membraneRuptured'、'unshelled'、'immature'、'shellLost'、null。
 */
export function resolveEggBirthForm({ ownDays, hatchedInUtero = false, started = true, maturity = 0, integrity = 1, amnionDurability = EGG_AMNION_INTACT } = {}) {
  if (hatchedInUtero) return { form: 'hatchling', reason: 'hatched' };
  if (getAmnionRatio(amnionDurability) <= 0) return { form: 'hatchling', reason: 'membraneRuptured' };
  if (canHatchExUtero({ ownDays, started, maturity, integrity, amnionDurability })) return { form: 'egg', reason: null };
  const reason = isShellLost(integrity) ? 'shellLost' : (!started || num(maturity) <= 0 ? 'unshelled' : 'immature');
  return { form: 'membrane', reason };
}

/**
 * 1.8 交接包（只在 form = 'egg' 时生成；离体后不再由母体孕日重算）。
 * members：[{ embryoId, ownDays, weight, health, reserve, memory }]；同殼关系以 sacId 表示。
 */
export function buildHatchHandoff({ sacId = null, members = [], maturity, integrity, amnionDurability = EGG_AMNION_INTACT } = {}) {
  return {
    sacId,
    shellMaturity: clamp(maturity, 0, 1, 0),
    shellIntegrity: clamp(integrity, 0, 1, 1),
    amnionDurability: clamp(amnionDurability, 0, EGG_AMNION_INTACT, EGG_AMNION_INTACT),
    members: members.map((m) => ({
      embryoId: m.embryoId,
      ownDays: num(m.ownDays),
      weight: num(m.weight, 1),
      health: num(m.health, 50),
      reserve: clamp(m.reserve, 0, EGG_YOLK_MAX, 0),
      memory: m.memory ?? null,
    })),
  };
}

// ── 缺粮健康收支（2026-12-13 定案）────────────────

/**
 * 沉积中的一般卵生：胚胎自身靠卵黄，沉积不足主要反映在存量；只在实得比 x = supply / demand < 1 时
 * 每有效孕日扣 −3 × (1 − x)²（1.7.2 乳养曲线的一半，壳内有自备缓冲），x ≥ 1 不加健康（盈余已入存量）。
 * 只用存量（未开始、储满、280 后）不扣。失壳后依 1.7.2 等待与乳养规则。
 */
export function getEggDepositionHealthDelta({ supply = 1, demand = 1, days = 1, depositing = true } = {}) {
  if (!depositing || !(num(demand) > 0)) return 0;
  const x = clamp(num(supply) / num(demand), 0, 1, 1);
  if (x >= 1) return 0;
  return -3 * (1 - x) ** 2 * Math.max(0, num(days));
}

// ── 卵生分娩时钟 ─────────────────────────────────────

const MATURITY_SIGNAL_POINTS = Object.freeze([[0.4, 0], [0.5, 0.1], [0.6, 0.25], [0.7, 0.5], [0.8, 0.75], [0.9, 1], [1, 1.15]]);
const EGG_POSTTERM_POINTS = Object.freeze([[280, 0.5], [287, 0.75], [294, 1], [301, 1.15]]);

function interpolate(points, x) {
  if (x <= points[0][0]) return points[0][1];
  for (let i = 1; i < points.length; i += 1) {
    const [x1, y1] = points[i];
    const [x0, y0] = points[i - 1];
    if (x <= x1) return y0 + (y1 - y0) * ((x - x0) / (x1 - x0));
  }
  return points.at(-1)[1];
}

/** 成熟讯号倍率（分段线性；0～0.40 为 0，1.00 为 1.15） */
export function getEggMaturitySignal(maturity) {
  return interpolate(MATURITY_SIGNAL_POINTS, clamp(maturity, 0, 1, 0));
}

/** 整窩蛋成熟度 M = 0.70 × 平均 + 0.30 × 最高（每颗实体蛋一票，不乘 integrity） */
export function getClutchMaturity(maturities) {
  const list = (Array.isArray(maturities) ? maturities : []).map(Number).filter(Number.isFinite);
  if (!list.length) return 0;
  return 0.7 * (list.reduce((a, b) => a + b, 0) / list.length) + 0.3 * Math.max(...list);
}

/** 逾期下限（母体有效孕日）：未满 280 为 0 */
export function getEggPosttermFloor(maternalDays) {
  const d = num(maternalDays);
  return d < 280 ? 0 : interpolate(EGG_POSTTERM_POINTS, d);
}

/**
 * 按实体蛋去重：eggs 为 [{ embryoId, sacId, maturity }]，同 sacId 只算一颗（取成员成熟度的最大值，
 * 同殼本来就共用一颗壳的成熟度）。失壳、未转壳、宿主内胎、伴生卵不应传入。回传 [{ unitId, maturity }]。
 */
export function collectEggUnits(eggs) {
  const units = new Map();
  for (const egg of Array.isArray(eggs) ? eggs : []) {
    const unitId = egg?.sacId != null ? `sac:${egg.sacId}` : `embryo:${egg?.embryoId}`;
    const maturity = clamp(egg?.maturity, 0, 1, 0);
    units.set(unitId, Math.max(units.get(unitId) ?? 0, maturity));
  }
  return [...units].map(([unitId, maturity]) => ({ unitId, maturity }));
}

/**
 * 蛋倍率 = max(成熟讯号, 逾期下限)，不相加。回传 { signal（基础讯号＝实体蛋数）, clutchMaturity, maturitySignal, floor, multiplier }。
 * 全蛋妊娠时 applyTermPressure 的自然宫压增量乘 multiplier；混合妊娠用 ovovivi.getMixedTermMultiplier 加权。
 */
export function getEggClockMultiplier({ eggs = [], maternalDays = 0 } = {}) {
  const units = collectEggUnits(eggs);
  if (!units.length) return { signal: 0, clutchMaturity: 0, maturitySignal: 0, floor: 0, multiplier: 1 };
  const clutchMaturity = getClutchMaturity(units.map((u) => u.maturity));
  const maturitySignal = getEggMaturitySignal(clutchMaturity);
  const floor = getEggPosttermFloor(maternalDays);
  return { signal: units.length, clutchMaturity, maturitySignal, floor, multiplier: Math.max(maturitySignal, floor) };
}

// ── 敲卵黄、试壳与催产 ───────────────────────────────

/** 敲未结壳卵黄：存量至少 0.02 才能取用，一次扣 0.02、健康 +1.5 */
export const EGG_YOLK_KNOCK_COST = 0.02;
export const EGG_YOLK_KNOCK_HEALTH = 1.5;
/** 催产敲壳：一次增加宫压上限 × 0.03 × 该蛋成熟度 */
export const EGG_INDUCE_PRESSURE_SHARE = 0.03;
/** 敲击停手线：完整度低于 0.4 */
export const EGG_KNOCK_STOP_INTEGRITY = 0.4;
/**
 * 单蛋敲击限幅（2026-12-13 定案）：同一颗蛋在同一个六小时窗口内，全部成员的催产加压合计
 * 不超过宫压上限 × 0.03（一次满成熟敲击的量），防同殼多胎轮流敲同一层壳叠压；之后再套整窩 6% 与母体上限。
 */
export const EGG_KNOCK_PER_EGG_CAP_SHARE = 0.03;

/**
 * 一次敲击一颗蛋（依当前状态分流；各分支自行扣耗，不先统一扣一次）：
 * - 'yolk'：未结壳，reserve ≥ 0.02 时扣 0.02、健康 +1.5（共用卵黄只扣一次，收益归动作者）；
 * - 'probe'：已长壳且 M < 0.80，扣 0.0025，产生胎动与手足回应，无供养、健康或宫压；
 * - 'induce'：M ≥ 0.80，宫压 + 上限 × 0.03 × M（限幅前），扣 0.005～0.01（u 由呼叫端给，0～1）；
 * - 'blocked'：已失壳（交 1.7.2）、完整度 < 0.4、卵黄不足、孕早期／前驱／产程中、延产锁定（只演绎、不加压）。
 * 回传 { branch, reason, reserve, integrity, health, pressure, lostNow }。
 */
export function resolveEggKnock({
  ownDays, shellStart, reserve = 0, avgReserve = reserve, integrity = 1, pressureCap = 0, u = 0.5,
  phaseAllowed = true, extensionLocked = false,
} = {}) {
  const base = { reserve: clamp(reserve, 0, 1, 0), integrity: clamp(integrity, 0, 1, 1), health: 0, pressure: 0, lostNow: false };
  if (!phaseAllowed) return { ...base, branch: 'blocked', reason: 'phase' };
  if (isShellLost(integrity)) return { ...base, branch: 'blocked', reason: 'shellLost' };
  if (!isShellStarted(ownDays, shellStart)) {
    if (base.reserve < EGG_YOLK_KNOCK_COST - YOLK_EPSILON) return { ...base, branch: 'blocked', reason: 'yolkLow' };
    return { ...base, branch: 'yolk', reason: null, reserve: base.reserve - EGG_YOLK_KNOCK_COST, health: EGG_YOLK_KNOCK_HEALTH };
  }
  if (base.integrity < EGG_KNOCK_STOP_INTEGRITY) return { ...base, branch: 'blocked', reason: 'fragile' };
  const M = getShellMaturity({ ownDays, shellStart, avgReserve });
  if (M < EGG_INDUCE_MATURITY) {
    const next = Math.max(0, base.integrity - EGG_PROBE_KNOCK_WEAR);
    return { ...base, branch: 'probe', reason: null, integrity: next, lostNow: next <= 0 };
  }
  const wear = EGG_INDUCE_KNOCK_WEAR.min + (EGG_INDUCE_KNOCK_WEAR.max - EGG_INDUCE_KNOCK_WEAR.min) * clamp(u, 0, 1, 0.5);
  const next = Math.max(0, base.integrity - wear);
  const pressure = extensionLocked ? 0 : Math.max(0, num(pressureCap)) * EGG_INDUCE_PRESSURE_SHARE * M;
  return { ...base, branch: 'induce', reason: extensionLocked ? 'extension' : null, integrity: next, pressure, lostNow: next <= 0 };
}

/**
 * 单蛋限幅：同一颗蛋本窗口已用 used、本轮各敲击者原始加压 values，合计超过 上限 × 0.03 时等比例缩减。
 * 回传缩减后的阵列；整窩限额与母体宫压上限另由 ovovivi.scaleCooperativeKnocks 等处理。
 */
export function capEggKnockPressure(values, { pressureCap = 0, used = 0 } = {}) {
  const room = Math.max(0, Math.max(0, num(pressureCap)) * EGG_KNOCK_PER_EGG_CAP_SHARE - Math.max(0, num(used)));
  const total = values.reduce((sum, v) => sum + Math.max(0, num(v)), 0);
  if (total <= room || total <= 0) return values.map((v) => Math.max(0, num(v)));
  return values.map((v) => (Math.max(0, num(v)) * room) / total);
}
