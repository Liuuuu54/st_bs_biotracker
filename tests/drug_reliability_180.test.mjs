// 药的可靠度（1.8.0）：写在每一种药上；同一次怀孕或同一轮周期只看一次体质
import assert from 'node:assert/strict';
import test, { afterEach } from 'node:test';
import * as state from '../scripts/state.js';
import { applyToolCall } from '../scripts/tools.js';
import { sanitizeCardSettings } from '../scripts/card_settings.js';
import { contraceptionLevels } from '../scripts/reproductive.js';
import { normalizeSireRecord } from '../scripts/sires.js';
import { WORLD_PRESETS, applyDrugCatalogPreset } from '../scripts/world_presets.js';
import { DEFAULT_DRUG_CATALOG, describeDrugReliability, describeReproEffects, getActiveReproEffect, getDrugReliability, moveContraceptiveRates, normalizeDrugCatalog, normalizeReproEffects, setDrugCatalogProvider } from '../scripts/repro_effects.js';

const random = Math.random;
afterEach(() => { Math.random = random; setDrugCatalogProvider(null); });
const drug = (name, effects, reliability, days = 5) => ({ name, effects: effects.map((effect) => (typeof effect === 'string' ? { effect } : effect)), days, ...(reliability === undefined ? {} : { reliability }) });
function setup(stage = '卵泡期', extra = {}) {
  const chat = state.createEmptyChatState();
  chat.characters.A = state.createDefaultFemaleState('A');
  chat.characters.A.initialized = true;
  Object.assign(chat.characters.A.profile.base, { stage, days: 2, ...extra });
  return chat;
}
const take = (chat, name, female = 'A') => applyToolCall(chat, { name: 'bsReproductiveIntervention', arguments: { female, drug: name } });
const P = (chat) => chat.characters.A.profile;
const count = (values) => { let calls = 0; Math.random = () => values[Math.min(calls++, values.length - 1)]; return () => calls; };

test('没填时照药的种类给预设，填了就照填的，超出范围截断', () => {
  const [pill, after, tonic, set, over] = normalizeDrugCatalog([drug('a', ['pill']), drug('b', ['emergency']), drug('c', ['amnion']), drug('d', ['pill'], 0.4), drug('e', ['amnion'], 7)]);
  assert.deepEqual([pill, after, tonic, set, over].map(getDrugReliability), [0.99, 0.8, 1, 0.4, 1]);
  assert.ok(!('reliability' in pill), '没填就不存');
  assert.equal(normalizeDrugCatalog([drug('f', [{ effect: 'pill', strength: 'light' }])])[0].effects[0].strength, 'normal', '避孕药只有成败，不看强度');
  assert.equal(describeDrugReliability(set), '看体质，时灵时不灵');
  assert.equal(describeDrugReliability(tonic), '');
});

test('体质不合：效果不生效，同一轮再吃也一样；换一轮重新看', () => {
  setDrugCatalogProvider(() => [drug('调经散', ['regulate'], 0.5)]);
  const chat = setup('卵泡期', { cycleLengthFactor: 0.8 });
  count([0.9]);
  const result = take(chat, '调经散');
  assert.ok(result.applied);
  assert.match(result.message, /没有作用/);
  assert.equal(P(chat).base.cycleLengthFactor, 0.8);
  assert.equal(getActiveReproEffect(P(chat), 'regulate', 0), null);
  assert.match(describeReproEffects(P(chat), 0).join(), /没什么起色/);
  assert.ok(normalizeReproEffects(P(chat).base.reproEffects)[0].failed);
  const calls = count([0]);
  take(chat, '调经散');
  assert.equal(P(chat).base.cycleLengthFactor, 0.8, '补吃不会重掷');
  assert.equal(calls(), 0);
  P(chat).cognitionCycle = 1;
  take(chat, '调经散');
  assert.equal(P(chat).base.cycleLengthFactor, 1, '下一轮重新看体质');
});

test('同一次怀孕里固定，下一次怀孕重掷', () => {
  setDrugCatalogProvider(() => [drug('安胎药', [{ effect: 'amnion', strength: 'strong' }], 0.3)]);
  const chat = setup('孕中期');
  P(chat).pregnant.pregnancyKey = 'one';
  count([0.9]);
  take(chat, '安胎药');
  P(chat).cognitionCycle = 9;
  count([0]);
  take(chat, '安胎药');
  assert.equal(getActiveReproEffect(P(chat), 'amnion', 0), null);
  P(chat).pregnant.pregnancyKey = 'two';
  take(chat, '安胎药');
  assert.equal(getActiveReproEffect(P(chat), 'amnion', 0)?.strength, 'strong');
});

