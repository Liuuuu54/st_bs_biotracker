// 1.7.6 生殖处置 bsReproductiveCare：宫脱、羊水的相容入口，胎盘、共生核、蛋壳、羊膜、宫颈的主动处置。
import assert from 'node:assert/strict';
import test from 'node:test';

import { applyToolCall, getCervicalSeal, getGestationPools } from '../scripts/tools.js';
import { getOrganOfFetus } from '../scripts/nourishment.js';
import { getCoreStabilityMultiplier } from '../scripts/symbiotic_core.js';
import { TOOL_DEFINITIONS } from '../scripts/prompts/tool_definitions.js';
import { P, fetus, setup } from './v175_gestation_samples.mjs';

const near = (actual, expected, message = '', eps = 0.0015) => assert.ok(Math.abs(actual - expected) <= eps, `${message} ${actual} ≠ ${expected}`);
const care = (cs, args, sourceId = '') => applyToolCall(cs, { name: 'bsReproductiveCare', sourceId,
  arguments: { female: 'A', time: '第一天', content: '法术直接作用在器官上', ...args } });
const organ = (cs, index = 0) => getOrganOfFetus(P(cs).pregnant, P(cs).pregnant.fetuses[index]);
const egg = (id, over = {}) => fetus(id, { embryoType: '卵生', race: '鸟族', ...over });
const blob = (id, over = {}) => fetus(id, { embryoType: '不定型', race: '史莱姆', ...over });

test('胎盘：双向各 3／8／15 点；不扣健康、不加宫压；归零仍可修；文字写机能受损', () => {
  for (const [degree, points] of [['slight', 0.03], ['significant', 0.08], ['severe', 0.15]]) {
    const cs = setup([fetus(1)], { days: 200 });
    organ(cs).integrity = 0.6;
    const { health } = P(cs).pregnant.fetuses[0];
    const { uterinePressure } = P(cs).base;
    assert.equal(care(cs, { target: 'placenta', operation: 'damage', degree }).applied, true);
    near(organ(cs).integrity, 0.6 - points);
    assert.match(P(cs).notify.secondly, /胎盘机能受损/);
    assert.equal(care(cs, { target: 'placenta', operation: 'repair', degree }).applied, true, '同日先伤后修');
    near(organ(cs).integrity, 0.6);
    assert.equal(P(cs).pregnant.fetuses[0].health, health);
    assert.equal(P(cs).base.uterinePressure, uterinePressure);
  }
  const cs = setup([fetus(1)], { days: 200 });
  organ(cs).integrity = 0;
  assert.equal(care(cs, { target: 'placenta', operation: 'repair', degree: 'severe' }).applied, true);
  near(organ(cs).integrity, 0.15);
});

test('同一器官每故事日每方向一次；隔天可再做；同来源重放不重算；被动损伤不占次数', () => {
  const cs = setup([fetus(1)], { days: 200 });
  const hit = { target: 'placenta', operation: 'damage', degree: 'slight' };
  assert.equal(care(cs, hit, 'a').applied, true);
  const value = organ(cs).integrity;
  assert.equal(care(cs, hit, 'a').unchanged, true);
  assert.equal(care(cs, hit, 'b').applied, false);
  assert.equal(organ(cs).integrity, value);
  cs.minutesPassed += 1440;
  assert.equal(care(cs, hit, 'c').applied, true);
  const other = setup([fetus(1)], { days: 200 });
  applyToolCall(other, { name: 'bsFetalEvent', arguments: { female: 'A', time: '第一天', kind: 'trauma', change: 'severe_increase', content: '摔下楼梯' } });
  const after = organ(other).integrity;
  assert.ok(after < 1);
  assert.equal(care(other, { ...hit, content: '摔下楼梯' }).applied, false, '同一件外伤不重扣');
  assert.equal(organ(other).integrity, after);
  assert.equal(care(other, { ...hit, content: '诅咒侵蚀' }).applied, true, '另一件事照算');
});

test('先记器官损伤、再记同一件外伤：器官不重扣，健康照扣', () => {
  const cs = setup([fetus(1)], { days: 200 });
  care(cs, { target: 'placenta', operation: 'damage', degree: 'slight', content: '被踢中腹部' });
  const value = organ(cs).integrity;
  const { health } = P(cs).pregnant.fetuses[0];
  applyToolCall(cs, { name: 'bsFetalEvent', arguments: { female: 'A', time: '第一天', kind: 'trauma', change: 'severe_increase', content: '被踢中腹部' } });
  assert.equal(organ(cs).integrity, value);
  assert.ok(P(cs).pregnant.fetuses[0].health < health);
});

