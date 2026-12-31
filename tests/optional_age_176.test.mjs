import test from 'node:test';
import assert from 'node:assert/strict';
import { createDefaultFemaleState, createEmptyChatState } from '../scripts/state.js';
import { registrationEarthAge } from '../scripts/calendar.js';
import { applyRegistryResult } from '../scripts/registry.js';
import { applyToolCall } from '../scripts/tools.js';
import { buildRegistrySystemPrompt } from '../scripts/prompts/rules.js';

test('未記錄年齡不抽生日，註冊與時間推進都維持 null', () => {
  assert.equal(createDefaultFemaleState().profile.base.age, null);
  for (const age of [null, undefined, '', '  ']) {
    assert.equal(registrationEarthAge(age, null, 0, { random: assert.fail }), null);
    const chat = createEmptyChatState();
    applyRegistryResult(chat, { name: '甲', profile: { base: { age } } });
    const base = () => chat.characters['甲'].profile.base;
    assert.equal(base().age, null);
    assert.equal(base().bodyChangedAtMinute, null);
    applyToolCall(chat, { name: 'bsPassedTime', arguments: { day: 1 } });
    assert.ok(chat.minutesPassed >= 1440);
    assert.equal(base().age, null);
    assert.equal(base().bodyChangedAtMinute, null);
  }
});

test('已知歲數保留，重新註冊未填不覆蓋舊值，仍可增齡', () => {
  for (const age of [0, 30.5]) {
    const chat = createEmptyChatState();
    for (const input of [age, null]) {
      applyRegistryResult(chat, { name: '甲', profile: { base: { age: input } } }, { random: () => 0 });
      assert.equal(chat.characters['甲'].profile.base.age, age);
    }
    applyToolCall(chat, { name: 'bsPassedTime', arguments: { day: 1 } });
    assert.ok(Math.abs(chat.characters['甲'].profile.base.age - age - 1 / 365) < 1e-8);
  }
});

test('註冊不要求推估歲數', () => {
  const prompt = buildRegistrySystemPrompt({});
  assert.match(prompt, /没有明确岁数填 null/);
  assert.doesNotMatch(prompt, /未成年|base.age 除外|推估一个合理年龄/);
});
