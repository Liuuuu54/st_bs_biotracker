// 1.8.3 纯精方的需求变速（个体倍率、具名状态）与痛即为爽的归属
import assert from 'node:assert/strict';
import test, { afterEach } from 'node:test';
import { applyPersonPace, buildPaceView } from '../scripts/pace_panel.js';
import { getPersonProfile, removeIdentity, setNeedImmunity, updatePersonProfile } from '../scripts/person.js';
import { applyRegistryResult, runPersonRegistry } from '../scripts/registry.js';
import { normalizeSireProfile } from '../scripts/sire_profile.js';
import { recordChatStateSnapshot, restoreChatStateFromSnapshot } from '../scripts/state.js';
import { DAY, addSire, clone, loadSample, makeCtx, mockModel, near, ok, trio } from './helpers_183.mjs';

const REAL_FETCH = globalThis.fetch;
afterEach(() => { globalThis.fetch = REAL_FETCH; delete globalThis.SillyTavern; });
const pass = (chat, minute) => ok(chat, 'bsPassedTime', { minute });
const pace = (chat, name, action, fields) => { const result = applyPersonPace(chat, name, action, fields); assert.equal(result.ok, true, result.message); return result; };
/** 解除需求免疫、不自理，方便直接比累积量 */
function awake() {
  const chat = trio();
  chat.narrativeDensity = 'immersive';
  setNeedImmunity(chat, '霜', false);
  return chat;
}
const names = (profile) => (profile.speedStates || []).map((item) => item.name);

test('痛即为爽不进纯精方：旧资料清掉、双身份拆开不带、长回子宫还在', () => {
  assert.deepEqual(normalizeSireProfile({ immune: { metabolism: false, lactating: true, painPleasure: true, miscarriage: true } }).immune, { metabolism: false, lactating: true });
  const chat = trio();
  Object.assign(chat.characters.月.profile.immune, { painPleasure: true, lactating: true });
  ok(chat, 'bsPhysiology', { female: '月', action: 'body', time: '初一', content: '子宫消失', body: 'loseWomb' });
  assert.equal(chat.sires.月.profile.immune.painPleasure, undefined);
  assert.equal(chat.sires.月.profile.immune.lactating, true);
  updatePersonProfile(chat, '月', (profile) => { profile.immune.lactating = false; });
  ok(chat, 'bsPhysiology', { female: '月', action: 'body', time: '初二', content: '子宫长回', body: 'gainWomb' });
  assert.deepEqual([chat.characters.月.profile.immune.painPleasure, chat.characters.月.profile.immune.lactating], [true, false]);
});

test('倍率与状态：存档重载、快照、别的工具写回后都在；1 与 0 分得清', () => {
  const chat = awake();
  pace(chat, '霜', 'own', { need: '0' });
  assert.equal(chat.sires.霜.profile.bio.needSpeedMultiplier, 0);
  pace(chat, '霜', 'own', { need: 3 });
  pace(chat, '霜', 'state', { name: '加护', need: 2, duration: 'condition', condition: '离开神殿' });
  ok(chat, 'bsUpdateCharacterStatus', { male: '霜', options: { libido: 20 } });
  const loaded = loadSample(chat);
  const snapshot = recordChatStateSnapshot(loaded.ctx, loaded.state, { reason: 'manual_pace' });
  delete loaded.state.sires.霜.profile.bio;
  delete loaded.state.sires.霜.profile.speedStates;
  restoreChatStateFromSnapshot(loaded.state, snapshot);
  for (const target of [loaded.state, loaded.chat()]) {
    const profile = getPersonProfile(target, '霜');
    assert.deepEqual([profile.bio, names(profile)], [{ needSpeedMultiplier: 3 }, ['加护']]);
    assert.deepEqual([buildPaceView(profile).need, buildPaceView(profile).own.need], ['×6', 3]);
  }
  pace(chat, '霜', 'clear', { name: '加护' });
  pace(chat, '霜', 'reset');
  assert.deepEqual([chat.sires.霜.profile.bio, chat.sires.霜.profile.speedStates], [undefined, undefined]);
});

