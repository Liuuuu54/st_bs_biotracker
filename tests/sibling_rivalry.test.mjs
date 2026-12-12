// 手足抢食与胎儿记忆（1.7.1）：共用器官挪份额（零和、有上下限）、相邻推挤压住对方器官（会自己松开）、
// 敲自己的器官多抽一份（冷却、自停）、胎儿记忆最多 3 格并跟着孩子纪录走
import assert from 'node:assert/strict';
import test, { afterEach } from 'node:test';

import * as state from '../scripts/state.js';
import { applyToolCall, setRoutineFetalEventsEnabled } from '../scripts/tools.js';

setRoutineFetalEventsEnabled(false);
const REAL_RANDOM = Math.random;
afterEach(() => { Math.random = REAL_RANDOM; });

const fetus = (embryoId, over = {}) => ({
  embryoId, fusionCheckedWith: [], tags: [], fathers: `父${embryoId}`, race: '人类', fatherRace: '人类',
  gender: '女', embryoType: '胎生', weight: 1, tendencyAngle: 0, affinity: 0, amnionDurability: 100, health: 50, ...over,
});
const placenta = (id, embryoIds, over = {}) => ({ id, kind: 'placenta', embryoIds, state: 'active', integrity: 1, efficiency: 1,
  position: { side: id === 1 ? -2 : 2, height: -3, face: 'posterior' }, ...over });

function setup(fetuses, nutrients, { stage = '孕晚期', days = 220 } = {}) {
  const chatState = state.createEmptyChatState();
  chatState.characters.A = { name: 'A', initialized: true, profile: {
    base: { stage, days: 0, isHere: true, age: 24, race: '人类', vitality: 100, libido: 0, uterinePressure: 10, psyStress: 0,
      vitalityLevel: 4, psyStressLevel: 4, eggs: 0, sperms: [], fertilizationDays: 0, latestSexDays: -1 },
    bio: { birthDifficulty: 1, breedTolerance: 1, gestationSpeciesSpeed: 1 },
    pregnant: { pregnantDays: days, effectivePregnantDays: days, fetusesCount: fetuses.length, fetuses, fetalEnergyDrain: 1, nutrients },
    experience: {}, immune: { metabolism: true }, metabolism: {}, cooldown: {}, skills: [], talents: [], children: [], notify: {},
  } };
  return chatState;
}
const P = (chatState) => chatState.characters.A.profile;
const organs = (chatState) => P(chatState).pregnant.nutrients;
const sibling = (chatState, interaction, fetusIndex = 0, otherFetusIndex = 1) => applyToolCall(chatState, {
  name: 'bsAssistFetalPosition', arguments: { female: 'A', action: 'sibling', interaction, fetusIndex, otherFetusIndex } });
const knock = (chatState, fetusIndex = 0) => applyToolCall(chatState, {
  name: 'bsAssistFetalPosition', arguments: { female: 'A', action: 'knock', fetusIndex } });
const passHours = (chatState, hour) => applyToolCall(chatState, { name: 'bsPassedTime', arguments: { hour } });
const shared = () => setup([fetus(1, { nutrientId: 1 }), fetus(2, { nutrientId: 1 })], [placenta(1, [1, 2])]);
const separate = () => setup([fetus(1, { nutrientId: 1 }), fetus(2, { nutrientId: 2 })], [placenta(1, [1]), placenta(2, [2])]);
const shareOf = (chatState, i) => P(chatState).pregnant.fetuses[i].supplyShare;
/** 推挤会换左右：用 embryoId 找现在的编号 */
const at = (chatState, embryoId) => P(chatState).pregnant.fetuses.findIndex((item) => item.embryoId === embryoId);

test('共用胎盘：踢、推挤得手那胎 +0.02，对方等量减（零和）', () => {
  Math.random = () => 0;
  const chatState = shared();
  sibling(chatState, 'kick');
  assert.equal(shareOf(chatState, 0), 0.52);
  assert.equal(shareOf(chatState, 1), 0.48);
});

test('份额一胎最多 0.7：接近上限越难得手，到了就挪不动', () => {
  Math.random = () => 0;
  const chatState = shared();
  P(chatState).pregnant.fetuses[0].supplyShare = 0.7;
  P(chatState).pregnant.fetuses[1].supplyShare = 0.3;
  sibling(chatState, 'kick');
  assert.equal(shareOf(chatState, 0), 0.7);
  Math.random = () => 0.5; // 0.6 时得手机率 (0.7−0.6)/(0.7−0.5)＝0.5，乱数 0.5 不中
  P(chatState).pregnant.fetuses[0].supplyShare = 0.6;
  P(chatState).pregnant.fetuses[1].supplyShare = 0.4;
  P(chatState).cooldown.siblingInteractionUsed = false;
  sibling(chatState, 'kick');
  assert.equal(shareOf(chatState, 0), 0.6);
});

