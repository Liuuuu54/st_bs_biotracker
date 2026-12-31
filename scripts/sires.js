// 精方档案：可长期追踪的精液提供者（男主、{{user}}、转正的路人）。一次性对象不建档，
// 只存在精液纪录与胎儿／孩子的父方快照里；建档后 bsAddSperm 以名字命中时由档案带入种族、衍生类型与体型。
//
// 同名同时是已注册卵方（扶她）时，种族、血统、衍生类型、年龄、体型、在场一律读卵方，
// 精方档案只留精方专属栏位（精子品质）；描述也放在卵方那份。
import { descriptionListToObject, getStaleDescriptionFields, normalizeDescriptionList, parseDescriptionGuideFields } from './descriptions.js';
import { clampIndividualBodySize, describeSwordOffset, normalizeSwordOffset } from './body_size.js';
import { getBaseDerivedTypeName, getBaseRaceName, getBloodlineInfo, getDerivedTypeSireCycleProfile, getMergedRacePhysiologyProfile, getRaceCanalTexture, parseRaceDescriptor, SIRE_CYCLE_AMPLITUDE_MIN } from './race_config.js';
import { averageYearDays, getActiveCalendar, getBreedingAnchor, getDerivedPeakAnchor, nextAnchorMinutes, previousAnchorMinutes, toLocalYears } from './calendar.js';
import { normalizeMateList, normalizeReproductiveSettings } from './reproductive.js';
import { getRaceSeasonShape, getSireSeasonPhase, hashPhase, hasSeasonOrigin, resolveSireSeasonOrigin } from './season_phase.js';
import { DORMANCY_STAGE } from './stage_config.js';
import { describeReproEffects, fertilityMultiplier, fertilitySwordBoost, normalizeReproEffects } from './repro_effects.js';
import { describeDerivedTransform, normalizeDerivedTransformLog } from './derived_transform.js';
import { describeEnvHeat, getEnvHeatInfo, normalizeEnvHeatFields } from './environment.js';
import { canBodyHaveSkill, getTalentLabel, normalizeSkillList, normalizeTalentList, resolveSkillDefinition } from './skill_config.js';

import { applySharedProfile, createSireProfile, normalizeSireProfile } from './sire_profile.js';
import { getPsyStressCapByLevel, getVitalityInitByLevel } from './level_caps.js';


export const SIRE_SOURCES = Object.freeze(['manual', 'card', 'father', 'library']);
export const SPERM_QUALITY_MIN = 0.25;
export const SPERM_QUALITY_MAX = 4;

/** 存档是 JSON，读回来是普通物件；与 characters 一样重建成 null-proto，名字直接作键 */
export function createEmptySires() {
  return Object.create(null);
}

/**
 * 精子品质的三个作用，指数见精方计划 §5：同量的有效量 ×q^0.5、每天流失 ×q^-0.5（留存久）、
 * 排出 ×q^-0.25（难洗）。品质 1 时都是 1，与没有品质的旧纪录完全相同。
 */
export function getSpermQualityFactors(value) {
  const quality = normalizeSpermQuality(value);
  return { quality, amount: quality ** 0.5, decay: quality ** -0.5, drain: quality ** -0.25 };
}

/**
 * 精子品质给模型看的分级描述（virility）：只讲天生体质，也就是精力与繁殖力，看档案品质。
 * 精液此刻的稀稠与多寡交给 condition（存量、季节、精力高峰），两边才不会一个说浓稠、一个说稀。
 * 不影射阳物（阳物大小是剑偏移）。一般（0.5–1.5）不写。
 */
export function describeSpermQuality(value) {
  const quality = normalizeSpermQuality(value);
  if (quality < 0.5) return '体质孱弱，不易使人受孕';
  if (quality < 1.5) return '';
  if (quality < 3) return '精力旺盛，繁殖力强';
  return '精力极旺，繁殖力惊人';
}

function normalizeReserve(value) {
  const num = Number(value);
  if (value === null || value === undefined || value === '' || !Number.isFinite(num)) return 1;
  return Math.max(0, Math.min(1, num));
}

const MINUTES_PER_DAY = 24 * 60;
/** 非繁殖季的品质倍率：不归零，多数雄性全年仍有生育力 */
export const SIRE_OFF_SEASON_FACTOR = 0.6;
/** 季节交界的过渡（天）：两侧各 1.5 天线性过渡，避免一天之内跳变 */
const SEASON_RAMP_DAYS = 1.5;
/** 精方精力周期一轮的基准长度（人类天数，再乘经期倍率）；幅度与形状看衍生类型 */
export const SPERMATOGENESIS_DAYS = 64;
/** 个人差异（1.5.1）：照档案精子品质 ±7 天，品质好的生精快、周期短（品质 4 → 57、1 → 64、0.25 → 71）。不取 ±8：56 天刚好是卵方 28 天的两倍，排卵时会一直落在精力周期的同一个位置 */
export const SPERMATOGENESIS_SPREAD_DAYS = 7;

/** 这位精方一轮精力周期的天数（未乘经期倍率） */
export function getSireCycleBaseDays(spermQuality = 1) {
  return SPERMATOGENESIS_DAYS - (SPERMATOGENESIS_SPREAD_DAYS / 2) * Math.log2(normalizeSpermQuality(spermQuality));
}

/**
 * 精方周期在一轮里某一点的品质系数，fraction 是 0～1，波峰在正中间。
 * 峰期天数 0：平滑起伏，系数 ＝ (1＋幅度)^(−cos 2πf)，波峰 ×(1＋幅度)、波谷 ÷(1＋幅度)。
 * 峰期天数 > 0：平时为 1，只有正中间那几天按 cos² 冲高到 1＋幅度（易感期这类）；幅度为负就是那几天变弱（1.8.1）。
 * 平滑起伏没有「变弱」可言，负幅度当 0。
 */
export function getSpermCycleFactor(fraction, { amplitude = 0.1, peakDays = 0, cycleDays = SPERMATOGENESIS_DAYS } = {}) {
  const f = ((Number(fraction) % 1) + 1) % 1;
  const a = Math.max(SIRE_CYCLE_AMPLITUDE_MIN, Number(amplitude) || 0);
  const peak = Math.max(0, Number(peakDays) || 0);
  if (!(peak > 0)) return (1 + Math.max(0, a)) ** (-Math.cos(2 * Math.PI * f));
  const distance = Math.abs(f - 0.5) * cycleDays;
  if (distance >= peak / 2) return 1;
  return 1 + a * Math.cos(Math.PI * distance / peak) ** 2;
}
/** 禁欲：超过这些天后每天 −1%，最低 0.85 */
const ABSTINENCE_GRACE_DAYS = 7;
const ABSTINENCE_DAILY_LOSS = 0.01;
const ABSTINENCE_FLOOR = 0.85;

function lerp(a, b, t) {
  return a + (b - a) * Math.max(0, Math.min(1, t));
}

