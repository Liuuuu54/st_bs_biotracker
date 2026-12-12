// 胎重标签（1.7.1）：胎重 1.0＝这位母体正常妊娠的胎重，母子体型差受孕时已换算进去。
// 一把倍数对称的尺，两种分娩模式共用；差别只在真实模式会不会卡住（tools.js 的胎重难产）。
// 发育偏缓另算：跟这一胎自己受孕时的潜力（weightAtConception）比，天生小、刻意怀小不算

/** 大小分级：正数偏大、负数偏小、0 不标 */
const SIZE_TIERS = Object.freeze([
  { tier: 3, min: 2.0, label: '超巨胎' },
  { tier: 2, min: 1.5, label: '巨大胎' },
  { tier: 1, min: 1.25, label: '偏大' },
  { tier: -3, max: 0.5, label: '极小' },
  { tier: -2, max: 0.67, label: '很小' },
  { tier: -1, max: 0.8, label: '偏小' },
]);

const toWeight = (value) => {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : 1;
};

/** { tier, label }；不标时 { tier: 0, label: '' } */
export function getFetalSizeTier(weight) {
  const w = toWeight(weight);
  const hit = SIZE_TIERS.find((item) => (item.min !== undefined ? w >= item.min : w <= item.max));
  return hit ? { tier: hit.tier, label: hit.label } : { tier: 0, label: '' };
}

const GROWTH_LAG_TIERS = Object.freeze([
  { tier: 2, ratio: 1.5, label: '明显迟缓' },
  { tier: 1, ratio: 1.25, label: '发育偏缓' },
]);

/** 比自己的潜力小多少：{ tier: 0|1|2, label } */
export function getFetalGrowthLag(fetus) {
  const potential = toWeight(fetus?.weightAtConception ?? fetus?.weight);
  const w = toWeight(fetus?.weight);
  const hit = GROWTH_LAG_TIERS.find((item) => w < potential / item.ratio);
  return hit ? { tier: hit.tier, label: hit.label } : { tier: 0, label: '' };
}
