// 衍生极性步调（1.8.1）：四档步调、短跳不解放、孕期加成、血脉系数、排斥加快、转化落地的初生极性
import assert from 'node:assert/strict';
import test from 'node:test';

import * as state from '../scripts/state.js';
import { applyToolCall, getFetalBloodlineFluxFactor, getPregnancyAppetite, HOURLY_FLUX_RATE } from '../scripts/tools.js';
import { getRejectionFluxFactor, getTransformInitialFlux } from '../scripts/derived_transform.js';
import { DERIVED_TYPE_RACES, getDerivedTypeFluxProfile, setDerivedTypeOverrides } from '../scripts/race_config.js';

function one(base = {}, metabolism = {}, density = 'immersive') {
  const chat = state.createEmptyChatState();
  chat.narrativeDensity = density;
  const ch = state.createDefaultFemaleState('A');
  ch.initialized = true;
  Object.assign(ch.profile.base, { stage: '卵泡期', days: 0, age: 24, race: '人类', psyStress: 100, ...base });
  Object.assign(ch.profile.metabolism, metabolism);
  chat.characters.A = ch;
  return chat;
}
const P = (chat) => chat.characters.A.profile;
const flux = (chat) => P(chat).metabolism.flux;
const pass = (chat, hour) => applyToolCall(chat, { name: 'bsPassedTime', arguments: { hour } });
const transform = (chat, args) => applyToolCall(chat, { name: 'bsRecordExperience', arguments: { female: 'A', action: 'transform', time: '第1天', content: '仪式', ...args } });
const near = (a, b, note = '', tolerance = 0.05) => assert.ok(Math.abs(a - b) < tolerance, `${note} ${a} ≠ ${b}`);

const fetus = (embryoId, over = {}) => ({
  embryoId, fusionCheckedWith: [], tags: [], fathers: '父', race: '人类', fatherRace: '人类', gender: '女', embryoType: '胎生',
  weight: 1, tendencyAngle: 0, affinity: 0, amnionDurability: 100, descentStage: -2, health: 50, healthMax: 100, maternalDerivedTypeProgress: 0, ...over,
});
function pregnant(derivedType, fetuses) {
  const chat = one({ stage: '孕中期', derivedType });
  Object.assign(P(chat).pregnant, { pregnantDays: 150, effectivePregnantDays: 150, fetusesCount: fetuses.length, fetuses });
  return chat;
}

test('13 种衍生各有步调，跟衍生走、不看原种族的代谢型', () => {
  const expected = { 血族: 1.8, 机械: 1.6, 兽化: 1.5, 序列: 1.2, 变异: 1.1, 魔导: 1, 星际: 1, 修炼: 0.65, 不死: 0.55, 咒缚: 0.55, 妖怪: 0.5, 器灵: 0.3, 神祇: 0.2 };
  assert.equal(DERIVED_TYPE_RACES.length, 13);
  for (const type of DERIVED_TYPE_RACES) {
    assert.equal(getDerivedTypeFluxProfile(type).fluxPace, expected[type], type);
    const chat = one({ derivedType: type });
    pass(chat, 10);
    near(flux(chat), HOURLY_FLUX_RATE * expected[type] * 10, type);
  }
  for (const race of ['精灵', '史莱姆', '哥布林']) {
    const chat = one({ race, derivedType: '血族' });
    pass(chat, 10);
    near(flux(chat), HOURLY_FLUX_RATE * 18, race);
  }
});

test('百科可以覆写步调，超出范围夹回、0 不收', () => {
  try {
    setDerivedTypeOverrides({ 神祇: { fluxPace: 2 } });
    const chat = one({ derivedType: '神祇' });
    pass(chat, 10);
    near(flux(chat), HOURLY_FLUX_RATE * 20);
    setDerivedTypeOverrides({ 神祇: { fluxPace: 99 }, 血族: { fluxPace: 0 } });
    assert.equal(getDerivedTypeFluxProfile('神祇').fluxPace, 5);
    assert.equal(getDerivedTypeFluxProfile('血族').fluxPace, 1.8);
  } finally { setDerivedTypeOverrides({}); }
});

test('跳过的时间短于解放间隔：只累积；够长才当作解放过，且不超过「中」', () => {
  const god = one({ derivedType: '神祇' }, { flux: -100 });
  pass(god, 12);
  near(flux(god), -100 - HOURLY_FLUX_RATE * 0.2 * 12, '12 小时');
  for (let i = 0; i < 4; i += 1) pass(god, 20);
  near(flux(god), -100 - HOURLY_FLUX_RATE * 0.2 * 92, '连跳几次照样累积');
  const long = one({ derivedType: '神祇' }, { flux: 140 });
  pass(long, 130);
  near(flux(long), HOURLY_FLUX_RATE * 0.2 * 10, '五天解放一次，余 10 小时');
  for (const type of DERIVED_TYPE_RACES) {
    const chat = one({ derivedType: type }, { flux: 140 });
    pass(chat, 24 * 11 + 7);
    assert.ok(flux(chat) <= 60, `${type} ${flux(chat)}`);
  }
});

