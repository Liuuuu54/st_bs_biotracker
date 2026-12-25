// 回归测试：写给追踪模型的工具提示不能原样进入主线叙事，避孕结果只提醒一轮。
import assert from 'node:assert/strict';
import test from 'node:test';

import * as state from '../scripts/state.js';
import { enablePooledConception } from '../scripts/pooled_reproduction.js';
import { applyToolCall, updateNarrativeCues } from '../scripts/tools.js';
import { buildMainFlowStatePrompt } from '../scripts/prompts/rules.js';
import { buildMainFlowPrompt, buildTrackerPayload } from '../scripts/tracker.js';

function setup(characters) {
  const ctx = { chatId: 'narrative', chat: [{ is_user: false, name: 'N', mes: '旅途中。' }], characters: [], name1: 'U', name2: 'N', extensionSettings: {}, saveSettingsDebounced() {} };
  const settings = state.getSettings(ctx);
  const chatState = state.getChatState(ctx, settings);
  for (const [name, stage, patch] of characters) {
    const ch = state.createDefaultFemaleState(name);
    ch.initialized = true;
    ch.profile.base.stage = stage;
    ch.profile.base.age = 24;
    patch?.(ch.profile);
    chatState.characters[name] = ch;
  }
  return { ctx, settings, chatState };
}

test('the narrator reads the same labor intensity as pain or pleasure per character', () => {
  const setLabor = (profile) => {
    profile.pregnant.laborPhase = '活跃期';
    profile.pregnant.laborPain = 7;
  };
  const { ctx, settings } = setup([
    ['甲', '第一产程', setLabor],
    ['乙', '第一产程', (profile) => {
      setLabor(profile);
      profile.immune.painPleasure = true;
    }],
  ]);
  const prompt = buildMainFlowPrompt(ctx, settings);
  const narrativeState = JSON.parse(prompt.match(/\[当前已注册角色状态\]\n(.+)/)[1]);
  assert.equal(narrativeState['甲'].profile.pain, '7（分娩）');
  assert.equal(narrativeState['乙'].profile.pain, '7（分娩；痛即为爽）');
  assert.match(prompt, /按等级写快感强弱，避免写成因痛而受苦、冒冷汗或求饶/);
});

test('high needs reach the narrator as a director cue, not as a tool order', () => {
  const { ctx, settings, chatState } = setup([['甲', '卵泡期', (p) => { p.metabolism = { ...p.metabolism, excretion: 149, hunger: 120 }; }]]);
  // 描写密度「沉浸」（1.6.2）维持旧写法：每项到高都提
  chatState.narrativeDensity = 'immersive';
  assert.equal(applyToolCall(chatState, { name: 'bsPassedTime', arguments: { minute: 10 } }).applied, true);
  const original = chatState.characters['甲'].profile.notify.thirdly;
  assert.match(original, /应优先使用 bsAdjustMetabolism/);

  const prompt = buildMainFlowPrompt(ctx, settings);
  assert.doesNotMatch(prompt, /bs(?:Adjust|Excrete)Metabolism|应优先|"notify"/);
  // 1.5.4 拆池：写主导的那一池（旧值整个落在尿池）；1.6.7 起主线不读 notify，改由导演每楼给一行
  const needs = (floor) => updateNarrativeCues(chatState, floor).filter((cue) => cue.startsWith('需求：'));
  assert.deepEqual(needs(1), ['需求：甲想上厕所（快到极限）、饿了（很难受了）']);
  assert.deepEqual(needs(2), ['需求：甲想上厕所（快到极限）、饿了（很难受了）'], '沉浸每楼都给');
  // 追踪模型仍要知道该用哪个工具
  assert.equal(buildTrackerPayload(ctx, settings, 'manual').existing_state['甲'].profile.notify.thirdly, original);
});

test('描写密度平衡（1.6.2）：日常需求不推「应优先处理」，只提到爆的与忍着的（附原因）', () => {
  const { chatState } = setup([['甲', '卵泡期', (p) => { p.metabolism = { ...p.metabolism, excretion: 149, hunger: 120 }; }]]);
  chatState.narrativeDensity = 'balanced';
  applyToolCall(chatState, { name: 'bsPassedTime', arguments: { minute: 10 } });
  const notify = chatState.characters['甲'].profile.notify.thirdly;
  assert.doesNotMatch(notify, /应优先/);
  assert.match(notify, /甲的生理需求（尿意:爆）/);
  assert.doesNotMatch(notify, /饿意:满/, '没忍着、没到爆的不提');
  applyToolCall(chatState, { name: 'bsAdjustMetabolism', arguments: { female: '甲', options: { hold: { needs: ['food'], reason: '斋戒' } }, reason: '斋戒中' } });
  assert.match(chatState.characters['甲'].profile.notify.thirdly, /忍着饿意:满（斋戒）/);
});

