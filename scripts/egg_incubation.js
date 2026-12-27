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
  拜亚基: 39, 狗头人: 22, 陆行鸟: 45, 企鹅族: 50, 禾灵: 22, 脉望: 22,
  杜鹃族: 6, 穹鹏族: 84, 怪鱼类: 14, 飞棍: 8, 蜂鸟: 22, 独居虫人: 14,
  蚊族: 7, 足具虫族: 56, 蚯蚓族: 21, 冢雉族: 84, // 1.8.0 新增，直接给定
  树妖: 70, 蝗魔: 18, 长生民: 14, 鳄族: 84, 鲎族: 35, // 1.8.2 新增，直接给定
  伊斯族: 101, // 1.8.2 由不定型改为卵生（修格斯反过来，旧蛋照恢复系数换算仍是 45）
  虾蟹族: 28, 蚊魔: 7, // 1.8.2 改名：甲壳族、蚊族的新名，族表换名前后都查得到
  // 胎转卵生
  西方龙: 392, 东方龙: 560, 羽蛇: 336, 海德拉: 84, 狮鹫: 286, 斯芬克斯: 280, 天使: 123,
  恶魔: 123, 奇美拉: 235, 枭熊: 168, 麒麟: 448, 凤凰: 168, 圣甲虫: 118, 白泽: 504,
  帝江: 112, 鵺: 118, 独角兽: 246, 天马: 213, 空鲸: 672, 星繭族: 280, 金蝉族: 168,
  貔貅: 196, 卡邦克尔: 101, 景天族: 101, 妖精: 101, 巴洛美兹: 101, 摩羯: 123,
  凯尔派: 123, 独角兔: 90, 八咫乌: 140,
  聂法雷姆: 90, 獬豸: 213, 阿米特: 168, // 1.8.2 新增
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

/** 自身有效孕龄满 37 周（人类换算）才算足月，与出生纪录的早产界线相同 */
const TERM_DAYS = 259;

/** 早产的蛋要多孵几天：离足月还差的发育照这一胎的孕速换回真实天数，在肚子里少待多久就在壳里补多久。改孕速以前怀上的照当时冻结的旧值 */
function getPretermDays(member) {
  if (!Number.isFinite(member?.ownDays)) return 0;
  const speed = Number(member.legacyEggSpeed) || Number(getMergedRacePhysiologyProfile(member.race, member.bloodline)?.gestationSpeciesSpeed) || 1;
  return Math.max(0, TERM_DAYS - member.ownDays) / speed;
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
  const base = getEggHatchDays(egg);
  // 同壳的照最慢的那一胎：各自的孵期加上各自欠的天数再比
  const hatchDays = Math.max(base, ...egg.members.map((member) => getRaceHatchDays(member.race, member.bloodline) + Math.round(getPretermDays(member))));
  delete egg.pretermDays;
  return Object.assign(egg, { laidAtMinute: at, settledAtMinute: at, incubatedDays: 0, hatchDays, ...(hatchDays > base ? { pretermDays: hatchDays - base } : {}) });
}

// ---- 孵法 ----
// egg.care = { site, holder, heat, nestId }；没有就是环境孵。holder 是角色名，null 表示产下它的母体本人。
// heat 是剧情替这颗蛋指定的冷热，只有环境孵有；null 就看巢穴设备，再看季节。蛋一直只存在母体名下，袋里、巢里有哪些蛋由这里反查。
// egg.location 只记不在巢里的去处：{ type:'carried', name } 有人带着、{ type:'unknown' } 下落不明；没有就是普通环境孵。
// egg.shield 是孵化者的衣物替它挡掉多少冷（getCarrierThermalProtection 的取样），由 tools.js 在固定切点更新。

/** speed：孵化速度；heat：冷热偏移打几折；wear：每单位进度的内膜损耗打几折 */
export const EGG_SITES = Object.freeze({
  environment: { label: '环境孵', speed: 1, heat: 1, wear: 1 },
  brood: { label: '抱孵', speed: 1, heat: 0.5, wear: 1 },
  pouch: { label: '袋孵', speed: 2, heat: 0.5, wear: 0.5 },
});
/** 1.8.1 以前的袋孵：只给 v27 → v28 迁移结清旧尾段（settleLegacyEgg），蛋上不会留着 */
const LEGACY_POUCH = Object.freeze({ ...EGG_SITES.pouch, speed: 1.5, wear: 0.7 });
const siteSpec = (egg) => (egg.legacyPouch && egg.care?.site === 'pouch' ? LEGACY_POUCH : EGG_SITES[getEggCare(egg).site]);

/**
 * 产蛋者的孵育习性（1.8.2），只决定新蛋的初始照护：sire 精方优先抱孵、brood 自己抱孵、pouch 自己袋孵（要有育儿袋），
 * nest 留巢照看与 natural 自然孵化都是环境孵，差别只在叙事。没列的（自订种族、胎转卵生等）一律环境孵。
 */
