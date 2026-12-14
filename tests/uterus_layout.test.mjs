// 子宫像素图的版面计算：只读状态、结果稳定，隐藏胎与待着床胚胎不出现。
import assert from 'node:assert/strict';
import { reconcileWombSlots } from '../scripts/womb_space.js';
import test from 'node:test';

import { getSharedEggGeom } from '../scripts/uterus_organs.js';
import { computeUterusLayout, MAX_DRAWN_FETUSES, quantizeAngle, wombRadius } from '../scripts/uterus_layout.js';

const fetus = (embryoId, over = {}) => ({
  embryoId, fusionCheckedWith: [], tags: [], fathers: `父${embryoId}`, race: '人类', fatherRace: '人类',
  gender: '女', embryoType: '胎生', weight: 1, tendencyAngle: 0, affinity: 0, amnionDurability: 100, descentStage: -2, ...over,
});

function profile(stage, fetuses = [], { days = 140, base = {}, pregnant = {} } = {}) {
  return {
    base: { stage, days: 0, race: '人类', libido: 0, uterinePressure: 0, sperms: [], ...base },
    pregnant: { pregnantDays: days, effectivePregnantDays: days, fetuses, presentingEmbryoId: null, ...pregnant },
    immune: {},
  };
}

test('没怀孕时仍有子宫，没有任何胎儿与胎囊', () => {
  const layout = computeUterusLayout(profile('卵泡期', [], { days: 0 }), { stageProgress: 0.5 });
  assert.equal(layout.fetuses.length, 0);
  assert.equal(layout.sacs.length, 0);
  assert.equal(layout.emptyStage, '卵泡期');
  assert.ok(layout.womb.rx > 0 && layout.womb.ry > 0);
  assert.match(layout.summary, /没有胎儿/);
});

test('子宫随孕程长大，未孕最小', () => {
  const empty = computeUterusLayout(profile('卵泡期', [], { days: 0 }));
  const mid = computeUterusLayout(profile('孕中期', [fetus(1)], { days: 140 }));
  const late = computeUterusLayout(profile('孕晚期', [fetus(1)], { days: 260 }));
  assert.ok(empty.womb.rx < mid.womb.rx && mid.womb.rx < late.womb.rx);
  assert.ok(late.womb.bottom <= 120 && late.tract.canalBottom <= 120 + 8);
});

test('未揭晓的异期胎与待着床胚胎不出现在版面里', () => {
  const layout = computeUterusLayout(profile('孕中期', [
    fetus(1),
    fetus(2, { conceivedAtDays: 100, tags: ['superfetation'] }),
    fetus(3, { pendingImplantation: true }),
  ]));
  assert.deepEqual(layout.fetuses.map((item) => item.embryoId), [1]);
  assert.match(layout.summary, /1 胎/);
});

test('月经周期里还没着床的受精卵不画', () => {
  const layout = computeUterusLayout(profile('黄体期', [fetus(1)], { days: 0 }));
  assert.equal(layout.fetuses.length, 0);
  assert.equal(layout.emptyStage, '黄体期');
});

test('超过 5 胎只画 5 个，其余以 hiddenCount 回传；先露胎一定在内', () => {
  const fetuses = Array.from({ length: 7 }, (_, i) => fetus(i + 1));
  const layout = computeUterusLayout(profile('第一产程', fetuses, {
    days: 280, pregnant: { presentingEmbryoId: 7, laborPhase: '潜伏期' },
  }));
  assert.equal(layout.fetuses.length, MAX_DRAWN_FETUSES);
  assert.equal(layout.hiddenCount, 2);
  assert.ok(layout.fetuses.some((item) => item.embryoId === 7 && item.presenting));
  // 1.7.2：只画 Z0 那一排，左右照格位（不是阵列顺序）；存好格位后阵列反序画出来一样
  const xs = layout.fetuses.map((item) => item.x);
  assert.deepEqual([...xs].sort((a, b) => a - b), xs, '由左到右');
  reconcileWombSlots(fetuses, { pinned: new Set([fetuses[6]]) });
  const placed = computeUterusLayout(profile('第一产程', fetuses, { days: 280, pregnant: { presentingEmbryoId: 7, laborPhase: '潜伏期' } }));
  const reversed = computeUterusLayout(profile('第一产程', [...fetuses].reverse(), { days: 280, pregnant: { presentingEmbryoId: 7, laborPhase: '潜伏期' } }));
  assert.deepEqual(reversed.fetuses.map((item) => item.embryoId), placed.fetuses.map((item) => item.embryoId), '阵列反序不变');
  assert.ok(placed.fetuses.every((item) => fetuses.find((f) => f.embryoId === item.embryoId).row === 0), '画的都是 Z0');
});

