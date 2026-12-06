// 异期复孕：已在妊娠中再次受精，两胎孕龄不同步，最后一起生下来。
//
// 受精是机率性的，所以凡是「要不要受精成立」的判定都把 Math.random 钉死：
// 回传 0 时每一次机率判定都通过，能证明闸门开着；不钉死的话测试会随机红。
import assert from 'node:assert/strict';
import test, { afterEach } from 'node:test';

import * as state from '../scripts/state.js';
import { applyToolCall, isFetusKnownToCharacter } from '../scripts/tools.js';
import { deriveFetusTags } from '../scripts/fetus_tags.js';
import { forceEggsToConceive } from './conception_helpers.mjs';

const REAL_RANDOM = Math.random;
afterEach(() => { Math.random = REAL_RANDOM; });
const alwaysHit = () => { Math.random = () => 0; };

const fetus = (over = {}) => ({
  embryoId: 1, fathers: '甲', race: '人类', gender: '女', embryoType: '胎生',
  weight: 1, tendencyAngle: 0, affinity: 0, ...over,
});
/** 直接种一颗已著床、已揭晓的异期胎，绕开机率 */
const lateFetus = (over = {}) => fetus({
  embryoId: 2, fathers: '乙', gender: '男', weight: 0.7,
  conceivedAtDays: 40, revealed: true, tags: ['superfetation'], ...over,
});

function one(baseOver = {}, pregnantOver = {}) {
  const chatState = state.createEmptyChatState();
  chatState.characters['A'] = {
    name: 'A', initialized: true,
    profile: {
      base: {
        stage: '孕早期', days: 0, isHere: true, age: 24, race: '人类',
        vitality: 100, libido: 20, uterinePressure: 10, psyStress: 30,
        vitalityLevel: 4, psyStressLevel: 4,
        eggs: 0, sperms: [], fertilizationDays: 0, latestSexDays: -1, ...baseOver,
      },
      bio: { birthDifficulty: 1, breedTolerance: 1, impregnationDifficulty: 0.2 },
      pregnant: {
        pregnantDays: 20, effectivePregnantDays: 20, fetusesCount: 1,
        fetalEnergyDrain: 0.1, amnionDurability: 100, fetuses: [fetus()],
        ...pregnantOver,
      },
      experience: {}, immune: { metabolism: true }, metabolism: {},
      skills: [], talents: [], children: [], notify: {},
    },
  };
  return chatState;
}
const P = (chatState) => chatState.characters['A'].profile;
const step = (chatState, day = 1) => applyToolCall(chatState, { name: 'bsPassedTime', arguments: { day } });
const lateOf = (chatState) => P(chatState).pregnant.fetuses.find((f) => f.conceivedAtDays !== undefined);

/** 灌一份新精液、补一颗卵，并把这颗卵的门槛压到极低：闸门开着就一定中 */
function armSperm(chatState) {
  const base = P(chatState).base;
  delete base.spermPool;
  base.spermContacts = [];
  base.sperms = [{ male: '乙', race: '人类', value: 100 }];
  base.eggs = 1;
  forceEggsToConceive(chatState, 'A');
}

test('孕早期可以再次受精，新胚胎带 superfetation 标签且待著床', () => {
  alwaysHit();
  const chatState = one();
  armSperm(chatState);
  step(chatState);
  const late = lateOf(chatState);
  assert.ok(late, '孕早期内应能再次受精');
  assert.equal(late.pendingImplantation, true);
  assert.ok(late.conceivedAtDays > 0, '要记下受精当下的共用时钟');
  assert.deepEqual(deriveFetusTags(late, { carrierName: 'A' }), ['superfetation']);
  assert.equal(P(chatState).pregnant.fetuses.length, 2, '先来那胎不受影响');
  assert.equal(P(chatState).base.sperms[0].value, 90, '受精只读取有效精液量，不得额外扣除或清空可见残留');
});

test('胎重按落后进度打折，且乘在既有的种族混血偏移之上', () => {
  alwaysHit();
  const chatState = one();
  armSperm(chatState);
  step(chatState);
  const late = lateOf(chatState);
  // 1.3.0 起受精胎重只剩性别与体型系数（时机与天生变异移到健康上限）：
  // 男 ×1.05、女 ÷1.05，同族的 weightRatio 为 1.0；再乘上异期折扣 (1 − 落后/280)²
  const penalty = (1 - (late.conceivedAtDays / 280)) ** 2;
  const sex = late.gender === '男' ? 1.05 : late.gender === '女' ? 1 / 1.05 : 1;
  const expected = sex * penalty;
  assert.ok(Math.abs(late.weight - expected) < 0.01,
    `应为 ${expected.toFixed(3)}，实际 ${late.weight.toFixed(3)}`);
  assert.ok(late.weight < sex, '落后的胎应比没打折的胎轻');
});

