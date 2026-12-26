import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeCalendar, setCalendarProvider } from '../scripts/calendar.js';
import { countPouchedEggs, getEggHatchMinute, getEggIncubatedDays, getEggRemainingDays } from '../scripts/egg_incubation.js';
import { getPouchView } from '../scripts/belly_pouch.js';
import { getChatState, getSettings } from '../scripts/state.js';
import { getOrganOfFetus, reconcileNourishment } from '../scripts/nourishment.js';
import { buildMainFlowPrompt, buildTrackerPayload } from '../scripts/tracker.js';
import { applyToolCall, reconcileEggCare, setRoutineFetalEventsEnabled } from '../scripts/tools.js';

const DAY = 1440;
const random = Math.random;
afterEach(() => { Math.random = random; setCalendarProvider(null); setRoutineFetalEventsEnabled(true); });
const reload = (chat) => JSON.parse(JSON.stringify(chat));
const call = (chat, args, name = 'bsIncubateEgg') => applyToolCall(chat, { name, arguments: args });
const ok = (chat, args, name) => { const r = call(chat, args, name); assert.ok(r.applied, r.message); return r; };
const pass = (chat, day) => ok(chat, { minute: Math.round(day * DAY) }, 'bsPassedTime');
const eggs = (chat, name = '凛') => chat.characters[name].profile.hatchingEggs || [];
const season = (heat) => setCalendarProvider(() => normalizeCalendar({ mode: 'custom', months: [400], start: { year: 1, month: 1, day: 1 }, seasons: [{ name: '季', month: 1, day: 1, heat }] }));

const woman = (name, base = {}, fetuses = []) => ({ name, initialized: true, profile: {
  base: { race: '人类', stage: fetuses.length ? '孕晚期' : '卵泡期', days: 0, age: 24, isHere: true, vitality: 100, vitalityLevel: 4, psyStress: 0, psyStressLevel: 4, uterinePressure: 0, eggs: 0, sperms: [], ...base },
  pregnant: { pregnantDays: fetuses.length ? 270 : 0, effectivePregnantDays: fetuses.length ? 270 : 0, fetusesCount: fetuses.length, fetuses, prenatalCare: 'normal', pregnancyKey: `key-${name}` },
  bio: { gestationSpeciesSpeed: 1, breedTolerance: 1, birthDifficulty: 1 }, belief: { pregnancyBelief: 'convinced' },
  experience: {}, immune: { metabolism: true }, metabolism: {}, cooldown: {}, skills: [], talents: [], children: [], notify: {},
} });

/** 凛产下 count 颗蛋；澄有育儿袋 */
function setup({ count = 2, race = '龟族', base = {} } = {}) {
  Math.random = () => 0.99;
  setRoutineFetalEventsEnabled(false);
  const ctx = { chatId: 'eggs', chat: [{ is_user: false, name: 'N', mes: '旅途中。' }], characters: [], name1: 'U', name2: 'N', extensionSettings: {}, saveSettingsDebounced() {} };
  const settings = getSettings(ctx);
  const chat = getChatState(ctx, settings);
  const fetuses = Array.from({ length: count }, (_, i) => ({ embryoId: i + 1, embryoType: '卵生', weight: 1, health: 50, amnionDurability: 100, conceivedAtDays: 0,
    race, fathers: '父', fatherRace: race, gender: '女', tags: [], fusionCheckedWith: [], tendencyAngle: 0 }));
  chat.characters.凛 = woman('凛', base, fetuses);
  chat.characters.澄 = woman('澄', { pouch: true });
  const p = chat.characters.凛.profile;
  reconcileNourishment(p);
  for (const f of p.pregnant.fetuses) Object.assign(getOrganOfFetus(p.pregnant, f), { reserve: 0.9, integrity: 0.9 });
  ok(chat, { female: '凛', mode: 'surgical' }, 'bsChildbirth');
  assert.equal(eggs(chat).length, count);
  return { chat, ctx, settings };
}

test('计划的双蛋案例：凛的两颗蛋交一颗给澄袋孵，袋孵的先破壳，孩子都记在凛名下', () => {
  const { chat } = setup();
  const [kept, given] = eggs(chat).map((egg) => egg.id);
  pass(chat, 11);
  assert.match(ok(chat, { eggIds: [given], site: 'pouch', holder: '澄' }).message, /澄袋孵，约剩 45 天/);
  assert.equal(countPouchedEggs(chat.characters, '澄'), 1);
  assert.deepEqual(eggs(chat).map((egg) => Math.round(getEggRemainingDays(egg, chat.minutesPassed))), [90, 45]);
  pass(chat, 44.9);
  assert.equal(chat.characters.凛.profile.children.length, 0);
  pass(chat, 0.1);
  assert.equal(chat.characters.凛.profile.children.length, 1);
  assert.deepEqual(eggs(chat).map((egg) => egg.id), [kept]);
  assert.equal(chat.characters.澄.profile.children.length, 0);
  pass(chat, 45);
  assert.equal(chat.characters.凛.profile.children.length, 2);
});

