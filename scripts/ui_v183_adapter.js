// v1.8.3 前端共用适配层：统一读取/写入卵方、纯精方与双身份的共用身体、心情开关、免疫与特写输入。
// 已合入核心时直接调用 scripts/person.js、maternal_body.js、mood_axes.js、growth_season.js；
// 独立 UI 工作树未合入新核心档前保留同形兼容回退，确保单树与三树整合测试皆可通过。

import { getBodySizeSigma, resolveBodySize } from './body_size.js';
import { normalizeDisplay } from './display_colors.js';
import { countPouchedEggs } from './egg_incubation.js';
import { getFetalDailyActivity } from './fetal_activity.js';
import { getFetalGrowth } from './fetal_growth.js';
import { getFetalHealthRatio } from './fetal_health.js';
import { getPouchView } from './belly_pouch.js';
import * as maternalBody from './maternal_body.js';
import * as coreRegistry from './registry.js';
import * as corePacePanel from './pace_panel.js';
import { GESTATION_TARGET_MAX_DAYS, GESTATION_TARGET_MIN_DAYS, SPEED_AXIS_LABELS, SPEED_AXIS_MAX } from './speed_states.js';
import { summarizePouchedYoung } from './pouch_care.js';
import { getFetalBulkRatioByRace } from './race_config.js';
import { getSireRecord } from './sires.js';
import { getStageProgress } from './stage_progress.js';
import { LABOR_STAGES, PREGNANCY_STAGES } from './stage_config.js';
import { getPsyStressInitByLevel } from './state.js';
import {
  getBellySize,
  getCurrentBody,
  getFetusGrowthShape,
  getLibidoCap,
  getUterinePressureCap,
  isFetusKnownToCharacter,
} from './tools.js';

const { getBodyBaseline, getCupLabel, getHipText, hasHumanFigure } = maternalBody;
const HAS_V183_MATERNAL_BODY = typeof maternalBody.getMuscleText === 'function'
  && typeof maternalBody.getFrameText === 'function';

const [corePerson, coreMood, coreMoodAxes, coreAppearance, coreGrowthSeason] = await Promise.all([
  import('./person.js').catch(() => null),
  import('./mood.js').catch(() => null),
  import('./mood_axes.js').catch(() => null),
  import('./appearance.js').catch(() => null),
  import('./growth_season.js').catch(() => null),
]);

export const CORE_INTEGRATION = Object.freeze({
  person: Boolean(corePerson),
  mood: Boolean(coreMood),
  moodAxes: Boolean(coreMoodAxes),
  appearance: Boolean(coreAppearance),
  maternalBodyV183: HAS_V183_MATERNAL_BODY,
  growthSeason: Boolean(coreGrowthSeason),
  personRegistry: typeof coreRegistry.runPersonRegistry === 'function',
  personPace: typeof corePacePanel.applyPersonPace === 'function',
});

export const CORE_CALL_HITS = {
  personGet: 0,
  personList: 0,
  personUpdate: 0,
  personSetNeedImmunity: 0,
  personRemoveIdentity: 0,
  appearanceGetDraft: 0,
  appearancePreview: 0,
  appearanceApply: 0,
  moodGetView: 0,
  moodSetEnabled: 0,
  moodSetValues: 0,
  growthAvailability: 0,
  runPersonRegistry: 0,
  readBodyOverrides: 0,
  applyPersonPace: 0,
};

export function resetCoreCallHits() {
  for (const key of Object.keys(CORE_CALL_HITS)) CORE_CALL_HITS[key] = 0;
}

export function getCoreMoodModule() {
  return coreMood;
}

export function getCoreMoodAxesModule() {
  return coreMoodAxes;
}

export function getCoreAppearanceModule() {
  return coreAppearance;
}

export function getCoreRegistryModule() {
  return coreRegistry;
}

export const PHYSIQUE_OPTIONS = Object.freeze([
  Object.freeze({ value: 'female', label: '女体格' }),
  Object.freeze({ value: 'male', label: '男体格' }),
]);

export const PHYSIQUE_LABELS = Object.freeze({
  female: '女体格',
  male: '男体格',
});

export const FRAME_REFERENCE_POINTS = Object.freeze([
  Object.freeze({ value: 0, label: '纤巧', range: [0, 12] }),
  Object.freeze({ value: 25, label: '纤细', range: [13, 37] }),
  Object.freeze({ value: 50, label: '标准', range: [38, 62] }),
  Object.freeze({ value: 75, label: '宽厚', range: [63, 87] }),
  Object.freeze({ value: 100, label: '魁梧', range: [88, 100] }),
]);

export const MUSCLE_TIERS = Object.freeze([
  Object.freeze({ max: 19, label: '极低', desc: '轮廓柔和，几乎没有肌肉线条' }),
  Object.freeze({ max: 39, label: '偏低', desc: '略有紧实感' }),
  Object.freeze({ max: 59, label: '标准', desc: '自然的肌肉轮廓' }),
  Object.freeze({ max: 79, label: '发达', desc: '胸腹、大腿肌肉明显' }),
  Object.freeze({ max: 94, label: '高度发达', desc: '肌群分界清晰' }),
  Object.freeze({ max: 100, label: '极度发达', desc: '极端健美型外观' }),
]);

export const VITALITY_CAPS_MAP = Object.freeze({ 1: 40, 2: 65, 3: 95, 4: 125, 5: 165, 6: 215, 7: 270 });
export const PSY_STRESS_CAPS_MAP = Object.freeze({ 1: 50, 2: 70, 3: 90, 4: 110, 5: 135, 6: 165, 7: 200 });

export function clampNumber(value, min, max, fallback) {
  if (value === null || value === undefined || value === '') return fallback;
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, num));
}

