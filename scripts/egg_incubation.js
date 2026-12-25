import { SEASON_HEATS, listHeatSpans } from './calendar.js';
import { createSeededRandom } from './nourishment.js';
import { canonicalizeRaceName, getBaseRaceName, getMergedRacePhysiologyProfile, getRecoveryCoefficientByRace, pickDominantRaceName } from './race_config.js';

/**
 * 体外孵化计时（1.8.0）。每颗蛋自己计时，与母体的产后恢复无关。
 * 进度不逐日写回：只存「结算到哪一分钟、当时孵了几天」，要用时才算到当下，
 * 所以逐日推进与一次跳时必然同时破壳。环境改变时先结清到当下再换。
 */

const MINUTES_PER_DAY = 1440;

/** 各族的孵化天数，取自 1.7.6 的 56 × 恢复系数；独立保存，之后改恢复系数或孕速不会牵动孵化 */
export const EGG_HATCH_DAYS = Object.freeze({
  // 卵生
  原兽族: 84, 鸟族: 28, 怪鸟类: 14, 仙鹤: 112, 夜枭: 34, 鸡蛇族: 14, 赛壬: 34,
  怪植类: 17, 爱那温: 14, 群居虫人: 14, 怪虫类: 14, 沙虫族: 14, 蜥蜴人: 45, 怪爬虫类: 14,
  恐龙族: 56, 触手怪: 14, 蜻蛉族: 17, 怪蕈类: 14, 玛坦戈: 14, 米戈: 17, 海蛞蝓族: 50,
  龟族: 101, 甲壳族: 28, 宝箱怪: 17, 阿拉克涅: 34, 百足氏: 73, 天狗: 112, 深潜者: 112,
  拜亚基: 39, 修格斯: 45, 狗头人: 22, 陆行鸟: 45, 企鹅族: 50, 禾灵: 22, 脉望: 22,
  杜鹃族: 6, 穹鹏族: 84, 怪鱼类: 14, 飞棍: 8, 蜂鸟: 22, 独居虫人: 14,
  蚊族: 7, 足具虫族: 56, 蚯蚓族: 21, 冢雉族: 84, // 1.8.0 新增，直接给定
  // 胎转卵生
  西方龙: 392, 东方龙: 560, 羽蛇: 336, 海德拉: 84, 狮鹫: 286, 斯芬克斯: 280, 天使: 123,
  恶魔: 123, 奇美拉: 235, 枭熊: 168, 麒麟: 448, 凤凰: 168, 圣甲虫: 118, 白泽: 504,
  帝江: 112, 鵺: 118, 独角兽: 246, 天马: 213, 空鲸: 672, 星繭族: 280, 金蝉族: 168,
  貔貅: 196, 卡邦克尔: 101, 景天族: 101, 妖精: 101, 巴洛美兹: 101, 摩羯: 123,
  凯尔派: 123, 独角兔: 90, 八咫乌: 140,
});

/** 一名幼体的孵化天数：混血看占比最大的族；自订种族与其他胚型照恢复系数换算 */
export function getRaceHatchDays(race, bloodline = null) {
  const name = canonicalizeRaceName(pickDominantRaceName(race, bloodline) || race || '人类');
  return EGG_HATCH_DAYS[name] ?? Math.max(1, Math.round(56 * getRecoveryCoefficientByRace(name)));
}

/** 同壳多胎一起破壳，照最慢的那一胎 */
export function getEggHatchDays(egg) {
  return Math.max(1, ...(egg?.members || []).map((member) => getRaceHatchDays(member?.race, member?.bloodline)));
}

export function isHatchableEgg(egg) {
  return Array.isArray(egg?.members) && egg.members.length > 0 && egg.members.every((member) => member?.embryoId != null);
}

export function hasEggTiming(egg) {
  return [egg?.settledAtMinute, egg?.incubatedDays, egg?.hatchDays].every(Number.isFinite);
}

/** 同一次妊娠里胚胎编号不重复，拿来当蛋的稳定编号：不耗随机数，重算也是同一个 */
export function createEggId(egg, pregnancyKey) {
  return `egg-${pregnancyKey}-${egg.members.map((member) => member.embryoId).join('-')}`;
}

