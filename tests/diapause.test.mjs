// 胚胎滞育（1.6.4）：精方带沉睡之种时胚胎先睡，受精当下一次定案，醒了就不再睡。
import assert from 'node:assert/strict';
import test from 'node:test';

import * as state from '../scripts/state.js';
import { applyToolCall } from '../scripts/tools.js';
import { findSeed, forceEggsToConceive, setPoolSeed } from './conception_helpers.mjs';
import { DIAPAUSE_FALLBACK_DAYS, getPoorConditions, getRaceDiapauseMode, getWakeAction, planDiapause } from '../scripts/diapause.js';
import { MENSTRUAL_STAGES } from '../scripts/stage_config.js';

function chatWith(baseOver = {}, extra = {}) {
  const chatState = state.createEmptyChatState();
  chatState.characters['冒险者'] = {
    name: '冒险者', initialized: true,
    profile: {
      base: {
        stage: '排卵期', days: 0, isHere: true, age: 22, race: '人类', bodySize: 4,
        vitality: 100, libido: 20, uterinePressure: 0, psyStress: 30,
        vitalityLevel: 4, psyStressLevel: 4, eggs: 1, sperms: [], fertilizationDays: 0, latestSexDays: -1,
        ...baseOver,
      },
      bio: { birthDifficulty: 1, breedTolerance: 1, impregnationDifficulty: 0.2 },
      pregnant: { fetuses: [], fetusesCount: 0 },
      experience: {}, immune: {}, metabolism: {}, cooldown: {},
      skills: [], talents: [], children: [], notify: {},
      ...extra,
    },
  };
  return chatState;
}
const P = (chatState) => chatState.characters['冒险者'].profile;
const conceive = (chatState, race, male = '父') => {
  applyToolCall(chatState, { name: 'bsAddSperm', arguments: { female: '冒险者', male, race, action: 'insert', amount: 0 } });
  applyToolCall(chatState, { name: 'bsAddSperm', arguments: { female: '冒险者', male, race, action: 'deposit', amount: 30 } });
  forceEggsToConceive(chatState, '冒险者', { seed: 'diapause' });
  applyToolCall(chatState, { name: 'bsPassedTime', arguments: { day: 1 } });
};
const pass = (chatState, day) => applyToolCall(chatState, { name: 'bsPassedTime', arguments: { day } });

test('种族指派：雄核与现实原型照表，雌核与没列的不睡', () => {
  assert.equal(getRaceDiapauseMode('熊人族'), 'season');
  assert.equal(getRaceDiapauseMode('哥布林'), 'condition');
  assert.equal(getRaceDiapauseMode('怪兽类-熊'), 'condition');
  assert.equal(getRaceDiapauseMode('菌毒族'), 'latent');
  assert.equal(getRaceDiapauseMode('媚魔'), null);
  assert.equal(getRaceDiapauseMode('人类'), null);
});

test('处境：虚弱、情压高、饿、渴各自判，没资料的项目不算', () => {
  assert.deepEqual(getPoorConditions({ vitality: 20, vitalityCap: 100, stress: 90, stressCap: 100 }), ['虚弱', '情压高']);
  assert.deepEqual(getPoorConditions({ food: 90, foodCap: 100, thirst: 85, thirstCap: 100 }), ['饿', '渴']);
  assert.deepEqual(getPoorConditions({ vitality: 80, vitalityCap: 100 }), []);
});

