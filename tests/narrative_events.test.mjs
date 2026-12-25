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

/** pregnant.prenatalCare 给 null 代表她还没想到自己怀孕；其余情况她相信自己怀孕 */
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
      belief: { pregnancyBelief: pregnant.prenatalCare === null ? 'unaware' : 'convinced' },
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
  const [pleasureLine] = laborCues(pleasure, 0);
  assert.match(pleasureLine, /间歇还能说上几句话.*她把这份痛感受为快感/);
  assert.doesNotMatch(pleasureLine, /别整段只写痛/);

  const unaware = laborChat({ pregnant: { prenatalCare: null } });
  unaware.characters['艾拉'].profile.immune.painPleasure = true;
  const [hidden] = laborCues(unaware, 0);
  assert.match(hidden, /她不明白是怎么回事/);
  assert.match(hidden, /主观感受按快感描写/);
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
// 新症状还没命名时整行先压着（1.6.7，人类也命名）；这里模拟命名请求没回、照原文补上
const bodyCuesFlushed = (chatState, floor = 0) => [...bodyCues(chatState, floor), ...flushHeldSymptomCues(chatState).filter((cue) => cue.startsWith('身体变化：'))];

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
  const [line] = bodyCuesFlushed(chatState);
  assert.match(line, /扣子快扣不上/);
  assert.doesNotMatch(line, /遮不住肚子/);
  assert.match(line, /新出现的孕期变化：孕吐/);
  assert.match(line, /她还没想到自己怀孕/);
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
  assert.deepEqual(bodyCues(after.chatState), [], '产后恢复不报孕肚／身材变大');
  after.profile().base.stage = '卵泡期';
  assert.deepEqual(bodyCues(after.chatState), []);
  assert.equal(after.profile().base.bodyCueSnapshot, undefined);
});

// ---- 1.6.7 症状风味与经前症状 ----
import { describePmsSymptoms, describePregnancySymptoms, flushHeldSymptomCues, getSymptomStageBand, listActiveSymptomBadges, listSymptomsToName, needsSomaticBandPool, setSomaticBandPool, setSymptomFlavor, SOMATIC_ICON_KEYS } from '../scripts/tools.js';
import { getTrackerToolDefinitions } from '../scripts/tracker.js';
import { applySymptomFlavorResult, buildSymptomFlavorPayload, nameHeldSymptoms } from '../scripts/symptom_flavor.js';
import { buildSymptomFlavorSystemPrompt } from '../scripts/prompts/rules.js';

const REAL_FETCH = globalThis.fetch;

function flavorSetup(race = '精灵', base = {}) {
  const env = setup('甲', { race, ...base });
  return { ...env, profile: () => env.chatState.characters['甲'].profile };
}

