// 1.7.6 胎儿性转：bsRecordExperience transform 的 fetusIndex＋gender。
import assert from 'node:assert/strict';
import test from 'node:test';

import * as state from '../scripts/state.js';
import { applyToolCall } from '../scripts/tools.js';
import { getTrackerToolDefinitions } from '../scripts/tracker.js';
import { P, fetus, setup } from './v175_gestation_samples.mjs';

const turn = (cs, args, sourceId = '') => applyToolCall(cs, { name: 'bsRecordExperience', sourceId,
  arguments: { female: 'A', action: 'transform', time: '第一天', content: '服下转阴丹', ...args } });
const without = (value, keys) => Object.fromEntries(Object.entries(value).filter(([key]) => !keys.includes(key)));

test('男、女、双、无任意互转；种族固定性别也能盖过；只动性别', () => {
  for (const from of ['男', '女', '双', '无']) for (const gender of ['男', '女', '双', '无']) {
    const cs = setup([fetus(1, { gender: from, race: '史莱姆', bloodline: { 史莱姆: 1 } })], { days: 200 });
    applyToolCall(cs, { name: 'bsSetCharacterPresence', arguments: { female: 'A', isPresent: true } });
    const before = structuredClone(P(cs));
    const out = turn(cs, { fetusIndex: 0, gender });
    assert.equal(out.applied, from !== gender, out.message);
    const after = P(cs);
    assert.equal(after.pregnant.fetuses[0].gender, gender);
    assert.deepEqual(without(after.pregnant.fetuses[0], ['gender', 'sexFixed']), without(before.pregnant.fetuses[0], ['gender']));
    assert.deepEqual(after.base, before.base);
    assert.equal(after.pregnant.effectivePregnantDays, 200);
  }
});

test('同卵多胎只改一胎；手足、孕中孕内胎不受牵连；存读一次照旧', () => {
  const cs = setup([fetus(1, { identicalGroup: 1, tags: ['identical'], gender: '女' }), fetus(2, { identicalGroup: 1, tags: ['identical'], gender: '女' }), fetus(3, { gender: '女', nestedInEmbryoId: 1 })], { days: 200 });
  assert.equal(turn(cs, { fetusIndex: 1, gender: '男' }).applied, true);
  const read = (chat) => Object.fromEntries(P(chat).pregnant.fetuses.map((f) => [f.embryoId, f.gender]));
  assert.deepEqual(read(cs), { 1: '女', 2: '男', 3: '女' });
  assert.equal(P(cs).pregnant.fetuses.find((f) => f.embryoId === 3).nestedInEmbryoId, 1);
  const loaded = JSON.parse(JSON.stringify(cs));
  applyToolCall(loaded, { name: 'bsPassedTime', arguments: { hour: 24 } });
  assert.deepEqual(read(loaded), { 1: '女', 2: '男', 3: '女' });
  const event = P(cs).pregnant.fetalEvents.at(-1);
  assert.deepEqual([event.kind, event.scope, event.embryoIds], ['sex_change', 'one', [2]]);
});

test('出生照改后的性别登记', () => {
  const cs = setup([fetus(1, { gender: '女' })], { days: 270, stage: '临产期' });
  turn(cs, { fetusIndex: 0, gender: '双' });
  const out = applyToolCall(cs, { name: 'bsChildbirth', arguments: { female: 'A', mode: 'surgical' } });
  assert.equal(out.applied, true, out.message);
  assert.deepEqual(P(cs).children.map((child) => child.gender), ['双']);
});

test('按可见序号认人；未察觉的胎、无效目标、混用参数都拒绝，不会改到母体', () => {
  const cs = setup([fetus(1, { conceivedAtDays: 90, gender: '女' }), fetus(2, { gender: '女' })], { days: 100, stage: '孕中期' });
  const before = structuredClone(P(cs).pregnant.fetuses.map((f) => f.gender));
  for (const args of [{ fetusIndex: 9, gender: '男' }, { fetusIndex: -1, gender: '男' }, { fetusIndex: 0, gender: '雄' }, { fetusIndex: 0 },
    { fetusIndex: 0, gender: '男', body: 'gainSword' }, { fetusIndex: 0, gender: '男', derivedType: '血族' }, { fetusIndex: 0, gender: '男', hours: 3 },
    { fetusIndex: 0, derivedType: '血族' }]) assert.equal(turn(cs, args).applied, false, JSON.stringify(args));
  assert.deepEqual(P(cs).pregnant.fetuses.map((f) => f.gender), before);
  assert.equal(P(cs).base.derivedType ?? null, null);
  assert.equal(turn(cs, { fetusIndex: 0, gender: '男' }).applied, true);
  assert.equal(P(cs).pregnant.fetuses.find((f) => f.embryoId === 2).gender, '男', '第一个看得见的是 2 号');
  assert.equal(P(cs).pregnant.fetuses.find((f) => f.embryoId === 1).gender, '女');
});

test('没给 fetusIndex 时照旧改母体；同来源重放不重算；关掉身体转化就不送', () => {
  const cs = setup([fetus(1, { gender: '女' })], { days: 200 });
  assert.equal(turn(cs, { body: 'gainSword' }).applied, true);
  assert.ok(cs.sires.A);
  assert.equal(turn(cs, { fetusIndex: 0, gender: '男' }, 's').applied, true);
  assert.equal(turn(cs, { fetusIndex: 0, gender: '男' }, 's').unchanged, true);
  const tool = (specialTools) => getTrackerToolDefinitions({ specialTools }, cs.characters).find((item) => item.name === 'bsPhysiology');
  assert.ok(tool({}).input_schema.properties.gender);
  assert.equal(tool({ transformBody: false }).input_schema.properties.gender, undefined);
  assert.doesNotMatch(tool({ transformBody: false }).description, /gender/);
});

test('回到改性别之前的楼层，性别跟着还原', () => {
  const ctx = { chatId: 'sex', chat: [{ mes: '一', is_user: false }], name1: 'User', extensionSettings: {}, characters: [], getCurrentChatId() { return 'sex'; }, saveSettings() {}, saveSettingsDebounced() {} };
  const chat = state.getChatState(ctx, state.getSettings(ctx));
  chat.initialized = true;
  chat.characters = setup([fetus(1, { gender: '女' })]).characters;
  state.recordChatStateSnapshot(ctx, chat, { reason: 'before' });
  assert.equal(turn(chat, { fetusIndex: 0, gender: '男' }).applied, true);
  assert.equal(P(chat).pregnant.fetuses[0].gender, '男');
  state.restoreChatStateFromSnapshot(chat, chat.snapshots[0]);
  assert.equal(P(chat).pregnant.fetuses[0].gender, '女');
});
