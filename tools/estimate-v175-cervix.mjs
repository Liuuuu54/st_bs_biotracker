// 1.7.5 宫颈机能不全估算（只读、不落档）：用真实引擎逐日推进，从封闭度轨迹积分孕中期（流产）与孕晚期开钟前（早产）的危险量。
// 开流产免疫只为了让妊娠走完、量到整段暴露（免疫挡的是掷骰，不挡封闭度流失）。
// node --experimental-default-type=module tools/estimate-v175-cervix.mjs [--all]
import { P, fetus, setup } from '../tests/v175_gestation_samples.mjs';
import { applyToolCall, getLaborClockShift, getSealPretermHazard } from '../scripts/tools.js';
import { ALL_BUILTIN_RACES, getEmbryoTypeByRace, getMergedRacePhysiologyProfile, getNormalLitterSize } from '../scripts/race_config.js';
import { TERM_START_DAYS } from '../scripts/stage_config.js';
import { pathToFileURL } from 'node:url';

const fix = (x, d = 2) => +Number(x).toFixed(d);
const pct = (e) => fix(100 * (1 - Math.exp(-e)), 2);

/** 一种配置走完孕中期到开钟，回传 { race, n, weight, s28, sEnd, until, midRisk, lateRisk }（风险为百分比） */
export function sim(race, { n = Math.max(1, Math.round(getNormalLitterSize(race))), weight = 1, tolerance = null } = {}) {
  const type = getEmbryoTypeByRace(race);
  const kids = Array.from({ length: n }, (_, i) => fetus(i + 1, { race, fatherRace: race, embryoType: type, weight, descentStage: i ? -2 : -1 }));
  const cs = setup(kids, { race, days: 98, stage: '孕中期' });
  const p = P(cs);
  const bio = getMergedRacePhysiologyProfile(race, null);
  Object.assign(p.bio, { breedTolerance: tolerance ?? bio.breedTolerance, gestationSpeciesSpeed: bio.gestationSpeciesSpeed });
  p.immune.miscarriage = true;
  let mid = 0, late = 0, s28 = null, minS = 100, days = 0;
  let prev = { seal: p.pregnant.cervicalSeal ?? 100, stage: p.base.stage, eff: p.pregnant.effectivePregnantDays };
  for (let step = 0; step < 400; step += 1) {
    applyToolCall(cs, { name: 'bsPassedTime', arguments: { hour: 24 } });
    const q = P(cs);
    if (!q.pregnant?.fetuses?.length) break;
    const seal = Number(q.pregnant.cervicalSeal ?? 100);
    const eff = Number(q.pregnant.effectivePregnantDays) || 0;
    const dEff = Math.max(0, eff - prev.eff);
    // 封闭度在这一天里近似直线下降：取 24 个小时中点积分
    let h = 0;
    for (let k = 0; k < 24; k += 1) h += getSealPretermHazard(prev.seal + (seal - prev.seal) * (k + 0.5) / 24) / 24;
    const clockOpen = eff - getLaborClockShift(q) >= TERM_START_DAYS;
    if (prev.stage === '孕中期') mid += h * dEff;
    else if (prev.stage === '孕晚期' && !clockOpen) late += h * dEff;
    if (s28 === null && eff >= 196) s28 = seal;
    minS = Math.min(minS, seal);
    days = eff;
    prev = { seal, stage: q.base.stage, eff };
    if (!['孕中期', '孕晚期'].includes(q.base.stage) || clockOpen) break;
  }
  return { race, n, weight, s28: fix(s28 ?? prev.seal), sEnd: fix(prev.seal), until: fix(days / 7, 1), midRisk: pct(mid), lateRisk: pct(late) };
}

async function main() {
  Math.random = () => 0.5;
  const t0 = Date.now();
  const rows = ALL_BUILTIN_RACES.map((race) => sim(race));
  const risky = rows.filter((r) => r.midRisk > 0 || r.lateRisk > 0);
  console.log(`常态（${rows.length} 物种，常态胎数、标准胎重、种族耐性）：孕中期有流产风险 ${rows.filter((r) => r.midRisk > 0).length}、孕晚期开钟前有早产风险 ${rows.filter((r) => r.lateRisk > 0).length}`);
  console.log('28 周封闭度最低的五个：', JSON.stringify([...rows].sort((a, b) => a.s28 - b.s28).slice(0, 5)));
  if (risky.length) console.log('有风险：', JSON.stringify(risky));
  if (process.argv.includes('--all')) for (const r of rows) console.log(JSON.stringify(r));
  console.log('压力组合：');
  for (const [race, opts] of [
    ['人类', { n: 2 }], ['人类', { n: 3 }], ['人类', { n: 4 }], ['人类', { n: 4, tolerance: 0.5 }], ['人类', { n: 6 }], ['人类', { n: 6, tolerance: 0.5 }],
    ['人类', { weight: 2 }], ['人类', { weight: 3 }], ['袋兽族', { n: 2 }], ['海蛞蝓族', { n: 6 }], ['月兔', { n: 4 }], ['触手怪', { n: 10 }],
    ['水母族', { n: 6 }], ['陆行鸟', { weight: 2 }], ['卡玛佐兹', { weight: 2 }], ['洪兽族', { weight: 3 }], ['精灵', { n: 2 }],
  ]) console.log(JSON.stringify({ ...sim(race, opts), ...(opts.tolerance ? { tolerance: opts.tolerance } : {}) }));
  console.log(`耗时 ${fix((Date.now() - t0) / 1000, 1)} 秒`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
