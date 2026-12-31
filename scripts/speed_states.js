// 通用变速（1.7.6）：妊娠、分娩（产兆前驱～第三产程与产后恢复）、需求三轴互相独立。
//
// 个体倍率（注册、追踪页调适）：
//   妊娠 bio.gestationModifierMultiplier（沿用旧栏位），或 bio.gestationTargetDays 直接写目标孕期天数
//   分娩 bio.laborSpeedMultiplier、需求 bio.needSpeedMultiplier，缺值＝1
// 具名状态 profile.speedStates[]：
//   { id, name, reason, source: 'player'|'model', gestation, gestationDays?, labor, need,
//     duration: 'permanent'|'pregnancy'|'timed'|'condition', since, until?, condition? }
// 每一轴＝种族 × 个体 × 所有状态，乘完才限幅。这里只放纯函式；计时与到期通知在 tools.js。
import { DUE_DATE_DAYS, GESTATION_SPEED_MAX, GESTATION_SPEED_MIN, LABOR_STAGES, PREGNANCY_STAGES } from './stage_config.js';

export const LABOR_SPEED_MAX = 24;
export const NEED_SPEED_MAX = 10;
/** 单一妊娠倍率的上限：最慢的种族（0.03）也乘得到有效孕速上限 */
export const GESTATION_MODIFIER_MAX = Math.ceil(GESTATION_SPEED_MAX / GESTATION_SPEED_MIN);
/** 目标孕期天数：1 天＝有效孕速上限，最长照最慢孕速 */
export const GESTATION_TARGET_MIN_DAYS = DUE_DATE_DAYS / GESTATION_SPEED_MAX;
export const GESTATION_TARGET_MAX_DAYS = Math.floor(DUE_DATE_DAYS / GESTATION_SPEED_MIN);
export const SPEED_AXIS_MAX = Object.freeze({ gestation: GESTATION_MODIFIER_MAX, labor: LABOR_SPEED_MAX, need: NEED_SPEED_MAX });
export const SPEED_AXES = Object.freeze(Object.keys(SPEED_AXIS_MAX));
export const SPEED_AXIS_LABELS = Object.freeze({ gestation: '妊娠', labor: '分娩与恢复', need: '需求' });
export const SPEED_DURATIONS = Object.freeze(['permanent', 'pregnancy', 'timed', 'condition']);
export const MAX_SPEED_STATES = 12;
/** 需求倍率管这些随时间的累积；陪伴与忍耐时限维持原速 */
export const NEED_SPEED_KEYS = Object.freeze(['food', 'thirst', 'urine', 'stool', 'sleep', 'odor', 'milk', 'flux']);

const text = (value, max) => String(value ?? '').trim().slice(0, max);
const given = (value) => value !== undefined && value !== null && value !== '' && Number.isFinite(Number(value));
const limit = (value, max, fallback = 1) => (given(value) ? Math.max(0, Math.min(max, Number(value))) : fallback);

export function normalizeTargetDays(value) {
  if (!given(value) || !(Number(value) > 0)) return null;
  return Math.max(GESTATION_TARGET_MIN_DAYS, Math.min(GESTATION_TARGET_MAX_DAYS, Number(value)));
}

/** 目标孕期天数 → 有效孕速（以标准 280 有效孕日反算：1 天 280 倍、7 天 40 倍） */
export function targetDaysToSpeed(days) {
  const target = normalizeTargetDays(days);
  return target === null ? null : DUE_DATE_DAYS / target;
}

export function normalizeSpeedStates(list) {
  if (!Array.isArray(list)) return [];
  const names = new Set();
  const result = [];
  for (const item of list) {
    const name = text(item?.name, 40);
    if (!name || names.has(name)) continue;
    const duration = SPEED_DURATIONS.includes(item.duration) ? item.duration : 'permanent';
    if (duration === 'timed' && !given(item.until)) continue;
    const days = normalizeTargetDays(item.gestationDays);
    names.add(name);
    result.push({
      id: Number.isInteger(Number(item.id)) && Number(item.id) > 0 ? Number(item.id) : 0,
      name,
      reason: text(item.reason, 200),
      source: item.source === 'player' ? 'player' : 'model',
      gestation: days === null ? limit(item.gestation, GESTATION_MODIFIER_MAX) : 1,
      ...(days === null ? {} : { gestationDays: days }),
      labor: limit(item.labor, LABOR_SPEED_MAX),
      need: limit(item.need, NEED_SPEED_MAX),
      duration,
      since: given(item.since) ? Math.max(0, Number(item.since)) : 0,
      ...(duration === 'timed' ? { until: Number(item.until) } : {}),
      ...(duration === 'condition' ? { condition: text(item.condition, 200) } : {}),
    });
  }
  const kept = result.slice(-MAX_SPEED_STATES);
  let next = Math.max(0, ...kept.map((item) => item.id));
  const ids = new Set();
  for (const item of kept) {
    if (!item.id || ids.has(item.id)) item.id = next += 1;
    ids.add(item.id);
  }
  return kept;
}

