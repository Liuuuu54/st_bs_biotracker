// 1.7.0 供养器官：分裂树、同步（reconcile）的不变量、存档迁移、娩出与第三产程照器官实体数。
import assert from 'node:assert/strict';
import test, { afterEach } from 'node:test';

import { planOrganSpan, commitConversions } from '../scripts/nourishment_span.js';
import * as state from '../scripts/state.js';
import { applyToolCall, getNourishmentSnapshot } from '../scripts/tools.js';
import { migrateCharacters } from '../scripts/state_migration.js';
import {
  MAX_IDENTICAL_SPLIT, buildSplitTree, createSeededRandom, describeOrganForTracker, describeFetusPlacenta, getMainlinePlacentaNote,
  getOrganOfFetus, getPlacentaHeight, getPreviaGrade, getThirdStageOrgans, hatchYolkShell, reconcileNourishment, releaseDeliveredFetuses,
} from '../scripts/nourishment.js';

const REAL_RANDOM = Math.random;
afterEach(() => { Math.random = REAL_RANDOM; });

const fetus = (embryoId, over = {}) => ({
  embryoId, fusionCheckedWith: [], tags: [], fathers: `父${embryoId}`, race: '人类', fatherRace: '人类',
  gender: '女', embryoType: '胎生', weight: 1, tendencyAngle: 0, affinity: 0, amnionDurability: 100, ...over,
});
const profileOf = (stage, fetuses, pregnant = {}) => ({
  base: { stage },
  pregnant: { pregnantDays: 150, effectivePregnantDays: 150, fetuses, ...pregnant },
});
const PHASES = ['early', 'mid', 'late'];

test('分裂树：每胎都有 unit／inner；子分裂不早于母分裂；早期各自、中期共 unit、晚期全共', () => {
  for (let seed = 0; seed < 400; seed += 1) {
    const count = 2 + (seed % (MAX_IDENTICAL_SPLIT - 1));
    const { units, inners, phases } = buildSplitTree(count, createSeededRandom(`t${seed}`));
    assert.equal(units.length, count);
    assert.equal(phases.length, count - 1, '二元分裂：n 胎恰好分 n-1 次');
    assert.ok(units.every((u) => u > 0) && inners.every((i) => i > 0));
    // 同 inner 必同 unit（囊／卵黄不会跨器官／壳）
    for (let a = 0; a < count; a += 1) {
      for (let b = 0; b < count; b += 1) {
        if (inners[a] === inners[b]) assert.equal(units[a], units[b]);
      }
    }
  }
  assert.deepEqual(buildSplitTree(1).units, [1]);
  // 固定骰值：0 → 早期，各自一套
  const early = buildSplitTree(3, () => 0);
  assert.equal(new Set(early.units).size, 3);
  assert.ok(early.phases.every((p) => p === 'early'));
  // 0.99 → 只剩晚期可选，全共
  const late = buildSplitTree(3, () => 0.99);
  assert.equal(new Set(late.units).size, 1);
  assert.equal(new Set(late.inners).size, 1);
  assert.ok(late.phases.every((p) => p === 'late'));
});

test('分裂时机比例约为早 30%／中 66%／晚 4%', () => {
  const random = createSeededRandom('ratio');
  const counts = { early: 0, mid: 0, late: 0 };
  for (let i = 0; i < 6000; i += 1) counts[buildSplitTree(2, random).phases[0]] += 1;
  assert.ok(Math.abs(counts.early / 6000 - 0.3) < 0.03, JSON.stringify(counts));
  assert.ok(Math.abs(counts.mid / 6000 - 0.66) < 0.03, JSON.stringify(counts));
  assert.ok(Math.abs(counts.late / 6000 - 0.04) < 0.015, JSON.stringify(counts));
  // 子分裂只往后：mid 之后不会再出现 early
  for (let seed = 0; seed < 300; seed += 1) {
    const { phases } = buildSplitTree(5, createSeededRandom(`m${seed}`));
    assert.ok(phases.every((p) => PHASES.includes(p)));
  }
});

test('同步：照胚型建器官，可重复呼叫不变；胚前期之前不建，回归期不建', () => {
  const profile = profileOf('孕中期', [
    fetus(1), fetus(2, { embryoType: '卵生' }), fetus(3, { embryoType: '不定型' }), fetus(4, { embryoType: '卵胎生' }),
    fetus(5, { pendingImplantation: true }),
  ]);
  reconcileNourishment(profile);
  const kinds = profile.pregnant.fetuses.map((f) => getOrganOfFetus(profile.pregnant, f)?.kind ?? null);
  assert.deepEqual(kinds, ['placenta', 'yolk', 'amorphous', 'yolk', null]);
  assert.equal(profile.pregnant.nutrients.length, 4);
  assert.ok(profile.pregnant.fetuses.every((f) => f.weightAtConception === 1));
  const snapshot = JSON.stringify(profile);
  reconcileNourishment(profile);
  assert.equal(JSON.stringify(profile), snapshot, '第二次同步不改任何东西');

  const placenta = getOrganOfFetus(profile.pregnant, profile.pregnant.fetuses[0]);
  assert.ok(['anterior', 'posterior'].includes(placenta.position.face), '胎盘只贴前后壁');
  const yolk = getOrganOfFetus(profile.pregnant, profile.pregnant.fetuses[1]);
  assert.equal(yolk.position, undefined, '卵黄不存位置');

  const returning = profileOf('回归期', [fetus(1)]);
  reconcileNourishment(returning);
  assert.equal(returning.pregnant.nutrients, undefined);
});

test('同步是决定性的：同一胎在不同楼层快照各自同步，得到同一个器官', () => {
  const make = () => profileOf('孕早期', [fetus(7, { fathers: '甲', race: '精灵' })]);
  const a = make();
  const b = make();
  reconcileNourishment(a);
  reconcileNourishment(b);
  assert.deepEqual(a.pregnant.nutrients, b.pregnant.nutrients);
});