test('同一胎囊（同 sacId）合成一个膜，范围涵盖全部成员', () => {
  const twin = { identicalGroup: 1, sacId: 1, tags: ['identical'] };
  const layout = computeUterusLayout(profile('孕晚期', [fetus(1, twin), fetus(2, twin), fetus(3)], { days: 220 }));
  assert.equal(layout.sacs.length, 2);
  const shared = layout.sacs.find((sac) => sac.embryoIds.length === 2);
  for (const id of [1, 2]) {
    const item = layout.fetuses.find((f) => f.embryoId === id);
    assert.ok(Math.abs(item.x - shared.cx) <= shared.rx && Math.abs(item.y - shared.cy) <= shared.ry, `胎儿 ${id} 在膜内`);
  }
});

test('孕早期还不画胎囊；破水的胎囊耐久带出来', () => {
  assert.equal(computeUterusLayout(profile('孕早期', [fetus(1)], { days: 40 })).sacs.length, 0);
  const broken = computeUterusLayout(profile('第一产程', [fetus(1, { amnionDurability: 0 })], { days: 280 }));
  assert.equal(broken.sacs[0].durability, 0);
});

test('同一状态重算结果完全相同', () => {
  const state = profile('孕晚期', [fetus(1, { descentStage: -3 }), fetus(2), fetus(3, { descentStage: -1 })], { days: 230 });
  assert.deepEqual(computeUterusLayout(state), computeUterusLayout(state));
});

test('产道内的胎儿在中轴上，位置低于子宫底部', () => {
  const layout = computeUterusLayout(profile('第二产程', [fetus(1, { descentStage: 2 }), fetus(2, { descentStage: -1 })], {
    days: 280, pregnant: { presentingEmbryoId: 1, laborPhase: '胎体下降' },
  }));
  const canal = layout.fetuses.find((item) => item.embryoId === 1);
  assert.equal(canal.x, layout.womb.cx);
  assert.ok(canal.y > layout.womb.bottom - 6);
});

test('胎儿留在子宫壁内侧', () => {
  const fetuses = Array.from({ length: 5 }, (_, i) => fetus(i + 1, { descentStage: [-3, -2, -1, -2, -3][i] }));
  const layout = computeUterusLayout(profile('孕晚期', fetuses, { days: 250 }));
  for (const item of layout.fetuses) {
    const edge = wombRadius(layout.womb, item.y);
    assert.ok(Math.abs(item.x - layout.womb.cx) <= edge, `胎儿 ${item.embryoId} 越出子宫壁`);
  }
});

test('各胚型与自身孕龄选到对应的图块；异期胎按自己的孕龄', () => {
  const layout = computeUterusLayout(profile('孕晚期', [
    fetus(1, { embryoType: '卵生' }),
    fetus(2, { embryoType: '不定型', conceivedAtDays: 150, revealed: true, tags: ['superfetation'] }),
  ], { days: 230 }));
  const [egg, amorphous] = layout.fetuses;
  assert.deepEqual([egg.sprite.type, egg.sprite.stage], ['卵生', 2]);
  assert.deepEqual([amorphous.sprite.type, amorphous.sprite.stage], ['不定型', 0]);
  assert.ok(amorphous.size < egg.size, '晚到的异期胎较小');
});

test('孕中孕的内胎挂在宿主身上，不占格位', () => {
  const layout = computeUterusLayout(profile('孕晚期', [
    fetus(1),
    fetus(2, { nestedInEmbryoId: 1, conceivedAtDays: 100, revealed: true, tags: ['superfetation', 'nested'] }),
  ], { days: 230 }));
  assert.equal(layout.fetuses.length, 1);
  assert.deepEqual(layout.fetuses[0].inner.map((inner) => inner.embryoId), [2]);
});

test('孕中孕的内胎照自己的生长型长大，最多画到宿主的六成', () => {
  const innerAt = (conceivedAtDays) => computeUterusLayout(profile('孕晚期', [
    fetus(1, { weight: 2 }),
    fetus(2, { nestedInEmbryoId: 1, conceivedAtDays, revealed: true, tags: ['superfetation', 'nested'] }),
  ], { days: 250 })).fetuses[0];
  const young = innerAt(200);
  const older = innerAt(80);
  assert.ok(young.inner[0].size < older.inner[0].size, `刚嵌进去的内胎比较小：${young.inner[0].size} vs ${older.inner[0].size}`);
  assert.ok(older.inner[0].size <= Math.round(older.size * 0.6), '不超过宿主六成');
});

