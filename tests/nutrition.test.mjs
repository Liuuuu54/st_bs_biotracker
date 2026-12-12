// 需求照料的点数：在「高」处理到「无」+1，拖到「爆」−1、停在爆每满 24 小时再 −1，「满」中性。
// 点数按种族归一化（需求项数、加分再除以 1+fetalEnergyDrain），计分当下按各胎孕龄与位置拆给每胎，
// 换成胎儿健康（1.3.0）：加分 × FETAL_CARE_GAIN_SCALE、扣分 × FETAL_CARE_LOSS_SCALE，再乘孕速与该胎上限 / 100。
// 每周按健康换算胎重、再往上限一半回归。旧的妊娠症状扣分与母胎互动已移除；需求免疫时健康冻结。
import assert from 'node:assert/strict';
import test, { afterEach } from 'node:test';

import * as state from '../scripts/state.js';
import { applyToolCall, setRoutineFetalEventsEnabled, syncNeedTotals } from '../scripts/tools.js';
import { FETAL_CARE_GAIN_SCALE as G, FETAL_CARE_LOSS_SCALE as L, FETAL_SUPPLY_WEIGHT_SLOPE } from '../scripts/fetal_health.js';
import { getOverloadSupply } from '../scripts/nourishment.js';
import { idealPlacentas } from './ideal_placentas.mjs';
import { buildRacePhysiologyPrompt } from '../scripts/prompts/rules.js';
import { getFetalGrowthRate } from '../scripts/fetal_growth.js';

// 这里量的是周回归等机制本身：关掉镜头外胎儿事件（1.6.2，另有 routine_fetal_events.test.mjs）
setRoutineFetalEventsEnabled(false);

const REAL_RANDOM = Math.random;
afterEach(() => { Math.random = REAL_RANDOM; });

const needs = (over = {}) => ({ excretion: 0, hunger: 0, sleep: 0, milk: 0, odor: 0, companionship: 0, ...over });

function one({ base = {}, pregnant = {}, metabolism = {}, immune = {} } = {}) {
  const chatState = state.createEmptyChatState();
  // 量的是照料计分本身：「沉浸」不做镜头外自理（叙事导演另有测试）
  chatState.narrativeDensity = 'immersive';
  chatState.characters['A'] = {
    name: 'A', initialized: true,
    profile: {
      base: {
        stage: '孕中期', days: 0, isHere: true, age: 24, race: '人类',
        vitality: 100, libido: 20, uterinePressure: 10, psyStress: 0,
        vitalityLevel: 4, psyStressLevel: 4,
        eggs: 0, sperms: [], fertilizationDays: 0, latestSexDays: -1, ...base,
      },
      bio: { birthDifficulty: 1, breedTolerance: 1, impregnationDifficulty: 1 },
      pregnant: {
        pregnantDays: 120, effectivePregnantDays: 120, fetusesCount: 1,
        fetalEnergyDrain: 0, nutritionBurst: {},
        fetuses: [{ embryoId: 1, fathers: '甲', race: '人类', gender: '女', embryoType: '胎生', weight: 1, tendencyAngle: 0, affinity: 0 }],
        ...pregnant,
      },
      experience: {}, immune, metabolism: needs(metabolism),
      skills: [], talents: [], children: [], notify: {},
    },
  };
  idealPlacentas(chatState.characters['A'].profile.pregnant);
  return chatState;
}

const P = (chatState) => chatState.characters['A'].profile;
/** 各胎健康相对初值 50 的变化加总（上限都是 100） */
const total = (chatState) => Math.round((P(chatState).pregnant.fetuses || []).reduce((sum, fetus) => sum + ((fetus.health ?? 50) - 50), 0) * 10000) / 10000;
const near0 = (actual, expected, label = '') => assert.ok(Math.abs(actual - expected) < 1e-3, `${label} ${actual} ≠ ${expected}`);
const excrete = (chatState, options) => applyToolCall(chatState, { name: 'bsExcreteMetabolism', arguments: { female: 'A', options } });
const touch = (chatState) => applyToolCall(chatState, { name: 'bsSetCharacterPresence', arguments: { female: 'A', isPresent: true } });

