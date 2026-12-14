// 1.7.3 中央骨盆入口（NOURISHMENT_ORGAN_PLAN〈中央骨盆入口〉〈多胎搶入盆〉2026-12-14）验收：
// pelvicZ = (R − 1) / 2、深度倍率 D、各排 F、G 直接申请 H、多方 E^γ/ΣE^γ 一次抽出、
// 入盆保留原排原格、锁定本轮入口深度、子宫图投影与存读档。
import assert from 'node:assert/strict';
import test, { afterEach } from 'node:test';

import * as state from '../scripts/state.js';
import { applyToolCall, setRoutineFetalEventsEnabled } from '../scripts/tools.js';
import { createSeededRandom, reconcileNourishment } from '../scripts/nourishment.js';
import { computeUterusLayout, MAX_DRAWN_FETUSES } from '../scripts/uterus_layout.js';
import {
  ROW_CAPACITY, areFetusesAdjacent, assignLaneAtLevel, getCavityRowCount, getFetusCell, getInletDepthFactor, getInletOdds, getInletRoundOdds,
  getPelvicZ, hasFreeCell, promoteAfterDelivery, reconcileWombSlots, resolveInletContest, resolveInletRound,
} from '../scripts/womb_space.js';

setRoutineFetalEventsEnabled(false);
const REAL_RANDOM = Math.random;
afterEach(() => { Math.random = REAL_RANDOM; });
const near = (actual, expected, eps = 1e-4, msg = '') => assert.ok(Math.abs(actual - expected) <= eps, `${msg} ${actual} ≉ ${expected}`);

// ── 资料层 ────────────────────────────────────────────

test('入口深度 pelvicZ：一至五排依序 0、0.5、1、1.5、2；只数宫腔里的排', () => {
  assert.deepEqual([1, 2, 3, 4, 5].map(getPelvicZ), [0, 0.5, 1, 1.5, 2]);
  const fetuses = [
    { embryoId: 1, row: 0, lane: 0, descentStage: -1 },
    { embryoId: 2, row: 1, lane: 0, descentStage: -2 },
    { embryoId: 3, row: 2, lane: 1, descentStage: 1 }, // 已进产道：不计入宫腔深度
  ];
  assert.equal(getCavityRowCount(fetuses), 2);
  assert.equal(getCavityRowCount([]), 0, '宫腔已空不开新一轮');
});

test('深度倍率：单排 1；双排前后等距；三排中央占优且前后对称；五排约 58.8%、74.1%、100%、74.1%、58.8%', () => {
  assert.equal(getInletDepthFactor(0, getPelvicZ(1)), 1);
  const two = [0, 1].map((row) => getInletDepthFactor(row, getPelvicZ(2)));
  near(two[0], two[1], 1e-12, '双排等距');
  near(two[0], 1 / 1.175, 1e-12);
  const three = [0, 1, 2].map((row) => getInletDepthFactor(row, getPelvicZ(3)));
  assert.ok(three[1] > three[0] && three[0] === three[2], '中央占优、前后对称');
  const five = [0, 1, 2, 3, 4].map((row) => Math.round(getInletDepthFactor(row, getPelvicZ(5)) * 1000) / 10);
  assert.deepEqual(five, [58.8, 74.1, 100, 74.1, 58.8]);
  // 三排等力单位：中排胜率较高，前后两排相同
  const strengths = [0, 0, 1, 1, 2, 2].map((row) => getInletDepthFactor(row, 1));
  const { probs } = getInletRoundOdds(strengths, { u: 0 });
  near(probs[0], probs[4], 1e-12);
  assert.ok(probs[2] > probs[0]);
});

test('单排维持原有结果：两单位时 resolveInletRound 与 1.7.2 的 resolveInletContest 逐笔相同', () => {
  for (let seed = 0; seed < 400; seed += 1) {
    const r = createSeededRandom(`pick:${seed}`);
    const e1 = 0.3 + r() * 2;
    const e2 = 0.3 + r() * 2;
    const u = r();
    const prodromal = r() < 0.5;
    const before = resolveInletContest(e1, e2, { u, prodromal, random: createSeededRandom(`inlet:${seed}`) });
    const after = resolveInletRound([e1, e2], { u, prodromal, random: createSeededRandom(`inlet:${seed}`) });
    assert.equal(after.tie, before.tie, `seed ${seed}`);
    assert.equal(after.winner, before.winner, `seed ${seed}`);
  }
  const odds = getInletRoundOdds([0.1, 5]);
  assert.equal(odds.probs[0], getInletOdds(0.1, 5).win, '两者竞争才套 15%～85% 限幅');
  assert.equal(odds.probs[0], 0.15);
});

