// 1.7.6 对别人怀孕的看法：有方向、稀疏、同场才送、不外溢到任何人的身体与自己的认知。
import assert from 'node:assert/strict';
import test from 'node:test';

import * as state from '../scripts/state.js';
import { applyToolCall, listPregnancyViews } from '../scripts/tools.js';
import { VIEW_NOTE_LIMIT, normalizePregnancyViews } from '../scripts/pregnancy_views.js';
import { buildMainFlowCuePrompt, buildMainFlowPrompt, buildTrackerPayload } from '../scripts/tracker.js';
import { getViewedPregnancyBelief } from '../scripts/cognition.js';
import { applyRegistryResult } from '../scripts/registry.js';

const P = (chat, name) => chat.characters[name].profile;
const run = (chat, name, args, sourceId = '') => applyToolCall(chat, { name, arguments: args, sourceId });
const view = (chat, female, subject, belief, over = {}) => run(chat, 'bsRecordExperience', { female, subject, action: 'cognition', time: '第一天', method: 'informed', content: `${female}听说了${subject}的事`, ...(belief ? { belief } : {}), ...over });
const viewOf = (chat, holder, subject) => chat.pregnancyViews?.find((item) => item.holder === holder && item.subject === subject);

/** 甲、乙怀孕；丙是两人共同的配偶（卵方或纯精方）；丁是没有关系的卵方 */
function scene({ pureSire = false, names = ['甲', '乙'], id = 'views' } = {}) {
  const ctx = { chatId: id, chat: [{ is_user: false, mes: '入夜。' }], name1: 'user', name2: 'GM', characters: [], extensionSettings: {},
    getCurrentChatId() { return id; }, saveSettings() {}, saveSettingsDebounced() {} };
  const settings = state.getSettings(ctx);
  const chat = state.getChatState(ctx, settings);
  chat.sires = {};
  for (const name of [...names, ...(pureSire ? [] : ['丙']), '丁']) {
    const actor = chat.characters[name] = state.createDefaultFemaleState(name);
    actor.initialized = true;
    actor.profile.base.isHere = true;
    if (!names.includes(name)) { Object.assign(actor.profile.base, { stage: '卵泡期', days: 0 }); continue; }
    actor.profile.experience.marriageMates = ['丙'];
    actor.profile.base.stage = '孕中期';
    Object.assign(actor.profile.pregnant, { pregnancyKey: `孕${name}`, pregnantDays: 155, effectivePregnantDays: 155, fetusesCount: 2,
      fetuses: [1, 2].map((embryoId) => ({ embryoId, race: '人类', fathers: '秘密生父', weight: 1, health: 50, conceivedAtDays: 0 })) });
  }
  if (pureSire) chat.sires.丙 = { name: '丙', race: '人类', age: 30, isHere: true };
  const here = (name, value) => { if (chat.characters[name]) P(chat, name).base.isHere = value; else chat.sires[name].isHere = value; };
  const tracker = () => buildTrackerPayload(ctx, settings, 'manual');
  const rows = () => (tracker().pregnancy_views || []).map((row) => [row.holder, row.subject, row.belief?.pregnancyBelief]);
  const main = (perspective = 'gm') => { settings.narrativePerspective = perspective; const text = buildMainFlowPrompt(ctx, settings); settings.narrativePerspective = 'gm'; return text; };
  return { ctx, settings, chat, here, tracker, rows, main };
}

