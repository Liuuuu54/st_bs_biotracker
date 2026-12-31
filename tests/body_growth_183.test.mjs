// 1.8.3 体格数值、季度成长、身体转化、外观页
import assert from 'node:assert/strict';
import test, { afterEach } from 'node:test';
import * as state from '../scripts/state.js';
import { applyAppearance, getAppearanceDraft, previewAppearance } from '../scripts/appearance.js';
import { normalizeCalendar, setCalendarProvider } from '../scripts/calendar.js';
import { getGrowthAvailability, getGrowthWindow } from '../scripts/growth_season.js';
import { getAbdomenDefinition, getAbdomenRetention, getBodyBaseline, getBuildText, getFrameText, getMuscleDefinition, getMuscleText, getShowingFactor } from '../scripts/maternal_body.js';
import { getPersonProfile, removeIdentity } from '../scripts/person.js';
import { getCurrentBody, TOOL_DEFINITIONS } from '../scripts/tools.js';
import { DAY, addEgg, call, clone, makeCtx, near, ok, refuse, trio } from './helpers_183.mjs';

afterEach(() => { setCalendarProvider(null); delete globalThis.SillyTavern; });
const grow = (extra) => ({ time: '某日', reason: '这一季的变化', ...extra });
const cal = (raw) => normalizeCalendar({ mode: 'custom', months: Array.from({ length: 12 }, (_, i) => ({ name: `${i + 1}月`, days: 30 })), start: { year: 1, month: 1, day: 1, hour: 0 }, ...raw });

test('缺值照体格预设，0 与小数是有效值，肌肉量不看活力', () => {
  const pick = ({ physique, frame, muscle, build, bust, hip }) => [physique, frame, muscle, build, bust, hip];
  assert.deepEqual(pick(getBodyBaseline({})), ['female', 50, 50, 50, 40, 50]);
  assert.deepEqual(pick(getBodyBaseline({ physique: 'male' })), ['male', 50, 50, 50, 0, 50]);
  assert.deepEqual(pick(getBodyBaseline({ frame: 0, muscle: 0, build: 0, bust: 0, hip: 0 })), ['female', 0, 0, 0, 0, 0]);
  assert.equal(getBodyBaseline({ frame: 37.5 }).frame, 37.5, '不吸附');
  assert.deepEqual(getBodyBaseline({ vitalityLevel: 7 }), getBodyBaseline({ vitalityLevel: 1 }));
});

test('分级文字：骨架五档、肌肉六档；体态文字看肌肉', () => {
  assert.deepEqual([0, 25, 50, 75, 100].map(getFrameText), ['纤巧', '纤细', '标准', '宽厚', '魁梧']);
  assert.deepEqual([0, 100].map(getMuscleText), ['极低', '极度发达']);
  assert.notEqual(getBuildText(50, 0), getBuildText(50, 100));
});

test('显怀只看肌肉：0／50／100 是 +15%／0／−15%；活力由 7 改 1 不影响', () => {
  const at = (muscle) => getShowingFactor({ sigma: 0, muscle, build: 50, bust: 40, births: 0 });
  near(at(0) - at(50), 0.15, '肌肉 0', 1e-6);
  near(at(50) - at(100), 0.15, '肌肉 100', 1e-6);
  const chat = state.createEmptyChatState();
  const queen = addEgg(chat, '女王', { race: '血族', build: 30, muscle: 0, vitalityLevel: 7 });
  const before = getCurrentBody(queen);
  queen.base.vitalityLevel = 1;
  assert.deepEqual(getCurrentBody(queen), before);
});

test('线条：随肌肉增、随体重减、随孕肚连续下降，足月仍留一点', () => {
  assert.ok(getMuscleDefinition({ muscle: 80, build: 30 }) > getMuscleDefinition({ muscle: 40, build: 30 }));
  assert.ok(getMuscleDefinition({ muscle: 80, build: 90 }) < getMuscleDefinition({ muscle: 80, build: 30 }));
  let last = getAbdomenRetention(0);
  assert.equal(last, 1);
  for (let size = 0; size <= 12; size += 0.05) {
    const next = getAbdomenRetention(size);
    assert.ok(next <= last + 1e-9 && last - next < 0.05 && next >= 0, `孕肚 ${size}`);
    last = next;
  }
  near(getAbdomenDefinition({ muscle: 80, build: 30, bellySize: 2 }), getMuscleDefinition({ muscle: 80, build: 30 }) * getAbdomenRetention(2), '', 1e-4);
});

test('成长：35＋5＝40 不吸附；精卵两个入口共用次数；没变化、越界与错栏位不扣次', () => {
  const chat = trio();
  for (const who of [{ female: '岚' }, { male: '霜' }, { female: '月' }]) {
    const name = Object.values(who)[0];
    const profile = () => getPersonProfile(chat, name).base;
    applyAppearance(chat, name, { frame: 35 });
    refuse(chat, 'bsGrowBody', grow({ ...who, physique: 'male', build: 1 }));
    refuse(chat, 'bsGrowBody', grow({ ...who, build: '胖' }));
    ok(chat, 'bsGrowBody', grow({ ...who, frame: 5, muscle: 5 }));
    assert.deepEqual([profile().frame, profile().muscle, profile().build], [40, 55, 50]);
    refuse(chat, 'bsGrowBody', grow({ ...who, frame: 5 }));
  }
  refuse(chat, 'bsGrowBody', grow({ male: '月', frame: 5 }));
  const full = trio();
  applyAppearance(full, '岚', { frame: 100 });
  refuse(full, 'bsGrowBody', grow({ female: '岚', frame: 5 }));
  assert.equal(getGrowthAvailability(full, '岚').available, true, '没有变化不耗次数');
});

