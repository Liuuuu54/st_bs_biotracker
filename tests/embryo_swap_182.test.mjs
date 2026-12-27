// 1.8.2 修格斯（卵生 → 不定型）与伊斯族（不定型 → 卵生）交换胚型：已受孕的照旧怀完，下一胎才用新表。
// 族表与核心分开合入，新值一律读现行族表，合入前后都要过。
import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { getBuiltinRacePhysiologyProfile, getEmbryoTypeByRace, setRacePhysiologyOverrides } from '../scripts/race_config.js';
import { EGG_HATCH_DAYS, getRaceHatchDays, startEggTiming } from '../scripts/egg_incubation.js';
import { calculatePregnancyPhysiology } from '../scripts/maternal_body.js';
import { getChatState, getSettings, recordChatStateSnapshot, restoreChatStateFromSnapshot } from '../scripts/state.js';
import { migrateCharacters } from '../scripts/state_migration.js';
import { setRoutineFetalEventsEnabled } from '../scripts/tools.js';
import { DAY, carrier, chatWith, egg, eggOf, fetus, member, near, ok, pass, person, profile, reload } from './helpers_182.mjs';

afterEach(() => { setRacePhysiologyOverrides({}); setRoutineFetalEventsEnabled(true); });
const SHOGGOTH = '修格斯', YITH = '伊斯族';
const tableSpeed = (race) => getBuiltinRacePhysiologyProfile(race).gestationSpeciesSpeed;
const half = (a, b) => ({ race: `${a}x${b}`, bloodline: { [a]: 0.5, [b]: 0.5 } });
const mean = (a, b) => 2 / (1 / a + 1 / b);
const speedOf = (item) => calculatePregnancyPhysiology({ race: '人类' }, item.profile.pregnant.fetuses, { breedTolerance: 1, birthDifficulty: 1 }).gestationSpeciesSpeed;

function load(chat, schemaVersion = 27) {
  const ctx = { chatId: 'swap', chat: [{ is_user: false, name: 'N', mes: '旅途中。' }], characters: [], name1: 'U', name2: 'N', extensionSettings: {}, saveSettingsDebounced() {} };
  const settings = getSettings(ctx);
  settings.chatStates.swap = Object.assign(chat, { schemaVersion });
  return getChatState(ctx, settings);
}
/** 怀着一胎、孕速照旧值的人；motherSpeed 是她自己的旧孕速 */
function pregnant(name, unborn, oldSpeed, base = {}, motherSpeed = 1) {
  const item = carrier(name, 100, [fetus(1, { fatherRace: unborn.race, ...unborn })], base);
  item.profile.bio.gestationSpeciesSpeed = oldSpeed;
  item.runtime = { originalPregnancyBio: { gestationSpeciesSpeed: motherSpeed, birthDifficulty: 1, breedTolerance: 1 } };
  return item;
}
/** 四种旧胎：[名字, 胎儿, 旧孕速, 旧胚型] */
const CASES = [
  ['纯修', { race: SHOGGOTH }, 2, '卵生'],
  ['纯伊', { race: YITH, gender: '无' }, 0.6, '不定型'],
  ['混修', half('人类', SHOGGOTH), mean(1, 2), '胎生'],
  ['混伊', half('人类', YITH), mean(1, 0.6), '不定型'],
];
const oldChat = () => chatWith(CASES.map(([name, unborn, speed, embryoType]) => pregnant(name, { ...unborn, embryoType }, speed)));

test('族表：两族要嘛都还没换，要嘛都换成定案数值；孵期伊斯族 101、旧修格斯蛋仍是 45', () => {
  const pair = [SHOGGOTH, YITH].map((race) => [getEmbryoTypeByRace(race), tableSpeed(race)]);
  assert.deepEqual(pair, pair[0][0] === '卵生' ? [['卵生', 2], ['不定型', 0.6]] : [['不定型', 1], ['卵生', 1.2]]);
  assert.equal(EGG_HATCH_DAYS[SHOGGOTH], undefined);
  assert.equal(getRaceHatchDays(SHOGGOTH), 45);
  assert.equal(EGG_HATCH_DAYS[YITH], 101);
});

