import assert from 'node:assert/strict';
import test from 'node:test';

import * as host from '../scripts/host.js';
import * as state from '../scripts/state.js';
import * as raceConfig from '../scripts/race_config.js';
import * as skillConfig from '../scripts/skill_config.js';
import { getTrackerToolDefinitions, isFailedAutoRetryBlocked } from '../scripts/tracker.js';
import { buildTrackerSystemPrompt } from '../scripts/prompts/rules.js';
import { applyToolCall } from '../scripts/tools.js';
import { applyInitialSkillTalentConfig, applyRegistryChildInheritance, applyRegistrySkillSetup, buildRegistrySkillSystemPrompt, buildRegistrySystemPrompt, buildWardrobePrepSystemPrompt, normalizeBreedingInferenceResult, resolveRegistryChildSource } from '../scripts/registry.js';

function resetGlobals() {
  delete globalThis.__TAURITAVERN__;
  delete globalThis.__TAURITAVERN_MAIN_READY__;
  delete globalThis.Luker;
  delete globalThis.SillyTavern;
  delete globalThis.ST_API;
  delete globalThis.openai_settings;
  delete globalThis.__bsBtWorldInfoModuleOverride__;
  delete globalThis.world_info;
  delete globalThis.world_info_settings;
  delete globalThis.selected_world_info;
  delete globalThis.getCharLorebooks;
  delete globalThis.getLorebookSettings;
  delete globalThis.TavernHelper;
}

test('standard SillyTavern keeps chatStates in extensionSettings', () => {
  resetGlobals();
  const ctx = {
    chatId: 'standard-chat',
    extensionSettings: {},
    saveSettingsDebounced() {},
  };
  globalThis.SillyTavern = { getContext: () => ctx };
  const settings = state.getSettings(ctx);
  assert.equal(Object.prototype.propertyIsEnumerable.call(settings, 'chatStates'), true);
  assert.equal(state.getChatKey(ctx), 'standard-chat');
  assert.match(JSON.stringify(settings), /"chatStates"/);
});

test('TauriTavern uses stableId and per-chat store without persisting chatStates globally', async () => {
  resetGlobals();
  let saved = null;
  const handle = {
    stableId: async () => 'stable-chat-42',
    store: {
      getJson: async () => ({
        version: 1,
        chatState: { characters: { Alice: { initialized: true } }, snapshots: [] },
      }),
      setJson: async ({ value }) => { saved = value; },
    },
  };
  const ctx = {
    chatId: 'fallback-chat',
    extensionSettings: {},
    saveSettingsDebounced() {},
  };
  globalThis.SillyTavern = { getContext: () => ctx };
  globalThis.__TAURITAVERN__ = {
    ready: Promise.resolve(),
    api: { chat: { current: { handle: () => handle } } },
  };

  const settings = state.getSettings(ctx);
  assert.equal(Object.prototype.propertyIsEnumerable.call(settings, 'chatStates'), false);
  assert.doesNotMatch(JSON.stringify(settings), /"chatStates"/);
  assert.equal(await state.hydrateChatStateFromHost(ctx, settings), true);
  assert.equal(state.getChatKey(ctx), 'stable-chat-42');
  state.saveSettings(ctx);
  await new Promise((resolve) => setTimeout(resolve, 350));
  assert.equal(saved?.chatState?.characters?.Alice?.initialized, true);
});

test('TauriTavern stable chat id survives a fresh getContext() object', async () => {
  resetGlobals();
  const handle = { stableId: async () => 'stable-chat-fresh-ctx' };
  const makeCtx = () => ({ chatId: 'fallback-fresh-ctx', extensionSettings: {}, saveSettingsDebounced() {} });
  globalThis.__TAURITAVERN__ = {
    ready: Promise.resolve(),
    api: { chat: { current: { handle: () => handle } } },
  };

  assert.equal(await host.resolveHostChatId(makeCtx()), 'stable-chat-fresh-ctx');
  // 宿主 getContext() 每次回新物件；自取 ctx 的渲染路径（技能名、时钟）必须仍命中稳定 id
  assert.equal(host.getHostChatId(makeCtx()), 'stable-chat-fresh-ctx');
});

test('Luker uses its chat sidecar without persisting chatStates globally', async () => {
  resetGlobals();
  let saved = null;
  const ctx = {
    chatId: 'luker-chat',
    extensionSettings: {},
    saveSettingsDebounced() {},
    async getChatState(namespace) {
      assert.equal(namespace, 'bs-biotracker');
      return { version: 1, chatState: { characters: { Alice: { initialized: true } }, snapshots: [] } };
    },
    async updateChatState(namespace, updater) {
      assert.equal(namespace, 'bs-biotracker');
      saved = await updater({});
    },
  };
  globalThis.Luker = { getContext: () => ctx };
  const settings = state.getSettings(ctx);
  assert.equal(host.getHostKind(), 'luker');
  assert.equal(Object.prototype.propertyIsEnumerable.call(settings, 'chatStates'), false);
  assert.equal(await state.hydrateChatStateFromHost(ctx, settings), true);
  state.saveSettings(ctx);
  await new Promise((resolve) => setTimeout(resolve, 350));
  assert.equal(saved?.chatState?.characters?.Alice?.initialized, true);
});

test('Luker 2.7 envelopes: ok state hydrates, ok:false read stays unconfirmed, ok:false write rejects', async () => {
  resetGlobals();
  let read = { ok: true, state: { version: 1, chatState: { characters: { Alice: { initialized: true } }, snapshots: [] } } };
  let write = { ok: true, state: {}, updated: true };
  const ctx = {
    chatId: 'luker-envelope',
    extensionSettings: {},
    saveSettingsDebounced() {},
    async getChatState() { return read; },
    async updateChatState(namespace, updater) { await updater({}); return write; },
  };
  globalThis.Luker = { getContext: () => ctx };
  const settings = state.getSettings(ctx);
  assert.equal(await state.hydrateChatStateFromHost(ctx, settings), true);
  assert.equal(state.getChatState(ctx, settings).characters.Alice.initialized, true);
  write = { ok: false, reason: 'conflict', hint: 'retry later' };
  await assert.rejects(state.saveSettingsNow(ctx), /conflict/);

  resetGlobals();
  read = { ok: false, state: null, reason: 'transport_error' };
  const other = { ...ctx, chatId: 'luker-envelope-failed' };
  globalThis.Luker = { getContext: () => other };
  const otherSettings = state.getSettings(other);
  assert.equal(await state.hydrateChatStateFromHost(other, otherSettings), false);
  assert.equal(host.isHostChatStateConfirmed(other), false);
  resetGlobals();
});

test('a forked chat inherits a matching snapshot, but the placeholder key during a card switch does not', () => {
  resetGlobals();
  const chat = [{ name: 'A', is_user: false, mes: '开场' }, { name: 'U', is_user: true, mes: '你好' }];
  const extensionSettings = {};
  const source = { chatId: 'origin', characterId: 3, chat, extensionSettings, saveSettingsDebounced() {} };
  globalThis.SillyTavern = { getContext: () => source };
  const settings = state.getSettings(source);
  const origin = state.getChatState(source, settings);
  origin.characters.甲 = state.createDefaultFemaleState('甲');
  state.recordChatStateSnapshot(source, origin, { reason: 'seed' });

  const switching = { characterId: 3, chat, extensionSettings, saveSettingsDebounced() {} };
  assert.equal(host.isPlaceholderHostChatId(switching), true);
  assert.equal(Object.keys(state.getChatState(switching, settings).characters).length, 0, '临时键不复制分支资料');
  assert.equal('3:solo' in settings.chatStates, false, '临时键的空状态不写进设定');

  const fork = { chatId: 'fork', characterId: 3, chat, extensionSettings, saveSettingsDebounced() {} };
  assert.equal(host.isPlaceholderHostChatId(fork), false);
  assert.ok(state.getChatState(fork, settings).characters.甲, '真正的分支聊天照常继承');
  resetGlobals();
});

