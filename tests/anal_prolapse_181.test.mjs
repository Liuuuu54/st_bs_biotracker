// 脱肛与肛裂（1.8.1）：来源、回复、排便影响、共用开口、处置、开关与提示词
import assert from 'node:assert/strict';
import test, { afterEach } from 'node:test';

import * as state from '../scripts/state.js';
import { addAnalFissure, addAnalProlapse, applyAnalProlapseTick, applyDeliveryAnalProlapse, describeAnalProlapse, getAnalHoldFactor, getAnalProlapseGrade, getAnalProlapseValue, getAnalPushStrain, getAnalStoolRetention, hasAnalFissure, listAnalSymptomBadges, setAnalProlapseEnabled } from '../scripts/anal_prolapse.js';
import { describeProlapse, setProlapseEnabled } from '../scripts/prolapse.js';
import { normalizeSireRecord } from '../scripts/sires.js';
import { applyToolCall, getHoldMinutes, listActiveSymptomBadges } from '../scripts/tools.js';
import { buildTrackerPayload, getTrackerToolDefinitions } from '../scripts/tracker.js';

const REAL_RANDOM = Math.random;
afterEach(() => { Math.random = REAL_RANDOM; setProlapseEnabled(true); setAnalProlapseEnabled(true); });
const near = (a, b, tolerance = 1e-6) => assert.ok(Math.abs(a - b) <= tolerance, `${a} ≉ ${b}`);
function setup(extra = {}, stage = '卵泡期') {
  const chat = state.createEmptyChatState();
  const ch = state.createDefaultFemaleState('A');
  ch.initialized = true;
  Object.assign(ch.profile.base, { stage, days: 0, vitality: 100, psyStress: 0, race: '人类', bodySize: 4, isHere: true, age: 25, ...extra });
  chat.characters.A = ch;
  return chat;
}
const P = (chat) => chat.characters.A.profile;
const pass = (chat, hour) => applyToolCall(chat, { name: 'bsPassedTime', arguments: { hour } });
const sperm = (chat, args) => {
  const result = applyToolCall(chat, { name: 'bsAddSperm', arguments: { female: 'A', male: '巨人', race: '人类', amount: 0, action: 'insert', channel: 'anal', maleBodySize: 7, ...args } });
  assert.equal(result.applied, true, result.message);
  return result;
};
const care = (chat, operation, extra = {}) => applyToolCall(chat, { name: 'bsReproductiveCare', arguments: { female: 'A', time: '今日', target: 'analProlapse', operation, content: '处理', ...extra } });
const profile = (extra = {}, more = {}) => ({ base: { race: '人类', stage: '卵泡期', ...extra }, experience: {}, ...more });

test('自然回复：每天 0.15，孕晚期只剩四分之一，III 度起要托住', () => {
  const tick = (extra, days = 1) => { const p = profile(extra); applyAnalProlapseTick(p, { hours: days * 24, now: days * 1440 }); return getAnalProlapseValue(p); };
  near(tick({ analProlapse: 1 }), 0.85);
  near(tick({ analProlapse: 1, stage: '孕晚期' }), 0.9625);
  assert.equal(tick({ analProlapse: 3.2 }), 3.2);
  near(tick({ analProlapse: 3.2, analProlapseSupportUntil: 99999 }), 2.9);
  assert.equal(tick({ analProlapse: 0.1 }), 0);
});

test('便秘：慢慢加重、不回复，再久也只到 II 度；切成几段都一样', () => {
  const run = (days, step, severity = 0.5) => {
    const p = profile({ stage: '孕中期' });
    for (let h = step; h <= days * 24; h += step) applyAnalProlapseTick(p, { hours: step, now: h * 60, constipation: severity });
    return getAnalProlapseValue(p);
  };
  near(run(7, 24), 1.575);
  near(run(7, 1), run(7, 168), 1e-4);
  assert.equal(run(300, 24, 0.9), 2.9);
  const severe = profile({ analProlapse: 3.5 });
  applyAnalProlapseTick(severe, { hours: 24, now: 1440, constipation: 0.9 });
  assert.equal(getAnalProlapseValue(severe), 3.5, '已经更重的不会被压回上限');
});

test('排不干净不会算成便秘：没有便秘症状时脱肛只会回复', () => {
  const chat = setup({ analProlapse: 2.5 });
  pass(chat, 24 * 5);
  assert.ok(getAnalProlapseValue(P(chat)) < 2);
});

