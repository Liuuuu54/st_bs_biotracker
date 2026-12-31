// 1.3.0 胎儿健康：量表、bsFetalEvent、事件堆与送出窗口、见底中断、孩子摘要、v13 迁移、认知纪录上限。
import assert from 'node:assert/strict';
import test, { afterEach } from 'node:test';

import * as state from '../scripts/state.js';
import { idealPlacentas } from './ideal_placentas.mjs';
import { applyToolCall, setRoutineFetalEventsEnabled, TOOL_DEFINITIONS } from '../scripts/tools.js';
import { buildMainFlowPrompt, buildTrackerPayload } from '../scripts/tracker.js';
import { describePregnancyBurden } from '../scripts/maternal_body.js';
import { getNormalLitterSize, getRacePhysiologyProfile } from '../scripts/race_config.js';
import { projectNarrativeState } from '../scripts/prompts/rules.js';
import { normalizeReproductiveSettings } from '../scripts/reproductive.js';
import { CARD_REPRODUCTIVE_FIELDS } from '../scripts/card_settings.js';
import {
  buildCognitionWindow, buildFetalEventWindow, buildPrenatalSummary, compactFetalEvents, getFetalHealthTier, normalizeRecordLimits,
} from '../scripts/fetal_health.js';

const REAL_RANDOM = Math.random;
afterEach(() => { Math.random = REAL_RANDOM; });

// 这里量的是周回归等机制本身：关掉镜头外胎儿事件（1.6.2，另有 routine_fetal_events.test.mjs）
setRoutineFetalEventsEnabled(false);

const fetus = (embryoId, over = {}) => ({
  embryoId, fathers: '甲', race: '人类', gender: '女', embryoType: '胎生', weight: 1, tendencyAngle: 0, affinity: 0,
  health: 50, ...over,
});

function setup({ stage = '孕中期', days = 120, fetuses = [fetus(1)], base = {}, immune = { metabolism: true }, settings = {}, minutesPassed = 0 } = {}) {
  const chatState = state.createEmptyChatState();
  chatState.minutesPassed = minutesPassed;
  chatState.reproductiveSettings = normalizeReproductiveSettings(settings);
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
  idealPlacentas(chatState.characters.A.profile.pregnant);
  return chatState;
}
const P = (chatState) => chatState.characters.A.profile;
const F = (chatState) => P(chatState).pregnant.fetuses;
const event = (chatState, args, sourceId = '') => applyToolCall(chatState, {
  name: 'bsFetalEvent', sourceId, arguments: { female: 'A', time: '王历三年霜月七日', content: '一句白描', ...args },
});
const nextDay = (chatState) => { chatState.minutesPassed += 1440; };
const round4 = (value) => Math.round(value * 1e4) / 1e4;
const near = (actual, expected, label = '') => assert.ok(Math.abs(actual - expected) < 1e-6, `${label} ${actual} ≠ ${expected}`);

// ── 事件效果 ─────────────────────────────────────────

test('伤害作用于全部已着床胎儿，未着床的不受影响；毒物在孕早期 ×1.5', () => {
  const chatState = setup({ stage: '孕早期', days: 40, fetuses: [fetus(1), fetus(2), fetus(3, { pendingImplantation: true, health: undefined })] });
  const result = event(chatState, { kind: 'substance', change: 'significant_decrease' });
  assert.equal(result.applied, true, result.message);
  assert.deepEqual(F(chatState).map((item) => item.health), [38, 38, undefined]);
  assert.match(P(chatState).notify.secondly, /腹中胎儿受到有害物质影响（明显）/);
});

test('fetusIndex 只动那一胎；每胎上限一律 100；increase/decrease 不改伤害与照料的方向', () => {
  const chatState = setup({ fetuses: [fetus(1), fetus(2, { health: 60 })] });
  event(chatState, { kind: 'illness', change: 'slight_increase', fetusIndex: 1 });
  assert.equal(F(chatState)[0].health, 50);
  near(F(chatState)[1].health, 60 - 3, '轻微 −3');
  event(chatState, { kind: 'rest', change: 'significant_decrease', fetusIndex: 0 });
  assert.equal(F(chatState)[0].health, 58, '照料一律加');
});

test('外伤：孕晚期 ×1.3，另加宫压（整个子宫一次）', () => {
  const chatState = setup({ stage: '孕晚期', days: 220, fetuses: [fetus(1), fetus(2)] });
  event(chatState, { kind: 'trauma', change: 'severe_decrease' });
  near(F(chatState)[0].health, 50 - 18 * 1.3);
  assert.equal(P(chatState).base.uterinePressure, 15);
  assert.match(P(chatState).notify.secondly, /宫压随之升高/);
  assert.equal(P(chatState).pregnant.fetalEvents[0].pressure, 15);
});

test('外力拆三层：高耐受母体先吸收，胎儿、宫压、胎盘都打折（承受系数最低 0.2）', () => {
  const human = setup({ stage: '孕晚期', days: 220 });
  event(human, { kind: 'trauma', change: 'significant_decrease' });
  near(F(human)[0].health, 50 - 8 * 1.3, '耐受 1 不打折');
  assert.equal(P(human).base.uterinePressure, 8);
  near(P(human).pregnant.nutrients[0].integrity, round4(1 - 0.04 * 1.3), '外伤中等扣 0.04 × 孕晚期 1.3');
  assert.deepEqual(P(human).pregnant.fetalEvents[0].organs, { 1: -0.052 });
  assert.match(P(human).notify.secondly, /供养器官受损/);

  const dragon = setup({ stage: '孕晚期', days: 220 });
  P(dragon).bio.breedTolerance = 2;
  event(dragon, { kind: 'trauma', change: 'significant_decrease' });
  near(F(dragon)[0].health, 50 - 8 * 1.3 * 0.5, '耐受 2 剩一半');
  assert.equal(P(dragon).base.uterinePressure, 4);
  near(P(dragon).pregnant.nutrients[0].integrity, 0.974);

  const titan = setup({ stage: '孕晚期', days: 220 });
  P(titan).bio.breedTolerance = 20;
  event(titan, { kind: 'overexertion', change: 'severe_decrease' });
  near(F(titan)[0].health, round4(50 - 18 * 1.3 * 0.2), '再高也剩两成');
  near(P(titan).pregnant.nutrients[0].integrity, 0.984, '过劳减半：0.06 × 1.3 × 0.2，器官取三位');
});

test('外力伤器官：共用胎盘只扣一次，孕中孕内胎算宿主的；毒物不伤器官；同天同类不重扣', () => {
  const chatState = setup({ fetuses: [fetus(1), fetus(2), fetus(3, { nestedInEmbryoId: 1 })] });
  P(chatState).pregnant.nutrients = [
    { id: 1, kind: 'placenta', embryoIds: [1, 2], state: 'active', integrity: 1, efficiency: 1, position: { side: 0, height: -3, face: 'posterior' } },
  ];
  event(chatState, { kind: 'trauma', change: 'severe_decrease' });
  near(P(chatState).pregnant.nutrients[0].integrity, 0.88, '共用一块只扣 0.12');
  event(chatState, { kind: 'trauma', change: 'severe_decrease' });
  near(P(chatState).pregnant.nutrients[0].integrity, 0.88, '同一天同类不再扣');
  event(chatState, { kind: 'illness', change: 'severe_decrease' });
  near(P(chatState).pregnant.nutrients[0].integrity, 0.88, '生病不伤器官');
  assert.equal(P(chatState).pregnant.fetalEvents.at(-1).organs, undefined);
});

