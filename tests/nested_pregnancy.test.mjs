// 孕中孕：异期受精的那一颗落进另一颗胎儿体内，成为胎中胎。
// 走同一条高潮排卵的异期路径，额外三个条件同时成立才会触发。
import assert from 'node:assert/strict';
import { clearSpermAndEggs, forceEggsToConceive } from './conception_helpers.mjs';
import test, { afterEach } from 'node:test';

import * as state from '../scripts/state.js';
import { applyToolCall, isFetusKnownToCharacter } from '../scripts/tools.js';
import { buildLineageView } from '../scripts/lineage_view.js';
import { deriveFetusTags } from '../scripts/fetus_tags.js';

const REAL_RANDOM = Math.random;
afterEach(() => { Math.random = REAL_RANDOM; });

const fetus = (over = {}) => ({
  embryoId: 1, fathers: '甲', race: '人类', gender: '女', embryoType: '胎生',
  weight: 1, tendencyAngle: 0, affinity: 0, ...over,
});

/**
 * @param opts.effectiveDays 共用时钟；孕中孕视窗是 56-84
 * @param opts.sperm 子宫内精液总量；孕中孕要 > 100
 * @param opts.hosts 已在体内的胎儿
 */
function one({ effectiveDays = 60, sperm = 150, hosts = [fetus({ weight: 1.6 })] } = {}) {
  const chatState = state.createEmptyChatState();
  chatState.characters['A'] = {
    name: 'A', initialized: true,
    profile: {
      base: {
        stage: '孕早期', days: 0, isHere: true, age: 24, race: '人类',
        vitality: 100, libido: 20, uterinePressure: 10, psyStress: 30,
        vitalityLevel: 4, psyStressLevel: 4,
        eggs: 1, sperms: sperm > 0 ? [{ male: '乙', race: '人类', value: sperm }] : [],
        fertilizationDays: 0, latestSexDays: -1,
      },
      bio: {
        birthDifficulty: 1, breedTolerance: 1,
        impregnationDifficulty: 0.2, identicalProbability: 0,
      },
      pregnant: {
        pregnantDays: effectiveDays, effectivePregnantDays: effectiveDays,
        fetusesCount: hosts.length, fetalEnergyDrain: 0.2,
        fetuses: hosts,
      },
      experience: {}, immune: { metabolism: true }, metabolism: {},
      skills: [], talents: [], children: [], notify: {},
    },
  };
  return chatState;
}
const P = (chatState) => chatState.characters['A'].profile;
const step = (chatState) => applyToolCall(chatState, { name: 'bsPassedTime', arguments: { day: 1 } });
const nestedOf = (chatState) => P(chatState).pregnant.fetuses.find((f) => f.nestedInEmbryoId);
const lateOf = (chatState) => P(chatState).pregnant.fetuses.find((f) => f.conceivedAtDays !== undefined);

/** 让这一拍必定受精，之后交还真实随机 */
function conceiveOnce(chatState) {
  forceEggsToConceive(chatState, 'A');
  step(chatState);
  clearSpermAndEggs(chatState, 'A');
}

test('三个条件同时成立才会变成孕中孕', () => {
  const chatState = one();
  conceiveOnce(chatState);
  const nested = nestedOf(chatState);
  assert.ok(nested, '应触发孕中孕');
  assert.equal(nested.nestedInEmbryoId, 1, '指向宿主胎儿的 embryoId');
  assert.equal(nested.pendingImplantation, true);
  assert.deepEqual(
    deriveFetusTags(nested, { carrierName: 'A' }).sort(),
    ['nested', 'superfetation'].sort(),
    '它同时也是异期胎，两个标签都要带',
  );
});

test('视窗未到 8 周时只是普通异期胎', () => {
  const chatState = one({ effectiveDays: 40 });
  conceiveOnce(chatState);
  assert.equal(nestedOf(chatState), undefined, '不该套进胎儿里');
  assert.ok(lateOf(chatState), '但异期受精本身仍成立');
});

test('宿主胎重不足 1.25 时只是普通异期胎', () => {
  const chatState = one({ hosts: [fetus({ weight: 1.24 })] });
  conceiveOnce(chatState);
  assert.equal(nestedOf(chatState), undefined);
  assert.ok(lateOf(chatState));
});