test('胎位角量化成 8 个方向', () => {
  assert.deepEqual([0, 20, 23, 170, 359, -30, 720].map(quantizeAngle), [0, 0, 45, 180, 0, 315, 0]);
});

test('宫压、性欲、精液依上限换算', () => {
  const calm = computeUterusLayout(profile('卵泡期', [], { days: 0, base: { uterinePressure: 0, libido: 0 } }), { pressureCap: 50, libidoCap: 100 });
  const hot = computeUterusLayout(profile('卵泡期', [], { days: 0, base: { uterinePressure: 50, libido: 100, sperms: [{ male: 'M', value: 60 }] } }), { pressureCap: 50, libidoCap: 100 });
  assert.equal(calm.pressureLevel, 0);
  assert.equal(hot.pressureLevel, 3);
  assert.equal(calm.libidoHeat, 0);
  assert.equal(hot.libidoHeat, 1);
  assert.equal(calm.fluidHeight, 0);
  assert.ok(hot.fluidHeight > 0);
  const pregnantFluid = computeUterusLayout(profile('孕晚期', [fetus(1)], { days: 260, base: { sperms: [{ male: 'M', value: 60 }] } }));
  const share = (layout) => layout.fluidHeight / ((layout.womb.ry - layout.wallInset) * 2);
  assert.ok(pregnantFluid.semenCapacity > hot.semenCapacity);
  assert.ok(share(pregnantFluid) < share(hot), '液面按量÷容量：同样的量在容量较大的子宫里占比较低');
});

test('阻塞的胎儿带出阻塞类型；非真实模式没有阻塞', () => {
  const stuck = (realisticLabor) => ({
    ...profile('第二产程', [fetus(1, { descentStage: 3, shoulderDystocia: true }), fetus(2)], {
      days: 280, pregnant: { presentingEmbryoId: 1, laborPhase: '胎体娩出' },
    }),
    immune: { realisticLabor },
  });
  const layout = computeUterusLayout(stuck(true));
  assert.equal(layout.obstruction.type, 'shoulder_dystocia');
  assert.deepEqual(layout.obstruction.embryoIds, [1]);
  assert.match(layout.obstruction.message, /肩/);
  assert.equal(layout.fetuses.find((item) => item.embryoId === 1).obstruction, 'shoulder_dystocia');
  assert.equal(layout.fetuses.find((item) => item.embryoId === 2).obstruction, null);
  assert.equal(computeUterusLayout(stuck(false)).obstruction, null);
});

test('胎背朝右的图块镜像；胎背朝后的脸朝外', () => {
  const layout = computeUterusLayout(profile('孕晚期', [
    fetus(1, { backSide: '左前' }), fetus(2, { backSide: '右前' }), fetus(3, { backSide: '左后' }), fetus(4, { backSide: '右后' }),
  ], { days: 230 }));
  const byId = [...layout.fetuses].sort((a, b) => a.embryoId - b.embryoId);
  assert.deepEqual(byId.map((item) => [item.sprite.mirror, item.sprite.posterior]), [[false, false], [true, false], [false, true], [true, true]]);
});

test('宫压危机带出警告：孕早中期伤胎、孕晚期早产、临产发动；警告过后标为即将；流产免疫只挡早产', () => {
  const at = (stage, days, over = {}) => computeUterusLayout({
    ...profile(stage, [fetus(1)], { days, base: { uterinePressure: 999 } }),
    ...over,
  }).pressureRisk;
  assert.equal(computeUterusLayout(profile('孕中期', [fetus(1)], { days: 140 })).pressureRisk, null);
  assert.deepEqual([at('孕中期', 140).type, at('孕中期', 140).imminent], ['damage', false]);
  assert.equal(at('孕中期', 140, { cooldown: { pregnancyPressureWarning: true } }).imminent, true);
  assert.equal(at('孕晚期', 230).type, 'preterm');
  assert.deepEqual([at('临产期', 270).type, at('临产期', 270).imminent], ['labor', true]);
  assert.equal(at('孕中期', 140, { immune: { miscarriage: true } }).type, 'damage', '免疫只挡见底流产，照样会伤胎');
  assert.equal(at('孕晚期', 230, { immune: { miscarriage: true } }), null, '免疫挡早产');
  assert.equal(at('临产期', 270, { immune: { miscarriage: true } }).imminent, true, '66% 的自然发动不受免疫阻挡');
  assert.equal(computeUterusLayout(profile('卵泡期', [], { days: 0, base: { uterinePressure: 999 } })).pressureRisk, null);
});

