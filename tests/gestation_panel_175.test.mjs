// 1.7.5 第五阶段：左上角清单「胎儿／营养器官」分页、主页只留本轮短提示；调试面板沿用。
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildOrganEntries, describePool, isMilkFed, isSupplyLabel, pickWombCardsTab, renderAfterbirthDebug, renderFetusGestationRows,
  renderFluidDebug, renderGestationPanel, renderOrganTab, renderWombCardsTabs,
} from '../scripts/gestation_panel.js';
import { resolveAfterbirthType } from '../scripts/uterus_gestation.js';
import { describeFetusSupply, getGestationPools } from '../scripts/tools.js';
import { describeOrganForTracker, getOrganOfFetus } from '../scripts/nourishment.js';
import { isFetusKnownToCharacter } from '../scripts/maternal_body.js';
import { computeUterusLayout } from '../scripts/uterus_layout.js';
import { P, fetus, ovo, setup } from './v175_gestation_samples.mjs';

const milk = { key: 'cavity', medium: 'uterineMilk', ratio: 0.45, volumeMl: 200, refilling: true };
const placenta = (spot = '前壁') => ({ kind: 'placenta', label: '胎盘', spot, sharing: '自己一份', visible: true, tags: [] });
const data = (fetuses, pools = [], extra = {}) => ({ showPregnantFields: true, fetuses, womb: { gestationView: { pools, cervicalSeal: 100, afterbirth: [] } }, ...extra });

/** 照 index.js 的组法从真实引擎建资料（可见胎、器官、供养、gestationView） */
function engineData(cs) {
  const profile = P(cs);
  const pregnant = profile.pregnant;
  const known = pregnant.fetuses.filter(isFetusKnownToCharacter);
  const fetuses = known.map((f) => ({
    ...f,
    organ: describeOrganForTracker(pregnant, f, (id) => known.findIndex((o) => o.embryoId === id) + 1),
    organId: getOrganOfFetus(pregnant, f)?.id ?? null,
    supplyLabel: describeFetusSupply(profile, f),
  }));
  return { showPregnantFields: true, fetuses, womb: computeUterusLayout(profile, { pressureCap: 50 }), thirdStage: profile.base.stage === '第三产程' };
}

test('宫腔液仅在封闭度低于 60 且有余量时显示外漏，外漏优先于补充（调试用描述）', () => {
  assert.equal(describePool(milk, 60).state, '偏少 · 孵后正在补充');
  assert.equal(describePool(milk, 59.9).state, '偏少 · 外漏中');
  assert.doesNotMatch(describePool({ ...milk, volumeMl: 0 }, 10).state, /外漏/);
  assert.equal(describePool({ ...milk, medium: 'egg', refilling: false }, 0).state, '卵内封存');
});

test('主页不再有独立孕液面板：没有本轮事件就什么都不显示', () => {
  const pools = [{ key: 'e1', embryoIds: [1], medium: 'amniotic', ratio: 0.3, volumeMl: 200, ruptured: true }];
  assert.equal(renderGestationPanel(data([{ embryoId: 1 }], pools)), '');
  assert.equal(renderGestationPanel({}), '');
  assert.equal(renderGestationPanel({ thirdStage: true, womb: { gestationView: { afterbirth: [{ type: 'placenta', severity: 0, progress: 0.4 }] } } }), '', '逐件进度在清单');
});

test('本轮短提示：按来源列出首湧、见红、外漏、增减，不写数值', () => {
  const round = { gush: { totalMl: 74 }, leak: { totalMl: 123, pools: [{ medium: 'amniotic' }, { medium: 'uterineMilk' }] }, bloodyRupture: true, bloodyShow: true };
  const html = renderGestationPanel({ fluidRound: round });
  assert.match(html, /本轮.*破水伴血丝.*羊水渗漏.*宫腔液渗出/s);
  assert.doesNotMatch(html, /见红|mL|123|74/);
  assert.match(renderGestationPanel({ fluidRound: { bloodyShow: true } }), /见红/);
  assert.match(renderGestationPanel({ fluidRound: { adjust: { totalMl: -30 } } }), /羊水减少/);
});

test('本轮短提示：实际受阻与本轮排出保留；排队中的三级不提前报受阻', () => {
  const blocked = { type: 'placenta', severity: 3, blocked: true };
  const queued = { type: 'eggMembrane', severity: 0, progress: 0.4 };
  assert.match(renderGestationPanel({ thirdStage: true, womb: { gestationView: { afterbirth: [blocked] } } }), /受阻.*胎盘无法自行排出，需手术取出。等待或用力都无效。/s);
  assert.equal(renderGestationPanel({ thirdStage: true, womb: { gestationView: { afterbirth: [queued, blocked] } } }), '');
  const recovery = renderGestationPanel({ thirdStage: false, expelledThisRound: [{ type: 'shellFragment' }] });
  assert.match(recovery, /排出.*卵壳碎片/s);
});

