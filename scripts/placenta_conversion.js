// 胎转卵生与蓄养型胎盘（1.7.3 B）：蓄养强化、孕中期候选判定、140～196 日动态转换门槛、离壁与存量继承、
// 按囊拆并供养器官、锁定生胎后的备用营养。转卵后的蛋体规则（壳成熟、损伤、失壳、出生形式）沿用 egg_development.js。
// 纯计算：不碰 DOM、不读写存档、不依赖 tools.js；随机来源由呼叫端提供，回传结果与变更时点，由整合端统一写回。
//
// 胎儿栏位（由整合端保存）：shellReserve（0～1，本模组称 S）、shellFate：
//   undefined   未到第 98 日或尚未判定（仍蓄养）
//   'candidate' 第 98 日抽中生蛋候选（仍蓄养，等门槛）
//   'egg'       已离壁转卵（shellReserve 已移交并清除，之后只看卵黄 reserve）
//   'live'      永久锁定生胎（保留 S 与强化，改走续存／补缺）
// 共囊（同 sacId）成员共用同一次判定与同一个 shellFate。

import { EGG_AMNION_INTACT, getAmnionRatio, getEggCareFactors } from './egg_development.js';
import { getGrowthDemand } from './ovovivi.js';

const clamp = (value, min, max, fallback = min) => {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
};
const num = (value, fallback = 0) => (Number.isFinite(Number(value)) ? Number(value) : fallback);
const EPS = 1e-12;

// ── 常数 ─────────────────────────────────────────────

export const CONVERSION_EMBRYO_TYPE = '胎转卵生';
export const CONVERSION_BASELINE_SHAPE = 'valley';
/** 蓄养满额参考与每标准胎日单位 U = 0.78 / 196 */
export const SHELL_RESERVE_TARGET = 0.78;
export const SHELL_RESERVE_UNIT = 0.78 / 196;
/** 孕中期判候选、转换窗口起讫（自身有效孕日，含两端） */
export const CONVERSION_CANDIDATE_DAY = 98;
export const CONVERSION_WINDOW_START = 140;
export const CONVERSION_WINDOW_END = 196;
/** 健康直判线（比例）与 shell 事件单次修正 */
export const CONVERSION_HEALTH_LOW = 0.2;
export const CONVERSION_HEALTH_HIGH = 0.8;
export const CONVERSION_EVENT_STEP = 0.15;
/** 组织转化收益基数、新壳完整度 */
export const CONVERSION_TISSUE_GAIN = 0.12;
export const CONVERSION_SHELL_BASE = 0.7;
export const CONVERSION_SHELL_AMNION = 0.3;
/** 旧版固定孕晚转换、无纪录的已转壳蛋以 196 补转换日 */
export const LEGACY_CONVERSION_DAY = 196;

// ── 蓄养强化 ─────────────────────────────────────────

/** 胎盘蓄养倍率 B养（六档表，= 1 + (K − 1) × 0.5） */
export function getNourishFactor(care) {
  return getEggCareFactors(care).nourish;
}

/** 蓄养程度 B = clamp(S / 0.78, 0, 1) */
export function getStorageLevel(shellReserve) {
  return clamp(num(shellReserve) / SHELL_RESERVE_TARGET, 0, 1, 0);
}

/** 四项强化倍率：个体供养效率、胎盘外伤损耗、压迫损失、胎盘老化速度 */
export function getStorageModifiers(shellReserve) {
  const B = getStorageLevel(shellReserve);
  return { B, supply: 1 + 0.2 * B, trauma: 1 - 0.3 * B, compression: 1 - 0.4 * B, aging: 1 - 0.25 * B };
}

/**
 * 器官本身（外伤、老化）的修正：以仍连结成员的平均 B 各修正一次；普通胎生连结者传 0（或不带 shellReserve）。
 * memberReserves：各连结成员的段初 S 阵列。
 */
export function getOrganStorageModifiers(memberReserves) {
  const list = (Array.isArray(memberReserves) ? memberReserves : []).map((s) => getStorageLevel(s));
  const B = list.length ? list.reduce((a, b) => a + b, 0) / list.length : 0;
  return { B, trauma: 1 - 0.3 * B, aging: 1 - 0.25 * B };
}

