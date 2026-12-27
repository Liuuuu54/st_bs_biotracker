// 1.8.2 第二轮补验：迁移换名与不重派、跨季与换身分的局部环境、感温性别遮蔽、换卵失败还原、袋孵与破膜同分钟、三种入口重播。
import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { extractJson } from '../scripts/api.js';
import { setCalendarProvider } from '../scripts/calendar.js';
import { countPouchedEggs, describeEggOutlook, getDisclosedFetusSex, getEggBreach, getEggCare, getHeatedMaleRatio, getEggIncubatedDays } from '../scripts/egg_incubation.js';
import { readNativeToolCalls } from '../scripts/native_tools.js';
import { getOrganOfFetus } from '../scripts/nourishment.js';
import { getChatState, getSettings, recordChatStateSnapshot, restoreChatStateFromSnapshot } from '../scripts/state.js';
import { buildMainFlowPrompt, buildTrackerPayload, normalizeTrackerCall } from '../scripts/tracker.js';
import { applyToolCall, getEggLocation, getEnvHeatInfo, removeNest, setNestDevice, setRoutineFetalEventsEnabled } from '../scripts/tools.js';
import { DAY, calendar, call, carrier, chatWith, egg, eggOf, fetus, member, near, ok, pass, person, profile, reload, runSteps } from './helpers_182.mjs';

const random = Math.random;
afterEach(() => { Math.random = random; setCalendarProvider(null); setRoutineFetalEventsEnabled(true); });
const use = (seasons, options) => setCalendarProvider(() => calendar(seasons, options));
const ctxOf = (chatId) => ({ chatId, chat: [{ is_user: false, name: 'N', mes: '旅途中。' }], characters: [], name1: 'U', name2: 'N', extensionSettings: {}, saveSettingsDebounced() {} });
function host(chat, chatId = 'r182') {
  const ctx = ctxOf(chatId), settings = getSettings(ctx);
  settings.chatStates[chatId] = chat;
  return { ctx, settings, chat: getChatState(ctx, settings) };
}
function world(own = {}, extra = {}) {
  setRoutineFetalEventsEnabled(false);
  const chat = chatWith([person('凛'), person('鹃'), person('澄', { pouch: true })], extra);
  chat.sires.岳 = { name: '岳', race: '人类', isHere: true };
  for (const [name, eggs] of Object.entries(own)) profile(chat, name).hatchingEggs = eggs;
  call(chat, 'bsUpdateCharacterStatus', { female: '无此人', options: {} });
  return chat;
}
const refuse = (chat, name, args, reason) => { const before = reload(chat); const result = call(chat, name, args); assert.equal(result.applied, false, result.message); assert.match(result.message, reason); assert.deepEqual(reload(chat), before, result.message); };

test('v27 → v28：旧族名在角色、精方、胎儿、孩子、待孵蛋、停用身体与快照都换新；旧蛋不照新习性重派', () => {
  const old = (race) => ({ race, bloodline: { [race]: 1 }, fatherRace: race, fatherBloodline: { [race]: 1 } });
  const make = () => {
    const mother = person('凛', { race: '甲壳族', bloodline: { 甲壳族: 1 }, pouch: true }, { children: [{ id: 'c1', name: '小', fathers: '岳', gender: '女', age: 1, ...old('蚊族') }],
      hatchingEggs: [egg('a', { members: [member(1, { ...old('甲壳族'), childRecord: { fathers: '岳', gender: '女', ...old('甲壳族') } })] })] });
    const bird = person('企', { race: '企鹅族' }, { hatchingEggs: [egg('p', { members: [member(1, { race: '企鹅族', fathers: '岳' })] })] });
    return [mother, bird, carrier('鳞', 100, [fetus(1, { gender: '男', ...old('蚊族'), embryoType: '卵生' })], { race: '蚊族' })];
  };
  const chat = chatWith(make(), { minutesPassed: 3 * DAY, schemaVersion: 27 });
  chat.sires.岳 = { name: '岳', isHere: true, race: '甲壳族', bloodline: { 甲壳族: 1 } };
  recordChatStateSnapshot({ chatId: 'r182', chat: [{ name: 'N', is_user: false, mes: '旅途中。' }] }, chat, { messageCount: 1, reason: '升级前' });
  chat.dormant = { characters: Object.fromEntries(make().map((item) => [item.name, item])), sires: { 旧: { name: '旧', race: '蚊族' } } };
  const { chat: now } = host(reload(chat));
  const once = reload(now);
  assert.deepEqual(reload(host(reload(once)).chat).characters, once.characters, '再载入不变');
  const back = reload(now);
  restoreChatStateFromSnapshot(back, back.snapshots[0]);
  for (const source of [now, back]) {
    assert.doesNotMatch(JSON.stringify([source.characters, source.sires, source.dormant]), /甲壳族|蚊族/);
    pass(source, DAY);
    for (const id of ['a', 'p']) assert.equal(getEggCare(eggOf(source, id)).site, 'environment', '升级不重派');
    assert.equal(eggOf(source, 'a').incubation.partial, true);
  }
});