test('胎卡：按胚型写膜壳、五格定性液量、可见共囊胎序；不写 mL', () => {
  const fetuses = [{ embryoId: 7, embryoType: '胎生' }, { embryoId: 8, embryoType: '胎生' }, { embryoId: 9, embryoType: '卵胎生' }];
  const pools = [
    { key: 's1', embryoIds: [7, 8], medium: 'amniotic', ratio: 1, volumeMl: 1500, ruptured: false },
    { key: 'e9', embryoIds: [9], medium: 'egg', ratio: 1, volumeMl: 160 },
  ];
  const d = data(fetuses, pools);
  const first = renderFetusGestationRows(fetuses[0], d);
  assert.match(first, /膜壳.*羊膜完整.*羊水.*bs-bt-fluid-level.*正常.*共囊.*第2胎/s);
  assert.equal((first.match(/<b><\/b>/g) || []).length, 3, '正常三格');
  assert.match(renderFetusGestationRows(fetuses[2], d), /卵膜包裹，尚未孵出.*卵内封存/s);
  const broken = renderFetusGestationRows(fetuses[0], data(fetuses, [{ ...pools[0], ruptured: true, ratio: 0.3 }]));
  assert.match(broken, /羊膜已破.*严重过少/s);
  assert.doesNotMatch(first + broken, /mL|1500|%/);
});

test('胎卡：宫内孵出的胎只写已孵化与自己的供乳；宫腔存量五格只在器官页；供乳不与标签重复', () => {
  const fetuses = [{ embryoId: 1, embryoType: '卵胎生', supplyLabel: '子宫乳严重不足', organ: { kind: 'yolk', label: '子宫乳', visible: true, tags: [] }, organId: 1 },
    { embryoId: 2, embryoType: '卵胎生', supplyLabel: '', organ: { kind: 'yolk', label: '子宫乳', visible: true, tags: [] }, organId: 2 }];
  const d = data(fetuses, [{ ...milk, embryoIds: [1, 2], refilling: false, ratio: 0.5 }]);
  const card = renderFetusGestationRows(fetuses[0], d);
  assert.match(card, /已在宫内破壳孵出.*供乳.*子宫乳严重不足/s);
  assert.doesNotMatch(card, /bs-bt-fluid-level|偏少|宫腔液/);
  assert.equal((card.match(/子宫乳严重不足/g) || []).length, 1);
  assert.equal(isMilkFed(fetuses[0], d), true, 'index.js 据此不再加供乳标签');
  assert.match(renderFetusGestationRows(fetuses[1], d), /供乳.*充足/s);
  const organs = buildOrganEntries(d);
  assert.equal(organs.length, 1, '子宫乳合成一个宫腔乳液');
  const tab = renderOrganTab(d);
  assert.match(tab, /宫腔乳液.*供给.*第1、2胎.*存量.*bs-bt-fluid-level.*偏少.*供乳.*第1胎 子宫乳严重不足；第2胎 充足/s);
});

test('营养器官：按实体去重，列种类、位置、可见胎序、状态与供养；蛋况列状态不标供养', () => {
  const shared = { ...placenta('后壁偏左'), tags: ['轻度老化'] };
  const yolk = { kind: 'yolk', label: '卵黄', spot: '', visible: true, tags: [] };
  const fetuses = [
    { embryoId: 1, organ: shared, organId: 'p1', supplyLabel: '供养略差' },
    { embryoId: 2, organ: shared, organId: 'p1', supplyLabel: '' },
    { embryoId: 3, organ: yolk, organId: 'y1', supplyLabel: '软壳' },
    { embryoId: 4, organ: { ...placenta(), visible: false }, organId: 'p2' },
  ];
  const entries = buildOrganEntries(data(fetuses));
  assert.deepEqual(entries.map((e) => [e.label, e.fetuses]), [['胎盘', [1, 2]], ['卵黄', [3]]], '共用的胎盘只一条；还看不到的器官不列');
  const html = renderOrganTab(data(fetuses));
  assert.match(html, /胎盘.*后壁偏左.*第1、2胎.*状态.*轻度老化.*供养.*第1胎 供养略差/s);
  assert.match(html, /卵黄.*第3胎.*状态.*第3胎 软壳.*供养.*正常/s);
  assert.doesNotMatch(html, /供养[^<]*<\/span><span[^>]*>[^<]*软壳/);
  assert.equal(isSupplyLabel('软壳'), false);
  assert.equal(isSupplyLabel('子宫乳不够吃'), true);
});