test('照料不超过 100；孕中孕被包着的那一胎伤害减半', () => {
  const chatState = setup({ fetuses: [fetus(1, { health: 98 }), fetus(2, { nestedInEmbryoId: 1 })] });
  event(chatState, { kind: 'medicine', change: 'significant_increase', fetusIndex: 0 });
  assert.equal(F(chatState)[0].health, 100);
  nextDay(chatState);
  event(chatState, { kind: 'curse', change: 'significant_decrease' });
  near(F(chatState)[1].health, 50 - 8 * 0.5);
});

// ── 防刷 ─────────────────────────────────────────

test('同一天同一 kind 只结算一次，第二次只留纪录；隔天照常', () => {
  const chatState = setup();
  event(chatState, { kind: 'substance', change: 'slight_decrease' });
  const again = event(chatState, { kind: 'substance', change: 'severe_decrease' });
  assert.equal(again.applied, true);
  assert.match(again.message, /already counted today/);
  assert.equal(F(chatState)[0].health, 47);
  assert.equal(P(chatState).pregnant.fetalEvents[1].counted, false);
  event(chatState, { kind: 'illness', change: 'slight_decrease' });
  assert.equal(F(chatState)[0].health, 44, '不同 kind 照算');
  nextDay(chatState);
  event(chatState, { kind: 'substance', change: 'slight_decrease' });
  assert.equal(F(chatState)[0].health, 41, '伤害不递减');
});

test('照料 7 天内重复递减 1/(1+n)，每天最多 +10', () => {
  const chatState = setup();
  event(chatState, { kind: 'rest', change: 'significant_increase' });
  nextDay(chatState);
  event(chatState, { kind: 'rest', change: 'significant_increase' });
  near(F(chatState)[0].health, 50 + 8 + 4);
  event(chatState, { kind: 'medicine', change: 'severe_increase' });
  near(F(chatState)[0].health, 50 + 8 + 10, '当天已用 4，只剩 6');
  for (let day = 0; day < 8; day += 1) nextDay(chatState);
  const before = F(chatState)[0].health;
  event(chatState, { kind: 'rest', change: 'slight_increase' });
  near(F(chatState)[0].health, before + 3, '7 天之后不再递减');
});

test('亲和：每天最多 ±2，延产期 ±4；同一 kind 递减', () => {
  const chatState = setup();
  event(chatState, { kind: 'bonding', change: 'severe_increase' });
  assert.equal(F(chatState)[0].affinity, 2);
  nextDay(chatState);
  event(chatState, { kind: 'bonding', change: 'severe_increase' });
  assert.equal(F(chatState)[0].affinity, 3, '第二次 ×1/2');
  const extended = setup({ stage: '延产期', days: 300 });
  event(extended, { kind: 'bonding', change: 'severe_increase' });
  assert.equal(F(extended)[0].affinity, 4);
});

test('亲近与疏离：方向看类别，change 只看程度；一定要给 change；情压不影响结果', () => {
  const chatState = setup({ base: { psyStress: 400 } });
  event(chatState, { kind: 'bonding', change: 'significant_decrease' });
  assert.equal(F(chatState)[0].affinity, 1, '亲近一律加');
  assert.match(P(chatState).notify.secondly, /更亲近了（明显）/);
  const cold = setup();
  event(cold, { kind: 'estrangement', change: 'significant_increase' });
  assert.equal(F(cold)[0].affinity, -1, '疏离一律减');
  assert.match(P(cold).notify.secondly, /疏远了/);
  assert.match(event(setup(), { kind: 'bonding' }).message, /change must be/);
});

test('1.3.0 开发期间用过的 soothe／fetal_reaction 读到时按方向换成亲近或疏离', async () => {
  const { normalizeFetalEventList } = await import('../scripts/fetal_health.js');
  const base = { time: '一日', content: '一句', effects: {}, counted: true };
  const list = normalizeFetalEventList([
    { ...base, kind: 'soothe', change: 'slight_increase' },
    { ...base, kind: 'soothe', change: 'significant_decrease', failed: true },
    { ...base, kind: 'fetal_reaction', change: 'slight_decrease' },
    { ...base, kind: 'fetal_reaction' },
  ]);
  assert.deepEqual(list.map((item) => item.kind), ['bonding', 'estrangement', 'estrangement', 'bonding']);
  assert.equal('failed' in list[1], false);
});

test('同一来源（同一则讯息重新追踪）只记一次；没有已着床胎儿时拒绝', () => {
  const chatState = setup();
  event(chatState, { kind: 'substance', change: 'slight_decrease' }, 'msg-1:0');
  assert.equal(event(chatState, { kind: 'substance', change: 'slight_decrease' }, 'msg-1:0').unchanged, true);
  assert.equal(P(chatState).pregnant.fetalEvents.length, 1);
  const none = setup({ fetuses: [fetus(1, { pendingImplantation: true })] });
  assert.equal(event(none, { kind: 'rest', change: 'slight_increase' }).applied, false);
  assert.match(event(setup(), { kind: 'bogus', change: 'slight_increase' }).message, /unknown kind/);
});

// ── 事件堆与窗口 ─────────────────────────────────────────

test('事件堆超过上限时最旧、没钉选的并进摘要；钉选超过上限保留最新的', () => {
  const chatState = setup({ settings: { fetalEventCap: 10, recordPinCap: 2 } });
  for (let day = 0; day < 13; day += 1) {
    event(chatState, { kind: 'rest', change: 'slight_increase', time: `第${day + 1}日`, pin: day < 3 });
    nextDay(chatState);
  }
  const pregnant = P(chatState).pregnant;
  assert.equal(pregnant.fetalEvents.length, 10);
  assert.equal(pregnant.fetalEventSummary.count, 3);
  assert.equal(pregnant.fetalEvents.filter((item) => item.pin).length, 2);
  assert.deepEqual(pregnant.fetalEvents.filter((item) => item.pin).map((item) => item.time), ['第2日', '第3日']);
  assert.equal(pregnant.fetalEventSummary.from, '第1日');
});

test('送出窗口：还没写成摘要的原文一律照送；今天已结算的 kind', () => {
  const pregnant = { fetalEvents: [] };
  for (let i = 0; i < 8; i += 1) {
    pregnant.fetalEvents.push({ time: `第${i}日`, kind: i % 2 ? 'rest' : 'substance', content: `事${i}`, storyDayIndex: i, effects: { 1: { health: 1 } }, counted: true, pin: i === 1 });
  }
  const window = buildFetalEventWindow(pregnant, { fetalEventWindow: 3 }, { minutesPassed: 7 * 1440, labelFetuses: () => '第1胎' });
  assert.deepEqual(window.events.map((item) => item.time), pregnant.fetalEvents.map((item) => item.time));
  assert.equal(window.earlier, undefined, '没有写成摘要的就没有摘要行');
  assert.deepEqual(window.countedToday, ['rest']);
});