test('多方竞争：总机率为 1、只在两方限幅、反序不偏、抽样频率贴合；僵持只看最高两单位', () => {
  for (let n = 3; n <= 12; n += 1) {
    const strengths = Array.from({ length: n }, (_, i) => 0.5 + ((i * 7) % 5) * 0.3);
    const { probs } = getInletRoundOdds(strengths, { u: 0.6 });
    near(probs.reduce((sum, p) => sum + p, 0), 1, 1e-12, `${n} 方`);
    const reversed = getInletRoundOdds([...strengths].reverse(), { u: 0.6 }).probs.reverse();
    probs.forEach((p, i) => near(reversed[i], p, 1e-12, '反序'));
  }
  // 多方单一单位上限 85%（2026-12-14 定案）：超出部分按其余单位原比例分回；不设 15% 下限
  const extreme = getInletRoundOdds([0.1, 5, 0.2], { u: 0 }).probs;
  assert.equal(extreme[1], 0.85);
  near(extreme[0] + extreme[2], 0.15, 1e-12);
  near(extreme[2] / extreme[0], 2, 1e-9, '其余单位维持原比例');
  assert.ok(extreme[0] < 0.15);
  for (const u of [0, 1]) {
    const two = getInletOdds(3, 0.6, { u }).win;
    const three = getInletRoundOdds([3, 0.6, 0.6], { u }).probs[0];
    assert.ok(three <= Math.max(two, 0.85) + 1e-12, '加入弱势第三方不超过两方上限');
  }
  const strengths = [1.2, 0.9, 1.0, 0.75, 1.15, 0.6, 0.95, 0.8, 1.05, 0.7];
  const { probs } = getInletRoundOdds(strengths, { u: 0.3 });
  const random = createSeededRandom('freq');
  const counts = new Array(strengths.length).fill(0);
  const runs = 40000;
  for (let i = 0; i < runs; i += 1) counts[resolveInletRound(strengths, { u: 0.3, random }).winner] += 1;
  probs.forEach((p, i) => near(counts[i] / runs, p, 0.01, `单位 ${i}`));
  // 僵持：最高两单位的 close 决定；同分时等机率挑一组，只记这一对
  const tied = getInletRoundOdds([1, 1, 1], { u: 0, prodromal: true });
  near(tied.tie, 0.45);
  assert.equal(tied.pairs.length, 3);
  assert.deepEqual(getInletRoundOdds([2, 1, 1.5], { prodromal: true }).pairs, [[0, 2]]);
  near(getInletRoundOdds([2, 1, 1.5], { prodromal: true }).tie, 0.45 * 0.75 ** 2);
  assert.equal(getInletRoundOdds([2, 1, 1.5], { prodromal: false }).tie, 0, '正式产程不僵持');
});