test('TauriTavern without an open chat: a throwing chat handle does not break saving settings', async () => {
  resetGlobals();
  globalThis.__TAURITAVERN__ = { ready: Promise.resolve(), api: { chat: { current: { handle() { throw new Error('Failed to resolve active character id'); } } } } };
  const ctx = { extensionSettings: {}, saveSettingsDebounced() {} };
  globalThis.SillyTavern = { getContext: () => ctx };
  const settings = state.getSettings(ctx);
  state.getChatState(ctx, settings);
  assert.doesNotThrow(() => state.saveSettings(ctx));
  await assert.doesNotReject(state.saveSettingsNow(ctx));
  resetGlobals();
});

test('a confirmed-empty chat gets no blank sidecar; real data and its later clearing are still written', async () => {
  for (const kind of ['luker', 'tauritavern']) {
    resetGlobals();
    const writes = [];
    const ctx = { chatId: `empty-${kind}`, extensionSettings: {}, saveSettingsDebounced() {} };
    if (kind === 'luker') {
      Object.assign(ctx, { async getChatState() { return { ok: true, state: null }; }, async updateChatState(ns, updater) { writes.push(await updater({})); return { ok: true }; } });
      globalThis.Luker = { getContext: () => ctx };
    } else {
      const store = { async hasKey() { return false; }, async getJson() { return null; }, async setJson({ value }) { writes.push(value); } };
      globalThis.__TAURITAVERN__ = { ready: Promise.resolve(), api: { chat: { current: { handle: () => ({ stableId: async () => `empty-${kind}`, store }), windowInfo: async () => ({ totalCount: 0 }) } } } };
      globalThis.SillyTavern = { getContext: () => ctx };
    }
    const settings = state.getSettings(ctx);
    await state.hydrateChatStateFromHost(ctx, settings);
    assert.equal(host.isHostChatStateConfirmed(ctx), true, kind);
    await state.saveSettingsNow(ctx);
    assert.equal(writes.length, 0, `${kind}: blank state for a chat without a sidecar`);
    state.getChatState(ctx, settings).characters.甲 = { initialized: true };
    await state.saveSettingsNow(ctx);
    assert.equal(writes.length, 1, `${kind}: real data is written`);
    delete state.getChatState(ctx, settings).characters.甲;
    await state.saveSettingsNow(ctx);
    assert.equal(writes.length, 2, `${kind}: clearing written data still reaches the sidecar`);
  }
  resetGlobals();
});

test('character additional worldbooks come from charLore for the current character only', async () => {
  resetGlobals();
  const ctx = {
    characterId: 0,
    characters: [{ name: '雪之下 琉璃', avatar: '雪之下 琉璃.png' }],
    extensionSettings: {},
    saveSettingsDebounced() {},
  };
  globalThis.SillyTavern = { getContext: () => ctx };
  globalThis.__bsBtWorldInfoModuleOverride__ = {
    selected_world_info: ['全局书'],
    world_info: {
      globalSelect: ['全局书'],
      charLore: [
        { name: '雪之下 琉璃', extraBooks: ['性格适配衣橱', '性格适配衣橱', ' '] },
        { name: '别的角色', extraBooks: ['别人的书'] },
      ],
    },
  };
  assert.deepEqual(await state.getCharacterAdditionalWorldBookNames(ctx), ['性格适配衣橱']);
  assert.deepEqual(await state.getActiveGlobalWorldBookNames(), ['全局书']);
  resetGlobals();
});

test('world-info fallbacks cover TavernHelper and settings globals when module import fails', async () => {
  resetGlobals();
  const ctx = {
    characterId: 0,
    characters: [{ name: '艾拉', avatar: 'aila.png' }],
    extensionSettings: {},
    saveSettingsDebounced() {},
  };
  globalThis.SillyTavern = { getContext: () => ctx };
  globalThis.__bsBtWorldInfoModuleOverride__ = null; // 模组 import 失败（酒馆助手 iframe 注入场景）
  globalThis.world_info = { globalSelect: ['设置里的全局书'], charLore: [{ name: 'aila', extraBooks: ['设置里的附加书'] }] };
  globalThis.TavernHelper = {
    getLorebookSettings: async () => ({ selected_global_lorebooks: ['助手全局书'] }),
    getCharLorebooks: async () => ({ additional: ['助手附加书'] }),
  };
  assert.deepEqual(await state.getActiveGlobalWorldBookNames(), ['设置里的全局书', '助手全局书']);
  assert.deepEqual(await state.getCharacterAdditionalWorldBookNames(ctx), ['助手附加书', '设置里的附加书']);
  resetGlobals();
});

test('skill-ized worldbook comments collapse to their title line and keep matching', () => {
  const skillComment = '战斗隐奸侵扰\n\n<!-- ACU_SKILL_META_START\n{"version":1,"description":"..."}\n-->';
  assert.equal(state.sanitizeWorldbookEntryDisplayName(skillComment), '战斗隐奸侵扰');
  assert.equal(state.getWorldbookEntryDisplayName({ comment: skillComment }), '战斗隐奸侵扰');
  const selected = new Set(['战斗隐奸侵扰']);
  assert.equal(state.worldbookSelectionMatches(selected, '数据库 :: 战斗隐奸侵扰', '战斗隐奸侵扰'), true);
  const selectedFull = new Set(['数据库 :: 战斗隐奸侵扰']);
  assert.equal(state.worldbookSelectionMatches(selectedFull, '数据库 :: 战斗隐奸侵扰', '战斗隐奸侵扰'), true);
  assert.equal(state.worldbookSelectionMatches(selectedFull, '别的书 :: 战斗隐奸侵扰', '别的名字'), false);
});

test('TauriTavern chat state load caches Not-found results and dedupes concurrent probes', async () => {
  resetGlobals();
  let getJsonCalls = 0;
  let saved = null;
  const handle = {
    stableId: async () => 'stable-missing-chat',
    store: {
      getJson: async () => {
        getJsonCalls += 1;
        throw new Error('Not found: Chat store entry not found: some/path/chat-state-v1.json');
      },
      setJson: async ({ value }) => { saved = value; },
    },
  };
  const ctx = { chatId: 'fallback-missing', extensionSettings: {}, saveSettingsDebounced() {} };
  globalThis.SillyTavern = { getContext: () => ctx };
  globalThis.__TAURITAVERN__ = {
    ready: Promise.resolve(),
    api: { chat: { current: { handle: () => handle } } },
  };

  const [first, second] = await Promise.all([host.loadHostChatState(ctx), host.loadHostChatState(ctx)]);
  assert.equal(first, null);
  assert.equal(second, null);
  assert.equal(getJsonCalls, 1, 'concurrent probes collapse into a single store read');
  assert.equal(await host.loadHostChatState(ctx), null);
  assert.equal(getJsonCalls, 1, 'known-missing chats are not probed again');

  await host.resolveHostChatId(ctx);
  host.scheduleHostChatStateSave(ctx, { characters: {}, snapshots: [] });
  await new Promise((resolve) => setTimeout(resolve, 350));
  assert.equal(saved, null, 'a blank state is not written for a chat known to have no sidecar');
  host.scheduleHostChatStateSave(ctx, { characters: { 甲: { initialized: true } }, snapshots: [] });
  await new Promise((resolve) => setTimeout(resolve, 350));
  assert.equal(saved?.version, 1);
  await host.loadHostChatState(ctx);
  assert.equal(getJsonCalls, 2, 'saving clears the known-missing marker so state is probed again');
});