test('设定：五个条数夹在范围内，可以绑卡', () => {
  assert.deepEqual(normalizeRecordLimits({ fetalEventCap: 3, fetalEventWindow: 99, cognitionCap: 500, cognitionWindow: -1, recordPinCap: 4.6 }),
    { fetalEventCap: 10, fetalEventWindow: 30, cognitionCap: 200, cognitionWindow: 0, recordPinCap: 5 });
  const defaults = normalizeReproductiveSettings();
  assert.deepEqual([defaults.fetalEventCap, defaults.fetalEventWindow, defaults.cognitionCap, defaults.cognitionWindow, defaults.recordPinCap], [30, 5, 40, 8, 5]);
  for (const key of ['fetalEventCap', 'fetalEventWindow', 'cognitionCap', 'cognitionWindow', 'recordPinCap']) assert.ok(CARD_REPRODUCTIVE_FIELDS.includes(key));
});

test('改小上限不会立刻删纪录，下一次写入才压缩', () => {
  // 窗口开到 30：全部都在窗口里，只看保存上限（按批并进摘要另有测试）
  const chatState = setup({ settings: { fetalEventWindow: 30 } });
  for (let day = 0; day < 15; day += 1) { event(chatState, { kind: 'rest', change: 'slight_increase' }); nextDay(chatState); }
  chatState.reproductiveSettings = normalizeReproductiveSettings({ fetalEventCap: 10, fetalEventWindow: 30 });
  assert.equal(P(chatState).pregnant.fetalEvents.length, 15);
  event(chatState, { kind: 'rest', change: 'slight_increase' });
  assert.equal(P(chatState).pregnant.fetalEvents.length, 10);
  assert.equal(P(chatState).pregnant.fetalEventSummary.count, 6);
});

// ── 孩子摘要与妊娠结束 ─────────────────────────────────────────

test('出生时孩子只留摘要（压缩过的部分也算），事件堆清掉', () => {
  const chatState = setup({ stage: '孕晚期', days: 250, settings: { fetalEventCap: 10 } });
  for (let day = 0; day < 12; day += 1) { event(chatState, { kind: 'rest', change: 'slight_increase' }); nextDay(chatState); }
  event(chatState, { kind: 'substance', change: 'severe_decrease', content: '她在酒馆喝了半夜' });
  nextDay(chatState);
  event(chatState, { kind: 'substance', change: 'slight_decrease', content: '喝了一杯' });
  assert.ok(P(chatState).pregnant.fetalEventSummary.count > 0);
  applyToolCall(chatState, { name: 'bsChildbirth', arguments: { female: 'A' } });
  const child = P(chatState).children[0];
  assert.equal(child.prenatalSummary.harm, 2);
  assert.equal(child.prenatalSummary.care, 12);
  assert.deepEqual(child.prenatalSummary.worst, { kind: 'substance', content: '她在酒馆喝了半夜' });
  assert.ok(child.prenatalSummary.birthHealthRatio > 0 && child.prenatalSummary.birthHealthRatio < 1);
  assert.deepEqual(P(chatState).pregnant.fetalEvents, []);
  assert.equal(P(chatState).pregnant.fetalEventSummary, undefined);
});

test('被防刷挡下的事件不算进孩子摘要', () => {
  const pregnant = { fetalEvents: [
    { time: 'a', kind: 'substance', content: 'x', effects: { 1: { health: -3 } }, counted: true },
    { time: 'a', kind: 'substance', content: 'y', effects: {}, counted: false },
  ] };
  compactFetalEvents(pregnant, {});
  assert.equal(buildPrenatalSummary(pregnant, fetus(1)).harm, 1);
});

// ── 周结算与见底 ─────────────────────────────────────────

const passWeek = (chatState) => applyToolCall(chatState, { name: 'bsPassedTime', arguments: { day: 7 } });

test('见底：第一次周结算只警告，下一次仍见底才流产；单胎整个妊娠结束', () => {
  const chatState = setup({ stage: '孕中期', days: 120, fetuses: [fetus(1, { health: 2 })] });
  passWeek(chatState);
  assert.equal(P(chatState).base.stage, '孕中期');
  assert.equal(F(chatState)[0].healthWarned, true);
  assert.match(P(chatState).notify.thirdly, /健康已到危急，下一次周结算仍未好转就会流产/);
  F(chatState)[0].health = 3;
  passWeek(chatState);
  assert.equal(P(chatState).base.stage, '产后恢复');
  assert.equal(P(chatState).experience.miscarriageExperience, 1);
  assert.match(P(chatState).notify.secondly, /健康衰竭，流产了/);
});

test('见底后回升就解除警告', () => {
  const chatState = setup({ fetuses: [fetus(1, { health: 2 })] });
  passWeek(chatState);
  F(chatState)[0].health = 40;
  passWeek(chatState);
  assert.equal(F(chatState)[0].healthWarned, undefined);
  assert.equal(P(chatState).base.stage, '孕中期');
});

test('多胎孕早中期只吸收见底那一胎（连同它体内的孕中孕）；不知道的那胎不曝光', () => {
  Math.random = () => 0.99; // 不让自然胎动换左右，编号才固定
  const chatState = setup({ fetuses: [fetus(1), fetus(2, { health: 2, healthWarned: true }), fetus(3, { nestedInEmbryoId: 2 })] });
  F(chatState)[1].health = 1;
  passWeek(chatState);
  assert.deepEqual(F(chatState).map((item) => item.embryoId), [1]);
  assert.match(P(chatState).notify.secondly, /第2胎停止发育，被母体吸收了/);
  const hidden = setup({ stage: '孕早期', days: 60, fetuses: [fetus(1), fetus(2, { health: 1, healthWarned: true, conceivedAtDays: 30, revealed: false })] });
  passWeek(hidden);
  assert.equal(F(hidden).length, 1);
  assert.match(P(hidden).notify.secondly, /少量出血/);
  assert.doesNotMatch(P(hidden).notify.secondly, /第2胎/);
});

test('孕晚期见底改为早产；流产免疫停在 1%', () => {
  const late = setup({ stage: '孕晚期', days: 220, fetuses: [fetus(1, { health: 1, healthWarned: true })] });
  // 只推到下一个周结算（220 → 224 天）：孕晚期起推进按天切段，推一整周会在发动后接着走产程
  applyToolCall(late, { name: 'bsPassedTime', arguments: { day: 4 } });
  assert.equal(P(late).base.stage, '产兆前驱');
  assert.match(P(late).notify.secondly, /提早出现了分娩前兆/);
  const immune = setup({ fetuses: [fetus(1, { health: 0, healthWarned: true })], immune: { metabolism: true, miscarriage: true } });
  passWeek(immune);
  assert.equal(P(immune).base.stage, '孕中期');
  assert.ok(F(immune)[0].health >= 1);
});

