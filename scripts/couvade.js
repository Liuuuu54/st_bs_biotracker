// 伴孕反应（1.7.6）：伴侣跟着怀孕的人出现的反应，纯叙事——不碰四值、八意、健康与负荷。
//
// 存在 chatState.couvade（跟着快照走，不放在角色或精方档案里，所以不会随角色状态送进提示词）：
//   pairs      每个有方向的组合（伴侣 → 怀孕的人）一笔：
//              living／pact 是两人之间的事，跨妊娠保留；
//              （1.7.6 起假孕也算：pregnant.pseudoKey 当识别码，伴侣相信她怀孕才判定；假孕成真沿用同一个识别码，不重抽）
//              preg 起到 done 为止都属于这一次妊娠，换了妊娠就整组清掉
//   reactions  还在的反应；带 stage 的是产程反应，那个阶段结束就没了
//   flavors    照伴侣自己的种族命名的写法
//   cue／held   导演的节制与等命名
//   off        上一次看到开关是关的（重开时用来跳过关闭期间）
//
// 每一次抽取都由「这次妊娠的识别码＋方向＋日子或阶段」推出来，不用 Math.random：
// 读档、重新追踪、把时间拆成几段推，抽到的都一样。
import { LABOR_STAGES, PREGNANCY_STAGES } from './stage_config.js';
import { getSireRecord } from './sires.js';
import { getPregnancyBelief, getViewedPregnancyBelief } from './cognition.js';
import { describeAwayCompanion } from './perspective.js';

export const COUVADE_CHANCE_BASE = 0.15;
export const COUVADE_CHANCE_LIVING = 0.15;
export const COUVADE_CHANCE_CARE = 0.15;
const DAY = 1440;
const PRODROME = '产兆前驱';
export const COUVADE_CUE_PREFIX = '伴孕：';
/** 两行伴孕提示至少隔几楼（产程反应短，不等） */
const CUE_GAP_FLOORS = 3;
/** 「比本人还严重」至少隔几楼、隔几个故事日 */
const EGG_GAP_FLOORS = 12;
const EGG_GAP_MINUTES = 3 * DAY;

/** 编号：[图示字, 短名, 原文, 图标] */
export const COUVADE_ITEMS = Object.freeze({
  nausea: ['呕', '反胃', '跟着反胃，闻到或想到吃的就犯恶心', 'dizzy'],
  drowsy: ['困', '嗜睡', '总犯困，坐着也能睡着', 'weak'],
  smell: ['嗅', '嗅觉敏感', '对气味特别敏感，平常不在意的味道也受不了', 'sense'],
  picky: ['挑', '偏食', '口味变挑，只想吃那几样', 'instinct'],
  appetite: ['馋', '食欲变大', '胃口跟着变大，老想吃东西', 'instinct'],
  bloat: ['胀', '腹胀', '肚子发胀，裤腰变紧', 'pressure'],
  backache: ['腰', '腰酸', '腰背发酸，久站久坐都不舒服', 'pain'],
  legCramp: ['筋', '腿抽筋', '小腿抽筋，夜里会被疼醒', 'shock'],
  insomnia: ['眠', '睡不好', '翻来覆去睡不踏实', 'weak'],
  frequentUrge: ['频', '频尿感', '老觉得想上厕所，去了又没多少', 'fluid'],
  restless: ['躁', '焦躁', '坐立不安，一点动静就紧张', 'instinct'],
  fatigue: ['疲', '疲惫', '明明没做什么，却浑身疲惫', 'weak'],
  sweat: ['汗', '冒汗', '一阵阵冒汗', 'heat'],
  tense: ['紧', '紧张', '心跳得快，手心发紧', 'shock'],
  bellyTight: ['绷', '腹部紧绷', '肚子一阵阵发紧', 'pressure'],
  mimicLabor: ['娩', '拟娩', '不自觉跟着憋气用力，像自己也在生', 'pressure'],
  sharedPain: ['痛', '共感痛', '宫缩来时，自己的肚子也跟着疼', 'pain'],
  exhaustion: ['脱', '脱力', '腿软脱力，站都站不稳', 'weak'],
  // 以下只从孕者的真实症状共感而来
  dizzy: ['晕', '头晕', '跟着头晕目眩', 'dizzy'],
  headache: ['头', '头痛', '头昏沉隐隐作痛', 'pain'],
  heartburn: ['灼', '烧心', '胸口发灼、反酸', 'heat'],
  swelling: ['肿', '手脚发胀', '手脚发胀发沉', 'fluid'],
  breathless: ['喘', '胸闷', '胸口发闷，喘不过气', 'breath'],
  pelvicAche: ['胯', '胯骨酸痛', '胯骨跟着酸痛，迈步发沉', 'pressure'],
  cravings: ['味', '怪口味', '突然想吃平常不碰的东西', 'instinct'],
  thirsty: ['渴', '口渴', '总觉得口渴', 'fluid'],
  chestTender: ['胸', '胸口发胀', '胸口发胀，一碰就不舒服', 'pressure'],
  constipation: ['便', '便秘', '跟着便秘，肚子不通畅', 'pressure'],
});

