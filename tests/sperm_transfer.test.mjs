// 1.6.5 精液转移：bsDrainSperm mode=transfer 把 A 子宫里的精液搬进 B 体内（口移、道具注入……），
// 身份不变、父亲仍是原精方，照 B 的条件受精，胎儿与通知记下是经由谁转来的。
import assert from 'node:assert/strict';
import test from 'node:test';
import * as state from '../scripts/state.js';
import { applyToolCall } from '../scripts/tools.js';
import { enablePooledConception } from '../scripts/pooled_reproduction.js';
import { normalizeSireRecord } from '../scripts/sires.js';
import { SPERM_STORE_AUTO_SHARE, getSpermStoreTotal } from '../scripts/sperm_store.js';

const call = (chat, name, args) => applyToolCall(chat, { name, arguments: args });
const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `${a} != ${b}`);

function female(chat, name, { eggs = 0, threshold = 0.02, storageDays = null } = {}) {
  const her = state.createDefaultFemaleState(name);
  her.initialized = true;
  Object.assign(her.profile.base, { age: 24, race: '人类', bodySize: 4, stage: '卵泡期', days: 3, eggs });
  if (storageDays !== null) her.profile.base.spermStorageDays = storageDays;
  her.profile.cooldown.naturalOvulationUsed = true;
  chat.characters[name] = her;
  enablePooledConception(her.profile.base, 0, { seed: `transfer-${name}` });
  for (const egg of her.profile.base.spermPool.eggs) egg.threshold = egg.remainingHazard = threshold;
  return her;
}
function fixture(options = {}) {
  const chat = state.createEmptyChatState();
  female(chat, 'A', { eggs: 0 });
  female(chat, 'B', { eggs: 1, ...options });
  chat.sires.雷恩 = normalizeSireRecord({ race: '人类', spermQuality: 1, bodySize: 4, alwaysPeak: true });
  chat.sires.卡尔 = normalizeSireRecord({ race: '人类', spermQuality: 1, bodySize: 4, alwaysPeak: true });
  return chat;
}
function deposit(chat, to, male, amount) {
  call(chat, 'bsAddSperm', { female: to, male, race: '人类', action: 'insert', amount: 0 });
  assert.equal(call(chat, 'bsAddSperm', { female: to, male, race: '人类', action: 'deposit', amount }).applied, true);
  call(chat, 'bsAddSperm', { female: to, male, race: '人类', action: 'withdraw', amount: 0 });
}
const P = (chat, name) => chat.characters[name].profile;
const uterus = (chat, name, male = null) => (P(chat, name).base.spermContacts || [])
  .filter((source) => !male || source.male === male).reduce((sum, source) => sum + source.value, 0);

test('transfer：A 体内扣掉、B 体内多出同样的量，身份不变', () => {
  const chat = fixture();
  deposit(chat, 'A', '雷恩', 20);
  const result = call(chat, 'bsDrainSperm', { female: 'A', amount: 8, mode: 'transfer', to: 'B' });
  assert.equal(result.applied, true, result.message);
  near(uterus(chat, 'A'), 12);
  near(uterus(chat, 'B'), 8);
  const source = P(chat, 'B').base.spermContacts.find((item) => item.value > 0);
  assert.equal(source.male, '雷恩');
  assert.equal(source.viaFemale, 'A');
  assert.match(result.message, /从 A 体内取出约 8 送进 B 体内/);
});

test('male 只搬那位的；她体内没有他的就拒绝并列出有谁', () => {
  const chat = fixture();
  deposit(chat, 'A', '雷恩', 10);
  deposit(chat, 'A', '卡尔', 10);
  assert.equal(call(chat, 'bsDrainSperm', { female: 'A', amount: 4, mode: 'transfer', to: 'B', male: '卡尔' }).applied, true);
  near(uterus(chat, 'B', '卡尔'), 4);
  near(uterus(chat, 'B', '雷恩'), 0);
  near(uterus(chat, 'A', '雷恩'), 10);
  const missing = call(chat, 'bsDrainSperm', { female: 'A', amount: 4, mode: 'transfer', to: 'B', male: '路人' });
  assert.equal(missing.applied, false);
  assert.match(missing.message, /没有 路人 的精液.*雷恩/);
});

test('拒绝：没给 to、to 是自己或没注册、她体内没有精液', () => {
  const chat = fixture();
  assert.match(call(chat, 'bsDrainSperm', { female: 'A', amount: 5, mode: 'transfer', to: 'B' }).message, /没有精液/);
  deposit(chat, 'A', '雷恩', 10);
  assert.match(call(chat, 'bsDrainSperm', { female: 'A', amount: 5, mode: 'transfer' }).message, /要给 to/);
  assert.match(call(chat, 'bsDrainSperm', { female: 'A', amount: 5, mode: 'transfer', to: 'A' }).message, /不能是她自己/);
  assert.match(call(chat, 'bsDrainSperm', { female: 'A', amount: 5, mode: 'transfer', to: '路人' }).message, /找不到已注册角色/);
  near(uterus(chat, 'A'), 10, 1e-6);
});

test('B 有储精囊时跟射进来一样自动收一小份', () => {
  const chat = fixture({ storageDays: 7 });
  deposit(chat, 'A', '雷恩', 20);
  call(chat, 'bsDrainSperm', { female: 'A', amount: 10, mode: 'transfer', to: 'B' });
  near(getSpermStoreTotal(P(chat, 'B').base), 10 * SPERM_STORE_AUTO_SHARE);
  near(uterus(chat, 'B'), 10 * (1 - SPERM_STORE_AUTO_SHARE));
});

test('转来的精液照 B 受孕：父亲是原精方，胎儿与通知记下经由谁', () => {
  const chat = fixture();
  deposit(chat, 'A', '雷恩', 40);
  call(chat, 'bsDrainSperm', { female: 'A', amount: 40, mode: 'transfer', to: 'B' });
  call(chat, 'bsPassedTime', { day: 1 });
  const fetus = P(chat, 'B').pregnant.fetuses[0];
  assert.ok(fetus, '转来之后受孕');
  assert.equal(fetus.fathers, '雷恩');
  assert.equal(fetus.viaFemale, 'A');
  assert.match(P(chat, 'B').notify.secondly, /经由A转来的 雷恩 的精子/);
  assert.equal(P(chat, 'A').pregnant.fetuses.length, 0, 'A 身上没卵，也没精液了');
});

test('孕中期也灌得进去：精液照样进她子宫，只是不会受孕', () => {
  const chat = fixture();
  Object.assign(P(chat, 'B').base, { stage: '孕中期', eggs: 0 });
  deposit(chat, 'A', '雷恩', 20);
  const result = call(chat, 'bsDrainSperm', { female: 'A', amount: 10, mode: 'transfer', to: 'B' });
  assert.equal(result.applied, true, result.message);
  near(uterus(chat, 'B'), 10);
  near(uterus(chat, 'A'), 10);
});
