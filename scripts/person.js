// 以「人」为单位读写（1.8.3）：卵方、纯精方、双身份走同一个入口，呼叫端不必判断资料放在哪一份。
//   纯卵方、双身份：characters[name].profile 是正本
//   纯精方：sires[name].profile 是正本，getPersonProfile 会合并成和卵方同形的副本
import { buildSireCharacter, ensureSireProfile, pickSharedProfile, writeSireCharacter } from './sire_profile.js';
import { captureSireVitals, normalizeSireRecord, settleChangedReserves } from './sires.js';

const own = (object, key) => (object && typeof object === 'object' && Object.hasOwn(object, key) ? object[key] : null);
const nameOf = (value) => String(value ?? '').trim();
const clone = (value) => JSON.parse(JSON.stringify(value));

/** 'egg'｜'sire'｜'dual'；没有这个人回 '' */
export function getPersonKind(chatState, name) {
  const key = nameOf(name);
  const egg = Boolean(key && own(chatState?.characters, key)?.profile);
  const sire = Boolean(key && own(chatState?.sires, key));
  return egg ? (sire ? 'dual' : 'egg') : sire ? 'sire' : '';
}

export const isPureSire = (chatState, name) => getPersonKind(chatState, name) === 'sire';

export function listPersons(chatState) {
  const names = [...new Set([...Object.keys(chatState?.characters || {}), ...Object.keys(chatState?.sires || {})])];
  return names.map((name) => ({ name, kind: getPersonKind(chatState, name) })).filter((item) => item.kind)
    .map((item) => ({ ...item, isHere: (item.kind === 'sire' ? own(chatState.sires, item.name).isHere : own(chatState.characters, item.name).profile.base?.isHere) !== false }));
}

export function getPerson(chatState, name) {
  const key = nameOf(name);
  const kind = getPersonKind(chatState, key);
  if (!kind) return null;
  const character = own(chatState.characters, key);
  const record = own(chatState.sires, key);
  return { name: key, kind, egg: kind !== 'sire', sire: kind !== 'egg', profile: kind === 'sire' ? buildSireCharacter(key, record).profile : character.profile, record, character: kind === 'sire' ? null : character };
}

/** 读取用副本 */
export function getPersonProfile(chatState, name) {
  const person = getPerson(chatState, name);
  if (!person) return null;
  return person.kind === 'sire' ? person.profile : clone(person.profile);
}

/** 每个人的共用资料正本（活的参照）：通知、需求、认知纪录的批次处理用。双身份只列一次 */
export function listSharedProfiles(chatState) {
  const list = Object.entries(chatState?.characters || {}).filter(([, character]) => character?.profile).map(([name, character]) => ({ name, kind: getPersonKind(chatState, name), profile: character.profile }));
  for (const name of Object.keys(chatState?.sires || {})) {
    if (own(chatState.characters, name)) continue;
    const profile = ensureSireProfile(chatState, name);
    if (profile) list.push({ name, kind: 'sire', profile });
  }
  return list;
}

export function getSharedProfile(chatState, name) {
  const key = nameOf(name);
  return own(chatState?.characters, key)?.profile || ensureSireProfile(chatState, key);
}

/**
 * 把纯精方暂时当成卵方角色，跑一段只认 chatState.characters 的程序，成功（applied 不是 false）才写回精方档案。
 * 其他人的变动直接落在原物件上；图鉴等顶层栏位换了参照的也带回来。
 */
export function withSireAsCharacter(chatState, name, run) {
  const record = own(chatState.sires, name);
  const characters = Object.create(null);
  Object.assign(characters, chatState.characters, { [name]: buildSireCharacter(name, record) });
  const view = { ...chatState, characters };
  const result = run(view);
  if (result?.applied === false) return result;
  writeSireCharacter(own(chatState.sires, name), characters[name]);
  for (const key of Object.keys(view)) if (key !== 'characters' && view[key] !== chatState[key]) chatState[key] = view[key];
  return result;
}

/** fn(profile) 就地改，成功才写回正本；丢错就完全不写。活力、情压跨恢复档位时先结清精方存量 */
export function updatePersonProfile(chatState, name, fn) {
  const key = nameOf(name);
  const kind = getPersonKind(chatState, key);
  if (!kind) throw new Error(`没有名为 ${key || '（空）'} 的角色。`);
  const vitals = captureSireVitals(chatState);
  let result;
  if (kind === 'sire') {
    withSireAsCharacter(chatState, key, (view) => { result = fn(view.characters[key].profile); });
  } else {
    const next = clone(chatState.characters[key]);
    result = fn(next.profile);
    chatState.characters[key] = next;
  }
  settleChangedReserves(chatState, vitals);
  return result;
}

