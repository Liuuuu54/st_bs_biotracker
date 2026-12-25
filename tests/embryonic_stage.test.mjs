// 1.6.6 胚前期：孕早期前切出 0～5 周，着床一律落在这里；与异期复孕、滞育、储精囊、流产、毒物、性别、生长曲线的接缝。
import assert from 'node:assert/strict';
import test, { afterEach } from 'node:test';

import * as state from '../scripts/state.js';
import { applyToolCall, isSpermStoreOpen, setRoutineFetalEventsEnabled } from '../scripts/tools.js';
import { projectNarrativeState } from '../scripts/prompts/rules.js';
import { normalizeReproductiveSettings } from '../scripts/reproductive.js';
import { getWakeAction } from '../scripts/diapause.js';
import { getFetalEventPhase, isAllOrNoneFetalEvent, getAllOrNoneLossChance } from '../scripts/fetal_health.js';
import { getFetalGrowth } from '../scripts/fetal_growth.js';
import { enablePooledConception } from '../scripts/pooled_reproduction.js';
import {
  EMBRYONIC_STAGE_LAST_DAY, FIRST_TRIMESTER_END_DAYS, MENSTRUAL_STAGES, PREGNANCY_STAGES, PREGNANCY_STAGE_DAYS, TERM_START_DAYS,
  isFirstTrimesterStage,
} from '../scripts/stage_config.js';

const REAL_RANDOM = Math.random;
afterEach(() => { Math.random = REAL_RANDOM; });
setRoutineFetalEventsEnabled(false);

const fetus = (embryoId, over = {}) => ({
  embryoId, fathers: '甲', race: '人类', gender: '女', embryoType: '胎生', weight: 1, tendencyAngle: 0, affinity: 0,
  health: 50, ...over,
});

function setup({ stage = '胚前期', days = 25, fetuses = [fetus(1)], base = {}, immune = { metabolism: true } } = {}) {
  const chatState = state.createEmptyChatState();
  chatState.reproductiveSettings = normalizeReproductiveSettings({});
  chatState.characters.A = {
    name: 'A', initialized: true,
    profile: {
      base: {
        stage, days: 0, isHere: true, age: 24, race: '人类', vitality: 100, libido: 20, uterinePressure: 0, psyStress: 0,
        vitalityLevel: 4, psyStressLevel: 4, eggs: 0, sperms: [], fertilizationDays: 0, latestSexDays: -1, ...base,
      },
      bio: { birthDifficulty: 1, breedTolerance: 1, impregnationDifficulty: 1 },
      pregnant: { pregnantDays: days, effectivePregnantDays: days, fetusesCount: fetuses.length, fetalEnergyDrain: 0, nutritionBurst: {}, fetuses },
      experience: {}, immune, metabolism: {}, cooldown: {}, skills: [], talents: [], children: [], notify: {},
    },
  };
  return chatState;
}
const P = (chatState) => chatState.characters.A.profile;
const F = (chatState) => P(chatState).pregnant.fetuses;
const toxin = (chatState, change) => applyToolCall(chatState, {
  name: 'bsFetalEvent', arguments: { female: 'A', time: '今天', content: '误喝了药酒', kind: 'substance', change },
});

test('阶段表：胚前期 35 天在最前面，头三个月仍是 98 天，足月起点不变', () => {
  assert.equal(PREGNANCY_STAGES[0], '胚前期');
  assert.equal(PREGNANCY_STAGE_DAYS.胚前期, 35);
  assert.equal(PREGNANCY_STAGE_DAYS.孕早期, 63);
  assert.equal(FIRST_TRIMESTER_END_DAYS, 98);
  assert.equal(EMBRYONIC_STAGE_LAST_DAY, 34);
  assert.equal(TERM_START_DAYS, 259);
  assert.ok(isFirstTrimesterStage('胚前期') && isFirstTrimesterStage('孕早期') && !isFirstTrimesterStage('孕中期'));
  assert.equal(state.derivePregnancyStageState(34.5).stage, '胚前期');
  assert.equal(state.derivePregnancyStageState(36).stage, '孕早期');
});