test('排便：II 度起与肛裂只清得掉一部分，但一定排得出来；没事的不变', () => {
  const left = (extra) => {
    const chat = setup(extra);
    chat.minutesPassed = 1000;
    P(chat).metabolism.stool = 100;
    const result = applyToolCall(chat, { name: 'bsAdjustMetabolism', arguments: { female: 'A', options: { stool: 'significant_decrease' } } });
    assert.equal(result.applied, true, result.message);
    return { stool: P(chat).metabolism.stool, stress: P(chat).base.psyStress, message: result.message };
  };
  const plain = left({});
  assert.equal(left({ analProlapse: 1.5 }).stool, plain.stool);
  const four = left({ analProlapse: 4, analFissureUntil: 9999 });
  assert.ok(left({ analProlapse: 2 }).stool > plain.stool);
  assert.ok(four.stool > plain.stool && four.stool < 100);
  near(100 - four.stool, (100 - plain.stool) * 0.6, 0.01);
  assert.ok(four.stress > plain.stress);
  assert.match(four.message, /排便时会疼/);
  assert.doesNotMatch(plain.message, /排便时会疼/);
  near(getAnalStoolRetention(profile({ analProlapse: 3 })), 0.2);
});

test('憋大便：III 度起每级少 15%', () => {
  const minutes = (value) => getHoldMinutes(P(setup({ analProlapse: value })), 'stool', 0);
  assert.equal(minutes(2.9), minutes(0));
  near(minutes(4) / minutes(0), 0.7, 0.01);
  assert.equal(getAnalHoldFactor(profile({ analProlapse: 3 })), 0.85);
});

test('剑太大的肛交：加脱肛与肛裂，不加宫脱；体型相称的不加', () => {
  const chat = setup();
  assert.match(sperm(chat, { vigor: 'rough' }).message, /撑裂/);
  const first = getAnalProlapseValue(P(chat));
  assert.ok(first > 0);
  assert.equal(hasAnalFissure(P(chat), 0), true);
  pass(chat, 1);
  assert.ok(getAnalProlapseValue(P(chat)) > first, '抽送继续加重');
  assert.equal(P(chat).base.prolapse || 0, 0);
  const fit = setup();
  sperm(fit, { maleBodySize: 4 });
  pass(fit, 1);
  assert.equal(getAnalProlapseValue(P(fit)), 0);
  assert.equal(hasAnalFissure(P(fit), 60), false);
});

test('抽送分钟：推进过的不重复算，拔出时补上没算到的', () => {
  const stepped = setup(); sperm(stepped); pass(stepped, 1); sperm(stepped, { action: 'withdraw', minutes: 60 });
  const reported = setup(); sperm(reported); sperm(reported, { action: 'withdraw', minutes: 60 });
  near(getAnalProlapseValue(P(stepped)), getAnalProlapseValue(P(reported)), 0.02);
  near(getAnalProlapseValue(P(reported)), 0.45, 0.001);
});

test('锁住硬拔与双剑：肛门记裂伤，双剑两边都加', () => {
  const chat = setup();
  chat.sires = { 狼: normalizeSireRecord({ race: '人类', swordLock: true, swordTwin: true }) };
  const call = (args) => sperm(chat, { male: '狼', channel: 'both', maleBodySize: undefined, ...args });
  call({}); call({ action: 'deposit', amount: 10 }); call({ action: 'withdraw', forced: true });
  near(getAnalProlapseValue(P(chat)), 0.3);
  assert.ok(P(chat).base.prolapse > 0);
  assert.equal(hasAnalFissure(P(chat), 9 * 1440), true);
  assert.equal(hasAnalFissure(P(chat), 11 * 1440), false);
});

test('肛裂：到期消退；便秘期间不愈合', () => {
  const heal = (constipation) => {
    const p = profile();
    addAnalFissure(p, 7, 0);
    for (let day = 1; day <= 8; day += 1) applyAnalProlapseTick(p, { hours: 24, now: day * 1440, constipation });
    return p.base.analFissureUntil;
  };
  assert.equal(heal(0), undefined);
  assert.equal(heal(0.5), 15 * 1440);
});