test('入盆保留原排原格、不占每排名额；停在 H 时原格保留，进产道后释出；娩出才逐排递补', () => {
  const fetuses = Array.from({ length: 12 }, (_, i) => ({ embryoId: i + 1, descentStage: -2 }));
  reconcileWombSlots(fetuses, {});
  const back = fetuses.find((f) => f.row === 2);
  back.descentStage = -1;
  reconcileWombSlots(fetuses, {});
  const origin = { row: back.row, cell: getFetusCell(back) };
  back.descentStage = 0; // 后排直接入盆
  assert.equal(reconcileWombSlots(fetuses, {}), false, '入盆不搬动任何人');
  assert.equal(back.row, 2);
  assert.equal(getFetusCell(back), 'H');
  const cavityCounts = () => [0, 1, 2].map((row) => fetuses.filter((f) => f.descentStage < 0 && f.row === row).length);
  assert.deepEqual(cavityCounts(), [5, 5, 1]);
  // 停在 H：原格保留为退回位置。同排另一胎往低位降只能落在另一个低位格，两格都占了就没有空格
  const mate = fetuses.find((f) => f !== back && f.row === 2);
  assert.ok(assignLaneAtLevel(fetuses, mate, -1));
  assert.notEqual(getFetusCell(mate), origin.cell);
  assert.equal(hasFreeCell(fetuses, 2, -1), false);
  mate.descentStage = -2;
  reconcileWombSlots(fetuses, {});
  back.descentStage = -1; // 退出：原位复归
  reconcileWombSlots(fetuses, {});
  assert.deepEqual({ row: back.row, cell: getFetusCell(back) }, origin);
  // 产道（≥1）不再计入宫腔深度
  back.descentStage = 1;
  assert.equal(getCavityRowCount(fetuses), 3, '仍有 Z2 其他胎儿时为 3');
  // 娩出 Z2 那一胎：5/5/2 → 5/5/1；再娩出 Z0 一胎：5/5/1 → 5/5
  let left = fetuses.filter((f) => f !== back);
  promoteAfterDelivery(left);
  const counts = (list) => [0, 1, 2].map((row) => list.filter((f) => f.row === row).length);
  assert.deepEqual(counts(left), [5, 5, 1]);
  const front = left.find((f) => f.row === 0);
  front.descentStage = 0;
  left = left.filter((f) => f !== front);
  promoteAfterDelivery(left);
  assert.deepEqual(counts(left), [5, 5, 0]);
  assert.ok(left.every((f) => f.row <= 1 && left.filter((g) => g.row === f.row).length <= ROW_CAPACITY));
});

test('两胎同卡 H（互锁）一定相邻；H 与低位只接原排的 F、G，不增加跨排接触', () => {
  const presenting = { embryoId: 1, row: 0, lane: 0, descentStage: 0 };
  const intruder = { embryoId: 2, row: 1, lane: 1, descentStage: 0 };
  const lowSameRow = { embryoId: 3, row: 0, lane: 1, descentStage: -1 };
  const lowOtherRow = { embryoId: 4, row: 1, lane: 0, descentStage: -1 };
  assert.ok(areFetusesAdjacent(presenting, intruder));
  assert.ok(areFetusesAdjacent(presenting, lowSameRow));
  assert.ok(!areFetusesAdjacent(presenting, lowOtherRow));
  assert.ok(areFetusesAdjacent(intruder, lowOtherRow));
});

// ── 引擎整合 ──────────────────────────────────────────

const fetus = (embryoId, row, lane, descentStage, over = {}) => ({
  embryoId, fusionCheckedWith: [], tags: [], fathers: `父${embryoId}`, race: '人类', fatherRace: '人类', gender: '女',
  embryoType: '胎生', weight: 1, tendencyAngle: 0, affinity: 0, amnionDurability: 100, health: 60, conceivedAtDays: 0,
  row, lane, descentStage, ...over,
});

/** 逐排摆胎：前两胎占低位 F、G（low 回传 false 的改放宫顶 A、B），其余在宫中 C、D、E */
function rows(counts, { low = () => true, startId = 1 } = {}) {
  const list = [];
  let id = startId;
  counts.forEach((count, row) => {
    const cells = [[-1, 0], [-1, 1], [-2, 0], [-2, 1], [-2, 2]];
    for (let i = 0; i < count; i += 1) {
      const [level, lane] = cells[i];
      const depth = level === -1 && !low(row, lane) ? -3 : level;
      list.push(fetus(id, row, lane, depth));
      id += 1;
    }
  });
  return list;
}