test('需求在「高」处理到「无」+1', () => {
  const chatState = one({ metabolism: { hunger: 80 } });
  excrete(chatState, { hunger: 60 });
  near0(total(chatState), G);
});

for (const [label, amount] of [['中', 20], ['低', 40]]) {
  test(`只处理到「${label}」不加分：半处理的回升周期短，不能比处理干净更划算`, () => {
    const chatState = one({ metabolism: { hunger: 80 } });
    excrete(chatState, { hunger: amount });
    assert.equal(total(chatState), 0);
  });
}

test('加分除以 (1 + fetalEnergyDrain)：需求涨得快的母体不该更容易养出巨胎', () => {
  const chatState = one({ metabolism: { hunger: 80 }, pregnant: { fetalEnergyDrain: 1 } });
  excrete(chatState, { hunger: 60 });
  near0(total(chatState), G / 2);
});

test('只处理一点、仍停在「高」不加分', () => {
  const chatState = one({ metabolism: { hunger: 80 } });
  excrete(chatState, { hunger: 2 });
  assert.equal(total(chatState), 0);
});

test('「满」是中性区：处理下来也不加分', () => {
  const chatState = one({ metabolism: { hunger: 110 } });
  excrete(chatState, { hunger: 60 });
  assert.equal(total(chatState), 0);
});

test('进入「爆」扣一次；停在爆不重复扣；降下来再爆才会再扣', () => {
  const chatState = one({ metabolism: { sleep: 130 } });
  touch(chatState);
  near0(total(chatState), -L);
  touch(chatState);
  near0(total(chatState), -L, '停在爆只扣一次');
  excrete(chatState, { sleep: 60 });
  P(chatState).metabolism.sleep = 140;
  touch(chatState);
  near0(total(chatState), -2 * L, '降到爆以下后重新上膛');
});

test('停在爆每满 24 小时再扣一次（分段推进、每段不到 12 小时）', () => {
  // 钉死随机：妊娠扩容若抽中伴意，容量升到 200、爆的门槛随之升到 166，141 会掉回满
  Math.random = () => 0.99;
  const chatState = one({ immune: {}, metabolism: { companionship: 140 } });
  touch(chatState);
  near0(total(chatState), -L);
  // 1.5.4：一次推进 12 小时以上算照常生活，需求会降到「中」；要写一直没处理就分段推进
  // 其他需求也会随时间累积：每段 6 小时后清掉，只看伴意
  const passHours = (hours) => {
    for (let left = hours; left > 0; left -= 6) {
      applyToolCall(chatState, { name: 'bsPassedTime', arguments: { hour: Math.min(6, left) } });
      const m = P(chatState).metabolism;
      for (const key of ['urine', 'stool', 'food', 'thirst', 'sleep', 'odor', 'milk']) m[key] = 0;
      syncNeedTotals(P(chatState));
    }
  };
  passHours(23);
  near0(total(chatState), -L, '未满 24 小时不重复扣');
  passHours(1);
  near0(total(chatState), -2 * L);
  passHours(72);
  near0(total(chatState), -5 * L);
});

test('一次跳过 12 小时以上算照常生活：停在爆的需求降到中，不再按天扣', () => {
  Math.random = () => 0.99;
  const chatState = one({ immune: {}, metabolism: { companionship: 140 }, pregnant: { pregnantDays: 112.5, effectivePregnantDays: 112.5 } });
  touch(chatState);
  const before = P(chatState).pregnant.fetuses[0].health;
  applyToolCall(chatState, { name: 'bsPassedTime', arguments: { day: 6 } });
  assert.ok(P(chatState).metabolism.companionship <= 60, '伴意压到中');
  assert.deepEqual(P(chatState).pregnant.nutritionBurst, {}, '不再停在爆');
  assert.ok(P(chatState).pregnant.fetuses[0].health > before - L, '一次跳 6 天没有按天扣');
});

test('从未同步过的角色：当下已在爆的需求不追扣', () => {
  const chatState = one({ metabolism: { sleep: 130 }, pregnant: { nutritionBurst: undefined } });
  touch(chatState);
  near0(total(chatState), 0);
  assert.deepEqual(P(chatState).pregnant.nutritionBurst, { sleep: 0 });
});

