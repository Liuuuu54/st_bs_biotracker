// 精方的初次与关系、卵方的肛门初次（1.8.1）
import assert from 'node:assert/strict';
import test from 'node:test';

import * as state from '../scripts/state.js';
import { haveRelationship } from '../scripts/couvade.js';
import { getHymenState } from '../scripts/vulva_params.js';
import { buildSireExtractionSystemPrompt, buildRegistrySystemPrompt } from '../scripts/prompts/rules.js';
import { applyRegistryResult, sanitizeSireExtractionResult } from '../scripts/registry.js';
import { backfillSireVirginity, buildSirePromptEntries, getSireExperience, normalizeSireRecord, upsertSireRecord } from '../scripts/sires.js';
import { applyToolCall, applyToolCallsResult } from '../scripts/tools.js';
import { buildMainFlowPrompt, buildTrackerPayload } from '../scripts/tracker.js';

function setup(base = {}, experience = {}) {
  const chat = state.createEmptyChatState();
  chat.minutesPassed = 10000;
  addEgg(chat, 'A', base, experience);
  upsertSireRecord(chat, '乙', { race: '人类', age: 30, virginity: null });
  return chat;
}
function addEgg(chat, name, base = {}, experience = {}) {
  const character = state.createDefaultFemaleState(name);
  character.initialized = true;
  Object.assign(character.profile.base, { race: '人类', stage: '卵泡期', isHere: true, age: 25 }, base);
  Object.assign(character.profile.experience, experience);
  chat.characters[name] = character;
}
const exp = (chat, name = 'A') => chat.characters[name].profile.experience;
const sperm = (chat, args) => {
  const result = applyToolCall(chat, { name: 'bsAddSperm', arguments: { female: 'A', male: '乙', race: '人类', amount: 0, action: 'insert', ...args } });
  assert.equal(result.applied, true, result.message);
};
const relate = (chat, female, action, partner) => applyToolCall(chat, { name: 'bsRecordExperience', arguments: { female, action, time: '今日', partner } });
const transform = (chat, name, body) => {
  const result = applyToolCall(chat, { name: 'bsPhysiology', arguments: { female: name, action: 'body', time: '今日', body, content: '秘药' } });
  assert.equal(result.applied, true, result.message);
};
function hostFor(chat, settings = {}) {
  const ctx = {
    chatId: 'exp-chat', characters: [], chat: [{ name: '用户', is_user: true, mes: '……' }], name1: '用户', name2: 'A',
    extensionSettings: { bs_biotracker: { enabled: true, genitalDetail: true, ...settings, chatStates: { 'exp-chat': chat } } },
    saveSettingsDebounced() {},
  };
  globalThis.SillyTavern = { getContext: () => ctx };
  return ctx;
}

test('插进产道：精方记初次与最近对象，之后换人只改最近对象', () => {
  const chat = setup();
  addEgg(chat, 'B');
  sperm(chat, {});
  assert.equal(chat.sires.乙.virginity, 'A');
  assert.equal(chat.sires.乙.latestSexPartner, 'A');
  sperm(chat, { action: 'withdraw' });
  sperm(chat, { female: 'B' });
  assert.equal(chat.sires.乙.virginity, 'A');
  assert.equal(chat.sires.乙.latestSexPartner, 'B');
});

test('肛交：精方还是童贞，卵方只记肛门初次', () => {
  const chat = setup({}, { analVirginity: null });
  sperm(chat, { channel: 'anal' });
  assert.equal(chat.sires.乙.virginity, null);
  assert.equal(chat.sires.乙.latestSexPartner, 'A');
  assert.equal(exp(chat).analVirginity, '乙');
  assert.equal(exp(chat).virginity ?? null, null);
  sperm(chat, { action: 'withdraw', channel: 'anal' });
  sperm(chat, { male: '丙', channel: 'anal' });
  assert.equal(exp(chat).analVirginity, '乙');
});

test('肛门初次：没记录过的记不明；泄殖腔不记；没插到的不记', () => {
  const old = setup();
  delete exp(old).analVirginity;
  sperm(old, { channel: 'anal' });
  assert.equal(exp(old).analVirginity, '不明');
  const cloaca = setup({ outletLayout: 'cloaca' });
  sperm(cloaca, {});
  assert.equal(Object.hasOwn(exp(cloaca), 'analVirginity'), false);
  const vaginal = setup({}, { analVirginity: null });
  sperm(vaginal, {});
  assert.equal(exp(vaginal).analVirginity, null);
});

