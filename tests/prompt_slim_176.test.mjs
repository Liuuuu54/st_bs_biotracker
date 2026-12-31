// 1.7.6 追踪提示词瘦身：照整份名单的阶段送说明；少送的只有说明，工具、参数与同轮操作不变。
import assert from 'node:assert/strict';
import test from 'node:test';

import * as state from '../scripts/state.js';
import { applyToolCall } from '../scripts/tools.js';
import { buildTrackerPayload, describeTrackerScope, getTrackerToolDefinitions } from '../scripts/tracker.js';
import { buildTrackerSystemPrompt, TRACKER_SCOPE, TRACKER_VARIABLE_GUIDE_PROMPT } from '../scripts/prompts/rules.js';
import { TOOL_DEFINITIONS } from '../scripts/prompts/tool_definitions.js';

function scene(people) {
  const ctx = { chatId: 'slim', chat: [{ is_user: false, mes: '入夜。' }], name1: 'user', name2: 'GM', characters: [], extensionSettings: {}, saveSettings() {}, saveSettingsDebounced() {} };
  const settings = state.getSettings(ctx);
  const chat = state.getChatState(ctx, settings);
  for (const [name, stage, over = {}] of people) {
    const actor = chat.characters[name] = state.createDefaultFemaleState(name);
    actor.initialized = true;
    const { profile } = actor;
    Object.assign(profile.base, { stage, isHere: true, age: 26, race: '人类' }, over.base);
    if (over.days) Object.assign(profile.pregnant, { pregnancyKey: `孕${name}`, pregnantDays: over.days, effectivePregnantDays: over.days, fetusesCount: 1, fetuses: [{ embryoId: 1, race: '人类', fathers: '甲父', weight: 1, health: 50, conceivedAtDays: 0, ...over.fetus }] });
    if (over.children) profile.children = over.children;
  }
  const payload = () => buildTrackerPayload(ctx, settings, 'manual');
  const prompt = () => buildTrackerSystemPrompt(state.DEFAULT_SYSTEM_PROMPT, settings.registryDescriptionGuides, payload());
  return { ctx, settings, chat, payload, prompt };
}
const names = (payload) => payload.available_tools.map((tool) => tool.name);

test('E04：同一批移除首胎后仍按开头的可见胎序指定宿主和性转', () => {
  const { chat, prompt, payload } = scene([['甲', '孕早期', { days: 35 }]]);
  const p = chat.characters.甲.profile.pregnant;
  const first = p.fetuses[0];
  p.fetuses = [11, 12, 13].map(embryoId => ({ ...first, embryoId }));
  p.fetusesCount = 3;
  assert.match(prompt(), /hostFetusIndex=1、fetusIndex=2/);
  const schema = name => payload().available_tools.find(t => t.name === name).input_schema.properties;
  assert.match(schema('bsImplantEmbryo').hostFetusIndex.description, /本轮开始/);
  assert.match(schema('bsPhysiology').fetusIndex.description, /本轮开始/);
});

test('没有人怀孕：妊娠、产程、症状的栏位说明不送，也不提没送的工具；不怀孕也有的栏位照讲', () => {
  const { prompt, payload } = scene([['甲', '卵泡期']]);
  const text = prompt();
  for (const gone of ['bellySize: ', 'laborHours', 'pregnant.symptoms 是当日', '孕吐', '察觉分娩同理', '- fetuses[*].placenta:', '回归期：', '延产期：', '[children]', '在 psychology 给变化程度', 'bsAssistFetalPosition', 'bsExtendPregnancy', 'bsChildbirth']) assert.ok(!text.includes(gone), gone);
  for (const kept of ['目前没有人怀孕、假孕或在产后恢复', '- base.transforming:', '- derivedTransforms:', '- pain:', '- base.bloodline /', '- base.pms', '- eggs:', '- uterinePressure:', '[physiology]', '[experience]', '[diary]', '[metabolism]', '多角色与共用配偶防串写', '绝不代表施检者']) assert.ok(text.includes(kept), kept);
  // 同一轮受孕、植入、假孕、跨期都还能做
  for (const tool of ['bsPassedTime', 'bsAddSperm', 'bsImplantEmbryo', 'bsWombReturn', 'bsReproductiveIntervention', 'bsPhysiology', 'bsReproductiveCare', 'bsReproductiveExam', 'bsRecordExperience', 'bsAbortion']) assert.ok(names(payload()).includes(tool), tool);
});

