// 跨角色的妊娠认知（1.7.6）：某人（持有人）怎么看另一位（对象）的怀孕。对自己的看法仍在 profile.belief。
//
// 存在 chatState.pregnancyViews（跟着快照走），有写过才有一笔，不预建也不补「未记录」：
//   { holder, subject, belief, preg, cognitionRecords, cognitionSummary }
//   holder 可以是任何已注册的人（卵方、纯精方；同名的扶她只有一笔），subject 一定是卵方。
//   belief 是主观认知的子集；preg 是写下时对象那次妊娠的识别码：换了妊娠就把旧的看法封存进纪录，不套到新的一胎上。
//   纪录与摘要每个方向各一堆，不混进持有人自己的 cognitionRecords／cognitionEarlier。
//
// 只记看法：不碰持有人与对象的生理、心理、护理、真实胎父，也不算持有人自己的假孕资格。
// 亲职心情五轴（1.8.3）附在同一笔上：holder 是精方、本人心情开着、而且已经知道自己与这胎的关系才建立。
//   parental 五轴数值；parentalMeta { preg, basis, births, daily, pseudo }；parentalArchives 是结束后的封存，不送模型。
//
// 送提示词一律走 listPregnancyViewRows：两人都在场、而且写过，才有一行。
import { applyBeliefPatch, advanceBelief, archivePregnancyBelief, describeBelief, getPregnancyView, getViewedPregnancyBelief, normalizeBelief, suspectsPregnancy } from './cognition.js';
import { VIEW_RECORD_BATCH, compactCognitionRecords, getStoryDayIndex } from './fetal_health.js';
import { MOOD_PARENTAL_AXES, applyMoodChanges, countBirths, getMoodText, getPregnancyOutcome, isMoodChange, normalizeMoodArchives, normalizeParentalMood } from './mood_axes.js';
import { getPersonKind, getSharedProfile } from './person.js';
import { COGNITION_METHODS, normalizeCognitionRecords, pushCognitionRecord } from './reproductive.js';
import { describeCouvadeBonds, getRealPregnancyKey, isCouvadePartnerHere, isCouvadePartnerRegistered } from './couvade.js';

/** 对别人只开放这些；周期、避孕、生产方式之类仍只能写自己的 */
export const VIEW_BELIEF_FIELDS = Object.freeze(['pregnancyBelief', 'gestationDays', 'fetusCount', 'dueDate', 'pregnancyHealth', 'fetuses']);
const VIEW_ARG_KEYS = new Set(['female', 'subject', 'action', 'time', 'method', 'content', 'pin', 'belief', 'psychology', 'parentalBasis']);
/** 建立亲职心情的根据：自认可能有亲缘、被告知是家长、主动认领、承担共同亲职。只知道朋友怀孕不算 */
export const PARENTAL_BASES = Object.freeze(['believesKin', 'named', 'claims', 'coparent']);
/** 一次最多送几行（最近写过的优先）；只送在场的人，平常远用不到 */
export const VIEW_ROW_LIMIT = 20;
/** 备注超过这个字数就整条不送：截一段出来，后半的「其实是假的」会不见，意思反过来。存档照留全文 */
export const VIEW_NOTE_LIMIT = 160;
const LONG_NOTE = '（备注较长，这里不摘录，也不要猜内容；看法以 belief 为准）';

const nameOf = (value) => String(value ?? '').trim();
const own = (object, key) => (object && Object.hasOwn(object, key) ? object[key] : null);
const profileOf = (chatState, name) => own(chatState?.characters, name)?.profile;
const nowOf = (chatState) => Math.max(0, Number(chatState?.minutesPassed) || 0);
const isFrozen = (profile) => Boolean(nameOf(profile?.base?.wombReturnHost));
const viewsOf = (chatState) => (Array.isArray(chatState?.pregnancyViews) ? chatState.pregnancyViews : []);

