// 1.6.2 叙事导演：镜头外自理、忍着、撑到极限的系统事件、撑多久、叙事提示（冷却、在场、合成）与描写密度。
import assert from 'node:assert/strict';
import test from 'node:test';

import * as state from '../scripts/state.js';
import {
  applyToolCall, applyToolCallsResult, getHoldMinutes, setNeedHolding, setRoutineFetalEventsEnabled, syncNeedTotals, updateNarrativeCues,
} from '../scripts/tools.js';
import { migrateCharacters } from '../scripts/state_migration.js';
import { buildMainFlowCueBlock, buildMainFlowStatePrompt } from '../scripts/prompts/rules.js';

setRoutineFetalEventsEnabled(false);

function chat(density = 'balanced') {
  const chatState = state.createEmptyChatState();
  chatState.narrativeDensity = density;
  return chatState;
}

function add(chatState, name, { stage = '卵泡期', metabolism = {}, base = {}, pregnant = null } = {}) {
  const ch = state.createDefaultFemaleState(name);
  ch.initialized = true;
  Object.assign(ch.profile.base, { stage, days: 0, age: 24, race: '人类', ...base });
  ch.profile.metabolism = { ...ch.profile.metabolism, urine: 0, stool: 0, food: 0, thirst: 0, sleep: 0, milk: 0, odor: 0, companionship: 0, ...metabolism };
  if (pregnant) ch.profile.pregnant = { ...ch.profile.pregnant, ...pregnant };
  syncNeedTotals(ch.profile);
  chatState.characters[name] = ch;
  return ch;
}

const P = (chatState, name = 'A') => chatState.characters[name].profile;
const M = (chatState, name = 'A') => P(chatState, name).metabolism;
const pass = (chatState, args) => applyToolCall(chatState, { name: 'bsPassedTime', arguments: args });

test('镜头外自理：一般档到「高」就去，推进 8 小时尿意不会停在高以上；沉浸不处理', () => {
  const balanced = chat('balanced');
  add(balanced, 'A');
  pass(balanced, { hour: 8 });
  assert.ok(M(balanced).urine < 75, `平衡 ${M(balanced).urine}`);
  assert.ok(M(balanced).selfCareCount >= 1);

  const immersive = chat('immersive');
  add(immersive, 'A');
  pass(immersive, { hour: 8 });
  assert.ok(M(immersive).urine >= 99, `沉浸 ${M(immersive).urine}`);
  assert.equal(M(immersive).selfCareCount, undefined);
});

test('自理档位：勤快到「中」、拖延到「满」才去；上厕所尿便一起解', () => {
  const run = (level) => {
    const chatState = chat();
    add(chatState, 'A', { base: { selfCareLevel: level }, metabolism: { stool: 40 } });
    pass(chatState, { hour: 5 });
    return M(chatState);
  };
  const diligent = run('diligent');
  assert.ok(diligent.urine < 50 && diligent.stool < 40, `勤快 尿${diligent.urine} 便${diligent.stool}`);
  const lax = run('lax');
  assert.ok(lax.urine >= 50, `拖延 ${lax.urine}`);
});

test('忍着：标了的需求不自理、照常累积；只标尿意时便与饿渴照常自理', () => {
  const chatState = chat();
  add(chatState, 'A', { metabolism: { food: 70 } });
  const result = applyToolCall(chatState, { name: 'bsAdjustMetabolism', arguments: { female: 'A', options: { hold: { needs: ['urine'], reason: '被命令不准去' } }, reason: '考场' } });
  assert.equal(result.applied, true);
  assert.equal(M(chatState).holding.urine.reason, '被命令不准去');
  assert.equal(M(chatState).holding.urine.source, 'story');
  pass(chatState, { hour: 9 });
  assert.ok(M(chatState).urine >= 100, `尿意照常累积 ${M(chatState).urine}`);
  assert.ok(M(chatState).food < 75, `饿意照常自理 ${M(chatState).food}`);
});

test('撑到极限：尿意停在爆超过时限就失禁（尿意大降、臭意上升、写进 notify），之后仍在忍', () => {
  const chatState = chat();
  add(chatState, 'A', { metabolism: { urine: 140 } });
  setNeedHolding(P(chatState), { needs: ['urine'], reason: '找不到厕所' });
  pass(chatState, { hour: 3 });
  assert.ok(M(chatState).urine < 125, `尿意 ${M(chatState).urine}`);
  assert.ok(M(chatState).odor > 0);
  assert.match(P(chatState).notify.secondly, /A憋不住，尿了出来/);
  assert.equal(M(chatState).holding, undefined, '没忍住：失禁已经解掉尿意，忍着跟着放开');
});