test('一次跳很多周：每周各结算一次，没有照料也没有疏忽时收敛到一半', () => {
  const chatState = setup({ fetuses: [fetus(1, { health: 90 })] });
  applyToolCall(chatState, { name: 'bsPassedTime', arguments: { day: 84 } });
  assert.ok(Math.abs(F(chatState)[0].health - 50) < 3, `健康 ${F(chatState)[0].health}`);
  assert.equal(getFetalHealthTier(F(chatState)[0]).label, '平稳');
  assert.ok(F(chatState)[0].weight > 1, '先前健壮的那几周长得比标准多');
});

// ── 受精、同卵、迁移 ─────────────────────────────────────────

test('v12 → v13：每周供养池换成健康（50 ＋ 池换算），母胎互动冷却丢掉，事件堆从空开始', () => {
  const ctx = { chatId: 'v13', characters: [], extensionSettings: {}, saveSettingsDebounced() {} };
  const settings = state.getSettings(ctx);
  const old = setup({ fetuses: [fetus(1, { health: undefined, nutrition: 20 }), fetus(2, { health: undefined, nutrition: -10 })] });
  old.schemaVersion = 12;
  P(old).cooldown = { maternalFetalInteractionUsed: true };
  delete P(old).pregnant.fetalEvents;
  state.recordChatStateSnapshot(ctx, old, { messageCount: 1, reason: 'old' });
  settings.chatStates[ctx.chatId] = old;
  const migrated = state.getChatState(ctx, settings);
  assert.equal(migrated.schemaVersion, 29);
  const [a, b] = migrated.characters.A.profile.pregnant.fetuses;
  assert.equal('healthMax' in a, false);
  near(a.health, 50 + 20 * 0.18);
  near(b.health, 50 - 10 * 0.9);
  assert.equal('nutrition' in a, false);
  assert.deepEqual(migrated.characters.A.profile.pregnant.fetalEvents, []);
  assert.equal('maternalFetalInteractionUsed' in migrated.characters.A.profile.cooldown, false);
  state.restoreChatStateFromSnapshot(migrated, migrated.snapshots[0]);
  near(migrated.characters.A.profile.pregnant.fetuses[0].health, 50 + 20 * 0.18, '快照一并迁移');
});

test('1.3.0 开发期间各胎上限不同：读到时按比例换成 100 分制，刻度不变', async () => {
  const { normalizeFetalHealthFields } = await import('../scripts/fetal_health.js');
  const old = normalizeFetalHealthFields({ healthMax: 120, health: 90 });
  assert.deepEqual(old, { health: 75 });
  assert.equal(getFetalHealthTier(old).label, '健壮');
});

test('工具清单：bsFetalEvent 取代 bsMaternalFetalInteraction', () => {
  const names = TOOL_DEFINITIONS.map((tool) => tool.name);
  assert.ok(names.includes('bsFetalEvent'));
  assert.equal(names.includes('bsMaternalFetalInteraction'), false);
  const assist = TOOL_DEFINITIONS.find((tool) => tool.name === 'bsAssistFetalPosition');
  assert.ok(assist.input_schema.properties.action.enum.includes('sibling'));
});

// ── 提示词 ─────────────────────────────────────────

function makePromptCtx(chatState) {
  const ctx = {
    chatId: 'fh-chat', characters: [], chat: [{ name: '用户', is_user: true, mes: '……' }], name1: '用户', name2: 'A',
    extensionSettings: { bs_biotracker: { enabled: true, chatStates: { 'fh-chat': chatState } } },
    saveSettingsDebounced() {},
  };
  globalThis.SillyTavern = { getContext: () => ctx };
  return ctx;
}

function trackerProfile(chatState) {
  const ctx = makePromptCtx(chatState);
  return buildTrackerPayload(ctx, state.getSettings(ctx)).existing_state.A.profile;
}

test('追踪视角：每胎只送健康刻度，没有数值；事件只送窗口；主线不送事件', () => {
  const chatState = setup({ fetuses: [fetus(1, { health: 80 }), fetus(2, { health: 9 })] });
  event(chatState, { kind: 'substance', change: 'slight_decrease', fetusIndex: 1, pin: true });
  const profile = trackerProfile(chatState);
  assert.deepEqual(profile.pregnant.fetuses.map((item) => item.health), ['健壮', '危急']);
  assert.equal('healthMax' in profile.pregnant.fetuses[0], false);
  assert.equal('nutrition' in profile.pregnant, false);
  assert.deepEqual(profile.pregnant.fetalEvents.events.map((item) => [item.kind, item.target, item.pin]), [['substance', '第2胎', true]]);
  assert.deepEqual(profile.pregnant.fetalEvents.countedToday, ['substance']);
  const narrative = projectNarrativeState({ A: { name: 'A', profile } });
  assert.equal('fetalEvents' in narrative.A.profile.pregnant, false);
  assert.equal(narrative.A.profile.pregnant.fetuses[0].health, '健壮');
});

const care = (chatState, prenatalCare, female = 'A') => applyToolCall(chatState, {
  name: 'bsRecordExperience', arguments: { female, action: 'cognition', time: '一日', method: 'prenatal', content: '产婆确认有孕', prenatalCare },
});

test('产前护理：随认知设定，跟着这次妊娠；没有已着床胎儿时只记认知；不合法的档位拒绝', () => {
  const chatState = setup();
  assert.equal(care(chatState, 'attentive').applied, true);
  assert.equal(P(chatState).pregnant.prenatalCare, 'attentive');
  assert.equal(P(chatState).cognitionRecords.length, 1);
  assert.match(care(chatState, 'diligent').message, /prenatalCare 须为/);
  const early = setup({ stage: '孕早期', days: 3, fetuses: [fetus(1, { pendingImplantation: true })] });
  const result = care(early, 'neglect');
  assert.equal(result.applied, true);
  assert.match(result.message, /没有记下/);
  assert.equal('prenatalCare' in P(early).pregnant, false);
  assert.equal(P(early).cognitionRecords.length, 1);
  assert.match(applyToolCall(chatState, { name: 'bsRecordExperience', arguments: { female: 'A', action: 'date', time: '一日', partner: '乙', prenatalCare: 'normal' } }).message, /不属于该 action/);
});