test('v27 在怀的纯种与混血：胚型不变，孕龄照旧速推进；停用身体与快照一致', () => {
  setRoutineFetalEventsEnabled(false);
  const old = oldChat();
  old.schemaVersion = 27;
  recordChatStateSnapshot({ chatId: 'swap', chat: [{ name: 'N', is_user: false, mes: '旅途中。' }] }, old, { messageCount: 1, reason: '升级前' });
  old.dormant = { characters: reload(old.characters), sires: {} };
  const chat = load(old);
  const back = reload(chat);
  restoreChatStateFromSnapshot(back, back.snapshots[0]);
  for (const source of [chat.characters, chat.dormant.characters, back.characters]) {
    for (const [name, , speed, embryoType] of CASES) {
      const [unborn] = source[name].profile.pregnant.fetuses;
      assert.equal(unborn.embryoType, embryoType, name);
      near(unborn.legacyEggSpeed, speed, 1e-9, name);
      near(speedOf(source[name]), speed, 1e-9, name);
      assert.equal(source[name].profile.pregnant.effectivePregnantDays, 100);
    }
  }
  pass(chat, 10 * DAY);
  for (const [name, , speed] of CASES) near(profile(chat, name).pregnant.effectivePregnantDays, 100 + 10 * speed, 1e-6, name);
});

test('缺胚型的旧胎照旧族表补；平手看旧孕期，再看母系；百科改过的照百科', () => {
  const make = (unborn, base) => ({ A: pregnant('A', { ...unborn, embryoType: undefined }, 1, base) });
  const typeAfter = (unborn, base) => { const list = make(unborn, base); migrateCharacters(list, 27); return list.A.profile.pregnant.fetuses[0].embryoType; };
  assert.equal(typeAfter({ race: SHOGGOTH }), '卵生');
  assert.equal(typeAfter({ race: YITH }), '不定型');
  assert.equal(typeAfter(half('人类', YITH)), '不定型', '旧值 0.6 比人类慢');
  assert.equal(typeAfter(half(SHOGGOTH, '人类')), '胎生', '旧值 2 比人类快');
  assert.equal(typeAfter({ race: `人类x${SHOGGOTH}`, bloodline: { 人类: 0.25, [SHOGGOTH]: 0.75 } }), '卵生');
  setRacePhysiologyOverrides({ [SHOGGOTH]: { embryoType: '卵胎生', gestationSpeciesSpeed: 3 } });
  const list = make({ race: SHOGGOTH });
  migrateCharacters(list, 27);
  const [unborn] = list.A.profile.pregnant.fetuses;
  assert.equal(unborn.embryoType, '卵胎生');
  assert.equal(unborn.legacyEggSpeed, undefined);
});

test('v26 旧档连跳两版：修格斯照 1.8.0 以前的 1，伊斯族混血不会被算成新值', () => {
  const chat = load(chatWith([
    pregnant('修', { race: SHOGGOTH, embryoType: '卵生' }, 1, { race: SHOGGOTH }, 1),
    pregnant('龟伊', { ...half('龟族', YITH), embryoType: '不定型' }, mean(0.625, 0.6)),
    pregnant('修伊', { ...half(SHOGGOTH, YITH), embryoType: '不定型' }, mean(1, 0.6)),
    pregnant('伊', { race: YITH, embryoType: '不定型' }, 0.6, { race: YITH }, 0.6),
  ]), 26);
  near(speedOf(chat.characters.修), 1);
  near(speedOf(chat.characters.龟伊), mean(0.625, 0.6));
  near(speedOf(chat.characters.修伊), mean(1, 0.6));
  near(speedOf(chat.characters.伊), 0.6);
  near(chat.characters.修.runtime.originalPregnancyBio.gestationSpeciesSpeed, tableSpeed(SHOGGOTH));
  near(chat.characters.伊.runtime.originalPregnancyBio.gestationSpeciesSpeed, tableSpeed(YITH));
});

