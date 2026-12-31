// v1.8.3 前端交互与 UI 契约测试（共用四页注册、精方四页/卵方五页追踪、外观实时预览、繁育心情开关与双雷达图）
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

import { createDefaultFemaleState, createEmptyChatState, getChatState, recordChatStateSnapshot } from '../scripts/state.js';
import { buildBellyCloseupState } from '../scripts/belly_state.js';
import {
  buildSharedBellyCloseupInput,
  buildSharedBodySummaryRows,
  CORE_CALL_HITS,
  CORE_INTEGRATION,
  getAppearanceDraftShared,
  getBodyBuildTextV183,
  getCharacterMetabolismImmune,
  getCharacterMoodEnabled,
  getCharacterPresence,
  getFrameLabel,
  getMoodViewShared,
  getMuscleLabel,
  getSharedGrowthAvailability,
  listUniqueRegisteredPeople,
  previewAppearanceShared,
  readBodyOverridesShared,
  readSharedBodyBaseline,
  readSharedCurrentBody,
  readSharedDisplay,
  removePersonIdentity,
  resetCoreCallHits,
  resolveDefaultMoodEnabled,
  runPersonRegistryShared,
  setCharacterMetabolismImmune,
  setCharacterMoodEnabled,
  setCharacterMoodValues,
  setCharacterPresence,
  writeSharedBodyBaseline,
  writeSharedDisplay,
} from '../scripts/ui_v183_adapter.js';
import {
  createRegisterDraftStore,
  detectRegistrationMode,
  normalizeRegisterTabV183,
  REGISTER_TABS_V183,
  validateAndBuildRegisterPayload,
} from '../scripts/ui_v183_register.js';
import {
  buildV183RadarSvg,
  collectSituationalMoodContexts,
  getNormalMoodAxes,
  renderV183MoodTab,
} from '../scripts/ui_v183_mood.js';
import {
  applyAppearanceDraftToState,
  createAppearanceDraftManager,
  renderSharedAppearanceEditorHtml,
} from '../scripts/ui_v183_appearance.js';

const root = new URL('../', import.meta.url);

function makeSampleChat() {
  const chat = createEmptyChatState();
  chat.minutesPassed = 2000;

  // 1. 女体格纯精方（女 A，正本在 sires[name].profile）
  chat.sires['莉亚'] = {
    name: '莉亚',
    race: '人类',
    isHere: true,
    spermQuality: 1.5,
    swordOffset: 0.5,
    profile: {
      base: {
        physique: 'female',
        frame: 25,
        muscle: 65,
        build: 42,
        bust: 35,
        hip: 55,
        vitality: 100,
        vitalityLevel: 4,
        psyStress: 50,
        psyStressLevel: 4,
        libido: 80,
        bodyChangedAtMinute: null,
      },
      immune: { metabolism: true },
      psychology: {
        version: 183,
        enabled: true,
        constant: { mastery: 60, conceptionDesire: null, impregnationDesire: 0, autonomy: 85, confidence: 40 },
        pregnancy: null,
        archives: [],
      },
      diary: [{ time: '第一日', content: '纯精方自己的日记。' }],
      cognitionRecords: [{ id: 1, time: '第一日', method: 'informed', content: '听闻伴侣可能怀孕。' }],
    },
  };

  // 2. 男体格妊娠卵方（男孕）
  const malePreg = createDefaultFemaleState('塞拉斯');
  malePreg.initialized = true;
  Object.assign(malePreg.profile.base, {
    race: '人类',
    stage: '孕中期',
    physique: 'male',
    frame: 75,
    muscle: 80,
    build: 52,
    bust: 0,
    hip: 45,
    bodyChangedAtMinute: 1200,
  });
  Object.assign(malePreg.profile.pregnant, {
    pregnancyKey: 'preg-silas-1',
    pregnantDays: 140,
    effectivePregnantDays: 140,
    fetusesCount: 1,
    fetuses: [{ embryoId: 1, race: '人类', weight: 1, health: 85, fathers: '莉亚', conceivedAtDays: 0 }],
  });
  malePreg.profile.psychology = {
    version: 183,
    enabled: true,
    constant: { mastery: 70, conceptionDesire: 30, impregnationDesire: null, autonomy: 65, confidence: 80 },
    pregnancy: {
      preg: 'preg-silas-1',
      acceptance: 75,
      pregnancyEnjoyment: 20,
      stance: 10,
      parentalResponsibility: 90,
      birthConfidence: 35,
    },
    archives: [],
  };
  chat.characters['塞拉斯'] = malePreg;

  // 3. 双身份：同时本人妊娠 + 对两位对象有亲职心情
  const dual = createDefaultFemaleState('艾琳');
  dual.initialized = true;
  Object.assign(dual.profile.base, {
    race: '精灵',
    stage: '孕晚期',
    physique: 'female',
    frame: 0,
    muscle: 0,
    build: 30,
    bust: 40,
    hip: 50,
    bodyChangedAtMinute: 800,
  });
  Object.assign(dual.profile.pregnant, {
    pregnancyKey: 'preg-erin-1',
    pregnantDays: 210,
    effectivePregnantDays: 210,
    fetusesCount: 1,
    fetuses: [{ embryoId: 2, race: '精灵', weight: 1, health: 90, fathers: '莉亚', conceivedAtDays: 0 }],
  });
  dual.profile.psychology = {
    version: 183,
    enabled: true,
    constant: { mastery: 80, conceptionDesire: 100, impregnationDesire: 0, autonomy: 70, confidence: 60 },
    pregnancy: {
      preg: 'preg-erin-1',
      acceptance: 95,
      pregnancyEnjoyment: 85,
      stance: 50,
      parentalResponsibility: 88,
      birthConfidence: null,
    },
    archives: [],
  };
  chat.characters['艾琳'] = dual;
  chat.sires['艾琳'] = {
    name: '艾琳',
    race: '精灵',
    spermQuality: 2,
    swordOffset: 0,
  };

  chat.pregnancyViews = [
    {
      holder: '艾琳',
      subject: '塞拉斯',
      preg: 'preg-silas-1',
      belief: { pregnancyBelief: 'convinced', fetusCount: 1 },
      parental: {
        parentalIdentity: 90,
        offspringAnticipation: 0,
        parentalDisclosure: 25,
        parentalResponsibility: 80,
        partnerCare: 100,
      },
      cognitionRecords: [{ id: 1, time: '昨日', method: 'informed', content: '塞拉斯告知已怀胎。' }],
    },
    {
      holder: '艾琳',
      subject: '米娅',
      preg: 'preg-mia-1',
      belief: { pregnancyBelief: 'convinced', fetusCount: 2 },
      parental: {
        parentalIdentity: 60,
        offspringAnticipation: 95,
        parentalDisclosure: null,
        parentalResponsibility: 40,
        partnerCare: 15,
      },
      cognitionRecords: [],
    },
    {
      holder: '莉亚',
      subject: '塞拉斯',
      preg: 'preg-silas-1',
      belief: { pregnancyBelief: 'convinced', fetusCount: 1 },
      parental: {
        parentalIdentity: 100,
        offspringAnticipation: 85,
        parentalDisclosure: 40,
        parentalResponsibility: 90,
        partnerCare: 95,
      },
      cognitionRecords: [],
    },
  ];

  // 4. 心情关闭的角色（保留日记与认知，隐藏雷达）
  const muted = createDefaultFemaleState('旅人');
  muted.initialized = true;
  muted.profile.psychology = {
    version: 183,
    enabled: false,
    constant: { mastery: 50, conceptionDesire: 50, impregnationDesire: null, autonomy: 50, confidence: 50 },
    pregnancy: null,
    archives: [],
    legacy: { stageProfiles: { mens: { mastery: { '0': '旧推演不应重新启用' } } } },
  };
  muted.profile.diary = [{ time: '今日', content: '心情关闭时日记仍须可见。' }];
  muted.profile.cognitionRecords = [{ id: 9, time: '今日', method: 'experience', content: '心情关闭时认知仍须可见。' }];
  chat.characters['旅人'] = muted;

  return chat;
}

