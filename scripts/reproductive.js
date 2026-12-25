// Shared reproductive data contracts. Beliefs never overwrite physiological facts.
import { RECORD_LIMIT_DEFAULTS, normalizeRecordLimits, compactCognitionRecords } from './fetal_health.js';
import { findMostReliableDrug, getDrugReliability } from './repro_effects.js';
import { applyBeliefPatch, hasRealPregnancy, refreshCycleBelief, syncBeliefFathers, PSEUDO_KNOWN_DAYS } from './cognition.js';

// experience（1.3.0）：让她心境改变的经历，不限于怀孕（性爱里的主导或被迫、看到别人的孩子、爱人的话、失去孩子的阴影），心理变化多半挂在这里
export const COGNITION_METHODS = Object.freeze(['perception', 'guess', 'informed', 'test', 'prenatal', 'experience']);
export const EXPERIENCE_ACTIONS = Object.freeze(['cognition', 'date', 'breakup', 'marry', 'divorce', 'child', 'claim']);
/** 护理档位；1.7.6 起由 bsReproductiveCare target=policy 设定，cognition 附 prenatalCare 只留给旧呼叫（数值与说明见 fetal_health.js 的 PRENATAL_CARE_LEVELS） */
export const PRENATAL_CARE_KEYS = Object.freeze(['abusive', 'neglect', 'unaware', 'normal', 'attentive', 'devoted']);
/** 认知纪录附带的心理变化：每轴一个程度（与胎儿事件同一套写法） */
const PSY_SHIFT_PATTERN = /^(slight|significant|severe)_(increase|decrease)$/;
export const REPRODUCTIVE_DEFAULTS = Object.freeze({
  condomCapacity: 50, condomReliability: 0.95,
  // 生殖药物（1.5.3）：促排卵最多多排几颗、促分裂与促嵌合的最高倍率；避孕药与事后药的成功率写在药物名录（1.8.0）
  ovulationExtraEggsMax: 2, twinningMaxMultiplier: 3, chimeraMaxMultiplier: 5,
  // 自行验孕（1.8.0）：-1 不指定、0 没有、1 不太准、2 可靠，见 self_test.js
  selfTestLevel: -1,
  noticeBaseDays: 42, noticeMinDays: 28, noticeMaxDays: 280, noticeSpread: 0.6,
  noticeFetalWeight: 0.15, experienceCap: 10,
  noticeExperienceH: 0, noticeExperienceM: 0, noticeExperienceA: 0, noticeExperienceU: 0,
  laborExperienceM: 0, laborExperienceA: 0,
  noticeExperienceMin: 0.75, noticeExperienceMax: 1.25,
  laborExperienceMin: 0.9, laborExperienceMax: 1.1,
  // 契合度（精方计划 §6.5）：有效次数的半衰期、「还不熟悉」的基准值 c、同一场插入的去重间隔
  intimacyHalfLifeDays: 90, intimacyBaseline: 3, intimacyDedupeHours: 6,
  // 精方存量（1.2.4）：射精后存量回复的半衰期（人类，再乘物种经期倍率）、每次射精耗掉的比例
  sireReserveHalfLifeHours: 12, sireReserveDrain: 0.4,
  // 精方诱发滞育（1.6.4）：带沉睡之种的精方受孕后胚胎先睡的机率；0 关闭
  diapauseRate: 1,
  // 纪录堆（1.3.0）：胎儿事件与认知纪录的保存上限、每轮送出几条、钉选上限；角色多的卡调小
  ...RECORD_LIMIT_DEFAULTS,
});

