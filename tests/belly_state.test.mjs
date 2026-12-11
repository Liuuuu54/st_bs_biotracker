// 孕体特写：追踪器状态 → 特写状态的换算。
import assert from 'node:assert/strict';
import test from 'node:test';

import { buildBellyCloseupState, getBellyCueAction, getBellyThrustReach, resolveBellyCuePair, getBellyHormoneStage, getBellyLaborPhase, isBellyNude } from '../scripts/belly_state.js';

const input = (over = {}) => ({
  drawable: true, sigma: 0.4, body: { build: 55, bust: 72, hip: 60 }, bellySize: 7, stage: '孕晚期', laborPhase: null, stageProgress: 0.5,
  effectiveDays: 270, births: 1,
  stats: { vitality: { value: 60, cap: 120 }, libido: { value: 30, cap: 100 }, stress: { value: 0, cap: 110 }, uterine: { value: 10, cap: 100 } },
  needs: { hunger: { value: 75, cap: 150 }, sleep: { value: 150, cap: 150 }, excretion: { value: 100, cap: 200 }, milk: { value: 30, cap: 150 }, odor: { value: 0, cap: 150 } },
  outfit: { enabled: true, main: { name: '连衣裙' }, wearState: '整齐' },
  fetuses: [{ embryoId: 'a', ownAge: 270, weight: 1.2, bulkRatio: 1, healthRatio: 0.8, canMove: true }, { embryoId: 'b', ownAge: 135, weight: 1, bulkRatio: 0.5, healthRatio: 0.2, canMove: false }],
  womb: { womb: { cx: 48, top: 20, bottom: 80, rx: 20 }, fetuses: [{ embryoId: 'a', x: 40, y: 35 }, { embryoId: 'b', x: 58, y: 70 }] },
  ...over,
});

test('身体量直接沿用：体型、当下的胸臀体重、孕肚大小', () => {
  const state = buildBellyCloseupState(input());
  assert.equal(state.sigma, 0.4);
  assert.deepEqual([state.cup, state.build, state.hip, state.pressure], [72, 55, 60, 7]);
  assert.equal(state.days, 270);
  assert.equal(state.births, 1);
  assert.equal(state.stageProgress, 50);
  // 超出范围的夹住
  const wild = buildBellyCloseupState(input({ sigma: 9, body: { build: 400, bust: 999, hip: -5 }, bellySize: 30 }));
  assert.deepEqual([wild.sigma, wild.cup, wild.build, wild.hip, wild.pressure], [3, 150, 100, 0, 15]);
});

test('状态值与需求换成占上限的百分比；免除乳意的不涨不漏', () => {
  const state = buildBellyCloseupState(input());
  assert.deepEqual([state.vitality, state.libido, state.stress, state.uterine], [50, 30, 0, 10]);
  assert.deepEqual([state.hunger, state.sleep, state.excretion, state.milk, state.odor], [50, 100, 50, 20, 0]);
  assert.equal(state.noMilk, false);
  const undead = buildBellyCloseupState(input({ needs: { ...input().needs, milk: null, sleep: null } }));
  assert.equal(undead.noMilk, true);
  assert.equal(undead.milk, 0);
  assert.equal(undead.sleep, 0);
});

test('穿着：衣柜没开或有穿主衣物照有穿画，没有主衣物或写明全裸才画全裸', () => {
  assert.equal(isBellyNude({ enabled: false }), false);
  assert.equal(isBellyNude(null), false);
  assert.equal(isBellyNude({ enabled: true, main: { name: '衬衫' }, wearState: '整齐' }), false);
  assert.equal(isBellyNude({ enabled: true, main: { name: '衬衫' }, wearState: '半脱' }), false);
  assert.equal(isBellyNude({ enabled: true, main: null, wearState: '整齐' }), true);
  assert.equal(isBellyNude({ enabled: true, main: { name: '衬衫' }, wearState: '全裸' }), true);
  // 衣柜保留的 id 0「全裸」：mainItemId=0 明确全裸（1.4.3 时误画成有穿）
  assert.equal(isBellyNude({ enabled: true, main: { id: 0, name: '全裸', slot: 'main' }, wearState: '整齐' }), true);
  const clothed = buildBellyCloseupState(input());
  assert.deepEqual([clothed.showBra, clothed.showShorts, clothed.strapless], [true, true, true]);
  const nude = buildBellyCloseupState(input({ outfit: { enabled: true, main: null } }));
  assert.deepEqual([nude.showBra, nude.showShorts, nude.strapless], [false, false, false]);
});