test('§6.2 markup & controller: 4-tab shared register, no 6x6 inference, no fetal activity debug', async () => {
  const [html, controller] = await Promise.all([
    readFile(new URL('settings.html', root), 'utf8'),
    readFile(new URL('index.js', root), 'utf8'),
  ]);
  const registerTabs = [...html.matchAll(/data-register-tab="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(registerTabs, [...REGISTER_TABS_V183]);
  assert.doesNotMatch(html, /data-register-tab="inference"/);
  assert.doesNotMatch(html, /data-register-tab="sire"/);
  assert.doesNotMatch(html, /bs-bt-breeding-inference-/);
  assert.match(html, /data-register-role="egg"/);
  assert.match(html, /data-register-role="sire"/);
  assert.match(html, /data-register-role="dual"/);
  assert.match(html, /id="bs-bt-register-physique"/);
  assert.match(html, /id="bs-bt-register-frame"/);
  assert.match(html, /id="bs-bt-register-muscle"/);
  assert.match(html, /id="bs-bt-register-mood-enabled"/);

  assert.doesNotMatch(html, /id="bs-bt-track-kind-tabs"/, '追踪清单不再拆卵方／精方页签');
  assert.doesNotMatch(html, /id="bs-bt-view-track-sire"/, '精卵统一使用同一五分页追踪视图');
  const trackTabs = [...html.matchAll(/data-track-tab="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(trackTabs, ['overview', 'description', 'pregnancy', 'experience', 'diary']);
  const overviewSlice = controller.slice(
    controller.indexOf('function renderTrackOverview('),
    controller.indexOf('function hasBellyCloseup('),
  );
  assert.doesNotMatch(overviewSlice, /renderEnvHeatControl|renderPacePanel/, '追踪概览只读，不再混入环境温度与调适');
  const descSlice = controller.slice(
    controller.indexOf('function renderTrackDescription('),
    controller.indexOf('const SPERM_SHARE_STEPS'),
  );
  assert.doesNotMatch(descSlice, /renderTrackSkillSection/, '描述页不重复显示技能区（仅保留于经历页）');
  const trackDebugSlice = controller.slice(
    controller.indexOf('function renderTrackDebug('),
    controller.indexOf('function renderTrackCharacterContent('),
  );
  assert.doesNotMatch(trackDebugSlice, /妊娠变速效果/, '调试页已移除旧版重复的妊娠变速效果区块');
  const sireDebugSlice = controller.slice(
    controller.indexOf('function renderSireDebug('),
    controller.indexOf('function renderSireExperienceEditor('),
  );
  assert.doesNotMatch(sireDebugSlice, /painPleasure|痛即为爽/, '纯精方调试页不提供限定于妊娠分娩的痛即为爽开关');
  assert.match(sireDebugSlice, /data-debug-sire-immune="lactating"/, '纯精方调试页提供产乳体质开关');
  assert.match(sireDebugSlice, /renderHoldingControl/, '纯精方调试页提供忍着');
  assert.match(sireDebugSlice, /renderBirthdayDebugSection/, '纯精方调试页提供生日');
  assert.match(sireDebugSlice, /renderDrugDebugSection/, '纯精方调试页提供精方适用药物');
  assert.match(sireDebugSlice, /renderDebugPaceSection\(.*needOnly:\s*true/, '纯精方调试页提供需求单轴推进倍率与状态');

  assert.doesNotMatch(controller, /bsDebugFetalActivity|胎儿自主活动调试/);
  assert.doesNotMatch(controller, /runRegistryBreedingInference|applyRegistryBreedingInference/);
  assert.doesNotMatch(controller, /getBuildText\s*\([^)]*vitalityLevel/);
  assert.doesNotMatch(controller, /\bpsychologySide\b/);
  assert.match(controller, /importLibraryEntry\s*\(\s*chatState\s*,\s*settings\s*,\s*name\s*,\s*\{\s*userName:\s*ctx\?\.name1\s*\}\s*\)/);
  assert.match(controller, /runPersonRegistryShared\s*\(/);
  assert.match(controller, /removePersonIdentity\s*\(/);
  assert.doesNotMatch(html, /繁育推演/);
});

test('§6.2 register tab normalization, draft isolation, 0 vs unspecified, dual validation & supplemental mode', () => {
  assert.equal(normalizeRegisterTabV183('inference'), 'registry');
  assert.equal(normalizeRegisterTabV183('sire'), 'registry');
  assert.equal(normalizeRegisterTabV183('outfit', { wardrobe: false, diary: true, skill: true }), 'registry');
  assert.equal(normalizeRegisterTabV183('diary', { wardrobe: true, diary: true, skill: true }), 'diary');

  const store = createRegisterDraftStore();
  store.save('chat-1', '甲', { role: 'egg', customNotes: '甲的草稿', bodyOverrides: { frame: 0, muscle: 0 } });
  store.save('chat-1', '乙', { role: 'sire', customNotes: '乙的草稿' });
  store.save('chat-2', '甲', { role: 'dual', customNotes: '另一聊天的甲' });
  assert.equal(store.load('chat-1', '甲').customNotes, '甲的草稿');
  assert.equal(store.load('chat-1', '甲').bodyOverrides.frame, 0);
  assert.equal(store.load('chat-1', '乙').customNotes, '乙的草稿');
  assert.equal(store.load('chat-2', '甲').customNotes, '另一聊天的甲');

  const chat = makeSampleChat();
  // 已有卵方补登精方
  const supSire = detectRegistrationMode(chat, '塞拉斯', 'dual');
  assert.equal(supSire.mode, 'supplement-sire');
  assert.equal(supSire.needsEgg, false);
  assert.equal(supSire.needsSire, true);
  assert.match(supSire.banner, /补登精方身份/);

  // 已有精方补登卵方
  const supEgg = detectRegistrationMode(chat, '莉亚', 'egg');
  assert.equal(supEgg.mode, 'supplement-egg');
  assert.equal(supEgg.needsEgg, true);
  assert.equal(supEgg.needsSire, false);
  assert.match(supEgg.banner, /补登卵方身份/);

  for (const role of ['egg', 'sire', 'dual']) {
    for (const speed of [null, '', 0, 1, 2.5, 10, -1, 11, NaN]) {
      const result = validateAndBuildRegisterPayload({
        role, targetName: '新角色', declaredRace: '人类', needSpeedMultiplier: speed,
      }, { chatState: chat, ctx: { name1: '旅人' } });
      if (speed === null || (speed >= 0 && speed <= 10)) {
        assert.equal(result.ok, true, result.error);
        assert.equal(result.payload.shared.needSpeedMultiplier, speed === '' ? null : speed);
      } else {
        assert.equal(result.ok, false);
        assert.match(result.error, /需求倍率/);
      }
    }
  }

  // 隐藏栏位错误不阻挡纯精方送出，但双身份时两翼都须通过校验
  const pureSireOk = validateAndBuildRegisterPayload({
    role: 'sire',
    targetName: '新精方',
    declaredRace: '人类',
    physique: 'female',
    bodyOverrides: { frame: 0, muscle: 0 },
    normalMoodOverrides: { impregnationDesire: 0, conceptionDesire: 99 },
    specialFetus: { error: '卵方隐藏错误不应阻挡纯精方' },
  }, { chatState: chat, ctx: { name1: '旅人' } });
  assert.equal(pureSireOk.ok, true);
  assert.equal(pureSireOk.payload.shared.bodyOverrides.frame, 0);
  assert.equal(pureSireOk.payload.shared.bodyOverrides.muscle, 0);
  assert.equal(pureSireOk.payload.shared.normalMoodOverrides.impregnationDesire, 0);
  assert.equal(pureSireOk.payload.shared.normalMoodOverrides.conceptionDesire, undefined);

  const dualFail = validateAndBuildRegisterPayload({
    role: 'dual',
    targetName: '新双身份',
    declaredRace: '人类',
    spermQuality: 99,
  }, { chatState: chat, ctx: { name1: '旅人' } });
  assert.equal(dualFail.ok, false);
  assert.match(dualFail.error, /精子品质/);
});

test('§1 / §6.3 / §6.9 shared body baseline, closeup.body pass-through, and appearance preview delta preservation', () => {
  const chat = makeSampleChat();

  // 刻度与体态不再依赖活力等级
  assert.equal(getFrameLabel(0), '纤巧');
  assert.equal(getFrameLabel(12), '纤巧');
  assert.equal(getFrameLabel(13), '纤细');
  assert.equal(getFrameLabel(50), '标准');
  assert.equal(getFrameLabel(88), '魁梧');
  assert.equal(getMuscleLabel(0), '极低');
  assert.equal(getMuscleLabel(95), '极度发达');
  assert.equal(getBodyBuildTextV183(20, 90), '精瘦、肌肉分明');
  assert.equal(getBodyBuildTextV183(90, 90), '力量型壮硕');

  // 双身份共用清单只列一次
  const people = listUniqueRegisteredPeople(chat);
  assert.equal(people.filter((p) => p.name === '艾琳').length, 1);
  assert.ok(people.some((p) => p.name === '莉亚' && p.isPureSire));

  // 纯精方（女体格）closeup.body 带出 physique/frame/muscle/build/hip/bust，且可传入 buildBellyCloseupState
  const sireCloseup = buildSharedBellyCloseupInput(chat, '莉亚');
  assert.equal(sireCloseup.drawable, true);
  assert.deepEqual(sireCloseup.body, {
    physique: 'female', frame: 25, muscle: 65, build: 42, bust: 35, hip: 55,
  });
  assert.equal(sireCloseup.bellySize, 0);
  assert.equal(sireCloseup.womb, null);
  const builtSireState = buildBellyCloseupState(sireCloseup);
  assert.ok(builtSireState !== null);
  assert.equal(builtSireState.pressure, 0);

  // 孕期角色外观草稿：预览叠加孕期增量，但套用绝不把增量写回基准，且不改 bodyChangedAtMinute
  const before = readSharedCurrentBody(chat, '艾琳');
  assert.equal(before.baseline.frame, 0);
  assert.equal(before.baseline.muscle, 0);
  assert.ok(before.delta.bust > 0 || before.delta.build >= 0);

  const mgr = createAppearanceDraftManager();
  mgr.ensure('chat-a', '艾琳', chat);
  // 切换底模只改 physique，不重设 frame/muscle/build/bust/hip
  mgr.updateBody('chat-a', '艾琳', chat, { physique: 'male' });
  const draftAfterFlip = mgr.get('chat-a', '艾琳');
  assert.equal(draftAfterFlip.body.physique, 'male');
  assert.equal(draftAfterFlip.body.frame, 0);
  assert.equal(draftAfterFlip.body.muscle, 0);
  assert.equal(draftAfterFlip.body.bust, 40);

  mgr.updateBody('chat-a', '艾琳', chat, { frame: 38, muscle: 72 });
  const previewInput = buildSharedBellyCloseupInput(chat, '艾琳', {
    draftBody: draftAfterFlip.body,
    draftDisplay: draftAfterFlip.display,
  });
  assert.equal(previewInput.body.physique, 'male');
  assert.equal(previewInput.body.frame, 38);
  assert.equal(previewInput.body.muscle, 72);
  assert.ok(previewInput.body.bust >= draftAfterFlip.body.bust);

  // 套用只写回基准，不把孕期增量写回基准，不改季度锚点
  const applyRes = applyAppearanceDraftToState(chat, '艾琳', draftAfterFlip);
  assert.equal(applyRes.applied, true);
  const afterBase = readSharedBodyBaseline(chat, '艾琳');
  assert.equal(afterBase.physique, 'male');
  assert.equal(afterBase.frame, 38);
  assert.equal(afterBase.muscle, 72);
  assert.equal(afterBase.bust, 40);
  assert.equal(chat.characters['艾琳'].profile.base.bodyChangedAtMinute, 800);
  // 换人草稿隔离
  mgr.ensure('chat-a', '莉亚', chat);
  assert.equal(mgr.get('chat-a', '艾琳'), null);
  assert.equal(mgr.get('chat-a', '莉亚').body.frame, 25);

  const editorHtml = renderSharedAppearanceEditorHtml({ chatState: chat, name: '莉亚', draft: mgr.get('chat-a', '莉亚') });
  assert.match(editorHtml, /data-appearance-belly-host/);
  assert.doesNotMatch(editorHtml, /外阴分页/, '纯精方外观页不得出现外阴滑杆');
  assert.equal(buildSharedBodySummaryRows(chat, '艾琳')[1][1], '标准（38）');
});

test('§8.0 / §8.1 / §8.2 mood defaults, 4/5-axis normal radar, situational single-chart switching, unknown vs 0, OFF preserves diary & cognition', () => {
  const chat = makeSampleChat();

  // §8.0 预设开关：{{user}} / ctx.name1 / 无法辨识 → OFF；可辨识 NPC → ON
  assert.equal(resolveDefaultMoodEnabled({ name1: '旅人' }, '旅人', '{{user}}'), false);
  assert.equal(resolveDefaultMoodEnabled({ name1: '旅人' }, '旅人', '旅人'), false);
  assert.equal(resolveDefaultMoodEnabled({ name1: '' }, '艾琳', '艾琳'), false);
  assert.equal(resolveDefaultMoodEnabled({ name1: '旅人' }, '艾琳', '艾琳'), true);

  // 明确关闭的角色即使含旧 stageProfiles 也保持 OFF
  assert.equal(getCharacterMoodEnabled(chat, '旅人', { name1: '其他玩家' }), false);

  // 轴数验证：纯卵方 4、纯精方 4、双身份 5
  assert.deepEqual(getNormalMoodAxes(chat, '塞拉斯').map((a) => a.key), ['mastery', 'conceptionDesire', 'autonomy', 'confidence']);
  assert.deepEqual(getNormalMoodAxes(chat, '莉亚').map((a) => a.key), ['mastery', 'impregnationDesire', 'autonomy', 'confidence']);
  assert.deepEqual(getNormalMoodAxes(chat, '艾琳').map((a) => a.key), ['mastery', 'conceptionDesire', 'impregnationDesire', 'autonomy', 'confidence']);
  // 0 保留为 0，不混淆为 null
  assert.equal(getNormalMoodAxes(chat, '艾琳').find((a) => a.key === 'impregnationDesire').value, 0);

  // 双身份同时拥有本人妊娠 + 2 位对象的亲职五轴（共 3 组情境），界面最多同时显示 2 张雷达图
  const contexts = collectSituationalMoodContexts(chat, '艾琳');
  assert.equal(contexts.active.length, 3);
  assert.equal(contexts.active[0].kind, 'self');

  const dualHtml = renderV183MoodTab({
    chatState: chat,
    ctx: { name1: '旅人' },
    name: '艾琳',
    selectedContextId: contexts.active[0].id,
    cognitionTimelineHtml: '<div>timeline</div>',
    diarySectionHtml: '<div>diary</div>',
  });
  assert.equal((dualHtml.match(/data-mood-radar="/g) || []).length, 2, '同时最多显示两张雷达图');
  assert.match(dualHtml, /data-mood-context-select/, '多组情境显示单一选单');
  assert.match(dualHtml, /未明/, '未知轴标示未明而不画成 0');

  // 切换情境至对象「塞拉斯」：上图表仍为常驻五轴，下图表切为亲职五轴
  const sireCtx = contexts.active.find((c) => c.subject === '塞拉斯');
  const switchedHtml = renderV183MoodTab({
    chatState: chat,
    ctx: { name1: '旅人' },
    name: '艾琳',
    selectedContextId: sireCtx.id,
  });
  assert.match(switchedHtml, /亲职认同/);
  assert.match(switchedHtml, /孕伴关怀/);
  assert.doesNotMatch(switchedHtml, /分娩信心/);

  // 仅有 1 组情境的纯精方「莉亚」省略选单
  const singleCtxHtml = renderV183MoodTab({
    chatState: chat,
    ctx: { name1: '旅人' },
    name: '莉亚',
  });
  assert.equal((singleCtxHtml.match(/data-mood-radar="/g) || []).length, 2);
  assert.doesNotMatch(singleCtxHtml, /data-mood-context-select/, '只有一组情境时省略选单');

  // 心情关闭时隐藏雷达图，但保留日记与认知纪录，且追踪心情页只读不含开关按钮
  const mutedHtml = renderV183MoodTab({
    chatState: chat,
    ctx: { name1: '旅人' },
    name: '旅人',
    cognitionTimelineHtml: '<div data-test="kept-cognition">心情关闭时认知仍须可见。</div>',
    diarySectionHtml: '<div data-test="kept-diary">心情关闭时日记仍须可见。</div>',
  });
  assert.equal((mutedHtml.match(/data-mood-radar="/g) || []).length, 0);
  assert.doesNotMatch(mutedHtml, /data-mood-toggle-entry="track"/, '追踪心情页只读，不放繁育心情开关按钮');
  assert.match(mutedHtml, /data-mood-off-notice/);
  assert.match(mutedHtml, /kept-cognition/);
  assert.match(mutedHtml, /kept-diary/);

  // 开关写入双身份共用一份
  setCharacterMoodEnabled(chat, '艾琳', false);
  assert.equal(getCharacterMoodEnabled(chat, '艾琳', { name1: '旅人' }), false);

  // 雷达 SVG 区分未知（虚线圆）与明确 0（实心圆）
  const svg = buildV183RadarSvg([
    { key: 'a', label: 'A', value: 0 },
    { key: 'b', label: 'B', value: null },
    { key: 'c', label: 'C', value: 80 },
    { key: 'd', label: 'D', value: 50 },
  ]);
  assert.match(svg, /data-radar-known="true"/);
  assert.match(svg, /data-radar-known="false"/);
});

test('V183_CORE_API.md §9 five canonical fixtures align cleanly with UI adapter & mood renderer', () => {
  // 9.1 女体格纯精方（正本在 sires[name].profile）
  const chat91 = {
    minutesPassed: 1440,
    characters: {},
    sires: {
      霜: {
        race: '人类', age: 24, bodySize: null, isHere: true,
        spermQuality: 1.2, swordOffset: 0, reserve: 0.6, reserveAt: 1200, lastEjaculationAt: 1200,
        profile: {
          base: { physique: 'female', frame: 25.5, muscle: 65, build: 45, bust: 35, hip: 50, vitalityLevel: 5, vitality: 150, psyStressLevel: 4, psyStress: 60, libido: 30, selfCareLevel: 'normal', bodyChangedAtMinute: null },
          immune: { metabolism: true },
          psychology: { version: 183, enabled: true, constant: { mastery: 60, conceptionDesire: null, impregnationDesire: 40, autonomy: 70, confidence: null }, pregnancy: null, archives: [] },
          diary: [], cognitionRecords: [],
        },
      },
    },
  };
  const body91 = readSharedBodyBaseline(chat91, '霜');
  assert.equal(body91.physique, 'female');
  assert.equal(body91.frame, 25.5, '小数骨架值不得吸附');
  assert.equal(body91.muscle, 65);
  assert.deepEqual(getNormalMoodAxes(chat91, '霜').map((a) => [a.key, a.value]), [
    ['mastery', 60], ['impregnationDesire', 40], ['autonomy', 70], ['confidence', null],
  ]);

  // 9.2 男体格妊娠卵方 + 9.3 双身份（含 pregnancyViews[*].parental）
  const chat93 = {
    minutesPassed: 2000,
    characters: {
      月: {
        name: '月', initialized: true,
        profile: {
          base: { stage: '孕中期', race: '人类', physique: 'female', frame: 50, muscle: 50, build: 50, bust: 40, hip: 50 },
          pregnant: { pregnancyKey: 'preg-yue', pregnantDays: 120, effectivePregnantDays: 120, fetuses: [] },
          psychology: {
            version: 183, enabled: true,
            constant: { mastery: 50, conceptionDesire: 0, impregnationDesire: 100, autonomy: 60, confidence: 55 },
            pregnancy: { preg: 'preg-yue', acceptance: 60, pregnancyEnjoyment: null, stance: 50, parentalResponsibility: 60, birthConfidence: 40 },
            archives: [{ preg: 'preg-old', outcome: 'birth', endedAtMinute: 1440, values: { acceptance: 70, pregnancyEnjoyment: 60, stance: 40, parentalResponsibility: 80, birthConfidence: 50 } }],
          },
        },
      },
      岚: {
        name: '岚', initialized: true,
        profile: {
          base: { stage: '孕中期', race: '人类', physique: 'male', frame: 50, muscle: 60, build: 50, bust: 0, hip: 50 },
          pregnant: { pregnancyKey: 'preg-lan', effectivePregnantDays: 150, pregnantDays: 150, fetuses: [{ embryoId: '1', race: '人类', weight: 1, fathers: '霜' }] },
          psychology: {
            version: 183, enabled: true,
            constant: { mastery: 40, conceptionDesire: 20, impregnationDesire: null, autonomy: 50, confidence: 70 },
            pregnancy: { preg: 'preg-lan', acceptance: 80, pregnancyEnjoyment: 15, stance: 20, parentalResponsibility: 75, birthConfidence: null },
            archives: [],
          },
        },
      },
    },
    sires: { 月: { spermQuality: 1, swordOffset: 0, reserve: 1 } },
    pregnancyViews: [{
      holder: '月', subject: '岚', preg: 'preg-lan',
      parental: { parentalIdentity: 90, offspringAnticipation: 0, parentalDisclosure: 10, parentalResponsibility: 80, partnerCare: 100 },
      cognitionRecords: [],
    }],
  };
  const yueCtx = collectSituationalMoodContexts(chat93, '月');
  assert.equal(yueCtx.active.length, 2);
  assert.equal(yueCtx.active[0].kind, 'self');
  assert.equal(yueCtx.active[1].kind, 'parental');
  assert.equal(yueCtx.active[1].subject, '岚');
  assert.equal(yueCtx.active[1].items.find((i) => i.key === 'offspringAnticipation').value, 0);
  assert.equal(yueCtx.archived.length, 1);

  // 9.4 旧档（schema 28）+ 9.5 心情关闭保留值
  let chat94 = {
    schemaVersion: 28,
    minutesPassed: 0,
    characters: {
      旧: {
        name: '旧', initialized: true,
        profile: {
          base: { build: 30, bust: 40, hip: 50, vitalityLevel: 7, bodyChangedAtAge: 20 },
          psychology: { enabled: true, mens: { mastery_value: 0, desire_value: 80, autonomy_value: null }, stageProfiles: { mens: {} } },
        },
      },
      关: {
        name: '关', initialized: true,
        profile: {
          base: { stage: '卵泡期' },
          psychology: { version: 183, enabled: false, constant: { mastery: 60, conceptionDesire: null, impregnationDesire: null, autonomy: null, confidence: null }, pregnancy: null, archives: [] },
        },
      },
    },
    sires: {},
  };
  if (CORE_INTEGRATION.mood) {
    const migrateCtx = {
      chatId: 'schema-28-migration-check',
      name1: '旅人',
      saveSettingsDebounced() {},
      extensionSettings: { bs_biotracker: { chatStates: { 'schema-28-migration-check': chat94 } } },
    };
    chat94 = getChatState(migrateCtx, migrateCtx.extensionSettings.bs_biotracker);
  }
  const oldBody = readSharedBodyBaseline(chat94, '旧');
  assert.equal(oldBody.muscle, 50, '旧档活力 7 不得推算肌肉量');
  assert.deepEqual(getNormalMoodAxes(chat94, '旧').map((a) => [a.key, a.value]), [
    ['mastery', 0], ['conceptionDesire', 80], ['autonomy', null], ['confidence', null],
  ]);
  assert.equal(getCharacterMoodEnabled(chat94, '关', { name1: '旅人' }), false);
  setCharacterMoodEnabled(chat94, '关', true);
  assert.equal(getNormalMoodAxes(chat94, '关').find((a) => a.key === 'mastery').value, 60, '重开后保留原值 60');
});

test('pure sire shared field writes survive JSON serialization & getChatState reload', () => {
  const chat = makeSampleChat();
  // 写入纯精方共用字段：体态基准（含 0 与小数骨架）、显示色、代谢免疫、心情开关、在场状态
  assert.equal(writeSharedBodyBaseline(chat, '莉亚', {
    physique: 'male', frame: 37.5, muscle: 88, build: 46, bust: 0, hip: 52,
  }), true);
  assert.equal(writeSharedDisplay(chat, '莉亚', {
    skinColor: '#d9b391', nippleColor: '#a66b5b', navel: 'faint',
  }), true);
  assert.equal(setCharacterMetabolismImmune(chat, '莉亚', false), true);
  assert.equal(setCharacterMoodEnabled(chat, '莉亚', false), true);
  assert.equal(setCharacterPresence(chat, '莉亚', false), true);

  // 模拟存盘序列化；合入 v183-core 时再经过 getChatState + normalizeSireProfile 重载规整
  const persisted = JSON.parse(JSON.stringify(chat));
  let reloaded = persisted;
  const ctx = {
    chatId: 'reload-check-chat',
    name1: '旅人',
    extensionSettings: {
      bs_biotracker: {
        chatStates: { 'reload-check-chat': persisted },
      },
    },
  };
  if (CORE_INTEGRATION.person) {
    reloaded = getChatState(ctx, ctx.extensionSettings.bs_biotracker);
  }

  const reloadedBase = readSharedBodyBaseline(reloaded, '莉亚');
  assert.equal(reloadedBase.physique, 'male');
  assert.equal(reloadedBase.frame, 37.5);
  assert.equal(reloadedBase.muscle, 88);
  assert.equal(reloadedBase.build, 46);
  assert.equal(reloadedBase.bust, 0);
  assert.equal(reloadedBase.hip, 52);

  const reloadedDisplay = readSharedDisplay(reloaded, '莉亚');
  assert.equal(reloadedDisplay.skinColor, '#d9b391');
  assert.equal(reloadedDisplay.nippleColor, '#a66b5b');
  assert.equal(reloadedDisplay.navel, 'faint');

  assert.equal(getCharacterMetabolismImmune(reloaded, '莉亚'), false);
  assert.equal(getCharacterMoodEnabled(reloaded, '莉亚', ctx), false);
  assert.equal(getCharacterPresence(reloaded, '莉亚'), false);
  if (CORE_INTEGRATION.person) {
    assert.equal(reloaded.sires['莉亚'].profile.base.frame, 37.5);
    assert.equal(reloaded.sires['莉亚'].profile.immune.metabolism, false);
    assert.equal(reloaded.sires['莉亚'].profile.psychology.enabled, false);
    assert.equal(reloaded.sires['莉亚'].profile.diary.length, 1);
    assert.equal(reloaded.sires['莉亚'].profile.cognitionRecords.length, 1);
  }
});

test('formal core APIs: appearance/mood validation rollback (no half-write), runPersonRegistry submit & supplement, removeIdentity & reload', async () => {
  if (!CORE_INTEGRATION.person || !CORE_INTEGRATION.appearance || !CORE_INTEGRATION.mood || !CORE_INTEGRATION.personRegistry) {
    // 独立未合流 UI 工作树尚未包含新核心模块，此集成测试在三树 Temp 副本与合流后完整执行
    return;
  }
  resetCoreCallHits();
  const chat = makeSampleChat();
  const ctx = {
    chatId: 'core-formal-test-chat',
    name1: '旅人',
    saveSettingsDebounced() {},
    extensionSettings: {
      bs_biotracker: {
        chatStates: { 'core-formal-test-chat': chat },
      },
    },
  };

  // 1. appearance.js：读取草稿 + 预览叠加孕期增量 + 非法字段整笔拒绝不半写 + 合法套用与重载
  const draft0 = getAppearanceDraftShared(chat, '艾琳');
  assert.equal(draft0.frame, 0);
  const prev = previewAppearanceShared(chat, '艾琳', { physique: 'male', frame: 33.5, muscle: 78, skinColor: '#e0b899' });
  assert.equal(prev.ok, true);
  assert.equal(prev.body.physique, 'male');
  assert.equal(prev.body.frame, 33.5);
  assert.ok(prev.body.bust >= 40, '预览叠加孕期增量');
  // 故意同时传合法 frame=66 与非法 skinColor='bad'：整笔拒绝，frame 不得半写
  const badApp = applyAppearanceDraftToState(chat, '艾琳', {
    body: { physique: 'male', frame: 66, muscle: 77, build: 35, bust: 40, hip: 50 },
    display: { skinColor: 'not-a-hex' },
  });
  assert.equal(badApp.applied, false);
  assert.equal(chat.characters['艾琳'].profile.base.frame, 0, '外观验证失败不得半写 frame');
  const goodApp = applyAppearanceDraftToState(chat, '艾琳', {
    body: { physique: 'male', frame: 33.5, muscle: 78, build: 32, bust: 40, hip: 50 },
    display: { skinColor: '#e0b899', nippleColor: '#a66b5b', navel: 'faint' },
  });
  assert.equal(goodApp.applied, true);
  assert.equal(chat.characters['艾琳'].profile.base.bodyChangedAtMinute, 800, '外观套用不碰季度锚点');

  // 2. mood.js：getMoodView + setMoodEnabled + setMoodValues（关闭拒绝、非法值不半写、合法值含 0/null 重载保留）
  const mv0 = getMoodViewShared(chat, '艾琳');
  assert.equal(mv0.enabled, true);
  assert.equal(mv0.constant.length, 5);
  assert.equal(mv0.contexts.length, 3);
  // 非法值 150 与合法值 25 同时传入：整笔拒绝，mastery 不得半写
  const badMood = setCharacterMoodValues(chat, '艾琳', { constant: { mastery: 25, autonomy: 150 } });
  assert.equal(badMood.applied, false);
  assert.equal(chat.characters['艾琳'].profile.psychology.constant.mastery, 80, '心情验证失败不得半写');
  // 关闭状态下 setMoodValues 拒绝
  assert.equal(setCharacterMoodEnabled(chat, '艾琳', false), true);
  assert.equal(getMoodViewShared(chat, '艾琳').constant.length, 0);
  const offMood = setCharacterMoodValues(chat, '艾琳', { constant: { mastery: 25 } });
  assert.equal(offMood.applied, false);
  // 重开后写入 0 与 null
  assert.equal(setCharacterMoodEnabled(chat, '艾琳', true), true);
  const okMood = setCharacterMoodValues(chat, '艾琳', {
    constant: { mastery: 0, confidence: null },
    pregnancy: { acceptance: 88, birthConfidence: 0 },
  });
  assert.equal(okMood.applied, true);

  // 3. growth_season.js：getGrowthAvailability 命中
  const growth = getSharedGrowthAvailability(chat, '艾琳');
  assert.ok(growth && typeof growth.available === 'boolean');

  // 4. runPersonRegistry：纯精方免模型新建 + 已有卵方补登精方（不呼模型） + 非法参数拒绝不半写
  assert.deepEqual(readBodyOverridesShared({ frame: 0, muscle: 60 }), { frame: 0, muscle: 60 });
  const beforeSiresCount = Object.keys(chat.sires).length;
  await assert.rejects(
    () => runPersonRegistryShared(ctx, {
      identity: 'sire',
      targetName: '半写测试者',
      declaredRace: '人类',
      body: { physique: 'female', frame: 999 },
      inferSire: false,
    }),
    /frame|0～100|范围|须为/,
  );
  assert.equal(Object.keys(chat.sires).length, beforeSiresCount, '注册参数校验失败不得半写新精方');
  assert.equal(Boolean(chat.sires['半写测试者']), false);

  const createdSire = await runPersonRegistryShared(ctx, {
    identity: 'sire',
    targetName: '冷霜',
    declaredRace: '人类',
    body: { physique: 'female', frame: 0, muscle: 72, build: 44, bust: 35, hip: 50 },
    mood: { enabled: true, constant: { mastery: 55, impregnationDesire: 0 } },
    sire: { spermQuality: 1.5, swordOffset: 0.25 },
    inferSire: false,
  });
  assert.equal(createdSire.kind, 'sire');
  assert.equal(createdSire.profile.base.physique, 'female');
  assert.equal(createdSire.profile.base.frame, 0);
  assert.equal(createdSire.profile.psychology.constant.impregnationDesire, 0);

  // 已有卵方「塞拉斯」补登精方（identity='sire'，不呼模型，保留原有卵方共用资料）
  const supplemented = await runPersonRegistryShared(ctx, {
    identity: 'sire',
    targetName: '塞拉斯',
    declaredRace: '人类',
    sire: { spermQuality: 2, swordOffset: 0.5 },
  });
  assert.equal(supplemented.kind, 'dual');
  assert.equal(chat.characters['塞拉斯'].profile.base.frame, 75, '补登精方保留既有体态');
  assert.equal(chat.sires['塞拉斯'].spermQuality, 2);

  // 5. person.removeIdentity：双身份移除卵方一侧，共用资料搬入纯精方且保留对外亲职心情
  const removedEgg = removePersonIdentity(chat, '艾琳', 'egg');
  assert.equal(removedEgg.applied, true);
  assert.equal(removedEgg.kind, 'sire');
  assert.equal(Boolean(chat.characters['艾琳']), false);
  assert.equal(chat.sires['艾琳'].profile.base.frame, 33.5);
  assert.equal(chat.sires['艾琳'].profile.psychology.constant.mastery, 0);
  // 与 index.js 一致：变更完成后记录快照，避免重载被旧快照回滚
  recordChatStateSnapshot(ctx, chat, { reason: 'remove_identity' });

  // 6. 完整 JSON 序列化 + getChatState 重载复验
  const cloned = JSON.parse(JSON.stringify(chat));
  ctx.extensionSettings.bs_biotracker.chatStates['core-formal-test-chat'] = cloned;
  const reloaded = getChatState(ctx, ctx.extensionSettings.bs_biotracker);
  assert.equal(reloaded.sires['艾琳'].profile.base.physique, 'male');
  assert.equal(reloaded.sires['艾琳'].profile.base.frame, 33.5);
  assert.equal(reloaded.sires['艾琳'].profile.display.skinColor, '#e0b899');
  assert.equal(reloaded.sires['艾琳'].profile.display.navel, 'faint');
  const reloadedMood = getMoodViewShared(reloaded, '艾琳');
  assert.equal(reloadedMood.enabled, true);
  assert.equal(reloadedMood.constant.find((a) => a.key === 'mastery').value, 0);
  assert.equal(reloadedMood.constant.find((a) => a.key === 'confidence').value, null);
  assert.ok(reloadedMood.contexts.some((c) => c.kind === 'partner' && c.subject === '塞拉斯'));
  assert.equal(reloaded.sires['冷霜'].profile.base.frame, 0);
  assert.equal(reloaded.sires['冷霜'].profile.psychology.constant.impregnationDesire, 0);
  assert.equal(reloaded.sires['塞拉斯'].spermQuality, 2);

  // 7. 真实核心接口命中证据断言
  for (const key of [
    'personGet', 'personRemoveIdentity',
    'appearanceGetDraft', 'appearancePreview', 'appearanceApply',
    'moodGetView', 'moodSetEnabled', 'moodSetValues',
    'growthAvailability', 'runPersonRegistry', 'readBodyOverrides',
  ]) {
    assert.ok(CORE_CALL_HITS[key] > 0, `核心接口未命中: ${key} (${JSON.stringify(CORE_CALL_HITS)})`);
  }
});
