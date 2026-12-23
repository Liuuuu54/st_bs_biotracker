// 聊天键带角色卡归属：同名聊天不互撞、旧键搬迁、改名与删除。
import assert from 'node:assert/strict';
import test, { beforeEach } from 'node:test';

import * as host from '../scripts/host.js';
import * as state from '../scripts/state.js';

const CARDS = [{ name: '甲', avatar: '甲.png' }, { name: '乙', avatar: '乙.png' }];
const talk = (who) => [{ name: who, mes: `${who}的开场` }, { is_user: true, name: 'U', mes: `对${who}说话` }];

function makeHost({ card = 0, chatId = '第一章', chat = talk('甲'), metadata = {}, groupId = null } = {}) {
  const live = { card, chatId, chat, metadata, groupId, extensionSettings: {} };
  live.ctx = () => ({
    characters: CARDS,
    characterId: live.card,
    groupId: live.groupId,
    chatId: live.chatId,
    getCurrentChatId: () => live.chatId,
    chat: live.chat,
    chatMetadata: live.metadata,
    saveMetadataDebounced() {},
    extensionSettings: live.extensionSettings,
    saveSettingsDebounced() {},
    async saveSettings() {},
  });
  globalThis.SillyTavern = { getContext: live.ctx };
  return live;
}
const filled = (summary, revision = 10) => ({
  ...state.createEmptyChatState(), sceneSummary: summary, saveRevision: revision,
  characters: { A: { name: 'A', initialized: true, profile: { base: { race: '人类', stage: '卵泡期' } } } },
});
function withSnapshot(ctx, summary) {
  const chatState = filled(summary);
  chatState.snapshots = [{ messageCount: 2, messageDigest: state.buildMessageDigest(ctx, 2), boundarySignature: state.buildBoundaryMessageSignature(ctx, 2) }];
  return chatState;
}
const serveFiles = (byAvatar) => {
  globalThis.fetch = async (url, options) => {
    assert.equal(url, '/api/characters/chats');
    const files = byAvatar[JSON.parse(options.body).avatar_url];
    if (files === 'fail') return { ok: false };
    return { ok: true, json: async () => (files ? files.map((name) => ({ file_name: `${name}.jsonl` })) : { error: true }) };
  };
};

beforeEach(() => {
  delete globalThis.__TAURITAVERN__;
  delete globalThis.Luker;
  delete globalThis.localStorage;
});

test('两张卡的同名聊天各用各的键；启动时拿到的旧 ctx 也跟着目前的卡走', () => {
  const live = makeHost();
  const oldCtx = live.ctx();
  const settings = state.getSettings(oldCtx);
  state.getChatState(oldCtx, settings).sceneSummary = '甲的进度';
  live.card = 1;
  live.chat = talk('乙');
  assert.equal(state.getChatKey(oldCtx), '乙.png/第一章');
  assert.equal(state.getChatState(oldCtx, settings).sceneSummary || '', '');
  live.card = 0;
  assert.equal(state.getChatState(oldCtx, settings).sceneSummary, '甲的进度');
});

test('群组聊天用共同归属，不与角色聊天同名互撞', () => {
  const live = makeHost({ groupId: '1700000000000' });
  assert.equal(state.getChatKey(live.ctx()), 'group/第一章');
});

test('讯息签名与送模型的 chat_id 不含归属，升级后不会重复追踪', () => {
  const live = makeHost();
  assert.equal(state.getChatSignatureKey(live.ctx()), '第一章');
  assert.ok(state.buildSignature(live.ctx()).startsWith('第一章|2|user|U|'));
});

test('旧键：讯息对得上就搬过来，对不上就原样留给另一张卡', async () => {
  const live = makeHost();
  const settings = state.getSettings(live.ctx());
  settings.chatStates['第一章'] = withSnapshot(live.ctx(), '甲的旧进度');
  live.card = 1;
  live.chat = talk('乙');
  await state.hydrateChatStateFromHost(live.ctx(), settings);
  assert.equal(state.getChatState(live.ctx(), settings).sceneSummary || '', '');
  assert.ok(settings.chatStates['第一章']);
  live.card = 0;
  live.chat = talk('甲');
  await state.hydrateChatStateFromHost(live.ctx(), settings);
  assert.equal(settings.chatStates['甲.png/第一章'].sceneSummary, '甲的旧进度');
  assert.equal(settings.chatStates['第一章'], undefined);
});

test('旧键：改过开场白，整段摘要对不上但边界讯息对得上，仍然搬', async () => {
  const live = makeHost();
  const settings = state.getSettings(live.ctx());
  settings.chatStates['第一章'] = withSnapshot(live.ctx(), '甲的旧进度');
  live.chat = [{ name: '甲', mes: '改过的开场' }, live.chat[1]];
  await state.hydrateChatStateFromHost(live.ctx(), settings);
  assert.equal(settings.chatStates['甲.png/第一章'].sceneSummary, '甲的旧进度');
});