for (const pureSire of [false, true]) {
  test(`共用配偶（${pureSire ? '纯精方' : '卵方'}）：知甲不等于知乙，也不等于自己怀孕；各看各的胎数`, () => {
    const { chat, rows, main } = scene({ pureSire });
    run(chat, 'bsPassedTime', { minute: 1 });
    rows(); main(); // 第一次组提示词会补齐血统，先补好再比
    const before = JSON.stringify([P(chat, '甲'), P(chat, '乙'), chat.characters.丙, chat.sires.丙]);
    assert.equal(view(chat, '丙', '甲', { pregnancyBelief: 'convinced', fetusCount: 1 }).applied, true);
    assert.deepEqual(rows(), [['丙', '甲', 'convinced']]);
    assert.equal(getViewedPregnancyBelief(chat, '丙', '乙'), '');
    const text = main();
    assert.match(text, /在场角色对他人怀孕的看法/);
    assert.match(text, /"holder":"丙","subject":"甲"/);
    assert.doesNotMatch(text, /"holder":"丙","subject":"乙"/);
    assert.equal(P(chat, '甲').belief, undefined, '甲自己没有因此知道');
    if (!pureSire) assert.equal(P(chat, '丙').belief, undefined, '丙没有因此以为自己怀孕');
    view(chat, '丙', '乙', { pregnancyBelief: 'denied' });
    assert.deepEqual(rows().sort(), [['丙', '乙', 'denied'], ['丙', '甲', 'convinced']].sort());
    const strip = (text2) => text2.replace(/"(reproductiveOperations|updatedAt)":[^,}]*/g, '');
    const now = JSON.stringify([P(chat, '甲'), P(chat, '乙'), chat.characters.丙, chat.sires.丙]);
    assert.equal(strip(now), strip(before), '身体、心理、护理、真实胎父与自己的认知都没动');
  });
}

test('四种同场组合：只有两人都在场才送，三条路径一致；离场照存，重逢又看得到', () => {
  const { chat, here, rows, main, tracker } = scene();
  view(chat, '丙', '甲', { pregnancyBelief: 'suspected', fetusCount: 3 }, { content: '丙在门外偷听到的独特句子' });
  for (const [a, b] of [[true, true], [true, false], [false, true], [false, false], [true, true]]) {
    here('丙', a); here('甲', b);
    const seen = a && b;
    assert.equal(rows().length, seen ? 1 : 0);
    for (const text of [JSON.stringify(tracker()), main('gm'), main('character')]) assert.equal(text.includes('丙在门外偷听到的独特句子'), seen, `${a} ${b}`);
  }
  assert.equal(viewOf(chat, '丙', '甲').belief.fetusCount, 3);
});

test('相互怀孕：两个方向与各自对自己的认知四份分开', () => {
  const { chat, rows } = scene();
  view(chat, '甲', '乙', { pregnancyBelief: 'convinced', fetusCount: 1 });
  view(chat, '乙', '甲', { pregnancyBelief: 'suspected' });
  run(chat, 'bsRecordExperience', { female: '甲', subject: '甲', action: 'cognition', time: '一', method: 'guess', content: '甲想到自己', belief: { pregnancyBelief: 'denied' } });
  assert.equal(P(chat, '甲').belief.pregnancyBelief, 'denied', 'subject 写自己就是本人的认知');
  assert.equal(P(chat, '乙').belief, undefined);
  assert.deepEqual(rows().sort(), [['乙', '甲', 'suspected'], ['甲', '乙', 'convinced']].sort());
});

test('没有关系的已注册角色也能持有；错的看法照记：对方没怀孕也行，之后真怀孕不会自动变对', () => {
  const { chat, rows } = scene();
  assert.equal(view(chat, '丁', '丙', { pregnancyBelief: 'convinced', gestationDays: 60, fetuses: [{ gender: '女', father: '甲' }] }).applied, true);
  assert.deepEqual(rows(), [['丁', '丙', 'convinced']]);
  assert.equal(chat.couvade, undefined, '没有关系不会伴孕');
  run(chat, 'bsPassedTime', { day: 2 });
  assert.ok(Math.abs(viewOf(chat, '丁', '丙').belief.gestationDays - 62) < 1e-6);
});

