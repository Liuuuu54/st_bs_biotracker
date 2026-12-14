// 不定型共生核（1.7.3 C）：跨排投影供養、漂移扎根、潰散再凝聚、六檔安胎修復、
// 召喚共鳴與六小時限額、寄附、合流分裂、全窩分娩訊號與產兆前驅讓路。
// 純 ES 模組：不碰 DOM、不改寫共用檔或存檔物件、隨機來源由呼叫端注入。
// 遵循 D 節共同供養總預算（shareFactor = fᵢ）與統一結算順序。
// 魔法、詛咒、手足動機與故事敘事留給 AIRP LLM 臨場演繹，本模組不建立法術表或仇恨值。

import {
  WOMB_CELLS,
  arePlaneAdjacent,
  getFetusCell,
  getPlaneDistance,
  getPlaneDistanceToOrgan,
  projectOrganCells,
} from './womb_space.js';
import {
  applyShareFloor,
  getPreviaGrade,
  getSupplyShareFloor,
  normalizeOrganPosition,
} from './nourishment.js';
import {
  YOLK_STANDARD_DAYS,
  YOLK_STANDARD_RESERVE,
  getKnockQuotaWindow,
  getMilkNutritionFactor,
  getMilkVitalityFactor,
} from './ovovivi.js';
import { FEED_ACTIVITY_TENDENCY } from './sibling_feed.js';
import { DEFAULT_PRENATAL_CARE, PRENATAL_CARE_LEVELS } from './fetal_health.js';
import { LABOR_STAGES, isFirstTrimesterStage } from './stage_config.js';

// ── 常數 ─────────────────────────────────────────────

export const SYMBIOTIC_EPSILON = 1e-12;
export const SYMBIOTIC_COLLAPSE_THRESHOLD = 0.2;
export const SYMBIOTIC_DRAW_FLOOR = 0.4;
export const SYMBIOTIC_ROOT_MIN_INTEGRITY = 0.5;
export const SYMBIOTIC_FUSE_MIN_INTEGRITY = 0.5;
export const SYMBIOTIC_SPLIT_MIN_INTEGRITY = 0.4;
export const SYMBIOTIC_SPLIT_INTEGRITY_COST = 0.05;

export const SYMBIOTIC_COLLAPSED_CONVERSION = 0.3;
export const SYMBIOTIC_CONVERSION_MIN = 0.3;
export const SYMBIOTIC_CONVERSION_MAX = 1.5;

/** 單位換算 U = 0.78 / 196（卵黃／標準胎日） */
export const SYMBIOTIC_YOLK_UNIT = YOLK_STANDARD_RESERVE / YOLK_STANDARD_DAYS;

/** 每核每固定六小時區間（00／06／12／18 時起）三個獨立主動限額 */
export const SYMBIOTIC_WINDOW_QUOTAS = Object.freeze({
  drawLoss: 0.05,
  assistGain: 0.05,
  summonSteps: 1,
});

/** 附著倍率（游離與各高度扎根，前後壁同倍率） */
export const SYMBIOTIC_ATTACHMENT_FACTORS = Object.freeze({
  free: 0.95,
  [-3]: 1.2,
  [-2]: 1.15,
  [-1]: 1.05,
  0: 0.9,
});

/** 游離核各高度的每故事日基礎扎根率 */
export const SYMBIOTIC_ROOT_BASE_CHANCE = Object.freeze({
  [-3]: 0.08,
  [-2]: 0.06,
  [-1]: 0.03,
  0: 0.01,
});

/** 游離／扎根受壓倍率 */
export const SYMBIOTIC_COMPRESSED_FACTOR = Object.freeze({
  free: 0.75,
  rooted: 0.85,
});

/** 完整度分檔與每有效孕日自然修復基準（下限含、上限不含） */
export const SYMBIOTIC_INTEGRITY_TIERS = Object.freeze([
  Object.freeze({ key: 'collapsed', label: '潰散', min: 0, max: 0.2, baseRegen: 0.04 }),
  Object.freeze({ key: 'critical', label: '瀕臨潰散', min: 0.2, max: 0.4, baseRegen: 0.03 }),
  Object.freeze({ key: 'atrophied', label: '萎縮', min: 0.4, max: 0.5, baseRegen: 0.015 }),
  Object.freeze({ key: 'weak', label: '虛弱', min: 0.5, max: 0.7, baseRegen: 0.015 }),
  Object.freeze({ key: 'stable', label: '穩定', min: 0.7, max: 0.9, baseRegen: 0.008 }),
  Object.freeze({ key: 'full', label: '飽滿', min: 0.9, max: 1, baseRegen: 0.003 }),
  Object.freeze({ key: 'max', label: '已滿', min: 1, max: Infinity, baseRegen: 0 }),
]);

/** 六檔安胎的共生核自然修復與限定鏡頭外傷核倍率（缺值按未察覺） */
export const SYMBIOTIC_CARE_FACTORS = Object.freeze({
  abusive: Object.freeze({ regen: 0.4, routineDamage: 1.3 }),
  neglect: Object.freeze({ regen: 0.65, routineDamage: 1.15 }),
  unaware: Object.freeze({ regen: 0.85, routineDamage: 1.05 }),
  normal: Object.freeze({ regen: 1.0, routineDamage: 1.0 }),
  attentive: Object.freeze({ regen: 1.2, routineDamage: 0.9 }),
  devoted: Object.freeze({ regen: 1.5, routineDamage: 0.75 }),
});

/** 分裂觸發基礎率（同一事件多因只取最高） */
export const SYMBIOTIC_SPLIT_TRIGGER_RATES = Object.freeze({
  supply_imbalance: 0.1,
  voluntary_separation: 0.15,
  opposite_summon: 0.15,
  strong_shove: 0.2,
  severe_trauma: 0.25,
  story_interference: 0.35,
});

/**
 * 多個合法寄附來源並存時的建議穩定選擇順序（建議預設值，呼叫端可用 selectTarget 覆寫）：
 * 1. 先選仍有可用餘量的來源（無餘量者仍可能被明確指定，但零額度絕不改搶下一個）
 * 2. 來源種類優先序：核間共鳴（僅取超額不傷供者）→ 胎盤（當段血流）→ 卵黃（庫存）
 * 3. 同類內可用供給量（換算標準胎日）高者優先
 * 4. 最後依器官 ID 升冪，完全獨立於輸入陣列順序
 */
export const PARASITISM_SOURCE_PRIORITY = Object.freeze(['amorphous', 'placenta', 'yolk']);

const REGEN_BREAKPOINTS = Object.freeze([0.2, 0.4, 0.5, 0.7, 0.9, 1]);
const ALL_CELL_KEYS = Object.freeze(Object.keys(WOMB_CELLS));
const ROOT_SEEK_SCORE = Object.freeze({ [-3]: 3, [-2]: 2, [-1]: 1, 0: 0 });
const PRODROMAL_AND_LABOR_STAGES = new Set(['产兆前驱', '產兆前驅', ...LABOR_STAGES, '第一產程', '第二產程', '第三產程']);
const ROUTINE_DAMAGE_KINDS = new Set(['overexertion', 'trauma']);

// ── 工具函式 ─────────────────────────────────────────

const clamp = (value, min, max, fallback = min) => {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, num));
};

const isPositiveInt = (value) => Number.isInteger(value) && value > 0;

function isProdromalOrLaborStage(stage) {
  return PRODROMAL_AND_LABOR_STAGES.has(String(stage || ''));
}

function normalizeIntegrity(value, fallback = 1) {
  const num = clamp(value, 0, 1, fallback);
  if (num <= SYMBIOTIC_EPSILON) return 0;
  if (1 - num <= SYMBIOTIC_EPSILON) return 1;
  return num;
}

function normalizeEfficiency(value, fallback = 1) {
  const num = Number(value);
  return Number.isFinite(num) && num >= 0 ? num : fallback;
}

function normalizeCorePosition(position) {
  return normalizeOrganPosition(position, 'amorphous');
}

function cellToPosition(cell, face = 'cavity') {
  const info = WOMB_CELLS[cell] || WOMB_CELLS.D;
  return { side: info.side, height: info.level, face };
}

function resolveFetusCell(fetusOrCell) {
  if (typeof fetusOrCell === 'string' && Object.hasOwn(WOMB_CELLS, fetusOrCell)) return fetusOrCell;
  if (fetusOrCell && typeof fetusOrCell === 'object') {
    if (typeof fetusOrCell.cell === 'string' && Object.hasOwn(WOMB_CELLS, fetusOrCell.cell)) return fetusOrCell.cell;
    return getFetusCell(fetusOrCell);
  }
  return 'D';
}

function resolveProjectedCells(target) {
  if (!target) return ['D'];
  if (typeof target === 'string' && Object.hasOwn(WOMB_CELLS, target)) return [target];
  if (Array.isArray(target)) {
    const valid = [...new Set(target.filter((c) => Object.hasOwn(WOMB_CELLS, c)))];
    return valid.length ? valid : ['D'];
  }
  if (typeof target === 'object') {
    if (Array.isArray(target.cells) && target.cells.length) {
      const valid = [...new Set(target.cells.filter((c) => Object.hasOwn(WOMB_CELLS, c)))];
      if (valid.length) return valid;
    }
    if (typeof target.cell === 'string' && Object.hasOwn(WOMB_CELLS, target.cell)) return [target.cell];
    if (target.position && typeof target.position === 'object') return projectOrganCells(target.position);
    if ('side' in target || 'height' in target) return projectOrganCells(target);
    return [getFetusCell(target)];
  }
  return ['D'];
}

function findExactCell(position) {
  const pos = normalizeCorePosition(position);
  for (const key of ALL_CELL_KEYS) {
    const info = WOMB_CELLS[key];
    if (info.side === pos.side && info.level === pos.height) return key;
  }
  return null;
}

function pickRandom(list, random = Math.random) {
  if (!list.length) return null;
  if (list.length === 1) return list[0];
  const r = clamp(random(), 0, 1 - 1e-12, 0);
  return list[Math.min(list.length - 1, Math.floor(r * list.length))];
}

// ── 狀態、投影與距離 ─────────────────────────────────

/** 推導共生核狀態：潰散（I < 0.20）優先於附著面，其餘依 face 判扎根或游離 */
export function getCoreState(organ) {
  const integrity = normalizeIntegrity(organ?.integrity, 1);
  if (integrity < SYMBIOTIC_COLLAPSE_THRESHOLD - SYMBIOTIC_EPSILON) return 'collapsed';
  const face = organ?.position?.face ?? organ?.face ?? 'cavity';
  return face === 'anterior' || face === 'posterior' ? 'rooted' : 'free';
}

/** 依完整度查七檔狀態與每有效孕日自然修復基準 */
export function getCoreIntegrityTier(integrity) {
  const value = normalizeIntegrity(integrity, 1);
  if (value >= 1 - SYMBIOTIC_EPSILON) return SYMBIOTIC_INTEGRITY_TIERS[SYMBIOTIC_INTEGRITY_TIERS.length - 1];
  for (const tier of SYMBIOTIC_INTEGRITY_TIERS) {
    if (value >= tier.min - SYMBIOTIC_EPSILON && value < tier.max - SYMBIOTIC_EPSILON) return tier;
  }
  return SYMBIOTIC_INTEGRITY_TIERS[0];
}

/** 共核穩定倍率 K = 1 + min(0.30, 0.10 × (n − 1)) */
export function getCoreStabilityMultiplier(memberCount) {
  const n = Math.max(1, Math.floor(Number(memberCount) || 1));
  return 1 + Math.min(0.3, 0.1 * (n - 1));
}

/** 是否正被非成員壓迫 */
export function isCoreCompressed(organ) {
  const by = Number(organ?.compressedBy);
  if (!isPositiveInt(by)) return false;
  const ids = Array.isArray(organ?.embryoIds) ? organ.embryoIds.map(Number) : [];
  return !ids.includes(by);
}

/** 查六檔安胎的共生核修復與限定傷核倍率（缺值按未察覺） */
export function getCoreCareFactors(careKey) {
  const key = typeof careKey === 'string' && Object.hasOwn(PRENATAL_CARE_LEVELS, careKey)
    ? careKey
    : DEFAULT_PRENATAL_CARE;
  const factors = SYMBIOTIC_CARE_FACTORS[key] || SYMBIOTIC_CARE_FACTORS[DEFAULT_PRENATAL_CARE];
  return { key, ...factors };
}

/** 胎兒（或格位）到共生核的七格平面最短步數，完全不看排深 row */
export function getCorePlaneDistance(fetusOrCell, position) {
  const pos = normalizeCorePosition(position);
  if (typeof fetusOrCell === 'string' && Object.hasOwn(WOMB_CELLS, fetusOrCell)) {
    return Math.min(...projectOrganCells(pos).map((target) => getPlaneDistance(fetusOrCell, target)));
  }
  if (fetusOrCell && typeof fetusOrCell === 'object' && typeof fetusOrCell.cell === 'string') {
    const cell = resolveFetusCell(fetusOrCell);
    return Math.min(...projectOrganCells(pos).map((target) => getPlaneDistance(cell, target)));
  }
  return getPlaneDistanceToOrgan(fetusOrCell, pos);
}

/** 兩器官／位置在七格平面的最短步數（0 = 投影相同，1 = 相鄰），不看排深 */
export function getPositionPlaneDistance(posA, posB) {
  const cellsA = resolveProjectedCells(posA);
  const cellsB = resolveProjectedCells(posB);
  let best = Infinity;
  for (const a of cellsA) {
    for (const b of cellsB) {
      const d = getPlaneDistance(a, b);
      if (d < best) best = d;
    }
  }
  return best;
}

/** 胎兒能否直接物理觸及共生核（同格或相鄰，跨排與前後壁皆適用） */
export function canReachSymbioticCore(fetusOrCell, position) {
  return getCorePlaneDistance(fetusOrCell, position) <= 1;
}

/** 共生核從當前位置出發，平面一步內可達的合法鄰格 */
export function getCoreAdjacentPositions(position) {
  const pos = normalizeCorePosition(position);
  const exact = findExactCell(pos);
  const projected = projectOrganCells(pos);
  const neighbors = new Set();
  if (exact) {
    for (const cell of ALL_CELL_KEYS) {
      if (arePlaneAdjacent(exact, cell)) neighbors.add(cell);
    }
  } else {
    for (const base of projected) {
      neighbors.add(base);
      for (const cell of ALL_CELL_KEYS) {
        if (arePlaneAdjacent(base, cell)) neighbors.add(cell);
      }
    }
  }
  return [...neighbors].map((cell) => ({
    cell,
    side: WOMB_CELLS[cell].side,
    height: WOMB_CELLS[cell].level,
    face: pos.face,
  }));
}

// ── 供養與母體活性 ───────────────────────────────────

/** 精神倍率 = clamp(1.10 − 0.40 × 精神壓力比例, 0.70, 1.10) */
export function getMaternalPsyFactor(psyStress = 0, psyStressCap = 100) {
  const cap = Number(psyStressCap);
  const ratio = cap > 0 ? clamp(Number(psyStress) / cap, 0, 1, 0) : 0;
  return clamp(1.1 - 0.4 * ratio, 0.7, 1.1, 1);
}

