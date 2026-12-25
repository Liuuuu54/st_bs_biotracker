// 角色认知（1.7.6）：profile.belief 是她当下的主观妊娠与生殖认知，profile.lastExam 是最近一次检查。
//
// 只记她相信什么：可以没怀孕却相信怀了、猜错胎数与父亲、相信早已不存在的胎儿。系统真相改变时不改认知，
// 只在互相矛盾或太久没更新时标 belief.stale，等剧情写到再由 bsRecordExperience action=cognition 更新。
//
// belief 里给系统用的栏位（送提示词前由 describeBelief 拿掉）：
//   cycle_   这份「相信怀孕」是哪一轮周期形成或重新确认的（自然假孕的资格，抽过就拿掉）
//   away_    离场累积的分钟数
//   fetuses[].embryoId  关联到哪一个真实胎儿；只由可见序号解析而来，对方消失后留着、不声张

export const PREGNANCY_BELIEFS = Object.freeze(['unaware', 'suspected', 'convinced', 'denied']);
export const PREGNANCY_BELIEF_LABELS = Object.freeze({ unaware: '没想过自己怀孕', suspected: '怀疑自己怀孕', convinced: '相信自己怀孕', denied: '认定自己没怀孕' });
export const BELIEF_NUMBER_FIELDS = Object.freeze(['gestationDays', 'fetusCount', 'gestationSpeed']);
export const BELIEF_TEXT_FIELDS = Object.freeze(['dueDate', 'reproductionType', 'pregnancyHealth', 'laborBelief', 'cycle', 'ovulation', 'fertility', 'contraception', 'fertilization', 'special']);
export const BELIEF_FETUS_TEXT_FIELDS = Object.freeze(['gender', 'race', 'father', 'health', 'position']);
/** 只对这一轮周期有意义的认知：进入月经时清掉 */
const CYCLE_FIELDS = Object.freeze(['cycle', 'ovulation', 'contraception', 'fertilization']);
/** 跟着某一次怀孕的认知：确知结束时归进认知纪录 */
const PREGNANCY_FIELDS = Object.freeze(['pregnancyBelief', 'gestationDays', 'fetusCount', 'gestationSpeed', 'dueDate', 'reproductionType', 'pregnancyHealth', 'laborBelief', 'fetuses']);
const BELIEF_KEYS = new Set(['pregnancyBelief', ...BELIEF_NUMBER_FIELDS, ...BELIEF_TEXT_FIELDS, 'fetuses']);
const FETUS_INPUT_KEYS = new Set(['id', 'fetusIndex', 'remove', ...BELIEF_FETUS_TEXT_FIELDS, 'alive', 'gestationDays']);
const FETUS_LIMIT = 20;
const NUMBER_MAX = Object.freeze({ gestationDays: 99999, fetusCount: 99, gestationSpeed: 280 });
/** 离场满这么多故事日，认知标成陈旧 */
export const BELIEF_AWAY_DAYS = 14;

const isObject = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const text = (value) => (typeof value === 'string' ? value.trim() : '');
const finite = (value) => typeof value === 'number' && Number.isFinite(value);
const validNumber = (key, value) => finite(value) && value >= 0 && value <= NUMBER_MAX[key] && (key !== 'fetusCount' || Number.isInteger(value));

export function getPregnancyBelief(profile) {
  const value = profile?.belief?.pregnancyBelief;
  return PREGNANCY_BELIEFS.includes(value) ? value : '';
}
/** 她相信（不含怀疑）自己怀孕；与真相无关 */
export const believesPregnant = (profile) => getPregnancyBelief(profile) === 'convinced';
/** 怀疑或相信 */
export const suspectsPregnancy = (profile) => ['suspected', 'convinced'].includes(getPregnancyBelief(profile));