test('产前护理（1.6.2）改管镜头外事件：周回归六档一律往 50 拉；妊娠结束时清掉', () => {
  const run = (level) => {
    const chatState = setup();
    if (level) care(chatState, level);
    applyToolCall(chatState, { name: 'bsPassedTime', arguments: { day: 84 } });
    return F(chatState)[0];
  };
  // 关掉镜头外事件时，档位不再改周回归的目标：六档都停在 50、胎重不变（档位差别由事件带出来，见 routine_fetal_events.test.mjs）
  for (const level of ['abusive', 'neglect', null, 'normal', 'attentive', 'devoted']) {
    const fetusState = run(level);
    assert.ok(Math.abs(fetusState.health - 50) < 1e-6, `${level} ${fetusState.health}`);
    assert.equal(fetusState.weight, 1);
  }
  const ended = setup({ fetuses: [fetus(1, { health: 2 })] });
  care(ended, 'neglect');
  passWeek(ended);
  F(ended)[0].health = 1;
  passWeek(ended);
  assert.equal(P(ended).base.stage, '产后恢复');
  assert.equal('prenatalCare' in P(ended).pregnant, false);
});

const withMood = (chatState, { constant = {}, pregnancy = {} } = {}) => {
  P(chatState).pregnant.pregnancyKey ||= 'k1';
  P(chatState).psychology = { version: 183, enabled: true, constant, pregnancy: P(chatState).pregnant.fetuses.length ? { preg: P(chatState).pregnant.pregnancyKey, births: 0, ...pregnancy } : null };
  return chatState;
};
const feel = (chatState, psychology, extra = {}) => applyToolCall(chatState, {
  name: 'bsRecordExperience', arguments: { female: 'A', action: 'cognition', time: '一日', method: 'perception', content: '她对着肚子发了一会儿呆', psychology, ...extra },
});

test('心情变化挂在认知纪录上：轻微 2、明显 5、严重 10，方向看 increase／decrease，效果记在那一条', () => {
  const chatState = withMood(setup(), { constant: { confidence: 40 }, pregnancy: { acceptance: 50, stance: 95 } });
  const result = feel(chatState, { acceptance: 'significant_increase', confidence: 'slight_decrease', stance: 'severe_increase' });
  assert.equal(result.applied, true);
  const { constant, pregnancy } = P(chatState).psychology;
  assert.deepEqual([constant.confidence, pregnancy.acceptance, pregnancy.stance], [38, 55, 100]);
  assert.deepEqual(P(chatState).cognitionRecords.at(-1).psychology, { confidence: -2, acceptance: 5, stance: 5 });
});

test('怀孕时常态照样能动；同一轴同一个故事日只算一次；未知先给初值；格式不对整条拒绝', () => {
  const chatState = withMood(setup(), { constant: { conceptionDesire: 30 }, pregnancy: { acceptance: 50 } });
  feel(chatState, { desire: 'slight_increase', acceptance: 'slight_increase' });
  assert.deepEqual([P(chatState).psychology.constant.conceptionDesire, P(chatState).psychology.pregnancy.acceptance], [32, 52], '旧轴名 desire 照读');
  const again = feel(chatState, { acceptance: 'severe_increase', stance: 'slight_increase', birthConfidence: 0 });
  assert.match(again.message, /孕事接纳今天已经变动过/);
  assert.match(again.message, /孕况展现还是未知/);
  assert.deepEqual([P(chatState).psychology.pregnancy.acceptance, P(chatState).psychology.pregnancy.stance, P(chatState).psychology.pregnancy.birthConfidence], [52, null, 0]);
  nextDay(chatState);
  feel(chatState, { acceptance: 'slight_increase' });
  assert.equal(P(chatState).psychology.pregnancy.acceptance, 54, '隔天照常');
  const count = P(chatState).cognitionRecords.length;
  assert.match(feel(chatState, { acceptance: 'up' }).message, /psychology/);
  assert.match(feel(chatState, {}).message, /psychology/);
  assert.equal(P(chatState).cognitionRecords.length, count);
});

test('v13 → v29：妊娠侧的 bonding 改名 acceptance，再换成本胎心情；快照一并迁移，旧推演只留在 legacy', async () => {
  const { migrateCharacters } = await import('../scripts/state_migration.js');
  const characters = { A: { name: 'A', profile: {
    base: { stage: '孕中期' }, pregnant: { pregnancyKey: 'k1' },
    psychology: { enabled: true, activeSide: 'preg', preg: { confidence_value: 40, bonding_value: 66, bonding_interpret: '旧解释', stance_value: 20 }, stageProfiles: { preg: { bonding: { '51_75': '专属' } } } },
    cognitionRecords: [{ time: '一日', method: 'perception', content: '一句', psychology: { bonding: 2 } }],
  } } };
  migrateCharacters(characters, 13);
  const psy = characters.A.profile.psychology;
  assert.deepEqual([psy.pregnancy.acceptance, psy.pregnancy.stance, psy.constant.confidence], [66, 20, 40]);
  assert.deepEqual(psy.legacy.stageProfiles.preg, { acceptance: { '51_75': '专属' } });
  assert.deepEqual(characters.A.profile.cognitionRecords[0].psychology, { acceptance: 2 });
});

test('未孕时动常态心情；不限于怀孕的心境经历用 experience 记；没有独立的心理工具', () => {
  const chatState = withMood(setup({ stage: '卵泡期', days: 0, fetuses: [] }), { constant: { mastery: 30, conceptionDesire: 30, autonomy: 30 } });
  feel(chatState, { conceptionDesire: 'significant_increase' });
  assert.equal(P(chatState).psychology.constant.conceptionDesire, 35);
  const result = feel(chatState, { autonomy: 'significant_increase' }, { method: 'experience', content: '那一夜她第一次翻身压住他，自己定了节奏' });
  assert.equal(result.applied, true, result.message);
  assert.equal(P(chatState).cognitionRecords.at(-1).method, 'experience');
  assert.equal(P(chatState).psychology.constant.autonomy, 35);
  assert.match(feel(chatState, { acceptance: 60 }).message, /没有怀孕/);
  assert.equal(TOOL_DEFINITIONS.some((tool) => tool.name === 'bsUpdatePsychology'), false);
  assert.equal(applyToolCall(chatState, { name: 'bsUpdatePsychology', arguments: { female: 'A', options: { mens: { desire: 2 } } } }).applied, false);
});

test('追踪页的认知摘要一行：次数、方式、日期与要点；没有摘要回空字串', async () => {
  const { describeCognitionSummary } = await import('../scripts/fetal_health.js');
  assert.equal(describeCognitionSummary(null), '');
  const line = describeCognitionSummary({ count: 3, methods: { prenatal: 2, guess: 1 }, from: '霜月一日', to: '霜月九日', notes: '产婆说胎位正' });
  assert.match(line, /^更早 3 条：/);
  assert.match(line, /要点：产婆说胎位正/);
});

test('追踪视角：产前护理一律送文字，没设定时是未察觉', () => {
  const chatState = setup();
  assert.match(trackerProfile(chatState).pregnant.prenatalCare, /^未察觉（没设方针/);
  care(chatState, 'neglect');
  assert.equal(trackerProfile(chatState).pregnant.prenatalCare, '疏忽');
});

