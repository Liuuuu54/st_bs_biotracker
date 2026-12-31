import { dateAt, describeCalendarForPrompt, fromLocalYears, getActiveCalendar, registrationEarthAge } from './calendar.js';
import { normalizeIntimacySeeds, seedIntimacy } from './intimacy.js';
import { eggQualityFromVitalityLevel, normalizeEggQuality } from './egg_quality.js';

/** 对话历法（1.5.2）：注册与日记请求也要知道今天是哪天，没指定日期的日记照历法写今天 */
function calendarDiaryDate(chatState) {
  const calendar = getActiveCalendar();
  if (!calendar) return '';
  const date = dateAt(calendar, Number(chatState?.minutesPassed) || 0);
  return calendar.mode === 'custom' ? `${date.monthName}${date.day}日` : `${date.month}月${date.day}日`;
}
import { normalizeExperience, initializeCognitionRecords, normalizePaternityClaims, normalizeReproductiveSettings } from './reproductive.js';
import { getWorldbookEntryActivationMode, worldbookEntryKeywordsMatch } from './worldbook_match.js';
import { callOpenAICompatible, resolveMainflowCopyCharLimit } from './api.js';
import { buildStartingOutfitSubmitTool, buildWardrobePrepSubmitTool } from './native_tools.js';
import { getEffectiveSettings } from './card_settings.js';
import { buildDiaryRuleLines, buildRegistryBundlePrompt, buildRegistrySkillSystemPrompt, buildRegistrySystemPrompt, buildSireExtractionSystemPrompt, buildSpecialFetusNotes, buildStartingOutfitSystemPrompt, buildWardrobePrepSystemPrompt, DEFAULT_DIARY_WRITING_PROMPT, QUICKENING_RULE, SPECIAL_FETUS_HINTS, WARDROBE_FIT_CONSISTENCY_RULE } from './prompts/rules.js';
import { SWORD_OFFSET_MAX, SWORD_OFFSET_MIN, clampIndividualBodySize, getExpectedBodySize, normalizeSheathOffset, normalizeSwordOffset, sampleBodySize } from './body_size.js';
import { findSeasonReference } from './season_phase.js';
import { BODY_VALUE_FIELDS, BUST_GAIN_MAX, HIP_GAIN_MAX, PHYSIQUE_DEFAULTS, normalizePhysique, sampleBodyTraits } from './maternal_body.js';
import { MOOD_CONSTANT_AXES, MOOD_PREGNANCY_AXES, getConstantAxisKeys, getOwnPregnancyKey, projectOwnMood, readMoodValue, resolveDefaultMoodEnabled, writeOwnMoodValues } from './mood_axes.js';
import { getPerson, getPersonKind, getPersonProfile, getSharedProfile, updatePersonProfile, withSireAsCharacter } from './person.js';
import { normalizeDescriptionList } from './descriptions.js';
import { FIRST_PARTNER_UNKNOWN, SEMEN_VOLUMES, SPERM_QUALITY_MAX, SPERM_QUALITY_MIN, SWORD_SHAFTS, SWORD_TIPS, SWORD_TRAIT_FIELDS, createEmptySires, getSireRecord, normalizeSireExperience, normalizeSpermQuality, pruneFutaSireRecord, upsertSireRecord } from './sires.js';
import {
  computePostpartumRecoveryDays,
  getEmbryoTypeByRace,
  getFetalGrowthShapeByRace,
  getMergedRacePhysiologyProfile,
  getBloodlineInfo,
  deriveFetusAncestry,
  getRecoveryCoefficientByRace,
  getRaceComponents,
  getRaceDescriptorComponents,
  getRegistryOutletOptions,
  getRaceSwordSuggestion,
  ANAL_BIRTH_CANAL_LAYOUTS,
  getCharacterOutletLayout,
  BODY_SIZE_MAX,
  BODY_SIZE_MIN,
  parseRaceDescriptor,
  rollCompanionEggCount,
  SPERM_STORAGE_DAYS_MAX,
  SPERM_STORAGE_DAYS_DEFAULT,
  getRaceSpermStorageDays,
} from './race_config.js';
import { getFetalLoadFactor } from './fetal_growth.js';
import {
  DEFAULT_WARDROBE_PREP_PROMPT,
  buildRecentMessages,
  createDefaultFemaleState,
  getCharacterCard,
  getGestationEffectiveSpeed,
  getGestationSpeciesSpeed,
  getCharacterWorldBookName,
  isDiarySystemEnabled,
  isSkillSystemEnabled,
  isWardrobeSystemEnabled,
  projectWorldbook,
  getCharacterWorldBookNameViaSTscript,
  getActiveGlobalWorldBookNames,
  getCharacterAdditionalWorldBookNames,
  getChatFileKey,
    getChatSignatureKey,
  getChatState,
  getPsyStressInitByLevel,
  getSettings,
  getWorldbookEntryDisplayName,
  loadCharacterAdditionalWorldBooks,
  createChildId,
  loadGlobalWorldBook,
  normalizeCharacterPsychologyState,
  recordChatStateSnapshot,
  resolveRegisteredCharacterName,
  syncCharacterStageFromProfile,
  getVitalityInitByLevel,
  saveSettings,
  worldbookSelectionMatches,
  normalizeWorldbookMode,
} from './state.js';
import { sanitizeFetusTagList } from './fetus_tags.js';
import { getDisclosedFetusSex, isSexSetByHeat } from './egg_incubation.js';
import { MAX_IDENTICAL_SPLIT, normalizeIdenticalSplit, reconcileNourishment } from './nourishment.js';
import { canLoadHostWorldInfo, getHostWorldBook, loadHostWorldInfo } from './host.js';
import {
  SKILL_BODY_LABELS,
  canBodyHaveSkill,
  getTalentLabel,
  normalizeNextSkillId,
  normalizeSkillBody,
  normalizeSkillCatalog,
  normalizeSkillList,
  normalizeTalentList,
  registerSkillDefinition,
  resolveSkillDefinition,
} from './skill_config.js';
import { resolveWardrobeItemRef, sanitizeWearState } from './wardrobe_config.js';
import { applyToolCall, TOOL_DEFINITIONS, BACK_SIDES, describeBirthRecord, describeFetalMemories, calculateDerivedInheritanceProgress, canHostNestedPregnancy, deriveFetusGender, ensureNaturalNoticeSample, isFetusKnownToCharacter, withoutDiaryReminder, writeDiaryEntry } from './tools.js';
import { GESTATION_MODIFIER_MAX, normalizeTargetDays, SPEED_AXIS_MAX } from './speed_states.js';
import { EXTENSION_MONTH_DAYS, EXTENSION_ATONY_FREE_DAYS, FIRST_TRIMESTER_END_DAYS, GESTATION_SPEED_MAX, GESTATION_SPEED_MIN, MENSTRUAL_STAGES, POSTTERM_START_DAYS, PREGNANCY_STAGE_DAYS } from './stage_config.js';
export { QUICKENING_RULE, WARDROBE_FIT_CONSISTENCY_RULE, buildWardrobePrepSystemPrompt, buildStartingOutfitSystemPrompt, buildSireExtractionSystemPrompt, buildRegistrySystemPrompt, SPECIAL_FETUS_HINTS, buildSpecialFetusNotes, buildRegistrySkillSystemPrompt, buildRegistryBundlePrompt };

const DEBUG_LAST_REGISTRY_REQUEST_KEY = '__bs_biotracker_debug_last_registry_request__';
const DEBUG_LAST_REGISTRY_RESULT_KEY = '__bs_biotracker_debug_last_registry_result__';
const ST_USER_TARGET_ALIASES = new Set(['user', '{user}', '{{user}}', '<user>']);

/**
 * 角色名输入允许直接使用 ST 的 user 宏。这个名称会成为 state 的实际 key，
 * 所以必须在推演、注册和套用的每一条入口统一解析，不能只靠 API payload 展开。
 */
export function resolveRegistryTargetName(ctx, value) {
  const raw = String(value || '').trim();
  if (!raw) return '';
  let resolved = raw;
  for (const method of ['substituteParamsExtended', 'substituteParams']) {
    try {
      const next = ctx?.[method]?.(raw);
      if (typeof next === 'string' && next.trim()) {
        resolved = next.trim();
        break;
      }
    } catch {}
  }
  const userName = String(ctx?.name1 || '').trim();
  if (ST_USER_TARGET_ALIASES.has(resolved.toLowerCase()) || ST_USER_TARGET_ALIASES.has(raw.toLowerCase())) {
    return userName || resolved;
  }
  return resolved;
}

async function getCharacterWorldBook(ctx) {
  const card = getCharacterCard(ctx);
  if (card?.worldBook) return card.worldBook;
  const boundWorldBookName = getCharacterWorldBookName(ctx) || await getCharacterWorldBookNameViaSTscript();
  if (boundWorldBookName && canLoadHostWorldInfo(ctx)) {
    try {
      return await loadHostWorldInfo(ctx, boundWorldBookName);
    } catch (error) {
      console.warn('[BS BioTracker] loadWorldInfo failed', error);
    }
  }
  try {
    return await getHostWorldBook(boundWorldBookName || 'Current Chat', 'character');
  } catch (error) {
    console.warn('[BS BioTracker] getCharacterWorldBook failed', error);
  }
  return null;
}

function parseRegistryWorldbookExcludeNames(settings) {
  return new Set(
    String(settings?.trackerWorldbookExcludeNames || '')
      .split(/\r?\n+/)
      .map((item) => item.trim())
      .filter(Boolean),
  );
}

function parseRegistryWorldbookIncludeNames(settings) {
  return new Set(
    String(settings?.trackerWorldbookIncludeNames || '')
      .split(/\r?\n+/)
      .map((item) => item.trim())
      .filter(Boolean),
  );
}

function parseRegistryGlobalWorldbookExcludeNames(settings) {
  return new Set(
    String(settings?.trackerGlobalWorldbookExcludeNames || '')
      .split(/\r?\n+/)
      .map((item) => item.trim())
      .filter(Boolean),
  );
}

function parseRegistryGlobalWorldbookIncludeNames(settings) {
  return new Set(
    String(settings?.trackerGlobalWorldbookIncludeNames || '')
      .split(/\r?\n+/)
      .map((item) => item.trim())
      .filter(Boolean),
  );
}

function formatGlobalWorldbookSelectionName(bookName, entryName) {
  return `${String(bookName || '').trim()} :: ${String(entryName || '').trim()}`;
}

function filterRegistryWorldbookEntries(value, excludedNames, settings = null, recentMessages = [], options = {}) {
  if (!value || typeof value !== 'object') return null;
  const mode = normalizeWorldbookMode(settings?.trackerWorldbookMode);
  const globalBookName = String(options.globalBookName || '').trim();
  // characterScopeLists：附加知识书带书名前缀，但白名单仍走角色侧名单
  const includedNames = globalBookName && options.characterScopeLists !== true
    ? parseRegistryGlobalWorldbookIncludeNames(settings)
    : parseRegistryWorldbookIncludeNames(settings);
  const normalizeEntryName = (entry) => getWorldbookEntryDisplayName(entry);

  const keepEntry = (entry) => {
    const name = normalizeEntryName(entry);
    const selectionName = globalBookName ? formatGlobalWorldbookSelectionName(globalBookName, name) : name;
    if (mode === 'allowlist_all') return Boolean(name) && worldbookSelectionMatches(includedNames, selectionName, name);
    if (entry?.enabled === false || entry?.disable === true) return false;
    if (name && worldbookSelectionMatches(excludedNames, selectionName, name)) return false;
    const activationMode = getWorldbookEntryActivationMode(entry);
    if (activationMode === 'always' || activationMode === 'constant') return true;
    if (activationMode === 'keyword' || activationMode === 'selective') return worldbookEntryKeywordsMatch(entry, recentMessages);
    return false;
  };

  return projectWorldbook(value, keepEntry);
}

async function getFilteredGlobalWorldbooks(ctx, settings, recentMessages = []) {
  const boundName = String(getCharacterWorldBookName(ctx) || await getCharacterWorldBookNameViaSTscript() || '').trim();
  try {
    const names = (await getActiveGlobalWorldBookNames()).filter((name) => name !== boundName);
    const excludedNames = parseRegistryGlobalWorldbookExcludeNames(settings);
    const books = await Promise.all(names.map(async (name) => {
      try {
        const worldBook = await loadGlobalWorldBook(ctx, name);
        return filterRegistryWorldbookEntries(worldBook || null, excludedNames, settings, recentMessages, { globalBookName: name });
      } catch (error) {
        console.warn(`[BS BioTracker] load global worldbook "${name}" for registry failed`, error);
        return null;
      }
    }));
    return books.filter((book) => book && ((Array.isArray(book.entries) && book.entries.length > 0) || (book.entries && typeof book.entries === 'object' && Object.keys(book.entries).length > 0)));
  } catch (error) {
    console.warn('[BS BioTracker] load active global worldbooks for registry failed', error);
    return [];
  }
}

// 附加知识书走角色侧排除名单，条目以「书名 :: 条目名」参与匹配
async function getCharacterAdditionalWorldbooksForRegistry(ctx, settings, recentMessages = []) {
  const excludedNames = parseRegistryWorldbookExcludeNames(settings);
  return loadCharacterAdditionalWorldBooks(ctx, {
    recentMessages,
    filterBook: (worldBook, bookName, messages) => filterRegistryWorldbookEntries(
      worldBook,
      excludedNames,
      settings,
      messages,
      { globalBookName: bookName, characterScopeLists: true },
    ),
  });
}

function mergeRegistryWorldbookLists(...lists) {
  const seen = new Set();
  const merged = [];
  for (const list of lists) {
    for (const book of Array.isArray(list) ? list : []) {
      if (!book || typeof book !== 'object') continue;
      const key = String(book.name || '').trim();
      if (key && seen.has(key)) continue;
      if (key) seen.add(key);
      merged.push(book);
    }
  }
  return merged;
}

function recordRegistryRequestDebug(systemPrompt, payload) {
  globalThis[DEBUG_LAST_REGISTRY_REQUEST_KEY] = {
    capturedAt: Date.now(),
    systemPrompt,
    payload,
    messages: [
      { role: 'system', content: String(systemPrompt || '') },
      { role: 'user', content: JSON.stringify(payload, null, 2) },
    ],
  };
}

function recordRegistryResultDebug(result, error = null) {
  globalThis[DEBUG_LAST_REGISTRY_RESULT_KEY] = {
    capturedAt: Date.now(),
    ok: !error,
    result: result ?? null,
    error: error ? String(error?.message || error) : null,
  };
}

/** 起始着衣的结构检查；接受外层包着 currentOutfit 的写法 */
export function sanitizeStartingOutfit(raw) {
  const source = raw && typeof raw === 'object' && !Array.isArray(raw) && raw.currentOutfit !== undefined ? raw.currentOutfit : raw;
  if (!source || typeof source !== 'object' || Array.isArray(source)) throw new Error('起始着衣必须是 JSON 对象');
  const nude = source.nude === true;
  const main = !nude && source.main && typeof source.main === 'object' && !Array.isArray(source.main) ? source.main : null;
  if (!nude && !main) throw new Error('起始着衣需要 main，或 nude=true 表示全裸');
  const accessories = nude ? [] : (Array.isArray(source.accessories) ? source.accessories : []);
  return {
    nude,
    ...(main ? { main } : {}),
    accessories,
    wearState: sanitizeWearState(source.wearState),
  };
}

/** 卵方照旧；纯精方暂时换成同形的角色跑同一段程序，成功才写回他的档案 */
function runOnPerson(chatState, name, run) {
  return getPersonKind(chatState, name) === 'sire' ? withSireAsCharacter(chatState, name, run) : run(chatState);
}

/** 注册流程送给模型看的那份角色资料：卵方是原本那份，纯精方是合并后的副本 */
function readPersonCharacter(chatState, name) {
  if (Object.hasOwn(chatState.characters || {}, name)) return chatState.characters[name];
  return getPersonKind(chatState, name) === 'sire' ? { name, initialized: true, profile: getPersonProfile(chatState, name) } : null;
}

/** 已注册的卵方或精方；都没有回空字串 */
function resolvePersonName(chatState, requested) {
  const egg = resolveRegisteredCharacterName(chatState, requested);
  if (egg) return egg;
  const name = String(requested || '').trim();
  return getPersonKind(chatState, name) === 'sire' ? name : '';
}

/** 心情关着：值、旧推演、认知纪录上的心情变动都不送；开着只送目前的轴 */
function hidePsychology(character, kind) {
  if (!character?.profile) return character;
  const { psychology: _psychology, ...profile } = character.profile;
  const mood = projectOwnMood(character.profile, kind);
  const cognitionRecords = (profile.cognitionRecords || []).map(({ psychology, ...record }) => (mood && psychology ? { ...record, psychology } : record));
  return { ...character, profile: { ...profile, ...(profile.cognitionRecords ? { cognitionRecords } : {}), ...(mood ? { psychology: mood } : {}) } };
}

/**
 * 把起始着衣写成角色当前穿着：衣物以名称收进长期衣柜（同名即更新），再整套换上，配件以这份清单为准。
 * 任一步失败就整份不写
 */
export function applyStartingOutfit(chatState, targetName, raw) {
  return runOnPerson(chatState, targetName, (state) => writeStartingOutfit(state, targetName, raw));
}

function writeStartingOutfit(chatState, targetName, raw) {
  const outfit = sanitizeStartingOutfit(raw);
  if (!chatState.characters?.[targetName]) throw new Error(`起始着衣需要已注册角色：${targetName}`);
  const workingState = { ...chatState, characters: { ...chatState.characters } };
  const calls = [];
  if (outfit.main) calls.push({ name: 'bsAddWardrobeItem', arguments: { female: targetName, item: { ...outfit.main, id: undefined, slot: 'main' } } });
  for (const accessory of outfit.accessories) {
    calls.push({ name: 'bsAddWardrobeItem', arguments: { female: targetName, item: { ...accessory, id: undefined, slot: 'accessory' } } });
  }
  calls.push({
    name: 'bsChangeOutfit',
    arguments: {
      female: targetName,
      mainItemId: outfit.nude ? 0 : String(outfit.main.name || '').trim(),
      accessoryItemIds: outfit.accessories.map((item) => String(item?.name || '').trim()),
      wearState: outfit.wearState,
    },
  });
  for (const call of calls) {
    const result = applyToolCall(workingState, call);
    if (!result?.applied) throw new Error(result?.message || '起始着衣写入失败');
  }
  chatState.characters[targetName] = workingState.characters[targetName];
  return outfit;
}

export async function runRegistryOutfitInference(ctx, options = {}) {
  const settings = getEffectiveSettings(ctx, getSettings(ctx));
  if (!isWardrobeSystemEnabled(settings)) throw new Error('着衣系统已在系统页关闭');
  const chatState = getChatState(ctx, settings);
  const requestedTargetName = String(options.targetName || '').trim();
  if (!requestedTargetName) throw new Error('起始着衣生成需要 targetName');
  const targetName = resolvePersonName(chatState, requestedTargetName);
  if (!targetName) throw new Error(`起始着衣生成需要已注册角色：${requestedTargetName}`);
  const outfitPrompt = String(options.outfitPrompt !== undefined ? options.outfitPrompt : (settings.registryOutfitPrompt || '')).trim();
  const payload = await buildRegistryPayload(ctx, settings, chatState, {
    ...options,
    targetName,
    reason: 'outfit_inference',
    customNotes: '',
    userInstruction: outfitPrompt,
  });
  payload.outfit_prompt = outfitPrompt;
  const result = await callOpenAICompatible(settings, payload, buildStartingOutfitSystemPrompt({ outfitPrompt }), {
    flow: 'outfit',
    // 回复格式选了工具调用时改用一个提交工具交结果，衣物结构沿用追踪工具的定义
    nativeSubmitTool: buildStartingOutfitSubmitTool(TOOL_DEFINITIONS),
  });
  return sanitizeStartingOutfit(result);
}

export function sanitizeWardrobePrepResult(result) {
  if (!result || typeof result !== 'object' || Array.isArray(result)) throw new Error('备装必须返回 JSON 对象');
  const items = Array.isArray(result?.items) ? result.items : (Array.isArray(result?.wardrobe?.items) ? result.wardrobe.items : []);
  const remove = (Array.isArray(result?.remove) ? result.remove : [])
    .filter((entry) => entry && typeof entry === 'object' && !Array.isArray(entry))
    .map((entry) => ({ id: entry.id, reason: String(entry.reason || '').trim() }));
  if (items.length <= 0 && remove.length <= 0) throw new Error('备装结果没有要新增或丢掉的衣物');
  return { items, remove };
}

/**
 * 把备装结果写进角色衣柜：先丢后加。正在穿的、id=0、衣柜里找不到的丢弃项跳过并回报；
 * 任一新增失败就整份不写
 */
export function applyWardrobePrepResult(chatState, targetName, raw) {
  return runOnPerson(chatState, targetName, (state) => writeWardrobePrep(state, targetName, raw));
}

