import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { setCalendarProvider } from '../scripts/calendar.js';
import { countPouchedEggs, getEggBreach, getEggIncubatedDays, getEggMembrane, repairEgg, settleEgg } from '../scripts/egg_incubation.js';
import { getChatState, getSettings, recordChatStateSnapshot, restoreChatStateFromSnapshot } from '../scripts/state.js';
import { buildMainFlowPrompt, buildTrackerPayload } from '../scripts/tracker.js';
import { createNest, getEggLocation, getEnvHeatInfo, removeNest, removePersonFromEggs, renameNest, renamePersonInEggs, setEggAwareness, setNestDevice, setRoutineFetalEventsEnabled, withThermalSettlement } from '../scripts/tools.js';
import { DAY, calendar, call, chatWith, egg, eggOf, member, near, ok, pass, person, profile, reload, runSteps } from './helpers_182.mjs';

afterEach(() => { setCalendarProvider(null); setRoutineFetalEventsEnabled(true); });
const always = (heat) => setCalendarProvider(() => calendar([[1, heat]]));
/** 凛、鹃两位蛋主，澄、甲有袋；岳只是精方 */
function world(own = {}, extra = {}) {
  setRoutineFetalEventsEnabled(false);
  const chat = chatWith([person('凛'), person('鹃'), person('澄', { pouch: true }), person('甲', { pouch: true })], extra);
  chat.sires.岳 = { name: '岳', race: '人类', isHere: true };
  for (const [name, eggs] of Object.entries(own)) profile(chat, name).hatchingEggs = eggs;
  call(chat, 'bsUpdateCharacterStatus', { female: '无此人', options: {} }); // 先让引擎补齐角色的内部栏位
  return chat;
}
const incubate = (chat, args) => ok(chat, 'bsIncubateEgg', args);
const transfer = (chat, args) => ok(chat, 'bsTransferEgg', args);
const refuse = (chat, name, args, reason) => { const before = reload(chat); const result = call(chat, name, args); assert.equal(result.applied, false, result.message); assert.match(result.message, reason); assert.deepEqual(reload(chat), before); };

test('冷季 23:00 岳替两位蛋主抱孵，设热推到 01:00：每枚冷热各 30、照护各 120 分钟，过午夜自动清掉', () => {
  for (const order of [['凛', '鹃'], ['鹃', '凛']]) for (const steps of [[120], [1], [37, 50, 33]]) {
    always('cool');
    const base = egg('x', { incubatedDays: 12, settledAtMinute: 23 * 60, sexRoll: 50 });
    const chat = runSteps(() => {
      const made = world({ 凛: [{ ...base, id: 'a', care: { site: 'brood', holder: '岳', heat: null } }], 鹃: [{ ...reload(base), id: 'b', care: { site: 'brood', holder: '岳', heat: null } }] }, { minutesPassed: 23 * 60 });
      ok(made, 'bsUpdateCharacterStatus', { male: '岳', options: { envHeat: 'hot' } });
      assert.equal(made.sires.岳.envHeatUntilMinute, DAY);
      return made;
    }, 25 * 60, steps, [], order);
    assert.equal(getEnvHeatInfo(chat, '岳').envHeat, null);
    assert.equal(chat.sires.岳.envHeat, undefined);
    for (const id of ['a', 'b']) {
      // 结清一次才写回照护时间
      const settled = settleEgg(eggOf(chat, id), chat.minutesPassed, calendar([[1, 'cool']]));
      near(settled.heat.hot, 30); near(settled.heat.cool, 30);
      assert.deepEqual(settled.incubation.caregivers, [{ name: '岳', broodMinutes: 120, pouchMinutes: 0 }]);
    }
  }
});

