// 1.8.2 袋内育幼、代育与 Transfer 扩充（L01～L09）
import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { POUCH_DEFAULT_RACES } from '../scripts/belly_pouch.js';
import { countPouchedEggs, getEggCare } from '../scripts/egg_incubation.js';
import { extractJson } from '../scripts/api.js';
import { readNativeToolCalls } from '../scripts/native_tools.js';
import { getPouchDays, listPouchedChildren, summarizePouchedYoung } from '../scripts/pouch_care.js';
import { ALL_BUILTIN_RACES, getEmbryoTypeByRace } from '../scripts/race_config.js';
import { TOOL_DEFINITIONS } from '../scripts/prompts/tool_definitions.js';
import * as state from '../scripts/state.js';
import { describeUnregisterLoss, removePersonFromEggs, renamePersonInEggs, setRoutineFetalEventsEnabled } from '../scripts/tools.js';
import { buildMainFlowPrompt, buildTrackerPayload, normalizeTrackerCall } from '../scripts/tracker.js';
import { DAY, call, carrier, chatWith, egg, eggOf, fetus, near, ok, pass, person, profile, reload } from './helpers_182.mjs';

const random = Math.random;
const host = globalThis.SillyTavern;
afterEach(() => { Math.random = random; globalThis.SillyTavern = host; setRoutineFetalEventsEnabled(true); });

/** 照规划 §10.2 抄一份，不从程式读；null 是纯卵生 */
const TABLE = { 袋兽族: 168, 虾蟹族: null, 宝箱怪: null, 足具虫族: null, 海马族: 28, 阳螺: 28, 单卡拉比族: 11, 寄木族: 25, 狮鹫: 227, 斯芬克斯: 224, 奇美拉: 202, 枭熊: 168, 麒麟: 308, 白泽: 336,
  帝江: 112, 鵺: 118, 貔貅: 182, 景天族: 101, 摩羯: 123, 獬豸: 190, 阿米特: 168, 史萊姆: 7, 菌毒族: 14, 奈米丛族: 8, 修格斯: 22, 太岁: 7, 黑森幼体: 17, 飞天水螅: 34 };

const childrenOf = (chat, name) => profile(chat, name).children;
const care = (chat, id) => Object.values(chat.characters).flatMap((item) => item.profile.children || []).find((child) => child.id === id)?.pouchCare;
const move = (chat, childIds, name, over = {}) => call(chat, 'bsTransferEgg', { childIds, destination: { type: 'pouch', name }, ...over });
const daysBy = (chat, id) => Object.fromEntries(care(chat, id).caregivers.map((row) => [row.name, row.minutes / DAY]));

/** 霜怀着 fetuses，悠是有袋的史莱姆，岳只登记精方 */
function expecting(fetuses = [{}], { base = {}, days = 280, race = '袋兽族', embryoType = '胎生' } = {}) {
  let turn = 0;
  Math.random = () => 0.99 + (turn++ % 9000) / 1e6; // 固定偏大，但每次不同，孩子的 id 才不会撞
  setRoutineFetalEventsEnabled(false);
  const chat = chatWith([carrier('霜', days, fetuses.map((over, i) => fetus(i + 1, { embryoType, race, fatherRace: race, fathers: '岳', ...over })), { race, ...base }), person('悠', { race: '史萊姆', age: 3 }), person('凛')]);
  chat.sires.岳 = { name: '岳', race: '袋兽族', isHere: true };
  return chat;
}
const born = (...args) => { const chat = expecting(...args); ok(chat, 'bsChildbirth', { female: '霜', mode: 'surgical' }); return { chat, ids: childrenOf(chat, '霜').map((child) => child.id) }; };

