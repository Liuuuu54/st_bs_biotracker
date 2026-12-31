// 变量页「外观」分页的接口（1.8.3）：身材基准与肤色、乳头色的草稿、预览与套用。
// 手动校正：不算 bsGrowBody 的季度次数，不写事件与通知。孕期、产后的变化只叠在预览上，不写回基准。
import { DISPLAY_NIPPLE_PRESETS, DISPLAY_SKIN_PRESETS, normalizeDisplay, normalizeDisplayColor } from './display_colors.js';
import { BODY_BASE_MAX, BODY_VALUE_FIELDS, getBodyBaseline, normalizePhysique } from './maternal_body.js';
import { getPersonProfile, updatePersonProfile } from './person.js';
import { getCurrentBody } from './tools.js';

export { DISPLAY_NIPPLE_PRESETS, DISPLAY_SKIN_PRESETS };

const COLOR_FIELDS = Object.freeze(['skinColor', 'nippleColor']);
const UNKNOWN = (name) => `没有名为 ${String(name ?? '').trim() || '（空）'} 的角色。`;

function readDraft(profile) {
  const body = getBodyBaseline(profile.base);
  const display = normalizeDisplay(profile.display);
  return Object.fromEntries([...['physique', ...BODY_VALUE_FIELDS].map((key) => [key, body[key]]), ...COLOR_FIELDS.map((key) => [key, display[key]])]);
}

/** 整笔验证：{ values } 或 { error } */
function checkDraft(draft) {
  if (!draft || typeof draft !== 'object' || Array.isArray(draft)) return { error: '没有可套用的外观。' };
  const values = {};
  for (const [key, value] of Object.entries(draft)) {
    if (value === undefined) continue;
    if (key === 'physique') {
      if (!normalizePhysique(value)) return { error: '体格只能是 male 或 female。' };
      values[key] = value;
    } else if (BODY_VALUE_FIELDS.includes(key)) {
      const number = value === null || value === '' || typeof value === 'boolean' ? NaN : Number(value);
      if (!Number.isFinite(number) || number < 0 || number > BODY_BASE_MAX) return { error: `${key} 须为 0～${BODY_BASE_MAX} 的数字。` };
      values[key] = number;
    } else if (COLOR_FIELDS.includes(key)) {
      const color = value === null || value === '' ? null : normalizeDisplayColor(value);
      if (value !== null && value !== '' && !color) return { error: `${key} 须为 #rrggbb 或 null。` };
      values[key] = color;
    } else return { error: `外观没有这一项：${key}。` };
  }
  return { values };
}

function writeDraft(profile, values) {
  const before = readDraft(profile);
  const changed = Object.keys(values).filter((key) => values[key] !== before[key]);
  for (const key of changed) {
    if (COLOR_FIELDS.includes(key)) profile.display = { ...normalizeDisplay(profile.display), [key]: values[key] };
    else profile.base[key] = values[key];
  }
  return changed;
}

/** 目前的基准值（不含孕期、产后变化）；没有这个人回 null */
export function getAppearanceDraft(chatState, name) {
  const profile = getPersonProfile(chatState, name);
  return profile ? readDraft(profile) : null;
}

/** 套了草稿的副本与叠加孕期、产后变化后的身体；不动存档 */
export function previewAppearance(chatState, name, draft) {
  const profile = getPersonProfile(chatState, name);
  if (!profile) return { ok: false, message: UNKNOWN(name) };
  const { values, error } = checkDraft(draft);
  if (error) return { ok: false, message: error };
  writeDraft(profile, values);
  return { ok: true, profile, body: getCurrentBody(profile) };
}

export function applyAppearance(chatState, name, draft) {
  const fail = (message) => ({ applied: false, message, changed: [] });
  if (!getPersonProfile(chatState, name)) return fail(UNKNOWN(name));
  const { values, error } = checkDraft(draft);
  if (error) return fail(error);
  const changed = updatePersonProfile(chatState, name, (profile) => writeDraft(profile, values));
  return changed.length ? { applied: true, message: '已套用外观。', changed } : fail('外观没有变动。');
}