/** 季节相位 → 季节系数；回传 { factor, inSeason, daysLeft } */
function getSeasonFactorAt(shape, phase) {
  const t = phase * shape.total;
  const middle = (1 + SIRE_OFF_SEASON_FACTOR) / 2;
  if (t < shape.active) {
    const distance = Math.min(t, shape.active - t);
    return { factor: distance >= SEASON_RAMP_DAYS ? 1 : lerp(middle, 1, distance / SEASON_RAMP_DAYS), inSeason: true, daysLeft: shape.active - t, elapsed: t, length: shape.active, day: t, active: shape.active, total: shape.total };
  }
  const distance = Math.min(t - shape.active, shape.total - t);
  return {
    factor: distance >= SEASON_RAMP_DAYS ? SIRE_OFF_SEASON_FACTOR : lerp(middle, SIRE_OFF_SEASON_FACTOR, distance / SEASON_RAMP_DAYS),
    inSeason: false,
    daysLeft: shape.total - t,
    elapsed: t - shape.active,
    length: shape.dormancy,
    day: t,
    active: shape.active,
    total: shape.total,
  };
}

/** 定锚的一年：上一次到锚点起已过几天、这一轮（到下一次锚点）共几天；没有锚点回传 null */
function getAnchoredWindow(anchor, now) {
  if (!anchor) return null;
  const calendar = getActiveCalendar();
  const previous = previousAnchorMinutes(calendar, anchor, now);
  const next = nextAnchorMinutes(calendar, anchor, now);
  if (previous === null || next === null || next <= previous) return null;
  return { elapsed: (now - previous) / MINUTES_PER_DAY, total: (next - previous) / MINUTES_PER_DAY, anchored: true };
}

/**
 * 个人生日为锚的一年（1.8.1）：上一个生日起已过几天、一个当地年几天。age 是 ageAt 那一刻活过的地球年，
 * 查别的时刻（月历往后翻）要补上差的时间。没有历法或没填年龄回传 { missing }。
 */
function getBirthdayWindow(age, ageAt, now) {
  const calendar = getActiveCalendar();
  if (!calendar) return { missing: 'calendar' };
  const lived = readAge(age);
  if (lived === null) return { missing: 'age' };
  const local = toLocalYears(lived + (now - ageAt) / MINUTES_PER_DAY / 365, calendar);
  const total = averageYearDays(calendar);
  return { elapsed: (local - Math.floor(local + 1e-9)) * total, total };
}

// ---- 身体状态对品质与恢复的影响（1.8.3 §6.7）：纯精方与双身份同一套，需求免疫不豁免 ----

/** 占上限的比例（0～1，不四舍五入）；没有资料回 null，当作不影响 */
function shareOf(value, cap) {
  if (value === null || value === undefined || value === '' || !Number.isFinite(Number(value)) || !(cap > 0)) return null;
  return Math.max(0, Math.min(1, Number(value) / cap));
}
export const SIRE_RECOVERY_MIN = 0.5;
export const SIRE_RECOVERY_MAX = 1.5;

/** 性欲对当次精量的参考倍率：只给模型估 amount 用，系统不乘 */
export function getAmountHint(share) {
  if (share === null || share === undefined) return 1;
  if (share >= 1) return 1.3;
  return [0.8, 0.9, 1, 1.1, 1.2][Math.min(4, [0.2, 0.4, 0.6, 0.8].filter((limit) => share >= limit).length)];
}

/** { vitalityQuality, stressQuality, recoveryRate, amountHint }；base 是本人共用资料的 base，libidoCap 双身份照她的阶段 */
export function getSireVitalFactors(base, libidoCap = 100) {
  const vitality = shareOf(base?.vitality, getVitalityInitByLevel(base?.vitalityLevel));
  const stress = shareOf(base?.psyStress, getPsyStressCapByLevel(base?.psyStressLevel));
  const vitalityRecovery = vitality === null ? 1 : vitality < 0.1 ? 0.5 : vitality < 0.3 ? 0.75 : vitality < 0.5 ? 0.9 : vitality < 0.8 ? 1 : 1.2;
  const stressRecovery = stress === null ? 1 : stress < 0.2 ? 1.1 : stress <= 0.6 ? 1 : stress <= 0.8 ? 0.9 : 0.75;
  return {
    vitalityQuality: vitality !== null && vitality < 0.3 ? 0.8 : 1,
    stressQuality: stress !== null && stress > 0.8 ? 0.8 : 1,
    recoveryRate: Math.max(SIRE_RECOVERY_MIN, Math.min(SIRE_RECOVERY_MAX, vitalityRecovery * stressRecovery)),
    amountHint: getAmountHint(shareOf(base?.libido, libidoCap)),
  };
}

/** 本人共用资料的 base：双身份读卵方，纯精方读自己的 profile */
function getVitalBase(chatState, name) {
  const own = (object) => (object && Object.prototype.hasOwnProperty.call(object, name) ? object[name] : null);
  return own(chatState?.characters)?.profile?.base ?? own(chatState?.sires)?.profile?.base ?? null;
}

/**
 * 把存量结算到某一刻（换恢复档位之前先用旧倍率结清）。只动 reserve 与 reserveAt，禁欲天数照算。
 * vitalBase 是变动前的身体状态；没给就读现在的。
 */
export function settleSireReserve(chatState, name, { minutesPassed = null, vitalBase = null } = {}) {
  const record = getSireRecord(chatState, name);
  if (!record || record.alwaysPeak) return null;
  const now = minutesPassed ?? (Number(chatState?.minutesPassed) || 0);
  const { reserve } = getSireQualityState(chatState, name, { minutesPassed: now, vitalBase });
  record.reserve = reserve;
  record.reserveAt = Math.max(Number(record.reserveAt) || 0, now);
  return reserve;
}

/** 变动前记下每位精方的身体状态，交给 settleChangedReserves 比对 */
export function captureSireVitals(chatState) {
  return Object.fromEntries(Object.keys(chatState?.sires || {}).map((name) => {
    const { vitality, vitalityLevel, psyStress, psyStressLevel } = getVitalBase(chatState, name) || {};
    return [name, { vitality, vitalityLevel, psyStress, psyStressLevel }];
  }));
}

/** 恢复档位变了的，用变动前的倍率结清到 minutesPassed */
export function settleChangedReserves(chatState, before, { minutesPassed = null } = {}) {
  for (const [name, vitalBase] of Object.entries(before)) {
    if (!getSireRecord(chatState, name)) continue;
    if (getSireVitalFactors(vitalBase).recoveryRate === getSireVitalFactors(getVitalBase(chatState, name)).recoveryRate) continue;
    settleSireReserve(chatState, name, { minutesPassed, vitalBase });
  }
}

/**
 * 精方当下的有效精子品质与分项。没有精方档案（一次性对象）回传 null，呼叫端按品质 1。
 * 有效品质 ＝ 档案品质 × 季节 × 精力周期 × 存量 × 禁欲 × 药物 × 活力 × 情压，夹在 0.25～4。
 * 扶她的季节读她卵方那一份：在乏情期就是非繁殖季（不过渡）。
 */