/**
 * 个体供给强化：从压迫前分配量算一次。
 * base：原分食、效率、完整度、位置已扣、压迫前的实得供给倍率；p：原压迫损失比例（例 COMPRESSED_SUPPLY 0.8 → p = 0.2）。
 * 回传 { R0（强化前，压迫照原值扣）, R（强化与抗压后、未动用储备）, B }。强化只读段初 S，不回灌当段蓄养。
 */
export function applyStorageBoost({ base = 1, compressionLoss = 0, shellReserve = 0 } = {}) {
  const { B, supply, compression } = getStorageModifiers(shellReserve);
  const raw = Math.max(0, num(base));
  const p = clamp(compressionLoss, 0, 1, 0);
  return { B, R0: raw * (1 - p), R: raw * (1 - p * compression) * supply };
}

// ── 需求与门槛 ───────────────────────────────────────

/** 胎转卵生成长需求倍率（基准两段型），取日中点 */
export function getConversionDemand(ownDays, shape) {
  return getGrowthDemand(ownDays, shape || CONVERSION_BASELINE_SHAPE, CONVERSION_EMBRYO_TYPE);
}

/** 当刻所需储备 = clamp((0.78 − 0.33 × T) × √demand, 0.35, 0.90)，T = clamp((d − 140) / 56, 0, 1) */
export function getConversionThreshold(ownDays, demand = 1) {
  const T = clamp((num(ownDays) - CONVERSION_WINDOW_START) / (CONVERSION_WINDOW_END - CONVERSION_WINDOW_START), 0, 1, 0);
  return clamp((SHELL_RESERVE_TARGET - 0.33 * T) * Math.sqrt(Math.max(0, num(demand, 1))), 0.35, 0.9, 0.78);
}

/** 门槛用的需求：日中点；恰在日界取刚开始那一天，但第 196 日截止取刚结束那一天（195.5） */
function thresholdDemandAt(ownDays, shape) {
  const d = num(ownDays);
  const day = d >= CONVERSION_WINDOW_END - EPS ? CONVERSION_WINDOW_END - 1 : Math.floor(d + EPS);
  return getConversionDemand(day + 0.5, shape);
}

/** 某一刻某胎的门槛（含上述日界规则） */
export function getMemberThreshold(ownDays, shape) {
  return getConversionThreshold(ownDays, thresholdDemandAt(ownDays, shape));
}

// ── 孕中期候选判定 ───────────────────────────────────

/**
 * 每囊判一次（同 sacId 跨排共用）。members：[{ health（0～100）, eventMod（判定前 shell 事件累计，每次 ±0.15）}]。
 * 已破膜优先锁定生胎；h ≤ 0.20 直接生胎；h ≥ 0.80 直接候选；中间按 clamp((h − 0.2) / 0.6 + 事件, 0, 1) 抽一次。
 * random：呼叫端给的 () => [0, 1)；回传 { fate: 'candidate' | 'live', chance, roll, reason }。
 */
export function decideConversionCandidate({ members = [], membraneBroken = false, random = Math.random, healthBase = 100 } = {}) {
  const list = Array.isArray(members) ? members : [members];
  if (membraneBroken) return { fate: 'live', chance: 0, roll: null, reason: 'membrane' };
  if (!list.length) return { fate: 'live', chance: 0, roll: null, reason: 'empty' };
  const h = list.reduce((sum, m) => sum + clamp(num(m.health, 50) / healthBase, 0, 1, 0.5), 0) / list.length;
  if (h <= CONVERSION_HEALTH_LOW + EPS) return { fate: 'live', chance: 0, roll: null, reason: 'health' };
  if (h >= CONVERSION_HEALTH_HIGH - EPS) return { fate: 'candidate', chance: 1, roll: null, reason: 'health' };
  const event = list.reduce((sum, m) => sum + num(m.eventMod), 0) / list.length;
  const chance = clamp((h - CONVERSION_HEALTH_LOW) / (CONVERSION_HEALTH_HIGH - CONVERSION_HEALTH_LOW) + event, 0, 1, 0);
  const roll = Number(random());
  return { fate: roll < chance ? 'candidate' : 'live', chance, roll, reason: 'draw' };
}

/** 判定前 shell 事件：每胎每日最多一次、每次 ±0.15；回传新的累计修正与是否采用 */
export function applyShellEvent({ eventMod = 0, lastEventDay = null, storyDay, direction = 1 } = {}) {
  if (lastEventDay != null && lastEventDay === storyDay) return { eventMod: num(eventMod), lastEventDay, applied: false };
  return { eventMod: num(eventMod) + Math.sign(num(direction, 1)) * CONVERSION_EVENT_STEP, lastEventDay: storyDay, applied: true };
}