/** 纯精方只有需求一轴（1.8.3）：1、空白与写坏的回 null（不存） */
export function normalizeNeedMultiplier(value) {
  if (!given(value) || Number(value) < 0 || Number(value) === 1) return null;
  return Math.min(NEED_SPEED_MAX, Number(value));
}

/** 纯精方的具名状态：只留需求轴；没动到需求的、跟着「本次妊娠」的都不成立 */
export function normalizeNeedSpeedStates(list) {
  return normalizeSpeedStates(list).filter((item) => item.need !== 1 && item.duration !== 'pregnancy')
    .map(({ gestationDays: _days, ...item }) => ({ ...item, gestation: 1, labor: 1 }));
}

/**
 * 纯精方那份接回卵方：需求轴、期限与来源以他那份为准，同名状态的妊娠、分娩轴留卵方原本的。
 * 卵方原有、带需求倍率而他那份已经没有的，就是当精方时解除或到期了，不带回来。
 */
export function mergeNeedSpeedStates(eggStates, sireStates) {
  const shared = new Map(normalizeNeedSpeedStates(sireStates).map((item) => [item.name, item]));
  const merged = normalizeSpeedStates(eggStates).flatMap((old) => {
    const match = shared.get(old.name);
    if (!match) return old.need === 1 ? [old] : [];
    shared.delete(old.name);
    return [{ ...match, id: old.id, gestation: old.gestation, gestationDays: old.gestationDays, labor: old.labor }];
  });
  return normalizeSpeedStates([...merged, ...[...shared.values()].map((item) => ({ ...item, id: 0 }))]);
}

const statesOf = (profile) => (Array.isArray(profile?.speedStates) ? profile.speedStates : []);
const product = (profile, axis) => statesOf(profile).reduce((total, item) => total * limit(item?.[axis], SPEED_AXIS_MAX[axis]), 1);

/** 直接写目标天数的那一笔：玩家的优先，同来源取最后设的；都没有才看个体设定 */
function findTargetDays(profile) {
  const targets = statesOf(profile).filter((item) => normalizeTargetDays(item?.gestationDays) !== null);
  const picked = targets.filter((item) => item.source === 'player').at(-1) || targets.at(-1);
  return normalizeTargetDays(picked ? picked.gestationDays : profile?.bio?.gestationTargetDays);
}

/** 有效孕速：目标天数取代「种族 × 个体倍率」，其他状态的倍率照乘 */
export function resolveGestationSpeed(profile, baseSpeed) {
  const target = targetDaysToSpeed(findTargetDays(profile));
  return Math.max(0, Math.min(GESTATION_SPEED_MAX, (target ?? baseSpeed) * product(profile, 'gestation')));
}

export function getLaborSpeed(profile) {
  return Math.min(LABOR_SPEED_MAX, limit(profile?.bio?.laborSpeedMultiplier, LABOR_SPEED_MAX) * product(profile, 'labor'));
}

export function getNeedSpeed(profile) {
  return Math.min(NEED_SPEED_MAX, limit(profile?.bio?.needSpeedMultiplier, NEED_SPEED_MAX) * product(profile, 'need'));
}

/** 「本次妊娠」的状态涵盖到产后恢复结束；胎儿没了又不在这几个阶段就算这一胎过去了 */
export function isPregnancyOver(profile) {
  const stage = String(profile?.base?.stage || '');
  if (PREGNANCY_STAGES.includes(stage) || LABOR_STAGES.includes(stage) || ['产兆前驱', '产后恢复', '回归期'].includes(stage)) return false;
  return !(Array.isArray(profile?.pregnant?.fetuses) && profile.pregnant.fetuses.length);
}

/** 拿掉到期的状态，回传被拿掉的那几笔 */
export function expireSpeedStates(profile, now) {
  const list = statesOf(profile);
  if (!list.length) return [];
  const over = isPregnancyOver(profile);
  const expired = list.filter((item) => (item.duration === 'timed' && Number(item.until) <= now) || (item.duration === 'pregnancy' && over));
  if (expired.length) profile.speedStates = list.filter((item) => !expired.includes(item));
  return expired;
}

/** 限时状态里最早的到期分钟；时间推进在这里切段，三轴各段才不会混用 */
export function getNextSpeedExpiry(profile, now) {
  return Math.min(Infinity, ...statesOf(profile).filter((item) => item.duration === 'timed' && Number(item.until) > now).map((item) => Number(item.until)));
}

