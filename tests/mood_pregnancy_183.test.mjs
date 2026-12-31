// 1.8.3 §8.4：假孕、滞育、逾期与产程、流产、产后、产卵之后的心情——延续、单次封存、知情隔离、多个情境互不影响
import assert from 'node:assert/strict';
import test, { afterEach } from 'node:test';
import * as state from '../scripts/state.js';
import { getMoodView, setMoodEnabled } from '../scripts/mood.js';
import { createEmptyPsychology } from '../scripts/mood_axes.js';
import { buildMainFlowPrompt, buildTrackerPayload } from '../scripts/tracker.js';
import { findSeed, setPoolSeed } from './conception_helpers.mjs';
import { addSire, call, clone, makeCtx, ok, refuse, trio } from './helpers_183.mjs';
import { carrier, chatWith, fetus } from './helpers_182.mjs';

afterEach(() => { delete globalThis.SillyTavern; });

const feel = (chat, name, psychology, extra = {}) => call(chat, 'bsRecordExperience', { female: name, action: 'cognition', time: '某日', method: 'perception', content: '心里动了一下', psychology, ...extra });
const accept = (result) => { assert.equal(result.applied, true, result.message); assert.doesNotMatch(result.message, /没有套用/); };
const P = (chat, name = '岚') => chat.characters[name].profile;
const human = (id, over = {}) => fetus(id, { race: '人类', fatherRace: '人类', embryoType: '胎生', fathers: '霜', weight: 3000, ...over });
const values = (context) => Object.fromEntries(context.items.map((item) => [item.key, item.value]));
/** 本人与霜各自的当前情境与封存结果 */
const status = (chat, name = '岚') => ({
  self: getMoodView(chat, name).contexts.filter((item) => item.kind === 'self').map(values)[0] || null,
  partner: getMoodView(chat, '霜').contexts.filter((item) => item.subject === name).map(values)[0] || null,
  sealed: [getMoodView(chat, name).archives.filter((item) => item.kind === 'self'), getMoodView(chat, '霜').archives.filter((item) => item.subject === name)].map((list) => list.map((item) => item.outcome)),
});
const moods = (chat, name = '岚') => { accept(feel(chat, name, { acceptance: 50, birthConfidence: 0 })); accept(feel(chat, '霜', { partnerCare: 60, offspringAnticipation: 0 }, { subject: name, parentalBasis: 'claims' })); };
const kept = (chat, label) => {
  const now = status(chat);
  assert.deepEqual([now.self?.acceptance, now.self?.birthConfidence, now.self?.stance, now.partner?.partnerCare, now.partner?.offspringAnticipation, now.partner?.parentalIdentity], [50, 0, null, 60, 0, null], label);
  assert.deepEqual(now.sealed, [[], []], label);
};
const sealedOnce = (chat, outcome, label = outcome) => { const now = status(chat); assert.deepEqual([now.self, now.partner, now.sealed], [null, null, [[outcome], [outcome]]], label); };
/** 岚怀着霜的孩子，两边心情都开、都填过 */
function expecting(days, fetuses, base = {}) {
  const chat = chatWith([carrier('岚', days, fetuses, base)]);
  P(chat).psychology = createEmptyPsychology(true);
  addSire(chat, '霜');
  moods(chat);
  return chat;
}
/** 假孕中、体内有一颗到点会醒的胚胎 */
function pseudo(seed, wakeMinute = 60) {
  const chat = trio();
  ok(chat, 'bsReproductiveIntervention', { female: '岚', effect: 'phase', stage: '假孕期', days: 20 });
  moods(chat);
  setPoolSeed(chat, '岚', seed);
  P(chat).bio.impregnationDifficulty = 0.2;
  if (wakeMinute !== null) P(chat).base.dormantEmbryos = [{ mode: 'condition', conceivedMinute: 0, wakeMinute, father: '霜', sireRace: '人类', spermAmount: 30, fetus: { fathers: '霜', fatherRace: '人类', race: '人类', embryoType: '胎生', weight: 1, eggQuality: 1, spermQuality: 1, tags: [], contactIds: [] } }];
  return chat;
}
const REAL_SEED = findSeed('pseudo-mood', (seed) => { const chat = pseudo(seed); ok(chat, 'bsPassedTime', { hour: 2 }); return P(chat).base.stage === '胚前期'; });
/** 照某个视角组出来的主线提示 */
function mainFlow(chat, perspective) {
  const { ctx, settings } = makeCtx('mood-view');
  settings.chatStates[ctx.chatId] = clone(chat);
  settings.narrativePerspective = perspective;
  // 固定说明里本来就会提到「假孕」等字眼，只看角色状态那一段
  const text = String(buildMainFlowPrompt(ctx, settings)).split('[当前已注册角色状态]')[1];
  assert.ok(text, '提示里有角色状态');
  return { text, tracker: JSON.stringify(buildTrackerPayload(ctx, settings)) };
}
const toRecovery = (chat, visit = () => {}) => { for (let hour = 0; hour < 400 && P(chat).base.stage !== '产后恢复'; hour += 1) { ok(chat, 'bsPassedTime', { hour: 1 }); visit(P(chat)); } assert.equal(P(chat).base.stage, '产后恢复'); };