export function normalizePhysique(value, fallback = null) {
  if (typeof maternalBody.normalizePhysique === 'function') {
    const normalized = maternalBody.normalizePhysique(typeof value === 'string' ? value.trim().toLowerCase() : value);
    return normalized ?? fallback;
  }
  const key = String(value ?? '').trim().toLowerCase();
  if (key === 'male' || key === 'female') return key;
  return fallback;
}

export function getDefaultPhysiqueForIdentity({ hasEgg = false, hasSire = false } = {}) {
  if (hasEgg) return 'female';
  if (hasSire) return 'male';
  return 'female';
}

export function getPhysiqueBodyDefaults(physique = 'female') {
  const normalized = normalizePhysique(physique, 'female');
  if (maternalBody.PHYSIQUE_DEFAULTS?.[normalized]) {
    return { physique: normalized, ...maternalBody.PHYSIQUE_DEFAULTS[normalized] };
  }
  return normalized === 'male'
    ? { physique: 'male', frame: 50, muscle: 50, build: 50, bust: 0, hip: 50 }
    : { physique: 'female', frame: 50, muscle: 50, build: 50, bust: 40, hip: 50 };
}

export function getFrameLabel(frame) {
  if (typeof maternalBody.getFrameText === 'function') {
    return maternalBody.getFrameText(frame);
  }
  const value = Math.round(clampNumber(frame, 0, 100, 50));
  const hit = FRAME_REFERENCE_POINTS.find((point) => value >= point.range[0] && value <= point.range[1]);
  return hit ? hit.label : '标准';
}

export function getMuscleTier(muscle) {
  const value = Math.round(clampNumber(muscle, 0, 100, 50));
  const fallback = MUSCLE_TIERS.find((tier) => value <= tier.max) || MUSCLE_TIERS[2];
  if (typeof maternalBody.getMuscleText === 'function') {
    const label = maternalBody.getMuscleText(muscle);
    return MUSCLE_TIERS.find((tier) => tier.label === label) || { ...fallback, label };
  }
  return fallback;
}

export function getMuscleLabel(muscle) {
  if (typeof maternalBody.getMuscleText === 'function') {
    return maternalBody.getMuscleText(muscle);
  }
  return getMuscleTier(muscle).label;
}

/**
 * v1.8.3 §1.1：以 build + muscle 共同判断基础体态文案，彻底移除「由活力判断肌肉」的旧规则。
 * 已合入核心时直接调用 scripts/maternal_body.js 的 getBuildText(build, muscle)。
 */
export function getBodyBuildTextV183(build, muscle = 50) {
  if (HAS_V183_MATERNAL_BODY && typeof maternalBody.getBuildText === 'function') {
    return maternalBody.getBuildText(build, muscle);
  }
  const b = clampNumber(build, 0, 100, 50);
  const m = clampNumber(muscle, 0, 100, 50);
  if (b < 20) return m < 40 ? '纤弱' : m < 60 ? '纤瘦' : m < 80 ? '精瘦' : '精瘦、肌肉分明';
  if (b < 40) return m < 40 ? '纤弱' : m < 60 ? '偏瘦' : m < 80 ? '精实' : '精瘦、肌肉分明';
  if (b < 60) return m < 40 ? '柔弱匀称' : m < 60 ? '匀称' : m < 80 ? '结实匀称' : '健美';
  if (b < 80) return m < 40 ? '丰腴绵软' : m < 60 ? '丰满' : m < 80 ? '壮硕' : '壮硕、肌肉厚实';
  return m < 40 ? '肥软' : m < 60 ? '丰硕' : m < 80 ? '厚实壮硕' : '力量型壮硕';
}

export function hasOwn(obj, key) {
  return Boolean(obj && typeof obj === 'object' && Object.prototype.hasOwnProperty.call(obj, key));
}

/**
 * 解析角色在当前聊天的身份与权威资料来源。
 * 优先直接调用核心 scripts/person.js 的 getPerson(chatState, name)，前端不自行判断正本归属。
 */
export function resolvePersonIdentity(chatState, name) {
  const key = String(name ?? '').trim();
  const empty = {
    name: key,
    hasEgg: false,
    hasSire: false,
    isDual: false,
    isPureEgg: false,
    isPureSire: false,
    character: null,
    sire: null,
    sharedBase: null,
    sharedProfile: null,
    canonicalKind: null,
  };
  if (!key || !chatState || typeof chatState !== 'object') return empty;

  if (corePerson?.getPerson) {
    CORE_CALL_HITS.personGet += 1;
    const person = corePerson.getPerson(chatState, key);
    if (!person) return empty;
    return {
      name: person.name,
      hasEgg: Boolean(person.egg),
      hasSire: Boolean(person.sire),
      isDual: person.kind === 'dual',
      isPureEgg: person.kind === 'egg',
      isPureSire: person.kind === 'sire',
      character: person.character || null,
      sire: person.record || null,
      sharedBase: person.profile?.base || null,
      sharedProfile: person.profile || null,
      canonicalKind: person.kind === 'sire' ? 'sire' : 'character',
    };
  }

  const character = hasOwn(chatState.characters, key) ? chatState.characters[key] : null;
  const sire = getSireRecord(chatState, key);
  const hasEgg = Boolean(character && character.profile);
  const hasSire = Boolean(sire);
  const isDual = hasEgg && hasSire;
  const isPureEgg = hasEgg && !hasSire;
  const isPureSire = !hasEgg && hasSire;

  let sharedBase = null;
  let sharedProfile = null;
  if (hasEgg) {
    sharedBase = character.profile.base || {};
    sharedProfile = character.profile;
  } else if (hasSire) {
    const sireProfile = sire.profile && typeof sire.profile === 'object' ? sire.profile : null;
    const profileBase = sireProfile?.base && typeof sireProfile.base === 'object' ? sireProfile.base : {};
    sharedBase = {
      ...sire,
      ...profileBase,
      race: sire.race ?? profileBase.race,
      bloodline: sire.bloodline ?? profileBase.bloodline,
      bloodlineSource: sire.bloodlineSource ?? profileBase.bloodlineSource,
      derivedType: sire.derivedType ?? profileBase.derivedType,
      age: sire.age ?? profileBase.age,
      bodySize: sire.bodySize ?? profileBase.bodySize,
      isHere: sire.isHere !== undefined ? sire.isHere : profileBase.isHere,
    };
    sharedProfile = {
      ...sire,
      ...(sireProfile || {}),
      base: sharedBase,
      descriptions: sire.descriptions || sireProfile?.descriptions,
      talents: sire.talents ?? sireProfile?.talents,
      skills: sire.skills ?? sireProfile?.skills,
      immune: sireProfile?.immune || sire.immune,
      psychology: sireProfile?.psychology || sire.psychology,
      diary: sireProfile?.diary ?? sire.diary,
      cognitionRecords: sireProfile?.cognitionRecords ?? sire.cognitionRecords,
      cognitionSummary: sireProfile?.cognitionSummary ?? sire.cognitionSummary,
      wardrobe: sireProfile?.wardrobe ?? sire.wardrobe,
      outfit: sireProfile?.outfit ?? sire.outfit,
      display: sireProfile?.display ?? sire.display,
      metabolism: sireProfile?.metabolism ?? sire.metabolism,
    };
  }

  return {
    name: key,
    hasEgg,
    hasSire,
    isDual,
    isPureEgg,
    isPureSire,
    character,
    sire,
    sharedBase,
    sharedProfile,
    canonicalKind: hasEgg ? 'character' : (hasSire ? 'sire' : null),
  };
}

