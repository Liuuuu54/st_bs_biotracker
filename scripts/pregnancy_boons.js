// 妊娠增益（1.7.6，取代「扩容」症状）：需求慢积五种、耐痛、孕期光环。
//
// 存在 pregnant.boons：
//   need  需求慢积与耐痛共用一格 { key, since, until }，key 见 NEED_BOON_KEYS
//   halo  孕期光环自己一格 { since, until, target }，target 是她认定的父亲，只给引擎比对，不送提示词
// pregnant.boonCare 是跨日前的照料与陪伴累计 { good, bad, company }，每个故事日掷完就清。
//
// 这里只放常数与纯函式；何时掷、何时结束在 tools.js（settlePregnancyBoons／rollPregnancyBoons）。
import { getPrenatalCareKey, knowsPregnancy } from './fetal_health.js';
import { isFetusKnownToCharacter } from './maternal_body.js';
import { PREGNANCY_STAGES } from './stage_config.js';

// ---- 可调数值（都还没用实机校准）----
/** 慢积：那一项随时间的累积乘这个 */
export const BOON_NEED_FACTOR = 0.7;
/** 耐痛：胎动、假宫缩的痛乘这个 */
export const BOON_PAIN_FACTOR = 0.8;
/** 孕期光环：与认定的父亲交合时，契合累积乘这个 */
export const BOON_HALO_FACTOR = 1.25;
/** 持续天数：下限～上限之间均匀抽 */
export const BOON_DAYS = Object.freeze([3, 5]);
/** 每个故事日的获得机率（照顾得好才掷）；孕中期最高，没列的阶段不触发 */
export const NEED_BOON_STAGE_CHANCE = Object.freeze({ 孕早期: 0.12, 孕中期: 0.3, 孕晚期: 0.16, 临产期: 0.1, 逾期: 0.06, 延产期: 0.06 });
/** 每个故事日的光环机率（有对方陪伴才掷） */
export const HALO_STAGE_CHANCE = Object.freeze({ 孕早期: 0.25, 孕中期: 0.5, 孕晚期: 0.35, 临产期: 0.25, 逾期: 0.15, 延产期: 0.15 });
/** 一个故事日里同在一处满这么多分钟算陪伴；当天与他交合也算 */
export const HALO_COMPANY_MINUTES = 60;
/** 跨日前累积到这么多照料分才算照顾得好（「高」处理到「无」1 分、「中」处理到「无」0.5 分） */
export const BOON_CARE_POINTS = 1;

/** 需求慢积能落的项目；尿、便、饿、渴不做 */
export const SLOW_NEED_KEYS = Object.freeze(['sleep', 'odor', 'companionship', 'flux', 'milk']);
export const NEED_BOON_KEYS = Object.freeze([...SLOW_NEED_KEYS, 'pain']);

/** 产前护理：这几档算有在照顾；疏忽、虐孕算照顾不好 */
export const BOON_CARED_LEVELS = Object.freeze(['normal', 'attentive', 'devoted']);
const DEVOTED_CARE_LEVELS = Object.freeze(['attentive', 'devoted']);
const POOR_CARE_LEVELS = Object.freeze(['neglect', 'abusive']);

const nameOf = (value) => String(value || '').trim();
const splitNames = (value) => nameOf(value).split('×').map(nameOf).filter(Boolean);

/** 有增益的阶段：胚前期还没有任何症状，不给；进产兆前驱就结束 */
export const BOON_STAGES = Object.freeze(PREGNANCY_STAGES.filter((stage) => stage !== '胚前期'));

export function isBoonStage(profile) {
  return BOON_STAGES.includes(String(profile?.base?.stage || ''))
    && (Array.isArray(profile?.pregnant?.fetuses) ? profile.pregnant.fetuses : []).some((fetus) => fetus && !fetus.pendingImplantation);
}

/** 这个增益占着哪几个症状键：阻塞、快积不能落在同一项需求 */
export function getBoonConflictKeys(key) {
  if (key === 'flux') return ['fluxPositive', 'fluxNegative'];
  return SLOW_NEED_KEYS.includes(key) ? [key] : [];
}

export function hasNeedBoon(profile, key) {
  return profile?.pregnant?.boons?.need?.key === key && isBoonStage(profile);
}

/**
 * 慢积倍率：只乘「随时间的累积」，是独立的一个因子，与种族步调、体型系数、快积各自相乘。
 * from／to 是这段累积的起讫（系统时钟分钟）：增益在途中到期的，只有生效的那一段打折。
 */
export function getNeedSlowFactor(profile, key, from = NaN, to = NaN) {
  if (!SLOW_NEED_KEYS.includes(key) || !hasNeedBoon(profile, key)) return 1;
  if (!(to > from)) return BOON_NEED_FACTOR;
  const { since, until } = profile.pregnant.boons.need;
  const covered = Math.max(0, Math.min(to, Number(until)) - Math.max(from, Number(since)));
  return 1 - (1 - BOON_NEED_FACTOR) * Math.min(1, covered / (to - from));
}