test('假孕成真：同一个识别码，数值、未知与当日次数照旧，不封存、不告知；之后流产记 loss', () => {
  const chat = pseudo(REAL_SEED);
  const key = P(chat).pregnant.pseudoKey;
  const before = clone([P(chat).belief ?? null, P(chat).cognitionRecords.length, chat.pregnancyViews[0].cognitionRecords.length]);
  ok(chat, 'bsPassedTime', { hour: 2 });
  assert.deepEqual([P(chat).base.stage, P(chat).pregnant.pregnancyKey, P(chat).psychology.pregnancy.preg, chat.pregnancyViews[0].preg], ['胚前期', key, key, key]);
  kept(chat, '成真后');
  assert.deepEqual([P(chat).belief ?? null, P(chat).cognitionRecords.length, chat.pregnancyViews[0].cognitionRecords.length], before, '不替任何人写认知');
  assert.match(feel(chat, '岚', { acceptance: 'slight_increase' }).message, /今天已经变动过/);
  assert.match(feel(chat, '霜', { partnerCare: 'slight_increase' }, { subject: '岚' }).message, /今天已经变动过/);
  ok(chat, 'bsAbortion', { female: '岚', purpose: 'miscarriage' });
  sealedOnce(chat, 'loss');
});

test('假孕成真又在同一次推进里生完：记出生，不记假孕', () => {
  const chat = pseudo(REAL_SEED);
  ok(chat, 'bsPassedTime', { day: 330 });
  assert.equal(P(chat).children.length, 1);
  sealedOnce(chat, 'birth');
});

test('假孕自己结束与被解除：封存一次 pseudo；角色视角不提假孕、封存与心情', () => {
  const natural = pseudo('miss', null);
  const during = mainFlow(natural, 'character').text;
  assert.doesNotMatch(during, /假孕|pseudo|acceptance/, '她没有相信怀孕，本胎心情也不给');
  ok(natural, 'bsPassedTime', { day: 40 });
  sealedOnce(natural, 'pseudo');
  assert.equal(natural.pregnancyViews[0].cognitionRecords.length, 1, '不替霜写结果');
  const after = mainFlow(natural, 'character');
  assert.doesNotMatch(after.text, /假孕|pseudo|parental/);
  assert.doesNotMatch(after.tracker, /parentalArchives|"outcome"|"archives"/);
  const ended = pseudo('miss', null);
  ok(ended, 'bsReproductiveIntervention', { female: '岚', effect: 'phase', stage: '月经期' });
  ok(ended, 'bsPassedTime', { day: 5 });
  sealedOnce(ended, 'pseudo');
});

/** 体内有一颗植入后沉睡 5 天的胚胎；着床吃种子 */
function sleeping(seed) {
  const chat = trio();
  setPoolSeed(chat, '岚', seed);
  ok(chat, 'bsImplantEmbryo', { female: '岚', provider: '霜', race: '人类', count: 1, sleepDays: 5 });
  return chat;
}
const SLEEP_SEED = findSeed('sleep-mood', (seed) => { const chat = sleeping(seed); ok(chat, 'bsPassedTime', { day: 3 }); ok(chat, 'bsPassedTime', { day: 3 }); return P(chat).base.stage === '胚前期'; });

