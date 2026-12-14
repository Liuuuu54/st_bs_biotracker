import assert from 'node:assert/strict';
import test from 'node:test';
import { allocateNourishment } from '../scripts/nourishment_budget.js';
import { areFetusesAdjacent } from '../scripts/womb_space.js';
import { createSeededRandom } from '../scripts/nourishment.js';
import {
  PARASITISM_SOURCE_PRIORITY,
  SYMBIOTIC_COLLAPSE_THRESHOLD,
  SYMBIOTIC_DRAW_FLOOR,
  SYMBIOTIC_YOLK_UNIT,
  advanceCoreRegeneration,
  applyCoreDamageBatch,
  calculateAmorphousLaborSignal,
  calculateCoreDamage,
  calculateCoreSupply,
  canReachSymbioticCore,
  chooseCoreTargetPosition,
  classifyCoreKnockAction,
  getAmorphousThirdStageOrgans,
  getCoreCareFactors,
  getCoreConversionFactor,
  getCoreForcedDetachChance,
  getCoreFusionChance,
  getCoreNaturalDetachChance,
  getCoreNextRegenBoundary,
  getCorePlaneDistance,
  getCoreQuotaWindow,
  getCoreRootChance,
  getCoreSplitChance,
  getCoreStabilityMultiplier,
  getCoreStarvationHealthLoss,
  getCoreState,
  getCoreWindowUsage,
  getMaternalActivity,
  getProdromalYieldChance,
  hasCoreDailyDecisionInDay,
  partitionCoreMembers,
  resolveCervixSqueezeOff,
  resolveCoreAssist,
  resolveCoreDailyDecision,
  resolveCoreDrawResonance,
  resolveCoreForcedDetach,
  resolveCoreFusion,
  resolveCoreParasitism,
  resolveCoreSplit,
  resolveCoreSummon,
  resolveProdromalCoreYield,
  selectParasitismTarget,
  settleCoreStarvationHealth,
  settleSymbioticCoreSpan,
} from '../scripts/symbiotic_core.js';

const approx = (actual, expected, eps = 1e-6, msg = '') => {
  assert.ok(
    Math.abs(actual - expected) <= eps,
    `${msg ? `${msg}: ` : ''}expected ${expected} ± ${eps}, got ${actual}`,
  );
};

const makeFetus = (embryoId, { row = 0, cell = 'D', descentStage, lane, ...rest } = {}) => {
  const cellMap = {
    A: { descentStage: -3, lane: 0 },
    B: { descentStage: -3, lane: 1 },
    C: { descentStage: -2, lane: 0 },
    D: { descentStage: -2, lane: 1 },
    E: { descentStage: -2, lane: 2 },
    F: { descentStage: -1, lane: 0 },
    G: { descentStage: -1, lane: 1 },
    H: { descentStage: 0, lane: 0 },
  };
  const slot = cellMap[cell] || cellMap.D;
  return {
    embryoId,
    embryoType: '不定型',
    row,
    descentStage: descentStage ?? slot.descentStage,
    lane: lane ?? slot.lane,
    health: 50,
    weight: 1,
    activityLevel: 1,
    ...rest,
  };
};

const makeCore = (id, embryoIds, over = {}) => ({
  id,
  kind: 'amorphous',
  embryoIds,
  state: 'active',
  position: { side: 0, height: -2, face: 'cavity' },
  integrity: 1,
  efficiency: 1,
  ...over,
});

// ── 1. 跨排投影、距離、供養與 D 節固定案例 ──────────

test('跨排投影供養：Z0-D 與 Z2-D 接受相同距離倍率但不可直接互踢；撤排不移動核', () => {
  const f0 = makeFetus(1, { row: 0, cell: 'D' });
  const f2 = makeFetus(2, { row: 2, cell: 'D' });
  const fA = makeFetus(3, { row: 1, cell: 'A' });

  const freeCore = makeCore(10, [1, 2, 3], { position: { side: 0, height: -2, face: 'cavity' } });
  const rootedCore = makeCore(11, [1, 2, 3], { position: { side: 0, height: -2, face: 'posterior' } });

  assert.equal(getCorePlaneDistance(f0, freeCore.position), 0);
  assert.equal(getCorePlaneDistance(f2, freeCore.position), 0);
  assert.equal(getCorePlaneDistance(fA, freeCore.position), 1);
  assert.equal(canReachSymbioticCore(f0, freeCore.position), true);
  assert.equal(canReachSymbioticCore(f2, freeCore.position), true);
  assert.equal(canReachSymbioticCore(f2, rootedCore.position), true);
  // 兩胎隔著 Z1 不能直接相鄰交換或互踢
  assert.equal(areFetusesAdjacent(f0, f2), false);

  // 規格試算驗收：D 格游離對 Z0-D/Z2-D = 0.95、宮中扎根 = 1.15；對相鄰 A 格 = 0.836 / 1.081
  approx(getCoreConversionFactor({ organ: freeCore, fetusOrCell: f0, maternalActivity: 1 }).conversionFactor, 0.95);
  approx(getCoreConversionFactor({ organ: freeCore, fetusOrCell: f2, maternalActivity: 1 }).conversionFactor, 0.95);
  approx(getCoreConversionFactor({ organ: rootedCore, fetusOrCell: f0, maternalActivity: 1 }).conversionFactor, 1.15);
  approx(getCoreConversionFactor({ organ: rootedCore, fetusOrCell: f2, maternalActivity: 1 }).conversionFactor, 1.15);
  approx(getCoreConversionFactor({ organ: freeCore, fetusOrCell: fA, maternalActivity: 1 }).conversionFactor, 0.836);
  approx(getCoreConversionFactor({ organ: rootedCore, fetusOrCell: fA, maternalActivity: 1 }).conversionFactor, 1.081);

  // 撤除 Z2 後僅剩 Z0，核位置不變
  const supplyAfterRetire = calculateCoreSupply({
    organ: freeCore,
    members: [{ ...f0, shareFactor: 1, days: 1, demand: 1 }],
    maternalActivity: 1,
    days: 1,
  });
  assert.deepEqual(supplyAfterRetire.position, { side: 0, height: -2, face: 'cavity' });
  approx(supplyAfterRetire.members[0].supplyFactor, 0.95);
});