function ensurePureSireProfile(sire) {
  if (!sire || typeof sire !== 'object') return null;
  if (!sire.profile || typeof sire.profile !== 'object') sire.profile = {};
  if (!sire.profile.base || typeof sire.profile.base !== 'object') sire.profile.base = {};
  return sire.profile;
}

/**
 * 统一透过核心 updatePersonProfile 写回角色共用资料（含纯精方自动规整与精方存量结算）。
 */
export function updateSharedPersonProfile(chatState, name, fn) {
  const key = String(name ?? '').trim();
  if (!key || !chatState || typeof fn !== 'function') return false;
  if (corePerson?.updatePersonProfile && corePerson.getPersonKind?.(chatState, key)) {
    CORE_CALL_HITS.personUpdate += 1;
    corePerson.updatePersonProfile(chatState, key, fn);
    return true;
  }
  const identity = resolvePersonIdentity(chatState, key);
  if (!identity.canonicalKind) return false;
  const profile = identity.hasEgg
    ? identity.character.profile
    : ensurePureSireProfile(identity.sire);
  if (!profile) return false;
  fn(profile);
  return true;
}

export function getSharedGrowthAvailability(chatState, name) {
  if (coreGrowthSeason?.getGrowthAvailability) {
    CORE_CALL_HITS.growthAvailability += 1;
    return coreGrowthSeason.getGrowthAvailability(chatState, name);
  }
  return null;
}

export function removePersonIdentity(chatState, name, side) {
  if (corePerson?.removeIdentity) {
    CORE_CALL_HITS.personRemoveIdentity += 1;
    return corePerson.removeIdentity(chatState, name, side);
  }
  return { applied: false, message: '核心 removeIdentity 尚未载入。', kind: '' };
}

export function getMoodViewShared(chatState, name) {
  if (coreMood?.getMoodView) {
    CORE_CALL_HITS.moodGetView += 1;
    return coreMood.getMoodView(chatState, name);
  }
  return null;
}

export function setCharacterMoodValues(chatState, name, values) {
  if (coreMood?.setMoodValues) {
    CORE_CALL_HITS.moodSetValues += 1;
    return coreMood.setMoodValues(chatState, name, values);
  }
  const identity = resolvePersonIdentity(chatState, name);
  if (!identity.canonicalKind) return { applied: false, message: `没有名为 ${String(name ?? '').trim() || '（空）'} 的角色。` };
  if (!getCharacterMoodEnabled(chatState, name)) return { applied: false, message: `${name}的繁育心情已关闭，请先开启。` };
  updateSharedPersonProfile(chatState, name, (profile) => {
    const psy = profile.psychology && typeof profile.psychology === 'object' ? profile.psychology : { version: 183, enabled: true, constant: {}, pregnancy: null, archives: [] };
    if (values?.constant) psy.constant = { ...(psy.constant || {}), ...values.constant };
    if (values?.pregnancy) psy.pregnancy = { ...(psy.pregnancy || {}), ...values.pregnancy };
    profile.psychology = psy;
  });
  return { applied: true, message: `已更新${name}的心情。` };
}

export function getAppearanceDraftShared(chatState, name) {
  if (coreAppearance?.getAppearanceDraft) {
    CORE_CALL_HITS.appearanceGetDraft += 1;
    return coreAppearance.getAppearanceDraft(chatState, name);
  }
  return null;
}

export function previewAppearanceShared(chatState, name, draft) {
  if (coreAppearance?.previewAppearance) {
    CORE_CALL_HITS.appearancePreview += 1;
    return coreAppearance.previewAppearance(chatState, name, draft);
  }
  return null;
}

export function applyAppearanceShared(chatState, name, draft) {
  if (coreAppearance?.applyAppearance) {
    CORE_CALL_HITS.appearanceApply += 1;
    return coreAppearance.applyAppearance(chatState, name, draft);
  }
  return null;
}

export function readBodyOverridesShared(body) {
  if (typeof coreRegistry.readBodyOverrides === 'function') {
    CORE_CALL_HITS.readBodyOverrides += 1;
    return coreRegistry.readBodyOverrides(body);
  }
  return body || {};
}

export async function runPersonRegistryShared(ctx, options) {
  if (typeof coreRegistry.runPersonRegistry !== 'function') {
    throw new Error('核心 runPersonRegistry 尚未载入。');
  }
  CORE_CALL_HITS.runPersonRegistry += 1;
  return coreRegistry.runPersonRegistry(ctx, options);
}