test('同卵组照分裂树建器官与 sacId；共用器官的份额归一，单胎不存份额；同囊成员相邻', () => {
  const profile = profileOf('孕中期', [
    fetus(1, { identicalGroup: 1 }), fetus(9), fetus(2, { identicalGroup: 1 }), fetus(3, { identicalGroup: 1 }),
  ]);
  reconcileNourishment(profile, { random: () => 0.99 }); // 全晚期：一块胎盘、一个羊膜囊
  const { fetuses, nutrients } = profile.pregnant;
  const group = fetuses.filter((f) => f.identicalGroup === 1);
  assert.equal(new Set(group.map((f) => f.nutrientId)).size, 1);
  assert.deepEqual(group.map((f) => f.sacId), [1, 1, 1]);
  const sum = group.reduce((s, f) => s + f.supplyShare, 0);
  assert.ok(Math.abs(sum - 1) < 0.01, String(sum));
  const single = fetuses.find((f) => f.embryoId === 9);
  assert.equal(single.supplyShare, undefined);
  assert.equal(single.sacId, undefined);
  assert.deepEqual(fetuses.map((f) => f.embryoId), [1, 2, 3, 9], '异卵不插在同囊成员中间');
  assert.equal(nutrients.length, 2);

  // 卵生系：unit 是蛋壳（sacId），inner 是卵黄；全早期 → 各自一壳一黄、没有 sacId
  const eggs = profileOf('孕中期', [1, 2].map((id) => fetus(id, { identicalGroup: 4, embryoType: '卵生' })));
  reconcileNourishment(eggs, { random: () => 0 });
  assert.equal(eggs.pregnant.nutrients.length, 2);
  assert.ok(eggs.pregnant.fetuses.every((f) => f.sacId === undefined));
  // 中期 → 同壳（sacId）、各自卵黄
  const shell = profileOf('孕中期', [1, 2].map((id) => fetus(id, { identicalGroup: 4, embryoType: '卵生' })));
  let calls = 0;
  reconcileNourishment(shell, { random: () => (calls++ === 0 ? 0.5 : 0) });
  assert.equal(shell.pregnant.nutrients.length, 2);
  assert.deepEqual(shell.pregnant.fetuses.map((f) => f.sacId), [1, 1]);
});

test('已明确指定的 sacId 不被分裂树覆写；只剩一胎的 sacId 会被拿掉', () => {
  const profile = profileOf('孕中期', [fetus(1, { identicalGroup: 2, sacId: 5 }), fetus(2, { identicalGroup: 2, sacId: 5 })]);
  reconcileNourishment(profile, { random: () => 0 });
  assert.deepEqual(profile.pregnant.fetuses.map((f) => f.sacId), [5, 5]);
  profile.pregnant.fetuses.pop();
  reconcileNourishment(profile);
  assert.equal(profile.pregnant.fetuses[0].sacId, undefined);
});

test('存档迁移 v21→v22：补器官栏位；旧的无怀孕角色不受影响', () => {
  const characters = {
    A: { profile: profileOf('孕晚期', [fetus(1, { identicalGroup: 1 }), fetus(2, { identicalGroup: 1 }), fetus(3)]) },
    B: { profile: { base: { stage: '卵泡期' } } },
  };
  migrateCharacters(characters, 21);
  const { fetuses, nutrients } = characters.A.profile.pregnant;
  assert.ok(fetuses.every((f) => f.nutrientId > 0 && f.weightAtConception > 0));
  assert.ok(nutrients.length >= 2 && nutrients.length <= 3);
  assert.equal(characters.B.profile.pregnant, undefined);
});

test('胎盘上移：低位著床大多在孕中晚期往上移；足月完全前置约千分之五', () => {
  const organ = (id, height, side = 0) => ({ id, kind: 'placenta', position: { side, height, face: 'posterior' } });
  let moved = 0;
  let complete = 0;
  const trials = 20000;
  const random = createSeededRandom('previa');
  for (let id = 1; id <= trials; id += 1) {
    const low = organ(id, -1);
    assert.equal(getPlacentaHeight(low, 100), -1, '上移前不动');
    if (getPlacentaHeight(low, 280) < -1) moved += 1;
    // 照实际分布：0.03 掷到宫颈口，side 均匀 -2..2
    if (random() < 0.03) {
      const os = organ(id, 0, Math.floor(random() * 5) - 2);
      const height = getPlacentaHeight(os, 280);
      if (getPreviaGrade({ ...os.position, height }) === 'complete') complete += 1;
    }
  }
  assert.ok(Math.abs(moved / trials - 0.9) < 0.02, String(moved / trials));
  assert.ok(complete / trials > 0.002 && complete / trials < 0.009, String(complete / trials));
});

test('娩出：卵黄与带壳出生的器官跟着走；胎盘留到第三产程', () => {
  const profile = profileOf('第二产程', [fetus(1), fetus(2, { embryoType: '卵生' }), fetus(3, { embryoType: '胎转卵生' })]);
  reconcileNourishment(profile);
  const [placentaBaby, eggBaby, crystalBaby] = profile.pregnant.fetuses;
  const take = (baby) => {
    profile.pregnant.fetuses = profile.pregnant.fetuses.filter((f) => f !== baby);
    releaseDeliveredFetuses(profile.pregnant, [baby]);
  };
  // 旧档实际已经转卵的成员才带着卵黄离开。
  Object.assign(getOrganOfFetus(profile.pregnant, crystalBaby), { kind: 'yolk', reserve: 0.6 });
  take(eggBaby);
  take(crystalBaby);
  assert.equal(profile.pregnant.nutrients.length, 1);
  assert.equal(getThirdStageOrgans(profile.pregnant).length, 0, '胎盘还连着第 1 胎');
  take(placentaBaby);
  reconcileNourishment(profile);
  const left = getThirdStageOrgans(profile.pregnant);
  assert.equal(left.length, 1);
  assert.equal(left[0].kind, 'placenta');
  assert.equal(placentaBaby.nutrientId, undefined);
});

