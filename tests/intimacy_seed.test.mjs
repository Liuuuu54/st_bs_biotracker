// 1.6.2 初始契合度：注册时照角色卡判断身体有多熟（初识、熟悉、默契、刻骨），系统换成累积量；
// 卵方注册与精方注册两边都能补；已经更熟的不降（调试页手动设定除外）。
import assert from 'node:assert/strict';
import test from 'node:test';

import * as state from '../scripts/state.js';
import { getIntimacyRanking, INTIMACY_SEED_FITS, normalizeIntimacySeeds, recordIntimacyInsert, seedIntimacy } from '../scripts/intimacy.js';
import { applyRegistryResult, sanitizeSireExtractionResult } from '../scripts/registry.js';

const fitOf = (profile, name, minutesPassed = 0) => getIntimacyRanking(profile, { minutesPassed }).find((item) => item.name === name)?.fit ?? 0;

test('补到那一级的中间；其他对象照算在分母里', () => {
  const profile = {};
  assert.equal(seedIntimacy(profile, '丈夫', '默契'), true);
  assert.ok(Math.abs(fitOf(profile, '丈夫') - INTIMACY_SEED_FITS.默契) < 1e-9);
  recordIntimacyInsert(profile, '情夫', { minutesPassed: 0 });
  seedIntimacy(profile, '旧情人', '熟悉');
  assert.ok(Math.abs(fitOf(profile, '旧情人') - INTIMACY_SEED_FITS.熟悉) < 1e-9);
});

test('已经更熟的不降；调试页 force 可以往下调；之后照半衰期淡掉', () => {
  const profile = {};
  seedIntimacy(profile, '丈夫', '刻骨');
  assert.equal(seedIntimacy(profile, '丈夫', '初识'), false);
  assert.ok(fitOf(profile, '丈夫') > 0.75);
  seedIntimacy(profile, '丈夫', '初识', { force: true });
  assert.ok(Math.abs(fitOf(profile, '丈夫') - INTIMACY_SEED_FITS.初识) < 1e-9);
  seedIntimacy(profile, '丈夫', '默契', { force: true });
  assert.ok(fitOf(profile, '丈夫', 90 * 1440) < fitOf(profile, '丈夫', 0), '90 天后淡掉');
});

test('认不得的分级与空名字丢掉', () => {
  assert.deepEqual(normalizeIntimacySeeds([{ partner: '丈夫', level: '默契' }, { partner: '', level: '熟悉' }, { partner: '甲', level: '爱死了' }, null]), [{ partner: '丈夫', level: '默契' }]);
  assert.equal(seedIntimacy({}, '甲', '爱死了'), false);
});

test('卵方注册：角色卡写的长期性关系补进她身上，对象不必已建档', () => {
  const chatState = state.createEmptyChatState();
  const character = applyRegistryResult(chatState, {
    name: '人妻',
    profile: {
      base: { race: '人类', age: 28, stage: '卵泡期', days: 1, vitalityLevel: 4, psyStressLevel: 4 },
      experience: { marriageMates: ['丈夫'] },
      bodyFamiliarity: [{ partner: '丈夫', level: '默契' }, { partner: '前男友', level: '初识' }],
    },
  }, { random: () => 0.5 });
  const ranking = getIntimacyRanking(character.profile, { minutesPassed: Number(chatState.minutesPassed) || 0 });
  assert.equal(ranking[0].name, '丈夫');
  assert.ok(ranking.some((item) => item.name === '前男友'));
});

test('精方注册：设定里的卵方名字照「female」换成补在那位卵方身上的对象', () => {
  const sanitized = sanitizeSireExtractionResult({ bodyFamiliarity: [{ female: '人妻', level: '刻骨' }, { female: '', level: '熟悉' }] });
  assert.deepEqual(sanitized.bodyFamiliarity, [{ partner: '人妻', level: '刻骨' }]);
  assert.deepEqual(sanitizeSireExtractionResult({}).bodyFamiliarity, []);
});
