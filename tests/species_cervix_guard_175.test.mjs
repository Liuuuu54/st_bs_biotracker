// 1.7.5 物种平衡护栏（plan/V175_SPECIES_SEAL_QUESTION.md 第二轮）：宫颈机能不全不该落在常见受孕结果上。
// 高潮额外排卵 ≥ 2 的非育儿袋物种，一次满活力高潮满卵再加一对同卵（1 + 额外排卵 + 1 胎）不得出现孕中期流产风险；
// 育儿袋物种（袋兽族等）多胎本来就提早发动入袋，不在此列。
import assert from 'node:assert/strict';
import test from 'node:test';

import { sim } from '../tools/estimate-v175-cervix.mjs';
import { ALL_BUILTIN_RACES, getRacePhysiologyProfile } from '../scripts/race_config.js';
import { getPouchDefault } from '../scripts/belly_pouch.js';

const REAL_RANDOM = Math.random;

test('多卵物种：一次高潮满卵＋一对同卵不触发孕中期流产', { timeout: 300000 }, () => {
  Math.random = () => 0.5;
  try {
    const failures = [];
    for (const race of ALL_BUILTIN_RACES) {
      const extra = Math.round(Number(getRacePhysiologyProfile(race).orgasmOvulationAmount) || 0);
      if (extra < 2 || getPouchDefault(race) === 'on') continue;
      const row = sim(race, { n: Math.min(12, extra + 2) });
      if (row.midRisk > 0) failures.push(`${race} ${row.n} 胎：孕中期流产 ${row.midRisk}%`);
    }
    assert.deepEqual(failures, []);
  } finally {
    Math.random = REAL_RANDOM;
  }
});

test('调整后的水生多卵物种保留极端胎数风险（不是一律抹平）', { timeout: 120000 }, () => {
  Math.random = () => 0.5;
  try {
    for (const [race, safe, risky] of [['海蛞蝓族', 6, 10], ['海马族', 4, 7], ['斯库拉', 4, 6], ['水母族', 8, 12]]) {
      const ok = sim(race, { n: safe });
      assert.equal(ok.midRisk + ok.lateRisk, 0, `${race} ${safe} 胎应无风险`);
      assert.ok(sim(race, { n: risky }).midRisk > 0, `${race} ${risky} 胎应保留孕中期风险`);
    }
  } finally {
    Math.random = REAL_RANDOM;
  }
});