test('D 節固定案例：五型各一胎潰散核得 0.15；三胎共核按 5/3/2 分得 0.75/0.45/0.30', () => {
  // 五型各一胎，L0 = 1, days = 1 -> N = 5, r = 0.5, B = 2.5
  const budget5 = allocateNourishment({
    normalLitter: 1,
    days: 1,
    entries: [
      { embryoId: 1, nutrientId: 1, route: 'placenta' },
      { embryoId: 2, nutrientId: 2, route: 'deposition' },
      { embryoId: 3, nutrientId: 3, route: 'placenta' },
      { embryoId: 4, nutrientId: 4, route: 'amorphous' },
      { embryoId: 5, route: 'milk', demand: 1 },
    ],
  });
  approx(budget5.total, 2.5);
  approx(budget5.shareFactors.get(4), 0.5);

  const collapsedCore = makeCore(4, [4], { integrity: 0.15, position: { side: 0, height: -2, face: 'anterior' } });
  const collapsedSupply = calculateCoreSupply({
    organ: collapsedCore,
    members: [makeFetus(4, { row: 0, cell: 'D' })],
    shareFactors: budget5.shareFactors,
    maternalActivity: 1.25,
    days: 1,
  });
  assert.equal(collapsedSupply.state, 'collapsed');
  approx(collapsedSupply.members[0].conversionFactor, 0.30);
  approx(collapsedSupply.members[0].supplyFactor, 0.15);

  // 三胎共核按 5/3/2（r = 0.5 -> 0.75 / 0.45 / 0.30）
  const budgetShared = allocateNourishment({
    normalLitter: 1,
    days: 1,
    entries: [
      { embryoId: 1, nutrientId: 10, route: 'amorphous', supplyShare: 0.5 },
      { embryoId: 2, nutrientId: 10, route: 'amorphous', supplyShare: 0.3 },
      { embryoId: 3, nutrientId: 10, route: 'amorphous', supplyShare: 0.2 },
      { embryoId: 4, nutrientId: 11, route: 'placenta' },
    ],
  });
  approx(budgetShared.shareFactors.get(1), 0.75);
  approx(budgetShared.shareFactors.get(2), 0.45);
  approx(budgetShared.shareFactors.get(3), 0.30);

  // 母體活性計算與受壓倍率
  approx(getMaternalActivity({ vitalityRatio: 0.9, nutritionLevel: '无', psyStress: 0, psyStressCap: 100 }), 0.5 * 1.1 + 0.3 * 1.15 + 0.2 * 1.1);
  approx(getMaternalActivity({ vitalityRatio: 0.05, nutritionLevel: '爆', psyStress: 100, psyStressCap: 100 }), 0.5 * 0.65 + 0.3 * 0.45 + 0.2 * 0.7);
  const compFree = makeCore(12, [1], { compressedBy: 99 });
  const compRooted = makeCore(13, [1], { compressedBy: 99, position: { side: 0, height: -2, face: 'anterior' } });
  approx(getCoreConversionFactor({ organ: compFree, fetusOrCell: 'D', maternalActivity: 1 }).compressedFactor, 0.75);
  approx(getCoreConversionFactor({ organ: compRooted, fetusOrCell: 'D', maternalActivity: 1 }).compressedFactor, 0.85);
});

// ── 2. 漂移、扎根、自然脫離與強制脫離 ───────────────

test('扎根率、自然脫離率、強制脫離率與共核穩定倍率精確驗收', () => {
  const freeMid = makeCore(1, [1], { position: { side: 0, height: -2, face: 'cavity' }, integrity: 1 });
  const rootedMid = makeCore(2, [1], { position: { side: 0, height: -2, face: 'posterior' }, integrity: 1 });

  // I = M = 1, L = 0 -> 宮中游離每日扎根率 6%，同格扎根自然脫離率 0.5%
  approx(getCoreRootChance({ organ: freeMid, stats: { L: 0 }, maternalActivity: 1 }), 0.06);
  approx(getCoreNaturalDetachChance({ organ: rootedMid, stats: { D: 0, L: 0 } }), 0.005);

  // F = 1 宮中扎根強制脫離率 ≈ 26.1% (0.30 / 1.15)
  const detach1 = getCoreForcedDetachChance({ organ: rootedMid, actorForce: 1, maternalActivity: 1 });
  approx(detach1.chance, 0.30 / 1.15, 1e-6);
  approx(detach1.chance, 0.26087, 1e-4);

  // 共核穩定倍率 K: 1 -> 1.0, 2 -> 1.1, 3 -> 1.2, 4+ -> 1.3
  approx(getCoreStabilityMultiplier(1), 1.0);
  approx(getCoreStabilityMultiplier(2), 1.1);
  approx(getCoreStabilityMultiplier(3), 1.2);
  approx(getCoreStabilityMultiplier(4), 1.3);
  approx(getCoreStabilityMultiplier(10), 1.3);

  const quadRooted = makeCore(3, [1, 2, 3, 4], { position: { side: 0, height: -2, face: 'posterior' }, integrity: 1 });
  const detach4 = getCoreForcedDetachChance({ organ: quadRooted, actorForce: 1, maternalActivity: 1 });
  approx(detach4.chance, (0.30 / 1.15) / 1.3, 1e-6);
});

test('每日決策：扎根／漂移／停留單抽、尋扎根不找宮頸口、相反召喚平手停留、強制脫離潰散邊界', () => {
  const fA = makeFetus(1, { row: 0, cell: 'A', ratio: 0.8, health: 50 });
  const fG = makeFetus(2, { row: 2, cell: 'G', ratio: 0.8, health: 50 });
  const coreD = makeCore(1, [1, 2], { position: { side: 0, height: -2, face: 'cavity' }, integrity: 0.8 });

  // 同輪等權相反召喚（A 與 G 距 D 均為 1）-> 原位成本 1，鄰格成本 >= 1，原位並列停留
  const tieTarget = chooseCoreTargetPosition({
    position: coreD.position,
    members: [fA, fG],
    summonedIds: [1, 2],
    random: () => 0.5,
  });
  assert.equal(tieTarget.moved, false);
  assert.deepEqual(tieTarget.position, coreD.position);

  // 僅 A 召喚 -> 權重翻倍，往 A 移動一格
  const pullA = chooseCoreTargetPosition({
    position: coreD.position,
    members: [fA, fG],
    summonedIds: [1],
    random: () => 0.5,
  });
  assert.equal(pullA.moved, true);
  assert.deepEqual(pullA.position, { side: -1, height: -3, face: 'cavity' });

  // 尋找扎根點（F 在宮下 -1）絕不往宮頸口 H (height=0) 移動，只往宮中 C/D 移動
  const coreF = makeCore(2, [1], { position: { side: -1, height: -1, face: 'cavity' }, integrity: 0.6 });
  // roll sequence: first roll >= pRoot (0.018) and < pRoot+pDrift -> drift; second roll in seek_root window (0.65..0.85)
  const seq = [0.1, 0.75, 0.1];
  let idx = 0;
  const seekRootDecision = resolveCoreDailyDecision({
    organ: coreF,
    members: [{ ...fA, ratio: 1 }],
    maternalActivity: 1,
    random: () => seq[idx++] ?? 0.5,
  });
  assert.equal(seekRootDecision.intent, 'seek_root');
  assert.equal(seekRootDecision.action, 'drift');
  assert.equal(seekRootDecision.nextPosition.height, -2);
  assert.notEqual(seekRootDecision.nextPosition.height, 0);

  // 受壓游離核不扎根不漂移
  const compressed = makeCore(3, [1], { compressedBy: 9, integrity: 0.9 });
  const compDecision = resolveCoreDailyDecision({
    organ: compressed,
    members: [fA],
    maternalActivity: 1,
    random: () => 0.001,
  });
  assert.equal(compDecision.action, 'stay');
  assert.equal(compDecision.intent, 'compressed_hold');

  // 強制脫離跌破 0.20 立即潰散
  const lowRooted = makeCore(4, [1], { position: { side: 0, height: -2, face: 'anterior' }, integrity: 0.21 });
  const forced = resolveCoreForcedDetach({
    organ: lowRooted,
    actor: makeFetus(2, { row: 2, cell: 'D' }),
    actorForce: 1.0,
    maternalActivity: 1,
    random: () => 0.01,
  });
  assert.equal(forced.ok, true);
  assert.equal(forced.action, 'collapsed');
  assert.equal(forced.collapsed, true);
  assert.equal(forced.nextPosition.face, 'cavity');
  approx(forced.integrityLoss, 0.02);
  approx(forced.integrityAfter, 0.19);

  // 決定性種子重算不重擲
  const runSeeded = () => resolveCoreDailyDecision({
    organ: coreD,
    members: [fA, fG],
    maternalActivity: 1,
    random: createSeededRandom('core-day-42'),
  });
  assert.deepEqual(runSeeded(), runSeeded());
});