test('双身份一次同时改肌肉与两种品质；移除身份后次数留着', () => {
  const chat = trio();
  ok(chat, 'bsGrowBody', grow({ male: '月', muscle: 10, eggQuality: 0.2, spermQuality: 0.2 }));
  near(chat.sires.月.spermQuality, 1.2);
  assert.equal(chat.characters.月.profile.base.muscle, 60);
  assert.equal(getGrowthAvailability(chat, '岚').available, true, '别人照旧能用');
  assert.equal(removeIdentity(chat, '月', 'egg').applied, true);
  assert.equal(getGrowthAvailability(chat, '月').available, false);
  assert.equal(getPersonProfile(chat, '月').base.muscle, 60);
});

test('季度边界：没有历法 90 天；换季前一分钟与当分钟；第 0 分钟的纪录有效；连跳多季只有一次', () => {
  assert.equal(getGrowthWindow(0, 90 * DAY - 1, null).available, false);
  assert.equal(getGrowthWindow(0, 90 * DAY, null).available, true);
  assert.equal(getGrowthWindow(null, 0, null).available, true);
  const chat = trio();
  ok(chat, 'bsGrowBody', grow({ female: '岚', muscle: 1 }));
  chat.minutesPassed = 900 * DAY;
  ok(chat, 'bsGrowBody', grow({ female: '岚', muscle: 1 }));
  refuse(chat, 'bsGrowBody', grow({ female: '岚', muscle: 1 }));
});

test('历法：干湿两季、六季、跨年冬季、同名季、没分季的年四等分', () => {
  const season = (name, month, heat = 'mild') => ({ name, month, day: 1, heat });
  const starts = (seasons) => {
    const calendar = cal({ seasons });
    const seen = new Set();
    for (let day = 0; day < 360; day += 1) seen.add(getGrowthWindow(null, day * DAY, calendar).seasonStart);
    return { calendar, starts: [...seen].map((minute) => minute / DAY) };
  };
  assert.deepEqual(starts([season('湿季', 4), season('干季', 10)]).starts, [-90, 90, 270], '年初仍在去年的干季');
  assert.equal(starts([1, 3, 5, 7, 9, 11].map((month) => season(`季${month}`, month))).starts.length, 6);
  const winter = starts([season('夏', 6), season('冬', 12)]);
  assert.equal(getGrowthWindow(340 * DAY, 370 * DAY, winter.calendar).available, false, '跨年仍是同一个冬季');
  assert.equal(starts([season('雨', 2), season('晴', 5), season('雨', 8), season('晴', 11)]).starts.length, 5, '同名季各算各的');
  assert.deepEqual(starts([]).starts, [0, 90, 180, 270]);
});

test('换历法即时改算：第 100 日用过，第 150 日没历法时锁着，换成 120 日换季就能用，切回又锁着', () => {
  const calendar = cal({ seasons: [{ name: '甲', month: 1, day: 1, heat: 'mild' }, { name: '乙', month: 5, day: 1, heat: 'mild' }] });
  assert.equal(getGrowthWindow(100 * DAY, 150 * DAY, null).available, false);
  assert.equal(getGrowthWindow(100 * DAY, 150 * DAY, calendar).available, true);
  assert.equal(getGrowthWindow(100 * DAY, 150 * DAY, null).available, false);
});

test('转化：目标值、0 有效、与器官整笔验证、不耗季度次数；已用过也能转化，转化后仍锁', () => {
  const chat = trio();
  const change = (args) => ({ action: 'body', time: '某日', content: '身子变了个样', ...args });
  ok(chat, 'bsPhysiology', change({ female: '岚', physique: 'male', frame: 40, bust: 0 }));
  const base = chat.characters.岚.profile.base;
  assert.deepEqual([base.physique, base.frame, base.bust, base.build, base.muscle], ['male', 40, 0, 50, 50]);
  assert.equal(getGrowthAvailability(chat, '岚').available, true);
  ok(chat, 'bsPhysiology', change({ female: '岚', physique: 'female' }));
  assert.equal(chat.characters.岚.profile.base.bust, 0, '切换底模不重算胸臀');
  refuse(chat, 'bsPhysiology', change({ female: '岚', frame: 101 }));
  refuse(chat, 'bsPhysiology', change({ female: '岚', body: 'gainWomb', muscle: 90 }));
  ok(chat, 'bsGrowBody', grow({ female: '岚', frame: 5 }));
  ok(chat, 'bsPhysiology', change({ female: '岚', frame: 10 }));
  refuse(chat, 'bsGrowBody', grow({ female: '岚', frame: 5 }));
  // 纯精方长出子宫：保留男体格与骨架，成为双身份
  applyAppearance(chat, '霜', { frame: 70 });
  ok(chat, 'bsPhysiology', change({ female: '霜', body: 'gainWomb' }));
  const both = chat.characters.霜.profile.base;
  assert.deepEqual([both.physique, both.frame], ['male', 70]);
  assert.equal(chat.sires.霜.profile, undefined);
});