test('孕中期以后不再受精，即使机率全中', () => {
  alwaysHit();
  const chatState = one({ stage: '孕中期' }, { pregnantDays: 100, effectivePregnantDays: 100 });
  for (let i = 0; i < 5; i += 1) { armSperm(chatState); step(chatState); }
  assert.equal(lateOf(chatState), undefined, '孕中期不该再受精');
});

test('假孕期不会因为异期复孕转成真妊娠', () => {
  alwaysHit();
  const chatState = one({ stage: '假孕期' }, {
    fetuses: [], fetusesCount: 0, pregnantDays: 10, effectivePregnantDays: 10,
  });
  for (let i = 0; i < 5; i += 1) { armSperm(chatState); step(chatState); }
  assert.equal(P(chatState).pregnant.fetuses.length, 0, '假孕期不该凭空长出胎儿');
});

test('回归期不会被异期复孕插队', () => {
  alwaysHit();
  // 真实的回归期孕龄是 0：给非零值会触发妊娠阶段推导，被改写成孕早期
  const chatState = one({ stage: '回归期' }, {
    pregnantDays: 0, effectivePregnantDays: 0,
    wombReturn: { returner: 'B', totalHours: 48, remainingHours: 48 },
    fetuses: [fetus({ tags: ['rebirth'], weight: 3 })],
  });
  // 只推 1 小时：回归期还剩 48 小时，别让它走完转进孕早期
  for (let i = 0; i < 3; i += 1) {
    armSperm(chatState);
    applyToolCall(chatState, { name: 'bsPassedTime', arguments: { hour: 1 } });
  }
  assert.equal(P(chatState).base.stage, '回归期');
  assert.equal(lateOf(chatState), undefined);
});

test('揭晓之前模型与追踪页都看不到这一胎', () => {
  const chatState = one({}, {
    pregnantDays: 100, effectivePregnantDays: 100, fetusesCount: 2,
    fetuses: [fetus(), lateFetus({ revealed: undefined })],
  });
  const late = lateOf(chatState);
  assert.equal(isFetusKnownToCharacter(late), false, '未揭晓不可见');
  assert.equal(P(chatState).pregnant.fetuses.filter(isFetusKnownToCharacter).length, 1);
  // 待著床的更不可见
  assert.equal(isFetusKnownToCharacter(lateFetus({ pendingImplantation: true })), false);
});

test('进入孕中期才揭晓，可见胎数同时增加', () => {
  // 停在孕早期末尾，晚到那胎已经著床但还没揭晓
  const chatState = one({ stage: '孕早期' }, {
    pregnantDays: 78, effectivePregnantDays: 78, fetusesCount: 2,
    fetuses: [fetus(), lateFetus({ conceivedAtDays: 30, revealed: undefined })],
  });
  step(chatState);
  assert.equal(P(chatState).base.stage, '孕早期', '还在孕早期');
  assert.equal(lateOf(chatState).revealed, undefined, '孕早期内不该揭晓');
  assert.equal(P(chatState).pregnant.fetuses.filter(isFetusKnownToCharacter).length, 1, '揭晓前只看得到 1 胎');

  while (P(chatState).base.stage === '孕早期') step(chatState);
  assert.equal(P(chatState).base.stage, '孕中期');
  assert.equal(lateOf(chatState).revealed, true, '进入孕中期即揭晓');
  assert.equal(P(chatState).pregnant.fetuses.filter(isFetusKnownToCharacter).length, 2, '揭晓后胎数才增加');
});

test('一次推进跨进孕中期时，揭晓提示与阶段提示并存', () => {
  const chatState = one({ stage: '孕早期' }, {
    pregnantDays: 78, effectivePregnantDays: 78, fetusesCount: 2,
    fetuses: [fetus(), lateFetus({ conceivedAtDays: 30, revealed: undefined })],
  });
  step(chatState, 28);
  assert.equal(P(chatState).base.stage, '孕中期');
  assert.equal(lateOf(chatState).revealed, true);
  assert.match(P(chatState).notify.firstly, /进入了孕中期/);
  assert.match(P(chatState).notify.firstly, /另有 1 胎/, '揭晓提示不能被阶段提示盖掉');
});

test('每胎用自己的孕龄，不是共用时钟', () => {
  const chatState = one({ stage: '孕中期' }, {
    pregnantDays: 100, effectivePregnantDays: 100, fetusesCount: 2,
    fetuses: [fetus(), lateFetus()],
  });
  step(chatState);
  const shared = P(chatState).pregnant.effectivePregnantDays;
  const ownAge = shared - lateOf(chatState).conceivedAtDays;
  assert.ok(Math.abs(ownAge - (shared - 40)) < 0.001);
  assert.ok(ownAge > 0 && ownAge < shared, `晚到者年龄 ${ownAge} 应小于共用时钟 ${shared}`);
});