/**
 * 列出当前聊天全部已注册角色（双身份只列一次），优先调用核心 person.listPersons。
 */
export function listUniqueRegisteredPeople(chatState) {
  if (!chatState || typeof chatState !== 'object') return [];
  if (corePerson?.listPersons) {
    CORE_CALL_HITS.personList += 1;
    return corePerson.listPersons(chatState).map((item) => resolvePersonIdentity(chatState, item.name));
  }
  const names = [];
  const seen = new Set();
  for (const name of Object.keys(chatState.characters || {})) {
    if (!name || seen.has(name)) continue;
    seen.add(name);
    names.push(resolvePersonIdentity(chatState, name));
  }
  for (const name of Object.keys(chatState.sires || {})) {
    if (!name || seen.has(name)) continue;
    seen.add(name);
    names.push(resolvePersonIdentity(chatState, name));
  }
  return names;
}

/**
 * 读取角色共用体态基准（physique / frame / muscle / build / bust / hip），
 * 已合入核心时直接经 person.getPersonProfile + maternal_body.getBodyBaseline 读取。
 */
export function readSharedBodyBaseline(chatState, name) {
  const identity = resolvePersonIdentity(chatState, name);
  const base = identity.sharedBase || {};
  if (HAS_V183_MATERNAL_BODY && identity.canonicalKind) {
    const rawBase = base.physique
      ? base
      : { ...base, physique: getDefaultPhysiqueForIdentity(identity) };
    const baseline = getBodyBaseline(rawBase);
    return {
      physique: baseline.physique,
      frame: baseline.frame,
      muscle: baseline.muscle,
      build: baseline.build,
      bust: baseline.bust,
      hip: baseline.hip,
    };
  }
  const fallbackBase = identity.isDual ? (identity.sire?.profile?.base || identity.sire || {}) : {};
  const defaultPhysique = getDefaultPhysiqueForIdentity(identity);
  const physique = normalizePhysique(base.physique ?? fallbackBase.physique, defaultPhysique);
  const defaults = getPhysiqueBodyDefaults(physique);
  const pickNum = (key) => {
    const raw = base[key] != null && base[key] !== ''
      ? base[key]
      : fallbackBase[key];
    return clampNumber(raw, 0, 100, defaults[key]);
  };
  return {
    physique,
    frame: pickNum('frame'),
    muscle: pickNum('muscle'),
    build: pickNum('build'),
    bust: pickNum('bust'),
    hip: pickNum('hip'),
  };
}

/**
 * 读取角色当下体态（含孕期与产后增量）与增量本身。
 * 卵方与纯精方皆可直接经 getCurrentBody(profile) 读取；纯精方增量为 0。
 */
export function readSharedCurrentBody(chatState, name) {
  const identity = resolvePersonIdentity(chatState, name);
  const baseline = readSharedBodyBaseline(chatState, name);
  if (!identity.hasEgg || !identity.sharedProfile) {
    return {
      baseline,
      current: { ...baseline },
      delta: { build: 0, bust: 0, hip: 0 },
    };
  }
  const profile = identity.sharedProfile;
  const engineCurrent = getCurrentBody(profile) || {};
  const engineBase = getBodyBaseline(profile.base || {}) || {};
  const inc = engineCurrent.increments;
  const delta = inc
    ? {
      build: Math.max(0, Number(inc.build) || 0),
      bust: Math.max(0, Number(inc.bust) || 0),
      hip: Math.max(0, Number(inc.hip) || 0),
    }
    : {
      build: Math.max(0, (Number(engineCurrent.build) || baseline.build) - (Number(engineBase.build) ?? baseline.build)),
      bust: Math.max(0, (Number(engineCurrent.bust) || baseline.bust) - (Number(engineBase.bust) ?? baseline.bust)),
      hip: Math.max(0, (Number(engineCurrent.hip) || baseline.hip) - (Number(engineBase.hip) ?? baseline.hip)),
    };
  const current = {
    physique: baseline.physique,
    frame: baseline.frame,
    muscle: baseline.muscle,
    build: clampNumber(engineCurrent.build, 0, 100, baseline.build),
    bust: clampNumber(engineCurrent.bust, 0, 150, baseline.bust),
    hip: clampNumber(engineCurrent.hip, 0, 100, baseline.hip),
  };
  return { baseline, current, delta };
}

/**
 * 写入共用体态基准（仅手动外观校正使用，不触碰 bsGrowBody 的季度锚点或剧情事件）。
 * 通过核心 person.updatePersonProfile 写回单一正本（纯精方自动规整写入 sires[name].profile）。
 */
export function writeSharedBodyBaseline(chatState, name, patch = {}) {
  return updateSharedPersonProfile(chatState, name, (profile) => {
    const target = profile.base || (profile.base = {});
    if (patch.physique !== undefined) {
      const nextPhysique = normalizePhysique(patch.physique, null);
      if (nextPhysique) target.physique = nextPhysique;
    }
    for (const key of ['frame', 'muscle', 'build', 'bust', 'hip']) {
      if (patch[key] === undefined) continue;
      const num = Number(patch[key]);
      if (!Number.isFinite(num)) continue;
      target[key] = Math.round(Math.max(0, Math.min(100, num)) * 100) / 100;
    }
  });
}

/**
 * 读取/写入共用外观颜色与显示配置（经核心 person.js 读写单一正本）。
 */
export function readSharedDisplay(chatState, name) {
  const identity = resolvePersonIdentity(chatState, name);
  if (!identity.canonicalKind) return normalizeDisplay({});
  const source = identity.sharedProfile?.display;
  return normalizeDisplay(source);
}

export function writeSharedDisplay(chatState, name, nextDisplay) {
  const normalized = normalizeDisplay(nextDisplay);
  return updateSharedPersonProfile(chatState, name, (profile) => {
    profile.display = normalized;
  });
}