test('认知纪录：pin、整理门槛与送出窗口；进月经刷新时摘要一起清掉', () => {
  const chatState = setup({ settings: { cognitionCap: 40, cognitionWindow: 2 } });
  const record = (i, pin = false) => applyToolCall(chatState, {
    name: 'bsRecordExperience', sourceId: `c${i}`,
    arguments: { female: 'A', action: 'cognition', time: `第${i}日`, method: i % 2 ? 'guess' : 'perception', content: `认知${i}`, ...(pin ? { pin } : {}) },
  });
  for (let i = 0; i < 13; i += 1) record(i, i === 3);
  const profile = P(chatState);
  // 窗口外累积到 10 条（钉选的第3日不算）才整批送整理；写成摘要以前原文都还在
  assert.deepEqual(profile.cognitionRecords.map((item) => item.time), ['第3日', '第11日', '第12日']);
  assert.equal(profile.cognitionSummary.pending.length, 10);
  const window = buildCognitionWindow(profile.cognitionRecords, profile.cognitionSummary, chatState.reproductiveSettings);
  assert.deepEqual(window.records.map((item) => item.time), Array.from({ length: 13 }, (_, i) => `第${i}日`));
  assert.equal(window.earlier, '');
  const view = trackerProfile(chatState);
  assert.equal(view.cognitionRecords.length, 13);
  assert.equal(view.cognitionRecords[3].pin, true);
  assert.equal('cognitionSummary' in view, false);
  assert.match(applyToolCall(chatState, { name: 'bsRecordExperience', arguments: { female: 'A', action: 'cognition', time: 'x', method: 'guess', content: 'y', pin: 'yes' } }).message, /pin 须为布尔值/);
});

// ── 耐受：母体体质 × 胎儿顽强度 ─────────────────────────────────────────

test('耐受系数：母体活力等级 7 ×0.5、1 ×1.5；精子品质^−0.5 夹在 0.5～1.5', async () => {
  const { getMaternalResilience, getFetusQualityTenacity, getFetalHarmFactor, describeFetalResilience } = await import('../scripts/fetal_health.js');
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7].map(getMaternalResilience), [1.5, 1.3, 1.15, 1, 0.85, 0.7, 0.5]);
  assert.equal(getMaternalResilience(undefined), 1);
  assert.deepEqual([0.25, 1, 4, undefined].map((q) => getFetusQualityTenacity({ spermQuality: q })), [1.5, 1, 0.5, 1]);
  assert.equal(getFetalHarmFactor({ base: { vitalityLevel: 7 } }, { spermQuality: 4 }), 0.25);
  assert.deepEqual([0.25, 0.6, 1, 1.29, 1.3, 2.25].map(describeFetalResilience), ['顽强', '顽强', '', '', '脆弱', '脆弱']);
});

test('胎儿顽强度另看胎儿族的繁育耐受^−0.3（夹 0.6～1.4）与核型：雄核 ×0.75、雌核 ×1.33', async () => {
  const { getFetalHarmBreakdown, getFetusSpeciesTenacity, getFetusNucleusTenacity } = await import('../scripts/fetal_health.js');
  const mother = { base: { vitalityLevel: 4 } };
  near(getFetusSpeciesTenacity({ race: '人类' }), 1, '人类');
  near(getFetusSpeciesTenacity({ race: '人类x米诺陶族' }), round4(3 ** -0.3), '混血取平均耐受 3');
  near(getFetusSpeciesTenacity({ race: '袋兽族' }), 1.4, '夹到 1.4');
  near(getFetusSpeciesTenacity({}), 1, '没有种族当 1');
  assert.equal(getFetusNucleusTenacity({ tags: ['androgenesis'] }), 0.75);
  assert.equal(getFetusNucleusTenacity({ tags: ['gynogenesis', 'identical'] }), 1.33);
  assert.equal(getFetusNucleusTenacity({ tags: ['identical'] }), 1);
  assert.equal(getFetusNucleusTenacity({ tags: ['androgenesis', 'gynogenesis'] }), 1, '嵌合胎两种核型都有时抵消');
  assert.deepEqual(getFetalHarmBreakdown(mother, { race: '哥布林', tags: ['androgenesis'], spermQuality: 1 }), { maternal: 1, quality: 1, species: 1, nucleus: 0.75, factor: 0.75 });
  assert.equal(getFetalHarmBreakdown(mother, { race: '人类', tags: ['gynogenesis'] }).factor, 1.33);
  // 总值夹在 0.2～2.5
  assert.equal(getFetalHarmBreakdown({ base: { vitalityLevel: 7 } }, { race: '米诺陶族', tags: ['androgenesis'], spermQuality: 4 }).factor, 0.2);
  assert.equal(getFetalHarmBreakdown({ base: { vitalityLevel: 1 } }, { race: '袋兽族', tags: ['gynogenesis'], spermQuality: 0.25 }).factor, 2.5);
});

test('雄核孽种：真实受孕的哥布林胎带 androgenesis，喝酒扣得比人类胎少（×0.75）', () => {
  Math.random = () => 0.5;
  const goblin = setup({ stage: '卵泡期', days: 0, fetuses: [] });
  assert.equal(applyToolCall(goblin, { name: 'bsDebugInjectPregnancy', arguments: { female: 'A', mode: 'normal', father: '哥布林甲', race: '哥布林' } }).applied, true);
  assert.equal(F(goblin)[0].race, '哥布林');
  assert.ok(F(goblin)[0].tags.includes('androgenesis'));
  Object.assign(F(goblin)[0], { health: 50, spermQuality: 1 });
  P(goblin).base.stage = '孕中期';
  const human = setup({ fetuses: [fetus(1)] });
  event(goblin, { kind: 'substance', change: 'significant_decrease' });
  event(human, { kind: 'substance', change: 'significant_decrease' });
  near(50 - F(goblin)[0].health, (50 - F(human)[0].health) * 0.75);
  const view = trackerProfile(setup({ base: { vitalityLevel: 6 }, fetuses: [fetus(1, { race: '哥布林', tags: ['androgenesis'] })] }));
  assert.equal(view.pregnant.fetuses[0].resilience, '顽强', '6 级 ×0.7 × 雄核 0.75 = 0.525');
  const gyno = trackerProfile(setup({ base: { vitalityLevel: 3 }, fetuses: [fetus(1, { tags: ['gynogenesis'] })] }));
  assert.equal(gyno.pregnant.fetuses[0].resilience, '脆弱', '3 级 ×1.15 × 雌核 1.33 = 1.53');
});