export function startEggTiming(egg, minute) {
  const at = Math.max(0, Math.round(Number(minute) || 0));
  return Object.assign(egg, { laidAtMinute: at, settledAtMinute: at, incubatedDays: 0, hatchDays: getEggHatchDays(egg) });
}

// ---- 孵法 ----
// egg.care = { site, holder, heat }；没有就是环境孵。holder 是角色名，null 表示产下它的母体本人。
// heat 是剧情指定的冷热，null 跟季节。蛋一直只存在母体名下，袋里有哪些蛋由这里反查。

/** speed：孵化速度；heat：冷热偏移打几折 */
export const EGG_SITES = Object.freeze({
  environment: { label: '环境孵', speed: 1, heat: 1 },
  brood: { label: '抱孵', speed: 1, heat: 0.5 },
  pouch: { label: '袋孵', speed: 1.5, heat: 0.5 },
});
/** 产后预设由母体自己袋孵的种族（有育儿袋时）；其他有袋种族照样放在环境里 */
const SELF_POUCH_RACES = new Set(['足具虫族', '甲壳族']);

export function getEggCare(egg) {
  const site = Object.hasOwn(EGG_SITES, egg?.care?.site) ? egg.care.site : 'environment';
  return { site, holder: site === 'environment' ? null : egg.care.holder || null, heat: Object.hasOwn(SEASON_HEATS, egg?.care?.heat) ? egg.care.heat : null };
}

const getEggSpeed = (egg) => EGG_SITES[getEggCare(egg).site].speed;

export function isSelfPouchRace(race, bloodline = null) {
  return SELF_POUCH_RACES.has(getBaseRaceName(pickDominantRaceName(race, bloodline) || race || ''));
}

/** 换孵法之前先把旧孵法结清到 minute，进度与冷热都不重算 */
export function settleEgg(egg, minute, cal) {
  const at = Math.max(egg.settledAtMinute, Math.round(Number(minute) || 0));
  return { ...accrueEggHeat(egg, at, cal), incubatedDays: getEggIncubatedDays(egg, at), settledAtMinute: at };
}

/** 这个角色的袋里现在有几颗蛋（含替别人孵的） */
export function countPouchedEggs(characters, name) {
  return Object.entries(characters || {}).reduce((total, [owner, item]) => total + (Array.isArray(item?.profile?.hatchingEggs) ? item.profile.hatchingEggs : [])
    .filter((egg) => { const care = getEggCare(egg); return care.site === 'pouch' && (care.holder || owner) === name; }).length, 0);
}

/** 「凛袋孵」「环境孵，热」 */
export function describeEggCare(egg, owner = '本人') {
  const { site, holder, heat } = getEggCare(egg);
  return `${site === 'environment' ? '' : holder || owner}${EGG_SITES[site].label}${heat ? `，${SEASON_HEATS[heat]}` : ''}`;
}

export function getEggIncubatedDays(egg, minute) {
  const passed = Math.max(0, Number(minute) - egg.settledAtMinute) * getEggSpeed(egg) / MINUTES_PER_DAY;
  return Math.min(egg.hatchDays, egg.incubatedDays + passed);
}

/** 破壳的那一分钟 */
export function getEggHatchMinute(egg) {
  return egg.settledAtMinute + Math.ceil((egg.hatchDays - egg.incubatedDays) * MINUTES_PER_DAY / getEggSpeed(egg) - 1e-6);
}

export function getEggRemainingDays(egg, minute) {
  return hasEggTiming(egg) ? Math.max(0, getEggHatchMinute(egg) - Number(minute)) / MINUTES_PER_DAY : null;
}

// ---- 温度决定性别 ----
// 只看孵化进度的中间三分之一，照季节冷热加权；只算体外的蛋。

/** 全程偏冷或偏热时，雄性比例加减几个百分点 */
const HEAT_MALE_SHIFT = Object.freeze({
  龟族: { cool: 30, hot: -30 },
  冢雉族: { cool: 30, hot: -30 },
  怪爬虫类: { cool: -30, hot: -30 },
  蜥蜴人: { cool: -30, hot: -30 },
  怪鱼类: { cool: -30, hot: 30 },
});
const HEAT_RATIO_MIN = 5;
const HEAT_RATIO_MAX = 95;
export const UNDETERMINED_SEX = '未定';