test('L01 28 族逐列；混血先合算系数再折半；提前出生与照护者种族不改天数', () => {
  assert.deepEqual([...POUCH_DEFAULT_RACES].sort(), Object.keys(TABLE).sort());
  for (const [race, days] of Object.entries(TABLE)) {
    if (days === null) assert.equal(getEmbryoTypeByRace(race), '卵生', race);
    else assert.equal(getPouchDays(race, null, getEmbryoTypeByRace(race)), days, race);
  }
  // 袋兽族 3、白泽 9 各半是 6：336 → 252；若各自折半再平均也会是 252，所以另用一低一高验顺序
  assert.equal(getPouchDays('人类x白泽', { 人类: 0.5, 白泽: 0.5 }, '胎转卵生'), Math.round(168 + (56 * 5 - 168) / 2));
  for (const race of ALL_BUILTIN_RACES) { const days = getPouchDays(race); assert.ok(Number.isInteger(days) && days >= 1, race); }
});

test('L02 四种直接活产都从自己出生起算，早产不加天数；没有袋的生母不自动入袋', () => {
  for (const [race, embryoType, kind] of [['袋兽族', '胎生', 'fetus'], ['海马族', '卵胎生', 'fetus'], ['史萊姆', '不定型', 'blob']]) {
    for (const days of [280, 215]) {
      const { chat, ids: [id] } = born([{ health: 90 }], { race, embryoType, days });
      assert.ok(id, `${race} ${days}`);
      const { bornMinute, days: total, kind: got, holder, bearer, newborn } = care(chat, id);
      assert.deepEqual([bornMinute, total, got, holder, bearer, newborn], [0, TABLE[race], kind, '霜', '霜', undefined], `${race} ${days}`);
    }
  }
  const { chat, ids: [id] } = born([{}], { base: { pouch: false } });
  assert.equal(care(chat, id).holder, null);
  pass(chat, 10 * DAY);
  assert.deepEqual(care(chat, id).caregivers, []);
});

test('L03 期限前一分钟还在袋、到点离袋；跨日与切段读档一样，只通知一次；同龄合并', () => {
  const run = (steps) => {
    let { chat, ids } = born([{}, {}]);
    const notices = [];
    for (const minutes of steps) {
      pass(chat, minutes);
      const text = Object.values(profile(chat, '霜').notify || {}).join('；');
      if (text.includes('离开育儿袋')) notices.push(text.match(/霜袋里的\d+名/)[0]);
      chat = reload(chat);
      if (chat.minutesPassed === 168 * DAY - 1) assert.equal(listPouchedChildren(chat.characters, '霜').length, 2);
    }
    return { left: ids.map((id) => [care(chat, id).endedAt, care(chat, id).end, daysBy(chat, id).霜]), notices, count: childrenOf(chat, '霜').length };
  };
  const once = run([400 * DAY]);
  assert.deepEqual(once, { left: [[168 * DAY, 'weaned', 168], [168 * DAY, 'weaned', 168]], notices: ['霜袋里的2名'], count: 2 });
  assert.deepEqual(run([100 * DAY, 68 * DAY - 1, 1, 30 * DAY, 202 * DAY]), once);
});

test('L03 再怀孕、冷热、母体恢复都不影响期限；哺乳与育幼不挡受孕也不改阶段推进', () => {
  const stageAfter = (inPouch) => {
    const chat = born([{}], { base: { pouch: inPouch } }).chat;
    pass(chat, 200 * DAY);
    const { stage, days } = profile(chat, '霜').base;
    return [stage, days, profile(chat, '霜').base.dormantEmbryos];
  };
  assert.deepEqual(stageAfter(true), stageAfter(false));
  const { chat, ids: [id] } = born();
  ok(chat, 'bsUpdateCharacterStatus', { female: '霜', options: { envHeat: 'cool' } });
  Object.assign(profile(chat, '霜').base, { stage: '孕早期', days: 0 });
  pass(chat, 167 * DAY);
  assert.equal(care(chat, id).holder, '霜');
  pass(chat, DAY);
  assert.equal(care(chat, id).endedAt, 168 * DAY);
});

