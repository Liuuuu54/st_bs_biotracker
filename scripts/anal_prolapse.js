// 脱肛与肛裂（1.8.1）：宫脱（prolapse.js）的对称状态，只给肛门独立的外口。
// 泄殖腔与肛门分娩的肛门就是产道，一个开口只有一条数值：那两种布局只算 base.prolapse，这里存着的原样留着、不动。
// base.analProlapse 是 0–4 的小数，整数部分是分级（内痔本来就照脱出程度分四度，痔疮不另立数值）；
// base.analFissureUntil 是肛裂愈合的故事分钟。免疫跟宫脱共用，系统页各有独立开关。
// 来源：便秘时用力、第二产程用力与阴道娩出、剑太大的肛交与抽送、锁住硬拔、剧情。
// 影响：II 度起与肛裂期间排便排不干净；III 度起憋不久。大便不会因此完全排不出来，排不干净也不会反过来加重（免得停不下来）。
import { PROLAPSE_MAX, PROLAPSE_STRAIN } from './prolapse.js';
import { ANAL_BIRTH_CANAL_LAYOUTS, getCharacterOutletLayout } from './race_config.js';

export const ANAL_PROLAPSE_LABELS = Object.freeze(['正常', 'I 度·肛内坠胀', 'II 度·用力时脱出', 'III 度·脱出后要推回', 'IV 度·脱出推不回去']);
export const ANAL_FISSURE_DAYS = Object.freeze({ forced: 10, oversized: 7 });
export const ANAL_FISSURE_DIFF = 2.5; // 剑比鞘大这么多级，插入就会裂

const CONSTIPATION_PER_DAY = 0.45; // × 便秘程度（0–0.9）
const CONSTIPATION_CAP = 2.9; // 光靠便秘最多到 II 度
const SHARED_CONSTIPATION_FACTOR = 0.5; // 共用开口：便秘只小量加进宫脱
const PUSH_FACTOR = 0.5; // 第二产程用力分给肛门的一份；宫脱那份不减
const DELIVERY_STRAIN = 0.6; // 每阴道娩出一胎 × 胎重
const DAILY_RECOVERY = 0.15;
const LATE_PREGNANCY_RECOVERY = 0.25; // 子宫压着回流，好得慢
const LATE_STAGES = new Set(['孕晚期', '临产期', '逾期', '延产期', '产兆前驱', '第一产程', '第二产程']);
const REDUCE_TO = 2.5;
const SUPPORT_DEFAULT_HOURS = 14 * 24;
const REPAIR_REST_DAYS = 14;
const OUTSIDE = 3;

const number = (value) => (Number.isFinite(Number(value)) ? Number(value) : 0);
const round = (value) => Math.round(value * 1e6) / 1e6;
const until = (profile, key, now) => now !== null && now !== undefined && number(profile?.base?.[key]) > now;

let analProlapseEnabled = true;
export function setAnalProlapseEnabled(enabled) {
  analProlapseEnabled = enabled !== false;
}
export function isAnalProlapseEnabled() {
  return analProlapseEnabled;
}

/** 肛门是不是独立的开口 */
export function hasSeparateAnus(profile) {
  return Boolean(profile?.base) && !ANAL_BIRTH_CANAL_LAYOUTS.has(getCharacterOutletLayout(profile.base));
}
const active = (profile) => analProlapseEnabled && hasSeparateAnus(profile);

export function getAnalProlapseValue(profile) {
  return active(profile) ? Math.min(PROLAPSE_MAX, Math.max(0, number(profile.base.analProlapse))) : 0;
}
export function getAnalProlapseGrade(profile) {
  return Math.floor(getAnalProlapseValue(profile));
}
export function hasAnalFissure(profile, now = 0) {
  return active(profile) && until(profile, 'analFissureUntil', now);
}

/** 易脱系数：自然产次（每次 +10%，最多 ×2）× 护理托住减半 × 手术后休养 ×2 */
export function getAnalSusceptibility(profile, now = 0) {
  return Math.min(2, 1 + 0.1 * Math.max(0, number(profile?.experience?.naturalBirthExperience)))
    * (until(profile, 'analProlapseSupportUntil', now) ? 0.5 : 1)
    * (until(profile, 'analProlapseRestUntil', now) ? 2 : 1);
}