test('伤害事件与疏忽扣分乘耐受系数，照料加分不乘', () => {
  const strong = setup({ base: { vitalityLevel: 7 }, fetuses: [fetus(1, { spermQuality: 4 })] });
  event(strong, { kind: 'substance', change: 'significant_decrease' });
  near(F(strong)[0].health, 50 - 8 * 0.25);
  nextDay(strong);
  event(strong, { kind: 'rest', change: 'significant_increase' });
  near(F(strong)[0].health, 50 - 2 + 8, '照料照常');

  const weak = setup({ base: { vitalityLevel: 1 }, fetuses: [fetus(1, { spermQuality: 0.25 })], immune: {} });
  P(weak).metabolism = { excretion: 0, hunger: 0, sleep: 140, milk: 0, odor: 0, companionship: 0 };
  P(weak).pregnant.nutritionBurst = {};
  applyToolCall(weak, { name: 'bsSetCharacterPresence', arguments: { female: 'A', isPresent: true } });
  const strongNeglect = setup({ base: { vitalityLevel: 7 }, fetuses: [fetus(1, { spermQuality: 4 })], immune: {} });
  P(strongNeglect).metabolism = { excretion: 0, hunger: 0, sleep: 140, milk: 0, odor: 0, companionship: 0 };
  applyToolCall(strongNeglect, { name: 'bsSetCharacterPresence', arguments: { female: 'A', isPresent: true } });
  near((50 - F(weak)[0].health) / (50 - F(strongNeglect)[0].health), 2.25 / 0.25, '疏忽扣分按耐受系数比例');
});

test('受孕时记下精子品质快照；追踪视角只在明显偏离时送顽强／脆弱', () => {
  const chatState = setup({ base: { vitalityLevel: 7 }, fetuses: [fetus(1, { spermQuality: 4 }), fetus(2, { spermQuality: 0.25 })] });
  const profile = trackerProfile(chatState);
  assert.equal(profile.pregnant.fetuses[0].resilience, '顽强');
  assert.equal('resilience' in profile.pregnant.fetuses[1], false, '7 级 × 品质 0.25 是 ×0.75，一般不送');
  assert.equal('spermQuality' in profile.pregnant.fetuses[0], false, '数值不外露');
  const warned = setup({ fetuses: [fetus(1, { health: 5, healthWarned: true, healthWarnedAt: 118 })] });
  const warnedView = trackerProfile(warned).pregnant.fetuses[0];
  assert.equal(warnedView.health, '危急');
  assert.equal('healthWarnedAt' in warnedView, false, '警告时刻也不外露');
  const weak = trackerProfile(setup({ base: { vitalityLevel: 1 }, fetuses: [fetus(1)] }));
  assert.equal(weak.pregnant.fetuses[0].resilience, '脆弱');
});

// ── 按孕周结算与搶救缓冲 ─────────────────────────────────────────

test('周结算按孕周：孕速 20 的物种一个日历天就结算约 3 次，胎重成长与人类每孕周相同', () => {
  Math.random = () => 0.99;
  const bird = setup({ base: { race: '怪鸟类' }, days: 140, fetuses: [fetus(1, { race: '怪鸟类', health: 90 })] });
  P(bird).bio.gestationSpeciesSpeed = 20;
  P(bird).pregnant.prenatalCare = 'normal';
  applyToolCall(bird, { name: 'bsPassedTime', arguments: { hour: 24 } });
  const weeks = P(bird).pregnant.healthSettledWeek - 20;
  assert.ok(weeks >= 2 && weeks <= 3, `结算 ${weeks} 次`);
  // 1.7.1 起往大长的斜率 0.034（健康 90 → 82 → 75.6，每周回归两成）
  near(F(bird)[0].weight, Math.exp(0.4 * 0.034 + 0.32 * 0.034 + (weeks === 3 ? 0.256 * 0.034 : 0)), '每孕周 Δ =（比例 − 0.5）× 0.034');
});

test('搶救缓冲：快孕物种见底警告后要过满 1 个日历天，下一次结算仍见底才中断', () => {
  Math.random = () => 0.99;
  const bird = setup({ base: { race: '怪鸟类' }, days: 140, fetuses: [fetus(1, { race: '怪鸟类', health: 0 })] });
  P(bird).bio.gestationSpeciesSpeed = 20;
  const hold = () => { F(bird)[0].health = 0; };
  applyToolCall(bird, { name: 'bsPassedTime', arguments: { hour: 12 } });
  assert.equal(P(bird).base.stage, '孕中期');
  assert.equal(F(bird)[0].healthWarned, true);
  const warnedAt = F(bird)[0].healthWarnedAt;
  hold();
  applyToolCall(bird, { name: 'bsPassedTime', arguments: { hour: 10 } });
  assert.equal(P(bird).base.stage, '孕中期', '警告后还不到一天，不中断');
  assert.equal(F(bird)[0].healthWarnedAt, warnedAt);
  hold();
  // 怪鸟类孕速 10（时间推进照种族重算）：一个孕周约 17 小时，警告满一天后的下一次结算在第 18 小时内
  applyToolCall(bird, { name: 'bsPassedTime', arguments: { hour: 18 } });
  assert.equal(P(bird).base.stage, '产后恢复', '过满一天后仍见底就流产');
});

// ── 胎儿守护（精方作弊）─────────────────────────────────────────

test('胎儿守护：父方在场、母体在场时每小时回复 2%，只回到一半；高于一半不动', async () => {
  const { normalizeSireRecord } = await import('../scripts/sires.js');
  const chatState = setup({ fetuses: [fetus(1, { health: 10 }), fetus(2, { health: 80 }), fetus(3, { health: 10, fathers: '乙' })] });
  chatState.sires.甲 = normalizeSireRecord({ race: '人类', fetalGuard: true, isHere: true });
  // 胎动会调换阵列里的左右顺序，按 embryoId 取
  const byId = (id) => F(chatState).find((item) => item.embryoId === id);
  applyToolCall(chatState, { name: 'bsPassedTime', arguments: { hour: 10 } });
  near(byId(1).health, 30, '10 小时 +20');
  near(byId(2).health, 80, '高于一半不动');
  near(byId(3).health, 10, '别人的胎不受影响');
  applyToolCall(chatState, { name: 'bsPassedTime', arguments: { hour: 20 } });
  near(byId(1).health, 50, '回到一半为止');
});

test('胎儿守护的条件：没勾、父方离场、母体离场都不回复；嵌合胎有一位父方在场就算', async () => {
  const { normalizeSireRecord, upsertSireRecord } = await import('../scripts/sires.js');
  const run = (sire, base = {}, over = {}) => {
    const chatState = setup({ base, fetuses: [fetus(1, { health: 10, ...over })] });
    if (sire) chatState.sires.甲 = normalizeSireRecord({ race: '人类', ...sire });
    applyToolCall(chatState, { name: 'bsPassedTime', arguments: { hour: 5 } });
    return F(chatState)[0].health;
  };
  near(run({ fetalGuard: false, isHere: true }), 10, '没勾');
  near(run({ fetalGuard: true, isHere: false }), 10, '父方离场');
  near(run({ fetalGuard: true, isHere: true }, { isHere: false }), 10, '母体离场');
  near(run({ fetalGuard: true, isHere: true }, {}, { fathers: '乙×甲', chimera: { sourceCount: 2, fatherSources: ['乙', '甲'] } }), 20, '嵌合胎');
  // 使用者勾的开关跟着档案走；模型的整理结果带不进来
  const chatState = setup();
  upsertSireRecord(chatState, '甲', { race: '人类', fetalGuard: true });
  assert.equal(chatState.sires.甲.fetalGuard, true);
  upsertSireRecord(chatState, '甲', { race: '人类' });
  assert.equal(chatState.sires.甲.fetalGuard, true, '没给就保留');
  const { sanitizeSireExtractionResult } = await import('../scripts/registry.js');
  assert.equal(sanitizeSireExtractionResult({ fetalGuard: true }).fetalGuard, undefined);
});

