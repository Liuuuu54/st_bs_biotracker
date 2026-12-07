// 灰度（gray-box）测试：不打真实 LLM，但走真实的 payload 组装 → 系统提示词组装 →
// 模拟模型回应 → applyToolCallsResult 全管线，验证衣柜系统在“模型视角”下的输入输出。
import assert from 'node:assert/strict';
import test from 'node:test';

import * as state from '../scripts/state.js';
import { buildTrackerPayload } from '../scripts/tracker.js';
import { buildTrackerSystemPrompt } from '../scripts/prompts/rules.js';
import { applyToolCallsResult } from '../scripts/tools.js';

const CHAT_KEY = 'pipeline-chat';

function makeCharacter(name, overrides = {}) {
  return {
    name,
    initialized: true,
    profile: {
      base: {
        stage: '卵泡期', days: 3, isHere: true, age: 24, race: '人类', derivedType: null,
        vitality: 80, libido: 20, uterinePressure: 10, psyStress: 30,
        vitalityLevel: 4, psyStressLevel: 4, eggs: 1, sperms: [],
        ...overrides.base,
      },
      bio: {},
      metabolism: { excretion: 20, hunger: 30, sleep: 10, milk: 5, odor: 10, companionship: 15 },
      descriptions: { normalDescription: [{ name: '外貌', value: '黑发碧眼', updatedAt: 0 }], pregnantDescription: [] },
      diary: [],
      notify: {},
      ...overrides.profile,
    },
  };
}

function makeContext() {
  const chatState = {
    characters: {
      艾拉: makeCharacter('艾拉', {
        profile: {
          wardrobe: {
            enabled: true,
            items: [
              { id: 1, name: '白色连身裙', note: '及膝雪纺，方领。', slot: 'main', parts: ['连身裙'], fitProfile: { masking: 'medium', support: 'normal', capacity: 'fitted', convenience: 'normal' } },
              { id: 2, name: '衬衫牛仔裤', note: '白衬衫配直筒牛仔裤。', slot: 'main', parts: ['白衬衫', '牛仔裤'], fitProfile: { masking: 'high', support: 'normal', capacity: 'fitted', convenience: 'convenient' } },
              { id: 3, name: '蕾丝内衣', note: '浅色蕾丝，贴身。', slot: 'accessory', category: 'underwear', effects: ['support_up'] },
              { id: 4, name: '针织外套', note: '米色开衫。', slot: 'accessory', category: 'outerwear', effects: ['masking_up'] },
            ],
          },
          outfit: { mainItemId: 1, accessoryItemIds: [3, 4], transientItems: [], wearState: '敞开', pregFit: null },
        },
      }),
      贝拉: makeCharacter('贝拉', {
        base: { stage: '产后恢复', days: 10, isHere: true, age: 27 },
        profile: {
          wardrobe: {
            enabled: true,
            items: [{ id: 1, name: '孕妇裙', note: '高腰伞形。', slot: 'main', fitProfile: { masking: 'medium', support: 'normal', capacity: 'stretch', convenience: 'normal' } }],
          },
          outfit: { mainItemId: 1, accessoryItemIds: [], transientItems: [], wearState: '整齐', pregFit: null },
        },
      }),
      幕外子: makeCharacter('幕外子', {
        base: { stage: '黄体期', days: 2, isHere: false },
        profile: {
          wardrobe: {
            enabled: true,
            items: [{ id: 1, name: '和服', note: '藏青碎花。', slot: 'main', fitProfile: { masking: 'high', support: 'normal', capacity: 'fitted', convenience: 'inconvenient' } }],
          },
          outfit: { mainItemId: 1, accessoryItemIds: [], transientItems: [], wearState: '整齐', pregFit: null },
        },
      }),
    },
    snapshots: [],
    lastOperationLogs: [],
  };
  const ctx = {
    chatId: CHAT_KEY,
    characters: [],
    chat: [
      { name: '用户', is_user: true, mes: '（雨越下越大）先进屋吧。' },
      { name: '艾拉', is_user: false, mes: '艾拉抱着湿透的外套点点头。' },
    ],
    name1: '用户',
    name2: '艾拉',
    extensionSettings: {
      bs_biotracker: { enabled: true, chatStates: { [CHAT_KEY]: chatState } },
    },
    saveSettingsDebounced() {},
  };
  globalThis.SillyTavern = { getContext: () => ctx };
  return ctx;
}