/** 双身份 → 纯精方：共用资料与平面栏位都搬进精方档案（失去子宫、移除卵方身份共用）。卵方那份由呼叫端处理 */
export function moveSharedToSire(chatState, name) {
  const character = own(chatState.characters, name);
  const { profile } = character;
  const base = profile.base || {};
  chatState.sires[name] = normalizeSireRecord({
    ...own(chatState.sires, name),
    race: base.race, bloodline: base.bloodline, bloodlineSource: base.bloodlineSource, derivedType: base.derivedType || null,
    age: base.age, bodySize: base.bodySize, isHere: base.isHere !== false, paternalTie: base.paternalTie,
    descriptions: { normalDescription: profile.descriptions?.normalDescription || [] },
    talents: profile.talents || [], skills: profile.skills || [],
    // 最近对象与关系跟着人走（1.8.1）；插入方的初次本来就在精方档案
    latestSexPartner: profile.experience?.latestSexPartner,
    emotionalMates: profile.experience?.emotionalMates,
    marriageMates: profile.experience?.marriageMates,
    envHeat: profile.envHeat, envHeatUntilMinute: profile.envHeatUntilMinute,
    // 手动指定过有没有育儿袋：照护判定读平面栏位，漏了袋里的蛋与幼体会掉出来
    pouch: base.pouch,
    derivedTransforms: profile.derivedTransforms,
    childSource: profile.childSource,
    profile: pickSharedProfile(profile, character.runtime),
  }, Math.max(0, Number(chatState.minutesPassed) || 0));
  return chatState.sires[name];
}

/** 移除双身份的其中一侧，共用资料留给另一侧。只剩一个身份时不处理，完整注销照原本的删除流程 */
export function removeIdentity(chatState, name, identity) {
  const key = nameOf(name);
  const kind = getPersonKind(chatState, key);
  const fail = (message) => ({ applied: false, message, kind });
  if (!['egg', 'sire'].includes(identity)) return fail('要移除的身份只能是 egg 或 sire。');
  if (kind !== 'dual') return fail(kind ? `${key}只有一个身份，请用注销。` : `没有名为 ${key || '（空）'} 的角色。`);
  if (identity === 'egg') {
    moveSharedToSire(chatState, key);
    delete chatState.characters[key];
    return { applied: true, message: `已移除${key}的卵方身份，身体、衣柜、日记与心情留在精方。`, kind: 'sire' };
  }
  delete chatState.sires[key];
  const base = chatState.characters[key].profile.base;
  // 孕夫的外口没有阴茎就不成立，回到种族预设（与失去阴茎相同）
  if (base && ['anal', 'penile'].includes(base.outletLayout)) delete base.outletLayout;
  return { applied: true, message: `已移除${key}的精方身份，身体、衣柜、日记与心情留在卵方。`, kind: 'egg' };
}

const NEED_VALUES = Object.freeze(['excretion', 'hunger', 'urine', 'stool', 'food', 'thirst', 'sleep', 'milk', 'odor', 'companionship', 'flux']);

/** 需求免疫的开关。解除时从零开始，免疫期间不补算 */
export function setNeedImmunity(chatState, name, on) {
  const key = nameOf(name);
  if (!getPersonKind(chatState, key)) return { applied: false, message: `没有名为 ${key || '（空）'} 的角色。` };
  updatePersonProfile(chatState, key, (profile) => {
    const before = profile.immune?.metabolism === true;
    profile.immune = { ...(profile.immune || {}), metabolism: Boolean(on) };
    if (before === Boolean(on)) return;
    const metabolism = { ...(profile.metabolism || {}) };
    if (on) for (const need of NEED_VALUES) { if (metabolism[need] !== undefined) metabolism[need] = 0; }
    delete metabolism.holding;
    profile.metabolism = metabolism;
    // 不满一小时的零头也属于免疫期间：速度记成 0，下一个整点不会补算
    profile.needRateCarry = { skip: true };
  });
  return { applied: true, message: `${key}的需求免疫已${on ? '开启' : '解除'}。` };
}
