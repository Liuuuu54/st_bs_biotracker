// 百合妊娠（1.6.5）：吃了融卵药的卵方暂时有精方位，用 bsAddSperm 射出带着她一颗卵的卵液；
// 卵液走精液的规则（等对方有卵、衰减、竞争），一份只受精一次，成了就是两位母亲的女儿。
import assert from 'node:assert/strict';
import test, { afterEach, beforeEach } from 'node:test';
import * as state from '../scripts/state.js';
import { applyToolCall } from '../scripts/tools.js';
import { enablePooledConception } from '../scripts/pooled_reproduction.js';
import { normalizeSireRecord } from '../scripts/sires.js';
import { setDrugCatalogProvider } from '../scripts/repro_effects.js';
import { buildLineageGraph } from '../scripts/lineage.js';

const call = (chat, name, args) => applyToolCall(chat, { name, arguments: args });
const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `${a} != ${b}`);

beforeEach(() => setDrugCatalogProvider(() => [
  { name: '融卵药', description: '', effects: [{ effect: 'ovumBond', strength: 'normal' }], days: 1 },
  { name: '强效融卵药', description: '', effects: [{ effect: 'ovumBond', strength: 'strong' }], days: 1 },
]));
afterEach(() => setDrugCatalogProvider(null));

function female(chat, name, { eggs = 1, threshold = 0.02 } = {}) {
  const her = state.createDefaultFemaleState(name);
  her.initialized = true;
  Object.assign(her.profile.base, { age: 24, race: '人类', bodySize: 4, stage: '卵泡期', days: 3, eggs });
  her.profile.cooldown.naturalOvulationUsed = true;
  chat.characters[name] = her;
  enablePooledConception(her.profile.base, 0, { seed: `yuri-${name}` });
  for (const egg of her.profile.base.spermPool.eggs) egg.threshold = egg.remainingHazard = threshold;
  return her;
}
function fixture({ aEggs = 1, bEggs = 1 } = {}) {
  const chat = state.createEmptyChatState();
  female(chat, 'A', { eggs: aEggs });
  female(chat, 'B', { eggs: bEggs });
  return chat;
}
const P = (chat, name) => chat.characters[name].profile;
const drug = (chat, who, name = '融卵药') => assert.equal(call(chat, 'bsReproductiveIntervention', { female: who, drug: name }).applied, true);
function squirt(chat, from, to) {
  const insert = call(chat, 'bsAddSperm', { female: to, male: from, action: 'insert', amount: 0 });
  assert.equal(insert.applied, true, insert.message);
  const result = call(chat, 'bsAddSperm', { female: to, male: from, action: 'deposit', amount: 5 });
  call(chat, 'bsAddSperm', { female: to, male: from, action: 'withdraw', amount: 0 });
  return result;
}
const ovumIn = (chat, name) => (P(chat, name).base.spermContacts || []).filter((source) => source.ovumFusion);

test('没吃药、没有精方档的卵方不能当精方射：磨豆腐交换爱液不记', () => {
  const chat = fixture();
  const result = call(chat, 'bsAddSperm', { female: 'B', male: 'A', action: 'insert', amount: 0 });
  assert.equal(result.applied, false);
  assert.match(result.message, /没有阴茎.*融卵药/);
  assert.equal(P(chat, 'B').base.penetrationState === 'inserted', false);
  assert.equal(P(chat, 'A').base.eggs, 1);
});

test('吃药后贴合射出卵液：带走她一颗卵，量照体型与药效，不算破处；没卵再射就拒绝', () => {
  const chat = fixture();
  drug(chat, 'A');
  const result = squirt(chat, 'A', 'B');
  assert.equal(result.applied, true, result.message);
  const [ovum] = ovumIn(chat, 'B');
  assert.equal(ovum.male, 'A');
  near(ovum.value, 20);
  assert.equal(P(chat, 'A').base.eggs, 0, '她的卵给了出去');
  assert.ok(!P(chat, 'B').experience.virginity, '没有剑，不算破处');
  const again = squirt(chat, 'A', 'B');
  assert.equal(again.applied, false);
  assert.match(again.message, /没有卵/);

  const strong = fixture();
  drug(strong, 'A', '强效融卵药');
  squirt(strong, 'A', 'B');
  near(ovumIn(strong, 'B')[0].value, 40);
});