function pickBelief(raw) {
  const belief = normalizeBelief(raw);
  if (!belief) return null;
  const next = Object.fromEntries([...VIEW_BELIEF_FIELDS, 'stale', 'away_'].filter((key) => belief[key] !== undefined).map((key) => [key, belief[key]]));
  return VIEW_BELIEF_FIELDS.some((key) => next[key] !== undefined) ? next : null;
}

const archiveLead = (subject) => `先前对${subject}怀孕的看法到此为止：`;

/** 到这一条为止都属于先前那次怀孕：历史与钉选照留，只是不再当成目前的备注 */
function markPast(records, end = records.length) {
  for (const record of records.slice(0, end)) record.past = true;
}

export function normalizePregnancyViews(raw) {
  const seen = new Set();
  const views = (Array.isArray(raw) ? raw : []).map((item) => {
    const holder = nameOf(item?.holder), subject = nameOf(item?.subject);
    const id = `${holder}\u0001${subject}`;
    if (!holder || !subject || holder === subject || seen.has(id)) return null;
    seen.add(id);
    const belief = pickBelief(item.belief);
    const records = normalizeCognitionRecords(item.cognitionRecords);
    // 旧档没有 past 标记：封存句（系统写的）以前的都是上一次怀孕的
    markPast(records, records.findLastIndex((record) => record.source === 'system' && record.content.startsWith(archiveLead(subject))) + 1);
    const summary = item.cognitionSummary && typeof item.cognitionSummary === 'object' ? { ...item.cognitionSummary } : null;
    const parental = normalizeParentalMood(item.parental);
    const meta = item.parentalMeta && typeof item.parentalMeta === 'object' ? item.parentalMeta : {};
    const archives = normalizeMoodArchives(item.parentalArchives, MOOD_PARENTAL_AXES);
    if (!belief && !records.length && !summary && !parental && !archives.length) return null;
    return { holder, subject, ...(nameOf(item.preg) ? { preg: nameOf(item.preg) } : {}), ...(belief ? { belief } : {}), cognitionRecords: records, ...(summary ? { cognitionSummary: summary } : {}),
      ...(parental ? { parental, parentalMeta: { preg: nameOf(meta.preg) || nameOf(item.preg), basis: PARENTAL_BASES.includes(meta.basis) ? meta.basis : 'coparent', births: Math.max(0, Number(meta.births) || 0),
        daily: Object.fromEntries(Object.entries(meta.daily || {}).filter(([, day]) => Number.isFinite(day))), ...(meta.pseudo === true ? { pseudo: true } : {}) } } : {}),
      ...(archives.length ? { parentalArchives: archives } : {}) };
  }).filter(Boolean);
  return views.length ? views : null;
}

/** 每个方向自己的堆；摘要不等模型整理要点，所以不留待整理的原文 */
function compactView(view, settings) {
  compactCognitionRecords(view, settings, { batch: VIEW_RECORD_BATCH });
  if (view.cognitionSummary) delete view.cognitionSummary.pending;
}

function archiveView(view, minutesPassed, settings, time) {
  const summary = archivePregnancyBelief(view);
  if (summary) pushCognitionRecord(view, { time, content: `${archiveLead(view.subject)}${summary}`, minutesPassed }, settings);
  // 没有 belief 可封存时，光有纪录也要划清界线
  markPast(view.cognitionRecords);
  compactView(view, settings);
}

