// 1.6.7 叙事导演接系统结算的事件：月经来潮、分娩前兆、产程开始、破水、生产、流产走「刚刚发生：」，在场才给、给一次就清。
import assert from 'node:assert/strict';
import test from 'node:test';

import * as state from '../scripts/state.js';
import { buildMainFlowCuePrompt, buildMainFlowPrompt, buildTrackerPayload } from '../scripts/tracker.js';
import { applyToolCall, noteNarrativeEvent, setRoutineFetalEventsEnabled, updateNarrativeCues } from '../scripts/tools.js';

setRoutineFetalEventsEnabled(false);

function setup(name = '甲', base = {}) {
  const ctx = { chatId: 'events', chat: [{ is_user: false, name: 'N', mes: '午后。' }], characters: [], name1: 'U', name2: 'N', extensionSettings: {}, saveSettingsDebounced() {} };
  const settings = state.getSettings(ctx);
  const chatState = state.getChatState(ctx, settings);
  const ch = state.createDefaultFemaleState(name);
  ch.initialized = true;
  Object.assign(ch.profile.base, { age: 26, race: '人类', ...base });
  chatState.characters[name] = ch;
  return { ctx, settings, chatState, profile: ch.profile };
}

const events = (chatState) => updateNarrativeCues(chatState, 0).filter((cue) => cue.startsWith('刚刚发生：'));

test('a queued event goes out once while she is present, and never reaches either state block', () => {
  const { ctx, settings, chatState, profile } = setup();
  noteNarrativeEvent(profile, '甲破水了');
  noteNarrativeEvent(profile, '甲破水了');
  assert.deepEqual(profile.base.narrativeEvents, ['甲破水了'], '同一句不重复排');
  assert.doesNotMatch(buildMainFlowPrompt(ctx, settings), /narrativeEvents/);
  assert.doesNotMatch(JSON.stringify(buildTrackerPayload(ctx, settings, 'manual')), /narrativeEvents/);
  assert.deepEqual(events(chatState), ['刚刚发生：甲破水了']);
  assert.ok(buildMainFlowCuePrompt(ctx, settings).includes('刚刚发生：甲破水了'));
  assert.equal(profile.base.narrativeEvents, undefined);
  assert.deepEqual(events(chatState), [], '给过就清');

  profile.base.isHere = false;
  noteNarrativeEvent(profile, '甲破水了');
  assert.deepEqual(events(chatState), [], '不在场不要求写');
  assert.equal(profile.base.narrativeEvents, undefined, '不在场也清掉，回场不补');
});

test('characters exempt from needs still get their events', () => {
  const { chatState, profile } = setup();
  profile.immune = { ...(profile.immune || {}), metabolism: true };
  noteNarrativeEvent(profile, '甲的月经来了');
  assert.deepEqual(events(chatState), ['刚刚发生：甲的月经来了']);
});

test('a period that arrives with the cycle is an event; days inside the period are not', () => {
  const { chatState } = setup('甲', { stage: '黄体期', days: 0 });
  // applyToolCall 会换掉角色物件，每次都重新取
  const base = () => chatState.characters['甲'].profile.base;
  const day = () => applyToolCall(chatState, { name: 'bsPassedTime', arguments: { day: 1 } });
  let found = null;
  for (let i = 0; i < 40 && !found; i += 1) {
    day();
    if (base().stage === '月经期') found = events(chatState);
    else assert.deepEqual(events(chatState), [], `${base().stage} 第 ${base().days} 天`);
  }
  assert.deepEqual(found, ['刚刚发生：甲的月经来了']);
  day();
  assert.equal(base().stage, '月经期');
  assert.deepEqual(events(chatState), [], '经期第二天不再给');
});

