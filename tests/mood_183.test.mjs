// 1.8.3 繁育心情：开关、常态 4／4／5 轴、本胎五轴、亲职五轴、封存、视角；认知与事件堆的十条整理
import assert from 'node:assert/strict';
import test, { afterEach } from 'node:test';
import * as state from '../scripts/state.js';
import { getMoodView, resolveDefaultMoodEnabled, setMoodEnabled, setMoodValues } from '../scripts/mood.js';
import { getPersonProfile, removeIdentity, updatePersonProfile } from '../scripts/person.js';
import { applyRegistryResult } from '../scripts/registry.js';
import { buildCognitionWindow } from '../scripts/fetal_health.js';
import { buildMainFlowPrompt, buildTrackerPayload, getTrackerToolDefinitions, hasMoodEnabled } from '../scripts/tracker.js';
import { buildTrackerSystemPrompt } from '../scripts/prompts/rules.js';
import { buildRecordNotesPayload, applyRecordNotesResult, summarizePendingRecords } from '../scripts/record_notes.js';
import { DAY, addEgg, addSire, call, clone, makeCtx, mockModel, ok, refuse, trio } from './helpers_183.mjs';

const REAL_FETCH = globalThis.fetch;
afterEach(() => { globalThis.fetch = REAL_FETCH; delete globalThis.SillyTavern; });

const feel = (chat, name, psychology, extra = {}) => call(chat, 'bsRecordExperience', { female: name, action: 'cognition', time: '某日', method: 'perception', content: '心里动了一下', psychology, ...extra });
const mood = (chat, name) => getPersonProfile(chat, name).psychology;
const values = (items) => Object.fromEntries(items.map((item) => [item.key, item.value]));
const PREGNANT = { pregnantDays: 100, fetuses: [{ race: '人类', gender: '女', fathers: '霜' }, { race: '人类', gender: '男', fathers: '霜' }] };
/** 岚、月都怀着霜的孩子；霜是纯精方 */
function carriers() {
  const chat = state.createEmptyChatState();
  addEgg(chat, '岚', { stage: '孕中期' }, { pregnant: PREGNANT });
  addEgg(chat, '月', { stage: '孕中期' }, { pregnant: PREGNANT });
  addSire(chat, '月'); addSire(chat, '霜');
  call(chat, 'bsUpdateCharacterStatus', { female: '无此人', options: {} });
  return chat;
}
const endPregnancy = (chat, name) => ok(chat, 'bsAbortion', { female: name, purpose: 'termination' });

test('预设：玩家与 {{user}} 关、NPC 开、认不出玩家时关', () => {
  assert.deepEqual([resolveDefaultMoodEnabled('玩家', '玩家'), resolveDefaultMoodEnabled('{{user}}', '玩家'), resolveDefaultMoodEnabled('岚', '玩家'), resolveDefaultMoodEnabled('岚', '')], [false, false, true, false]);
});

test('常态轴：卵方四、精方四、双身份五；未知是 null、文字未明，0 有自己的文字', () => {
  const chat = trio();
  assert.deepEqual(['岚', '霜', '月'].map((name) => getMoodView(chat, name).constant.length), [4, 4, 5]);
  assert.equal(getMoodView(chat, '岚').constant.some((item) => item.key === 'impregnationDesire'), false);
  assert.equal(getMoodView(chat, '霜').constant.some((item) => item.key === 'conceptionDesire'), false);
  setMoodValues(chat, '月', { constant: { conceptionDesire: 0, impregnationDesire: 100 } });
  const items = getMoodView(chat, '月').constant;
  assert.deepEqual([items.find((item) => item.key === 'mastery').text, items.find((item) => item.key === 'conceptionDesire').text], ['未明', '极力避免受孕']);
  ok(chat, 'bsUpdateCharacterStatus', { female: '月', options: { libido: 50 } });
  assert.deepEqual([mood(chat, '月').constant.conceptionDesire, mood(chat, '月').constant.impregnationDesire], [0, 100], '性欲不连动');
  assert.deepEqual(getMoodView(chat, '月').contexts, []);
  assert.equal(getMoodView(chat, '没有'), null);
});