/** 加重脱肛；raw 未乘易脱系数（scaled=false 表示已乘过） */
export function addAnalProlapse(profile, raw, { now = 0, scaled = true, max = PROLAPSE_MAX } = {}) {
  const before = getAnalProlapseValue(profile);
  const amount = Math.max(0, number(raw)) * (scaled ? getAnalSusceptibility(profile, now) : 1);
  if (!active(profile) || profile.immune?.prolapse || amount <= 0 || before >= max) return 0;
  profile.base.analProlapse = round(Math.min(max, before + amount));
  return profile.base.analProlapse - before;
}

/** 肛裂：照较晚的那个愈合时间 */
export function addAnalFissure(profile, days, now = 0) {
  if (!active(profile) || profile.immune?.prolapse) return false;
  profile.base.analFissureUntil = Math.max(number(profile.base.analFissureUntil), Math.round(now + days * 1440));
  return true;
}

/** 第二产程用力分给肛门多少（宫脱的用力量，未乘易脱系数） */
export function getAnalPushStrain(profile, pushStrain, now) {
  return active(profile) ? pushStrain * PUSH_FACTOR * getAnalSusceptibility(profile, now) : 0;
}

/** 共用开口：便秘加进宫脱的量（未乘易脱系数）；当前宫脱已到上限就不加 */
export function getSharedConstipationStrain(profile, { constipation = 0, hours = 0, value = 0 } = {}) {
  if (!analProlapseEnabled || !profile?.base || hasSeparateAnus(profile)) return 0;
  return Math.min(Math.max(0, CONSTIPATION_CAP - value), CONSTIPATION_PER_DAY * SHARED_CONSTIPATION_FACTOR * constipation * hours / 24);
}

/**
 * 时间推进：先加用力的量（已乘易脱系数），再算其余时间。便秘期间不回复、慢慢加重，肛裂也不愈合；
 * 腹泻（irritated）只让肛裂不愈合，不加重脱肛。
 * 不便秘时自然回复，脱在外面（III 度起）的要托住才会慢慢回去。hours 是没在用力的时间，now 是这段时间的结尾。
 */
export function applyAnalProlapseTick(profile, { hours = 0, now = 0, strain = 0, constipation = 0, irritated = false, recoveryCoefficient = 1 } = {}) {
  if (!active(profile)) return;
  const base = profile.base;
  addAnalProlapse(profile, strain, { now, scaled: false });
  const span = Math.max(0, number(hours));
  const constipated = constipation > 0;
  if (base.analFissureUntil !== undefined && now !== null) {
    const start = now - span * 60;
    if ((constipated || irritated) && base.analFissureUntil > start) base.analFissureUntil = Math.round(base.analFissureUntil + span * 60);
    if (!(base.analFissureUntil > now)) delete base.analFissureUntil;
  }
  if (span > 0 && constipated) addAnalProlapse(profile, CONSTIPATION_PER_DAY * constipation * span / 24, { now, max: CONSTIPATION_CAP });
  else if (span > 0) {
    const value = getAnalProlapseValue(profile);
    const supported = until(profile, 'analProlapseSupportUntil', now);
    if (value > 0 && (value < OUTSIDE || supported)) {
      const perDay = DAILY_RECOVERY / Math.max(0.1, number(recoveryCoefficient) || 1)
        * (LATE_STAGES.has(String(base.stage || '')) ? LATE_PREGNANCY_RECOVERY : 1) * (supported ? 2 : 1);
      base.analProlapse = round(Math.max(0, value - perDay * span / 24));
    }
  }
  if (!base.analProlapse) delete base.analProlapse;
  if (now !== null) for (const key of ['analProlapseSupportUntil', 'analProlapseRestUntil']) if (base[key] !== undefined && !(base[key] > now)) delete base[key];
}

/** 阴道娩出一批胎儿 */
export function applyDeliveryAnalProlapse(profile, born, { now = null } = {}) {
  const raw = (Array.isArray(born) ? born : []).reduce((sum, fetus) => sum + DELIVERY_STRAIN * Math.min(3, Math.max(1, number(fetus?.weight) || 1)), 0);
  return addAnalProlapse(profile, raw, { now });
}

/** 排便排不干净的比例：II／III／IV 度 10／20／30%，肛裂怕疼不敢用力再 10% */
export function getAnalStoolRetention(profile, now = 0) {
  return 0.1 * Math.max(0, getAnalProlapseGrade(profile) - 1) + (hasAnalFissure(profile, now) ? 0.1 : 0);
}
/** 憋大便的时限：III 度起每级少 15%（脱在外面夹不紧） */
export function getAnalHoldFactor(profile) {
  return 1 - 0.15 * Math.max(0, getAnalProlapseGrade(profile) - 2);
}
/** 排便会不会疼：肛裂，或脱在外面 */
export function isStoolPainful(profile, now = 0) {
  return hasAnalFissure(profile, now) || getAnalProlapseGrade(profile) >= OUTSIDE;
}

