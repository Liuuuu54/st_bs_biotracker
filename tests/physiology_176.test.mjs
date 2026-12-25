// 1.7.6 具名生理状态：工具入口、玩家保护、提示词栏位、导演提示、注册与调适面板。
import assert from 'node:assert/strict';
import test from 'node:test';

import * as state from '../scripts/state.js';
import { applyToolCall, updateNarrativeCues } from '../scripts/tools.js';
import { buildMainFlowPrompt, buildTrackerPayload } from '../scripts/tracker.js';
import { applyRegistryResult } from '../scripts/registry.js';
import { buildRegistrySystemPrompt } from '../scripts/prompts/rules.js';
import { TOOL_DEFINITIONS } from '../scripts/prompts/tool_definitions.js';
import { SPEED_AXIS_MAX, SPEED_DURATIONS, setSpeedState } from '../scripts/speed_states.js';
import { applyPaceAction, buildPaceView, renderPacePanel } from '../scripts/pace_panel.js';
import { P, fetus, setup } from './v175_gestation_samples.mjs';

const record = (cs, stateArgs, over = {}, sourceId = '') => applyToolCall(cs, { name: 'bsRecordExperience', sourceId,
  arguments: { female: 'A', action: 'physiology', time: '第一天', content: '女神降下加护', state: stateArgs, ...over } });
const speed = (cs) => state.getGestationEffectiveSpeed(P(cs));

/** 走真实存档路径的聊天 */
function chatWith(characters, id = 'physiology') {
  const ctx = { chatId: id, chat: [{ mes: '一', is_user: false }], name1: 'User', extensionSettings: {}, characters: [], getCurrentChatId() { return id; }, saveSettings() {}, saveSettingsDebounced() {} };
  const settings = state.getSettings(ctx);
  const chat = state.getChatState(ctx, settings);
  chat.initialized = true;
  chat.characters = characters;
  return { ctx, settings, chat };
}

test('建立、修改、解除；依据写进原因，有效孕速跟着变', () => {
  const cs = setup([fetus(1)]);
  assert.equal(record(cs, { name: '加护', gestationDays: 10, duration: 'pregnancy' }).applied, true);
  assert.equal(speed(cs), 28);
  assert.equal(P(cs).bio.gestationEffectiveSpeed, 28);
  assert.equal(P(cs).speedStates[0].reason, '女神降下加护');
  assert.equal(P(cs).speedStates[0].source, 'model');
  assert.equal(record(cs, { name: '加护', need: 2 }).applied, true);
  assert.equal(P(cs).speedStates.length, 1);
  assert.equal(P(cs).speedStates[0].need, 2);
  assert.equal(speed(cs), 28, '没给的栏位照旧');
  assert.equal(record(cs, { name: '加护', clear: true }).applied, true);
  assert.equal(speed(cs), 1);
});

test('缺依据、缺期限、超出范围、多余参数都拒绝，状态不动', () => {
  const cs = setup([fetus(1)]);
  const ok = { name: '加护', gestation: 2, duration: 'permanent' };
  const bad = [
    [ok, { content: '' }], [ok, { time: '' }], [undefined, {}],
    [{ name: '加护', gestation: 2 }, {}], [{ ...ok, need: 11 }, {}], [{ ...ok, labor: 25 }, {}], [{ ...ok, gestation: -1 }, {}],
    [{ ...ok, source: 'player' }, {}], [{ ...ok, gestationDays: 10 }, {}],
    [{ ...ok, duration: 'timed' }, {}], [{ ...ok, duration: 'condition' }, {}], [{ name: '加护', duration: 'permanent' }, {}],
    [{ name: '没有这个', clear: true }, {}],
  ];
  for (const [input, over] of bad) assert.equal(record(cs, input, over).applied, false, JSON.stringify([input, over]));
  assert.equal(P(cs).speedStates, undefined);
  assert.equal(applyToolCall(cs, { name: 'bsRecordExperience', arguments: { female: '没有此人', action: 'physiology', time: '一', content: '一', state: ok } }).applied, false);
});

test('模型不能改也不能解除玩家的状态；玩家可以覆写模型的', () => {
  const cs = setup([fetus(1)]);
  assert.equal(applyPaceAction(P(cs), 'state', { name: '静养', need: '0.5', duration: 'permanent' }).ok, true);
  assert.equal(record(cs, { name: '静养', need: 3 }).applied, false);
  assert.equal(record(cs, { name: '静养', clear: true }).applied, false);
  assert.equal(P(cs).speedStates[0].need, 0.5);
  assert.equal(record(cs, { name: '蛰伏', need: 0.2, duration: 'condition', condition: '回暖' }).applied, true);
  assert.equal(applyPaceAction(P(cs), 'state', { name: '蛰伏', reason: '', gestation: '', gestationDays: '', labor: '', need: '0.4', duration: 'condition', condition: '回暖' }).ok, true);
  assert.equal(P(cs).speedStates.find((item) => item.name === '蛰伏').source, 'player');
  assert.equal(record(cs, { name: '蛰伏', clear: true }).applied, false);
  assert.equal(applyPaceAction(P(cs), 'clear', { name: '蛰伏' }).ok, true);
});