const EGG_HABITS = Object.freeze({
  sire: ['企鹅族', '陆行鸟'],
  brood: ['原兽族', '鸟族', '怪鸟类', '仙鹤', '夜枭', '鸡蛇族', '赛壬', '百足氏', '天狗', '拜亚基', '狗头人', '穹鹏族', '蜂鸟'],
  pouch: ['虾蟹族', '足具虫族'],
  nest: ['群居虫人', '蜥蜴人', '恐龙族', '宝箱怪', '阿拉克涅', '杜鹃族', '冢雉族', '鳄族'],
  natural: ['怪植类', '爱那温', '怪虫类', '沙虫族', '怪爬虫类', '触手怪', '蜻蛉族', '怪蕈类', '玛坦戈', '米戈', '海蛞蝓族', '龟族', '深潜者', '伊斯族', '禾灵',
    '脉望', '怪鱼类', '飞棍', '蚊魔', '蚯蚓族', '树妖', '蝗魔', '长生民', '鲎族', '独居虫人'],
});
const HABIT_BY_RACE = new Map(Object.entries(EGG_HABITS).flatMap(([habit, races]) => races.map((race) => [race, habit])));

export function getEggCare(egg) {
  const site = Object.hasOwn(EGG_SITES, egg?.care?.site) ? egg.care.site : 'environment';
  const inPlace = site === 'environment';
  return {
    site,
    holder: inPlace ? null : egg.care.holder || null,
    heat: inPlace && Object.hasOwn(SEASON_HEATS, egg?.care?.heat) ? egg.care.heat : null,
    nestId: inPlace && egg?.care?.nestId ? String(egg.care.nestId) : null,
  };
}

const getEggSpeed = (egg) => siteSpec(egg).speed;

/** 孵化者的衣物把冷偏移打成几折；effectiveWarmth 是 null（衣着未知）用原本的五成 */
export function getCarrierThermalProtection(effectiveWarmth, effectiveHeat = 'cool') {
  if (effectiveHeat !== 'cool' || !Number.isFinite(effectiveWarmth)) return EGG_SITES.brood.heat;
  if (effectiveWarmth >= 2) return 0.25;
  return effectiveWarmth < 0.5 ? 0.75 : EGG_SITES.brood.heat;
}

/** 产蛋者（不是蛋）的孵育习性，混血看主血统；名单外回 null */
export function getEggHabit(race, bloodline = null, tie = null) {
  return HABIT_BY_RACE.get(getBaseRaceName(pickDominantRaceName(race, bloodline, null, null, tie) || race || '')) || null;
}

// ---- 孵育摘要 ----
// egg.incubation = { caregivers: [{ name, broodMinutes, pouchMinutes }], partial?, sinceMinute? }，照实际故事分钟，袋孵快两倍不算进来。
// 结清（settledAtMinute 往前走）时才记，所以那个游标就是「已统计到哪」。破膜后只有保育中的成员继续记，记在 member.incubation。

function addCareMinutes(rows, egg, owner, minutes) {
  const { site, holder } = getEggCare(egg);
  const list = Array.isArray(rows) ? rows : [];
  const name = holder || owner;
  if (site === 'environment' || !name || !(minutes > 0)) return list;
  const key = `${site}Minutes`;
  const index = list.findIndex((row) => row.name === name);
  if (index < 0) return [...list, { name, broodMinutes: 0, pouchMinutes: 0, [key]: minutes }];
  return list.map((row, i) => (i === index ? { ...row, [key]: row[key] + minutes } : row));
}

/** 破膜前的照护记到 until 那一分钟；没有变动就原物回传 */
function tallyEggCare(egg, owner, until) {
  const rows = addCareMinutes(egg.incubation?.caregivers, egg, owner, until - egg.settledAtMinute);
  return rows === egg.incubation?.caregivers || (!rows.length && !egg.incubation) ? egg : { ...egg, incubation: { ...(egg.incubation || {}), caregivers: rows } };
}

const tallyRescueCare = (egg, member, owner, until) => addCareMinutes(member.incubation, egg, owner, Math.min(until, getRescueEndMinute(egg, member)) - member.rescue.settledAt);

/** 合并同名的列（改名撞到同一人、破膜前后同一人接手） */
export function mergeCaregivers(...lists) {
  const merged = new Map();
  for (const row of lists.flat().filter((item) => item?.name)) {
    const existing = merged.get(row.name) || { name: row.name, broodMinutes: 0, pouchMinutes: 0 };
    merged.set(row.name, { name: row.name, broodMinutes: existing.broodMinutes + (Number(row.broodMinutes) || 0), pouchMinutes: existing.pouchMinutes + (Number(row.pouchMinutes) || 0) });
  }
  return [...merged.values()];
}

/** 写进孩子的摘要；没有人抱孵或袋孵过就不写 */
function buildIncubationSummary(egg, rows, owner) {
  const caregivers = mergeCaregivers(rows).map(({ name, broodMinutes, pouchMinutes }) => ({ name, broodDays: broodMinutes / MINUTES_PER_DAY, pouchDays: pouchMinutes / MINUTES_PER_DAY }));
  if (!caregivers.length) return null;
  const { site, holder } = getEggCare(egg);
  return { caregivers, hatchedBy: site === 'environment' ? null : holder || owner || null, ...(egg.incubation?.partial ? { partial: true } : {}) };
}