const getHeatShift = (race, bloodline) => HEAT_MALE_SHIFT[canonicalizeRaceName(pickDominantRaceName(race, bloodline) || race || '')];
const getMaleRatio = (fetus) => getMergedRacePhysiologyProfile(fetus?.race, fetus?.bloodline)?.genderRatio;

/** 性别要等孵化才定的胎儿。剧情指定过（sexFixed）、固定性别、双性、无性、嵌合与两位母亲的都不算 */
export function isSexSetByHeat(fetus) {
  if (!fetus || fetus.sexFixed || fetus.chimera || fetus.ovumFusion || fetus.embryoType !== '卵生') return false;
  if (!['男', '女'].includes(fetus.gender) || !getHeatShift(fetus.race, fetus.bloodline)) return false;
  const ratio = getMaleRatio(fetus);
  return typeof ratio === 'number' && ratio > 0 && ratio < 100;
}

/** 对外（画面、提示词、通知）能说的胎儿性别 */
export function getDisclosedFetusSex(fetus) {
  return isSexSetByHeat(fetus) ? UNDETERMINED_SEX : fetus?.gender;
}

/**
 * 产下时替每名成员定一个 0–100 的抽样值，之后只跟最终雄性比例比大小，读档或快转都不重抽。
 * 抽样值落在受精时那个性别的区间里，所以全程适中必然是原本的性别；同卵的几胎用同一个值。
 */
export function assignSexRoll(member, fetus, eggId, pregnancyKey) {
  if (!isSexSetByHeat(fetus)) return;
  const ratio = getMaleRatio(fetus);
  const twin = fetus.identicalGroup == null ? null : `${pregnancyKey}:twin${fetus.identicalGroup}`;
  const random = createSeededRandom(`sex:${twin || `${eggId}:${fetus.embryoId}`}`)();
  member.sexRoll = fetus.gender === '男' ? random * ratio : ratio + random * (100 - ratio);
}

/** 把冷热累计到 minute。已累计的不回头改，之后换历法只影响往后的日子 */
export function accrueEggHeat(egg, minute, cal) {
  if (!hasEggTiming(egg) || !egg.members.some((member) => Number.isFinite(member.sexRoll))) return egg;
  const heat = egg.heat || { through: egg.settledAtMinute, cool: 0, hot: 0 };
  const until = Math.min(minute, getEggHatchMinute(egg));
  if (!(until > heat.through)) return egg;
  const care = getEggCare(egg);
  const { speed, heat: factor } = EGG_SITES[care.site];
  const at = (third) => egg.settledAtMinute + Math.round((egg.hatchDays * third / 3 - egg.incubatedDays) * MINUTES_PER_DAY / speed);
  const next = { ...heat, through: until };
  for (const span of listHeatSpans(cal, Math.max(heat.through, at(1)), Math.min(until, at(2)))) {
    const level = care.heat || span.heat;
    // 以孵化进度的分钟计，袋孵走得快、偏移打折都算在里面
    if (level !== 'mild') next[level] += (span.to - span.from) * speed * factor;
  }
  return { ...egg, heat: next };
}

/** 照累计的冷热得出最终雄性比例；没有冷热时就是原比例 */
export function getHeatedMaleRatio(egg, member) {
  const ratio = getMaleRatio(member);
  const shift = getHeatShift(member.race, member.bloodline);
  const window = egg.hatchDays * MINUTES_PER_DAY / 3;
  const moved = shift && egg.heat ? (shift.cool * egg.heat.cool + shift.hot * egg.heat.hot) / window : 0;
  if (!moved) return ratio;
  // 原比例已在界线外的不往回拉
  return Math.max(Math.min(HEAT_RATIO_MIN, ratio), Math.min(Math.max(HEAT_RATIO_MAX, ratio), ratio + moved));
}

/** 破壳时的性别；没有抽样值的（不受温度影响、旧存档的蛋）沿用原性别 */
export function resolveHatchSex(egg, member) {
  return Number.isFinite(member.sexRoll) ? (member.sexRoll < getHeatedMaleRatio(egg, member) ? '男' : '女') : null;
}