test('diary limit zero blocks writes and reminders while retaining stored entries', () => {
  const ctx = makeContext();
  const settings = state.getSettings(ctx);
  const chatState = state.getChatState(ctx, settings);
  const write = (content) => ({ name: 'bsWriteDiary', arguments: { female: '艾拉', time: content, content } });
  const advance = { name: 'bsPassedTime', arguments: { day: 1 } };
  applyToolCallsResult(ctx, { tool_calls: [advance, write('原有日记')] });
  assert.match(chatState.characters['艾拉'].profile.notify.thirdly, /bsWriteDiary/);

  settings.diaryRecentLimit = 0;
  const payload = buildTrackerPayload(ctx, settings);
  assert.equal(payload.diary_enabled, false);
  assert.ok(!payload.available_tools.some((tool) => tool.name === 'bsWriteDiary'));
  assert.doesNotMatch(JSON.stringify(payload.existing_state), /bsWriteDiary|原有日记/);

  const result = applyToolCallsResult(ctx, { tool_calls: [advance, write('关闭后尝试写入')] });
  assert.deepEqual(result.logs.map(({ applied }) => applied), [true, false]);
  assert.match(result.logs[1].message, /日记系统已在系统页关闭/);
  assert.doesNotMatch(JSON.stringify(chatState.characters['艾拉'].profile.notify), /bsWriteDiary/);
  assert.deepEqual(chatState.characters['艾拉'].profile.diary.map(({ content }) => content), ['原有日记']);

  settings.diaryRecentLimit = 5;
  applyToolCallsResult(ctx, { tool_calls: [advance, write('重开后的日记')] });
  assert.match(chatState.characters['艾拉'].profile.notify.thirdly, /bsWriteDiary/);
  assert.deepEqual(chatState.characters['艾拉'].profile.diary.map(({ content }) => content), ['原有日记', '重开后的日记']);
});

test('tracker payload sends a slim catalog and detailed current items outside the wear-fit window', () => {
  const ctx = makeContext();
  const settings = state.getSettings(ctx);
  settings.chatStates[CHAT_KEY].skillBaselinePrompt = '只追踪正格冒险技能。';
  const payload = buildTrackerPayload(ctx, settings);
  assert.equal(payload.wardrobe_enabled, true);
  assert.equal(payload.skill_baseline_prompt, '只追踪正格冒险技能。');

  const aila = payload.existing_state['艾拉'];
  const dress = aila.profile.wardrobe.items.find((item) => item.id === 1);
  assert.equal(dress.masking, undefined, 'non-pregnancy payload omits the four dimensions');
  assert.equal(dress.note, undefined, 'unworn catalog entries remain compact');
  const currentDress = aila.profile.outfit.currentItems.find((item) => item.id === 1);
  assert.equal(currentDress.note, '及膝雪纺，方领。', 'current item keeps narrative detail');
  assert.deepEqual(currentDress.parts, ['连身裙']);
  const innerwear = aila.profile.wardrobe.items.find((item) => item.id === 3);
  assert.equal(innerwear.category, 'underwear');
  assert.equal(aila.profile.outfit.wearState, '敞开');
  assert.equal(aila.profile.outfit.currentWearText, '白色连身裙（敞开） + 针织外套（内着：蕾丝内衣）');
});