export function normalizeReproductiveSettings(value = {}) {
  const result = { ...REPRODUCTIVE_DEFAULTS };
  for (const key of Object.keys(result)) {
    const n = value[key];
    if (typeof n === 'number' && Number.isFinite(n)) result[key] = n;
  }
  for (const key of ['condomReliability', 'diapauseRate']) result[key] = Math.max(0, Math.min(1, result[key]));
  result.ovulationExtraEggsMax = Math.max(0, Math.min(9, Math.floor(result.ovulationExtraEggsMax)));
  for (const key of ['twinningMaxMultiplier', 'chimeraMaxMultiplier']) result[key] = Math.max(1, Math.min(50, result[key]));
  result.selfTestLevel = Math.max(-1, Math.min(2, Math.round(result.selfTestLevel)));
  for (const key of ['condomCapacity', 'noticeFetalWeight']) result[key] = Math.max(0, result[key]);
  for (const key of ['noticeSpread', 'experienceCap']) result[key] = Math.max(0.001, result[key]);
  result.intimacyHalfLifeDays = Math.max(1, result.intimacyHalfLifeDays);
  result.intimacyBaseline = Math.max(0, result.intimacyBaseline);
  result.intimacyDedupeHours = Math.max(0, result.intimacyDedupeHours);
  result.sireReserveHalfLifeHours = Math.max(0.1, result.sireReserveHalfLifeHours);
  result.sireReserveDrain = Math.max(0, Math.min(1, result.sireReserveDrain));
  Object.assign(result, normalizeRecordLimits(result));
  result.noticeMinDays = Math.max(0, result.noticeMinDays);
  result.noticeMaxDays = Math.max(result.noticeMinDays, result.noticeMaxDays);
  result.noticeBaseDays = Math.max(result.noticeMinDays, Math.min(result.noticeMaxDays, result.noticeBaseDays));
  for (const prefix of ['notice', 'labor']) {
    result[`${prefix}ExperienceMin`] = Math.max(0.001, Math.min(1, result[`${prefix}ExperienceMin`]));
    result[`${prefix}ExperienceMax`] = Math.max(1, result[`${prefix}ExperienceMax`]);
  }
  return result;
}

// 可靠度只给模型分级、不给数字：它要知道这个世界的套子牢不牢、有没有事后药，但不该自己去算成败。0 即本世界没有这种手段
// 避孕药与事后药看药物名录里最可靠的那一种，名录里没有就是本世界没有
export function contraceptionLevels(value = {}, drugs = []) {
  const rateOf = (effect) => {
    const drug = findMostReliableDrug(drugs, effect);
    return drug ? getDrugReliability(drug) : 0;
  };
  const config = normalizeReproductiveSettings(value);
  const grade = (rate, [poor, unreliable]) => (rate <= 0 ? 'none' : rate >= 1 ? 'certain' : rate < poor ? 'poor' : rate < unreliable ? 'unreliable' : 'reliable');
  return {
    condom: grade(config.condomReliability, [0.5, 0.9]),
    emergency: grade(rateOf('emergency'), [0.3, 0.6]),
    pill: grade(rateOf('pill'), [0.3, 0.6]),
  };
}

export function normalizeMateList(value) {
  return [...new Set((Array.isArray(value) ? value : []).filter((x) => typeof x === 'string').map((x) => x.trim()).filter(Boolean))];
}

export function normalizeExperience(value = {}) {
  const result = { ...value, emotionalMates: normalizeMateList(value.emotionalMates), marriageMates: normalizeMateList(value.marriageMates) };
  delete result.emotionalMate;
  delete result.marriageMate;
  for (const key of ['pregnantExperience', 'naturalBirthExperience', 'surgicalBirthExperience', 'miscarriageExperience', 'abortionExperience']) {
    result[key] = Math.max(0, Math.floor(Number(value[key]) || 0));
  }
  // Fold the retired v4 preview bucket into miscarriage once; never retain a live bucket.
  result.miscarriageExperience += Math.max(0, Math.floor(Number(value.unclassifiedLossExperience) || 0));
  delete result.unclassifiedLossExperience;
  return result;
}

const RELATION_ACTIONS = Object.freeze(['date', 'breakup', 'marry', 'divorce']);

/** 关系更新一人；没有变动回传 null。卵方的 experience 与纯精方的档案共用 */
function updateMates(holder, action, partner) {
  const field = ['date', 'breakup'].includes(action) ? 'emotionalMates' : 'marriageMates';
  const add = ['date', 'marry'].includes(action);
  const mates = normalizeMateList(holder?.[field]);
  if (mates.includes(partner) === add) return null;
  return { ...holder, [field]: add ? [...mates, partner] : mates.filter((x) => x !== partner) };
}

