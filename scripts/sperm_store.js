// 储精囊（1.6.3）：卵方把精子存起来，之后再放回子宫受精。
// 与子宫的混合池分开：不算子宫容量；收放由卵方控制，存着的月经、排精都带不走，放回子宫后才跟一般精液一样。
// 囊里只照卵方器官的半衰期衰减，不看精子品质。
// 每一份照旧带着精方、种族、血统与品质快照；同一精方同一快照的合成一份，存入时刻按量加权。
import { getMergedRacePhysiologyProfile, SPERM_STORAGE_DAYS_MAX } from './race_config.js';
import { getUterusVolumeFactor } from './body_size.js';

const MINUTES_PER_DAY = 1440;
/** 射进来时身体自动收进储精囊的比例 */
export const SPERM_STORE_AUTO_SHARE = 0.15;
/** 囊的容量：未孕子宫（100）的五分之一，再乘体型的容积倍率；不跟着孕期的子宫长大 */
export const SPERM_STORE_CAPACITY = 20;
/** 少于这个量的那份当作没了 */
const SPERM_STORE_EPSILON = 0.01;
/** 每个精方快照一份，超过时丢掉最少的 */
const SPERM_STORE_MAX_ENTRIES = 24;
/** 搬进、搬出时不跟着走的栏位：编号、接触时刻、子宫内的状态 */
const TRANSIENT_FIELDS = ['id', 'sourceId', 'minutesPassed', 'qualityAtDeposit', 'value', 'storedAtMinute', 'fertilityStatus', 'pooledView', 'sourceIds', 'storeLeak'];

const amount = (value) => (Number.isFinite(Number(value)) ? Math.max(0, Number(value)) : 0);
const round = (value) => Math.round(value * 1e6) / 1e6;

function stableJSON(value) {
  if (Array.isArray(value)) return `[${value.map(stableJSON).join(',')}]`;
  if (value && typeof value === 'object') return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${stableJSON(value[key])}`).join(',')}}`;
  return JSON.stringify(value);
}

/** 一份精子的身份（精方、种族、品质快照……），不含量与时刻 */
export function identityOf(source) {
  const result = JSON.parse(JSON.stringify(source || {}));
  for (const field of TRANSIENT_FIELDS) delete result[field];
  result.male = String(result.male ?? '');
  return result;
}

/**
 * 角色的储精半衰期（天），0＝不能储精。
 * 个体写明的（base.spermStorageDays，注册时照角色卡给）优先；没写照种族（混血看血统占比最大的那一族，不加权；百科覆写即时生效）。
 */
export function getSpermStorageDays(profile) {
  const base = profile?.base || {};
  const own = base.spermStorageDays;
  if (own !== undefined && own !== null && own !== '' && Number.isFinite(Number(own))) {
    return Math.max(0, Math.min(SPERM_STORAGE_DAYS_MAX, Number(own)));
  }
  const race = getMergedRacePhysiologyProfile(String(base.race || '人类'), base.bloodline ?? null, base);
  return Math.max(0, Math.min(SPERM_STORAGE_DAYS_MAX, Number(race?.spermStorageDays) || 0));
}

export function canStoreSperm(profile) {
  return getSpermStorageDays(profile) > 0;
}

/** 这个角色的囊装得下多少 */
export function getSpermStoreCapacity(profile) {
  return SPERM_STORE_CAPACITY * getUterusVolumeFactor(profile?.base);
}

/** 囊里还空着多少 */
export function getSpermStoreRoom(profile) {
  return Math.max(0, getSpermStoreCapacity(profile) - getSpermStoreTotal(profile?.base));
}

function storeOf(base, nowMinute) {
  if (!base.spermStore || typeof base.spermStore !== 'object' || !Array.isArray(base.spermStore.entries)) {
    base.spermStore = { entries: [], lastMinute: nowMinute };
  }
  return base.spermStore;
}

export function getSpermStoreEntries(base) {
  const entries = base?.spermStore?.entries;
  return Array.isArray(entries) ? entries.filter((entry) => amount(entry?.value) > 0) : [];
}

export function getSpermStoreTotal(base) {
  return getSpermStoreEntries(base).reduce((sum, entry) => sum + amount(entry.value), 0);
}

