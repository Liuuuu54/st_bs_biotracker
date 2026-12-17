// 1.7.5 孕液与第三产程试算（plan/V175_FLUID_PLAN.md §8.1、8.4、8.7）。
// 用法：node --experimental-default-type=module tools/simulate-v175-fluid.mjs
// 只读纯函式与真实引擎的液池推导，不写任何档案。假设写在每段开头。
import {
  advanceAfterbirth, getAfterbirthOdds, getAfterbirthThreshold, getAfterbirthRoll, getAfterbirthSeverity, AFTERBIRTH_MAX_SEVERITY, getFetusNormalFluid,
  getFluidGrade, getFluidTendency, getHatchDecay, getLeakRate, getRefillRate, getSealLossRate, getShellDamage, getUterineScarFactor,
  integrateFluidSpan, SEAL_STAGE_RATES, getCrossedSealThresholds,
} from '../scripts/gestation_fluid.js';
import { getGestationPools } from '../scripts/tools.js';
import { P, fetus, setup } from '../tests/v175_gestation_samples.mjs';

const pct = (x) => `${(x * 100).toFixed(1)}%`;
const line = (...cols) => console.log(cols.join(' | '));

// ── 1. 各窝数异常比例 ───────────────────────────────
// 假设：稳态 V → T，所以 r = 个体倾向 × 供养修正。人类母体 n 胎胎生（独立分囊、各自胎盘），孕 36 周，
// 供养修正读真实引擎 getGestationPools 的 supply：胎盘羊水走 v175 补充的拆分公式 min(√1.2, (0.7 + 0.3C)√P)
// （C = 份额 × 拥挤，P = 效率 × 完整度 × 位置 × 压迫）；倾向以 2000 个不同的妊娠识别码换种子。
console.log('\n## 1. 胎生各窝数的稳态液量分级（人类母体，孕 36 周）');
line('胎数', '平均供养修正', '正常', '偏少以下', '偏多以上', '整窝至少一胎异常');
for (const n of [1, 2, 3, 4, 6]) {
  const cs = setup(Array.from({ length: n }, (_, i) => fetus(i + 1)), { days: 252 });
  const pools = getGestationPools(P(cs));
  const supply = pools.reduce((s, p) => s + p.supply, 0) / pools.length;
  let normal = 0, low = 0, high = 0, anyLitter = 0, total = 0;
  const RUNS = 2000;
  for (let run = 0; run < RUNS; run += 1) {
    let abnormal = false;
    for (let i = 0; i < n; i += 1) {
      // 同窝胎盘的拥挤度可能不同，平均值只用于表格展示。
      const r = getFluidTendency(pools[i].members[0], `sim${run}`) * pools[i].supply;
      const key = getFluidGrade(r).key;
      total += 1;
      if (key === 'normal') normal += 1;
      else { abnormal = true; if (['low', 'severe_low', 'near_dry'].includes(key)) low += 1; else high += 1; }
    }
    if (abnormal) anyLitter += 1;
  }
  line(n, supply.toFixed(3), pct(normal / total), pct(low / total), pct(high / total), pct(anyLitter / RUNS));
}

// ── 2. 长跳时误差 ──────────────────────────────────
// 假设：已破羊膜、封闭度 20、宫压 0.6、先露 d=0.4；目标随孕程每小时变动（胎生 F 在 36→37 周段），
// 「精确」以 1 分钟步长近似；比较一次 6 小时（取段首目标）、六次 1 小时与故事整点取样。
console.log('\n## 2. 跳时误差（变动目标）');
const leak = getLeakRate({ kind: 'ruptured', seal: 20, pressure: 0.6, descent: 0.4 });
const refill = getRefillRate(1, true);
const targetAt = (h) => getFetusNormalFluid({ curve: 'F', ownDays: 252 + h / 24 });
const run = (stepHours, total = 6) => {
  let v = 600, leaked = 0;
  for (let t = 0; t < total - 1e-9; t += stepHours) {
    const r = integrateFluidSpan({ volume: v, target: targetAt(t), refill, leak, hours: Math.min(stepHours, total - t) });
    v = r.volume; leaked += r.leaked;
  }
  return { v, leaked };
};
const exact = run(1 / 60);
for (const [label, step] of [['一次 6 小时', 6], ['六次 1 小时', 1], ['跨楼 37 分钟', 37 / 60]]) {
  const r = run(step);
  line(label, `期末 ${r.v.toFixed(3)} mL`, `外漏 ${r.leaked.toFixed(3)} mL`, `与 1 分钟步长差 ${(r.v - exact.v).toFixed(4)} / ${(r.leaked - exact.leaked).toFixed(4)} mL`);
}
// 长期供乳不足与长时间离场：孵后宫腔液，R 夹 0.3，封闭度 30，48 小时
{
  const N = getFetusNormalFluid({ curve: 'H', ownDays: 266 });
  const r = integrateFluidSpan({ volume: N, target: N * 0.3, refill: getRefillRate(1), leak: getLeakRate({ kind: 'cavity', seal: 30 }), hours: 48 });
  line('孵后缺乳 R=0.3、封闭度 30、48 小时', `V ${N.toFixed(0)} → ${r.volume.toFixed(0)} mL`, `外漏 ${r.leaked.toFixed(0)} mL`, `分级 ${getFluidGrade(r.volume / N).label}`);
  const frozen = integrateFluidSpan({ volume: N * 0.5, target: N, refill: getRefillRate(0), leak: 0, hours: 48 });
  line('孕速冻结（a=0、完整封闭）', `V 不变 ${frozen.volume.toFixed(0)} mL`);
}

