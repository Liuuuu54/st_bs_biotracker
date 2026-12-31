// 长期身材变化（bsGrowBody）的季度判定（1.8.3）：每人每个历法季最多成功变更一次。
// 只存 base.bodyChangedAtMinute（上次成功改值的故事分钟；null＝没用过，0 是有效纪录），
// 其余一律用目前聊天的历法即时算，换历法不改写纪录。
import { dateAt, dayNumberOf, formatStoryDate, getActiveCalendar, minutesAtDate, nextAnchorMinutes, previousAnchorMinutes, yearDays } from './calendar.js';

const MINUTES_PER_DAY = 1440;
/** 没有历法时一季的长度 */
export const FALLBACK_SEASON_DAYS = 90;

/** 没用过回 null；0 与 '0' 都是有效纪录 */
export function normalizeGrowthMinute(value) {
  if (value === null || value === undefined || value === '' || typeof value === 'boolean') return null;
  const minute = Number(value);
  return Number.isFinite(minute) && minute >= 0 ? minute : null;
}

/** 分四等分的一年里，第 quarter 段从第几天开始 */
const quarterDay = (days, quarter) => Math.floor((days * quarter) / 4);

/** 这一刻所在季度的开始与下一季的开始（故事分钟；开始可能早于故事第 0 分钟） */
export function getSeasonWindow(minute, cal = getActiveCalendar()) {
  const now = Number(minute) || 0;
  if (!cal) {
    const length = FALLBACK_SEASON_DAYS * MINUTES_PER_DAY;
    const start = Math.floor(now / length) * length;
    return { start, next: start + length };
  }
  if (cal.seasons?.length) {
    const starts = cal.seasons.map((item) => previousAnchorMinutes(cal, item, now)).filter((value) => value !== null);
    const nexts = cal.seasons.map((item) => nextAnchorMinutes(cal, item, now)).filter((value) => value !== null);
    if (starts.length && nexts.length) return { start: Math.max(...starts), next: Math.min(...nexts) };
  }
  const { year, month, day } = dateAt(cal, now);
  const first = minutesAtDate(cal, year, 1, 1);
  const days = yearDays(cal, year);
  const elapsed = dayNumberOf(cal, year, month, day) - dayNumberOf(cal, year, 1, 1);
  let quarter = 3;
  while (quarter > 0 && quarterDay(days, quarter) > elapsed) quarter -= 1;
  return { start: first + quarterDay(days, quarter) * MINUTES_PER_DAY, next: first + quarterDay(days, quarter + 1) * MINUTES_PER_DAY };
}

/** 上次改值与现在是不是同一季；changedAt 比现在还晚（穿越、改日期）时当作还在用过的那一季 */
export function getGrowthWindow(changedAtMinute, nowMinute, cal = getActiveCalendar()) {
  const now = Math.max(0, Number(nowMinute) || 0);
  const changedAt = normalizeGrowthMinute(changedAtMinute);
  const current = getSeasonWindow(now, cal);
  const available = changedAt === null || getSeasonWindow(changedAt, cal).start < current.start;
  const nextUnlockMinute = available ? null : current.next;
  return {
    available,
    changedAtMinute: changedAt,
    seasonStart: current.start,
    nextUnlockMinute,
    nextUnlockText: available ? '' : describeUnlock(nextUnlockMinute, now, cal),
  };
}

function describeUnlock(minute, now, cal) {
  const days = Math.max(1, Math.ceil((minute - now) / MINUTES_PER_DAY));
  return cal ? `${formatStoryDate(cal, minute)}（约 ${days} 天后）` : `故事第 ${Math.floor(minute / MINUTES_PER_DAY)} 日（约 ${days} 天后）`;
}

/** 这个人本季还能不能用 bsGrowBody；没有这个人回 null */
export function getGrowthAvailability(chatState, name) {
  const key = String(name || '').trim();
  const own = (object) => (object && Object.hasOwn(object, key) ? object[key] : null);
  const character = own(chatState?.characters);
  const base = character ? character.profile?.base : own(chatState?.sires)?.profile?.base;
  if (!character && !own(chatState?.sires)) return null;
  return getGrowthWindow(base?.bodyChangedAtMinute, chatState?.minutesPassed);
}