test('L04 幼体、团块与待孵蛋同袋各算各的；破壳不再加育幼期', () => {
  const { chat, ids: [id] } = born();
  profile(chat, '霜').hatchingEggs = [egg('a', { care: { site: 'pouch' }, hatchDays: 28 }), egg('b', { care: { site: 'pouch' }, hatchDays: 400 })];
  assert.equal(countPouchedEggs(chat.characters, '霜'), 2);
  pass(chat, 14 * DAY);
  assert.equal(eggOf(chat, 'a'), undefined);
  const hatched = childrenOf(chat, '霜').at(-1);
  assert.equal(hatched.pouchCare, undefined);
  assert.match(move(chat, [hatched.id], '悠').message, /skipped.*破壳/);
  assert.equal(care(chat, id).holder, '霜');
  pass(chat, 154 * DAY);
  assert.equal(care(chat, id).end, 'weaned');
  assert.equal(countPouchedEggs(chat.characters, '霜'), 1, '幼体离袋不动别的蛋');
  assert.equal(profile(chat, '霜').children.filter((child) => child.pouchCare).length, 1);
});

/** 追踪请求；extra 可改设定 */
function request(chat) {
  const ctx = { chatId: 'pouch', characters: [], chat: [{ name: '用户', is_user: true, mes: '……' }], name1: '用户', name2: '霜',
    extensionSettings: { bs_biotracker: { enabled: true, chatStates: { pouch: chat } } }, saveSettingsDebounced() {} };
  globalThis.SillyTavern = { getContext: () => ctx };
  const settings = state.getSettings(ctx);
  return { payload: buildTrackerPayload(ctx, settings), main: (over = {}) => JSON.stringify(buildMainFlowPrompt(ctx, { ...settings, ...over })) };
}

test('L05 没有蛋时也给 Transfer，不给 Incubate；第 10 天首次托付，期限仍从出生算', () => {
  const { chat, ids: [id] } = born([{}], { race: '人类' });
  pass(chat, 10 * DAY);
  const tools = () => request(chat).payload.available_tools.map((tool) => tool.name);
  assert.deepEqual([tools().includes('bsTransferEgg'), tools().includes('bsIncubateEgg')], [true, false]);
  const [row] = request(chat).payload.existing_state.霜.profile.pouchChildList;
  assert.deepEqual([row.id, row.ageDays, row.holder, row.daysLeft], [id, 10, '不在袋里', 46]);
  // 文字与原生回包走正式解析，结果相同
  const args = { childIds: [id], destination: { type: 'pouch', name: '岳' } };
  const text = extractJson(`\`\`\`json\n${JSON.stringify({ tool_calls: [{ name: 'bsTransferEgg', arguments: args }] })}\n\`\`\``).tool_calls;
  const native = readNativeToolCalls({ choices: [{ message: { tool_calls: [{ id: 'c', type: 'function', function: { name: 'bsTransferEgg', arguments: JSON.stringify(args) } }] } }] }).tool_calls;
  const outcomes = [text, native].map((calls) => { const copy = reload(chat); const [item] = calls.map(normalizeTrackerCall); ok(copy, item.name, item.arguments); return care(copy, id); });
  assert.deepEqual(outcomes[0], outcomes[1]);
  ok(chat, 'bsTransferEgg', args); // 岳是没生育过、只登记精方的跨族接手者
  pass(chat, 46 * DAY - 1);
  assert.equal(care(chat, id).holder, '岳');
  pass(chat, 1);
  assert.equal(care(chat, id).endedAt, 56 * DAY);
  near(daysBy(chat, id).岳, 46);
  assert.equal(tools().includes('bsTransferEgg'), false, '离袋后不再给');
});

test('L05 没有人有育儿袋的故事不送幼体清单与工具；不定型团块也能代育', () => {
  const chat = born([{}], { race: '人类' }).chat;
  delete chat.characters.悠; delete chat.sires.岳;
  const { payload } = request(chat);
  assert.equal(payload.available_tools.some((tool) => tool.name === 'bsTransferEgg'), false);
  assert.equal(payload.existing_state.霜.profile.pouchChildList, undefined);
  const blob = born([{}], { race: '修格斯', embryoType: '不定型' });
  ok(blob.chat, 'bsTransferEgg', { childIds: blob.ids, destination: { type: 'pouch', name: '岳' } });
  assert.deepEqual(summarizePouchedYoung(blob.chat.characters, '岳', 0), { count: 0, blobs: 1, progress: 0, names: [] });
});

