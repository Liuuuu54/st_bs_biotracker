// 1.7.6 视角投影：审核点出的四项漏洞、切换与旧快照、角色视角不说破真相。走真实引擎，不只测纯函数。
import assert from 'node:assert/strict';
import test from 'node:test';

import * as state from '../scripts/state.js';
import { applyToolCall, updateNarrativeCues } from '../scripts/tools.js';
import { buildMainFlowCuePrompt, buildMainFlowPrompt } from '../scripts/tracker.js';
import { PERCEIVED_RESTRICTION, projectNarrativeCues } from '../scripts/perspective.js';
import { fetus, setup } from './v175_gestation_samples.mjs';

const P = (cs) => cs.characters.A.profile;
const run = (cs, name, args) => applyToolCall(cs, { name, arguments: args });
function chatOf(cs, id) {
  const ctx = { chatId: id, chat: [{ mes: '一', is_user: false }], name1: 'User', extensionSettings: {}, characters: [], getCurrentChatId() { return id; }, saveSettings() {}, saveSettingsDebounced() {} };
  const settings = state.getSettings(ctx);
  const chat = state.getChatState(ctx, settings);
  Object.assign(chat, { characters: cs.characters, sires: cs.sires || {}, couvade: cs.couvade, narrativeCues: cs.narrativeCues || [], minutesPassed: cs.minutesPassed || 0 });
  const send = (perspective) => { settings.narrativePerspective = perspective; return `${buildMainFlowPrompt(ctx, settings)}\n${buildMainFlowCuePrompt(ctx, settings)}`; };
  return { ctx, settings, chat, send };
}

test('胚前期失去妊娠：照事件前的认知写，不把看得到的出血一律当成月经', () => {
  const lose = (belief) => {
    const cs = setup([fetus(1)], { days: 10, stage: '胚前期' });
    if (belief) P(cs).belief = { pregnancyBelief: belief };
    // 毒物在胚前期全有或全无：一天一次，做到这一胎停止发育为止
    for (let day = 0; day < 4 && P(cs).base.stage === '胚前期'; day += 1) {
      const random = Math.random;
      Math.random = () => 0;
      try { run(cs, 'bsFetalEvent', { female: 'A', time: `第${day}天`, kind: 'substance', change: 'severe_increase', content: '误服毒草' }); } finally { Math.random = random; }
      if (P(cs).base.stage === '胚前期') run(cs, 'bsPassedTime', { day: 1 });
    }
    assert.equal(P(cs).base.stage, '月经期');
    updateNarrativeCues(cs, 1);
    return cs.narrativeCues.join('\n');
  };
  const known = lose('convinced'), unaware = lose('unaware');
  assert.match(known, /A下身出血.*她认为自己怀孕，但还没有人告诉她流产/);
  assert.doesNotMatch(known, /月经来了/);
  assert.match(lose('suspected'), /系统事实：早期流产/);
  assert.match(unaware, /A的月经来了/);
});

test('她只认一胎、实际三胎：提示与限制不拿第几胎当成她知道的；角色视角完全不出现胎序', () => {
  const seen = { 胎动: 0, 限制: 0, 刚刚发生: 0 };
  for (let start = 0; start < 12; start += 1) {
    const cs = setup([fetus(1), fetus(2), fetus(3)], { days: 230 + start * 6 });
    P(cs).belief = { pregnancyBelief: 'convinced', fetusCount: 1 };
    for (let floor = 1; floor < 14; floor += 1) {
      run(cs, 'bsPassedTime', { hour: 20 });
      updateNarrativeCues(cs, floor);
      for (const line of projectNarrativeCues(cs, 'gm').filter((item) => /第\s*\d\s*胎|老[大二三]|\d胎/.test(item))) {
        assert.match(line, /系统事实，她(?:以为有 1 胎|不一定知道有几胎)/);
        seen[line.split('：')[0]] += 1;
      }
      const character = projectNarrativeCues(cs, 'character');
      assert.doesNotMatch(character.join('\n').replace(PERCEIVED_RESTRICTION, ''), /第\s*\d\s*胎|老[大二三]|\d胎|宫缩|产程/);
      assert.ok(character.includes(PERCEIVED_RESTRICTION));
    }
  }
  assert.ok(seen.胎动 && seen.限制 && seen.刚刚发生, JSON.stringify(seen));
});