/**
 * 换孵法之前先把旧孵法结清到 minute，进度与冷热都不重算。
 * env = { owner, envHeat, nestHeat }：蛋主的名字、孵化者身边的冷热、巢穴设备的冷热，都是换之前的。
 */
export function settleEgg(source, minute, cal, env = {}) {
  const at = Math.max(source.settledAtMinute, Math.round(Number(minute) || 0));
  const egg = source.breach ? source : tallyEggCare(source, env.owner, at);
  const settled = { ...accrueEggHeat(egg, at, cal, env), incubatedDays: getEggIncubatedDays(egg, at), settledAtMinute: at };
  if (Number.isFinite(egg.membrane)) settled.membrane = getEggMembrane(egg, at);
  if (egg.breach) settled.members = egg.members.map((member) => {
    if (!member.rescue) return member;
    const rows = tallyRescueCare(egg, member, env.owner, at);
    return { ...member, rescue: { settledAt: at, gained: getRescueGain(egg, member, at) }, ...(rows.length ? { incubation: rows } : {}) };
  });
  return settled;
}

/** 1.8.1 以前的蛋照当时的袋孵倍率与感温规则（蛋上指定的冷热优先，衣物不算）结清到 minute */
export function settleLegacyEgg(egg, minute, cal) {
  const heat = Object.hasOwn(SEASON_HEATS, egg?.care?.heat) ? egg.care.heat : null;
  const { legacyPouch: _flag, ...settled } = settleEgg({ ...egg, legacyPouch: true }, minute, cal, { envHeat: heat });
  return settled;
}

/** 这个角色的袋里现在有几颗蛋（含替别人孵的） */
export function countPouchedEggs(characters, name) {
  return Object.entries(characters || {}).reduce((total, [owner, item]) => total + (Array.isArray(item?.profile?.hatchingEggs) ? item.profile.hatchingEggs : [])
    .filter((egg) => { const care = getEggCare(egg); return care.site === 'pouch' && (care.holder || owner) === name; }).length, 0);
}

/** 「凛袋孵」「环境孵，热」「环境孵（温泉石洞，设备热）」；nests 是 chatState.nests */
export function describeEggCare(egg, owner = '本人', nests = []) {
  const { site, holder, heat, nestId } = getEggCare(egg);
  if (site !== 'environment') return `${holder || owner}${EGG_SITES[site].label}`;
  const nest = nestId ? (nests || []).find((item) => item.id === nestId) : null;
  const nestHeat = getNestHeat(nest);
  const place = nest ? `${nest.name}${nestHeat ? `，设备${SEASON_HEATS[nestHeat]}` : ''}`
    : egg.location?.type === 'carried' ? `${egg.location.name}带着` : egg.location?.type === 'unknown' ? '下落不明' : '';
  return `${EGG_SITES[site].label}${place ? `（${place}）` : ''}${heat ? `，${SEASON_HEATS[heat]}` : ''}`;
}

/** 被暗中移动过、而蛋主还不知道的说明；没有这回事回空字串。只给全知视角与玩家 */
export function describeSecretMove(secrecy, owner = '本人') {
  if (!secrecy || secrecy.knownBy?.includes(owner)) return '';
  return `被人暗中移动过，${owner}还不知道${secrecy.knownBy?.length ? `（知情：${secrecy.knownBy.join('、')}）` : ''}`;
}

/** 主线与追踪共用的待孵蛋摘要：几枚、各几胎、谁在孵或放在哪 */
export function summarizeHatchingEggs(eggs, owner = '本人', nests = []) {
  if (!Array.isArray(eggs) || !eggs.length) return '';
  const groups = new Map();
  const add = (text) => { if (text) groups.set(text, (groups.get(text) || 0) + 1); };
  for (const egg of eggs) {
    const care = egg?.care ? getEggCare(egg) : null;
    if (care && (care.site !== 'environment' || care.nestId && nests.some((nest) => nest.id === care.nestId)) || egg?.location) add(describeEggCare(egg, owner, nests));
    add(describeSecretMove(egg?.secrecy, owner));
  }
  const breached = eggs.filter((egg) => egg?.breach).length;
  return `待孵蛋${eggs.length}枚（${eggs.map((egg) => (egg?.members?.length ? `${egg.members.length}胎` : '胎数未知')).join('、')}）${[...groups].map(([text, count]) => `；${text}${count}枚`).join('')}${breached ? `；${breached}枚内膜已破，幼体还不能离壳，等人保育` : ''}`;
}

/** 巢穴设备现在给的冷热；没设备或关着回 null */
export function getNestHeat(nest) {
  return nest?.device?.on && Object.hasOwn(SEASON_HEATS, nest.device.heat) ? nest.device.heat : null;
}

export function getEggIncubatedDays(egg, minute) {
  if (egg.breach) return egg.incubatedDays; // 破膜后整颗停住，往后只算各成员的保育
  const passed = Math.max(0, Number(minute) - egg.settledAtMinute) * getEggSpeed(egg) / MINUTES_PER_DAY;
  return Math.min(egg.hatchDays, egg.incubatedDays + passed);
}