test('母体孕速等于旧值才换新值，手动改过的不动；再迁移一次不变', () => {
  const idle = (race, speed) => { const item = person('x', { race }); item.profile.bio.gestationSpeciesSpeed = speed; return item; };
  const list = { 修: idle(SHOGGOTH, 2), 伊: idle(YITH, 0.6), 手动: idle(SHOGGOTH, 1.7), 怀: pregnant('怀', { race: YITH, embryoType: '不定型' }, 0.6, { race: YITH }, 0.6) };
  migrateCharacters(list, 27);
  near(list.修.profile.bio.gestationSpeciesSpeed, tableSpeed(SHOGGOTH));
  near(list.伊.profile.bio.gestationSpeciesSpeed, tableSpeed(YITH));
  near(list.手动.profile.bio.gestationSpeciesSpeed, 1.7);
  near(list.怀.profile.bio.gestationSpeciesSpeed, 0.6);
  near(list.怀.runtime.originalPregnancyBio.gestationSpeciesSpeed, tableSpeed(YITH));
  const once = JSON.stringify(list);
  migrateCharacters(list, 27);
  assert.equal(JSON.stringify(list), once);
  const chat = load(oldChat());
  assert.deepEqual(reload(load(reload(chat), chat.schemaVersion).characters), reload(chat.characters));
});

test('沉睡未着床的胚胎醒来仍照旧胚型与旧孕速', (t) => {
  t.mock.method(Math, 'random', () => 0.5); // 约 5% 的自然着床失败不在这里验
  setRoutineFetalEventsEnabled(false);
  const mother = person('凛', { race: SHOGGOTH, stage: '黄体期', dormantEmbryos: [{ mode: 'implant', reason: 'implant', conceivedMinute: 0, wakeMinute: 2 * DAY, fetus: fetus(1, { race: SHOGGOTH, fatherRace: SHOGGOTH, embryoType: '卵生' }) }] });
  mother.profile.bio.gestationSpeciesSpeed = 2;
  const chat = load(chatWith([mother]));
  near(profile(chat, '凛').bio.gestationSpeciesSpeed, tableSpeed(SHOGGOTH));
  pass(chat, 3 * DAY);
  const [unborn] = profile(chat, '凛').pregnant.fetuses;
  assert.deepEqual([unborn.embryoType, unborn.legacyEggSpeed], ['卵生', 2]);
  const before = profile(chat, '凛').pregnant.effectivePregnantDays;
  pass(chat, 10 * DAY);
  near(profile(chat, '凛').pregnant.effectivePregnantDays - before, 20);
});

test('升级后新受孕的用现行族表；待孵的旧修格斯蛋照原天数破壳', () => {
  setRoutineFetalEventsEnabled(false);
  const mother = person('凛', { race: SHOGGOTH }, { hatchingEggs: [egg('a', { hatchDays: 45, incubatedDays: 10, members: [member(1, { race: SHOGGOTH })] })] });
  mother.profile.bio.gestationSpeciesSpeed = 2;
  const yith = person('澄', { race: YITH });
  yith.profile.bio.gestationSpeciesSpeed = 0.6;
  const chat = load(chatWith([mother, yith]));
  for (const [name, race] of [['凛', SHOGGOTH], ['澄', YITH]]) {
    ok(chat, 'bsDebugInjectPregnancy', { female: name, mode: 'normal', father: '某', race, fetusCount: 1, equivalentDays: 60 });
    const [unborn] = profile(chat, name).pregnant.fetuses;
    assert.equal(unborn.race, race);
    assert.equal(unborn.embryoType, getEmbryoTypeByRace(race));
    assert.equal(unborn.legacyEggSpeed, undefined);
    near(speedOf(chat.characters[name]), tableSpeed(race));
  }
  assert.equal(eggOf(chat, 'a').hatchDays, 45);
  pass(chat, 34 * DAY);
  assert.ok(eggOf(chat, 'a'));
  pass(chat, DAY);
  assert.equal(eggOf(chat, 'a'), undefined);
  assert.equal(profile(chat, '凛').children.length, 1);
});

