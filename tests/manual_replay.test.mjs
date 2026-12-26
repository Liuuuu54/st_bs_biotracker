// 回归测试：同一楼重复「立即分析」必须每次都从分析前的状态重算，不能叠加上一次的结果。
import assert from 'node:assert/strict';
import test, { afterEach } from 'node:test';

import * as state from '../scripts/state.js';
import { upsertSireRecord } from '../scripts/sires.js';
import { runTracker } from '../scripts/tracker.js';

const ORIGINAL_FETCH = globalThis.fetch;
const START = 1000;
const deps = { renderStatusPanel() {}, updateMainFlowPrompt() {} };

afterEach(() => {
  if (ORIGINAL_FETCH === undefined) delete globalThis.fetch;
  else globalThis.fetch = ORIGINAL_FETCH;
  delete globalThis.SillyTavern;
  delete globalThis.toastr;
});

/** 五楼的聊天，模型每次都回「推进 60 分钟」；snapshots 是 [楼层数, 理由] */
function setup(snapshots) {
  const run = { requests: 0, warnings: [] };
  const chat = [0, 1, 2, 3, 4].map((index) => ({ is_user: index % 2 === 1, name: 'Alice', mes: `message ${index}` }));
  const ctx = { chatId: `replay-${Math.random()}`, chat, extensionSettings: {}, saveSettingsDebounced() {} };
  globalThis.SillyTavern = { getContext: () => ctx };
  globalThis.toastr = { warning: (text) => run.warnings.push(text) };
  globalThis.fetch = async (url, init) => {
    // 只数追踪请求：随机抽到的症状会另发命名请求
    if (String(init?.body || '').includes('recent_messages')) run.requests += 1;
    const content = JSON.stringify({ tool_calls: [{ name: 'bsPassedTime', arguments: { minute: 60 } }] });
    return { ok: true, status: 200, async text() { return JSON.stringify({ choices: [{ message: { content } }] }); } };
  };
  const settings = state.getSettings(ctx);
  settings.apiUrl = 'https://example.test/v1';
  settings.model = 'test-model';
  const chatState = state.getChatState(ctx, settings);
  chatState.characters['艾拉'] = { ...state.createDefaultFemaleState('艾拉'), initialized: true };
  chatState.minutesPassed = START;
  chatState.snapshots = [];
  for (const [messageCount, reason] of snapshots) state.recordChatStateSnapshot(ctx, chatState, { messageCount, reason });
  return Object.assign(run, { ctx, chatState, press: () => runTracker(ctx, deps, 'manual') });
}

async function pressRepeatedly(run, times) {
  const minutes = [];
  for (let index = 0; index < times; index += 1) {
    await run.press();
    minutes.push(run.chatState.minutesPassed);
  }
  return minutes;
}

for (const [label, snapshots] of [
  ['the previous floor has a snapshot', [[3, 'tracker'], [4, 'skip']]],
  ['only an earlier floor has a snapshot', [[3, 'tracker']]],
  ['the character was registered on this very floor', [[5, 'registry']]],
]) {
  test(`re-analyzing a floor never stacks when ${label}`, async () => {
    const run = setup(snapshots);
    assert.deepEqual(await pressRepeatedly(run, 4), Array(4).fill(START + 60));
    assert.equal(run.requests, 4);
  });
}

test('re-analyzing one floor many times keeps its base snapshot', async () => {
  const run = setup([[3, 'tracker'], [4, 'skip']]);
  assert.deepEqual(await pressRepeatedly(run, 30), Array(30).fill(START + 60));
  // 分析前两份，加上这一楼第一份与最新一份
  assert.deepEqual(run.chatState.snapshots.map((item) => item.messageCount), [3, 4, 5, 5]);
});

test('an edit made on this floor before its first analysis survives re-analysis', async () => {
  const run = setup([[4, 'skip']]);
  run.chatState.sceneSummary = 'edited';
  run.chatState.characters['新人'] = { ...state.createDefaultFemaleState('新人'), initialized: true };
  state.recordChatStateSnapshot(run.ctx, run.chatState, { reason: 'registry' });
  await pressRepeatedly(run, 3);
  assert.ok(run.chatState.characters['新人']);
  assert.equal(run.chatState.minutesPassed, START + 60);
});

