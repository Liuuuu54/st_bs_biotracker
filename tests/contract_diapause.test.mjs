// 契约型滞育（1.6.5）：她正在衍生转化时种下的胚体，睡到转化完成那一刻才着床；
// 醒来的胚胎照她转化后的衍生重新起算（一般沉睡胚胎也一样），不会血脉排斥。
import assert from 'node:assert/strict';
import test from 'node:test';

import * as state from '../scripts/state.js';
import { applyToolCall } from '../scripts/tools.js';
import { setPoolSeed } from './conception_helpers.mjs';

const SEED = 'contract-0';
function chatWith(baseOver = {}) {
  const chatState = state.createEmptyChatState();
  chatState.characters['冒险者'] = {
    name: '冒险者', initialized: true,
    profile: {
      base: {
        stage: '卵泡期', days: 2, isHere: true, age: 22, race: '人类', bodySize: 4,
        vitality: 100, libido: 20, uterinePressure: 0, psyStress: 30,
        vitalityLevel: 4, psyStressLevel: 4, eggs: 0, sperms: [], fertilizationDays: 0, latestSexDays: -1,
        ...baseOver,
      },
      bio: { birthDifficulty: 1, breedTolerance: 1, impregnationDifficulty: 0.2 },
      pregnant: { fetuses: [], fetusesCount: 0 },
      experience: {}, immune: {}, metabolism: {}, cooldown: {},
      skills: [], talents: [], children: [], notify: {},
    },
  };
  // 着床失败照共池种子掷：固定种子，结果不靠运气
  setPoolSeed(chatState, '冒险者', SEED);
  return chatState;
}
const P = (chatState) => chatState.characters['冒险者'].profile;
const call = (chatState, name, args) => applyToolCall(chatState, { name, arguments: { female: '冒险者', ...args } });
const transform = (chatState, extra = {}) => call(chatState, 'bsRecordExperience', {
  action: 'transform', time: '午夜', content: '在祭坛上与契约主立约', derivedType: '咒缚', partner: '契约主', ...extra });
const implant = (chatState, extra = {}) => call(chatState, 'bsImplantEmbryo', {
  provider: '异乡人', race: '人类', fathers: '契约主', fatherRace: '[咒缚]人类', ...extra });
const pass = (chatState, hour) => call(chatState, 'bsPassedTime', { hour });

test('拒绝：她没在转化、只是身体转化、与 sleepDays 同给、世界关掉滞育', () => {
  const idle = chatWith();
  assert.match(implant(idle, { wakeOnTransform: true }).message, /要她正在衍生转化/);

  const body = chatWith();
  assert.equal(call(body, 'bsRecordExperience', { action: 'transform', time: '夜', content: '长出了阴茎', body: 'gainSword', hours: 10 }).applied, true);
  assert.equal(implant(body, { wakeOnTransform: true }).applied, false, '性转不算');

  const both = chatWith();
  transform(both, { hours: 48 });
  assert.match(implant(both, { wakeOnTransform: true, sleepDays: 10 }).message, /二择一/);

  const off = chatWith();
  off.reproductiveSettings = { ...(off.reproductiveSettings || {}), diapauseRate: 0 };
  transform(off, { hours: 48 });
  assert.match(implant(off, { wakeOnTransform: true }).message, /关掉了滞育/);
  assert.ok(!P(off).base.dormantEmbryos);
});

test('转化中种下：睡到转化完成那一刻，跨过去的一次推进在那一刻切开，醒来照新衍生对位、没有排斥', () => {
  const chatState = chatWith();
  assert.equal(transform(chatState, { hours: 48 }).applied, true);
  const result = implant(chatState, { wakeOnTransform: true });
  assert.equal(result.applied, true, result.message);
  assert.match(result.message, /咒缚/);
  const [item] = P(chatState).base.dormantEmbryos;
  assert.equal(item.mode, 'contract');
  assert.equal(item.wakeMinute, 48 * 60);
  assert.equal(item.fetus.maternalDerivedTypeProgress, 0, '种下时她还不是咒缚');
  assert.equal(P(chatState).pregnant.fetuses.length, 0, '睡着不算怀孕');

  pass(chatState, 24);
  assert.equal(P(chatState).base.dormantEmbryos.length, 1, '转化还没完成');
  pass(chatState, 72);
  assert.equal(P(chatState).base.derivedType, '咒缚');
  assert.ok(!P(chatState).base.dormantEmbryos, '醒了');
  const [fetus] = P(chatState).pregnant.fetuses;
  assert.ok(fetus, '着床了');
  assert.equal(fetus.diapause.mode, 'contract');
  assert.equal(fetus.diapause.wokeMinute, 48 * 60, '在转化完成那一刻醒');
  assert.ok(fetus.maternalDerivedTypeProgress >= 30, '双亲同为咒缚，照新衍生从 30 起算（醒来后孕期拉锯再往上走）');
  assert.ok(!P(chatState).pregnant.rejectionCrisis, '没有血脉排斥');
});

