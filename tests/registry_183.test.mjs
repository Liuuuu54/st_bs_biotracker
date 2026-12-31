// 1.8.3 以人为单位注册：三种身份、补登、先验证再送、整批还原、心情开关与模型请求（模型回复是假的，不连网）
import assert from 'node:assert/strict';
import test, { afterEach } from 'node:test';
import { getMoodView, setMoodEnabled, setMoodValues } from '../scripts/mood.js';
import { getPersonKind, getPersonProfile, updatePersonProfile } from '../scripts/person.js';
import * as registry from '../scripts/registry.js';
import { applyRegistrySkillSetup, applyStartingOutfit, runPersonRegistry, runRegistry, runRegistryDiaryInference, runRegistrySireExtraction } from '../scripts/registry.js';
import { runTracker } from '../scripts/tracker.js';
import { addEgg, addSire, clone, makeCtx, mockModel } from './helpers_183.mjs';

const REAL_FETCH = globalThis.fetch;
afterEach(() => { globalThis.fetch = REAL_FETCH; delete globalThis.SillyTavern; });

const EGG = { name: '霜', profile: { base: { race: '人类', age: 24, stage: '卵泡期', physique: 'male', frame: 75, muscle: 70, build: 40, bust: 10, hip: 45, vitalityLevel: 5 }, psychology: { constant: { mastery: 33, autonomy: 66 } } } };
const SIRE = { age: 30, bodySize: 4.5, physique: 'female', frame: 80, muscle: 90, build: 55, bust: 30, hip: 60, vitalityLevel: 6, psyStressLevel: 2, spermQuality: 2, isHere: true, mood: { mastery: 20, impregnationDesire: 70, conceptionDesire: 99 }, descriptions: { 外貌: '银发' } };
const sentText = (bodies) => JSON.stringify(bodies);

test('纯卵方：没指定的栏位由模型判断；指定的 0 保留；重新注册不重算体格', async () => {
  const { ctx, chat } = makeCtx('r-egg');
  const bodies = mockModel(EGG);
  const person = await runPersonRegistry(ctx, { identity: 'egg', targetName: '霜', declaredRace: '人类', body: { frame: 0, muscle: null }, mood: { constant: { mastery: 0 } } });
  assert.equal(bodies.length, 1);
  const { base, psychology } = person.profile;
  assert.deepEqual([person.kind, base.physique, base.frame, base.muscle, base.build], ['egg', 'male', 0, 70, 40]);
  assert.deepEqual([psychology.enabled, psychology.constant.mastery, psychology.constant.autonomy], [true, 0, 66]);
  mockModel({ ...EGG, profile: { base: { ...EGG.profile.base, physique: 'female', frame: 20, muscle: 20 } } });
  const again = await runPersonRegistry(ctx, { identity: 'egg', targetName: '霜', declaredRace: '人类' });
  assert.deepEqual([again.profile.base.physique, again.profile.base.frame, again.profile.base.muscle, again.profile.psychology.constant.autonomy], ['male', 0, 70, 66]);
  assert.equal(chat().sires.霜, undefined);
});

test('纯精方：不经过卵方注册；使用者 > 模型 > 预设；共用资料与心情写进精方档案', async () => {
  const { ctx, chat } = makeCtx('r-sire');
  const bodies = mockModel(SIRE);
  const person = await runPersonRegistry(ctx, { identity: 'sire', targetName: '霜', declaredRace: '精灵', body: { muscle: 0 }, sire: { spermQuality: 0.5, swordOffset: null } });
  assert.equal(bodies.length, 1);
  assert.deepEqual([person.kind, person.record.race, person.record.spermQuality], ['sire', '精灵', 0.5]);
  const { base, psychology } = person.profile;
  assert.deepEqual([base.physique, base.frame, base.muscle, base.bust, base.vitalityLevel, base.psyStressLevel], ['female', 80, 0, 30, 6, 2]);
  assert.deepEqual([psychology.enabled, psychology.constant.mastery, psychology.constant.impregnationDesire, psychology.constant.conceptionDesire], [true, 20, 70, null]);
  assert.deepEqual(Object.keys(chat().characters), []);
  // 模型什么都没写：男体格预设
  mockModel({});
  const plain = await runPersonRegistry(ctx, { identity: 'sire', targetName: '雪' });
  assert.deepEqual([plain.record.race, plain.profile.base.physique, plain.profile.base.bust, plain.profile.base.frame], ['人类', 'male', 0, 50]);
});

