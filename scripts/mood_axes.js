// 繁育心情的资料与规则（1.8.3）：取代 6×6 推演。只存数值与开关，文字由这里的共用分级给，不请模型生成。
//
// profile.psychology（卵方、纯精方同形；双身份只有卵方那一份）：
//   version   183；没有这个标记的是旧推演资料，migratePsychology 换一次
//   enabled   本人的开关；关闭时不显示、不送、不写，值照留
//   constant  常态：mastery、conceptionDesire、impregnationDesire、autonomy、confidence
//   pregnancy 本人这一胎：{ preg, pseudo?, births, 五轴 }；妊娠结束移进 archives
//   daily     各轴最近一次变动的故事日；本胎的键前面加 preg:
//   legacy    旧资料原样留着，不显示、不送模型
// 0 与未知（null）分开。对他人的亲职五轴存在 pregnancyViews 那一笔的 parental（见 pregnancy_views.js）。

export const MOOD_VERSION = 183;
/** 最多留几次妊娠的封存 */
const MOOD_ARCHIVE_CAP = 40;

const axis = (label, question, low, high, levels) => Object.freeze({ label, question, low, high, levels: Object.freeze(levels) });

export const MOOD_CONSTANT_AXES = Object.freeze({
  mastery: axis('生理掌控', '我有多了解、多能掌握自己的生殖状态？', '茫然无知', '了如指掌',
    ['对身体征兆茫然无措', '只有零星的了解', '大致掌握', '熟悉自己的规律', '了如指掌']),
  conceptionDesire: axis('受孕意愿', '我有多希望自己受孕、孕育后代？', '极力避免', '极度渴望',
    ['极力避免受孕', '不太想受孕', '顺其自然', '希望受孕', '极度渴望受孕']),
  impregnationDesire: axis('授孕意愿', '我有多希望使他人受孕？', '极力避免', '极度渴望',
    ['极力避免使人受孕', '不太想使人受孕', '顺其自然', '希望使人受孕', '极度渴望使人受孕']),
  autonomy: axis('关系自主', '在亲密与繁育关系里，我有多自己做主？', '完全听从', '完全自主',
    ['习惯听从对方', '多半迁就', '有商有量', '多半自己决定', '坚持自己做主']),
  confidence: axis('育儿信心', '我相信自己能照顾好、养育好孩子吗？', '毫无信心', '充满信心',
    ['毫无信心', '信心不足', '边学边做', '颇有信心', '充满信心']),
});

export const MOOD_PREGNANCY_AXES = Object.freeze({
  acceptance: axis('孕事接纳', '我能接受自己这次怀孕吗？', '无法接受', '欣然接受',
    ['无法接受', '难以接受', '还在适应', '大致接受', '欣然接受']),
  pregnancyEnjoyment: axis('怀孕享受', '我有多享受怀孕时的身体变化与感受？', '苦不堪言', '十分享受',
    ['苦不堪言', '多半难受', '有苦有乐', '多半享受', '十分享受']),
  stance: axis('孕况展现', '我愿意让别人看出或知道我怀孕吗？', '极力隐瞒', '大方展现',
    ['极力隐瞒', '尽量不提', '看场合', '不介意被知道', '大方展现']),
  parentalResponsibility: axis('亲职责任', '我愿意为这一胎的照护与扶养承担多少责任？', '不愿承担', '全力承担',
    ['不愿承担', '勉强承担一点', '承担一部分', '愿意承担', '全力承担']),
  birthConfidence: axis('分娩信心', '我有多大把握顺利完成这次分娩或产卵？', '毫无把握', '十足把握',
    ['毫无把握', '忐忑不安', '半信半疑', '颇有把握', '十足把握']),
});