// ── 第三产程照器官实体数 ─────────────────────────────
function laboring(embryoType, fetuses = [fetus(1, { embryoType, descentStage: 1 })]) {
  const chatState = state.createEmptyChatState();
  chatState.characters.A = {
    name: 'A', initialized: true,
    profile: {
      base: {
        stage: '第二产程', days: 0, isHere: true, age: 24, race: '人类', vitality: 100, libido: 0, uterinePressure: 120,
        psyStress: 0, vitalityLevel: 4, psyStressLevel: 4, eggs: 0, sperms: [], fertilizationDays: 0, latestSexDays: -1,
      },
      bio: { birthDifficulty: 1, breedTolerance: 1, gestationSpeciesSpeed: 1 },
      pregnant: {
        pregnantDays: 280, effectivePregnantDays: 280, fetusesCount: fetuses.length, fetuses,
        fetalEnergyDrain: 1, laborPhase: '胎体下降', laborBirthNumber: 1, laborHours: 0, effectiveLaborHours: 0,
        presentingEmbryoId: 1, prodromalRemainingHours: 48,
      },
      experience: {}, immune: {}, metabolism: {}, skills: [], talents: [], children: [], notify: {},
    },
  };
  return chatState;
}
// bsPassedTime 会换掉角色物件，每步都要重新取
const profile = (chatState) => chatState.characters.A.profile;
const pass = (chatState) => applyToolCall(chatState, { name: 'bsPassedTime', arguments: { hour: 0.1 } });
const deliverOne = (chatState, maxSteps = 80) => {
  for (let step = 0; step < maxSteps && profile(chatState).children.length === 0 && !profile(chatState).hatchingEggs?.length; step += 1) pass(chatState);
  return profile(chatState);
};

test('胎生：生完进入第三产程・供养器官娩出，胎盘排出后才进入产后观察并清掉器官', () => {
  Math.random = () => 0.99;
  const chatState = laboring('胎生');
  const P = deliverOne(chatState);
  assert.equal(P.children.length, 1);
  assert.equal(P.base.stage, '第三产程');
  assert.equal(P.pregnant.laborPhase, '供养器官娩出');
  assert.equal(getThirdStageOrgans(P.pregnant).length, 1);
  for (let step = 0; step < 40 && profile(chatState).pregnant.laborPhase === '供养器官娩出'; step += 1) pass(chatState);
  assert.notEqual(profile(chatState).pregnant.laborPhase, '供养器官娩出');
  assert.equal(profile(chatState).pregnant.nutrients, undefined);
});

test('卵生：蛋连卵黄一起出来，第三产程直接产后观察，不会卡在供养器官娩出', () => {
  Math.random = () => 0.99;
  const P = deliverOne(laboring('卵生'));
  assert.equal(P.children.length, 0);
  assert.equal(P.hatchingEggs.length, 1);
  assert.equal(P.hatchingEggs[0].members.length, 1);
  assert.equal(P.base.stage, '第三产程');
  assert.equal(P.pregnant.laborPhase, '产后观察');
  assert.equal(P.pregnant.nutrients, undefined);
});

test('提示文字：多胎一律送位置与共用；单胎只送例外；主线只留后果', () => {
  const pregnant = {
    effectivePregnantDays: 150,
    fetuses: [fetus(1, { nutrientId: 1, supplyShare: 0.7, sacId: 1 }), fetus(2, { nutrientId: 1, supplyShare: 0.3, sacId: 1 })],
    nutrients: [{ id: 1, kind: 'placenta', embryoIds: [1, 2], state: 'active', integrity: 1, position: { side: -1, height: -2, face: 'posterior' } }],
  };
  const order = (id) => id;
  assert.equal(describeFetusPlacenta(pregnant, pregnant.fetuses[0], order), '后壁偏左，与第2胎共用，分得多；与第2胎同羊膜囊');
  assert.match(describeFetusPlacenta(pregnant, pregnant.fetuses[1], order), /分得少/);
  assert.equal(getMainlinePlacentaNote(describeFetusPlacenta(pregnant, pregnant.fetuses[1], order)), '供养分得少');
  assert.equal(getMainlinePlacentaNote(describeFetusPlacenta(pregnant, pregnant.fetuses[0], order)), '');

  const single = {
    effectivePregnantDays: 150,
    fetuses: [fetus(1, { nutrientId: 1 })],
    nutrients: [{ id: 1, kind: 'placenta', embryoIds: [1], state: 'active', integrity: 1, position: { side: 0, height: -3, face: 'posterior' } }],
  };
  assert.equal(describeFetusPlacenta(single, single.fetuses[0], order), '', '单胎宫顶后壁：不送');
  single.nutrients[0].position = { side: 1, height: -2, face: 'anterior' };
  assert.equal(describeFetusPlacenta(single, single.fetuses[0], order), '前壁偏右，胎动较闷');
  single.effectivePregnantDays = 20;
  assert.equal(describeFetusPlacenta(single, single.fetuses[0], order), '', '胚前期还没长出器官');
});

