// 1.7.5 第三阶段：产后组织逐件排出、三级硬卡与离场放行、手术处置、自然同步、旧档接回、封闭度跨分期、孕肚与胎动倍率。
import assert from 'node:assert/strict';
import test from 'node:test';

import { migrateCharacters } from '../scripts/state_migration.js';
import {
  applyLaborCutsToSpans, applyToolCall, calculatePregnantBellySize, describeAfterbirthForPrompt, getAfterbirthStatus, getGestationPools,
  resetAfterbirthRounds, settleGestationFluid,
} from '../scripts/tools.js';
import { getStageProgress } from '../scripts/stage_progress.js';
import { getFetalDailyActivity } from '../scripts/fetal_activity.js';
import { computeUterusLayout } from '../scripts/uterus_layout.js';
import { P, fetus, setup } from './v175_gestation_samples.mjs';

const near = (actual, expected, eps = 1e-6, msg = '') => assert.ok(Math.abs(actual - expected) <= eps, `${msg} ${actual} ≉ ${expected}`);
const pass = (cs, hour) => applyToolCall(cs, { name: 'bsPassedTime', arguments: { hour } });
const childbirth = (cs, mode) => applyToolCall(cs, { name: 'bsChildbirth', arguments: { female: 'A', ...(mode ? { mode } : {}) } });

/** §8.8：B = 0.5、无乏力、有效速度 1；正常胎盘、1 级残膜、3 级嵌合核 */
function thirdStage({ here = true, realistic = true } = {}) {
  const cs = setup([], { days: 280, stage: '第三产程', pregnant: {
    laborPhase: '供养器官娩出', effectiveLaborHours: 0, laborHours: 0, laborEffort: 'rest', pushFatigue: 0, cervicalSeal: 0,
    afterbirth: [
      { id: 'symbioticCore:9', type: 'symbioticCore', severity: 3 },
      { id: 'eggMembrane:e2', type: 'eggMembrane', severity: 1 },
      { id: 'placenta:1', type: 'placenta', severity: 0 },
    ],
  } });
  const profile = P(cs);
  profile.base.isHere = here;
  profile.immune = { ...profile.immune, realisticLabor: realistic };
  profile.base.uterineAtony = 0;
  profile.children = [{ id: 'c-1', name: '孩子' }];
  profile.experience = { naturalBirthExperience: 0, surgicalBirthExperience: 0 };
  return cs;
}

test('§8.8 逐件排出：0.875 小时后只剩 3 级核；在场真实分娩跳 24 小时仍停住，其他项不复活', () => {
  const cs = thirdStage();
  // 排序：0 级胎盘 → 1 级残膜 → 3 级核
  assert.deepEqual(getAfterbirthStatus(P(cs)).items.map((item) => item.id), ['placenta:1', 'eggMembrane:e2', 'symbioticCore:9']);
  pass(cs, 0.4);
  near(getAfterbirthStatus(P(cs)).items[0].progress, 0.8, 1e-6, '胎盘 0.4/0.5');
  pass(cs, 0.48);
  let status = getAfterbirthStatus(P(cs));
  assert.deepEqual(status.items.map((item) => item.id), ['symbioticCore:9']);
  assert.equal(status.items[0].blocked, true);
  assert.deepEqual(status.expelled.map((item) => item.id), ['placenta:1', 'eggMembrane:e2'], '本轮已排出');
  assert.deepEqual(P(cs).visualCue.payload, { itemId: 'eggMembrane:e2', tissueType: 'eggMembrane' });
  assert.equal(P(cs).pregnant.nutrients?.some((organ) => organ.id === 1) ?? false, false);
  pass(cs, 24);
  status = getAfterbirthStatus(P(cs));
  assert.equal(P(cs).base.stage, '第三产程');
  assert.equal(P(cs).pregnant.laborPhase, '供养器官娩出');
  assert.deepEqual(status.items.map((item) => item.id), ['symbioticCore:9'], '其他项不复活');
  assert.ok(P(cs).pregnant.laborHours > 24, '实际产程时数照算');
  assert.ok(String(P(cs).notify?.secondly || '').includes('嵌合'));
  assert.equal(P(cs).pregnant.afterbirth[0].noticed, true, '受阻提示一次');
  const progress = getStageProgress(P(cs));
  assert.equal(progress.blocked, true);
  assert.equal(progress.label, '产后组织排出');
  assert.deepEqual(describeAfterbirthForPrompt(P(cs)), ['共生核（嵌合，受阻，要 bsChildbirth 处置）']);
});