test('TauriTavern agent barrier waits for completed runs', async () => {
  resetGlobals();
  let events = [{ type: 'model_completed' }];
  globalThis.__TAURITAVERN__ = {
    ready: Promise.resolve(),
    api: { agent: { readEvents: async ({ runId }) => { assert.equal(runId, 'agent-1'); return { events }; } } },
  };
  const message = { extra: { tauritavern: { agent: { runId: 'agent-1' } } } };
  assert.equal((await host.getHostAgentRunBarrier({}, message)).state, 'pending');
  events = [{ type: 'chat_commit_completed' }, { type: 'run_completed' }];
  assert.equal((await host.getHostAgentRunBarrier({}, message)).state, 'completed');
  events = [{ type: 'run_failed' }];
  assert.equal((await host.getHostAgentRunBarrier({}, message)).state, 'aborted');
});

test('TauriTavern history view preserves absolute message indexes', async () => {
  resetGlobals();
  const messages = Array.from({ length: 450 }, (_, index) => ({ mes: `m${index}` }));
  const makePage = (start, end) => ({
    startIndex: start,
    totalCount: messages.length,
    messages: messages.slice(start, end),
    cursor: start,
    hasMoreBefore: start > 0,
  });
  const handle = {
    history: {
      tail: async ({ limit }) => makePage(Math.max(0, messages.length - limit), messages.length),
      before: async (page, { limit }) => makePage(Math.max(0, page.startIndex - limit), page.startIndex),
    },
  };
  const ctx = { chatId: 'history-chat', chat: messages.slice(-20) };
  globalThis.SillyTavern = { getContext: () => ctx };
  globalThis.__TAURITAVERN__ = {
    ready: Promise.resolve(),
    api: {
      chat: {
        current: {
          windowInfo: async () => ({ totalCount: messages.length }),
          handle: () => handle,
        },
      },
    },
  };

  const view = await host.refreshHostChatView(ctx, { resumeIndexes: [300], contextSize: 12 });
  assert.equal(view.length, 450);
  assert.equal(view[288]?.mes, 'm288');
  assert.equal(view[449]?.mes, 'm449');
  assert.equal(view[287], undefined);
});

test('host facades preserve API receivers and replace event subscriptions', async () => {
  resetGlobals();
  const listeners = new Map();
  globalThis.ST_API = {
    worldBook: {
      marker: 'worldbook',
      async get({ name }) {
        assert.equal(this.marker, 'worldbook');
        return { worldBook: { name } };
      },
    },
    preset: {
      marker: 'preset',
      async list() {
        assert.equal(this.marker, 'preset');
        return { presets: [] };
      },
      async get({ name }) {
        assert.equal(this.marker, 'preset');
        return { preset: { name } };
      },
    },
  };
  const ctx = {
    event_types: { CHAT_CHANGED: 'chat-changed' },
    eventSource: {
      on(type, handler) { listeners.set(type, handler); },
      off(type, handler) {
        if (listeners.get(type) === handler) listeners.delete(type);
      },
    },
  };

  assert.equal((await host.getHostWorldBook('book'))?.name, 'book');
  assert.equal((await host.getHostPreset('preset'))?.name, 'preset');
  await host.listHostPresets();
  let count = 0;
  let unsubscribe = host.replaceHostEventSubscription(ctx, 'chatChanged', null, () => { count += 1; });
  listeners.get('chat-changed')();
  unsubscribe = host.replaceHostEventSubscription(ctx, 'chatChanged', unsubscribe, () => { count += 10; });
  listeners.get('chat-changed')();
  unsubscribe();
  assert.equal(count, 11);
  assert.equal(listeners.has('chat-changed'), false);
});

test('failed automatic request is blocked only for the same last message', () => {
  resetGlobals();
  const ctx = {
    chatId: 'retry-chat',
    chat: [{ is_user: false, name: 'Alice', mes: 'first reply' }],
  };
  globalThis.SillyTavern = { getContext: () => ctx };
  const chatState = state.createEmptyChatState();
  chatState.lastFailedChatSignature = state.buildSignature(ctx, ctx.chat.length);
  assert.equal(isFailedAutoRetryBlocked(ctx, chatState), true);
  ctx.chat.push({ is_user: false, name: 'Alice', mes: 'new reply' });
  assert.equal(isFailedAutoRetryBlocked(ctx, chatState), false);
});

test('chat state counting ignores empty stored keys', () => {
  assert.equal(state.isChatStateEffectivelyEmpty(state.createEmptyChatState()), true);
  const populated = state.createEmptyChatState();
  populated.characters.Alice = { initialized: true };
  assert.equal(state.isChatStateEffectivelyEmpty(populated), false);
});

test('battery defaults to 8192, preserves saved budgets and clamps outliers', () => {
  resetGlobals();
  const ctx = { chatId: 'token-budget', extensionSettings: {}, saveSettingsDebounced() {} };
  globalThis.SillyTavern = { getContext: () => ctx };
  const settings = state.getSettings(ctx);
  assert.equal(settings.trackerTokenBudget, 8192);
  settings.trackerTokenBudget = 4096;
  assert.equal(state.getSettings(ctx).trackerTokenBudget, 4096);
  settings.trackerTokenBudget = 999999;
  assert.equal(state.getSettings(ctx).trackerTokenBudget, 100000);
  assert.equal(settings.lukerMultiAgentManualOnly, true);
});

test('description updates send only changed or flagged fields; stale fields are named per present character', () => {
  const prompt = buildTrackerSystemPrompt('', null, {});
  assert.equal(prompt.includes('[descriptions 更新规则]'), true);
  assert.equal(prompt.includes('只传本轮受剧情'), true);
  assert.equal(prompt.includes('所有既有子字段'), false);
  assert.equal(prompt.includes('[descriptions 待确认]'), false);
  const flagged = buildTrackerSystemPrompt('', null, { existing_state: {
    Alice: { name: 'Alice', profile: { staleDescriptionFields: { normalDescription: ['腹部', '症状'] } } },
    Bea: { name: 'Bea', offscreen: true, profile: { staleDescriptionFields: { normalDescription: ['状态'] } } },
  } });
  assert.match(flagged, /\[descriptions 待确认\][\s\S]*- Alice normalDescription：腹部、症状/);
  assert.equal(flagged.includes('Bea normalDescription'), false);
});

test('the retired full description switch is dropped on load', () => {
  resetGlobals();
  const ctx = { chatId: 'x', characterId: 1, extensionSettings: { bs_biotracker: { requireFullDescriptionUpdates: true, chatStates: {} } }, saveSettingsDebounced() {} };
  globalThis.SillyTavern = { getContext: () => ctx };
  const settings = state.getSettings(ctx);
  assert.equal('requireFullDescriptionUpdates' in settings, false);
});

test('wardrobe supplement stays small and uses semantic clothing fields', () => {
  const prompt = buildWardrobePrepSystemPrompt({}, {});
  assert.equal(prompt.includes('一般补充 2-4 项'), true);
  assert.equal(prompt.includes('只有用户要求整理、汰换、丢掉不合身衣物时才输出 remove'), true);
  assert.equal(prompt.includes('不得丢掉 payload.existing_outfit 正在穿的衣物'), true);
  assert.equal(prompt.includes('fitProfile'), true);
  assert.equal(prompt.includes('不改变当前穿着'), true);
  assert.equal(prompt.includes('不要输出数值四维'), true);
});

test('psychology has no tool of its own: shifts ride on bsRecordExperience cognition', () => {
  const settings = { diaryRecentLimit: 0 };
  const tools = getTrackerToolDefinitions(settings, {
    Alice: { profile: { psychology: { stageProfiles: { mens: { mastery: { 0: '自定义表现' } } } } } },
  });
  assert.equal(tools.some((tool) => tool.name === 'bsUpdatePsychology'), false);
  const record = tools.find((tool) => tool.name === 'bsRecordExperience');
  assert.ok(record.input_schema.properties.psychology.properties.acceptance);
});

test('tracker prompt omits psychology guidance when no breeding inference exists', () => {
  const prompt = buildTrackerSystemPrompt('', null, {
    diary_enabled: true,
    wardrobe_enabled: false,
    breeding_psychology_enabled: false,
  });
  assert.equal(prompt.includes('[psychology]'), false);
  assert.equal(prompt.includes('bsUpdatePsychology'), false);
});