/**
 * §8.0 繁育心情开关预设判定：优先直接委托核心 mood_axes.resolveDefaultMoodEnabled。
 */
export function resolveDefaultMoodEnabled(ctx, targetName = '', rawInputName = '') {
  const raw = String(rawInputName ?? '').trim();
  const target = String(targetName ?? '').trim();
  const playerName = String(ctx?.name1 ?? '').trim();
  if (coreMoodAxes?.resolveDefaultMoodEnabled) {
    if (raw && !coreMoodAxes.resolveDefaultMoodEnabled(raw, playerName)) return false;
    return coreMoodAxes.resolveDefaultMoodEnabled(target || raw, playerName);
  }
  if (/^\{\{\s*user\s*\}\}$/i.test(raw) || /^\{\{\s*user\s*\}\}$/i.test(target)) return false;
  if (!playerName) return false;
  if (target && target.toLowerCase() === playerName.toLowerCase()) return false;
  if (raw && raw.toLowerCase() === playerName.toLowerCase()) return false;
  return true;
}

/**
 * 读取角色繁育心情开关（ON / OFF 两态，双身份共用一份）。
 */
export function getCharacterMoodEnabled(chatState, name, ctx = null) {
  const identity = resolvePersonIdentity(chatState, name);
  if (!identity.canonicalKind) return resolveDefaultMoodEnabled(ctx, name);
  const psy = identity.sharedProfile?.psychology;
  if (typeof psy?.enabled === 'boolean') return psy.enabled;
  if (typeof identity.sharedBase?.moodEnabled === 'boolean') return identity.sharedBase.moodEnabled;
  if (typeof identity.sire?.moodEnabled === 'boolean') return identity.sire.moodEnabled;
  return resolveDefaultMoodEnabled(ctx, name);
}

export function setCharacterMoodEnabled(chatState, name, enabled) {
  const next = Boolean(enabled);
  if (coreMood?.setMoodEnabled) {
    CORE_CALL_HITS.moodSetEnabled += 1;
    const res = coreMood.setMoodEnabled(chatState, name, next);
    return Boolean(res?.applied);
  }
  return updateSharedPersonProfile(chatState, name, (profile) => {
    if (coreMoodAxes?.normalizePsychology) {
      const normalized = coreMoodAxes.normalizePsychology(profile.psychology);
      normalized.enabled = next;
      profile.psychology = normalized;
    } else {
      profile.psychology = {
        ...(profile.psychology || {}),
        version: 183,
        enabled: next,
      };
    }
  });
}

/**
 * 读取/写入角色共用代谢免疫（§6.6：通过核心 person.setNeedImmunity 切换，自动清零需求与跳过本小时累计）。
 */
export function getCharacterMetabolismImmune(chatState, name) {
  const identity = resolvePersonIdentity(chatState, name);
  if (!identity.canonicalKind) return false;
  if (identity.hasEgg) return Boolean(identity.sharedProfile?.immune?.metabolism);
  const sireImmune = identity.sharedProfile?.immune?.metabolism;
  return typeof sireImmune === 'boolean' ? sireImmune : true;
}

export function setCharacterMetabolismImmune(chatState, name, enabled) {
  const key = String(name ?? '').trim();
  const next = Boolean(enabled);
  if (corePerson?.setNeedImmunity) {
    CORE_CALL_HITS.personSetNeedImmunity += 1;
    const result = corePerson.setNeedImmunity(chatState, key, next);
    return Boolean(result?.applied);
  }
  return updateSharedPersonProfile(chatState, key, (profile) => {
    profile.immune = {
      ...(profile.immune || {}),
      metabolism: next,
    };
  });
}

/**
 * 读取/写入角色共用在场状态（经核心 person.updatePersonProfile 同步正本）。
 */
export function getCharacterPresence(chatState, name) {
  const identity = resolvePersonIdentity(chatState, name);
  if (!identity.canonicalKind) return true;
  return identity.sharedBase?.isHere !== false;
}

export function setCharacterPresence(chatState, name, isHere) {
  const next = Boolean(isHere);
  if (corePerson?.updatePersonProfile && corePerson.getPersonKind?.(chatState, name)) {
    corePerson.updatePersonProfile(chatState, name, (profile) => {
      if (profile.base) profile.base.isHere = next;
    });
    return true;
  }
  const identity = resolvePersonIdentity(chatState, name);
  if (!identity.canonicalKind) return false;
  if (identity.hasEgg) {
    identity.character.profile.base.isHere = next;
  } else if (identity.sire) {
    identity.sire.isHere = next;
  }
  return true;
}

/**
 * 构造纯精方或卵方/双身份共用的 buildBellyCloseupState 输入对象。
 * 保证 closeup.body 始终携带 physique、frame、muscle、build、hip、bust；
 * 支持外观页预览草稿（draftBody / draftDisplay）：在草稿基准上叠加当前孕期/产后增量，绝不回写基准。
 */
