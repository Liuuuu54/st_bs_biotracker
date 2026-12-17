// 孕液、宫颈封闭度与第三产程滞留（1.7.5）的纯计算：五种胚型的正常液量曲线、液池目标、
// 封闭度损耗、破膜后外漏的闭式积分，以及产后组织的留存与滞留分级。
// 不碰 DOM、不读写状态；分池、存档与演出由引擎负责。数值见 plan/V175_FLUID_PLAN.md 第 2–7 节。

import { createSeededRandom } from './nourishment.js';

/** 标准人类足月单胎的羊水量（一单位） */
export const FLUID_UNIT_ML = 800;

/** 五种正常曲线（单位：足月单胎羊水量）：胎生 F、卵生 E、卵胎生殼内 O、卵胎生孵后 H、不定型 A */
export const FLUID_CURVE_WEEKS = Object.freeze([0, 8, 12, 16, 20, 24, 28, 32, 36, 40, 42, 46, 52]);
export const FLUID_CURVES = Object.freeze({
  F: Object.freeze([0, 0.03, 0.08, 0.2, 0.4, 0.65, 0.9, 1.1, 1.2, 1, 0.75, 0.5, 0.3125]),
  E: Object.freeze([0, 0.01, 0.03, 0.05, 0.08, 0.11, 0.14, 0.17, 0.19, 0.2, 0.2, 0.2, 0.2]),
  O: Object.freeze([0, 0.02, 0.06, 0.14, 0.3, 0.5, 0.75, 0.86, 0.94, 1, 1, 1, 1]),
  H: Object.freeze([0, 0.04, 0.1, 0.24, 0.5, 0.85, 1.2, 1.4, 1.8, 2, 2.1, 2.1, 2.1]),
  A: Object.freeze([0, 0.02, 0.06, 0.15, 0.3, 0.5, 0.7, 0.85, 0.95, 1, 1, 1, 1]),
});

/** 液池介质：羊水、殼内液、孵后宫腔液（含子宫乳）、共生介质 */
export const FLUID_MEDIA = Object.freeze(['amniotic', 'egg', 'uterineMilk', 'symbiotic']);
/** 介质对应的基准曲线 */
export const MEDIUM_CURVE = Object.freeze({ amniotic: 'F', egg: 'E', uterineMilk: 'H', symbiotic: 'A' });

const clamp = (value, min, max, fallback = min) => {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, num));
};

/** 曲线值：节点间线性插值，0 周从零起算，末节点后持平 */
export function getFluidCurve(curve, weeks) {
  const values = FLUID_CURVES[curve];
  if (!values) return 0;
  const w = Math.max(0, Number(weeks) || 0);
  const last = FLUID_CURVE_WEEKS.length - 1;
  if (w >= FLUID_CURVE_WEEKS[last]) return values[last];
  let i = 1;
  while (FLUID_CURVE_WEEKS[i] < w) i += 1;
  const w0 = FLUID_CURVE_WEEKS[i - 1];
  const w1 = FLUID_CURVE_WEEKS[i];
  return values[i - 1] + (values[i] - values[i - 1]) * (w - w0) / (w1 - w0);
}

/** 单胎标准量 S = 800 × 种族胎量倍率^0.8 × √胎重倍率 */
export function getFluidStandard({ bulkRatio = 1, weight = 1 } = {}) {
  const bulk = clamp(bulkRatio, 0.01, 100, 1);
  const w = clamp(weight, 0.33, 3, 1);
  return FLUID_UNIT_ML * bulk ** 0.8 * Math.sqrt(w);
}

/** 共囊修正：同囊或同殼成员数^(-0.2)；独立胎与孵后宫腔池取 1 */
export function getSharedSacFactor(members, sharedSac = true) {
  const n = Math.max(1, Math.floor(Number(members) || 1));
  return sharedSac ? n ** -0.2 : 1;
}

/** 一胎正常量 N_i = S_i × 曲线(有效孕周) × 共囊修正 */
export function getFetusNormalFluid({ curve, ownDays = 0, bulkRatio = 1, weight = 1, sacFactor = 1 } = {}) {
  return getFluidStandard({ bulkRatio, weight }) * getFluidCurve(curve, Math.max(0, Number(ownDays) || 0) / 7) * (Number(sacFactor) || 0);
}