test('反复交接不重算进度；逐日读档与跳时同一分钟破壳', () => {
  const run = (step) => {
    let { chat } = setup({ count: 1 });
    const [{ id }] = eggs(chat);
    const go = (days) => { const end = chat.minutesPassed + days * DAY; while (chat.minutesPassed < end) { pass(chat, Math.min(step, (end - chat.minutesPassed) / DAY)); chat = reload(chat); } };
    go(10); ok(chat, { eggIds: [id], site: 'pouch', holder: '澄' });
    assert.equal(call(chat, { eggIds: [id], site: 'pouch', holder: '澄' }).applied, false, '重复委托不动');
    go(10); ok(chat, { eggIds: [id], site: 'brood' });
    go(10); ok(chat, { eggIds: [id], site: 'environment', heat: 'hot' });
    assert.ok(Math.abs(getEggIncubatedDays(eggs(chat)[0], chat.minutesPassed) - 40) < 1e-9);
    return [getEggHatchMinute(eggs(chat)[0]) - chat.minutesPassed, eggs(chat)[0].heat];
  };
  const jump = run(10);
  assert.equal(jump[0], 61 * DAY);
  assert.deepEqual(run(1), jump);
});

test('全程袋孵 101 天只要一半；抱孵与环境孵同速', () => {
  const { chat } = setup();
  const [a, b] = eggs(chat).map((egg) => egg.id);
  ok(chat, { eggIds: [a], site: 'pouch', holder: '澄' });
  ok(chat, { eggIds: [b], site: 'brood', holder: '澄' });
  const [pouched, brooded] = eggs(chat);
  assert.ok(Math.abs(getEggRemainingDays(pouched, chat.minutesPassed) - 101 / 2) < 0.001);
  assert.equal(getEggRemainingDays(brooded, chat.minutesPassed), 101);
});

test('冷热：环境全额、抱孵袋孵减半，指定的盖过季节，不给 heat 就回到跟季节', () => {
  const window = 101 * DAY / 3;
  const cool = (args, heat = 'cool') => {
    season(heat);
    const { chat } = setup({ count: 1 });
    const [{ id }] = eggs(chat);
    if (args) ok(chat, { eggIds: [id], ...args });
    pass(chat, getEggRemainingDays(eggs(chat)[0], chat.minutesPassed) - 0.1);
    const seen = eggs(chat)[0].heat;
    return [seen.cool, seen.hot].map((value) => Math.round(value / window * 100) / 100);
  };
  assert.deepEqual(cool(null), [1, 0]);
  assert.deepEqual(cool({ site: 'pouch', holder: '澄' }), [0.5, 0]);
  assert.deepEqual(cool({ site: 'brood' }), [0.5, 0]);
  assert.deepEqual(cool({ heat: 'hot' }), [0, 1]);
  assert.deepEqual(cool({ heat: 'cool' }, 'hot'), [1, 0]);
  season('cool');
  const { chat } = setup({ count: 1 });
  const [{ id }] = eggs(chat);
  ok(chat, { eggIds: [id], heat: 'hot' });
  ok(chat, { eggIds: [id], site: 'environment' });
  assert.equal(eggs(chat)[0].care.heat, null);
});

test('不成立的要求整批不改，并说明原因', () => {
  const { chat } = setup();
  const [a] = eggs(chat).map((egg) => egg.id);
  const before = structuredClone(eggs(chat));
  for (const [args, reason] of [
    [{ site: 'pouch' }, /eggIds/], [{ eggIds: [a] }, /至少给一项/], [{ eggIds: [a, '没有'], site: 'brood' }, /找不到/],
    [{ eggIds: [a], site: 'pouch' }, /凛没有育儿袋/], [{ eggIds: [a], site: 'brood', holder: '路人' }, /不在追踪名单/],
    [{ eggIds: [a], site: 'environment', holder: '澄' }, /没有孵化者/], [{ eggIds: [a], holder: '澄' }, /没有孵化者/],
    [{ eggIds: [a], site: '巢' }, /site/], [{ eggIds: [a], heat: '热' }, /heat/],
  ]) {
    const result = call(chat, args);
    assert.equal(result.applied, false);
    assert.match(result.message, reason);
    assert.deepEqual(eggs(chat), before);
  }
});