/**
 * 母體活性 M = clamp(0.50 × 活力倍率 + 0.30 × 營養倍率 + 0.20 × 精神倍率, 0.50, 1.25)。
 * 已在母體預算計入的項目可由呼叫端傳入中性值 1，避免重扣。
 */
export function getMaternalActivity({
  vitalityRatio = null,
  vitalityFactor = null,
  nutritionLevel = null,
  nutritionFactor = null,
  psyStress = null,
  psyStressCap = null,
  stressRatio = null,
  psyFactor = null,
} = {}) {
  const vFactor = Number.isFinite(Number(vitalityFactor)) && vitalityFactor !== null
    ? Number(vitalityFactor)
    : vitalityRatio !== null && vitalityRatio !== undefined
      ? getMilkVitalityFactor(vitalityRatio)
      : 1;
  const nFactor = Number.isFinite(Number(nutritionFactor)) && nutritionFactor !== null
    ? Number(nutritionFactor)
    : nutritionLevel !== null && nutritionLevel !== undefined
      ? getMilkNutritionFactor(nutritionLevel)
      : 1;
  const pFactor = Number.isFinite(Number(psyFactor)) && psyFactor !== null
    ? Number(psyFactor)
    : stressRatio !== null && stressRatio !== undefined
      ? clamp(1.1 - 0.4 * clamp(stressRatio, 0, 1, 0), 0.7, 1.1, 1)
      : psyStress !== null && psyStress !== undefined
        ? getMaternalPsyFactor(psyStress, psyStressCap ?? 100)
        : 1;
  return clamp(0.5 * vFactor + 0.3 * nFactor + 0.2 * pFactor, 0.5, 1.25, 1);
}

/** 附著倍率（游離 0.95；扎根依高度宮頂 1.20／宮中 1.15／宮下 1.05／宮頸口 0.90） */
export function getCoreAttachmentFactor(position, state = null) {
  const pos = normalizeCorePosition(position);
  const resolvedState = state || (pos.face === 'cavity' ? 'free' : 'rooted');
  if (resolvedState !== 'rooted') return SYMBIOTIC_ATTACHMENT_FACTORS.free;
  return SYMBIOTIC_ATTACHMENT_FACTORS[pos.height] ?? SYMBIOTIC_ATTACHMENT_FACTORS[-2];
}

/** 距離倍率：游離 max(0.60, 1 − 0.12 × dᵢ)；扎根 max(0.75, 1 − 0.06 × dᵢ) */
export function getCoreDistanceFactor(distance, rooted = false) {
  const d = Math.max(0, Number(distance) || 0);
  return rooted ? Math.max(0.75, 1 - 0.06 * d) : Math.max(0.6, 1 - 0.12 * d);
}

/** 計算單胎的共生核轉化倍率（潰散固定 0.30，其餘夾於 0.30～1.50） */
export function getCoreConversionFactor({ organ, fetusOrCell, distance = null, maternalActivity = 1 }) {
  const state = getCoreState(organ);
  if (state === 'collapsed') {
    return {
      state,
      distance: Number.isFinite(Number(distance)) ? Number(distance) : getCorePlaneDistance(fetusOrCell, organ?.position),
      attachmentFactor: SYMBIOTIC_ATTACHMENT_FACTORS.free,
      distanceFactor: 1,
      compressedFactor: 1,
      conversionFactor: SYMBIOTIC_COLLAPSED_CONVERSION,
    };
  }
  const pos = normalizeCorePosition(organ?.position);
  const rooted = state === 'rooted';
  const dist = Number.isFinite(Number(distance)) && distance !== null
    ? Math.max(0, Number(distance))
    : getCorePlaneDistance(fetusOrCell, pos);
  const efficiency = normalizeEfficiency(organ?.efficiency, 1);
  const integrity = normalizeIntegrity(organ?.integrity, 1);
  const attachmentFactor = getCoreAttachmentFactor(pos, state);
  const distanceFactor = getCoreDistanceFactor(dist, rooted);
  const M = clamp(maternalActivity, 0.5, 1.25, 1);
  const compressedFactor = isCoreCompressed(organ)
    ? (rooted ? SYMBIOTIC_COMPRESSED_FACTOR.rooted : SYMBIOTIC_COMPRESSED_FACTOR.free)
    : 1;
  const raw = efficiency * integrity * attachmentFactor * distanceFactor * M * compressedFactor;
  return {
    state,
    distance: dist,
    attachmentFactor,
    distanceFactor,
    compressedFactor,
    conversionFactor: clamp(raw, SYMBIOTIC_CONVERSION_MIN, SYMBIOTIC_CONVERSION_MAX, SYMBIOTIC_CONVERSION_MIN),
  };
}

/**
 * 計算一顆共生核在當段的完整供養分配（同核只算一次，接收 D 節 shareFactor = fᵢ）。
 * members 支援段首參數：{ embryoId, nutrientId?, sacId?, ownDays?, days?, storyHours?, shareFactor?, demand?, supplyShare?, cell?, row?, lane?, descentStage?, health?, activityLevel?, asleep? }
 */
export function calculateCoreSupply({
  organ,
  members = [],
  maternalActivity = 1,
  shareFactors = null,
  days = 1,
} = {}) {
  const spanDays = Math.max(0, Number(days) || 0);
  const state = getCoreState(organ);
  const pos = normalizeCorePosition(organ?.position);
  const list = Array.isArray(members) ? members : [];
  const resolveShareFactor = (member) => {
    if (Number.isFinite(Number(member?.shareFactor))) return Math.max(0, Number(member.shareFactor));
    if (shareFactors instanceof Map && shareFactors.has(member?.embryoId)) {
      return Math.max(0, Number(shareFactors.get(member.embryoId)) || 0);
    }
    if (shareFactors && typeof shareFactors === 'object' && member?.embryoId in shareFactors) {
      return Math.max(0, Number(shareFactors[member.embryoId]) || 0);
    }
    return 1;
  };
  const perMember = list.map((member) => {
    const memberDays = Number.isFinite(Number(member?.days)) ? Math.max(0, Number(member.days)) : spanDays;
    const f = resolveShareFactor(member);
    const conv = getCoreConversionFactor({ organ, fetusOrCell: member, maternalActivity });
    const supplyFactor = f * conv.conversionFactor;
    const supplyAmount = supplyFactor * memberDays;
    const demand = Number.isFinite(Number(member?.demand))
      ? Math.max(0, Number(member.demand))
      : memberDays;
    const ratio = demand > 0 ? supplyAmount / demand : null;
    return {
      embryoId: member.embryoId,
      nutrientId: organ?.id ?? member.nutrientId ?? null,
      state,
      distance: conv.distance,
      shareFactor: f,
      conversionFactor: conv.conversionFactor,
      attachmentFactor: conv.attachmentFactor,
      distanceFactor: conv.distanceFactor,
      compressedFactor: conv.compressedFactor,
      supplyFactor,
      days: memberDays,
      demand,
      supplyAmount,
      ratio,
    };
  });
  const totalDemand = perMember.reduce((sum, item) => sum + item.demand, 0);
  const totalSupply = perMember.reduce((sum, item) => sum + item.supplyAmount, 0);
  const deficit = Math.max(0, totalDemand - totalSupply);
  return {
    organId: organ?.id ?? null,
    state,
    position: pos,
    maternalActivity: clamp(maternalActivity, 0.5, 1.25, 1),
    members: perMember,
    totalDemand,
    totalSupply,
    deficit,
  };
}

// ── 漂移、尋養、扎根與脫離 ───────────────────────────

/** 活動傾向 A：沉睡／安靜 0，一般 0.25，好動 0.60，激烈 1 */
export function getActivityTendency(level = 1, asleep = false) {
  if (asleep) return 0;
  if (typeof level === 'string') {
    const map = { 沉睡: 0, 安静: 0, 安靜: 0, 一般: 0.25, 好动: 0.6, 好動: 0.6, 激烈: 1 };
    if (Object.hasOwn(map, level)) return map[level];
  }
  const idx = Math.max(0, Math.min(3, Math.round(Number(level) || 0)));
  return FEED_ACTIVITY_TENDENCY[idx] ?? 0.25;
}

/** 計算核內仍連結、參與供養成員的快照聚合統計：L、D、A 與各胎 Wᵢ 基礎值 */
export function computeCoreMemberStats(organ, members = []) {
  const list = Array.isArray(members) ? members : [];
  if (!list.length) {
    return { count: 0, L: 0, D: 0, A: 0, meanDistance: 0, memberStats: [] };
  }
  const pos = normalizeCorePosition(organ?.position);
  const rawShares = list.map((m) => {
    const val = Number(m?.supplyShare);
    return Number.isFinite(val) && val > 0 ? val : 1 / list.length;
  });
  const shareSum = rawShares.reduce((s, v) => s + v, 0);
  const memberStats = list.map((member, idx) => {
    const hasDemand = member?.demand === undefined ? true : Number(member.demand) > 0;
    const R = hasDemand && Number.isFinite(Number(member?.ratio)) ? Math.max(0, Number(member.ratio)) : 1;
    const L = hasDemand ? clamp(1 - R, 0, 1, 0) : 0;
    const health = clamp(member?.health, 0, 100, 50);
    const H = clamp((50 - health) / 40, 0, 1, 0);
    const d = Number.isFinite(Number(member?.distance))
      ? Math.max(0, Number(member.distance))
      : getCorePlaneDistance(member, pos);
    const A = getActivityTendency(member?.activityLevel ?? member?.level ?? 1, Boolean(member?.asleep));
    const share = list.length === 1 ? 1 : (shareSum > 0 ? rawShares[idx] / shareSum : 1 / list.length);
    return {
      embryoId: member.embryoId,
      cell: resolveFetusCell(member),
      R,
      L,
      H,
      d,
      A,
      share,
      health,
      hasDemand,
    };
  });
  const mean = (fn) => memberStats.reduce((sum, item) => sum + fn(item), 0) / memberStats.length;
  const meanDistance = mean((item) => item.d);
  return {
    count: memberStats.length,
    L: mean((item) => item.L),
    D: clamp(meanDistance / 3, 0, 1, 0),
    A: mean((item) => item.A),
    meanDistance,
    memberStats,
  };
}

/**
 * 比較原位與合法鄰格的位置成本，供漂移靠近供養對象及共核召喚共用。
 * 多胎同輪有效召喚只把各召喚者 Wᵢ 暫乘 2，不改真實份額；原位並列則停留。
 */
export function chooseCoreTargetPosition({
  position,
  members = [],
  summonedIds = null,
  random = Math.random,
} = {}) {
  const current = normalizeCorePosition(position);
  const stats = computeCoreMemberStats({ position: current }, members);
  if (!stats.count) {
    return { position: current, moved: false, cost: 0, costs: [] };
  }
  const summonSet = new Set(Array.isArray(summonedIds) ? summonedIds : summonedIds instanceof Set ? [...summonedIds] : []);
  const weights = stats.memberStats.map((m) => {
    const base = m.share * (1 + 0.8 * m.L) * (1 + 0.4 * m.H);
    return summonSet.has(m.embryoId) ? base * 2 : base;
  });
  const totalWeight = weights.reduce((s, w) => s + w, 0) || 1;
  const costOf = (pos) => {
    let acc = 0;
    for (let i = 0; i < stats.memberStats.length; i += 1) {
      acc += weights[i] * getCorePlaneDistance(stats.memberStats[i].cell, pos);
    }
    return acc / totalWeight;
  };

  const candidates = [
    { position: current, isStay: true, cell: findExactCell(current) },
    ...getCoreAdjacentPositions(current).map((adj) => ({
      position: { side: adj.side, height: adj.height, face: current.face },
      isStay: false,
      cell: adj.cell,
    })),
  ].map((item) => ({ ...item, cost: costOf(item.position) }));

  const minCost = Math.min(...candidates.map((c) => c.cost));
  const best = candidates.filter((c) => c.cost <= minCost + 1e-9);
  const stayChoice = best.find((c) => c.isStay);
  const chosen = stayChoice || pickRandom(best, random);
  return {
    position: chosen.position,
    moved: !chosen.isStay,
    cost: chosen.cost,
    costs: candidates,
  };
}

/** 漂移機率 P漂移 = clamp(0.12 + 0.35 × D + 0.30 × L + 0.15 × A, 0.05, 0.85) */
export function getCoreDriftChance(stats) {
  const D = clamp(stats?.D, 0, 1, 0);
  const L = clamp(stats?.L, 0, 1, 0);
  const A = clamp(stats?.A, 0, 1, 0);
  return clamp(0.12 + 0.35 * D + 0.3 * L + 0.15 * A, 0.05, 0.85, 0.12);
}

/** 扎根機率 P扎根 = clamp(基礎扎根率 × I × M × (1 + 0.50 × L), 0, 0.25)（不具資格取 0） */
export function getCoreRootChance({
  organ,
  stats,
  maternalActivity = 1,
  inLaborOrProdromal = false,
  stage = '',
  blockedFromRooting = false,
} = {}) {
  const state = getCoreState(organ);
  const I = normalizeIntegrity(organ?.integrity, 1);
  if (state !== 'free' || I < SYMBIOTIC_ROOT_MIN_INTEGRITY - SYMBIOTIC_EPSILON) return 0;
  if (isCoreCompressed(organ) || inLaborOrProdromal || isProdromalOrLaborStage(stage) || blockedFromRooting) return 0;
  const pos = normalizeCorePosition(organ?.position);
  const base = SYMBIOTIC_ROOT_BASE_CHANCE[pos.height] ?? 0;
  const M = clamp(maternalActivity, 0.5, 1.25, 1);
  const L = clamp(stats?.L, 0, 1, 0);
  return clamp(base * I * M * (1 + 0.5 * L), 0, 0.25, 0);
}

/** 扎根核每日自然脫離機率 P自然脫離 = clamp(0.005 + 0.04 × D + 0.06 × L + 0.05 × (1 − I), 0.005, 0.15) */
export function getCoreNaturalDetachChance({ organ, stats } = {}) {
  const I = normalizeIntegrity(organ?.integrity, 1);
  const D = clamp(stats?.D, 0, 1, 0);
  const L = clamp(stats?.L, 0, 1, 0);
  return clamp(0.005 + 0.04 * D + 0.06 * L + 0.05 * (1 - I), 0.005, 0.15, 0.005);
}

/**
 * 每故事日按實體核 ID 結算一次自主決策（游離擇一扎根／漂移／停留；扎根只判自然脫離；潰散只走再凝聚）。
 * 結果從下一段起生效，不回算當段，不直接改寫傳入物件。
 */