/** 孕者真实症状 → 伴侣会共感到的那一项；没列的（分泌物、社交、极性、增益、产后）共感不到 */
const SHARED_MAP = Object.freeze({
  'blockage:stool': 'constipation', 'blockage:urine': 'frequentUrge', 'blockage:food': 'nausea', 'blockage:thirst': 'thirsty', 'blockage:milk': 'chestTender', 'blockage:sleep': 'insomnia',
  'acceleration:urine': 'frequentUrge', 'acceleration:thirst': 'thirsty', 'acceleration:food': 'appetite', 'acceleration:milk': 'chestTender', 'acceleration:sleep': 'drowsy', 'acceleration:odor': 'sweat',
  'somatic:dizziness': 'dizzy', 'somatic:mildCramps': 'bellyTight', 'somatic:smellSensitivity': 'smell', 'somatic:headache': 'headache',
  'somatic:backache': 'backache', 'somatic:heavyBackache': 'backache', 'somatic:legCramp': 'legCramp', 'somatic:heartburn': 'heartburn',
  'somatic:edema': 'swelling', 'somatic:heavyEdema': 'swelling', 'somatic:breathless': 'breathless', 'somatic:pelvicPain': 'pelvicAche',
  'somatic:pelvicOverload': 'pelvicAche', 'somatic:skinTight': 'bellyTight', 'somatic:cravingFood': 'cravings', 'somatic:cravingDrink': 'cravings', 'somatic:gasBloat': 'bloat',
});
/** 自己的经前症状也算同类，合并时用；不给别人共感 */
const PMS_MAP = Object.freeze({ 'pms:breast': 'chestTender', 'pms:cravings': 'cravings', 'pms:bloating': 'bloat', 'pms:fatigue': 'fatigue', 'pms:irritability': 'restless' });

const rule = (chance, min, max, pool) => Object.freeze({ chance, min, max, pool: Object.freeze(pool) });
const TERM = rule(0.4, 1, 2, ['restless', 'insomnia', 'fatigue']);
const LABOR = rule(0.75, 1, 3, ['mimicLabor', 'sharedPain', 'exhaustion']);
const EARLY = rule(0.35, 1, 2, ['nausea', 'drowsy', 'smell', 'picky']);
/** 胚前期不在表里：不出现。前驱与产程的反应随阶段结束，其余 1～3 个故事日 */
export const COUVADE_STAGE_RULES = Object.freeze({
  孕早期: EARLY, 假孕期: EARLY,
  孕中期: rule(0.15, 1, 1, ['appetite', 'bloat', 'backache']),
  孕晚期: rule(0.3, 1, 2, ['backache', 'legCramp', 'insomnia', 'frequentUrge']),
  临产期: TERM, 逾期: TERM, 延产期: TERM,
  [PRODROME]: rule(0.6, 1, 2, ['sweat', 'tense', 'bellyTight']),
  第一产程: LABOR, 第二产程: LABOR, 第三产程: LABOR,
});
const isStageBound = (stage) => stage === PRODROME || LABOR_STAGES.includes(stage);
const PSEUDO = '假孕期';
const isRealStage = (stage) => stage === PSEUDO || PREGNANCY_STAGES.includes(stage) || isStageBound(stage);

const nameOf = (value) => String(value ?? '').trim();
const own = (object, key) => (object && Object.hasOwn(object, key) ? object[key] : null);
const nowOf = (chatState) => Math.max(0, Number(chatState?.minutesPassed) || 0);