test('L06 霜 60 天、悠 80 天、霜 28 天：摘要 88／80，途中改名、重送、读档、还原快照都不走样', () => {
  let { chat, ids: [id] } = born();
  const before = reload(childrenOf(chat, '霜')[0]);
  pass(chat, 60 * DAY);
  assert.match(move(chat, [id], '悠').message, /约剩 108 天离袋/);
  const settled = reload(care(chat, id));
  assert.equal(move(chat, [id], '悠').unchanged, true);
  assert.deepEqual(care(chat, id), settled);
  pass(chat, 40 * DAY); chat = reload(chat);
  renamePersonInEggs(chat, '悠', '小悠');
  chat.characters.小悠 = { ...chat.characters.悠, name: '小悠' }; delete chat.characters.悠;
  const saved = reload(chat);
  pass(chat, 40 * DAY); chat = saved; pass(chat, 40 * DAY); // 回到存档点重跑
  assert.match(move(chat, [id], '霜').message, /约剩 28 天离袋/);
  pass(chat, 28 * DAY);
  assert.deepEqual(daysBy(chat, id), { 霜: 88, 小悠: 80 });
  assert.equal(care(chat, id).endedAt, 168 * DAY);
  const after = childrenOf(chat, '霜');
  assert.equal(after.length, 1);
  for (const key of ['fathers', 'race', 'gender', 'birthPregnancy', 'birthEmbryoId']) assert.deepEqual(after[0][key], before[key], key);
});

test('L06 真的写快照再还原：育幼者与摘要跟着回到当时', () => {
  const { chat, ids: [id] } = born();
  const ctx = { chatId: 'snap', characters: [], chat: [{ name: '用户', is_user: true, mes: '一' }], name1: '用户', name2: '霜',
    extensionSettings: { bs_biotracker: { enabled: true, chatStates: { snap: chat } } }, saveSettingsDebounced() {} };
  globalThis.SillyTavern = { getContext: () => ctx };
  pass(chat, 60 * DAY); move(chat, [id], '悠');
  state.recordChatStateSnapshot(ctx, chat, { reason: 'test' });
  const expected = reload(care(chat, id));
  pass(chat, 200 * DAY);
  state.restoreChatStateFromSnapshot(chat, chat.snapshots.at(-1));
  assert.deepEqual(care(chat, id), expected);
  pass(chat, 108 * DAY);
  assert.deepEqual(daysBy(chat, id), { 霜: 60, 悠: 108 });
});