export function resolveCoreDailyDecision({
  organ,
  members = [],
  maternalActivity = 1,
  inLaborOrProdromal = false,
  stage = '',
  blockedFromRooting = false,
  summonedIds = null,
  random = Math.random,
} = {}) {
  const pos = normalizeCorePosition(organ?.position);
  const state = getCoreState(organ);
  if (!Array.isArray(members) || members.length === 0) {
    return {
      organId: organ?.id ?? null,
      state,
      action: 'none',
      intent: null,
      positionBefore: pos,
      nextPosition: pos,
      moved: false,
      probabilities: { root: 0, drift: 0, detach: 0, stay: 1 },
    };
  }
  if (state === 'collapsed') {
    return {
      organId: organ?.id ?? null,
      state,
      action: 'collapsed',
      intent: null,
      positionBefore: pos,
      nextPosition: { ...pos, face: 'cavity' },
      moved: false,
      probabilities: { root: 0, drift: 0, detach: 0, stay: 1 },
    };
  }

  const stats = computeCoreMemberStats(organ, members);
  const laborBlocked = Boolean(inLaborOrProdromal || isProdromalOrLaborStage(stage));

  if (state === 'rooted') {
    const pDetach = getCoreNaturalDetachChance({ organ, stats });
    const roll = random();
    if (roll < pDetach) {
      return {
        organId: organ?.id ?? null,
        state,
        action: 'detach',
        intent: 'natural_detach',
        positionBefore: pos,
        nextPosition: { ...pos, face: 'cavity' },
        moved: false,
        integrityLoss: 0,
        probabilities: { root: 0, drift: 0, detach: pDetach, stay: 1 - pDetach },
      };
    }
    return {
      organId: organ?.id ?? null,
      state,
      action: 'stay',
      intent: 'stay_rooted',
      positionBefore: pos,
      nextPosition: pos,
      moved: false,
      integrityLoss: 0,
      probabilities: { root: 0, drift: 0, detach: pDetach, stay: 1 - pDetach },
    };
  }

  // 游離核：受壓時遵守既有位置限制（不可扎根、不可自主漂離）
  if (isCoreCompressed(organ)) {
    return {
      organId: organ?.id ?? null,
      state,
      action: 'stay',
      intent: 'compressed_hold',
      positionBefore: pos,
      nextPosition: pos,
      moved: false,
      probabilities: { root: 0, drift: 0, detach: 0, stay: 1 },
    };
  }

  const pRoot = getCoreRootChance({
    organ,
    stats,
    maternalActivity,
    inLaborOrProdromal: laborBlocked,
    blockedFromRooting,
  });
  const pDriftRaw = getCoreDriftChance(stats);
  const pDrift = Math.min(pDriftRaw, Math.max(0, 1 - pRoot));
  const pStay = Math.max(0, 1 - pRoot - pDrift);
  const probabilities = { root: pRoot, drift: pDrift, detach: 0, stay: pStay };

  const roll = random();
  if (roll < pRoot) {
    const face = random() < 0.5 ? 'anterior' : 'posterior';
    return {
      organId: organ?.id ?? null,
      state,
      action: 'root',
      intent: 'root',
      positionBefore: pos,
      nextPosition: { side: pos.side, height: pos.height, face },
      moved: false,
      probabilities,
    };
  }

  if (roll < pRoot + pDrift) {
    const pSeekMembers = 0.65 + 0.25 * stats.L;
    const pSeekRoot = 0.2 - 0.15 * stats.L;
    const dirRoll = random();

    if (dirRoll < pSeekMembers) {
      const target = chooseCoreTargetPosition({ position: pos, members, summonedIds, random });
      return {
        organId: organ?.id ?? null,
        state,
        action: target.moved ? 'drift' : 'stay',
        intent: 'seek_members',
        positionBefore: pos,
        nextPosition: target.position,
        moved: target.moved,
        probabilities,
      };
    }

    if (dirRoll < pSeekMembers + pSeekRoot) {
      const currentScore = ROOT_SEEK_SCORE[pos.height] ?? 0;
      const adjacent = getCoreAdjacentPositions(pos).filter((adj) => adj.height < 0);
      const better = adjacent.filter((adj) => (ROOT_SEEK_SCORE[adj.height] ?? 0) > currentScore);
      if (!better.length) {
        return {
          organId: organ?.id ?? null,
          state,
          action: 'stay',
          intent: 'seek_root',
          positionBefore: pos,
          nextPosition: pos,
          moved: false,
          probabilities,
        };
      }
      const bestScore = Math.max(...better.map((adj) => ROOT_SEEK_SCORE[adj.height] ?? 0));
      const top = better.filter((adj) => (ROOT_SEEK_SCORE[adj.height] ?? 0) === bestScore);
      const chosen = pickRandom(top, random);
      return {
        organId: organ?.id ?? null,
        state,
        action: 'drift',
        intent: 'seek_root',
        positionBefore: pos,
        nextPosition: { side: chosen.side, height: chosen.height, face: 'cavity' },
        moved: true,
        probabilities,
      };
    }

    const adjacent = getCoreAdjacentPositions(pos);
    const chosen = pickRandom(adjacent, random);
    return {
      organId: organ?.id ?? null,
      state,
      action: chosen ? 'drift' : 'stay',
      intent: 'wander',
      positionBefore: pos,
      nextPosition: chosen ? { side: chosen.side, height: chosen.height, face: 'cavity' } : pos,
      moved: Boolean(chosen),
      probabilities,
    };
  }

  return {
    organId: organ?.id ?? null,
    state,
    action: 'stay',
    intent: 'stay',
    positionBefore: pos,
    nextPosition: pos,
    moved: false,
    probabilities,
  };
}

/** 扎根核手足強制脫離機率（除以共核穩定倍率 K 一次） */
export function getCoreForcedDetachChance({ organ, actorForce = 1, maternalActivity = 1 } = {}) {
  const I = normalizeIntegrity(organ?.integrity, 1);
  const pos = normalizeCorePosition(organ?.position);
  const attachment = getCoreAttachmentFactor(pos, 'rooted');
  const M = clamp(maternalActivity, 0.5, 1.25, 1);
  const F = Math.max(0, Number(actorForce) || 0);
  const memberCount = Array.isArray(organ?.embryoIds) ? organ.embryoIds.length : 1;
  const stabilityK = getCoreStabilityMultiplier(memberCount);
  const stability = I * attachment * M;
  const baseChance = clamp((0.3 * F) / Math.max(0.3, stability), 0.05, 0.65, 0.05);
  return {
    chance: baseChance / stabilityK,
    baseChance,
    stability,
    stabilityK,
  };
}

/**
 * 手足推踢共生核（須與核投影同格或相鄰）：
 * - 扎根核先判強制脫離（成功退回游離、扣 0.02×clamp(F,0.5,1.5) 完整度，跌破 0.20 立即潰散；失敗可轉壓迫）
 * - 游離核可選推開一格（'push'）或壓迫（'compress'）；不轉移所有權，不連鎖寄附或合流
 */
export function resolveCoreForcedDetach({
  organ,
  actor,
  actorForce = 1,
  maternalActivity = 1,
  freeMode = 'push',
  random = Math.random,
} = {}) {
  const pos = normalizeCorePosition(organ?.position);
  const distance = getCorePlaneDistance(actor, pos);
  if (distance > 1) {
    return {
      ok: false,
      action: 'out_of_reach',
      distance,
      positionBefore: pos,
      nextPosition: pos,
      integrityBefore: normalizeIntegrity(organ?.integrity, 1),
      integrityAfter: normalizeIntegrity(organ?.integrity, 1),
      integrityLoss: 0,
      collapsed: false,
    };
  }

  const state = getCoreState(organ);
  const I = normalizeIntegrity(organ?.integrity, 1);
  const actorId = Number(actor?.embryoId) || null;
  const ids = Array.isArray(organ?.embryoIds) ? organ.embryoIds.map(Number) : [];
  const canCompress = isPositiveInt(actorId) && !ids.includes(actorId);

  if (state === 'collapsed') {
    return {
      ok: false,
      action: 'collapsed',
      distance,
      positionBefore: pos,
      nextPosition: pos,
      integrityBefore: I,
      integrityAfter: I,
      integrityLoss: 0,
      collapsed: true,
    };
  }

  if (state === 'rooted') {
    const info = getCoreForcedDetachChance({ organ, actorForce, maternalActivity });
    if (random() < info.chance) {
      const loss = 0.02 * clamp(actorForce, 0.5, 1.5, 1);
      const nextI = normalizeIntegrity(Math.max(0, I - loss), 0);
      const collapsed = nextI < SYMBIOTIC_COLLAPSE_THRESHOLD - SYMBIOTIC_EPSILON;
      return {
        ok: true,
        action: collapsed ? 'collapsed' : 'detached',
        chance: info.chance,
        stability: info.stability,
        stabilityK: info.stabilityK,
        distance,
        positionBefore: pos,
        nextPosition: { side: pos.side, height: pos.height, face: 'cavity' },
        integrityBefore: I,
        integrityAfter: nextI,
        integrityLoss: I - nextI,
        collapsed,
        blockedFromRooting: true,
        clearCompressed: true,
        compressedBy: null,
      };
    }
    return {
      ok: false,
      action: canCompress ? 'compressed' : 'resisted',
      chance: info.chance,
      stability: info.stability,
      stabilityK: info.stabilityK,
      distance,
      positionBefore: pos,
      nextPosition: pos,
      integrityBefore: I,
      integrityAfter: I,
      integrityLoss: 0,
      collapsed: false,
      compressedBy: canCompress ? actorId : null,
    };
  }

  // 游離核：壓迫或推開一格
  if (freeMode === 'compress' && canCompress) {
    return {
      ok: true,
      action: 'compressed',
      distance,
      positionBefore: pos,
      nextPosition: pos,
      integrityBefore: I,
      integrityAfter: I,
      integrityLoss: 0,
      collapsed: false,
      compressedBy: actorId,
    };
  }

  const actorCell = resolveFetusCell(actor);
  const adjacent = getCoreAdjacentPositions(pos);
  const scored = adjacent.map((adj) => ({
    position: { side: adj.side, height: adj.height, face: 'cavity' },
    dist: getCorePlaneDistance(actorCell, adj),
  }));
  const farther = scored.filter((item) => item.dist > distance);
  const pool = farther.length ? farther : scored;
  const maxDist = pool.length ? Math.max(...pool.map((item) => item.dist)) : distance;
  const best = pool.filter((item) => item.dist === maxDist);
  const chosen = pickRandom(best, random);
  return {
    ok: Boolean(chosen),
    action: chosen ? 'pushed' : 'stay',
    distance,
    positionBefore: pos,
    nextPosition: chosen ? chosen.position : pos,
    integrityBefore: I,
    integrityAfter: I,
    integrityLoss: 0,
    collapsed: false,
    clearCompressed: Boolean(chosen),
  };
}

// ── 潰散、缺養、再凝聚與傷核 ─────────────────────────

/** 持續缺養健康損耗 = 5 × max(0, 0.80 − R)² × Δ有效孕日 */
export function getCoreStarvationHealthLoss(ratio, days = 1) {
  const d = Math.max(0, Number(days) || 0);
  if (!(d > 0)) return 0;
  const R = Number.isFinite(Number(ratio)) ? Math.max(0, Number(ratio)) : 1;
  const gap = Math.max(0, 0.8 - R);
  return 5 * gap * gap * d;
}

/** 逐胎結算共生核缺養健康扣血（只對當段有正需求的連結胎兒計算） */
export function settleCoreStarvationHealth({ members = [], days = 1 } = {}) {
  const defaultDays = Math.max(0, Number(days) || 0);
  return (Array.isArray(members) ? members : []).map((member) => {
    const memberDays = Number.isFinite(Number(member?.days)) ? Math.max(0, Number(member.days)) : defaultDays;
    const demand = member?.demand === undefined ? memberDays : Math.max(0, Number(member.demand) || 0);
    const healthBefore = clamp(member?.health, 0, 100, 50);
    const loss = demand > 0 ? getCoreStarvationHealthLoss(member?.ratio, memberDays) : 0;
    const healthAfter = clamp(healthBefore - loss, 0, 100, 0);
    return {
      embryoId: member.embryoId,
      demand,
      ratio: member?.ratio ?? null,
      healthBefore,
      healthLoss: healthBefore - healthAfter,
      rawLoss: loss,
      healthAfter,
    };
  });
}

function getNaturalRegenRateAt({ integrity, rooted, compressed, maternalActivity, careKey }) {
  const I = normalizeIntegrity(integrity, 1);
  const tier = getCoreIntegrityTier(I);
  if (!(tier.baseRegen > 0)) return 0;
  const M = clamp(maternalActivity, 0.5, 1.25, 1);
  const maternalCapacity = clamp((M - 0.5) / 0.5, 0, 1.5, 0);
  const care = getCoreCareFactors(careKey);
  const collapsed = I < SYMBIOTIC_COLLAPSE_THRESHOLD - SYMBIOTIC_EPSILON;
  const stateMod = collapsed ? 1 : (rooted ? 1.25 : 1) * (compressed ? 0.6 : 1);
  return tier.baseRegen * care.regen * maternalCapacity * stateMod;
}

/**
 * 回報距離下一個修復／狀態切點（0.20 恢復游離、0.40、0.50 可扎根、0.70、0.90、1.00）所需時間，
 * 供 D 節步驟 ① 時間切段使用。
 */
export function getCoreNextRegenBoundary({
  organ,
  maternalActivity = 1,
  careKey = DEFAULT_PRENATAL_CARE,
  medRepairPerDay = 0,
  gestationSpeed = 1,
} = {}) {
  const I = normalizeIntegrity(organ?.integrity, 1);
  if (I >= 1 - SYMBIOTIC_EPSILON) {
    return { nextThreshold: null, effectiveDaysToThreshold: Infinity, calendarDaysToThreshold: Infinity, ratePerEffectiveDay: 0 };
  }
  const nextThreshold = REGEN_BREAKPOINTS.find((bp) => bp > I + SYMBIOTIC_EPSILON) ?? 1;
  const state = getCoreState(organ);
  const natRate = getNaturalRegenRateAt({
    integrity: I,
    rooted: state === 'rooted',
    compressed: isCoreCompressed(organ),
    maternalActivity,
    careKey,
  });
  const medRate = Math.max(0, Number(medRepairPerDay) || 0);
  const speed = Math.max(0, Number(gestationSpeed) || 0);
  const calRate = natRate * speed + medRate;
  const effRate = speed > 0 ? natRate + medRate / speed : natRate;
  const delta = nextThreshold - I;
  return {
    nextThreshold,
    effectiveDaysToThreshold: effRate > 0 ? delta / effRate : Infinity,
    calendarDaysToThreshold: calRate > 0 ? delta / calRate : Infinity,
    ratePerEffectiveDay: effRate,
    ratePerCalendarDay: calRate,
  };
}

/**
 * 精確分段推進共生核的自然修復與保胎藥修復（跨修復檔位、0.20 潰散線與 0.50 扎根線自動切點，
 * 單段快進與逐日／逐時推進等價，保留累積精度）。
 * medDays 省略時預設等於 effectiveDays；孕速為 0 且服保胎藥時可單獨傳入 effectiveDays = 0, medDays > 0。
 */
