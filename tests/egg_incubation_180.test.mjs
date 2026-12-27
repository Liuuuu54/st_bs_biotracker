import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { METOVIVIPAROUS_RACES, OVIPAROUS_RACES } from '../scripts/race_config.js';
import { EGG_HATCH_DAYS, getEggHatchDays, getEggHatchMinute, getEggIncubatedDays, getEggRemainingDays, getRaceHatchDays } from '../scripts/egg_incubation.js';
import { createEmptyChatState, recordChatStateSnapshot, restoreChatStateFromSnapshot } from '../scripts/state.js';
import { migrateCharacters } from '../scripts/state_migration.js';
import { createSeededRandom, getOrganOfFetus, reconcileNourishment } from '../scripts/nourishment.js';
import { applyToolCall, setRoutineFetalEventsEnabled } from '../scripts/tools.js';

const random = Math.random;
afterEach(() => { Math.random = random; setRoutineFetalEventsEnabled(true); });
const P = (chat) => chat.characters.A.profile;
const reload = (chat) => JSON.parse(JSON.stringify(chat));

function call(chat, name, args) {
  const result = applyToolCall(chat, { name, arguments: args });
  assert.ok(result.applied, result.message);
}
const pass = (chat, minute) => call(chat, 'bsPassedTime', { minute });

/** 人类母体怀着两颗足月龟族蛋，第一颗已到产道口 */
function turtleMother() {
  Math.random = createSeededRandom('turtle');
  setRoutineFetalEventsEnabled(false);
  const chat = createEmptyChatState();
  chat.characters.A = { name: 'A', initialized: true, profile: {
    base: { race: '人类', stage: '第二产程', days: 0, age: 24, isHere: true, vitality: 100, vitalityLevel: 4,
      psyStress: 0, psyStressLevel: 4, uterinePressure: 0, eggs: 0, sperms: [] },
    pregnant: { pregnantDays: 280, effectivePregnantDays: 280, fetusesCount: 2, prenatalCare: 'normal', pregnancyKey: 'turtle',
      laborPhase: '胎体娩出', laborBirthNumber: 1, presentingEmbryoId: 1, effectiveLaborHours: 20,
      fetuses: [1, 2].map((embryoId) => ({ embryoId, embryoType: '卵生', weight: 1, health: 50, amnionDurability: 100, conceivedAtDays: 0,
        race: '龟族', fathers: '父', fatherRace: '龟族', gender: '女', sexFixed: true, tags: [], fusionCheckedWith: [], tendencyAngle: 0, descentStage: embryoId === 1 ? 2 : -1 })) },
    bio: { gestationSpeciesSpeed: 1, breedTolerance: 1, birthDifficulty: 1 },
    belief: { pregnancyBelief: 'convinced' },
    experience: {}, immune: { metabolism: true }, metabolism: {}, cooldown: {}, skills: [], talents: [], children: [], notify: {},
  } };
  reconcileNourishment(P(chat));
  for (const fetus of P(chat).pregnant.fetuses) Object.assign(getOrganOfFetus(P(chat).pregnant, fetus), { reserve: 0.9, integrity: 0.9 });
  return chat;
}

/** 第一颗自然产下，隔 gap 分钟再手术取出第二颗 */
function twoTurtleEggs(gap = 180) {
  const chat = turtleMother();
  pass(chat, 30);
  assert.equal(P(chat).hatchingEggs?.length, 1);
  pass(chat, gap);
  if (P(chat).hatchingEggs.length < 2) call(chat, 'bsChildbirth', { female: 'A', mode: 'surgical' });
  assert.equal(P(chat).hatchingEggs.length, 2);
  return reload(chat);
}

function advanceTo(chat, target, steps) {
  let next = chat;
  for (let i = 0; next.minutesPassed < target; i += 1) {
    pass(next, Math.min(steps[i % steps.length], target - next.minutesPassed));
    next = reload(next);
  }
  return next;
}

const summary = (chat) => P(chat).children.map((child) => [child.birthEmbryoId, child.race, child.gender, Math.round(child.age * 525600)]);

test('孵化天数表：卵生、胎转卵生各族都有独立数值，混血看主血脉，同壳看最慢的', () => {
  // 修格斯 1.8.2 改为不定型，表上不再列
  const races = [...OVIPAROUS_RACES, ...METOVIVIPAROUS_RACES].filter((race) => race !== '修格斯');
  // 1.8.2 新增与改名的族，族表合入前后都查得到
  const v182 = ['树妖', '蝗魔', '不死民', '鳄族', '鲎族', '虾蟹族', '蚊魔', '甲壳族', '蚊族', '聂法雷姆', '獬豸', '阿米特', '伊斯族'];
  assert.deepEqual(Object.keys(EGG_HATCH_DAYS).filter((race) => !races.includes(race) && !v182.includes(race)), []);
  for (const race of races) {
    assert.ok(EGG_HATCH_DAYS[race] > 0, race);
    assert.equal(getRaceHatchDays(race), EGG_HATCH_DAYS[race], race);
  }
  assert.equal(getRaceHatchDays('人类'), 56);
  assert.equal(getRaceHatchDays('人类x龟族', { 人类: 0.25, 龟族: 0.75 }), 101);
  assert.equal(getEggHatchDays({ members: [{ race: '鸟族' }, { race: '龟族' }] }), 101);
});

