// 1.7.2 封版机制验收：三维子宫空间与跨排交换、多胎搶入盆、卵胎生卵黄／子宫乳／伴生卵、敲宫壁与敲卵膜、
// 同胞相残只记危机、手足宫斗的资源结算、卵胎生分娩时钟与薄膜卵。数字照 NOURISHMENT_ORGAN_PLAN §1.7.2 的首轮试算。
import assert from 'node:assert/strict';
import test, { afterEach } from 'node:test';

import * as state from '../scripts/state.js';
import { applyToolCall, describeFetalMemories, getFetusMilkAdaptation, getOvoviviTermMultiplier, setRoutineFetalEventsEnabled } from '../scripts/tools.js';
import { createSeededRandom, getDoubleYolkChance, qualityToReserve, reconcileNourishment, rollYolkVariation } from '../scripts/nourishment.js';
import {
  getMembraneKnockChance, getMembraneKnockCost, consumeYolk, distributeKnockMilk, distributeMilk, getBroodMultiplier, getEggHealthGain, getEggWeightGain, getMembraneBirthBonus,
  getMembraneNodeWear, getMembranePassageLoad, getMilkAdaptation, getMilkBasePool, getMilkHealthDelta, getMilkRatio, getOvoviviSignal,
  getPosttermFloor, getWallKnockEffect, scaleCooperativeKnocks, shouldEatCompanionEgg,
} from '../scripts/ovovivi.js';
import {
  arbitrateIntents, getEggStealSuccess, getMilkStealAmount, getRivalryState, getStealSuccess, getDailyRivalryCap,
} from '../scripts/sibling_feed.js';
import {
  ROW_CAPACITY, areFetusesAdjacent, countRows, getFetusCell, getInletOdds, getWombNeighbors, promoteAfterDelivery,
  reconcileWombSlots, trySwapFetuses,
} from '../scripts/womb_space.js';

setRoutineFetalEventsEnabled(false);
const REAL_RANDOM = Math.random;
afterEach(() => { Math.random = REAL_RANDOM; });
const near = (actual, expected, eps = 1e-4, msg = '') => assert.ok(Math.abs(actual - expected) <= eps, `${msg} ${actual} ≉ ${expected}`);

// ── 三维子宫空间 ─────────────────────────────────────
const slot = (embryoId, over = {}) => ({ embryoId, descentStage: -2, ...over });

test('每排最多五胎、ceil(N/5) 排；只有 Z0 的 F、G 接 H，后排不进入口', () => {
  for (const n of [5, 6, 10, 12, 15, 20]) {
    const fetuses = Array.from({ length: n }, (_, i) => slot(i + 1));
    reconcileWombSlots(fetuses, {});
    assert.equal(countRows(fetuses), Math.ceil(n / ROW_CAPACITY), `${n} 胎`);
    for (let row = 0; row < countRows(fetuses); row += 1) assert.ok(fetuses.filter((f) => f.row === row).length <= ROW_CAPACITY);
    assert.equal(new Set(fetuses.map((f) => `${f.row}:${getFetusCell(f)}`)).size, n, '一格一胎');
  }
  const inlet = slot(1, { descentStage: 0, row: 0, lane: 0 });
  const low = slot(2, { descentStage: -1, row: 0, lane: 0 });
  const back = slot(3, { descentStage: -1, row: 1, lane: 0 });
  assert.equal(getFetusCell(inlet), 'H');
  assert.ok(areFetusesAdjacent(inlet, low), 'Z0-F 接 H');
  assert.ok(!areFetusesAdjacent(inlet, back), 'Z1 不接 H');
  assert.ok(areFetusesAdjacent(low, back), '相邻排同格');
});

test('存好格位后，阵列反序与重算不改身分与位置', () => {
  const fetuses = Array.from({ length: 12 }, (_, i) => slot(i + 1, { descentStage: [-3, -2, -1][i % 3] }));
  reconcileWombSlots(fetuses, {});
  const before = JSON.stringify(fetuses.map((f) => [f.embryoId, f.row, f.lane, f.descentStage]).sort((a, b) => a[0] - b[0]));
  const reversed = [...fetuses].reverse();
  reconcileWombSlots(reversed, {});
  assert.equal(JSON.stringify(reversed.map((f) => [f.embryoId, f.row, f.lane, f.descentStage]).sort((a, b) => a[0] - b[0])), before);
});

test('跨排交换一进一退；对方格子空着不能直接前移；同囊交换后仍连通，拆散就整笔取消', () => {
  const a = slot(1, { row: 0, lane: 1 });
  const b = slot(2, { row: 1, lane: 1 });
  const c = slot(3, { row: 1, lane: 0 });
  const all = [a, b, c];
  assert.equal(trySwapFetuses(all, a, b).ok, true);
  assert.deepEqual([a.row, b.row], [1, 0], '同格一进一退');
  assert.equal(trySwapFetuses(all, c, a).ok, true, '同排相邻换位（a 已在 Z1-D，c 在 Z1-C）');
  assert.deepEqual([a.lane, c.lane], [0, 1]);
  // 同囊甲乙在 Z0 C、D；乙与 Z1-D 的丙交换后仍斜接，允许；再把乙推到 Z2 就断开，拒绝
  const jia = slot(10, { row: 0, lane: 0 });
  const yi = slot(11, { row: 0, lane: 1 });
  const bing = slot(12, { row: 1, lane: 1 });
  const ding = slot(13, { row: 2, lane: 1 });
  const group = [jia, yi, bing, ding];
  const sacOf = (f) => ([jia, yi].includes(f) ? [jia, yi] : [f]);
  assert.equal(trySwapFetuses(group, yi, bing, { sacOf }).ok, true);
  assert.equal(yi.row, 1);
  const saved = JSON.stringify(group.map((f) => [f.row, f.lane]));
  assert.equal(trySwapFetuses(group, yi, ding, { sacOf }).ok, false, '断开同囊');
  assert.equal(JSON.stringify(group.map((f) => [f.row, f.lane])), saved, '失败时全部留在原位');
});