test('精方重新注册：体格、日记、心情不动；没指定种族不动血统；不请模型也能建档', async () => {
  const { ctx, chat } = makeCtx('r-sire-again');
  mockModel(SIRE);
  await runPersonRegistry(ctx, { identity: 'sire', targetName: '霜', declaredRace: '精灵x人类' });
  updatePersonProfile(chat(), '霜', (profile) => { profile.diary = [{ time: '一', content: '旧日记' }]; });
  const bloodline = clone(chat().sires.霜.bloodline);
  mockModel({ ...SIRE, frame: 1, physique: 'male', mood: { mastery: 99 } });
  const again = await runPersonRegistry(ctx, { identity: 'sire', targetName: '霜' });
  assert.deepEqual([again.profile.base.frame, again.profile.base.physique, again.profile.psychology.constant.mastery, again.profile.diary.length], [80, 'female', 20, 1]);
  assert.deepEqual(clone(chat().sires.霜.bloodline), bloodline);
  globalThis.fetch = () => assert.fail('不该连模型');
  const manual = await runPersonRegistry(ctx, { identity: 'sire', targetName: '雾', inferSire: false, sire: { age: 0, semenVolume: 2, pouch: false }, mood: { enabled: false } });
  assert.equal(manual.record.pouch, false);
  assert.deepEqual([manual.record.age, manual.record.semenVolume, manual.profile.psychology.enabled], [0, 2, false]);
});

test('双身份：一次请求写好两边，授孕意愿也能填；五轴共用一份', async () => {
  const { ctx, chat } = makeCtx('r-dual');
  const bodies = mockModel(EGG);
  const person = await runPersonRegistry(ctx, { identity: 'dual', targetName: '霜', declaredRace: '人类', mood: { constant: { impregnationDesire: 0, conceptionDesire: 100 } }, sire: { spermQuality: 3 } });
  assert.equal(bodies.length, 1);
  assert.equal(person.kind, 'dual');
  assert.equal(chat().sires.霜.spermQuality, 3);
  assert.equal(chat().sires.霜.profile, undefined);
  assert.equal(getMoodView(chat(), '霜').constant.length, 5);
  assert.deepEqual([person.profile.psychology.constant.impregnationDesire, person.profile.psychology.constant.conceptionDesire], [0, 100]);
});

test('双向补登：共用资料都留着，已知心情不被盖掉', async () => {
  const { ctx, chat } = makeCtx('r-add');
  const live = chat();
  addSire(live, '霜', { age: 41, bodySize: 5 });
  updatePersonProfile(live, '霜', (profile) => {
    Object.assign(profile.base, { physique: 'female', frame: 0, muscle: 12, bodyChangedAtMinute: 0 });
    profile.diary = [{ time: '一', content: '旧日记' }];
    profile.psychology = { version: 183, enabled: false, constant: { mastery: 0, impregnationDesire: 7 } };
    profile.immune.metabolism = false;
  });
  mockModel(EGG);
  const dual = await runPersonRegistry(ctx, { identity: 'egg', targetName: '霜' });
  const { base, psychology, diary, immune } = dual.profile;
  assert.equal(dual.kind, 'dual');
  assert.deepEqual([base.physique, base.frame, base.muscle, base.bodyChangedAtMinute, base.age, base.bodySize, diary.length, immune.metabolism], ['female', 0, 12, 0, 41, 5, 1, false]);
  assert.deepEqual([psychology.enabled, psychology.constant.mastery, psychology.constant.impregnationDesire, psychology.constant.autonomy], [false, 0, 7, null]);
  // 反向：已注册的卵方补登精方，不请模型
  addEgg(live, '岚', { physique: 'male', frame: 5 });
  setMoodValues(live, '岚', { constant: { conceptionDesire: 0 } });
  globalThis.fetch = () => assert.fail('不该连模型');
  const other = await runPersonRegistry(ctx, { identity: 'sire', targetName: '岚', sire: { swordOffset: 1 } });
  assert.deepEqual([other.kind, other.profile.base.physique, other.profile.base.frame, other.record.swordOffset, other.profile.psychology.constant.conceptionDesire], ['dual', 'male', 5, 1, 0]);
});

test('使用者填错：送出之前就拒绝，不请模型、什么都不写', async () => {
  const { ctx, chat } = makeCtx('r-invalid');
  chat();
  globalThis.fetch = () => assert.fail('不该连模型');
  const before = clone(chat());
  for (const [options, reason] of [
    [{ identity: 'both' }, /identity/], [{ identity: 'dual', body: { frame: 101 } }, /frame/], [{ identity: 'egg', body: { physique: '男' } }, /physique/],
    [{ identity: 'dual', sire: { spermQuality: 9 } }, /spermQuality/], [{ identity: 'sire', sire: { semenVolume: 3 } }, /semenVolume/],
    [{ identity: 'sire', mood: { constant: { conceptionDesire: 5 } } }, /conceptionDesire/], [{ identity: 'egg', mood: { constant: { mastery: -1 } } }, /mastery/],
    [{ identity: 'sire', mood: { pregnancy: { stance: 5 } } }, /怀孕/],
  ]) await assert.rejects(runPersonRegistry(ctx, { targetName: '霜', ...options }), reason);
  assert.deepEqual(clone(chat()), before);
});

