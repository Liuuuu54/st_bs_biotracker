// 叙事视角（1.7.6）：把给主线的资料照 settings.narrativePerspective 投影一次。
//   gm        全知旁白：给真相，但不宣称角色知道
//   character 角色视角：只给她的认知、她感觉得到的、已经公开的
//
// 导演提示存的是一行行全知文字；这里在每次送出时才照当下的视角、在场与认知改写，不重跑导演
// （导演有冷却与「只给一次」的副作用），所以切视角、离场、读旧快照、晚到的命名都一样安全。
// 角色视角采白名单：认得的句型改写成体感，认不得的只要沾到真相用词就整行拿掉。
import { describeBelief, getPregnancyBelief, suspectsPregnancy } from './cognition.js';

export const NARRATIVE_PERSPECTIVES = Object.freeze(['gm', 'character']);
export const normalizeNarrativePerspective = (value) => (value === 'character' ? 'character' : 'gm');

export const PERCEIVED_CUE_PREFIX = '体感：';
const EVENT_PREFIX = '刚刚发生：';
/** 角色视角每楼都给，内容固定，有没有给不透露任何事 */
export const PERCEIVED_RESTRICTION = '限制：来月经、破水、分娩、流产这类身体结果，没有写成「刚刚发生」的就不要抢先写成已经发生；身体反应的原因照角色自己的理解写';

/** 会透露真相的用词：角色视角的自由文字沾到就不送 */
const TRUTH_WORDS = /孕|妊|胎|胚|受精|着床|羊水|羊膜|破水|流产|早产|堕|小产|产程|分娩|娩|临盆|临产|产兆|产后|难产|延产|宫缩|宫颈|共生核|共鸣|幼体|腹中|孩子|宝宝|婴|骨肉|蛋|卵|壳|父|系统|不知道|不明白|其实|月经|经前|黄体|倍|步调|血脉|转化/;
/** 角色描述写的是平常样子，只挡直接写到怀孕的 */
const PREGNANCY_WORDS = /孕|妊|胎|胚|着床|受精|待产|临盆/;
export const mentionsTruth = (value) => TRUTH_WORDS.test(String(value || ''));

const own = (object, key) => (object && Object.hasOwn(object, key) ? object[key] : null);
function namesOf(chatState) {
  return [...new Set([...Object.keys(chatState?.characters || {}), ...Object.keys(chatState?.sires || {})])].filter(Boolean).sort((a, b) => b.length - a.length);
}
export function isNarrativelyPresent(chatState, name) {
  const base = own(chatState?.characters, name)?.profile?.base;
  if (base) return base.isHere !== false;
  const sire = own(chatState?.sires, name);
  return Boolean(sire) && sire.isHere !== false;
}

function safe(value, names) {
  let rest = String(value || '');
  for (const name of names) rest = rest.replaceAll(name, '');
  return !mentionsTruth(rest);
}
const dropNotes = (value) => String(value || '').replace(/（[^（）]*(?:（[^（）]*）[^（）]*)*）/g, '').trim();
/** 逐段留下没沾到真相的 */
const keepSafe = (value, names, separator = '；') => value.split(separator).map((part) => part.trim()).filter((part) => part && safe(part, names)).join(separator);
const swap = (value, pairs) => pairs.reduce((out, [from, to]) => out.replaceAll(from, to), value);

const CONTRACTION_WORDS = [['她不明白是怎么回事；', ''], ['孩子快出来了，只剩最后几阵', '下身被撑到极限，只剩最后几阵'], ['胎盘还没出来', '小腹还有些坠胀'], ['，等下一胎', ''], ['宫缩', '腹部的收缩']];
const COMPANION_WORDS = [['宫缩来时，自己的肚子也跟着疼', '肚子一阵阵发疼'], ['，像自己也在生', '']];
const BODY_WORDS = [['新出现的孕期变化：', '新出现的感觉：'], ['新出现的产后不适：', '新出现的感觉：'], ['，她以为是胖了', '']];