// ── 蓄养累计与转换交点 ───────────────────────────────

/** 一胎 d → d + days 的蓄养增量 ΔS = U × Δd × R₀ × B养 / demand（每有效日取日中点需求） */
export function getStorageGain({ ownDays, days, R0 = 1, care, shape, surplusOnly = false } = {}) {
  const from = Math.max(0, num(ownDays));
  const to = from + Math.max(0, num(days));
  const supply = surplusOnly ? Math.max(0, num(R0) - 1) : Math.max(0, num(R0));
  if (!(supply > 0)) return 0;
  const k = SHELL_RESERVE_UNIT * supply * getNourishFactor(care);
  let total = 0;
  let cursor = from;
  while (cursor < to - EPS) {
    const end = Math.min(to, Math.floor(cursor + EPS) + 1);
    total += (k * (end - cursor)) / getConversionDemand(Math.floor(cursor + EPS) + 0.5, shape);
    cursor = end;
  }
  return total;
}

/**
 * 一个羊膜囊在本段的蓄养与转换检查（分歧前：未判或候选）。
 * members：D 的段首参数 { embryoId, ownDays, days, shareFactor, ... } 加 shellReserve、shape、R0（强化前实得供给；缺省用 shareFactor）。
 * fate：本囊目前 shellFate（undefined／'candidate'）；membraneBrokenAt：段内破膜偏移（有效日，null 为未破；段首已破传 0）。
 * 规则：从受孕起蓄养至分歧；候选在 140～196 日（含两端）比较囊内平均 S 与平均门槛，首次交点立即转换；
 * 140 前不离壁；第 196 日先结完供给再最后检查，未达标锁定生胎；同刻破膜优先于转换。
 * 遇到第 98 日（需抽候选）时停在该刻，回传 event.type = 'candidateDue'，由呼叫端抽签后以剩余天数续算。
 * 回传 { members: [{ embryoId, shellReserve, gained }], elapsed（实际结算到的段内偏移）, event }：
 *   event = null | { type: 'convert' | 'lockLive' | 'candidateDue', at（段内偏移）, reason }
 */
export function settleConversionSac({ members = [], fate, care, membraneBrokenAt = null } = {}) {
  const list = (Array.isArray(members) ? members : [members]).map((m) => ({
    embryoId: m.embryoId,
    d0: Math.max(0, num(m.ownDays)),
    S0: clamp(m.shellReserve, 0, 1, 0),
    shape: m.shape,
    R0: num(m.R0, num(m.shareFactor, 1)),
  }));
  if (!list.length) return { members: [], elapsed: 0, event: null };
  const span = Math.max(0, num(list.length ? members[0]?.days : 0));
  let levels = list.map((m) => m.S0);
  const done = (elapsed, event) => ({
    members: list.map((m, i) => ({ embryoId: m.embryoId, shellReserve: levels[i], gained: levels[i] - m.S0 })),
    elapsed,
    event,
  });
  if (fate === 'egg' || fate === 'live') return done(0, null);
  const broken = membraneBrokenAt == null ? Infinity : clamp(membraneBrokenAt, 0, span, 0);
  const mean = (vals) => vals.reduce((a, b) => a + b, 0) / vals.length;
  const lead = list[0];
  const nourish = getNourishFactor(care);
  let t = 0;
  for (;;) {
    const d = lead.d0 + t;
    // 同刻顺序：破膜 → 候选到期 → 转换 → 截止
    if (t >= broken - EPS) return done(t, { type: 'lockLive', at: t, reason: 'membrane' });
    if (fate === undefined && d >= CONVERSION_CANDIDATE_DAY - EPS) return done(t, { type: 'candidateDue', at: t, reason: null });
    if (fate === 'candidate' && d >= CONVERSION_WINDOW_START - EPS) {
      if (d <= CONVERSION_WINDOW_END + EPS && mean(levels) >= mean(list.map((m) => getMemberThreshold(m.d0 + t, m.shape))) - EPS) {
        return done(t, { type: 'convert', at: t, reason: null });
      }
      if (d >= CONVERSION_WINDOW_END - EPS) return done(t, { type: 'lockLive', at: t, reason: 'deadline' });
    }
    if (t >= span - EPS) return done(t, null);
    // 切点：日界（同囊同期，以首名成员为准）、98、140、196、破膜、段尾
    const cuts = [Math.floor(d + EPS) + 1, CONVERSION_CANDIDATE_DAY, CONVERSION_WINDOW_START, CONVERSION_WINDOW_END]
      .filter((c) => c > d + EPS).map((c) => c - lead.d0);
    const end = Math.min(span, broken, ...cuts);
    // 段内每胎的需求固定为该有效日中点
    const demands = list.map((m) => getConversionDemand(Math.floor(m.d0 + t + EPS) + 0.5, m.shape));
    const rates = list.map((m, i) => (SHELL_RESERVE_UNIT * Math.max(0, m.R0) * nourish) / demands[i]);
    const at = (x) => levels.map((s, i) => Math.min(1, s + rates[i] * (x - t)));
    if (fate === 'candidate' && d >= CONVERSION_WINDOW_START - EPS) {
      // f(x) = 平均 S − 平均门槛：S 上升、门槛随 T 下降，单调不减，二分求首次交点
      const f = (x) => mean(at(x)) - mean(list.map((m, i) => getConversionThreshold(m.d0 + x, demands[i])));
      if (f(end) >= 0) {
        let lo = t;
        let hi = end;
        for (let i = 0; i < 80; i += 1) {
          const mid = (lo + hi) / 2;
          if (f(mid) >= 0) hi = mid; else lo = mid;
        }
        // 恰在段尾的交点交给下一轮顶端检查（让同刻破膜优先、并用日界新需求重查）
        if (hi < end - 1e-9) {
          levels = at(hi);
          return done(hi, { type: 'convert', at: hi, reason: null });
        }
      }
    }
    levels = at(end);
    t = end;
  }
}