function setup(stage, fetuses, { pregnant = {}, base = {}, immune = {} } = {}) {
  const chatState = state.createEmptyChatState();
  chatState.characters.A = { name: 'A', initialized: true, profile: {
    base: { stage, days: 0, isHere: true, age: 24, race: '人类', vitality: 100, libido: 0, uterinePressure: 20, psyStress: 0,
      vitalityLevel: 4, psyStressLevel: 4, eggs: 0, sperms: [], fertilizationDays: 0, latestSexDays: -1, ...base },
    bio: { birthDifficulty: 1, breedTolerance: 1, gestationSpeciesSpeed: 1 },
    pregnant: { pregnantDays: 280, effectivePregnantDays: 280, fetusesCount: fetuses.length, fetuses, fetalEnergyDrain: 1,
      laborPhase: stage === '第一产程' ? '潜伏期' : null, laborBirthNumber: 0, laborHours: 0, effectiveLaborHours: 0,
      presentingEmbryoId: null, prodromalRemainingHours: 10, ...pregnant },
    experience: {}, immune: { ...immune }, metabolism: {}, skills: [], talents: [], children: [], notify: {},
  } };
  return chatState;
}
const P = (chatState) => chatState.characters.A.profile;
const touch = (chatState) => applyToolCall(chatState, { name: 'bsSetCharacterPresence', arguments: { female: 'A', isPresent: true } });
const byId = (chatState, id) => P(chatState).pregnant.fetuses.find((f) => f.embryoId === id);
const atInlet = (chatState) => P(chatState).pregnant.fetuses.filter((f) => f.descentStage >= 0).map((f) => f.embryoId);

test('单排：两胎照旧同轮竞争，入盆后入口深度锁在 0', () => {
  const chatState = setup('第一产程', rows([3]));
  touch(chatState);
  const pregnant = P(chatState).pregnant;
  assert.equal(atInlet(chatState).length, 1);
  assert.match(pregnant.inletContest.key, /:1\/2$/);
  assert.equal(pregnant.inletPelvicZ, 0);
  assert.equal(byId(chatState, pregnant.presentingEmbryoId).row, 0);
});

test('十五胎三排：六个低位同轮竞争，一次抽出；阵列反序结果不变；胜者不必换到 Z0', () => {
  const run = (reverse, day) => {
    const fetuses = rows([5, 5, 5]);
    if (reverse) fetuses.reverse();
    const chatState = setup('第一产程', fetuses, { pregnant: { pregnantDays: day } });
    touch(chatState);
    const pregnant = P(chatState).pregnant;
    return { presenting: pregnant.presentingEmbryoId, key: pregnant.inletContest.key, lock: pregnant.inletPelvicZ, chatState };
  };
  const winnersByRow = new Map();
  for (let day = 280; day < 280 + 60 / 24; day += 1 / 24) {
    const forward = run(false, day);
    const backward = run(true, day);
    assert.equal(backward.presenting, forward.presenting, '反序不变');
    assert.equal(backward.key, forward.key);
    assert.match(forward.key, /:1\/2\/6\/7\/11\/12$/, '六个单位照身分排好');
    assert.equal(forward.lock, 1);
    assert.equal(atInlet(forward.chatState).length, 1, '全宫只有一个 H');
    const winner = byId(forward.chatState, forward.presenting);
    winnersByRow.set(winner.row, (winnersByRow.get(winner.row) || 0) + 1);
    assert.equal(P(forward.chatState).base.vitality, 100, '正式产程不僵持、不扣活力');
  }
  assert.ok(winnersByRow.get(1) > 0 && (winnersByRow.get(0) || 0) + (winnersByRow.get(2) || 0) > 0, `各排都可能胜出：${[...winnersByRow]}`);
});

test('跨排同殼整颗只竞争一次、以先露端原排算深度；同囊柔性组各自竞争；同殼入盆整组跟进、保留各自原排', () => {
  // 两排：同殼卵生 甲(Z0-G)、乙(Z1-G)；同囊胎生 丙(Z0-F)、丁(Z1-F)
  const build = (day) => setup('第一产程', [
    fetus(1, 0, 1, -1, { embryoType: '卵生', sacId: 7 }),
    fetus(2, 1, 1, -1, { embryoType: '卵生', sacId: 7 }),
    fetus(3, 0, 0, -1, { sacId: 9 }),
    fetus(4, 1, 0, -1, { sacId: 9 }),
    ...[5, 6, 7].map((id, i) => fetus(id, 0, i, -2)),
    ...[8, 9, 10].map((id, i) => fetus(id, 1, i, -2)),
  ], { pregnant: { pregnantDays: day } });
  let shellWon = null;
  for (let day = 280; day < 283 && !shellWon; day += 1 / 24) {
    const chatState = build(day);
    reconcileNourishment(P(chatState));
    touch(chatState);
    const pregnant = P(chatState).pregnant;
    assert.match(pregnant.inletContest.key, /:1\/3\/4$/, '同殼一单位（身分 1）、同囊两胎各自一单位');
    if ([1, 2].includes(pregnant.presentingEmbryoId)) shellWon = chatState;
    else assert.equal(atInlet(chatState).length, 1, '同囊只入一胎');
  }
  assert.ok(shellWon, '找得到同殼胜出的一轮');
  const pregnant = P(shellWon).pregnant;
  assert.deepEqual(atInlet(shellWon).sort(), [1, 2], '整颗蛋一起入盆');
  assert.equal(pregnant.presentingEmbryoId, 1, '两端离入口一样近时取编号小的当先露端');
  assert.deepEqual([byId(shellWon, 1).row, byId(shellWon, 2).row], [0, 1], '后排成员随殼，不提前调到 Z0');
  assert.equal(pregnant.inletPelvicZ, 0.5);
});