/**
 * 建立或修改具名状态（同名＝修改，没给的栏位照旧）。回传 { ok, message, state }。
 * 模型不能动玩家设的状态。
 */
export function setSpeedState(profile, input, { source = 'model', now = 0 } = {}) {
  const fail = (message) => ({ ok: false, message });
  const name = text(input?.name, 40);
  if (!name) return fail('需要状态名称。');
  const list = normalizeSpeedStates(profile.speedStates);
  const existing = list.find((item) => item.name === name);
  if (existing?.source === 'player' && source !== 'player') return fail(`「${name}」是玩家设定的，不能覆盖。`);
  for (const axis of SPEED_AXES) {
    if (input[axis] === undefined || input[axis] === null || input[axis] === '') continue;
    if (!given(input[axis]) || Number(input[axis]) < 0 || Number(input[axis]) > SPEED_AXIS_MAX[axis]) return fail(`${axis} 要在 0～${SPEED_AXIS_MAX[axis]} 之间。`);
  }
  if (given(input.gestationDays) && given(input.gestation)) return fail('gestation 与 gestationDays 二择一。');
  if (given(input.gestationDays) && (Number(input.gestationDays) < GESTATION_TARGET_MIN_DAYS || Number(input.gestationDays) > GESTATION_TARGET_MAX_DAYS)) {
    return fail(`gestationDays 要在 ${GESTATION_TARGET_MIN_DAYS}～${GESTATION_TARGET_MAX_DAYS} 天之间。`);
  }
  const duration = input.duration || existing?.duration || '';
  if (!SPEED_DURATIONS.includes(duration)) return fail(`duration 必须是 ${SPEED_DURATIONS.join('、')}。`);
  if (duration === 'pregnancy' && isPregnancyOver(profile)) return fail('现在没有怀孕，不能设「本次妊娠」。');
  const hours = Number(input.hours);
  if (input.hours !== undefined && (duration !== 'timed' || !(hours > 0))) return fail('hours 只给 timed，且要大于 0。');
  const until = duration === 'timed' ? (hours > 0 ? now + hours * 60 : existing?.until) : undefined;
  if (duration === 'timed' && !given(until)) return fail('timed 需要 hours。');
  const condition = text(input.condition, 200) || existing?.condition || '';
  if (duration === 'condition' && !condition) return fail('condition 需要写明解除条件。');
  const reason = text(input.reason, 200) || existing?.reason || '';
  if (!reason) return fail('需要写明原因。');
  const state = {
    id: existing?.id || 0, name, reason, source, duration, until, condition,
    gestation: input.gestation ?? existing?.gestation,
    // 改给倍率就不再用目标天数
    gestationDays: given(input.gestation) ? undefined : input.gestationDays ?? existing?.gestationDays,
    labor: input.labor ?? existing?.labor,
    need: input.need ?? existing?.need,
    since: existing?.since ?? now,
  };
  const [clean] = normalizeSpeedStates([state]);
  if (clean.gestationDays === undefined && SPEED_AXES.every((axis) => clean[axis] === 1)) return fail('三轴都是 1，没有要变的速度。');
  if (!existing && list.length >= MAX_SPEED_STATES) return fail(`最多 ${MAX_SPEED_STATES} 个状态，先解除用不到的。`);
  const saved = { ...clean, id: existing?.id || 0 };
  // 重新指定目标天数的排到最后（同来源以最后指定的为准）；只改别栏的留在原位
  const moved = !existing || given(input.gestationDays);
  profile.speedStates = normalizeSpeedStates(moved ? [...list.filter((item) => item !== existing), saved] : list.map((item) => (item === existing ? saved : item)));
  return { ok: true, state: profile.speedStates.find((item) => item.name === name), message: `${existing ? '改为' : '新增'}「${name}」：${describeSpeedAxes(clean)}` };
}

export function clearSpeedState(profile, name, { source = 'model' } = {}) {
  const list = normalizeSpeedStates(profile.speedStates);
  const target = list.find((item) => item.name === text(name, 40));
  if (!target) return { ok: false, message: `没有「${text(name, 40) || '(空)'}」这个状态。` };
  if (target.source === 'player' && source !== 'player') return { ok: false, message: `「${target.name}」是玩家设定的，不能解除。` };
  profile.speedStates = list.filter((item) => item !== target);
  return { ok: true, message: `解除「${target.name}」` };
}

/**
 * 玩家调整个体倍率（追踪页调适面板）：gestation、labor、need 倍率与 gestationDays；空白＝回到 1／不设天数。
 * 种族设定不动；gestation 与 gestationDays 二择一。
 */
