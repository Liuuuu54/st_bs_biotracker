// 1.8.3 §7：长时间的认知堆与胎儿事件堆——十条一批、失败积压、部分成功、重试、过期回包、等待期间新增、视角与双身份
import assert from 'node:assert/strict';
import test, { afterEach } from 'node:test';
import * as state from '../scripts/state.js';
import { buildCognitionWindow, buildFetalEventWindow, RECORD_NOTES_PENDING_CAP } from '../scripts/fetal_health.js';
import { getPersonProfile, removeIdentity, updatePersonProfile } from '../scripts/person.js';
import { applyRecordNotesResult, buildRecordNotesPayload, summarizePendingRecords } from '../scripts/record_notes.js';
import { buildMainFlowPrompt, buildTrackerPayload } from '../scripts/tracker.js';
import { DAY, addEgg, addSire, clone, loadSample, makeCtx, ok, trio } from './helpers_183.mjs';

const REAL_FETCH = globalThis.fetch;
afterEach(() => { globalThis.fetch = REAL_FETCH; delete globalThis.SillyTavern; });

const API = { apiUrl: 'https://example.test/v1', apiKey: 'k', model: 'm' };
const think = (chat, name, i, extra = {}) => ok(chat, 'bsRecordExperience', { female: name, action: 'cognition', time: `第${i}日`, method: 'guess', content: `想法${i}。`, ...extra });
const happen = (chat, i, extra = {}) => { ok(chat, 'bsFetalEvent', { female: '月', time: `第${i}日`, kind: 'bonding', change: 'slight_increase', content: `胎事${i}。`, ...extra }); chat.minutesPassed += 8 * DAY; };
const cognition = (chat, name) => { const profile = getPersonProfile(chat, name); return buildCognitionWindow(profile.cognitionRecords, profile.cognitionSummary, {}); };
const thoughts = (chat, name) => cognition(chat, name).records.map((item) => item.content);
const fetal = (chat) => buildFetalEventWindow(chat.characters.月.profile.pregnant, {}, { minutesPassed: chat.minutesPassed });
const range = (from, to, text) => Array.from({ length: to - from + 1 }, (_, i) => `${text}${from + i}。`);
const once = (list) => assert.equal(new Set(list).size, list.length, '同一条列了两次');
/** 月＝双身份、怀着两胎（第二胎她还不知道）；霜＝纯精方 */
function setup() {
  const chat = state.createEmptyChatState();
  addEgg(chat, '月', { stage: '孕中期' }, { pregnant: { pregnantDays: 100, fetuses: [{ race: '人类', gender: '女', fathers: '霜' }, { race: '人类', gender: '男', fathers: '霜' }] } });
  addSire(chat, '月');
  addSire(chat, '霜');
  return chat;
}
/** 每次请求照 reply(送出的内容) 回；回传收到的内容 */
function relay(reply) {
  const sent = [];
  globalThis.fetch = async (_url, init) => {
    const user = JSON.parse(JSON.parse(init.body).messages.find((item) => item.role === 'user').content);
    sent.push(user);
    const content = await reply(user, sent.length);
    return { ok: true, status: 200, async text() { return JSON.stringify({ choices: [{ message: { content: JSON.stringify(content) } }] }); } };
  };
  return sent;
}

test('只有一堆成功：另一堆原文照留，下一轮不必再凑十条就重送；成功后摘要加窗口，不重复', async () => {
  const chat = setup();
  for (let i = 1; i <= 18; i += 1) { think(chat, '月', i); happen(chat, i); }
  const sent = relay((_user, round) => (round === 1 ? { cognition_notes: '认知要点' } : { fetal_event_notes: '胎事要点', cognition_notes: '不该用到' }));
  await summarizePendingRecords(API, chat);
  assert.deepEqual([sent.length, sent[0].cognition.folded.length, sent[0].fetal_events.folded.length], [1, 10, 10]);
  assert.deepEqual(thoughts(chat, '月'), range(11, 18, '想法'));
  assert.match(cognition(chat, '月').earlier, /^更早 10 条.*要点：认知要点$/);
  assert.deepEqual(fetal(chat).events.map((item) => item.content), range(1, 18, '胎事'));
  assert.equal(fetal(chat).earlier, undefined, '没整理成功的不算摘要');
  await summarizePendingRecords(API, chat);
  assert.deepEqual([sent.length, sent[1].cognition, sent[1].fetal_events.folded.length], [2, undefined, 10]);
  assert.deepEqual(fetal(chat).events.map((item) => item.content), range(11, 18, '胎事'));
  assert.match(fetal(chat).earlier, /^更早 10 条.*要点：胎事要点$/);
  assert.match(cognition(chat, '月').earlier, /认知要点/);
  await summarizePendingRecords(API, chat);
  assert.equal(sent.length, 2, '没有待整理就不送');
});