test('推进照倍率累积；拆成零头推进结果相同；0 停住；陪伴维持原速', () => {
  const run = (need, steps) => { const chat = awake(); pace(chat, '霜', 'own', { need }); for (const minute of steps) pass(chat, minute); return chat.sires.霜.profile.metabolism; };
  const plain = run(1, [240]);
  assert.ok(plain.odor > 0);
  near(run(2, [240]).odor, plain.odor * 2, '两倍', 0.02);
  near(run(2, [30, 90, 45, 75]).odor, run(2, [240]).odor, '零头', 0.02);
  assert.equal(run(0, [240]).odor, 0);
  assert.equal(run(2, [240]).companionship, plain.companionship);
});

test('限时状态到期切段：一次推完与分两次相同，之后回原速并告诉主线', () => {
  const make = () => { const chat = awake(); pace(chat, '霜', 'state', { name: '药效', need: 4, duration: 'timed', hours: 2 }); return chat; };
  const plain = awake();
  pass(plain, 360);
  const once = make();
  pass(once, 360);
  const twice = make();
  pass(twice, 120);
  assert.deepEqual(names(twice.sires.霜.profile), []);
  pass(twice, 240);
  const odor = (chat) => chat.sires.霜.profile.metabolism.odor;
  near(odor(once), odor(twice), '切段', 0.02);
  near(odor(once), odor(plain) * (2 * 4 + 4) / 6, '前两小时四倍', 0.03);
  assert.equal(once.sires.霜.profile.base.narrativeEvents.filter((text) => text.includes('药效')).length, 1);
});

test('纯精方只收需求轴：妊娠、分娩与「本次妊娠」拒绝，不改动', () => {
  const chat = awake();
  const before = clone(chat);
  for (const [action, fields] of [['own', { gestation: 2, need: 2 }], ['own', { labor: 0 }], ['own', { gestationDays: 7 }], ['own', { need: 11 }],
    ['state', { name: '甲', labor: 2, need: 2 }], ['state', { name: '甲', need: 1 }], ['state', { name: '甲', need: 2, duration: 'pregnancy' }]]) {
    assert.equal(applyPersonPace(chat, '霜', action, fields).ok, false, JSON.stringify(fields));
  }
  assert.deepEqual(clone(chat), before);
  assert.equal(applyPersonPace(chat, '没有', 'own', {}).ok, false);
});

test('双身份拆成纯精方：只带需求轴；长回子宫时需求照精方、妊娠与分娩照原本', () => {
  const chat = trio();
  pace(chat, '月', 'own', { labor: 2, need: 3 });
  pace(chat, '月', 'state', { name: '两轴', gestation: 2, need: 2 });
  pace(chat, '月', 'state', { name: '只管妊娠', gestation: 3 });
  pace(chat, '月', 'state', { name: '会解除', labor: 2, need: 2 });
  ok(chat, 'bsPhysiology', { female: '月', action: 'body', time: '初一', content: '子宫消失', body: 'loseWomb' });
  const sire = chat.sires.月.profile;
  assert.deepEqual(sire.bio, { needSpeedMultiplier: 3 });
  assert.deepEqual(sire.speedStates.map(({ name, gestation, labor, need }) => [name, gestation, labor, need]), [['两轴', 1, 1, 2], ['会解除', 1, 1, 2]]);
  pace(chat, '月', 'reset');
  pace(chat, '月', 'clear', { name: '会解除' });
  pace(chat, '月', 'state', { name: '两轴', need: 5 });
  pace(chat, '月', 'state', { name: '新的', need: 0.5 });
  ok(chat, 'bsPhysiology', { female: '月', action: 'body', time: '初二', content: '子宫长回', body: 'gainWomb' });
  const egg = chat.characters.月.profile;
  assert.deepEqual([egg.bio.laborSpeedMultiplier, egg.bio.needSpeedMultiplier], [2, undefined]);
  assert.deepEqual(egg.speedStates.map(({ name, gestation, labor, need }) => [name, gestation, labor, need]), [['两轴', 2, 1, 5], ['只管妊娠', 3, 1, 1], ['新的', 1, 1, 0.5]]);
  assert.equal(new Set(egg.speedStates.map((item) => item.id)).size, 3);
  assert.equal(removeIdentity(chat, '月', 'egg').applied, true);
  assert.deepEqual(names(chat.sires.月.profile), ['两轴', '新的']);
});

