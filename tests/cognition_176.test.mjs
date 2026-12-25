// 1.7.6 角色认知：belief 局部更新、与真相分开、检查、护理方针、胎儿事件、bsPhysiology、主线复制。
import assert from 'node:assert/strict';
import test from 'node:test';

import * as state from '../scripts/state.js';
import { applyToolCall, applyToolCallsResult } from '../scripts/tools.js';
import { buildTrackerPayload } from '../scripts/tracker.js';
import { BELIEF_AWAY_DAYS, describeBelief } from '../scripts/cognition.js';
import { getPrenatalCareKey } from '../scripts/fetal_health.js';
import { migrateCharacters } from '../scripts/state_migration.js';
import { setDrugCatalogProvider } from '../scripts/repro_effects.js';
import { callOpenAICompatible } from '../scripts/api.js';
import { fetus, setup } from './v175_gestation_samples.mjs';

const P = (cs, name = 'A') => cs.characters[name].profile;
const run = (cs, name, args, sourceId = '') => applyToolCall(cs, { name, arguments: args, sourceId });
const know = (cs, belief, over = {}) => run(cs, 'bsRecordExperience', { female: 'A', action: 'cognition', time: '第一天', method: 'guess', content: '她这么想', ...(belief === undefined ? {} : { belief }), ...over });
const event = (cs, kind, over = {}) => run(cs, 'bsFetalEvent', { female: 'A', time: '第一天', kind, change: 'slight_increase', content: '剧情写到', ...over });
const care = (cs, target, operation, over = {}) => run(cs, 'bsReproductiveCare', { female: 'A', time: '第一天', target, operation, content: '剧情写到', ...over });
const exam = (cs, over = {}) => run(cs, 'bsReproductiveExam', { female: 'A', time: '第一天', checkup: '把脉，说是喜脉、一胎', truth: '实际三胎', ...over });
const empty = (stage = '卵泡期') => { const cs = setup([], { stage, days: 0 }); P(cs).pregnant = { fetuses: [], fetusesCount: 0 }; return cs; };
function chatOf(cs, id = 'cognition') {
  const ctx = { chatId: id, chat: [{ mes: '一', is_user: false }], name1: 'User', extensionSettings: {}, characters: [], getCurrentChatId() { return id; }, saveSettings() {}, saveSettingsDebounced() {} };
  const settings = state.getSettings(ctx);
  const chat = state.getChatState(ctx, settings);
  Object.assign(chat, { characters: cs.characters, sires: cs.sires || {}, minutesPassed: cs.minutesPassed || 0 });
  return { ctx, settings, chat };
}

test('belief 局部更新：省略不变，null 清空；没怀孕也能相信；错值整条拒绝且不留半套', () => {
  const cs = empty();
  assert.equal(know(cs, { pregnancyBelief: 'convinced', gestationDays: 40, fetusCount: 2, dueDate: '秋收后' }).applied, true);
  assert.equal(know(cs, { gestationDays: 45, dueDate: null }).applied, true);
  const { cycle_: _cycle, ...belief } = P(cs).belief;
  assert.deepEqual(belief, { pregnancyBelief: 'convinced', gestationDays: 45, fetusCount: 2 });
  const before = JSON.stringify(P(cs));
  for (const bad of [{}, [], 'x', { pregnancyBelief: '不确定' }, { fetusCount: 1.5 }, { fetusCount: -1 }, { gestationDays: 'x' }, { dueDate: '' }, { stale: true }, { cycle_: 9 },
    { fetuses: [{ id: 'b9' }] }, { fetuses: [{ embryoId: 1 }] }, { fetuses: [{ fetusIndex: 0 }] }, { fetuses: [{ remove: true }] }, { fetusCount: 3, fetuses: [{ alive: '是' }] }]) {
    assert.equal(know(cs, bad).applied, false, JSON.stringify(bad));
  }
  assert.equal(JSON.stringify(P(cs)), before);
});

test('只记纪录不附 belief 时认知不动；纪录写成什么都不推断', () => {
  const cs = setup([fetus(1)]);
  assert.equal(know(cs, undefined, { content: '她觉得自己怀孕了' }).applied, true);
  assert.equal(P(cs).belief, undefined);
  assert.equal(P(cs).cognitionRecords.length, 1);
});