test('wardrobe is automatic while psychology still requires inferred stage profiles', () => {
  const chatState = state.createEmptyChatState();
  chatState.characters.Alice = state.createDefaultFemaleState('Alice');
  assert.equal(applyToolCall(chatState, {
    name: 'bsAddWardrobeItem',
    arguments: { female: 'Alice', item: { id: 1, name: '外套', note: '黑色外套', slot: 'accessory', category: 'outerwear', effects: ['masking_up'] } },
  }).applied, true);
  const result = applyToolCall(chatState, {
    name: 'bsRecordExperience',
    arguments: { female: 'Alice', action: 'cognition', time: '一日', method: 'perception', content: '她觉得自己越来越懂身体的节奏', psychology: { mastery: 'slight_increase' } },
  });
  assert.match(result.message, /还没有推演繁育心理/);
  assert.equal(chatState.characters.Alice.profile.cognitionRecords.at(-1).psychology, undefined);
});

test('the first description update can initialize a blank registered field', () => {
  const chatState = state.createEmptyChatState();
  chatState.characters.Alice = state.createDefaultFemaleState('Alice');
  chatState.characters.Alice.initialized = true;
  const result = applyToolCall(chatState, {
    name: 'bsSetDescription',
    arguments: { female: 'Alice', options: { pregnantDescription: { 胎况: '已着床，等待后续观察' } } },
  });
  assert.equal(result.applied, true);
  assert.deepEqual(chatState.characters.Alice.profile.descriptions.pregnantDescription, [{ name: '胎况', value: '已着床，等待后续观察', updatedAt: 0 }]);
});

test('breeding inference accepts psychology-wrapped stage profiles', () => {
  const stageProfiles = { mens: { mastery: { 0: '自定义表现' } } };
  const normalized = normalizeBreedingInferenceResult({
    profile: { psychology: { mens: { mastery_value: 42 }, stageProfiles } },
  });
  assert.equal(normalized.mens.mastery_value, 42);
  assert.equal(normalized.stageProfiles, stageProfiles);
});

test('registry prompt delegates diary writing to the dedicated diary flow', () => {
  const prompt = buildRegistrySystemPrompt({}, { includeBreedingPsychology: false });
  assert.equal(prompt.includes('首篇日记'), false);
  assert.equal(prompt.includes('"diary"'), false);
});

test('skill and talent curves use square requirements and stop at level 10', () => {
  assert.equal(skillConfig.requiredExp(1), 100);
  assert.equal(skillConfig.requiredExp(2), 400);
  assert.equal(skillConfig.requiredExp(9), 8100);
  assert.deepEqual(skillConfig.addSkillExperience({ skillId: 1, level: 1, exp: 0 }, 500), { skillId: 1, level: 3, exp: 0 });
  assert.deepEqual(skillConfig.addSkillExperience({ skillId: 1, level: 9, exp: 0 }, 999999), { skillId: 1, level: 10, exp: 0 });
  assert.deepEqual(skillConfig.addTalentExperience({ skillId: 1, level: 0, exp: 0 }, 100), { skillId: 1, level: 1, exp: 0 });
  assert.deepEqual(skillConfig.addTalentExperience({ skillId: 1, level: 1, exp: 50 }, -200), { skillId: 1, level: 0, exp: -50 });
  assert.deepEqual(skillConfig.addTalentExperience({ skillId: 1, level: 0, exp: -50 }, 150), { skillId: 1, level: 1, exp: 0 });
  const removed = skillConfig.removeSkillDefinition([
    { id: 1, name: '剑术', description: '剑的运用。', body: 'any' },
    { id: 2, name: '弓术', description: '弓的运用。', body: 'any' },
  ], '剑术');
  assert.equal(removed.ok, true);
  assert.deepEqual(removed.catalog, [{ id: 2, name: '弓术', description: '弓的运用。', body: 'any' }]);
  let history = [];
  for (let index = 0; index < 105; index += 1) {
    history = skillConfig.appendSkillHistory(history, {
      skillId: 1, fromLevel: 0, toLevel: 1, reason: `事件 ${index}`, source: 'story', timestamp: index,
    });
  }
  assert.equal(history.length, 100);
  assert.equal(history[0].reason, '事件 5');
});

test('LLM must register a described global skill before awakening and training it', () => {
  const chatState = state.createEmptyChatState();
  chatState.characters.Alice = state.createDefaultFemaleState('Alice');
  assert.equal(applyToolCall(chatState, {
    name: 'bsRegisterSkillDefinition', arguments: { name: '剑术', description: '' },
  }).applied, false);
  assert.equal(applyToolCall(chatState, {
    name: 'bsRegisterSkillDefinition', arguments: { name: '剑术', description: '以长剑攻防的实战技巧。' },
  }).applied, true);
  const result = applyToolCall(chatState, {
    name: 'bsTrainSkill',
    arguments: {
      female: 'Alice',
      skill: '剑术',
      skillExp: 500,
      awaken: true,
      reason: '连续完成基础挥剑与一次实战格挡。',
    },
  });
  assert.equal(result.applied, true, result.message);
  assert.deepEqual(chatState.skillCatalog, [{ id: 1, name: '剑术', description: '以长剑攻防的实战技巧。', body: 'any' }]);
  assert.deepEqual(chatState.characters.Alice.profile.skills[0], { skillId: 1, level: 3, exp: 0 });
  assert.deepEqual(result.notify, {
    type: 'skill_awakened', female: 'Alice', skillId: 1, skillName: '剑术', fromLevel: 0, toLevel: 3,
    awakened: true, text: 'Alice觉醒了技能「剑术」，并提升至 Lv3',
  });
  assert.deepEqual(chatState.characters.Alice.profile.skillHistory.map(({ timestamp, ...entry }) => entry), [{
    skillId: 1, fromLevel: 0, toLevel: 3, reason: '连续完成基础挥剑与一次实战格挡。', source: 'story',
  }]);
  assert.equal(Number.isInteger(chatState.characters.Alice.profile.skillHistory[0].timestamp), true);
  assert.equal(state.summarizeOperationLogs([{ name: 'bsTrainSkill', applied: true, message: 'ok', notify: result.notify }])[0].notify.text, result.notify.text);
  const noLevel = applyToolCall(chatState, {
    name: 'bsTrainSkill', arguments: { female: 'Alice', skill: '剑术', skillExp: 1, reason: '短暂复习基本架势。' },
  });
  assert.equal(noLevel.notify, undefined);
  assert.equal(chatState.characters.Alice.profile.skillHistory.length, 1);
});

test('registry skill prompt reuses catalog and atomically creates described missing skills', () => {
  const chatState = state.createEmptyChatState();
  chatState.characters.Alice = state.createDefaultFemaleState('Alice');
  chatState.skillCatalog = [{ id: 1, name: '剑术', description: '以剑进行攻防的技巧。' }];
  chatState.nextSkillId = 2;
  const character = applyRegistrySkillSetup(chatState, 'Alice', {
    skillDefinitions: [{ name: '魔力感知', description: '感知周遭魔力流动与异常的能力。' }],
    initialSkills: [{ skill: '剑术', level: 2, exp: 10 }],
    initialTalents: [{ skill: '魔力感知', level: -1, exp: 20 }],
  });
  assert.deepEqual(chatState.skillCatalog.map(({ id, name }) => ({ id, name })), [
    { id: 1, name: '剑术' },
    { id: 2, name: '魔力感知' },
  ]);
  assert.equal(chatState.nextSkillId, 3);
  assert.deepEqual(character.profile.skills, [{ skillId: 1, level: 2, exp: 10 }]);
  assert.deepEqual(character.profile.talents, [{ skillId: 2, level: -1, exp: -20 }]);
  assert.deepEqual(character.profile.skillHistory, []);

  const before = JSON.stringify(chatState);
  assert.throws(() => applyRegistrySkillSetup(chatState, 'Alice', {
    skillDefinitions: [{ name: '无描述技能', description: '' }],
    initialSkills: [{ skill: '无描述技能', level: 1, exp: 0 }],
  }), /必须填写定义描述/);
  assert.equal(JSON.stringify(chatState), before);
});

