import test from 'node:test';
import assert from 'node:assert/strict';
import { describeClothing, isWearOpened, normalizeWardrobeItem } from '../scripts/wardrobe_config.js';
import { describeOutfitClimate, setRoutineFetalEventsEnabled } from '../scripts/tools.js';
import { getChatState, getSettings } from '../scripts/state.js';
import { buildTrackerPayload } from '../scripts/tracker.js';
import { chatWith, egg, near, ok, pass, person, profile, runSteps, DAY, member } from './helpers_182.mjs';
import { resolveEgg, settleEgg, startRescue } from '../scripts/egg_incubation.js';

setRoutineFetalEventsEnabled(false);
const main = (fitProfile, over = {}) => normalizeWardrobeItem({ id: 1, name: '衣', note: '', slot: 'main', fitProfile, ...over });
const extra = (id, effects, over = {}) => normalizeWardrobeItem({ id, name: '配件', note: '', slot: 'accessory', category: 'outerwear', effects, ...over });

test('旧键换新键：有效的新值优先，同维度去重后才套两项上限，重复规范化不变', () => {
  const item = main({ masking: 'low', capacity: 'tight', convenience: 'convenient', access: 'hard' });
  assert.equal(item.fitProfile.access, 'hard');
  assert.equal(main({ convenience: 'inconvenient' }).fitProfile.access, 'hard');
  assert.equal(main({ convenience: 'convenient', access: '乱写' }).fitProfile.access, 'easy');
  assert.deepEqual(extra(2, ['support_up', 'convenience_up', 'access_down', 'warmth_up', 'masking_up']).effects, ['access_down', 'warmth_up']);
  for (const value of [item, extra(3, ['convenience_down'], { category: 'support' })]) assert.deepEqual(normalizeWardrobeItem(value), value);
  for (const [name, warmth] of [['薄纱裙', 'light'], ['背心', 'light'], ['泳衣', 'light'], ['毛衣', 'warm'], ['大衣', 'warm'], ['厚袍', 'warm'], ['衬衫', 'normal']]) assert.equal(main({}, { name }).fitProfile.warmth, warmth, name);
});

test('漏风：撑开与掀起都扣，合计有上限；否定写法不算掀开', () => {
  const coat = main({ capacity: 'fitted', warmth: 'warm', access: 'normal' });
  const at = (bellySize, wearState = '整齐', items = [coat]) => describeClothing({ items, bellySize, wearState }).thermal;
  assert.deepEqual([at(0).effectiveWarmth, at(0).drafty], [3, false]);
  near(at(5).draftPenalty, 0.5); assert.equal(at(5).drafty, false);
  near(at(9).effectiveWarmth, 2); assert.equal(at(9).drafty, true);
  near(at(0, '衣襟敞开').draftPenalty, 0.8);
  near(at(9, '掀起衣摆').draftPenalty, 1.5);
  for (const text of ['未解扣', '没有掀起', '沒敞開', '不解开']) assert.equal(isWearOpened(text), false, text);
  for (const text of ['半脱', '半褪', '解開扣子', '撩起裙摆']) assert.equal(isWearOpened(text), true, text);
  assert.equal(at(7.2).highBellyHeat, true); assert.equal(at(7.1).highBellyHeat, false);
  assert.equal(at(99).bellyHeat, 1.2);
});

test('掀解：孕肚大或容身爆表只扣一级；全裸零保暖；衣着不明不当成裸体', () => {
  const level = (access, bellySize, capacity = 'loose') => describeClothing({ items: [main({ access, capacity })], bellySize }).access.level;
  assert.equal(level('normal', 5), 2);
  assert.equal(level('normal', 6), 1);
  assert.equal(level('normal', 9, 'tight'), 1);
  assert.equal(level('hard', 9, 'tight'), 0);
  assert.equal(level('easy', 9), 3);
  const nude = describeClothing({ items: [normalizeWardrobeItem({ id: 0, name: '全裸', slot: 'main' })], bellySize: 0 });
  assert.deepEqual([nude.thermal.known, nude.thermal.effectiveWarmth, nude.access.level], [true, 0, 3]);
  assert.equal(describeClothing().thermal.known, false);
  assert.equal(describeClothing({ items: [extra(2, ['warmth_up'])] }).thermal.effectiveWarmth, null);
});