test('阶段照整份名单算：假孕、产后恢复、只有不在场的人怀孕都送妊娠说明；孕晚期起才送产程说明', () => {
  for (const [people, labor] of [
    [[['甲', '假孕期']], false], [[['甲', '孕中期', { days: 160 }]], false], [[['甲', '卵泡期'], ['乙', '孕中期', { days: 160, base: { isHere: false } }]], false],
    [[['甲', '孕晚期', { days: 220 }]], true], [[['甲', '临产期', { days: 270 }]], true], [[['甲', '第三产程']], true], [[['甲', '产后恢复']], true],
  ]) {
    const text = scene(people).prompt();
    const label = JSON.stringify(people);
    assert.ok(text.includes('- bellySize: ') && text.includes('- 孕期宫压：') && text.includes('- pregnant.symptoms 是当日'), label);
    assert.equal(text.includes('- laborEffort / pushFatigue'), labor, label);
    assert.equal(text.includes('- 产程宫压'), labor, label);
    assert.equal(text.includes('- 察觉分娩同理：'), labor, label);
  }
});

test('进出场不改变旗标，提示词快取留得住；旗标不跟着 payload 送出去', () => {
  const { chat, payload } = scene([['甲', '卵泡期'], ['乙', '孕中期', { days: 160, fetus: { provider: '丙' } }]]);
  const here = payload();
  chat.characters.乙.profile.base.isHere = false;
  const away = payload();
  assert.deepEqual(here[TRACKER_SCOPE], away[TRACKER_SCOPE]);
  assert.deepEqual(names(here), names(away));
  assert.ok(!Object.keys(JSON.parse(JSON.stringify(here))).some((key) => /scope/i.test(key)));
  assert.equal(JSON.stringify(here).includes('"wombReturn":false'), false);
});

test('少见的来历与状态：有才讲；角色还不知道的异期胎不会让说明露出伏笔', () => {
  const plain = scene([['甲', '孕中期', { days: 160 }]]).prompt();
  assert.ok(!plain.includes('- fetuses[*].chimera:') && !plain.includes('- 孕中孕：'));
  assert.ok(plain.includes('异期复孕的胎儿在进入孕中期之前不会出现'), '揭晓前不说破的规则一直都在');
  assert.ok(scene([['甲', '孕中期', { days: 160, fetus: { provider: '丙' } }]]).prompt().includes('- fetuses[*].provider:'));
  assert.ok(scene([['甲', '延产期', { days: 300 }]]).prompt().includes('- 延产期：'));
  assert.ok(scene([['甲', '回归期', { days: 1 }]]).prompt().includes('- pregnant.wombReturn:'));
  assert.ok(scene([['甲', '卵泡期', { children: [{ name: '小甲', gender: '女', race: '人类', age: 1 }] }]]).prompt().includes('- children[*].name:'));
  const { chat } = scene([['甲', '孕早期', { days: 60 }]]);
  const second = { embryoId: 2, race: '人类', weight: 1, health: 50, conceivedAtDays: 30, provider: '丙' };
  chat.characters.甲.profile.pregnant.fetuses.push(second);
  assert.equal(describeTrackerScope(chat.characters).origin, false);
  second.revealed = true;
  assert.equal(describeTrackerScope(chat.characters).origin, true);
});

test('没有挂旗标（别处直接组提示词）或还没有角色时送全文', () => {
  for (const payload of [null, {}, scene([]).payload()]) {
    const text = buildTrackerSystemPrompt('', null, payload);
    for (const kept of ['- bellySize: ', '- laborEffort / pushFatigue', '- 延产期：', '- 孕中孕：', '[children]']) assert.ok(text.includes(kept), kept);
  }
});