test('双剑同时插两处：产道与肛门的初次都记', () => {
  const chat = setup({}, { analVirginity: null });
  chat.sires.乙 = normalizeSireRecord({ ...chat.sires.乙, swordTwin: true });
  sperm(chat, { channel: 'both' });
  assert.equal(exp(chat).virginity, '乙');
  assert.equal(exp(chat).analVirginity, '乙');
  assert.equal(chat.sires.乙.virginity, 'A');
});

test('扶她插入别人：自己的 virginity 与处女膜不变，最近对象写在卵方', () => {
  const chat = setup();
  addEgg(chat, '扶', { latestSexDays: 9 });
  upsertSireRecord(chat, '扶', { virginity: null });
  const before = getHymenState(chat.characters.扶.profile);
  sperm(chat, { male: '扶' });
  assert.equal(chat.sires.扶.virginity, 'A');
  assert.equal(exp(chat, '扶').virginity ?? null, null);
  assert.equal(getHymenState(chat.characters.扶.profile), before);
  assert.equal(exp(chat, '扶').latestSexPartner, 'A');
  assert.equal(chat.characters.扶.profile.base.latestSexDays, 0);
  assert.equal(chat.sires.扶.latestSexPartner, undefined);
});

test('没有档案的对象不会因此建档', () => {
  const chat = setup();
  sperm(chat, { male: '路人' });
  assert.equal(chat.sires.路人, undefined);
  assert.equal(exp(chat).virginity, '路人');
});

test('旧档案：有证据补不明、没有就未记录，绝不当成童贞；再插入一次也是不明', () => {
  const chat = setup({}, { latestSexPartner: '甲' });
  for (const name of ['甲', '丁', '戊', '己']) upsertSireRecord(chat, name, { race: '人类', age: 30 });
  chat.characters.A.profile.children = [{ name: '小A', fathers: '丁×路人' }];
  chat.characters.A.profile.base.sperms = [{ male: '戊', race: '人类', value: 1 }];
  assert.equal(backfillSireVirginity(chat), true);
  for (const name of ['甲', '丁', '戊']) assert.equal(chat.sires[name].virginity, '不明', name);
  assert.equal(Object.hasOwn(chat.sires.己, 'virginity'), false);
  assert.equal(chat.sires.乙.virginity, null, '写明童贞的不动');
  assert.equal(backfillSireVirginity(chat), false, '重跑不再变');
  sperm(chat, { male: '己' });
  assert.equal(chat.sires.己.virginity, '不明');
});

test('关系工具：纯精方可以交往、结婚，双方同步；其他 action 拒绝', () => {
  const chat = setup();
  assert.equal(relate(chat, '乙', 'date', 'A').applied, true);
  assert.equal(relate(chat, '乙', 'date', 'A').unchanged, true);
  assert.equal(relate(chat, '乙', 'marry', 'A').applied, true);
  assert.deepEqual(chat.sires.乙.emotionalMates, ['A']);
  assert.deepEqual(chat.sires.乙.marriageMates, ['A']);
  assert.deepEqual(exp(chat).emotionalMates, ['乙']);
  assert.deepEqual(exp(chat).marriageMates, ['乙']);
  assert.equal(haveRelationship(chat, 'A', '乙'), true);
  assert.equal(relate(chat, '乙', 'breakup', 'A').applied, true);
  assert.equal(relate(chat, '乙', 'divorce', 'A').applied, true);
  assert.equal(chat.sires.乙.emotionalMates, undefined);
  assert.deepEqual(exp(chat).emotionalMates, []);
  assert.deepEqual(exp(chat).marriageMates, []);
  assert.equal(haveRelationship(chat, 'A', '乙'), false);
  const child = applyToolCall(chat, { name: 'bsRecordExperience', arguments: { female: '乙', action: 'child', time: '今日', childIndex: 0, name: '小B' } });
  assert.equal(child.applied, false);
  assert.match(child.message, /精方/);
  assert.equal(relate(chat, '路人', 'date', 'A').applied, false);
  assert.equal(relate(chat, 'A', 'date', '乙').applied, true);
  assert.deepEqual(exp(chat).emotionalMates, ['乙']);
});

