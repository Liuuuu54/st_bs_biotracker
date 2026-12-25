// 万族相容（卵方个体的 immune.crossSpecies）：跨种受精不加难度；受孕不受雄核、雌核约束，一律混血；血脉平手随父方
import assert from 'node:assert/strict';
import test from 'node:test';

import * as state from '../scripts/state.js';
import { setRacePhysiologyOverrides, deriveFetusAncestry, getEmbryoTypeByRace, getFetusInheritanceTag, getMergedRacePhysiologyProfile, getRaceSpermStorageDays, pickDominantRaceName } from '../scripts/race_config.js';
import { applyRegistryChildInheritance, applyRegistryChildToSire } from '../scripts/registry.js';
import { getSpermStorageDays } from '../scripts/sperm_store.js';
import { normalizeSireRecord } from '../scripts/sires.js';
import { getFetusGrowthShape } from '../scripts/tools.js';
import { pickIconRace } from '../scripts/race_icons.js';
import { buildLineageView } from '../scripts/lineage_view.js';
import { buildRacePhysiologyPrompt } from '../scripts/prompts/rules.js';
import { buildTrackerPayload } from '../scripts/tracker.js';
import { applyToolCall } from '../scripts/tools.js';
import { calculateFertilizationPreview } from '../scripts/calculator.js';

function setup(immune = {}) {
  const chatState = state.createEmptyChatState();
  chatState.characters.A = {
    name: 'A', initialized: true,
    profile: {
      base: {
        stage: '卵泡期', days: 0, isHere: true, age: 24, race: '人类', vitality: 150, libido: 0, uterinePressure: 10,
        psyStress: 0, vitalityLevel: 4, psyStressLevel: 4, eggs: 0, sperms: [], fertilizationDays: 0, latestSexDays: -1,
      },
      bio: { birthDifficulty: 1, breedTolerance: 1, gestationSpeciesSpeed: 1 },
      pregnant: { pregnantDays: 0, effectivePregnantDays: 0, fetusesCount: 0, fetuses: [] },
      experience: {}, immune, metabolism: {}, skills: [], talents: [], children: [], notify: {},
    },
  };
  return chatState;
}

const inject = (chatState) => applyToolCall(chatState, { name: 'bsDebugInjectPregnancy', arguments: { female: 'A', mode: 'normal', father: '深潜者甲', race: '深潜者' } });

test('没有免疫时照核型：人类母亲怀深潜者（雄核）的孩子只得深潜者', () => {
  const chatState = setup();
  assert.equal(inject(chatState).applied, true);
  const [fetus] = chatState.characters.A.profile.pregnant.fetuses;
  assert.equal(fetus.race, '深潜者');
  assert.ok(fetus.tags.includes('androgenesis'));
  assert.equal(fetus.paternalTie, undefined);
});

test('万族相容的母亲一律混血，孕速平手的胚型随父方，并把平手随父带到孩子', t => {
  setRacePhysiologyOverrides({深潜者:{gestationSpeciesSpeed:1}});
  t.after(() => setRacePhysiologyOverrides({}));
  const chatState = setup({ crossSpecies: true });
  assert.equal(inject(chatState).applied, true);
  const [fetus] = chatState.characters.A.profile.pregnant.fetuses;
  assert.deepEqual(fetus.bloodline, { 深潜者: 0.5, 人类: 0.5 });
  assert.ok(!fetus.tags.includes('androgenesis'), '不算雄核发生');
  assert.equal(fetus.paternalTie, true);
  // 人类与深潜者孕速相同，平手后本来取母系的胎生，免疫改随父方的卵生
  assert.equal(fetus.embryoType, '卵生');
});

test('纯函数：免疫只拿掉核型约束，双方都没核型时结果一样', () => {
  assert.equal(deriveFetusAncestry('人类', '哥布林').race, '哥布林');
  assert.deepEqual(deriveFetusAncestry('人类', '哥布林', { crossSpecies: true }).bloodline, { 哥布林: 0.5, 人类: 0.5 });
  assert.deepEqual(deriveFetusAncestry('媚魔', '人类', { crossSpecies: true }).bloodline, { 人类: 0.5, 媚魔: 0.5 }, '雌核同样被拿掉');
  assert.equal(getFetusInheritanceTag('人类', '哥布林', { crossSpecies: true }), null);
  assert.deepEqual(deriveFetusAncestry('人类', '精灵', { crossSpecies: true }), deriveFetusAncestry('人类', '精灵'));
});