test('一般沉睡胚胎：睡着时她转化了，醒来也照新衍生对位', () => {
  const chatState = chatWith();
  assert.equal(implant(chatState, { sleepDays: 10 }).applied, true);
  assert.equal(transform(chatState).applied, true);
  assert.ok(!P(chatState).pregnant.rejectionCrisis, '胚胎睡着，转化碰不到它');
  pass(chatState, 11 * 24);
  const [fetus] = P(chatState).pregnant.fetuses;
  assert.ok(fetus);
  assert.ok(fetus.maternalDerivedTypeProgress >= 30, '没重新起算会从 0 开始');
  assert.ok(!P(chatState).pregnant.rejectionCrisis);
});

test('助孕药叫不醒契约胚胎：只跟着转化完成醒', async () => {
  const { setDrugCatalogProvider } = await import('../scripts/repro_effects.js');
  setDrugCatalogProvider(() => [{ name: '月神露', effects: [{ effect: 'fertility', strength: 'normal' }] }]);
  try {
    const chatState = chatWith();
    transform(chatState, { hours: 48 });
    implant(chatState, { wakeOnTransform: true });
    implant(chatState, { sleepDays: 200 });
    const result = call(chatState, 'bsReproductiveIntervention', { drug: '月神露' });
    assert.equal(result.applied, true, result.message);
    assert.match(result.message, /叫醒 1 个沉睡胚胎/);
    const contract = P(chatState).base.dormantEmbryos.find((item) => item.mode === 'contract');
    assert.equal(contract.wakeMinute, 48 * 60, '契约胚胎的醒来时刻不动');
    assert.ok(!contract.forcedWake);
  } finally { setDrugCatalogProvider(null); }
});

test('契约胚胎被堕胎药冲掉，转化照样完成', async () => {
  const { setDrugCatalogProvider } = await import('../scripts/repro_effects.js');
  setDrugCatalogProvider(() => [{ name: '落胎丸', effects: [{ effect: 'abortifacient', strength: 'strong' }] }]);
  const REAL = Math.random;
  try {
    const chatState = chatWith();
    transform(chatState, { hours: 48 });
    implant(chatState, { wakeOnTransform: true });
    Math.random = () => 0;
    assert.equal(call(chatState, 'bsReproductiveIntervention', { drug: '落胎丸' }).applied, true);
    Math.random = REAL;
    assert.ok(!P(chatState).base.dormantEmbryos);
    pass(chatState, 72);
    assert.equal(P(chatState).base.derivedType, '咒缚');
    assert.equal(P(chatState).pregnant.fetuses.length, 0);
  } finally { Math.random = REAL; setDrugCatalogProvider(null); }
});

test('她自己的卵：provider 给她本人，孩子归她、父亲照 fathers；只有契约型可以', () => {
  const plain = chatWith();
  assert.match(implant(plain, { provider: '冒险者' }).message, /provider must differ/);
  assert.match(implant(plain, { provider: '冒险者', sleepDays: 10 }).message, /provider must differ/);

  const chatState = chatWith();
  transform(chatState, { hours: 48 });
  const result = implant(chatState, { provider: '冒险者', wakeOnTransform: true });
  assert.equal(result.applied, true, result.message);
  const { fetus } = P(chatState).base.dormantEmbryos[0];
  assert.ok(!fetus.provider, '没有要转交的卵源');
  assert.equal(fetus.fathers, '契约主');
  assert.equal(fetus.fatherDerivedType, '咒缚');
  pass(chatState, 72);
  const [born] = P(chatState).pregnant.fetuses;
  assert.ok(born, '醒来着床');
  assert.ok(born.maternalDerivedTypeProgress >= 30, '她转成咒缚，跟契约主同型');
});

test('孕中种下契约胚胎、醒来时已过异期窗口：等这胎生完再说，不会消失；一般沉睡胚胎照旧没了', () => {
  const pregnantHost = () => {
    const chatState = chatWith({ stage: '孕中期', days: 10 });
    Object.assign(P(chatState).pregnant, { pregnantDays: 120, effectivePregnantDays: 120, fetusesCount: 1,
      fetuses: [{ embryoId: 1, fathers: '丈夫', race: '人类', gender: '女', embryoType: '胎生', weight: 1, health: 60, healthMax: 100, tendencyAngle: 0, affinity: 0 }] });
    return chatState;
  };
  const chatState = pregnantHost();
  assert.equal(transform(chatState, { hours: 48 }).applied, true);
  assert.equal(implant(chatState, { wakeOnTransform: true }).applied, true);
  pass(chatState, 72);
  const [waiting] = P(chatState).base.dormantEmbryos || [];
  assert.ok(waiting, '还睡着等');
  assert.equal(waiting.postponed, true);
  assert.equal(P(chatState).pregnant.fetuses.length, 1, '没有挤进这一胎');

  const plain = pregnantHost();
  implant(plain, { sleepDays: 2 });
  pass(plain, 72);
  assert.ok(!P(plain).base.dormantEmbryos, '一般沉睡胚胎着不上床就没了');
});
