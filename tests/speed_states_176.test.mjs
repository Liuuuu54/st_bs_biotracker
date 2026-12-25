// 1.7.6 三轴变速：目标天数、限时切段、零倍率、分娩与恢复共用倍率、状态权限。
import assert from 'node:assert/strict';
import test, { afterEach } from 'node:test';

import * as state from '../scripts/state.js';
import { applyToolCall, setRoutineFetalEventsEnabled, syncNeedTotals } from '../scripts/tools.js';
import { clearSpeedState, setSpeedState } from '../scripts/speed_states.js';
import { idealPlacentas } from './ideal_placentas.mjs';

setRoutineFetalEventsEnabled(false);
const REAL_RANDOM = Math.random;
afterEach(() => { Math.random = REAL_RANDOM; });

const DAY = 1440;
const fetus = (over = {}) => ({ embryoId: 1, fathers: '甲', race: '人类', gender: '女', embryoType: '胎生', weight: 1, tendencyAngle: 0, affinity: 0, ...over });

function one({ base = {}, pregnant = {}, metabolism = {}, ...profile } = {}) {
  const chat = state.createEmptyChatState();
  chat.narrativeDensity = 'immersive';
  chat.minutesPassed = 10 * DAY;
  chat.characters.A = {
    name: 'A', initialized: true,
    profile: {
      base: {
        stage: '孕中期', days: 0, isHere: true, age: 24, race: '人类', bodySize: 4, bustGain: 1.5, allocationBias: 0,
        vitality: 100, libido: 20, uterinePressure: 10, psyStress: 100, vitalityLevel: 4, psyStressLevel: 4,
        eggs: 0, sperms: [], fertilizationDays: 0, latestSexDays: -1, ...base,
      },
      bio: { birthDifficulty: 1, breedTolerance: 1, impregnationDifficulty: 1 },
      pregnant: { pregnantDays: 160, effectivePregnantDays: 160, fetusesCount: 1, fetalEnergyDrain: 0, nutritionBurst: {}, fetuses: [fetus()], ...pregnant },
      experience: {}, immune: {}, intimacy: {},
      metabolism: { excretion: 0, hunger: 0, sleep: 0, milk: 0, odor: 0, companionship: 0, ...metabolism },
      skills: [], talents: [], children: [], notify: {}, ...profile,
    },
  };
  idealPlacentas(chat.characters.A.profile.pregnant);
  syncNeedTotals(chat.characters.A.profile);
  return chat;
}
const P = (chat) => chat.characters.A.profile;
const pass = (chat, hours) => {
  const result = applyToolCall(chat, { name: 'bsPassedTime', arguments: { hour: hours } });
  assert.equal(result.applied, true, result.message);
};
const near = (actual, expected, label = '', eps = 0.02) => assert.ok(Math.abs(actual - expected) < eps, `${label} ${actual} ≠ ${expected}`);
const never = () => { Math.random = () => 0.999; };

