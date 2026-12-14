import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildMainFlowStatePrompt, buildTrackerSystemPrompt, buildEmbryoTypeLorePrompt, getEmbryoTypeReferenceText, projectNarrativeState,
} from '../scripts/prompts/rules.js';

const types = ['胎生','卵生','卵胎生','胎转卵生','不定型'];
function makeState(count) {
  const fetuses = Array.from({length: count}, (_, i) => ({
    embryoType: types[i % 5], fathers: '甲', health: '健壮', gender: i % 2 ? '男' : '女',
    positionText: '位置' + i, bloodline: {人类: 1}, weight: '适中', memories: ['私有记忆'],
    ...(i === 2 ? { companionEggCount: 3, tags: ['特殊'] } : {}),
    ...(i === 3 ? { shellFate: 'live', presenting: true } : {}),
  }));
  return { 阿羽: {profile: {base: {stage:'孕中期',race:'人类'}, pregnant: {fetuses}}} };
}

test('五胚型说明与百科只讲现行机制，不预告特殊经期或强行转卵', () => {
  const lore = buildEmbryoTypeLorePrompt({existing_state:makeState(11)});
  for (const type of types) {
    const block = getEmbryoTypeReferenceText(type);
    assert.ok(block.startsWith(type+'\n-'));
    assert.equal(lore.split(block).length,2);
  }
  assert.doesNotMatch(lore,/月[经經蛋]|空卵|卵囊|未受精|子[宫宮][内內]膜|週期性|周期性/);
  assert.match(lore,/恢复结束时孵化/);
  assert.match(lore,/生胎或转卵/);
  assert.match(lore,/共生核/);
  assert.match(lore,/子宫乳/);
  assert.equal(buildEmbryoTypeLorePrompt({}),'');
});

for (const count of [4,5,11]) test('主线逐胎资料可还原且不改追踪状态 '+count, () => {
  const existing_state = makeState(count);
  const before = structuredClone(existing_state);
  const prompt = buildMainFlowStatePrompt({existing_state});
  const state = JSON.parse(prompt.split('[当前已注册角色状态]\n')[1].split('\n')[0]);
  const p = state.阿羽.profile.pregnant;
  assert.deepEqual(existing_state, before);
  assert.doesNotMatch(prompt,/私有记忆|shellFate/);
  assert.equal(!!p.逐胎列名,count>=5);
  const restored = !p.逐胎列名 ? p.fetuses : p.fetuses.map(row => ({
    ...p.各胎共有,
    ...Object.fromEntries(p.逐胎列名.slice(0,-1).map((key,i)=>[key,row[i]])),
    ...row.at(-1),
  }));
  assert.deepEqual(restored,projectNarrativeState(existing_state).阿羽.profile.pregnant.fetuses);
});

test('未着床时不以压缩表透露胎数，胚前期不透露性别', () => {
  const existing_state = makeState(11);
  existing_state.阿羽.profile.base.stage = '黄体期';
  assert.doesNotMatch(buildMainFlowStatePrompt({existing_state}),/逐胎列名|位置10/);
  existing_state.阿羽.profile.base.stage = '胚前期';
  assert.doesNotMatch(buildMainFlowStatePrompt({existing_state}),/"gender"/);
});

const tracker = payload => buildTrackerSystemPrompt('', null, payload);
const both = payload => [buildMainFlowStatePrompt(payload), tracker(payload)];

test('三层按需注入：主线与追踪逐型同文，不由母体、父源或既有子女补入其他胚型', () => {
  const existing_state = makeState(1);
  const p = existing_state.阿羽.profile;
  p.children = [{race:'西方龙'}];
  p.pregnant.fetuses[0].fatherRace = '西方龙';
  for (const type of types) {
    p.pregnant.fetuses[0].embryoType = type;
    const [main, track] = both({existing_state});
    for (const text of [main, track]) {
      assert.equal(text.split('[妊娠共通规则]').length,2);
      for (const t of types) assert.equal(text.split(getEmbryoTypeReferenceText(t)).length,t === type ? 2 : 1);
      assert.doesNotMatch(text,/相关情境规则/);
    }
    assert.match(main,/只写角色能察觉/);
    assert.match(track,/只根据本轮证据/);
    assert.doesNotMatch(main,/只根据本轮证据/);
  }
});