test('a condom result reaches only the next narration, then stays in the data only', () => {
  const { ctx, settings, chatState } = setup([['甲', '卵泡期']]);
  chatState.reproductiveSettings = { condomReliability: 0 };
  const run = (calls) => { chatState.lastOperationLogs = calls.map((args) => ({ ...args, ...applyToolCall(chatState, args) })); };
  run([
    { name: 'bsAddSperm', arguments: { female: '甲', male: 'M', race: '人类', action: 'insert', amount: 0, hasCondom: true } },
    { name: 'bsAddSperm', arguments: { female: '甲', male: 'M', race: '人类', action: 'deposit', amount: 20 } },
  ]);
  const next = buildMainFlowPrompt(ctx, settings);
  assert.match(next, /"lastCondomResult":\{[^}]*"condomFailed":true/);
  assert.match(next, /\[上轮已结算的生殖操作结果\]/);
  assert.match(next, /不要求本轮处理/);

  run([{ name: 'bsPassedTime', arguments: { hour: 8 } }]);
  const later = buildMainFlowPrompt(ctx, settings);
  assert.doesNotMatch(later, /lastCondomResult|上轮已结算的生殖操作结果/);
  assert.equal(chatState.characters['甲'].profile.lastCondomResult.condomFailed, true);
});

test('a rupture replaces the not-yet-ruptured ban in the same turn', () => {
  const { ctx, settings, chatState } = setup([['甲', '卵泡期']]);
  assert.equal(applyToolCall(chatState, { name: 'bsDebugInjectPregnancy', arguments: { female: '甲', fetusCount: 1, equivalentDays: 272 } }).applied, true);
  assert.equal(applyToolCall(chatState, { name: 'bsDebugSetProdromal', arguments: { female: '甲', progressPercent: 99 } }).applied, true);
  assert.equal(applyToolCall(chatState, { name: 'bsPassedTime', arguments: { hour: 3 } }).applied, true);
  assert.equal(chatState.characters['甲'].profile.base.stage, '第一产程');
  assert.match(chatState.characters['甲'].profile.notify.thirdly, /尚未破水/);

  assert.equal(applyToolCall(chatState, { name: 'bsAssistFetalPosition', arguments: { female: '甲', action: 'rupture' } }).applied, true);
  const notify = chatState.characters['甲'].profile.notify;
  assert.equal(notify.secondly, '甲破水了');
  assert.doesNotMatch(notify.thirdly, /尚未破水/);
  assert.match(notify.thirdly, /甲已破水/);
  assert.doesNotMatch(buildMainFlowPrompt(ctx, settings), /尚未破水|bsAssistFetalPosition/);
  const restrictions = updateNarrativeCues(chatState, 1).filter((cue) => cue.startsWith('限制：'));
  assert.deepEqual(restrictions, ['限制：甲还没到第二产程：不要写孩子经产道生下来（剖腹等手术产照剧情写）'], '破水后立刻拿掉「还没破水」限制');
});

test('an obstruction warning reaches the narrator without the tool advice', () => {
  const { ctx, settings, chatState } = setup([['甲', '卵泡期', (p) => { p.immune = { ...p.immune, realisticLabor: true }; }]]);
  applyToolCall(chatState, { name: 'bsDebugInjectPregnancy', arguments: { female: '甲', fetusCount: 1, equivalentDays: 272 } });
  chatState.characters['甲'].profile.pregnant.fetuses[0].tendencyAngle = 90;
  applyToolCall(chatState, { name: 'bsDebugSetProdromal', arguments: { female: '甲', progressPercent: 99 } });
  for (let i = 0; i < 4 && !/难产/.test(chatState.characters['甲'].profile.notify.firstly); i += 1) applyToolCall(chatState, { name: 'bsPassedTime', arguments: { minute: 30 } });
  assert.match(chatState.characters['甲'].profile.notify.firstly, /横位，无法入盆，可用 bsAssistFetalPosition/);
  const prompt = buildMainFlowPrompt(ctx, settings);
  assert.doesNotMatch(prompt, /\bbs[A-Z]\w*|难产警示/);
  // 1.6.7：卡住改由导演给一次「刚刚发生」，同一种卡法不重复
  assert.ok(updateNarrativeCues(chatState, 1).includes('刚刚发生：甲的产程卡住了：领头的胎儿呈横位，无法入盆'));
  applyToolCall(chatState, { name: 'bsPassedTime', arguments: { minute: 30 } });
  assert.equal(updateNarrativeCues(chatState, 2).some((cue) => cue.includes('卡住')), false);
});

