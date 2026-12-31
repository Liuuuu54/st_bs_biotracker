// 纯精方的共用资料（1.8.3）：sires[name].profile，形状与卵方的 profile 同名同义，只放人人都有的部分——
// 身体数值、活力情压性欲、需求与免疫、需求变速（bio.needSpeedMultiplier、speedStates 的需求轴）、衣柜、日记、认知纪录、心情、成长履历、外观、通知。
// 种族、年龄、体型、在场、描述、天赋、技能仍在精方档案的平面栏位。
// 没有 stage、宫压、周期与妊娠：不替他补虚拟子宫。双身份只有卵方那一份，精方档案没有 profile。
import { createBodyBaseFields, fillPhysiqueFields, getBodyBaseline } from './maternal_body.js';
import { clampLevel, getPsyStressCapByLevel, getPsyStressInitByLevel, getVitalityInitByLevel } from './level_caps.js';
import { normalizeGrowthMinute } from './growth_season.js';
import { createEmptyPsychology, normalizePsychology, resolveDefaultMoodEnabled } from './mood_axes.js';
import { normalizeOutfitState, normalizeWardrobeState } from './wardrobe_config.js';
import { normalizeSkillHistory, normalizeSkillList, normalizeTalentList } from './skill_config.js';
import { normalizeDisplay } from './display_colors.js';
import { mergeNeedSpeedStates, normalizeNeedMultiplier, normalizeNeedSpeedStates } from './speed_states.js';
import { normalizeCognitionRecords, normalizeMateList } from './reproductive.js';

/** 跟着人走、不分身份的 base 栏位；种族、年龄、体型等平面栏位另外搬 */
export const SHARED_BASE_FIELDS = Object.freeze(['physique', 'frame', 'build', 'muscle', 'bust', 'hip', 'vitalityLevel', 'vitality', 'psyStressLevel', 'psyStress', 'libido', 'selfCareLevel', 'bodyChangedAtMinute']);
/** 痛即为爽只管妊娠与分娩，留在卵方那份 */
const SHARED_IMMUNE_FIELDS = Object.freeze(['metabolism', 'lactating']);
const SHARED_PROFILE_FIELDS = Object.freeze(['metabolism', 'wardrobe', 'outfit', 'diary', 'cognitionRecords', 'cognitionSummary', 'psychology', 'skillHistory', 'display', 'needRateCarry']);
const FLAT_FIELDS = Object.freeze(['race', 'bloodline', 'bloodlineSource', 'derivedType', 'age', 'bodySize', 'pouch', 'paternalTie']);
const NEED_KEYS = Object.freeze(['excretion', 'hunger', 'sleep', 'milk', 'odor', 'companionship', 'flux']);
const RUNTIME_KEYS = Object.freeze(['hourCarryMinutes', 'dayCarryMinutes', 'lifestyleWeekCarryMinutes']);

const isPlain = (value) => Boolean(value && typeof value === 'object' && !Array.isArray(value));
const clone = (value) => (value === undefined ? undefined : JSON.parse(JSON.stringify(value)));
const own = (object, key) => (object && Object.hasOwn(object, key) ? object[key] : null);
const readNumber = (value, fallback, max) => {
  if (value === null || value === undefined || value === '' || !Number.isFinite(Number(value))) return fallback;
  return Math.max(0, Math.min(max, Number(value)));
};

/** 新建的纯精方：男体格、需求免疫开、情压一半 */
export function createSireProfile() {
  return normalizeSireProfile({ base: createBodyBaseFields('male'), immune: { metabolism: true }, psychology: createEmptyPsychology() });
}