export function getSireQualityState(chatState, name, { minutesPassed = null, vitalBase = null } = {}) {
  const key = String(name || '').trim();
  const record = getSireRecord(chatState, key);
  if (!record) return null;
  const now = minutesPassed ?? (Number(chatState?.minutesPassed) || 0);
  const character = chatState?.characters && Object.prototype.hasOwnProperty.call(chatState.characters, key)
    ? chatState.characters[key]
    : null;
  const race = character?.profile?.base?.race ?? record.race;
  const bloodline = character?.profile?.base?.bloodline ?? record.bloodline;
  const derivedType = character ? character.profile?.base?.derivedType : record.derivedType;
  const ratio = Math.max(0.1, Math.min(20, Number(character?.profile?.bio?.menstrualLengthRatio
    ?? getMergedRacePhysiologyProfile(race || '人类', bloodline)?.menstrualLengthRatio) || 1));
  const config = normalizeReproductiveSettings(chatState?.reproductiveSettings);
  const calendar = getActiveCalendar();

  let season = { factor: 1, inSeason: null, daysLeft: null, elapsed: null, length: null };
  if (character) {
    const bio = character.profile?.bio || {};
    if (Number(bio.dormancyDays) > 0) {
      season = character.profile?.base?.stage === DORMANCY_STAGE
        ? { factor: SIRE_OFF_SEASON_FACTOR, inSeason: false, daysLeft: null, elapsed: null, length: null }
        : { factor: 1, inSeason: true, daysLeft: null, elapsed: null, length: null };
    }
  } else {
    const shape = getRaceSeasonShape(race, bloodline);
    // 繁殖季定锚（1.5.2）：历法给这族设了开始日，就从每年那天起跑活动季，之后非繁殖季到明年那天，同族一起
    const window = shape ? getAnchoredWindow(getBreedingAnchor(calendar, getBaseRaceName(race || '')), now) : null;
    if (window) {
      const active = Math.min(shape.active, window.total);
      season = { ...getSeasonFactorAt({ active, total: window.total, dormancy: window.total - active }, window.elapsed / window.total), anchored: true };
    } else {
      const phase = shape ? getSireSeasonPhase(record, now) : null;
      if (shape && phase !== null) season = getSeasonFactorAt(shape, phase);
    }
  }

  // 起点：有季节起点就跟着它（同族一起），再按名字错开，免得每位精方一建档就在同一个位置
  const cycleOrigin = hasSeasonOrigin(record) ? Number(record.seasonOrigin) : (Number(record.createdAt) || 0);
  const cycleProfile = getDerivedTypeSireCycleProfile(derivedType);
  // 衍生的精力高峰定锚（1.5.2）：有峰期的衍生，历法给它设了开始日，高峰改成每年从那天起（一年一轮，同型一起）
  // 个人生日定锚（1.8.1）：各人各自一天，缺历法或年龄就恒定
  const birthday = cycleProfile.sireCycleAnchor === 'birthday'
    ? getBirthdayWindow(character ? character.profile?.base?.age : record.age, Number(chatState?.minutesPassed) || 0, now) : null;
  const birthdayMissing = birthday?.missing || null;
  const peakWindow = !birthday && cycleProfile.sireCyclePeakDays > 0 ? getAnchoredWindow(getDerivedPeakAnchor(calendar, getBaseDerivedTypeName(derivedType) || ''), now) : null;
  const cycleDays = birthday?.total ? birthday.total : peakWindow ? peakWindow.total : getSireCycleBaseDays(record.spermQuality) * ratio;
  // 波峰在一轮正中间：历法定锚把开始日对到峰期的起点，生日则对到正中间
  const cycleElapsed = birthday?.total ? birthday.elapsed + cycleDays / 2 : peakWindow
    ? peakWindow.elapsed - cycleProfile.sireCyclePeakDays / 2 + cycleDays / 2
    : (now - cycleOrigin) / MINUTES_PER_DAY + hashPhase(key) * cycleDays;
  const cycleDay = ((cycleElapsed % cycleDays) + cycleDays) % cycleDays;
  const cycleShape = {
    amplitude: birthdayMissing || (cycleProfile.sireCycleAmplitude < 0 && !(cycleProfile.sireCyclePeakDays > 0)) ? 0 : cycleProfile.sireCycleAmplitude,
    peakDays: birthdayMissing ? 0 : cycleProfile.sireCyclePeakDays,
    cycleDays,
    prompt: cycleProfile.sireCyclePrompt,
  };
  const cycle = getSpermCycleFactor(cycleDay / cycleDays, cycleShape);

  const hours = Math.max(0, now - (Number(record.reserveAt) || 0)) / 60;
  const { vitalityQuality, stressQuality, recoveryRate, amountHint } = getSireVitalFactors(vitalBase || getVitalBase(chatState, key), getOwnLibidoCap(character));
  const halfLife = (config.sireReserveHalfLifeHours * ratio) / recoveryRate;
  const reserve = 1 - (1 - normalizeReserve(record.reserve)) * 0.5 ** (hours / halfLife);
  const freshness = 0.5 + 0.5 * reserve;
  // 禁欲从最后一次射精算：换恢复档位只重设 reserveAt，天数不断
  const restDays = Math.max(0, now - (Number(record.lastEjaculationAt ?? record.reserveAt) || 0)) / MINUTES_PER_DAY;
  const abstinence = restDays > ABSTINENCE_GRACE_DAYS
    ? Math.max(ABSTINENCE_FLOOR, 1 - ABSTINENCE_DAILY_LOSS * (restDays - ABSTINENCE_GRACE_DAYS))
    : 1;

  const quality = normalizeSpermQuality(record.spermQuality);
  if (record.alwaysPeak) {
    return {
      quality,
      effective: quality,
      alwaysPeak: true,
      season: 1,
      inSeason: null,
      seasonDaysLeft: null,
      seasonElapsed: null,
      seasonLength: null,
      cycle: 1,
      cycleDay,
      cycleDays,
      cycleShape,
      reserve: 1,
      freshness: 1,
      abstinence: 1,
      restDays,
      vitalityQuality: 1,
      stressQuality: 1,
      recoveryRate: 1,
      halfLifeHours: config.sireReserveHalfLifeHours * ratio,
      amountHint,
    };
  }
  // 助孕（强精，1.5.4）：当下品质乘同样的倍率
  const drug = fertilityMultiplier({ base: record }, now);
  const effective = normalizeSpermQuality(quality * season.factor * cycle * freshness * abstinence * drug * vitalityQuality * stressQuality);
  return {
    quality,
    alwaysPeak: false,
    effective,
    season: season.factor,
    inSeason: season.inSeason,
    seasonDaysLeft: season.daysLeft,
    // 这一段（繁殖季或非繁殖季）已过天数与总长；扶她与无季节物种为 null
    seasonElapsed: season.elapsed,
    seasonLength: season.length,
    // 整季时间轴：现在是一季的第几天、活动季多长、整季多长（画时间轴用）
    seasonDay: season.day ?? null,
    seasonActive: season.active ?? null,
    seasonTotal: season.total ?? null,
    cycle,
    cycleDay,
    cycleDays,
    cycleShape,
    // 历法定锚：季节或精力高峰改成每年固定日期（画面说明用）
    seasonAnchored: Boolean(!character && season.anchored),
    cycleAnchored: Boolean(peakWindow),
    // 生日定锚：生效中，或缺什么而没有生效（'calendar'／'age'）
    cycleBirthday: Boolean(birthday?.total),
    cycleBirthdayMissing: birthdayMissing,
    reserve,
    freshness,
    abstinence,
    restDays,
    vitalityQuality,
    stressQuality,
    recoveryRate,
    halfLifeHours: halfLife,
    amountHint,
  };
}

/** 性欲上限：孕期随月份涨到 150，由工具层设进来（sires.js 不引用 tools.js） */
let libidoCapOf = () => 100;
export function setLibidoCapResolver(resolver) { libidoCapOf = resolver; }
const getOwnLibidoCap = (character) => (character?.profile ? libidoCapOf(character.profile) : 100);

