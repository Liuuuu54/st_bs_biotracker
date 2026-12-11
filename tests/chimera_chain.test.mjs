// 嵌合可以一再融合（与同卵分裂对称）：最多 5 颗受精卵，合成 n 颗要过 q^(n-1)。
import assert from 'node:assert/strict';
import test from 'node:test';

import { applyChimeraFusion, calculateChimeraFusionProbability } from '../scripts/tools.js';

const embryo = (embryoId, over = {}) => ({
  embryoId, fathers: `父${embryoId}`, fatherRace: '人类', race: '人类', embryoType: '胎生', gender: '女',
  weight: 1, tendencyAngle: 0, affinity: 0, amnionDurability: 100, fusionCheckedWith: [], tags: [], contactIds: [embryoId], ...over,
});
const profileWith = (fetuses, reproEffects = []) => ({
  base: { stage: '黄体期', fertilizationDays: 2, reproEffects },
  bio: {},
  pregnant: { fetuses, fetusesCount: fetuses.length, nextEmbryoId: 100 },
});

test('五颗都过关：一路合成一个五源嵌合胎，父亲与性别来源全部摊平', () => {
  const profile = profileWith([1, 2, 3, 4, 5].map((id) => embryo(id, { gender: id === 3 ? '男' : '女' })));
  applyChimeraFusion(profile, '母', () => 0);
  const { fetuses } = profile.pregnant;
  assert.equal(fetuses.length, 1);
  const [chimera] = fetuses;
  assert.equal(chimera.chimera.sourceCount, 5);
  assert.deepEqual([...chimera.chimera.fatherSources].sort(), ['父1', '父2', '父3', '父4', '父5']);
  assert.equal(chimera.chimera.genderSources.length, 5);
  assert.equal(chimera.gender, '待定', '有男有女，着床时再定');
});

test('上限 5 颗：六颗最多合成五源＋一颗落单', () => {
  const profile = profileWith([1, 2, 3, 4, 5, 6].map((id) => embryo(id)));
  applyChimeraFusion(profile, '母', () => 0);
  const counts = profile.pregnant.fetuses.map((f) => f.chimera?.sourceCount || 1).sort();
  assert.ok(counts.every((n) => n <= 5), JSON.stringify(counts));
  assert.equal(counts.reduce((a, b) => a + b, 0), 6);
});

test('越合越难：骰子刚好过 q 时只会两两融合，不会再往上合', () => {
  const q = calculateChimeraFusionProbability(embryo(1), embryo(2)) / 100;
  assert.ok(q > 0 && q < 1);
  const profile = profileWith([1, 2, 3, 4].map((id) => embryo(id)));
  applyChimeraFusion(profile, '母', () => q * 0.99);
  const counts = profile.pregnant.fetuses.map((f) => f.chimera?.sourceCount || 1);
  assert.deepEqual(counts, [2, 2], '三源要过 q²，骰子不够小');
});

test('每一步最多九成：机率再高，骰子落在 0.9 以上就不融合', () => {
  const tentacle = (id) => embryo(id, { race: '触手怪', fatherRace: '触手怪' });
  const profile = profileWith([tentacle(1), tentacle(2)], [{ effect: 'chimera', strength: 'strong', value: 5, fromMinutes: 0, untilMinutes: 1e9 }]);
  applyChimeraFusion(profile, '母', () => 0.91);
  assert.equal(profile.pregnant.fetuses.length, 2);
  const fused = profileWith([tentacle(1), tentacle(2)], [{ effect: 'chimera', strength: 'strong', value: 5, fromMinutes: 0, untilMinutes: 1e9 }]);
  applyChimeraFusion(fused, '母', () => 0.89);
  assert.equal(fused.pregnant.fetuses.length, 1);
});