test('阶段：荷尔蒙阶段与产程的宫缩节奏', () => {
  assert.equal(getBellyHormoneStage('孕中期'), 'pregnant');
  assert.equal(getBellyHormoneStage('第二产程'), 'pregnant');
  assert.equal(getBellyHormoneStage('假孕期'), 'pseudo');
  assert.equal(getBellyHormoneStage('产后恢复'), 'postpartum');
  assert.equal(getBellyHormoneStage('卵泡期'), 'cycle');
  assert.equal(getBellyLaborPhase('孕晚期', null), 'none');
  assert.equal(getBellyLaborPhase('产兆前驱', null), 'prodromal');
  assert.equal(getBellyLaborPhase('第一产程', '活跃期'), 'active');
  assert.equal(getBellyLaborPhase('第一产程', null), 'latent');
  assert.equal(getBellyLaborPhase('第二产程', '胎体娩出'), 'delivery');
  assert.equal(getBellyLaborPhase('第二产程', '间歇期'), 'interval');
  assert.equal(getBellyLaborPhase('第三产程', null), 'placenta');
  const pushing = buildBellyCloseupState(input({ stage: '第二产程', laborPhase: '胎体下降', laborEffort: 'push', pushFatigue: 70 }));
  assert.deepEqual([pushing.laborPhase, pushing.laborEffort, pushing.pushFatigue], ['descent', 'push', 70]);
});

test('每一胎：份量、健康、能不能动，位置照子宫图里的高低', () => {
  const { fetuses, count } = buildBellyCloseupState(input());
  assert.equal(count, 2);
  assert.ok(Math.abs(fetuses[0].size - 270 / 280 * 1.2) < 1e-9);
  assert.ok(Math.abs(fetuses[1].size - 135 / 280 * 0.5) < 1e-9);
  assert.deepEqual([fetuses[0].health, fetuses[1].health], [80, 20]);
  assert.deepEqual([fetuses[0].canMove, fetuses[1].canMove], [true, false]);
  assert.ok(fetuses[0].zone.v < fetuses[1].zone.v, '在子宫里比较高的那一胎，在孕肚上也比较高');
  assert.ok(fetuses[0].zone.w < fetuses[1].zone.w);
  // 没有子宫图的位置时不给 zone，由动画依顺序分段
  assert.equal(buildBellyCloseupState(input({ womb: null })).fetuses[0].zone, undefined);
  assert.equal(buildBellyCloseupState(input({ fetuses: [] })).count, 1);
});

test('不能画的角色回传 null；画面事件对应到特写的动作', () => {
  assert.equal(buildBellyCloseupState(input({ drawable: false })), null);
  assert.equal(buildBellyCloseupState(null), null);
  assert.deepEqual(getBellyCueAction('falseContraction'), { trigger: 'falseContraction' });
  assert.deepEqual(getBellyCueAction('insert'), { trigger: 'thrust', options: { count: 3 } });
  assert.deepEqual(getBellyCueAction('ejaculate'), { trigger: 'thrust', options: { count: 1 } });
  // 顶不顶得到宫颈口：相称与剑大到明显不合为止顶得到，只进一半、进不去、鞘大都够不到
  assert.equal(getBellyThrustReach(null), true);
  assert.equal(getBellyThrustReach({ tier: 0, direction: 0 }), true);
  assert.equal(getBellyThrustReach({ tier: 2, direction: 1 }), true);
  assert.equal(getBellyThrustReach({ tier: 3, direction: 1 }), false);
  assert.equal(getBellyThrustReach({ tier: 1, direction: -1 }), false);
  assert.equal(getBellyCueAction('ovulation'), null);
});