test('腹泻：便意积得快、憋不久、肛裂不愈合，但不加重脱肛', () => {
  const chat = setup({}, '孕中期');
  const calm = getHoldMinutes(P(chat), 'stool', 0);
  P(chat).pregnant.acceleration = { key: 'stool', severity: 0.4 };
  near(getHoldMinutes(P(chat), 'stool', 0) / calm, 1 / 1.4, 0.01);
  assert.deepEqual(listActiveSymptomBadges(P(chat)).map((badge) => [badge.id, badge.shortLabel]), [['acceleration:stool', '腹泻']]);
  const p = profile({ analProlapse: 1 });
  addAnalFissure(p, 7, 0);
  applyAnalProlapseTick(p, { hours: 24, now: 1440, irritated: true });
  assert.equal(p.base.analFissureUntil, 8 * 1440);
  near(getAnalProlapseValue(p), 0.85);
});

test('分娩：每胎照胎重加，用力分一半，产次多的更容易；宫脱免疫一起挡', () => {
  const p = profile();
  applyDeliveryAnalProlapse(p, [{ weight: 1 }, { weight: 1.5 }]);
  near(getAnalProlapseValue(p), 1.5);
  const veteran = profile({}, { experience: { naturalBirthExperience: 5 } });
  near(getAnalPushStrain(veteran, 0.2, null), 0.15);
  const immune = profile({}, { immune: { prolapse: true } });
  applyDeliveryAnalProlapse(immune, [{ weight: 3 }]);
  assert.equal(getAnalProlapseValue(immune), 0);
  assert.equal(addAnalFissure(immune, 7), false);
});

test('共用开口：只算宫脱，存着的脱肛不动；换回独立接着算；便秘小量加进宫脱', () => {
  const chat = setup({ outletLayout: 'cloaca', analProlapse: 2.2 });
  sperm(chat, {});
  pass(chat, 1);
  assert.equal(P(chat).base.analProlapse, 2.2);
  assert.ok(P(chat).base.prolapse > 0);
  assert.equal(describeAnalProlapse(P(chat), 0), '');
  assert.match(describeProlapse(profile({ outletLayout: 'cloaca', prolapse: 1 })), /^泄殖腔脱垂/);
  assert.match(describeProlapse(profile({ outletLayout: 'anal', prolapse: 1 })), /^产道从肛门脱出/);
  assert.match(describeProlapse(profile({ prolapse: 1 })), /^I 度/);
  assert.equal(care(chat, 'strain_slight').applied, true);
  assert.equal(P(chat).base.analProlapse, 2.2);
  delete P(chat).base.outletLayout;
  assert.equal(getAnalProlapseGrade(P(chat)), 2);
  const constipated = setup({ outletLayout: 'cloaca' });
  P(constipated).pregnant.blockage = { key: 'stool', severity: 0.9 };
  const control = setup({ outletLayout: 'cloaca', prolapse: 1 });
  P(constipated).base.prolapse = 1;
  pass(constipated, 1); pass(control, 1);
  assert.ok(P(constipated).base.prolapse > P(control).base.prolapse);
});

test('处置：推回、托住、修复与拒绝', () => {
  const chat = setup({ analProlapse: 4, analFissureUntil: 9999 });
  assert.match(care(chat, 'reduce').message, /推不回去/);
  assert.equal(care(chat, 'support', { hours: 24 * 3 }).applied, true);
  pass(chat, 24);
  assert.equal(getAnalProlapseGrade(P(chat)), 3);
  assert.equal(care(chat, 'reduce').applied, true);
  assert.equal(P(chat).base.analProlapse, 2.5);
  assert.equal(care(chat, 'reduce').applied, false);
  assert.equal(care(chat, 'repair').applied, true);
  assert.equal(describeAnalProlapse(P(chat), chat.minutesPassed), '修复后休养中，容易再脱');
  assert.equal(care(chat, 'strain_slight', { degree: 'severe' }).applied, false, '轻重矛盾');
  assert.equal(care(chat, 'support', { hours: 0 }).applied, false);
  assert.equal(P(chat).base.analProlapse, undefined);
  assert.equal(care(chat, 'strain_severe').applied, true);
  assert.equal(getAnalProlapseGrade(P(chat)), 2, '休养中加倍');
});