function normalizeBeliefFetus(raw) {
  if (!isObject(raw) || !text(raw.id)) return null;
  const fetus = { id: text(raw.id) };
  if (raw.embryoId !== undefined && raw.embryoId !== null) fetus.embryoId = raw.embryoId;
  for (const key of BELIEF_FETUS_TEXT_FIELDS) if (text(raw[key])) fetus[key] = text(raw[key]);
  if (typeof raw.alive === 'boolean') fetus.alive = raw.alive;
  if (validNumber('gestationDays', raw.gestationDays)) fetus.gestationDays = raw.gestationDays;
  return fetus;
}

/** 存档读回来的 belief；空的回 null */
export function normalizeBelief(raw) {
  if (!isObject(raw)) return null;
  const belief = {};
  if (PREGNANCY_BELIEFS.includes(raw.pregnancyBelief)) belief.pregnancyBelief = raw.pregnancyBelief;
  for (const key of BELIEF_NUMBER_FIELDS) if (validNumber(key, raw[key])) belief[key] = raw[key];
  for (const key of BELIEF_TEXT_FIELDS) if (text(raw[key])) belief[key] = text(raw[key]);
  const ids = new Set();
  const fetuses = (Array.isArray(raw.fetuses) ? raw.fetuses : []).map(normalizeBeliefFetus).filter((item) => item && !ids.has(item.id) && ids.add(item.id));
  if (fetuses.length) belief.fetuses = fetuses.slice(0, FETUS_LIMIT);
  if (!Object.keys(belief).length) return null;
  if (raw.stale === true) belief.stale = true;
  if (finite(raw.cycle_)) belief.cycle_ = raw.cycle_;
  if (finite(raw.away_) && raw.away_ > 0) belief.away_ = raw.away_;
  return belief;
}

/** 参数检查；没问题回空字串 */
export function validateBeliefPatch(patch) {
  if (!isObject(patch) || !Object.keys(patch).length) return 'belief 须为至少一项的物件。';
  const unknown = Object.keys(patch).filter((key) => !BELIEF_KEYS.has(key));
  if (unknown.length) return `belief 含不认得的栏位：${unknown.join('、')}。`;
  if (patch.pregnancyBelief !== undefined && patch.pregnancyBelief !== null && !PREGNANCY_BELIEFS.includes(patch.pregnancyBelief)) return `pregnancyBelief 须为 ${PREGNANCY_BELIEFS.join('、')} 或 null。`;
  for (const key of BELIEF_NUMBER_FIELDS) if (patch[key] !== undefined && patch[key] !== null && !validNumber(key, patch[key])) return `belief.${key} 须为合理的非负数字或 null。`;
  for (const key of BELIEF_TEXT_FIELDS) if (patch[key] !== undefined && patch[key] !== null && !text(patch[key])) return `belief.${key} 须为文字或 null。`;
  if (patch.fetuses === undefined || patch.fetuses === null) return '';
  if (!Array.isArray(patch.fetuses) || patch.fetuses.length > FETUS_LIMIT) return `belief.fetuses 须为最多 ${FETUS_LIMIT} 笔的阵列或 null。`;
  for (const item of patch.fetuses) {
    if (!isObject(item)) return 'belief.fetuses 的每一笔须为物件。';
    const extra = Object.keys(item).filter((key) => !FETUS_INPUT_KEYS.has(key));
    if (extra.length) return `belief.fetuses 含不认得的栏位：${extra.join('、')}。`;
    if (item.id !== undefined && !text(item.id)) return 'belief.fetuses[].id 须为文字。';
    if (item.fetusIndex !== undefined && item.fetusIndex !== null && (!Number.isInteger(item.fetusIndex) || item.fetusIndex < 0)) return 'belief.fetuses[].fetusIndex 无效。';
    for (const key of BELIEF_FETUS_TEXT_FIELDS) if (item[key] !== undefined && item[key] !== null && !text(item[key])) return `belief.fetuses[].${key} 须为文字或 null。`;
    if (item.alive !== undefined && item.alive !== null && typeof item.alive !== 'boolean') return 'belief.fetuses[].alive 须为布尔值或 null。';
    if (item.gestationDays !== undefined && item.gestationDays !== null && !validNumber('gestationDays', item.gestationDays)) return 'belief.fetuses[].gestationDays 无效。';
    if (item.remove !== undefined && typeof item.remove !== 'boolean') return 'belief.fetuses[].remove 须为布尔值。';
    if (item.remove === true && !text(item.id)) return 'belief.fetuses[].remove 须指定 id。';
  }
  return '';
}