test('旧键属于别张卡时，仍从自己的聊天档接回进度', async () => {
  const live = makeHost({ card: 1, chat: talk('乙'), metadata: { bs_biotracker: { version: 1, chatState: filled('乙的进度') } } });
  const settings = state.getSettings(live.ctx());
  settings.chatStates['第一章'] = withSnapshot(makeHost().ctx(), '甲的旧进度');
  globalThis.SillyTavern = { getContext: live.ctx };
  await state.hydrateChatStateFromHost(live.ctx(), settings);
  assert.equal(state.getChatState(live.ctx(), settings).sceneSummary, '乙的进度');
  assert.equal(settings.chatStates['第一章'].sceneSummary, '甲的旧进度');
});

test('聊天改名：只搬同一张卡的那格，档名照宿主清理，较新的目标不覆盖', () => {
  const settings = { chatStates: { '甲.png/旧': filled('甲', 20), '乙.png/旧': filled('乙') } };
  assert.equal(state.renameChatStateKey(settings, { avatarId: '甲.png', groupId: null, oldFileName: '旧.jsonl', newFileName: '新:名?.jsonl' }), true);
  assert.deepEqual(Object.keys(settings.chatStates).sort(), ['乙.png/旧', '甲.png/新名'].sort());
  settings.chatStates['甲.png/再改'] = filled('较新', 30);
  state.renameChatStateKey(settings, { avatarId: '甲.png', oldFileName: '新名.jsonl', newFileName: '再改.jsonl' });
  assert.equal(settings.chatStates['甲.png/再改'].sceneSummary, '较新');
  assert.equal(settings.chatStates['甲.png/新名'], undefined);
  assert.equal(state.renameChatStateKey(settings, undefined), false);
});

test('角色卡改名：新旧键先并存，切到新卡名后才清旧键', () => {
  const settings = { chatStates: { '甲.png/一': filled('一'), '甲.png/二': filled('二'), '乙.png/一': filled('乙') } };
  assert.equal(state.copyCharacterChatStates(settings, '甲.png', '丙.png'), true);
  assert.equal(settings.chatStates['丙.png/一'], settings.chatStates['甲.png/一']);
  state.dropCharacterChatStates(settings, '甲.png');
  assert.deepEqual(Object.keys(settings.chatStates).sort(), ['丙.png/一', '丙.png/二', '乙.png/一'].sort());
});

test('删除聊天：只清档案真的不在的那张卡；查证失败就不清', async () => {
  const ctx = makeHost().ctx();
  const settings = { chatStates: { '甲.png/第一章': filled('甲'), '乙.png/第一章': filled('乙'), 'group/第一章': filled('群') } };
  serveFiles({ '甲.png': ['第二章'], '乙.png': ['第一章'] });
  assert.deepEqual(await state.findDeletedChatStateKeys(ctx, settings, '第一章'), ['甲.png/第一章']);
  serveFiles({ '乙.png': ['第一章'] });
  assert.deepEqual(await state.findDeletedChatStateKeys(ctx, settings, '第一章'), ['甲.png/第一章'], '整张卡已删除');
  serveFiles({ '甲.png': 'fail', '乙.png': 'fail' });
  assert.deepEqual(await state.findDeletedChatStateKeys(ctx, settings, '第一章'), []);
  assert.deepEqual(await state.findDeletedChatStateKeys(ctx, settings, '第一章', { group: true }), ['group/第一章']);
  assert.deepEqual(await state.findDeletedChatStateKeys(ctx, settings, ''), []);
});

test('删除聊天：还没搬的旧键照旧清掉，但已找到被删的那格时不动它', async () => {
  const ctx = makeHost().ctx();
  serveFiles({ '甲.png': [] });
  assert.deepEqual(await state.findDeletedChatStateKeys(ctx, { chatStates: { 第一章: filled('旧') } }, '第一章'), ['第一章']);
  assert.deepEqual(await state.findDeletedChatStateKeys(ctx, { chatStates: { 第一章: filled('旧'), '甲.png/第一章': filled('甲') } }, '第一章'), ['甲.png/第一章']);
});

test('TauriTavern：两张卡的同名聊天不共用稳定 id 快取', async () => {
  const live = makeHost();
  globalThis.__TAURITAVERN__ = { ready: Promise.resolve(), api: { chat: { current: { handle: () => ({ stableId: async () => `stable-${live.card}` }) } } } };
  assert.equal(await host.resolveHostChatId(live.ctx()), 'stable-0');
  live.card = 1;
  assert.equal(await host.resolveHostChatId(live.ctx()), 'stable-1');
});