test('工具：没有人开着心情才拿掉心情参数，其余原样；有人开着就送；关着时硬给也不会套用', () => {
  const { chat, settings } = scene([['甲', '卵泡期']]);
  const full = TOOL_DEFINITIONS.find((tool) => tool.name === 'bsRecordExperience');
  const get = () => getTrackerToolDefinitions(settings, chat.characters).find((tool) => tool.name === 'bsRecordExperience');
  const off = get();
  const { psychology, parentalBasis, ...rest } = full.input_schema.properties;
  assert.ok(psychology && parentalBasis);
  assert.deepEqual(off.input_schema.properties, rest);
  assert.doesNotMatch(off.description, /psychology/);
  const result = applyToolCall(chat, { name: 'bsRecordExperience', arguments: { female: '甲', action: 'cognition', time: '一', method: 'experience', content: '她心动了', psychology: { desire: 'slight_increase' } } });
  assert.equal(result.applied, true);
  assert.equal(chat.characters.甲.profile.psychology?.enabled ?? false, false, '工具不会替她开启');
  chat.characters.甲.profile.psychology = { version: 183, enabled: true };
  assert.deepEqual(get(), full);
  settings.couvadeEnabled = false;
  assert.match(get().description, /psychology/);
  assert.doesNotMatch(get().description, /companion/);
});

test('只留一份的规则没有两边都掉：分级对照在规则，动作条件在工具', () => {
  const metabolism = TOOL_DEFINITIONS.find((tool) => tool.name === 'bsAdjustMetabolism').description;
  assert.match(metabolism, /\[metabolism\]/);
  for (const rule of [/15%／40%／80%/, /吃饱一顿[^\n]*severe_decrease/, /仍在忍就每轮再标一次/, /user 只是随口一说/, /离水太久会干渴/]) assert.match(TRACKER_VARIABLE_GUIDE_PROMPT, rule);
  const position = TOOL_DEFINITIONS.find((tool) => tool.name === 'bsAssistFetalPosition');
  for (const action of position.input_schema.properties.action.enum) assert.ok(position.description.includes(action), action);
  for (const event of position.input_schema.properties.coreEvent.enum) assert.ok(position.description.includes(event), event);
  for (const rule of [/30° 以内/, /66%/, /被拒绝时状态完全不变/, /排在这段时间的 bsPassedTime 之前/, /每个故事小时最多成功一次/, /刚提示的同一轮不用/]) assert.match(position.description, rule);
});

const buildWith = ({ settings, payload }, base) => buildTrackerSystemPrompt(base, settings.registryDescriptionGuides, payload());
const defaultLine = (part) => state.DEFAULT_SYSTEM_PROMPT.split('\n').find((line) => line.includes(part));

test('工具没送时只拿掉一字不差的预设句：同行追加的留着，改写过的照送', () => {
  const idle = scene([['甲', '卵泡期']]);
  Object.assign(idle.settings, { diaryRecentLimit: 0, wardrobeSystemEnabled: false });
  const base = state.DEFAULT_SYSTEM_PROMPT;
  for (const part of ['妊娠延后不生用 bsExtendPregnancy', '腹中胎儿受到伤害（', '可用 bsWriteDiary ', '剧情中出现穿上、脱下、更衣、']) {
    const line = defaultLine(part);
    assert.ok(!buildWith(idle, base).includes(part), part);
    for (const custom of [`${line} 自订：旁白不算知情。`, `自订：旁白不算知情。${line}`]) {
      const text = buildWith(idle, base.replace(line, custom));
      assert.ok(text.includes('自订：旁白不算知情。') && !text.includes(part), part);
    }
    const rewritten = `${line.slice(0, -1)}，旁白不算。`;
    assert.ok(buildWith(idle, base.replace(line, rewritten)).includes(rewritten), part);
  }
  const birth = '或立即结束分娩用 bsChildbirth；';
  assert.ok(!buildWith(idle, base).includes(birth));
  assert.ok(buildWith(idle, base.replace(birth, '或立即结束分娩才用 bsChildbirth；')).includes('才用 bsChildbirth；'));
  const psychology = '在 psychology 给变化程度';
  assert.ok(buildWith(idle, base.replace(psychology, `${psychology}并写明理由`)).includes(`${psychology}并写明理由`));
});