/** bsRecordExperience action=cognition 且 subject 是别人：female 是持有人 */
export function recordPregnancyView(chatState, args, source = '', { resolveFetus } = {}) {
  const holder = nameOf(args?.female), subject = nameOf(args?.subject);
  const skip = (reason) => ({ applied: false, message: `bsRecordExperience cognition skipped for ${holder || '(empty)'} → ${subject || '(empty)'}: ${reason}` });
  const extra = Object.keys(args).filter((key) => !VIEW_ARG_KEYS.has(key));
  if (extra.length) return skip(`对别人的认知不给 ${extra.join('、')}。`);
  if (!isCouvadePartnerRegistered(chatState, holder)) return skip('持有人没有注册。');
  const target = profileOf(chatState, subject);
  if (!target) return skip('subject 必须是已注册的卵方。');
  if (!nameOf(args.time)) return skip('time is required.');
  if (!COGNITION_METHODS.includes(args.method) || !nameOf(args.content)) return skip('method 或 content 无效。');
  if (args.pin !== undefined && typeof args.pin !== 'boolean') return skip('pin 须为布尔值。');
  const beyond = args.belief && typeof args.belief === 'object' ? Object.keys(args.belief).filter((key) => !VIEW_BELIEF_FIELDS.includes(key)) : [];
  if (beyond.length) return skip(`对别人的 belief 不给 ${beyond.join('、')}。`);
  const existing = getPregnancyView(chatState, holder, subject);
  if (source && existing?.cognitionRecords.some((item) => item.source === source)) return { applied: false, unchanged: true, message: '认知来源已记录。' };
  const view = existing ? structuredClone(existing) : { holder, subject, cognitionRecords: [] };
  const minutesPassed = nowOf(chatState);
  const time = nameOf(args.time);
  bindView(chatState, view, time);
  if (args.belief !== undefined) {
    const draft = { belief: view.belief, pregnant: target.pregnant };
    const result = applyBeliefPatch(draft, args.belief, { resolveFetus, shareFather: false });
    if (result.error) return skip(result.error);
    if (result.archived) {
      pushCognitionRecord(view, { time, content: `${archiveLead(subject)}${result.archived}`, minutesPassed }, chatState.reproductiveSettings);
      markPast(view.cognitionRecords);
    }
    view.belief = pickBelief(draft.belief);
    if (!view.belief) delete view.belief;
  }
  const mood = args.psychology === undefined ? null : shiftParentalMood(chatState, view, args);
  if (mood?.error) return skip(mood.error);
  pushCognitionRecord(view, { time, method: args.method, content: nameOf(args.content), minutesPassed, source: source || 'manual', pin: args.pin === true }, chatState.reproductiveSettings);
  if (mood && Object.keys(mood.effects).length) view.cognitionRecords.at(-1).psychology = mood.effects;
  compactView(view, chatState.reproductiveSettings);
  chatState.pregnancyViews = [...viewsOf(chatState).filter((item) => item !== existing), view];
  return { applied: true, message: `bsRecordExperience cognition applied: ${holder} 对 ${subject} 怀孕的看法已记录；不代表内容正确，也不改 ${subject} 自己的认知。${mood?.text || ''}` };
}