test('族谱图示：平手的孩子平常取母系，母亲有万族相容的取父系', () => {
  const child = (id, extra = {}) => ({ id, name: id, fathers: '甲', race: '精灵x人类', bloodline: { 精灵: 0.5, 人类: 0.5 }, fatherRace: '精灵', fatherBloodline: { 精灵: 1 }, gender: '女', age: 3, ...extra });
  const chatState = setup();
  chatState.characters.A.profile.children = [child('平常'), child('免疫', { paternalTie: true })];
  const view = buildLineageView(chatState, 'A', { up: 1, down: 1 });
  const node = (name) => view.nodes.find((item) => item.displayName === name);
  assert.equal(pickIconRace('精灵x人类', node('平常').bloodline, node('平常').tieBloodline), '人类');
  assert.equal(pickIconRace('精灵x人类', node('免疫').bloodline, node('免疫').tieBloodline), '精灵');
});

test('异种精液提示照免疫写核型判定', () => {
  const chatState = setup({ crossSpecies: true });
  chatState.characters.A.profile.base.sperms = [{ male: '哥布林甲', race: '哥布林', value: 20 }];
  // 走追踪投影：immune.crossSpecies 要留在投影里，提示才看得到
  const ctx = {
    chatId: 'cross-chat', characters: [], chat: [{ name: '用户', is_user: true, mes: '……' }], name1: '用户', name2: 'A',
    extensionSettings: { bs_biotracker: { enabled: true, chatStates: { 'cross-chat': chatState } } },
    saveSettingsDebounced() {},
  };
  globalThis.SillyTavern = { getContext: () => ctx };
  const payload = buildTrackerPayload(ctx, state.getSettings(ctx));
  assert.deepEqual(payload.existing_state.A.profile.immune, { crossSpecies: true });
  const block = buildRacePhysiologyPrompt(payload);
  assert.match(block, /卵方有万族相容，不论核型一律混血/);
  assert.match(block, /核型判定后胎儿种族: 哥布林x人类/);
  assert.match(block, /卵方万族相容，跨种与胚胎类型不同都不加难度/);
});

test('跨种受精障碍取消：异族、胚型不同都与同族一样只看卵方难度', () => {
  const preview = (crossSpecies, race) => calculateFertilizationPreview({ eggRace: '人类', elapsedDays: 1, spermSources: [{ race, value: 20 }], crossSpecies }).sources[0];
  const same = preview(false, '人类');
  const egg = preview(false, '深潜者');
  const immune = preview(true, '深潜者');
  assert.equal(egg.sameRace, false);
  assert.equal(egg.embryoTypeMismatch, true, '人类胎生对深潜者卵生');
  assert.ok(egg.effectiveDifficulty > same.effectiveDifficulty);
  assert.equal(immune.sameRace, true);
  assert.equal(immune.embryoTypeMismatch, false);
  assert.equal(immune.effectiveDifficulty, same.effectiveDifficulty);
  assert.equal(immune.chance, same.chance);
});

test('异种精液提示的难度算式与实际受精计算一致', () => {
  const chatState = setup();
  chatState.characters.A.profile.base.sperms = [{ male: '深潜者甲', race: '深潜者', value: 20 }];
  const ctx = {
    chatId: 'diff-chat', characters: [], chat: [{ name: '用户', is_user: true, mes: '……' }], name1: '用户', name2: 'A',
    extensionSettings: { bs_biotracker: { enabled: true, chatStates: { 'diff-chat': chatState } } },
    saveSettingsDebounced() {},
  };
  globalThis.SillyTavern = { getContext: () => ctx };
  const block = buildRacePhysiologyPrompt(buildTrackerPayload(ctx, state.getSettings(ctx)));
  const line = block.split('\n').find((text) => text.includes('系统受精难度计算'));
  // 算式那一段不含精量加成；共池的来源难度本来就不含剂量（剂量另乘在风险上）
  const { effectiveDifficulty } = calculateFertilizationPreview({ eggRace: '人类', elapsedDays: 1, spermSources: [{ race: '深潜者', value: 20 }] }).sources[0];
  const expected = Math.round(effectiveDifficulty * 100) / 100;
  assert.match(line, /√\(母体 .* × 精方 .*\) × 跨种 1\.5，且因胚胎类型不同（胎生 vs 卵生）再 ×1\.25/);
  assert.ok(line.includes(`= ${expected}`), `${line} 应含 = ${expected}`);
});