/** 个体倾向：均匀分位 p，最低 5% 在 0.45–0.70，中间 90% 在 0.85–1.15，最高 5% 在 1.30–1.80（皆线性） */
export function getFluidTendencyFromQuantile(p) {
  const q = clamp(p, 0, 1, 0.5);
  if (q < 0.05) return 0.45 + 0.25 * (q / 0.05);
  if (q < 0.95) return 0.85 + 0.3 * ((q - 0.05) / 0.9);
  return 1.3 + 0.5 * ((q - 0.95) / 0.05);
}

/**
 * 一胎稳定的液量倾向种子：本次妊娠识别码 + 胚胎编号。不取父名（字串或旧阵列都不进种子，更正父名不改既定倾向）、
 * 不取格位与胎重；跨妊娠识别码不同，抽到的值也不同。同一快照重播一致
 */
export function getFluidTendencySeed(fetus, pregnancyKey = '') {
  return `fluid|${String(pregnancyKey ?? '')}|${Number(fetus?.embryoId) || 0}`;
}

export function getFluidTendency(fetus, pregnancyKey = '') {
  return getFluidTendencyFromQuantile(createSeededRandom(getFluidTendencySeed(fetus, pregnancyKey))());
}

/** 各介质的供养倍率上下限；封装卵液取 1；缺资料取 1 */
export const SUPPLY_LIMITS = Object.freeze({ amniotic: [0.5, 1.2], uterineMilk: [0.3, 1.35], symbiotic: [0.3, 1.8] });

/**
 * 液量的供养修正 = √(夹限后的供养倍率)（使用者定案）：多胎胎盘本来就分薄，
 * 直接相乘会让正常双胎、三胎几乎都判过少；开根号保留供养差异、减半偏离幅度
 */
export function getFluidSupplyFactor(medium, supply) {
  const limits = SUPPLY_LIMITS[medium];
  if (!limits) return 1;
  if (supply === null || supply === undefined || supply === '') return 1;
  const value = Number(supply);
  if (!Number.isFinite(value)) return 1;
  return Math.sqrt(clamp(value, limits[0], limits[1], 1));
}

/** 胎盘羊水的分摊权重 w（使用者定案 30% 方案，plan/v175-split-supply.mjs） */
export const PLACENTA_FLUID_SHARE_WEIGHT = 0.3;

/**
 * 只给胎盘供应的羊水：分摊 C = clamp(份额 × 拥挤, 0, 1.2) 只算三成，胎盘本身 P = clamp(效率 × 完整度 × 位置 × 压迫, 0.5, 1.2) 开根号，
 * 修正 = min(√1.2, (0.7 + 0.3C) × √P)。多胎分薄的份额只轻微拉低液量，胎盘自身好坏照常反映。
 * 份额直接用供养结算已给的值（不重算超载）；压迫与储备补偿由呼叫端先折进 compressed、boost（只乘一次）
 */
export function getPlacentaFluidSupply({ share = 1, crowding = 1, efficiency = 1, integrity = 1, placement = 1, compressed = 1, boost = 1 } = {}) {
  const num = (value) => (Number.isFinite(Number(value)) ? Number(value) : 1);
  const C = clamp(num(share) * num(crowding), 0, 1.2, 1);
  const P = clamp(num(efficiency) * num(integrity) * num(placement) * num(compressed) * num(boost), 0.5, 1.2, 1);
  const w = PLACENTA_FLUID_SHARE_WEIGHT;
  return Math.min(Math.sqrt(1.2), (1 - w + w * C) * Math.sqrt(P));
}

/** 液量分级（r = V/N）；N 为零时回 null */
export const FLUID_GRADES = Object.freeze([
  { max: 0.1, key: 'near_dry', label: '近乎无液', open: true },
  { max: 0.4, key: 'severe_low', label: '严重过少', open: true },
  { max: 0.7, key: 'low', label: '偏少', open: true },
  { max: 1.3, key: 'normal', label: '正常', open: false },
  { max: 1.7, key: 'high', label: '偏多', open: false },
  { max: 2.5, key: 'excess', label: '过多', open: false },
  { max: Infinity, key: 'severe_excess', label: '严重过多', open: false },
]);