test('主观胎儿：凭空、关联、改认、断开、删除；编号不外流，隐藏的胎不能关联', () => {
  const cs = setup([fetus(7), fetus(8), fetus(9, { hiddenFromCharacter: true })]);
  assert.equal(know(cs, { pregnancyBelief: 'convinced', fetuses: [{ gender: '男' }, { fetusIndex: 1, father: '甲' }] }).applied, true);
  assert.deepEqual(P(cs).belief.fetuses, [{ id: 'b1', gender: '男' }, { id: 'b2', embryoId: 8, father: '甲' }]);
  assert.equal(P(cs).pregnant.fetuses[1].selectedFather, '甲', '认定的父亲只有一份');
  assert.notEqual(P(cs).pregnant.fetuses[1].fathers, '甲', '真实胎父不变');
  run(cs, 'bsRecordExperience', { female: 'A', action: 'claim', time: '第一天', fetusIndex: 1, selectedFather: '乙', content: '她改认乙' });
  assert.equal(P(cs).belief.fetuses[1].father, '乙', '改认定时跟着改');
  assert.equal(know(cs, { fetuses: [{ id: 'b1', fetusIndex: 1 }] }).applied, false, '一胎只关联一笔');
  assert.doesNotMatch(JSON.stringify(describeBelief(P(cs))), /embryoId|cycle_|away_/);
  assert.equal(know(cs, { fetuses: [{ id: 'b2', fetusIndex: null }, { id: 'b1', remove: true }] }).applied, true);
  assert.deepEqual(P(cs).belief.fetuses.map(({ id, embryoId }) => [id, embryoId]), [['b2', undefined]]);
  assert.equal(know(cs, { fetuses: [{ fetusIndex: 5 }] }).applied, false);
});

test('主观孕龄照故事时间与她知道的倍率走；不知道孕龄不猜；离场满十四天标陈旧，重新认知才洗掉', () => {
  const cs = setup([fetus(1)], { days: 60, stage: '孕早期' });
  know(cs, { pregnancyBelief: 'convinced', gestationDays: 30, gestationSpeed: 2 });
  run(cs, 'bsPassedTime', { day: 2 });
  assert.ok(Math.abs(P(cs).belief.gestationDays - 34) < 1e-6);
  know(cs, { gestationDays: null });
  run(cs, 'bsPassedTime', { day: 2 });
  assert.equal(P(cs).belief.gestationDays, undefined);
  P(cs).base.isHere = false;
  run(cs, 'bsPassedTime', { day: BELIEF_AWAY_DAYS - 1 });
  assert.equal(P(cs).belief.stale, undefined);
  run(cs, 'bsPassedTime', { day: 1 });
  assert.equal(P(cs).belief.stale, true);
  know(cs, { cycle: '她算着日子' });
  assert.equal(P(cs).belief.stale, true, '只改周期推算不算重新看过');
  know(cs, { pregnancyBelief: 'suspected' });
  assert.equal(P(cs).belief.stale, undefined);
});

test('进月经：清周期推算与当次避孕，相信怀孕的留着标陈旧，纪录不清', () => {
  const cs = empty('黄体期');
  know(cs, { pregnancyBelief: 'convinced', cycle: '晚了几天', contraception: '以为戴了套', fertility: '觉得自己很难怀' });
  assert.equal(run(cs, 'bsSetMenstrualPhases', { female: 'A', stage: '月经期' }).applied, true);
  assert.deepEqual(P(cs).belief, { pregnancyBelief: 'convinced', fertility: '觉得自己很难怀', stale: true });
  assert.equal(P(cs).cognitionRecords.length, 1);
  assert.equal(know(cs, { pregnancyBelief: 'denied' }).applied, true);
  assert.equal(P(cs).belief.pregnancyBelief, 'denied');
  assert.ok(P(cs).cognitionRecords.some((item) => /到此为止/.test(item.content)), '旧看法封存进纪录');
});

test('分娩完：对这一胎的认知封存进纪录；检查不改认知、健康与生理', () => {
  const cs = setup([fetus(1)], { days: 280, stage: '第二产程' });
  know(cs, { pregnancyBelief: 'convinced', fetusCount: 2 });
  const before = JSON.stringify([P(cs).belief, P(cs).pregnant, P(cs).base]);
  assert.equal(exam(cs).applied, true);
  assert.equal(JSON.stringify([P(cs).belief, P(cs).pregnant, P(cs).base]), before);
  assert.deepEqual(Object.keys(P(cs).lastExam), ['female', 'time', 'checkup', 'truth']);
  exam(cs, { time: '第二天' });
  assert.equal(P(cs).lastExam.time, '第二天', '只留最近一次');
  for (const bad of [{ truth: '' }, { checkup: 1 }, { accuracy: 1 }, { female: '无此人' }]) assert.equal(exam(cs, bad).applied, false);
  assert.equal(exam(empty()).applied, true, '没怀孕也能检查');

  assert.equal(run(cs, 'bsChildbirth', { female: 'A', deliveryMethod: 'vaginal', reason: '生下来了' }).applied, true);
  assert.equal(P(cs).pregnant.fetuses.length, 0);
  assert.equal(P(cs).belief?.pregnancyBelief, undefined);
  assert.ok(P(cs).cognitionRecords.some((item) => /以为有 2 胎/.test(item.content)));
});