test('a fertilized egg stays hidden from the narrator until it implants; the tracker still sees it', () => {
  const { ctx, settings, chatState } = setup([['甲', '排卵期', (p) => {
    p.bio.impregnationDifficulty = 0.01;
    p.base.eggs = 1;
    p.base.days = 0;
    p.base.sperms = [{ male: 'M', race: '人类', bloodline: { 人类: 1 }, bloodlineSource: 'pure', value: 30 }];
    enablePooledConception(p.base, 0, { seed: 'embryonic-clamp' });
  }]]);
  const profile = () => chatState.characters['甲'].profile;
  // 状态 JSON 注入时把 </ 转义成 <\/，解析前还原
  const narratedState = () => JSON.parse(buildMainFlowPrompt(ctx, settings).match(/\[当前已注册角色状态\]\n(.+)/)[1].split('<\\/').join('</'));
  // 受孕难度下限 0.1：暴露两天受精几乎必成，但仍是机率；钉住乱数，否则约数十轮会有一次没受精而失败。
  // 取 0.05 而不是 0：0 会让所有机率事件都成立，两颗卵还会融合成嵌合胎，通知变成「融合」
  const realRandom = Math.random;
  Math.random = () => 0.05;
  try {
    applyToolCall(chatState, { name: 'bsPassedTime', arguments: { day: 2 } });
  } finally {
    Math.random = realRandom;
  }
  assert.equal(profile().pregnant.fetuses.length > 0, true, 'fixture should fertilize');
  assert.match(profile().notify.secondly, /受精成功/);

  assert.doesNotMatch(buildMainFlowPrompt(ctx, settings), /受精成功/);
  assert.equal(narratedState()['甲'].profile.pregnant, undefined, 'no fetus data before implantation');
  const tracked = buildTrackerPayload(ctx, settings, 'manual').existing_state['甲'].profile;
  assert.match(tracked.notify.secondly, /受精成功/);
  assert.ok(tracked.pregnant.fetuses.length > 0);

  // 著床失败率照卵子品质（一般约 5%）：取 0.5 确保不判着床失败
  Math.random = () => 0.5;
  try {
    for (let day = 0; day < 40 && profile().base.stage !== '孕早期'; day += 1) applyToolCall(chatState, { name: 'bsPassedTime', arguments: { day: 1 } });
  } finally {
    Math.random = realRandom;
  }
  assert.equal(profile().base.stage, '孕早期');
  assert.ok(narratedState()['甲'].profile.pregnant, 'after implantation the narrator sees the pregnancy');
});

test('before the second stage the narrator is banned from writing the birth, without the tool hint', () => {
  const { ctx, settings, chatState } = setup([['甲', '卵泡期']]);
  applyToolCall(chatState, { name: 'bsDebugInjectPregnancy', arguments: { female: '甲', fetusCount: 1, equivalentDays: 265 } });
  applyToolCall(chatState, { name: 'bsPassedTime', arguments: { minute: 10 } });
  const profile = chatState.characters['甲'].profile;
  assert.equal(profile.base.stage, '临产期');
  assert.match(profile.notify.thirdly, /尚未进入第二产程：禁止描写胎儿经产道娩出、自然生下孩子；剖腹等手术产不受此限，可以照剧情写。若剧情已经写出自然分娩，以 bsChildbirth（mode=natural）同步/);
  const narration = buildMainFlowPrompt(ctx, settings);
  assert.doesNotMatch(narration, /mode=natural|尚未进入第二产程/);
  // 1.6.7：禁令改由导演每楼给「限制：」，不看密度
  for (const density of ['story', 'balanced', 'immersive']) {
    chatState.narrativeDensity = density;
    assert.ok(updateNarrativeCues(chatState, 1).includes('限制：甲还没破水：不要写破水、羊水流出；还没到第二产程：不要写孩子经产道生下来（剖腹等手术产照剧情写）'), density);
  }
  chatState.characters['甲'].profile.base.isHere = false;
  assert.equal(updateNarrativeCues(chatState, 2).some((cue) => cue.startsWith('限制：')), false, '不在场不给');
});

test('story contractions at term start the prodromal stage at once, and descend shortens it by half a stage', () => {
  const { chatState } = setup([['甲', '卵泡期']]);
  applyToolCall(chatState, { name: 'bsDebugInjectPregnancy', arguments: { female: '甲', fetusCount: 1, equivalentDays: 265 } });
  applyToolCall(chatState, { name: 'bsUpdateCharacterStatus', arguments: { female: '甲', options: { uterinePressure: 150 } } });
  const profile = () => chatState.characters['甲'].profile;
  assert.equal(profile().base.stage, '产兆前驱', 'no warning round when the story already shows the signs');
  assert.equal(profile().pregnant.prodromalRemainingHours, 48);
  applyToolCall(chatState, { name: 'bsAssistFetalPosition', arguments: { female: '甲', action: 'descend' } });
  assert.equal(profile().pregnant.prodromalRemainingHours, 24);
});