export function buildSharedBellyCloseupInput(chatState, name, {
  draftBody = null,
  draftDisplay = null,
  outfitView = null,
  womb = null,
  needs = null,
  minutesPassed = null,
} = {}) {
  const identity = resolvePersonIdentity(chatState, name);
  if (!identity.canonicalKind) return null;
  const base = identity.sharedBase || {};
  const nowMinutes = Number(minutesPassed ?? chatState?.minutesPassed) || 0;
  const { baseline, current, delta } = readSharedCurrentBody(chatState, name);

  const effectiveBaseline = draftBody
    ? {
      physique: normalizePhysique(draftBody.physique, baseline.physique),
      frame: Math.round(clampNumber(draftBody.frame, 0, 100, baseline.frame) * 100) / 100,
      muscle: Math.round(clampNumber(draftBody.muscle, 0, 100, baseline.muscle)),
      build: Math.round(clampNumber(draftBody.build, 0, 100, baseline.build)),
      bust: Math.round(clampNumber(draftBody.bust, 0, 100, baseline.bust)),
      hip: Math.round(clampNumber(draftBody.hip, 0, 100, baseline.hip)),
    }
    : baseline;

  let effectiveBody = draftBody
    ? {
      physique: effectiveBaseline.physique,
      frame: effectiveBaseline.frame,
      muscle: effectiveBaseline.muscle,
      build: clampNumber(effectiveBaseline.build + delta.build, 0, 100, effectiveBaseline.build),
      bust: clampNumber(effectiveBaseline.bust + delta.bust, 0, 150, effectiveBaseline.bust),
      hip: clampNumber(effectiveBaseline.hip + delta.hip, 0, 100, effectiveBaseline.hip),
    }
    : current;

  if ((draftBody || draftDisplay) && coreAppearance?.previewAppearance) {
    const previewDraft = {
      ...(draftBody ? effectiveBaseline : {}),
      ...(draftDisplay ? { skinColor: draftDisplay.skinColor ?? null, nippleColor: draftDisplay.nippleColor ?? null } : {}),
    };
    const preview = previewAppearanceShared(chatState, name, previewDraft);
    if (preview?.ok && preview.body) {
      effectiveBody = {
        physique: preview.body.physique || effectiveBaseline.physique,
        frame: preview.body.frame ?? effectiveBaseline.frame,
        muscle: preview.body.muscle ?? effectiveBaseline.muscle,
        build: preview.body.build ?? effectiveBody.build,
        bust: preview.body.bust ?? effectiveBody.bust,
        hip: preview.body.hip ?? effectiveBody.hip,
      };
    }
  }

  const display = draftDisplay ? normalizeDisplay(draftDisplay) : readSharedDisplay(chatState, name);
  const resolvedSize = resolveBodySize({ race: base.race, bloodline: base.bloodline, bodySize: base.bodySize });
  const bodySizeValue = resolvedSize.kind === 'fixed' ? resolvedSize.size : null;
  const pouch = getPouchView(
    base,
    countPouchedEggs(chatState?.characters, name),
    summarizePouchedYoung(chatState?.characters, name, nowMinutes),
  );

  if (!identity.hasEgg || !identity.character?.profile) {
    const sire = identity.sire || {};
    const sireBase = identity.sharedBase || {};
    const vitLevel = Math.max(1, Math.min(7, Math.round(Number(sireBase.vitalityLevel) || 4)));
    const psyLevel = Math.max(1, Math.min(7, Math.round(Number(sireBase.psyStressLevel) || 4)));
    const vitCap = VITALITY_CAPS_MAP[vitLevel] || 125;
    const psyCap = PSY_STRESS_CAPS_MAP[psyLevel] || 110;
    return {
      drawable: hasHumanFigure(base),
      race: base.race || '人类',
      bloodline: base.bloodline || null,
      derivedType: base.derivedType || null,
      flux: Number(identity.sharedProfile?.metabolism?.flux) || 0,
      tie: base,
      display,
      pastBulk: 0,
      pouch,
      bodySizeValue,
      sigma: getBodySizeSigma(base),
      body: effectiveBody,
      baseline: effectiveBaseline,
      bellySize: 0,
      stage: '非妊娠',
      laborPhase: null,
      laborEffort: 'rest',
      pushFatigue: 0,
      stageProgress: 0,
      effectiveDays: 0,
      births: 0,
      stats: {
        vitality: { value: sireBase.vitality != null && Number.isFinite(Number(sireBase.vitality)) ? Number(sireBase.vitality) : vitCap, cap: vitCap },
        libido: { value: sireBase.libido != null && Number.isFinite(Number(sireBase.libido)) ? Number(sireBase.libido) : 0, cap: 100 },
        stress: { value: sireBase.psyStress != null && Number.isFinite(Number(sireBase.psyStress)) ? Number(sireBase.psyStress) : Math.round(psyCap * 0.5), cap: psyCap },
        uterine: { value: 0, cap: 100 },
      },
      needs: needs || { hunger: null, sleep: null, excretion: null, milk: null, odor: null },
      outfit: outfitView || { enabled: false, main: null, accessories: [], wearState: '' },
      fetuses: [],
      womb: null,
    };
  }

  const profile = identity.character.profile;
  const pregnant = profile.pregnant || {};
  const experience = profile.experience || {};
  const stage = String(base.stage || '');
  const isPregOrLabor = PREGNANCY_STAGES.includes(stage) || stage === '产兆前驱' || LABOR_STAGES.includes(stage);
  const progressInfo = getStageProgress(profile);
  const stageProgress = progressInfo && Number(progressInfo.max) > 0
    ? Math.max(0, Math.min(1, Number(progressInfo.value) / Number(progressInfo.max)))
    : 0;
  const rawFetuses = Array.isArray(pregnant.fetuses) ? pregnant.fetuses : [];
  const vitLevel = Math.max(1, Math.min(7, Math.round(Number(base.vitalityLevel) || 4)));
  const psyLevel = Math.max(1, Math.min(7, Math.round(Number(base.psyStressLevel) || 4)));

  return {
    drawable: hasHumanFigure(base),
    race: base.race || '人类',
    bloodline: base.bloodline || null,
    derivedType: base.derivedType || null,
    flux: Number(profile.metabolism?.flux) || 0,
    tie: base,
    display,
    pastBulk: Number(base.postpartumBulk) || 0,
    pouch,
    bodySizeValue,
    sigma: getBodySizeSigma(base),
    body: effectiveBody,
    baseline: effectiveBaseline,
    bellySize: getBellySize(profile),
    stage,
    laborPhase: pregnant.laborPhase || null,
    laborEffort: pregnant.laborEffort || 'rest',
    pushFatigue: Number(pregnant.pushFatigue) || 0,
    stageProgress,
    effectiveDays: isPregOrLabor ? Number(pregnant.effectivePregnantDays) || 0 : 0,
    births: (Number(experience.naturalBirthExperience) || 0) + (Number(experience.cesareanExperience) || 0),
    stats: {
      vitality: { value: Number(base.vitality) || 0, cap: VITALITY_CAPS_MAP[vitLevel] || 125 },
      libido: { value: Number(base.libido) || 0, cap: getLibidoCap(stage, profile) },
      stress: { value: Number(base.psyStress) || 0, cap: PSY_STRESS_CAPS_MAP[psyLevel] || 110 },
      uterine: { value: Number(base.uterinePressure) || 0, cap: getUterinePressureCap(stage, profile) },
    },
    needs: needs || { hunger: null, sleep: null, excretion: null, milk: null, odor: null },
    outfit: outfitView || { enabled: false, main: null, accessories: [], wearState: '' },
    fetuses: (isPregOrLabor ? rawFetuses : [])
      .filter((fetus) => fetus && !fetus.pendingImplantation && isFetusKnownToCharacter(fetus))
      .map((fetus) => ({
        embryoId: fetus.embryoId,
        ownAge: Math.max(0, (Number(pregnant.effectivePregnantDays) || 0) - (Number(fetus.conceivedAtDays) || 0)),
        growth: getFetalGrowth(
          Math.max(0, (Number(pregnant.effectivePregnantDays) || 0) - (Number(fetus.conceivedAtDays) || 0)),
          getFetusGrowthShape(profile, fetus),
        ),
        weight: Number(fetus.weight) || 1,
        bulkRatio: getFetalBulkRatioByRace(fetus.race, fetus.bloodline),
        healthRatio: getFetalHealthRatio(fetus),
        canMove: !(Number(fetus.descentStage) >= 0),
        descentStage: Number.isFinite(Number(fetus.descentStage)) ? Number(fetus.descentStage) : null,
        nestedInEmbryoId: fetus.nestedInEmbryoId ?? null,
        nestedReleased: Boolean(fetus.nestedReleased),
        vigor: getFetalDailyActivity(fetus, {
          storyDay: Math.floor(nowMinutes / 1440),
          effectiveDays: Number(pregnant.effectivePregnantDays) || 0,
          stressRatio: (Number(base.psyStress) || 0) / Math.max(1, getPsyStressInitByLevel(base.psyStressLevel) * 2),
        }),
      })),
    womb,
  };
}