test('关系工具：从卵方记一次也同步精方；漏记的一方再记会补齐，离婚两边都解除', () => {
  const chat = setup();
  assert.match(relate(chat, 'A', 'marry', '乙').message, /同步/);
  assert.deepEqual(chat.sires.乙.marriageMates, ['A']);
  assert.equal(relate(chat, '乙', 'marry', 'A').unchanged, true, '各记一次也不重复');
  delete chat.sires.乙.marriageMates;
  assert.equal(relate(chat, 'A', 'marry', '乙').applied, true);
  assert.deepEqual(chat.sires.乙.marriageMates, ['A']);
  assert.deepEqual(exp(chat).marriageMates, ['乙']);
  assert.equal(relate(chat, 'A', 'divorce', '乙').applied, true);
  assert.equal(chat.sires.乙.marriageMates, undefined);
  assert.equal(haveRelationship(chat, 'A', '乙'), false);
});

test('关系工具：卵方之间同步；没有档案的对象只记一方、不建档；自己对自己不重复', () => {
  const chat = setup();
  chat.characters.B = structuredClone(chat.characters.A);
  assert.equal(relate(chat, 'A', 'date', 'B').applied, true);
  assert.deepEqual(chat.characters.B.profile.experience.emotionalMates, ['A']);
  assert.equal(relate(chat, 'A', 'date', '路人').message, '关系已更新。');
  assert.equal(chat.sires.路人, undefined);
  assert.equal(chat.characters.路人, undefined);
  assert.equal(relate(chat, 'A', 'date', 'A').applied, true);
  assert.deepEqual(exp(chat).emotionalMates, ['B', '路人', 'A']);
});

test('关系工具：走整批套用也一样', () => {
  const chat = setup();
  const ctx = hostFor(chat);
  applyToolCallsResult(ctx, { tool_calls: [{ name: 'bsRecordExperience', arguments: { female: '乙', action: 'marry', time: '今日', partner: 'A' } }] });
  assert.deepEqual(state.getChatState(ctx, state.getSettings(ctx)).sires.乙.marriageMates, ['A']);
});

test('身体转化：长剑是童贞；关系跟着人走，停用期间分手不会并回来', () => {
  const chat = setup({}, { emotionalMates: ['丙'], marriageMates: ['丁'], latestSexPartner: '丙', virginity: '丙' });
  transform(chat, 'A', 'gainSword');
  assert.equal(chat.sires.A.virginity, null);
  transform(chat, 'A', 'loseWomb');
  assert.deepEqual(chat.sires.A.emotionalMates, ['丙']);
  assert.deepEqual(chat.sires.A.marriageMates, ['丁']);
  assert.equal(chat.sires.A.latestSexPartner, '丙');
  assert.equal(chat.sires.A.virginity, null, '被插入的初次不能当成插入方的初次');
  assert.equal(relate(chat, 'A', 'breakup', '丙').applied, true);
  transform(chat, 'A', 'gainWomb');
  assert.deepEqual(exp(chat).emotionalMates, []);
  assert.deepEqual(exp(chat).marriageMates, ['丁']);
  assert.equal(exp(chat).virginity, '丙');
  assert.equal(chat.sires.A.marriageMates, undefined);
  assert.equal(chat.sires.A.virginity, null);
});

test('纯精方长出子宫：关系搬到卵方，肛门初次留未记录', () => {
  const chat = setup();
  chat.genitalDetail = true;
  relate(chat, '乙', 'date', 'A');
  chat.sires.乙.virginity = 'A';
  transform(chat, '乙', 'gainWomb');
  assert.deepEqual(exp(chat, '乙').emotionalMates, ['A']);
  assert.equal(chat.sires.乙.virginity, 'A');
  assert.equal(chat.sires.乙.emotionalMates, undefined);
  assert.equal(Object.hasOwn(exp(chat, '乙'), 'analVirginity'), false);
});

test('先有精方、后注册卵方：关系并到卵方，插入方初次留在精方', () => {
  const chat = setup();
  Object.assign(chat.sires.乙, { emotionalMates: ['A'], latestSexPartner: 'A', virginity: 'A' });
  applyRegistryResult(chat, { name: '乙', profile: { base: { race: '人类', age: 30 }, experience: { emotionalMates: ['丙'] } } });
  assert.deepEqual([...exp(chat, '乙').emotionalMates].sort(), ['A', '丙'].sort());
  assert.equal(getSireExperience(chat, '乙').latestSexPartner, 'A');
  assert.equal(chat.sires.乙.virginity, 'A');
  assert.equal(chat.sires.乙.emotionalMates, undefined);
  assert.equal(exp(chat, '乙').virginity ?? null, null);
});

