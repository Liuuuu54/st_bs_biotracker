// 症状风味命名（1.6.7）：系统决定症状做什么，这里另发一次请求，照她这一族的特点写一句「长什么样」。
// 追踪结束时叙事导演把还没命名的新症状那一行先压着（base.bodyCueHeld / base.pms.held），
// 这里命名完再补进这一楼的提示，主模型第一次写到就是种族版。
// 命名失败、没回、写实世界：照原文补，不会卡住；聊天或楼层换了就不补（下一轮导演照原文给）。
import { callOpenAICompatible } from './api.js';
import { buildSymptomFlavorSystemPrompt } from './prompts/rules.js';
import { getDerivedTypeIntroductionLine, getRaceComponents, getRaceIntroductionLine } from './race_config.js';
import { descriptionListToObject } from './descriptions.js';
import { flushHeldSymptomCues, listHeldSymptomCueNames, listSymptomsToName, setSymptomFlavor, SYMPTOM_FLAVOR_MAX } from './tools.js';
import { isRealisticWorld } from './world_mode.js';

/** 这名角色要送去命名的内容；没有待命名的回传 null */
export function buildSymptomFlavorPayload(name, profile) {
  const symptoms = listSymptomsToName(profile);
  if (!symptoms.length) return null;
  const base = profile?.base || {};
  const race = String(base.race || '').trim();
  const raceIntro = getRaceComponents(race)
    .map((component) => {
      const line = getRaceIntroductionLine(component);
      return line ? `${component}：${line}` : '';
    })
    .filter(Boolean);
  const derivedType = String(base.derivedType || '').trim();
  const derivedIntro = derivedType ? getDerivedTypeIntroductionLine(derivedType) : '';
  const appearance = descriptionListToObject(profile?.descriptions?.normalDescription);
  const named = Object.entries(profile?.symptomFlavors || {}).filter(([, text]) => String(text || '').trim());
  return {
    target_character: name,
    race,
    ...(raceIntro.length ? { race_intro: raceIntro } : {}),
    ...(derivedType ? { derived_type: derivedType, ...(derivedIntro ? { derived_intro: derivedIntro } : {}) } : {}),
    ...(Object.keys(appearance).length ? { appearance } : {}),
    ...(named.length ? { already_named: Object.fromEntries(named) } : {}),
    symptoms: symptoms.map(({ id, plain }) => ({ symptom: id, plain })),
  };
}

/** 套用命名结果：只收这次送出去的编号；回传收下的编号 */
export function applySymptomFlavorResult(profile, payload, result) {
  const sent = new Set((payload?.symptoms || []).map((item) => item.symptom));
  const names = result?.names && typeof result.names === 'object' && !Array.isArray(result.names) ? result.names : {};
  const applied = [];
  for (const [id, text] of Object.entries(names)) {
    if (sent.has(id) && setSymptomFlavor(profile, id, text)) applied.push(id);
  }
  return applied;
}

/** isCurrent()：请求回来时聊天与楼层还是同一个，否则结果作废、也不补提示 */
export async function nameHeldSymptoms(settings, chatState, isCurrent = () => true) {
  const names = listHeldSymptomCueNames(chatState);
  if (!names.length) return [];
  if (!isRealisticWorld(settings)) {
    const systemPrompt = buildSymptomFlavorSystemPrompt({ maxChars: SYMPTOM_FLAVOR_MAX });
    for (const name of names) {
      const payload = buildSymptomFlavorPayload(name, chatState.characters?.[name]?.profile);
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
  }
  if (!isCurrent()) return [];
  return flushHeldSymptomCues(chatState);
}