test('局部环境：跨年午夜与换季同时到期、同名季节、无历法 1440 分界；抱孵的人换季后跟新季节', () => {
  // 一年 10 天，第 9 天 22:00 设热；午夜同时跨年、从热季进冷季
  const seasons = [[1, 'cool'], [6, 'hot']];
  for (const steps of [[1e9], [60], [7, 131, 1000]]) {
    use(seasons, { yearDays: 10 });
    const start = 9 * DAY + 22 * 60;
    const chat = runSteps(() => {
      const made = world({ 凛: [egg('a', { incubatedDays: 12, settledAtMinute: start, sexRoll: 50, care: { site: 'brood', holder: '岳', heat: null } })] }, { minutesPassed: start });
      ok(made, 'bsUpdateCharacterStatus', { male: '岳', options: { envHeat: 'mild' } });
      assert.equal(made.sires.岳.envHeatUntilMinute, 10 * DAY);
      return made;
    }, 10 * DAY + 240, steps);
    assert.equal(chat.sires.岳.envHeat, undefined);
    ok(chat, 'bsIncubateEgg', { eggIds: ['a'], site: 'environment' });
    near(eggOf(chat, 'a').heat.cool, 240 * 0.5, 1e-6, '适中的两小时不算，午夜起跟新一年的冷季');
    near(eggOf(chat, 'a').heat.hot, 0);
  }
  setCalendarProvider(null);
  const chat = world({}, { minutesPassed: DAY + 5 });
  ok(chat, 'bsUpdateCharacterStatus', { male: '岳', options: { envHeat: 'hot' } });
  assert.equal(chat.sires.岳.envHeatUntilMinute, 2 * DAY);
  pass(chat, DAY - 6); assert.equal(getEnvHeatInfo(chat, '岳').heat, 'hot');
  pass(chat, 1); assert.deepEqual(getEnvHeatInfo(chat, '岳'), { envHeat: null, untilMinute: null, heat: 'mild', source: 'default' });
});

test('换身分：卵方失去子宫变精方，局部环境的冷热与到期分钟照旧，午夜一样清掉', () => {
  use([[1, 'cool']]);
  const chat = world({ 凛: [egg('a', { incubatedDays: 12, sexRoll: 50, care: { site: 'brood', holder: '鹃', heat: null } })] });
  chat.sires.鹃 = { name: '鹃' };
  ok(chat, 'bsUpdateCharacterStatus', { female: '鹃', options: { envHeat: 'hot' } });
  pass(chat, 600);
  ok(chat, 'bsRecordExperience', { female: '鹃', action: 'transform', kind: 'body', body: 'loseWomb', time: '今天', content: '转化' });
  assert.equal(chat.characters.鹃, undefined);
  assert.deepEqual([chat.sires.鹃.envHeat, chat.sires.鹃.envHeatUntilMinute], ['hot', DAY]);
  assert.equal(getEggCare(eggOf(chat, 'a')).holder, '鹃', '换身分照样在孵');
  pass(chat, DAY - 600 + 120);
  ok(chat, 'bsIncubateEgg', { eggIds: ['a'], site: 'environment' });
  near(eggOf(chat, 'a').heat.hot, DAY * 0.5); near(eggOf(chat, 'a').heat.cool, 120 * 0.5);
  assert.deepEqual(eggOf(chat, 'a').incubation.caregivers, [{ name: '鹃', broodMinutes: DAY + 120, pouchMinutes: 0 }]);
});