test('处置：多带的 degree、fetusIndex、hours 不影响意思就忽略，脱肛与宫脱相同', () => {
  const extra = { degree: 'severe', fetusIndex: 0, hours: 5 };
  const chat = setup({ analProlapse: 2.5, analFissureUntil: 99999, prolapse: 3.2 });
  assert.equal(care(chat, 'repair', extra).applied, true);
  assert.equal(P(chat).base.analProlapse, undefined);
  assert.equal(P(chat).base.analFissureUntil, undefined);
  const uterine = (operation, more) => applyToolCall(chat, { name: 'bsReproductiveCare',
    arguments: { female: 'A', time: '今日', content: '剧情处置', target: 'prolapse', operation, ...more } });
  assert.equal(uterine('reduce', extra).applied, true);
  assert.equal(uterine('support', { ...extra, hours: 48 }).applied, true);
  assert.equal(P(chat).base.prolapseSupportUntil, (chat.minutesPassed || 0) + 48 * 60, 'support 的 hours 照用');
  assert.equal(uterine('repair', extra).applied, true);
  assert.equal(P(chat).base.prolapse, 0);
  assert.equal(uterine('strain_severe', { degree: 'severe' }).applied, true);
  assert.equal(uterine('strain_severe', { degree: 'slight' }).applied, false);
});

test('关掉脱肛开关：独立于宫脱；不加重、不回复、没影响，数值留着', () => {
  const p = profile({ analProlapse: 3, prolapse: 2.2 });
  setAnalProlapseEnabled(false);
  addAnalProlapse(p, 1);
  applyAnalProlapseTick(p, { hours: 240, now: 14400, constipation: 0.9 });
  assert.deepEqual([p.base.analProlapse, getAnalStoolRetention(p), getAnalHoldFactor(p), describeAnalProlapse(p)], [3, 0, 1, '']);
  assert.match(describeProlapse(p), /II 度/, '只关脱肛不影响宫脱');
  setAnalProlapseEnabled(true);
  setProlapseEnabled(false);
  assert.equal(getAnalProlapseGrade(p), 3, '只关宫脱不影响脱肛');
  assert.match(describeAnalProlapse(p), /III 度/);
  setProlapseEnabled(true);
  assert.equal(getAnalProlapseGrade(p), 3);
});

test('提示词与小标：只送文字，原始栏位不外流；离场也不送数字', () => {
  const chat = setup({ analProlapse: 2.3, analFissureUntil: 9999, analProlapseSupportUntil: 9999 });
  const ctx = {
    chatId: 'anal-chat', characters: [], chat: [{ name: '用户', is_user: true, mes: '……' }], name1: '用户', name2: 'A',
    extensionSettings: { bs_biotracker: { enabled: true, genitalDetail: false, chatStates: { 'anal-chat': chat } } }, saveSettingsDebounced() {},
  };
  globalThis.SillyTavern = { getContext: () => ctx };
  const sent = () => buildTrackerPayload(ctx, state.getSettings(ctx)).existing_state.A.profile.base;
  assert.match(sent().analProlapse, /II 度.*肛裂.*护理托住/);
  assert.equal(sent().analFissureUntil, undefined);
  const [badge] = listAnalSymptomBadges(P(chat), 0);
  assert.equal(badge.shortLabel, '痔疮·肛裂');
  assert.deepEqual(listAnalSymptomBadges(profile()), []);
  P(chat).base.isHere = false;
  assert.notEqual(typeof sent().analProlapse, 'number');
  assert.equal(sent().analProlapseSupportUntil, undefined);
  const enums = (settings) => getTrackerToolDefinitions(settings, {}).find((tool) => tool.name === 'bsReproductiveCare').input_schema.properties.target.enum;
  assert.ok(enums({}).includes('analProlapse'));
  assert.equal(enums({ analProlapseEnabled: false }).includes('analProlapse'), false);
  assert.ok(enums({ analProlapseEnabled: false }).includes('prolapse'));
  assert.ok(enums({ prolapseEnabled: false }).includes('analProlapse'));
  assert.equal(enums({ prolapseEnabled: false, analProlapseEnabled: false }).includes('analProlapse'), false);
  const analOffText = JSON.stringify(getTrackerToolDefinitions({ genitalDetail: true, prolapseEnabled: true, analProlapseEnabled: false }, {}));
  assert.doesNotMatch(analOffText, /脱肛|analProlapse/);
});