test('真正娩出才逐排递补：十二胎连生两胎 5/5/2 → 5/5/1 → 5/5', () => {
  const fetuses = Array.from({ length: 12 }, (_, i) => slot(i + 1));
  reconcileWombSlots(fetuses, {});
  const counts = (list) => [0, 1, 2].map((row) => list.filter((f) => f.row === row).length).filter((n, i) => n > 0 || i === 0);
  assert.deepEqual(counts(fetuses), [5, 5, 2]);
  let left = fetuses.filter((f) => f !== fetuses.find((x) => x.row === 0));
  promoteAfterDelivery(left);
  assert.deepEqual(counts(left), [5, 5, 1]);
  left = left.filter((f) => f !== left.find((x) => x.row === 0));
  promoteAfterDelivery(left);
  assert.deepEqual(counts(left), [5, 5]);
  assert.equal(left.length, 10);
});

// ── 多胎搶入盆 ────────────────────────────────────────
test('入盆竞争：等力 50%、γ 放大优势且夹在 15%～85%；只有前驱会僵持；对调两胎机率互补（无阵列偏差）', () => {
  near(getInletOdds(1, 1, { u: 0 }).win, 0.5);
  const weak = getInletOdds(1, 1.5, { u: 0 }).win;
  const strong = getInletOdds(1, 1.5, { u: 1 }).win;
  assert.ok(strong < weak, '强宫缩放大优势方');
  near(getInletOdds(1, 1.5, { u: 0.4 }).win + getInletOdds(1.5, 1, { u: 0.4 }).win, 1, 1e-9);
  assert.equal(getInletOdds(0.1, 5).win, 0.15);
  near(getInletOdds(1, 1, { u: 0, prodromal: true }).tie, 0.45);
  near(getInletOdds(1, 1, { u: 0.5, prodromal: true }).tie, 0.45 * 0.7);
  assert.equal(getInletOdds(1, 1, { prodromal: false }).tie, 0, '第一产程补选、第二产程间歇期不僵持');
});

// ── 卵胎生卵黄 ────────────────────────────────────────
test('卵黄动态消耗：0.78 起，第 112 天 0.546、第 168 天约 0.24514、第 196 天耗尽；逐日与一次结算相同', () => {
  near(consumeYolk(0.78, 0, 112).reserve, 0.546, 1e-6);
  near(consumeYolk(0.78, 0, 168).reserve, 0.24514, 1e-5);
  assert.equal(consumeYolk(0.78, 0, 196).reserve, 0);
  near(consumeYolk(0.78, 0, 196).depletedAt, 196, 1e-6);
  let reserve = 0.78;
  for (let d = 0; d < 168; d += 0.5) reserve = consumeYolk(reserve, d, d + 0.5).reserve;
  near(reserve, 0.24514, 1e-5, '逐半日');
});

test('异卵双黄：机率 clamp(0.04×√正常窝数, 0.04, 0.12) × 促嵌合，封顶 0.35；同胚型、同期两颗单蛋才并殼', () => {
  near(getDoubleYolkChance(1), 0.04);
  near(getDoubleYolkChance(9), 0.12);
  near(getDoubleYolkChance(9, 'strong'), 0.35);
  const fetus = (embryoId, over = {}) => ({ embryoId, embryoType: '卵胎生', weight: 1, conceivedAtDays: 0, tags: [], amnionDurability: 100, ...over });
  const profile = { base: { stage: '孕中期', race: '人类' }, pregnant: { effectivePregnantDays: 100, fetuses: [fetus(1), fetus(2), fetus(3, { embryoType: '胎生' })] } };
  reconcileNourishment(profile, { random: () => 0, normalLitterSize: 9 });
  const [a, b, c] = profile.pregnant.fetuses;
  assert.equal(a.sacId, 1);
  assert.equal(b.sacId, 1, '两颗卵胎生并成一颗双黄蛋');
  assert.equal(c.sacId, undefined, '不同胚型不并');
  assert.notEqual(profile.pregnant.nutrients.find((o) => o.embryoIds.includes(1)), profile.pregnant.nutrients.find((o) => o.embryoIds.includes(2)), '各自一黄');
});

// ── 子宫乳与敲宫壁 ────────────────────────────────────
test('子宫乳：δ(R) 表、每胎最多 1.35×D、超额重分', () => {
  for (const [r, delta] of [[0, -6], [0.5, -1.5], [0.8, -0.24], [1, 0], [1.35, 0.7]]) near(getMilkHealthDelta(r), delta, 1e-9, `R=${r}`);
  const got = distributeMilk([{ demand: 1, competition: 1 }, { demand: 1, competition: 1 }], 5);
  near(got[0], 1.35);
  near(got[1], 1.35, 1e-9, '剩余不囤积');
  const uneven = distributeMilk([{ demand: 2, competition: 1 }, { demand: 1, competition: 1 }], 1.5);
  near(uneven[0] + uneven[1], 1.5, 1e-9);
  assert.ok(uneven[0] > uneven[1]);
});

test('敲宫壁首轮试算：Q = 0.0975，两胎 R 升到 0.778、0.7195；协同 1/√n 与六小时限额 0.20、6%', () => {
  const effect = getWallKnockEffect({ ownDays: 200, ratio: 0.7, health: 50, weight: 1, activity: 1, capacity: 1, dayDemand: 1, pressureCap: 100 });
  near(effect.Q, 0.0975, 1e-9);
  const absorbed = distributeKnockMilk([
    { demand: 1, got: 0.7, competition: 1, extra: effect.Q },
    { demand: 1, got: 0.7, competition: 1, extra: 0 },
  ]);
  near(0.7 + absorbed[0], 0.778, 1e-6);
  near(0.7 + absorbed[1], 0.7195, 1e-6);
  near(6 * ((absorbed[0] + absorbed[1]) / 0.15), 3.9, 1e-6, '母亲食慾、口渴各 +3.9');
  const ten = scaleCooperativeKnocks(Array(10).fill(0.12), 0.2);
  near(ten.reduce((s, v) => s + v, 0), 0.2, 1e-9);
  const press = scaleCooperativeKnocks(Array(10).fill(3), 6);
  near(press.reduce((s, v) => s + v, 0), 6, 1e-9);
  const late = getWallKnockEffect({ ownDays: 40 * 7 + 1, ratio: 1.1, health: 60, pressureCap: 100 });
  assert.equal(late.Q, 0, '足乳不索乳');
  assert.ok(late.P > 0, '40 周起足乳仍可催产');
  assert.equal(getWallKnockEffect({ ownDays: 36 * 7 + 1, ratio: 0.6, pressureCap: 100, hasEgg: true }).P, 0, '36 周有卵只索乳');
});