function nextFetusId(list) {
  let number = list.reduce((max, item) => Math.max(max, Number(/^b(\d+)$/.exec(item.id)?.[1]) || 0), 0) + 1;
  while (list.some((item) => item.id === `b${number}`)) number += 1;
  return `b${number}`;
}

/** 已关联的主观胎儿与 fetus.selectedFather 是同一个值：以真实胎儿身上那份为准抄过来 */
export function syncBeliefFathers(profile) {
  const list = profile?.belief?.fetuses;
  if (!Array.isArray(list)) return;
  const fetuses = Array.isArray(profile?.pregnant?.fetuses) ? profile.pregnant.fetuses : [];
  for (const item of list) {
    if (item.embryoId === undefined) continue;
    const fetus = fetuses.find((entry) => entry?.embryoId === item.embryoId);
    if (!fetus) continue;
    if (text(fetus.selectedFather)) item.father = text(fetus.selectedFather);
    else delete item.father;
  }
}

function applyFetusPatch(profile, belief, list, resolveFetus, shareFather) {
  const real = Array.isArray(profile?.pregnant?.fetuses) ? profile.pregnant.fetuses : [];
  const next = (belief.fetuses || []).map((item) => ({ ...item }));
  for (const input of list) {
    const id = text(input.id);
    let item = id ? next.find((entry) => entry.id === id) : null;
    if (id && !item) return { error: `没有主观胎儿 ${id}；新增时不给 id。` };
    if (input.remove === true) { next.splice(next.indexOf(item), 1); continue; }
    let fetus = null;
    if (Number.isInteger(input.fetusIndex)) {
      fetus = resolveFetus(real, input.fetusIndex);
      if (!fetus || fetus.pendingImplantation) return { error: 'belief.fetuses[].fetusIndex 无效。' };
      const linked = next.find((entry) => entry.embryoId === fetus.embryoId);
      if (item && linked && linked !== item) return { error: `这一胎已经关联到 ${linked.id}。` };
      if (!item) item = linked;
    }
    if (!item) {
      if (next.length >= FETUS_LIMIT) return { error: `主观胎儿最多 ${FETUS_LIMIT} 笔。` };
      item = { id: nextFetusId(next) };
      next.push(item);
    }
    if (input.fetusIndex === null) delete item.embryoId;
    if (fetus) item.embryoId = fetus.embryoId;
    for (const key of [...BELIEF_FETUS_TEXT_FIELDS, 'alive', 'gestationDays']) {
      if (input[key] === undefined) continue;
      if (input[key] === null) delete item[key];
      else item[key] = typeof input[key] === 'string' ? text(input[key]) : input[key];
    }
    const target = item.embryoId === undefined ? null : real.find((entry) => entry?.embryoId === item.embryoId);
    // 对别人的看法不动她自己的认定
    if (shareFather && target && input.father !== undefined) target.selectedFather = input.father === null ? null : text(input.father);
  }
  return { list: next };
}

/** 有没有真实、已着床的胎儿 */
export const hasRealPregnancy = (profile) => (Array.isArray(profile?.pregnant?.fetuses) ? profile.pregnant.fetuses : []).some((fetus) => fetus && !fetus.pendingImplantation);

