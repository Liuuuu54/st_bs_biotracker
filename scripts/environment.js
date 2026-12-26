import { SEASON_HEATS, dateAt, getActiveCalendar, listHeatSpans } from './calendar.js';
import { getEggCare, getEggHeatWindow, getNestHeat, isEggHeatSensitive } from './egg_incubation.js';

/**
 * 身边的冷热（1.8.2）：角色与精方各自的局部环境、命名巢穴与控温设备。
 * 只有资料与查询；会动到存档的交易在 tools.js，一律先照旧条件结清再改。
 */

const MINUTES_PER_DAY = 1440;
const own = (object, key) => (object && Object.hasOwn(object, key) ? object[key] : null);
const readMinute = (value) => (value !== null && value !== undefined && value !== '' && Number.isFinite(Number(value)) ? Math.max(0, Math.round(Number(value))) : null);
const isHeat = (value) => typeof value === 'string' && Object.hasOwn(SEASON_HEATS, value);

// ---- 局部环境 ----

/** 存档里的局部环境：没设或缺到期时间都当没有 */
export function normalizeEnvHeatFields(value) {
  const until = readMinute(value?.envHeatUntilMinute);
  return isHeat(value?.envHeat) && until !== null ? { envHeat: value.envHeat, envHeatUntilMinute: until } : {};
}

/** 这个人的局部环境记在哪：有卵方档案的一律记那份，否则精方档案；都没有回 null */
export function getEnvRecord(chatState, name) {
  return own(chatState?.characters, name)?.profile || own(chatState?.sires, name) || null;
}

/** minute 所在那个故事日的开始；有历法照当地 00:00，没有就照经过时间每 1440 分钟一日 */
export function storyDayStart(cal, minute) {
  if (!cal) return Math.floor(minute / MINUTES_PER_DAY) * MINUTES_PER_DAY;
  const date = dateAt(cal, minute);
  return minute - date.hour * 60 - date.minute;
}
export const nextStoryMidnight = (cal, minute) => storyDayStart(cal, minute) + MINUTES_PER_DAY;

export function getEnvHeat(chatState, name, minute = Number(chatState?.minutesPassed) || 0) {
  const { envHeat = null, envHeatUntilMinute } = normalizeEnvHeatFields(getEnvRecord(chatState, name));
  return envHeat && envHeatUntilMinute > minute ? envHeat : null;
}

export function getSeasonHeat(minute, cal = getActiveCalendar()) {
  return cal ? listHeatSpans(cal, minute, minute + 1)[0].heat : 'mild';
}

/** 画面与提示词用：现在的冷热、哪来的、覆写到什么时候 */
export function getEnvHeatInfo(chatState, name) {
  const now = Math.max(0, Number(chatState?.minutesPassed) || 0);
  const cal = getActiveCalendar();
  const envHeat = getEnvHeat(chatState, name, now);
  if (envHeat) return { envHeat, untilMinute: getEnvRecord(chatState, name).envHeatUntilMinute, heat: envHeat, source: 'override' };
  return { envHeat: null, untilMinute: null, heat: getSeasonHeat(now, cal), source: cal?.seasons?.length ? 'season' : 'default' };
}

/** 给模型看的一句话；没有设定也没有季节就回空字串 */
export function describeEnvHeat({ heat, source }) {
  return source === 'default' ? '' : `${SEASON_HEATS[heat]}（${source === 'override' ? '剧情设定，到今天结束' : '跟季节'}）`;
}

/** heat 给 null 就是改回跟季节；设定的到下一个故事午夜为止 */
export function writeEnvHeat(record, heat, minute, cal = getActiveCalendar()) {
  delete record.envHeat;
  delete record.envHeatUntilMinute;
  if (heat) Object.assign(record, { envHeat: heat, envHeatUntilMinute: nextStoryMidnight(cal, minute) });
}

const listEnvRecords = (chatState) => [
  ...Object.values(chatState?.characters || {}).map((item) => item?.profile),
  ...Object.values(chatState?.sires || {}),
].filter((record) => record?.envHeat || record?.envHeatUntilMinute !== undefined);

/** 到期的清掉（恰好在到期那一分钟也清）；呼叫前要先把冷热累计到 minute */
export function clearExpiredEnvHeat(chatState, minute) {
  for (const record of listEnvRecords(chatState)) {
    if (!((normalizeEnvHeatFields(record).envHeatUntilMinute ?? -1) > minute)) writeEnvHeat(record, null, minute);
  }
}

