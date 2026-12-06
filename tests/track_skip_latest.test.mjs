// 最新一楼不追踪（1.6.4）：自动追踪停在最后一条 AI 回复之前，等下一条出来再追；重 roll、改最新一楼都不花请求
import assert from 'node:assert/strict';
import test, { afterEach, beforeEach } from 'node:test';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import * as state from '../scripts/state.js';
import {
  getAutoTrackEnd,
  installHostRunWatchers,
  runTracker,
  __hostRunStateForTest,
  __mvuGateStateForTest,
  __pollWaitByChatForTest,
} from '../scripts/tracker.js';

const ORIGINAL_FETCH = globalThis.fetch;
const sleepPastSettle = () => new Promise((resolve) => { setTimeout(resolve, 1600); });
const read = (rel) => readFileSync(fileURLToPath(new URL(`../${rel}`, import.meta.url)), 'utf8');
const deps = { renderStatusPanel() {}, updateMainFlowPrompt() {} };

beforeEach(() => { __pollWaitByChatForTest.clear(); });
afterEach(() => {
  if (ORIGINAL_FETCH === undefined) delete globalThis.fetch;
  else globalThis.fetch = ORIGINAL_FETCH;
  delete globalThis.SillyTavern;
  delete globalThis.toastr;
});

function makeFakeEventBus() {
  const handlers = new Map();
  return {
    on(name, handler) { if (!handlers.has(name)) handlers.set(name, []); handlers.get(name).push(handler); },
    emit(name, ...args) { (handlers.get(name) || []).forEach((handler) => handler(...args)); },
  };
}

function resetAllGates(ctx) {
  const run = __hostRunStateForTest;
  run.listenersInstalled = false;
  run.generationDepth = 0;
  run.generationBusySince = 0;
  run.mutSeq = 0;
  run.ctxRef = null;
  run.absorbedReplacementStamps.clear();
  const gate = __mvuGateStateForTest;
  Object.assign(gate, { lastEndedKey: '', lastEndedContentKey: '', lastEndedAt: 0, pendingKey: '', pendingContentKey: '', pendingSince: 0, generateInFlight: 0, sawGenerateThisRound: false, everSawMvuSignal: false });
  installHostRunWatchers(ctx);
}

function makeEnv() {
  globalThis.toastr = { info() {}, success() {}, warning() {}, error() {}, clear() {} };
  const ctx = {
    chatId: 'skip-latest-chat',
    chat: [{ is_user: false, name: 'Alice', mes: 'previous reply', swipe_id: 0 }],
    extensionSettings: {},
    saveSettingsDebounced() {},
    eventSource: makeFakeEventBus(),
    eventTypes: { GENERATION_STARTED: 'generation_started', GENERATION_STOPPED: 'generation_stopped', GENERATION_ENDED: 'generation_ended', MESSAGE_EDITED: 'message_edited', MESSAGE_SWIPED: 'message_swiped', MESSAGE_UPDATED: 'message_updated' },
  };
  globalThis.SillyTavern = { getContext: () => ctx };
  const settings = state.getSettings(ctx);
  Object.assign(settings, { enabled: true, apiUrl: 'https://example.invalid/v1', apiKey: 'k', model: 'test-model' });
  const ella = { ...state.createDefaultFemaleState('艾拉'), initialized: true };
  Object.assign(ella.profile.base, { stage: '卵泡期', days: 0 });
  state.getChatState(ctx, settings).characters['艾拉'] = ella;
  const tracked = [];
  globalThis.fetch = async (url, init) => {
    const body = JSON.parse(init.body);
    tracked.push(JSON.stringify(body.messages || body));
    return { ok: true, status: 200, async text() { return JSON.stringify({ choices: [{ message: { content: JSON.stringify({ tool_calls: [] }) } }] }); } };
  };
  resetAllGates(ctx);
  return { ctx, settings, tracked };
}

/** 一则使用者讯息加一条 AI 回复，等正文稳定后轮询 */
async function reply(ctx, text) {
  ctx.chat.push({ is_user: true, name: 'User', mes: '继续' });
  await runTracker(ctx, deps, 'poll');
  ctx.chat.push({ is_user: false, name: 'Alice', mes: text, swipe_id: 0 });
  await runTracker(ctx, deps, 'poll');
  await sleepPastSettle();
  return runTracker(ctx, deps, 'poll');
}

test('截止点：关着到聊天尾；开着停在最后一条 AI 回复之前，它后面的使用者楼层也一起等', () => {
  const chat = [{ is_user: false }, { is_user: true }, { is_user: false }, { is_user: true }];
  assert.equal(getAutoTrackEnd(chat, {}), 4);
  assert.equal(getAutoTrackEnd(chat, { trackSkipLatest: true }), 2);
  assert.equal(getAutoTrackEnd([{ is_user: true }], { trackSkipLatest: true }), 1, '还没有 AI 回复就没有可跳的');
  assert.equal(state.DEFAULT_SETTINGS.trackSkipLatest, false, '预设关');
});

test('开着时最新一楼不追、重 roll 也不追，下一条出来才追上一条', async () => {
  const { ctx, settings, tracked } = makeEnv();
  await runTracker(ctx, deps, 'manual');
  settings.trackSkipLatest = true;
  tracked.length = 0;

  await reply(ctx, '第一条回复：雷恩把她抱上床。');
  assert.equal(tracked.length, 0, '最新一楼先不追');

  // 重 roll 最新一楼
  ctx.chat[ctx.chat.length - 1].mes = '第一条回复（重 roll）：两人只是聊天。';
  ctx.eventSource.emit('message_swiped', ctx.chat.length - 1);
  await runTracker(ctx, deps, 'poll');
  await sleepPastSettle();
  await runTracker(ctx, deps, 'poll');
  assert.equal(tracked.length, 0, '重 roll 不花请求');

  await reply(ctx, '第二条回复：天亮了。');
  assert.equal(tracked.length, 1, '只追上一条');
  assert.match(tracked[0], /重 roll/, '追的是定案的那一版');
  assert.doesNotMatch(tracked[0], /天亮了/, '最新一楼不进这次分析');
});

test('接线：追踪页开关与读写都在位', () => {
  assert.match(read('settings.html'), /id="bs-bt-track-skip-latest"/);
  const controller = read('index.js');
  assert.match(controller, /setValue\('bs-bt-track-skip-latest', settings\.trackSkipLatest === true\)/);
  assert.match(controller, /settings\.trackSkipLatest = Boolean\(event\.currentTarget\?\.checked\)/);
});