/** 剧情处理（bsReproductiveCare target=analProlapse），操作与宫脱相同；回传 { ok, message } */
export function applyAnalProlapseAction(profile, action, { now = 0, hours } = {}) {
  if (!analProlapseEnabled) return { ok: false, message: '脱肛已在系统页关闭' };
  const before = getAnalProlapseValue(profile);
  const label = (value) => ANAL_PROLAPSE_LABELS[Math.floor(value)];
  if (PROLAPSE_STRAIN[action] !== undefined) {
    if (profile.immune?.prolapse) return { ok: false, message: '宫脱免疫（含脱肛），不会加重' };
    addAnalProlapse(profile, PROLAPSE_STRAIN[action], { now });
    return { ok: true, message: `脱肛 ${label(before)} → ${label(getAnalProlapseValue(profile))}` };
  }
  if (action === 'reduce') {
    if (before < OUTSIDE) return { ok: false, message: `${label(before)}，会自己缩回去，不必推回` };
    if (before >= PROLAPSE_MAX) return { ok: false, message: 'IV 度推不回去，要先 support 护理到消肿，或 repair' };
    profile.base.analProlapse = REDUCE_TO;
    return { ok: true, message: `推回：${label(before)} → ${label(REDUCE_TO)}；不护理的话用力还会再脱出来` };
  }
  if (action === 'support') {
    const span = Number(hours) > 0 ? Number(hours) : SUPPORT_DEFAULT_HOURS;
    profile.base.analProlapseSupportUntil = Math.round(now + span * 60);
    return { ok: true, message: `护理托住 ${Math.round(span / 24 * 10) / 10} 天：期间加重减半、回复加倍，脱在外面的也能慢慢回去` };
  }
  if (action === 'repair') {
    if (before <= 0 && !hasAnalFissure(profile, now)) return { ok: false, message: '肛门没有脱出或裂伤，不必修复' };
    for (const key of ['analProlapse', 'analFissureUntil', 'analProlapseSupportUntil']) delete profile.base[key];
    profile.base.analProlapseRestUntil = Math.round(now + REPAIR_REST_DAYS * 1440);
    return { ok: true, message: `修复：${label(before)} → 正常，裂伤一并愈合；之后 ${REPAIR_REST_DAYS} 天要休养，期间更容易再脱` };
  }
  return { ok: false, message: '认不出的操作' };
}

/** 给模型与画面看的文字；没事回空字串 */
export function describeAnalProlapse(profile, now = 0) {
  if (!active(profile)) return '';
  const grade = getAnalProlapseGrade(profile);
  const parts = [];
  if (grade > 0) parts.push(ANAL_PROLAPSE_LABELS[grade], [
    '久坐、用力时坠胀，外观看不出来（轻微内痔）',
    '排便用力时痔块会脱出来，之后自己缩回去；排便排不太干净',
    '脱出来的肉团要用手推回去，坐着、走路会磨到，排便疼、排不干净，也憋不久',
    '肉团一直露在外面、肿着推不回去，坐立都疼，排便疼、排不干净，也憋不久',
  ][grade - 1]);
  if (hasAnalFissure(profile, now)) parts.push('肛裂未愈，排便时刺痛、可能带一点血丝，会怕疼不敢用力');
  if (until(profile, 'analProlapseSupportUntil', now) && grade > 0) parts.push('目前有护理托住');
  if (until(profile, 'analProlapseRestUntil', now)) parts.push('修复后休养中，容易再脱');
  return parts.join('；');
}

/** 状态页的症状小标 */
export function listAnalSymptomBadges(profile, now = 0) {
  const grade = getAnalProlapseGrade(profile);
  const fissure = hasAnalFissure(profile, now);
  const plain = describeAnalProlapse(profile, now);
  if (!grade && !fissure) return [];
  const shortLabel = [grade ? (grade < 3 ? '痔疮' : '脱肛') : '', fissure ? '肛裂' : ''].filter(Boolean).join('·');
  const detail = grade ? `${['', 'I', 'II', 'III', 'IV'][grade]} 度` : '';
  return [{ id: 'anal:prolapse', type: 'anal', typeLabel: '肛门', glyph: '肛', shortLabel, icon: 'pain', flavor: '', plain, detail, tooltip: `肛门·${shortLabel}${detail ? `（${detail}）` : ''}：${plain}` }];
}
