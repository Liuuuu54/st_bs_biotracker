// 1.8.3 以人为单位：精方共用资料、需求免疫、体外射精、生理连动倍率、旧档迁移
import assert from 'node:assert/strict';
import test, { afterEach } from 'node:test';
import * as state from '../scripts/state.js';
import { getGrowthAvailability } from '../scripts/growth_season.js';
import { getPerson, getPersonKind, getPersonProfile, listPersons, removeIdentity, setNeedImmunity, updatePersonProfile } from '../scripts/person.js';
import { deleteLibraryEntry, importLibraryEntry, saveEggToLibrary, saveSireToLibrary } from '../scripts/character_library.js';
import { getSireQualityState, upsertSireRecord } from '../scripts/sires.js';
import { buildTrackerPayload } from '../scripts/tracker.js';
import { DAY, SAMPLES, addSire, call, clone, loadSample, makeCtx, near, ok, refuse, trio } from './helpers_183.mjs';
import { carrier, chatWith, egg, fetus, person } from './helpers_182.mjs';

afterEach(() => { delete globalThis.SillyTavern; });
const COAT = { name: '外套', note: '黑色', slot: 'main', fitProfile: { masking: 'low', capacity: 'fitted', warmth: 'normal', access: 'normal' } };

test('名单：双身份只列一次；纯精方没有阶段、宫压与妊娠', () => {
  const chat = trio();
  assert.deepEqual(listPersons(chat).map(({ name, kind }) => [name, kind]), [['岚', 'egg'], ['月', 'dual'], ['霜', 'sire']]);
  const { profile, character } = getPerson(chat, '霜');
  assert.equal(character, null);
  assert.equal(profile.base.stage, null);
  assert.deepEqual([profile.base.physique, profile.base.bust, profile.immune.metabolism], ['male', 0, true]);
  assert.equal(chat.sires.月.profile, undefined, '双身份只有卵方那一份');
  assert.equal(getPerson(chat, '没有'), null);
});

test('纯精方能用衣柜、日记、技能、认知与状态；换到女体格也一样', () => {
  const chat = trio();
  updatePersonProfile(chat, '霜', (profile) => { profile.base.physique = 'female'; });
  ok(chat, 'bsAddWardrobeItem', { male: '霜', item: COAT });
  ok(chat, 'bsChangeOutfit', { male: '霜', mainItemId: '外套' });
  ok(chat, 'bsWriteDiary', { male: '霜', time: '初一', content: '雨停了。' });
  ok(chat, 'bsRecordExperience', { female: '霜', action: 'cognition', time: '初一', method: 'perception', content: '有些累' });
  ok(chat, 'bsUpdateCharacterStatus', { male: '霜', options: { vitality: -30, libido: 20 } });
  refuse(chat, 'bsUpdateCharacterStatus', { male: '霜', options: { uterinePressure: 5 } });
  const profile = getPersonProfile(chat, '霜');
  assert.equal(profile.wardrobe.items.some((item) => item.name === '外套'), true);
  assert.equal(profile.diary[0].content, '雨停了。');
  assert.equal(profile.cognitionRecords.at(-1).content, '有些累');
  assert.equal(profile.base.libido, 20);
  assert.equal(getPersonKind(chat, '霜'), 'sire', '不会变成卵方');
});

test('移除任一身份：共用资料留给另一侧；只有一个身份时不处理', () => {
  for (const identity of ['egg', 'sire']) {
    const chat = trio();
    updatePersonProfile(chat, '月', (profile) => { profile.base.frame = 0; profile.psychology.constant.autonomy = 0; profile.diary = [{ time: '甲', content: '乙' }]; });
    assert.equal(removeIdentity(chat, '月', identity).applied, true);
    const person = getPerson(chat, '月');
    assert.equal(person.kind, identity === 'egg' ? 'sire' : 'egg');
    assert.deepEqual([person.profile.base.frame, person.profile.psychology.constant.autonomy, person.profile.diary.length], [0, 0, 1]);
    assert.equal(removeIdentity(chat, '月', identity).applied, false);
  }
});