test('an edit made after the analysis is not mistaken for the base', async () => {
  const run = setup([[3, 'tracker']]);
  await run.press();
  state.recordChatStateSnapshot(run.ctx, run.chatState, { reason: 'manual_full_state_edit' });
  assert.deepEqual(await pressRepeatedly(run, 3), Array(3).fill(START + 60));
  assert.ok(run.chatState.snapshots.some((item) => item.reason === 'manual_full_state_edit'), '手动修改的快照要留着');
});

function register(run, name, reason = 'registry') {
  run.chatState.characters[name] = { ...state.createDefaultFemaleState(name), initialized: true };
  state.recordChatStateSnapshot(run.ctx, run.chatState, { reason });
}

test('a character registered after the analysis survives re-analysis without stacking', async () => {
  const run = setup([[4, 'skip']]);
  await run.press();
  register(run, '新人');
  // 注册后接着写入技能：定义要跟着带过去
  run.chatState.skillCatalog = [{ id: 1, name: '剑术', description: '用剑' }];
  run.chatState.nextSkillId = 2;
  run.chatState.characters['新人'].profile.skills = [{ skillId: 1, level: 2 }];
  state.recordChatStateSnapshot(run.ctx, run.chatState, { reason: 'registry_initial_skills' });
  const hungerOf = (character) => Number(character.profile.metabolism.hunger);
  const values = [];
  for (let index = 0; index < 4; index += 1) {
    await run.press();
    assert.ok(run.chatState.characters['新人'], '后来注册的角色不能消失');
    values.push(hungerOf(run.chatState.characters['新人']));
  }
  assert.ok(values[0] > 0 && values.every((value) => value === values[0]), `不能叠加：${values}`);
  assert.equal(run.chatState.minutesPassed, START + 60);
  assert.equal(run.chatState.skillCatalog.find((item) => item.id === 1)?.name, '剑术');
  assert.equal(run.chatState.nextSkillId, 2);
});

test('a sire registered after the analysis survives re-analysis', async () => {
  const run = setup([[4, 'skip']]);
  await run.press();
  upsertSireRecord(run.chatState, '阿龙', { race: '人类', age: 30 });
  state.recordChatStateSnapshot(run.ctx, run.chatState, { reason: 'registry_sire' });
  await pressRepeatedly(run, 3);
  assert.equal(run.chatState.sires['阿龙']?.race, '人类');
});

test('a late registration that was removed again does not come back', async () => {
  const run = setup([[4, 'skip']]);
  await run.press();
  register(run, '新人');
  delete run.chatState.characters['新人'];
  state.recordChatStateSnapshot(run.ctx, run.chatState, { reason: 'unregister' });
  await run.press();
  assert.equal(run.chatState.characters['新人'], undefined);
});

test('a character that first appeared through an analysis is not carried over', async () => {
  const run = setup([[4, 'skip']]);
  await run.press();
  register(run, '转变', 'tracker');
  state.recordChatStateSnapshot(run.ctx, run.chatState, { reason: 'manual_diary' });
  await run.press();
  assert.equal(run.chatState.characters['转变'], undefined);
});

test('without any base an analyzed floor is refused instead of stacked', async () => {
  const run = setup([[5, 'tracker']]);
  const result = await run.press();
  assert.deepEqual([result.skipped, result.reason], [true, 'no_replay_base']);
  assert.equal(run.requests, 0);
  assert.equal(run.chatState.minutesPassed, START);
  assert.match(run.warnings[0], /重复叠加/);
  // 不能留下执行锁：下一楼照常可以分析
  run.ctx.chat.push({ is_user: false, name: 'Alice', mes: 'next' });
  await run.press();
  assert.equal(run.chatState.minutesPassed, START + 60);
});

test('removing snapshots keeps the remaining states intact', () => {
  const run = setup([]);
  for (let index = 1; index <= 5; index += 1) {
    run.chatState.minutesPassed = index;
    state.recordChatStateSnapshot(run.ctx, run.chatState, { messageCount: index, reason: 'tracker' });
  }
  state.removeChatStateSnapshots(run.chatState, (item) => item.messageCount === 2 || item.messageCount === 3);
  assert.deepEqual(state.listSnapshotCharacterTimeline(run.chatState, '艾拉').map((item) => item.minutes), [1, 4, 5]);
});