// ── 3. 封闭度与见红时点 ─────────────────────────────
// 假设：宫压 u=0.3、b=1、无先露至产兆前驱；前驱 d=0.2、第一产程 d=0.4→0.8；
// 第一产程 12 小时按 50/35/15% 切潜伏、活跃、过渡。孕期段按有效孕时（孕速 1）。
console.log('\n## 3. 正常单胎的封闭度（孕速 1）');
{
  const segments = [
    ['孕晚期 28–37 周', 'stage', '孕晚期', 63 * 24, 0.3, 0],
    ['临产期 37–40 周', 'stage', '临产期', 21 * 24, 0.3, 0],
    ['产兆前驱 48 小时', 'stage', '产兆前驱', 48, 0.4, 0.2],
    ['潜伏期 6 小时', 'stage', '潜伏期', 6, 0.5, 0.4],
    ['活跃期 4.2 小时', 'stage', '活跃期', 4.2, 0.7, 0.6],
    ['过渡期 1.8 小时', 'stage', '过渡期', 1.8, 0.9, 0.8],
  ];
  let seal = 100, clock = 0;
  for (const [label, , stage, hours, u, d] of segments) {
    const rate = getSealLossRate({ stageRate: SEAL_STAGE_RATES[stage], pressure: u, descent: d });
    const next = Math.max(0, seal - rate * hours);
    const crossed = getCrossedSealThresholds(seal, next);
    const when = crossed.map((mark) => `${mark}@+${((seal - mark) / rate).toFixed(1)}h`).join(' ');
    line(label, `${seal.toFixed(1)} → ${next.toFixed(1)}`, when || '—');
    seal = next; clock += hours;
  }
}

// ── 4. 第三产程留存与滞留率 ──────────────────────────
// 假设：一窝 n 个独立来源（胎盘各自一个、卵各自一殼），无前置、无共用；X 取 0（初产无手术史）与 0.2（一次剖宫产）。
// 卵生：殼完整度均匀 0.3–1；宫内孵化：孵后到第三产程 0–42 天均匀。各 20000 窝；B=0.5、无乏力、在场真实模式。
console.log('\n## 4. 第三产程：任一件滞留（≥1 级）与 3 级硬停比例、平均总耗时（不计 3 级）');
line('分支', 'X', '窝数', '任一件留下', '任一件 ≥1 级', '任一件 3 级', '平均耗时 h');
const branches = {
  胎生: () => ({ source: 'placenta', factors: {} }),
  卵生: (rng) => ({ source: 'shellFragment', factors: { D: getShellDamage(0.3 + 0.7 * rng()) } }),
  宫内孵化: (rng) => ({ source: 'hatchMembrane', factors: { M: getHatchDecay(42 * rng()) } }),
  不定型扎根: () => ({ source: 'rootedCore', factors: {} }),
};
for (const [name, make] of Object.entries(branches)) {
  for (const X of [0, 0.2]) {
    for (const n of [1, 3, 6, 10]) {
      const RUNS = 20000;
      let kept = 0, any = 0, hard = 0, hours = 0;
      for (let litter = 0; litter < RUNS; litter += 1) {
        const items = [];
        for (let i = 0; i < n; i += 1) {
          const id = `${name}:${i}`;
          const seed = `${X}|${n}|${litter}`;
          const rng = (() => { let k = 0; return () => getAfterbirthRoll(seed, id, `sim${k++}`); })();
          const { source, factors } = make(rng);
          const odds = getAfterbirthOdds(source, { ...factors, X });
          if (getAfterbirthRoll(seed, id, 'keep') >= odds.P) continue;
          const severity = getAfterbirthSeverity(getAfterbirthRoll(seed, id, 'grade'), odds.Q, AFTERBIRTH_MAX_SEVERITY[odds.type]);
          items.push({ id, type: odds.type, severity });
        }
        if (items.length) kept += 1;
        if (items.some((i) => i.severity >= 1)) any += 1;
        if (items.some((i) => i.severity >= 3)) hard += 1;
        const soft = items.filter((i) => i.severity < 3);
        hours += soft.reduce((s, i) => s + getAfterbirthThreshold({ type: i.type, severity: i.severity, baseHours: 0.5 }), 0);
        if (advanceAfterbirth(soft, { hours: 1000, baseHours: 0.5 }).queue.length) throw new Error('soft items should clear');
      }
      line(name, X, n, pct(kept / RUNS), pct(any / RUNS), pct(hard / RUNS), (hours / RUNS).toFixed(2));
    }
  }
}