test('延时转化：完成前维持原状，完成时套用指定目标、保留期间变化，只套一次', () => {
  for (const [who, name] of [[{ female: '岚' }, '岚'], [{ male: '霜' }, '霜']]) {
    const chat = trio();
    const base = () => getPersonProfile(chat, name).base;
    ok(chat, 'bsPhysiology', { action: 'body', time: '某日', content: '身子变了个样', female: name, physique: who.male ? 'female' : 'male', frame: 0, hours: 10 });
    assert.equal(base().frame, 50);
    ok(chat, 'bsGrowBody', grow({ ...who, muscle: 20 }));
    ok(chat, 'bsPassedTime', { hour: 11 });
    assert.deepEqual([base().physique, base().frame, base().muscle], [who.male ? 'female' : 'male', 0, 70]);
    applyAppearance(chat, name, { frame: 33 });
    ok(chat, 'bsPassedTime', { day: 2 });
    assert.equal(base().frame, 33);
  }
});

test('外观页：三种身份都能预览与套用；整笔验证；不动季度、纪录与通知；孕期增量不写回基准', () => {
  const chat = trio();
  for (const name of ['岚', '霜', '月']) {
    const before = clone(chat);
    const preview = previewAppearance(chat, name, { physique: 'male', build: 0, skinColor: '#abcdef' });
    assert.equal(preview.ok, true);
    assert.equal(preview.body.build, 0);
    assert.deepEqual(clone(chat), before, '预览不动存档');
    assert.equal(applyAppearance(chat, name, { build: 10, hip: 400 }).applied, false);
    assert.equal(applyAppearance(chat, name, { eggs: 1 }).applied, false);
    assert.deepEqual(clone(chat), before);
    const records = getPersonProfile(chat, name).cognitionRecords.length;
    assert.deepEqual(applyAppearance(chat, name, { physique: 'male', build: 0, skinColor: '#abcdef' }).changed, ['physique', 'build', 'skinColor'].filter((key) => key !== 'physique' || name !== '霜'));
    assert.deepEqual([getAppearanceDraft(chat, name).build, getAppearanceDraft(chat, name).skinColor], [0, '#abcdef']);
    assert.equal(getPersonProfile(chat, name).cognitionRecords.length, records);
    assert.equal(getGrowthAvailability(chat, name).available, true);
    applyAppearance(chat, name, { skinColor: null });
    assert.equal(getAppearanceDraft(chat, name).skinColor, null);
  }
  const carrier = state.createEmptyChatState();
  addEgg(carrier, '孕', { stage: '孕晚期' }, { pregnant: { pregnantDays: 240, fetuses: [{ race: '人类', gender: '女', fathers: '霜' }] } });
  const draft = getAppearanceDraft(carrier, '孕');
  assert.ok(previewAppearance(carrier, '孕', draft).body.bust > draft.bust);
  assert.equal(applyAppearance(carrier, '孕', draft).applied, false, '原样套用没有变动');
  assert.equal(applyAppearance(carrier, '没有这个人', {}).applied, false);
  assert.equal(getAppearanceDraft(carrier, '没有这个人'), null);
});

test('快照还原：成长前后的可用状态跟着快照走', () => {
  const { ctx, chat } = makeCtx('growth-snap');
  const live = chat();
  Object.assign(live, { characters: trio().characters, sires: trio().sires });
  state.recordChatStateSnapshot(ctx, live, { messageCount: 0, reason: 'before' });
  ok(live, 'bsGrowBody', grow({ male: '霜', frame: 5 }));
  state.recordChatStateSnapshot(ctx, live, { messageCount: 1, reason: 'after' });
  const [first, second] = [live.snapshots.find((item) => item.messageCount === 0), live.snapshots.find((item) => item.messageCount === 1)];
  state.restoreChatStateFromSnapshot(live, first);
  assert.equal(getGrowthAvailability(live, '霜').available, true);
  assert.equal(getPersonProfile(live, '霜').base.frame, 50);
  state.restoreChatStateFromSnapshot(live, second);
  assert.equal(getGrowthAvailability(live, '霜').available, false);
  assert.equal(getPersonProfile(live, '霜').base.frame, 55);
});

test('bsDebugFetalActivity 已撤除：没有定义，硬给也不写通知', () => {
  assert.equal(TOOL_DEFINITIONS.some((tool) => tool.name === 'bsDebugFetalActivity'), false);
  const chat = trio();
  const before = clone(chat.characters.岚.profile.notify);
  assert.equal(call(chat, 'bsDebugFetalActivity', { female: '岚', content: '胎儿敲了三下' }).applied, false);
  assert.deepEqual(clone(chat.characters.岚.profile.notify), before);
});
