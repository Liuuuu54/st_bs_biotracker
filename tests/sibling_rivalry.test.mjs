// 手足抢食与胎儿记忆（1.7.1）：共用器官挪份额（零和、有上下限）、相邻推挤压住对方器官（会自己松开）、
// 敲自己的器官多抽一份（冷却、自停）、胎儿记忆最多 3 格并跟着孩子纪录走
import assert from 'node:assert/strict';
import test, { afterEach } from 'node:test';

import * as state from '../scripts/state.js';
import { applyToolCall, describeFetalMemories, setRoutineFetalEventsEnabled } from '../scripts/tools.js';
import { buildTrackerPayload } from '../scripts/tracker.js';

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

test('敲胎盘：又饿又渴；抵免饮食的衍生种族改推 flux，通知写极性需求名', () => {
  Math.random = () => 0;
  const vampire = separate();
  P(vampire).base.derivedType = '血族';
  P(vampire).metabolism = { ...(P(vampire).metabolism || {}), flux: -20 };
  const result = knock(vampire, 0);
  assert.equal(result.applied, true, result.message);
  assert.ok(P(vampire).metabolism.flux < -20, '负极往更负');
  assert.ok(!(P(vampire).metabolism.food > 0) && !(P(vampire).metabolism.thirst > 0), '血族不饿不渴');
  assert.match(result.message, /对血欲的渴求跟着涌了上来/);

  const mage = separate();
  P(mage).base.derivedType = '魔导';
  P(mage).metabolism = { ...(P(mage).metabolism || {}), flux: 0, food: 0, thirst: 0 };
  const second = knock(mage, 0);
  assert.equal(P(mage).metabolism.flux, 0, '没抵免饮食就照常饿渴，不推 flux');
  assert.ok(P(mage).metabolism.food > 0 && P(mage).metabolism.thirst > 0, '又饿又渴');
  assert.match(second.message, /胃里跟着空了起来，口也干了/);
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

test('胎儿记忆对人 3 格：同对象同种每个故事日最多 +1，满了淘汰最淡的；出生时跟着孩子纪录走', () => {
  Math.random = () => 0.99;
  const chatState = setup([fetus(1), fetus(2), fetus(3), fetus(4)], undefined, { stage: '孕晚期' });
  const again = (kind, a, b) => { P(chatState).cooldown.siblingInteractionUsed = false; sibling(chatState, kind, a, b); };
  again('kick', 0, 1);
  again('kick', 0, 1);
  assert.equal(P(chatState).pregnant.fetuses[0].memories[0].count, 1, '同一天再踢不加');
  passHours(chatState, 24);
  again('kick', 0, 1);
  again('kick', 0, 2);
  again('cuddle', 0, 3);
  again('shove', 0, 2);
  const memories = P(chatState).pregnant.fetuses[0].memories.filter((item) => typeof item.who === 'number');
  assert.equal(memories.length, 3);
  assert.deepEqual(memories.find((item) => item.who === 2), { who: 2, kind: 'kicked', count: 2, lastAt: 1440 });
  const surgery = applyToolCall(chatState, { name: 'bsChildbirth', arguments: { female: 'A', force: true } });
  assert.equal(surgery.applied, true, surgery.message);
  const child = P(chatState).children.find((item) => item.birthEmbryoId === 1);
  assert.ok(child.fetalMemories.filter((item) => typeof item.who === 'number').length === 3);
});

// ── 1.7.1 补完：解压、敲器官的距离与卵黄系、胎儿自己的经验、镜头外的手足戏 ──

test('压人的那胎不再挨着这块器官的主人（换位、入盆）就松开', () => {
  Math.random = () => 0.99;
  const chatState = setup([fetus(1, { nutrientId: 1 }), fetus(2, { nutrientId: 2 }), fetus(3, { nutrientId: 3 })],
    [placenta(1, [1]), placenta(2, [2]), placenta(3, [3])]);
  organs(chatState)[2].compressedBy = 1;
  organs(chatState)[2].compressedUntil = 99999;
  passHours(chatState, 1);
  assert.equal(organs(chatState)[2].compressedBy, undefined, '第 1 胎和第 3 胎中间隔着第 2 胎');
  organs(chatState)[1].compressedBy = 1;
  organs(chatState)[1].compressedUntil = 99999;
  P(chatState).pregnant.fetuses[0].descentStage = 1;
  passHours(chatState, 1);
  assert.equal(organs(chatState)[1].compressedBy, undefined, '压人的那胎入盆了');
});

test('母亲睡一觉翻个身，挤压有一半机会松开', () => {
  Math.random = () => 0.99;
  const chatState = separate();
  P(chatState).immune = {};
  sibling(chatState, 'shove', 0, 1);
  assert.equal(organs(chatState)[1].compressedBy, 1);
  Math.random = () => 0.3;
  P(chatState).metabolism.sleep = 80;
  const slept = applyToolCall(chatState, { name: 'bsAdjustMetabolism', arguments: { female: 'A', options: { sleep: 60 } } });
  assert.equal(slept.applied, true, slept.message);
  assert.equal(organs(chatState)[1].compressedBy, undefined);
});

test('敲器官要够得到：胎儿在左格 C，贴在右缘的胎盘够不到', () => {
  // 1.7.2 起看宫内格位：C 只连 A、D、F；右缘中层投影到 E，隔着 D
  const chatState = setup([fetus(1, { nutrientId: 1, descentStage: -2, row: 0, lane: 0 })],
    [placenta(2, [1], { id: 1, position: { side: 2, height: -2, face: 'posterior' } })]);
  const result = knock(chatState, 0);
  assert.equal(result.applied, false);
  assert.match(result.message, /too far/);
  organs(chatState)[0].position = { side: -1, height: -3, face: 'posterior' };
  assert.equal(knock(chatState, 0).applied, true, '左上 A 格相邻，够得到');
});

const MID = { stage: '孕中期', days: 150 }; // 卵胎生到孕晚期卵黄就吃完了
test('卵胎生敲卵黄吃得快、母亲不饿；卵生按结壳进度分流；卵黄见底就敲不出来', () => {
  Math.random = () => 0;
  const yolk = (over = {}) => ({ id: 1, kind: 'yolk', embryoIds: [1], state: 'active', integrity: 1, reserve: 0.5, ...over });
  const ovo = setup([fetus(1, { nutrientId: 1, embryoType: '卵胎生' })], [yolk()], MID);
  P(ovo).immune = {};
  const result = knock(ovo, 0);
  assert.equal(result.applied, true, result.message);
  assert.equal(organs(ovo)[0].reserve, 0.47);
  assert.equal(organs(ovo)[0].integrity, 0.98);
  assert.ok(P(ovo).pregnant.fetuses[0].health > 50);
  assert.ok(!(P(ovo).metabolism.food > 0), '母亲不会因此饿');
  const egg = setup([fetus(1, { nutrientId: 1, embryoType: '卵生' })], [yolk()], MID);
  assert.equal(knock(egg, 0).applied, true);
  assert.equal(P(egg).pregnant.fetuses[0].health, 51.5, '未结壳先取卵黄');
  assert.equal(organs(egg)[0].integrity, 1);
  assert.equal(organs(egg)[0].reserve, 0.48);
  const probe = setup([fetus(1, { nutrientId: 1, embryoType: '卵生' })], [yolk()], { days: 226 });
  assert.equal(knock(probe, 0).applied, true);
  assert.equal(P(probe).pregnant.fetuses[0].health, 50, '试壳不补');
  assert.equal(organs(probe)[0].integrity, 0.9975);
  assert.equal(organs(probe)[0].reserve, 0.5);
  assert.match(P(probe).notify.secondly, /壳里/);
  const empty = setup([fetus(1, { nutrientId: 1, embryoType: '卵胎生' })], [yolk({ reserve: 0.05 })], MID);
  assert.match(knock(empty, 0).message, /used up/);
});

test('记忆分两池：对人 3 格、自身与宫内 2 格，打架洗不掉自己的经验；母亲的亲近不进记忆', () => {
  Math.random = () => 0.99;
  const chatState = setup([fetus(1), fetus(2), fetus(3), fetus(4)], undefined, { stage: '孕晚期' });
  const first = P(chatState).pregnant.fetuses[0];
  first.memories = [{ who: 'self', kind: 'knockedOrgan', count: 1, lastAt: 0 }, { who: 'womb', kind: 'deprived', count: 1, lastAt: 0 }];
  const again = (kind, a, b) => { P(chatState).cooldown.siblingInteractionUsed = false; sibling(chatState, kind, a, b); };
  again('kick', 0, 1);
  again('kick', 0, 2);
  again('kick', 0, 3);
  again('shove', 0, 1);
  const memories = P(chatState).pregnant.fetuses.find((item) => item.embryoId === 1).memories;
  assert.equal(memories.filter((item) => typeof item.who === 'number').length, 3);
  assert.equal(memories.filter((item) => item.who === 'self' || item.who === 'womb').length, 2);
  applyToolCall(chatState, { name: 'bsFetalEvent', arguments: { female: 'A', time: '某日', kind: 'bonding', change: 'significant', fetusIndex: 0, content: '她摸着肚子哼歌' } });
  assert.ok(P(chatState).pregnant.fetuses.every((item) => !(item.memories || []).some((memory) => memory.who === 'mother')));
});

test('宫内环境与熟悉的存在：母亲情压高记紧绷；在场的人满 12 小时记一次，未满 20 周认不得', () => {
  Math.random = () => 0.99;
  const chatState = setup([fetus(1)], undefined, { stage: '孕晚期', days: 220 });
  P(chatState).base.psyStress = 999;
  chatState.sires.B = { race: '人类', isHere: true };
  chatState.sires.C = { race: '人类' };
  passHours(chatState, 13);
  const memories = P(chatState).pregnant.fetuses[0].memories;
  assert.ok(memories.some((item) => item.who === 'womb' && item.kind === 'tenseWomb'));
  assert.ok(memories.some((item) => item.who === 'B' && item.kind === 'familiar'));
  assert.ok(!memories.some((item) => item.who === 'C'), '没明说在场的父方纪录不算');
  const young = setup([fetus(1)], undefined, { stage: '孕中期', days: 120 });
  young.sires.B = { race: '人类', isHere: true };
  passHours(young, 13);
  assert.ok(!(P(young).pregnant.fetuses[0].memories || []).some((item) => item.kind === 'familiar'));
});

test('孕早期只记极端的宫内冲击', () => {
  Math.random = () => 0.99;
  const chatState = setup([fetus(1)], undefined, { stage: '孕早期', days: 50 });
  P(chatState).base.psyStress = 999;
  P(chatState).pregnant.fetuses[0].health = 5;
  passHours(chatState, 2);
  const kinds = (P(chatState).pregnant.fetuses[0].memories || []).map((item) => item.kind);
  assert.ok(kinds.includes('stressed'));
  assert.ok(!kinds.includes('tenseWomb'));
});

test('镜头外：好动的胎每天照活力擲，自己去敲器官、和挨着的手足互动，只记数值与记忆', () => {
  setRoutineFetalEventsEnabled(true);
  try {
    Math.random = () => 0;
    const chatState = separate();
    passHours(chatState, 24 * 10);
    const fetuses = P(chatState).pregnant.fetuses;
    const kinds = fetuses.flatMap((item) => (item.memories || []).map((memory) => memory.kind));
    assert.ok(kinds.includes('knockedOrgan'), kinds.join());
    assert.ok(kinds.some((kind) => ['kicked', 'shoved', 'cuddled'].includes(kind)), kinds.join());
    assert.ok(organs(chatState)[0].integrity < 1);
  } finally {
    setRoutineFetalEventsEnabled(false);
  }
});

test('缺养看供养那一侧：渴到满也算；憋到满记挤紧；衍生种族看衍生需求', () => {
  Math.random = () => 0.99;
  const kindsAfter = (setupState) => {
    const chatState = setup([fetus(1)], undefined, { stage: '孕中期', days: 150 });
    P(chatState).immune = {};
    setupState(P(chatState));
    passHours(chatState, 1);
    return (P(chatState).pregnant.fetuses[0].memories || []).map((item) => item.kind);
  };
  assert.ok(kindsAfter((p) => { p.metabolism.thirst = 140; }).includes('deprived'), '渴');
  assert.ok(kindsAfter((p) => { p.metabolism.urine = 140; }).includes('cramped'), '憋尿顶着子宫');
  assert.ok(!kindsAfter(() => {}).includes('deprived'), '平常不记');
  assert.ok(kindsAfter((p) => { p.base.derivedType = '血族'; p.metabolism.flux = -140; }).includes('deprived'), '血族缺血');
  assert.ok(!kindsAfter((p) => { p.base.derivedType = '血族'; p.metabolism.food = 140; }).includes('deprived'), '血族免疫饿，不算');
});

test('胎儿记忆出生后也不送提示词；注册孩子时写成白话，手足只在同一胎唯一对上且已命名才用名字', () => {
  const chatState = setup([fetus(1)], undefined);
  P(chatState).children = [
    { id: 'old', birthEmbryoId: 2, name: '老大', gender: '男', age: 5 },
    { id: 'c1', birthEmbryoId: 1, gender: '女', age: 0, fetalMemories: [
      { who: 2, kind: 'kickedBy', count: 3, lastAt: 0 },
      { who: '甲', kind: 'familiar', count: 5, lastAt: 0 },
      { who: 'womb', kind: 'cramped', count: 1, lastAt: 0 },
      { who: 'mother', kind: 'bonded', count: 9, lastAt: 0 },
    ] },
    { id: 'c2', birthEmbryoId: 2, gender: '女', age: 0 },
  ];
  const ctx = {
    chatId: 'sr-chat', characters: [], chat: [{ name: '用户', is_user: true, mes: '……' }], name1: '用户', name2: 'A',
    extensionSettings: { bs_biotracker: { enabled: true, chatStates: { 'sr-chat': chatState } } },
    saveSettingsDebounced() {},
  };
  globalThis.SillyTavern = { getContext: () => ctx };
  const sent = buildTrackerPayload(ctx, state.getSettings(ctx)).existing_state.A.profile.children;
  assert.ok(sent.every((child) => !('fetalMemories' in child)));
  assert.equal(P(chatState).children[1].fetalMemories.length, 4, '存档照留');
  assert.deepEqual(describeFetalMemories(P(chatState).children, 1), ['认得甲的存在（约 5 天）', '被同胎手足踢过（约 3 天）', '被挤得很紧']);
});
test('手足推挤按结壳阶段只扣一项，失壳后使用薄膜图块', async () => {
  const { getFetusSpriteSpec } = await import('../scripts/uterus_layout.js');
  Math.random = () => 0.99;
  for (const days of [150, 240]) {
    const chat = setup([fetus(1, { nutrientId: 1 }), fetus(2, { nutrientId: 2, embryoType: '卵生' })],
      [placenta(1, [1]), { id: 2, kind: 'yolk', embryoIds: [2], state: 'active', integrity: 1, reserve: 0.5 }], { days });
    sibling(chat, 'shove');
    const egg = organs(chat).find(o => o.id === 2);
    assert.equal(egg.integrity, days === 150 ? 1 : 0.99);
    assert.equal(egg.reserve, days === 150 ? 0.4985 : 0.5);
    egg.integrity = 0;
    const pregnant = P(chat).pregnant;
    const target = pregnant.fetuses.find(f => f.embryoId === 2);
    assert.equal(getFetusSpriteSpec(target, days, pregnant).type, '卵胎生');
    assert.equal(target.embryoType, '卵生');
  }
});