test('滞育：睡着时本人与精方都不能记这一胎的心情，也不出现；醒来不自动建立、不写认知', () => {
  const chat = sleeping(SLEEP_SEED);
  const asleep = () => {
    assert.match(feel(chat, '岚', { acceptance: 50 }).message, /没有怀孕，本胎心情不适用/);
    refuse(chat, 'bsRecordExperience', { female: '霜', subject: '岚', action: 'cognition', time: '某日', method: 'guess', content: '猜的', parentalBasis: 'claims', psychology: { partnerCare: 5 } }, /目前没有妊娠/);
    assert.deepEqual(status(chat), { self: null, partner: null, sealed: [[], []] });
  };
  asleep();
  ok(chat, 'bsPassedTime', { day: 3 });
  asleep();
  assert.doesNotMatch(mainFlow(chat, 'character').text, /滞育|沉睡|胚胎/);
  const records = P(chat).cognitionRecords.length;
  ok(chat, 'bsPassedTime', { day: 3 });
  assert.equal(P(chat).base.stage, '胚前期');
  assert.deepEqual([P(chat).psychology.pregnancy, chat.pregnancyViews ?? null, P(chat).cognitionRecords.length], [null, null, records]);
  assert.doesNotMatch(mainFlow(chat, 'character').text, /滞育|着床|acceptance|"pregnancy":/);
  P(chat).belief = { pregnancyBelief: 'unaware' };
  assert.match(feel(chat, '岚', { acceptance: 50 }).message, /还不知道怀孕/);
  assert.equal(getMoodView(chat, '岚').contexts.length, 0);
});

test('逾期、延产、前兆与三个产程、分次出生：同一组照旧；全部生完才封存一次', () => {
  const chat = expecting(299, [human(1), human(2)], { stage: '逾期' });
  ok(chat, 'bsExtendPregnancy', { female: '岚', action: 'extend', reason: '法术' });
  ok(chat, 'bsPassedTime', { day: 2 });
  assert.equal(P(chat).base.stage, '延产期');
  kept(chat, '延产');
  ok(chat, 'bsExtendPregnancy', { female: '岚', action: 'induce', reason: '法术' });
  const seen = new Set();
  toRecovery(chat, (profile) => {
    if (profile.base.stage === '产后恢复') return;
    seen.add(`${profile.base.stage}${profile.children.length}`);
    kept(chat, profile.base.stage);
  });
  for (const step of ['产兆前驱0', '第一产程0', '第二产程0', '第二产程1', '第三产程2']) assert.ok(seen.has(step), `${step}：${[...seen].join('、')}`);
  sealedOnce(chat, 'birth');
  // 产后：常态照旧可改，本胎与亲职不能再动；读档、再推进都不重复封存
  accept(feel(chat, '岚', { confidence: 70 }));
  assert.match(feel(chat, '岚', { acceptance: 'slight_increase' }).message, /没有怀孕/);
  const again = clone(chat);
  ok(again, 'bsPassedTime', { day: 90 });
  const now = status(again);
  assert.deepEqual([now.sealed, P(again).psychology.constant.confidence], [[['birth'], ['birth']], 70]);
});

test('减去一胎照旧；整次流产才封存一次 loss', () => {
  const chat = expecting(120, [human(1, { weight: 300 }), human(2, { weight: 300 })]);
  ok(chat, 'bsAbortion', { female: '岚', purpose: 'miscarriage', fetusIndex: 0 });
  kept(chat, '还有一胎');
  ok(chat, 'bsPassedTime', { day: 1 });
  kept(chat, '隔天');
  ok(chat, 'bsAbortion', { female: '岚', purpose: 'miscarriage' });
  sealedOnce(chat, 'loss');
  ok(chat, 'bsPassedTime', { day: 60 });
  assert.deepEqual(status(chat).sealed, [['loss'], ['loss']]);
});

test('先生下一名、另一名在产程中没了：已经有孩子出生，记 birth', () => {
  const chat = expecting(299, [human(1), human(2)], { stage: '逾期' });
  ok(chat, 'bsExtendPregnancy', { female: '岚', action: 'extend', reason: '法术' });
  ok(chat, 'bsExtendPregnancy', { female: '岚', action: 'induce', reason: '法术' });
  for (let hour = 0; hour < 400 && !P(chat).children.length; hour += 1) ok(chat, 'bsPassedTime', { hour: 1 });
  assert.equal(P(chat).pregnant.fetuses.length, 1);
  kept(chat, '还剩一名');
  ok(chat, 'bsAbortion', { female: '岚', purpose: 'miscarriage' });
  sealedOnce(chat, 'birth');
});

