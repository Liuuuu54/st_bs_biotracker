// 活力与精神耐受等级（1–7）对应的上限：卵方与精方共用一份（1.8.3 从 state.js 拆出，免得 sires.js 绕回去引用）。
const VITALITY_CAPS = Object.freeze({ 1: 50, 2: 75, 3: 100, 4: 125, 5: 150, 6: 175, 7: 200 });
const PSY_STRESS_CAPS = Object.freeze({ 1: 20, 2: 50, 3: 80, 4: 110, 5: 140, 6: 170, 7: 200 });

export function clampLevel(value, fallback = 4) {
  if (value === null || value === undefined || value === '') return fallback;
  const next = Number(value);
  if (!Number.isFinite(next)) return fallback;
  return Math.max(1, Math.min(7, Math.round(next)));
}

/** 活力上限；初始活力就是上限 */
export function getVitalityInitByLevel(level) {
  return VITALITY_CAPS[clampLevel(level)];
}

export function getPsyStressCapByLevel(level) {
  return PSY_STRESS_CAPS[clampLevel(level)];
}

/** 初始情压：上限的一半 */
export function getPsyStressInitByLevel(level) {
  return Math.floor(getPsyStressCapByLevel(level) / 2);
}