test('知孕与方针分开：明写方针优先，没写照认知推；假孕能设方针但不生胎儿事件；认知不因方针改变', () => {
  const cs = setup([fetus(1)]);
  const key = () => getPrenatalCareKey(P(cs).pregnant, P(cs).belief);
  assert.equal(key(), 'unaware');
  know(cs, { pregnancyBelief: 'suspected' });
  assert.equal(key(), 'normal');
  assert.equal(care(cs, 'policy', 'abusive').applied, true);
  know(cs, { pregnancyBelief: 'convinced' });
  assert.equal(key(), 'abusive');
  assert.equal(care(cs, 'policy', 'reset').applied, true);
  assert.equal(key(), 'normal');
  assert.equal(P(cs).belief.pregnancyBelief, 'convinced');
  assert.equal(care(cs, 'policy', 'normal', { degree: 'slight' }).applied, false);
  assert.equal(care(cs, 'policy', 'normal', { fetusIndex: 0 }).applied, false);
  assert.equal(care(empty(), 'policy', 'devoted').applied, false);
  const pseudo = empty('假孕期');
  assert.equal(care(pseudo, 'policy', 'devoted').applied, true);
  run(pseudo, 'bsPassedTime', { day: 10 });
  assert.equal(P(pseudo).fetalEvents?.length || 0, 0);
});

test('胎儿事件：treatment 与旧名同一类；eggTransition 不动健康；纯检查没有健康；同一件药效不重算', (t) => {
  const cs = setup([fetus(1)]);
  const health = () => P(cs).pregnant.fetuses[0].health;
  assert.equal(event(cs, 'treatment').applied, true);
  const once = health();
  assert.ok(once > 60);
  event(cs, 'checkup');
  assert.equal(health(), once, '旧名与新名共用一天一次');
  assert.equal(event(cs, 'eggTransition').applied, false, '没有转卵候选时不成立');
  const egg = setup([fetus(1, { embryoType: '胎转卵生' })], { days: 50, stage: '孕早期' });
  assert.equal(event(egg, 'eggTransition').applied, true);
  assert.equal(P(egg).pregnant.fetuses[0].health, 60);

  setDrugCatalogProvider(() => [{ name: '安胎汤', effects: [{ effect: 'amnion', level: 1, days: 3 }] }]);
  t.after(() => setDrugCatalogProvider(null));
  const drug = setup([fetus(1)]);
  assert.equal(run(drug, 'bsReproductiveIntervention', { female: 'A', drug: '安胎汤' }).applied, true);
  const before = P(drug).pregnant.fetuses[0].health;
  event(drug, 'medicine', { content: '她喝下安胎汤' });
  assert.equal(P(drug).pregnant.fetuses[0].health, before);
});

test('bsPhysiology 与旧入口结果相同；多余参数拒绝；同一来源只算一次', () => {
  const state1 = { name: '加护', gestation: 2, duration: 'timed', hours: 48 };
  const made = (name, args) => { const cs = setup([fetus(1)]); const result = run(cs, name, { female: 'A', time: '第一天', content: '神明加护', ...args }); return [result.applied, P(cs).bio.speedStates ?? P(cs).speedStates, P(cs).bio.gestationEffectiveSpeed]; };
  const next = made('bsPhysiology', { action: 'state', state: state1 });
  assert.equal(next[0], true);
  assert.deepEqual(made('bsRecordExperience', { action: 'physiology', state: state1 }), next);
  assert.equal(made('bsPhysiology', { action: 'state', state: state1, body: 'x' })[0], false);
  assert.equal(made('bsPhysiology', { action: 'state' })[0], false);
  assert.equal(made('bsPhysiology', { action: 'transform' })[0], false);
  const cs = setup([fetus(1)]);
  const args = { female: 'A', action: 'state', time: '第一天', content: '加护', state: state1 };
  assert.equal(run(cs, 'bsPhysiology', args, 'm1:0').applied, true);
  assert.equal(run(cs, 'bsPhysiology', args, 'm1:0').applied, false);
});