/** 亲职心情的变动（1.8.3）：不合资格就整笔不收，数值没动只附注原因 */
function shiftParentalMood(chatState, view, args) {
  const changes = args.psychology;
  if (!changes || typeof changes !== 'object' || Array.isArray(changes) || !Object.keys(changes).length) return { error: 'psychology 须为 {亲职轴: 变化}。' };
  const unknown = Object.keys(changes).filter((key) => !Object.hasOwn(MOOD_PARENTAL_AXES, key));
  if (unknown.length) return { error: `对别人怀孕的心情只有 ${Object.keys(MOOD_PARENTAL_AXES).join('、')}，没有 ${unknown.join('、')}。` };
  if (!Object.values(changes).every(isMoodChange)) return { error: 'psychology 的值须为 slight/significant/severe 加 _increase/_decrease，未知的轴给 0～100 的初值。' };
  if (args.parentalBasis !== undefined && !PARENTAL_BASES.includes(args.parentalBasis)) return { error: `parentalBasis 须为 ${PARENTAL_BASES.join('、')}。` };
  if (getPersonKind(chatState, view.holder) === 'egg') return { error: `${view.holder}不是精方，没有亲职心情；自己的心情不要带 subject。` };
  if (getSharedProfile(chatState, view.holder)?.psychology?.enabled !== true) return { error: `${view.holder}的繁育心情已关闭，不要给 psychology。` };
  if (view.belief?.pregnancyBelief === 'unaware' || view.belief?.pregnancyBelief === 'denied') return { error: `${view.holder}还不认为${view.subject}怀孕，没有亲职心情。` };
  const preg = getRealPregnancyKey(chatState, view.subject);
  if (!preg) return { error: `${view.subject}目前没有妊娠。` };
  if (!view.parental && !args.parentalBasis) return { error: `第一次记${view.holder}对${view.subject}这一胎的亲职心情要给 parentalBasis（${PARENTAL_BASES.join('、')}）；只知道对方怀孕不算。` };
  const target = profileOf(chatState, view.subject);
  const values = view.parental || normalizeParentalMood({});
  const meta = view.parentalMeta || { preg, basis: args.parentalBasis, births: countBirths(target), daily: {}, ...(target.base?.stage === '假孕期' ? { pseudo: true } : {}) };
  if (args.parentalBasis) meta.basis = args.parentalBasis;
  const result = applyMoodChanges(values, meta.daily, changes, getStoryDayIndex(nowOf(chatState)), { axes: MOOD_PARENTAL_AXES });
  view.parental = values;
  view.parentalMeta = meta;
  const parts = [...Object.entries(result.effects).map(([key, delta]) => `${key} ${delta > 0 ? '+' : ''}${delta}`), ...Object.entries(result.initial).map(([key, value]) => `${key}＝${value}`)];
  return { effects: result.effects, text: `${parts.length ? `亲职心情：${parts.join('、')}。` : ''}${result.notes.length ? `没有套用：${result.notes.join('；')}。` : ''}` };
}

/** 这一胎结束或换了一次：封存亲职心情。只留在纪录里，不替持有人知道结果 */
function settleParental(chatState, view, profile, key) {
  if (!view.parental) return;
  const meta = view.parentalMeta;
  if (key && key === meta.preg) {
    if (profile.base?.stage === '假孕期') meta.pseudo = true;
    else delete meta.pseudo;
    return;
  }
  const outcome = getPregnancyOutcome(profile, meta);
  view.parentalArchives = normalizeMoodArchives([...(view.parentalArchives || []), { preg: meta.preg, outcome, endedAtMinute: nowOf(chatState), values: view.parental }], MOOD_PARENTAL_AXES);
  delete view.parental;
  delete view.parentalMeta;
}

/** 对上对象目前的妊娠：换了一次就封存旧看法；只是结束了则标陈旧，不替持有人知道 */
function bindView(chatState, view, time = '换了一次妊娠') {
  const profile = profileOf(chatState, view.subject);
  // 被吞进别人体内时整个冻结，这次妊娠还在
  if (!profile || isFrozen(profile)) return;
  const key = getRealPregnancyKey(chatState, view.subject);
  settleParental(chatState, view, profile, key);
  if (key === (view.preg || '')) return;
  if (!key) { if (suspectsPregnancy(view)) view.belief.stale = true; return; }
  if (view.preg) archiveView(view, nowOf(chatState), chatState.reproductiveSettings, time);
  view.preg = key;
}

/** 每个生效的工具之后：对齐妊娠、拿掉已不在名单上的人 */
export function settlePregnancyViews(chatState) {
  if (!viewsOf(chatState).length) return;
  for (const view of chatState.pregnancyViews) bindView(chatState, view);
  chatState.pregnancyViews = chatState.pregnancyViews.filter((view) => profileOf(chatState, view.subject) && isCouvadePartnerRegistered(chatState, view.holder));
  if (!chatState.pregnancyViews.length) delete chatState.pregnancyViews;
}

const bothHere = (chatState, a, b) => isCouvadePartnerHere(chatState, a) && isCouvadePartnerHere(chatState, b);

/** 对方的孕龄在持有人心里也跟着故事时间走；两人没有同场太久就标陈旧 */
export function advancePregnancyViews(chatState, minutes) {
  for (const view of viewsOf(chatState)) {
    if (!view.belief) continue;
    const draft = { belief: view.belief, base: { isHere: bothHere(chatState, view.holder, view.subject) } };
    advanceBelief(draft, minutes);
  }
}

