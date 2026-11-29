/**
 * 异期复孕的机率曲线（预设模式与混合池共用）。
 *
 * 孕早期再受精的机率 = 基础受精率 × SUPERFETATION_CHANCE_FACTOR × 衰减。
 * 衰减按有效孕日（已乘孕速，所有种族同一把 0–280 的尺，所以「第几周」本身就照种族换算）走折线：
 *   第 4 周（28 日）前不衰减 → 第 8 周（56 日）缓降到 0.6 → 第 12 周（84 日）陡降到 0.1 → 窗口末端降到 0。
 * 窗口末端 = 98 − 着床天数 × 孕速（人类约 92 日）；比第 12 周早关的种族照同一条线走，到窗口末端直接归零。
 * 尾段机率很小，真正中得了的多半是精卵品质都好的组合（品质本来就乘在受精率上）。
 * 混合池的积分核心只吃逐段直线的系数，所以折点同时是时间线的切段边界。
 */

/** 孕期受精的机率系数：人类同房后一天的单卵受精率约 23%，乘上 0.35 约为每天 8% */
export const SUPERFETATION_CHANCE_FACTOR = 0.35;

/** [有效孕日, 衰减]：第 4、8、12 周的折点；第 12 周之后到窗口末端降到 0 */
export const SUPERFETATION_DECAY_POINTS = Object.freeze([
  Object.freeze([0, 1]),
  Object.freeze([28, 1]),
  Object.freeze([56, 0.6]),
  Object.freeze([84, 0.1]),
]);

/** 这个窗口用到的折线：固定折点加上窗口末端（比第 12 周晚关时才补，归零） */
function curvePoints(windowDays) {
  const points = SUPERFETATION_DECAY_POINTS.map(([day, value]) => [day, value]);
  const last = points[points.length - 1][0];
  if (windowDays > last) points.push([windowDays, 0]);
  return points;
}

function windowOf(windowDays) {
  const window = Number(windowDays);
  return window > 0 && Number.isFinite(window) ? window : 0;
}

/** 有效孕日对应的衰减（0–1），窗口外为 0 */
export function getSuperfetationDecay(effectiveDays, windowDays) {
  const window = windowOf(windowDays);
  const day = Math.max(0, Number(effectiveDays) || 0);
  if (!window || day >= window) return 0;
  const points = curvePoints(window);
  for (let index = 1; index < points.length; index += 1) {
    const [toDay, toValue] = points[index];
    if (day > toDay) continue;
    const [fromDay, fromValue] = points[index - 1];
    return fromValue + (toValue - fromValue) * (day - fromDay) / (toDay - fromDay);
  }
  return 0;
}

/** 窗口内的折点（有效孕日），混合池时间线在这些地方切段；窗口末端本来就是边界，不重复给 */
export function getSuperfetationBreakpoints(windowDays) {
  const window = windowOf(windowDays);
  return SUPERFETATION_DECAY_POINTS.slice(1).map(([day]) => day).filter((day) => day < window);
}

/**
 * 混合池用：从 effectiveStart 起到下一个折点之间的直线系数（已乘 SUPERFETATION_CHANCE_FACTOR）。
 * 时间以真实天数计，speed 是有效孕日的增长速度。
 */
export function getSuperfetationTimeScale(effectiveStart, windowDays, speed) {
  const window = windowOf(windowDays);
  const start = Math.max(0, Number(effectiveStart) || 0);
  if (!window || start >= window) return { initial: 0, slopePerDay: 0 };
  const points = curvePoints(window);
  // 正好落在折点上时取后面那一段
  let index = 1;
  while (index < points.length - 1 && start >= points[index][0]) index += 1;
  const [fromDay, fromValue] = points[index - 1];
  const [toDay, toValue] = points[index];
  const slopePerEffectiveDay = (toValue - fromValue) / (toDay - fromDay);
  return {
    initial: SUPERFETATION_CHANCE_FACTOR * (fromValue + slopePerEffectiveDay * (start - fromDay)),
    slopePerDay: SUPERFETATION_CHANCE_FACTOR * slopePerEffectiveDay * (Number(speed) || 0),
  };
}