test('旧存档的孕早期第 20 天读进来按孕日重算成胚前期，过了 35 天才进孕早期', () => {
  const chatState = setup({ stage: '孕早期', days: 20 });
  applyToolCall(chatState, { name: 'bsPassedTime', arguments: { hour: 1 } });
  assert.equal(P(chatState).base.stage, '胚前期');
  applyToolCall(chatState, { name: 'bsPassedTime', arguments: { day: 16 } });
  assert.equal(P(chatState).base.stage, '孕早期');
});

test('著床落点超过 34 天的（注册时记下旧週期的角色）平滑落在胚前期末尾', () => {
  const chatState = setup({ stage: '排卵期', days: 0, fetuses: [], base: { race: '原兽族' } });
  // 1.6.5 以前的原兽族：週期 28 天、孕速 5，曲线落点约 55 天
  Object.assign(P(chatState).bio, { menstrualLengthRatio: 1, gestationSpeciesSpeed: 5 });
  P(chatState).pregnant = { pregnantDays: 0, effectivePregnantDays: 0, fetusesCount: 1, fetalEnergyDrain: 0, nutritionBurst: {},
    fetuses: [fetus(1, { race: '原兽族', pendingImplantation: true, health: undefined })] };
  P(chatState).base.fertilizationDays = 5.99;
  // 着床骰子由混合池的 seed 决定，不吃 Math.random；固定种子避免 ~5% 偶发着床失败
  enablePooledConception(P(chatState).base, 0, { seed: 'embryonic-clamp' });
  applyToolCall(chatState, { name: 'bsPassedTime', arguments: { minute: 30 } });
  assert.equal(P(chatState).base.stage, '胚前期');
  assert.ok(P(chatState).pregnant.effectivePregnantDays <= 34 + 10 * (30 / 1440) + 1e-6, `${P(chatState).pregnant.effectivePregnantDays}`);
  assert.ok(P(chatState).pregnant.effectivePregnantDays >= 33);
});

test('胚前期没有症状、不胎动；孕早期才开始', () => {
  const quiet = setup({ days: 20 });
  for (let i = 0; i < 10; i += 1) applyToolCall(quiet, { name: 'bsPassedTime', arguments: { hour: 24 } });
  assert.equal(P(quiet).base.stage, '胚前期');
  const blockage = P(quiet).metabolism?.blockage || P(quiet).base?.blockage;
  assert.ok(!blockage || Object.keys(blockage).length === 0, JSON.stringify(blockage));
  assert.equal(F(quiet)[0].tendencyAngle, 0, '胚前期不转胎位');
});

test('异期复孕、储精囊、沉睡胚胎醒来都把胚前期当成窗口内', () => {
  const chatState = setup({ days: 25 });
  assert.equal(isSpermStoreOpen(P(chatState)), true);
  const opts = { menstrualStages: MENSTRUAL_STAGES, withinSuperfetationWindow: true };
  assert.equal(getWakeAction('胚前期', opts), 'superfetation');
  assert.equal(getWakeAction('胚前期', { menstrualStages: MENSTRUAL_STAGES }), 'lost');
});

test('胚前期见底：多胎吸收那一胎，单胎流产直接进月经期（不进产后恢复），不会卡住不结算', () => {
  const twins = setup({ fetuses: [fetus(1, { health: 0, healthCollapsed: true }), fetus(2)] });
  Math.random = () => 0.99;
  applyToolCall(twins, { name: 'bsPassedTime', arguments: { hour: 1 } });
  assert.equal(F(twins).length, 1);
  assert.equal(F(twins)[0].embryoId, 2);

  const single = setup({ fetuses: [fetus(1, { health: 0, healthCollapsed: true })] });
  applyToolCall(single, { name: 'bsPassedTime', arguments: { hour: 1 } });
  assert.equal(P(single).base.stage, '月经期');
  assert.equal(P(single).experience.miscarriageExperience, 1);
  assert.equal(P(single).pregnant.fetuses.length, 0);
});