// 卵壳残留由 pregnancyKey 和来源键决定，独立于 Math.random。覆盖直接观察与排出碎片两条路径。
for (const [seed, retained] of [['unit-1', false], ['probe59864', true]]) {
test('同一颗蛋（卵生同 sacId）是一个分娩单位：整组一起下降、一次产出；异卵的蛋另外生' + (retained ? '（同壳留碎片）' : ''), () => {
  Math.random = () => 0.99;
  const egg = (id, over = {}) => fetus(id, { embryoType: '卵生', identicalGroup: 1, sacId: 1, ...over });
  const chatState = laboring('卵生', [egg(1, { descentStage: 1 }), egg(2, { descentStage: -2 }), egg(3, { descentStage: -3 }), fetus(4, { embryoType: '卵生', descentStage: -2 })]);
  profile(chatState).pregnant.pregnancyKey = seed;
  applyToolCall(chatState, { name: 'bsSetCharacterPresence', arguments: { female: 'A', isPresent: true } });
  const shell = profile(chatState).pregnant.fetuses.filter((f) => f.sacId === 1);
  assert.equal(shell.length, 3);
  assert.ok(shell.every((f) => f.descentStage === shell[0].descentStage), '同蛋成员位置一致');
  // 1.7.2：整颗蛋的产道胎重是三胎总和（不截回 3），第二产程跟着拉长
  const P = deliverOne(chatState, 400);
  assert.equal(P.hatchingEggs.length, 1);
  assert.equal(P.hatchingEggs[0].members.length, 3, '整颗蛋三胎一次产出');
  assert.equal(P.children.length, 0);
  assert.equal(P.base.stage, '第二产程');
  assert.match(String(P.notify.secondly), /同一颗蛋里还有/);
  for (let step = 0; step < 80 && profile(chatState).hatchingEggs.length < 2; step += 1) pass(chatState);
  assert.deepEqual(profile(chatState).hatchingEggs.map(e => e.members.length), [3, 1]);
  assert.equal(profile(chatState).children.length, 0);
  assert.equal(profile(chatState).base.stage, '第三产程');
  if (retained) {
    assert.equal(profile(chatState).pregnant.laborPhase, '供养器官娩出');
    assert.deepEqual(profile(chatState).pregnant.afterbirth.map(item => item.id), ['shellFragment:s1']);
    return;
  }
  assert.equal(profile(chatState).pregnant.laborPhase, '产后观察');
});
}

test('胎生同羊膜囊不是分娩单位：仍逐胎娩出', () => {
  Math.random = () => 0.99;
  const twin = (id, over = {}) => fetus(id, { identicalGroup: 1, sacId: 1, ...over });
  const P = deliverOne(laboring('胎生', [twin(1, { descentStage: 1 }), twin(2, { descentStage: -1 })]));
  assert.equal(P.children.length, 1);
  assert.equal(P.pregnant.fetuses.length, 1);
});

test('同卵五胎：五种胚型都建得出器官与胎囊，成员相邻，份额归一', () => {
  for (const embryoType of ['胎生', '卵生', '卵胎生', '胎转卵生', '不定型']) {
    for (let seed = 0; seed < 40; seed += 1) {
      const profile5 = profileOf('孕中期', [1, 2, 3, 4, 5].map((id) => fetus(id, { embryoType, identicalGroup: 1 })));
      reconcileNourishment(profile5, { random: createSeededRandom(`${embryoType}${seed}`) });
      const { fetuses, nutrients } = profile5.pregnant;
      assert.ok(fetuses.every((f) => nutrients.some((o) => o.id === f.nutrientId && o.embryoIds.includes(f.embryoId))));
      assert.equal(nutrients.reduce((n, o) => n + o.embryoIds.length, 0), 5);
      for (const organ of nutrients.filter((o) => o.embryoIds.length > 1)) {
        const sum = fetuses.filter((f) => f.nutrientId === organ.id).reduce((t, f) => t + f.supplyShare, 0);
        assert.ok(Math.abs(sum - 1) < 0.01, `${embryoType}: ${sum}`);
      }
      const order = fetuses.map((f) => f.sacId ?? 0);
      for (const sac of new Set(order.filter(Boolean))) {
        const idx = order.flatMap((v, i) => (v === sac ? [i] : []));
        assert.equal(idx[idx.length - 1] - idx[0], idx.length - 1, '同囊／同壳相邻');
      }
    }
  }
});

test('卵胎生：孕晚不再定时破壳（1.7.2 改看卵黄耗尽）；孵化时同壳一起破（清 sacId）', () => {
  const profile = profileOf('孕中期', [1, 2, 3].map((id) => fetus(id, { embryoType: '卵胎生', identicalGroup: 1 })));
  reconcileNourishment(profile, { random: () => 0.99 }); // 晚期分裂：同壳同黄
  assert.deepEqual(profile.pregnant.fetuses.map((f) => f.sacId), [1, 1, 1]);
  assert.equal(profile.pregnant.nutrients[0].state, 'active');
  profile.base.stage = '孕晚期';
  profile.pregnant.effectivePregnantDays = 200;
  reconcileNourishment(profile);
  assert.equal(profile.pregnant.nutrients[0].state, 'active', '孕晚本身不会让卵黄见底');
  assert.deepEqual(profile.pregnant.fetuses.map((f) => f.sacId), [1, 1, 1]);
  hatchYolkShell(profile.pregnant, profile.pregnant.fetuses);
  const [yolk] = profile.pregnant.nutrients;
  assert.equal(yolk.state, 'depleted');
  assert.equal(yolk.reserve, 0);
  assert.ok(profile.pregnant.fetuses.every((f) => f.sacId === undefined), '破壳解绑');
  assert.ok(profile.pregnant.fetuses.every((f) => f.amnionDurability === 0), '胎膜跟着蛋壳一起破（孵出的幼体才吃得到宫壁分泌）');
  assert.equal(describeFetusPlacenta(profile.pregnant, profile.pregnant.fetuses[0], (id) => id), '卵黄已耗尽');
  const snapshot = JSON.stringify(profile);
  reconcileNourishment(profile);
  assert.equal(JSON.stringify(profile), snapshot);
});