test('精液不超过 100 时只是普通异期胎', () => {
  const chatState = one({ sperm: 100 });
  conceiveOnce(chatState);
  assert.equal(nestedOf(chatState), undefined);
  assert.ok(lateOf(chatState));
});

test('1.7.1 起胎重 1.25 就能当宿主', () => {
  const chatState = one({ hosts: [fetus({ weight: 1.25 })] });
  conceiveOnce(chatState);
  assert.ok(nestedOf(chatState));
});

test('宿主取最重的一胎', () => {
  const chatState = one({
    hosts: [
      fetus({ embryoId: 1, weight: 1.6, gender: '男' }),
      fetus({ embryoId: 2, weight: 2.0, gender: '男' }),
      fetus({ embryoId: 3, weight: 1.5, gender: '男' }),
    ],
  });
  conceiveOnce(chatState);
  assert.equal(nestedOf(chatState).nestedInEmbryoId, 2, '2 号最重');
});

test('同重时优先挑女胎', () => {
  const chatState = one({
    hosts: [
      fetus({ embryoId: 1, weight: 1.8, gender: '男' }),
      fetus({ embryoId: 2, weight: 1.8, gender: '女' }),
    ],
  });
  conceiveOnce(chatState);
  assert.equal(nestedOf(chatState).nestedInEmbryoId, 2, '同重该挑女胎');
});

test('待著床的胚胎不能当宿主', () => {
  const chatState = one({
    hosts: [
      fetus({ embryoId: 1, weight: 1.6 }),
      fetus({ embryoId: 2, weight: 2.5, pendingImplantation: true, conceivedAtDays: 50 }),
    ],
  });
  conceiveOnce(chatState);
  assert.equal(nestedOf(chatState).nestedInEmbryoId, 1, '更重的那颗还没著床，不该被选中');
});

test('1.5.2 五种胚型都能当宿主：卵生、卵胎生也挑最重的', () => {
  for (const embryoType of ['卵生', '卵胎生']) {
    const chatState = one({ hosts: [fetus({ embryoId: 1, weight: 2.5, embryoType }), fetus({ embryoId: 2, weight: 1.6, embryoType: '不定型' })] });
    conceiveOnce(chatState);
    assert.equal(nestedOf(chatState).nestedInEmbryoId, 1, `${embryoType} 不再被跳过`);
  }
});

test('宿主不看性别：只有男胎也能怀孕中孕', () => {
  const chatState = one({ hosts: [fetus({ embryoId: 1, weight: 1.8, gender: '男', embryoType: '胎转卵生' })] });
  conceiveOnce(chatState);
  assert.equal(nestedOf(chatState).nestedInEmbryoId, 1);
});

test('胎转卵生宿主里的内胎破不了膜：破膜被拒，耐久归零也不会被解绑', () => {
  const chatState = one({
    effectiveDays: 270, sperm: 0,
    hosts: [
      fetus({ embryoId: 1, weight: 1.8, embryoType: '胎转卵生' }),
      fetus({ embryoId: 2, fathers: '乙', conceivedAtDays: 60, nestedInEmbryoId: 1, revealed: true, tags: ['superfetation', 'nested'] }),
    ],
  });
  P(chatState).base.stage = '产兆前驱';
  P(chatState).base.uterinePressure = 150;
  const refused = applyToolCall(chatState, { name: 'bsAssistFetalPosition', arguments: { female: 'A', action: 'rupture', fetusIndex: 1 } });
  assert.equal(refused.applied, false);
  assert.match(refused.message, /sealed inside a 胎转卵生 host/);

  // 就算旧资料的耐久已经归零，也不会被解绑
  nestedOf(chatState).amnionDurability = 0;
  applyToolCall(chatState, { name: 'bsPassedTime', arguments: { hour: 1 } });
  assert.equal(nestedOf(chatState).nestedReleased, undefined);
});