// ── 3. 潰散、缺養、六檔修復與傷核去重 ───────────────

test('六檔安胎修復時間精確對照表與快進／逐日／逐時等價', () => {
  const expected = {
    abusive: [12.50, 29.17, 45.83],
    neglect: [7.69, 17.95, 28.21],
    unaware: [5.88, 13.73, 21.57],
    normal: [5.00, 11.67, 18.33],
    attentive: [4.17, 9.72, 15.28],
    devoted: [3.33, 7.78, 12.22],
  };

  for (const [careKey, [t20, t40, t50]] of Object.entries(expected)) {
    const core = makeCore(1, [1], { integrity: 0, position: { side: 0, height: -2, face: 'cavity' } });
    const res = advanceCoreRegeneration({ organ: core, effectiveDays: 60, maternalActivity: 1, careKey });
    const m20 = res.milestones.find((m) => m.threshold === 0.2);
    const m40 = res.milestones.find((m) => m.threshold === 0.4);
    const m50 = res.milestones.find((m) => m.threshold === 0.5);
    assert.ok(m20 && m40 && m50, `${careKey} should hit 0.20, 0.40, 0.50`);
    approx(m20.atEffectiveDays, t20, 0.01, `${careKey} -> 0.20`);
    approx(m40.atEffectiveDays, t40, 0.01, `${careKey} -> 0.40`);
    approx(m50.atEffectiveDays, t50, 0.01, `${careKey} -> 0.50`);
  }

  // 缺值按未察覺
  assert.equal(getCoreCareFactors(undefined).key, 'unaware');
  assert.equal(getCoreCareFactors('unknown').regen, 0.85);

  // 單段 30 日快進 === 30×1 日 === 720×1 小時（含保胎藥）
  const startCore = makeCore(1, [1], { integrity: 0.05 });
  const jump = advanceCoreRegeneration({
    organ: startCore,
    effectiveDays: 30,
    medDays: 30,
    medRepairPerDay: 0.01,
    maternalActivity: 1.1,
    careKey: 'normal',
  });

  let dailyI = startCore.integrity;
  let dailyFace = startCore.position.face;
  for (let d = 0; d < 30; d += 1) {
    const step = advanceCoreRegeneration({
      organ: { ...startCore, integrity: dailyI, position: { side: 0, height: -2, face: dailyFace } },
      effectiveDays: 1,
      medDays: 1,
      medRepairPerDay: 0.01,
      maternalActivity: 1.1,
      careKey: 'normal',
    });
    dailyI = step.integrityAfter;
    dailyFace = step.nextPosition.face;
  }

  let hourlyI = startCore.integrity;
  for (let h = 0; h < 720; h += 1) {
    const step = advanceCoreRegeneration({
      organ: { ...startCore, integrity: hourlyI },
      effectiveDays: 1 / 24,
      medDays: 1 / 24,
      medRepairPerDay: 0.01,
      maternalActivity: 1.1,
      careKey: 'normal',
    });
    hourlyI = step.integrityAfter;
  }
  approx(jump.integrityAfter, dailyI, 1e-9, 'jump vs daily');
  approx(jump.integrityAfter, hourlyI, 1e-9, 'jump vs hourly');

  // 邊界查詢準確性
  const b = getCoreNextRegenBoundary({
    organ: makeCore(1, [1], { integrity: 0.1 }),
    maternalActivity: 1,
    careKey: 'normal',
  });
  assert.equal(b.nextThreshold, SYMBIOTIC_COLLAPSE_THRESHOLD);
  approx(b.effectiveDaysToThreshold, 2.5);
});

test('持續缺養扣血、狀態邊界與鏡頭外傷核去重', () => {
  approx(getCoreStarvationHealthLoss(0.80, 1), 0);
  approx(getCoreStarvationHealthLoss(1.10, 1), 0);
  approx(getCoreStarvationHealthLoss(0.50, 1), 0.45);
  approx(getCoreStarvationHealthLoss(0.30, 1), 1.25);
  approx(getCoreStarvationHealthLoss(0.30, 7), 8.75);
  approx(getCoreStarvationHealthLoss(0, 1), 3.20);

  // 零需求不扣血
  const settled = settleCoreStarvationHealth({
    members: [
      { embryoId: 1, health: 50, ratio: 0.3, demand: 1, days: 1 },
      { embryoId: 2, health: 50, ratio: 0, demand: 0, days: 1 },
    ],
  });
  approx(settled[0].healthAfter, 48.75);
  approx(settled[1].healthAfter, 50);

  // 狀態優先：I = 0 保留核但判潰散；0.20 恢復游離
  const zeroCore = makeCore(1, [1], { integrity: 0, position: { side: 0, height: -2, face: 'anterior' } });
  assert.equal(getCoreState(zeroCore), 'collapsed');
  const recovered = advanceCoreRegeneration({ organ: zeroCore, effectiveDays: 5, maternalActivity: 1, careKey: 'normal' });
  approx(recovered.integrityAfter, 0.20);
  assert.equal(recovered.stateAfter, 'free');
  assert.equal(recovered.nextPosition.face, 'cavity');
  assert.equal(recovered.recoveredFromCollapse, true);

  // 十胎共核遭例行過勞：按核 ID 去重只扣一次、乘安胎傷核倍率並除以 K = 1.30
  const tenCore = makeCore(7, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], { integrity: 0.8 });
  const batch = applyCoreDamageBatch({
    organs: [tenCore],
    affectedEmbryoIds: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
    baseDamage: 0.02,
    isRoutine: true,
    routineEventsEnabled: true,
    careKey: 'abusive',
    eventKind: 'overexertion',
  });
  assert.equal(batch.length, 1);
  // 0.02 * 1.30 / 1.30 = 0.02
  approx(batch[0].damage, 0.02);

  // 毒物／情緒等非物理例行事件不自動傷核；關閉例行事件時為 0
  assert.equal(calculateCoreDamage({ organ: tenCore, baseDamage: 0.05, isRoutine: true, eventKind: 'substance' }).damage, 0);
  assert.equal(calculateCoreDamage({ organ: tenCore, baseDamage: 0.05, isRoutine: true, routineEventsEnabled: false, eventKind: 'overexertion' }).damage, 0);
  // 明確劇情／魔法傷核不乘安胎檔位倍率，仍除以 K 一次
  approx(
    calculateCoreDamage({ organ: tenCore, baseDamage: 0.13, isRoutine: false, careKey: 'abusive', eventKind: 'curse' }).damage,
    0.10,
  );
});

// ── 4. 召喚、反向協助、取養共鳴與六小時額度 ─────────

