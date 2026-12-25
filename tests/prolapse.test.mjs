// 宫脱（1.6.0）：高宫压下用力、娩出、插入、剧情加重；自然回复、推回、托住、修复；对妊娠的影响
import assert from 'node:assert/strict';
import test, { afterEach } from 'node:test';

import * as state from '../scripts/state.js';
import { applyToolCall } from '../scripts/tools.js';
import { applyDeliveryProlapse, applyProlapseTick, describeProlapse, getProlapseFirstStageFactor, getProlapseGrade, getProlapseUrineFactor, getProlapseUrineRetention, getPushProlapseStrain, getSwordProlapseStrain, getThrustProlapseStrain, setProlapseEnabled } from '../scripts/prolapse.js';
import { resolveLaborPhaseHours } from '../scripts/tools.js';
import { buildTrackerSystemPrompt } from '../scripts/prompts/rules.js';
import { getTrackerToolDefinitions } from '../scripts/tracker.js';

const REAL_RANDOM = Math.random;
afterEach(() => { Math.random = REAL_RANDOM; setProlapseEnabled(true); });

function setup(extra = {}, stage = '卵泡期') {
  const chat = state.createEmptyChatState();
  const ch = state.createDefaultFemaleState('A');
  ch.initialized = true;
  Object.assign(ch.profile.base, { stage, days: 0, vitality: 100, psyStress: 0, race: '人类', bodySize: 4, hipGain: 0.5, ...extra });
  chat.characters.A = ch;
  return chat;
}
const base = (chat) => chat.characters.A.profile.base;
const hours = (chat, hour) => applyToolCall(chat, { name: 'bsPassedTime', arguments: { hour } });
const record = (chat, args) => applyToolCall(chat, { name: 'bsRecordExperience', arguments: { female: 'A', action: 'prolapse', time: '今天', ...args } });
const near = (actual, expected, tolerance = 0.02) => assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} ≉ ${expected}`);

test('单纯宫压高不会脱：满宫压撑一整天仍是 0', () => {
  const chat = setup({ uterinePressure: 50 });
  hours(chat, 24);
  assert.equal(base(chat).prolapse || 0, 0);
});

test('第二产程用力：宫压 ≥ 66% 才加重，疲劳越高越快；没用力时回复', () => {
  const profile = (extra = {}) => ({ base: { stage: '第二产程', prolapse: 0, ...extra }, experience: {} });
  const push = (input) => { const p = profile(); applyProlapseTick(p, { hours: 0, strain: getPushProlapseStrain(input) }); return p.base.prolapse; };
  assert.equal(push({ hours: 2, pressureRatio: 0.6 }), 0);
  near(push({ hours: 2, pressureRatio: 1 }), 0.1, 1e-9);
  near(push({ hours: 2, pressureRatio: 1, fatigueHours: 200 }), 0.2, 1e-9);
  const resting = profile({ prolapse: 1 });
  applyProlapseTick(resting, { hours: 24 });
  near(resting.base.prolapse, 0.85, 1e-9);
});

test('自然回复：每天 0.15 × 臀部系数，臀部增长倾向越高越快', () => {
  const chat = setup({ prolapse: 1.5 });
  hours(chat, 24);
  near(base(chat).prolapse, 1.35);
  const wide = setup({ prolapse: 1.5, hipGain: 2 });
  hours(wide, 24);
  near(base(wide).prolapse, 1.5 - 0.15 * 1.75);
});

test('III 度以上不自然回复；推回到 II，托住后能继续回', () => {
  const chat = setup({ prolapse: 3.4 });
  hours(chat, 48);
  assert.equal(base(chat).prolapse, 3.4);
  assert.equal(record(chat, { prolapse: 'reduce', content: '产婆推回去' }).applied, true);
  assert.equal(base(chat).prolapse, 2.5);
  assert.equal(record(chat, { prolapse: 'reduce' }).applied, false);

  const held = setup({ prolapse: 3.4 });
  assert.equal(record(held, { prolapse: 'support', hours: 48 }).applied, true);
  hours(held, 24);
  near(base(held).prolapse, 3.1);
});

test('托住期间加重减半；修复归零后休养期加倍', () => {
  const held = setup();
  record(held, { prolapse: 'support' });
  record(held, { prolapse: 'strain_significant' });
  near(base(held).prolapse, 0.3);

  const fixed = setup({ prolapse: 3.8 });
  assert.equal(record(fixed, { prolapse: 'repair' }).applied, true);
  assert.equal(base(fixed).prolapse, 0);
  record(fixed, { prolapse: 'strain_significant' });
  near(base(fixed).prolapse, 1.2);
});

test('剧情加重照分级，经产与产后恢复更容易脱', () => {
  const chat = setup();
  record(chat, { prolapse: 'strain_significant' });
  near(base(chat).prolapse, 0.6);
  const parous = setup({}, '产后恢复');
  parous.characters.A.profile.experience.naturalBirthExperience = 3;
  record(parous, { prolapse: 'strain_slight' });
  near(base(parous).prolapse, 0.25 * 1.3 * 1.5);
});

test('工具参数检查：未知处理、hours 只给 support', () => {
  const chat = setup();
  assert.equal(record(chat, { prolapse: 'pull' }).applied, false);
  assert.equal(record(chat, { prolapse: 'repair', hours: 3 }).applied, false);
  assert.equal(record(chat, { prolapse: 'support', partner: 'B' }).applied, false);
});

test('宫脱免疫挡住加重', () => {
  const chat = setup({ uterinePressure: 50 });
  chat.characters.A.profile.immune.prolapse = true;
  hours(chat, 24);
  assert.equal(base(chat).prolapse || 0, 0);
  assert.equal(record(chat, { prolapse: 'strain_severe' }).applied, false);
});

test('剑比鞘大：明显不合起每一场加一次，同一场重插不再加', () => {
  assert.equal(getSwordProlapseStrain(1), 0);
  assert.equal(getSwordProlapseStrain(1.6), 0.1);
  assert.equal(getSwordProlapseStrain(3), 0.3);
  assert.equal(getSwordProlapseStrain(4.2), 0.6);
  assert.equal(getSwordProlapseStrain(-3), 0);
  // 抽送每小时：2.5 级起是插入那一下的一半
  assert.deepEqual([-3, 1, 1.5, 2.4, 2.5, 3.9, 4, NaN].map(getThrustProlapseStrain), [0, 0, 0.1, 0.1, 0.15, 0.15, 0.3, 0]);
  const chat = setup();
  const insert = () => applyToolCall(chat, { name: 'bsAddSperm', arguments: { female: 'A', male: '巨人甲', action: 'insert', amount: 0, race: '人类', maleBodySize: 7 } });
  const first = insert();
  assert.equal(first.applied, true);
  assert.ok(base(chat).prolapse > 0, first.message);
  const after = base(chat).prolapse;
  applyToolCall(chat, { name: 'bsAddSperm', arguments: { female: 'A', male: '巨人甲', action: 'withdraw', amount: 0 } });
  insert();
  assert.equal(base(chat).prolapse, after);
});

/** 巨人甲插着 A；gained 是 insert 那一下之后又加了多少 */
function giantSex(args = {}) {
  const chat = setup();
  const sperm = (action, extra = {}) => {
    const result = applyToolCall(chat, { name: 'bsAddSperm', arguments: { female: 'A', male: '巨人甲', race: '人类', action, amount: action === 'deposit' ? 10 : 0, ...extra } });
    assert.equal(result.applied, true, result.message);
    return result;
  };
  sperm('insert', { maleBodySize: 7, ...args });
  const start = base(chat).prolapse || 0;
  const pass = (minute) => applyToolCall(chat, { name: 'bsPassedTime', arguments: { minute } });
  return { chat, sperm, pass, gained: () => (base(chat).prolapse || 0) - start };
}

test('剑太大时照抽送时长与激烈程度加重：推进时间与回报分钟数一样，不重复算', () => {
  const hourOf = (vigor) => { const s = giantSex(vigor ? { vigor } : {}); s.sperm('deposit', { minutes: 60 }); return s.gained(); };
  const one = hourOf();
  near(one, 0.15); // 极不相称
  near(hourOf('rough'), one * 2);
  near(hourOf('gentle'), one / 2);

  // 推进 30 分钟，再回报总共 60 分钟：只补剩下的 30
  const mixed = giantSex();
  mixed.pass(30);
  near(mixed.gained(), one / 2);
  mixed.sperm('deposit', { minutes: 60 });
  near(mixed.gained(), one);
  // 射完还插着不动：不再加；拔出时重报同样的总数也不再加
  mixed.pass(30);
  mixed.sperm('withdraw', { minutes: 60 });
  near(mixed.gained(), one);

  const steps = giantSex();
  for (let i = 0; i < 50; i += 1) steps.pass(1);
  near(steps.gained(), one * 50 / 60, 0.001);
});

test('抽送：一次插入最多算 3 小时；中途变激烈只影响还没算的部分', () => {
  const long = giantSex({ vigor: 'gentle' });
  long.sperm('withdraw', { minutes: 2000 });
  near(long.gained(), 0.225);
  const change = giantSex();
  change.pass(30);
  change.sperm('deposit', { minutes: 60, vigor: 'rough' });
  near(change.gained(), 0.075 + 0.15);
});

test('抽送：体型相称、魔法消弭体型差、肛交与宫脱免疫都不加重', () => {
  for (const args of [{ maleBodySize: 4 }, { sizeBridge: true }, { channel: 'anal' }]) {
    const s = giantSex({ vigor: 'rough', ...args });
    s.pass(30);
    s.sperm('deposit', { minutes: 120 });
    assert.equal(base(s.chat).prolapse || 0, 0, JSON.stringify(args));
  }
  const immune = giantSex();
  immune.chat.characters.A.profile.immune.prolapse = true;
  immune.sperm('withdraw', { minutes: 120, vigor: 'rough' });
  assert.equal(immune.gained(), 0);
});

test('抽送加重跨过一级时写进提示', () => {
  const s = giantSex({ vigor: 'rough' });
  assert.match(s.sperm('withdraw', { minutes: 180 }).message, /子宫下垂加重到/);
  const t = giantSex({ vigor: 'rough' });
  t.pass(180);
  assert.match(t.chat.characters.A.profile.notify.secondly, /子宫下垂加重到/);
});

test('孕中期起最多显示 II；阴道娩出照胎重加重', () => {
  const profile = { base: { stage: '孕晚期', prolapse: 3.5 }, experience: {} };
  assert.equal(getProlapseGrade(profile), 2);
  assert.match(describeProlapse(profile), /生产后会掉出来/);
  profile.base.stage = '产后恢复';
  assert.equal(getProlapseGrade(profile), 3);

  const mother = { base: { stage: '第二产程', prolapse: 0 }, experience: {} };
  applyDeliveryProlapse(mother, [{ weight: 1 }, { weight: 1.5, laborRecord: { injuries: ['stuck'] } }]);
  near(mother.base.prolapse, 0.2 + 0.3 + 0.3 + 0.5);
});

test('尿池：II 度起每级少一成', () => {
  assert.equal(getProlapseUrineFactor({ base: { stage: '卵泡期', prolapse: 1.9 } }), 1);
  near(getProlapseUrineFactor({ base: { stage: '卵泡期', prolapse: 3.2 } }), 0.8, 1e-9);
  assert.equal(describeProlapse({ base: { prolapse: 0.4 } }), '');
});

test('孕早期 III 度以上：每天约扣每胎 2 点健康；II 度不扣', () => {
  const run = (prolapse) => {
    Math.random = () => 0.5;
    const chat = setup({}, '卵泡期');
    applyToolCall(chat, { name: 'bsDebugInjectPregnancy', arguments: { female: 'A', fetusCount: 1, equivalentDays: 40 } });
    base(chat).prolapse = prolapse;
    const fetus = () => chat.characters.A.profile.pregnant.fetuses[0];
    fetus().health = 50;
    hours(chat, 24);
    return { health: fetus().health, stage: base(chat).stage, notify: chat.characters.A.profile.notify.secondly || '' };
  };
  const calm = run(2.5);
  const out = run(3.2);
  assert.equal(out.stage, '孕早期');
  near(calm.health - out.health, 2, 0.05);
  assert.match(out.notify, /宫颈外露/);
});

test('第一产程：III 度慢 15%、IV 度慢 20%', () => {
  const profile = (prolapse) => ({ base: { stage: '第一产程', prolapse }, bio: { birthDifficulty: 1 }, experience: {}, pregnant: { fetuses: [{}] } });
  assert.equal(getProlapseFirstStageFactor(profile(2.9)), 1);
  const plain = resolveLaborPhaseHours(profile(0), '第一产程', '潜伏期', [{}], { fullStage: true });
  near(resolveLaborPhaseHours(profile(3.1), '第一产程', '潜伏期', [{}], { fullStage: true }) / plain, 1.15, 1e-9);
  near(resolveLaborPhaseHours(profile(4), '第一产程', '潜伏期', [{}], { fullStage: true }) / plain, 1.2, 1e-9);
  assert.match(describeProlapse(profile(3.1)), /扩张比平常慢/);
});

test('脱出外口压着尿道：III／IV 度小便少排 10／20%，孕中期起不算', () => {
  const left = (prolapse, stage) => {
    const chat = setup({ prolapse }, stage);
    chat.characters.A.profile.metabolism.urine = 100;
    applyToolCall(chat, { name: 'bsAdjustMetabolism', arguments: { female: 'A', options: { urine: 'significant_decrease' } } });
    return 100 - chat.characters.A.profile.metabolism.urine;
  };
  near(left(3) / left(0), 0.9, 1e-6);
  near(left(4) / left(2.9), 0.8, 1e-6);
  assert.equal(getProlapseUrineRetention({ base: { stage: '孕晚期', prolapse: 4 } }), 0);
  assert.match(describeProlapse({ base: { stage: '卵泡期', prolapse: 3 } }), /小便排不干净/);
});

test('系统页关掉宫脱：不加重、不回复、没有影响与文字；数值留着，重开接着算', () => {
  const s = giantSex({ vigor: 'rough' });
  s.sperm('withdraw', { minutes: 180 });
  const { profile } = s.chat.characters.A;
  const kept = profile.base.prolapse;
  assert.ok(kept >= 1);
  setProlapseEnabled(false);
  assert.equal(getProlapseGrade(profile), 0);
  assert.equal(describeProlapse(profile), '');
  assert.equal(getProlapseUrineFactor(profile), 1);
  assert.equal(getProlapseFirstStageFactor({ base: { stage: '第一产程', prolapse: 4 } }), 1);
  hours(s.chat, 48);
  applyDeliveryProlapse(profile, [{ weight: 2 }]);
  const refused = record(s.chat, { prolapse: 'strain_severe' });
  assert.equal(refused.applied, false);
  assert.match(refused.message, /系统页关闭/);
  assert.equal(base(s.chat).prolapse, kept);
  setProlapseEnabled(true);
  assert.ok(getProlapseGrade(s.chat.characters.A.profile) >= 1);
  hours(s.chat, 24);
  assert.ok(base(s.chat).prolapse < kept);
});

test('宫脱开关：预设开；getSettings 同步；关着时工具与提示词都不提', () => {
  const ctx = { chatId: 'prolapse-switch', chat: [], extensionSettings: {}, characters: [], getCurrentChatId() { return this.chatId; }, saveSettings() {}, saveSettingsDebounced() {} };
  const settings = state.getSettings(ctx);
  assert.equal(settings.prolapseEnabled, true);
  assert.equal(settings.analProlapseEnabled, true);
  const mentions = /宫脱|\bprolapse\b/;
  const text = () => JSON.stringify(getTrackerToolDefinitions(state.getSettings(ctx), {})) + buildTrackerSystemPrompt(settings.systemPrompt);
  for (const genitalDetail of [true, false]) {
    Object.assign(settings, { genitalDetail, prolapseEnabled: true, analProlapseEnabled: true });
    assert.match(text(), mentions);
    // 仅关宫脱：提示词与工具不再提宫脱，脱肛仍可用
    settings.prolapseEnabled = false;
    assert.doesNotMatch(text(), mentions);
    const careOnlyAnal = getTrackerToolDefinitions(settings, {}).find((tool) => tool.name === 'bsReproductiveCare').input_schema.properties;
    assert.ok(careOnlyAnal.target.enum.includes('analProlapse') && !careOnlyAnal.target.enum.includes('prolapse') && 'hours' in careOnlyAnal);
    // 两项都关：vigor、minutes、hours、reduce 一并隐藏
    settings.analProlapseEnabled = false;
    assert.doesNotMatch(text(), /宫脱|脱肛|prolapse|analProlapse/);
    const tools = getTrackerToolDefinitions(settings, {});
    const sperm = tools.find((tool) => tool.name === 'bsAddSperm').input_schema.properties;
    assert.equal('vigor' in sperm || 'minutes' in sperm, false);
    const care = tools.find((tool) => tool.name === 'bsReproductiveCare').input_schema.properties;
    assert.ok(care.operation.enum.includes('repair') && !care.operation.enum.includes('reduce') && !('hours' in care));
  }
  Object.assign(settings, { prolapseEnabled: true, analProlapseEnabled: true });
  state.getSettings(ctx);
});
