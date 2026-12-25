// 1.7.6 旧提示、旧回包：原厂旧提示换新、关掉的特殊工具不执行、checkup 不加健康、坏掉的检查清单不算完整结果。
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import * as state from '../scripts/state.js';
import { callOpenAICompatible } from '../scripts/api.js';
import { resolveFetalEventKind } from '../scripts/fetal_health.js';
import { CHARACTER_CHECKS_TOOL_NAME, resolveNativeToolPlan } from '../scripts/native_tools.js';
import { isLegacySystemPrompt } from '../scripts/prompts/legacy_system_prompts.js';
import { applyToolCall, applyToolCallsResult } from '../scripts/tools.js';

const PROMPT_175 = readFileSync(new URL('./fixtures/system_prompt_175.txt', import.meta.url), 'utf8').replace(/\r\n/g, '\n').trim();

function scene({ stage = '卵泡期', days = 0, settings: patch = {} } = {}) {
  const ctx = { chatId: 'legacy', chat: [{ is_user: false, mes: '傍晚。' }], name1: 'user', name2: 'GM', characters: [], extensionSettings: {}, saves: 0, saveSettings() { this.saves += 1; }, saveSettingsDebounced() { this.saves += 1; } };
  const settings = Object.assign(state.getSettings(ctx), patch);
  const chat = state.getChatState(ctx, settings);
  const actor = chat.characters.甲 = state.createDefaultFemaleState('甲');
  actor.initialized = true;
  Object.assign(actor.profile.base, { stage, race: '人类', isHere: true });
  if (days) Object.assign(actor.profile.pregnant, { pregnancyKey: 'p', pregnantDays: days, effectivePregnantDays: days, fetusesCount: 1, fetuses: [{ embryoId: 1, race: '人类', weight: 1, health: 50, gender: '女', embryoType: '胎生', amnionDurability: 100, conceivedAtDays: 0 }] });
  const reply = (...calls) => applyToolCallsResult(ctx, { tool_calls: calls.map(([name, args]) => ({ name, arguments: { female: '甲', ...args } })) }).logs;
  return { ctx, settings, chat, reply, profile: () => chat.characters.甲.profile };
}

test('整份旧原厂提示换成新版（头尾空白、换行符号不同也认）；改过一个字、追加过的一律不动', () => {
  const { ctx, settings } = scene();
  for (const saved of [PROMPT_175, `\n${PROMPT_175}\n`, PROMPT_175.replaceAll('\n', '\r\n')]) {
    settings.systemPrompt = saved;
    assert.equal(state.getSettings(ctx).systemPrompt, state.DEFAULT_SYSTEM_PROMPT);
  }
  const swapped = PROMPT_175.replace('你是', '我是');
  assert.equal(swapped.length, PROMPT_175.length);
  for (const custom of [swapped, `${PROMPT_175}\n自订：旁白不算知情。`, PROMPT_175.split('\n').slice(1).join('\n'), '完全自订']) {
    settings.systemPrompt = custom;
    assert.equal(state.getSettings(ctx).systemPrompt, custom);
  }
  assert.equal(isLegacySystemPrompt(state.DEFAULT_SYSTEM_PROMPT), false, '现行预设不在旧版名单里');
  for (const empty of ['', null, undefined]) assert.equal(isLegacySystemPrompt(empty), false);
});

const SPECIAL = [
  ['wombReturn', 'bsWombReturn', { returner: '乙', hours: 12 }, {}],
  ['implantEmbryo', 'bsImplantEmbryo', { provider: '乙', race: '人类', fathers: '丙' }, {}],
  ['extendPregnancy', 'bsExtendPregnancy', { action: 'extend', reason: '圣术' }, { stage: '逾期', days: 300 }],
];

test('特殊工具关掉：回包不执行、状态不变；开着的、没关的别支照常', () => {
  for (const [key, name, args, person] of SPECIAL) {
    const off = scene({ ...person, settings: { specialTools: { [key]: false } } });
    off.reply(); // 先跑一次空回包：读取时的正规化不算工具改动
    const before = structuredClone(off.profile());
    const [log] = off.reply([name, args]);
    assert.equal(log.applied, false, name);
    assert.match(log.message, /特殊妊娠工具里关闭/);
    assert.deepEqual(off.profile().pregnant, before.pregnant, name);
    assert.equal(off.profile().base.stage, before.base.stage, name);
    const others = Object.fromEntries(SPECIAL.filter(([other]) => other !== key).map(([other]) => [other, false]));
    assert.equal(scene({ ...person, settings: { specialTools: others } }).reply([name, args])[0].applied, true, name);
  }
});