test('两堆一直失败到 65 条：原文都读得到、不重复、照先后；恢复后分批结清，总数不变', async () => {
  const chat = setup();
  const failed = relay(() => ({}));
  for (let i = 1; i <= 65; i += 1) {
    think(chat, '月', i); think(chat, '霜', i); happen(chat, i);
    if (i % 13 === 0) await summarizePendingRecords(API, chat);
  }
  assert.ok(failed.length >= 8);
  const intact = (state_) => {
    for (const name of ['月', '霜']) assert.deepEqual(thoughts(state_, name), range(1, 65, '想法'));
    assert.deepEqual(fetal(state_).events.map((item) => item.content), range(1, 65, '胎事'));
  };
  intact(chat);
  const pregnant = chat.characters.月.profile.pregnant;
  assert.deepEqual([pregnant.fetalEventSummary.pending.length, chat.sires.霜.profile.cognitionSummary.pending.length], [RECORD_NOTES_PENDING_CAP, RECORD_NOTES_PENDING_CAP]);
  // 存读档、还原快照后也一样
  const loaded = loadSample(chat);
  state.recordChatStateSnapshot(loaded.ctx, loaded.state, { messageCount: 0, reason: 'x' });
  loaded.state.sires.霜.profile.cognitionRecords = [];
  delete loaded.state.sires.霜.profile.cognitionSummary;
  state.restoreChatStateFromSnapshot(loaded.state, loaded.state.snapshots.at(-1));
  intact(loaded.state);
  const live = loaded.state;
  const sent = relay((user) => ({ cognition_notes: `认知到${user.cognition?.folded.at(-1).time}`, fetal_event_notes: `胎事到${user.fetal_events?.folded.at(-1).time}` }));
  for (let i = 66; i <= 75; i += 1) { think(live, '月', i); think(live, '霜', i); happen(live, i); await summarizePendingRecords(API, live); }
  for (const [list, summary, text] of [
    ...['月', '霜'].map((name) => [thoughts(live, name), getPersonProfile(live, name).cognitionSummary, '想法']),
    [fetal(live).events.map((item) => item.content), live.characters.月.profile.pregnant.fetalEventSummary, '胎事'],
  ]) {
    once(list);
    assert.ok(list.length < 18, `${text}剩 ${list.length}`);
    assert.deepEqual(list, range(76 - list.length, 75, text), '留下的是最新的一段');
    assert.equal(summary.count - (summary.pending?.length || 0) + list.length, 75);
  }
  const folded = sent.filter((user) => user.target_character === '霜').flatMap((user) => user.cognition.folded.map((item) => item.content));
  once(folded);
  assert.equal(sent[0].cognition.folded.length, 40);
});

test('空回包、格式不对：两堆都不动', async () => {
  for (const bad of [{}, { cognition_notes: '', fetal_event_notes: '  ' }, { cognition_notes: ['甲'], fetal_event_notes: null }]) {
    const chat = setup();
    for (let i = 1; i <= 18; i += 1) { think(chat, '月', i); happen(chat, i); }
    const before = clone(chat);
    relay(() => bad);
    await summarizePendingRecords(API, chat);
    assert.deepEqual(clone(chat), before);
  }
});

test('等待期间新增、换了要点、换了聊天：只结清送出去的那一批，过期的不写', async () => {
  const chat = setup();
  for (let i = 1; i <= 18; i += 1) think(chat, '霜', i);
  let extra = 18;
  relay(() => { for (; extra < 29; extra += 1) think(chat, '霜', extra + 1); return { cognition_notes: '第一批' }; });
  await summarizePendingRecords(API, chat);
  assert.deepEqual(thoughts(chat, '霜'), range(11, 29, '想法'), '等待时又排进去的一批还在');
  // 同一份送出内容回来两次：第二次已经过期，即使剩下的几条字面相同也不能清
  const twin = setup();
  for (let i = 0; i < 28; i += 1) ok(twin, 'bsRecordExperience', { female: '霜', action: 'cognition', time: '某日', method: 'guess', content: '又想起那件事' });
  updatePersonProfile(twin, '霜', (profile) => {
    const payload = buildRecordNotesPayload('霜', profile);
    const half = { ...payload, cognition: { ...payload.cognition, folded: payload.cognition.folded.slice(0, 10) } };
    assert.deepEqual(applyRecordNotesResult(profile, half, { cognition_notes: '甲' }), ['cognition']);
    assert.deepEqual(applyRecordNotesResult(profile, half, { cognition_notes: '乙' }), []);
    assert.equal(profile.cognitionSummary.notes, '甲');
  });
  assert.equal(thoughts(twin, '霜').length, 18);
  // 换了聊天或楼层：整份作废
  const stale = setup();
  for (let i = 1; i <= 18; i += 1) think(stale, '霜', i);
  const before = clone(stale);
  relay(() => ({ cognition_notes: '别的聊天' }));
  await summarizePendingRecords(API, stale, () => false);
  assert.deepEqual(clone(stale), before);
});