/** 0～1 均匀；同样的字串永远同一个值 */
export function couvadeDraw(...parts) {
  let hash = 2166136261;
  for (const char of parts.join('\u0001')) hash = Math.imul(hash ^ char.codePointAt(0), 16777619);
  hash = Math.imul(hash ^ (hash >>> 16), 0x85ebca6b);
  hash = Math.imul(hash ^ (hash >>> 13), 0xc2b2ae35);
  return ((hash ^ (hash >>> 16)) >>> 0) / 4294967296;
}

export function normalizeCouvade(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const list = (value) => (Array.isArray(value) ? value : []).filter((item) => item && typeof item === 'object');
  const finite = (value) => typeof value === 'number' && Number.isFinite(value);
  const directed = (item) => nameOf(item.partner) && nameOf(item.carrier) && nameOf(item.partner) !== nameOf(item.carrier);
  const pairs = list(raw.pairs).filter(directed).map((item) => ({
    partner: nameOf(item.partner), carrier: nameOf(item.carrier),
    ...(item.living === true ? { living: true } : {}), ...(item.pact === true ? { pact: true } : {}),
    ...(nameOf(item.preg) ? {
      preg: nameOf(item.preg),
      ...(typeof item.knows === 'boolean' ? { knows: item.knows } : {}), ...(item.care === true ? { care: true } : {}),
      ...(finite(item.roll) && item.roll >= 0 && item.roll < 1 ? { roll: item.roll } : {}), ...(item.hit === true ? { hit: true } : {}),
      ...(nameOf(item.stage) ? { stage: nameOf(item.stage) } : {}), ...(item.whole === true ? { whole: true } : {}),
      ...(Array.isArray(item.done) && item.done.length ? { done: item.done.map(nameOf).filter(isStageBound) } : {}),
    } : {}),
  }));
  const reactions = list(raw.reactions).filter((item) => directed(item) && nameOf(item.key) && (finite(item.until) || nameOf(item.stage))
    && (own(COUVADE_ITEMS, item.key) || (nameOf(item.title) && nameOf(item.text)))).map((item) => ({ ...item }));
  const flavors = list(raw.flavors).filter((item) => nameOf(item.partner) && item.names && typeof item.names === 'object').map((item) => ({ partner: nameOf(item.partner), identity: String(item.identity || ''), names: { ...item.names } }));
  const cue = raw.cue && typeof raw.cue === 'object' ? { ...raw.cue } : {};
  const held = raw.held && Array.isArray(raw.held.keys) && nameOf(raw.held.partner) ? { partner: nameOf(raw.held.partner), keys: raw.held.keys.map(nameOf) } : null;
  if (!pairs.length && !reactions.length && !flavors.length && !raw.off) return null;
  return { pairs, reactions, ...(flavors.length ? { flavors } : {}), ...(Object.keys(cue).length ? { cue } : {}), ...(held ? { held } : {}), ...(raw.off === true ? { off: true } : {}) };
}

const tableOf = (chatState) => (chatState?.couvade && Array.isArray(chatState.couvade.pairs) && Array.isArray(chatState.couvade.reactions) ? chatState.couvade : null);
export const isCouvadeOn = (chatState) => chatState?.couvadeEnabled !== false;

function isFrozen(chatState, name) {
  return Boolean(nameOf(own(chatState?.characters, name)?.profile?.base?.wombReturnHost));
}
/** 已注册：卵方（含扶她、孕夫）或精方档案，不分哪一方 */
export function isCouvadePartnerRegistered(chatState, name) {
  return Boolean(own(chatState?.characters, name)?.profile || getSireRecord(chatState, name));
}
export function isCouvadePartnerHere(chatState, name) {
  const character = own(chatState?.characters, name);
  if (character?.profile) return character.profile.base?.isHere !== false && !isFrozen(chatState, name);
  const sire = getSireRecord(chatState, name);
  return Boolean(sire) && sire.isHere !== false;
}
/** 交往或婚姻，任一方的纪录还在就算（纯精方的在精方档案，1.8.1）；两边都解除才算完全解除 */
export function haveRelationship(chatState, a, b) {
  const lists = (from, to) => ['emotionalMates', 'marriageMates'].some((field) => {
    const character = own(chatState?.characters, from);
    const mates = (character ? character.profile?.experience : getSireRecord(chatState, from))?.[field];
    return Array.isArray(mates) && mates.includes(to);
  });
  return lists(a, b) || lists(b, a);
}
/** 这一次怀孕的识别码：真孕要已着床，假孕用 pseudoKey；未着床、被吞进别人体内、只是谎称的都没有 */
export function getRealPregnancyKey(chatState, carrier) {
  const profile = own(chatState?.characters, carrier)?.profile;
  if (!profile || isFrozen(chatState, carrier) || !isRealStage(nameOf(profile.base?.stage))) return '';
  return nameOf(profile.base.stage === PSEUDO ? profile.pregnant?.pseudoKey : profile.pregnant?.pregnancyKey);
}
const stageOf = (chatState, carrier) => nameOf(own(chatState?.characters, carrier)?.profile?.base?.stage);