test('同來源以最後一次指定目標天數為準，解除後回到另一筆',()=>{
  const p=P(one());
  for(const [name,gestationDays,expected] of [['甲',7,40],['乙',14,20],['甲',1,280]]){
    assert.ok(setSpeedState(p,{name,gestationDays,duration:'permanent',reason:'測試'}).ok);
    assert.equal(state.getGestationEffectiveSpeed(p),expected);
  }
  assert.ok(clearSpeedState(p,'甲').ok);
  assert.equal(state.getGestationEffectiveSpeed(p),20);
});
test('限時凍結半小時，兩小時只推進一個半小時',()=>{
  never();
  const c=one(),control=one();
  assert.ok(setSpeedState(P(c),{name:'暫停',duration:'timed',hours:0.5,reason:'測試',gestation:0,need:0},{now:c.minutesPassed}).ok);
  pass(c,2);pass(control,2);
  near(P(c).pregnant.effectivePregnantDays,160+1.5/24,'孕齡',1e-6);
  near(P(c).metabolism.odor/P(control).metabolism.odor,0.75);
  assert.deepEqual(P(c).speedStates,[]);
});
test('零需求倍率在場與離場快轉保留原存量，陪伴照走',()=>{
  never();
  for(const isHere of [true,false]){
    const c=one({base:{isHere},bio:{needSpeedMultiplier:0},metabolism:{odor:42,sleep:30,companionship:2}});
    pass(c,24);
    assert.equal(P(c).metabolism.odor,42);assert.equal(P(c).metabolism.sleep,30);
    assert.ok(P(c).metabolism.companionship>2);
  }
});
test('前驅與恢復共用0、1、24倍',()=>{
  never();
  for(const laborSpeedMultiplier of [0,1,24]){
    const a=one({base:{stage:'产兆前驱'},pregnant:{prodromalRemainingHours:48,cervicalSeal:80},bio:{laborSpeedMultiplier}});
    pass(a,1);assert.equal(P(a).pregnant.prodromalRemainingHours,48-laborSpeedMultiplier);
    const b=one({base:{stage:'产后恢复',days:0},pregnant:{fetuses:[],fetusesCount:0},bio:{recoveryDays:56,laborSpeedMultiplier}});
    pass(b,24);assert.equal(P(b).base.days,laborSpeedMultiplier);
  }
});

test('只改别栏不动先后，编号不变；玩家指定的天数优先于模型', () => {
  const p = P(one());
  const set = (name, input, source = 'model') => setSpeedState(p, { name, duration: 'permanent', reason: '测试', ...input }, { source });
  assert.ok(set('甲', { gestationDays: 7 }).ok);
  assert.ok(set('乙', { gestationDays: 14 }).ok);
  const ids = Object.fromEntries(p.speedStates.map((item) => [item.name, item.id]));
  assert.ok(set('甲', { need: 2 }).ok);
  assert.equal(state.getGestationEffectiveSpeed(p), 20, '只改需求，仍以乙为准');
  assert.ok(set('甲', { gestationDays: 1 }).ok);
  assert.deepEqual(Object.fromEntries(p.speedStates.map((item) => [item.name, item.id])), ids);
  assert.ok(set('玩家', { gestationDays: 28 }, 'player').ok);
  assert.ok(set('乙', { gestationDays: 2 }).ok);
  assert.equal(state.getGestationEffectiveSpeed(p), 10, '模型后设的不压过玩家');
  assert.equal(set('玩家', { gestationDays: 1 }).ok, false);
  assert.equal(clearSpeedState(p, '玩家').ok, false);
  assert.ok(clearSpeedState(p, '玩家', { source: 'player' }).ok);
  assert.equal(state.getGestationEffectiveSpeed(p), 140, '解除后回到模型最后指定的那笔');
});

test('人类案例：一天、七天怀满与怀胎三年六个月；种族设定不动，需求与分娩照原速', () => {
  never();
  for (const [days, elapsed] of [[1, 0.5], [7, 3.5], [1277, 100]]) {
    const c = one({ pregnant: { pregnantDays: 100, effectivePregnantDays: 100 } });
    const control = one({ pregnant: { pregnantDays: 100, effectivePregnantDays: 100 } });
    P(c).bio.gestationSpeciesSpeed = 1;
    assert.ok(setSpeedState(P(c), { name: '奇胎', gestationDays: days, duration: 'pregnancy', reason: '设定' }).ok);
    pass(c, elapsed * 24); pass(control, elapsed * 24);
    near(P(c).pregnant.effectivePregnantDays, 100 + elapsed * 280 / days, `${days} 天`, 0.05);
    near(P(c).pregnant.pregnantDays, 100 + elapsed, `${days} 天的实际孕日`, 1.001);
    assert.equal(P(c).bio.gestationSpeciesSpeed, 1);
    assert.equal(P(c).bio.needSpeedMultiplier, undefined);
  }
});