test('纯精方补登卵方：需求倍率沿用，注册时有填就照填的', () => {
  for (const [needSpeedMultiplier, expected] of [[null, 3], [2, 2], [1, undefined]]) {
    const chat = trio();
    pace(chat, '霜', 'own', { need: 3 });
    applyRegistryResult(chat, { name: '霜', profile: { base: { race: '人类', age: 30, stage: '卵泡期' } } }, { needSpeedMultiplier });
    assert.equal(chat.characters.霜.profile.bio.needSpeedMultiplier, expected);
    assert.equal(chat.sires.霜.profile, undefined);
  }
});

test('不在场满 12 小时照常生活，也照倍率折算', () => {
  const away = (need) => { const chat = awake(); chat.sires.霜.isHere = false; pace(chat, '霜', 'own', { need }); pass(chat, 26 * 60); return chat.sires.霜.profile.metabolism; };
  const [plain, fast, stopped] = [away(1), away(2), away(0)];
  assert.ok(plain.odor > 0);
  near(fast.odor, plain.odor * 2, '不在场两倍', 0.02);
  assert.equal(stopped.odor, 0);
});

test('需求免疫时状态照样到期', () => {
  const chat = trio();
  pace(chat, '霜', 'state', { name: '药效', need: 4, duration: 'timed', hours: 2 });
  chat.sires.霜.isHere = false;
  pass(chat, DAY);
  assert.deepEqual(names(chat.sires.霜.profile), []);
  assert.equal(chat.sires.霜.profile.metabolism.odor, 0);
});

// ── 注册页填的需求倍率 ─────────────────────────────────
const EGG_REPLY = (name) => ({ name, profile: { base: { race: '人类', age: 24, stage: '卵泡期' } } });
const signUp = (ctx, identity, targetName, extra = {}) => { mockModel(identity === 'sire' ? { age: 30 } : EGG_REPLY(targetName)); return runPersonRegistry(ctx, { identity, targetName, declaredRace: '人类', ...extra }); };
const speedOf = (chat, name) => getPersonProfile(chat, name).bio?.needSpeedMultiplier;

test('注册纯精方：0 停住、1 与没填都不存、字串照数字；写进快照与存档', async () => {
  const { ctx, chat } = makeCtx('speed-new');
  for (const [name, value, expected] of [['甲', 0, 0], ['乙', '0', 0], ['丙', 2.5, 2.5], ['丁', 1, undefined], ['戊', null, undefined], ['己', undefined, undefined], ['庚', '', undefined], ['辛', 10, 10]]) {
    await signUp(ctx, 'sire', name, { needSpeedMultiplier: value });
    assert.equal(speedOf(chat(), name), expected, name);
    assert.equal(chat().characters[name], undefined);
  }
  const back = clone(chat());
  delete back.sires.丙;
  restoreChatStateFromSnapshot(back, back.snapshots.at(-1));
  assert.equal(speedOf(back, '丙'), 2.5);
  const loaded = loadSample(chat(), { chatId: 'speed-reload' });
  assert.deepEqual(['甲', '丙', '丁'].map((name) => speedOf(loaded.state, name)), [0, 2.5, undefined]);
  assert.equal(buildPaceView(getPersonProfile(loaded.state, '甲')).own.need, 0);
});

test('注册倍率越界：送模型前就拒绝，三种身份都一样，什么都没写', async () => {
  const { ctx, chat } = makeCtx('speed-bad');
  await signUp(ctx, 'sire', '霜', { needSpeedMultiplier: 3 });
  const before = clone(chat());
  globalThis.fetch = () => assert.fail('不该连模型');
  for (const identity of ['egg', 'sire', 'dual']) for (const needSpeedMultiplier of [-1, 10.5, 'abc', NaN, Infinity, true, {}]) {
    await assert.rejects(runPersonRegistry(ctx, { identity, targetName: '霜', needSpeedMultiplier }), /needSpeedMultiplier/, `${identity} ${String(needSpeedMultiplier)}`);
  }
  assert.deepEqual(clone(chat()), before);
});