test('工具参数的上限与期限和引擎一致', () => {
  const tool = TOOL_DEFINITIONS.find((item) => item.name === 'bsPhysiology');
  const props = tool.input_schema.properties.state.properties;
  assert.ok(tool.input_schema.properties.action.enum.includes('state'));
  assert.equal(props.labor.maximum, SPEED_AXIS_MAX.labor);
  assert.equal(props.need.maximum, SPEED_AXIS_MAX.need);
  assert.deepEqual(props.duration.enum, [...SPEED_DURATIONS]);
});

test('提示词：在场离场都送整理过的 physiology，内部栏位不外流；没有变速就不送', () => {
  const characters = setup([fetus(1)]).characters;
  characters.B = structuredClone(characters.A); characters.B.name = 'B'; characters.B.profile.base.isHere = false;
  characters.C = structuredClone(characters.A); characters.C.name = 'C';
  const { ctx, settings, chat } = chatWith(characters);
  for (const name of ['A', 'B']) {
    chat.characters[name].profile.needRateCarry = { until: 1 };
    chat.characters[name].profile.pregnant.prodromalSealLoss = 3;
    assert.ok(setSpeedState(chat.characters[name].profile, { name: '玩家的加护', gestationDays: 10, duration: 'permanent', reason: '设定' }, { source: 'player' }).ok);
  }
  const payload = buildTrackerPayload(ctx, settings, 'manual').existing_state;
  for (const name of ['A', 'B']) {
    assert.match(payload[name].profile.physiology.pace, /整个孕期约 10 天/);
    assert.match(payload[name].profile.physiology.states[0], /玩家的加护.*玩家设定，不能改/);
  }
  assert.equal(payload.C.profile.physiology, undefined);
  const story = buildMainFlowPrompt(ctx, settings);
  assert.match(story, /玩家的加护/);
  assert.doesNotMatch(story, /玩家设定，不能改/);
  for (const text of [JSON.stringify(payload), story]) assert.doesNotMatch(text, /speedStates|needRateCarry|prodromalSealLoss|boonCare/);
});

test('百科范例只给追踪模型，只给有范例的种族，也不会自己建立状态', () => {
  const characters = {};
  for (const race of ['飞棍', '蜂鸟', '人类']) { characters[race] = setup([], { stage: '卵泡期', days: 0, race }).characters.A; characters[race].name = race; }
  const { ctx, settings, chat } = chatWith(characters, 'lore');
  const payload = buildTrackerPayload(ctx, settings, 'manual').existing_state;
  assert.match(payload.飞棍.profile.physiologyReference.join(), /失磁/);
  assert.ok(payload.蜂鸟.profile.physiologyReference.length);
  assert.equal(payload.人类.profile.physiologyReference, undefined);
  assert.doesNotMatch(buildMainFlowPrompt(ctx, settings), /太空低磁／失磁/);
  applyToolCall(chat, { name: 'bsPassedTime', arguments: { hour: 48 } });
  assert.ok(Object.values(chat.characters).every((item) => !item.profile.speedStates));
});

test('导演：变动时提一次，之后不重复；到期由系统结束并告知', () => {
  const cs = setup([fetus(1)]);
  const paceCues = () => updateNarrativeCues(cs).filter((text) => text.includes('步调：'));
  assert.equal(paceCues().length, 0);
  record(cs, { name: '催熟', gestation: 3, duration: 'timed', hours: 5 });
  assert.equal(paceCues().length, 1);
  assert.equal(paceCues().length, 0);
  applyToolCall(cs, { name: 'bsPassedTime', arguments: { hour: 6 } });
  assert.equal(P(cs).speedStates.length, 0);
  assert.match(JSON.stringify([updateNarrativeCues(cs), P(cs).notify]), /催熟/);
});