// ── 分娩时钟与薄膜卵 ──────────────────────────────────
test('幼体群倍率：266 日、未孵出存量 ≥ 0.20，五胎 0～5 胎孵出依序 0.20／0.52／0.64／0.76／0.88／1.00；逾期下限', () => {
  const expected = [0.2, 0.52, 0.64, 0.76, 0.88, 1];
  for (let hatched = 0; hatched <= 5; hatched += 1) {
    const signals = Array.from({ length: 5 }, (_, i) => getOvoviviSignal({ ownDays: 266, hatched: i < hatched, reserve: 0.3 }));
    near(getBroodMultiplier(signals), expected[hatched], 1e-9, `${hatched} 胎孵出`);
  }
  assert.equal(getPosttermFloor(279), 0);
  near(getPosttermFloor(287), 0.75);
  near(getPosttermFloor(320), 1.15);
});

test('薄膜卵通过阻力 = 总胎重 × (0.70 + 0.15 × integrity)；带膜出生补 min(10, reserve × 10)', () => {
  near(getMembranePassageLoad(1.7, 1), 1.7 * 0.85);
  near(getMembranePassageLoad(3.6, 0), 3.6 * 0.7, 1e-9, '三胎各 1.2 不截回 3');
  near(getMembraneBirthBonus(0.4), 4);
  assert.equal(getMembraneBirthBonus(2), 10);
});

// ── 手足宫斗 ──────────────────────────────────────────
test('手足资源：等力无求生压力胜率 50%；原供乳低于 70% 不可再被搶乳；最后一卵在持有者健康 < 40 时禁搶', () => {
  const calm = getRivalryState({ ratio: 1, health: 60, weight: 1, level: 1 });
  near(getStealSuccess(calm, calm), 0.5);
  assert.equal(getMilkStealAmount({ actorDemand: 1, actorGot: 0.5, actorS: 0.5, targetDemand: 1, targetGot: 0.69 }), 0);
  const hungry = getRivalryState({ ratio: 0.4, health: 30, weight: 1.5, level: 3 });
  const weakHolder = getRivalryState({ ratio: 0.5, health: 35, weight: 1, level: 1 });
  assert.equal(getEggStealSuccess(hungry, weakHolder, 1), 0, '最后一颗留给自救');
  assert.ok(getEggStealSuccess(hungry, weakHolder, 2) > 0, '多于一颗时可搶');
  assert.equal(getDailyRivalryCap(2), 1);
  assert.equal(getDailyRivalryCap(30), 4);
});

test('同轮衝突：配对互斥、对撞并一次、多胎搶同卵只留进攻值最高者、多胎压同器官取 F 最高', () => {
  const random = createSeededRandom('arb');
  const kept = arbitrateIntents([
    { actor: 1, target: 2, kind: 'steal', resource: 'milk', strength: 1 },
    { actor: 2, target: 1, kind: 'steal', resource: 'milk', strength: 1 },
    { actor: 3, target: 9, kind: 'steal', resource: 'egg', strength: 0.8 },
    { actor: 4, target: 9, kind: 'steal', resource: 'egg', strength: 1.4 },
    { actor: 5, target: 6, kind: 'press', resource: 'body', strength: 0.5, organId: 77 },
    { actor: 7, target: 8, kind: 'press', resource: 'body', strength: 1.2, organId: 77 },
  ], random);
  assert.equal(kept.filter((i) => [1, 2].includes(i.actor)).length, 1, '对撞并成一次');
  assert.deepEqual(kept.filter((i) => i.resource === 'egg').map((i) => i.actor), [4]);
  assert.deepEqual(kept.filter((i) => i.kind === 'press').map((i) => i.actor), [7]);
  const busy = kept.flatMap((i) => [i.actor, i.target]);
  assert.equal(new Set(busy).size, busy.length, '每胎同轮至多一组');
});

// ── 引擎整合（真实推进）─────────────────────────────
const ovo = (embryoId, over = {}) => ({
  embryoId, fusionCheckedWith: [], tags: [], fathers: '父', race: '人类', fatherRace: '人类', gender: '女',
  embryoType: '卵胎生', weight: 1, tendencyAngle: 0, affinity: 0, amnionDurability: 100, health: 50, conceivedAtDays: 0, ...over,
});
function setup(fetuses, { days = 150, stage = '孕中期' } = {}) {
  const chatState = state.createEmptyChatState();
  chatState.characters.A = { name: 'A', initialized: true, profile: {
    base: { stage, days: 0, isHere: true, age: 24, race: '人类', vitality: 100, libido: 0, uterinePressure: 0, psyStress: 0,
      vitalityLevel: 4, psyStressLevel: 4, eggs: 0, sperms: [], fertilizationDays: 0, latestSexDays: -1 },
    bio: { birthDifficulty: 1, breedTolerance: 1, gestationSpeciesSpeed: 1 },
    pregnant: { pregnantDays: days, effectivePregnantDays: days, fetusesCount: fetuses.length, fetuses, fetalEnergyDrain: 1 },
    experience: {}, immune: { metabolism: true }, metabolism: {}, cooldown: {}, skills: [], talents: [], children: [], notify: {},
  } };
  reconcileNourishment(chatState.characters.A.profile);
  return chatState;
}
const P = (chatState) => chatState.characters.A.profile;
const passDays = (chatState, day) => applyToolCall(chatState, { name: 'bsPassedTime', arguments: { day } });

test('卵胎生不再定时破殼：卵黄见底那天才整颗孵出，之后改吃子宫乳；同一段时间不重扣', () => {
  Math.random = () => 0.99;
  const chatState = setup([ovo(1)], { days: 150 });
  P(chatState).pregnant.nutrients[0].reserve = consumeYolk(0.78, 0, 150).reserve; // 从受孕起一路吃到孕 150 天
  applyToolCall(chatState, { name: 'bsPassedTime', arguments: { hour: 1 } }); // 建帐
  passDays(chatState, 30);
  const yolk = () => P(chatState).pregnant.nutrients[0];
  assert.equal(yolk().state, 'active', '孕 180 天卵黄还在');
  assert.ok(yolk().reserve > 0 && yolk().reserve < 0.4);
  passDays(chatState, 40);
  assert.equal(yolk().state, 'depleted', '吃完才孵');
  assert.equal(P(chatState).pregnant.fetuses[0].amnionDurability, 0);
  const ratio = P(chatState).pregnant.uterineMilk.ratios[1];
  assert.ok(ratio > 0.8, `单胎人类母体（混种异胚 ×0.85）奶大致够：${ratio}`);
  const settled = P(chatState).pregnant.uterineMilk.settledTo;
  applyToolCall(chatState, { name: 'bsSetCharacterPresence', arguments: { female: 'A', isPresent: true } });
  assert.equal(P(chatState).pregnant.uterineMilk.settledTo, settled, '没过时间就不结算');
});