test('L07 任何一项不成立整批不动；到期那一分钟先离袋', () => {
  const { chat, ids: [a, b] } = born([{}, {}]);
  profile(chat, '霜').hatchingEggs = [egg('e')];
  const same = (args, pattern) => {
    const before = JSON.stringify(chat);
    const result = call(chat, 'bsTransferEgg', args);
    assert.equal(result.applied, false, JSON.stringify(args)); assert.match(result.message, pattern);
    assert.equal(JSON.stringify(chat), before, JSON.stringify(args));
  };
  const to = (name) => ({ type: 'pouch', name });
  same({ childIds: [], destination: to('悠') }, /必填/);
  // 混了空的编号：不能略过它、把其余的移走；文字与原生回包也一样
  for (const bad of ['', ' ', '\n', null, undefined, 7, {}]) for (const childIds of [[a, bad], [bad, a], [bad]]) same({ childIds, destination: to('悠') }, /空的/);
  same({ childIds: [a, ''], eggIds: ['e'], destination: '温泉' }, /空的/);
  same({ childIds: [''], eggIds: ['e'], destination: '温泉' }, /空的/);
  same({ childIds: ' ', destination: to('悠') }, /空的/);
  for (const bad of ['', ' ', null]) {
    const args = { childIds: [a, bad], destination: to('悠') };
    const text = extractJson(JSON.stringify({ tool_calls: [{ name: 'bsTransferEgg', arguments: args }] })).tool_calls;
    const native = readNativeToolCalls({ choices: [{ message: { tool_calls: [{ id: 'c', type: 'function', function: { name: 'bsTransferEgg', arguments: JSON.stringify(args) } }] } }] }).tool_calls;
    for (const [item] of [text, native]) { const parsed = normalizeTrackerCall(item); assert.equal(parsed.name, 'bsTransferEgg'); same(typeof parsed.arguments === 'string' ? JSON.parse(parsed.arguments) : parsed.arguments, /空的/); }
  }
  assert.equal(TOOL_DEFINITIONS.find((tool) => tool.name === 'bsTransferEgg').input_schema.properties.childIds.items.minLength, 1);
  const eggsOnly = reload(chat);
  ok(eggsOnly, 'bsTransferEgg', { childIds: [], eggIds: ['e'], destination: '温泉' }); // 原生回包补的空清单不挡移蛋
  same({ childIds: [a], eggIds: ['e'], destination: to('悠') }, /只能给一种/);
  same({ childIds: [a, 'nope'], destination: to('悠') }, /找不到/);
  same({ childIds: [a], destination: to('凛') }, /没有育儿袋/);
  same({ childIds: [a], destination: to('路人') }, /不在追踪名单/);
  for (const destination of ['温泉石窝', { type: 'carried', name: '悠' }, { type: 'unknown' }, { type: 'pouch' }]) same({ childIds: [a], destination }, /只能是/);
  for (const extra of [{ secret: true }, { actor: '岳' }, { exchangeEggIds: ['e'] }]) same({ childIds: [a], destination: to('悠'), ...extra }, /不能和/);
  same({ eggIds: ['e'], destination: to('悠') }, /bsIncubateEgg/);
  assert.equal(chat.nests?.length || 0, 0);
  // 前后带空白的两个名字分不清
  chat.characters['悠 '] = person('悠 ', { pouch: true });
  move(chat, [], '悠'); // 新登记的人先补齐缺省栏位
  same({ childIds: [a], destination: to('悠') }, /分不清/);
  delete chat.characters['悠 '];
  // 一名已离袋：整批不移
  care(chat, b).bornMinute -= 100 * DAY;
  pass(chat, 68 * DAY);
  assert.equal(care(chat, b).end, 'weaned');
  same({ childIds: [a, b], destination: to('悠') }, /已经结束/);
  ok(chat, 'bsTransferEgg', { childIds: [a], destination: JSON.stringify(to('悠')), eggIds: [] });
  pass(chat, 100 * DAY);
  same({ childIds: [a], destination: to('霜') }, /已经结束/);
});

test('L08 注销：交还有袋的生母，生母不行就结束；普通离场不动；与到期同分钟只算到期', () => {
  const given = (over) => { const made = born([{}], over); if (over?.base?.pouch !== false) pass(made.chat, 10 * DAY); ok(made.chat, 'bsTransferEgg', { childIds: made.ids, destination: { type: 'pouch', name: '悠' } }); return made; };
  const remove = (chat, name = '悠') => { removePersonFromEggs(chat, name); delete chat.characters[name]; delete chat.sires[name]; };
  {
    const { chat, ids: [id] } = given();
    pass(chat, 20 * DAY); remove(chat);
    assert.equal(care(chat, id).holder, '霜');
    pass(chat, 200 * DAY);
    assert.deepEqual(daysBy(chat, id), { 霜: 148, 悠: 20 });
    // 生母没有袋
    const none = given({ base: { pouch: false } });
    pass(none.chat, 20 * DAY); remove(none.chat);
    assert.deepEqual([care(none.chat, none.ids[0]).holder, care(none.chat, none.ids[0]).end, daysBy(none.chat, none.ids[0])], [null, 'stopped', { 悠: 20 }]);
    assert.equal(childrenOf(none.chat, '霜').length, 1);
    assert.equal(move(none.chat, none.ids, '岳').applied, false, '结束后不再入袋');
    // 到期同一分钟
    const due = given(); pass(due.chat, 158 * DAY); remove(due.chat);
    assert.deepEqual([care(due.chat, due.ids[0]).end, daysBy(due.chat, due.ids[0]).悠], ['weaned', 158]);
  }
  const { chat, ids: [id] } = given();
  ok(chat, 'bsSetCharacterPresence', { female: '悠', isPresent: false }); pass(chat, DAY);
  assert.equal(care(chat, id).holder, '悠', '普通离场');
  // 精方也一样
  ok(chat, 'bsTransferEgg', { childIds: [id], destination: { type: 'pouch', name: '岳' } });
  remove(chat, '岳');
  assert.equal(care(chat, id).holder, '霜');
  assert.match(move(chat, [id], '岳').message, /不在追踪名单/);
});

