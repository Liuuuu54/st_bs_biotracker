import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

import * as state from '../scripts/state.js';
import { buildMainFlowPrompt, buildTrackerPayload } from '../scripts/tracker.js';
import { calculateFertilizationPreview } from '../scripts/calculator.js';
import { advancePooledConception, enablePooledConception, projectPooledSperms } from '../scripts/pooled_reproduction.js';

const root = new URL('../', import.meta.url);
const controller = await readFile(new URL('index.js', root), 'utf8');
const html = await readFile(new URL('settings.html', root), 'utf8');
const tracker = await readFile(new URL('scripts/tracker.js', root), 'utf8');

function setup(nowMinutes = 123) {
  let saves = 0;
  const ctx = {
    chatId: 'pooled-ui-contract', characters: [], name1: 'U', name2: 'A',
    chat: [{ name: 'A', is_user: false, mes: '旅途中。' }],
    extensionSettings: {}, saveSettingsDebounced() { saves += 1; }, async saveSettings() { saves += 1; },
  };
  globalThis.SillyTavern = { getContext: () => ctx };
  const settings = state.getSettings(ctx);
  const chatState = state.getChatState(ctx, settings);
  const character = state.createDefaultFemaleState('A');
  character.initialized = true;
  Object.assign(character.profile.base, {
    age: 24, stage: '排卵期', days: 0, eggs: 1, isHere: true,
    sperms: [{ male: 'M', race: '人类', value: 20, quality: 1 }],
    spermContacts: [{ id: 7, male: 'M', race: '人类', value: 20, quality: 1, qualityAtDeposit: 1 }],
  });
  chatState.characters.A = character;
  chatState.minutesPassed = nowMinutes;
  state.getChatState(ctx, settings);
  return { ctx, settings, chatState, character, saves: () => saves };
}

test('混合池是唯一模型：没有启用按钮与实验说明，提示词照样拿掉池的内部资料', () => {
  assert.doesNotMatch(html, /bs-bt-full-state-enable-pooled|启用实验性混合池/);
  assert.doesNotMatch(controller, /enableSelectedPooledConception|isPooledConception/);
  assert.match(tracker, /delete profile\.base\.spermPool/);
  assert.match(tracker, /delete profile\.base\?\.spermContacts/);
  assert.match(controller, /真实受精在连续时刻结算/);
  assert.doesNotMatch(`${html}\n${controller}`, /仅接受整数分钟|最多(?:推进)?\s*31\s*天|真实事件按分钟结算/);
});

function panelPreview(base, immune = {}) {
  const start = controller.indexOf("  const stage = String(base.stage || '未设定');", controller.indexOf('function buildTrackCharacterViewModel('));
  const end = controller.indexOf('  const rawFetuses = ', start);
  assert.ok(start > 0 && end > start);
  let options;
  const result = new Function('base', 'bio', 'immune', 'MENSTRUAL_STAGES', 'getUterusVolumeFactor', 'calculateFertilizationPreview',
    `${controller.slice(start, end)}; return { conceptionPreview, totalSperm };`)(
    base, {}, immune, ['卵泡期', '排卵期', '黄体期', '月经期'], () => 1,
    (args) => { options = args; return calculateFertilizationPreview(args); },
  );
  return { ...result, options };
}

test('panel reads canonical contacts and passes 24h and the existing crossSpecies switch', () => {
  const { character } = setup();
  const base = character.profile.base;
  enablePooledConception(base, 123, { seed: 'panel' });
  base.sperms = []; // 过期汇总视图不应屏蔽权威接触预览。
  const { options, conceptionPreview, totalSperm } = panelPreview(base, { crossSpecies: true });
  assert.equal(options.spermSources, base.spermContacts);
  assert.equal(options.crossSpecies, true);
  assert.equal(options.elapsedDays, 1);
  assert.ok(conceptionPreview.successChance > 0);
  assert.equal(totalSperm, 0, 'ring total remains the aggregate, not a reinterpreted quality-weighted volume');
  assert.equal(panelPreview(base, {}).options.crossSpecies, false);
});

test('sperm prompt projection keeps upstream extension fields', () => {
  const { ctx, settings, character } = setup();
  const sperm = character.profile.base.sperms[0];
  Object.assign(sperm, { legacyExtension: 'LEGACY_EXTENSION', sourceIds: [99], pooledView: 'LEGACY_FIELD', qualityAtDeposit: 2 });
  state.getChatState(ctx, settings);
  const before = structuredClone(sperm);
  const payload = buildTrackerPayload(ctx, settings);
  const mainflow = buildMainFlowPrompt(ctx, settings);
  assert.deepEqual(payload.existing_state.A.profile.base.sperms[0], before);
  const narrated = JSON.parse(mainflow.match(/\[当前已注册角色状态\]\n(.+)/)[1].split('<\\/').join('</'));
  // 主线只把量换成文字（1.5.3），其余栏位照旧
  assert.deepEqual(narrated.A.profile.base.sperms[0], { ...before, value: '一些' });
  assert.deepEqual(character.profile.base.sperms[0], before);
});