/** 足期破壳的那一分钟；内膜撑不到那时的看 getEggBreach */
export function getEggHatchMinute(egg) {
  return egg.settledAtMinute + Math.ceil((egg.hatchDays - egg.incubatedDays) * MINUTES_PER_DAY / getEggSpeed(egg) - 1e-6);
}

export function getEggRemainingDays(egg, minute) {
  return hasEggTiming(egg) && !egg.breach ? Math.max(0, getEggHatchMinute(egg) - Number(minute)) / MINUTES_PER_DAY : null;
}

// ---- 内膜与早孵 ----
// 壳伤重的蛋，内膜随孵化进度变薄。撑不到足期时只看破膜那一刻：发育够的提前破壳，
// 不够的停在原地等人决定保育或放弃，不会因为时间过去就自己死掉。没有 membrane 的蛋（旧存档）不会失守。

const WEAR_BASE = 1.5;
/** 壳完整度到这里就完全不耗内膜 */
const WEAR_SAFE_INTEGRITY = 0.75;
/** 保育最多再撑多少发育进度 */
export const RESCUE_LIMIT = 0.12;
const PROGRESS_EPSILON = 1e-9;
const toRatio = (value, full) => Math.min(1, Math.max(0, Number(value) || 0) / full);
const minutesFor = (egg, days) => Math.ceil(days * MINUTES_PER_DAY / getEggSpeed(egg) - 1e-6);

/** 每孵完一整颗蛋的进度要耗掉多少内膜 */
function getEggWear(egg) {
  return WEAR_BASE * Math.max(0, 1 - toRatio(egg.shellIntegrity, WEAR_SAFE_INTEGRITY)) ** 2 * siteSpec(egg).wear;
}

/** 当下的内膜（0–1）；没有记录的回 null */
export function getEggMembrane(egg, minute) {
  if (!Number.isFinite(egg.membrane)) return null;
  return Math.max(0, egg.membrane - getEggWear(egg) * (getEggIncubatedDays(egg, minute) - egg.incubatedDays) / egg.hatchDays);
}

/** 照现在的孵法，内膜在足期前失守的时刻与当时孵了几天；撑得到就回 null */
export function getEggBreach(egg) {
  if (egg.breach) return { minute: egg.settledAtMinute, days: egg.incubatedDays };
  if (!Number.isFinite(egg.membrane)) return null;
  const wear = getEggWear(egg);
  const lasts = egg.membrane <= PROGRESS_EPSILON ? 0 : wear > 0 ? egg.membrane / wear * egg.hatchDays : Infinity;
  if (lasts >= egg.hatchDays - egg.incubatedDays - PROGRESS_EPSILON) return null;
  const minute = egg.settledAtMinute + minutesFor(egg, lasts);
  // 同一分钟算足期
  return minute < getEggHatchMinute(egg) ? { minute, days: egg.incubatedDays + lasts } : null;
}

/** 离壳后能自己活下来的最低发育进度：健康差、卵黄少的要再长久一点 */
export function getLeaveProgress(member) {
  return 0.8 + 0.1 * (1 - toRatio(member?.health, 50)) + 0.05 * (1 - toRatio(member?.reserve, 0.78));
}

const canLeaveAt = (egg, member, days) => days / egg.hatchDays >= getLeaveProgress(member) - PROGRESS_EPSILON;

/** 已破膜的蛋里，这名成员还差多少、保育够不够 */
export function getRescuePlan(egg, member) {
  const gap = Math.max(0, getLeaveProgress(member) - egg.incubatedDays / egg.hatchDays);
  const canLive = gap <= RESCUE_LIMIT + PROGRESS_EPSILON;
  return { gap, canLive, days: (canLive ? gap : RESCUE_LIMIT) * egg.hatchDays };
}

/** 产下后受的外伤，每一级扣多少壳完整度；扣到零后剩下的伤在内膜。broken 连内膜一起破 */
export const EGG_DAMAGE = Object.freeze({ slight: 0.1, significant: 0.25, severe: 0.5, broken: Infinity });
export const EGG_DAMAGE_LABELS = Object.freeze({ slight: '轻微裂痕', significant: '明显裂开', severe: '壳碎了一大片', broken: '壳与内膜都破了' });

/**
 * 蛋受外伤，要先结清到 minute。同一个故事日算同一件事：再记一样或更轻的不重复扣（回 null），更重的只补差额。
 */
export function damageEgg(egg, degree, minute) {
  const day = Math.floor(minute / MINUTES_PER_DAY);
  const before = egg.hurt?.day === day ? EGG_DAMAGE[egg.hurt.degree] : 0;
  const amount = EGG_DAMAGE[degree] - before;
  if (!(amount > 0)) return null;
  const shell = Number.isFinite(egg.shellIntegrity) ? egg.shellIntegrity : 1;
  // 旧存档的蛋没有内膜记录，真的受了伤才开始算
  const membrane = Number.isFinite(egg.membrane) ? egg.membrane : 1;
  const { warned: _warned, ...rest } = egg;
  return { ...rest, hurt: { day, degree }, shellIntegrity: Math.max(0, shell - amount), membrane: Math.max(0, membrane - Math.max(0, amount - shell)) };
}