export function advanceCoreRegeneration({
  organ,
  effectiveDays = 0,
  medDays = null,
  medRepairPerDay = 0,
  maternalActivity = 1,
  careKey = DEFAULT_PRENATAL_CARE,
} = {}) {
  const effDays = Math.max(0, Number(effectiveDays) || 0);
  const drugDays = medDays === null || medDays === undefined ? effDays : Math.max(0, Number(medDays) || 0);
  const medRate = Math.max(0, Number(medRepairPerDay) || 0);
  const integrityBefore = normalizeIntegrity(organ?.integrity, 1);
  const pos = normalizeCorePosition(organ?.position);
  const stateBefore = getCoreState(organ);
  const rootedInitially = stateBefore === 'rooted';
  const compressedInitially = stateBefore !== 'collapsed' && isCoreCompressed(organ);

  let I = integrityBefore;
  let t = 0;
  let naturalGain = 0;
  let medGain = 0;
  const milestones = [];

  while (t < 1 - SYMBIOTIC_EPSILON && I < 1 - SYMBIOTIC_EPSILON) {
    const nextBp = REGEN_BREAKPOINTS.find((bp) => bp > I + SYMBIOTIC_EPSILON) ?? 1;
    // 潰散核恢復到 0.20 後先回游離（不自動扎根、無壓迫）
    const currentlyRooted = rootedInitially && I >= SYMBIOTIC_COLLAPSE_THRESHOLD - SYMBIOTIC_EPSILON;
    const currentlyCompressed = compressedInitially && I >= SYMBIOTIC_COLLAPSE_THRESHOLD - SYMBIOTIC_EPSILON;
    const natRate = getNaturalRegenRateAt({
      integrity: I,
      rooted: currentlyRooted,
      compressed: currentlyCompressed,
      maternalActivity,
      careKey,
    });
    const natSpan = natRate * effDays;
    const medSpan = medRate * drugDays;
    const totalSpan = natSpan + medSpan;
    if (!(totalSpan > SYMBIOTIC_EPSILON)) break;

    const dtNeed = (nextBp - I) / totalSpan;
    const dt = Math.min(1 - t, dtNeed);
    const dNat = natSpan * dt;
    const dMed = medSpan * dt;
    naturalGain += dNat;
    medGain += dMed;
    I = dtNeed <= 1 - t + SYMBIOTIC_EPSILON ? nextBp : I + dNat + dMed;
    t += dt;

    if (Math.abs(I - nextBp) <= 1e-11) {
      I = nextBp;
      milestones.push({
        threshold: nextBp,
        atFraction: Math.min(1, t),
        atEffectiveDays: Math.min(effDays, t * effDays),
        atMedDays: Math.min(drugDays, t * drugDays),
        recoveredFromCollapse: nextBp === SYMBIOTIC_COLLAPSE_THRESHOLD && integrityBefore < SYMBIOTIC_COLLAPSE_THRESHOLD,
      });
    }
  }

  const integrityAfter = normalizeIntegrity(I, integrityBefore);
  const nextFace = integrityAfter < SYMBIOTIC_COLLAPSE_THRESHOLD - SYMBIOTIC_EPSILON
    ? 'cavity'
    : (rootedInitially ? pos.face : 'cavity');
  const stateAfter = getCoreState({ integrity: integrityAfter, position: { ...pos, face: nextFace } });

  return {
    organId: organ?.id ?? null,
    integrityBefore,
    integrityAfter,
    totalGain: integrityAfter - integrityBefore,
    naturalGain,
    medGain,
    stateBefore,
    stateAfter,
    recoveredFromCollapse: stateBefore === 'collapsed' && stateAfter !== 'collapsed',
    milestones,
    nextPosition: { side: pos.side, height: pos.height, face: nextFace },
    clearCompressed: stateAfter === 'collapsed',
  };
}

/**
 * 計算單顆共生核的實際受損量：
 * - 鏡頭外例行事件：僅過勞／外傷（或明確標記 explicitCoreDamage）會傷核，並乘安胎檔位傷核倍率；關閉例行事件時歸零
 * - 明確劇情／玩家／LLM 確認的魔法或詛咒傷核：不乘安胎檔位倍率
 * - 所有實際外傷損耗均除以共核穩定倍率 K 一次
 */
export function calculateCoreDamage({
  organ,
  baseDamage = 0,
  isRoutine = false,
  routineEventsEnabled = true,
  careKey = DEFAULT_PRENATAL_CARE,
  eventKind = 'trauma',
  explicitCoreDamage = false,
} = {}) {
  const raw = Math.max(0, Number(baseDamage) || 0);
  if (!(raw > 0)) {
    return { eligible: false, damage: 0, careMultiplier: 1, stabilityK: 1 };
  }
  if (isRoutine) {
    if (!routineEventsEnabled) {
      return { eligible: false, damage: 0, careMultiplier: 1, stabilityK: 1, reason: 'routine_disabled' };
    }
    if (!explicitCoreDamage && !ROUTINE_DAMAGE_KINDS.has(String(eventKind || ''))) {
      return { eligible: false, damage: 0, careMultiplier: 1, stabilityK: 1, reason: 'non_organ_routine_kind' };
    }
  }
  const memberCount = Array.isArray(organ?.embryoIds) ? organ.embryoIds.length : 1;
  const stabilityK = getCoreStabilityMultiplier(memberCount);
  const careMultiplier = isRoutine ? getCoreCareFactors(careKey).routineDamage : 1;
  const damage = (raw * careMultiplier) / stabilityK;
  return { eligible: true, damage, careMultiplier, stabilityK };
}

/**
 * 批次結算單一事件對多顆共生核的受損（按實體核 ID 嚴格去重，絕不按受養胎數重扣）。
 * 跌破 0.20 時立即觸發潰散切點（解除扎根與壓迫、保留投影與連結）。
 */
export function applyCoreDamageBatch({
  organs = [],
  affectedOrganIds = null,
  affectedEmbryoIds = null,
  baseDamage = 0,
  isRoutine = false,
  routineEventsEnabled = true,
  careKey = DEFAULT_PRENATAL_CARE,
  eventKind = 'trauma',
  explicitCoreDamage = false,
} = {}) {
  const organIdSet = affectedOrganIds ? new Set(affectedOrganIds.map(Number)) : null;
  const embryoIdSet = affectedEmbryoIds ? new Set(affectedEmbryoIds.map(Number)) : null;
  const seen = new Set();
  const results = [];

  for (const organ of Array.isArray(organs) ? organs : []) {
    if (!organ || organ.kind !== 'amorphous' || organ.state === 'detached') continue;
    const id = Number(organ.id);
    if (seen.has(id)) continue;
    const ids = Array.isArray(organ.embryoIds) ? organ.embryoIds.map(Number) : [];
    const matched = (organIdSet && organIdSet.has(id))
      || (embryoIdSet && ids.some((eid) => embryoIdSet.has(eid)))
      || (!organIdSet && !embryoIdSet);
    if (!matched) continue;
    seen.add(id);

    const calc = calculateCoreDamage({
      organ,
      baseDamage,
      isRoutine,
      routineEventsEnabled,
      careKey,
      eventKind,
      explicitCoreDamage,
    });
    const before = normalizeIntegrity(organ.integrity, 1);
    const after = calc.eligible ? normalizeIntegrity(Math.max(0, before - calc.damage), 0) : before;
    const pos = normalizeCorePosition(organ.position);
    const collapsed = after < SYMBIOTIC_COLLAPSE_THRESHOLD - SYMBIOTIC_EPSILON;
    results.push({
      organId: id,
      eligible: calc.eligible,
      careMultiplier: calc.careMultiplier,
      stabilityK: calc.stabilityK,
      damage: before - after,
      rawDamage: calc.damage,
      integrityBefore: before,
      integrityAfter: after,
      collapsed,
      justCollapsed: collapsed && before >= SYMBIOTIC_COLLAPSE_THRESHOLD - SYMBIOTIC_EPSILON,
      nextPosition: collapsed ? { ...pos, face: 'cavity' } : pos,
      clearCompressed: collapsed,
    });
  }
  return results;
}

// ── 六小時限額、召喚、協助與取養共鳴 ────────────────

/** 故事分鐘對應的固定六小時區間編號（00／06／12／18 時起） */
export function getCoreQuotaWindow(storyMinutes) {
  return getKnockQuotaWindow(storyMinutes);
}

/**
 * 由既有事件紀錄核算某顆共生核在該六小時窗的已用與剩餘額度。
 * 透過同窗內事件（含 split／fuse 結構變更）的連通閉包追溯成員與核 ID，
 * 確保分裂後兩核共用原窗餘額、合流不重開已使用額度、修復與損耗不互相沖銷。
 */
export function getCoreWindowUsage(events = [], { windowId = 0, organId = null, memberIds = [] } = {}) {
  const win = Math.floor(Number(windowId) || 0);
  const inWindow = (Array.isArray(events) ? events : []).filter((ev) => {
    if (!ev) return false;
    const evWin = Number.isInteger(ev.windowId) ? ev.windowId : getCoreQuotaWindow(ev.minutesPassed ?? ev.atMinutes ?? 0);
    return evWin === win;
  });

  const organSet = new Set();
  if (organId !== null && organId !== undefined) organSet.add(Number(organId));
  const memberSet = new Set((Array.isArray(memberIds) ? memberIds : []).map(Number).filter(isPositiveInt));

  const eventOrgans = (ev) => {
    const out = [];
    if (ev.organId !== null && ev.organId !== undefined) out.push(Number(ev.organId));
    for (const key of ['fromOrganIds', 'toOrganIds', 'relatedOrganIds']) {
      if (Array.isArray(ev[key])) out.push(...ev[key].map(Number));
    }
    return out.filter(isPositiveInt);
  };
  const eventMembers = (ev) => {
    const out = [];
    if (isPositiveInt(Number(ev.actorId))) out.push(Number(ev.actorId));
    if (Array.isArray(ev.memberIds)) out.push(...ev.memberIds.map(Number));
    return out.filter(isPositiveInt);
  };

  let changed = true;
  while (changed) {
    changed = false;
    for (const ev of inWindow) {
      const oIds = eventOrgans(ev);
      const mIds = eventMembers(ev);
      const touches = oIds.some((id) => organSet.has(id)) || mIds.some((id) => memberSet.has(id));
      if (!touches) continue;
      for (const id of oIds) if (!organSet.has(id)) { organSet.add(id); changed = true; }
      for (const id of mIds) if (!memberSet.has(id)) { memberSet.add(id); changed = true; }
    }
  }

  let drawLossUsed = 0;
  let assistGainUsed = 0;
  let summonStepsUsed = 0;
  for (const ev of inWindow) {
    const oIds = eventOrgans(ev);
    const mIds = eventMembers(ev);
    const touches = oIds.some((id) => organSet.has(id)) || mIds.some((id) => memberSet.has(id));
    if (!touches) continue;
    if (ev.type === 'draw' || ev.kind === 'core_draw') drawLossUsed += Math.max(0, Number(ev.amount ?? ev.integrityLoss) || 0);
    if (ev.type === 'assist' || ev.kind === 'core_assist') assistGainUsed += Math.max(0, Number(ev.amount ?? ev.integrityGain) || 0);
    if (ev.type === 'summon' || ev.kind === 'core_summon') summonStepsUsed += Math.max(0, Number(ev.steps ?? ev.amount) || 0);
  }

  return {
    windowId: win,
    drawLossUsed,
    assistGainUsed,
    summonStepsUsed,
    remaining: {
      drawLoss: Math.max(0, SYMBIOTIC_WINDOW_QUOTAS.drawLoss - drawLossUsed),
      assistGain: Math.max(0, SYMBIOTIC_WINDOW_QUOTAS.assistGain - assistGainUsed),
      summonSteps: Math.max(0, SYMBIOTIC_WINDOW_QUOTAS.summonSteps - summonStepsUsed),
    },
    relatedOrganIds: [...organSet],
    relatedMemberIds: [...memberSet],
  };
}

/** 依完整度、附著面與平面距離由上而下分流共生核 knock 動作（不以舊版低完整度禁令阻擋救援） */
export function classifyCoreKnockAction({
  organ,
  actor,
  stage = '孕中期',
  nowMinutes = 0,
  knockReadyAt = 0,
} = {}) {
  if (!organ || organ.kind !== 'amorphous' || organ.state === 'detached') {
    return { ok: false, action: null, blocker: 'no_core' };
  }
  const actorId = Number(actor?.embryoId);
  const ids = Array.isArray(organ.embryoIds) ? organ.embryoIds.map(Number) : [];
  if (isPositiveInt(actorId) && ids.length > 0 && !ids.includes(actorId)) {
    return { ok: false, action: null, blocker: 'not_linked' };
  }
  if (isFirstTrimesterStage(stage) || isProdromalOrLaborStage(stage)) {
    return { ok: false, action: null, blocker: 'stage_disallowed' };
  }
  if (Number(nowMinutes) < Number(knockReadyAt || 0)) {
    return { ok: false, action: null, blocker: 'cooldown' };
  }

  const I = normalizeIntegrity(organ.integrity, 1);
  const state = getCoreState(organ);
  const pos = normalizeCorePosition(organ.position);
  const distance = getCorePlaneDistance(actor, pos);

  if (I < SYMBIOTIC_COLLAPSE_THRESHOLD - SYMBIOTIC_EPSILON) {
    return { ok: true, action: 'assist', blocker: null, distance, state };
  }
  if (I < SYMBIOTIC_DRAW_FLOOR - SYMBIOTIC_EPSILON) {
    if (state === 'free' && distance > 1) {
      return { ok: true, action: 'summon', blocker: null, distance, state };
    }
    return { ok: true, action: 'assist', blocker: null, distance, state };
  }
  if (distance > 1) {
    if (state === 'free') {
      return { ok: true, action: 'summon', blocker: null, distance, state };
    }
    return { ok: false, action: null, blocker: 'rooted_out_of_reach', distance, state };
  }
  return {
    ok: true,
    action: state === 'rooted' ? 'draw_rooted' : 'draw_free',
    blocker: null,
    distance,
    state,
  };
}

/** 反向協助再凝聚（h ≤ 20 僅微弱求援；受限幅或滿值截斷按實際恢復比例付費；無額外敲擊磨損） */
export function resolveCoreAssist({
  organ,
  actor,
  maternalActivity = 1,
  remainingAssistQuota = SYMBIOTIC_WINDOW_QUOTAS.assistGain,
} = {}) {
  const I = normalizeIntegrity(organ?.integrity, 1);
  const h = clamp(actor?.health, 0, 100, 50);
  if (h <= 20) {
    return {
      executed: true,
      pleaOnly: true,
      organId: organ?.id ?? null,
      actorId: actor?.embryoId ?? null,
      integrityBefore: I,
      integrityAfter: I,
      integrityGain: 0,
      healthBefore: h,
      healthAfter: h,
      healthCost: 0,
      recoveredFromCollapse: false,
    };
  }
  const V = clamp(h / 50, 0.2, 1, 0.2);
  const M = clamp(maternalActivity, 0.5, 1.25, 1);
  const requestedGain = 0.025 * V * M;
  const fullHealthCost = Math.min(0.5, h - 20);
  const room = Math.min(Math.max(0, Number(remainingAssistQuota) || 0), Math.max(0, 1 - I));
  const actualGain = Math.min(requestedGain, room);
  if (!(requestedGain > SYMBIOTIC_EPSILON) || !(actualGain > SYMBIOTIC_EPSILON)) {
    return {
      executed: false,
      pleaOnly: false,
      organId: organ?.id ?? null,
      actorId: actor?.embryoId ?? null,
      integrityBefore: I,
      integrityAfter: I,
      integrityGain: 0,
      healthBefore: h,
      healthAfter: h,
      healthCost: 0,
      recoveredFromCollapse: false,
    };
  }
  const payRatio = actualGain / requestedGain;
  const healthCost = fullHealthCost * payRatio;
  const integrityAfter = normalizeIntegrity(I + actualGain, I);
  const healthAfter = clamp(h - healthCost, 0, 100, 0);
  return {
    executed: true,
    pleaOnly: false,
    organId: organ?.id ?? null,
    actorId: actor?.embryoId ?? null,
    integrityBefore: I,
    integrityAfter,
    integrityGain: integrityAfter - I,
    healthBefore: h,
    healthAfter,
    healthCost: h - healthAfter,
    payRatio,
    recoveredFromCollapse: I < SYMBIOTIC_COLLAPSE_THRESHOLD - SYMBIOTIC_EPSILON
      && integrityAfter >= SYMBIOTIC_COLLAPSE_THRESHOLD - SYMBIOTIC_EPSILON,
  };
}

