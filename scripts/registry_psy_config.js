// 心情各轴的短名（追踪页、认知纪录与工具回传共用）。6×6 推演在 1.8.3 撤除，轴与文字见 mood_axes.js。
import { MOOD_CONSTANT_AXES, MOOD_PARENTAL_AXES, MOOD_PREGNANCY_AXES } from './mood_axes.js';

const labelsOf = (axes) => Object.fromEntries(Object.entries(axes).map(([key, { label }]) => [key, label]));

/** desire 是旧纪录里的受孕意愿 */
export const PSY_AXIS_LABELS = Object.freeze({
  desire: MOOD_CONSTANT_AXES.conceptionDesire.label,
  ...labelsOf(MOOD_PARENTAL_AXES), ...labelsOf(MOOD_PREGNANCY_AXES), ...labelsOf(MOOD_CONSTANT_AXES),
});