test('只挡关掉的工具，不看本轮清单：同一轮推进到逾期后仍可延产', () => {
  const saved = Math.random;
  Math.random = () => 0.5; // 固定骰子：这十六天里不自然发动
  let logs;
  try {
    logs = scene({ stage: '临产期', days: 279 }).reply(['bsPassedTime', { day: 16 }], ['bsExtendPregnancy', { action: 'extend', reason: '圣术' }]);
  } finally { Math.random = saved; }
  assert.deepEqual(logs.map((log) => log.applied), [true, true], logs.map((log) => log.message).join('\n'));
});

test('延产中才关掉开关：不能再续延，既定期限到了照样进入产兆前驱', () => {
  const { reply, settings, profile } = scene({ stage: '逾期', days: 300 });
  reply(['bsExtendPregnancy', { action: 'extend', reason: '圣术' }]);
  assert.equal(profile().base.stage, '延产期');
  settings.specialTools = { extendPregnancy: false };
  assert.equal(reply(['bsExtendPregnancy', { action: 'extend', reason: '圣术' }])[0].applied, false);
  assert.equal(profile().base.stage, '延产期');
  reply(['bsPassedTime', { day: 40 }]);
  assert.notEqual(profile().base.stage, '延产期');
});

test('模型新回复的 checkup 不收；treatment 照常加健康，存档里的 checkup 照读、同一天共用名额', () => {
  const event = (kind) => ['bsFetalEvent', { time: '今天', kind, change: 'slight_increase', content: '到诊所一趟' }];
  const { reply, chat, profile } = scene({ stage: '孕中期', days: 150 });
  const health = () => profile().pregnant.fetuses[0].health;
  const [rejected] = reply(event('checkup'));
  assert.equal(rejected.applied, false);
  assert.match(rejected.message, /bsReproductiveExam[^]*treatment/);
  assert.equal(health(), 50);
  assert.equal(profile().pregnant.fetalEvents?.length || 0, 0);
  assert.equal(reply(event('treatment'))[0].applied, true);
  const healed = health();
  assert.ok(healed > 50);
  assert.equal(profile().pregnant.fetalEvents.at(-1).kind, 'checkup', '存档类别不变');
  assert.equal(resolveFetalEventKind('checkup'), 'checkup');
  applyToolCall(chat, { name: 'bsFetalEvent', arguments: { female: '甲', time: '今天', kind: 'treatment', change: 'slight_increase', content: '再治一次' } });
  assert.equal(health(), healed);
});

test('检查清单：空阵列、旧名 character_checks 有效；字串、漏给整批不用；没交清单是没发完', () => {
  const plan = resolveNativeToolPlan({ nativeTools: true }, { available_tools: [{ name: 'bsPassedTime', input_schema: { type: 'object' } }] });
  const read = (...checks) => plan.read({ choices: [{ message: { tool_calls: [['bsPassedTime', { hour: 2 }], ...checks.map((args) => [CHARACTER_CHECKS_TOOL_NAME, args])]
    .map(([name, args]) => ({ type: 'function', function: { name, arguments: JSON.stringify(args) } })) } }] });
  assert.deepEqual(read({ checks: [] }).result.character_checks, []);
  assert.deepEqual(read({ character_checks: [{ female: '甲', status: 'no_change' }] }).result.character_checks, [{ female: '甲', status: 'no_change' }]);
  for (const bad of [{ checks: '甲' }, { checks: { female: '甲' } }, { checks: null }, {}]) assert.deepEqual(read(bad), { invalid: true, toolCalls: [CHARACTER_CHECKS_TOOL_NAME] }, JSON.stringify(bad));
  assert.equal(read({ checks: [] }, { checks: '甲' }).invalid, true);
  assert.equal(read().incomplete, true);
});

test('主线副本全部消掉时也记下消重则数', async () => {
  const saved = globalThis.fetch;
  const bodies = [];
  globalThis.fetch = async (_url, init) => {
    bodies.push(JSON.parse(JSON.parse(init.body).messages[1].content));
    return Response.json({ choices: [{ message: { content: '{"tool_calls":[],"character_checks":[]}' } }] });
  };
  try {
    const text = '旧讯息'.repeat(900);
    await callOpenAICompatible({ apiUrl: 'https://mock.invalid/v1', apiKey: 'mock', model: 'legacy', replyFormat: 'plain' }, {
      recent_messages: [{ name: '甲', role: 'assistant', text, already_settled: true }, { name: '甲', role: 'assistant', text, new_message: true }],
      mainflow_context_snapshot: { messages: [{ name: '甲', role: 'assistant', content: text }] },
    }, 'Return JSON.', { flow: 'tracker' });
  } finally { globalThis.fetch = saved; }
  assert.equal(bodies[0].recent_messages.length, 2);
  assert.equal(bodies[0].mainflow_snapshot_meta.omitted_already_in_recent_messages, 1);
});