/** companion 写了知情，而这个方向已有明写的看法：跟着改，不留两份互相矛盾的 */
export function syncViewWithKnows(chatState, holder, subject, knows) {
  const view = getPregnancyView(chatState, holder, subject);
  if (!view?.belief?.pregnancyBelief || typeof knows !== 'boolean') return;
  if (knows) { view.belief.pregnancyBelief = 'convinced'; delete view.belief.stale; } else if (suspectsPregnancy(view)) view.belief.pregnancyBelief = 'unaware';
}

/** 这笔看法是不是还停在对象的上一次怀孕（换了识别码、还没有工具跑过对齐） */
function isOutdated(chatState, view) {
  const profile = profileOf(chatState, view.subject);
  if (!view.preg || !profile || isFrozen(profile)) return false;
  const key = getRealPregnancyKey(chatState, view.subject);
  return Boolean(key) && key !== view.preg;
}

/** 目前的备注：这次怀孕里钉选的最近一条，没有钉选就给最后一条；太长的整条不摘 */
function currentNote(view) {
  const records = view.cognitionRecords.filter((item) => item.past !== true);
  const latest = records.findLast((item) => item.pin === true) || records.at(-1);
  if (!latest) return '';
  return [...latest.content].length > VIEW_NOTE_LIMIT ? LONG_NOTE : latest.content;
}

/** 送模型的亲职心情：本人开关开着才有，封存的不送（送了会说破已经出生） */
function describeParental(chatState, view) {
  if (!view.parental || getSharedProfile(chatState, view.holder)?.psychology?.enabled !== true) return null;
  return Object.fromEntries(Object.keys(MOOD_PARENTAL_AXES).map((key) => [key, view.parental[key] === null ? null : { value: view.parental[key], text: getMoodText(MOOD_PARENTAL_AXES[key], view.parental[key]) }]));
}

/**
 * 送提示词的行：两人都在场、而且写过看法才有，一个方向一行。tracker 带主观胎儿的 id 与可见序号（更新同一笔要用）；
 * character 视角不带陈旧标记，也不提「没想过」（那会说破有事），companion 写过知情的照「相信」给，和局部看法并成一行；
 * 其余视角的 companion 知情走 describeCouvadeBonds，两边不重复。
 */
export function listPregnancyViewRows(chatState, { mode = 'gm', visibleIndexOf = () => -1 } = {}) {
  const tracker = mode === 'tracker', character = mode === 'character';
  // 已有明写相信与否的方向，describeCouvadeBonds 不会再给 knows，所以并进来的不会盖掉改口
  const informed = character ? describeCouvadeBonds(chatState).filter((row) => row.knows === true).map((row) => ({ holder: row.partner, subject: row.pregnant })) : [];
  const rows = [];
  for (const view of [...viewsOf(chatState)].reverse()) {
    if (!bothHere(chatState, view.holder, view.subject) || isOutdated(chatState, view)) continue;
    const at = informed.findIndex((row) => row.holder === view.holder && row.subject === view.subject);
    const described = describeBelief(view, { labelOf: tracker ? (id) => visibleIndexOf(view.subject, id) : null, keepStale: !character });
    const belief = at >= 0 ? { ...described, pregnancyBelief: 'convinced' } : described;
    if (character && (!belief || belief.pregnancyBelief === 'unaware')) continue;
    if (at >= 0) informed.splice(at, 1);
    const note = currentNote(view);
    const parental = describeParental(chatState, view);
    if (!belief && !note && !parental) continue;
    rows.push({ holder: view.holder, subject: view.subject, ...(belief ? { belief } : {}), ...(note ? { note } : {}), ...(parental ? { parental } : {}) });
  }
  for (const row of informed) rows.push({ ...row, belief: { pregnancyBelief: 'convinced' } });
  return rows.slice(0, VIEW_ROW_LIMIT);
}