export function setIndividualSpeed(profile, input = {}) {
  const fail = (message) => ({ ok: false, message });
  for (const axis of SPEED_AXES) {
    const value = input[axis];
    if (value === undefined || value === null || value === '') continue;
    if (!given(value) || Number(value) < 0 || Number(value) > SPEED_AXIS_MAX[axis]) return fail(`${SPEED_AXIS_LABELS[axis]}倍率要在 0～${SPEED_AXIS_MAX[axis]} 之间。`);
  }
  const days = input.gestationDays;
  const hasDays = days !== undefined && days !== null && days !== '';
  if (hasDays && !(Number(days) >= GESTATION_TARGET_MIN_DAYS && Number(days) <= GESTATION_TARGET_MAX_DAYS)) {
    return fail(`目标孕期天数要在 ${GESTATION_TARGET_MIN_DAYS}～${GESTATION_TARGET_MAX_DAYS} 之间。`);
  }
  if (hasDays && given(input.gestation) && Number(input.gestation) !== 1) return fail('妊娠倍率与目标孕期天数只能设一个。');
  const bio = profile.bio || (profile.bio = {});
  bio.gestationModifierMultiplier = hasDays ? 1 : limit(input.gestation, GESTATION_MODIFIER_MAX);
  if (hasDays) bio.gestationTargetDays = Number(days);
  else delete bio.gestationTargetDays;
  for (const [key, axis] of [['laborSpeedMultiplier', 'labor'], ['needSpeedMultiplier', 'need']]) {
    const value = limit(input[axis], SPEED_AXIS_MAX[axis]);
    if (value === 1) delete bio[key];
    else bio[key] = value;
  }
  return { ok: true, message: '已套用个体倍率' };
}

const show = (value) => `×${Math.round(value * 1000) / 1000}`;

/**
 * 给提示词与面板的整理：没有任何变速回 null。gestationSpeed 是目前的有效孕速、speciesSpeed 是种族孕速。
 * 回传 { pace: 三轴目前合计, states: [文字] }
 */
export function describePhysiology(profile, { now = 0, gestationSpeed = 1, speciesSpeed = 1, forModel = false } = {}) {
  const bio = profile?.bio || {};
  const states = statesOf(profile).map((item) => `「${item.name}」${describeSpeedAxes(item)}；${describeSpeedDuration(item, now)}${item.reason ? `；${item.reason}` : ''}${forModel && item.source === 'player' ? '（玩家设定，不能改）' : ''}`);
  const own = describeSpeedAxes({ gestation: bio.gestationModifierMultiplier, gestationDays: bio.gestationTargetDays, labor: bio.laborSpeedMultiplier, need: bio.needSpeedMultiplier });
  if (own !== '三轴照常') states.unshift(`${bio.gestationModifierName ? `「${bio.gestationModifierName}」` : '个体步调：'}${own}${bio.gestationModifierDescription ? `；${bio.gestationModifierDescription}` : ''}`);
  if (!states.length) return null;
  const pace = [];
  if (Math.abs(gestationSpeed - speciesSpeed) > 1e-6) pace.push(gestationSpeed <= 0 ? '妊娠停住' : `整个孕期约 ${Math.max(1, Math.round(DUE_DATE_DAYS / gestationSpeed))} 天`);
  for (const [label, value] of [[SPEED_AXIS_LABELS.labor, getLaborSpeed(profile)], [SPEED_AXIS_LABELS.need, getNeedSpeed(profile)]]) {
    if (value !== 1) pace.push(`${label} ${value === 0 ? '停住' : show(value)}`);
  }
  return { pace: pace.join('、') || '目前合计照常', states };
}

export function describeSpeedAxes(state) {
  const parts = [];
  if (normalizeTargetDays(state?.gestationDays) !== null) parts.push(`足月约 ${Math.round(state.gestationDays * 100) / 100} 天`);
  for (const axis of SPEED_AXES) if (Number(state?.[axis]) !== 1 && given(state?.[axis])) parts.push(`${SPEED_AXIS_LABELS[axis]} ${Number(state[axis]) === 0 ? '停住' : show(Number(state[axis]))}`);
  return parts.join('、') || '三轴照常';
}

/** 期限的说法：还剩多久、解除条件 */
export function describeSpeedDuration(state, now = 0) {
  if (state?.duration === 'timed') {
    const hours = Math.max(0, Number(state.until) - now) / 60;
    return hours >= 48 ? `还剩约 ${Math.round(hours / 24)} 天` : `还剩约 ${Math.max(1, Math.round(hours))} 小时`;
  }
  if (state?.duration === 'pregnancy') return '到这一胎的产后恢复结束';
  if (state?.duration === 'condition') return `解除条件：${state.condition}`;
  return '长期';
}