test('环境温度：非法与混用整笔拒绝，season 清掉，恰在午夜到期；有卵方档的只记那一份', () => {
  always('cool');
  const chat = world();
  const status = 'bsUpdateCharacterStatus';
  refuse(chat, status, { female: '凛', male: '岳', options: { envHeat: 'hot' } }, /只能给一个/);
  refuse(chat, status, { female: '凛', options: { envHeat: '热', vitality: -5 } }, /envHeat/);
  refuse(chat, status, { male: '岳', options: { envHeat: 'hot', vitality: -5 } }, /只能给 options\.envHeat/);
  refuse(chat, status, { male: '路人', options: { envHeat: 'hot' } }, /不在追踪名单/);
  ok(chat, status, { female: '凛', options: { envHeat: 'hot' } });
  assert.deepEqual(getEnvHeatInfo(chat, '凛'), { envHeat: 'hot', untilMinute: DAY, heat: 'hot', source: 'override' });
  assert.equal(getEnvHeatInfo(chat, '鹃').heat, 'cool', '别人照旧跟季节');
  pass(chat, DAY - 1);
  assert.equal(getEnvHeatInfo(chat, '凛').heat, 'hot');
  pass(chat, 1);
  assert.deepEqual(getEnvHeatInfo(chat, '凛'), { envHeat: null, untilMinute: null, heat: 'cool', source: 'season' });
  assert.equal(profile(chat, '凛').envHeat, undefined);
  ok(chat, status, { female: '凛', options: { envHeat: 'mild' } });
  ok(chat, status, { female: '凛', options: { envHeat: 'season' } });
  assert.equal(getEnvHeatInfo(chat, '凛').envHeat, null);
  chat.sires.凛 = { name: '凛' };
  ok(chat, status, { male: '凛', options: { envHeat: 'hot' } });
  assert.equal(profile(chat, '凛').envHeat, 'hot');
  assert.equal(chat.sires.凛.envHeat, undefined);
});

test('衣物保护：穿暖 0.25、衣着未知 0.5、全裸 0.75；换装从那一分钟起算，推法不同结果一样', () => {
  always('cool');
  const wear = (args) => (chat) => ok(chat, 'bsChangeOutfit', { female: '澄', ...args });
  const coat = { main: { name: '厚袍', note: '', fitProfile: { masking: 'high', capacity: 'loose', warmth: 'warm', access: 'hard' } } };
  const start = 10 * DAY;
  const run = (events, steps = [1e9]) => {
    const chat = runSteps(() => world({ 凛: [egg('a', { incubatedDays: 10, settledAtMinute: start, sexRoll: 50, care: { site: 'brood', holder: '澄', heat: null } })] }, { minutesPassed: start }), start + 8 * DAY, steps, events);
    return eggOf(chat, 'a').heat.cool / DAY;
  };
  near(run([]), 4);
  near(run([[start, wear(coat)]]), 2);
  near(run([[start, wear({ mainItemId: 0, accessoryItemIds: [] })]]), 6);
  const mixed = [[start, wear(coat)], [start + 2 * DAY + 77, wear({ mainItemId: 0, accessoryItemIds: [] })], [start + 5 * DAY + 5, wear({ mainItemId: '厚袍' })]];
  const once = run(mixed);
  near(once, 0.25 * (5 + 77 / DAY - 5 / DAY) + 0.75 * (3 + 5 / DAY - 77 / DAY));
  near(run(mixed, [DAY]), once);
  near(run(mixed, [611, 97, 3000]), once);
});

test('巢穴：地名自动建巢、同名沿用、单蛋温度优先于设备；关设备、删巢、改名', () => {
  always('cool');
  const chat = world({ 凛: [egg('a', { incubatedDays: 10, sexRoll: 50 }), egg('b', { incubatedDays: 10, sexRoll: 50 })] });
  const first = transfer(chat, { eggIds: ['a', 'b'], destination: ' 温泉石洞 ' });
  assert.equal(first.nestCreated, true);
  assert.equal(transfer(chat, { eggIds: ['a', 'b'], destination: '温泉石洞' }).unchanged, true);
  assert.equal(chat.nests.length, 1);
  const { nestId } = first;
  incubate(chat, { eggIds: ['a'], heat: 'mild' });
  pass(chat, DAY);
  // 模型常会顺手重写已经成立的 site=environment，照样开得了设备
  incubate(chat, { eggIds: ['b'], nestHeat: 'hot', site: 'environment' });
  pass(chat, DAY);
  incubate(chat, { eggIds: ['b'], nestHeat: 'off' });
  pass(chat, DAY);
  near(eggOf(chat, 'b').heat.cool, 2 * DAY); near(eggOf(chat, 'b').heat.hot, DAY);
  near(eggOf(chat, 'a').heat.cool, 0); near(eggOf(chat, 'a').heat.hot, 0);
  assert.ok(renameNest(chat, nestId, '石洞').applied);
  assert.deepEqual(getEggLocation(chat, '凛', eggOf(chat, 'a')), { type: 'nest', nestId, name: '石洞' });
  // 移走之后设备设定留着，单蛋温度清掉
  setNestDevice(chat, nestId, 'hot');
  transfer(chat, { eggIds: ['a'], destination: { type: 'carried', name: '鹃' } });
  assert.deepEqual(getEggLocation(chat, '凛', eggOf(chat, 'a')), { type: 'carried', name: '鹃' });
  assert.equal(eggOf(chat, 'a').care.heat, null);
  removeNest(chat, nestId);
  assert.equal(getEggLocation(chat, '凛', eggOf(chat, 'b')).type, 'none');
  assert.equal(createNest(chat, '新巢').nestId, 'nest-2', '编号不重用');
});