test('感温性别：体内与体外都到出生才揭晓；两种视角的提示词、工具回传与通知都没有抽样值或结果', () => {
  use([[1, 'hot']]);
  Math.random = () => 0.99;
  setRoutineFetalEventsEnabled(false);
  const start = chatWith([carrier('鳞', 270, [fetus(1, { race: '龟族', fatherRace: '龟族', embryoType: '卵生', gender: '男' })], { race: '龟族' }), carrier('鲛', 80, [fetus(1, { gender: '女' })], { race: '人鱼' })], { schemaVersion: 28 });
  Object.assign(getOrganOfFetus(profile(start, '鳞').pregnant, profile(start, '鳞').pregnant.fetuses[0]), { reserve: 0.9, integrity: 0.9 });
  const { ctx, settings, chat } = host(start);
  const messages = [ok(chat, 'bsChildbirth', { female: '鳞', mode: 'surgical' }).message];
  const [{ id }] = profile(chat, '鳞').hatchingEggs;
  for (const args of [{ heat: 'cool' }, { heat: 'hot' }, { damage: 'slight' }, { repair: 'slight' }]) messages.push(ok(chat, 'bsIncubateEgg', { eggIds: [id], ...args }).message);
  const look = () => {
    for (const mode of ['gm', 'character']) {
      settings.narrativePerspective = mode;
      messages.push(buildMainFlowPrompt(ctx, settings));
    }
    settings.narrativePerspective = 'gm';
    const payload = JSON.stringify(buildTrackerPayload(ctx, settings).existing_state);
    messages.push(payload);
    assert.doesNotMatch(payload.match(/"hatchingEggList":\[.*?\}\]/)[0], /gender|男|女/);
    for (const item of Object.values(chat.characters)) messages.push(JSON.stringify(item.profile.notify), JSON.stringify(item.profile.narrativeEvents || ''));
    assert.equal(getDisclosedFetusSex(eggOf(chat, id).members[0]), '未定');
  };
  look(); pass(chat, 50 * DAY); look(); pass(chat, 50 * DAY); look();
  for (const text of messages) assert.doesNotMatch(text, /sexRoll|thermalSex|sexFixed|"roll"|childRecord/);
  assert.equal(getDisclosedFetusSex(profile(chat, '鲛').pregnant.fetuses[0]), '未定');
  const [shell] = profile(chat, '鳞').hatchingEggs;
  near(getHeatedMaleRatio(shell, shell.members[0]), 20, 1e-6);
  pass(chat, 2 * DAY);
  assert.match(profile(chat, '鳞').children[0].gender, /^[男女]$/);
});

test('换卵失败：重叠、来源混杂、已移走、少一颗、含破壳的蛋，双方位置与知情纪录都不变', () => {
  const chat = world({ 凛: [egg('a'), egg('c')], 鹃: [egg('b'), egg('due', { hatchDays: 2 })] });
  for (const [ids, place] of [[['a'], '甲巢'], [['b', 'due'], '乙巢'], [['c'], '丙巢']]) ok(chat, 'bsTransferEgg', { eggIds: ids, destination: place });
  ok(chat, 'bsTransferEgg', { eggIds: ['c'], destination: '丁巢', actor: '岳', secret: true });
  const swap = (args) => ({ actor: '鹃', secret: true, destination: '乙巢', ...args });
  refuse(chat, 'bsTransferEgg', swap({ eggIds: ['a'], exchangeEggIds: ['a'] }), /同一颗/);
  refuse(chat, 'bsTransferEgg', swap({ eggIds: ['a', 'c'], exchangeEggIds: ['b'] }), /同一个别的巢/);
  refuse(chat, 'bsTransferEgg', swap({ eggIds: ['a'], exchangeEggIds: ['c'] }), /要都在乙巢/);
  refuse(chat, 'bsTransferEgg', swap({ eggIds: ['a'], exchangeEggIds: ['没有'] }), /找不到/);
  pass(chat, 2 * DAY);
  refuse(chat, 'bsTransferEgg', swap({ eggIds: ['a'], exchangeEggIds: ['b', 'due'] }), /找不到待孵蛋 due/);
  ok(chat, 'bsTransferEgg', { eggIds: ['b'], destination: { type: 'unknown' } });
  refuse(chat, 'bsTransferEgg', swap({ eggIds: ['a'], exchangeEggIds: ['b'] }), /要都在乙巢/);
  // 下落不明照季节续算，不算没了；补登去向沿用同一颗
  const days = getEggIncubatedDays(eggOf(chat, 'b'), chat.minutesPassed);
  pass(chat, DAY);
  near(getEggIncubatedDays(eggOf(chat, 'b'), chat.minutesPassed), days + 1);
  assert.equal(profile(chat, '鹃').lostEggs, undefined);
  ok(chat, 'bsTransferEgg', { eggIds: ['b'], destination: '崖洞' });
  assert.equal(getEggLocation(chat, '鹃', eggOf(chat, 'b')).name, '崖洞');
});