/** 主動召喚游離核一格（多胎同輪召喚合併選向一次，各召喚者 Wᵢ 暫乘 2，不耗核、不補血、不扣母體需求） */
export function resolveCoreSummon({
  organ,
  members = [],
  summonerIds = [],
  remainingSummonSteps = SYMBIOTIC_WINDOW_QUOTAS.summonSteps,
  random = Math.random,
} = {}) {
  const pos = normalizeCorePosition(organ?.position);
  const state = getCoreState(organ);
  const stepsAvail = Math.max(0, Math.floor(Number(remainingSummonSteps) || 0));
  if (state !== 'free' || stepsAvail < 1 || !summonerIds.length) {
    return {
      executed: false,
      moved: false,
      organId: organ?.id ?? null,
      positionBefore: pos,
      positionAfter: pos,
      stepsUsed: 0,
      blocker: state !== 'free' ? 'not_free' : stepsAvail < 1 ? 'quota_exhausted' : 'no_summoner',
    };
  }
  const choice = chooseCoreTargetPosition({ position: pos, members, summonedIds: summonerIds, random });
  return {
    executed: choice.moved,
    moved: choice.moved,
    organId: organ?.id ?? null,
    positionBefore: pos,
    positionAfter: choice.position,
    stepsUsed: choice.moved ? 1 : 0,
    cost: choice.cost,
  };
}

/**
 * 取養共鳴（游離共鳴／扎根刺激），支援單胎或共核多胎同輪同時請求按請求比例分攤。
 * 嚴守 0.40 完整度保護線與六小時 0.05 取養上限，不重複套用舊版 KNOCK_HEALTH 或份額轉移。
 * requests: [{ embryoId, health, fetusDemand }]
 */
export function resolveCoreDrawResonance({
  organ,
  requests = [],
  remainingDrawQuota = SYMBIOTIC_WINDOW_QUOTAS.drawLoss,
} = {}) {
  const I = normalizeIntegrity(organ?.integrity, 1);
  const state = getCoreState(organ);
  const availableLoss = Math.min(Math.max(0, Number(remainingDrawQuota) || 0), Math.max(0, I - SYMBIOTIC_DRAW_FLOOR));
  const list = Array.isArray(requests) ? requests : [];

  if (state === 'collapsed' || !(availableLoss > SYMBIOTIC_EPSILON) || !list.length) {
    return {
      executed: false,
      organId: organ?.id ?? null,
      state,
      integrityBefore: I,
      integrityAfter: I,
      totalLoss: 0,
      allocations: list.map((req) => ({
        embryoId: req.embryoId,
        executed: false,
        healthGain: 0,
        integrityLoss: 0,
        maternalNeedCost: 0,
        scale: 0,
      })),
    };
  }

  const rooted = state === 'rooted';
  const healthCoeff = rooted ? 2.0 : 1.5;
  const lossCoeff = rooted ? 0.015 : 0.02;
  const needCoeff = rooted ? 8 : 6;

  const prepared = list.map((req) => {
    const Q = clamp(req?.fetusDemand ?? req?.demand ?? 1, 0.25, 4, 1);
    const h = clamp(req?.health, 0, 100, 50);
    const reqHealth = healthCoeff * Q * I;
    const reqLoss = lossCoeff * Q;
    const reqNeed = needCoeff * Q;
    const healthRoom = Math.max(0, 100 - h);
    const indivScale = reqHealth > SYMBIOTIC_EPSILON && reqLoss > SYMBIOTIC_EPSILON && healthRoom > SYMBIOTIC_EPSILON
      ? Math.min(1, healthRoom / reqHealth)
      : 0;
    return {
      embryoId: req.embryoId,
      healthBefore: h,
      reqHealth,
      reqLoss,
      reqNeed,
      indivScale,
      effLoss: reqLoss * indivScale,
    };
  });

  const sumEffLoss = prepared.reduce((sum, item) => sum + item.effLoss, 0);
  if (!(sumEffLoss > SYMBIOTIC_EPSILON)) {
    return {
      executed: false,
      organId: organ?.id ?? null,
      state,
      integrityBefore: I,
      integrityAfter: I,
      totalLoss: 0,
      allocations: prepared.map((item) => ({
        embryoId: item.embryoId,
        executed: false,
        healthGain: 0,
        integrityLoss: 0,
        maternalNeedCost: 0,
        scale: 0,
      })),
    };
  }

  const groupScale = sumEffLoss > availableLoss ? availableLoss / sumEffLoss : 1;
  let totalLoss = 0;
  const allocations = prepared.map((item) => {
    const scale = item.indivScale * groupScale;
    const healthGain = item.reqHealth * scale;
    const integrityLoss = item.reqLoss * scale;
    const maternalNeedCost = item.reqNeed * scale;
    totalLoss += integrityLoss;
    return {
      embryoId: item.embryoId,
      executed: scale > SYMBIOTIC_EPSILON,
      healthBefore: item.healthBefore,
      healthAfter: clamp(item.healthBefore + healthGain, 0, 100, item.healthBefore),
      healthGain,
      integrityLoss,
      maternalNeedCost,
      scale,
    };
  });

  const integrityAfter = normalizeIntegrity(Math.max(SYMBIOTIC_DRAW_FLOOR, I - totalLoss), I);
  return {
    executed: totalLoss > SYMBIOTIC_EPSILON,
    organId: organ?.id ?? null,
    state,
    integrityBefore: I,
    integrityAfter,
    totalLoss: I - integrityAfter,
    allocations,
  };
}

// ── 寄附 ─────────────────────────────────────────────

/**
 * 計算單一來源在當段可供寄附的總上限（以標準胎日計；卵黃另附卵黃量）。
 * 排除子宮乳、伴生卵、已耗盡／已孵出卵黃、硬殼蛋（M ≥ 0.80）與已潰散共生核。
 */
export function getParasitismSourceAvailability(source, { sourceDays = 1 } = {}) {
  if (!source || source.state === 'detached' || source.state === 'depleted') {
    return { eligible: false, kind: source?.kind ?? null, availableSupply: 0, availableYolk: 0, memberSpares: [] };
  }
  const kind = String(source.kind || '');
  if (!['placenta', 'yolk', 'amorphous'].includes(kind)) {
    return { eligible: false, kind, availableSupply: 0, availableYolk: 0, memberSpares: [] };
  }

  if (kind === 'placenta') {
    const members = Array.isArray(source.members) ? source.members : null;
    const Xs = members
      ? members.reduce((s, m) => s + Math.max(0, Number(m.supplyAmount ?? m.supply) || 0), 0)
      : Math.max(0, Number(source.totalSupply ?? source.supplyAmount ?? source.supply) || 0);
    const Ds = members
      ? members.reduce((s, m) => s + Math.max(0, Number(m.demand) || 0), 0)
      : Math.max(0, Number(source.totalDemand ?? source.demand) || 0);
    const memberSpares = members
      ? members.map((m) => {
        const xm = Math.max(0, Number(m.supplyAmount ?? m.supply) || 0);
        const dm = Math.max(0, Number(m.demand) || 0);
        return { embryoId: m.embryoId, spare: Math.max(0, xm - 0.7 * dm), supply: xm, demand: dm };
      })
      : [];
    const sumMemberSpares = members ? memberSpares.reduce((s, item) => s + item.spare, 0) : Infinity;
    const totalSpare = Math.max(0, Xs - 0.7 * Ds);
    const availableSupply = Math.min(totalSpare, 0.15 * Xs, sumMemberSpares);
    return { eligible: true, kind, availableSupply, availableYolk: 0, memberSpares };
  }

  if (kind === 'yolk') {
    if (source.hatched) {
      return { eligible: false, kind, availableSupply: 0, availableYolk: 0, memberSpares: [], reason: 'hatched' };
    }
    const isShelledEgg = source.embryoType === '卵生' || source.embryoType === '胎转卵生' || source.embryoType === '胎轉卵生'
      || Number.isFinite(Number(source.shellMaturity));
    const maturity = Number.isFinite(Number(source.shellMaturity)) ? Number(source.shellMaturity) : 0;
    if (isShelledEgg && maturity >= 0.8 - SYMBIOTIC_EPSILON) {
      return { eligible: false, kind, availableSupply: 0, availableYolk: 0, memberSpares: [], reason: 'hard_shell' };
    }
    const days = Math.max(0, Number(source.days ?? sourceDays) || 0);
    const reserve = clamp(source.reserve, 0, 1, 0);
    const n = Math.max(1, Array.isArray(source.embryoIds) ? source.embryoIds.length : (Number(source.memberCount) || 1));
    const availableYolk = Math.min(SYMBIOTIC_YOLK_UNIT * 0.15 * days, Math.max(0, reserve - 0.2) * n);
    return {
      eligible: true,
      kind,
      availableSupply: availableYolk / SYMBIOTIC_YOLK_UNIT,
      availableYolk,
      memberCount: n,
      reserve,
      memberSpares: [],
    };
  }

  // kind === 'amorphous'（核間共鳴）：僅限未潰散共生核的原有超額（> 100%）
  if (getCoreState(source) === 'collapsed') {
    return { eligible: false, kind, availableSupply: 0, availableYolk: 0, memberSpares: [], reason: 'collapsed' };
  }
  const members = Array.isArray(source.members) ? source.members : null;
  const Xs = members
    ? members.reduce((s, m) => s + Math.max(0, Number(m.supplyAmount ?? m.supply) || 0), 0)
    : Math.max(0, Number(source.totalSupply ?? source.supplyAmount ?? source.supply) || 0);
  const Ds = members
    ? members.reduce((s, m) => s + Math.max(0, Number(m.demand) || 0), 0)
    : Math.max(0, Number(source.totalDemand ?? source.demand) || 0);
  const memberSpares = members
    ? members.map((m) => {
      const xm = Math.max(0, Number(m.supplyAmount ?? m.supply) || 0);
      const dm = Math.max(0, Number(m.demand) || 0);
      return { embryoId: m.embryoId, spare: Math.max(0, xm - dm), supply: xm, demand: dm };
    })
    : [];
  const sumMemberSpares = members ? memberSpares.reduce((s, item) => s + item.spare, 0) : Infinity;
  const availableSupply = Math.min(Math.max(0, Xs - Ds), sumMemberSpares);
  return { eligible: true, kind, availableSupply, availableYolk: 0, memberSpares };
}

/**
 * 從同投影的合法寄附來源中以決定性規則選出最多一個目標。
 * 若呼叫端明確指定 explicitTargetId，直接採認該合法目標（零額度絕不改搶下一個）。
 */
export function selectParasitismTarget({
  core,
  sources = [],
  days = 1,
  explicitTargetId = null,
  selectTarget = null,
} = {}) {
  const coreId = Number(core?.id ?? core?.organId);
  const corePos = normalizeCorePosition(core?.position);
  const candidates = [];

  for (const source of Array.isArray(sources) ? sources : []) {
    const sId = Number(source?.id ?? source?.organId);
    if (!isPositiveInt(sId) || sId === coreId) continue;
    if (getPositionPlaneDistance(corePos, source) !== 0) continue;
    const avail = getParasitismSourceAvailability(source, { sourceDays: source.days ?? days });
    if (!avail.eligible) continue;
    candidates.push({ source, organId: sId, availability: avail });
  }

  if (!candidates.length) return null;

  if (explicitTargetId !== null && explicitTargetId !== undefined) {
    const targetId = Number(explicitTargetId);
    return candidates.find((c) => c.organId === targetId) || null;
  }

  if (typeof selectTarget === 'function') {
    const picked = selectTarget(core, candidates);
    if (!picked) return null;
    const pickedId = Number(picked?.organId ?? picked?.id ?? picked);
    return candidates.find((c) => c.organId === pickedId) || null;
  }

  const kindRank = (kind) => {
    const idx = PARASITISM_SOURCE_PRIORITY.indexOf(kind);
    return idx >= 0 ? idx : 99;
  };
  const sorted = [...candidates].sort((a, b) => {
    const aHas = a.availability.availableSupply > SYMBIOTIC_EPSILON ? 0 : 1;
    const bHas = b.availability.availableSupply > SYMBIOTIC_EPSILON ? 0 : 1;
    if (aHas !== bHas) return aHas - bHas;
    const kDiff = kindRank(a.availability.kind) - kindRank(b.availability.kind);
    if (kDiff !== 0) return kDiff;
    const availDiff = b.availability.availableSupply - a.availability.availableSupply;
    if (Math.abs(availDiff) > 1e-9) return availDiff;
    return a.organId - b.organId;
  });
  return sorted[0];
}

function distributeCoreGainToMembers(members = [], totalGain = 0) {
  const gains = members.map(() => 0);
  let left = Math.max(0, Number(totalGain) || 0);
  if (!members.length || !(left > SYMBIOTIC_EPSILON)) return gains;

  const shares = members.map((m) => {
    const val = Number(m?.supplyShare);
    return Number.isFinite(val) && val > 0 ? val : 1 / members.length;
  });
  const roomOf = (i) => {
    const d = Math.max(0, Number(members[i]?.demand) || 0);
    const x = Math.max(0, Number(members[i]?.supplyAmount ?? members[i]?.supply) || 0);
    return Math.max(0, d - x - gains[i]);
  };

  for (let round = 0; round < members.length + 2 && left > SYMBIOTIC_EPSILON; round += 1) {
    const open = members.map((_, i) => i).filter((i) => roomOf(i) > SYMBIOTIC_EPSILON);
    if (!open.length) break;
    const sumW = open.reduce((s, i) => s + shares[i], 0);
    let used = 0;
    for (const i of open) {
      const w = sumW > 0 ? shares[i] / sumW : 1 / open.length;
      const take = Math.min(roomOf(i), left * w);
      gains[i] += take;
      used += take;
    }
    left -= used;
    if (!(used > SYMBIOTIC_EPSILON)) break;
  }
  return gains;
}