// ── 离壁、转换与存量继承 ─────────────────────────────

/**
 * 一个羊膜囊离壁转卵（在达标时刻、已处理同刻破膜之后呼叫）。
 * placentaIntegrity：离壁前胎盘完整度 I；members：[{ embryoId, shellReserve, amnionDurability, shellFate }]；
 * shared：'all'（同囊同殼同黄 MCMA）或其他（各自一颗蛋）；conversionDay：实际转换的自身有效孕日（成为壳的起日 S）。
 * 原囊最低膜 A = 0 → 整囊判生胎（ok = false）。已转卵（shellFate = 'egg'）的成员不再兑现收益（读档去重）。
 * 回传 { ok, reason, eggs: [{ embryoIds, sacId, reserve, integrity, shellStart, amnionDurability }], members: [{ embryoId, transfer, gain }] }。
 */
export function convertSac({ placentaIntegrity = 1, members = [], shared = 'none', sacId = null, conversionDay } = {}) {
  const list = (Array.isArray(members) ? members : [members]).filter((m) => m && m.shellFate !== 'egg');
  if (!list.length) return { ok: false, reason: 'alreadyConverted', eggs: [], members: [] };
  const A = Math.min(...list.map((m) => getAmnionRatio(m.amnionDurability)));
  if (A <= 0) return { ok: false, reason: 'membrane', eggs: [], members: [] };
  const I = clamp(placentaIntegrity, 0, 1, 1);
  const integrity = CONVERSION_SHELL_BASE + CONVERSION_SHELL_AMNION * A;
  const shellStart = num(conversionDay, LEGACY_CONVERSION_DAY);
  const results = list.map((m) => {
    const S = clamp(m.shellReserve, 0, 1, 0);
    const gain = CONVERSION_TISSUE_GAIN * I * (0.5 + 0.5 * getStorageLevel(S));
    return { embryoId: m.embryoId, gain, transfer: clamp(S + gain, 0, 1, 0) };
  });
  const egg = (embryoIds, reserve, sac) => ({ embryoIds, sacId: sac, reserve, integrity, shellStart, amnionDurability: EGG_AMNION_INTACT });
  const eggs = shared === 'all' && results.length > 1
    // 同殼同黄：共用 reserve 取各胎封顶后移交量的平均（每胎标准化存量）
    ? [egg(results.map((r) => r.embryoId), results.reduce((a, r) => a + r.transfer, 0) / results.length, sacId ?? Math.min(...results.map((r) => r.embryoId)))]
    : results.map((r) => egg([r.embryoId], r.transfer, null));
  return { ok: true, reason: null, eggs, members: results };
}

