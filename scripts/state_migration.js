import { adoptLegacyPouchCare } from './pouch_care.js';
import { getPresetSkillBody } from './skill_config.js';
import { normalizeFetalHealthFields } from './fetal_health.js';
import { normalizeDisplay } from './display_colors.js';
import { ensureBodyBaseFields, fillPhysiqueFields } from './maternal_body.js';
import { normalizeGrowthMinute } from './growth_season.js';
import { migratePsychology } from './mood_axes.js';
import { normalizeExperience, psychologySide } from './reproductive.js';
import { DESCRIPTION_FIELDS, normalizeDescriptionList } from './descriptions.js';
import {
  RACE_PHYSIOLOGY_PROFILES,
  canonicalizeRaceDescriptor,
  canonicalizeRaceName,
  computePostpartumRecoveryDays,
  getRaceComponents,
  getBloodlineInfo,
  getRacePhysiologyOverride,
  getRacePhysiologyProfile,
  getRecoveryCoefficientByRace,
  getWeightedRaceParts,
  pickDominantRaceName,
} from './race_config.js';
import { MENSTRUAL_STAGE_DAYS } from './stage_config.js';
import { eggQualityFromVitalityLevel, normalizeEggQuality } from './egg_quality.js';
import { enablePooledConception } from './pooled_reproduction.js';
import { reconcileNourishment } from './nourishment.js';
import { migrateGestationFluid } from './gestation_pools.js';
import { createEggId, getEggCare, hasEggTiming, isHatchableEgg, isSexSetByHeat, settleLegacyEgg, startEggTiming } from './egg_incubation.js';
import { getActiveCalendar } from './calendar.js';
import { getDormantEmbryos } from './diapause.js';
import { normalizeTransientOutfitItems, normalizeWardrobeItem } from './wardrobe_config.js';

/**
 * 聊天存档结构版本。1.0.0～1.0.5 的存档没有这个栏位，视为 1。
 * 升版时在这里加一段 v(n) → v(n+1) 的角色迁移，并让 CHAT_STATE_SCHEMA_VERSION 跟着加一。
 */
export const CHAT_STATE_SCHEMA_VERSION = 29;

/**
 * 1.0.6 之前的内置承载耐受。那时产后恢复天数除以承载耐受，
 * 卵生、不定型、胎转卵生的耐受被灌高来抵消胚型系数；1.0.6 起恢复期与耐受解绑，内置值改回原意。
 * 迁移只认这份旧表：角色的耐受仍等于旧内置值，才视为「没被自订过」而换成新内置值。
 */
const LEGACY_BREED_TOLERANCE_V1 = Object.freeze({
  人类: 1, 精灵: 0.33, 兽耳族: 3, 怪兽类: 3, 袋兽族: 0.01, 哥布林: 1, 兽人: 2, 矮人: 1, 半身人: 2,
  半人马: 0.5, 巨人: 1, 媚魔: 3, 雪族: 0.8, 夜叉: 0.8, 妖狐: 0.5, 貓又: 1.5, 月兔族: 2.5, 杜拉罕: 3,
  鸟人: 1, 怪鸟类: 2, 植物亚人: 1, 社会虫族: 4, 蜥蜴人: 2.5, 触手怪: 5, 妖精: 1, 真菌亚人: 1,
  海蛞蝓族: 0.25, 龟族: 0.8, 甲壳族: 1.6, 宝箱怪: 3.6, 阿拉克涅: 4, 百足姬: 4, 天狗: 1.5, 深潜者: 3,
  狗头人: 1.2, 人鱼: 0.75, 鱼人: 1, 怪鱼类: 2, 海妖: 0.3, 独居虫族: 1, 蛇人: 2, 蛙人: 1, 眼魔: 0.75,
  水母族: 0.5, 海马族: 0.4, 河童: 1.5, 梅杜莎: 1, 西方龙: 10, 东方龙: 1 / 3, 狮鹫族: 9, 天使: 7, 恶魔: 7,
  奇美拉: 12, 麒麟: 0.8, 凤凰: 0.5, 白泽: 0.4, 独角兽: 8, 空鲸: 10, 星繭族: 1, 修格斯: 12, 史萊姆: 8,
  石像鬼: 4, 烛灵: 2, 人偶: 2, 心魇: 0.8, 夢魔: 3, 宝石人: 2, 奈米丛族: 6, 元素灵: 5, 灯神: 6, 影魔: 5,
  活体铠甲: 2, 伪人: 2,
});
const LEGACY_BREED_TOLERANCE_BY_NAME = Object.freeze(Object.fromEntries(
  Object.entries(LEGACY_BREED_TOLERANCE_V1).map(([race, value]) => [canonicalizeRaceName(race), value]),
));

function clamp(value, min, max, fallback) {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, num));
}

function isClose(a, b) {
  return Number.isFinite(Number(a)) && Math.abs(Number(a) - Number(b)) < 1e-6;
}