function writeWardrobePrep(chatState, targetName, raw) {
  const prep = sanitizeWardrobePrepResult(raw);
  const character = chatState.characters?.[targetName];
  if (!character?.profile) throw new Error(`备装需要已注册角色：${targetName}`);
  const outfit = character.profile.outfit || {};
  const wornIds = new Set([
    ...(outfit.mainItemId === null || outfit.mainItemId === undefined ? [] : [Number(outfit.mainItemId)]),
    ...(Array.isArray(outfit.accessoryItemIds) ? outfit.accessoryItemIds.map(Number) : []),
  ]);
  const ownedItems = Array.isArray(character.profile.wardrobe?.items) ? character.profile.wardrobe.items : [];
  const workingState = { ...chatState, characters: { ...chatState.characters } };
  const report = { added: [], removed: [], skipped: [] };
  for (const entry of prep.remove) {
    const target = resolveWardrobeItemRef(ownedItems, entry.id);
    if (!target || target.id === 0) {
      report.skipped.push(`找不到衣物 ${JSON.stringify(entry.id ?? null)}`);
      continue;
    }
    if (wornIds.has(target.id)) {
      report.skipped.push(`${target.name}（正在穿）`);
      continue;
    }
    const result = applyToolCall(workingState, { name: 'bsRemoveWardrobeItem', arguments: { female: targetName, itemId: target.id } });
    if (!result?.applied) throw new Error(result?.message || `丢掉 ${target.name} 失败`);
    report.removed.push({ name: target.name, reason: entry.reason });
  }
  for (const item of prep.items) {
    if (Number(item?.id) === 0 || String(item?.id || '').trim() === 'nude') continue;
    const result = applyToolCall(workingState, { name: 'bsAddWardrobeItem', arguments: { female: targetName, item } });
    if (!result?.applied) throw new Error(result?.message || '备装新增失败');
    report.added.push(String(item?.name || '').trim());
  }
  chatState.characters[targetName] = workingState.characters[targetName];
  return report;
}

/**
 * 注册请求的总字数上限（沿用系统页的「主线复制字数上限」：同一个追踪 API）。
 * 系统提示词与各流程事后补的栏位先预留 REGISTRY_PROMPT_RESERVE 字；超过时依序：
 * 由旧到新略去聊天讯息（至少留最后 2 则）→ 从尾端略去全局／附加世界书条目 → 略去角色世界书条目。
 * 孩子的注册材料本身已有各自上限（SOURCE_CHILD_*），不在这里砍
 */
export const REGISTRY_PROMPT_RESERVE = 40000;
const REGISTRY_MIN_MESSAGES = 2;

function popWorldbookEntry(book) {
  if (!book || typeof book !== 'object') return null;
  const list = Array.isArray(book) ? book : book.entries;
  if (Array.isArray(list)) return list.length ? list.pop() : null;
  if (list && typeof list === 'object') {
    const keys = Object.keys(list);
    if (!keys.length) return null;
    const entry = list[keys.at(-1)];
    delete list[keys.at(-1)];
    return entry;
  }
  return null;
}

export function capRegistryPayload(payload, limit) {
  const report = { limit, droppedMessages: 0, droppedEntries: 0, over: false };
  if (!limit || !payload || typeof payload !== 'object') return report;
  const budget = Math.max(10000, limit - REGISTRY_PROMPT_RESERVE);
  // 角色世界书在 payload 里出现两次（current_character.worldBook 与 character_worldbook 同一个物件），砍一条省两份
  const sharedBook = payload.current_character?.worldBook && payload.current_character.worldBook === payload.character_worldbook;
  let size = (JSON.stringify(payload) || '').length;
  const cost = (value, copies = 1) => ((JSON.stringify(value) || '').length + 1) * copies;
  const messages = Array.isArray(payload.recent_messages) ? payload.recent_messages : [];
  while (size > budget && messages.length > REGISTRY_MIN_MESSAGES) {
    size -= cost(messages.shift());
    report.droppedMessages += 1;
  }
  const globals = Array.isArray(payload.global_worldbooks) ? payload.global_worldbooks : [];
  for (let index = globals.length - 1; index >= 0 && size > budget; index -= 1) {
    let entry;
    while (size > budget && (entry = popWorldbookEntry(globals[index]?.worldBook || globals[index])) !== null) {
      size -= cost(entry);
      report.droppedEntries += 1;
    }
  }
  let entry;
  while (size > budget && (entry = popWorldbookEntry(payload.character_worldbook)) !== null) {
    size -= cost(entry, sharedBook ? 2 : 1);
    report.droppedEntries += 1;
  }
  report.over = size > budget;
  return report;
}

async function buildRegistryPayload(ctx, settings, chatState, options = {}) {
  const targetName = String(options.targetName || '').trim();
  const customNotes = String(options.customNotes !== undefined ? options.customNotes : (settings.registryCustomNotes || '')).trim();
  const declaredRace = String(options.declaredRace || '').trim();
  if (!targetName) throw new Error('runRegistry 需要 targetName');
  const currentCharacter = getCharacterCard(ctx);
  const recentMessages = buildRecentMessages(ctx, settings);
  const rawCharacterWorldBook = await getCharacterWorldBook(ctx);
  const characterWorldBook = filterRegistryWorldbookEntries(
    rawCharacterWorldBook,
    parseRegistryWorldbookExcludeNames(settings),
    settings,
    recentMessages,
  );
  const payloadWorldBook = characterWorldBook;
  const payloadGlobalWorldbooks = await getFilteredGlobalWorldbooks(ctx, settings, recentMessages);
  // 附加知识书（charLore.extraBooks）与主世界书分离，旧版只读主书会漏掉
  const payloadAdditionalWorldbooks = await getCharacterAdditionalWorldbooksForRegistry(ctx, settings, recentMessages);
  const sourceChild = buildRegistrySourceChild(chatState, options.sourceChildContext);
  let existingState = hidePsychology(readPersonCharacter(chatState, targetName), getPersonKind(chatState, targetName));
  if (existingState?.profile && !isDiarySystemEnabled(settings)) {
    const { diary: _diary, notify, ...profile } = existingState.profile;
    existingState = { ...existingState, profile: { ...profile, notify: withoutDiaryReminder(notify) } };
  }
  const payload = {
    reason: options.reason || 'manual_registry',
    chat_id: getChatSignatureKey(ctx),
    current_character: {
      ...currentCharacter,
      worldBook: payloadWorldBook,
    },
    character_description: currentCharacter.description || '',
    character_worldbook_name: payloadWorldBook ? (getCharacterWorldBookName(ctx) || null) : null,
    character_worldbook: payloadWorldBook,
    character_additional_worldbook_names: await getCharacterAdditionalWorldBookNames(ctx),
    global_worldbooks: mergeRegistryWorldbookLists(payloadGlobalWorldbooks, payloadAdditionalWorldbooks),
    target_character: targetName,
    existing_state: existingState,
    recent_messages: recentMessages,
    custom_notes: customNotes,
    declared_race: declaredRace || null,
    source_child: sourceChild,
    user_instruction: String(options.userInstruction || '').trim(),
    ...(getActiveCalendar() ? { calendar_note: describeCalendarForPrompt(getActiveCalendar(), Number(chatState.minutesPassed) || 0) } : {}),
  };
  const capped = capRegistryPayload(payload, resolveMainflowCopyCharLimit(settings));
  if (capped.droppedMessages > 0 || capped.droppedEntries > 0 || capped.over) {
    const notice = `[BS BioTracker] 注册请求超过字数上限（${capped.limit} 字），已略去 ${capped.droppedMessages} 则较旧的讯息、${capped.droppedEntries} 条世界书条目${capped.over ? '，角色卡本身仍超过上限' : ''}；可在系统页调整上限`;
    console.warn(notice);
    globalThis.toastr?.warning?.(notice);
  }
  return payload;
}

export async function runRegistryWardrobeInference(ctx, options = {}) {
  const settings = getEffectiveSettings(ctx, getSettings(ctx));
  if (!isWardrobeSystemEnabled(settings)) throw new Error('着衣系统已在系统页关闭');
  const chatState = getChatState(ctx, settings);
  const requestedTargetName = String(options.targetName || '').trim();
  if (!requestedTargetName) throw new Error('备装需要 targetName');
  const targetName = resolvePersonName(chatState, requestedTargetName);
  if (!targetName) throw new Error(`备装需要已注册角色：${requestedTargetName}`);
  const customNotes = String(options.customNotes !== undefined ? options.customNotes : (settings.registryCustomNotes || '')).trim();
  const declaredRace = String(options.declaredRace || '').trim();
  const wardrobePrepPrompt = String(options.wardrobePrepPrompt || settings.wardrobePrepPrompt || '').trim();
  const payload = await buildRegistryPayload(ctx, settings, chatState, {
    ...options,
    targetName,
    reason: options.reason || 'wardrobe_prep_inference',
    customNotes,
    declaredRace,
    userInstruction: wardrobePrepPrompt,
  });
  payload.wardrobe_prep_prompt = wardrobePrepPrompt;
  const current = readPersonCharacter(chatState, targetName)?.profile;
  payload.existing_wardrobe = current?.wardrobe || null;
  payload.existing_outfit = current?.outfit || null;
  const systemPrompt = options.wardrobePrepSystemPrompt || buildWardrobePrepSystemPrompt(settings, { ...options, wardrobePrepPrompt });
  const result = await callOpenAICompatible(settings, payload, systemPrompt, {
    flow: 'wardrobe',
    nativeSubmitTool: buildWardrobePrepSubmitTool(TOOL_DEFINITIONS),
  });
  return sanitizeWardrobePrepResult(result);
}

/** 模型回传的剑（{ tip, shaft, knot, barbs, twin, lock, scrotum }）→ 精方档案栏位；认不得的项丢掉，什么都没有回传 null */
export function sanitizeSwordExtraction(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const fields = {};
  if (SWORD_TIPS.includes(raw.tip)) fields.swordTip = raw.tip;
  if (SWORD_SHAFTS.includes(raw.shaft)) fields.swordShaft = raw.shaft;
  for (const [key, field] of [['knot', 'swordKnot'], ['barbs', 'swordBarbs'], ['twin', 'swordTwin'], ['lock', 'swordLock'], ['scrotum', 'swordScrotum']]) {
    if (typeof raw[key] === 'boolean') fields[field] = raw[key];
  }
  return Object.keys(fields).length ? fields : null;
}

/** 模型回传的精方档案 → 精方表单的值；数值不合理就当没给 */
const readScale = (value, min, max) => {
  if (value === null || value === undefined || value === '' || typeof value === 'boolean' || !Number.isFinite(Number(value))) return null;
  return Math.max(min, Math.min(max, Math.round(Number(value))));
};

export function sanitizeSireExtractionResult(result) {
  const value = result && typeof result === 'object' && !Array.isArray(result) ? result : {};
  const age = Number(value.age);
  // 品质没给（null）就不填表单，保留使用者原本的值；给了就夹在 0.25–4
  const quality = value.spermQuality === null || value.spermQuality === undefined || value.spermQuality === '' ? NaN : Number(value.spermQuality);
  const descriptions = value.descriptions && typeof value.descriptions === 'object' && !Array.isArray(value.descriptions)
    ? Object.entries(value.descriptions)
      .map(([name, text]) => ({ name: String(name || '').replace(/^\*/, '').trim(), value: String(text ?? '').trim() }))
      .filter((entry) => entry.name && entry.value)
    : [];
  return {
    // 0 岁有效（刚出生的孩子注册成精方）；没填才是未知
    age: value.age !== null && value.age !== undefined && value.age !== '' && Number.isFinite(age) && age >= 0 ? (getActiveCalendar() ? Math.round(fromLocalYears(age, getActiveCalendar()) * 100) / 100 : Math.round(age)) : null,
    bodySize: clampIndividualBodySize(value.bodySize),
    swordOffset: value.swordOffset === null || value.swordOffset === undefined || value.swordOffset === '' || !Number.isFinite(Number(value.swordOffset))
      ? null
      : normalizeSwordOffset(value.swordOffset),
    spermQuality: Number.isFinite(quality) && quality > 0 ? normalizeSpermQuality(quality) : null,
    // 精量（1.6.0）：只收五档，没写给 null（保留档案原本的）
    semenVolume: SEMEN_VOLUMES.includes(Number(value.semenVolume)) ? Number(value.semenVolume) : null,
    // 剑的外形与锁住（1.6.0）：只收设定写到的项，没写的留给档案原本的值
    sword: sanitizeSwordExtraction(value.sword),
    isHere: value.isHere !== false,
    // 身体与心情（1.8.3）：没写的给 null，由注册流程补预设或保留原本的
    physique: normalizePhysique(value.physique) || null,
    ...Object.fromEntries(BODY_VALUE_FIELDS.map((key) => [key, readScale(value[key], 0, 100)])),
    vitalityLevel: readScale(value.vitalityLevel, 1, 7),
    psyStressLevel: readScale(value.psyStressLevel, 1, 7),
    mood: value.mood && typeof value.mood === 'object' && !Array.isArray(value.mood)
      ? Object.fromEntries(getConstantAxisKeys('sire').map((key) => [key, readScale(value.mood[key], 0, 100)])) : null,
    // 经历与关系（1.8.1）：写「童贞」才是没有过，null 是设定没提到（未记录）
    ...normalizeSireExperience({ ...value, virginity: ((text) => (text === '童贞' ? null : text))(String(value.virginity ?? '').trim()) }),
    // 初始契合度（1.6.2）：[{ female, level }]，名字对不上已注册卵方的在套用时略过
    bodyFamiliarity: normalizeIntimacySeeds((Array.isArray(value.bodyFamiliarity) ? value.bodyFamiliarity : []).map((item) => ({ partner: item?.female, level: item?.level }))),
    descriptions,
  };
}

export async function runRegistrySireExtraction(ctx, options = {}) {
  const settings = getEffectiveSettings(ctx, getSettings(ctx));
  const chatState = getChatState(ctx, settings);
  const targetName = String(options.targetName || '').trim();
  if (!targetName) throw new Error('精方抽取需要 targetName');
  const declaredRace = String(options.declaredRace || '').trim() || '人类';
  const userInstruction = String(options.userInstruction || '').trim();
  // 注册来源是孩子时，附上孩子的出生资料，让模型把出生背景写进精方设定
  const sourceChildContext = options.sourceChild ? resolveRegistryChildSource(chatState, options.sourceChild) : null;
  const payload = await buildRegistryPayload(ctx, settings, chatState, {
    targetName,
    reason: 'sire_extraction',
    customNotes: '',
    declaredRace,
    userInstruction,
    ...(sourceChildContext ? { sourceChildContext } : {}),
  });
  // 卵方状态与精方无关；有旧档案时附上，让模型在原有描述上补
  payload.existing_state = null;
  // 共用资料只给身体与体能，衣柜、日记、心情不送
  const { profile: shared, ...existing } = getSireRecord(chatState, targetName) || {};
  payload.existing_sire = Object.keys(existing).length
    ? { ...existing, ...pickObjectFields(shared?.base, ['physique', ...BODY_VALUE_FIELDS, 'vitalityLevel', 'psyStressLevel']) }
    : null;
  // 初始契合度（1.6.2）：模型只能从已注册的卵方里挑
  payload.registered_females = Object.keys(chatState.characters || {});
  payload.father_snapshot = options.prefill ? {
    race: options.prefill.race ?? null,
    bloodline: options.prefill.bloodline ?? null,
    derivedType: options.prefill.derivedType ?? null,
    bodySize: options.prefill.bodySize ?? null,
  } : null;
  // 天赋只能用这个聊天的技能图鉴；技能系统关着就不问
  const bundle = options.bundle && typeof options.bundle === 'object' ? options.bundle : null;
  const bundleRequest = prepareBundleRequest(settings, chatState, bundle, payload, { pureSire: true });
  // 附带技能时由 skillSetup 一次给完，不再另外问天赋
  const withTalents = !bundleRequest.skills && isSkillSystemEnabled(settings) && Array.isArray(chatState.skillCatalog) && chatState.skillCatalog.length > 0;
  if (withTalents) payload.skill_catalog = chatState.skillCatalog.map((skill) => ({ name: skill.name, description: skill.description, body: skill.body || 'any' }));
  const moodEnabled = resolveRegistryMoodEnabled(chatState, targetName, options.mood?.enabled, ctx?.name1);
  const systemPrompt = [buildSireExtractionSystemPrompt(settings, { declaredRace, userInstruction, withTalents, moodEnabled }), bundleRequest.prompt].filter(Boolean).join('\n\n');
  const result = await callOpenAICompatible(settings, payload, systemPrompt, { flow: 'sire' });
  const sanitized = sanitizeSireExtractionResult(result);
  if (!moodEnabled) sanitized.mood = null;
  if (bundle) sanitized.bundle = takeRegistryBundle(result, bundleRequest);
  // 生日（1.5.3）：与卵方注册同一条——卡上写明照它，没写在这一岁里随机落一天，重新注册岁数没变就沿用
  if (sanitized.age !== null) {
    const calendar = getActiveCalendar();
    const local = calendar ? Number(result.age) : Math.round(Number(result.age));
    const age = registrationEarthAge(local, calendar, Number(chatState.minutesPassed) || 0, { birthday: options.birthday || result?.birthday, previousAge: payload.existing_sire?.age ?? null });
    if (Number.isFinite(age)) sanitized.age = Math.round(age * 1000) / 1000;
  }
  // 天赋与技能按名字对到图鉴，对不上的略过；没问时回 null，注册时保留原本的。精方只能有通用与精方专属的技能
  if (!withTalents) return { ...sanitized, talents: null, skills: null, skippedTalents: [] };
  const resolved = normalizeInitialSkillTalentConfig({
    talents: Array.isArray(result?.talents) ? result.talents : [],
    skills: Array.isArray(result?.skills) ? result.skills : [],
  }, chatState.skillCatalog, { hasWomb: false, hasSword: true });
  return { ...sanitized, talents: resolved.talents, skills: resolved.skills, skippedTalents: resolved.skipped };
}

export async function runRegistryDiaryInference(ctx, options = {}) {
  const settings = getEffectiveSettings(ctx, getSettings(ctx));
  if (!isDiarySystemEnabled(settings)) throw new Error('日记系统已在系统页关闭。');
  const chatState = getChatState(ctx, settings);
  const requestedTargetName = String(options.targetName || '').trim();
  if (!requestedTargetName) throw new Error('日记生成需要 targetName');
  const targetName = resolvePersonName(chatState, requestedTargetName);
  if (!targetName) throw new Error(`日记生成需要已注册角色：${requestedTargetName}`);
  const diaryWritingPrompt = String(options.diaryWritingPrompt || settings.diaryWritingPrompt || DEFAULT_DIARY_WRITING_PROMPT).trim();
  const requestedDate = String(options.requestedDate || '').trim() || calendarDiaryDate(chatState);
  const payload = await buildRegistryPayload(ctx, settings, chatState, {
    ...options,
    targetName,
    reason: 'diary_inference',
    userInstruction: diaryWritingPrompt,
  });
  payload.diary_writing_prompt = diaryWritingPrompt;
  payload.requested_diary_date = requestedDate || null;
  payload.existing_character_state = payload.existing_state;
  const systemPrompt = [
    '你是 AIRP 角色主观日记写作者。',
    ...buildDiaryRuleLines(requestedDate),
    '只输出 JSON：{"time":"日期标题","content":"日记正文"}。',
  ].join('\n');
  const result = await callOpenAICompatible(settings, payload, systemPrompt, { flow: 'diary' });
  if (!isDiarySystemEnabled(getEffectiveSettings(ctx, getSettings(ctx)))) throw new Error('日记系统已在系统页关闭。');
  const time = String(result?.time || requestedDate || '').trim();
  const content = String(result?.content || '').trim();
  if (!time || !content) throw new Error('日记生成结果缺少 time 或 content');
  return { time, content };
}

const EXPERIENCE_FIELDS = [
  'virginity',
  'analVirginity',
  'latestSexPartner',
  'emotionalMates',
  'marriageMates',
  'pregnantExperience',
  'naturalBirthExperience',
  'surgicalBirthExperience',
  'miscarriageExperience',
  'abortionExperience',
];

const DESCRIPTION_FIELDS = ['normalDescription', 'pregnantDescription'];
const METABOLISM_FIELDS = ['excretion', 'hunger', 'sleep', 'milk', 'odor', 'companionship', 'flux'];

function clampNumber(value, min, max, fallback = 0) {
  const next = Number(value);
  if (!Number.isFinite(next)) return fallback;
  return Math.max(min, Math.min(max, next));
}

function randomInt(min, max) {
  const nextMin = Math.ceil(min);
  const nextMax = Math.floor(max);
  return Math.floor(Math.random() * (nextMax - nextMin + 1)) + nextMin;
}

function getRegistryMenstrualCycleLength(profile) {
  const ratio = clampNumber(profile?.bio?.menstrualLengthRatio, 0.1, 20, 1);
  return Math.max(1, Math.round(28 * ratio));
}

function pickObjectFields(value, allowedFields) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const result = {};
  for (const key of allowedFields) {
    if (value[key] !== undefined) result[key] = value[key];
  }
  return result;
}