test('短跳时照自理档位解放；人不在场也照样累积', () => {
  const cared = one({ derivedType: '神祇' }, { flux: 140 }, 'balanced');
  pass(cared, 12);
  near(flux(cared), 140 + HOURLY_FLUX_RATE * 0.2 * 12 - 40);
  const away = one({ derivedType: '神祇', isHere: false }, { flux: 50 });
  pass(away, 20);
  near(flux(away), 50 + HOURLY_FLUX_RATE * 0.2 * 20);
});

test('孕期额外的极性照八意写法，不再翻倍', () => {
  for (const type of ['血族', '魔导', '神祇']) {
    const pace = getDerivedTypeFluxProfile(type).fluxPace;
    let last = 0;
    for (const count of [1, 3]) {
      const chat = pregnant(type, Array.from({ length: count }, (_, i) => fetus(i + 1)));
      pass(chat, 10);
      const base = HOURLY_FLUX_RATE * pace * 10;
      const ratio = flux(chat) / base;
      near(ratio, 1 + 0.3 * getPregnancyAppetite(P(chat)), `${type}×${count}`, 0.02);
      assert.ok(ratio > 1 + last, '胎数越多越快');
      if (count === 1) assert.ok(ratio < 1.5, `单胎 ${ratio}`);
      last = ratio - 1;
    }
  }
});

test('胎儿血脉：同类共振、异种干扰，不互抵；凡胎与非衍生母亲为 1', () => {
  const factor = (type, list) => getFetalBloodlineFluxFactor(P(pregnant(type, list)));
  const same = (id) => fetus(id, { maternalDerivedTypeProgress: 90 });
  const other = (id) => fetus(id, { maternalDerivedTypeProgress: -90, fatherDerivedType: '修炼' });
  assert.equal(factor('血族', [fetus(1)]), 1);
  assert.equal(factor('血族', [same(1)]), 1.2);
  assert.ok(Math.abs(factor('血族', [same(1), same(2)]) - 1.3) < 1e-9);
  assert.equal(factor('血族', [1, 2, 3, 4, 5, 6].map(same)), 1.5);
  assert.equal(factor('血族', [other(1)]), 1.3);
  assert.equal(factor('血族', [same(1), other(2)]), 1.3);
  assert.equal(factor('血族-真祖', [fetus(1, { maternalDerivedTypeProgress: -90, fatherDerivedType: '血族-初拥' })]), 1.2, '只比大类');
  assert.equal(factor(null, [other(1)]), 1);
  const plain = pregnant(null, [other(1)]);
  pass(plain, 10);
  assert.ok(!flux(plain), '非衍生母亲不开极性');
});

test('血脉排斥期间加快，最多 +40%；危机在途中结束只算那一段，分段推进结果相同', () => {
  assert.equal(getRejectionFluxFactor(null), 1);
  const crisis = (total) => ({ fromType: '魔导', toType: '血族', startedMinutes: 0, totalHours: 6, remainingHours: 6, losses: { 1: { total, remaining: total, affinityCoefficient: 1 } } });
  assert.ok(Math.abs(getRejectionFluxFactor(crisis(999)) - 1.4) < 1e-9);
  const run = (steps, withCrisis = true) => {
    const chat = pregnant('神祇', [fetus(1)]);
    if (withCrisis) P(chat).pregnant.rejectionCrisis = crisis(6);
    steps.forEach((hour) => pass(chat, hour));
    return flux(chat);
  };
  const calm = run([10], false);
  const factor = getRejectionFluxFactor(crisis(6));
  near(run([10]) / calm, 1 + (factor - 1) * 0.6, '前 6 小时加快', 0.01);
  near(run([10]), run([2, 5, 3]), '分段');
});

test('转化落地给偏正的初生极性，同类再转化不动，免疫代谢不动', () => {
  assert.deepEqual([getTransformInitialFlux(0), getTransformInitialFlux(24), getTransformInitialFlux(240)], [30, 20, 20]);
  const sudden = one();
  transform(sudden, { derivedType: '血族' });
  assert.equal(flux(sudden), 30);
  const refine = one({ derivedType: '血族' }, { flux: -44 });
  transform(refine, { derivedType: '血族-真祖' });
  assert.equal(flux(refine), -44);
  const switched = one({ derivedType: '血族' }, { flux: -44 });
  transform(switched, { derivedType: '修炼' });
  assert.equal(flux(switched), 30);
  const immune = one();
  P(immune).immune = { ...P(immune).immune, metabolism: true };
  transform(immune, { derivedType: '血族' });
  assert.ok(!flux(immune));
});

test('途中落地：落地之前的时间不算进新衍生的极性', () => {
  for (const total of [10, 20]) {
    const chat = one();
    transform(chat, { derivedType: '神祇', hours: 6 });
    pass(chat, total);
    near(flux(chat), getTransformInitialFlux(6) + HOURLY_FLUX_RATE * 0.2 * (total - 6), `${total} 小时`);
  }
  const split = one();
  transform(split, { derivedType: '神祇', hours: 6 });
  [3, 5, 2].forEach((hour) => pass(split, hour));
  near(flux(split), getTransformInitialFlux(6) + HOURLY_FLUX_RATE * 0.2 * 4, '分段');
});
