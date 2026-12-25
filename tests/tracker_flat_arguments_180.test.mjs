// 真机测试（deepseek-flash）：模型没包 arguments，参数写在工具名旁边，整笔被当成空参数丢掉
import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeTrackerCall } from '../scripts/tracker.js';

test('参数写在工具名旁边也收；有包 arguments 的照旧', () => {
  assert.deepEqual(normalizeTrackerCall({ name: 'bsPassedTime', day: 3 }).arguments, { day: 3 });
  assert.deepEqual(normalizeTrackerCall({ id: 'x', type: 'function', tool: 'bsSetDescription', female: '凛', options: { a: 1 } }).arguments, { female: '凛', options: { a: 1 } });
  assert.deepEqual(normalizeTrackerCall({ name: 'bsPassedTime', arguments: { day: 1 }, day: 3 }).arguments, { day: 1 });
  assert.deepEqual(normalizeTrackerCall({ name: 'bsPassedTime', arguments: {} }).arguments, {});
  assert.deepEqual(normalizeTrackerCall({ function: { name: 'bsPassedTime', arguments: '{"day":2}' } }).arguments, '{"day":2}');
  assert.deepEqual(normalizeTrackerCall({ name: 'bsPassedTime' }).arguments, {});
});