test('tracker payload keeps four dimensions only on current items inside the wear-fit window', () => {
  const ctx = makeContext();
  const settings = state.getSettings(ctx);
  // pregFit 是惰性刷新：由工具执行（bsPassedTime/bsChangeOutfit 等）触发，payload 只序列化。
  applyToolCallsResult(ctx, { tool_calls: [{ name: 'bsChangeOutfit', arguments: { female: '贝拉', mainItemId: 1 } }] });
  const payload = buildTrackerPayload(ctx, settings);
  const bella = payload.existing_state['贝拉'];
  const dress = bella.profile.wardrobe.items.find((item) => item.id === 1);
  assert.equal(dress.masking, undefined, 'catalog stays slim even during postpartum');
  assert.equal(bella.profile.outfit.currentItems.find((item) => item.id === 1)?.masking, 6, 'current item keeps derived dimensions');
  assert.equal(typeof bella.profile.outfit.pregFit?.gap?.masking, 'number', 'postpartum pregFit is computed');
  assert.equal(bella.profile.pregnant.bellySize > 0, true, 'postpartum belly size is sent and non-zero early in recovery');
});

test('offscreen characters get a slim wardrobe with outfit summary for re-entry changes', () => {
  const ctx = makeContext();
  const payload = buildTrackerPayload(ctx, state.getSettings(ctx));
  const off = payload.existing_state['幕外子'];
  assert.equal(off.offscreen, true);
  assert.equal(off.profile.wardrobe.items.some((item) => item.name === '和服'), true);
  assert.equal(off.profile.wardrobe.items[0].note, undefined, 'offscreen items stay slim');
  assert.equal(off.profile.outfit.currentWearText, '和服');
  assert.equal(off.profile.outfit.wearState, '整齐');
});

test('tracker system prompt carries the wardrobe rules only when a wardrobe exists', () => {
  const ctx = makeContext();
  const payload = buildTrackerPayload(ctx, state.getSettings(ctx));
  const prompt = buildTrackerSystemPrompt(state.DEFAULT_SYSTEM_PROMPT, null, payload);
  assert.match(prompt, /\[wardrobe \/ outfit\]/);
  assert.match(prompt, /衣柜无需预先准备/);
  assert.match(prompt, /mainItemId=null.*衣着未记录/);
  assert.match(prompt, /scope=owned/, 'atomic lazy creation rule is included');
  assert.match(prompt, /fitProfile/, 'semantic tier contract is included');
  assert.doesNotMatch(prompt, /配件单项只能 -3 到 3/);

  const disabled = buildTrackerSystemPrompt(state.DEFAULT_SYSTEM_PROMPT, null, { ...payload, wardrobe_enabled: false });
  assert.doesNotMatch(disabled, /\[wardrobe \/ outfit\]/);
});

test('a simulated model response drives the full apply pipeline and refreshes the payload', () => {
  const ctx = makeContext();
  const settings = state.getSettings(ctx);
  const simulatedModelReply = {
    tool_calls: [
      { name: 'bsChangeOutfit', arguments: { female: '艾拉', mainItemId: '衬衫牛仔裤', accessoryItemIds: ['针织外套'], wearState: '湿透' } },
    ],
  };
  const { logs } = applyToolCallsResult(ctx, simulatedModelReply);
  assert.equal(logs.length, 1);
  assert.equal(logs[0].applied, true, logs[0].message);

  const outfit = settings.chatStates[CHAT_KEY].characters['艾拉'].profile.outfit;
  assert.equal(outfit.mainItemId, 2, 'name reference resolved to the id');
  assert.deepEqual(outfit.accessoryItemIds, [4]);
  assert.equal(outfit.wearState, '湿透');

  const payload = buildTrackerPayload(ctx, settings);
  assert.equal(
    payload.existing_state['艾拉'].profile.outfit.currentWearText,
    '衬衫牛仔裤（湿透） + 针织外套',
    'next round the model sees the updated wear summary',
  );
});