test('潰散與共鳴驗收：反向協助、0.40 保護線、共核分攤與六小時額度不重開', () => {
  // 分流檢查
  const collapsed = makeCore(1, [1], { integrity: 0.1, position: { side: 0, height: -2, face: 'cavity' } });
  const farFetus = makeFetus(1, { row: 2, cell: 'H' }); // dist(H, D) = 2
  assert.equal(classifyCoreKnockAction({ organ: collapsed, actor: farFetus }).action, 'assist');

  const critFree = makeCore(1, [1], { integrity: 0.3, position: { side: 0, height: -2, face: 'cavity' } });
  assert.equal(classifyCoreKnockAction({ organ: critFree, actor: farFetus }).action, 'summon');
  assert.equal(classifyCoreKnockAction({ organ: critFree, actor: makeFetus(1, { cell: 'D' }) }).action, 'assist');

  const rooted = makeCore(1, [1], { integrity: 0.8, position: { side: 0, height: -2, face: 'anterior' } });
  assert.equal(classifyCoreKnockAction({ organ: rooted, actor: farFetus }).ok, false);
  assert.equal(classifyCoreKnockAction({ organ: rooted, actor: makeFetus(1, { cell: 'D' }) }).action, 'draw_rooted');

  // 反向協助：M = 1, h = 40 -> +0.020、扣 0.50 點；h = 20 -> 僅求援
  const assist40 = resolveCoreAssist({ organ: collapsed, actor: makeFetus(1, { health: 40 }), maternalActivity: 1 });
  assert.equal(assist40.executed, true);
  assert.equal(assist40.pleaOnly, false);
  approx(assist40.integrityGain, 0.020);
  approx(assist40.healthCost, 0.50);

  const assist20 = resolveCoreAssist({ organ: collapsed, actor: makeFetus(1, { health: 20 }), maternalActivity: 1 });
  assert.equal(assist20.pleaOnly, true);
  assert.equal(assist20.integrityGain, 0);
  assert.equal(assist20.healthCost, 0);

  // 取養共鳴：I = 0.41, Q = 1 游離共鳴只扣 0.01、回復 0.3075、母體需求各加 3
  const core41 = makeCore(2, [1], { integrity: 0.41 });
  const draw41 = resolveCoreDrawResonance({
    organ: core41,
    requests: [{ embryoId: 1, health: 50, fetusDemand: 1 }],
  });
  assert.equal(draw41.executed, true);
  approx(draw41.totalLoss, 0.01);
  approx(draw41.integrityAfter, SYMBIOTIC_DRAW_FLOOR);
  approx(draw41.allocations[0].healthGain, 0.3075);
  approx(draw41.allocations[0].maternalNeedCost, 3);

  // I = 0.40 不可強抽
  const draw40 = resolveCoreDrawResonance({
    organ: makeCore(2, [1], { integrity: 0.40 }),
    requests: [{ embryoId: 1, health: 50, fetusDemand: 1 }],
  });
  assert.equal(draw40.executed, false);
  assert.equal(draw40.totalLoss, 0);

  // 十胎共核同窗取養超額按請求比例分攤至 0.05 上限
  const tenCore = makeCore(3, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], { integrity: 0.90 });
  const draw10 = resolveCoreDrawResonance({
    organ: tenCore,
    requests: tenCore.embryoIds.map((id) => ({ embryoId: id, health: 50, fetusDemand: 1 })),
  });
  approx(draw10.totalLoss, 0.05);
  approx(draw10.integrityAfter, 0.85);
  for (const alloc of draw10.allocations) approx(alloc.integrityLoss, 0.005);

  // 六小時額度獨立：協助修復不沖銷取養額度；分裂共用餘額；合流不重開額度
  const win = getCoreQuotaWindow(370); // 06:10 -> window 1
  const events = [
    { windowId: win, organId: 10, memberIds: [1, 2], type: 'draw', amount: 0.03 },
    { windowId: win, organId: 10, memberIds: [1, 2], type: 'assist', amount: 0.04 },
    { windowId: win, type: 'split', fromOrganIds: [10], toOrganIds: [10, 11], memberIds: [1, 2] },
    { windowId: win, organId: 10, memberIds: [1], type: 'draw', amount: 0.015 },
  ];
  const usageSplitChild = getCoreWindowUsage(events, { windowId: win, organId: 11, memberIds: [2] });
  approx(usageSplitChild.drawLossUsed, 0.045);
  approx(usageSplitChild.remaining.drawLoss, 0.005);
  approx(usageSplitChild.remaining.assistGain, 0.01);

  // 合流後不得重開已用額度
  const fuseEvents = [
    { windowId: win, organId: 20, memberIds: [3], type: 'draw', amount: 0.03 },
    { windowId: win, organId: 21, memberIds: [4], type: 'draw', amount: 0.02 },
    { windowId: win, type: 'fuse', fromOrganIds: [20, 21], toOrganIds: [20], memberIds: [3, 4] },
  ];
  const usageFused = getCoreWindowUsage(fuseEvents, { windowId: win, organId: 20, memberIds: [3, 4] });
  approx(usageFused.drawLossUsed, 0.05);
  approx(usageFused.remaining.drawLoss, 0);
  // 下一個六小時窗重新計算
  const usageNextWin = getCoreWindowUsage(fuseEvents, { windowId: win + 1, organId: 20, memberIds: [3, 4] });
  approx(usageNextWin.remaining.drawLoss, 0.05);

  // 主動召喚消耗 1 格額度且不補血
  const summonRes = resolveCoreSummon({
    organ: makeCore(30, [1], { position: { side: 0, height: -2, face: 'cavity' }, integrity: 0.7 }),
    members: [makeFetus(1, { cell: 'H' })],
    summonerIds: [1],
    remainingSummonSteps: 1,
    random: () => 0.1,
  });
  assert.equal(summonRes.executed, true);
  assert.equal(summonRes.stepsUsed, 1);
  assert.equal(summonRes.positionAfter.height, -1); // 往 F 或 G 靠近 H 一格
});

// ── 5. 寄附：末端保護量、守恆、無連鎖與穩定選擇序 ────