test('定案：看处境处境好就不睡，越差睡越久；必睡没醒来季就抽天数并按精方孕速缩放', () => {
  assert.equal(planDiapause({ mode: 'condition', conceivedMinute: 0, poorConditions: [] }), null);
  const one = planDiapause({ mode: 'condition', conceivedMinute: 0, implantationDays: 6, cycleLength: 28, poorConditions: ['虚弱'], random: () => 0 });
  assert.equal(one.wakeMinute, (6 + 28) * 1440);
  const four = planDiapause({ mode: 'condition', conceivedMinute: 0, implantationDays: 6, cycleLength: 28, poorConditions: ['虚弱', '情压高', '饿', '渴'], random: () => 1 });
  assert.equal(four.wakeMinute, (6 + 4 * 28) * 1440);
  const fast = planDiapause({ mode: 'season', conceivedMinute: 0, implantationDays: 0, sireSpeed: 2, random: () => 0 });
  assert.equal(fast.wakeMinute, DIAPAUSE_FALLBACK_DAYS[0] / 2 * 1440);
  const anchored = planDiapause({ mode: 'season', conceivedMinute: 0, implantationDays: 6, nextAnchor: (after) => after + 100 });
  assert.equal(anchored.wakeMinute, (6 + 30) * 1440 + 100);
});

test('醒来的去处：周期内着床、孕早期窗口内孕中受孕、产后恢复等顺延、其余着不上', () => {
  const opts = { menstrualStages: MENSTRUAL_STAGES };
  assert.equal(getWakeAction('黄体期', opts), 'implant');
  assert.equal(getWakeAction('乏情期', opts), 'implant');
  assert.equal(getWakeAction('孕早期', { ...opts, withinSuperfetationWindow: true }), 'superfetation');
  assert.equal(getWakeAction('孕早期', opts), 'lost');
  assert.equal(getWakeAction('产后恢复', opts), 'wait');
  assert.equal(getWakeAction('孕晚期', opts), 'lost');
});

test('熊人族的种：胚胎先睡、月经冲不掉，醒来就着床并带滞育标签', () => {
  const chatState = chatWith();
  conceive(chatState, '熊人族', '熊');
  const base = P(chatState).base;
  assert.equal(P(chatState).pregnant.fetuses.length, 0, '睡着的胚胎不进胎儿清单');
  assert.ok(base.dormantEmbryos.length >= 1);
  const sleeping = base.dormantEmbryos[0];
  assert.equal(sleeping.mode, 'season');
  assert.equal(sleeping.father, '熊');
  // 同一轮的卵可能先后受精（双胞胎），各自定案；之后过两个周期，月经照来，胚胎还在睡
  pass(chatState, 3);
  const count = P(chatState).base.dormantEmbryos.length;
  pass(chatState, 47);
  assert.ok(['卵泡期', '排卵期', '黄体期', '月经期'].includes(P(chatState).base.stage));
  assert.equal(P(chatState).base.dormantEmbryos.length, count);
  assert.equal(P(chatState).pregnant.fetuses.length, 0);
  // 睡过上限一定醒
  pass(chatState, 200);
  const profile = P(chatState);
  assert.ok(!profile.base.dormantEmbryos, '醒了就从沉睡清单拿掉');
  const woke = profile.pregnant.fetuses.find((fetus) => fetus.tags?.includes('diapause'));
  if (woke) {
    assert.equal(woke.fathers, '熊');
    assert.equal(woke.diapause.mode, 'season');
  } else {
    assert.match(String(profile.notify?.secondly || ''), /未能著床/, '没着上要有着床失败的通知');
  }
});

test('哥布林的种看处境：她状况好就照常着床，虚弱时才睡', () => {
  const healthy = chatWith();
  conceive(healthy, '哥布林');
  assert.ok(!P(healthy).base.dormantEmbryos);
  assert.equal(P(healthy).pregnant.fetuses.length, 1);

  const weak = chatWith({ vitality: 5 });
  conceive(weak, '哥布林');
  const sleeping = P(weak).base.dormantEmbryos;
  assert.equal(sleeping.length, 1);
  assert.deepEqual(sleeping[0].poorConditions, ['虚弱']);
  // 之后养好也不会提早醒：醒来时刻在受精当下就定了
  const wakeAt = sleeping[0].wakeMinute;
  P(weak).base.vitality = 100;
  pass(weak, 3);
  assert.equal(P(weak).base.dormantEmbryos?.[0]?.wakeMinute, wakeAt);
});