test('快照：回到变速前后各是当时的状态；旧档没有栏位等同 1', () => {
  const { ctx, settings, chat } = chatWith(setup([fetus(1)]).characters, 'snap');
  state.recordChatStateSnapshot(ctx, chat, { reason: 'before' });
  record(chat, { name: '加护', gestationDays: 7, labor: 2, need: 0, duration: 'permanent' });
  ctx.chat.push({ mes: '二', is_user: false });
  state.recordChatStateSnapshot(ctx, chat, { reason: 'after' });
  const saved = { ...ctx, extensionSettings: JSON.parse(JSON.stringify(ctx.extensionSettings)) };
  const loaded = state.getChatState(saved, state.getSettings(saved));
  assert.equal(speed(loaded), 40);
  const [before, after] = loaded.snapshots;
  state.restoreChatStateFromSnapshot(loaded, before);
  assert.equal(speed(loaded), 1);
  assert.equal(P(loaded).speedStates, undefined);
  state.restoreChatStateFromSnapshot(loaded, after);
  assert.equal(speed(loaded), 40);
  assert.equal(P(loaded).speedStates[0].need, 0);
});

const human = (pregnant, over = {}) => ({ base: { race: '人类', age: 24 }, pregnant: { fetusesCount: 1, fetuses: [{ fathers: '甲', race: '人类', gender: '女', embryoType: '胎生' }], ...pregnant }, ...over });
test('注册：目标天数盖过拉杆与模型倍率，实际天数照它换算；重新注册没勾就清掉', () => {
  const cs = state.createEmptyChatState();
  const result = (days) => ({ name: 'R', profile: human({ pregnantDays: days }, { bio: { gestationModifierMultiplier: 0.5, gestationModifierName: '哪吒' } }) });
  let r = applyRegistryResult(cs, result(638), { gestationModifierMultiplier: 5, gestationTargetDays: 1277, laborSpeedMultiplier: 2, needSpeedMultiplier: 0.5 }).profile;
  assert.equal(r.bio.gestationTargetDays, 1277);
  assert.equal(r.bio.gestationModifierMultiplier, 1);
  assert.equal(r.bio.gestationModifierName, '哪吒');
  assert.ok(Math.abs(r.pregnant.effectivePregnantDays - 140) < 1, `${r.pregnant.effectivePregnantDays}`);
  assert.deepEqual([r.bio.laborSpeedMultiplier, r.bio.needSpeedMultiplier], [2, 0.5]);
  r = applyRegistryResult(cs, result(100), { useGestationModifier: false, gestationTargetDays: 10 }).profile;
  assert.equal(r.bio.gestationTargetDays, undefined);
  assert.equal(state.getGestationEffectiveSpeed(r), 1);
  assert.deepEqual([r.bio.laborSpeedMultiplier, r.bio.needSpeedMultiplier], [2, 0.5], '留空照原本');
  r = applyRegistryResult(cs, result(100), { useGestationModifier: false, laborSpeedMultiplier: 1, needSpeedMultiplier: 99 }).profile;
  assert.deepEqual([r.bio.laborSpeedMultiplier, r.bio.needSpeedMultiplier], [undefined, 10]);
  assert.match(buildRegistrySystemPrompt({}, { useGestationModifier: true, gestationModifierMultiplier: 5, gestationTargetDays: 10 }), /从头到足月是 10 天/);
  assert.doesNotMatch(buildRegistrySystemPrompt({}, { useGestationModifier: false, gestationTargetDays: 10 }), /从头到足月是 10 天/);
});

test('调适面板：个体倍率套用与重设，错的值不改动；文字有跳脱', () => {
  const cs = setup([fetus(1)]);
  const p = P(cs);
  assert.equal(applyPaceAction(p, 'own', { gestation: '', gestationDays: '7', labor: '3', need: '0' }).ok, true);
  assert.deepEqual([p.bio.gestationTargetDays, p.bio.laborSpeedMultiplier, p.bio.needSpeedMultiplier], [7, 3, 0]);
  const before = structuredClone(p);
  for (const bad of [{ need: '11' }, { labor: '-1' }, { gestation: '2', gestationDays: '7' }, { gestationDays: '0.5' }]) {
    assert.equal(applyPaceAction(p, 'own', bad).ok, false, JSON.stringify(bad));
    assert.deepEqual(p, before);
  }
  assert.equal(applyPaceAction(p, 'reset').ok, true);
  assert.equal(speed(cs), 1);
  assert.deepEqual([p.bio.gestationTargetDays, p.bio.laborSpeedMultiplier, p.bio.needSpeedMultiplier], [undefined, undefined, undefined]);
  assert.equal(p.bio.gestationSpeciesSpeed, 1, '种族设定不动');

  assert.equal(applyPaceAction(p, 'state', { name: '<b>咒"', reason: '', need: '2', duration: 'timed', hours: '6' }, 60).ok, true);
  const view = buildPaceView(p, { now: 60 });
  assert.equal(view.need, '×2');
  assert.equal(view.states[0].form.hours, 6);
  const html = renderPacePanel('A', view);
  assert.doesNotMatch(html, /<b>咒/);
  assert.match(html, /&lt;b&gt;咒&quot;/);
});