export function normalizeSireProfile(value) {
  const source = isPlain(value) ? value : {};
  const base = fillPhysiqueFields({ ...(isPlain(source.base) ? source.base : {}) }, 'male');
  const { allocationBias: _a, bustGain: _b, hipGain: _h, ...body } = getBodyBaseline(base);
  const vitalityLevel = clampLevel(base.vitalityLevel);
  const psyStressLevel = clampLevel(base.psyStressLevel);
  const metabolism = isPlain(source.metabolism) ? { ...source.metabolism } : {};
  for (const key of NEED_KEYS) if (!Number.isFinite(Number(metabolism[key]))) metabolism[key] = 0;
  const wardrobe = normalizeWardrobeState(source.wardrobe);
  const summary = isPlain(source.cognitionSummary) ? { ...source.cognitionSummary } : null;
  const needSpeed = normalizeNeedMultiplier(source.bio?.needSpeedMultiplier);
  const speedStates = normalizeNeedSpeedStates(source.speedStates);
  const runtime = Object.fromEntries(RUNTIME_KEYS.map((key) => [key, Number(source.runtime?.[key])]).filter(([, minutes]) => Number.isFinite(minutes) && minutes > 0));
  return {
    base: {
      ...body,
      vitalityLevel,
      vitality: readNumber(base.vitality, getVitalityInitByLevel(vitalityLevel), getVitalityInitByLevel(vitalityLevel)),
      psyStressLevel,
      psyStress: readNumber(base.psyStress, getPsyStressInitByLevel(psyStressLevel), getPsyStressCapByLevel(psyStressLevel)),
      libido: readNumber(base.libido, 0, 100),
      selfCareLevel: ['diligent', 'normal', 'lax', 'enduring'].includes(base.selfCareLevel) ? base.selfCareLevel : 'normal',
      bodyChangedAtMinute: normalizeGrowthMinute(base.bodyChangedAtMinute),
      ...(typeof base.pouch === 'boolean' ? { pouch: base.pouch } : {}),
      // 等叙事导演取用的系统事件（与卵方同名）
      ...(Array.isArray(base.narrativeEvents) && base.narrativeEvents.length ? { narrativeEvents: base.narrativeEvents } : {}),
    },
    metabolism,
    immune: { metabolism: source.immune?.metabolism !== false, ...(typeof source.immune?.lactating === 'boolean' ? { lactating: source.immune.lactating } : {}) },
    ...(needSpeed === null ? {} : { bio: { needSpeedMultiplier: needSpeed } }),
    ...(speedStates.length ? { speedStates } : {}),
    wardrobe,
    outfit: normalizeOutfitState(source.outfit, wardrobe),
    diary: (Array.isArray(source.diary) ? source.diary : []).filter(isPlain),
    cognitionRecords: normalizeCognitionRecords(source.cognitionRecords),
    ...(summary ? { cognitionSummary: summary } : {}),
    psychology: normalizePsychology(source.psychology),
    skillHistory: normalizeSkillHistory(source.skillHistory),
    display: normalizeDisplay(source.display),
    notify: { firstly: String(source.notify?.firstly || ''), secondly: String(source.notify?.secondly || ''), thirdly: String(source.notify?.thirdly || '') },
    ...(isPlain(source.needRateCarry) ? { needRateCarry: source.needRateCarry } : {}),
    ...(isPlain(source.symptomFlavors) ? { symptomFlavors: source.symptomFlavors } : {}),
    ...(Array.isArray(source.reproductiveOperations) ? { reproductiveOperations: source.reproductiveOperations } : {}),
    ...(Object.keys(runtime).length ? { runtime } : {}),
  };
}

/** 纯精方的 profile，没有就补一份；双身份与没有档案回 null */
export function ensureSireProfile(chatState, name) {
  const record = own(chatState?.sires, name);
  if (!record || own(chatState?.characters, name)) return null;
  if (!isPlain(record.profile)) record.profile = createSireProfile();
  return record.profile;
}

/** 旧档、旧快照：纯精方补上共用资料；已有的不动，心情开关照玩家／NPC 规则 */
export function migrateSireProfiles(chatState, { userName = '' } = {}) {
  for (const [name, record] of Object.entries(chatState?.sires || {})) {
    if (!isPlain(record) || own(chatState.characters, name)) continue;
    if (isPlain(record.profile)) record.profile = normalizeSireProfile(record.profile);
    else {
      record.profile = createSireProfile();
      record.profile.psychology.enabled = resolveDefaultMoodEnabled(name, userName);
    }
  }
}