test('注销确认写出会一并删除的孩子、蛋与胎儿；没有就不多写', () => {
  const { chat, ids } = born([{}, {}]);
  assert.equal(describeUnregisterLoss(chat, '悠'), '');
  assert.equal(describeUnregisterLoss(chat, '岳'), '');
  profile(chat, '霜').hatchingEggs = [egg('e')];
  assert.equal(describeUnregisterLoss(chat, '霜'), '名下的 2 个孩子、1 枚待孵蛋会一并删除。');
  move(chat, [ids[0]], '悠');
  assert.equal(describeUnregisterLoss(chat, '霜'), '名下的 2 个孩子、1 枚待孵蛋会一并删除，包括正由别人育幼的 1 名。');
  assert.equal(describeUnregisterLoss(expecting([{}, {}]), '霜'), '名下的 2 个胎儿会一并删除。');
});

test('L09 多胎、团块与代孵蛋同袋，逐名与全部移交：蛋不动，双方内容与提示同步，不写出生父', () => {
  const { chat, ids } = born([{ fathers: '隐藏生父' }, {}, {}]);
  childrenOf(chat, '霜')[0].name = '小雪';
  profile(chat, '霜').hatchingEggs = [egg('e', { care: { site: 'pouch', holder: '悠' }, hatchDays: 300 })];
  const eggBefore = reload(getEggCare(eggOf(chat, 'e')));
  const inside = (name) => summarizePouchedYoung(chat.characters, name, chat.minutesPassed);
  ok(chat, 'bsTransferEgg', { childIds: [ids[0]], destination: { type: 'pouch', name: '悠' } });
  assert.deepEqual([inside('霜').count, inside('悠').count, inside('悠').names], [2, 1, ['小雪']]);
  ok(chat, 'bsTransferEgg', { childIds: ids, destination: { type: 'pouch', name: '悠' } });
  assert.deepEqual([inside('霜'), inside('悠').count, countPouchedEggs(chat.characters, '悠')], [null, 3, 1]);
  assert.deepEqual(getEggCare(eggOf(chat, 'e')), eggBefore);
  const { payload, main } = request(chat);
  assert.match(payload.existing_state.悠.profile.base.pouch, /3 个幼体（小雪）.*另有 1 颗蛋/);
  assert.doesNotMatch(payload.existing_state.悠.profile.base.pouch, /霜|隐藏生父/);
  assert.doesNotMatch(payload.existing_state.霜.profile.base.pouch, /个幼体/);
  for (const narrativePerspective of ['omniscient', 'character']) {
    const text = main({ narrativePerspective });
    assert.match(text, /3 个幼体/, narrativePerspective);
    assert.doesNotMatch(text, /pouchChildList|pouchCare/, narrativePerspective);
    if (narrativePerspective === 'character') assert.doesNotMatch(text, /隐藏生父/);
  }
});

test('代孕：孩子转给提供者之前就决定由谁育幼，生母是生下它的人', () => {
  const { chat } = born([{ provider: '凛' }]);
  const [child] = childrenOf(chat, '凛');
  assert.deepEqual([childrenOf(chat, '霜').length, child.pouchCare.bearer, child.pouchCare.holder], [0, '霜', '霜']);
});