/** 改名单里的一方：卵方（含扶她）写 profile.experience，纯精方写精方档案；没有档案或没有变动回 false */
function updateMatesOf(chatState, name, action, partner) {
  if (Object.hasOwn(chatState.characters || {}, name)) {
    const character = chatState.characters[name];
    const updated = updateMates(normalizeExperience(character.profile?.experience), action, partner);
    if (!updated) return false;
    chatState.characters[name] = { ...character, profile: { ...character.profile, experience: updated } };
    return true;
  }
  if (!Object.hasOwn(chatState.sires || {}, name)) return false;
  const updated = updateMates(chatState.sires[name], action, partner);
  if (!updated) return false;
  for (const field of ['emotionalMates', 'marriageMates']) if (!updated[field]?.length) delete updated[field];
  chatState.sires[name] = updated;
  return true;
}

/** 交往与婚姻是两个人的事（1.8.1）：对方也有档案就一起改；先前只记了一方的，再记一次会补齐 */
function updateRelation(chatState, name, action, partner) {
  const own = updateMatesOf(chatState, name, action, partner);
  const other = partner !== name && updateMatesOf(chatState, partner, action, name);
  if (!own && !other) return { applied: false, unchanged: true, message: '关系未变更。' };
  return { applied: true, message: other ? `关系已更新，${partner}那一方也已同步。` : '关系已更新。' };
}

export function normalizeCognitionRecords(value) {
  return (Array.isArray(value) ? value : []).filter((x) => x && COGNITION_METHODS.includes(x.method)
    && typeof x.time === 'string' && x.time.trim() && typeof x.content === 'string' && x.content.trim())
    .map((x) => ({ ...x, time: x.time.trim(), content: x.content.trim() }));
}

export function initializeCognitionRecords(records, minutesPassed = 0) {
  if (!Array.isArray(records) || normalizeCognitionRecords(records).length !== records.length) throw new Error('初始認知紀錄須為 time／method／content 有效的陣列。');
  return normalizeCognitionRecords(records).map((x, index) => ({
    time: x.time, method: x.method, content: x.content,
    id: `registration:${index}`, sequence: index + 1, source: 'registration',
    minutesPassed, storyDayIndex: Math.floor(minutesPassed / 1440),
  }));
}

export function psychologySide(stage) {
  if (stage === '产后恢复') return null;
  return /孕|产兆|产程|延产|回归/.test(String(stage || '')) ? 'preg' : 'mens';
}

/** 进入月经：认知纪录跨周期滚动保留（1.7.6），只清这一轮的周期推算与当次避孕；轮次加一，自然假孕的资格从头算 */
export function refreshCognition(profile) {
  profile.cognitionCycle = (Number(profile.cognitionCycle) || 0) + 1;
  refreshCycleBelief(profile);
}

/** 系统写进认知纪录堆的一条（封存旧的怀孕认知） */
export function pushCognitionRecord(profile, { time, method = 'experience', content, minutesPassed = 0, source = 'system', pin = false }, limits) {
  profile.cognitionRecords = normalizeCognitionRecords(profile.cognitionRecords);
  const sequence = (profile.cognitionRecords.at(-1)?.sequence || 0) + 1;
  profile.cognitionRecords.push({ id: `${profile.cognitionCycle || 0}:${sequence}`, sequence, source, time, method, content, minutesPassed, storyDayIndex: Math.floor(minutesPassed / 1440), ...(pin ? { pin: true } : {}) });
  compactCognitionRecords(profile, limits);
}

/** 胎父认定纪录：只增不改的白描，跟着胎儿与孩子长期保留；不合格的项目丢掉 */
export function normalizePaternityClaims(value) {
  if (!Array.isArray(value)) return [];
  return value
    .filter((x) => x && typeof x === 'object' && typeof x.content === 'string' && x.content.trim())
    .map((x) => ({
      time: String(x.time || '').trim(),
      content: x.content.trim(),
      minutesPassed: Math.max(0, Number(x.minutesPassed) || 0),
      ...(x.source ? { source: String(x.source) } : {}),
    }));
}

/**
 * 胎儿或孩子心里认定的父亲与纪录；对外说法写在纪录里。认定不改遗传真相（fathers），也不代表任何人知道真相。
 * 同一来源（同一则讯息重新追踪）只记一次，比照认知纪录。
 */
function recordPaternityClaim(target, args, time, source, minutesPassed) {
  const claims = normalizePaternityClaims(target.paternityClaims);
  if (source && claims.some((x) => x.source === source)) return false;
  claims.push({ time, content: args.content.trim(), minutesPassed, ...(source ? { source } : {}) });
  target.paternityClaims = claims;
  if (Object.hasOwn(args, 'selectedFather')) target.selectedFather = args.selectedFather === null ? null : args.selectedFather.trim();
  return true;
}