test('毒物在胚前期全有或全无：逐胎擲，判死的停止发育，活下来的不扣健康', () => {
  assert.equal(getFetalEventPhase('胚前期'), 'embryonic');
  assert.ok(isAllOrNoneFetalEvent('substance', '胚前期'));
  assert.ok(!isAllOrNoneFetalEvent('overexertion', '胚前期'), '外伤类照一般扣健康');
  assert.ok(!isAllOrNoneFetalEvent('substance', '孕早期'));
  assert.equal(getAllOrNoneLossChance('slight_decrease'), 0.1);
  assert.equal(getAllOrNoneLossChance('significant_decrease'), 0.35);
  assert.equal(getAllOrNoneLossChance('severe_decrease'), 0.7);
  assert.equal(getAllOrNoneLossChance('severe_decrease', 2), 0.95, '最多 95%');

  const spared = setup({ fetuses: [fetus(1), fetus(2)] });
  Math.random = () => 0.99;
  const kept = toxin(spared, 'severe_decrease');
  assert.equal(kept.applied, true, kept.message);
  assert.deepEqual(F(spared).map((item) => item.health), [50, 50]);
  assert.match(kept.message, /0 胎停止发育，2 胎未受影响/);
  assert.match(P(spared).notify.secondly, /挺过了/);

  const absorbed = setup({ fetuses: [fetus(1), fetus(2)] });
  // 只让第一胎的那一擲判死（其他机制也会用乱数，按呼叫处分辨）
  let roll = 0;
  Math.random = () => (new Error().stack.includes('applyFetalEvent') && roll++ === 0 ? 0 : 0.99);
  toxin(absorbed, 'slight_decrease');
  assert.equal(F(absorbed).length, 1, '一胎没了，另一胎还在就吸收');

  const lost = setup();
  Math.random = () => 0;
  toxin(lost, 'slight_decrease');
  assert.equal(P(lost).base.stage, '月经期');
  assert.equal(P(lost).base.days, 0);
  assert.equal(P(lost).experience.miscarriageExperience, 1);

  const immune = setup({ immune: { metabolism: true, miscarriage: true } });
  Math.random = () => 0;
  toxin(immune, 'severe_decrease');
  assert.equal(P(immune).base.stage, '胚前期');
  assert.equal(F(immune).length, 1, '流产免疫挡得住');
});

test('旁白在胚前期拿不到胎儿性别，进孕早期才给', () => {
  const early = projectNarrativeState({ A: { name: 'A', profile: P(setup({ days: 25 })) } });
  assert.equal('gender' in early.A.profile.pregnant.fetuses[0], false);
  const later = setup({ stage: '孕早期', days: 50 });
  const projected = projectNarrativeState({ A: { name: 'A', profile: P(later) } });
  assert.equal(projected.A.profile.pregnant.fetuses[0].gender, '女');
});

test('生长曲线：胚前期胎量为 0，孕早期平滑长上来，14 周起与原曲线相同、足月为 1', () => {
  for (const shape of ['human', 'early', 'even', 'late', 'peak', 'valley']) {
    assert.equal(getFetalGrowth(34, shape), 0, shape);
    assert.ok(getFetalGrowth(60, shape) > 0, shape);
    assert.ok(Math.abs(getFetalGrowth(280, shape) - 1) < 1e-9, shape);
    let previous = 0;
    for (let day = 0; day <= 280; day += 1) {
      const value = getFetalGrowth(day, shape);
      assert.ok(value >= previous - 1e-12, `${shape} ${day} 天不该变小`);
      previous = value;
    }
  }
});

test('成长速度（母体负担）在孕早期不补长：不会比 1.6.5 的最高值更重，14 周起与原速度相同', async () => {
  const { getFetalGrowthRate } = await import('../scripts/fetal_growth.js');
  const oldPeak = { human: 1.87, early: 1.67, even: 1.0, late: 2.6, peak: 1.94, valley: 2.0 };
  for (const [shape, peak] of Object.entries(oldPeak)) {
    assert.equal(getFetalGrowthRate(30, shape), 0, `${shape} 胚前期不吃母体`);
    for (let day = 35; day <= 98; day += 1) assert.ok(getFetalGrowthRate(day, shape) <= peak + 0.01, `${shape} ${day} 天`);
    assert.ok(getFetalGrowthRate(99, shape) > 0, shape);
  }
});