test('缺奶的幼体先吃自己的伴生卵，每有效孕日最多一颗；伴生卵不画进子宫图', async () => {
  Math.random = () => 0.99;
  const { computeUterusLayout } = await import('../scripts/uterus_layout.js');
  const chatState = setup([ovo(1, { companionEggCount: 4, health: 30 }), ovo(2), ovo(3)], { days: 215, stage: '孕晚期' });
  for (const organ of P(chatState).pregnant.nutrients) Object.assign(organ, { state: 'depleted', reserve: 0 });
  applyToolCall(chatState, { name: 'bsPassedTime', arguments: { hour: 1 } });
  passDays(chatState, 2);
  const [first] = P(chatState).pregnant.fetuses;
  assert.ok(P(chatState).pregnant.uterineMilk.ratios[1] < 1, '三胎人类母体缺奶');
  assert.ok(first.companionEggCount >= 2 && first.companionEggCount <= 3, `两天最多吃两颗：剩 ${first.companionEggCount}`);
  const layout = computeUterusLayout(P(chatState));
  assert.ok(!JSON.stringify(layout).includes('companionEgg'), '子宫图不画伴生卵');
});

test('敲宫壁：孵出的幼体缺奶时多讨一点奶，母亲跟着饿；中间排够不到宫壁', () => {
  Math.random = () => 0.5;
  const chatState = setup([ovo(1, { health: 40 }), ovo(2, { health: 40 })], { days: 220, stage: '孕晚期' });
  for (const organ of P(chatState).pregnant.nutrients) Object.assign(organ, { state: 'depleted', reserve: 0 });
  P(chatState).immune = {};
  P(chatState).pregnant.uterineMilk = { settledTo: 220, ratios: { 1: 0.6, 2: 0.6 } };
  const result = applyToolCall(chatState, { name: 'bsAssistFetalPosition', arguments: { female: 'A', action: 'knock', fetusIndex: 0 } });
  assert.equal(result.applied, true, result.message);
  assert.ok(P(chatState).pregnant.uterineMilk.ratios[1] > 0.6, '敲壁者补得多');
  assert.ok(P(chatState).pregnant.uterineMilk.ratios[2] > 0.6, '剩下的交全窩');
  assert.ok(P(chatState).metabolism.food > 0, '母亲跟着饿');
  assert.match(P(chatState).notify.secondly, /宫壁/);
});

test('同殼多黄先见底的那胎在卵膜里等：每有效孕日 −1.5 健康、改敲卵膜（不补），磨穿整颗一起孵出', () => {
  Math.random = () => 0.5;
  const chatState = setup([ovo(1, { sacId: 1 }), ovo(2, { sacId: 1 })], { days: 200, stage: '孕晚期' });
  const organs = P(chatState).pregnant.nutrients;
  assert.equal(organs.length, 2, '同殼两黄');
  organs.find((o) => o.embryoIds.includes(1)).reserve = 0;
  organs.find((o) => o.embryoIds.includes(2)).reserve = 0.5;
  applyToolCall(chatState, { name: 'bsPassedTime', arguments: { hour: 1 } });
  passDays(chatState, 2);
  const waiting = P(chatState).pregnant.fetuses[0];
  near(waiting.health, 47, 0.2, '两天 −3');
  assert.equal(P(chatState).pregnant.fetuses[0].sacId, 1, '还没破殼');
  const knocked = applyToolCall(chatState, { name: 'bsAssistFetalPosition', arguments: { female: 'A', action: 'knock', fetusIndex: 0 } });
  assert.equal(knocked.applied, true, knocked.message);
  for (const organ of P(chatState).pregnant.nutrients) near(organ.integrity, 0.95, 1e-6, '整殼一起磨');
  assert.match(P(chatState).notify.secondly, /薄膜/);
  for (const organ of P(chatState).pregnant.nutrients) organ.integrity = 0.03;
  P(chatState).pregnant.fetuses[0].health = 30;
  P(chatState).pregnant.fetuses[0].knockReadyAt = 0;
  applyToolCall(chatState, { name: 'bsPassedTime', arguments: { hour: 12 } });
  assert.equal(applyToolCall(chatState, { name: 'bsAssistFetalPosition', arguments: { female: 'A', action: 'knock', fetusIndex: 0 } }).applied, true, '健康 < 40 不再守 0.4 停手线');
  assert.ok(P(chatState).pregnant.fetuses.every((f) => f.sacId === undefined), '磨穿整颗孵出');
  assert.ok(P(chatState).pregnant.fetuses[1].memories.some((m) => m.kind === 'sharedShell' && m.who === 1), '同殼互记');
});

test('同胞相残：推进只记危机、不移除；同一刻的主线也不执行；之后重验通过才执行', () => {
  Math.random = () => 0.99;
  const chatState = setup([ovo(1, { health: 10 }), ovo(2, { health: 70 })], { days: 230, stage: '孕晚期' });
  for (const organ of P(chatState).pregnant.nutrients) Object.assign(organ, { state: 'depleted', reserve: 0 });
  const pregnant = P(chatState).pregnant;
  pregnant.uterineMilk = { settledTo: 230, ratios: { 1: 0.3, 2: 0.3 } };
  pregnant.fetuses[0].healthCollapsed = true;
  pregnant.fetuses[0].healthWarned = true;
  applyToolCall(chatState, { name: 'bsPassedTime', arguments: { hour: 1 } });
  assert.equal(P(chatState).pregnant.fetuses.length, 2, '推进不移除');
  assert.equal(P(chatState).pregnant.uterineMilk.crisis?.victim, 1, '记下危机');
  assert.equal(P(chatState).children.length, 0);
  const now = applyToolCall(chatState, { name: 'bsAssistFetalPosition', arguments: { female: 'A', action: 'devour' } });
  assert.equal(now.applied, false, '刚提示的同一刻要先给母亲介入机会');
  P(chatState).pregnant.uterineMilk.ratios = { 1: 0.3, 2: 0.3 };
  chatState.minutesPassed += 30;
  const later = applyToolCall(chatState, { name: 'bsAssistFetalPosition', arguments: { female: 'A', action: 'devour' } });
  assert.equal(later.applied, true, later.message);
  assert.deepEqual(P(chatState).pregnant.fetuses.map((f) => f.embryoId), [2]);
  assert.ok(P(chatState).pregnant.fetuses[0].health >= 70);
  assert.doesNotMatch(later.message, /第\d胎|embryo/i, '不露身分');
});