test('依偎把共用胎盘的份额往平均拉回', () => {
  const chatState = shared();
  P(chatState).pregnant.fetuses[0].supplyShare = 0.6;
  P(chatState).pregnant.fetuses[1].supplyShare = 0.4;
  sibling(chatState, 'cuddle');
  assert.equal(shareOf(chatState, 0), 0.58);
  assert.equal(shareOf(chatState, 1), 0.42);
});

test('各自一块：相邻推挤压住对方胎盘，推回去或依偎就松开', () => {
  Math.random = () => 0.99; // 不换位
  const chatState = separate();
  sibling(chatState, 'shove', 0, 1);
  assert.equal(organs(chatState)[1].compressedBy, 1, '第 2 胎的胎盘被第 1 胎压住');
  assert.ok(organs(chatState)[1].compressedUntil > 0);
  assert.match(P(chatState).notify.secondly, /反常地安静/);
  P(chatState).cooldown.siblingInteractionUsed = false;
  sibling(chatState, 'shove', at(chatState, 2), at(chatState, 1));
  assert.equal(organs(chatState)[1].compressedBy, undefined, '推回去');
  P(chatState).cooldown.siblingInteractionUsed = false;
  sibling(chatState, 'shove', at(chatState, 1), at(chatState, 2));
  assert.equal(organs(chatState)[1].compressedBy, 1);
  P(chatState).cooldown.siblingInteractionUsed = false;
  sibling(chatState, 'cuddle', at(chatState, 1), at(chatState, 2));
  assert.equal(organs(chatState)[1].compressedBy, undefined, '依偎');
});

test('挤压 24～48 小时后自己松开；进产程也松开', () => {
  Math.random = () => 0.99;
  const chatState = separate();
  sibling(chatState, 'shove', 0, 1);
  passHours(chatState, 23);
  assert.equal(organs(chatState)[1].compressedBy, 1);
  passHours(chatState, 26);
  assert.equal(organs(chatState)[1].compressedBy, undefined);
});

test('产兆前驱起不再抢食，记忆照记', () => {
  Math.random = () => 0;
  const chatState = setup([fetus(1, { nutrientId: 1 }), fetus(2, { nutrientId: 1 })], [placenta(1, [1, 2])], { stage: '产兆前驱', days: 270 });
  sibling(chatState, 'kick');
  assert.notEqual(shareOf(chatState, 0), 0.52, '份额没被挪');
  assert.equal(P(chatState).pregnant.fetuses[0].memories[0].kind, 'kicked');
});

test('敲自己的胎盘：胎儿健康＋、器官 −0.02、母体饿；冷却内不能再敲，低于 0.4 自停', () => {
  Math.random = () => 0;
  const chatState = separate();
  const result = knock(chatState, 0);
  assert.equal(result.applied, true, result.message);
  assert.ok(P(chatState).pregnant.fetuses[0].health > 50);
  assert.equal(organs(chatState)[0].integrity, 0.98);
  assert.ok(P(chatState).metabolism.food > 0 || P(chatState).metabolism.hunger > 0);
  assert.equal(knock(chatState, 0).applied, false, '冷却中');
  passHours(chatState, 6);
  assert.equal(knock(chatState, 0).applied, true, '冷却 6 小时（乱数 0）');
  organs(chatState)[1].integrity = 0.39;
  assert.equal(knock(chatState, 1).applied, false, '太破了不敲');
});

test('胎儿记忆最多 3 格：同对象同种只累加，满了淘汰最淡的；出生时跟着孩子纪录走', () => {
  Math.random = () => 0.99;
  const chatState = setup([fetus(1), fetus(2), fetus(3), fetus(4)], undefined, { stage: '孕晚期' });
  const again = (kind, a, b) => { P(chatState).cooldown.siblingInteractionUsed = false; sibling(chatState, kind, a, b); };
  again('kick', 0, 1);
  again('kick', 0, 1);
  again('kick', 0, 2);
  again('cuddle', 0, 3);
  again('shove', 0, 2);
  const memories = P(chatState).pregnant.fetuses[0].memories;
  assert.equal(memories.length, 3);
  assert.deepEqual(memories.find((item) => item.who === 2), { who: 2, kind: 'kicked', count: 2, lastAt: 0 });
  const surgery = applyToolCall(chatState, { name: 'bsChildbirth', arguments: { female: 'A', force: true } });
  assert.equal(surgery.applied, true, surgery.message);
  const child = P(chatState).children.find((item) => item.birthEmbryoId === 1);
  assert.equal(child.fetalMemories.length, 3);
});
