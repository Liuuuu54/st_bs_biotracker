import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { writeFileSync } from 'node:fs';
import { createEmptyChatState } from '../scripts/state.js';
import * as engine from '../scripts/tools.js';
import { enablePooledConception } from '../scripts/pooled_reproduction.js';
import { createSeededRandom, reconcileNourishment, getOrganOfFetus, getDeliveryUnit } from '../scripts/nourishment.js';
import { PRENATAL_CARE_LEVELS } from '../scripts/fetal_health.js';

const types = ['胎生', '卵胎生', '卵生', '胎转卵生', '不定型'];
const groups = { early: ['卵生'], valley: ['胎转卵生'], litter5: types, ...Object.fromEntries(types.map(t => [t, [t]])), mixed5: types, mixed10: [...types, ...types],
  milk5: Array(5).fill('卵胎生'), milk5eggs: Array(5).fill('卵胎生'), placenta5: Array(5).fill('胎生') };
const levels = Object.keys(PRENATAL_CARE_LEVELS);
function simulate({ group, care, seed, routine, drug, step, fixed }) {
  Math.random = createSeededRandom('roll-' + seed);
  engine.setRoutineFetalEventsEnabled(routine);
  const chat = createEmptyChatState();
  const race = ({early: '仙鹤', valley: '白泽'})[group] ?? '人类';
  const fetuses = groups[group].map((embryoType, i) => ({
    embryoType, embryoId: i+1, fusionCheckedWith: [], tags: [], fathers: '父', race, fatherRace: race,
    gender: '女', weight: 1, tendencyAngle: 0, affinity: 0, amnionDurability: 100, health: 50, conceivedAtDays: 0,
    companionEggCount: group === 'milk5eggs' ? 3 : 0,
  }));
  const start = 1;
  chat.characters.A = { name: 'A', initialized: true, profile: {
    base: { stage: '胚前期', days: 0, isHere: true, age: 26, race: group === 'litter5' ? '触手怪' : '人类', vitality: 100, libido: 0, uterinePressure: 0, psyStress: 0,
      vitalityLevel: 4, psyStressLevel: 4, eggs: 0, sperms: [], fertilizationDays: 0, latestSexDays: -1,
      reproEffects: drug ? [{ name: '保胎药', effect: 'amnion', strength: 'normal', fromMinutes: 0, untilMinutes: 1e9 }] : [] },
    bio: { birthDifficulty: 1, breedTolerance: 1, gestationSpeciesSpeed: 1 },
    pregnant: { pregnantDays: start, effectivePregnantDays: start, fetusesCount: fetuses.length, fetalEnergyDrain: 0, prenatalCare: care, fetuses },
    experience: {}, immune: { metabolism: true, miscarriage: fixed, labor: fixed }, metabolism: {}, cooldown: {}, skills: [], talents: [], children: [], notify: {},
  }};
  const P = () => chat.characters.A.profile;
  enablePooledConception(P().base, 0, { seed: 'calib-' + seed });
  reconcileNourishment(P(), { random: createSeededRandom('org-' + seed) });
  const rows = fetuses.map(f => ({ type: f.embryoType, id: f.embryoId, min: 100, milk: 0, milkDays: 0 }));
  // 每周同一观察点比较真实状态，不能把首次观测日当成实际孵出日。
  const checkpoints = [];
  let day = start;
  const stop = fixed ? 252 : 350;
  while (P().pregnant.effectivePregnantDays < stop) {
    if ((fixed && day >= stop) || day > 1600) throw Error('No gestational progress for ' + group);
    const effective = P().pregnant.effectivePregnantDays;
    const span = Math.min(!fixed && effective>=196 ? 1 : step, fixed ? stop-day : Infinity, 7-day%7);
    const result = engine.applyToolCall(chat, { name: 'bsPassedTime', arguments: { day: span } });
    if (!result.applied) throw Error(result.message);
    const p = P(), g = p.pregnant;
    day += span;
    if (fixed && day % 7 === 0) {
      const snapshot = [p.base.stage, g.effectivePregnantDays, g.nutrients, g.uterineMilk,
        g.fetuses.map(f => [f.embryoId, f.nutrientId, f.health, f.weight, f.amnionDurability,
          f.shellReserve, f.shellFate, f.companionEggCount, f.position, f.supplyShare])];
      checkpoints.push(createHash('sha256').update(JSON.stringify(snapshot)).digest('hex'));
    }
    for (const f of g?.fetuses || []) {
      const row = rows[f.embryoId-1], o = getOrganOfFetus(g, f);
      const d = g.effectivePregnantDays;
      row.day = d;
      row.health = f.health;
      row.weight = f.weight;
      row.min = Math.min(row.min, f.health);
      if ([35,98,140,196,224,252,266].includes(d)) row['h'+d] = f.health;
      if (d === 196) row.s196 = f.shellReserve;
      if (d === 280) row.r280 = o?.reserve;
      row.integrity = o?.integrity;
      row.reserve = o?.reserve;
      row.left = f.companionEggCount || 0;
      if (f.shellFate === 'candidate' || f.shellFate === 'egg') row.candidate = true;
      if (f.shellFate === 'egg') row.convert ??= o.shellStart;
      if (o?.state === 'depleted') row.hatch ??= d;
      if (o?.kind === 'yolk' && row.type !== '卵胎生' && engine.getEggDetails) {
        row.maturity = engine.getEggDetails(p,getDeliveryUnit(g.fetuses,f,g)).maturity;
      }
      const ratio = g.uterineMilk?.ratios?.[f.embryoId];
      if (Number.isFinite(ratio)) { row.milk += ratio*span; row.milkDays += span; }
    }
    if (!g?.fetuses?.length || /产兆前驱|产程/.test(p.base.stage)) break;
  }
  return { group, care, seed, routine, drug, step, fixed, day, checkpoints, stage: P().base.stage, remaining: P().pregnant?.fetuses?.length || 0, rows };
}