test('孵化者注销或失去育儿袋：先结清、退回环境孵、通知一次，蛋不丢', () => {
  for (const lose of [(chat) => { delete chat.characters.澄; }, (chat) => { chat.characters.澄.profile.base.pouch = false; }]) {
    const { chat } = setup();
    const ids = eggs(chat).map((egg) => egg.id);
    ok(chat, { eggIds: ids, site: 'pouch', holder: '澄' });
    pass(chat, 10);
    lose(chat);
    pass(chat, 10);
    assert.deepEqual(eggs(chat).map((egg) => [egg.care.site, Math.round(getEggIncubatedDays(egg, chat.minutesPassed) * 1000) / 1000]), [['environment', 30], ['environment', 30]]);
    const again = structuredClone(eggs(chat));
    reconcileEggCare(chat);
    assert.deepEqual(eggs(chat), again);
  }
});

test('精方也能抱孵；母体恢复结束、再孕都不影响委托', () => {
  const { chat } = setup({ count: 1 });
  chat.sires = { 岳: { name: '岳', race: '人类', isHere: true } };
  const [{ id }] = eggs(chat);
  ok(chat, { eggIds: [id], site: 'brood', holder: '岳' });
  ok(chat, { female: '凛', stage: '月经期' }, 'bsSetMenstrualPhases');
  assert.equal(eggs(chat)[0].care.holder, '岳');
  assert.equal(call(chat, { eggIds: [id], site: 'pouch', holder: '岳' }).applied, false);
});

test('甲壳族有袋时产后自己袋孵，关掉育儿袋照常环境孵；其他有袋种族预设环境孵', () => {
  const site = (base) => { const { chat } = setup({ count: 1, race: '甲壳族', base }); return [eggs(chat)[0].care?.site ?? 'environment', countPouchedEggs(chat.characters, '凛')]; };
  assert.deepEqual(site({ race: '甲壳族' }), ['pouch', 1]);
  assert.deepEqual(site({ race: '甲壳族', pouch: false }), ['environment', 0]);
  assert.deepEqual(site({ race: '足具虫族' }), ['pouch', 1]);
  assert.deepEqual(site({ race: '奇美拉' }), ['environment', 0]);
});

test('袋里的蛋照实际由谁带着；自己的幼体不会被代孵的蛋盖掉', () => {
  const young = { race: '袋兽族', stage: '产后恢复', pouchBrood: { count: 1, kind: 'fetus' } };
  assert.deepEqual(getPouchView(young, 2), { brood: young.pouchBrood, eggs: 2 });
  assert.deepEqual(getPouchView({ pouch: true, stage: '卵泡期' }, 2), { brood: { count: 2, kind: 'egg' } });
  assert.deepEqual(getPouchView({ race: '奇美拉', stage: '产后恢复', pouchBrood: { count: 2, kind: 'egg' } }, 0), { brood: null });
  assert.equal(getPouchView({ pouch: false }, 2), null);
});

test('提示词：有待孵蛋才给工具与编号；主线只写由谁孵', () => {
  const { chat, ctx, settings } = setup();
  const names = () => buildTrackerPayload(ctx, settings).available_tools.map((tool) => tool.name);
  assert.ok(names().includes('bsIncubateEgg') && names().includes('bsTransferEgg'));
  const [id] = eggs(chat).map((egg) => egg.id);
  assert.match(call(chat, { eggIds: [id], site: 'pouch', holder: '澄', heat: 'cool' }).message, /envHeat/, '袋孵不再收蛋自己的冷热');
  ok(chat, { eggIds: [id], site: 'pouch', holder: '澄' });
  chat.characters.凛.profile.base.isHere = false;
  const state = buildTrackerPayload(ctx, settings).existing_state;
  assert.deepEqual(state.凛.profile.hatchingEggList[0], { id, race: '龟族', care: '澄袋孵', shell: '90%', daysLeft: 51 });
  assert.match(state.澄.profile.base.pouch, /袋里有 1 颗蛋/);
  chat.characters.凛.profile.base.isHere = true;
  const main = buildMainFlowPrompt(ctx, settings);
  assert.match(main, /待孵蛋2枚（1胎、1胎）；澄袋孵1枚/);
  assert.doesNotMatch(main, /hatchingEggList|egg-key/);
  delete chat.characters.凛.profile.hatchingEggs;
  assert.ok(!names().includes('bsIncubateEgg') && !names().includes('bsTransferEgg'));
});