/**
 * 按囊拆并：一块胎盘上同一刻转出部分成员后，剩下的怎么办。
 * placenta：{ id, embryoIds, shares（{ [embryoId]: supplyShare }，缺省均分）}；leaving：本刻转出的 embryoId 阵列。
 * 回传 { action: 'keep' | 'retire', embryoIds, shares（剩余成员重新正规化）}。
 * 'retire'：最后一名连结者转出 → 原地转卵黄或移除旧胎盘，不留空胎盘给第三产程。
 * 'keep'：仍有生胎或未转者 → 保留原胎盘、位置、损伤、有效压迫与前置，待相连幼体娩出后排一次。
 */
export function splitPlacentaAfterConversion({ placenta = {}, leaving = [] } = {}) {
  const out = new Set(leaving.map(Number));
  const embryoIds = (placenta.embryoIds || []).filter((id) => !out.has(Number(id)));
  if (!embryoIds.length) return { action: 'retire', embryoIds: [], shares: {} };
  const raw = embryoIds.map((id) => {
    const value = Number(placenta.shares?.[id]);
    return Number.isFinite(value) && value > 0 ? value : null;
  });
  const fallback = 1 / embryoIds.length;
  const weights = raw.every((w) => w == null) ? embryoIds.map(() => fallback) : raw.map((w) => w ?? 0);
  const sum = weights.reduce((a, b) => a + b, 0);
  const shares = Object.fromEntries(embryoIds.map((id, i) => [id, sum > 0 ? weights[i] / sum : fallback]));
  return { action: 'keep', embryoIds, shares };
}

/** 已转壳蛋的结壳起日：优先持久化的转换日，无可靠纪录取 196 */
export function getConvertedShellStart(conversionDay) {
  const d = Number(conversionDay);
  return Number.isFinite(d) && d > 0 ? d : LEGACY_CONVERSION_DAY;
}

// ── 锁定生胎后的备用营养 ─────────────────────────────

/**
 * 判生胎后的一段：同段不得边存边取。
 * - 续存：R₀ > 1 时 ΔS = U × Δd × (R₀ − 1) × B养 / demand，最多存至 1；
 * - 补缺：否则若 R < 1，C = U × demand × Δd，使用量 = min(S, C × (1 − R))，补后供给 = R + 使用量 / C。
 * R0：强化前实得供给；R：强化与抗压后、未动用储备的个体实得供给；demand 取本段成长需求（日中点）。
 * 有效孕龄暂停（days = 0）时不存不取。回传 { shellReserve, stored, used, supply（补后供给倍率）}。
 */
export function settleLiveReserve({ shellReserve = 0, R0 = 1, R = R0, ownDays, days = 0, care, shape } = {}) {
  const S = clamp(shellReserve, 0, 1, 0);
  const span = Math.max(0, num(days));
  const supply = Math.max(0, num(R, 1));
  if (!(span > 0)) return { shellReserve: S, stored: 0, used: 0, supply };
  if (num(R0) > 1) {
    const gain = getStorageGain({ ownDays, days: span, R0, care, shape, surplusOnly: true });
    const next = Math.min(1, S + gain);
    return { shellReserve: next, stored: next - S, used: 0, supply };
  }
  if (supply < 1) {
    const demand = getConversionDemand(Math.floor(Math.max(0, num(ownDays)) + EPS) + 0.5, shape);
    const C = SHELL_RESERVE_UNIT * demand * span;
    if (!(C > 0)) return { shellReserve: S, stored: 0, used: 0, supply };
    const used = Math.min(S, C * Math.max(0, 1 - supply));
    return { shellReserve: S - used, stored: 0, used, supply: supply + used / C };
  }
  return { shellReserve: S, stored: 0, used: 0, supply };
}

/**
 * 旧档未转换者补估蓄养：以现有供给与自身孕龄从受孕估到 min(ownDays, 196)（不超过 1）。
 * 已有 shellReserve 的不呼叫；已转壳者保留既有结果。
 */
export function estimateLegacyShellReserve({ ownDays, R0 = 1, care, shape } = {}) {
  const to = Math.min(Math.max(0, num(ownDays)), CONVERSION_WINDOW_END);
  return Math.min(1, getStorageGain({ ownDays: 0, days: to, R0, care, shape }));
}

/** 供养途径（交给 D 的 allocateNourishment）：未转卵（含候选、锁定生胎）走 'placenta'，已转卵只用存量 'reserve' */
export function getConversionRoute(shellFate) {
  return shellFate === 'egg' ? 'reserve' : 'placenta';
}
