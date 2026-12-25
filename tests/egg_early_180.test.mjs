import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { hatchOutcome } from '../tools/hatch-outcome-180.mjs';
import { describeEggOutlook, describeEggStatus, getEggBreach, getEggMembrane, getEggRemainingDays, listRescueStates, resolveEgg, settleEgg, startRescue } from '../scripts/egg_incubation.js';
import { getChatState, getSettings } from '../scripts/state.js';
import { buildMainFlowPrompt, buildTrackerPayload } from '../scripts/tracker.js';
import { applyToolCall, describeBirthNote, describeBirthRecord, setRoutineFetalEventsEnabled } from '../scripts/tools.js';

const DAY = 1440;
afterEach(() => setRoutineFetalEventsEnabled(true));
const reload = (value) => JSON.parse(JSON.stringify(value));
const near = (actual, expected, slack = 0.0006) => assert.ok(Math.abs(actual - expected) < slack, `${actual} ≠ ${expected}`);
const member = (embryoId, extra = {}) => ({ embryoId, race: '龟族', gender: '女', embryoType: '卵生', fathers: '父', health: 50, reserve: 0.78, ownDays: 280, ...extra });
const egg = (I, A = 1, { days = 100, site, members = [member(1)], id = 'e1', ...extra } = {}) => ({ id, birthPregnancy: 'p1', mode: 'natural', shellIntegrity: I, membrane: A, members,
  laidAtMinute: 0, settledAtMinute: 0, incubatedDays: 0, hatchDays: days, ...(site ? { care: { site, holder: null, heat: null } } : {}), ...extra });

const person = (name, base = {}) => ({ name, initialized: true, profile: {
  base: { race: '人类', stage: '卵泡期', days: 0, age: 24, isHere: true, vitality: 100, vitalityLevel: 4, psyStress: 0, psyStressLevel: 4, uterinePressure: 0, eggs: 0, sperms: [], ...base },
  pregnant: { pregnantDays: 0, effectivePregnantDays: 0, fetusesCount: 0, fetuses: [], prenatalCare: 'normal' },
  bio: { gestationSpeciesSpeed: 1, breedTolerance: 1, birthDifficulty: 1 }, belief: { pregnancyBelief: 'notPregnant' },
  experience: {}, immune: { metabolism: true }, metabolism: {}, cooldown: {}, skills: [], talents: [], children: [], notify: {} } });
function world(...eggs) {
  setRoutineFetalEventsEnabled(false);
  const ctx = { chatId: 'early', chat: [{ is_user: false, name: 'N', mes: '旅途中。' }], characters: [], name1: 'U', name2: 'N', extensionSettings: {}, saveSettingsDebounced() {} };
  const settings = getSettings(ctx);
  const chat = getChatState(ctx, settings);
  chat.characters.凛 = person('凛', { pouch: true });
  chat.characters.凛.profile.hatchingEggs = eggs;
  return { chat, ctx, settings };
}
const P = (chat) => chat.characters.凛.profile;
const call = (chat, args, name = 'bsIncubateEgg') => applyToolCall(chat, { name, arguments: args });
const ok = (chat, args, name) => { const r = call(chat, args, name); assert.ok(r.applied, r.message); return r.message; };
const pass = (chat, days) => ok(chat, { minute: Math.round(days * DAY) }, 'bsPassedTime');

test('计划的五组试算：破膜时刻与结果', () => {
  assert.equal(getEggBreach(egg(0.5)), null);
  near(getEggMembrane(egg(0.5), 100 * DAY), 0.833, 0.001);
  for (const [I, A, site, at, canLive, gap] of [[0.1, 1, null, 0.888, null], [0.01, 1, null, 0.685, true, 0.115], [0.01, 0.8, null, 0.548, false, 0.252], [0.01, 0.8, 'pouch', 0.783, true, 0.017]]) {
    const e = egg(I, A, { site });
    const breach = getEggBreach(e);
    near(breach.days / 100, at);
    const result = resolveEgg(e, breach.minute);
    if (canLive === null) { assert.equal(result.egg, null); near(result.hatched[0].progress, at); continue; }
    const [state] = listRescueStates(result.egg, breach.minute);
    assert.equal(state.canLive, canLive);
    near(0.8 - result.egg.incubatedDays / 100, gap);
  }
});