export const MOOD_PARENTAL_AXES = Object.freeze({
  parentalIdentity: axis('亲职认同', '我是否视自己为这个孩子的家长？', '完全不认同', '完全认同',
    ['完全不认同', '不太认同', '还没想清楚', '大致认同', '完全认同']),
  offspringAnticipation: axis('后代期待', '我有多期待这一胎的孩子出生、与孩子一起生活？', '毫无期待', '非常期待',
    ['毫无期待', '不太期待', '心情平平', '颇为期待', '非常期待']),
  parentalDisclosure: axis('亲职公开', '我愿意让别人知道自己的亲职身份吗？', '极力隐瞒', '积极公开',
    ['极力隐瞒', '尽量不提', '看场合', '不介意公开', '积极公开']),
  parentalResponsibility: axis('亲职责任', '我愿意承担多少照护与扶养责任？', '不愿承担', '愿意全力承担',
    ['不愿承担', '勉强承担一点', '承担一部分', '愿意承担', '愿意全力承担']),
  partnerCare: axis('孕伴关怀', '我有多在意怀孕对象的身体、情绪与生活需要？', '漠不关心', '十分关切',
    ['漠不关心', '不太上心', '偶尔留意', '颇为关心', '十分关切']),
});

/** 旧轴名 → 新轴名；旧认知纪录、旧呼叫照读 */
export const LEGACY_AXIS_NAMES = Object.freeze({ desire: 'conceptionDesire' });

const LEVEL_LIMITS = Object.freeze([20, 40, 60, 80, Infinity]);

export function getMoodText(definition, value) {
  if (value === null || value === undefined) return '未明';
  return definition.levels[LEVEL_LIMITS.findIndex((limit) => Number(value) <= limit)];
}

/** 这个身份适用的常态轴：纯卵方、纯精方各四，双身份五 */
export function getConstantAxisKeys(kind) {
  return Object.keys(MOOD_CONSTANT_AXES).filter((key) => (key !== 'conceptionDesire' || kind !== 'sire') && (key !== 'impregnationDesire' || kind !== 'egg'));
}