/**
 * 格式化描述页的体格、骨架、肌肉与体态摘要行（§1.1 / §1.2 / §6.3）。
 */
export function buildSharedBodySummaryRows(chatState, name) {
  const { baseline, current, delta } = readSharedCurrentBody(chatState, name);
  const frameLabel = getFrameLabel(current.frame);
  const muscleLabel = getMuscleLabel(current.muscle);
  const buildLabel = getBodyBuildTextV183(baseline.build, baseline.muscle);
  const currentBuildLabel = getBodyBuildTextV183(current.build, current.muscle);
  const buildNote = delta.build >= 1
    ? `${buildLabel}（基准 ${Math.round(baseline.build)}；当下 ${currentBuildLabel} ${Math.round(current.build)}）`
    : `${buildLabel}（${Math.round(baseline.build)}）`;
  const bustNote = delta.bust >= 5
    ? `${getCupLabel(baseline.bust)} 罩杯（当下 ${getCupLabel(current.bust)}）`
    : `${getCupLabel(baseline.bust)} 罩杯（${Math.round(baseline.bust)}）`;
  const hipNote = delta.hip >= 2
    ? `${getHipText(baseline.hip)}（当下 ${getHipText(current.hip)}）`
    : `${getHipText(baseline.hip)}（${Math.round(baseline.hip)}）`;
  return [
    ['体格', PHYSIQUE_LABELS[current.physique] || '女体格'],
    ['骨架', `${frameLabel}（${Math.round(current.frame)}）`],
    ['肌肉', `${muscleLabel}（${Math.round(current.muscle)}）`],
    ['体态', buildNote],
    ['胸部', bustNote],
    ['臀部', hipNote],
  ];
}

/**
 * 读取角色统一同形档案（优先调用核心 person.getPersonProfile）。
 */
export function getPersonProfileShared(chatState, name) {
  if (typeof corePerson?.getPersonProfile === 'function') {
    return corePerson.getPersonProfile(chatState, name);
  }
  return resolvePersonIdentity(chatState, name).sharedProfile;
}

/**
 * 以人为单位套用推进倍率与状态（优先调用核心 pace_panel.applyPersonPace，兼容三身份）。
 */
export function applyPersonPaceShared(chatState, name, action, fields = {}) {
  if (typeof corePacePanel.applyPersonPace === 'function') {
    CORE_CALL_HITS.applyPersonPace += 1;
    return corePacePanel.applyPersonPace(chatState, name, action, fields);
  }
  const identity = resolvePersonIdentity(chatState, name);
  const profile = identity.hasEgg
    ? identity.character?.profile
    : (identity.isPureSire ? (chatState.sires[name].profile ||= {}) : null);
  if (!profile) return { ok: false, message: `没有名为 ${name || '（空）'} 的角色。` };
  return corePacePanel.applyPaceAction(profile, action, fields, Math.max(0, Number(chatState?.minutesPassed) || 0));
}

const PACE_DURATION_LABELS = Object.freeze({
  permanent: '长期',
  pregnancy: '到这一胎的产后恢复结束',
  timed: '限时（小时）',
  condition: '到条件满足',
});

function escapePaceHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
}