/**
 * 剑写成一句（给提示词）：偏移只送文字，强精中照暂时加大后的尺寸，再接外形；
 * 精方种族的产道不是血肉时（晶面、金属格……），剑也是那种质感。都是预设值回传空字串。
 * race 给扶她、孕夫用（她们的精方档案不存种族，照卵方）。
 */
export function describeSireSword(record, nowMinutes = null, race = record?.race, { detail = true } = {}) {
  const offset = getEffectiveSwordOffset(record, nowMinutes);
  const size = offset ? `${describeSwordOffset(offset)}${offset !== normalizeSwordOffset(record?.swordOffset) ? '（强精，暂时变大）' : ''}` : '';
  // 生殖器细节关着（1.6.0）：只送大小与精量，不送外形与质感
  const texture = detail && race ? getRaceCanalTexture(race, record?.bloodline || null, record) : null;
  return [size, detail ? describeSwordTraits(record) : '', texture ? `质感：${texture}` : '', describeSemenVolume(record?.semenVolume)].filter(Boolean).join('，');
}

/** 剑偏移加上强精暂时的加大（1.5.4），夹在 −2～+2 */
export function getEffectiveSwordOffset(record, nowMinutes = null) {
  return normalizeSwordOffset(Number(normalizeSwordOffset(record?.swordOffset)) + fertilitySwordBoost({ base: record }, nowMinutes));
}

/** 射精：存量扣掉一部分，从这一刻重新起算回复。没有档案回传 null */
export function consumeSireReserve(chatState, name, { minutesPassed = null } = {}) {
  const key = String(name || '').trim();
  const record = getSireRecord(chatState, key);
  if (!record) return null;
  const now = minutesPassed ?? (Number(chatState?.minutesPassed) || 0);
  const state = getSireQualityState(chatState, key, { minutesPassed: now });
  if (state.alwaysPeak) {
    record.reserve = 1;
    record.reserveAt = now;
    record.lastEjaculationAt = now;
    return 1;
  }
  const drain = normalizeReproductiveSettings(chatState?.reproductiveSettings).sireReserveDrain;
  record.reserve = Math.max(0, Math.min(1, state.reserve * (1 - drain)));
  record.reserveAt = now;
  record.lastEjaculationAt = now;
  return record.reserve;
}

/** 给模型看的精方状态（摘要行）：存量偏低、禁欲太久、季节；都平常就回空字串 */
export function describeSireCondition(state) {
  if (!state) return '';
  const parts = [];
  // 存量低就是精液变稀、量也少：模型照这句写射精描写与 amount
  if (state.reserve < 0.5) parts.push('刚连射多次，存量很低，精液稀薄、量明显变少');
  else if (state.reserve < 0.8) parts.push('刚射过不久，存量偏低，精液比平时稀、量偏少');
  else if (state.abstinence < 1) parts.push('禁欲太久，精液积存但活力略降');
  // 精力周期冲到高峰才写：有衍生类型的短叙述就用它（易感期、发情期…），没有就写通用的；平时 ±10% 的起伏不写
  const amplitude = Number(state.cycleShape?.amplitude) || 0;
  const peakFloor = state.cycleShape?.peakDays > 0 ? 1 + amplitude * 0.5 : 1.3;
  if (amplitude > 0 && state.cycle >= Math.max(1.05, peakFloor)) {
    parts.push(String(state.cycleShape?.prompt || '').trim() || '正值精力高峰，精液浓稠量多');
  }
  // 变弱的那几天（1.8.1）：过了一半深度才写
  if (amplitude < 0 && state.cycle <= Math.min(0.95, 1 + amplitude * 0.5)) {
    parts.push(String(state.cycleShape?.prompt || '').trim() || '正值精力低谷，精液稀薄量少');
  }
  if (state.inSeason === true) parts.push('正值繁殖季');
  if (state.inSeason === false) parts.push('非繁殖季，精力较弱');
  return parts.join('；');
}

/** 精子品质的短分级（介面用，一般也写出来）：稀薄／偏弱／一般／旺盛／极旺 */
export function getSpermQualityTier(value) {
  const quality = normalizeSpermQuality(value);
  if (quality < 0.5) return '稀薄';
  if (quality < 0.8) return '偏弱';
  if (quality < 1.5) return '一般';
  if (quality < 3) return '旺盛';
  return '极旺';
}

/**
 * 剑的外形与锁住（1.6.0）：精方属性，不限种族，扶她与孕夫的剑也存在精方这份。彼此独立（真实的犬是「尖锥头＋根部球结」）。
 * 只有 swordLock 有机制（射精后锁住，见 bsAddSperm）；外形不绑机制，任何剑都能锁（魔法、触手），有球结也可以不锁。
 * 阴囊大小不另存：跟着档案精子品质，饱满度跟着存量。都是选填，预设值不存。
 */
export const SWORD_TIPS = Object.freeze(['rounded', 'rimmed', 'covered', 'tapered', 'flared']);
export const SWORD_TIP_LABELS = Object.freeze({ rounded: '圆钝', rimmed: '冠缘明显', covered: '包皮覆盖', tapered: '尖锥', flared: '喇叭头（射精时胀开）' });
/** 剑身（1.6.0）：头形之外的整根形状。质感另外照精方种族的非血肉纹理（晶面、金属格……），不另存 */
export const SWORD_SHAFTS = Object.freeze(['smooth', 'veined', 'ridged', 'spiral', 'tentacle']);
export const SWORD_SHAFT_LABELS = Object.freeze({ smooth: '平滑', veined: '青筋浮凸', ridged: '一节节的棱环', spiral: '螺旋', tentacle: '触手（能弯、会自己动）' });
const SWORD_TRAIT_DEFAULTS = Object.freeze({ swordKnot: false, swordBarbs: false, swordTwin: false, swordLock: false, swordScrotum: true });
export const SWORD_TRAIT_FIELDS = Object.freeze(['swordTip', 'swordShaft', ...Object.keys(SWORD_TRAIT_DEFAULTS)]);

/**
 * 注册后锁住的栏位（1.6.0，使用者 2026-11-28）：剑的大小与外形会影响正文描写，注册时决定，
 * 之后变量页手改不算数（剧情里的强化照 bsGrowBody，长出／失去阴茎照身体转化）。
 */
export const LOCKED_SIRE_FIELDS = Object.freeze(['swordOffset', ...SWORD_TRAIT_FIELDS]);
/** 把手改后的档案里锁住的栏位换回原本的；回传有没有被改过 */
export function keepLockedFields(previous, next, fields) {
  let changed = false;
  for (const key of fields) {
    const had = previous && Object.prototype.hasOwnProperty.call(previous, key);
    const has = next && Object.prototype.hasOwnProperty.call(next, key);
    if (had !== has || (had && JSON.stringify(previous[key]) !== JSON.stringify(next[key]))) changed = true;
    if (had) next[key] = previous[key];
    else delete next[key];
  }
  return changed;
}

/** 只回传不是预设值的栏位（圆钝、平滑、无球结、无倒刺、单剑、不锁、有阴囊都不存） */
export function normalizeSwordTraits(value) {
  const source = value && typeof value === 'object' ? value : {};
  const traits = {};
  if (SWORD_TIPS.includes(source.swordTip) && source.swordTip !== 'rounded') traits.swordTip = source.swordTip;
  if (SWORD_SHAFTS.includes(source.swordShaft) && source.swordShaft !== 'smooth') traits.swordShaft = source.swordShaft;
  for (const [key, fallback] of Object.entries(SWORD_TRAIT_DEFAULTS)) {
    if (typeof source[key] === 'boolean' && source[key] !== fallback) traits[key] = source[key];
  }
  return traits;
}