/**
 * 嵌合体的三组来源阵列。空的来源等于没有嵌合——只留一个来源的嵌合体是自相矛盾的，
 * 与其留半套资料让族谱画出残缺的边，不如整个撤掉。
 */
function sanitizeChimera(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
  const list = (input) => (Array.isArray(input) ? input.map((item) => String(item || '').trim()).filter(Boolean) : []);
  const fatherSources = list(value.fatherSources);
  const maternalSources = list(value.maternalSources);
  const genderSources = list(value.genderSources);
  if (fatherSources.length + maternalSources.length < 2) return undefined;
  const sourceCount = Math.max(2, Math.floor(Number(value.sourceCount)) || Math.max(fatherSources.length, maternalSources.length, 2));
  return { sourceCount, fatherSources, maternalSources, genderSources };
}

function sanitizeChildren(value) {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item) => item && typeof item === 'object')
    .map((item) => {
      const parsed = parseRaceDescriptor(item.race);
      return {
        name: item.name ?? item.babyName ?? null,
        selectedFather: item.selectedFather == null ? null : String(item.selectedFather).trim() || null,
        fathers: item.fathers ?? null,
        provider: item.provider ?? null,
        // 多母源/嵌合体的来源字段必须原样保留，否则手动转交会失去归属依据
        providerSources: Array.isArray(item.providerSources)
          ? [...item.providerSources]
          : (item.provider ? String(item.provider).split(/\s*[×Xx]\s*/).map((part) => part.trim()).filter(Boolean) : undefined),
        chimera: item.chimera && typeof item.chimera === 'object' && !Array.isArray(item.chimera)
          ? {
            ...item.chimera,
            fatherSources: Array.isArray(item.chimera.fatherSources) ? [...item.chimera.fatherSources] : item.chimera.fatherSources,
            maternalSources: Array.isArray(item.chimera.maternalSources) ? [...item.chimera.maternalSources] : item.chimera.maternalSources,
            genderSources: Array.isArray(item.chimera.genderSources) ? [...item.chimera.genderSources] : item.chimera.genderSources,
          }
          : undefined,
        gender: item.gender ?? null,
        race: parsed.race || null,
        ...getBloodlineInfo(parsed.race, item.bloodline ?? parsed.bloodline, item.bloodlineSource),
        derivedType: item.derivedType ?? parsed.derivedType ?? null,
        fatherRace: item.fatherRace ?? null,
        fatherBloodline: item.fatherBloodline ?? null,
        fatherBloodlineSource: item.fatherBloodlineSource ?? null,
        fatherDerivedType: item.fatherDerivedType ?? null,
        fatherBodySize: clampIndividualBodySize(item.fatherBodySize),
        ...(normalizePaternityClaims(item.paternityClaims).length ? { paternityClaims: normalizePaternityClaims(item.paternityClaims) } : {}),
        age: item.age ?? null,
        birthWeightRatio: Number.isFinite(Number(item.birthWeightRatio)) ? clampNumber(item.birthWeightRatio, 0.33, 3.0, 1.0) : null,
        birthCompanionEggCount: Number.isFinite(Number(item.birthCompanionEggCount))
          ? Math.max(0, Math.min(12499, Math.round(Number(item.birthCompanionEggCount))))
          : 0,
        birthAffinity: Number.isFinite(Number(item.birthAffinity)) ? clampNumber(item.birthAffinity, -50, 50, 0) : null,
        id: item.id ?? createChildId(),
        registeredAs: item.registeredAs ?? null,
        talents: normalizeTalentList(item.talents),
      };
    });
}

function sanitizeRegistrySperms(value) {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item) => item && typeof item === 'object')
    .map((item) => {
      const parsed = parseRaceDescriptor(item.race);
      const derivedTypeRaw = item.derivedType === undefined ? parsed.derivedType : item.derivedType;
      return {
        male: item.male === null ? null : String(item.male || '').trim() || null,
        race: parsed.race || null,
        ...getBloodlineInfo(parsed.race, item.bloodline ?? parsed.bloodline, item.bloodlineSource),
        derivedType: derivedTypeRaw === null ? null : String(derivedTypeRaw || '').trim() || null,
        value: clampNumber(item.value, 0, 9999, 0),
      };
    })
    .filter((item) => item.male && item.race && item.value > 0);
}

function sanitizePregnant(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const fetuses = Array.isArray(value.fetuses)
    ? value.fetuses
      .filter((item) => item && typeof item === 'object')
      .map((item) => {
        const parsed = parseRaceDescriptor(item.race);
        // race 是胎儿的完整种族（父系x母系，或纯种），模型按提示词示例填写。
        // fatherRace 只在模型显式给出时保留；缺失时置 null，normalize 会原样信任 race，
        // 否则代孕/移植胚胎会被硬塞进承载者的血统。
        const explicitFatherRace = item.fatherRace !== undefined && item.fatherRace !== null
          ? parseRaceDescriptor(item.fatherRace).race || null
          : null;
        return {
          fathers: item.fathers ?? null,
          provider: item.provider ?? null,
          race: parsed.race || null,
          ...(item.bloodline || parsed.bloodline ? getBloodlineInfo(parsed.race, item.bloodline ?? parsed.bloodline, item.bloodlineSource) : {}),
          fatherRace: explicitFatherRace,
          fatherBloodline: item.fatherBloodline ?? parseRaceDescriptor(item.fatherRace).bloodline ?? null,
          fatherBloodlineSource: item.fatherBloodlineSource ?? null,
          fatherDerivedType: item.fatherDerivedType ?? parsed.derivedType ?? null,
          gender: item.gender ?? null,
          embryoType: item.embryoType ?? null,
          companionEggCount: Number.isFinite(Number(item.companionEggCount))
            ? Math.max(0, Math.min(12499, Math.round(Number(item.companionEggCount))))
            : undefined,
          // 嵌合体：多套来源无法从别处推导，模型不给就等于没有这回事
          chimera: sanitizeChimera(item.chimera),
          maternalDerivedTypeProgress: Number.isFinite(Number(item.maternalDerivedTypeProgress)) ? clampNumber(item.maternalDerivedTypeProgress, -100, 100, 0) : undefined,
          weight: Number.isFinite(Number(item.weight)) ? clampNumber(item.weight, 0.33, 3.0, 1.0) : undefined,
          tendencyAngle: Number.isFinite(Number(item.tendencyAngle)) ? clampNumber(item.tendencyAngle, 0, 360, 0) : undefined,
          backSide: BACK_SIDES.includes(item.backSide) ? item.backSide : undefined,
          affinity: Number.isFinite(Number(item.affinity)) ? clampNumber(item.affinity, -50, 50, 0) : undefined,
          // 特殊来历：让角色卡开场就能是同卵多胎、异期复孕、孕中孕或胎内回归。
          // 只放行目录内的标签，支撑栏位在 normalizeRegisteredFetusTags 里对齐。
          tags: sanitizeFetusTagList(item.tags),
          conceivedAtDays: Number.isFinite(Number(item.conceivedAtDays)) ? Number(item.conceivedAtDays) : undefined,
          identicalGroup: Number.isFinite(Number(item.identicalGroup)) ? Math.floor(Number(item.identicalGroup)) : undefined,
          identicalSplit: normalizeIdenticalSplit(item.identicalSplit) || undefined,
          nestedInIndex: Number.isFinite(Number(item.nestedInIndex)) ? Math.floor(Number(item.nestedInIndex)) : undefined,
          revealed: item.revealed === undefined ? undefined : Boolean(item.revealed),
          talents: normalizeTalentList(item.talents),
        };
      })
    : [];
  const gestationalAgeDays = Number(value.gestationalAgeDays);
  const extensionCount = Math.floor(Number(value.extensionCount));
  return {
    pregnantDays: Number.isFinite(Number(value.pregnantDays)) ? Number(value.pregnantDays) : 0,
    ...(Number.isFinite(gestationalAgeDays) && gestationalAgeDays > 0 ? { gestationalAgeDays } : {}),
    ...(Number.isFinite(extensionCount) && extensionCount > 0 ? { extensionCount: Math.min(99, extensionCount) } : {}),
    fetusesCount: Number.isFinite(Number(value.fetusesCount)) ? Number(value.fetusesCount) : fetuses.length,
    fetuses,
  };
}

function sanitizeRegistryBio(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const multiplier = Number(value.gestationModifierMultiplier);
  if (!Number.isFinite(multiplier)) return null;
  const normalizedMultiplier = clampNumber(multiplier, 0, GESTATION_MODIFIER_MAX, 1);
  if (Math.abs(normalizedMultiplier - 1) <= 0.000001) return null;
  return {
    gestationModifierMultiplier: normalizedMultiplier,
    gestationModifierName: value.gestationModifierName === null ? '' : String(value.gestationModifierName || '').trim(),
    gestationModifierDescription: value.gestationModifierDescription === null ? '' : String(value.gestationModifierDescription || '').trim(),
  };
}

function sanitizeDiaryEntries(value) {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item) => item && typeof item === 'object')
    .map((item) => ({
      time: String(item.time || '').trim(),
      content: String(item.content || '').trim(),
    }))
    .filter((item) => item.time && item.content);
}

function deriveRegisteredFetusRace(motherRace, fatherRace) {
  const motherParts = getRaceDescriptorComponents(motherRace);
  const fatherParts = getRaceDescriptorComponents(fatherRace);
  const combined = [...fatherParts, ...motherParts].filter(Boolean);
  if (combined.length === 0) return '人类';
  const unique = [];
  for (const part of combined) {
    if (!unique.includes(part)) unique.push(part);
  }
  return unique.join('x');
}

/**
 * 硬套只需要一个名字的两类来历。
 *
 * 只在模型真的产出了胎儿时才动手：没有妊娠却硬塞一胎，就得连孕龄、种族、胚胎型态一起编，
 * 那已经不是「确保玩家的勾选生效」而是伪造资料了。产不出来时留给呼叫端提醒玩家。
 */
export function applyRequestedSpecialFetus(result, request) {
  if (!request || typeof request !== 'object') return false;
  const rebirth = String(request.rebirth || '').trim();
  const surrogacy = String(request.surrogacy || '').trim();
  if (!rebirth && !surrogacy) return false;
  const fetuses = result?.profile?.pregnant?.fetuses;
  if (!Array.isArray(fetuses)) return false;
  const target = fetuses.find((item) => item && typeof item === 'object');
  if (!target) return false;
  if (rebirth) {
    target.fathers = rebirth;
    target.tags = sanitizeFetusTagList((Array.isArray(target.tags) ? target.tags : []).concat('rebirth'));
  }
  if (surrogacy) target.provider = surrogacy;
  return true;
}

/**
 * 把注册时给的特殊胎儿标签整理成自洽状态。
 *
 * 让模型直接写 tags 是有意的——「开场就已经在角色子宫里」这类设定没有别的表达方式。
 * 代价是它可能写出自相矛盾的组合，所以这里逐项对齐：落单的同卵会被撤掉标签、
 * 指不到宿主的孕中孕会被撤掉标签、异期复孕的受精点会被夹进合法范围。
 * 宁可少一个标签，也不要留一个指向虚空的关系。
 */
// 一颗受精卵自然分裂最多 5 胎（1.7.0，见 tools.js 的著床分裂）
const MAX_IDENTICAL_GROUP_SIZE = MAX_IDENTICAL_SPLIT;
// 同卵是同一颗受精卵：这些遗传栏位整组必须一致
const IDENTICAL_SHARED_KEYS = ['fathers', 'provider', 'race', 'bloodline', 'bloodlineSource', 'fatherRace', 'fatherBloodline', 'fatherBloodlineSource', 'fatherDerivedType', 'gender', 'embryoType'];

/** 平均切成每组不超过上限的几组：7 → 4+3、5 → 3+2、9 → 3+3+3 */
function chunkIdenticalMembers(members) {
  const groupCount = Math.ceil(members.length / MAX_IDENTICAL_GROUP_SIZE);
  const chunks = [];
  let start = 0;
  for (let index = 0; index < groupCount; index += 1) {
    const size = Math.floor(members.length / groupCount) + (index < members.length % groupCount ? 1 : 0);
    chunks.push(members.slice(start, start + size));
    start += size;
  }
  return chunks;
}

/** 超过上限的组拆成几组：先按性别分开（XY 四胞胎＋XX 三胞胎这类写法），再平均切 */
function splitOversizedIdenticalGroup(members) {
  if (members.length <= MAX_IDENTICAL_GROUP_SIZE) return [members];
  const byGender = new Map();
  for (const fetus of members) {
    const key = String(fetus.gender ?? '');
    if (!byGender.has(key)) byGender.set(key, []);
    byGender.get(key).push(fetus);
  }
  const chunks = [];
  const leftovers = [];
  for (const bucket of byGender.values()) {
    if (bucket.length >= 2) chunks.push(...chunkIdenticalMembers(bucket));
    else leftovers.push(...bucket);
  }
  if (leftovers.length >= 2) chunks.push(...chunkIdenticalMembers(leftovers));
  else if (leftovers.length === 1) {
    // 落单的那胎并进还有空位的最小一组，跟着该组统一；都满了才独立成单胎
    const roomy = chunks.filter((chunk) => chunk.length < MAX_IDENTICAL_GROUP_SIZE).sort((a, b) => a.length - b.length)[0];
    if (roomy) roomy.push(leftovers[0]);
    else chunks.push(leftovers);
  }
  return chunks;
}

/**
 * 同卵分组：模型可用 identicalGroup 区分不同受精卵；只标 identical 没给组别的，
 * 按父方、种族、性别自动成组。每组超过 5 胎时自动拆组，组内遗传栏位以第一胎为准，
 * 组号统一换成组内第一胎的 embryoId，免得模型给的数字撞号。落单的撤掉标签。
 */
function normalizeRegisteredIdenticalGroups(fetuses) {
  const groups = new Map();
  for (const fetus of fetuses) {
    const group = Number(fetus.identicalGroup);
    let key = null;
    if (Number.isInteger(group) && group > 0) key = `group:${group}`;
    else if (fetus.tags.includes('identical')) key = `auto:${JSON.stringify([fetus.fathers, fetus.provider, fetus.race, fetus.gender])}`;
    delete fetus.identicalGroup;
    fetus.tags = fetus.tags.filter((tag) => tag !== 'identical');
    if (!key) continue;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(fetus);
  }
  for (const members of groups.values()) {
    for (const chunk of splitOversizedIdenticalGroup(members)) {
      if (chunk.length < 2) continue;
      const [leader] = chunk;
      for (const fetus of chunk) {
        for (const key of IDENTICAL_SHARED_KEYS) {
          if (fetus === leader) continue;
          if (leader[key] === undefined) delete fetus[key];
          else fetus[key] = leader[key] && typeof leader[key] === 'object' ? structuredClone(leader[key]) : leader[key];
        }
        fetus.identicalGroup = leader.embryoId;
        fetus.tags = sanitizeFetusTagList([...fetus.tags, 'identical']);
      }
      // 怎么分（identicalSplit）是整组的事：取组内第一个给了的，全组一致
      const split = chunk.map((fetus) => fetus.identicalSplit).find(Boolean);
      for (const fetus of chunk) {
        if (split) fetus.identicalSplit = split;
        else delete fetus.identicalSplit;
      }
    }
  }
  // 落单（不成组）的胎儿没有怎么分可言
  for (const fetus of fetuses) {
    if (!fetus.tags.includes('identical')) delete fetus.identicalSplit;
  }
}

function normalizeRegisteredFetusTags(pregnant) {
  const fetuses = Array.isArray(pregnant.fetuses) ? pregnant.fetuses : [];
  if (fetuses.length === 0) return;

  fetuses.forEach((fetus, index) => {
    if (!Number.isInteger(Number(fetus.embryoId)) || Number(fetus.embryoId) <= 0) fetus.embryoId = index + 1;
    fetus.tags = sanitizeFetusTagList(fetus.tags);
  });
  // 母体的编号计数器接在现有最大号后面，之后的新胎才不会撞号
  pregnant.nextEmbryoId = fetuses.reduce((max, fetus) => Math.max(max, Number(fetus.embryoId) || 0), 0) + 1;

  // 孕中孕：模型给的是阵列索引（它写不出内部编号），换成宿主的 embryoId
  for (const [index, fetus] of fetuses.entries()) {
    const target = Number(fetus.nestedInIndex);
    delete fetus.nestedInIndex;
    const valid = Number.isInteger(target) && target >= 0 && target < fetuses.length && target !== index;
    if (valid) fetus.nestedInEmbryoId = fetuses[target].embryoId;
    if (!fetus.nestedInEmbryoId) fetus.tags = fetus.tags.filter((tag) => tag !== 'nested');
  }
  // 宿主自己也是被套的那颗时整条链不成立，一起撤掉；
  // 宿主是卵生（在壳里）或卵胎生（在卵膜里）也进不去，退回普通异期胎
  for (const fetus of fetuses) {
    if (!fetus.nestedInEmbryoId) continue;
    const host = fetuses.find((item) => item.embryoId === fetus.nestedInEmbryoId);
    if (!host || host.nestedInEmbryoId || !canHostNestedPregnancy(host)) {
      delete fetus.nestedInEmbryoId;
      fetus.tags = fetus.tags.filter((tag) => tag !== 'nested');
    }
  }

  normalizeRegisteredIdenticalGroups(fetuses);

  // 异期复孕：受精点必须落在这次妊娠之内，且与标签互相对齐
  const effectiveDays = Math.max(0, Number(pregnant.effectivePregnantDays) || 0);
  for (const fetus of fetuses) {
    const conceivedAt = Number(fetus.conceivedAtDays);
    if (Number.isFinite(conceivedAt) && conceivedAt > 0) {
      fetus.conceivedAtDays = Math.min(Math.max(conceivedAt, 0), Math.max(effectiveDays - 1, 0));
      fetus.tags = sanitizeFetusTagList([...fetus.tags, 'superfetation']);
    } else {
      delete fetus.conceivedAtDays;
      fetus.tags = fetus.tags.filter((tag) => tag !== 'superfetation' && tag !== 'nested');
      delete fetus.nestedInEmbryoId;
    }
  }

  // 模型没说藏不藏时，照运行期的规则判定：一般异期胎进孕中期揭晓，孕中孕要到孕晚期
  for (const fetus of fetuses) {
    if (!fetus.conceivedAtDays) { delete fetus.revealed; continue; }
    if (fetus.revealed === undefined) {
      // 与运行期同一把尺：一般异期胎在孕中期（14 周）揭晓，孕中孕在孕晚期（28 周）
      const threshold = fetus.nestedInEmbryoId
        ? FIRST_TRIMESTER_END_DAYS + PREGNANCY_STAGE_DAYS.孕中期
        : FIRST_TRIMESTER_END_DAYS;
      fetus.revealed = effectiveDays >= threshold;
    }
    if (!fetus.revealed) delete fetus.revealed;
  }

  for (const fetus of fetuses) if (fetus.tags.length === 0) delete fetus.tags;
}

const FETUS_GENDERS = Object.freeze(['男', '女', '双', '无']);

/**
 * 模型没给胎儿性别时按胎儿种族的性别比补上：性别是生理事实，角色知不知道另记在认知里；
 * 没补的话孩子出生后性别一直是「未知」。同卵的几胎共用一个（已有性别的成员优先）。
 */
function fillRegisteredFetusGenders(fetuses) {
  const fixedGroups = new Set();
  const byGroup = new Map();
  const groupOf = (fetus) => (fetus?.identicalGroup === undefined || fetus?.identicalGroup === null ? null : String(fetus.identicalGroup));
  for (const fetus of fetuses) {
    const group = groupOf(fetus);
    if (group !== null && FETUS_GENDERS.includes(fetus.gender) && !byGroup.has(group)) { byGroup.set(group, fetus.gender); fixedGroups.add(group); }
  }
  for (const fetus of fetuses) {
    if (FETUS_GENDERS.includes(fetus.gender)) {
      if (isSexSetByHeat(fetus)) fetus.sexFixed = true; // 资料写明的性别，孵化温度不再改
      continue;
    }
    const group = groupOf(fetus);
    fetus.gender = group !== null && byGroup.has(group) ? byGroup.get(group) : deriveFetusGender(fetus.race, fetus.bloodline);
    if (fixedGroups.has(group) && isSexSetByHeat(fetus)) fetus.sexFixed = true;
    if (group !== null && !byGroup.has(group)) byGroup.set(group, fetus.gender);
  }
}