test('进食连带把泄意推上爆：同一次处理内一加一扣', () => {
  // 1.5.4 起吃东西加的是便池：便池本来就快满了，吃一顿就爆
  const chatState = one({ metabolism: { hunger: 80, excretion: 120, urine: 0, stool: 120, food: 80, thirst: 0 } });
  excrete(chatState, { hunger: 60 });
  assert.equal(P(chatState).metabolism.excretion >= 125, true);
  near0(total(chatState), G - L, '一加一扣：扣分比加分重');
  assert.deepEqual(P(chatState).pregnant.nutritionBurst, { excretion: 0 });
});

test('flux 按绝对值判定；血族只剩 5 项需求，点数按 6/5 折算', () => {
  const chatState = one({ base: { derivedType: '血族' }, metabolism: { flux: -80 } });
  excrete(chatState, { flux: 60 });
  assert.equal(P(chatState).metabolism.flux, -20);
  near0(total(chatState), 1.2 * G);
});

test('被衍生类型抵免的需求不参与', () => {
  const chatState = one({ base: { derivedType: '血族' }, metabolism: { hunger: 140 } });
  touch(chatState);
  near0(total(chatState), 0);
});

test('需求免疫：需求照料不影响胎儿健康', () => {
  const chatState = one({ immune: { metabolism: true }, metabolism: { sleep: 130 } });
  P(chatState).pregnant.fetuses[0].health = 53;
  touch(chatState);
  excrete(chatState, { sleep: 60 });
  near0(total(chatState), 3);
});

test('非妊娠阶段不计分', () => {
  const chatState = one({ base: { stage: '卵泡期' }, pregnant: { fetuses: [], fetusesCount: 0 }, metabolism: { hunger: 80 } });
  excrete(chatState, { hunger: 60 });
  near0(total(chatState), 0);
});

test('母体安抚只改亲和，不改健康', () => {
  Math.random = () => 0.99;
  const chatState = one();
  applyToolCall(chatState, { name: 'bsFetalEvent', arguments: { female: 'A', time: '当天', kind: 'bonding', change: 'slight_increase', content: '轻抚' } });
  near0(total(chatState), 0);
});

test('时间推进没有妊娠症状扣分', () => {
  Math.random = () => 0;
  const chatState = one({ base: { vitality: 0 } });
  applyToolCall(chatState, { name: 'bsPassedTime', arguments: { hour: 3 } });
  near0(total(chatState), 0);
});

test('需求免疫的角色，本人的衍生需求说明不进 prompt；非免疫照发', () => {
  const payload = (profile) => ({ existing_state: { A: { name: 'A', profile } } });
  const hidden = buildRacePhysiologyPrompt(payload({ base: { race: '人类', derivedType: '血族' }, immune: { metabolism: true }, metabolism: {} }));
  assert.doesNotMatch(hidden, /衍生需求补充设定/);
  const offscreen = buildRacePhysiologyPrompt(payload({ base: { race: '人类', derivedType: '血族' } }));
  assert.match(offscreen, /衍生需求补充设定/, '幕外投影本来就不带 metabolism，不能因此误判为免疫');
  const shown = buildRacePhysiologyPrompt(payload({ base: { race: '人类', derivedType: '血族' }, metabolism: {} }));
  assert.match(shown, /衍生需求补充设定/);
});

test('免疫角色腹中胎儿的父系衍生类型仍照发', () => {
  const prompt = buildRacePhysiologyPrompt({
    existing_state: {
      A: {
        name: 'A',
        profile: {
          base: { race: '人类' },
          immune: { metabolism: true },
          pregnant: { fetuses: [{ race: '人类', fatherDerivedType: '血族' }] },
        },
      },
    },
  });
  assert.match(prompt, /衍生需求补充设定/);
});