const PREGNANCY_FIELDS = ['preg', 'knows', 'care', 'roll', 'hit', 'stage', 'whole', 'done'];
function bindPregnancy(pair, preg) {
  if (nameOf(pair.preg) === preg) return;
  for (const field of PREGNANCY_FIELDS) delete pair[field];
  if (preg) pair.preg = preg;
}

export function getCouvadeChance(pair) {
  return COUVADE_CHANCE_BASE + (pair?.living ? COUVADE_CHANCE_LIVING : 0) + (pair?.care ? COUVADE_CHANCE_CARE : 0);
}

/** 伴侣相不相信她怀孕：明写的看法优先，没写过才看 companion 的知情 */
function partnerBelieves(chatState, pair) {
  const belief = getViewedPregnancyBelief(chatState, pair.partner, pair.carrier);
  return belief ? belief === 'convinced' : pair.knows === true;
}

/** 明写相信、又有交往或婚姻，却还没有这个组合：补一笔空的 */
function addBelievedPairs(chatState) {
  for (const { holder, subject, belief } of Array.isArray(chatState.pregnancyViews) ? chatState.pregnancyViews : []) {
    if (belief?.pregnancyBelief !== 'convinced' || !haveRelationship(chatState, holder, subject) || !getRealPregnancyKey(chatState, subject)) continue;
    const table = tableOf(chatState) || (chatState.couvade = { pairs: [], reactions: [] });
    if (!table.pairs.some((item) => item.partner === holder && item.carrier === subject)) table.pairs.push({ partner: holder, carrier: subject });
  }
}

function isEligible(chatState, pair) {
  return partnerBelieves(chatState, pair) && isCouvadePartnerRegistered(chatState, pair.partner) && !isFrozen(chatState, pair.partner)
    && haveRelationship(chatState, pair.partner, pair.carrier);
}

/** 固定抽值在第一次符合资格时定下来；之后资格提升只拿原值重比，中了就到这次妊娠结束 */
function isTriggered(pair) {
  if (typeof pair.roll !== 'number') pair.roll = couvadeDraw('roll', pair.preg, pair.partner, pair.carrier);
  if (pair.roll < getCouvadeChance(pair)) pair.hit = true;
  return pair.hit === true || pair.pact === true;
}

/** 孕者身上可以共感的真实症状；自由拟定的躯体症状连短名与原文一起带走 */
function listShareable(entries) {
  const items = new Map();
  for (const entry of entries) {
    if (entry.type === 'boon') continue;
    if (entry.custom) items.set(`own:${entry.title}`, { key: `own:${entry.title}`, title: entry.title, text: entry.plain, icon: entry.icon });
    else if (SHARED_MAP[entry.id]) items.set(SHARED_MAP[entry.id], { key: SHARED_MAP[entry.id] });
  }
  return [...items.values()];
}

function judge(table, pair, stage, minute, seed, shareable) {
  const config = COUVADE_STAGE_RULES[stage];
  if (!config) return;
  const draw = (...tail) => couvadeDraw('judge', pair.preg, pair.partner, pair.carrier, seed, ...tail);
  if (draw('hit') >= config.chance) return;
  const count = config.min + Math.floor(draw('count') * (config.max - config.min + 1));
  const chosen = new Set();
  for (let index = 0; index < count; index += 1) {
    const shared = draw(index, 'side') < 0.5 ? shareable.filter((item) => !chosen.has(item.key)) : [];
    const pool = shared.length ? shared : config.pool.filter((key) => !chosen.has(key)).map((key) => ({ key }));
    if (!pool.length) break;
    const picked = pool[Math.floor(draw(index, 'pick') * pool.length)];
    chosen.add(picked.key);
    const life = isStageBound(stage) ? { stage } : { until: minute + (1 + Math.floor(draw(index, 'days') * 3)) * DAY };
    const same = table.reactions.find((item) => item.partner === pair.partner && item.carrier === pair.carrier && item.key === picked.key);
    // 已经有的同一项只延长，不重新提；产程的接手后改成随阶段结束
    if (same) {
      if (life.stage) { same.stage = life.stage; delete same.until; } else if (!same.stage) same.until = Math.max(Number(same.until) || 0, life.until);
      same.preg = pair.preg;
    } else table.reactions.push({ partner: pair.partner, carrier: pair.carrier, preg: pair.preg, ...picked, ...life, since: minute });
  }
}

