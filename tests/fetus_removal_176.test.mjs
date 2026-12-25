// 1.7.6 批次胎序与孕中孕：植入宿主照批次开始的胎儿认、无效序号拒绝、不改写回包；移除宿主只带走还包在里面的内胎。
import assert from 'node:assert/strict';
import test from 'node:test';

import * as state from '../scripts/state.js';
import { setDrugCatalogProvider } from '../scripts/repro_effects.js';
import { applyToolCall, applyToolCallsResult } from '../scripts/tools.js';

const mother = (id, over = {}) => ({ embryoId: id, fathers: '丙', race: '人类', gender: '女', weight: 1, health: 50, embryoType: '胎生', conceivedAtDays: 0, amnionDurability: 100, ...over });
const inner = (id, host, released) => mother(id, { nestedInEmbryoId: host, nestedReleased: released, conceivedAtDays: 40, revealed: true, amnionDurability: released ? 0 : 100, tags: ['nested'] });

function scene(fetuses, { stage = '孕早期', days = 40 } = {}) {
  const ctx = { chatId: 'removal', chat: [], extensionSettings: {}, saveSettings() {}, saveSettingsDebounced() {} };
  const chat = state.getChatState(ctx, state.getSettings(ctx));
  const actor = chat.characters.甲 = state.createDefaultFemaleState('甲');
  actor.initialized = true;
  Object.assign(actor.profile.base, { stage, isHere: true, race: '人类', age: 25 });
  Object.assign(actor.profile.pregnant, { pregnancyKey: 'p', pregnantDays: days, effectivePregnantDays: days, fetusesCount: fetuses.length, nextEmbryoId: 50, fetuses });
  const batch = (...calls) => applyToolCallsResult(ctx, { tool_calls: calls }).logs;
  const profile = () => chat.characters.甲.profile;
  return { chat, batch, profile, list: () => profile().pregnant.fetuses, ids: () => profile().pregnant.fetuses.map((fetus) => fetus.embryoId) };
}
const call = (name, args) => ({ name, arguments: { female: '甲', ...args } });
const remove = (fetusIndex) => call('bsAbortion', { purpose: 'termination', fetusIndex });
const implant = (over) => call('bsImplantEmbryo', { provider: '乙', fathers: '丙', race: '人类', ...over });
const MID = { stage: '孕中期', days: 140 };

test('同一批先减胎再植入：hostFetusIndex 仍指模型看到的那一胎；那一胎没了就拒绝，不降级成一般代孕', () => {
  for (const [index, host] of [[0, null], [1, 12], [2, 13]]) {
    const { batch, list } = scene([mother(11), mother(12), mother(13)]);
    const logs = batch(remove(0), implant({ hostFetusIndex: index }));
    assert.deepEqual(logs.map((log) => log.applied), [true, host !== null], logs[1].message);
    const added = list().filter((fetus) => fetus.pendingImplantation);
    assert.deepEqual(added.map((fetus) => fetus.nestedInEmbryoId), host === null ? [] : [host]);
  }
});

test('hostFetusIndex 省略才是一般代孕；整数 0 是第一胎；其余都拒绝、状态不变', () => {
  for (const bad of ['', ' ', '0', 'a', -1, 0.5, 9, true, [], {}, Number.NaN]) {
    const { chat, ids } = scene([mother(11)]);
    const result = applyToolCall(chat, implant({ hostFetusIndex: bad }));
    assert.equal(result.applied, false, String(bad));
    assert.match(result.message, /invalid hostFetusIndex/);
    assert.deepEqual(ids(), [11]);
  }
  for (const [args, host] of [[{}, null], [{ hostFetusIndex: null }, null], [{ hostFetusIndex: 0 }, 11]]) {
    const { batch, list } = scene([mother(11)]);
    assert.equal(batch(implant(args))[0].applied, true);
    assert.equal(list().at(-1).nestedInEmbryoId ?? null, host);
  }
});

test('批次不改写回包：巢状的认知序号也不动，同一份回包重放结果相同', () => {
  const calls = [remove(0), call('bsPhysiology', { action: 'fetus', time: '今日', gender: '男', fetusIndex: 2, content: '术式' }),
    implant({ hostFetusIndex: 1 }),
    call('bsRecordExperience', { action: 'cognition', method: 'informed', time: '今日', content: '第三胎是男孩', belief: { fetuses: [{ fetusIndex: 2, gender: '男' }] } })];
  const original = structuredClone(calls);
  const results = [1, 2].map(() => {
    const { batch, list } = scene([mother(11), mother(12), mother(13)]);
    const logs = batch(...calls);
    assert.deepEqual(logs.slice(0, 3).map((log) => log.applied), [true, true, true], logs.map((log) => log.message).join('\n'));
    return list().slice(0, 2).map((fetus) => [fetus.embryoId, fetus.gender]);
  });
  assert.deepEqual(calls, original);
  assert.deepEqual(results, [[[12, '女'], [13, '男']], [[12, '女'], [13, '男']]]);
});

/** 三条会移除宿主的路径：指定减胎、健康见底、堕胎药。各自用 make 建场景，回传跑完的场景 */
const ROUTES = {
  指定减胎: (make) => { const it = make(); it.batch(remove(0)); return it; },
  健康见底: (make) => {
    const it = make();
    Object.assign(it.list()[0], { healthCollapsed: true, health: 0 });
    it.batch(call('bsPassedTime', { hour: 1 }));
    return it;
  },
  // 每胎各自掷骰：逐一试第几次掷中，找到只有宿主被药流掉的那一次
  堕胎药: (make) => {
    const saved = Math.random;
    setDrugCatalogProvider(() => [{ name: '落胎丸', effects: [{ effect: 'abortifacient', strength: 'strong' }] }]);
    try {
      for (let hit = 0; hit < 20; hit += 1) {
        const it = make();
        let rolls = 0;
        Math.random = () => (rolls++ === hit ? 0 : 0.999999);
        it.batch(call('bsReproductiveIntervention', { drug: '落胎丸' }));
        if (!it.ids().includes(11) && it.ids().includes(13)) return it;
      }
      throw new Error('没有一次只流掉宿主');
    } finally { Math.random = saved; setDrugCatalogProvider(null); }
  },
};

test('移除宿主：已脱离的内胎留下、血缘不动；还包在里面的（含更里层）一起消失', () => {
  for (const [route, run] of Object.entries(ROUTES)) {
    const free = run(() => scene([mother(11), inner(12, 11, true), mother(13)], MID));
    assert.deepEqual(free.ids(), [12, 13], route);
    assert.equal(free.list()[0].nestedInEmbryoId, 11, route);
    assert.equal(free.profile().pregnant.fetusesCount, 2, route);
    const wrapped = run(() => scene([mother(11), inner(12, 11, false), inner(14, 12, false), mother(13)], MID));
    assert.deepEqual(wrapped.ids(), [13], route);
  }
});

test('宿主健康见底、只剩包在里面的内胎：算整个流产，不留下没有胎儿的妊娠', () => {
  const { batch, list, ids, profile } = scene([mother(11, { healthCollapsed: true, health: 0 }), inner(12, 11, false)], MID);
  batch(call('bsPassedTime', { hour: 1 }));
  assert.deepEqual(ids(), [], JSON.stringify(list()));
  assert.equal(profile().base.stage, '产后恢复');
  assert.equal(profile().experience.miscarriageExperience, 1);
});