test('旧版存进设定的预设句也认得', () => {
  const idle = scene([['甲', '卵泡期']]);
  idle.settings.wardrobeSystemEnabled = false;
  const outfit = defaultLine('剧情中出现穿上、').replace('bsChangeOutfit 的 discardItemIds', 'bsRemoveWardrobeItem');
  const fetal = '腹中胎儿受到伤害（喝酒、外伤、过劳、生病、诅咒）、得到照料（安胎药、产检、休养、祝福），或母胎之间亲近、疏离（母体安抚、胎教，胎儿回应或排斥）时，用 bsFetalEvent 记一件事；吃睡排泄等需求照料系统已自动计入胎儿健康，不要重复记。腹中两胎互踢、推挤、依偎用 bsAssistFetalPosition（action=sibling）。剧情明确出现人工胎位操作（转位、托高延后分娩、推送），或胎儿有意识地自己转身、缩回、往下钻时用 bsAssistFetalPosition（后者加 actor=fetus）。';
  const text = buildWith(idle, `首句。\n${outfit}\n${fetal}\n末句。`);
  assert.ok(text.includes('首句。\n末句。'));
});

test('没人怀孕时，孩子的百合与同卵来历移到 [children] 讲；没有就不送，怀孕时不重送', () => {
  const count = (text, part) => text.split(part).length - 1;
  const child = (over) => ({ children: [{ name: '小甲', gender: '女', race: '人类', age: 1, fathers: '乙', ...over }] });
  const mother = 'fathers 写的是另一位母亲';
  const twin = '- fetuses[*].identicalGroup:';
  const ovum = scene([['甲', '卵泡期', child({ ovumFusion: true })]]).prompt();
  assert.equal(count(ovum, mother), 1);
  assert.ok(ovum.indexOf(mother) > ovum.indexOf('\n[children]\n'));
  assert.equal(count(ovum, twin), 0);
  assert.equal(count(scene([['甲', '卵泡期', child({ identicalGroup: 1 })]]).prompt(), twin), 1);
  assert.equal(count(scene([['甲', '卵泡期', child({})]]).prompt(), mother), 0);
  assert.equal(count(scene([['甲', '孕中期', { days: 160, ...child({ ovumFusion: true }) }]]).prompt(), mother), 1);
  assert.equal(count(scene([['甲', '孕中期', { days: 160, fetus: { ovumFusion: true } }]]).prompt(), mother), 1);
});

test('产程说明没送时留一行跨期临产，条件写明推进后已足月且剧情发动；孕晚期起只送完整版', () => {
  for (const [person, jump] of [[['甲', '卵泡期'], true], [['甲', '孕早期', { days: 60 }], true], [['甲', '孕中期', { days: 160 }], true], [['甲', '孕晚期', { days: 220 }], false], [['甲', '临产期', { days: 270 }], false]]) {
    const text = scene([person]).prompt();
    assert.equal(text.includes('- 跨期临产：'), jump, person[1]);
    assert.equal(text.includes('- 临产宫压：'), !jump, person[1]);
    if (jump) assert.match(text, /- 跨期临产：只有本轮 bsPassedTime 推进后已足月（进入临产期或逾期），且剧情明确写到分娩发动[^\n]*更早的阶段不要这样做/);
  }
});

test('伴孕反应关掉：只收起 companion 那一句，知情者与 subject 的防串写还在', () => {
  const on = scene([['甲', '孕中期', { days: 160 }]]);
  assert.ok(on.prompt().includes('action=companion'));
  on.settings.couvadeEnabled = false;
  const text = on.prompt();
  assert.ok(!text.includes('action=companion'));
  for (const kept of ['多角色与共用配偶防串写', '写成 female=丙、subject=甲', '严禁误写成丙本人的 pregnancyBelief。']) assert.ok(text.includes(kept), kept);
});
