// 1.7.5 第四阶段：同次推时按事件时点结算、本轮孕液摘要、外漏提示节流、见红与破水按批次合并、
// 羊水事件 independentCause、破水限制逐囊。
import assert from 'node:assert/strict';
import test from 'node:test';

import { applyToolCall, getFluidRoundSummary, getGestationPools, getRuptureStatus, resetAfterbirthRounds, updateNarrativeCues } from '../scripts/tools.js';
import { P, fetus, ovo, setup } from './v175_gestation_samples.mjs';

const near = (actual, expected, eps, msg = '') => assert.ok(Math.abs(actual - expected) <= eps, `${msg} ${actual} ≉ ${expected}`);
const pass = (cs, minutes) => applyToolCall(cs, { name: 'bsPassedTime', arguments: { hour: Math.floor(minutes / 60), minute: minutes % 60 } });
const volumes = (cs) => Object.fromEntries(getGestationPools(P(cs)).map((pool) => [pool.key, pool.volume]));
const batch = (cs, fn) => { resetAfterbirthRounds(cs); return fn(); };

/** 与 plan/v175-phase4-jump.mjs 同一组场景 */
function jumpScene(kind) {
  const birthing = kind === 'deliver';
  const cs = setup([fetus(1, { amnionDurability: kind === 'wear' ? 1 : 100, fluidVolume: 550, descentStage: birthing ? 3 : 0 }), fetus(2, { fluidVolume: 700 })],
    { days: 266, stage: birthing ? '第二产程' : '第一产程',
      pregnant: { cervicalSeal: birthing ? 0 : 70, presentingEmbryoId: 1, laborPhase: birthing ? '胎体娩出' : '潜伏期', laborEffort: 'push', effectiveLaborHours: 0 } });
  return cs;
}
function runJump(kind, cuts) {
  const random = Math.random;
  Math.random = () => 0.5;
  try {
    const cs = jumpScene(kind);
    for (const minutes of cuts) assert.equal(pass(cs, minutes).applied, true);
    return volumes(cs);
  } finally {
    Math.random = random;
  }
}

test('产程中途磨穿：一次 6 小时与分 6 次一致（破膜前按完整囊、破膜时点后才外漏）', () => {
  const one = runJump('wear', [360]);
  const six = runJump('wear', [60, 60, 60, 60, 60, 60]);
  for (const key of Object.keys(one)) near(one[key], six[key], 0.01, key);
  assert.ok(one.e1 < 550 * 0.7, '已首湧并持续外漏');
});

test('娩出后剩下的池：一次 6 小时与分 6 次一致（娩出前按娩出前的供养）', () => {
  const one = runJump('deliver', [360]);
  const six = runJump('deliver', [60, 60, 60, 60, 60, 60]);
  assert.deepEqual(Object.keys(one), ['e2']);
  near(one.e2, six.e2, 0.01, 'e2');
});

test('本轮摘要：首湧与持续外漏分开计；未察觉胎只算进合计，不列池', () => {
  // 首湧：产程中用工具破第 1 胎
  const labor = setup([fetus(1, { fluidVolume: 600 })], { days: 270, stage: '第一产程', pregnant: { cervicalSeal: 20, laborPhase: '潜伏期', presentingEmbryoId: 1 } });
  P(labor).base.uterinePressure = 9999;
  batch(labor, () => {
    assert.equal(applyToolCall(labor, { name: 'bsAssistFetalPosition', arguments: { female: 'A', action: 'rupture', fetusIndex: 0 } }).applied, true);
    pass(labor, 120);
  });
  const both = getFluidRoundSummary(P(labor));
  near(both.gush.totalMl, 180, 0.11, '首湧 30%');
  assert.deepEqual(both.gush.pools.map((pool) => [pool.poolKey, pool.label]), [['e1', '第1胎']]);
  assert.ok(both.leak.totalMl > 0, '首湧之后的持续外漏另计');
  // 未察觉：孕早期（异期胎到孕早期末才揭晓），两胎都已破
  const cs = setup([fetus(1, { fluidVolume: 60, amnionDurability: -5 }), fetus(2, { fluidVolume: 60, conceivedAtDays: 50, amnionDurability: -5 })], { days: 70, stage: '孕早期' });
  batch(cs, () => pass(cs, 120));
  assert.equal(P(cs).pregnant.fetuses[1].revealed, undefined, '第 2 胎仍未察觉');
  const summary = getFluidRoundSummary(P(cs));
  assert.equal(summary.gush, null);
  assert.ok(summary.leak.totalMl > 0);
  assert.deepEqual(summary.leak.pools.map((pool) => pool.poolKey), ['e1'], '未察觉的第 2 胎不列');
  assert.ok(summary.leak.totalMl > summary.leak.pools[0].amountMl, '合计含未察觉池');
  assert.equal(summary.leak.hours, 2);
  batch(cs, () => {});
  assert.equal(getFluidRoundSummary(P(cs)), null, '下一批清空');
});