test('第三产程：器官页显示逐件排出进度，只有队首实际受阻才亮；本轮排出保留；自动切到器官页', () => {
  const blocked = { type: 'placenta', severity: 3, blocked: true, progress: 0 };
  const first = { type: 'eggMembrane', progress: 0.42, severity: 0 };
  const third = (afterbirth, expelled) => ({ thirdStage: true, fetuses: [], womb: { gestationView: { pools: [], afterbirth, ...(expelled ? { afterbirthExpelled: expelled } : {}) } } });
  const queue = renderOrganTab(third([first, blocked]));
  assert.match(queue, /待排 2 件.*残留卵膜.*42%.*胎盘.*三级滞留.*等待排出/s);
  assert.doesNotMatch(queue, /受阻/);
  assert.match(renderOrganTab(third([blocked], [first])), /受阻.*胎盘无法自行排出，需手术取出。等待或用力都无效。.*本轮已排出.*残留卵膜/s);
  assert.match(renderOrganTab(third([], [first])), /产后观察.*本轮已排出.*残留卵膜/s);
  assert.equal(renderOrganTab(third([])), '');
  assert.equal(pickWombCardsTab(third([first])), 'organs');
  assert.equal(pickWombCardsTab(third([first]), 'fetuses'), 'fetuses', '手动切回照使用者');
  assert.equal(pickWombCardsTab(data([{ embryoId: 1 }])), 'fetuses');
  assert.equal(pickWombCardsTab(third([])), 'fetuses', '没有器官可看时不切');
  const tabs = renderWombCardsTabs('organs', { fetuses: 0, organs: 1 });
  assert.match(tabs, /role="tablist".*胎儿.*aria-selected="false".*营养器官（1）/s);
});

test('真实引擎：隐藏的异期胎不出现在胎卡、器官页与分页计数', () => {
  const cs = setup([fetus(1, { fluidVolume: 600 }), fetus(2, { fluidVolume: 600, conceivedAtDays: 30 })], { days: 70, stage: '孕早期' });
  const d = engineData(cs);
  assert.equal(d.fetuses.length, 1);
  const rows = renderFetusGestationRows(d.fetuses[0], d);
  const tab = renderOrganTab(d);
  assert.doesNotMatch(rows + tab, /第2胎|共囊|共用/);
  assert.equal(getGestationPools(P(cs)).length, 2, '引擎里确实有第二个池');
  assert.ok(buildOrganEntries(d).every((entry) => entry.fetuses.every((n) => n === 1)));
});

test('真实引擎：混合卵胎生宫内孵出与胎生同宫，器官页宫腔乳液与胎盘分开', () => {
  const cs = setup([ovo(1), fetus(2)], { days: 240 });
  for (const organ of P(cs).pregnant.nutrients) if (organ.kind === 'yolk') Object.assign(organ, { state: 'depleted', reserve: 0 });
  P(cs).pregnant.fetuses[0].amnionDurability = 0;
  P(cs).pregnant.uterineMilk = { ratios: { 1: 0.4 } };
  const d = engineData(cs);
  const labels = buildOrganEntries(d).map((entry) => entry.label).sort();
  assert.deepEqual(labels, ['宫腔乳液', '胎盘']);
  const egg = renderFetusGestationRows(d.fetuses[0], d);
  assert.match(egg, /已在宫内破壳孵出.*供乳.*子宫乳严重不足/s);
  assert.match(renderFetusGestationRows(d.fetuses[1], d), /羊膜完整/);
});

test('无可见池时调试不显示；排出后从事件或本轮清单取组织类型', () => {
  for (const view of [null, {}, { pools: [], afterbirth: [{ type: 'eggMembrane' }] }]) assert.equal(renderFluidDebug(view, String), '');
  const left = [{ id: 'd2', type: 'placenta' }];
  const done = [{ id: 'd1', type: 'shellFragment' }];
  assert.equal(resolveAfterbirthType(null, 'd1', left, done), 'shellFragment');
  assert.equal(resolveAfterbirthType('symbioticCore', 'd1', left, done), 'symbioticCore');
});

test('第三产程调试不提供三级碎壳和薄膜', () => {
  assert.equal(renderAfterbirthDebug({}), '');
  const html = renderAfterbirthDebug({ thirdStage: true });
  assert.doesNotMatch(html, /(?:shellFragment|eggMembrane):3/);
  assert.match(html, /symbioticCore:3/);
});
