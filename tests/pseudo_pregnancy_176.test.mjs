import assert from 'node:assert/strict';
import test, { afterEach } from 'node:test';
import { getTrackerToolDefinitions } from '../scripts/tracker.js';
import { getSettings, getChatState, createEmptyChatState, createDefaultFemaleState } from '../scripts/state.js';
import { applyToolCall, getPseudoPregnancyLimit, getStageLimit } from '../scripts/tools.js';
import { enablePooledConception } from '../scripts/pooled_reproduction.js';
import { setDrugCatalogProvider } from '../scripts/repro_effects.js';
import { drawPseudoDuration, getPseudoPregnancyChance, PSEUDO_DURATION_BANDS } from '../scripts/cognition.js';
import { describeReproductiveInterventionTool } from '../scripts/prompts/tool_definitions.js';

/** 这颗种子在第 0 轮的抽值低于 5%：只要有资格就会进假孕 */
const HIT_SEED = 'hit-32';

afterEach(() => setDrugCatalogProvider(null));
function setup(stage = '卵泡期') {
  const chat = createEmptyChatState();
  const ch = chat.characters.A = createDefaultFemaleState('A');
  ch.initialized = true;
  Object.assign(ch.profile.base, { stage, days: 0, vitality: 100, psyStress: 0 });
  return chat;
}
const profile = chat => chat.characters.A.profile;
const act = (chat, args = {}) => applyToolCall(chat, { name: 'bsReproductiveIntervention',
  arguments: { female: 'A', effect: 'phase', stage: '假孕期', ...args } });
const pass = (chat, hour) => applyToolCall(chat, { name: 'bsPassedTime', arguments: { hour } });

test('指定假孕按剧情日跨存档结算，重施重新计时，余时继续月经', () => {
  let chat = setup();
  Object.assign(profile(chat).bio, { gestationSpeciesSpeed: 30, gestationEffectiveSpeed: 30 });
  assert.equal(act(chat).applied, true);
  assert.equal(getPseudoPregnancyLimit(profile(chat)), 84);
  pass(chat, 24);
  assert.equal(act(chat, { days: 2 }).applied, true);
  chat = JSON.parse(JSON.stringify(chat));
  pass(chat, 47);
  assert.equal(profile(chat).base.stage, '假孕期');
  assert.equal(profile(chat).pregnant.fetuses.length, 0);
  assert.equal(getPseudoPregnancyLimit(profile(chat)), 2);
  chat.pseudoPregnancyEnabled = false;
  pass(chat, 2);
  assert.equal(profile(chat).base.stage, '月经期');
  assert.ok(Math.abs(profile(chat).base.days - 1/24) < 1e-6);
  assert.equal(profile(chat).pregnant.pseudoDurationDays, undefined);
});

test('关闭开关同时拦截自然触发、强制和旧调用，仍可结束', () => {
  for (const enabled of [true, false]) {
    const chat = setup('黄体期');
    chat.pseudoPregnancyEnabled = enabled;
    const p = profile(chat);
    p.base.days = getStageLimit(p, '黄体期') - 0.01;
    enablePooledConception(p.base, 0, { seed: HIT_SEED });
    p.belief = { pregnancyBelief: 'convinced', cycle_: 0 };
    pass(chat, 1);
    assert.equal(profile(chat).base.stage, enabled ? '假孕期' : '月经期');
    chat.pseudoPregnancyEnabled = false;
    assert.equal(act(chat).applied, false);
    assert.equal(applyToolCall(chat, { name: 'bsSetMenstrualPhases', arguments: { female: 'A', stage: '假孕期' } }).applied, false);
    assert.equal(act(chat, { stage: '月经期' }).applied, true);
    assert.equal(profile(chat).base.stage, '月经期');
  }
  assert.doesNotMatch(describeReproductiveInterventionTool(['phase'], false), /stage=假孕期/);
});

test('真孕、受精中、产后恢复和非法期限不可被强制假孕覆盖', () => {
  for (const stage of ['孕中期', '产后恢复', '第一产程', '黄体期']) {
    const chat = setup(stage);
    if (stage === '黄体期') profile(chat).base.fertilizationDays = 1;
    assert.equal(act(chat).applied, false);
    assert.equal(profile(chat).base.stage, stage);
  }
  for (const args of [{ days: 0 }, { days: -1 }, { days: 85 }, { days: 1.5 }, { hours: 1 }]) {
    assert.equal(act(setup(), args).applied, false);
  }
});