// ── 分池与周结算 ─────────────────────────────────────────
const fetusAt = (over = {}) => ({ embryoId: 1, fathers: '甲', race: '人类', gender: '女', embryoType: '胎生', weight: 1, tendencyAngle: 0, affinity: 0, ...over });
const near = (actual, expected, label) => assert.ok(Math.abs(actual - expected) < 1e-3, `${label}: ${actual} ≠ ${expected}`);
/** 这一胎分到的健康（相对初值 50） */
const got = (fetus) => (fetus.health ?? 50) - 50;
/** 孕 140 天，饿意在「高」处理干净得 1 点，看它怎么拆给各胎 */
function gainOnce(fetuses, amount = 60) {
  const chatState = one({ metabolism: { hunger: 80 }, pregnant: { pregnantDays: 140, effectivePregnantDays: 140, fetuses, fetusesCount: fetuses.length } });
  excrete(chatState, { hunger: amount });
  return chatState;
}
function loseOnce(fetuses) {
  const chatState = one({ metabolism: { sleep: 130 }, pregnant: { pregnantDays: 140, effectivePregnantDays: 140, fetuses, fetusesCount: fetuses.length } });
  touch(chatState);
  return chatState;
}
/** 孕 139.5 天推进 12 小时，跨过第 20 周触发一次结算 */
function settle(fetuses) {
  Math.random = () => 0.99;
  // 产前护理一般：周回归往 50（1.3.1 起没设定当未察觉，往 45）
  const chatState = one({ pregnant: { pregnantDays: 139.5, effectivePregnantDays: 139.5, prenatalCare: 'normal', fetuses, fetusesCount: fetuses.length } });
  applyToolCall(chatState, { name: 'bsPassedTime', arguments: { hour: 12 } });
  return P(chatState).pregnant.fetuses;
}

test('分池：计分当下按成长速度拆给各胎（1.4.1 起，原本按孕龄）', () => {
  const chatState = gainOnce([fetusAt({ embryoId: 1 }), fetusAt({ embryoId: 2, conceivedAtDays: 70, tags: ['superfetation'], revealed: true })]);
  const [first, late] = P(chatState).pregnant.fetuses;
  // 人类型孕龄 140 天正在加速，70 天还几乎不长
  const [fast, slow] = [getFetalGrowthRate(140, 'human'), getFetalGrowthRate(70, 'human')];
  // 人类正常窝数 1，两胎超容量：各胎实得再乘 1/√2（直接损失）
  const overload = getOverloadSupply(2);
  near(got(first), G * fast / (fast + slow) * overload, '孕龄 140');
  near(got(late), G * slow / (fast + slow) * overload, '孕龄 70');
  assert.ok(got(late) < got(first), '异期胎分得较少');
  assert.equal('nutrition' in P(chatState).pregnant, false, '母体层不保存');
  assert.equal('nutrition' in first, false, '旧的每周供养池已换成健康');
});

test('分池：待着床的胚胎还没接上供养，不分', () => {
  const chatState = gainOnce([fetusAt({ embryoId: 1 }), fetusAt({ embryoId: 2, conceivedAtDays: 139, pendingImplantation: true })]);
  const [first, pending] = P(chatState).pregnant.fetuses;
  near(got(first), G, '全给已着床那胎');
  assert.equal(pending.health, undefined);
});

test('分池：上下位置不影响供养（1.7.0 起供养靠胎盘与脐带，胎儿下降不影响）', () => {
  const twins = () => [fetusAt({ embryoId: 1, descentStage: -3 }), fetusAt({ embryoId: 2, descentStage: -1 })];
  const [topGain, lowGain] = P(gainOnce(twins())).pregnant.fetuses;
  near(got(topGain) / got(lowGain), 1, '盈余平分');
  const [topLoss, lowLoss] = P(loseOnce(twins())).pregnant.fetuses;
  near(got(topLoss) / got(lowLoss), 1, '亏损平分');
});

test('分池：胎儿站在哪不影响供养（1.7.1 起左右系数也拿掉，位置只看器官）', () => {
  const triplets = () => [1, 2, 3].map((embryoId) => fetusAt({ embryoId, descentStage: -2 }));
  const [left, middle, right] = P(gainOnce(triplets())).pregnant.fetuses;
  near(got(left), got(middle), '中间不再吃亏');
  near(got(right), got(middle), '两端不再多拿');
});