if (!isMainThread) {
  parentPort.postMessage(workerData.map(simulate));
} else {
  const [mode='pilot', n='1', output] = process.argv.slice(2);
  // main 为自然孕程，pair 固定 252 日，old 与 1.7.2 同条件，conversion 扩大分歧样本。
  const scenarios = {
    pilot: Object.keys(groups),
    main: Object.keys(groups),
    pair: Object.keys(groups).filter(g => !['early','valley','litter5'].includes(g)),
    old: ['胎生','卵胎生','milk5','placenta5'],
    conversion: ['胎转卵生'],
  };
  if (!Object.hasOwn(scenarios, mode) || !Number.isSafeInteger(+n) || +n < 1 || (!output && mode !== 'pilot')) {
    throw Error('Usage: node tools/calibrate-173.mjs pilot|main|pair|old|conversion seeds output.json');
  }
  const tasks = [];
  const fixed = mode === 'pair' || mode === 'old';
  for (let seed=1; seed<=Number(n); seed++) {
    for (const group of scenarios[mode]) {
      for (const care of mode === 'pilot' ? ['normal'] : levels) {
        for (const routine of mode === 'pair' ? [true,false] : [true]) {
          for (const drug of mode === 'pair' ? [false,true] : [false]) {
            for (const step of mode === 'pair' && seed <= 2 ? [7,1] : [7]) {
              tasks.push({ group, care, seed, routine, drug, step, fixed });
            }
          }
        }
      }
    }
  }
  const workers = Math.min(8, tasks.length);
  tasks.sort((a,b)=>groups[b.group].length/b.step - groups[a.group].length/a.step);
  const batches = await Promise.all(Array.from({length:workers},(_,i)=>new Promise((resolve,reject)=>{
    new Worker(new URL(import.meta.url), {workerData:tasks.filter((_,j)=>j%workers===i)}).once('message',resolve).once('error',reject);
  })));
  const results = batches.flat();
  if (output) writeFileSync(output,JSON.stringify(results));
  if (mode === 'pair') {
    const key = r => [r.group, r.care, r.seed, r.routine, r.drug].join('/');
    const fast = new Map(results.filter(r => r.step === 7).map(r => [key(r), r]));
    const daily = results.filter(r => r.step === 1);
    let checks = 0;
    for (const r of daily) {
      const other = fast.get(key(r));
      assert.equal(r.checkpoints.length, 36, key(r));
      assert.equal(other.checkpoints.length, 36, key(r));
      r.checkpoints.forEach((hash, i) => {
        assert.equal(other.checkpoints[i], hash, key(r) + ' day ' + (i+1)*7);
        checks++;
      });
    }
    console.log(daily.length, 'matched pairs,', checks, 'weekly comparisons');
  }
  console.log(results.length, 'runs', (process.uptime()).toFixed(1), 's');
  if (mode === 'pilot') console.table(results.map(({group,stage,day,remaining})=>({group,stage,day,remaining})));
}