test('孕前虚影：妊娠到产后恢复期间带孕前的身材，平常没有', () => {
  const baseline = { build: 50, bust: 60, hip: 55 };
  assert.deepEqual(buildBellyCloseupState(input({ baseline })).ghost, { cup: 60, build: 50, hip: 55 });
  assert.deepEqual(buildBellyCloseupState(input({ baseline, stage: '产后恢复' })).ghost, { cup: 60, build: 50, hip: 55 });
  assert.equal(buildBellyCloseupState(input({ baseline, stage: '卵泡期' })).ghost, undefined);
  assert.equal(buildBellyCloseupState(input()).ghost, undefined);
});

test('高潮与两胎互动的画面事件对应到特写的动作', () => {
  assert.deepEqual(getBellyCueAction('orgasm'), { trigger: 'orgasm' });
  assert.deepEqual(getBellyCueAction('siblingKick'), { trigger: 'sibling', options: { interaction: 'kick' }, pair: true });
  assert.equal(getBellyCueAction('siblingShove').options.interaction, 'shove');
  assert.equal(getBellyCueAction('siblingCuddle').options.interaction, 'cuddle');
  // 事件记了是哪两胎：换成特写里的顺位（动手的在前）；找不到、不会动或旧事件没记时回传 null
  const list = [{ embryoId: 7 }, { embryoId: 9 }, { embryoId: 4, canMove: false }];
  assert.deepEqual(resolveBellyCuePair({ fetuses: [9, 7] }, list), { actor: 1, target: 0 });
  assert.equal(resolveBellyCuePair({ fetuses: [9, 4] }, list), null);
  assert.equal(resolveBellyCuePair({ fetuses: [9, 5] }, list), null);
  assert.equal(resolveBellyCuePair({ type: 'siblingKick' }, list), null);
});

test('第 6 胎起像金字塔堆在前排 5 胎后面；孕中孕的内胎记下宿主、自己没有位置', () => {
  const ids = [1, 2, 3, 4, 5, 6, 7, 8];
  const fetuses = ids.map((embryoId) => ({ embryoId, ownAge: 200, weight: 1, bulkRatio: 1, healthRatio: 0.5, canMove: true }));
  // 第 8 个是第 1 胎体内的内胎
  fetuses[7] = { ...fetuses[7], nestedInEmbryoId: 1 };
  const spots = [1, 2, 3, 4, 5].map((embryoId, k) => ({ embryoId, x: 30 + k * 9, y: 25 + k * 11 }));
  const build = () => buildBellyCloseupState(input({ fetuses, womb: { womb: { cx: 48, top: 20, bottom: 80, rx: 20 }, fetuses: spots } })).fetuses;
  const list = build();
  // 从中间开始堆：第 6、7 胎落在前排第 2／3 栏、第 3／4 栏的缝隙后面（没有层次资料时高低取两栏平均），往背侧退一排
  const near = (x, y) => Math.abs(x - y) < 1e-9;
  for (const [back, left] of [[5, 1], [6, 2]]) {
    const [a, b] = [list[left].zone, list[left + 1].zone];
    assert.equal(list[back].behind, true);
    assert.ok(near(list[back].zone.v, (a.v + b.v) / 2), `${back} ${JSON.stringify(list[back].zone)}`);
    assert.ok(near(list[back].zone.w, (a.w + b.w) / 2 + 0.12));
  }
  assert.deepEqual(build()[5].zone, list[5].zone, '重绘不跳');
  assert.equal(list[7].host, 0);
  assert.equal(list[7].zone, undefined);
  assert.equal(list[0].behind, undefined);
  // 胎囊破了（已被宿主生出来）就是独立的胎
  fetuses[7] = { ...fetuses[7], nestedReleased: true };
  assert.equal(build()[7].host, undefined);
  assert.equal(build()[7].behind, true);
});