test('删巢：单蛋冷热留着、跟设备的回季节，别的巢与抱孵的蛋不动', () => {
  use([[1, 'cool']]);
  const chat = world({ 凛: [egg('a', { incubatedDays: 10, sexRoll: 50 }), egg('b', { incubatedDays: 10, sexRoll: 50 })], 鹃: [egg('c', { incubatedDays: 10, sexRoll: 50 })] });
  const { nestId } = ok(chat, 'bsTransferEgg', { eggIds: ['a', 'b'], destination: '暖房' });
  ok(chat, 'bsTransferEgg', { eggIds: ['c'], destination: '石屋' });
  ok(chat, 'bsIncubateEgg', { eggIds: ['a'], heat: 'mild' });
  setNestDevice(chat, nestId, 'hot'); setNestDevice(chat, 'nest-2', 'hot');
  pass(chat, DAY);
  removeNest(chat, nestId);
  pass(chat, DAY);
  assert.equal(getEggCare(eggOf(chat, 'a')).heat, 'mild');
  assert.deepEqual(['a', 'b', 'c'].map((id) => [eggOf(chat, id).heat.cool, eggOf(chat, id).heat.hot].map(Math.round)), [[0, 0], [DAY, DAY], [0, 2 * DAY]]);
});

test('虾蟹族已带 8 枚再产 2 枚共 10 枚；袋子没了先照两倍速结清再全部转环境孵', () => {
  Math.random = () => 0.99;
  setRoutineFetalEventsEnabled(false);
  const chat = chatWith([carrier('母', 270, [1, 2].map((id) => fetus(id, { race: '虾蟹族', fatherRace: '虾蟹族', embryoType: '卵生' })), { race: '虾蟹族', pouch: true }),
    person('凛', {}, { hatchingEggs: Array.from({ length: 8 }, (_, i) => egg(`e${i}`, { hatchDays: 60, shellIntegrity: 0.375, care: { site: 'pouch', holder: '母', heat: null } })) })]);
  for (const item of profile(chat, '母').pregnant.fetuses) Object.assign(getOrganOfFetus(profile(chat, '母').pregnant, item), { reserve: 0.9, integrity: 0.9 });
  ok(chat, 'bsChildbirth', { female: '母', mode: 'surgical' });
  assert.equal(countPouchedEggs(chat.characters, '母'), 10);
  pass(chat, 10 * DAY);
  profile(chat, '母').base.pouch = false;
  pass(chat, DAY);
  assert.equal(countPouchedEggs(chat.characters, '母'), 0);
  near(getEggIncubatedDays(eggOf(chat, 'e0'), chat.minutesPassed), 21);
  near(eggOf(chat, 'e0').membrane, 1 - 0.375 * (20 / 60) * 0.5);
  assert.equal(profile(chat, '凛').hatchingEggs.length, 8);
});

test('破膜同分钟：前一分钟转袋孵或修壳救得回来，到了那一分钟先破膜，修补与受伤都拒绝，仍能保育', () => {
  const hurt = () => egg('a', { shellIntegrity: 0.1, membrane: 0.6, incubatedDays: 6 });
  const at = getEggBreach(hurt()).minute;
  for (const fix of [{ site: 'pouch', holder: '澄' }, { repair: 'severe' }]) {
    const chat = world({ 凛: [hurt()] });
    pass(chat, 1);
    ok(chat, 'bsIncubateEgg', { eggIds: ['a'], ...fix });
    assert.equal(describeEggOutlook(eggOf(chat, 'a'), chat.minutesPassed), '', '预警跟着解除');
    pass(chat, at);
    assert.equal(eggOf(chat, 'a')?.breach, undefined);
  }
  const late = world({ 凛: [hurt()] });
  pass(late, at - 1);
  assert.equal(eggOf(late, 'a').breach, undefined);
  pass(late, 1);
  assert.equal(eggOf(late, 'a').breach, true);
  refuse(late, 'bsIncubateEgg', { eggIds: ['a'], repair: 'severe' }, /内膜已经破了/);
  refuse(late, 'bsIncubateEgg', { eggIds: ['a'], damage: 'slight' }, /内膜已经破了/);
  refuse(late, 'bsIncubateEgg', { eggIds: ['a'], repair: 'slight', rescue: true }, /不能和 rescue/);
  const jumped = world({ 凛: [hurt()] });
  pass(jumped, at + 700); pass(late, 700);
  const { warned: _warned, ...stopped } = reload(eggOf(late, 'a')); // warned 只是「提醒过了」
  assert.deepEqual(reload(eggOf(jumped, 'a')), stopped, '跳过去与停在那一分钟一样');
});