test('存档与快照：belief、lastExam 跟着楼层还原；v25 有明写护理的推成 convinced，系统补的不推', () => {
  const { ctx, chat } = chatOf(setup([fetus(1)]));
  know(chat, { pregnancyBelief: 'suspected' });
  const snapshot = state.recordChatStateSnapshot(ctx, chat);
  know(chat, { pregnancyBelief: 'convinced', fetusCount: 3 });
  exam(chat);
  state.restoreChatStateFromSnapshot(chat, snapshot);
  assert.equal(P(chat).belief.pregnancyBelief, 'suspected');
  assert.equal(P(chat).belief.fetusCount, undefined);
  assert.ok(!P(chat).lastExam);
  for (const [pregnant, expected] of [[{ prenatalCare: 'attentive' }, 'convinced'], [{ prenatalCare: 'normal', prenatalCareAssumed: true }, undefined], [{ prenatalCare: 'unaware' }, undefined], [{}, undefined]]) {
    const old = setup([fetus(1)], { pregnant });
    migrateCharacters(old.characters, 25);
    assert.equal(P(old).belief?.pregnancyBelief, expected, JSON.stringify(pregnant));
  }
});

test('追踪 payload 送认知与检查；离场仍送认知（要结算）但不送检查对照', () => {
  const { ctx, settings, chat } = chatOf(setup([fetus(1)]), 'payload');
  know(chat, { pregnancyBelief: 'convinced', fetuses: [{ fetusIndex: 0, gender: '男' }] });
  exam(chat);
  const view = () => buildTrackerPayload(ctx, settings, 'manual').existing_state.A.profile;
  assert.deepEqual(view().belief.fetuses, [{ id: 'b1', fetusIndex: 0, gender: '男' }]);
  assert.equal(view().lastExam.truth, '实际三胎');
  P(chat).base.isHere = false;
  assert.equal(view().belief.pregnancyBelief, 'convinced');
  assert.equal(view().lastExam, undefined);
});

test('一批里先检查、再写她相信、再治疗：各算一次，互不代替', () => {
  const { ctx, settings, chat } = chatOf(setup([fetus(1)]), 'batch');
  void settings;
  const { logs } = applyToolCallsResult(ctx, { tool_calls: [
    { name: 'bsReproductiveExam', arguments: { female: 'A', time: '一', checkup: '说是一胎', truth: '一胎' } },
    { name: 'bsRecordExperience', arguments: { female: 'A', action: 'cognition', time: '一', method: 'prenatal', content: '她信了', belief: { pregnancyBelief: 'convinced', fetusCount: 1 } } },
    { name: 'bsFetalEvent', arguments: { female: 'A', time: '一', kind: 'treatment', change: 'slight_increase', content: '顺手施了治疗术' } }] });
  assert.deepEqual(logs.map((item) => item.applied), [true, true, true], JSON.stringify(logs));
  assert.equal(P(chat).belief.fetusCount, 1);
});

test('主线复制：本轮没结算的短回复一定留；只拿掉本扩充两种区块，混排的世界书与别人的区块照留', async () => {
  const saved = globalThis.fetch;
  let body = '';
  globalThis.fetch = async (_url, options) => { body = options.body; return new Response(JSON.stringify({ choices: [{ message: { content: '{"operations":[]}' } }] }), { status: 200, headers: { 'content-type': 'application/json' } }); };
  try {
    await callOpenAICompatible({ apiUrl: 'https://relay.example/v1', apiKey: 'k', model: 'm' }, {
      recent_messages: [{ role: 'assistant', text: '旧短句', already_settled: true }, { role: 'user', text: '我看着她' }, { role: 'assistant', text: '她点头。', new_message: true }],
      mainflow_context_snapshot: { source: 'x', messages: [
        { role: 'system', content: `世界书甲：王都的历史很长。\n<bs_biotracker>\n秘密三胎\n</bs_biotracker>\n世界书乙：北境多雪。${'补充。'.repeat(60)}` },
        { role: 'user', content: `<x><world_info>设定</world_info></x>前文剧情。${'她走进屋里。'.repeat(60)}<bs_biotracker_cues>导演秘密</bs_biotracker_cues><other_ext>别的扩充</other_ext>` },
        { role: 'system', content: '<bs_biotracker_cues>只有提示</bs_biotracker_cues>' }] },
    }, 'Return JSON.');
  } finally { globalThis.fetch = saved; }
  assert.match(body, /她点头。/);
  assert.match(body, /世界书甲/);
  assert.match(body, /世界书乙/);
  assert.match(body, /别的扩充/);
  assert.doesNotMatch(body, /秘密三胎|导演秘密|只有提示/);
});
