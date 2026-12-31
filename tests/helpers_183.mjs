// 1.8.3 核心测试共用的场景与旧档样本
import assert from 'node:assert/strict';
import * as state from '../scripts/state.js';
import { applyRegistryResult } from '../scripts/registry.js';
import { upsertSireRecord } from '../scripts/sires.js';
import { applyToolCall } from '../scripts/tools.js';

export const DAY = 1440;
export const clone = (value) => JSON.parse(JSON.stringify(value));
export const near = (actual, expected, label = '', eps = 1e-9) => assert.ok(Math.abs(actual - expected) < eps, `${label} ${actual} ≠ ${expected}`);
export const call = (chat, name, args) => applyToolCall(chat, { name, arguments: args });
export const ok = (chat, name, args) => { const result = call(chat, name, args); assert.equal(result.applied, true, result.message); return result; };
/** 被拒绝而且什么都没写 */
export const refuse = (chat, name, args, reason = /./) => {
  const before = clone(chat);
  const result = call(chat, name, args);
  assert.equal(result.applied, false, result.message);
  assert.match(result.message, reason);
  assert.deepEqual(clone(chat), before);
};

export function addEgg(chat, name, base = {}, { mood = true, pregnant = null } = {}) {
  applyRegistryResult(chat, { name, profile: { base: { race: '人类', age: 24, stage: '卵泡期', ...base }, ...(pregnant ? { pregnant } : {}) } }, { mood: { enabled: mood } });
  return chat.characters[name].profile;
}
export function addSire(chat, name, fields = {}, { mood = true } = {}) {
  upsertSireRecord(chat, name, { race: '人类', age: 30, bodySize: 4, ...fields });
  if (!chat.characters[name]) chat.sires[name].profile.psychology.enabled = mood;
  return chat.sires[name];
}
/** 岚＝卵方，霜＝纯精方，月＝双身份 */
export function trio() {
  const chat = state.createEmptyChatState();
  addEgg(chat, '岚');
  addSire(chat, '霜');
  addEgg(chat, '月');
  addSire(chat, '月');
  call(chat, 'bsUpdateCharacterStatus', { female: '无此人', options: {} }); // 先让引擎补齐内部栏位，之后才好比对「什么都没写」
  return chat;
}

export function makeCtx(chatId, { name1 = '玩家', chat = [{ is_user: false, name: '霜', mes: '霜坐在窗边。' }] } = {}) {
  const ctx = {
    chatId, name1, name2: '霜', characterId: 0, characters: [{ name: '霜', description: '卡片说明。', avatar: 'a.png' }], chat,
    extensionSettings: {}, saves: 0, saveSettings() { this.saves += 1; }, saveSettingsDebounced() { this.saves += 1; },
  };
  globalThis.SillyTavern = { getContext: () => ctx };
  const settings = state.getSettings(ctx);
  settings.apiUrl = 'https://example.test/v1';
  settings.model = 'test';
  return { ctx, settings, chat: () => state.getChatState(ctx, settings) };
}
/** 假的模型回复；bodies 收下每次送出的请求 */
export function mockModel(reply) {
  const bodies = [];
  globalThis.fetch = async (_url, init) => {
    bodies.push(JSON.parse(init.body));
    const content = typeof reply === 'function' ? reply(bodies.length, bodies.at(-1)) : reply;
    return { ok: true, status: 200, async text() { return JSON.stringify({ choices: [{ message: { content: JSON.stringify(content) } }] }); } };
  };
  return bodies;
}

/** 存成旧档、重新读取：走真正的载入与迁移 */
export function loadSample(sample, { chatId = 'sample', name1 = '玩家' } = {}) {
  const made = makeCtx(chatId, { name1 });
  made.settings.chatStates[chatId] = clone(sample);
  return { ...made, state: made.chat() };
}

// ── 旧档样本（schema 28）────────────────────────────────

const legacyEgg = (name, base = {}, over = {}) => ({
  name, initialized: true,
  profile: {
    base: { stage: '卵泡期', days: 2, isHere: true, race: '人类', age: 20, vitalityLevel: 7, vitality: 90, psyStressLevel: 4, psyStress: 40, build: 30, bust: 40, hip: 50, bodyChangedAtAge: 20, sperms: [], ...base },
    bio: {}, pregnant: { fetuses: [], fetusesCount: 0 }, experience: {}, immune: {}, metabolism: {}, skills: [], talents: [], children: [], cognitionRecords: [], diary: [], notify: {}, ...over,
  },
});
const legacyStages = { mens: { mastery: { 0: '旧推演文字' } } };

export const SAMPLES = Object.freeze({
  /** 刚成长过、有 0 与未知的心情值、推演过 */
  egg: { schemaVersion: 28, minutesPassed: 0, characters: { 旧: legacyEgg('旧', {}, { psychology: { enabled: true, mens: { mastery_value: 0, desire_value: 80, autonomy_value: null }, stageProfiles: legacyStages } }) }, sires: {}, snapshots: [] },
  /** 没有身材年龄纪录、没有心情资料 */
  bare: { schemaVersion: 28, minutesPassed: 5000, characters: { 旧: legacyEgg('旧', { bodyChangedAtAge: undefined, build: 0 }) }, sires: {}, snapshots: [] },
  /** 孕中，两侧数值都有，待推演状态还挂着 */
  pregnant: { schemaVersion: 28, minutesPassed: 3 * DAY, characters: { 旧: legacyEgg('旧', { stage: '孕中期' }, {
    pregnant: { pregnancyKey: 'old-key', pregnantDays: 120, effectivePregnantDays: 120, fetusesCount: 1, fetuses: [{ embryoId: 1, fathers: '霜', race: '人类', gender: '女', embryoType: '胎生', weight: 1, health: 50, affinity: 0 }] },
    psychology: { enabled: true, pendingSide: 'preg', activeSide: 'preg', generation: 2, mens: { autonomy_value: 120 }, preg: { confidence_value: 0, acceptance_value: 66, stance_value: 20 }, stageProfiles: legacyStages },
    cognitionRecords: [{ time: '三日', method: 'guess', content: '今天想通了', storyDayIndex: 3, psychology: { acceptance: 2 } }],
  }) }, sires: {}, snapshots: [] },
  /** 使用者明确关掉 */
  off: { schemaVersion: 28, minutesPassed: 0, characters: { 旧: legacyEgg('旧', {}, { psychology: { enabled: false, mens: { mastery_value: 55 }, stageProfiles: legacyStages } }) }, sires: {}, snapshots: [] },
  /** 纯精方与双身份 */
  sires: { schemaVersion: 28, minutesPassed: 2000, characters: { 月: legacyEgg('月') }, sires: {
    霜: { race: '人类', age: 24, bodySize: 4, spermQuality: 1.2, reserve: 0.6, reserveAt: 1200, bodyChangedAtAge: 24, descriptions: { normalDescription: [{ name: '外貌', value: '银发' }] }, createdAt: 0 },
    月: { spermQuality: 2, reserve: 1, reserveAt: 0, createdAt: 0 },
  }, snapshots: [] },
});