test('手术处置：清掉待排组织进产后观察，孩子与生产次数不变，重复处置不生效；观察结束才进产后恢复', () => {
  const cs = thirdStage();
  pass(cs, 1);
  assert.equal(childbirth(cs).applied, true);
  const profile = P(cs);
  assert.equal(profile.base.stage, '第三产程');
  assert.equal(profile.pregnant.laborPhase, '产后观察');
  assert.deepEqual(profile.pregnant.afterbirth, []);
  assert.equal(profile.children.length, 1);
  assert.deepEqual(profile.experience, { naturalBirthExperience: 0, surgicalBirthExperience: 0 });
  assert.ok(getAfterbirthStatus(profile).expelled.some((item) => item.id === 'symbioticCore:9'), '观察期仍看得到本轮');
  assert.equal(childbirth(cs).applied, false, '空清单');
  assert.equal(childbirth(cs, 'natural').applied, false);
  pass(cs, 3);
  assert.equal(P(cs).base.stage, '产后恢复');
  assert.equal(P(cs).children.length, 1);
});

test('离场或关闭真实分娩：3 级按 2 级速度通过（0.875 + 4 小时），保留原级别', () => {
  for (const options of [{ here: false }, { realistic: false }]) {
    const cs = thirdStage(options);
    pass(cs, 4.8);
    assert.deepEqual(getAfterbirthStatus(P(cs)).items.map((item) => [item.id, item.severity, item.blocked]), [['symbioticCore:9', 3, false]]);
    pass(cs, 0.1);
    assert.equal(P(cs).pregnant.laborPhase, '产后观察', JSON.stringify(options));
  }
});

test('重新入场：离场推进的进度保留，回到在场真实分娩就停住', () => {
  const cs = thirdStage({ here: false });
  pass(cs, 2.875);
  const hours = P(cs).pregnant.effectiveLaborHours;
  near(hours, 2, 1e-3);
  P(cs).base.isHere = true;
  pass(cs, 10);
  near(P(cs).pregnant.effectiveLaborHours, hours, 1e-9, '停在原处');
  near(getAfterbirthStatus(P(cs)).items[0].progress, hours / 4, 1e-6);
});

test('自然同步：第三产程 natural 排到硬卡为止；本轮以工具批次为界', () => {
  const cs = thirdStage();
  assert.equal(childbirth(cs, 'natural').applied, true);
  assert.deepEqual(getAfterbirthStatus(P(cs)).items.map((item) => item.id), ['symbioticCore:9']);
  assert.equal(childbirth(cs, 'natural').applied, false, '硬卡只能处置');
  resetAfterbirthRounds(cs);
  assert.deepEqual(getAfterbirthStatus(P(cs)).expelled, []);
});

test('整胎自然同步遇上 3 级胎盘植入：孩子照记、停在第三产程；处置后观察结束才算一次自然产', () => {
  const cs = setup([fetus(1, { descentStage: 0 })], { days: 280, stage: '第一产程', pregnant: { laborPhase: '潜伏期', cervicalSeal: 20 } });
  const profile = P(cs);
  profile.immune = { ...profile.immune, realisticLabor: true };
  profile.experience = { naturalBirthExperience: 0, surgicalBirthExperience: 0 };
  const placenta = profile.pregnant.nutrients.find((organ) => organ.kind === 'placenta');
  // 同一来源键已判定过 3 级：登记去重沿用
  profile.pregnant.afterbirth = [{ id: `placenta:${placenta.id}`, type: 'placenta', severity: 3 }];
  assert.equal(childbirth(cs, 'natural').applied, true);
  let p = P(cs);
  assert.equal(p.base.stage, '第三产程');
  assert.equal(p.pregnant.laborPhase, '供养器官娩出');
  assert.equal(p.pregnant.fetuses.length, 0);
  assert.equal(p.children.length, 1);
  assert.ok(String(p.notify.secondly).includes('胎盘植入'));
  pass(cs, 24);
  assert.equal(P(cs).pregnant.laborPhase, '供养器官娩出', '在场真实分娩停住');
  assert.equal(childbirth(cs, 'surgical').applied, true);
  pass(cs, 3);
  p = P(cs);
  assert.equal(p.base.stage, '产后恢复');
  assert.equal(p.children.length, 1);
  assert.equal(p.experience.naturalBirthExperience, 1);
  assert.equal(p.experience.surgicalBirthExperience, 0);
});