test('名录天数优先，禁用时整笔拒绝含假孕的复方', () => {
  setDrugCatalogProvider(() => [{ name: '幻', days: 7, effects: [{ effect: 'pill' }, { effect: 'phase', stage: '假孕期' }] }]);
  const pregnant = setup('孕中期');
  assert.equal(act(pregnant, { drug: '幻' }).applied, false);
  assert.equal(profile(pregnant).base.reproEffects?.length || 0, 0);
  const chat = setup();
  chat.pseudoPregnancyEnabled = false;
  assert.equal(act(chat, { drug: '幻' }).applied, false);
  assert.equal(profile(chat).base.reproEffects?.length || 0, 0);
  chat.pseudoPregnancyEnabled = true;
  assert.equal(act(chat, { drug: '幻', days: 2 }).applied, true);
  assert.equal(getPseudoPregnancyLimit(profile(chat)), 7);
  assert.equal(act(chat, { stage: '月经期' }).applied, true);
  assert.equal(profile(chat).pregnant.pseudoDurationDays, undefined);
});

test('系统页假孕与伴孕独立控制，工具说明、执行和读档同步', () => {
  const ctx = { chatId: 'pseudo-switch', chat: [], name1: 'User', extensionSettings: {}, characters: [],
    getCurrentChatId() { return this.chatId; }, saveSettings() {}, saveSettingsDebounced() {} };
  const settings = getSettings(ctx);
  assert.equal(settings.pseudoPregnancyEnabled, true);
  for (const pseudo of [false, true]) for (const companion of [false, true]) {
    Object.assign(settings, { pseudoPregnancyEnabled: pseudo, couvadeEnabled: companion });
    const chat = getChatState(ctx, settings);
    chat.characters.A = setup().characters.A;
    assert.equal(chat.couvadeEnabled !== false, companion);
    const tool = getTrackerToolDefinitions(settings, chat.characters).find(t => t.name === 'bsReproductiveIntervention');
    assert.equal(tool.description.includes('stage=假孕期'), pseudo);
    assert.equal(act(chat).applied, pseudo);
    assert.equal(Object.keys(chat).includes('pseudoPregnancyEnabled'), false);
  }
});

// ---- 自然假孕与认知 ----
const know = (chat, belief, over = {}) => applyToolCall(chat, { name: 'bsRecordExperience', arguments: { female: 'A', action: 'cognition', time: '一', method: 'guess', content: '她这么想', belief, ...over } });
const days = (chat, day) => applyToolCall(chat, { name: 'bsPassedTime', arguments: { day } });
/** 停在黄体期末尾，再过一小时就到该来月经的时候 */
function atEdge(seed = HIT_SEED) {
  const chat = setup('黄体期');
  const p = profile(chat);
  p.base.days = getStageLimit(p, '黄体期') - 0.01;
  enablePooledConception(p.base, 0, { seed });
  return chat;
}

test('自然假孕机率：怀疑 5%、相信 15%；欲求、掌控、情压、近期性接触各自加成，最高 30%；没有新认知就是 0', () => {
  const chance = (belief, { constant, ...options } = {}) => Math.round(getPseudoPregnancyChance({ cognitionCycle: 2, belief: belief && { cycle_: 2, ...belief }, psychology: constant ? { enabled: true, constant } : undefined }, options) * 100);
  const suspected = { pregnancyBelief: 'suspected' }, convinced = { pregnancyBelief: 'convinced' };
  assert.equal(chance(null), 0);
  assert.equal(chance({ pregnancyBelief: 'denied' }), 0);
  assert.equal(chance({ ...convinced, cycle_: 1 }), 0, '上一轮的信念不算');
  assert.equal(chance({ ...convinced, stale: true }), 0);
  assert.equal(chance(suspected), 5);
  assert.equal(chance(convinced), 15);
  for (const [desire, plus] of [[50, 0], [51, 3], [75, 3], [76, 6]]) assert.equal(chance(suspected, { constant: { conceptionDesire: desire } }), 5 + plus);
  for (const [mastery, plus] of [[25, 3], [26, 0]]) assert.equal(chance(suspected, { constant: { mastery: mastery } }), 5 + plus);
  for (const [stressRatio, plus] of [[0.69, 0], [0.7, 3], [0.9, 6]]) assert.equal(chance(suspected, { stressRatio }), 5 + plus);
  assert.equal(chance(suspected, { recentSex: true }), 7);
  assert.equal(chance(convinced, { constant: { conceptionDesire: 90, mastery: 0 }, stressRatio: 1, recentSex: true }), 30);
});