test('胎儿守护挡得住见底：警告中的胎儿在场回复后，下一次周结算解除警告、不流产', async () => {
  const { normalizeSireRecord } = await import('../scripts/sires.js');
  const chatState = setup({ days: 125, fetuses: [fetus(1, { health: 0, healthWarned: true, healthWarnedAt: 118 })] });
  P(chatState).pregnant.healthSettledWeek = 17;
  chatState.sires.甲 = normalizeSireRecord({ race: '人类', fetalGuard: true, isHere: true });
  applyToolCall(chatState, { name: 'bsPassedTime', arguments: { day: 2 } });
  assert.equal(P(chatState).base.stage, '孕中期');
  assert.equal(F(chatState)[0].healthWarned, undefined);
  assert.ok(F(chatState)[0].health > 10);
});

test('追踪视角：守护中的胎儿带 guarded，离场就不带', async () => {
  const { normalizeSireRecord } = await import('../scripts/sires.js');
  const chatState = setup();
  chatState.sires.甲 = normalizeSireRecord({ race: '人类', fetalGuard: true, isHere: true });
  assert.equal(trackerProfile(chatState).pregnant.fetuses[0].guarded, '父方甲在场庇护');
  chatState.sires.甲.isHere = false;
  assert.equal('guarded' in trackerProfile(chatState).pregnant.fetuses[0], false);
});

test('主线按实际负担写行动，未显怀也送；角色视角保留体感但不透露孕情', () => {
  for (const narrativePerspective of ['gm', 'character']) {
    for (const narrativeDensity of ['story', 'balanced', 'immersive']) {
      for (const [days, drain, expected] of [
        [24, 0, '几乎无碍，照常行动'],
        [30, 0.55, '明显负担'],
        [266, 0.18, '腹部虽大，身体扛得住：几乎无碍，照常行动'],
        [266, 1.88, '极其沉重'],
      ]) {
        const chat = setup({ stage: days < 35 ? '胚前期' : '临产期', days });
        P(chat).pregnant.fetalEnergyDrain = drain;
        const ctx = makePromptCtx(chat);
        const settings = Object.assign(state.getSettings(ctx), { narrativePerspective, narrativeDensity });
        const prompt = buildMainFlowPrompt(ctx, settings);
        const label = [narrativePerspective, narrativeDensity, days, drain].join('/');
        assert.ok(prompt.includes('"burden":"' + expected), label);
        assert.match(prompt, /行动能力结合 burden、活力、疼痛和实际症状/);
        if (days < 35) assert.doesNotMatch(prompt, /"bellySize":/);
        if (narrativePerspective === 'character') {
          assert.match(prompt, /"perceivedBody":/);
          assert.doesNotMatch(prompt, /"pregnantDays":|"fetuses":|"pregnant":|孕肚虽大/);
        }
      }
    }
  }
});

test('未着床、假孕、回归期、产后及无胎儿不新增妊娠行动负担', () => {
  for (const stage of ['胚前期', '假孕期', '回归期', '产后恢复', '第三产程']) {
    const chat = setup({ stage, days: 24 });
    if (stage === '胚前期') F(chat)[0].pendingImplantation = true;
    if (stage === '第三产程') P(chat).pregnant.fetuses = [];
    assert.equal(trackerProfile(chat)?.pregnant?.burden, undefined, stage);
    const ctx = makePromptCtx(chat);
    assert.doesNotMatch(buildMainFlowPrompt(ctx, state.getSettings(ctx)), /"burden":/, stage);
  }
});

test('孕期拖累照 fetalEnergyDrain（已除承载耐受）：人类足月沉重，高耐受同样的肚子照常行动；追踪提示带 burden', () => {
  assert.match(describePregnancyBurden(0.93, 7), /^沉重/);
  assert.equal(describePregnancyBurden(0.18, 7), '腹部虽大，身体扛得住：几乎无碍，照常行动');
  assert.equal(describePregnancyBurden(0.24, 7), '腹部虽大，身体扛得住：几乎无碍，照常行动', '高耐受单胎足月（如媚魔）');
  assert.match(describePregnancyBurden(0.49, 7), /^腹部虽大，身体扛得住：略有负担/, '高耐受多产正常窝（如月兔双胎）');
  assert.match(describePregnancyBurden(1.57, 7), /^沉重/, '大窝多产正常窝足月（如玛坦戈三胎）');
  assert.match(describePregnancyBurden(1.88, 8.5), /^极其沉重/, '人类双胎足月');
  const human = setup({ stage: '孕晚期', days: 266 });
  const dragon = setup({ stage: '孕晚期', days: 266 });
  P(dragon).bio.breedTolerance = 5;
  // 夹具没推进时间，负担照实测值给（人类单胎足月约 0.93，耐受 5 约 0.18）
  P(human).pregnant.fetalEnergyDrain = 0.93;
  P(dragon).pregnant.fetalEnergyDrain = 0.18;
  const humanBurden = trackerProfile(human).pregnant.burden;
  const dragonBurden = trackerProfile(dragon).pregnant.burden;
  assert.ok(humanBurden && dragonBurden);
  assert.match(humanBurden, /^沉重/);
  assert.match(dragonBurden, /照常行动/);
});

test('胎儿负担（1.7.1）：窝仔物种每只乘份量倍率、胎数折减只算超过正常窝数、前期长得快的足月不变轻；人类不变', () => {
  const drainOf = (race, days, count = Math.max(1, Math.round(getNormalLitterSize(race)))) => {
    const stage = days < 196 ? '孕中期' : '孕晚期';
    const chatState = setup({ stage, days, base: { race }, fetuses: Array.from({ length: count }, (_, i) => fetus(i + 1, { race })) });
    P(chatState).bio.breedTolerance = getRacePhysiologyProfile(race).breedTolerance ?? 1;
    applyToolCall(chatState, { name: 'bsPassedTime', arguments: { hour: 1 } });
    return P(chatState).pregnant.fetalEnergyDrain;
  };
  const humanSingle = drainOf('人类', 266, 1);
  const humanTwins = drainOf('人类', 266, 2);
  assert.ok(Math.abs(humanSingle - 0.93) < 0.03, `人类单胎足月 ${humanSingle}`);
  assert.ok(humanTwins > 1.8, `人类双胎足月 ${humanTwins}`);
  // 大窝物种怀自己的正常窝数不超过人类双胎
  for (const race of ['触手怪', '宝箱怪', '菌毒族']) assert.ok(drainOf(race, 280) < humanTwins, race);
  // 正常窝数 2 的西方龙不比人类单胎重
  assert.ok(drainOf('西方龙', 280) < humanSingle);
  // 前期长得快的卵生到足月不比孕中轻
  assert.ok(drainOf('鸟族', 280) >= drainOf('鸟族', 140));
});