function enterStage(table, pair, stage, minute, shareable) {
  if (pair.stage === stage) return;
  // 整段走过、却没跨过任何一次日界的阶段：离开时补判一次
  if (pair.stage && pair.whole && !isStageBound(pair.stage)) judge(table, pair, pair.stage, minute, `whole:${pair.stage}`, shareable);
  const known = Boolean(pair.stage);
  pair.stage = stage;
  if (known) pair.whole = true;
  else delete pair.whole;
  judgeBoundStage(table, pair, stage, minute, shareable);
}

/** 前驱与正式产程：每个阶段只抽一次，进去时就抽 */
function judgeBoundStage(table, pair, stage, minute, shareable) {
  if (!isStageBound(stage) || pair.done?.includes(stage)) return;
  pair.done = [...(pair.done || []), stage];
  judge(table, pair, stage, minute, `stage:${stage}`, shareable);
}

function walkSpan(table, pair, span, shareable) {
  const from = Number(span.fromMinute), to = Number(span.toMinute);
  enterStage(table, pair, span.stage, from, shareable);
  if (isStageBound(span.stage)) return;
  const last = Math.floor(to / DAY);
  // 更早的早就消退了：只看还可能留着的那几天
  const first = Math.floor(from / DAY) + 1;
  if (last >= first) delete pair.whole;
  for (let day = Math.max(first, last - 3); day <= last; day += 1) judge(table, pair, span.stage, day * DAY, `day:${day}`, shareable);
}

function dropFinished(chatState, table) {
  const now = nowOf(chatState);
  table.reactions = table.reactions.filter((item) => isCouvadePartnerRegistered(chatState, item.partner) && (item.stage
    ? getRealPregnancyKey(chatState, item.carrier) === item.preg && stageOf(chatState, item.carrier) === item.stage
    : Number(item.until) > now));
}

/**
 * 每次时间推进与每个生效的工具之后跑一次。spans 是这段时间里每个孕者走过的阶段（{ stage, fromMinute, toMinute }）；
 * listOwn(profile) 回传本人的真实症状（不含伴孕反应，所以不会绕回来传）。
 */
export function settleCouvade(chatState, { spans = {}, listOwn = () => [] } = {}) {
  if (isCouvadeOn(chatState) && !tableOf(chatState)?.off) addBelievedPairs(chatState);
  const table = tableOf(chatState);
  if (!table || !isCouvadeOn(chatState) || table.off) return;
  const now = nowOf(chatState);
  for (const pair of table.pairs) {
    const preg = getRealPregnancyKey(chatState, pair.carrier);
    // 被吞进别人体内时整个冻结，这次妊娠还在，先放着
    if (isFrozen(chatState, pair.carrier)) continue;
    if (!pair.preg) { bindPregnancy(pair, preg); if (!preg) continue; }
    if (isEligible(chatState, pair) && isTriggered(pair)) {
      const shareable = listShareable(listOwn(own(chatState.characters, pair.carrier)?.profile || {}));
      for (const span of spans[pair.carrier] || []) {
        if (!isRealStage(span.stage)) { if (pair.stage) break; continue; }
        walkSpan(table, pair, span, shareable);
      }
      if (preg === pair.preg) {
        const stage = stageOf(chatState, pair.carrier);
        enterStage(table, pair, stage, now, shareable);
        judgeBoundStage(table, pair, stage, now, shareable);
      }
    } else { delete pair.stage; delete pair.whole; }
    if (preg !== pair.preg) bindPregnancy(pair, preg);
  }
  table.pairs = table.pairs.filter((pair) => isCouvadePartnerRegistered(chatState, pair.partner) && own(chatState.characters, pair.carrier)?.profile);
  dropFinished(chatState, table);
}