test('1.5.2 卵生、卵胎生宿主里的内胎被封住：破膜被拒、耐久归零也不解绑；调试注入可以', () => {
  for (const embryoType of ['卵生', '卵胎生']) {
    const chatState = one({
      effectiveDays: 270, sperm: 0,
      hosts: [
        fetus({ embryoId: 1, weight: 1.8, embryoType }),
        fetus({ embryoId: 2, fathers: '乙', conceivedAtDays: 60, nestedInEmbryoId: 1, revealed: true, tags: ['superfetation', 'nested'] }),
      ],
    });
    P(chatState).base.stage = '产兆前驱';
    P(chatState).base.uterinePressure = 150;
    const refused = applyToolCall(chatState, { name: 'bsAssistFetalPosition', arguments: { female: 'A', action: 'rupture', fetusIndex: 1 } });
    assert.equal(refused.applied, false);
    assert.match(refused.message, new RegExp(`sealed inside a ${embryoType} host`));
    nestedOf(chatState).amnionDurability = 0;
    applyToolCall(chatState, { name: 'bsPassedTime', arguments: { hour: 1 } });
    assert.equal(nestedOf(chatState).nestedReleased, undefined);
  }
  const injected = one({ effectiveDays: 60, hosts: [fetus({ embryoId: 1, weight: 1.8, embryoType: '卵生' })] });
  const result = applyToolCall(injected, {
    name: 'bsDebugInjectPregnancy',
    arguments: { female: 'A', mode: 'nested', hostFetusIndex: 0, father: '乙', race: '人类', fetusCount: 1 },
  });
  assert.equal(result.applied, true, result.message);
});

test('孕中孕藏到孕晚期才揭晓，比一般异期胎晚一整个孕中期', () => {
  const chatState = one({
    effectiveDays: 80, sperm: 0,
    hosts: [
      fetus({ embryoId: 1, weight: 1.6 }),
      fetus({ embryoId: 2, fathers: '乙', conceivedAtDays: 60, nestedInEmbryoId: 1, tags: ['superfetation', 'nested'] }),
    ],
  });
  // 进入孕中期：一般异期胎在这里就会揭晓，孕中孕不会
  while (P(chatState).base.stage === '孕早期') step(chatState);
  assert.equal(P(chatState).base.stage, '孕中期');
  assert.equal(nestedOf(chatState).revealed, undefined, '孕中期还不该揭晓');
  assert.equal(P(chatState).pregnant.fetuses.filter(isFetusKnownToCharacter).length, 1);

  while (P(chatState).base.stage === '孕中期') step(chatState);
  assert.equal(P(chatState).base.stage, '孕晚期');
  assert.equal(nestedOf(chatState).revealed, true, '到孕晚期才揭晓');
  assert.equal(P(chatState).pregnant.fetuses.filter(isFetusKnownToCharacter).length, 2);
});

test('宿主被减胎时，套在里面的一起消失', () => {
  const chatState = one({
    effectiveDays: 100, sperm: 0,
    hosts: [
      fetus({ embryoId: 1, weight: 1.6 }),
      fetus({ embryoId: 2, fathers: '乙', conceivedAtDays: 60, nestedInEmbryoId: 1, revealed: true, tags: ['nested'] }),
      fetus({ embryoId: 3, fathers: '丙' }),
    ],
  });
  P(chatState).base.stage = '孕中期';
  const result = applyToolCall(chatState, { name: 'bsAbortion', arguments: { female: 'A', fetusIndex: 0 } });
  assert.equal(result.applied, true, result.message);
  const left = P(chatState).pregnant.fetuses.map((f) => f.embryoId);
  assert.deepEqual(left, [3], '宿主与被套的都该消失，无关的那胎留着');
});