test('保育中换人与额度用完同一分钟：先离壳，不会记到接手的人', () => {
  const make = () => world({ 凛: [egg('a', { breach: true, membrane: 0, incubatedDays: 21.6, members: [member(1, { health: 50, reserve: 0.78 })], care: { site: 'brood', holder: '岳', heat: null } })] });
  const chat = make();
  ok(chat, 'bsIncubateEgg', { eggIds: ['a'], rescue: true });
  pass(chat, 2.4 * DAY - 1);
  assert.equal(profile(chat, '凛').children.length, 0);
  const moved = reload(chat);
  pass(chat, 1);
  refuse(chat, 'bsIncubateEgg', { eggIds: ['a'], site: 'pouch', holder: '澄' }, /找不到/);
  assert.deepEqual(profile(chat, '凛').children[0].incubation, { caregivers: [{ name: '岳', broodDays: 2.4, pouchDays: 0 }], hatchedBy: '岳' });
  ok(moved, 'bsIncubateEgg', { eggIds: ['a'], site: 'pouch', holder: '澄' });
  pass(moved, 1);
  assert.equal(profile(moved, '凛').children[0].incubation.hatchedBy, '澄');
});

/** 验收清单 §5 的双蛋重播；via 把一笔操作变成实际会收到的工具回包再解析 */
const VIA = {
  画面: (name, args) => ({ name, arguments: args }),
  文字: (name, args) => normalizeTrackerCall(extractJson(`好的。\n\`\`\`json\n${JSON.stringify({ tool_calls: [{ name, arguments: args }] })}\n\`\`\``).tool_calls[0]),
  原生: (name, args) => normalizeTrackerCall(readNativeToolCalls({ choices: [{ message: { tool_calls: [{ id: 'x', type: 'function', function: { name, arguments: JSON.stringify(args) } }] } }] }).tool_calls[0]),
};
test('双蛋重播：画面、文字、原生三种入口，逐日、快转、读档与反序，权重、摘要、性别、年龄与通知都一样', () => {
  use([[1, 'cool']]);
  const replay = (via, step, reverse = false) => {
    const send = (chat, name, args) => { const result = applyToolCall(chat, via(name, args)); assert.ok(result.applied, result.message); return result; };
    const eggs = ['甲', '乙'].map((id) => egg(id, { sexRoll: 55 }));
    let chat = world({ 凛: [eggs[0]], 鹃: [eggs[1]] });
    if (reverse) chat.characters = Object.fromEntries(Object.entries(chat.characters).reverse());
    ok(chat, 'bsChangeOutfit', { female: '澄', main: { name: '厚袍', note: '', fitProfile: { masking: 'high', capacity: 'loose', warmth: 'warm', access: 'hard' } } });
    const seen = [];
    let hatchNotices = 0;
    const go = (day) => { while (chat.minutesPassed < day * DAY) { send(chat, 'bsPassedTime', { minute: Math.min(step, day * DAY - chat.minutesPassed) }); chat = reload(chat);
      hatchNotices += Object.values(chat.characters).filter((item) => /破壳|孵出|离壳/.test(item.profile.notify?.secondly || '')).length; for (const item of Object.values(chat.characters)) item.profile.notify = {}; } };
    send(chat, 'bsTransferEgg', { eggIds: ['甲', '乙'], destination: '暖巢' });
    send(chat, 'bsIncubateEgg', { eggIds: ['甲'], nestHeat: 'hot' });
    go(5); send(chat, 'bsIncubateEgg', { eggIds: ['甲'], site: 'brood', holder: '岳' });
    go(10); send(chat, 'bsIncubateEgg', { eggIds: ['甲'], site: 'pouch', holder: '澄' });
    go(15); near(eggOf(chat, '甲').heat.cool, 3600); near(getHeatedMaleRatio(eggOf(chat, '甲'), eggOf(chat, '甲').members[0]), 57.5);
    seen.push(chat.nests.length, countPouchedEggs(chat.characters, '澄'));
    go(20); near(eggOf(chat, '乙').heat.hot, 10 * DAY); seen.push(countPouchedEggs(chat.characters, '澄'), profile(chat, '凛').children.length);
    go(30);
    for (const name of ['凛', '鹃']) seen.push(...profile(chat, name).children.map((child) => [child.gender, Math.round(child.age * 365 * 1e6) / 1e6, child.incubation || null]));
    return [...seen, hatchNotices];
  };
  const expected = [1, 1, 0, 1, ['男', 10, { caregivers: [{ name: '岳', broodDays: 5, pouchDays: 0 }, { name: '澄', broodDays: 0, pouchDays: 10 }], hatchedBy: '澄' }], ['女', 0, null], 2];
  for (const [label, via] of Object.entries(VIA)) for (const step of [1e9, DAY, 1777]) for (const reverse of [false, true]) assert.deepEqual(replay(via, step, reverse), expected, `${label} ${step} ${reverse}`);
});
