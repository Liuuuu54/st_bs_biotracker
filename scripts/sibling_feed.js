// 手足宫斗：让食、抢食与伴生卵的分享与争夺（1.7.2，SIBLING_RIVALRY_PLAN §2、NOURISHMENT_ORGAN_PLAN 1.7.2）。
// 只处理实际资源与动作，不推定搶愛动机：没有偏心门槛、安抚倍率、掉宠惩罚或优先解压。
// 纯计算：所有输入取互动前同一份快照；随机由呼叫端给，快进、读档不重掷。

const clamp = (value, min, max) => Math.max(min, Math.min(max, Number.isFinite(Number(value)) ? Number(value) : min));

/** 活动档（安静／一般／好动／激烈）的力量倍率与活动倾向 */
export const FEED_ACTIVITY_FORCE = Object.freeze([0.95, 1, 1.1, 1.2]);
export const FEED_ACTIVITY_TENDENCY = Object.freeze([0, 0.25, 0.6, 1]);
/** 鏡頭外故事日基础互动机率（沿用 OFFSCREEN_SIBLING_CHANCE） */
export const SIBLING_BASE_CHANCE = Object.freeze([0, 0, 0.15, 0.3]);

/**
 * 互动前快照：{ ratio R（无需求为 null）, health 0～100, weight, level 0～3 }。
 * 回传 { L, H, S, V, F, A }。
 */
export function getRivalryState({ ratio = 1, health = 50, weight = 1, level = 1 } = {}) {
  const hasNeed = Number.isFinite(Number(ratio));
  const R = hasNeed ? Number(ratio) : 1;
  const L = clamp(1 - R, 0, 1);
  const H = clamp((50 - health) / 40, 0, 1);
  const S = hasNeed ? 0.65 * L + 0.35 * H : 0.35 * H;
  const V = clamp(health / 40, 0.25, 1);
  const lv = Math.max(0, Math.min(3, Math.round(Number(level) || 0)));
  const F = Math.sqrt(Math.max(0.01, Number(weight) || 1)) * FEED_ACTIVITY_FORCE[lv] * V;
  return { R, L, H, S, V, F, A: FEED_ACTIVITY_TENDENCY[lv], hasNeed, health: Number(health) || 0 };
}

/** 让食机率（i 让给 j）；资格（健康 ≥ 40、对方 R < 1、自己 R 高于对方）由 canGiveFood 先判 */
export function getGiveChance(giver, taker) {
  const D = clamp(giver.R - taker.R, 0, 1);
  const B = clamp((giver.health - 40) / 40, 0, 1);
  return clamp(0.1 + 0.3 * D + 0.3 * taker.S + 0.2 * B - 0.4 * giver.S, 0, 0.9);
}

export function canGiveFood(giver, taker) {
  return giver.health >= 40 && taker.hasNeed && taker.R < 1 && giver.R > taker.R;
}

/** 抢食意愿（i 抢 j） */
export function getStealWill(actor, target) {
  return clamp(0.05 + 0.5 * (actor.R < 1 ? actor.S : 0) + 0.2 * actor.A + 0.25 * clamp(target.R - actor.R, 0, 1), 0, 0.9);
}

export function getAttack(actor) {
  return actor.F * (1 + 0.25 * actor.S);
}

export function getDefense(target) {
  return target.F * (1 + 0.2 * target.S);
}

/** 一般抢食（推挤）成功率 */
export function getStealSuccess(actor, target) {
  const attack = getAttack(actor);
  const defense = getDefense(target);
  return clamp(attack / (attack + defense), 0.15, 0.85);
}

/**
 * 子宫乳：让乳量（i 是供者）与搶乳量（i 是取者）。N 为当段需求、X 为可分配的实得乳量。
 * 只转移实际可用的乳量；85% 与 70% 只限制本次可转出量。
 */
export function getMilkGiveAmount({ giverDemand, giverGot, takerDemand, takerGot }) {
  return Math.max(0, Math.min(0.15 * giverDemand, Math.max(0, giverGot - 0.85 * giverDemand), Math.max(0, takerDemand - takerGot)));
}

export function getMilkStealAmount({ actorDemand, actorGot, actorS, targetDemand, targetGot }) {
  return Math.max(0, Math.min((0.05 + 0.1 * actorS) * actorDemand, Math.max(0, targetGot - 0.7 * targetDemand), Math.max(0, 1.35 * actorDemand - actorGot)));
}