function laborChat({ base = {}, pregnant = {} } = {}) {
  const chatState = state.createEmptyChatState();
  chatState.characters['艾拉'] = {
    name: '艾拉',
    initialized: true,
    profile: {
      base: { stage: '产兆前驱', days: 0, vitality: 100, uterinePressure: 100, age: 24, race: '人类', ...base },
      pregnant: {
        pregnantDays: 266, effectivePregnantDays: 266, fetusesCount: 1, prenatalCare: 'normal',
        fetuses: [{ embryoId: 1, fathers: '莱昂', gender: '女', embryoType: '胎生', tendencyAngle: 0, affinity: 0, amnionDurability: 100 }],
        fetalEnergyDrain: 1, prodromalRemainingHours: 2, prodromalDelayProgressHours: 0, ...pregnant,
      },
      bio: { birthDifficulty: 1, breedTolerance: 1 },
      immune: {},
      metabolism: {},
      notify: {},
    },
  };
  return chatState;
}

test('labor that the clock moves along is narrated: start of labor, then the birth, without the father', () => {
  const chatState = laborChat();
  applyToolCall(chatState, { name: 'bsPassedTime', arguments: { hour: 3 } });
  assert.equal(chatState.characters['艾拉'].profile.base.stage, '第一产程');
  const start = events(chatState);
  assert.ok(start.some((cue) => cue.includes('正式开始分娩')), start.join(' / '));

  const seen = [];
  for (let i = 0; i < 96 && !seen.some((cue) => cue.includes('生下了')); i += 1) {
    applyToolCall(chatState, { name: 'bsPassedTime', arguments: { hour: 1 } });
    seen.push(...events(chatState));
  }
  const birth = seen.find((cue) => cue.includes('生下了'));
  assert.ok(birth, seen.join(' / '));
  assert.match(birth, /（女）/);
  assert.doesNotMatch(seen.join(''), /莱昂/, '旁白提示不点名胎父');
});

test('a rupture the story wrote (assist tool) is not pushed back as an event', () => {
  const chatState = laborChat({ base: { uterinePressure: 9999 } });
  const result = applyToolCall(chatState, { name: 'bsAssistFetalPosition', arguments: { female: '艾拉', action: 'rupture' } });
  assert.equal(result.applied, true);
  assert.deepEqual(events(chatState), []);
});

const laborCues = (chatState, floor) => updateNarrativeCues(chatState, floor).filter((cue) => cue.startsWith('宫缩：'));

test('contraction lines describe the rhythm and the breaks, not just pain', () => {
  const chatState = laborChat({ base: { stage: '第一产程' }, pregnant: { laborPhase: '潜伏期' } });
  const [line] = laborCues(chatState, 10);
  assert.match(line, /^宫缩：艾拉宫缩开始规律/);
  assert.match(line, /间歇时能说话、走动/);
  assert.match(line, /别整段只写痛/);

  const pleasure = laborChat({ base: { stage: '第一产程' }, pregnant: { laborPhase: '活跃期' } });
  pleasure.characters['艾拉'].profile.immune.painPleasure = true;
  assert.match(laborCues(pleasure, 0)[0], /她把这份痛感受为快感/);

  const unaware = laborChat({ pregnant: { prenatalCare: null } });
  const [hidden] = laborCues(unaware, 0);
  assert.match(hidden, /她不明白是怎么回事/);
  assert.doesNotMatch(hidden, /宫缩开始|分娩/);
});

test('contraction pacing: a phase change always speaks; balanced every 4 floors, immersive every 2, story only on change', () => {
  const run = (density) => {
    const chatState = laborChat({ base: { stage: '第一产程' }, pregnant: { laborPhase: '潜伏期' } });
    chatState.narrativeDensity = density;
    const floors = [];
    for (let floor = 0; floor < 8; floor += 1) {
      if (floor === 5) chatState.characters['艾拉'].profile.pregnant.laborPhase = '活跃期';
      if (laborCues(chatState, floor).length) floors.push(floor);
    }
    return floors;
  };
  assert.deepEqual(run('story'), [0, 5]);
  assert.deepEqual(run('balanced'), [0, 4, 5]);
  assert.deepEqual(run('immersive'), [0, 2, 4, 5, 7]);
});