test('精液容量：未孕看内膜、假孕偏小、产后略大，都落在 75～125', () => {
  const capacity = (stage, stageProgress) => computeUterusLayout(
    profile(stage, [], { days: 0, base: { sperms: [{ value: 1 }] } }),
    { stageProgress, pressureCap: 50 },
  ).semenCapacity;
  assert.equal(capacity('排卵期', 0.5), 100, '内膜一般时就是 100');
  assert.equal(capacity('卵泡期', 0), 125, '内膜最薄的卵泡期初期最大');
  assert.equal(capacity('黄体期', 1), 88);
  assert.equal(capacity('假孕期', 0), 85);
  assert.equal(capacity('假孕期', 1), 75, '假孕内膜偏厚，比平常好灌满');
  assert.equal(capacity('产后恢复', 0), 120, '产后子宫大但满是恶露，只略多');
  assert.equal(capacity('产后恢复', 1), 100);

  const early = computeUterusLayout(profile('产后恢复', [], { days: 0 }), { stageProgress: 0, pressureCap: 50 });
  const late = computeUterusLayout(profile('产后恢复', [], { days: 0 }), { stageProgress: 1, pressureCap: 50 });
  const follicular = computeUterusLayout(profile('卵泡期', [], { days: 0 }), { stageProgress: 0, pressureCap: 50 });
  assert.ok(early.womb.rx > late.womb.rx, '产后子宫随恢复缩小');
  assert.equal(late.womb.rx, follicular.womb.rx, '恢复完回到原大');
});

test('怀孕的容量＝子宫容积×空隙：孕中期最宽、足月单胎刚好 100，宫压越高越小', () => {
  const capacity = (days, fetuses, uterinePressure = 0) => computeUterusLayout(
    profile('孕中期', fetuses, { days, base: { uterinePressure, sperms: [{ value: 1 }] } }),
    { pressureCap: 100 },
  ).semenCapacity;
  assert.equal(capacity(280, [fetus(1)]), 100, '足月单胎刚好 100');
  assert.ok(capacity(196, [fetus(1)]) > capacity(280, [fetus(1)]), '孕中期比足月宽');
  assert.ok(capacity(56, [fetus(1)]) > 100, '孕早期子宫已开始撑开');
  assert.ok(capacity(280, [fetus(1), fetus(2), fetus(3)]) < capacity(280, [fetus(1)]), '三胎足月比单胎挤');
  assert.ok(capacity(280, [fetus(1, { weight: 1.3 })]) > capacity(280, [fetus(1)]), '大胎撑得更大');
  assert.equal(capacity(280, [fetus(1)], 90), 70, '宫压到颤动级打七折');
});

test('到容量才算满：未孕是灌满（微胀）、怀孕是浸满（不胀）；液面按量÷容量画', () => {
  const empty = (value) => computeUterusLayout(
    profile('排卵期', [], { days: 0, base: { sperms: [{ male: '甲', value }] } }),
    { stageProgress: 0.5, pressureCap: 50 },
  );
  const base = empty(0);
  const half = empty(50);
  const full = empty(100);
  const flooding = empty(300);
  assert.equal(half.semenFull, false);
  assert.equal(half.womb.rx, base.womb.rx);
  assert.ok(half.fluidHeight > 0 && half.fluidHeight < (half.womb.ry - half.wallInset) * 2);
  assert.equal(full.semenFull, true);
  assert.equal(full.semenSoaked, false, '未孕是灌满');
  assert.equal(full.womb.rx, base.womb.rx + 1, '灌满时微胀');
  assert.equal(full.fluidHeight, (full.womb.ry - full.wallInset) * 2, '液面到宫腔顶');
  assert.equal(flooding.semenOverflow, 1, '溢出量封顶为 1，决定渗出的滴数');

  const pregnantAt = (value) => computeUterusLayout(
    profile('临产期', [fetus(1)], { days: 280, base: { sperms: [{ male: '甲', value }] } }),
    { pressureCap: 100 },
  );
  const soaked = pregnantAt(100);
  assert.equal(soaked.semenSoaked, true, '怀孕是浸满');
  assert.equal(soaked.womb.rx, pregnantAt(0).womb.rx, '浸满不胀');
});