test('假孕天数：四段 40／35／20／5%，都是整天且落在段内', () => {
  const count = [0, 0, 0, 0];
  for (let i = 0; i < 200; i += 1) for (let j = 0; j < 20; j += 1) {
    const value = drawPseudoDuration((i + 0.5) / 200, (j + 0.5) / 20);
    const band = PSEUDO_DURATION_BANDS.findIndex(([min, max]) => value >= min && value <= max);
    assert.ok(Number.isInteger(value) && band >= 0);
    count[band] += 1;
  }
  assert.deepEqual(count.map((value) => value / 4000), [0.4, 0.35, 0.2, 0.05]);
  assert.equal(drawPseudoDuration(0, 0), 7);
  assert.equal(drawPseudoDuration(0.999999, 0.999999), 84);
});

test('每轮只抽一次：没中就用掉资格；同一颗种子读档重来、时间拆开推都一样', () => {
  let hit = 0;
  for (let i = 0; i < 400; i += 1) {
    const chat = atEdge(`s${i}`);
    profile(chat).belief = { pregnancyBelief: 'convinced', cycle_: 0 };
    const again = JSON.parse(JSON.stringify(chat));
    pass(chat, 6);
    for (let step = 0; step < 6; step += 1) pass(again, 1);
    assert.deepEqual([profile(again).base.stage, getPseudoPregnancyLimit(profile(again))], [profile(chat).base.stage, getPseudoPregnancyLimit(profile(chat))]);
    assert.equal(profile(chat).belief.cycle_, undefined);
    if (profile(chat).base.stage === '假孕期') hit += 1;
    else assert.equal(profile(chat).belief.stale, true, '来了月经，旧信念标陈旧');
  }
  assert.ok(hit / 400 > 0.09 && hit / 400 < 0.22, String(hit / 400));
});

test('明确否认：照假孕自己的天数往后最多三天，不看停在 0 的周期天数；有小数时取整天、不超过三天；药物指定的不缩短', () => {
  for (const [spent, expected] of [[12, 15], [12.5, 15], [0.25, 3]]) {
    const chat = atEdge();
    know(chat, { pregnancyBelief: 'convinced' });
    pass(chat, 1);
    assert.equal(profile(chat).base.stage, '假孕期');
    Object.assign(profile(chat).pregnant, { pseudoDurationDays: 60, pregnantDays: spent, effectivePregnantDays: spent });
    assert.equal(profile(chat).base.days < 1, true);
    assert.equal(know(chat, { pregnancyBelief: 'suspected' }).applied, true);
    assert.equal(getPseudoPregnancyLimit(profile(chat)), 60, '怀疑不缩短');
    assert.equal(know(chat, { pregnancyBelief: 'denied' }).applied, true);
    assert.equal(getPseudoPregnancyLimit(profile(chat)), expected, `${spent}`);
    days(chat, 2);
    assert.equal(profile(chat).base.stage, '假孕期');
    days(chat, 2);
    assert.equal(profile(chat).base.stage, '月经期');
  }
  const near = atEdge();
  know(near, { pregnancyBelief: 'convinced' });
  pass(near, 1);
  Object.assign(profile(near).pregnant, { pseudoDurationDays: 13, pregnantDays: 12, effectivePregnantDays: 12 });
  know(near, { pregnancyBelief: 'denied' });
  assert.equal(getPseudoPregnancyLimit(profile(near)), 13, '本来就快结束的不延长');

  const forced = setup();
  assert.equal(act(forced, { days: 40 }).applied, true);
  know(forced, { pregnancyBelief: 'denied' });
  assert.equal(getPseudoPregnancyLimit(profile(forced)), 40);
});