/** 剧情写明的伴侣状态（bsRecordExperience action=companion）；只改给了的那几项 */
export function setCouvadeBond(chatState, partner, carrier, bond) {
  const table = tableOf(chatState) || { pairs: [], reactions: [] };
  let pair = table.pairs.find((item) => item.partner === partner && item.carrier === carrier);
  if (!pair) { pair = { partner, carrier }; table.pairs.push(pair); }
  const preg = getRealPregnancyKey(chatState, carrier);
  bindPregnancy(pair, preg);
  const flag = (field, value) => { if (value === true) pair[field] = true; else if (value === false) delete pair[field]; };
  flag('living', bond.livingTogether);
  flag('pact', bond.empathyPact);
  const skipped = !preg && (bond.knows !== undefined || bond.activeCare !== undefined);
  if (preg) {
    if (typeof bond.knows === 'boolean') pair.knows = bond.knows;
    flag('care', bond.activeCare);
  }
  chatState.couvade = table;
  return { skipped };
}

/**
 * 送提示词的伴侣状态：两人都在场、而且剧情明写过的才有一行，只列写过的那几项（明写的不知情照给 false）。
 * 这个方向已有明写的看法（pregnancyViews）就不再重复知情。伴孕反应关掉时只剩知情。
 */
export function describeCouvadeBonds(chatState) {
  const on = isCouvadeOn(chatState);
  const rows = [];
  for (const pair of tableOf(chatState)?.pairs || []) {
    const preg = getRealPregnancyKey(chatState, pair.carrier);
    if (!preg || !isCouvadePartnerHere(chatState, pair.partner) || !isCouvadePartnerHere(chatState, pair.carrier) || !haveRelationship(chatState, pair.partner, pair.carrier)) continue;
    const current = pair.preg === preg;
    const facts = {
      ...(current && typeof pair.knows === 'boolean' && !getViewedPregnancyBelief(chatState, pair.partner, pair.carrier) ? { knows: pair.knows } : {}),
      ...(on && pair.living ? { livingTogether: true } : {}), ...(on && current && pair.care ? { activeCare: true } : {}), ...(on && pair.pact ? { empathyPact: true } : {}),
    };
    if (Object.keys(facts).length) rows.push({ pregnant: pair.carrier, partner: pair.partner, ...facts });
  }
  return rows;
}

/** 本人已经有的同类症状：伴孕那一份并进去，不另外列 */
function listOwnKeys(chatState, name, listOwn) {
  const profile = own(chatState?.characters, name)?.profile;
  if (!profile) return new Set();
  const entries = listOwn(profile);
  return new Set([...listShareable(entries).map((item) => item.key), ...entries.map((entry) => PMS_MAP[entry.id]).filter(Boolean)]);
}

/** 这个人身上还在的伴孕反应：同一项只列一次，来源合在一起 */
export function listCouvadeReactions(chatState, name, { listOwn = () => [] } = {}) {
  const table = tableOf(chatState);
  if (!table || !isCouvadeOn(chatState) || table.off) return [];
  const now = nowOf(chatState);
  const ownKeys = listOwnKeys(chatState, name, listOwn);
  const flavors = table.flavors?.find((item) => item.partner === name)?.names || {};
  const merged = new Map();
  for (const item of table.reactions) {
    if (item.partner !== name || (!item.stage && !(Number(item.until) > now)) || ownKeys.has(item.key)) continue;
    const found = merged.get(item.key);
    if (found) { found.sources.push(item.carrier); found.cued = found.cued || item.cued === true; continue; }
    const [glyph, title, text, icon] = COUVADE_ITEMS[item.key] || [item.title[0], item.title, item.text, item.icon || 'pain'];
    merged.set(item.key, { key: item.key, id: `couvade:${item.key}`, glyph, title, plain: text, icon, flavor: nameOf(own(flavors, item.key)),
      sources: [item.carrier], cued: item.cued === true, bound: Boolean(item.stage), since: Number(item.since) || 0 });
  }
  return [...merged.values()];
}

// ---- 开关 ----
export const isCouvadeCue = (line) => String(line || '').startsWith(COUVADE_CUE_PREFIX);