test('actual tracker payload and mainflow prompt exclude pool randomness, source histories and non-whitelisted audits without mutating saved state', () => {
  const { ctx, settings, chatState, character } = setup();
  const profile = character.profile;
  enablePooledConception(profile.base, 123, { seed: 'PRIVATE_POOL_SEED' });
  profile.base.spermPool.privateIndex = 'PRIVATE_INTERNAL_INDEX';
  profile.base.spermPool.eggs[0].threshold = 987654321.12345;
  Object.assign(profile.base.spermContacts[0], {
    privateContact: 'PRIVATE_CONTACT_SNAPSHOT', arbitraryAudit: { token: 'PRIVATE_AGGREGATE_AUDIT' },
    blocked: true, bodySize: 1.75,
  });
  // 用真实适配器生成带冻结来源和卵预算的连续段，再验证整个池的提示隔离。
  advancePooledConception(profile.base, 123.25, { sourceRate: () => 0, canFertilize: false });
  assert.equal(profile.base.spermPool.segment.anchorMinute, 123);
  assert.equal(profile.base.spermPool.segment.eggs[0].threshold, 987654321.12345);
  profile.base.spermPool.segment.privateAnchor = 'PRIVATE_ANCHOR';
  projectPooledSperms(profile.base); // 复现接触元数据透过聚合视图进入提示的旁路。
  assert.equal(profile.base.sperms[0].privateContact, 'PRIVATE_CONTACT_SNAPSHOT');
  assert.deepEqual(profile.base.sperms[0].sourceIds, [7]);
  assert.equal(profile.base.sperms[0].pooledView, true);
  profile.base.sperms[0].qualityAtDeposit = 'PRIVATE_AGGREGATE_QUALITY_AUDIT';
  profile.base.stage = '孕早期';
  const audit = { model: 'pooled-v1', minute: 120, atMinute: 119.25, eggId: 'PRIVATE_EGG_ID', winnerContactId: 'PRIVATE_WINNER_ID', seed: 'PRIVATE_AUDIT_SEED', threshold: 'PRIVATE_AUDIT_THRESHOLD' };
  profile.pregnant.fetuses = [{ name: '胎儿', embryoId: 1, weight: 1, race: '人类', pooledConception: audit, conceptionEvent: { draw: 'PRIVATE_FETAL_RANDOM' } }];
  profile.children = [{ name: '孩子', pooledConception: { ...audit, minute: 100 }, conceptionEvent: { draw: 'PRIVATE_CHILD_RANDOM' } }];
  const offscreen = structuredClone(character);
  offscreen.name = 'B';
  offscreen.profile.base.isHere = false;
  chatState.characters.B = offscreen;
  // 宿主会延后归一化血脉与天赋，先结清这项既有行为，再检查提示投影不改存档。
  state.getChatState(ctx, settings);
  const before = JSON.stringify(chatState.characters);
  const payload = buildTrackerPayload(ctx, settings);
  const mainflow = buildMainFlowPrompt(ctx, settings);
  const json = JSON.stringify(payload);
  for (const serialized of [json, mainflow]) {
    assert.doesNotMatch(serialized, /spermPool|spermContacts|nextSpermContactId|conceptionEvent|PRIVATE_|987654321\.12345/);
    assert.doesNotMatch(serialized, /"(?:eggId|winnerContactId|remainingHazard|threshold|sourceIds|pooledView|qualityAtDeposit|privateContact|arbitraryAudit|segment|anchorMinute|crossingDays|stateSignature|atMinute)"/);
  }
  const promptSperm = payload.existing_state.A.profile.base.sperms[0];
  assert.deepEqual(promptSperm, {
    male: 'M', race: '人类', bloodline: { 人类: 1 }, bloodlineSource: 'pure',
    bodySize: 1.75, quality: 1, value: profile.base.sperms[0].value, blocked: true,
  });
  const narrated = JSON.parse(mainflow.match(/\[当前已注册角色状态\]\n(.+)/)[1].split('<\\/').join('</'));
  assert.deepEqual(narrated.A.profile.base.sperms[0], { ...promptSperm, value: '一些' }, '主线只把量换成文字');
  assert.deepEqual(payload.existing_state.A.profile.pregnant.fetuses[0].pooledConception, { minute: 120 });
  // 1.7.1：孩子纪录只送白名单，受孕审计（含 minute）一律不送
  assert.equal(payload.existing_state.A.profile.children[0].pooledConception, undefined);
  assert.equal(payload.existing_state.B.offscreen, true);
  assert.equal(payload.existing_state.B.profile.base.spermPool, undefined);
  assert.equal(JSON.stringify(chatState.characters), before, 'prompt projection leaves persisted randomness/history intact');
});
