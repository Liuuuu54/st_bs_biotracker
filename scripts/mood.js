// 心情页与调试页的接口（1.8.3）：读成画面要的形状、开关、手动校正。数值规则在 mood_axes.js，对他人的亲职心情存在 pregnancyViews。
import { MOOD_CONSTANT_AXES, MOOD_PARENTAL_AXES, MOOD_PREGNANCY_AXES, getConstantAxisKeys, getMoodText, getOwnPregnancyKey, writeOwnMoodValues } from './mood_axes.js';
import { getPerson, getPersonKind, updatePersonProfile } from './person.js';

export { MOOD_CONSTANT_AXES, MOOD_PARENTAL_AXES, MOOD_PREGNANCY_AXES, getMoodText, resolveDefaultMoodEnabled } from './mood_axes.js';

const nameOf = (value) => String(value ?? '').trim();
const listItems = (axes, keys, values) => keys.map((key) => ({ key, label: axes[key].label, value: values?.[key] ?? null, text: getMoodText(axes[key], values?.[key]) }));
const listArchives = (archives, axes, kind, subject) => (archives || []).map((item) => ({ kind, subject, preg: item.preg, outcome: item.outcome, endedAtMinute: item.endedAtMinute, items: listItems(axes, Object.keys(axes), item.values) }));

/**
 * 没有这个人回 null。开关关着时 constant、contexts 是空的，资料照留；archives 照给。
 * contexts 第一笔是本人这一胎（本人还不知道怀孕就没有），之后每位对象一笔。
 */
export function getMoodView(chatState, name) {
  const person = getPerson(chatState, name);
  if (!person) return null;
  const { kind, profile } = person;
  const psychology = profile.psychology || {};
  const enabled = psychology.enabled === true;
  const pregnancyKeys = Object.keys(MOOD_PREGNANCY_AXES);
  const views = (chatState.pregnancyViews || []).filter((view) => view.holder === person.name);
  const contexts = [];
  if (enabled && kind !== 'sire' && getOwnPregnancyKey(profile) !== '' && profile.belief?.pregnancyBelief !== 'unaware') {
    contexts.push({ id: 'self', kind: 'self', label: '本人', subject: person.name, preg: psychology.pregnancy?.preg || getOwnPregnancyKey(profile) || '', items: listItems(MOOD_PREGNANCY_AXES, pregnancyKeys, psychology.pregnancy) });
  }
  if (enabled) for (const view of views) {
    if (view.parental) contexts.push({ id: `partner:${view.subject}`, kind: 'partner', label: view.subject, subject: view.subject, preg: view.parentalMeta?.preg || view.preg || '', items: listItems(MOOD_PARENTAL_AXES, Object.keys(MOOD_PARENTAL_AXES), view.parental) });
  }
  return {
    name: person.name,
    enabled,
    constant: enabled ? listItems(MOOD_CONSTANT_AXES, getConstantAxisKeys(kind), psychology.constant) : [],
    contexts,
    archives: [
      ...listArchives(psychology.archives, MOOD_PREGNANCY_AXES, 'self', person.name),
      ...views.flatMap((view) => listArchives(view.parentalArchives, MOOD_PARENTAL_AXES, 'partner', view.subject)),
    ].sort((left, right) => left.endedAtMinute - right.endedAtMinute),
  };
}

/** 开关：只改这个人，数值、历史与当日次数都不动 */
export function setMoodEnabled(chatState, name, on) {
  const key = nameOf(name);
  if (!getPersonKind(chatState, key)) return { applied: false, message: `没有名为 ${key || '（空）'} 的角色。` };
  updatePersonProfile(chatState, key, (profile) => { profile.psychology.enabled = Boolean(on); });
  return { applied: true, message: `${key}的繁育心情已${on ? '开启' : '关闭'}。` };
}

/** 手动校正：直接填 0～100，null 是改回未知；整笔验证，错一项全不写，也不占当日次数 */
export function setMoodValues(chatState, name, { constant, pregnancy } = {}) {
  const key = nameOf(name);
  const kind = getPersonKind(chatState, key);
  if (!kind) return { applied: false, message: `没有名为 ${key || '（空）'} 的角色。` };
  if (getPerson(chatState, key).profile.psychology?.enabled !== true) return { applied: false, message: `${key}的繁育心情已关闭，请先开启。` };
  let error = '';
  try {
    updatePersonProfile(chatState, key, (profile) => {
      error = writeOwnMoodValues(profile, { constant, pregnancy }, kind);
      if (error) throw new Error(error);
    });
  } catch (caught) {
    if (!error) throw caught;
    return { applied: false, message: `${error}。` };
  }
  return { applied: true, message: `已更新${key}的心情。` };
}