/** 纯精方 → 和卵方同形的角色（副本）：工具与画面照卵方的写法读写。stage 是 null，没有妊娠资料 */
export function buildSireCharacter(name, record) {
  const profile = clone(isPlain(record.profile) ? normalizeSireProfile(record.profile) : createSireProfile());
  const { runtime, ...rest } = profile;
  const flat = Object.fromEntries(FLAT_FIELDS.filter((key) => record[key] !== undefined).map((key) => [key, clone(record[key])]));
  return {
    name,
    initialized: true,
    profile: {
      ...rest,
      base: { ...flat, ...rest.base, stage: null, isHere: record.isHere !== false, sperms: [], ...(record.transforming ? { transforming: clone(record.transforming) } : {}), reproEffects: clone(record.reproEffects) || [] },
      pregnant: { fetuses: [], fetusesCount: 0 },
      experience: { latestSexPartner: record.latestSexPartner || null, emotionalMates: normalizeMateList(record.emotionalMates), marriageMates: normalizeMateList(record.marriageMates) },
      descriptions: { normalDescription: clone(record.descriptions?.normalDescription) || [], pregnantDescription: [] },
      talents: normalizeTalentList(record.talents),
      skills: normalizeSkillList(record.skills),
      children: [],
      bio: rest.bio || {},
      cooldown: {},
      ...(record.envHeat ? { envHeat: record.envHeat, envHeatUntilMinute: record.envHeatUntilMinute } : {}),
      ...(record.derivedTransforms ? { derivedTransforms: clone(record.derivedTransforms) } : {}),
    },
    runtime: runtime || {},
  };
}

/** 把上面那份写回精方档案；只收纯精方会有的栏位，种族、年龄、剑与存量不从这里改 */
export function writeSireCharacter(record, character) {
  const profile = character.profile;
  record.profile = normalizeSireProfile({ ...profile, runtime: character.runtime });
  record.descriptions = { normalDescription: profile.descriptions?.normalDescription || [] };
  record.talents = normalizeTalentList(profile.talents);
  record.skills = normalizeSkillList(profile.skills);
  record.bodySize = profile.base?.bodySize ?? null;
  record.isHere = profile.base?.isHere !== false;
}

/** 从一份 profile（卵方或精方）取出人人都有的部分 */
export function pickSharedProfile(profile, runtime = null) {
  return clone({
    base: Object.fromEntries([...SHARED_BASE_FIELDS, 'pouch'].filter((key) => profile?.base?.[key] !== undefined).map((key) => [key, profile.base[key]])),
    immune: Object.fromEntries(SHARED_IMMUNE_FIELDS.filter((key) => profile?.immune?.[key] !== undefined).map((key) => [key, profile.immune[key]])),
    ...Object.fromEntries(SHARED_PROFILE_FIELDS.filter((key) => profile?.[key] !== undefined).map((key) => [key, profile[key]])),
    ...(profile?.bio?.needSpeedMultiplier !== undefined ? { bio: { needSpeedMultiplier: profile.bio.needSpeedMultiplier } } : {}),
    ...(profile?.speedStates !== undefined ? { speedStates: profile.speedStates } : {}),
    ...(runtime ? { runtime } : {}),
  });
}

/** 卵方那份换上这个人已有的共用资料：补登卵方、长出子宫时用。只盖共用部分，不碰周期与妊娠 */
export function applySharedProfile(character, shared) {
  const { profile } = character;
  const part = pickSharedProfile(shared);
  Object.assign(profile.base ||= {}, part.base);
  profile.immune = { ...(profile.immune || {}), ...part.immune };
  for (const key of SHARED_PROFILE_FIELDS) {
    if (part[key] !== undefined) profile[key] = part[key];
    else if (key === 'cognitionSummary' || key === 'needRateCarry') delete profile[key];
  }
  // 需求变速：他那份没有就是 1 或已解除，卵方旧的不留；妊娠、分娩两轴不动
  profile.bio = { ...(profile.bio || {}), ...part.bio };
  if (!part.bio) delete profile.bio.needSpeedMultiplier;
  const speedStates = mergeNeedSpeedStates(profile.speedStates, part.speedStates);
  if (speedStates.length) profile.speedStates = speedStates;
  else delete profile.speedStates;
  if (shared.runtime) character.runtime = { ...(character.runtime || {}), ...clone(shared.runtime) };
}
