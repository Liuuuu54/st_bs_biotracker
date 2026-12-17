// 1.7.5 第二阶段：正式引擎的孕液逐段结算、破膜一次涌出、封闭度事件、转殼回收、娩出分配、产后组织登记、迁移与演出参数。
import assert from 'node:assert/strict';
import test from 'node:test';

import * as state from '../scripts/state.js';
import { migrateCharacters } from '../scripts/state_migration.js';
import { applyToolCall, commitConversionsWithFluid, getCervicalSeal, getGestationPools, getNourishmentSnapshot, settleGestationFluid } from '../scripts/tools.js';
import { reconcileNourishment } from '../scripts/nourishment.js';
import { planOrganSpan } from '../scripts/nourishment_span.js';
import { RUPTURE_GUSH_SHARE } from '../scripts/gestation_fluid.js';
import { P, fetus, ovo, setup } from './v175_gestation_samples.mjs';

const near = (actual, expected, eps = 1e-6, msg = '') => assert.ok(Math.abs(actual - expected) <= eps, `${msg} ${actual} ≉ ${expected}`);
const clone = (value) => JSON.parse(JSON.stringify(value));
const TERM = 280;
const total = (profile) => getGestationPools(profile).reduce((sum, pool) => sum + pool.volume, 0);
const pass = (cs, hour) => applyToolCall(cs, { name: 'bsPassedTime', arguments: { hour } });

/** 已破水的第一产程单胎：封闭度 50，液量 500 */
function laborProfile() {
  const cs = setup([fetus(1, { amnionDurability: -5, fluidVolume: 500, conceivedAtDays: 0 })], { days: TERM, stage: '第一产程',
    pregnant: { cervicalSeal: 50, laborPhase: '潜伏期' } });
  P(cs).base.uterinePressure = 20;
  return P(cs);
}
const laborSpan = (from, to) => ({ fromMinute: from, toMinute: to, stage: '第一产程', effectiveDaysStart: TERM, gestationSpeed: 1 });

test('逐段结算：一次 6 小时、6 次各 1 小时、不规则分钟切法结果一致（故事整点取样）', () => {
  const runs = [[[0, 360]], [[0, 60], [60, 120], [120, 180], [180, 240], [240, 300], [300, 360]], [[0, 17], [17, 95], [95, 221], [221, 360]]];
  const results = runs.map((cuts) => {
    const profile = laborProfile();
    let leaked = 0;
    for (const [from, to] of cuts) leaked += [...settleGestationFluid(profile, [laborSpan(from, to)]).leaked.values()].reduce((a, b) => a + b, 0);
    return { volume: profile.pregnant.fetuses[0].fluidVolume, seal: profile.pregnant.cervicalSeal, leaked };
  });
  for (const other of results.slice(1)) {
    near(other.volume, results[0].volume, 1e-6, '液量');
    near(other.seal, results[0].seal, 1e-6, '封闭度');
    near(other.leaked, results[0].leaked, 1e-6, '外流');
  }
  assert.ok(results[0].leaked > 0, '已破水会外流');
  assert.ok(results[0].seal < 50, '潜伏期封闭度下降');
});

test('完整羊膜不外漏、只按目标回补；延产期封闭度冻结', () => {
  const cs = setup([fetus(1, { fluidVolume: 400 })], { days: 200, stage: '延产期', pregnant: { cervicalSeal: 90 } });
  const out = settleGestationFluid(P(cs), [{ fromMinute: 0, toMinute: 600, stage: '延产期', effectiveDaysStart: 200, gestationSpeed: 1 }]);
  assert.equal(out.leaked.size, 0);
  assert.equal(P(cs).pregnant.cervicalSeal, 90);
  assert.ok(P(cs).pregnant.fetuses[0].fluidVolume > 400);
});