test('参数：不开放的栏位、未知的人、别名都拒绝；对胎父的看法不动她的认定；同一来源只记一次', () => {
  const { chat } = scene();
  const before = JSON.stringify(chat.pregnancyViews ?? null);
  for (const [belief, over] of [[{ cycle: '晚了' }], [{ laborBelief: 'x' }], [{ gestationSpeed: 2 }], [{ pregnancyBelief: 'x' }], [{ fetuses: [{ fetusIndex: 9 }] }],
    [null, { psychology: { axis: 'desire', change: 'slight_increase' } }], [null, { character: '丁' }], [null, { subject: '无此人' }], [null, { female: '无此人' }], [null, { time: '' }], [null, { method: '听说' }]]) {
    assert.equal(view(chat, '丙', '甲', belief, over).applied, false, JSON.stringify([belief, over]));
  }
  assert.equal(JSON.stringify(chat.pregnancyViews ?? null), before);
  assert.equal(view(chat, '丙', '甲', { pregnancyBelief: 'convinced', fetuses: [{ fetusIndex: 1, father: '丙' }] }).applied, true);
  assert.ok(!P(chat, '甲').pregnant.fetuses[1].selectedFather);
  run(chat, 'bsRecordExperience', { female: '甲', action: 'claim', time: '一', fetusIndex: 1, selectedFather: '乙', content: '甲认定乙' });
  assert.equal(viewOf(chat, '丙', '甲').belief.fetuses[0].father, '丙');
  view(chat, '丙', '乙', null, {});
  const args = { female: '丙', subject: '甲', action: 'cognition', time: '一', method: 'informed', content: '同一则' };
  assert.equal(run(chat, 'bsRecordExperience', args, 'm3:1').applied, true);
  assert.equal(run(chat, 'bsRecordExperience', args, 'm3:1').applied, false);
});

test('钉选与摘要照对象隔开：对甲写再多，不挤掉也不混进对乙与持有人自己的纪录', () => {
  const { chat, settings, tracker } = scene();
  chat.reproductiveSettings = { ...(chat.reproductiveSettings || {}), cognitionLimit: 5 };
  void settings;
  view(chat, '丙', '乙', { pregnancyBelief: 'suspected' }, { content: '乙专属的钉选', pin: true });
  view(chat, '丙', '乙', null, { content: '乙后来的闲话' });
  run(chat, 'bsRecordExperience', { female: '丙', action: 'cognition', time: '一', method: 'guess', content: '丙想着自己' });
  for (let i = 0; i < 150; i += 1) view(chat, '丙', '甲', null, { content: `甲的第${i}件事` });
  assert.deepEqual(viewOf(chat, '丙', '乙').cognitionRecords.map((item) => item.content), ['乙专属的钉选', '乙后来的闲话']);
  assert.deepEqual(P(chat, '丙').cognitionRecords.map((item) => item.content), ['丙想着自己']);
  const about = viewOf(chat, '丙', '甲');
  assert.ok(about.cognitionRecords.length < 150 && about.cognitionSummary, '自己压缩自己的堆');
  assert.equal(about.cognitionSummary.pending, undefined);
  assert.doesNotMatch(JSON.stringify(about), /乙专属/);
  const rows = tracker().pregnancy_views;
  assert.equal(rows.find((row) => row.subject === '乙').note, '乙专属的钉选', '钉选优先');
  assert.equal(rows.find((row) => row.subject === '甲').note, '甲的第149件事');
});

test('换期：结束只标陈旧不替他知道；换一次妊娠旧看法封存，不套到新的一胎', () => {
  const { chat } = scene();
  view(chat, '丙', '甲', { pregnancyBelief: 'convinced', fetusCount: 2, fetuses: [{ fetusIndex: 0, gender: '男' }] });
  Object.assign(P(chat, '甲').pregnant, { fetuses: [], fetusesCount: 0, pregnantDays: 0 });
  P(chat, '甲').base.stage = '卵泡期';
  run(chat, 'bsPassedTime', { hour: 1 });
  assert.equal(viewOf(chat, '丙', '甲').belief.pregnancyBelief, 'convinced');
  assert.equal(viewOf(chat, '丙', '甲').belief.stale, true);
  Object.assign(P(chat, '甲').pregnant, { pregnancyKey: '新的一胎', fetusesCount: 1, pregnantDays: 60, effectivePregnantDays: 60, fetuses: [{ embryoId: 1, race: '人类', weight: 1, health: 50, conceivedAtDays: 0 }] });
  P(chat, '甲').base.stage = '孕早期';
  run(chat, 'bsPassedTime', { hour: 1 });
  const next = viewOf(chat, '丙', '甲');
  assert.equal(next.belief, undefined);
  assert.match(next.cognitionRecords.at(-1).content, /到此为止.*以为有 2 胎/);
});