test('共用胎盘只算一次；分开的胎盘可指定一胎，省略时各算一次', () => {
  const shared = setup([fetus(1, { identicalGroup: 1, chorionicity: 'shared' }), fetus(2, { identicalGroup: 1 })], { days: 200 });
  const first = organ(shared);
  first.embryoIds = [1, 2];
  const pregnant = P(shared).pregnant;
  pregnant.nutrients = [first];
  for (const f of pregnant.fetuses) f.nutrientId = first.id;
  care(shared, { target: 'placenta', operation: 'damage', degree: 'severe' });
  assert.equal(P(shared).pregnant.nutrients.length, 1);
  near(organ(shared).integrity, 0.85, '共用');
  const apart = setup([fetus(1), fetus(2)], { days: 200 });
  care(apart, { target: 'placenta', operation: 'damage', degree: 'slight', fetusIndex: 1 });
  near(organ(apart, 0).integrity, 1);
  near(organ(apart, 1).integrity, 0.97);
  const out = care(apart, { target: 'placenta', operation: 'damage', degree: 'slight' });
  assert.equal(out.applied, true);
  near(organ(apart, 0).integrity, 0.97, '第一胎今天还没动过');
  near(organ(apart, 1).integrity, 0.97, '第二胎今天已算过');
});

test('共生核：损伤除以稳定倍率，修复不除', () => {
  const cs = setup([blob(1), blob(2)], { days: 200 });
  const core = organ(cs);
  assert.equal(core.kind, 'amorphous');
  const before = core.integrity;
  const members = core.embryoIds.length;
  assert.equal(care(cs, { target: 'core', operation: 'damage', degree: 'severe', fetusIndex: 0 }).applied, true);
  const hurt = organ(cs).integrity;
  near(hurt, before - 0.15 / getCoreStabilityMultiplier(members));
  care(cs, { target: 'core', operation: 'repair', degree: 'slight', fetusIndex: 0 });
  near(organ(cs).integrity, Math.min(1, hurt + 0.03));
});

test('蛋壳：已成形才有效、只在妊娠期；晚期最低 1%；不动卵黄与内膜', () => {
  const cs = setup([egg(1)], { days: 230 });
  const yolk = organ(cs);
  assert.equal(yolk.kind, 'yolk');
  yolk.integrity = 0.1;
  const { reserve } = yolk;
  const { amnionDurability } = P(cs).pregnant.fetuses[0];
  assert.equal(care(cs, { target: 'shell', operation: 'damage', degree: 'severe' }).applied, true);
  near(organ(cs).integrity, 0.01);
  care(cs, { target: 'shell', operation: 'repair', degree: 'significant' });
  near(organ(cs).integrity, 0.09);
  assert.equal(organ(cs).reserve, reserve);
  assert.equal(P(cs).pregnant.fetuses[0].amnionDurability, amnionDurability);
  assert.equal(care(cs, { target: 'amnion', operation: 'repair', degree: 'slight' }).applied, false, '蛋的内膜不算羊膜');
  P(cs).base.stage = '第一产程';
  assert.match(care(cs, { target: 'shell', operation: 'repair', degree: 'slight' }).message, /妊娠期间/);
  const early = setup([egg(1)], { days: 50, stage: '孕早期' });
  assert.match(care(early, { target: 'shell', operation: 'damage', degree: 'slight' }).message, /还没形成/);
});

test('羊膜：未破才修，+5／10／15，不超过 100；没有损伤这个操作', () => {
  const cs = setup([fetus(1, { amnionDurability: 50 }), fetus(2, { amnionDurability: 0 })], { days: 200 });
  const out = care(cs, { target: 'amnion', operation: 'repair', degree: 'severe' });
  assert.equal(out.applied, true);
  assert.match(out.message, /已破/);
  assert.deepEqual(P(cs).pregnant.fetuses.map((f) => f.amnionDurability), [65, 0]);
  assert.equal(care(cs, { target: 'amnion', operation: 'repair', degree: 'slight', fetusIndex: 0 }).applied, false, '同日同囊');
  assert.equal(care(cs, { target: 'amnion', operation: 'damage', degree: 'slight' }).applied, false);
});