test('后排直接入盆、子宫图不重复且 Z0 可见名单不变；托高退出后原位复归、解除锁定', () => {
  // Z0 五胎都不在低位；Z1 只有 G 在低位
  const fetuses = [
    ...[1, 2, 3, 4, 5].map((id, i) => fetus(id, 0, [0, 1, 0, 1, 2][i], i < 2 ? -3 : -2)),
    fetus(6, 1, 1, -1),
    fetus(7, 1, 0, -2),
  ];
  const chatState = setup('产兆前驱', fetuses, { pregnant: { prodromalRemainingHours: 10, effectivePregnantDays: 270 } });
  const visibleBefore = computeUterusLayout(P(chatState)).fetuses.map((item) => item.embryoId).sort();
  touch(chatState);
  const pregnant = P(chatState).pregnant;
  assert.equal(pregnant.presentingEmbryoId, 6, '唯一合格单位直接入盆');
  assert.equal(pregnant.prodromalLeadEmbryoId, 6);
  assert.deepEqual([byId(chatState, 6).row, byId(chatState, 6).lane, byId(chatState, 6).descentStage], [1, 1, 0]);
  assert.equal(pregnant.inletPelvicZ, 0.5);
  const layout = computeUterusLayout(P(chatState));
  const drawn = layout.fetuses.map((item) => item.embryoId);
  assert.equal(new Set(drawn).size, drawn.length, '同一胎只画一次');
  assert.deepEqual(drawn.filter((id) => id !== 6).sort(), visibleBefore.filter((id) => id !== 6).sort(), 'Z0 可见名单不变');
  assert.equal(drawn.filter((id) => id <= 5).length, MAX_DRAWN_FETUSES);
  const inletItem = layout.fetuses.find((item) => item.embryoId === 6);
  assert.equal(inletItem.descent, 0);
  assert.equal(inletItem.x, layout.womb.cx, '入口投影在中轴');
  assert.equal(layout.hiddenCount, 1);
  // 托高：剩余时间回到 T/2～T，先露退回低位
  pregnant.prodromalRemainingHours = 40;
  touch(chatState);
  assert.equal(atInlet(chatState).length, 0);
  assert.deepEqual([byId(chatState, 6).row, getFetusCell(byId(chatState, 6))], [1, 'G'], '回到 Z1-G');
  assert.equal(P(chatState).pregnant.inletPelvicZ, undefined, '退出就解除锁定');
});