function renderDebugPaceAxisInputs(prefix, values, { needOnly = false } = {}) {
  const field = (key, label, attributes) => `<label>${label}<input type="number" class="text_pole" data-${prefix}="${key}" ${attributes} step="any" value="${escapePaceHtml(values[key] ?? '')}" /></label>`;
  if (needOnly) {
    return `<div class="bs-bt-pace-grid">
      ${field('need', '需求倍率', `min="0" max="${SPEED_AXIS_MAX.need}" placeholder="1"`)}
    </div>`;
  }
  return `<div class="bs-bt-pace-grid">
      ${field('gestation', '妊娠倍率', `min="0" max="${SPEED_AXIS_MAX.gestation}" placeholder="1"`)}
      ${field('gestationDays', '或：足月要几天', `min="${GESTATION_TARGET_MIN_DAYS}" max="${GESTATION_TARGET_MAX_DAYS}" placeholder="不指定"`)}
      ${field('labor', `${SPEED_AXIS_LABELS.labor}倍率`, `min="0" max="${SPEED_AXIS_MAX.labor}" placeholder="1"`)}
      ${field('need', '需求倍率', `min="0" max="${SPEED_AXIS_MAX.need}" placeholder="1"`)}
    </div>`;
}

/**
 * 渲染变量页「调试」内的「推进倍率与状态」区块（统一折叠卡片样式；纯精方仅开放需求单轴）。
 */
export function renderDebugPaceSection(name, view, { needOnly = false } = {}) {
  if (!view) return '';
  const durationEntries = Object.entries(PACE_DURATION_LABELS).filter(([key]) => !needOnly || key !== 'pregnancy');
  const states = (view.states || []).map((item) => `
      <div class="bs-bt-pace-state">
        <span><b>${escapePaceHtml(item.name)}</b>${item.player ? '（玩家设定）' : ''}　${escapePaceHtml(item.text)}</span>
        <button type="button" class="menu_button" data-pace-edit="${escapePaceHtml(JSON.stringify(item.form))}">编辑</button>
        <button type="button" class="menu_button" data-pace-clear="${escapePaceHtml(item.name)}">解除</button>
      </div>`).join('');
  const summaryHint = needOnly
    ? `目前：需求 ${escapePaceHtml(view.need)}。0 是停住；只改之后的推进，不回算已经过去的时间。`
    : `目前：妊娠 ${escapePaceHtml(view.gestation)}；${SPEED_AXIS_LABELS.labor} ${view.labor}；需求 ${view.need}。三轴互不影响，0 是停住；只改之后的推进，不回算已经过去的时间。`;
  return `
    <div class="bs-bt-track-section bs-bt-holding bs-bt-pace" style="margin-top: 10px;" data-pace-for="${escapePaceHtml(name)}"${needOnly ? ' data-pace-need-only="true"' : ''}>
      <div class="bs-bt-track-section-title">推进倍率与状态</div>
      <div class="bs-bt-track-debug-hint">${summaryHint}</div>
      <div class="bs-bt-pace-heading">个体倍率</div>
      ${renderDebugPaceAxisInputs('pace-own', view.own || {}, { needOnly })}
      <div class="bs-bt-holding-row">
        <button type="button" class="menu_button" data-pace-action="own">套用</button>
        <button type="button" class="menu_button" data-pace-action="reset">重设为 1</button>
      </div>
      <div class="bs-bt-pace-heading">状态</div>
      ${states || '<div class="bs-bt-track-debug-hint">没有生效中的状态。剧情写到加护、诅咒、蛰伏之类时，追踪模型会自己建立；也可以在下面手动加。</div>'}
      <div class="bs-bt-pace-heading">新增或覆写状态</div>
      <div class="bs-bt-holding-row">
        <input type="text" class="text_pole" data-pace-state="name" maxlength="40" placeholder="名称（同名就是覆写）" />
        <input type="text" class="text_pole" data-pace-state="reason" maxlength="200" placeholder="原因或来源" />
      </div>
      ${renderDebugPaceAxisInputs('pace-state', {}, { needOnly })}
      <div class="bs-bt-holding-row">
        <select class="text_pole" data-pace-state="duration" aria-label="期限">${durationEntries.map(([key, label]) => `<option value="${key}">${label}</option>`).join('')}</select>
        <input type="number" class="text_pole" data-pace-state="hours" min="0.01" step="any" placeholder="几小时" hidden />
        <input type="text" class="text_pole" data-pace-state="condition" maxlength="200" placeholder="解除条件" hidden />
        <button type="button" class="menu_button" data-pace-action="state">套用</button>
      </div>
      <div class="bs-bt-track-debug-hint">手动设的状态，追踪模型不能改也不能解除。</div>
    </div>`;
}

export function bindDebugPaceSection(root, { onApply } = {}) {
  if (!root) return;
  const readFields = (panel, prefix) => Object.fromEntries(
    [...panel.querySelectorAll(`[data-${prefix}]`)].map((node) => [node.getAttribute(`data-${prefix}`), String(node.value ?? '').trim()]),
  );
  root.querySelectorAll('[data-pace-for]').forEach((panel) => {
    const name = panel.dataset.paceFor;
    const field = (key) => panel.querySelector(`[data-pace-state="${key}"]`);
    const syncDuration = () => {
      if (field('hours')) field('hours').hidden = field('duration')?.value !== 'timed';
      if (field('condition')) field('condition').hidden = field('duration')?.value !== 'condition';
    };
    field('duration')?.addEventListener('change', syncDuration);
    panel.querySelectorAll('[data-pace-action]').forEach((node) => node.addEventListener('click', () => {
      const action = node.dataset.paceAction;
      onApply?.(name, action, action === 'state' ? readFields(panel, 'pace-state') : action === 'own' ? readFields(panel, 'pace-own') : {});
    }));
    panel.querySelectorAll('[data-pace-clear]').forEach((node) => node.addEventListener('click', () => onApply?.(name, 'clear', { name: node.dataset.paceClear })));
    panel.querySelectorAll('[data-pace-edit]').forEach((node) => node.addEventListener('click', () => {
      for (const [key, value] of Object.entries(JSON.parse(node.dataset.paceEdit))) if (field(key)) field(key).value = value;
      syncDuration();
      field('name')?.focus();
    }));
  });
}