test('dedicated registry skill prompt requires catalog reuse and described new definitions', () => {
  const prompt = buildRegistrySkillSystemPrompt({
    skillPrompt: '她擅长剑术。',
    skillBaselinePrompt: '只建立正格冒险技能，不使用调教技能。',
  });
  assert.match(prompt, /payload\.skill_catalog/);
  assert.match(prompt, /不得用近义词建立重复技能/);
  assert.match(prompt, /每个新定义必须同时提供 name 与明确说明技能范围的 description/);
  assert.match(prompt, /initialSkills/);
  assert.match(prompt, /initialTalents/);
  assert.match(prompt, /严格遵守 payload\.skill_baseline_prompt/);
  assert.match(prompt, /即使图鉴已有被基准排除的技能/);
});

test('skill ids are never reused and snapshots restore catalog plus allocator', () => {
  resetGlobals();
  const chatState = state.createEmptyChatState();
  applyToolCall(chatState, { name: 'bsRegisterSkillDefinition', arguments: { name: '剑术', description: '剑的运用。' } });
  applyToolCall(chatState, { name: 'bsRegisterSkillDefinition', arguments: { name: '弓术', description: '弓的运用。' } });
  const removed = skillConfig.removeSkillDefinition(chatState.skillCatalog, 2);
  chatState.skillCatalog = removed.catalog;
  assert.equal(chatState.nextSkillId, 3);
  applyToolCall(chatState, { name: 'bsRegisterSkillDefinition', arguments: { name: '枪术', description: '长枪的运用。' } });
  assert.deepEqual(chatState.skillCatalog.map((item) => item.id), [1, 3]);
  assert.equal(chatState.nextSkillId, 4);
  chatState.skillBaselinePrompt = '只追踪冒险技能。';

  const ctx = { chatId: 'snapshot-skill-test', chat: [] };
  state.recordChatStateSnapshot(ctx, chatState, { reason: 'skill_snapshot' });
  const snapshot = chatState.snapshots.at(-1);
  chatState.skillCatalog = [{ id: 99, name: '错误定义', description: '不应保留。' }];
  chatState.nextSkillId = 100;
  chatState.skillBaselinePrompt = '错误基准';
  state.restoreChatStateFromSnapshot(chatState, snapshot);
  assert.deepEqual(chatState.skillCatalog.map((item) => item.id), [1, 3]);
  assert.equal(chatState.nextSkillId, 4);
  assert.equal(chatState.skillBaselinePrompt, '只追踪冒险技能。');
});

test('middle-pregnancy training passes talent to one randomly selected fetus through childbirth', () => {
  const chatState = state.createEmptyChatState();
  applyToolCall(chatState, {
    name: 'bsRegisterSkillDefinition', arguments: { name: '魔力感知', description: '辨识周遭魔力流动。' },
  });
  const mother = state.createDefaultFemaleState('Alice');
  mother.initialized = true;
  mother.profile.base.stage = '孕中期';
  mother.profile.pregnant.fetuses = [
    { fathers: 'Bob', provider: null, race: '人类', gender: '女', embryoType: '胎生', weight: 1.25, affinity: 50 },
    { fathers: 'Bob', provider: null, race: '人类', gender: '男', embryoType: '胎生', affinity: -25 },
    { fathers: 'Bob', provider: null, race: '人类', gender: '女', embryoType: '胎生', affinity: 0 },
  ];
  mother.profile.pregnant.fetusesCount = 3;
  chatState.characters.Alice = mother;

  const originalRandom = Math.random;
  let trained;
  try {
    Math.random = () => 0;
    trained = applyToolCall(chatState, {
      name: 'bsTrainSkill',
      arguments: {
        female: 'Alice',
        skill: '魔力感知',
        skillExp: 200,
        awaken: true,
        reason: '在胎教仪式中反复引导魔力共鸣。',
      },
    });
  } finally {
    Math.random = originalRandom;
  }
  assert.equal(trained.applied, true, trained.message);
  const fetuses = chatState.characters.Alice.profile.pregnant.fetuses;
  assert.deepEqual(fetuses[0].talents[0], { skillId: 1, level: 2, exp: 0 });
  assert.equal(fetuses[1].talents, undefined);
  assert.deepEqual(fetuses[2].talents, undefined);

  assert.equal(applyToolCall(chatState, { name: 'bsChildbirth', arguments: { female: 'Alice' } }).applied, true);
  assert.deepEqual(chatState.characters.Alice.profile.children[0].talents[0], { skillId: 1, level: 2, exp: 0 });
  assert.equal(chatState.characters.Alice.profile.children[0].birthWeightRatio, 1.25);
  assert.equal(chatState.characters.Alice.profile.children[0].birthAffinity, 50);
  assert.equal(applyToolCall(chatState, {
    name: 'bsRecordExperience', arguments: { female: 'Alice', action: 'child', time: '今日', childIndex: 0, name: '莉亚' },
  }).applied, true);
  chatState.characters['莉亚'] = state.createDefaultFemaleState('莉亚');
  const registered = applyInitialSkillTalentConfig(chatState, '莉亚', {
    skills: [], talents: [{ skill: '魔力感知', level: 2, exp: 0 }],
  });
  assert.deepEqual(registered.profile.talents, [{ skillId: 1, level: 2, exp: 0 }]);
  assert.deepEqual(registered.profile.skills, []);
});

test('child registration source fixes race, inherits talents and prevents duplicate selection', () => {
  const chatState = state.createEmptyChatState();
  chatState.skillCatalog = [{ id: 1, name: '魔力感知', description: '辨识魔力流动。' }];
  const mother = state.createDefaultFemaleState('Alice');
  mother.profile.children = [{
    name: '莉亚', fathers: 'Bob', gender: '女', race: '精灵混血', derivedType: '魔女', age: 18,
    birthWeightRatio: 1.12, birthAffinity: 30, talents: [{ skillId: 1, level: 2, exp: 40 }],
  }];
  chatState.characters.Alice = mother;
  chatState.characters['莉亚'] = state.createDefaultFemaleState('莉亚');
  chatState.characters['莉亚'].profile.base.race = '错误种族';
  const source = { motherName: 'Alice', childIndex: 0 };
  assert.equal(resolveRegistryChildSource(chatState, source)?.child?.birthAffinity, 30);
  const result = applyRegistryChildInheritance(chatState, '莉亚', source);
  assert.equal(result.character.profile.base.race, '精灵混血');
  assert.equal(result.character.profile.base.derivedType, '魔女');
  assert.deepEqual(result.character.profile.talents, [{ skillId: 1, level: 2, exp: 40 }]);
  assert.deepEqual(result.character.profile.childSource, {
    motherName: 'Alice',
    childIndex: 0,
    inheritedTalents: [{ skillId: 1, level: 2, exp: 40 }],
  });
  assert.equal(mother.profile.children[0].registeredAs, '莉亚');
  const skillSetup = applyRegistrySkillSetup(chatState, '莉亚', {
    skillDefinitions: [], initialSkills: [], initialTalents: [{ skill: '魔力感知', level: -5, exp: -10 }],
  });
  assert.deepEqual(skillSetup.profile.talents, [{ skillId: 1, level: 2, exp: 40 }]);
  delete chatState.characters.Alice;
  const setupAfterSourceRemoval = applyRegistrySkillSetup(chatState, '莉亚', {
    skillDefinitions: [], initialSkills: [], initialTalents: [{ skill: '魔力感知', level: -5, exp: -10 }],
  });
  assert.deepEqual(
    setupAfterSourceRemoval.profile.talents,
    [{ skillId: 1, level: 2, exp: 40 }],
    'the registered child keeps its birth talent snapshot after the mother record is removed',
  );
  delete setupAfterSourceRemoval.profile.childSource.inheritedTalents;
  const migratedLegacySetup = applyRegistrySkillSetup(chatState, '莉亚', {
    skillDefinitions: [], initialSkills: [], initialTalents: [],
  });
  assert.deepEqual(
    migratedLegacySetup.profile.childSource.inheritedTalents,
    [{ skillId: 1, level: 2, exp: 40 }],
    'legacy child sources migrate the character current talents when the mother record is already missing',
  );
  assert.deepEqual(migratedLegacySetup.profile.talents, [{ skillId: 1, level: 2, exp: 40 }]);
  assert.match(buildRegistrySkillSystemPrompt({ inheritedTalentsLocked: true }), /固定继承内容/);
  assert.match(buildRegistrySystemPrompt({}, {
    declaredRace: '[魔女]精灵混血',
    payload: { source_child: { ...mother.profile.children[0] } },
  }), /固定事实[\s\S]*?确定性继承/);
});