/** 照料补偿：慢积让处理机会变少，那一项的加分除回来。只补增益这一份，不看种族与环境的步调 */
export function getBoonCareFactor(profile, key) {
  return SLOW_NEED_KEYS.includes(key) && hasNeedBoon(profile, key) ? 1 / BOON_NEED_FACTOR : 1;
}

/** 和她有过交合纪录的人；「不明」「前男友」这类写法也算一个人 */
function listPartners(profile) {
  const names = new Set();
  for (const [name, record] of Object.entries(profile?.intimacy && typeof profile.intimacy === 'object' ? profile.intimacy : {})) {
    if (Number(record?.count) > 0 || record?.seeded) names.add(nameOf(name));
  }
  for (const key of ['latestSexPartner', 'virginity']) names.add(nameOf(profile?.experience?.[key]));
  names.delete('');
  return [...names];
}

/**
 * 光环的对象：各胎心里认定的父亲。从没认定过的那一胎，只有「她知道怀孕、只和一人有交合纪录、且他就是生父」才预设给他。
 * 回传值带着生父资讯，只供引擎与存档使用，不得写进提示词、工具回传或通知。
 */
export function getHaloTargets(profile) {
  const targets = new Set();
  const partners = knowsPregnancy(profile) ? listPartners(profile) : [];
  for (const fetus of Array.isArray(profile?.pregnant?.fetuses) ? profile.pregnant.fetuses : []) {
    if (!isFetusKnownToCharacter(fetus)) continue;
    const claimed = splitNames(fetus.selectedFather);
    if (claimed.length) {
      for (const name of claimed) targets.add(name);
      continue;
    }
    // 有认定纪录却没有名字：她说过不知道是谁，不替她预设
    if (Array.isArray(fetus.paternityClaims) && fetus.paternityClaims.length) continue;
    const fathers = splitNames(fetus.fathers);
    if (partners.length === 1 && fathers.length === 1 && fathers[0] === partners[0]) targets.add(partners[0]);
  }
  return [...targets];
}

/** 与 partner 交合时契合累积的倍率 */
export function getHaloIntimacyFactor(profile, partner, now = 0) {
  const halo = profile?.pregnant?.boons?.halo;
  const name = nameOf(partner);
  if (!halo || !name || halo.target !== name || !(Number(halo.until) > now) || !isBoonStage(profile)) return 1;
  return getHaloTargets(profile).includes(name) ? BOON_HALO_FACTOR : 1;
}

/** 照顾得好不好。burst＝有需求正在爆、strained＝有需求在满以上；代谢免疫的只看产前护理 */
export function judgeBoonCare(profile, { burst = false, strained = false, routine = false } = {}) {
  const care = profile?.pregnant?.boonCare || {};
  const level = getPrenatalCareKey(profile?.pregnant, profile?.belief);
  if (burst || Number(care.bad) > 0 || POOR_CARE_LEVELS.includes(level)) return 'poor';
  if (strained) return 'plain';
  if (Number(care.good) >= BOON_CARE_POINTS || DEVOTED_CARE_LEVELS.includes(level)) return 'good';
  // 一次跳过很久（或代谢免疫）没有逐项处理的纪录，照产前护理判断
  return routine && BOON_CARED_LEVELS.includes(level) ? 'good' : 'plain';
}

export function rollBoonMinutes(random = Math.random) {
  return Math.round((BOON_DAYS[0] + (BOON_DAYS[1] - BOON_DAYS[0]) * random()) * 1440);
}

/** 拿掉到 now 为止已经过期的格子 */
export function dropExpiredBoons(profile, now) {
  const boons = profile?.pregnant?.boons;
  if (!boons) return;
  const kept = Object.fromEntries(Object.entries(boons).filter(([, item]) => item && Number(item.until) > now));
  if (Object.keys(kept).length !== Object.keys(boons).length) profile.pregnant.boons = Object.keys(kept).length ? kept : null;
}

/** 载入存档时：只留合法的格子，都没有就是 null */
export function normalizePregnancyBoons(value) {
  const clean = (item) => {
    const since = Number(item?.since);
    const until = Number(item?.until);
    return item && typeof item === 'object' && Number.isFinite(since) && Number.isFinite(until) && until > since ? { since, until } : null;
  };
  const need = NEED_BOON_KEYS.includes(value?.need?.key) ? clean(value.need) : null;
  const halo = nameOf(value?.halo?.target) ? clean(value.halo) : null;
  if (!need && !halo) return null;
  return {
    ...(need ? { need: { key: value.need.key, ...need } } : {}),
    ...(halo ? { halo: { ...halo, target: nameOf(value.halo.target) } } : {}),
  };
}