/** 修壳：每一级补多少外壳完整度 */
export const EGG_REPAIR = Object.freeze({ slight: 0.1, significant: 0.25, severe: 0.5 });
export const EGG_REPAIR_LABELS = Object.freeze({ slight: '简易修补', significant: '一般修补', severe: '大幅修复' });

/** 修补外壳，要先结清到 minute。同一个故事日只算最高那一级，再修只补差额；没东西可补回 null。内膜、进度与冷热都不动 */
export function repairEgg(egg, degree, minute) {
  if (egg.breach) return null;
  const day = Math.floor(minute / MINUTES_PER_DAY);
  const amount = EGG_REPAIR[degree] - (egg.repair?.day === day ? EGG_REPAIR[egg.repair.degree] : 0);
  const shell = Number.isFinite(egg.shellIntegrity) ? egg.shellIntegrity : 1;
  if (!(amount > 0) || shell >= 1) return null;
  const { warned: _warned, ...rest } = egg;
  return { ...rest, repair: { day, degree }, shellIntegrity: Math.min(1, Math.round((shell + amount) * 1e9) / 1e9) };
}

/** 保育已经多长了几天，照孵法的速度算，用完额度为止 */
function getRescueGain(egg, member, minute) {
  const passed = Math.max(0, minute - member.rescue.settledAt) * getEggSpeed(egg) / MINUTES_PER_DAY;
  return Math.min(getRescuePlan(egg, member).days, member.rescue.gained + passed);
}

const getRescueEndMinute = (egg, member) => member.rescue.settledAt + minutesFor(egg, getRescuePlan(egg, member).days - member.rescue.gained);

/** 开始保育；已经在保育的不动，额度不会刷新 */
export function startRescue(member, minute) {
  return member.rescue ? member : { ...member, rescue: { settledAt: Math.round(minute), gained: 0 } };
}

/**
 * 把一颗蛋算到 minute。回传还留在壳里的 egg（全部离壳或没了就是 null）、
 * hatched／lost（各附发生的那一分钟、当时的发育进度与孵育摘要 incubation）、breached（这次才破膜）。
 * owner 是蛋主的名字，自己孵的那几段要记在这人头上。
 */
export function resolveEgg(egg, minute, owner = null) {
  const hatched = [];
  const lost = [];
  let current = egg;
  const breach = getEggBreach(egg);
  if (!breach) {
    const at = getEggHatchMinute(egg);
    if (at > minute) return { egg, hatched, lost, breached: false };
    const incubation = buildIncubationSummary(egg, tallyEggCare(egg, owner, at).incubation?.caregivers, owner);
    return { egg: null, hatched: egg.members.map((member) => ({ member, at, progress: 1, incubation })), lost, breached: false };
  }
  if (breach.minute > minute) return { egg, hatched, lost, breached: false };
  const breached = !egg.breach;
  if (breached) current = { ...tallyEggCare(egg, owner, breach.minute), membrane: 0, incubatedDays: breach.days, settledAtMinute: breach.minute, breach: true };
  const progress = breach.days / egg.hatchDays;
  const members = current.members.filter((member) => {
    if (canLeaveAt(current, member, breach.days)) {
      hatched.push({ member, at: breach.minute, progress, incubation: buildIncubationSummary(current, current.incubation?.caregivers, owner) });
      return false;
    }
    if (!member.rescue || getRescueEndMinute(current, member) > minute) return true;
    const plan = getRescuePlan(current, member);
    (plan.canLive ? hatched : lost).push({ member, at: getRescueEndMinute(current, member), progress: progress + plan.days / egg.hatchDays, rescued: true,
      incubation: buildIncubationSummary(current, mergeCaregivers(current.incubation?.caregivers || [], tallyRescueCare(current, member, owner, minute)), owner) });
    return false;
  });
  return { egg: members.length ? { ...current, members } : null, hatched, lost, breached };
}

/** 预计破膜时最糟的那名成员：early 可以提前破壳、rescue 要保育、lost 保育也不够 */
function getBreachOutcome(egg, breach) {
  const then = { ...egg, incubatedDays: breach.days };
  const outcomes = egg.members.map((member) => (canLeaveAt(egg, member, breach.days) ? 'early' : getRescuePlan(then, member).canLive ? 'rescue' : 'lost'));
  return ['lost', 'rescue', 'early'].find((outcome) => outcomes.includes(outcome));
}

const OUTCOME_TEXT = Object.freeze({ early: '届时可提前破壳', rescue: '届时需要保育', lost: '届时保育也不够' });
const OUTCOME_RANK = Object.freeze({ lost: 0, rescue: 1, early: 2, term: 3 });
const ceilDays = (days) => Math.max(1, Math.ceil(days - 1e-9));