/** 伴生卵持有量对分享的倍率：0／1／2／3～4／≥5 颗 */
export function getEggStockFactor(count) {
  const n = Math.max(0, Math.floor(Number(count) || 0));
  if (n <= 0) return 0;
  if (n === 1) return 0.5;
  if (n === 2) return 0.8;
  if (n <= 4) return 1;
  return 1.2;
}

/** 分享率 = min(0.95, 让食机率 × 库存倍率)；持有者健康低于 40 不自主分享 */
export function getEggShareChance(holder, taker, count) {
  if (holder.health < 40) return 0;
  return Math.min(0.95, getGiveChance(holder, taker) * getEggStockFactor(count));
}

/** 最后一颗的保护倍率；健康低于 40 时绝对禁止被抢（回传 Infinity） */
export function getLastEggProtection(holderHealth, count) {
  if (Math.floor(Number(count) || 0) > 1) return 1;
  const h = Number(holderHealth) || 0;
  if (h < 40) return Infinity;
  if (h >= 70) return 1;
  if (h >= 50) return 1.25;
  return 1.5;
}

/** 搶卵成功率：取代一般胜率，不连掷两次攻防 */
export function getEggStealSuccess(actor, holder, count) {
  const protection = getLastEggProtection(holder.health, count);
  if (!Number.isFinite(protection)) return 0;
  const attack = getAttack(actor);
  const guard = getDefense(holder) * 1.2 * protection;
  return clamp(attack / (attack + guard), 0.1, 0.8);
}

/** 互动机率（每胎每故事日一次检定）；鏡頭外另乘 0.5 */
export function getRivalryChance(state, level, away = false) {
  const base = SIBLING_BASE_CHANCE[Math.max(0, Math.min(3, Math.round(Number(level) || 0)))];
  const chance = Math.min(0.75, base + (state.hasNeed && state.R < 1 ? 0.45 * state.S : 0));
  return chance * (away ? 0.5 : 1);
}

/** 全窩每日自主上限 min(4, ceil(存活胎数 / 5)) */
export function getDailyRivalryCap(liveCount) {
  return Math.min(4, Math.ceil(Math.max(0, Number(liveCount) || 0) / 5));
}

/** Fisher–Yates：发起者与邻居一律洗牌，不依阵列顺序或编号先到先得 */
export function shuffle(list, random = Math.random) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * 同轮冲突裁定：配对互斥（每胎至多参与一组转移）、多胎抢同卵取进攻值最高者、
 * 双向对撞并成一次攻防、多胎压同器官取 F 最高者。
 * intents：[{ actor, target, kind, resource, strength, organId? }]；回传保留下来的意图。
 */
export function arbitrateIntents(intents, random = Math.random) {
  const kept = [];
  const busy = new Set();
  // 双向对撞：同一对互搶／互推只留一笔（先依洗牌后的顺序，力量另由攻防决定胜方）
  const pairKey = (a, b) => [a, b].map(String).sort().join('↔');
  const seenPairs = new Set();
  // 多胎抢同一持有者的卵：进攻值最高者（平手随机）取得唯一发起权
  const eggByHolder = new Map();
  const pressByOrgan = new Map();
  const order = shuffle(intents, random);
  for (const intent of order) {
    if (intent.resource === 'egg' && intent.kind !== 'self') {
      const best = eggByHolder.get(intent.target);
      if (!best || intent.strength > best.strength || (intent.strength === best.strength && random() < 0.5)) eggByHolder.set(intent.target, intent);
    }
    if (intent.kind === 'press' && intent.organId) {
      const best = pressByOrgan.get(intent.organId);
      if (!best || intent.strength > best.strength || (intent.strength === best.strength && random() < 0.5)) pressByOrgan.set(intent.organId, intent);
    }
  }
  for (const intent of order) {
    if (intent.resource === 'egg' && intent.kind !== 'self' && eggByHolder.get(intent.target) !== intent) continue;
    if (intent.kind === 'press' && intent.organId && pressByOrgan.get(intent.organId) !== intent) continue;
    if (intent.kind === 'self') {
      kept.push(intent);
      continue;
    }
    const key = pairKey(intent.actor, intent.target);
    if (seenPairs.has(key)) continue;
    if (busy.has(intent.actor) || busy.has(intent.target)) continue;
    seenPairs.add(key);
    busy.add(intent.actor);
    busy.add(intent.target);
    kept.push(intent);
  }
  return kept;
}
