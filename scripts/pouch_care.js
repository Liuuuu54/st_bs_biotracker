import { getEmbryoTypeByRace, getRecoveryCoefficientByRace } from './race_config.js';

/**
 * 袋内育幼（1.8.2）。只管已经出生的幼体与不定型团块；待孵蛋走 egg_incubation.js，破壳后也不再进袋。
 *
 * child.pouchCare = { bornMinute, days, kind, bearer, holder, settledAt, caregivers: [{ name, minutes }], partial?, endedAt?, end? }
 *   days    从出生算到离袋的天数，出生时照幼体自己的血统定死，换人照护、再怀孕、冷热都不改
 *   kind    fetus 幼体、blob 不定型团块
 *   bearer  生下它的人（代孕的孩子会转到别人名下，所以要另外记）
 *   holder  现在由谁放在袋里，没有就是 null；同一时间最多一人
 *   end     weaned 到期离袋、stopped 没有人能接手而结束；有 endedAt 就不能再入袋
 * 孩子只留在原本的 children 里，袋里有谁一律由 holder 反查。
 */

const MINUTES_PER_DAY = 1440;
/** 超过这个天数的部分折半（袋兽族正好 168 天） */
export const POUCH_FOLD_DAYS = 168;

/** 出生到离袋几天。先算完再取整：獬豸 212.8 → 190.4 → 190 */
export function getPouchDays(race, bloodline = null, embryoType = null) {
  const coefficient = getRecoveryCoefficientByRace(race, bloodline);
  if ((embryoType || getEmbryoTypeByRace(race)) === '不定型') return Math.max(1, Math.round(28 * coefficient));
  const days = 56 * coefficient;
  return Math.max(1, Math.round(days <= POUCH_FOLD_DAYS ? days : POUCH_FOLD_DAYS + (days - POUCH_FOLD_DAYS) / 2));
}

/** 刚活产的孩子建立计时；还没决定由谁育幼（newborn），由 tools.js 看生母有没有袋 */
export function startPouchCare(child, embryoType, minute) {
  const bornMinute = Math.max(0, Math.round(Number(minute) || 0));
  return { bornMinute, days: getPouchDays(child.race, child.bloodline, embryoType), kind: embryoType === '不定型' ? 'blob' : 'fetus',
    bearer: null, holder: null, settledAt: bornMinute, caregivers: [], newborn: true };
}

export const getPouchLeaveMinute = (care) => care.bornMinute + care.days * MINUTES_PER_DAY;

/** 还能入袋或换人的孩子：有编号、直接活产、没结束也没到期 */
export function canPouchChild(child, minute) {
  const care = child?.pouchCare;
  return Boolean(child?.id && care && care.endedAt === undefined && getPouchLeaveMinute(care) > minute);
}

/** 把照护时间记到 minute；到期就离袋并封存。没有变动回原物件 */
export function settlePouchChild(child, minute) {
  const care = child?.pouchCare;
  if (!care || care.endedAt !== undefined) return child;
  const leave = getPouchLeaveMinute(care);
  const until = Math.min(minute, leave);
  const spent = care.holder ? until - care.settledAt : 0;
  const next = { ...care, settledAt: Math.max(care.settledAt, until), ...(spent > 0 ? { caregivers: addMinutes(care.caregivers, care.holder, spent) } : {}) };
  if (leave <= minute) Object.assign(next, { holder: null, endedAt: leave, end: 'weaned' });
  return spent > 0 || next.endedAt !== undefined || next.settledAt !== care.settledAt ? { ...child, pouchCare: next } : child;
}

function addMinutes(rows, name, minutes) {
  const list = Array.isArray(rows) ? rows : [];
  return list.some((row) => row.name === name) ? list.map((row) => (row.name === name ? { ...row, minutes: row.minutes + minutes } : row)) : [...list, { name, minutes }];
}

/** 改名：两个名字变成同一人时合并 */
export function renameInPouchCare(care, swap) {
  const caregivers = (care.caregivers || []).reduce((rows, row) => addMinutes(rows, swap(row.name), row.minutes), []);
  return { ...care, bearer: swap(care.bearer), holder: swap(care.holder), caregivers };
}

/** 全部孩子，附目前登记在谁名下 */
export function listAllChildren(characters) {
  return Object.entries(characters || {}).flatMap(([owner, item]) => (Array.isArray(item?.profile?.children) ? item.profile.children : []).map((child) => ({ owner, child })));
}