/** 照现在的孵法会不会提前破膜；换袋孵会比较好就一并说 */
export function describeEggOutlook(egg, minute) {
  const breach = egg.breach ? null : getEggBreach(egg);
  if (!breach) return '';
  const outcome = getBreachOutcome(egg, breach);
  let advice = '';
  if (getEggCare(egg).site !== 'pouch') {
    const pouched = { ...egg, incubatedDays: getEggIncubatedDays(egg, minute), membrane: getEggMembrane(egg, minute), settledAtMinute: Math.max(egg.settledAtMinute, minute), legacyPouch: false, care: { site: 'pouch' } };
    const later = getEggBreach(pouched);
    const better = later ? getBreachOutcome(pouched, later) : 'term';
    if (OUTCOME_RANK[better] > OUTCOME_RANK[outcome]) advice = `，改袋孵${{ term: '可撑到足期', early: '可撑到能提前破壳', rescue: '还来得及保育' }[better]}`;
  }
  return `内膜约 ${ceilDays((breach.minute - minute) / MINUTES_PER_DAY)} 天后失守，${OUTCOME_TEXT[outcome]}${advice}`;
}

/** 破膜后还在壳里的成员，各自的预后；memberId 就是胚胎编号 */
export function listRescueStates(egg, minute) {
  if (!egg.breach) return [];
  return egg.members.map((member) => {
    const plan = getRescuePlan(egg, member);
    const left = plan.days - (member.rescue ? getRescueGain(egg, member, minute) : 0);
    return { memberId: member.embryoId, inCare: Boolean(member.rescue), canLive: plan.canLive, daysLeft: ceilDays(left / getEggSpeed(egg)) };
  });
}

/** 画面、提示词与工具回传共用的一句近况 */
export function describeEggStatus(egg, minute) {
  if (!hasEggTiming(egg)) return '尚未开始计时';
  if (egg.breach) {
    const states = listRescueStates(egg, minute);
    return `内膜已破，${states.map((state) => `${states.length > 1 ? `${state.memberId}号` : ''}${state.inCare ? '保育中' : '待决定'}，${state.canLive
      ? `${state.inCare ? '' : '保育'}约 ${state.daysLeft} 天可离壳` : '保育额度也不够'}`).join('；')}`;
  }
  const days = getEggRemainingDays(egg, minute);
  const preterm = egg.pretermDays > 0 ? `，早产，孵期加长 ${egg.pretermDays} 天` : '';
  return `${describeEggOutlook(egg, minute) || (days > 0 ? `约剩 ${Math.ceil(days)} 天` : '即将破壳')}${preterm}`;
}

// ---- 早孵幼体的虚弱 ----

/** 壳外追赶发育比在壳里慢，缺的孵化天数要花几倍时间补回来 */
const FRAIL_CATCH_UP = 2;
/** 缺一成发育，出生健康少两成 */
const FRAIL_HEALTH_LOSS = 2;

/** 没孵满就离壳的代价：progress 是离壳时的发育进度。孩子没有逐日健康，虚弱期满就追上，不会自己恶化 */
export function getEarlyHatchToll(progress, hatchDays) {
  const gap = Math.min(1, Math.max(0, 1 - progress));
  return { frailDays: Math.max(1, Math.round(gap * hatchDays * FRAIL_CATCH_UP)), healthFactor: Math.max(0, 1 - gap * FRAIL_HEALTH_LOSS), weightFactor: progress };
}

/** 还要虚弱几天；已经追上或不是早孵的回 0。age 是孩子的年龄（年） */
export function getFrailDaysLeft(child) {
  const total = Number(child?.birth?.frailDays);
  return total > 0 ? Math.max(0, Math.ceil(total - (Number(child.age) || 0) * 365 - 1e-6)) : 0;
}

// ---- 温度决定性别 ----
// 体外的蛋看孵化进度的中间三分之一；卵胎生与宝石人看母体内那一胎自己孕程的中间三分之一。
// 两边共用同一套规则：窗口里冷热各占多少有效进度，照比例搬动雄性比例；抽样值只定一次。

/** 全程偏冷或偏热时，雄性比例加减几个百分点 */
const EGG_MALE_SHIFT = Object.freeze({
  龟族: { cool: 30, hot: -30 },
  冢雉族: { cool: 30, hot: -30 },
  怪爬虫类: { cool: -30, hot: -30 },
  蜥蜴人: { cool: -30, hot: -30 },
  鳄族: { cool: -30, hot: -30 },
  怪鱼类: { cool: -30, hot: 30 },
});
const WOMB_MALE_SHIFT = Object.freeze({
  渊蛟族: { cool: -30, hot: -30 },
  避役族: { cool: -30, hot: -30 },
  鱼人: { cool: 0, hot: 30 },
  人鱼: { cool: 0, hot: 30 },
  鲛人: { cool: 0, hot: 30 },
  蝾螈族: { cool: 0, hot: 30 },
  蛙族: { cool: 0, hot: 30 },
  河童: { cool: 0, hot: 30 },
  本耶普: { cool: -15, hot: 0 },
  宝石人: { cool: 15, hot: -15 },
});
/** 体内感温要求的胚型：转卵或混成其他胚型的不算 */
const WOMB_EMBRYO_TYPES = Object.freeze({ 宝石人: '不定型' });
const HEAT_RATIO_MIN = 5;
const HEAT_RATIO_MAX = 95;
/** 逐胎的等效孕期（人类换算），与 TERM_DAYS 同一把尺 */
const GESTATION_DAYS = 280;
const WOMB_WINDOW = Object.freeze({ from: GESTATION_DAYS / 3, to: GESTATION_DAYS * 2 / 3 });
export const UNDETERMINED_SEX = '未定';