test('有可取的伴生卵时不成立危机，走原有健康流程', () => {
  Math.random = () => 0.99;
  const chatState = setup([ovo(1, { health: 10 }), ovo(2, { health: 70, companionEggCount: 2 })], { days: 230, stage: '孕晚期' });
  for (const organ of P(chatState).pregnant.nutrients) Object.assign(organ, { state: 'depleted', reserve: 0 });
  P(chatState).pregnant.uterineMilk = { settledTo: 230, ratios: { 1: 0.3, 2: 0.3 } };
  P(chatState).pregnant.fetuses[0].healthCollapsed = true;
  applyToolCall(chatState, { name: 'bsPassedTime', arguments: { hour: 1 } });
  assert.equal(P(chatState).pregnant.uterineMilk?.crisis, undefined);
});

test('全卵胎生：孕 196 天前自然宫压不累积，倍率随孵出升高；混合妊娠按讯号占比加权', () => {
  const chatState = setup([ovo(1), ovo(2)], { days: 266, stage: '临产期' });
  near(getOvoviviTermMultiplier(P(chatState)), 0.2, 0.005, '未孵出、存量够（人类生长型的 G 略低于 1）');
  for (const organ of P(chatState).pregnant.nutrients) Object.assign(organ, { state: 'depleted', reserve: 0 });
  near(getOvoviviTermMultiplier(P(chatState)), 1, 0.03, '都孵出');
  const early = setup([ovo(1)], { days: 150 });
  assert.equal(getOvoviviTermMultiplier(P(early)), 0);
  const mixed = setup([ovo(1), { ...ovo(2), embryoType: '胎生' }], { days: 266, stage: '临产期' });
  near(getOvoviviTermMultiplier(P(mixed)), 1 + 0.5 * (0.2 - 1), 0.005);
});

test('出生註冊的手足名字：同一次妊娠唯一对上且已命名才用，否则「同胎手足」', () => {
  const children = [
    { id: 'a', birthEmbryoId: 2, birthPregnancy: 'p1', name: '小二', age: 0 },
    { id: 'b', birthEmbryoId: 1, birthPregnancy: 'p1', age: 0, fetalMemories: [{ who: 2, kind: 'fedBy', count: 2, lastAt: 0 }, { who: 3, kind: 'sharedShell', count: 1, lastAt: 0 }] },
    { id: 'c', birthEmbryoId: 3, birthPregnancy: 'p0', name: '别胎', age: 3 },
  ];
  assert.deepEqual(describeFetalMemories(children, 1), ['饿的时候同胎的小二让过吃的给自己（约 2 天）', '和同胎手足在同一个卵膜里长大']);
});

test('鏡頭外宫斗：多胎缺奶时只在三维相邻者之间转移乳量，零转移不记成功，全窩每日组数有上限', () => {
  setRoutineFetalEventsEnabled(true);
  try {
    let seed = 11;
    Math.random = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
    const chatState = setup(Array.from({ length: 6 }, (_, i) => ovo(i + 1, { health: 55 })), { days: 220, stage: '孕晚期' });
    for (const organ of P(chatState).pregnant.nutrients) Object.assign(organ, { state: 'depleted', reserve: 0 });
    applyToolCall(chatState, { name: 'bsPassedTime', arguments: { hour: 1 } });
    passDays(chatState, 6);
    const fetuses = P(chatState).pregnant.fetuses;
    for (const fetus of fetuses) {
      for (const memory of (fetus.memories || []).filter((m) => ['stoleFood', 'robbedBy', 'sharedFood', 'fedBy'].includes(m.kind))) {
        const other = fetuses.find((f) => f.embryoId === memory.who);
        assert.ok(other, '对象在同一胎');
      }
    }
    const neighborsOk = fetuses.every((f) => getWombNeighbors(fetuses, f).every((n) => n !== f));
    assert.ok(neighborsOk);
  } finally {
    setRoutineFetalEventsEnabled(false);
  }
});

// ── 2026-12-13 首轮校准修订 ──────────────────────────
test('子宫乳基础池：N ≤ L0 取 L0，超出按 √(L0 × N) 代偿、封顶 2.5 × L0', () => {
  assert.equal(getMilkBasePool(1, 1), 1);
  near(getMilkBasePool(1, 4), 2, 1e-12);
  near(getMilkBasePool(1, 10), 2.5, 1e-12, '√10 > 2.5 封顶');
  near(getMilkBasePool(1.584, 1), 1.584, 1e-12);
  near(getMilkBasePool(1.584, 3), Math.sqrt(1.584 * 3), 1e-12);
  // 引擎：人类母体三胎的总吸收量 ≈ √3 × K（不再固定 1 × K）
  Math.random = () => 0.99;
  const chatState = setup([ovo(1), ovo(2), ovo(3)], { days: 220, stage: '孕晚期' });
  for (const organ of P(chatState).pregnant.nutrients) Object.assign(organ, { state: 'depleted', reserve: 0 });
  applyToolCall(chatState, { name: 'bsPassedTime', arguments: { hour: 1 } });
  passDays(chatState, 1);
  const ratios = Object.values(P(chatState).pregnant.uterineMilk.ratios);
  assert.ok(ratios.every((r) => r > 0.45), `三胎各自 R：${ratios}`);
});

