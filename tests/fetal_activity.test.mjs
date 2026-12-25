// 胎动提示（1.5.3）：每天每胎一档动静，主线提示与孕体特写读同一个值，强推每个故事日一次。
import assert from 'node:assert/strict';
import test from 'node:test';

import * as state from '../scripts/state.js';
import { describeMovementCue, getFetalDailyActivity, kickSideOf } from '../scripts/fetal_activity.js';
import { buildMainFlowCuePrompt, buildMainFlowPrompt, buildMovementCue, buildTrackerPayload } from '../scripts/tracker.js';
import { updateNarrativeCues } from '../scripts/tools.js';
import { buildBellyCloseupState as buildBellyState } from '../scripts/belly_state.js';

const DAY = 1440;

test('the daily activity is fixed within a story day and varies across days', () => {
  const fetus = { embryoId: 3, health: 50 };
  const options = { storyDay: 12, effectiveDays: 160 };
  assert.equal(getFetalDailyActivity(fetus, options), getFetalDailyActivity(fetus, options));
  const levels = new Set(Array.from({ length: 60 }, (_, day) => getFetalDailyActivity(fetus, { ...options, storyDay: day })));
  assert.ok(levels.size >= 3, `60 天里至少三种动静，实得 ${[...levels]}`);
  for (const level of levels) assert.ok(level >= 0 && level <= 3);
});

test('a failing fetus is quieter and maternal stress makes it livelier on average', () => {
  const mean = (fetus, extra = {}) => {
    let sum = 0;
    for (let day = 0; day < 400; day += 1) sum += getFetalDailyActivity(fetus, { storyDay: day, effectiveDays: 160, ...extra });
    return sum / 400;
  };
  assert.ok(mean({ embryoId: 1, health: 10 }) < mean({ embryoId: 1, health: 50 }) - 0.5);
  assert.ok(mean({ embryoId: 1, health: 50 }, { stressRatio: 1 }) > mean({ embryoId: 1, health: 50 }) + 0.3);
});

test('the cue names each fetus, kicks to the side opposite the back and asks for a push only when someone is lively', () => {
  assert.equal(kickSideOf({ backSide: '左前' }), '右侧');
  assert.equal(kickSideOf({ backSide: '右后' }), '左侧');
  assert.equal(kickSideOf({}), '');
  assert.deepEqual(describeMovementCue([]), { text: '', push: false, level: 0 });

  const findDay = (fetuses, predicate) => {
    for (let day = 0; day < 500; day += 1) if (predicate(fetuses.map((fetus) => getFetalDailyActivity(fetus, { storyDay: day, effectiveDays: 160 })))) return day;
    throw new Error('no such day');
  };
  const twins = [{ embryoId: 1, health: 50, backSide: '左前' }, { embryoId: 2, health: 50 }];
  const lively = findDay(twins, ([a, b]) => a === 2 && b <= 1);
  const cue = describeMovementCue(twins, { storyDay: lively, effectiveDays: 160 });
  assert.match(cue.text, /^老大今天格外好动，常往右侧踢；老二/);
  assert.equal(cue.push, true);

  const single = [{ embryoId: 5, health: 50 }];
  const quiet = findDay(single, ([a]) => a === 0);
  assert.deepEqual(describeMovementCue(single, { storyDay: quiet, effectiveDays: 160 }), { text: '腹中整天都很安静', push: false, level: 0 });
});

function setupPregnant(days = 160) {
  const ctx = { chatId: 'kick', chat: [{ is_user: false, name: 'N', mes: '午后。' }], characters: [], name1: 'U', name2: 'N', extensionSettings: {}, saveSettingsDebounced() {} };
  const settings = state.getSettings(ctx);
  const chatState = state.getChatState(ctx, settings);
  const ch = state.createDefaultFemaleState('甲');
  ch.initialized = true;
  Object.assign(ch.profile.base, { stage: '孕中期', age: 26, race: '人类' });
  ch.profile.pregnant = { ...ch.profile.pregnant, effectivePregnantDays: days, fetuses: [{ embryoId: 1, race: '人类', weight: 1, health: 50, conceivedAtDays: 0 }] };
  chatState.characters['甲'] = ch;
  return { ctx, settings, chatState, profile: ch.profile };
}

function firstDay(profile, predicate) {
  for (let day = 0; day < 500; day += 1) if (predicate(buildMovementCue(profile, day * DAY))) return day;
  throw new Error('no such day');
}

test('the state block carries the cue as reference only, and nothing before movement can be felt', () => {
  const { ctx, settings, chatState, profile } = setupPregnant();
  const day = firstDay(profile, (cue) => cue.push);
  chatState.minutesPassed = day * DAY + 600;
  const prompt = buildMainFlowPrompt(ctx, settings);
  assert.ok(prompt.includes(buildMovementCue(profile, chatState.minutesPassed).text));
  assert.doesNotMatch(prompt, /movementCuePush|movementCueAt/);
  assert.ok(buildTrackerPayload(ctx, settings, 'manual').existing_state);

  const early = setupPregnant(7 * 12);
  early.chatState.minutesPassed = day * DAY;
  assert.doesNotMatch(buildMainFlowPrompt(early.ctx, early.settings), /movementCue/);
  assert.deepEqual(updateNarrativeCues(early.chatState).filter((cue) => cue.startsWith('胎动：')), []);
});