/** 两胎各自一块胎盘，指定位置与效率 */
function twinsWithPlacentas(first, second) {
  return {
    fetuses: [fetusAt({ embryoId: 1, nutrientId: 1 }), fetusAt({ embryoId: 2, nutrientId: 2 })],
    nutrients: [
      { id: 1, kind: 'placenta', embryoIds: [1], state: 'active', integrity: 1, efficiency: 1, position: { side: -2, height: -3, face: 'posterior' }, ...first },
      { id: 2, kind: 'placenta', embryoIds: [2], state: 'active', integrity: 1, efficiency: 1, position: { side: 2, height: -3, face: 'posterior' }, ...second },
    ],
  };
}
function careWith(pregnant, mode) {
  const base = { pregnantDays: 140, effectivePregnantDays: 140, fetusesCount: pregnant.fetuses.length, ...pregnant };
  const chatState = mode === 'gain' ? one({ metabolism: { hunger: 80 }, pregnant: base }) : one({ metabolism: { sleep: 130 }, pregnant: base });
  if (mode === 'gain') excrete(chatState, { hunger: 60 });
  else touch(chatState);
  return P(chatState).pregnant.fetuses;
}

test('器官好坏是直接损失：胎盘低置的那胎少拿，少掉的不分给别胎', () => {
  const [top, low] = careWith(twinsWithPlacentas({}, { position: { side: 2, height: -1, face: 'posterior' } }), 'gain');
  const overload = getOverloadSupply(2);
  near(got(top), (G / 2) * overload, '宫顶那胎照常');
  near(got(low), (G / 2) * overload * 0.85, '低置 ×0.85');
});

test('疏忽扣分时器官倍率反过来：胎盘差的那胎扣得更多', () => {
  const [good, poor] = careWith(twinsWithPlacentas({}, { efficiency: 0.5 }), 'loss');
  assert.ok(got(poor) < 0 && got(good) < 0, '两胎都扣');
  // 健康存到小数四位，比例只能近似
  assert.ok(Math.abs(got(poor) / got(good) - 2) < 0.01, `效率 0.5 扣两倍：${got(poor) / got(good)}`);
});

test('共用胎盘照份额零和：分得多的多拿、分得少的少拿，整组总量不变', () => {
  const shared = (shares) => careWith({
    fetuses: [fetusAt({ embryoId: 1, nutrientId: 1, sacId: 1, supplyShare: shares[0] }), fetusAt({ embryoId: 2, nutrientId: 1, sacId: 2, supplyShare: shares[1] })],
    nutrients: [{ id: 1, kind: 'placenta', embryoIds: [1, 2], state: 'active', integrity: 1, efficiency: 1, position: { side: 0, height: -3, face: 'posterior' } }],
  }, 'gain');
  const [a, b] = shared([0.6, 0.4]);
  near(got(a) / got(b), 1.5, '0.6 : 0.4');
  const [c, d] = shared([0.5, 0.5]);
  near(got(a) + got(b), got(c) + got(d), '总量与平分时相同');
});

test('受压的胎盘供给 ×0.8', () => {
  const [free, pressed] = careWith(twinsWithPlacentas({}, { compressedBy: 1 }), 'gain');
  near(got(pressed) / got(free), 0.8, '被第 1 胎压住');
});

test('分池：孕中孕内胎跟随宿主的位置', () => {
  const chatState = gainOnce([
    fetusAt({ embryoId: 1, descentStage: -3 }),
    fetusAt({ embryoId: 2, descentStage: -1 }),
    fetusAt({ embryoId: 3, nestedInEmbryoId: 1, descentStage: -1 }),
  ]);
  const [host, , inner] = P(chatState).pregnant.fetuses;
  near(got(inner), got(host), '内胎与宿主同位置同孕龄');
});

test('周结算：按健康比例换算胎重，再往上限一半拉回两成；同健康时既有大小比例不变', () => {
  const [a, b] = settle([fetusAt({ embryoId: 1, weight: 1, health: 70 }), fetusAt({ embryoId: 2, weight: 1.5, health: 70 })]);
  // 两胎超出人类正常窝数：胎重另受整窝超容量的供给拖累（1.7.1）
  near(a.weight, Math.exp((0.7 - 0.5) * 0.034 + Math.log(getOverloadSupply(2)) * FETAL_SUPPLY_WEIGHT_SLOPE), '健康 70%');
  near(b.weight / a.weight, 1.5, '大小比例');
  near(a.health, 70 + (50 - 70) * 0.2, '周回归');
});