test('寄附守恆與末端保護量：胎盤 70%、卵黃 0.20 與成熟度 0.80 隔離、核間 100% 無連鎖', () => {
  const posD = { side: 0, height: -2, face: 'cavity' };

  // 1) 共用胎盤成員 70% 保護線（成員 11 已在 60% 不扣；成員 12 在 120% 負擔扣量且不低於 70%）
  const core1 = {
    id: 1,
    kind: 'amorphous',
    position: posD,
    integrity: 1,
    members: [{ embryoId: 1, demand: 1, supplyAmount: 0.4, supplyShare: 1 }],
  };
  const sharedPlacenta = {
    id: 100,
    kind: 'placenta',
    position: { side: 0, height: -2, face: 'posterior' },
    members: [
      { embryoId: 11, demand: 1, supplyAmount: 0.6 }, // 已低於 70%，不可扣
      { embryoId: 12, demand: 1, supplyAmount: 1.2 }, // 可讓出 0.5；總計 Xs=1.8, Ds=2 -> Xs-0.7Ds=0.4, 0.15Xs=0.27
    ],
  };
  const pRes = resolveCoreParasitism({ cores: [core1], sources: [sharedPlacenta], days: 1 });
  assert.equal(pRes.transfers.length, 1);
  // L = 0.6, P = 1*(0.5+0.3) = 0.8, req = min(0.2*1*0.8, 0.6) = 0.16 <= 0.27
  approx(pRes.transfers[0].allocatedSupply, 0.16);
  const ded11 = pRes.sourceAdjustments[0].memberDeductions.find((m) => m.embryoId === 11);
  const ded12 = pRes.sourceAdjustments[0].memberDeductions.find((m) => m.embryoId === 12);
  approx(ded11.supplyDeducted, 0);
  approx(ded12.supplyDeducted, 0.16);
  assert.ok(1.2 - ded12.supplyDeducted >= 0.7);

  // 2) 多核競爭同一顆共享卵黃（n = 2），驗守恆與 0.20 底線
  const yolkSource = {
    id: 200,
    kind: 'yolk',
    embryoType: '卵生',
    embryoIds: [21, 22],
    position: posD,
    reserve: 0.2002, // 僅剩 0.0002 * 2 = 0.0004 卵黃可供寄附
    shellMaturity: 0.5,
  };
  const core2 = {
    id: 2,
    kind: 'amorphous',
    position: posD,
    integrity: 1,
    members: [{ embryoId: 2, demand: 1, supplyAmount: 0.2, supplyShare: 1 }],
  };
  const core3 = {
    id: 3,
    kind: 'amorphous',
    position: posD,
    integrity: 0.5,
    members: [{ embryoId: 3, demand: 1, supplyAmount: 0.2, supplyShare: 1 }],
  };
  const yRes = resolveCoreParasitism({ cores: [core2, core3], sources: [yolkSource], days: 1 });
  const sumYolkGained = yRes.transfers.reduce((s, t) => s + t.allocatedYolk, 0);
  const sumSupplyGained = yRes.transfers.reduce((s, t) => s + t.allocatedSupply, 0);
  approx(sumYolkGained, 0.0004, 1e-10);
  approx(yRes.sourceAdjustments[0].yolkDeducted, sumYolkGained, 1e-10);
  approx(yRes.sourceAdjustments[0].supplyDeducted, sumSupplyGained, 1e-10);
  approx(yRes.sourceAdjustments[0].reserveAfter, 0.20, 1e-10);
  // core2 完整度 1（P=0.9）與 core3 完整度 0.5（P=0.45）比例 2:1
  approx(yRes.transfers[0].allocatedYolk / yRes.transfers[1].allocatedYolk, 2, 1e-6);

  // 3) 硬殼蛋 M = 0.80 隔離、已孵出卵黃與子宮乳不可寄附
  const hardEgg = { ...yolkSource, id: 201, reserve: 0.8, shellMaturity: 0.8 };
  const milkSource = { id: 202, kind: 'uterineMilk', position: posD, totalSupply: 2, totalDemand: 1 };
  const blockedRes = resolveCoreParasitism({ cores: [core2], sources: [hardEgg, milkSource], days: 1 });
  assert.equal(blockedRes.transfers.length, 0);

  // 4) 核間共鳴不低於 100% 且無連鎖轉送（coreA 缺口 -> coreB 缺口 -> coreC 超額，B 不可轉送給 A）
  const coreA = {
    id: 301,
    kind: 'amorphous',
    position: posD,
    integrity: 1,
    members: [{ embryoId: 31, demand: 1, supplyAmount: 0.5 }],
  };
  const coreB = {
    id: 302,
    kind: 'amorphous',
    position: posD,
    integrity: 1,
    members: [{ embryoId: 32, demand: 1, supplyAmount: 0.9 }],
  };
  const coreC = {
    id: 303,
    kind: 'amorphous',
    position: posD,
    integrity: 1,
    members: [{ embryoId: 33, demand: 1, supplyAmount: 1.15 }], // 僅超額 0.15
  };
  // 若強制 A 指向 B、B 指向 C：B 是受方所以 A 從 B 得 0（不連鎖也不改搶 C）；B 從 C 得 min(0.15, 0.1, 0.2) = 0.1
  const chainRes = resolveCoreParasitism({
    cores: [coreA, coreB, coreC],
    sources: [coreA, coreB, coreC],
    explicitTargets: { 301: 302, 302: 303 },
    days: 1,
  });
  const tA = chainRes.transfers.find((t) => t.coreId === 301);
  const tB = chainRes.transfers.find((t) => t.coreId === 302);
  approx(tA.allocatedSupply, 0);
  approx(tB.allocatedSupply, 0.1);
  // C 扣除 0.1 後剩 1.05 >= 1.00
  const sC = chainRes.sourceAdjustments.find((s) => s.sourceOrganId === 303);
  approx(sC.supplyDeducted, 0.1);
});

test('寄附多來源穩定選擇序（陣列順序無關）與零額度不改搶下一個', () => {
  const posD = { side: 0, height: -2, face: 'cavity' };
  const core = {
    id: 1,
    kind: 'amorphous',
    position: posD,
    integrity: 0.9,
    members: [{ embryoId: 1, demand: 1, supplyAmount: 0.5 }],
  };
  const srcYolk = { id: 10, kind: 'yolk', position: posD, reserve: 0.7, shellMaturity: 0.2 };
  const srcPlacenta = { id: 11, kind: 'placenta', position: posD, totalSupply: 1.2, totalDemand: 1 };
  const srcCore = { id: 12, kind: 'amorphous', position: posD, integrity: 0.9, totalSupply: 1.1, totalDemand: 1 };

  assert.deepEqual(PARASITISM_SOURCE_PRIORITY, ['amorphous', 'placenta', 'yolk']);
  const pick1 = selectParasitismTarget({ core, sources: [srcYolk, srcPlacenta, srcCore], days: 1 });
  const pick2 = selectParasitismTarget({ core, sources: [srcPlacenta, srcYolk, srcCore], days: 1 });
  const pick3 = selectParasitismTarget({ core, sources: [srcCore, srcYolk, srcPlacenta], days: 1 });
  assert.equal(pick1.organId, 12);
  assert.equal(pick2.organId, 12);
  assert.equal(pick3.organId, 12);

  // 明確指定零額度胎盤（65%）時，絕不改搶同格有餘量的卵黃
  const dryPlacenta = { id: 13, kind: 'placenta', position: posD, totalSupply: 0.65, totalDemand: 1 };
  const res = resolveCoreParasitism({
    cores: [core],
    sources: [dryPlacenta, srcYolk],
    explicitTargets: { 1: 13 },
    days: 1,
  });
  assert.equal(res.transfers.length, 1);
  assert.equal(res.transfers[0].sourceOrganId, 13);
  approx(res.transfers[0].allocatedSupply, 0);
});

// ── 6. 合流與分裂 ────────────────────────────────────