test('a small pressure rise at term still goes through the warning round', () => {
  const { chatState } = setup([['甲', '卵泡期']]);
  applyToolCall(chatState, { name: 'bsDebugInjectPregnancy', arguments: { female: '甲', fetusCount: 1, equivalentDays: 265 } });
  applyToolCall(chatState, { name: 'bsUpdateCharacterStatus', arguments: { female: '甲', options: { uterinePressure: 10 } } });
  assert.equal(chatState.characters['甲'].profile.base.stage, '临产期');
});

test('the prodromal stage lasts 48 hours regardless of birth difficulty', () => {
  const { chatState } = setup([['甲', '卵泡期', (p) => { p.base.race = '巨人'; }]]);
  applyToolCall(chatState, { name: 'bsDebugInjectPregnancy', arguments: { female: '甲', fetusCount: 1, equivalentDays: 265, race: '巨人' } });
  assert.ok(chatState.characters['甲'].profile.bio.birthDifficulty >= 3, 'fixture should be a hard birth');
  applyToolCall(chatState, { name: 'bsUpdateCharacterStatus', arguments: { female: '甲', options: { uterinePressure: 999 } } });
  assert.equal(chatState.characters['甲'].profile.pregnant.prodromalRemainingHours, 48);
});

test('bsChildbirth records a natural birth only when asked, and refuses it before late pregnancy', () => {
  const deliver = (equivalentDays, mode) => {
    const { chatState } = setup([['甲', '卵泡期']]);
    applyToolCall(chatState, { name: 'bsDebugInjectPregnancy', arguments: { female: '甲', fetusCount: 2, equivalentDays } });
    // 这项只验证分娩方式与孕龄限制。固定胎盘在宫顶，排除随机完全前置造成的顺产禁忌。
    for (const organ of chatState.characters.甲.profile.pregnant.nutrients || []) {
      if (organ.kind === 'placenta') organ.position = { height: -3, side: 0, face: 'posterior' };
    }
    const result = applyToolCall(chatState, { name: 'bsChildbirth', arguments: { female: '甲', ...(mode ? { mode } : {}) } });
    return { result, profile: chatState.characters['甲'].profile };
  };
  const natural = deliver(265, 'natural');
  assert.equal(natural.result.applied, true);
  assert.equal(natural.profile.experience.naturalBirthExperience, 1);
  assert.equal(natural.profile.experience.surgicalBirthExperience, 0);
  assert.equal(natural.profile.children.length, 2);

  const surgical = deliver(265);
  assert.equal(surgical.profile.experience.surgicalBirthExperience, 1, 'omitting mode stays a surgical birth');
  assert.equal(surgical.profile.experience.naturalBirthExperience, 0);

  const early = deliver(150, 'natural');
  assert.equal(early.result.applied, false, 'a mid-pregnancy delivery is a miscarriage, not a birth');
  assert.equal(early.profile.base.stage, '孕中期');
});

test('自订药物名录的药名送给主线，通用预设不送（1.5.3）', async () => {
  const { setDrugCatalogProvider, DEFAULT_DRUG_CATALOG } = await import('../scripts/repro_effects.js');
  const { ctx, settings } = setup([['甲', '卵泡期']]);
  try {
    setDrugCatalogProvider(() => DEFAULT_DRUG_CATALOG);
    assert.doesNotMatch(buildMainFlowPrompt(ctx, settings), /这个世界的生殖药物/);
    setDrugCatalogProvider(() => [{ name: '月神露', description: '精灵祭司调的助孕露', effects: [{ effect: 'fertility', strength: 'normal' }], days: 7 }]);
    const prompt = buildMainFlowPrompt(ctx, settings);
    assert.match(prompt, /\[这个世界的生殖药物\]\n- 月神露：精灵祭司调的助孕露/);
    const drugBlock = prompt.match(/\[这个世界的生殖药物\][\s\S]*?效果由系统结算/)[0];
    assert.doesNotMatch(drugBlock, /fertility|strength|days/, '药名段不送效果与数值');
  } finally {
    setDrugCatalogProvider(null);
  }
});

test('事后避孕走生殖干预后，结果照样只给主线看一轮（1.5.3）', async () => {
  const { projectNarrativeState } = await import('../scripts/prompts/rules.js');
  const state = { A: { profile: { base: { stage: '黄体期' }, lastEmergencyResult: { outcomes: [] } } } };
  const fresh = [{ name: 'bsReproductiveIntervention', female: 'A', applied: true, message: 'bsReproductiveIntervention applied to A（晨露汤）: 事后避孕.' }];
  assert.ok(projectNarrativeState(state, fresh).A.profile.lastEmergencyResult, '刚结算的那一轮看得到');
  assert.equal(projectNarrativeState(state, []).A.profile.lastEmergencyResult, undefined, '之后不再提醒');
  const other = [{ name: 'bsReproductiveIntervention', female: 'A', applied: true, message: 'bsReproductiveIntervention applied to A（月神露）: 助孕（7 天）.' }];
  assert.equal(projectNarrativeState(state, other).A.profile.lastEmergencyResult, undefined, '别的药不算');
});