/** 封存用的一句话：她原本怎么相信 */
export function summarizePregnancyBelief(belief) {
  if (!belief) return '';
  const parts = [];
  if (belief.pregnancyBelief) parts.push(PREGNANCY_BELIEF_LABELS[belief.pregnancyBelief]);
  if (finite(belief.gestationDays)) parts.push(`以为孕 ${Math.round(belief.gestationDays)} 天`);
  if (finite(belief.fetusCount)) parts.push(`以为有 ${belief.fetusCount} 胎`);
  for (const [key, label] of [['dueDate', '预产期'], ['reproductionType', '生产方式'], ['pregnancyHealth', '孕况'], ['laborBelief', '对分娩']]) if (belief[key]) parts.push(`${label}：${belief[key]}`);
  for (const item of belief.fetuses || []) {
    const detail = [item.gender, item.race, item.father ? `认定父亲是${item.father}` : '', item.health, item.alive === false ? '以为已经没了' : ''].filter(Boolean);
    if (detail.length) parts.push(`胎儿（${detail.join('，')}）`);
  }
  return parts.join('；');
}

/** 把跟着上一次怀孕的认知拿掉，回传封存的一句话（没有内容就空字串） */
export function archivePregnancyBelief(profile) {
  const belief = profile?.belief;
  if (!belief) return '';
  const summary = suspectsPregnancy(profile) || belief.fetuses?.length ? summarizePregnancyBelief(belief) : '';
  for (const key of [...PREGNANCY_FIELDS, 'stale', 'cycle_', 'away_']) delete belief[key];
  if (!Object.keys(belief).length) delete profile.belief;
  return summary;
}

/**
 * 局部更新：省略不变、null 清空。profile 就地修改；回传 { error } 或 { archived, denied }。
 * 改成 denied、unaware 或清空，而这次怀孕在系统里已经结束：旧的内容封存成一句话交给呼叫端记进认知纪录。
 */
export function applyBeliefPatch(profile, patch, { resolveFetus = (list, index) => list[index], shareFather = true } = {}) {
  const error = validateBeliefPatch(patch);
  if (error) return { error };
  const given = (key) => Object.hasOwn(patch, key) && patch[key] !== undefined;
  const before = suspectsPregnancy(profile);
  let archived = '';
  if (given('pregnancyBelief') && before && !['suspected', 'convinced'].includes(patch.pregnancyBelief) && !hasRealPregnancy(profile)) archived = archivePregnancyBelief(profile);
  const belief = { ...(profile.belief || {}) };
  if (given('fetuses')) {
    if (patch.fetuses === null) delete belief.fetuses;
    else {
      const result = applyFetusPatch(profile, belief, patch.fetuses, resolveFetus, shareFather);
      if (result.error) return result;
      if (result.list.length) belief.fetuses = result.list;
      else delete belief.fetuses;
    }
  }
  for (const key of ['pregnancyBelief', ...BELIEF_NUMBER_FIELDS, ...BELIEF_TEXT_FIELDS]) {
    if (!given(key)) continue;
    if (patch[key] === null) delete belief[key];
    else belief[key] = typeof patch[key] === 'string' ? text(patch[key]) : patch[key];
  }
  // 只有这次明写了怀疑或相信，才算这一轮形成或重新确认
  if (['suspected', 'convinced'].includes(patch.pregnancyBelief)) belief.cycle_ = Number(profile.cognitionCycle) || 0;
  else if (given('pregnancyBelief')) delete belief.cycle_;
  // 更新到怀孕本身的认知才算重新看过；只改周期推算不洗掉陈旧标记
  if (PREGNANCY_FIELDS.some(given)) { delete belief.stale; delete belief.away_; }
  profile.belief = normalizeBelief(belief) || undefined;
  if (!profile.belief) delete profile.belief;
  if (shareFather) syncBeliefFathers(profile);
  return { archived, denied: patch.pregnancyBelief === 'denied' };
}

