// 症状风味命名（1.6.7）：系统决定症状做什么，这里另发一次请求，照她这一族的特点写一句「长什么样」。
// 追踪结束时叙事导演把还没命名的新症状那一行先压着（base.bodyCueHeld / base.pms.held），
// 这里命名完再补进这一楼的提示，主模型第一次写到就是种族版。
// 人类也命名（别的世界人类也可能沾魔力，照世界基准与她的设定写）；孕期症状另照这一胎的种族写。
// 写实世界不发请求、照原文补；命名失败、没回也照原文补，不会卡住；聊天或楼层换了就不补（下一轮导演照原文给）。
import { callOpenAICompatible } from './api.js';
import { buildSymptomFlavorSystemPrompt } from './prompts/rules.js';
import { getDerivedTypeIntroductionLine, getRaceComponents, getRaceIntroductionLine } from './race_config.js';
import { descriptionListToObject } from './descriptions.js';
import { flushHeldSymptomCues, getFetalRaceSet, getHeldCouvadeToName, setCouvadeName, getSymptomStageBand, listHeldSymptomCueNames, listSymptomsToName, needsSomaticBandPool, setSomaticBandPool, setSymptomFlavor, SOMATIC_BAND_POOL_SIZE, SOMATIC_ICON_KEYS, SOMATIC_TITLE_MAX, SYMPTOM_FLAVOR_MAX, SYMPTOM_STAGE_BAND_HINTS } from './tools.js';
import { isRealisticWorld } from './world_mode.js';
import { getSireRecord } from './sires.js';

/** 这名角色要送去命名的内容；没有待命名的回传 null */
const describeRaces = (races) => races
  .flatMap((race) => getRaceComponents(race))
  .filter((component, index, list) => list.indexOf(component) === index)
  .map((component) => {
    const line = getRaceIntroductionLine(component);
    return line ? `${component}：${line}` : '';
  })
  .filter(Boolean);

const WORLD_BASELINE_MAX = 1500;

/** 这一胎的胚型（1.8.0）：短叙述不一定写到怀的是胎还是蛋，照实际的胎各给一句体感上的差别 */
const EMBRYO_TYPE_BODY_HINTS = Object.freeze({
  胎生: '胎生：活胎靠胎盘供养，腹中时有起伏、顶撞',
  卵生: '卵生：腹中是蛋，壳逐渐成形，感受偏硬、偏沉',
  卵胎生: '卵胎生：先在体内的卵膜里长，之后在宫内孵出，再以幼体娩出',
  胎转卵生: '胎转卵生：前段像活胎，后段离壁裹壳、转成蛋',
  不定型: '不定型：没有固定胎形，像团块或核在体内聚散、融合、牵引',
});
function describeEmbryoTypes(profile) {
  const fetuses = Array.isArray(profile?.pregnant?.fetuses) ? profile.pregnant.fetuses : [];
  return [...new Set(fetuses.map((fetus) => EMBRYO_TYPE_BODY_HINTS[fetus?.embryoType]).filter(Boolean))];
}

export function buildSymptomFlavorPayload(name, profile, { worldBaseline = '' } = {}) {
  const symptoms = listSymptomsToName(profile);
  const inventSomatic = needsSomaticBandPool(profile);
  if (!symptoms.length && !inventSomatic) return null;
  const base = profile?.base || {};
  const race = String(base.race || '').trim();
  const raceIntro = describeRaces([race]);
  // 孕期／产后症状才看阶段与胎儿（经前只看她自己）
  const hasPregnancySymptom = inventSomatic || symptoms.some(({ id }) => !id.startsWith('pms:'));
  const stage = hasPregnancySymptom ? String(base.stage || '').trim() : '';
  const band = hasPregnancySymptom ? getSymptomStageBand(stage) : '';
  const stageHint = band ? (SYMPTOM_STAGE_BAND_HINTS[band] || '') : '';
  const fetalRaces = hasPregnancySymptom ? getFetalRaceSet(profile) : [];
  const fetalIntro = describeRaces(fetalRaces.filter((item) => item !== race));
  const embryoTypes = hasPregnancySymptom ? describeEmbryoTypes(profile) : [];
  const derivedType = String(base.derivedType || '').trim();
  const derivedIntro = derivedType ? getDerivedTypeIntroductionLine(derivedType) : '';
  const appearance = descriptionListToObject(profile?.descriptions?.normalDescription);
  const named = Object.entries(profile?.symptomFlavors || {}).filter(([, text]) => String(text || '').trim());
  const carryover = hasPregnancySymptom && profile?.symptomFlavorCarryover && typeof profile.symptomFlavorCarryover === 'object'
    ? Object.entries(profile.symptomFlavorCarryover).filter(([, text]) => String(text || '').trim())
    : [];
  return {
    target_character: name,
    race,
    ...(raceIntro.length ? { race_intro: raceIntro } : {}),
    ...(stage ? { stage } : {}),
    ...(stageHint ? { stage_hint: stageHint } : {}),
    ...(fetalRaces.length ? { fetus_races: fetalRaces, ...(fetalIntro.length ? { fetus_race_intro: fetalIntro } : {}) } : {}),
    ...(embryoTypes.length ? { embryo_types: embryoTypes } : {}),
    ...(String(worldBaseline || '').trim() ? { world_baseline: String(worldBaseline).trim().slice(0, WORLD_BASELINE_MAX) } : {}),
    ...(derivedType ? { derived_type: derivedType, ...(derivedIntro ? { derived_intro: derivedIntro } : {}) } : {}),
    ...(Object.keys(appearance).length ? { appearance } : {}),
    ...(named.length ? { already_named: Object.fromEntries(named) } : {}),
    ...(carryover.length ? { previous_band_flavors: Object.fromEntries(carryover) } : {}),
    ...(symptoms.length ? { symptoms: symptoms.map(({ id, plain }) => ({ symptom: id, plain })) } : {}),
    ...(inventSomatic ? {
      somatic_band_need: {
        count: SOMATIC_BAND_POOL_SIZE,
        title_max_chars: SOMATIC_TITLE_MAX,
        desc_max_chars: SYMPTOM_FLAVOR_MAX,
        icon_choices: [...SOMATIC_ICON_KEYS],
      },
    } : {}),
  };
}