test('相信怀孕的假孕：不写成「她不知道自己怀孕」；角色视角不出现假孕', () => {
  const cs = setup([], { stage: '卵泡期', days: 0 });
  P(cs).pregnant = { fetuses: [], fetusesCount: 0 };
  assert.equal(run(cs, 'bsReproductiveIntervention', { female: 'A', effect: 'phase', stage: '假孕期', days: 60 }).applied, true);
  P(cs).belief = { pregnancyBelief: 'convinced', fetusCount: 1 };
  const { chat, send } = chatOf(cs, 'pseudo');
  for (let floor = 1; floor < 10; floor += 1) { run(chat, 'bsPassedTime', { day: 3 }); updateNarrativeCues(chat, floor); }
  assert.equal(P(chat).base.stage, '假孕期');
  assert.doesNotMatch(send('gm'), /A[^。\n]{0,8}不知道自己怀孕/);
  const text = send('character');
  assert.doesNotMatch(text.slice(text.indexOf('[当前已注册角色状态]'), text.indexOf('</bs_biotracker>')), /假孕|pseudo/);
  assert.doesNotMatch(projectNarrativeCues(chat, 'character').join('\n'), /假孕|pseudo/);
});

test('旧快照与切视角：同一批存好的全知提示，送出时才过滤；不认得的旧句子沾到真相就整行拿掉，存档不变', () => {
  const cs = setup([fetus(1), fetus(2)]);
  P(cs).belief = { pregnancyBelief: 'unaware' };
  cs.narrativeCues = ['刚刚发生：A破水了（第2胎）', '胎动：A腹中的老二踢了一脚', '步调：A的妊娠走得比平常快（秘法「加速孕育」，3 倍）', '限制：A还没破水，不要写破水', '旧版不认得的句子：A的双胞胎长得很好', 'A正忍着尿意，很难受了'];
  const { ctx, chat, send } = chatOf(cs, 'old-cues');
  const snapshot = state.recordChatStateSnapshot(ctx, chat);
  const stored = JSON.stringify(chat.narrativeCues);
  for (let i = 0; i < 2; i += 1) {
    const text = send('character');
    assert.doesNotMatch(text, /第2胎|老二|加速孕育|3 倍|双胞胎/);
    assert.match(text, /A正忍着尿意/);
    assert.match(text, /涌出一股温热的水/);
    assert.match(send('gm'), /第2胎/);
    state.restoreChatStateFromSnapshot(chat, snapshot);
  }
  assert.equal(JSON.stringify(chat.narrativeCues), stored);
});

test('背着她做的检查：角色视角两条路径都不出现；全知视角给旁白对照', () => {
  const { chat, send } = chatOf(setup([fetus(1), fetus(2), fetus(3)]), 'secret');
  assert.equal(run(chat, 'bsReproductiveExam', { female: 'A', time: '夜里', checkup: '趁她昏睡把脉，只告诉丈夫', truth: '实际三胎的秘密' }).applied, true);
  assert.match(send('gm'), /实际三胎的秘密/);
  assert.doesNotMatch(send('character'), /昏睡把脉|三胎的秘密|lastExam"/);
});

test('走真实引擎一路到生完：角色视角每一楼的状态与提示都没有真实胎父、胎数栏位或阶段名', () => {
  const cs = setup([fetus(1, { fathers: '秘密生父' }), fetus(2, { fathers: '秘密生父' })], { days: 262 });
  P(cs).belief = { pregnancyBelief: 'convinced', fetusCount: 1 };
  const { chat, send } = chatOf(cs, 'walk');
  for (let floor = 1; floor <= 40; floor += 1) {
    run(chat, 'bsPassedTime', { hour: 18 });
    updateNarrativeCues(chat, floor);
    const text = send('character');
    const data = text.slice(text.indexOf('[当前已注册角色状态]'));
    assert.doesNotMatch(data, /秘密生父|"fetusesCount"|"fetuses":\[\{"(?!id)[^\]]*embryoId|"stage":"|第一产程|第二产程|产兆前驱|第 ?2 ?胎/, `第 ${floor} 楼`);
  }
});