test('世界关掉滞育（机率 0）：带沉睡之种的精方也照常着床', () => {
  const chatState = chatWith();
  chatState.reproductiveSettings = { ...(chatState.reproductiveSettings || {}), diapauseRate: 0 };
  conceive(chatState, '熊人族');
  assert.ok(!P(chatState).base.dormantEmbryos);
  assert.equal(P(chatState).pregnant.fetuses.length, 1);
});

test('产后恢复中到点：顺延到恢复结束，不重新定案', () => {
  const chatState = chatWith({ stage: '产后恢复', days: 0 });
  const fetus = { fathers: '熊', fatherRace: '熊人族', race: '人类', embryoType: '胎生', weight: 1, tags: [] };
  P(chatState).base.dormantEmbryos = [{ mode: 'season', conceivedMinute: 0, wakeMinute: 60, father: '熊', sireRace: '熊人族', spermAmount: 30, fetus }];
  pass(chatState, 1);
  const sleeping = P(chatState).base.dormantEmbryos;
  if (P(chatState).base.stage === '产后恢复') {
    assert.equal(sleeping.length, 1);
    assert.equal(sleeping[0].postponed, true);
    assert.equal(sleeping[0].wakeMinute, 60);
  }
});

test('植入工具的潜伏：任何阶段都能种、到点才着床，世界关掉或与 hostFetusIndex 同用就拒绝', () => {
  const chatState = chatWith({ stage: '黄体期', days: 2, eggs: 0 });
  const implant = (args) => applyToolCall(chatState, { name: 'bsImplantEmbryo', arguments: { female: '冒险者', provider: '触手怪', race: '触手怪', fathers: '触手怪', ...args } });
  assert.equal(implant({ sleepDays: 10, hostFetusIndex: 0 }).applied, false);
  const result = implant({ sleepDays: 10 });
  assert.equal(result.applied, true, result.message);
  const sleeping = P(chatState).base.dormantEmbryos;
  assert.equal(sleeping.length, 1);
  assert.equal(sleeping[0].mode, 'implant');
  assert.equal(sleeping[0].wakeMinute, 10 * 1440);
  assert.equal(P(chatState).pregnant.fetuses.length, 0);
  pass(chatState, 5);
  assert.equal(P(chatState).base.dormantEmbryos.length, 1, '还没到点');
  pass(chatState, 6);
  assert.ok(!P(chatState).base.dormantEmbryos);

  const off = chatWith();
  off.reproductiveSettings = { ...(off.reproductiveSettings || {}), diapauseRate: 0 };
  assert.equal(applyToolCall(off, { name: 'bsImplantEmbryo', arguments: { female: '冒险者', provider: '触手怪', race: '触手怪', sleepDays: 5 } }).applied, false);
});

test('上限：同时最多睡 3 个，植入工具超过的部分不种', () => {
  const chatState = chatWith({ stage: '卵泡期', days: 2, eggs: 0 });
  const result = applyToolCall(chatState, { name: 'bsImplantEmbryo', arguments: { female: '冒险者', provider: '活体铠甲', race: '活体铠甲', count: 5, sleepDays: 30 } });
  assert.equal(result.applied, true);
  assert.equal(P(chatState).base.dormantEmbryos.length, 3);
  assert.match(result.message, /2 skipped/);
});

test('事后避孕：沉睡胚胎跟一般胚胎同一个窗口，刚受精吃药冲得掉', () => {
  const REAL = Math.random;
  try {
    const chatState = chatWith({ vitality: 5 });
    conceive(chatState, '哥布林');
    assert.equal(P(chatState).base.dormantEmbryos.length, 1);
    Math.random = () => 0;
    const result = applyToolCall(chatState, { name: 'bsReproductiveIntervention', arguments: { female: '冒险者', effect: 'emergency' } });
    assert.equal(result.applied, true, result.message);
    assert.ok(!P(chatState).base.dormantEmbryos, '窗口内吃药冲掉了');
  } finally { Math.random = REAL; }
});

