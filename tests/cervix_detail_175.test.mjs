import test from 'node:test';
import assert from 'node:assert/strict';
import { describeCervix } from '../scripts/cervix_detail.js';

test('宫颈特写与黏液栓阈值一致，延产晶锁优先，不推测见红和宫口开度', () => {
  const states = [[100, '黏液栓完整'], [60.1, '黏液栓完整'], [60, '宫颈黏液增多'],
    [40.1, '宫颈黏液增多'], [40, '黏液栓松脱'], [0.1, '黏液栓松脱'], [0, '黏液栓已脱落']];
  for (const [cervicalSeal, state] of states) {
    const gestationView = { cervicalSeal, pools: [{ medium: 'amniotic', ruptured: true }] };
    assert.equal(describeCervix({ gestationView }), state);
    assert.equal(describeCervix({ gestationView, extensionSeal: true }), '延产封口');
  }
});

test('没有宫颈状态的旧图与非妊娠图不生成特写入口', () => {
  for (const layout of [null, {}, { gestationView: null }, { gestationView: { cervicalSeal: null } }]) {
    assert.equal(describeCervix(layout), '');
  }
});