test('visualCue keeps only the latest event with a rising seq, survives later rounds and never enters the model payload', () => {
  const ctx = makeContext();
  const settings = state.getSettings(ctx);
  const first = applyToolCallsResult(ctx, {
    tool_calls: [{
      name: 'bsImplantEmbryo',
      arguments: { female: '艾拉', provider: '委托者', race: '人类', fathers: '父方', fatherRace: '人类', count: 1 },
    }],
  });
  assert.equal(first.logs[0].applied, true, first.logs[0].message);
  const profile = () => settings.chatStates[CHAT_KEY].characters['艾拉'].profile;
  assert.deepEqual((({ type, seq }) => ({ type, seq }))(profile().visualCue), { type: 'surrogacy', seq: 1 });
  assert.equal(buildTrackerPayload(ctx, settings).existing_state['艾拉'].profile.visualCue, undefined);

  applyToolCallsResult(ctx, { tool_calls: [] });
  assert.deepEqual((({ type, seq }) => ({ type, seq }))(profile().visualCue), { type: 'surrogacy', seq: 1 }, 'kept until the UI plays it');

  state.setVisualCue(profile(), 'fertilization');
  assert.deepEqual((({ type, seq }) => ({ type, seq }))(profile().visualCue), { type: 'fertilization', seq: 2 }, 'a later event replaces it');
  assert.equal(state.setVisualCue(profile(), 'unknown'), null);
  assert.deepEqual((({ type, seq }) => ({ type, seq }))(profile().visualCue), { type: 'fertilization', seq: 2 });
});

test('empty description patches are a no-op instead of wiping the field', () => {
  const ctx = makeContext();
  const settings = state.getSettings(ctx);
  const before = settings.chatStates[CHAT_KEY].characters['艾拉'].profile.descriptions.normalDescription;
  assert.equal(before.length > 0, true, 'seed has content to protect');
  applyToolCallsResult(ctx, {
    tool_calls: [{ name: 'bsSetDescription', arguments: { female: '艾拉', options: { normalDescription: '' } } }],
  });
  assert.deepEqual(
    settings.chatStates[CHAT_KEY].characters['艾拉'].profile.descriptions.normalDescription,
    before,
    'an empty-string patch must not erase the stored description',
  );
});

test('tracker prompt injects pregnantDescription initialization until the field is established', () => {
  const ctx = makeContext();
  const settings = state.getSettings(ctx);

  // 贝拉处于产后恢复且 pregnantDescription 为空 → 应注入初始化段与规范。
  // 注意：guide 常驻文本也提及「[pregnantDescription 初始化]」作为例外条款，
  // 因此这里匹配的是完整段落结构（标题 + 点名行），而不是裸标题字样。
  const INIT_SECTION = /\[pregnantDescription 初始化\]\n- 角色 /;
  const payload = buildTrackerPayload(ctx, settings);
  const prompt = buildTrackerSystemPrompt(state.DEFAULT_SYSTEM_PROMPT, settings.registryDescriptionGuides, payload);
  assert.match(prompt, INIT_SECTION);
  assert.match(prompt, /角色 贝拉 已进入/);
  assert.match(prompt, /供养/, 'the schema text is included');
  assert.doesNotMatch(prompt, /角色 [^\n]*艾拉/, 'non-pregnant characters are not named');

  // 建立首批子字段（空栏位首写路径）后 → 注入消失。
  const { logs } = applyToolCallsResult(ctx, {
    tool_calls: [{ name: 'bsSetDescription', arguments: { female: '贝拉', options: { pregnantDescription: '供养|胎盘已排出，子宫收缩恢复中;;症状|恶露仍未净;;' } } }],
  });
  assert.equal(logs[0].applied, true, logs[0].message);
  const nextPrompt = buildTrackerSystemPrompt(state.DEFAULT_SYSTEM_PROMPT, settings.registryDescriptionGuides, buildTrackerPayload(ctx, settings));
  assert.doesNotMatch(nextPrompt, INIT_SECTION);
});

test('a failed reference in a simulated reply is logged and leaves state untouched', () => {
  const ctx = makeContext();
  const settings = state.getSettings(ctx);
  const { logs } = applyToolCallsResult(ctx, {
    tool_calls: [{ name: 'bsChangeOutfit', arguments: { female: '艾拉', mainItemId: '不存在的衣服' } }],
  });
  assert.equal(logs[0].applied, false);
  assert.match(logs[0].message, /unknown main item/);
  assert.equal(settings.chatStates[CHAT_KEY].characters['艾拉'].profile.outfit.mainItemId, 1);
});