test('事后避孕：过了原本的着床天数才吃，沉睡胚胎冲不掉', () => {
  const REAL = Math.random;
  try {
    const chatState = chatWith({ vitality: 5 });
    conceive(chatState, '哥布林');
    P(chatState).base.vitality = 5;
    pass(chatState, 10);
    const count = P(chatState).base.dormantEmbryos?.length || 0;
    assert.ok(count >= 1);
    Math.random = () => 0;
    applyToolCall(chatState, { name: 'bsReproductiveIntervention', arguments: { female: '冒险者', effect: 'emergency' } });
    assert.equal(P(chatState).base.dormantEmbryos?.length, count, '睡稳了，事后药没用');
  } finally { Math.random = REAL; }
});

test('堕胎药：没怀孕时只冲沉睡胚胎；流产保护挡住', async () => {
  const { setDrugCatalogProvider } = await import('../scripts/repro_effects.js');
  const REAL = Math.random;
  setDrugCatalogProvider(() => [{ name: '落胎丸', effects: [{ effect: 'abortifacient', strength: 'strong' }] }]);
  try {
    const chatState = chatWith({ stage: '卵泡期', days: 2, eggs: 0 });
    applyToolCall(chatState, { name: 'bsImplantEmbryo', arguments: { female: '冒险者', provider: '触手怪', race: '触手怪', count: 2, sleepDays: 30 } });
    Math.random = () => 0;
    const result = applyToolCall(chatState, { name: 'bsReproductiveIntervention', arguments: { female: '冒险者', drug: '落胎丸' } });
    assert.equal(result.applied, true, result.message);
    assert.match(result.message, /冲掉 2 个沉睡胚胎/);
    assert.ok(!P(chatState).base.dormantEmbryos);

    const guarded = chatWith({ stage: '卵泡期', days: 2, eggs: 0 });
    applyToolCall(guarded, { name: 'bsImplantEmbryo', arguments: { female: '冒险者', provider: '触手怪', race: '触手怪', sleepDays: 30 } });
    P(guarded).immune.miscarriage = true;
    assert.equal(applyToolCall(guarded, { name: 'bsReproductiveIntervention', arguments: { female: '冒险者', drug: '落胎丸' } }).applied, false);
    assert.equal(P(guarded).base.dormantEmbryos.length, 1);
  } finally { Math.random = REAL; setDrugCatalogProvider(null); }
});

test('助孕叫醒沉睡胚胎：醒来时刻提前到现在，下次推进就着床', async () => {
  const { setDrugCatalogProvider } = await import('../scripts/repro_effects.js');
  setDrugCatalogProvider(() => [{ name: '月神露', effects: [{ effect: 'fertility', strength: 'normal' }] }]);
  try {
    const chatState = chatWith({ stage: '卵泡期', days: 2, eggs: 0 });
    applyToolCall(chatState, { name: 'bsImplantEmbryo', arguments: { female: '冒险者', provider: '触手怪', race: '触手怪', sleepDays: 200 } });
    const result = applyToolCall(chatState, { name: 'bsReproductiveIntervention', arguments: { female: '冒险者', drug: '月神露' } });
    assert.equal(result.applied, true, result.message);
    assert.match(result.message, /叫醒 1 个沉睡胚胎/);
    assert.equal(P(chatState).base.dormantEmbryos[0].wakeMinute, chatState.minutesPassed);
    pass(chatState, 1);
    assert.ok(!P(chatState).base.dormantEmbryos);
  } finally { setDrugCatalogProvider(null); }
});