/**
 * 統籌當段全部共生核的寄附結算（讀同一份寄附前快照、每核最多選一來源、
 * 多核競爭同一來源按請求比例分配同一上限、零額度不改搶下一個、轉入量當段不得再轉送）。
 */
export function resolveCoreParasitism({
  cores = [],
  sources = [],
  days = 1,
  inLaborOrProdromal = false,
  stage = '',
  explicitTargets = null,
  selectTarget = null,
} = {}) {
  if (inLaborOrProdromal || isProdromalOrLaborStage(stage)) {
    return { transfers: [], coreAdjustments: [], sourceAdjustments: [] };
  }

  const spanDays = Math.max(0, Number(days) || 0);
  const requestsBySource = new Map();
  const seenCorePairs = new Set();
  const recipientCoreIds = new Set();

  // 先建立所有具缺口的候選受方核，並依穩定順序（organId 升冪）鎖定單一目標
  const sortedCores = [...(Array.isArray(cores) ? cores : [])].sort(
    (a, b) => (Number(a?.id ?? a?.organId) || 0) - (Number(b?.id ?? b?.organId) || 0),
  );

  for (const core of sortedCores) {
    const coreId = Number(core?.id ?? core?.organId);
    if (!isPositiveInt(coreId)) continue;
    const state = getCoreState(core);
    const I = normalizeIntegrity(core?.integrity, 1);
    if (state !== 'free' || I < SYMBIOTIC_DRAW_FLOOR - SYMBIOTIC_EPSILON || isCoreCompressed(core)) continue;

    const members = Array.isArray(core.members) ? core.members : [];
    const D = members.length
      ? members.reduce((s, m) => s + Math.max(0, Number(m.demand) || 0), 0)
      : Math.max(0, Number(core.totalDemand ?? core.demand) || 0);
    const X = members.length
      ? members.reduce((s, m) => s + Math.max(0, Number(m.supplyAmount ?? m.supply) || 0), 0)
      : Math.max(0, Number(core.totalSupply ?? core.supplyAmount ?? core.supply) || 0);
    const G = Math.max(0, D - X);
    if (!(D > SYMBIOTIC_EPSILON) || !(G > SYMBIOTIC_EPSILON)) continue;

    const explicitTargetId = explicitTargets instanceof Map
      ? explicitTargets.get(coreId)
      : explicitTargets && typeof explicitTargets === 'object'
        ? explicitTargets[coreId]
        : null;

    const picked = selectParasitismTarget({
      core,
      sources,
      days: core.days ?? spanDays,
      explicitTargetId,
      selectTarget,
    });
    if (!picked) continue;

    // 核間共鳴按無序器官 ID 配對一次，且受方核不得同時作為他核之來源
    if (picked.availability.kind === 'amorphous') {
      const pairKey = `${Math.min(coreId, picked.organId)}:${Math.max(coreId, picked.organId)}`;
      if (seenCorePairs.has(pairKey)) continue;
      seenCorePairs.add(pairKey);
    }

    const L = clamp(1 - X / D, 0, 1, 0);
    const P = I * (0.5 + 0.5 * L);
    const coreDays = Math.max(0, Number(core.days ?? spanDays) || 0);

    let reqSupply = 0;
    let reqYolk = 0;
    if (picked.availability.kind === 'placenta') {
      reqSupply = Math.min(0.2 * D * P, G);
    } else if (picked.availability.kind === 'yolk') {
      const deficitYolk = G * SYMBIOTIC_YOLK_UNIT;
      reqYolk = Math.min(SYMBIOTIC_YOLK_UNIT * 0.15 * P * coreDays, deficitYolk);
      reqSupply = reqYolk / SYMBIOTIC_YOLK_UNIT;
    } else if (picked.availability.kind === 'amorphous') {
      reqSupply = Math.min(0.2 * D, G);
    }

    if (!(reqSupply > SYMBIOTIC_EPSILON)) continue;

    recipientCoreIds.add(coreId);
    if (!requestsBySource.has(picked.organId)) {
      requestsBySource.set(picked.organId, {
        source: picked.source,
        availability: picked.availability,
        requests: [],
      });
    }
    requestsBySource.get(picked.organId).requests.push({
      core,
      coreId,
      members,
      D,
      X,
      G,
      L,
      P,
      reqSupply,
      reqYolk,
    });
  }

  const transfers = [];
  const coreAdjustments = [];
  const sourceAdjustments = [];

  for (const [sourceId, bucket] of requestsBySource.entries()) {
    const { source, availability, requests } = bucket;
    // 防連鎖轉送：若來源本身是本輪受方核，可供量強制歸零
    const availSupply = recipientCoreIds.has(sourceId) ? 0 : availability.availableSupply;
    const availYolk = recipientCoreIds.has(sourceId) ? 0 : availability.availableYolk;

    const sumReqSupply = requests.reduce((s, r) => s + r.reqSupply, 0);
    const sumReqYolk = requests.reduce((s, r) => s + r.reqYolk, 0);

    const scale = availability.kind === 'yolk'
      ? (sumReqYolk > SYMBIOTIC_EPSILON ? Math.min(1, availYolk / sumReqYolk) : 0)
      : (sumReqSupply > SYMBIOTIC_EPSILON ? Math.min(1, availSupply / sumReqSupply) : 0);

    let totalDeductedSupply = 0;
    let totalDeductedYolk = 0;

    for (const req of requests) {
      const rawAllocatedYolk = availability.kind === 'yolk' ? req.reqYolk * scale : 0;
      const rawAllocatedSupply = availability.kind === 'yolk'
        ? rawAllocatedYolk / SYMBIOTIC_YOLK_UNIT
        : req.reqSupply * scale;

      const memberGains = distributeCoreGainToMembers(req.members, rawAllocatedSupply);
      const actualDistributed = req.members.length
        ? memberGains.reduce((s, g) => s + g, 0)
        : rawAllocatedSupply;
      const actualYolk = availability.kind === 'yolk' ? actualDistributed * SYMBIOTIC_YOLK_UNIT : 0;

      totalDeductedSupply += actualDistributed;
      totalDeductedYolk += actualYolk;

      transfers.push({
        coreId: req.coreId,
        sourceOrganId: sourceId,
        sourceKind: availability.kind,
        requestedSupply: req.reqSupply,
        allocatedSupply: actualDistributed,
        allocatedYolk: actualYolk,
        scale,
      });

      coreAdjustments.push({
        coreId: req.coreId,
        sourceOrganId: sourceId,
        sourceKind: availability.kind,
        supplyGain: actualDistributed,
        memberGains: req.members.map((m, idx) => ({
          embryoId: m.embryoId,
          supplyGain: memberGains[idx],
        })),
      });
    }

    // 來源扣量：胎盤與核間共鳴按成員餘量比例扣，卵黃按總扣量 / n 扣標準化存量
    if (availability.kind === 'yolk') {
      const n = availability.memberCount || 1;
      const reserveLoss = totalDeductedYolk / n;
      sourceAdjustments.push({
        sourceOrganId: sourceId,
        sourceKind: 'yolk',
        supplyDeducted: totalDeductedSupply,
        yolkDeducted: totalDeductedYolk,
        reserveBefore: availability.reserve,
        reserveDelta: -reserveLoss,
        reserveAfter: Math.max(0.2, availability.reserve - reserveLoss),
        memberDeductions: [],
      });
    } else {
      const spares = availability.memberSpares || [];
      const sumSpare = spares.reduce((s, item) => s + item.spare, 0);
      const memberDeductions = spares.map((item) => ({
        embryoId: item.embryoId,
        supplyDeducted: sumSpare > SYMBIOTIC_EPSILON ? totalDeductedSupply * (item.spare / sumSpare) : 0,
      }));
      sourceAdjustments.push({
        sourceOrganId: sourceId,
        sourceKind: availability.kind,
        supplyDeducted: totalDeductedSupply,
        yolkDeducted: 0,
        reserveDelta: 0,
        memberDeductions,
      });
    }
  }

  return { transfers, coreAdjustments, sourceAdjustments };
}

// ── 合流與分裂 ───────────────────────────────────────

/** 檢查某顆核或其成員於同故事日是否已做過自主移動／扎根／脫離（換 ID 不重開當日自主額度） */
export function hasCoreDailyDecisionInDay(events = [], { storyDay = 0, organId = null, memberIds = [] } = {}) {
  const day = Math.floor(Number(storyDay) || 0);
  const inDay = (Array.isArray(events) ? events : []).filter((ev) => {
    if (!ev) return false;
    const evDay = Number.isInteger(ev.storyDay) ? ev.storyDay : Math.floor((Number(ev.minutesPassed ?? ev.atMinutes) || 0) / 1440);
    return evDay === day;
  });
  const organSet = new Set();
  if (organId !== null && organId !== undefined) organSet.add(Number(organId));
  const memberSet = new Set((Array.isArray(memberIds) ? memberIds : []).map(Number).filter(isPositiveInt));
  const getOrgans = (ev) => {
    const out = [];
    if (ev.organId !== null && ev.organId !== undefined) out.push(Number(ev.organId));
    for (const key of ['fromOrganIds', 'toOrganIds', 'relatedOrganIds']) {
      if (Array.isArray(ev[key])) out.push(...ev[key].map(Number));
    }
    return out.filter(isPositiveInt);
  };
  const getMembers = (ev) => (Array.isArray(ev.memberIds) ? ev.memberIds.map(Number).filter(isPositiveInt) : []);
  let changed = true;
  while (changed) {
    changed = false;
    for (const ev of inDay) {
      const oIds = getOrgans(ev);
      const mIds = getMembers(ev);
      if (!oIds.some((id) => organSet.has(id)) && !mIds.some((id) => memberSet.has(id))) continue;
      for (const id of oIds) if (!organSet.has(id)) { organSet.add(id); changed = true; }
      for (const id of mIds) if (!memberSet.has(id)) { memberSet.add(id); changed = true; }
    }
  }
  const decisionTypes = new Set(['daily_decision', 'core_daily_decision', 'drift', 'root', 'detach']);
  return inDay.some((ev) => {
    const type = String(ev.type || ev.kind || '');
    if (!decisionTypes.has(type)) return false;
    return getOrgans(ev).some((id) => organSet.has(id)) || getMembers(ev).some((id) => memberSet.has(id));
  });
}

/** 檢查同一故事日內是否有成員已成功合流或分裂，或本輪核已發生結構變更 */
export function hasRecentStructuralChange(events = [], {
  storyDay = 0,
  memberIds = [],
  organIds = [],
  changedOrganIdsThisTurn = null,
} = {}) {
  const turnSet = changedOrganIdsThisTurn instanceof Set
    ? changedOrganIdsThisTurn
    : new Set(Array.isArray(changedOrganIdsThisTurn) ? changedOrganIdsThisTurn.map(Number) : []);
  if (organIds.some((id) => turnSet.has(Number(id)))) return true;

  const day = Math.floor(Number(storyDay) || 0);
  const memberSet = new Set(memberIds.map(Number).filter(isPositiveInt));
  for (const ev of Array.isArray(events) ? events : []) {
    if (!ev || (ev.type !== 'fuse' && ev.type !== 'split' && ev.kind !== 'core_fuse' && ev.kind !== 'core_split')) continue;
    const evDay = Number.isInteger(ev.storyDay) ? ev.storyDay : Math.floor((Number(ev.minutesPassed ?? ev.atMinutes) || 0) / 1440);
    if (evDay !== day) continue;
    const evMembers = Array.isArray(ev.memberIds) ? ev.memberIds.map(Number) : [];
    if (evMembers.some((id) => memberSet.has(id))) return true;
  }
  return false;
}

/** 檢查兩顆共生核是否符合合流資格 */
export function getCoreFusionEligibility({
  coreA,
  coreB,
  inLaborOrProdromal = false,
  stage = '',
  sameDayEvents = [],
  storyDay = 0,
  changedOrganIdsThisTurn = null,
} = {}) {
  if (!coreA || !coreB || coreA.kind !== 'amorphous' || coreB.kind !== 'amorphous') {
    return { eligible: false, reason: 'invalid_core' };
  }
  if (Number(coreA.id) === Number(coreB.id)) {
    return { eligible: false, reason: 'same_core' };
  }
  if (inLaborOrProdromal || isProdromalOrLaborStage(stage)) {
    return { eligible: false, reason: 'labor_stage' };
  }
  if (getCoreState(coreA) !== 'free' || getCoreState(coreB) !== 'free') {
    return { eligible: false, reason: 'not_free' };
  }
  if (isCoreCompressed(coreA) || isCoreCompressed(coreB)) {
    return { eligible: false, reason: 'compressed' };
  }
  const I1 = normalizeIntegrity(coreA.integrity, 1);
  const I2 = normalizeIntegrity(coreB.integrity, 1);
  if (I1 < SYMBIOTIC_FUSE_MIN_INTEGRITY - SYMBIOTIC_EPSILON || I2 < SYMBIOTIC_FUSE_MIN_INTEGRITY - SYMBIOTIC_EPSILON) {
    return { eligible: false, reason: 'low_integrity' };
  }
  const idsA = (Array.isArray(coreA.embryoIds) ? coreA.embryoIds : []).map(Number).filter(isPositiveInt);
  const idsB = (Array.isArray(coreB.embryoIds) ? coreB.embryoIds : []).map(Number).filter(isPositiveInt);
  if (!idsA.length || !idsB.length) {
    return { eligible: false, reason: 'empty_members' };
  }
  const setA = new Set(idsA);
  if (idsB.some((id) => setA.has(id))) {
    return { eligible: false, reason: 'duplicate_members' };
  }
  const distance = getPositionPlaneDistance(coreA.position, coreB.position);
  if (distance > 1) {
    return { eligible: false, reason: 'too_far', distance };
  }
  if (hasRecentStructuralChange(sameDayEvents, {
    storyDay,
    memberIds: [...idsA, ...idsB],
    organIds: [coreA.id, coreB.id],
    changedOrganIdsThisTurn,
  })) {
    return { eligible: false, reason: 'daily_or_turn_limit' };
  }
  return { eligible: true, reason: null, distance, sameCell: distance === 0 };
}

/** 合流率 = clamp(0.10 + 0.40 × (I₁ + I₂)/2 + 0.20 × M + (同格 ? 0.15 : 0) − 0.30 × |I₁ − I₂|, 0.10, 0.90) */
export function getCoreFusionChance({ coreA, coreB, maternalActivity = 1 } = {}) {
  const I1 = normalizeIntegrity(coreA?.integrity, 1);
  const I2 = normalizeIntegrity(coreB?.integrity, 1);
  const M = clamp(maternalActivity, 0.5, 1.25, 1);
  const sameCell = getPositionPlaneDistance(coreA?.position, coreB?.position) === 0;
  return clamp(
    0.1 + 0.4 * ((I1 + I2) / 2) + 0.2 * M + (sameCell ? 0.15 : 0) - 0.3 * Math.abs(I1 - I2),
    0.1,
    0.9,
    0.1,
  );
}

/**
 * 結算兩顆游離共生核合流（守恆 Σ(E × I × n)，維持份額下限與正規化，不贈送額外養分或修復）。
 * 單純重疊不呼叫此函式，須由共同呼喚、手足合作或明確劇情事件觸發。
 */
