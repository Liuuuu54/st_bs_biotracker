// 测试用：混合池（1.6.1 起唯一的受孕模型）里每颗卵的运气在排卵时就由种子定下，
// 不吃 Math.random 的替身。要「这一颗一定会中」时，把现有卵的门槛压到极低。
import { enablePooledConception, invalidatePooledSegment, syncPooledEggs } from '../scripts/pooled_reproduction.js';

/**
 * 让 name 现有的每颗卵在有活性材料时马上受精；没接上共池的先从聊天时钟接上。
 * seed 固定时胎儿的随机通道（性别、胎重波动等）也固定，方便比较两次受孕。
 */
export function forceEggsToConceive(chatState, name, { threshold = 1e-9, seed } = {}) {
  const base = chatState?.characters?.[name]?.profile?.base;
  if (!base) throw new Error(`没有角色 ${name}`);
  const minutes = Math.max(0, Number(chatState.minutesPassed) || 0);
  enablePooledConception(base, minutes, seed === undefined ? {} : { seed });
  // 工具一进来就会接上共池（随机种子），要固定种子时直接换掉
  if (seed !== undefined) base.spermPool.seed = seed;
  const eggs = syncPooledEggs(base, minutes);
  for (const egg of eggs) Object.assign(egg, { threshold, remainingHazard: threshold });
  invalidatePooledSegment(base);
  return eggs.length;
}

/** 反过来：让现有的卵这一段都不会中（门槛极高） */
export function forceEggsToMiss(chatState, name) {
  return forceEggsToConceive(chatState, name, { threshold: 1e9 });
}

/** 清空 name 体内的精液与卵（测试只想看一次受孕时用），共池跟着同步 */
export function clearSpermAndEggs(chatState, name) {
  const base = chatState?.characters?.[name]?.profile?.base;
  if (!base) throw new Error(`没有角色 ${name}`);
  base.sperms = [];
  base.spermContacts = (Array.isArray(base.spermContacts) ? base.spermContacts : []).map((source) => ({ ...source, value: 0 }));
  base.eggs = 0;
  if (base.spermPool) {
    syncPooledEggs(base, Math.max(0, Number(chatState.minutesPassed) || 0));
    invalidatePooledSegment(base);
  }
}

/** 只固定共池的种子（着床、融合、胎儿随机通道都看它），不动卵的门槛 */
export function setPoolSeed(chatState, name, seed) {
  const base = chatState?.characters?.[name]?.profile?.base;
  if (!base) throw new Error(`没有角色 ${name}`);
  enablePooledConception(base, Math.max(0, Number(chatState.minutesPassed) || 0), { seed });
  base.spermPool.seed = seed;
  invalidatePooledSegment(base);
}

/** 依序试 prefix-0、prefix-1…，回传第一个让 run(seed) 为真的种子（确定的，不靠运气） */
export function findSeed(prefix, run, limit = 400) {
  for (let index = 0; index < limit; index += 1) {
    const seed = `${prefix}-${index}`;
    if (run(seed)) return seed;
  }
  throw new Error(`${prefix}：${limit} 个种子都不符合`);
}