test('待著床的胚胎撞上孕中期会被清掉，不会活到分娩变成孩子', () => {
  const chatState = one({ stage: '孕早期' }, {
    pregnantDays: 94, effectivePregnantDays: 94, fetusesCount: 2,
    fetuses: [fetus(), lateFetus({ conceivedAtDays: 94, pendingImplantation: true, revealed: undefined })],
  });
  for (let i = 0; i < 20 && P(chatState).base.stage === '孕早期'; i += 1) step(chatState);
  assert.equal(P(chatState).base.stage, '孕中期');
  // 清除发生在进入孕中期后的第一个 tick：processSimpleConception 跑在阶段推进之前，
  // 转期那一拍看到的还是孕早期
  step(chatState);
  assert.equal(P(chatState).pregnant.fetuses.length, 1, '待著床的应被清掉');
  assert.equal(P(chatState).pregnant.fetuses[0].fathers, '甲', '先来那胎必须留着');
});

test('异期胎著床失败时只掉自己，先来那胎不受影响', () => {
  // 卵子品质 0.25 → 著床失败率 0.4（1.5.3 起照卵子品质，不看活力）；着床骰子由池的种子决定，
  // 依序试种子，取第一个会失败的（找得到是确定的，不靠运气）
  const make = () => one({ stage: '孕早期', fertilizationDays: 99 }, {
    pregnantDays: 30, effectivePregnantDays: 30, fetusesCount: 2,
    fetuses: [fetus(), lateFetus({ conceivedAtDays: 25, pendingImplantation: true, revealed: undefined, eggQuality: 0.25 })],
  });
  let chatState = null;
  for (let index = 0; index < 50 && !chatState; index += 1) {
    const candidate = make();
    forceEggsToConceive(candidate, 'A', { seed: `implant-fail-${index}`, threshold: 1e9 });
    step(candidate);
    if (P(candidate).pregnant.fetuses.length === 1) chatState = candidate;
  }
  assert.ok(chatState, '五十个种子里总有失败的（失败率 40%）');
  assert.equal(P(chatState).pregnant.fetuses.length, 1, '只该掉待著床那一颗');
  assert.equal(P(chatState).pregnant.fetuses[0].fathers, '甲');
  assert.equal(P(chatState).base.stage, '胚前期', '先来那胎的妊娠不该被清掉');
});

test('两胎一起生，异期标签跟到孩子身上', () => {
  const chatState = one({ stage: '孕中期' }, {
    pregnantDays: 100, effectivePregnantDays: 100, fetusesCount: 2,
    fetuses: [fetus(), lateFetus()],
  });
  for (let i = 0; i < 400 && P(chatState).base.stage !== '产后恢复'; i += 1) step(chatState);
  const children = P(chatState).children;
  assert.equal(children.length, 2, '必须一起生下来');
  assert.deepEqual(children.map((c) => c.fathers).sort(), ['乙', '甲']);
  const lateChild = children.find((c) => c.fathers === '乙');
  assert.deepEqual(lateChild.tags, ['superfetation'], '标签要跟到孩子身上');
  // 无人照料时两胎都会亏，但供养赤字按各自孕龄分摊、单周有上限，不会双双压到地板，
  // 晚到那胎受精时的胎重折扣在出生时仍看得出来。
  const firstChild = children.find((c) => c.fathers === '甲');
  assert.ok(lateChild.birthWeightRatio < firstChild.birthWeightRatio, '晚到那胎出生时仍较小');
  assert.ok(lateChild.birthWeightRatio > 0.33, '不会被赤字压到地板');
});

test('只有待著床胚胎时不能分娩', () => {
  const chatState = one({ stage: '孕早期' }, {
    fetusesCount: 1,
    fetuses: [lateFetus({ conceivedAtDays: 10, pendingImplantation: true, revealed: undefined })],
  });
  const result = applyToolCall(chatState, { name: 'bsChildbirth', arguments: { female: 'A' } });
  assert.equal(result.applied, false);
  assert.equal(P(chatState).children.length, 0);
});

test('母胎互动不会挑到待著床的胚胎', () => {
  const chatState = one({ stage: '孕中期' }, {
    pregnantDays: 100, effectivePregnantDays: 100, fetusesCount: 1,
    fetuses: [lateFetus({ conceivedAtDays: 10, pendingImplantation: true, revealed: undefined })],
  });
  const result = applyToolCall(chatState, {
    name: 'bsFetalEvent',
    arguments: { female: 'A', time: '当天', kind: 'bonding', change: 'slight_increase', content: '胎动' },
  });
  assert.equal(result.applied, false, '没有已著床的胎儿时不该生效');
});