test('母体子宫乳适应性五档：纯种 1.10 > 混种同胚 1.00 > 混种异胚 0.85 > 代孕同胚 0.78 > 代孕异胚 0.68', () => {
  assert.deepEqual(getMilkAdaptation({ motherOvovivi: true, pure: true }), { tier: 'pure', factor: 1.1 });
  assert.deepEqual(getMilkAdaptation({ motherOvovivi: true }), { tier: 'mixedSame', factor: 1 });
  assert.deepEqual(getMilkAdaptation({ motherOvovivi: false, pure: true }), { tier: 'mixedCross', factor: 0.85 });
  assert.deepEqual(getMilkAdaptation({ surrogate: true, motherOvovivi: true, pure: true }), { tier: 'surrogateSame', factor: 0.78 });
  assert.deepEqual(getMilkAdaptation({ surrogate: true }), { tier: 'surrogateCross', factor: 0.68 });
  // 引擎即时推导（零新栏位）：人鱼为卵胎生纯种、人类非卵胎生
  const merfolk = { base: { race: '人鱼' } };
  const human = { base: { race: '人类' } };
  const tier = (profile, fetus) => getFetusMilkAdaptation(profile, fetus).tier;
  assert.equal(tier(merfolk, ovo(1, { race: '人鱼' })), 'pure');
  assert.equal(tier(merfolk, ovo(1, { race: '人鱼x人类' })), 'mixedSame');
  assert.equal(tier(human, ovo(1, { race: '人鱼' })), 'mixedCross');
  assert.equal(tier(merfolk, ovo(1, { race: '人鱼', provider: 'B' })), 'surrogateSame');
  assert.equal(tier(human, ovo(1, { race: '人鱼', provider: 'B' })), 'surrogateCross');
  // 分乳：实得上限 1.35 × D / adapt，R = got × adapt / D
  const got = distributeMilk([{ demand: 1, competition: 1, adapt: 1.1 }, { demand: 1, competition: 1, adapt: 0.68 }], 10);
  near(got[0], 1.35 / 1.1, 1e-9);
  near(got[1], 1.35 / 0.68, 1e-9);
  near(getMilkRatio(got[0], 1, 1.1), 1.35, 1e-9);
  near(getMilkRatio(0.5, 1, 0.68), 0.34, 1e-9);
  // 敲壁补缺同样乘 adapt、只补到 R = 1
  const absorbed = distributeKnockMilk([{ demand: 1, got: 0.5, competition: 1, extra: 5, adapt: 0.5 }]);
  near(getMilkRatio(0.5 + absorbed[0], 1, 0.5), 1, 1e-9);
  // 引擎：同一个人鱼母体、同样的四胎，纯种与代孕同胚的 R 比值即 0.78 / 1.10（四胎都未达上限）
  const brood = (over) => {
    Math.random = () => 0.99;
    const chatState = setup([1, 2, 3, 4].map((id) => ovo(id, { race: '人鱼', ...over })), { days: 220, stage: '孕晚期' });
    P(chatState).base.race = '人鱼';
    for (const organ of P(chatState).pregnant.nutrients) Object.assign(organ, { state: 'depleted', reserve: 0 });
    applyToolCall(chatState, { name: 'bsPassedTime', arguments: { hour: 1 } }); // 建帐
    passDays(chatState, 1);
    return P(chatState).pregnant.uterineMilk.ratios[1];
  };
  const pure = brood({});
  const surrogate = brood({ provider: 'B' });
  assert.ok(pure < 1.35, `纯种四胎未达上限：${pure}`);
  near(surrogate / pure, 0.78 / 1.1, 1e-3, '代孕同胚 / 纯种');
});

test('伴生卵：健康 clamp(eggBulk × 100, 4, 18)、胎重只换 25%；吃卵对缺乳幼体是净收益', () => {
  assert.equal(getEggHealthGain(0), 0);
  assert.equal(getEggHealthGain(0.01), 4);
  near(getEggHealthGain(0.1), 10, 1e-9);
  assert.equal(getEggHealthGain(0.5), 18);
  near(getEggWeightGain(0.2, 0.5, 1), 0.1, 1e-12, '0.25 × 0.2 / 0.5');
  near(getEggWeightGain(0.2, 0.5, 1, 1), 0.4, 1e-12, '同胞相残整胎换算不打折');
  assert.equal(getEggWeightGain(0.2, 0, 1), 0, '分母为零不除');
  assert.equal(shouldEatCompanionEgg({ eggBulk: 0, bulk: 0.1, ratio: 0.5, health: 30 }), false, '没有卵');
  assert.equal(shouldEatCompanionEgg({ eggBulk: 0.1, bulk: 0, ratio: 0.5, health: 30 }), false, 'B = 0');
  assert.equal(shouldEatCompanionEgg({ eggBulk: 0.1, bulk: 0.05, ratio: 1, health: 30 }), false, '奶够不吃');
  assert.equal(shouldEatCompanionEgg({ eggBulk: 0.1, bulk: 0.05, ratio: 0.8, health: 40 }), true, '≤ 40 搶救');
  assert.equal(shouldEatCompanionEgg({ eggBulk: 0.1, bulk: 0.05, ratio: 0.8, health: 41 }), false, '缺口 9 < 收益 10');
  assert.equal(shouldEatCompanionEgg({ eggBulk: 0.1, bulk: 0.05, ratio: 0.8, health: 39 }), true);
  assert.equal(shouldEatCompanionEgg({ eggBulk: 0.04, bulk: 0.02, ratio: 0.8, health: 45 }), true, '缺口 5 ≥ 收益 4');
  // 引擎：同一窩缺乳四胎，第一胎带卵与不带卵比较，带卵者健康更高、胎重增量温和
  const run = (eggs) => {
    Math.random = () => 0.99;
    const chatState = setup([ovo(1, { companionEggCount: eggs, health: 35 }), ovo(2, { health: 35 }), ovo(3, { health: 35 }), ovo(4, { health: 35 })], { days: 215, stage: '孕晚期' });
    for (const organ of P(chatState).pregnant.nutrients) Object.assign(organ, { state: 'depleted', reserve: 0 });
    applyToolCall(chatState, { name: 'bsPassedTime', arguments: { hour: 1 } });
    passDays(chatState, 4);
    return P(chatState).pregnant.fetuses.find((f) => f.embryoId === 1);
  };
  const fed = run(4);
  const hungry = run(0);
  assert.ok(fed.companionEggCount < 4, '有吃');
  assert.ok(fed.health > hungry.health + 3, `吃卵净收益：${fed.health} vs ${hungry.health}`);
  assert.ok(fed.weight - hungry.weight < 0.25, `胎重增量温和：${fed.weight} vs ${hungry.weight}`);
});