function normalizeRegisteredPregnancy(profile, chatState) {
  const pregnant = profile.pregnant || {};
  const fetuses = Array.isArray(pregnant.fetuses) ? pregnant.fetuses.map((item) => ({ ...item })) : [];
  if (fetuses.length === 0) return;
  const motherRace = parseRaceDescriptor(profile?.base?.race || '人类').race || '人类';

  pregnant.fetuses = fetuses.map((fetus) => {
    // 只有显式给出父系时才按「父系x母系」重算；否则信任 race 原样，
    // 避免把已完整的胎儿种族再跟承载者混一次（代孕/移植胚胎会因此被改血统）
    const explicitFatherRace = parseRaceDescriptor(fetus?.fatherRace || '').race || null;
    const fatherRace = explicitFatherRace;
    const provider = String(fetus?.provider || '').trim();
    const eggBase = provider ? chatState?.characters?.[provider]?.profile?.base
      : fetus.tags?.includes('nested') ? null : profile.base;
    const fatherBase = chatState?.characters?.[fetus?.fathers]?.profile?.base;
    // 代孕且卵源未知时信任胎儿资料，绝不能拿承载者补成遗传母亲。
    const ancestry = fetus.bloodline || fetus.chimera || !explicitFatherRace || !eggBase
      ? { race: fetus?.race || motherRace, ...getBloodlineInfo(fetus?.race || motherRace, fetus?.bloodline, fetus?.bloodlineSource) }
      : deriveFetusAncestry(eggBase, { race: explicitFatherRace, ...getBloodlineInfo(explicitFatherRace,
        fetus.fatherBloodline ?? fatherBase?.bloodline, fetus.fatherBloodlineSource ?? fatherBase?.bloodlineSource) });
    const fetusRace = ancestry.race;
    const motherBloodline = eggBase ? getBloodlineInfo(eggBase.race || motherRace, eggBase.bloodline, eggBase.bloodlineSource).bloodline : null;
    const embryoType = fetus?.embryoType || getEmbryoTypeByRace(fetusRace, ancestry.bloodline, fetus?.paternalTie ? (fetus.fatherBloodline || null) : motherBloodline, fetus);
    const companionEggCount = embryoType === '胎生' || embryoType === '胎转卵生'
      ? 0
      : (Number.isFinite(Number(fetus?.companionEggCount))
        ? Math.max(0, Math.min(12499, Math.round(Number(fetus.companionEggCount))))
        : rollCompanionEggCount(fetusRace, Math.random, 20, ancestry.bloodline, motherBloodline));
    return {
      ...fetus,
      ...ancestry,
      fatherRace,
      embryoType,
      companionEggCount,
      weight: Number.isFinite(Number(fetus?.weight)) ? clampNumber(fetus.weight, 0.33, 3.0, 1.0) : 1.0,
      tendencyAngle: Number.isFinite(Number(fetus?.tendencyAngle)) ? clampNumber(fetus.tendencyAngle, 0, 360, 0) : randomInt(0, 360),
      backSide: BACK_SIDES.includes(fetus?.backSide) ? fetus.backSide : BACK_SIDES[randomInt(0, BACK_SIDES.length - 1)],
      affinity: Number.isFinite(Number(fetus?.affinity)) ? clampNumber(fetus.affinity, -50, 50, 0) : 0,
    };
  });
  // 孕中孕的遗传母亲是宿主胎儿；先完成普通胎儿，避免阵列顺序影响比例。
  for (const [index, original] of fetuses.entries()) {
    if (original.bloodline || original.chimera || !original.tags?.includes('nested') || !original.fatherRace) continue;
    const hostIndex = Number(original.nestedInIndex);
    const host = pregnant.fetuses[hostIndex];
    if (!Number.isInteger(hostIndex) || hostIndex === index || !host || host.tags?.includes('nested') || !canHostNestedPregnancy(host)) continue;
    const fatherBase = chatState?.characters?.[original.fathers]?.profile?.base;
    const ancestry = deriveFetusAncestry(host, {
      race: original.fatherRace,
      ...getBloodlineInfo(original.fatherRace, original.fatherBloodline ?? fatherBase?.bloodline,
        original.fatherBloodlineSource ?? fatherBase?.bloodlineSource),
    });
    Object.assign(pregnant.fetuses[index], ancestry);
    if (!original.embryoType) pregnant.fetuses[index].embryoType = getEmbryoTypeByRace(ancestry.race, ancestry.bloodline, original.paternalTie ? ancestry.fatherBloodline || original.fatherBloodline || null : host.bloodline, original);
  }
  pregnant.fetusesCount = pregnant.fetuses.length;
  // 发育进度（gestationalAgeDays）直接就是有效孕日，实际天数反推；没给才用实际天数乘妊娠速度。
  // 变速倍率是 0（冻结）时不能拿来换算，否则卡上写足月也会被乘回孕早期，退回只看种族速度
  const effectiveSpeed = getGestationEffectiveSpeed(profile);
  const gestationSpeed = effectiveSpeed > 0
    ? clampNumber(effectiveSpeed, GESTATION_SPEED_MIN, GESTATION_SPEED_MAX, 1.0)
    : clampNumber(getGestationSpeciesSpeed(profile), GESTATION_SPEED_MIN, GESTATION_SPEED_MAX, 1.0);
  const gestationalAgeDays = Number(pregnant.gestationalAgeDays);
  if (Number.isFinite(gestationalAgeDays) && gestationalAgeDays > 0) {
    pregnant.effectivePregnantDays = Math.max(1, gestationalAgeDays);
    const statedElapsed = Number(pregnant.pregnantDays);
    pregnant.pregnantDays = Number.isFinite(statedElapsed) && statedElapsed > 0
      ? Math.max(1, Math.floor(statedElapsed))
      : Math.max(1, Math.round(gestationalAgeDays / gestationSpeed));
  } else {
    // 只给实际天数（例如「怀胎三年」）：乘上种族速度与特殊变速倍率换算成发育进度。
    // 倍率是 0（冻结）时没有速度可乘，退回只看种族速度
    pregnant.pregnantDays = Math.max(1, Math.floor(Number(pregnant.pregnantDays) || 1));
    pregnant.effectivePregnantDays = Math.max(1, pregnant.pregnantDays * gestationSpeed);
  }
  delete pregnant.gestationalAgeDays;
  // 延产中：发育至少到逾期才算数；每次延 4 周，这一次从现在起再延 4 周
  const extensionCount = Math.max(0, Math.floor(Number(pregnant.extensionCount) || 0));
  // 资料写明在延产，但孕周写不到 42 周（多半把「过了预产期」也当延产）：延产必定已逾期，拉到刚满 42 周
  if (extensionCount > 0 && pregnant.effectivePregnantDays < POSTTERM_START_DAYS) {
    pregnant.effectivePregnantDays = POSTTERM_START_DAYS;
    pregnant.pregnantDays = Math.max(pregnant.pregnantDays, Math.round(POSTTERM_START_DAYS / gestationSpeed));
  }
  if (extensionCount > 0) {
    pregnant.extensionCount = extensionCount;
    pregnant.extensionUntilDays = pregnant.effectivePregnantDays + EXTENSION_MONTH_DAYS;
    const base = profile.base || {};
    // 乏力推定：把这几次延产当成连着的、每次 4 周，终点超过 52 周的那几次各 +1
    const atonyGuess = Math.min(extensionCount, Math.max(0, Math.ceil((pregnant.extensionUntilDays - EXTENSION_ATONY_FREE_DAYS) / EXTENSION_MONTH_DAYS)));
    if (!Number.isFinite(Number(base.uterineAtony)) || Number(base.uterineAtony) <= 0) base.uterineAtony = atonyGuess;
    profile.base = base;
  } else {
    pregnant.extensionCount = 0;
    pregnant.extensionUntilDays = null;
  }
  const motherDerivedType = profile?.base?.derivedType ? String(profile.base.derivedType) : null;
  const gestationModifierMultiplier = effectiveSpeed / getGestationSpeciesSpeed(profile);
  for (const fetus of pregnant.fetuses) {
    if (Number.isFinite(Number(fetus?.maternalDerivedTypeProgress))) continue;
    const conceivedAtDays = Math.max(0, Number(fetus?.conceivedAtDays) || 0);
    const elapsedDays = Math.max(0, pregnant.pregnantDays - (conceivedAtDays / gestationSpeed));
    fetus.maternalDerivedTypeProgress = calculateDerivedInheritanceProgress({
      currentProgress: 0,
      affinity: fetus?.affinity,
      motherDerivedType,
      fatherDerivedType: fetus?.fatherDerivedType,
      fetusRace: fetus?.race,
      fetusBloodline: fetus?.bloodline,
      passedDays: elapsedDays,
      gestationModifierMultiplier,
    });
  }
  for (const fetus of pregnant.fetuses) fetus.amnionDurability = 100;
  // 必须排在 effectivePregnantDays 算出来之后：受精点要夹进这次妊娠的范围，
  // 揭晓与否也要拿它跟门槛比
  normalizeRegisteredFetusTags(pregnant);
  fillRegisteredFetusGenders(pregnant.fetuses);

  const bio = profile.bio || {};
  const motherBreedTolerance = clampNumber(bio.breedTolerance, 0.1, 100, 1.0);
  pregnant.fetalEnergyDrain = pregnant.fetuses.reduce((sum, fetus) => {
    const weight = clampNumber(fetus?.weight, 0.33, 3.0, 1.0);
    // 与运行期一致：异期胎用自己的孕龄，不按先来者的进度算负担
    const ownAge = Math.max(0, pregnant.effectivePregnantDays - (Number(fetus?.conceivedAtDays) || 0));
    // 跟成长速度走（与 tools.js getFetusEnergyDrain 一致）
    const shape = getFetalGrowthShapeByRace(fetus?.race, fetus?.bloodline, profile.base?.race || null, profile.base?.bloodline || null, fetus);
    const fetalLoad = getFetalLoadFactor(ownAge, shape) * weight;
    return sum + (fetalLoad / motherBreedTolerance);
  }, 0);

  const experience = profile.experience || {};
  experience.pregnantExperience = Math.max(1, clampNumber(experience.pregnantExperience, 0, 999, 0));
  profile.experience = experience;
  profile.pregnant = pregnant;
}

function sanitizeMeter(value, { min = 0, max = 999 } = {}) {
  const next = Number(value);
  if (!Number.isFinite(next)) return null;
  return Math.max(min, Math.min(max, Math.round(next)));
}

function sanitizeRegistryProfile(profile, baseProfile, nowMinutes = 0, { previousAge = null, random = Math.random } = {}) {
  if (!profile || typeof profile !== 'object' || Array.isArray(profile)) return {};
  const sanitized = {};
  if (profile.base && typeof profile.base === 'object' && !Array.isArray(profile.base)) {
    const nextBase = {};
    if (profile.base.race !== undefined) {
      const parsed = parseRaceDescriptor(profile.base.race);
      nextBase.race = parsed.race || baseProfile.base.race;
      if (profile.base.derivedType === undefined && parsed.derivedType !== null) nextBase.derivedType = parsed.derivedType;
      if (parsed.bloodline) Object.assign(nextBase, getBloodlineInfo(nextBase.race, parsed.bloodline, 'explicit'));
    }
    if (profile.base.bloodline !== undefined) Object.assign(nextBase, getBloodlineInfo(nextBase.race ?? baseProfile.base.race, profile.base.bloodline, profile.base.bloodlineSource));
    if (profile.base.derivedType !== undefined) nextBase.derivedType = profile.base.derivedType === null ? null : String(profile.base.derivedType || '').trim() || null;
    if (profile.base.age !== undefined) {
      // 模型照角色卡写的是这个世界的岁；有历法时换成地球年存（1.5.2）。
      // 生日（1.5.3）：卡上写明（base.birthday {month, day}）照它；没写时在这一岁里随机落一天，重新注册岁数没变就沿用
      const age = registrationEarthAge(profile.base.age, getActiveCalendar(), nowMinutes, { birthday: profile.base.birthday, previousAge, random });
      if (Number.isFinite(age)) nextBase.age = age;
    }
    if (profile.base.bodySize !== undefined) {
      const bodySize = clampIndividualBodySize(profile.base.bodySize);
      if (bodySize !== null) nextBase.bodySize = bodySize;
    }
    if (profile.base.sheathOffset !== undefined && profile.base.sheathOffset !== null) {
      nextBase.sheathOffset = normalizeSheathOffset(profile.base.sheathOffset);
    }
    // 外口布局与育儿袋注册时决定；选到种族预设就不存。
    if (profile.base.outletLayout !== undefined && profile.base.outletLayout !== null) {
      const options = getRegistryOutletOptions(nextBase.race ?? baseProfile.base.race, nextBase.bloodline ?? baseProfile.base.bloodline ?? null, baseProfile.base);
      const layout = String(profile.base.outletLayout).trim();
      if (options.includes(layout)) {
        // 选回预设给 null：重新注册时把旧的覆写清掉，正规化时删掉
        if (layout === options[0]) nextBase.outletLayout = null;
        else nextBase.outletLayout = layout;
      }
    }
    if (typeof profile.base.pouch === 'boolean') nextBase.pouch = profile.base.pouch;
    // 储精（1.6.3）：角色卡写明的个体值，盖过种族；没写不存
    if (profile.base.spermStorageDays !== undefined && profile.base.spermStorageDays !== null && profile.base.spermStorageDays !== ''
      && Number.isFinite(Number(profile.base.spermStorageDays))) {
      nextBase.spermStorageDays = Math.round(clampNumber(Number(profile.base.spermStorageDays), 0, SPERM_STORAGE_DAYS_MAX, 0) * 10) / 10;
    }
    // 自理档位（1.6.2 叙事导演）：注册时照角色卡的个性判断，认不得的不收（照预设「一般」）；之后完整变量页可改，不锁
    if (['diligent', 'normal', 'lax', 'enduring'].includes(String(profile.base.selfCareLevel || ''))) nextBase.selfCareLevel = String(profile.base.selfCareLevel);
    // 身材（1.3.1）：模型照角色卡填，没写就省略；给了就夹值
    if (normalizePhysique(profile.base.physique)) nextBase.physique = profile.base.physique;
    for (const [key, min, max] of REGISTRY_BODY_FIELDS) {
      const value = profile.base[key];
      if (value === undefined || value === null || value === '' || typeof value === 'boolean') continue;
      const number = Number(value);
      if (Number.isFinite(number)) nextBase[key] = Math.round(clampNumber(number, min, max, number) * 100) / 100;
    }
    if (profile.base.libido !== undefined) {
      const libido = sanitizeMeter(profile.base.libido, { min: 0, max: 150 });
      if (libido !== null) nextBase.libido = libido;
    }
    if (profile.base.uterinePressure !== undefined) {
      const uterinePressure = sanitizeMeter(profile.base.uterinePressure, { min: 0, max: 150 });
      if (uterinePressure !== null) nextBase.uterinePressure = uterinePressure;
    }
    if (profile.base.latestSexDays !== undefined) {
      const latestSexDays = Number(profile.base.latestSexDays);
      if (Number.isFinite(latestSexDays)) nextBase.latestSexDays = Math.max(-1, Math.round(latestSexDays));
      else if (profile.base.latestSexDays === null) nextBase.latestSexDays = null;
    }
    if (profile.base.penetrationState !== undefined || profile.base.penetrationSource !== undefined) {
      const penetrationState = ['idle', 'inserted', 'spent'].includes(profile.base.penetrationState)
        ? profile.base.penetrationState
        : 'idle';
      const penetrationSource = String(profile.base.penetrationSource || '').trim();
      nextBase.penetrationState = penetrationState !== 'idle' && penetrationSource ? penetrationState : 'idle';
      nextBase.penetrationSource = nextBase.penetrationState === 'idle' ? null : penetrationSource;
    }
    if (profile.base.sperms !== undefined) {
      nextBase.sperms = sanitizeRegistrySperms(profile.base.sperms);
    }
    if (profile.base.eggQuality !== undefined && profile.base.eggQuality !== null && Number.isFinite(Number(profile.base.eggQuality))) {
      nextBase.eggQuality = normalizeEggQuality(profile.base.eggQuality);
    }
    if (profile.base.vitalityLevel !== undefined) {
      const vitalityLevel = Number(profile.base.vitalityLevel);
      if (Number.isFinite(vitalityLevel)) nextBase.vitalityLevel = Math.max(1, Math.min(7, Math.round(vitalityLevel)));
    }
    if (profile.base.uterineAtony !== undefined) {
      const uterineAtony = Number(profile.base.uterineAtony);
      if (Number.isFinite(uterineAtony)) nextBase.uterineAtony = Math.max(0, Math.min(9, Math.floor(uterineAtony)));
    }
    if (profile.base.psyStressLevel !== undefined) {
      const psyStressLevel = Number(profile.base.psyStressLevel);
      if (Number.isFinite(psyStressLevel)) nextBase.psyStressLevel = Math.max(1, Math.min(7, Math.round(psyStressLevel)));
    }
    if (Object.keys(nextBase).length > 0) sanitized.base = nextBase;
  }

  const experience = pickObjectFields(profile.experience, EXPERIENCE_FIELDS);
  if (Object.keys(experience).length > 0) sanitized.experience = experience;

  const metabolism = pickObjectFields(profile.metabolism, METABOLISM_FIELDS);
  if (Object.keys(metabolism).length > 0) {
    const nextMetabolism = {};
    for (const [key, value] of Object.entries(metabolism)) {
      const meter = key === 'flux'
        ? sanitizeMeter(value, { min: -150, max: 150 })
        : sanitizeMeter(value, { min: 0, max: 150 });
      if (meter !== null) nextMetabolism[key] = meter;
    }
    if (Object.keys(nextMetabolism).length > 0) sanitized.metabolism = nextMetabolism;
  }

  if (profile.children !== undefined) sanitized.children = sanitizeChildren(profile.children);

  if (profile.pregnant !== undefined) sanitized.pregnant = sanitizePregnant(profile.pregnant);

  if (profile.bio !== undefined) {
    const bio = sanitizeRegistryBio(profile.bio);
    if (bio) sanitized.bio = bio;
  }

  if (profile.diary !== undefined) sanitized.diary = sanitizeDiaryEntries(profile.diary);

  const descriptions = pickObjectFields(profile.descriptions, DESCRIPTION_FIELDS);
  if (Object.keys(descriptions).length > 0) sanitized.descriptions = descriptions;

  return sanitized;
}

/**
 * 肛门初次（1.8.1）：只有肛门与产道分开的身体才记；泄殖腔与肛门分娩的肛门就是产道，只看 virginity。
 * 第一次注册、生殖器细节开着而模型没写，就是没有过；其余没写的留着未记录。
 */
function resolveRegisteredExperience(sanitizedProfile, previousProfile, chatState, initialized) {
  const { analVirginity: given, ...experience } = sanitizedProfile.experience || {};
  const layout = getCharacterOutletLayout({ ...(previousProfile?.base || {}), ...(sanitizedProfile.base || {}) });
  if (ANAL_BIRTH_CANAL_LAYOUTS.has(layout)) return experience;
  if (given !== undefined) return { ...experience, analVirginity: String(given ?? '').trim() || null };
  return !initialized && chatState.genitalDetail === true ? { ...experience, analVirginity: null } : experience;
}

/**
 * 注册时先按单胎定一个产后恢复天数；真正的分娩／流产会按当下重算。
 * 注册在产后恢复中的角色，最近那一次分娩不算「之前的分娩」。
 */
function getRegisteredRecoveryDays(profile) {
  const experience = profile?.experience || {};
  const births = clampNumber(experience.naturalBirthExperience, 0, 999, 0) + clampNumber(experience.surgicalBirthExperience, 0, 999, 0);
  const inPostpartum = String(profile?.base?.stage || '') === '产后恢复';
  return computePostpartumRecoveryDays({
    recoveryCoefficient: getRecoveryCoefficientByRace(profile?.base?.race, profile?.base?.bloodline),
    vitalityLevel: profile?.base?.vitalityLevel,
    priorBirths: inPostpartum ? Math.max(0, births - 1) : births,
    fetusCount: 1,
  });
}

/** 注册可写的身材栏位与范围（maternal_body.js） */
const REGISTRY_BODY_FIELDS = Object.freeze([
  ['frame', 0, 100], ['muscle', 0, 100], ['build', 0, 100], ['bust', 0, 100], ['hip', 0, 100],
  ['allocationBias', -1, 1], ['bustGain', 0, BUST_GAIN_MAX], ['hipGain', 0, HIP_GAIN_MAX],
]);
const REGISTRY_BODY_TRAITS = Object.freeze(['allocationBias', 'bustGain', 'hipGain']);

/** 已注册的人不请模型重估的体格（1.8.3）：存着的为准，只有使用者指定或「只补身材」才改 */
const REGISTRY_KEPT_BODY_FIELDS = Object.freeze(['physique', 'frame', 'muscle']);

/**
 * 身材的合并：使用者指定的 > 模型给的 > 原值或预设，逐栏判断，0 是有效值。
 * 第一次注册时没给的体格照男女体格补预设，母体倾向与胸臀增长倾向抽一次；已注册过的保留原值。
 */