test('快照、存档与旧档：随楼层还原、读回来正规化、没有这份资料的旧快照清掉；离开名单就收走', () => {
  const { ctx, chat, settings } = scene();
  const old = state.recordChatStateSnapshot(ctx, chat);
  view(chat, '丙', '甲', { pregnancyBelief: 'suspected' });
  const snapshot = structuredClone(state.recordChatStateSnapshot(ctx, chat));
  view(chat, '丙', '甲', { pregnancyBelief: 'convinced' });
  view(chat, '丙', '乙', { pregnancyBelief: 'convinced' });
  state.restoreChatStateFromSnapshot(chat, snapshot);
  assert.deepEqual(chat.pregnancyViews.map((item) => [item.subject, item.belief.pregnancyBelief]), [['甲', 'suspected']]);
  chat.pregnancyViews.push({ holder: '丙', subject: '丙', belief: { pregnancyBelief: 'convinced' } }, { holder: '丙', subject: '甲', belief: {} }, null, { holder: '丙', subject: '乙', belief: { cycle: '不开放' } });
  assert.equal(state.getChatState(ctx, settings).pregnancyViews.length, 1);
  delete chat.characters.丙;
  run(chat, 'bsPassedTime', { hour: 1 });
  assert.equal(chat.pregnancyViews, undefined);
  state.restoreChatStateFromSnapshot(chat, old);
  assert.equal(chat.pregnancyViews, undefined);
});

test('配偶：明写看法优先，两边不重复送；相信才伴孕，否认就停；关掉伴孕认知还在、照样送', () => {
  const { chat, settings, tracker, main } = scene();
  run(chat, 'bsRecordExperience', { female: '甲', action: 'companion', partner: '丙', time: '一', content: '写明', bond: { knows: true, livingTogether: true, empathyPact: true } });
  assert.deepEqual(tracker().pregnancy_companions, [{ pregnant: '甲', partner: '丙', knows: true, livingTogether: true, empathyPact: true }]);
  view(chat, '丙', '甲', { pregnancyBelief: 'convinced', fetusCount: 1 });
  assert.deepEqual(tracker().pregnancy_companions, [{ pregnant: '甲', partner: '丙', livingTogether: true, empathyPact: true }], '知情不送两份');
  assert.equal((main().match(/"holder":"丙"/g) || []).length, 1);
  assert.doesNotMatch(main(), /"partner":"丙","knows"/);
  /** 一天天过，看这段时间有没有长出新的反应 */
  const fresh = (days) => { let seen = 0; for (let i = 0; i < days; i += 1) { const from = chat.minutesPassed; run(chat, 'bsPassedTime', { day: 1 }); seen += chat.couvade.reactions.filter((item) => item.since >= from).length; } return seen; };
  assert.ok(fresh(40) > 0, '相信就会伴孕');
  settings.couvadeEnabled = false;
  const off = tracker();
  assert.equal(off.pregnancy_companions, undefined);
  assert.equal(off.pregnancy_views[0].belief.pregnancyBelief, 'convinced');
  assert.equal(view(chat, '丙', '甲', { pregnancyBelief: 'denied' }).applied, true, '关掉伴孕照样能记');
  settings.couvadeEnabled = true;
  tracker();
  assert.equal(fresh(40), 0, '不相信就不再新增');
  run(chat, 'bsRecordExperience', { female: '甲', action: 'companion', partner: '丙', time: '二', content: '丙终于信了', bond: { knows: true } });
  assert.equal(getViewedPregnancyBelief(chat, '丙', '甲'), 'convinced', '晚写的 companion 不留下矛盾的两份');
});