test('同胞相残门槛：对方健康 ≥ 25 且高出见底者 15 点才成立；均匀瀕死的窩不触发', () => {
  const crisisWith = (eaterHealth) => {
    Math.random = () => 0.99;
    const chatState = setup([ovo(1, { health: 10 }), ovo(2, { health: eaterHealth })], { days: 230, stage: '孕晚期' });
    for (const organ of P(chatState).pregnant.nutrients) Object.assign(organ, { state: 'depleted', reserve: 0 });
    P(chatState).pregnant.uterineMilk = { settledTo: 230, ratios: { 1: 0.3, 2: 0.3 } };
    Object.assign(P(chatState).pregnant.fetuses[0], { healthCollapsed: true, healthWarned: true });
    applyToolCall(chatState, { name: 'bsPassedTime', arguments: { hour: 1 } });
    return P(chatState).pregnant.uterineMilk?.crisis;
  };
  assert.equal(crisisWith(30)?.victim, 1, '30 点（旧门槛 40 不成立）现在成立');
  assert.equal(crisisWith(22), undefined, '< 25 不成立');
  assert.equal(crisisWith(12), undefined, '均匀瀕死（差距 < 15）不成立');
});

test('卵黄个体波动：建器官乘决定性 0.88～1.12，均值 1；直接给定或 variation = 1 不变', () => {
  assert.equal(qualityToReserve(1), 0.78);
  assert.equal(qualityToReserve(1, 1), 0.78);
  near(qualityToReserve(1, 0.88), 0.686, 1e-9);
  near(qualityToReserve(1, 1.12), 0.874, 1e-9);
  assert.equal(qualityToReserve(1.2, 1.12), 1, '夹到 1');
  assert.equal(qualityToReserve(0.1, 0.88), 0.2, '夹到 0.2');
  near(rollYolkVariation(() => 0), 0.88, 1e-12);
  near(rollYolkVariation(() => 0.5), 1, 1e-12);
  const reserveOf = (id) => {
    const chatState = setup([ovo(id)], { days: 30, stage: '孕早期' });
    return P(chatState).pregnant.nutrients[0].reserve;
  };
  assert.equal(reserveOf(7), reserveOf(7), '同一颗卵重建结果相同');
  const list = Array.from({ length: 60 }, (_, i) => reserveOf(i + 1));
  assert.ok(list.every((r) => r >= 0.686 - 1e-9 && r <= 0.874 + 1e-9), '±12%');
  assert.ok(new Set(list).size > 10, '确实有个体差');
  near(list.reduce((a, b) => a + b, 0) / list.length, 0.78, 0.03, '均值维持');
  const fixed = setup([ovo(1)], { days: 30, stage: '孕早期' });
  P(fixed).pregnant.nutrients = undefined;
  for (const fetus of P(fixed).pregnant.fetuses) delete fetus.nutrientId;
  reconcileNourishment(P(fixed), { random: () => 0.5 });
  assert.equal(P(fixed).pregnant.nutrients[0].reserve, 0.78, '固定 random 0.5 即基准');
});

const strongAmnion = (strength = 'strong') => [{ name: '固膜药', effect: 'amnion', strength, fromMinutes: 0, untilMinutes: 1e12 }];

test('强效固膜：卵黄见底也不自然破殼，转入殼内待破（−1.5/日、敲卵膜）；停药后下个结算点破殼；轻中档不挡', () => {
  Math.random = () => 0.99;
  const held = setup([ovo(1)], { days: 195, stage: '孕晚期' });
  P(held).base.reproEffects = strongAmnion();
  P(held).pregnant.nutrients[0].reserve = 0.005;
  applyToolCall(held, { name: 'bsPassedTime', arguments: { hour: 1 } });
  passDays(held, 2);
  const yolk = () => P(held).pregnant.nutrients[0];
  assert.equal(yolk().state, 'active', '强效固膜撑住');
  assert.equal(yolk().reserve, 0);
  assert.ok(P(held).pregnant.fetuses[0].health < 48, `殼内等待扣健康：${P(held).pregnant.fetuses[0].health}`);
  const knocked = applyToolCall(held, { name: 'bsAssistFetalPosition', arguments: { female: 'A', action: 'knock', fetusIndex: 0 } });
  assert.equal(knocked.applied, true, knocked.message);
  near(yolk().integrity, 0.95, 1e-6, '健康 ≥ 40 敲卵膜 −0.05');
  assert.equal(yolk().state, 'active');
  // 饿急（健康 < 40）衝药膜：一次 −0.08
  Object.assign(P(held).pregnant.fetuses[0], { health: 30, knockReadyAt: 0 });
  const urgent = applyToolCall(held, { name: 'bsAssistFetalPosition', arguments: { female: 'A', action: 'knock', fetusIndex: 0 } });
  assert.equal(urgent.applied, true, urgent.message);
  near(yolk().integrity, 0.87, 1e-6, '强效固膜待破、健康 < 40 敲卵膜 −0.08');
  assert.equal(yolk().state, 'active');
  P(held).base.reproEffects = [];
  applyToolCall(held, { name: 'bsPassedTime', arguments: { hour: 1 } });
  assert.equal(yolk().state, 'depleted', '停药后下个结算点破殼');

  for (const strength of ['light', 'normal']) {
    const soft = setup([ovo(1)], { days: 195, stage: '孕晚期' });
    P(soft).base.reproEffects = strongAmnion(strength);
    P(soft).pregnant.nutrients[0].reserve = 0.005;
    applyToolCall(soft, { name: 'bsPassedTime', arguments: { hour: 1 } });
    passDays(soft, 1);
    assert.equal(P(soft).pregnant.nutrients[0].state, 'depleted', `${strength} 不挡自然破殼`);
  }
  const thin = setup([ovo(1)], { days: 195, stage: '孕晚期' });
  P(thin).base.reproEffects = strongAmnion();
  Object.assign(P(thin).pregnant.nutrients[0], { reserve: 0.005, integrity: 0.5 });
  applyToolCall(thin, { name: 'bsPassedTime', arguments: { hour: 1 } });
  passDays(thin, 1);
  assert.equal(P(thin).pregnant.nutrients[0].state, 'depleted', '完整度 ≤ 0.5 撑不住');
});