test('priority names focus the tracker without excluding other registered characters', () => {
  const ctx = makeContext();
  const settings = state.getSettings(ctx);
  settings.targetNames = '艾拉\n幕外子,不存在';

  const payload = buildTrackerPayload(ctx, settings);
  assert.deepEqual(payload.priority_character_names, ['艾拉', '幕外子']);
  assert.deepEqual(payload.tracked_females.sort(), ['艾拉', '贝拉', '幕外子'].sort());

  const prompt = buildTrackerSystemPrompt(state.DEFAULT_SYSTEM_PROMPT, null, payload);
  assert.match(prompt, /\[优先追踪角色\]/);
  // 名字只在 payload（1.5.4）：系统提示词逐字不变才吃得到快取
  assert.match(prompt, /payload\.priority_character_names/);
  assert.doesNotMatch(prompt, /艾拉、幕外子/);
  assert.match(prompt, /不是过滤器/);
  assert.match(prompt, /\[逐角色检查清单\]/);
  assert.match(prompt, /每名恰好一笔/);
});

test('着衣系统总开关：开启时即使全员衣着未记录也送衣柜工具；关闭时工具、说明与 wardrobe／outfit 全不送，模型硬叫也不执行', () => {
  const ctx = makeContext();
  const settings = state.getSettings(ctx);
  for (const item of Object.values(settings.chatStates[CHAT_KEY].characters)) {
    item.profile.wardrobe = { enabled: true, items: [] };
    item.profile.outfit = { mainItemId: null, accessoryItemIds: [], transientItems: [], wearState: '整齐', pregFit: null };
  }
  const on = buildTrackerPayload(ctx, settings);
  assert.equal(on.wardrobe_enabled, true);
  assert.equal(on.available_tools.some((tool) => tool.name === 'bsChangeOutfit'), true);
  // 删衣物要有明确触发情境，否则模型想不到用 bsChangeOutfit 的 discardItemIds
  assert.match(buildTrackerSystemPrompt(state.DEFAULT_SYSTEM_PROMPT, null, on), /衣柜也要跟着剧情减少.*撕毁报废.*只是脱下、换下、弄脏送洗不删/);
  assert.match(on.available_tools.find((tool) => tool.name === 'bsChangeOutfit').description, /送人、卖掉、遗失/);
  assert.equal('outfit' in on.existing_state['艾拉'].profile, true, '开启后未记录的角色也送，才能直接换装');

  settings.wardrobeSystemEnabled = false;
  settings.chatStates[CHAT_KEY].characters['贝拉'].profile.outfit.mainItemId = 0;
  const off = buildTrackerPayload(ctx, settings);
  assert.equal(off.wardrobe_enabled, false);
  assert.equal(off.available_tools.some((tool) => ['bsChangeOutfit', 'bsAddWardrobeItem', 'bsRemoveWardrobeItem'].includes(tool.name)), false);
  assert.doesNotMatch(buildTrackerSystemPrompt(state.DEFAULT_SYSTEM_PROMPT, null, off), /\[wardrobe \/ outfit\]/);
  for (const item of Object.values(off.existing_state)) {
    assert.equal('wardrobe' in item.profile, false);
    assert.equal('outfit' in item.profile, false);
  }

  const { logs } = applyToolCallsResult(ctx, { tool_calls: [{ name: 'bsChangeOutfit', arguments: { female: '艾拉', mainItemId: 0 } }] });
  assert.equal(logs[0].applied, false);
  assert.match(logs[0].message, /着衣系统已在系统页关闭/);
  assert.equal(settings.chatStates[CHAT_KEY].characters['艾拉'].profile.outfit.mainItemId, null);
});