const getMaleRatio = (fetus) => getMergedRacePhysiologyProfile(fetus?.race, fetus?.bloodline)?.genderRatio;

function findShift(race, bloodline, embryoType = null) {
  const name = canonicalizeRaceName(pickDominantRaceName(race, bloodline) || race || '');
  if (Object.hasOwn(EGG_MALE_SHIFT, name) && (!embryoType || embryoType === '卵生')) return { mode: 'egg', ...EGG_MALE_SHIFT[name] };
  if (Object.hasOwn(WOMB_MALE_SHIFT, name) && (!embryoType || embryoType === (WOMB_EMBRYO_TYPES[name] || '卵胎生'))) return { mode: 'womb', ...WOMB_MALE_SHIFT[name] };
  return null;
}

/**
 * 这一族（或混血）的感温规则：{ mode: 'egg' | 'womb', cool, hot, baseRatio }，不受温度影响的回 null。
 * 百科、计算器与提示词都用这一份。embryoType 给了就要对得上。
 */
export function getThermalSexRule(race, bloodline = null, embryoType = null) {
  const shift = findShift(race, bloodline, embryoType);
  if (!shift) return null;
  const baseRatio = getMaleRatio({ race, bloodline });
  return typeof baseRatio === 'number' && baseRatio > 0 && baseRatio < 100 ? { ...shift, baseRatio } : null;
}

/** 剧情指定过（sexFixed）、固定性别、双性、无性、嵌合与两位母亲的都不受温度影响 */
function getFetusThermalRule(fetus) {
  if (!fetus || fetus.sexFixed || fetus.chimera || fetus.ovumFusion || !['男', '女'].includes(fetus.gender) || !fetus.embryoType) return null;
  return getThermalSexRule(fetus.race, fetus.bloodline, fetus.embryoType);
}

/** 性别要等温度才定的胎儿（体外的等破壳，体内的等出生） */
export function isSexSetByHeat(fetus) {
  if (!fetus || fetus.sexFixed) return false;
  return Boolean(fetus.thermalSex) || getFetusThermalRule(fetus) !== null;
}

/** 对外（画面、提示词、通知）能说的胎儿性别 */
export function getDisclosedFetusSex(fetus) {
  return isSexSetByHeat(fetus) ? UNDETERMINED_SEX : fetus?.gender;
}

/** 抽样值落在受精时那个性别的区间里，所以全程适中必然是原本的性别；同卵的几胎用同一个值 */
function drawSexRoll(fetus, ratio, ownKey, pregnancyKey) {
  const twin = fetus.identicalGroup == null ? null : `${pregnancyKey}:twin${fetus.identicalGroup}`;
  const random = createSeededRandom(`sex:${twin || ownKey}`)();
  return fetus.gender === '男' ? random * ratio : ratio + random * (100 - ratio);
}

/** 冷热各占窗口多少（0–1）时的雄性比例；没有偏移就是原比例，原比例已在界线外的不往回拉 */
function shiftMaleRatio(ratio, shift, coolShare, hotShare) {
  const moved = shift.cool * coolShare + shift.hot * hotShare;
  return moved ? Math.max(Math.min(HEAT_RATIO_MIN, ratio), Math.min(Math.max(HEAT_RATIO_MAX, ratio), ratio + moved)) : ratio;
}

/** 产下时替每名成员定一个 0–100 的抽样值，之后只跟最终雄性比例比大小，读档或快转都不重抽 */
export function assignSexRoll(member, fetus, eggId, pregnancyKey) {
  const rule = getFetusThermalRule(fetus);
  if (rule?.mode === 'egg') member.sexRoll = drawSexRoll(fetus, rule.baseRatio, `${eggId}:${fetus.embryoId}`, pregnancyKey);
}

/** 感温窗的起讫分钟（照现在的孵法推算） */
export function getEggHeatWindow(egg) {
  const at = (third) => egg.settledAtMinute + Math.round((egg.hatchDays * third / 3 - egg.incubatedDays) * MINUTES_PER_DAY / getEggSpeed(egg));
  return { from: at(1), to: at(2) };
}

/** 这颗蛋的性别还会受往后的冷热影响吗 */
export function isEggHeatSensitive(egg) {
  return hasEggTiming(egg) && !egg.breach && egg.members.some((member) => Number.isFinite(member.sexRoll));
}

/**
 * 把冷热累计到 minute。已累计的不回头改，之后换历法只影响往后的日子。
 * 环境孵：蛋上指定的 → 巢穴设备 → 季节；有人孵：那人身边的冷热 → 季节，冷的那段再照衣物保护（egg.shield）打折。
 */