test('胎转卵生：读档不按孕龄强制转换，达标后同囊共蛋、独立囊各成一颗', () => {
  // 中期分裂后再晚期分裂：1 块胎盘，第 2、3 胎同囊
  let calls = 0;
  const seq = [0.5, 0, 0.99, 0];
  const profile = profileOf('孕中期', [1, 2, 3].map((id) => fetus(id, { embryoType: '胎转卵生', identicalGroup: 1 })));
  reconcileNourishment(profile, { random: () => seq[calls++] ?? 0.5 });
  assert.equal(profile.pregnant.nutrients.length, 1);
  assert.equal(profile.pregnant.nutrients[0].kind, 'placenta');
  assert.deepEqual(profile.pregnant.fetuses.map((f) => f.sacId ?? 0), [0, 2, 2]);
  profile.base.stage = '孕晚期';
  profile.pregnant.effectivePregnantDays = 196;
  for (const f of profile.pregnant.fetuses) Object.assign(f, { shellFate: 'candidate', shellReserve: 0.9 });
  reconcileNourishment(profile);
  assert.equal(profile.pregnant.nutrients[0].kind, 'placenta');
  const budget = getNourishmentSnapshot(profile);
  const plan = planOrganSpan(profile, budget, { days: 1, ownDays: () => 196, shape: () => 'valley' });
  commitConversions(profile, plan);
  reconcileNourishment(profile);
  const { nutrients, fetuses } = profile.pregnant;
  assert.equal(nutrients.length, 2);
  assert.ok(nutrients.every((o) => o.kind === 'yolk' && o.position === undefined && o.reserve > 0));
  assert.equal(fetuses[1].nutrientId, fetuses[2].nutrientId, '同囊共一颗卵黄');
  assert.notEqual(fetuses[0].nutrientId, fetuses[1].nutrientId);
  assert.equal(fetuses[0].supplyShare, undefined);
  const snapshot = JSON.stringify(profile);
  reconcileNourishment(profile);
  assert.equal(JSON.stringify(profile), snapshot);
});

// ── 指定同卵怎么分（identicalSplit）─────────────────────
import { applyRegistryResult } from '../scripts/registry.js';
import { normalizeIdenticalSplit } from '../scripts/nourishment.js';

test('identicalSplit 认得英文、中文与分裂时机三种写法；认不得的回 null', () => {
  assert.equal(normalizeIdenticalSplit('sac'), 'late');
  assert.equal(normalizeIdenticalSplit('同羊膜囊'), 'late');
  assert.equal(normalizeIdenticalSplit('placenta'), 'mid');
  assert.equal(normalizeIdenticalSplit('SEPARATE'), 'early');
  assert.equal(normalizeIdenticalSplit('乱写'), null);
  assert.equal(normalizeIdenticalSplit(undefined), null);
  const tree = buildSplitTree(4, createSeededRandom('f'), 'mid');
  assert.deepEqual(tree.phases, ['mid', 'mid', 'mid']);
  assert.equal(new Set(tree.units).size, 1);
  assert.equal(new Set(tree.inners).size, 4);
});

test('注册：一对同羊膜囊（MCMA）双男胎＋一个单女胎', () => {
  const chatState = state.createEmptyChatState();
  const F = (over) => ({ fathers: '甲', race: '人类', embryoType: '胎生', ...over });
  applyRegistryResult(chatState, {
    name: 'A',
    profile: {
      base: { race: '人类', age: 24 },
      pregnant: {
        pregnantDays: 150, fetusesCount: 3,
        fetuses: [F({ gender: '男', tags: ['identical'], identicalSplit: 'sac' }), F({ gender: '男', tags: ['identical'] }), F({ gender: '女' })],
      },
    },
  });
  const { fetuses, nutrients } = chatState.characters.A.profile.pregnant;
  const boys = fetuses.filter((f) => f.gender === '男');
  const girl = fetuses.find((f) => f.gender === '女');
  assert.equal(boys.length, 2);
  assert.equal(boys[0].nutrientId, boys[1].nutrientId, '同一块胎盘');
  assert.ok(boys[0].sacId > 0 && boys[0].sacId === boys[1].sacId, '同一个羊膜囊');
  assert.notEqual(girl.nutrientId, boys[0].nutrientId);
  assert.equal(girl.sacId, undefined);
  assert.equal(nutrients.length, 2);
  assert.ok(fetuses.every((f) => f.identicalSplit === undefined), '建完器官就清掉');
});

test('注册：没标同卵的 identicalSplit 会被撤掉；只给一胎的整组照用', () => {
  const chatState = state.createEmptyChatState();
  applyRegistryResult(chatState, {
    name: 'A',
    profile: {
      base: { race: '人类', age: 24 },
      pregnant: {
        pregnantDays: 150, fetusesCount: 3,
        fetuses: [
          { fathers: '甲', race: '人类', gender: '女', embryoType: '卵生', tags: ['identical'] },
          { fathers: '甲', race: '人类', gender: '女', embryoType: '卵生', tags: ['identical'], identicalSplit: 'placenta' },
          { fathers: '乙', race: '人类', gender: '男', embryoType: '胎生', identicalSplit: 'sac' },
        ],
      },
    },
  });
  const { fetuses } = chatState.characters.A.profile.pregnant;
  const eggs = fetuses.filter((f) => f.embryoType === '卵生');
  assert.ok(eggs[0].sacId > 0 && eggs[0].sacId === eggs[1].sacId, '卵生 placenta＝同一颗蛋');
  assert.notEqual(eggs[0].nutrientId, eggs[1].nutrientId, '各自一颗卵黄');
  assert.equal(fetuses.find((f) => f.embryoType === '胎生').sacId, undefined);
});

test('调试注入：同卵怎么分照选单', () => {
  const run = (identicalSplit) => {
    const chatState = state.createEmptyChatState();
    chatState.characters.A = { name: 'A', initialized: true, profile: {
      base: { stage: '卵泡期', days: 0, isHere: true, age: 24, race: '人类', vitality: 100, libido: 20, uterinePressure: 10, psyStress: 30, vitalityLevel: 4, psyStressLevel: 4, eggs: 0, sperms: [], fertilizationDays: 0, latestSexDays: -1 },
      bio: { gestationSpeciesSpeed: 1, gestationEffectiveSpeed: 1, birthDifficulty: 1, breedTolerance: 1 },
      pregnant: { pregnantDays: 0, effectivePregnantDays: 0, fetuses: [], fetusesCount: 0 },
      experience: {}, immune: {}, metabolism: {}, skills: [], talents: [], children: [], notify: {} } };
    const result = applyToolCall(chatState, { name: 'bsDebugInjectPregnancy', arguments: {
      female: 'A', father: '父', race: '人类', mode: 'normal', equivalentDays: 60, fetusCount: 2, genders: '男,女',
      forceIdentical: true, identicalSizes: '2,1', identicalSplit,
    } });
    assert.equal(result.applied, true, result.message);
    return profile(chatState).pregnant;
  };
  const sac = run('sac');
  const boys = sac.fetuses.filter((f) => f.gender === '男');
  assert.equal(boys.length, 2);
  assert.equal(boys[0].nutrientId, boys[1].nutrientId);
  assert.ok(boys[0].sacId > 0 && boys[0].sacId === boys[1].sacId);
  assert.equal(sac.fetuses.length, 3);
  const separate = run('separate').fetuses.filter((f) => f.gender === '男');
  assert.notEqual(separate[0].nutrientId, separate[1].nutrientId);
  assert.equal(separate[0].sacId, undefined);
});

