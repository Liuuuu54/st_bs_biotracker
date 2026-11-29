import assert from 'node:assert/strict';
import test from 'node:test';
import {
  SUPERFETATION_CHANCE_FACTOR, getSuperfetationBreakpoints, getSuperfetationDecay, getSuperfetationTimeScale,
} from '../scripts/superfetation_curve.js';

const near = (actual, expected, eps = 1e-12) => assert.ok(Math.abs(actual - expected) <= eps, `${actual} != ${expected}`);

test('异期曲线照第 4、8、12 周（有效孕日）折：1 → 1 → 0.6 → 0.1 → 窗口末端 0', () => {
  near(getSuperfetationDecay(0, 92), 1);
  near(getSuperfetationDecay(28, 92), 1);
  near(getSuperfetationDecay(42, 92), 0.8);
  near(getSuperfetationDecay(56, 92), 0.6);
  near(getSuperfetationDecay(70, 92), 0.35);
  near(getSuperfetationDecay(84, 92), 0.1);
  near(getSuperfetationDecay(88, 92), 0.05);
  near(getSuperfetationDecay(92, 92), 0);
  near(getSuperfetationDecay(120, 92), 0);
  near(getSuperfetationDecay(10, 0), 0);
});

test('人类第 12 周（有效孕日 84，窗口 92）还有一丁点机率', () => {
  near(getSuperfetationDecay(84, 92) * SUPERFETATION_CHANCE_FACTOR, 0.035);
});

test('窗口比第 12 周早关的种族照同一条线走，到窗口末端直接归零', () => {
  near(getSuperfetationDecay(60, 70), 0.6 - 0.5 * 4 / 28);
  near(getSuperfetationDecay(70, 70), 0);
  assert.deepEqual(getSuperfetationBreakpoints(70), [28, 56]);
});

test('折点就是时间线的切段边界', () => {
  assert.deepEqual(getSuperfetationBreakpoints(90), [28, 56, 84]);
  assert.deepEqual(getSuperfetationBreakpoints(0), []);
});

test('混合池的逐段直线系数与折线一致，正好在折点时取后一段', () => {
  for (const [start, speed, window] of [[20, 1, 90], [28, 1, 90], [40, 0.5, 90], [56, 2, 90], [84, 1, 90], [86, 1.3, 92], [60, 1, 70]]) {
    const { initial, slopePerDay } = getSuperfetationTimeScale(start, window, speed);
    near(initial, SUPERFETATION_CHANCE_FACTOR * getSuperfetationDecay(start, window));
    // 往后走一小步（不跨折点）仍落在折线上
    const dt = 0.5;
    near(initial + slopePerDay * dt, SUPERFETATION_CHANCE_FACTOR * getSuperfetationDecay(start + dt * speed, window), 1e-12);
  }
  assert.deepEqual(getSuperfetationTimeScale(90, 90, 1), { initial: 0, slopePerDay: 0 });
});