test('主线状态把数值换成文字，追踪模型照旧给数字（1.5.3）', async () => {
  const { applyToolCall: apply } = await import('../scripts/tools.js');
  const { ctx, settings, chatState } = setup([['甲', '卵泡期', (p) => { p.base.vitality = 20; p.base.psyStress = 100; p.metabolism = { ...p.metabolism, hunger: 120, sleep: 10 }; }]]);
  // 「沉浸」才把每项分级都送（1.6.2）；平衡与剧情优先只送忍着与到爆的，另有测试
  settings.narrativeDensity = 'immersive';
  apply(chatState, { name: 'bsDebugInjectPregnancy', arguments: { female: '甲', mode: 'normal', father: 'U', race: '人类', fetusCount: 1, genders: '女', equivalentDays: 150 } });
  const narrated = JSON.parse(buildMainFlowPrompt(ctx, settings).match(/\[当前已注册角色状态\]\n(.+)/)[1].split('<\/').join('</'))['甲'].profile;
  assert.equal(narrated.base.vitality, '筋疲力尽', '20／125');
  assert.equal(narrated.base.psyStress, '濒临崩溃', '100／110');
  assert.equal(narrated.base.uterinePressure, '松弛');
  assert.equal(narrated.base.eggQuality, undefined, '卵子品质主线用不到');
  assert.equal(narrated.base.cycleLengthFactor, undefined);
  assert.deepEqual(narrated.metabolism, { hunger: '满' }, '没有的需求不列');
  assert.equal(typeof narrated.pregnant.bellySize, 'string');
  assert.equal(narrated.pregnant.fetuses[0].affinity, '一般');
  assert.ok(['偏小', '适中', '偏大'].includes(narrated.pregnant.fetuses[0].weight));
  assert.equal(narrated.pregnant.fetuses[0].eggQuality, undefined);
  const tracked = buildTrackerPayload(ctx, settings, 'manual').existing_state['甲'].profile;
  assert.equal(tracked.base.vitality, 20, '追踪模型要算增减，照旧给数字');
  assert.equal(tracked.metabolism.hunger, 120);
  assert.equal(chatState.characters['甲'].profile.base.vitality, 20, '不碰存档');
});

test('情压在初始值（上限一半）读作平稳', () => {
  const { ctx, settings } = setup([['乙', '卵泡期']]);
  const narrated = JSON.parse(buildMainFlowPrompt(ctx, settings).match(/\[当前已注册角色状态\]\n(.+)/)[1].split('<\/').join('</'))['乙'].profile;
  assert.equal(narrated.base.psyStress, '平稳');
  assert.equal(narrated.base.vitality, '精力充沛');
});

test('1.7.3 提示：转卵候选与储备双端隐藏，已决结果及手足记忆供追踪使用', () => {
  const { ctx, settings, chatState } = setup([['甲', '孕中期', p => {
    p.pregnant = { pregnantDays: 160, effectivePregnantDays: 160, fetusesCount: 3,
      fetalEvents: [{ origin: 'routine', pending: true, id: 32, time: '今天', kind: 'rest', content: '镜头外休息' }],
      fetuses: ['candidate', 'egg', 'live'].map((shellFate, i) => ({
        embryoType: '胎转卵生', embryoId: i + 1, talents: [], health: 50, weight: 1, conceivedAtDays: 0,
        shellFate, shellReserve: 0.290664428410767, shellEventBonus: 0.12345, shellDecidedAt: 140,
        memories: i ? [] : [{ who: 2, kind: 'kicked', count: 1, lastAt: 0 }],
      })) };
  }]]);
  const source = chatState.characters['甲'].profile.pregnant;
  const before = structuredClone(source.fetuses);
  const main = buildMainFlowPrompt(ctx, settings);
  const tracker = buildTrackerPayload(ctx, settings);
  for (const text of [main, JSON.stringify(tracker)]) {
    assert.doesNotMatch(text, /shell(?:Reserve|Fate|EventBonus|DecidedAt)|candidate|0\.290664428410767/);
  }
  const tracked = tracker.existing_state['甲'].profile.pregnant;
  assert.equal(tracked.pendingOffscreen[0].routineId, 32);
  assert.match(tracked.prenatalCare, /^未察觉（没设方针/);
  assert.match(tracked.fetuses[0].memories.join(''), /第2胎/);
  assert.doesNotMatch(tracked.fetuses[0].placenta || '', /已转卵|已定生胎/);
  assert.match(tracked.fetuses[1].placenta, /已转卵/);
  assert.match(tracked.fetuses[2].placenta, /已定生胎/);
  assert.match(main, /"prenatalCare":\s*"未察觉"/);
  assert.doesNotMatch(main, /cognition 必须附|pendingOffscreen|routineId|"memories"|踢过第2胎|已转卵|已定生胎/);
  assert.deepEqual(source.fetuses, before);
  source.prenatalCare = 'normal';
  assert.match(buildMainFlowPrompt(ctx, settings), /"prenatalCare":\s*"一般"/);
});