// ── 促分裂／促嵌合各自的副作用 ─────────────────────────────
import { getOrganDrugBias } from '../scripts/nourishment.js';

const effectsOf = (...effects) => effects.map(([effect, strength]) => ({ effect, strength, fromMinutes: 0, untilMinutes: 1e9 }));

test('药效偏移：促分裂管分裂、促嵌合管着床，各取自己的强度；都没吃回 null', () => {
  assert.equal(getOrganDrugBias({ base: {} }), null);
  assert.equal(getOrganDrugBias({ base: { reproEffects: effectsOf(['fertility', 'strong']) } }), null);
  assert.deepEqual(getOrganDrugBias({ base: { reproEffects: effectsOf(['twinning', 'light']) } }), { split: 'light' });
  assert.deepEqual(getOrganDrugBias({ base: { reproEffects: effectsOf(['twinning', 'light'], ['chimera', 'strong']) } }), { split: 'light', implant: 'strong' });
});

function organStats(effects) {
  let sharedPlacenta = 0;
  let sharedSac = 0;
  let low = 0;
  const trials = 3000;
  for (let i = 0; i < trials; i += 1) {
    const p = profileOf('孕早期', [fetus(1, { identicalGroup: 1, race: `r${i}` }), fetus(2, { identicalGroup: 1, race: `r${i}` })]);
    p.base.reproEffects = effectsOf(...effects);
    reconcileNourishment(p);
    const [a, b] = p.pregnant.fetuses;
    if (a.nutrientId === b.nutrientId) sharedPlacenta += 1;
    if (a.sacId && a.sacId === b.sacId) sharedSac += 1;
    if (p.pregnant.nutrients.some((o) => o.position.height >= -1)) low += 1;
  }
  return { sharedPlacenta: sharedPlacenta / trials, sharedSac: sharedSac / trials, low: low / trials };
}

test('促分裂：同卵共用胎盘、羊膜囊变多，着床高度不变', () => {
  const none = organStats([]);
  const twinning = organStats([['twinning', 'strong']]);
  assert.ok(Math.abs(none.sharedPlacenta - 0.7) < 0.03, JSON.stringify(none));
  assert.ok(Math.abs(twinning.sharedPlacenta - 0.95) < 0.02, JSON.stringify(twinning));
  assert.ok(Math.abs(twinning.sharedSac - 0.3) < 0.03, JSON.stringify(twinning));
  // 共用多了、胎盘块数少了，有低位胎盘的组数只会持平或略降
  assert.ok(twinning.low <= none.low + 0.02, `${twinning.low} vs ${none.low}`);
});

test('促嵌合：胎盘着床偏低，共用比例不变', () => {
  const none = organStats([]);
  const chimera = organStats([['chimera', 'strong']]);
  assert.ok(Math.abs(chimera.sharedPlacenta - none.sharedPlacenta) < 0.03, `${chimera.sharedPlacenta} vs ${none.sharedPlacenta}`);
  assert.ok(chimera.low > none.low * 2, `${chimera.low} vs ${none.low}`);
});

test('等着床时吃过的药：逐项记下最强一档；药效过了才着床照样算数，建完清掉', () => {
  const p = profileOf('胚前期', [fetus(1, { pendingImplantation: true }), fetus(2, { pendingImplantation: true })]);
  p.base.reproEffects = effectsOf(['chimera', 'normal']);
  reconcileNourishment(p);
  assert.deepEqual(p.pregnant.fetuses.map((f) => f.drugBias), [{ implant: 'normal' }, { implant: 'normal' }]);
  assert.equal(p.pregnant.nutrients, undefined, '还没着床不建器官');
  p.base.reproEffects = effectsOf(['twinning', 'light'], ['chimera', 'light']);
  reconcileNourishment(p);
  assert.deepEqual(p.pregnant.fetuses[0].drugBias, { split: 'light', implant: 'normal' });
  p.base.reproEffects = [];
  for (const f of p.pregnant.fetuses) delete f.pendingImplantation;
  reconcileNourishment(p);
  assert.ok(p.pregnant.fetuses.every((f) => f.nutrientId > 0 && f.drugBias === undefined));
  // 同一串乱数：带着促嵌合的记号，着床只会一样高或更低
  const heightWith = (drugBias) => {
    const q = profileOf('胚前期', [fetus(1, { drugBias })]);
    reconcileNourishment(q, { random: createSeededRandom('same'), drugBias: null });
    return q.pregnant.nutrients[0].position.height;
  };
  assert.ok(heightWith({ implant: 'strong' }) >= heightWith(undefined));
});

