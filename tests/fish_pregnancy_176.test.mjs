// 1.7.6 怪鱼类改卵生：旧档（含快照、滞育胚胎）里已经怀上的照旧胚型怀完，新受孕才用新设定。
import assert from 'node:assert/strict';
import test, { afterEach } from 'node:test';

import * as state from '../scripts/state.js';
import { migrateCharacters } from '../scripts/state_migration.js';
import { getEmbryoTypeByRace, setRacePhysiologyOverrides } from '../scripts/race_config.js';
import { applyToolCall, getFetusGrowthShape, getFetusMilkAdaptation } from '../scripts/tools.js';
import { buildMainFlowPrompt, buildTrackerPayload } from '../scripts/tracker.js';
import { P, fetus, setup } from './v175_gestation_samples.mjs';

afterEach(() => setRacePhysiologyOverrides({}));
const fish = (id, over = {}) => fetus(id, { race: '怪鱼类-鲤', bloodline: { 怪鱼类: 1 }, embryoType: '卵胎生', ...over });
const old = (fetuses, race = '人类') => {
  const cs = setup(fetuses, { days: 120, race });
  migrateCharacters(cs.characters, 25);
  return cs;
};

test('旧孕程：胚型、生长型、孕速、器官与母体适应照旧；重跑不变；新受孕才是卵生', () => {
  const cs = setup([fish(1)], { days: 120, race: '怪鱼类' });
  const speed = state.getGestationEffectiveSpeed(P(cs));
  const organs = structuredClone(P(cs).pregnant.nutrients);
  migrateCharacters(cs.characters, 25);
  const [kept] = P(cs).pregnant.fetuses;
  assert.equal(kept.embryoType, '卵胎生');
  assert.equal(getFetusGrowthShape(P(cs), kept), 'even');
  assert.equal(getFetusMilkAdaptation(P(cs), kept).tier, 'pure');
  assert.equal(state.getGestationEffectiveSpeed(P(cs)), speed);
  assert.deepEqual(P(cs).pregnant.nutrients, organs);
  const once = structuredClone(cs.characters);
  migrateCharacters(cs.characters, 25);
  assert.deepEqual(structuredClone(cs.characters), once);
  assert.equal(getEmbryoTypeByRace('怪鱼类'), '卵生');
  assert.equal(getFetusGrowthShape(P(cs), fish(2, { embryoType: '卵生' })), 'early');
  applyToolCall(cs, { name: 'bsPassedTime', arguments: { hour: 48 } });
  assert.equal(P(cs).pregnant.fetuses[0].embryoType, '卵胎生');
  assert.equal(P(cs).pregnant.fetuses[0].keptGrowthShape, 'even');
});

test('别族的胎不动；混血看主血统；滞育胚胎一起保留', () => {
  const cs = setup([fetus(1), fish(2, { race: '怪鱼类x人类', bloodline: { 怪鱼类: 0.75, 人类: 0.25 } }), fetus(3, { race: '怪鱼类x人类', bloodline: { 怪鱼类: 0.25, 人类: 0.75 } })], { days: 120 });
  P(cs).base.dormantEmbryos = [{ fetus: fish(9), mode: 'x' }];
  migrateCharacters(cs.characters, 25);
  assert.deepEqual(P(cs).pregnant.fetuses.map((f) => f.keptGrowthShape), [undefined, 'even', undefined]);
  assert.equal(P(cs).base.dormantEmbryos[0].fetus.keptGrowthShape, 'even');
  assert.ok(P(cs).pregnant.fetuses.every((f) => !f.keptMotherOvovivi), '母亲不是怪鱼类');
});

test('自订过怪鱼类胚型或生长型的照自订', () => {
  setRacePhysiologyOverrides({ 怪鱼类: { fetalGrowthShape: 'late' } });
  const cs = old([fish(1)]);
  assert.equal(P(cs).pregnant.fetuses[0].keptGrowthShape, undefined);
  assert.equal(getFetusGrowthShape(P(cs), P(cs).pregnant.fetuses[0]), 'late');
  setRacePhysiologyOverrides({ 怪鱼类: { embryoType: '胎生' } });
  const custom = old([fish(1)]);
  assert.equal(P(custom).pregnant.fetuses[0].keptGrowthShape, undefined);
});

test('整份旧档载入：本体与楼层快照的旧孕程都保留；内部栏位不进提示词', () => {
  const ctx = { chatId: 'fish', chat: [], name1: 'User', extensionSettings: {}, characters: [], getCurrentChatId() { return 'fish'; }, saveSettings() {}, saveSettingsDebounced() {} };
  const chat = state.getChatState(ctx, state.getSettings(ctx));
  chat.initialized = true;
  chat.characters = setup([fish(1)], { days: 120, race: '怪鱼类' }).characters;
  chat.dormant = { characters: { B: setup([fish(1)], { days: 60, race: '怪鱼类' }).characters.A }, sires: {} };
  ctx.chat = [{ mes: '一', is_user: false }];
  state.recordChatStateSnapshot(ctx, chat, { reason: 'test' });
  chat.schemaVersion = 25;
  const reload = { ...ctx, extensionSettings: JSON.parse(JSON.stringify(ctx.extensionSettings)) };
  const settings = state.getSettings(reload);
  const next = state.getChatState(reload, settings);
  assert.equal(P(next).pregnant.fetuses[0].keptGrowthShape, 'even');
  assert.equal(next.dormant.characters.B.profile.pregnant.fetuses[0].keptGrowthShape, 'even');
  assert.match(JSON.stringify(next.snapshots), /"keptGrowthShape":"even"/);
  for (const text of [JSON.stringify(buildTrackerPayload(reload, settings, 'manual').existing_state), buildMainFlowPrompt(reload, settings)]) {
    assert.doesNotMatch(text, /keptGrowthShape|keptMotherOvovivi/);
  }
});