/**
 * shiftPsychology(profile, shifts, today, records) 由工具层提供：在 profile 上套用心理变化，
 * 回传 { effects: {轴: 实际变化}, notes: [没套用的原因] }。没提供时 psychology 参数一律不套用。
 */
export function recordExperience(chatState, args, source = '', { resolveFetus = (fetuses, index) => fetuses[index], shiftPsychology = null } = {}) {
  const fail = (message) => ({ applied: false, message: `bsRecordExperience skipped: ${message}` });
  if (typeof args?.female !== 'string' || !args.female.trim()) return fail('female 必填。');
  const female = args.female.trim();
  const character = Object.hasOwn(chatState.characters || {}, female) ? chatState.characters[female] : null;
  const { action, time } = args;
  if (!character) {
    // 纯精方（1.8.1）：只有关系四项；认知、孩子、胎父认定都是卵方的纪录
    if (!Object.hasOwn(chatState.sires || {}, female)) return fail('未知角色。');
    if (!RELATION_ACTIONS.includes(action)) return fail(`${female}是精方，只能记 ${RELATION_ACTIONS.join('、')}。`);
    if (typeof time !== 'string' || !time.trim()) return fail('action 或 time 无效。');
    if (Object.keys(args).some((x) => !['female', 'action', 'time', 'partner'].includes(x))) return fail('含不属于该 action 的参数。');
    if (typeof args.partner !== 'string' || !args.partner.trim()) return fail('partner 必填。');
    return updateRelation(chatState, female, action, args.partner.trim());
  }
  if (!EXPERIENCE_ACTIONS.includes(action)) return fail('action 或 time 无效。');
  if (action !== 'child' && (typeof time !== 'string' || !time.trim())) return fail('action 或 time 无效。');
  const fields = action === 'cognition' ? ['method', 'content', 'pin', 'prenatalCare', 'psychology', 'belief']
    : action === 'child' ? ['childIndex', 'name', 'content']
      : action === 'claim' ? ['fetusIndex', 'childIndex', 'content', 'selectedFather'] : ['partner'];
  const allowed = new Set(['female', 'action', 'time', ...fields]);
  if (Object.keys(args).some((x) => !allowed.has(x))) return fail('含不属于该 action 的参数。');
  const nonempty = (x) => typeof x === 'string' && x.trim().length > 0;
  if (action === 'cognition' && (!COGNITION_METHODS.includes(args.method) || !nonempty(args.content))) return fail('method 或 content 无效。');
  if (action === 'cognition' && Object.hasOwn(args, 'pin') && typeof args.pin !== 'boolean') return fail('pin 须为布尔值。');
  if (action === 'cognition' && Object.hasOwn(args, 'prenatalCare') && !PRENATAL_CARE_KEYS.includes(args.prenatalCare)) return fail(`prenatalCare 须为 ${PRENATAL_CARE_KEYS.join('、')}。`);
  if (action === 'cognition' && Object.hasOwn(args, 'psychology')) {
    const shifts = args.psychology;
    if (!shifts || typeof shifts !== 'object' || Array.isArray(shifts) || Object.keys(shifts).length === 0
      || Object.values(shifts).some((x) => !PSY_SHIFT_PATTERN.test(String(x)))) {
      return fail('psychology 须为 {轴: slight/significant/severe 加 _increase/_decrease}。');
    }
  }
  if (!['cognition', 'child', 'claim'].includes(action) && !nonempty(args.partner)) return fail('partner 必填。');
  if (action === 'child') {
    if (!Number.isInteger(args.childIndex) || !character.profile?.children?.[args.childIndex] || args.childIndex < 0) return fail('childIndex 无效。');
    if (!nonempty(args.name)) return fail('name 无效。');
  }
  if (action === 'claim') {
    const hasFetus = Object.hasOwn(args, 'fetusIndex');
    if (hasFetus === Object.hasOwn(args, 'childIndex')) return fail('fetusIndex 与 childIndex 须二择一。');
    if (!nonempty(args.content)) return fail('content 必填。');
    if (Object.hasOwn(args, 'selectedFather') && args.selectedFather !== null && !nonempty(args.selectedFather)) return fail('selectedFather 无效。');
    if (hasFetus) {
      const fetuses = Array.isArray(character.profile?.pregnant?.fetuses) ? character.profile.pregnant.fetuses : [];
      if (!Number.isInteger(args.fetusIndex) || args.fetusIndex < 0 || !resolveFetus(fetuses, args.fetusIndex)) return fail('fetusIndex 无效。');
    } else if (!Number.isInteger(args.childIndex) || args.childIndex < 0 || !character.profile?.children?.[args.childIndex]) return fail('childIndex 无效。');
  }
  const next = JSON.parse(JSON.stringify(character));
  const profile = next.profile;
  const minutesPassed = Math.max(0, Number(chatState.minutesPassed) || 0);
  let careSkipped = false;
  let psychologyNotes = [];
  let psychologyEffects = {};
  if (action === 'cognition') {
    profile.cognitionRecords = normalizeCognitionRecords(profile.cognitionRecords);
    if (source && profile.cognitionRecords.some((x) => x.source === source)) return { applied: false, unchanged: true, message: '认知来源已记录。' };
    const sequence = (profile.cognitionRecords.at(-1)?.sequence || 0) + 1;
    const storyDayIndex = Math.floor(minutesPassed / 1440);
    // 心理变化随这条认知一起套用：同一轴同一个故事日只算一次，按这一侧的三轴检查
    if (Object.hasOwn(args, 'psychology')) {
      const result = typeof shiftPsychology === 'function'
        ? shiftPsychology(profile, args.psychology, storyDayIndex, profile.cognitionRecords)
        : { effects: {}, notes: ['心理变化不可用'] };
      psychologyEffects = result.effects || {};
      psychologyNotes = result.notes || [];
    }
    profile.cognitionRecords.push({ id: `${profile.cognitionCycle || 0}:${sequence}`, sequence, source: source || 'manual',
      time: time.trim(), method: args.method, content: args.content.trim(), minutesPassed, storyDayIndex,
      ...(args.pin === true ? { pin: true } : {}),
      ...(Object.keys(psychologyEffects).length > 0 ? { psychology: psychologyEffects } : {}) });
    // 旧呼叫的 prenatalCare：以前同时代表知孕与护理，拆成认知与方针；没有妊娠（含假孕）时只记认知
    const legacyBelief = !Object.hasOwn(args, 'prenatalCare') || args.belief?.pregnancyBelief !== undefined ? null
      : { pregnancyBelief: args.prenatalCare === 'unaware' ? 'unaware' : 'convinced' };
    if (Object.hasOwn(args, 'belief') || legacyBelief) {
      const result = applyBeliefPatch(profile, { ...(args.belief || {}), ...(legacyBelief || {}) }, { resolveFetus });
      if (result.error) return fail(result.error);
      if (result.archived) {
        const last = profile.cognitionRecords.pop();
        pushCognitionRecord(profile, { time: time.trim(), content: `先前对怀孕的认知到此为止：${result.archived}`, minutesPassed }, chatState.reproductiveSettings);
        profile.cognitionRecords.push({ ...last, id: `${profile.cognitionCycle || 0}:${sequence + 1}`, sequence: sequence + 1 });
      }
      // 明确得知没有怀孕：自然假孕最多再撑几天；外力强制的照原定天数
      const pregnant = profile.pregnant;
      if (result.denied && profile.base?.stage === '假孕期' && pregnant?.pseudoNatural === true) {
        pregnant.pseudoDurationDays = Math.max(1, Math.min(Number(pregnant.pseudoDurationDays) || 84, Math.floor(Number(pregnant.pregnantDays) || 0) + PSEUDO_KNOWN_DAYS));
      }
    }
    compactCognitionRecords(profile, chatState.reproductiveSettings);
    if (Object.hasOwn(args, 'prenatalCare')) {
      if (args.prenatalCare === 'unaware') delete profile.pregnant?.prenatalCare;
      else if (hasRealPregnancy(profile) || profile.base?.stage === '假孕期') profile.pregnant.prenatalCare = args.prenatalCare;
      else careSkipped = true;
    }
    const psy = profile.psychology;
    const side = psychologySide(profile.base?.stage);
    if (psy?.enabled && side && Object.values(psy[side] || {}).some((x) => x === null)) {
      psy.pendingSide = side;
      psy.supplementOnly = true;
      psy.generation = (Number(psy.generation) || 0) + 1;
    }
  } else if (action === 'child') {
    profile.children[args.childIndex].name = args.name.trim();
  } else if (action === 'claim') {
    // next 是深拷贝：在拷贝里重新解析同一胎，才不会写到原物件上
    const target = Object.hasOwn(args, 'fetusIndex')
      ? resolveFetus(profile.pregnant.fetuses, args.fetusIndex)
      : profile.children[args.childIndex];
    if (!recordPaternityClaim(target, args, time.trim(), source, minutesPassed)) return { applied: false, unchanged: true, message: '认定来源已记录。' };
    syncBeliefFathers(profile);
  } else {
    return updateRelation(chatState, female, action, args.partner.trim());
  }
  chatState.characters[female] = next;
  const psychologyText = Object.keys(psychologyEffects).length > 0
    ? `心理变化：${Object.entries(psychologyEffects).map(([field, delta]) => `${field} ${delta > 0 ? '+' : ''}${delta}`).join('、')}。` : '';
  return { applied: true, message: action === 'cognition' ? `认知已记录；不代表内容客观正确。${careSkipped ? '目前没有已着床的胎儿，prenatalCare 没有记下。' : ''}${psychologyText}${psychologyNotes.length > 0 ? `心理没有套用：${psychologyNotes.join('；')}。` : ''}` : action === 'child' ? '孩子资料已更新。'
    : '胎父认定已记录；不改遗传父方，也不代表任何人知道真相。' };
}