test('手动校正整笔验证：越界、不适用的轴、没怀孕填本胎都不写；null 改回未知；不占当日次数', () => {
  const chat = trio();
  const before = clone(chat);
  for (const input of [{ constant: { mastery: 101 } }, { constant: { mastery: 5, conceptionDesire: 5 } }, { pregnancy: { acceptance: 5 } }, { constant: { mastery: '50' } }]) {
    assert.equal(setMoodValues(chat, '霜', input).applied, false);
  }
  assert.deepEqual(clone(chat), before);
  setMoodValues(chat, '霜', { constant: { mastery: 50 } });
  assert.match(feel(chat, '霜', { mastery: 'slight_increase' }).message, /\+2/);
  setMoodValues(chat, '霜', { constant: { mastery: null } });
  assert.equal(mood(chat, '霜').constant.mastery, null);
});

test('双身份：两项意愿同日各算一次，从哪个入口都共用次数；隔日可再改；性欲与本胎不连动', () => {
  const chat = trio();
  setMoodValues(chat, '月', { constant: { conceptionDesire: 40, impregnationDesire: 40 } });
  feel(chat, '月', { conceptionDesire: 'significant_increase' });
  feel(chat, '月', { impregnationDesire: 'severe_decrease' });
  assert.match(feel(chat, '月', { conceptionDesire: 'severe_increase' }).message, /今天已经变动过/);
  assert.deepEqual([mood(chat, '月').constant.conceptionDesire, mood(chat, '月').constant.impregnationDesire], [45, 30]);
  removeIdentity(chat, '月', 'egg');
  assert.match(feel(chat, '月', { impregnationDesire: 'slight_increase' }).message, /今天已经变动过/, '移除身份不重设次数');
  chat.minutesPassed += DAY;
  feel(chat, '月', { impregnationDesire: 'slight_increase' });
  assert.equal(mood(chat, '月').constant.impregnationDesire, 32);
});

test('关闭：值与指示都不进提示，写入被拒、数值不变；日记与认知照常；重开后原值还在', () => {
  const { ctx, settings, chat } = makeCtx('mood-off');
  const live = chat();
  Object.assign(live, carriers());
  settings.chatStates[ctx.chatId] = live;
  setMoodValues(live, '岚', { constant: { mastery: 61 }, pregnancy: { acceptance: 73 } });
  setMoodValues(live, '霜', { constant: { mastery: 62 } });
  setMoodEnabled(live, '岚', false);
  const payload = buildTrackerPayload(ctx, settings);
  assert.equal(payload.existing_state.岚.profile.psychology, undefined);
  assert.equal(payload.registered_sires.find((item) => item.name === '霜').psychology.constant.mastery.value, 62, '别人照旧');
  assert.match(feel(live, '岚', { mastery: 'slight_increase' }).message, /已关闭/);
  assert.equal(mood(live, '岚').constant.mastery, 61);
  ok(live, 'bsWriteDiary', { female: '岚', time: '初一', content: '照常写' });
  assert.deepEqual([getMoodView(live, '岚').constant, getMoodView(live, '岚').contexts], [[], []]);
  assert.equal(setMoodValues(live, '岚', { constant: { mastery: 1 } }).applied, false);
  setMoodEnabled(live, '月', false); setMoodEnabled(live, '霜', false);
  assert.equal(hasMoodEnabled(live), false);
  const tools = JSON.stringify(getTrackerToolDefinitions(settings, live.characters, live));
  assert.doesNotMatch(tools, /pregnancyEnjoyment|parentalBasis|impregnationDesire/);
  assert.doesNotMatch(buildTrackerSystemPrompt('', null, buildTrackerPayload(ctx, settings)), /\[psychology\]/);
  assert.doesNotMatch(buildMainFlowPrompt(ctx, settings), /孕事接纳|生理掌控/);
  setMoodEnabled(live, '岚', true);
  assert.deepEqual([mood(live, '岚').constant.mastery, mood(live, '岚').pregnancy.acceptance], [61, 73]);
});