test('与先前试算工具在整片网格上结论一致', () => {
  for (const site of ['environment', 'pouch']) for (let I = 0; I <= 1; I += 0.09) for (const A of [0.05, 0.4, 0.8, 1]) for (const H of [5, 30, 50, 90]) for (const Y of [0.1, 0.5, 0.78, 1]) {
    const e = egg(I, A, { site, members: [member(1, { health: H, reserve: Y })] });
    const expected = hatchOutcome({ I, A, H, Y }, site === 'pouch' ? 0.7 : 1);
    const breach = getEggBreach(e);
    let actual = 'normal';
    if (breach) {
      const result = resolveEgg(e, breach.minute);
      actual = !result.egg ? 'early' : listRescueStates(result.egg, breach.minute)[0].canLive ? 'saved' : 'failed';
    }
    assert.equal(actual, expected, JSON.stringify({ site, I, A, H, Y }));
  }
});

test('壳伤中途换袋孵：只改往后的损耗，已耗的膜不回补；来回交接不赚不赔', () => {
  const e = egg(0.1);
  const half = settleEgg(e, 50 * DAY, null);
  near(half.membrane, 1 - 0.5 * 1.12667, 0.001);
  const moved = { ...half, care: { site: 'pouch', holder: null, heat: null } };
  assert.equal(getEggBreach(moved), null);
  let hopping = e;
  for (let day = 5; day < 85; day += 5) hopping = settleEgg(hopping, day * DAY, null);
  near(getEggBreach(hopping).days, getEggBreach(e).days, 1e-6);
  assert.equal(getEggBreach(hopping).minute, getEggBreach(e).minute);
});

test('发育够了破膜就提前破壳：年龄从那一刻算，出生纪录写明；逐日读档与一次跳时相同', () => {
  const run = (step) => {
    let { chat } = world(egg(0.1));
    for (let day = 0; day < 95; day += step) { pass(chat, step); chat = reload(chat); }
    assert.equal(P(chat).hatchingEggs, undefined);
    return P(chat).children.map((child) => [Math.round(child.age * 525600), child.birth.hatchProgress, child.birth.hatchRescued]);
  };
  const jump = run(95);
  assert.equal(jump[0][0], 95 * DAY - getEggBreach(egg(0.1)).minute);
  assert.equal(jump[0][1], 0.888);
  assert.deepEqual(run(1), jump);
  const { chat } = world(egg(0.1));
  pass(chat, 1);
  assert.match(P(chat).notify.secondly, /内膜约 88 天后失守，届时可提前破壳，改袋孵可撑到足期/);
  P(chat).notify = {};
  pass(chat, 94);
  assert.match(P(chat).notify.secondly, /提前离壳（发育约88%）/);
  const { birth } = P(chat).children[0];
  assert.match(describeBirthRecord(birth), /提前破壳（发育约 88%，虚弱期 22 天）/);
  assert.match(describeBirthNote(birth), /提前破壳/);
});

test('发育不够：再久也不会自己死，保育约 12 天离壳，重复保育不刷新', () => {
  const { chat } = world(egg(0.01));
  pass(chat, 400);
  assert.equal(P(chat).children.length, 0);
  assert.equal(P(chat).lostEggs, undefined);
  assert.match(describeEggStatus(P(chat).hatchingEggs[0], chat.minutesPassed), /待决定，保育约 12 天可离壳/);
  assert.equal(getEggRemainingDays(P(chat).hatchingEggs[0], chat.minutesPassed), null);
  assert.match(ok(chat, { eggIds: ['e1'], rescue: true }), /保育中，约 12 天可离壳/);
  pass(chat, 6);
  assert.match(call(chat, { eggIds: ['e1'], rescue: true }).message, /额度不会重新计算/);
  assert.match(ok(chat, { eggIds: ['e1'], site: 'pouch' }), /保育中，约 4 天可离壳/);
  pass(chat, 3);
  assert.equal(P(chat).children.length, 0);
  pass(chat, 1);
  assert.equal(P(chat).children.length, 1);
  assert.equal(P(chat).children[0].birth.hatchRescued, true);
  assert.equal(P(chat).children[0].birth.hatchProgress, 0.8);
});