export function resolveCoreFusion({
  coreA,
  coreB,
  membersA = [],
  membersB = [],
  maternalActivity = 1,
  inLaborOrProdromal = false,
  stage = '',
  sameDayEvents = [],
  storyDay = 0,
  windowId = null,
  changedOrganIdsThisTurn = null,
  newOrganId = null,
  forceSuccess = false,
  random = Math.random,
} = {}) {
  const check = getCoreFusionEligibility({
    coreA,
    coreB,
    inLaborOrProdromal,
    stage,
    sameDayEvents,
    storyDay,
    changedOrganIdsThisTurn,
  });
  if (!check.eligible) {
    return { ok: false, fused: false, reason: check.reason, chance: 0 };
  }

  const chance = getCoreFusionChance({ coreA, coreB, maternalActivity });
  if (!forceSuccess && random() >= chance) {
    return { ok: true, fused: false, reason: 'roll_failed', chance };
  }

  const idsA = [...new Set(coreA.embryoIds.map(Number).filter(isPositiveInt))];
  const idsB = [...new Set(coreB.embryoIds.map(Number).filter(isPositiveInt))];
  const n1 = idsA.length;
  const n2 = idsB.length;
  const nNew = n1 + n2;

  const I1 = normalizeIntegrity(coreA.integrity, 1);
  const I2 = normalizeIntegrity(coreB.integrity, 1);
  const E1 = normalizeEfficiency(coreA.efficiency, 1);
  const E2 = normalizeEfficiency(coreB.efficiency, 1);

  const weightedI = I1 * n1 + I2 * n2;
  const newIntegrity = weightedI / nNew;
  const newEfficiency = weightedI > SYMBIOTIC_EPSILON
    ? (E1 * I1 * n1 + E2 * I2 * n2) / weightedI
    : (E1 * n1 + E2 * n2) / nNew;

  const mapA = new Map((Array.isArray(membersA) ? membersA : []).map((m) => [Number(m.embryoId), m]));
  const mapB = new Map((Array.isArray(membersB) ? membersB : []).map((m) => [Number(m.embryoId), m]));

  const normalizeGroupShares = (ids, memberMap) => {
    if (ids.length === 1) return [1];
    const raw = ids.map((id) => {
      const s = Number(memberMap.get(id)?.supplyShare);
      return Number.isFinite(s) && s > 0 ? s : 1 / ids.length;
    });
    const sum = raw.reduce((a, b) => a + b, 0);
    return sum > 0 ? raw.map((v) => v / sum) : ids.map(() => 1 / ids.length);
  };

  const sharesA = normalizeGroupShares(idsA, mapA);
  const sharesB = normalizeGroupShares(idsB, mapB);
  const mergedIds = [...idsA, ...idsB];
  const rawNewShares = [
    ...sharesA.map((s) => (s * n1) / nNew),
    ...sharesB.map((s) => (s * n2) / nNew),
  ];
  const finalShares = applyShareFloor(rawNewShares, getSupplyShareFloor(nNew));

  const posA = normalizeCorePosition(coreA.position);
  const posB = normalizeCorePosition(coreB.position);
  const pickA = n1 > n2 || (n1 === n2 && (I1 * n1 > I2 * n2 || (I1 * n1 === I2 * n2 && Number(coreA.id) <= Number(coreB.id))));
  const chosenPos = check.sameCell ? posA : (pickA ? posA : posB);

  const survivedId = isPositiveInt(Number(newOrganId))
    ? Number(newOrganId)
    : Math.min(Number(coreA.id), Number(coreB.id));
  const removedOrganIds = [Number(coreA.id), Number(coreB.id)].filter((id) => id !== survivedId);

  const mergedOrgan = {
    id: survivedId,
    kind: 'amorphous',
    embryoIds: mergedIds,
    state: 'active',
    position: { side: chosenPos.side, height: chosenPos.height, face: 'cavity' },
    integrity: normalizeIntegrity(newIntegrity, 1),
    efficiency: newEfficiency,
  };

  const memberUpdates = mergedIds.map((embryoId, idx) => ({
    embryoId,
    nutrientId: survivedId,
    supplyShare: finalShares[idx],
  }));

  return {
    ok: true,
    fused: true,
    reason: null,
    chance,
    mergedOrgan,
    removedOrganIds,
    memberUpdates,
    blockedFromRooting: true,
    eventRecord: {
      type: 'fuse',
      storyDay: Math.floor(Number(storyDay) || 0),
      ...(windowId !== null && windowId !== undefined ? { windowId: Math.floor(Number(windowId)) } : {}),
      fromOrganIds: [Number(coreA.id), Number(coreB.id)],
      toOrganIds: [survivedId],
      memberIds: mergedIds,
    },
  };
}

/** 取得單一事件多因分裂觸發中的最高基礎率 */
export function getSplitTriggerBaseRate(triggers) {
  const list = Array.isArray(triggers) ? triggers : triggers ? [triggers] : [];
  let bestRate = 0;
  let topTrigger = null;
  for (const trigger of list) {
    const key = String(trigger || '');
    const rate = SYMBIOTIC_SPLIT_TRIGGER_RATES[key] || 0;
    if (rate > bestRate) {
      bestRate = rate;
      topTrigger = key;
    }
  }
  return { baseRate: bestRate, topTrigger };
}

/** 檢查共生核是否符合分裂資格 */
export function getCoreSplitEligibility({
  organ,
  members = [],
  triggers = [],
  inLaborOrProdromal = false,
  stage = '',
  sameDayEvents = [],
  storyDay = 0,
  changedOrganIdsThisTurn = null,
} = {}) {
  if (!organ || organ.kind !== 'amorphous' || organ.state === 'detached') {
    return { eligible: false, reason: 'invalid_core', baseRate: 0, topTrigger: null };
  }
  if (inLaborOrProdromal || isProdromalOrLaborStage(stage)) {
    return { eligible: false, reason: 'labor_stage', baseRate: 0, topTrigger: null };
  }
  const ids = [...new Set((Array.isArray(organ.embryoIds) ? organ.embryoIds : []).map(Number).filter(isPositiveInt))];
  if (ids.length < 2 || (Array.isArray(members) && members.length < 2)) {
    return { eligible: false, reason: 'single_member', baseRate: 0, topTrigger: null };
  }
  const I = normalizeIntegrity(organ.integrity, 1);
  if (I < SYMBIOTIC_SPLIT_MIN_INTEGRITY - SYMBIOTIC_EPSILON) {
    return { eligible: false, reason: 'low_integrity', baseRate: 0, topTrigger: null };
  }
  const { baseRate, topTrigger } = getSplitTriggerBaseRate(triggers);
  if (!(baseRate > 0)) {
    return { eligible: false, reason: 'no_trigger', baseRate: 0, topTrigger: null };
  }
  if (hasRecentStructuralChange(sameDayEvents, {
    storyDay,
    memberIds: ids,
    organIds: [organ.id],
    changedOrganIdsThisTurn,
  })) {
    return { eligible: false, reason: 'daily_or_turn_limit', baseRate, topTrigger };
  }
  return { eligible: true, reason: null, baseRate, topTrigger };
}

/** 分裂率 = clamp(基礎率 + 0.25 × J + 0.20 × S + 0.20 × (1 − I) − 0.10 × (K − 1) / 0.30, 0.05, 0.80) */
export function getCoreSplitChance({ organ, members = [], triggers = [] } = {}) {
  const { baseRate, topTrigger } = getSplitTriggerBaseRate(triggers);
  const I = normalizeIntegrity(organ?.integrity, 1);
  const list = Array.isArray(members) ? members : [];
  const ratios = list.map((m) => (Number.isFinite(Number(m?.ratio)) ? Math.max(0, Number(m.ratio)) : 1));
  const J = ratios.length >= 2 ? clamp(Math.max(...ratios) - Math.min(...ratios), 0, 1, 0) : 0;

  let maxDist = 0;
  for (let i = 0; i < list.length; i += 1) {
    const ci = resolveFetusCell(list[i]);
    for (let j = i + 1; j < list.length; j += 1) {
      const d = getPlaneDistance(ci, resolveFetusCell(list[j]));
      if (d > maxDist) maxDist = d;
    }
  }
  const S = clamp(maxDist / 3, 0, 1, 0);
  const n = Math.max(2, list.length || (Array.isArray(organ?.embryoIds) ? organ.embryoIds.length : 2));
  const K = getCoreStabilityMultiplier(n);
  const chance = clamp(baseRate + 0.25 * J + 0.2 * S + 0.2 * (1 - I) - (0.1 * (K - 1)) / 0.3, 0.05, 0.8, 0.05);
  return { chance, baseRate, topTrigger, J, S, K, maxDistance: maxDist };
}

/**
 * 將連結成員切分為兩組非空、互斥且涵蓋全部原成員的子集：
 * - 有明確提出者時以其為第一組中心，另一中心取距其最遠者
 * - 無提出者取相距最遠的一對
 * - 其餘成員依平面距離就近分配，同距先選成員少的一組，再按穩定 embryoId 次序決定
 */
export function partitionCoreMembers(members = [], { proposerId = null } = {}) {
  const sorted = [...(Array.isArray(members) ? members : [])].sort(
    (a, b) => (Number(a?.embryoId) || 0) - (Number(b?.embryoId) || 0),
  );
  if (sorted.length < 2) return [sorted, []];

  const cellOf = (m) => resolveFetusCell(m);
  let center1 = null;
  let center2 = null;

  const proposer = proposerId !== null && proposerId !== undefined
    ? sorted.find((m) => Number(m.embryoId) === Number(proposerId))
    : null;

  if (proposer) {
    center1 = proposer;
    let bestDist = -1;
    for (const m of sorted) {
      if (m === proposer) continue;
      const d = getPlaneDistance(cellOf(proposer), cellOf(m));
      if (d > bestDist) {
        bestDist = d;
        center2 = m;
      }
    }
  } else {
    let bestDist = -1;
    for (let i = 0; i < sorted.length; i += 1) {
      for (let j = i + 1; j < sorted.length; j += 1) {
        const d = getPlaneDistance(cellOf(sorted[i]), cellOf(sorted[j]));
        if (d > bestDist) {
          bestDist = d;
          center1 = sorted[i];
          center2 = sorted[j];
        }
      }
    }
  }

  const group1 = [center1];
  const group2 = [center2];
  const c1Cell = cellOf(center1);
  const c2Cell = cellOf(center2);
  const minId1 = Number(center1.embryoId) || 0;
  const minId2 = Number(center2.embryoId) || 0;

  for (const m of sorted) {
    if (m === center1 || m === center2) continue;
    const d1 = getPlaneDistance(cellOf(m), c1Cell);
    const d2 = getPlaneDistance(cellOf(m), c2Cell);
    if (d1 < d2) {
      group1.push(m);
    } else if (d2 < d1) {
      group2.push(m);
    } else if (group1.length < group2.length) {
      group1.push(m);
    } else if (group2.length < group1.length) {
      group2.push(m);
    } else if (minId1 <= minId2) {
      group1.push(m);
    } else {
      group2.push(m);
    }
  }

  return [group1, group2];
}

function pickSplitFreePosition(originPos, groupMembers) {
  const origin = { side: originPos.side, height: originPos.height, face: 'cavity' };
  const meanDist = (pos) => groupMembers.reduce((sum, m) => sum + getCorePlaneDistance(m, pos), 0) / Math.max(1, groupMembers.length);
  const originDist = meanDist(origin);
  const adjacent = getCoreAdjacentPositions(origin);
  let bestPos = origin;
  let bestDist = originDist;
  for (const adj of adjacent) {
    const candidate = { side: adj.side, height: adj.height, face: 'cavity' };
    const d = meanDist(candidate);
    if (d < bestDist - 1e-9) {
      bestDist = d;
      bestPos = candidate;
    }
  }
  return bestPos;
}

/**
 * 結算共生核分裂：兩核繼承 E、完整度均為 max(0, I − 0.05)、組內份額重歸一並套下限。
 * 原游離者兩核游離；原扎根者只准一核留在原扎根點、另一核游離；不得複製扎根、壓迫或寄附效果。
 */
export function resolveCoreSplit({
  organ,
  members = [],
  triggers = [],
  proposerId = null,
  inLaborOrProdromal = false,
  stage = '',
  sameDayEvents = [],
  storyDay = 0,
  windowId = null,
  changedOrganIdsThisTurn = null,
  nextOrganId = null,
  forceSuccess = false,
  random = Math.random,
} = {}) {
  const check = getCoreSplitEligibility({
    organ,
    members,
    triggers,
    inLaborOrProdromal,
    stage,
    sameDayEvents,
    storyDay,
    changedOrganIdsThisTurn,
  });
  if (!check.eligible) {
    return { ok: false, split: false, reason: check.reason, chance: 0 };
  }

  const odds = getCoreSplitChance({ organ, members, triggers });
  if (!forceSuccess && random() >= odds.chance) {
    return { ok: true, split: false, reason: 'roll_failed', ...odds };
  }

  const [group1, group2] = partitionCoreMembers(members, { proposerId });
  if (!group1.length || !group2.length) {
    return { ok: false, split: false, reason: 'partition_failed', ...odds };
  }

  const I = normalizeIntegrity(organ.integrity, 1);
  const nextI = normalizeIntegrity(Math.max(0, I - SYMBIOTIC_SPLIT_INTEGRITY_COST), 0);
  const E = normalizeEfficiency(organ.efficiency, 1);
  const originPos = normalizeCorePosition(organ.position);
  const wasRooted = getCoreState(organ) === 'rooted';

  // 若原為扎根核，僅決定一組留守原扎根點（依平均距離近者、非提出者、人數多者、最小編號優先）
  const meanDistToOrigin = (group) => group.reduce((s, m) => s + getCorePlaneDistance(m, originPos), 0) / group.length;
  const d1 = meanDistToOrigin(group1);
  const d2 = meanDistToOrigin(group2);
  let stayGroupIndex = 0;
  if (Math.abs(d1 - d2) > 1e-9) {
    stayGroupIndex = d1 < d2 ? 0 : 1;
  } else if (proposerId !== null && proposerId !== undefined) {
    stayGroupIndex = group1.some((m) => Number(m.embryoId) === Number(proposerId)) ? 1 : 0;
  } else if (group1.length !== group2.length) {
    stayGroupIndex = group1.length > group2.length ? 0 : 1;
  } else {
    const min1 = Math.min(...group1.map((m) => Number(m.embryoId) || 0));
    const min2 = Math.min(...group2.map((m) => Number(m.embryoId) || 0));
    stayGroupIndex = min1 <= min2 ? 0 : 1;
  }

  const stayGroup = stayGroupIndex === 0 ? group1 : group2;
  const freeGroup = stayGroupIndex === 0 ? group2 : group1;

  const stayId = Number(organ.id);
  const spawnedId = isPositiveInt(Number(nextOrganId)) ? Number(nextOrganId) : stayId + 1;

  const stayPos = wasRooted ? originPos : pickSplitFreePosition(originPos, stayGroup);
  const freePos = pickSplitFreePosition(originPos, freeGroup);

  const normalizeSubShares = (group) => {
    if (group.length === 1) return [undefined];
    const raw = group.map((m) => {
      const s = Number(m?.supplyShare);
      return Number.isFinite(s) && s > 0 ? s : 1 / group.length;
    });
    const sum = raw.reduce((a, b) => a + b, 0);
    const norm = sum > 0 ? raw.map((v) => v / sum) : group.map(() => 1 / group.length);
    return applyShareFloor(norm, getSupplyShareFloor(group.length));
  };

  const stayShares = normalizeSubShares(stayGroup);
  const freeShares = normalizeSubShares(freeGroup);

  const stayOrgan = {
    id: stayId,
    kind: 'amorphous',
    embryoIds: stayGroup.map((m) => Number(m.embryoId)),
    state: 'active',
    position: stayPos,
    integrity: nextI,
    efficiency: E,
  };
  const freeOrgan = {
    id: spawnedId,
    kind: 'amorphous',
    embryoIds: freeGroup.map((m) => Number(m.embryoId)),
    state: 'active',
    position: freePos,
    integrity: nextI,
    efficiency: E,
  };

  const memberUpdates = [
    ...stayGroup.map((m, idx) => ({
      embryoId: Number(m.embryoId),
      nutrientId: stayId,
      ...(stayShares[idx] !== undefined ? { supplyShare: stayShares[idx] } : { clearSupplyShare: true }),
    })),
    ...freeGroup.map((m, idx) => ({
      embryoId: Number(m.embryoId),
      nutrientId: spawnedId,
      ...(freeShares[idx] !== undefined ? { supplyShare: freeShares[idx] } : { clearSupplyShare: true }),
    })),
  ];

  const allIds = [...stayOrgan.embryoIds, ...freeOrgan.embryoIds];
  return {
    ok: true,
    split: true,
    reason: null,
    ...odds,
    organs: [stayOrgan, freeOrgan],
    memberUpdates,
    blockedFromRooting: true,
    clearCompressed: true,
    eventRecord: {
      type: 'split',
      storyDay: Math.floor(Number(storyDay) || 0),
      ...(windowId !== null && windowId !== undefined ? { windowId: Math.floor(Number(windowId)) } : {}),
      fromOrganIds: [stayId],
      toOrganIds: [stayId, spawnedId],
      memberIds: allIds,
    },
  };
}