/** 已经发生的事：认得的改成看得到、感觉得到的那一面；body 已去掉人名 */
function perceiveEvent(body, names) {
  if (/^生下了|一下子生下了/.test(body)) {
    const what = /待孵化的蛋/.test(body) ? '一枚蛋' : `一个孩子${/（(男|女|双|无)）/.exec(body)?.[0] || ''}`;
    return `${/突然加速/.test(body) ? '来得又急又快，' : ''}生下了${what}`;
  }
  if (/破水了/.test(body)) return '下身突然涌出一股温热的水，顺着腿流下来';
  if (/突然流出大量液体和血/.test(body)) return '下腹坠胀、没怎么痛，下身却突然流出大量液体和血';
  if (/流产了|腹部绞痛、下身大量出血/.test(body)) return '腹部绞痛、下身大量出血';
  if (/下身出血/.test(body)) return `下身出血${/比平常/.test(body) ? '，比平常晚，量也多一些' : ''}`;
  if (/的月经来了/.test(body)) return `下身出血${/量也多/.test(body) ? '，比平常晚，量也多一些' : '，量和平常来月事时差不多'}`;
  if (/肚子一阵阵发紧、往下坠/.test(body)) return '的肚子一阵阵发紧、往下坠，时紧时松';
  if (/正式开始分娩/.test(body)) return '腹部的收缩变得规律、一阵比一阵紧';
  if (/宫缩变弱/.test(body)) return '腹部的收缩变弱、变稀了';
  if (/产程来得又急又猛/.test(body)) return '下腹的坠痛来得又急又猛';
  if (/卡住/.test(body)) return '使了很大的劲，下身的压迫感却停在原处，一直没有进展';
  if (/^服下/.test(body)) {
    if (/什么事也没发生/.test(body)) return '服药之后，身体没有什么特别的反应';
    return `服药之后腹痛${/流出了一些东西/.test(body) ? '、出血，流出了一些东西' : /少量出血|一点红/.test(body) ? '，见了少量的血' : '、出血'}`;
  }
  if (/排出了|取出了/.test(body)) return '下身又排出了一些东西，坠胀感轻了些';
  if (/腹中/.test(body)) return '的肚子里传来一阵说不清的动静';
  if (/羊水|湿|渗|漏/.test(body)) return '下身有些湿，有清水般的液体渗出来';
  const kept = keepSafe(dropNotes(body), names);
  return kept || null;
}

function splitOwner(value, names) {
  const owner = names.find((name) => value.startsWith(name));
  return owner ? [owner, value.slice(owner.length)] : ['', value];
}

const COMPANION_REACTION = /^(.+?)跟着(?:怀孕的|相信怀孕的)(.+?)起了反应：([^]*)$/;
const COMPANION_AWAY = /^(.+?)身上有些不舒服：([^]*)$/;
const COMPANION_WORSE = /^(.+?)的反应比(?:怀孕的|相信怀孕的)(.+?)本人还严重/;

function projectCompanionCue(line, chatState, names, perspective) {
  const body = line.slice('伴孕：'.length);
  const worse = COMPANION_WORSE.exec(body);
  if (worse) {
    const [, partner, carrier] = worse;
    if (!isNarrativelyPresent(chatState, partner) || !isNarrativelyPresent(chatState, carrier)) return null;
    if (perspective === 'gm') return line;
    return getPregnancyBelief(own(chatState.characters, carrier)?.profile) === 'convinced' ? `${PERCEIVED_CUE_PREFIX}${partner}看起来比${carrier}还不舒服（偶尔带一笔两人的反差即可）` : null;
  }
  const match = COMPANION_REACTION.exec(body) || (COMPANION_AWAY.test(body) ? COMPANION_AWAY.exec(body).toSpliced(2, 0, '') : null);
  const partner = match ? match[1] : names.find((name) => body.startsWith(name));
  if (partner && !isNarrativelyPresent(chatState, partner)) return null;
  if (!match) return perspective === 'gm' ? line : null;
  if (perspective === 'gm') {
    const gone = match[2].split('、').filter((name) => names.includes(name) && !isNarrativelyPresent(chatState, name));
    if (!match[2]) return line;
    // 来源不在场：不点名，也不借这一行带她出场
    return gone.length ? `伴孕：${describeAwayCompanion(partner, dropTrailingNote(match[3]))}` : line;
  }
  const feelings = keepSafe(dropNotes(swap(match[3], COMPANION_WORDS)), names, '、');
  return feelings ? `${PERCEIVED_CUE_PREFIX}${partner}${feelings}（${partner}自己的体感，一笔即可）` : null;
}
/** 来源不在场时的写法：只剩本人的体感，不提有谁怀孕、也不提不在场的人 */
export const describeAwayCompanion = (partner, texts) => `${partner}身上有些不舒服：${String(texts).replace(/跟着/g, '')}（${partner}自己的体感，一笔即可）`;
const dropTrailingNote = (value) => String(value).replace(/（[^（）]*(?:（[^（）]*）[^（）]*)*）\s*$/, '');