test('外漏提示节流：逐分钟推不刷屏但仍会报；一次长跳只报一次', () => {
  const scene = () => setup([fetus(1, { amnionDurability: -5, fluidVolume: 500 })], { days: 270, stage: '第一产程',
    pregnant: { cervicalSeal: 20, laborPhase: '潜伏期', presentingEmbryoId: 1 } });
  // 每楼主线读完就清（updateNarrativeCues），这里每步自己收
  const drain = (cs, into) => { into.push(...(P(cs).base.narrativeEvents || []).filter((text) => text.includes('羊水'))); delete P(cs).base.narrativeEvents; };
  const leakNotes = (cs) => (P(cs).base.narrativeEvents || []).filter((text) => text.includes('羊水'));
  const step = scene();
  const notes = [];
  for (let i = 0; i < 180; i += 1) { pass(step, 1); drain(step, notes); }
  assert.ok(notes.length >= 2 && notes.length <= 4, `逐分钟 3 小时报 ${notes.length} 次`);
  const jump = scene();
  pass(jump, 180);
  assert.equal(leakNotes(jump).length, 1);
  assert.doesNotMatch(leakNotes(jump)[0], /mL|\d/, '正文不写精确量');
});

test('外漏正文按来源定性：羊水与宫腔液同时外漏分列；数值只留摘要', () => {
  const cs = setup([ovo(1, { fluidVolume: 900 }), fetus(2, { fluidVolume: 500, amnionDurability: -5 })], { days: 270, stage: '第一产程',
    pregnant: { cervicalSeal: 10, laborPhase: '潜伏期', presentingEmbryoId: 2 } });
  for (const organ of P(cs).pregnant.nutrients) if (organ.kind === 'yolk') Object.assign(organ, { state: 'depleted', reserve: 0 });
  P(cs).pregnant.fetuses[0].amnionDurability = 0;
  P(cs).pregnant.uterineMilk = { ratios: { 1: 1 } };
  batch(cs, () => pass(cs, 120));
  const note = (P(cs).base.narrativeEvents || []).find((text) => text.includes('羊水'));
  assert.ok(note, JSON.stringify(P(cs).base.narrativeEvents));
  assert.match(note, /羊水.*；.*宫腔液/);
  assert.doesNotMatch(note, /mL|\d/);
  const summary = getFluidRoundSummary(P(cs));
  assert.deepEqual(summary.leak.pools.map((pool) => pool.medium).sort(), ['amniotic', 'uterineMilk']);
});

test('隐藏胎囊：羊水事件回传与提示不点名、不列池键', () => {
  const cs = setup([fetus(1, { fluidVolume: 600 }), fetus(2, { fluidVolume: 600, conceivedAtDays: 30 })], { days: 200 });
  const out = applyToolCall(cs, { name: 'bsFetalEvent', arguments: { female: 'A', time: '第一天', content: '法术', change: 'slight_increase', kind: 'fluid_increase' } });
  assert.equal(out.applied, true);
  assert.match(out.message, /第1胎 \+/);
  assert.doesNotMatch(out.message, /第2胎|e2/);
  assert.equal(getFluidRoundSummary(P(cs)).adjust.pools.length, 1);
  const hiddenOnly = applyToolCall(cs, { name: 'bsFetalEvent', arguments: { female: 'A', time: '第一天', content: '法术', change: 'slight_decrease', kind: 'fluid_decrease' } });
  assert.doesNotMatch(hiddenOnly.message, /e2|第2胎/);
});

test('见红与破水同批合并：先破后跨 40、先跨 40 后破都只演带血破水；跨批各自演', () => {
  const scene = () => {
    const cs = setup([fetus(1, { fluidVolume: 600 })], { days: 280, stage: '产兆前驱', pregnant: { cervicalSeal: 40.5, presentingEmbryoId: 1 } });
    P(cs).base.uterinePressure = 9999;
    return cs;
  };
  const rupture = (cs) => applyToolCall(cs, { name: 'bsAssistFetalPosition', arguments: { female: 'A', action: 'rupture', fetusIndex: 0 } });
  const a = scene();
  batch(a, () => { assert.equal(rupture(a).applied, true); pass(a, 60); });
  assert.equal(P(a).visualCue.type, 'rupture');
  assert.equal(P(a).visualCue.payload.bloody, true);
  assert.equal(getFluidRoundSummary(P(a)).bloodyRupture, true);
  const b = scene();
  batch(b, () => { pass(b, 60); assert.equal(P(b).visualCue.type, 'bloodyShow'); rupture(b); });
  assert.equal(P(b).visualCue.type, 'rupture');
  assert.equal(P(b).visualCue.payload.bloody, true);
  const c = scene();
  batch(c, () => rupture(c));
  batch(c, () => pass(c, 60));
  assert.equal(P(c).visualCue.type, 'bloodyShow', '不同批次：即使 10 秒内也照演见红');
  assert.equal(P(c).visualCue.round !== undefined, true);
});