test('剧情处理了那一项会自动放开；hold.release 也能放开', () => {
  const chatState = chat();
  add(chatState, 'A', { metabolism: { urine: 100 } });
  setNeedHolding(P(chatState), { needs: ['urine', 'sleep'], reason: '考试' });
  applyToolCall(chatState, { name: 'bsAdjustMetabolism', arguments: { female: 'A', options: { urine: 'severe_decrease' }, reason: '交卷后冲去厕所' } });
  assert.equal(M(chatState).holding.urine, undefined);
  assert.ok(M(chatState).holding.sleep);
  applyToolCall(chatState, { name: 'bsAdjustMetabolism', arguments: { female: 'A', options: { hold: { needs: ['sleep'], release: true } }, reason: '考完了' } });
  assert.equal(M(chatState).holding, undefined);
});

test('撑多久：种族步调、活力、忍耐、统一的妊娠系数、快积与便秘都会缩放；豁免的需求不能忍', () => {
  const base = { base: { stage: '卵泡期', vitalityLevel: 4, race: '人类' }, metabolism: {} };
  const human = getHoldMinutes(base, 'urine', 0);
  assert.ok(human >= 48 && human <= 72, `人类约一小时 ${human}`);
  const strong = getHoldMinutes({ ...base, base: { ...base.base, vitalityLevel: 7 } }, 'urine', 0);
  const enduring = getHoldMinutes({ ...base, base: { ...base.base, selfCareLevel: 'enduring' } }, 'urine', 0);
  assert.ok(strong / human > 1.25 && enduring / human > 1.45);
  const pregnantFull = { base: { stage: '孕晚期', vitalityLevel: 4, race: '人类', uterinePressure: 9999 }, pregnant: {}, metabolism: {} };
  assert.ok(Math.abs(getHoldMinutes(pregnantFull, 'urine', 0) / human - 0.6) < 0.01, '宫压满剩六成');
  const frequent = { ...pregnantFull, pregnant: { acceleration: { key: 'urine', severity: 0.75 } } };
  assert.ok(Math.abs(getHoldMinutes(frequent, 'urine', 0) / human - 0.6 / 1.75) < 0.01, '频尿再除以倍率');
  assert.ok(getHoldMinutes(frequent, 'urine', 0) >= 15, '最少 15 分钟');
  const constipated = { ...pregnantFull, pregnant: { blockage: { key: 'stool', severity: 0.5 } } };
  assert.ok(getHoldMinutes(constipated, 'stool', 0) > getHoldMinutes(pregnantFull, 'stool', 0) * 1.45, '便秘撑得久');
  assert.equal(getHoldMinutes(base, 'odor', 0), Infinity, '臭意没有极限事件');

  const vampire = chat();
  add(vampire, 'A', { base: { derivedType: '血族' } });
  assert.deepEqual(setNeedHolding(P(vampire), { needs: ['urine', 'sleep'] }), ['sleep'], '血族豁免泄意，不能忍');
});

test('孕期不再压缩尿池：宫压满时容量仍是 150', () => {
  const chatState = chat();
  add(chatState, 'A', { stage: '孕晚期', base: { uterinePressure: 9999 }, metabolism: { urine: 140 } });
  syncNeedTotals(P(chatState));
  assert.equal(M(chatState).urine, 140);
});

test('离场：没忍着的需求冻结；在幕外忍着的照常累积、照样会撑不住', () => {
  const chatState = chat();
  add(chatState, 'A', { base: { isHere: false }, metabolism: { urine: 30 } });
  add(chatState, 'B', { base: { isHere: false }, metabolism: { urine: 30 } });
  setNeedHolding(P(chatState, 'B'), { needs: ['urine'], reason: '被关着' });
  pass(chatState, { hour: 6 });
  assert.equal(M(chatState, 'A').urine, 30);
  assert.ok(M(chatState, 'B').urine > 90);
});

test('衍生极性：自理照档位解放、不翻转；忍着撑到爆强制解放并加情压', () => {
  const chatState = chat();
  add(chatState, 'A', { base: { derivedType: '魔导' }, metabolism: { flux: 70 } });
  pass(chatState, { hour: 6 });
  assert.ok(M(chatState).flux >= 0 && M(chatState).flux < 75, `自理 ${M(chatState).flux}`);

  const held = chat();
  add(held, 'A', { base: { derivedType: '魔导', psyStress: 0 }, metabolism: { flux: 140 } });
  setNeedHolding(P(held), { needs: ['flux'], reason: '被封印' });
  pass(held, { hour: 20 });
  assert.ok(Math.abs(M(held).flux) < 75, `强制解放后不再停在极限 ${M(held).flux}`);
  assert.equal(M(held).holding, undefined, '暴走之后忍着放开');
  assert.ok(P(held).base.psyStress > 0);
  assert.match(P(held).notify.secondly, /压不住正极需求/);
});