function perceiveCue(line, chatState, names) {
  if (line.startsWith('限制：')) return null;
  if (line.startsWith(EVENT_PREFIX)) {
    const [owner, body] = splitOwner(line.slice(EVENT_PREFIX.length).trim(), names);
    const event = perceiveEvent(body, names);
    return event ? `${EVENT_PREFIX}${owner}${event}` : null;
  }
  const label = /^(步调|身体变化|经前|胎动|宫缩|需求|体感)：/.exec(line)?.[1] || '';
  const [owner, body] = splitOwner(label ? line.slice(label.length + 1) : line, names);
  if (label && !owner) return null;
  const feel = (value, note = '一笔即可，原因照她自己的理解写') => (value ? `${PERCEIVED_CUE_PREFIX}${owner}${value}（${note}）` : null);
  if (label === '步调') return /需求 /.test(body) ? feel('的身体需求来得和平常不太一样') : null;
  if (label === '胎动') return feel('的肚子里传来几阵轻微的动静');
  if (label === '宫缩') return feel(keepSafe(dropNotes(swap(body, CONTRACTION_WORDS)), names));
  if (label === '身体变化') return feel(keepSafe(dropNotes(swap(body, BODY_WORDS)), names));
  if (label === '经前') return feel(keepSafe(dropNotes(body), names));
  if (safe(line, names)) return line;
  const plain = dropNotes(line);
  return plain && safe(plain, names) ? plain : null;
}

/** 不在场的人名（卵方与精方） */
export const listAbsentNames = (chatState) => namesOf(chatState).filter((name) => !isNarrativelyPresent(chatState, name));

/** 送给主线的导演提示；纯函数，不动存档 */
export function projectNarrativeCues(chatState, perspective = 'gm') {
  const mode = normalizeNarrativePerspective(perspective);
  const names = namesOf(chatState);
  const cues = (Array.isArray(chatState?.narrativeCues) ? chatState.narrativeCues : []).map((line) => String(line || '').trim()).filter(Boolean);
  const out = [];
  for (const line of cues) {
    if (line.startsWith('伴孕：')) { out.push(projectCompanionCue(line, chatState, names, mode)); continue; }
    // 提示算好之后才离场的人：两种视角都不再给
    const [owner] = splitOwner(line.replace(/^[^：（）]{2,4}：/, ''), names);
    if (owner && !isNarrativelyPresent(chatState, owner)) continue;
    out.push(mode === 'gm' ? line : perceiveCue(line, chatState, names));
  }
  const kept = [...new Set(out.filter(Boolean))];
  if (mode === 'character' && Object.values(chatState?.characters || {}).some((item) => item?.initialized && item.profile?.base?.isHere !== false)) kept.push(PERCEIVED_RESTRICTION);
  return kept;
}

// ---- 角色状态 ----
const BASE_FIELDS = Object.freeze(['isHere', 'age', 'race', 'derivedType', 'vitality', 'libido', 'psyStress', 'vitalityLevelText', 'psyStressLevelText', 'selfCareLevel',
  'sword', 'outletLayout', 'outletLook', 'canalTexture', 'penetrationState', 'penetrationSource', 'penetrationCondom', 'penetrationChannel', 'penetrationLocked', 'analPenetration', 'analSemen']);
const PROFILE_FIELDS = Object.freeze(['cognitionRecords', 'cognitionEarlier', 'diary', 'metabolism', 'environment', 'wardrobe', 'outfit', 'skills', 'talents', 'bodyFamiliarity']);
const EXPERIENCE_FIELDS = Object.freeze(['virginity', 'analVirginity', 'swordVirginity', 'latestSexPartner', 'emotionalMates', 'marriageMates', 'naturalBirthExperience', 'surgicalBirthExperience']);
const CHILD_FIELDS = Object.freeze(['name', 'gender', 'age', 'race', 'derivedType', 'selectedFather', 'paternityClaims', 'registeredAs']);
const pick = (source, fields) => Object.fromEntries(fields.filter((key) => source?.[key] !== undefined && source[key] !== null).map((key) => [key, source[key]]));