test('出生后母亲解析成宿主孩子的稳定 id，血缘图上母亲是同胎手足', () => {
  let built = null;
  for (let run = 0; run < 20 && !built; run += 1) {
    const chatState = one();
    conceiveOnce(chatState);
    if (!nestedOf(chatState)) continue;
    for (let i = 0; i < 500 && P(chatState).base.stage !== '产后恢复'; i += 1) step(chatState);
    if (P(chatState).children.length === 2) built = chatState;
  }
  assert.ok(built, '二十轮内应有一次顺利生下两个孩子');

  const children = P(built).children;
  const nestedChild = children.find((c) => c.nestedInEmbryoId);
  const hostChild = children.find((c) => c !== nestedChild);
  assert.ok(nestedChild, '应有一个孩子带孕中孕来历');
  assert.equal(nestedChild.nestedInChildId, hostChild.id, '母亲要解析成宿主孩子的稳定 id');
  assert.equal(hostChild.birthEmbryoId, nestedChild.nestedInEmbryoId);

  applyToolCall(built, {
    name: 'bsRecordExperience',
    arguments: { female: 'A', action: 'child', time: '今日', childIndex: children.indexOf(hostChild), name: '宿主女' },
  });
  const view = buildLineageView(built, 'A');
  const nestedNode = view.nodes.find((node) => node.childId === nestedChild.id);
  assert.deepEqual(
    nestedNode.geneticParents.map((p) => `${p.relation} ${p.name}`).sort(),
    ['母 宿主女', '父 乙'].sort(),
    '母亲是同胎的宿主孩子，不是承载者',
  );
  assert.deepEqual(nestedNode.carriers.map((c) => c.name), ['A'], '承载者另外列');
});

// ── 注册时也能设置特殊胎儿 ──────────────────────────────────────
import { applyRegistryResult } from '../scripts/registry.js';

const F = (over = {}) => ({ fathers: '甲', race: '人类', gender: '女', embryoType: '胎生', ...over });
function register(fetuses, pregnantDays = 200) {
  const chatState = state.createEmptyChatState();
  applyRegistryResult(chatState, {
    name: 'A',
    profile: {
      base: { race: '人类', age: 24 },
      pregnant: { pregnantDays, fetusesCount: fetuses.length, fetuses },
    },
  });
  return chatState.characters['A'].profile.pregnant.fetuses;
}

test('注册：同卵只标 tags 也会被自动归组', () => {
  const [a, b] = register([F({ tags: ['identical'] }), F({ tags: ['identical'] })]);
  assert.deepEqual(a.tags, ['identical']);
  assert.equal(a.identicalGroup, b.identicalGroup);
  assert.ok(a.identicalGroup > 0);
});

test('注册：两组同卵用 identicalGroup 区分，组号换成组内第一胎的编号', () => {
  const fetuses = register([
    ...Array.from({ length: 4 }, () => F({ gender: '男', tags: ['identical'], identicalGroup: 1 })),
    ...Array.from({ length: 3 }, () => F({ gender: '女', tags: ['identical'], identicalGroup: 2 })),
  ]);
  assert.equal(fetuses.length, 7);
  const groups = fetuses.map((fetus) => fetus.identicalGroup);
  assert.deepEqual(groups, [...Array(4).fill(fetuses[0].embryoId), ...Array(3).fill(fetuses[4].embryoId)]);
  assert.notEqual(fetuses[0].embryoId, fetuses[4].embryoId);
});

test('注册：没给组别时按性别等遗传栏位自动分成两组', () => {
  const fetuses = register([
    ...Array.from({ length: 4 }, () => F({ gender: '男', tags: ['identical'] })),
    ...Array.from({ length: 3 }, () => F({ gender: '女', tags: ['identical'] })),
  ]);
  const sizes = Object.values(Object.groupBy(fetuses, (fetus) => fetus.identicalGroup)).map((group) => group.length).sort();
  assert.deepEqual(sizes, [3, 4]);
});

test('注册：一组超过 4 胎会自动拆组，组内性别与父方以第一胎为准', () => {
  const fetuses = register([
    F({ gender: '男', tags: ['identical'], identicalGroup: 9 }),
    F({ gender: '女', fathers: '乙', tags: ['identical'], identicalGroup: 9 }),
    ...Array.from({ length: 5 }, () => F({ gender: '男', tags: ['identical'], identicalGroup: 9 })),
  ]);
  const groups = Object.values(Object.groupBy(fetuses, (fetus) => fetus.identicalGroup));
  assert.ok(groups.every((group) => group.length >= 2 && group.length <= 4), groups.map((g) => g.length).join('+'));
  assert.equal(groups.reduce((sum, group) => sum + group.length, 0), 7);
  for (const group of groups) {
    assert.equal(new Set(group.map((fetus) => fetus.gender)).size, 1);
    assert.equal(new Set(group.map((fetus) => fetus.fathers)).size, 1);
  }
});

