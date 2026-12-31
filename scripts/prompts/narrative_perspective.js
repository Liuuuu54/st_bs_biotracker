// 1.7.6 叙事视角（gm / character）与角色视角防旁路泄露投影。
// 纯函数模块：不改写原始状态，仅用于主线提示词、导演提示词与设置归一化。
import { LABOR_STAGES, MENSTRUAL_STAGES, PREGNANCY_STAGES } from '../stage_config.js';

export const NARRATIVE_PERSPECTIVES = Object.freeze(['gm', 'character']);

export function normalizeNarrativePerspective(value) {
  return String(value ?? '').trim() === 'character' ? 'character' : 'gm';
}

const PREGNANCY_RELATED_TRUTH_STAGES = new Set([
  ...PREGNANCY_STAGES,
  '假孕期',
  '延产期',
  '回归期',
]);

const LABOR_TRUTH_STAGES = new Set([
  '产兆前驱',
  ...LABOR_STAGES,
]);

const SENSORY_ONLY_SYMPTOM_BLOCK = /孕期光环|真实怀孕|真孕|假孕|胚胎|胎儿数|生父|遗传父|胎盘|共生核|宫内孵化/;

// 角色视角下导演提示（depth-1）的兜底过滤：即使 tracker 未完全过滤，也不让真相词或隐藏胎序穿透。
const CHARACTER_CUE_HARD_BLOCK = /(?:第[2-9\d]+胎|老[二三四五六七八九十]|胎囊|异期复孕|假孕|真孕|并非怀孕|其实没怀|未察觉怀孕|生父|遗传父|亲生父|宫内孵化|转壳|胎盘植入|共生核嵌合|血脉排斥|秘密状态|步调状态)/;

// 伴孕提示在角色视角下剝离可能指向离场或未公开孕者的来源名字，只保留伴侣本人体感。
function sanitizeCouvadeCueForCharacter(cue, offscreenNames = new Set()) {
  const body = cue.slice('伴孕：'.length).trim();
  if (!body) return '';
  for (const name of offscreenNames) {
    if (name && body.includes(name)) {
      const cleaned = body
        .replace(new RegExp(`(?:因|随|受|跟着|感应到)${escapeRegex(name)}[^，。；、]*[，。；、]?`, 'g'), '')
        .replace(new RegExp(escapeRegex(name), 'g'), '伴侣')
        .replace(/^[，。；、\s]+/, '')
        .trim();
      return cleaned ? `伴孕：${cleaned}` : '';
    }
  }
  return cue;
}