test('fetal talent transfer uses the complete allowed-stage boundary and affinity rounding', () => {
  const allowedStages = ['孕中期', '孕晚期', '临产期', '逾期', '产兆前驱', '第一产程'];
  const blockedStages = ['卵泡期', '孕早期', '第二产程', '第三产程', '产后恢复'];
  const originalRandom = Math.random;
  try {
    Math.random = () => 0.999999;
    for (const [stage, shouldTransfer] of [...allowedStages.map((value) => [value, true]), ...blockedStages.map((value) => [value, false])]) {
      const chatState = state.createEmptyChatState();
      applyToolCall(chatState, { name: 'bsRegisterSkillDefinition', arguments: { name: '共鸣', description: '维持稳定共鸣的能力。' } });
      const character = state.createDefaultFemaleState('Alice');
      character.profile.base.stage = stage;
      character.profile.skills = [{ skillId: 1, level: 1, exp: 0 }];
      character.profile.pregnant.fetuses = [{ affinity: 25, talents: [] }, { affinity: -25, talents: [] }];
      chatState.characters.Alice = character;
      const result = applyToolCall(chatState, {
        name: 'bsTrainSkill', arguments: { female: 'Alice', skill: '共鸣', skillExp: 101, reason: `${stage}边界测试。` },
      });
      assert.equal(result.applied, true, `${stage}: ${result.message}`);
      const [positive, negative] = chatState.characters.Alice.profile.pregnant.fetuses;
      assert.deepEqual(positive.talents, [], stage);
      if (shouldTransfer) {
        assert.deepEqual(negative.talents, [{ skillId: 1, level: 0, exp: -51 }], stage);
        assert.match(result.message, /fetus #2 selected, inherited EXP -51/, stage);
      } else {
        assert.deepEqual(negative.talents, [], stage);
      }
    }
  } finally {
    Math.random = originalRandom;
  }
});

test('LLM tools cannot change character talents while fetal transfer includes first labor and stops at second labor', () => {
  const chatState = state.createEmptyChatState();
  applyToolCall(chatState, { name: 'bsRegisterSkillDefinition', arguments: { name: '忍耐', description: '承受压力并维持行动。' } });
  const character = state.createDefaultFemaleState('Alice');
  character.profile.base.stage = '第一产程';
  character.profile.skills = [{ skillId: 1, level: 1, exp: 0 }];
  character.profile.talents = [{ skillId: 1, level: -1, exp: -50 }];
  character.profile.pregnant.fetuses = [{ affinity: 50, talents: [] }];
  chatState.characters.Alice = character;
  const blocked = applyToolCall(chatState, {
    name: 'bsTrainSkill', arguments: { female: 'Alice', skill: '忍耐', skillExp: 100, talentExp: 200, reason: '在压力下克服原有苦手。' },
  });
  assert.equal(blocked.applied, false);
  assert.match(blocked.message, /talents are read-only/);
  assert.deepEqual(chatState.characters.Alice.profile.talents[0], { skillId: 1, level: -1, exp: -50 });
  assert.deepEqual(chatState.characters.Alice.profile.pregnant.fetuses[0].talents, []);

  assert.equal(applyToolCall(chatState, {
    name: 'bsTrainSkill', arguments: { female: 'Alice', skill: '忍耐', skillExp: 100, reason: '在第一产程中持续承受压力。' },
  }).applied, true);
  assert.deepEqual(chatState.characters.Alice.profile.talents[0], { skillId: 1, level: -1, exp: -50 });
  assert.deepEqual(chatState.characters.Alice.profile.pregnant.fetuses[0].talents, [{ skillId: 1, level: 1, exp: 0 }]);

  chatState.characters.Alice.profile.base.stage = '第二产程';
  assert.equal(applyToolCall(chatState, {
    name: 'bsTrainSkill', arguments: { female: 'Alice', skill: '忍耐', skillExp: 100, reason: '继续承受第二产程压力。' },
  }).applied, true);
  assert.deepEqual(chatState.characters.Alice.profile.pregnant.fetuses[0].talents, [{ skillId: 1, level: 1, exp: 0 }]);
});

test('skill tool and inheritance guidance are always available to tracker', () => {
  const definitions = getTrackerToolDefinitions({ diaryRecentLimit: 0 }, {});
  const trainSkillTool = definitions.find((tool) => tool.name === 'bsTrainSkill');
  assert.ok(trainSkillTool);
  assert.equal(Object.hasOwn(trainSkillTool.input_schema.properties, 'talentExp'), false);
  // 1.5.0：登记新技能併进 bsTrainSkill 的 define
  assert.equal(definitions.some((tool) => tool.name === 'bsRegisterSkillDefinition'), false);
  assert.ok(trainSkillTool.input_schema.properties.define);
  const prompt = buildTrackerSystemPrompt('', null, {});
  assert.equal(prompt.includes('[skills / talents]'), true);
  assert.equal(prompt.includes('第二与第三产程禁止传递'), true);
  const boundedPrompt = buildTrackerSystemPrompt('', null, {
    skill_baseline_prompt: '只追踪战斗、生存、探索与交涉；排除调教技能。',
  });
  assert.match(boundedPrompt, /\[本聊天技能基准：高优先级\]/);
  assert.match(boundedPrompt, /不得为基准排除的类别调用 bsTrainSkill（含 define 登记新技能）/);
});

test('derived type overrides affect base types and custom subtypes', () => {
  raceConfig.setDerivedTypeOverrides({
    不死: {
      introductionLine: '亡者衍生类型的简短说明。',
      fluxDefinition: '自定义描述',
      inheritanceSpeed: 3.5,
      metabolismExemptions: ['hunger', 'sleep'],
    },
  });
  assert.equal(raceConfig.getDerivedTypeFluxProfile('不死-僵尸').fluxName, '死气');
  assert.equal(raceConfig.getDerivedTypeIntroductionLine('不死-僵尸'), '亡者衍生类型的简短说明。');
  assert.equal(raceConfig.getDerivedTypeFluxProfile('不死').fluxDefinition, '自定义描述');
  assert.equal(raceConfig.getDerivedTypeInheritanceProfile('不死-僵尸').inheritanceSpeed, 3.5);
  assert.deepEqual(raceConfig.getDerivedTypeMetabolismExemptions('不死'), ['sleep', 'milk']);
  assert.equal(raceConfig.getDerivedTypeOverride('不死-僵尸').metabolismExemptions, undefined);
  raceConfig.setDerivedTypeOverrides({});
  assert.equal(raceConfig.getDerivedTypeFluxProfile('不死').fluxName, '死气');
  // 清掉覆写后回落到内建短敘述（此前衍生类型没有内建值，一律为空）
  assert.equal(raceConfig.getDerivedTypeIntroductionLine('不死'), 'Undead，以死气驱动躯壳的亡者，保留生前记忆但情感淡漠。');
});

test('an unhydrated blank state never overwrites an existing TauriTavern sidecar', async () => {
  resetGlobals();
  const writes = [];
  const handle = {
    stableId: async () => 'stable-chat-guard',
    store: {
      // store 尚未就绪：hydrate 拿不到内容（既不是 not-found，也读不到资料）
      getJson: async () => { throw new Error('Chat store is not ready yet'); },
      setJson: async ({ value }) => { writes.push(value); },
    },
  };
  const ctx = { chatId: 'fallback-guard', extensionSettings: {}, saveSettingsDebounced() {} };
  globalThis.SillyTavern = { getContext: () => ctx };
  globalThis.__TAURITAVERN__ = { ready: Promise.resolve(), api: { chat: { current: { handle: () => handle } } } };

  const settings = state.getSettings(ctx);
  // hydrate 失败 → 内存里只会是一份刚建出来的空状态
  assert.equal(await state.hydrateChatStateFromHost(ctx, settings), false);
  state.getChatState(ctx, settings);
  state.saveSettings(ctx);
  await new Promise((resolve) => setTimeout(resolve, 350));

  // 关键：一次 setJson 都不能发生，否则真实注册资料就被空状态洗掉了
  assert.deepEqual(writes, [], '未确认存档内容前不得写入空状态');
});

test('a confirmed-missing sidecar is not created just to hold a blank state', async () => {
  resetGlobals();
  const writes = [];
  const handle = {
    stableId: async () => 'stable-chat-confirmed',
    store: {
      // 确认这个聊天没有存档
      getJson: async () => { throw new Error('Not found: Chat store entry not found'); },
      setJson: async ({ value }) => { writes.push(value); },
    },
  };
  const ctx = { chatId: 'fallback-confirmed', extensionSettings: {}, saveSettingsDebounced() {} };
  globalThis.SillyTavern = { getContext: () => ctx };
  globalThis.__TAURITAVERN__ = { ready: Promise.resolve(), api: { chat: { current: { handle: () => handle } } } };

  const settings = state.getSettings(ctx);
  assert.equal(await state.hydrateChatStateFromHost(ctx, settings), false);
  state.getChatState(ctx, settings);
  state.saveSettings(ctx);
  await new Promise((resolve) => setTimeout(resolve, 350));

  // 已确认没有存档 → 没有东西要清，不为空状态建档；写过真资料后的清除见下一则测试
  assert.equal(writes.length, 0);
});

test('real registration data still saves normally while unhydrated', async () => {
  resetGlobals();
  const writes = [];
  const handle = {
    stableId: async () => 'stable-chat-nonblank',
    store: {
      getJson: async () => { throw new Error('Chat store is not ready yet'); },
      setJson: async ({ value }) => { writes.push(value); },
    },
  };
  const ctx = { chatId: 'fallback-nonblank', extensionSettings: {}, saveSettingsDebounced() {} };
  globalThis.SillyTavern = { getContext: () => ctx };
  globalThis.__TAURITAVERN__ = { ready: Promise.resolve(), api: { chat: { current: { handle: () => handle } } } };

  const settings = state.getSettings(ctx);
  await state.hydrateChatStateFromHost(ctx, settings);
  const chatState = state.getChatState(ctx, settings);
  chatState.characters.Alice = { name: 'Alice', initialized: true };
  state.saveSettings(ctx);
  await new Promise((resolve) => setTimeout(resolve, 350));

  // 守卫只挡空状态，有资料照写不误
  assert.equal(writes.length, 1);
  assert.equal(writes[0].chatState.characters.Alice.initialized, true);
});

test('a chat store handle that appears late is waited for instead of read as missing', async () => {
  resetGlobals();
  let handle = null;
  const ctx = { chatId: 'fallback-late', extensionSettings: {}, saveSettingsDebounced() {} };
  globalThis.SillyTavern = { getContext: () => ctx };
  globalThis.__TAURITAVERN__ = {
    ready: Promise.resolve(),
    // 重开存档时常见：主体已 ready，但该聊天的 handle 稍后才挂上
    api: { chat: { current: { handle: () => handle } } },
  };
  setTimeout(() => {
    handle = {
      stableId: async () => 'stable-chat-late',
      store: {
        getJson: async () => ({
          version: 1,
          chatState: { characters: { Alice: { initialized: true } }, snapshots: [] },
        }),
        setJson: async () => {},
      },
    };
  }, 300);

  const settings = state.getSettings(ctx);
  assert.equal(await state.hydrateChatStateFromHost(ctx, settings), true, '应等到句柄就绪并载入资料');
  assert.equal(host.isHostChatStateConfirmed(ctx), true);
  assert.equal(settings.chatStates['stable-chat-late'].characters.Alice.initialized, true);
});

test('an unreadable store leaves the chat unconfirmed so callers retry', async () => {
  resetGlobals();
  const handle = {
    stableId: async () => 'stable-chat-unreadable',
    store: {
      getJson: async () => { throw new Error('Chat store is not ready yet'); },
      setJson: async () => {},
    },
  };
  const ctx = { chatId: 'fallback-unreadable', extensionSettings: {}, saveSettingsDebounced() {} };
  globalThis.SillyTavern = { getContext: () => ctx };
  globalThis.__TAURITAVERN__ = { ready: Promise.resolve(), api: { chat: { current: { handle: () => handle } } } };

  const settings = state.getSettings(ctx);
  assert.equal(await state.hydrateChatStateFromHost(ctx, settings), false);
  // 读取失败 ≠ 确认没有存档；未确认才能让上层安排重试而不是画成「没有注册角色」
  assert.equal(host.isHostChatStateConfirmed(ctx), false);
});

test('native SillyTavern is always confirmed and never waits on a sidecar', async () => {
  resetGlobals();
  const ctx = { chatId: 'native-chat', extensionSettings: {}, saveSettingsDebounced() {} };
  globalThis.SillyTavern = { getContext: () => ctx };
  assert.equal(host.getHostKind(), 'sillytavern');
  assert.equal(host.isHostChatStateConfirmed(ctx), true);
  assert.equal(await host.loadHostChatState(ctx), null);
});

test('destructive native SillyTavern save schedules a trailing write and awaits the immediate write', async () => {
  resetGlobals();
  let debouncedCalls = 0;
  let immediateCalls = 0;
  let releaseImmediate;
  const immediateBlocked = new Promise((resolve) => { releaseImmediate = resolve; });
  const ctx = {
    chatId: 'native-immediate-save',
    extensionSettings: {},
    saveSettingsDebounced() { debouncedCalls += 1; },
    async saveSettings() {
      immediateCalls += 1;
      await immediateBlocked;
    },
  };
  globalThis.SillyTavern = { getContext: () => ctx };
  const settings = state.getSettings(ctx);
  state.getChatState(ctx, settings);

  let settled = false;
  const saving = state.saveSettingsNow(ctx).then(() => { settled = true; });
  await Promise.resolve();
  assert.equal(debouncedCalls, 1);
  assert.equal(immediateCalls, 1);
  assert.equal(settled, false, '成功提示前必须等原生 ST 写入结束');

  releaseImmediate();
  await saving;
  assert.equal(settled, true);
});

test('native SillyTavern immediate save failure is reported to the destructive-operation rollback', async () => {
  resetGlobals();
  const ctx = {
    chatId: 'native-immediate-failure',
    extensionSettings: {},
    saveSettingsDebounced() {},
    async saveSettings() { throw new Error('settings write failed'); },
  };
  globalThis.SillyTavern = { getContext: () => ctx };
  const settings = state.getSettings(ctx);
  state.getChatState(ctx, settings);
  await assert.rejects(state.saveSettingsNow(ctx), /settings write failed/);
});

function installTauriHostWithStore(store, stableId) {
  const handle = { stableId: async () => stableId, store };
  const ctx = { chatId: `${stableId}-fallback`, extensionSettings: {}, saveSettingsDebounced() {} };
  globalThis.SillyTavern = { getContext: () => ctx };
  globalThis.__TAURITAVERN__ = {
    ready: Promise.resolve(),
    api: { chat: { current: { handle: () => handle } } },
  };
  return ctx;
}

test('a listable store skips the probe entirely when the sidecar is absent', async () => {
  resetGlobals();
  let getJsonCalls = 0;
  const ctx = installTauriHostWithStore({
    listKeys: async () => ({ keys: ['some-other-key'] }),
    getJson: async () => { getJsonCalls += 1; throw new Error('Not found: Chat store entry not found'); },
    setJson: async () => {},
  }, 'stable-listable-missing');

  const settings = state.getSettings(ctx);
  assert.equal(await state.hydrateChatStateFromHost(ctx, settings), false);
  // 关键：确认不存在就不该再读，宿主才不会弹那个吓人的后端错误
  assert.equal(getJsonCalls, 0, '已知不存在时不应触发 getJson');
  assert.equal(host.isHostChatStateConfirmed(ctx), true, '确认过不存在，之后写空才安全');
});

test('a listable store still reads through when the sidecar is present', async () => {
  resetGlobals();
  let getJsonCalls = 0;
  const ctx = installTauriHostWithStore({
    listKeys: async () => ['chat-state-v1'],
    getJson: async () => {
      getJsonCalls += 1;
      return { version: 1, chatState: { characters: { Alice: { initialized: true } }, snapshots: [] } };
    },
    setJson: async () => {},
  }, 'stable-listable-present');

  const settings = state.getSettings(ctx);
  assert.equal(await state.hydrateChatStateFromHost(ctx, settings), true);
  assert.equal(getJsonCalls, 1);
  assert.equal(settings.chatStates['stable-listable-present'].characters.Alice.initialized, true);
});

test('a store without any list method falls back to the original read path', async () => {
  resetGlobals();
  let getJsonCalls = 0;
  const ctx = installTauriHostWithStore({
    // 没有任何列举方法：行为必须与加入这项优化之前完全一致
    getJson: async () => {
      getJsonCalls += 1;
      return { version: 1, chatState: { characters: { Bob: { initialized: true } }, snapshots: [] } };
    },
    setJson: async () => {},
  }, 'stable-no-lister');

  const settings = state.getSettings(ctx);
  assert.equal(await state.hydrateChatStateFromHost(ctx, settings), true);
  assert.equal(getJsonCalls, 1, '无从检查时仍要照常读取');
});

test('a failing list method degrades to the original read path', async () => {
  resetGlobals();
  let getJsonCalls = 0;
  const ctx = installTauriHostWithStore({
    listKeys: async () => { throw new Error('list unsupported'); },
    getJson: async () => {
      getJsonCalls += 1;
      return { version: 1, chatState: { characters: { Carol: { initialized: true } }, snapshots: [] } };
    },
    setJson: async () => {},
  }, 'stable-broken-lister');

  const settings = state.getSettings(ctx);
  assert.equal(await state.hydrateChatStateFromHost(ctx, settings), true);
  assert.equal(getJsonCalls, 1, '列举失败不得让载入跟着失败');
});

test('immediate sidecar save cancels a pending debounce and persists the newest state', async () => {
  resetGlobals();
  const writes = [];
  const ctx = installTauriHostWithStore({
    setJson: async ({ value }) => { writes.push(value); },
  }, 'stable-immediate-save');
  await host.resolveHostChatId(ctx);

  host.scheduleHostChatStateSave(ctx, {
    characters: { Alice: { initialized: true } },
    snapshots: [],
  });
  await host.flushHostChatStateSave(ctx, {
    characters: {},
    snapshots: [{ reason: 'unregister' }],
  });

  assert.equal(writes.length, 1, '尚未开始的旧防抖写入应被取消');
  assert.deepEqual(writes[0].chatState.characters, {});
});

test('immediate sidecar save waits behind an older in-flight write', async () => {
  resetGlobals();
  const writes = [];
  let releaseFirstWrite;
  const firstWriteBlocked = new Promise((resolve) => { releaseFirstWrite = resolve; });
  const ctx = installTauriHostWithStore({
    setJson: async ({ value }) => {
      writes.push(value);
      if (writes.length === 1) await firstWriteBlocked;
    },
  }, 'stable-serialized-save');
  await host.resolveHostChatId(ctx);

  host.scheduleHostChatStateSave(ctx, {
    characters: { Alice: { initialized: true } },
    snapshots: [],
  });
  await new Promise((resolve) => setTimeout(resolve, 300));
  assert.equal(writes.length, 1, '旧写入应已开始');

  const deletionSave = host.flushHostChatStateSave(ctx, {
    characters: {},
    snapshots: [{ reason: 'unregister' }],
  });
  await Promise.resolve();
  assert.equal(writes.length, 1, '删除写入必须等待旧写入结束');
  releaseFirstWrite();
  await deletionSave;

  assert.equal(writes.length, 2);
  assert.ok(writes[0].chatState.characters.Alice);
  assert.deepEqual(writes[1].chatState.characters, {}, '最后落盘的必须是删除后的状态');
});

test('loading settings drops empty placeholder-key shells left by older versions, but keeps any with data', () => {
  resetGlobals();
  const filled = state.createEmptyChatState();
  filled.characters.乙 = state.createDefaultFemaleState('乙');
  const extensionSettings = { bs_biotracker: { chatStates: {
    'char:solo': state.createEmptyChatState(),
    '80:solo': state.createEmptyChatState(),
    '5:1700000000000': state.createEmptyChatState(),
    '12:solo': filled,
    '角色 - 2026-10-08@15h54m10s329ms': state.createEmptyChatState(),
  } } };
  const ctx = { chatId: 'x', characterId: 1, extensionSettings, saveSettingsDebounced() {} };
  globalThis.SillyTavern = { getContext: () => ctx };
  const keys = Object.keys(state.getSettings(ctx).chatStates);
  assert.deepEqual(keys.sort(), ['12:solo', '角色 - 2026-10-08@15h54m10s329ms'].sort());
  resetGlobals();
});

test('a chat-deleted event only clears the chat it names, never the one that is open', () => {
  assert.equal(host.extractDeletedChatKey('角色 - 2026-10-08@18h04m41s444ms'), '角色 - 2026-10-08@18h04m41s444ms', 'SillyTavern passes the chat file name');
  assert.equal(host.extractDeletedChatKey('角色 - 2026-10-08@18h04m41s444ms.jsonl'), '角色 - 2026-10-08@18h04m41s444ms');
  assert.equal(host.extractDeletedChatKey({ chatId: 'abc' }), 'abc');
  assert.equal(host.extractDeletedChatKey({ data: { chat_id: 'def' } }), 'def');
  assert.equal(host.extractDeletedChatKey(undefined), '', 'an unrecognised event must not fall back to the open chat');
  assert.equal(host.extractDeletedChatKey({}), '');
});

test('the retired after_user trigger setting is dropped on load; tracking only follows AI replies', () => {
  resetGlobals();
  const ctx = { chatId: 'x', characterId: 1, extensionSettings: { bs_biotracker: { triggerTiming: 'after_user', chatStates: {} } }, saveSettingsDebounced() {} };
  globalThis.SillyTavern = { getContext: () => ctx };
  const settings = state.getSettings(ctx);
  assert.equal('triggerTiming' in settings, false);
  assert.equal(state.shouldTriggerForMessage({ is_user: false, mes: '回复' }), true);
  assert.equal(state.shouldTriggerForMessage({ is_user: true, mes: '送出' }), false);
  assert.equal(state.shouldTriggerForMessage(undefined), false);
  resetGlobals();
});
