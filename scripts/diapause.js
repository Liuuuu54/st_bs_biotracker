// 胚胎滞育（1.6.4）：精方的种让受精卵先睡，把「受精到着床」的等待拉长。
// 受精当下一次定案睡多久，醒了就不再睡；睡着的胚胎不进 pregnant.fetuses，月经、排精、事后避孕都碰不到。
import { getBaseRaceName } from './race_config.js';

/** 三型：必睡（到季）、看处境（母体差才睡）、潜伏（只抽天数） */
export const DIAPAUSE_MODES = Object.freeze({
  season: Object.freeze({ label: '必睡', hint: '每一胎都先睡，到这族的醒来季才醒' }),
  condition: Object.freeze({ label: '看处境', hint: '受精当下她虚弱、情压高、饿或渴才睡，处境越差睡越久' }),
  latent: Object.freeze({ label: '潜伏', hint: '每一胎都先睡一段潜伏期，不看季节' }),
  implant: Object.freeze({ label: '植入潜伏', hint: '植入的胚体先潜伏，剧情给定天数后才着床' }),
});

/** 带「沉睡之种」的精方种族（按基种族）；没列的不睡 */
export const RACE_DIAPAUSE = Object.freeze({
  熊人族: 'season', 赛尔克族: 'season', 镰鼬: 'season', 半人鹿: 'season', 雪族: 'season', 巨魔: 'season',
  玛坦戈: 'season', 怪蕈类: 'season', 怪植类: 'season', 沙虫族: 'season', 怪虫类: 'season', 怪鱼类: 'season',
  卡玛佐兹: 'condition', 袋兽族: 'condition', 哥布林: 'condition', 深潜者: 'condition',
  怪兽类: 'condition', 怪爬虫类: 'condition', 绒虫族: 'condition',
  菌毒族: 'latent',
});

/** 同时睡着的上限；满了新的照常着床 */
export const DIAPAUSE_MAX_SLEEPING = 3;
/** 必睡至少先睡这么久才看醒来季（太近的季开始日跳到下一次） */
export const DIAPAUSE_SEASON_MIN_DAYS = 30;
/** 没有醒来季（没历法、没定锚）时抽的天数，人类刻度，再除以精方种族的孕速 */
export const DIAPAUSE_FALLBACK_DAYS = Object.freeze([60, 180]);
/** 看处境：一项不好睡 1～2 个周期，每多一项多一个周期，最多 4 个 */
export const DIAPAUSE_CONDITION_MAX_CYCLES = 4;
/** 处境门槛：活力低于上限的 30%、情压高于 80%、饿或渴高于 80%（同卵子品质的门槛） */
export const DIAPAUSE_LOW_VITALITY_RATIO = 0.3;
export const DIAPAUSE_HIGH_RATIO = 0.8;
/** 植入工具的沉睡天数上限 */
export const DIAPAUSE_IMPLANT_MAX_DAYS = 3650;

export function getRaceDiapauseMode(race) {
  const key = getBaseRaceName(String(race || ''));
  return RACE_DIAPAUSE[key] || null;
}

const ratio = (value, cap) => {
  const v = Number(value);
  const c = Number(cap);
  return Number.isFinite(v) && c > 0 ? v / c : null;
};

/** 受精当下母体哪几项处境不好（回传标签） */
export function getPoorConditions({ vitality, vitalityCap, stress, stressCap, food, foodCap, thirst, thirstCap } = {}) {
  const result = [];
  const v = ratio(vitality, vitalityCap);
  if (v !== null && v < DIAPAUSE_LOW_VITALITY_RATIO) result.push('虚弱');
  const s = ratio(stress, stressCap);
  if (s !== null && s > DIAPAUSE_HIGH_RATIO) result.push('情压高');
  const f = ratio(food, foodCap);
  if (f !== null && f > DIAPAUSE_HIGH_RATIO) result.push('饿');
  const t = ratio(thirst, thirstCap);
  if (t !== null && t > DIAPAUSE_HIGH_RATIO) result.push('渴');
  return result;
}

/**
 * 受精当下定案：睡不睡、睡到哪一刻。回传 null＝不睡（照常着床）。
 * wakeMinute 已含原本的着床天数：醒来那一刻就直接着床，不再等一轮。
 * nextAnchor(afterMinute) 回传醒来季下一次开始的分钟（没有回 null）。
 */
export function planDiapause({ mode, conceivedMinute, implantationDays = 6, cycleLength = 28,
  poorConditions = [], sireSpeed = 1, nextAnchor = null, random = Math.random } = {}) {
  if (!DIAPAUSE_MODES[mode] || mode === 'implant') return null;
  const start = Number(conceivedMinute) || 0;
  const implantMinutes = Math.max(0, Number(implantationDays) || 0) * 1440;
  const speed = Math.max(0.05, Number(sireSpeed) || 1);
  const rollDays = ([min, max]) => (min + (max - min) * random()) / speed;
  let sleepDays;
  let reason;
  if (mode === 'condition') {
    const count = Array.isArray(poorConditions) ? poorConditions.length : 0;
    if (!count) return null;
    const low = Math.min(count, DIAPAUSE_CONDITION_MAX_CYCLES);
    const high = Math.min(count + 1, DIAPAUSE_CONDITION_MAX_CYCLES);
    sleepDays = (low + (high - low) * random()) * Math.max(1, Number(cycleLength) || 28);
    reason = poorConditions.join('、');
  } else if (mode === 'season') {
    const anchor = typeof nextAnchor === 'function'
      ? nextAnchor(start + implantMinutes + DIAPAUSE_SEASON_MIN_DAYS * 1440) : null;
    if (Number.isFinite(anchor)) {
      return { mode, conceivedMinute: start, wakeMinute: anchor, reason: 'season' };
    }
    sleepDays = rollDays(DIAPAUSE_FALLBACK_DAYS);
    reason = 'days';
  } else {
    sleepDays = rollDays(DIAPAUSE_FALLBACK_DAYS);
    reason = 'days';
  }
  return { mode, conceivedMinute: start, wakeMinute: Math.round(start + implantMinutes + sleepDays * 1440), reason };
}

/**
 * 到点时她在什么阶段决定怎么办：
 * implant 照常着床；superfetation 走孕中受孕（窗口内，可能成胎中胎）；
 * pseudo 假孕中醒来：直接着床，假孕成真；wait 顺延（产后恢复、回归期）；lost 过了窗口、着不上床，胚胎消失。
 */
export function getWakeAction(stage, { menstrualStages = [], withinSuperfetationWindow = false } = {}) {
  const value = String(stage || '');
  if (menstrualStages.includes(value)) return 'implant';
  if (value === '孕早期' && withinSuperfetationWindow) return 'superfetation';
  if (value === '假孕期') return 'pseudo';
  if (['产后恢复', '回归期'].includes(value)) return 'wait';
  return 'lost';
}

/** 睡着的胚胎清单（存在 base.dormantEmbryos） */
export function getDormantEmbryos(base) {
  return Array.isArray(base?.dormantEmbryos) ? base.dormantEmbryos.filter((item) => item && item.fetus) : [];
}

export function describeDiapauseMode(mode) {
  return DIAPAUSE_MODES[mode]?.label || '';
}