// ---- 鞘与剑（1.4.0）----
test('阴道长度照鞘相对她体型的级数：相称 22，每级 ×2^(1/3)，夹在 14～32', async () => {
  const { SHEATH_BASE_LENGTH } = await import('../scripts/uterus_layout.js');
  const state = profile('卵泡期', [], { days: 0 });
  const length = (relative, loose = false) => computeUterusLayout(state, { sheath: { relative, loose } }).tract;
  assert.equal(computeUterusLayout(state).tract.canalLength, SHEATH_BASE_LENGTH);
  assert.equal(length(0).canalLength, 22);
  assert.equal(length(1).canalLength, 28);
  assert.equal(length(-1).canalLength, 17);
  assert.equal(length(-9).canalLength, 14);
  assert.ok(length(9).canalLength <= 32);
  assert.equal(length(0).canalBottom - length(0).canalTop, 22);
  assert.equal(length(0, true).canalLoose, 1);
  assert.equal(length(0).canalLoose, 0);
  // 大肚子时产道仍留在画布内
  const late = computeUterusLayout(profile('孕晚期', [fetus(1)], { days: 270 }), { sheath: { relative: 2 } }).tract;
  assert.ok(late.canalBottom <= 118 && late.canalLength >= 14, JSON.stringify(late));
});

test('插入的契合画面：分段、方向与剑宽都从 penetrationFit 读', async () => {
  const { getPenetrationFitView } = await import('../scripts/uterus_layout.js');
  assert.equal(getPenetrationFitView(null), null);
  assert.deepEqual(getPenetrationFitView({ male: '甲', diff: 0.3 }), { tier: 0, direction: 0, swordWidth: 9, swordLength: 22, diff: 0.3 });
  assert.deepEqual(getPenetrationFitView({ diff: 1 }), { tier: 1, direction: 1, swordWidth: 11, swordLength: 27, diff: 1 });
  assert.deepEqual(getPenetrationFitView({ diff: -2 }), { tier: 2, direction: -1, swordWidth: 5, swordLength: 12, diff: -2 });
  assert.equal(getPenetrationFitView({ diff: 3 }).tier, 3);
  assert.equal(getPenetrationFitView({ diff: 5 }).tier, 4);
  assert.equal(getPenetrationFitView({ diff: 5 }).swordWidth, 17);
  assert.equal(getPenetrationFitView({ diff: 3 }).swordWidth, 15);
  assert.equal(getPenetrationFitView({ diff: -3 }).swordWidth, 3);
  assert.equal(getPenetrationFitView({ diff: -6 }).swordWidth, 1);
  assert.equal(getPenetrationFitView({ diff: -6 }).swordLength, 6);
  assert.equal(getPenetrationFitView({ diff: 5 }).swordLength, 42);
  assert.equal(getPenetrationFitView({ diff: -3 }).swordLength, 7);
  // 魔法消弭体型差：恰好相称；旧纪录没有带正负号的差距：照相称画
  assert.deepEqual(getPenetrationFitView({ diff: 3, sizeBridge: true }), { tier: 0, direction: 0, swordWidth: 9, swordLength: 22, diff: 0 });
  assert.deepEqual(getPenetrationFitView({ gap: 3, label: '极不相称' }), { tier: 0, direction: 0, swordWidth: 9, swordLength: 22, diff: null });
  const layout = computeUterusLayout(profile('卵泡期', [], { days: 0, base: { penetrationFit: { male: '甲', diff: 2 } } }));
  assert.equal(layout.penetrationFit.tier, 2);
  assert.equal(computeUterusLayout(profile('卵泡期', [], { days: 0 })).penetrationFit, null);
});

test('宫顶、宫中、低位画出来的高低一定分得开：同层错开与推挤都不越过到相邻层的中线', () => {
  const f = (id, d) => ({ embryoId: id, race: '人类', fatherRace: '人类', embryoType: '胎生', weight: 1, descentStage: d, tags: [], amnionDurability: 100 });
  let checked = 0;
  for (const days of [150, 230, 280]) for (let n = 2; n <= 5; n += 1) {
    const combos = [];
    const rec = (arr) => { if (arr.length === n) { combos.push(arr); return; } for (const d of [-3, -2, -1]) rec([...arr, d]); };
    rec([]);
    for (const levels of combos) {
      const profile = { base: { stage: '孕晚期', race: '人类' }, bio: {}, experience: {}, pregnant: { pregnantDays: days, effectivePregnantDays: days, fetuses: levels.map((d, i) => f(i + 1, d)) } };
      const spots = computeUterusLayout(profile, {}).fetuses;
      for (const a of spots) for (const b of spots) {
        if (levels[a.embryoId - 1] < levels[b.embryoId - 1]) assert.ok(a.y < b.y, `${days} 天 ${JSON.stringify(levels)}：${spots.map((s) => s.y)}`);
      }
      checked += 1;
    }
  }
  assert.equal(checked, 3 * (9 + 27 + 81 + 243));
});