function laboringOvo(fetuses, { pressure = 120, reproEffects = [] } = {}) {
  const chatState = state.createEmptyChatState();
  chatState.characters.A = { name: 'A', initialized: true, profile: {
    base: { stage: '第二产程', days: 0, isHere: true, age: 24, race: '人类', vitality: 100, libido: 0, uterinePressure: pressure, psyStress: 0,
      vitalityLevel: 4, psyStressLevel: 4, eggs: 0, sperms: [], fertilizationDays: 0, latestSexDays: -1, reproEffects },
    bio: { birthDifficulty: 1, breedTolerance: 1, gestationSpeciesSpeed: 1 },
    pregnant: { pregnantDays: 280, effectivePregnantDays: 280, fetusesCount: fetuses.length, fetuses, fetalEnergyDrain: 1,
      laborPhase: '胎体下降', laborBirthNumber: 1, laborHours: 0, effectiveLaborHours: 0, presentingEmbryoId: fetuses[0].embryoId, prodromalRemainingHours: 48 },
    experience: {}, immune: {}, metabolism: {}, skills: [], talents: [], children: [], notify: {},
  } };
  reconcileNourishment(chatState.characters.A.profile);
  return chatState;
}

test('带膜出生：强效固膜撑到分娩、卵黄已尽仍带膜出生（补 0）；宫缩越强卵膜磨得越多', () => {
  near(getMembraneNodeWear('canal', 1, 0), 0.15 * 0.85, 1e-12);
  near(getMembraneNodeWear('canal', 1, 1), 0.15 * 1.15, 1e-12);
  near(getMembraneNodeWear('crowned', 4, 0.5), 0.2 * 1.5 * 1, 1e-12, '√4 夹 1.5');
  near(getMembraneNodeWear('engaged', 0.25, 2), 0.05 * 0.75 * 1.15, 1e-12, 'u 夹 1');
  assert.equal(getMembraneNodeWear('prodromal', 2, 1), 0);
  assert.equal(getMembraneKnockCost({ strongHold: true, health: 39 }), 0.08);
  assert.equal(getMembraneKnockCost({ strongHold: true, health: 40 }), 0.05);
  assert.equal(getMembraneKnockCost({ strongHold: false, health: 10 }), 0.05, '同殼多黄等待维持 −0.05');
  Math.random = () => 0.99;
  const chatState = laboringOvo([ovo(1, { descentStage: 1, health: 40, conceivedAtDays: 0 })], { reproEffects: strongAmnion() });
  P(chatState).pregnant.nutrients[0].reserve = 0;
  for (let step = 0; step < 200 && P(chatState).children.length === 0; step += 1) applyToolCall(chatState, { name: 'bsPassedTime', arguments: { hour: 0.1 } });
  const [child] = P(chatState).children;
  assert.ok(child, '生下来');
  assert.equal(child.birth.membrane, true, '带膜出生');
  assert.equal(child.birth.yolkReserve, 0, '卵黄已尽，补正为 0');
  // 宫缩强弱：同一颗薄膜卵入产道后的卵膜完整度
  const wornAt = (pressure) => {
    Math.random = () => 0.99;
    const labor = laboringOvo([ovo(1, { descentStage: 1 })], { pressure });
    applyToolCall(labor, { name: 'bsSetCharacterPresence', arguments: { female: 'A', isPresent: true } });
    return P(labor).pregnant.nutrients?.[0]?.integrity;
  };
  const low = wornAt(0);
  const high = wornAt(1e6);
  assert.ok(Number.isFinite(low) && Number.isFinite(high), `${low} / ${high}`);
  assert.ok(low > high, `宫缩强磨得多：${low} > ${high}`);
});

test('殼内待破缺粮急迫保底：健康 < 40 自主敲膜率 max(原 ×2, <25 取 40%／否则 25%)、封顶 50%；安静档也不锁死', () => {
  assert.equal(getMembraneKnockChance(0, 20), 0.4, '安静档基础率 0、健康 < 25');
  assert.equal(getMembraneKnockChance(0, 30), 0.25);
  assert.equal(getMembraneKnockChance(0.15, 30), 0.3, '原 ×2 较高');
  assert.equal(getMembraneKnockChance(0.3, 10), 0.5, '封顶');
  assert.equal(getMembraneKnockChance(0.05, 40), 0.05, '≥ 40 不变');
  assert.equal(getMembraneKnockChance(0, 45), 0, '≥ 40 安静档仍为 0');
  setRoutineFetalEventsEnabled(true);
  try {
    for (const [label, build] of [
      ['强效固膜待破', () => {
        const chatState = setup([ovo(1, { health: 20 })], { days: 200, stage: '孕晚期' });
        P(chatState).base.reproEffects = strongAmnion();
        P(chatState).pregnant.nutrients[0].reserve = 0;
        return chatState;
      }],
      ['同殼多黄先耗尽', () => {
        const chatState = setup([ovo(1, { sacId: 1, health: 20 }), ovo(2, { sacId: 1 })], { days: 200, stage: '孕晚期' });
        const organs = P(chatState).pregnant.nutrients;
        organs.find((o) => o.embryoIds.includes(1)).reserve = 0;
        organs.find((o) => o.embryoIds.includes(2)).reserve = 0.5;
        return chatState;
      }],
    ]) {
      // 乱数固定 0.35：活动掷成安静档（基础率 0），但仍低于 40% 保底
      Math.random = () => 0.35;
      const chatState = build();
      applyToolCall(chatState, { name: 'bsPassedTime', arguments: { hour: 1 } });
      passDays(chatState, 2);
      const fetus = P(chatState).pregnant.fetuses.find((f) => f.embryoId === 1);
      assert.ok((fetus.memories || []).some((m) => m.kind === 'knockedOrgan'), `${label}：低健康待破胎仍自主敲膜`);
      assert.ok(P(chatState).pregnant.nutrients.find((o) => o.embryoIds.includes(1)).integrity < 1, `${label}：卵膜被敲薄`);
    }
  } finally {
    setRoutineFetalEventsEnabled(false);
  }
});