test('孕期身体与孕肚：胚前期不变，孕早期平滑接上，14 周起与原本相同；胚前期流产没有产后回落', async () => {
  const { getBodyProgress, getEarlyBodyRamp } = await import('../scripts/maternal_body.js');
  const { calculatePregnantBellySize, getPregnancyBodyIncrements } = await import('../scripts/tools.js');
  assert.equal(getBodyProgress(34), 0);
  assert.equal(getEarlyBodyRamp(35), 0);
  assert.ok(getBodyProgress(60) > 0 && getBodyProgress(60) < 60 / 280);
  assert.equal(getBodyProgress(98), 98 / 280);
  assert.equal(getBodyProgress(200), 200 / 280);
  let previous = 0;
  for (let day = 0; day <= 280; day += 1) {
    assert.ok(getBodyProgress(day) >= previous - 1e-12, `${day} 天不该变小`);
    previous = getBodyProgress(day);
  }

  const embryonic = setup({ days: 30, base: { bustGain: 3 } });
  assert.equal(calculatePregnantBellySize(P(embryonic)), 0);
  assert.deepEqual(getPregnancyBodyIncrements(P(embryonic)), { build: 0, bust: 0, hip: 0 });
  assert.ok(calculatePregnantBellySize(P(setup({ stage: '孕早期', days: 70 }))) > 0);

  const lost = setup({ days: 30, base: { bustGain: 3 } });
  Math.random = () => 0;
  toxin(lost, 'severe_decrease');
  assert.equal(P(lost).base.stage, '月经期');
  assert.equal(P(lost).pregnant.postpartumBody, undefined);
});

test('胚前期堕胎（bsAbortion、堕胎药全流掉）直接进月经期，记堕胎经验；堕胎药没流掉的胎不扣健康', async () => {
  const aborted = setup({ days: 20 });
  const result = applyToolCall(aborted, { name: 'bsAbortion', arguments: { female: 'A', purpose: 'termination' } });
  assert.equal(result.applied, true, result.message);
  assert.equal(P(aborted).base.stage, '月经期');
  assert.equal(P(aborted).experience.abortionExperience, 1);
  assert.equal(P(aborted).base.postpartumMilkScale, undefined, '没进产后恢复，不涨奶');

  const { setDrugCatalogProvider } = await import('../scripts/repro_effects.js');
  setDrugCatalogProvider(() => [{ name: '落胎丸', effects: [{ effect: 'abortifacient', strength: 'strong' }] }]);
  try {
    const pill = setup({ days: 20 });
    Math.random = () => 0;
    assert.equal(applyToolCall(pill, { name: 'bsReproductiveIntervention', arguments: { female: 'A', drug: '落胎丸' } }).applied, true);
    assert.equal(P(pill).base.stage, '月经期');

    const missed = setup({ days: 20, fetuses: [fetus(1), fetus(2)] });
    Math.random = () => 0.99;
    applyToolCall(missed, { name: 'bsReproductiveIntervention', arguments: { female: 'A', drug: '落胎丸' } });
    assert.equal(P(missed).base.stage, '胚前期');
    assert.deepEqual(F(missed).map((item) => item.health), [50, 50], '全有或全无：没流掉的不受伤');
    assert.match(P(missed).notify.secondly, /没受影响/);

    const later = setup({ stage: '孕早期', days: 50 });
    applyToolCall(later, { name: 'bsReproductiveIntervention', arguments: { female: 'A', drug: '落胎丸' } });
    assert.ok(F(later)[0].health < 50, '孕早期起照旧扣健康');
  } finally { setDrugCatalogProvider(null); }
});

test('孕早期以后流产：产后泌乳照怀到哪里算，分娩照足量', () => {
  const early = setup({ stage: '孕早期', days: 70 });
  applyToolCall(early, { name: 'bsAbortion', arguments: { female: 'A', purpose: 'miscarriage' } });
  assert.equal(P(early).base.stage, '产后恢复');
  assert.equal(P(early).base.postpartumMilkScale, 0.25);
  assert.equal(P(early).base.postpartumCount, 1);
});