test('移蛋与设备：不成立就整批不动', () => {
  const chat = world({ 凛: [egg('a'), egg('b')] });
  createNest(chat, '崖洞'); createNest(chat, '崖洞');
  const move = 'bsTransferEgg';
  refuse(chat, move, { eggIds: ['a', '没有'], destination: '沙滩' }, /找不到/);
  refuse(chat, move, { eggIds: ['a'], destination: '崖洞' }, /nest-1、nest-2/);
  refuse(chat, move, { eggIds: ['a'], destination: '那里' }, /写得出是哪里/);
  refuse(chat, move, { eggIds: ['a'], destination: { type: 'nest', nestId: 'nest-9' } }, /没有编号/);
  refuse(chat, move, { eggIds: ['a'], destination: '新地方', exchangeEggIds: ['b'] }, /已经有的巢/);
  refuse(chat, move, { eggIds: ['a'], destination: { type: 'nest', nestId: 'nest-1' }, exchangeEggIds: ['a'] }, /同一颗/);
  refuse(chat, 'bsIncubateEgg', { eggIds: ['a'], nestHeat: 'hot' }, /同一个有名字的巢/);
  refuse(chat, 'bsIncubateEgg', { eggIds: ['a'], nestHeat: 'hot', site: 'brood' }, /单独调用/);
  refuse(chat, 'bsIncubateEgg', { eggIds: ['a'], damage: 'slight', repair: 'slight' }, /不能一起给/);
  refuse(chat, 'bsIncubateEgg', { eggIds: ['a'], repair: '很多' }, /repair/);
});

test('秘密换卵：只换位置，蛋留在原蛋主名下；蛋主不知情时角色视角看不到孩子，更新知情后才看到', () => {
  const ctx = { chatId: 'swap', chat: [{ is_user: false, name: 'N', mes: '旅途中。' }], characters: [], name1: 'U', name2: 'N', extensionSettings: {}, saveSettingsDebounced() {} };
  const settings = getSettings(ctx);
  const chat = getChatState(ctx, settings);
  Object.assign(chat, world({ 凛: [egg('a', { incubatedDays: 5, shellIntegrity: 0.6 })], 鹃: [egg('b', { incubatedDays: 9 })] }), { snapshots: [] });
  transfer(chat, { eggIds: ['a'], destination: '甲巢' });
  transfer(chat, { eggIds: ['b'], destination: '乙巢' });
  const swap = { eggIds: ['b'], destination: '甲巢', exchangeEggIds: ['a'], actor: '鹃', secret: true };
  transfer(chat, swap);
  assert.equal(transfer(chat, swap).unchanged, true, '重送不变');
  assert.equal(getEggLocation(chat, '凛', eggOf(chat, 'a')).name, '乙巢');
  assert.equal(getEggLocation(chat, '鹃', eggOf(chat, 'b')).name, '甲巢');
  assert.equal(profile(chat, '凛').hatchingEggs[0].shellIntegrity, 0.6);
  assert.equal(eggOf(chat, 'a').secrecy.believed.name, '甲巢');
  assert.match(buildTrackerPayload(ctx, settings).existing_state.凛.profile.hatchingEggList[0].secret, /凛还不知道（知情：鹃）/);
  assert.match(buildMainFlowPrompt(ctx, settings), /凛还不知道/);
  settings.narrativePerspective = 'character';
  assert.doesNotMatch(buildMainFlowPrompt(ctx, settings), /暗中|乙巢/);
  pass(chat, 26 * DAY);
  assert.equal(profile(chat, '凛').children.length, 1);
  const seen = () => JSON.parse(buildMainFlowPrompt(ctx, settings).match(/\[当前已注册角色状态\]\n(.+)/)[1]).凛.profile.children;
  assert.equal(seen(), undefined);
  assert.ok(setEggAwareness(chat, ['a'], '凛', true).applied);
  assert.equal(seen().length, 1);
  settings.narrativePerspective = 'gm';
});