test('目标天数取代种族孕速；一般倍率乘在慢族上，碰到上限才夹', () => {
  const p = P(one());
  p.bio.gestationSpeciesSpeed = 0.2;
  assert.ok(setSpeedState(p, { name: '甲', gestation: 5, duration: 'permanent', reason: '测试' }).ok);
  near(state.getGestationEffectiveSpeed(p), 1);
  assert.ok(setSpeedState(p, { name: '乙', gestationDays: 28, duration: 'permanent', reason: '测试' }).ok);
  near(state.getGestationEffectiveSpeed(p), 50, '10 倍再乘 5');
  assert.ok(setSpeedState(p, { name: '丙', gestation: 100, duration: 'permanent', reason: '测试' }).ok);
  assert.equal(state.getGestationEffectiveSpeed(p), 280);
});

test('一次跳过与逐小时推进同样结果；中途改速只影响之后', () => {
  never();
  const make = () => { const c = one({ bio: { needSpeedMultiplier: 3 } }); P(c).bio.gestationTargetDays = 40; return c; };
  const jump = make(), steps = make();
  pass(jump, 10);
  for (let i = 0; i < 10; i += 1) pass(steps, 1);
  near(P(jump).pregnant.effectivePregnantDays, P(steps).pregnant.effectivePregnantDays, '孕日', 1e-6);
  near(P(jump).metabolism.odor, P(steps).metabolism.odor, '臭意', 0.5);
  const before = P(jump).pregnant.effectivePregnantDays;
  delete P(jump).bio.gestationTargetDays;
  pass(jump, 24);
  near(P(jump).pregnant.effectivePregnantDays, before + 1, '改回原速', 1e-6);
});

test('妊娠停住：实际孕日照走，胎儿不长、阶段不变', () => {
  never();
  const c = one();
  assert.ok(setSpeedState(P(c), { name: '封胎', gestation: 0, duration: 'condition', condition: '解封', reason: '测试' }).ok);
  pass(c, 24 * 10);
  assert.equal(P(c).pregnant.effectivePregnantDays, 160);
  near(P(c).pregnant.pregnantDays, 170, '实际孕日', 1.001);
  assert.equal(P(c).base.stage, '孕中期');
  assert.equal(P(c).speedStates.length, 1, '条件要剧情确认，不自己解除');
});

test('产后恢复倍率走完回到周期；「本次妊娠」的状态跟着结束，长期的留着', () => {
  never();
  const c = one({ base: { stage: '产后恢复', days: 0 }, pregnant: { fetuses: [], fetusesCount: 0 }, bio: { recoveryDays: 48, laborSpeedMultiplier: 24 } });
  assert.ok(setSpeedState(P(c), { name: '本胎', need: 2, duration: 'pregnancy', reason: '测试' }).ok);
  assert.ok(setSpeedState(P(c), { name: '体质', need: 0.5, duration: 'permanent', reason: '测试' }).ok);
  pass(c, 24);
  assert.equal(P(c).base.stage, '产后恢复');
  for (let day = 0; day < 400 && ['产后恢复', '回归期'].includes(P(c).base.stage); day += 1) {
    assert.equal(P(c).speedStates.length, 2, '恢复与回归期还算这一胎');
    pass(c, 24);
  }
  assert.ok(!['产后恢复', '回归期'].includes(P(c).base.stage));
  pass(c, 1);
  assert.deepEqual(P(c).speedStates.map((item) => item.name), ['体质']);
});

test('代谢免疫的角色：需求倍率不起作用，妊娠照变速', () => {
  never();
  const c = one({ immune: { metabolism: true }, bio: { needSpeedMultiplier: 10 } });
  P(c).bio.gestationTargetDays = 28;
  pass(c, 24);
  near(P(c).pregnant.effectivePregnantDays, 170, '孕日', 1e-6);
  assert.equal(P(c).metabolism.odor, 0);
});