test('照料分：在「中」处理半份、在「高」处理一份', () => {
  const score = (level) => {
    const chatState = chat('immersive');
    add(chatState, 'A', {
      stage: '孕中期',
      metabolism: { urine: level === '高' ? 80 : 55 },
      pregnant: { pregnantDays: 140, effectivePregnantDays: 140, fetuses: [{ embryoId: 1, race: '人类', weight: 1, health: 50 }], fetusesCount: 1, nutritionBurst: {} },
    });
    applyToolCall(chatState, { name: 'bsAdjustMetabolism', arguments: { female: 'A', options: { urine: 'severe_decrease' }, reason: '如厕' } });
    return P(chatState).pregnant.fetuses[0].health - 50;
  };
  const high = score('高');
  const mid = score('中');
  assert.ok(high > 0 && mid > 0);
  assert.ok(Math.abs(mid / high - 0.5) < 0.05, `中 ${mid} 高 ${high}`);
});

test('叙事提示：忍着的需求每升一级给一则、同一级不重复，降回高以下重来', () => {
  const chatState = chat();
  add(chatState, 'A', { metabolism: { urine: 80 } });
  setNeedHolding(P(chatState), { needs: ['urine'], reason: '考试中' });
  assert.deepEqual(updateNarrativeCues(chatState, 1), ['A正忍着尿意（考试中），开始难耐']);
  assert.deepEqual(updateNarrativeCues(chatState, 2), []);
  M(chatState).urine = 110;
  syncNeedTotals(P(chatState));
  assert.deepEqual(updateNarrativeCues(chatState, 3), ['A正忍着尿意（考试中），很难受了']);
  M(chatState).urine = 10;
  syncNeedTotals(P(chatState));
  assert.deepEqual(updateNarrativeCues(chatState, 4), []);
  M(chatState).urine = 80;
  syncNeedTotals(P(chatState));
  assert.equal(updateNarrativeCues(chatState, 5).length, 1);
});

test('叙事提示：离场不提示，回到场上那一轮补一则', () => {
  const chatState = chat();
  add(chatState, 'A', { base: { isHere: false }, metabolism: { urine: 110 } });
  setNeedHolding(P(chatState), { needs: ['urine'], reason: '被关着' });
  assert.deepEqual(updateNarrativeCues(chatState, 1), []);
  P(chatState).base.isHere = true;
  assert.equal(updateNarrativeCues(chatState, 2).length, 1);
  assert.deepEqual(updateNarrativeCues(chatState, 3), []);
});

test('平衡的日常提示：全对话共用冷却 15 楼、同类合成一则、挑最急的；人数再多也一样；剧情优先不给', () => {
  const run = (count, density = 'balanced') => {
    const chatState = chat(density);
    for (let i = 0; i < count; i += 1) add(chatState, `角${i}`, { metabolism: { sleep: 110 } });
    let total = 0;
    for (let floor = 1; floor <= 60; floor += 1) total += updateNarrativeCues(chatState, floor).length;
    return { total, chatState };
  };
  for (const count of [1, 4, 8]) assert.equal(run(count).total, 4, `在场 ${count} 人`);
  const merged = chat();
  add(merged, '甲', { metabolism: { sleep: 110 } });
  add(merged, '乙', { metabolism: { sleep: 100 } });
  add(merged, '丙', { metabolism: { odor: 140 } });
  assert.deepEqual(updateNarrativeCues(merged, 1), ['丙想洗个澡（日常需求，可一笔带过）']);
  const sameRank = chat();
  add(sameRank, '甲', { metabolism: { sleep: 110 } });
  add(sameRank, '乙', { metabolism: { sleep: 105 } });
  assert.deepEqual(updateNarrativeCues(sameRank, 1), ['甲、乙都困了（日常需求，可一笔带过）']);
  assert.equal(run(4, 'story').total, 0);
});

test('天性「忍耐」：自理到爆才去，途中照忍着的方式出提示', () => {
  const chatState = chat();
  add(chatState, 'A', { base: { selfCareLevel: 'enduring' }, metabolism: { urine: 80 } });
  assert.deepEqual(updateNarrativeCues(chatState, 1), ['A正忍着尿意（习惯忍着），开始难耐']);
  pass(chatState, { hour: 6 });
  assert.ok(M(chatState).urine < 125, '到爆会自己去');
});