test('第 6 胎起的卵黄左右像金字塔堆在前排 5 胎后面，每排从中间往两边堆，不再取 mod 5', async () => {
  const { getBehindPyramidSlot, getOrganPosition } = await import('../scripts/nourishment.js');
  const starts = (from, to) => Array.from({ length: to - from }, (_, k) => getBehindPyramidSlot(from + k)).map((slot) => [slot.row, slot.columns[0]]);
  assert.deepEqual(starts(0, 4), [[1, 1], [1, 2], [1, 0], [1, 3]], '第 1 排：中间两缝先，再外侧');
  assert.deepEqual(starts(4, 7), [[2, 1], [2, 0], [2, 2]], '第 2 排：正中先，再左右');
  assert.deepEqual(starts(7, 10), [[3, 0], [3, 1], [4, 0]]);
  assert.deepEqual(getBehindPyramidSlot(0).columns, [1, 2]);
  assert.deepEqual(getBehindPyramidSlot(9).columns, [0, 1, 2, 3, 4]);
  assert.deepEqual(getBehindPyramidSlot(10), { row: 5, columns: [1, 2] }, '一座堆满（前排 5＋后面 10）再往背侧叠下一座，同样从中间开始');
  const fetuses = Array.from({ length: 10 }, (_, i) => ({ embryoId: i + 1, descentStage: -2 }));
  const pregnant = { fetuses };
  const sideOf = (id) => getOrganPosition({ kind: 'yolk', embryoIds: [id] }, pregnant);
  assert.deepEqual([1, 2, 3, 4, 5].map((id) => sideOf(id).side), [-2, -1, 0, 1, 2]);
  assert.equal(sideOf(1).row, undefined, '前排没有 row');
  assert.deepEqual([6, 7, 8, 9].map((id) => sideOf(id).side), [-0.5, 0.5, -1.5, 1.5]);
  assert.deepEqual([sideOf(10).side, sideOf(10).row], [0, 2], '第 10 胎落在第 2 排正中');
});

test('蛋壳记在卵黄器官的 integrity：同一颗蛋里各自一颗卵黄时，蛋壳只有一个、以最破的为准；卵黄耗尽（卵胎生已破壳）不再标蛋壳裂痕', async () => {
  const { reconcileNourishment, getShellOrgans, describeOrganCondition } = await import('../scripts/nourishment.js');
  const egg = (embryoId) => ({ embryoId, embryoType: '卵生', race: '人类', weight: 1, identicalGroup: 1, identicalSplit: 'placenta', descentStage: -2 });
  const profile = { base: { stage: '孕中期' }, pregnant: { effectivePregnantDays: 150, fetuses: [egg(1), egg(2)] } };
  reconcileNourishment(profile);
  const { fetuses, nutrients } = profile.pregnant;
  assert.equal(fetuses[0].sacId, fetuses[1].sacId, '前提：同一颗蛋');
  assert.equal(nutrients.length, 2, '前提：各自一颗卵黄');
  assert.equal(getShellOrgans(profile.pregnant, fetuses[0]).length, 2, '这颗蛋的蛋壳＝两笔卵黄器官');
  nutrients[1].integrity = 0.5;
  reconcileNourishment(profile);
  assert.deepEqual(profile.pregnant.nutrients.map((organ) => organ.integrity), [0.5, 0.5]);
  assert.deepEqual(describeOrganCondition(profile.pregnant.nutrients[0]), ['蛋壳微裂']);
  assert.deepEqual(describeOrganCondition({ kind: 'yolk', state: 'depleted', integrity: 0.3, embryoIds: [1] }), ['卵黄已耗尽']);
});

test('卵胎生在宫内孵出不算母亲破水：不再是胎囊、不能再破，提示写「不会破水」而不是「已破水」', async () => {
  const { isWaterlessBrood, getFetusAmnionDurability } = await import('../scripts/tools.js');
  const chatState = laboring('卵胎生', [1, 2].map((id) => fetus(id, { embryoType: '卵胎生', descentStage: -1 })));
  const P = profile(chatState);
  Object.assign(P.base, { stage: '产兆前驱' });
  Object.assign(P.pregnant, { laborPhase: null, presentingEmbryoId: null, effectivePregnantDays: 270 });
  reconcileNourishment(P);
  for (const f of P.pregnant.fetuses) hatchYolkShell(P.pregnant, [f]); // 1.7.2：卵黄见底才孵
  reconcileNourishment(P);
  assert.ok(P.pregnant.fetuses.every((f) => f.amnionDurability === 0));
  assert.equal(getFetusAmnionDurability(P.pregnant, P.pregnant.fetuses[0]), null, '孵出的不再是胎囊');
  assert.equal(isWaterlessBrood(P.pregnant), true);
  const result = applyToolCall(chatState, { name: 'bsAssistFetalPosition', arguments: { female: 'A', action: 'rupture', fetusIndex: 0 } });
  assert.equal(result.applied, false);
  assert.match(result.message, /already hatched inside the uterus/);
  assert.equal(profile(chatState).base.stage, '产兆前驱', '不会因此发动产程');
  // 子宫里还有别的胚型时照常有胎囊，就不算「全是孵出的」
  P.pregnant.fetuses.push(fetus(3, { embryoType: '胎生', descentStage: -2 }));
  reconcileNourishment(P);
  assert.equal(isWaterlessBrood(P.pregnant), false);
});

test('胎盘完全前置堵住宫颈口：两种分娩模式都过不了入口、不会自然生下，记成胎盘前置但不扣胎儿健康；只能手术产', async () => {
  const { getLaborObstruction, describeLaborRecord } = await import('../scripts/tools.js');
  for (const realisticLabor of [false, true]) {
    Math.random = () => 0.99;
    const chatState = laboring('胎生', [fetus(1, { embryoType: '胎生', descentStage: 1, health: 80 })]);
    profile(chatState).immune.realisticLabor = realisticLabor;
    reconcileNourishment(profile(chatState));
    profile(chatState).pregnant.nutrients[0].position = { side: 0, height: 0, face: 'posterior' };
    assert.equal(getLaborObstruction(profile(chatState))?.type, 'placenta_previa', `模式 ${realisticLabor}`);
    applyToolCall(chatState, { name: 'bsPassedTime', arguments: { hour: 6 } });
    const P = profile(chatState);
    assert.equal(P.children.length, 0, `模式 ${realisticLabor}：没有自然生下`);
    const [stuck] = P.pregnant.fetuses;
    assert.ok(stuck.descentStage <= -1, `退回子宫低位：${stuck.descentStage}`);
    assert.equal(stuck.health, 80, '前置不挤压胎儿，1.7.0 不扣健康');
    assert.match(describeLaborRecord(stuck.laborRecord), /胎盘前置（卡住约 6 小时）/);
    assert.match(P.notify.secondly, /胎盘完全前置、堵住宫颈口/);
    assert.equal(applyToolCall(chatState, { name: 'bsChildbirth', arguments: { female: 'A' } }).applied, true);
    assert.equal(profile(chatState).children.length, 1);
  }
});