/** 主观孕龄跟着故事时间走：她知道的倍率（没有就照常速）；不知道孕龄的不猜。离场太久标成陈旧 */
export function advanceBelief(profile, minutes) {
  const belief = profile?.belief;
  const span = Number(minutes);
  if (!belief || !(span > 0)) return;
  if (suspectsPregnancy(profile)) {
    const days = span / 1440 * (finite(belief.gestationSpeed) ? belief.gestationSpeed : 1);
    if (finite(belief.gestationDays)) belief.gestationDays = Math.min(NUMBER_MAX.gestationDays, belief.gestationDays + days);
    for (const item of belief.fetuses || []) if (finite(item.gestationDays) && item.alive !== false) item.gestationDays = Math.min(NUMBER_MAX.gestationDays, item.gestationDays + days);
  }
  if (profile.base?.isHere !== false) { delete belief.away_; return; }
  belief.away_ = (Number(belief.away_) || 0) + span;
  if (belief.away_ >= BELIEF_AWAY_DAYS * 1440 && belief.pregnancyBelief) belief.stale = true;
}

/** 与身体的现况对不上（怀孕结束、来月经）：只标陈旧，不改内容 */
export function markBeliefStale(profile) {
  if (suspectsPregnancy(profile)) profile.belief.stale = true;
}

/** 进入月经：清掉这一轮的周期推算与当次避孕，相信怀孕的留着、标陈旧 */
export function refreshCycleBelief(profile) {
  const belief = profile?.belief;
  if (!belief) return;
  for (const key of CYCLE_FIELDS) delete belief[key];
  delete belief.cycle_;
  if (!Object.keys(belief).length) delete profile.belief;
  else markBeliefStale(profile);
}

/**
 * 送提示词的认知：拿掉系统栏位、孕龄取整。labelOf(embryoId) 给追踪模型回可见序号（从 0 起），没有就不写；
 * keepStale=false 时连陈旧标记也不给（角色视角：标记本身会透露她想错了）。
 */
export function describeBelief(profile, { labelOf = null, keepStale = true } = {}) {
  const belief = normalizeBelief(profile?.belief);
  if (!belief) return null;
  const view = { ...belief };
  delete view.cycle_;
  delete view.away_;
  if (!keepStale) delete view.stale;
  if (finite(view.gestationDays)) view.gestationDays = Math.round(view.gestationDays * 10) / 10;
  if (view.fetuses) {
    view.fetuses = view.fetuses.map(({ id, embryoId, ...item }) => {
      const index = labelOf && embryoId !== undefined ? labelOf(embryoId) : -1;
      return { ...(labelOf ? { id } : {}), ...(index >= 0 ? { fetusIndex: index } : {}), ...item,
        ...(finite(item.gestationDays) ? { gestationDays: Math.round(item.gestationDays * 10) / 10 } : {}) };
    });
  }
  return view;
}

// ---- 对别人怀孕的看法（chatState.pregnancyViews，见 pregnancy_views.js）----
export const getPregnancyView = (chatState, holder, subject) => (Array.isArray(chatState?.pregnancyViews) ? chatState.pregnancyViews : []).find((item) => item.holder === holder && item.subject === subject) || null;
/** 持有人对对象怀孕的明写看法；没写过回空字串（呼叫端再看 companion 的知情） */
export const getViewedPregnancyBelief = (chatState, holder, subject) => getPregnancyBelief(getPregnancyView(chatState, holder, subject));

// ---- 最近一次检查 ----
export function normalizeLastExam(raw) {
  if (!isObject(raw)) return null;
  const exam = { female: text(raw.female), time: text(raw.time), checkup: text(raw.checkup), truth: text(raw.truth) };
  return Object.values(exam).every(Boolean) ? exam : null;
}