test('周结算：往小最多 −0.03；往大较缓（1.7.1），健康满档 +0.017', () => {
  near(settle([fetusAt({ health: 100 })])[0].weight, Math.exp(0.5 * 0.034), '满档');
  near(settle([fetusAt({ health: 0 })])[0].weight, Math.exp(-0.03), '见底');
  near(settle([fetusAt({ health: 50 })])[0].weight, 1, '一半时照标准曲线');
});

test('分池：双胎没有中间，左右位置不影响分配', () => {
  const [a, b] = P(gainOnce([fetusAt({ embryoId: 1 }), fetusAt({ embryoId: 2 })])).pregnant.fetuses;
  near(got(a), got(b), '双胎平分');
});

test('照料加分除以胎儿胃口，不看承载耐受：同样的胎，耐受低的母亲加分一样多（1.5.4）', () => {
  // 胃口 1.3：耐受 1 时耗能 1.3；耐受 0.32 时耗能 1.3 / 0.32 ≈ 4.06（精灵怀双胎那种）
  const sturdy = one({ metabolism: { hunger: 80 }, pregnant: { fetalEnergyDrain: 1.3 } });
  const frail = one({ metabolism: { hunger: 80 }, pregnant: { fetalEnergyDrain: 1.3 / 0.32 } });
  P(frail).bio.breedTolerance = 0.32;
  excrete(sturdy, { hunger: 60 });
  excrete(frail, { hunger: 60 });
  assert.ok(total(sturdy) > 0);
  near0(total(frail), total(sturdy), '耐受低的母亲');
  near0(total(sturdy), G / 2.3, '除以 1 + 胃口');
});

// ── 胎盘老化、延产冻结、保胎（1.7.1）──

/** 单胎、理想胎盘，从 pregnantDays 推进 7 天，回传胎盘 */
function ageWeek(pregnantDays, { stage = '临产期', reproEffects = [], pregnant = {} } = {}) {
  Math.random = () => 0.99;
  const chatState = one({
    base: { stage, reproEffects },
    immune: { metabolism: true, labor: true, miscarriage: true },
    pregnant: { pregnantDays, effectivePregnantDays: pregnantDays, prenatalCare: 'normal', ...pregnant },
  });
  applyToolCall(chatState, { name: 'bsPassedTime', arguments: { day: 7 } });
  return P(chatState).pregnant.nutrients[0];
}

test('胎盘老化：37 周起完整度每孕周 −1%，40 周后每孕周 −3%；37 周前不老化', () => {
  near(ageWeek(250, { stage: '孕晚期' }).integrity, 1, '36 周不老化');
  near(ageWeek(259).integrity, 0.99, '37 周');
  near(ageWeek(280).integrity, 0.97, '40 周');
});

test('延产期胎盘不老化（延产手段整个冻住）', () => {
  near(ageWeek(300, { stage: '延产期', pregnant: { extensionCount: 1, extensionUntilDays: 400 } }).integrity, 1, '延产期');
});

test('保胎药：老化变慢、胎盘每天修复', () => {
  const effect = (strength) => [{ name: '保胎药', effect: 'amnion', strength, fromMinutes: 0, untilMinutes: 1e9 }];
  // 中效：老化 ×0.5（−0.5%），每天修 0.02，一周修满
  near(ageWeek(259, { reproEffects: effect('normal') }).integrity, 1, '中效一周修满');
  const worn = (() => {
    Math.random = () => 0.99;
    const chatState = one({
      base: { stage: '孕晚期', reproEffects: effect('light') },
      immune: { metabolism: true, labor: true, miscarriage: true },
      pregnant: { pregnantDays: 200, effectivePregnantDays: 200, prenatalCare: 'normal' },
    });
    P(chatState).pregnant.nutrients[0].integrity = 0.5;
    applyToolCall(chatState, { name: 'bsPassedTime', arguments: { day: 2 } });
    return P(chatState).pregnant.nutrients[0].integrity;
  })();
  near(worn, 0.52, '轻效每天 +0.01');
});
