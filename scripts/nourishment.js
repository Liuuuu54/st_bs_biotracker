// 供养器官层（1.7.0）：pregnant.nutrients[] 管「每胎由什么供养」，fetuses[] 照旧只管生命。
// 1.7.0 只建资料、迁移与画面：不动任何健康、产程数值（getOrganSupply 一律回传中性倍率 1）。
// 纯资料模组：不碰 DOM、不依赖 tools.js；状态改变时由引擎呼叫 reconcileNourishment 就地同步。
//
// 器官三种：placenta 胎盘、yolk 卵黄、amorphous 不定型组织。五种胚型是组合：
// 胎生、胎转卵生（转换前）→ placenta；卵生、卵胎生 → yolk；不定型 → amorphous。
// 位置共用三轴：{ side: -2..+2 左右, height: -3..0 宫顶到宫颈口, face: anterior/cavity/posterior }。
// 共用拆成两个正交维度：共营养看 nutrients[].embryoIds（胎儿的 nutrientId），共空间看胎儿的 sacId。

import { FIRST_TRIMESTER_END_DAYS, LABOR_STAGES, PREGNANCY_STAGE_DAYS } from './stage_config.js';
import { getActiveReproEffect } from './repro_effects.js';
import { shellFloor, getSharedShellStartDay, getShellStartDay, isShellStarted } from './egg_development.js';
import { getNormalLitterSize } from './race_config.js';
import { getFetusCell, getFetusRow, getFetusSide, hasWombSlot } from './womb_space.js';

export const ORGAN_KINDS = Object.freeze(['placenta', 'yolk', 'amorphous']);
export const ORGAN_STATES = Object.freeze(['active', 'converting', 'depleted', 'detached']);
export const ORGAN_FACES = Object.freeze(['anterior', 'cavity', 'posterior']);
/** 同卵分裂一颗受精卵最多几胎（1.7.0 由 4 开放到 5） */
export const MAX_IDENTICAL_SPLIT = 5;

/** 分裂发生时机的权重：早期分绒毛（各自一套）／中期分羊膜（共器官、各自囊）／晚期全共（共器官、共囊）；连体不做 */
const SPLIT_PHASE_WEIGHTS = Object.freeze({ early: 0.3, mid: 0.66, late: 0.04 });
const SPLIT_PHASE_ORDER = Object.freeze(['early', 'mid', 'late']);

/** 胎盘与不定型组织的著床高度分布：宫顶、宫中为主，低位约一成，宫颈口少见 */
const HEIGHT_ROLL = Object.freeze([[-3, 0.36], [-2, 0.52], [-1, 0.09], [0, 0.03]]);
/**
 * 胎盘上移：著床时偏低的大多随子宫长大往上移。照器官编号定死一个骰值，之后只看孕龄推目前高度。
 * 足月仍完全前置 ≈ 0.03（宫颈口）× 1/5（居中）× 0.8（留下来）≈ 千分之五。
 */
const PLACENTA_MIGRATION_CHANCE = Object.freeze({ low: 0.9, os: [0.2, 0.55, 0.75] });
/**
 * 促分裂、促嵌合各带一个副作用（药效期间建的器官，照强度分三档）：
 * 促分裂＝同卵分裂偏晚，共胎盘、共羊膜囊的机率提高（DRUG_SPLIT_WEIGHTS）；
 * 促嵌合＝胎盘与不定型组织着床偏低，低置、前置变多（DRUG_HEIGHT_ROLL）。
 */
const DRUG_SPLIT_WEIGHTS = Object.freeze({
  light: Object.freeze({ early: 0.2, mid: 0.7, late: 0.1 }),
  normal: Object.freeze({ early: 0.12, mid: 0.7, late: 0.18 }),
  strong: Object.freeze({ early: 0.05, mid: 0.65, late: 0.3 }),
});
const DRUG_HEIGHT_ROLL = Object.freeze({
  light: Object.freeze([[-3, 0.3], [-2, 0.5], [-1, 0.14], [0, 0.06]]),
  normal: Object.freeze([[-3, 0.24], [-2, 0.48], [-1, 0.18], [0, 0.1]]),
  strong: Object.freeze([[-3, 0.18], [-2, 0.44], [-1, 0.24], [0, 0.14]]),
});
const DRUG_STRENGTH_RANK = Object.freeze({ light: 0, normal: 1, strong: 2 });
const MIGRATION_START_DAYS = 140;
const MIGRATION_END_DAYS = 224;

const MID_TRIMESTER_DAYS = FIRST_TRIMESTER_END_DAYS;
const LATE_TRIMESTER_DAYS = FIRST_TRIMESTER_END_DAYS + PREGNANCY_STAGE_DAYS.孕中期;
/** 器官从胚前期结束起才长出来；这之前不画、不送提示 */
export const ORGAN_VISIBLE_DAYS = 36;

/** 胎儿离开母体后，器官还留在宫壁上等第三产程排出的阶段 */
const RETAINING_STAGES = new Set(['第二产程', '第三产程']);
/** 会建立器官的阶段：着床后的妊娠与产程（回归期的回归者还没变成胚胎） */
const ORGAN_STAGES = new Set(['胚前期', '孕早期', '孕中期', '孕晚期', '临产期', '逾期', '延产期', '产兆前驱', ...LABOR_STAGES]);
/** 出生时带壳：卵黄随蛋走、胎转卵生（已结壳）的器官跟着蛋一起出来，第三产程没东西 */
const SHELLED_AT_BIRTH = new Set(['卵生', '胎转卵生']);

const clamp = (value, min, max, fallback = min) => {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, num));
};
const round3 = (value) => Math.round(value * 1000) / 1000;
const isPositiveInt = (value) => Number.isInteger(value) && value > 0;

// ── 决定性乱数 ───────────────────────────────────────
// 器官在第一次同步时就定下来；同一胎用同一颗种子，楼层快照各自迁移或重算也会得到同一个位置。