test('高潮：清空性欲；纯精方不排卵也不扣存量；体外射精只扣一次存量', () => {
  const chat = trio();
  for (const name of ['霜', '月']) {
    ok(chat, 'bsUpdateCharacterStatus', { male: name, options: { libido: 60 } });
    const vitals = () => { const { vitality, psyStress } = getPersonProfile(chat, name).base; return [vitality, psyStress]; };
    const before = vitals();
    ok(chat, 'bsUpdateCharacterStatus', { male: name, options: { orgasm: true } });
    assert.equal(getPersonProfile(chat, name).base.libido, 0);
    assert.equal(getSireQualityState(chat, name).reserve, 1);
    ok(chat, 'bsAddSperm', { action: 'external', male: name });
    near(getSireQualityState(chat, name).reserve, 0.6);
    assert.deepEqual(vitals(), before, '高潮与射精都不自动扣活力情压');
  }
  assert.equal(getPersonProfile(chat, '霜').base.eggs, undefined);
});

test('体外射精：和 deposit 扣同样的量；插入中不动插入、精液与受孕状态；没有档案与纯卵方', () => {
  const inside = trio(), outside = trio();
  ok(inside, 'bsAddSperm', { female: '岚', male: '霜', action: 'insert', amount: 0 });
  Object.assign(outside, clone(inside));
  ok(inside, 'bsAddSperm', { female: '岚', male: '霜', action: 'deposit', amount: 10 });
  const pick = (chat) => { const { penetrationState, penetrationSource, sperms, spermContacts } = chat.characters.岚.profile.base; return clone({ penetrationState, penetrationSource, sperms, spermContacts }); };
  const before = pick(outside);
  ok(outside, 'bsAddSperm', { action: 'external', male: '霜' });
  assert.deepEqual(pick(outside), before);
  near(getSireQualityState(outside, '霜').reserve, getSireQualityState(inside, '霜').reserve);
  assert.equal(outside.sires.霜.lastEjaculationAt, inside.sires.霜.lastEjaculationAt);
  ok(outside, 'bsAddSperm', { female: '岚', male: '霜', action: 'withdraw', amount: 0 });
  assert.equal(call(outside, 'bsAddSperm', { action: 'external', male: '路人' }).applied, true);
  refuse(outside, 'bsAddSperm', { action: 'external', male: '岚' });
  outside.sires.霜.alwaysPeak = true;
  ok(outside, 'bsAddSperm', { action: 'external', male: '霜' });
  assert.equal(getSireQualityState(outside, '霜').reserve, 1, '恒定巅峰仍是满的');
});

test('需求免疫：预设开；关掉后累积，免疫期间不补算；每个人独立；拒绝调整', () => {
  const chat = trio();
  addSire(chat, '雪');
  refuse(chat, 'bsAdjustMetabolism', { male: '霜', options: { food: 'severe_increase' } });
  assert.equal(setNeedImmunity(chat, '雪', false).applied, true);
  ok(chat, 'bsPassedTime', { hour: 5 });
  assert.equal(getPersonProfile(chat, '霜').metabolism.food ?? 0, 0);
  assert.ok(getPersonProfile(chat, '雪').metabolism.thirst > 0);
  ok(chat, 'bsPassedTime', { minute: 50 });
  setNeedImmunity(chat, '霜', false);
  ok(chat, 'bsPassedTime', { minute: 10 });
  const lifted = getPersonProfile(chat, '霜').metabolism.thirst, before = getPersonProfile(chat, '雪').metabolism.thirst;
  assert.ok(lifted < before / 30, `只算解除后的 10 分钟：${lifted}`);
  ok(chat, 'bsPassedTime', { hour: 3 });
  assert.ok(getPersonProfile(chat, '霜').metabolism.thirst > 0);
  ok(chat, 'bsAdjustMetabolism', { male: '霜', options: { thirst: 'severe_decrease' } });
  assert.equal(setNeedImmunity(chat, '没有', true).applied, false);
  // 双身份两个入口是同一份，时间只结算一次
  for (const name of ['月', '岚']) { setNeedImmunity(chat, name, true); setNeedImmunity(chat, name, false); }
  ok(chat, 'bsPassedTime', { hour: 4 });
  assert.equal(getPersonProfile(chat, '月').metabolism.sleep, getPersonProfile(chat, '岚').metabolism.sleep);
});