test('保育也不够的事先讲明，用完额度才记没能孵化，不进子女', () => {
  const { chat } = world(egg(0.01, 0.8));
  pass(chat, 60);
  assert.match(ok(chat, { eggIds: ['e1'], rescue: true }), /保育额度也不够/);
  pass(chat, 11.9);
  assert.equal(P(chat).hatchingEggs.length, 1);
  pass(chat, 0.2);
  assert.equal(P(chat).hatchingEggs, undefined);
  assert.equal(P(chat).children.length, 0);
  assert.equal(P(chat).lostEggs.length, 1);
  assert.equal(P(chat).lostEggs[0].reason, 'exhausted');
  near(P(chat).lostEggs[0].progress, 0.668, 0.001);
});

test('同壳各自判定，memberIds 可分开保育与放弃', () => {
  const { chat } = world(egg(0.03, 1, { members: [member(1, { health: 5 }), member(2, { health: 5 }), member(3)] }));
  // 健康 50 的那胎要 80%，健康 5 的要 89%；破膜在约 72%
  pass(chat, 80);
  assert.equal(P(chat).hatchingEggs[0].members.length, 3);
  ok(chat, { eggIds: ['e1'], rescue: true, memberIds: [3] });
  ok(chat, { eggIds: ['e1'], decline: true, memberIds: [1] });
  assert.deepEqual(P(chat).hatchingEggs[0].members.map((item) => item.embryoId), [2, 3]);
  pass(chat, 15);
  assert.deepEqual(P(chat).children.map((child) => child.birthEmbryoId ?? 3).length, 1);
  assert.deepEqual(P(chat).hatchingEggs[0].members.map((item) => item.embryoId), [2]);
  ok(chat, { eggIds: ['e1'], decline: true });
  assert.equal(P(chat).hatchingEggs, undefined);
  assert.deepEqual(P(chat).lostEggs.map((item) => [item.embryoId, item.reason]), [[1, 'declined'], [2, 'declined']]);
});

test('破膜时强的先离壳，弱的留着待决定', () => {
  const { chat } = world(egg(0.08, 1, { members: [member(1), member(2, { health: 0, reserve: 0 })] }));
  pass(chat, 100);
  assert.equal(P(chat).children.length, 1);
  assert.deepEqual(P(chat).hatchingEggs[0].members.map((item) => item.embryoId), [2]);
});

test('不成立的保育与放弃整批不改', () => {
  const { chat } = world(egg(0.01), egg(1, 1, { id: 'e2' }));
  pass(chat, 70);
  const before = reload(P(chat).hatchingEggs);
  for (const [args, reason] of [
    [{ eggIds: ['e1', 'e2'], rescue: true }, /还没破/], [{ eggIds: ['e1'], decline: true, rescue: true }, /不能同时/],
    [{ eggIds: ['e1'], decline: true, site: 'pouch' }, /不能同时/], [{ eggIds: ['e1'], rescue: true, memberIds: [9] }, /编号 9/],
    [{ eggIds: ['e1'], site: 'pouch', memberIds: [1] }, /memberIds/], [{ eggIds: ['e1'] }, /至少给一项/],
  ]) {
    const result = call(chat, args);
    assert.equal(result.applied, false);
    assert.match(result.message, reason);
    assert.deepEqual(P(chat).hatchingEggs, before);
  }
});

test('旧存档的蛋没有内膜记录，壳再差也照原定日子孵化', () => {
  const old = egg(0, 1);
  delete old.membrane;
  assert.equal(getEggBreach(old), null);
  assert.equal(describeEggOutlook(old, 0), '');
  const { chat } = world(old);
  pass(chat, 100);
  assert.equal(P(chat).children[0].birth?.hatchProgress, undefined);
});

test('提示词：追踪模型看得到预估、编号与预后，主线只知道有蛋等人保育', () => {
  const { chat, ctx, settings } = world(egg(0.01), egg(0.1, 1, { id: 'e2' }));
  pass(chat, 70);
  P(chat).lostEggs = [{ eggId: 'x' }];
  const [broken, risky] = buildTrackerPayload(ctx, settings).existing_state.凛.profile.hatchingEggList;
  assert.equal(broken.rescue[0].memberId, 1);
  assert.equal(broken.rescue[0].canLive, true);
  assert.equal(broken.daysLeft, undefined);
  assert.match(risky.risk, /失守/);
  const main = buildMainFlowPrompt(ctx, settings);
  assert.match(main, /1枚内膜已破，幼体还不能离壳，等人保育/);
  assert.doesNotMatch(main, /lostEggs|memberId/);
  assert.doesNotMatch(JSON.stringify(buildTrackerPayload(ctx, settings).existing_state), /lostEggs/);
});