test('1.7.3 提示：待孵蛋只送枚数与每枚胎数，保留存档交接资料', () => {
  const { ctx, settings, chatState } = setup([['乙', '产后观察', p => {
    p.hatchingEggs = [{ shellMaturity: 0.984321, members: [
      { embryoId: 2, memory: [{ who: '记忆哨兵' }], reserve: 0.347812 },
      { embryoId: 3, memory: null },
    ] }];
  }]]);
  const eggs = chatState.characters['乙'].profile.hatchingEggs;
  const before = structuredClone(eggs);
  for (const text of [buildMainFlowPrompt(ctx, settings), JSON.stringify(buildTrackerPayload(ctx, settings))]) {
    assert.doesNotMatch(text, /shellMaturity|记忆哨兵|0\.347812/);
    assert.match(text, /待孵蛋1枚（2胎）/);
  }
  assert.deepEqual(chatState.characters['乙'].profile.hatchingEggs, before);
});

test('DEF-03 孕中孕只指向可见胎序，宿主隐藏或释放后不暴露内部编号', () => {
  for (const mode of ['visible', 'hidden', 'released']) {
    const { ctx, settings, chatState } = setup([['甲', '孕晚期', p => {
      p.pregnant = { pregnantDays: 230, effectivePregnantDays: 230, fetusesCount: 3, fetuses: [
        { embryoId: 81, conceivedAtDays: 20 },
        { embryoId: 95173, conceivedAtDays: mode === 'hidden' ? 30 : 0 },
        { embryoId: 99, nestedInEmbryoId: 95173, nestedReleased: mode === 'released', revealed: true, conceivedAtDays: 60 },
      ] };
    }]]);
    const tracker = buildTrackerPayload(ctx, settings);
    const main = buildMainFlowPrompt(ctx, settings);
    assert.doesNotMatch(main + JSON.stringify(tracker), /nestedInEmbryoId|95173/);
    for (const text of [main, JSON.stringify(tracker.existing_state)]) {
      if (mode === 'visible') assert.match(text, /在第1胎体内/);
      else assert.doesNotMatch(text, /在第[0-9]+胎体内/);
    }
    assert.equal(chatState.characters['甲'].profile.pregnant.fetuses[2].nestedInEmbryoId, 95173);
  }
});

test('DEF-03 直接生成主线也隐藏追踪专用资料，不改原始对象', async () => {
  const { projectNarrativeState } = await import('../scripts/prompts/rules.js');
  const source = { A: { profile: {
    pregnant: { prenatalCare: '未察觉（那条 cognition 必须附 prenatalCare）', pendingOffscreen: [{routineId:7}],
      fetuses: [{ nestedInEmbryoId: 99, shellFate:'candidate', shellReserve:0.5123, memories:['记忆哨兵'] }] },
    hatchingEggs: [{ shellMaturity:0.87, members:[{memory:['记忆哨兵']}] }],
  } } };
  const original = structuredClone(source);
  const view = projectNarrativeState(source);
  assert.doesNotMatch(JSON.stringify(view), /nestedInEmbryoId|shellFate|shellReserve|shellMaturity|记忆哨兵|pendingOffscreen|cognition/);
  assert.equal(view.A.profile.pregnant.prenatalCare, '未察觉');
  assert.deepEqual(source, original);
});

test('叙事体验：主线年龄按整岁和婴儿日月龄显示，不修改记录或追踪年龄', () => {
  const ages = [0,1/365,65/365,2.71428];
  const {ctx,settings} = setup([['甲','产后观察', p => {
    p.base.age = 29.00312785388132;
    p.children = ages.map((age,i)=>({age,name:'子'+i}));
  }]]);
  const main = buildMainFlowPrompt(ctx,settings);
  const profile = JSON.parse(main.match(/\[当前已注册角色状态\]\n(.+)/)[1])['甲'].profile;
  assert.equal(profile.base.age,29);
  assert.deepEqual(profile.children.map(c=>c.age),['刚出生','1天','2个月',2]);
  const tracked = buildTrackerPayload(ctx,settings).existing_state['甲'].profile;
  assert.equal(tracked.base.age,29.00312785388132);
  assert.deepEqual(tracked.children.map(c=>c.age),ages);
});

