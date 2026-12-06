// 著床当下的孕龄：一次推进很多天不能把同一段时间算两次；长周期、快孕速的物种著床时仍在孕早期
import assert from 'node:assert/strict';
import test, { afterEach } from 'node:test';

import * as state from '../scripts/state.js';
import { getRacePhysiologyProfile } from '../scripts/race_config.js';
import { applyToolCall } from '../scripts/tools.js';
import { forceEggsToConceive } from './conception_helpers.mjs';

const REAL_RANDOM = Math.random;
afterEach(() => { Math.random = REAL_RANDOM; });

function conceive(race = '人类') {
  Math.random = () => 0.01;
  const chatState = state.createEmptyChatState();
  const character = state.createDefaultFemaleState('A');
  character.initialized = true;
  character.profile.base.age = 22;
  character.profile.base.race = race;
  character.profile.bio = { ...character.profile.bio, ...getRacePhysiologyProfile(race) };
  character.profile.base.stage = '排卵期';
  character.profile.base.days = 0;
  character.profile.base.eggs = 1;
  chatState.characters.A = character;
  applyToolCall(chatState, { name: 'bsAddSperm', arguments: { female: 'A', male: 'M', race, action: 'insert', amount: 0 } });
  applyToolCall(chatState, { name: 'bsAddSperm', arguments: { female: 'A', male: 'M', race, action: 'deposit', amount: 20 } });
  // 固定种子：着床失败（约 5%）也是种子决定的，这里取一个会着床的
  forceEggsToConceive(chatState, 'A', { seed: 'gestation' });
  return chatState;
}

const pass = (chatState, day) => applyToolCall(chatState, { name: 'bsPassedTime', arguments: { day } });
const pregnancy = (chatState) => chatState.characters.A.profile;

test('受精后一次推进 30 天与每天推进一样：受精 30 天加产科偏移 14 天，著床那一步不再重复加', () => {
  const jump = conceive();
  pass(jump, 30);
  const daily = conceive();
  for (let day = 0; day < 30; day += 1) pass(daily, 1);
  assert.equal(pregnancy(jump).base.stage, '孕早期', '44 天已过胚前期的 35 天');
  assert.equal(Math.round(pregnancy(jump).pregnant.effectivePregnantDays), 44);
  assert.equal(Math.round(pregnancy(daily).pregnant.effectivePregnantDays), 44);
});

test('人类著床当下仍是第 20 天', () => {
  const chatState = conceive();
  // 逐小时推进：受精落在第一拍开头那一瞬间，着床在受精 6 天后（第 145 个小时跨过去）
  let hours = 0;
  while (pregnancy(chatState).base.stage !== '胚前期' && hours < 30 * 24) { applyToolCall(chatState, { name: 'bsPassedTime', arguments: { hour: 1 } }); hours += 1; }
  assert.equal(hours, 6 * 24 + 1);
  assert.equal(Math.round(pregnancy(chatState).pregnant.effectivePregnantDays), 20);
});

test('天使的长周期改由乏情期表达，著床孕龄回到正常；孕速 10 倍的怪鸟类著床落在 5 周内', () => {
  // 天使活动周期 42 天：着床前 9 天、产科偏移 21 天，×孕速 0.8 再过曲线约 23
  // 怪鸟类（1.6.6 周期 5.1 天、孕速 10）著床只要 1.1 天：落点 31.4 在胚前期；每天推进时那一步多出的 0.9 天照孕速 10 加上去，约 40，已进孕早期
  for (const [race, expected] of [['天使', 23], ['怪鸟类', 40]]) {
    const chatState = conceive(race);
    let days = 0;
    const firstTrimester = () => ['胚前期', '孕早期'].includes(pregnancy(chatState).base.stage);
    while (!firstTrimester() && days < 200) { pass(chatState, 1); days += 1; }
    const age = pregnancy(chatState).pregnant.effectivePregnantDays;
    assert.ok(firstTrimester(), race);
    assert.ok(age < 98, `${race} 著床孕龄 ${age}`);
    assert.ok(Math.abs(age - expected) <= 2, `${race} 著床孕龄 ${age}，预期约 ${expected}`);
  }
});