test('重新注册：没填沿用原值，填了照填的，1 清回原速；具名变速与免疫都不动', async () => {
  const { ctx, chat } = makeCtx('speed-again');
  await signUp(ctx, 'sire', '霜', { needSpeedMultiplier: 3 });
  pace(chat(), '霜', 'state', { name: '加护', need: 2, duration: 'condition', condition: '离开神殿' });
  setNeedImmunity(chat(), '霜', false);
  for (const [value, expected] of [[null, 3], [0, 0], [null, 0], [4, 4], [1, undefined]]) {
    await signUp(ctx, 'sire', '霜', { needSpeedMultiplier: value });
    const profile = getPersonProfile(chat(), '霜');
    assert.deepEqual([profile.bio?.needSpeedMultiplier, names(profile), Boolean(profile.immune.metabolism)], [expected, ['加护'], false]);
  }
});

test('补登与移除：倍率跟着人走，两个方向都一样；填了就照填的', async () => {
  for (const [value, expected] of [[null, 3], [0, 0], [1, undefined]]) {
    for (const [first, second] of [['sire', 'egg'], ['egg', 'sire'], ['sire', 'dual'], ['egg', 'dual']]) {
      const { ctx, chat } = makeCtx(`speed-${first}-${second}-${value}`);
      await signUp(ctx, first, '霜', { needSpeedMultiplier: 3 });
      await signUp(ctx, second, '霜', { needSpeedMultiplier: value });
      const label = `${first}→${second} ${value}`;
      assert.equal(speedOf(chat(), '霜'), expected, label);
      assert.equal(chat().sires.霜.profile, undefined, label);
      for (const side of ['egg', 'sire']) {
        const copy = clone(chat());
        assert.equal(removeIdentity(copy, '霜', side).applied, true);
        assert.equal(speedOf(copy, '霜'), expected, `${label} 移除 ${side}`);
      }
    }
  }
});

test('旧介面把倍率放在 egg 里也收；外层有填时以外层为准，0 不会被盖掉', async () => {
  const { ctx, chat } = makeCtx('speed-old-ui');
  await signUp(ctx, 'egg', '甲', { egg: { needSpeedMultiplier: 2 } });
  await signUp(ctx, 'dual', '乙', { needSpeedMultiplier: 0, egg: { needSpeedMultiplier: 2 } });
  assert.deepEqual([speedOf(chat(), '甲'), speedOf(chat(), '乙')], [2, 0]);
});

test('旧档的精方没有共用档案、或残留痛即为爽：读进来照常速，注册补填后生效', async () => {
  const sample = trio();
  addSire(sample, '雪');
  delete sample.sires.雪.profile;
  sample.sires.霜.profile.immune.painPleasure = true;
  const { ctx, state: chat, chat: now } = loadSample(sample);
  assert.deepEqual([speedOf(chat, '雪'), speedOf(chat, '霜'), chat.sires.霜.profile.immune.painPleasure], [undefined, undefined, undefined]);
  await signUp(ctx, 'sire', '雪', { needSpeedMultiplier: 0 });
  await signUp(ctx, 'sire', '霜');
  assert.deepEqual([speedOf(now(), '雪'), speedOf(now(), '霜')], [0, undefined]);
});

test('免疫开着时倍率不起作用、也不会因此关掉免疫；关掉后照倍率与具名状态相乘', async () => {
  const { ctx, chat } = makeCtx('speed-immune');
  await signUp(ctx, 'sire', '霜', { needSpeedMultiplier: 2 });
  chat().narrativeDensity = 'immersive';
  assert.equal(getPersonProfile(chat(), '霜').immune.metabolism, true);
  pass(chat(), 240);
  assert.equal(getPersonProfile(chat(), '霜').metabolism.odor, 0);
  const gain = (own, state) => {
    const copy = clone(chat());
    setNeedImmunity(copy, '霜', false);
    pace(copy, '霜', 'own', { need: own });
    if (state !== null) pace(copy, '霜', 'state', { name: '药效', need: state, duration: 'condition', condition: '药退' });
    pass(copy, 120);
    return copy.sires.霜.profile.metabolism.odor;
  };
  const plain = gain(1, null);
  assert.ok(plain > 0);
  near(gain(2, 2), plain * 4, '相乘', 0.03);
  assert.deepEqual([gain(0, 5), gain(5, 0)], [0, 0]);
});