test('叙事体验：保留混血比例与共生核阻塞，纯种父方和待孵蛋不重复列细节', () => {
  const {ctx,settings}=setup([['甲','孕晚期',p=>{
    p.pregnant={pregnantDays:245,effectivePregnantDays:245,fetusesCount:2,
      fetuses:[{embryoId:1,embryoType:'不定型',nutrientId:1,fatherRace:'人类',fatherBloodline:{人类:1},fatherBloodlineSource:'pure',conceivedAtDays:0},
        {embryoId:2,embryoType:'胎生',fatherRace:'人类x精灵',fatherBloodline:{人类:0.5,精灵:0.5},conceivedAtDays:10,revealed:true}],
      nutrients:[{id:1,kind:'amorphous',state:'active',embryoIds:[1],integrity:1,position:{face:'posterior',height:0,side:0}}]};
    p.hatchingEggs=[{members:[{race:'鸟人'},{race:'鸟人'}]}];
  }]]);
  const main=buildMainFlowPrompt(ctx,settings);
  assert.match(main,/尚未孵化/);
  const p=JSON.parse(main.match(/\[当前已注册角色状态\]\n(.+)/)[1])['甲'].profile;
  const [pure,mixed]=p.pregnant.fetuses;
  assert.match(pure.placenta,/共生核堵住宫颈口，不能顺产/);
  assert.equal(pure.fatherRace,'人类');
  assert.equal(pure.fatherBloodline,undefined);
  assert.equal(pure.conceivedAtDays,undefined);
  assert.deepEqual(mixed.fatherBloodline,{人类:0.5,精灵:0.5});
  assert.equal(mixed.conceivedAtDays,10);
  assert.equal(p.hatchingEggs,'待孵蛋1枚（2胎）');
  assert.deepEqual(buildTrackerPayload(ctx,settings).existing_state['甲'].profile.pregnant.fetuses[0].fatherBloodline,{人类:1});
});

function pregnancyRows(count) {
  return Array.from({length:count}, (_,i) => ({
    embryoId:i+1, race:i===0?'西方龙':'人类', embryoType:i===0?'胎转卵生':'胎生',
    fatherRace:i===0?'西方龙':'人类', fathers:'甲父', gender:'女', conceivedAtDays:0,
    weight:1, health:80, amnionDurability:100, tags:[], tendencyAngle:0,
  }));
}

test('RC-01 未着床的胎数、种族和特殊来历不进入主线附加说明，追踪仍看得到', () => {
  const {ctx,settings,chatState}=setup([['乙','卵泡期',p=>{
    const fetuses=pregnancyRows(3);
    fetuses[0].tags=['identical'];
    Object.assign(p.pregnant,{fetuses,fetusesCount:3});
  }]]);
  assert.equal(buildTrackerPayload(ctx,settings).existing_state.乙.profile.pregnant.fetuses.length,3);
  assert.equal(buildTrackerPayload(ctx,settings,'mainflow').existing_state.乙.profile.pregnant,undefined);
  const single=buildMainFlowPrompt(ctx,settings);
  assert.doesNotMatch(single,/妊娠生理偏移补充设定|本轮出现的特殊胎儿来历|西方龙|本次妊娠】/);
  const other=state.createDefaultFemaleState('丙');
  other.initialized=true;
  other.profile.base.stage='孕中期';
  other.profile.pregnant.fetuses=pregnancyRows(6).slice(1);
  chatState.characters.丙=other;
  const main=buildMainFlowPrompt(ctx,settings);
  assert.match(main,/丙本次妊娠】/);
  assert.doesNotMatch(main,/乙本次妊娠】|本轮出现的特殊胎儿来历|西方龙/);
  state.getChatState(ctx,settings).characters.乙.profile.base.isHere=false;
  assert.equal(buildTrackerPayload(ctx,settings,'mainflow').existing_state.乙.profile.pregnant,undefined);
  assert.equal(buildTrackerPayload(ctx,settings).existing_state.乙.profile.pregnant.fetusesCount,3);
});

for (const count of [2,5,11]) test('RC-02 跨种孕期与引擎一致 '+count,()=>{
  const {ctx,settings,chatState}=setup([['甲','孕中期',p=>{
    Object.assign(p.bio,{gestationSpeciesSpeed:1,birthDifficulty:1,breedTolerance:1.25});
    Object.assign(p.pregnant,{pregnantDays:120,effectivePregnantDays:120,fetuses:pregnancyRows(count),fetusesCount:count});
  }]]);
  assert.ok(applyToolCall(chatState,{name:'bsPassedTime',arguments:{hour:1}}).applied);
  const {bio}=chatState.characters.甲.profile;
  const main=buildMainFlowPrompt(ctx,settings);
  assert.equal(280/bio.gestationSpeciesSpeed,1120);
  const birth=Number(bio.birthDifficulty.toFixed(2)), tolerance=Number(bio.breedTolerance.toFixed(2));
  if(count>=5) assert.ok(main.includes(`孕期约1120天，分娩难度${birth}，承载耐受${tolerance}，`));
  else {
    assert.match(main,/妊娠长度偏移: 1120天/);
    assert.ok(main.includes('分娩难度偏移: '+birth+'（'));
    assert.ok(main.includes('承载耐受偏移: '+tolerance+'（'));
  }
});