test('1.4.1：特写的胎量照生长型（份量 × 胎重 × 份量倍率），胎动开始与力道都看它', () => {
  const fetuses = [{ embryoId: 'a', ownAge: 140, growth: 0.2, weight: 1.5, bulkRatio: 0.5, healthRatio: 0.5, canMove: true }];
  const [fetus] = buildBellyCloseupState(input({ fetuses, womb: null })).fetuses;
  assert.ok(Math.abs(fetus.size - 0.15) < 1e-9, '份量 0.2 × 胎重 1.5 × 份量倍率 0.5');
  assert.equal(fetus.maturity, undefined, '不再另算孕龄成熟度');
  // 旧呼叫没给 growth：照孕龄直线
  const [legacy] = buildBellyCloseupState(input({ fetuses: [{ ...fetuses[0], growth: undefined, weight: 1, bulkRatio: 1 }], womb: null })).fetuses;
  assert.ok(Math.abs(legacy.size - 0.5) < 1e-9);
});

test('前壁供养器官换成孕肚上的垫子位置：后壁、卵黄、已脱落的不算', () => {
  const womb = { womb: { cx: 48, cy: 50, rx: 24, ry: 30, top: 20, bottom: 80 }, wallInset: 7, fetuses: [{ embryoId: 'a', x: 40, y: 35 }, { embryoId: 'b', x: 58, y: 70 }] };
  const organ = (position, over = {}) => ({ kind: 'placenta', state: 'active', position, ...over });
  const withOrgans = (organs) => buildBellyCloseupState(input({ womb: { ...womb, organs } }));
  assert.equal(withOrgans([]).cushions, undefined);
  assert.equal(withOrgans([organ({ side: 0, height: -3, face: 'posterior' })]).cushions, undefined);
  assert.equal(withOrgans([organ({ side: 0, height: -2, face: 'cavity' }, { kind: 'yolk' })]).cushions, undefined);
  assert.equal(withOrgans([organ({ side: 1, height: -2, face: 'anterior' }, { kind: 'amorphous', state: 'detached' })]).cushions, undefined);
  const { cushions } = withOrgans([organ({ side: -2, height: -3, face: 'anterior' }), organ({ side: 2, height: -1, face: 'anterior' }, { kind: 'amorphous' })]);
  assert.equal(cushions.length, 2);
  assert.ok(cushions[0].v < cushions[1].v, '宫顶的比低位的高');
  assert.ok(cushions[0].w < cushions[1].w, '左右换成前后，与胎儿同一套换算');
});

test('金字塔再往后一排落在三栏中间、更往背侧；有层次资料时高低照自己的层次', () => {
  const fetuses = Array.from({ length: 10 }, (_, i) => ({ embryoId: i + 1, ownAge: 230, weight: 1, bulkRatio: 1, healthRatio: 0.5, canMove: true, descentStage: i === 9 ? -1 : -3 }));
  const spots = [1, 2, 3, 4, 5].map((embryoId, k) => ({ embryoId, x: 30 + k * 9, y: 40 }));
  const womb = { womb: { cx: 48, cy: 50, rx: 24, ry: 30, top: 20, bottom: 80 }, wallInset: 7, fetuses: spots };
  const list = buildBellyCloseupState(input({ fetuses, womb })).fetuses;
  const fronts = list.slice(0, 5).map((fetus) => fetus.zone.w);
  // 第 10 胎（金字塔第 2 排，从正中开始）：盖住前排第 2～4 栏，往背侧退两排
  assert.ok(Math.abs(list[9].zone.w - ((fronts[1] + fronts[2] + fronts[3]) / 3 + 0.24)) < 1e-9);
  assert.ok(list[9].zone.w > list[5].zone.w, '后一排比前一排更靠背侧');
  assert.ok(list[9].zone.v > list[5].zone.v, '第 10 胎在低位、第 6 胎在宫顶：高低照自己的层次');
});