test('宫颈：足月前 100、临产期 60、逾期 40；已超过上限不扣；前驱与产程停用', () => {
  const run = (stage, seal, degree = 'severe') => {
    const cs = setup([fetus(1)], { days: 200, stage });
    P(cs).pregnant.cervicalSeal = seal;
    const out = care(cs, { target: 'cervix', operation: 'repair', degree });
    return [out.applied, getCervicalSeal(P(cs))];
  };
  assert.deepEqual(run('孕晚期', 92), [true, 100]);
  assert.deepEqual(run('孕中期', 50, 'slight'), [true, 55]);
  assert.deepEqual(run('临产期', 52), [true, 60]);
  assert.deepEqual(run('临产期', 80), [false, 80]);
  assert.deepEqual(run('逾期', 20, 'significant'), [true, 30]);
  assert.deepEqual(run('逾期', 40), [false, 40]);
  assert.deepEqual(run('延产期', 50), [true, 65]);
  assert.deepEqual(run('延产期', 92), [true, 100]);
  assert.deepEqual(run('延产期', 100), [false, 100]);
  assert.deepEqual(run('产兆前驱', 30), [false, 30]);
  assert.deepEqual(run('第一产程', 10), [false, 10]);
});

test('羊水与宫脱：新旧入口结果相同，同日同池去重互通', () => {
  const make = () => setup([fetus(1, { fluidVolume: 400 })], { days: 200 });
  const fresh = make();
  const legacy = make();
  assert.equal(care(fresh, { target: 'fluid', operation: 'decrease', degree: 'significant' }).applied, true);
  const old = { female: 'A', time: '第一天', content: '法术直接作用在器官上', kind: 'fluid_decrease', change: 'significant_decrease' };
  assert.equal(applyToolCall(legacy, { name: 'bsFetalEvent', arguments: old }).applied, true);
  const volume = (cs) => getGestationPools(P(cs))[0].volume;
  assert.equal(volume(fresh), volume(legacy));
  assert.deepEqual(P(fresh).pregnant.fetalEvents, P(legacy).pregnant.fetalEvents);
  assert.match(applyToolCall(fresh, { name: 'bsFetalEvent', arguments: old }).message, /no effect/);
  for (const operation of ['strain_slight', 'strain_significant', 'strain_severe', 'reduce', 'support', 'repair']) {
    const a = setup([fetus(1)], { days: 60, stage: '孕早期' });
    const b = setup([fetus(1)], { days: 60, stage: '孕早期' });
    for (const cs of [a, b]) P(cs).base.prolapse = 3.2;
    assert.equal(care(a, { target: 'prolapse', operation }).applied, true, operation);
    assert.equal(applyToolCall(b, { name: 'bsRecordExperience', arguments: { female: 'A', action: 'prolapse', time: '第一天', prolapse: operation } }).applied, true);
    for (const key of ['prolapse', 'prolapseSupportUntil', 'prolapseRestUntil']) assert.equal(P(a).base[key], P(b).base[key], `${operation} ${key}`);
  }
  const immune = setup([fetus(1)], { days: 60, stage: '孕早期' });
  P(immune).immune.prolapse = true;
  assert.match(care(immune, { target: 'prolapse', operation: 'strain_severe' }).message, /免疫/);
});

test('参数：不属于该对象的栏位、未知胎儿、没有怀孕都拒绝；未察觉的胎不点名', () => {
  const cs = setup([fetus(1)], { days: 200 });
  const before = structuredClone(P(cs));
  for (const args of [
    { target: 'placenta', operation: 'damage' }, { target: 'placenta', operation: 'damage', degree: 'slight', fetusIndex: 5 },
    { target: 'placenta', operation: 'increase', degree: 'slight' }, { target: 'cervix', operation: 'repair', degree: 'slight', fetusIndex: 0 },
    { target: 'prolapse', operation: 'strain_severe', degree: 'slight' }, { target: 'placenta', operation: 'damage', degree: 'slight', hours: 3 },
    { target: 'yolk', operation: 'repair', degree: 'slight' }, { target: 'shell', operation: 'damage', degree: 'slight' },
  ]) assert.equal(care(cs, args).applied, false, JSON.stringify(args));
  assert.deepEqual(P(cs).pregnant.nutrients, before.pregnant.nutrients);
  assert.equal(applyToolCall(cs, { name: 'bsFetalEvent', arguments: { female: 'A', time: 't', content: 'c', kind: 'placenta_damage', change: 'slight_decrease' } }).applied, false);
  const empty = setup([], { days: 0, stage: '卵泡期' });
  assert.equal(care(empty, { target: 'placenta', operation: 'repair', degree: 'slight' }).applied, false);
  const definition = (name) => TOOL_DEFINITIONS.find((tool) => tool.name === name).input_schema.properties;
  assert.deepEqual(definition('bsReproductiveCare').target.enum, ['prolapse', 'analProlapse', 'fluid', 'placenta', 'core', 'shell', 'amnion', 'cervix', 'policy']);
  assert.ok(!definition('bsFetalEvent').kind.enum.some((kind) => /fluid|_damage|_repair/.test(kind)));
  assert.ok(!definition('bsRecordExperience').action.enum.includes('prolapse'));
});