test('角色视角：只给看法，不给陈旧标记，也不说破谁「没想到」；companion 写过的知情照给', () => {
  const { chat, main } = scene();
  view(chat, '丙', '甲', { pregnancyBelief: 'unaware' }, { content: '丙没注意到甲的肚子' });
  view(chat, '丁', '甲', { pregnancyBelief: 'convinced', fetusCount: 1 });
  viewOf(chat, '丁', '甲').belief.stale = true;
  run(chat, 'bsRecordExperience', { female: '乙', action: 'companion', partner: '丙', time: '一', content: '写明', bond: { knows: true } });
  const text = main('character');
  assert.doesNotMatch(text, /丙没注意到/);
  assert.doesNotMatch(text, /"stale":true|秘密生父/);
  assert.match(text, /"holder":"丁","subject":"甲"/);
  assert.match(text, /"holder":"丙","subject":"乙"/);
  assert.match(main('gm'), /丙没注意到/);
});

test('低 token：十人互婚都怀孕、只有两人在场，写满九十个方向也只送这两人的；没写过的完全不占字', () => {
  const names = Array.from({ length: 10 }, (_, i) => `角色${i}号`);
  const { chat, here, tracker, main } = scene({ names });
  for (const name of names) P(chat, name).experience.marriageMates = names.filter((other) => other !== name);
  here('丙', false); here('丁', false);
  for (const name of names.slice(2)) here(name, false);
  assert.equal(tracker().pregnancy_views, undefined);
  assert.equal(tracker().pregnancy_companions, undefined);
  const bare = main().length;
  view(chat, names[0], names[1], { pregnancyBelief: 'convinced' });
  assert.equal(tracker().pregnancy_views.length, 1);
  assert.ok(main().length - bare < 400, String(main().length - bare));
  for (const a of names) for (const b of names) if (a !== b) view(chat, a, b, { pregnancyBelief: 'suspected' });
  assert.equal(chat.pregnancyViews.length, 90);
  assert.equal(tracker().pregnancy_views.length, 2);
  for (const name of names) here(name, true);
  assert.equal(tracker().pregnancy_views.length, 20, '全员在场也有上限');
});

test('导演：伴孕来源离场不点名、不提有人怀孕', () => {
  const { ctx, settings, chat, here } = scene();
  chat.narrativeCues = ['伴孕：丙跟着怀孕的甲起了反应：跟着反胃（丙自己的体感，一笔即可）'];
  assert.match(buildMainFlowCuePrompt(ctx, settings), /怀孕的甲/);
  here('甲', false);
  for (const perspective of ['gm', 'character']) {
    settings.narrativePerspective = perspective;
    const text = buildMainFlowCuePrompt(ctx, settings);
    assert.match(text, /丙[^\n]*反胃/);
    assert.doesNotMatch(text, /甲|怀孕的/);
  }
  here('丙', false);
  assert.doesNotMatch(buildMainFlowCuePrompt(ctx, settings), /反胃/);
});

test('重新注册重编胎儿号：自己与别人的主观胎儿都断开关联，看法本身留着', () => {
  const { chat } = scene();
  P(chat, '甲').belief = { pregnancyBelief: 'convinced', fetuses: [{ id: 'b1', embryoId: 1, gender: '男' }] };
  view(chat, '丙', '甲', { pregnancyBelief: 'convinced', fetuses: [{ fetusIndex: 0, gender: '女' }] });
  applyRegistryResult(chat, { name: '甲', profile: { base: { race: '人类', age: 25, stage: '孕中期' }, pregnant: { pregnantDays: 155, fetuses: [{ race: '人类', gender: '男', fathers: '丙' }] } } });
  assert.deepEqual(P(chat, '甲').belief.fetuses, [{ id: 'b1', gender: '男' }]);
  assert.deepEqual(viewOf(chat, '丙', '甲').belief.fetuses, [{ id: 'b1', gender: '女' }]);
});

const swapPregnancy = (chat, name, key) => { P(chat, name).pregnant.pregnancyKey = key; };