test('混合妊娠跨角色只注入一次，表格压缩前识别胚型，产程禁止继续争食', () => {
  const existing_state = {...makeState(11), 乙:makeState(5).阿羽};
  const p = existing_state.阿羽.profile;
  p.base.stage='第二产程';
  p.pregnant.fetuses[0].placenta='前壁，完全前置，不能顺产，分得少';
  for (const text of both({existing_state})) {
    for (const type of types) assert.equal(text.split(getEmbryoTypeReferenceText(type)).length,2);
    assert.equal(text.split('每排七格').length,2);
    assert.match(text,/破膜不能绕过阻塞/);
    assert.doesNotMatch(text,/让食或抢食须/);
  }
});

test('情境按模型可见证据选择，旧记忆、转卵内部值与未发生的限制不触发', () => {
  const existing_state = makeState(5);
  const p = existing_state.阿羽.profile;
  p.notify={secondly:'两处共鸣合为一处'};
  const rows = p.pregnant.fetuses;
  rows[2].memories=['抢乳'];
  delete rows[3].presenting;
  rows[3].placenta='已转卵';
  const [main, track] = both({existing_state,narrative_cues:['限制：不能抢食']});
  assert.doesNotMatch(main,/相关情境规则|两处共鸣合为一处|已转卵/);
  assert.match(track,/寄附不重复/);
  assert.match(track,/不能补充卵黄/);
  assert.doesNotMatch(track,/卵黄耗尽仍可能/);
  rows[2].supply='子宫乳略少';
  assert.match(tracker({existing_state}),/卵黄耗尽仍可能/);
  const event = buildMainFlowStatePrompt({existing_state,narrative_cues:[
    '刚刚发生：一处共鸣分成两处','刚刚发生：阿羽腹中第2胎在壳里一下下敲着','刚刚发生：抢食',
  ]});
  assert.match(event,/寄附不重复/);
  assert.match(event,/不能补充卵黄/);
  assert.match(event,/让食或抢食须/);
  assert.doesNotMatch(event,/一处共鸣分成两处/);
});

test('写实、未着床、假孕及产后不注入，待孵蛋继续走产后摘要', () => {
  const existing_state = makeState(5);
  const p = existing_state.阿羽.profile;
  for (const text of both({existing_state,realistic_world:true})) assert.doesNotMatch(text,/妊娠共通规则|相关情境规则/);
  for (const stage of ['黄体期','假孕期','产后恢复']) {
    p.base.stage=stage;
    for (const text of both({existing_state})) assert.doesNotMatch(text,/妊娠共通规则|相关情境规则/);
  }
  delete p.pregnant;
  p.hatchingEggs=[{members:[{memory:'旧记忆'}]}];
  const main=buildMainFlowStatePrompt({existing_state});
  assert.match(main,/待孵蛋1枚/);
  assert.doesNotMatch(main,/妊娠共通规则|旧记忆/);
});
test('多人同场按最长姓名认领事件，不串用其他角色的胚型与胎数', () => {
  const existing_state = {甲:makeState(5).阿羽,甲乙:makeState(1).阿羽};
  delete existing_state.甲.profile.pregnant.fetuses[3].presenting;
  const main = (...events) => buildMainFlowStatePrompt({existing_state,narrative_cues:events.map(e=>'刚刚发生：'+e)});
  assert.doesNotMatch(main('甲乙腹中一处共鸣分成两处','甲乙抢食','甲乙敲壳','甲乙顶着宫壁','抢乳','跨排'), /相关情境规则/);
  assert.doesNotMatch(main('甲与朋友产生情感共鸣','甲同卵分裂','甲的幼体破壳而出','甲腹中第3胎未破壳','甲腹中第1胎在壳里一下下敲着'), /相关情境规则/);
  assert.match(main('甲腹中第2胎蛋壳微裂'), /不能补充卵黄/);
  const events = main('甲腹中第5胎牵住快要散尽的共生核','甲腹中一处共鸣分成两处','甲腹中第3胎顶着宫壁','甲腹中第2胎敲壳','甲抢食');
  for (const rule of ['寄附不重复','不能补充卵黄','卵黄耗尽仍可能','让食或抢食须']) assert.equal(events.split(rule).length,2);
  existing_state.甲.profile.notify = {secondly:'同卵分裂，引起情感共鸣'};
  assert.doesNotMatch(tracker({existing_state}), /寄附不重复/);
});

test('小胎数主线同样使用精简物种说明，保留逐胎对象', () => {
  const main = buildMainFlowStatePrompt({existing_state:makeState(4)});
  assert.match(main,/以本次妊娠为准/);
  assert.doesNotMatch(main,/这些设定用于帮助你理解|逐胎列名/);
});