test('龟族两颗蛋：不同时刻产下，各自满 101 天才破壳', () => {
  const chat = twoTurtleEggs();
  const [first, second] = P(chat).hatchingEggs;
  assert.notEqual(first.id, second.id);
  assert.deepEqual([first.hatchDays, second.hatchDays], [101, 101]);
  assert.ok(second.laidAtMinute > first.laidAtMinute);
  assert.equal(getEggHatchMinute(first), first.laidAtMinute + 101 * 1440);
  assert.equal(getEggRemainingDays(first, first.laidAtMinute + 1440), 100);
  assert.equal(getEggIncubatedDays(first, first.laidAtMinute + 720), 0.5);

  let now = advanceTo(chat, getEggHatchMinute(first) - 1, [999999]);
  assert.equal(P(now).children.length, 0);
  assert.deepEqual(P(now).hatchingEggs, [first, second], '时间推进不改写未到期的蛋');
  pass(now, 1);
  assert.deepEqual(P(now).children.map((c) => [c.birthEmbryoId, c.age]), [[first.members[0].embryoId, 0]]);
  assert.deepEqual(P(now).hatchingEggs, [second]);
  now = advanceTo(now, getEggHatchMinute(second), [999999]);
  assert.equal(P(now).hatchingEggs, undefined);
  assert.equal(P(now).children.length, 2);
  assert.equal(P(now).children[1].age, 0);
});

test('逐日、一次跳时与不规则步伐：破壳时刻与年龄一致', () => {
  const base = twoTurtleEggs();
  const target = Math.max(...P(base).hatchingEggs.map(getEggHatchMinute)) + 10 * 1440;
  const expected = summary(advanceTo(reload(base), target, [999999]));
  assert.equal(expected.length, 2);
  assert.notEqual(expected[0][3], expected[1][3]);
  assert.deepEqual(summary(advanceTo(reload(base), target, [1440])), expected);
  assert.deepEqual(summary(advanceTo(reload(base), target, [7, 4321, 613, 20011])), expected);
});

test('产程中一次推进跨过娩出点：产下时刻记在娩出那一刻，不是推进终点', () => {
  const short = turtleMother();
  pass(short, 30);
  const long = turtleMother();
  pass(long, 600);
  const at = P(short).hatchingEggs[0].laidAtMinute;
  assert.ok(at < 30);
  assert.equal(P(long).hatchingEggs[0].laidAtMinute, at);
});

test('母体恢复长短、手动换阶段都不影响蛋；母体被冻结时照样到期', () => {
  const chat = twoTurtleEggs();
  const eggs = structuredClone(P(chat).hatchingEggs);
  P(chat).base.stage = '产后恢复';
  P(chat).bio.recoveryDays = 3;
  pass(chat, 10 * 1440);
  assert.notEqual(P(chat).base.stage, '产后恢复');
  assert.deepEqual(P(chat).hatchingEggs, eggs);
  call(chat, 'bsSetMenstrualPhases', { female: 'A', stage: '黄体期' });
  assert.deepEqual(P(chat).hatchingEggs, eggs);
  chat.characters.B = { ...structuredClone(chat.characters.A), name: 'B' };
  delete chat.characters.B.profile.hatchingEggs;
  P(chat).base.wombReturnHost = 'B';
  P(chat).base.spermPool ??= {};
  pass(chat, 100 * 1440);
  assert.equal(P(chat).children.length, 2);
  assert.equal(P(chat).hatchingEggs, undefined);
});

test('快照回滚后重新孵化，不重复也不遗失', () => {
  const chat = twoTurtleEggs();
  const ctx = { chat: [] };
  recordChatStateSnapshot(ctx, chat, { messageCount: 0 });
  pass(chat, 110 * 1440);
  assert.equal(P(chat).children.length, 2);
  restoreChatStateFromSnapshot(chat, reload(chat.snapshots[0]));
  assert.equal(P(chat).children.length, 0);
  assert.equal(P(chat).hatchingEggs.length, 2);
  pass(chat, 110 * 1440);
  assert.equal(P(chat).children.length, 2);
});

test('v26 旧蛋换算：沿用剩余恢复时间与原性别，只换算一次', () => {
  const old = ({ stage, days, recoveryDays, race = '龟族' }) => {
    const chat = twoTurtleEggs();
    for (const egg of P(chat).hatchingEggs) {
      for (const key of ['id', 'laidAtMinute', 'settledAtMinute', 'incubatedDays', 'hatchDays']) delete egg[key];
      egg.members[0].race = race;
    }
    Object.assign(P(chat).base, { stage, days });
    P(chat).bio.recoveryDays = recoveryDays;
    const migrate = () => migrateCharacters(chat.characters, 26, { minutesPassed: chat.minutesPassed });
    migrate();
    const once = structuredClone(P(chat).hatchingEggs);
    migrate();
    assert.deepEqual(P(chat).hatchingEggs, once);
    assert.equal(new Set(once.map((egg) => egg.id)).size, 2);
    return chat;
  };
  const left = (chat) => P(chat).hatchingEggs.map((egg) => Math.round(getEggRemainingDays(egg, chat.minutesPassed) * 1000) / 1000);

  const mid = old({ stage: '产后恢复', days: 36, recoveryDays: 56 });
  assert.deepEqual(left(mid), [20, 20]);
  pass(mid, 20 * 1440);
  assert.deepEqual(P(mid).children.map((c) => c.gender), ['女', '女']);

  assert.deepEqual(left(old({ stage: '产后恢复', days: 6, recoveryDays: 56, race: '鸟族' })), [50, 50], '剩余时间可长过该族天数');
  const overdue = old({ stage: '月经期', days: 1, recoveryDays: 56 });
  assert.deepEqual(left(overdue), [0, 0]);
  pass(overdue, 1);
  pass(overdue, 1);
  assert.equal(P(overdue).children.length, 2);
  for (const state of [{ stage: '产后恢复', days: 6 }, { stage: '第三产程', days: 0, recoveryDays: 56 }]) {
    const unknown = old(state);
    assert.deepEqual(left(unknown), [101, 101]);
    assert.ok(P(unknown).hatchingEggs.every((egg) => egg.timingEstimated));
  }
});