test('RC-01/02 隐藏慢胎与待着床胎不影响可见偏移，揭晓后才参与',()=>{
  const {ctx,settings,chatState}=setup([['甲','孕中期',p=>{
    const fetuses=pregnancyRows(6);
    Object.assign(fetuses[0],{conceivedAtDays:40,revealed:false});
    fetuses.push({...fetuses[0],embryoId:7,pendingImplantation:true});
    Object.assign(p.pregnant,{pregnantDays:120,effectivePregnantDays:120,fetuses,fetusesCount:7});
  }]]);
  assert.ok(applyToolCall(chatState,{name:'bsPassedTime',arguments:{minute:1}}).applied);
  const p=chatState.characters.甲.profile;
  const slow=p.pregnant.fetuses.find(f=>f.embryoId===1);
  slow.revealed=false;
  assert.equal(280/p.bio.gestationSpeciesSpeed,1120);
  assert.match(buildMainFlowPrompt(ctx,settings),/甲本次妊娠】孕期约280天，分娩难度1\.32，/);
  const current=state.getChatState(ctx,settings).characters.甲.profile.pregnant.fetuses;
  assert.ok(current.some(f=>f.pendingImplantation));
  current.find(f=>f.embryoId===1).revealed=true;
  assert.match(buildMainFlowPrompt(ctx,settings),/甲本次妊娠】孕期约1120天，分娩难度2\.1，/);
});

test('RC-02 多产物种按正常窝数起算耐受，不受快进重复折减', () => {
  const {ctx, settings, chatState} = setup([['甲','孕中期', p => {
    Object.assign(p.base, {race:'史萊姆', bloodline:{'史萊姆':1}});
    Object.assign(p.bio, {breedTolerance:2});
    Object.assign(p.pregnant, {pregnantDays:120, effectivePregnantDays:120, fetuses:pregnancyRows(5), fetusesCount:5});
  }]]);
  for (const hour of [1,24]) {
    assert.ok(applyToolCall(chatState,{name:'bsPassedTime',arguments:{hour}}).applied);
    assert.equal(chatState.characters.甲.profile.bio.breedTolerance,1.84);
    assert.match(buildMainFlowPrompt(ctx,settings), /承载耐受1\.84，/);
  }
});

test('RC-01 真实受精后尚未着床，主线不报偏移，着床后恢复说明', () => {
  const {ctx,settings,chatState}=setup([['乙','卵泡期',p=>{
    Object.assign(p.base,{days:3,eggs:3,vitality:100,bodySize:4,race:'人类'});
    p.bio.identicalProbability=0;
    p.cooldown.naturalOvulationUsed=true;
    p.immune.metabolism=true;
    enablePooledConception(p.base,0,{seed:'native-event-tools'});
    for (const egg of p.base.spermPool.eggs) egg.threshold=egg.remainingHazard=0.01;
  }]]);
  for (const action of ['insert','deposit']) {
    const r=applyToolCall(chatState,{name:'bsAddSperm',arguments:{female:'乙',male:'A',race:'人类',action,amount:action==='deposit'?100:0}});
    assert.ok(r.applied,r.message);
  }
  assert.ok(applyToolCall(chatState,{name:'bsPassedTime',arguments:{hour:12}}).applied);
  assert.equal(chatState.characters.乙.profile.pregnant.fetuses.length,3);
  assert.doesNotMatch(buildMainFlowPrompt(ctx,settings),/妊娠生理偏移补充设定|妊娠共通规则|"fetuses"/);
  assert.ok(applyToolCall(chatState,{name:'bsPassedTime',arguments:{day:8}}).applied);
  assert.match(buildMainFlowPrompt(ctx,settings),/妊娠生理偏移补充设定/);
});

test('RC-02 追踪资料预览从可见血统还原种族，混血比例与主线相同', () => {
  const {ctx,settings,chatState}=setup([['甲','孕中期',p=>{
    const fetuses=pregnancyRows(5);
    Object.assign(fetuses[0],{race:'西方龙x人类',bloodline:{西方龙:0.8,人类:0.2}});
    Object.assign(p.pregnant,{pregnantDays:120,effectivePregnantDays:120,fetuses,fetusesCount:5});
  }]]);
  assert.ok(applyToolCall(chatState,{name:'bsPassedTime',arguments:{minute:1}}).applied);
  const manual=buildTrackerPayload(ctx,settings);
  const before=structuredClone(manual.existing_state);
  const summary=text=>text.split('\n').find(line=>line.startsWith('【甲本次妊娠】'));
  const expected=summary(buildMainFlowPrompt(ctx,settings));
  assert.ok(expected && !expected.includes('孕期约280天'));
  assert.equal(summary(buildMainFlowStatePrompt(manual)),expected);
  assert.deepEqual(manual.existing_state,before);
});
