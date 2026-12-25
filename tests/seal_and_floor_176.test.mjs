// 1.7.6 前驱回退补回封闭度、延产封闭度回满、孕晚期蛋壳 1% 保底。
import assert from 'node:assert/strict';
import test from 'node:test';

import * as state from '../scripts/state.js';
import { applyToolCall, getCervicalSeal } from '../scripts/tools.js';
import { getOrganOfFetus } from '../scripts/nourishment.js';
import { P, fetus, setup } from './v175_gestation_samples.mjs';

const near = (actual, expected, message = '', eps = 0.0015) => assert.ok(Math.abs(actual - expected) <= eps, `${message} ${actual} ≠ ${expected}`);
const pass = (cs, args) => { const r = applyToolCall(cs, { name: 'bsPassedTime', arguments: args }); assert.equal(r.applied, true, r.message); };
const lift = (cs) => { P(cs).base.vitality = 100; return applyToolCall(cs, { name: 'bsAssistFetalPosition', arguments: { female: 'A', action: 'lift' } }); };
/** 从逾期引产进前驱，走真正的进入流程 */
function prodromal({ seal = 50, realistic = false } = {}) {
  const cs = setup([fetus(1)], { days: 296, stage: '逾期', pregnant: { cervicalSeal: seal } });
  P(cs).immune.realisticLabor = realistic;
  const result = applyToolCall(cs, { name: 'bsDebugSetProdromal', arguments: { female: 'A' } });
  assert.equal(P(cs).base.stage, '产兆前驱', result.message);
  return cs;
}

test('憋回妊娠：只补回这次前驱自然流失的；原有损耗与药物松动照留', () => {
  const cs = prodromal({ seal: 50 });
  pass(cs, { hour: 6 });
  const after = getCervicalSeal(P(cs));
  assert.ok(after < 50, '前驱会自然流失');
  P(cs).pregnant.cervicalSeal = after - 8; // 用药造成的
  assert.equal(lift(cs).applied, true);
  assert.equal(P(cs).base.stage, '产兆前驱');
  near(getCervicalSeal(P(cs)), after - 8, '单纯延后不回复');
  assert.equal(lift(cs).applied, true);
  assert.notEqual(P(cs).base.stage, '产兆前驱');
  near(getCervicalSeal(P(cs)), 42, '回到进前驱时减去药物那 8 点');
  assert.equal(P(cs).pregnant.prodromalSealLoss, undefined, '用过就清，不会重复补');
});

test('真实模式托高不回复；旧档没有纪录就不猜', () => {
  const real = prodromal({ realistic: true });
  pass(real, { hour: 6 });
  const seal = getCervicalSeal(P(real));
  lift(real); lift(real); lift(real);
  assert.equal(P(real).base.stage, '产兆前驱');
  near(getCervicalSeal(P(real)), seal);

  const old = prodromal();
  delete P(old).pregnant.prodromalSealLoss;
  pass(old, { hour: 6 });
  const before = getCervicalSeal(P(old));
  lift(old); lift(old);
  assert.notEqual(P(old).base.stage, '产兆前驱');
  near(getCervicalSeal(P(old)), before);
});

test('每次成功延产封闭度回满 100，之后冻结；失败的延产不动', () => {
  const extend = (cs) => applyToolCall(cs, { name: 'bsExtendPregnancy', arguments: { female: 'A', action: 'extend', reason: '延产圣术' } });
  const cs = setup([fetus(1)], { days: 300, stage: '逾期', pregnant: { cervicalSeal: 12 } });
  assert.equal(extend(cs).applied, true);
  assert.equal(getCervicalSeal(P(cs)), 100);
  pass(cs, { day: 5 });
  assert.equal(getCervicalSeal(P(cs)), 100);
  const again = prodromal({ seal: 20 });
  pass(again, { hour: 6 });
  assert.equal(extend(again).applied, true);
  assert.equal(getCervicalSeal(P(again)), 100);
  const early = setup([fetus(1)], { days: 200, pregnant: { cervicalSeal: 70 } });
  assert.equal(extend(early).applied, false);
  assert.equal(getCervicalSeal(P(early)), 70);
});

const egg = (id, over = {}) => fetus(id, { embryoType: '卵生', race: '鸟族', ...over });
const shellOf = (cs, index = 0) => getOrganOfFetus(P(cs).pregnant, P(cs).pregnant.fetuses[index]);
test('蛋壳保底：看每颗蛋自己的有效孕日；重伤也不低于 1%，不流产', () => {
  const hurt = (cs) => { for (let day = 0; day < 12; day += 1) { cs.minutesPassed += 1440;
    applyToolCall(cs, { name: 'bsReproductiveCare', arguments: { female: 'A', time: `第${day}天`, content: `重击第${day}次`, target: 'shell', operation: 'damage', degree: 'severe', fetusIndex: 0 } }); } };
  const late = setup([egg(1)], { days: 230 });
  hurt(late);
  assert.equal(shellOf(late).integrity, 0.01);
  assert.equal(P(late).pregnant.fetuses.length, 1);
  assert.notEqual(P(late).base.stage, '流产');

  const staggered = setup([egg(1), egg(2, { conceivedAtDays: 40 })], { days: 230 });
  for (const index of [0, 1]) shellOf(staggered, index).integrity = 0;
  pass(staggered, { minute: 10 });
  assert.equal(shellOf(staggered, 0).integrity, 0.01, '自己满 196 日');
  if (shellOf(staggered, 1) !== shellOf(staggered, 0)) assert.equal(shellOf(staggered, 1).integrity, 0, '晚受精的还没到');
});

test('旧档零完整度的晚期蛋推进后按 1% 处理，快照里也一样', () => {
  const ctx = { chatId: 'egg', chat: [{ mes: '一', is_user: false }], name1: 'User', extensionSettings: {}, characters: [], getCurrentChatId() { return 'egg'; }, saveSettings() {}, saveSettingsDebounced() {} };
  const chat = state.getChatState(ctx, state.getSettings(ctx));
  chat.initialized = true;
  chat.characters = setup([egg(1)], { days: 230 }).characters;
  shellOf(chat).integrity = 0;
  state.recordChatStateSnapshot(ctx, chat, { reason: 'test' });
  const saved = { ...ctx, extensionSettings: JSON.parse(JSON.stringify(ctx.extensionSettings)) };
  const loaded = state.getChatState(saved, state.getSettings(saved));
  state.restoreChatStateFromSnapshot(loaded, loaded.snapshots[0]);
  pass(loaded, { minute: 10 });
  assert.equal(shellOf(loaded).integrity, 0.01);
});