export function getFluidRatio(volume, normal) {
  const n = Number(normal);
  if (!(n > 0)) return null;
  return Math.max(0, Number(volume) || 0) / n;
}

export function getFluidGrade(ratio) {
  if (ratio === null || ratio === undefined || !Number.isFinite(Number(ratio))) return null;
  const r = Math.max(0, Number(ratio));
  // 下半段为半开区间 [a, b)；正常含两端 [0.7, 1.3]；上半段为 (a, b]
  for (const grade of FLUID_GRADES) {
    if (grade.open ? r < grade.max : r <= grade.max) return grade;
  }
  return FLUID_GRADES[FLUID_GRADES.length - 1];
}

// ── 宫颈封闭度 ───────────────────────────────────────

/** 阶段率（点／小时）：孕期读有效孕时，产兆前驱起读实际时数；第二产程起归零 */
export const SEAL_STAGE_RATES = Object.freeze({
  胚前期: 0, 孕早期: 0, 孕中期: 0, 孕晚期: 0.01, 临产期: 0.06, 逾期: 0.15,
  产兆前驱: 1.2, 潜伏期: 3, 活跃期: 8, 过渡期: 15,
});
/** 读实际时数的阶段 */
export const SEAL_REAL_TIME_STAGES = Object.freeze(new Set(['产兆前驱', '潜伏期', '活跃期', '过渡期']));
/** 向下跨过的提示门槛 */
export const SEAL_THRESHOLDS = Object.freeze([60, 40, 0]);

/** 先露胎遮挡与下降：d = clamp((下降阶段 + 2) / 5, 0, 1)，无先露胎取 0 */
export function getDescentFactor(descentStage) {
  if (descentStage === null || descentStage === undefined || !Number.isFinite(Number(descentStage))) return 0;
  return clamp((Number(descentStage) + 2) / 5, 0, 1);
}

/** 每小时损耗：阶段率 × (0.5 + 1.5u²) × (1 + 0.35 max(0, b−1)) × (1 + 0.5d) */
export function getSealLossRate({ stageRate = 0, pressure = 0, drain = 1, descent = 0 } = {}) {
  const rate = Math.max(0, Number(stageRate) || 0);
  if (!rate) return 0;
  const u = clamp(pressure, 0, 1, 0);
  const b = Math.max(0, Number(drain) || 0);
  const d = clamp(descent, 0, 1, 0);
  return rate * (0.5 + 1.5 * u * u) * (1 + 0.35 * Math.max(0, b - 1)) * (1 + 0.5 * d);
}

/** 封闭度只降不升；回传新值与这段向下跨过的门槛（一次跨多槛合并） */
export function applySealLoss(seal, lossRate, hours) {
  const before = clamp(seal, 0, 100, 100);
  const after = Math.max(0, before - Math.max(0, Number(lossRate) || 0) * Math.max(0, Number(hours) || 0));
  return { seal: after, crossed: getCrossedSealThresholds(before, after) };
}

/** 从 before 降到 after 时向下跨过的门槛：60、40 为「降到低于」，0 为「降到 0」 */
export function getCrossedSealThresholds(before, after) {
  const a = Number(before);
  const b = Number(after);
  if (!(b < a)) return [];
  return SEAL_THRESHOLDS.filter((mark) => (mark === 0 ? a > 0 && b <= 0 : a >= mark && b < mark));
}

/** 跨到 mark 还要几小时（损耗率恒定时）；不会跨到回 Infinity */
export function hoursUntilSeal(seal, lossRate, mark) {
  const s = Number(seal);
  const rate = Number(lossRate);
  if (!(rate > 0) || !(s > mark)) return Infinity;
  return (s - mark) / rate;
}

/** 旧档缺封闭度：孕期 100、产兆前驱 60、第一产程 20、第二产程起 0 */
export function getDefaultCervicalSeal(stage) {
  const key = String(stage || '');
  if (key === '产兆前驱') return 60;
  if (['潜伏期', '活跃期', '过渡期', '第一产程'].includes(key)) return 20;
  if (['第二产程', '第三产程', '产后观察'].includes(key)) return 0;
  return 100;
}