test('十一胎由 Z2 入盆：中心锁在 1；进产道、存读档后不开第二轮；娩出撤排后下一轮改为 0.5', () => {
  Math.random = () => 0.99;
  const fetuses = [
    ...rows([5, 5], { low: () => false }),
    fetus(11, 2, 1, -1),
  ];
  let chatState = setup('第一产程', fetuses);
  touch(chatState);
  assert.equal(P(chatState).pregnant.presentingEmbryoId, 11);
  assert.equal(P(chatState).pregnant.inletPelvicZ, 1);
  // 第二产程：先露进产道；其余胎儿降到低位也不能提前竞争
  Object.assign(P(chatState).base, { stage: '第二产程', uterinePressure: 100 });
  Object.assign(P(chatState).pregnant, { laborPhase: '胎体下降' });
  byId(chatState, 1).descentStage = -1;
  byId(chatState, 6).descentStage = -1;
  touch(chatState);
  assert.ok(byId(chatState, 11).descentStage >= 1, '进入产道');
  assert.deepEqual(atInlet(chatState), [11], '进入产道后不提前开放下一轮入盆');
  chatState = JSON.parse(JSON.stringify(chatState)); // 存读档
  const contestBefore = JSON.stringify(P(chatState).pregnant.inletContest ?? null);
  touch(chatState);
  assert.equal(P(chatState).pregnant.inletPelvicZ, 1, '读档不遗失锁定');
  assert.equal(JSON.stringify(P(chatState).pregnant.inletContest ?? null), contestBefore, '读档不重掷');
  assert.deepEqual(atInlet(chatState), [11]);
  // 娩出
  P(chatState).pregnant.laborPhase = '胎体娩出';
  for (let hour = 0; hour < 6 && P(chatState).children.length === 0; hour += 1) {
    applyToolCall(chatState, { name: 'bsPassedTime', arguments: { hour: 1 } });
  }
  assert.equal(P(chatState).children.length, 1);
  assert.ok(!byId(chatState, 11));
  const pregnant = P(chatState).pregnant;
  assert.ok(pregnant.fetuses.every((f) => f.row <= 1), 'Z2 撤排');
  assert.equal(atInlet(chatState).length, 1, '娩出后下一轮才开放，且只入一胎');
  assert.equal(pregnant.inletPelvicZ, 0.5, '下一轮按两排定中心');
  assert.notEqual(pregnant.presentingEmbryoId, 11);
});

test('产兆前驱僵持：H 仍空、只记最高两单位、整轮只扣一次活力；同轮重算与存读档不重掷', () => {
  // 两排三个等力低位单位；找一个会僵持的故事小时
  let stalled = null;
  for (let hour = 0; hour < 400 && !stalled; hour += 1) {
    const chatState = setup('产兆前驱', [
      fetus(1, 0, 0, -1), fetus(2, 0, 1, -1), fetus(3, 1, 0, -1), fetus(4, 1, 1, -2), fetus(5, 0, 2, -2),
    ], { pregnant: { pregnantDays: 280 + hour / 24, prodromalLeadEmbryoId: 4, effectivePregnantDays: 270 } });
    touch(chatState);
    if (P(chatState).pregnant.inletContest?.tie) stalled = chatState;
  }
  assert.ok(stalled, '找得到僵持的一轮');
  const pregnant = P(stalled).pregnant;
  assert.deepEqual(atInlet(stalled), [], 'H 仍空');
  assert.equal(pregnant.inletContest.pair.length, 2);
  const vitality = P(stalled).base.vitality;
  assert.ok(vitality < 100 && vitality >= 100 - 2, `只扣一次：${vitality}`);
  const outsider = [1, 2, 3].find((id) => !pregnant.inletContest.pair.includes(id));
  assert.ok(!(byId(stalled, outsider).memories || []).some((m) => m.kind === 'shoved' || m.kind === 'shovedBy'), '第三方不记推挤');
  touch(stalled);
  const reloaded = JSON.parse(JSON.stringify(stalled));
  touch(reloaded);
  assert.equal(P(stalled).base.vitality, vitality, '同轮重算不重扣');
  assert.equal(P(reloaded).base.vitality, vitality, '读档不重扣');
  assert.deepEqual(atInlet(reloaded), []);
});

test('完全前置挡住所有排；正式产程当轮决胜', () => {
  for (const blocked of [true, false]) {
    const chatState = setup('第一产程', rows([5, 2]));
    reconcileNourishment(P(chatState));
    if (blocked) P(chatState).pregnant.nutrients[0].position = { side: 0, height: 0, face: 'posterior' };
    touch(chatState);
    assert.equal(atInlet(chatState).length, blocked ? 0 : 1, blocked ? '前置：谁都过不了入口' : '没有前置：当轮决胜');
  }
});