function escapeRegex(text) {
  return String(text || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function filterDirectorCuesForPerspective(cuesInput, perspective = 'gm', { offscreenNames = [] } = {}) {
  const cues = (Array.isArray(cuesInput) ? cuesInput : []).map((cue) => String(cue || '').trim()).filter(Boolean);
  if (normalizeNarrativePerspective(perspective) !== 'character') return cues;
  const offscreenSet = new Set((Array.isArray(offscreenNames) ? offscreenNames : []).map((name) => String(name || '').trim()).filter(Boolean));
  const out = [];
  for (const cue of cues) {
    if (CHARACTER_CUE_HARD_BLOCK.test(cue)) continue;
    if (cue.startsWith('伴孕：')) {
      const safe = sanitizeCouvadeCueForCharacter(cue, offscreenSet);
      if (safe) out.push(safe);
      continue;
    }
    out.push(cue);
  }
  return out;
}

export function buildNarrativePerspectiveBlock(perspective = 'gm', { hasExam = false } = {}) {
  if (normalizeNarrativePerspective(perspective) === 'character') {
    return [
      '[叙事视角：角色视角（主观防剧透）]',
      '- 本轮主线仅提供各角色的主观认知（profile.belief、cognitionRecords、cognitionEarlier）、可感知的身体体感与已公开说法；未送出系统客观真相。',
      '- 严禁替角色编造或暗示其未察觉的怀孕、假孕定性、隐藏胎数、真实遗传父方、真实胚型、未公开的步调加护／诅咒名目或未揭晓的系统结算结果。',
      '- 每名角色的 belief、cognitionRecords、cognitionEarlier 与 diary 皆为该角色私有心境与主观理解，其他角色不得读心或凭空知情；只有公开说法（如 paternityClaims 中的对外宣称或对话明说）才算他人可知。',
      '- 角色若误诊、错算孕周、错认胎数或错认父亲，或处于未被揭破的假孕，请严格按她本人的世界观与角色风味去写她的感受与判断，不要跳出视角纠错。',
      '- 角色视角不直接送出 profile.lastExam（检查经过可能包含角色昏睡或未在场时仅告知他人的秘诊）；角色从检查中实际听见或相信的内容一律由她本人的 belief、cognitionRecords 与 cognitionEarlier 表达。',
      '- 伴孕反应仅按伴侣本人可感知的身体不适书写，不点名离场或未公开来源，不据此推断真假孕或生父。',
    ].join('\n');
  }
  return [
    '[叙事视角：全知 GM（严格分层防越权知情）]',
    '- 你拥有全知 GM 视野，但必须严格区隔四个信息层级，绝不可混淆：',
    '  1. 【GM 客观真相】base.stage、pregnant.fetuses、fathers、lastExam.truth、真实假孕／真孕与隐藏结算结果——仅供保持世界观与身体表现一致，绝不自动等于任何角色知情；GM 旁白与离场角色的秘密绝不可当作在场角色的知情证据。',
    '  2. 【角色私有认知】profile.belief（含 belief.stale 陈旧标记）、cognitionRecords、cognitionEarlier、diary——仅代表该名角色本人心里相信什么，允许错误、漏胎、误诊、否认或陈旧，只能驱动她本人的心理与行动，他人无法读心，也不可跨角色迁移。',
    '  3. 【公开说法】paternityClaims 中写明的对外宣称及对话里明确说过的话——可能与她心里认定（selectedFather）以及遗传真相（fathers）都不同。',
    '  4. 【他人知情与有向伴侣范围】只有明确在场目击、被告知或参与检查的人才知道对应内容；有向伴侣知情严格限定具体主体（例：配偶丙得知甲的报告，不代表甲本人或离场的乙知情，也不代表丙自己怀孕），伴侣知情只表示知道怀孕这件事，不得推论其知道胎数、真实胎父或真假孕真相；知情为「未知／未记录」不等于一定不知。',
    ...(hasExam ? ['- 【最新检查对照】lastExam.checkup 是当场检查经过与口头诊断（可能误诊，按角色风味解读），lastExam.truth 仅为 GM 对照，绝不代表施检者、角色本人或任何旁人知道真相。'] : []),
    '- 假孕期绝不可硬写成真孕，也不得在角色未察觉或未被拆穿前主动替她点破「其实只是假孕」。',
  ].join('\n');
}

export function sanitizeBeliefForMainline(belief) {
  if (!belief || typeof belief !== 'object') return null;
  const copy = { ...belief };
  if (Array.isArray(belief.fetuses)) {
    copy.fetuses = belief.fetuses
      .filter((item) => item && typeof item === 'object')
      .map(({ embryoId: _internalEmbryoId, ...rest }) => ({ ...rest }));
  }
  return copy;
}

export function sanitizeLastExamForMainline(lastExam, perspective = 'gm') {
  if (!lastExam || typeof lastExam !== 'object') return null;
  if (normalizeNarrativePerspective(perspective) === 'character') return null;
  const time = String(lastExam.time || '').trim();
  const checkup = String(lastExam.checkup || '').trim();
  const truth = String(lastExam.truth || '').trim();
  if (!time && !checkup && !truth) return null;
  return {
    ...(time ? { time } : {}),
    ...(checkup ? { checkup } : {}),
    ...(truth ? { truth } : {}),
  };
}

function isBelievedPregnant(profile) {
  const belief = String(profile?.belief?.pregnancyBelief || '').trim();
  return belief === 'convinced' || belief === 'suspected';
}

function hasRecognizedLabor(profile) {
  return Boolean(String(profile?.belief?.laborBelief || '').trim());
}

function sanitizePerceivedSymptoms(symptoms) {
  if (!Array.isArray(symptoms)) return undefined;
  const safe = symptoms
    .map((item) => String(item || '').trim())
    .filter((item) => item && !SENSORY_ONLY_SYMPTOM_BLOCK.test(item));
  return safe.length > 0 ? safe : undefined;
}

function sanitizeCharacterMovementCue(cue, belief) {
  const text = String(cue || '').trim();
  if (!text) return undefined;
  const believedCount = Number(belief?.fetusCount);
  // 若文本点名具体多胎序或超出主观胎数，则改回中性体感，避免泄露真实胎数
  if (/第[2-9\d]+胎|老[二三四五六七八九十]|两胎|双胎|三胎|多胎/.test(text)) {
    if (!Number.isFinite(believedCount) || believedCount <= 1) return undefined;
  }
  if (/第\d+胎/.test(text) && !Number.isFinite(believedCount)) return undefined;
  return text;
}

function sanitizeCharacterChild(child) {
  if (!child || typeof child !== 'object') return child;
  const {
    fathers: _fathers,
    tags: _tags,
    identicalGroup: _identicalGroup,
    provider: _provider,
    providerSources: _providerSources,
    chimera: _chimera,
    ovumFusion: _ovumFusion,
    bloodline: _bloodline,
    bloodlineSource: _bloodlineSource,
    ...rest
  } = child;
  return rest;
}

function sanitizeCharacterBase(base, profile) {
  if (!base || typeof base !== 'object') return base;
  const {
    stage,
    days: _days,
    eggs: _eggs,
    sperms: _sperms,
    spermStore: _spermStore,
    fertilizationDays: _fertDays,
    fertility: _fertility,
    eggQuality: _eggQuality,
    cycleEggQuality: _cycleEggQuality,
    uterineAtony: _uterineAtony,
    transforming: _transforming,
    bodyGrowth: _bodyGrowth,
    amountHint: _amountHint,
    bloodlineSource: _bloodlineSource,
    ...safeBase
  } = base;

  const rawStage = String(stage || '').trim();
  const believedPreg = isBelievedPregnant(profile);
  if (rawStage === '月经期' || rawStage === '产后恢复' || rawStage === '无经期') {
    safeBase.stage = rawStage;
  } else if (rawStage === '假孕期') {
    if (believedPreg) safeBase.stage = '主观孕期';
  } else if (PREGNANCY_RELATED_TRUTH_STAGES.has(rawStage)) {
    if (believedPreg) safeBase.stage = '主观孕期';
  } else if (LABOR_TRUTH_STAGES.has(rawStage)) {
    if (hasRecognizedLabor(profile)) safeBase.stage = '感知分娩中';
    else if (believedPreg) safeBase.stage = '主观孕期';
  } else if (!MENSTRUAL_STAGES.includes(rawStage) && rawStage && rawStage !== '未激活') {
    safeBase.stage = rawStage;
  }

  // cycleCondition 若只含客观卵质评估而非可感知月经准不准，保守移除
  if (typeof safeBase.cycleCondition === 'string' && /卵|受精|排卵品质/.test(safeBase.cycleCondition)) {
    delete safeBase.cycleCondition;
  }
  return safeBase;
}

/**
 * 角色视角下的单角色主线状态投影：
 * 彻底剥离真实胎数、真实遗传父方、真实胚型、隐藏标签、假孕真相、未察觉孕期、
 * 秘密步调状态名/原因、检查 GM 对照（truth）与避孕结算真相。
 */
export function projectCharacterPerspectiveProfile(rawProfile, { offscreen = false } = {}) {
  if (!rawProfile || typeof rawProfile !== 'object') return rawProfile;
  const profile = { ...rawProfile };
  const isOffscreen = offscreen === true || rawProfile?.base?.isHere === false;

  // 移除所有 GM 专用或易泄露真相的顶层栏位
  delete profile.lastCondomResult;
  delete profile.lastEmergencyResult;
  delete profile.afterbirthRound;
  delete profile.fluidRound;
  delete profile.staleDescriptionFields;
  delete profile.notify;
  delete profile.cognitionSummary;
  delete profile.fetalEventSummary;
  // 步调状态可能含秘密加护／诅咒名称与原因，角色视角不透出
  delete profile.physiology;
  delete profile.physiologyReference;
  // 待孵蛋的去处与状况可能有她还不知道的
  if (typeof profile.hatchingEggs === 'string' && profile.hatchingEggs.includes('暗中移动')) delete profile.hatchingEggs;

  profile.base = sanitizeCharacterBase(profile.base, rawProfile);

  // 离场角色的私有认知、摘要、日记、检查与体感不可透给在场视角（防未授权认知摘要泄露）
  if (isOffscreen) {
    delete profile.belief;
    delete profile.cognitionRecords;
    delete profile.cognitionEarlier;
    delete profile.diary;
    delete profile.lastExam;
    delete profile.pregnant;
    delete profile.perceivedBody;
    delete profile.psychology;
    delete profile.metabolism;
    delete profile.pain;
    if (Array.isArray(profile.children)) {
      profile.children = profile.children.filter((child) => !child?.secret).map(sanitizeCharacterChild);
    }
    return profile;
  }

  // 主观认知与检查经过
  if (profile.belief) {
    const cleanBelief = sanitizeBeliefForMainline(profile.belief);
    if (cleanBelief) profile.belief = cleanBelief;
    else delete profile.belief;
  }
  // 角色视角不直接送出 lastExam（防昏睡／未告知本人的秘诊污染主观认知），一律由本人 belief 与 cognitionRecords 表达所知
  delete profile.lastExam;

  // pregnant 只保留纯粹可感知体感，绝不透出真实 fetuses / fetusesCount / fathers / embryoType / pregnantDays / prenatalCare
  if (rawProfile.pregnant && typeof rawProfile.pregnant === 'object') {
    const src = rawProfile.pregnant;
    const perceived = {};
    if (Number(src.bellySize) > 0) perceived.bellySize = src.bellySize;
    if (src.burden) perceived.burden = src.burden;
    const safeSymptoms = sanitizePerceivedSymptoms(src.symptoms);
    if (safeSymptoms) perceived.symptoms = safeSymptoms;
    if (src.fetalMovementFelt === true) {
      if (isBelievedPregnant(rawProfile)) {
        perceived.fetalMovementFelt = true;
        const safeCue = sanitizeCharacterMovementCue(src.movementCue, rawProfile.belief);
        if (safeCue) perceived.movementCue = safeCue;
      } else {
        perceived.abdominalStirring = '腹部偶有难以言明的轻微蠕动或顶动感（角色尚未认定是胎动）';
      }
    }
    if (Object.keys(perceived).length > 0) profile.perceivedBody = perceived;
    delete profile.pregnant;
  }

  // 已出生子女剥离遗传真相 fathers 与隐藏标签，只留角色认知与公开宣称
  if (Array.isArray(profile.children)) {
    profile.children = profile.children.filter((child) => !child?.secret).map(sanitizeCharacterChild);
  }

  // 剥离可能导致真孕／假孕泄露的描述外键（保留 normalDescription 与已存在的 pregnantDescription，但仅在角色自认怀孕或有显怀时保留）
  if (profile.descriptions && typeof profile.descriptions === 'object' && profile.descriptions.pregnantDescription) {
    const hasBelly = Number(rawProfile.pregnant?.bellySize) > 0;
    if (!isBelievedPregnant(rawProfile) && !hasBelly) {
      const { pregnantDescription: _dropPregDesc, ...restDesc } = profile.descriptions;
      profile.descriptions = restDesc;
    }
  }

  return profile;
}