test('品质与恢复倍率：各档门槛；5% 活力＋95% 情压 → 0.64 与 0.5；100%＋10% → 半衰期约 9.09 小时', () => {
  const chat = trio();
  const caps = getPersonProfile(chat, '霜').base;
  const vitalityCap = caps.vitality, stressCap = caps.psyStress * 2;
  const at = (vitality, stress) => {
    updatePersonProfile(chat, '霜', (profile) => { profile.base.vitality = vitalityCap * vitality; profile.base.psyStress = stressCap * stress; });
    return getSireQualityState(chat, '霜');
  };
  for (const [vitality, quality, recovery] of [[0.09, 0.8, 0.5], [0.1, 0.8, 0.75], [0.29, 0.8, 0.75], [0.3, 1, 0.9], [0.5, 1, 1], [0.79, 1, 1], [0.8, 1, 1.2]]) {
    const result = at(vitality, 0.5);
    near(result.vitalityQuality, quality, `活力 ${vitality}`); near(result.recoveryRate, recovery, `活力 ${vitality}`);
  }
  for (const [stress, quality, recovery] of [[0.19, 1, 1.1], [0.2, 1, 1], [0.6, 1, 1], [0.61, 1, 0.9], [0.8, 1, 0.9], [0.81, 0.8, 0.75]]) {
    const result = at(0.5, stress);
    near(result.stressQuality, quality, `情压 ${stress}`); near(result.recoveryRate, recovery, `情压 ${stress}`);
  }
  const worst = at(0.05, 0.95);
  near(worst.vitalityQuality * worst.stressQuality, 0.64); near(worst.recoveryRate, 0.5);
  const best = at(1, 0.1);
  near(best.recoveryRate, 1.32); near(best.halfLifeHours, 12 / 1.32);
});

test('跨恢复档先用旧倍率结清：60% 起 1 倍 12 小时、再 0.5 倍 24 小时 → 80%、90%；禁欲天数不断', () => {
  const chat = trio();
  const cap = getPersonProfile(chat, '霜').base.vitality;
  updatePersonProfile(chat, '霜', (profile) => { profile.base.vitality = cap * 0.6; });
  ok(chat, 'bsAddSperm', { action: 'external', male: '霜' });
  near(getSireQualityState(chat, '霜').reserve, 0.6);
  chat.minutesPassed += 12 * 60;
  updatePersonProfile(chat, '霜', (profile) => { profile.base.vitality = 0; });
  near(getSireQualityState(chat, '霜').reserve, 0.8, '前段');
  assert.equal(chat.sires.霜.lastEjaculationAt, 0);
  chat.minutesPassed += 24 * 60;
  near(getSireQualityState(chat, '霜').reserve, 0.9, '后段');
  assert.equal(chat.sires.霜.lastEjaculationAt, 0, '换倍率不重设禁欲起点');
});

test('性欲只影响精量提示：六档；品质与恢复不变', () => {
  const chat = trio();
  const base = getSireQualityState(chat, '霜');
  const hints = [0, 20, 40, 60, 80, 100].map((libido) => {
    updatePersonProfile(chat, '霜', (profile) => { profile.base.libido = libido; });
    const result = getSireQualityState(chat, '霜');
    near(result.effective, base.effective); near(result.recoveryRate, base.recoveryRate);
    return result.amountHint;
  });
  assert.deepEqual(hints, [0.8, 0.9, 1, 1.1, 1.2, 1.3]);
});