/** 剖宫取出整蛋，回传待孵蛋 */
function layEarly(chat, name) {
  ok(chat, 'bsChildbirth', { female: name, mode: 'surgical' });
  const { hatchingEggs = [] } = profile(chat, name);
  assert.ok(hatchingEggs.length, `${name}应该产下整蛋`);
  return hatchingEggs;
}
const deficit = (item) => 259 - item.members[0].ownDays;

test('旧胎早产成蛋：补孵天数照冻结的旧孕速，新胎照族表，足月不补；读档后不变，照天数破壳', () => {
  setRoutineFetalEventsEnabled(false);
  const at = (name, unborn, oldSpeed, days) => {
    const item = pregnant(name, { embryoType: '卵生', ...unborn }, oldSpeed);
    Object.assign(item.profile.pregnant, { pregnantDays: days, effectivePregnantDays: days });
    item.profile.base.stage = '孕晚期';
    return item;
  };
  const chat = load(chatWith([
    at('旧修', { race: SHOGGOTH }, 2, 220),
    at('足月', { race: SHOGGOTH }, 2, 270),
  ]));
  const old = load(chatWith([at('旧龟', { race: '龟族' }, 0.625, 220)]), 26);
  // 升级之后才怀上的，没有冻结值
  chat.characters.新龟 = at('新龟', { race: '龟族' }, 1.25, 220);
  for (const [source, name, speed, hatch] of [[chat, '旧修', 2, 45], [old, '旧龟', 0.625, 101], [chat, '新龟', 1.25, 101]]) {
    const [item] = layEarly(source, name);
    assert.ok(deficit(item) > 30, name);
    assert.equal(item.pretermDays, Math.round(deficit(item) / speed), name);
    assert.equal(item.hatchDays, hatch + item.pretermDays, name);
    assert.equal(item.members[0].legacyEggSpeed, name === '新龟' ? undefined : speed, name);
  }
  const [term] = layEarly(chat, '足月');
  assert.deepEqual([term.pretermDays, term.hatchDays], [undefined, 45]);

  const again = load(reload(chat), chat.schemaVersion);
  assert.deepEqual(reload(profile(again, '旧修').hatchingEggs), reload(profile(chat, '旧修').hatchingEggs));
  const { hatchDays } = profile(again, '旧修').hatchingEggs[0];
  pass(again, (hatchDays - 1) * DAY);
  assert.equal(profile(again, '旧修').children.length, 0);
  pass(again, DAY);
  assert.equal(profile(again, '旧修').children.length, 1);
  assert.doesNotMatch(JSON.stringify(profile(again, '旧修').children), /legacyEggSpeed/);
});

test('同壳多胎各照各的孕速补；已经定案的蛋不重算', () => {
  const twins = (first, second) => startEggTiming({ id: 'x', members: [member(1, { ownDays: 219, ...first }), member(2, { ownDays: 239, ...second })] }, 0).hatchDays;
  assert.equal(twins({ legacyEggSpeed: 2 }, { legacyEggSpeed: 0.5 }), 101 + 40, '40 ÷ 2 与 20 ÷ 0.5，取久的');
  assert.equal(twins({ legacyEggSpeed: 2 }, {}), 101 + 20);
  const laid = egg('a', { hatchDays: 65, pretermDays: 20, incubatedDays: 5, members: [member(1, { race: SHOGGOTH, ownDays: 219 })] });
  const chat = load(chatWith([person('凛', {}, { hatchingEggs: [laid] })]));
  assert.deepEqual([eggOf(chat, 'a').hatchDays, eggOf(chat, 'a').pretermDays], [65, 20]);
});