test('主线：平衡时日常需求不送分级，只送忍着与到爆的；本楼生理提示照送', () => {
  const prompt = buildMainFlowStatePrompt({
    narrative_density: 'balanced',
    narrative_cues: ['A正忍着尿意（考试中），很难受了'],
    existing_state: { A: { name: 'A', profile: { base: { stage: '卵泡期' }, metabolism: { excretion: '满（尿意）' }, notify: { thirdly: 'A的生理需求（忍着尿意:满（考试中））' } } } },
  });
  assert.doesNotMatch(prompt, /\[本楼生理提示\]/, '提示单独注入在最近一则讯息之前，不放在状态里');
  assert.match(prompt, /日常吃喝拉撒睡在镜头外已经处理/);
  const cueBlock = buildMainFlowCueBlock(['A正忍着尿意（考试中），很难受了', '刚刚发生：A憋不住，尿了出来']);
  assert.match(cueBlock, /\[本楼生理提示\]/);
  assert.match(cueBlock, /A正忍着尿意（考试中），很难受了/);
  assert.match(cueBlock, /这一轮正文必须写到/);
  assert.equal(buildMainFlowCueBlock([]), '', '没有提示时清掉');
  assert.doesNotMatch(prompt, /A的生理需求（/, '需求提醒改由叙事提示给，不每轮重复');
});

test('v20 → v21：补上自理档位「一般」，已有的保留', () => {
  const characters = { A: { profile: { base: {} } }, B: { profile: { base: { selfCareLevel: 'lax' } } } };
  migrateCharacters(characters, 20);
  assert.equal(characters.A.profile.base.selfCareLevel, 'normal');
  assert.equal(characters.B.profile.base.selfCareLevel, 'lax');
});

test('剧情标的忍着要每轮续：推进了时间却没再标就放开；没推进时间照旧；玩家手动标的不受影响', () => {
  const ctx = { chatId: 'hold-renewal', chat: [], extensionSettings: {}, saveSettingsDebounced() {} };
  globalThis.SillyTavern = { getContext: () => ctx };
  try {
    const settings = state.getSettings(ctx);
    const chatState = state.getChatState(ctx, settings);
    for (const name of ['甲', '乙', '丙']) add(chatState, name, { metabolism: { urine: 60 } });
    const hold = (female, reason) => ({ name: 'bsAdjustMetabolism', arguments: { female, options: { hold: { needs: ['urine'], reason } }, reason } });
    applyToolCallsResult(ctx, { tool_calls: [hold('甲', '巴士上没有厕所'), hold('乙', '巴士上没有厕所'), { name: 'bsPassedTime', arguments: { hour: 1 } }] });
    setNeedHolding(P(chatState, '丙'), { needs: ['urine'], reason: '玩家标的', source: 'user' });
    const live = () => state.getChatState(ctx, state.getSettings(ctx));
    assert.ok(M(live(), '甲').holding?.urine && M(live(), '乙').holding?.urine);

    // 下一轮只续了甲，没推进时间：乙照旧留着
    applyToolCallsResult(ctx, { tool_calls: [hold('甲', '巴士上没有厕所')] });
    assert.ok(M(live(), '乙').holding?.urine, '没推进时间不放开');
    assert.equal(M(live(), '乙').holding.urine.stale, undefined);

    // 再下一轮推进了时间、只续甲：乙放开、丙（玩家手动）照旧
    applyToolCallsResult(ctx, { tool_calls: [hold('甲', '巴士上没有厕所'), { name: 'bsPassedTime', arguments: { hour: 2 } }] });
    assert.ok(M(live(), '甲').holding?.urine);
    assert.equal(M(live(), '乙').holding, undefined);
    assert.ok(M(live(), '丙').holding?.urine);
    assert.equal(M(live(), '甲').holding.urine.stale, undefined);
  } finally {
    delete globalThis.SillyTavern;
  }
});

test('同一个原因的忍着合成一则：忍耐的人一楼不再冒出好几则', () => {
  const chatState = chat();
  add(chatState, 'A', { base: { selfCareLevel: 'enduring' }, metabolism: { urine: 80, food: 110, thirst: 80 } });
  assert.deepEqual(updateNarrativeCues(chatState, 1), ['A正忍着尿意、饿意、渴意（习惯忍着），很难受了']);
  const mixed = chat();
  add(mixed, 'B', { metabolism: { urine: 80, sleep: 80 } });
  setNeedHolding(P(mixed, 'B'), { needs: ['urine'], reason: '考试中' });
  setNeedHolding(P(mixed, 'B'), { needs: ['sleep'], reason: '守夜' });
  assert.deepEqual(updateNarrativeCues(mixed, 1), ['B正忍着尿意（考试中），开始难耐', 'B正忍着困意（守夜），开始难耐']);
});