test('合流數值守恆（I=0.80, E=1.025, 分子 2.46）與份額 40%/26.67%/33.33%', () => {
  const coreA = makeCore(1, [1, 2], { efficiency: 1.10, integrity: 0.90, position: { side: 0, height: -2, face: 'cavity' } });
  const coreB = makeCore(2, [3], { efficiency: 0.80, integrity: 0.60, position: { side: 0, height: -2, face: 'cavity' } });
  const membersA = [
    makeFetus(1, { supplyShare: 0.6 }),
    makeFetus(2, { supplyShare: 0.4 }),
  ];
  const membersB = [makeFetus(3)];

  // 驗合流機率：0.10 + 0.40*0.75 + 0.20*1 + 0.15 - 0.30*0.30 = 0.66
  approx(getCoreFusionChance({ coreA, coreB, maternalActivity: 1 }), 0.66);

  const fused = resolveCoreFusion({
    coreA,
    coreB,
    membersA,
    membersB,
    maternalActivity: 1,
    storyDay: 10,
    windowId: 2,
    random: () => 0.1,
  });
  assert.equal(fused.fused, true);
  approx(fused.mergedOrgan.integrity, 0.80);
  approx(fused.mergedOrgan.efficiency, 1.025);
  approx(fused.mergedOrgan.efficiency * fused.mergedOrgan.integrity * 3, 2.46);
  assert.deepEqual(fused.removedOrganIds, [2]);

  const s1 = fused.memberUpdates.find((m) => m.embryoId === 1).supplyShare;
  const s2 = fused.memberUpdates.find((m) => m.embryoId === 2).supplyShare;
  const s3 = fused.memberUpdates.find((m) => m.embryoId === 3).supplyShare;
  approx(s1, 0.40);
  approx(s2, 4 / 15);
  approx(s3, 1 / 3);
  approx(s1 + s2 + s3, 1);

  // 同日禁止再次合流或分裂
  const blockedSplit = resolveCoreSplit({
    organ: fused.mergedOrgan,
    members: [makeFetus(1), makeFetus(2), makeFetus(3)],
    triggers: ['story_interference'],
    sameDayEvents: [fused.eventRecord],
    storyDay: 10,
    random: () => 0.01,
  });
  assert.equal(blockedSplit.ok, false);
  assert.equal(blockedSplit.reason, 'daily_or_turn_limit');

  // 換 ID 不重開當日自主移動額度
  const dayEvents = [
    { storyDay: 10, organId: 1, memberIds: [1, 2], type: 'drift' },
    fused.eventRecord,
  ];
  assert.equal(hasCoreDailyDecisionInDay(dayEvents, { storyDay: 10, organId: 1, memberIds: [1, 2, 3] }), true);
  assert.equal(hasCoreDailyDecisionInDay(dayEvents, { storyDay: 11, organId: 1, memberIds: [1, 2, 3] }), false);
});

test('分裂觸發取最高、全部同投影仍非空互斥覆蓋、扎根分裂僅留一核扎根', () => {
  const allSameCell = [
    makeFetus(1, { cell: 'D', ratio: 1.0, supplyShare: 0.5 }),
    makeFetus(2, { cell: 'D', ratio: 0.4, supplyShare: 0.3 }),
    makeFetus(3, { cell: 'D', ratio: 0.6, supplyShare: 0.2 }),
  ];
  const [g1, g2] = partitionCoreMembers(allSameCell, { proposerId: 2 });
  assert.ok(g1.length >= 1 && g2.length >= 1);
  const allIds = [...g1, ...g2].map((m) => m.embryoId).sort((a, b) => a - b);
  assert.deepEqual(allIds, [1, 2, 3]);
  assert.equal(g1.some((m) => m.embryoId === 2), true);

  const rootedCore = makeCore(5, [1, 2, 3], {
    position: { side: 0, height: -2, face: 'anterior' },
    integrity: 0.80,
    efficiency: 1.05,
    compressedBy: 99,
  });
  const odds = getCoreSplitChance({
    organ: rootedCore,
    members: allSameCell,
    triggers: ['supply_imbalance', 'story_interference'],
  });
  assert.equal(odds.topTrigger, 'story_interference');
  approx(odds.baseRate, 0.35);

  const splitRes = resolveCoreSplit({
    organ: rootedCore,
    members: allSameCell,
    triggers: ['supply_imbalance', 'story_interference'],
    proposerId: 2,
    nextOrganId: 6,
    storyDay: 20,
    random: () => 0.01,
  });
  assert.equal(splitRes.split, true);
  assert.equal(splitRes.organs.length, 2);
  const rootedCount = splitRes.organs.filter((o) => o.position.face !== 'cavity').length;
  assert.equal(rootedCount, 1);
  for (const o of splitRes.organs) {
    approx(o.efficiency, 1.05);
    approx(o.integrity, 0.75);
    assert.equal(o.compressedBy, undefined);
  }
});

// ── 7. 分娩訊號守恆、前驅讓路、擠脫與第三產程 ───────

test('四胎不同分組分娩訊號完全守恆；分裂與合流訊號檢核', () => {
  const fetuses4 = [1, 2, 3, 4].map((id) => makeFetus(id));
  const fourSingle = [1, 2, 3, 4].map((id) => makeCore(id, [id]));
  const twoTwin = [makeCore(1, [1, 2]), makeCore(2, [3, 4])];
  const oneQuad = [makeCore(1, [1, 2, 3, 4])];

  approx(calculateAmorphousLaborSignal({ organs: fourSingle, fetuses: fetuses4 }).signal, 2.0);
  approx(calculateAmorphousLaborSignal({ organs: twoTwin, fetuses: fetuses4 }).signal, 2.0);
  approx(calculateAmorphousLaborSignal({ organs: oneQuad, fetuses: fetuses4 }).signal, 2.0);

  // 分裂為兩核後 I = 0.95 -> 總訊號 1.90
  const afterSplit = [
    makeCore(1, [1, 2], { integrity: 0.95 }),
    makeCore(2, [3, 4], { integrity: 0.95 }),
  ];
  approx(calculateAmorphousLaborSignal({ organs: afterSplit, fetuses: fetuses4 }).signal, 1.90);

  // 合流前後訊號守恆：2 胎 (E=1.10, I=0.90) + 1 胎 (E=0.80, I=0.60)
  const f3 = [1, 2, 3].map((id) => makeFetus(id));
  const beforeFuse = [
    makeCore(1, [1, 2], { efficiency: 1.10, integrity: 0.90 }),
    makeCore(2, [3], { efficiency: 0.80, integrity: 0.60 }),
  ];
  const sigBefore = calculateAmorphousLaborSignal({ organs: beforeFuse, fetuses: f3 });
  const fuseRes = resolveCoreFusion({
    coreA: beforeFuse[0],
    coreB: beforeFuse[1],
    maternalActivity: 1,
    forceSuccess: true,
  });
  const sigAfter = calculateAmorphousLaborSignal({ organs: [fuseRes.mergedOrgan], fetuses: f3 });
  approx(sigBefore.numerator, 2.46);
  approx(sigAfter.numerator, 2.46);
  approx(sigBefore.signal, sigAfter.signal);

  // 排除非不定型、待著床、已離場與宿主內胎
  const mixedFetuses = [
    makeFetus(1),
    makeFetus(2, { embryoType: '胎生' }),
    makeFetus(3, { pendingImplantation: true }),
    makeFetus(4, { delivered: true }),
    makeFetus(5, { nestedInEmbryoId: 1 }),
  ];
  const mixedOrgans = [
    makeCore(1, [1, 3, 4, 5]),
    { id: 2, kind: 'placenta', embryoIds: [2], efficiency: 1, integrity: 1 },
  ];
  const sigMixed = calculateAmorphousLaborSignal({ organs: mixedOrgans, fetuses: mixedFetuses });
  assert.equal(sigMixed.totalFetuses, 1);
  approx(sigMixed.signal, 1.0);
});