test('产卵：产下就封存；移巢、换人孵、孵出都不重开也不再封存', () => {
  const lizard = (id) => fetus(id, { race: '龟族', fatherRace: '龟族', embryoType: '卵生', fathers: '霜' });
  const chat = expecting(270, [lizard(1), lizard(2)]);
  ok(chat, 'bsChildbirth', { female: '岚' });
  assert.equal(P(chat).hatchingEggs.length, 2);
  sealedOnce(chat, 'birth', '产下');
  const [first, second] = P(chat).hatchingEggs;
  Object.assign(first, { mode: 'body', warmer: '霜' });
  second.nest = '后院';
  for (let round = 0; round < 40 && P(chat).hatchingEggs?.length; round += 1) { ok(chat, 'bsPassedTime', { day: 10 }); sealedOnce(chat, 'birth', `第 ${round} 轮`); }
  assert.ok(!P(chat).hatchingEggs?.length, '都有结果了');
  accept(feel(chat, '岚', { confidence: 40 }));
});

test('关着心情走完整个产程：照样封存一次；重开后不补、不重启', () => {
  const chat = expecting(299, [human(1)], { stage: '逾期' });
  setMoodEnabled(chat, '岚', false);
  setMoodEnabled(chat, '霜', false);
  ok(chat, 'bsChildbirth', { female: '岚' });
  setMoodEnabled(chat, '岚', true);
  setMoodEnabled(chat, '霜', true);
  sealedOnce(chat, 'birth');
});

test('双身份：自己与两位对象三个情境同日各自更新；一位生完只封存那一组；同一对象再孕要重新给根据、不沿用旧值', () => {
  const chat = chatWith(['岚', '雪', '月'].map((name) => carrier(name, 150, [human(1, { fathers: name === '月' ? '霜' : '月' })])));
  for (const name of ['岚', '雪', '月']) P(chat, name).psychology = createEmptyPsychology(true);
  addSire(chat, '月');
  addSire(chat, '霜');
  accept(feel(chat, '月', { parentalResponsibility: 10, autonomy: 55 }));
  accept(feel(chat, '月', { parentalResponsibility: 20 }, { subject: '岚', parentalBasis: 'claims' }));
  accept(feel(chat, '月', { parentalResponsibility: 30 }, { subject: '雪', parentalBasis: 'named' }));
  const contexts = () => Object.fromEntries(getMoodView(chat, '月').contexts.map((item) => [item.subject, values(item).parentalResponsibility]));
  assert.deepEqual(contexts(), { 月: 10, 岚: 20, 雪: 30 });
  ok(chat, 'bsChildbirth', { female: '岚' });
  assert.deepEqual(contexts(), { 月: 10, 雪: 30 });
  assert.deepEqual(getMoodView(chat, '月').archives.map((item) => [item.kind, item.subject, item.outcome]), [['partner', '岚', 'birth']]);
  ok(chat, 'bsAbortion', { female: '月', purpose: 'termination' });
  assert.deepEqual([contexts(), P(chat, '月').psychology.constant.autonomy], [{ 雪: 30 }, 55]);
  // 岚又怀上
  const next = carrier('岚', 100, [human(1, { fathers: '月' })]).profile;
  Object.assign(P(chat).base, { stage: '孕中期', days: 0 });
  P(chat).pregnant = { ...next.pregnant, pregnancyKey: 'second' };
  assert.match(feel(chat, '月', { partnerCare: 50 }, { subject: '岚' }).message, /parentalBasis/);
  accept(feel(chat, '月', { partnerCare: 50 }, { subject: '岚', parentalBasis: 'claims' }));
  const again = getMoodView(chat, '月').contexts.find((item) => item.subject === '岚');
  assert.deepEqual([values(again).partnerCare, values(again).parentalResponsibility, contexts().雪], [50, null, 30]);
});

test('还原到生产前的快照：封存退回、情境回来；再走一次也只有一份', () => {
  const { ctx, settings, chat: load } = makeCtx('mood-restore');
  settings.chatStates[ctx.chatId] = expecting(299, [human(1)], { stage: '逾期' });
  const chat = load();
  state.recordChatStateSnapshot(ctx, chat, { messageCount: 0, reason: 'x' });
  ok(chat, 'bsChildbirth', { female: '岚' });
  sealedOnce(chat, 'birth');
  state.restoreChatStateFromSnapshot(chat, chat.snapshots.at(-1));
  kept(chat, '还原后');
  ok(chat, 'bsChildbirth', { female: '岚' });
  sealedOnce(chat, 'birth');
});