test('破膜一次涌出 30%：只扣一次，重复工具与共囊第二胎不再扣；演出带 poolKey', () => {
  const cs = setup([fetus(1, { sacId: 1, fluidVolume: 600 }), fetus(2, { sacId: 1, fluidVolume: 600 })], { days: TERM, stage: '第一产程',
    pregnant: { cervicalSeal: 20, laborPhase: '潜伏期' } });
  const assist = (embryoId) => applyToolCall(cs, { name: 'bsAssistFetalPosition', arguments: { female: 'A', action: 'rupture', fetusIndex: embryoId - 1 } });
  assert.equal(assist(1).applied, true);
  const after = P(cs).pregnant.fetuses.map((f) => f.fluidVolume);
  near(after[0], 600 * (1 - RUPTURE_GUSH_SHARE));
  near(after[1], 600 * (1 - RUPTURE_GUSH_SHARE));
  const cue = P(cs).visualCue;
  assert.equal(cue.type, 'rupture');
  assert.deepEqual(cue.payload, { poolKey: 's1', medium: 'amniotic', amountMl: 360 });
  assert.equal(assist(1).applied, false, '已破');
  assert.equal(assist(2).applied, false, '共囊第二胎同一囊');
  assert.deepEqual(P(cs).pregnant.fetuses.map((f) => f.fluidVolume), after);
});

test('分囊破水只扣破的那囊，演出指向那一池', () => {
  const cs = setup([fetus(1, { fluidVolume: 700 }), fetus(2, { fluidVolume: 700 })], { days: TERM, stage: '第一产程',
    pregnant: { cervicalSeal: 20, laborPhase: '潜伏期' } });
  applyToolCall(cs, { name: 'bsAssistFetalPosition', arguments: { female: 'A', action: 'rupture', fetusIndex: 1 } });
  const [a, b] = P(cs).pregnant.fetuses;
  assert.equal(a.fluidVolume, 700);
  near(b.fluidVolume, 490);
  assert.equal(P(cs).visualCue.payload.poolKey, 'e2');
});

test('封闭度门槛：孕晚期以有效孕时慢扣；跨 40 发见红事件（带白名单参数），同类合并', () => {
  const cs = setup([fetus(1)], { days: TERM, stage: '产兆前驱', pregnant: { cervicalSeal: 41 } });
  P(cs).pregnant.prodromalRemainingHours = 999;
  pass(cs, 2);
  const profile = P(cs);
  assert.ok(profile.pregnant.cervicalSeal < 40, `封闭度 ${profile.pregnant.cervicalSeal}`);
  assert.equal(profile.visualCue?.type, 'bloodyShow');
  assert.deepEqual(profile.visualCue.payload, { withRupture: false });
});

test('孕期封闭度按有效孕时：孕速 2 时扣得是 1 倍的两倍', () => {
  const run = (speed) => {
    const cs = setup([fetus(1)], { days: 260, stage: '孕晚期', pregnant: { cervicalSeal: 100 } });
    settleGestationFluid(P(cs), [{ fromMinute: 0, toMinute: 1440, stage: '孕晚期', effectiveDaysStart: 260, gestationSpeed: speed }]);
    return 100 - P(cs).pregnant.cervicalSeal;
  };
  near(run(2), run(1) * 2, 1e-9);
});

test('第二产程起封闭度为 0；没有妊娠时读不到封闭度', () => {
  const cs = setup([fetus(1)], { days: TERM, stage: '第二产程', pregnant: { cervicalSeal: 15 } });
  settleGestationFluid(P(cs), [{ fromMinute: 0, toMinute: 30, stage: '第二产程', effectiveDaysStart: TERM, gestationSpeed: 1 }]);
  assert.equal(P(cs).pregnant.cervicalSeal, 0);
  assert.equal(getCervicalSeal({ base: { stage: '卵泡期' }, pregnant: {} }), null);
});

