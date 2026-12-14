import assert from 'node:assert/strict';
import test from 'node:test';
import { allocateNourishment, calculateMaternalBudget } from '../scripts/nourishment_budget.js';
import { getMilkBasePool } from '../scripts/ovovivi.js';

test('母体预算守恒，纯乳养与 1.7.2 一致', () => {
  for (let normalLitter = 1; normalLitter <= 10; normalLitter++) {
    for (let count = 1; count <= 100; count++) {
      for (let milkCount = 0; milkCount <= count; milkCount++) {
        const b = calculateMaternalBudget({ normalLitter, count, milkCount, days: 1 });
        assert.ok(b.organBudget + b.milkBudget <= b.total + 1e-10);
        if (count === milkCount) assert.ok(Math.abs(b.milkBudget - getMilkBasePool(normalLitter, count)) < 1e-10);
      }
    }
  }
});

test('共胎盘分食、同壳待破与乳养资格', () => {
  const entries = [0.5, 0.3, 0.2].map((supplyShare, embryoId) =>
    ({ embryoId, nutrientId: 1, route: 'placenta', supplyShare }));
  entries.push({ embryoId: 4, route: 'reserve' }, { embryoId: 5, route: 'milk', demand: 1 },
    { embryoId: 6, route: 'milk', demand: 0 });
  const allocate = list => allocateNourishment({ normalLitter: 1, days: 0.5, entries: list });
  const b = allocate(entries);
  assert.equal(b.count, 4);
  assert.equal(b.milkBudget, 0.25);
  assert.deepEqual(b.milkIds, [5]);
  assert.deepEqual([...b.shareFactors.values()].map(v => v.toFixed(2)), ['0.75', '0.45', '0.30']);
  assert.deepEqual(allocate([...entries].reverse()), b);
  assert.throws(() => allocate([...entries, entries[0]]), /duplicate/);
  assert.equal(allocate([]).total, 0);
});