export function syncPsychologyLifecycle(profile, previousStage, menstrualEntry = false) {
  const psychology = profile?.psychology;
  if (!psychology || !(psychology.enabled || Object.keys(psychology.stageProfiles || {}).length)) return;
  psychology.enabled = true;
  const stage = profile.base?.stage;
  const side = psychologySide(stage);
  const previousSide = psychologySide(previousStage);
  const newRound = (stage === '月经期' || menstrualEntry) && ['产后恢复', '假孕期'].includes(previousStage);
  if (side !== previousSide || newRound) {
    psychology.generation = (Number(psychology.generation) || 0) + 1;
    psychology.activeSide = side;
    if (side) {
      psychology[side] = {};
      delete psychology.stageProfiles?.[side];
      psychology.pendingSide = side;
    } else psychology.pendingSide = null;
  } else if (psychology.activeSide === undefined) psychology.activeSide = side;
}

export function experienceSnapshot(experience, includesCurrent = false) {
  const e = normalizeExperience(experience);
  const H = Math.max(0, e.pregnantExperience - (includesCurrent ? 1 : 0));
  const M = e.miscarriageExperience, A = e.abortionExperience, U = 0;
  return { H, M, A, U, complete: H >= M + A + U };
}

export function experienceFactor(snapshot, config, kind) {
  if (!snapshot?.complete) return 1;
  const g = (x) => Math.log1p(Math.min(Math.max(0, x), config.experienceCap));
  let power = 0;
  if (kind === 'notice') {
    power = config.noticeExperienceH * g(snapshot.H - snapshot.M - snapshot.A - snapshot.U)
      + config.noticeExperienceM * g(snapshot.M) + config.noticeExperienceA * g(snapshot.A) + config.noticeExperienceU * g(snapshot.U);
  } else power = config.laborExperienceM * g(snapshot.M) + config.laborExperienceA * g(snapshot.A);
  return Math.max(config[`${kind}ExperienceMin`], Math.min(config[`${kind}ExperienceMax`], Math.exp(power)));
}

export function naturalNoticeDays(sample, fetalCount) {
  const c = sample.config;
  const vitality = [1, 0.85, 0.93, 1, 1, 1, 1.08, 1.15][sample.vitalityLevel] || 1;
  const stress = [1, 1.15, 1.08, 1, 1, 0.93, 0.85, 0.85][sample.psyStressLevel] || 1;
  const days = c.noticeBaseDays * Math.exp(c.noticeSpread * sample.z) * vitality * stress
    / ((1 + c.noticeFetalWeight * Math.log(Math.max(1, fetalCount))) * experienceFactor(sample.experience, c, 'notice'));
  return Math.max(c.noticeMinDays, Math.min(c.noticeMaxDays, days));
}