test('前驅主動讓路、完全前置失敗持續阻塞、不可重擲與部分前置擠脫、第三產程計數', () => {
  const cervixCenter = makeCore(1, [1], { position: { side: 0, height: 0, face: 'posterior' }, integrity: 1 });
  const cervixPartial = makeCore(2, [2], { position: { side: 1, height: 0, face: 'anterior' }, integrity: 1 });
  const cervixFree = makeCore(3, [3], { position: { side: 0, height: 0, face: 'cavity' }, integrity: 1 });

  approx(getProdromalYieldChance({ organ: cervixCenter, maternalActivity: 1 }), 0.90);

  // 成功讓路：退回游離移到 F/G，零損傷
  const yieldOk = resolveProdromalCoreYield({
    organs: [cervixCenter, cervixFree],
    maternalActivity: 1,
    random: () => 0.1,
  });
  assert.equal(yieldOk.decisions[0].rolled, true);
  assert.equal(yieldOk.decisions[0].yielded, true);
  assert.equal(yieldOk.decisions[0].positionAfter.face, 'cavity');
  assert.equal(yieldOk.decisions[0].positionAfter.height, -1);
  assert.equal(yieldOk.decisions[0].stillBlockingH, false);
  assert.equal(yieldOk.decisions[0].integrityLoss, 0);
  // 原本就游離的不判讓路也不阻塞
  assert.equal(yieldOk.decisions[1].rolled, false);
  assert.equal(yieldOk.decisions[1].stillBlockingH, false);

  // 失敗持續阻塞，且傳入 alreadyRolledOrganIds 不得重擲
  const yieldFail = resolveProdromalCoreYield({
    organs: [cervixCenter],
    maternalActivity: 1,
    random: () => 0.95,
  });
  assert.equal(yieldFail.decisions[0].yielded, false);
  assert.equal(yieldFail.decisions[0].stillBlockingH, true);

  const noReroll = resolveProdromalCoreYield({
    organs: [cervixCenter],
    maternalActivity: 1,
    alreadyRolledOrganIds: [1],
    random: () => 0.01,
  });
  assert.equal(noReroll.decisions[0].rolled, false);
  assert.equal(noReroll.decisions[0].stillBlockingH, true);

  // 部分前置先露通過擠脫：單次剝離損傷；完全前置不適用擠脫
  assert.equal(resolveCervixSqueezeOff({ organ: cervixCenter, actorForce: 1, random: () => 0.01 }).eligible, false);
  const squeeze = resolveCervixSqueezeOff({ organ: cervixPartial, actorForce: 1, maternalActivity: 1, random: () => 0.01 });
  assert.equal(squeeze.eligible, true);
  assert.equal(squeeze.squeezedOff, true);
  assert.equal(squeeze.nextPosition.face, 'cavity');
  approx(squeeze.integrityLoss, 0.02);

  // 第三產程實體核數（已移除／合併舊核不殘留，僅算無在宮連結成員之實體核）
  const thirdStage = getAmorphousThirdStageOrgans([
    makeCore(1, []),
    makeCore(2, [1]),
    makeCore(3, [], { state: 'delivered' }),
    { id: 4, kind: 'placenta', embryoIds: [], state: 'active' },
  ]);
  assert.deepEqual(thirdStage.map((o) => o.id), [1]);
});

// ── 8. D 節單段整合流程試算 ──────────────────────────

test('settleSymbioticCoreSpan 串接共同預算、供養、寄附、缺養與修復', () => {
  const budget = allocateNourishment({
    normalLitter: 1,
    days: 1,
    entries: [
      { embryoId: 1, nutrientId: 1, route: 'amorphous' },
      { embryoId: 2, nutrientId: 2, route: 'placenta' },
    ],
  });
  const core = makeCore(1, [1], { integrity: 0.60, position: { side: 0, height: -2, face: 'cavity' } });
  const placentaSource = {
    id: 2,
    kind: 'placenta',
    position: { side: 0, height: -2, face: 'posterior' },
    members: [{ embryoId: 2, demand: 1, supplyAmount: 1.0 }],
  };

  const span = settleSymbioticCoreSpan({
    cores: [core],
    membersByOrgan: new Map([[1, [makeFetus(1, { cell: 'D', health: 50, demand: 1 })]]]),
    shareFactors: budget.shareFactors,
    sources: [placentaSource],
    maternalActivity: 1,
    careKey: 'normal',
    days: 1,
  });

  // f_1 = sqrt(1/2) ≈ 0.7071, conv = 0.60 * 0.95 = 0.57 -> supply ≈ 0.40305
  // 寄附從同格胎盤取走補入，減少缺養扣血，同時核完整度自 0.60 修復 +0.015 至 0.615
  assert.equal(span.parasitism.transfers.length, 1);
  assert.ok(span.parasitism.transfers[0].allocatedSupply > 0);
  approx(span.regenUpdates[0].integrityAfter, 0.615);
  assert.ok(span.healthUpdates[0].healthAfter < 50 && span.healthUpdates[0].healthAfter > 48);
  assert.ok(Number.isFinite(span.nextEffectiveBoundary));
});

// ── 9. 補充邊界與極端案例驗收 ───────────────────────