test('本胎五轴可以并存高低；与育儿信心、胎儿亲和度不连动；多胎同一组', () => {
  const chat = carriers();
  const affinity = chat.characters.岚.profile.pregnant.fetuses.map((fetus) => fetus.affinity);
  feel(chat, '岚', { acceptance: 90, pregnancyEnjoyment: 10, stance: 5, parentalResponsibility: 95, birthConfidence: 0, confidence: 80 });
  const view = getMoodView(chat, '岚');
  assert.equal(view.contexts.length, 1);
  assert.deepEqual(values(view.contexts[0].items), { acceptance: 90, pregnancyEnjoyment: 10, stance: 5, parentalResponsibility: 95, birthConfidence: 0 });
  assert.deepEqual(chat.characters.岚.profile.pregnant.fetuses.map((fetus) => fetus.affinity), affinity);
  endPregnancy(chat, '岚');
  const after = getMoodView(chat, '岚');
  assert.deepEqual(after.contexts, []);
  assert.deepEqual(after.archives.map((item) => [item.kind, item.outcome, values(item.items).acceptance]), [['self', 'loss', 90]]);
  assert.equal(values(after.constant).confidence, 80, '常态跨胎保留');
});

test('关着时妊娠结束照样封存；不知道自己怀孕就没有本胎情境', () => {
  const chat = carriers();
  setMoodValues(chat, '岚', { pregnancy: { stance: 0 } });
  setMoodEnabled(chat, '岚', false);
  endPregnancy(chat, '岚');
  setMoodEnabled(chat, '岚', true);
  assert.equal(mood(chat, '岚').pregnancy, null);
  assert.equal(mood(chat, '岚').archives.length, 1);
  updatePersonProfile(chat, '月', (profile) => { profile.belief = { pregnancyBelief: 'unaware' }; });
  assert.deepEqual(getMoodView(chat, '月').contexts, []);
  assert.match(feel(chat, '月', { acceptance: 50 }).message, /还不知道怀孕/);
});

test('假孕成真沿用同一组；解除时封存成 pseudo，不算出生', () => {
  const chat = trio();
  ok(chat, 'bsSetMenstrualPhases', { female: '岚', stage: '假孕期' });
  const real = clone(chat);
  setMoodValues(chat, '岚', { pregnancy: { acceptance: 44 } });
  const key = mood(chat, '岚').pregnancy.preg;
  assert.ok(key);
  chat.characters.岚.profile.base.stage = '孕早期';
  Object.assign(chat.characters.岚.profile.pregnant, { pregnancyKey: key, fetuses: [{ embryoId: 1, race: '人类', gender: '女', fathers: '霜', health: 50, weight: 1 }], effectivePregnantDays: 40 });
  ok(chat, 'bsPassedTime', { minute: 5 });
  assert.deepEqual([mood(chat, '岚').pregnancy.acceptance, mood(chat, '岚').pregnancy.preg, mood(chat, '岚').archives.length], [44, key, 0]);
  setMoodValues(real, '岚', { pregnancy: { acceptance: 44 } });
  ok(real, 'bsSetMenstrualPhases', { female: '岚', stage: '月经期' });
  assert.deepEqual(mood(real, '岚').archives.map((item) => item.outcome), ['pseudo']);
});

// ── 亲职心情 ──────────────────────────────────