test('换了一胎：上一胎的钉选与封存句只留在历史，不当成目前的备注；旧档没有标记也一样', () => {
  const { chat, tracker, main } = scene();
  view(chat, '丙', '甲', { pregnancyBelief: 'convinced', fetusCount: 2 }, { content: '上一胎的秘密', pin: true });
  swapPregnancy(chat, '甲', '新的一胎');
  const texts = () => [JSON.stringify(tracker().pregnancy_views || []), main('gm'), main('character')];
  for (const text of texts()) assert.doesNotMatch(text, /上一胎的秘密/, '还没有工具对齐以前也不冒充');
  run(chat, 'bsPassedTime', { hour: 1 });
  for (const text of texts()) assert.doesNotMatch(text, /上一胎的秘密|到此为止/);
  assert.equal(tracker().pregnancy_views, undefined, '新的一胎还没有看法就没有这一行');
  view(chat, '丙', '甲', { pregnancyBelief: 'convinced', fetusCount: 1 }, { content: '这次听说是一胎' });
  assert.equal(tracker().pregnancy_views[0].note, '这次听说是一胎');
  const records = viewOf(chat, '丙', '甲').cognitionRecords;
  assert.ok(records.some((item) => item.content === '上一胎的秘密' && item.pin === true), '历史与钉选照留');
  // 旧档：没有 past 标记，靠封存句划界
  for (const record of records) delete record.past;
  const loaded = normalizePregnancyViews(structuredClone(chat.pregnancyViews));
  assert.deepEqual(loaded[0].cognitionRecords.map((item) => item.past === true), [true, true, false]);
  chat.pregnancyViews = loaded;
  assert.equal(tracker().pregnancy_views[0].note, '这次听说是一胎');
});

test('换了一胎：只有纪录、没有 belief 可封存时也要划清；角色自己写的同样句子不当成封存', () => {
  const { chat, tracker } = scene();
  view(chat, '丙', '甲', null, { content: '只写了一句的旧事', pin: true });
  swapPregnancy(chat, '甲', '新的一胎');
  run(chat, 'bsPassedTime', { hour: 1 });
  view(chat, '丙', '甲', null, { content: '先前对甲怀孕的看法到此为止：丙自己这么说' });
  assert.equal(tracker().pregnancy_views[0].note, '先前对甲怀孕的看法到此为止：丙自己这么说');
  const loaded = normalizePregnancyViews(structuredClone(chat.pregnancyViews));
  assert.deepEqual(loaded[0].cognitionRecords.map((item) => item.past === true), [true, false]);
});

test('角色视角：companion 知情与同方向的局部看法并成一行；明写不信或没想到时不被盖掉', () => {
  const { chat } = scene();
  const know = () => run(chat, 'bsRecordExperience', { female: '甲', action: 'companion', partner: '丙', time: '一', content: '写明', bond: { knows: true } });
  know();
  view(chat, '丙', '甲', { fetusCount: 1 }, { content: '丙听说只有一胎' });
  assert.deepEqual(listPregnancyViews(chat, 'character'), [{ holder: '丙', subject: '甲', belief: { fetusCount: 1, pregnancyBelief: 'convinced' }, note: '丙听说只有一胎' }]);
  view(chat, '丙', '甲', { pregnancyBelief: 'denied' });
  assert.deepEqual(listPregnancyViews(chat, 'character').map((row) => row.belief.pregnancyBelief), ['denied']);
  view(chat, '丙', '甲', { pregnancyBelief: 'unaware' });
  assert.deepEqual(listPregnancyViews(chat, 'character'), []);
});

test('过长的备注整条不摘，不留下意思相反的半句；belief 照送，存档是全文', () => {
  const { chat, tracker, main } = scene();
  const long = `${'丙到处说甲怀了双胞胎。'.repeat(20)}后来才知道全是假的。`;
  view(chat, '丙', '甲', { pregnancyBelief: 'denied' }, { content: long });
  for (const text of [JSON.stringify(tracker().pregnancy_views), main('gm'), main('character')]) {
    assert.doesNotMatch(text, /怀了双胞胎|全是假的/);
    assert.match(text, /"pregnancyBelief":"denied"/);
    assert.match(text, /以 belief 为准/);
  }
  assert.equal(viewOf(chat, '丙', '甲').cognitionRecords.at(-1).content, long);
  const edge = '字'.repeat(VIEW_NOTE_LIMIT);
  view(chat, '丙', '甲', null, { content: edge });
  assert.equal(tracker().pregnancy_views[0].note, edge, '刚好到上限照送全文');
});