// ── 破膜与外漏 ───────────────────────────────────────

/** 羊膜首次破裂：对该池一次扣 30% 作初始涌出 */
export const RUPTURE_GUSH_SHARE = 0.3;

export function getRuptureGush(volume) {
  return Math.max(0, Number(volume) || 0) * RUPTURE_GUSH_SHARE;
}

/**
 * 外漏系数 k（每实际小时）。kind：'ruptured' 已破羊膜、'cavity' 孵后宫腔液、其余（完整羊膜、封装液）为 0。
 * o 为先露胎对出口的遮挡，试算取 d。
 */
export function getLeakRate({ kind, seal = 100, pressure = 0, descent = 0 } = {}) {
  const s = clamp(seal, 0, 100, 100) / 100;
  const u = clamp(pressure, 0, 1, 0);
  const o = clamp(descent, 0, 1, 0);
  const g = (0.5 + 1.5 * u) * (1 - 0.85 * o);
  if (kind === 'ruptured') return 0.35 * g * (1 - 0.8 * s);
  if (kind === 'cavity') return 0.35 * g * Math.max(0, 1 - s / 0.6);
  return 0;
}

/** 回补速率 a（每实际小时）：孕期 = 有效孕速 / 24；进产程后 1/24 */
export function getRefillRate(speed, inLabor = false) {
  if (inLabor) return 1 / 24;
  return Math.max(0, Number(speed) || 0) / 24;
}

/**
 * 固定参数段的闭式积分：dV/dt = a(T − V) − kV。
 * 回传 { volume, leaked, refill }：期末量、本段外漏量、本段净回补（可负，表示吸收）。
 * 守恒：V + refill = volume + leaked
 */
export function integrateFluidSpan({ volume = 0, target = 0, refill = 0, leak = 0, hours = 0 } = {}) {
  const V = Math.max(0, Number(volume) || 0);
  const T = Math.max(0, Number(target) || 0);
  const a = Math.max(0, Number(refill) || 0);
  const k = Math.max(0, Number(leak) || 0);
  const h = Math.max(0, Number(hours) || 0);
  const q = a + k;
  if (!(q > 0) || !(h > 0)) return { volume: V, leaked: 0, refill: 0 };
  const E = (a * T) / q;
  const w = -Math.expm1(-q * h);
  const next = E + (V - E) * (1 - w);
  const leaked = k * (E * h + ((V - E) * w) / q);
  return { volume: Math.max(0, next), leaked: Math.max(0, leaked), refill: next - V + leaked };
}

// ── 孕肚、胎动 ───────────────────────────────────────

/** 共同外观基线 B 的单胎项：S × F(有效孕周) */
export function getBellyFluidBaseline(standard, ownDays) {
  return Math.max(0, Number(standard) || 0) * getFluidCurve('F', Math.max(0, Number(ownDays) || 0) / 7);
}

/** 孕肚液量修正：clamp(原始 + 0.8 × (ΣV − B) / 800, 0, 15) */
export function applyBellyFluid(rawBelly, totalVolume, baseline) {
  const raw = Number(rawBelly) || 0;
  return clamp(raw + (0.8 * ((Number(totalVolume) || 0) - (Number(baseline) || 0))) / FLUID_UNIT_ML, 0, 15, 0);
}

export function getFluidMotionFactors(ratio) {
  if (ratio === null || ratio === undefined || !Number.isFinite(Number(ratio))) return { activity: 1, impact: 1, turn: 1 };
  const r = Math.max(0, Number(ratio));
  return {
    activity: clamp(Math.sqrt(r), 0.25, 1.35),
    impact: clamp(1 / Math.sqrt(Math.max(r, 0.1)), 0.65, 1.8),
    turn: clamp(r ** 0.65, 0.25, 1.4),
  };
}

// ── 第三产程滞留 ─────────────────────────────────────