/**
 * 系统页开关套到这个聊天。关：等着送的提示、等命名的都拿掉。
 * 重开：从现在这一刻接着走，关闭期间走过的日子与阶段不补抽；抽值不动，过期的不回来。
 */
export function syncCouvadeSwitch(chatState, enabled) {
  if (!chatState) return;
  const on = enabled !== false;
  if (on) delete chatState.couvadeEnabled;
  else chatState.couvadeEnabled = false;
  const table = tableOf(chatState);
  if (!on) {
    if (Array.isArray(chatState.narrativeCues) && chatState.narrativeCues.some(isCouvadeCue)) chatState.narrativeCues = chatState.narrativeCues.filter((line) => !isCouvadeCue(line));
    if (!table) return;
    delete table.held;
    for (const item of table.reactions) item.cued = true;
    table.off = true;
    return;
  }
  if (!table?.off) return;
  delete table.off;
  for (const pair of table.pairs) {
    if (isFrozen(chatState, pair.carrier)) continue;
    const preg = getRealPregnancyKey(chatState, pair.carrier);
    if (pair.preg !== preg) bindPregnancy(pair, preg);
    if (!preg) continue;
    const stage = stageOf(chatState, pair.carrier);
    pair.stage = stage;
    delete pair.whole;
    if (isStageBound(stage) && !pair.done?.includes(stage)) pair.done = [...(pair.done || []), stage];
  }
  dropFinished(chatState, table);
}

// ---- 命名 ----
function identityOf(chatState, name) {
  const base = own(chatState?.characters, name)?.profile?.base || getSireRecord(chatState, name) || {};
  return `${nameOf(base.race)}|${nameOf(base.derivedType)}`;
}

/** 等命名的那位伴侣与要命名的项目；没有回 null */
export function getHeldCouvade(chatState, options) {
  const held = isCouvadeOn(chatState) ? tableOf(chatState)?.held : null;
  if (!held) return null;
  const items = listCouvadeReactions(chatState, held.partner, options).filter((item) => held.keys.includes(item.key));
  return items.length ? { partner: held.partner, items } : null;
}

export function setCouvadeFlavor(chatState, name, key, text) {
  const table = tableOf(chatState);
  if (!table || !text) return false;
  const identity = identityOf(chatState, name);
  let record = table.flavors?.find((item) => item.partner === name);
  if (!record) { record = { partner: name, identity, names: {} }; table.flavors = [...(table.flavors || []), record]; }
  if (record.identity !== identity) { record.identity = identity; record.names = {}; }
  Object.defineProperty(record.names, key, { value: text, enumerable: true, configurable: true, writable: true });
  return true;
}

// ---- 导演 ----
const describeItem = (item) => (item.flavor ? `${item.flavor}（${item.plain}）` : item.plain);

function buildReactionLine(chatState, partner, items) {
  const sources = [...new Set(items.flatMap((item) => item.sources))].filter((name) => isCouvadePartnerHere(chatState, name));
  const texts = items.map(describeItem).join('、');
  if (!sources.length) return `${COUVADE_CUE_PREFIX}${describeAwayCompanion(partner, texts)}`;
  const profileOf = (name) => own(chatState.characters, name)?.profile;
  // 孕者本人还没认定：提醒不要借这一行替她点破
  const unsure = sources.filter((name) => getPregnancyBelief(profileOf(name)) !== 'convinced');
  const pseudo = sources.filter((name) => stageOf(chatState, name) === PSEUDO);
  return `${COUVADE_CUE_PREFIX}${partner}跟着${pseudo.length ? '相信怀孕的' : '怀孕的'}${sources.join('、')}起了反应：${texts}`
    + `（${partner}自己的体感，不是${partner}的妊娠；一笔即可${unsure.length ? `；${unsure.join('、')}还没认定自己怀孕，不要点破` : ''}${pseudo.length ? `；系统事实：${pseudo.join('、')}是假孕、没有胎儿，${partner}不一定知道` : ''}）`;
}

function emitReactions(chatState, table, partner, keys, listOwn, floor) {
  const items = listCouvadeReactions(chatState, partner, { listOwn }).filter((item) => keys.includes(item.key));
  for (const item of table.reactions) if (item.partner === partner && keys.includes(item.key)) item.cued = true;
  if (!items.length) return '';
  if (floor !== null) table.cue = { ...(table.cue || {}), floor };
  return buildReactionLine(chatState, partner, items);
}