test('邊界案例：非格心座標、多格巨蛋寄附投影、共核水填分補不過補、扎根受壓與暫停孕速藥修', () => {
  // 非格心著床座標（side 0, height -3 介於 A/B 之間）與邊緣前置（side -2, height 0）
  const betweenAB = { side: 0, height: -3, face: 'cavity' };
  assert.equal(getCorePlaneDistance(makeFetus(1, { cell: 'A' }), betweenAB), 0);
  assert.equal(getCorePlaneDistance(makeFetus(2, { cell: 'B' }), betweenAB), 0);
  assert.equal(getCorePlaneDistance(makeFetus(3, { cell: 'D' }), betweenAB), 1);

  const marginalLeft = makeCore(50, [1], { position: { side: -2, height: 0, face: 'posterior' }, integrity: 0.8 });
  const yieldLeft = resolveProdromalCoreYield({ organs: [marginalLeft], maternalActivity: 1, random: () => 0.01 });
  assert.equal(yieldLeft.decisions[0].yielded, true);
  assert.deepEqual(yieldLeft.decisions[0].positionAfter, { side: -1, height: -1, face: 'cavity' });
  const squeezeMarginal = resolveCervixSqueezeOff({ organ: marginalLeft, actorForce: 1, maternalActivity: 1, random: () => 0.01 });
  assert.equal(squeezeMarginal.eligible, true);
  assert.equal(squeezeMarginal.squeezedOff, true);

  // 多格剛性巨蛋（占 A、B）與 B 格核同投影可寄附；F 格核不可寄附
  const multiCellEgg = {
    id: 500,
    kind: 'yolk',
    embryoType: '卵生',
    embryoIds: [10, 11],
    cells: ['A', 'B'],
    reserve: 0.7,
    shellMaturity: 0.3,
  };
  const coreAtB = { id: 51, kind: 'amorphous', position: { side: 1, height: -3, face: 'cavity' }, integrity: 1, members: [{ embryoId: 1, demand: 1, supplyAmount: 0.2 }] };
  const coreAtF = { id: 52, kind: 'amorphous', position: { side: -1, height: -1, face: 'cavity' }, integrity: 1, members: [{ embryoId: 2, demand: 1, supplyAmount: 0.2 }] };
  const multiEggRes = resolveCoreParasitism({ cores: [coreAtB, coreAtF], sources: [multiCellEgg], days: 1 });
  assert.equal(multiEggRes.transfers.length, 1);
  assert.equal(multiEggRes.transfers[0].coreId, 51);
  assert.ok(multiEggRes.transfers[0].allocatedSupply > 0);

  // 共核寄附受方水填分補：不得讓任一成員過補超過需求
  const sharedRecip = {
    id: 53,
    kind: 'amorphous',
    position: { side: 0, height: -2, face: 'cavity' },
    integrity: 1,
    members: [
      { embryoId: 1, demand: 1, supplyAmount: 0.9, supplyShare: 0.6 }, // 缺口僅 0.10
      { embryoId: 2, demand: 1, supplyAmount: 0.3, supplyShare: 0.4 }, // 缺口 0.70
    ],
  };
  const richPlacenta = {
    id: 501,
    kind: 'placenta',
    position: { side: 0, height: -2, face: 'posterior' },
    members: [{ embryoId: 9, demand: 1, supplyAmount: 2.0 }], // 15% = 0.30
  };
  const wfRes = resolveCoreParasitism({ cores: [sharedRecip], sources: [richPlacenta], days: 1 });
  const g1 = wfRes.coreAdjustments[0].memberGains.find((m) => m.embryoId === 1).supplyGain;
  const g2 = wfRes.coreAdjustments[0].memberGains.find((m) => m.embryoId === 2).supplyGain;
  // L = 0.8/2 = 0.4, P = 0.7, req = min(0.2*2*0.7, 0.8) = 0.28 <= 0.30
  // 0.28 * 0.6 = 0.168 會超過成員 1 缺口 0.10 -> 成員 1 封頂 0.10，餘額 0.18 全歸成員 2
  approx(g1, 0.10);
  approx(g2, 0.18);
  approx(g1 + g2, wfRes.sourceAdjustments[0].supplyDeducted);

  // 反向協助：健康 20.2 時成本上限 0.20；滿值／限額截斷按比例付費；跨 0.20 解除潰散
  const lowHAssist = resolveCoreAssist({
    organ: makeCore(60, [1], { integrity: 0.19 }),
    actor: makeFetus(1, { health: 20.2 }),
    maternalActivity: 1,
  });
  approx(lowHAssist.healthCost, 0.20);
  approx(lowHAssist.healthAfter, 20.0);

  const cappedAssist = resolveCoreAssist({
    organ: makeCore(61, [1], { integrity: 0.99 }),
    actor: makeFetus(1, { health: 40 }), // requestedGain = 0.020, room = 0.010 -> payRatio = 0.5
    maternalActivity: 1,
  });
  approx(cappedAssist.integrityGain, 0.010);
  approx(cappedAssist.healthCost, 0.25);

  const uncollapseAssist = resolveCoreAssist({
    organ: makeCore(62, [1], { integrity: 0.19 }),
    actor: makeFetus(1, { health: 40 }),
    maternalActivity: 1,
  });
  assert.equal(uncollapseAssist.recoveredFromCollapse, true);
  approx(uncollapseAssist.integrityAfter, 0.21);

  // 扎根刺激受健康空間 100 截斷按同比例縮放核損耗與母體需求
  const rootedDraw = resolveCoreDrawResonance({
    organ: makeCore(63, [1], { integrity: 0.80, position: { side: 0, height: -2, face: 'anterior' } }),
    requests: [{ embryoId: 1, health: 99.2, fetusDemand: 1 }], // reqHealth = 1.60, room = 0.80 -> scale = 0.5
  });
  approx(rootedDraw.allocations[0].healthGain, 0.80);
  approx(rootedDraw.allocations[0].healthAfter, 100);
  approx(rootedDraw.totalLoss, 0.0075);
  approx(rootedDraw.allocations[0].maternalNeedCost, 4);

  // 扎根且受壓修復（1.25 × 0.60 = 0.75）；孕速為 0 時保胎藥仍照藥效日修復且不乘安胎倍率
  const rcRegen = advanceCoreRegeneration({
    organ: makeCore(64, [1], { integrity: 0.60, position: { side: 0, height: -2, face: 'anterior' }, compressedBy: 99 }),
    effectiveDays: 1,
    maternalActivity: 1,
    careKey: 'normal',
  });
  approx(rcRegen.naturalGain, 0.015 * 0.75);

  const pausedMed = advanceCoreRegeneration({
    organ: makeCore(65, [1], { integrity: 0.50 }),
    effectiveDays: 0,
    medDays: 2,
    medRepairPerDay: 0.03,
    maternalActivity: 1,
    careKey: 'abusive', // 保胎藥絕不乘 0.40
  });
  approx(pausedMed.naturalGain, 0);
  approx(pausedMed.medGain, 0.06);
  approx(pausedMed.integrityAfter, 0.56);

  // 合流份額下限保護（4 胎 + 1 胎 -> 5 胎下限 0.10，總和恆 1）與相鄰合流無同格 +0.15 加成
  const quad = makeCore(70, [1, 2, 3, 4], { integrity: 0.8, position: { side: -1, height: -3, face: 'cavity' } });
  const single = makeCore(71, [5], { integrity: 0.8, position: { side: 0, height: -2, face: 'cavity' } }); // A 與 D 相鄰（距離 1）
  approx(getCoreFusionChance({ coreA: quad, coreB: single, maternalActivity: 1 }), 0.1 + 0.4 * 0.8 + 0.2 * 1);
  const fuse5 = resolveCoreFusion({
    coreA: quad,
    coreB: single,
    membersA: [
      makeFetus(1, { supplyShare: 0.7 }),
      makeFetus(2, { supplyShare: 0.1 }),
      makeFetus(3, { supplyShare: 0.1 }),
      makeFetus(4, { supplyShare: 0.1 }),
    ],
    membersB: [makeFetus(5)],
    forceSuccess: true,
  });
  assert.equal(fuse5.fused, true);
  for (const upd of fuse5.memberUpdates) assert.ok(upd.supplyShare >= 0.1 - 1e-9);
  approx(fuse5.memberUpdates.reduce((s, u) => s + u.supplyShare, 0), 1);

  // 合流後隔日再分裂（無提出者取最遠對）：不重號、不遺漏成員
  const nextDaySplit = resolveCoreSplit({
    organ: fuse5.mergedOrgan,
    members: [
      makeFetus(1, { cell: 'A', supplyShare: 0.5 }),
      makeFetus(2, { cell: 'A', supplyShare: 0.1 }),
      makeFetus(3, { cell: 'D', supplyShare: 0.1 }),
      makeFetus(4, { cell: 'G', supplyShare: 0.1 }),
      makeFetus(5, { cell: 'H', supplyShare: 0.2 }),
    ],
    triggers: ['strong_shove'],
    sameDayEvents: [fuse5.eventRecord],
    storyDay: 1,
    nextOrganId: 72,
    forceSuccess: true,
  });
  assert.equal(nextDaySplit.split, true);
  const splitIds = nextDaySplit.organs.flatMap((o) => o.embryoIds).sort((a, b) => a - b);
  assert.deepEqual(splitIds, [1, 2, 3, 4, 5]);
  assert.equal(new Set(splitIds).size, 5);
});