export const AFTERBIRTH_TYPES = Object.freeze(['placenta', 'shellFragment', 'eggMembrane', 'conversionRemnant', 'symbioticCore']);
/** 正文与手机上的称呼 */
export const AFTERBIRTH_LABELS = Object.freeze({
  placenta: '胎盘', shellFragment: '卵壳碎片', eggMembrane: '残留卵膜', conversionRemnant: '转化残体', symbioticCore: '共生核',
});
/** 队首硬滞留时，手机和事件共用同一条处置提示。 */
export function describeHardBlock(type, cause = '') {
  const label = Object.hasOwn(AFTERBIRTH_LABELS, type) ? AFTERBIRTH_LABELS[type] : '产后组织';
  return `${label}${cause ? cause + '，' : ''}无法自行排出，需手术取出。等待或用力都无效。`;
}

/** 单件排出权重 W */
export const AFTERBIRTH_WEIGHT = Object.freeze({ placenta: 1, symbioticCore: 1, conversionRemnant: 0.5, shellFragment: 0.25, eggMembrane: 0.25 });
/** 滞留级别的门槛倍数 K（0、1、2 级）；3 级不靠时间排出 */
export const AFTERBIRTH_SEVERITY_FACTOR = Object.freeze([1, 3, 8]);
/** 各组织最高级别：能嵌入宫壁的才到 3 */
export const AFTERBIRTH_MAX_SEVERITY = Object.freeze({ placenta: 3, conversionRemnant: 3, symbioticCore: 3, shellFragment: 2, eggMembrane: 2 });

/** 宫颈位置修正 L：无前置 0、边缘 0.25、部分 0.5、完全 1 */
export const PREVIA_FACTOR = Object.freeze({ none: 0, marginal: 0.25, partial: 0.5, complete: 1 });

/** 既往宫腔负担 S = min(5, 手术产 + 0.25 人工终止 + 0.05 自然流产)，回传 X = S/5 */
export function getUterineScarFactor({ surgical = 0, abortion = 0, miscarriage = 0 } = {}) {
  const s = Math.min(5, Math.max(0, Number(surgical) || 0) + 0.25 * Math.max(0, Number(abortion) || 0) + 0.05 * Math.max(0, Number(miscarriage) || 0));
  return s / 5;
}

/** 殼膜损伤 D = clamp((0.8 − 完整度) / 0.8, 0, 1) */
export function getShellDamage(integrity) {
  return clamp((0.8 - clamp(integrity, 0, 1, 1)) / 0.8, 0, 1, 0);
}

/** 孵化后经过的衰减 M = 0.5^(max(0, 天数)/14) */
export function getHatchDecay(days) {
  return 0.5 ** (Math.max(0, Number(days) || 0) / 14);
}

/**
 * 留存机率 P 与留存后的滞留机率 Q。
 * source：placenta、shellFragment、hatchMembrane（宫内孵化残膜）、birthMembrane（带膜出生残膜）、conversionRemnant、rootedCore、looseCore
 */
export function getAfterbirthOdds(source, { X = 0, L = 0, C = 0, D = 0, M = 0 } = {}) {
  switch (source) {
    case 'placenta': return { P: 1, Q: 0.01 + 0.2 * X + 0.12 * L + 0.2 * X * L + 0.02 * C, type: 'placenta' };
    case 'shellFragment': return { P: 0.35 * D * D, Q: 0.15 + 0.45 * D, type: 'shellFragment' };
    case 'hatchMembrane': return { P: M, Q: 0.05 + 0.2 * M + 0.06 * X, type: 'eggMembrane' };
    case 'birthMembrane': return { P: 0.25 * D * D, Q: 0.1 + 0.2 * D + 0.06 * X, type: 'eggMembrane' };
    case 'conversionRemnant': return { P: 0.02 + 0.2 * X + 0.12 * L, Q: 0.25 + 0.2 * X + 0.15 * L, type: 'conversionRemnant' };
    case 'rootedCore': return { P: 1, Q: 0.04 + 0.14 * X + 0.15 * L + 0.06 * C, type: 'symbioticCore' };
    case 'looseCore': return { P: 1, Q: 0, type: 'symbioticCore' };
    default: return { P: 0, Q: 0, type: null };
  }
}