function resolveRegistryBodyFields(sanitizedBase = {}, currentBase = {}, isFirstRegistration = false, random = Math.random, { beast = false, fixed = {}, keep = !isFirstRegistration } = {}) {
  // 非人形没有胸臀可言：没给就不长（增长倾向 0），只抽母体倾向
  const sampled = isFirstRegistration ? { ...sampleBodyTraits(random), ...(beast ? { bustGain: 0, hipGain: 0 } : {}) } : null;
  const pickField = (key) => {
    if (fixed[key] !== undefined) return fixed[key];
    if (keep && REGISTRY_KEPT_BODY_FIELDS.includes(key) && currentBase[key] !== undefined) return currentBase[key];
    if (sanitizedBase[key] !== undefined) return sanitizedBase[key];
    return undefined;
  };
  const physique = pickField('physique') ?? (isFirstRegistration ? 'female' : normalizePhysique(currentBase.physique) || 'female');
  const next = { physique };
  for (const [key] of REGISTRY_BODY_FIELDS) {
    const value = pickField(key);
    if (value !== undefined) next[key] = value;
    else if (sampled && REGISTRY_BODY_TRAITS.includes(key)) next[key] = sampled[key];
    else if (isFirstRegistration && BODY_VALUE_FIELDS.includes(key)) next[key] = PHYSIQUE_DEFAULTS[physique][key];
    else if (currentBase[key] !== undefined) next[key] = currentBase[key];
  }
  return next;
}

/** 使用者指定的体格：不合法直接报错，免得悄悄换成别的值 */
export function readBodyOverrides(source) {
  const fixed = {};
  for (const [key, value] of Object.entries(source && typeof source === 'object' ? source : {})) {
    if (value === undefined || value === null || value === '') continue;
    if (key === 'physique') {
      if (!normalizePhysique(value)) throw new Error('physique 只能是 male 或 female。');
      fixed.physique = value;
      continue;
    }
    const field = REGISTRY_BODY_FIELDS.find(([name]) => name === key);
    if (!field) continue;
    const number = typeof value === 'boolean' ? NaN : Number(value);
    if (!Number.isFinite(number) || number < field[1] || number > field[2]) throw new Error(`${key} 须为 ${field[1]}～${field[2]} 的数字。`);
    fixed[key] = number;
  }
  return fixed;
}

/** 注册时的开关：手动选择 > 这个人原本的设定 > 玩家关、NPC 开 */
function resolveRegistryMoodEnabled(chatState, name, choice, userName) {
  if (typeof choice === 'boolean') return choice;
  if (getPersonKind(chatState, name)) return getSharedProfile(chatState, name)?.psychology?.enabled === true;
  return resolveDefaultMoodEnabled(name, userName);
}

/**
 * 写入注册的心情：开关、使用者填的值，再用模型判断的值补还没有数值的轴（已知的不盖，包含 0）。
 * 关着时模型的值一律不收；使用者自己填的照存。
 */
function applyRegistryMood(chatState, name, { enabled, constant = {}, pregnancy = {} } = {}, inferred = null) {
  const kind = getPersonKind(chatState, name);
  const allowed = getConstantAxisKeys(kind);
  updatePersonProfile(chatState, name, (profile) => {
    if (typeof enabled === 'boolean') profile.psychology.enabled = enabled;
    const carrying = getOwnPregnancyKey(profile) !== '';
    const fill = (axes, keys, source, known) => Object.fromEntries(keys.map((key) => [key, readMoodValue(source?.[key])])
      .filter(([key, value]) => value !== null && value >= 0 && value <= 100 && (known?.[key] ?? null) === null).map(([key, value]) => [key, Math.round(value)]));
    const guess = profile.psychology.enabled ? inferred : null;
    const known = profile.psychology;
    const error = writeOwnMoodValues(profile, {
      constant: { ...fill(MOOD_CONSTANT_AXES, allowed, guess?.constant, known.constant), ...constant },
      pregnancy: carrying ? { ...(profile.belief?.pregnancyBelief === 'unaware' ? {} : fill(MOOD_PREGNANCY_AXES, Object.keys(MOOD_PREGNANCY_AXES), guess?.pregnancy, known.pregnancy)), ...pregnancy } : pregnancy,
    }, kind);
    if (error) throw new Error(error);
  });
}

/**
 * mood：{ enabled, constant, pregnancy, userName }；没给就只照预设决定开关，不收模型的心情值。
 * sire：这次同时登记精方身份时的精方栏位（{} 也算），没给就只看种族与外口布局。
 */
export function applyRegistryResult(chatState, result, { mood = null, bodyOverrides = {}, sire = null, allowDiary = true, useGestationModifier = true, gestationModifierMultiplier = null, gestationTargetDays = null, laborSpeedMultiplier = null, needSpeedMultiplier = null, initialCognitionRecords = undefined, bodySizeParents = [], random = Math.random } = {}) {
  const name = String(result?.name || '').trim();
  if (!name) throw new Error('注册结果缺少角色名称');
  const current = chatState.characters[name];
  const base = current && typeof current === 'object' ? current : createDefaultFemaleState(name);
  const sanitizedProfile = sanitizeRegistryProfile(result.profile, base.profile, Number(chatState.minutesPassed) || 0, {
    previousAge: current?.initialized ? current.profile?.base?.age : null,
    random,
  });
  const moodEnabled = resolveRegistryMoodEnabled(chatState, name, mood?.enabled, mood?.userName);
  const pureSire = getPersonKind(chatState, name) === 'sire' ? getSireRecord(chatState, name) : null;
  const fixedBody = readBodyOverrides(bodyOverrides);
  // 注册页没勾「使用妊娠变速」：模型就算写了变速也不采用，倍率会在下面重设回 1
  const targetDays = useGestationModifier ? normalizeTargetDays(gestationTargetDays) : null;
  if (!useGestationModifier) delete sanitizedProfile.bio;
  // 直接写了目标孕期天数：不看拉杆与模型的倍率，只留效果名称与说明
  else if (targetDays !== null) {
    const rawBio = result?.profile?.bio && typeof result.profile.bio === 'object' ? result.profile.bio : {};
    sanitizedProfile.bio = {
      gestationModifierMultiplier: 1,
      gestationTargetDays: targetDays,
      gestationModifierName: String(rawBio.gestationModifierName || '').trim(),
      gestationModifierDescription: String(rawBio.gestationModifierDescription || '').trim(),
    };
  }
  // 勾了而且用拉杆设定了倍率：倍率以拉杆为准，模型只负责效果名称与说明；拉到 1 就等于没有变速
  else if (gestationModifierMultiplier !== null && gestationModifierMultiplier !== undefined && Number.isFinite(Number(gestationModifierMultiplier))) {
    const multiplier = clampNumber(Number(gestationModifierMultiplier), 0, GESTATION_MODIFIER_MAX, 1);
    const rawBio = result?.profile?.bio && typeof result.profile.bio === 'object' ? result.profile.bio : {};
    if (Math.abs(multiplier - 1) <= 0.000001) delete sanitizedProfile.bio;
    else {
      sanitizedProfile.bio = {
        gestationModifierMultiplier: multiplier,
        gestationModifierName: rawBio.gestationModifierName === null ? '' : String(rawBio.gestationModifierName || '').trim(),
        gestationModifierDescription: rawBio.gestationModifierDescription === null ? '' : String(rawBio.gestationModifierDescription || '').trim(),
      };
    }
  }
  const seededRecords = initialCognitionRecords === undefined ? undefined : initializeCognitionRecords(initialCognitionRecords, Number(chatState.minutesPassed) || 0);
  const effectiveRace = sanitizedProfile.base?.race ?? base.profile.base.race;
  const ancestry = getBloodlineInfo(effectiveRace, sanitizedProfile.base?.bloodline
    ?? (effectiveRace === base.profile.base.race ? base.profile.base.bloodline : null),
    sanitizedProfile.base?.bloodlineSource ?? base.profile.base.bloodlineSource);
  const mergedRaceProfile = getMergedRacePhysiologyProfile(effectiveRace, ancestry.bloodline);
  // 胎儿会从 1 重新编号：主观胎儿（自己的与别人对她的看法）断开关联，免得对上另一胎
  if (sanitizedProfile.pregnant) for (const belief of [base.profile.belief, ...(chatState.pregnancyViews || []).filter((view) => view.subject === name).map((view) => view.belief)]) {
    for (const fetus of belief?.fetuses || []) delete fetus.embryoId;
  }
  const nextCharacter = {
    ...base,
    name,
    initialized: true,
    profile: {
      ...base.profile,
      ...sanitizedProfile,
      base: {
        ...base.profile.base,
        ...(sanitizedProfile.base || {}),
        ...ancestry,
        // 卡上没写身材时按种族（与已知父母）的体型分布抽一次；可变与依个体抽不出来，留空
        bodySize: sanitizedProfile.base?.bodySize
          ?? (effectiveRace === base.profile.base.race ? clampIndividualBodySize(base.profile.base.bodySize) : null)
          ?? sampleBodySize(getExpectedBodySize(effectiveRace, ancestry.bloodline, bodySizeParents), random),
        ...resolveRegistryBodyFields(sanitizedProfile.base || {}, base.profile.base || {}, !current?.initialized, random, { beast: mergedRaceProfile?.bodyPlan === 'beast', fixed: fixedBody }),
        vitality: getVitalityInitByLevel(sanitizedProfile.base?.vitalityLevel ?? base.profile.base.vitalityLevel),
        // 卵子品质（1.5.3）：模型照角色卡判断；没写时，第一次注册照活力等级换算，重新注册保留原本的
        ...(() => {
          const eggQuality = sanitizedProfile.base?.eggQuality
            ?? (current?.initialized && Number.isFinite(Number(base.profile.base?.eggQuality)) ? Number(base.profile.base.eggQuality) : eggQualityFromVitalityLevel(sanitizedProfile.base?.vitalityLevel ?? base.profile.base.vitalityLevel));
          return { eggQuality: normalizeEggQuality(eggQuality), cycleEggQuality: normalizeEggQuality(eggQuality), cycleLengthFactor: 1 };
        })(),
        psyStress: getPsyStressInitByLevel(sanitizedProfile.base?.psyStressLevel ?? base.profile.base.psyStressLevel),
      },
      pregnant: {
        ...base.profile.pregnant,
        ...(sanitizedProfile.pregnant || {}),
        // 注册会从 1 重新编胎儿号，旧的发动体质可能刚好对上同一个编号：这次妊娠重抽
        ...(sanitizedProfile.pregnant ? { termReadiness: undefined, noticeSample: undefined, experienceBeforePregnancy: undefined } : {}),
      },
      experience: {
        ...base.profile.experience,
        ...resolveRegisteredExperience(sanitizedProfile, base.profile, chatState, Boolean(current?.initialized)),
      },
      cognitionRecords: seededRecords ?? base.profile.cognitionRecords ?? [],
      diary: (allowDiary ? sanitizedProfile.diary : undefined) ?? base.profile.diary,
      skills: normalizeSkillList(base.profile.skills),
      talents: normalizeTalentList(base.profile.talents),
      // 模型给的是 { 字段名: 内容 }（旧字串格式也接受），存档统一转成带 updatedAt 的阵列；重新注册以新结果取代该栏
      descriptions: {
        ...base.profile.descriptions,
        ...Object.fromEntries(Object.entries(sanitizedProfile.descriptions || {})
          .map(([field, value]) => [field, normalizeDescriptionList(value, Number(chatState.minutesPassed) || 0)])),
      },
      bio: {
        ...base.profile.bio,
        ...(mergedRaceProfile || {}),
        // 注册按角色卡重新判定特殊变速：结果里没有，就代表没有，不能沿用上一次注册留下的倍率
        ...(sanitizedProfile.bio || { gestationModifierMultiplier: 1, gestationModifierName: '', gestationModifierDescription: '' }),
      },
      metabolism: {
        ...base.profile.metabolism,
        ...(sanitizedProfile.metabolism || {}),
      },
    },
    updatedAt: Date.now(),
  };
  // 三轴变速（1.7.6）：目标天数跟着这次注册走；分娩、需求倍率没填就照原本
  if (!sanitizedProfile.bio?.gestationTargetDays) delete nextCharacter.profile.bio.gestationTargetDays;
  for (const [key, axis, value] of [['laborSpeedMultiplier', 'labor', laborSpeedMultiplier], ['needSpeedMultiplier', 'need', needSpeedMultiplier]]) {
    if (value === null || value === undefined || value === '' || !Number.isFinite(Number(value))) continue;
    const speed = clampNumber(value, 0, SPEED_AXIS_MAX[axis], 1);
    if (speed === 1) delete nextCharacter.profile.bio[key];
    else nextCharacter.profile.bio[key] = speed;
  }
  if (Array.isArray(nextCharacter.profile?.pregnant?.fetuses) && nextCharacter.profile.pregnant.fetuses.length > 0) {
    normalizeRegisteredPregnancy(nextCharacter.profile, chatState);
  }
  nextCharacter.profile.bio = {
    ...nextCharacter.profile.bio,
    // 原本就在产后恢复、重新注册后仍在产后恢复：沿用分娩当下定好的天数
    recoveryDays: base.initialized && base.profile?.base?.stage === '产后恢复' && nextCharacter.profile.base?.stage === '产后恢复'
      ? clampNumber(base.profile?.bio?.recoveryDays, 1, 9999, 56)
      : getRegisteredRecoveryDays(nextCharacter.profile),
    gestationEffectiveSpeed: getGestationEffectiveSpeed(nextCharacter.profile),
  };
  const latestSexDays = Number(nextCharacter.profile?.base?.latestSexDays);
  if (Number.isFinite(latestSexDays) && latestSexDays >= 0) {
    const cycleLength = getRegistryMenstrualCycleLength(nextCharacter.profile);
    if (latestSexDays >= cycleLength) {
      nextCharacter.profile.base.latestSexDays = -1;
    }
  }
  // 第一次注册：预设状态的月经阶段是按人类（没有乏情）抽的，要照这个角色的物种重抽，
  // 乏情占比高的物种才会照时间比例落在乏情期。重新注册已有角色就沿用原本的阶段。
  if (!current?.initialized && !sanitizedProfile.base?.stage && MENSTRUAL_STAGES.includes(String(nextCharacter.profile.base?.stage || ''))) {
    nextCharacter.profile.base.stage = '';
  }
  // 同族季节对齐（1.2.4）：主血统相同、有季节的已注册者在不在乏情、第几轮，新角色跟着对齐一次；
  // 只有阶段交给系统推导时才用得到（重新注册的角色沿用原本的阶段）
  const seasonReference = findSeasonReference(chatState, {
    race: nextCharacter.profile.base?.race,
    bloodline: nextCharacter.profile.base?.bloodline,
    excludeName: name,
  });
  const synchronized = syncCharacterStageFromProfile(nextCharacter, { seasonPhase: seasonReference ? seasonReference.phase : null });
  // 供养器官（1.7.0）：开场就怀着的胎儿照胚型补器官；同卵组照分裂树定胎盘与胎囊
  reconcileNourishment(synchronized.profile);
  chatState.characters[name] = normalizeCharacterPsychologyState(synchronized);
  // 初始契合度（1.6.2）：角色卡写明身体和谁很熟（多年夫妻、长期情人）就补上，对象不必是已建档的精方
  for (const { partner, level } of normalizeIntimacySeeds(result?.profile?.bodyFamiliarity)) {
    seedIntimacy(chatState.characters[name].profile, partner, level, { minutesPassed: Number(chatState.minutesPassed) || 0, reproductiveSettings: chatState.reproductiveSettings });
  }
  ensureNaturalNoticeSample(chatState.characters[name].profile, chatState.reproductiveSettings);
  const registeredBase = chatState.characters[name].profile.base;
  const hasPenis = result?.profile?.base?.hasPenis === true || ['penile', 'anal'].includes(registeredBase.outletLayout);
  // 已有同名精方档案时沿用其专属资料，共用资料先搬过来
  pruneFutaSireRecord(chatState, name);
  const hadSire = Boolean(getSireRecord(chatState, name));
  if (sire || (hasPenis && !hadSire)) {
    const traits = hadSire ? {} : getRaceSwordSuggestion(registeredBase.race, registeredBase.bloodline, registeredBase);
    upsertSireRecord(chatState, name, { ...traits, ...(sire || {}) }, { source: sire ? 'manual' : 'card' });
  }
  // 补登卵方（1.8.3）：是同一个人，年龄与体型也照他原本的；使用者这次指定的体格最后盖上
  if (pureSire) {
    const own = chatState.characters[name].profile;
    if (pureSire.age !== null && pureSire.age !== undefined) own.base.age = pureSire.age;
    if (pureSire.bodySize) own.base.bodySize = pureSire.bodySize;
    Object.assign(own.base, fixedBody);
    // 需求倍率也是：这次有填就照填的，没填沿用他当精方时的
    if (needSpeedMultiplier !== null && needSpeedMultiplier !== undefined && needSpeedMultiplier !== '' && Number.isFinite(Number(needSpeedMultiplier))) {
      const speed = clampNumber(needSpeedMultiplier, 0, SPEED_AXIS_MAX.need, 1);
      if (speed === 1) delete own.bio.needSpeedMultiplier;
      else own.bio.needSpeedMultiplier = speed;
    }
    if (seededRecords?.length) own.cognitionRecords = [...own.cognitionRecords, ...seededRecords.map((record, index) => ({ ...record, sequence: (own.cognitionRecords.at(-1)?.sequence || 0) + index + 1 }))];
  }
  applyRegistryMood(chatState, name, { ...(mood || {}), enabled: moodEnabled }, mood ? result?.profile?.psychology : null);
  return chatState.characters[name];
}

/** 角色腹中目前可见的胎儿：已着床、角色自己知道的（未揭晓的异期胎、孕中孕内胎不算）。fetusIndex 依这个顺序 */
function getVisibleRegistryFetuses(character) {
  const fetuses = Array.isArray(character?.profile?.pregnant?.fetuses) ? character.profile.pregnant.fetuses : [];
  return fetuses.filter((fetus) => isFetusKnownToCharacter(fetus));
}

/** 把角色目前的技能、天赋与可见胎儿的天赋写成技能页可编辑、可再写入的 JSON（技能以名称表示） */
export function buildSkillSetupEditorValue(chatState, targetName) {
  const character = readPersonCharacter(chatState, targetName);
  const catalog = normalizeSkillCatalog(chatState.skillCatalog);
  const named = (list) => (Array.isArray(list) ? list : []).map((entry) => ({
    skill: resolveSkillDefinition(catalog, entry.skillId)?.name ?? entry.skillId,
    level: entry.level,
    exp: entry.exp,
  }));
  const fetusTalents = getVisibleRegistryFetuses(character)
    .map((fetus, fetusIndex) => ({ fetusIndex, talents: named(normalizeTalentList(fetus.talents)) }))
    .filter((entry) => entry.talents.length > 0);
  return {
    skillDefinitions: [],
    initialSkills: named(character?.profile?.skills),
    initialTalents: named(character?.profile?.talents),
    ...(fetusTalents.length > 0 ? { fetusTalents } : {}),
  };
}

function sanitizeRegistrySkillInferenceResult(result) {
  if (!result || typeof result !== 'object' || Array.isArray(result)) throw new Error('技能／天赋生成结果必须是 JSON 对象');
  const fields = ['skillDefinitions', 'initialSkills', 'initialTalents', 'fetusTalents'];
  for (const field of fields) {
    if (result[field] !== undefined && !Array.isArray(result[field])) throw new Error(`${field} 必须是数组`);
  }
  return {
    skillDefinitions: Array.isArray(result.skillDefinitions) ? result.skillDefinitions : [],
    initialSkills: Array.isArray(result.initialSkills) ? result.initialSkills : [],
    initialTalents: Array.isArray(result.initialTalents) ? result.initialTalents : [],
    fetusTalents: Array.isArray(result.fetusTalents) ? result.fetusTalents : [],
  };
}

export async function runRegistrySkillInference(ctx, options = {}) {
  const settings = getEffectiveSettings(ctx, getSettings(ctx));
  if (!isSkillSystemEnabled(settings)) throw new Error('技能系统已在系统页关闭');
  const chatState = getChatState(ctx, settings);
  const requestedTargetName = String(options.targetName || '').trim();
  if (!requestedTargetName) throw new Error('技能／天赋生成需要 targetName');
  const targetName = resolvePersonName(chatState, requestedTargetName);
  if (!targetName) throw new Error(`技能／天赋生成需要已注册角色：${requestedTargetName}`);
  const skillPrompt = String(options.skillPrompt !== undefined ? options.skillPrompt : (settings.registrySkillPrompt || '')).trim();
  const payload = await buildRegistryPayload(ctx, settings, chatState, {
    ...options,
    targetName,
    customNotes: '',
    reason: 'skill_talent_inference',
    userInstruction: skillPrompt,
  });
  payload.initial_skill_prompt = skillPrompt;
  payload.skill_baseline_prompt = String(chatState.skillBaselinePrompt || '').trim();
  payload.skill_catalog = normalizeSkillCatalog(chatState.skillCatalog);
  const pureSire = getPersonKind(chatState, targetName) === 'sire';
  const current = readPersonCharacter(chatState, targetName);
  payload.existing_skill_setup = {
    skills: normalizeSkillList(current?.profile?.skills),
    talents: normalizeTalentList(current?.profile?.talents),
  };
  const inheritedTalentsLocked = Boolean(pureSire ? getSireRecord(chatState, targetName).childSource : current?.profile?.childSource);
  payload.inherited_talents_locked = inheritedTalentsLocked;
  const visibleFetuses = getVisibleRegistryFetuses(current);
  if (visibleFetuses.length > 0) {
    payload.target_fetuses = visibleFetuses.map((fetus, fetusIndex) => ({
      fetusIndex,
      gender: getDisclosedFetusSex(fetus) || null,
      race: fetus.race || null,
      fathers: fetus.fathers || null,
      fatherRace: fetus.fatherRace || null,
      embryoType: fetus.embryoType || null,
      affinity: Number.isFinite(Number(fetus.affinity)) ? Number(fetus.affinity) : 0,
      talents: normalizeTalentList(fetus.talents),
    }));
  }
  const systemPrompt = options.skillSystemPrompt
    || buildRegistrySkillSystemPrompt({
      skillPrompt,
      skillBaselinePrompt: payload.skill_baseline_prompt,
      inheritedTalentsLocked,
      // 图鉴为空＝本次是这个聊天的第一个角色，所有引用都只能来自本次 skillDefinitions
      emptyCatalog: payload.skill_catalog.length === 0,
      hasFetuses: visibleFetuses.length > 0,
      pureSire,
    });
  const result = await callOpenAICompatible(settings, payload, systemPrompt, { flow: 'skill' });
  return sanitizeRegistrySkillInferenceResult(result);
}

