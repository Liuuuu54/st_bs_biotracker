import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { setCalendarProvider } from '../scripts/calendar.js';
import { canonicalizeRaceName } from '../scripts/race_config.js';
import { countPouchedEggs, getEggHatchMinute, getEggIncubatedDays, getEggMembrane, isSexSetByHeat, listRescueStates } from '../scripts/egg_incubation.js';
import { getChatState, getSettings, recordChatStateSnapshot, restoreChatStateFromSnapshot } from '../scripts/state.js';
import { CHAT_STATE_SCHEMA_VERSION, migrateCharacters } from '../scripts/state_migration.js';
import { setRoutineFetalEventsEnabled } from '../scripts/tools.js';
import { DAY, calendar, carrier, chatWith, egg, eggOf, fetus, near, ok, pass, person, profile, reload } from './helpers_182.mjs';

afterEach(() => { setCalendarProvider(null); setRoutineFetalEventsEnabled(true); });
const care = (site, over = {}) => ({ site, holder: null, heat: null, ...over });

/** 一份 v27 存档：此刻是第 12 天，蛋上次结清在第 0 天 */
function oldSave() {
  setRoutineFetalEventsEnabled(false);
  const mother = person('凛', { race: '甲壳族x人类', bloodline: { 甲壳族: 0.5, 人类: 0.5 }, pouch: true }, {
    wardrobe: { enabled: true, items: [{ id: 1, name: '毛呢大衣', note: '灰', slot: 'main', fitProfile: { masking: 'high', support: 'strong', capacity: 'stretch', convenience: 'inconvenient' } },
      { id: 2, name: '托腹带', note: '', slot: 'accessory', category: 'support', effects: ['support_up', 'convenience_down', 'capacity_up'] }] },
    outfit: { mainItemId: 1, accessoryItemIds: [2], transientItems: [], wearState: '敞开', pregFit: null },
    hatchingEggs: [
      egg('env', { hatchDays: 60, sexRoll: 50, care: care('environment', { heat: 'hot' }) }),
      egg('pouch', { hatchDays: 60, sexRoll: 50, shellIntegrity: 0.3, care: care('pouch', { heat: 'cool' }) }),
      egg('broken', { breach: true, membrane: 0, incubatedDays: 21, members: [{ embryoId: 1, race: '龟族', health: 50, reserve: 0.78, rescue: { settledAt: 11 * DAY, gained: 0 } }], care: care('pouch') }),
    ],
  });
  const chat = chatWith([mother, carrier('鳞', 100, [fetus(1, { gender: '男' })], { race: '蚊族' })], { minutesPassed: 12 * DAY });
  chat.sires.岳 = { name: '岳', race: '蚊族', bloodline: { 蚊族: 1 } };
  chat.schemaVersion = 27;
  return chat;
}
function load(chat) {
  const ctx = { chatId: 'v28', chat: [{ is_user: false, name: 'N', mes: '旅途中。' }], characters: [], name1: 'U', name2: 'N', extensionSettings: {}, saveSettingsDebounced() {} };
  const settings = getSettings(ctx);
  settings.chatStates.v28 = chat;
  return { ctx, settings, chat: getChatState(ctx, settings) };
}

test('v27 → v28：袋孵旧尾段照 1.5 倍与旧耗膜结清，之后才套新倍率；代孵蛋清掉自带冷热，环境孵保留', () => {
  setCalendarProvider(() => calendar([[1, 'mild']]));
  const { chat } = load(oldSave());
  assert.equal(chat.schemaVersion, CHAT_STATE_SCHEMA_VERSION);
  const now = 12 * DAY;
  near(getEggIncubatedDays(eggOf(chat, 'env'), now), 12);
  assert.equal(eggOf(chat, 'env').care.heat, 'hot');
  const pouch = eggOf(chat, 'pouch');
  near(pouch.incubatedDays, 18);
  assert.equal(pouch.settledAtMinute, now);
  assert.equal(pouch.care.heat, null);
  near(getEggMembrane(pouch, now), 1 - 1.5 * 0.6 ** 2 * 0.7 * 18 / 60);
  assert.equal(getEggHatchMinute(pouch), now + 21 * DAY, '剩 42 天进度，两倍速');
  assert.deepEqual(pouch.incubation, { caregivers: [], partial: true, sinceMinute: now });
  // 旧规则：袋孵也看蛋上的冷，打五折；到此刻还没进窗口
  near(pouch.heat?.cool || 0, 0);
  const [rescue] = eggOf(chat, 'broken').members;
  near(rescue.rescue.gained, Math.min(1.5, (0.8 - 0.7) * 30));
  assert.equal(listRescueStates(eggOf(chat, 'broken'), now)[0].inCare, true);
  assert.equal(countPouchedEggs(chat.characters, '凛'), 2);
  assert.equal(chat.nests, undefined);
});