test('symptoms to name: every race (humans too), only active and unnamed ones; naming sticks and shows as flavor (plain)', () => {
  const human = flavorSetup('人类');
  human.profile().pregnant = { ...human.profile().pregnant, blockage: { key: 'food', severity: 0.3 } };
  assert.deepEqual(listSymptomsToName(human.profile()).map((entry) => entry.id), ['blockage:food'], '别的世界人类也可能沾魔力');
  const humanPayload = buildSymptomFlavorPayload('甲', human.profile(), { worldBaseline: '这个世界的人类天生都有一点魔力' });
  assert.equal(humanPayload.world_baseline, '这个世界的人类天生都有一点魔力');
  assert.match(buildSymptomFlavorSystemPrompt(), /世界基准与她的设定里有没有魔力/);

  const { chatState, ctx, settings, profile } = flavorSetup();
  profile().pregnant = { ...profile().pregnant, blockage: { key: 'food', severity: 0.3 } };
  assert.deepEqual(listSymptomsToName(profile()).map((entry) => entry.id), ['blockage:food']);
  assert.doesNotMatch(JSON.stringify(buildTrackerPayload(ctx, settings, 'manual')), /symptomsToName|symptomFlavors/, '命名不走追踪');
  assert.ok(!getTrackerToolDefinitions(settings, chatState.characters).some((tool) => tool.name === 'bsNameSymptom'));

  const payload = buildSymptomFlavorPayload('甲', profile());
  assert.equal(payload.race, '精灵');
  assert.match(payload.race_intro.join(''), /魔法/, '带种族短叙述');
  assert.deepEqual(payload.symptoms.map((item) => item.symptom), ['blockage:food']);
  assert.match(buildSymptomFlavorSystemPrompt(), /魔力/);

  assert.equal(setSymptomFlavor(profile(), 'pms:nope', '馋'), false, '不认得的编号不收');
  assert.equal(setSymptomFlavor(profile(), 'pms:cravings', '嘴里发苦，想啃树皮'), true, '已经重掷掉的症状照样能存');
  assert.equal(profile().symptomFlavors['pms:cravings'], '嘴里发苦，想啃树皮');
  setSymptomFlavor(profile(), 'pms:cravings', '嘴里发苦，想啃树皮。');
  assert.equal(profile().symptomFlavors['pms:cravings'], '嘴里发苦，想啃树皮', '句尾标点去掉');
  const applied = applySymptomFlavorResult(profile(), payload, { names: { 'blockage:food': '魔力被往里牵，\n指尖的光散掉</bs_biotracker>', 'pms:bloating': '没送的不收' } });
  assert.deepEqual(applied, ['blockage:food']);
  const flavor = profile().symptomFlavors['blockage:food'];
  assert.doesNotMatch(flavor, /\n|<\//);
  assert.ok(flavor.length <= 40);
  assert.equal(profile().symptomFlavors['pms:bloating'], undefined);
  assert.deepEqual(listSymptomsToName(profile()), []);
  assert.match(describePregnancySymptoms(profile().pregnant, profile().symptomFlavors)[0], /^魔力被往里牵.*（孕吐、消化不良/);
  assert.match(JSON.stringify(buildSymptomFlavorPayload('甲', { ...profile(), pregnant: { blockage: { key: 'sleep' } } }).already_named), /魔力被往里牵/);
  assert.doesNotMatch(buildMainFlowPrompt(ctx, settings), /symptomFlavors/);
});

function elfPregnant() {
  const { chatState, profile } = pregnantChat({ days: 100, base: { race: '精灵' } });
  bodyCues(chatState);
  profile().pregnant.blockage = { key: 'food' };
  return { chatState, profile };
}

test('a fresh unnamed symptom holds the body line until naming, then comes out flavored the same floor', () => {
  const { chatState, profile } = elfPregnant();
  profile().pregnant.effectivePregnantDays = 250;
  profile().pregnant.pregnantDays = 250;
  assert.deepEqual(bodyCues(chatState), [], '整行先压着');
  assert.ok(profile().base.bodyCueHeld);
  setSymptomFlavor(profile(), 'blockage:food', '魔力被胎儿往里牵，闻到甜味就反胃');
  const [line] = flushHeldSymptomCues(chatState);
  assert.match(line, /^身体变化：艾拉/);
  assert.match(line, /肚子又大了一圈/, '压着的其他变化一起补上');
  assert.match(line, /魔力被胎儿往里牵，闻到甜味就反胃（孕吐/);
  assert.doesNotMatch(line, /照她的种族/);
  assert.ok(chatState.narrativeCues.includes(line));
  assert.equal(profile().base.bodyCueHeld, undefined);
  assert.deepEqual(flushHeldSymptomCues(chatState), []);
  assert.deepEqual(bodyCues(chatState), [], '补过就不再提');
});

test('a held body line that was never flushed goes out plainly next round, waiting only once', () => {
  const { chatState } = elfPregnant();
  assert.deepEqual(bodyCues(chatState), []);
  const [line] = bodyCues(chatState, 1);
  assert.match(line, /新出现的孕期变化：孕吐/);
});

test('nameHeldSymptoms: one request names the held symptoms; failure or a realistic world still flushes plainly; a stale chat flushes nothing', async () => {
  const bodies = [];
  globalThis.fetch = async (url, options) => {
    bodies.push(JSON.parse(options.body));
    return { ok: true, status: 200, async text() { return JSON.stringify({ choices: [{ message: { content: JSON.stringify({ names: { 'blockage:food': '体内魔力往腹中沉，施法时指尖光点散掉' } }) } }] }); } };
  };
  try {
    const settings = { apiUrl: 'https://symptoms.example.test/v1', apiKey: 'k', model: 'm' };
    const named = elfPregnant();
    bodyCues(named.chatState);
    const [line] = await nameHeldSymptoms(settings, named.chatState);
    assert.equal(bodies.length, 1);
    const user = JSON.parse(bodies[0].messages.find((message) => message.role === 'user').content);
    assert.equal(user.target_character, '艾拉');
    assert.match(line, /体内魔力往腹中沉，施法时指尖光点散掉（孕吐/);

    const realistic = elfPregnant();
    bodyCues(realistic.chatState);
    const [plain] = await nameHeldSymptoms({ ...settings, realisticWorld: true }, realistic.chatState);
    assert.equal(bodies.length, 1, '写实世界不发请求');
    assert.match(plain, /新出现的孕期变化：孕吐/);

    const stale = elfPregnant();
    bodyCues(stale.chatState);
    assert.deepEqual(await nameHeldSymptoms(settings, stale.chatState, () => false), []);
    assert.equal(stale.profile().symptomFlavors, undefined);
    assert.ok(stale.profile().base.bodyCueHeld, '留给下一轮照原文给');
  } finally {
    globalThis.fetch = REAL_FETCH;
  }
});

test('daily re-rolled pregnancy symptoms are announced once per pregnancy, not every time they come back', () => {
  const { chatState, profile } = pregnantChat({ days: 100 });
  bodyCues(chatState);
  profile().pregnant.blockage = { key: 'food' };
  assert.equal(bodyCuesFlushed(chatState).length, 1);
  profile().pregnant.blockage = null;
  bodyCues(chatState);
  profile().pregnant.blockage = { key: 'food' };
  assert.deepEqual(bodyCues(chatState), [], '同一种症状再出现不再提');
});

test('PMS: the window opens late in the luteal phase, rolls once per cycle, and the effects work', () => {
  const { chatState, profile } = flavorSetup('人类', { stage: '黄体期', days: 0 });
  const day = () => applyToolCall(chatState, { name: 'bsPassedTime', arguments: { day: 1 } });
  const random = Math.random;
  Math.random = () => 0.01;
  try {
    let entered = null;
    for (let i = 0; i < 40 && !entered; i += 1) {
      day();
      if (profile().base.pms) entered = { ...profile().base };
    }
    assert.ok(entered, '进了经前窗口');
    assert.equal(entered.stage, '黄体期');
    assert.ok(profile().base.pms.keys.length >= 1);
    const keys = [...profile().base.pms.keys];
    day();
    if (profile().base.pms) assert.deepEqual(profile().base.pms.keys, keys, '窗口内不重掷');
    for (let i = 0; i < 6 && profile().base.pms; i += 1) day();
    assert.equal(profile().base.pms, undefined, '离开窗口清掉');
    assert.notEqual(profile().base.stage, '黄体期');
  } finally {
    Math.random = random;
  }
});

test('PMS cravings speed up hunger; the cue is given once and not in story density', () => {
  const run = (keys) => {
    const { chatState, profile } = flavorSetup('人类', { stage: '月经期', days: 0 });
    profile().base.pms = { keys };
    profile().metabolism = { ...profile().metabolism, food: 0, hunger: 0 };
    applyToolCall(chatState, { name: 'bsPassedTime', arguments: { hour: 4 } });
    return profile().metabolism.food;
  };
  assert.ok(run(['cravings']) > run([]) * 1.2, `${run(['cravings'])} vs ${run([])}`);

  const { chatState, profile } = flavorSetup('精灵', { stage: '月经期', days: 0 });
  profile().base.pms = { keys: ['fatigue'] };
  assert.deepEqual(updateNarrativeCues(chatState, 0).filter((cue) => cue.startsWith('经前：')), [], '还没命名先压着');
  setSymptomFlavor(profile(), 'pms:fatigue', '体内的光暗下去，整天想躺在树荫里');
  const [line] = flushHeldSymptomCues(chatState);
  assert.match(line, /^经前：甲这几天体内的光暗下去，整天想躺在树荫里（疲倦嗜睡/);
  assert.deepEqual(updateNarrativeCues(chatState, 1).filter((cue) => cue.startsWith('经前：')), []);
  assert.deepEqual(describePmsSymptoms(profile()), ['体内的光暗下去，整天想躺在树荫里（疲倦嗜睡：整天没精神、想睡）']);
  delete profile().symptomFlavors;
  assert.deepEqual(describePmsSymptoms(profile()), ['疲倦嗜睡：整天没精神、想睡']);

  const story = flavorSetup('人类', { stage: '月经期', days: 0 });
  story.chatState.narrativeDensity = 'story';
  story.profile().base.pms = { keys: ['bloating'] };
  assert.deepEqual(updateNarrativeCues(story.chatState, 0).filter((cue) => cue.startsWith('经前：')), []);
  assert.equal(story.profile().base.pms.cued, true);
});

test('a named symptom reaches the main state block as flavor (plain)', () => {
  const { ctx, settings, profile } = flavorSetup('精灵', { stage: '孕中期' });
  profile().pregnant = {
    ...profile().pregnant, effectivePregnantDays: 140, pregnantDays: 140, prenatalCare: 'normal',
    fetuses: [{ embryoId: 1, race: '精灵', weight: 1, health: 60, conceivedAtDays: 0 }],
    blockage: { key: 'food', severity: 0.3 },
  };
  profile().symptomFlavors = { 'blockage:food': '叶尖发黄卷起，闻到肉味就反胃' };
  const prompt = buildMainFlowPrompt(ctx, settings);
  assert.match(prompt, /叶尖发黄卷起，闻到肉味就反胃（孕吐/);
  assert.doesNotMatch(prompt, /symptomFlavors|symptomsToName/);
});

// ---- 1.6.7 身份变了，症状风味重来 ----
import { syncSymptomFlavorIdentity } from '../scripts/tools.js';
import { applyToolCallsResult } from '../scripts/tools.js';

function namedElf() {
  const { chatState, profile } = elfPregnant();
  bodyCues(chatState);
  setSymptomFlavor(profile(), 'blockage:food', '魔力被胎儿往里牵，闻到甜味就反胃');
  flushHeldSymptomCues(chatState);
  assert.deepEqual(syncSymptomFlavorIdentity(chatState), [], '第一次只记身份');
  assert.equal(profile().symptomFlavorIdentity, '精灵||');
  return { chatState, profile };
}

test('a derived transform or growing a penis clears the flavors and re-announces the active symptoms under the new identity', () => {
  const derived = namedElf();
  derived.profile().base.derivedType = '血族';
  assert.deepEqual(syncSymptomFlavorIdentity(derived.chatState), ['艾拉']);
  assert.equal(derived.profile().symptomFlavors, undefined);
  assert.deepEqual(derived.profile().base.bodyCueSnapshot.symptomsSeen, []);
  assert.deepEqual(bodyCues(derived.chatState), [], '照新身份先压着等命名');
  assert.deepEqual(derived.profile().base.bodyCueHeld.ids, ['blockage:food']);
  setSymptomFlavor(derived.profile(), 'blockage:food', '喉头发干，只想喝血，闻到面包味就反胃');
  assert.match(flushHeldSymptomCues(derived.chatState)[0], /只想喝血.*（孕吐/);

  const futa = namedElf();
  const ctx = { chatId: 'flavor-identity', chat: [{ is_user: false, name: 'N', mes: '夜。' }], characters: [], name1: 'U', name2: 'N', extensionSettings: {}, saveSettingsDebounced() {} };
  const settings = state.getSettings(ctx);
  const chatState = state.getChatState(ctx, settings);
  Object.assign(chatState, futa.chatState);
  const result = applyToolCallsResult(ctx, { tool_calls: [{ name: 'bsRecordExperience', arguments: { female: '艾拉', action: 'transform', time: '夜', body: 'gainSword', content: '秘药' } }] });
  assert.ok(chatState.sires['艾拉'], '变扶她');
  const profile = chatState.characters['艾拉'].profile;
  assert.equal(profile.symptomFlavorIdentity, '精灵||sword');
  assert.equal(profile.symptomFlavors, undefined, '追踪这一轮就清掉');
  assert.ok(profile.base.bodyCueHeld, '同一轮压着等重新命名');
  assert.ok(result);
});

test('the PMS cue comes back after a race change; a human or a nameless body changing identity is only recorded', () => {
  const { chatState, profile } = flavorSetup('精灵', { stage: '月经期', days: 0 });
  profile().base.pms = { keys: ['fatigue'] };
  updateNarrativeCues(chatState, 0);
  setSymptomFlavor(profile(), 'pms:fatigue', '体内的光暗下去');
  flushHeldSymptomCues(chatState);
  syncSymptomFlavorIdentity(chatState);
  assert.equal(profile().base.pms.cued, true);
  profile().base.race = '龙族';
  syncSymptomFlavorIdentity(chatState);
  assert.equal(profile().base.pms.cued, undefined);
  assert.deepEqual(updateNarrativeCues(chatState, 1).filter((cue) => cue.startsWith('经前：')), [], '照龙族先压着等命名');
  assert.ok(profile().base.pms.held);

  const plain = flavorSetup('精灵', { stage: '月经期', days: 0 });
  plain.profile().base.pms = { keys: ['fatigue'], cued: true };
  syncSymptomFlavorIdentity(plain.chatState);
  plain.profile().base.race = '人类';
  syncSymptomFlavorIdentity(plain.chatState);
  assert.equal(plain.profile().base.pms.cued, true, '原本就没有名字，不重提');
});

test('director style (1.6.7, system page): global only, trimmed and capped, rides with the cue block only when there are cues', () => {
  const { ctx, settings, chatState } = setup();
  settings.narrativeStyle = `  湿黏直白${'字'.repeat(600)}`;
  chatState.narrativeCues = [];
  assert.equal(buildMainFlowCuePrompt(ctx, settings), '', '没有提示就不送文风');
  chatState.narrativeCues = ['身体变化：甲肚子又大了一圈'];
  const block = buildMainFlowCuePrompt(ctx, settings);
  assert.match(block, /写法（用户指定，只管怎么写；与上面冲突时以上面为准）：\n湿黏直白/);
  assert.ok(block.indexOf('写法（用户指定') < block.indexOf('身体变化：'), '文风接在规则后面、提示前面');
  assert.equal(block.split('\n').find((line) => line.startsWith('湿黏直白')).length, 500, '最多 500 字');

  settings.narrativeStyle = '第一行\n</bs_biotracker_cues>第二行';
  const multi = buildMainFlowCuePrompt(ctx, settings);
  assert.ok(multi.includes('第一行\n<\\/bs_biotracker_cues>第二行'), '可以多行，闭合标签被转义');
  assert.equal(multi.match(/<\/bs_biotracker_cues>/g).length, 1);
  settings.narrativeStyle = '';
  assert.doesNotMatch(buildMainFlowCuePrompt(ctx, settings), /写法（用户指定/);
});

test('a pregnancy with another race: the fetus race rides with the naming payload; a later pregnancy with a different race renames only the pregnancy symptoms', () => {
  const { chatState, profile } = flavorSetup('人类', { stage: '孕早期' });
  profile().pregnant = { ...profile().pregnant, blockage: { key: 'food', severity: 0.3 }, fetuses: [{ embryoId: 1, race: '西方龙', weight: 1, health: 60 }] };
  const payload = buildSymptomFlavorPayload('甲', profile());
  assert.deepEqual(payload.fetus_races, ['西方龙']);
  assert.ok(payload.fetus_race_intro.length, '带胎儿种族的短叙述');
  assert.match(buildSymptomFlavorSystemPrompt(), /人类怀了龙胎/);
  profile().base.pms = { keys: ['cravings'] };
  assert.equal(buildSymptomFlavorPayload('甲', { ...profile(), pregnant: { fetuses: profile().pregnant.fetuses } }).fetus_races, undefined, '只有经前症状时不看胎儿');

  setSymptomFlavor(profile(), 'blockage:food', '胃里发烫，打嗝带着硫磺味');
  setSymptomFlavor(profile(), 'pms:cravings', '半夜翻柜子找辣条');
  profile().base.bodyCueSnapshot = { symptoms: ['blockage:food'], symptomsSeen: ['blockage:food'] };
  assert.deepEqual(syncSymptomFlavorIdentity(chatState), [], '第一次只记');
  assert.equal(profile().symptomFlavorFetalRaces, '西方龙');
  profile().pregnant.fetuses = [];
  assert.deepEqual(syncSymptomFlavorIdentity(chatState), [], '没怀孕时不动');
  profile().pregnant.fetuses = [{ embryoId: 2, race: '西方龙', weight: 1, health: 60 }];
  assert.deepEqual(syncSymptomFlavorIdentity(chatState), [], '再怀同一族照旧沿用');
  assert.equal(profile().symptomFlavors['blockage:food'], '胃里发烫，打嗝带着硫磺味');
  profile().pregnant.fetuses = [{ embryoId: 3, race: '人类', weight: 1, health: 60 }];
  assert.deepEqual(syncSymptomFlavorIdentity(chatState), ['甲']);
  assert.equal(profile().symptomFlavors['blockage:food'], undefined, '换了种族的胎，孕期症状重来');
  assert.equal(profile().symptomFlavors['pms:cravings'], '半夜翻柜子找辣条', '经前照旧');
  assert.deepEqual(profile().base.bodyCueSnapshot.symptomsSeen, [], '重新提一次');
});

test('1.6.7 high uterine pressure is told once per wave as a body feeling, without the consequence', () => {
  const { chatState } = setup();
  applyToolCall(chatState, { name: 'bsDebugInjectPregnancy', arguments: { female: '甲', fetusCount: 1, equivalentDays: 150 } });
  chatState.characters['甲'].profile.base.uterinePressure = 9999;
  applyToolCall(chatState, { name: 'bsPassedTime', arguments: { minute: 10 } });
  assert.deepEqual(events(chatState), ['刚刚发生：甲小腹一阵阵发紧、坠胀，不太舒服']);
  applyToolCall(chatState, { name: 'bsPassedTime', arguments: { minute: 10 } });
  assert.deepEqual(events(chatState), [], '同一波不重复');
});

test('1.6.7 a labour stall is told once until the contractions come back; the placenta is told after the birth', () => {
  const realRandom = Math.random;
  try {
    const chatState = laborChat({ base: { stage: '第一产程', uterinePressure: 0 } });
    chatState.characters['艾拉'].profile.immune = { realisticLabor: true };
    Math.random = () => 0;
    applyToolCall(chatState, { name: 'bsPassedTime', arguments: { hour: 1 } });
    assert.ok(chatState.characters['艾拉'].profile.base.laborStallCued);
    assert.ok(events(chatState).includes('刚刚发生：艾拉的宫缩变弱、变稀，产程停住了'));
    applyToolCall(chatState, { name: 'bsPassedTime', arguments: { hour: 1 } });
    assert.deepEqual(events(chatState).filter((cue) => cue.includes('停住')), [], '还在停就不重复');
  } finally {
    Math.random = realRandom;
  }

  const chatState = laborChat();
  const seen = [];
  for (let i = 0; i < 120 && !seen.some((cue) => cue.includes('排出了胎盘')); i += 1) {
    applyToolCall(chatState, { name: 'bsPassedTime', arguments: { hour: 1 } });
    seen.push(...events(chatState));
  }
  // 1.7.5：产后组织逐件排出，按实际项目称呼
  assert.ok(seen.includes('刚刚发生：艾拉排出了胎盘'), seen.join(' / '));
  assert.ok(seen.findIndex((cue) => cue.includes('生下了')) < seen.findIndex((cue) => cue.includes('排出了胎盘')));
});

test('1.6.7 restriction lines: extended pregnancy bans rupture and labour; none after the waters broke or outside the late stages', () => {
  const restrictions = (chatState) => updateNarrativeCues(chatState, 0).filter((cue) => cue.startsWith('限制：'));
  const extended = laborChat({ base: { stage: '延产期' } });
  assert.deepEqual(restrictions(extended), ['限制：艾拉在延产期：不会破水，也不会发动分娩']);
  const overdue = laborChat({ base: { stage: '逾期' } });
  assert.deepEqual(restrictions(overdue), ['限制：艾拉还没破水：不要写破水、羊水流出；还没到第二产程：不要写孩子经产道生下来（剖腹等手术产照剧情写）']);
  const prodromal = laborChat({ base: { stage: '产兆前驱' } });
  assert.deepEqual(restrictions(prodromal), ['限制：艾拉还没破水：不要写破水、羊水流出；还没到第二产程：不要写孩子经产道生下来（剖腹等手术产照剧情写）']);
  // 助产破水后同一轮立刻拿掉「还没破水」限制
  assert.equal(applyToolCall(prodromal, { name: 'bsAssistFetalPosition', arguments: { female: '艾拉', action: 'rupture' } }).applied, true);
  assert.deepEqual(restrictions(prodromal), ['限制：艾拉还没到第二产程：不要写孩子经产道生下来（剖腹等手术产照剧情写）']);
  const ruptured = laborChat({ base: { stage: '第一产程' }, pregnant: { fetuses: [{ embryoId: 1, fathers: '莱昂', gender: '女', embryoType: '胎生', tendencyAngle: 0, affinity: 0, amnionDurability: 0 }] } });
  assert.deepEqual(restrictions(ruptured), ['限制：艾拉还没到第二产程：不要写孩子经产道生下来（剖腹等手术产照剧情写）']);
  const unrupturedSecond = laborChat({ base: { stage: '第二产程' }, pregnant: { fetuses: [{ embryoId: 1, fathers: '莱昂', gender: '女', embryoType: '胎生', tendencyAngle: 0, affinity: 0, amnionDurability: 100 }] } });
  assert.deepEqual(restrictions(unrupturedSecond), ['限制：艾拉还没破水：不要写破水、羊水流出']);
  const second = laborChat({ base: { stage: '第二产程' }, pregnant: { fetuses: [{ embryoId: 1, fathers: '莱昂', gender: '女', embryoType: '胎生', tendencyAngle: 0, affinity: 0, amnionDurability: 0 }] } });
  assert.deepEqual(restrictions(second), []);
  const { ctx, settings, chatState } = setup('甲', { stage: '孕中期' });
  assert.deepEqual(restrictions(chatState), []);
  chatState.narrativeCues = ['限制：甲还没破水：不要写破水、羊水流出'];
  assert.match(buildMainFlowCuePrompt(ctx, settings), /以「限制：」开头的是系统还没结算的事，正文不能抢先写成已经发生。/);
});

test('1.6.7 high uterine pressure: late-pregnancy aware vs unaware wording, and a second wave cues again', () => {
  const aware = pregnantChat({ days: 230, base: { stage: '孕晚期', uterinePressure: 9999 }, pregnant: { prenatalCare: 'normal' } });
  applyToolCall(aware.chatState, { name: 'bsPassedTime', arguments: { minute: 10 } });
  assert.deepEqual(events(aware.chatState), ['刚刚发生：艾拉的肚子一阵阵发紧、发硬，又不像真的要生']);
  // 降回安全区后再冲高，算新一波
  aware.profile().base.uterinePressure = 0;
  aware.profile().cooldown = {};
  applyToolCall(aware.chatState, { name: 'bsPassedTime', arguments: { minute: 10 } });
  aware.profile().base.uterinePressure = 9999;
  applyToolCall(aware.chatState, { name: 'bsPassedTime', arguments: { minute: 10 } });
  assert.deepEqual(events(aware.chatState), ['刚刚发生：艾拉的肚子一阵阵发紧、发硬，又不像真的要生']);

  const unaware = pregnantChat({ days: 230, base: { stage: '孕晚期', uterinePressure: 9999 }, pregnant: { prenatalCare: null } });
  applyToolCall(unaware.chatState, { name: 'bsPassedTime', arguments: { minute: 10 } });
  assert.deepEqual(events(unaware.chatState), ['刚刚发生：艾拉小腹一阵阵发紧、坠胀，不太舒服']);
});

test('1.6.7 obstructions (shoulder dystocia & twin lock), re-cue after clearing, stall recovery, and internal flags stay hidden', () => {
  const realRandom = Math.random;
  try {
    // 肩难产（头已出、肩卡住：真实分娩＋宫压到顶＋体力耗尽）
    const shoulder = laborChat({
      base: { stage: '第二产程', uterinePressure: 999, vitality: 0 },
      pregnant: {
        laborPhase: '胎体娩出', laborHours: 1.9, effectiveLaborHours: 1.9, laborBirthNumber: 1, presentingEmbryoId: 1,
        fetuses: [{ embryoId: 1, fathers: '莱昂', gender: '女', embryoType: '胎生', weight: 1.4, tendencyAngle: 0, descentStage: 2, affinity: 0, amnionDurability: 0 }],
      },
    });
    shoulder.characters['艾拉'].profile.immune = { realisticLabor: true };
    Math.random = () => 0.99;
    applyToolCall(shoulder, { name: 'bsPassedTime', arguments: { hour: 1 } });
    assert.equal(shoulder.characters['艾拉'].profile.base.obstructionCued, 'shoulder_dystocia');
    assert.ok(events(shoulder).includes('刚刚发生：艾拉的孩子头已经出来了，肩膀却卡住，生不下来'));

    // 双胎互锁＋解开后再卡会再给一次
    const twinLock = laborChat({
      base: { stage: '第二产程', uterinePressure: 100 },
      pregnant: {
        laborPhase: '胎体下降', laborHours: 0, effectiveLaborHours: 0, laborBirthNumber: 1, presentingEmbryoId: 1, fetusesCount: 2,
        fetuses: [
          { embryoId: 1, fathers: '莱昂', gender: '女', embryoType: '胎生', weight: 1, tendencyAngle: 180, descentStage: 0, affinity: 0, amnionDurability: 0 },
          { embryoId: 2, fathers: '莱昂', gender: '男', embryoType: '胎生', weight: 1, tendencyAngle: 0, descentStage: 0, inletIntruder: true, affinity: -30, amnionDurability: 100 },
        ],
      },
    });
    twinLock.characters['艾拉'].profile.immune = { realisticLabor: true };
    Math.random = () => 0.99;
    applyToolCall(twinLock, { name: 'bsPassedTime', arguments: { minute: 30 } });
    assert.equal(twinLock.characters['艾拉'].profile.base.obstructionCued, 'twin_lock');
    assert.ok(events(twinLock).includes('刚刚发生：艾拉的产程卡住了：臀位的先露胎与头位的另一胎在骨盆入口互锁'));
    // 助产把第 2 胎转开解开互锁后，obstructionCued 立刻清掉
    assert.equal(applyToolCall(twinLock, { name: 'bsAssistFetalPosition', arguments: { female: '艾拉', action: 'rotate', fetusIndex: 1, targetAngle: 30 } }).applied, true);
    assert.equal(twinLock.characters['艾拉'].profile.base.obstructionCued, undefined, '解开阻塞应清掉去重记号');
    // 若再次出现互锁，能再次给提示
    Object.assign(twinLock.characters['艾拉'].profile.pregnant.fetuses[0], { tendencyAngle: 180, descentStage: 0 });
    Object.assign(twinLock.characters['艾拉'].profile.pregnant.fetuses[1], { tendencyAngle: 0, descentStage: 0, inletIntruder: true });
    applyToolCall(twinLock, { name: 'bsPassedTime', arguments: { minute: 30 } });
    assert.ok(events(twinLock).includes('刚刚发生：艾拉的产程卡住了：臀位的先露胎与头位的另一胎在骨盆入口互锁'), '解开后再卡要再给');

    // 停滞恢复后再停滞会再次提醒，且内部记号不泄露到提示词
    const { ctx, settings, chatState } = setup('艾拉', { stage: '第一产程', uterinePressure: 0 });
    Object.assign(chatState.characters['艾拉'].profile, laborChat({ base: { stage: '第一产程', uterinePressure: 0 } }).characters['艾拉'].profile);
    chatState.characters['艾拉'].profile.immune = { realisticLabor: true };
    Math.random = () => 0;
    applyToolCall(chatState, { name: 'bsPassedTime', arguments: { hour: 1 } });
    assert.equal(chatState.characters['艾拉'].profile.base.laborStallCued, true);
    assert.doesNotMatch(buildMainFlowPrompt(ctx, settings), /laborStallCued|obstructionCued/);
    assert.doesNotMatch(JSON.stringify(buildTrackerPayload(ctx, settings, 'manual')), /laborStallCued|obstructionCued/);
    events(chatState);
    // 宫缩恢复（宫压回升、不判停滞）→ 再变弱停滞
    chatState.characters['艾拉'].profile.base.uterinePressure = 100;
    Math.random = () => 0.99;
    applyToolCall(chatState, { name: 'bsPassedTime', arguments: { hour: 1 } });
    assert.equal(chatState.characters['艾拉'].profile.base.laborStallCued, undefined);
    chatState.characters['艾拉'].profile.base.uterinePressure = 0;
    Math.random = () => 0;
    applyToolCall(chatState, { name: 'bsPassedTime', arguments: { hour: 1 } });
    assert.ok(events(chatState).includes('刚刚发生：艾拉的宫缩变弱、变稀，产程停住了'), '宫缩回来后再停要再给');
  } finally {
    Math.random = realRandom;
  }
});

test('1.6.7 immersive needs: one line per present character, skips absent and held needs, silent in story mode', () => {
  const { chatState } = setup('甲', { stage: '卵泡期', days: 0 });
  const yi = state.createDefaultFemaleState('乙');
  yi.initialized = true;
  Object.assign(yi.profile.base, { stage: '卵泡期', days: 0, isHere: true });
  const bing = state.createDefaultFemaleState('丙');
  bing.initialized = true;
  Object.assign(bing.profile.base, { stage: '卵泡期', days: 0, isHere: false });
  chatState.characters['乙'] = yi;
  chatState.characters['丙'] = bing;
  chatState.characters['甲'].profile.metabolism = { ...chatState.characters['甲'].profile.metabolism, urine: 145, food: 110 };
  yi.profile.metabolism = { ...yi.profile.metabolism, sleep: 85, food: 115 };
  bing.profile.metabolism = { ...bing.profile.metabolism, urine: 145 };
  // 乙正在忍着饿意：只进忍着提示，不重复进「需求：」
  applyToolCall(chatState, { name: 'bsAdjustMetabolism', arguments: { female: '乙', options: { hold: { needs: ['food'], reason: '斋戒' } }, reason: '斋戒' } });

  chatState.narrativeDensity = 'immersive';
  const cues = updateNarrativeCues(chatState, 1);
  const needs = cues.filter((cue) => cue.startsWith('需求：'));
  assert.deepEqual(needs, [
    '需求：甲想上厕所（快到极限）、饿了（很难受了）',
    '需求：乙困了（开始难耐）',
  ]);
  assert.ok(cues.some((cue) => cue.includes('乙正忍着饿意（斋戒）')));

  chatState.narrativeDensity = 'story';
  assert.deepEqual(updateNarrativeCues(chatState, 2).filter((cue) => cue.startsWith('需求：')), []);
});

test('1.6.7 symptom stage bands: 5 bands with pseudopregnancy sharing early and postpartum separate; band switch rolls pregnancy flavors without bloat', () => {
  assert.equal(getSymptomStageBand('孕早期'), 'early');
  assert.equal(getSymptomStageBand('假孕期'), 'early');
  assert.equal(getSymptomStageBand('孕中期'), 'mid');
  assert.equal(getSymptomStageBand('孕晚期'), 'late');
  assert.equal(getSymptomStageBand('临产期'), 'late');
  assert.equal(getSymptomStageBand('产兆前驱'), 'late');
  assert.equal(getSymptomStageBand('第一产程'), 'late');
  assert.equal(getSymptomStageBand('逾期'), 'over');
  assert.equal(getSymptomStageBand('延产期'), 'over');
  assert.equal(getSymptomStageBand('产后恢复'), 'postpartum');
  assert.equal(getSymptomStageBand('卵泡期'), '');
  assert.equal(getSymptomStageBand('胚前期'), '');

  const { ctx, settings, chatState, profile } = flavorSetup('精灵', { stage: '假孕期' });
  profile().pregnant = { blockage: { key: 'food', severity: 0.3 }, somatic: { key: 'dizziness' } };
  profile().base.pms = { keys: ['cravings'] };
  setSymptomFlavor(profile(), 'blockage:food', '指尖光散，闻甜味就反胃');
  setSymptomFlavor(profile(), 'somatic:dizziness', '起身时魔力发飘、眼前发白');
  setSymptomFlavor(profile(), 'pms:cravings', '半夜偷啃蜜渍果干');
  profile().base.bodyCueSnapshot = { symptoms: ['blockage:food', 'somatic:dizziness'], symptomsSeen: ['blockage:food', 'somatic:dizziness'] };

  assert.deepEqual(syncSymptomFlavorIdentity(chatState), [], '第一次只记档位');
  assert.equal(profile().symptomFlavorBand, 'early');

  // 假孕期 ↔ 孕早期同属 early，沿用不重洗
  profile().base.stage = '孕早期';
  assert.deepEqual(syncSymptomFlavorIdentity(chatState), [], '假孕与孕早共用 early 档');
  assert.equal(profile().symptomFlavors['blockage:food'], '指尖光散，闻甜味就反胃');

  // 跨到孕晚期（late）：滚动清掉孕期与躯体键，经前保留，最多带 3 条旧风味作新档语气参考
  profile().base.stage = '孕晚期';
  profile().pregnant = { blockage: { key: 'food', severity: 0.3 }, somatic: { key: 'breathless' } };
  assert.deepEqual(syncSymptomFlavorIdentity(chatState), ['甲']);
  assert.equal(profile().symptomFlavorBand, 'late');
  assert.equal(profile().symptomFlavors['blockage:food'], undefined);
  assert.equal(profile().symptomFlavors['somatic:dizziness'], undefined);
  assert.equal(profile().symptomFlavors['pms:cravings'], '半夜偷啃蜜渍果干', '经前保留');
  assert.deepEqual(profile().base.bodyCueSnapshot.symptomsSeen, [], '新档重新提一次');
  assert.deepEqual(profile().symptomFlavorCarryover, {
    'blockage:food': '指尖光散，闻甜味就反胃',
    'somatic:dizziness': '起身时魔力发飘、眼前发白',
  });

  // 提示词投影绝不泄露内部档位与参考栏位
  assert.doesNotMatch(buildMainFlowPrompt(ctx, settings), /symptomFlavorBand|symptomFlavorCarryover/);
  assert.doesNotMatch(JSON.stringify(buildTrackerPayload(ctx, settings, 'manual')), /symptomFlavorBand|symptomFlavorCarryover/);

  // 命名 payload 带 stage、stage_hint、previous_band_flavors；套用一次后 carryover 即删，绝不累积
  const payload = buildSymptomFlavorPayload('甲', profile());
  assert.equal(payload.stage, '孕晚期');
  assert.match(payload.stage_hint, /物理压迫/);
  assert.equal(payload.previous_band_flavors['blockage:food'], '指尖光散，闻甜味就反胃');
  assert.ok(payload.symptoms.some((item) => item.symptom === 'somatic:breathless'));

  const applied = applySymptomFlavorResult(profile(), payload, {
    names: {
      'blockage:food': '魔力被大肚顶在胸口，吃两口就发闷',
      'somatic:breathless': '胸口发紧，吸气时灵流断断续续',
    },
  });
  assert.deepEqual(applied.sort(), ['blockage:food', 'somatic:breathless']);
  assert.equal(profile().symptomFlavorCarryover, undefined, 'carryover 用完即清');

  // 孕晚期 → 临产期同属 late，不重洗；进延产期（over）和产后恢复（postpartum）各滚一次
  profile().base.stage = '临产期';
  assert.deepEqual(syncSymptomFlavorIdentity(chatState), [], '孕晚与临产同属 late');
  profile().base.stage = '延产期';
  assert.deepEqual(syncSymptomFlavorIdentity(chatState), ['甲'], '进入 over 档滚动覆盖');
  assert.equal(profile().symptomFlavorBand, 'over');
  setSymptomFlavor(profile(), 'somatic:pelvicOverload', '骨盆像坠了铅石，连魔力都往下沉');
  profile().base.stage = '产后恢复';
  assert.deepEqual(syncSymptomFlavorIdentity(chatState), ['甲'], '进入 postpartum 档滚动覆盖');
  assert.equal(profile().symptomFlavorBand, 'postpartum');
  assert.equal(profile().symptomFlavors['somatic:pelvicOverload'], undefined);
  assert.equal(profile().symptomFlavors['pms:cravings'], '半夜偷啃蜜渍果干');
});

test('1.6.7 somatic symptoms: pure body sensation by band, plain in realistic mode, LLM-flavored in fantasy mode, and postpartum cues skip pregnancy growth', async () => {
  const realRandom = Math.random;
  try {
    // 1. 按档位抽躯体症状，且纯体感不改八意、活力、情压
    const { chatState, profile } = flavorSetup('人类', { stage: '产后恢复', days: 1 });
    profile().metabolism = { excretion: 10, urine: 10, stool: 10, hunger: 10, food: 10, thirst: 10, sleep: 10, milk: 10, odor: 10, companionship: 10 };
    profile().base.vitality = 90;
    profile().base.psyStress = 40;
    Math.random = () => 0;
    applyToolCall(chatState, { name: 'bsPassedTime', arguments: { day: 1 } });
    assert.ok(['afterpains', 'soreness', 'weakness', 'nightSweats'].includes(profile().pregnant?.somatic?.key), '产后只抽产后躯体池');
    assert.equal(profile().base.psyStress, 40, '纯体感不改情压');

    // 2. 写实模式下不发命名请求，直接给人类惯例原文；产后提示写「新出现的产后不适」，不写肚子变大或不知情怀孕
    const realistic = flavorSetup('人类', { stage: '产后恢复', days: 1 });
    realistic.profile().pregnant = {};
    updateNarrativeCues(realistic.chatState, 1);
    realistic.profile().pregnant = { somatic: { key: 'afterpains' } };
    realistic.profile().base.bust = 120; // 产后不报罩杯／肚子变大
    assert.deepEqual(updateNarrativeCues(realistic.chatState, 2), [], '先压着等命名流程');
    let fetches = 0;
    const origFetch = globalThis.fetch;
    globalThis.fetch = async () => {
      fetches += 1;
      return { ok: true, json: async () => ({ choices: [{ message: { content: '{}' } }] }) };
    };
    try {
      const [line] = await nameHeldSymptoms({ ...realistic.settings, realisticWorld: true }, realistic.chatState);
      assert.equal(fetches, 0, '写实模式不发命名请求');
      assert.match(line, /新出现的产后不适：产后宫缩阵痛，喂奶时更明显/);
      assert.doesNotMatch(line, /罩杯|不知道自己怀孕/);
    } finally {
      globalThis.fetch = origFetch;
    }

    // 3. 非写实模式下躯体症状照种族＋阶段走 LLM 命名，主线显示「风味（原文）」
    const fantasy = flavorSetup('西方龙', { stage: '孕晚期', days: 220 });
    fantasy.profile().pregnant = { fetuses: [{ embryoId: 1, race: '西方龙', weight: 2000, health: 70 }], somatic: { key: 'breathless' } };
    const apiSettings = { apiUrl: 'https://symptoms.example.test/v1', apiKey: 'k', model: 'm', realisticWorld: false };
    const origFetch2 = globalThis.fetch;
    globalThis.fetch = async () => ({
      ok: true,
      status: 200,
      async text() {
        return JSON.stringify({ choices: [{ message: { content: JSON.stringify({ names: { 'somatic:breathless': '胸口闷得发烫，喘气带出零星热雾' } }) } }] });
      },
    });
    try {
      fantasy.profile().base.bodyCueSnapshot = { symptoms: [], symptomsSeen: [] };
      updateNarrativeCues(fantasy.chatState, 1);
      const [line] = await nameHeldSymptoms(apiSettings, fantasy.chatState);
      assert.match(line, /胸口闷得发烫，喘气带出零星热雾（胸闷气喘，走几步就得停下来换气）/);
      assert.match(describePregnancySymptoms(fantasy.profile().pregnant, fantasy.profile().symptomFlavors).join('；'), /胸口闷得发烫，喘气带出零星热雾（胸闷气喘/);
    } finally {
      globalThis.fetch = origFetch2;
    }
  } finally {
    Math.random = realRandom;
  }
});

test('1.6.7 listActiveSymptomBadges & metabolism immunity: unifies somatic/pms/blockage/acceleration/boon; metabolism immunity keeps somatic', () => {
  const { ctx, settings, profile } = flavorSetup('西方龙', { stage: '孕晚期', days: 230 });
  profile().pregnant = {
    fetuses: [{ embryoId: 1, race: '西方龙', weight: 2200, health: 75, selectedFather: '凯' }],
    blockage: { key: 'food', severity: 0.35 },
    acceleration: { key: 'urine', severity: 0.25 },
    boons: { need: { key: 'sleep', since: 0, until: 9999 }, halo: { since: 0, until: 9999, target: '凯' } },
    somatic: { key: 'breathless' },
  };
  profile().base.pms = { keys: ['cravings'] };
  setSymptomFlavor(profile(), 'somatic:breathless', '胸口发烫，喘气带火星');

  const all = listActiveSymptomBadges(profile());
  assert.deepEqual(all.map((b) => b.id), ['blockage:food', 'acceleration:urine', 'boon:sleep', 'boon:halo', 'somatic:breathless', 'pms:cravings']);
  const somaticBadge = all.find((b) => b.id === 'somatic:breathless');
  assert.equal(somaticBadge.typeLabel, '躯体');
  assert.equal(somaticBadge.glyph, '喘');
  assert.equal(somaticBadge.flavor, '胸口发烫，喘气带火星');
  assert.match(somaticBadge.tooltip, /躯体·胸闷气喘：胸口发烫，喘气带火星｜胸闷气喘/);
  const blockageBadge = all.find((b) => b.id === 'blockage:food');
  assert.equal(blockageBadge.detail, '阻塞 35%');
  const pmsBadge = all.find((b) => b.id === 'pms:cravings');
  assert.equal(pmsBadge.typeLabel, '经前');
  assert.equal(pmsBadge.glyph, '馋');

  // 开启代谢免疫后：阻塞／快积／慢积／经前隐藏，但光环与纯体感 somatic 仍然保留（UI 独立症状区块与主线提示词都看得到）
  profile().immune = { metabolism: true };
  const immuneBadges = listActiveSymptomBadges(profile());
  assert.deepEqual(immuneBadges.map((b) => b.id), ['boon:halo', 'somatic:breathless']);
  assert.deepEqual(listSymptomsToName({ ...profile(), symptomFlavors: {} }).map((e) => e.id), ['boon:halo', 'somatic:breathless']);
  assert.match(buildMainFlowPrompt(ctx, settings), /胸口发烫，喘气带火星/);
  assert.doesNotMatch(buildMainFlowPrompt(ctx, settings), /孕吐、消化不良/);
});

test('1.6.7 non-realistic somaticBandPool: invents 3 species-native somatic symptoms per band with 17 icon enums; realistic mode stays plain', async () => {
  assert.equal(SOMATIC_ICON_KEYS.length, 17);
  const { ctx, settings, chatState, profile } = flavorSetup('宝石人', { stage: '孕晚期', days: 225 });
  profile().pregnant = {
    fetuses: [{ embryoId: 1, race: '宝石人', weight: 1800, health: 80 }],
    somatic: { slot: 1, key: 'legCramp' },
  };
  assert.equal(needsSomaticBandPool(profile()), true);
  const payload = buildSymptomFlavorPayload('甲', profile());
  assert.equal(payload.symptoms, undefined, '带 slot 的躯体症状走自由池，不硬送人类 legCramp');
  assert.equal(payload.somatic_band_need.count, 3);
  assert.deepEqual(payload.somatic_band_need.icon_choices, [...SOMATIC_ICON_KEYS]);

  // 一次命名请求产出本档 3 格原生症状；不合法的 icon 自动退回 pain
  profile().base.bodyCueSnapshot = { symptoms: [], symptomsSeen: [] };
  syncSymptomFlavorIdentity(chatState);
  updateNarrativeCues(chatState, 1);
  const origFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => {
    calls += 1;
    return {
      ok: true,
      status: 200,
      async text() {
        return JSON.stringify({
          choices: [{
            message: {
              content: JSON.stringify({
                somatic_pool: [
                  { title: '晶面起雾', desc: '腹侧晶体蒙上细密白雾，光泽略显发闷', icon: 'shell' },
                  { title: '晶核微颤', desc: '受压处隐隐共振，连带着指节微微发麻', icon: 'glow' },
                  { title: '折光失衡', desc: '强光下容易眩目发晕，得闭眼缓一下', icon: 'unknown_icon' },
                ],
              }),
            },
          }],
        });
      },
    };
  };
  try {
    const apiSettings = { apiUrl: 'https://symptoms.example.test/v1', apiKey: 'k', model: 'm', realisticWorld: false };
    const [cue] = await nameHeldSymptoms(apiSettings, chatState);
    assert.equal(calls, 1);
    assert.equal(profile().somaticBandPool.length, 3);
    assert.equal(profile().somaticBandPool[2].icon, 'pain', '不认识的 icon 退回 pain');
    assert.match(cue, /晶核微颤：受压处隐隐共振/);
    assert.doesNotMatch(cue, /小腿抽筋/, '异种自由池不硬附人类原文');

    // 同档换抽到 slot 0：直接用本档池，不再请求；UI badge 拿到对应 icon 与标题
    profile().pregnant.somatic = { slot: 0, key: 'backache' };
    assert.equal(needsSomaticBandPool(profile()), false);
    const [badge] = listActiveSymptomBadges(profile());
    assert.equal(badge.shortLabel, '晶面起雾');
    assert.equal(badge.icon, 'shell');
    assert.match(buildMainFlowPrompt(ctx, settings), /晶面起雾：腹侧晶体蒙上细密白雾/);
    assert.doesNotMatch(buildMainFlowPrompt(ctx, settings), /somaticBandPool/);
    assert.doesNotMatch(JSON.stringify(buildTrackerPayload(ctx, settings, 'manual')), /somaticBandPool/);

    // 跨到 over 档（延产期）：清空旧 somaticBandPool，并保留 carryover 供下一档延续
    profile().base.stage = '延产期';
    assert.deepEqual(syncSymptomFlavorIdentity(chatState), ['甲']);
    assert.equal(profile().somaticBandPool, undefined);
    assert.ok(Object.values(profile().symptomFlavorCarryover || {}).some((v) => v.includes('晶面起雾')));
  } finally {
    globalThis.fetch = origFetch;
  }
});

test('症状风味送这一胎实际的胚型；只有经前症状时不送；没有的器官换成这一族的感受', () => {
  const make = (types, extra = {}) => ({ base: { race: '太岁', stage: '孕晚期' }, pregnant: { fetuses: types.map((embryoType, i) => ({ embryoId: i + 1, race: '太岁', embryoType })), blockage: { key: 'food' }, ...extra } });
  const payload = buildSymptomFlavorPayload('甲', make(['不定型', '不定型', '卵生']));
  assert.equal(payload.embryo_types.length, 2, '同胚型只说一次');
  assert.match(payload.embryo_types[0], /^不定型：/);
  assert.match(payload.embryo_types[1], /^卵生：/);
  const pms = make(['胎生'], { blockage: null });
  pms.base = { ...pms.base, stage: '黄体期', pms: { key: 'cravings', keys: ['cravings'] } };
  assert.equal(buildSymptomFlavorPayload('甲', pms)?.embryo_types, undefined);
  assert.match(buildSymptomFlavorSystemPrompt(), /她没有的器官或构造/);
});