test('no contraction line while absent, on the floor labor was just announced, or after labor', () => {
  const absent = laborChat({ base: { stage: '第一产程', isHere: false }, pregnant: { laborPhase: '潜伏期' } });
  assert.deepEqual(laborCues(absent, 0), []);

  const chatState = laborChat();
  applyToolCall(chatState, { name: 'bsPassedTime', arguments: { hour: 3 } });
  const cues = updateNarrativeCues(chatState, 1);
  assert.ok(cues.some((cue) => cue.includes('正式开始分娩')));
  assert.ok(!cues.some((cue) => cue.startsWith('宫缩：')), '同一楼不叠宫缩行');

  const done = laborChat({ base: { stage: '产后恢复', laborCueKey: '潜伏期', laborCueFloor: 3 } });
  assert.deepEqual(laborCues(done, 9), []);
  assert.equal(done.characters['艾拉'].profile.base.laborCueKey, undefined);
});

const bodyCues = (chatState, floor = 0) => updateNarrativeCues(chatState, floor).filter((cue) => cue.startsWith('身体变化：'));

function pregnantChat({ days = 100, base = {}, pregnant = {} } = {}) {
  const chatState = laborChat({
    base: { stage: '孕中期', ...base },
    pregnant: { pregnantDays: days, effectivePregnantDays: days, prodromalRemainingHours: 0, ...pregnant },
  });
  return { chatState, profile: () => chatState.characters['艾拉'].profile };
}

test('body changes: the first look only records, later growth is told once per step', () => {
  const { chatState, profile } = pregnantChat({ days: 100 });
  assert.deepEqual(bodyCues(chatState), [], '第一次只记');
  assert.ok(profile().base.bodyCueSnapshot);
  assert.deepEqual(bodyCues(chatState), [], '没变就不给');

  profile().pregnant.effectivePregnantDays = 250;
  profile().pregnant.pregnantDays = 250;
  profile().base.stage = '孕晚期';
  const [line] = bodyCues(chatState);
  assert.ok(line, '长大了要给');
  assert.match(line, /^身体变化：艾拉/);
  assert.match(line, /肚子又大了一圈/);
  assert.deepEqual(bodyCues(chatState), [], '同一级不重复');
});

test('body changes: unaware wording, new symptoms and clothes newly outgrown in one dimension', () => {
  const { chatState, profile } = pregnantChat({ days: 100, pregnant: { prenatalCare: null } });
  profile().outfit = { mainItemId: 'x', pregFit: { gap: { masking: 2, support: 1, capacity: 3, convenience: 4 } } };
  bodyCues(chatState);
  profile().outfit.pregFit.gap.capacity = -1;
  profile().pregnant.blockage = { key: 'food' };
  const [line] = bodyCues(chatState);
  assert.match(line, /扣子快扣不上/);
  assert.doesNotMatch(line, /遮不住肚子/);
  assert.match(line, /新出现的孕期变化：孕吐/);
  assert.match(line, /她还不知道自己怀孕/);
  assert.deepEqual(bodyCues(chatState), [], '还是紧的不重复');
  profile().outfit.pregFit.gap.capacity = 2;
  bodyCues(chatState);
  profile().outfit.pregFit.gap.capacity = -2;
  assert.match(bodyCues(chatState)[0], /扣子快扣不上/, '换过衣服又被撑紧，再给一次');
});

test('body changes stay silent in story density, while absent, and after the birth', () => {
  const { chatState, profile } = pregnantChat({ days: 100 });
  chatState.narrativeDensity = 'story';
  bodyCues(chatState);
  profile().pregnant.effectivePregnantDays = 250;
  assert.deepEqual(bodyCues(chatState), []);

  const away = pregnantChat({ days: 100, base: { isHere: false } });
  assert.deepEqual(bodyCues(away.chatState), []);
  assert.equal(away.profile().base.bodyCueSnapshot, undefined);

  const after = pregnantChat({ days: 100, base: { stage: '产后恢复', bodyCueSnapshot: { belly: 4 } } });
  assert.deepEqual(bodyCues(after.chatState), []);
  assert.equal(after.profile().base.bodyCueSnapshot, undefined);
});