test('袋内蛋数不限量：替别人孵的算在孵的人身上，共壳算一颗，转手后跟着变', () => {
  const chat = world({ 凛: [egg('a', { members: [member(1), member(2)] }), egg('b'), egg('c')], 鹃: Array.from({ length: 5 }, (_, i) => egg(`j${i}`)) });
  incubate(chat, { eggIds: ['a', 'b', 'c'], site: 'pouch', holder: '澄' });
  incubate(chat, { eggIds: [0, 1, 2, 3, 4].map((i) => `j${i}`), site: 'pouch', holder: '甲' });
  const counts = () => ['澄', '甲'].map((name) => countPouchedEggs(chat.characters, name));
  assert.deepEqual(counts(), [3, 5]);
  incubate(chat, { eggIds: ['a', 'b', 'c'], site: 'pouch', holder: '甲' });
  assert.equal(call(chat, 'bsIncubateEgg', { eggIds: ['a', 'b', 'c'], site: 'pouch', holder: '甲' }).applied, false);
  assert.deepEqual(counts(), [0, 8]);
  incubate(chat, { eggIds: ['a'], site: 'brood', holder: '甲' });
  assert.deepEqual(counts(), [0, 7]);
  profile(chat, '甲').base.pouch = false;
  pass(chat, 1);
  assert.deepEqual(counts(), [0, 0]);
  assert.equal(profile(chat, '凛').hatchingEggs.length + profile(chat, '鹃').hatchingEggs.length, 8);
});

test('修壳六组试算与同日补差额', () => {
  const hurt = (over = {}) => egg('a', { shellIntegrity: 0.1, membrane: 0.6, incubatedDays: 6, ...over });
  const pouch = { site: 'pouch', holder: null, heat: null };
  for (const [care, degree, shell, need, breaks] of [[null, null, 0.1, 0.901, true], [null, 'slight', 0.2, 0.645, true], [null, 'significant', 0.35, 0.341, false],
    [null, 'severe', 0.6, 0.048, false], [pouch, null, 0.1, 0.451, false], [pouch, 'significant', 0.35, 0.171, false]]) {
    const item = { ...(degree ? repairEgg(hurt(), degree, 0) : hurt()), ...(care ? { care } : {}) };
    near(item.shellIntegrity, shell);
    assert.equal(getEggBreach(item) !== null, breaks, `${degree}`);
    // 内膜给足，量出走到足期要耗多少
    const ample = { ...item, membrane: 1 };
    near(1 - getEggMembrane(ample, 24 * DAY), need, 0.0006);
  }
  let chat = world({ 凛: [hurt()] });
  const shell = () => eggOf(chat, 'a').shellIntegrity;
  for (const [degree, expected] of [['slight', 0.2], ['significant', 0.35], ['severe', 0.6]]) { incubate(chat, { eggIds: ['a'], repair: degree }); near(shell(), expected); }
  transfer(chat, { eggIds: ['a'], destination: '暖房' });
  chat = reload(chat);
  assert.equal(call(chat, 'bsIncubateEgg', { eggIds: ['a'], repair: 'significant' }).applied, false);
  near(shell(), 0.6);
  pass(chat, DAY);
  const before = eggOf(chat, 'a');
  const [membrane, days] = [getEggMembrane(before, chat.minutesPassed), getEggIncubatedDays(before, chat.minutesPassed)];
  incubate(chat, { eggIds: ['a'], repair: 'slight' });
  near(shell(), 0.7);
  near(eggOf(chat, 'a').membrane, membrane); near(eggOf(chat, 'a').incubatedDays, days);
  pass(chat, DAY);
  incubate(chat, { eggIds: ['a'], repair: 'severe' });
  assert.equal(shell(), 1, '封顶');
});