// 1.6.4：所有「混血取主血统」的特征共用一套平手规则——平常随母，万族相容受孕的（paternalTie）随父
const TIED = { 蜥蜴人: 0.5, 人类: 0.5 };
test('主血统平手：平常随母，paternalTie 随父；不知道那一方时照写法「父x母」', t => {
  assert.equal(pickDominantRaceName('蜥蜴人x人类', TIED), '人类', '不知道母方：取后写的母系');
  assert.equal(pickDominantRaceName('蜥蜴人x人类', TIED, '蜥蜴人'), '蜥蜴人', '知道母方：取母方占比较高的');
  assert.equal(pickDominantRaceName('蜥蜴人x人类', TIED, null, null, { paternalTie: true }), '蜥蜴人', '不知道父方：取先写的父系');
  assert.equal(pickDominantRaceName('蜥蜴人x人类', TIED, '蜥蜴人', null, { paternalTie: true, fatherRace: '人类' }), '人类', '随父时看父方，不看母方');
  // 新版深潜者孕期较短，血脉各半时先看孕期。再用覆写还原同孕速的平手情形。
  const even = { 深潜者: 0.5, 人类: 0.5 };
  assert.equal(getEmbryoTypeByRace('深潜者x人类', even, null, { paternalTie: true }), '胎生');
  setRacePhysiologyOverrides({深潜者:{gestationSpeciesSpeed:1}});
  t.after(() => setRacePhysiologyOverrides({}));
  assert.equal(getEmbryoTypeByRace('深潜者x人类', even), '胎生', '取后写的人类');
  assert.equal(getEmbryoTypeByRace('深潜者x人类', even, null, { paternalTie: true }), '卵生', '随父取先写的深潜者');
  // 各特征跟着走：储精（蜥蜴人 60 天、人类没有）
  assert.equal(getRaceSpermStorageDays('蜥蜴人x人类', TIED), 0);
  assert.equal(getRaceSpermStorageDays('蜥蜴人x人类', TIED, { paternalTie: true }), 60);
  assert.equal(getMergedRacePhysiologyProfile('蜥蜴人x人类', TIED, { paternalTie: true }).fetalGrowthShape, 'early');
});

test('万族相容母亲的孩子注册成角色或精方后，主血统平手照样随父', () => {
  const chatState = setup({ crossSpecies: true });
  const kid = (extra = {}) => ({ name: '小蜥', fathers: '甲', race: '蜥蜴人x人类', bloodline: { ...TIED }, fatherRace: '蜥蜴人', fatherBloodline: { 蜥蜴人: 1 }, gender: '女', age: 18, ...extra });
  chatState.characters.A.profile.children = [kid({ paternalTie: true }), kid()];
  chatState.characters.B = state.createDefaultFemaleState('B');
  chatState.characters.C = state.createDefaultFemaleState('C');
  applyRegistryChildInheritance(chatState, 'B', { motherName: 'A', childIndex: 0 });
  applyRegistryChildInheritance(chatState, 'C', { motherName: 'A', childIndex: 1 });
  const b = chatState.characters.B.profile;
  const c = chatState.characters.C.profile;
  assert.equal(b.base.paternalTie, true);
  assert.equal(c.base.paternalTie, undefined);
  assert.equal(getSpermStorageDays(b), 60, '随父：蜥蜴人的储精囊');
  assert.equal(getSpermStorageDays(c), 0, '随母：人类没有');
  assert.equal(b.bio.fetalGrowthShape, 'early');
  chatState.sires = { 小蜥: { race: '人类' } };
  const sire = applyRegistryChildToSire(chatState, '小蜥', { motherName: 'A', childIndex: 0 });
  assert.equal(sire.paternalTie, true);
  assert.equal(normalizeSireRecord(sire).paternalTie, true, '精方档案正规化后留着');
});

test('胎儿的生长型：万族相容受孕的胎儿平手看父方', () => {
  const profile = { base: { race: '人类' } };
  const fetus = { race: '蜥蜴人x人类', bloodline: { ...TIED }, fatherRace: '蜥蜴人', fatherBloodline: { 蜥蜴人: 1 } };
  assert.equal(getFetusGrowthShape(profile, fetus), 'human');
  assert.equal(getFetusGrowthShape(profile, { ...fetus, paternalTie: true }), 'early');
});