test('写到一半出错：两侧、图鉴与别人都整批还原', async () => {
  for (const identity of ['dual', 'sire', 'egg']) {
    const { ctx, chat } = makeCtx(`r-atomic-${identity}`);
    const live = chat();
    addSire(live, '雪'); addEgg(live, '岚');
    if (identity === 'egg') addSire(live, '霜');
    const before = clone(live);
    const reply = identity === 'sire' ? { ...SIRE, bodyFamiliarity: [{ female: '岚', level: '熟悉' }] } : { ...EGG, skillSetup: { skillDefinitions: [{ name: '新技', description: '说明' }], initialSkills: [], initialTalents: [] } };
    mockModel(() => {
      // 两侧都写完、记快照时才坏掉：快照要读 ctx.chat
      Object.defineProperty(ctx, 'chat', { configurable: true, get() { if (new Error().stack.includes('recordChatStateSnapshot')) throw new Error('存档坏了'); return []; } });
      return reply;
    });
    await assert.rejects(runPersonRegistry(ctx, { identity, targetName: '霜', bundle: identity === 'sire' ? undefined : {} }), /存档坏了/);
    for (const key of ['characters', 'sires', 'skillCatalog', 'nextSkillId']) assert.deepEqual(clone(chat())[key], before[key], `${identity} ${key}`);
    assert.equal(Object.getPrototypeOf(chat().sires), null);
  }
});

test('等回复时换了聊天，或同名的人已被别处注册：作废', async () => {
  const first = makeCtx('r-switch');
  mockModel(() => { first.ctx.chatId = 'other'; return SIRE; });
  await assert.rejects(runPersonRegistry(first.ctx, { identity: 'sire', targetName: '霜' }), /切换了聊天/);
  assert.equal(getPersonKind(first.chat(), '霜'), '');
  const second = makeCtx('r-race');
  mockModel(() => { addEgg(second.chat(), '霜'); return SIRE; });
  await assert.rejects(runPersonRegistry(second.ctx, { identity: 'sire', targetName: '霜' }), /已被注册/);
  assert.equal(getPersonKind(second.chat(), '霜'), 'egg');
});