// ── 分娩訊號、前驅讓路、擠脫與第三產程 ───────────────

/**
 * 不定型全窩分娩訊號：按實體核 ID 去重、每胎只計一次，只計有效已著床在宮不定型成員。
 * N = Σ nⱼ，N = 0 回傳 0，否則 Σ(Eⱼ × Iⱼ × nⱼ) / √N。
 */
export function calculateAmorphousLaborSignal({ organs = [], fetuses = [] } = {}) {
  const fetusList = Array.isArray(fetuses) ? fetuses : [];
  const validFetusIds = new Set();
  for (const fetus of fetusList) {
    if (!fetus || typeof fetus !== 'object') continue;
    if (String(fetus.embryoType || '') !== '不定型') continue;
    if (fetus.pendingImplantation || fetus.delivered) continue;
    const host = Number(fetus.nestedInEmbryoId);
    if (isPositiveInt(host) && !fetus.nestedReleased && fetusList.some((o) => Number(o?.embryoId) === host)) continue;
    const id = Number(fetus.embryoId);
    if (isPositiveInt(id)) validFetusIds.add(id);
  }
  const hasFetusRoster = fetusList.length > 0;

  const seenOrgans = new Set();
  const seenFetuses = new Set();
  let numerator = 0;
  let totalFetuses = 0;
  const countedOrganIds = [];

  for (const organ of Array.isArray(organs) ? organs : []) {
    if (!organ || organ.kind !== 'amorphous' || organ.state === 'detached') continue;
    const organId = Number(organ.id);
    if (seenOrgans.has(organId)) continue;
    seenOrgans.add(organId);

    const ids = (Array.isArray(organ.embryoIds) ? organ.embryoIds : []).map(Number).filter(isPositiveInt);
    let n = 0;
    for (const eid of ids) {
      if (seenFetuses.has(eid)) continue;
      if (hasFetusRoster && !validFetusIds.has(eid)) continue;
      seenFetuses.add(eid);
      n += 1;
    }
    if (n <= 0) continue;
    const E = normalizeEfficiency(organ.efficiency, 1);
    const I = normalizeIntegrity(organ.integrity, 1);
    numerator += E * I * n;
    totalFetuses += n;
    countedOrganIds.push(organId);
  }

  return {
    signal: totalFetuses > 0 ? numerator / Math.sqrt(totalFetuses) : 0,
    totalFetuses,
    numerator,
    coreCount: countedOrganIds.length,
    countedOrganIds,
  };
}

/** 產兆前驅主動讓路機率 P讓路 = clamp(0.40 + 0.30 × I + 0.20 × M, 0.40, 0.95) */
export function getProdromalYieldChance({ organ, maternalActivity = 1 } = {}) {
  const I = normalizeIntegrity(organ?.integrity, 1);
  const M = clamp(maternalActivity, 0.5, 1.25, 1);
  return clamp(0.4 + 0.3 * I + 0.2 * M, 0.4, 0.95, 0.4);
}

/**
 * 進入產兆前驅時對仍扎根於宮頸口（height = 0）的共生核逐核判一次主動讓路（先於入盆阻塞檢查）。
 * 成功退回游離並移至 F（side -1）或 G（side +1）附近、不扣剝離損傷；失敗維持原扎根，不重擲。
 */
export function resolveProdromalCoreYield({
  organs = [],
  maternalActivity = 1,
  alreadyRolledOrganIds = [],
  random = Math.random,
} = {}) {
  const rolledSet = alreadyRolledOrganIds instanceof Set
    ? alreadyRolledOrganIds
    : new Set((Array.isArray(alreadyRolledOrganIds) ? alreadyRolledOrganIds : []).map(Number));
  const seen = new Set();
  const decisions = [];

  for (const organ of Array.isArray(organs) ? organs : []) {
    if (!organ || organ.kind !== 'amorphous' || organ.state === 'detached') continue;
    const id = Number(organ.id);
    if (seen.has(id)) continue;
    seen.add(id);

    const pos = normalizeCorePosition(organ.position);
    const state = getCoreState(organ);
    const isCervixRooted = state === 'rooted' && pos.height === 0;
    if (!isCervixRooted || rolledSet.has(id)) {
      decisions.push({
        organId: id,
        rolled: false,
        yielded: false,
        chance: 0,
        positionBefore: pos,
        positionAfter: pos,
        previaGrade: isCervixRooted ? getPreviaGrade(pos) : null,
        stillBlockingH: isCervixRooted && getPreviaGrade(pos) === 'complete',
        integrityLoss: 0,
      });
      continue;
    }

    const chance = getProdromalYieldChance({ organ, maternalActivity });
    const yielded = random() < chance;
    let positionAfter = pos;
    if (yielded) {
      const side = pos.side < 0 ? -1 : pos.side > 0 ? 1 : (random() < 0.5 ? -1 : 1);
      positionAfter = { side, height: -1, face: 'cavity' };
    }
    decisions.push({
      organId: id,
      rolled: true,
      yielded,
      chance,
      positionBefore: pos,
      positionAfter,
      previaGrade: yielded ? null : getPreviaGrade(pos),
      stillBlockingH: !yielded && getPreviaGrade(pos) === 'complete',
      integrityLoss: 0,
    });
  }
  return { decisions };
}

/**
 * 先露胎衝過部分／邊緣扎根宮頸口共生核時的擠脫判定（單次結算剝離損傷，脫離後不再擋後續多胎）。
 * 完全前置（side = 0）擋死自然產，不適用擠脫。
 */
export function resolveCervixSqueezeOff({
  organ,
  actorForce = 1,
  maternalActivity = 1,
  random = Math.random,
} = {}) {
  const pos = normalizeCorePosition(organ?.position);
  const state = getCoreState(organ);
  const previa = state === 'rooted' ? getPreviaGrade(pos) : null;
  const I = normalizeIntegrity(organ?.integrity, 1);
  if (previa !== 'partial' && previa !== 'marginal') {
    return {
      eligible: false,
      squeezedOff: false,
      previaGrade: previa,
      positionBefore: pos,
      nextPosition: pos,
      integrityBefore: I,
      integrityAfter: I,
      integrityLoss: 0,
      collapsed: state === 'collapsed',
    };
  }
  const info = getCoreForcedDetachChance({ organ, actorForce, maternalActivity });
  const squeezedOff = random() < info.chance;
  if (!squeezedOff) {
    return {
      eligible: true,
      squeezedOff: false,
      chance: info.chance,
      previaGrade: previa,
      positionBefore: pos,
      nextPosition: pos,
      integrityBefore: I,
      integrityAfter: I,
      integrityLoss: 0,
      collapsed: false,
    };
  }
  const loss = 0.02 * clamp(actorForce, 0.5, 1.5, 1);
  const nextI = normalizeIntegrity(Math.max(0, I - loss), 0);
  const collapsed = nextI < SYMBIOTIC_COLLAPSE_THRESHOLD - SYMBIOTIC_EPSILON;
  return {
    eligible: true,
    squeezedOff: true,
    chance: info.chance,
    previaGrade: previa,
    positionBefore: pos,
    nextPosition: { side: pos.side, height: pos.height, face: 'cavity' },
    integrityBefore: I,
    integrityAfter: nextI,
    integrityLoss: I - nextI,
    collapsed,
    clearCompressed: true,
  };
}

/** 第三產程待排出的實體共生核（已無在宮胎兒連結、未排出、按實體核去重） */
export function getAmorphousThirdStageOrgans(organs = []) {
  const seen = new Set();
  const result = [];
  for (const organ of Array.isArray(organs) ? organs : []) {
    if (!organ || organ.kind !== 'amorphous' || organ.state === 'delivered' || organ.state === 'detached') continue;
    const id = Number(organ.id);
    if (seen.has(id)) continue;
    const ids = Array.isArray(organ.embryoIds) ? organ.embryoIds : [];
    if (ids.length > 0) continue;
    seen.add(id);
    result.push(organ);
  }
  return result;
}

// ── D 節統一結算整合入口 ─────────────────────────────

/**
 * 單段共生核綜合試算（不直接改寫輸入狀態），配合 D 節 settleNourishmentSpan 步驟 ⑤→⑥→⑦→⑨：
 * 1. 依 D 節核定 shareFactors 計算各核與各胎供養
 * 2. 若提供 sources，以寄附前快照結算多核寄附並合併入淨實得量
 * 3. 以淨供需比結算各胎缺養健康扣損
 * 4. 推進各核自然與保胎藥修復，並回報下一修復／狀態切點
 */
export function settleSymbioticCoreSpan({
  cores = [],
  membersByOrgan = new Map(),
  shareFactors = null,
  sources = [],
  maternalActivity = 1,
  careKey = DEFAULT_PRENATAL_CARE,
  days = 1,
  medDays = null,
  medRepairPerDay = 0,
  gestationSpeed = 1,
  inLaborOrProdromal = false,
  stage = '',
  explicitParasitismTargets = null,
  selectParasitismTargetFn = null,
} = {}) {
  const spanDays = Math.max(0, Number(days) || 0);
  const getMembers = (organId) => {
    if (membersByOrgan instanceof Map) return membersByOrgan.get(organId) || [];
    if (membersByOrgan && typeof membersByOrgan === 'object') return membersByOrgan[organId] || [];
    return [];
  };

  // ⑤ 器官分配
  const supplyByCore = new Map();
  const parasitismCores = [];
  for (const core of Array.isArray(cores) ? cores : []) {
    if (!core || core.kind !== 'amorphous' || core.state === 'detached') continue;
    const members = getMembers(core.id);
    const supply = calculateCoreSupply({
      organ: core,
      members,
      maternalActivity,
      shareFactors,
      days: spanDays,
    });
    supplyByCore.set(core.id, supply);
    parasitismCores.push({
      ...core,
      days: spanDays,
      totalDemand: supply.totalDemand,
      totalSupply: supply.totalSupply,
      members: supply.members.map((m, idx) => ({
        ...members[idx],
        ...m,
      })),
    });
  }

  // ⑥ 寄附（包含同投影的其他未潰散共生核來源）
  const baseSources = Array.isArray(sources) ? sources : [];
  const combinedSources = [
    ...baseSources,
    ...parasitismCores.filter((c) => !baseSources.some((s) => Number(s?.id ?? s?.organId) === Number(c.id))),
  ];
  const parasitism = resolveCoreParasitism({
    cores: parasitismCores,
    sources: combinedSources,
    days: spanDays,
    inLaborOrProdromal,
    stage,
    explicitTargets: explicitParasitismTargets,
    selectTarget: selectParasitismTargetFn,
  });

  const gainByMember = new Map();
  for (const adj of parasitism.coreAdjustments) {
    for (const mg of adj.memberGains) {
      gainByMember.set(mg.embryoId, (gainByMember.get(mg.embryoId) || 0) + mg.supplyGain);
    }
  }
  const deductByMember = new Map();
  for (const sadj of parasitism.sourceAdjustments) {
    if (sadj.sourceKind !== 'amorphous') continue;
    for (const md of sadj.memberDeductions) {
      deductByMember.set(md.embryoId, (deductByMember.get(md.embryoId) || 0) + md.supplyDeducted);
    }
  }

  // ⑦ 淨供給與缺養健康收支 + ⑨ 修復與下一邊界
  const healthUpdates = [];
  const regenUpdates = [];
  let nextEffectiveBoundary = Infinity;

  for (const core of Array.isArray(cores) ? cores : []) {
    if (!core || core.kind !== 'amorphous' || core.state === 'detached') continue;
    const supply = supplyByCore.get(core.id);
    const rawMembers = getMembers(core.id);
    const netMembers = supply.members.map((m, idx) => {
      const gain = gainByMember.get(m.embryoId) || 0;
      const loss = deductByMember.get(m.embryoId) || 0;
      const netSupply = Math.max(0, m.supplyAmount + gain - loss);
      const netRatio = m.demand > 0 ? netSupply / m.demand : null;
      return {
        ...rawMembers[idx],
        ...m,
        parasitismGain: gain,
        parasitismLoss: loss,
        netSupply,
        ratio: netRatio,
      };
    });
    healthUpdates.push(...settleCoreStarvationHealth({ members: netMembers, days: spanDays }));

    const regen = advanceCoreRegeneration({
      organ: core,
      effectiveDays: spanDays,
      medDays,
      medRepairPerDay,
      maternalActivity,
      careKey,
    });
    regenUpdates.push(regen);

    const boundary = getCoreNextRegenBoundary({
      organ: { ...core, integrity: regen.integrityAfter, position: regen.nextPosition },
      maternalActivity,
      careKey,
      medRepairPerDay,
      gestationSpeed,
    });
    if (boundary.effectiveDaysToThreshold < nextEffectiveBoundary) {
      nextEffectiveBoundary = boundary.effectiveDaysToThreshold;
    }
  }

  return {
    supplyByCore,
    parasitism,
    healthUpdates,
    regenUpdates,
    nextEffectiveBoundary,
  };
}