/** 剑的外形写成一句（给提示词）；全是预设值回传空字串 */
export function describeSwordTraits(record) {
  const traits = normalizeSwordTraits(record);
  return [
    traits.swordTip ? `${SWORD_TIP_LABELS[traits.swordTip]}头` : '',
    traits.swordShaft ? `剑身${SWORD_SHAFT_LABELS[traits.swordShaft]}` : '',
    traits.swordTwin ? '一对双剑（可以一根插产道、一根插肛门）' : '',
    traits.swordKnot ? '根部球结' : '',
    traits.swordBarbs ? '冠下一圈倒刺' : '',
    traits.swordLock ? '射精后会锁住' : '',
    traits.swordScrotum === false ? '没有外露的阴囊' : '',
  ].filter(Boolean).join('、');
}

/**
 * 精量（1.6.0，使用者 2026-11-28）：每次射精量的个人倍率，叠在体型的基准量上（人类 10–30、体型每级翻倍）。
 * 模型照平常给 bsAddSperm 的 amount，系统再乘这个倍率；提示词只送文字给模型描写。一般（×1）不存。
 */
export const SEMEN_VOLUMES = Object.freeze([0.5, 1, 2, 4, 8]);
export const SEMEN_VOLUME_LABELS = Object.freeze({ 0.5: '少', 1: '一般', 2: '多', 4: '很多', 8: '夸张' });
export function normalizeSemenVolume(value) {
  const volume = Number(value);
  return SEMEN_VOLUMES.includes(volume) ? volume : 1;
}
/** 给提示词的一句；一般回传空字串 */
export function describeSemenVolume(value) {
  const volume = normalizeSemenVolume(value);
  return volume === 1 ? '' : `精量${SEMEN_VOLUME_LABELS[volume]}（每次约平时的 ${volume} 倍）`;
}

export function normalizeSpermQuality(value) {
  const quality = Number(value);
  if (!Number.isFinite(quality) || quality <= 0) return 1;
  return Math.max(SPERM_QUALITY_MIN, Math.min(SPERM_QUALITY_MAX, quality));
}

/** 有填年龄（0 岁也算，刚出生的孩子注册成精方就是 0）；null、空字串、非数字是没填 */
function readAge(raw) {
  if (raw === null || raw === undefined || raw === '') return null;
  const age = Number(raw);
  return Number.isFinite(age) && age >= 0 ? age : null;
}

/** 初次不明（不是童贞，但不知道对象是谁）；与卵方注册同一个写法 */
export const FIRST_PARTNER_UNKNOWN = '不明';