test('旧档 v24 → v25：第三产程缺清单时宫壁器官按 0 级接回、保留进度；观察中给空清单', () => {
  const make = (phase) => {
    const cs = setup([], { days: 280, stage: '第三产程', pregnant: { laborPhase: phase, effectiveLaborHours: 0.2,
      nutrients: [{ id: 4, kind: 'placenta', embryoIds: [], state: 'active', integrity: 1, position: { side: 0, height: -2, face: 'posterior' } }] } });
    delete P(cs).pregnant.afterbirth;
    migrateCharacters({ A: { name: 'A', profile: P(cs) } }, 24);
    return P(cs);
  };
  const active = make('供养器官娩出');
  assert.deepEqual(active.pregnant.afterbirth, [{ id: 'placenta:4', type: 'placenta', severity: 0 }]);
  near(getAfterbirthStatus(active).items[0].hours, 0.2);
  assert.deepEqual(make('产后观察').pregnant.afterbirth, []);
});

test('调试 bsDebugSetAfterbirth：整张替换、补 id、设队首时数；第三产程由观察回到逐件排出', () => {
  const cs = thirdStage();
  childbirth(cs);
  assert.equal(P(cs).pregnant.laborPhase, '产后观察');
  const result = applyToolCall(cs, { name: 'bsDebugSetAfterbirth', arguments: { female: 'A', items: [{ type: 'shellFragment', severity: 5 }, { type: 'bogus' }], headHours: 0.05 } });
  assert.equal(result.applied, true);
  assert.deepEqual(P(cs).pregnant.afterbirth, [{ id: 'debug:shellFragment:1', type: 'shellFragment', severity: 2 }]);
  assert.equal(P(cs).pregnant.laborPhase, '供养器官娩出');
  near(P(cs).pregnant.effectiveLaborHours, 0.05);
  const view = computeUterusLayout(P(cs)).gestationView;
  assert.deepEqual(view.afterbirth.map((item) => [item.id, item.label, item.head]), [['debug:shellFragment:1', '卵壳碎片', true]]);
});

test('封闭度跨分期：一次推进跨潜伏→活跃，按切点各算各的阶段率', () => {
  const run = (cuts) => {
    const cs = setup([fetus(1)], { days: 280, stage: '第一产程', pregnant: { cervicalSeal: 100, laborPhase: '潜伏期' } });
    const spans = applyLaborCutsToSpans([{ fromMinute: 0, toMinute: 600, stage: '第一产程', effectiveDaysStart: 280, gestationSpeed: 1 }], cuts);
    settleGestationFluid(P(cs), spans);
    return 100 - P(cs).pregnant.cervicalSeal;
  };
  const latent = run(null);
  const split = run([{ atHours: 0, stage: '第一产程', phase: '潜伏期' }, { atHours: 3, stage: '第一产程', phase: '活跃期' }]);
  near(split / latent, (3 * 3 + 7 * 8) / (10 * 3), 1e-9);
});

test('孕肚：正常胎生 V = N 不变；液量多一倍 N 加 0.8 × N / 800；胎动活动倍率只降不乱', () => {
  const cs = setup([fetus(1)], { days: 280, stage: '临产期' });
  const pool = getGestationPools(P(cs))[0];
  P(cs).pregnant.fetuses[0].fluidVolume = pool.normal;
  const normal = calculatePregnantBellySize(P(cs));
  near(normal, 7, 0.05, '足月单胎');
  P(cs).pregnant.fetuses[0].fluidVolume = pool.normal * 2;
  near(calculatePregnantBellySize(P(cs)) - normal, 0.8 * pool.normal / 800, 1e-9);
  const base = { storyDay: 3, effectiveDays: 200 };
  for (const f of [1, 2, 3, 4, 5].map((id) => fetus(id, { health: 60 }))) {
    assert.ok(getFetalDailyActivity(f, { ...base, fluidActivityOf: () => 0.25 }) <= getFetalDailyActivity(f, base));
  }
});