test('复方整包只看一次；解药与切换阶段不看体质', () => {
  setDrugCatalogProvider(() => [drug('合欢散', ['regulate', 'aphrodisiac'], 0.5), drug('解药', ['cleanse'], 0), drug('催经', [{ effect: 'phase', stage: '月经期' }], 0)]);
  const chat = setup();
  count([0.9, 0]);
  take(chat, '合欢散');
  assert.deepEqual(P(chat).base.reproEffects.map((item) => item.failed), [true, true]);
  take(chat, '解药');
  assert.deepEqual(P(chat).base.reproEffects, []);
  take(chat, '催经');
  assert.equal(P(chat).base.stage, '月经期');
});

test('精方也看体质，存档正规化后结果还在', () => {
  setDrugCatalogProvider(() => [drug('虎鞭酒', ['aphrodisiac'], 0.5)]);
  const chat = setup();
  chat.sires.M = normalizeSireRecord({ race: '人类', reserve: 0.2, reserveAt: 0 });
  count([0.9]);
  assert.match(take(chat, '虎鞭酒', 'M').message, /没有作用/);
  assert.ok(chat.sires.M.reserve < 1, '没有补满');
  const kept = normalizeSireRecord(chat.sires.M);
  assert.equal(kept.drugResponses.rolls.虎鞭酒, 0.9);
  assert.equal(kept.reproEffects[0].failed, true);
});

test('事后药：照可靠度乘时间，每次接触各自掷；没写药名用最可靠的，名录没有就拒绝', () => {
  const ready = () => {
    const chat = setup('黄体期');
    P(chat).base.spermContacts = [{ id: 1, male: '岳', value: 5, minutesPassed: 0 }];
    P(chat).base.sperms = [{ male: '岳', value: 5 }];
    return chat;
  };
  const direct = (chat) => applyToolCall(chat, { name: 'bsReproductiveIntervention', arguments: { female: 'A', effect: 'emergency' } });
  setDrugCatalogProvider(() => [drug('苦露', ['emergency'], 0.3), drug('银针', ['emergency'], 0.7)]);
  for (const [run, rate] of [[(chat) => take(chat, '苦露'), 0.3], [direct, 0.7], [(chat) => applyToolCall(chat, { name: 'bsAbortion', arguments: { female: 'A', purpose: 'emergency', drug: '苦露' } }), 0.7]]) {
    const chat = ready();
    assert.ok(run(chat).applied);
    assert.equal(P(chat).lastEmergencyResult.outcomes[0].probability, rate);
  }
  setDrugCatalogProvider(() => [drug('调经散', ['regulate'])]);
  assert.equal(direct(ready()).applied, false);
});

test('避孕药照药的可靠度压排卵；名录没有就告诉模型本世界没有', () => {
  const catalog = [drug('苦草', ['pill'], 0.5)];
  setDrugCatalogProvider(() => catalog);
  const chat = setup();
  take(chat, '苦草');
  assert.equal(P(chat).base.reproEffects[0].value, 0.5);
  assert.deepEqual(contraceptionLevels({}, catalog), { condom: 'reliable', emergency: 'none', pill: 'unreliable' });
});

test('旧的世界基准搬进药单：非预设值写到药上，0 拿掉，预设值不动', () => {
  assert.equal(moveContraceptiveRates(null, { pill: 0.99, emergency: 0.8 }), null);
  const moved = moveContraceptiveRates(null, { pill: 0.7, emergency: 0 });
  assert.equal(moved.find((item) => item.effects.some((entry) => entry.effect === 'pill')).reliability, 0.7);
  assert.ok(!moved.some((item) => item.effects.some((entry) => entry.effect === 'emergency')));
  assert.equal(moved.length, DEFAULT_DRUG_CATALOG.length - 1);
  const ctx = { chatId: 'move', chat: [], extensionSettings: {}, saveSettingsDebounced() {} };
  const settings = state.getSettings(ctx);
  settings.reproductiveSettings = { condomReliability: 0.5, pillReliability: 0.7, emergencyEffectiveness: 0.8 };
  settings.drugCatalog = null;
  const next = state.getSettings(ctx);
  assert.ok(!('pillReliability' in next.reproductiveSettings) && !('emergencyEffectiveness' in next.reproductiveSettings));
  assert.equal(next.reproductiveSettings.condomReliability, 0.5);
  assert.ok(next.drugCatalog.some((item) => item.reliability === 0.7));
  const card = sanitizeCardSettings({ version: 1, reproductiveSettings: { emergencyEffectiveness: 0.4 } });
  assert.ok(card.drugCatalog.some((item) => item.reliability === 0.4));
});

test('预设与卡片都保住可靠度', () => {
  for (const { id, drugs } of WORLD_PRESETS) {
    const applied = applyDrugCatalogPreset(null, id, { mode: 'replace' });
    const card = sanitizeCardSettings({ version: 1, drugCatalog: applied });
    if (drugs.length) assert.deepEqual(card.drugCatalog.map((item) => item.reliability), drugs.map((item) => item.reliability), id);
    for (const item of drugs) assert.ok(getDrugReliability(item) > 0, `${id} ${item.name}`);
  }
});