/** 初次对象：null 没有过、字串是对象；其余回 undefined（未记录） */
function normalizeFirstPartner(value) {
  if (value === null) return null;
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

/**
 * 精方的经历与关系（1.8.1），栏位名对齐卵方的 profile.experience：
 * - virginity：插入方的初次。null 童贞、字串是初次对象或「不明」、栏位不存在＝未记录（旧档案），不可当成童贞
 * - latestSexPartner、emotionalMates、marriageMates：没有就不存；扶她的这三栏在卵方那份，见 pruneFutaSireRecord
 */
export function normalizeSireExperience(value) {
  const virginity = normalizeFirstPartner(value.virginity);
  const latest = String(value.latestSexPartner ?? '').trim();
  const lovers = normalizeMateList(value.emotionalMates);
  const spouses = normalizeMateList(value.marriageMates);
  return {
    ...(virginity !== undefined ? { virginity } : {}),
    ...(latest ? { latestSexPartner: latest } : {}),
    ...(lovers.length ? { emotionalMates: lovers } : {}),
    ...(spouses.length ? { marriageMates: spouses } : {}),
  };
}

/** 精方的经历与关系：扶她的最近对象与关系读卵方，插入方的初次一律在精方档案。virginity 为 undefined 是未记录 */
export function getSireExperience(chatState, name) {
  const record = getSireRecord(chatState, name);
  const key = String(name || '').trim();
  const character = chatState?.characters && Object.prototype.hasOwnProperty.call(chatState.characters, key) ? chatState.characters[key] : null;
  const shared = (character ? character.profile?.experience : record) || {};
  return {
    virginity: record?.virginity,
    latestSexPartner: shared.latestSexPartner || null,
    emotionalMates: normalizeMateList(shared.emotionalMates),
    marriageMates: normalizeMateList(shared.marriageMates),
  };
}

/** 初次给模型与画面看的字：undefined 未记录 */
export function describeFirstPartner(value, never = '没有过') {
  if (value === undefined) return '未记录';
  if (value === null || value === '') return never;
  return value === FIRST_PARTNER_UNKNOWN ? '有过，对象不明' : String(value);
}

/**
 * 性行为结算后写精方那一侧（1.8.1）：最近对象每次都记；插进产道才算初次，肛交不算（与卵方的破处同一条）。
 * 旧档案没记录过初次的，这时只能确定不是童贞，记「不明」。没有档案的一次性对象不记。
 */
export function recordSirePartner(chatState, name, partner, { vaginal = false } = {}) {
  const key = String(name || '').trim();
  if (!key || !partner || key === partner) return;
  const record = getSireRecord(chatState, key);
  if (record && vaginal) {
    if (record.virginity === undefined) record.virginity = FIRST_PARTNER_UNKNOWN;
    else if (record.virginity === null) record.virginity = partner;
  }
  const profile = chatState.characters && Object.prototype.hasOwnProperty.call(chatState.characters, key) ? chatState.characters[key]?.profile : null;
  if (profile) {
    profile.experience = { ...(profile.experience || {}), latestSexPartner: partner };
    profile.base = { ...(profile.base || {}), latestSexDays: 0 };
  } else if (record) record.latestSexPartner = partner;
}

/** 旧精方没记过初次：查得到性行为或孩子的补「不明」，查不到的留着未记录。回传有没有补 */
export function backfillSireVirginity(chatState) {
  const missing = Object.entries(chatState?.sires || {}).filter(([, record]) => record && record.virginity === undefined);
  if (!missing.length) return false;
  const known = new Set();
  const add = (value) => { const name = String(value || '').trim(); if (name) known.add(name); };
  for (const character of Object.values(chatState.characters || {})) {
    const profile = character?.profile || {};
    const base = profile.base || {};
    add(profile.experience?.virginity);
    add(profile.experience?.latestSexPartner);
    if (['inserted', 'spent'].includes(base.penetrationState)) add(base.penetrationSource);
    for (const sperm of Array.isArray(base.sperms) ? base.sperms : []) add(sperm?.male);
    for (const child of [...(profile.pregnant?.fetuses || []), ...(profile.children || [])]) getFetusFatherNames(child).forEach(add);
  }
  let changed = false;
  for (const [name, record] of missing) {
    if (!known.has(name)) continue;
    record.virginity = FIRST_PARTNER_UNKNOWN;
    changed = true;
  }
  return changed;
}

export function normalizeSireRecord(raw, minutesPassed = 0) {
  const value = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const parsed = parseRaceDescriptor(value.race || '人类');
  const race = parsed.race || '人类';
  const ancestry = getBloodlineInfo(race, value.bloodline ?? parsed.bloodline ?? null, value.bloodlineSource || null);
  const age = readAge(value.age);
  const changedAt = readAge(value.bodyChangedAtAge);
  const reserveAt = value.reserveAt !== null && value.reserveAt !== undefined && Number.isFinite(Number(value.reserveAt))
    ? Math.max(0, Number(value.reserveAt))
    : Math.max(0, Number(value.createdAt) || 0);
  return {
    race,
    bloodline: ancestry.bloodline,
    bloodlineSource: ancestry.bloodlineSource,
    derivedType: value.derivedType ? String(value.derivedType).trim() || null : (parsed.derivedType || null),
    age,
    // 1.8.2 以前 bsGrowBody 的生日门槛；1.8.3 起不再使用，旧值只留着
    ...(changedAt !== null ? { bodyChangedAtAge: changedAt } : {}),
    bodySize: clampIndividualBodySize(value.bodySize),
    isHere: value.isHere !== false,
    descriptions: {
      normalDescription: normalizeDescriptionList(value.descriptions?.normalDescription, minutesPassed),
    },
    source: SIRE_SOURCES.includes(value.source) ? value.source : 'manual',
    spermQuality: normalizeSpermQuality(value.spermQuality),
    // 精量（1.6.0）：一般不存
    ...(normalizeSemenVolume(value.semenVolume) !== 1 ? { semenVolume: normalizeSemenVolume(value.semenVolume) } : {}),
    // 剑偏移（1.2.4）：剑 ＝ 体型 ＋ 偏移；扶她也存在精方这份
    swordOffset: normalizeSwordOffset(value.swordOffset),
    // 存量：上次射精后剩下的比例与记下它的分钟数，目前存量按时间惰性推算（getSireQualityState）
    reserve: normalizeReserve(value.reserve),
    reserveAt,
    // 最后一次射精（1.8.3）：禁欲天数从这里算；旧档只有 reserveAt，拿它起头
    lastEjaculationAt: value.lastEjaculationAt !== null && value.lastEjaculationAt !== undefined && Number.isFinite(Number(value.lastEjaculationAt))
      ? Math.max(0, Number(value.lastEjaculationAt)) : reserveAt,
    // 作弊：当下品质恒等于档案品质，不受季节、精力周期、存量与禁欲影响；只有使用者在注册页能开。要改品质到变量页改档案
    alwaysPeak: value.alwaysPeak === true,
    // 生效中的药（1.5.4，精方那侧：避孕、助孕、催情）；结构同卵方的 base.reproEffects，到期在读的时候滤掉
    reproEffects: normalizeReproEffects(value.reproEffects),
    // 药对他有没有效（1.8.0），见 tools.js didDrugWork
    ...(value.drugResponses && typeof value.drugResponses === 'object' ? { drugResponses: value.drugResponses } : {}),
    // 作弊：胎儿守护。这位精方在场时，他的胎儿健康慢慢回到平稳（见 isSireGuarding）；只有使用者在注册页能开
    fetalGuard: value.fetalGuard === true,
    // 剑的外形与锁住（1.6.0）：只存不是预设值的
    ...normalizeSwordTraits(value),
    // 季节时钟起点（分钟）；没有季节的种族与扶她为 null
    seasonOrigin: hasSeasonOrigin(value) ? Math.round(Number(value.seasonOrigin)) : null,
    ...normalizeSireExperience(value),
    talents: normalizeTalentList(value.talents),
    // 混血平手随父（1.6.4）：由万族相容的母亲生下的孩子注册成精方时带过来，见 race_config.js pickDominantRaceName
    ...(value.paternalTie === true ? { paternalTie: true } : {}),
    // 技能（1.4.2）：精方不追踪，不会自己练，只在注册时由模型判断或在变量页手动改；只能有通用与精方专属的技能
    skills: normalizeSkillList(value.skills),
    // 由孩子注册来的（1.4.2）：哪位母亲的第几个孩子
    ...(value.childSource && typeof value.childSource === 'object' && String(value.childSource.motherName || '').trim()
      && Number.isInteger(Number(value.childSource.childIndex))
      ? { childSource: { motherName: String(value.childSource.motherName).trim(), childIndex: Number(value.childSource.childIndex) } }
      : {}),
    createdAt: Math.max(0, Number(value.createdAt) || 0),
    // 身边的冷热（1.8.2）：剧情设的局部环境与到期分钟；扶她记在卵方那份
    ...normalizeEnvHeatFields(value),
    // 转化（1.5.1）：精方也能转化，结构同卵方的 base.transforming 与 profile.derivedTransforms
    ...(value.transforming && typeof value.transforming === 'object' && Number.isFinite(Number(value.transforming.untilMinutes))
      ? { transforming: { ...value.transforming } }
      : {}),
    // 身体数值、需求、衣柜、日记与心情（1.8.3）：只有纯精方有，双身份在卵方那份
    ...(value.profile && typeof value.profile === 'object' && !Array.isArray(value.profile) ? { profile: normalizeSireProfile(value.profile) } : {}),
    ...(typeof value.pouch === 'boolean' ? { pouch: value.pouch } : {}),
    ...(normalizeDerivedTransformLog(value.derivedTransforms).length ? { derivedTransforms: normalizeDerivedTransformLog(value.derivedTransforms) } : {}),
  };
}

/** 推进时间时精方也跟着长大（1.3.1 起；以前停在建档时的年龄）；没填年龄的维持 null */
export function advanceSireAges(chatState, days) {
  const sires = chatState?.sires;
  if (!sires || typeof sires !== 'object' || !(Number(days) > 0)) return;
  for (const record of Object.values(sires)) {
    const age = readAge(record?.age);
    if (age !== null) record.age = age + Number(days) / 365;
  }
}

export function normalizeSires(raw, minutesPassed = 0) {
  const sires = createEmptySires();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return sires;
  for (const [key, value] of Object.entries(raw)) {
    const name = String(key || '').trim();
    if (!name || !value || typeof value !== 'object') continue;
    sires[name] = normalizeSireRecord(value, minutesPassed);
  }
  return sires;
}

export function getSireRecord(chatState, name) {
  const key = String(name || '').trim();
  const sires = chatState?.sires;
  if (!key || !sires || typeof sires !== 'object') return null;
  return Object.prototype.hasOwnProperty.call(sires, key) ? sires[key] : null;
}

/**
 * 精方的生理资料：同名卵方优先（扶她读卵方），其次精方档案；都没有回传 null（一次性对象）。
 * 回传的 base 只含建档会带入的栏位，spermQuality 一律取精方档案（卵方没有这个栏位）。
 */
export function resolveSireBase(chatState, name) {
  const key = String(name || '').trim();
  if (!key) return null;
  const sire = getSireRecord(chatState, key);
  const character = chatState?.characters && Object.prototype.hasOwnProperty.call(chatState.characters, key)
    ? chatState.characters[key]
    : null;
  const quality = normalizeSpermQuality(sire?.spermQuality);
  const swordOffset = normalizeSwordOffset(sire?.swordOffset);
  if (character?.profile?.base) {
    const base = character.profile.base;
    return {
      kind: 'character',
      base: {
        race: base.race,
        bloodline: base.bloodline,
        bloodlineSource: base.bloodlineSource,
        derivedType: base.derivedType ? String(base.derivedType) : null,
        bodySize: base.bodySize,
        age: base.age,
        isHere: base.isHere !== false,
      },
      spermQuality: quality,
      swordOffset,
    };
  }
  if (sire) {
    return {
      kind: 'sire',
      base: {
        race: sire.race,
        bloodline: sire.bloodline,
        bloodlineSource: sire.bloodlineSource,
        derivedType: sire.derivedType,
        bodySize: sire.bodySize,
        age: sire.age,
        isHere: sire.isHere !== false,
      },
      spermQuality: quality,
      swordOffset,
    };
  }
  return null;
}

/**
 * 扶她：同名卵方注册后，精方档案只留精方专属栏位（精子品质）。
 * 先建精方、后注册卵方时，档案里的种族、体型、描述、天赋都清掉，一律以卵方为准，免得留着旧资料。
 */
export function pruneFutaSireRecord(chatState, name) {
  const key = String(name || '').trim();
  const sire = getSireRecord(chatState, key);
  if (!sire || !chatState?.characters || !Object.prototype.hasOwnProperty.call(chatState.characters, key)) return false;
  // 先建精方、后注册卵方：最近对象与关系搬到卵方那份（1.8.1）；卵方已有的不盖掉
  const profile = chatState.characters[key]?.profile;
  if (profile && (sire.latestSexPartner || sire.emotionalMates || sire.marriageMates)) {
    const experience = profile.experience || {};
    profile.experience = {
      ...experience,
      latestSexPartner: experience.latestSexPartner || sire.latestSexPartner || null,
      emotionalMates: normalizeMateList([...(experience.emotionalMates || []), ...(sire.emotionalMates || [])]),
      marriageMates: normalizeMateList([...(experience.marriageMates || []), ...(sire.marriageMates || [])]),
    };
  }
  // 纯精方补登了卵方（1.8.3）：身体、衣柜、日记、心情等以他已有的为准，搬到卵方那份，精方档案不再留
  if (profile && sire.profile) applySharedProfile(chatState.characters[key], sire.profile);
  // 局部环境也搬过去（1.8.2）；卵方那份已经有就以那份为准
  if (profile && !profile.envHeat) Object.assign(profile, normalizeEnvHeatFields(sire));
  chatState.sires[key] = normalizeSireRecord({
    spermQuality: sire.spermQuality,
    // 插入方的初次留在精方档案：卵方的 virginity 是被插入的初次，处女膜画面读它
    virginity: sire.virginity,
    swordOffset: sire.swordOffset,
    semenVolume: sire.semenVolume,
    alwaysPeak: sire.alwaysPeak,
    fetalGuard: sire.fetalGuard,
    ...normalizeSwordTraits(sire),
    reserve: sire.reserve,
    reserveAt: sire.reserveAt,
    lastEjaculationAt: sire.lastEjaculationAt,
    source: sire.source,
    createdAt: sire.createdAt,
  });
  return true;
}

/** 先天天赋的来源：同名卵方（含扶她）读卵方，其次精方档案；一次性对象没有 */
export function getParentTalents(chatState, name) {
  const key = String(name || '').trim();
  if (!key) return [];
  const character = chatState?.characters && Object.prototype.hasOwnProperty.call(chatState.characters, key)
    ? chatState.characters[key]
    : null;
  if (character) return normalizeTalentList(character.profile?.talents);
  return normalizeTalentList(getSireRecord(chatState, key)?.talents);
}

function formatSireRace(record) {
  const race = String(record?.race || '人类');
  return record?.derivedType ? `[${record.derivedType}]${race}` : race;
}

/** 胎儿守护（作弊）：这位精方开了守护且在场；扶她看卵方本人在不在场 */
export function isSireGuarding(chatState, name) {
  const sire = getSireRecord(chatState, name);
  if (sire?.fetalGuard !== true) return false;
  return resolveSireBase(chatState, name)?.base?.isHere !== false;
}

/** 胎儿的遗传父方：嵌合胎取全部来源，其余拆 fathers（「甲×乙」） */
export function getFetusFatherNames(fetus) {
  const sources = Array.isArray(fetus?.chimera?.fatherSources) ? fetus.chimera.fatherSources : [];
  const names = sources.length > 0 ? sources : String(fetus?.fathers || '').split('×');
  return [...new Set(names.map((name) => String(name || '').trim()).filter(Boolean))];
}

/** 正在守护这一胎的父方名字（嵌合胎有一位在场就算）；没有回空字串 */
export function getGuardingSire(chatState, fetus) {
  return getFetusFatherNames(fetus).find((name) => isSireGuarding(chatState, name)) || '';
}

/** 当前胎儿的遗传父方与认定父亲：嵌合胎的「A × B」拆开 */
function collectFetusFatherNames(chatState) {
  const names = new Set();
  for (const character of Object.values(chatState?.characters || {})) {
    for (const fetus of (Array.isArray(character?.profile?.pregnant?.fetuses) ? character.profile.pregnant.fetuses : [])) {
      for (const part of String(fetus?.fathers || '').split('×')) if (part.trim()) names.add(part.trim());
      if (fetus?.selectedFather) names.add(String(fetus.selectedFather).trim());
    }
  }
  return names;
}

/**
 * 送进追踪与主流的精方清单。只送这一轮用得到的，不送整张表：
 * - 在场：完整档案与描述；带 * 的字段超过一天没更新时列在 staleFields
 * - 不在场：只有是当前胎儿的父亲／认定父亲，或最近讯息提到名字时，才送一行摘要（不送描述）
 * 同名卵方（扶她）已在角色状态里，不重复送。
 */
export function buildSirePromptEntries(chatState, { recentText = '', guide = '', minutesPassed = null, genitalDetail = true } = {}) {
  const sires = chatState?.sires;
  if (!sires || typeof sires !== 'object') return [];
  const now = minutesPassed != null && Number.isFinite(Number(minutesPassed)) ? Number(minutesPassed) : (Number(chatState?.minutesPassed) || 0);
  const starred = new Set(parseDescriptionGuideFields(guide).filter((field) => field.starred).map((field) => field.name));
  const fathers = collectFetusFatherNames(chatState);
  const text = String(recentText || '');
  const entries = [];
  for (const [name, record] of Object.entries(sires)) {
    if (chatState?.characters && Object.prototype.hasOwnProperty.call(chatState.characters, name)) continue;
    const qualityState = getSireQualityState(chatState, name, { minutesPassed: now });
    // 天生体质看档案品质；此刻的状态（存量、季节、高峰）在 condition
    const virility = describeSpermQuality(record.spermQuality);
    const condition = describeSireCondition(qualityState);
    const summary = {
      name,
      race: formatSireRace(record),
      ...(record.age !== null && record.age !== undefined ? { age: Math.round(record.age * 100) / 100 } : {}),
      // 转化中（1.5.1）：给模型一句话与剩余时数
      ...(record.transforming ? { transforming: `${describeDerivedTransform(record.transforming)}，约剩 ${Math.max(0, Math.ceil((Number(record.transforming.untilMinutes) - now) / 60))} 小时` } : {}),
      ...(record.bodySize ? { bodySize: record.bodySize } : {}),
      // 身边的冷热（1.8.2）：只送剧情设定的，跟季节走的不重复
      ...(record.isHere !== false && getEnvHeatInfo(chatState, name).envHeat ? { environment: describeEnvHeat(getEnvHeatInfo(chatState, name)) } : {}),
      ...(virility ? { virility } : {}),
      ...(condition ? { condition } : {}),
      // 经历与关系（1.8.1）：初次没记录就不送
      ...(record.virginity !== undefined ? { virginity: describeFirstPartner(record.virginity, '童贞') } : {}),
      ...(record.latestSexPartner ? { latestSexPartner: record.latestSexPartner } : {}),
      ...(record.emotionalMates ? { emotionalMates: record.emotionalMates } : {}),
      ...(record.marriageMates ? { marriageMates: record.marriageMates } : {}),
      // 剑只送文字：模型看不懂偏移数字。强精中照暂时加大后的尺寸
      ...(describeSireSword(record, now, record.race, { detail: genitalDetail }) ? { sword: describeSireSword(record, now, record.race, { detail: genitalDetail }) } : {}),
      // 生效中的药（1.5.4）：药名、效果与剩多久
      ...(describeReproEffects({ base: record }, now).length ? { activeDrugs: describeReproEffects({ base: record }, now) } : {}),
    };
    if (record.isHere !== false) {
      const list = record.descriptions?.normalDescription || [];
      // 天赋给模型看名字与方向，不给经验数字；对应部位精方身体没有的（卵方专属）标成隐性
      const talents = (record.talents || [])
        .filter((talent) => talent.level !== 0)
        .map((talent) => {
          const definition = resolveSkillDefinition(chatState?.skillCatalog, talent.skillId);
          const latent = definition && !canBodyHaveSkill(definition, { hasWomb: false, hasSword: true });
          return `${definition?.name || `技能 #${talent.skillId}`}（${getTalentLabel(talent)}${latent ? '，隐性' : ''}）`;
        });
      const skills = (record.skills || [])
        .map((skill) => `${resolveSkillDefinition(chatState?.skillCatalog, skill.skillId)?.name || `技能 #${skill.skillId}`} Lv${skill.level}`);
      const stale = getStaleDescriptionFields(list, now).filter((field) => starred.has(field));
      entries.push({
        ...summary,
        isHere: true,
        descriptions: descriptionListToObject(list),
        ...(talents.length > 0 ? { talents } : {}),
        ...(skills.length > 0 ? { skills } : {}),
        ...(stale.length > 0 ? { staleFields: stale } : {}),
      });
    } else if (fathers.has(name) || (name && text.includes(name))) {
      entries.push({ ...summary, isHere: false });
    }
  }
  return entries;
}

/**
 * 注册页建立或更新精方。内容没变的描述字段保留原本的 updatedAt，免得一存档就把「行动」刷成刚更新。
 * 同名卵方（扶她）只存精方专属栏位，种族、体型、描述一律以卵方为准。
 */
export function upsertSireRecord(chatState, name, fields = {}, { source = 'manual' } = {}) {
  const key = String(name || '').trim();
  if (!chatState || !key) return { applied: false, message: '请先填写精方名字。' };
  if (!chatState.sires || typeof chatState.sires !== 'object') chatState.sires = createEmptySires();
  const now = Number(chatState.minutesPassed) || 0;
  const previous = getSireRecord(chatState, key);
  const isFuta = Boolean(chatState.characters && Object.prototype.hasOwnProperty.call(chatState.characters, key));
  const previousList = previous?.descriptions?.normalDescription || [];
  const nextList = isFuta ? [] : (fields.descriptions || []).map((entry) => {
    const old = previousList.find((item) => item.name === entry.name);
    return { name: entry.name, value: entry.value, updatedAt: old && old.value === entry.value ? old.updatedAt : now };
  });
  chatState.sires[key] = normalizeSireRecord({
    ...(previous || {}),
    ...(fields.spermQuality !== undefined && fields.spermQuality !== null ? { spermQuality: fields.spermQuality } : {}),
    ...(fields.swordOffset !== undefined && fields.swordOffset !== null ? { swordOffset: fields.swordOffset } : {}),
    ...(fields.semenVolume !== undefined && fields.semenVolume !== null ? { semenVolume: fields.semenVolume } : {}),
    ...(!isFuta && !previous && typeof fields.pouch === 'boolean' ? { pouch: fields.pouch } : {}),
    ...(typeof fields.alwaysPeak === 'boolean' ? { alwaysPeak: fields.alwaysPeak } : {}),
    ...(typeof fields.fetalGuard === 'boolean' ? { fetalGuard: fields.fetalGuard } : {}),
    // 经历与关系（1.8.1）：有给才改；扶她只收插入方的初次
    ...Object.fromEntries(['virginity', ...(isFuta ? [] : ['latestSexPartner', 'emotionalMates', 'marriageMates'])]
      .filter((field) => fields[field] !== undefined).map((field) => [field, fields[field]])),
    // 剑的外形：有给才改（给了预设值就是改回预设）
    ...Object.fromEntries(SWORD_TRAIT_FIELDS.filter((key) => fields[key] !== undefined && fields[key] !== null).map((key) => [key, fields[key]])),
    ...(isFuta ? {} : {
      race: fields.race || previous?.race || '人类',
      bloodline: fields.race ? null : previous?.bloodline,
      bloodlineSource: fields.race ? null : previous?.bloodlineSource,
      derivedType: fields.race ? null : previous?.derivedType,
      age: fields.age,
      bodySize: fields.bodySize,
      isHere: fields.isHere,
      ...(fields.talents !== undefined ? { talents: fields.talents } : {}),
      ...(fields.skills !== undefined ? { skills: fields.skills } : {}),
    }),
    descriptions: { normalDescription: nextList },
    source: previous?.source || source,
    createdAt: previous ? previous.createdAt : now,
    ...(previous ? {} : { reserve: 1, reserveAt: now, lastEjaculationAt: now }),
    profile: isFuta ? undefined : previous?.profile || createSireProfile(),
  }, now);
  // 季节起点：新建档或改了种族时，对齐主血统相同的已注册者（只在这时对齐一次）；扶她读卵方，不存
  const record = chatState.sires[key];
  const raceChanged = Boolean(previous && !isFuta && fields.race && previous.race !== record.race);
  if (isFuta) record.seasonOrigin = null;
  else if (!previous || raceChanged || !hasSeasonOrigin(record)) record.seasonOrigin = resolveSireSeasonOrigin(chatState, key, record, now);
  const verb = previous ? '已更新' : '已建立';
  return {
    applied: true,
    created: !previous,
    message: isFuta
      ? `${verb}精方 ${key}：同名卵方已注册（扶她），种族、体型、在场与描述读卵方。`
      : `${verb}精方 ${key}（${formatSireRaceDescriptor(chatState.sires[key])}）。`,
  };
}

export function deleteSireRecord(chatState, name) {
  const key = String(name || '').trim();
  if (!getSireRecord(chatState, key)) return { applied: false, message: `没有名为 ${key} 的精方。` };
  delete chatState.sires[key];
  return { applied: true, message: `已删除精方 ${key}；既有胎儿与孩子保留当时的父方快照。` };
}

/** 档案转回注册页的种族栏：明确比例的混血写成「精灵25%x人类75%」，再加衍生前缀，存回去能还原 */
export function formatSireRaceDescriptor(record) {
  const race = String(record?.race || '人类');
  const entries = Object.entries(record?.bloodline || {});
  const body = entries.length > 1 && record?.bloodlineSource !== 'estimated'
    ? entries.map(([name, share]) => `${name}${Number((share * 100).toFixed(2))}%`).join('x')
    : race;
  return record?.derivedType ? `[${record.derivedType}]${body}` : body;
}