/**
 * 把模型给的初始技能／天赋对齐到技能图鉴。
 *
 * 解析不到的条目会被跳过而不是整份作废：模型很容易在 initialTalents 里引用
 * 一个没有一并写进 skillDefinitions 的技能名（注册「第一个」角色时图鉴还是空的，
 * 没有既有技能可复用，特别容易发生）。旧版任何一条解析失败就抛错，
 * 于是整组技能与天赋一起丢失——使用者看到的就是「提示技能不存在」而且天赋角标不出现。
 *
 * 跳过的条目会收集在 skipped 里，交由呼叫端提示，不静默吞掉。
 */
/**
 * body：{ hasWomb, hasSword } 时只收这个身体能有的技能（1.4.2 技能分适用身体），不合的列进 skipped；
 * 天赋不分身体。没给 body 时全收。
 */
export function normalizeInitialSkillTalentConfig(config, catalog, body = null) {
  if (!config || typeof config !== 'object' || Array.isArray(config)) return { skills: [], talents: [], skipped: [] };
  const skipped = [];
  const resolveId = (entry) => {
    const reference = entry?.skillId ?? entry?.skill ?? entry?.name;
    const definition = resolveSkillDefinition(catalog, reference);
    if (!definition) {
      skipped.push(String(reference || '(空白)'));
      return null;
    }
    return definition.id;
  };
  const mapEntries = (list) => (Array.isArray(list) ? list : [])
    .map((entry) => ({ skillId: resolveId(entry), level: entry?.level, exp: entry?.exp }))
    .filter((entry) => entry.skillId !== null);
  const fits = (entry) => {
    if (!body) return true;
    const definition = resolveSkillDefinition(catalog, entry.skillId);
    if (canBodyHaveSkill(definition, body)) return true;
    skipped.push(`${definition?.name || entry.skillId}（${SKILL_BODY_LABELS[normalizeSkillBody(definition?.body)]}）`);
    return false;
  };
  const skills = normalizeSkillList(mapEntries(config.skills).filter(fits));
  const talents = normalizeTalentList(mapEntries(config.talents));
  return { skills, talents, skipped };
}

/** 卵方角色的身体：都有子宫；同名也是精方（扶她）才有阴茎。纯精方借过来跑时 stage 是 null，没有子宫 */
function getCharacterSkillBody(chatState, name) {
  return { hasWomb: chatState?.characters?.[String(name || '').trim()]?.profile?.base?.stage !== null, hasSword: Boolean(chatState?.sires && Object.prototype.hasOwnProperty.call(chatState.sires, String(name || '').trim())) };
}

export function applyInitialSkillTalentConfig(chatState, targetName, config, report = null) {
  return runOnPerson(chatState, String(targetName || '').trim(), (state) => writeInitialSkillTalentConfig(state, targetName, config, report));
}

function writeInitialSkillTalentConfig(chatState, targetName, config, report) {
  const name = String(targetName || '').trim();
  const current = chatState.characters?.[name];
  if (!name || !current) throw new Error(`找不到已注册角色：${name || '(空白)'}`);
  const normalized = normalizeInitialSkillTalentConfig(config, chatState.skillCatalog, getCharacterSkillBody(chatState, name));
  // 解析不到的条目已被跳过，交给呼叫端提示使用者
  if (report && typeof report === 'object') report.skipped = normalized.skipped || [];
  const next = {
    ...current,
    profile: {
      ...(current.profile || {}),
      skills: normalized.skills,
      talents: normalized.talents,
    },
    updatedAt: Date.now(),
  };
  chatState.characters[name] = normalizeCharacterPsychologyState(next);
  return chatState.characters[name];
}

export function applyRegistrySkillSetup(chatState, targetName, result, report = null) {
  const name = String(targetName || '').trim();
  return runOnPerson(chatState, name, (state) => {
    // 孩子长大的精方：来源记在精方档案，继承的天赋一样锁着
    const childSource = state === chatState ? null : getSireRecord(chatState, name).childSource;
    if (childSource) state.characters[name].profile.childSource = { ...childSource };
    return writeRegistrySkillSetup(state, name, result, report);
  });
}

function writeRegistrySkillSetup(chatState, name, result, report) {
  if (!name || !chatState.characters?.[name]) throw new Error(`找不到已注册角色：${name || '(空白)'}`);
  const workingState = {
    ...chatState,
    characters: { ...(chatState.characters || {}) },
    skillCatalog: normalizeSkillCatalog(chatState.skillCatalog),
    nextSkillId: normalizeNextSkillId(chatState.skillCatalog, chatState.nextSkillId),
  };
  const definitions = result?.skillDefinitions ?? [];
  const initialSkills = result?.initialSkills ?? [];
  const initialTalents = result?.initialTalents ?? [];
  const fetusTalents = result?.fetusTalents ?? [];
  if (!Array.isArray(definitions)) throw new Error('注册结果的 skillDefinitions 必须是数组');
  if (!Array.isArray(fetusTalents)) throw new Error('注册结果的 fetusTalents 必须是数组');
  if (!Array.isArray(initialSkills)) throw new Error('注册结果的 initialSkills 必须是数组');
  if (!Array.isArray(initialTalents)) throw new Error('注册结果的 initialTalents 必须是数组');
  if (definitions.length > 20) throw new Error('单次注册最多可新增 20 项技能定义');
  for (const definition of definitions) {
    if (!definition || typeof definition !== 'object' || Array.isArray(definition)) {
      throw new Error('skillDefinitions 每一项都必须是对象');
    }
    const registered = registerSkillDefinition(
      workingState.skillCatalog,
      definition,
      workingState.nextSkillId,
    );
    if (!registered.ok) throw new Error(registered.message || '新增技能定义失败');
    workingState.skillCatalog = registered.catalog;
    workingState.nextSkillId = registered.nextSkillId;
  }
  const childSource = workingState.characters[name]?.profile?.childSource;
  const resolvedChildSource = childSource ? resolveRegistryChildSource(workingState, childSource) : null;
  const inheritedTalentSource = Array.isArray(childSource?.inheritedTalents)
    ? childSource.inheritedTalents
    : (resolvedChildSource?.child?.talents ?? workingState.characters[name]?.profile?.talents);
  const inheritedTalents = normalizeTalentList(inheritedTalentSource);
  let character = applyInitialSkillTalentConfig(workingState, name, {
    skills: initialSkills,
    talents: initialTalents,
  }, report);
  if (childSource) {
    character.profile.childSource = {
      motherName: String(childSource.motherName || '').trim(),
      childIndex: Number(childSource.childIndex),
      inheritedTalents,
    };
  }
  if (inheritedTalents.length > 0) {
    const inheritedIds = new Set(inheritedTalents.map((entry) => entry.skillId));
    character.profile.talents = normalizeTalentList([
      ...character.profile.talents.filter((entry) => !inheritedIds.has(entry.skillId)),
      ...inheritedTalents,
    ]);
    workingState.characters[name] = character;
  }

  // 胎儿天赋：只改有列出的胎儿，整份取代；解析不到的技能与对不上的胎儿编号一并回报
  if (fetusTalents.length > 0) {
    const visibleFetuses = getVisibleRegistryFetuses(character);
    const skipped = report && typeof report === 'object' && Array.isArray(report.skipped) ? report.skipped : [];
    let fetusCount = 0;
    for (const entry of fetusTalents) {
      const index = Number(entry?.fetusIndex);
      const fetus = Number.isInteger(index) ? visibleFetuses[index] : null;
      if (!fetus) {
        skipped.push(`胎儿#${entry?.fetusIndex ?? '(空白)'}`);
        continue;
      }
      const normalized = normalizeInitialSkillTalentConfig({ talents: entry?.talents }, workingState.skillCatalog);
      skipped.push(...normalized.skipped);
      fetus.talents = normalized.talents;
      fetusCount += 1;
    }
    if (report && typeof report === 'object') {
      report.skipped = skipped;
      report.fetusCount = fetusCount;
    }
  }

  chatState.skillCatalog = workingState.skillCatalog;
  chatState.nextSkillId = workingState.nextSkillId;
  chatState.characters[name] = character;
  return character;
}

/**
 * 注册孩子角色的材料（1.7.1）：这些平常不送提示词，注册时才给。
 * 每块都有上限，加上注册本来就送的聊天与世界书，不会顶到请求上限：
 * 孕期 log 1500 字、胎儿记忆最多 5 行（两池合计）、孕期日记最多 8 篇、每篇 500 字、合计 3000 字
 */
export const SOURCE_CHILD_LOG_CHARS = 1500;
export const SOURCE_CHILD_DIARY_ENTRIES = 8;
export const SOURCE_CHILD_DIARY_ENTRY_CHARS = 500;
export const SOURCE_CHILD_DIARY_TOTAL_CHARS = 3000;
const MINUTES_PER_YEAR = 365 * 1440;