test('真实模式互锁：任一排低位的头位第二胎可与臀位先露同卡 H，保留原排；关闭真实模式不成立', () => {
  for (const realisticLabor of [true, false]) {
    const chatState = setup('第一产程', [
      fetus(1, 0, 0, 0, { tendencyAngle: 180 }),
      fetus(2, 1, 1, -1, { tendencyAngle: 0 }),
      fetus(3, 0, 1, -2), fetus(4, 1, 0, -2), fetus(5, 0, 2, -2), fetus(6, 1, 2, -2),
    ], { pregnant: { presentingEmbryoId: 1, inletPelvicZ: 0.5 }, base: { uterinePressure: 100 }, immune: { realisticLabor } });
    const result = applyToolCall(chatState, { name: 'bsDebugSetFetalPosition', arguments: { female: 'A', fetusIndex: 1, allowPathologicalState: true } });
    if (!realisticLabor) {
      assert.equal(result.applied, false);
      assert.deepEqual(atInlet(chatState), [1]);
      continue;
    }
    assert.equal(result.applied, true, result.message);
    assert.deepEqual(atInlet(chatState).sort(), [1, 2], '后排第二胎也能卡进入口');
    assert.equal(byId(chatState, 2).inletIntruder, true);
    assert.equal(byId(chatState, 2).row, 1, '保留原排');
    assert.equal(P(chatState).pregnant.presentingEmbryoId, 1, '保留原先露引用');
    assert.equal(P(chatState).pregnant.inletPelvicZ, 0.5, '互锁不改入口锁定');
    assert.ok(areFetusesAdjacent(byId(chatState, 1), byId(chatState, 2)));
  }
});

test('旧档：先露胎在 H 但没有锁定与格位时，沿用旧制 Z0 并补一次锁定，之后不再变', () => {
  const fetuses = [
    { ...fetus(1, 0, 0, 0), row: undefined, lane: undefined },
    ...[2, 3, 4, 5, 6, 7].map((id) => ({ ...fetus(id, 0, 0, -2), row: undefined, lane: undefined })),
  ];
  const chatState = setup('第一产程', fetuses, { pregnant: { presentingEmbryoId: 1 } });
  touch(chatState);
  assert.equal(byId(chatState, 1).row, 0, '旧档缺原排时退回 Z0');
  assert.deepEqual(atInlet(chatState), [1]);
  const lock = P(chatState).pregnant.inletPelvicZ;
  assert.equal(typeof lock, 'number');
  touch(chatState);
  assert.equal(P(chatState).pregnant.inletPelvicZ, lock);
  assert.ok(P(chatState).pregnant.fetuses.filter((f) => f.descentStage < 0).every((f) => Number.isInteger(f.row)));
});

test('中央入口：入盆后改手术产，清除锁定深度与本轮竞争记录', () => {
  const chat = setup('第一产程', rows([5,5,1]));
  touch(chat);
  assert.equal(P(chat).pregnant.inletPelvicZ,1);
  assert.ok(P(chat).pregnant.inletContest);
  const result = applyToolCall(chat, {name:'bsChildbirth',arguments:{female:'A',mode:'surgical'}});
  assert.ok(result.applied,result.message);
  assert.equal(P(chat).base.stage,'产后恢复');
  assert.equal(P(chat).pregnant.inletPelvicZ,undefined);
  assert.equal(P(chat).pregnant.inletContest,undefined);
});

test('小胎急产跳过间歇时间仍须重选先露，不能锁住前排横位而漏掉后排低位', () => {
  Math.random = () => 0.999999;
  const group = rows([5,3]);
  Object.assign(group[0], {descentStage:2,weight:0.4});
  group[1].tendencyAngle = 90;
  group[5].tendencyAngle = 90;
  const chat = setup('第二产程', group, {
    base:{uterinePressure:150}, immune:{realisticLabor:true},
    pregnant:{laborPhase:'胎体娩出',presentingEmbryoId:1,laborBirthNumber:1,inletPelvicZ:0.5},
  });
  const result = applyToolCall(chat,{name:'bsPassedTime',arguments:{hour:1}});
  assert.ok(result.applied,result.message);
  assert.equal(P(chat).children.length,1);
  assert.equal(P(chat).children[0].birthEmbryoId,1);
  assert.match(P(chat).notify.secondly,/突然加速/);
  assert.equal(P(chat).pregnant.presentingEmbryoId,7);
  assert.equal(P(chat).pregnant.inletPelvicZ,0.5);
  assert.deepEqual(atInlet(chat),[7]);
});
