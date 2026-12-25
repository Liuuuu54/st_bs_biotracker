// 百科的套子可靠度与事后避孕成功率要让模型知道：只给分级描述、不给数字，0 即本世界没有这种手段
import assert from 'node:assert/strict';
import test from 'node:test';

import { contraceptionLevels } from '../scripts/reproductive.js';
import { buildMainFlowStatePrompt, buildTrackerSystemPrompt } from '../scripts/prompts/rules.js';

// 事后药的可靠度写在药上；0 以「名录里没有」表示
const drugs = (emergency = 0.8) => [{ name: '避孕药', effects: [{ effect: 'pill' }] }, ...(emergency ? [{ name: '事后药', effects: [{ effect: 'emergency' }], reliability: emergency }] : [])];
const payloadWith = (reproductiveSettings, emergency) => ({
  existing_state: { A: { name: 'A', profile: {} } },
  contraception_levels: contraceptionLevels(reproductiveSettings, drugs(emergency)),
});

test('可靠度依门槛分级，预设 0.95／0.8 都算大致可靠', () => {
  assert.deepEqual(contraceptionLevels({}, drugs()), { condom: 'reliable', emergency: 'reliable', pill: 'reliable' });
  assert.deepEqual(contraceptionLevels({ condomReliability: 0 }, drugs(0)), { condom: 'none', emergency: 'none', pill: 'reliable' });
  assert.deepEqual(contraceptionLevels({ condomReliability: 0.3 }, drugs(0.2)), { condom: 'poor', emergency: 'poor', pill: 'reliable' });
  assert.deepEqual(contraceptionLevels({ condomReliability: 0.7 }, drugs(0.5)), { condom: 'unreliable', emergency: 'unreliable', pill: 'reliable' });
  assert.deepEqual(contraceptionLevels({ condomReliability: 1 }, drugs(1)), { condom: 'certain', emergency: 'certain', pill: 'reliable' });
  assert.deepEqual(contraceptionLevels({ condomReliability: -1 }, drugs(2)), { condom: 'none', emergency: 'certain', pill: 'reliable' }, '超出 0～1 先截断');
});

test('30% 的套子在追踪与主流提示词里都写成很不牢靠，不带数字', () => {
  const payload = payloadWith({ condomReliability: 0.3 });
  for (const prompt of [buildTrackerSystemPrompt('', null, payload), buildMainFlowStatePrompt(payload)]) {
    assert.match(prompt, /\[本世界的避孕手段\]/);
    assert.match(prompt, /屏障式避孕.*很不牢靠/);
    assert.match(prompt, /事后避孕.*多数有效，但不保证/);
    const block = prompt.split('[本世界的避孕手段]\n')[1].split('\n').slice(0, 2).join('\n');
    assert.ok(!/\d/.test(block), '不给确切数字');
  }
});

test('设 0 时注明本世界不存在；工具名只出现在追踪提示词', () => {
  const payload = payloadWith({ condomReliability: 0 }, 0);
  const tracker = buildTrackerSystemPrompt('', null, payload);
  assert.match(tracker, /屏障式避孕.*本世界不存在.*hasCondom=true/);
  assert.match(tracker, /事后避孕.*本世界不存在.*effect=emergency/);
  const mainflow = buildMainFlowStatePrompt(payload);
  assert.match(mainflow, /屏障式避孕.*本世界不存在，剧情不得出现。/);
  assert.match(mainflow, /事后避孕.*本世界不存在，剧情不得出现。/);
  assert.ok(!/hasCondom|bsAbortion|bsReproductiveIntervention/.test(mainflow), '主流模型不能调用工具');
});

test('成败由系统结算：主流这一轮不自己写破裂或漏出、不把事后避孕写成确定；追踪照实记戴套', () => {
  const payload = payloadWith({ condomReliability: 0.2 }, 0.5);
  const mainflow = buildMainFlowStatePrompt(payload);
  assert.match(mainflow, /屏障式避孕.*很不牢靠.*由系统结算，下一轮才会告诉你；这一轮正文不要自己写破裂、滑脱或漏出/);
  assert.match(mainflow, /事后避孕.*有没有效由系统结算，角色当下不会知道/);
  assert.ok(!/hasCondom/.test(mainflow));
  const tracker = buildTrackerSystemPrompt('', null, payload);
  assert.match(tracker, /屏障式避孕.*即使正文写了破裂、滑脱或漏出也照传，成败由系统结算，不要改记成没戴套/);
});

test('payload 没带分级时不加这一段', () => {
  assert.ok(!buildTrackerSystemPrompt('', null, {}).includes('本世界的避孕手段'));
});