// ---- 巢穴 ----
// chatState.nests = [{ id, name, device: null | { on, heat } }]，chatState.nextNestId 只增不减，删掉的编号不重用。

export function normalizeNests(value) {
  const nests = [];
  for (const raw of Array.isArray(value) ? value : []) {
    const id = String(raw?.id || '').trim();
    const name = String(raw?.name || '').trim();
    if (!id || !name || nests.some((nest) => nest.id === id)) continue;
    nests.push({ id, name, device: isHeat(raw.device?.heat) ? { on: raw.device.on === true, heat: raw.device.heat } : null });
  }
  return nests;
}

export function normalizeNextNestId(nests, value) {
  const used = nests.map((nest) => Number(/^nest-(\d+)$/.exec(nest.id)?.[1]) || 0);
  return Math.max(1, Math.floor(Number(value) || 1), ...used.map((id) => id + 1));
}

/** 快照与存档用的两栏；没有巢就不写 */
export function exportNests(chatState) {
  const nests = normalizeNests(chatState?.nests);
  const nextNestId = normalizeNextNestId(nests, chatState?.nextNestId);
  return nests.length || nextNestId > 1 ? { nests, nextNestId } : {};
}

export function restoreNests(chatState, payload) {
  const next = exportNests(payload);
  if (next.nests) Object.assign(chatState, next);
  else { delete chatState.nests; delete chatState.nextNestId; }
}

export const findNest = (chatState, id) => (chatState?.nests || []).find((nest) => nest.id === id) || null;
export const findNestsByName = (chatState, name) => (chatState?.nests || []).filter((nest) => nest.name === String(name ?? '').trim());

/** 蛋现在在哪：{ type: 'nest', nestId, name } | { type: 'carried', name } | { type: 'unknown' } | { type: 'none' } */
export function getEggLocation(chatState, owner, egg) {
  const care = getEggCare(egg);
  if (care.site !== 'environment') return { type: 'carried', name: care.holder || owner };
  const nest = care.nestId ? findNest(chatState, care.nestId) : null;
  if (nest) return { type: 'nest', nestId: nest.id, name: nest.name };
  if (egg.location?.type === 'carried' && egg.location.name) return { type: 'carried', name: egg.location.name };
  return { type: egg.location?.type === 'unknown' ? 'unknown' : 'none' };
}

/** 全部的蛋，连同蛋主：[{ owner, egg }] */
export function listAllEggs(chatState) {
  return Object.entries(chatState?.characters || {}).flatMap(([owner, item]) => (Array.isArray(item?.profile?.hatchingEggs) ? item.profile.hatchingEggs : []).map((egg) => ({ owner, egg })));
}

/** 结清一颗蛋要的外在条件（settleEgg、accrueEggHeat 的 env） */
export function getEggEnv(chatState, owner, egg) {
  const care = getEggCare(egg);
  return {
    owner,
    envHeat: care.site === 'environment' ? null : getEnvHeat(chatState, care.holder || owner),
    nestHeat: care.nestId ? getNestHeat(findNest(chatState, care.nestId)) : null,
  };
}

// ---- 切点 ----

/**
 * 从 from 起第一个「有人孵、感温窗内、又会冷」的故事日，回传那天的开始（>= from）；没有回 null。
 * 孵化者自然长肚撑开衣服只在这些日子的开头取样，其余日子不必切，跳很多年也不会逐日走。
 */
export function nextShieldSample(egg, from, cal) {
  if (getEggCare(egg).site === 'environment' || !isEggHeatSensitive(egg)) return null;
  const window = getEggHeatWindow(egg);
  for (const span of listHeatSpans(cal, Math.max(from, window.from), window.to)) {
    if (span.heat !== 'cool') continue;
    const start = storyDayStart(cal, span.from);
    if (start >= from) return start;
    if (start + MINUTES_PER_DAY < span.to) return start + MINUTES_PER_DAY;
  }
  return null;
}

/** 推进时间要在哪一分钟切开：最早的局部环境到期或衣物取样；没有回 Infinity */
export function nextThermalCut(chatState, minute) {
  const cal = getActiveCalendar();
  const cuts = listEnvRecords(chatState).map((record) => normalizeEnvHeatFields(record).envHeatUntilMinute);
  for (const { owner, egg } of listAllEggs(chatState)) {
    if (own(chatState.characters, getEggCare(egg).holder || owner)?.profile) cuts.push(nextShieldSample(egg, minute + 1, cal));
  }
  return Math.min(Infinity, ...cuts.filter((at) => at > minute));
}