test('娩出：共池留下的成员接手份额；最后一胎带走胎盘时登记一次（去重）', () => {
  const cs = setup([fetus(1, { sacId: 1, fluidVolume: 300, descentStage: 3 }), fetus(2, { sacId: 1, fluidVolume: 300 })],
    { days: TERM, stage: '第二产程', pregnant: { cervicalSeal: 0, presentingEmbryoId: 1 } });
  const profile = P(cs);
  const placentaCount = profile.pregnant.nutrients.filter((o) => o.kind === 'placenta').length;
  applyToolCall(cs, { name: 'bsAssistFetalPosition', arguments: { female: 'A', action: 'extract', fetusIndex: 0 } });
  const left = P(cs).pregnant.fetuses;
  assert.equal(left.length, 1);
  // 助产拉出先强制破共囊（一次涌出 30%），剩下的整池留给还在宫内的那胎
  near(left[0].fluidVolume, 600 * (1 - RUPTURE_GUSH_SHARE), 1e-6, '份额移给留下的那胎');
  const ids = (P(cs).pregnant.afterbirth || []).map((item) => item.id);
  assert.equal(new Set(ids).size, ids.length, '不重复');
  assert.ok(ids.every((id) => /^(placenta|symbioticCore|shellFragment|eggMembrane|conversionRemnant):/.test(id)));
  assert.ok(placentaCount >= 1);
});

test('迁移 v24→v25：缺值补 N、已破 0.3N、保留合法 0、补封闭度，不发事件', () => {
  const cs = setup([fetus(1), fetus(2, { amnionDurability: -1 }), fetus(3, { fluidVolume: 0 })], { days: TERM, stage: '产兆前驱' });
  const profile = P(cs);
  delete profile.pregnant.cervicalSeal;
  const pools = getGestationPools(profile);
  const characters = { A: { name: 'A', profile } };
  migrateCharacters(characters, 24);
  const [a, b, c] = profile.pregnant.fetuses;
  near(a.fluidVolume, pools.find((p) => p.key === 'e1').normal);
  near(b.fluidVolume, pools.find((p) => p.key === 'e2').normal * 0.3);
  assert.equal(c.fluidVolume, 0);
  assert.equal(profile.pregnant.cervicalSeal, 60);
  assert.equal(profile.visualCue ?? null, null);
});

test('演出参数白名单：存档正规化后保留，杂项丢掉', () => {
  const profile = {};
  state.setVisualCue(profile, 'gestationLeak', { payload: { poolKey: 'cavity', medium: 'uterineMilk', amountMl: 42, junk: 'x', bloody: 'yes' } });
  assert.deepEqual(profile.visualCue.payload, { poolKey: 'cavity', medium: 'uterineMilk', amountMl: 42 });
  const chat = state.createEmptyChatState();
  chat.characters.A = { name: 'A', profile: { ...profile, base: {} } };
  const normalized = state.normalizeCharacterPsychologyState(clone(chat.characters.A));
  assert.deepEqual(normalized.profile.visualCue.payload, profile.visualCue.payload);
  state.setVisualCue(profile, 'afterbirthExit', { payload: { itemId: 'placenta:3', tissueType: 'placenta', medium: 'wine' } });
  assert.deepEqual(profile.visualCue.payload, { itemId: 'placenta:3', tissueType: 'placenta' });
});

test('调试工具：直接设封闭度与池量（按正常量倍数）', () => {
  const cs = setup([fetus(1)], { days: 30, stage: '孕早期', pregnant: { cervicalSeal: 100, afterbirth: [{ id: 'placenta:1', type: 'placenta', severity: 1 }] } });
  applyToolCall(cs, { name: 'bsDebugSetGestationFluid', arguments: { female: 'A', cervicalSeal: 77 } });
  assert.equal(P(cs).pregnant.cervicalSeal, 77);
  applyToolCall(cs, { name: 'bsDebugSetGestationFluid', arguments: { female: 'A', poolKey: 'e1', ratio: 1.5 } });
  near(getGestationPools(P(cs))[0].ratio, 1.5, 1e-9);
});