test('感温窗内的旧尾段照旧规则累计：蛋上的冷优先、打五折', () => {
  const characters = oldSave().characters;
  setCalendarProvider(() => calendar([[1, 'hot']]));
  migrateCharacters(characters, 27, { minutesPassed: 20 * DAY });
  const pouch = characters.凛.profile.hatchingEggs[1];
  near(pouch.incubatedDays, 30);
  near(pouch.heat.cool, 10 * DAY * 0.5);
  near(pouch.heat.hot, 0);
});

test('衣物换新键，旧键不留；既有胎儿保留原性别规则；改名依名称表', () => {
  const { chat } = load(oldSave());
  const { wardrobe } = profile(chat, '凛');
  const coat = wardrobe.items.find((item) => item.id === 1);
  assert.deepEqual(coat.fitProfile, { masking: 'high', capacity: 'stretch', warmth: 'warm', access: 'hard' });
  assert.deepEqual([wardrobe.items.find((item) => item.id === 2).category, wardrobe.items.find((item) => item.id === 2).effects], ['waist', ['access_down', 'capacity_up']]);
  assert.doesNotMatch(JSON.stringify(profile(chat, '凛')), /convenience|support/);
  const unborn = profile(chat, '鳞').pregnant.fetuses[0];
  assert.equal(unborn.sexFixed, true);
  assert.equal(isSexSetByHeat(unborn), false);
  pass(chat, 30 * DAY);
  assert.equal(profile(chat, '鳞').pregnant.fetuses[0].thermalSex, undefined);
  assert.equal(profile(chat, '凛').base.race, `${canonicalizeRaceName('甲壳族')}x人类`);
  assert.equal(profile(chat, '鳞').base.race, canonicalizeRaceName('蚊族'));
  assert.equal(chat.sires.岳.race, canonicalizeRaceName('蚊族'));
});

test('再载入一次不变；快照各照自己的分钟结清，还原后推进与本体一致', () => {
  setCalendarProvider(() => calendar([[1, 'cool']]));
  const old = oldSave();
  old.minutesPassed = 6 * DAY;
  const ctx = { chatId: 'v28', chat: [{ name: 'N', is_user: false, mes: '旅途中。' }] };
  recordChatStateSnapshot(ctx, old, { messageCount: 1, reason: '第六天' });
  old.minutesPassed = 12 * DAY;
  const { chat } = load(reload(old));
  const once = reload(chat);
  assert.deepEqual(reload(load(reload(chat)).chat).characters, once.characters);
  const back = reload(chat);
  restoreChatStateFromSnapshot(back, back.snapshots[0]);
  assert.equal(back.minutesPassed, 6 * DAY);
  near(eggOf(back, 'pouch').incubatedDays, 9);
  assert.equal(eggOf(back, 'pouch').incubation.sinceMinute, 6 * DAY);
});

test('停用的身体档一起迁移', () => {
  const old = oldSave();
  old.dormant = { characters: { 旧: reload(old.characters.凛) }, sires: {} };
  const { chat } = load(old);
  near(chat.dormant.characters.旧.profile.hatchingEggs[1].incubatedDays, 18);
  assert.equal(chat.dormant.characters.旧.profile.hatchingEggs[1].care.heat, null);
});