/**
 * 衰减到 nowMinute：每份乘 0.5^(经过天数 ÷ 半衰期)。指数衰减怎么切都一样，所以逐日推进与一次跳都相同。
 * 能力没了（种族改掉、个体改成 0）时照一天减半，很快清空。
 */
export function decaySpermStore(base, nowMinute, halfLifeDays) {
  const store = base?.spermStore;
  if (!store || !Array.isArray(store.entries)) return;
  const now = amount(nowMinute);
  const last = Number.isFinite(Number(store.lastMinute)) ? Number(store.lastMinute) : now;
  const elapsed = now - last;
  if (elapsed > 0) {
    const halfLife = Math.max(1, amount(halfLifeDays)) * MINUTES_PER_DAY;
    const factor = 0.5 ** (elapsed / halfLife);
    for (const entry of store.entries) entry.value = amount(entry.value) * factor;
  }
  store.entries = store.entries.filter((entry) => amount(entry.value) >= SPERM_STORE_EPSILON);
  store.lastMinute = Math.max(last, now);
}

/**
 * 收进储精囊。parts：[{ ...精子身份, value }]。同一身份的合成一份，存入时刻按量加权（「约 N 天前存的」）。
 * capacity 是囊的容量（getSpermStoreCapacity）；呼叫端先照空位取量，万一还是超过就按比例挤掉，回传 { stored, spilled }。
 */
export function addToSpermStore(base, parts, nowMinute, capacity = Infinity) {
  const now = amount(nowMinute);
  const store = storeOf(base, now);
  let stored = 0;
  for (const part of Array.isArray(parts) ? parts : []) {
    const value = amount(part?.value);
    if (!(value > 0)) continue;
    const identity = identityOf(part);
    const key = stableJSON(identity);
    const at = Number.isFinite(Number(part.storedAtMinute)) ? Number(part.storedAtMinute) : now;
    const existing = store.entries.find((entry) => stableJSON(identityOf(entry)) === key);
    if (existing) {
      const total = amount(existing.value) + value;
      existing.storedAtMinute = round((amount(existing.storedAtMinute) * amount(existing.value) + at * value) / total);
      existing.value = total;
    } else store.entries.push({ ...identity, value, storedAtMinute: at });
    stored += value;
  }
  let spilled = 0;
  const total = getSpermStoreTotal(base);
  const cap = Number(capacity);
  if (Number.isFinite(cap) && cap >= 0 && total > cap) {
    const ratio = cap > 0 ? cap / total : 0;
    for (const entry of store.entries) entry.value = amount(entry.value) * ratio;
    spilled = total - cap;
  }
  store.entries = store.entries.filter((entry) => amount(entry.value) >= SPERM_STORE_EPSILON)
    .sort((a, b) => amount(b.value) - amount(a.value)).slice(0, SPERM_STORE_MAX_ENTRIES)
    .sort((a, b) => amount(a.storedAtMinute) - amount(b.storedAtMinute));
  if (!Number.isFinite(Number(store.lastMinute))) store.lastMinute = now;
  return { stored: stored - spilled, spilled };
}

/** 只取某位精方的（male 有给时）；名字前后空白不算 */
// 卵液（1.6.5）一份只带一颗卵，拆开搬会变成好几颗：收进储精囊、转给别人都不碰它
const pick = (male) => {
  const name = String(male ?? '').trim();
  return name ? (source) => !source?.ovumFusion && String(source?.male ?? '').trim() === name : (source) => !source?.ovumFusion;
};

/** 排卵时储精囊自动漏出来的比例（鸟类储精管在排卵前后放精的简化） */
export const SPERM_STORE_OVULATION_LEAK = 0.2;
/**
 * 排卵时漏出来那份的受孕力倍数（1.6.4）。共池的清除是一条线，漏出来的量少、跟阴道残精一起被冲淡，
 * 不加成几乎不可能受孕；现实里储精管就放在卵旁边。只给自动漏出，她主动放出来的不加（那份量大，本来就够）
 */
export const SPERM_STORE_LEAK_RATE_BOOST = 10;

/**
 * 从储精囊各份按比例取出 amount（不看品质），回传取出的各份 [{ ...身份, value, storedAtMinute }]。
 * male 有给时只取那位精方的。
 */