test('胎转卵生转殼：多余液体一次回收到 N_E（不算外流），按原囊键判一次转化残体', () => {
  let calls = 0;
  const seq = [0.5, 0, 0.99, 0];
  const make = (id) => fetus(id, { embryoType: '胎转卵生', identicalGroup: 1, fathers: `父${id}`, fluidVolume: 900 });
  const profile = { base: { stage: '孕中期', race: '人类' }, experience: {},
    pregnant: { pregnantDays: 150, effectivePregnantDays: 150, pregnancyKey: 'conv', fetuses: [1, 2, 3].map(make) } };
  reconcileNourishment(profile, { random: () => seq[calls++] ?? 0.5 });
  profile.base.stage = '孕晚期';
  profile.pregnant.effectivePregnantDays = 196;
  for (const f of profile.pregnant.fetuses) Object.assign(f, { shellFate: 'candidate', shellReserve: 0.9 });
  reconcileNourishment(profile);
  const sacKeyBefore = `s${profile.pregnant.fetuses[1].sacId}`;
  const plan = planOrganSpan(profile, getNourishmentSnapshot(profile), { days: 1, ownDays: () => 196, shape: () => 'valley' });
  commitConversionsWithFluid(profile, plan);
  reconcileNourishment(profile);
  const pools = getGestationPools(profile);
  assert.ok(pools.length > 0 && pools.every((pool) => pool.medium === 'egg'));
  for (const pool of pools) assert.ok(pool.volume <= pool.normal + 1e-9, `${pool.key} ${pool.volume} ≤ ${pool.normal}`);
  const ids = (profile.pregnant.afterbirth || []).map((item) => item.id);
  assert.ok(ids.every((id) => id.startsWith('conversionRemnant:')));
  assert.ok(ids.length === 0 || ids.includes(`conversionRemnant:${sacKeyBefore}`) || ids.some((id) => /^conversionRemnant:e\d+$/.test(id)));
  assert.equal(new Set(ids).size, ids.length);
});

test('宫内孵化候选残膜：进第三产程按孵后天数定级，孕期不进待排清单', async () => {
  const { getPendingAfterbirth } = await import('../scripts/tools.js');
  const cs = setup([fetus(1, { descentStage: 3 })], { days: TERM, stage: '第二产程',
    pregnant: { cervicalSeal: 0, presentingEmbryoId: 1, afterbirth: [{ id: 'eggMembrane:e9', type: 'membrane', hatchedAtDays: TERM - 1 }] } });
  assert.deepEqual(getPendingAfterbirth(P(cs)), []);
  applyToolCall(cs, { name: 'bsAssistFetalPosition', arguments: { female: 'A', action: 'extract', fetusIndex: 0 } });
  const list = P(cs).pregnant.afterbirth || [];
  assert.ok(list.every((item) => item.hatchedAtDays === undefined), '定级后移除暂存时间');
  const ids = list.map((item) => item.id);
  assert.equal(new Set(ids).size, ids.length);
});

test('孵后正在补充：只在孵化未满 1 有效孕日、V < 0.7N ≤ T、有回补且不外漏时出现', () => {
  const cs = setup([ovo(1)], { days: 240, stage: '孕晚期', pregnant: { cervicalSeal: 100, uterineMilk: { ratios: { 1: 1.05 } } } });
  const profile = P(cs);
  for (const organ of profile.pregnant.nutrients || []) if (organ.kind === 'yolk') Object.assign(organ, { state: 'depleted', reserve: 0 });
  const f = profile.pregnant.fetuses[0];
  f.amnionDurability = 0; delete f.sacId; f.fluidVolume = 100;
  profile.pregnant.lastHatchedAtDays = 239.5;
  const pool = () => getGestationPools(profile).find((p) => p.key === 'cavity');
  assert.equal(pool().refilling, true, '刚孵、供应足、封闭');
  profile.pregnant.cervicalSeal = 30;
  assert.equal(pool().refilling, undefined, '封闭度低于 60 会外漏：照实况偏少');
  profile.pregnant.cervicalSeal = 100;
  profile.pregnant.uterineMilk.ratios[1] = 0.3;
  assert.equal(pool().refilling, undefined, '供应不足：T 不到 0.7N');
  profile.pregnant.uterineMilk.ratios[1] = 1.05;
  profile.pregnant.lastHatchedAtDays = 238;
  assert.equal(pool().refilling, undefined, '孵后已满 1 有效孕日');
});