test('技能系统总开关：关闭时技能工具、图鉴、基准、说明与角色／胎儿／孩子的技能天赋全不送，模型硬叫也不执行', () => {
  const ctx = makeContext();
  const settings = state.getSettings(ctx);
  const chatState = settings.chatStates[CHAT_KEY];
  chatState.skillCatalog = [{ id: 1, name: '剑术', description: '用剑战斗' }];
  chatState.skillBaselinePrompt = '只追踪冒险技能';
  const aila = chatState.characters['艾拉'];
  aila.profile.skills = [{ skillId: 1, level: 2, exp: 0 }];
  aila.profile.talents = [{ skillId: 1, level: 1, exp: 0 }];
  aila.profile.children = [{ name: '小艾', talents: [{ skillId: 1, level: 1, exp: 0 }] }];

  const on = buildTrackerPayload(ctx, settings);
  assert.equal(on.skill_enabled, true);
  assert.equal(on.skill_catalog.length, 1);
  assert.equal(on.available_tools.some((tool) => tool.name === 'bsTrainSkill'), true);
  const onPrompt = buildTrackerSystemPrompt(state.DEFAULT_SYSTEM_PROMPT, null, on);
  assert.match(onPrompt, /\[skills \/ talents\]/);
  assert.match(onPrompt, /本聊天技能基准/);

  settings.skillSystemEnabled = false;
  const off = buildTrackerPayload(ctx, settings);
  assert.equal(off.skill_enabled, false);
  assert.equal('skill_catalog' in off, false);
  assert.equal('skill_baseline_prompt' in off, false);
  assert.equal(off.available_tools.some((tool) => ['bsTrainSkill', 'bsRegisterSkillDefinition'].includes(tool.name)), false);
  const offProfile = off.existing_state['艾拉'].profile;
  assert.equal('skills' in offProfile, false);
  assert.equal('talents' in offProfile, false);
  assert.equal('talents' in offProfile.children[0], false);
  const offPrompt = buildTrackerSystemPrompt(state.DEFAULT_SYSTEM_PROMPT, null, off);
  assert.doesNotMatch(offPrompt, /\[skills \/ talents\]|skill_catalog|talents|本聊天技能基准/);
  assert.match(offPrompt, /\[children\]/);

  const { logs } = applyToolCallsResult(ctx, { tool_calls: [{ name: 'bsTrainSkill', arguments: { female: '艾拉', skill: '剑术', skillExp: 500 } }] });
  assert.equal(logs[0].applied, false);
  assert.match(logs[0].message, /技能系统已在系统页关闭/);
  assert.deepEqual(aila.profile.skills, [{ skillId: 1, level: 2, exp: 0 }]);
});

test('状态视图省略空值与非妊娠期的孕态描述；outfit.mainItemId=null 保留', () => {
  const ctx = makeContext();
  const settings = state.getSettings(ctx);
  const aila = settings.chatStates[CHAT_KEY].characters['艾拉'];
  aila.profile.descriptions = { normalDescription: [{ name: '外貌', value: '黑发', updatedAt: 0 }], pregnantDescription: [{ name: '孕态', value: '隆起', updatedAt: 0 }] };
  aila.profile.base.derivedType = null;
  aila.profile.base.sperms = [];
  aila.profile.outfit.mainItemId = null;
  const sent = buildTrackerPayload(ctx, settings).existing_state['艾拉'].profile;
  assert.deepEqual(sent.descriptions.normalDescription, { 外貌: '黑发' }, '模型看到的是 { 字段名: 内容 }，不带 updatedAt');
  assert.equal('pregnantDescription' in sent.descriptions, false, '卵泡期不送孕态描述');
  assert.equal('derivedType' in sent.base, false);
  assert.equal('sperms' in sent.base, false);
  assert.equal('children' in sent, false);
  assert.equal(sent.outfit.mainItemId, null, '衣着未记录的 null 要保留');

  aila.profile.base.stage = '孕中期';
  aila.profile.pregnant = { pregnantDays: 140, effectivePregnantDays: 140, fetuses: [] };
  const pregnant = buildTrackerPayload(ctx, settings).existing_state['艾拉'].profile;
  assert.deepEqual(pregnant.descriptions.pregnantDescription, { 孕态: '隆起' });
});