test('DEF-02 蓄养型胎盘保留胚型，胎儿本身仍使用胎生图块', () => {
  const p = profile('孕中期', [fetus(1, {embryoType:'胎转卵生',nutrientId:1})], {pregnant:{
    nutrients:[{id:1,kind:'placenta',embryoIds:[1],state:'active',position:{face:'anterior',side:1,height:-2}}]
  }});
  const item = computeUterusLayout(p).fetuses[0];
  assert.equal(item.embryoType, '胎转卵生');
  assert.equal(item.sprite.type, '胎生');
});

test('DEF-06 跨排双黄共用一个投影，未揭晓与全后排不画第二颗卵黄', () => {
  const group = [1,2].map((id,i) => fetus(id,{embryoType:'卵生',nutrientId:id,row:i,lane:0,sacId:9}));
  const nutrients = group.map(f => ({id:f.embryoId,kind:'yolk',embryoIds:[f.embryoId],state:'active',integrity:1,reserve:0.8}));
  const p = profile('孕晚期',group,{days:240,pregnant:{nutrients}});
  const layout = computeUterusLayout(p);
  assert.equal(layout.fetuses.length,1);
  assert.equal(layout.organs.length,1);
  const [egg] = layout.organs;
  assert.deepEqual(egg.embryoIds,[1,2]);
  const [item] = layout.fetuses;
  const geom = getSharedEggGeom(egg,[{x:item.x,y:item.y,fetus:item}],layout);
  assert.equal(geom.isDual,true);
  assert.equal(geom.cx,layout.womb.cx);
  group[1].conceivedAtDays = 10;
  const single = computeUterusLayout(p).organs[0];
  assert.deepEqual(single.embryoIds,[1]);
  assert.equal(single.shared,'none');
  group[0].row = 2;
  assert.equal(computeUterusLayout(p).organs.length,0);
});

test('DEF-06/08 后排进入 H 不改 Z0 的五胎坐标；互锁左右分开，解除后居中', () => {
  const group = [1,2,3,4,5].map((id,i)=>fetus(id,{row:0,lane:i,descentStage:i<2?-3:-2}));
  const a = fetus(6,{row:1,lane:0,descentStage:-1,tendencyAngle:180});
  const b = fetus(7,{row:2,lane:0,descentStage:-1,tendencyAngle:0});
  const p = profile('第一产程',[...group,a,b],{days:270,pregnant:{presentingEmbryoId:6}});
  p.immune.realisticLabor=true;
  const front = l=>l.fetuses.filter(f=>f.embryoId<=5).map(f=>[f.x,f.y,f.squeeze]);
  const before = computeUterusLayout(p);
  a.descentStage=0;
  const single = computeUterusLayout(p);
  assert.deepEqual(single.womb,before.womb);
  assert.deepEqual(front(single),front(before));
  b.descentStage=0;
  b.inletIntruder=true;
  const locked=computeUterusLayout(p);
  assert.equal(locked.obstruction?.type,'twin_lock');
  const [left,right]=locked.fetuses.filter(f=>f.descent===0).sort((a,b)=>a.x-b.x);
  assert.ok(left.x < locked.womb.cx && right.x > locked.womb.cx);
  assert.equal(left.x + right.x, locked.womb.cx*2);
  assert.deepEqual(front(locked),front(before));
  b.descentStage=-1;
  delete b.inletIntruder;
  assert.equal(computeUterusLayout(p).fetuses.find(f=>f.embryoId===6).x,locked.womb.cx);
});

test('DEF-08 只有后排可见时摘要仍报告在宫胎数', () => {
  const layout = computeUterusLayout(profile('孕中期',[fetus(1,{row:1,lane:0})]));
  assert.equal(layout.hiddenCount,1);
  assert.match(layout.summary,/1 胎/);
  assert.doesNotMatch(layout.summary,/没有胎儿/);
});