test('注册：肛门初次只在细节开着、肛门独立时预设没有过；重新注册不补', () => {
  const register = (genitalDetail, base = {}, experience = {}, chat = state.createEmptyChatState()) => {
    chat.genitalDetail = genitalDetail;
    applyRegistryResult(chat, { name: 'N', profile: { base: { race: '人类', age: 20, ...base }, experience } });
    return exp(chat, 'N');
  };
  assert.equal(register(true).analVirginity, null);
  assert.equal(register(true, {}, { analVirginity: '不明' }).analVirginity, '不明');
  assert.equal(Object.hasOwn(register(false), 'analVirginity'), false);
  assert.equal(Object.hasOwn(register(true, { race: '蛇人' }, { analVirginity: '甲' }), 'analVirginity'), false);
  const chat = state.createEmptyChatState();
  register(false, {}, {}, chat);
  assert.equal(Object.hasOwn(register(true, {}, {}, chat), 'analVirginity'), false);
});

test('存档快照：童贞与未记录来回都分得开', () => {
  const chat = setup({}, { analVirginity: null });
  addEgg(chat, 'B');
  upsertSireRecord(chat, '丙', { race: '人类', age: 30 });
  const ctx = hostFor(chat);
  const live = state.getChatState(ctx, state.getSettings(ctx));
  state.recordChatStateSnapshot(ctx, live, { reason: 'test' });
  const snapshot = JSON.parse(JSON.stringify(live.snapshots.at(-1)));
  exp(live).analVirginity = '丙'; exp(live, 'B').analVirginity = '丙';
  live.sires.乙.virginity = 'A'; live.sires.丙.virginity = 'A';
  live.snapshots = [snapshot];
  state.restoreChatStateFromSnapshot(live, snapshot);
  assert.equal(exp(live).analVirginity, null);
  assert.equal(exp(live, 'B').analVirginity, undefined);
  assert.equal(live.sires.乙.virginity, null);
  assert.equal(live.sires.丙.virginity, undefined);
});

test('提示词：精方摘要、卵方两个初次与说明；关掉细节不送肛门', () => {
  const chat = setup({}, { analVirginity: null });
  addEgg(chat, '扶', {}, { analVirginity: '甲' });
  upsertSireRecord(chat, '扶', { virginity: 'A' });
  upsertSireRecord(chat, '丙', { race: '人类', age: 30 });
  chat.sires.乙.marriageMates = ['A'];
  const entries = Object.fromEntries(buildSirePromptEntries(chat).map((item) => [item.name, item]));
  assert.equal(entries.乙.virginity, '童贞');
  assert.deepEqual(entries.乙.marriageMates, ['A']);
  assert.equal(Object.hasOwn(entries.丙, 'virginity'), false);
  const ctx = hostFor(chat);
  const on = buildTrackerPayload(ctx, state.getSettings(ctx)).existing_state;
  assert.equal(on.A.profile.experience.analVirginity, '没有过');
  assert.equal(on.扶.profile.experience.analVirginity, '甲');
  assert.equal(on.扶.profile.experience.swordVirginity, 'A');
  assert.equal(exp(chat, '扶').swordVirginity, undefined, '不写回存档');
  const main = buildMainFlowPrompt(ctx, state.getSettings(ctx));
  assert.match(main, /analVirginity 是肛门的初次/);
  assert.match(main, /swordVirginity 是她/);
  assert.match(main, /virginity 是他插入别人的初次/);
  const offCtx = hostFor(chat, { genitalDetail: false });
  const off = buildTrackerPayload(offCtx, state.getSettings(offCtx)).existing_state;
  assert.equal(off.扶.profile.experience.analVirginity, undefined);
  assert.equal(off.扶.profile.experience.swordVirginity, 'A');
});

test('抽取与注册提示：童贞、没提到、名字分得开', () => {
  assert.equal(sanitizeSireExtractionResult({ virginity: '童贞' }).virginity, null);
  assert.equal(sanitizeSireExtractionResult({ virginity: null }).virginity, undefined);
  assert.equal(Object.hasOwn(sanitizeSireExtractionResult({}), 'virginity'), false);
  const full = sanitizeSireExtractionResult({ virginity: ' 甲 ', latestSexPartner: '乙', emotionalMates: ['乙', '乙'], marriageMates: ['丙'] });
  assert.deepEqual([full.virginity, full.latestSexPartner, full.emotionalMates, full.marriageMates], ['甲', '乙', ['乙'], ['丙']]);
  assert.match(buildSireExtractionSystemPrompt({}, {}), /- virginity:.*童贞/);
  assert.match(buildRegistrySystemPrompt({ genitalDetail: true }, { payload: {} }), /- analVirginity:/);
  assert.doesNotMatch(buildRegistrySystemPrompt({ genitalDetail: false }, { payload: {} }), /analVirginity/);
});