test('孵育摘要：环境 5 天、岳分两次抱 5 天、澄袋孵 10 天；逐日、快转、读档一致', () => {
  const at = (day, args) => [day * DAY, (chat) => incubate(chat, { eggIds: ['a'], ...args })];
  const events = [at(2, { site: 'brood', holder: '岳' }), at(4, { site: 'environment' }), at(7, { site: 'brood', holder: '岳' }), at(10, { site: 'pouch', holder: '澄' })];
  const run = (steps, order) => runSteps(() => world({ 凛: [egg('a')] }), 40 * DAY, steps, events, order);
  const once = profile(run([1e9]), '凛').children;
  assert.deepEqual(once[0].incubation, { caregivers: [{ name: '岳', broodDays: 5, pouchDays: 0 }, { name: '澄', broodDays: 0, pouchDays: 10 }], hatchedBy: '澄' });
  near(once[0].age * 365, 20);
  for (const [steps, order] of [[[DAY]], [[701, 5000, 13]], [[1e9], ['甲', '澄', '鹃', '凛']]]) {
    const [child] = profile(run(steps, order), '凛').children;
    assert.deepEqual(child.incubation, once[0].incubation);
    near(child.age, once[0].age, 1e-9);
  }
  const plain = profile(runSteps(() => world({ 凛: [egg('a')] }), 31 * DAY, [1e9]), '凛').children[0];
  assert.equal(plain.incubation, undefined, '全程环境孵没有摘要');
});

test('改名与注销：先照旧条件结清；进行中的统计换名，留下的时间与姓名不丢', () => {
  const chat = world({ 凛: [egg('a')] });
  incubate(chat, { eggIds: ['a'], site: 'brood', holder: '岳' });
  pass(chat, 3 * DAY);
  renamePersonInEggs(chat, '岳', '岳山');
  chat.sires.岳山 = { ...chat.sires.岳, name: '岳山' }; delete chat.sires.岳;
  assert.equal(eggOf(chat, 'a').care.holder, '岳山');
  pass(chat, DAY);
  removePersonFromEggs(chat, '岳山'); delete chat.sires.岳山;
  assert.equal(eggOf(chat, 'a').care.site, 'environment');
  pass(chat, 40 * DAY);
  assert.deepEqual(profile(chat, '凛').children[0].incubation, { caregivers: [{ name: '岳山', broodDays: 4, pouchDays: 0 }], hatchedBy: null });
});

test('改名：暗中移蛋的知情名单与蛋主以为的携带者一起换名', () => {
  const chat = world({ 凛: [egg('a')] });
  ok(chat, 'bsTransferEgg', { eggIds: ['a'], destination: { type: 'carried', name: '岳' } });
  ok(chat, 'bsTransferEgg', { eggIds: ['a'], destination: '山洞', actor: '岳', secret: true });
  renamePersonInEggs(chat, '岳', '岳山');
  assert.deepEqual(eggOf(chat, 'a').secrecy, { believed: { type: 'carried', name: '岳山' }, knownBy: ['岳山'] });
});

test('换历法、直接改衣着用 withThermalSettlement 包住：已过的区间保留原结果', () => {
  always('cool');
  const chat = world({ 凛: [egg('a', { incubatedDays: 10, sexRoll: 50 })] });
  pass(chat, 2 * DAY);
  withThermalSettlement(chat, () => always('hot'));
  pass(chat, DAY);
  near(eggOf(chat, 'a').heat.cool, 2 * DAY); near(eggOf(chat, 'a').heat.hot, DAY);
});

test('快照：巢穴、位置、环境温度与修补一起还原；没有巢的旧快照还原成没有', () => {
  const chat = world({ 凛: [egg('a', { shellIntegrity: 0.5 })] });
  const ctx = { chatId: 'snap', chat: [{ name: 'N', is_user: false, mes: '一' }] };
  recordChatStateSnapshot(ctx, chat, { messageCount: 1, reason: '无巢' });
  transfer(chat, { eggIds: ['a'], destination: '暖房' });
  setNestDevice(chat, 'nest-1', 'hot');
  incubate(chat, { eggIds: ['a'], repair: 'slight' });
  ok(chat, 'bsUpdateCharacterStatus', { male: '岳', options: { envHeat: 'cool' } });
  ctx.chat.push({ name: 'N', is_user: false, mes: '二' });
  recordChatStateSnapshot(ctx, chat, { messageCount: 2, reason: '有巢' });
  const kept = reload({ nests: chat.nests, next: chat.nextNestId, egg: eggOf(chat, 'a'), env: getEnvHeatInfo(chat, '岳') });
  restoreChatStateFromSnapshot(chat, chat.snapshots[0]);
  assert.equal(chat.nests, undefined);
  assert.equal(eggOf(chat, 'a').repair, undefined);
  assert.equal(getEnvHeatInfo(chat, '岳').envHeat, null);
  restoreChatStateFromSnapshot(chat, chat.snapshots[1]);
  assert.deepEqual(reload({ nests: chat.nests, next: chat.nextNestId, egg: eggOf(chat, 'a'), env: getEnvHeatInfo(chat, '岳') }), kept);
});