test('1.5.2 对话历法：送今天的日期与历法说明、年龄换成当地的岁；推进时间的 year 照历法', async () => {
  const { setCalendarProvider } = await import('../scripts/calendar.js');
  const { applyToolCall } = await import('../scripts/tools.js');
  const calendar = { mode: 'custom', era: '帝国历', months: Array.from({ length: 10 }, (_, i) => ({ name: `第${i + 1}月`, days: 50 })), start: { year: 312, month: 3, day: 9 } };
  setCalendarProvider(() => calendar);
  try {
    const ctx = makeContext();
    const settings = state.getSettings(ctx);
    const payload = buildTrackerPayload(ctx, settings);
    assert.match(payload.calendar_note, /今天是 帝国历 312年 第3月9日/);
    assert.equal(payload.existing_state['贝拉'].profile.base.age, 19, '27 个地球年 = 9855 天 ≈ 19.7 个 500 天的年，法定 19 岁（1.5.3）');
    assert.match(String(payload.existing_state['贝拉'].profile.base.birthday || ''), /月\d+日$/, '附上生日');
    const prompt = buildTrackerSystemPrompt(state.DEFAULT_SYSTEM_PROMPT, null, payload);
    assert.match(prompt, /\[对话历法\]/);
    assert.match(prompt, /bsPassedTime 的 month、year 照这个历法换算/);
    const chatState = settings.chatStates[CHAT_KEY];
    const before = Number(chatState.minutesPassed) || 0;
    applyToolCall(chatState, { name: 'bsPassedTime', arguments: { year: 1 } });
    assert.equal(chatState.minutesPassed - before, 500 * 24 * 60, '一个当地年 = 500 天');
  } finally {
    setCalendarProvider(null);
  }
  const ctx = makeContext();
  const plain = buildTrackerPayload(ctx, state.getSettings(ctx));
  assert.equal(plain.calendar_note, undefined, '没设历法不送');
  assert.equal(plain.existing_state['贝拉'].profile.base.age, 27);
});

test('追踪请求的快取顺序（1.5.4）：系统提示词每轮逐字不变，payload 先放不变的、最后才是状态与对话；卡片描述与世界书不重复', async () => {
  const calendar = await import('../scripts/calendar.js');
  const cal = calendar.normalizeCalendar({ mode: 'custom', era: '星历', months: [{ name: '霜月', days: 40 }, { name: '雪月', days: 40 }], start: { year: 1, month: 1, day: 1 } });
  calendar.setCalendarProvider(() => cal);
  try {
    const ctx = { chatId: 'cache-order', name1: 'U', name2: 'N', characterId: 0, characters: [{ name: 'N', description: '卡片描述', avatar: 'n.png' }], chat: [{ is_user: false, name: 'N', mes: '午后。' }], extensionSettings: {}, saveSettingsDebounced() {} };
    globalThis.SillyTavern = { getContext: () => ctx };
    const settings = state.getSettings(ctx);
    const chatState = state.getChatState(ctx, settings);
    const ch = state.createDefaultFemaleState('甲');
    ch.initialized = true;
    Object.assign(ch.profile.base, { stage: '卵泡期', age: 24 });
    chatState.characters['甲'] = ch;
    const first = buildTrackerPayload(ctx, settings, 'manual');
    const { applyToolCall } = await import('../scripts/tools.js');
    applyToolCall(chatState, { name: 'bsPassedTime', arguments: { hour: 30 } });
    const second = buildTrackerPayload(ctx, settings, 'poll');
    assert.equal(buildTrackerSystemPrompt(state.DEFAULT_SYSTEM_PROMPT, null, first), buildTrackerSystemPrompt(state.DEFAULT_SYSTEM_PROMPT, null, second), '过了一天多，系统提示词一字不差');
    const keys = Object.keys(second);
    const at = (key) => keys.indexOf(key);
    assert.ok(at('available_tools') < at('existing_state') && at('character_description') < at('existing_state'), '工具与角色卡在状态之前');
    assert.ok(at('existing_state') < at('recent_messages') && at('calendar_today') > at('existing_state'), '今天与最近对话在最后');
    assert.equal(at('recent_messages'), keys.length - 1);
    assert.notEqual(first.calendar_today, second.calendar_today);
    assert.equal(first.calendar_rules, second.calendar_rules);
    assert.equal(second.current_character.description, undefined, '描述只送一份');
    assert.equal(second.current_character.worldBook, undefined, '世界书只送一份');
    assert.equal(second.character_description, '卡片描述');
  } finally {
    calendar.setCalendarProvider(() => null);
  }
});
