// 1.7.3 D：段首只分配基础胎日。器官转化、健康和库存由各途径结算。
import { getOverloadSupply } from './nourishment.js';
import { getMilkBasePool } from './ovovivi.js';

export function calculateMaternalBudget({ normalLitter, count, milkCount, days }) {
  if (![count, milkCount].every(Number.isSafeInteger) || milkCount < 0 || milkCount > count
      || !Number.isFinite(days) || days < 0 || !Number.isFinite(normalLitter)) {
    throw new RangeError('Invalid nourishment span or feeding counts');
  }
  const litter = Math.max(1, normalLitter);
  const baseFactor = count && days ? getOverloadSupply(count / litter) : 0;
  const total = count ? Math.max(litter, count * baseFactor) * days : 0;
  const organBudget = (count - milkCount) * baseFactor * days;
  const milkBudget = milkCount
    ? Math.min(Math.max(0, total - organBudget), getMilkBasePool(litter, milkCount) * days)
    : 0;
  return { count, milkCount, baseFactor, total, organBudget, milkBudget };
}

// 每名胚胎一条段首记录。由 A/B/C 判定沉积、孵出及连结资格，reserve 不占额度。
// 乳养保留整池交给 distributeMilk，不能再按 supplyShare 预分。
export function allocateNourishment({ normalLitter, days, entries }) {
  const groups = new Map();
  const routes = new Map();
  const milkIds = [];
  let count = 0;
  for (const entry of entries) {
    const { embryoId, nutrientId, route } = entry;
    if (embryoId == null || routes.has(embryoId)) throw new Error('Missing or duplicate embryoId');
    routes.set(embryoId, route);
    if (route === 'reserve') continue;
    if (route === 'milk') {
      if (entry.demand > 0) milkIds.push(embryoId);
      continue;
    }
    if (!['placenta', 'deposition', 'amorphous'].includes(route) || nutrientId == null) {
      throw new Error('Invalid feeding route or nutrientId');
    }
    if (!groups.has(nutrientId)) groups.set(nutrientId, []);
    const group = groups.get(nutrientId);
    if (group.length && group[0].route !== route) throw new Error('Conflicting organ routes');
    group.push(entry);
    count++;
  }
  const budget = calculateMaternalBudget({
    normalLitter, days, count: count + milkIds.length, milkCount: milkIds.length,
  });
  const shareFactors = new Map();
  for (const group of groups.values()) {
    const weights = group.map(({ supplyShare }) =>
      Number.isFinite(supplyShare) ? Math.max(0, Math.min(1, supplyShare)) : 1 / group.length);
    const sum = weights.reduce((a, b) => a + b, 0);
    group.forEach(({ embryoId }, i) => {
      const normalized = sum > 0 ? weights[i] / sum : 1 / group.length;
      shareFactors.set(embryoId, budget.baseFactor * group.length * normalized);
    });
  }
  return { ...budget, shareFactors, milkIds };
}