/** 由 z 与 Q 定级：z ≥ Q → 0；可嵌入且 z < 0.1Q → 3；z < 0.4Q → 2；其余 1 */
export function getAfterbirthSeverity(z, Q, maxSeverity = 2) {
  const q = Math.max(0, Number(Q) || 0);
  const v = Number(z);
  if (!(v < q)) return 0;
  if (maxSeverity >= 3 && v < 0.1 * q) return 3;
  if (v < 0.4 * q) return 2;
  return 1;
}

/** 本次妊娠、来源键与用途分开的稳定乱数：只在对应事件擲一次，换楼、存读、重试不重掷 */
export function getAfterbirthRoll(pregnancySeed, sourceKey, purpose) {
  return createSeededRandom(`afterbirth|${pregnancySeed}|${sourceKey}|${purpose}`)();
}

/**
 * 判一件产后组织：回传 null（没留下）或 { id, type, severity }。
 * rolls 可直接给 { keep, grade } 方便测试；否则以 pregnancySeed 与 id 推。
 */
export function resolveAfterbirthItem({ id, source, factors = {}, pregnancySeed = '', rolls = null } = {}) {
  const odds = getAfterbirthOdds(source, factors);
  if (!odds.type) return null;
  const keep = rolls?.keep ?? getAfterbirthRoll(pregnancySeed, id, 'keep');
  if (keep >= odds.P) return null;
  const z = rolls?.grade ?? getAfterbirthRoll(pregnancySeed, id, 'grade');
  return { id: String(id), type: odds.type, severity: getAfterbirthSeverity(z, odds.Q, AFTERBIRTH_MAX_SEVERITY[odds.type] ?? 2) };
}

/** 排出顺序：severity 由低到高，同级按稳定来源键 */
export function sortAfterbirth(items) {
  return [...(Array.isArray(items) ? items : [])].sort((a, b) => (Number(a.severity) || 0) - (Number(b.severity) || 0)
    || String(a.id).localeCompare(String(b.id)));
}

/** 第三产程乏力修正 A = 1 / max(0.5, 1 − 0.1 × 乏力) */
export function getAtonyFactor(uterineAtony) {
  return 1 / Math.max(0.5, 1 - 0.1 * Math.max(0, Number(uterineAtony) || 0));
}

/** 单件门槛 H = B × W × K × A（小时）；3 级在场真实分娩时回 Infinity，离场或关闭真实分娩时按 2 级 */
export function getAfterbirthThreshold({ type, severity = 0, baseHours = 0.5, atony = 0, hardStop = true } = {}) {
  const B = Math.max(0.5, Number(baseHours) || 0);
  const W = AFTERBIRTH_WEIGHT[type] ?? 1;
  const level = Math.max(0, Math.min(3, Math.floor(Number(severity) || 0)));
  if (level >= 3 && hardStop) return Infinity;
  const K = AFTERBIRTH_SEVERITY_FACTOR[Math.min(2, level)];
  return B * W * K * getAtonyFactor(atony);
}

/**
 * 逐件排出：只推队首，完成一件就出列、余下的有效时数续算下一件。
 * 回传 { queue, progress, expelled, blocked }：剩余清单、队首当件有效时数、本段排出的项目、队首是否硬停（3 级在场）
 */
export function advanceAfterbirth(items, { progress = 0, hours = 0, baseHours = 0.5, atony = 0, hardStop = true } = {}) {
  const queue = sortAfterbirth(items);
  const expelled = [];
  let carry = Math.max(0, Number(progress) || 0);
  let left = Math.max(0, Number(hours) || 0);
  while (queue.length) {
    const head = queue[0];
    const need = getAfterbirthThreshold({ type: head.type, severity: head.severity, baseHours, atony, hardStop });
    if (!Number.isFinite(need)) return { queue, progress: carry, expelled, blocked: true };
    if (carry + left < need - 1e-9) return { queue, progress: carry + left, expelled, blocked: false };
    left -= Math.max(0, need - carry);
    carry = 0;
    expelled.push(queue.shift());
  }
  return { queue, progress: 0, expelled, blocked: false };
}