/** 读一个心情值：0 是有效值，读不懂的是未知；旧资料的极端值照留 */
export function readMoodValue(value) {
  if (value === null || value === undefined || value === '' || typeof value === 'boolean') return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

const isPlain = (value) => Boolean(value && typeof value === 'object' && !Array.isArray(value));
const pickAxes = (axes, source) => Object.fromEntries(Object.keys(axes).map((key) => [key, readMoodValue(source?.[key])]));
const normalizeDaily = (value) => (isPlain(value) ? Object.fromEntries(Object.entries(value).filter(([, day]) => Number.isFinite(day))) : {});

export function createEmptyPsychology(enabled = false) {
  return { version: MOOD_VERSION, enabled, constant: pickAxes(MOOD_CONSTANT_AXES, null), pregnancy: null, archives: [], daily: {}, legacy: {} };
}

/** 对他人的亲职五轴；不是物件回 null */
export function normalizeParentalMood(value) {
  return isPlain(value) ? pickAxes(MOOD_PARENTAL_AXES, value) : null;
}

export function normalizeMoodArchives(value, axes) {
  return (Array.isArray(value) ? value : []).filter(isPlain).map((item) => ({
    preg: String(item.preg || ''), outcome: ['birth', 'loss', 'pseudo'].includes(item.outcome) ? item.outcome : 'loss',
    endedAtMinute: Math.max(0, Number(item.endedAtMinute) || 0), values: pickAxes(axes, item.values),
  })).slice(-MOOD_ARCHIVE_CAP);
}

/** 旧推演资料的值：mens.desire(_value) 本来就是「希望自己受孕」；妊娠侧的育儿信心补进常态 */
function convertLegacy(value) {
  const read = (group, key) => readMoodValue(value?.[group]?.[`${key}_value`] ?? value?.[group]?.[key]);
  return {
    constant: { mastery: read('mens', 'mastery'), conceptionDesire: read('mens', 'desire'), impregnationDesire: null, autonomy: read('mens', 'autonomy'), confidence: read('preg', 'confidence') },
    acceptance: read('preg', 'acceptance') ?? read('preg', 'bonding'),
    stance: read('preg', 'stance'),
  };
}

const isLegacyShape = (value) => value.version !== MOOD_VERSION && ['mens', 'preg', 'stageProfiles'].some((key) => isPlain(value[key]) && Object.keys(value[key]).length > 0);

/** 每次读回来的整理；旧形状只换数值，开关照它写的（没写就关），身份规则由 migratePsychology 判断 */
export function normalizePsychology(value) {
  const source = isPlain(value) ? value : {};
  const legacyShape = isLegacyShape(source);
  const converted = legacyShape ? convertLegacy(source).constant : null;
  const constant = pickAxes(MOOD_CONSTANT_AXES, source.constant);
  if (converted) for (const key of Object.keys(constant)) constant[key] ??= converted[key];
  const group = isPlain(source.pregnancy) ? source.pregnancy : null;
  return {
    version: MOOD_VERSION,
    enabled: source.enabled === true,
    constant,
    pregnancy: group ? { preg: String(group.preg || ''), ...(group.pseudo === true ? { pseudo: true } : {}), births: Math.max(0, Number(group.births) || 0), ...pickAxes(MOOD_PREGNANCY_AXES, group) } : null,
    archives: normalizeMoodArchives(source.archives, MOOD_PREGNANCY_AXES),
    daily: normalizeDaily(source.daily),
    legacy: legacyShape ? packLegacy(source) : (isPlain(source.legacy) ? source.legacy : {}),
  };
}

/** 旧推演状态（待推演、轮次）不留，重载才不会再触发请求 */
function packLegacy(source) {
  return Object.fromEntries(['mens', 'preg', 'stageProfiles'].filter((key) => isPlain(source[key]) && Object.keys(source[key]).length).map((key) => [key, source[key]]));
}

// ---- 开关的预设 ----

const USER_ALIASES = new Set(['user', '{user}', '{{user}}', '<user>']);
/** 玩家 OFF、认得出不是玩家的 NPC ON、无法辨识玩家时 OFF */
export function resolveDefaultMoodEnabled(name, userName) {
  const key = String(name || '').trim();
  const user = String(userName || '').trim();
  if (!key || !user || USER_ALIASES.has(key.toLowerCase())) return false;
  return key.toLowerCase() !== user.toLowerCase();
}

/**
 * 旧档的明确关闭：enabled 是 false，而且不是 1.x 升级时系统替「没推演过」的人写的 false。
 * 系统写的那种会留下 reproductiveMigration 的原始资料，且当时没有推演。
 */
function isExplicitlyOff(profile, old) {
  if (old.enabled !== false) return false;
  const original = profile.reproductiveMigration?.version === 4 ? profile.reproductiveMigration.original?.psychology : null;
  if (!original) return true;
  const inferred = (value) => Object.keys(value?.stageProfiles || {}).length > 0;
  return original.enabled === false || inferred(original) || inferred(old);
}

const isPseudoStage = (stage) => stage === '假孕期';
const isCarryingStage = (stage) => /孕|产兆|产程|延产|逾期|临产|胚前|回归/.test(String(stage || '')) && stage !== '产后恢复';

/** 本人这次妊娠的识别码；没有怀孕回空字串，怀着但还没发码回 null */
export function getOwnPregnancyKey(profile) {
  const stage = String(profile?.base?.stage || '');
  if (!isCarryingStage(stage)) return '';
  const pregnant = profile?.pregnant || {};
  return String((isPseudoStage(stage) ? pregnant.pseudoKey : pregnant.pregnancyKey) || '').trim() || null;
}

/** 生过几次（顺产＋手术）：封存时与建立当时比，判断是出生还是中止 */
export function countBirths(profile) {
  return Math.max(0, Number(profile?.experience?.naturalBirthExperience) || 0) + Math.max(0, Number(profile?.experience?.surgicalBirthExperience) || 0);
}

/** 这次妊娠怎么结束的。生产次数到整次分娩完才加：先生下几名、其余在产程中没了，照孩子或蛋身上的妊娠识别码仍算出生 */
export function getPregnancyOutcome(profile, { preg, births, pseudo }) {
  const born = [...(profile?.children || []), ...(profile?.hatchingEggs || [])].some((item) => preg && item?.birthPregnancy === preg);
  if (born || countBirths(profile) > births) return 'birth';
  return pseudo ? 'pseudo' : 'loss';
}

function createPregnancyMood(profile) {
  return { preg: getOwnPregnancyKey(profile) || '', ...(isPseudoStage(profile?.base?.stage) ? { pseudo: true } : {}), births: countBirths(profile), ...pickAxes(MOOD_PREGNANCY_AXES, null) };
}

/** 旧档、旧快照第一次升级：换数值、定开关。已经是新版的原样回传，不重新判定 */
export function migratePsychology(profile, { name = '', userName = '', minutesPassed = 0 } = {}) {
  const old = isPlain(profile?.psychology) ? profile.psychology : {};
  if (old.version === MOOD_VERSION) return normalizePsychology(old);
  const next = normalizePsychology(old);
  next.enabled = isExplicitlyOff(profile, old) ? false : resolveDefaultMoodEnabled(name, userName);
  const today = Math.floor(Math.max(0, Number(minutesPassed) || 0) / 1440);
  const changedToday = new Set((Array.isArray(profile?.cognitionRecords) ? profile.cognitionRecords : [])
    .filter((record) => record?.storyDayIndex === today).flatMap((record) => Object.keys(record.psychology || {})).map((key) => LEGACY_AXIS_NAMES[key] || key));
  for (const key of changedToday) if (Object.hasOwn(MOOD_CONSTANT_AXES, key)) next.daily[key] = today;
  if (getOwnPregnancyKey(profile) !== '') {
    const { acceptance, stance } = convertLegacy(old);
    if (acceptance !== null || stance !== null) {
      next.pregnancy = { ...createPregnancyMood(profile), acceptance, stance };
      for (const key of ['acceptance', 'stance']) if (changedToday.has(key)) next.daily[`preg:${key}`] = today;
    }
  }
  return next;
}

// ---- 妊娠的延续与封存 ----

/**
 * 对上本人目前的妊娠：结束或换了一次就封存一份（开关关着也照封），不带进下一胎。
 * 假孕成真沿用识别码，所以同一组继续；逾期、延产、产程都是同一次。
 */
export function syncPregnancyMood(profile, minutesPassed = 0) {
  const psychology = profile?.psychology;
  const group = psychology?.pregnancy;
  if (!group) return false;
  // 被吞进别人体内时整个冻结
  if (String(profile.base?.wombReturnHost || '').trim()) return false;
  const key = getOwnPregnancyKey(profile);
  if (key === null) return false;
  if (key && (!group.preg || group.preg === key)) {
    group.preg = key;
    if (isPseudoStage(profile.base?.stage)) group.pseudo = true;
    else delete group.pseudo;
    return false;
  }
  const outcome = getPregnancyOutcome(profile, group);
  if (Object.keys(MOOD_PREGNANCY_AXES).some((axisKey) => group[axisKey] !== null)) {
    psychology.archives = normalizeMoodArchives([...(psychology.archives || []), { preg: group.preg, outcome, endedAtMinute: minutesPassed, values: group }], MOOD_PREGNANCY_AXES);
  }
  psychology.pregnancy = null;
  psychology.daily = Object.fromEntries(Object.entries(psychology.daily || {}).filter(([axisKey]) => !axisKey.startsWith('preg:')));
  return true;
}

// ---- 变动 ----

const SHIFT_POINTS = Object.freeze({ slight: 2, significant: 5, severe: 10 });
const SHIFT_PATTERN = /^(slight|significant|severe)_(increase|decrease)$/;
/** 一轴的写法：程度加方向，或 0–100 的初值（只有还是未知时才收） */
export const isMoodChange = (value) => SHIFT_PATTERN.test(String(value)) || (typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 100);

/**
 * 在一组五轴上套用变动：同一轴同一个故事日只算一次；未知的轴要先给初值。
 * 就地改 values 与 daily，回传 { effects: {轴: 增减}, initial: {轴: 初值}, notes }。
 */
export function applyMoodChanges(values, daily, changes, day, { axes, prefix = '' }) {
  const result = { effects: {}, initial: {}, notes: [] };
  for (const [key, change] of Object.entries(changes)) {
    const { label } = axes[key];
    if (daily[`${prefix}${key}`] === day) { result.notes.push(`${label}今天已经变动过`); continue; }
    const current = readMoodValue(values[key]);
    if (typeof change === 'number') {
      if (current !== null) { result.notes.push(`${label}已有数值，只能给变化程度`); continue; }
      values[key] = Math.round(change);
      result.initial[key] = values[key];
    } else {
      if (current === null) { result.notes.push(`${label}还是未知，先照她的表现给 0～100 的初值`); continue; }
      const [, size, direction] = SHIFT_PATTERN.exec(change);
      const start = Math.max(0, Math.min(100, current));
      const next = Math.max(0, Math.min(100, start + SHIFT_POINTS[size] * (direction === 'increase' ? 1 : -1)));
      if (next === start) continue;
      values[key] = next;
      result.effects[key] = next - start;
    }
    daily[`${prefix}${key}`] = day;
  }
  return result;
}

/** 认知纪录附带的本人心情变动：照身份与是否怀孕分到常态或本胎 */
export function shiftOwnMood(profile, changes, day, kind) {
  const psychology = normalizePsychology(profile.psychology);
  if (!psychology.enabled) return { effects: {}, initial: {}, notes: ['这个人的繁育心情已关闭'] };
  const constant = {}, pregnancy = {}, notes = [];
  const allowed = getConstantAxisKeys(kind);
  for (const [raw, change] of Object.entries(changes || {})) {
    const key = LEGACY_AXIS_NAMES[raw] || raw;
    if (allowed.includes(key)) constant[key] = change;
    else if (Object.hasOwn(MOOD_PREGNANCY_AXES, key) && kind !== 'sire') pregnancy[key] = change;
    else notes.push(`${MOOD_CONSTANT_AXES[key]?.label || MOOD_PREGNANCY_AXES[key]?.label || raw}不适用于这个人`);
  }
  const first = applyMoodChanges(psychology.constant, psychology.daily, constant, day, { axes: MOOD_CONSTANT_AXES });
  let second = { effects: {}, initial: {}, notes: [] };
  if (Object.keys(pregnancy).length) {
    if (getOwnPregnancyKey(profile) === '') notes.push('没有怀孕，本胎心情不适用');
    else if (profile.belief?.pregnancyBelief === 'unaware') notes.push('本人还不知道怀孕，本胎心情不适用');
    else {
      const group = psychology.pregnancy || createPregnancyMood(profile);
      second = applyMoodChanges(group, psychology.daily, pregnancy, day, { axes: MOOD_PREGNANCY_AXES, prefix: 'preg:' });
      if (Object.keys({ ...second.effects, ...second.initial }).length) psychology.pregnancy = group;
    }
  }
  profile.psychology = psychology;
  return { effects: { ...first.effects, ...second.effects }, initial: { ...first.initial, ...second.initial }, notes: [...notes, ...first.notes, ...second.notes] };
}

/** 注册、手动校正直接填值；整笔验证，错一项全不写。回传错误讯息或空字串 */
export function writeOwnMoodValues(profile, { constant, pregnancy } = {}, kind = 'egg') {
  const psychology = normalizePsychology(profile.psychology);
  const allowed = getConstantAxisKeys(kind);
  const check = (source, keys) => {
    for (const [key, value] of Object.entries(source || {})) {
      if (!keys.includes(key)) return `心情没有这一项：${key}`;
      if (value !== null && !(typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 100)) return `${key} 须为 0～100 或 null`;
    }
    return '';
  };
  const error = check(constant, allowed) || check(pregnancy, Object.keys(MOOD_PREGNANCY_AXES));
  if (error) return error;
  Object.assign(psychology.constant, constant || {});
  if (pregnancy && Object.keys(pregnancy).length) {
    if (getOwnPregnancyKey(profile) === '') return '没有怀孕，不能填本胎心情';
    psychology.pregnancy = { ...(psychology.pregnancy || createPregnancyMood(profile)), ...pregnancy };
  }
  profile.psychology = psychology;
  return '';
}

/** 送模型用：只给有数值的轴，{ 轴: { value, text } }；关闭或全是未知回 null */
export function projectOwnMood(profile, kind) {
  const psychology = normalizePsychology(profile?.psychology);
  if (!psychology.enabled) return null;
  const project = (axes, keys, values) => Object.fromEntries(keys.map((key) => [key, values[key] === null ? null : { value: values[key], text: getMoodText(axes[key], values[key]) }]));
  const carrying = kind !== 'sire' && getOwnPregnancyKey(profile) !== '' && profile.belief?.pregnancyBelief !== 'unaware';
  return {
    constant: project(MOOD_CONSTANT_AXES, getConstantAxisKeys(kind), psychology.constant),
    ...(carrying ? { pregnancy: project(MOOD_PREGNANCY_AXES, Object.keys(MOOD_PREGNANCY_AXES), psychology.pregnancy || pickAxes(MOOD_PREGNANCY_AXES, null)) } : {}),
  };
}