test('产程中自然娩出：从实际娩出的那一分钟起算，切段推进一样', () => {
  const run = (step) => {
    let chat = expecting([{}], { base: { stage: '第二产程' } });
    for (let i = 0; i < 60 && !childrenOf(chat, '霜')?.length; i += 1) { pass(chat, step); chat = reload(chat); }
    const [child] = childrenOf(chat, '霜');
    assert.ok(child, '没有生下来');
    assert.ok(child.pouchCare.bornMinute > 0 && child.pouchCare.bornMinute <= chat.minutesPassed);
    near(daysBy(chat, child.id).霜 ?? 0, (chat.minutesPassed - child.pouchCare.bornMinute) / DAY);
  };
  run(60); run(1440);
});

test('旧存档：v27 与快照里的 pouchBrood 补成逐名计时，早期照护不回填；蛋、破壳来的与过期的不补', () => {
  const baby = (id, days, over = {}) => ({ id, name: null, race: '袋兽族', gender: '女', fathers: '岳', age: days / 365, birth: { mode: 'natural' }, ...over });
  const old = (minutesPassed, base, children) => { const chat = chatWith([person('霜', { race: '袋兽族', stage: '产后恢复', ...base }, { children }), person('悠', { race: '史萊姆' })], { minutesPassed }); chat.schemaVersion = 27; return chat; };
  const load = (chat) => {
    const ctx = { chatId: 'old', characters: [], chat: [{ name: '用户', is_user: true, mes: '一' }], name1: '用户', name2: '霜', extensionSettings: { bs_biotracker: { enabled: true, chatStates: { old: chat } } }, saveSettingsDebounced() {} };
    globalThis.SillyTavern = { getContext: () => ctx };
    return state.getChatState(ctx, state.getSettings(ctx));
  };
  const make = () => old(100 * DAY, { days: 20, pouchBrood: { count: 2, kind: 'fetus' } }, [baby('big', 900), baby('a', 20), baby('b', 20), baby('hatched', 5, { incubation: { caregivers: [] } })]);
  const chat = load(make());
  assert.equal(profile(chat, '霜').base.pouchBrood, undefined);
  assert.deepEqual(['big', 'hatched'].map((id) => care(chat, id)), [undefined, undefined]);
  for (const id of ['a', 'b']) {
    const got = care(chat, id);
    assert.deepEqual([got.holder, got.partial, got.caregivers, got.bornMinute], ['霜', true, [], 80 * DAY]);
  }
  const again = load(reload(chat));
  assert.deepEqual(reload(childrenOf(again, '霜')), reload(childrenOf(chat, '霜')), '重复载入不变');
  pass(chat, 148 * DAY);
  assert.deepEqual([care(chat, 'a').endedAt, daysBy(chat, 'a')], [248 * DAY, { 霜: 148 }]);
  // 没有袋内纪录的年幼孩子仍可托付；袋里是蛋的旧纪录只清掉
  const loose = load(old(0, { stage: '卵泡期', pouch: false }, [baby('c', 30)]));
  assert.deepEqual([care(loose, 'c').holder, care(loose, 'c').partial], [null, undefined]);
  ok(loose, 'bsTransferEgg', { childIds: ['c'], destination: { type: 'pouch', name: '悠' } });
  const eggs = load(old(0, { days: 1, pouchBrood: { count: 1, kind: 'egg' } }, [baby('d', 800)]));
  assert.deepEqual([profile(eggs, '霜').base.pouchBrood, care(eggs, 'd')], [undefined, undefined]);
});

test('前端接线：概览、精方页、经历页与族谱都用同一份资料，操作只走 bsTransferEgg', () => {
  const source = fs.readFileSync(new URL('../index.js', import.meta.url), 'utf8');
  for (const pattern of [/renderPouchSection\(effectiveChatState/, /renderPouchSection\(chatState, name, base/, /renderEntrustSection\(effectiveChatState/, /name: 'bsTransferEgg', arguments: \{ childIds: ids/]) assert.match(source, pattern);
  const adapter = fs.readFileSync(new URL('../scripts/ui_v183_adapter.js', import.meta.url), 'utf8');
  assert.match(adapter, /summarizePouchedYoung\(chatState\?\.characters, name, nowMinutes\)/);
});