test('亲职五轴：只知道对方怀孕不建立；给了根据才有；两位对象各算各的，常态不动；不改血缘与认定', () => {
  const chat = carriers();
  assert.deepEqual(getMoodView(chat, '霜').contexts, []);
  ok(chat, 'bsRecordExperience', { female: '霜', subject: '岚', action: 'cognition', time: '某日', method: 'guess', content: '听说她怀孕了' });
  assert.deepEqual(getMoodView(chat, '霜').contexts, []);
  refuse(chat, 'bsRecordExperience', { female: '霜', subject: '岚', action: 'cognition', time: '某日', method: 'guess', content: '听说', psychology: { partnerCare: 100 } }, /parentalBasis/);
  setMoodValues(chat, '霜', { constant: { impregnationDesire: 20 } });
  const fathers = JSON.stringify(chat.characters.岚.profile.pregnant.fetuses.map((fetus) => fetus.fathers));
  assert.equal(feel(chat, '霜', { partnerCare: 100, offspringAnticipation: 0, parentalResponsibility: 80 }, { subject: '岚', parentalBasis: 'claims' }).applied, true);
  assert.equal(feel(chat, '霜', { partnerCare: 0, offspringAnticipation: 100, parentalResponsibility: 10 }, { subject: '月', parentalBasis: 'named' }).applied, true);
  const [lan, yue] = getMoodView(chat, '霜').contexts;
  assert.deepEqual([lan.label, yue.label, lan.kind], ['岚', '月', 'partner']);
  assert.deepEqual([values(lan.items).partnerCare, values(lan.items).offspringAnticipation, values(lan.items).parentalIdentity], [100, 0, null]);
  assert.deepEqual([values(yue.items).partnerCare, values(yue.items).offspringAnticipation], [0, 100]);
  assert.match(feel(chat, '霜', { partnerCare: 'slight_decrease' }, { subject: '岚' }).message, /今天已经变动过/);
  assert.equal(mood(chat, '霜').constant.impregnationDesire, 20);
  assert.equal(JSON.stringify(chat.characters.岚.profile.pregnant.fetuses.map((fetus) => fetus.fathers)), fathers);
  refuse(chat, 'bsRecordExperience', { female: '岚', subject: '月', action: 'cognition', time: '某日', method: 'guess', content: 'x', parentalBasis: 'claims', psychology: { partnerCare: 5 } }, /不是精方/);
});

test('双身份自己怀孕又关注对方：同名的亲职责任同日各自更新，封存互不影响，提示不泄漏结果', () => {
  const { ctx, settings, chat } = makeCtx('parental');
  const live = chat();
  Object.assign(live, carriers());
  settings.chatStates[ctx.chatId] = live;
  assert.equal(feel(live, '月', { parentalResponsibility: 60 }).applied, true);
  assert.equal(feel(live, '月', { parentalResponsibility: 30, partnerCare: 70 }, { subject: '岚', parentalBasis: 'coparent' }).applied, true);
  const view = getMoodView(live, '月');
  assert.deepEqual(view.contexts.map((item) => [item.kind, values(item.items).parentalResponsibility]), [['self', 60], ['partner', 30]]);
  endPregnancy(live, '岚');
  const after = getMoodView(live, '月');
  assert.deepEqual(after.contexts.map((item) => item.kind), ['self']);
  assert.deepEqual(after.archives.map((item) => [item.kind, item.subject, values(item.items).partnerCare]), [['partner', '岚', 70]]);
  assert.doesNotMatch(JSON.stringify(buildTrackerPayload(ctx, settings)), /parentalArchives|"outcome"/);
  ok(live, 'bsPassedTime', { day: 1 });
  assert.equal(getMoodView(live, '月').archives.length, 1, '只封存一次');
});

test('快照与重新读取：亲职心情、当日次数照原样', () => {
  const { ctx, settings, chat } = makeCtx('mood-snap');
  const live = chat();
  Object.assign(live, carriers());
  settings.chatStates[ctx.chatId] = live;
  feel(live, '霜', { partnerCare: 50 }, { subject: '岚', parentalBasis: 'claims' });
  state.recordChatStateSnapshot(ctx, live, { messageCount: 0, reason: 'x' });
  setMoodEnabled(live, '霜', false);
  state.restoreChatStateFromSnapshot(live, live.snapshots.at(-1));
  assert.equal(values(getMoodView(live, '霜').contexts[0].items).partnerCare, 50);
  assert.match(feel(live, '霜', { partnerCare: 'slight_increase' }, { subject: '岚' }).message, /今天已经变动过/);
});