test('心情开关与请求内容：关着的人不送值与指示、回包夹带也不收；开着才送；没有 stageProfiles', async () => {
  for (const identity of ['egg', 'sire', 'dual']) {
    const { ctx, chat } = makeCtx(`r-mood-${identity}`);
    let bodies = mockModel({ ...EGG, ...SIRE, profile: EGG.profile });
    await runPersonRegistry(ctx, { identity, targetName: '霜', mood: { enabled: false, constant: { mastery: 88 } } });
    assert.doesNotMatch(sentText(bodies), /生理掌控|impregnationDesire|conceptionDesire|stageProfiles/, identity);
    assert.deepEqual([getPersonProfile(chat(), '霜').psychology.enabled, getPersonProfile(chat(), '霜').psychology.constant.mastery, getPersonProfile(chat(), '霜').psychology.constant.autonomy], [false, 88, null]);
    bodies = mockModel({ ...EGG, ...SIRE, profile: EGG.profile });
    await runPersonRegistry(ctx, { identity, targetName: '霜' });
    assert.doesNotMatch(sentText(bodies), /生理掌控|"mastery|:88\D/, `${identity} 重新注册沿用关闭`);
    bodies = mockModel({ ...EGG, ...SIRE, profile: EGG.profile });
    await runPersonRegistry(ctx, { identity, targetName: '霜', mood: { enabled: true } });
    assert.match(sentText(bodies), /生理掌控/, identity);
    assert.doesNotMatch(sentText(bodies), /stageProfiles/);
    assert.equal(getPersonProfile(chat(), '霜').psychology.constant.mastery, 88);
  }
  const { ctx, chat } = makeCtx('r-player', { name1: '霜' });
  mockModel(SIRE);
  await runPersonRegistry(ctx, { identity: 'sire', targetName: '{{user}}' });
  assert.equal(getPersonProfile(chat(), '霜').psychology.enabled, false, '玩家预设关');
});

test('附带着衣、日记、技能：纯精方一次请求写好；子宫专属技能不收', async () => {
  const { ctx, chat, settings } = makeCtx('r-bundle');
  Object.assign(settings, { diaryEnabled: true, skillEnabled: true, wardrobeEnabled: true });
  const bodies = mockModel({ ...SIRE, currentOutfit: { nude: false, main: { name: '军装', note: '深蓝', parts: [], fitProfile: { masking: 'medium', capacity: 'fitted', warmth: 'normal', access: 'normal' } }, accessories: [], wearState: '整齐' }, diary: { time: '初一', content: '到了新的地方。' },
    skillSetup: { skillDefinitions: [{ name: '剑术', description: '用剑' }, { name: '子宫秘法', description: '子宫的技巧', body: 'womb' }], initialSkills: [{ skill: '剑术', level: 3 }, { skill: '子宫秘法', level: 1 }], initialTalents: [{ skill: '剑术', level: 2 }] } });
  const bundleReport = {};
  await runPersonRegistry(ctx, { identity: 'sire', targetName: '霜', bundle: {}, bundleReport });
  assert.equal(bodies.length, 1);
  assert.doesNotMatch(sentText(bodies), /fetusTalents/);
  const profile = getPersonProfile(chat(), '霜');
  assert.equal(profile.wardrobe.items.some((item) => item.name === '军装'), true);
  assert.equal(profile.diary.length, 1);
  assert.deepEqual([profile.skills.length, profile.skills[0].level, profile.talents.length], [1, 3, 1]);
  assert.ok(bundleReport.skipped.some((item) => item.includes('子宫秘法')), JSON.stringify(bundleReport));
  assert.equal(getPersonKind(chat(), '霜'), 'sire');
});

test('单独的着衣、日记、技能流程也接受纯精方；失败时整份不写', async () => {
  const { ctx, chat } = makeCtx('r-parts');
  const live = chat();
  addSire(live, '霜');
  live.skillCatalog = [{ id: 1, name: '剑术', description: '用剑' }]; live.nextSkillId = 2;
  setMoodValues(live, '霜', { constant: { mastery: 77 } }); setMoodEnabled(live, '霜', false);
  const bodies = mockModel({ time: '初一', content: '他写的' });
  assert.deepEqual(await runRegistryDiaryInference(ctx, { targetName: '霜' }), { time: '初一', content: '他写的' });
  assert.doesNotMatch(sentText(bodies), /77|\\"psychology/);
  applyRegistrySkillSetup(live, '霜', { initialSkills: [{ skill: '剑术', level: 2 }] });
  assert.equal(getPersonProfile(live, '霜').skills[0].level, 2);
  const before = clone(live.sires.霜);
  assert.throws(() => applyStartingOutfit(live, '霜', { main: { name: '衣', fitProfile: {} }, accessories: [{}] }));
  assert.deepEqual(clone(live.sires.霜), before);
});

test('精方抽取：旧档案只送身体与体能，衣柜日记心情不送', async () => {
  const { ctx, chat } = makeCtx('r-extract');
  addSire(chat(), '霜');
  updatePersonProfile(chat(), '霜', (profile) => { profile.diary = [{ time: '一', content: '私密日记' }]; profile.base.frame = 13; });
  const bodies = mockModel(SIRE);
  const result = await runRegistrySireExtraction(ctx, { targetName: '霜' });
  assert.deepEqual([result.physique, result.frame, result.vitalityLevel, result.mood.mastery, 'conceptionDesire' in result.mood], ['female', 80, 6, 20, false]);
  assert.doesNotMatch(sentText(bodies), /私密日记/);
  assert.match(sentText(bodies), /\\"frame\\":\s*13/);
});

test('繁育推演已撤除：旧入口不再汇出', () => {
  for (const name of ['runRegistryBreedingInference', 'applyRegistryBreedingInference']) assert.equal(name in registry, false, name);
});

test('追踪整轮：旧档带着待推演状态也不会多发请求；延迟回包碰到已关闭的开关就不写', async () => {
  const { ctx, chat, settings } = makeCtx('r-tracker', { chat: [{ is_user: true, name: '玩家', mes: '走吧' }, { is_user: false, name: '霜', mes: '她点头。' }] });
  addEgg(chat(), '岚'); addSire(chat(), '霜');
  setMoodValues(chat(), '岚', { constant: { mastery: 50 } });
  Object.assign(chat().characters.岚.profile.psychology, { pendingSide: 'mens', generation: 3 });
  settings.nativeToolCalls = false;
  const bodies = mockModel(() => {
    setMoodEnabled(chat(), '岚', false);
    return { tool_calls: [{ name: 'bsRecordExperience', arguments: { female: '岚', action: 'cognition', time: '某日', method: 'perception', content: '她想了想', psychology: { mastery: 'severe_increase' } } }] };
  });
  await runTracker(ctx, { renderStatusPanel() {}, updateMainFlowPrompt() {} }, 'manual');
  assert.equal(bodies.length, 1, sentText(bodies).slice(0, 200));
  assert.doesNotMatch(sentText(bodies), /stageProfiles/);
  assert.equal(getPersonProfile(chat(), '岚').psychology.constant.mastery, 50);
});