/** 她此刻感觉得到、旁人看得到的身体情形，只写现象不写原因 */
function listPerceptible(view, source, symptomTexts, names) {
  const items = [];
  const out = {};
  const base = source?.base || {};
  const stage = String(base.stage || '');
  if (stage === '月经期') items.push('下身在出血，像来了月事');
  if (['产兆前驱', '第一产程', '第二产程', '第三产程'].includes(stage)) items.push('腹部一阵阵发紧、往下坠');
  if (stage === '产后恢复') items.push('身体虚，下身还有少量出血');
  const belly = String(view?.pregnant?.bellySize || '');
  // 袋里有东西是她自己感觉得到的；那句话不写幼体是谁生的
  if (String(view?.base?.pouch || '').includes('袋里有')) items.push(String(view.base.pouch).split('；').slice(1).join('；'));
  if (belly && belly !== '平坦') out.bellySize = belly === '足月大小' ? '又圆又大' : belly;
  if (view?.pregnant?.fetalMovementFelt === true) items.push('肚子里有时传来动静');
  const figure = dropNotes(view?.base?.figure);
  if (figure) items.push(`身形${figure}`);
  for (const value of [...symptomTexts, ...(Array.isArray(view?.base?.pms) ? view.base.pms : []), view?.base?.prolapse, view?.base?.analProlapse]) {
    if (value && safe(value, names)) items.push(String(value));
  }
  if (view?.pregnant?.burden && safe(view.pregnant.burden, names)) out.burden = view.pregnant.burden;
  if (items.length) out.symptoms = [...new Set(items)];
  return Object.keys(out).length ? out : null;
}

/** 一位角色的角色视角：view 是已经文字化的主线状态，source 是原始档案；白名单，新栏位预设不送 */
export function projectCharacterView(view, source, { symptomTexts = [], names = [] } = {}) {
  const from = view?.profile || {};
  const profile = { base: pick(from.base, BASE_FIELDS) };
  if (from.base?.isHere === false) return { name: view.name, initialized: view.initialized, offscreen: true, profile };
  Object.assign(profile, pick(from, PROFILE_FIELDS));
  if (profile.outfit) { const { pregFit: _pregFit, ...outfit } = profile.outfit; profile.outfit = outfit; }
  const experience = pick(from.experience, EXPERIENCE_FIELDS);
  if (Object.keys(experience).length) profile.experience = experience;
  // secret：蛋被暗中移走，她还不知道有这个孩子
  const children = (Array.isArray(from.children) ? from.children : []).filter((child) => !child?.secret);
  if (children.length) profile.children = children.map((child) => pick(child, CHILD_FIELDS));
  // 本胎心情只在她自己认为怀孕时送，否则有这一组本身就说破了；常态心情照送
  if (from.psychology) {
    const { pregnancy, ...constant } = from.psychology;
    profile.psychology = { ...constant, ...(pregnancy && suspectsPregnancy(source) ? { pregnancy } : {}) };
  }
  const normal = Object.entries(from.descriptions?.normalDescription || {}).filter(([, value]) => !PREGNANCY_WORDS.test(String(value)));
  if (normal.length) profile.descriptions = { normalDescription: Object.fromEntries(normal) };
  const belief = describeBelief(source, { keepStale: false });
  if (belief) profile.belief = belief;
  const perceptible = listPerceptible(from, source, symptomTexts, names);
  if (perceptible) profile.perceivedBody = perceptible;
  // lastExam 整笔不送：检查可能背着她做、结果只告诉了别人；她听见并相信的已经在 belief 与认知纪录里
  return { name: view.name, initialized: view.initialized, profile };
}

/** 主线 payload 的角色视角：换掉角色状态，拿掉系统结算、真实孕况与不在场的生父 */
export function projectCharacterPayload(payload, chatState, { listSymptomTexts = () => [] } = {}) {
  const names = namesOf(chatState);
  const next = { ...payload };
  // 对别人怀孕的看法也是各人的主观认知，照送；行数与栏位由 listPregnancyViewRows 先筛过
  for (const key of ['visible_pregnancy_physiology', 'recent_operation_results', 'narrative_cues', 'mainflow_context_snapshot', 'pregnancy_companions']) delete next[key];
  const cues = projectNarrativeCues(chatState, 'character');
  if (cues.length) next.narrative_cues = cues;
  next.existing_state = Object.fromEntries(Object.entries(payload.existing_state || {}).map(([name, view]) => {
    const source = own(chatState?.characters, name)?.profile;
    return [name, projectCharacterView(view, source, { symptomTexts: listSymptomTexts(source), names })];
  }));
  next.registered_sires = (payload.registered_sires || []).filter((sire) => sire?.isHere).map(({ activeDrugs: _drugs, ...sire }) => sire);
  return next;
}