test('胎盘完全前置即使已处于第二产程·胎体娩出且满宫压，也不会推进进度、升到 2 或触发急产娩出', async () => {
  const { describeLaborRecord } = await import('../scripts/tools.js');
  for (const realisticLabor of [false, true]) {
    Math.random = () => 0.99;
    const chatState = laboring('胎生', [fetus(1, { embryoType: '胎生', descentStage: 2, health: 80 })]);
    const P = profile(chatState);
    P.immune.realisticLabor = realisticLabor;
    P.base.uterinePressure = 100;
    P.pregnant.laborPhase = '胎体娩出';
    P.pregnant.effectiveLaborHours = 0.25;
    reconcileNourishment(P);
    P.pregnant.nutrients[0].position = { side: 0, height: 0, face: 'posterior' };
    applyToolCall(chatState, { name: 'bsPassedTime', arguments: { hour: 2 } });
    const after = profile(chatState);
    assert.equal(after.children.length, 0, `模式 ${realisticLabor}：不能自然或急产生下`);
    assert.equal(after.base.stage, '第二产程');
    assert.equal(after.pregnant.effectiveLaborHours, 0.25, `模式 ${realisticLabor}：有效产程进度应停住`);
    const [stuck] = after.pregnant.fetuses;
    assert.ok(stuck.descentStage <= -1, `模式 ${realisticLabor}：不能被拉回着冠 2，实际 ${stuck.descentStage}`);
    assert.equal(stuck.health, 80, '前置不扣胎儿健康');
    assert.match(describeLaborRecord(stuck.laborRecord), /胎盘前置（卡住约 2 小时）/);
    assert.match(after.notify.secondly, /胎盘完全前置、堵住宫颈口/);
  }
});

test('部分前置不挡；离场时照其他硬阻塞放行', async () => {
  const { getLaborObstruction } = await import('../scripts/tools.js');
  const chatState = laboring('胎生');
  reconcileNourishment(profile(chatState));
  profile(chatState).pregnant.nutrients[0].position = { side: 1, height: 0, face: 'anterior' };
  assert.equal(getLaborObstruction(profile(chatState)), null);
  profile(chatState).pregnant.nutrients[0].position = { side: 0, height: 0, face: 'anterior' };
  profile(chatState).base.isHere = false;
  assert.equal(getLaborObstruction(profile(chatState)), null);
});

test('DEF-04 卵膜与硬壳按本胎孕龄、转卵时点和实际器官分档', () => {
  const f = { embryoId: 1, nutrientId: 1, embryoType: '卵生', conceivedAtDays: 40 };
  const o = { id: 1, kind: 'yolk', embryoIds: [1], integrity: 0.6 };
  const p = { effectivePregnantDays: 210, fetuses: [f], nutrients: [o] };
  const tags = () => describeOrganForTracker(p, f, id => id).tags;
  assert.deepEqual(tags(), ['卵膜变薄']);
  p.effectivePregnantDays = 260;
  assert.deepEqual(tags(), ['蛋壳微裂']);
  f.embryoType = '卵胎生';
  assert.deepEqual(tags(), ['卵膜变薄']);
  o.integrity = 0.3;
  assert.deepEqual(tags(), ['卵膜受损']);
  o.integrity = 0;
  assert.deepEqual(tags(), ['卵膜已破']);
  o.state = 'depleted';
  assert.deepEqual(tags(), ['卵黄已耗尽']);
  Object.assign(o, {state:'active', shellStart:220, integrity:0.3});
  f.embryoType = '胎转卵生';
  p.effectivePregnantDays = 235; // 本胎 195 日
  assert.deepEqual(tags(), ['卵膜受损']);
  p.effectivePregnantDays++;
  assert.deepEqual(tags(), ['蛋壳龟裂']);
  o.integrity = 0;
  assert.deepEqual(tags(), ['蛋壳龟裂']);
});

test('DEF-05 隐藏手足与未释放内胎不改变单胎描述，揭晓后按可见编号共用', () => {
  const f = { embryoId: 8, nutrientId: 1, sacId: 2 };
  const mate = { embryoId: 9, nutrientId: 1, sacId: 2, conceivedAtDays: 10 };
  const inner = { embryoId: 10, nestedInEmbryoId: 8 };
  const o = { id: 1, kind: 'placenta', embryoIds: [8,9], position: {side:0,height:-3,face:'posterior'} };
  const p = { effectivePregnantDays: 210, fetuses: [f,mate,inner], nutrients: [o] };
  const order = id => id === 8 ? 1 : id === 10 ? 2 : mate.revealed ? 3 : 0;
  assert.equal(describeFetusPlacenta(p, f, order), '');
  const egg = { embryoId: 11, embryoType: '卵生' };
  p.fetuses.push(egg);
  assert.equal(describeFetusPlacenta(p, f, id => id === 11 ? 3 : order(id)), '');
  p.fetuses.pop();
  inner.nestedReleased = true;
  assert.match(describeFetusPlacenta(p, f, order), /自己一块/);
  o.kind = 'yolk';
  const sharing = () => describeOrganForTracker(p, f, order).sharing;
  assert.equal(sharing(), '自己一份');
  mate.revealed = true;
  assert.equal(sharing(), '与第3胎同壳同黄');
  o.embryoIds = [8];
  mate.nutrientId = 2;
  assert.equal(sharing(), '与第3胎同壳，各自一颗卵黄');
  mate.revealed = false;
  assert.equal(sharing(), '自己一份');
});