test('偷偷释放一点（slight）不放开忍着；明显以上才放开', () => {
  const chatState = chat();
  add(chatState, 'A', { stage: '孕晚期', metabolism: { urine: 110, milk: 110 } });
  setNeedHolding(P(chatState), { needs: ['urine', 'milk'], reason: '放映厅里' });
  applyToolCall(chatState, { name: 'bsAdjustMetabolism', arguments: { female: 'A', options: { milk: 'slight_decrease' }, reason: '偷偷挤了一点奶' } });
  assert.ok(M(chatState).holding?.milk, '偷挤一点还在忍');
  applyToolCall(chatState, { name: 'bsAdjustMetabolism', arguments: { female: 'A', options: { urine: 'significant_decrease' }, reason: '冲进厕所' } });
  assert.equal(M(chatState).holding?.urine, undefined);
  assert.ok(M(chatState).holding?.milk);
});

test('撑到极限照确切的分钟：不到一小时的推进与整点之间的零头也会触发', () => {
  const chatState = chat();
  add(chatState, 'A', { metabolism: { urine: 140 } });
  setNeedHolding(P(chatState), { needs: ['urine'], reason: '放映厅里' });
  pass(chatState, { minute: 10 });
  const entry = M(chatState).holding.urine;
  assert.ok(Number.isFinite(entry.burstAt), '不到一小时也开始计时');
  const wait = entry.breakAt - chatState.minutesPassed;
  pass(chatState, { minute: Math.max(1, wait - 1) });
  assert.equal(P(chatState).notify.secondly || '', '', '还没到');
  pass(chatState, { minute: 2 });
  assert.match(P(chatState).notify.secondly, /A憋不住，尿了出来/);
});

test('撑不住的事件进本楼生理提示（只给一次、离场不要求写）；计时器只在仍停在爆时重设', () => {
  const chatState = chat();
  add(chatState, 'A', { metabolism: { urine: 145 } });
  add(chatState, 'B', { base: { isHere: false }, metabolism: { urine: 145 } });
  for (const name of ['A', 'B']) setNeedHolding(P(chatState, name), { needs: ['urine'], reason: '排长队' });
  pass(chatState, { hour: 3 });
  assert.match(P(chatState).notify.secondly, /A憋不住，尿了出来/);
  assert.ok(M(chatState).urine < 125);
  assert.equal(M(chatState).holding, undefined, '失禁后忍着放开');
  const cues = updateNarrativeCues(chatState, 1);
  assert.ok(cues.includes('刚刚发生：A憋不住，尿了出来'), JSON.stringify(cues));
  assert.ok(!cues.some((cue) => cue.includes('B憋不住')), '离场的不要求这一幕写');
  assert.ok(!updateNarrativeCues(chatState, 2).some((cue) => cue.startsWith('刚刚发生')), '只给一次');
});

test('本楼生理提示跟着楼层快照：还原时拿回那一楼的提示', () => {
  const ctx = { chatId: 'cue-snapshot', chat: [{ mes: 'a' }], extensionSettings: {}, saveSettingsDebounced() {} };
  globalThis.SillyTavern = { getContext: () => ctx };
  try {
    const chatState = state.getChatState(ctx, state.getSettings(ctx));
    chatState.narrativeCues = ['第一楼的提示'];
    chatState.narrativeDirector = { lastRoutineCueFloor: 1 };
    const snapshot = state.recordChatStateSnapshot(ctx, chatState, { reason: 'test' });
    chatState.narrativeCues = ['被删的那一楼'];
    chatState.narrativeDirector = { lastRoutineCueFloor: 9 };
    state.restoreChatStateFromSnapshot(chatState, snapshot);
    assert.deepEqual(chatState.narrativeCues, ['第一楼的提示']);
    assert.equal(chatState.narrativeDirector.lastRoutineCueFloor, 1);
  } finally {
    delete globalThis.SillyTavern;
  }
});

test('饥渴撑不住只是头晕：忍着保留、仍停在爆就重新计时', () => {
  const chatState = chat();
  add(chatState, 'A', { metabolism: { food: 145 } });
  setNeedHolding(P(chatState), { needs: ['food'], reason: '斋戒' });
  pass(chatState, { hour: 20 });
  assert.match(P(chatState).notify.secondly || '', /A饿得头晕眼花/);
  assert.ok(M(chatState).holding?.food, '饿还在，忍着保留');
});