const movementCues = (chatState, floor = 0) => updateNarrativeCues(chatState, floor).filter((cue) => cue.startsWith('胎动：'));

test('balanced density pushes a lively day once through the narrative director', () => {
  const { ctx, settings, chatState, profile } = setupPregnant();
  const day = firstDay(profile, (cue) => cue.push);
  chatState.minutesPassed = day * DAY + 600;
  const [cue] = movementCues(chatState);
  assert.ok(cue.startsWith(`胎动：甲${buildMovementCue(profile, chatState.minutesPassed).text}（`), cue);
  assert.match(cue, /没有记录，别写成她已经知道/);
  assert.ok(buildMainFlowCuePrompt(ctx, settings).includes(cue));
  assert.ok(Number.isFinite(profile.base.movementCueAt));
  assert.doesNotMatch(buildMainFlowPrompt(ctx, settings), /movementCueAt/, '冷却时间不送主模型');
  assert.doesNotMatch(JSON.stringify(buildTrackerPayload(ctx, settings, 'manual')), /movementCueAt/, '也不送追踪模型');
  chatState.minutesPassed += 300;
  assert.deepEqual(movementCues(chatState), [], '同一个故事日不再推');

  const quiet = firstDay(profile, (next) => !next.push && next.text);
  chatState.minutesPassed = quiet * DAY + 600;
  assert.deepEqual(movementCues(chatState), [], '没有好动的胎儿时不推');

  profile.belief = { pregnancyBelief: 'convinced' };
  let next = day + 1;
  while (!buildMovementCue(profile, next * DAY).push) next += 1;
  chatState.minutesPassed = next * DAY + 60;
  const [aware] = movementCues(chatState);
  assert.ok(aware);
  assert.doesNotMatch(aware, /不知道自己怀孕/);
});

test('story density never pushes; immersive pushes any active day, six story hours and five floors apart', () => {
  const { chatState, profile } = setupPregnant();
  const day = firstDay(profile, (cue) => cue.push);
  chatState.minutesPassed = day * DAY;
  chatState.narrativeDensity = 'story';
  assert.deepEqual(movementCues(chatState, 10), []);

  chatState.narrativeDensity = 'immersive';
  const mild = firstDay(profile, (cue) => !cue.push && cue.level > 0);
  chatState.minutesPassed = mild * DAY;
  assert.equal(movementCues(chatState, 10).length, 1, '一般动静在沉浸也推');
  chatState.minutesPassed += 300;
  assert.deepEqual(movementCues(chatState, 20), [], '不到六个故事小时');
  chatState.minutesPassed += 60;
  assert.deepEqual(movementCues(chatState, 12), [], '跳时间也要隔五楼');
  assert.equal(movementCues(chatState, 15).length, 1);

  profile.pregnant.fetuses[0].health = 5; // 健康危急的胎儿才常有整天安静的日子
  const quiet = firstDay(profile, (cue) => cue.level === 0);
  chatState.minutesPassed = quiet * DAY + 720;
  assert.deepEqual(movementCues(chatState, 40), [], '整天安静不推');
});

test('with several mothers only one movement line goes out per floor, the liveliest first, the rest later', () => {
  const { chatState, profile } = setupPregnant();
  const second = state.createDefaultFemaleState('乙');
  second.initialized = true;
  Object.assign(second.profile.base, { stage: '孕中期', age: 28, race: '人类' });
  second.profile.pregnant = { ...second.profile.pregnant, effectivePregnantDays: 160, fetuses: [{ embryoId: 2, race: '人类', weight: 1, health: 50, conceivedAtDays: 0 }] };
  chatState.characters['乙'] = second;
  let day = 0;
  while (!(buildMovementCue(profile, day * DAY).push && buildMovementCue(second.profile, day * DAY).push)) day += 1;
  chatState.minutesPassed = day * DAY + 60;
  const first = movementCues(chatState, 1);
  assert.equal(first.length, 1);
  const levels = { 甲: buildMovementCue(profile, chatState.minutesPassed).level, 乙: buildMovementCue(second.profile, chatState.minutesPassed).level };
  const firstName = first[0].slice(3, 4);
  assert.ok(levels[firstName] >= Math.max(levels.甲, levels.乙), '先给最好动的');
  const next = movementCues(chatState, 2);
  assert.equal(next.length, 1);
  assert.notEqual(next[0].slice(3, 4), firstName, '没轮到的人下一楼补上');
  assert.deepEqual(movementCues(chatState, 3), [], '两人今天都给过了');
});

test('an absent mother gets no movement cue', () => {
  const { chatState, profile } = setupPregnant();
  chatState.minutesPassed = firstDay(profile, (cue) => cue.push) * DAY;
  profile.base.isHere = false;
  assert.deepEqual(movementCues(chatState), []);
});

test('the closeup kicks with the same daily vigor', () => {
  assert.equal(buildBellyState({ fetuses: [{ embryoId: 1, growth: 0.5, vigor: 3 }] }).fetuses[0].vigor, 3);
  assert.equal(buildBellyState({ fetuses: [{ embryoId: 1, growth: 0.5 }] }).fetuses[0].vigor, 1, '旧呼叫照一般');
  assert.equal(buildBellyState({ fetuses: [{ embryoId: 1, growth: 0.5, vigor: 9 }] }).fetuses[0].vigor, 3);
});
