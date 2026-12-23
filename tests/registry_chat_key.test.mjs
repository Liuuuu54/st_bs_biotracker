// 1.6.5 回报：TauriTavern 2.5 手机上开了新聊天马上注册，「注册完成」但追踪页显示没有已注册角色。
// 注册请求等 API 的期间，聊天的 key 从档名换成 TT 的稳定 id，结果写进了出发时拿的旧物件。
import assert from 'node:assert/strict';
import test, { afterEach } from 'node:test';

import * as state from '../scripts/state.js';
import { runRegistry } from '../scripts/registry.js';

const ORIGINAL_FETCH = globalThis.fetch;

afterEach(() => {
  if (ORIGINAL_FETCH === undefined) delete globalThis.fetch;
  else globalThis.fetch = ORIGINAL_FETCH;
  delete globalThis.SillyTavern;
  delete globalThis.__TAURITAVERN__;
  delete globalThis.toastr;
});

function tauriChat(fileId, stableId) {
  const ctx = {
    chatId: fileId,
    getCurrentChatId() { return this.chatId; },
    name1: 'User',
    name2: '卡片角色',
    characterId: 0,
    characters: [{ name: '卡片角色', description: '角色卡描述', avatar: 'card.png' }],
    chat: [{ is_user: false, name: '卡片角色', mes: '开场白。' }],
    extensionSettings: {},
    saveSettingsDebounced() {},
  };
  const handle = {
    stableId: async () => (ctx.chatId === fileId ? stableId : `${ctx.chatId}-stable`),
    store: {
      listKeys: async () => ({ keys: [] }),
      getJson: async () => { throw new Error('Not found: Chat store entry not found'); },
      setJson: async () => {},
    },
  };
  globalThis.SillyTavern = { getContext: () => ctx };
  globalThis.__TAURITAVERN__ = { ready: Promise.resolve(), api: { chat: { current: { handle: () => handle } } } };
  const settings = state.getSettings(ctx);
  settings.apiUrl = 'https://example.test/v1';
  settings.model = 'test-model';
  return { ctx, settings };
}

/** 模型回一份最小的注册结果；回之前先跑 during（模拟等 API 期间宿主那边发生的事） */
function mockRegistryApi(during) {
  globalThis.fetch = async () => {
    await during?.();
    return {
      ok: true,
      status: 200,
      async text() {
        return JSON.stringify({ choices: [{ message: { content: JSON.stringify({ name: '苏桃', profile: { base: { age: 22, race: '人类' } } }) } }] });
      },
    };
  };
}

const names = (ctx, settings) => Object.keys(state.getChatState(ctx, settings).characters);

test('注册等 API 期间 key 从档名换成稳定 id：结果写进稳定 id 那一份，面板看得到', async () => {
  const { ctx, settings } = tauriChat('苏桃 - 新聊天-1', 'tt-stable-register-1');
  assert.equal(state.getChatKey(ctx), 'card.png/苏桃 - 新聊天-1', '刚开的聊天还没解析出稳定 id');
  mockRegistryApi(() => state.hydrateChatStateFromHost(ctx, settings));
  const character = await runRegistry(ctx, { targetName: '苏桃' });
  assert.equal(character.name, '苏桃');
  assert.equal(state.getChatKey(ctx), 'tt-stable-register-1');
  assert.deepEqual(names(ctx, settings), ['苏桃']);
});

test('稳定 id 解析出来时，档名 key 下已写的状态跟着搬过去', async () => {
  const { ctx, settings } = tauriChat('苏桃 - 新聊天-2', 'tt-stable-register-2');
  const early = state.getChatState(ctx, settings);
  early.characters['苏桃'] = state.createDefaultFemaleState('苏桃');
  await state.hydrateChatStateFromHost(ctx, settings);
  assert.deepEqual(names(ctx, settings), ['苏桃']);
  assert.equal(settings.chatStates['card.png/苏桃 - 新聊天-2'], undefined, '旧 key 不留空壳');
});

test('稳定 id 下已有资料时不被档名 key 的资料盖掉', async () => {
  const { ctx, settings } = tauriChat('苏桃 - 新聊天-3', 'tt-stable-register-3');
  const stable = state.createEmptyChatState();
  stable.characters['原本的人'] = state.createDefaultFemaleState('原本的人');
  settings.chatStates['tt-stable-register-3'] = stable;
  state.getChatState(ctx, settings).characters['苏桃'] = state.createDefaultFemaleState('苏桃');
  await state.hydrateChatStateFromHost(ctx, settings);
  assert.deepEqual(names(ctx, settings), ['原本的人']);
});

test('注册等 API 期间切到别的聊天：不写进任何一个聊天，回报要回原聊天重注册', async () => {
  const { ctx, settings } = tauriChat('苏桃 - 新聊天-4', 'tt-stable-register-4');
  await state.hydrateChatStateFromHost(ctx, settings);
  mockRegistryApi(() => { ctx.chatId = '别的聊天-4'; });
  await assert.rejects(runRegistry(ctx, { targetName: '苏桃' }), /注册请求期间切换了聊天/);
  assert.deepEqual(names(ctx, settings), []);
  ctx.chatId = '苏桃 - 新聊天-4';
  assert.deepEqual(names(ctx, settings), []);
});