function hashString(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** mulberry32：给定种子字串回传 [0, 1) 的乱数产生器 */
export function createSeededRandom(seed) {
  let a = hashString(String(seed)) || 0x9e3779b9;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function fetusSeed(fetus) {
  return [fetus?.embryoId, fetus?.fathers, fetus?.race, fetus?.weight, fetus?.tendencyAngle, fetus?.conceivedAtDays].join('|');
}

// ── 种类与座标 ───────────────────────────────────────

export function getOrganKindForEmbryoType(embryoType) {
  const type = String(embryoType || '胎生');
  if (type === '卵生' || type === '卵胎生') return 'yolk';
  if (type === '不定型') return 'amorphous';
  return 'placenta';
}

/** 卵生系：共空间是同一颗蛋壳、各胎的卵黄是器官；胎生系反过来，器官是胎盘、共空间是羊膜囊 */
function isEggFamily(kind) {
  return kind === 'yolk';
}

/** 规范化三轴座标；胎盘只能贴前／后壁，卵黄固定在腔内 */
export function normalizeOrganPosition(position, kind = 'placenta') {
  const raw = position && typeof position === 'object' ? position : {};
  const side = Math.round(clamp(raw.side, -2, 2, 0));
  const height = Math.round(clamp(raw.height, -3, 0, -2));
  let face = ORGAN_FACES.includes(raw.face) ? raw.face : (kind === 'yolk' ? 'cavity' : 'posterior');
  if (kind === 'placenta' && face === 'cavity') face = 'posterior';
  if (kind === 'yolk') face = 'cavity';
  return { side, height, face };
}

/** 前置分级：只在 height = 0 且贴着宫壁（不是腔内游离）时成立 */
export function getPreviaGrade(position) {
  if (!position || position.height !== 0 || position.face === 'cavity') return null;
  const dist = Math.abs(position.side);
  if (dist === 0) return 'complete';
  if (dist === 1) return 'partial';
  return 'marginal';
}

/** 著床时掷位置。occupied 是已有器官的位置：各自一块的多胎错开，不挤在同一处 */
export function rollOrganPosition(kind, random = Math.random, occupied = [], heightRoll = HEIGHT_ROLL) {
  if (kind === 'yolk') return null;
  const rollOnce = () => {
    let face;
    if (kind === 'amorphous') {
      const r = random();
      face = r < 1 / 3 ? 'cavity' : r < 2 / 3 ? 'posterior' : 'anterior';
    } else {
      face = random() < 0.5 ? 'anterior' : 'posterior';
    }
    const side = Math.min(2, Math.floor(random() * 5) - 2);
    const h = random();
    let acc = 0;
    let height = -2;
    for (const [value, weight] of heightRoll) {
      acc += weight;
      if (h < acc) {
        height = value;
        break;
      }
    }
    return { side, height, face };
  };
  let position = rollOnce();
  for (let tries = 0; tries < 6; tries += 1) {
    const clash = occupied.some((other) => other && other.side === position.side && other.face === position.face);
    if (!clash) break;
    position = rollOnce();
  }
  return position;
}

/** 胎盘目前的高度：存的是著床值，照孕龄推上移（照器官编号定死骰值，同一块胎盘每次算都一样） */
export function getPlacentaHeight(organ, days) {
  const initial = normalizeOrganPosition(organ?.position, 'placenta');
  if (initial.height <= -2) return initial.height;
  const roll = createSeededRandom(`migrate:${organ?.id}:${initial.side}:${initial.height}`)();
  const chance = initial.height === -1 ? PLACENTA_MIGRATION_CHANCE.low : PLACENTA_MIGRATION_CHANCE.os[Math.abs(initial.side)];
  if (roll >= chance) return initial.height;
  const progress = clamp((Number(days) - MIGRATION_START_DAYS) / (MIGRATION_END_DAYS - MIGRATION_START_DAYS), 0, 1, 0);
  if (initial.height === -1) return progress >= 1 ? -2 : -1;
  if (progress >= 1) return -2;
  if (progress >= 0.5) return -1;
  return 0;
}

// ── 存档读取 ─────────────────────────────────────────

export function getNutrients(pregnant) {
  return Array.isArray(pregnant?.nutrients) ? pregnant.nutrients : [];
}

export function getOrganById(pregnant, id) {
  return getNutrients(pregnant).find((organ) => organ.id === id) || null;
}

/** 这一胎连着的器官（照 embryoIds，nutrientId 只是捷径） */
export function getOrganOfFetus(pregnant, fetus) {
  const id = Number(fetus?.embryoId);
  const organs = getNutrients(pregnant);
  return organs.find((organ) => organ.id === fetus?.nutrientId && organ.embryoIds.includes(id))
    || organs.find((organ) => organ.embryoIds.includes(id))
    || null;
}

/** 共用胎囊／同壳的组号；独立囊、独立蛋或待着床为 0 */
export function getSacId(fetus) {
  if (fetus?.pendingImplantation) return 0;
  const sac = Number(fetus?.sacId);
  return isPositiveInt(sac) ? sac : 0;
}

/**
 * 共用层级（不存，即时推）：none 各自一套；outer 胎生系共胎盘各自羊膜囊／卵生系同壳各自卵黄；all 同器官同囊（同壳同黄）。
 * fetuses 是母体现有胎儿，用来看 sacId。
 */
export function deriveOrganShared(organ, fetuses = []) {
  const ids = Array.isArray(organ?.embryoIds) ? organ.embryoIds : [];
  const members = fetuses.filter((fetus) => ids.includes(Number(fetus?.embryoId)));
  if (isEggFamily(organ?.kind)) {
    if (ids.length >= 2) return 'all';
    const sac = getSacId(members[0]);
    return sac > 0 && fetuses.filter((fetus) => getSacId(fetus) === sac).length >= 2 ? 'outer' : 'none';
  }
  if (ids.length < 2) return 'none';
  const sacs = members.map(getSacId);
  return sacs.length >= 2 && sacs[0] > 0 && sacs.every((sac) => sac === sacs[0]) ? 'all' : 'outer';
}

/** 这一胎分到器官产出的几成；一器官一胎时为 1 */
export function getSupplyShare(fetus, organ) {
  const count = Array.isArray(organ?.embryoIds) ? organ.embryoIds.length : 1;
  if (count < 2) return 1;
  return clamp(fetus?.supplyShare, 0, 1, 1 / count);
}

// ── 供给（1.7.1）────────────────────────────────────

/** 着床位置对胎盘供给的倍率：宫顶、宫中正常（绝大多数落在这两层），低置与前置打折；宫颈口照前置分级 */
const PLACEMENT_SUPPLY = Object.freeze({ [-3]: 1, [-2]: 1, [-1]: 0.85 });
const PREVIA_SUPPLY = Object.freeze({ marginal: 0.8, partial: 0.75, complete: 0.7 });
/** 同一面宫壁相邻（左右、上下各差一格内）的胎盘每多一块打的折，与下限 */
const CROWDING_STEP = 0.05;
const CROWDING_MIN = 0.8;
/** 被相邻胎儿压住血流（compressedBy）时的折扣 */
export const COMPRESSED_SUPPLY = 0.8;
/** 整窝超过正常窝数时的下限（1/√超出倍数）：三胎约 0.58、四胎起 0.5 */
const OVERLOAD_MIN = 0.5;
/** 器官供给总倍率的下限：效率极低再叠几项也不会直接饿死 */
export const ORGAN_SUPPLY_FLOOR = 0.3;
/** 共用器官单胎份额的下限：再怎么抢，正常照料下弱胎不会被抢死（淘汰留给 1.7.2 相残） */
export function getSupplyShareFloor(count) {
  if (count < 2) return 1;
  return count === 2 ? 0.2 : 0.1;
}

/** 归一后的份额夹到下限：低于下限的拉到下限，差额由其余各胎照比例让出，总和仍为 1 */
export function applyShareFloor(shares, floor) {
  const result = shares.slice();
  for (let round = 0; round < result.length; round += 1) {
    const low = result.map((value, i) => (value < floor - 1e-9 ? i : -1)).filter((i) => i >= 0);
    if (low.length === 0) break;
    const deficit = low.reduce((sum, i) => sum + (floor - result[i]), 0);
    const rest = result.map((value, i) => (low.includes(i) ? 0 : value - floor)).reduce((sum, value) => sum + Math.max(0, value), 0);
    if (rest <= 0) return result.map(() => 1 / result.length);
    for (let i = 0; i < result.length; i += 1) {
      if (low.includes(i)) result[i] = floor;
      else result[i] -= deficit * Math.max(0, result[i] - floor) / rest;
    }
  }
  return result;
}

function isLiveOrgan(organ) {
  return organ && organ.state !== 'detached';
}

/** 着床位置倍率（用现在的高度，含胎盘上移） */
export function getPlacementSupply(organ, pregnant) {
  const position = getOrganPosition(organ, pregnant);
  if (!position) return 1;
  const previa = getPreviaGrade(position);
  if (previa) return PREVIA_SUPPLY[previa];
  return PLACEMENT_SUPPLY[position.height] ?? 1;
}

/** 胎盘拥挤度：同一面宫壁、左右与上下都在一格内的其他胎盘每块 −5% */
export function getCrowdingSupply(organ, pregnant) {
  if (organ?.kind !== 'placenta') return 1;
  const own = getOrganPosition(organ, pregnant);
  if (!own) return 1;
  const neighbors = getNutrients(pregnant).filter((other) => other !== organ && other.kind === 'placenta' && isLiveOrgan(other))
    .map((other) => getOrganPosition(other, pregnant))
    .filter((pos) => pos && pos.face === own.face && Math.abs(pos.side - own.side) <= 1 && Math.abs(pos.height - own.height) <= 1);
  return Math.max(CROWDING_MIN, 1 - CROWDING_STEP * neighbors.length);
}

/** 整窝超容量：胎数 ÷ 正常窝数 > 1 时 1/√倍数，最低 0.5 */
export function getOverloadSupply(ratio) {
  const value = Number(ratio);
  if (!Number.isFinite(value) || value <= 1) return 1;
  return Math.max(OVERLOAD_MIN, 1 / Math.sqrt(value));
}

/**
 * 供给计算统一入口（1.7.1）：器官把母亲给的那份送到胎儿手上时的倍率（直接损失，不分给别胎）。
 * - 胎盘：efficiency × integrity × 着床位置 × 拥挤度 × 整窝超容量 × 受压。
 * - 不定型：efficiency × integrity × 受压（游离、沾黏与母体活性留给 1.7.4）。
 * - 卵黄：1.7.1 仍为中性 1（卵黄存量驱动留给 1.7.2）；卵胎生卵黄耗尽改走宫壁分泌（子宫乳）。
 * 1.7.3 引擎传入 shareFactor（已含超胎和组内分食），独立调用仍可传 overloadRatio。
 */
export function getOrganSupply(profile, fetus, organ = getOrganOfFetus(profile?.pregnant, fetus), options = {}) {
  if (!organ) return { kind: null, source: 'none', factor: 1 };
  if (organ.kind === 'yolk') {
    if (organ.state === 'depleted') {
      // 子宫乳：每个结算时段先统一分配（advanceOvoviviparity），这里只读该胎的结果，不扣、不重算
      const ratio = Number(profile?.pregnant?.uterineMilk?.ratios?.[fetus?.embryoId]);
      return { kind: 'yolk', source: 'uterineMilk', factor: Number.isFinite(ratio) ? round3(Math.max(ORGAN_SUPPLY_FLOOR, Math.min(1.35, ratio))) : 1, ...(Number.isFinite(ratio) ? { ratio } : {}) };
    }
    return { kind: 'yolk', source: 'reserve', factor: 1 };
  }
  const pregnant = profile?.pregnant;
  const efficiency = clamp(organ.efficiency, 0.2, 1.2, 1);
  const integrity = clamp(organ.integrity, 0, 1, 1);
  const compressed = organ.compressedBy && !organ.embryoIds.includes(organ.compressedBy) ? COMPRESSED_SUPPLY : 1;
  const parts = organ.kind === 'placenta'
    ? {
      efficiency,
      integrity,
      placement: getPlacementSupply(organ, pregnant),
      crowding: getCrowdingSupply(organ, pregnant),
      overload: options.shareFactor ?? getOverloadSupply(options.overloadRatio),
      compressed,
    }
    : { efficiency, integrity, compressed, share: options.shareFactor ?? 1 };
  const raw = Object.values(parts).reduce((product, value) => product * value, 1);
  return { kind: organ.kind, source: 'organ', factor: round3(Math.max(ORGAN_SUPPLY_FLOOR, raw)), parts };
}

/**
 * 共用器官的份额权重（零和）：份额 × 同器官胎数，整组拿到的总量与各自一块时一样多，只是组内不均。
 * 份额先夹到下限再归一。一器官一胎为 1。
 */
export function getShareWeight(fetus, organ) {
  const ids = Array.isArray(organ?.embryoIds) ? organ.embryoIds : [];
  if (ids.length < 2 || organ.kind === 'yolk') return 1;
  return getSupplyShare(fetus, organ) * ids.length;
}

/** 卵子与精子品质的同一个乘积（初始健康扣掉随机那部分）：决定胎盘效率与卵黄存量，不决定位置 */
export function getOrganQuality(fetus) {
  const sperm = clamp(fetus?.spermQuality, 0.25, 4, 1);
  const egg = clamp(fetus?.eggQuality, 0.25, 4, 1);
  return clamp((sperm * egg) ** 0.25, 0.5, 1.6, 1);
}

/** 胎盘、不定型的供养效率（0.2～1.2，1 为一般） */
function qualityToEfficiency(quality) {
  return round3(clamp(quality, 0.2, 1.2, 1));
}

/** 建卵黄时的决定性个体波动区间（±12%，均值 1） */
export const YOLK_RESERVE_VARIATION = Object.freeze({ min: 0.88, span: 0.24 });

/** 一颗卵黄的个体波动倍率 0.88 + random × 0.24 */
export function rollYolkVariation(random = Math.random) {
  const roll = Math.min(1, Math.max(0, Number(random()) || 0));
  return YOLK_RESERVE_VARIATION.min + roll * YOLK_RESERVE_VARIATION.span;
}

/**
 * 卵黄自带的存粮（0～1）：品质 1 约四分之三（0.78），好卵撑到接近满；
 * variation 为建器官时的个体波动（省略或 1 即无波动基准），乘完再夹 0.2～1
 */
export function qualityToReserve(quality, variation = 1) {
  const factor = Number(variation) > 0 ? Number(variation) : 1;
  return round3(clamp(quality * 0.78 * factor, 0.2, 1, 0.78));
}

// ── 遞迴分裂樹（模型 2）─────────────────────────────

/**
 * 同卵怎么分（注册与调试注入可指定，省略照机率）：
 * separate＝各自一块胎盘、各自羊膜囊（卵生系各自一颗蛋）＝早期分裂；
 * placenta＝共用胎盘、各自羊膜囊（卵生系同一颗蛋、各自一颗卵黄）＝中期分裂；
 * sac＝共用胎盘也同一个羊膜囊（卵生系同一颗蛋、共吃一颗卵黄）＝晚期分裂。
 */
const IDENTICAL_SPLIT_ALIASES = Object.freeze({
  early: 'early', separate: 'early', 各自: 'early', 各自胎盘: 'early',
  mid: 'mid', placenta: 'mid', 共胎盘: 'mid', 共用胎盘: 'mid',
  late: 'late', sac: 'late', 同羊膜囊: 'late', 同囊: 'late',
});
export const IDENTICAL_SPLIT_MODES = Object.freeze(['separate', 'placenta', 'sac']);

/** 回传分裂时机 early／mid／late；认不得回传 null（照机率） */
export function normalizeIdenticalSplit(value) {
  return IDENTICAL_SPLIT_ALIASES[String(value ?? '').trim().toLowerCase()] || null;
}

/**
 * 药效期间建器官时的偏移：回传 { split, implant }（促分裂、促嵌合各自的强度，没吃的那项省略）；都没吃回传 null。
 * 不看时钟：过期的药效在每次推进时间时已经清掉（tools.js），这里看得到的就是还在生效的。
 */
export function getOrganDrugBias(profile) {
  return mergeDrugBias({
    split: getActiveReproEffect(profile, 'twinning')?.strength,
    implant: getActiveReproEffect(profile, 'chimera')?.strength,
  });
}

const strongerOf = (...strengths) => strengths.filter((value) => value in DRUG_STRENGTH_RANK)
  .sort((a, b) => DRUG_STRENGTH_RANK[b] - DRUG_STRENGTH_RANK[a])[0];

/** 几份偏移逐项取较强的一档；都没有回传 null */
function mergeDrugBias(...biases) {
  const split = strongerOf(...biases.map((bias) => bias?.split));
  const implant = strongerOf(...biases.map((bias) => bias?.implant));
  if (!split && !implant) return null;
  return { ...(split ? { split } : {}), ...(implant ? { implant } : {}) };
}

/** 偏移换成建器官用的表；没有的那项回传 undefined（照平常） */
function resolveDrugBias(bias) {
  return { splitWeights: DRUG_SPLIT_WEIGHTS[bias?.split], heightRoll: DRUG_HEIGHT_ROLL[bias?.implant] };
}

function rollSplitPhase(parentPhase, random, weights = SPLIT_PHASE_WEIGHTS) {
  const start = parentPhase ? SPLIT_PHASE_ORDER.indexOf(parentPhase) : 0;
  const allowed = SPLIT_PHASE_ORDER.slice(Math.max(0, start));
  const total = allowed.reduce((sum, phase) => sum + weights[phase], 0);
  let r = random() * total;
  for (const phase of allowed) {
    r -= weights[phase];
    if (r < 0) return phase;
  }
  return allowed[allowed.length - 1];
}

/**
 * 同一颗受精卵分裂成 count 胎：每次分裂照时机掷一次（只往后不倒退），回传每胎的
 * unit（胎生系的胎盘／卵生系的蛋壳）与 inner（胎生系的羊膜囊／卵生系的卵黃）分组编号。
 * 早期：两支各自新 unit 与新 inner；中期：同 unit、各自 inner；晚期：同 unit 同 inner。
 */
export function buildSplitTree(count, random = Math.random, forcedPhase = null, weights = SPLIT_PHASE_WEIGHTS) {
  const n = Math.max(1, Math.floor(Number(count) || 1));
  const units = new Array(n).fill(0);
  const inners = new Array(n).fill(0);
  const phases = [];
  let nextUnit = 1;
  let nextInner = 1;
  const visit = (leaves, unit, inner, parentPhase) => {
    if (leaves.length === 1) {
      units[leaves[0]] = unit;
      inners[leaves[0]] = inner;
      return;
    }
    // 指定了怎么分时每次分裂都照它（不再掷），其余照机率且只往后不倒退
    const phase = SPLIT_PHASE_ORDER.includes(forcedPhase) ? forcedPhase : rollSplitPhase(parentPhase, random, weights);
    phases.push(phase);
    const cut = 1 + Math.floor(random() * (leaves.length - 1));
    const branches = [leaves.slice(0, cut), leaves.slice(cut)];
    for (const branch of branches) {
      if (phase === 'early') {
        const ownUnit = nextUnit;
        nextUnit += 1;
        const ownInner = nextInner;
        nextInner += 1;
        visit(branch, ownUnit, ownInner, phase);
      } else if (phase === 'mid') {
        const ownInner = nextInner;
        nextInner += 1;
        visit(branch, unit, ownInner, phase);
      } else {
        visit(branch, unit, inner, phase);
      }
    }
  };
  const rootUnit = nextUnit;
  nextUnit += 1;
  const rootInner = nextInner;
  nextInner += 1;
  visit([...Array(n).keys()], rootUnit, rootInner, null);
  return { units, inners, phases };
}

// ── 建立器官 ─────────────────────────────────────────

function nextOrganId(organs) {
  return organs.reduce((max, organ) => Math.max(max, Number(organ?.id) || 0), 0) + 1;
}

function occupiedPositions(organs) {
  return organs.filter((organ) => organ.position).map((organ) => organ.position);
}

function buildOrgan(organs, kind, members, random, bias = null) {
  const quality = members.reduce((sum, fetus) => sum + getOrganQuality(fetus), 0) / Math.max(1, members.length);
  const organ = {
    id: nextOrganId(organs),
    kind,
    embryoIds: members.map((fetus) => fetus.embryoId),
    state: 'active',
    integrity: 1,
  };
  if (kind === 'yolk') {
    // 同殼多黄先后耗尽、强弱分化与偶发带膜出生靠这一份个体波动；种子沿用建器官的决定性乱数
    organ.reserve = members.every(f => f.embryoType === '卵生') ? 0 : qualityToReserve(quality, rollYolkVariation(random));
  } else {
    organ.position = rollOrganPosition(kind, random, occupiedPositions(organs), bias?.heightRoll || HEIGHT_ROLL);
    organ.efficiency = qualityToEfficiency(quality);
  }
  organs.push(organ);
  for (const fetus of members) fetus.nutrientId = organ.id;
  return organ;
}

/**
 * 同卵组：照分裂树建器官与 sacId；回传建了几个器官。
 * 组内已经有人带着共用的 sacId（调试工具或手动编辑明确指定的胎囊）时，胎囊照旧、只用分裂树分器官。
 */
function buildIdenticalGroupOrgans(organs, kind, members, random, forcedPhase = null, bias = null) {
  const tree = buildSplitTree(members.length, random, forcedPhase, bias?.splitWeights || SPLIT_PHASE_WEIGHTS);
  const organKeys = isEggFamily(kind) ? tree.inners : tree.units;
  const sacKeys = isEggFamily(kind) ? tree.units : tree.inners;
  const byOrgan = new Map();
  members.forEach((fetus, i) => {
    const key = organKeys[i];
    if (!byOrgan.has(key)) byOrgan.set(key, []);
    byOrgan.get(key).push(fetus);
  });
  for (const group of byOrgan.values()) buildOrgan(organs, kind, group, random, bias);
  if (members.some((fetus) => getSacId(fetus) > 0)) return byOrgan.size;
  const bySac = new Map();
  members.forEach((fetus, i) => {
    const key = sacKeys[i];
    if (!bySac.has(key)) bySac.set(key, []);
    bySac.get(key).push(fetus);
  });
  for (const group of bySac.values()) {
    if (group.length >= 2) {
      const sacId = Math.min(...group.map((fetus) => fetus.embryoId));
      for (const fetus of group) fetus.sacId = sacId;
    } else {
      delete group[0].sacId;
    }
  }
  return byOrgan.size;
}

// ── 异卵双黄蛋（1.7.2，2026-12-13 定）─────────────────
// 只在 reconcileNourishment 为新着床、刚建好独立卵黄的单蛋判一次：同胚型（一般卵生或卵胎生）、同期受孕
// （|ΔconceivedAtDays| ≤ 1）、没被同卵分裂树并进 sacId 的独立单蛋。决定性种子洗牌后两两配对，每殼上限 2 胎；
// 命中只给共用 sacId（min(embryoId)），各自保留独立卵黄与存量（outer），绝不产生异卵同黄。
export const DOUBLE_YOLK_BASE_MIN = 0.04;
export const DOUBLE_YOLK_BASE_MAX = 0.12;
export const DOUBLE_YOLK_CAP = 0.35;
export const DOUBLE_YOLK_CHIMERA_FACTOR = Object.freeze({ light: 1.5, normal: 2, strong: 3 });
const DOUBLE_YOLK_TYPES = new Set(['卵生', '卵胎生']);

/** 一对异卵单蛋并殼的机率：clamp(0.04 × √正常窝数, 0.04, 0.12) × 促嵌合倍率，封顶 0.35 */
export function getDoubleYolkChance(normalLitterSize, chimeraStrength = null) {
  const base = clamp(DOUBLE_YOLK_BASE_MIN * Math.sqrt(Math.max(0, Number(normalLitterSize) || 1)), DOUBLE_YOLK_BASE_MIN, DOUBLE_YOLK_BASE_MAX, DOUBLE_YOLK_BASE_MIN);
  return Math.min(DOUBLE_YOLK_CAP, base * (DOUBLE_YOLK_CHIMERA_FACTOR[chimeraStrength] || 1));
}

function pairDizygoticDoubleYolks(profile, singles, currentBias, options = {}) {
  const candidates = singles.filter((fetus) => DOUBLE_YOLK_TYPES.has(String(fetus?.embryoType || ''))
    && getSacId(fetus) === 0 && Number(fetus.nutrientId) > 0);
  if (candidates.length < 2) return;
  const normal = Number.isFinite(Number(options.normalLitterSize))
    ? Number(options.normalLitterSize)
    : getNormalLitterSize(profile?.base?.race, profile?.base?.bloodline);
  const byType = new Map();
  for (const fetus of candidates) {
    const type = String(fetus.embryoType);
    if (!byType.has(type)) byType.set(type, []);
    byType.get(type).push(fetus);
  }
  for (const group of byType.values()) {
    const sorted = [...group].sort((a, b) => a.embryoId - b.embryoId);
    const random = options.random || createSeededRandom(`double-yolk:${sorted.map(fetusSeed).join('/')}`);
    for (let i = sorted.length - 1; i > 0; i -= 1) {
      const j = Math.floor(random() * (i + 1));
      [sorted[i], sorted[j]] = [sorted[j], sorted[i]];
    }
    const used = new Set();
    for (let i = 0; i < sorted.length; i += 1) {
      const a = sorted[i];
      if (used.has(a)) continue;
      const b = sorted.slice(i + 1).find((other) => !used.has(other)
        && Math.abs(clamp(other.conceivedAtDays, 0, 99999, 0) - clamp(a.conceivedAtDays, 0, 99999, 0)) <= 1);
      if (!b) continue;
      used.add(a);
      used.add(b);
      const chimera = strongerOf(currentBias?.implant, a.drugBias?.implant, b.drugBias?.implant);
      if (random() >= getDoubleYolkChance(normal, chimera)) continue;
      const sacId = Math.min(a.embryoId, b.embryoId);
      a.sacId = sacId;
      b.sacId = sacId;
    }
  }
}

/**
 * 卵胎生整殼宫内破殼（自然耗尽或提前破膜）：所有相关卵黄归零标 depleted、胎膜耐久归零（不算母亲破水），
 * 再清掉这组的 sacId 原排原格解绑。回传破殼的成员（记 sharedShell 记忆由引擎在呼叫前处理）。
 */
export function hatchYolkShell(pregnant, members) {
  const ids = new Set(members.map((fetus) => Number(fetus?.embryoId)));
  for (const organ of getNutrients(pregnant)) {
    if (organ.kind !== 'yolk' || !organ.embryoIds.some((id) => ids.has(id))) continue;
    organ.state = 'depleted';
    organ.reserve = 0;
    delete organ.compressedBy;
    delete organ.compressedUntil;
  }
  for (const fetus of members) {
    fetus.amnionDurability = 0;
    delete fetus.sacId;
  }
  return members;
}

/** 有母体胎囊、要接器官的胎儿：已着床、没被包在宿主胎儿体内 */
function isOrganEligible(fetus, fetuses) {
  if (!fetus || typeof fetus !== 'object' || fetus.pendingImplantation) return false;
  const host = Number(fetus.nestedInEmbryoId);
  if (isPositiveInt(host) && !fetus.nestedReleased && fetuses.some((other) => other?.embryoId === host)) return false;
  return isPositiveInt(Number(fetus.embryoId));
}

function sanitizeOrgan(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const id = Number(raw.id);
  if (!isPositiveInt(id) || !ORGAN_KINDS.includes(raw.kind)) return null;
  const organ = {
    ...raw,
    id,
    embryoIds: [...new Set((Array.isArray(raw.embryoIds) ? raw.embryoIds : []).map(Number).filter(isPositiveInt))],
    state: ORGAN_STATES.includes(raw.state) ? raw.state : 'active',
    integrity: raw.kind === 'placenta' ? round3(clamp(raw.integrity, 0, 1, 1)) : clamp(raw.integrity, 0, 1, 1),
  };
  if (organ.kind === 'yolk') {
    delete organ.position;
    delete organ.efficiency;
    // 卵黄存量保留累计精度（1.7.2）：逐时、逐日、读档都不再四舍五入到三位小数
    organ.reserve = clamp(raw.reserve, 0, 1, 0.78);
    if (organ.reserve < 1e-10) organ.reserve = 0;
  } else {
    delete organ.reserve;
    organ.position = normalizeOrganPosition(raw.position, organ.kind);
    // 合流的加权效率必须保留精度，读档或工具收尾时舍入会改变全窝分娩讯号。
    const efficiency = clamp(raw.efficiency, 0.2, 1.2, 1);
    organ.efficiency = organ.kind === 'amorphous' ? efficiency : round3(efficiency);
  }
  if (!isPositiveInt(Number(raw.compressedBy)) || organ.embryoIds.includes(Number(raw.compressedBy))) {
    delete organ.compressedBy;
    delete organ.compressedUntil;
  } else organ.compressedBy = Number(raw.compressedBy);
  return organ;
}

/** 同 sacId 的成员在阵列（左右顺序）中相邻：就地收拢到该组第一个成员的位置 */
export function gatherSacMembers(fetuses) {
  const seen = new Set();
  const ordered = [];
  for (const fetus of fetuses) {
    const sac = getSacId(fetus);
    if (sac === 0) {
      ordered.push(fetus);
    } else if (!seen.has(sac)) {
      seen.add(sac);
      ordered.push(...fetuses.filter((other) => getSacId(other) === sac));
    }
  }
  fetuses.splice(0, fetuses.length, ...ordered);
}

/**
 * 同步供养器官（就地修改，可重复呼叫）：
 * 1. 清掉坏资料；器官只留现存胎儿；空掉的器官在产程中（胎儿已生、等第三产程）保留，其余移除。
 * 2. 没接器官的胎儿照胚型建：同卵组照分裂树，其余各自一套；位置照决定性种子掷。
 * 3. sacId 只留两胎以上同组的，成员收拢相邻；共用器官的 supplyShare 补齐并归一，单胎省略。
 * 4. weightAtConception 缺值时补目前胎重。
 * options.random 只给测试指定；省略时每胎（或每组同卵）各用自己的决定性种子。
 */
export function reconcileNourishment(profile, options = {}) {
  const pregnant = profile?.pregnant;
  if (!pregnant || typeof pregnant !== 'object') return false;
  const stage = String(profile?.base?.stage || options.stage || '');
  const fetuses = Array.isArray(pregnant.fetuses) ? pregnant.fetuses : [];

  for (const fetus of fetuses) {
    if (fetus && typeof fetus === 'object' && !(Number(fetus.weightAtConception) > 0)) {
      fetus.weightAtConception = round3(clamp(fetus.weight, 0.33, 3, 1));
    }
  }

  if (fetuses.length === 0 && !RETAINING_STAGES.has(stage)) {
    clearNourishment(pregnant);
    return false;
  }

  // 药效在受孕、嵌合时就该算数，但器官到着床才建（促嵌合只有 3 天，常常撑不到）：
  // 还在等着床的胚胎遇到药效就逐项记下最强的一档（drugBias），着床建器官时照它，建完清掉
  const currentBias = options.drugBias === undefined ? getOrganDrugBias(profile) : options.drugBias;
  if (currentBias) {
    for (const fetus of fetuses) {
      if (fetus?.pendingImplantation) fetus.drugBias = mergeDrugBias(fetus.drugBias, currentBias);
    }
  }

  const gestating = ORGAN_STAGES.has(stage);
  const eligible = gestating ? fetuses.filter((fetus) => isOrganEligible(fetus, fetuses)) : [];
  const eligibleIds = new Set(eligible.map((fetus) => fetus.embryoId));
  const claimed = new Set();
  const organs = [];
  for (const raw of getNutrients(pregnant)) {
    const organ = sanitizeOrgan(raw);
    if (!organ || organs.some((other) => other.id === organ.id)) continue;
    organ.embryoIds = organ.embryoIds.filter((id) => eligibleIds.has(id) && !claimed.has(id));
    for (const id of organ.embryoIds) claimed.add(id);
    if (organ.embryoIds.length === 0 && !(RETAINING_STAGES.has(stage) && organ.kind !== 'yolk')) continue;
    if (organ.compressedBy && !eligibleIds.has(organ.compressedBy)) {
      delete organ.compressedBy;
      delete organ.compressedUntil;
    }
    organs.push(organ);
  }
  for (const fetus of eligible) {
    const organ = organs.find((item) => item.embryoIds.includes(fetus.embryoId));
    if (organ) fetus.nutrientId = organ.id;
  }

  // 没接器官的胎儿：同卵组（组内全员都还没接）照分裂树，其余各自一套；吃着促分裂／促嵌合时偏共用、偏低
  const biasFor = (members) => resolveDrugBias(mergeDrugBias(currentBias, ...members.map((fetus) => fetus.drugBias)));
  const orphans = eligible.filter((fetus) => !claimed.has(fetus.embryoId));
  const groups = new Map();
  const singles = [];
  const initialKind = f => f.embryoType === '胎转卵生' && f.shellFate === 'egg'
    ? 'yolk' : getOrganKindForEmbryoType(f.embryoType);
  for (const fetus of orphans) {
    const group = Number(fetus.identicalGroup);
    const kind = initialKind(fetus);
    if (isPositiveInt(group)) {
      const key = `${group}:${kind}`;
      if (!groups.has(key)) groups.set(key, { kind, members: [] });
      groups.get(key).members.push(fetus);
    } else {
      singles.push(fetus);
    }
  }
  for (const { kind, members } of groups.values()) {
    if (members.length < 2) {
      singles.push(...members);
      continue;
    }
    const random = options.random || createSeededRandom(`split:${members.map(fetusSeed).join('/')}`);
    const forced = members.map((fetus) => normalizeIdenticalSplit(fetus.identicalSplit)).find(Boolean) || null;
    buildIdenticalGroupOrgans(organs, kind, members, random, forced, biasFor(members));
  }
  for (const fetus of singles) {
    const random = options.random || createSeededRandom(`organ:${fetusSeed(fetus)}`);
    buildOrgan(organs, initialKind(fetus), [fetus], random, biasFor([fetus]));
  }
  pairDizygoticDoubleYolks(profile, singles, currentBias, options);

  // 怎么分只在建器官那一刻用：接上器官后就清掉
  for (const fetus of eligible) {
    if (!fetus.nutrientId) continue;
    delete fetus.identicalSplit;
    delete fetus.drugBias;
  }

  // 1.7.3 转换只由有效时间结算提交。重建引用、读档与画面查询不再按孕龄强制转壳。
  for (const f of eligible) {
    if (f.embryoType !== '胎转卵生') continue;
    const organ = organs.find(o => o.id === f.nutrientId);
    if (organ?.kind === 'yolk') {
      f.shellFate = 'egg';
      delete f.shellReserve;
    }
  }

  for (const fetus of fetuses) {
    if (!eligibleIds.has(fetus?.embryoId)) {
      delete fetus.nutrientId;
      delete fetus.supplyShare;
    }
  }

  // sacId：只留两胎以上的组；成员收拢相邻（异卵不可插进同囊／同壳中间）
  const sacCounts = new Map();
  for (const fetus of eligible) {
    const sac = getSacId(fetus);
    if (sac) sacCounts.set(sac, (sacCounts.get(sac) || 0) + 1);
  }
  for (const fetus of fetuses) {
    if (fetus?.sacId === undefined) continue;
    if (!eligibleIds.has(fetus.embryoId) || (sacCounts.get(getSacId(fetus)) || 0) < 2) delete fetus.sacId;
  }
  gatherSacMembers(fetuses);

  // supplyShare：共用器官补齐并归一；一器官一胎省略
  for (const organ of organs) {
    const members = organ.embryoIds.map((id) => eligible.find((fetus) => fetus.embryoId === id)).filter(Boolean);
    if (members.length < 2) {
      for (const fetus of members) delete fetus.supplyShare;
      continue;
    }
    const raw = members.map((fetus) => {
      const value = Number(fetus.supplyShare);
      return Number.isFinite(value) && value > 0 && value < 1 ? value : 1 / members.length;
    });
    const total = raw.reduce((sum, value) => sum + value, 0);
    const shares = applyShareFloor(raw.map((value) => value / total), getSupplyShareFloor(members.length));
    members.forEach((fetus, i) => {
      fetus.supplyShare = round3(shares[i]);
    });
  }

  syncShellIntegrity(organs, eligible, pregnant.effectivePregnantDays);

  if (organs.length > 0) pregnant.nutrients = organs;
  else delete pregnant.nutrients;
  return true;
}

/**
 * 卵生系的蛋壳记在卵黄器官的 integrity 上（羊膜 amnionDurability 是蛋外面那层膜，破了蛋壳还在）。
 * 同一颗蛋（同 sacId）里各自一颗卵黄时有好几笔卵黄器官，蛋壳却只有一个：以最破的为准同步。
 */
function syncShellIntegrity(organs, fetuses, day) {
  const shells = new Map();
  for (const organ of organs) {
    if (organ.kind !== 'yolk') continue;
    const member = fetuses.find((fetus) => organ.embryoIds.includes(fetus?.embryoId));
    if (organ.state === 'active' && SHELLED_AT_BIRTH.has(member?.embryoType)) {
      // 旧档仅对仍在发育的晚期蛋补为危壳，已孵出的不重建。
      const floor = shellFloor(day - (Number(member.conceivedAtDays) || 0));
      if (organ.integrity < floor) organ.integrity = floor;
    }
    const sac = getSacId(member);
    if (!sac) continue;
    if (!shells.has(sac)) shells.set(sac, []);
    shells.get(sac).push(organ);
  }
  for (const group of shells.values()) {
    if (group.length < 2) continue;
    const worst = Math.min(...group.map((organ) => clamp(organ.integrity, 0, 1, 1)));
    for (const organ of group) organ.integrity = worst;
  }
}

/** 卵胎生已在宫内孵出（卵黄耗尽、破壳、胎膜也破了）：没有胎囊，产程不磨、不算母亲破水、不挡延产 */
export function isHatchedInUtero(pregnant, fetus) {
  if (fetus?.embryoType !== '卵胎生' && !SHELLED_AT_BIRTH.has(fetus?.embryoType)) return false;
  const organ = getOrganOfFetus(pregnant, fetus);
  return organ?.kind === 'yolk' && organ.state === 'depleted';
}

/** 这一胎所在那颗蛋的蛋壳（同 sacId 的全部卵黄器官；独立一蛋就是自己的卵黄）。不是蛋（胎盘、不定型、已破壳）回传 [] */
export function getShellOrgans(pregnant, fetus) {
  const organ = getOrganOfFetus(pregnant, fetus);
  if (!organ || organ.kind !== 'yolk' || organ.state === 'depleted') return [];
  const sac = getSacId(fetus);
  if (!sac) return [organ];
  const fetuses = Array.isArray(pregnant?.fetuses) ? pregnant.fetuses : [];
  const ids = new Set(fetuses.filter((other) => getSacId(other) === sac).map((other) => other.embryoId));
  return getNutrients(pregnant).filter((item) => item.kind === 'yolk' && item.state !== 'depleted' && item.embryoIds.some((id) => ids.has(id)));
}

/** 妊娠结束：器官与胎儿身上的器官栏位一起清掉 */
export function clearNourishment(pregnant) {
  if (!pregnant || typeof pregnant !== 'object') return;
  delete pregnant.nutrients;
  for (const fetus of Array.isArray(pregnant.fetuses) ? pregnant.fetuses : []) {
    delete fetus.nutrientId;
    delete fetus.sacId;
    delete fetus.supplyShare;
  }
}

/**
 * 娩出这些胎儿：卵黄与带壳出生的器官跟着走（全员出来就移除），
 * 胎盘与不定型组织留在宫壁上，等第三产程排出。
 */
export function releaseDeliveredFetuses(pregnant, born = []) {
  const organs = getNutrients(pregnant);
  if (organs.length === 0) return;
  const kept = [];
  for (const organ of organs) {
    const leaving = born.filter((fetus) => organ.embryoIds.includes(Number(fetus?.embryoId)));
    if (leaving.length === 0) {
      kept.push(organ);
      continue;
    }
    organ.embryoIds = organ.embryoIds.filter((id) => !leaving.some((fetus) => fetus.embryoId === id));
    // 胎转卵未离壁或已锁定生胎，胎盘仍须进入第三产程。
    if (organ.embryoIds.length > 0 || organ.kind !== 'yolk') kept.push(organ);
  }
  for (const fetus of born) {
    delete fetus.nutrientId;
    delete fetus.supplyShare;
  }
  if (kept.length > 0) pregnant.nutrients = kept;
  else delete pregnant.nutrients;
}

/**
 * 分娩单位（§5.2）：带壳出生（卵生、胎转卵生）且同 sacId 的是同一颗蛋，整组一起下降、一起产出；
 * 其余（含胎生同羊膜囊）逐胎娩出。回传阵列顺序的成员，至少有这一胎自己。
 */
export function getDeliveryUnit(fetuses, fetus, pregnant = null) {
  const sac = getSacId(fetus);
  // 1.7.2：卵胎生未孵出（还带着共用 sacId）的同殼薄膜卵也是一整颗，一次入盆、一次娩出；孵出时 sacId 已清掉
  const shelled = (other) => {
    if (other?.embryoType === '胎转卵生' && pregnant) {
      return getOrganOfFetus(pregnant, other)?.kind === 'yolk';
    }
    return SHELLED_AT_BIRTH.has(other?.embryoType) || other?.embryoType === '卵胎生';
  };
  if (!sac || !shelled(fetus)) return [fetus];
  return (Array.isArray(fetuses) ? fetuses : []).filter((other) => other === fetus
    || (!other?.pendingImplantation && shelled(other) && getSacId(other) === sac));
}

/** 第三产程要排的器官：已经没有胎儿连着、还留在宫壁上的胎盘与不定型组织（照实体数，不照胎数） */
export function getThirdStageOrgans(pregnant) {
  return getNutrients(pregnant).filter((organ) => organ.kind !== 'yolk' && organ.embryoIds.length === 0 && organ.state !== 'delivered');
}

// ── 画面与提示用的推导 ───────────────────────────────

function ownAgeOf(pregnant, fetus) {
  return Math.max(0, clamp(pregnant?.effectivePregnantDays, 0, 99999, 0) - clamp(fetus?.conceivedAtDays, 0, 99999, 0));
}

export function isShellFormed(fetus, ownAge) {
  if (fetus?.embryoType !== '胎转卵生') return false;
  if (fetus.shellFate || fetus.nutrientId) return fetus.shellFate === 'egg';
  return ownAge >= LATE_TRIMESTER_DAYS; // 无器官连结的旧版预览
}

/** 器官目前的位置：胎盘照孕龄推上移；不定型存的就是目前位置；卵黄跟所属胎儿走（不存） */
export function getOrganPosition(organ, pregnant) {
  if (!organ) return null;
  if (organ.kind === 'yolk') {
    const fetuses = Array.isArray(pregnant?.fetuses) ? pregnant.fetuses : [];
    const member = fetuses.find((fetus) => organ.embryoIds.includes(fetus?.embryoId));
    if (!member) return null;
    if (hasWombSlot(member)) {
      // 1.7.2：卵黄跟所属胎儿的三维格位走（排号另记 row，器官本身不存排号）
      const height = Math.round(clamp(member.descentStage, -3, 0, -2));
      return { side: getFetusSide(member), height, face: 'cavity', row: getFetusRow(member), cell: getFetusCell(member) };
    }
    const visible = fetuses.filter((fetus) => !fetus?.pendingImplantation);
    const n = visible.length;
    const index = Math.max(0, visible.indexOf(member));
    const columns = n <= 1 ? [0] : n === 2 ? [-1, 1] : n === 3 ? [-1, 0, 1] : n === 4 ? [-2, -1, 1, 2] : [-2, -1, 0, 1, 2];
    const height = Math.round(clamp(member.descentStage, -3, 0, -2));
    if (index < columns.length) return { side: columns[index], height, face: 'cavity' };
    // 第 6 胎起堆在前排后面（金字塔）：左右取盖住的前排栏位中间（可能是半格），row 是往后第几排
    const slot = getBehindPyramidSlot(index - columns.length, columns.length);
    const side = slot.columns.reduce((sum, column) => sum + columns[column], 0) / slot.columns.length;
    return { side, height, face: 'cavity', row: slot.row };
  }
  const position = normalizeOrganPosition(organ.position, organ.kind);
  if (organ.kind === 'placenta') return { ...position, height: getPlacentaHeight(organ, pregnant?.effectivePregnantDays) };
  return position;
}

/**
 * 子宫图只画得下前排 front 胎（5）。第 front+1 胎起像金字塔堆在前排后面：
 * 第 1 排后面 front−1 格落在前排两两之间的缝隙、再后面 front−2 格……直到 1 格；一座金字塔堆满后再往背侧叠下一座。
 * 每一排都从中间往两边堆（先左后右交替），不会先塞到最左边。
 * behindIndex 是排在后面的第几胎（0 起）。回传 { row: 往后第几排（1 起）, columns: 盖住的前排栏位 }，
 * 位置取这几栏的平均（第 1 排在两栏中间、第 2 排在三栏中间……）。
 */
export function getBehindPyramidSlot(behindIndex, front = 5) {
  const columns = Math.max(1, Math.floor(front));
  const perPyramid = (columns * (columns - 1)) / 2;
  if (perPyramid === 0) return { row: 1 + Math.max(0, Math.floor(behindIndex)), columns: [0] };
  let rest = Math.max(0, Math.floor(behindIndex));
  const layer = Math.floor(rest / perPyramid);
  rest %= perPyramid;
  let row = 1;
  while (rest >= columns - row) { rest -= columns - row; row += 1; }
  // 这一排的格子照离中线的远近排：中间的先、同距离先左后右
  const count = columns - row;
  const middle = (count - 1) / 2;
  const order = Array.from({ length: count }, (_, k) => k).sort((a, b) => Math.abs(a - middle) - Math.abs(b - middle) || a - b);
  const start = order[rest];
  return { row: row + layer * (columns - 1), columns: Array.from({ length: row + 1 }, (_, k) => start + k) };
}

/**
 * 堵住宫颈口的器官：完全前置的胎盘，或沾粘在宫颈口正中的不定型组织（腔内游离的会让开、已脱落的不算）。
 * 有它在，谁都过不了入口，只能手术产（1.7.0 起两种分娩模式都挡；出血等后果在 1.7.1）。
 */
export function getCervixBlockingOrgan(pregnant) {
  return getNutrients(pregnant).find((organ) => organ.kind !== 'yolk' && organ.state !== 'detached'
    && getPreviaGrade(getOrganPosition(organ, pregnant)) === 'complete') || null;
}

/** 前壁胎盘像垫子隔在胎儿与肚皮之间：胎动感知门槛的倍率（约晚一到两周才感觉得到） */
export const ANTERIOR_CUSHION_FEEL_FACTOR = 1.3;

/**
 * 这块器官是不是垫在前壁：胎盘、或沾粘在前壁的不定型组织（剥离成腔内游离就不算）；
 * 卵黄永远在腔内，已脱落、已耗尽的也不算
 */
export function isAnteriorCushion(organ, pregnant) {
  if (!organ || organ.kind === 'yolk' || organ.state === 'detached' || organ.state === 'depleted') return false;
  return getOrganPosition(organ, pregnant)?.face === 'anterior';
}

const SIDE_TEXT = Object.freeze({ '-2': '左缘', '-1': '偏左', 0: '居中', 1: '偏右', 2: '右缘' });
const FACE_TEXT = Object.freeze({ anterior: '前壁', posterior: '后壁', cavity: '腔内' });
const PREVIA_TEXT = Object.freeze({ complete: '完全前置，不能顺产', partial: '部分前置', marginal: '边缘前置' });
/** 主线只要会影响描写的后果；这些片语都由本档产生，主线照这张表挑出来改写成白话 */
const MAINLINE_PHRASES = Object.freeze([
  ['胎动较闷', '胎动较闷'],
  ['，低置', '胎盘低置'],
  ['完全前置，不能顺产', '胎盘完全前置，不能顺产'],
  ['部分前置', '胎盘部分前置'],
  ['边缘前置', '胎盘边缘前置'],
  ['堵住宫颈口，不能顺产', '共生核堵住宫颈口，不能顺产'],
  ['分得少', '供养分得少'],
  ['被第', '供养被别的胎儿压住'],
  ['卵黄已耗尽', '卵黄已耗尽'],
]);

function describeShareTier(fetus, organ) {
  const n = organ.embryoIds.length;
  const share = getSupplyShare(fetus, organ);
  if (share >= (1 / n) * 1.15) return '分得多';
  if (share <= (1 / n) * 0.85) return '分得少';
  return '差不多';
}

function joinOrders(orders) {
  return orders.join('、');
}

/** 位置那一段：宫顶、前／后壁＋左右，偏低加「低置」，宫颈口写前置分级 */
function describePlacentaSpot(position) {
  const previa = getPreviaGrade(position);
  if (previa) return `${FACE_TEXT[position.face]}${position.side === 0 ? '' : SIDE_TEXT[position.side]}，${PREVIA_TEXT[previa]}`;
  if (position.height === -3) return `宫顶${SIDE_TEXT[position.side]}`;
  const spot = `${FACE_TEXT[position.face]}${SIDE_TEXT[position.side]}`;
  return position.height === -1 ? `${spot}，低置` : spot;
}

function describeAmorphousSpot(position) {
  if (position.face === 'cavity') return `腔内游离${position.height === -3 ? '，贴近宫顶' : ''}`;
  const previa = getPreviaGrade(position);
  if (previa === 'complete') return `${FACE_TEXT[position.face]}共生核扎根堵住宫颈口，不能顺产`;
  if (previa) return `${FACE_TEXT[position.face]}共生核扎根在宫颈口旁，${PREVIA_TEXT[previa]}`;
  const spot = `${FACE_TEXT[position.face]}共生核扎根${position.height === -3 ? '宫顶' : ''}${SIDE_TEXT[position.side]}`;
  return position.height === -1 ? `${spot}，低置` : spot;
}

/**
 * 追踪提示的 placenta 文字（每胎约 10～15 字）：多胎一律送（宫斗要看得到），单胎只送例外（前壁、低置、前置）。
 * orderOf(embryoId) 回传第几胎（1 起算，照提示里 fetuses 的顺序）；看不到的胎回传 0。
 * 不送医学缩写，也不送数字：共用份额只给分得多／差不多／分得少。
 */
export function describeFetusPlacenta(pregnant, fetus, orderOf = () => 0) {
  const organ = getOrganOfFetus(pregnant, fetus);
  if (!organ) return '';
  const ownAge = ownAgeOf(pregnant, fetus);
  if (ownAge < ORGAN_VISIBLE_DAYS) return '';
  if (organ.kind === 'yolk') {
    return organ.state === 'depleted' ? '卵黄已耗尽' : '';
  }
  const fetuses = Array.isArray(pregnant?.fetuses) ? pregnant.fetuses : [];
  const visible = fetuses.filter(other => isOrganEligible(other, fetuses) && orderOf(other.embryoId) > 0);
  // 可见的独立卵黄不参与胎盘分配，不能据此把唯一胎盘写成多胎对照。
  const multiple = visible.filter(other => (getOrganOfFetus(pregnant, other)?.kind
    ?? getOrganKindForEmbryoType(other.embryoType)) !== 'yolk').length >= 2;
  const position = getOrganPosition(organ, pregnant);
  const spot = organ.kind === 'amorphous' ? describeAmorphousSpot(position) : describePlacentaSpot(position);
  const compressor = organ.compressedBy ? orderOf(organ.compressedBy) : 0;
  const anterior = position.face === 'anterior';
  if (!multiple) {
    const attached = organ.kind === 'placenta' || position.face !== 'cavity';
    if (!attached || !(anterior || position.height >= -1)) return '';
    return anterior ? `${spot}，胎动较闷` : spot;
  }
  const parts = [spot];
  const others = organ.embryoIds.filter((id) => id !== fetus.embryoId).map(orderOf).filter((order) => order > 0).sort((a, b) => a - b);
  if (organ.embryoIds.length >= 2 && others.length > 0) {
    parts.push(`与第${joinOrders(others)}胎共用，${describeShareTier(fetus, organ)}`);
    const sac = getSacId(fetus);
    const sacMates = sac ? fetuses.filter((other) => other !== fetus && getSacId(other) === sac).map((other) => orderOf(other.embryoId)).filter(Boolean).sort((a, b) => a - b) : [];
    const anySharedSac = visible.some(other => organ.embryoIds.includes(other.embryoId)
      && getSacId(other) && visible.some(mate => mate !== other && getSacId(mate) === getSacId(other)));
    if (sacMates.length > 0) {
      parts[parts.length - 1] += `；与第${joinOrders(sacMates)}胎同羊膜囊`;
    } else if (anySharedSac) {
      parts.push('独立羊膜囊');
    }
  } else {
    parts.push('自己一块');
  }
  if (compressor > 0) parts.push(`被第${compressor}胎压住`);
  if (anterior) parts.push('胎动较闷');
  return parts.join('，');
}

/** 主线版：只留会影响描写的后果（胎动较闷、前置不能顺产、分得少……），没有就回空字串 */
export function getMainlinePlacentaNote(text) {
  const value = String(text || '');
  const core = value.includes('共生核');
  return MAINLINE_PHRASES.filter(([phrase]) => value.includes(phrase))
    .map(([, note]) => core ? note.replace(/^胎盘/, '共生核') : note).join('，');
}

/** 追踪页的简洁分档标签（不露小数）：鈣化、剥离、蛋壳微裂、供养偏弱 */
export function describeOrganCondition(organ, hasHardShell = true) {
  if (!organ) return [];
  const tags = [];
  const integrity = clamp(organ.integrity, 0, 1, 1);
  if (organ.kind === 'placenta') {
    if (integrity < 0.4) tags.push('胎盘机能受损');
    else if (integrity < 0.75) tags.push('胎盘机能轻度受损');
    if (clamp(organ.efficiency, 0.2, 1.2, 1) < 0.75) tags.push('供养偏弱');
  } else if (organ.kind === 'yolk') {
    // 卵胎生卵黄耗尽时蛋壳已经破开，不再标蛋壳的裂痕
    if (organ.state === 'depleted') tags.push('卵黄已耗尽');
    else if (!hasHardShell && integrity < 0.78) tags.push(integrity <= 0 ? '卵膜已破' : integrity < 0.45 ? '卵膜受损' : '卵膜变薄');
    else if (integrity <= 0) tags.push('外壳已破');
    else if (integrity < 0.78) tags.push(integrity < 0.45 ? '蛋壳龟裂' : '蛋壳微裂');
  } else {
    if (integrity < 0.78) tags.push('组织受损');
    if (clamp(organ.efficiency, 0.2, 1.2, 1) < 0.55) tags.push('活性偏低');
  }
  if (organ.compressedBy) tags.push('受压');
  return tags;
}

// 显示与产程共用同一结壳起日。同壳各黄按实际生长型合算，不受可见性影响。
export function getUnitShellStart(pregnant, unit, shapeOf = () => undefined) {
  return getSharedShellStartDay(unit.map(f => f.embryoType === '胎转卵生'
    ? getOrganOfFetus(pregnant, f)?.shellStart ?? 196 : getShellStartDay(shapeOf(f))));
}

/** 追踪页的器官摘要：kind、位置文字、共用层级、状态标签；没有器官回传 null */
export function describeOrganForTracker(pregnant, fetus, orderOf = () => 0, shapeOf) {
  const organ = getOrganOfFetus(pregnant, fetus);
  if (!organ) return null;
  const fetuses = Array.isArray(pregnant?.fetuses) ? pregnant.fetuses : [];
  const position = getOrganPosition(organ, pregnant);
  const ownAge = ownAgeOf(pregnant, fetus);
  const label = organ.kind === 'yolk'
    ? (String(fetus?.embryoType) === '胎转卵生' ? '结晶蛋' : String(fetus?.embryoType) === '卵胎生' && ownAge >= MID_TRIMESTER_DAYS ? '卵黄囊' : '卵黄')
    : organ.kind === 'amorphous' ? '共生核'
      : fetus.embryoType === '胎转卵生' ? '蓄养型胎盘' : '胎盘';
  let spot = '';
  if (position && organ.kind === 'placenta') spot = describePlacentaSpot(position);
  else if (position && organ.kind === 'amorphous') spot = describeAmorphousSpot(position);
  const hasHardShell = organ.kind === 'yolk' && ['卵生', '胎转卵生'].includes(fetus.embryoType)
    && isShellStarted(ownAge, getUnitShellStart(pregnant, getDeliveryUnit(fetuses, fetus, pregnant), shapeOf));
  const mates = organ.embryoIds.filter((id) => id !== fetus.embryoId).map(orderOf).filter(Boolean).sort((a, b) => a - b);
  const sac = getSacId(fetus);
  const sacMates = sac ? fetuses.filter((other) => other !== fetus && getSacId(other) === sac).map((other) => orderOf(other.embryoId)).filter(Boolean).sort((a, b) => a - b) : [];
  let sharing = '自己一份';
  if (organ.kind === 'yolk') {
    if (mates.length) sharing = `与第${joinOrders(mates)}胎同壳同黄`;
    else if (sacMates.length) sharing = `与第${joinOrders(sacMates)}胎同壳，各自一颗卵黄`;
  } else if (mates.length > 0) {
    sharing = `与第${joinOrders(mates)}胎共用，${describeShareTier(fetus, organ)}${sacMates.length ? `，同羊膜囊` : ''}`;
  }
  return {
    kind: organ.kind,
    label: organ.kind === 'yolk' && organ.state === 'depleted' ? '子宫乳' : label,
    spot,
    sharing: organ.kind === 'yolk' && organ.state === 'depleted' ? '共同分乳' : sharing,
    visible: ownAge >= ORGAN_VISIBLE_DAYS,
    tags: organ.kind === 'amorphous'
      ? [organ.integrity < 0.2 ? '溃散' : position?.face === 'cavity' ? '游离' : '扎根', ...describeOrganCondition(organ)]
      : organ.kind === 'placenta' && fetus.shellFate === 'live' ? ['已定生胎', ...describeOrganCondition(organ)]
        : describeOrganCondition(hasHardShell && organ.integrity < shellFloor(ownAge)
          ? { ...organ, integrity: shellFloor(ownAge) } : organ, hasHardShell),
  };
}

export { MID_TRIMESTER_DAYS as ORGAN_MID_TRIMESTER_DAYS, LATE_TRIMESTER_DAYS as ORGAN_LATE_TRIMESTER_DAYS };