/** 套用命名结果：只收这次送出去的编号；有 somatic_band_need 时另收 somatic_pool（最多 3 格）；回传收下的编号 */
export function applySymptomFlavorResult(profile, payload, result) {
  const sent = new Set((payload?.symptoms || []).map((item) => item.symptom));
  const names = result?.names && typeof result.names === 'object' && !Array.isArray(result.names) ? result.names : {};
  const applied = [];
  for (const [id, text] of Object.entries(names)) {
    if (sent.has(id) && setSymptomFlavor(profile, id, text)) applied.push(id);
  }
  if (payload?.somatic_band_need && Array.isArray(result?.somatic_pool)) {
    const saved = setSomaticBandPool(profile, result.somatic_pool);
    saved.forEach((_, idx) => applied.push(`somatic:slot:${idx}`));
  }
  if (applied.some((id) => !id.startsWith('pms:')) && profile?.symptomFlavorCarryover) {
    delete profile.symptomFlavorCarryover;
  }
  return applied;
}

/** 伴孕反应的命名：伴侣不限精方卵方，只看其本人；不送怀孕的是谁、胎儿与父亲 */
export function buildCouvadeFlavorPayload(chatState, { worldBaseline = '' } = {}) {
  const held = getHeldCouvadeToName(chatState);
  const items = (held?.items || []).filter((item) => !item.flavor);
  if (!items.length) return null;
  const profile = chatState.characters?.[held.partner]?.profile;
  const record = profile ? null : getSireRecord(chatState, held.partner);
  const base = profile?.base || record || {};
  const race = String(base.race || '').trim();
  const raceIntro = describeRaces([race]);
  const derivedType = String(base.derivedType || '').trim();
  const derivedIntro = derivedType ? getDerivedTypeIntroductionLine(derivedType) : '';
  const appearance = descriptionListToObject((profile || record)?.descriptions?.normalDescription);
  const baseline = String(worldBaseline || '').trim().slice(0, WORLD_BASELINE_MAX);
  return {
    target_character: held.partner,
    race,
    ...(raceIntro.length ? { race_intro: raceIntro } : {}),
    ...(baseline ? { world_baseline: baseline } : {}),
    ...(derivedType ? { derived_type: derivedType, ...(derivedIntro ? { derived_intro: derivedIntro } : {}) } : {}),
    ...(Object.keys(appearance).length ? { appearance } : {}),
    symptoms: items.map((item) => ({ symptom: item.id, plain: item.plain })),
  };
}

/** isCurrent()：请求回来时聊天与楼层还是同一个，否则结果作废、也不补提示 */
export async function nameHeldSymptoms(settings, chatState, isCurrent = () => true) {
  const names = listHeldSymptomCueNames(chatState);
  const couvadeHeld = Boolean(getHeldCouvadeToName(chatState));
  if (!names.length && !couvadeHeld) return [];
  // 写实世界只有人类、没有超自然，症状照原文就好
  const systemPrompt = buildSymptomFlavorSystemPrompt({ maxChars: SYMPTOM_FLAVOR_MAX });
  for (const name of isRealisticWorld(settings) ? [] : names) {
    const payload = buildSymptomFlavorPayload(name, chatState.characters?.[name]?.profile, { worldBaseline: settings?.worldBaselinePrompt });
    if (!payload) continue;
    try {
      const result = await callOpenAICompatible(settings, payload, systemPrompt, { flow: 'symptoms' });
      if (!isCurrent()) return [];
      const profile = chatState.characters?.[name]?.profile;
      if (profile) applySymptomFlavorResult(profile, payload, result);
    } catch (error) {
      if (!isCurrent()) return [];
      console.warn(`[BS BioTracker] ${name} 的症状命名失败，这一楼照原文提示`, error);
    }
  }
  const couvadePayload = couvadeHeld && !isRealisticWorld(settings) ? buildCouvadeFlavorPayload(chatState, { worldBaseline: settings?.worldBaselinePrompt }) : null;
  if (couvadePayload) {
    try {
      const result = await callOpenAICompatible(settings, couvadePayload, systemPrompt, { flow: 'symptoms' });
      if (!isCurrent()) return [];
      // 等回应时开关可能被关掉：那一行已经拿掉，命名也不收
      if (getHeldCouvadeToName(chatState)) {
        for (const { symptom } of couvadePayload.symptoms) setCouvadeName(chatState, couvadePayload.target_character, symptom.slice('couvade:'.length), result?.names?.[symptom]);
      }
    } catch (error) {
      if (!isCurrent()) return [];
      console.warn(`[BS BioTracker] ${couvadePayload.target_character} 的伴孕反应命名失败，这一楼照原文提示`, error);
    }
  }
  if (!isCurrent()) return [];
  return flushHeldSymptomCues(chatState);
}