/** bsReproductiveExam：只换掉最近一次检查；不掷骰、不改认知与生理 */
export function recordReproductiveExam(chatState, args) {
  const female = text(args?.female);
  const skip = (reason) => ({ applied: false, message: `bsReproductiveExam skipped for ${female || '(empty)'}: ${reason}` });
  const character = Object.hasOwn(chatState?.characters || {}, female) ? chatState.characters[female] : null;
  if (!character?.profile) return skip('unknown character.');
  const extra = Object.keys(args).filter((key) => !['female', 'time', 'checkup', 'truth'].includes(key));
  if (extra.length) return skip(`含不认得的参数：${extra.join('、')}。`);
  const exam = normalizeLastExam({ ...args, female });
  if (!exam) return skip('time、checkup、truth 都要写成文字。');
  chatState.characters[female] = { ...character, profile: { ...character.profile, lastExam: exam } };
  return { applied: true, message: `bsReproductiveExam applied to ${female}：检查已记录；没有治疗效果，也不代表她或任何人知道结果。` };
}

// ---- 自然假孕 ----
/** 整天数：[最少, 最多, 机率] */
export const PSEUDO_DURATION_BANDS = Object.freeze([[7, 14, 0.4], [15, 28, 0.35], [29, 56, 0.2], [57, 84, 0.05]]);
export const PSEUDO_CHANCE_CAP = 0.3;
/** 明确得知是假孕之后，自然假孕最多再撑几天 */
export const PSEUDO_KNOWN_DAYS = 3;

/** 这一轮新形成或重新确认、还没抽过、也没变陈旧的「怀疑／相信怀孕」 */
export function isPseudoEligible(profile) {
  const belief = profile?.belief;
  return suspectsPregnancy(profile) && !belief.stale && belief.cycle_ === (Number(profile.cognitionCycle) || 0);
}

/** 自然假孕的机率（0～0.3）；stressRatio 是情压占个人上限的比例，recentSex 是这一轮内有过性接触 */
export function getPseudoPregnancyChance(profile, { stressRatio = 0, recentSex = false } = {}) {
  if (!isPseudoEligible(profile)) return 0;
  let points = believesPregnant(profile) ? 15 : 5;
  const psychology = profile?.psychology;
  const { desire_value: desire, mastery_value: mastery } = (psychology?.enabled === true && psychology.mens) || {};
  if (finite(desire)) points += desire > 75 ? 6 : desire > 50 ? 3 : 0;
  if (finite(mastery) && mastery <= 25) points += 3;
  points += stressRatio >= 0.9 ? 6 : stressRatio >= 0.7 ? 3 : 0;
  if (recentSex) points += 2;
  return Math.min(PSEUDO_CHANCE_CAP, points / 100);
}

/** band 与 day 都是 0～1 的固定抽值 */
export function drawPseudoDuration(band, day) {
  let left = band;
  const [min, max] = PSEUDO_DURATION_BANDS.find(([, , chance]) => { left -= chance; return left < 0; }) || PSEUDO_DURATION_BANDS.at(-1);
  return min + Math.min(max - min, Math.floor(day * (max - min + 1)));
}

// ---- 导演提示（全知旁白）的附注：不替她断言知道或不知道 ----
/** 提示里点到第几胎、胎数时的附注；和她以为的一样就不用提 */
export function describeCountNote(profile, count) {
  if (!(count > 1)) return '';
  const believed = profile?.belief?.fetusCount;
  if (believesPregnant(profile) && believed === count) return '';
  return `胎数与编号是系统事实，${finite(believed) ? `她以为有 ${believed} 胎` : '她不一定知道有几胎'}`;
}
/** unaware 是她没往怀孕想时的写法；回传以分号开头的一段，不需要就空字串 */
export function describeBeliefNote(profile, { unaware = '照她自己的理解写', count = 0 } = {}) {
  const belief = getPregnancyBelief(profile);
  const notes = [
    belief === 'convinced' ? '' : belief === 'suspected' ? '她只是怀疑自己怀孕，别写成她已经确定'
      : belief === 'denied' ? `她认定自己没有怀孕，${unaware}`
        : belief === 'unaware' ? `她还没想到自己怀孕，${unaware}` : `她有没有察觉怀孕没有记录，别写成她已经知道，${unaware}`,
    describeCountNote(profile, count),
  ].filter(Boolean);
  return notes.length ? `；${notes.join('；')}` : '';
}