function clipSourceText(value, max) {
  const text = String(value ?? '').trim();
  if (!text) return null;
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

/**
 * 怀这个孩子期间母亲写的日记：出生那天照出生孕周回推到受孕（孕周是有效孕龄，孕速不同的种族只是近似）。
 * 出生时刻照孩子年龄回推（年龄随故事时间推进）；注册时就带着年龄、不是在故事里出生的孩子撈不到。
 * 篇数超过上限就头、中、尾平均取
 */
export function pickPregnancyDiary(chatState, motherName, child) {
  const diary = chatState?.characters?.[motherName]?.profile?.diary;
  if (!Array.isArray(diary) || !diary.length || !child) return [];
  const now = Math.max(0, Number(chatState?.minutesPassed) || 0);
  const age = Number(child.age ?? NaN);
  if (!Number.isFinite(age) || age < 0) return [];
  const bornAt = now - age * MINUTES_PER_YEAR;
  if (bornAt < 0) return [];
  const gestation = Number(child.birth?.gestationDays);
  if (!Number.isFinite(gestation) || gestation <= 0) return [];
  const startAt = bornAt - gestation * 1440;
  const first = Math.floor(Math.max(0, startAt) / 1440);
  const last = Math.floor(bornAt / 1440);
  const within = diary.filter((entry) => Number(entry?.storyDayIndex) >= first && Number(entry?.storyDayIndex) <= last && String(entry?.content || '').trim())
    .sort((a, b) => Number(a.storyDayIndex) - Number(b.storyDayIndex));
  const picked = within.length <= SOURCE_CHILD_DIARY_ENTRIES
    ? within
    : Array.from({ length: SOURCE_CHILD_DIARY_ENTRIES }, (_, i) => within[Math.round((i * (within.length - 1)) / (SOURCE_CHILD_DIARY_ENTRIES - 1))]);
  const result = [];
  let budget = SOURCE_CHILD_DIARY_TOTAL_CHARS;
  for (const entry of picked) {
    if (budget <= 0) break;
    const content = clipSourceText(entry.content, Math.min(SOURCE_CHILD_DIARY_ENTRY_CHARS, budget));
    budget -= content.length;
    result.push({ time: String(entry.dateLabel || entry.time || ''), content });
  }
  return result;
}

export function buildRegistrySourceChild(chatState, context) {
  if (!context) return null;
  return {
    mother: context.motherName,
    childIndex: context.childIndex,
    name: context.child?.name ?? null,
    fathers: context.child?.fathers ?? null,
    fatherBodySize: context.child?.fatherBodySize ?? null,
    gender: context.child?.gender ?? null,
    race: context.child?.race ?? null,
    derivedType: context.child?.derivedType ?? null,
    age: context.child?.age ?? null,
    birthWeightRatio: context.child?.birthWeightRatio ?? null,
    birthCompanionEggCount: context.child?.birthCompanionEggCount ?? null,
    birthAffinity: context.child?.birthAffinity ?? null,
    // 1.4.2：出生纪录与孕期 log，让出生背景能写进角色设定
    birth: context.child?.birth ? describeBirthRecord(context.child.birth) : null,
    prenatalLog: clipSourceText(context.child?.prenatalLog, SOURCE_CHILD_LOG_CHARS),
    // 1.7.1：以下平常不送提示词（只留姓名、种族、父亲、出生概况这些常驻），注册时才给
    ...buildSourceChildMaterials(chatState, context),
    // 父母：注册时一律参考，不管在不在场
    parents: buildSourceChildParents(chatState, context),
    talents: normalizeTalentList(context.child?.talents).map((talent) => {
      const definition = resolveSkillDefinition(chatState.skillCatalog, talent.skillId);
      return {
        ...talent,
        name: definition?.name || `未知技能 #${talent.skillId}`,
        description: definition?.description || '',
      };
    }),
  };
}

function buildSourceChildMaterials(chatState, context) {
  const child = context?.child || {};
  const children = chatState?.characters?.[context?.motherName]?.profile?.children;
  const memories = describeFetalMemories(children, context?.childIndex).slice(0, 5);
  const diary = pickPregnancyDiary(chatState, context?.motherName, child);
  const host = child.nestedInChildId && Array.isArray(children) ? children.find((other) => other?.id === child.nestedInChildId) : null;
  const pick = (key) => (child[key] === undefined || child[key] === null ? {} : { [key]: child[key] });
  return {
    ...pick('birthWeightRatio'),
    ...pick('fatherRace'),
    ...pick('fatherBloodline'),
    ...pick('fatherDerivedType'),
    ...pick('chimera'),
    ...pick('tags'),
    ...pick('identicalGroup'),
    ...(child.ovumFusion ? { ovumFusion: true } : {}),
    ...(child.paternalTie ? { paternalTie: true } : {}),
    ...(host ? { nestedInSibling: String(host.name || host.registeredAs || '同胎的手足') } : {}),
    ...(memories.length ? { fetalMemories: memories } : {}),
    ...(diary.length ? { pregnancyDiary: diary } : {}),
  };
}

export function resolveRegistryChildSource(chatState, source = {}) {
  const motherName = String(source?.motherName || '').trim();
  const childIndex = Number(source?.childIndex);
  if (!motherName || !Number.isInteger(childIndex) || childIndex < 0) return null;
  const mother = chatState?.characters?.[motherName];
  const children = Array.isArray(mother?.profile?.children) ? mother.profile.children : [];
  const child = children[childIndex];
  return child && typeof child === 'object' ? { motherName, childIndex, mother, child } : null;
}

/**
 * 孩子注册成精方（1.4.2）：精方档案的种族、血统、衍生、天赋照孩子，孩子记下「已注册为」。
 * 体型、品质、剑这些成年后的资料由注册模型与表单决定，不从孩子带。回传精方档案或 null。
 */
/** 一位亲属给注册模型看的摘要：种族、年龄、外貌描述、天赋名 */
function describeRegistryRelative(chatState, name, { race = null, bloodline = null, bodySize = null } = {}) {
  const key = String(name || '').trim();
  const character = key ? chatState?.characters?.[key] : null;
  const sire = key ? getSireRecord(chatState, key) : null;
  const talentNames = (list) => normalizeTalentList(list).filter((talent) => talent.level !== 0)
    .map((talent) => `${resolveSkillDefinition(chatState?.skillCatalog, talent.skillId)?.name || `技能 #${talent.skillId}`}（${getTalentLabel(talent)}）`);
  const descriptions = (list) => Object.fromEntries((Array.isArray(list) ? list : []).filter((entry) => entry?.name && entry?.value).map((entry) => [entry.name, entry.value]));
  if (character?.profile) {
    const base = character.profile.base || {};
    return {
      name: key,
      registered: 'egg',
      race: base.race || null,
      ...(base.derivedType ? { derivedType: base.derivedType } : {}),
      age: base.age != null && Number.isFinite(Number(base.age)) ? Math.round(Number(base.age)) : null,
      ...(base.bodySize ? { bodySize: base.bodySize } : {}),
      isHere: base.isHere !== false,
      descriptions: descriptions(character.profile.descriptions?.normalDescription),
      talents: talentNames(character.profile.talents),
    };
  }
  if (sire) {
    return {
      name: key,
      registered: 'sire',
      race: sire.race || null,
      ...(sire.derivedType ? { derivedType: sire.derivedType } : {}),
      age: sire.age != null && Number.isFinite(Number(sire.age)) ? Math.round(Number(sire.age)) : null,
      ...(sire.bodySize ? { bodySize: sire.bodySize } : {}),
      isHere: sire.isHere !== false,
      descriptions: descriptions(sire.descriptions?.normalDescription),
      talents: talentNames(sire.talents),
    };
  }
  // 没注册过的父亲：只有孩子记录里留下的快照
  return key ? { name: key, registered: null, race, ...(bloodline ? { bloodline } : {}), ...(bodySize ? { bodySize } : {}) } : null;
}

/** 孩子注册时的父母：母亲是生下她的那位，父亲照孩子记录的胎父（有认定父亲时以认定为准） */
export function buildSourceChildParents(chatState, context) {
  const child = context?.child || {};
  const fatherName = String(child.selectedFather || child.fathers || '').split('×')[0].trim();
  return {
    mother: describeRegistryRelative(chatState, context?.motherName),
    father: fatherName && fatherName !== '未知'
      ? describeRegistryRelative(chatState, fatherName, { race: child.fatherRace || null, bloodline: child.fatherBloodline || null, bodySize: child.fatherBodySize || null })
      : null,
  };
}

export function applyRegistryChildToSire(chatState, sireName, source = {}) {
  const resolved = resolveRegistryChildSource(chatState, source);
  const name = String(sireName || '').trim();
  const record = chatState?.sires?.[name];
  if (!resolved || !record) return null;
  const child = resolved.child;
  record.race = String(child.race || record.race || '未知');
  Object.assign(record, getBloodlineInfo(record.race, child.bloodline, child.bloodlineSource));
  record.derivedType = child.derivedType ? String(child.derivedType) : null;
  record.talents = normalizeTalentList(child.talents);
  // 混血平手随父（1.6.4）：母亲受孕时有万族相容，孩子长大后的主血统特征照样随父
  if (child.paternalTie) record.paternalTie = true;
  else delete record.paternalTie;
  record.childSource = { motherName: resolved.motherName, childIndex: resolved.childIndex };
  child.registeredAs = name;
  if (!String(child.name || '').trim()) child.name = name;
  return record;
}

export function applyRegistryChildInheritance(chatState, targetName, source = {}) {
  const resolved = resolveRegistryChildSource(chatState, source);
  const name = String(targetName || '').trim();
  const character = chatState?.characters?.[name];
  if (!resolved) throw new Error('找不到选择的孩子来源。');
  if (!character?.profile) throw new Error(`找不到已注册角色：${name || '(空白)'}`);
  character.profile.base = character.profile.base && typeof character.profile.base === 'object' ? character.profile.base : {};
  character.profile.base.race = String(resolved.child.race || '未知');
  Object.assign(character.profile.base, getBloodlineInfo(character.profile.base.race, resolved.child.bloodline, resolved.child.bloodlineSource));
  // 混血平手随父（1.6.4）：母亲受孕时有万族相容，孩子长大后的主血统特征照样随父
  if (resolved.child.paternalTie) character.profile.base.paternalTie = true;
  else delete character.profile.base.paternalTie;
  character.profile.bio = character.profile.bio && typeof character.profile.bio === 'object' ? character.profile.bio : {}; Object.assign(character.profile.bio, getMergedRacePhysiologyProfile(character.profile.base.race, character.profile.base.bloodline, character.profile.base) || {});
  if (resolved.child.derivedType) character.profile.base.derivedType = String(resolved.child.derivedType);
  else delete character.profile.base.derivedType;
  character.profile.talents = normalizeTalentList(resolved.child.talents);
  character.profile.childSource = {
    motherName: resolved.motherName,
    childIndex: resolved.childIndex,
    inheritedTalents: normalizeTalentList(resolved.child.talents),
  };
  resolved.child.registeredAs = name;
  if (!String(resolved.child.name || '').trim()) resolved.child.name = name;
  character.updatedAt = Date.now();
  return { character, source: resolved };
}

/** 从注册结果拿出一次注册附带的日记与技能（不让它们混进角色资料） */
function takeRegistryBundle(result, request) {
  const include = { includeOutfit: request.outfit, includeDiary: request.diary };
  if (!result || typeof result !== 'object' || Array.isArray(result)) return { diary: null, skillSetup: null, currentOutfit: null, ...include };
  const pick = (value) => (value && typeof value === 'object' && !Array.isArray(value) ? value : null);
  const diary = pick(result.diary);
  const skillSetup = request.skills ? pick(result.skillSetup) : null;
  // 模型偶尔会把着衣塞进 profile 里，一并取出
  const currentOutfit = pick(result.currentOutfit) || pick(result.profile?.currentOutfit);
  delete result.diary;
  delete result.skillSetup;
  delete result.currentOutfit;
  if (pick(result.profile)) delete result.profile.currentOutfit;
  return { diary, skillSetup, currentOutfit, ...include };
}

/** 附带的着衣、日记、技能：把要给模型的栏位放进 payload，回传各项要不要做与附在提示词后面的规则 */
function prepareBundleRequest(settings, chatState, bundle, payload, { pureSire = false } = {}) {
  const request = { outfit: false, skills: false, diary: false, prompt: '' };
  if (!bundle) return request;
  request.outfit = isWardrobeSystemEnabled(settings);
  request.skills = isSkillSystemEnabled(settings);
  request.diary = isDiarySystemEnabled(settings);
  if (request.outfit) payload.outfit_prompt = String(bundle.outfitPrompt || '').trim();
  if (request.skills) {
    payload.skill_baseline_prompt = String(chatState.skillBaselinePrompt || '').trim();
    payload.skill_catalog = normalizeSkillCatalog(chatState.skillCatalog);
    payload.initial_skill_prompt = String(bundle.skillPrompt || '').trim();
  }
  if (request.diary) {
    payload.diary_writing_prompt = String(bundle.diaryWritingPrompt || settings.diaryWritingPrompt || DEFAULT_DIARY_WRITING_PROMPT).trim();
    payload.requested_diary_date = String(bundle.requestedDate || '').trim() || calendarDiaryDate(chatState) || null;
  }
  if (request.outfit || request.skills || request.diary) {
    request.prompt = buildRegistryBundlePrompt({
      includeDiary: request.diary,
      includeSkills: request.skills,
      includeOutfit: request.outfit,
      outfitPrompt: payload.outfit_prompt || '',
      skillPrompt: payload.initial_skill_prompt,
      skillBaselinePrompt: payload.skill_baseline_prompt,
      emptyCatalog: !payload.skill_catalog?.length,
      requestedDate: payload.requested_diary_date || '',
      pureSire,
    });
  }
  return request;
}

const REGISTRY_WRITTEN_KEYS = Object.freeze(['characters', 'sires', 'skillCatalog', 'nextSkillId', 'pregnancyViews', 'reproductiveSettings']);

/** 注册要一次写好几处：先留一份，中途出错整批还原，不留下写到一半的人 */
function backupRegistryState(chatState) {
  const saved = REGISTRY_WRITTEN_KEYS.map((key) => [key, structuredClone(chatState[key])]);
  const snapshots = chatState.snapshots?.slice();
  return () => {
    if (snapshots) chatState.snapshots = snapshots;
    for (const [key, value] of saved) {
      if (value === undefined) delete chatState[key];
      else chatState[key] = key === 'sires' && value ? Object.assign(createEmptySires(), value) : value;
    }
  };
}

/**
 * 先把附带的新技能定义登记进工作用图鉴，再把胎儿天赋挂到这次输出的胎儿上（依输出顺序的 fetusIndex）。
 * 图鉴等注册成功后才写回；定义不合格、名称对不上、胎儿编号不存在的都跳过并回报
 */
function prepareBundleSkills(chatState, result, skillSetup, report) {
  let catalog = normalizeSkillCatalog(chatState.skillCatalog);
  let nextSkillId = normalizeNextSkillId(catalog, chatState.nextSkillId);
  report.skipped = Array.isArray(report.skipped) ? report.skipped : [];
  report.fetusCount = 0;
  if (!skillSetup) return { catalog, nextSkillId };
  const definitions = Array.isArray(skillSetup.skillDefinitions) ? skillSetup.skillDefinitions.slice(0, 20) : [];
  for (const definition of definitions) {
    const registered = registerSkillDefinition(catalog, definition && typeof definition === 'object' ? definition : {}, nextSkillId);
    if (!registered.ok) {
      report.skipped.push(`定义「${String(definition?.name || '(空白)')}」`);
      continue;
    }
    catalog = registered.catalog;
    nextSkillId = registered.nextSkillId;
  }
  const fetuses = Array.isArray(result?.profile?.pregnant?.fetuses) ? result.profile.pregnant.fetuses : [];
  for (const entry of (Array.isArray(skillSetup.fetusTalents) ? skillSetup.fetusTalents : [])) {
    const index = Number(entry?.fetusIndex);
    const fetus = Number.isInteger(index) ? fetuses[index] : null;
    if (!fetus || typeof fetus !== 'object') {
      report.skipped.push(`胎儿#${entry?.fetusIndex ?? '(空白)'}`);
      continue;
    }
    const normalized = normalizeInitialSkillTalentConfig({ talents: entry?.talents }, catalog);
    report.skipped.push(...normalized.skipped);
    fetus.talents = normalized.talents;
    report.fetusCount += 1;
  }
  return { catalog, nextSkillId };
}

/** 角色注册完成后，写入附带的起始着衣、技能／天赋与第一篇日记 */
function applyRegistryBundle(chatState, targetName, bundleOutput, workingSkills, report) {
  if (bundleOutput.includeOutfit) {
    try {
      report.outfit = bundleOutput.currentOutfit ? applyStartingOutfit(chatState, targetName, bundleOutput.currentOutfit) : null;
      if (!report.outfit) report.outfitError = '模型没有给出起始着衣';
    } catch (error) {
      report.outfitError = String(error?.message || error);
    }
  }
  chatState.skillCatalog = workingSkills.catalog;
  chatState.nextSkillId = workingSkills.nextSkillId;
  if (bundleOutput.skillSetup) {
    const skillReport = {};
    applyRegistrySkillSetup(chatState, targetName, {
      skillDefinitions: [],
      initialSkills: Array.isArray(bundleOutput.skillSetup.initialSkills) ? bundleOutput.skillSetup.initialSkills : [],
      initialTalents: Array.isArray(bundleOutput.skillSetup.initialTalents) ? bundleOutput.skillSetup.initialTalents : [],
    }, skillReport);
    report.skipped.push(...(skillReport.skipped || []));
    report.skillsWritten = true;
  }
  const diary = bundleOutput.includeDiary ? bundleOutput.diary : null;
  if (diary && String(diary.time || '').trim() && String(diary.content || '').trim()) {
    const written = runOnPerson(chatState, targetName, (state) => writeDiaryEntry(state, targetName, diary, { replaceSameDay: true }));
    if (written.applied) report.diary = { time: String(diary.time).trim(), content: String(diary.content).trim() };
    else report.diaryError = written.message;
  } else if (bundleOutput.includeDiary) {
    report.diaryError = '模型没有给出日记';
  }
}

export async function runRegistry(ctx, options = {}) {
  if (options.initialCognitionRecords !== undefined) initializeCognitionRecords(options.initialCognitionRecords);
  const settings = getEffectiveSettings(ctx, getSettings(ctx));
  let chatState = getChatState(ctx, settings);
  const chatFileAtStart = getChatFileKey(ctx);
  const targetName = resolveRegistryTargetName(ctx, options.targetName);
  // 玩家勾的特殊来历分两半：需要模型编出胎儿结构的走提示词，只需要名字的在结果回来后硬套
  const specialFetus = options.specialFetus || null;
  const baseNotes = String(options.customNotes !== undefined ? options.customNotes : (settings.registryCustomNotes || '')).trim();
  const customNotes = [baseNotes, buildSpecialFetusNotes(specialFetus)].filter(Boolean).join('\n\n');
  if (!targetName) throw new Error('runRegistry 需要 targetName');
  const requestedSource = options.sourceChild || null;
  const sourceChildContext = requestedSource ? resolveRegistryChildSource(chatState, requestedSource) : null;
  if (requestedSource && !sourceChildContext) throw new Error('找不到选择的孩子来源，请重新选择。');
  if (sourceChildContext?.child?.registeredAs) throw new Error(`这个孩子已经注册为 ${sourceChildContext.child.registeredAs}。`);
  if (sourceChildContext && chatState.characters[targetName]) throw new Error(`角色名 ${targetName} 已被使用，不能覆盖为孩子角色。`);
  const fixedChildRace = sourceChildContext
    ? `${sourceChildContext.child.derivedType ? `[${sourceChildContext.child.derivedType}]` : ''}${String(sourceChildContext.child.race || '未知')}`
    : '';
  const declaredRace = fixedChildRace || String(options.declaredRace || '').trim();
  const fixedBody = readBodyOverrides(options.bodyOverrides);
  const mood = { ...(options.mood || {}), userName: ctx?.name1 };
  const moodEnabled = resolveRegistryMoodEnabled(chatState, targetName, mood.enabled, mood.userName);
  const identity = options.identity === 'dual' || getPersonKind(chatState, targetName) === 'sire' || getPersonKind(chatState, targetName) === 'dual' ? 'dual' : 'egg';
  const payload = await buildRegistryPayload(ctx, settings, chatState, { ...options, customNotes, declaredRace, sourceChildContext });
  payload.breeding_psychology_enabled = moodEnabled;
  payload.initial_cognition_records = options.initialCognitionRecords || [];
  // 旧资料里的心情不送：开着时已知的值系统自己留着
  if (payload.existing_state?.profile?.psychology) {
    const { psychology: _psychology, ...profile } = payload.existing_state.profile;
    payload.existing_state = { ...payload.existing_state, profile };
  }
  // 一次注册：日记与技能的规则、图鉴随同这次请求送出
  const bundle = options.bundle && typeof options.bundle === 'object' ? options.bundle : null;
  const bundleRequest = prepareBundleRequest(settings, chatState, bundle, payload);
  try {
    const currentCharacterText = JSON.stringify(payload.current_character) || '';
    const characterWorldBookText = JSON.stringify(payload.character_worldbook) || '';
    const recentMessagesText = JSON.stringify(payload.recent_messages) || '';
    const payloadText = JSON.stringify(payload) || '';
    const worldbookEntries = Array.isArray(payload.character_worldbook?.entries)
      ? payload.character_worldbook.entries.length
      : (Array.isArray(payload.character_worldbook?.worldBook?.entries) ? payload.character_worldbook.worldBook.entries.length : 0);
    console.log('[BS BioTracker][registry] payload size', {
      target_character: targetName,
      current_character_chars: currentCharacterText.length,
      character_worldbook_chars: characterWorldBookText.length,
      character_worldbook_entries: worldbookEntries,
      recent_messages_chars: recentMessagesText.length,
      payload_chars: payloadText.length,
    });
  } catch (error) {
    console.warn('[BS BioTracker][registry] payload size debug failed', error);
  }
  const basePrompt = (options.systemPrompt || buildRegistrySystemPrompt(settings, { ...options, customNotes, declaredRace, payload, moodEnabled, identity }))
    // 对话历法（1.5.3）：岁数照这个世界的岁写，卡上写明生日就照填
    + (payload.calendar_note ? `

[对话历法]
- ${payload.calendar_note}
- base.age 已知时写这个世界的岁（照角色卡），未知填 null。角色卡或世界书写明生日时，base.birthday 给 { "month": 月份序号（从 1 起，照上面的历法）, "day": 日 }；没写就不要给。` : '');
  const systemPrompt = bundleRequest.prompt ? `${basePrompt}\n\n${bundleRequest.prompt}` : basePrompt;
  recordRegistryRequestDebug(systemPrompt, payload);
  let restore = null;
  try {
    const result = await callOpenAICompatible(
      settings,
      payload,
      systemPrompt,
      { flow: 'registry' },
    );
    // 等 API 的几十秒里聊天的状态物件可能被换掉（TauriTavern 的 key 从档名换成稳定 id、宿主读回存档）：
    // 结果要写进现在面板读的那一份，写进出发时拿的旧物件就等于没注册。中途切到别的聊天则不写。
    if (getChatFileKey(ctx) !== chatFileAtStart) throw new Error('注册请求期间切换了聊天，这次结果没有写入；请回到原聊天重新注册。');
    chatState = getChatState(ctx, settings);
    if (sourceChildContext?.child?.registeredAs) throw new Error(`这个孩子已经注册为 ${sourceChildContext.child.registeredAs}。`);
    if (sourceChildContext && chatState.characters[targetName]) throw new Error(`角色名 ${targetName} 已在注册请求期间被使用。`);
    if (sourceChildContext && result && typeof result === 'object' && !Array.isArray(result)) {
      result.name = targetName;
      result.profile = result.profile && typeof result.profile === 'object' && !Array.isArray(result.profile) ? result.profile : {};
      result.profile.base = result.profile.base && typeof result.profile.base === 'object' && !Array.isArray(result.profile.base) ? result.profile.base : {};
      result.profile.base.race = String(sourceChildContext.child.race || '未知');
      Object.assign(result.profile.base, getBloodlineInfo(result.profile.base.race, sourceChildContext.child.bloodline, sourceChildContext.child.bloodlineSource));
      if (sourceChildContext.child.derivedType) result.profile.base.derivedType = String(sourceChildContext.child.derivedType);
      else delete result.profile.base.derivedType;
    }
    // 使用者已经明确指定要注册谁，模型不得改名。
    // 显式比例同样由用户锁定，不能依赖模型把 1/4 再说成「混血」后丢失份额。
    const declared = parseRaceDescriptor(options.declaredRace);
    if (!sourceChildContext && declared.bloodline) {
      result.profile = result.profile && typeof result.profile === 'object' ? result.profile : {};
      result.profile.base = result.profile.base && typeof result.profile.base === 'object' ? result.profile.base : {};
      result.profile.base.race = declared.race;
      Object.assign(result.profile.base, getBloodlineInfo(declared.race, declared.bloodline, 'explicit'));
      if (declared.derivedType) result.profile.base.derivedType = declared.derivedType;
    }
    // payload 里同时有角色卡与 target_character，模型常把角色卡名当成 name 回传，
    // 于是角色被注册成卡片名而不是输入的名字（重新注册一次又「好了」，其实只是这次没抽到）。
    result.name = targetName;
    const allowDiary = isDiarySystemEnabled(settings) && isDiarySystemEnabled(getEffectiveSettings(ctx, getSettings(ctx)));
    const bundleOutput = bundle ? takeRegistryBundle(result, { ...bundleRequest, diary: allowDiary }) : null;
    const bundleReport = options.bundleReport && typeof options.bundleReport === 'object' ? options.bundleReport : {};
    // 胎儿天赋要趁胎儿还是这次输出的顺序时挂上去：注册的正规化与特殊来历可能调整胎儿阵列
    const workingSkills = bundleOutput ? prepareBundleSkills(chatState, result, bundleOutput.skillSetup, bundleReport) : null;
    applyRequestedSpecialFetus(result, specialFetus);
    // 注册页手动指定了鞘偏移就以使用者为准，盖过模型的判断
    if (options.sheathOffset !== null && options.sheathOffset !== undefined && Number.isFinite(Number(options.sheathOffset))) {
      result.profile = result.profile && typeof result.profile === 'object' ? result.profile : {};
      result.profile.base = result.profile.base && typeof result.profile.base === 'object' ? result.profile.base : {};
      result.profile.base.sheathOffset = Number(options.sheathOffset);
    }
    // 外口布局与育儿袋以注册页的手动选择为准，下游验证种族选项与孕夫布局。
    if (options.outletLayout || typeof options.pouch === 'boolean') {
      result.profile = result.profile && typeof result.profile === 'object' ? result.profile : {};
      result.profile.base = result.profile.base && typeof result.profile.base === 'object' ? result.profile.base : {};
      if (options.outletLayout) result.profile.base.outletLayout = String(options.outletLayout);
      if (typeof options.pouch === 'boolean') result.profile.base.pouch = options.pouch;
    }
    // 储精囊（1.6.3）：注册页选了就以使用者为准。有＝照种族的半衰期，种族本来不会储精就用预设 30 天；没有＝0
    if (options.spermStorage === 'on' || options.spermStorage === 'off') {
      result.profile = result.profile && typeof result.profile === 'object' ? result.profile : {};
      result.profile.base = result.profile.base && typeof result.profile.base === 'object' ? result.profile.base : {};
      const race = String(result.profile.base.race || options.declaredRace || '人类');
      const raceDays = getRaceSpermStorageDays(race, result.profile.base.bloodline ?? null, result.profile.base);
      result.profile.base.spermStorageDays = options.spermStorage === 'off' ? 0 : (raceDays > 0 ? raceDays : SPERM_STORAGE_DAYS_DEFAULT);
    }
    // 卵子品质拉杆（1.5.3）：勾了就盖过模型
    if (options.eggQuality !== null && options.eggQuality !== undefined && Number.isFinite(Number(options.eggQuality))) {
      result.profile = result.profile && typeof result.profile === 'object' ? result.profile : {};
      result.profile.base = result.profile.base && typeof result.profile.base === 'object' ? result.profile.base : {};
      result.profile.base.eggQuality = Number(options.eggQuality);
    }
    // 生日（1.5.3）：注册页手动指定（或掷出来）的盖过模型
    if (options.birthday && Number.isFinite(Number(options.birthday.month)) && Number.isFinite(Number(options.birthday.day))) {
      result.profile = result.profile && typeof result.profile === 'object' ? result.profile : {};
      result.profile.base = result.profile.base && typeof result.profile.base === 'object' ? result.profile.base : {};
      result.profile.base.birthday = { month: Number(options.birthday.month), day: Number(options.birthday.day) };
    }
    recordRegistryResultDebug(result);
    restore = backupRegistryState(chatState);
    chatState.reproductiveSettings = normalizeReproductiveSettings(settings.reproductiveSettings);
    // 只补身材：已注册的角色重新请模型照角色卡判断身材，只套用身材栏位，其他资料一概不动
    if (options.bodyOnly === true) {
      const existing = chatState.characters[targetName];
      if (!existing?.initialized) throw new Error(`「只补身材」需要已注册的角色：${targetName}`);
      const sanitizedBase = sanitizeRegistryProfile({ base: result?.profile?.base || {} }, existing.profile).base || {};
      const body = resolveRegistryBodyFields(sanitizedBase, existing.profile.base || {}, false, Math.random, { fixed: fixedBody, keep: false });
      existing.profile.base = { ...existing.profile.base, ...body };
      existing.updatedAt = Date.now();
      recordChatStateSnapshot(ctx, chatState, { reason: 'registry' });
      saveSettings(ctx);
      return existing;
    }
    let character = applyRegistryResult(chatState, result, {
      // 等回包的期间开关可能被改掉：没有手动指定时照现在的设定
      mood,
      bodyOverrides: fixedBody,
      sire: options.identity === 'dual' ? (options.sire || {}) : null,
      allowDiary,
      useGestationModifier: options.useGestationModifier === true,
      gestationModifierMultiplier: options.gestationModifierMultiplier ?? null,
      gestationTargetDays: options.gestationTargetDays ?? null,
      laborSpeedMultiplier: options.laborSpeedMultiplier ?? null,
      needSpeedMultiplier: options.needSpeedMultiplier ?? null,
      initialCognitionRecords: options.initialCognitionRecords,
      bodySizeParents: sourceChildContext ? [
        { race: sourceChildContext.child?.fatherRace, bodySize: sourceChildContext.child?.fatherBodySize },
        { race: chatState.characters[sourceChildContext.motherName]?.profile?.base?.race, bodySize: chatState.characters[sourceChildContext.motherName]?.profile?.base?.bodySize },
      ] : [],
    });
    if (sourceChildContext) character = applyRegistryChildInheritance(chatState, targetName, requestedSource).character;
    if (bundleOutput) {
      applyRegistryBundle(chatState, targetName, bundleOutput, workingSkills, bundleReport);
      character = chatState.characters[targetName];
    }
    recordChatStateSnapshot(ctx, chatState, { reason: 'registry' });
    saveSettings(ctx);
    return character;
  } catch (error) {
    restore?.();
    recordRegistryResultDebug(null, error);
    throw error;
  }
}

const SIRE_NUMBER_FIELDS = Object.freeze([['spermQuality', SPERM_QUALITY_MIN, SPERM_QUALITY_MAX], ['swordOffset', SWORD_OFFSET_MIN, SWORD_OFFSET_MAX], ['age', 0, Infinity], ['bodySize', BODY_SIZE_MIN, BODY_SIZE_MAX]]);
const SIRE_PASS_FIELDS = Object.freeze(['virginity', 'latestSexPartner', 'emotionalMates', 'marriageMates', 'descriptions', 'talents', 'skills', 'alwaysPeak', 'fetalGuard', 'isHere', ...SWORD_TRAIT_FIELDS]);

/** 精方表单里使用者明确填的栏位；没填（null、空字串）的不列，错的直接丢错 */
function readSireFields(source) {
  const input = source && typeof source === 'object' ? source : {};
  const given = (key) => input[key] !== undefined && input[key] !== null && input[key] !== '';
  const fields = {};
  for (const [key, min, max] of SIRE_NUMBER_FIELDS) {
    if (!given(key)) continue;
    const value = typeof input[key] === 'boolean' ? NaN : Number(input[key]);
    if (!Number.isFinite(value) || value < min || value > max) throw new Error(`${key} 须为 ${min}${max === Infinity ? ' 以上' : `～${max}`} 的数字。`);
    fields[key] = value;
  }
  if (typeof input.pouch === 'boolean') fields.pouch = input.pouch;
  if (given('semenVolume')) {
    if (!SEMEN_VOLUMES.includes(Number(input.semenVolume))) throw new Error(`semenVolume 只能是 ${SEMEN_VOLUMES.join('、')}。`);
    fields.semenVolume = Number(input.semenVolume);
  }
  // 初次对象的 null 是「没有过」，和没填不同
  for (const key of SIRE_PASS_FIELDS) if (given(key) || (key === 'virginity' && input[key] === null)) fields[key] = input[key];
  return fields;
}

/** 需求倍率（三种身份共用）：0 是停住、1 是照常，没填回 null */
function readNeedSpeed(value) {
  if (value === undefined || value === null || value === '') return null;
  const speed = typeof value === 'boolean' ? NaN : Number(value);
  if (!Number.isFinite(speed) || speed < 0 || speed > SPEED_AXIS_MAX.need) throw new Error(`needSpeedMultiplier 须为 0～${SPEED_AXIS_MAX.need} 的数字。`);
  return speed;
}

/** 填了才写；1 等于没有变速，不存 */
function writeNeedSpeed(chatState, name, speed) {
  if (speed === null) return;
  updatePersonProfile(chatState, name, (profile) => {
    profile.bio = { ...(profile.bio || {}), needSpeedMultiplier: speed };
    if (speed === 1) delete profile.bio.needSpeedMultiplier;
  });
}

/** 送模型之前先验证使用者填的心情，免得等完回复才发现写不进去 */
function checkRegistryMood(mood, kind) {
  const trial = { base: { stage: kind === 'sire' ? '' : '孕早期' }, pregnant: { pregnancyKey: 'check' }, psychology: null };
  const error = writeOwnMoodValues(trial, { constant: mood?.constant, pregnancy: mood?.pregnancy }, kind);
  if (error) throw new Error(error);
}

/** 新建或更新纯精方。extracted 是模型整理的资料，没请模型时是 null */
function applySireRegistration(chatState, name, { race, fields, prefill, extracted, sourceChild, fixedBody, mood, bundleReport }) {
  const current = getSireRecord(chatState, name);
  const unknownFirst = current?.virginity === undefined || (current.virginity === FIRST_PARTNER_UNKNOWN && extracted?.virginity);
  const result = upsertSireRecord(chatState, name, {
    // 没指定种族的更新不动原本的种族与血统
    ...(race ? { race } : {}),
    age: extracted?.age ?? current?.age ?? prefill?.age ?? null,
    bodySize: extracted?.bodySize ?? current?.bodySize ?? prefill?.bodySize ?? null,
    spermQuality: extracted?.spermQuality ?? current?.spermQuality ?? 1,
    swordOffset: extracted?.swordOffset ?? current?.swordOffset ?? 0,
    semenVolume: extracted?.semenVolume ?? current?.semenVolume ?? 1,
    ...(current ? {} : getRaceSwordSuggestion(race || '人类')),
    ...(extracted?.sword || {}),
    isHere: extracted?.isHere ?? current?.isHere ?? true,
    ...(extracted ? {
      ...(unknownFirst ? { virginity: extracted.virginity } : {}),
      ...Object.fromEntries(['latestSexPartner', 'emotionalMates', 'marriageMates'].filter((key) => !current?.[key]).map((key) => [key, extracted[key]])),
      ...(extracted.talents ? { talents: extracted.talents } : {}),
      ...(extracted.skills ? { skills: extracted.skills } : {}),
    } : {}),
    // 模型没写出描述时保留原本的，不清空
    descriptions: extracted?.descriptions?.length ? extracted.descriptions
      : (current?.descriptions?.normalDescription || []).map((entry) => ({ name: entry.name, value: entry.value })),
    ...fields,
  });
  if (!result.applied) throw new Error(result.message);
  updatePersonProfile(chatState, name, (profile) => {
    const inferred = Object.fromEntries(['physique', ...BODY_VALUE_FIELDS].filter((key) => extracted?.[key] !== null && extracted?.[key] !== undefined).map((key) => [key, extracted[key]]));
    if (!current) inferred.physique ??= 'male';
    Object.assign(profile.base, resolveRegistryBodyFields(inferred, profile.base, !current, Math.random, { fixed: fixedBody }));
    for (const [level, value, init] of [['vitalityLevel', 'vitality', getVitalityInitByLevel], ['psyStressLevel', 'psyStress', getPsyStressInitByLevel]]) {
      if (!extracted?.[level] || extracted[level] === profile.base[level]) continue;
      profile.base[level] = extracted[level];
      profile.base[value] = init(extracted[level]);
    }
  });
  applyRegistryMood(chatState, name, mood, extracted?.mood ? { constant: extracted.mood } : null);
  // 初始契合度（1.6.2）：设定写明和已注册卵方有长期的性关系，就补在那位卵方身上（对象是这个精方）
  for (const { partner: female, level } of extracted?.bodyFamiliarity || []) {
    const profile = Object.hasOwn(chatState.characters, female) ? chatState.characters[female].profile : null;
    if (profile) seedIntimacy(profile, name, level, { minutesPassed: Number(chatState.minutesPassed) || 0, reproductiveSettings: chatState.reproductiveSettings });
  }
  if (sourceChild && !applyRegistryChildToSire(chatState, name, sourceChild)) throw new Error('找不到选择的孩子来源，请重新选择。');
  bundleReport.skipped = [...(bundleReport.skipped || []), ...(extracted?.skippedTalents || [])];
  if (extracted?.bundle) {
    const { skillSetup } = extracted.bundle;
    const workingSkills = prepareBundleSkills(chatState, null, skillSetup ? { ...skillSetup, fetusTalents: [] } : null, bundleReport);
    applyRegistryBundle(chatState, name, extracted.bundle, workingSkills, bundleReport);
  }
}

/**
 * 以人为单位注册（1.8.3）：卵方、精方、双身份同一个入口。
 *   egg、dual：一次请求整理全部资料；已经是精方的人补登卵方，沿用原本的身体、衣柜、日记与心情
 *   needSpeedMultiplier：三种身份共用，放最外层；没填就照原本的
 *   sire：新建或更新纯精方时请模型整理一次（inferSire: false 就只照填的建档）；已注册的卵方补登精方不请模型
 * 使用者填的先验证完才送出；写入中途出错整批还原。成功回传 getPerson() 的结果。
 */
export async function runPersonRegistry(ctx, options = {}) {
  const { identity } = options;
  if (!['egg', 'sire', 'dual'].includes(identity)) throw new Error('identity 只能是 egg、sire 或 dual。');
  const name = resolveRegistryTargetName(ctx, options.targetName);
  if (!name) throw new Error('请先填写角色名字。');
  const settings = getEffectiveSettings(ctx, getSettings(ctx));
  let chatState = getChatState(ctx, settings);
  const chatFileAtStart = getChatFileKey(ctx);
  const existing = getPersonKind(chatState, name);
  const kind = identity === 'dual' || (existing && existing !== identity) ? 'dual' : identity;
  const fixedBody = readBodyOverrides(options.body);
  const fields = readSireFields(options.sire);
  const needSpeed = readNeedSpeed(options.needSpeedMultiplier ?? options.egg?.needSpeedMultiplier);
  const mood = options.mood || {};
  checkRegistryMood(mood, kind);

  if (identity !== 'sire') {
    const shared = Object.fromEntries(['declaredRace', 'customNotes', 'bundle', 'bundleReport'].filter((key) => options[key] !== undefined).map((key) => [key, options[key]]));
    await runRegistry(ctx, { ...(options.egg || {}), ...shared, needSpeedMultiplier: needSpeed, targetName: name, identity, bodyOverrides: fixedBody, mood, sire: fields });
    return getPerson(getChatState(ctx, settings), name);
  }

  const source = options.sire || {};
  const isEgg = existing === 'egg' || existing === 'dual';
  const sourceChild = source.sourceChild || null;
  if (sourceChild && isEgg) throw new Error(`${name} 已注册为卵方，不能再改成孩子来源。`);
  const checkChild = () => {
    if (!sourceChild) return;
    const child = resolveRegistryChildSource(chatState, sourceChild)?.child;
    if (!child) throw new Error('找不到选择的孩子来源，请重新选择。');
    if (child.registeredAs) throw new Error(`这个孩子已经注册为 ${child.registeredAs}。`);
  };
  checkChild();
  const race = String(options.declaredRace || '').trim();
  const extracted = isEgg || options.inferSire === false ? null : await runRegistrySireExtraction(ctx, {
    targetName: name,
    declaredRace: race || getSireRecord(chatState, name)?.race,
    userInstruction: options.customNotes,
    prefill: source.prefill || null,
    sourceChild,
    birthday: source.birthday,
    mood,
    bundle: options.bundle,
  });
  if (getChatFileKey(ctx) !== chatFileAtStart) throw new Error('注册请求期间切换了聊天，这次结果没有写入；请回到原聊天重新注册。');
  chatState = getChatState(ctx, settings);
  if (getPersonKind(chatState, name) !== existing) throw new Error(`${name} 在注册请求期间已被注册或注销，这次结果没有写入。`);
  checkChild();
  const restore = backupRegistryState(chatState);
  try {
    // 等回复的期间日记开关可能被关掉
    if (extracted?.bundle) extracted.bundle.includeDiary &&= isDiarySystemEnabled(getEffectiveSettings(ctx, getSettings(ctx)));
    const enabled = resolveRegistryMoodEnabled(chatState, name, mood.enabled, ctx?.name1);
    if (isEgg) {
      const base = chatState.characters[name].profile.base;
      const traits = existing === 'dual' ? {} : getRaceSwordSuggestion(base.race || '人类', base.bloodline || null, base);
      const result = upsertSireRecord(chatState, name, { ...traits, ...fields });
      if (!result.applied) throw new Error(result.message);
      updatePersonProfile(chatState, name, (profile) => Object.assign(profile.base, fixedBody));
      applyRegistryMood(chatState, name, { ...mood, enabled });
    } else {
      const bundleReport = options.bundleReport && typeof options.bundleReport === 'object' ? options.bundleReport : {};
      applySireRegistration(chatState, name, { race: race || (existing ? '' : '人类'), fields, prefill: source.prefill, extracted, sourceChild, fixedBody, mood: { ...mood, enabled }, bundleReport });
    }
    writeNeedSpeed(chatState, name, needSpeed);
    recordChatStateSnapshot(ctx, chatState, { reason: 'registry' });
    saveSettings(ctx);
  } catch (error) {
    restore();
    throw error;
  }
  return getPerson(chatState, name);
}

/**
 * 从角色卡拟定对话历法（1.5.2）：照角色卡、世界书与最近对话拟出历法、季节、开始日期与繁殖季，
 * 设定没写的自行补完。只回传草稿，由画面填进表单给使用者改，不直接保存。
 * breedingRaces：[{ race, dormancyDays, seasonCycles, seasonDays }]（有乏情期、可以定繁殖季的物种）
 */
export async function runCalendarInference(ctx, options = {}) {
  const settings = getEffectiveSettings(ctx, getSettings(ctx));
  const chatState = getChatState(ctx, settings);
  const card = getCharacterCard(ctx);
  const payload = await buildRegistryPayload(ctx, settings, chatState, {
    targetName: String(card?.name || '').trim() || '历法',
    reason: 'calendar_inference',
    customNotes: '',
    userInstruction: String(options.userInstruction || '').trim(),
  });
  payload.existing_state = null;
  payload.story_days_passed = Math.floor((Number(chatState.minutesPassed) || 0) / 1440);
  payload.existing_calendar = options.existingCalendar || null;
  payload.breeding_races = Array.isArray(options.breedingRaces) ? options.breedingRaces : [];
  payload.peak_derived_types = Array.isArray(options.peakTypes) ? options.peakTypes : [];
  payload.diapause_races = Array.isArray(options.diapauseRaces) ? options.diapauseRaces : [];
  payload.world_baseline_prompt = String(settings.worldBaselinePrompt || '').trim() || null;
  const systemPrompt = [
    '你是 AIRP 世界设定整理者，替这个故事拟定对话历法。依据：角色卡、世界书、世界基准、最近对话。',
    '- user_instruction 是使用者的补充规矩（可能是空的）：有写就照它，优先于设定的补完与下面的预设做法；与角色卡明文冲突时照使用者。',
    '- 设定写明的照写（月名、每月天数、纪年、星期、季节、故事日期）；没写的照世界观自行补完，合理、好用即可，不要留空。',
    '- 现代或现实背景用公历（mode "gregorian"，不必写 months）；架空世界用自订历（mode "custom"，1～24 个月、每月 1～999 天）。',
    '- weekdays 是星期名称（自订历用；不分周给 []）；公历不必写。',
    '- seasons 是每年固定的季节：[{ "name", "month", "day", "heat" }]，heat 是这一季的冷热 "cool"（冷）、"mild"（适中）、"hot"（热），照当地气候判断，不靠季名猜；month 从 1 起算，季数照世界观（可以 2～8 季，不一定四季）；季节不规律、没有季节的世界给 []。',
    '- 开始日期：设定写明故事开始的日期就给 anchor "start" 与那天；对话已经进行（story_days_passed > 0）且对话里看得出今天是哪天，给 anchor "now" 与今天的日期；都没有就自己定一个合理的开始日，anchor "start"。',
    '- breedingSeasons：只能用 breeding_races 里的物种（这些物种有乏情期，每年发情一季；nature 是这族的短叙述，seasonDays 是季内大约几天）。每一族都要给，照这族的天性与栖地各自挑：设定写了何时发情照写；寒地、冰雪系偏冬末或早春，植物、花妖系随花期，喜热、火系、沙漠系偏夏，靠秋收、迁徙、储粮的偏秋，夜行或月相相关的可挑特定日子，水族随雨季或汛期。不要整批放同一季，同季的也可以错开日子（给 { "month", "day" }）。有季节就优先给 { "season": "季名" } 或季内的月日。',
    '- diapauseWakes：只能用 diapause_races 里的种族（这些精方留下的胚胎会先睡、到某个时节才醒来着床；nature 是这族的短叙述）。每一族都给，照天性挑：冬眠、寒地系挑春天或回暖时，孢子、种子、菌类挑雨季或湿润的季节，沙漠系挑雨季，水族随汛期；格式同 breedingSeasons，有季节就优先给 { "season": "季名" }。diapause_races 是空的就不写。',
    '- derivedPeaks：只能用 peak_derived_types 里的衍生类型（它们有易感期、发情期这类短高峰）。设定写明它每年固定某季或某日发作才写，格式同 breedingSeasons；没写就不写（照旧约两个月一轮）。',
    '- existing_calendar 是使用者目前的历法（可能是 null），在它上面修正与补完。',
    '只输出 JSON：{"mode":"gregorian|custom","era":"纪年，可空","months":[{"name":"","days":30}],"weekdays":[],"seasons":[{"name":"","month":1,"day":1,"heat":"cool|mild|hot"}],"anchor":"start|now","start":{"year":1,"month":1,"day":1,"hour":8,"minute":0,"weekday":0},"breedingSeasons":{"种族":{"season":"季名"}},"derivedPeaks":{},"diapauseWakes":{},"notes":"一两句：哪些照设定、哪些是补的"}',
  ].join('\n');
  // 使用者的补充规矩放进系统提示词最后、单独一段：只放在 payload 里会被整份角色卡与世界书盖过（实测星期名照旧）
  const rules = String(options.userInstruction || '').trim();
  const finalPrompt = rules ? [
    systemPrompt,
    '',
    '[使用者的补充规矩——最优先，逐条照做]',
    rules,
    '- 规矩写到的项目（月数、每月天数、季节、星期名称、各族发情日……）一律照规矩，覆盖角色卡、世界书与 existing_calendar；规矩没写到的才照设定补完。',
    '- notes 逐条交代每一条规矩落实成什么（例如「星期：照规矩用北欧神名，奥丁日……」）。',
  ].join('\n') : systemPrompt;
  const result = await callOpenAICompatible(settings, payload, finalPrompt, { flow: 'registry' });
  if (!result || typeof result !== 'object') throw new Error('历法拟定没有回传 JSON');
  return result;
}

/**
 * 从角色卡拟定药物名录（1.5.3）：照角色卡、世界书与最近对话，列出这个世界有的生殖药（或法术、秘方）。
 * 只回传草稿，由画面填进表单给使用者改。allowedEffects 是这个世界能用的效果（写实世界、开关决定）。
 */
export async function runDrugCatalogInference(ctx, options = {}) {
  const settings = getEffectiveSettings(ctx, getSettings(ctx));
  const chatState = getChatState(ctx, settings);
  const card = getCharacterCard(ctx);
  const payload = await buildRegistryPayload(ctx, settings, chatState, {
    targetName: String(card?.name || '').trim() || '药物名录',
    reason: 'drug_catalog_inference',
    customNotes: '',
    userInstruction: String(options.userInstruction || '').trim(),
  });
  payload.existing_state = null;
  payload.existing_drug_catalog = Array.isArray(options.existingCatalog) ? options.existingCatalog : [];
  payload.allowed_effects = Array.isArray(options.allowedEffects) ? options.allowedEffects : [];
  payload.world_baseline_prompt = String(settings.worldBaselinePrompt || '').trim() || null;
  const lines = [
    '你是 AIRP 世界设定整理者，替这个故事拟定「生殖药物名录」：这个世界里影响生殖的药、法术或秘方。依据：角色卡、世界书、世界基准、最近对话。',
    '- 只列世界观里存在或合理的；现代背景照现实（避孕药、事后避孕药、促排卵药、调经药），奇幻背景照设定的药草、魔药、法术取名与描述。设定没写的照世界观补完，通常 3～8 种。',
    '- 每种药：name（剧情里的名字，24 字内）、description（一两句给追踪模型看的说明：是什么、怎么用、副作用或代价）、effects（一到多个效果）、days（服用一次生效几天，事后避孕这类立即生效的给 0）。',
    '- effect 只能用 payload.allowed_effects 里的：phase 切换月经阶段（要给 stage：卵泡期、排卵期、黄体期、月经期、乏情期、产后恢复、假孕期；例如催经药 stage=月经期）、emergency 事后避孕、pill 避孕药、regulate 调经、ovulation 促排卵、fertility 助孕（受孕难度降低、卵子品质提高：更容易受精、着床更稳）、twinning 促分裂（同卵多胞胎；副作用：同卵较常共胎盘、共羊膜囊）、chimera 促嵌合（副作用：胎盘容易着床偏低，低置、前置变多）、amnion 保胎（孕期中护住羊膜与胎盘、延后发动，防早产；只撑到 42 周）、ovumBond 融卵（百合妊娠：吃药的卵方射出的爱液带着她的卵，能让另一位卵方怀上两人的女儿；只在世界观有这种药或法术时才列）、abortifacient 堕胎（只对已着床的妊娠，每胎各自掷成败，失败的胎儿受伤、她多半以为流掉了；days 给 0）、induce 催产（孕晚期起，掷会不会发动，未足月就是早产；days 给 0）、gain 增重、lose 减重（日常的体重药，怀孕时照母胎分配也改胎儿的胎重；days 是疗程，常见 30）。堕胎、催产在很多世界观是禁忌或秘传，设定里没有就别补。',
    '- strength：light、normal、strong，是有效时效果多大；避孕药与事后避孕只有成败，不看 strength。一种药可以带多个效果（例如促排卵＋促嵌合）。',
    '- reliability：0～1，吃了有没有效的机率（看体质）；避孕药与事后避孕就是成功率。强效但不一定有用的药就给 strong 配低 reliability。大致都有效的可以省略。',
    '- existing_drug_catalog 是使用者目前的名录（可能是空的），在它上面修正与补完。',
    '只输出 JSON：{"drugs":[{"name":"","description":"","effects":[{"effect":"pill","strength":"normal"}],"days":30,"reliability":0.95}],"notes":"一两句：哪些照设定、哪些是补的"}',
  ];
  const rules = String(options.userInstruction || '').trim();
  const systemPrompt = rules
    ? [...lines, '', '[使用者的补充规矩——最优先，逐条照做]', rules, '- 规矩写到的一律照规矩，覆盖角色卡、世界书与目前的名录；notes 逐条交代怎么落实。'].join('\n')
    : lines.join('\n');
  const result = await callOpenAICompatible(settings, payload, systemPrompt, { flow: 'registry' });
  if (!result || typeof result !== 'object') throw new Error('药物名录拟定没有回传 JSON');
  return result;
}