const gapPassed = (floor, last, gap) => !Number.isFinite(last) || floor < last || floor - last >= gap;

/** 每楼最多一行：先给新出现的反应，没有才考虑「比本人还严重」；离场的留着，回来再说 */
export function collectCouvadeCue(chatState, { density = 'balanced', floor = 0, listOwn = () => [] } = {}) {
  const table = tableOf(chatState);
  if (!table || !isCouvadeOn(chatState) || table.off) return '';
  for (const record of table.flavors || []) if (record.identity !== identityOf(chatState, record.partner)) { record.identity = identityOf(chatState, record.partner); record.names = {}; }
  const held = table.held;
  delete table.held;
  if (density === 'story') {
    for (const item of table.reactions) item.cued = true;
    return '';
  }
  if (held && isCouvadePartnerHere(chatState, held.partner)) {
    const line = emitReactions(chatState, table, held.partner, held.keys, listOwn, floor);
    if (line) return line;
  }
  const partners = [...new Set(table.reactions.map((item) => item.partner))].filter((name) => isCouvadePartnerHere(chatState, name));
  const fresh = partners.map((partner) => ({ partner, items: listCouvadeReactions(chatState, partner, { listOwn }).filter((item) => !item.cued) }))
    .filter((entry) => entry.items.length)
    .sort((a, b) => Number(b.items.some((item) => item.bound)) - Number(a.items.some((item) => item.bound)) || a.items[0].since - b.items[0].since);
  const next = fresh[0];
  if (next && (next.items.some((item) => item.bound) || gapPassed(floor, table.cue?.floor, CUE_GAP_FLOORS))) {
    const keys = next.items.map((item) => item.key);
    if (next.items.some((item) => !item.flavor)) {
      table.held = { partner: next.partner, keys };
      table.cue = { ...(table.cue || {}), floor };
      return '';
    }
    return emitReactions(chatState, table, next.partner, keys, listOwn, floor);
  }
  if (next || !gapPassed(floor, table.cue?.floor, 1)) return '';
  return collectWorseCue(chatState, table, partners, listOwn, floor);
}

/** 彩蛋：同一来源的反应数多过孕者自己的妊娠不适（增益、经前、她自己的伴孕反应都不算） */
function collectWorseCue(chatState, table, partners, listOwn, floor) {
  const now = nowOf(chatState);
  const at = Number(table.cue?.eggAt);
  if (!gapPassed(floor, table.cue?.eggFloor, EGG_GAP_FLOORS) || (Number.isFinite(at) && now >= at && now - at < EGG_GAP_MINUTES)) return '';
  for (const partner of partners) {
    const items = listCouvadeReactions(chatState, partner, { listOwn });
    for (const carrier of new Set(items.flatMap((item) => item.sources))) {
      const profile = own(chatState.characters, carrier)?.profile;
      if (!getRealPregnancyKey(chatState, carrier) || !isCouvadePartnerHere(chatState, carrier) || getPregnancyBelief(profile) !== 'convinced') continue;
      if (items.filter((item) => item.sources.includes(carrier)).length <= countOwnDiscomfort(profile, listOwn)) continue;
      table.cue = { ...(table.cue || {}), eggFloor: floor, eggAt: now };
      return `${COUVADE_CUE_PREFIX}${partner}的反应比${stageOf(chatState, carrier) === PSEUDO ? '相信怀孕的' : '怀孕的'}${carrier}本人还严重（偶尔带一笔两人的反差即可，不必展开）`;
    }
  }
  return '';
}

/** 本人实际的妊娠不适：症状项数；产兆前驱与产程里的宫缩另算一项 */
function countOwnDiscomfort(profile, listOwn) {
  return listOwn(profile).filter((entry) => entry.type !== 'boon' && entry.type !== 'pms').length + (isStageBound(nameOf(profile?.base?.stage)) ? 1 : 0);
}

/** 命名请求跑完（成不成都调）：补上压着的那一行 */
export function flushHeldCouvadeCue(chatState, { density = 'balanced', listOwn = () => [] } = {}) {
  const table = tableOf(chatState);
  const held = table?.held;
  if (!held) return '';
  delete table.held;
  if (!isCouvadeOn(chatState) || density === 'story' || !isCouvadePartnerHere(chatState, held.partner)) return '';
  return emitReactions(chatState, table, held.partner, held.keys, listOwn, null);
}