export function accrueEggHeat(egg, minute, cal, env = {}) {
  if (!hasEggTiming(egg) || !egg.members.some((member) => Number.isFinite(member.sexRoll))) return egg;
  const heat = egg.heat || { through: egg.settledAtMinute, cool: 0, hot: 0 };
  const until = egg.breach ? heat.through : Math.min(minute, getEggBreach(egg)?.minute ?? Infinity, getEggHatchMinute(egg));
  if (!(until > heat.through)) return egg;
  const care = getEggCare(egg);
  const { speed, heat: factor } = siteSpec(egg);
  const carried = care.site !== 'environment';
  const fixed = carried ? env.envHeat : care.heat || env.nestHeat;
  const window = getEggHeatWindow(egg);
  const next = { ...heat, through: until };
  for (const span of listHeatSpans(cal, Math.max(heat.through, window.from), Math.min(until, window.to))) {
    const level = fixed || span.heat;
    // 以孵化进度的分钟计，袋孵走得快、偏移打折都算在里面
    if (level !== 'mild') next[level] += (span.to - span.from) * speed * (carried && level === 'cool' && Number.isFinite(egg.shield) ? egg.shield : factor);
  }
  return { ...egg, heat: next };
}

/** 照累计的冷热得出最终雄性比例；没有冷热时就是原比例 */
export function getHeatedMaleRatio(egg, member) {
  const ratio = getMaleRatio(member);
  const shift = findShift(member.race, member.bloodline, '卵生');
  const window = egg.hatchDays * MINUTES_PER_DAY / 3;
  return shift && egg.heat ? shiftMaleRatio(ratio, shift, egg.heat.cool / window, egg.heat.hot / window) : ratio;
}

/** 破壳时的性别；没有抽样值的（不受温度影响、旧存档的蛋）沿用原性别 */
export function resolveHatchSex(egg, member) {
  return Number.isFinite(member.sexRoll) ? (member.sexRoll < getHeatedMaleRatio(egg, member) ? '男' : '女') : null;
}

// ---- 体内感温 ----
// fetus.thermalSex = { from, to, ratio, shift, roll, day, cool, hot, result? }：窗口与规则在建立时锁定，
// day 是已结算到这一胎的第几个等效孕日，cool／hot 是窗口里累计的等效孕日。整笔只存档，不对外。

/** 着床后、性别与血统都定案了才呼叫；已有的、不受温度影响的不动 */
export function startThermalSex(fetus, pregnancyKey, ownDays = 0) {
  if (!fetus || fetus.thermalSex) return;
  const rule = getFetusThermalRule(fetus);
  if (rule?.mode !== 'womb') return;
  fetus.thermalSex = {
    ...WOMB_WINDOW, ratio: rule.baseRatio, shift: { cool: rule.cool, hot: rule.hot },
    roll: drawSexRoll(fetus, rule.baseRatio, `${pregnancyKey}:${fetus.embryoId}`, pregnancyKey),
    day: Math.max(0, Number(ownDays) || 0), cool: 0, hot: 0,
  };
}

/** 一段孕程：故事分钟 fromMinute→toMinute 走过这一胎的 fromDay→toDay（等效孕日）。孕程没动的不加权 */
export function accrueThermalSex(fetus, { fromMinute, toMinute, fromDay, toDay }, cal, envHeat = null) {
  const state = fetus?.thermalSex;
  if (!state || fetus.sexFixed || !(toDay > fromDay) || !(toMinute > fromMinute)) return;
  const start = Math.max(fromDay, state.day, state.from);
  const end = Math.min(toDay, state.to);
  if (end > start) {
    const rate = (toMinute - fromMinute) / (toDay - fromDay);
    const minuteOf = (day) => fromMinute + (day - fromDay) * rate;
    for (const span of envHeat ? [{ from: minuteOf(start), to: minuteOf(end), heat: envHeat }] : listHeatSpans(cal, minuteOf(start), minuteOf(end))) {
      if (span.heat !== 'mild') state[span.heat] += (span.to - span.from) / rate;
    }
  }
  state.day = Math.max(state.day, toDay);
  if (state.day >= state.to && !state.result) state.result = drawThermalResult(state);
}

export function getThermalMaleRatio(state) {
  const window = state.to - state.from;
  return shiftMaleRatio(state.ratio, state.shift, state.cool / window, state.hot / window);
}
const drawThermalResult = (state) => (state.roll < getThermalMaleRatio(state) ? '男' : '女');

/** 离开母体那一刻定案：没走完的窗口当适中。之后就是一般的已知性别 */
export function resolveThermalSex(fetus) {
  if (!fetus?.thermalSex) return;
  if (!fetus.sexFixed) fetus.gender = fetus.thermalSex.result || drawThermalResult(fetus.thermalSex);
  fetus.sexFixed = true;
  delete fetus.thermalSex;
}

/** 体内感温走到哪：before 还没开始、during 进行中、after 已结束；不受温度影响的回 null */
export function getThermalPhase(fetus, ownDays) {
  const state = fetus?.sexFixed ? null : fetus?.thermalSex || (getFetusThermalRule(fetus)?.mode === 'womb' ? WOMB_WINDOW : null);
  if (!state) return null;
  const day = Number(ownDays) || 0;
  return day < state.from ? 'before' : day < state.to ? 'during' : 'after';
}