/** 这个人袋里现在的幼体与团块（含替别人育幼的） */
export function listPouchedChildren(characters, name) {
  return listAllChildren(characters).filter(({ child }) => child?.pouchCare?.holder === name);
}

/** 画面用的状态：第几天、共几天、还剩几天 */
export function describePouchProgress(care, minute) {
  const passed = Math.min(care.days, Math.max(0, (minute - care.bornMinute) / MINUTES_PER_DAY));
  return { days: care.days, passed, left: Math.max(0, care.days - passed), ratio: passed / care.days };
}

/** 给特写用：袋里几名幼体、几团，发育最久的那名走到几成 */
export function summarizePouchedYoung(characters, name, minute) {
  const list = listPouchedChildren(characters, name).map(({ child }) => child);
  if (!list.length) return null;
  const blobs = list.filter((child) => child.pouchCare.kind === 'blob').length;
  return { count: list.length - blobs, blobs, progress: Math.max(...list.map((child) => describePouchProgress(child.pouchCare, minute).ratio)),
    names: list.map((child) => String(child.name || '').trim()).filter(Boolean) };
}

/** 「霜 88 天、悠 80 天」；没有人育幼过回空字串 */
export function describePouchCaregivers(care) {
  const text = (care?.caregivers || []).map((row) => `${row.name} ${formatDays(row.minutes)}`).join('、');
  return text && care.partial ? `${text}（早期记录不全）` : text;
}

function formatDays(minutes) {
  const days = minutes / MINUTES_PER_DAY;
  return days >= 1 ? `${Math.round(days * 10) / 10} 天` : `${Math.max(1, Math.round(minutes / 60))} 小时`;
}

/** 破壳的孩子（含提前离壳）与带壳活产后在外孵化的都不进袋 */
const hatchedOutside = (child) => Boolean(child.incubation || child.secrecy || child.birth?.hatchProgress !== undefined || child.birth?.form === 'egg');

/**
 * 旧存档补上计时，出生时间由年龄反推；没有编号或年龄的孩子不猜。
 * - base.pouchBrood（以前只记「产后恢复期袋里几个」）：照人数从最后面的孩子认，当作一直由生母放在袋里。更早的照护标成 partial，不回填天数。
 * - 其余还没到期限的直接活产幼体：只补计时，之后可以托付。分不清是不是破壳来的（卵生、胎转卵生没有出生形式）不补。
 */
export function adoptLegacyPouchCare(character, name, minute) {
  const profile = character?.profile;
  if (!profile) return false;
  const { base = {} } = profile;
  const now = Math.max(0, Math.round(Number(minute) || 0));
  const brood = base.pouchBrood;
  if (brood !== undefined) delete base.pouchBrood;
  let changed = brood !== undefined;
  let held = brood && brood.kind !== 'egg' ? Math.max(0, Math.round(Number(brood.count) || 0)) : 0;
  const children = Array.isArray(profile.children) ? profile.children : [];
  for (let index = children.length - 1; index >= 0; index -= 1) {
    const child = children[index];
    if (!child?.id || child.age == null || child.pouchCare || hatchedOutside(child)) continue;
    const age = Number(child.age) * 365;
    if (!Number.isFinite(age)) continue;
    const inPouch = held > 0 && age <= (Number(base.days) || 0) + 1.5;
    const embryoType = inPouch && brood.kind === 'blob' ? '不定型' : child.birth?.embryoType || getEmbryoTypeByRace(child.race, child.bloodline);
    if (!inPouch && !child.birth?.form && ['卵生', '胎转卵生'].includes(embryoType)) continue;
    if (inPouch) held -= 1;
    const care = { bornMinute: Math.round(now - age * MINUTES_PER_DAY), days: getPouchDays(child.race, child.bloodline, embryoType), kind: embryoType === '不定型' ? 'blob' : 'fetus',
      bearer: name, holder: null, settledAt: now, caregivers: [], ...(inPouch ? { holder: name, partial: true } : {}) };
    if (getPouchLeaveMinute(care) <= now) {
      // 升级前就该离袋的直接结束，不补发通知
      if (!inPouch) continue;
      Object.assign(care, { holder: null, endedAt: getPouchLeaveMinute(care), end: 'weaned' });
    }
    child.pouchCare = care;
    changed = true;
  }
  return changed;
}