test('等待期间移除卵方身份、妊娠结束：认知照样结清到精方那份；旧胎的要点不写进新的一胎', async () => {
  const chat = setup();
  for (let i = 1; i <= 18; i += 1) { think(chat, '月', i); happen(chat, i); }
  relay(() => { removeIdentity(chat, '月', 'egg'); return { cognition_notes: '要点', fetal_event_notes: '旧胎' }; });
  await summarizePendingRecords(API, chat);
  assert.deepEqual([chat.characters.月, thoughts(chat, '月').length], [undefined, 8]);
  assert.match(cognition(chat, '月').earlier, /要点/);
  const next = setup();
  for (let i = 1; i <= 18; i += 1) happen(next, i);
  relay(() => { ok(next, 'bsAbortion', { female: '月', purpose: 'termination' }); return { fetal_event_notes: '旧胎' }; });
  await summarizePendingRecords(API, next);
  assert.equal(next.characters.月.profile.pregnant.fetalEventSummary, undefined);
});

test('钉选不进整理；不同人、不同堆不合算门槛；近七天的胎儿事件不提前整理', () => {
  const chat = setup();
  think(chat, '月', 0, { pin: true });
  for (let i = 1; i <= 17; i += 1) think(chat, '月', i);
  for (let i = 1; i <= 9; i += 1) { think(chat, '霜', i); happen(chat, i); }
  for (const name of ['月', '霜']) assert.equal(buildRecordNotesPayload(name, getPersonProfile(chat, name)), null);
  think(chat, '月', 18);
  const payload = buildRecordNotesPayload('月', getPersonProfile(chat, '月'));
  assert.deepEqual([payload.cognition.folded.map((item) => item.content), payload.fetal_events], [range(1, 10, '想法'), undefined]);
  assert.equal(thoughts(chat, '月')[0], '想法0。');
  const dense = setup();
  for (let i = 1; i <= 30; i += 1) { ok(dense, 'bsFetalEvent', { female: '月', time: `第${i}日`, kind: 'bonding', change: 'slight_increase', content: `胎事${i}。` }); dense.minutesPassed += 60; }
  assert.equal(buildRecordNotesPayload('月', getPersonProfile(dense, '月')), null);
  assert.equal(fetal(dense).events.length, 30);
});

test('双身份：两个入口记同一堆，提示里每条一次；整理一次；拆开与补回都不重复', async () => {
  const { ctx, settings, chat: load } = makeCtx('pile-dual');
  settings.chatStates[ctx.chatId] = setup();
  const chat = load();
  for (let i = 1; i <= 25; i += 1) think(chat, '月', i);
  for (const prompt of [JSON.stringify(buildTrackerPayload(ctx, settings)), String(buildMainFlowPrompt(ctx, settings))]) {
    for (const text of range(1, 25, '想法')) assert.ok(prompt.split(text).length <= 2, `${text}出现多次`);
  }
  const tracked = JSON.stringify(buildTrackerPayload(ctx, settings));
  for (const text of range(1, 25, '想法')) assert.ok(tracked.includes(text), text);
  const sent = relay(() => ({ cognition_notes: '要点' }));
  await summarizePendingRecords(API, chat);
  assert.equal(sent.length, 1);
  const before = thoughts(chat, '月');
  removeIdentity(chat, '月', 'egg');
  assert.deepEqual(thoughts(chat, '月'), before);
  addEgg(chat, '月');
  assert.deepEqual(thoughts(chat, '月'), before);
  assert.match(cognition(chat, '月').earlier, /要点/);
});

test('视角：还没揭晓的那一胎不编号；别人的认知与胎儿事件不混进来；角色视角不给事件堆', () => {
  const { ctx, settings, chat: load } = makeCtx('pile-view');
  settings.chatStates[ctx.chatId] = setup();
  const chat = load();
  Object.assign(chat.characters.月.profile.pregnant.fetuses[1], { superfetation: true, knownToCharacter: false, revealed: false });
  for (let i = 1; i <= 18; i += 1) { think(chat, '月', i); happen(chat, i, { fetusIndex: 0 }); }
  think(chat, '霜', 99);
  const payload = buildRecordNotesPayload('月', chat.characters.月.profile);
  assert.deepEqual([...new Set(payload.fetal_events.folded.map((item) => item.target))], ['第1胎']);
  assert.doesNotMatch(JSON.stringify(payload), /想法99/);
  assert.equal(buildRecordNotesPayload('霜', getPersonProfile(chat, '霜')), null);
  assert.doesNotMatch(JSON.stringify(getPersonProfile(chat, '霜')), /胎事/);
  settings.narrativePerspective = 'character';
  assert.doesNotMatch(String(buildMainFlowPrompt(ctx, settings)), /胎事/);
});

test('整理不再加一次心情：摘要前后数值与当日次数相同', async () => {
  const chat = trio();
  think(chat, '霜', 1, { psychology: { confidence: 40 } });
  for (let i = 2; i <= 18; i += 1) think(chat, '霜', i);
  const before = clone(getPersonProfile(chat, '霜').psychology);
  relay(() => ({ cognition_notes: '要点' }));
  await summarizePendingRecords(API, chat);
  assert.deepEqual(clone(getPersonProfile(chat, '霜').psychology), before);
});