test('注册：落单的同卵会被撤销，不留自相矛盾的标签', () => {
  const [only] = register([F({ tags: ['identical'] })]);
  assert.equal(only.tags, undefined);
  assert.equal(only.identicalGroup, undefined);
});

test('注册：异期复孕带上受精点，并按孕龄自动判定揭晓', () => {
  const [, late] = register([F(), F({ fathers: '乙', tags: ['superfetation'], conceivedAtDays: 60 })]);
  assert.deepEqual(late.tags, ['superfetation']);
  assert.equal(late.conceivedAtDays, 60);
  assert.equal(late.revealed, true, '孕 200 天早过孕中期，该是已揭晓');

  const [, early] = register([F(), F({ fathers: '乙', tags: ['superfetation'], conceivedAtDays: 30 })], 60);
  assert.equal(early.revealed, undefined, '还没进孕中期就该藏着');
});

test('注册：受精点超出孕龄会被夹进范围', () => {
  const [, late] = register([F(), F({ fathers: '乙', tags: ['superfetation'], conceivedAtDays: 9999 })], 100);
  assert.ok(late.conceivedAtDays < 100, `应被夹住，实际 ${late.conceivedAtDays}`);
});

test('注册：孕中孕用阵列下标指宿主，会换成内部编号', () => {
  const [host, inner] = register([
    F({ weight: 1.6 }),
    F({ fathers: '乙', tags: ['nested'], conceivedAtDays: 60, nestedInIndex: 0 }),
  ]);
  assert.equal(inner.nestedInEmbryoId, host.embryoId);
  assert.deepEqual(inner.tags.sort(), ['nested', 'superfetation'].sort(), '孕中孕同时也是异期胎');
  assert.equal(inner.nestedInIndex, undefined, '下标是输入用的，不该留在状态里');
});

test('1.5.2 注册：宿主是卵生或卵胎生时照样成立孕中孕', () => {
  for (const embryoType of ['卵生', '卵胎生']) {
    const [host, inner] = register([
      F({ weight: 1.6, embryoType }),
      F({ fathers: '乙', tags: ['nested'], conceivedAtDays: 60, nestedInIndex: 0 }),
    ]);
    assert.equal(inner.nestedInEmbryoId, host.embryoId, `${embryoType} 宿主也成立`);
  }
});

test('注册：揭晓门槛跟孕期曆一致，一般异期胎 14 周、孕中孕 28 周', () => {
  const late = (pregnantDays) => register([F(), F({ fathers: '乙', tags: ['superfetation'], conceivedAtDays: 30 })], pregnantDays)[1];
  assert.equal(late(97).revealed, undefined, '13 周 6 天还藏着');
  assert.equal(late(98).revealed, true);
  const nested = (pregnantDays) => register([
    F({ weight: 1.6 }),
    F({ fathers: '乙', tags: ['nested'], conceivedAtDays: 60, nestedInIndex: 0 }),
  ], pregnantDays)[1];
  assert.equal(nested(195).revealed, undefined);
  assert.equal(nested(196).revealed, true);
});

test('注册：孕中孕指向自己时撤销标签，不留指向虚空的关系', () => {
  const [, inner] = register([
    F(),
    F({ fathers: '乙', tags: ['nested'], conceivedAtDays: 60, nestedInIndex: 1 }),
  ]);
  assert.ok(!inner.tags.includes('nested'));
  assert.equal(inner.nestedInEmbryoId, undefined);
});

test('注册：开场就在角色子宫里（胎内回归）', () => {
  const [inner] = register([F({ fathers: '用户', tags: ['rebirth'] })]);
  assert.deepEqual(inner.tags, ['rebirth']);
  assert.equal(inner.fathers, '用户');
  assert.deepEqual(deriveFetusTags(inner, { carrierName: 'A' }), ['rebirth']);
});

test('注册：目录外的标签一律丢弃', () => {
  const [only] = register([F({ tags: ['identical', '我自己发明的标签'] })]);
  assert.equal(only.tags, undefined, '落单同卵被撤销，自创标签也不该留下');
});