test('重新注册已怀孕的人：未知的轴由模型补，使用者填的盖过模型；关着就完全不收', () => {
  for (const enabled of [true, false]) {
    const chat = state.createEmptyChatState();
    applyRegistryResult(chat, { name: '岚', profile: { base: { stage: '孕中期', race: '人类' }, pregnant: PREGNANT, psychology: { constant: { mastery: 30, autonomy: 40, impregnationDesire: 90 }, pregnancy: { acceptance: 20, stance: 101 } } } },
      { mood: { enabled, constant: { mastery: 0 } } });
    const psy = mood(chat, '岚');
    assert.deepEqual([psy.enabled, psy.constant.mastery, psy.constant.autonomy, psy.constant.impregnationDesire], [enabled, 0, enabled ? 40 : null, null]);
    assert.deepEqual([psy.pregnancy?.acceptance ?? null, psy.pregnancy?.stance ?? null], [enabled ? 20 : null, null]);
  }
});

// ── 事件堆 ────────────────────────────────────

const think = (chat, name, i) => ok(chat, 'bsRecordExperience', { female: name, action: 'cognition', time: `第${i}日`, method: 'guess', content: `想法${i}` });
const readable = (chat, name) => { const profile = getPersonProfile(chat, name); return buildCognitionWindow(profile.cognitionRecords, profile.cognitionSummary, {}).records.map((item) => item.content); };

test('17 条时全部可读、还不整理；第 18 条送前 10 条；写成摘要前原文都在，写成后只剩最近 8 条', () => {
  for (const name of ['岚', '霜', '月']) {
    const chat = trio();
    for (let i = 1; i <= 17; i += 1) think(chat, name, i);
    assert.equal(readable(chat, name).length, 17);
    assert.equal(buildRecordNotesPayload(name, getPersonProfile(chat, name)), null);
    think(chat, name, 18);
    assert.deepEqual(readable(chat, name), Array.from({ length: 18 }, (_, i) => `想法${i + 1}`));
    updatePersonProfile(chat, name, (profile) => {
      const payload = buildRecordNotesPayload(name, profile);
      assert.equal(payload.cognition.folded.length, 10);
      assert.deepEqual(applyRecordNotesResult(profile, payload, { cognition_notes: '前十条的要点' }), ['cognition']);
    });
    assert.deepEqual(readable(chat, name), Array.from({ length: 8 }, (_, i) => `想法${i + 11}`));
  }
});

test('一直整理失败、超过 40 条：原文一条都不丢；恢复后分批结清', () => {
  const chat = trio();
  for (let i = 1; i <= 75; i += 1) think(chat, '霜', i);
  assert.equal(readable(chat, '霜').length, 75);
  for (let round = 0; round < 10; round += 1) {
    updatePersonProfile(chat, '霜', (profile) => {
      const payload = buildRecordNotesPayload('霜', profile);
      if (payload) applyRecordNotesResult(profile, payload, { cognition_notes: `要点${round}` });
    });
    think(chat, '霜', 76 + round);
  }
  const left = readable(chat, '霜');
  assert.equal(left.at(-1), '想法85');
  assert.ok(left.length < 30, `剩 ${left.length} 条`);
  const profile = getPersonProfile(chat, '霜');
  assert.equal(profile.cognitionSummary.count + profile.cognitionRecords.length, 85, '不重复入帐');
});

test('整理请求：纯精方也送、每人一次；关掉心情不影响', async () => {
  const chat = trio();
  setMoodEnabled(chat, '霜', false);
  for (let i = 1; i <= 18; i += 1) { think(chat, '霜', i); think(chat, '月', i); }
  const bodies = mockModel({ cognition_notes: '要点' });
  await summarizePendingRecords({ apiUrl: 'https://example.test/v1', apiKey: 'k', model: 'm' }, chat);
  assert.equal(bodies.length, 2);
  assert.equal(getPersonProfile(chat, '霜').cognitionSummary.notes, '要点');
});