test('卵液让对方受孕：两位母亲的女儿，fathers 记给卵的那位；A 自己没卵怀不上', () => {
  const chat = fixture();
  drug(chat, 'A');
  squirt(chat, 'A', 'B');
  call(chat, 'bsPassedTime', { day: 1 });
  const [fetus] = P(chat, 'B').pregnant.fetuses;
  assert.ok(fetus, '受孕');
  assert.equal(fetus.fathers, 'A');
  assert.equal(fetus.ovumFusion, true);
  assert.equal(fetus.gender, '女');
  assert.match(P(chat, 'B').notify.secondly, /A 的卵液/);
  assert.equal(P(chat, 'A').pregnant.fetuses.length, 0);
});

test('一份卵液只受精一次：对方有两颗卵也只怀一胎是 A 的', () => {
  const chat = fixture({ bEggs: 2 });
  drug(chat, 'A');
  squirt(chat, 'A', 'B');
  call(chat, 'bsPassedTime', { day: 2 });
  const fromA = P(chat, 'B').pregnant.fetuses.filter((fetus) => fetus.fathers === 'A');
  assert.equal(fromA.length, 1);
  assert.equal(ovumIn(chat, 'B')[0].ovumSpent, true);
});

test('两人都吃药、各一颗卵互射：卵都给了对方，两边都怀不上', () => {
  const chat = fixture();
  drug(chat, 'A');
  drug(chat, 'B');
  assert.equal(squirt(chat, 'A', 'B').applied, true);
  assert.equal(squirt(chat, 'B', 'A').applied, true);
  call(chat, 'bsPassedTime', { day: 2 });
  assert.equal(P(chat, 'A').pregnant.fetuses.length, 0);
  assert.equal(P(chat, 'B').pregnant.fetuses.length, 0);
});

test('卵液不会被收进储精囊或转给别人', () => {
  const chat = fixture();
  female(chat, 'C', { eggs: 1 });
  drug(chat, 'A');
  squirt(chat, 'A', 'B');
  const result = call(chat, 'bsDrainSperm', { female: 'B', amount: 10, mode: 'transfer', to: 'C' });
  assert.equal(result.applied, false);
  assert.equal(ovumIn(chat, 'C').length, 0);
  near(ovumIn(chat, 'B')[0].value, 20);
});

test('扶她吃了融卵药：同一次射精带出精液与卵液', () => {
  const chat = fixture();
  chat.sires.A = normalizeSireRecord({ race: '人类', spermQuality: 1, bodySize: 4, alwaysPeak: true });
  drug(chat, 'A');
  call(chat, 'bsAddSperm', { female: 'B', male: 'A', action: 'insert', amount: 0 });
  const result = call(chat, 'bsAddSperm', { female: 'B', male: 'A', action: 'deposit', amount: 10 });
  assert.equal(result.applied, true, result.message);
  const contacts = P(chat, 'B').base.spermContacts.filter((source) => source.male === 'A' && source.value > 0);
  assert.equal(contacts.filter((source) => source.ovumFusion).length, 1);
  assert.equal(contacts.filter((source) => !source.ovumFusion).length, 1);
  assert.equal(P(chat, 'A').base.eggs, 0);
});

test('族谱：卵液受孕的孩子有两条「母」，没有「父」', () => {
  const chat = fixture();
  P(chat, 'B').children = [{ id: 'k1', name: '小百合', fathers: 'A', ovumFusion: true, gender: '女', race: '人类' }];
  const graph = buildLineageGraph(chat);
  const into = graph.edges.filter((edge) => edge.to === 'child:k1');
  assert.deepEqual(into.map((edge) => edge.type).sort(), ['mother', 'mother']);
});