test('羊水事件 independentCause：已破池减量、本批刚破的池增减预设跳过；独立原因放行；完整池照算', () => {
  const cs = setup([fetus(1, { fluidVolume: 600 }), fetus(2, { fluidVolume: 600 }), fetus(3, { fluidVolume: 600, amnionDurability: -5 })],
    { days: 270, stage: '第一产程', pregnant: { cervicalSeal: 20, laborPhase: '潜伏期', presentingEmbryoId: 1 } });
  const event = (args, sourceId) => applyToolCall(cs, { name: 'bsFetalEvent', sourceId,
    arguments: { female: 'A', time: '第一天', content: '法术', change: 'slight_decrease', kind: 'fluid_decrease', ...args } });
  resetAfterbirthRounds(cs);
  applyToolCall(cs, { name: 'bsAssistFetalPosition', arguments: { female: 'A', action: 'rupture', fetusIndex: 0 } });
  const before = volumes(cs);
  const out = event({}, 'a');
  assert.match(out.message, /第1胎、第3胎 ruptured/);
  near(volumes(cs).e1, before.e1, 1e-9, '本批刚破');
  near(volumes(cs).e3, before.e3, 1e-9, '已破减量');
  assert.ok(volumes(cs).e2 < before.e2, '完整池照算');
  const up = event({ kind: 'fluid_increase', change: 'slight_increase', fetusIndex: 0 }, 'b');
  assert.match(up.message, /no effect.*第1胎 ruptured/, '本批刚破的增量也跳过');
  assert.equal(event({ fetusIndex: 2, independentCause: 'yes' }, 'c').applied, false, '非布林拒绝');
  const ok = event({ fetusIndex: 2, independentCause: true }, 'd');
  assert.ok(volumes(cs).e3 < before.e3, ok.message);
  const summary = getFluidRoundSummary(P(cs));
  assert.ok(summary.adjust.totalMl < 0);
  assert.deepEqual(summary.adjust.pools.map((pool) => pool.poolKey).sort(), ['e2', 'e3']);
  resetAfterbirthRounds(cs);
  const later = event({ kind: 'fluid_increase', change: 'slight_increase', fetusIndex: 0 }, 'e');
  assert.match(later.message, /applied.*第1胎 \+/, '下一批起已破池可增');
});

test('破水限制逐囊：先露完整不否定另一已破池；宫内孵化不遮蔽完整胎囊', () => {
  const mixed = setup([fetus(1, { amnionDurability: 50 }), fetus(2, { amnionDurability: -5 })], { days: 270, stage: '第一产程',
    pregnant: { cervicalSeal: 30, laborPhase: '潜伏期', presentingEmbryoId: 1 } });
  const status = getRuptureStatus(P(mixed).pregnant);
  assert.deepEqual(status.intact.map((sac) => sac.label), ['第1胎']);
  assert.deepEqual(status.ruptured.map((sac) => sac.label), ['第2胎']);
  const cue = updateNarrativeCues(mixed, 1).find((text) => text.startsWith('限制'));
  assert.match(cue, /第1胎的胎囊还没破.*第2胎的胎囊已破水/);
  assert.doesNotMatch(cue, /还没破水：不要写破水/);
  pass(mixed, 1);
  assert.match(P(mixed).notify.thirdly, /第1胎的胎囊尚未破水.*fetusIndex/);
  assert.match(P(mixed).notify.thirdly, /第2胎的胎囊已破水/);

  const brood = setup([ovo(1), fetus(2)], { days: 270, stage: '第一产程', pregnant: { cervicalSeal: 30, laborPhase: '潜伏期', presentingEmbryoId: 1 } });
  for (const organ of P(brood).pregnant.nutrients) if (organ.kind === 'yolk') Object.assign(organ, { state: 'depleted', reserve: 0 });
  P(brood).pregnant.fetuses[0].amnionDurability = 0;
  const broodStatus = getRuptureStatus(P(brood).pregnant);
  assert.equal(broodStatus.hatched, true);
  assert.deepEqual(broodStatus.intact.map((sac) => sac.label), ['第2胎']);
  const broodCue = updateNarrativeCues(brood, 1).find((text) => text.startsWith('限制'));
  assert.match(broodCue, /第2胎的胎囊还没破.*宫内孵出的卵胎生没有破水这一步/);
  assert.doesNotMatch(broodCue, /这次不会破水/);

  const single = setup([fetus(1)], { days: 270, stage: '第一产程', pregnant: { cervicalSeal: 30, laborPhase: '潜伏期', presentingEmbryoId: 1 } });
  assert.match(updateNarrativeCues(single, 1).find((text) => text.startsWith('限制')), /还没破水：不要写破水、羊水流出/, '单囊沿用旧句');
});