/** 混血与注册时一样取各成分算术平均；有成分不在旧表里就不动（多半是自订种族） */
function averageTolerance(race, table) {
  const parts = getRaceComponents(race);
  if (parts.length === 0) return null;
  const values = parts.map((part) => table(part));
  if (values.some((value) => !Number.isFinite(value))) return null;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function getToleranceCountModifier(fetusCount) {
  return Math.max(0.6, 1 - ((Math.max(1, fetusCount) - 1) * 0.04));
}

/**
 * v1 → v2：
 * 1. 承载耐受仍是旧内置值的，换成新内置值（怀孕中连胎数修正一起重算）；自订过的不动。
 * 2. 产后恢复天数不再存在孕期快照里；不在产后恢复的角色按新公式（单胎）重算，
 *    正在产后恢复的保留原天数，不打断进行中的恢复。
 */
function migrateCharacterV1ToV2(character) {
  const profile = character?.profile;
  if (!profile || typeof profile !== 'object') return;
  const base = profile.base || {};
  const bio = profile.bio && typeof profile.bio === 'object' ? profile.bio : (profile.bio = {});
  const fetusCount = Array.isArray(profile.pregnant?.fetuses) ? profile.pregnant.fetuses.length : 0;
  const originalBio = character.runtime?.originalPregnancyBio;

  const legacy = averageTolerance(base.race, (part) => Number(LEGACY_BREED_TOLERANCE_BY_NAME[part]));
  const next = averageTolerance(base.race, (part) => Number(RACE_PHYSIOLOGY_PROFILES[part]?.breedTolerance));
  if (legacy !== null && next !== null && !isClose(legacy, next)) {
    const modifier = getToleranceCountModifier(fetusCount);
    if (originalBio && (isClose(originalBio.breedTolerance, legacy) || isClose(originalBio.breedTolerance, clamp(legacy, 0.1, 100, legacy)))) {
      originalBio.breedTolerance = clamp(next, 0.1, 100, 1);
      bio.breedTolerance = fetusCount > 0 ? clamp(originalBio.breedTolerance * modifier, 0.1, 100, 1) : originalBio.breedTolerance;
    } else if (!originalBio && isClose(bio.breedTolerance, legacy)) {
      bio.breedTolerance = next;
    } else if (!originalBio && fetusCount > 0 && isClose(bio.breedTolerance, clamp(legacy * modifier, 0.1, 100, legacy))) {
      // 孕中但孕期快照已丢失（例如从楼层快照还原）：耐受停在「旧值 × 胎数修正」
      bio.breedTolerance = clamp(next * modifier, 0.1, 100, 1);
    }
  }

  if (originalBio) delete originalBio.recoveryDays;
  if (String(base.stage || '') !== '产后恢复') {
    const experience = profile.experience || {};
    bio.recoveryDays = computePostpartumRecoveryDays({
      recoveryCoefficient: getRecoveryCoefficientByRace(base.race),
      vitalityLevel: base.vitalityLevel,
      priorBirths: clamp(experience.naturalBirthExperience, 0, 999, 0) + clamp(experience.surgicalBirthExperience, 0, 999, 0),
      fetusCount: 1,
    });
  }
}

/**
 * v2 → v3（1.0.7 延产）：补上延产次数、本次延产到期日与子宫乏力级数。
 * 旧存档不可能处在延产期，一律从「没延产过、没有乏力」开始。
 */
function migrateCharacterV2ToV3(character) {
  const profile = character?.profile;
  if (!profile || typeof profile !== 'object') return;
  const pregnant = profile.pregnant && typeof profile.pregnant === 'object' ? profile.pregnant : (profile.pregnant = {});
  const base = profile.base && typeof profile.base === 'object' ? profile.base : (profile.base = {});
  if (!Number.isInteger(pregnant.extensionCount)) pregnant.extensionCount = 0;
  if (pregnant.extensionUntilDays === undefined) pregnant.extensionUntilDays = null;
  if (!Number.isFinite(Number(base.uterineAtony))) base.uterineAtony = 0;
}

function migrateCharacterV3ToV4(character) {
  const profile = character?.profile;
  if (!profile || profile.reproductiveMigration?.version === 4) return;
  const old = JSON.parse(JSON.stringify({ experience: profile.experience || {}, psychology: profile.psychology || {} }));
  profile.reproductiveMigration = { version: 4, original: old };
  const e = profile.experience || {};
  profile.experience = normalizeExperience({ ...e,
    emotionalMates: e.emotionalMates ?? (e.emotionalMate ? [e.emotionalMate] : []),
    marriageMates: e.marriageMates ?? (e.marriageMate ? [e.marriageMate] : []),
    abortionExperience: e.abortionExperience ?? 0,
  });
  profile.cognitionRecords = profile.cognitionRecords || [];
  const psy = profile.psychology || {};
  const enabled = Object.keys(psy.stageProfiles || {}).length > 0;
  const side = psychologySide(profile.base?.stage);
  psy.enabled = enabled;
  psy.activeSide = side;
  for (const group of ['mens', 'preg']) {
    for (const key of ['isChaste', 'hasContraception', 'knowsFatherSource', 'hasProfessionalPrenatalCare']) delete psy[group]?.[key];
  }
  delete psy.preg?.cognition_value;
  delete psy.preg?.cognition_interpret;
  if (psy.stageProfiles) delete psy.stageProfiles.preg;
  if (enabled && side === 'preg') {
    psy.preg = { confidence_value: 50, bonding_value: 50, stance_value: 50 };
    delete psy.stageProfiles?.mens;
  } else psy.preg = {};
  profile.psychology = psy;
  for (const child of (profile.children || [])) if (child.selectedFather === undefined) child.selectedFather = null;
}

export function normalizeCharacterBloodlines(character) {
  const profile = character?.profile;
  if (!profile || typeof profile !== 'object') return;
  const list = (value) => Array.isArray(value) ? value : [];
  const records = [profile.base, ...list(profile.base?.sperms), ...list(profile.base?.spermContacts),
    ...list(profile.pregnant?.fetuses), ...list(profile.children)];
  const seen = new Set();
  for (const record of records) {
    if (!record || typeof record !== 'object' || seen.has(record)) continue;
    seen.add(record);
    records.push(...list(record.contactEmbryos));
    if (!record.race) continue;
    Object.assign(record, getBloodlineInfo(record.race, record.bloodline, record.bloodlineSource));
    if (record.fatherRace) {
      const father = getBloodlineInfo(record.fatherRace, record.fatherBloodline, record.fatherBloodlineSource);
      record.fatherBloodline = father.bloodline;
      record.fatherBloodlineSource = father.bloodlineSource;
    }
  }
}

/**
 * v6 → v7（1.1.4 改名）：把存下的种族字串与血统比例的键换成新名（百足姬→百足氏等，见 RACE_RENAMES），
 * 繁体或混写的内置名称一并收敛成规范字形。只认栏位名：race、*Race 是种族字串，bloodline、*Bloodline 是比例表；
 * 名字与人物（fathers、provider 等）不动。查不到的自订种族原样保留。
 */
function isRaceKey(key) {
  return key === 'race' || /^[a-z]+Race$/.test(key);
}

function isBloodlineKey(key) {
  return key === 'bloodline' || /^[a-z]+Bloodline$/.test(key);
}

function renameBloodlineKeys(bloodline) {
  const result = {};
  for (const [name, value] of Object.entries(bloodline)) {
    const key = canonicalizeRaceName(name);
    result[key] = typeof value === 'number' && typeof result[key] === 'number' ? result[key] + value : value;
  }
  return result;
}

function renameRacesDeep(node, seen = new Set()) {
  if (!node || typeof node !== 'object' || seen.has(node)) return;
  seen.add(node);
  if (Array.isArray(node)) {
    for (const item of node) renameRacesDeep(item, seen);
    return;
  }
  for (const [key, value] of Object.entries(node)) {
    if (typeof value === 'string' && isRaceKey(key)) node[key] = canonicalizeRaceDescriptor(value);
    else if (value && typeof value === 'object' && !Array.isArray(value) && isBloodlineKey(key)) node[key] = renameBloodlineKeys(value);
    else renameRacesDeep(value, seen);
  }
}

function migrateCharacterV6ToV7(character) {
  renameRacesDeep(character);
}

/**
 * v9 → v10（1.2.1 改名）：植物族→怪植类、真菌族→怪菌类、社会虫族→群居虫人、独居虫族→独居虫人，
 * 做法与 v6 → v7 相同。精方档案不在角色里，由 state.js 另外对 sires 呼叫 renameStoredRaces。
 */
export function renameStoredRaces(node) {
  renameRacesDeep(node);
}

/**
 * 1.1.5：描述从「字段名|内容;;」字串改成 [{ name, value, updatedAt }]。
 * 切不出字段名的段落整段收进「未分类」；updatedAt 记为迁移当下的系统时钟，免得一升级就全部被点名。
 */
function migrateCharacterV7ToV8(character, { minutesPassed = 0 } = {}) {
  const profile = character?.profile;
  if (!profile || typeof profile !== 'object') return;
  const descriptions = profile.descriptions && typeof profile.descriptions === 'object' && !Array.isArray(profile.descriptions)
    ? profile.descriptions
    : {};
  profile.descriptions = Object.fromEntries(DESCRIPTION_FIELDS.map((field) => [field, normalizeDescriptionList(descriptions[field], minutesPassed)]));
}

/**
 * 1.2.3 以前的内置经期倍率：这些物种改成「活动周期＋乏情」（长周期、季节性繁殖），
 * 倍率可能不变（妖狐 1 → 1 加乏情）。只列有改动的物种，其余物种没有乏情、每季一轮。
 */
const LEGACY_MENSTRUAL_RATIO_V10 = Object.freeze({
  天使: 13, 恶魔: 13, 西方龙: 4, 东方龙: 4, 狮鹫: 3.5,
  精灵: 3, 卓尔: 3, 妖精: 3, 甲壳族: 3, 斯芬克斯: 3, 空鲸: 3, 宝石人: 3, 羽蛇: 3,
  兽耳族: 0.75, 米诺陶族: 0.75, 萨堤尔族: 0.75, 月兔: 0.5, 妖狐: 1, 化狸: 0.75, 镰鼬: 0.75, 赛尔克族: 1, 鲛人: 1, 蛇人: 1, 龟族: 2, 华根蕴果: 1.5,
  半人马: 1, 独角兽: 1.5, 天马: 1.5, 半人鹿: 1.25, 貓又: 0.75, 地狱犬: 1.5,
  鸟族: 1, 天狗: 1, 赛壬: 1, 爱那温: 1, 蜥蜴人: 0.75, 鱼人: 2, 蝾螈族: 1, 蛙族: 0.5, 海马族: 1.5, 绒虫族: 1.5,
  巨人: 2, 杜拉罕: 2, 魔族: 2, 海德拉: 2, 修格斯: 2, 眼魔: 2,
  麒麟: 1.75, 凤凰: 1.75, 白泽: 1.75, 米戈: 1.5, 深潜者: 1.5, 星繭族: 1.5, 灯神: 1.5, 梅杜莎: 1.5,
});

/** 旧表照旧名写；族表改名后也要查得到，所以一律用现在的正式名当键 */
const byCurrentName = (table) => Object.freeze(Object.fromEntries(Object.entries(table).map(([race, value]) => [canonicalizeRaceName(race), value])));
const LEGACY_MENSTRUAL_RATIO_BY_NAME = byCurrentName(LEGACY_MENSTRUAL_RATIO_V10);

/** 按血统加权内置值；有成分不是内置物种（自订或未收录）就回 null，不动 */
function weightedBuiltinValue(parts, valueOf) {
  if (parts.length === 0 || parts.some((part) => !RACE_PHYSIOLOGY_PROFILES[part.name])) return null;
  const total = parts.reduce((sum, part) => sum + part.weight, 0);
  if (!(total > 0)) return null;
  return parts.reduce((sum, part) => sum + part.weight * valueOf(part.name), 0) / total;
}

/**
 * v10 → v11（1.2.3 乏情期）：经期倍率仍等于旧内置值的角色，换成新倍率、乏情天数与每季轮数；百科或手动改过的不动。
 * 正在活动周期某一期中间的，已过天数按新旧倍率等比缩放，免得一迁移就跳过整段经期。
 */
function migrateCharacterV10ToV11(character) {
  const profile = character?.profile;
  if (!profile || typeof profile !== 'object') return;
  const base = profile.base || {};
  const bio = profile.bio && typeof profile.bio === 'object' ? profile.bio : null;
  if (!bio) return;
  const parts = getWeightedRaceParts(base.race, base.bloodline);
  if (!parts.some((part) => LEGACY_MENSTRUAL_RATIO_BY_NAME[part.name])) return;
  const legacy = weightedBuiltinValue(parts, (name) => LEGACY_MENSTRUAL_RATIO_BY_NAME[name] ?? RACE_PHYSIOLOGY_PROFILES[name].menstrualLengthRatio);
  const nextRatio = weightedBuiltinValue(parts, (name) => RACE_PHYSIOLOGY_PROFILES[name].menstrualLengthRatio);
  const nextDormancy = weightedBuiltinValue(parts, (name) => Number(RACE_PHYSIOLOGY_PROFILES[name].dormancyDays) || 0);
  const nextSeasonCycles = weightedBuiltinValue(parts, (name) => Number(RACE_PHYSIOLOGY_PROFILES[name].seasonCycles) || 1);
  if (legacy === null || nextRatio === null || !isClose(bio.menstrualLengthRatio, legacy)) return;
  if (MENSTRUAL_STAGE_DAYS[String(base.stage || '')]) {
    base.days = clamp(base.days, 0, 9999, 0) * (nextRatio / legacy);
  }
  bio.menstrualLengthRatio = nextRatio;
  bio.dormancyDays = nextDormancy;
  bio.seasonCycles = nextSeasonCycles;
}

/**
 * v12 → v13（1.3.0 胎儿健康）：每周归零的供养池换成持续的健康量表（上限 100、当前值 = 50 ＋ 池换算），
 * 胎儿事件堆从空开始，母胎互动的冷却丢掉。
 */
function migrateCharacterV12ToV13(character) {
  const profile = character?.profile;
  if (!profile || typeof profile !== 'object') return;
  const pregnant = profile.pregnant;
  if (pregnant && typeof pregnant === 'object') {
    for (const fetus of Array.isArray(pregnant.fetuses) ? pregnant.fetuses : []) normalizeFetalHealthFields(fetus);
    if (!Array.isArray(pregnant.fetalEvents)) pregnant.fetalEvents = [];
  }
  if (profile.cooldown && typeof profile.cooldown === 'object') delete profile.cooldown.maternalFetalInteractionUsed;
}

/**
 * v13 → v14：妊娠侧心理「接纳与联结」（bonding）改成「接受度」（acceptance）：只看想不想要这次怀孕，
 * 和胎儿之间的感情交给胎儿亲和度；改名也免得和胎儿事件的 bonding（母胎亲近）撞名。
 * 数值、解释与这个角色专属的阶段解释照搬，认知纪录上记的心理变化一并改名；旧心理工具的冷却丢掉。
 */
function migrateCharacterV13ToV14(character) {
  const profile = character?.profile;
  const psy = profile?.psychology;
  // 楼层快照存的是相对预设角色的差异，还原时以新版预设为底：新的键已经是空值（null 或 ''），旧值仍要搬过去
  const rename = (group, from, to) => {
    if (!group || typeof group !== 'object' || !Object.hasOwn(group, from)) return;
    if (group[to] === undefined || group[to] === null || group[to] === '') group[to] = group[from];
    delete group[from];
  };
  if (psy && typeof psy === 'object') {
    rename(psy.preg, 'bonding_value', 'acceptance_value');
    rename(psy.preg, 'bonding_interpret', 'acceptance_interpret');
    rename(psy.stageProfiles?.preg, 'bonding', 'acceptance');
  }
  for (const record of Array.isArray(profile?.cognitionRecords) ? profile.cognitionRecords : []) rename(record?.psychology, 'bonding', 'acceptance');
  // 心理改随认知纪录变化，旧心理工具的每故事小时冷却不再使用
  if (profile?.cooldown && typeof profile.cooldown === 'object') delete profile.cooldown.psychologyUpdateUsed;
}

/**
 * v14 → v15（1.3.1 母胎分配与孕期身体）：补身体基准与倾向（体重 50、胸 40、臀 50；母体倾向与胸臀增长倾向
 * 按名字固定抽样，主档与楼层快照一致）；进行中、已着床但没设产前护理的妊娠补「一般」，
 * 维持 1.3.0 的行为（1.3.1 起没设定时当「未察觉」）。
 */
function migrateCharacterV14ToV15(character) {
  // 海妖改名斯库拉（RACE_RENAMES）：种族字串与血统比例的键一并换新名
  renameRacesDeep(character);
  const profile = character?.profile;
  if (!profile || typeof profile !== 'object') return;
  if (profile.base && typeof profile.base === 'object') ensureBodyBaseFields(profile.base, character?.name, { force: true });
  const pregnant = profile.pregnant;
  const fetuses = Array.isArray(pregnant?.fetuses) ? pregnant.fetuses : [];
  if (pregnant && typeof pregnant === 'object' && !pregnant.prenatalCare && fetuses.some((fetus) => fetus && !fetus.pendingImplantation)) {
    pregnant.prenatalCare = 'normal';
    // 只是补预设，不是她知道怀孕的证据（v26 推认知时跳过）
    pregnant.prenatalCareAssumed = true;
  }
}

/** v15 → v16（1.4.1）：怪菌类改名怪蕈类（RACE_RENAMES），种族字串与血统比例的键一并换新名 */
function migrateCharacterV15ToV16(character) {
  renameRacesDeep(character);
}

/**
 * v16 → v17（1.4.2 出生纪录）：旧孩子没有 birth，从孕期摘要补得到的出生健康；其余（生产方式、孕周、并发症）当作没有纪录。
 * 孕期 log、精方技能、痛即为爽都是新栏位，缺了照预设，不必补。
 */
function migrateCharacterV16ToV17(character) {
  for (const child of Array.isArray(character?.profile?.children) ? character.profile.children : []) {
    if (!child || typeof child !== 'object' || child.birth) continue;
    const ratio = Number(child.prenatalSummary?.birthHealthRatio);
    if (Number.isFinite(ratio)) child.birth = { healthRatio: ratio };
  }
}

/** v17 → v18（1.4.3 显示外观）：每个角色补上 profile.display（肤色、乳头色、乳晕大小、肚脐、妊娠纹，null 照预设） */
function migrateCharacterV17ToV18(character) {
  if (!character?.profile || typeof character.profile !== 'object') return;
  character.profile.display = normalizeDisplay(character.profile.display);
}

/**
 * v18 → v19（1.5.3 卵子品质）：个人基准照活力等级换算（1 → 0.5 … 4 → 1 … 7 → 1.6），
 * 这一轮的卵照基准，周期长度系数 1（下一次开新一轮才真的掷）
 */
function migrateCharacterV18ToV19(character) {
  const base = character?.profile?.base;
  if (!base || typeof base !== 'object') return;
  if (!Number.isFinite(Number(base.eggQuality))) base.eggQuality = eggQualityFromVitalityLevel(base.vitalityLevel ?? 4);
  base.eggQuality = normalizeEggQuality(base.eggQuality);
  if (!Number.isFinite(Number(base.cycleEggQuality))) base.cycleEggQuality = base.eggQuality;
  if (!Number.isFinite(Number(base.cycleLengthFactor))) base.cycleLengthFactor = 1;
}

/**
 * v19 → v20（1.6.1）：混合池成为唯一的受孕模型。每个角色从这一刻起接上共池：
 * 现有残精转成接触、现有的卵各抽固定门槛；不补算过去，已有胎儿不动。
 * 种子照「角色名＋系统时钟」定下，同一时刻的楼层快照迁出来是同一个池。
 */
function migrateCharacterV19ToV20(character, context = {}) {
  const base = character?.profile?.base;
  if (!base || typeof base !== 'object') return;
  const minutes = Math.max(0, Number(context.minutesPassed) || 0);
  enablePooledConception(base, minutes, { seed: `${String(character?.name || '')}@${minutes}` });
}

/**
 * v20 → v21（1.6.2 叙事导演）：补上自理档位（预设「一般」：需求到「高」就在镜头外自己处理）。
 * 孕期不再压缩尿池容量：两池的容量每次同步都重算，这里不必动；
 * 旧的胎儿事件没有 origin，一律当作剧情事件；产前护理的键不变（档位改管镜头外事件的频率）。
 */
function migrateCharacterV20ToV21(character) {
  const base = character?.profile?.base;
  if (!base || typeof base !== 'object') return;
  if (!['diligent', 'normal', 'lax', 'enduring'].includes(base.selfCareLevel)) base.selfCareLevel = 'normal';
}

/**
 * v21 → v22（1.7.0 供养器官层）：怀孕中的角色照胚型补 pregnant.nutrients[]，胎儿补 nutrientId；
 * 同卵组一律照分裂树补一次器官与 sacId（不再整组共用一个胎囊）；共用器官的 supplyShare 平分，
 * 单胎省略；linkEfficiency 省略（＝1）；weightAtConception 用目前胎重。胎盘位置照每胎的决定性种子掷，
 * 楼层快照各自迁移也得到同一个位置。正在第二、三产程的已生胎儿无从得知，等它照新规则补不回来，不补。
 */
function migrateCharacterV21ToV22(character) {
  const profile = character?.profile;
  if (!profile?.pregnant || typeof profile.pregnant !== 'object') return;
  reconcileNourishment(profile);
}

/** v22 → v23（1.7.4 151 族改名）：心魇→图帕、华根蕴桃→华根蕴果、熊人族→乌尔萨、鼠人→啮齿族、夺心魔→触手怪 */
function migrateCharacterV22ToV23(character) {
  renameRacesDeep(character);
}

/** v23 → v24（三巨兽改名）：比蒙族→洪兽族、雷鸟→穹鹏族、利维亚桑族→渊蛟族 */
function migrateCharacterV23ToV24(character) {
  renameRacesDeep(character);
}

/** v24 → v25（1.7.5 孕液）：补宫颈封闭度与逐胎液量（缺值按 N、已破 0.3N 估，合法 0 照留），不发事件 */
function migrateCharacterV24ToV25(character) {
  if (character?.profile) migrateGestationFluid(character.profile);
}

/** 1.7.6 以前「扩容」的症状编号换到哪里：意思没变的沿用旧风味，其余（储奶、极性容量）作废 */
const EXPANSION_SYMPTOM_IDS = Object.freeze({
  'expansion:food': 'somatic:cravingFood', 'expansion:thirst': 'somatic:cravingDrink', 'expansion:stool': 'somatic:gasBloat',
  'expansion:sleep': 'boon:sleep', 'expansion:odor': 'boon:odor', 'expansion:companionship': 'boon:companionship',
});
const NEED_VALUE_KEYS = Object.freeze(['excretion', 'hunger', 'urine', 'stool', 'food', 'thirst', 'sleep', 'milk', 'odor', 'companionship',
  'excretionCap', 'hungerCap', 'excretionSynced', 'hungerSynced']);

/**
 * 1.7.6 怪鱼类由卵胎生改为卵生：已经怀上的（含未着床、滞育的胚胎）照旧怀完——胚型、生长型（even）与
 * 母体的子宫乳适应都照受孕当时；孕速本来就没变。使用者自订过怪鱼类胚型或生长型的，照自订的走。
 */
function keepOvoviviFish(profile) {
  const race = '怪鱼类';
  const override = getRacePhysiologyOverride(race);
  if (override?.embryoType) return;
  const base = profile.base || {};
  const motherIsFish = pickDominantRaceName(base.race || '人类', base.bloodline || null) === race;
  const fetuses = [...(Array.isArray(profile.pregnant?.fetuses) ? profile.pregnant.fetuses : []),
    ...(Array.isArray(base.dormantEmbryos) ? base.dormantEmbryos : []).map((item) => item?.fetus)];
  for (const fetus of fetuses) {
    if (!fetus || typeof fetus !== 'object') continue;
    if (motherIsFish) fetus.keptMotherOvovivi = true;
    if (pickDominantRaceName(fetus.race, fetus.bloodline, base.race || null, base.bloodline || null, fetus) !== race) continue;
    if (!fetus.embryoType) fetus.embryoType = '卵胎生';
    if (!override?.fetalGrowthShape) fetus.keptGrowthShape = 'even';
  }
}

/**
 * 1.7.6 知孕与护理分开：旧档有明确护理档位（只有她知道怀孕才会给）推成 convinced，档位留作方针；
 * 未察觉、没设定或系统补的预设都没有证据，认知保持未知，不补问模型。
 */
function migratePregnancyBelief(profile) {
  const pregnant = profile.pregnant;
  if (!pregnant || typeof pregnant !== 'object') return;
  const care = pregnant.prenatalCare;
  const assumed = pregnant.prenatalCareAssumed === true;
  delete pregnant.prenatalCareAssumed;
  if (care === 'unaware') delete pregnant.prenatalCare;
  else if (care && !assumed && !profile.belief) profile.belief = { pregnancyBelief: 'convinced' };
}

/** v25 → v26（1.7.6 妊娠增益取代扩容、保留怀孕中的怪鱼类）：清掉 pregnant.expansion，超过 150 的需求夹回 150，症状风味与导演记号换编号 */
function migrateCharacterV25ToV26(character) {
  const profile = character?.profile;
  if (!profile || typeof profile !== 'object') return;
  keepOvoviviFish(profile);
  const { pregnant, metabolism, base } = profile;
  migratePregnancyBelief(profile);
  if (pregnant && typeof pregnant === 'object') {
    delete pregnant.expansion;
    if (pregnant.boons === undefined) pregnant.boons = null;
  }
  if (metabolism && typeof metabolism === 'object') {
    for (const key of NEED_VALUE_KEYS) if (Number(metabolism[key]) > 150) metabolism[key] = 150;
    if (Math.abs(Number(metabolism.flux)) > 150) metabolism.flux = Math.sign(Number(metabolism.flux)) * 150;
  }
  for (const flavors of [profile.symptomFlavors, profile.symptomFlavorCarryover]) {
    if (!flavors || typeof flavors !== 'object') continue;
    for (const id of Object.keys(flavors).filter((item) => item.startsWith('expansion:'))) {
      const next = EXPANSION_SYMPTOM_IDS[id];
      if (next && !flavors[next]) flavors[next] = flavors[id];
      delete flavors[id];
    }
  }
  const renameIds = (list) => [...new Set(list.map((id) => (String(id).startsWith('expansion:') ? EXPANSION_SYMPTOM_IDS[id] : id)).filter(Boolean))];
  for (const [holder, key] of [[base?.bodyCueSnapshot, 'symptoms'], [base?.bodyCueSnapshot, 'symptomsSeen'], [base?.bodyCueHeld, 'ids']]) {
    if (Array.isArray(holder?.[key])) holder[key] = renameIds(holder[key]);
  }
}

/** v27 以前 41 个卵生族的内置孕速，只给进行中的旧妊娠与母体旧值比对用 */
export const V26_EGG_SPEEDS = Object.freeze({
  原兽族: 5, 鸟族: 2, 怪鸟类: 10, 仙鹤: 0.8, 夜枭: 1.5, 鸡蛇族: 2,
  赛壬: 1.25, 怪植类: 2.5, 爱那温: 2, 群居虫人: 2.5, 怪虫类: 10, 沙虫族: 3,
  蜥蜴人: 1.25, 怪爬虫类: 2, 恐龙族: 0.8, 触手怪: 5, 蜻蛉族: 3.5, 怪蕈类: 3,
  玛坦戈: 3, 米戈: 1, 海蛞蝓族: 3.3, 龟族: 0.625, 甲壳族: 1.6, 宝箱怪: 1.67,
  阿拉克涅: 2, 百足氏: 2, 天狗: 1, 深潜者: 1, 拜亚基: 1.6, 修格斯: 1,
  狗头人: 2.5, 陆行鸟: 1.6, 企鹅族: 1.4, 禾灵: 2.2, 脉望: 2.5, 杜鹃族: 3.8,
  穹鹏族: 0.9, 怪鱼类: 4, 飞棍: 8, 蜂鸟: 3.5, 独居虫人: 4,
});

const V26_EGG_SPEED_BY_NAME = byCurrentName(V26_EGG_SPEEDS);

/** 1.8.2 修格斯与伊斯族交换胚型之前（v27）的内置值；逐版升级时 v26 → v27 也要用这份当「调速之后」 */
const V27_SWAPPED_RACES = Object.freeze({
  修格斯: { embryoType: '卵生', gestationSpeciesSpeed: 2 },
  伊斯族: { embryoType: '不定型', gestationSpeciesSpeed: 0.6 },
});
const V27_SWAPPED_SPEEDS = Object.freeze(Object.fromEntries(Object.entries(V27_SWAPPED_RACES).map(([race, value]) => [race, value.gestationSpeciesSpeed])));

const getCurrentSpeed = (name) => Number(getRacePhysiologyProfile(name)?.gestationSpeciesSpeed);
/** v27 当时的某一栏：百科覆写 → 冻结的旧值 → 现行族表 */
const getV27Value = (name, field) => getRacePhysiologyOverride(name)?.[field] ?? V27_SWAPPED_RACES[name]?.[field] ?? getRacePhysiologyProfile(name)?.[field];
const getV27Speed = (name) => Number(getV27Value(name, 'gestationSpeciesSpeed'));

/**
 * 种族（含混血）在一次调速前后的内置孕速：oldSpeeds 是调速前的表，speedAfter 查调速后的值。
 * 没有受影响的成分回 null；百科覆写过孕速的成分照覆写，不算受影响。
 */
function getSpeedChange(race, bloodline, oldSpeeds, speedAfter) {
  let oldDays = 0, newDays = 0, total = 0, changed = false;
  for (const { name, weight } of getWeightedRaceParts(race, bloodline)) {
    const current = speedAfter(name);
    if (!(current > 0)) continue;
    const affected = Object.hasOwn(oldSpeeds, name) && getRacePhysiologyOverride(name)?.gestationSpeciesSpeed == null;
    changed ||= affected;
    oldDays += weight / (affected ? oldSpeeds[name] : current);
    newDays += weight / current;
    total += weight;
  }
  return changed && oldDays > 0 ? { before: total / oldDays, after: total / newDays } : null;
}

const getEggSpeedChange = (race, bloodline) => getSpeedChange(race, bloodline, V26_EGG_SPEED_BY_NAME, getV27Speed);
const getSwapSpeedChange = (race, bloodline) => getSpeedChange(race, bloodline, V27_SWAPPED_SPEEDS, getCurrentSpeed);

/** 母体自己的孕速等于旧值才换成新值；怀着的这一胎照旧速走，只改产后要回到的值。手动改过的不动 */
function updateMaternalSpeed(character, change) {
  const { bio, pregnant } = character.profile;
  if (!change || isClose(change.before, change.after) || !bio || typeof bio !== 'object') return;
  const original = character.runtime?.originalPregnancyBio;
  if (original) {
    if (isClose(original.gestationSpeciesSpeed, change.before)) original.gestationSpeciesSpeed = change.after;
  } else if (isClose(bio.gestationSpeciesSpeed, change.before)) {
    // 还没着床或缺孕前快照：这一胎照旧速走，另记产后要回到的新值
    if (Array.isArray(pregnant?.fetuses) && pregnant.fetuses.some(Boolean)) {
      character.runtime = { ...(character.runtime || {}), originalPregnancyBio: {
        gestationSpeciesSpeed: change.after, birthDifficulty: bio.birthDifficulty, breedTolerance: bio.breedTolerance } };
    } else bio.gestationSpeciesSpeed = change.after;
  }
}

/** 照 v27 的族表推胚型，规则与 getEmbryoTypeByRace 相同：占比最高 → 孕期最长 → 母系（万族相容看父系）占比 → 写法顺序 */
function getV27EmbryoType(fetus, base) {
  const paternal = fetus.paternalTie === true;
  // 代孕的承载者不是卵源，不拿她的血统来比
  const [sideRace, sideBloodline] = paternal ? [fetus.fatherRace, fetus.fatherBloodline] : fetus.provider ? [] : [base?.race, base?.bloodline];
  const side = new Map((sideRace ? getWeightedRaceParts(sideRace, sideBloodline || null) : []).map((part) => [part.name, part.weight]));
  const keepTop = (parts, valueOf) => {
    const top = Math.max(...parts.map(valueOf));
    return parts.filter((part) => top - valueOf(part) <= 1e-9);
  };
  let parts = getWeightedRaceParts(fetus.race, fetus.bloodline);
  for (const valueOf of [(part) => part.weight, (part) => -(getV27Speed(part.name) || Number.MAX_VALUE), (part) => side.get(part.name) || 0]) parts = keepTop(parts, valueOf);
  return getV27Value((paternal ? parts[0] : parts.at(-1)).name, 'embryoType') || '胎生';
}

/**
 * 1.8.2 修格斯改为不定型、伊斯族改为卵生：已经受孕的（含未着床、滞育的胚胎）照旧胚型、旧孕速怀完，下一胎才照新表。
 * 两族的生长型都是直接写明的，没有跟着变。
 */
function keepSwappedEmbryos(character) {
  const { base, pregnant } = character.profile;
  const withSources = (fetus) => (fetus && typeof fetus === 'object' ? [fetus, ...(Array.isArray(fetus.contactEmbryos) ? fetus.contactEmbryos : []).flatMap(withSources)] : []);
  const fetuses = [...(Array.isArray(pregnant?.fetuses) ? pregnant.fetuses : []), ...getDormantEmbryos(base).map((item) => item.fetus)].flatMap(withSources);
  for (const fetus of fetuses) {
    if (!getWeightedRaceParts(fetus.race, fetus.bloodline).some(({ name }) => Object.hasOwn(V27_SWAPPED_RACES, name))) continue;
    fetus.embryoType ||= getV27EmbryoType(fetus, base);
    const change = getSwapSpeedChange(fetus.race, fetus.bloodline);
    if (change) fetus.legacyEggSpeed ??= change.before;
  }
  updateMaternalSpeed(character, getSwapSpeedChange(base?.race || '人类', base?.bloodline));
}

/**
 * 旧存档的待孵蛋原本等母体恢复结束才破壳：把剩下的恢复时间换成蛋自己的剩余孵化时间，只换算一次。
 * 恢复早已结束的下次推进就破壳；还在分娩、或恢复天数缺失的，从现在起孵满该族天数（timingEstimated）。
 */
function startPendingEggTiming(profile, minutesPassed) {
  if (!Array.isArray(profile.hatchingEggs)) return;
  const now = Math.max(0, Math.round(Number(minutesPassed) || 0));
  const stage = String(profile.base?.stage || '');
  const { recoveryDays } = profile.bio || {};
  const { days } = profile.base || {};
  let left = 0;
  if (stage === '产后恢复') left = Number.isFinite(recoveryDays) && Number.isFinite(days) ? Math.max(0, recoveryDays - days) : null;
  else if (['第一产程', '第二产程', '第三产程'].includes(stage)) left = null;
  for (const [index, egg] of profile.hatchingEggs.entries()) {
    if (!isHatchableEgg(egg) || hasEggTiming(egg)) continue;
    egg.id ||= createEggId(egg, egg.birthPregnancy || `legacy${index + 1}`);
    startEggTiming(egg, now);
    egg.laidAtMinute = null;
    if (left === null) egg.timingEstimated = true;
    else {
      // 照母体剩下的恢复时间换算，不另外加长
      delete egg.pretermDays;
      egg.hatchDays = Math.max(egg.hatchDays, left);
      egg.incubatedDays = egg.hatchDays - left;
    }
  }
}

/**
 * v26 → v27（1.8.0 卵生孕期减半）：已经怀上的逐胎冻结旧孕速，照原速怀完；母体自己的孕速换成新值，下一胎才照新表。
 * 沉睡中的胚胎还没开始妊娠，醒来着床照新表。手动改过母体孕速的不动。
 */
function migrateCharacterV26ToV27(character, { minutesPassed = 0 } = {}) {
  const profile = character?.profile;
  if (!profile || typeof profile !== 'object') return;
  startPendingEggTiming(profile, minutesPassed);
  const fetuses = (Array.isArray(profile.pregnant?.fetuses) ? profile.pregnant.fetuses : []).filter(Boolean);
  for (const fetus of fetuses) {
    // 旧存档里已经看得到的性别不改成未定
    if (isSexSetByHeat(fetus)) fetus.sexFixed = true;
    if (fetus.legacyEggSpeed != null) continue;
    const change = getEggSpeedChange(fetus.race, fetus.bloodline);
    if (change) fetus.legacyEggSpeed = change.before;
  }
  updateMaternalSpeed(character, getEggSpeedChange(profile.base?.race || '人类', profile.base?.bloodline));
}

/**
 * v27 → v28（1.8.2）：甲壳族→虾蟹族、蚊族→蚊魔，衣物换成藏肚／容身／保暖／掀解四维；
 * 待孵蛋照旧的袋孵倍率与感温规则结清到这份存档的此刻，之后才套新规则；代孵的蛋不再自带冷热。
 * 已经怀上的（含睡着的胚胎）性别照旧，体内感温只用在之后的新胎；修格斯与伊斯族的旧胎照旧胚型与旧孕速。
 */
function migrateCharacterV27ToV28(character, { minutesPassed = 0 } = {}) {
  renameRacesDeep(character);
  const profile = character?.profile;
  if (!profile || typeof profile !== 'object') return;
  keepSwappedEmbryos(character);
  for (const fetus of [...(Array.isArray(profile.pregnant?.fetuses) ? profile.pregnant.fetuses : []), ...getDormantEmbryos(profile.base).map((item) => item.fetus)]) {
    if (isSexSetByHeat(fetus)) fetus.sexFixed = true;
  }
  if (Array.isArray(profile.wardrobe?.items)) profile.wardrobe.items = profile.wardrobe.items.map((item) => normalizeWardrobeItem(item)).filter(Boolean);
  if (Array.isArray(profile.outfit?.transientItems)) profile.outfit.transientItems = normalizeTransientOutfitItems(profile.outfit.transientItems);
  adoptLegacyPouchCare(character, character.name, minutesPassed);
  if (!Array.isArray(profile.hatchingEggs)) return;
  const now = Math.max(0, Math.round(Number(minutesPassed) || 0));
  const calendar = getActiveCalendar();
  profile.hatchingEggs = profile.hatchingEggs.map((egg) => {
    if (!isHatchableEgg(egg) || !hasEggTiming(egg)) return egg;
    // 照护时间从升级这一刻开始统计
    const next = { ...settleLegacyEgg(egg, now, calendar), incubation: { caregivers: [], partial: true, sinceMinute: now } };
    if (getEggCare(next).site !== 'environment') next.care = { ...next.care, heat: null };
    next.members = next.members.map(({ incubation: _incubation, ...member }) => member);
    return next;
  });
}

/**
 * v28 → v29（1.8.3）：补体格、骨架、肌肉量（照体格预设，不看活力），季度成长一律当没用过；
 * 心情换成新轴与开关。身材数值与旧的 bodyChangedAtAge 不动，也不拿来推算使用时间。
 */
function migrateCharacterV28ToV29(character, { minutesPassed = 0, userName = '' } = {}) {
  const profile = character?.profile;
  if (!profile || typeof profile !== 'object') return;
  if (profile.base && typeof profile.base === 'object') {
    fillPhysiqueFields(profile.base, 'female');
    profile.base.bodyChangedAtMinute = normalizeGrowthMinute(profile.base.bodyChangedAtMinute);
  }
  profile.psychology = migratePsychology(profile, { name: character.name, userName, minutesPassed });
}

/** v16 → v17：技能图鉴里照名字对到内置预设的，补上适用身体（性器、子宫开发为卵方专属） */
export function assignPresetSkillBodies(catalog) {
  if (!Array.isArray(catalog)) return;
  for (const definition of catalog) {
    if (!definition || typeof definition !== 'object') continue;
    const preset = getPresetSkillBody(definition.name);
    if (preset && (!definition.body || definition.body === 'any')) definition.body = preset;
  }
}

const CHARACTER_MIGRATIONS = Object.freeze({
  1: migrateCharacterV1ToV2,
  2: migrateCharacterV2ToV3,
  3: migrateCharacterV3ToV4,
  4: normalizeCharacterBloodlines,
  6: migrateCharacterV6ToV7,
  7: migrateCharacterV7ToV8,
  9: migrateCharacterV6ToV7,
  10: migrateCharacterV10ToV11,
  12: migrateCharacterV12ToV13,
  13: migrateCharacterV13ToV14,
  14: migrateCharacterV14ToV15,
  15: migrateCharacterV15ToV16,
  16: migrateCharacterV16ToV17,
  17: migrateCharacterV17ToV18,
  18: migrateCharacterV18ToV19,
  19: migrateCharacterV19ToV20,
  20: migrateCharacterV20ToV21,
  21: migrateCharacterV21ToV22,
  22: migrateCharacterV22ToV23,
  23: migrateCharacterV23ToV24,
  24: migrateCharacterV24ToV25,
  25: migrateCharacterV25ToV26,
  26: migrateCharacterV26ToV27,
  27: migrateCharacterV27ToV28,
  28: migrateCharacterV28ToV29,
});

export function getChatStateSchemaVersion(chatState) {
  const version = Number(chatState?.schemaVersion);
  return Number.isInteger(version) && version >= 1 ? version : 1;
}

/**
 * 把一组角色从 fromVersion 逐版迁到最新；角色物件就地修改。
 * context.minutesPassed 是这组角色所在的系统时钟（聊天本体或该层快照），需要时间戳的迁移用它。
 */
export function migrateCharacters(characters, fromVersion, context = {}) {
  if (!characters || typeof characters !== 'object') return;
  for (let version = fromVersion; version < CHAT_STATE_SCHEMA_VERSION; version += 1) {
    const migrate = CHARACTER_MIGRATIONS[version];
    if (!migrate) continue;
    for (const character of Object.values(characters)) migrate(character, context);
  }
}