test('假孕中醒来：直接着床，假孕成真；没着上就照旧假孕', () => {
  assert.equal(getWakeAction('假孕期', { menstrualStages: MENSTRUAL_STAGES }), 'pseudo');
  const run = (seed) => {
    const chatState = chatWith({ stage: '假孕期', days: 5, eggs: 0 });
    Object.assign(P(chatState).pregnant, { pregnantDays: 5, effectivePregnantDays: 0 });
    setPoolSeed(chatState, '冒险者', seed);
    const fetus = { fathers: '哥布林首领', fatherRace: '哥布林', race: '哥布林', embryoType: '胎生', weight: 1, eggQuality: 1, spermQuality: 1, tags: [], contactIds: [] };
    P(chatState).base.dormantEmbryos = [{ mode: 'condition', conceivedMinute: 0, wakeMinute: 60, father: '哥布林首领', sireRace: '哥布林', spermAmount: 30, fetus }];
    pass(chatState, 1);
    return P(chatState);
  };
  const real = run(findSeed('pseudo-real', (seed) => run(seed).base.stage === '孕早期'));
  assert.ok(!real.base.dormantEmbryos, '醒了就拿掉');
  assert.equal(real.pregnant.fetuses.length, 1);
  assert.ok(real.pregnant.fetuses[0].tags.includes('diapause'));
  const missed = run(findSeed('pseudo-miss', (seed) => run(seed).base.stage !== '孕早期'));
  assert.equal(missed.base.stage, '假孕期', '没着上就照旧假孕');
  assert.equal(missed.pregnant.fetuses.length, 0);
  assert.ok(!missed.base.dormantEmbryos);
});

test('植入潜伏不受「恢复／假孕须先进月经」的关卡挡住；一般植入照挡', () => {
  for (const stage of ['假孕期', '产后恢复']) {
    const chatState = chatWith({ stage, days: 3, eggs: 0 });
    const args = { female: '冒险者', provider: '触手怪', race: '触手怪' };
    assert.equal(applyToolCall(chatState, { name: 'bsImplantEmbryo', arguments: args }).applied, false);
    const result = applyToolCall(chatState, { name: 'bsImplantEmbryo', arguments: { ...args, sleepDays: 20 } });
    assert.equal(result.applied, true, result.message);
    assert.equal(P(chatState).base.dormantEmbryos.length, 1);
  }
});

test('主线旁白看不到沉睡胚胎：滞育的通知整段丢掉，同段的客观事实留着', async () => {
  const { narrativeReminders } = await import('../scripts/prompts/rules.js');
  assert.equal(narrativeReminders('甲在累计第 30 分钟受精，胚胎带着熊的种先睡了（滞育，系统结算，不代表角色知情）'), '');
  assert.equal(narrativeReminders('甲体内沉睡的胚胎醒了，开始着床（滞育结束，系统结算，不代表角色知情）'), '');
  assert.equal(narrativeReminders('甲体内被植入了1个潜伏的胚体（来自触手怪），约 10 天后才着床（滞育，系统结算，不代表角色知情）'), '');
  assert.equal(narrativeReminders('甲服下落胎丸，小腹隐隐作痛、见了一点红；系统：冲掉了 1 个沉睡的胚胎（她不知道）'), '甲服下落胎丸，小腹隐隐作痛、见了一点红');
});

test('醒来著床后，主线看不到这胎睡过：滞育标签与来历说明都不送', async () => {
  const { buildMainFlowStatePrompt, projectNarrativeState } = await import('../scripts/prompts/rules.js');
  const fetus = { race: '人类', fathers: '熊', tags: ['diapause'], diapause: { mode: 'season', conceivedMinute: 0, wokeMinute: 9000 } };
  const twin = { race: '人类', fathers: '甲', tags: ['diapause', 'identical'], identicalGroup: 1 };
  const existing = { 甲: { name: '甲', profile: { base: { stage: '孕早期', isHere: true }, pregnant: { fetuses: [fetus, twin] }, children: [{ name: '乙', tags: ['diapause'] }] } } };
  const projected = projectNarrativeState(existing).甲.profile;
  assert.deepEqual(projected.pregnant.fetuses[0], { race: '人类', fathers: '熊' });
  assert.deepEqual(projected.pregnant.fetuses[1].tags, ['identical']);
  assert.deepEqual(projected.children[0], { name: '乙' });
  assert.deepEqual(existing.甲.profile.pregnant.fetuses[0].tags, ['diapause']);
  const prompt = buildMainFlowStatePrompt({ existing_state: existing });
  assert.ok(!prompt.includes('滞育'));
  assert.ok(!prompt.includes('diapause'));
});
