// 1.8.0：各胚型共用一套胎位公式，只看身体长轴偏离产道几度；后果分到时间、疼痛、疲劳与宫脱。
import assert from 'node:assert/strict';
import test from 'node:test';

import { calculatePositionDifficulty, getLaborObstruction, getPositionSkew, POSITION_SKEW_EFFECTS } from '../scripts/tools.js';

const TYPES = ['胎生', '卵胎生', '卵生', '胎转卵生'];
const skew = (embryoType, angle) => getPositionSkew(angle, { embryoType, race: '人类' });
const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} ≠ ${expected}`);

test('四种胚型同一套：头朝下与尾朝下都算对正，偏 15° 内是 0，75° 起是 1，中间照比例', () => {
  for (const type of TYPES) {
    for (const angle of [0, 15, 165, 180, 195, 345, 360]) near(skew(type, angle), 0);
    for (const angle of [75, 90, 105, 255, 270, 285]) near(skew(type, angle), 1);
    for (const angle of [45, 135, 225, 315]) near(skew(type, angle), 0.5);
  }
});

test('越歪越难：从对正转到横放一路不会变轻', () => {
  for (const type of TYPES) for (let angle = 1; angle <= 90; angle += 1) assert.ok(skew(type, angle) >= skew(type, angle - 1), `${type} ${angle}°`);
});

test('时间只小幅增加：对正 1.0、斜 45° 1.125、横放 1.25', () => {
  for (const type of TYPES) [[0, 1], [180, 1], [45, 1.125], [90, 1.25]].forEach(([angle, expected]) => near(calculatePositionDifficulty(angle, { embryoType: type }), expected));
  assert.equal(POSITION_SKEW_EFFECTS.time, 0.25);
});

test('不定型没有胎位难易，任何角度都是 1.0', () => {
  for (let angle = 0; angle < 360; angle += 15) near(calculatePositionDifficulty(angle, { embryoType: '不定型', race: '史萊姆' }), 1);
});

test('真实分娩的横位卡住：胎生、卵胎生与锁定生胎的胎转卵生；蛋与不定型不卡', () => {
  const blocked = (embryoType, extra, kind, angle = 90) => getLaborObstruction({
    base: { stage: '第二产程', isHere: true, race: '人类' }, immune: { realisticLabor: true }, bio: {},
    pregnant: {
      effectivePregnantDays: 265, laborPhase: '胎体下降', presentingEmbryoId: 1,
      fetuses: [{ embryoId: 1, embryoType, tendencyAngle: angle, weight: 1, health: 50, race: '人类', nutrientId: 1, conceivedAtDays: 0, ...extra }],
      nutrients: [{ id: 1, kind, state: 'active', embryoIds: [1], integrity: 1, reserve: 1 }],
    },
  })?.type === 'transverse';
  assert.equal(blocked('胎生', {}, 'placenta'), true);
  assert.equal(blocked('卵胎生', {}, 'yolk'), true);
  assert.equal(blocked('胎转卵生', { shellFate: 'live' }, 'placenta'), true);
  assert.equal(blocked('胎转卵生', { shellFate: 'live' }, 'placenta', 45), false, '斜位不卡');
  assert.equal(blocked('胎转卵生', { shellFate: 'egg' }, 'yolk'), false);
  assert.equal(blocked('卵生', {}, 'yolk'), false);
  assert.equal(blocked('不定型', {}, 'amorphous'), false);
});