test('产下后受伤：扣壳完整度，扣完才伤内膜；之后的预估与袋孵建议跟着变', () => {
  const { chat } = world(egg(1));
  pass(chat, 10);
  assert.match(ok(chat, { eggIds: ['e1'], damage: 'slight' }), /轻微裂痕，环境孵，约剩 90 天/);
  assert.equal(P(chat).hatchingEggs[0].shellIntegrity, 0.9);
  pass(chat, 1);
  ok(chat, { eggIds: ['e1'], damage: 'severe' });
  near(P(chat).hatchingEggs[0].shellIntegrity, 0.4);
  P(chat).notify = {};
  pass(chat, 1);
  assert.match(ok(chat, { eggIds: ['e1'], damage: 'severe' }), /壳碎了一大片，环境孵，内膜约 \d+ 天后失守/);
  near(P(chat).hatchingEggs[0].shellIntegrity, 0);
  assert.ok(P(chat).hatchingEggs[0].membrane < 0.9 && P(chat).hatchingEggs[0].membrane > 0.85);
  assert.match(P(chat).notify.secondly, /壳伤较重，内膜约/);
  assert.ok(chat.characters.凛.profile.base.narrativeEvents.some((text) => /壳伤较重/.test(text)));
});

test('同一天同一件事不重复扣，更重的只补差额，隔天另算', () => {
  const { chat } = world(egg(1));
  pass(chat, 1);
  ok(chat, { eggIds: ['e1'], damage: 'significant' });
  assert.match(call(chat, { eggIds: ['e1'], damage: 'significant' }).message, /不重复扣/);
  assert.equal(call(chat, { eggIds: ['e1'], damage: 'slight' }).applied, false);
  ok(chat, { eggIds: ['e1'], damage: 'severe' });
  assert.equal(P(chat).hatchingEggs[0].shellIntegrity, 0.5);
  pass(chat, 1);
  ok(chat, { eggIds: ['e1'], damage: 'slight' });
  near(P(chat).hatchingEggs[0].shellIntegrity, 0.4);
});

test('当场破膜：够大的立刻离壳，不够的停着等决定，不会直接判死', () => {
  const late = world(egg(1)).chat;
  pass(late, 85);
  assert.match(ok(late, { eggIds: ['e1'], damage: 'broken' }), /提前离壳/);
  assert.equal(P(late).hatchingEggs, undefined);
  assert.equal(P(late).children.length, 1);
  assert.equal(P(late).children[0].age, 0);
  assert.equal(P(late).children[0].birth.hatchProgress, 0.85);
  const early = world(egg(1)).chat;
  pass(early, 30);
  assert.match(ok(early, { eggIds: ['e1'], damage: 'broken' }), /内膜已破，待决定，保育额度也不够/);
  assert.equal(P(early).lostEggs, undefined);
  assert.match(call(early, { eggIds: ['e1'], damage: 'slight' }).message, /已经破了/);
  ok(early, { eggIds: ['e1'], decline: true });
  assert.equal(P(early).lostEggs[0].progress, 0.3);
});

test('受伤可以同时换孵法；旧存档的蛋真的受伤才开始算内膜；整批检查过才动', () => {
  const old = egg(1, 1, { id: 'old' });
  delete old.membrane;
  const { chat } = world(egg(1), old);
  pass(chat, 5);
  assert.match(ok(chat, { eggIds: ['e1'], damage: 'severe', site: 'pouch' }), /凛袋孵/);
  assert.equal(P(chat).hatchingEggs[0].shellIntegrity, 0.5);
  assert.equal(P(chat).hatchingEggs[1].membrane, undefined);
  ok(chat, { eggIds: ['old'], damage: 'slight' });
  assert.equal(P(chat).hatchingEggs[1].membrane, 1);
  const before = reload(P(chat).hatchingEggs);
  for (const args of [{ eggIds: ['e1', 'x'], damage: 'broken' }, { eggIds: ['e1'], damage: 'huge' }, { eggIds: ['e1'], damage: 'broken', rescue: true }]) {
    assert.equal(call(chat, args).applied, false);
    assert.deepEqual(P(chat).hatchingEggs, before);
  }
});