test('非孕角色也有衣着摘要；热天厚袍难解；提示词只写事实、不带内部栏位', () => {
  const ctx = { chatId: 'climate', chat: [{ is_user: false, name: 'N', mes: '旅途中。' }], characters: [], name1: 'U', name2: 'N', extensionSettings: {}, saveSettingsDebounced() {} };
  const settings = getSettings(ctx);
  const chat = getChatState(ctx, settings);
  chat.characters.雪 = person('雪', { race: '雪族' });
  ok(chat, 'bsChangeOutfit', { female: '雪', main: { name: '厚袍', note: '', fitProfile: { masking: 'high', capacity: 'loose', warmth: 'warm', access: 'hard' } } });
  ok(chat, 'bsUpdateCharacterStatus', { female: '雪', options: { envHeat: 'hot' } });
  const climate = describeOutfitClimate(chat, '雪');
  assert.equal(climate.access.hardToVent, true);
  assert.equal(climate.thermal.heat, 'hot');
  const view = buildTrackerPayload(ctx, settings).existing_state.雪.profile;
  assert.match(view.environment, /^热（剧情设定/);
  assert.match(view.outfit.climate, /保暖足够.*不易临时解扣散热/);
  assert.equal(view.envHeat, undefined);
  assert.equal(view.envHeatUntilMinute, undefined);
});

test('共壳一名早孵、一名保育：破膜前时数共享，待决不算，保育只记那一名', () => {
  const pouch = (holder) => ({ site: 'pouch', holder, heat: null });
  const strong = member(1, { health: 100, reserve: 1 });
  const weak = member(2, { health: 0, reserve: 0 });
  // 进度 85%：强的可以离壳，弱的差一成
  const item = egg('t', { incubatedDays: 85, hatchDays: 100, membrane: 0, shellIntegrity: 0, members: [strong, weak], settledAtMinute: 0, incubation: { caregivers: [{ name: '岳', broodMinutes: 3 * DAY, pouchMinutes: 0 }] } });
  const broke = resolveEgg(item, 5 * DAY, '凛');
  assert.deepEqual(broke.hatched[0].incubation.caregivers, [{ name: '岳', broodDays: 3, pouchDays: 0 }]);
  const settled = settleEgg(broke.egg, 5 * DAY, null, { owner: '凛' });
  const cared = { ...settled, care: pouch('澄'), members: settled.members.map((one) => startRescue(one, 5 * DAY)) };
  const done = resolveEgg(cared, 90 * DAY, '凛');
  const [baby] = done.hatched;
  assert.equal(baby.incubation.caregivers.length, 2);
  near(baby.incubation.caregivers[1].pouchDays, (baby.at - 5 * DAY) / DAY);
  assert.equal(baby.incubation.hatchedBy, '澄');
});

test('30 天的蛋只推时间：环境孵第 30 天、袋孵第 15 天自动破壳，子女只登记一次；跨十年快转不拖慢', () => {
  const make = (site) => () => { const chat = chatWith([person('凛', { pouch: true })]); profile(chat, '凛').hatchingEggs = [egg('a', site ? { care: { site, holder: null, heat: null } } : {})]; return chat; };
  for (const [site, days] of [[null, 30], ['pouch', 15]]) {
    const chat = runSteps(make(site), days * DAY - 1, [DAY]);
    assert.equal(profile(chat, '凛').children.length, 0);
    pass(chat, 1);
    assert.equal(profile(chat, '凛').children.length, 1);
    pass(chat, 3 * DAY);
    assert.equal(profile(chat, '凛').children.length, 1);
  }
  const started = performance.now();
  pass(make('pouch')(), 3650 * DAY);
  assert.ok(performance.now() - started < 5000);
});