export function takeFromSpermStore(base, request, { male = '' } = {}) {
  const entries = getSpermStoreEntries(base).filter(pick(male));
  const total = entries.reduce((sum, entry) => sum + amount(entry.value), 0);
  if (!(total > 0) || !(amount(request) > 0)) return [];
  const fraction = Math.min(1, amount(request) / total);
  const parts = entries.map((entry) => ({ ...JSON.parse(JSON.stringify(entry)), value: amount(entry.value) * fraction }));
  for (const entry of entries) entry.value = amount(entry.value) * (1 - fraction);
  base.spermStore.entries = base.spermStore.entries.filter((entry) => amount(entry.value) >= SPERM_STORE_EPSILON);
  return parts.filter((part) => part.value > 0);
}

/** 从子宫的接触纪录各份按比例取出（收进储精囊用；不看品质，只是吸上去）；male 有给时只收那位精方的 */
export function takeFromUterus(base, request, { male = '' } = {}) {
  const contacts = Array.isArray(base?.spermContacts) ? base.spermContacts : [];
  const chosen = pick(male);
  const total = contacts.filter(chosen).reduce((sum, source) => sum + amount(source.value), 0);
  if (!(total > 0) || !(amount(request) > 0)) return [];
  const fraction = Math.min(1, amount(request) / total);
  const parts = [];
  base.spermContacts = contacts.map((source) => {
    const value = amount(source.value);
    if (!(value > 0) || !chosen(source)) return source;
    parts.push({ ...identityOf(source), value: value * fraction });
    return { ...source, value: value * (1 - fraction) };
  });
  return parts;
}

/** 囊里有哪几位精方（量大的在前） */
export function listSpermStoreMales(base) {
  return summarizeSpermStore(base).map((group) => group.male);
}

/** 按精方汇总：[{ male, value, storedAtMinute（最早那份） }]，量大的在前 */
export function summarizeSpermStore(base) {
  const groups = new Map();
  for (const entry of getSpermStoreEntries(base)) {
    const male = String(entry.male || '未知');
    const group = groups.get(male) || { male, value: 0, storedAtMinute: Infinity };
    group.value += amount(entry.value);
    group.storedAtMinute = Math.min(group.storedAtMinute, amount(entry.storedAtMinute));
    groups.set(male, group);
  }
  return [...groups.values()].sort((a, b) => b.value - a.value);
}

/** 「多少天前存的」：不到一天写几小时 */
export function describeStoredAge(storedAtMinute, nowMinute) {
  const minutes = Math.max(0, amount(nowMinute) - amount(storedAtMinute));
  if (minutes < MINUTES_PER_DAY) return `${Math.max(1, Math.round(minutes / 60))} 小时前`;
  return `${Math.round(minutes / MINUTES_PER_DAY)} 天前`;
}

/**
 * 给模型看的一句（1.6.3）：有储精囊才送；囊里有谁的、多久以前存的、多快减半，封着时写明。
 * open 由调用方给（孕早期窗口要看工具那边的异期复孕窗口）。
 */
export function describeSpermStore(profile, nowMinute, { open = true } = {}) {
  const days = getSpermStorageDays(profile);
  if (!(days > 0)) return '';
  const groups = summarizeSpermStore(profile?.base).filter((group) => group.value >= 0.5);
  const full = `／满约 ${Math.round(getSpermStoreCapacity(profile))}`;
  const contents = groups.length > 0
    ? `囊里约 ${Math.round(groups.reduce((sum, group) => sum + group.value, 0))}${full}：${groups.map((group) => `${group.male} 约 ${Math.round(group.value)}（最早${describeStoredAge(group.storedAtMinute, nowMinute)}存的）`).join('、')}`
    : `囊里是空的（满约 ${Math.round(getSpermStoreCapacity(profile))}）`;
  const halfLife = `约 ${Math.round(days * 10) / 10} 天减半`;
  return `有储精囊，${contents}；${halfLife}；收放由她控制，存着的不会受孕、月经与排精也带不走，放回子宫才会${open ? '' : '；现在宫颈封着，收不进也放不出'}`;
}