test('追踪请求：只登记精方也送出他的状态；衣柜日记不混进别人', () => {
  const { ctx, settings, chat } = makeCtx('sire-only');
  addSire(chat(), '霜');
  ok(chat(), 'bsWriteDiary', { male: '霜', time: '初一', content: '他的日记' });
  const row = buildTrackerPayload(ctx, settings).registered_sires.find((item) => item.name === '霜');
  assert.match(JSON.stringify(row), /男体格/);
  assert.doesNotMatch(JSON.stringify(row), /bodyChangedAt/);
  assert.equal(row.immune.metabolism, true);
});

test('角色库：体格与心情开关规则一起带', () => {
  const chat = trio();
  updatePersonProfile(chat, '霜', (profile) => { profile.base.physique = 'female'; profile.base.frame = 0; });
  updatePersonProfile(chat, '岚', (profile) => { profile.base.physique = 'male'; profile.base.muscle = 0; });
  const settings = {};
  saveSireToLibrary(settings, chat, '霜'); saveEggToLibrary(settings, chat, '岚');
  const fresh = state.createEmptyChatState();
  importLibraryEntry(fresh, settings, '霜', { userName: '玩家' }); importLibraryEntry(fresh, settings, '岚', { userName: '岚' });
  assert.deepEqual([getPersonProfile(fresh, '霜').base.physique, getPersonProfile(fresh, '霜').base.frame, getPersonProfile(fresh, '霜').psychology.enabled], ['female', 0, true]);
  assert.deepEqual([getPersonProfile(fresh, '岚').base.physique, getPersonProfile(fresh, '岚').base.muscle, getPersonProfile(fresh, '岚').psychology.enabled], ['male', 0, false]);
  assert.equal(deleteLibraryEntry(settings, '霜'), true);
});

// ── 旧档 ──────────────────────────────────────

test('旧档样本：补体格，不看活力；0 留着；当季可用一次；重复读取不重新判定', () => {
  const { state: chat, chat: reload } = loadSample(SAMPLES.egg);
  const { base, psychology } = chat.characters.旧.profile;
  assert.equal(chat.schemaVersion, 29);
  assert.deepEqual([base.physique, base.frame, base.muscle, base.build, base.bodyChangedAtMinute], ['female', 50, 50, 30, null]);
  assert.deepEqual([psychology.constant.mastery, psychology.constant.conceptionDesire, psychology.constant.autonomy, psychology.constant.impregnationDesire], [0, 80, null, null]);
  ok(chat, 'bsGrowBody', { female: '旧', time: '某日', reason: '长开了', frame: 5 });
  chat.characters.旧.profile.psychology.enabled = false;
  chat.schemaVersion = 28;
  const again = reload();
  assert.equal(getGrowthAvailability(again, '旧').available, false, '第 0 分钟成长后重跑迁移也不能再用');
  assert.equal(again.characters.旧.profile.psychology.enabled, false, '已经是新版的开关照旧');
  const bare = loadSample(SAMPLES.bare).state.characters.旧.profile;
  assert.equal(bare.base.build, 0);
  assert.equal(getGrowthAvailability(loadSample(SAMPLES.bare).state, '旧').available, true);
});

test('旧档的心情开关：推演过的玩家关、没推演的 NPC 开、明确关闭的留着关、认不出玩家时关', () => {
  const enabled = (sample, name1) => loadSample(sample, { name1 }).state.characters.旧.profile.psychology.enabled;
  assert.equal(enabled(SAMPLES.egg, '旧'), false);
  assert.equal(enabled(SAMPLES.egg, '玩家'), true);
  assert.equal(enabled(SAMPLES.bare, '玩家'), true);
  assert.equal(enabled(SAMPLES.off, '玩家'), false);
  assert.equal(enabled(SAMPLES.egg, ''), false);
  assert.equal(loadSample(SAMPLES.off).state.characters.旧.profile.psychology.constant.mastery, 55, '关着也留值');
});

test('旧档孕中：本胎心情接上，育儿信心 0 补进常态，极端值留着，今天动过的轴不能再动，待推演不重启', () => {
  const { state: chat } = loadSample(SAMPLES.pregnant);
  const psy = chat.characters.旧.profile.psychology;
  assert.deepEqual([psy.pregnancy.preg, psy.pregnancy.acceptance, psy.pregnancy.stance, psy.pregnancy.birthConfidence, psy.pregnancy.parentalResponsibility], ['old-key', 66, 20, null, null]);
  assert.deepEqual([psy.constant.confidence, psy.constant.autonomy], [0, 120]);
  assert.equal(psy.pendingSide, undefined);
  const result = call(chat, 'bsRecordExperience', { female: '旧', action: 'cognition', time: '三日', method: 'perception', content: '又想了想', psychology: { acceptance: 'slight_increase' } });
  assert.match(result.message, /今天已经变动过/);
});

test('旧档精方：平面栏位不动，补共用资料；reserveAt 起头禁欲；双身份不留第二份；快照一并升级', () => {
  const { ctx, state: chat } = loadSample(SAMPLES.sires);
  const sire = chat.sires.霜;
  assert.deepEqual([sire.spermQuality, sire.reserve, sire.reserveAt, sire.lastEjaculationAt, sire.descriptions.normalDescription[0].value], [1.2, 0.6, 1200, 1200, '银发']);
  assert.deepEqual([sire.profile.base.physique, sire.profile.immune.metabolism, sire.profile.psychology.enabled], ['male', true, true]);
  assert.equal(chat.sires.月.profile, undefined);
  assert.equal(getGrowthAvailability(chat, '霜').available, true);
  state.recordChatStateSnapshot(ctx, chat, { messageCount: 0, reason: 'x' });
  updatePersonProfile(chat, '霜', (profile) => { profile.base.frame = 5; });
  state.restoreChatStateFromSnapshot(chat, chat.snapshots.at(-1));
  assert.equal(getPersonProfile(chat, '霜').base.frame, 50);
  assert.equal(chat.minutesPassed < DAY * 2, true);
});

test('手动指定的育儿袋跟着人走：移除卵方、长出子宫都不变，袋里的蛋与幼体不会掉出来', () => {
  const chat = chatWith([person('澄', { pouch: true }), person('袋', { race: '袋兽族', pouch: false }), person('玄', { race: '龟族' }, { hatchingEggs: [egg('袋蛋', { hatchDays: 101 })] }),
    carrier('澜', 280, [fetus(1, { race: '袋兽族', fatherRace: '袋兽族', embryoType: '胎生' })], { race: '袋兽族' })]);
  for (const name of ['澄', '袋']) upsertSireRecord(chat, name, { spermQuality: 1 });
  ok(chat, 'bsChildbirth', { female: '澜', mode: 'surgical' });
  ok(chat, 'bsIncubateEgg', { eggIds: ['袋蛋'], site: 'pouch', holder: '澄' });
  const child = () => chat.characters.澜.profile.children[0];
  ok(chat, 'bsTransferEgg', { childIds: [child().id], destination: { type: 'pouch', name: '澄' } });
  for (const name of ['澄', '袋']) assert.equal(removeIdentity(chat, name, 'egg').applied, true);
  ok(chat, 'bsPassedTime', { day: 5 });
  const care = chat.characters.玄.profile.hatchingEggs[0].care;
  assert.deepEqual([chat.sires.澄.pouch, chat.sires.袋.pouch, care.site, care.holder, child().pouchCare.holder], [true, false, 'pouch', '澄', '澄']);
  for (const name of ['澄', '袋']) ok(chat, 'bsPhysiology', { action: 'body', time: '某日', content: '长出子宫', female: name, body: 'gainWomb' });
  ok(chat, 'bsPassedTime', { day: 1 });
  assert.deepEqual([chat.characters.澄.profile.base.pouch, chat.characters.袋.profile.base.pouch, child().pouchCare.holder], [true, false, '澄']);
});
