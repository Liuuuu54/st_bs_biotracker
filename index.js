import { getStageProgress, formatProgressDays, formatProgressNumber } from './scripts/stage_progress.js';
import { normalizeReproductiveSettings, COGNITION_METHODS } from './scripts/reproductive.js';
import { abortActiveApiRequests, describeHostChatConnection, fetchModelList, isApiUserAbortError, CONNECTION_SIGNAL_EVENT, getConnectionSignal } from './scripts/api.js';
import { isOwnRequest } from './scripts/own_requests.js';
import { stripBioTrackerInjection } from './scripts/variable_isolation.js';
import {
  applyInitialSkillTalentConfig,
  applyRegistrySkillSetup,
  applyStartingOutfit,
  applyWardrobePrepResult,
  buildSkillSetupEditorValue,
  resolveRegistryChildSource,
  resolveRegistryTargetName,
  runRegistry,
  runRegistryDiaryInference,
  runRegistryOutfitInference,
  runRegistrySireExtraction,
  runCalendarInference,
  runDrugCatalogInference,
  applyRegistryChildToSire,
  runRegistrySkillInference,
  runRegistryWardrobeInference,
} from './scripts/registry.js';
import {
  applyPersonPaceShared,
  bindDebugPaceSection,
  buildSharedBellyCloseupInput,
  buildSharedBodySummaryRows,
  CORE_INTEGRATION,
  getBodyBuildTextV183,
  getCharacterMetabolismImmune,
  getCharacterMoodEnabled,
  getCharacterPresence,
  getFrameLabel,
  getMuscleLabel,
  getPersonProfileShared,
  getSharedGrowthAvailability,
  listUniqueRegisteredPeople,
  normalizePhysique,
  readSharedBodyBaseline,
  readSharedDisplay,
  removePersonIdentity,
  renderDebugPaceSection,
  resolveDefaultMoodEnabled,
  resolvePersonIdentity,
  runPersonRegistryShared,
  setCharacterMetabolismImmune,
  setCharacterMoodEnabled,
  setCharacterPresence,
  writeSharedBodyBaseline,
} from './scripts/ui_v183_adapter.js';
import {
  createRegisterDraftStore,
  detectRegistrationMode,
  normalizeRegisterRole,
  normalizeRegisterTabV183,
  REGISTER_TABS_V183,
  validateAndBuildRegisterPayload,
} from './scripts/ui_v183_register.js';
import {
  MOOD_AXIS_LABELS_V183,
  renderMoodToggleRow,
  renderV183MoodTab,
} from './scripts/ui_v183_mood.js';
import {
  applyAppearanceDraftToState,
  createAppearanceDraftManager,
  formatAppearanceBodyReadout,
  renderSharedAppearanceEditorHtml,
} from './scripts/ui_v183_appearance.js';
import { describeEditGateUrlProblem, EDIT_GATE_TOPIC_LABELS, isEditGateConfigured, normalizeEditGateKeepFloors, normalizeEditGateThresholdPercent, requestEditGateDecision } from './scripts/edit_gate.js';
import {
  DERIVED_TYPE_FLUX_PROFILES,
  DERIVED_TYPE_INHERITANCE_PROFILES,
  DERIVED_TYPE_SIRE_CYCLE_PROFILES,
  DERIVED_TYPE_RACES,
  DERIVED_TYPE_INTRODUCTION_LINES,
  EMBRYO_TYPES,
  RACE_EMBRYO_TYPE_FIELD,
  RACE_GROWTH_SHAPE_FIELD,
  RACE_INHERITANCE_FIELD,
  RACE_INHERITANCE_MODES,
  RACE_INTRODUCTION_FIELD,
  RACE_DISPLAY_NAME_FIELD,
  RACE_CATALOG_SELECTION_VERSION,
  normalizeRaceCatalogSelection,
  RACE_PHYSIOLOGY_FIELDS,
  BODY_SIZE_INDIVIDUAL,
  BODY_SIZE_LEVEL_NAMES,
  BODY_SIZE_SD_MAX,
  RACE_BODY_PLANS,
  RACE_BODY_PLAN_LABELS,
  METABOLISM_TYPES,
  METABOLISM_TYPE_KEYS,
  getEmbryoTypeByRace,
  getBuiltinRacePhysiologyProfile,
  computeAutoFetalBulkRatio,
  getBuiltinRaceIntroductionLine,
  getMergedRacePhysiologyProfile,
  parseRaceDescriptor,
  getBaseDerivedTypeName,
  getBaseRaceName,
  formatBloodlineLabel,
  getDerivedTypeFluxProfile,
  getDerivedTypeDisplayName,
  getDerivedTypeInheritanceProfile,
  getDerivedTypeSireCycleProfile,
  getDerivedTypeIntroductionLine,
  getDerivedTypeMetabolismExemptions,
  getDerivedTypeOverride,
  getRaceDisplayName,
  getRaceGroupsByEmbryoType,
  getRaceIntroductionLine,
  getRacePhysiologyOverride,
  normalizeDerivedOverrideMap,
  normalizeRaceOverrideMap,
  removeDerivedOverrideEntry,
  removeRaceOverrideEntry,
  setRacePhysiologyOverrides,
  setDerivedTypeOverrides,
  ALL_BUILTIN_RACES,
  CUSTOM_RACE_FIELD,
  CUSTOM_RACE_ICON_FIELD,
  buildCustomRaceFromTemplate,
  getAllRaces,
  getCustomRaceIconRace,
  getRaceComponents,
  getRacePhysiologyProfile,
  isCustomRace,
  sanitizeRacePhysiologyProfilePatch,
  validateCustomRaceName,
  validateDerivedTypeDisplayName,
  validateRaceDisplayName,
  OUTLET_LAYOUTS,
  OUTLET_LAYOUT_LABELS,
  ANAL_BIRTH_CANAL_LAYOUTS,
  getCharacterOutletLayout,
  getRaceOutletLayout,
  getRegistryOutletOptions,
  normalizeOutletLayout,
} from './scripts/race_config.js';
import { clampIndividualBodySize, describeSheathOffset, describeSwordOffset, getAltFormBodySize, getSheathSize, getSwordSize, getUterusVolumeFactor, normalizeSheathOffset, normalizeSwordOffset, resolveBodySize } from './scripts/body_size.js';
import { normalizeDescriptionList } from './scripts/descriptions.js';
import { hasPendingHostSave, installSaveSync, settleHostSettingsSave } from './scripts/save_sync.js';
import { initializeCalculatorUi } from './scripts/calculator_ui.js'; import { lifeStageIconSvg, raceIconSvg } from './scripts/race_icons.js';
import { createRacePaletteSelection, appendRacePaletteTag, removeRacePaletteTag, equalizeRacePalette,
  setRacePalettePercent, palettePercentText, buildRacePaletteValue } from './scripts/race_palette.js';
import { createDocViewer, parseDocHref } from './scripts/doc_viewer.js';
import { openApiLogViewer, setApiLogSettingsHandler, toastApiFailure } from './scripts/api_log_view.js';
import { getApiLogCalls } from './scripts/api_log.js';
import { calculateDerivedInheritancePreview, calculateFertilizationPreview, DERIVED_INHERITANCE_THRESHOLD } from './scripts/calculator.js';
import {
  LABOR_STAGES,
  MENSTRUAL_STAGES,
  PREGNANCY_STAGES,
  PREGNANCY_STAGE_DAYS,
  GESTATION_SPEED_MAX,
  GESTATION_SPEED_MIN,
} from './scripts/stage_config.js';
import { buildMainFlowCuePrompt, buildMainFlowPrompt, resetPoller, runTracker, getPollWaitStatus } from './scripts/tracker.js';
import { buildLineageView, relatedNodeIds } from './scripts/lineage_view.js';
import { deriveFetusTags, getFetusTagLabels } from './scripts/fetus_tags.js';
import {
  canHostNestedPregnancy,
  describeBackSide,
  describeFetalPosition,
  getLibidoCap as getProfileLibidoCap,
  getPresentingAmnionDurability,
  getLaborEffort,
  getLaborEffortMode,
  getBellySize,
  getCurrentBody,
  getPresentingFetus,
  getUterinePressureCap as getProfileUterinePressureCap,
  isFetusKnownToCharacter,
  getFetusGrowthShape,
  describeBirthRecord,
  describeFrailChild,
  getAvailableNeedBoonKeys,
  listActiveSymptomBadges,
  listCouvadeBadges,
  setPregnancyBoon,
} from './scripts/tools.js';
import { isProlapseEnabled, setProlapseEnabled } from './scripts/prolapse.js';
import { isAnalProlapseEnabled, listAnalSymptomBadges, setAnalProlapseEnabled } from './scripts/anal_prolapse.js';
import { getBoonConflictKeys } from './scripts/pregnancy_boons.js';
import { renderGestationPanel, renderFluidDebug, renderAfterbirthDebug, readAfterbirthEdit, renderFetusGestationRows, renderOrganTab, buildOrganEntries, pickWombCardsTab, renderWombCardsTabs, isMilkFed } from './scripts/gestation_panel.js';
import { getFluidRoundSummary } from './scripts/tools.js';
import { applyToolCall, describeBroodCrisis, describeFetusSupply, removeReproEffects, resolvePersonNameField, syncSymptomFlavorIdentity, writeDiaryEntry } from './scripts/tools.js';
import { HOLDABLE_NEEDS, reconcileEggCare, SELF_CARE_LEVELS, getSelfCareLevel, isNeedHeld, isSpermStoreOpen, setNeedHolding } from './scripts/tools.js';
import { describeOrganForTracker, getOrganOfFetus, getSacId, reconcileNourishment } from './scripts/nourishment.js';
import { getFetusRow, hasWombSlot, reconcileWombSlots } from './scripts/womb_space.js';
import { getFetalGrowthLag, getFetalSizeTier } from './scripts/fetal_size.js';
import { describeStoredAge, getSpermStorageDays, getSpermStoreCapacity, getSpermStoreEntries } from './scripts/sperm_store.js';
import { DIAPAUSE_MODES, getRaceDiapauseMode } from './scripts/diapause.js';
import { getIntimacyLevel, getIntimacyRanking, getSheathStretch, INTIMACY_SEED_FITS, seedIntimacy } from './scripts/intimacy.js';
import { deleteLibraryEntry, importLibraryEntry, listLibraryEntries, saveEggToLibrary, saveSireToLibrary } from './scripts/character_library.js';
import { FIRST_PARTNER_UNKNOWN, describeFirstPartner, getSireExperience, LOCKED_SIRE_FIELDS, SEMEN_VOLUMES, SEMEN_VOLUME_LABELS, normalizeSemenVolume, deleteSireRecord, describeSireCondition, describeSireSword, keepLockedFields, describeSpermQuality, formatSireRaceDescriptor, getGuardingSire, getSireQualityState, getSpermCycleFactor, getSpermQualityTier, getSireRecord, normalizeSireRecord, upsertSireRecord } from './scripts/sires.js';
import { buildRaceCatalogHint, describeRaceFieldValue } from './scripts/prompts/rules.js';
import { getAllocationAlpha, getAllocationText, getBodyBaseline, getCupLabel, getHipText, hasHumanFigure, shiftCareTarget } from './scripts/maternal_body.js';
import { buildPaceView } from './scripts/pace_panel.js';
import { FETAL_EVENT_KINDS, describeFetalEventKind, describeFetalEventSummary, describePrenatalSummary, describeFetalResilience, describeCognitionSummary, getFetalHarmBreakdown, getFetalHealthRatio, getFetalHealthTier, getPrenatalCareKey, normalizeFetalEventList, PRENATAL_CARE_LEVELS } from './scripts/fetal_health.js';
import { PSY_AXIS_LABELS } from './scripts/registry_psy_config.js';
import { computeUterusLayout, getFetusSpriteSpec, getUterusGaugeColumns } from './scripts/uterus_layout.js';
import { getBodySizeSigma } from './scripts/body_size.js';
import { RACE_DIAPAUSE_FIELD, RACE_DIAPAUSE_MODES, SPERM_STORAGE_DAYS_DEFAULT, getFetalBulkRatioByRace, getRaceSpermStorageDays, getRaceSwordSuggestion } from './scripts/race_config.js';
import { FETAL_GROWTH_SHAPES, FETAL_GROWTH_SHAPE_LABELS, getDefaultFetalGrowthShape, getFetalGrowth, normalizeFetalGrowthShape } from './scripts/fetal_growth.js';
import { buildGrowthThumbSvg } from './scripts/growth_chart.js';
import { renderRaceSheetHtml, renderSheetHtml } from './scripts/encyclopedia_sheet.js';
import { createBellyAnimator } from './scripts/belly_anim.js';
import { loadBellyData } from './scripts/belly_data.js';
import { createBellyLayout } from './scripts/belly_layout.js';
import { getPouchDefault, getPouchView, hasPouch } from './scripts/belly_pouch.js';
import { BELLY_THEME_MODES, applyBellyInkBrush, compactBellyWaistRows, createBellyPainter, createBellyThemePalette, halfTint } from './scripts/belly_render.js';
import { buildBellySurfaceConfig } from './scripts/belly_surface.js';
import { describeDerivedTransform, normalizeDerivedTransformLog } from './scripts/derived_transform.js';
import { DISPLAY_NAVELS, DISPLAY_NAVEL_SIZES, DISPLAY_NIPPLE_PRESETS, DISPLAY_ANUS_SHAPES, DISPLAY_NIPPLE_SIZES, DISPLAY_SKIN_PRESETS, DISPLAY_VULVA_SCALES, DISPLAY_STRETCH_MARKS, normalizeDisplay, normalizeDisplayColor } from './scripts/display_colors.js';
import { SEASON_HEATS, averageYearDays, birthdayOf, dateAt, earthAgeForBirthday, formatBirthday, formatCalendarDate, getActiveCalendar, legalAge, minutesAtDate, nextBirthdayMinutes, monthCount, monthDays, monthName, normalizeCalendar, randomBirthday, setCalendarProvider, toLocalYears } from './scripts/calendar.js';
import { CALENDAR_STAGE_GROUPS, buildStageTimeline, stageOnDay } from './scripts/story_calendar.js';
import { getEggQualityTier } from './scripts/egg_quality.js';
import { SELF_TEST_LEVELS } from './scripts/self_test.js';
import { canPouchChild, describePouchCaregivers, describePouchProgress, listPouchedChildren } from './scripts/pouch_care.js';
import { countPouchedEggs, describeEggCare, describeEggStatus, getDisclosedFetusSex, hasEggTiming, isHatchableEgg, listRescueStates } from './scripts/egg_incubation.js';
import { DEFAULT_DRUG_CATALOG, RELIABILITY_ONLY_EFFECTS, getDrugReliability, REPRO_EFFECTS, REPRO_EFFECT_KEYS, REPRO_STRENGTHS, REPRO_STRENGTH_LABELS, SIRE_REPRO_EFFECTS, describeReproEffects, getActiveDrugCatalog, normalizeDrugCatalog, normalizeReproEffects, setDrugCatalogProvider } from './scripts/repro_effects.js';
import { WORLD_PRESETS, applyDrugCatalogPreset, applyRaceCatalogPreset, applyReproductiveSettingsPreset, getWorldPreset } from './scripts/world_presets.js';
import { getAllowedReproEffects } from './scripts/tracker.js';
import { getFetalDailyActivity } from './scripts/fetal_activity.js';
import { getPsyStressInitByLevel, listSnapshotCharacterTimeline, normalizeNarrativeDensity, normalizeNarrativeStyle } from './scripts/state.js';
import { normalizeNarrativePerspective } from './scripts/prompts/narrative_perspective.js';
import { collectCrossPersonViews, renderBeliefOverview, renderCrossPersonViewsSection, renderLastExamCard } from './scripts/cognition_view.js';
import { buildBellyCloseupState, getBellyCueAction, getBellyThrustReach, resolveBellyCuePair } from './scripts/belly_state.js';
import { createVulvaRenderer } from './scripts/vulva_render.js';
import { buildVulvaParams, buildVulvaTheme, buildWombAppearance, getHymenState, getLockKnot } from './scripts/vulva_params.js';
import { mountCervixDetail } from './scripts/cervix_detail.js';
import { createUterusRenderer, drawFetusThumb, drawGenderIcon, EMOTE_MS, getAffinityBand, getUterusPalette } from './scripts/uterus_render.js';
import { isRealisticWorld, normalizeSpecialTools } from './scripts/world_mode.js';
import { appendSkillHistory, canBodyHaveSkill, fillTrainingSkillBaseline, getTalentLabel, importSkillPresetGroup, normalizeSkillBody, normalizeSkillList, normalizeTalentList, SKILL_BODY_LABELS, removeSkillDefinition, requiredExp, resolveSkillDefinition, SKILL_MAX_LEVEL, TALENT_MAX_LEVEL, updateSkillDefinition } from './scripts/skill_config.js';
import {
  canWriteCardSettings, getCardSettings, getEffectiveSettings, getSettingSource,
  syncCardSettings, updateCardSettings, importCardSkillSeed, exportCardSkillSeed,
} from './scripts/card_settings.js';
import {
  DEFAULT_MAIN_FIT_PROFILE,
  WARDROBE_ACCESSORY_CATEGORY_LABELS,
  WARDROBE_ACCESSORY_EFFECTS,
  WARDROBE_MAIN_LEVEL_LABELS,
} from './scripts/wardrobe_config.js';
import * as toolsApi from './scripts/tools.js';
import * as eggApi from './scripts/egg_incubation.js';
import * as wardrobeApi from './scripts/wardrobe_config.js';
import {
  canLoadHostWorldInfo,
  extractDeletedChatKey,
  getHostChatCompletionSettings,
  getHostChatScope,
  getHostContext,
  getHostKind,
  getHostPreset,
  getHostPresetManager,
  getHostWorldBook,
  isHostChatStateConfirmed,
  listHostPresets,
  loadHostWorldInfo,
  registerHostExtensionMenuItem,
  replaceHostEventSubscription,
  getQueuedHostChatStateSaveCount,
} from './scripts/host.js';
import {
  applyApiProfile,
  cloneValue,
  copyCharacterChatStates,
  createEmptyChatState,
  DEFAULT_SYSTEM_PROMPT,
  deleteApiProfile,
  dropCharacterChatStates,
  findDeletedChatStateKeys,
  getApiUrlForFormat,
  GOOGLE_AI_STUDIO_BASE_URL,
  isDiarySystemEnabled,
  isSkillSystemEnabled,
  isWardrobeSystemEnabled,
  normalizeApiBaseUrl,
  normalizeApiFormat,
  normalizeReasoningEffort,
  normalizeReplyFormat,
  normalizeTemperatureMode,
  redactApiUrl,
  renameChatStateKey,
  resolveUserTemperature,
  getCharacterWorldBookName,
  getCharacterWorldBookNameViaSTscript,
  getActiveGlobalWorldBookNames,
  getCharacterAdditionalWorldBookNames,
  getGestationEffectiveSpeed,
  getGestationSpeciesSpeed,
  getChatKey,
  getChatState,
  getContextSafe,
  inheritChatStateFromMatchingChat,
  isChatStateEffectivelyEmpty,
  getResolvedCharacter,
  DEFAULT_SETTINGS,
  getSettings,
  getWorldbookEntryDisplayName,
  hydrateChatStateFromHost,
  loadCharacterAdditionalWorldBooks,
  loadGlobalWorldBook,
  MODULE_NAME,
  normalizeCharacterPsychologyState,
  recordChatStateSnapshot,
  listChatStateSnapshots,
  getSnapshotCharacter,
  getSnapshotSire,
  diffStateValues,
  resolveRegisteredCharacterName,
  sanitizeWorldbookEntryDisplayName,
  saveApiProfile,
  normalizeMainflowCopyCharLimit,
  normalizeAutoTrackEveryReplies,
  saveSettings,
  saveSettingsNow,
  refreshChatStatesFromHost,
  findStaleChatKeys,
  markChatStatesSynced,
  THEME_CONFIG,
  worldbookSelectionMatches,
  normalizeWorldbookMode,
} from './scripts/state.js';
import { createMainflowCaptureGate } from './scripts/mainflow_capture_gate.js';

const PANEL_ID = 'bs-biotracker-settings';
const MODAL_ID = 'bs-biotracker-modal';
const MENU_ITEM_ID = 'bs-biotracker-menu-item';
const MENU_API_ID = 'bs-biotracker-menu-api';
const MAINFLOW_PROMPT_KEY = `${MODULE_NAME}_mainflow`;
/** 本楼生理提示（1.6.2）：单独一段，注入在最近一则讯息之前 */
const MAINFLOW_CUE_KEY = `${MODULE_NAME}_mainflow_cues`;
const LAST_VIEW_STORAGE_KEY = `${MODULE_NAME}_last_view`;
const TRACK_SUBPAGES = ['overview', 'description', 'pregnancy', 'experience', 'diary'];
const WARDROBE_DIMENSION_LABELS = Object.freeze({ masking: '藏肚', capacity: '容身', warmth: '保暖', access: '掀解' });
const PREG_FIT_GAP_LABELS = Object.freeze({ masking: '藏肚', capacity: '合身' });
const V182_MAIN_LEVEL_LABELS = Object.freeze({
  masking: Object.freeze({ very_low: '极低', low: '低', medium: '中', high: '高' }),
  capacity: Object.freeze({ tight: '紧绷', fitted: '合身', stretch: '弹性', loose: '宽松' }),
  warmth: Object.freeze({ light: '轻薄', normal: '普通', warm: '保暖' }),
  access: Object.freeze({ hard: '难解', normal: '普通', easy: '易解' }),
});
const V182_DEFAULT_FIT_PROFILE = Object.freeze({
  masking: 'medium', capacity: 'fitted', warmth: 'normal', access: 'normal',
});
const V182_ACCESSORY_CATEGORY_LABELS = Object.freeze({
  underwear: '内衣', outerwear: '外搭', waist: '腰腹带', footwear: '鞋袜', headwear: '头饰', ornament: '饰品', other: '其他',
});
const V182_ACCESSORY_EFFECTS = Object.freeze({
  masking_up: Object.freeze({ dimension: 'masking', amount: 2, label: '藏肚上升' }),
  masking_down: Object.freeze({ dimension: 'masking', amount: -2, label: '藏肚下降' }),
  capacity_up: Object.freeze({ dimension: 'capacity', amount: 2, label: '容身上升' }),
  capacity_down: Object.freeze({ dimension: 'capacity', amount: -2, label: '容身下降' }),
  warmth_up: Object.freeze({ dimension: 'warmth', amount: 1, label: '保暖上升' }),
  warmth_down: Object.freeze({ dimension: 'warmth', amount: -1, label: '保暖下降' }),
  access_up: Object.freeze({ dimension: 'access', amount: 1, label: '掀解上升' }),
  access_down: Object.freeze({ dimension: 'access', amount: -1, label: '掀解下降' }),
});
const ENV_HEAT_LABELS = Object.freeze({ cool: '偏冷', mild: '适中', hot: '偏热' });
const ENV_HEAT_SOURCE_LABELS = Object.freeze({ override: '手动设定', season: '季节', default: '默认' });
const THERMAL_PHASE_LABELS = Object.freeze({ before: '感温尚未开始', during: '感温进行中', after: '感温已结束' });
const REPAIR_DEGREE_LABELS = Object.freeze({ slight: '轻修', significant: '中修', severe: '重修' });

function getWardrobeMainLevelLabels() {
  return wardrobeApi.WARDROBE_MAIN_LEVEL_LABELS?.warmth
    ? wardrobeApi.WARDROBE_MAIN_LEVEL_LABELS
    : V182_MAIN_LEVEL_LABELS;
}

function getWardrobeDefaultFitProfile() {
  return wardrobeApi.DEFAULT_MAIN_FIT_PROFILE?.warmth
    ? wardrobeApi.DEFAULT_MAIN_FIT_PROFILE
    : V182_DEFAULT_FIT_PROFILE;
}

function getWardrobeAccessoryCategoryLabels() {
  return wardrobeApi.WARDROBE_ACCESSORY_CATEGORY_LABELS?.waist
    ? wardrobeApi.WARDROBE_ACCESSORY_CATEGORY_LABELS
    : V182_ACCESSORY_CATEGORY_LABELS;
}

function getWardrobeAccessoryEffects() {
  return wardrobeApi.WARDROBE_ACCESSORY_EFFECTS?.warmth_up
    ? wardrobeApi.WARDROBE_ACCESSORY_EFFECTS
    : V182_ACCESSORY_EFFECTS;
}

function normalizeWardrobeCategoryKey(category) {
  const key = String(category || '').trim();
  if (key === 'support') return 'waist';
  return Object.hasOwn(getWardrobeAccessoryCategoryLabels(), key) ? key : 'other';
}

function normalizeWardrobeEffectKey(effect) {
  const key = String(effect || '').trim();
  if (key === 'convenience_up') return 'access_up';
  if (key === 'convenience_down') return 'access_down';
  return Object.hasOwn(getWardrobeAccessoryEffects(), key) ? key : '';
}

function getMainFitProfileForUi(fitProfile = {}) {
  const defaults = getWardrobeDefaultFitProfile();
  const legacyAccess = fitProfile?.convenience === 'inconvenient' ? 'hard'
    : fitProfile?.convenience === 'convenient' ? 'easy'
      : fitProfile?.convenience === 'normal' ? 'normal' : '';
  return {
    masking: String(fitProfile?.masking || defaults.masking),
    capacity: String(fitProfile?.capacity || defaults.capacity),
    warmth: String(fitProfile?.warmth || defaults.warmth),
    access: String(fitProfile?.access || legacyAccess || defaults.access),
  };
}

function runWithThermalSettlement(chatState, mutate) {
  if (typeof toolsApi.withThermalSettlement === 'function' && chatState) {
    return toolsApi.withThermalSettlement(chatState, mutate);
  }
  return mutate();
}

function getEnvHeatInfoView(chatState, name) {
  if (typeof toolsApi.getEnvHeatInfo === 'function' && chatState) {
    return toolsApi.getEnvHeatInfo(chatState, name);
  }
  // 只读回退：不自行结算，仅读取现存栏位与历法季节
  const profile = chatState?.characters?.[name]?.profile || null;
  const sire = !profile ? chatState?.sires?.[name] || null : null;
  const holder = profile || sire;
  const now = Number(chatState?.minutesPassed) || 0;
  const rawHeat = holder?.envHeat;
  const untilMinute = Number.isFinite(Number(holder?.envHeatUntilMinute)) ? Number(holder.envHeatUntilMinute) : null;
  const validOverride = ['cool', 'mild', 'hot'].includes(rawHeat) && (untilMinute === null || untilMinute > now);
  if (validOverride) return { envHeat: rawHeat, untilMinute, heat: rawHeat, source: 'override' };
  const cal = getActiveCalendar();
  const calDate = cal ? dateAt(cal, now) : null;
  const seasonHeat = calDate?.season?.heat && ['cool', 'mild', 'hot'].includes(calDate.season.heat) ? calDate.season.heat : null;
  return { envHeat: null, untilMinute: null, heat: seasonHeat || 'mild', source: seasonHeat ? 'season' : 'default' };
}

function getOutfitClimateView(chatState, name, profile = null) {
  if (typeof toolsApi.describeOutfitClimate === 'function' && chatState && name) {
    return toolsApi.describeOutfitClimate(chatState, name);
  }
  // 只读回退：直接呈现已有派生字段或基本环境来源，不另建结算规则
  const targetProfile = profile || chatState?.characters?.[name]?.profile || {};
  const outfit = targetProfile?.outfit && typeof targetProfile.outfit === 'object' ? targetProfile.outfit : {};
  const envInfo = getEnvHeatInfoView(chatState, name);
  const hasMain = outfit.mainItemId !== null && outfit.mainItemId !== undefined;
  const thermal = outfit.thermal && typeof outfit.thermal === 'object'
    ? { ...outfit.thermal, heat: outfit.thermal.heat || envInfo.heat, source: outfit.thermal.source || envInfo.source, untilMinute: outfit.thermal.untilMinute ?? envInfo.untilMinute }
    : {
      known: false,
      pendingCore: hasMain,
      heat: envInfo.heat,
      source: envInfo.source,
      untilMinute: envInfo.untilMinute,
      clothWarmth: null,
      draftPenalty: null,
      effectiveWarmth: null,
      bellyHeat: null,
      drafty: false,
      highBellyHeat: false,
    };
  const access = outfit.access && typeof outfit.access === 'object'
    ? outfit.access
    : { known: false, pendingCore: hasMain, base: null, level: null, label: hasMain ? '待核心合入' : '未知', hardToVent: false };
  return { thermal, access, envInfo };
}

function formatEnvHeatUntil(untilMinute, nowMinutes = 0) {
  const until = Number(untilMinute);
  const now = Number(nowMinutes) || 0;
  if (!Number.isFinite(until) || until <= now) return '';
  const remainHours = Math.max(1, Math.round((until - now) / 60));
  if (remainHours < 24) return `约 ${remainHours} 小时后恢复季节`;
  const days = Math.round((remainHours / 24) * 10) / 10;
  return `约 ${days} 天后恢复季节`;
}

function describeChildIncubation(incubation) {
  if (!incubation || typeof incubation !== 'object') return '';
  const parts = [];
  const caregivers = Array.isArray(incubation.caregivers) ? incubation.caregivers : [];
  for (const entry of caregivers) {
    const person = String(entry?.name || '').trim();
    if (!person) continue;
    const detail = [];
    const brood = Number(entry?.broodDays) || 0;
    const pouch = Number(entry?.pouchDays) || 0;
    if (brood > 0) detail.push(`抱孵 ${formatFixedDisplay(brood, 1)} 天`);
    if (pouch > 0) detail.push(`袋孵 ${formatFixedDisplay(pouch, 1)} 天`);
    if (detail.length > 0) parts.push(`${person}（${detail.join('、')}）`);
  }
  const hatchedBy = String(incubation.hatchedBy || '').trim();
  if (hatchedBy) parts.push(`离壳照护：${hatchedBy}`);
  if (parts.length === 0) return incubation.partial ? '自升级起统计（无抱孵／袋孵记录）' : '';
  return `${parts.join('；')}${incubation.partial ? '（自升级起统计）' : ''}`;
}
const MAX_PROGRESS_BAR_CAP = 200;
const MODAL_EDGE_GAP = 24;
const UPDATE_CUE_EVENT = 'bs-biotracker:update-cue';
const FLOATING_SPHERE_POSITION_KEY = `${MODULE_NAME}_floating_sphere_position`;
const FLOATING_SPHERE_DRAG_THRESHOLD = 8;
const FLOATING_SPHERE_LONG_PRESS_MS = 650;
const TAURI_MENU_RECOVERY_RETRY_COUNT = 40;
const TAURI_MENU_RECOVERY_OBSERVER_KEY = '__bs_biotracker_tauri_menu_recovery_observer__';
const CLOCK_RUNTIME_KEY = '__bs_biotracker_clock__';
const BOOTSTRAP_RUNTIME_KEY = '__bs_biotracker_bootstrap__';
const CHAT_CHANGED_HANDLER_KEY = '__bs_biotracker_chat_changed_handler__';
const CHAT_CREATED_HANDLER_KEY = '__bs_biotracker_chat_created_handler__';
const APP_READY_HANDLER_KEY = '__bs_biotracker_app_ready_handler__';
const CHAT_DELETED_HANDLER_KEY = '__bs_biotracker_chat_deleted_handler__';
const GROUP_CHAT_DELETED_HANDLER_KEY = '__bs_biotracker_group_chat_deleted_handler__';
const CHAT_RENAMED_HANDLER_KEY = '__bs_biotracker_chat_renamed_handler__';
const MESSAGE_SENT_HANDLER_KEY = '__bs_biotracker_message_sent_handler__';
const CHARACTER_RENAMED_HANDLER_KEY = '__bs_biotracker_character_renamed_handler__';
/** 已改名、旧聊天键还没清的角色卡：宿主切到新卡名后才清（见 copyCharacterChatStates） */
const renamedAvatars = new Set();
const GROUP_CHAT_CREATED_HANDLER_KEY = '__bs_biotracker_group_chat_created_handler__';
const SETTINGS_UPDATED_HANDLER_KEY = '__bs_biotracker_settings_updated_handler__';
const SAVE_GUARD_INSTALLED_KEY = '__bs_biotracker_save_guard_installed__';
const PENDING_CHAT_INHERIT_KEY = '__bs_biotracker_pending_chat_inherit__';
const WORLDBOOK_RELOAD_TIMER_KEY = '__bs_biotracker_worldbook_reload_timer__';
const HYDRATE_RETRY_TIMER_KEY = '__bs_biotracker_hydrate_retry_timer__';
/** sidecar 读不到时的重试节奏；宿主句柄通常在头几百毫秒内就绪 */
const HYDRATE_RETRY_DELAYS_MS = [400, 1200, 2500, 5000];
const MAINFLOW_CONTEXT_SNAPSHOT_KEY = '__bs_biotracker_mainflow_context_snapshot__';
const DEBUG_LAST_MAINFLOW_SNAPSHOT_KEY = '__bs_biotracker_debug_last_mainflow_snapshot__';
const FETCH_CAPTURE_READY_KEY = '__bs_biotracker_fetch_capture_ready__';
/**
 * 注册页正在进行中的异步操作。小手机只是隐藏弹窗而不销毁 DOM，
 * 但请求本身会跨越关闭／重开，所以进行中的状态必须记在模块层，
 * 重开时再还原按钮与提示，否则会看到空白状态并重复触发请求。
 */
const registryPendingOps = new Map();
/** 注册页最后一次初始化对应的聊天，用来区分「重开弹窗」与「换聊天」 */
let registerPageChatKey = null;
let registerManualRaceDraft = '人类';
let selectedRegisterChildSourceKey = '';
let selectedRegisterRole = 'egg';
let registerMoodManuallyToggled = false;
const registerDraftStore = createRegisterDraftStore();
let lastRegisterDraftPerson = '';
const appearanceDraftManager = createAppearanceDraftManager();
let selectedTrackSireSubpage = 'overview';
const TRACK_SIRE_SUBPAGES = Object.freeze(['overview', 'description', 'experience', 'diary']);
const selectedMoodContextByOwner = new Map();
const sireCycleDetailsOpenByOwner = new Map();
let appearancePreviewCanvas = null;
let appearancePreviewContext = null;
let appearancePreviewAnimator = null;
let appearancePreviewState = null;
let appearancePreviewPalette = null;
let appearancePreviewPaletteKey = '';
let appearancePreviewTick = 0;
let appearancePreviewBg = 0;
const ORIGINAL_FETCH_KEY = '__bs_biotracker_original_fetch__';
const MAX_MAINFLOW_SNAPSHOT_MESSAGES = 48;
const VITALITY_CAPS = { 1: 50, 2: 75, 3: 100, 4: 125, 5: 150, 6: 175, 7: 200 };
const PSY_STRESS_CAPS = { 1: 20, 2: 50, 3: 80, 4: 110, 5: 140, 6: 170, 7: 200 };

let selectedFullStateName = '';
// 扶她同名同时有卵方与精方，变量页要分得出选的是哪一份
let selectedFullStateKind = 'character';
// 从追踪页某位角色的「变量」进来时只看她一人（1.5.2）：上方不列其他角色，改成她的名字、扶她的卵方／精方切换与返回
let fullStateFocused = false;
// 变量页里的区块预设折叠；使用者展开过的记着（照区块标题），重画后照旧展开
const fullStateOpenSections = new Set();
let selectedFullStateSubpage = 'variables';
let selectedTrackName = '';
let selectedTrackSubpage = 'overview';
let selectedTrackCardIndexes = {};
// Reading position and folds are local UI state, scoped to chat and character.
const cognitionTimelineViews = new Map();
const trackContentRenderCache = new WeakMap();
let selectedWardrobeName = '';
let selectedWardrobeSubpage = 'characters';
// 备装 JSON 属于哪个角色：换人就清掉，免得把别人的备装套进来
let selectedWardrobePrepName = '';
let selectedWardrobeItemId = 0;
let selectedSkillDefinitionId = 0;
let selectedRaceEncyclopedia = '';
let selectedDerivedEncyclopedia = '';
let racePhysiologyEditorOpen = false;
let derivedTypeEditorOpen = false;
let selectedEncyclopediaSubpage = 'race';
let worldbookEntrySearch = '';
let latestWorldbookEntries = [];
let globalWorldbookEntrySearch = '';
let latestGlobalWorldbookEntries = [];
let selectedWorldbookScopeTab = 'character';
let racePaletteState = {
  targetInputId: '',
  isOpen: false,
  selectedRace: '人类',
  selectedDerivedType: '',
  derivedSubtype: '',
  subtype: '',
  raceTags: [],
  bloodline: {},
};

let debugInjectDraft = {
  owner: '',
  mode: 'normal',
  father: '',
  race: '人类',
  fetusCount: '1',
  genders: '女',
  equivalentDays: '0',
  provider: '',
  providerRace: '',
  secondaryProvider: '',
  secondaryProviderRace: '',
  returner: '',
  returnerRace: '',
  hostFetusIndex: '',
  forceIdentical: false,
  identicalSizes: '',
  identicalSplit: '',
  forceChimera: false,
};
let debugGestationModifierDraft = {
  owner: '',
  name: '',
  multiplier: '',
  description: '',
};
let debugFetalTalentDraft = {
  owner: '',
  fetusIndex: 0,
  skillId: 0,
};

// 分组跟着「当前生效」的胚型走：百科改了胚型，调色盘、百科与名录清单都要移到新组
function getRacePaletteGroups() {
  return getRaceGroupsByEmbryoType();
}
// 内置加上目前生效的自订物种；自订物种随全域与角色卡设定变动，每次重算
function getRaceEncyclopediaList() {
  return Array.from(new Set(getAllRaces())).sort((a, b) => a.localeCompare(b, 'zh-Hans-CN'));
}

/** 编辑器比对用的底：内置物种取内置值，自订物种取目前生效的完整定义 */
function getEditorBaseRaceProfile(race) {
  return getBuiltinRacePhysiologyProfile(race) || (isCustomRace(race) ? getRacePhysiologyProfile(race) : null);
}
function getRaceEncyclopediaGroups() {
  return getRacePaletteGroups().map((group) => ({
    label: group.label,
    races: Array.from(new Set(group.races)),
  })).filter((group) => group.races.length > 0);
}
const DERIVED_ENCYCLOPEDIA_LIST = Array.from(new Set(DERIVED_TYPE_RACES)).sort((a, b) => a.localeCompare(b, 'zh-Hans-CN'));
const RACE_PHYSIOLOGY_FIELD_LABELS = Object.freeze({
  menstrualLengthRatio: '经期长度倍率',
  dormancyDays: '乏情天数',
  seasonCycles: '每季轮数',
  gestationSpeciesSpeed: '妊娠速度倍率',
  birthDifficulty: '分娩难度',
  breedTolerance: '承载耐受',
  impregnationDifficulty: '受精难度',
  orgasmOvulationAmount: '额外排卵倾向',
  identicalProbability: '同卵多胎概率(%)',
  companionEggsMean: '典型伴生卵数量',
  fetalBulkRatio: '胎儿份量倍率',
  recoveryCoefficient: '产后恢复系数',
  spermStorageDays: '储精半衰期(天)',
  genderRatio: '男胎比例',
});
/** 百科编辑器每一栏底下固定显示的白话说明：影响什么、越大越怎样、人类是多少 */
const RACE_FIELD_DESCRIPTIONS = Object.freeze({
  inheritanceMode: '只有一方带核型时孩子归哪边：雄核随父方种族、雌核随母方种族；双方都一般或都带核型时混血。人类为一般。',
  embryoType: '胎儿在体内的样子：胎生、卵生（孕晚结壳）、卵胎生（体内孵卵）、胎转卵生（孕晚转成卵）、不定型。只影响之后的受孕。',
  fetalGrowthShape: '胎量（孕肚）在孕期的哪一段长得快，足月一样大；长得快的那段母体最吃力。没改过照胚型给预设。',
  menstrualLengthRatio: '活动周期的长度，人类为 1（约 28 天），越大每一期都越长。想要很久才有一次机会，改乏情天数。',
  dormancyDays: '繁殖季结束后的乏情天数，人类为 0。乏情期不排卵、不受孕，高潮也不排卵。',
  seasonCycles: '繁殖季内连续几轮周期才进乏情，人类为 1。马、鹿、猫、鸟在发情季会反复发情。',
  gestationSpeciesSpeed: '胎儿发育的快慢，人类为 1（约 280 天足月）。越大孕期越短，0.5 就是两倍长。',
  birthDifficulty: '生产有多难，人类为 1。越高产程越长越痛、越容易难产。',
  breedTolerance: '怀孕对母体的负担有多重，人类为 1。越高越轻松：饥饿、困意、泄意累积越慢，泌乳越多；越低越容易被胎儿拖垮。只影响之后注册的角色。',
  impregnationDifficulty: '受孕有多难，人类为 1。越高越难怀上；跨物种时双方难度一起算，胚型不同再加难。',
  orgasmOvulationAmount: '高潮时额外排出几颗卵（平时每周期只排 1 颗），人类为 1。越多越容易异卵多胎。',
  identicalProbability: '一颗受精卵分裂成同卵多胎的机率（%），人类为 1。',
  companionEggsMean: '每名后代旁边伴随几颗不会发育的背景卵，也就是一窝的大小，人类为 0。胎生与胎转卵生恒为 0。',
  fetalBulkRatio: '每一胎占肚子多少，标准胎为 1；只影响孕肚与子宫容量，不改胎重。留空自动：一窝越大每只越小。',
  recoveryCoefficient: '分娩或流产后多久才回到月经周期、能再怀孕，人类为 1（约 56 天）。',
  spermStorageDays: '储精囊里的精子多少天减半，0 为不能储精（人类）。鸟约一周、爬虫数月、虫后可达数年。混血看血统占比最大的一族。',
  genderRatio: '后代是雄性的百分比，人类为 50。留空是雌雄同体，-1 是无性。',
  bodySize: '常态（人态）的大小，1–7 级，人类为 4。影响体型契合、子宫容量、射精量与受精胎重。',
  bodySizeSd: '同族个体之间的高矮差异（级），人类为 0.4。',
  altFormBodySize: '变身后的大小，例如龙的真身、人鱼化出人腿；没有变化态就选「无」。',
  bodyPlan: '身体的样子与孕肚长在哪：人形、半人形（人身接兽躯或尾身）、非人形、任意。',
  metabolismType: '吃、喝、尿、便、困累积的快慢，恒温同人类。混血按血统加权；体型大的慢、小的快。',
  aquatic: '一直泡在水里的种族，渴意慢三倍多。混血看血统占比最大的那一族，平手随母。',
  solitary: '天性独来独往的种族，伴意慢三倍多。混血看血统占比最大的那一族，平手随母。',
  diapauseMode: '这族雄性留下的胚胎会不会先睡一阵子才着床（胚胎滞育），看的是父方种族。',
});

/** 编辑器栏位底下的说明与即时换算：改数值就跟着更新 */
/** 编辑器底稿的生长型：写明的照写明，没写的照胚型给预设 */
function getEditorBaseGrowthShape(profile) {
  return normalizeFetalGrowthShape(profile?.[RACE_GROWTH_SHAPE_FIELD]) || getDefaultFetalGrowthShape(profile?.[RACE_EMBRYO_TYPE_FIELD]);
}

function appendRaceFieldHelp(label, field, control, read = () => control.value, { context = () => ({}), watch = [] } = {}) {
  label.classList.add('bs-bt-race-editor-field-wide');
  const help = document.createElement('small');
  help.className = 'bs-bt-race-editor-hint';
  help.textContent = RACE_FIELD_DESCRIPTIONS[field] || '';
  const live = document.createElement('small');
  live.className = 'bs-bt-race-editor-live';
  const update = () => { live.textContent = describeRaceFieldValue(field, read(), context()); live.hidden = !live.textContent; };
  for (const node of [control, ...watch]) {
    node.addEventListener('input', update);
    node.addEventListener('change', update);
  }
  update();
  label.appendChild(live);
  label.appendChild(help);
}

const RACE_PHYSIOLOGY_FIELD_HINTS = Object.freeze({
  genderRatio: '0-100；空白=双性，-1=无性',
  companionEggsMean: '每名有效后代伴随的背景卵数；0=没有伴生卵',
  fetalBulkRatio: '空白=自动；0.05-3',
  recoveryCoefficient: '人类预设 56 天为 1；实际再依活力、经产与胎数调整',
  dormancyDays: '0=没有乏情期',
  spermStorageDays: '0=不能储精',
  seasonCycles: '整数，至少 1',
});
const EDITABLE_RACE_PHYSIOLOGY_FIELDS = RACE_PHYSIOLOGY_FIELDS;
const BODY_SIZE_VARIABLE_OPTION = 'variable';
const RACE_INTRODUCTION_LABEL = '物种短敘述';
const RACE_INHERITANCE_LABELS = Object.freeze({
  [RACE_INHERITANCE_MODES.NORMAL]: '一般',
  [RACE_INHERITANCE_MODES.PATERNAL]: '雄核',
  [RACE_INHERITANCE_MODES.MATERNAL]: '雌核',
});

function setConnectStatus(message, isError = false) {
  const el = document.getElementById('bs-bt-connect-status');
  if (!el) return;
  el.textContent = message;
  el.dataset.state = isError ? 'error' : 'normal';
}

function setRegisterStatus(message, isError = false) {
  const el = document.getElementById('bs-bt-register-status');
  if (!el) return;
  el.textContent = message;
  el.dataset.state = isError ? 'error' : 'normal';
}

/** 系统页的扩充系统总开关；关闭时对应页面、分页与追踪区块一律隐藏 */
const extensionSystems = { diary: true, wardrobe: true, skill: true };

function applyExtensionSystemVisibility(settings) {
  extensionSystems.diary = isDiarySystemEnabled(settings);
  extensionSystems.wardrobe = isWardrobeSystemEnabled(settings);
  extensionSystems.skill = isSkillSystemEnabled(settings);
  const toggle = (selector, visible) => {
    document.querySelectorAll(selector).forEach((node) => { node.hidden = !visible; });
  };
  toggle('#bs-biotracker-settings .bs-bt-home-tile[data-nav-view="wardrobe"]', extensionSystems.wardrobe);
  toggle('#bs-bt-register-tabs [data-register-tab="outfit"]', extensionSystems.wardrobe);
  toggle('#bs-bt-register-tabs [data-register-tab="diary"]', extensionSystems.diary);
  toggle('#bs-biotracker-settings .bs-bt-home-tile[data-nav-view="skill-catalog"]', extensionSystems.skill);
  toggle('#bs-bt-register-tabs [data-register-tab="skills"]', extensionSystems.skill);
  const registerTabs = document.getElementById('bs-bt-register-tabs');
  if (registerTabs) {
    const visibleTabs = registerTabs.querySelectorAll('[data-register-tab]:not([hidden])').length;
    registerTabs.style.setProperty('--bsbt-register-tab-columns', String(visibleTabs > 5 ? Math.ceil(visibleTabs / 2) : Math.max(1, visibleTabs)));
  }
  syncBundleVisibility();
  const activeTab = document.querySelector('#bs-bt-register-tabs [data-register-tab].is-active')?.getAttribute('data-register-tab');
  if (activeTab === 'outfit' || activeTab === 'skills' || activeTab === 'diary') setRegisterTab(activeTab);
  const view = document.getElementById(PANEL_ID)?.dataset.view;
  if (view === 'wardrobe' || view === 'skill-catalog') setView(view);
}

function syncBundleVisibility(mode) {
  const bundleButton = document.getElementById('bs-bt-register-run-bundle');
  // 卵方补登精方只增加身份，不会向模型请求整份资料。
  if (bundleButton && mode) bundleButton.dataset.supplement = String(mode === 'supplement-sire');
  const hasBundleParts = getRegisterBundleParts().length > 0 && bundleButton?.dataset.supplement !== 'true';
  if (bundleButton) bundleButton.hidden = !hasBundleParts;
  if (bundleButton && !bundleButton.disabled) bundleButton.textContent = REGISTRY_OP_UI.registerBundle.idleText;
  const bundleNote = document.getElementById('bs-bt-register-bundle-note');
  if (bundleNote) {
    bundleNote.hidden = !hasBundleParts;
    bundleNote.textContent = hasBundleParts ? describeRegisterBundleScope() : '';
  }
}

/** 一次注册会附带哪些子页，依系统页开关而定 */
function getRegisterBundleParts() {
  return [
    extensionSystems.wardrobe ? { label: '着衣', page: '着衣页', field: '「起始着衣细则」' } : null,
    extensionSystems.diary ? { label: '日记', page: '日记页', field: '「日记写作规则」与日期' } : null,
    extensionSystems.skill ? { label: '技能', page: '技能页', field: '「额外技能／天赋提示」' } : null,
  ].filter(Boolean);
}

function describeRegisterBundleScope() {
  return `一个请求同时生成${getRegisterBundleParts().map((part) => part.label).join('、')}，结果可到各页微调后重新写入。`;
}

/** 注册页各异步操作的按钮与状态栏绑定 */
const REGISTRY_OP_UI = {
  register: { buttonId: 'bs-bt-register-run', busyText: '注册中...', idleText: '注册当前角色', setStatus: (message, isError) => setRegisterStatus(message, isError) },
  registerBundle: { buttonId: 'bs-bt-register-run-bundle', busyText: '注册中...', get idleText() { return `一次注册（含${getRegisterBundleParts().map((part) => part.label).join('、')}）`; }, setStatus: (message, isError) => setRegisterStatus(message, isError) },
  wardrobe: { buttonId: 'bs-bt-wardrobe-prep-run', busyText: '生成中...', idleText: '生成备装', setStatus: (message, isError) => setWardrobePrepStatus(message, isError) },
  outfit: { buttonId: 'bs-bt-register-outfit-generate', busyText: '生成中...', idleText: '生成着衣', setStatus: (message, isError) => setRegisterOutfitStatus(message, isError) },
  diary: { buttonId: 'bs-bt-diary-generate', busyText: '生成中...', idleText: '生成日记', setStatus: (message, isError) => setDiaryStatus(message, isError) },
  skill: { buttonId: 'bs-bt-register-skill-generate', busyText: '生成中...', idleText: '生成技能／天赋', setStatus: (message, isError) => setRegisterSkillStatus(message, isError) },
};

/**
 * 按钮的「处理中」样子：停用并标上 aria-busy，样式据此画出进行中的纹路；
 * 给了 text 就同时换上文字
 */
function setButtonBusy(button, busy, text) {
  if (!button) return;
  button.disabled = Boolean(busy);
  if (busy) button.setAttribute('aria-busy', 'true');
  else button.removeAttribute('aria-busy');
  if (text !== undefined) button.textContent = text;
}

function isRegistryOperationPending(key) {
  return registryPendingOps.has(key);
}

function hasPendingRegistryOperations() {
  return registryPendingOps.size > 0;
}

// 各注册类流程对应的请求 flow：终止时只中断这个流程自己的请求
const REGISTRY_OP_FLOWS = Object.freeze({
  skill: ['skill'],
  wardrobe: ['wardrobe'],
  outfit: ['outfit'],
  diary: ['diary'],
  register: ['registry', 'sire'],
  registerBundle: ['registry', 'sire'],
});
const registryBusyToasts = new Map();

/**
 * 进行中的常驻提示：点一下就终止这个流程的请求。
 * tapToDismiss 关掉，免得误点只是把提示关了、请求却还在跑
 */
function showRegistryBusyToast(key, message) {
  if (registryBusyToasts.has(key)) return;
  try {
    const toast = globalThis.toastr?.info?.(`${String(message || '请求进行中…')}（点此终止）`, '[BS BioTracker]', {
      timeOut: 0,
      extendedTimeOut: 0,
      tapToDismiss: false,
      onclick: () => {
        for (const flow of REGISTRY_OP_FLOWS[key] || []) abortActiveApiRequests({ flow });
      },
    });
    if (toast) registryBusyToasts.set(key, toast);
  } catch {
    // toastr 缺失时没有常驻提示可显示
  }
}

function clearRegistryBusyToast(key) {
  const toast = registryBusyToasts.get(key);
  registryBusyToasts.delete(key);
  if (!toast) return;
  try {
    globalThis.toastr?.clear?.(toast);
  } catch {
    // 宿主已清空 toastr 时无需处理
  }
}

/** 流程失败的提示：使用者主动终止显示为警告，其余才是错误 */
function toastOperationFailure(error) {
  toastApiFailure(error, { warning: isApiUserAbortError(error) });
}

function beginRegistryOperation(key, message) {
  const ui = REGISTRY_OP_UI[key];
  registryPendingOps.set(key, String(message || ''));
  showRegistryBusyToast(key, message);
  if (!ui) return;
  setButtonBusy(document.getElementById(ui.buttonId), true, ui.busyText);
  ui.setStatus(message);
}

function endRegistryOperation(key) {
  const ui = REGISTRY_OP_UI[key];
  registryPendingOps.delete(key);
  clearRegistryBusyToast(key);
  if (!ui) return;
  setButtonBusy(document.getElementById(ui.buttonId), false, ui.idleText);
}

/** 重开小手机后把进行中的请求还原成「运行中」的样子，而不是一片空白 */
function restorePendingRegistryOperations() {
  registryPendingOps.forEach((message, key) => {
    const ui = REGISTRY_OP_UI[key];
    if (!ui) return;
    setButtonBusy(document.getElementById(ui.buttonId), true, ui.busyText);
    if (message) ui.setStatus(message);
  });
}

function resetRegisterPageState() {
  document.getElementById('bs-bt-initial-cognition-rows')?.replaceChildren();
  registerDraftStore.clearAll();
  lastRegisterDraftPerson = '';
  registerMoodManuallyToggled = false;
  selectedRegisterRole = 'egg';
  syncRegisterRoleUi();
  setRegisterTab('registry');
  setWardrobePrepStatus('备装不会改变当前穿着；丢掉衣物前可在 JSON 的 remove 里删掉不想丢的。');
  setRegisterOutfitStatus('角色必须先完成注册。写入会把这套衣物收进衣柜并设为当前穿着。');
  setDiaryStatus('角色必须已注册，且同一故事日尚未写过日记。');
  setRegisterStatus('输入名字与生殖身份后发送注册请求，完成后可在“角色追踪”与“完整变量”查看该角色状态。');
}

/**
 * 重开小手机时不再无条件清空注册页。弹窗只是被隐藏，DOM 与请求都还活着；
 * 只有换聊天才回到初始文案并隔离草稿，同聊天重开保留进行中的请求与当前草稿。
 */
function syncRegisterPageOnOpen(ctx) {
  const chatKey = getChatKey(ctx);
  const isSameChat = registerPageChatKey === chatKey;
  registerPageChatKey = chatKey;
  if (!isSameChat && !hasPendingRegistryOperations()) {
    resetRegisterPageState();
    syncRegisterModeBanner(ctx);
    return;
  }
  if (!isSameChat) {
    registerDraftStore.clearAll();
    appearanceDraftManager.clear();
  }
  restorePendingRegistryOperations();
  syncRegisterModeBanner(ctx);
}

function setRegisterTab(tab) {
  const next = normalizeRegisterTabV183(tab, extensionSystems);
  document.querySelectorAll('#bs-bt-register-tabs [data-register-tab]').forEach((node) => {
    node.classList.toggle('is-active', String(node.getAttribute('data-register-tab') || '') === next);
  });
  document.querySelectorAll('#bs-bt-view-register [data-register-page]').forEach((node) => {
    const active = String(node.getAttribute('data-register-page') || '') === next;
    node.classList.toggle('is-active', active);
    node.hidden = !active;
  });
}

function setSkillCatalogStatus(message, isError = false) {
  const node = document.getElementById('bs-bt-skill-catalog-status');
  if (!node) return;
  node.textContent = String(message || '');
  node.dataset.state = isError ? 'error' : 'normal';
}

function setSkillDetailStatus(message, isError = false) {
  const node = document.getElementById('bs-bt-skill-detail-status');
  if (!node) return;
  node.textContent = String(message || '');
  node.dataset.state = isError ? 'error' : 'normal';
}

function importSkillPreset(ctx, groupKey) {
  const settings = getSettings(ctx);
  const chatState = getChatState(ctx, settings);
  const result = importSkillPresetGroup(chatState.skillCatalog, chatState.nextSkillId, groupKey);
  chatState.skillCatalog = result.catalog;
  chatState.nextSkillId = result.nextSkillId;
  // 导入调教预设就是选了方向：基准还空着时一并补上，否则注册会照角色卡另建职业技能
  const baseline = fillTrainingSkillBaseline(chatState.skillBaselinePrompt);
  chatState.skillBaselinePrompt = baseline.baseline;
  if (result.created > 0 || baseline.filled) {
    recordChatStateSnapshot(ctx, chatState, { reason: `import_skill_preset_${groupKey}` });
    saveSettings(ctx);
    resetPoller(ctx, trackerDeps);
    updateMainFlowPrompt(ctx);
  }
  renderSkillCatalogPage(ctx);
  const imported = result.created > 0 ? `已导入 ${result.created} 项预设技能。` : '该组预设已全部存在。';
  setSkillCatalogStatus(baseline.filled ? `${imported}技能基准原本空着，已一并设为「只追踪调教类技能」，可在上方修改或清空。` : imported);
}

function setRegisterSkillStatus(message, isError = false) {
  const node = document.getElementById('bs-bt-register-skill-status');
  if (!node) return;
  node.textContent = String(message || '');
  node.dataset.state = isError ? 'error' : 'normal';
}

function getSkillDefinitionDisplay(catalog, skillId) {
  return resolveSkillDefinition(catalog, skillId) || { id: Number(skillId) || 0, name: `未知技能 #${skillId}`, description: '' };
}

function collectSkillDefinitionHolders(chatState, skillId) {
  const holders = [];
  // 双身份只读卵方的共用档案。纯精方的技能、天赋在顶层，成长记录在 profile。
  for (const [sireName, sire] of Object.entries(chatState.sires || {})) {
    if (Object.prototype.hasOwnProperty.call(chatState.characters || {}, sireName)) continue;
    for (const skill of (Array.isArray(sire?.skills) ? sire.skills : [])) {
      if (Number(skill?.skillId) === skillId) holders.push(`${sireName}（精方）：技能 Lv${skill.level}`);
    }
    for (const event of (Array.isArray(sire?.profile?.skillHistory) ? sire.profile.skillHistory : [])) {
      if (Number(event?.skillId) === skillId) holders.push(`${sireName}（精方）：技能记录 Lv${event.fromLevel}→Lv${event.toLevel}`);
    }
    for (const talent of (Array.isArray(sire?.talents) ? sire.talents : [])) {
      if (Number(talent?.skillId) === skillId) holders.push(`${sireName}（精方）：${getTalentLabel(talent)}`);
    }
  }
  for (const [characterName, character] of Object.entries(chatState.characters || {})) {
    const profile = character?.profile || {};
    for (const skill of (Array.isArray(profile.skills) ? profile.skills : [])) {
      if (Number(skill?.skillId) === skillId) holders.push(`${characterName}：技能 Lv${skill.level}`);
    }
    for (const talent of (Array.isArray(profile.talents) ? profile.talents : [])) {
      if (Number(talent?.skillId) === skillId) holders.push(`${characterName}：${getTalentLabel(talent)}`);
    }
    for (const event of (Array.isArray(profile.skillHistory) ? profile.skillHistory : [])) {
      if (Number(event?.skillId) === skillId) {
        holders.push(`${characterName}：技能 history Lv${event.fromLevel}→Lv${event.toLevel}`);
      }
    }
    for (const [index, fetus] of (Array.isArray(profile.pregnant?.fetuses) ? profile.pregnant.fetuses : []).entries()) {
      for (const talent of (Array.isArray(fetus?.talents) ? fetus.talents : [])) {
        if (Number(talent?.skillId) === skillId) holders.push(`${characterName}胎儿${index + 1}：${getTalentLabel(talent)}`);
      }
    }
    for (const [index, child] of (Array.isArray(profile.children) ? profile.children : []).entries()) {
      for (const talent of (Array.isArray(child?.talents) ? child.talents : [])) {
        if (Number(talent?.skillId) === skillId) holders.push(`${child?.name || `${characterName}的孩子${index + 1}`}：${getTalentLabel(talent)}`);
      }
    }
  }
  return holders;
}

function deleteSkillDefinitionFromCatalog(ctx, skillId) {
  const settings = getSettings(ctx);
  const chatState = getChatState(ctx, settings);
  const definition = resolveSkillDefinition(chatState.skillCatalog, skillId);
  if (!definition) {
    setSkillCatalogStatus('找不到要删除的技能定义。', true);
    renderSkillCatalogPage(ctx);
    return;
  }
  const holders = collectSkillDefinitionHolders(chatState, definition.id);
  if (holders.length > 0) {
    setSkillCatalogStatus(`无法删除「${definition.name}」：${holders.join('；')}`, true);
    renderSkillCatalogPage(ctx);
    return;
  }
  if (globalThis.confirm && !globalThis.confirm(`确定删除技能定义「${definition.name}」？`)) return;
  const result = removeSkillDefinition(chatState.skillCatalog, definition.id);
  if (!result.ok) {
    setSkillCatalogStatus(result.message, true);
    return;
  }
  chatState.skillCatalog = result.catalog;
  if (selectedSkillDefinitionId === definition.id) selectedSkillDefinitionId = 0;
  recordChatStateSnapshot(ctx, chatState, { reason: 'manual_skill_definition_delete' });
  saveSettings(ctx);
  renderSkillCatalogPage(ctx);
  updateMainFlowPrompt(ctx);
  setSkillCatalogStatus(result.message);
}

function renderSkillCatalogPage(ctx) {
  const container = document.getElementById('bs-bt-skill-catalog-list');
  if (!container) return;
  const chatState = getChatState(ctx, getSettings(ctx));
  const cardSkills = getCardSettings(ctx)?.skills;
  const importButton = document.getElementById('bs-bt-card-skills-import');
  if (importButton) importButton.hidden = !cardSkills;
  for (const id of ['bs-bt-card-skills-save', 'bs-bt-card-skills-remove']) {
    const button = document.getElementById(id);
    if (button) button.hidden = !canWriteCardSettings(ctx) || (id.endsWith('remove') && !cardSkills);
  }
  const baselinePrompt = document.getElementById('bs-bt-skill-baseline-prompt');
  if (baselinePrompt && document.activeElement !== baselinePrompt) baselinePrompt.value = String(chatState.skillBaselinePrompt || '');
  const catalog = Array.isArray(chatState.skillCatalog) ? chatState.skillCatalog : [];
  const overview = document.getElementById('bs-bt-skill-catalog-overview');
  const detail = document.getElementById('bs-bt-skill-definition-detail');
  const selectedDefinition = resolveSkillDefinition(catalog, selectedSkillDefinitionId);
  if (selectedSkillDefinitionId && !selectedDefinition) selectedSkillDefinitionId = 0;
  if (overview) overview.hidden = Boolean(selectedDefinition);
  if (detail) detail.hidden = !selectedDefinition;
  if (catalog.length === 0) {
    container.innerHTML = '<div class="bs-bt-track-description-empty">当前技能图鉴为空。可在下方手动新增；追踪模型也会在剧情需要时登记新技能。</div>';
  } else {
    container.innerHTML = catalog.map((definition) => {
      const holders = collectSkillDefinitionHolders(chatState, definition.id);
      return `<article class="bs-bt-skill-card bs-bt-skill-card--interactive" data-skill-definition-open="${escapeHtml(definition.id)}" role="button" tabindex="0" aria-label="打开技能 ${escapeHtml(definition.name)}">
        <div class="bs-bt-skill-card__header">
          <div class="bs-bt-skill-card__title">#${escapeHtml(definition.id)} ${escapeHtml(definition.name)}${normalizeSkillBody(definition.body) !== 'any' ? ` <small>（${escapeHtml(SKILL_BODY_LABELS[normalizeSkillBody(definition.body)])}）</small>` : ''}</div>
          <button type="button" class="bs-bt-skill-card__delete" data-skill-definition-delete="${escapeHtml(definition.id)}" aria-label="删除技能 ${escapeHtml(definition.name)}" title="${holders.length > 0 ? '此技能仍在使用中，无法删除' : '删除此技能'}"${holders.length > 0 ? ' disabled' : ''}>×</button>
        </div>
      </article>`;
    }).join('');
  }
  if (selectedDefinition) renderSkillDefinitionDetail(chatState, selectedDefinition);
}

function saveSkillBaselinePrompt(ctx) {
  const settings = getSettings(ctx);
  const chatState = getChatState(ctx, settings);
  const node = document.getElementById('bs-bt-skill-baseline-prompt');
  const status = document.getElementById('bs-bt-skill-baseline-status');
  chatState.skillBaselinePrompt = String(node?.value || '').trim();
  if (node) node.value = chatState.skillBaselinePrompt;
  recordChatStateSnapshot(ctx, chatState, { reason: 'manual_skill_baseline_prompt' });
  saveSettings(ctx);
  resetPoller(ctx, trackerDeps);
  if (status) {
    status.textContent = chatState.skillBaselinePrompt ? '已保存本聊天的技能基准。' : '已清空技能基准，本聊天不追加技能类型限制。';
    status.dataset.state = 'normal';
  }
}

function renderSkillDefinitionDetail(chatState, definition) {
  const container = document.getElementById('bs-bt-skill-detail-characters');
  if (!container) return;
  const title = document.getElementById('bs-bt-skill-detail-title');
  const name = document.getElementById('bs-bt-skill-detail-name');
  const description = document.getElementById('bs-bt-skill-detail-description');
  if (title) title.textContent = `技能 #${definition.id}`;
  if (name) name.value = definition.name;
  if (description) description.value = definition.description;
  const bodySelect = document.getElementById('bs-bt-skill-detail-body');
  if (bodySelect) bodySelect.value = normalizeSkillBody(definition.body);
  const names = Object.keys(chatState.characters || {}).sort((left, right) => left.localeCompare(right));
  // 精方（不含扶她：扶她的技能记在她的角色上）也能手动设技能与天赋
  const sireNames = Object.keys(chatState.sires || {}).filter((sireName) => !names.includes(sireName)).sort((left, right) => left.localeCompare(right));
  if (names.length === 0 && sireNames.length === 0) {
    container.innerHTML = '<div class="bs-bt-track-description-empty">尚无注册角色或精方。</div>';
    return;
  }
  const renderEntry = (characterName, kind, entry) => {
    const isTalent = kind === 'talent';
    const entryLabel = isTalent ? '天赋' : '技能';
    const exists = Boolean(entry);
    return `<div class="bs-bt-character-skill-row" data-character-skill-row="${kind}:${definition.id}">
      <span class="bs-bt-character-skill-name">${entryLabel}</span>
      <label>Lv <input class="text_pole" type="number" data-character-skill-level min="${isTalent ? -TALENT_MAX_LEVEL : 0}" max="${isTalent ? TALENT_MAX_LEVEL : SKILL_MAX_LEVEL}" step="1" value="${escapeHtml(exists ? entry.level : 0)}"></label>
      <label>EXP <input class="text_pole" type="number" data-character-skill-exp min="${isTalent ? -1000000 : 0}" max="1000000" step="1" value="${escapeHtml(exists ? entry.exp : 0)}"></label>
    </div>`;
  };
  const unfit = '<div class="bs-bt-character-skill-row"><span class="bs-bt-character-skill-name">技能</span><small>身体不适用</small></div>';
  const sireCards = sireNames.map((sireName) => {
    const record = chatState.sires[sireName] || {};
    const skill = (Array.isArray(record.skills) ? record.skills : []).find((entry) => Number(entry.skillId) === definition.id);
    const talent = (Array.isArray(record.talents) ? record.talents : []).find((entry) => Number(entry.skillId) === definition.id);
    return `<article class="bs-bt-skill-character-card" data-character-skill-character="${escapeHtml(sireName)}" data-skill-holder="sire">
      <div class="bs-bt-skill-character-card__name">${escapeHtml(sireName)}（精方）</div>
      ${canBodyHaveSkill(definition, { hasWomb: false, hasSword: true }) ? renderEntry(sireName, 'skill', skill) : unfit}
      ${renderEntry(sireName, 'talent', talent)}
    </article>`;
  }).join('');
  container.innerHTML = names.map((characterName) => {
    const profile = chatState.characters[characterName]?.profile || {};
    const characterBody = { hasWomb: true, hasSword: Boolean(chatState.sires && Object.prototype.hasOwnProperty.call(chatState.sires, characterName)) };
    const skill = (Array.isArray(profile.skills) ? profile.skills : []).find((entry) => Number(entry.skillId) === definition.id);
    const talent = (Array.isArray(profile.talents) ? profile.talents : []).find((entry) => Number(entry.skillId) === definition.id);
    const history = (Array.isArray(profile.skillHistory) ? profile.skillHistory : [])
      .map((entry, index) => ({ entry, index }))
      .filter(({ entry }) => Number(entry.skillId) === definition.id)
      .slice()
      .reverse();
    const historyHtml = history.length > 0
      ? history.map(({ entry }) => {
        return `<li><span>Lv${escapeHtml(entry.fromLevel)} → Lv${escapeHtml(entry.toLevel)}</span><span>${escapeHtml(entry.reason)}</span></li>`;
      }).join('')
      : '<li class="bs-bt-track-description-empty">尚无升等记录。</li>';
    return `<article class="bs-bt-skill-character-card" data-character-skill-character="${escapeHtml(characterName)}">
      <div class="bs-bt-skill-character-card__name">${escapeHtml(characterName)}</div>
      ${canBodyHaveSkill(definition, characterBody) ? renderEntry(characterName, 'skill', skill) : unfit}
      ${renderEntry(characterName, 'talent', talent)}
      <details class="bs-bt-skill-history">
        <summary>技能 history（${history.length}）</summary>
        <ul>${historyHtml}</ul>
      </details>
    </article>`;
  }).join('') + sireCards;
}

/** 精方的技能与天赋手动改：精方不追踪，只能在这里或注册时设定 */
function applyManualSireSkillChange(ctx, sireName, listKey, { skillId, level, exp, isTalent }) {
  const settings = getSettings(ctx);
  const chatState = getChatState(ctx, settings);
  const record = chatState.sires?.[sireName];
  if (!record) throw new Error(`找不到精方：${sireName}`);
  const list = Array.isArray(record[listKey]) ? [...record[listKey]] : [];
  const index = list.findIndex((entry) => Number(entry.skillId) === skillId);
  const meansAbsent = isTalent ? level === 0 && exp === 0 : level <= 0;
  if (meansAbsent) {
    if (index >= 0) list.splice(index, 1);
  } else if (index < 0) list.push({ skillId, level, exp });
  else list[index] = { skillId, level, exp };
  record[listKey] = isTalent ? normalizeTalentList(list) : normalizeSkillList(list);
  recordChatStateSnapshot(ctx, chatState, { reason: 'manual_sire_skill_update' });
  saveSettings(ctx);
  updateMainFlowPrompt(ctx);
}

function saveSkillDefinitionEdit(ctx) {
  const settings = getSettings(ctx);
  const chatState = getChatState(ctx, settings);
  const result = updateSkillDefinition(chatState.skillCatalog, selectedSkillDefinitionId, {
    name: document.getElementById('bs-bt-skill-detail-name')?.value,
    description: document.getElementById('bs-bt-skill-detail-description')?.value,
    body: document.getElementById('bs-bt-skill-detail-body')?.value,
  });
  if (!result.ok) {
    setSkillDetailStatus(result.message, true);
    return;
  }
  chatState.skillCatalog = result.catalog;
  recordChatStateSnapshot(ctx, chatState, { reason: 'manual_skill_definition_update' });
  saveSettings(ctx);
  renderSkillCatalogPage(ctx);
  renderStatusPanel(ctx);
  renderFullStatePage(ctx);
  updateMainFlowPrompt(ctx);
  setSkillDetailStatus(result.message);
}

function applyManualCharacterSkillChange(ctx, characterName, mutation, reason) {
  const settings = getSettings(ctx);
  const chatState = getChatState(ctx, settings);
  const selectedName = String(characterName || '').trim();
  const character = chatState.characters?.[selectedName];
  if (!character) throw new Error('找不到已选择角色。');
  const config = {
    skills: (Array.isArray(character.profile?.skills) ? character.profile.skills : []).map((entry) => ({ ...entry })),
    talents: (Array.isArray(character.profile?.talents) ? character.profile.talents : []).map((entry) => ({ ...entry })),
  };
  const previousLevels = new Map(config.skills.map((entry) => [Number(entry.skillId), Number(entry.level) || 0]));
  mutation(config);
  const updatedCharacter = applyInitialSkillTalentConfig(chatState, selectedName, config);
  for (const skill of (Array.isArray(updatedCharacter.profile?.skills) ? updatedCharacter.profile.skills : [])) {
    const fromLevel = previousLevels.get(Number(skill.skillId)) || 0;
    if (skill.level <= fromLevel) continue;
    const definition = getSkillDefinitionDisplay(chatState.skillCatalog, skill.skillId);
    updatedCharacter.profile.skillHistory = appendSkillHistory(updatedCharacter.profile.skillHistory, {
      skillId: skill.skillId,
      fromLevel,
      toLevel: skill.level,
      reason: '使用者在技能页手动调整',
      source: 'manual',
      timestamp: Date.now(),
    });
    globalThis.toastr?.info?.(
      fromLevel === 0
        ? `${selectedName}取得了技能「${definition.name}」${skill.level > 1 ? ` Lv${skill.level}` : ''}`
        : `${selectedName}的「${definition.name}」由 Lv${fromLevel}调整至 Lv${skill.level}`,
      '[BS BioTracker]',
    );
  }
  recordChatStateSnapshot(ctx, chatState, { reason });
  saveSettings(ctx);
  renderSkillCatalogPage(ctx);
  renderStatusPanel(ctx);
  renderFullStatePage(ctx);
  updateMainFlowPrompt(ctx);
}

function resolveAnyRegisteredTargetName(chatState, rawName) {
  const fromChar = resolveRegisteredCharacterName(chatState, rawName);
  if (fromChar) return fromChar;
  const trimmed = String(rawName || '').trim();
  if (!trimmed || !chatState?.sires) return '';
  if (Object.prototype.hasOwnProperty.call(chatState.sires, trimmed)) return trimmed;
  const hit = Object.keys(chatState.sires).find((key) => key.toLowerCase() === trimmed.toLowerCase());
  return hit || '';
}

async function generateRegistrySkillSetup(ctx) {
  if (isRegistryOperationPending('skill')) {
    globalThis.toastr?.info?.('[BS BioTracker] 技能／天赋生成正在进行中，请等待完成');
    return;
  }
  const values = getRegisterFormValues();
  if (!values.targetName) {
    setRegisterSkillStatus('请先输入已注册角色名。', true);
    return;
  }
  readSettingsFromForm(ctx);
  const settings = getSettings(ctx);
  const chatState = getChatState(ctx, settings);
  const targetName = resolveAnyRegisteredTargetName(chatState, values.targetName);
  if (!targetName) {
    setRegisterSkillStatus(`尚未找到已注册角色：${values.targetName}。请先完成角色注册。`, true);
    return;
  }
  beginRegistryOperation('skill', `正在为 ${targetName} 生成初始技能／天赋...`);
  try {
    const result = await runRegistrySkillInference(ctx, {
      targetName,
      skillPrompt: values.skillPrompt,
    });
    const editor = document.getElementById('bs-bt-register-skill-result');
    if (editor) editor.value = JSON.stringify(result, null, 2);
    setRegisterSkillStatus('生成完成。可以修改下方 JSON，确认后再写入。');
  } catch (error) {
    const message = String(error?.message || error);
    setRegisterSkillStatus(message, true);
    toastOperationFailure(error);
  } finally {
    endRegistryOperation('skill');
  }
}

function writeRegistrySkillSetup(ctx) {
  const values = getRegisterFormValues();
  const settings = getSettings(ctx);
  const chatState = getChatState(ctx, settings);
  const targetName = resolveAnyRegisteredTargetName(chatState, values.targetName);
  if (!targetName) {
    setRegisterSkillStatus(`尚未找到已注册角色：${values.targetName || '(空白)'}。请先完成角色注册。`, true);
    return;
  }
  let parsed;
  try {
    const raw = String(document.getElementById('bs-bt-register-skill-result')?.value || '').trim();
    if (!raw) throw new Error('请先生成技能／天赋，或填写要写入的 JSON。');
    parsed = JSON.parse(raw);
    const report = {};
    const character = applyRegistrySkillSetup(chatState, targetName, parsed, report);
    recordChatStateSnapshot(ctx, chatState, { reason: 'registry_initial_skills' });
    saveSettings(ctx);
    resetPoller(ctx, trackerDeps);
    renderStatusPanel(ctx);
    renderFullStatePage(ctx);
    renderSkillCatalogPage(ctx);
    updateMainFlowPrompt(ctx);
    const skipped = Array.isArray(report.skipped) ? report.skipped : [];
    const fetusNote = report.fetusCount > 0 ? `，${report.fetusCount} 个胎儿的天赋` : '';
    const summary = `已写入 ${character.name}：${character.profile.skills.length} 项技能、${character.profile.talents.length} 项天赋${fetusNote}。`;
    // 图鉴里找不到的条目会被跳过而不是整份作废，但要让使用者知道少了什么
    if (skipped.length > 0) {
      setRegisterSkillStatus(`${summary}\n已跳过 ${skipped.length} 项图鉴中找不到的引用：${skipped.join('、')}。请在 skillDefinitions 补上定义后重新写入。`, true);
      globalThis.toastr?.warning?.(`[BS BioTracker] 有 ${skipped.length} 项技能引用不存在，已跳过`);
    } else {
      setRegisterSkillStatus(summary);
      globalThis.toastr?.success?.(`[BS BioTracker] 已写入 ${character.name} 的技能／天赋`);
    }
  } catch (error) {
    const message = String(error?.message || error);
    setRegisterSkillStatus(message, true);
    toastApiFailure(error);
  }
}


function setWardrobePrepStatus(message, isError = false) {
  const el = document.getElementById('bs-bt-wardrobe-prep-status');
  if (!el) return;
  el.textContent = message;
  el.dataset.state = isError ? 'error' : 'normal';
}

async function runWardrobePrepInference(ctx) {
  if (isRegistryOperationPending('wardrobe')) {
    globalThis.toastr?.info?.('[BS BioTracker] 备装正在进行中，请等待完成');
    return;
  }
  readSettingsFromForm(ctx);
  const settings = getSettings(ctx);
  const chatState = getChatState(ctx, settings);
  const targetName = resolveRegisteredCharacterName(chatState, getWardrobePrepTargetName());
  if (!targetName) {
    setWardrobePrepStatus('请先选择一个已注册角色。', true);
    globalThis.toastr?.warning?.('[BS BioTracker] 备装需要已注册角色');
    return;
  }
  const wardrobePrepPrompt = String(document.getElementById('bs-bt-wardrobe-prep-prompt')?.value || settings.wardrobePrepPrompt || '').trim();
  beginRegistryOperation('wardrobe', `正在为 ${targetName} 备装...`);
  try {
    const result = await runRegistryWardrobeInference(ctx, { customNotes: '', targetName, wardrobePrepPrompt });
    const editor = document.getElementById('bs-bt-wardrobe-prep-json');
    if (editor) editor.value = JSON.stringify(result, null, 2);
    const removeNote = result.remove.length > 0 ? `，建议丢掉 ${result.remove.length} 件（不想丢的请从 remove 删掉）` : '';
    setWardrobePrepStatus(`备装生成完成：新增 ${result.items.length} 件${removeNote}。可以手动微调 JSON，再套用。`);
    globalThis.toastr?.success?.(`[BS BioTracker] 已生成 ${targetName} 的备装`);
  } catch (error) {
    console.error('[BS BioTracker] runRegistryWardrobeInference failed', error);
    const message = String(error?.message || error);
    setWardrobePrepStatus(message, true);
    toastOperationFailure(error);
  } finally {
    endRegistryOperation('wardrobe');
  }
}

function getWardrobePrepTargetName() {
  return selectedWardrobeName;
}

function applyWardrobePrep(ctx) {
  const settings = getSettings(ctx);
  const chatState = getChatState(ctx, settings);
  const targetName = resolveRegisteredCharacterName(chatState, getWardrobePrepTargetName());
  if (!targetName) {
    setWardrobePrepStatus('请先选择一个已注册角色。', true);
    globalThis.toastr?.warning?.('[BS BioTracker] 备装需要已注册角色');
    return;
  }
  const raw = String(document.getElementById('bs-bt-wardrobe-prep-json')?.value || '').trim();
  if (!raw) {
    setWardrobePrepStatus('备装 JSON 为空。', true);
    return;
  }
  let report;
  try {
    report = applyWardrobePrepResult(chatState, targetName, JSON.parse(raw));
  } catch (error) {
    setWardrobePrepStatus(`备装没有套用：${String(error?.message || error)}`, true);
    return;
  }
  recordChatStateSnapshot(ctx, chatState, { reason: 'wardrobe_prep' });
  saveSettings(ctx);
  resetPoller(ctx, trackerDeps);
  renderStatusPanel(ctx);
  renderWardrobePage(ctx);
  updateMainFlowPrompt(ctx);
  const lines = [
    `已为 ${targetName} 套用备装：新增 ${report.added.length} 件${report.added.length > 0 ? `（${report.added.join('、')}）` : ''}。`,
    report.removed.length > 0 ? `丢掉 ${report.removed.length} 件：${report.removed.map((entry) => entry.reason ? `${entry.name}（${entry.reason}）` : entry.name).join('、')}。` : '',
    report.skipped.length > 0 ? `未丢：${report.skipped.join('、')}。` : '',
    '当前穿着未改变。',
  ].filter(Boolean);
  setWardrobePrepStatus(lines.join('\n'));
  globalThis.toastr?.success?.(`[BS BioTracker] 已套用 ${targetName} 的备装`);
}

function setRegisterOutfitStatus(message, isError = false) {
  const node = document.getElementById('bs-bt-register-outfit-status');
  if (!node) return;
  node.textContent = String(message || '');
  node.dataset.state = isError ? 'error' : 'normal';
}

async function generateRegistryOutfit(ctx) {
  if (isRegistryOperationPending('outfit')) {
    globalThis.toastr?.info?.('[BS BioTracker] 着衣生成正在进行中，请等待完成');
    return;
  }
  const values = getRegisterFormValues();
  if (!values.targetName) {
    setRegisterOutfitStatus('请先输入已注册角色名。', true);
    return;
  }
  readSettingsFromForm(ctx);
  const settings = getSettings(ctx);
  const chatState = getChatState(ctx, settings);
  const targetName = resolveAnyRegisteredTargetName(chatState, values.targetName);
  if (!targetName) {
    setRegisterOutfitStatus(`尚未找到已注册角色：${values.targetName}。请先完成角色注册。`, true);
    return;
  }
  beginRegistryOperation('outfit', `正在为 ${targetName} 生成起始着衣...`);
  try {
    const result = await runRegistryOutfitInference(ctx, {
      targetName,
      outfitPrompt: String(document.getElementById('bs-bt-register-outfit-prompt')?.value || '').trim(),
    });
    const editor = document.getElementById('bs-bt-register-outfit-result');
    if (editor) editor.value = JSON.stringify(result, null, 2);
    setRegisterOutfitStatus('生成完成。可以修改下方 JSON，确认后再写入。');
  } catch (error) {
    setRegisterOutfitStatus(String(error?.message || error), true);
    toastOperationFailure(error);
  } finally {
    endRegistryOperation('outfit');
  }
}

function writeRegistryOutfit(ctx) {
  const values = getRegisterFormValues();
  const settings = getSettings(ctx);
  const chatState = getChatState(ctx, settings);
  const targetName = resolveAnyRegisteredTargetName(chatState, values.targetName);
  if (!targetName) {
    setRegisterOutfitStatus(`尚未找到已注册角色：${values.targetName || '(空白)'}。请先完成角色注册。`, true);
    return;
  }
  try {
    const raw = String(document.getElementById('bs-bt-register-outfit-result')?.value || '').trim();
    if (!raw) throw new Error('请先生成着衣，或填写要写入的 JSON。');
    const outfit = applyStartingOutfit(chatState, targetName, JSON.parse(raw));
    recordChatStateSnapshot(ctx, chatState, { reason: 'registry_outfit' });
    saveSettings(ctx);
    resetPoller(ctx, trackerDeps);
    renderStatusPanel(ctx);
    renderFullStatePage(ctx);
    renderWardrobePage(ctx);
    updateMainFlowPrompt(ctx);
    setRegisterOutfitStatus(`已为 ${targetName} 换上：${describeStartingOutfit(outfit)}。`);
    globalThis.toastr?.success?.(`[BS BioTracker] 已写入 ${targetName} 的起始着衣`);
  } catch (error) {
    const message = String(error?.message || error);
    setRegisterOutfitStatus(message, true);
    toastApiFailure(error);
  }
}

function describeStartingOutfit(outfit) {
  if (outfit?.nude) return '全裸';
  const names = [outfit?.main?.name, ...(outfit?.accessories || []).map((item) => item?.name)].filter(Boolean);
  const state = outfit?.wearState && outfit.wearState !== '整齐' ? `（${outfit.wearState}）` : '';
  return `${names.join('、') || '未命名'}${state}`;
}

function setDiaryStatus(message, isError = false) {
  const node = document.getElementById('bs-bt-diary-status');
  if (!node) return;
  node.textContent = message;
  node.dataset.kind = isError ? 'error' : 'normal';
}

async function generateRegistryDiary(ctx) {
  if (isRegistryOperationPending('diary')) {
    globalThis.toastr?.info?.('[BS BioTracker] 日记生成正在进行中，请等待完成');
    return;
  }
  const values = getRegisterFormValues();
  if (!values.targetName) {
    setDiaryStatus('请先输入要写日记的已注册角色名。', true);
    return;
  }
  readSettingsFromForm(ctx);
  const settings = getSettings(ctx);
  const requestedDate = String(document.getElementById('bs-bt-diary-date')?.value || '').trim();
  const diaryWritingPrompt = String(document.getElementById('bs-bt-diary-writing-prompt')?.value || settings.diaryWritingPrompt || '').trim();
  beginRegistryOperation('diary', `正在为 ${values.targetName} 生成日记...`);
  try {
    const result = await runRegistryDiaryInference(ctx, { ...values, customNotes: '', skillPrompt: '', requestedDate, diaryWritingPrompt });
    const editor = document.getElementById('bs-bt-diary-result');
    if (editor) editor.value = JSON.stringify(result, null, 2);
    setDiaryStatus('生成完成。可修改日期与正文后再写入。');
  } catch (error) {
    const message = String(error?.message || error);
    setDiaryStatus(message, true);
    toastOperationFailure(error);
  } finally {
    endRegistryOperation('diary');
  }
}

/** 一次注册之后：把写入的日记与技能填进日记页、技能页的预览，回传要接在注册状态后面的说明 */
function describeRegistryBundle(ctx, targetName, report) {
  const settings = getSettings(ctx);
  const chatState = getChatState(ctx, settings);
  const diaryEditor = document.getElementById('bs-bt-diary-result');
  if (diaryEditor && report.diary) diaryEditor.value = JSON.stringify(report.diary, null, 2);
  const skillEditor = document.getElementById('bs-bt-register-skill-result');
  if (skillEditor && report.skillsWritten) skillEditor.value = JSON.stringify(buildSkillSetupEditorValue(chatState, targetName), null, 2);
  const outfitEditor = document.getElementById('bs-bt-register-outfit-result');
  if (outfitEditor && report.outfit) outfitEditor.value = JSON.stringify(report.outfit, null, 2);
  const profile = resolvePersonIdentity(chatState, targetName).sharedProfile;
  const parts = [];
  if (report.outfit) parts.push(`已换上起始着衣「${describeStartingOutfit(report.outfit)}」`);
  else if (report.outfitError) parts.push(`起始着衣没有写入（${report.outfitError}），可到着衣页重新生成`);
  if (report.skillsWritten) {
    const fetusNote = report.fetusCount > 0 ? `、${report.fetusCount} 个胎儿的天赋` : '';
    parts.push(`已写入 ${profile?.skills?.length || 0} 项技能、${profile?.talents?.length || 0} 项天赋${fetusNote}`);
  }
  if (report.diary) parts.push(`已写入日记「${report.diary.time}」`);
  else if (report.diaryError) parts.push(`日记没有写入（${report.diaryError}），可到日记页重新生成`);
  const skipped = Array.isArray(report.skipped) ? report.skipped : [];
  if (skipped.length > 0) parts.push(`跳过 ${skipped.length} 项对不上的引用：${skipped.join('、')}`);
  const pages = [report.outfit ? '着衣页' : '', report.diary ? '日记页' : '', report.skillsWritten ? '技能页' : ''].filter(Boolean);
  return [parts.length ? `${parts.join('；')}。` : '', pages.length ? `${pages.join('、')}的预览可再微调后重新写入。` : ''].filter(Boolean).join('');
}

function applyRegistryDiary(ctx) {
  const values = getRegisterFormValues();
  const settings = getSettings(ctx);
  if (!isDiarySystemEnabled(settings)) {
    setDiaryStatus('日记系统已在系统页关闭。', true);
    return;
  }
  const chatState = getChatState(ctx, settings);
  const targetName = resolveAnyRegisteredTargetName(chatState, values.targetName);
  if (!targetName) {
    setDiaryStatus('请先输入已注册角色名。', true);
    return;
  }
  let parsed;
  try {
    parsed = JSON.parse(String(document.getElementById('bs-bt-diary-result')?.value || '').trim());
  } catch (error) {
    setDiaryStatus(`日记 JSON 无法解析：${String(error?.message || error)}`, true);
    return;
  }
  // 注册页是使用者亲手改写：同一个故事日已经有日记时直接取代那一篇；纯精方若尚未走 core 的 writeDiaryEntry 则写入 sire.diary
  let result = writeDiaryEntry(chatState, targetName, { time: parsed?.time, content: parsed?.content }, { replaceSameDay: true });
  if (!result?.applied && resolvePersonIdentity(chatState, targetName).isPureSire) {
    const sire = getSireRecord(chatState, targetName);
    const contentText = String(parsed?.content || '').trim();
    if (sire && contentText) {
      sire.diary = Array.isArray(sire.diary) ? sire.diary : [];
      sire.diary.push({ time: String(parsed?.time || '').trim() || '今日', content: contentText, minutesPassed: Number(chatState.minutesPassed) || 0 });
      result = { applied: true, message: `已写入 ${targetName} 的日记` };
    }
  }
  if (!result?.applied) {
    setDiaryStatus(result?.message || '日记写入失败。', true);
    return;
  }
  recordChatStateSnapshot(ctx, chatState, { reason: 'manual_diary' });
  saveSettings(ctx);
  resetPoller(ctx, trackerDeps);
  renderStatusPanel(ctx);
  setDiaryStatus(`已写入 ${targetName} 的日记：${String(parsed.time || '')}`);
  globalThis.toastr?.success?.(`[BS BioTracker] 已写入 ${targetName} 的日记`);
}

function encodeRegisterChildSource(motherName, childIndex) {
  return `${encodeURIComponent(String(motherName || '').trim())}:${Number(childIndex)}`;
}

function decodeRegisterChildSource(value) {
  const text = String(value || '');
  const separator = text.lastIndexOf(':');
  if (separator <= 0) return null;
  const motherName = decodeURIComponent(text.slice(0, separator));
  const childIndex = Number(text.slice(separator + 1));
  return motherName && Number.isInteger(childIndex) && childIndex >= 0 ? { motherName, childIndex } : null;
}

function getSelectedRegisterChildSource(ctx) {
  const sourceKey = String(document.getElementById('bs-bt-register-source')?.value || '');
  const source = decodeRegisterChildSource(sourceKey);
  if (!source) return null;
  return resolveRegistryChildSource(getChatState(ctx, getSettings(ctx)), source);
}

function syncRegisterChildSourceFields(ctx) {
  const sourceSelect = document.getElementById('bs-bt-register-source');
  const raceInput = document.getElementById('bs-bt-register-race');
  const nameInput = document.getElementById('bs-bt-register-name');
  const summary = document.getElementById('bs-bt-register-source-summary');
  const pickerButton = document.querySelector('[data-race-picker-target="bs-bt-register-race"]');
  const nextKey = String(sourceSelect?.value || '');
  const source = getSelectedRegisterChildSource(ctx);
  if (nextKey && !source) {
    if (sourceSelect) sourceSelect.value = '';
    selectedRegisterChildSourceKey = '';
    if (raceInput) {
      raceInput.readOnly = false;
      raceInput.value = registerManualRaceDraft || '人类';
    }
    if (pickerButton instanceof HTMLButtonElement) pickerButton.disabled = false;
    if (summary) summary.textContent = '孩子来源已失效，请重新选择。';
    return;
  }
  if (!source) {
    if (selectedRegisterChildSourceKey && raceInput) raceInput.value = registerManualRaceDraft || '人类';
    selectedRegisterChildSourceKey = '';
    if (raceInput) raceInput.readOnly = false;
    if (pickerButton instanceof HTMLButtonElement) pickerButton.disabled = false;
    if (summary) summary.textContent = '直接注册新角色。';
    return;
  }
  if (!selectedRegisterChildSourceKey && raceInput) registerManualRaceDraft = String(raceInput.value || '人类');
  selectedRegisterChildSourceKey = nextKey;
  const child = source.child;
  if (nameInput && child.name) nameInput.value = String(child.name);
  if (raceInput) {
    raceInput.value = formatRaceLabel(child.race, child.derivedType);
    raceInput.readOnly = true;
  }
  if (pickerButton instanceof HTMLButtonElement) pickerButton.disabled = true;
  closeRacePalettePopover();
  refreshRegisterRacePalette();
  if (summary) {
    const talentNames = (Array.isArray(child.talents) ? child.talents : []).map((talent) => {
      const definition = getSkillDefinitionDisplay(getChatState(ctx, getSettings(ctx)).skillCatalog, talent.skillId);
      return `${definition.name}（${getTalentLabel(talent)}）`;
    });
    const birthInfo = [
      Number.isFinite(Number(child.birthWeightRatio)) ? `出生胎重倍率 ${formatFixedDisplay(child.birthWeightRatio, 2)}` : '',
      Number(child.birthCompanionEggCount) > 0 ? `出生伴生卵 ${Math.round(Number(child.birthCompanionEggCount))}枚` : '',
      Number.isFinite(Number(child.birthAffinity)) ? `出生亲和 ${formatIntegerDisplay(child.birthAffinity)}` : '',
      child.birth ? `出生：${describeBirthRecord(child.birth)}` : '',
      describeFrailChild(child),
      child.prenatalSummary ? `孕期：${describePrenatalSummary(child.prenatalSummary)}` : '',
    ].filter(Boolean);
    summary.textContent = `${source.motherName}的孩子 ${source.childIndex + 1}；${[...birthInfo, `天赋：${talentNames.join('、') || '无'}`].join('；')}`;
  }
}

/** 注册页的角色库下拉：每笔标出有卵方、精方与各自的种族 */
function renderLibraryOptions(ctx) {
  const select = document.getElementById('bs-bt-library-select');
  if (!select) return;
  const previous = select.value;
  const entries = listLibraryEntries(getSettings(ctx));
  select.innerHTML = entries.length === 0
    ? '<option value="">（角色库是空的）</option>'
    : entries.map((entry) => {
      const parts = [entry.egg ? `卵方·${entry.egg.race}` : '', entry.sire ? `精方·${entry.sire.race}` : ''].filter(Boolean).join('，');
      return `<option value="${escapeHtml(entry.name)}">${escapeHtml(entry.name)}（${escapeHtml(parts)}）</option>`;
    }).join('');
  if (entries.some((entry) => entry.name === previous)) select.value = previous;
  const empty = entries.length === 0;
  for (const id of ['bs-bt-library-import', 'bs-bt-library-delete']) {
    const button = document.getElementById(id);
    if (button) button.disabled = empty;
  }
}

function setLibraryStatus(message, isError = false) {
  const node = document.getElementById('bs-bt-library-status');
  if (!node) return;
  node.textContent = String(message || '');
  node.dataset.state = isError ? 'error' : 'normal';
}

function importFromLibrary(ctx) {
  const name = String(document.getElementById('bs-bt-library-select')?.value || '').trim();
  if (!name) return setLibraryStatus('角色库是空的。', true);
  const settings = getSettings(ctx);
  const chatState = getChatState(ctx, settings);
  const result = importLibraryEntry(chatState, settings, name, { userName: ctx?.name1 });
  if (result.egg || result.sire) {
    recordChatStateSnapshot(ctx, chatState, { reason: 'library_import' });
    saveSettings(ctx);
    renderStatusPanel(ctx);
    renderRegisterChildSourceOptions(ctx);
    updateMainFlowPrompt(ctx);
    globalThis.toastr?.success?.(result.message, '[BS BioTracker]');
  }
  setLibraryStatus(result.message, !(result.egg || result.sire));
}

function deleteFromLibrary(ctx) {
  const name = String(document.getElementById('bs-bt-library-select')?.value || '').trim();
  if (!name) return;
  if (!globalThis.confirm?.(`从角色库删除 ${name}？已经带进各聊天的角色不受影响。`)) return;
  const settings = getSettings(ctx);
  if (deleteLibraryEntry(settings, name)) saveSettings(ctx);
  renderLibraryOptions(ctx);
  setLibraryStatus(`已从角色库删除 ${name}。`);
}

/** 追踪页「存入角色库」：卵方或精方各自存，同名的另一部分保留 */
function saveToLibraryFromTrack(ctx, kind, name) {
  const settings = getSettings(ctx);
  const chatState = getChatState(ctx, settings);
  const result = kind === 'sire' ? saveSireToLibrary(settings, chatState, name) : saveEggToLibrary(settings, chatState, name);
  if (result.saved) {
    saveSettings(ctx);
    renderLibraryOptions(ctx);
    globalThis.toastr?.success?.(result.message, '[BS BioTracker]');
  } else {
    globalThis.toastr?.warning?.(result.message, '[BS BioTracker]');
  }
}

// ---- 生日选择（1.5.3）：设了对话历法才显示；勾了手动才送，勾下去先掷一个 ----
function birthdayPickerParts(node) {
  if (!node) return null;
  return {
    node,
    manual: node.querySelector('[data-role="manual"]'),
    month: node.querySelector('[data-role="month"]'),
    day: node.querySelector('[data-role="day"]'),
    roll: node.querySelector('[data-role="roll"]'),
    value: node.querySelector('[data-role="value"]'),
  };
}

function setBirthdayPickerValue(parts, calendar, birthday) {
  if (!parts?.month || !parts.day || !calendar || !birthday) return;
  const month = Math.max(1, Math.min(monthCount(calendar), Math.round(Number(birthday.month) || 1)));
  parts.month.value = String(month);
  const maxDay = Math.max(1, monthDays(calendar, 2000, month));
  parts.day.max = String(maxDay);
  parts.day.value = String(Math.max(1, Math.min(maxDay, Math.round(Number(birthday.day) || 1))));
  updateBirthdayPickerLabel(parts, calendar);
}

function updateBirthdayPickerLabel(parts, calendar) {
  if (!parts?.value) return;
  const manual = parts.manual ? parts.manual.checked : true;
  parts.value.textContent = manual && calendar
    ? `${monthName(calendar, Number(parts.month.value) || 1)}${Number(parts.day.value) || 1}日`
    : '交给模型';
}

/** 依目前的历法重画月份；没有历法就藏起来（勾选一并取消） */
function renderBirthdayPicker(node) {
  const parts = birthdayPickerParts(node);
  if (!parts) return;
  const calendar = getActiveCalendar();
  parts.node.hidden = !calendar;
  if (!calendar) {
    if (parts.manual) parts.manual.checked = false;
    syncBirthdayPickerEnabled(parts, null);
    return;
  }
  const signature = Array.from({ length: monthCount(calendar) }, (_, index) => monthName(calendar, index + 1)).join('|');
  if (parts.month.dataset.signature !== signature) {
    const previous = Number(parts.month.value) || 1;
    parts.month.innerHTML = Array.from({ length: monthCount(calendar) }, (_, index) => `<option value="${index + 1}">${escapeHtml(monthName(calendar, index + 1))}</option>`).join('');
    parts.month.dataset.signature = signature;
    setBirthdayPickerValue(parts, calendar, { month: previous, day: Number(parts.day.value) || 1 });
  }
  syncBirthdayPickerEnabled(parts, calendar);
}

function syncBirthdayPickerEnabled(parts, calendar) {
  const enabled = Boolean(calendar) && (parts.manual ? parts.manual.checked : true);
  for (const input of [parts.month, parts.day, parts.roll]) if (input) input.disabled = !enabled;
  updateBirthdayPickerLabel(parts, calendar);
}

function bindBirthdayPicker(node) {
  const parts = birthdayPickerParts(node);
  if (!parts || parts.node.dataset.bound === 'true') return;
  parts.node.dataset.bound = 'true';
  parts.manual?.addEventListener('change', () => {
    const calendar = getActiveCalendar();
    if (parts.manual.checked && calendar) setBirthdayPickerValue(parts, calendar, randomBirthday(calendar));
    syncBirthdayPickerEnabled(parts, calendar);
  });
  parts.roll?.addEventListener('click', () => {
    const calendar = getActiveCalendar();
    if (calendar) setBirthdayPickerValue(parts, calendar, randomBirthday(calendar));
  });
  parts.month?.addEventListener('change', () => {
    const calendar = getActiveCalendar();
    if (calendar) setBirthdayPickerValue(parts, calendar, { month: Number(parts.month.value), day: Number(parts.day.value) });
  });
  parts.day?.addEventListener('change', () => {
    const calendar = getActiveCalendar();
    if (calendar) setBirthdayPickerValue(parts, calendar, { month: Number(parts.month.value), day: Number(parts.day.value) });
  });
}

/** 勾了手动、有历法时回传 { month, day }；否则 null（交给模型） */
function readBirthdayPicker(id) {
  const parts = birthdayPickerParts(document.getElementById(id));
  if (!parts || parts.node.hidden || !getActiveCalendar()) return null;
  if (parts.manual && !parts.manual.checked) return null;
  const month = Number(parts.month?.value);
  const day = Number(parts.day?.value);
  return Number.isFinite(month) && Number.isFinite(day) ? { month, day } : null;
}

function renderRegisterBirthdayPickers() {
  document.querySelectorAll('[data-birthday-picker]').forEach((node) => {
    bindBirthdayPicker(node);
    renderBirthdayPicker(node);
  });
}

function renderRegisterChildSourceOptions(ctx) {
  renderRegisterBirthdayPickers();
  renderLibraryOptions(ctx);
  const select = document.getElementById('bs-bt-register-source');
  if (!select) return;
  const chatState = getChatState(ctx, getSettings(ctx));
  const options = ['<option value="">新角色</option>'];
  for (const [motherName, mother] of Object.entries(chatState.characters || {})) {
    const children = Array.isArray(mother?.profile?.children) ? mother.profile.children : [];
    children.forEach((child, childIndex) => {
      if (child?.registeredAs) return;
      const key = encodeRegisterChildSource(motherName, childIndex);
      const childName = String(child?.name || '').trim() || `未命名孩子 ${childIndex + 1}`;
      options.push(`<option value="${escapeHtml(key)}">${escapeHtml(motherName)} → ${escapeHtml(childName)}</option>`);
    });
  }
  select.innerHTML = options.join('');
  select.value = Array.from(select.options).some((option) => option.value === selectedRegisterChildSourceKey) ? selectedRegisterChildSourceKey : '';
  syncRegisterChildSourceFields(ctx);
  renderSireOptions(ctx);
}

function setSireStatus(message, isError = false) {
  setRegisterStatus(message, isError);
}

function renderSireOptions() {
  // v1.8.3：精方分页已并入共用注册页，保留空函式供旧调用点相容
}

function formatGuideForEditor(guide) {
  return String(guide || '').split(/\r?\n/).map((line) => line.trim()).filter(Boolean).join('\n');
}

function setInputValue(id, value) {
  const node = document.getElementById(id);
  if (node) node.value = value;
}

// 从族谱或胎儿卡带进来的父方快照，注册时交给模型参考、模型没给的体型照用；换人就清掉
let pendingSirePrefill = null;

/**
 * 共用注册页：同步生殖身份（卵方／精方／双身份）的区段显隐与常驻心情受孕／授孕意愿轴。
 * 切换身份不清空同人草稿，也不改变体格底模或连续骨架。
 */
function syncRegisterRoleUi() {
  const role = normalizeRegisterRole(selectedRegisterRole);
  selectedRegisterRole = role;
  document.querySelectorAll('#bs-bt-register-role-tabs [data-register-role]').forEach((node) => {
    const active = String(node.getAttribute('data-register-role') || '') === role;
    node.classList.toggle('is-active', active);
    node.setAttribute('aria-checked', active ? 'true' : 'false');
  });
  const showEgg = role === 'egg' || role === 'dual';
  const showSire = role === 'sire' || role === 'dual';
  document.querySelectorAll('[data-register-role-section="egg"]').forEach((node) => { node.hidden = !showEgg; });
  document.querySelectorAll('[data-register-role-section="sire"]').forEach((node) => { node.hidden = !showSire; });
  document.querySelectorAll('[data-register-mood-role="egg"]').forEach((node) => { node.hidden = !showEgg; });
  document.querySelectorAll('[data-register-mood-role="sire"]').forEach((node) => { node.hidden = !showSire; });
  const bodyBtn = document.getElementById('bs-bt-register-run-body');
  if (bodyBtn) bodyBtn.hidden = !showEgg;
}

function syncRegisterMoodToggleForTarget(ctx, { forceDefault = false } = {}) {
  const toggle = document.getElementById('bs-bt-register-mood-enabled');
  if (!(toggle instanceof HTMLInputElement)) return;
  const rawName = String(document.getElementById('bs-bt-register-name')?.value || '').trim();
  const targetName = resolveRegistryTargetName(ctx, rawName);
  const chatState = getChatState(ctx, getSettings(ctx));
  const identity = resolvePersonIdentity(chatState, targetName);
  if (identity.canonicalKind) {
    // 已有档案：三处同步，读取该角色当前的繁育心情开关
    toggle.checked = getCharacterMoodEnabled(chatState, targetName, ctx);
    registerMoodManuallyToggled = false;
  } else if (forceDefault || !registerMoodManuallyToggled) {
    toggle.checked = resolveDefaultMoodEnabled(ctx, targetName, rawName);
  }
  const sliders = document.getElementById('bs-bt-register-mood-sliders');
  if (sliders) sliders.classList.toggle('is-muted', !toggle.checked);
}

/**
 * 同步补登提示横幅与提交按钮文案：
 * 已有一侧身份时明示「为此角色补登另一身份」，列出既有共用资料供核对。
 */
function syncRegisterModeBanner(ctx) {
  const banner = document.getElementById('bs-bt-register-supplement-banner');
  const runBtn = document.getElementById('bs-bt-register-run');
  const rawName = String(document.getElementById('bs-bt-register-name')?.value || '').trim();
  const targetName = resolveRegistryTargetName(ctx, rawName);
  const chatState = getChatState(ctx, getSettings(ctx));
  const modeInfo = detectRegistrationMode(chatState, targetName, selectedRegisterRole);
  syncBundleVisibility(modeInfo.mode);
  if (banner) {
    if (modeInfo.mode === 'supplement-sire' || modeInfo.mode === 'supplement-egg') {
      const s = modeInfo.sharedSummary || {};
      banner.hidden = false;
      banner.innerHTML = `<div class="bs-bt-supplement-banner__title">${escapeHtml(modeInfo.banner)}</div>
        <div class="bs-bt-supplement-banner__meta">既有共用资料：种族 ${escapeHtml(s.race || '人类')} · ${escapeHtml(s.physique || '')} · 骨架 ${escapeHtml(s.frame || '')} · 肌肉 ${escapeHtml(s.muscle || '')} · 体重 ${escapeHtml(String(s.build ?? 50))} · 胸 ${escapeHtml(String(s.bust ?? 40))} · 臀 ${escapeHtml(String(s.hip ?? 50))}</div>`;
    } else {
      banner.hidden = true;
      banner.innerHTML = '';
    }
  }
  if (runBtn && !runBtn.disabled) {
    if (modeInfo.mode === 'supplement-sire') runBtn.textContent = '补登精方身份';
    else if (modeInfo.mode === 'supplement-egg') runBtn.textContent = '补登卵方身份';
    else if (selectedRegisterRole === 'dual') runBtn.textContent = '注册双身份角色';
    else if (selectedRegisterRole === 'sire') runBtn.textContent = '注册精方角色';
    else runBtn.textContent = '注册当前角色';
  }
  syncRegisterMoodToggleForTarget(ctx);
}

function captureRegisterDraftFromDom(ctx) {
  const values = getRegisterFormValues(ctx);
  return {
    role: selectedRegisterRole,
    declaredRace: values.declaredRace,
    customNotes: values.customNotes,
    physique: values.physique,
    bodyOverrides: values.bodyOverrides,
    moodEnabled: values.moodEnabled,
    moodManuallyToggled: registerMoodManuallyToggled,
    normalMoodOverrides: values.normalMoodOverrides,
    sheathOffset: values.sheathOffset,
    outletLayout: values.outletLayout,
    pouch: values.pouch,
    spermStorage: values.spermStorage,
    eggQuality: values.eggQuality,
    spermQuality: values.spermQuality,
    swordOffset: values.swordOffset,
    semenVolume: values.semenVolume,
    laborSpeedMultiplier: values.laborSpeedMultiplier,
    needSpeedMultiplier: values.needSpeedMultiplier,
  };
}

function applyRegisterDraftToDom(draft) {
  if (!draft || typeof draft !== 'object') return;
  const setVal = (id, value) => { const el = document.getElementById(id); if (el) el.value = value ?? ''; };
  if (draft.declaredRace !== undefined) setVal('bs-bt-register-race', draft.declaredRace || '人类');
  if (draft.customNotes !== undefined) setVal('bs-bt-register-custom-notes', draft.customNotes || '');
  setVal('bs-bt-register-physique', draft.physique || '');
  for (const entry of REGISTER_BODY_SLIDERS) {
    setOverrideSlider(entry.id, draft.bodyOverrides?.[entry.key] ?? null);
  }
  for (const entry of REGISTER_MOOD_SLIDERS) {
    setOverrideSlider(entry.id, draft.normalMoodOverrides?.[entry.key] ?? null);
  }
  setOverrideSlider('bs-bt-register-sheath', draft.sheathOffset ?? null);
  setOverrideSlider('bs-bt-register-egg-quality', draft.eggQuality ?? null);
  setOverrideSlider('bs-bt-sire-quality', draft.spermQuality ?? null);
  setOverrideSlider('bs-bt-sire-sword', draft.swordOffset ?? null);
  setVal('bs-bt-sire-volume', draft.semenVolume !== null && draft.semenVolume !== undefined ? String(draft.semenVolume) : '');
  const moodToggle = document.getElementById('bs-bt-register-mood-enabled');
  if (moodToggle instanceof HTMLInputElement && typeof draft.moodEnabled === 'boolean') {
    moodToggle.checked = draft.moodEnabled;
    registerMoodManuallyToggled = Boolean(draft.moodManuallyToggled);
  }
}

function resetRegisterSharedControlsToBlank() {
  const setVal = (id, value) => { const el = document.getElementById(id); if (el) el.value = value; };
  setVal('bs-bt-register-physique', '');
  for (const entry of REGISTER_BODY_SLIDERS) setOverrideSlider(entry.id, null);
  for (const entry of REGISTER_MOOD_SLIDERS) setOverrideSlider(entry.id, null);
  setOverrideSlider('bs-bt-register-sheath', null);
  setOverrideSlider('bs-bt-register-egg-quality', null);
  setOverrideSlider('bs-bt-sire-quality', null);
  setOverrideSlider('bs-bt-sire-sword', null);
  setVal('bs-bt-sire-volume', '');
  registerMoodManuallyToggled = false;
}

/**
 * 名字栏变更时隔离不同角色的草稿：先把上一位草稿存起，再载入当前名字的草稿（没有则重置覆写）。
 */
function handleRegisterNameChanged(ctx) {
  const chatKey = getChatKey(ctx);
  const rawName = String(document.getElementById('bs-bt-register-name')?.value || '').trim();
  const nextPerson = resolveRegistryTargetName(ctx, rawName);
  if (lastRegisterDraftPerson && lastRegisterDraftPerson !== nextPerson) {
    registerDraftStore.save(chatKey, lastRegisterDraftPerson, captureRegisterDraftFromDom(ctx));
    const saved = nextPerson ? registerDraftStore.load(chatKey, nextPerson) : null;
    if (saved) applyRegisterDraftToDom(saved);
    else resetRegisterSharedControlsToBlank();
  }
  lastRegisterDraftPerson = nextPerson;
  syncRegisterModeBanner(ctx);
}

/**
 * 精方带入入口（族谱／胎儿卡）：切至共用注册页，未建档预选精方，已有卵方进入补登精方确认。
 */
function loadSireIntoForm(ctx, name, prefill = null) {
  const chatState = getChatState(ctx, getSettings(ctx));
  const identity = resolvePersonIdentity(chatState, name);
  const record = identity.sire;
  pendingSirePrefill = prefill && name ? { name: String(name), ...prefill } : null;
  const source = record || identity.sharedBase || prefill;
  lastRegisterDraftPerson = String(name || '').trim();
  setInputValue('bs-bt-register-name', String(name || ''));
  setInputValue('bs-bt-register-race', source ? formatSireRaceDescriptor(source) : '人类');
  selectedRegisterRole = identity.isPureEgg ? 'dual' : 'sire';
  syncRegisterRoleUi();
  applySireRecordToControls(record);
  closeRacePalettePopover();
  refreshRegisterRacePalette();
  syncRegisterModeBanner(ctx);
}

/** 精子品质、剑偏移拉杆：已有档案且不是预设值时带出档案值，其余交给模型。作弊开关在变量页的调试分页 */
function applySireRecordToControls(record) {
  setOverrideSlider('bs-bt-sire-quality', record && record.spermQuality !== 1 ? record.spermQuality : null);
  setOverrideSlider('bs-bt-sire-sword', record && record.swordOffset ? record.swordOffset : null);
  const volume = document.getElementById('bs-bt-sire-volume');
  if (volume) volume.value = record?.semenVolume ? String(record.semenVolume) : '';
}

function getSireFormName() {
  return String(resolvePersonNameField(String(document.getElementById('bs-bt-register-name')?.value || '').trim()) || '').trim();
}

/**
 * 注册页的「手动指定」拉杆：不勾就交给模型（回传 null）。scale=log2 的拉杆值是以 2 为底的指数（精子品质 0.25–4），
 * offset 的拉杆值就是偏移本身。
 */
function overrideSliderParts(id) {
  const node = document.getElementById(id);
  if (!node) return null;
  return { node, manual: node.querySelector('[data-role="manual"]'), range: node.querySelector('[data-role="range"]'), output: node.querySelector('[data-role="value"]') };
}

function overrideSliderValue(node, raw) {
  return node.dataset.scale === 'log2' ? Math.round(2 ** Number(raw) * 100) / 100 : Number(raw);
}

function syncOverrideSlider(id) {
  const parts = overrideSliderParts(id);
  if (!parts?.manual || !parts.range) return;
  parts.range.disabled = !parts.manual.checked;
  if (!parts.output) return;
  if (!parts.manual.checked) {
    parts.output.textContent = '交给模型';
    return;
  }
  // 从档案带出来、使用者还没拉过的值照原样显示（对数刻度对不准 3 这类值）
  const exact = parts.node.dataset.exact;
  const value = exact !== undefined && exact !== '' ? Number(exact) : overrideSliderValue(parts.node, parts.range.value);
  // 数字之外附上文字分级，和追踪页、提示词的说法一致
  const word = id === 'bs-bt-sire-quality' ? getSpermQualityTier(value)
    : id === 'bs-bt-sire-sword' ? describeSwordOffset(value, { short: true })
      : id === 'bs-bt-register-sheath' ? describeSheathOffset(value)
        : id === 'bs-bt-register-egg-quality' ? getEggQualityTier(value)
        : (REGISTER_BODY_SLIDERS.find((entry) => entry.id === id)?.word?.(value)
          || REGISTER_MOOD_SLIDERS.find((entry) => entry.id === id)?.word?.(value)
          || '');
  const number = parts.node.dataset.scale === 'log2' ? `×${value}`
    : parts.node.dataset.scale === 'plain' ? `${value}` : `${value > 0 ? '+' : ''}${value}`;
  parts.output.textContent = word ? `${word}（${number}）` : number;
}

/** 注册页「身材与体态（手动指定）」：含连续骨架 frame 与肌肉量 muscle，移除由活力判断肌肉的旧规则 */
const REGISTER_BODY_SLIDERS = Object.freeze([
  { id: 'bs-bt-register-frame', key: 'frame', word: (value) => getFrameLabel(value) },
  { id: 'bs-bt-register-muscle', key: 'muscle', word: (value) => getMuscleLabel(value) },
  { id: 'bs-bt-register-build', key: 'build', word: (value) => getBodyBuildTextV183(value, readOverrideSlider('bs-bt-register-muscle') ?? 50) },
  { id: 'bs-bt-register-bust', key: 'bust', word: (value) => `${getCupLabel(value)} 罩杯` },
  { id: 'bs-bt-register-hip', key: 'hip', word: (value) => getHipText(value) },
  { id: 'bs-bt-register-allocation', key: 'allocationBias', word: (value) => getAllocationText(value) },
  { id: 'bs-bt-register-bust-gain', key: 'bustGain', word: (value) => `平衡时约大 ${value} 个罩杯` },
  { id: 'bs-bt-register-hip-gain', key: 'hipGain', word: (value) => `约宽 ${value} 级` },
]);

/** 注册页「常驻繁育心情（手动指定）」：区分未指定（null）与明确指定 0 */
const REGISTER_MOOD_SLIDERS = Object.freeze([
  { id: 'bs-bt-register-mood-mastery', key: 'mastery', word: () => '' },
  { id: 'bs-bt-register-mood-conception', key: 'conceptionDesire', word: () => '' },
  { id: 'bs-bt-register-mood-impregnation', key: 'impregnationDesire', word: () => '' },
  { id: 'bs-bt-register-mood-autonomy', key: 'autonomy', word: () => '' },
  { id: 'bs-bt-register-mood-confidence', key: 'confidence', word: () => '' },
]);

/** 勾了的拉杆才回传（保留明确 0）；全部没勾时为 null */
function readRegisterBodyOverrides() {
  const entries = REGISTER_BODY_SLIDERS
    .map((entry) => [entry.key, readOverrideSlider(entry.id)])
    .filter(([, value]) => value !== null);
  return entries.length > 0 ? Object.fromEntries(entries) : null;
}

function readRegisterMoodOverrides() {
  const entries = REGISTER_MOOD_SLIDERS
    .map((entry) => [entry.key, readOverrideSlider(entry.id)])
    .filter(([, value]) => value !== null);
  return entries.length > 0 ? Object.fromEntries(entries) : null;
}

function readOverrideSlider(id) {
  const parts = overrideSliderParts(id);
  if (!parts?.manual?.checked || !parts.range) return null;
  const exact = parts.node.dataset.exact;
  if (exact !== undefined && exact !== '') return Number(exact);
  return overrideSliderValue(parts.node, parts.range.value);
}

/** value 为 null 时回到「交给模型」，拉杆停在中间 */
function setOverrideSlider(id, value) {
  const parts = overrideSliderParts(id);
  if (!parts?.manual || !parts.range) return;
  const manual = value !== null && value !== undefined && Number.isFinite(Number(value));
  parts.manual.checked = manual;
  parts.range.value = String(!manual ? 0 : parts.node.dataset.scale === 'log2' ? Math.log2(Number(value)) : Number(value));
  // 记下档案的原值：拉杆刻度对不准时，没拉过就照原值存回去，不会把 3 改成 2.83
  parts.node.dataset.exact = manual ? String(Number(value)) : '';
  syncRangeFill(parts.range);
  syncOverrideSlider(id);
}

/** 拉杆已填段（1.6.7）：Chrome 的轨道渐层读 --bsbt-range-pct；Firefox 用 ::-moz-range-progress，不需要这个 */
function syncRangeFill(range) {
  if (!(range instanceof HTMLInputElement) || range.type !== 'range') return;
  const min = Number(range.min || 0);
  const max = Number(range.max || 100);
  const pct = max > min ? ((Number(range.value) - min) / (max - min)) * 100 : 0;
  range.style.setProperty('--bsbt-range-pct', `${Math.max(0, Math.min(100, pct))}%`);
}

/** 拖动时更新；重新渲染出来的拉杆由 MutationObserver 补上（程式改 value 的地方另外呼叫 syncRangeFill） */
function bindRangeFill() {
  const root = document.getElementById('bs-biotracker-settings');
  if (!root || root.dataset.rangeFill === 'true') return;
  root.dataset.rangeFill = 'true';
  const syncWithin = (node) => node.querySelectorAll?.('input[type="range"]').forEach(syncRangeFill);
  root.addEventListener('input', (event) => syncRangeFill(event.target), true);
  new MutationObserver((records) => {
    for (const record of records) {
      for (const node of record.addedNodes) {
        if (node instanceof HTMLInputElement) syncRangeFill(node);
        else if (node instanceof Element) syncWithin(node);
      }
    }
  }).observe(root, { childList: true, subtree: true });
  syncWithin(root);
}

function bindOverrideSliders() {
  document.querySelectorAll('[data-override-slider]').forEach((node) => {
    if (node.dataset.ready === 'true' || !node.id) return;
    node.dataset.ready = 'true';
    const sync = () => syncOverrideSlider(node.id);
    node.querySelector('[data-role="manual"]')?.addEventListener('change', sync);
    node.querySelector('[data-role="range"]')?.addEventListener('input', () => {
      node.dataset.exact = '';
      sync();
    });
    sync();
  });
}

/** 「直接写入」那两项各自需要的名字，勾了就必须填 */
const SPECIAL_FETUS_NAME_FIELDS = {
  rebirth: { inputId: 'bs-bt-special-rebirth', label: '胎内回归', missing: '请填写回到子宫里的那个人' },
  surrogacy: { inputId: 'bs-bt-special-surrogacy', label: '代孕／托卵', missing: '请填写提供卵的那个人' },
};

/**
 * 注册页「特殊胎儿来历」的勾选。
 *
 * 每一项都是一个勾选盒；勾了「直接写入」的两项还要各自填一个名字，勾了「交给模型」的
 * 四项只转成提示词。差别在 registry.js 那侧处理，这里只负责收集与检查必填。
 * 一项都没勾时回传 null，让注册路径跟以前完全一样，不多塞任何提示词。
 *
 * @returns {{request: object|null, error: string}} error 非空时代表勾了却没填名字
 */
function getSpecialFetusRequest() {
  const checked = (key) => Boolean(document.querySelector(`[data-special-toggle="${key}"]`)?.checked);
  const names = {};
  for (const [key, field] of Object.entries(SPECIAL_FETUS_NAME_FIELDS)) {
    if (!checked(key)) continue;
    const value = String(document.getElementById(field.inputId)?.value || '').trim();
    if (!value) return { request: null, error: `${field.label}：${field.missing}。` };
    names[key] = value;
  }
  const hints = Array.from(document.querySelectorAll('[data-special-hint]'))
    .filter((input) => input.checked)
    .map((input) => String(input.getAttribute('data-special-hint') || ''))
    .filter(Boolean);
  if (!names.rebirth && !names.surrogacy && hints.length === 0) return { request: null, error: '' };
  return { request: { rebirth: names.rebirth || '', surrogacy: names.surrogacy || '', hints }, error: '' };
}

/** 注册完成后回头看勾的特殊来历有没有真的落到胎儿身上，没有就回一句提醒 */
function describeMissingSpecialFetus(request, character) {
  if (!request) return '';
  const fetuses = character?.profile?.pregnant?.fetuses;
  if (!Array.isArray(fetuses) || fetuses.length === 0) return '注意：本次注册没有产生妊娠，勾选的特殊胎儿来历未套用。';
  const missing = [];
  const has = (predicate) => fetuses.some(predicate);
  if (request.rebirth && !has((item) => Array.isArray(item?.tags) && item.tags.includes('rebirth'))) missing.push('胎内回归');
  if (request.surrogacy && !has((item) => String(item?.provider || '').trim())) missing.push('代孕／托卵');
  const hintChecks = {
    chimera: (item) => Boolean(item?.chimera),
    identical: (item) => Array.isArray(item?.tags) && item.tags.includes('identical'),
    superfetation: (item) => Array.isArray(item?.tags) && item.tags.includes('superfetation'),
    nested: (item) => Array.isArray(item?.tags) && item.tags.includes('nested'),
  };
  const hintLabels = { chimera: '嵌合体', identical: '同卵多胎', superfetation: '异期复孕', nested: '孕中孕' };
  for (const key of Array.isArray(request.hints) ? request.hints : []) {
    if (hintChecks[key] && !has(hintChecks[key])) missing.push(hintLabels[key]);
  }
  if (missing.length === 0) return '';
  return `注意：模型没有实现 ${missing.join('、')}，可重跑一次注册。`;
}

function readInitialCognitionRows() {
  return [...document.querySelectorAll('#bs-bt-initial-cognition-rows .bs-bt-cognition-row')].map((row) => ({
    time: row.querySelector('[data-cognition-time]').value.trim(),
    method: row.querySelector('[data-cognition-method]').value,
    content: row.querySelector('[data-cognition-content]').value.trim(),
  })).filter((x) => x.time || x.content);
}

function addInitialCognitionRow() {
  const container = document.getElementById('bs-bt-initial-cognition-rows');
  if (!container) return;
  const row = document.createElement('div');
  row.className = 'bs-bt-cognition-row settings_section';
  row.innerHTML = `<label>故事日期<input class="text_pole" data-cognition-time placeholder="例如：旅途第六日" /></label>
    <label>认知方式<select class="text_pole" data-cognition-method>${['亲历／自觉','猜测／自算','被告知','检测','诊察','经历／心境'].map((label,i) => `<option value="${COGNITION_METHODS[i]}">${label}</option>`).join('')}</select></label>
    <label>认知内容<textarea class="text_pole bs-bt-textarea" rows="2" data-cognition-content placeholder="她从什么线索得知了什么、如何相信或误解"></textarea></label>
    <button type="button" class="menu_button" data-cognition-remove>移除此笔</button>`;
  row.querySelector('[data-cognition-remove]').addEventListener('click', () => row.remove());
  container.append(row);
}

function readReproductiveControls(settings) {
  const next = { ...normalizeReproductiveSettings(settings.reproductiveSettings) };
  for (const key of [...REPRODUCTIVE_EDITOR_FIELDS.map(([fieldKey]) => fieldKey), 'selfTestLevel']) {
    const node = document.getElementById(`bs-bt-reproductive-${key}`);
    if (!node) continue;
    const value = Number(node.value);
    if (!node.value.trim() || !Number.isFinite(value)) throw new Error('生殖世界基准必须填有效数值。');
    next[key] = value;
  }
  return normalizeReproductiveSettings(next);
}

// 生殖世界基准的栏位（世界物理与生理规则）；第三栏为 true 的是 0～1 的比率
const REPRODUCTIVE_EDITOR_FIELDS = Object.freeze([
  ['condomCapacity', '套子容量（与精液量同单位）', false],
  ['condomReliability', '套子可靠度（0～1）', true],
  ['ovulationExtraEggsMax', '世界上限：促排卵最多多排几颗（0～9）', false],
  ['twinningMaxMultiplier', '世界上限：促分裂最高倍率（同卵机率乘几倍，1～50）', false],
  ['chimeraMaxMultiplier', '世界上限：促嵌合最高倍率（融合机率乘几倍，1～50）', false],
  ['intimacyHalfLifeDays', '契合度半衰期（天）', false],
  ['intimacyBaseline', '契合度基准值（还不熟悉的身体，越大越难熟）', false],
  ['intimacyDedupeHours', '同一场插入的去重间隔（小时）', false],
  ['sireReserveHalfLifeHours', '精方存量回复半衰期（小时，人类；再乘物种经期倍率）', false],
  ['sireReserveDrain', '每次射精耗掉的存量（0～1）', true],
  ['diapauseRate', '精方诱发滞育机率（0～1，带沉睡之种的精方受孕后胚胎先睡；0 关闭）', true],
]);

// 与提示词窗口／纪录容量相关的栏位放在「系统」分页，仍共用 reproductiveSettings 存档键
const RECORD_LIMIT_SYSTEM_FIELDS = Object.freeze([
  ['fetalEventCap', '胎儿事件：每次妊娠最多保存（10～200，超过时最旧、没钉选的并进摘要）', 10, 200],
  ['fetalEventWindow', '胎儿事件：每轮送出最近几条（0～30，0 只送钉选与摘要）', 0, 30],
  ['cognitionCap', '认知纪录：跨周期永久滚动最多保存（10～200）', 10, 200],
  ['cognitionWindow', '认知纪录：每轮送出最近几条（0～30）', 0, 30],
  ['recordPinCap', '钉选上限（两堆各自，0～10，超过时保留最新的）', 0, 10],
]);

function renderReproductiveControls(settings) {
  const node = document.getElementById('bs-bt-reproductive-controls');
  if (!node) return;
  const c = normalizeReproductiveSettings(settings.reproductiveSettings);
  node.innerHTML = REPRODUCTIVE_EDITOR_FIELDS.map(([key, label, isRate]) => `<label><span class="bs-bt-reproductive-head"><span>${label}</span><span class="bs-bt-race-editor-badge">${escapeHtml(getEditorFieldSource('reproductiveSettings', undefined, key))}</span></span><input id="bs-bt-reproductive-${key}" class="text_pole" type="number" step="any" min="0"${isRate ? ' max="1"' : ''} value="${c[key]}" /></label>`).join('')
    + `<label><span class="bs-bt-reproductive-head"><span>自行验孕（验孕棒、试纸或等效手段；与产检无关）</span><span class="bs-bt-race-editor-badge">${escapeHtml(getEditorFieldSource('reproductiveSettings', undefined, 'selfTestLevel'))}</span></span><select id="bs-bt-reproductive-selfTestLevel" class="text_pole">${SELF_TEST_LEVELS.map(([value, text]) => `<option value="${value}"${value === c.selfTestLevel ? ' selected' : ''}>${text}</option>`).join('')}</select></label>`;
  node.dataset.initialized = 'true';
}

function renderRecordLimitControls(settings) {
  const node = document.getElementById('bs-bt-record-limit-controls');
  if (!node) return;
  const c = normalizeReproductiveSettings(settings.reproductiveSettings);
  node.innerHTML = RECORD_LIMIT_SYSTEM_FIELDS.map(([key, label, min, max]) => `<label><span class="bs-bt-reproductive-head"><span>${label}</span></span><input id="bs-bt-system-record-${key}" class="text_pole" type="number" step="1" min="${min}" max="${max}" value="${c[key]}" /></label>`).join('');
  node.dataset.initialized = 'true';
}

function readRecordLimitControlsInto(settings) {
  const next = { ...normalizeReproductiveSettings(settings.reproductiveSettings) };
  let found = false;
  for (const [key] of RECORD_LIMIT_SYSTEM_FIELDS) {
    const node = document.getElementById(`bs-bt-system-record-${key}`);
    if (!(node instanceof HTMLInputElement)) continue;
    found = true;
    const value = Number(node.value);
    if (node.value.trim() && Number.isFinite(value)) next[key] = value;
  }
  if (found) settings.reproductiveSettings = normalizeReproductiveSettings(next);
}

/** 选填的数字栏：空白回 null */
function readOptionalNumber(id) {
  const text = String(document.getElementById(id)?.value ?? '').trim();
  return text && Number.isFinite(Number(text)) ? Number(text) : null;
}

function getRegisterFormValues(ctx = getContextSafe()) {
  const sourceChildKey = String(document.getElementById('bs-bt-register-source')?.value || '');
  const rawTargetName = String(document.getElementById('bs-bt-register-name')?.value || '').trim();
  const volumeChoice = String(document.getElementById('bs-bt-sire-volume')?.value || '');
  const moodToggle = document.getElementById('bs-bt-register-mood-enabled');
  return {
    role: normalizeRegisterRole(selectedRegisterRole),
    targetName: resolveRegistryTargetName(ctx, rawTargetName),
    rawTargetName,
    declaredRace: String(document.getElementById('bs-bt-register-race')?.value || '').trim(),
    customNotes: String(document.getElementById('bs-bt-register-custom-notes')?.value || '').trim(),
    physique: normalizePhysique(document.getElementById('bs-bt-register-physique')?.value, null),
    initialCognitionRecords: readInitialCognitionRows(),
    specialFetus: getSpecialFetusRequest(),
    useGestationModifier: Boolean(document.getElementById('bs-bt-register-gestation-modifier')?.checked),
    gestationModifierMultiplier: Number(document.getElementById('bs-bt-register-gestation-multiplier')?.value ?? 1),
    gestationTargetDays: readOptionalNumber('bs-bt-register-gestation-days'),
    laborSpeedMultiplier: readOptionalNumber('bs-bt-register-labor-speed'),
    needSpeedMultiplier: document.getElementById('bs-bt-register-need-speed')?.validity.badInput ? NaN : readOptionalNumber('bs-bt-register-need-speed'),
    sheathOffset: readOverrideSlider('bs-bt-register-sheath'),
    outletLayout: String(document.getElementById('bs-bt-register-outlet')?.value || '') || null,
    pouch: ({ on: true, off: false })[String(document.getElementById('bs-bt-register-pouch')?.value || '')] ?? null,
    spermStorage: ['on', 'off'].includes(String(document.getElementById('bs-bt-register-sperm-storage')?.value || '')) ? document.getElementById('bs-bt-register-sperm-storage').value : null,
    eggQuality: readOverrideSlider('bs-bt-register-egg-quality'),
    birthday: readBirthdayPicker('bs-bt-register-birthday'),
    bodyOverrides: readRegisterBodyOverrides(),
    moodEnabled: moodToggle instanceof HTMLInputElement ? Boolean(moodToggle.checked) : null,
    normalMoodOverrides: readRegisterMoodOverrides(),
    spermQuality: readOverrideSlider('bs-bt-sire-quality'),
    swordOffset: readOverrideSlider('bs-bt-sire-sword'),
    semenVolume: volumeChoice ? Number(volumeChoice) : null,
    skillPrompt: String(document.getElementById('bs-bt-register-skill-prompt')?.value || '').trim(),
    sourceChildKey,
    sourceChild: decodeRegisterChildSource(sourceChildKey),
  };
}

function getWorldbookFilterInputNames(ctx) {
  const settings = getSettings(ctx);
  const mode = normalizeWorldbookMode(settings.trackerWorldbookMode);
  if (mode === 'allowlist_all') return parseWorldbookExcludeNamesInput(settings.trackerWorldbookIncludeNames);
  return parseWorldbookExcludeNamesInput(settings.trackerWorldbookExcludeNames);
}

function getGlobalWorldbookFilterInputNames(ctx) {
  const settings = getSettings(ctx);
  const mode = normalizeWorldbookMode(settings.trackerWorldbookMode);
  if (mode === 'allowlist_all') return parseWorldbookExcludeNamesInput(settings.trackerGlobalWorldbookIncludeNames);
  return parseWorldbookExcludeNamesInput(settings.trackerGlobalWorldbookExcludeNames);
}

function formatGlobalWorldbookSelectionName(bookName, entryName) {
  return `${String(bookName || '').trim()} :: ${String(entryName || '').trim()}`;
}

function syncWorldbookFilterInput(ctx) {
  const settings = getSettings(ctx);
  const mode = normalizeWorldbookMode(settings.trackerWorldbookMode);
  const label = document.getElementById('bs-bt-worldbook-filter-input-label');
  const input = document.getElementById('bs-bt-worldbook-filter-input');
  const names = getWorldbookFilterInputNames(ctx);
  const globalLabel = document.getElementById('bs-bt-global-worldbook-filter-input-label');
  const globalInput = document.getElementById('bs-bt-global-worldbook-filter-input');
  const globalNames = getGlobalWorldbookFilterInputNames(ctx);
  if (label) label.textContent = mode === 'allowlist_all' ? '角色可参考' : '角色可排除';
  if (globalLabel) globalLabel.textContent = mode === 'allowlist_all' ? '全域可参考' : '全域可排除';
  if (input) {
    input.value = names.join('\n');
    input.placeholder = mode === 'allowlist_all'
      ? '每行一个条目名。参考模式下，仅这些条目会传给 tracker；即使它们目前是 disabled 也会保留。'
      : '每行一个条目名。主流模式下只送酒馆这一刻触发的条目，这些条目会被排除（主流快照里含模板语法的条目除外）。';
  }
  if (globalInput) {
    globalInput.value = globalNames.join('\n');
    globalInput.placeholder = mode === 'allowlist_all'
      ? '每行一个“书名 :: 条目名”。参考模式下，仅这些全域条目会传给 tracker。'
      : '每行一个“书名 :: 条目名”。主流模式下，这些全域条目会被排除。';
  }
}

function trimMainflowSnapshotContent(content) {
  return String(content || '');
}

function normalizeMainflowSnapshotMessages(messages) {
  return (Array.isArray(messages) ? messages : [])
    .filter((message) => message && typeof message === 'object')
    .slice(-MAX_MAINFLOW_SNAPSHOT_MESSAGES)
    .map((message) => ({
      role: String(message.role || 'user'),
      content: trimMainflowSnapshotContent(message.content ?? message.text ?? ''),
      name: message.name ? String(message.name) : undefined,
    }))
    .filter((message) => message.content);
}

function captureMainflowRequestBody(body, source = 'fetch') {
  if (!body || typeof body !== 'object') return false;
  const messages = normalizeMainflowSnapshotMessages(body.messages);
  if (messages.length === 0) return false;
  // 记录快照所属聊天，读取侧按当前聊天校验，防止跨聊天复用旧上下文；
  // 拿不到聊天绑定的快照不可信，直接不写
  let chatKey = '';
  try {
    const stCtx = getHostContext();
    if (stCtx) chatKey = getChatKey(stCtx);
  } catch {}
  if (!chatKey) return false;
  globalThis[MAINFLOW_CONTEXT_SNAPSHOT_KEY] = {
    source,
    capturedAt: Date.now(),
    model: body.model ? String(body.model) : '',
    chatKey,
    messages,
  };
  globalThis[DEBUG_LAST_MAINFLOW_SNAPSHOT_KEY] = globalThis[MAINFLOW_CONTEXT_SNAPSHOT_KEY];
  return true;
}

function parseJsonText(value) {
  if (!value || typeof value !== 'string') return null;
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}

function parseFetchBodyFromInit(init) {
  const raw = init?.body;
  return parseJsonText(raw);
}

async function parseFetchBodyFromRequest(input) {
  if (!input || typeof input !== 'object' || typeof input.clone !== 'function') return null;
  try {
    return await input.clone().json();
  } catch {
    return null;
  }
}

// 只在宿主正式生成期间收快照，见 mainflow_capture_gate.js
const mainflowCaptureGate = createMainflowCaptureGate();

function installMainflowRequestCapture(ctx) {
  if (globalThis[FETCH_CAPTURE_READY_KEY] || typeof globalThis.fetch !== 'function') return;
  const source = ctx?.eventSource;
  const types = ctx?.eventTypes || ctx?.event_types || {};
  if (!source || typeof source.on !== 'function') return;
  source.on(types.GENERATION_STARTED || 'generation_started', mainflowCaptureGate.onGenerationStarted);
  source.on(types.GENERATION_STOPPED || 'generation_stopped', mainflowCaptureGate.onGenerationEnded);
  source.on(types.GENERATION_ENDED || 'generation_ended', mainflowCaptureGate.onGenerationEnded);
  const originalFetch = globalThis.fetch.bind(globalThis);
  globalThis[ORIGINAL_FETCH_KEY] = originalFetch;
  globalThis.fetch = async (...args) => {
    if (!isOwnRequest(args[1]) && !isMvuExtraAnalysisInFlight()) {
      try {
        const body = parseFetchBodyFromInit(args[1]) || await parseFetchBodyFromRequest(args[0]);
        if (mainflowCaptureGate.accepts(body) && captureMainflowRequestBody(body, 'fetch')) mainflowCaptureGate.close();
      } catch (error) {
        console.warn('[BS BioTracker] mainflow request capture failed', error);
      }
    }
    return originalFetch(...args);
  };
  globalThis[FETCH_CAPTURE_READY_KEY] = true;
}

// MVU 额外模型解析的请求也会走 fetch，且发生在正文出完、追踪延迟之后；
// 若让它覆盖主流 request 快照，mainflow 模式的追踪上下文会被 MVU 的更新提示词污染。
function isMvuExtraAnalysisInFlight() {
  try {
    const mvu = globalThis.Mvu || globalThis.parent?.Mvu;
    return typeof mvu?.isDuringExtraAnalysis === 'function' && mvu.isDuringExtraAnalysis() === true;
  } catch {
    return false;
  }
}

// skill 化条目的 comment 可能带多行 meta，入名单前统一清洗成单行标题
function normalizeWorldbookNameList(names) {
  return Array.from(
    new Set(
      (Array.isArray(names) ? names : [])
        .map((item) => sanitizeWorldbookEntryDisplayName(item))
        .filter(Boolean),
    ),
  );
}

function saveWorldbookExcludeNamesFromList(ctx, names) {
  const normalized = normalizeWorldbookNameList(names);
  const settings = getSettings(ctx);
  settings.trackerWorldbookExcludeNames = normalized.join('\n');
  syncWorldbookFilterInput(ctx);
  saveSettings(ctx);
  updateMainFlowPrompt(ctx);
  resetPoller(ctx, trackerDeps);
}

function saveWorldbookIncludeNamesFromList(ctx, names) {
  const normalized = normalizeWorldbookNameList(names);
  const settings = getSettings(ctx);
  settings.trackerWorldbookIncludeNames = normalized.join('\n');
  syncWorldbookFilterInput(ctx);
  saveSettings(ctx);
  updateMainFlowPrompt(ctx);
  resetPoller(ctx, trackerDeps);
}

function saveGlobalWorldbookExcludeNamesFromList(ctx, names) {
  const normalized = normalizeWorldbookNameList(names);
  const settings = getSettings(ctx);
  settings.trackerGlobalWorldbookExcludeNames = normalized.join('\n');
  syncWorldbookFilterInput(ctx);
  saveSettings(ctx);
  updateMainFlowPrompt(ctx);
  resetPoller(ctx, trackerDeps);
}

function saveGlobalWorldbookIncludeNamesFromList(ctx, names) {
  const normalized = normalizeWorldbookNameList(names);
  const settings = getSettings(ctx);
  settings.trackerGlobalWorldbookIncludeNames = normalized.join('\n');
  syncWorldbookFilterInput(ctx);
  saveSettings(ctx);
  updateMainFlowPrompt(ctx);
  resetPoller(ctx, trackerDeps);
}

function applyWorldbookFilterSelection(ctx, entries = []) {
  latestWorldbookEntries = Array.isArray(entries) ? entries : [];
  renderWorldbookEntryList(ctx, latestWorldbookEntries);
}

function applyGlobalWorldbookFilterSelection(ctx, entries = []) {
  latestGlobalWorldbookEntries = Array.isArray(entries) ? entries : [];
  renderWorldbookEntryList(ctx, latestGlobalWorldbookEntries, { scope: 'global' });
}

function setWorldbookScopeTab(scope = 'character') {
  selectedWorldbookScopeTab = scope === 'global' ? 'global' : 'character';
  document.querySelectorAll('#bs-bt-worldbook-scope-tabs [data-worldbook-scope-tab]').forEach((node) => {
    node.classList.toggle('is-active', node.dataset.worldbookScopeTab === selectedWorldbookScopeTab);
  });
  document.querySelectorAll('#bs-bt-view-worldbook-filter [data-worldbook-scope-panel]').forEach((node) => {
    node.classList.toggle('is-active', node.dataset.worldbookScopePanel === selectedWorldbookScopeTab);
  });
}

function renderWorldbookEntryList(ctx, entries = [], { scope = 'character' } = {}) {
  const isGlobal = scope === 'global';
  const container = document.getElementById(isGlobal ? 'bs-bt-global-worldbook-entry-list' : 'bs-bt-worldbook-entry-list');
  const title = isGlobal
    ? document.getElementById('bs-bt-global-worldbook-title')
    : document.querySelector('#bs-bt-view-worldbook-filter .bs-bt-status-title');
  const searchInput = document.getElementById(isGlobal ? 'bs-bt-global-worldbook-entry-search' : 'bs-bt-worldbook-entry-search');
  if (!container) return;
  const settings = getSettings(ctx);
  const mode = normalizeWorldbookMode(settings.trackerWorldbookMode);
  const activeSearch = isGlobal ? globalWorldbookEntrySearch : worldbookEntrySearch;
  if (searchInput && searchInput.value !== activeSearch) searchInput.value = activeSearch;
  const selected = new Set(isGlobal ? getGlobalWorldbookFilterInputNames(ctx) : getWorldbookFilterInputNames(ctx));

  const normalizedEntries = [];
  for (const item of (Array.isArray(entries) ? entries : [])) {
    if (!item) continue;
    if (typeof item === 'string') {
      const name = item.trim();
      if (name && !normalizedEntries.find((e) => e.name === name)) normalizedEntries.push({ name, mode: '' });
    } else if (item.name) {
      const name = String(item.name).trim();
      const bookName = String(item.bookName || '').trim();
      const source = String(item.source || '').trim();
      // 附加知识书也按「书名 :: 条目名」展示，避免多本书条目撞名
      const selectionName = (isGlobal || source === 'additional' || bookName)
        ? (item.selectionName || formatGlobalWorldbookSelectionName(bookName, name))
        : name;
      if (name && !normalizedEntries.find((e) => e.selectionName === selectionName)) {
        normalizedEntries.push({ name, bookName, selectionName, mode: item.mode || '', source });
      }
    }
  }
  const keyword = String(activeSearch || '').trim().toLowerCase();
  const filteredEntries = keyword
    ? normalizedEntries.filter((entry) =>
      String(entry?.name || '').toLowerCase().includes(keyword)
      || String(entry?.bookName || '').toLowerCase().includes(keyword)
      || String(entry?.mode || '').toLowerCase().includes(keyword))
    : normalizedEntries;

  container.innerHTML = '';
  if (title) {
    title.textContent = isGlobal
      ? (mode === 'allowlist_all' ? '全域世界书条目（仅供参考）' : '全域世界书条目')
      : (mode === 'allowlist_all' ? '角色世界书（主书+附加）条目（仅供参考）' : '角色世界书（主书+附加）条目');
  }

  if (normalizedEntries.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'bs-bt-connect-status';
    empty.textContent = isGlobal
      ? '目前没有启用中的全域世界书条目（若已在设置勾选全局书仍为空，请回报宿主环境）'
      : '当前角色主世界书/附加知识书暂无可识别条目';
    container.appendChild(empty);
    return;
  }

  if (filteredEntries.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'bs-bt-connect-status';
    empty.textContent = '没有匹配当前搜索条件的条目';
    container.appendChild(empty);
    return;
  }

  for (const entryObj of filteredEntries) {
    const { name, bookName, selectionName = name, mode } = entryObj;
    const label = document.createElement('label');
    label.className = 'bs-bt-theme-option';
    label.style.display = 'grid';
    label.style.gridTemplateColumns = '20px minmax(0, 1fr)';
    label.style.alignItems = 'start';
    label.style.gap = '8px';

    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.checked = worldbookSelectionMatches(selected, selectionName, name);

    const toggleEntrySelection = () => {
      const nextSelected = new Set(isGlobal ? getGlobalWorldbookFilterInputNames(ctx) : getWorldbookFilterInputNames(ctx));
      if (worldbookSelectionMatches(nextSelected, selectionName, name)) {
        // 清掉「书名 :: 条目名」与裸名两种写法的残留
        nextSelected.delete(selectionName);
        nextSelected.delete(name);
      } else {
        nextSelected.add(selectionName);
      }
      if (normalizeWorldbookMode(getSettings(ctx).trackerWorldbookMode) === 'allowlist_all') {
        if (isGlobal) saveGlobalWorldbookIncludeNamesFromList(ctx, Array.from(nextSelected));
        else saveWorldbookIncludeNamesFromList(ctx, Array.from(nextSelected));
      } else {
        if (isGlobal) saveGlobalWorldbookExcludeNamesFromList(ctx, Array.from(nextSelected));
        else saveWorldbookExcludeNamesFromList(ctx, Array.from(nextSelected));
      }
      renderWorldbookEntryList(ctx, isGlobal ? latestGlobalWorldbookEntries : latestWorldbookEntries, { scope });
    };

    label.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      toggleEntrySelection();
    });
    // 手机 WebView 上 click 偶尔被吞；补 pointerup 兜底
    label.addEventListener('pointerup', (event) => {
      if (event.pointerType === 'mouse') return;
      event.preventDefault();
      event.stopPropagation();
      toggleEntrySelection();
    }, { passive: false });

    const textWrap = document.createElement('div');
    textWrap.style.display = 'flex';
    textWrap.style.flexWrap = 'wrap';
    textWrap.style.gap = '3px 8px';
    textWrap.style.overflowWrap = 'anywhere';
    textWrap.style.alignItems = 'baseline';

    if (bookName) {
      const bookBadge = document.createElement('span');
      bookBadge.textContent = `[${bookName}]`;
      bookBadge.style.fontSize = '0.8em';
      textWrap.appendChild(bookBadge);
    }

    if (mode) {
      const badge = document.createElement('span');
      badge.textContent = mode === 'always' ? '[常駐]' : (mode === 'keyword' ? '[關鍵字]' : `[${mode}]`);
      badge.style.fontSize = '0.8em';
      textWrap.appendChild(badge);
    }

    const text = document.createElement('span');
    text.textContent = name;
    text.style.wordBreak = 'break-word';
    textWrap.appendChild(text);

    label.appendChild(checkbox);
    label.appendChild(textWrap);
    container.appendChild(label);
  }
}

const MAINFLOW_PROMPT_TOKEN_INPUT_KEY = '__bs_biotracker_mainflow_prompt_token_input__';
const MAINFLOW_PROMPT_TOKEN_COUNT_CACHE_KEY = '__bs_biotracker_mainflow_prompt_token_count_cache__';

function estimateTokens(text) {
  const value = String(text || '');
  // 用主线中英混排样本校准。JSON 分隔符和数字比连续英文键名更耗 token。
  let units = 0;
  for (const char of value) {
    if (char.codePointAt(0) > 127) units += 89;
    else if (/[a-zA-Z]/.test(char)) units += 29;
    else units += 49;
  }
  return Math.ceil(units / 100);
}

function formatTokenEstimate(value, approximate = true) {
  const tokens = Math.max(0, Math.round(Number(value) || 0));
  const prefix = approximate ? '~' : '';
  return tokens >= 1000 ? `${prefix}${(tokens / 1000).toFixed(tokens >= 10000 ? 0 : 1)}k` : `${prefix}${tokens}`;
}

function getHostTokenCounter() {
  const ctx = getContextSafe();
  if (typeof ctx?.getTokenCountAsync === 'function') return { owner: ctx, count: ctx.getTokenCountAsync };
  if (typeof ctx?.tokenizers?.getTokenCountAsync === 'function') return { owner: ctx.tokenizers, count: ctx.tokenizers.getTokenCountAsync };
  return null;
}

function queueHostTokenCount(input, settings) {
  if (!input?.text || !input.key) return;
  const existing = globalThis[MAINFLOW_PROMPT_TOKEN_COUNT_CACHE_KEY] || {};
  if (existing.key === input.key || existing.pendingKey === input.key) return;
  const tokenizer = getHostTokenCounter();
  if (!tokenizer) return;
  globalThis[MAINFLOW_PROMPT_TOKEN_COUNT_CACHE_KEY] = { ...existing, pendingKey: input.key };
  Promise.resolve().then(() => tokenizer.count.call(tokenizer.owner, input.text))
    .then((count) => {
      const tokenCount = Number(count);
      const current = globalThis[MAINFLOW_PROMPT_TOKEN_COUNT_CACHE_KEY] || {};
      if (current.pendingKey !== input.key) return;
      if (!Number.isFinite(tokenCount) || tokenCount < 1) throw new Error('invalid host token count');
      globalThis[MAINFLOW_PROMPT_TOKEN_COUNT_CACHE_KEY] = {
        ...current,
        key: input.key,
        tokenCount: Math.round(tokenCount),
        source: 'host tokenizer',
        pendingKey: '',
      };
      updateBatteryIndicator(settings);
      updateSignalIndicator(settings);
    })
    .catch((error) => {
      const current = globalThis[MAINFLOW_PROMPT_TOKEN_COUNT_CACHE_KEY] || {};
      if (current.pendingKey !== input.key) return;
      console.warn('[BS BioTracker] host token count failed; using local estimate', error);
      globalThis[MAINFLOW_PROMPT_TOKEN_COUNT_CACHE_KEY] = {
        ...current,
        key: input.key,
        tokenCount: estimateTokens(input.text),
        source: 'local estimate',
        pendingKey: '',
      };
      updateBatteryIndicator(settings);
      updateSignalIndicator(settings);
    });
}

function updateBatteryIndicator(settings = null) {
  const icons = document.getElementById('bs-bt-status-icons');
  const fill = document.getElementById('bs-bt-battery-fill');
  if (!icons || !fill) return;
  const budget = Math.max(500, Math.floor(Number(settings?.trackerTokenBudget) || DEFAULT_SETTINGS.trackerTokenBudget));
  const injected = globalThis[MAINFLOW_PROMPT_TOKEN_INPUT_KEY];
  const input = {
    text: String(injected?.prompt || ''),
    key: injected?.capturedAt ? String(injected.capturedAt) : '',
  };
  const cache = globalThis[MAINFLOW_PROMPT_TOKEN_COUNT_CACHE_KEY] || {};
  const usingCachedCount = cache.key === input.key && Number.isFinite(Number(cache.tokenCount));
  const tokenCount = usingCachedCount ? Number(cache.tokenCount) : estimateTokens(input.text);
  const source = usingCachedCount ? String(cache.source || 'local estimate') : 'local estimate';
  const usageRatio = tokenCount / budget;
  const chargeRatio = Math.max(0, 1 - usageRatio);
  // 外框内缘是 x=2~24，填充从 x=4 起，满格宽 18 才会左右各留 2 的等宽空隙；
  // 旧的 16 让满格右侧多空 2，看起来像没充满
  const width = Math.round(18 * chargeRatio);
  fill.setAttribute('width', String(width));
  icons.dataset.batteryState = usageRatio >= 1 ? 'critical' : usageRatio >= 0.75 ? 'low' : usageRatio >= 0.45 ? 'mid' : 'high';
  const tooltipText = input.text
    ? `BioTracker 主流注入 ${formatTokenEstimate(tokenCount, source !== 'host tokenizer')} / ${budget.toLocaleString()} token（${source === 'host tokenizer' ? '宿主计数' : '本地估算，按 o200k_base 校准，其他分词器可能偏高或偏低'}）；仅作注意力预算警示`
    : `尚无追踪请求；注意力预算 ${budget.toLocaleString()} token`;
  icons.setAttribute('aria-label', tooltipText);
  icons.dataset.tooltip = tooltipText;
  icons.removeAttribute('title');
  if (input.text && !usingCachedCount) queueHostTokenCount(input, settings);
}

function syncRacePhysiologyOverrides(settings, ctx = getContextSafe()) {
  // 先把旧键收敛成基名再套用：覆写一律按基名生效，键位不一致的旧资料
  // 会变成删不掉的幽灵覆写（早期版本存下的「人类」就是这样从百科里消失的）。
  if (settings) {
    settings.racePhysiologyOverrides = normalizeRaceOverrideMap(settings.racePhysiologyOverrides);
    settings.derivedTypeOverrides = normalizeDerivedOverrideMap(settings.derivedTypeOverrides);
  }
  syncCardSettings(ctx, settings);
}

function isEditingCard() {
  return document.getElementById('bs-bt-world-setting-target')?.value === 'card';
}

function getEncyclopediaEditorSettings(ctx = getContextSafe()) {
  const settings = getSettings(ctx);
  return isEditingCard() ? getEffectiveSettings(ctx, settings) : settings;
}

function getEditorOverrideMap(ctx, key) {
  return isEditingCard() ? (getCardSettings(ctx)?.[key] || {}) : (getSettings(ctx)[key] || {});
}

function getEditorFieldSource(key, name, field) {
  const ctx = getContextSafe();
  const settings = getSettings(ctx);
  if (isEditingCard()) return getSettingSource(ctx, settings, key, name, field);
  const value = name === undefined ? settings[key] : settings[key]?.[name];
  return Object.hasOwn(value || {}, field) ? '全域覆盖' : '内置';
}

async function saveEncyclopediaPatch(ctx, patch) {
  const touchesCalendar = typeof patch === 'function' || (patch && typeof patch === 'object' && Object.prototype.hasOwnProperty.call(patch, 'calendar'));
  const chatState = touchesCalendar ? getChatState(ctx, getSettings(ctx)) : null;
  if (isEditingCard()) {
    const applyCardPatch = async () => {
      await updateCardSettings(ctx, patch);
      syncRacePhysiologyOverrides(getSettings(ctx), ctx);
    };
    if (touchesCalendar && chatState) await runWithThermalSettlement(chatState, applyCardPatch);
    else await applyCardPatch();
  } else {
    const applyPatch = () => {
      Object.assign(getSettings(ctx), typeof patch === 'function' ? patch(getSettings(ctx)) : patch);
      syncRacePhysiologyOverrides(getSettings(ctx), ctx);
    };
    if (touchesCalendar && chatState) runWithThermalSettlement(chatState, applyPatch);
    else applyPatch();
  }
  saveSettings(ctx);
  updateMainFlowPrompt(ctx);
  renderRaceEncyclopediaPage(ctx);
}

async function runWorldSettingAction(ctx, action) {
  const controls = [...document.querySelectorAll('#bs-bt-view-race-encyclopedia button, #bs-bt-world-setting-target, #bs-bt-catalog-checklist input')];
  const disabled = controls.map(node => node.disabled);
  controls.forEach(node => { node.disabled = true; });
  try { await action(); }
  catch (error) { globalThis.toastr?.error?.(error.message); }
  finally {
    controls.forEach((node, index) => { node.disabled = disabled[index]; });
    renderRaceEncyclopediaPage(ctx);
  }
}

function listOverrideInventory(settings) {
  const races = Object.keys(settings?.racePhysiologyOverrides || {})
    .sort((a, b) => a.localeCompare(b, 'zh-Hans-CN'))
    .map((name) => ({ kind: 'race', name }));
  const derivedTypes = Object.keys(settings?.derivedTypeOverrides || {})
    .sort((a, b) => a.localeCompare(b, 'zh-Hans-CN'))
    .map((name) => ({ kind: 'derived', name }));
  return [...races, ...derivedTypes];
}

async function clearOverrideEntry(ctx, kind, name) {
  if (!ctx || !name) return;
  const key = kind === 'derived' ? 'derivedTypeOverrides' : 'racePhysiologyOverrides';
  const remove = kind === 'derived' ? removeDerivedOverrideEntry : removeRaceOverrideEntry;
  await saveEncyclopediaPatch(ctx, current => ({ [key]: remove(current[key], name) }));
}

async function clearAllOverrideEntries(ctx) {
  if (!ctx) return;
  await saveEncyclopediaPatch(ctx, { racePhysiologyOverrides: {}, derivedTypeOverrides: {} });
}

function getRaceCatalogSelection(settings) {
  const raw = normalizeRaceCatalogSelection(settings?.raceCatalogSelection);
  const races = raw
    ? getRaceEncyclopediaList().filter((race) => raw.races.includes(race))
    : [...getRaceEncyclopediaList()];
  const derivedTypes = raw
    ? DERIVED_ENCYCLOPEDIA_LIST.filter((type) => raw.derivedTypes.includes(type))
    : [...DERIVED_ENCYCLOPEDIA_LIST];
  return { races, derivedTypes };
}

async function saveRaceCatalogSelection(ctx, selection) {
  const raceCatalogSelection = {
    version: RACE_CATALOG_SELECTION_VERSION,
    races: getRaceEncyclopediaList().filter((race) => selection.races.includes(race)),
    derivedTypes: DERIVED_ENCYCLOPEDIA_LIST.filter((type) => selection.derivedTypes.includes(type)),
  };
  await saveEncyclopediaPatch(ctx, { raceCatalogSelection });
}

function setRaceCatalogEntryIncluded(ctx, kind, name, included) {
  const settings = getEncyclopediaEditorSettings(ctx);
  const selection = getRaceCatalogSelection(settings);
  const key = kind === 'derived' ? 'derivedTypes' : 'races';
  const values = new Set(selection[key]);
  if (included) values.add(name);
  else values.delete(name);
  selection[key] = [...values];
  return saveRaceCatalogSelection(ctx, selection);
}

/** 基准页的名录勾选：物种按胚胎型态分组，衍生类型另成一组；每组可整组勾选或清空 */
function getRaceCatalogChecklistGroups() {
  return [
    ...getRaceEncyclopediaGroups().map((group) => ({ kind: 'race', label: group.label, names: group.races })),
    { kind: 'derived', label: '衍生类型', names: DERIVED_ENCYCLOPEDIA_LIST },
  ];
}

function updateWorldPresetHints() {
  const worldSelect = document.getElementById('bs-bt-world-preset-select');
  const worldHint = document.getElementById('bs-bt-world-preset-hint');
  if (worldSelect instanceof HTMLSelectElement && worldHint) {
    const preset = getWorldPreset(worldSelect.value);
    const repro = preset?.reproductiveSettings;
    const condomText = !repro ? '' : (repro.condomReliability <= 0 ? '无保险套' : `套子可靠度 ${Math.round(repro.condomReliability * 100)}%`);
    const drugLabel = !preset ? '' : (preset.drugs.length === 0 ? '无药单' : `${preset.drugs.length} 种药`);
    worldHint.textContent = preset
      ? (preset.realisticWorld
        ? `${preset.summary}（写实世界＋${drugLabel}｜${condomText}）`
        : `${preset.summary}（${preset.races.length} 族＋${preset.derivedTypes.length} 衍生＋${drugLabel}｜${condomText}）`)
      : '';
  }
  const drugSelect = document.getElementById('bs-bt-drug-preset-select');
  const drugHint = document.getElementById('bs-bt-drug-preset-hint');
  if (drugSelect instanceof HTMLSelectElement && drugHint) {
    const preset = getWorldPreset(drugSelect.value);
    drugHint.textContent = preset
      ? (preset.drugs.length === 0
        ? `${preset.summary}（空药单：无任何有效生殖药物）`
        : `${preset.summary}（含 ${preset.drugs.length} 种药：${preset.drugs.map((d) => d.name).join('、')}）`)
      : '';
  }
}

function renderWorldPresetSelects() {
  for (const id of ['bs-bt-world-preset-select', 'bs-bt-drug-preset-select']) {
    const select = document.getElementById(id);
    if (!(select instanceof HTMLSelectElement) || select.options.length === WORLD_PRESETS.length) continue;
    select.innerHTML = '';
    for (const preset of WORLD_PRESETS) {
      const option = document.createElement('option');
      option.value = preset.id;
      option.textContent = id === 'bs-bt-drug-preset-select'
        ? `${preset.label}（${preset.drugs.length === 0 ? '无药单' : `${preset.drugs.length} 种药`}）`
        : (preset.realisticWorld
          ? `${preset.label}（写实世界${preset.drugs.length === 0 ? '・无药' : ''}）`
          : `${preset.label}（${preset.races.length} 族 / ${preset.derivedTypes.length} 衍生）`);
      select.appendChild(option);
    }
  }
  updateWorldPresetHints();
}

function renderRaceCatalogChecklist(settings) {
  renderWorldPresetSelects();
  const container = document.getElementById('bs-bt-catalog-checklist');
  if (!container) return;
  const selection = getRaceCatalogSelection(settings);
  const chosen = { race: new Set(selection.races), derived: new Set(selection.derivedTypes) };
  container.innerHTML = getRaceCatalogChecklistGroups().map((group, index) => {
    const picked = group.names.filter((name) => chosen[group.kind].has(name)).length;
    const allPicked = picked === group.names.length;
    return `<fieldset class="bs-bt-catalog-group">
      <div class="bs-bt-catalog-group-head">
        <span>${escapeHtml(group.label)} ${picked}/${group.names.length}</span>
        <button class="menu_button" type="button" data-catalog-group="${index}">${allPicked ? '清空本组' : '全选本组'}</button>
      </div>
      <div class="bs-bt-catalog-options">${group.names.map((name) => `<label title="${escapeHtml(name)}">
        <input type="checkbox" data-catalog-kind="${group.kind}" data-catalog-name="${escapeHtml(name)}"${chosen[group.kind].has(name) ? ' checked' : ''}> ${escapeHtml(name)}
      </label>`).join('')}</div>
    </fieldset>`;
  }).join('');
}

/** 写实世界与特殊工具开关；写实世界开启时名录不会送出，勾选区变灰 */
function renderWorldModeControls(ctx, globalSettings, settings) {
  const realistic = isRealisticWorld(settings);
  const realisticInput = document.getElementById('bs-bt-realistic-world');
  if (realisticInput instanceof HTMLInputElement) realisticInput.checked = realistic;
  const tools = normalizeSpecialTools(settings?.specialTools);
  document.querySelectorAll('[data-special-tool]').forEach((input) => {
    if (input instanceof HTMLInputElement) input.checked = tools[input.getAttribute('data-special-tool')] !== false;
  });
  const checklist = document.getElementById('bs-bt-catalog-checklist');
  if (checklist) {
    checklist.classList.toggle('is-disabled', realistic);
    checklist.querySelectorAll('input, button').forEach((node) => { node.disabled = realistic; });
  }
  const selectAll = document.getElementById('bs-bt-race-catalog-select-all');
  if (selectAll) selectAll.disabled = realistic;
  const clearAll = document.getElementById('bs-bt-race-catalog-clear-all');
  if (clearAll) clearAll.disabled = realistic;
  const appendPreset = document.getElementById('bs-bt-world-preset-append');
  if (appendPreset) appendPreset.disabled = realistic;
  const source = document.getElementById('bs-bt-world-mode-source');
  if (source) source.textContent = `写实世界来源：${getSettingSource(ctx, globalSettings, 'realisticWorld')}；特殊工具来源：${getSettingSource(ctx, globalSettings, 'specialTools')}。${realistic ? '名录在写实世界下不会送出。' : ''}`;
}

function toggleRaceCatalogGroup(ctx, index) {
  const group = getRaceCatalogChecklistGroups()[index];
  if (!group) return;
  const selection = getRaceCatalogSelection(getEncyclopediaEditorSettings(ctx));
  const key = group.kind === 'derived' ? 'derivedTypes' : 'races';
  const values = new Set(selection[key]);
  const allPicked = group.names.every((name) => values.has(name));
  for (const name of group.names) {
    if (allPicked) values.delete(name);
    else values.add(name);
  }
  selection[key] = [...values];
  return saveRaceCatalogSelection(ctx, selection);
}

// ---------- 对话历法（1.5.2）：百科「历法」分页 ----------
// 表单有未保存的修改时（calendarEditorDirty），重绘不覆盖使用者正在填的内容
let calendarEditorDirty = false;
const calendarField = (id) => document.getElementById(`bs-bt-calendar-${id}`);
const splitCalendarNames = (value) => String(value || '').split(/[\s,，、;；]+/).map((item) => item.trim()).filter(Boolean);

function parseCalendarMonthLines(value) {
  return String(value || '').split(/\n/).map((line) => line.trim()).filter(Boolean).map((line, index) => {
    const match = line.match(/^(.*?)[\s:：,，]*(\d+)\s*天?$/);
    return match ? { name: match[1].trim() || `${index + 1}月`, days: Number(match[2]) } : { name: line, days: NaN };
  });
}

function readCalendarForm() {
  const mode = calendarField('mode')?.value || '';
  if (!mode) return null;
  const num = (id) => Number(calendarField(id)?.value);
  const raw = {
    mode,
    era: calendarField('era')?.value || '',
    start: { year: num('start-year'), month: num('start-month'), day: num('start-day'), hour: num('start-hour'), minute: num('start-minute') },
  };
  if (mode === 'custom') {
    raw.months = parseCalendarMonthLines(calendarField('months')?.value);
    raw.weekdays = splitCalendarNames(calendarField('weekdays')?.value);
    raw.start.weekday = num('start-weekday');
  }
  raw.seasons = parseCalendarSeasonLines(calendarField('seasons')?.value);
  raw.breedingSeasons = readCalendarBreedingRows();
  raw.derivedPeaks = readCalendarPeakRows();
  raw.diapauseWakes = readCalendarDiapauseRows();
  return raw;
}

/** 表单目前的月名（自订历照月份栏，公历 1月～12月） */
function getCalendarFormMonthNames() {
  return calendarField('mode')?.value === 'custom'
    ? parseCalendarMonthLines(calendarField('months')?.value).map((item, index) => item.name || `${index + 1}月`)
    : Array.from({ length: 12 }, (_, i) => `${i + 1}月`);
}

/** 季节栏：每行「季名 月 日 冷热」，月可写数字、月名或「3月」；冷热可省略 */
function parseCalendarSeasonLines(value) {
  const names = getCalendarFormMonthNames();
  return String(value || '').split(/\n/).map((line) => line.trim()).filter(Boolean).map((line) => {
    const parts = line.split(/[\s,，、:：]+/).filter(Boolean);
    const heat = parts.length >= 3 ? Object.keys(SEASON_HEATS).find((key) => SEASON_HEATS[key] === parts.at(-1).replace('熱', '热').replace('適', '适')) : undefined;
    if (heat) parts.pop();
    if (parts.length < 2) return null;
    const day = parts.length >= 3 ? Number(String(parts[parts.length - 1]).replace(/日$/, '')) : 1;
    const token = parts.length >= 3 ? parts[parts.length - 2] : parts[1];
    const byName = names.indexOf(token);
    const month = byName >= 0 ? byName + 1 : Number(String(token).replace(/月$/, ''));
    return { name: parts.slice(0, parts.length >= 3 ? parts.length - 2 : 1).join(' '), month, day, ...(heat ? { heat } : {}) };
  }).filter((item) => item && item.name && Number.isFinite(item.month) && Number.isFinite(item.day));
}

/** 繁殖季列：提示词名录里有乏情期的物种，加上聊天里已注册角色的物种 */
function getCalendarBreedingRaces(ctx, settings) {
  if (isRealisticWorld(settings)) return [];
  const races = new Set(getRaceCatalogSelection(settings).races);
  for (const item of Object.values(getChatState(ctx, getSettings(ctx))?.characters || {})) {
    // 种族子项（兽耳族-狼）照基种族定锚
    const race = getBaseRaceName(item?.profile?.base?.race || '');
    if (race) races.add(race);
  }
  return [...races].filter((race) => Number(getRacePhysiologyProfile(race)?.dormancyDays) > 0);
}

/** 衍生的精力高峰列：名录里与已注册者身上有峰期的衍生类型 */
function getCalendarPeakTypes(ctx, settings) {
  if (isRealisticWorld(settings)) return [];
  const types = new Set(getRaceCatalogSelection(settings).derivedTypes);
  const chatState = getChatState(ctx, getSettings(ctx));
  for (const item of Object.values(chatState?.characters || {})) if (item?.profile?.base?.derivedType) types.add(String(item.profile.base.derivedType));
  for (const item of Object.values(chatState?.sires || {})) if (item?.derivedType) types.add(String(item.derivedType));
  return [...new Set([...types].map((type) => getBaseDerivedTypeName(type) || type))]
    // 照个人生日的不吃历法定锚（1.8.1）
    .filter((type) => {
      const profile = getDerivedTypeSireCycleProfile(type);
      return Number(profile?.sireCyclePeakDays) > 0 && profile.sireCycleAnchor !== 'birthday';
    });
}

/** 滞育醒来季列（1.6.4）：名录、已注册角色与精方档案里带必睡型沉睡之种的种族 */
function getCalendarDiapauseRaces(ctx, settings) {
  if (isRealisticWorld(settings)) return [];
  const races = new Set(getRaceCatalogSelection(settings).races);
  const chatState = getChatState(ctx, getSettings(ctx));
  for (const item of Object.values(chatState?.characters || {})) if (item?.profile?.base?.race) races.add(getBaseRaceName(item.profile.base.race));
  for (const item of Object.values(chatState?.sires || {})) if (item?.race) races.add(getBaseRaceName(item.race));
  return [...races].filter((race) => race && getRaceDiapauseMode(race) === 'season');
}

function readCalendarDiapauseRows() {
  const result = {};
  document.querySelectorAll('#bs-bt-calendar-diapause [data-diapause-race]').forEach((row) => {
    const race = row.getAttribute('data-diapause-race');
    const mode = row.querySelector('[data-breeding-mode]')?.value || '';
    if (mode.startsWith('season:')) result[race] = { season: mode.slice(7) };
    else if (mode === 'date') result[race] = { month: Number(row.querySelector('[data-breeding-month]')?.value) || 1, day: Number(row.querySelector('[data-breeding-day]')?.value) || 1 };
  });
  return result;
}

function renderCalendarDiapauseRows(ctx, settings, stored = {}) {
  const node = calendarField('diapause');
  if (!node) return;
  const races = getCalendarDiapauseRaces(ctx, settings);
  const summary = calendarField('diapause-summary');
  if (summary) summary.textContent = races.length ? `滞育醒来季（${races.length} 族，已定锚 ${races.filter((race) => stored?.[race]).length}）` : '滞育醒来季';
  if (!races.length) {
    node.innerHTML = '<div class="bs-bt-inline-status">提示词名录与已注册的角色里没有带必睡型沉睡之种的种族。</div>';
    return;
  }
  const seasons = parseCalendarSeasonLines(calendarField('seasons')?.value);
  const months = getCalendarFormMonthNames();
  node.innerHTML = races.map((race) => renderCalendarAnchorRow('data-diapause-race', race, '胚胎到这天才醒', stored?.[race], seasons, months)).join('');
}

function readCalendarPeakRows() {
  const result = {};
  document.querySelectorAll('#bs-bt-calendar-peaks [data-peak-type]').forEach((row) => {
    const type = row.getAttribute('data-peak-type');
    const mode = row.querySelector('[data-breeding-mode]')?.value || '';
    if (mode.startsWith('season:')) result[type] = { season: mode.slice(7) };
    else if (mode === 'date') result[type] = { month: Number(row.querySelector('[data-breeding-month]')?.value) || 1, day: Number(row.querySelector('[data-breeding-day]')?.value) || 1 };
  });
  return result;
}

/** 一列锚点：模式（不定锚／随某季／指定日期）＋月日 */
function renderCalendarAnchorRow(attr, key, info, item, seasons, months) {
  const mode = item?.season ? `season:${item.season}` : (item?.month ? 'date' : '');
  const options = [['', '不定锚'], ...seasons.map((entry) => [`season:${entry.name}`, `随「${entry.name}」开始`]), ['date', '指定日期']];
  if (item?.season && !seasons.some((entry) => entry.name === item.season)) options.push([mode, `随「${item.season}」（季节已删）`]);
  return `<div class="bs-bt-calendar-breeding__row" ${attr}="${escapeHtml(key)}">
      <div class="bs-bt-calendar-breeding__name"><b>${escapeHtml(key)}</b><span>${escapeHtml(info)}</span></div>
      <div class="bs-bt-calendar-breeding__pick">
        <select class="text_pole" data-breeding-mode>${options.map(([value, label]) => `<option value="${escapeHtml(value)}"${value === mode ? ' selected' : ''}>${escapeHtml(label)}</option>`).join('')}</select>
        <select class="text_pole" data-breeding-month${mode === 'date' ? '' : ' hidden'}>${months.map((name, index) => `<option value="${index + 1}"${index + 1 === Number(item?.month || 1) ? ' selected' : ''}>${escapeHtml(name)}</option>`).join('')}</select>
        <input class="text_pole" type="number" min="1" max="999" step="1" data-breeding-day value="${Number(item?.day) || 1}"${mode === 'date' ? '' : ' hidden'} aria-label="日" />
      </div>
    </div>`;
}

function renderCalendarPeakRows(ctx, settings, stored = {}) {
  const node = calendarField('peaks');
  if (!node) return;
  const types = getCalendarPeakTypes(ctx, settings);
  const summary = calendarField('peaks-summary');
  if (summary) summary.textContent = types.length ? `衍生的精力高峰（${types.length} 型有峰期，已定锚 ${types.filter((type) => stored?.[type]).length}）` : '衍生的精力高峰';
  if (!types.length) {
    node.innerHTML = '<div class="bs-bt-inline-status">提示词名录里没有带峰期的衍生类型。</div>';
    return;
  }
  const seasons = parseCalendarSeasonLines(calendarField('seasons')?.value);
  const months = getCalendarFormMonthNames();
  node.innerHTML = types.map((type) => {
    const profile = getDerivedTypeSireCycleProfile(type);
    return renderCalendarAnchorRow('data-peak-type', type, `${profile.sireCycleAmplitude < 0 ? '低谷' : '高峰'}约 ${profile.sireCyclePeakDays} 天、品质${profile.sireCycleAmplitude < 0 ? '最低' : '最高'} ×${(1 + Number(profile.sireCycleAmplitude || 0)).toFixed(2)}`, stored?.[type], seasons, months);
  }).join('');
}

function readCalendarBreedingRows() {
  const result = {};
  document.querySelectorAll('#bs-bt-calendar-breeding [data-breeding-race]').forEach((row) => {
    const race = row.getAttribute('data-breeding-race');
    const mode = row.querySelector('[data-breeding-mode]')?.value || '';
    if (mode.startsWith('season:')) result[race] = { season: mode.slice(7) };
    else if (mode === 'date') result[race] = { month: Number(row.querySelector('[data-breeding-month]')?.value) || 1, day: Number(row.querySelector('[data-breeding-day]')?.value) || 1 };
  });
  return result;
}

/** 画繁殖季列；stored＝要显示的设定（存着的或表单目前的） */
function renderCalendarBreedingRows(ctx, settings, stored = {}) {
  const node = calendarField('breeding');
  if (!node) return;
  const races = getCalendarBreedingRaces(ctx, settings);
  const summary = calendarField('breeding-summary');
  if (summary) summary.textContent = races.length ? `繁殖季（${races.length} 族有乏情期，已定锚 ${races.filter((race) => stored?.[race]).length}）` : '繁殖季';
  const bulk = calendarField('breeding-bulk');
  if (bulk) bulk.innerHTML = [['', '不定锚'], ...parseCalendarSeasonLines(calendarField('seasons')?.value).map((entry) => [`season:${entry.name}`, `随「${entry.name}」开始`])]
    .map(([value, label]) => `<option value="${escapeHtml(value)}">${escapeHtml(label)}</option>`).join('');
  if (!races.length) {
    node.innerHTML = `<div class="bs-bt-inline-status">${isRealisticWorld(settings) ? '写实世界只有人类，没有繁殖季。' : '提示词名录里没有乏情期的物种。'}</div>`;
    return;
  }
  const seasons = parseCalendarSeasonLines(calendarField('seasons')?.value);
  const months = getCalendarFormMonthNames();
  const preview = normalizeCalendar(readCalendarFormBase());
  const yearLength = preview ? averageYearDays(preview) : 365;
  node.innerHTML = races.map((race) => {
    const bio = getRacePhysiologyProfile(race) || {};
    const cycles = Math.max(1, Math.round(Number(bio.seasonCycles) || 1));
    const seasonDays = Math.round(28 * (Number(bio.menstrualLengthRatio) || 1) * cycles);
    const warn = seasonDays >= yearLength ? `；季内约 ${seasonDays} 天，比一年长，会隔年才再发情` : '';
    return renderCalendarAnchorRow('data-breeding-race', race, `乏情 ${Math.round(Number(bio.dormancyDays) || 0)} 天・季内 ${cycles} 轮（约 ${seasonDays} 天）${warn}`, stored?.[race], seasons, months);
  }).join('');
}

/** 不含繁殖季的表单（画繁殖季列时算一年几天用，避免回头读自己） */
function readCalendarFormBase() {
  const mode = calendarField('mode')?.value || '';
  if (!mode) return null;
  return mode === 'custom' ? { mode, months: parseCalendarMonthLines(calendarField('months')?.value) } : { mode };
}

/** 表单的日期若是「现在」，换算回故事开始那一刻（minutesPassed = 0） */
function resolveCalendarFormAnchor(calendar, ctx) {
  if (!calendar || calendarField('anchor')?.value !== 'now') return calendar;
  const passed = Math.max(0, Number(getChatState(ctx, getSettings(ctx))?.minutesPassed) || 0);
  const start = dateAt(calendar, -passed);
  return normalizeCalendar({
    ...calendar,
    start: { year: start.year, month: start.month, day: start.day, hour: start.hour, minute: start.minute, ...(start.weekday !== null ? { weekday: start.weekday } : {}) },
  });
}

/** 月份与星期的下拉随表单的月份、星期更新，保留原本选的值 */
function syncCalendarFormChoices() {
  const mode = calendarField('mode')?.value || '';
  document.querySelectorAll('#bs-bt-view-race-encyclopedia [data-calendar-when]').forEach((node) => {
    node.hidden = !String(node.getAttribute('data-calendar-when')).split(' ').includes(mode);
  });
  const monthSelect = calendarField('start-month');
  if (monthSelect) {
    const months = mode === 'custom' ? parseCalendarMonthLines(calendarField('months')?.value) : Array.from({ length: 12 }, (_, i) => ({ name: `${i + 1}月` }));
    const previous = monthSelect.value || '1';
    monthSelect.innerHTML = months.map((item, index) => `<option value="${index + 1}">${escapeHtml(item.name || `${index + 1}月`)}</option>`).join('') || '<option value="1">1月</option>';
    monthSelect.value = Number(previous) <= monthSelect.options.length ? previous : '1';
  }
  const weekdaySelect = calendarField('start-weekday');
  if (weekdaySelect) {
    const names = splitCalendarNames(calendarField('weekdays')?.value);
    const previous = weekdaySelect.value || '0';
    weekdaySelect.innerHTML = names.map((name, index) => `<option value="${index}">${escapeHtml(name)}</option>`).join('') || '<option value="0">（不分周）</option>';
    weekdaySelect.value = Number(previous) < weekdaySelect.options.length ? previous : '0';
    weekdaySelect.disabled = !names.length;
  }
}

function renderCalendarPreview(ctx) {
  const node = calendarField('preview');
  if (!node) return;
  const raw = readCalendarForm();
  if (!raw) {
    node.textContent = '没设历法：标题列显示「第 N 天」，年龄照地球年。';
    return;
  }
  const calendar = resolveCalendarFormAnchor(normalizeCalendar(raw), ctx);
  if (!calendar) {
    const bad = raw.mode === 'custom' ? parseCalendarMonthLines(calendarField('months')?.value).filter((item) => !(item.days >= 1 && item.days <= 999)) : [];
    node.textContent = bad.length ? `这几行认不出天数：${bad.map((item) => item.name).join('、')}` : '历法不完整：自订历至少要 1 个月、最多 24 个月，每月 1～999 天。';
    return;
  }
  const passed = Math.max(0, Number(getChatState(ctx, getSettings(ctx))?.minutesPassed) || 0);
  const yearLength = Math.round(averageYearDays(calendar) * 100) / 100;
  node.textContent = [
    `故事开始：${formatCalendarDate(calendar, dateAt(calendar, 0), { withTime: true, withWeekday: true })}`,
    `现在（故事第 ${Math.floor(passed / 1440) + 1} 天）：${formatCalendarDate(calendar, dateAt(calendar, passed), { withTime: true, withWeekday: true })}${dateAt(calendar, passed).season ? `，${dateAt(calendar, passed).season}` : ''}`,
    `一年 ${yearLength} 天、${monthCount(calendar)} 个月${calendar.weekdays.length ? `、一周 ${calendar.weekdays.length} 天` : '、不分周'}；20 个地球年＝当地 ${Math.round(toLocalYears(20, calendar) * 10) / 10} 岁`,
  ].join('\n');
}

/** 把存着的历法填进表单（有未保存的修改时不动） */
function renderCalendarEditor(ctx, globalSettings, settings) {
  const modeNode = calendarField('mode');
  if (!modeNode) return;
  const source = calendarField('source');
  if (source) source.textContent = `历法来源：${getSettingSource(ctx, globalSettings, 'calendar')}。历法算世界基准，可以绑在角色卡上。`;
  if (!calendarEditorDirty) {
    const calendar = normalizeCalendar(settings?.calendar);
    modeNode.value = calendar?.mode || '';
    calendarField('era').value = calendar?.era || '';
    if (calendar?.mode === 'custom') {
      calendarField('months').value = calendar.months.map((item) => `${item.name} ${item.days}`).join('\n');
      calendarField('weekdays').value = calendar.weekdays.join(' ');
    }
    calendarField('anchor').value = 'start';
    const start = calendar?.start || { year: 2026, month: 1, day: 1, hour: 8, minute: 0 };
    calendarField('start-year').value = String(start.year);
    calendarField('start-day').value = String(start.day);
    calendarField('start-hour').value = String(start.hour);
    calendarField('start-minute').value = String(start.minute);
    syncCalendarFormChoices();
    calendarField('start-month').value = String(start.month);
    calendarField('start-weekday').value = String(start.weekday || 0);
    calendarField('seasons').value = (calendar?.seasons || []).map((item) => `${item.name} ${monthName(calendar, item.month)} ${item.day} ${SEASON_HEATS[item.heat]}`).join('\n');
    renderCalendarBreedingRows(ctx, settings, calendar?.breedingSeasons || {});
    renderCalendarPeakRows(ctx, settings, calendar?.derivedPeaks || {});
    renderCalendarDiapauseRows(ctx, settings, calendar?.diapauseWakes || {});
  } else {
    syncCalendarFormChoices();
    renderCalendarBreedingRows(ctx, settings, readCalendarBreedingRows());
    renderCalendarPeakRows(ctx, settings, readCalendarPeakRows());
    renderCalendarDiapauseRows(ctx, settings, readCalendarDiapauseRows());
  }
  renderCalendarPreview(ctx);
}

/** 模型拟的历法草稿填进表单（不保存）；认不出来的栏位照表单原样 */
function applyCalendarDraft(ctx, draft) {
  const calendar = normalizeCalendar({ ...draft, breedingSeasons: {} });
  if (!calendar) throw new Error('模型拟的历法不完整（月份或天数认不出来），表单没有改。');
  calendarField('mode').value = calendar.mode;
  calendarField('era').value = calendar.era || '';
  if (calendar.mode === 'custom') {
    calendarField('months').value = calendar.months.map((item) => `${item.name} ${item.days}`).join('\n');
    calendarField('weekdays').value = calendar.weekdays.join(' ');
  }
  calendarField('seasons').value = (calendar.seasons || []).map((item) => `${item.name} ${monthName(calendar, item.month)} ${item.day} ${SEASON_HEATS[item.heat]}`).join('\n');
  calendarField('anchor').value = draft?.anchor === 'now' ? 'now' : 'start';
  calendarField('start-year').value = String(calendar.start.year);
  calendarField('start-day').value = String(calendar.start.day);
  calendarField('start-hour').value = String(calendar.start.hour);
  calendarField('start-minute').value = String(calendar.start.minute);
  syncCalendarFormChoices();
  calendarField('start-month').value = String(calendar.start.month);
  calendarField('start-weekday').value = String(calendar.start.weekday || 0);
  // 繁殖季：只收画面列得出来的物种；季名对不上的丢掉
  const breeding = {};
  const raw = draft?.breedingSeasons && typeof draft.breedingSeasons === 'object' ? draft.breedingSeasons : {};
  for (const [race, item] of Object.entries(raw)) {
    if (!item || typeof item !== 'object') continue;
    if (item.season && (calendar.seasons || []).some((entry) => entry.name === String(item.season).trim())) breeding[race] = { season: String(item.season).trim() };
    else if (Number.isFinite(Number(item.month))) breeding[race] = { month: Number(item.month), day: Number(item.day) || 1 };
  }
  renderCalendarBreedingRows(ctx, getEncyclopediaEditorSettings(ctx), breeding);
  // 衍生的精力高峰：同样只收季名对得上的
  const peaks = {};
  const rawPeaks = draft?.derivedPeaks && typeof draft.derivedPeaks === 'object' ? draft.derivedPeaks : {};
  for (const [type, item] of Object.entries(rawPeaks)) {
    if (!item || typeof item !== 'object') continue;
    if (item.season && (calendar.seasons || []).some((entry) => entry.name === String(item.season).trim())) peaks[type] = { season: String(item.season).trim() };
    else if (Number.isFinite(Number(item.month))) peaks[type] = { month: Number(item.month), day: Number(item.day) || 1 };
  }
  renderCalendarPeakRows(ctx, getEncyclopediaEditorSettings(ctx), peaks);
  // 滞育醒来季（1.6.4）：同样只收季名对得上的
  const wakes = {};
  const rawWakes = draft?.diapauseWakes && typeof draft.diapauseWakes === 'object' ? draft.diapauseWakes : {};
  for (const [race, item] of Object.entries(rawWakes)) {
    if (!item || typeof item !== 'object') continue;
    if (item.season && (calendar.seasons || []).some((entry) => entry.name === String(item.season).trim())) wakes[race] = { season: String(item.season).trim() };
    else if (Number.isFinite(Number(item.month))) wakes[race] = { month: Number(item.month), day: Number(item.day) || 1 };
  }
  renderCalendarDiapauseRows(ctx, getEncyclopediaEditorSettings(ctx), wakes);
  calendarEditorDirty = true;
  renderCalendarPreview(ctx);
}

function bindCalendarEditor(ctx) {
  const editor = document.querySelector('#bs-bt-view-race-encyclopedia .bs-bt-calendar-editor');
  if (!editor) return;
  const onChange = (event) => {
    if (event?.target instanceof HTMLButtonElement || ['bs-bt-calendar-breeding-bulk', 'bs-bt-calendar-generate-rules'].includes(event?.target?.id)) return;
    calendarEditorDirty = true;
    syncCalendarFormChoices();
    const target = event?.target;
    if (target instanceof Element && target.closest('#bs-bt-calendar-breeding, #bs-bt-calendar-peaks, #bs-bt-calendar-diapause')) {
      const row = target.closest('[data-breeding-race], [data-peak-type], [data-diapause-race]');
      const isDate = row?.querySelector('[data-breeding-mode]')?.value === 'date';
      row?.querySelectorAll('[data-breeding-month], [data-breeding-day]').forEach((node) => { node.hidden = !isDate; });
    } else if (event?.type === 'change' || (target instanceof Element && target.id === 'bs-bt-calendar-seasons')) {
      renderCalendarBreedingRows(ctx, getEncyclopediaEditorSettings(ctx), readCalendarBreedingRows());
      renderCalendarPeakRows(ctx, getEncyclopediaEditorSettings(ctx), readCalendarPeakRows());
      renderCalendarDiapauseRows(ctx, getEncyclopediaEditorSettings(ctx), readCalendarDiapauseRows());
    }
    renderCalendarPreview(ctx);
  };
  editor.addEventListener('input', onChange);
  editor.addEventListener('change', onChange);
  calendarField('generate')?.addEventListener('click', async () => {
    const button = calendarField('generate');
    const status = calendarField('generate-status');
    const show = (text, kind = '') => { if (status) { status.hidden = !text; status.textContent = text; status.dataset.kind = kind; } };
    if (button) button.disabled = true;
    show('正在读角色卡与世界书拟定历法…');
    try {
      const settings = getEncyclopediaEditorSettings(ctx);
      const breedingRaces = getCalendarBreedingRaces(ctx, settings).map((race) => {
        const bio = getRacePhysiologyProfile(race) || {};
        const seasonCycles = Math.max(1, Math.round(Number(bio.seasonCycles) || 1));
        // 物种短叙述：让模型照这族的天性（寒带、喜热、植物、夜行…）挑季节，不要全塞同一季
        return { race, nature: getRaceIntroductionLine(race) || '', dormancyDays: Math.round(Number(bio.dormancyDays) || 0), seasonCycles, seasonDays: Math.round(28 * (Number(bio.menstrualLengthRatio) || 1) * seasonCycles) };
      });
      const raw = readCalendarForm();
      const peakTypes = getCalendarPeakTypes(ctx, settings).map((type) => ({ derivedType: type, peakDays: getDerivedTypeSireCycleProfile(type).sireCyclePeakDays, prompt: getDerivedTypeSireCycleProfile(type).sireCyclePrompt || '' }));
      // 使用者的补充规矩：优先于设定补完，模型照这里的要求拟
      const userInstruction = String(calendarField('generate-rules')?.value || '').trim().slice(0, 2000);
      // 滞育醒来季（1.6.4）：带必睡型沉睡之种的种族，照天性挑胚胎醒来的季节
      const diapauseRaces = getCalendarDiapauseRaces(ctx, settings).map((race) => ({ race, nature: getRaceIntroductionLine(race) || '' }));
      const draft = await runCalendarInference(ctx, { breedingRaces, peakTypes, diapauseRaces, userInstruction, existingCalendar: raw ? normalizeCalendar(raw) : null });
      applyCalendarDraft(ctx, draft);
      show(`已填进表单，看过再按「保存历法」。${draft?.notes ? `模型说明：${String(draft.notes).slice(0, 200)}` : ''}`);
    } catch (error) {
      show(`拟定失败：${error?.message || error}`, 'error');
    } finally {
      if (button) button.disabled = false;
    }
  });
  calendarField('breeding-bulk-apply')?.addEventListener('click', () => {
    const value = calendarField('breeding-bulk')?.value || '';
    const stored = {};
    document.querySelectorAll('#bs-bt-calendar-breeding [data-breeding-race]').forEach((row) => {
      if (value) stored[row.getAttribute('data-breeding-race')] = { season: value.slice(7) };
    });
    calendarEditorDirty = true;
    renderCalendarBreedingRows(ctx, getEncyclopediaEditorSettings(ctx), stored);
    renderCalendarPreview(ctx);
  });
  calendarField('quick-fill')?.addEventListener('click', () => {
    const count = Math.max(1, Math.min(24, Math.round(Number(calendarField('quick-count')?.value) || 12)));
    const days = Math.max(1, Math.min(999, Math.round(Number(calendarField('quick-days')?.value) || 30)));
    calendarField('months').value = Array.from({ length: count }, (_, i) => `${i + 1}月 ${days}`).join('\n');
    onChange();
  });
  calendarField('save')?.addEventListener('click', () => runWorldSettingAction(ctx, async () => {
    const raw = readCalendarForm();
    const calendar = raw ? resolveCalendarFormAnchor(normalizeCalendar(raw), ctx) : null;
    if (raw && !calendar) throw new Error('历法不完整，没有保存。');
    calendarEditorDirty = false;
    // 全域存 null＝没设；卡片「不设」就是拿掉覆盖，沿用全域
    await saveEncyclopediaPatch(ctx, { calendar: calendar || (isEditingCard() ? undefined : null) });
    updateClock(getSettings(ctx));
    globalThis.toastr?.success?.(calendar ? '对话历法已保存。' : '已清除对话历法。');
  }));
  calendarField('clear')?.addEventListener('click', () => runWorldSettingAction(ctx, async () => {
    calendarEditorDirty = false;
    await saveEncyclopediaPatch(ctx, { calendar: isEditingCard() ? undefined : null });
    updateClock(getSettings(ctx));
    globalThis.toastr?.success?.(isEditingCard() ? '已清除卡片历法，沿用全域。' : '已清除对话历法。');
  }));
}

// ---------- 药物名录（1.5.3）：百科「药物」分页 ----------
let drugEditorDirty = false;
const PHASE_STAGE_OPTIONS = ['卵泡期', '排卵期', '黄体期', '月经期', '乏情期', '产后恢复', '假孕期'];

/** 药物列的摘要（折叠时那一行）：「月神露　助孕·强、促排卵｜7 天」 */
function describeDrugSummary(drug = {}) {
  const effects = (drug.effects || []).map((entry) => `${REPRO_EFFECTS[entry.effect]?.label || entry.effect}${entry.strength && entry.strength !== 'normal' && !RELIABILITY_ONLY_EFFECTS.includes(entry.effect) ? `·${REPRO_STRENGTH_LABELS[entry.strength] || ''}` : ''}${entry.effect === 'phase' && entry.stage ? `（${entry.stage}）` : ''}`);
  const days = Number(drug.days) || 0;
  return {
    name: String(drug.name || '').trim() || '（未命名）',
    detail: `${effects.length ? effects.join('、') : '还没选效果'}${days > 0 ? `｜${days} 天` : ''}${effects.length && getDrugReliability(drug) < 1 ? `｜可靠度 ${Math.round(getDrugReliability(drug) * 1000) / 10}%` : ''}`,
  };
}

function readDrugRow(row) {
  const reliability = String(row.querySelector('[data-drug-reliability]')?.value ?? '').trim();
  return {
    name: row.querySelector('[data-drug-name]')?.value || '',
    description: row.querySelector('[data-drug-description]')?.value || '',
    days: Number(row.querySelector('[data-drug-days]')?.value) || 0,
    ...(reliability && Number.isFinite(Number(reliability)) ? { reliability: Math.max(0, Math.min(100, Number(reliability))) / 100 } : {}),
    effects: [...row.querySelectorAll('[data-drug-effect]')].filter((input) => input.checked).map((input) => {
      const effect = input.getAttribute('data-drug-effect');
      return { effect, strength: row.querySelector(`[data-drug-strength="${effect}"]`)?.value || 'normal', ...(effect === 'phase' ? { stage: row.querySelector('[data-drug-stage]')?.value || '月经期' } : {}) };
    }),
  };
}

/** 一种药一列，预设折叠（只露出药名与效果摘要）；新增的空白药打开 */
function renderDrugRow(drug = {}, { open = false } = {}) {
  const summary = describeDrugSummary(drug);
  const effects = new Map((drug.effects || []).map((entry) => [entry.effect, entry]));
  const effectInputs = REPRO_EFFECT_KEYS.map((key) => {
    const entry = effects.get(key);
    const strength = entry?.strength || 'normal';
    return `<label class="bs-bt-drug-effect">
      <input type="checkbox" data-drug-effect="${key}"${entry ? ' checked' : ''} />${escapeHtml(REPRO_EFFECTS[key].label)}
      ${RELIABILITY_ONLY_EFFECTS.includes(key) ? '' : `<select class="text_pole" data-drug-strength="${key}">${REPRO_STRENGTHS.map((value) => `<option value="${value}"${value === strength ? ' selected' : ''}>${REPRO_STRENGTH_LABELS[value]}</option>`).join('')}</select>`}
      ${key === 'phase' ? `<select class="text_pole" data-drug-stage>${PHASE_STAGE_OPTIONS.map((stage) => `<option value="${stage}"${stage === (entry?.stage || '月经期') ? ' selected' : ''}>${stage}</option>`).join('')}</select>` : ''}
    </label>`;
  }).join('');
  return `<details class="bs-bt-drug-row" data-drug-row${open ? ' open' : ''}>
    <summary class="bs-bt-drug-row__summary"><span data-drug-summary-name>${escapeHtml(summary.name)}</span><small data-drug-summary-detail>${escapeHtml(summary.detail)}</small></summary>
    <div class="bs-bt-drug-row__head">
      <input class="text_pole" type="text" maxlength="24" data-drug-name placeholder="药名" value="${escapeHtml(drug.name || '')}" />
      <label class="bs-bt-drug-days"><input class="text_pole" type="number" min="0" max="365" step="0.25" data-drug-days value="${Number(drug.days) || 0}" />天</label>
      <label class="bs-bt-drug-days" title="吃了有没有效（看体质）；避孕药与事后药就是成功率。留空：事后药 80%、避孕药 99%、其他 100%">可靠度<input class="text_pole" type="number" min="0" max="100" step="any" data-drug-reliability placeholder="预设" value="${drug.reliability === undefined ? '' : Math.round(drug.reliability * 1000) / 10}" />%</label>
      <button type="button" class="menu_button" data-drug-remove title="删除这种药">删除</button>
    </div>
    <textarea class="text_pole bs-bt-textarea" rows="2" maxlength="200" data-drug-description placeholder="给追踪模型看的说明：是什么、怎么用、代价">${escapeHtml(drug.description || '')}</textarea>
    <div class="bs-bt-drug-effects">${effectInputs}</div>
  </details>`;
}

function readDrugEditor() {
  return normalizeDrugCatalog([...document.querySelectorAll('#bs-bt-drug-list [data-drug-row]')].map(readDrugRow));
}

function renderDrugEditor(ctx, globalSettings, settings) {
  const list = document.getElementById('bs-bt-drug-list');
  if (!list) return;
  const source = document.getElementById('bs-bt-drug-source');
  const realistic = isRealisticWorld(settings);
  const own = Array.isArray(settings?.drugCatalog) ? settings.drugCatalog : null;
  const defaultNote = realistic
    ? '（没设名录：用通用的九种现实药物）'
    : '（没设名录：用通用的九种，世界观里的等效草药、法术也算；助孕、促分裂、促嵌合这类奇幻药要按「从角色卡拟定」或手动新增，名录里有才能用）';
  if (source) source.textContent = `名录来源：${getSettingSource(ctx, globalSettings, 'drugCatalog')}${own ? '' : defaultNote}。可以绑在角色卡上。`;
  if (drugEditorDirty) return;
  const catalog = own || DEFAULT_DRUG_CATALOG;
  list.innerHTML = catalog.length ? catalog.map((drug) => renderDrugRow(drug)).join('') : '<div class="bs-bt-inline-status" data-drug-empty>还没有药物：按「新增药物」或「从角色卡拟定」。</div>';
}

function bindDrugEditor(ctx) {
  const list = document.getElementById('bs-bt-drug-list');
  if (!list) return;
  // 改了药名、效果、天数：折叠那一行的摘要跟着变
  const markDirty = (event) => {
    drugEditorDirty = true;
    const row = event?.target instanceof Element ? event.target.closest('[data-drug-row]') : null;
    if (!row) return;
    const summary = describeDrugSummary(readDrugRow(row));
    const name = row.querySelector('[data-drug-summary-name]');
    const detail = row.querySelector('[data-drug-summary-detail]');
    if (name) name.textContent = summary.name;
    if (detail) detail.textContent = summary.detail;
  };
  list.addEventListener('input', markDirty);
  list.addEventListener('change', markDirty);
  list.addEventListener('click', (event) => {
    const button = event.target instanceof Element ? event.target.closest('[data-drug-remove]') : null;
    if (!button) return;
    button.closest('[data-drug-row]')?.remove();
    drugEditorDirty = true;
  });
  document.getElementById('bs-bt-drug-add')?.addEventListener('click', () => {
    list.querySelector('[data-drug-empty]')?.remove();
    list.insertAdjacentHTML('beforeend', renderDrugRow({ effects: [] }, { open: true }));
    drugEditorDirty = true;
    list.lastElementChild?.querySelector('[data-drug-name]')?.focus();
  });
  const applyDrugPreset = (mode) => runWorldSettingAction(ctx, async () => {
    const select = document.getElementById('bs-bt-drug-preset-select');
    const preset = select instanceof HTMLSelectElement ? getWorldPreset(select.value) : null;
    if (!preset) return;
    const settings = getEncyclopediaEditorSettings(ctx);
    const baseCatalog = drugEditorDirty ? readDrugEditor() : (Array.isArray(settings?.drugCatalog) ? settings.drugCatalog : DEFAULT_DRUG_CATALOG);
    const catalog = applyDrugCatalogPreset(baseCatalog, preset.id, { mode });
    if (!catalog) return;
    drugEditorDirty = false;
    await saveEncyclopediaPatch(ctx, { drugCatalog: catalog });
    globalThis.toastr?.success?.(`[BS BioTracker] 已${mode === 'append' ? '追加' : '套用'}「${preset.label}」药单（共 ${catalog.length} 种）。`);
  });
  document.getElementById('bs-bt-drug-preset-select')?.addEventListener('change', updateWorldPresetHints);
  document.getElementById('bs-bt-drug-preset-apply')?.addEventListener('click', () => applyDrugPreset('replace'));
  document.getElementById('bs-bt-drug-preset-append')?.addEventListener('click', () => applyDrugPreset('append'));
  document.getElementById('bs-bt-drug-save')?.addEventListener('click', () => runWorldSettingAction(ctx, async () => {
    const catalog = readDrugEditor();
    drugEditorDirty = false;
    await saveEncyclopediaPatch(ctx, { drugCatalog: catalog });
    globalThis.toastr?.success?.(`药物名录已保存（${catalog.length} 种）。`);
  }));
  document.getElementById('bs-bt-drug-clear')?.addEventListener('click', () => runWorldSettingAction(ctx, async () => {
    drugEditorDirty = false;
    // 全域存 null＝没设；卡片「清除」就是拿掉覆盖，沿用全域
    await saveEncyclopediaPatch(ctx, { drugCatalog: isEditingCard() ? undefined : null });
    globalThis.toastr?.success?.('已清除药物名录。');
  }));
  document.getElementById('bs-bt-drug-generate')?.addEventListener('click', async () => {
    const button = document.getElementById('bs-bt-drug-generate');
    const status = document.getElementById('bs-bt-drug-generate-status');
    const show = (text) => { if (status) { status.hidden = !text; status.textContent = text; } };
    if (button) button.disabled = true;
    show('正在读角色卡与世界书拟定药物名录…');
    try {
      const settings = getEncyclopediaEditorSettings(ctx);
      const draft = await runDrugCatalogInference(ctx, {
        userInstruction: String(document.getElementById('bs-bt-drug-generate-rules')?.value || '').trim().slice(0, 2000),
        existingCatalog: readDrugEditor(),
        allowedEffects: getAllowedReproEffects(settings, { forCatalog: true }),
      });
      const catalog = normalizeDrugCatalog(draft?.drugs);
      if (!catalog.length) throw new Error('模型没有给出认得出来的药物。');
      list.innerHTML = catalog.map((drug) => renderDrugRow(drug)).join('');
      drugEditorDirty = true;
      show(`已填进表单（${catalog.length} 种），看过再按「保存名录」。${draft?.notes ? `模型说明：${String(draft.notes).slice(0, 200)}` : ''}`);
    } catch (error) {
      show(`拟定失败：${error?.message || error}`);
    } finally {
      if (button) button.disabled = false;
    }
  });
}

async function saveWorldBaselinePrompt(ctx, value) {
  await saveEncyclopediaPatch(ctx, { worldBaselinePrompt: String(value || '').trim() });
}

function setEncyclopediaSubpage(page) {
  // 物种与衍生同一页（1.5.2）：衍生接在物种下面
  selectedEncyclopediaSubpage = ['race', 'world', 'calendar', 'drugs', 'calculator'].includes(page) ? page : 'race';
  document.querySelectorAll('#bs-bt-encyclopedia-tabs [data-encyclopedia-tab]').forEach((node) => {
    node.classList.toggle('is-active', node.dataset.encyclopediaTab === selectedEncyclopediaSubpage);
  });
  document.querySelectorAll('[data-encyclopedia-page]').forEach((node) => {
    const active = node.dataset.encyclopediaPage === selectedEncyclopediaSubpage
      || (selectedEncyclopediaSubpage === 'race' && node.dataset.encyclopediaPage === 'derived');
    node.classList.toggle('is-active', active);
    node.hidden = !active;
  });
}

function scrollEncyclopediaToTop() {
  const view = document.getElementById('bs-bt-view-race-encyclopedia');
  const scroller = view?.closest('.bs-bt-screen-content');
  if (scroller) scroller.scrollTop = 0;
}

function getRacePhysiologyFieldStep(field) {
  if (field === 'orgasmOvulationAmount' || field === 'genderRatio' || field === 'companionEggsMean') return '1';
  return '0.01';
}

function getRacePhysiologyFieldMin(field) {
  if (field === 'recoveryCoefficient') return '0.01';
  if (field === 'fetalBulkRatio') return '0.05';
  return field === 'genderRatio' ? '-1' : '0';
}

function getRacePhysiologyInputValue(race, field) {
  const override = getEncyclopediaEditorSettings().racePhysiologyOverrides?.[race];
  if (override && Object.prototype.hasOwnProperty.call(override, field)) {
    return override[field] === null ? '' : String(override[field]);
  }
  const builtin = getEditorBaseRaceProfile(race);
  if (!builtin || !Object.prototype.hasOwnProperty.call(builtin, field)) return '';
  return builtin[field] === null ? '' : String(builtin[field]);
}

// 编辑卡片时，未覆写的族名覆盖沿用全域覆写，再落回空（沿用原名）
function getRaceDisplayNameBaseValue(race) {
  return isEditingCard() ? String(getSettings(getContextSafe()).racePhysiologyOverrides?.[race]?.[RACE_DISPLAY_NAME_FIELD] || '') : '';
}

function getRaceDisplayNameInputValue(race) {
  const local = getEncyclopediaEditorSettings().racePhysiologyOverrides?.[race]?.[RACE_DISPLAY_NAME_FIELD];
  return local !== undefined ? String(local || '') : getRaceDisplayNameBaseValue(race);
}

// 编辑卡片时，未覆写的短敘述沿用全域覆写，再落回内置
function getRaceIntroductionBaseValue(race) {
  const globalLine = isEditingCard() ? getSettings(getContextSafe()).racePhysiologyOverrides?.[race]?.[RACE_INTRODUCTION_FIELD] : '';
  return globalLine || getBuiltinRaceIntroductionLine(race) || (isCustomRace(race) ? getRaceIntroductionLine(race) : '');
}

function getRaceIntroductionInputValue(race) {
  return getEncyclopediaEditorSettings().racePhysiologyOverrides?.[race]?.[RACE_INTRODUCTION_FIELD] || getRaceIntroductionBaseValue(race);
}

function renderRacePhysiologyEditor(race) {
  const editorNode = document.getElementById('bs-bt-race-editor');
  const statusNode = document.getElementById('bs-bt-race-editor-status');
  if (!editorNode) return;
  editorNode.innerHTML = '';
  if (statusNode) statusNode.textContent = isEditingCard() ? '保存到角色卡；未覆盖的字段沿用全域与内置。' : '保存到全域；卡片覆盖的字段仍优先生效。';
  if (!race) {
    editorNode.textContent = '请选择种族后编辑参数。';
    return;
  }
  const override = getEncyclopediaEditorSettings().racePhysiologyOverrides?.[race];
  const builtin = getEditorBaseRaceProfile(race);
  if (!builtin) {
    editorNode.textContent = '此种族没有内置生理资料。';
    return;
  }

  if (!isCustomRace(race)) {
    const displayLabel = document.createElement('label');
    displayLabel.className = 'bs-bt-race-editor-field bs-bt-race-editor-field-wide';
    displayLabel.setAttribute('for', 'bs-bt-race-display-name');
    const displayText = document.createElement('span');
    displayText.textContent = '族名覆盖（显示名）';
    displayLabel.appendChild(displayText);
    const displayInput = document.createElement('input');
    displayInput.id = 'bs-bt-race-display-name';
    displayInput.type = 'text';
    displayInput.className = 'text_pole';
    displayInput.maxLength = 12;
    displayInput.dataset.raceDisplayNameField = RACE_DISPLAY_NAME_FIELD;
    displayInput.value = getRaceDisplayNameInputValue(race);
    displayInput.placeholder = `留空沿用「${race}」；换皮显示与提示词名称，不改存档键、删覆盖即还原`;
    displayLabel.appendChild(displayInput);
    const displayBadge = document.createElement('span');
    displayBadge.className = 'bs-bt-race-editor-badge';
    displayBadge.textContent = getEditorFieldSource('racePhysiologyOverrides', race, RACE_DISPLAY_NAME_FIELD);
    displayLabel.appendChild(displayBadge);
    editorNode.appendChild(displayLabel);
  }

  const introductionLabel = document.createElement('label');
  introductionLabel.className = 'bs-bt-race-editor-field bs-bt-race-editor-field-wide';
  introductionLabel.setAttribute('for', 'bs-bt-race-introduction-line');

  const introductionText = document.createElement('span');
  introductionText.textContent = RACE_INTRODUCTION_LABEL;
  introductionLabel.appendChild(introductionText);

  const introductionInput = document.createElement('textarea');
  introductionInput.id = 'bs-bt-race-introduction-line';
  introductionInput.className = 'text_pole bs-bt-race-introduction-input';
  introductionInput.rows = 2;
  introductionInput.dataset.raceIntroductionField = RACE_INTRODUCTION_FIELD;
  introductionInput.value = getRaceIntroductionInputValue(race);
  introductionInput.placeholder = '可留空；填入后会作为该物种的提示词短句。';
  introductionLabel.appendChild(introductionInput);

  // 注册名录只截取开头当辨识提示，写的人要知道哪几个字会被送出去；规则说明放在问号文件里
  const introductionHint = document.createElement('span');
  introductionHint.className = 'bs-bt-race-editor-hint';
  const introductionPreview = document.createElement('span');
  const introductionDoc = document.createElement('a');
  introductionDoc.className = 'bs-bt-doc-link';
  introductionDoc.href = 'https://github.com/Liuuuu54/st_bs_biotracker/blob/main/docs/mechanics/settings-and-encyclopedia.md#物種與衍生類型的參數覆寫';
  introductionDoc.target = '_blank';
  introductionDoc.rel = 'noopener noreferrer';
  introductionDoc.title = '物种短叙述说明';
  introductionDoc.setAttribute('aria-label', '物种短叙述说明');
  introductionDoc.textContent = '?';
  introductionHint.append(introductionPreview, ' ', introductionDoc);
  const updateIntroductionHint = () => {
    const preview = buildRaceCatalogHint(introductionInput.value);
    introductionPreview.textContent = `名录提示预览：${preview || '（空白，名录只列名称）'}`;
  };
  updateIntroductionHint();
  introductionInput.addEventListener('input', updateIntroductionHint);
  introductionLabel.appendChild(introductionHint);

  {
    const badge = document.createElement('span');
    badge.className = 'bs-bt-race-editor-badge';
    badge.textContent = getEditorFieldSource('racePhysiologyOverrides', race, RACE_INTRODUCTION_FIELD);
    introductionLabel.appendChild(badge);
  }

  editorNode.appendChild(introductionLabel);

  const inheritanceLabel = document.createElement('label');
  inheritanceLabel.className = 'bs-bt-race-editor-field';
  inheritanceLabel.setAttribute('for', 'bs-bt-race-inheritance-mode');
  const inheritanceText = document.createElement('span');
  inheritanceText.textContent = '遗传核型';
  inheritanceLabel.appendChild(inheritanceText);
  const inheritanceSelect = document.createElement('select');
  inheritanceSelect.id = 'bs-bt-race-inheritance-mode';
  inheritanceSelect.className = 'text_pole';
  inheritanceSelect.dataset.raceInheritanceField = RACE_INHERITANCE_FIELD;
  for (const [value, labelText] of Object.entries(RACE_INHERITANCE_LABELS)) {
    const option = document.createElement('option');
    option.value = value;
    option.textContent = labelText;
    inheritanceSelect.appendChild(option);
  }
  inheritanceSelect.value = String((override && override[RACE_INHERITANCE_FIELD]) || builtin[RACE_INHERITANCE_FIELD] || RACE_INHERITANCE_MODES.NORMAL);
  inheritanceLabel.appendChild(inheritanceSelect);
  {
    const badge = document.createElement('span');
    badge.className = 'bs-bt-race-editor-badge';
    badge.textContent = getEditorFieldSource('racePhysiologyOverrides', race, RACE_INHERITANCE_FIELD);
    inheritanceLabel.appendChild(badge);
  }
  appendRaceFieldHelp(inheritanceLabel, RACE_INHERITANCE_FIELD, inheritanceSelect);
  editorNode.appendChild(inheritanceLabel);

  const embryoLabel = document.createElement('label');
  embryoLabel.className = 'bs-bt-race-editor-field';
  embryoLabel.setAttribute('for', 'bs-bt-race-embryo-type');
  const embryoText = document.createElement('span');
  embryoText.textContent = '胚型';
  embryoLabel.appendChild(embryoText);
  const embryoSelect = document.createElement('select');
  embryoSelect.id = 'bs-bt-race-embryo-type';
  embryoSelect.className = 'text_pole';
  embryoSelect.dataset.raceEmbryoField = RACE_EMBRYO_TYPE_FIELD;
  embryoSelect.title = '只影响之后的受孕；已在腹中的胎儿维持原胚型';
  for (const type of EMBRYO_TYPES) {
    const option = document.createElement('option');
    option.value = type;
    option.textContent = type;
    embryoSelect.appendChild(option);
  }
  embryoSelect.value = String((override && override[RACE_EMBRYO_TYPE_FIELD]) || builtin[RACE_EMBRYO_TYPE_FIELD] || '胎生');
  embryoLabel.appendChild(embryoSelect);
  {
    const badge = document.createElement('span');
    badge.className = 'bs-bt-race-editor-badge';
    badge.textContent = getEditorFieldSource('racePhysiologyOverrides', race, RACE_EMBRYO_TYPE_FIELD);
    embryoLabel.appendChild(badge);
  }
  appendRaceFieldHelp(embryoLabel, RACE_EMBRYO_TYPE_FIELD, embryoSelect);
  editorNode.appendChild(embryoLabel);

  const growthLabel = document.createElement('label');
  growthLabel.className = 'bs-bt-race-editor-field';
  growthLabel.setAttribute('for', 'bs-bt-race-growth-shape');
  const growthText = document.createElement('span');
  growthText.textContent = '胎儿生长型';
  growthLabel.appendChild(growthText);
  const growthSelect = document.createElement('select');
  growthSelect.id = 'bs-bt-race-growth-shape';
  growthSelect.className = 'text_pole';
  growthSelect.dataset.raceGrowthField = RACE_GROWTH_SHAPE_FIELD;
  for (const shape of FETAL_GROWTH_SHAPES) {
    const option = document.createElement('option');
    option.value = shape;
    option.textContent = FETAL_GROWTH_SHAPE_LABELS[shape];
    growthSelect.appendChild(option);
  }
  growthSelect.value = normalizeFetalGrowthShape(override && override[RACE_GROWTH_SHAPE_FIELD])
    || getEditorBaseGrowthShape(builtin);
  growthLabel.appendChild(growthSelect);
  {
    const badge = document.createElement('span');
    badge.className = 'bs-bt-race-editor-badge';
    badge.textContent = getEditorFieldSource('racePhysiologyOverrides', race, RACE_GROWTH_SHAPE_FIELD);
    growthLabel.appendChild(badge);
  }
  appendRaceFieldHelp(growthLabel, RACE_GROWTH_SHAPE_FIELD, growthSelect);
  // 六型缩图：点一张就选那一型，选中的那张亮起来
  const growthThumbs = document.createElement('div');
  growthThumbs.className = 'bs-bt-growth-thumbs';
  for (const shape of FETAL_GROWTH_SHAPES) {
    const thumb = document.createElement('button');
    thumb.type = 'button';
    thumb.className = 'bs-bt-growth-thumb';
    thumb.dataset.growthShape = shape;
    thumb.title = FETAL_GROWTH_SHAPE_LABELS[shape];
    thumb.innerHTML = `${buildGrowthThumbSvg(shape)}<span>${escapeHtml(FETAL_GROWTH_SHAPE_LABELS[shape])}</span>`;
    thumb.addEventListener('click', () => {
      growthSelect.value = shape;
      growthSelect.dispatchEvent(new Event('change', { bubbles: true }));
    });
    growthThumbs.appendChild(thumb);
  }
  const markThumb = () => {
    for (const thumb of growthThumbs.children) thumb.classList.toggle('is-active', thumb.dataset.growthShape === growthSelect.value);
  };
  growthSelect.addEventListener('change', markThumb);
  markThumb();
  growthLabel.appendChild(growthThumbs);
  editorNode.appendChild(growthLabel);

  for (const field of EDITABLE_RACE_PHYSIOLOGY_FIELDS) {
    const label = document.createElement('label');
    label.className = 'bs-bt-race-editor-field';
    label.setAttribute('for', `bs-bt-race-field-${field}`);

    const text = document.createElement('span');
    text.textContent = RACE_PHYSIOLOGY_FIELD_LABELS[field] || field;
    label.appendChild(text);

    const input = document.createElement('input');
    input.id = `bs-bt-race-field-${field}`;
    input.className = 'text_pole';
    input.type = 'number';
    input.step = getRacePhysiologyFieldStep(field);
    input.min = getRacePhysiologyFieldMin(field);
    if (field === 'genderRatio') input.max = '100';
    if (field === 'identicalProbability') input.max = '100';
    if (field === 'companionEggsMean') input.max = '9999';
    if (field === 'fetalBulkRatio') input.max = '3';
    input.dataset.racePhysiologyField = field;
    input.value = getRacePhysiologyInputValue(race, field);
    input.placeholder = RACE_PHYSIOLOGY_FIELD_HINTS[field] || '';
    label.appendChild(input);

    {
      const badge = document.createElement('span');
      badge.className = 'bs-bt-race-editor-badge';
      badge.textContent = getEditorFieldSource('racePhysiologyOverrides', race, field);
      label.appendChild(badge);
    }
    if (field === 'fetalBulkRatio') {
      // 留空时预览自动值：跟着编辑器里尚未保存的额外排卵、同卵率、伴生卵与胚型一起变
      const peer = (name) => editorNode.querySelector(`[data-race-physiology-field="${name}"]`);
      const ovulation = peer('orgasmOvulationAmount');
      const identical = peer('identicalProbability');
      const eggs = peer('companionEggsMean');
      appendRaceFieldHelp(label, field, input, undefined, {
        watch: [ovulation, identical, eggs, embryoSelect].filter(Boolean),
        context: () => ({
          autoFetalBulkRatio: computeAutoFetalBulkRatio({
            orgasmOvulationAmount: ovulation?.value,
            identicalProbability: identical?.value,
            companionEggsMean: ['胎生', '胎转卵生'].includes(embryoSelect.value) ? 0 : eggs?.value,
          }),
        }),
      });
    } else {
      appendRaceFieldHelp(label, field, input);
    }

    editorNode.appendChild(label);
  }

  renderRaceBodySizeEditorFields(editorNode, race);
}

function getRaceBodySizeInputValue(race, field) {
  const override = getEncyclopediaEditorSettings().racePhysiologyOverrides?.[race];
  if (override && Object.prototype.hasOwnProperty.call(override, field)) return override[field];
  return getEditorBaseRaceProfile(race)?.[field] ?? null;
}

// 追踪页的体型：个体值优先，没有就标示种族平均；变化态另附
// 体型级别在画面上的名称：第 4 级在名录里叫「人类」，放在人类角色身上像种族名写了两次，画面改叫「常人」；提示词照旧
const BODY_SIZE_DISPLAY_NAMES = Object.freeze(BODY_SIZE_LEVEL_NAMES.map((name) => (name === '人类' ? '常人' : name)));

/** 级别名看四舍五入后的整数级：3.9 是「常人」，3.4 才是「偏小」；数字照实显示 */
function formatBodySizeLevel(value) {
  return `${Math.round(value * 10) / 10} 级（${BODY_SIZE_DISPLAY_NAMES[Math.max(0, Math.min(6, Math.round(value) - 1))]}）`;
}

/** 常态体型：有个体体型照写；只有种族平均时前面加「约」。标准差不显示 */
function formatCharacterBodySizeLabel(base = {}) {
  const resolved = resolveBodySize({ race: base.race, bloodline: base.bloodline, bodySize: base.bodySize });
  if (resolved.kind === 'variable') return '可变';
  if (resolved.kind === 'unknown') return '未记录（依个体）';
  const own = clampIndividualBodySize(base.bodySize) !== null;
  return `${own ? '' : '约 '}${formatBodySizeLevel(resolved.size)}`;
}

/**
 * 身材一行：体重×肌肉的文字、罩杯、臀部；孕期或产后附上相对孕前的变化。
 * 滑鼠提示列出基准、增量与倾向的数值。
 */
function formatBodyFigureLabel(profile = {}) {
  const base = profile.base || {};
  const baseline = getBodyBaseline(base);
  const body = getCurrentBody(profile);
  const muscle = baseline.muscle ?? base.muscle ?? 50;
  // 非人形只看胖瘦；半人形与形体不定照人类等效值写（v1.8.3：不看 vitalityLevel）
  const human = hasHumanFigure(base);
  const figure = (build, bust, hip) => (human ? `${getBodyBuildTextV183(build, muscle)}·${getCupLabel(bust)}罩杯·臀${getHipText(hip)}` : getBodyBuildTextV183(build, muscle));
  // 孕期与产后的变化另起一行，只写方向与幅度；母体倾向、增长倾向是隐藏数值，不上画面
  const inc = body.increments;
  const parts = [];
  const cups = Math.round((Number(inc.bust) || 0) / 5) / 2;
  if (human && Math.abs(cups) >= 0.5) parts.push(`胸${cups > 0 ? '+' : ''}${cups}罩杯`);
  if (Math.abs(Number(inc.build) || 0) >= 1) parts.push(`体重${inc.build > 0 ? '+' : ''}${Math.round(inc.build)}`);
  if (human && Math.abs(Number(inc.hip) || 0) >= 1) parts.push(`臀${inc.hip > 0 ? '+' : ''}${Math.round(inc.hip)}`);
  return {
    value: figure(body.build, body.bust, body.hip),
    change: parts.join('、'),
    before: parts.length > 0 ? figure(baseline.build, baseline.bust, baseline.hip) : '',
  };
}

function formatSignedOffset(value) {
  const rounded = Math.round(Number(value) * 100) / 100;
  return rounded > 0 ? `+${rounded}` : `${rounded}`;
}

function formatLevelShort(value) {
  return `${Math.round(value * 10) / 10} 级`;
}

/** 鞘的级数（子宫图量尺旁的数字）；体型可变或未知时回传 null */
function getSheathLevel(base = {}, experience = {}) {
  const resolved = resolveBodySize({ race: base.race, bloodline: base.bloodline, bodySize: base.bodySize });
  if (resolved.kind !== 'fixed') return null;
  return getSheathSize(resolved, { offset: normalizeSheathOffset(base.sheathOffset), stretch: getSheathStretch(experience) });
}

/**
 * 子宫图画阴道用：鞘相对她自己体型的级数（高挑的人相对偏短、娇小的偏长，鞘偏移与经产扩张照加），
 * 与是否经产松宽。体型可变或未知时照相称画
 */
function getSheathShape(base = {}, experience = {}) {
  const resolved = resolveBodySize({ race: base.race, bloodline: base.bloodline, bodySize: base.bodySize });
  const stretch = getSheathStretch(experience);
  if (resolved.kind !== 'fixed') return { relative: 0, loose: stretch > 0 };
  const sheath = getSheathSize(resolved, { offset: normalizeSheathOffset(base.sheathOffset), stretch });
  return { relative: sheath - resolved.size, loose: stretch > 0 };
}

/**
 * 鞘（有效）：种族平均 ＋ 0.25 ×（个体 − 平均）＋ 鞘偏移 ＋ 经产扩张。
 * 回传 { value, title }，value 只写级数，和体型并在同一行；可变或未知回 null
 */
function formatSheathLabel(base = {}, experience = {}) {
  const resolved = resolveBodySize({ race: base.race, bloodline: base.bloodline, bodySize: base.bodySize });
  if (resolved.kind !== 'fixed') return null;
  const offset = normalizeSheathOffset(base.sheathOffset);
  const stretch = getSheathStretch(experience);
  const notes = [
    ...(offset !== 0 ? [`个人偏移 ${formatSignedOffset(offset)}`] : []),
    ...(stretch > 0 ? [`经产扩张 +${Math.round(stretch * 1000) / 1000}`] : []),
  ];
  return {
    value: describeSheathOffset(offset, stretch),
    title: `鞘（实际舒适的深度）与同体型的人相比；鞘与身高只有弱相关。计算值 ${formatLevelShort(getSheathSize(resolved, { offset, stretch }))} ＝ 种族平均 ＋ 0.25 ×（个体 − 平均）＋ 个人偏移 ＋ 经产扩张${notes.length > 0 ? `；本人：${notes.join('，')}` : ''}`,
  };
}

/** 剑：精方体型 ＋ 剑偏移。回传 { value, title }；可变或未知回 null */
function formatSwordLabel(base = {}, swordOffset = 0) {
  const resolved = resolveBodySize({ race: base.race, bloodline: base.bloodline, bodySize: base.bodySize });
  if (resolved.kind !== 'fixed') return null;
  const offset = normalizeSwordOffset(swordOffset);
  return {
    value: describeSwordOffset(offset, { short: true }),
    title: `剑与同体型的人相比。计算值 ${formatLevelShort(getSwordSize(resolved, offset))} ＝ 体型 ＋ 剑偏移${offset !== 0 ? `（${formatSignedOffset(offset)}）` : ''}；体型契合以剑对鞘计算`,
  };
}

/** 变化态体型另起一行；个体体型偏离种族平均多少，变化态跟着偏移。没有变化态回空字串 */
function formatAltFormBodySizeLabel(base = {}) {
  const resolved = resolveBodySize({ race: base.race, bloodline: base.bloodline, bodySize: base.bodySize });
  const alt = getAltFormBodySize(resolved);
  if (alt === null) return '';
  return `${clampIndividualBodySize(base.bodySize) !== null ? '' : '约 '}${formatBodySizeLevel(alt)}`;
}

function encodeBodySizeOption(value) {
  if (value === BODY_SIZE_INDIVIDUAL) return BODY_SIZE_INDIVIDUAL;
  return typeof value === 'number' ? String(value) : BODY_SIZE_VARIABLE_OPTION;
}

function decodeBodySizeOption(value) {
  if (value === BODY_SIZE_INDIVIDUAL) return BODY_SIZE_INDIVIDUAL;
  const num = Number(value);
  return value !== BODY_SIZE_VARIABLE_OPTION && value !== '' && Number.isFinite(num) ? num : null;
}

function appendBodySizeLevelOptions(select) {
  BODY_SIZE_LEVEL_NAMES.forEach((name, index) => {
    const option = document.createElement('option');
    option.value = String(index + 1);
    option.textContent = `${index + 1} ${BODY_SIZE_DISPLAY_NAMES[index] || name}`;
    select.appendChild(option);
  });
}

// 体型三栏：常态体型可为 1–7、可变或依个体；变化态可为 1–7 或无
function renderRaceBodySizeEditorFields(editorNode, race) {
  const appendField = (field, labelText, control) => {
    const label = document.createElement('label');
    label.className = 'bs-bt-race-editor-field';
    label.setAttribute('for', control.id);
    const text = document.createElement('span');
    text.textContent = labelText;
    label.appendChild(text);
    control.className = 'text_pole';
    control.dataset.raceBodySizeField = field;
    label.appendChild(control);
    const badge = document.createElement('span');
    badge.className = 'bs-bt-race-editor-badge';
    badge.textContent = getEditorFieldSource('racePhysiologyOverrides', race, field);
    label.appendChild(badge);
    const read = field === 'bodySize' ? () => decodeBodySizeOption(control.value)
      : field === 'altFormBodySize' ? () => (control.value === '' ? null : Number(control.value))
        : control.type === 'checkbox' ? () => control.checked
          : () => control.value;
    appendRaceFieldHelp(label, field, control, read);
    editorNode.appendChild(label);
  };

  const sizeSelect = document.createElement('select');
  sizeSelect.id = 'bs-bt-race-field-bodySize';
  sizeSelect.title = '1–7 级，人类为 4；可变＝随对象调整，与任何对象都恰好契合；依个体＝同族差异过大，由子项或个体决定';
  appendBodySizeLevelOptions(sizeSelect);
  for (const [value, text] of [[BODY_SIZE_VARIABLE_OPTION, '可变'], [BODY_SIZE_INDIVIDUAL, '依个体']]) {
    const option = document.createElement('option');
    option.value = value;
    option.textContent = text;
    sizeSelect.appendChild(option);
  }
  sizeSelect.value = encodeBodySizeOption(getRaceBodySizeInputValue(race, 'bodySize'));
  appendField('bodySize', '体型', sizeSelect);

  const sdInput = document.createElement('input');
  sdInput.id = 'bs-bt-race-field-bodySizeSd';
  sdInput.type = 'number';
  sdInput.step = '0.05';
  sdInput.min = '0';
  sdInput.max = String(BODY_SIZE_SD_MAX);
  sdInput.placeholder = '族内个体差异（级）；人类 0.4';
  const sd = getRaceBodySizeInputValue(race, 'bodySizeSd');
  sdInput.value = sd === null ? '' : String(sd);
  appendField('bodySizeSd', '体型标准差', sdInput);

  const altSelect = document.createElement('select');
  altSelect.id = 'bs-bt-race-field-altFormBodySize';
  altSelect.title = '龙的真身、妖精的适应态等；无＝没有变化态';
  const none = document.createElement('option');
  none.value = '';
  none.textContent = '无';
  altSelect.appendChild(none);
  appendBodySizeLevelOptions(altSelect);
  const alt = getRaceBodySizeInputValue(race, 'altFormBodySize');
  altSelect.value = typeof alt === 'number' ? String(alt) : '';
  appendField('altFormBodySize', '变化态体型', altSelect);

  const planSelect = document.createElement('select');
  planSelect.id = 'bs-bt-race-field-bodyPlan';
  planSelect.title = '人形：三围都适用；半人形：人身接非人下半身（兽躯的孕肚在兽躯，尾身的孕肚在前腹）；非人形：三围不适用；任意：形体不固定';
  for (const plan of RACE_BODY_PLANS) {
    const option = document.createElement('option');
    option.value = plan;
    option.textContent = RACE_BODY_PLAN_LABELS[plan];
    planSelect.appendChild(option);
  }
  planSelect.value = String(getRaceBodySizeInputValue(race, 'bodyPlan') || 'humanoid');
  appendField('bodyPlan', '体态', planSelect);

  // 代谢步调（1.5.4）：代谢型与水栖、独居两个标签
  const metabolismSelect = document.createElement('select');
  metabolismSelect.id = 'bs-bt-race-field-metabolismType';
  for (const type of METABOLISM_TYPE_KEYS) {
    const option = document.createElement('option');
    option.value = type;
    option.textContent = METABOLISM_TYPES[type].label;
    metabolismSelect.appendChild(option);
  }
  metabolismSelect.value = String(getRaceBodySizeInputValue(race, 'metabolismType') || 'warm');
  appendField('metabolismType', '代谢型', metabolismSelect);

  for (const [field, text] of [['aquatic', '水栖'], ['solitary', '独居']]) {
    const box = document.createElement('input');
    box.id = `bs-bt-race-field-${field}`;
    box.type = 'checkbox';
    box.checked = getRaceBodySizeInputValue(race, field) === true;
    appendField(field, text, box);
    box.className = 'bs-bt-race-editor-check';
  }
  // 沉睡之种（1.6.4）：父方种族的胚胎滞育型别
  const diapauseSelect = document.createElement('select');
  diapauseSelect.id = `bs-bt-race-field-${RACE_DIAPAUSE_FIELD}`;
  for (const mode of RACE_DIAPAUSE_MODES) {
    const option = document.createElement('option');
    option.value = mode;
    option.textContent = mode === 'none' ? '没有' : DIAPAUSE_MODES[mode].label;
    diapauseSelect.appendChild(option);
  }
  diapauseSelect.value = String(getRaceBodySizeInputValue(race, RACE_DIAPAUSE_FIELD) || 'none');
  appendField(RACE_DIAPAUSE_FIELD, '沉睡之种', diapauseSelect);
}

function readRaceBodySizeEditorValues() {
  const values = {};
  const size = document.querySelector('[data-race-body-size-field="bodySize"]');
  if (size instanceof HTMLSelectElement) values.bodySize = decodeBodySizeOption(size.value);
  const sd = document.querySelector('[data-race-body-size-field="bodySizeSd"]');
  if (sd instanceof HTMLInputElement) {
    const text = String(sd.value || '').trim();
    const num = Number(text);
    values.bodySizeSd = text === '' || !Number.isFinite(num) ? null : num;
  }
  const alt = document.querySelector('[data-race-body-size-field="altFormBodySize"]');
  if (alt instanceof HTMLSelectElement) values.altFormBodySize = alt.value === '' ? null : Number(alt.value);
  const plan = document.querySelector('[data-race-body-size-field="bodyPlan"]');
  if (plan instanceof HTMLSelectElement && RACE_BODY_PLANS.includes(plan.value)) values.bodyPlan = plan.value;
  const metabolism = document.querySelector('[data-race-body-size-field="metabolismType"]');
  if (metabolism instanceof HTMLSelectElement && METABOLISM_TYPE_KEYS.includes(metabolism.value)) values.metabolismType = metabolism.value;
  for (const field of ['aquatic', 'solitary']) {
    const box = document.querySelector(`[data-race-body-size-field="${field}"]`);
    if (box instanceof HTMLInputElement) values[field] = box.checked;
  }
  const diapause = document.querySelector(`[data-race-body-size-field="${RACE_DIAPAUSE_FIELD}"]`);
  if (diapause instanceof HTMLSelectElement && RACE_DIAPAUSE_MODES.includes(diapause.value)) values[RACE_DIAPAUSE_FIELD] = diapause.value;
  return values;
}

function collectRacePhysiologyEditorProfile(race, { onlyDiff = false } = {}) {
  const base = getEditorBaseRaceProfile(race);
  const builtin = base && { ...base, ...(isEditingCard() && !isCustomRace(race) ? getSettings(getContextSafe()).racePhysiologyOverrides?.[race] : {}) };
  if (!builtin) return null;
  const result = {};
  const displayNameInput = document.querySelector(`[data-race-display-name-field="${RACE_DISPLAY_NAME_FIELD}"]`);
  if (displayNameInput instanceof HTMLInputElement && !isCustomRace(race)) {
    const value = String(displayNameInput.value || '').trim();
    const error = validateRaceDisplayName(value, race);
    if (error) {
      const statusNode = document.getElementById('bs-bt-race-editor-status');
      if (statusNode) statusNode.textContent = `族名覆盖无效：${error}`;
      return null;
    }
    const baseValue = getRaceDisplayNameBaseValue(race);
    const normalized = value === race ? '' : value;
    if (normalized && (!onlyDiff || normalized !== baseValue)) result[RACE_DISPLAY_NAME_FIELD] = normalized;
  }
  const introductionInput = document.querySelector(`[data-race-introduction-field="${RACE_INTRODUCTION_FIELD}"]`);
  if (introductionInput instanceof HTMLTextAreaElement) {
    const value = String(introductionInput.value || '').trim();
    const baseValue = getRaceIntroductionBaseValue(race);
    const changed = value !== baseValue;
    if (value && (!onlyDiff || changed)) result[RACE_INTRODUCTION_FIELD] = value;
  }
  const inheritanceSelect = document.querySelector(`[data-race-inheritance-field="${RACE_INHERITANCE_FIELD}"]`);
  if (inheritanceSelect instanceof HTMLSelectElement) {
    const value = String(inheritanceSelect.value || RACE_INHERITANCE_MODES.NORMAL);
    if (!onlyDiff || value !== builtin[RACE_INHERITANCE_FIELD]) result[RACE_INHERITANCE_FIELD] = value;
  }
  const embryoSelect = document.querySelector(`[data-race-embryo-field="${RACE_EMBRYO_TYPE_FIELD}"]`);
  if (embryoSelect instanceof HTMLSelectElement) {
    const value = String(embryoSelect.value || builtin[RACE_EMBRYO_TYPE_FIELD]);
    if (!onlyDiff || value !== builtin[RACE_EMBRYO_TYPE_FIELD]) result[RACE_EMBRYO_TYPE_FIELD] = value;
  }
  const growthSelect = document.querySelector(`[data-race-growth-field="${RACE_GROWTH_SHAPE_FIELD}"]`);
  if (growthSelect instanceof HTMLSelectElement) {
    const value = normalizeFetalGrowthShape(growthSelect.value);
    if (value && (!onlyDiff || value !== getEditorBaseGrowthShape(builtin))) result[RACE_GROWTH_SHAPE_FIELD] = value;
  }
  for (const field of EDITABLE_RACE_PHYSIOLOGY_FIELDS) {
    const input = document.querySelector(`[data-race-physiology-field="${field}"]`);
    if (!(input instanceof HTMLInputElement)) continue;
    let value;
    if ((field === 'genderRatio' || field === 'fetalBulkRatio') && String(input.value || '').trim() === '') value = null;
    else {
      const num = Number(input.value);
      if (!Number.isFinite(num)) continue;
      value = (field === 'orgasmOvulationAmount' || field === 'genderRatio' || field === 'companionEggsMean') ? Math.round(num) : num;
    }
    const baseValue = builtin[field];
    const changed = value === null ? baseValue !== null : Math.abs(Number(value) - Number(baseValue)) > 0.0001;
    if (!onlyDiff || changed) result[field] = value;
  }
  for (const [field, value] of Object.entries(readRaceBodySizeEditorValues())) {
    const baseValue = builtin[field] ?? null;
    const changed = typeof value === 'number' && typeof baseValue === 'number'
      ? Math.abs(value - baseValue) > 0.0001
      : value !== baseValue;
    if (!onlyDiff || changed) result[field] = value;
  }
  return result;
}

async function saveRacePhysiologyOverrideFromEditor(ctx, mode = 'diff') {
  if (!ctx || !selectedRaceEncyclopedia) return;
  const custom = isCustomRace(selectedRaceEncyclopedia);
  const collected = collectRacePhysiologyEditorProfile(selectedRaceEncyclopedia, { onlyDiff: mode === 'diff' && !custom });
  if (!collected) return;
  const iconSelect = document.getElementById('bs-bt-race-custom-icon');
  // 自订物种没有内置值可退，整份存下，连同借用的族谱图示
  const profile = custom
    ? { ...collected, [CUSTOM_RACE_FIELD]: true, [CUSTOM_RACE_ICON_FIELD]: (iconSelect instanceof HTMLSelectElement && iconSelect.value) || getCustomRaceIconRace(selectedRaceEncyclopedia) || '人类' }
    : collected;
  const name = selectedRaceEncyclopedia;
  await saveEncyclopediaPatch(ctx, current => {
    const overrides = removeRaceOverrideEntry(current.racePhysiologyOverrides, name);
    if (Object.keys(profile).length) overrides[name] = profile;
    return { racePhysiologyOverrides: overrides };
  });
  racePhysiologyEditorOpen = false;
  renderRaceEncyclopediaPage(ctx);
}

async function resetRacePhysiologyOverride(ctx) {
  if (!ctx || !selectedRaceEncyclopedia) return;
  if (isCustomRace(selectedRaceEncyclopedia) && !confirmDeleteCustomRace(ctx, selectedRaceEncyclopedia)) return;
  await clearOverrideEntry(ctx, 'race', selectedRaceEncyclopedia);
  racePhysiologyEditorOpen = false;
  renderRaceEncyclopediaPage(ctx);
}

/** 这个聊天里用到某物种的角色、胎儿、孩子与精方（种族字串的成分含它就算） */
function countRaceUsage(chatState, race) {
  const uses = (value) => getRaceComponents(String(value || '')).includes(race);
  let count = 0;
  for (const character of Object.values(chatState?.characters || {})) {
    const profile = character?.profile || {};
    if (uses(profile.base?.race)) count += 1;
    count += (profile.pregnant?.fetuses || []).filter((fetus) => uses(fetus?.race)).length;
    count += (profile.children || []).filter((child) => uses(child?.race)).length;
  }
  for (const sire of Object.values(chatState?.sires || {})) if (uses(sire?.race)) count += 1;
  return count;
}

/** 删除自订物种前确认：用到它的角色保留种族字串，之后变回名录外 */
function confirmDeleteCustomRace(ctx, race) {
  const used = countRaceUsage(getChatState(ctx, getSettings(ctx)), race);
  const note = used > 0 ? `这个聊天里有 ${used} 名角色、胎儿、孩子或精方用到它，删除后它们保留种族名称，但会变回名录外（数值退回预设）。` : '';
  return globalThis.confirm ? globalThis.confirm(`删除自订物种「${race}」？${note}`) : true;
}

/** 族谱图示只能借用内置物种的图 */
function fillCustomRaceIconSelect(select, selected = '人类') {
  if (!(select instanceof HTMLSelectElement)) return;
  if (select.options.length !== ALL_BUILTIN_RACES.length) {
    select.innerHTML = '';
    for (const race of ALL_BUILTIN_RACES) {
      const option = document.createElement('option');
      option.value = race;
      option.textContent = race;
      select.appendChild(option);
    }
  }
  select.value = ALL_BUILTIN_RACES.includes(selected) ? selected : '人类';
}

function setCustomRaceStatus(text, kind = '') {
  const node = document.getElementById('bs-bt-custom-race-status');
  if (!node) return;
  node.textContent = text;
  node.dataset.kind = kind;
}

/** 自订物种区块：范本选单（含自订）、图示选单 */
function renderCustomRacePanel() {
  const template = document.getElementById('bs-bt-custom-race-template');
  if (template instanceof HTMLSelectElement) {
    const current = template.value || '人类';
    template.innerHTML = '';
    for (const group of getRaceEncyclopediaGroups()) {
      const optgroup = document.createElement('optgroup');
      optgroup.label = group.label;
      for (const race of group.races) {
        const option = document.createElement('option');
        option.value = race;
        option.textContent = race;
        optgroup.appendChild(option);
      }
      template.appendChild(optgroup);
    }
    template.value = getRaceEncyclopediaList().includes(current) ? current : '人类';
  }
  const icon = document.getElementById('bs-bt-custom-race-icon');
  if (icon instanceof HTMLSelectElement && !icon.options.length) {
    fillCustomRaceIconSelect(icon, ALL_BUILTIN_RACES.includes(template?.value) ? template.value : getCustomRaceIconRace(template?.value) || '人类');
  }
}

/** 把一个自订物种（含名录勾选）写进当前编辑范围；同名的自订物种直接覆盖 */
async function saveCustomRaceDefinition(ctx, name, definition) {
  await saveEncyclopediaPatch(ctx, (current) => {
    const overrides = removeRaceOverrideEntry(current.racePhysiologyOverrides, name);
    overrides[name] = definition;
    const patch = { racePhysiologyOverrides: overrides };
    // 名录自订过勾选时，新物种预设勾上
    const selection = normalizeRaceCatalogSelection(current.raceCatalogSelection);
    if (selection && !selection.races.includes(name)) patch.raceCatalogSelection = { ...selection, races: [...selection.races, name] };
    return patch;
  });
}

async function createCustomRaceFromPanel(ctx) {
  const name = String(document.getElementById('bs-bt-custom-race-name')?.value || '').trim();
  const error = validateCustomRaceName(name);
  if (error) throw new Error(error);
  const template = String(document.getElementById('bs-bt-custom-race-template')?.value || '人类');
  const icon = String(document.getElementById('bs-bt-custom-race-icon')?.value || '人类');
  const definition = { ...buildCustomRaceFromTemplate(template), [CUSTOM_RACE_ICON_FIELD]: icon };
  await saveCustomRaceDefinition(ctx, name, definition);
  selectedRaceEncyclopedia = name;
  const nameInput = document.getElementById('bs-bt-custom-race-name');
  if (nameInput) nameInput.value = '';
  setCustomRaceStatus(`已以「${template}」为范本建立「${name}」，接着按「编辑自订物种」调整数值与短敘述。`, 'success');
}

/** 汇出：{ name, ...定义 }，可贴到别的聊天或讨论区 */
function exportCustomRaceToPanel() {
  const name = selectedRaceEncyclopedia;
  if (!isCustomRace(name)) throw new Error('请先在上方选单选一个自订物种。');
  const definition = getEncyclopediaEditorSettings().racePhysiologyOverrides?.[name];
  const text = JSON.stringify({ name, ...definition }, null, 2);
  const box = document.getElementById('bs-bt-custom-race-json');
  if (box) box.value = text;
  globalThis.navigator?.clipboard?.writeText?.(text).catch(() => {});
  setCustomRaceStatus(`已汇出「${name}」，也已复制到剪贴簿。`, 'success');
}

async function importCustomRaceFromPanel(ctx) {
  let parsed;
  try {
    parsed = JSON.parse(String(document.getElementById('bs-bt-custom-race-json')?.value || ''));
  } catch (error) {
    throw new Error(`JSON 格式错误：${String(error?.message || error)}`);
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('JSON 必须是单一物种的物件。');
  const name = String(parsed.name || '').trim();
  const existing = isCustomRace(name);
  const error = validateCustomRaceName(name, { allowExisting: existing });
  if (error) throw new Error(error);
  const { name: _name, ...rest } = parsed;
  const patch = sanitizeRacePhysiologyProfilePatch({ ...rest, [CUSTOM_RACE_FIELD]: true });
  // 缺的栏位以人类为底补齐，存下来就是完整定义
  const definition = { ...buildCustomRaceFromTemplate('人类'), ...patch, [CUSTOM_RACE_FIELD]: true };
  if (existing && globalThis.confirm && !globalThis.confirm(`已有自订物种「${name}」，要用汇入的内容覆盖吗？`)) return;
  await saveCustomRaceDefinition(ctx, name, definition);
  selectedRaceEncyclopedia = name;
  setCustomRaceStatus(`已汇入「${name}」。`, 'success');
}

function copyHumanPhysiologyToEditor() {
  const human = getBuiltinRacePhysiologyProfile('人类');
  if (!human) return;
  const introductionInput = document.querySelector(`[data-race-introduction-field="${RACE_INTRODUCTION_FIELD}"]`);
  if (introductionInput instanceof HTMLTextAreaElement) introductionInput.value = '';
  const inheritanceSelect = document.querySelector(`[data-race-inheritance-field="${RACE_INHERITANCE_FIELD}"]`);
  if (inheritanceSelect instanceof HTMLSelectElement) {
    inheritanceSelect.value = human[RACE_INHERITANCE_FIELD] || RACE_INHERITANCE_MODES.NORMAL;
  }
  const embryoSelect = document.querySelector(`[data-race-embryo-field="${RACE_EMBRYO_TYPE_FIELD}"]`);
  if (embryoSelect instanceof HTMLSelectElement) embryoSelect.value = human[RACE_EMBRYO_TYPE_FIELD] || '胎生';
  const growthSelect = document.querySelector(`[data-race-growth-field="${RACE_GROWTH_SHAPE_FIELD}"]`);
  if (growthSelect instanceof HTMLSelectElement) growthSelect.value = getEditorBaseGrowthShape(human);
  for (const field of EDITABLE_RACE_PHYSIOLOGY_FIELDS) {
    const input = document.querySelector(`[data-race-physiology-field="${field}"]`);
    if (!(input instanceof HTMLInputElement)) continue;
    input.value = human[field] === null ? '' : String(human[field]);
  }
  const size = document.querySelector('[data-race-body-size-field="bodySize"]');
  if (size instanceof HTMLSelectElement) size.value = encodeBodySizeOption(human.bodySize);
  const sd = document.querySelector('[data-race-body-size-field="bodySizeSd"]');
  if (sd instanceof HTMLInputElement) sd.value = human.bodySizeSd === null ? '' : String(human.bodySizeSd);
  const alt = document.querySelector('[data-race-body-size-field="altFormBodySize"]');
  if (alt instanceof HTMLSelectElement) alt.value = '';
  const plan = document.querySelector('[data-race-body-size-field="bodyPlan"]');
  if (plan instanceof HTMLSelectElement) plan.value = human.bodyPlan || 'humanoid';
  const metabolism = document.querySelector('[data-race-body-size-field="metabolismType"]');
  if (metabolism instanceof HTMLSelectElement) metabolism.value = human.metabolismType || 'warm';
  for (const field of ['aquatic', 'solitary']) {
    const box = document.querySelector(`[data-race-body-size-field="${field}"]`);
    if (box instanceof HTMLInputElement) box.checked = human[field] === true;
  }
  const diapause = document.querySelector(`[data-race-body-size-field="${RACE_DIAPAUSE_FIELD}"]`);
  if (diapause instanceof HTMLSelectElement) diapause.value = human[RACE_DIAPAUSE_FIELD] || 'none';
}

function openRacePhysiologyEditor(ctx) {
  if (!selectedRaceEncyclopedia) return;
  racePhysiologyEditorOpen = true;
  renderRaceEncyclopediaPage(ctx);
}

function closeRacePhysiologyEditor() {
  racePhysiologyEditorOpen = false;
  const modal = document.getElementById('bs-bt-race-editor-modal');
  if (modal) modal.hidden = true;
}

function renderDerivedTypeEditor(derivedType) {
  const editor = document.getElementById('bs-bt-derived-editor');
  const builtinFlux = DERIVED_TYPE_FLUX_PROFILES[derivedType];
  const builtinInheritance = DERIVED_TYPE_INHERITANCE_PROFILES[derivedType];
  if (!editor || !builtinFlux || !builtinInheritance) return;
  const override = getEncyclopediaEditorSettings().derivedTypeOverrides?.[derivedType] || {};
  const flux = { ...builtinFlux, ...override };
  const globalDerived = isEditingCard() ? getSettings(getContextSafe()).derivedTypeOverrides?.[derivedType] || {} : {};
  const displayName = override.displayName !== undefined ? String(override.displayName || '') : String(globalDerived.displayName || '');
  const introductionLine = override.introductionLine || DERIVED_TYPE_INTRODUCTION_LINES[derivedType] || '';
  const inheritance = { ...builtinInheritance, ...override };
  const cycle = { ...(DERIVED_TYPE_SIRE_CYCLE_PROFILES[derivedType] || {}), ...override };
  editor.innerHTML =
    '<label class="bs-bt-race-editor-field bs-bt-race-editor-field-wide"><span>显示名覆盖</span><input id="bs-bt-derived-display-name" class="text_pole" type="text" maxlength="12" placeholder="留空沿用「' + escapeHtml(derivedType) + '」；不改存档键" value="' + escapeHtml(displayName) + '" /></label>' +
    '<label class="bs-bt-race-editor-field bs-bt-race-editor-field-wide"><span>衍生短敘述</span><textarea id="bs-bt-derived-introduction-line" class="text_pole bs-bt-race-introduction-input">' + escapeHtml(introductionLine) + '</textarea></label>' +
    '<label class="bs-bt-race-editor-field bs-bt-race-editor-field-wide"><span>Flux 描述</span><textarea id="bs-bt-derived-flux-definition" class="text_pole bs-bt-race-introduction-input">' + escapeHtml(flux.fluxDefinition || '') + '</textarea></label>' +
    '<label class="bs-bt-race-editor-field"><span>遗传速度</span><input id="bs-bt-derived-inheritance-speed" class="text_pole" type="number" min="0" step="0.01" value="' + escapeHtml(inheritance.inheritanceSpeed) + '" /></label>' +
    '<label class="bs-bt-race-editor-field" title="极性需求累积的快慢：1 是 48 小时从 0 到 100，越大越急。可填 0.05–5"><span>极性步调</span><input id="bs-bt-derived-flux-pace" class="text_pole" type="number" min="0.05" max="5" step="0.05" value="' + escapeHtml(flux.fluxPace ?? 1) + '" /></label>' +
    '<label class="bs-bt-race-editor-field" title="个人生日：每年以自己的生日为中心，要设历法并填年龄才生效"><span>精力周期定锚</span><select id="bs-bt-derived-sire-cycle-anchor" class="text_pole">'
      + [['default', '各自周期／历法'], ['birthday', '个人生日']].map(([value, label]) => `<option value="${value}"${value === (cycle.sireCycleAnchor || 'default') ? ' selected' : ''}>${label}</option>`).join('') + '</select></label>' +
    '<label class="bs-bt-race-editor-field" title="精方精力周期的起伏：波峰品质 ×(1＋幅度)。填 0 没有周期，默认 0.1；负值是峰期那几天变弱（最低 −0.8），峰期要大于 0"><span>精力周期幅度</span><input id="bs-bt-derived-sire-cycle-amplitude" class="text_pole" type="number" min="-0.8" max="3" step="0.05" value="' + escapeHtml(cycle.sireCycleAmplitude ?? 0.1) + '" /></label>' +
    '<label class="bs-bt-race-editor-field" title="填 0 是平滑起伏；填几天就平时持平，每轮只有这几天冲高（易感期、发情期）"><span>精力周期峰期（天）</span><input id="bs-bt-derived-sire-cycle-peak" class="text_pole" type="number" min="0" max="60" step="1" value="' + escapeHtml(cycle.sireCyclePeakDays ?? 0) + '" /></label>' +
    '<label class="bs-bt-race-editor-field bs-bt-race-editor-field-wide" title="精方冲到高峰时，摘要行写给模型的状态。留空就写通用的「正值精力高峰，精液浓稠量多」"><span>精力周期短叙述</span><textarea id="bs-bt-derived-sire-cycle-prompt" class="text_pole bs-bt-race-introduction-input" placeholder="例：正值易感期：信息素浓烈失控……">' + escapeHtml(cycle.sireCyclePrompt || '') + '</textarea></label>';
  const fields = ['displayName', 'introductionLine', 'fluxDefinition', 'inheritanceSpeed', 'fluxPace', 'sireCycleAnchor', 'sireCycleAmplitude', 'sireCyclePeakDays', 'sireCyclePrompt'];
  editor.querySelectorAll('label').forEach((label, index) => {
    const badge = document.createElement('span');
    badge.className = 'bs-bt-race-editor-badge';
    badge.textContent = getEditorFieldSource('derivedTypeOverrides', derivedType, fields[index]);
    label.appendChild(badge);
  });
}

function collectDerivedTypeEditorOverride(derivedType) {
  const builtinFlux = DERIVED_TYPE_FLUX_PROFILES[derivedType];
  const builtinInheritance = DERIVED_TYPE_INHERITANCE_PROFILES[derivedType];
  if (!builtinFlux || !builtinInheritance) return null;
  const result = {};
  const globalOverride = isEditingCard() ? getSettings(getContextSafe()).derivedTypeOverrides?.[derivedType] || {} : {};
  const rawDisplayName = String(document.getElementById('bs-bt-derived-display-name')?.value || '').trim();
  const displayError = validateDerivedTypeDisplayName(rawDisplayName, derivedType);
  if (displayError) {
    if (globalThis.alert) globalThis.alert(`显示名覆盖无效：${displayError}`);
    return null;
  }
  const normalizedDisplay = rawDisplayName === derivedType ? '' : rawDisplayName;
  if (normalizedDisplay && normalizedDisplay !== String(globalOverride.displayName || '')) result.displayName = normalizedDisplay;
  const introductionLine = String(document.getElementById('bs-bt-derived-introduction-line')?.value || '').trim();
  const fluxDefinition = String(document.getElementById('bs-bt-derived-flux-definition')?.value || '').trim();
  const speed = Number(document.getElementById('bs-bt-derived-inheritance-speed')?.value);
  if (introductionLine && introductionLine !== (globalOverride.introductionLine || DERIVED_TYPE_INTRODUCTION_LINES[derivedType] || '')) result.introductionLine = introductionLine;
  if (fluxDefinition && fluxDefinition !== (globalOverride.fluxDefinition || builtinFlux.fluxDefinition)) result.fluxDefinition = fluxDefinition;
  if (Number.isFinite(speed) && speed >= 0 && Math.abs(speed - (globalOverride.inheritanceSpeed ?? builtinInheritance.inheritanceSpeed)) > 0.0001) result.inheritanceSpeed = speed;
  const fluxPace = Number(document.getElementById('bs-bt-derived-flux-pace')?.value);
  if (Number.isFinite(fluxPace) && fluxPace > 0 && Math.abs(fluxPace - (globalOverride.fluxPace ?? builtinFlux.fluxPace ?? 1)) > 0.0001) result.fluxPace = fluxPace;
  // 精力周期：与（全域覆写或内建）不同才存；短叙述可以清空，代表这个衍生不写高峰叙述
  const builtinCycle = DERIVED_TYPE_SIRE_CYCLE_PROFILES[derivedType] || {};
  const baseCycle = { ...builtinCycle, ...globalOverride };
  const amplitude = Number(document.getElementById('bs-bt-derived-sire-cycle-amplitude')?.value);
  const peakDays = Number(document.getElementById('bs-bt-derived-sire-cycle-peak')?.value);
  const cyclePrompt = String(document.getElementById('bs-bt-derived-sire-cycle-prompt')?.value ?? '').trim();
  const cycleAnchor = String(document.getElementById('bs-bt-derived-sire-cycle-anchor')?.value || 'default');
  if (cycleAnchor !== (baseCycle.sireCycleAnchor || 'default')) result.sireCycleAnchor = cycleAnchor;
  if (Number.isFinite(amplitude) && amplitude >= -0.8 && Math.abs(amplitude - (baseCycle.sireCycleAmplitude ?? 0.1)) > 0.0001) result.sireCycleAmplitude = amplitude;
  if (Number.isFinite(peakDays) && peakDays >= 0 && Math.abs(peakDays - (baseCycle.sireCyclePeakDays ?? 0)) > 0.0001) result.sireCyclePeakDays = peakDays;
  if (cyclePrompt !== String(baseCycle.sireCyclePrompt || '').trim()) result.sireCyclePrompt = cyclePrompt;
  return result;
}

function closeDerivedTypeEditor() {
  derivedTypeEditorOpen = false;
  const modal = document.getElementById('bs-bt-derived-editor-modal');
  if (modal) modal.hidden = true;
}

async function saveDerivedTypeOverrideFromEditor(ctx) {
  if (!ctx || !selectedDerivedEncyclopedia) return;
  const profile = collectDerivedTypeEditorOverride(selectedDerivedEncyclopedia);
  if (!profile) return;
  const name = selectedDerivedEncyclopedia;
  await saveEncyclopediaPatch(ctx, current => {
    const overrides = removeDerivedOverrideEntry(current.derivedTypeOverrides, name);
    if (Object.keys(profile).length) overrides[name] = profile;
    return { derivedTypeOverrides: overrides };
  });
  closeDerivedTypeEditor();
  renderRaceEncyclopediaPage(ctx);
}

async function resetDerivedTypeOverride(ctx) {
  if (!ctx || !selectedDerivedEncyclopedia) return;
  await clearOverrideEntry(ctx, 'derived', selectedDerivedEncyclopedia);
  closeDerivedTypeEditor();
  renderRaceEncyclopediaPage(ctx);
}

/**
 * 列出设定档里所有还在生效的参数覆写。
 *
 * 只靠「选中某个种族 → 恢复内置」是不够的：种族名录会随版本增删（人类曾一度被移出名录），
 * 被移出名录的覆写照样参与运算，却再也选不到、删不掉。这份清单把覆写本身当成第一公民，
 * 让任何一笔都有对应的清除按钮，不必再去翻 SillyTavern 的设定档。
 */
function renderOverrideInventory(settings) {
  const section = document.getElementById('bs-bt-override-inventory');
  const list = document.getElementById('bs-bt-override-list');
  if (!section || !list) return;
  const entries = listOverrideInventory(settings);
  section.hidden = entries.length === 0;
  list.innerHTML = '';
  for (const entry of entries) {
    const row = document.createElement('div');
    row.className = 'bs-bt-override-row';

    const label = document.createElement('span');
    label.className = 'bs-bt-override-name';
    const kindLabel = entry.kind === 'derived' ? '衍生' : '种族';
    const missing = entry.kind === 'derived'
      ? !DERIVED_ENCYCLOPEDIA_LIST.includes(entry.name)
      : !getRaceEncyclopediaList().includes(entry.name);
    label.textContent = `[${kindLabel}] ${entry.name}${missing ? '（名录外）' : ''}`;
    row.appendChild(label);

    const button = document.createElement('button');
    button.className = 'menu_button bs-bt-override-clear';
    button.type = 'button';
    button.dataset.overrideKind = entry.kind;
    button.dataset.overrideName = entry.name;
    button.textContent = '清除';
    row.appendChild(button);

    list.appendChild(row);
  }
}

function renderRaceEncyclopediaPage(ctx = null) {
  const globalSettings = ctx ? getSettings(ctx) : null;
  if (globalSettings) syncRacePhysiologyOverrides(globalSettings, ctx);
  const target = document.getElementById('bs-bt-world-setting-target');
  const cardOption = target?.querySelector('option[value="card"]');
  if (cardOption) cardOption.hidden = !canWriteCardSettings(ctx);
  if (target && !canWriteCardSettings(ctx)) target.value = 'global';
  const settings = globalSettings && (isEditingCard() ? getEffectiveSettings(ctx, globalSettings) : globalSettings);
  const status = document.getElementById('bs-bt-card-settings-status');
  const card = getCardSettings(ctx);
  if (status) status.textContent = card
    ? '此卡附带世界设定：卡片覆盖 > 全域覆盖 > 内置。' + (!canWriteCardSettings(ctx) ? '当前宿主仅可读取。' : '')
    : '当前采用全域与内置设定。';
  for (const id of ['bs-bt-race-reset-override', 'bs-bt-derived-reset-override']) {
    const button = document.getElementById(id);
    if (button) button.textContent = isEditingCard() ? '清除卡片覆盖' : '清除全域覆盖';
  }
  const resetBaseline = document.getElementById('bs-bt-card-baseline-reset');
  if (resetBaseline) resetBaseline.hidden = !isEditingCard();
  initializeCalculatorUi();
  bindCalculatorRacePalette();
  bindRacePaletteModal(ctx);
  const catalogSelection = getRaceCatalogSelection(settings);
  setEncyclopediaSubpage(selectedEncyclopediaSubpage);
  const countNode = document.getElementById('bs-bt-race-count');
  const selectNode = document.getElementById('bs-bt-race-select');
  const outputNode = document.getElementById('bs-bt-race-output');
  const derivedSelectNode = document.getElementById('bs-bt-derived-select');
  const derivedOutputNode = document.getElementById('bs-bt-derived-output');
  const derivedEditButton = document.getElementById('bs-bt-derived-open-editor');
  const derivedEditorModal = document.getElementById('bs-bt-derived-editor-modal');
  const derivedEditorTitle = document.getElementById('bs-bt-derived-editor-title');
  const editButton = document.getElementById('bs-bt-race-open-editor');
  const editorModal = document.getElementById('bs-bt-race-editor-modal');
  const editorTitle = document.getElementById('bs-bt-race-editor-title');
  const worldBaselineInput = document.getElementById('bs-bt-world-baseline-prompt');
  if (!countNode || !selectNode || !outputNode || !derivedSelectNode || !derivedOutputNode) return;

  countNode.innerHTML = `物种数量：${getRaceEncyclopediaList().length}（名录启用 ${catalogSelection.races.length}）<br>衍生类型数量：${DERIVED_ENCYCLOPEDIA_LIST.length}（名录启用 ${catalogSelection.derivedTypes.length}）`;
  renderOverrideInventory(globalSettings && { ...settings,
    racePhysiologyOverrides: getEditorOverrideMap(ctx, 'racePhysiologyOverrides'),
    derivedTypeOverrides: getEditorOverrideMap(ctx, 'derivedTypeOverrides'),
  });
  renderRaceCatalogChecklist(settings);
  renderCustomRacePanel();
  renderWorldModeControls(ctx, globalSettings, settings);
  renderCalendarEditor(ctx, globalSettings, settings);
  renderDrugEditor(ctx, globalSettings, settings);
  if (settings) renderReproductiveControls(settings);
  const baselineSource = document.getElementById('bs-bt-world-baseline-source');
  if (baselineSource) baselineSource.textContent = `世界基准来源：${getSettingSource(ctx, globalSettings, 'worldBaselinePrompt')}；名录来源：${getSettingSource(ctx, globalSettings, 'raceCatalogSelection')}。`;
  if (worldBaselineInput && document.activeElement !== worldBaselineInput) {
    worldBaselineInput.value = String(settings?.worldBaselinePrompt || '');
  }
  if (!selectedRaceEncyclopedia || !getRaceEncyclopediaList().includes(selectedRaceEncyclopedia)) {
    selectedRaceEncyclopedia = getRaceEncyclopediaList()[0] || '';
  }
  if (!selectedDerivedEncyclopedia || !DERIVED_ENCYCLOPEDIA_LIST.includes(selectedDerivedEncyclopedia)) {
    selectedDerivedEncyclopedia = DERIVED_ENCYCLOPEDIA_LIST[0] || '';
  }

  selectNode.innerHTML = '';
  for (const group of getRaceEncyclopediaGroups()) {
    const optgroup = document.createElement('optgroup');
    optgroup.label = `${group.label} (${group.races.length})`;
    for (const race of group.races) {
      const option = document.createElement('option');
      option.value = race;
      const display = getRaceDisplayName(race);
      option.textContent = display !== race ? `${display}（${race}）` : race;
      option.selected = race === selectedRaceEncyclopedia;
      optgroup.appendChild(option);
    }
    selectNode.appendChild(optgroup);
  }
  derivedSelectNode.innerHTML = '';
  for (const derivedType of DERIVED_ENCYCLOPEDIA_LIST) {
    const option = document.createElement('option');
    option.value = derivedType;
    const display = getDerivedTypeDisplayName(derivedType);
    option.textContent = display !== derivedType ? `${display}（${derivedType}）` : derivedType;
    option.selected = derivedType === selectedDerivedEncyclopedia;
    derivedSelectNode.appendChild(option);
  }

  if (!selectedRaceEncyclopedia) {
    outputNode.textContent = '暂无可显示的种族资料。';
    if (editButton) editButton.disabled = true;
    closeRacePhysiologyEditor();
  } else {
    if (editButton) {
      editButton.disabled = false;
      editButton.textContent = getRacePhysiologyOverride(selectedRaceEncyclopedia) ? '编辑覆盖' : '调整参数';
    }
    if (editorModal) editorModal.hidden = !racePhysiologyEditorOpen;
    const custom = isCustomRace(selectedRaceEncyclopedia);
    if (editorTitle) editorTitle.textContent = custom ? `${selectedRaceEncyclopedia}（自订物种）参数` : `${selectedRaceEncyclopedia} 参数覆盖`;
    if (editButton && custom) editButton.textContent = '编辑自订物种';
    const resetButton = document.getElementById('bs-bt-race-reset-override');
    if (resetButton && custom) resetButton.textContent = '删除物种';
    const iconRow = document.getElementById('bs-bt-race-custom-icon-row');
    if (iconRow) iconRow.hidden = !custom;
    if (custom) fillCustomRaceIconSelect(document.getElementById('bs-bt-race-custom-icon'), getCustomRaceIconRace(selectedRaceEncyclopedia) || '人类');
    if (racePhysiologyEditorOpen) renderRacePhysiologyEditor(selectedRaceEncyclopedia);
    outputNode.innerHTML = renderRaceSheetHtml(selectedRaceEncyclopedia);
  }

  if (!selectedDerivedEncyclopedia) {
    derivedOutputNode.textContent = '暂无可显示的衍生资料。';
    if (derivedEditButton) derivedEditButton.disabled = true;
    closeDerivedTypeEditor();
    return;
  }

  if (derivedEditButton) {
    derivedEditButton.disabled = false;
    derivedEditButton.textContent = getDerivedTypeOverride(selectedDerivedEncyclopedia) ? '编辑覆盖' : '调整参数';
  }
  if (derivedEditorModal) derivedEditorModal.hidden = !derivedTypeEditorOpen;
  if (derivedEditorTitle) derivedEditorTitle.textContent = selectedDerivedEncyclopedia + ' 参数覆盖';
  if (derivedTypeEditorOpen) renderDerivedTypeEditor(selectedDerivedEncyclopedia);

  const fluxProfile = getDerivedTypeFluxProfile(selectedDerivedEncyclopedia);
  const introductionLine = getDerivedTypeIntroductionLine(selectedDerivedEncyclopedia);
  const fluxName = String(fluxProfile?.fluxName || '未知').trim() || '未知';
  const fluxDefinition = String(fluxProfile?.fluxDefinition || '').trim();
  const exemptions = getDerivedTypeMetabolismExemptions(selectedDerivedEncyclopedia);
  const inheritanceSpeed = Number(getDerivedTypeInheritanceProfile(selectedDerivedEncyclopedia)?.inheritanceSpeed);
  const fluxPace = Number(getDerivedTypeFluxProfile(selectedDerivedEncyclopedia)?.fluxPace) || 1;
  const sireCycle = getDerivedTypeSireCycleProfile(selectedDerivedEncyclopedia);
  const cycleBirthday = sireCycle.sireCycleAnchor === 'birthday';
  const cycleWeak = sireCycle.sireCycleAmplitude < 0;
  // 平滑起伏没有变弱，负幅度没峰期等于没有周期
  const cycleActive = sireCycle.sireCycleAmplitude > 0 || (cycleWeak && sireCycle.sireCyclePeakDays > 0);
  const sireCycleLine = !cycleActive
    ? '无（品质恒定）'
    : sireCycle.sireCyclePeakDays > 0
      ? `${cycleBirthday ? '每年以个人生日为中心' : '每轮'}约 ${sireCycle.sireCyclePeakDays} 天${cycleWeak ? '变弱，最低' : '冲高，最高'} ×${(1 + sireCycle.sireCycleAmplitude).toFixed(2)}${cycleBirthday ? '；设历法与年龄后生效' : ''}`
      : `平滑起伏 ±${Math.round(sireCycle.sireCycleAmplitude * 100)}%`;
  const derivedDisplay = getDerivedTypeDisplayName(selectedDerivedEncyclopedia);
  derivedOutputNode.innerHTML = renderSheetHtml({
    title: derivedDisplay !== selectedDerivedEncyclopedia ? `${derivedDisplay}（原：${selectedDerivedEncyclopedia}）` : selectedDerivedEncyclopedia,
    tags: [`Flux：${fluxName}`],
    introduction: introductionLine,
    sections: [{
      title: '衍生参数',
      rows: [
        { label: 'Flux', value: fluxName, note: fluxDefinition || '暂无额外说明。' },
        { label: '极性步调', value: `×${fluxPace}`, note: `没有解放时约 ${Math.round(480 / fluxPace) / 10} 小时从 0 偏到 100；照常生活约 ${Math.round(240 / fluxPace) / 10} 小时解放一次。` },
        { label: '代谢抵免', value: exemptions.length > 0 ? exemptions.join('、') : '无', note: exemptions.length > 0 ? '这些需求不会累积。' : '需求照原种族累积。' },
        { label: '遗传速度', value: Number.isFinite(inheritanceSpeed) ? `×${inheritanceSpeed}` : '未知', note: '孕期中衍生特征往孩子身上推进的快慢。' },
        { label: '精方精力周期', value: cycleActive ? (cycleBirthday ? `生日前后${cycleWeak ? '变弱' : '变强'}` : sireCycle.sireCyclePeakDays > 0 ? `每轮 ${sireCycle.sireCyclePeakDays} 天${cycleWeak ? '变弱' : '冲高'}` : '平滑起伏') : '无', note: `${sireCycleLine}${sireCycle.sireCyclePrompt && cycleActive ? `；${cycleWeak ? '低谷' : '高峰'}时：${sireCycle.sireCyclePrompt}` : ''}` },
      ],
    }],
  });
}


function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatIntegerDisplay(value, fallback = '未知') {
  const next = Number(value);
  if (!Number.isFinite(next)) return fallback;
  return String(Math.round(next));
}

function formatFixedDisplay(value, digits = 1, fallback = '未知') {
  const next = Number(value);
  if (!Number.isFinite(next)) return fallback;
  return next.toFixed(digits);
}

function getTrackCardIndexKey(kind) {
  return `${selectedTrackName || ''}:${kind || ''}`;
}

function getTrackCardIndex(kind, length) {
  const key = getTrackCardIndexKey(kind);
  const maxLength = Math.max(0, Number(length) || 0);
  if (maxLength <= 0) return 0;
  const raw = Number(selectedTrackCardIndexes[key]);
  if (!Number.isInteger(raw) || raw < 0) return 0;
  return Math.min(raw, maxLength - 1);
}

function setTrackCardIndex(kind, index, length) {
  const key = getTrackCardIndexKey(kind);
  const maxLength = Math.max(0, Number(length) || 0);
  if (maxLength <= 0) {
    delete selectedTrackCardIndexes[key];
    return 0;
  }
  const next = Math.max(0, Math.min(maxLength - 1, Number(index) || 0));
  selectedTrackCardIndexes[key] = next;
  return next;
}

function formatRaceLabel(race, derivedType) {
  const cleanRace = String(race || '').trim();
  const cleanDerived = String(derivedType || '').trim();
  if (cleanDerived && cleanRace) return `[${cleanDerived}]${cleanRace}`;
  return cleanRace || cleanDerived || '未设定';
}

function cloneJsonValue(value) {
  return typeof globalThis.structuredClone === 'function'
    ? globalThis.structuredClone(value)
    : JSON.parse(JSON.stringify(value));
}

function parseWorldbookExcludeNamesInput(value) {
  return Array.from(
    new Set(
      String(value || '')
        .split(/\r?\n+/)
        .map((item) => sanitizeWorldbookEntryDisplayName(item))
        .filter(Boolean),
    ),
  );
}

function collectWorldbookEntryNames(value) {
  const includeDisabled = Boolean(arguments[1]?.includeDisabled);
  if (!value || typeof value !== 'object') return [];

  let entryList = [];
  if (Array.isArray(value.entries)) {
    entryList = [...value.entries];
  } else if (value.entries && typeof value.entries === 'object') {
    entryList = Object.values(value.entries);
  } else if (Array.isArray(value)) {
    entryList = [...value];
  }

  // 依照 ST 的邏輯，優先使用 displayIndex，其次使用 order
  entryList.sort((a, b) => {
    if (!a || typeof a !== 'object') return 1;
    if (!b || typeof b !== 'object') return -1;
    const aOrder = typeof a.displayIndex === 'number' ? a.displayIndex : (typeof a.order === 'number' ? a.order : 0);
    const bOrder = typeof b.displayIndex === 'number' ? b.displayIndex : (typeof b.order === 'number' ? b.order : 0);
    return aOrder - bOrder;
  });

  const results = [];
  const seen = new Set();

  for (const entry of entryList) {
    if (!entry || typeof entry !== 'object') continue;
    if (!includeDisabled && (entry.enabled === false || entry.disable === true)) continue;

    // 匹配 filterTrackerWorldbookEntries 的擷取邏輯；skill 化 comment 只取清洗后的标题
    const name = getWorldbookEntryDisplayName(entry);
    if (name && !seen.has(name)) {
      seen.add(name);
      let mode = entry.activationMode || '';
      if (!mode) {
        if (entry.constant === true || entry.always === true) mode = 'always';
        else if (entry.selective === true || (Array.isArray(entry.key) && entry.key.length > 0) || (Array.isArray(entry.keys) && entry.keys.length > 0)) mode = 'keyword';
      }
      // skill 化条目标记，方便 UI 识别
      if (/ACU_SKILL_META/i.test(String(entry.comment || ''))) mode = mode ? `${mode} · skill` : 'skill';
      results.push({ name, mode });
    }
  }

  return results;
}

function getCharacterWorldbookCandidates(ctx) {
  const card = getResolvedCharacter(ctx)?.card || null;
  const baseCandidates = [
    { label: 'card.worldBook', value: card?.worldBook },
    { label: 'card.character_book', value: card?.character_book },
    { label: 'card.data.character_book', value: card?.data?.character_book },
    { label: 'bound world name', value: getCharacterWorldBookName(ctx) || null },
    { label: 'card.data.extensions.world', value: card?.data?.extensions?.world },
    { label: 'card.data.extensions.depth_prompt.worldInfo', value: card?.data?.extensions?.depth_prompt?.worldInfo },
  ];
  return baseCandidates.filter((candidate) => candidate.value !== undefined);
}

function summarizeValueShape(value) {
  if (value === null) return 'null';
  if (value === undefined) return 'undefined';
  if (Array.isArray(value)) return `array(${value.length})`;
  if (typeof value === 'string') return `string(${value.length})`;
  if (typeof value === 'object') return `object keys: ${Object.keys(value).join(', ') || '(none)'}`;
  return typeof value;
}

function safeJsonPreview(value, maxLength = 1200) {
  try {
    const text = JSON.stringify(value, null, 2);
    if (!text) return String(value);
    return text.length > maxLength ? `${text.slice(0, maxLength)}\n...<truncated>` : text;
  } catch {
    return String(value);
  }
}

async function getCurrentCharacterWorldbook(ctx) {
  const candidates = getCharacterWorldbookCandidates(ctx);
  for (const candidate of candidates) {
    if (!candidate.value) continue;
    if (candidate.label === 'bound world name') {
      if (canLoadHostWorldInfo(ctx)) {
        try {
          return await loadHostWorldInfo(ctx, String(candidate.value));
        } catch (error) {
          console.warn('[BS BioTracker] getCurrentCharacterWorldbook loadWorldInfo failed', error);
        }
      }
      continue;
    }
    if (collectWorldbookEntryNames(candidate.value, { includeDisabled: true }).length === 0) continue;
    return candidate.value;
  }
  const scriptWorldBookName = await getCharacterWorldBookNameViaSTscript();
  if (scriptWorldBookName && canLoadHostWorldInfo(ctx)) {
    try {
      return await loadHostWorldInfo(ctx, String(scriptWorldBookName));
    } catch (error) {
      console.warn('[BS BioTracker] getCurrentCharacterWorldbook STscript/loadWorldInfo failed', error);
    }
  }
  try {
    return await getHostWorldBook(getCharacterWorldBookName(ctx) || scriptWorldBookName || 'Current Chat', 'character');
  } catch (error) {
    console.warn('[BS BioTracker] inspectCurrentCharacterWorldbook fallback failed', error);
  }
  return null;
}

async function getGlobalWorldbookEntries(ctx) {
  const boundWorldBookName = String(getCharacterWorldBookName(ctx) || await getCharacterWorldBookNameViaSTscript() || '').trim();
  try {
    const bookNames = (await getActiveGlobalWorldBookNames()).filter((name) => name !== boundWorldBookName);
    const books = await Promise.all(bookNames.map(async (bookName) => {
      try {
        const worldBook = await loadGlobalWorldBook(ctx, bookName);
        return collectWorldbookEntryNames(worldBook, { includeDisabled: normalizeWorldbookMode(getSettings(ctx).trackerWorldbookMode) === 'allowlist_all' })
          .map((entry) => ({ ...entry, bookName, source: 'global' }));
      } catch (error) {
        console.warn(`[BS BioTracker] get global worldbook "${bookName}" failed`, error);
        return [];
      }
    }));
    return books.flat();
  } catch (error) {
    console.warn('[BS BioTracker] load active global worldbooks failed', error);
    return [];
  }
}

// 角色附加知识书条目（charLore.extraBooks），显示在角色分页
async function getAdditionalWorldbookEntries(ctx) {
  try {
    const mode = normalizeWorldbookMode(getSettings(ctx).trackerWorldbookMode);
    const books = await loadCharacterAdditionalWorldBooks(ctx);
    const entries = [];
    for (const book of books) {
      const bookName = String(book?.name || '').trim();
      const collected = collectWorldbookEntryNames(book, { includeDisabled: mode === 'allowlist_all' })
        .map((entry) => ({
          ...entry,
          bookName,
          source: 'additional',
          mode: entry.mode ? `${entry.mode} · 附加` : '附加',
        }));
      entries.push(...collected);
    }
    // 条目加载不到时至少把书名列出来，方便确认已识别到附加书
    if (entries.length === 0) {
      for (const name of await getCharacterAdditionalWorldBookNames(ctx)) {
        entries.push({ name: `(书) ${name}`, bookName: name, selectionName: `${name} :: (整本)`, source: 'additional', mode: '附加书' });
      }
    }
    return entries;
  } catch (error) {
    console.warn('[BS BioTracker] load additional worldbooks for filter UI failed', error);
    return [];
  }
}

async function inspectCurrentCharacterWorldbook(ctx) {
  const worldBook = await getCurrentCharacterWorldbook(ctx);
  const globalEntries = await getGlobalWorldbookEntries(ctx);
  const additionalEntries = await getAdditionalWorldbookEntries(ctx);
  const settings = getSettings(ctx);
  const mode = normalizeWorldbookMode(settings.trackerWorldbookMode);
  // 角色分页同时展示：主世界书 + 附加知识书
  const primaryEntries = collectWorldbookEntryNames(worldBook, { includeDisabled: mode === 'allowlist_all' })
    .map((entry) => ({ ...entry, source: 'primary' }));
  const foundEntries = [...primaryEntries, ...additionalEntries];
  const foundNames = foundEntries.map(e => e.name);
  const filterInputValue = document.getElementById('bs-bt-worldbook-filter-input')?.value;
  const trackedNames = filterInputValue === undefined
    ? getWorldbookFilterInputNames(ctx)
    : parseWorldbookExcludeNamesInput(filterInputValue);
  // 「书名 :: 条目名」写法也算命中
  const foundSet = new Set(foundNames);
  for (const entry of foundEntries) {
    const bookName = String(entry?.bookName || '').trim();
    if (bookName && entry?.name) foundSet.add(entry.selectionName || formatGlobalWorldbookSelectionName(bookName, entry.name));
  }
  const matched = trackedNames.filter((name) => foundSet.has(name));
  const missing = trackedNames.filter((name) => !foundSet.has(name));
  const resolvedCharacter = getResolvedCharacter(ctx);
  const characterName = String(resolvedCharacter?.card?.name || '').trim() || '当前角色';
  const characterId = ctx?.characterId;
  const resolvedCharacterId = resolvedCharacter?.id;
  const resolvedSource = resolvedCharacter?.source || 'none';
  const groupId = ctx?.groupId;
  const topLevelKeys = worldBook && typeof worldBook === 'object' && !Array.isArray(worldBook) ? Object.keys(worldBook) : [];
  const candidateLines = getCharacterWorldbookCandidates(ctx).map((candidate) => `${candidate.label}: ${summarizeValueShape(candidate.value)}`);
  const stscriptWorldBookName = await getCharacterWorldBookNameViaSTscript();
  const extraWorldBookNames = await getCharacterAdditionalWorldBookNames(ctx);
  let apiSourceSummary = '不可用';
  let apiSourcePreview = '无';
  try {
    const worldBook = await getHostWorldBook('Current Chat', 'character');
    apiSourceSummary = summarizeValueShape(worldBook);
    apiSourcePreview = safeJsonPreview(worldBook);
  } catch (error) {
    apiSourceSummary = `调用失败: ${String(error?.message || error)}`;
  }
  const lines = [
    `角色：${characterName}`,
    `characterId：${characterId === undefined ? 'undefined' : String(characterId)}`,
    `resolvedCharacterId：${resolvedCharacterId === null || resolvedCharacterId === undefined ? '无' : String(resolvedCharacterId)}`,
    `resolvedSource：${resolvedSource}`,
    `groupId：${groupId === undefined || groupId === null || groupId === '' ? '无' : String(groupId)}`,
    `loadWorldInfo：${canLoadHostWorldInfo(ctx) ? '可用' : '不可用'}`,
    `STscript(/getcharbook)：${stscriptWorldBookName || '无'}`,
    `附加知识书：${extraWorldBookNames.length > 0 ? extraWorldBookNames.join(', ') : '无'}`,
    `世界书来源：${worldBook ? '已取得' : '未取得'}`,
    `找到的条目名数量：${foundNames.length}`,
    `${mode === 'allowlist_all' ? '白名单数量' : '排除名单数量'}：${trackedNames.length}`,
    `世界书顶层键：${topLevelKeys.length > 0 ? topLevelKeys.join(', ') : '无'}`,
    '',
    '[候选路径概览]',
    candidateLines.length > 0 ? candidateLines.join('\n') : '无',
    '',
    '[ST_API.worldBook.get(character) 概览]',
    apiSourceSummary,
    '',
    mode === 'allowlist_all' ? '[白名单命中]' : '[排除名单命中]',
    matched.length > 0 ? matched.join('\n') : '无',
    '',
    mode === 'allowlist_all' ? '[白名单未命中]' : '[排除名单未命中]',
    missing.length > 0 ? missing.join('\n') : '无',
    '',
    '[世界书内抓到的全部条目名]',
    foundNames.length > 0 ? foundNames.join('\n') : '未从当前角色世界书中抓到可识别的 name/title/key 条目。',
    '',
    '[ST_API.worldBook.get(character) 预览]',
    apiSourcePreview,
  ];
  return {
    entryNames: foundNames,
    foundEntries,
    foundNames,
    matched,
    missing,
    globalEntries,
    additionalEntries,
    additionalBookNames: extraWorldBookNames,
  };
}

function buildRacePaletteDescriptor(state = racePaletteState) {
  return state.shareInvalid ? '' : buildRacePaletteValue(state);
}

function isRegisterRaceTarget(targetInputId = '') {
  return String(targetInputId || '') === 'bs-bt-register-race';
}

function isCalculatorRaceTarget(targetInputId = '') {
  return String(targetInputId || '').startsWith('bs-bt-calc-');
}

function renderRacePaletteSelect(selectId, currentValue, includeEmpty = false) {
  const options = [];
  if (includeEmpty) options.push('<option value="">不设</option>');
  for (const group of getRacePaletteGroups()) {
    const groupOptions = group.races.map((race) => `<option value="${escapeHtml(race)}"${race === currentValue ? ' selected' : ''}>${escapeHtml(race)}</option>`).join('');
    options.push(`<optgroup label="${escapeHtml(`${group.label} (${group.races.length})`)}">${groupOptions}</optgroup>`);
  }
  return `<select id="${selectId}">${options.join('')}</select>`;
}

function renderRacePaletteBody() {
  const isRegister = isRegisterRaceTarget(racePaletteState.targetInputId);
  const isCalculator = isCalculatorRaceTarget(racePaletteState.targetInputId);
  const paletteTitle = isRegister ? '角色种族调色盘' : isCalculator ? '计算种族调色盘' : '父源调色盘';
  const emptyHint = isRegister ? '尚未加入角色种族。' : isCalculator ? '尚未加入计算种族。' : '尚未加入这位父亲的种族。';
  const guide = isRegister
    ? '逐个加入角色种族并设置比例；确认后写入注册种族。'
    : isCalculator
      ? '逐个加入种族并设置比例；确认后写入当前计算栏位。'
      : '逐个加入父源种族并设置比例；确认后加入这位父亲的种族资料。';
  const derivedOptions = [`<option value="">不设</option>`, ...DERIVED_TYPE_RACES.map((value) => `<option value="${escapeHtml(value)}"${racePaletteState.selectedDerivedType === value ? ' selected' : ''}>${escapeHtml(value)}</option>`)];
  const raceTags = Array.isArray(racePaletteState.raceTags) && racePaletteState.raceTags.length > 0
    ? racePaletteState.raceTags.map((entry, index) => `
        <div class="bs-bt-race-share-row">
          <div class="bs-bt-race-share-head"><span>${escapeHtml(entry)}</span>
            <button type="button" class="bs-bt-race-close-button" data-race-remove-index="${index}" aria-label="移除${escapeHtml(entry)}" title="移除此项">×</button>
          </div>
          <div class="bs-bt-race-share-controls">
            <input type="range" min="0" max="100" step="0.1" data-race-share-index="${index}" value="${escapeHtml(palettePercentText(racePaletteState.bloodline[entry]))}" aria-label="${escapeHtml(entry)}血统百分比滑杆"${racePaletteState.raceTags.length === 1 ? ' disabled' : ''}>
            <label><input class="text_pole" type="number" min="0" max="100" step="any" data-race-share-index="${index}" value="${escapeHtml(palettePercentText(racePaletteState.bloodline[entry]))}" aria-label="${escapeHtml(entry)}血统百分比"${racePaletteState.raceTags.length === 1 ? ' disabled' : ''}> %</label>
          </div>
        </div>
      `).join('')
    : `<div class="bs-bt-race-preview-hint">${emptyHint}</div>`;
  return `
    <div class="bs-bt-race-palette">
      <div class="bs-bt-race-palette-head">
        <div class="bs-bt-race-palette-title">${paletteTitle}</div>
        <button type="button" class="bs-bt-race-close-button" data-race-action="cancel" aria-label="关闭调色盘" title="关闭调色盘">×</button>
      </div>
      <div class="bs-bt-race-preview-hint">${guide}</div>
      <label class="bs-bt-track-debug-field">
        <span class="bs-bt-track-debug-label">衍生型</span>
        <select id="bs-bt-race-derived">${derivedOptions.join('')}</select>
      </label>
      <label class="bs-bt-track-debug-field">
        <span class="bs-bt-track-debug-label">衍生子项(自定义)</span>
        <input id="bs-bt-race-derived-subtype" class="text_pole" type="text" value="${escapeHtml(racePaletteState.derivedSubtype || '')}" placeholder="例如：魔女、僵尸" />
      </label>
      <label class="bs-bt-track-debug-field">
        <span class="bs-bt-track-debug-label">种族</span>
        ${renderRacePaletteSelect('bs-bt-race-primary', racePaletteState.selectedRace || '人类')}
      </label>
      <label class="bs-bt-track-debug-field">
        <span class="bs-bt-track-debug-label">子项(自定义)</span>
        <input id="bs-bt-race-subtype" class="text_pole" type="text" value="${escapeHtml(racePaletteState.subtype || '')}" placeholder="例如：鼠族、炎裔" />
      </label>
      <button type="button" class="menu_button" data-race-action="append">加入种族</button>
      <div class="bs-bt-race-palette-title">已选种族与血统比例</div>
      <div class="bs-bt-race-share-list">${raceTags}</div>
      <div class="bs-bt-race-share-footer">
        <span data-race-share-status role="status">${racePaletteState.raceTags.length ? '合计 100%' : '加入种族后可调整血统比例'}</span>
        <button type="button" class="menu_button" data-race-action="equalize"${racePaletteState.raceTags.length < 2 ? ' disabled' : ''}>平均分配</button>
      </div>
      <div class="bs-bt-race-preview-hint">调整一项，其他项按原比例补足至 100%；衍生型不占份额。</div>
      <button type="button" class="menu_button" data-race-action="confirm">确认</button>
    </div>
  `;
}

function isPregnantStage(stage) {
  return ['已着床', ...PREGNANCY_STAGES, '产兆前驱', ...LABOR_STAGES].includes(String(stage || ''));
}

// 与 tools.js 共用同一套上限：孕月让它们涨上去，子宫乏力再让它们往回缩
function withStage(profile, stage) {
  return { ...(profile || {}), base: { ...(profile?.base || {}), stage } };
}

function getLibidoCap(stage, profile = null) {
  return getProfileLibidoCap(withStage(profile, stage));
}

function getUterinePressureCap(stage, profile = null) {
  return getProfileUterinePressureCap(withStage(profile, stage));
}

function getMetabolismLevel(value, cap = 150) {
  const next = Number(value) || 0;
  const scale = Math.max(1, Number(cap) || 150) / 150;
  if (next >= 125 * scale) return '爆';
  if (next >= 100 * scale) return '满';
  if (next >= 75 * scale) return '高';
  if (next >= 50 * scale) return '中';
  if (next >= 25 * scale) return '低';
  return '无';
}

function getDerivedFluxSummary(value, cap = 150) {
  const next = Number(value) || 0;
  const abs = Math.abs(next);
  const scale = Math.max(1, Number(cap) || 150) / 150;
  const polarity = next >= 0 ? '正极' : '负极';
  let stage = '平衡';
  let description = '需求接近平衡，暂时没有明显偏向。';

  if (abs >= 125 * scale) {
    stage = `${polarity}爆发`;
    description = `需求已严重偏向${polarity}，应尽快解放，否则容易压过理智与自控。`;
  } else if (abs >= 100 * scale) {
    stage = `${polarity}饱和`;
    description = `需求已高度集中于${polarity}，再继续累积就会逼近失衡边缘。`;
  } else if (abs >= 75 * scale) {
    stage = `${polarity}高涨`;
    description = `需求明显偏向${polarity}，已进入需要认真处理的危险区。`;
  } else if (abs >= 50 * scale) {
    stage = `${polarity}活跃`;
    description = `需求正稳定向${polarity}偏移，已经能感受到持续牵引。`;
  } else if (abs >= 25 * scale) {
    stage = `${polarity}浮动`;
    description = `需求轻度偏向${polarity}，目前仍属于可控范围。`;
  }

  return `${stage} (${Math.round(next)})：${description}`;
}

const METABOLISM_NEED_LABELS = Object.freeze({
  excretion: '泄意',
  hunger: '食意',
  sleep: '困意',
  milk: '乳意',
  odor: '臭意',
  companionship: '伴意',
  flux: '极需',
});

const DEBUG_BLOCKAGE_LABELS = Object.freeze({
  urine: '尿意',
  stool: '便意',
  food: '饿意',
  thirst: '渴意',
  excretion: '泄意',
  hunger: '食意',
  sleep: '困意',
  milk: '乳意',
  odor: '臭意',
  companionship: '伴意',
  fluxPositive: '极需正极',
  fluxNegative: '极需负极',
});

const DEBUG_BOON_LABELS = Object.freeze({
  sleep: '精力旺盛（困意慢积）',
  odor: '孕期体香（臭意慢积）',
  companionship: '胎伴（伴意慢积）',
  flux: '极性安定（极性慢积）',
  milk: '乳房舒缓（乳意慢积）',
  pain: '耐痛（胎动、假宫缩）',
});

const DEBUG_BLOCKAGE_DEFAULT_SEVERITY = Object.freeze({
  urine: 0.70,
  stool: 0.70,
  food: 0.55,
  thirst: 0.55,
  excretion: 0.70,
  hunger: 0.55,
  sleep: 0.55,
  milk: 0.55,
  odor: 0.45,
  companionship: 0.55,
  fluxPositive: 0.65,
  fluxNegative: 0.65,
});

function clampUiNumber(value, min, max, fallback = 0) {
  const next = Number(value);
  if (!Number.isFinite(next)) return fallback;
  return Math.max(min, Math.min(max, next));
}

/** 泄意、食意底下的两池（1.5.4）：症状落在其中一池也算这一格 */
const NEED_POOL_KEYS = Object.freeze({ excretion: ['urine', 'stool'], hunger: ['food', 'thirst'] });
const NEED_POOL_LABELS = Object.freeze({ urine: '尿意', stool: '便意', food: '饿意', thirst: '渴意' });
const NEED_LEAD_LABELS = Object.freeze({ urine: '尿意', stool: '便意', food: '饿意', thirst: '渴意' });
const symptomHits = (symptomKey, key) => symptomKey === key || (NEED_POOL_KEYS[key] || []).includes(symptomKey);

function normalizeMetabolismNeed(key, metabolism = {}, blockage = null, acceleration = null, boons = null) {
  const pools = NEED_POOL_KEYS[key];
  // 1.7.6 起每一项的容量都是 150
  const cap = 150;
  const value = key === 'flux'
    ? clampUiNumber(metabolism[key], -cap, cap, 0)
    : clampUiNumber(metabolism[key], 0, cap, 0);
  const blockageKey = String(blockage?.key || '');
  const accelerationKey = String(acceleration?.key || '');
  const blocked = key === 'flux'
    ? (value > 0 && blockageKey === 'fluxPositive') || (value < 0 && blockageKey === 'fluxNegative')
    : symptomHits(blockageKey, key);
  const accelerated = key === 'flux'
    ? (value > 0 && accelerationKey === 'fluxPositive') || (value < 0 && accelerationKey === 'fluxNegative')
    : symptomHits(accelerationKey, key);
  const lead = pools ? String(metabolism[`${key}Lead`] || '') : '';
  return {
    key,
    // 泄意、食意：有明显主导时标出是哪一池（尿意／便意、饿意／渴意）；滑鼠停着看两池
    label: pools && NEED_LEAD_LABELS[lead] ? NEED_LEAD_LABELS[lead] : (METABOLISM_NEED_LABELS[key] || key),
    ...(pools ? { poolText: pools.map((pool) => `${NEED_POOL_LABELS[pool]} ${Math.round(Number(metabolism[pool]) || 0)}`).join(' · ') } : {}),
    value,
    cap,
    level: key === 'flux' ? getDerivedFluxSummary(value, cap) : getMetabolismLevel(value, cap),
    blocked,
    blockageSeverity: blocked ? clampUiNumber(blockage?.severity, 0, 1, 0) : 0,
    accelerated,
    accelerationSeverity: accelerated ? clampUiNumber(acceleration?.severity, 0, 1, 0) : 0,
    slowed: boons?.need?.key === key,
  };
}

function getMetabolismSummary(metabolism = {}, immune = {}, derivedType = null, blockage = null, acceleration = null, boons = null) {
  if (immune?.metabolism) return '代谢免疫';
  if (derivedType) {
    const exemptions = new Set(getDerivedTypeMetabolismExemptions(derivedType));
    const visible = (key) => (exemptions.has(key) ? null : normalizeMetabolismNeed(key, metabolism, blockage, acceleration, boons));
    return {
      flux: normalizeMetabolismNeed('flux', metabolism, blockage, acceleration, boons),
      hunger: visible('hunger'),
      sleep: visible('sleep'),
      excretion: visible('excretion'),
      milk: visible('milk'),
      odor: visible('odor'),
      companionship: visible('companionship'),
      derived: true,
    };
  }
  return {
    hunger: normalizeMetabolismNeed('hunger', metabolism, blockage, acceleration, boons),
    sleep: normalizeMetabolismNeed('sleep', metabolism, blockage, acceleration, boons),
    excretion: normalizeMetabolismNeed('excretion', metabolism, blockage, acceleration, boons),
    milk: normalizeMetabolismNeed('milk', metabolism, blockage, acceleration, boons),
    odor: normalizeMetabolismNeed('odor', metabolism, blockage, acceleration, boons),
    companionship: normalizeMetabolismNeed('companionship', metabolism, blockage, acceleration, boons),
  };
}

const METABOLISM_DISPLAY_ORDER = Object.freeze(['excretion', 'hunger', 'sleep', 'milk', 'odor', 'companionship']);

function getMetabolismNeedItems(summary) {
  if (!summary || typeof summary !== 'object') return [];
  const items = summary.derived ? [summary.flux] : [];
  for (const key of METABOLISM_DISPLAY_ORDER) {
    if (summary[key]) items.push(summary[key]);
  }
  return items.filter(Boolean);
}

function renderMetabolismNeedIcon(item) {
  const key = String(item?.key || '');
  const value = Number(item?.value) || 0;
  // 「满」的门槛照容量比例算
  const cap = Number(item?.cap) > 0 ? Number(item.cap) : 150;
  const full = (100 * cap) / 150;
  const fillValue = key === 'flux' ? Math.abs(value) : value;
  const fill = key === 'flux'
    ? Math.max(0, Math.min(100, (fillValue / cap) * 100))
    : Math.max(0, Math.min(100, (fillValue / full) * 100));
  const overfill = key === 'flux'
    ? 0
    : Math.max(0, Math.min(100, ((fillValue - full) / Math.max(1, cap - full)) * 100));
  const tone = key === 'flux'
    ? value > 0 ? 'positive' : value < 0 ? 'negative' : 'neutral'
    : value >= full ? 'high' : 'normal';
  const title = `${item.label}: ${item.level}${key === 'flux' ? '' : ` (${Math.round(value)})`}${item.poolText ? `（${item.poolText}）` : ''}${item.blocked ? `；阻塞 ${Math.round((item.blockageSeverity || 0) * 100)}%` : ''}${item.accelerated ? `；快积 ${Math.round((item.accelerationSeverity || 0) * 100)}%` : ''}${item.slowed ? '；慢积 ×0.7' : ''}`;
  const displayValue = key === 'flux'
    ? (value > 0 ? '正极' : value < 0 ? '负极' : '平衡')
    : String(Math.round(value));
  return `
    <div class="bs-bt-need-tile bs-bt-need-tile--${escapeHtml(key)} bs-bt-need-tile--${tone}" aria-label="${escapeHtml(title)}">
      <span class="bs-bt-need-icon-wrap" style="--bs-bt-need-fill: ${fill.toFixed(1)}%; --bs-bt-need-overfill: ${overfill.toFixed(1)}%;">
        <span class="bs-bt-need-icon bs-bt-need-icon--${escapeHtml(key)} bs-bt-need-icon-base" aria-hidden="true"></span>
        <span class="bs-bt-need-icon-fill" aria-hidden="true">
          <span class="bs-bt-need-icon bs-bt-need-icon--${escapeHtml(key)}"></span>
        </span>
        ${key === 'flux' ? '' : `<span class="bs-bt-need-icon-overfill" aria-hidden="true">
          <span class="bs-bt-need-icon bs-bt-need-icon--${escapeHtml(key)}"></span>
        </span>`}
      </span>
      <span class="bs-bt-need-label">${escapeHtml(item.label)}</span>
      <span class="bs-bt-need-value">${escapeHtml(displayValue)}</span>
    </div>
  `;
}

// ---- 忍着（1.6.2 叙事导演）：追踪页手动标记，与剧情标记写同一个栏位 ----
const HOLDING_NEED_LABELS = Object.freeze({
  urine: '尿意', stool: '便意', food: '饿意', thirst: '渴意', sleep: '困意', milk: '乳意', odor: '臭意', companionship: '伴意', flux: '极性',
});

function buildHoldingView(profile) {
  const holding = profile?.metabolism?.holding && typeof profile.metabolism.holding === 'object' ? profile.metabolism.holding : {};
  const derived = Boolean(String(profile?.base?.derivedType || '').trim());
  const needs = HOLDABLE_NEEDS.filter((key) => key !== 'flux' || derived).map((key) => ({
    key,
    label: HOLDING_NEED_LABELS[key],
    held: isNeedHeld(profile, key),
    reason: String(holding[key]?.reason || ''),
  }));
  const reason = needs.find((need) => need.held && need.reason)?.reason || '';
  return { needs, reason, selfCare: SELF_CARE_LEVELS[getSelfCareLevel(profile)].label };
}

function renderHoldingControl(name, view) {
  if (!view) return '';
  const held = view.needs.filter((need) => need.held);
  const summary = held.length ? `忍着：${held.map((need) => need.label).join('、')}${view.reason ? `（${escapeHtml(view.reason)}）` : ''}` : '没有忍着的需求';
  return `
    <div class="bs-bt-track-section bs-bt-holding" style="margin-top: 10px;" data-holding-for="${escapeHtml(name)}">
      <div class="bs-bt-track-section-title">忍着</div>
      <div class="bs-bt-track-debug-hint">${summary} · 自理：${escapeHtml(view.selfCare)}。平常由追踪模型照剧情标（找不到厕所、被命令不准去、考试中想睡……）；这里是模型漏判时手动补。勾选的需求不在镜头外处理，照常累积、撑到极限会自己发生；剧情里处理了那一项会自动放开。自理档位在 JSON 的 base.selfCareLevel 改。</div>
      <div class="bs-bt-holding-needs">${view.needs.map((need) => `<label><input type="checkbox" data-holding-need="${need.key}"${need.held ? ' checked' : ''} />${need.label}</label>`).join('')}</div>
      <div class="bs-bt-holding-row">
        <input type="text" class="text_pole" data-holding-reason maxlength="60" placeholder="原因（例如：被命令不准去）" value="${escapeHtml(view.reason)}" />
        <button type="button" class="menu_button" data-holding-apply>套用</button>
      </div>
    </div>`;
}

/** 调试页的「契合度」（1.6.2）：手动把某个对象的身体熟悉度设到某一级（往下调也行），之后照常衰减、累积 */
function renderIntimacySeedControl(name, partners = []) {
  const options = (Array.isArray(partners) ? partners : []).map((item) => `<option value="${escapeHtml(item.name)}">${escapeHtml(item.name)}（${escapeHtml(item.label)}）</option>`).join('');
  return `
    <div class="bs-bt-track-section bs-bt-holding" style="margin-top: 10px;" data-intimacy-seed-for="${escapeHtml(name)}">
      <div class="bs-bt-track-section-title">契合度</div>
      <div class="bs-bt-track-debug-hint">身体对某个对象有多熟。注册时照角色卡判断（多年夫妻给默契……），之后靠剧情里的交合累积、照半衰期淡掉；这里手动设定，往下调也行。对象不必已建档。</div>
      <div class="bs-bt-holding-row">
        <input type="text" class="text_pole" data-intimacy-partner list="bs-bt-intimacy-partners-${escapeHtml(name)}" maxlength="60" placeholder="对象名字" />
        <datalist id="bs-bt-intimacy-partners-${escapeHtml(name)}">${options}</datalist>
        <select class="text_pole" data-intimacy-level>${Object.keys(INTIMACY_SEED_FITS).map((level) => `<option value="${level}">${level}</option>`).join('')}</select>
        <button type="button" class="menu_button" data-intimacy-apply>设定</button>
      </div>
    </div>`;
}

function applyIntimacySeedFromPanel(ctx, root) {
  const name = String(root?.dataset?.intimacySeedFor || '');
  const partner = String(root.querySelector('[data-intimacy-partner]')?.value || '').trim();
  const level = String(root.querySelector('[data-intimacy-level]')?.value || '');
  if (!partner) {
    globalThis.toastr?.warning?.('[BS BioTracker] 请填对象名字');
    return;
  }
  const settings = getSettings(ctx);
  const chatState = getChatState(ctx, settings);
  const profile = chatState.characters?.[name]?.profile;
  if (!profile) return;
  seedIntimacy(profile, partner, level, { minutesPassed: Number(chatState.minutesPassed) || 0, reproductiveSettings: chatState.reproductiveSettings, force: true });
  recordChatStateSnapshot(ctx, chatState, { reason: 'manual_intimacy' });
  saveSettings(ctx);
  renderStatusPanel(ctx);
  renderFullStatePage(ctx);
  updateMainFlowPrompt(ctx);
  globalThis.toastr?.success?.(`[BS BioTracker] ${name} 对 ${partner} 的契合度设为${level}`);
}

/** 调试页的「忍着」（卵方、双身份、纯精方共用）：勾了没忍的开始忍、没勾但正在忍的放开（来源记为玩家手动） */
function applyHoldingFromPanel(ctx, root) {
  const name = String(root?.dataset?.holdingFor || '');
  const settings = getSettings(ctx);
  const chatState = getChatState(ctx, settings);
  const identity = resolvePersonIdentity(chatState, name);
  const profile = identity.hasEgg
    ? identity.character?.profile
    : (identity.isPureSire ? (chatState.sires[name].profile ||= {}) : null);
  if (!profile) return;
  const reason = String(root.querySelector('[data-holding-reason]')?.value || '').trim();
  const checked = new Set([...root.querySelectorAll('[data-holding-need]')].filter((input) => input.checked).map((input) => input.dataset.holdingNeed));
  const now = Math.max(0, Number(chatState.minutesPassed) || 0);
  const start = [...checked];
  const stop = HOLDABLE_NEEDS.filter((key) => !checked.has(key) && isNeedHeld(profile, key));
  if (start.length) setNeedHolding(profile, { needs: start, reason, source: 'user', now });
  if (stop.length) setNeedHolding(profile, { needs: stop, release: true, source: 'user', now });
  recordChatStateSnapshot(ctx, chatState, { reason: 'manual_holding' });
  saveSettings(ctx);
  renderStatusPanel(ctx);
  renderFullStatePage(ctx);
  updateMainFlowPrompt(ctx);
  globalThis.toastr?.success?.(start.length ? `[BS BioTracker] ${name} 忍着：${start.map((key) => HOLDING_NEED_LABELS[key]).join('、')}` : `[BS BioTracker] ${name} 不再忍着`);
}

/** 展开着「推进倍率与状态」的角色（旧路径相容） */
const openPacePanels = new Set();

/** 调试页的「推进倍率与状态」（卵方三轴、纯精方需求单轴）：经核心 applyPersonPace 套用并存档 */
function applyPaceFromPanel(ctx, name, action, fields) {
  const settings = getSettings(ctx);
  const chatState = getChatState(ctx, settings);
  const result = applyPersonPaceShared(chatState, name, action, fields);
  if (!result?.ok) {
    globalThis.toastr?.warning?.(`[BS BioTracker] ${result?.message || '推进倍率设定失败'}`);
    return;
  }
  recordChatStateSnapshot(ctx, chatState, { reason: 'manual_pace' });
  saveSettings(ctx);
  renderStatusPanel(ctx);
  renderFullStatePage(ctx);
  updateMainFlowPrompt(ctx);
  globalThis.toastr?.success?.(`[BS BioTracker] ${name}：${result.message}`);
}

function renderMetabolismSummary(summary) {
  if (typeof summary === 'string') return `<div>${escapeHtml(summary)}</div>`;
  const items = getMetabolismNeedItems(summary);
  return `<div class="bs-bt-track-metabolism-grid${summary?.derived ? ' is-derived' : ''}">${items.map(renderMetabolismNeedIcon).join('')}</div>`;
}

// 存档是 [{ name, value, updatedAt }]；旧字串与物件也接受，切不出字段名的段落归到「未分类」
function parseDescriptionBlocks(source, minutesPassed = null) {
  return normalizeDescriptionList(source)
    .filter((entry) => entry.value)
    .map((entry) => ({
      title: entry.name,
      content: entry.value,
      updatedLabel: minutesPassed === null ? '' : formatDescriptionAge(minutesPassed - entry.updatedAt),
    }));
}

/** 滑鼠停在描述字段上看到的「多久前更新」，以游戏时间计 */
function formatDescriptionAge(minutes) {
  const value = Math.max(0, Math.floor(Number(minutes) || 0));
  if (value < 1) return '游戏时间刚刚更新';
  const days = Math.floor(value / 1440);
  const hours = Math.floor((value % 1440) / 60);
  const parts = days > 0
    ? [`${days} 天`, ...(hours > 0 ? [`${hours} 小时`] : [])]
    : hours > 0 ? [`${hours} 小时`] : [`${value % 60} 分钟`];
  return `游戏时间 ${parts.join(' ')}前更新${days > 0 ? '（已超过一天，追踪会点名确认）' : ''}`;
}

function getWardrobeItems(profile = {}) {
  return Array.isArray(profile?.wardrobe?.items) ? profile.wardrobe.items : [];
}

function getTransientOutfitItems(profile = {}) {
  return Array.isArray(profile?.outfit?.transientItems) ? profile.outfit.transientItems : [];
}

function getOutfitViewItems(profile = {}) {
  return [...getWardrobeItems(profile), ...getTransientOutfitItems(profile).map((item) => ({ ...item, source: 'transient' }))];
}

function findWardrobeViewItem(profile = {}, itemId = '', slot = '') {
  const id = Number(itemId);
  if (!Number.isInteger(id) || id < 0) return null;
  return getWardrobeItems(profile).find((item) => Number(item?.id) === id && (!slot || item?.slot === slot)) || null;
}

function findOutfitViewItem(profile = {}, itemId = '', slot = '') {
  const id = Number(itemId);
  if (!Number.isInteger(id) || id < 0) return null;
  return getOutfitViewItems(profile).find((item) => Number(item?.id) === id && (!slot || item?.slot === slot)) || null;
}

function formatWardrobeMetricValue(value, signed = false) {
  const number = Number.isFinite(Number(value)) ? Number(value) : 0;
  const text = formatIntegerDisplay(number);
  return signed && number > 0 ? '+' + text : text;
}

function renderWardrobeMetricMap(values = {}, labels = WARDROBE_DIMENSION_LABELS, options = {}) {
  return '<div class="bs-bt-wardrobe-metrics">' + Object.entries(labels).map(([key, label]) => {
    const value = Number.isFinite(Number(values?.[key])) ? Number(values[key]) : 0;
    return '<div class="bs-bt-wardrobe-metric"><span>' + escapeHtml(label) + '</span><strong>' + escapeHtml(formatWardrobeMetricValue(value, options.signed)) + '</strong></div>';
  }).join('') + '</div>';
}

function renderWardrobeItemRow(item = {}, options = {}) {
  return `
    <div class="bs-bt-wardrobe-row-wrap">
      <button class="bs-bt-wardrobe-row${options.current ? ' is-current' : ''}" type="button" data-wardrobe-item-id="${escapeHtml(item.id)}">
        <span class="bs-bt-wardrobe-row-main">
          <span class="bs-bt-wardrobe-row-title">${escapeHtml(item.name || item.id || '未命名')}${item.maternity ? '<span class="bs-bt-wardrobe-maternity-tag" title="特制孕妇用品：穿着时藏肚与容身上限放宽到 15（保暖与掀解上限仍为 4）">特制</span>' : ''}</span>
          ${item.note ? `<span class="bs-bt-wardrobe-row-note">${escapeHtml(item.note)}</span>` : ''}
        </span>
      </button>
      <button class="bs-bt-wardrobe-row-edit" type="button" data-wardrobe-item-edit="${escapeHtml(item.id)}" aria-label="编辑衣物 ${escapeHtml(item.name || item.id || '未命名')}" title="编辑衣物">✎</button>
      <button class="bs-bt-wardrobe-row-delete" type="button" data-wardrobe-item-delete="${escapeHtml(item.id)}" aria-label="删除衣物 ${escapeHtml(item.name || item.id || '未命名')}" title="删除衣物">×</button>
    </div>
  `;
}

function buildOutfitView(profile = {}, chatState = null, characterName = '') {
  const climate = getOutfitClimateView(chatState, characterName, profile);
  if (profile?.wardrobe?.enabled !== true) return { enabled: false, main: null, accessories: [], wearState: '', pregFit: null, climate };
  const outfit = profile?.outfit && typeof profile.outfit === 'object' ? profile.outfit : {};
  const main = outfit.mainItemId === null || outfit.mainItemId === undefined
    ? null
    : findOutfitViewItem(profile, outfit.mainItemId, 'main');
  const accessories = Array.isArray(outfit.accessoryItemIds)
    ? outfit.accessoryItemIds.map((id) => findOutfitViewItem(profile, id, 'accessory')).filter(Boolean)
    : [];
  return { enabled: true, main, accessories, wearState: String(outfit.wearState || '整齐'), pregFit: outfit.pregFit || null, climate };
}

function getOutfitSummary(outfit = {}) {
  if (!outfit.enabled) return '衣着未记录';
  const stateSuffix = outfit.wearState && outfit.wearState !== '整齐' ? `（${outfit.wearState}）` : '';
  const names = [outfit.main ? (outfit.main.name || '未命名') + stateSuffix : '衣着未记录', ...(outfit.accessories || []).map((item) => item.name || item.id)].filter(Boolean);
  return names.length > 0 ? names.join(' + ') : '无';
}

function renderWardrobeDescriptionSection(viewModel = {}) {
  const outfitView = viewModel.outfit || {};
  const climateHtml = renderOutfitClimateCapsules(outfitView.climate, viewModel.overview?.nowMinutes);
  if (!outfitView.enabled || !extensionSystems.wardrobe) {
    if (!climateHtml) return '';
    return '<div class="bs-bt-track-section bs-bt-track-section--wardrobe-description"><div class="bs-bt-track-section-title">衣着与体感环境</div>' + climateHtml + '</div>';
  }
  const accessories = Array.isArray(outfitView.accessories) ? outfitView.accessories : [];
  const innerNames = accessories.filter((item) => normalizeWardrobeCategoryKey(item?.category) === 'underwear').map((item) => item.name || item.id);
  const outerNames = accessories.filter((item) => normalizeWardrobeCategoryKey(item?.category) !== 'underwear').map((item) => item.name || item.id);
  const rows = [
    '<div class="bs-bt-track-meta-row"><span class="bs-bt-track-meta-label">主衣装</span><span class="bs-bt-track-meta-value">' + escapeHtml(outfitView.main?.name || '衣着未记录') + '</span></div>',
    '<div class="bs-bt-track-meta-row"><span class="bs-bt-track-meta-label">状态</span><span class="bs-bt-track-meta-value">' + escapeHtml(outfitView.wearState || '整齐') + '</span></div>',
    '<div class="bs-bt-track-meta-row"><span class="bs-bt-track-meta-label">配件</span><span class="bs-bt-track-meta-value">' + (outerNames.length > 0 ? escapeHtml(outerNames.join('、')) : '无') + '</span></div>',
    ...(innerNames.length > 0
      ? ['<div class="bs-bt-track-meta-row"><span class="bs-bt-track-meta-label">贴身</span><span class="bs-bt-track-meta-value">' + escapeHtml(innerNames.join('、')) + '</span></div>']
      : []),
  ];
  // 有孕肚时附上藏肚、合身两条量表；保暖与掀解两枚状态胶囊非孕也显示
  const fitGauge = renderPregFitGauge(outfitView.pregFit, viewModel.overview?.bellySize);
  return '<div class="bs-bt-track-section bs-bt-track-section--wardrobe-description"><div class="bs-bt-track-section-title">衣着</div><div class="bs-bt-track-meta">' + rows.join('') + '</div>' + fitGauge + climateHtml + '</div>';
}

function renderWardrobeCharacterList(characters = []) {
  return characters.map((character) => {
    const profile = character?.profile || {};
    const outfit = buildOutfitView(profile);
    const items = getWardrobeItems(profile).filter((item) => Number(item?.id) !== 0);
    const mainCount = items.filter((item) => item.slot !== 'accessory').length;
    const accessoryCount = items.filter((item) => item.slot === 'accessory').length;
    return `
      <button class="bs-bt-wardrobe-character-card" type="button" data-wardrobe-character="${escapeHtml(character?.name || '')}">
        <span class="bs-bt-wardrobe-character-head">
          <strong>${escapeHtml(character?.name || '未命名')}</strong>
        </span>
        <span class="bs-bt-wardrobe-summary"><b>当前</b>${escapeHtml(getOutfitSummary(outfit))}</span>
        <span class="bs-bt-wardrobe-summary"><b>衣柜</b>${escapeHtml(`${mainCount} 主件 / ${accessoryCount} 配件`)}</span>
      </button>
    `;
  }).join('');
}

const PREGFIT_DIM_LABELS = Object.freeze({ masking: '藏肚', capacity: '合身' });

/**
 * 衣服合身度（1.8.2）：孕肚量表只留藏肚（masking）与合身（capacity）两条；
 * 保暖与掀解改在下方以两枚状态胶囊呈现。
 */
function renderPregFitGauge(pregFit, bellySize) {
  const belly = Number(bellySize);
  if (!pregFit || !Number.isFinite(belly) || belly <= 0) return '';
  const cap = Number(pregFit.cap) === 15 ? 15 : 10;
  const pct = (value) => Math.max(0, Math.min(100, (value / cap) * 100));
  const burst = belly > cap;
  const gap = pregFit?.gap || {};
  const totals = pregFit?.totals || null;
  const dims = Object.keys(PREGFIT_DIM_LABELS).map((key) => {
    const rawGap = Number(gap[key]);
    const safeGap = Number.isFinite(rawGap) ? rawGap : 0;
    const total = Math.max(0, Math.min(cap, totals && Number.isFinite(Number(totals[key])) ? Number(totals[key]) : safeGap + belly));
    const load = Math.max(0, total - safeGap);
    const totalPct = pct(total);
    const loadPct = pct(load);
    const short = safeGap < 0;
    return `<div class="bs-bt-pregfit__dim${short ? ' is-short' : ''}">
      <div class="bs-bt-pregfit__dim-head">
        <span class="bs-bt-pregfit__dim-label">${escapeHtml(PREGFIT_DIM_LABELS[key])}</span>
        <span class="bs-bt-pregfit__dim-value">${safeGap > 0 ? '+' : ''}${escapeHtml(formatFixedDisplay(safeGap, 1))}</span>
      </div>
      <div class="bs-bt-pregfit__track">
        <div class="bs-bt-pregfit__fill" style="width:${totalPct}%"></div>
        ${short ? `<div class="bs-bt-pregfit__deficit" style="left:${totalPct}%;width:${Math.max(0, loadPct - totalPct)}%"></div>` : ''}
        <div class="bs-bt-pregfit__tick${load > cap ? ' is-burst' : ''}" style="left:${loadPct}%"></div>
      </div>
    </div>`;
  }).join('');
  return `
    <div class="bs-bt-pregfit${burst ? ' is-burst' : ''}">
      <div class="bs-bt-pregfit__head">
        <span class="bs-bt-pregfit__label">藏肚与合身${cap === 15 ? '·特制品' : ''}${burst ? '<span class="bs-bt-pregfit__burst">爆表</span>' : ''}</span>
        <span class="bs-bt-pregfit__value">孕肚 ${escapeHtml(formatFixedDisplay(belly, 1))}<span class="bs-bt-pregfit__scale">/${cap}</span></span>
      </div>
      <div class="bs-bt-pregfit__dims">${dims}</div>
      <div class="bs-bt-pregfit__legend">${burst ? `孕肚超过 ${cap}：这套衣服怎么叠都包不住` : '竖线是该维度要撑住的量，条子未及即为压不住'}</div>
    </div>
  `;
}

/**
 * 衣着客观状态胶囊（1.8.2）：保暖与环境 + 掀解状态，非孕时也显示。
 * 只展示客观来源、有效保暖、漏风、孕腹产热与掀解难易，不替模型下主观冷热结论。
 */
function renderOutfitClimateCapsules(climate, nowMinutes = 0) {
  if (!climate || typeof climate !== 'object') return '';
  const thermal = climate.thermal && typeof climate.thermal === 'object' ? climate.thermal : {};
  const access = climate.access && typeof climate.access === 'object' ? climate.access : {};
  const heatKey = String(thermal.heat || climate.envInfo?.heat || 'mild');
  const sourceKey = String(thermal.source || climate.envInfo?.source || 'default');
  const heatText = ENV_HEAT_LABELS[heatKey] || '适中';
  const sourceText = ENV_HEAT_SOURCE_LABELS[sourceKey] || '默认';
  const untilText = sourceKey === 'override' ? formatEnvHeatUntil(thermal.untilMinute ?? climate.envInfo?.untilMinute, nowMinutes) : '';

  const thermalKnown = thermal.known === true;
  const effWarmth = Number(thermal.effectiveWarmth);
  const clothWarmth = Number(thermal.clothWarmth);
  const draftPenalty = Number(thermal.draftPenalty);
  const bellyHeat = Number(thermal.bellyHeat);

  const thermalMain = thermalKnown && Number.isFinite(effWarmth)
    ? `有效保暖 ${formatFixedDisplay(effWarmth, 1)} / 4`
    : thermal.pendingCore ? '已着装（待核心结算）' : '衣着未知';
  const thermalChips = [
    `<span class="bs-bt-climate-chip">环境 ${escapeHtml(heatText)}·${escapeHtml(sourceText)}</span>`,
    ...(thermalKnown && Number.isFinite(clothWarmth) && Number.isFinite(draftPenalty) && draftPenalty > 0
      ? [`<span class="bs-bt-climate-chip${thermal.drafty ? ' is-alert' : ''}">${thermal.drafty ? '漏风' : '微漏'} -${escapeHtml(formatFixedDisplay(draftPenalty, 1))}（原 ${escapeHtml(formatFixedDisplay(clothWarmth, 1))}）</span>`]
      : []),
    ...(Number.isFinite(bellyHeat) && bellyHeat > 0
      ? [`<span class="bs-bt-climate-chip${thermal.highBellyHeat ? ' is-alert' : ''}">孕腹产热 +${escapeHtml(formatFixedDisplay(bellyHeat, 2))}${thermal.highBellyHeat ? '·偏高' : ''}</span>`]
      : []),
    ...(untilText ? [`<span class="bs-bt-climate-chip">${escapeHtml(untilText)}</span>`] : []),
  ];

  const accessKnown = access.known === true;
  const accessLabel = accessKnown ? String(access.label || '普通') : (access.pendingCore ? '已着装（待核心结算）' : '衣着未知');
  const accessChips = [
    ...(accessKnown && Number.isFinite(Number(access.base)) && Number.isFinite(Number(access.level)) && Number(access.base) !== Number(access.level)
      ? [`<span class="bs-bt-climate-chip">孕肚受限 ${escapeHtml(String(access.base))}→${escapeHtml(String(access.level))}</span>`]
      : []),
    ...(access.hardToVent ? ['<span class="bs-bt-climate-chip is-alert">不易散热</span>'] : []),
    ...(!accessKnown ? [`<span class="bs-bt-climate-chip">${access.pendingCore ? '由 describeOutfitClimate 即时计算' : '未记录主衣装'}</span>`] : []),
  ];

  return `
    <div class="bs-bt-climate-capsules" aria-label="保暖与掀解状态">
      <div class="bs-bt-climate-capsule${thermal.drafty || thermal.highBellyHeat ? ' has-alert' : ''}">
        <div class="bs-bt-climate-capsule__head">
          <span class="bs-bt-climate-capsule__title">保暖与环境</span>
          <strong class="bs-bt-climate-capsule__value">${escapeHtml(thermalMain)}</strong>
        </div>
        <div class="bs-bt-climate-capsule__chips">${thermalChips.join('')}</div>
      </div>
      <div class="bs-bt-climate-capsule${access.hardToVent ? ' has-alert' : ''}">
        <div class="bs-bt-climate-capsule__head">
          <span class="bs-bt-climate-capsule__title">掀解状态</span>
          <strong class="bs-bt-climate-capsule__value">${escapeHtml(accessLabel)}</strong>
        </div>
        ${accessChips.length > 0 ? `<div class="bs-bt-climate-capsule__chips">${accessChips.join('')}</div>` : ''}
      </div>
    </div>
  `;
}

function renderWardrobeCharacterPage(character, chatState = null) {
  const profile = character?.profile || {};
  const outfit = buildOutfitView(profile, chatState, character?.name || '');
  const pregFitHtml = renderPregFitGauge(outfit?.pregFit, getBellySize(profile));
  const climateHtml = renderOutfitClimateCapsules(outfit?.climate, Number(chatState?.minutesPassed) || 0);
  const currentIds = new Set([outfit.main?.id, ...(outfit.accessories || []).map((item) => item.id)].filter((id) => id !== undefined && id !== null));
  const items = getWardrobeItems(profile).filter((item) => Number(item?.id) !== 0);
  const mainItems = items.filter((item) => item.slot !== 'accessory');
  const accessoryItems = items.filter((item) => item.slot === 'accessory');
  const categoryLabels = getWardrobeAccessoryCategoryLabels();
  const levelLabels = getWardrobeMainLevelLabels();
  const effectDefs = getWardrobeAccessoryEffects();
  // 临时衣物只挂在当前穿着上；选单也要列出来，否则一按「套用当前穿着」就被当成脱掉
  const transientItems = getTransientOutfitItems(profile).filter((item) => currentIds.has(item.id));
  const pickMains = [...mainItems, ...transientItems.filter((item) => item.slot !== 'accessory')];
  const pickAccessories = [...accessoryItems, ...transientItems.filter((item) => item.slot === 'accessory')];
  const transientIds = new Set(transientItems.map((item) => item.id));
  const pickLabel = (item) => `${item.name}${transientIds.has(item.id) ? '（临时）' : ''}`;
  const transientHtml = transientItems.length > 0 ? `<div class="bs-bt-wardrobe-transient">
    <div class="bs-bt-wardrobe-summary"><b>临时</b>脱下就会消失，要留着请收进衣柜</div>
    ${transientItems.map((item) => `<div class="bs-bt-wardrobe-transient-row">
      <span>${escapeHtml(item.name || '未命名')}</span>
      <button class="menu_button" type="button" data-wardrobe-transient-keep="${escapeHtml(item.id)}">收进衣柜</button>
    </div>`).join('')}
  </div>` : '';
  const editingItem = items.find((item) => Number(item.id) === Number(selectedWardrobeItemId)) || null;
  const editingFit = editingItem && editingItem.slot !== 'accessory' ? getMainFitProfileForUi(editingItem.fitProfile) : null;
  const editingCategory = editingItem && editingItem.slot === 'accessory' ? normalizeWardrobeCategoryKey(editingItem.category) : 'other';
  const editingEffects = new Set((Array.isArray(editingItem?.effects) ? editingItem.effects : []).map(normalizeWardrobeEffectKey).filter(Boolean));
  const editSemanticFields = !editingItem ? '' : editingItem.slot === 'accessory'
    ? `<label>配件分类<select id="bs-bt-wardrobe-edit-category" class="text_pole">${Object.entries(categoryLabels).map(([catKey, catLabel]) => `<option value="${escapeHtml(catKey)}"${editingCategory === catKey ? ' selected' : ''}>${escapeHtml(catLabel)}</option>`).join('')}</select></label>
      <fieldset class="bs-bt-wardrobe-edit-effects"><legend>配件效果（最多两项、不同维度）</legend>${Object.entries(effectDefs).map(([effKey, def]) => `<label><input type="checkbox" data-wardrobe-edit-effect="${escapeHtml(effKey)}" data-wardrobe-effect-dim="${escapeHtml(def.dimension)}"${editingEffects.has(effKey) ? ' checked' : ''}> ${escapeHtml(def.label)}</label>`).join('')}</fieldset>`
    : `<div class="bs-bt-wardrobe-edit-dims">${Object.entries(WARDROBE_DIMENSION_LABELS).map(([dimKey, dimLabel]) => `<label>${escapeHtml(dimLabel)}<select id="bs-bt-wardrobe-edit-${escapeHtml(dimKey)}" class="text_pole">${Object.entries(levelLabels[dimKey] || {}).map(([val, text]) => `<option value="${escapeHtml(val)}"${editingFit?.[dimKey] === val ? ' selected' : ''}>${escapeHtml(text)}</option>`).join('')}</select></label>`).join('')}</div>`;
  const editForm = editingItem ? `<div class="bs-bt-wardrobe-item-editor">
    <div class="bs-bt-wardrobe-group-title">编辑衣物 #${escapeHtml(editingItem.id)}</div>
    <label>名称<input id="bs-bt-wardrobe-edit-name" class="text_pole" type="text" value="${escapeHtml(editingItem.name)}"></label>
    <label>稳定描述 Prompt<textarea id="bs-bt-wardrobe-edit-note" class="text_pole bs-bt-textarea bs-bt-compact-textarea" rows="3">${escapeHtml(editingItem.note || '')}</textarea></label>
    ${editSemanticFields}
    <label class="bs-bt-wardrobe-maternity-check"><input id="bs-bt-wardrobe-edit-maternity" type="checkbox"${editingItem.maternity ? ' checked' : ''}> 特制孕妇用品（穿着时藏肚与容身上限放宽到 15，压得住爆表；保暖与掀解上限仍为 4）</label>
    <div class="bs-bt-inline-status">此描述会随衣柜资料送入 Tracker；保存不会改变衣物 ID、当前穿着或像素外观。</div>
    <div class="bs-bt-wardrobe-editor-actions">
      <button class="menu_button" type="button" data-wardrobe-item-edit-save="${escapeHtml(editingItem.id)}">保存衣物</button>
      <button class="menu_button" type="button" data-wardrobe-item-edit-cancel>取消</button>
    </div>
  </div>` : '';
  const renderGroup = (title, groupItems, slot, category = '') => `
    <div class="bs-bt-wardrobe-group">
      <div class="bs-bt-wardrobe-group-head">
        <div class="bs-bt-wardrobe-group-title">${escapeHtml(title)}</div>
        <button class="bs-bt-wardrobe-group-add" type="button" data-wardrobe-add-slot="${escapeHtml(slot)}" data-wardrobe-add-category="${escapeHtml(category)}" data-wardrobe-add-label="${escapeHtml(title)}" aria-label="新增${escapeHtml(title)}">+</button>
      </div>
      ${groupItems.length > 0 ? groupItems.map((item) => renderWardrobeItemRow(item, { current: currentIds.has(item.id) })).join('') : '<div class="bs-bt-track-description-empty">无</div>'}
    </div>
  `;
  return `
    <div class="bs-bt-wardrobe-character">
      <div class="bs-bt-wardrobe-current">
        <div class="bs-bt-wardrobe-current-head"><div class="bs-bt-wardrobe-group-title">当前穿着</div></div>
        <div class="bs-bt-wardrobe-summary"><b>主衣装</b>${escapeHtml(outfit.main?.name || '衣着未记录')}</div>
        <div class="bs-bt-wardrobe-summary"><b>配件</b>${escapeHtml((outfit.accessories || []).length > 0 ? outfit.accessories.map((item) => item.name || item.id).join('、') : '无')}</div>
        ${transientHtml}
        ${pregFitHtml}
        ${climateHtml}
        <div class="bs-bt-wardrobe-outfit-editor">
          <label>主衣装<select id="bs-bt-wardrobe-outfit-main" class="text_pole">
            <option value="unknown"${outfit.main === null ? ' selected' : ''}>衣着未记录</option>
            <option value="0"${Number(outfit.main?.id) === 0 ? ' selected' : ''}>全裸</option>
            ${pickMains.map((item) => `<option value="${escapeHtml(item.id)}"${Number(outfit.main?.id) === Number(item.id) ? ' selected' : ''}>${escapeHtml(pickLabel(item))}</option>`).join('')}
          </select></label>
          <label>状态<input id="bs-bt-wardrobe-outfit-state" class="text_pole" type="text" maxlength="12" value="${escapeHtml(outfit.wearState || '整齐')}"></label>
          <div class="bs-bt-wardrobe-accessory-checks">${pickAccessories.length > 0 ? Object.entries(categoryLabels).map(([category, label]) => {
            const group = pickAccessories.filter((item) => normalizeWardrobeCategoryKey(item.category) === category);
            return group.length > 0 ? `<fieldset><legend>${escapeHtml(label)}</legend>${group.map((item) => `<label><input type="checkbox" data-wardrobe-outfit-accessory="${escapeHtml(item.id)}"${currentIds.has(item.id) ? ' checked' : ''}> ${escapeHtml(pickLabel(item))}</label>`).join('')}</fieldset>` : '';
          }).join('') : '无配件'}</div>
          <button class="menu_button" type="button" data-wardrobe-outfit-apply>套用当前穿着</button>
        </div>
      </div>
      ${editForm}
      ${renderGroup('主衣装', mainItems, 'main')}${Object.entries(categoryLabels).map(([category, label]) => renderGroup(label, accessoryItems.filter((item) => normalizeWardrobeCategoryKey(item.category) === category), 'accessory', category)).join('')}
      <div id="bs-bt-wardrobe-manual-status" class="bs-bt-inline-status"></div>
    </div>
  `;
}

function renderWardrobeAddPage(slot = 'main', category = 'other') {
  const levelLabels = getWardrobeMainLevelLabels();
  const defaultFit = getWardrobeDefaultFitProfile();
  const effectDefs = getWardrobeAccessoryEffects();
  const normalizedCategory = normalizeWardrobeCategoryKey(category);
  const levelSelect = (dimension, label) => `<label data-wardrobe-type-field="main">${escapeHtml(label)}<select id="bs-bt-wardrobe-item-${dimension}" class="text_pole">${Object.entries(levelLabels[dimension] || {}).map(([value, text]) => `<option value="${value}"${defaultFit[dimension] === value ? ' selected' : ''}>${escapeHtml(text)}</option>`).join('')}</select></label>`;
  return `<div class="bs-bt-wardrobe-add-form">
    <label class="bs-bt-wardrobe-editor-wide">名称<input id="bs-bt-wardrobe-item-name" class="text_pole" type="text"></label>
    <input id="bs-bt-wardrobe-item-slot" type="hidden" value="${escapeHtml(slot)}">
    <input id="bs-bt-wardrobe-item-category" type="hidden" value="${escapeHtml(normalizedCategory)}">
    <label class="bs-bt-wardrobe-editor-wide">稳定描述 Prompt<textarea id="bs-bt-wardrobe-item-note" class="text_pole bs-bt-textarea bs-bt-compact-textarea" rows="2"></textarea></label>
    <label id="bs-bt-wardrobe-item-parts-field" class="bs-bt-wardrobe-editor-wide" data-wardrobe-type-field="main">组成部件（逗号分隔）<input id="bs-bt-wardrobe-item-parts" class="text_pole" type="text"></label>
    ${levelSelect('masking', '藏肚')}${levelSelect('capacity', '容身')}${levelSelect('warmth', '保暖')}${levelSelect('access', '掀解')}
    <fieldset id="bs-bt-wardrobe-item-effects-field" class="bs-bt-wardrobe-editor-wide" data-wardrobe-type-field="accessory" hidden><legend>配件效果（最多两项、不同维度）</legend>${Object.entries(effectDefs).map(([value, definition]) => `<label><input type="checkbox" data-wardrobe-item-effect="${value}" data-wardrobe-effect-dim="${escapeHtml(definition.dimension)}"> ${escapeHtml(definition.label)}</label>`).join('')}</fieldset>
    <label class="bs-bt-wardrobe-editor-wide bs-bt-wardrobe-maternity-check"><input id="bs-bt-wardrobe-item-maternity" type="checkbox"> 特制孕妇用品（孕肚托、魔法伸缩布料等；穿着时藏肚与容身上限放宽到 15，压得住爆表）</label>
    <button class="menu_button bs-bt-wardrobe-editor-wide" type="button" data-wardrobe-item-save>新增衣物</button>
    <div id="bs-bt-wardrobe-add-status" class="bs-bt-inline-status bs-bt-wardrobe-editor-wide"></div>
  </div>`;
}

/** 新增衣物视窗：从分类标题的加号打开，类型与分类已带好，只填名称、描述与档位 */
function openWardrobeAddModal(slot, category, label) {
  const modal = document.getElementById('bs-bt-wardrobe-add-modal');
  const page = document.getElementById('bs-bt-wardrobe-add-page');
  if (!modal || !page || !selectedWardrobeName) return;
  const title = document.getElementById('bs-bt-wardrobe-add-title');
  if (title) title.textContent = `新增${label || '衣物'} · ${selectedWardrobeName}`;
  page.innerHTML = renderWardrobeAddPage(slot === 'accessory' ? 'accessory' : 'main', category || 'other');
  updateWardrobeAddTypeFields();
  modal.hidden = false;
  document.getElementById('bs-bt-wardrobe-item-name')?.focus();
}

function closeWardrobeAddModal() {
  const modal = document.getElementById('bs-bt-wardrobe-add-modal');
  if (modal) modal.hidden = true;
}

function updateWardrobeAddTypeFields() {
  const slot = String(document.getElementById('bs-bt-wardrobe-item-slot')?.value || 'main');
  document.querySelectorAll('[data-wardrobe-type-field]').forEach((node) => {
    node.hidden = String(node.getAttribute('data-wardrobe-type-field') || '') !== slot;
  });
}

function applyManualWardrobeTool(ctx, toolCall, reason) {
  const settings = getSettings(ctx);
  const chatState = getChatState(ctx, settings);
  const result = applyToolCall(chatState, toolCall);
  if (!result.applied) throw new Error(result.message);
  recordChatStateSnapshot(ctx, chatState, { reason });
  saveSettings(ctx);
  renderWardrobePage(ctx);
  renderStatusPanel(ctx);
  renderFullStatePage(ctx);
  updateMainFlowPrompt(ctx);
  return result;
}

function renderWardrobePage(ctx) {
  const settings = getSettings(ctx);
  const chatState = getChatState(ctx, settings);
  const container = document.getElementById('bs-bt-wardrobe-list');
  const charactersPage = document.getElementById('bs-bt-wardrobe-characters-page');
  const prepPage = document.getElementById('bs-bt-wardrobe-prep-page');
  if (!container || !charactersPage) return;
  // v1.8.3 §6.1 / §6.2：精卵方共用衣柜清单，双身份只列一次
  const people = listUniqueRegisteredPeople(chatState);
  const characters = people.map((identity) => (identity.hasEgg
    ? identity.character
    : { name: identity.name, profile: identity.sharedProfile || identity.sire?.profile || {}, isPureSire: true }));
  // 先选角色，再在该角色底下看衣柜、新增衣物或补充衣柜
  const selected = characters.find((character) => character?.name === selectedWardrobeName) || null;
  if (!selected) {
    selectedWardrobeName = '';
    selectedWardrobeSubpage = 'characters';
  }
  const head = document.getElementById('bs-bt-wardrobe-head');
  const tabsSection = document.getElementById('bs-bt-wardrobe-tabs-section');
  const headName = document.getElementById('bs-bt-wardrobe-head-name');
  if (head) head.hidden = !selected;
  if (tabsSection) tabsSection.hidden = !selected;
  if (headName) headName.textContent = selected?.name || '';
  const showPrepPage = Boolean(selected) && selectedWardrobeSubpage === 'prep';
  charactersPage.hidden = showPrepPage;
  if (prepPage) prepPage.hidden = !showPrepPage;
  if (!selected) closeWardrobeAddModal();
  document.querySelectorAll('#bs-bt-wardrobe-tabs [data-wardrobe-tab]').forEach((node) => {
    node.classList.toggle('is-active', String(node.getAttribute('data-wardrobe-tab') || '') === selectedWardrobeSubpage);
  });
  if (showPrepPage) return;
  if (characters.length === 0) {
    container.innerHTML = '<div class="bs-bt-track-description-empty">尚无注册角色。</div>';
    return;
  }
  container.innerHTML = selected ? renderWardrobeCharacterPage(selected, chatState) : renderWardrobeCharacterList(characters);
}

function getWardrobeDetailItem(profile = {}, itemId = '') {
  return findOutfitViewItem(profile, itemId) || findWardrobeViewItem(profile, itemId) || null;
}

function closeWardrobeItemBubble() {
  document.querySelectorAll('.bs-bt-wardrobe-detail-bubble').forEach((node) => node.remove());
}

/** 气泡夹在小手机的萤幕内，不以整个浏览器视窗为界，否则会凸出机身外 */
function positionWardrobeItemBubble(bubble, anchor) {
  if (!bubble || !anchor) return;
  const screen = document.getElementById('bs-bt-screen');
  const bounds = screen
    ? screen.getBoundingClientRect()
    : { top: 0, left: 0, right: window.innerWidth, bottom: window.innerHeight, width: window.innerWidth };
  const gap = 8;
  const margin = 8;
  bubble.style.maxWidth = `${Math.max(120, Math.floor(bounds.width - margin * 2))}px`;
  const rect = anchor.getBoundingClientRect();
  const bubbleRect = bubble.getBoundingClientRect();
  let top = rect.bottom + gap;
  let left = rect.left + Math.min(24, Math.max(0, rect.width * 0.12));
  if (top + bubbleRect.height > bounds.bottom - margin) top = rect.top - bubbleRect.height - gap;
  if (top < bounds.top + margin) top = bounds.top + margin;
  if (left + bubbleRect.width > bounds.right - margin) left = bounds.right - bubbleRect.width - margin;
  if (left < bounds.left + margin) left = bounds.left + margin;
  bubble.style.top = top + 'px';
  bubble.style.left = left + 'px';
  // 机身带 backdrop-filter 的主题（全息）里，fixed 以机身为基准而不是视窗：量出差距补回来
  const placed = bubble.getBoundingClientRect();
  bubble.style.top = top * 2 - placed.top + 'px';
  bubble.style.left = left * 2 - placed.left + 'px';
}

function showWardrobeItemBubble(ctx, characterName, itemId, anchor) {
  closeWardrobeItemBubble();
  const settings = getSettings(ctx);
  const chatState = getChatState(ctx, settings);
  const character = chatState.characters?.[characterName];
  const profile = character?.profile || {};
  const item = getWardrobeDetailItem(profile, itemId);
  if (!item || !anchor) return;
  const bubble = document.createElement('div');
  bubble.className = 'bs-bt-wardrobe-detail-bubble';
  if (item.slot === 'accessory') {
    const categoryLabels = getWardrobeAccessoryCategoryLabels();
    const effectDefs = getWardrobeAccessoryEffects();
    const category = categoryLabels[normalizeWardrobeCategoryKey(item.category)] || categoryLabels.other;
    const effects = (Array.isArray(item.effects) ? item.effects : []).map((effect) => effectDefs[normalizeWardrobeEffectKey(effect)]?.label).filter(Boolean);
    bubble.innerHTML = `<div class="bs-bt-wardrobe-summary"><b>分类</b>${escapeHtml(category)}</div><div class="bs-bt-wardrobe-summary"><b>效果</b>${escapeHtml(effects.join('、') || '无')}</div>`;
  } else if (Number(item.id) === 0) {
    bubble.innerHTML = '<div class="bs-bt-wardrobe-summary"><b>特殊状态</b>明确全裸</div>';
  } else {
    const fit = getMainFitProfileForUi(item.fitProfile);
    const levelLabels = getWardrobeMainLevelLabels();
    bubble.innerHTML = '<div class="bs-bt-wardrobe-metrics">' + Object.entries(WARDROBE_DIMENSION_LABELS).map(([key, label]) => `<div class="bs-bt-wardrobe-metric"><span>${escapeHtml(label)}</span><strong>${escapeHtml(levelLabels[key]?.[fit[key]] || '普通')}</strong></div>`).join('') + '</div>';
  }
  // 挂在主题根节点底下才吃得到当前主题的配色与字体；挂在 body 会退回预设的绿色萤幕
  (document.getElementById(PANEL_ID) || document.body).appendChild(bubble);
  positionWardrobeItemBubble(bubble, anchor);
}
/**
 * 胎儿卡的衍生遗传：与时间推进同一套拉锯算法（母胎亲密度往母方、与胎父的契合度往父方）。
 * 父母都没有衍生类型时回传 null，卡上不显示。
 */
function buildFetusDerivedInheritanceView(profile, fetus, intimacyRanking = []) {
  const motherDerivedType = profile?.base?.derivedType ? String(profile.base.derivedType) : null;
  const fatherDerivedType = fetus?.fatherDerivedType ? String(fetus.fatherDerivedType) : null;
  if (!motherDerivedType && !fatherDerivedType) return null;
  const father = (Array.isArray(fetus?.chimera?.fatherSources) && fetus.chimera.fatherSources[0]) || String(fetus?.fathers || '').split('×')[0].trim();
  const paternalFit = intimacyRanking.find((item) => item.name === father)?.fit ?? 0;
  const preview = calculateDerivedInheritancePreview({
    currentProgress: Number(fetus?.maternalDerivedTypeProgress) || 0,
    affinity: Number(fetus?.affinity) || 0,
    paternalFit,
    motherDerivedType,
    fatherDerivedType,
    fetusRace: fetus?.race,
    fetusBloodline: fetus?.bloodline,
    gestationModifierMultiplier: getGestationEffectiveSpeed(profile) / getGestationSpeciesSpeed(profile),
    passedDays: 0,
  });
  return { ...preview, motherDerivedType, fatherDerivedType, father, paternalFit, affinity: Number(fetus?.affinity) || 0 };
}

/** 概览的衍生转化几行（文字）：最近的转化经历 [标签, 文字] */
function describeTransformOverview(profile) {
  const log = normalizeDerivedTransformLog(profile?.derivedTransforms);
  return log.length ? [['转化经历', log.slice(-2).map((record) => `${record.time ? `${record.time} ` : ''}${describeDerivedTransform(record)}`).join('；')]] : [];
}

/**
 * 阶段区里与阶段并列的独立进度条（1.5.0）：转化不是一个「XX 期」，所以不占阶段条，另画一条。
 * 怀孕中换大类时血脉排斥与转化等长，共用这一条，排斥以气泡标在条头；瞬间转化没有转化条，排斥自己一条。
 */
function getTransformProgressItems(profile, minutesPassed) {
  const now = Number.isFinite(Number(minutesPassed)) ? Number(minutesPassed) : 0;
  const t = profile?.base?.transforming;
  const crisis = profile?.pregnant?.rejectionCrisis;
  const hasCrisis = Boolean(crisis && typeof crisis === 'object' && Number(crisis.totalHours) > 0);
  const hours = Number(t?.hours);
  if (t && typeof t === 'object' && hours > 0) {
    const elapsed = Math.max(0, Math.min(hours, hours - (Number(t.untilMinutes) - now) / 60));
    return [{ label: `转化中·${t.from || '无衍生'}→${t.to || '无衍生'}`, value: elapsed, cap: hours, unit: 'h', badge: hasCrisis ? '血脉排斥' : '' }];
  }
  if (hasCrisis) {
    const total = Number(crisis.totalHours);
    return [{ label: `血脉排斥·${crisis.fromType || '无衍生'}→${crisis.toType || '无衍生'}`, value: Math.max(0, total - (Number(crisis.remainingHours) || 0)), cap: total, unit: 'h' }];
  }
  return [];
}

/** 概览的卵子品质：「一般（这一轮偏弱）」；周期会乱时补一句 */
function describeEggQualityOverview(base) {
  if (!base || !Number.isFinite(Number(base.eggQuality))) return {};
  const personal = getEggQualityTier(base.eggQuality);
  const cycle = Number.isFinite(Number(base.cycleEggQuality)) ? getEggQualityTier(base.cycleEggQuality) : personal;
  const factor = Number(base.cycleLengthFactor);
  const irregular = Number.isFinite(factor) && Math.abs(factor - 1) >= 0.02 ? `・这一轮周期${factor > 1 ? '偏长' : '偏短'}` : '';
  return {
    eggQualityLabel: `${personal}${cycle !== personal ? `（这一轮${cycle}）` : ''}${irregular}`,
    eggQualityTitle: `个人基准 ×${Number(base.eggQuality)}；这一轮 ×${Number(base.cycleEggQuality ?? base.eggQuality)}；周期长度 ×${Number.isFinite(factor) ? factor : 1}。品质越好越容易着床，胎儿起点越健康`,
  };
}

/** 「140 岁・生日 萌月1日」：法定岁数照活过的时间算；没设历法只写岁数 */
function formatAgeWithBirthday(age, minutesPassed = 0) {
  const calendar = getActiveCalendar();
  const years = legalAge(Number(age), calendar);
  if (!Number.isFinite(years)) return '未知';
  const birthday = formatBirthday(Number(age), calendar, Number(minutesPassed) || 0);
  return birthday ? `${years} 岁・生日 ${birthday}` : `${years} 岁`;
}

function buildTrackCharacterViewModel(character, minutesPassed = null, chatState = null) {
  const runtimeCtx = getContextSafe();
  const runtimeSettings = runtimeCtx ? getSettings(runtimeCtx) : null;
  const runtimeChatState = runtimeCtx && runtimeSettings ? getChatState(runtimeCtx, runtimeSettings) : null;
  const skillCatalog = Array.isArray(runtimeChatState?.skillCatalog) ? runtimeChatState.skillCatalog : [];
  const enrichSkill = (skill) => {
    const definition = getSkillDefinitionDisplay(skillCatalog, skill?.skillId);
    return {
      ...skill,
      name: definition.name,
      description: definition.description,
      requiredExp: Number(skill?.level) >= 10 ? 0 : requiredExp(skill?.level),
    };
  };
  const enrichTalent = (talent) => {
    const definition = getSkillDefinitionDisplay(skillCatalog, talent?.skillId);
    return {
      ...talent,
      name: definition.name,
      description: definition.description,
      label: getTalentLabel(talent),
      requiredExp: Math.abs(Number(talent?.level)) >= TALENT_MAX_LEVEL ? 0 : requiredExp(Math.max(1, Math.abs(Number(talent?.level) || 0))),
    };
  };
  const diaryEnabled = isDiarySystemEnabled(runtimeSettings);
  const profile = character?.profile || {};
  // 契合度排行：经历页的契合区块与胎儿卡的衍生遗传共用
  const intimacyRanking = getIntimacyRanking(profile, {
    minutesPassed: minutesPassed ?? runtimeChatState?.minutesPassed ?? 0,
    reproductiveSettings: runtimeChatState?.reproductiveSettings,
  });
  const base = profile.base || {};
  const pregnant = profile.pregnant || {};
  const experience = profile.experience || {};
  const descriptions = profile.descriptions || {};
  const effectiveChatState = chatState || runtimeChatState || null;
  const outfitView = buildOutfitView(profile, effectiveChatState, character?.name || '');
  const immune = profile.immune || {};
  const bio = profile.bio || {};
  const gestationSpeciesSpeed = getGestationSpeciesSpeed(profile);
  const gestationEffectiveSpeed = getGestationEffectiveSpeed(profile);
  const gestationModifierMultiplier = Number.isFinite(Number(bio.gestationModifierMultiplier)) ? Number(bio.gestationModifierMultiplier) : 1;
  const stage = String(base.stage || '未设定');
  const totalSperm = (Array.isArray(base.sperms) ? base.sperms : []).reduce((sum, item) => sum + (Number(item?.value) || 0), 0);
  const eggs = Number(base.eggs) || 0;
  const allowsNaturalConception = MENSTRUAL_STAGES.includes(stage) && stage !== '月经期';
  // 预览读逐次接触（保留各次快照）；占比环仍使用 base.sperms 的父方汇总
  const previewSpermSources = Array.isArray(base.spermContacts) ? base.spermContacts : [];
  const previewSpermTotal = previewSpermSources.reduce((sum, item) => sum + (Number(item?.value) || 0), 0);
  const conceptionPreview = eggs > 0 && previewSpermTotal > 0 && allowsNaturalConception
    ? calculateFertilizationPreview({
      eggRace: base.race,
      impregnationDifficulty: bio.impregnationDifficulty,
      elapsedDays: 1,
      chanceFactor: 1,
      spermSources: previewSpermSources,
      uterusVolumeFactor: getUterusVolumeFactor(base),
      crossSpecies: Boolean(immune.crossSpecies),
    })
    : null;
  const rawFetuses = Array.isArray(pregnant.fetuses) ? pregnant.fetuses : [];
  const hasFertilizedEmbryo = rawFetuses.length > 0;
  const hasPendingImplantation = rawFetuses.some((fetus) => fetus?.pendingImplantation)
    || (!isPregnantStage(stage) && hasFertilizedEmbryo);
  return {
    name: character?.name || '未命名',
    base: {
      stage,
    },
    overview: {
      // 衍生转化（1.5.0）：转化中、血脉排斥倒数、最近的转化经历
      transformLines: describeTransformOverview(profile),
      transformProgress: getTransformProgressItems(profile, minutesPassed),
      raceLabel: formatRaceLabel(base.race, base.derivedType),
      bloodlineLabel: formatBloodlineLabel(base.race, base.bloodline, base.bloodlineSource),
      // 法定岁数（1.5.3）：活过几个当地年取整，过了生日才加一；有历法时另标生日
      age: Number.isFinite(Number(base.age)) && base.age !== null ? formatAgeWithBirthday(base.age, minutesPassed ?? runtimeChatState?.minutesPassed ?? 0) : null,
      // 卵子品质（1.5.3）：个人基准的分级，这一轮不同时另标；数字在滑鼠提示
      ...describeEggQualityOverview(base),
      // 生殖干预（1.5.3）：生效中的药与剩余时间
      reproEffects: describeReproEffects(profile, minutesPassed ?? runtimeChatState?.minutesPassed ?? 0),
      // 状态值标题旁的药效小圆饼（1.5.4）：每种生效中的药一个，照剩余时间递减
      drugPies: buildDrugPies(profile, Number(minutesPassed ?? runtimeChatState?.minutesPassed) || 0),
      // 独立症状区块的图标（1.6.7）：汇总 somatic、经前与阻塞／快积／增益；不受代谢免疫区块折叠影响
      symptomBadges: [...listActiveSymptomBadges(profile), ...listAnalSymptomBadges(profile, Number(minutesPassed ?? runtimeChatState?.minutesPassed) || 0), ...(chatState ? listCouvadeBadges(chatState, character.name) : [])],
      bodySizeLabel: formatCharacterBodySizeLabel(base),
      altFormBodySizeLabel: formatAltFormBodySizeLabel(base),
      sheathLabel: formatSheathLabel(base, profile.experience || {}),
      bodyFigure: formatBodyFigureLabel(profile),
      bellySize: getBellySize(profile),
      pouchHtml: renderPouchSection(effectiveChatState, character?.name || '', base, Number(minutesPassed ?? runtimeChatState?.minutesPassed) || 0),
      envHeat: getEnvHeatInfoView(effectiveChatState, character?.name || ''),
      nowMinutes: Number(minutesPassed ?? runtimeChatState?.minutesPassed) || 0,
      stage,
      stageProgress: getStageProgress(profile),
      stats: [
        {
          label: '活力',
          value: Number(base.vitality) || 0,
          cap: VITALITY_CAPS[Math.max(1, Math.min(7, Math.round(Number(base.vitalityLevel) || 4)))] || 125,
        },
        { label: '性欲', value: Number(base.libido) || 0, cap: getLibidoCap(stage, profile) },
        {
          label: '情压',
          value: Number(base.psyStress) || 0,
          cap: PSY_STRESS_CAPS[Math.max(1, Math.min(7, Math.round(Number(base.psyStressLevel) || 4)))] || 110,
        },
        { label: '宫压', value: Number(base.uterinePressure) || 0, cap: getUterinePressureCap(stage, profile) },
      ],
      metabolismSummary: getMetabolismSummary(profile.metabolism, immune, base.derivedType, pregnant.blockage, pregnant.acceleration, pregnant.boons),
      holding: immune.metabolism ? null : buildHoldingView(profile),
      pace: buildPaceView(profile, { now: Number(minutesPassed ?? runtimeChatState?.minutesPassed) || 0, gestationSpeed: gestationEffectiveSpeed, speciesSpeed: gestationSpeciesSpeed }),
    },
    description: {
      normalBlocks: parseDescriptionBlocks(descriptions.normalDescription, minutesPassed),
      belief: profile.belief || null,
      lastExam: profile.lastExam || null,
      cognitionRecords: profile.cognitionRecords || [],
      cognitionEarlier: describeCognitionSummary(profile.cognitionSummary),
      crossViews: collectCrossPersonViews(chatState || runtimeChatState, character?.name || ''),
    },
    pregnancy: {
      eggs,
      fertilizationDays: Number(base.fertilizationDays) || 0,
      totalSperm,
      sperms: Array.isArray(base.sperms) ? base.sperms : [],
      spermStore: buildSpermStoreView(profile, Number(minutesPassed ?? runtimeChatState?.minutesPassed) || 0),
      conceptionChance: conceptionPreview?.successChance ?? null,
      hasFertilizedEmbryo,
      hasPendingImplantation,
      pregnantDays: Number(pregnant.pregnantDays) || 0,
      effectivePregnantDays: Number(pregnant.effectivePregnantDays) || 0,
      laborHours: Number(pregnant.laborHours) || 0,
      laborPhase: pregnant.laborPhase ?? null,
      laborBirthNumber: Number(pregnant.laborBirthNumber) || 0,
      laborPain: Number(pregnant.laborPain) || 0,
      // 推／休：下降、娩出与胎盘娩出一直显示；第一产程与间歇期只在用力或还累着时显示
      showLaborEffort: shouldShowLaborEffort(stage, pregnant),
      laborEffort: getLaborEffort(pregnant, stage),
      pushFatigue: Math.max(0, Math.min(100, Number(pregnant.pushFatigue) || 0)),
      prodromalOriginStage: pregnant.prodromalOriginStage ?? null,
      extensionCount: Number(pregnant.extensionCount) || 0,
      extensionUntilDays: Number.isFinite(Number(pregnant.extensionUntilDays)) && pregnant.extensionUntilDays !== null ? Number(pregnant.extensionUntilDays) : null,
      uterineAtony: Number(base.uterineAtony) || 0,
      prodromalRemainingHours: Number(pregnant.prodromalRemainingHours) || 0,
      prodromalDelayProgressHours: Number(pregnant.prodromalDelayProgressHours) || 0,
      // 羊膜是每胎各一：追踪页的膜耐性条显示先露胎（正在下降或即将娩出那胎）的胎囊
      // 全是已在宫内孵出的卵胎生时没有胎囊：不画羊膜条（null），不要当成破了
      amnionDurability: getPresentingAmnionDurability(pregnant),
      // 1.7.2：卵胎生缺乳躁动／相残危机警示（只说躁动、不露身分数量）
      broodCrisis: describeBroodCrisis(pregnant),
      // 未揭晓的异期胎在追踪页也藏起来，与提示词一致；完整变量页仍看得到
      fetuses: (() => {
        const allFetuses = Array.isArray(pregnant.fetuses) ? pregnant.fetuses : [];
        const isEnclosed = (fetus) => Boolean(fetus?.nestedInEmbryoId && !fetus.nestedReleased
          && allFetuses.some((host) => host?.embryoId === fetus.nestedInEmbryoId));
        const inWomb = allFetuses.filter((fetus) => isFetusKnownToCharacter(fetus) && !isEnclosed(fetus));
        let rowOf = (fetus) => getFetusRow(fetus);
        if (inWomb.length > 0 && !inWomb.every(hasWombSlot)) {
          const copies = inWomb.map((fetus) => ({ ...fetus }));
          const pinned = new Set(copies.filter((fetus) => Number(fetus.embryoId) === Number(pregnant.presentingEmbryoId)));
          reconcileWombSlots(copies, { sacOf: getSacId, pinned });
          const rowMap = new Map(inWomb.map((fetus, i) => [fetus.embryoId, getFetusRow(copies[i])]));
          rowOf = (fetus) => (rowMap.has(fetus?.embryoId) ? rowMap.get(fetus.embryoId) : 0);
        }
        const sacRows = new Map();
        for (const fetus of inWomb) {
          const sac = getSacId(fetus);
          if (!sac) continue;
          if (!sacRows.has(sac)) sacRows.set(sac, new Set());
          sacRows.get(sac).add(rowOf(fetus));
        }
        return allFetuses.filter(isFetusKnownToCharacter).map((fetus, _index, known) => {
          const enclosed = isEnclosed(fetus);
          const wombRow = (fetus.pendingImplantation || enclosed) ? null : rowOf(fetus);
          const sac = getSacId(fetus);
          return {
            ...fetus,
            // 供养器官（1.7.0）：哪一种、长在哪、跟谁共用、状态标签（不露小数）
            organ: describeOrganForTracker(pregnant, fetus, (embryoId) => known.findIndex((other) => other.embryoId === embryoId) + 1, other => getFetusGrowthShape(profile, other)),
            // 1.7.5 第五阶段：营养器官分页按实体去重用（只给 id，不透露器官上还连着哪些隐藏胎）
            organId: getOrganOfFetus(pregnant, fetus)?.id ?? null,
            // 1.7.1：份量标签、发育偏缓、供养
            sizeLabel: getFetalSizeTier(fetus.weight).label,
            growthLabel: getFetalGrowthLag(fetus).label,
            supplyLabel: describeFetusSupply(profile, fetus),
            // 1.7.2：三维排位（供后排与跨排同壳标示）与孕期剩余伴生卵数
            wombRow,
            sharedRows: wombRow === null || !sac ? [] : [...(sacRows.get(sac) || [])]
              .filter(row => row !== wombRow).sort((a,b) => a - b),
            companionEggCount: !fetus.pendingImplantation ? Math.max(0, Math.round(Number(fetus.companionEggCount) || 0)) : 0,
            derivedInheritance: buildFetusDerivedInheritanceView(profile, fetus, intimacyRanking),
            harmBreakdown: getFetalHarmBreakdown(profile, fetus),
            guardedBy: chatState ? getGuardingSire(chatState, fetus) : '',
            prenatalCare: getPrenatalCareKey(pregnant, profile.belief),
            prenatalCareSet: Boolean(pregnant.prenatalCare),
            careTarget: shiftCareTarget(PRENATAL_CARE_LEVELS[getPrenatalCareKey(pregnant, profile.belief)].target, getAllocationAlpha(profile)),
            // 标签在这里解析：推导需要承载者名字，渲染层拿不到
            tagLabels: getFetusTagLabels(deriveFetusTags(fetus, { carrierName: character?.name || '' })),
            positionText: describeFetalPosition(pregnant, fetus),
            isPresenting: (stage === '产兆前驱' || LABOR_STAGES.includes(stage)) && fetus?.embryoId === pregnant.presentingEmbryoId,
            talents: (Array.isArray(fetus?.talents) ? fetus.talents : []).map(enrichTalent),
          };
        });
      })(),
      pregnantBlocks: parseDescriptionBlocks(descriptions.pregnantDescription, minutesPassed),
      fetalEvents: buildFetalEventTimelineView(pregnant),
      womb: computeUterusLayout(profile, {
        sheath: getSheathShape(base, experience),
        libidoCap: getLibidoCap(stage, profile),
        pressureCap: getUterinePressureCap(stage, profile),
        stageProgress: getStageProgressRatio(profile),
        // 种族外观与锁住（1.6.0）
        appearance: buildWombAppearance(character),
        lockKnot: getLockKnot(runtimeChatState || chatState, character),
        // 处女膜只在生殖器细节打开时画（1.6.0）
        hymen: runtimeSettings?.genitalDetail === true ? getHymenState(profile) : 'none',
      }),
      thirdStage: stage === '第三产程',
      fluidRound: getFluidRoundSummary(profile),
      extended: stage === '延产期',
      expelledThisRound: Array.isArray(profile.afterbirthRound?.items) ? profile.afterbirthRound.items : [],
      visualCue: profile.visualCue || null,
      // 外阴分页看插入状态的变化（spent → idle 是刚拔出来，播流出）
      vulvaPenetration: { state: base.penetrationState || 'idle', channel: base.penetrationChannel || 'vaginal', anal: base.analPenetration?.state || 'idle' },
      // 鞘的级数标在子宫图旁；插入中另附这次的体型契合
      sheathLabel: formatSheathLabel(base, experience),
      sheathValue: getSheathLevel(base, experience),
      fitLabel: base.penetrationState && base.penetrationState !== 'idle' ? String(base.penetrationFit?.label || '') : '',
      // 孕体特写的肤色与乳头色（完整变量页「外观」子页设定，只给画面用）
      displayColors: normalizeDisplay(profile.display),
      // 孕体特写的输入：共用适配器构造，closeup.body 必含 physique、frame、muscle、build、hip、bust
      closeup: buildSharedBellyCloseupInput(effectiveChatState, character?.name || '', {
        outfitView,
        needs: getBellyNeeds(profile),
        minutesPassed: Number(minutesPassed ?? runtimeChatState?.minutesPassed) || 0,
      }) || { drawable: false },
      bodySummaryRows: buildSharedBodySummaryRows(effectiveChatState, character?.name || ''),
      showPregnantFields: isPregnantStage(stage),
      showLaborFields: LABOR_STAGES.includes(stage),
      showLaborPainBadge: stage === '产兆前驱' || LABOR_STAGES.includes(stage),
      gestationModifier: {
        name: String(bio.gestationModifierName || '').trim(),
        multiplier: gestationModifierMultiplier,
        targetDays: Number(bio.gestationTargetDays) || 0,
        description: String(bio.gestationModifierDescription || '').trim(),
        effectiveSpeed: gestationEffectiveSpeed,
        speciesSpeed: gestationSpeciesSpeed,
      },
    },
    // 契合度前三名：与提示词同一套算法，衰减到现在；份额条另需第四名之后的合计与陌生的部分
    intimacy: intimacyRanking.filter((item) => item.fit >= 0.005).slice(0, 3).map((item) => ({ ...item, level: getIntimacyLevel(item.fit) })),
    intimacyOthersFit: intimacyRanking.filter((item) => item.fit >= 0.005).slice(3).reduce((sum, item) => sum + item.fit, 0),
    sheathStretch: getSheathStretch(experience),
    experience: {
      items: [
        ['初次对象', experience.virginity ?? '无'],
        ...(runtimeSettings?.genitalDetail === true && !ANAL_BIRTH_CANAL_LAYOUTS.has(getCharacterOutletLayout(base))
          ? [['肛门初次', describeFirstPartner(experience.analVirginity, '无')]] : []),
        ['最近对象', experience.latestSexPartner ?? '无'],
        ['情感对象', (experience.emotionalMates || []).join('、') || '无'],
        ['婚姻对象', (experience.marriageMates || []).join('、') || '无'],
        ['怀孕次数', `${Number(experience.pregnantExperience) || 0}次`],
        ['自然产', `${Number(experience.naturalBirthExperience) || 0}次`],
        ['手术产', `${Number(experience.surgicalBirthExperience) || 0}次`],
        ['流产', `${Number(experience.miscarriageExperience) || 0}次`],
        ['堕胎', `${Number(experience.abortionExperience) || 0}次`],
        ...(profile.lostEggs?.length ? [['未能孵化', `${profile.lostEggs.length}名`]] : []),
      ],
      // 只取展示所需信息。整枚蛋保留一行，不并入已出生子女。
      hatchingEggs: (Array.isArray(profile.hatchingEggs) ? profile.hatchingEggs : []).map(egg => buildHatchingEggView(effectiveChatState, character?.name || '', egg, Number(minutesPassed ?? runtimeChatState?.minutesPassed) || 0)),
      nests: Array.isArray(effectiveChatState?.nests) ? effectiveChatState.nests : [],
      eggManageContext: buildEggManageContext(effectiveChatState, character?.name || '', base),
      entrustHtml: renderEntrustSection(effectiveChatState, profile.children, Number(minutesPassed ?? runtimeChatState?.minutesPassed) || 0),
      children: Array.isArray(profile.children) ? profile.children.map((child) => ({
        ...child,
        talents: (Array.isArray(child?.talents) ? child.talents : []).map(enrichTalent),
      })) : [],
      skills: (Array.isArray(profile.skills) ? profile.skills : []).map(enrichSkill),
      talents: (Array.isArray(profile.talents) ? profile.talents : []).map(enrichTalent),
      skillHistory: (Array.isArray(profile.skillHistory) ? profile.skillHistory : []).map((event) => ({
        ...event,
        skillName: getSkillDefinitionDisplay(skillCatalog, event.skillId).name,
      })),
    },
    diary: {
      enabled: diaryEnabled,
      entries: Array.isArray(profile.diary) ? profile.diary : [],
    },
    outfit: outfitView,
    debug: {
      // 契合度（1.6.2）：调试页手动设定用的对象清单
      intimacyPartners: intimacyRanking.map((item) => ({ name: item.name, label: `${getIntimacyLevel(item.fit).name} ${Math.round(item.fit * 100)}%` })),
      body: { ...getBodyBaseline(base), sheathOffset: normalizeSheathOffset(base.sheathOffset), bodyChangedAtMinute: base.bodyChangedAtMinute ?? null, age: Number(base.age), nowMinutes: Number(minutesPassed ?? runtimeChatState?.minutesPassed) || 0 },
      // 生殖药物（1.5.4）：生效中的药（文字与辨认用的键）＋名录（手动服用用）
      drugs: (() => {
        const now = Number(minutesPassed ?? runtimeChatState?.minutesPassed) || 0;
        const labels = describeReproEffects(profile, now);
        return {
          active: normalizeReproEffects(base.reproEffects, now).map((item, index) => ({ key: `${item.effect}|${item.name}|${item.fromMinutes}`, label: labels[index] || item.name })),
          catalog: getActiveDrugCatalog().map((drug) => drug.name),
        };
      })(),
      immune: {
        metabolism: Boolean(immune.metabolism),
        miscarriage: Boolean(immune.miscarriage),
        realisticLabor: Boolean(immune.realisticLabor),
        crossSpecies: Boolean(immune.crossSpecies),
        painPleasure: Boolean(immune.painPleasure),
        lactating: Boolean(immune.lactating),
        prolapse: Boolean(immune.prolapse),
      },
      isHere: base.isHere !== false,
      gestationModifier: {
        name: String(bio.gestationModifierName || '').trim(),
        multiplier: gestationModifierMultiplier,
        description: String(bio.gestationModifierDescription || '').trim(),
        effectiveSpeed: gestationEffectiveSpeed,
        speciesSpeed: gestationSpeciesSpeed,
      },
      counts: {
        sperms: Array.isArray(base.sperms) ? base.sperms.length : 0,
        fetuses: Array.isArray(pregnant.fetuses) ? pregnant.fetuses.length : 0,
        children: Array.isArray(profile.children) ? profile.children.length : 0,
      },
      fetuses: Array.isArray(pregnant.fetuses) ? pregnant.fetuses.map((fetus, index) => ({
        index,
        embryoId: fetus?.embryoId ?? null,
        fathers: String(fetus?.fathers || '未知'),
        race: String(fetus?.race || '未知'),
        gender: String(getDisclosedFetusSex(fetus) || '未知'),
        pendingImplantation: Boolean(fetus?.pendingImplantation),
        canHostNested: canHostNestedPregnancy(fetus),
        embryoType: String(fetus?.embryoType || '胎生'),
        tendencyAngle: Number.isFinite(Number(fetus?.tendencyAngle)) ? Number(fetus.tendencyAngle) : 0,
        descentStage: Number.isFinite(Number(fetus?.descentStage)) ? Number(fetus.descentStage) : null,
        positionText: describeFetalPosition(pregnant, fetus),
        isPresenting: fetus?.embryoId === pregnant.presentingEmbryoId,
      })) : [],
      derivedType: String(base.derivedType || '').trim(),
      outletLayout: {
        current: getCharacterOutletLayout(base),
        explicit: normalizeOutletLayout(base.outletLayout),
        preset: getRaceOutletLayout(base.race || '人类', base.bloodline || null, null, null, base),
      },
      blockage: pregnant.blockage && typeof pregnant.blockage === 'object' ? {
        key: String(pregnant.blockage.key || ''),
        severity: Number(pregnant.blockage.severity) || 0,
      } : null,
      acceleration: pregnant.acceleration && typeof pregnant.acceleration === 'object' ? {
        key: String(pregnant.acceleration.key || ''),
        severity: Number(pregnant.acceleration.severity) || 0,
      } : null,
      boons: {
        need: String(pregnant.boons?.need?.key || ''),
        halo: Boolean(pregnant.boons?.halo),
        needKeys: getAvailableNeedBoonKeys(profile),
        ...Object.fromEntries(['need', 'halo'].map((slot) => [`${slot}Left`, Math.max(0, (Number(pregnant.boons?.[slot]?.until) || 0)
          - (Number(minutesPassed ?? runtimeChatState?.minutesPassed) || 0)) / 1440])),
      },
      hasConceptionState: (Array.isArray(pregnant.fetuses) && pregnant.fetuses.length > 0)
        || (Number(base.fertilizationDays) || 0) > 0
        || isPregnantStage(stage),
    },
  };
}

function renderDescriptionGroup(title, blocks, options = {}) {
  const items = Array.isArray(blocks) ? blocks : [];
  const sectionClass = `bs-bt-track-section${options.sectionClass ? ` ${escapeHtml(options.sectionClass)}` : ''}`;
  const sectionStyle = options.sectionStyle ? ` style="${escapeHtml(options.sectionStyle)}"` : '';
  const html =
    items.length > 0
      ? items
        .map(
          (item) => `<div class="bs-bt-track-description-item"${item.updatedLabel ? ` title="${escapeHtml(item.updatedLabel)}"` : ''}>
        <div class="bs-bt-track-description-title">${escapeHtml(item.title || '内容')}</div>
        <div>${escapeHtml(item.content || '')}</div>
      </div>`,
        )
        .join('')
      : '<div class="bs-bt-track-description-empty">暂无内容</div>';
  return `<div class="${sectionClass}"${sectionStyle}><div class="bs-bt-track-section-title">${escapeHtml(title)}</div><div class="bs-bt-track-description-list">${html}</div></div>`;
}

function renderProgressList(items) {
  return items
    .map((item) => {
      const value = Math.max(0, Number(item.value) || 0);
      const unbounded = item.unbounded === true;
      const cap = Math.max(item.unit ? Number.EPSILON : 1, Number(item.cap) || 1);
      const displayOffset = item.displayStartAtOne ? 1 : 0;
      const fillValue = item.displayStartAtOne ? Math.min(cap, value + 1) : value;
      const fill = unbounded ? '100%' : `${Math.min(100, (fillValue / cap) * 100)}%`;
      const scale = unbounded || item.unit ? '100%' : `${Math.max(25, (cap / MAX_PROGRESS_BAR_CAP) * 100)}%`;
      const displayCap = item.integerDisplay ? Math.ceil(cap) : cap;
      const displayCurrent = unbounded
        ? Math.floor(value) + displayOffset
        : Math.min(displayCap, Math.floor(value) + displayOffset);
      const unit = item.unit === 'h' ? ' 小时' : item.unit === 'd' ? ' 天' : '';
      const formatAmount = item.unit === 'd' ? formatProgressDays : formatProgressNumber;
      const displayValue = item.unit
        ? `${unbounded ? formatAmount(value) : `${formatAmount(Math.min(cap, value))} / ${formatAmount(cap)}`}${unit}`
        : unbounded ? String(displayCurrent) : `${displayCurrent} / ${displayCap}`;
      return `<div class="bs-bt-track-progress">
        <div class="bs-bt-track-progress-head"><span>${escapeHtml(item.label)}${item.badge ? ` <span class="bs-bt-track-title-badge">${escapeHtml(item.badge)}</span>` : ''}</span><span>${displayValue}</span></div>
        ${unbounded ? '' : `<div class="bs-bt-track-progress-bar" style="width:${scale};"><div class="bs-bt-track-progress-fill" style="width:${fill};"></div></div>`}
      </div>`;
    })
    .join('');
}

function renderTrackTitle(title, badge = '') {
  // 可以传一个或多个标签；空的略过
  const badgeHtml = (Array.isArray(badge) ? badge : [badge])
    .map((item) => String(item || '').trim())
    .filter(Boolean)
    .map((item) => `<span class="bs-bt-track-title-badge">${escapeHtml(item)}</span>`)
    .join('');
  return `<span class="bs-bt-track-title-main">${escapeHtml(title)}</span>${badgeHtml}`;
}

/** 区块标题旁的小问号：说明收进主题对话泡（滑鼠移上、键盘聚焦、触控点一下） */
function renderTrackHelp(text) {
  const tip = String(text || '').trim();
  return tip ? `<span class="bs-bt-track-help" tabindex="0" role="note" aria-label="说明" title="${escapeHtml(tip)}">?</span>` : '';
}

function formatOneBasedDay(value) {
  return Math.max(1, Math.floor(Math.max(0, Number(value) || 0)) + 1);
}

function renderCardCarouselSection(title, items, renderCard, emptyText, kind, options = {}) {
  const titleHtml = renderTrackTitle(title, options.badge);
  const sectionClass = `bs-bt-track-section${options.sectionClass ? ` ${escapeHtml(options.sectionClass)}` : ''}`;
  const sectionStyle = options.sectionStyle ? ` style="${escapeHtml(options.sectionStyle)}"` : '';
  if (!Array.isArray(items) || items.length === 0) {
    return `
      <div class="${sectionClass}"${sectionStyle}>
        <div class="bs-bt-track-section-title">${titleHtml}</div>
        <div class="bs-bt-track-card-empty">${escapeHtml(emptyText)}</div>
      </div>
    `;
  }

  const currentIndex = setTrackCardIndex(kind, getTrackCardIndex(kind, items.length), items.length);
  const currentItem = items[currentIndex];
  const showNav = items.length > 1;
  return `
    <div class="${sectionClass}"${sectionStyle}>
      <div class="bs-bt-track-section-title bs-bt-track-section-title--split">
        <span class="bs-bt-track-title-left">${titleHtml}</span>
        <span style="display:flex;align-items:center;gap:8px;">
          ${showNav
            ? `<button type="button" class="menu_button" data-card-nav="${escapeHtml(kind)}" data-card-step="-1" data-card-count="${items.length}" style="min-width:32px;padding:2px 8px;">◂</button>
               <button type="button" class="menu_button" data-card-nav="${escapeHtml(kind)}" data-card-step="1" data-card-count="${items.length}" style="min-width:32px;padding:2px 8px;">▸</button>`
            : ''
          }
        </span>
      </div>
      ${options.lead || ''}
      <div class="bs-bt-track-cards bs-bt-track-cards--single">${renderCard(currentItem, currentIndex)}</div>
    </div>
  `;
}

/**
 * 推／休：字样标出目前在用力还是在歇，发光强弱表示用力疲劳（五段，肉眼才分得出），
 * 推到 80 以上慢速闪烁；确切数字放在提示与读屏文字里。
 */
function shouldShowLaborEffort(stage, pregnant) {
  const mode = getLaborEffortMode(stage, String(pregnant?.laborPhase || ''));
  if (!mode) return false;
  if (mode !== 'wasted') return true;
  return getLaborEffort(pregnant, stage) === 'push' || (Number(pregnant?.pushFatigue) || 0) > 0;
}

function renderLaborEffort(pregnancy) {
  const fatigue = Math.round(Math.max(0, Math.min(100, Number(pregnancy?.pushFatigue) || 0)));
  const resting = pregnancy?.laborEffort === 'rest';
  const level = fatigue >= 80 ? 4 : fatigue >= 60 ? 3 : fatigue >= 40 ? 2 : fatigue >= 20 ? 1 : 0;
  const label = resting ? '休息中' : '用力中';
  const detail = `用力疲劳 ${fatigue}／100`;
  const classes = ['bs-bt-labor-effort', `is-glow-${level}`, resting ? 'is-resting' : 'is-pushing', !resting && level >= 4 ? 'is-straining' : ''].filter(Boolean).join(' ');
  return `<div class="${classes}" title="${escapeHtml(detail)}" aria-label="${escapeHtml(`${label}，${detail}`)}" role="status">${label}</div>`;
}

function renderEnvHeatControl(targetKind, name, envInfo, nowMinutes = 0, { readOnly = false } = {}) {
  const info = envInfo && typeof envInfo === 'object' ? envInfo : { envHeat: null, untilMinute: null, heat: 'mild', source: 'default' };
  const currentChoice = info.source === 'override' && ['cool', 'mild', 'hot'].includes(info.envHeat) ? info.envHeat : 'season';
  const heatText = ENV_HEAT_LABELS[info.heat] || '适中';
  const sourceText = ENV_HEAT_SOURCE_LABELS[info.source] || '默认';
  const untilText = info.source === 'override' ? formatEnvHeatUntil(info.untilMinute, nowMinutes) : '';
  const options = [
    ['season', '跟随季节'],
    ['cool', '偏冷'],
    ['mild', '适中'],
    ['hot', '偏热'],
  ];
  const buttons = options.map(([value, label]) => `
    <button type="button" class="bs-bt-env-heat-btn${currentChoice === value ? ' is-active' : ''}" data-env-heat-set="${escapeHtml(value)}" data-env-heat-kind="${escapeHtml(targetKind)}" data-env-heat-name="${escapeHtml(name)}" aria-pressed="${currentChoice === value}">${escapeHtml(label)}</button>
  `).join('');
  return `
    <div class="bs-bt-track-section bs-bt-env-heat-section">
      <div class="bs-bt-track-section-title bs-bt-track-section-title--split">
        <span class="bs-bt-track-title-left">${renderTrackTitle('环境温度', `${heatText}·${sourceText}`)}</span>
      </div>
      ${readOnly
        ? '<div class="bs-bt-track-description-empty">同名卵方已注册（扶她），环境温度请于卵方概览切换</div>'
        : `<div class="bs-bt-env-heat-group" role="group" aria-label="环境温度切换">${buttons}</div>
           ${untilText ? `<div class="bs-bt-env-heat-note">${escapeHtml(untilText)}</div>` : ''}`}
    </div>
  `;
}

function applyEnvHeatChange(ctx, { targetKind = 'female', name = '', envHeat = 'season' } = {}) {
  const person = String(name || '').trim();
  if (!person || !['season', 'cool', 'mild', 'hot'].includes(envHeat)) return;
  const settings = getSettings(ctx);
  const chatState = getChatState(ctx, settings);
  const isSireOnly = targetKind === 'sire' && !Object.prototype.hasOwnProperty.call(chatState.characters || {}, person);
  const args = isSireOnly
    ? { male: person, options: { envHeat } }
    : { female: person, options: { envHeat } };
  const result = applyToolCall(chatState, { name: 'bsUpdateCharacterStatus', arguments: args });
  if (!result?.applied) {
    const msg = String(result?.message || '环境温度切换未生效');
    globalThis.toastr?.warning?.(msg, '[BS BioTracker]');
    return result;
  }
  recordChatStateSnapshot(ctx, chatState, { reason: 'manual_env_heat' });
  saveSettings(ctx);
  renderStatusPanel(ctx);
  renderWardrobePage(ctx);
  renderFullStatePage(ctx);
  updateMainFlowPrompt(ctx);
  globalThis.toastr?.success?.(`[BS BioTracker] 已将 ${person} 的环境温度设为「${envHeat === 'season' ? '跟随季节' : (ENV_HEAT_LABELS[envHeat] || envHeat)}」`);
  return result;
}

function renderTrackOverview(viewModel) {
  const progress = viewModel.overview.stageProgress;
  const currentStage = viewModel.overview.stage;
  const stageBadge = viewModel.pregnancy?.showLaborFields
    ? `${progress?.phase || viewModel.pregnancy?.laborPhase || '产程'}${Number(viewModel.pregnancy?.laborBirthNumber) > 0 ? ` ${viewModel.pregnancy.laborBirthNumber}胎` : ''}`
    : '';
  // 乏情物种的本季轮次放在标题右侧，与精液来源的状态徽章同一排法
  const seasonBadge = !stageBadge && progress?.season
    ? `<span class="bs-bt-track-title-badge">${escapeHtml(progress.season)}</span>`
    : '';
  const laborPain = Math.max(0, Math.min(10, Number(viewModel.pregnancy?.laborPain) || 0));
  const stageSectionClass = viewModel.pregnancy?.showLaborPainBadge
    ? ` bs-bt-track-section--labor-pain${laborPain >= 9 ? ' is-critical' : ''}`
    : '';
  const stageSectionStyle = viewModel.pregnancy?.showLaborPainBadge
    ? ` style="--bsbt-labor-pain:${laborPain / 10};"`
    : '';
  const progressLabel = currentStage === '第二产程'
    ? `第二产程·第${Math.max(1, Number(viewModel.pregnancy?.laborBirthNumber) || 1)}胎${progress?.phase || viewModel.pregnancy?.laborPhase || '胎体下降'}`
    : currentStage;
  const progressHtml = progress
    ? progress.max === 0
      ? `<div class="bs-bt-track-description-empty">${escapeHtml(progress.emptyLabel || '阶段已完成')}</div>`
      : renderProgressList([{ label: progressLabel, value: progress.value, cap: progress.max, unbounded: progress.unbounded, unit: progress.unit }])
    : '<div class="bs-bt-track-description-empty">本阶段无计时进度</div>';
  const effortHtml = viewModel.pregnancy?.showLaborEffort ? renderLaborEffort(viewModel.pregnancy) : '';
  return `
    <div class="bs-bt-track-section">
      <div class="bs-bt-track-section-title">角色概览</div>
      <div class="bs-bt-track-meta">
        <div class="bs-bt-track-meta-row"><span class="bs-bt-track-meta-label">姓名</span><span class="bs-bt-track-meta-value">${escapeHtml(viewModel.name)}</span></div>
        <div class="bs-bt-track-meta-row"><span class="bs-bt-track-meta-label">种族</span><span class="bs-bt-track-meta-value">${escapeHtml(viewModel.overview.raceLabel)}</span></div>
        <div class="bs-bt-track-meta-row"><span class="bs-bt-track-meta-label">血脉</span><span class="bs-bt-track-meta-value">${escapeHtml(viewModel.overview.bloodlineLabel)}</span></div>
        <div class="bs-bt-track-meta-row"><span class="bs-bt-track-meta-label">年龄</span><span class="bs-bt-track-meta-value">${escapeHtml(viewModel.overview.age ?? '未知')}</span></div>
        ${viewModel.overview.reproEffects?.length ? `<div class="bs-bt-track-meta-row"><span class="bs-bt-track-meta-label">生效中</span><span class="bs-bt-track-meta-value">${escapeHtml(viewModel.overview.reproEffects.join('、'))}</span></div>` : ''}
        ${viewModel.overview.eggQualityLabel ? `<div class="bs-bt-track-meta-row" title="${escapeHtml(viewModel.overview.eggQualityTitle || '')}"><span class="bs-bt-track-meta-label">卵子品质</span><span class="bs-bt-track-meta-value">${escapeHtml(viewModel.overview.eggQualityLabel)}</span></div>` : ''}
        ${(viewModel.overview.transformLines || []).map(([label, value]) => `<div class="bs-bt-track-meta-row"><span class="bs-bt-track-meta-label">${escapeHtml(label)}</span><span class="bs-bt-track-meta-value">${escapeHtml(value)}</span></div>`).join('')}
        ${!hasBellyCloseup(viewModel) && viewModel.overview.bodySizeLabel ? `<div class="bs-bt-track-meta-row"><span class="bs-bt-track-meta-label">体型</span><span class="bs-bt-track-meta-value">${escapeHtml(viewModel.overview.bodySizeLabel)}${viewModel.overview.altFormBodySizeLabel ? `（变化态 ${escapeHtml(viewModel.overview.altFormBodySizeLabel)}）` : ''}</span></div>` : ''}
      </div>
    </div>
    <div class="bs-bt-track-section bs-bt-track-stage-progress${stageSectionClass}"${stageSectionStyle}>
      ${seasonBadge
        ? `<div class="bs-bt-track-section-title bs-bt-track-section-title--split"><span class="bs-bt-track-title-left">${renderTrackTitle('阶段')}</span>${seasonBadge}</div>`
        : `<div class="bs-bt-track-section-title">${renderTrackTitle('阶段', stageBadge)}</div>`}
      ${progressHtml}
      ${(viewModel.overview.transformProgress || []).length ? renderProgressList(viewModel.overview.transformProgress) : ''}
      ${effortHtml}
    </div>
    <div class="bs-bt-track-section">
      <div class="bs-bt-track-section-title bs-bt-track-section-title--with-pies">状态值${renderDrugPies(viewModel.overview.drugPies)}</div>
      <div class="bs-bt-track-progress-list">${renderProgressList(viewModel.overview.stats)}</div>
      ${viewModel.overview.symptomBadges?.length ? `
      <div class="bs-bt-symptom-bar">
        <span class="bs-bt-symptom-bar-label">症状</span>
        ${renderSymptomBadges(viewModel.overview.symptomBadges)}
      </div>` : ''}
    </div>
    <div class="bs-bt-track-section">
      <div class="bs-bt-track-section-title">代谢需求</div>
      ${renderMetabolismSummary(viewModel.overview.metabolismSummary)}
    </div>
    ${viewModel.overview.pouchHtml || ''}
    ${viewModel.futaSireHtml || ''}
    <div class="bs-bt-action-row">
      <button type="button" class="menu_button" data-character-full-state="${escapeHtml(viewModel.name)}">变量</button>
    </div>
  `;
}

/** 这个角色有没有孕体特写可看：人形（或半人形）而且设定没关 */
function hasBellyCloseup(viewModel) {
  return bellyCloseupEnabled && viewModel?.pregnancy?.closeup?.drawable !== false;
}

/** 描述页最上面的孕体特写（身体侧面像素画）。非人形、或设定里关掉时不放 */
function renderBellyCloseupSection(viewModel) {
  if (!hasBellyCloseup(viewModel)) return '';
  const overview = viewModel.overview || {};
  // 体型标在画面角落；身材、孕期变化、孕肚大小改看像素画（文字只留给模型）
  // 左侧一支量尺（画在画布里）标出身体的高度，旁边的数字是体型等级；有变化态时提示里写
  const value = viewModel.pregnancy?.closeup?.bodySizeValue;
  const hint = [overview.bodySizeLabel ? `体型 ${overview.bodySizeLabel}` : '', overview.altFormBodySizeLabel ? `变化态 ${overview.altFormBodySizeLabel}` : ''].filter(Boolean).join('；');
  const label = Number.isFinite(value) ? `<span class="bs-bt-belly-label" title="${escapeHtml(hint)}">${escapeHtml(formatFixedDisplay(value, 1))}</span>` : '';
  return `<div class="bs-bt-track-section bs-bt-belly-section"><div class="bs-bt-belly" data-belly-host><div class="bs-bt-belly-slot" data-belly-slot></div>${label}</div></div>`;
}

function renderBodySummarySection(rows) {
  if (!Array.isArray(rows) || rows.length === 0) return '';
  return `<div class="bs-bt-track-section bs-bt-body-summary-section" data-body-summary>
    <div class="bs-bt-track-section-title">体格与体态</div>
    <div class="bs-bt-track-meta">${rows.map(([label, value]) => `<div class="bs-bt-track-meta-row"><span class="bs-bt-track-meta-label">${escapeHtml(label)}</span><span class="bs-bt-track-meta-value">${escapeHtml(value)}</span></div>`).join('')}</div>
  </div>`;
}

function renderTrackDescription(viewModel) {
  const normalBlocks = Array.isArray(viewModel.description?.normalBlocks) ? viewModel.description.normalBlocks : [];
  return `
    ${renderBellyCloseupSection(viewModel)}
    ${renderBodySummarySection(viewModel.pregnancy?.bodySummaryRows)}
    ${renderWardrobeDescriptionSection(viewModel)}
    ${renderDescriptionGroup('基本描述', normalBlocks)}
  `;
}

/**
 * 精液来源统一使用占比环；单一来源也画完整一圈，不再退回精子卡片。
 *
 * 画的是「残留量占总量的比例」，这正是引擎里的 share 项：受精判定时每个来源的
 * 命中率会乘上自己的 share。但 share 不等于最终中奖率——总有效量、同族／异族、
 * 胎生卵生不同还会各自影响难度，所以这里只标占比，不标机率。
 *
 * 不引入新色盘：12 套主题的配色差异太大，固定色系一定会跟某几套打架。
 * 改用同一个 currentColor 的阶梯透明度加分隔缺口，任何主题下都读得出来。
 */
const SPERM_SHARE_STEPS = [1, 0.68, 0.46, 0.32, 0.22, 0.16];

function renderSpermShareChart(sperms, conceptionChance = null, capacity = null, unitLabel = '总残留') {
  const items = (Array.isArray(sperms) ? sperms : [])
    .map((item) => ({
      male: String(item?.male || '未知'),
      raceLabel: formatRaceLabel(item?.race, item?.derivedType),
      detail: String(item?.detail || ''),
      value: Math.max(0, Number(item?.value) || 0),
    }))
    .filter((item) => item.value > 0)
    .sort((a, b) => b.value - a.value);
  if (items.length === 0) return '';

  const total = items.reduce((sum, item) => sum + item.value, 0);
  if (total <= 0) return '';

  const radius = 30;
  const circumference = 2 * Math.PI * radius;
  // 分隔缺口固定 2 单位；缺口总长不能吃掉整圈，来源多时按比例缩小
  const gap = Math.min(2, circumference / (items.length * 6));
  const drawable = circumference - gap * items.length;
  let offset = 0;
  const segments = items.map((item, index) => {
    const length = (item.value / total) * drawable;
    const dash = `${length.toFixed(2)} ${(circumference - length).toFixed(2)}`;
    const seg = `<circle cx="40" cy="40" r="${radius}" fill="none" stroke="currentColor"
      stroke-width="14" stroke-opacity="${SPERM_SHARE_STEPS[index % SPERM_SHARE_STEPS.length]}"
      stroke-dasharray="${dash}" stroke-dashoffset="${(-offset).toFixed(2)}" />`;
    offset += length + gap;
    return seg;
  }).join('');

  const legend = items.map((item, index) => `
    <div class="bs-bt-sperm-share__row">
      <span class="bs-bt-sperm-share__swatch" style="opacity:${SPERM_SHARE_STEPS[index % SPERM_SHARE_STEPS.length]}"></span>
      <span class="bs-bt-sperm-share__identity">
        <span class="bs-bt-sperm-share__name">${escapeHtml(item.male)}</span>
        <span class="bs-bt-sperm-share__race">${escapeHtml(item.raceLabel)}</span>
        ${item.detail ? `<span class="bs-bt-sperm-share__detail">${escapeHtml(item.detail)}</span>` : ''}
      </span>
      <span class="bs-bt-sperm-share__val">${Math.round(item.value)}</span>
    </div>
  `).join('');
  const chance = Number(conceptionChance);
  const chanceHtml = conceptionChance !== null && conceptionChance !== undefined && Number.isFinite(chance)
    ? `<div class="bs-bt-sperm-share__chance" title="目前既有卵的单卵24小时静态预览；不预测未来排卵、阶段切换或其他行动">24h受孕率 <strong>${Math.round(Math.max(0, Math.min(1, chance)) * 100)}%</strong></div>`
    : '';

  return `
    <div class="bs-bt-sperm-share">
      <div class="bs-bt-sperm-share__visual">
        <svg class="bs-bt-sperm-share__ring" viewBox="0 0 80 80" role="img" aria-label="精液来源占比">
          <g transform="rotate(-90 40 40)">${segments}</g>
          ${Number(capacity) > 0
    ? `<text x="40" y="39" text-anchor="middle"><tspan class="bs-bt-sperm-share__total">${Math.round(total)}</tspan><tspan class="bs-bt-sperm-share__capacity">/${Math.round(Number(capacity))}</tspan></text>
          <text x="40" y="51" text-anchor="middle" class="bs-bt-sperm-share__unit">${escapeHtml(unitLabel)}</text>`
    : `<text x="40" y="38" text-anchor="middle" class="bs-bt-sperm-share__total">${Math.round(total)}</text>
          <text x="40" y="50" text-anchor="middle" class="bs-bt-sperm-share__unit">${escapeHtml(unitLabel)}</text>`}
        </svg>
        ${chanceHtml}
      </div>
      <div class="bs-bt-sperm-share__legend">${legend}</div>
    </div>
  `;
}

/** 储精囊（1.6.3）：有能力才有；按精方汇总，种族取第一份，另记最早那份是多久以前存的 */
function buildSpermStoreView(profile, nowMinute) {
  const days = getSpermStorageDays(profile);
  if (!(days > 0)) return null;
  const groups = new Map();
  for (const entry of getSpermStoreEntries(profile?.base)) {
    const male = String(entry.male || '未知');
    const group = groups.get(male) || { male, race: entry.race, derivedType: entry.derivedType, value: 0, storedAtMinute: Infinity };
    group.value += Number(entry.value) || 0;
    group.storedAtMinute = Math.min(group.storedAtMinute, Number(entry.storedAtMinute) || 0);
    groups.set(male, group);
  }
  const items = [...groups.values()].sort((a, b) => b.value - a.value)
    .map((group) => ({ ...group, age: describeStoredAge(group.storedAtMinute, nowMinute) }));
  return { days, open: isSpermStoreOpen(profile), capacity: getSpermStoreCapacity(profile), items, total: items.reduce((sum, item) => sum + item.value, 0) };
}

function renderSpermStoreSection(store) {
  if (!store) return '';
  // 每位精方那一列的种族后面接「几天前存的」
  const chart = renderSpermShareChart(store.items.map((item) => ({ ...item, detail: `${item.age}存` })), null, store.capacity, '囊内');
  const help = [
    `约 ${Math.round(store.days * 10) / 10} 天减半，自然排卵时漏出约两成`,
    '收放由她控制：存着的不会受孕，月经、排精也带不走；放回子宫后才会',
    store.open ? '' : '现在宫颈封着，收不进也放不出',
  ].filter(Boolean).join('\n');
  return `
    <div class="bs-bt-track-section">
      <div class="bs-bt-track-section-title bs-bt-track-section-title--split">
        <span class="bs-bt-track-title-left">${renderTrackTitle('储精囊')}${renderTrackHelp(help)}</span>
        ${store.open ? '' : '<span class="bs-bt-track-title-badge">封着</span>'}
      </div>
      ${chart || `<div class="bs-bt-track-card-empty">囊是空的（最多约 ${Math.round(store.capacity)}）</div>`}
    </div>
  `;
}

function renderSpermShareSection(sperms, { badge = '', badgeClass = '', conceptionChance = null, capacity = null, help = '' } = {}) {
  const chart = renderSpermShareChart(sperms, conceptionChance, capacity);
  const emptyText = Number(capacity) > 0 ? `当前无精液残留（最大 ${Math.round(Number(capacity))}）` : '当前无精液残留';
  const statusBadge = String(badge || '').trim()
    ? `<span class="bs-bt-track-title-badge bs-bt-sperm-share__status${badgeClass ? ` ${escapeHtml(badgeClass)}` : ''}">${escapeHtml(badge)}</span>`
    : '';
  return `
    <div class="bs-bt-track-section">
      <div class="bs-bt-track-section-title bs-bt-track-section-title--split">
        <span class="bs-bt-track-title-left">${renderTrackTitle('精液来源')}${renderTrackHelp(help)}</span>
        ${statusBadge}
      </div>
      ${chart || `<div class="bs-bt-track-card-empty">${emptyText}</div>`}
    </div>
  `;
}

/** 供养器官（1.7.0／1.7.2）：结构化键值行，不挤成一整段乱断句；还没长出来就不出现 */
function renderFetusOrganLine(item) {
  const organ = item?.organ;
  if (!organ?.visible) return '';
  const head = `${organ.label}${organ.spot ? `・${organ.spot}` : ''}`;
  const detail = [organ.sharing, ...(organ.tags || [])].filter(Boolean).join('・');
  const text = detail ? `${head}（${detail}）` : head;
  return `<div class="bs-bt-womb-kv"><span class="bs-bt-womb-kv-label">供养</span><span class="bs-bt-womb-kv-value">${escapeHtml(text)}</span></div>`;
}

/** 胎儿卡键值行：左栏固定短标题，右栏自然换行不掉到左侧混在一起 */
function renderWombKv(label, valueHtml) {
  if (!valueHtml) return '';
  return `<div class="bs-bt-womb-kv"><span class="bs-bt-womb-kv-label">${escapeHtml(label)}</span><span class="bs-bt-womb-kv-value">${valueHtml}</span></div>`;
}

/** 胎儿标签列：没有标签就整列不出现，一般妊娠不会多一行空的 */
function renderFetusTagRow(fetus) {
  const labels = Array.isArray(fetus?.tagLabels) ? fetus.tagLabels : [];
  if (labels.length === 0) return '';
  const chips = labels.map((label) => `<span class="bs-bt-fetus-tag">${escapeHtml(label)}</span>`).join('');
  return `<div class="bs-bt-fetus-tags">${chips}</div>`;
}

// ---- 子宫像素图与胎儿详细 ----
// 画布与绘制器跨重绘保留：追踪页每次重绘只把同一张画布换进新的占位，动画不会被打断。
// 追踪的轮询每一两秒就会重绘一次，所以占位要跟画布同尺寸（否则页面高度瞬间缩短、捲动位置被拉回），
// 面板开关、捲动位置、展开的胎儿与胎教、缩图上正在播的亲和特效也都要跨重绘保留。
let wombRenderer = null;
let wombCanvas = null;
let wombTheme = '';
let wombThemeColors = {};
let wombCardsOwner = '';
let wombCardsOpen = false;
const cervixDetailState = { open: false };
// 1.7.5 第五阶段：清单分页（胎儿／营养器官）。null 表示自动：第三产程切到器官；进出第三产程时回到自动
let wombCardsTab = null;
let wombCardsThirdStage = false;
// 外阴分页（1.6.0）：子宫图那一格可以切到外阴正面，两张画布同尺寸
let vulvaCanvas = null;
let vulvaRenderer = null;
const WOMB_TAB_KEY = 'bs-bt-womb-tab';
let wombTab = (() => { try { return globalThis.localStorage?.getItem(WOMB_TAB_KEY) === 'vulva' ? 'vulva' : 'womb'; } catch { return 'womb'; } })();
let wombCardsScrollTop = 0;
let wombThumbEmote = null;
const wombOpenFetuses = new Set();
const wombOpenTalents = new Set();

// 角色间可能复用胎儿编号。只在聊天或角色切换时清空，同一角色刷新保留阅读位置。
function selectWombCardsOwner(owner) {
  if (wombCardsOwner === owner) return;
  // 画布会复用，上一位的事件特写与短暂动画不能跟着换人。
  wombRenderer?.clearCue();
  pendingVulvaCue = '';
  vulvaRenderer?.stop();
  vulvaRenderer = null;
  wombCardsOwner = owner;
  wombCardsOpen = false;
  cervixDetailState.open = false;
  wombCardsTab = null;
  wombCardsScrollTop = 0;
  wombOpenFetuses.clear();
  wombOpenTalents.clear();
  wombThumbEmote = null;
}

const WOMB_SEEN_CUE_KEY = 'bs-bt-womb-seen-cue';
const WOMB_EMOTE_FRAME_MS = 120;
const WOMB_MAGNIFIER_SVG = '<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path fill="currentColor" d="M4 1h5v2H4zM2 3h2v6H2zM9 3h2v6H9zM4 9h5v2H4zM9 9h2v2H9zM11 11h2v2h-2zM13 13h3v3h-3z"/></svg>';
// 子宫／外阴切换钮与胎儿详细钮的像素图示（1.6.0）；放大镜留给之后的放大功能
const WOMB_UTERUS_SVG = '<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path fill="currentColor" d="M1 1h2v1h-2zM13 1h2v1h-2zM0 2h1v1h-1zM3 2h1v1h-1zM12 2h1v1h-1zM15 2h1v1h-1zM0 3h1v1h-1zM4 3h2v1h-2zM10 3h2v1h-2zM15 3h1v1h-1zM1 4h1v1h-1zM6 4h4v1h-4zM14 4h1v1h-1zM4 5h8v1h-8zM3 6h10v1h-10zM3 7h10v1h-10zM4 8h8v1h-8zM4 9h8v1h-8zM5 10h6v1h-6zM6 11h4v1h-4zM7 12h2v1h-2zM6 13h4v1h-4z"/></svg>';
const WOMB_VULVA_SVG = '<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path fill="currentColor" d="M7 1h2v1h-2zM6 2h1v1h-1zM9 2h1v1h-1zM5 3h1v1h-1zM7 3h2v1h-2zM10 3h1v1h-1zM4 4h1v1h-1zM7 4h2v1h-2zM11 4h1v1h-1zM4 5h1v1h-1zM6 5h1v1h-1zM9 5h1v1h-1zM11 5h1v1h-1zM3 6h1v1h-1zM6 6h1v1h-1zM9 6h1v1h-1zM12 6h1v1h-1zM3 7h1v1h-1zM6 7h1v1h-1zM9 7h1v1h-1zM12 7h1v1h-1zM3 8h1v1h-1zM6 8h1v1h-1zM9 8h1v1h-1zM12 8h1v1h-1zM3 9h1v1h-1zM6 9h1v1h-1zM9 9h1v1h-1zM12 9h1v1h-1zM4 10h1v1h-1zM6 10h1v1h-1zM9 10h1v1h-1zM11 10h1v1h-1zM4 11h1v1h-1zM7 11h2v1h-2zM11 11h1v1h-1zM5 12h1v1h-1zM10 12h1v1h-1zM6 13h1v1h-1zM9 13h1v1h-1zM7 14h2v1h-2z"/></svg>';
const WOMB_CARDS_SVG = '<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path fill="currentColor" d="M2 1h10v1h-10zM2 2h1v1h-1zM11 2h1v1h-1zM2 3h1v1h-1zM4 3h4v1h-4zM11 3h1v1h-1zM13 3h2v1h-2zM2 4h1v1h-1zM11 4h1v1h-1zM14 4h1v1h-1zM2 5h1v1h-1zM4 5h6v1h-6zM11 5h1v1h-1zM14 5h1v1h-1zM2 6h1v1h-1zM11 6h1v1h-1zM14 6h1v1h-1zM2 7h1v1h-1zM4 7h4v1h-4zM11 7h1v1h-1zM14 7h1v1h-1zM2 8h1v1h-1zM11 8h1v1h-1zM14 8h1v1h-1zM2 9h10v1h-10zM14 9h1v1h-1zM4 10h1v1h-1zM14 10h1v1h-1zM4 11h11v1h-11z"/></svg>';
const WOMB_REPLAY_SVG = '<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path fill="currentColor" d="M4 2h2v12H4zM6 3h2v10H6zM8 4h2v8H8zM10 5h2v6h-2zM12 7h1v2h-1z"/></svg>';
/**
 * 子宫图下方的阻塞警告用短版并带胎儿编号（与胎儿详细、图上由左到右一致）：
 * 引擎的原文也写进给模型的通知，太长，手机上会换行
 */
function getWombObstructionLabel(obstruction, fetuses) {
  const numberOf = (embryoId) => {
    const index = fetuses.findIndex((fetus) => fetus.embryoId === embryoId);
    return index >= 0 ? `${index + 1}胎` : '';
  };
  const [first, second] = obstruction.embryoIds || [];
  if (obstruction.type === 'shoulder_dystocia') return `${numberOf(first)}肩部卡住`;
  if (obstruction.type === 'twin_lock') return `${numberOf(first)}${numberOf(second)}互锁卡在入口`;
  if (obstruction.type === 'transverse') return `${numberOf(first)}横位无法入盆`;
  if (obstruction.type === 'placenta_previa') return '完全前置堵住宫口，须手术产';
  if (obstruction.type === 'cephalopelvic') return `${numberOf(first)}太大卡在入口，须手术产`;
  return obstruction.message;
}
/** 宫压危机的短版警告：示警那一轮写风险，之后写正在发生的事（伤胎、随时可能早产、下次推进就发动） */
function getWombPressureLabel(risk) {
  const labels = {
    damage: ['宫压过高，会伤到胎儿', '宫压未缓解，胎儿正在受损'],
    preterm: ['宫压过高，有早产风险', '宫压未缓解，随时可能早产'],
    labor: ['宫压过高，产程将发动', '宫压已达临界，即将发动'],
  };
  return (labels[risk.type] || labels.labor)[risk.imminent ? 1 : 0];
}

/** 子宫图下方的警告气泡提示：精简成一句玩家向白话，不露内部动作名 */
function getWombObstructionTip(obstruction) {
  const tips = {
    placenta_previa: '胎盘完全盖住宫口，无法自然产，须剖腹。',
    cephalopelvic: '胎儿过大卡在骨盆入口，无法通过，须剖腹。',
    transverse: '胎儿横位无法入盆，须转胎位或剖腹。',
    twin_lock: '两胎卡在骨盆入口互锁，须转开或剖腹。',
    shoulder_dystocia: '胎肩卡住，须旋转或助产拉出。',
  };
  return tips[obstruction?.type] || String(obstruction?.message || '').split(/[。；\n]/)[0];
}
function getWombPressureTip(risk) {
  const tips = {
    damage: ['宫压偏高，注意休息或安胎。', '宫压持续过高，下次推进可能伤胎。'],
    preterm: ['宫压偏高，注意安胎防早产。', '宫压逼近临界，随时可能早产。'],
    labor: ['宫压偏高，即将发动产程。', '宫压已达临界，下次推进就会发动。'],
  };
  return (tips[risk?.type] || tips.labor)[risk?.imminent ? 1 : 0];
}
/** 子宫图下方的警告：产程阻塞优先，其次是宫压危机；卵胎生缺乳躁动／相残危机另附一条提示 */
function renderWombAlert(data) {
  const { obstruction, pressureRisk } = data.womb;
  const alerts = [];
  if (obstruction) {
    alerts.push(`<div class="bs-bt-womb-alert" role="alert" title="${escapeHtml(getWombObstructionTip(obstruction))}">${escapeHtml(getWombObstructionLabel(obstruction, data.fetuses))}</div>`);
  } else if (pressureRisk) {
    alerts.push(`<div class="bs-bt-womb-alert${pressureRisk.imminent ? ' is-imminent' : ''}" role="alert" title="${escapeHtml(getWombPressureTip(pressureRisk))}">${escapeHtml(getWombPressureLabel(pressureRisk))}</div>`);
  }
  if (data.broodCrisis) {
    alerts.push('<div class="bs-bt-womb-alert is-imminent" role="alert" title="有幼体缺乳见底，持续未缓解可能引发同胎相残，请尽快照料。">腹中幼体缺乳躁动，留意照料</div>');
  }
  return alerts.join('');
}

const WOMB_CUE_LABELS = Object.freeze({
  insert: '插入', insertCondom: '戴套插入', ejaculate: '射精', ejaculateCondom: '射在套里', condomBreak: '套子破裂', condomOverflow: '套子撑爆', ovulation: '排卵', fertilization: '受精', surrogacy: '代孕植入',
  chimera: '嵌合融合', rebirth: '胎内回归', implantation: '着床', implantationFailed: '着床失败', rupture: '破水',
  gestationLeak: '宫口流液', bloodyShow: '见红', afterbirthExit: '产后组织排出',
});

function getStageProgressRatio(profile) {
  const progress = getStageProgress(profile);
  const max = Number(progress?.max) || 0;
  return max > 0 ? Math.max(0, Math.min(1, (Number(progress.value) || 0) / max)) : 0;
}

/** 胎位只留一个短词：头位、臀位、横位、斜位 */
function getPresentationWord(angle) {
  const value = ((Number(angle) || 0) % 360 + 360) % 360;
  if (value <= 15 || value >= 345) return '头位';
  if (value >= 165 && value <= 195) return '臀位';
  if ((value >= 75 && value <= 105) || (value >= 255 && value <= 285)) return '横位';
  return '斜位';
}

/** 胎父认定：与实际父方不同时反白标出；滑鼠停留显示最近一笔认定纪录 */
function renderPaternityClaimLine(item) {
  const claimed = String(item?.selectedFather || '').trim();
  if (!claimed) return '';
  const latest = Array.isArray(item?.paternityClaims) ? item.paternityClaims.at(-1) : null;
  const mismatch = claimed !== String(item?.fathers || '').trim();
  const title = latest?.content ? ` title="${escapeHtml(`${latest.time ? `${latest.time}：` : ''}${latest.content}`)}"` : '';
  return `<div class="bs-bt-womb-kv"${title}><span class="bs-bt-womb-kv-label">认定</span><span class="bs-bt-womb-kv-value"><span class="bs-bt-claim${mismatch ? ' is-mismatch' : ''}">${escapeHtml(claimed)}</span></span></div>`;
}

/**
 * 胎儿卡的父方：单一父方才有按钮（嵌合胎的合并种族对不回单一个人）。
 * 已建档的精方开他的单页；路人开精方表单，带入这胎保存的父方快照；已注册卵方（扶她、百合）不放按钮。
 */
function renderFetusSireAction(item) {
  const fathers = listGeneticFathers(item);
  const name = fathers.length === 1 ? fathers[0] : '';
  // 胎内回归的「父方」是回到子宫里的那个人，不是精液提供者
  if (!name || name === '未知' || !item?.embryoId || (Array.isArray(item?.tags) && item.tags.includes('rebirth'))) return '';
  const ctx = getContextSafe();
  const chatState = ctx ? getChatState(ctx, getSettings(ctx)) : null;
  if (!chatState || Object.prototype.hasOwnProperty.call(chatState.characters || {}, name)) return '';
  const registered = Boolean(getSireRecord(chatState, name));
  return ` <button type="button" class="bs-bt-womb-sire" data-fetus-sire="${escapeHtml(name)}" data-fetus-embryo="${escapeHtml(String(item.embryoId))}">${registered ? '精方' : '建档'}</button>`;
}

/**
 * 衍生遗传一行：以中间为 0 的双向小条，左父右母；正被拉向另一边时标箭头。
 * 停留看两边拉力与照目前速度几天越线。
 */
function renderFetusDerivedInheritanceLine(view) {
  if (!view) return '';
  const threshold = DERIVED_INHERITANCE_THRESHOLD;
  const progress = Math.max(-100, Math.min(100, Number(view.currentProgress) || 0));
  // 某一方没有衍生类型时，往那边越线就是孩子不遗传衍生：直接写结果，不写「偏母方／偏父方」
  const sideType = (sign) => (sign > 0 ? view.motherDerivedType : view.fatherDerivedType);
  const sideLabel = (sign) => (sideType(sign) ? `偏${sign > 0 ? '母' : '父'}方「${sideType(sign)}」` : '偏向不遗传');
  const outcomeLabel = (sign) => (sideType(sign) ? `出生遗传「${sideType(sign)}」` : '出生不遗传衍生');
  const towardLabel = (sign) => (sideType(sign) ? `${sign > 0 ? '母' : '父'}方「${sideType(sign)}」` : '不遗传');
  const amount = Math.round(Math.abs(progress) * 10) / 10;
  let label;
  if (Math.abs(progress) > threshold) label = `已越线：${outcomeLabel(Math.sign(progress))}`;
  else if (progress === 0) label = '未定';
  else label = `${sideLabel(Math.sign(progress))} ${amount}／${threshold}`;
  const flipping = view.direction !== 0 && progress !== 0 && Math.sign(progress) !== view.direction;
  const toward = view.direction !== 0 ? towardLabel(view.direction) : '';
  const crossed = Math.abs(progress) > threshold && Math.sign(progress) === view.direction;
  const daysText = view.wholeDaysToInherit === null
    ? '两边拉平，暂不移动'
    : crossed
      ? `已越线（${outcomeLabel(view.direction)}）`
      : `约 ${view.wholeDaysToInherit} 天越线（${outcomeLabel(view.direction)}）`;
  const title = [
    `${label}${flipping ? `・↺ 拉向${toward}` : ''}`,
    `拉力 父 ${formatFixedDisplay(view.paternalPull, 2)} ／ 母 ${formatFixedDisplay(view.maternalPull, 2)}`,
    daysText,
  ].join('\n');
  // 一行：「衍生」＋双向条＋短结论，整条共享一个热区；条以中间为 0：左父右母，判定线 ±75 画成刻度
  const fillLeft = progress < 0 ? 50 + (progress / 2) : 50;
  const fillWidth = Math.abs(progress) / 2;
  const brief = progress === 0 ? '未定' : Math.abs(progress) > threshold ? '✓' : String(Math.round(amount));
  return `<div class="bs-bt-womb-kv"><span class="bs-bt-womb-kv-label">衍生</span><span class="bs-bt-womb-kv-value bs-bt-derived-line" title="${escapeHtml(title)}" aria-label="${escapeHtml(`衍生遗传：${label}`)}"><span class="bs-bt-derived-end" aria-hidden="true">${escapeHtml(view.fatherDerivedType || '无')}</span><span class="bs-bt-derived-bar${flipping ? ' is-flipping' : ''}" aria-hidden="true"><span class="bs-bt-derived-fill" style="left:${fillLeft}%;width:${fillWidth}%"></span><span class="bs-bt-derived-mark" style="left:${50 - threshold / 2}%"></span><span class="bs-bt-derived-mark is-center" style="left:50%"></span><span class="bs-bt-derived-mark" style="left:${50 + threshold / 2}%"></span></span><span class="bs-bt-derived-end" aria-hidden="true">${escapeHtml(view.motherDerivedType || '无')}</span><span class="bs-bt-derived-brief">${escapeHtml(brief)}</span></span></div>`;
}

/**
 * 追踪页的胎儿事件时间轴：整堆事件（角色还不知道的那一胎不点名），已并进摘要的部分只给一行。
 * 编号用这次可见胎儿的顺序；已不在的胎儿（吸收、减胎）照写。
 */
function buildFetalEventTimelineView(pregnant) {
  const fetuses = Array.isArray(pregnant?.fetuses) ? pregnant.fetuses : [];
  const visible = fetuses.filter(isFetusKnownToCharacter);
  const events = normalizeFetalEventList(pregnant?.fetalEvents).map((event) => {
    const ids = Array.isArray(event.embryoIds) ? event.embryoIds : [];
    const fluid = FETAL_EVENT_KINDS[event.kind]?.group === 'fluid';
    const target = fluid && event.scope === 'all' ? '羊水池' : event.scope === 'all'
      ? '全部'
      : ids.map((id) => visible.findIndex((fetus) => fetus?.embryoId === id)).map((index) => (index >= 0 ? `胎儿${index + 1}` : '已不在')).join('、');
    const effects = Object.values(event.effects || {});
    const fluidMl = effects.reduce((sum, effect) =>
      sum + (Number.isFinite(effect?.fluidMl) ? effect.fluidMl : 0), 0);
    const health = effects.map((effect) => Number(effect?.health) || 0).filter((value) => value !== 0);
    const affinity = effects.map((effect) => Number(effect?.affinity) || 0).filter((value) => value !== 0);
    const signed = (value) => `${value > 0 ? '+' : ''}${formatFixedDisplay(value, 1)}`;
    // 生殖处置：同一颗蛋的多个卵黄数值相同，只写一次
    const care = FETAL_EVENT_KINDS[event.kind]?.group === 'organ'
      ? [...new Set([...Object.values(event.organs || {}).map((value) => value * 100), ...effects.map((effect) => effect?.amnion), event.cervix].map(Number).filter(Boolean))] : [];
    // 胚前期全有或全无：不是扣血，是逐胎判死活
    const lostCount = effects.filter((effect) => effect?.lost === true).length;
    const effectText = event.allOrNone ? `全有或全无：${lostCount} 胎停止发育，${Math.max(0, ids.length - lostCount)} 胎未受影响` : [
      health.length ? `健康 ${health.map(signed).join('／')}` : '',
      affinity.length ? `亲和 ${affinity.map(signed).join('／')}` : '',
      fluid && fluidMl ? (fluidMl > 0 ? '羊水增多' : '羊水减少') : '',
      care.length ? care.map(signed).join('／') : '',
      Number(event.pressure) > 0 ? `宫压 +${formatFixedDisplay(event.pressure, 0)}` : '',
    ].filter(Boolean).join('，');
    return {
      key: `${event.sequence ?? ''}:${event.time}:${event.kind}`,
      time: event.time,
      kind: event.kind,
      group: FETAL_EVENT_KINDS[event.kind]?.group || 'harm',
      label: describeFetalEventKind(event.kind),
      target: target || '胎儿',
      content: event.content,
      pin: event.pin === true,
      counted: event.counted !== false,
      effectText,
    };
  });
  return { events, earlier: describeFetalEventSummary(pregnant?.fetalEventSummary) };
}

/** 钉选标记：⌖（定位符号，单色，不会画成 emoji），颜色跟着主题走 */
const PIN_BADGE_HTML = '<span class="bs-bt-pin-mark" title="钉选：每轮都送给追踪模型" aria-label="钉选">⌖</span>';

/** 时间轴节点的图例：形状与 style.css 的 .bs-bt-timeline-key 同一套，不靠颜色区分 */
function renderTimelineLegend(keys) {
  return `<div class="bs-bt-timeline-legend" aria-hidden="true">${keys.map(([key, label]) => `<span class="bs-bt-timeline-legend-item"><span class="bs-bt-timeline-key ${key}"></span>${escapeHtml(label)}</span>`).join('')}</div>`;
}

const FETAL_EVENT_LEGEND = Object.freeze([['is-harm', '伤害'], ['is-care', '照料'], ['is-bonding', '亲近'], ['is-estrangement', '疏离']]);
const COGNITION_LEGEND = Object.freeze([['is-method-perception', '感知'], ['is-method-guess', '猜测'], ['is-method-informed', '告知'], ['is-method-test', '检测'], ['is-method-prenatal', '诊察'], ['is-method-experience', '经历']]);

function renderFetalEventTimeline(view) {
  const events = Array.isArray(view?.events) ? view.events : [];
  if (events.length === 0 && !view?.earlier) return '';
  const groupLabels = { harm: '伤害', care: '照料', affinity: '亲和', fluid: '羊水', organ: '器官', system: '纪录' };
  return `<div class="bs-bt-track-section"><div class="bs-bt-track-section-title">胎儿事件</div>
    ${view.earlier ? `<div class="bs-bt-track-description-empty">${escapeHtml(view.earlier)}</div>` : ''}
    ${renderTimelineLegend(events.some(item => item.group === 'fluid') ? [...FETAL_EVENT_LEGEND, ['is-fluid', '羊水']] : FETAL_EVENT_LEGEND)}
    <div class="bs-bt-cognition-timeline" tabindex="0" role="region" aria-label="胎儿事件时间轴">
      <ol class="bs-bt-cognition-timeline-list">
        ${events.map((item) => `<li class="bs-bt-cognition-timeline-stop bs-bt-fetal-event is-${escapeHtml(item.group)}${item.group === 'affinity' ? ` is-${escapeHtml(item.kind)}` : ''}${item.counted ? '' : ' is-uncounted'}">
          <details class="bs-bt-track-card bs-bt-cognition-entry" data-timeline-entry="${escapeHtml(item.key)}">
            <summary class="bs-bt-track-card-title"><span>${item.pin ? PIN_BADGE_HTML : ''}${escapeHtml(item.time)} · ${escapeHtml(item.label)} · ${escapeHtml(item.target)}</span></summary>
            <div class="bs-bt-track-card-note">${escapeHtml(item.content)}</div>
            <div class="bs-bt-track-card-note bs-bt-fetal-event-effect">${item.counted ? escapeHtml(item.effectText || groupLabels[item.group] || '') : item.group === 'fluid' ? '羊水量未变，只留纪录' : item.group === 'system' ? '只改性别，健康与孕程不变' : `${escapeHtml(groupLabels[item.group] || '')}：当天同类已计，只留纪录`}</div>
          </details>
        </li>`).join('')}
      </ol>
    </div>
  </div>`;
}

/** 耐受提示：总值与四个分项（越小越耐疏忽与伤害） */
function describeFetalHarmBreakdown(breakdown) {
  if (!Number.isFinite(breakdown?.factor)) return '';
  const fmt = (value) => `×${formatFixedDisplay(value, 2)}`;
  const nucleus = breakdown.nucleus < 1 ? '雄核' : breakdown.nucleus > 1 ? '雌核' : '一般';
  return `耐受：${describeFetalResilience(breakdown.factor) || '一般'}（疏忽与伤害 ${fmt(breakdown.factor)}＝体质 ${fmt(breakdown.maternal)}・精子品质 ${fmt(breakdown.quality)}・胎儿族 ${fmt(breakdown.species)}・核型${nucleus} ${fmt(breakdown.nucleus)}）`;
}

/** 缩图下方的健康小条：外层加大触发热区，一般胎只留一行健康，偏强／偏脆或有守护才补一行 */
function renderFetusHealthMeter(item) {
  if (item?.pendingImplantation) return '';
  const ratio = getFetalHealthRatio(item);
  const tier = getFetalHealthTier(item);
  const score = formatFixedDisplay(Number(item?.health) || 0, 1);
  const factor = Number(item?.harmBreakdown?.factor);
  const resilienceWord = Number.isFinite(factor) ? describeFetalResilience(factor) : '';
  const resilience = Number.isFinite(factor) && resilienceWord && resilienceWord !== '一般'
    ? `胎儿韧性 ${resilienceWord}（受伤 ×${formatFixedDisplay(factor, 2)}）`
    : '';
  const title = [
    `健康 ${score}／100（${tier.label}）${item?.healthWarned ? '・危急警告中' : ''}`,
    resilience,
    item?.guardedBy ? `父方守护：${item.guardedBy}（每小时 +2%）` : '',
  ].filter(Boolean).join('\n');
  return `<span class="bs-bt-fetal-health-hit" title="${escapeHtml(title)}"><span class="bs-bt-fetal-health is-${escapeHtml(tier.key)}${item?.healthWarned ? ' is-warned' : ''}" role="img" aria-label="${escapeHtml(`健康：${tier.label}`)}"><span class="bs-bt-fetal-health-fill" style="width:${Math.round(ratio * 100)}%"></span></span></span>`;
}

/** 每胎一个可折叠的段落：标题列（缩图、胎重、编号、性别、胎位）常驻，其余展开才看；胎教再折一层。先露胎的缩图换上醒目外框 */
function renderWombFetusCard(item, index, data) {
  const layout = data.womb;
  const drawn = layout.fetuses.find((fetus) => fetus.embryoId === item.embryoId);
  const inner = layout.fetuses.flatMap((fetus) => fetus.inner).find((fetus) => fetus.embryoId === item.embryoId);
  const ownAge = Math.max(0, (Number(data.effectivePregnantDays) || 0) - Math.max(0, Number(item?.conceivedAtDays) || 0));
  const sprite = drawn?.sprite || inner?.sprite || getFetusSpriteSpec(item, ownAge);
  // 胚前期（自身孕龄 5 周内）性腺还没分化，性别先不显示，进孕早期才看得到
  const gender = ownAge < PREGNANCY_STAGE_DAYS.胚前期 ? '未分化' : String(getDisclosedFetusSex(item) || '').trim() || '无';
  const talents = Array.isArray(item?.talents) ? item.talents : [];
  const id = String(item.embryoId);
  // 百合妊娠（1.6.5）：fathers 是另一位母亲
  const summary = [`${item?.ovumFusion ? '另一位母亲 ' : ''}${item?.fathers || '未知'}`, formatRaceLabel(item?.fatherRace, item?.fatherDerivedType)].join(' · ');
  const sireAction = renderFetusSireAction(item);
  const maxRow = Math.max(0, ...(data.fetuses || []).map((f) => (Number.isInteger(f?.wombRow) ? f.wombRow : 0)));
  const rowName = row => maxRow >= 2 ? `第${row + 1}排` : row ? '后排' : '前排';
  const inPassage = Number.isInteger(item.wombRow) && item.descentStage >= 0 && item.descentStage != null;
  const rowBadge = inPassage ? (item.descentStage > 0 ? '产道' : '入口 H') : item.wombRow > 0 ? rowName(item.wombRow) : '';
  const rowTip = inPassage ? `来自${rowName(item.wombRow)}，已投影到子宫图` : '位于后排，宫腔只画前排';
  const crossRowChip = item.sharedRows?.length
    ? `${item?.organ?.kind === 'yolk' ? '同壳' : '同囊'}跨排→${item.sharedRows.map(rowName).join('、')}`
    : '';
  const eggCount = !item?.pendingImplantation ? Math.max(0, Math.round(Number(item?.companionEggCount) || 0)) : 0;
  const parentLabel = item?.ovumFusion ? '母方' : '父方';
  const parentText = [item?.fathers || '未知', formatRaceLabel(item?.fatherRace, item?.fatherDerivedType)].filter(Boolean).join(' · ');
  const statusChips = [];
  if (item?.sizeLabel || item?.growthLabel || item?.supplyLabel) {
    statusChips.push({ text: `份量 ${item?.sizeLabel || '适中'}`, warn: false });
  }
  if (item?.growthLabel) statusChips.push({ text: item.growthLabel, warn: true });
  // 1.7.5 第五阶段：靠子宫乳的胎，供乳已写在「供乳」行，不再重复一枚标签
  if (item?.supplyLabel && !isMilkFed(item, data)) statusChips.push({ text: item.supplyLabel, warn: true });
  if (eggCount > 0) statusChips.push({ text: `伴生卵 ${eggCount} 枚`, warn: false });
  if (crossRowChip) statusChips.push({ text: crossRowChip, warn: false });
  const thermalPhase = typeof eggApi.getThermalPhase === 'function' ? eggApi.getThermalPhase(item, ownAge) : null;
  if (thermalPhase && THERMAL_PHASE_LABELS[thermalPhase]) {
    statusChips.push({ text: THERMAL_PHASE_LABELS[thermalPhase], warn: thermalPhase === 'during' });
  }
  const statusRow = statusChips.length > 0
    ? `<div class="bs-bt-fetus-tags bs-bt-womb-status-chips">${statusChips.map((chip) => `<span class="bs-bt-fetus-tag${chip.warn ? ' is-warn' : ''}">${escapeHtml(chip.text)}</span>`).join('')}</div>`
    : '';
  return `<details class="bs-bt-womb-card" data-womb-fetus="${escapeHtml(id)}"${wombOpenFetuses.has(id) ? ' open' : ''}>
      <summary>
        <span class="bs-bt-womb-thumb-col">
          <canvas class="bs-bt-womb-thumb${item?.isPresenting ? ' is-presenting' : ''}" width="32" height="32" data-sprite-type="${escapeHtml(sprite.type)}" data-sprite-stage="${sprite.stage}"${sprite.mirror ? ' data-sprite-mirror' : ''}${sprite.posterior ? ' data-sprite-posterior' : ''} data-angle="${Number(item?.tendencyAngle) || 0}" data-affinity="${Number(item?.affinity) || 0}" role="button" tabindex="0" aria-label="${escapeHtml(`看胎儿 ${index + 1}${item?.isPresenting ? '（先露）' : ''}的亲和`)}"${item?.isPresenting ? ' title="先露"' : ''}></canvas>
          <span class="bs-bt-womb-weight" title="胎重倍率">${escapeHtml(formatFixedDisplay(item?.weight, 2))}×</span>
          ${renderFetusHealthMeter(item)}
        </span>
        <strong class="bs-bt-womb-card-title">胎儿${index + 1}<canvas class="bs-bt-womb-gender" width="8" height="8" data-womb-gender="${escapeHtml(gender)}" role="img" aria-label="${escapeHtml(`性别：${gender}`)}"></canvas>${escapeHtml(getPresentationWord(item?.tendencyAngle))}${rowBadge ? `<span class="bs-bt-womb-row-badge" title="${escapeHtml(rowTip)}">${escapeHtml(rowBadge)}</span>` : ''}</strong>
      </summary>
      <div class="bs-bt-womb-card-body">
        ${renderWombKv(parentLabel, `${escapeHtml(parentText)}${sireAction}`)}
        ${renderPaternityClaimLine(item)}
        ${renderWombKv('血脉', escapeHtml(formatBloodlineLabel(item?.race, item?.bloodline, item?.bloodlineSource) || '未知'))}
        ${renderFetusDerivedInheritanceLine(item?.derivedInheritance)}
        ${describeBackSide(item) ? renderWombKv('胎位', escapeHtml(describeBackSide(item))) : ''}
        ${renderFetusOrganLine(item)}
        ${renderFetusGestationRows(item, data)}
        ${item?.provider ? renderWombKv('卵源', escapeHtml(item.provider)) : ''}
        ${statusRow}
        ${renderFetusTagRow(item)}
        ${talents.length > 0 ? `<details class="bs-bt-womb-talents" data-womb-talents="${escapeHtml(id)}"${wombOpenTalents.has(id) ? ' open' : ''}><summary>胎教（${talents.length}）</summary><span class="bs-bt-womb-card-line">${escapeHtml(talents.map((talent) => { const level = Number(talent.level) || 0; return `${talent.name}(${level > 0 ? '+' : ''}${level})`; }).join('、'))}</span></details>` : ''}
      </div>
    </details>`;
}

/** 子宫图两支量尺中间的数字：产道那支是鞘的级数，子宫那支是精液容量；插入中另在产道下方写这次的体型契合 */
function renderSheathGauge(data) {
  if (!Number.isFinite(data?.sheathValue) || !data?.womb?.tract) return '';
  const { womb, tract } = data.womb;
  // 两支量尺都画在画布里（uterus_render.js 的 drawGauges），数字放在量尺中间的空位；画布放大 2 倍
  const at = (x, y) => `left:calc(50% - 96px + ${Math.round(x * 2)}px);top:${Math.round(y * 2)}px;`;
  const gauge = getUterusGaugeColumns(data.womb);
  // 提示只说鞘有多大、偏深偏浅，不写算式
  const hint = `鞘的大小：${formatFixedDisplay(data.sheathValue, 1)} 级${data.sheathLabel?.value ? `，${data.sheathLabel.value}` : ''}`;
  const sheath = `<span class="bs-bt-womb-label" title="${escapeHtml(hint)}" style="${at(gauge.sheath + 0.5, tract.canalTop + (tract.canalBottom - tract.canalTop) / 2)}">${escapeHtml(formatFixedDisplay(data.sheathValue, 1))}</span>`;
  // 上面那支标子宫本身：现在装得下多少精液（随体型、周期与孕程变）
  const capacity = Number.isFinite(data.womb.semenCapacity) ? `<span class="bs-bt-womb-label" title="精液容量" style="${at(gauge.womb + 0.5, womb.top + (womb.bottom - womb.top) / 2)}">${escapeHtml(String(Math.round(data.womb.semenCapacity)))}</span>` : '';
  const fit = data.fitLabel ? `<span class="bs-bt-womb-label bs-bt-womb-fit" style="${at(gauge.sheath + 0.5, tract.canalBottom + 4)}">${escapeHtml(data.fitLabel)}</span>` : '';
  return sheath + capacity + fit;
}

/** 子宫／外阴切换钮（右上角）：显示的是「切过去会看到什么」 */
/** 生殖器细节（系统页，预设关）：关着时没有外阴分页 */
function isGenitalDetailOn() {
  const ctx = getContextSafe();
  return Boolean(ctx && getSettings(ctx)?.genitalDetail === true);
}

function renderWombTabToggle() {
  if (!isGenitalDetailOn()) return '';
  const toVulva = wombTab !== 'vulva';
  const label = toVulva ? '切换到外阴正面' : '切换到子宫剖面';
  return `<button type="button" class="bs-bt-womb-tab" data-womb-tab aria-pressed="${!toVulva}" aria-label="${label}" title="${label}">${toVulva ? WOMB_VULVA_SVG : WOMB_UTERUS_SVG}</button>`;
}

function renderWombSection(data, badge) {
  const cards = data.showPregnantFields ? data.fetuses : [];
  const cue = data.visualCue;
  // 1.7.5 第五阶段：营养器官分页（第三产程胎儿都生完后仍有逐件排出可看）
  const organHtml = data.showPregnantFields || data.thirdStage ? renderOrganTab(data) : '';
  if (Boolean(data.thirdStage) !== wombCardsThirdStage) {
    wombCardsThirdStage = Boolean(data.thirdStage);
    wombCardsTab = null;
  }
  const activeTab = pickWombCardsTab(data, wombCardsTab);
  const hasList = cards.length > 0 || organHtml !== '';
  const toggle = hasList
    ? `<button type="button" class="bs-bt-womb-cards-toggle" data-womb-cards-toggle aria-controls="bs-bt-womb-cards" aria-expanded="${wombCardsOpen}" aria-label="查看胎儿与营养器官" title="胎儿与营养器官">${WOMB_CARDS_SVG}</button>`
    : '';
  const replay = cue?.type && WOMB_CUE_LABELS[cue.type]
    ? `<button type="button" class="bs-bt-womb-replay" data-womb-replay="${escapeHtml(cue.type)}" aria-label="${escapeHtml(`重播最近的特写：${WOMB_CUE_LABELS[cue.type]}`)}" title="${escapeHtml(`重播：${WOMB_CUE_LABELS[cue.type]}`)}">${WOMB_REPLAY_SVG}</button>`
    : '';
  const rows = new Map();
  for (const item of cards) {
    if (!Number.isInteger(item.wombRow)) continue;
    const key = item.descentStage != null && item.descentStage >= 0 ? '入口／产道' : item.wombRow;
    rows.set(key, (rows.get(key) || 0) + 1);
  }
  const rowCounts = [...rows.keys()].filter(Number.isInteger).sort((a,b) => a - b)
    .map(row => `${row ? `第${row + 1}排` : '前排'} ${rows.get(row)}`);
  if (rows.has('入口／产道')) rowCounts.push(`入口／产道 ${rows.get('入口／产道')}`);
  const cardsTitle = rowCounts.length && !(rows.size === 1 && rows.has(0)) ? `胎儿详细（${rowCounts.join('、')}）` : '胎儿详细';
  const fetusPane = cards.length > 0
    ? `<h3>${escapeHtml(cardsTitle)}</h3>${cards.map((item, index) => renderWombFetusCard(item, index, data)).join('')}`
    : '<p class="bs-bt-womb-cards-empty">腹中没有可见的胎儿</p>';
  const organPane = organHtml || '<p class="bs-bt-womb-cards-empty">还看不出营养器官</p>';
  const pane = (key, html) => `<div class="bs-bt-womb-cards-pane" role="tabpanel" id="bs-bt-womb-tabpanel-${key}" aria-labelledby="bs-bt-womb-tab-${key}" data-womb-cards-pane="${key}"${activeTab === key ? '' : ' hidden'}>${html}</div>`;
  const panel = hasList
    ? `<section id="bs-bt-womb-cards" class="bs-bt-womb-cards" role="region" aria-label="胎儿与营养器官"${wombCardsOpen ? '' : ' hidden'}>${renderWombCardsTabs(activeTab, { fetuses: cards.length, organs: buildOrganEntries(data).length })}${pane('fetuses', fetusPane)}${pane('organs', organPane)}</section>`
    : '';
  return `<div class="bs-bt-track-section bs-bt-womb-section">
      ${(Array.isArray(badge) ? badge.length > 0 : Boolean(badge)) ? `<div class="bs-bt-track-section-title">${renderTrackTitle('子宫', badge)}</div>` : ''}
      <div class="bs-bt-womb${wombTab === 'vulva' && isGenitalDetailOn() ? ' is-vulva' : ''}" data-womb-host><div class="bs-bt-womb-slot" data-womb-slot></div>${renderSheathGauge(data)}${toggle}${replay}${renderWombTabToggle()}${panel}</div>
      ${renderWombAlert(data)}
    </div>`;
}

function readSeenWombCues() {
  try {
    const parsed = JSON.parse(globalThis.localStorage?.getItem(WOMB_SEEN_CUE_KEY) || '{}');
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function markWombCueSeen(key, seq) {
  try {
    const seen = readSeenWombCues();
    seen[key] = seq;
    globalThis.localStorage?.setItem(WOMB_SEEN_CUE_KEY, JSON.stringify(seen));
  } catch {
    // 无痕模式或储存被封锁时，最多就是事件会重播
  }
}

/** 切换清单分页：只换显示，不重绘；记下使用者的选择（进出第三产程时回到自动） */
function setWombCardsTab(host, key) {
  if (key !== 'fetuses' && key !== 'organs') return;
  wombCardsTab = key;
  host.querySelectorAll('[data-womb-cards-tab]').forEach((tab) => {
    const on = tab.dataset.wombCardsTab === key;
    tab.setAttribute('aria-selected', String(on));
    tab.tabIndex = on ? 0 : -1;
  });
  host.querySelectorAll('[data-womb-cards-pane]').forEach((pane) => { pane.hidden = pane.dataset.wombCardsPane !== key; });
}

function setWombCardsOpen(host, open) {
  wombCardsOpen = open;
  const panel = host.querySelector('#bs-bt-womb-cards');
  const toggle = host.querySelector('[data-womb-cards-toggle]');
  if (panel) panel.hidden = !open;
  toggle?.setAttribute('aria-expanded', String(open));
}

/** 当下主题的萤幕、文字与边框色，子宫图的配色从这里调出来（深浅模式各自取） */
function readWombThemeColors(themeName, realistic = false) {
  const root = document.getElementById('bs-biotracker-settings');
  const style = root ? getComputedStyle(root) : null;
  const read = (name) => String(style?.getPropertyValue(name) || '').trim();
  return { name: String(themeName || 'retro'), screen: read('--bsbt-lcd-bg'), text: read('--bsbt-lcd-text'), border: read('--bsbt-border-color'), realistic: Boolean(realistic) };
}

function drawWombThumb(node, emote = null) {
  const sprite = {
    type: node.dataset.spriteType,
    stage: Number(node.dataset.spriteStage) || 0,
    mirror: node.hasAttribute('data-sprite-mirror'),
    posterior: node.hasAttribute('data-sprite-posterior'),
  };
  drawFetusThumb(node, sprite, Number(node.dataset.angle) || 0, wombThemeColors, emote);
}

/**
 * 胎儿详细的缩图上播亲和特效。追踪页每一两秒会重绘，缩图会被换掉，
 * 所以每一帧都重新找当下那张缩图来画，播完再画回原样
 */
function playWombThumbEmote(embryoId, affinity) {
  const current = { embryoId: String(embryoId), band: getAffinityBand(affinity), start: performance.now() };
  wombThumbEmote = current;
  const step = () => {
    if (wombThumbEmote !== current) return;
    const node = document.querySelector(`[data-womb-fetus="${CSS.escape(current.embryoId)}"] canvas.bs-bt-womb-thumb`);
    const t = (performance.now() - current.start) / EMOTE_MS;
    if (t >= 1) {
      wombThumbEmote = null;
      if (node) drawWombThumb(node);
      return;
    }
    if (node) drawWombThumb(node, { band: current.band, t });
    setTimeout(step, WOMB_EMOTE_FRAME_MS);
  };
  step();
}

/** 孕体特写要的各项需求（占上限的比例由 belly_state 换算）；代谢免疫与衍生类型免除的项目给 null */
function getBellyNeeds(profile = {}) {
  if (profile?.immune?.metabolism) return { hunger: null, sleep: null, excretion: null, milk: null, odor: null };
  const exempt = new Set(profile?.base?.derivedType ? getDerivedTypeMetabolismExemptions(profile.base.derivedType) : []);
  const pregnant = profile?.pregnant || {};
  const read = (key) => (exempt.has(key) ? null : (({ value, cap }) => ({ value, cap }))(normalizeMetabolismNeed(key, profile.metabolism, pregnant.blockage, pregnant.acceleration, pregnant.boons)));
  return { hunger: read('hunger'), sleep: read('sleep'), excretion: read('excretion'), milk: read('milk'), odor: read('odor') };
}

// ---- 孕体特写 ----
const BELLY_FRAME_MS = 120;
/** 设定页的「孕体特写」开关（预设开）；载入与储存设定时更新 */
let bellyCloseupEnabled = true;
let bellyCanvas = null;
let bellyContext = null;
let bellyEngine = null;        // { layout, painter, animator }，资料载入后才有
let bellyEnginePromise = null;
let bellyTimer = 0;
let bellyState = null;
// 这次插入的体型契合（子宫图那份）：抽送顶不顶得到宫颈口、会不会惊动胎儿看它
let bellyFit = null;
let bellyAnimated = true;
let bellyPaletteKey = '';
/**
 * 量尺数字的颜色：用画布的刻度色；刻度色和画布底色太接近时（对比不到 4.5），
 * 往白或黑（哪边离底色远就往哪边）调到看得清楚为止。色相仍是刻度那个颜色。
 */
function getGaugeLabelColor(tick, background) {
  const parse = (hex) => (/^#[0-9a-f]{6}$/i.test(String(hex || '')) ? [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16)) : null);
  const fg = parse(tick);
  const bg = parse(background);
  if (!fg || !bg) return tick || '';
  const luminance = (rgb) => rgb.map((v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }).reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
  const contrast = (a, b) => (Math.max(luminance(a), luminance(b)) + 0.05) / (Math.min(luminance(a), luminance(b)) + 0.05);
  const toward = luminance(bg) < 0.5 ? 255 : 0;
  let color = fg;
  for (let step = 1; step <= 10 && contrast(color, bg) < 4.5; step += 1) color = fg.map((v) => Math.round(v + (toward - v) * step / 10));
  return `#${color.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

let bellyPalette = null;
// 刻度与背景的颜色（小端 RGBA 的整数，直接和像素比）
let bellyTick = 0;
let bellyBackground = 0;
const hexToPixel = (hex) => (/^#[0-9a-f]{6}$/i.test(String(hex || '')) ? ((255 << 24) | (parseInt(hex.slice(5, 7), 16) << 16) | (parseInt(hex.slice(3, 5), 16) << 8) | parseInt(hex.slice(1, 3), 16)) >>> 0 : 0);
const bellyReducedMotion = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };

/** 第一次要画特写时才抓资料档与手修的修正点（不拖慢插件载入） */
function loadBellyEngine() {
  bellyEnginePromise ||= (async () => {
    const data = await loadBellyData(new URL('./assets/belly/closeup-data.bin', import.meta.url).href);
    let patches = [];
    try {
      const response = await fetch(new URL('./assets/belly/closeup-patches.json', import.meta.url).href);
      if (response.ok) patches = (await response.json()).patches || [];
    } catch { /* 没有修正点就不套 */ }
    const layout = createBellyLayout(data, { patches });
    const painter = createBellyPainter(layout);
    bellyEngine = { layout, painter, animator: createBellyAnimator(layout, painter) };
    return bellyEngine;
  })().catch((error) => { bellyEnginePromise = null; throw error; });
  return bellyEnginePromise;
}

function drawBellyFrame(still) {
  if (!bellyEngine || !bellyCanvas || !bellyContext) return;
  const frame = bellyEngine.animator.tick(performance.now(), { still });
  // 身体贴底、上方是空的：画布只取身体所在的那几列（取景高度），不留上面的空白；空腹～早孕再轻收腰段比例
  const scene = bellyEngine.animator.scene;
  const rawRows = Math.max(1, Math.min(frame.height, scene.layers.view.h));
  const top = frame.height - rawRows;
  const rawBytes = new Uint8ClampedArray(frame.pixels.buffer.slice(top * frame.width * 4, frame.height * frame.width * 4));
  const offsetY = scene.layers.offsetY - top;
  const fig = scene.rest?.fig;
  const grid = bellyEngine.layout.grid;
  const navelRow = fig?.navel ? (fig.navel[1] - grid.y0) / grid.step + offsetY : null;
  const compacted = compactBellyWaistRows(rawBytes, frame.width, rawRows, {
    ubRow: scene.rows ? scene.rows.ubRow + offsetY : null,
    hipRow: scene.rows ? scene.rows.hipRow + offsetY : null,
    navelRow,
    bulk: fig?.bulk || 0,
  });
  const rows = compacted.rows;
  const bytes = compacted.bytes;
  if (bellyCanvas.height !== rows || bellyCanvas.width !== frame.width) { bellyCanvas.width = frame.width; bellyCanvas.height = rows; bellyCanvas.style.aspectRatio = `${frame.width} / ${rows}`; }
  // 右边一排刻度（与子宫图同款：每 8 格一道，长短相间）、左边一支量尺；只画在背景上，身体盖得到的地方不画
  if (bellyTick) {
    const view = new Uint32Array(bytes.buffer);
    const background = view[0] === bellyBackground ? bellyBackground : null;
    if (background !== null) {
      // 左侧的量尺：一条直线加上下两端的横杠，中间留一段空给数字
      const gap = [Math.floor(rows / 2) - 7, Math.floor(rows / 2) + 6];
      for (let y = 2; y < rows - 2; y += 1) {
        const cap = y === 2 || y === rows - 3;
        if (!cap && y >= gap[0] && y <= gap[1]) continue;
        for (let x = cap ? 2 : 4; x <= (cap ? 6 : 4); x += 1) { const at = y * frame.width + x; if (view[at] === background) view[at] = bellyTick; }
      }
      for (let k = 0; k * 8 + 5 < rows; k += 1) {
        const y = rows - 5 - k * 8;
        const length = k % 2 ? 2 : 4;
        for (let d = 0; d < length; d += 1) {
          const at = y * frame.width + frame.width - 3 - d;
          if (view[at] === background) view[at] = bellyTick;
        }
      }
    }
  }
  // 水墨主题：与子宫图同一套笔触处理
  if (bellyPalette?.brush) applyBellyInkBrush(bytes, frame.width, rows, bellyPalette.brush);
  bellyContext.putImageData(new ImageData(bytes, frame.width, rows), 0, 0);
}

/** 平时每 120 毫秒一帧，胸部晃动时缩短到 40 毫秒，避免跳过回弹峰值。 */
function runBellyLoop() {
  if (bellyTimer) clearTimeout(bellyTimer);
  bellyTimer = 0;
  if (!bellyEngine || !bellyCanvas?.isConnected) return;
  const moving = bellyAnimated && !bellyReducedMotion.matches && document.visibilityState === 'visible';
  drawBellyFrame(!moving && !bellyEngine.animator.busy());
  if (moving || bellyEngine.animator.busy()) {
    const delay = bellyEngine.animator.chestMoving?.() ? 40 : BELLY_FRAME_MS;
    bellyTimer = setTimeout(runBellyLoop, delay);
  }
}
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') runBellyLoop(); });

/** 画面事件（假宫缩、插入…）在特写上要演的动作 */
function playBellyCue(cue) {
  const type = cue?.type;
  const action = getBellyCueAction(type);
  if (!action || !bellyEngine || !bellyState) return false;
  const options = { ...(action.options || {}) };
  if (action.pair) {
    // 事件记了是哪两胎就照着演（动手的在前）；旧事件没记、或那两胎已经不会动时，从能动的胎里随机挑两胎
    const named = resolveBellyCuePair(cue, bellyState.fetuses);
    if (named) Object.assign(options, named);
    // 自己挑的时候不挑孕中孕的内胎（它只碰得到自己的宿主，要事件指名才演）
    const movable = (bellyState.fetuses || []).map((fetus, index) => (fetus.canMove === false || Number.isInteger(fetus.host) ? -1 : index)).filter((index) => index >= 0);
    if (!named) {
      if (movable.length < 2) return false;
      const first = Math.floor(Math.random() * movable.length);
      const second = (first + 1 + Math.floor(Math.random() * (movable.length - 1))) % movable.length;
      [options.actor, options.target] = [movable[first], movable[second]];
    }
  }
  if (action.trigger === 'thrust') options.reach = getBellyThrustReach(bellyFit);
  const done = bellyEngine.animator.trigger(action.trigger, { ...options, now: performance.now() });
  runBellyLoop();
  return done;
}

/** 追踪页重绘后，把特写画布换进同尺寸占位并套上当下的状态 */
function mountBellyView(ctx, content, viewModel) {
  const host = content.querySelector('[data-belly-host]');
  if (!host) return;
  const settings = getSettings(ctx);
  bellyAnimated = settings.wombAnimation !== false;
  // 特写的胎位与前壁胎盘照子宫图的位置（同一份 computeUterusLayout）；180 族表面材质与 13 衍生极性光晕依主题模式换算
  const closeup = viewModel.pregnancy?.closeup;
  const keepOriginalColors = settings.keepOriginalColors === true;
  const themeColors = readWombThemeColors(settings.theme, keepOriginalColors);
  const wombPalette = getUterusPalette(themeColors);
  const colors = viewModel.pregnancy?.displayColors || {};
  const surface = closeup
    ? buildBellySurfaceConfig({
      race: closeup.race,
      bloodline: closeup.bloodline,
      tie: closeup.tie,
      derivedType: closeup.derivedType,
      flux: closeup.flux,
      customSkin: colors.skinColor || null,
      theme: themeColors.name,
      wombWall: wombPalette.wall,
      realistic: keepOriginalColors,
    })
    : null;
  bellyState = buildBellyCloseupState(closeup ? { ...closeup, surface, womb: viewModel.pregnancy?.womb || null } : null);
  bellyFit = viewModel.pregnancy?.womb?.penetrationFit || null;
  if (!bellyState) return;
  if (!bellyCanvas) {
    bellyCanvas = document.createElement('canvas');
    bellyCanvas.className = 'bs-bt-belly-canvas';
    bellyCanvas.setAttribute('role', 'img');
    bellyCanvas.width = 136;
    bellyCanvas.height = 99;
    bellyContext = bellyCanvas.getContext('2d');
    // 按住画面（滑鼠或手指）时浮现孕前的身体，放开就收起来
    const hold = (shown) => () => { bellyEngine?.animator.showGhost(shown); runBellyLoop(); };
    bellyCanvas.addEventListener('pointerdown', hold(true));
    for (const type of ['pointerup', 'pointerleave', 'pointercancel']) bellyCanvas.addEventListener(type, hold(false));
    bellyCanvas.addEventListener('contextmenu', (event) => event.preventDefault());
  }
  bellyCanvas.setAttribute('aria-label', `${viewModel.name}的身体特写`);
  const slot = host.querySelector('[data-belly-slot]');
  if (slot) slot.replaceWith(bellyCanvas);
  else host.prepend(bellyCanvas);
  // 色表跟着主题：单色、半彩（照子宫图的专属配色）或全彩（写实肤色），分类见 belly_render.js 的 BELLY_THEME_MODES
  const effectiveSkin = surface?.skin || colors.skinColor || null;
  const paletteKey = JSON.stringify([themeColors, effectiveSkin, colors.nippleColor || null]);
  if (paletteKey !== bellyPaletteKey) { bellyPaletteKey = paletteKey; bellyPalette = createBellyThemePalette(wombPalette, { theme: themeColors.name, realistic: keepOriginalColors, skin: effectiveSkin, nipple: colors.nippleColor || null }); document.getElementById('bs-biotracker-settings')?.style.setProperty('--bsbt-gauge-color', getGaugeLabelColor(wombPalette.tick, wombPalette.bg)); bellyTick = hexToPixel(wombPalette.tick); bellyBackground = hexToPixel(bellyPalette.bg); }
  const state = bellyState;
  loadBellyEngine().then((engine) => {
    if (state !== bellyState) return;   // 等资料的时候页面又重绘过
    engine.animator.setState(state, bellyPalette);
    runBellyLoop();
    // 画面事件：特写在描述页，与子宫图不同页，所以自己记播到第几号；换到描述页时还没演过的才演
    const cue = viewModel.pregnancy?.visualCue;
    if (cue?.seq && getBellyCueAction(cue.type)) {
      const key = `belly::${getChatKey(ctx)}::${viewModel.name}`;
      if (!(Number(readSeenWombCues()[key]) >= cue.seq)) {
        markWombCueSeen(key, cue.seq);
        if (!bellyReducedMotion.matches) playBellyCue(cue);
      }
    }
  }).catch((error) => {
    console.warn('[BS BioTracker] 孕体特写载入失败', error);
    host.classList.add('is-failed');
  });
}

/**
 * 外观页实时像素预览：严格复用 buildBellyCloseupState、createBellyAnimator 与既有画布绘制管线，
 * 传入 closeup.body 上的 physique、frame、muscle、build、hip、bust（叠加孕期/产后增量、不改写基准）。
 */
function renderBellyFrameToCanvas(engine, animator, canvas, context, palette, tickColor, bgColor) {
  if (!engine || !animator || !canvas || !context) return;
  const frame = animator.tick(performance.now(), { still: true });
  const scene = animator.scene;
  const rawRows = Math.max(1, Math.min(frame.height, scene.layers.view.h));
  const top = frame.height - rawRows;
  const rawBytes = new Uint8ClampedArray(frame.pixels.buffer.slice(top * frame.width * 4, frame.height * frame.width * 4));
  const offsetY = scene.layers.offsetY - top;
  const fig = scene.rest?.fig;
  const grid = engine.layout.grid;
  const navelRow = fig?.navel ? (fig.navel[1] - grid.y0) / grid.step + offsetY : null;
  const compacted = compactBellyWaistRows(rawBytes, frame.width, rawRows, {
    ubRow: scene.rows ? scene.rows.ubRow + offsetY : null,
    hipRow: scene.rows ? scene.rows.hipRow + offsetY : null,
    navelRow,
    bulk: fig?.bulk || 0,
  });
  const rows = compacted.rows;
  const bytes = compacted.bytes;
  if (canvas.height !== rows || canvas.width !== frame.width) {
    canvas.width = frame.width;
    canvas.height = rows;
    canvas.style.aspectRatio = `${frame.width} / ${rows}`;
  }
  if (tickColor) {
    const view = new Uint32Array(bytes.buffer);
    const background = view[0] === bgColor ? bgColor : null;
    if (background !== null) {
      const gap = [Math.floor(rows / 2) - 7, Math.floor(rows / 2) + 6];
      for (let y = 2; y < rows - 2; y += 1) {
        const cap = y === 2 || y === rows - 3;
        if (!cap && y >= gap[0] && y <= gap[1]) continue;
        for (let x = cap ? 2 : 4; x <= (cap ? 6 : 4); x += 1) { const at = y * frame.width + x; if (view[at] === background) view[at] = tickColor; }
      }
      for (let k = 0; k * 8 + 5 < rows; k += 1) {
        const y = rows - 5 - k * 8;
        const length = k % 2 ? 2 : 4;
        for (let d = 0; d < length; d += 1) {
          const at = y * frame.width + frame.width - 3 - d;
          if (view[at] === background) view[at] = tickColor;
        }
      }
    }
  }
  if (palette?.brush) applyBellyInkBrush(bytes, frame.width, rows, palette.brush);
  context.putImageData(new ImageData(bytes, frame.width, rows), 0, 0);
}

function mountAppearanceBellyPreview(ctx, host, name, closeupInput, displayColors = {}) {
  if (!host) return;
  const settings = getSettings(ctx);
  const keepOriginalColors = settings.keepOriginalColors === true;
  const themeColors = readWombThemeColors(settings.theme, keepOriginalColors);
  const wombPalette = getUterusPalette(themeColors);
  const surface = closeupInput
    ? buildBellySurfaceConfig({
      race: closeupInput.race,
      bloodline: closeupInput.bloodline,
      tie: closeupInput.tie,
      derivedType: closeupInput.derivedType,
      flux: closeupInput.flux,
      customSkin: displayColors.skinColor || null,
      theme: themeColors.name,
      wombWall: wombPalette.wall,
      realistic: keepOriginalColors,
    })
    : null;
  appearancePreviewState = buildBellyCloseupState(closeupInput ? { ...closeupInput, surface, womb: closeupInput.womb || null } : null);
  if (!appearancePreviewState) {
    host.innerHTML = '<div class="bs-bt-track-description-empty">非人形体态暂无像素预览</div>';
    return;
  }
  if (!appearancePreviewCanvas) {
    appearancePreviewCanvas = document.createElement('canvas');
    appearancePreviewCanvas.className = 'bs-bt-belly-canvas';
    appearancePreviewCanvas.setAttribute('role', 'img');
    appearancePreviewCanvas.width = 136;
    appearancePreviewCanvas.height = 99;
    appearancePreviewContext = appearancePreviewCanvas.getContext('2d');
  }
  appearancePreviewCanvas.setAttribute('aria-label', `${name}的外观实时预览`);
  const slot = host.querySelector('[data-appearance-belly-slot]');
  if (slot) slot.replaceWith(appearancePreviewCanvas);
  else if (!host.contains(appearancePreviewCanvas)) host.prepend(appearancePreviewCanvas);
  const effectiveSkin = surface?.skin || displayColors.skinColor || null;
  const paletteKey = JSON.stringify([themeColors, effectiveSkin, displayColors.nippleColor || null]);
  if (paletteKey !== appearancePreviewPaletteKey) {
    appearancePreviewPaletteKey = paletteKey;
    appearancePreviewPalette = createBellyThemePalette(wombPalette, {
      theme: themeColors.name,
      realistic: keepOriginalColors,
      skin: effectiveSkin,
      nipple: displayColors.nippleColor || null,
    });
    appearancePreviewTick = hexToPixel(wombPalette.tick);
    appearancePreviewBg = hexToPixel(appearancePreviewPalette.bg);
  }
  const state = appearancePreviewState;
  loadBellyEngine().then((engine) => {
    if (state !== appearancePreviewState) return;
    if (!appearancePreviewAnimator) appearancePreviewAnimator = createBellyAnimator(engine.layout, engine.painter);
    appearancePreviewAnimator.setState(state, appearancePreviewPalette);
    renderBellyFrameToCanvas(engine, appearancePreviewAnimator, appearancePreviewCanvas, appearancePreviewContext, appearancePreviewPalette, appearancePreviewTick, appearancePreviewBg);
  }).catch((error) => {
    console.warn('[BS BioTracker] 外观预览载入失败', error);
    host.classList.add('is-failed');
  });
}

let pendingVulvaCue = '';
// 子宫剖面借外阴图的画法画卵巢造型与通道纹理（1.6.0）：另开一个不显示的绘图器，配色跟主题
let wombArtRenderer = null;
let wombArtTheme = '';
let wombArt = null;

function vulvaThemeFor(themeColors) {
  const womb = getUterusPalette(themeColors);
  return buildVulvaTheme(womb, { theme: themeColors.name, modes: BELLY_THEME_MODES, tint: halfTint(womb.wall), rampThemes: VULVA_RAMP_THEMES, realistic: Boolean(themeColors?.realistic) });
}

/** 种族外观的颜色照主题换：单色主题卵巢用肉色、不叠色；半彩打色光；全彩或开启保留原色照种族 */
function themeWombAppearance(layout, themeColors) {
  const appearance = layout?.appearance;
  if (!appearance) return layout;
  const mode = themeColors?.realistic ? 'full' : (BELLY_THEME_MODES[themeColors.name] || 'half');
  const recolor = (color) => (color ? vulvaThemeFor(themeColors).recolor({ skin: color }).skin : null);
  return {
    ...layout,
    appearance: {
      ...appearance,
      // 单色主题：有造型的卵巢也用主题的肉色（不然会退回预览的预设色，晶核、流核这类会带出别的色相）
      ovaryColor: mode === 'mono' ? (appearance.ovary !== 'compact' ? vulvaThemeFor(themeColors).palette.wall : null) : recolor(appearance.ovaryColor),
      overlay: mode === 'mono' ? null : recolor(appearance.overlay),
      light: mode === 'mono' ? null : recolor(appearance.light),
    },
  };
}

function getWombArt(themeColors) {
  const key = JSON.stringify(themeColors);
  if (wombArt && wombArtTheme === key) return wombArt;
  if (!wombArtRenderer) wombArtRenderer = createVulvaRenderer(Object.assign(document.createElement('canvas'), { width: 96, height: 120 }), { reducedMotion: true });
  wombArtRenderer.setPalette(vulvaThemeFor(themeColors).palette);
  wombArtTheme = key;
  const sprites = new Map();
  wombArt = {
    // 同样的卵巢每格都要贴，照造型、方向、热度（十段）与颜色快取
    ovarySprite(shape, side, heat, color) {
      const id = `${shape}|${side}|${Math.round((Number(heat) || 0) * 10)}|${color || ''}`;
      if (!sprites.has(id)) sprites.set(id, wombArtRenderer.ovarySprite(shape, side, Math.round((Number(heat) || 0) * 10) / 10, color));
      return sprites.get(id);
    },
    texture: (...args) => wombArtRenderer.texture(...args),
  };
  return wombArt;
}
// 单色主题里用深到浅一条色带的（同孕体特写）
const VULVA_RAMP_THEMES = new Set(['ink', 'constructivism']);
// 子宫图的视觉提示 → 外阴正面的动画：插入播剑鞘契合（含双穴），射精与套子的事件播射精脉冲
const VULVA_CUE_PLAYS = Object.freeze({ insert: 'combine', insertCondom: 'combine', deflower: 'deflower', ejaculate: 'sword-pulse', ejaculateCondom: 'sword-pulse', condomBreak: 'sword-pulse', condomOverflow: 'sword-pulse' });

function playVulvaCue(type) {
  const kind = VULVA_CUE_PLAYS[type];
  if (kind && vulvaRenderer && wombTab === 'vulva') vulvaRenderer.play(kind);
}

// 一次性的流出（1.6.0）：破水、超容量溢出、拔出后流出。播的这段时间流出状态先换成它，
// 中途重绘也不会被「一直滴」的状态盖掉；时间到了回到照状态算的那种
const VULVA_FLOW_ONCE_MS = Object.freeze({ rupture: 2800, spill: 2300, withdrawal: 4300, 'anal-fit': 5800 });
let vulvaFlowOnce = null;
// 每个角色上一次看到的插入状态：spent → idle 就是刚拔出来
const vulvaLastPenetration = new Map();

function queueVulvaFlow(key, flow) {
  vulvaFlowOnce = { key, flow, until: Date.now() + (VULVA_FLOW_ONCE_MS[flow] || 2400), played: false };
}

/** 照这一轮的事件与插入状态的变化，决定要不要播一次性的流出 */
function noteVulvaFlowEvents(key, viewModel, cueType) {
  const base = viewModel.pregnancy.vulvaPenetration || {};
  const last = vulvaLastPenetration.get(key);
  vulvaLastPenetration.set(key, base);
  const womb = viewModel.pregnancy.womb || {};
  if (cueType === 'rupture') queueVulvaFlow(key, 'rupture');
  else if (['ejaculate', 'condomBreak', 'condomOverflow'].includes(cueType) && womb.semenOverflow > 0) queueVulvaFlow(key, 'spill');
  else if (last?.state === 'spent' && base.state === 'idle') queueVulvaFlow(key, 'withdrawal');
  // 肛门那一格拔出：肛门撑开再回缩、留下殘精
  else if (last?.anal === 'spent' && base.anal === 'idle') queueVulvaFlow(key, 'anal-fit');
}

/**
 * 外阴分页：切到外阴时把外阴画布换进子宫画布的位置，照角色状态设参数；切回子宫就换回来。
 * 画法全在 vulva_render.js（由预览页汇出），这里只管换画布与参数。
 */
function mountVulvaView(ctx, host, viewModel, animated) {
  if (wombTab !== 'vulva' || getSettings(ctx)?.genitalDetail !== true) {
    pendingVulvaCue = '';
    vulvaRenderer?.stop();
    if (vulvaCanvas?.isConnected && wombCanvas) vulvaCanvas.replaceWith(wombCanvas);
    return;
  }
  if (!vulvaCanvas) {
    vulvaCanvas = Object.assign(document.createElement('canvas'), { width: 96, height: 120 });
    vulvaCanvas.className = 'bs-bt-womb-canvas bs-bt-vulva-canvas';
    vulvaCanvas.setAttribute('role', 'img');
  }
  if (!vulvaRenderer) vulvaRenderer = createVulvaRenderer(vulvaCanvas, { reducedMotion: !animated });
  vulvaRenderer.setReducedMotion(!animated);
  if (wombCanvas?.isConnected) wombCanvas.replaceWith(vulvaCanvas);
  else if (!vulvaCanvas.isConnected) host.prepend(vulvaCanvas);
  try {
    const chatState = getChatState(ctx, getSettings(ctx));
    // 配色跟主题走：与子宫图、孕体特写同一套（全彩、半彩、单色）
    const wombForVulva = getUterusPalette(wombThemeColors);
    const theme = buildVulvaTheme(wombForVulva, {
      theme: wombThemeColors.name, modes: BELLY_THEME_MODES, tint: halfTint(wombForVulva.wall), rampThemes: VULVA_RAMP_THEMES, realistic: Boolean(wombThemeColors?.realistic),
    });
    vulvaRenderer.setPalette(theme.palette);
    vulvaRenderer.setLiquids(theme.liquids || {});
    vulvaRenderer.setPostProcess(theme.brush ? (context) => {
      const image = context.getImageData(0, 0, context.canvas.width, context.canvas.height);
      applyBellyInkBrush(image.data, image.width, image.height, theme.brush);
      context.putImageData(image, 0, 0);
    } : null);
    const params = buildVulvaParams(chatState, viewModel.name, undefined, { womb: viewModel.pregnancy.womb });
    const key = `${getChatKey(ctx)}::${viewModel.name}`;
    const once = vulvaFlowOnce?.key === key && Date.now() < vulvaFlowOnce.until ? vulvaFlowOnce : null;
    if (once && once.flow !== 'anal-fit') params.flow = once.flow;
    vulvaRenderer.setState(theme.recolor(params));
    if (once && !once.played) {
      once.played = true;
      // 拔出后流出接在剑鞘契合（拔出）后面；其余直接播
      vulvaRenderer.play(once.flow === 'withdrawal' ? 'combine' : once.flow === 'anal-fit' ? 'anal-fit' : 'flow');
    }
    vulvaCanvas.setAttribute('aria-label', `${viewModel.name}的外阴正面像素图`);
  } catch (error) {
    console.warn('[BioTracker] vulva view failed', error);
  }
  vulvaRenderer.start();
  if (pendingVulvaCue) { playVulvaCue(pendingVulvaCue); pendingVulvaCue = ''; }
}

/** 追踪页重绘后，把子宫画布换进同尺寸占位、画胎儿缩图与性别图标，并在有新事件时播一次特写 */
function mountWombView(ctx, content, viewModel) {
  const host = content.querySelector('[data-womb-host]');
  if (!host) return;
  const settings = getSettings(ctx);
  const themeColors = readWombThemeColors(settings.theme, settings.keepOriginalColors === true);
  const theme = JSON.stringify(themeColors);
  const animated = settings.wombAnimation !== false;
  syncStaticMotionClass(animated);
  if (!wombCanvas) {
    wombCanvas = document.createElement('canvas');
    wombCanvas.className = 'bs-bt-womb-canvas';
    wombCanvas.setAttribute('role', 'img');
  }
  const slot = host.querySelector('[data-womb-slot]');
  if (slot) slot.replaceWith(wombCanvas);
  else host.prepend(wombCanvas);
  if (!wombRenderer) {
    wombRenderer = createUterusRenderer(wombCanvas, { theme: themeColors, animated });
    wombTheme = theme;
    wombThemeColors = themeColors;
  } else {
    if (theme !== wombTheme) {
      wombRenderer.setTheme(themeColors);
      wombTheme = theme;
      wombThemeColors = themeColors;
    }
    wombRenderer.setAnimated(animated);
  }
  // 量尺旁的数字用子宫图的刻度色（各主题的画布底色不同，照介面文字色会看不到）
  { const womb = getUterusPalette(themeColors); document.getElementById('bs-biotracker-settings')?.style.setProperty('--bsbt-gauge-color', getGaugeLabelColor(womb.tick, womb.bg)); }
  const layout = viewModel.pregnancy.womb;
  wombCanvas.setAttribute('aria-label', layout.summary);
  wombRenderer.setArt(getWombArt(themeColors));
  wombRenderer.setLayout(themeWombAppearance(layout, themeColors));
  mountCervixDetail(host, layout, wombRenderer, () => setWombCardsOpen(host, false), cervixDetailState);

  const cue = viewModel.pregnancy.visualCue;
  const cueKey = `${getChatKey(ctx)}::${viewModel.name}`;
  let freshCue = '';
  if (cue?.seq) {
    if (!(Number(readSeenWombCues()[cueKey]) >= cue.seq)) {
      markWombCueSeen(cueKey, cue.seq);
      // 1.7.5：白名单演出参数（哪个池、什么液、多少）一起交给特写，分囊破水才不会演错池
      wombRenderer.playCue(cue.type, { ...(cue.payload || {}) });
      pendingVulvaCue = cue.type;
      freshCue = cue.type;
    }
  }
  noteVulvaFlowEvents(cueKey, viewModel, freshCue);
  host.querySelector('[data-womb-replay]')?.addEventListener('click', (event) => {
    const cueType = String(event.currentTarget.dataset.wombReplay || '');
    const payload = cue?.type === cueType ? (cue.payload || {}) : {};
    wombRenderer?.playCue(cueType, { ...payload, userRequested: true });
    playVulvaCue(cueType);
  });
  mountVulvaView(ctx, host, viewModel, animated);
  const switchTab = () => {
    wombTab = wombTab === 'vulva' ? 'womb' : 'vulva';
    try { globalThis.localStorage?.setItem(WOMB_TAB_KEY, wombTab); } catch { /* 无痕模式记不住也没关系 */ }
    const button = host.querySelector('[data-womb-tab]');
    if (button) button.outerHTML = renderWombTabToggle();
    host.classList.toggle('is-vulva', wombTab === 'vulva');
    mountVulvaView(ctx, host, viewModel, animated);
    host.querySelector('[data-womb-tab]')?.addEventListener('click', switchTab);
    host.querySelector('[data-womb-tab]')?.focus();
  };
  host.querySelector('[data-womb-tab]')?.addEventListener('click', switchTab);

  host.querySelectorAll('canvas[data-sprite-type]').forEach((node) => {
    drawWombThumb(node);
    // 点缩图只播特效，不连带展开或收起这一胎
    const play = (event) => {
      event.preventDefault();
      event.stopPropagation();
      playWombThumbEmote(node.closest('[data-womb-fetus]')?.dataset.wombFetus, Number(node.dataset.affinity) || 0);
    };
    node.addEventListener('click', play);
    node.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') play(event);
    });
  });
  host.querySelectorAll('canvas[data-womb-gender]').forEach((node) => drawGenderIcon(node, node.dataset.wombGender));
  host.querySelector('[data-womb-cards-toggle]')?.addEventListener('click', () => setWombCardsOpen(host, !wombCardsOpen));
  const tabs = [...host.querySelectorAll('[data-womb-cards-tab]')];
  tabs.forEach((tab, index) => {
    tab.addEventListener('click', () => setWombCardsTab(host, tab.dataset.wombCardsTab));
    tab.addEventListener('keydown', (event) => {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      event.preventDefault();
      const next = tabs[(index + (event.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
      setWombCardsTab(host, next.dataset.wombCardsTab);
      next.focus();
    });
  });
  const panel = host.querySelector('#bs-bt-womb-cards');
  if (panel) {
    panel.scrollTop = wombCardsScrollTop;
    panel.addEventListener('scroll', () => { if (panel.isConnected) wombCardsScrollTop = panel.scrollTop; });
    panel.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape') return;
      setWombCardsOpen(host, false);
      host.querySelector('[data-womb-cards-toggle]')?.focus();
    });
  }
  const remember = (set, key) => (event) => {
    if (!event.currentTarget.isConnected) return;
    if (event.currentTarget.open) set.add(key);
    else set.delete(key);
  };
  host.querySelectorAll('[data-womb-fetus]').forEach((node) => node.addEventListener('toggle', remember(wombOpenFetuses, node.dataset.wombFetus)));
  host.querySelectorAll('[data-womb-talents]').forEach((node) => node.addEventListener('toggle', remember(wombOpenTalents, node.dataset.wombTalents)));
}

// 只在进入妊娠页时移动内层滚动区，轮询刷新不打断阅读；连同子宫图下方的阻塞／宫压警语一并露全。
function revealWombOnEntry(resizing = false) {
  requestAnimationFrame(() => {
    const viewport = document.getElementById('bs-bt-viewport');
    const host = viewport?.querySelector('#bs-bt-view-track-char.is-active [data-womb-host]');
    if (!host?.offsetHeight) return;
    const area = viewport.getBoundingClientRect();
    const box = host.getBoundingClientRect();
    if (resizing && (box.top < area.top || box.top >= area.bottom)) return;
    const section = host.closest('.bs-bt-womb-section');
    const alerts = section
      ? [...section.querySelectorAll('.bs-bt-womb-alert')].filter((node) => node.offsetHeight > 0)
      : [];
    const targetBottom = alerts.reduce(
      (max, node) => Math.max(max, node.getBoundingClientRect().bottom),
      box.bottom,
    );
    const scale = area.height / viewport.offsetHeight || 1;
    const topMargin = 6 * scale;
    const bottomMargin = (alerts.length ? 10 : 6) * scale;
    const needDown = targetBottom - (area.bottom - bottomMargin);
    const needUp = box.top - (area.top + topMargin);
    const delta = needDown > 0
      ? needDown
      : needUp < 0
        ? Math.max(needUp, needDown)
        : 0;
    if (Math.abs(delta) < 0.5) return;
    const step = delta > 0 ? Math.ceil(delta / scale) : Math.floor(delta / scale);
    if (step) viewport.scrollTop += step;
  });
}

function renderTrackPregnancy(viewModel) {
  const data = viewModel.pregnancy;
  const gestationModifier = data.gestationModifier || {};
  const hasFertilizedEmbryo = Boolean(data.hasFertilizedEmbryo);
  const hasPendingImplantation = Boolean(data.hasPendingImplantation);
  const thirdPhase = data.thirdStage
    ? (data.womb?.gestationView?.afterbirth?.length ? '产后组织排出' : '产后观察')
    : '';
  const fertilityBadge = data.showPregnantFields
    ? '已怀孕'
    : (Number(data.eggs) > 0 || Number(data.fertilizationDays) > 0 || hasFertilizedEmbryo)
      ? '危险期'
      : '安全期';
  // 孕龄看有效孕日（阶段、胎儿外形都按它算）；妊娠速度不是 1 时实际经过天数会不同，另外并列
  const gestationalDays = Number(data.effectivePregnantDays) || 0;
  const elapsedDays = Number(data.pregnantDays) || 0;
  const pregnantDaysBadge = data.showPregnantFields
    ? `孕龄 ${formatOneBasedDay(gestationalDays)}d${Math.floor(elapsedDays) !== Math.floor(gestationalDays) ? `（实际 ${formatOneBasedDay(elapsedDays)}d）` : ''}`
    : '';
  const amnionDurability = Math.max(0, Math.min(100, Number(data.amnionDurability) || 0));
  const pregnantDescriptionOptions = data.showLaborFields && data.amnionDurability !== null && data.amnionDurability !== undefined
    ? {
      sectionClass: 'bs-bt-track-section--amnion',
      sectionStyle: `--bsbt-amnion-ratio:${amnionDurability / 100};`,
    }
    : {};
  const hasGestationModifier = Boolean(
    String(gestationModifier.name || '').trim()
    || String(gestationModifier.description || '').trim()
    || gestationModifier.targetDays > 0
    || Math.abs(Number(gestationModifier.multiplier ?? 1) - 1) > 0.000001,
  );
  return `
    ${renderWombSection(data, [
      thirdPhase ? '第三产程' : pregnantDaysBadge,
      thirdPhase,
      // 延产次数跟着这次妊娠；子宫乏力不另外标，子宫图上的细纹已经看得出来
      !thirdPhase && data.showPregnantFields && Number(data.extensionCount) > 0 ? `延产第 ${Number(data.extensionCount)} 次` : '',
    ].filter(Boolean))}
    ${renderGestationPanel(data)}
    ${!thirdPhase && hasGestationModifier ? `<div class="bs-bt-track-section">
      <div class="bs-bt-track-section-title">妊娠变速效果</div>
      <div class="bs-bt-track-meta">
        <div class="bs-bt-track-meta-row"><span class="bs-bt-track-meta-label">效果名称</span><span class="bs-bt-track-meta-value">${escapeHtml(gestationModifier.name || '无')}</span></div>
        <div class="bs-bt-track-meta-row"><span class="bs-bt-track-meta-label">${gestationModifier.targetDays > 0 ? '足月天数' : '当前倍率'}</span><span class="bs-bt-track-meta-value">${gestationModifier.targetDays > 0 ? `${Math.round(gestationModifier.targetDays * 100) / 100} 天` : `${Number(gestationModifier.multiplier || 0).toFixed(3)}x`}</span></div>
        <div class="bs-bt-track-meta-row"><span class="bs-bt-track-meta-label">说明</span><span class="bs-bt-track-meta-value">${escapeHtml(gestationModifier.description || '无')}</span></div>
      </div>
    </div>` : ''}
    ${renderSpermShareSection(data.sperms, {
      badge: thirdPhase || fertilityBadge,
      badgeClass: hasPendingImplantation ? 'is-conceived' : '',
      conceptionChance: data.conceptionChance,
      capacity: data.womb?.semenCapacity,
      help: '24h 受孕率是当前已有卵的单卵静态预览，不含未来排卵、阶段切换或新行动；真实受精在连续时刻结算。',
    })}
    ${renderSpermStoreSection(data.spermStore)}
    ${!thirdPhase && data.showPregnantFields
      ? `          ${renderDescriptionGroup('孕态描述', data.pregnantBlocks, pregnantDescriptionOptions)}`
      : ''
    }
    ${data.showPregnantFields ? renderFetalEventTimeline(data.fetalEvents) : ''}
  `;
}

const SKILL_ROMAN_NUMERALS = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];

/** 技能等级用罗马数字表示；超出表格范围就退回阿拉伯数字，不至于渲染成空白 */
function formatSkillLevelNumeral(level) {
  const value = Math.max(0, Math.floor(Number(level) || 0));
  return SKILL_ROMAN_NUMERALS[value] || String(value);
}

/**
 * 罗马数字本身就是经验条：底部按经验比例填实，上半截留作淡色底。
 * 这样一格里同时读得到等级与进度，不必再单独列出 exp 数字。
 */
function renderSkillLevelNumeral(numeral, fillPercent, uniqueKey) {
  const clipId = `bsbt-skill-exp-${uniqueKey}`;
  // 保底字号：按最宽的主题字体（Courier）算，保证不撑出格子。
  // 渲染后 fitSkillNumerals 会再按实际字形放大到填满，窄字体因此也能长到最大。
  const fontSize = numeral.length >= 4 ? 36 : (numeral.length === 3 ? 48 : 52);
  const filled = Math.max(0, Math.min(100, Number(fillPercent) || 0));
  const fillHeight = 60 * (filled / 100);
  const text = (className) =>
    `<text x="50" y="30" text-anchor="middle" dominant-baseline="central" font-size="${fontSize}" class="${className}">${escapeHtml(numeral)}</text>`;
  return `<svg class="bs-bt-skill-tile-numeral" viewBox="0 0 100 60" role="img" aria-label="Lv${escapeHtml(numeral)}">
    <defs><clipPath id="${escapeHtml(clipId)}"><rect x="0" y="${60 - fillHeight}" width="100" height="${fillHeight}"></rect></clipPath></defs>
    ${text('bs-bt-skill-numeral-base')}
    <g clip-path="url(#${escapeHtml(clipId)})">${text('bs-bt-skill-numeral-fill')}</g>
  </svg>`;
}

// 罗马数字在 100x60 的 viewBox 里要占到的比例，四周留一点呼吸
const SKILL_NUMERAL_FIT_WIDTH = 86;
const SKILL_NUMERAL_FIT_HEIGHT = 46;
const SKILL_NUMERAL_MIN_SIZE = 20;
const SKILL_NUMERAL_MAX_SIZE = 96;

/**
 * 把罗马数字按实际字形放大到填满格子。
 *
 * 各主题字体宽窄差很多：同样 font-size 下 Courier 的 III 占 61/100 单位，
 * 无衬线字体只占 28/100。写死字号的话，窄字体不但显小，三根竖线的间隙也只有 2px，
 * II 与 III 难以分辨。按实测字形缩放后间隙能到 7~13px，各主题都能用自己的字体。
 *
 * 元素不可见时 getBBox 量不到（返回 0 或抛错），此时保留保底字号，
 * 等下次在可见状态下渲染或打开面板时再补上。
 */
function fitSkillNumerals(root) {
  const scope = root && typeof root.querySelectorAll === 'function' ? root : document;
  scope.querySelectorAll('.bs-bt-skill-tile-numeral').forEach((svg) => {
    const texts = [...svg.querySelectorAll('text')];
    if (texts.length === 0) return;
    const baseSize = Number(texts[0].getAttribute('font-size'));
    if (!Number.isFinite(baseSize) || baseSize <= 0) return;
    let box;
    try {
      box = texts[0].getBBox();
    } catch {
      return;
    }
    if (!box || !(box.width > 0) || !(box.height > 0)) return;
    const scale = Math.min(SKILL_NUMERAL_FIT_WIDTH / box.width, SKILL_NUMERAL_FIT_HEIGHT / box.height);
    const nextSize = Math.max(SKILL_NUMERAL_MIN_SIZE, Math.min(SKILL_NUMERAL_MAX_SIZE, baseSize * scale));
    texts.forEach((node) => node.setAttribute('font-size', nextSize.toFixed(1)));

    // 再量一次做水平居中：字距会在末字后多留一份空隙，各字体的左右边距也不同，
    // 光靠 text-anchor="middle" 对齐的是排版原点而不是墨迹，会偏左。
    let fitted;
    try {
      fitted = texts[0].getBBox();
    } catch {
      return;
    }
    if (!fitted || !(fitted.width > 0)) return;
    const nextX = 50 + (50 - (fitted.x + fitted.width / 2));
    texts.forEach((node) => node.setAttribute('x', nextX.toFixed(1)));
  });
}

/**
 * 天赋用军衔式楔形层叠表示：楔形数量 = 等级，朝上为擅长、朝下为苦手。
 * 天赋上限收到 ±5 之后数量落进「一眼可辨」的范围，不必再写成数字；
 * 楔形也刻意跟罗马数字的「水位填充」区分开，免得两处视觉语言互相干扰。
 */
function renderTalentChevrons(talentLevel) {
  const level = Math.max(-TALENT_MAX_LEVEL, Math.min(TALENT_MAX_LEVEL, Math.round(Number(talentLevel) || 0)));
  if (!level) return '';
  const count = Math.abs(level);
  const pointsUp = level > 0;
  const pitch = 3.2;
  const depth = 2.4;
  const height = (count - 1) * pitch + depth + 2;
  const marks = [];
  for (let index = 0; index < count; index += 1) {
    const top = 1 + index * pitch;
    const bottom = (top + depth).toFixed(1);
    marks.push(pointsUp
      ? `<polyline points="1.6,${bottom} 5,${top.toFixed(1)} 8.4,${bottom}"></polyline>`
      : `<polyline points="1.6,${top.toFixed(1)} 5,${bottom} 8.4,${top.toFixed(1)}"></polyline>`);
  }
  return `<svg class="bs-bt-skill-tile-talent ${pointsUp ? 'is-positive' : 'is-negative'}" viewBox="0 0 10 ${height.toFixed(1)}" aria-hidden="true">${marks.join('')}</svg>`;
}

/**
 * 技能改为方格墙：一行三格，满了自动换行，一次看得到全部技能。
 * 原本走通用轮播一次只显示一张卡，翻页看完既慢也比不出彼此高低。
 */
function renderTrackSkillSection(viewModel) {
  if (!extensionSystems.skill) return '';
  // 天赋只作为对应技能格右上角的楔形角标；有天赋无技能则不显示
  const talentBySkillId = new Map(
    (Array.isArray(viewModel.experience.talents) ? viewModel.experience.talents : [])
      .filter((talent) => Number(talent?.level) !== 0)
      .map((talent) => [Number(talent?.skillId), talent]),
  );
  const skills = Array.isArray(viewModel.experience.skills) ? viewModel.experience.skills : [];
  if (skills.length === 0) {
    return `
      <div class="bs-bt-track-section">
        <div class="bs-bt-track-section-title">${renderTrackTitle('技能')}</div>
        <div class="bs-bt-track-card-empty">当前无技能记录</div>
      </div>
    `;
  }
  const tiles = skills.map((item, index) => {
    const talent = talentBySkillId.get(Number(item?.skillId));
    const talentLevel = Number(talent?.level) || 0;
    const maxed = !item?.requiredExp;
    const fillPercent = maxed ? 100 : Math.max(0, Math.min(100, (Number(item?.exp) || 0) / Number(item.requiredExp) * 100));
    const uniqueKey = `${index}-${Number(item?.skillId) || 0}`;
    // 不挂 title：浏览器原生气泡会从复古机身里弹出来，破坏沉浸感。
    // 等级看罗马数字、经验看填色高度、天赋看楔形，格子本身已经说完了。
    return `<div class="bs-bt-skill-tile${maxed ? ' is-maxed' : ''}">
      ${renderTalentChevrons(talentLevel)}
      ${renderSkillLevelNumeral(formatSkillLevelNumeral(item?.level), fillPercent, uniqueKey)}
      <span class="bs-bt-skill-tile-name">${escapeHtml(item?.name || '未命名技能')}</span>
    </div>`;
  }).join('');
  return `
    <div class="bs-bt-track-section">
      <div class="bs-bt-track-section-title">${renderTrackTitle('技能')}</div>
      <div class="bs-bt-skill-grid">${tiles}</div>
    </div>
  `;
}

/** 契合距今多久：契合按半衰期一直在淡，这里只给相对时间 */
function formatIntimacyElapsed(minutes) {
  const value = Math.max(0, Number(minutes) || 0);
  if (value < 60) return '刚刚';
  if (value < 24 * 60) return `${Math.floor(value / 60)} 小时前`;
  if (value < 30 * 24 * 60) return `${Math.floor(value / (24 * 60))} 天前`;
  return `${Math.floor(value / (30 * 24 * 60))} 个月前`;
}

/** 一周没有再做就标「淡去」：契合按半衰期衰减，久了份额会被别人或陌生吃回去 */
const INTIMACY_FADING_MINUTES = 7 * 24 * 60;

/**
 * 经历页的「契合」：身体对各性伴的熟悉度。契合度是份额（全部对象加上陌生的部分恰好 100%），
 * 所以上方一条分段条看身体被谁占了多少，下面每人一行写称呼、五格、次数与多久前；百分比放在滑鼠提示。
 * 只是身体记忆，不代表感情
 */
function renderTrackIntimacySection(viewModel) {
  const items = Array.isArray(viewModel.intimacy) ? viewModel.intimacy : [];
  const stretch = Number(viewModel.sheathStretch) || 0;
  const othersFit = Math.max(0, Number(viewModel.intimacyOthersFit) || 0);
  const percent = (fit) => Math.round(Math.max(0, Number(fit) || 0) * 1000) / 10;
  const shownFit = items.reduce((sum, item) => sum + item.fit, 0) + othersFit;
  const segments = [
    ...items.map((item, index) => `<span class="bs-bt-intimacy-segment is-rank-${index + 1}" style="width:${percent(item.fit)}%;" title="${escapeHtml(item.name)} ${percent(item.fit)}%"></span>`),
    othersFit > 0 ? `<span class="bs-bt-intimacy-segment is-others" style="width:${percent(othersFit)}%;" title="其他 ${percent(othersFit)}%"></span>` : '',
  ].join('');
  const rows = items.map((item, index) => {
    const level = item.level || { name: '', pips: 0 };
    const pips = Array.from({ length: 5 }, (_, pip) => `<span class="bs-bt-intimacy-pip${pip < level.pips ? ` is-on is-rank-${index + 1}` : ''}"></span>`).join('');
    const fading = Number(item.elapsedMinutes) >= INTIMACY_FADING_MINUTES;
    const detail = [`${item.count} 次`, formatIntimacyElapsed(item.elapsedMinutes)].join(' · ');
    const tooltip = [`契合度 ${percent(item.fit)}%`, item.compatLabel ? `最近一场：${item.compatLabel}` : ''].filter(Boolean).join('，');
    return `<div class="bs-bt-intimacy-row" title="${escapeHtml(tooltip)}">
      <div class="bs-bt-intimacy-head"><span>${escapeHtml(item.name)} · ${escapeHtml(level.name)}</span><span class="bs-bt-intimacy-pips" aria-label="${escapeHtml(level.name)}">${pips}</span></div>
      <div class="bs-bt-intimacy-detail">${escapeHtml(detail)}${fading ? ' · <span class="bs-bt-intimacy-fading" title="一周以上没有再做，正在淡去">⇘ 淡去</span>' : ''}</div>
    </div>`;
  }).join('');
  return `
    <div class="bs-bt-track-section">
      <div class="bs-bt-track-section-title" title="身体对各性伴的熟悉度：次数越多、体型越合越高，久了会淡；所有人加上陌生的部分恰好是整个身体，新对象会稀释旧的。不代表感情">契合</div>
      ${items.length > 0 ? `<div class="bs-bt-intimacy">
        <div class="bs-bt-intimacy-bar" title="陌生 ${percent(1 - shownFit)}%">${segments}</div>
        ${rows}
      </div>` : '<div class="bs-bt-track-description-empty">尚无性爱纪录</div>'}
      ${stretch > 0 ? `<div class="bs-bt-track-meta"><div class="bs-bt-track-meta-row"><span class="bs-bt-track-meta-label">经产扩张</span><span class="bs-bt-track-meta-value">+${stretch} 级</span></div></div>` : ''}
    </div>`;
}

function renderHatchingEggActions(egg) {
  if (!egg?.breach || !egg.id || !Array.isArray(egg.rescueStates) || !egg.rescueStates.length) return '';
  const multi = egg.rescueStates.length > 1;
  const rows = egg.rescueStates.map((state) => {
    const memberAttr = `data-egg-id="${escapeHtml(egg.id)}" data-egg-member="${escapeHtml(String(state.memberId))}"`;
    const label = multi ? `<span class="bs-bt-egg-member-tag">${escapeHtml(`${state.memberId}号${state.inCare ? '（保育中）' : ''}`)}</span>` : '';
    const rescueTitle = state.canLive ? `开始保育，约 ${state.daysLeft} 天可离壳` : '保育额度已不足，仍可尝试保育';
    const rescueBtn = state.inCare
      ? ''
      : `<button type="button" class="menu_button bs-bt-egg-btn bs-bt-egg-btn--rescue" data-egg-action="rescue" ${memberAttr} title="${escapeHtml(rescueTitle)}">保育</button>`;
    const declineBtn = `<button type="button" class="menu_button bs-bt-egg-btn bs-bt-egg-btn--decline" data-egg-action="decline" ${memberAttr} title="放弃这名未离壳的幼体（无法复原）">放弃</button>`;
    return `<div class="bs-bt-egg-action-row">${label}${rescueBtn}${declineBtn}</div>`;
  }).join('');
  return `<div class="bs-bt-egg-actions">${rows}</div>`;
}

function renderHatchingEggs(eggs) {
  if (!eggs?.length) return '';
  const total = eggs.every(egg => egg.count) ? eggs.reduce((sum, egg) => sum + egg.count, 0) : 0;
  const badge = `${eggs.length} 枚${total ? ` · 共 ${total} 胎` : ''}`;
  return `<section class="bs-bt-track-section bs-bt-hatching-eggs" aria-label="待孵蛋">
    <div class="bs-bt-track-section-title">${renderTrackTitle('待孵蛋', badge)}</div>
    <div>每枚各自孵化，到期破壳</div>
    <ol>${eggs.map((egg, i) => `<li>
      <span class="bs-bt-egg-index">第 ${i + 1} 枚</span>
      <span>${escapeHtml(egg.races.join('、') || '种族未记录')}</span>
      <strong>${egg.count > 1 ? '同壳 ' : ''}${egg.count ? `${egg.count} 胎` : '胎数未记录'}</strong>
      <span class="bs-bt-egg-timing">${escapeHtml(egg.timing)}</span>
      ${egg.metaHtml || ''}
      ${renderHatchingEggActions(egg)}
      ${egg.manageHtml || ''}
    </li>`).join('')}</ol>
    <div class="bs-bt-egg-feedback" data-egg-feedback role="alert" hidden></div>
  </section>`;
}

function applyManualEggAction(ctx, { eggId, action, memberId = null, feedbackNode = null } = {}) {
  const id = String(eggId || '').trim();
  if (!id || !['rescue', 'decline'].includes(action)) return { applied: false, message: '无效的孵蛋操作。' };
  const hasMember = Number.isInteger(memberId);
  if (action === 'decline') {
    const prompt = hasMember
      ? `确定放弃 ${memberId}号幼体吗？放弃后无法复原。`
      : '确定放弃这枚蛋里尚未离壳的幼体吗？放弃后无法复原。';
    if (typeof globalThis.confirm !== 'function' || !globalThis.confirm(prompt)) {
      return { applied: false, cancelled: true, message: '已取消放弃。' };
    }
  }
  const settings = getSettings(ctx);
  const chatState = getChatState(ctx, settings);
  const args = {
    eggIds: [id],
    [action]: true,
    ...(hasMember ? { memberIds: [memberId] } : {}),
  };
  const result = applyToolCall(chatState, { name: 'bsIncubateEgg', arguments: args });
  if (!result?.applied) {
    const reason = String(result?.message || '操作未生效').replace(/^bsIncubateEgg skipped:\s*/, '');
    if (feedbackNode) {
      feedbackNode.textContent = reason;
      feedbackNode.hidden = false;
    }
    globalThis.toastr?.warning?.(reason, '[BS BioTracker]');
    return result || { applied: false, message: reason };
  }
  if (feedbackNode) {
    feedbackNode.textContent = '';
    feedbackNode.hidden = true;
  }
  recordChatStateSnapshot(ctx, chatState, { reason: `manual_egg_${action}` });
  saveSettings(ctx);
  renderStatusPanel(ctx);
  renderFullStatePage(ctx);
  updateMainFlowPrompt(ctx);
  const summary = String(result.message || '').replace(/^bsIncubateEgg applied:\s*/, '').replace(/\.$/, '');
  globalThis.toastr?.success?.(`[BS BioTracker] ${summary || (action === 'rescue' ? '已开始保育' : '已放弃')}`);
  return result;
}

function listAllTrackedPeople(chatState) {
  const names = new Set([
    ...Object.keys(chatState?.characters || {}),
    ...Object.keys(chatState?.sires || {}),
  ]);
  return [...names].filter(Boolean).sort((a, b) => a.localeCompare(b, 'zh-Hans-CN'));
}

function listAllOtherEggs(chatState, excludeEggId = '') {
  const list = [];
  for (const [ownerName, character] of Object.entries(chatState?.characters || {})) {
    const eggs = Array.isArray(character?.profile?.hatchingEggs) ? character.profile.hatchingEggs : [];
    eggs.forEach((egg, idx) => {
      const id = typeof egg?.id === 'string' && egg.id.trim() ? egg.id.trim() : '';
      if (!id || id === excludeEggId) return;
      const races = [...new Set((egg.members || []).map((m) => String(m?.race || '').trim()).filter(Boolean))];
      list.push({ id, label: `${ownerName} · 第 ${idx + 1} 枚（${races.join('／') || id}）` });
    });
  }
  return list;
}

function getEggLocationView(chatState, ownerName, egg) {
  const resolver = typeof toolsApi.getEggLocation === 'function'
    ? toolsApi.getEggLocation
    : typeof eggApi.getEggLocation === 'function'
      ? eggApi.getEggLocation
      : null;
  if (resolver) return resolver(chatState, ownerName, egg);
  const care = egg?.care && typeof egg.care === 'object' ? egg.care : {};
  if (care.site === 'brood' && care.holder) return { type: 'brood', name: care.holder };
  if (care.site === 'pouch' && care.holder) return { type: 'pouch', name: care.holder };
  if (egg?.location && typeof egg.location === 'object') return egg.location;
  if (care.nestId) return { type: 'nest', nestId: care.nestId };
  return { type: 'environment' };
}

function formatEggLocationLabel(chatState, location) {
  if (!location || typeof location !== 'object') return '环境置放';
  if (location.type === 'nest') {
    const nest = (Array.isArray(chatState?.nests) ? chatState.nests : []).find((item) => item?.id === location.nestId);
    return nest ? `巢穴「${nest.name}」` : `巢穴 ${location.nestId || ''}`.trim();
  }
  if (location.type === 'carried') return `由 ${location.name || '他人'} 随身携带`;
  if (location.type === 'brood') return `由 ${location.name || '他人'} 抱孵`;
  if (location.type === 'pouch') return `在 ${location.name || '他人'} 的育儿袋中`;
  if (location.type === 'unknown') return '下落不明';
  return '环境置放';
}

function formatEggTempSourceLabel(chatState, egg, ownerName) {
  const care = egg?.care && typeof egg.care === 'object' ? egg.care : {};
  if (care.site === 'brood' || care.site === 'pouch') {
    const name = care.holder || ownerName;
    const env = getEnvHeatInfoView(chatState, name);
    return `${name}所在环境：${ENV_HEAT_LABELS[env.heat] || '适中'}`;
  }
  if (['cool', 'mild', 'hot'].includes(care.heat)) return `单蛋温控：${ENV_HEAT_LABELS[care.heat]}`;
  if (care.nestId) {
    const nest = (Array.isArray(chatState?.nests) ? chatState.nests : []).find((item) => item?.id === care.nestId);
    if (nest?.device?.on && ENV_HEAT_LABELS[nest.device.heat]) {
      return `巢穴设备：${ENV_HEAT_LABELS[nest.device.heat]}`;
    }
  }
  const env = getEnvHeatInfoView(chatState, '');
  return `环境：${ENV_HEAT_LABELS[env.heat] || '适中'}（${ENV_HEAT_SOURCE_LABELS[env.source] || '默认'}）`;
}

function buildEggManageContext(chatState, ownerName, base = {}) {
  const nests = Array.isArray(chatState?.nests) ? chatState.nests : [];
  const people = listAllTrackedPeople(chatState);
  const raceProfile = getRacePhysiologyProfile(base?.race || '人类') || {};
  const isEggLaying = raceProfile.embryoType === '卵生' || raceProfile.embryoType === '胎转卵生';
  const eggCountsByNest = new Map();
  for (const character of Object.values(chatState?.characters || {})) {
    for (const egg of (Array.isArray(character?.profile?.hatchingEggs) ? character.profile.hatchingEggs : [])) {
      const nestId = String(egg?.care?.nestId || '').trim();
      if (nestId) eggCountsByNest.set(nestId, (eggCountsByNest.get(nestId) || 0) + 1);
    }
  }
  return { ownerName, nests, people, isEggLaying, eggCountsByNest };
}

// 体外感温按整颗蛋的实际孵法推算，体内胎儿的 thermalSex 在这里不适用。
function eggThermalPhase(egg, now) {
  if (!Array.isArray(egg?.members) || !eggApi.hasEggTiming(egg) ||
      !egg.members.some(member => Number.isFinite(member?.sexRoll))) return null;
  const { from, to } = eggApi.getEggHeatWindow(egg);
  if (egg.breach || now >= to) return 'after';
  return now < from ? 'before' : 'during';
}

function buildHatchingEggView(chatState, ownerName, egg, now = 0) {
  const members = Array.isArray(egg?.members) ? egg.members : [];
  const races = [...new Set(members.map((member) => String(member?.race || '').trim()).filter(Boolean))];
  const status = describeEggStatus(egg, now);
  const id = typeof egg?.id === 'string' && egg.id.trim() ? egg.id.trim() : null;
  const breach = Boolean(egg?.breach && id && isHatchableEgg(egg) && hasEggTiming(egg));
  const rescueStates = breach ? listRescueStates(egg, now) : [];
  const location = getEggLocationView(chatState, ownerName, egg);
  const locationLabel = ['brood', 'pouch'].includes(egg?.care?.site)
    ? formatEggLocationLabel(chatState, { type: egg.care.site, name: egg.care.holder || ownerName })
    : formatEggLocationLabel(chatState, location);
  const tempSourceLabel = formatEggTempSourceLabel(chatState, egg, ownerName);
  const thermalPhaseLabel = THERMAL_PHASE_LABELS[eggThermalPhase(egg, now)];
  const disclosedSexes = [...new Set(members.map((m) => String(getDisclosedFetusSex(m) || '未定').trim()).filter(Boolean))];
  const shellPct = Number.isFinite(Number(egg?.shellIntegrity)) ? Math.round(Math.max(0, Math.min(1, Number(egg.shellIntegrity))) * 100) : null;
  const repair = egg?.repair && typeof egg.repair === 'object' ? egg.repair : null;
  const secrecy = egg?.secrecy && typeof egg.secrecy === 'object' ? egg.secrecy : null;
  const knownBy = Array.isArray(secrecy?.knownBy) ? secrecy.knownBy : [];

  const metaChips = [
    ...(shellPct !== null ? [`<span class="bs-bt-egg-chip${shellPct < 60 ? ' is-alert' : ''}">蛋壳 ${shellPct}%</span>`] : []),
    ...(breach ? ['<span class="bs-bt-egg-chip is-alert">破膜预警</span>'] : []),
  ];
  const detailChips = [
    `<span class="bs-bt-egg-chip">位置：${escapeHtml(locationLabel)}</span>`,
    `<span class="bs-bt-egg-chip">温度：${escapeHtml(tempSourceLabel)}</span>`,
    ...(thermalPhaseLabel ? [`<span class="bs-bt-egg-chip">${escapeHtml(thermalPhaseLabel)}</span>`] : []),
    ...(disclosedSexes.length > 0 ? [`<span class="bs-bt-egg-chip">性别：${escapeHtml(disclosedSexes.join('／'))}</span>`] : []),
    ...(repair ? [`<span class="bs-bt-egg-chip">已修壳：${escapeHtml(REPAIR_DEGREE_LABELS[repair.degree] || repair.degree || '是')}${Number.isFinite(Number(repair.day)) ? `（第${Math.round(repair.day)}天）` : ''}</span>`] : []),
    ...(secrecy ? [`<span class="bs-bt-egg-chip is-secret">秘密移蛋 · 知情：${escapeHtml(knownBy.join('、') || '无')}</span>`] : []),
  ];
  const metaHtml = `<div class="bs-bt-egg-meta">${metaChips.join('')}</div>`;
  const manageHtml = id && chatState ? renderHatchingEggManageDrawer(chatState, ownerName, egg, { location, shellPct, breach, secrecy, knownBy, detailChips }) : '';
  return { id, count: members.length, races, timing: hasEggTiming(egg) ? `${describeEggCare(egg, ownerName || '本人', chatState?.nests || [])} · ${status}` : status, breach, rescueStates, metaHtml, manageHtml };
}

function formatEggCareDuration(minutes) {
  const total = Math.max(0, Math.floor(Number(minutes) || 0));
  const days = Math.floor(total / 1440);
  const hours = Math.floor(total % 1440 / 60);
  const rest = total % 60;
  return [days && `${days} 天`, hours && `${hours} 小时`, rest && `${rest} 分钟`].filter(Boolean).join(' ') || '0 分钟';
}

function renderEggCareHistory(egg) {
  const rows = Array.isArray(egg.incubation?.caregivers) ? egg.incubation.caregivers : [];
  if (!rows.length && !egg.incubation?.partial) return '';
  const lines = rows.map(row => {
    const parts = [];
    if (row.broodMinutes) parts.push(`抱孵 ${formatEggCareDuration(row.broodMinutes)}`);
    if (row.pouchMinutes) parts.push(`袋孵 ${formatEggCareDuration(row.pouchMinutes)}`);
    return `<div>${escapeHtml(row.name)} · ${parts.join('，')}</div>`;
  });
  return `<div class="bs-bt-egg-manage__group">
    <div class="bs-bt-egg-manage__label">已结算照护时间${egg.incubation?.partial ? '（早期记录不全）' : ''}</div>
    ${lines.join('')}
  </div>`;
}

function renderHatchingEggManageDrawer(chatState, ownerName, egg, info = {}) {
  const id = String(egg?.id || '').trim();
  if (!id) return '';
  const care = egg?.care && typeof egg.care === 'object' ? egg.care : { site: 'environment', holder: null, heat: null, nestId: null };
  const site = ['environment', 'brood', 'pouch'].includes(care.site) ? care.site : 'environment';
  const people = listAllTrackedPeople(chatState);
  const nests = Array.isArray(chatState?.nests) ? chatState.nests : [];
  const otherEggs = listAllOtherEggs(chatState, id);
  const currentDest = info.location?.type === 'nest' && info.location?.nestId ? `nest:${info.location.nestId}`
    : info.location?.type === 'carried' && info.location?.name ? `carried:${info.location.name}`
      : info.location?.type === 'unknown' ? 'unknown' : 'new_nest';
  const canRepair = !info.breach && (info.shellPct === null || info.shellPct < 100);
  const knownSet = new Set(Array.isArray(info.knownBy) ? info.knownBy : []);
  const holders = people.filter(name => {
    const base = chatState.characters?.[name]?.profile?.base ?? chatState.sires?.[name];
    return base && !String(base.wombReturnHost || '').trim();
  });
  const holderOptions = holders.map(name => {
    const base = chatState.characters?.[name]?.profile?.base ?? chatState.sires?.[name];
    return `<option value="${escapeHtml(name)}" data-pouch="${hasPouch(base)}">${escapeHtml(name)}</option>`;
  }).join('');
  return `
    <div class="bs-bt-egg-quick" data-egg-quick="${escapeHtml(id)}">
      <div class="bs-bt-egg-manage__row">
        <button type="button" class="menu_button bs-bt-egg-btn" data-egg-quick-action="self">自己孵</button>
        <button type="button" class="menu_button bs-bt-egg-btn" data-egg-quick-action="give">交给他人</button>
        <button type="button" class="menu_button bs-bt-egg-btn" data-egg-quick-action="down"${site === 'environment' && info.location?.type !== 'carried' ? ' disabled' : ''}>放下</button>
      </div>
      <div class="bs-bt-egg-manage__row" data-egg-picker hidden>
        <select class="text_pole bs-bt-egg-select" aria-label="接手角色" data-egg-recipient>
          <option value="">选择接手角色</option>${holderOptions}
        </select>
        <button type="button" class="menu_button bs-bt-egg-btn" data-egg-quick-action="brood">抱孵</button>
        <button type="button" class="menu_button bs-bt-egg-btn" data-egg-quick-action="pouch" hidden>袋孵</button>
      </div>
    </div>
    <details class="bs-bt-egg-manage" data-egg-manage="${escapeHtml(id)}" data-current-site="${site}">
      <summary>进阶管理 · 温控、修壳与移巢</summary>
      <div class="bs-bt-egg-manage__body">
        <div class="bs-bt-egg-meta">${(info.detailChips || []).join('')}</div>
        ${renderEggCareHistory(egg)}
        <div class="bs-bt-egg-manage__group">
          <div class="bs-bt-egg-manage__label">照护与温控</div>
          <div class="bs-bt-egg-manage__row">
            <select class="text_pole bs-bt-egg-select" data-egg-care-site>
              <option value="environment"${site === 'environment' ? ' selected' : ''}>环境／巢穴</option>
              <option value="brood"${site === 'brood' ? ' selected' : ''}>抱孵</option>
              <option value="pouch"${site === 'pouch' ? ' selected' : ''}>袋孵</option>
            </select>
            <select class="text_pole bs-bt-egg-select" data-egg-care-holder>
              <option value="">选择照护者（抱孵／袋孵）</option>
              ${people.map((person) => `<option value="${escapeHtml(person)}"${site !== 'environment' && (care.holder || ownerName) === person ? ' selected' : ''}>${escapeHtml(person)}</option>`).join('')}
            </select>
            <select class="text_pole bs-bt-egg-select" data-egg-care-heat>
              <option value="season"${!care.heat ? ' selected' : ''}>跟随巢穴／季节</option>
              <option value="cool"${care.heat === 'cool' ? ' selected' : ''}>单蛋偏冷</option>
              <option value="mild"${care.heat === 'mild' ? ' selected' : ''}>单蛋适中</option>
              <option value="hot"${care.heat === 'hot' ? ' selected' : ''}>单蛋偏热</option>
            </select>
            <button type="button" class="menu_button bs-bt-egg-btn" data-egg-care-apply="${escapeHtml(id)}">套用照护</button>
          </div>
        </div>
        <div class="bs-bt-egg-manage__group">
          <div class="bs-bt-egg-manage__label">三级修壳${info.shellPct !== null ? `（当前 ${info.shellPct}%）` : ''}</div>
          <div class="bs-bt-egg-manage__row">
            <button type="button" class="menu_button bs-bt-egg-btn" data-egg-repair="slight" data-egg-id="${escapeHtml(id)}"${canRepair ? '' : ' disabled'}>轻修 +10%</button>
            <button type="button" class="menu_button bs-bt-egg-btn" data-egg-repair="significant" data-egg-id="${escapeHtml(id)}"${canRepair ? '' : ' disabled'}>中修 +25%</button>
            <button type="button" class="menu_button bs-bt-egg-btn" data-egg-repair="severe" data-egg-id="${escapeHtml(id)}"${canRepair ? '' : ' disabled'}>重修 +50%</button>
          </div>
        </div>
        <div class="bs-bt-egg-manage__group">
          <div class="bs-bt-egg-manage__label">移巢／携带／换卵</div>
          <div class="bs-bt-egg-manage__row">
            <select class="text_pole bs-bt-egg-select" data-egg-transfer-dest>
              ${nests.map((nest) => `<option value="nest:${escapeHtml(nest.id)}"${currentDest === `nest:${nest.id}` ? ' selected' : ''}>巢穴：${escapeHtml(nest.name)}</option>`).join('')}
              <option value="new_nest"${currentDest === 'new_nest' ? ' selected' : ''}>自动建新巢…</option>
              ${people.map((person) => `<option value="carried:${escapeHtml(person)}"${currentDest === `carried:${person}` ? ' selected' : ''}>随身携带：${escapeHtml(person)}</option>`).join('')}
              <option value="unknown"${currentDest === 'unknown' ? ' selected' : ''}>下落不明</option>
            </select>
            <input type="text" class="text_pole bs-bt-egg-input" data-egg-new-nest-name placeholder="新巢穴名称（选自动建新巢时填）" />
          </div>
          <div class="bs-bt-egg-manage__row">
            ${otherEggs.length > 0 ? `<select class="text_pole bs-bt-egg-select" data-egg-exchange-id>
              <option value="">不换卵（单纯移动）</option>
              ${otherEggs.map((other) => `<option value="${escapeHtml(other.id)}">互换：${escapeHtml(other.label)}</option>`).join('')}
            </select>` : ''}
            <select class="text_pole bs-bt-egg-select" data-egg-transfer-actor>
              <option value="">操作者（选填）</option>
              ${people.map((person) => `<option value="${escapeHtml(person)}"${ownerName === person ? ' selected' : ''}>${escapeHtml(person)}</option>`).join('')}
            </select>
            <label class="bs-bt-egg-secret-check"><input type="checkbox" data-egg-transfer-secret> 秘密移巢／换卵</label>
            <button type="button" class="menu_button bs-bt-egg-btn" data-egg-transfer-apply="${escapeHtml(id)}">执行移巢</button>
          </div>
        </div>
        ${people.length > 0 ? `<div class="bs-bt-egg-manage__group">
          <div class="bs-bt-egg-manage__label">知情权限（GM／玩家管理视角）</div>
          <div class="bs-bt-egg-aware-list">
            ${people.map((person) => `<label class="bs-bt-egg-aware-item"><input type="checkbox" data-egg-aware-toggle="${escapeHtml(id)}" data-egg-aware-person="${escapeHtml(person)}"${knownSet.has(person) ? ' checked' : ''}> ${escapeHtml(person)}</label>`).join('')}
          </div>
        </div>` : ''}
      </div>
    </details>
  `;
}

function renderNestManagerSection(context = null, hasEggs = false) {
  if (!context) return '';
  const nests = Array.isArray(context.nests) ? context.nests : [];
  if (!hasEggs && nests.length === 0 && !context.isEggLaying) return '';
  const deviceOptions = [
    ['off', '关'],
    ['cool', '偏冷'],
    ['mild', '适中'],
    ['hot', '偏热'],
  ];
  const nestRows = nests.length > 0
    ? nests.map((nest) => {
      const count = context.eggCountsByNest?.get(nest.id) || 0;
      const activeDevice = nest.device?.on && ENV_HEAT_LABELS[nest.device.heat] ? nest.device.heat : 'off';
      const deviceLabel = activeDevice === 'off' ? '设备关（跟随季节）' : `控温：${ENV_HEAT_LABELS[activeDevice]}`;
      return `
        <div class="bs-bt-nest-row" data-nest-id="${escapeHtml(nest.id)}">
          <div class="bs-bt-nest-row__head">
            <strong>${escapeHtml(nest.name || nest.id)}</strong>
            <span class="bs-bt-egg-chip">${count} 枚蛋</span>
            <span class="bs-bt-egg-chip">${escapeHtml(deviceLabel)}</span>
          </div>
          <div class="bs-bt-nest-row__controls">
            <div class="bs-bt-env-heat-group bs-bt-nest-device-group" role="group" aria-label="巢穴控温设备">
              ${deviceOptions.map(([val, label]) => `<button type="button" class="bs-bt-env-heat-btn${activeDevice === val ? ' is-active' : ''}" data-nest-device="${escapeHtml(val)}" data-nest-id="${escapeHtml(nest.id)}" aria-pressed="${activeDevice === val}">${escapeHtml(label)}</button>`).join('')}
            </div>
            <button type="button" class="menu_button bs-bt-egg-btn" data-nest-rename="${escapeHtml(nest.id)}" data-nest-name="${escapeHtml(nest.name || '')}">改名</button>
            <button type="button" class="menu_button bs-bt-egg-btn bs-bt-egg-btn--decline" data-nest-remove="${escapeHtml(nest.id)}" data-nest-name="${escapeHtml(nest.name || '')}">删巢</button>
          </div>
        </div>
      `;
    }).join('')
    : '<div class="bs-bt-track-description-empty">尚无巢穴（移巢输入地名也会自动建巢）</div>';
  return `
    <details class="bs-bt-track-section bs-bt-nest-manager">
      <summary class="bs-bt-track-section-title">${renderTrackTitle('巢穴与控温设备', `${nests.length} 处`)}</summary>
      <div class="bs-bt-nest-list">${nestRows}</div>
      <div class="bs-bt-nest-create-row">
        <input type="text" class="text_pole bs-bt-egg-input" id="bs-bt-new-nest-name" placeholder="新巢穴名称（如：暖炕孵化巢）" />
        <button type="button" class="menu_button bs-bt-egg-btn" data-nest-create>新建巢穴</button>
      </div>
    </details>
  `;
}

// ---- 袋内育幼（1.8.2）：育儿袋一览、移交、交还与首次托付，都走 bsTransferEgg 的 childIds ----

/** 展开着的育儿袋清单（名字）；例行重绘后维持原样 */
const openPouchLists = new Set();

function childCallName(child) {
  const name = String(child?.name || '').trim();
  if (name) return name;
  const order = Number(child?.birth?.order);
  return `未命名（${[child?.gender, child?.race, order > 0 ? `第${order}胎` : ''].filter(Boolean).join('·')}）`;
}

/** 选接手的人；ids 是要移交的幼体。没有别人能接手时回空字串 */
function renderPouchForm(ids, carers, holder, label) {
  const others = carers.filter((name) => name !== holder);
  if (!others.length) return '';
  return `<div class="bs-bt-egg-manage__row bs-bt-pouch-form" data-pouch-form="${escapeHtml(`${holder || ''}:${ids.join(',')}`)}">
      <select class="text_pole bs-bt-egg-select" aria-label="接手育幼的角色" data-pouch-recipient>
        <option value="">选择接手角色</option>${others.map((name) => `<option value="${escapeHtml(name)}">${escapeHtml(name)}</option>`).join('')}
      </select>
      <button type="button" class="menu_button bs-bt-egg-btn" data-pouch-move="${escapeHtml(ids.join(','))}">${label}</button>
    </div>`;
}

function renderPouchChild(child, now, extra) {
  const { days, passed, left, ratio } = describePouchProgress(child.pouchCare, now);
  const past = describePouchCaregivers(child.pouchCare);
  return `<li class="bs-bt-pouch-child" data-pouch-child="${escapeHtml(child.id)}">
      <div class="bs-bt-pouch-child__head"><strong>${escapeHtml(childCallName(child))}</strong>${child.pouchCare.kind === 'blob' ? '<span class="bs-bt-egg-chip">团块</span>' : ''}${extra.chips || ''}</div>
      <div class="bs-bt-pouch-bar" role="progressbar" aria-valuemin="0" aria-valuemax="${days}" aria-valuenow="${Math.floor(passed)}" aria-label="育幼进度"><span style="width:${(ratio * 100).toFixed(1)}%"></span></div>
      <div class="bs-bt-pouch-child__meta">出生第 ${Math.floor(passed)} 天／共 ${days} 天，约 ${Math.ceil(left)} 天后离袋${past ? `<br>已照护：${escapeHtml(past)}` : ''}</div>
      ${extra.controls || ''}
    </li>`;
}

/** 概览与精方页共用：这个人袋里现在的幼体、团块与待孵蛋，照实际照护的人算 */
function renderPouchSection(chatState, name, base, now) {
  const characters = chatState?.characters;
  const inside = characters ? listPouchedChildren(characters, name).map(({ child }) => child) : [];
  const eggs = characters ? countPouchedEggs(characters, name) : 0;
  if (!hasPouch(base || {}) && !inside.length && !eggs) return '';
  const blobs = inside.filter((child) => child.pouchCare.kind === 'blob').length;
  const summary = [inside.length - blobs ? `幼体 ${inside.length - blobs} 名` : '', blobs ? `团块 ${blobs} 团` : '', eggs ? `待孵蛋 ${eggs} 枚` : ''].filter(Boolean).join('、') || '空';
  const title = `育儿袋 · ${summary}`;
  if (!inside.length && !eggs) return `<div class="bs-bt-track-section bs-bt-pouch"><div class="bs-bt-track-section-title">${title}</div></div>`;
  const carers = toolsApi.listPouchCarers(chatState);
  const rows = inside.map((child) => {
    const { bearer } = child.pouchCare;
    const fostered = bearer !== name;
    return renderPouchChild(child, now, {
      chips: fostered ? `<span class="bs-bt-egg-chip">代育</span>${bearer ? `<span class="bs-bt-egg-chip">生母：${escapeHtml(bearer)}</span>` : ''}` : '',
      controls: `${renderPouchForm([child.id], carers, name, '移交代育')}${fostered && carers.includes(bearer) ? `<button type="button" class="menu_button bs-bt-egg-btn bs-bt-pouch-return" data-pouch-return="${escapeHtml(child.id)}" data-pouch-bearer="${escapeHtml(bearer)}">交还生母</button>` : ''}`,
    });
  });
  const owners = Object.entries(characters).filter(([owner, item]) => (item?.profile?.hatchingEggs || []).some((egg) => egg?.care?.site === 'pouch' && (egg.care.holder || owner) === name)).map(([owner]) => owner);
  return `<details class="bs-bt-track-section bs-bt-pouch" data-pouch-list="${escapeHtml(name)}"${openPouchLists.has(name) ? ' open' : ''}>
      <summary class="bs-bt-track-section-title">${title}</summary>
      ${rows.length ? `<ul class="bs-bt-pouch-children">${rows.join('')}</ul>` : ''}
      ${inside.length > 1 ? `<div class="bs-bt-pouch-all">${renderPouchForm(inside.map((child) => child.id), carers, name, '全部移交')}</div>` : ''}
      ${owners.length ? `<div class="bs-bt-egg-manage__row">${owners.map((owner) => `<button type="button" class="menu_button bs-bt-egg-btn" data-pouch-eggs="${escapeHtml(owner)}">查看${owner === name ? '' : `${escapeHtml(owner)}的`}待孵蛋</button>`).join('')}</div>` : ''}
    </details>`;
}

/** 经历页的子女托付：还没到离袋日的直接活产幼体；在袋里的只显示由谁育幼，操作在那个人的育儿袋里 */
function renderEntrustSection(chatState, children, now) {
  const young = (Array.isArray(children) ? children : []).filter((child) => canPouchChild(child, now));
  if (!chatState || !young.length) return '';
  const carers = toolsApi.listPouchCarers(chatState);
  if (!carers.length && !young.some((child) => child.pouchCare.holder)) return '';
  return `<div class="bs-bt-track-section bs-bt-pouch">
      <div class="bs-bt-track-section-title">${renderTrackTitle('袋内育幼', `${young.length} 名`)}</div>
      <ul class="bs-bt-pouch-children">${young.map((child) => renderPouchChild(child, now, child.pouchCare.holder
    ? { chips: `<span class="bs-bt-egg-chip">由${escapeHtml(child.pouchCare.holder)}育幼</span>` }
    : { chips: '<span class="bs-bt-egg-chip">不在袋里</span>', controls: renderPouchForm([child.id], carers, null, '托付育幼') })).join('')}</ul>
    </div>`;
}

function movePouchChildren(ctx, ids, name) {
  if (!name) {
    globalThis.toastr?.warning?.('请先选择接手角色。', '[BS BioTracker]');
    return;
  }
  const chatState = getChatState(ctx, getSettings(ctx));
  const result = applyToolCall(chatState, { name: 'bsTransferEgg', arguments: { childIds: ids, destination: { type: 'pouch', name } } });
  if (!result?.applied) globalThis.toastr?.warning?.(String(result?.message || '移交未生效'), '[BS BioTracker]');
  else if (result.unchanged) globalThis.toastr?.info?.('设置与当前相同，没有变动。', '[BS BioTracker]');
  else finalizeEggMutation(ctx, chatState, 'manual_pouch_transfer', `已把 ${ids.length} 名幼体交给${name}育幼`);
  return result;
}

/** 卵方与精方两页共用的点击；处理了回 true */
function handlePouchClick(ctx, event) {
  const button = event.target?.closest?.('[data-pouch-move], [data-pouch-return], [data-pouch-eggs]');
  if (!button) return false;
  event.preventDefault();
  if (button.dataset.pouchEggs) {
    selectedTrackName = button.dataset.pouchEggs;
    selectedTrackSubpage = 'experience';
    setView('track-char');
    renderStatusPanel(ctx);
    document.querySelector('#bs-bt-track-content .bs-bt-hatching-eggs')?.scrollIntoView({ block: 'nearest' });
  } else if (button.dataset.pouchReturn) movePouchChildren(ctx, [button.dataset.pouchReturn], button.dataset.pouchBearer);
  else movePouchChildren(ctx, button.dataset.pouchMove.split(','), button.closest('[data-pouch-form]').querySelector('[data-pouch-recipient]').value);
  return true;
}

function rememberPouchToggle(event) {
  const name = event.target?.dataset?.pouchList;
  if (name === undefined) return;
  if (event.target.open) openPouchLists.add(name);
  else openPouchLists.delete(name);
}

function finalizeEggMutation(ctx, chatState, reason, successMsg) {
  const content = document.getElementById('bs-bt-track-content');
  if (content) trackContentRenderCache.delete(content);
  recordChatStateSnapshot(ctx, chatState, { reason });
  saveSettings(ctx);
  renderStatusPanel(ctx);
  renderFullStatePage(ctx);
  updateMainFlowPrompt(ctx);
  if (successMsg) globalThis.toastr?.success?.(`[BS BioTracker] ${successMsg}`);
}

function updateEggRecipient(select) {
  const row = select.closest('[data-egg-picker]');
  row.querySelector('[data-egg-quick-action="pouch"]').hidden = select.selectedOptions[0]?.dataset.pouch !== 'true';
  row.querySelector('[data-egg-quick-action="brood"]').disabled = !select.value;
}

function quickEggCare(ctx, button) {
  const root = button.closest('[data-egg-quick]');
  const action = button.dataset.eggQuickAction;
  const select = root.querySelector('[data-egg-recipient]');
  if (action === 'self' || action === 'give') {
    const self = String(ctx?.name1 || '').trim();
    select.value = action === 'self' ? self : '';
    if (!select.value) select.value = '';
    updateEggRecipient(select);
    if (!select.value || select.selectedOptions[0]?.dataset.pouch === 'true') {
      root.querySelector('[data-egg-picker]').hidden = false;
      select.focus();
      return;
    }
  }
  const site = action === 'down' ? 'environment' : action === 'pouch' ? 'pouch' : 'brood';
  if (site !== 'environment' && !select.value) return;
  const args = { eggIds: [root.dataset.eggQuick], site };
  if (site !== 'environment') args.holder = select.value;
  return submitEggCare(ctx, args);
}

function applyManualEggCare(ctx, eggId, drawer) {
  const site = String(drawer?.querySelector('[data-egg-care-site]')?.value || 'environment');
  const holder = String(drawer?.querySelector('[data-egg-care-holder]')?.value || '').trim();
  const heat = String(drawer?.querySelector('[data-egg-care-heat]')?.value || 'season');
  if (site !== 'environment' && !holder) {
    globalThis.toastr?.warning?.('请先选择照护者。', '[BS BioTracker]');
    return;
  }
  // 携带中的蛋只调温时不传 site，明确传 environment 会被当成原地放下。
  const heatOnly = site === 'environment' && drawer?.dataset.currentSite === site;
  const args = {
    eggIds: [eggId],
    ...(!heatOnly ? { site } : {}),
    ...(site !== 'environment' ? { holder } : {}),
    ...(site === 'environment' ? { heat: heat === 'season' ? null : heat } : {}),
  };
  return submitEggCare(ctx, args);
}

// 孵法重复时引擎回 skipped，移巢与设备则回 unchanged。两者都不写快照。
function eggOperationUnchanged(result) {
  return result?.unchanged === true ||
    (result?.applied === false && result.message === 'bsIncubateEgg skipped: 这些蛋已经是这样孵了。');
}

function submitEggCare(ctx, args) {
  const chatState = getChatState(ctx, getSettings(ctx));
  const result = applyToolCall(chatState, { name: 'bsIncubateEgg', arguments: args });
  if (eggOperationUnchanged(result)) {
    globalThis.toastr?.info?.('设置与当前相同，没有变动。', '[BS BioTracker]');
    return result;
  }
  if (!result?.applied) {
    globalThis.toastr?.warning?.(String(result?.message || '照护设定未生效'), '[BS BioTracker]');
    return result;
  }
  finalizeEggMutation(ctx, chatState, 'manual_egg_care', '已更新孵蛋照护设置');
  return result;
}

function applyManualEggRepair(ctx, eggId, degree) {
  if (!['slight', 'significant', 'severe'].includes(degree)) return;
  const settings = getSettings(ctx);
  const chatState = getChatState(ctx, settings);
  const result = applyToolCall(chatState, { name: 'bsIncubateEgg', arguments: { eggIds: [eggId], repair: degree } });
  if (!result?.applied) {
    globalThis.toastr?.warning?.(String(result?.message || '修壳操作未生效'), '[BS BioTracker]');
    return result;
  }
  finalizeEggMutation(ctx, chatState, 'manual_egg_repair', `已完成${REPAIR_DEGREE_LABELS[degree]}修壳`);
  return result;
}

function applyManualEggTransfer(ctx, eggId, drawer) {
  const settings = getSettings(ctx);
  const chatState = getChatState(ctx, settings);
  const rawDest = String(drawer?.querySelector('[data-egg-transfer-dest]')?.value || '');
  let destination = null;
  if (rawDest.startsWith('nest:')) destination = { type: 'nest', nestId: rawDest.slice(5) };
  else if (rawDest.startsWith('carried:')) destination = { type: 'carried', name: rawDest.slice(8) };
  else if (rawDest === 'unknown') destination = { type: 'unknown' };
  else if (rawDest === 'new_nest') {
    const newName = String(drawer?.querySelector('[data-egg-new-nest-name]')?.value || '').trim();
    if (!newName) {
      globalThis.toastr?.warning?.('请填写新巢穴名称。', '[BS BioTracker]');
      return;
    }
    destination = newName;
  }
  const exchangeId = String(drawer?.querySelector('[data-egg-exchange-id]')?.value || '').trim();
  const actor = String(drawer?.querySelector('[data-egg-transfer-actor]')?.value || '').trim();
  const secret = Boolean(drawer?.querySelector('[data-egg-transfer-secret]')?.checked);
  const args = {
    eggIds: [eggId],
    destination,
    ...(exchangeId ? { exchangeEggIds: [exchangeId] } : {}),
    ...(actor ? { actor } : {}),
    ...(secret ? { secret: true } : {}),
  };
  const result = applyToolCall(chatState, { name: 'bsTransferEgg', arguments: args });
  if (eggOperationUnchanged(result)) {
    globalThis.toastr?.info?.('设置与当前相同，没有变动。', '[BS BioTracker]');
    return result;
  }
  if (!result?.applied) {
    globalThis.toastr?.warning?.(String(result?.message || '移巢／换卵未生效'), '[BS BioTracker]');
    return result;
  }
  finalizeEggMutation(ctx, chatState, 'manual_egg_transfer', `已完成${secret ? '秘密' : ''}${exchangeId ? '换卵' : '移巢'}`);
  return result;
}

function applyManualEggAwareness(ctx, eggId, personName, aware) {
  if (typeof toolsApi.setEggAwareness !== 'function') {
    globalThis.toastr?.warning?.('暂时无法更新知情权限，请重新加载扩展。', '[BS BioTracker]');
    renderStatusPanel(ctx);
    return;
  }
  const settings = getSettings(ctx);
  const chatState = getChatState(ctx, settings);
  const result = toolsApi.setEggAwareness(chatState, [eggId], personName, Boolean(aware));
  if (!result?.applied) {
    globalThis.toastr?.warning?.(String(result?.message || '知情权限更新未生效'), '[BS BioTracker]');
    renderStatusPanel(ctx);
    return;
  }
  finalizeEggMutation(ctx, chatState, 'manual_egg_awareness', `已更新 ${personName} 的知情权限`);
}

function applyManualNestAction(ctx, action, payload = {}) {
  const settings = getSettings(ctx);
  const chatState = getChatState(ctx, settings);
  const fnMap = {
    create: toolsApi.createNest,
    rename: toolsApi.renameNest,
    remove: toolsApi.removeNest,
    device: toolsApi.setNestDevice,
  };
  const fn = fnMap[action];
  if (typeof fn !== 'function') {
    globalThis.toastr?.warning?.('暂时无法管理巢穴和控温设备，请重新加载扩展。', '[BS BioTracker]');
    return;
  }
  let result;
  if (action === 'create') result = fn(chatState, payload.name);
  else if (action === 'rename') result = fn(chatState, payload.nestId, payload.name);
  else if (action === 'remove') result = fn(chatState, payload.nestId);
  else if (action === 'device') result = fn(chatState, payload.nestId, payload.heat);
  if (eggOperationUnchanged(result)) {
    globalThis.toastr?.info?.('设置与当前相同，没有变动。', '[BS BioTracker]');
    return result;
  }
  if (!result?.applied) {
    globalThis.toastr?.warning?.(String(result?.message || '巢穴操作未生效'), '[BS BioTracker]');
    return;
  }
  finalizeEggMutation(ctx, chatState, `manual_nest_${action}`, result.message || '已更新巢穴');
}

function renderTrackExperience(viewModel) {
  return `
    <div class="bs-bt-track-section">
      <div class="bs-bt-track-section-title">经历记录</div>
      <div class="bs-bt-track-meta">
        ${viewModel.experience.items
      .map(
        ([label, value]) =>
          `<div class="bs-bt-track-meta-row"><span class="bs-bt-track-meta-label">${escapeHtml(label)}</span><span class="bs-bt-track-meta-value">${escapeHtml(value)}</span></div>`,
      )
      .join('')}
      </div>
    </div>
    ${renderHatchingEggs(viewModel.experience.hatchingEggs)}
    ${renderNestManagerSection(viewModel.experience.eggManageContext, Boolean(viewModel.experience.hatchingEggs?.length))}
    ${renderTrackIntimacySection(viewModel)}
    ${renderTrackSkillSection(viewModel)}
    ${viewModel.experience.entrustHtml || ''}
    ${renderTrackLineageEntry(viewModel)}
  `;
}

/**
 * 经历页的子女入口：孩子卡原本整排铺在这里，资讯挤且看不出血缘。
 * 改成一句摘要 + 一个按钮，详情与关系都进族谱视窗看。
 */
function renderTrackLineageEntry(viewModel) {
  const children = Array.isArray(viewModel?.experience?.children) ? viewModel.experience.children : [];
  const name = String(viewModel?.name || '').trim();
  const frail = children.filter((child) => describeFrailChild(child)).length;
  const summary = children.length ? `共 ${children.length} 名子女${frail ? `（${frail} 名还体弱）` : ''}`
    : viewModel?.experience?.hatchingEggs?.length ? '待孵蛋尚未计入子女' : '暂无子女记录';
  return `
    <div class="bs-bt-track-section">
      <div class="bs-bt-track-section-title">血缘</div>
      <div class="bs-bt-track-meta">
        <div class="bs-bt-track-meta-row bs-bt-track-lineage-row">
          <span class="bs-bt-track-meta-label">${escapeHtml(summary)}</span>
          <button type="button" class="menu_button bs-bt-library-save" data-library-kind="egg" data-library-name="${escapeHtml(name)}" title="把这名卵方的基础资料存进全域角色库，别的聊天可在注册页带入">存入角色库</button>
          <button type="button" class="menu_button bs-bt-lineage-open" data-lineage-center="${escapeHtml(name)}">族谱</button>
        </div>
      </div>
    </div>
  `;
}

const LINEAGE_ID = 'bs-bt-lineage';

// 族谱的体型：已注册角色照追踪页的写法；路人父亲只在子女记录里记过体型时才显示；未注册的孩子不显示
function lineageBodySizeRow(node) {
  const alt = formatAltFormBodySizeLabel(node);
  const altRow = alt ? [['变化态体型', alt]] : [];
  if (node.kind === 'character' || (node.kind === 'sire' && typeof node.bodySize === 'number')) return [['体型', formatCharacterBodySizeLabel(node)], ...altRow];
  if (node.kind === 'unregistered' && typeof node.bodySize === 'number') return [['体型', `${formatCharacterBodySizeLabel(node)}（据子女记录）`], ...altRow];
  return [];
}

function lineageDetailRows(node) {
  if (!node) return '';
  const rows = [
    ...(lineageViewCache?.realisticWorld
      ? [['阶段', node.lifeStage || '未知']]
      : [['种族', node.raceLabel || '未知'], ['血脉', node.bloodlineLabel || '未知']]),
    ['性别', node.gender || '—'],
    ['年龄', node.ageLabel || '未知'],
    ...lineageBodySizeRow(node),
    // 配偶与中心同一世代，不是「本人」
    ['世代', node.generation === 0 ? (node.isCenter ? '本人' : '同辈') : (node.generation < 0 ? `上${Math.abs(node.generation)}代` : `下${node.generation}代`)],
    ['亲代', node.geneticParents.map((item) => `${item.relation}：${item.name}`).join('、') || '无记录'],
    ['子代', node.children.map((item) => item.name).join('、') || '无记录'],
  ];
  // 代孕分开列：承载者不是遗传亲代，混进亲代那行会让血统看起来多一个人
  if (node.carriers.length > 0) rows.push(['孕育者', `${node.carriers.map((item) => item.name).join('、')}（代孕承载）`]);
  if (node.carriedChildren.length > 0) rows.push(['代孕承载', node.carriedChildren.map((item) => item.name).join('、')]);
  // 衍生转化（1.5.0）：转化者不是亲代，另列；括号里照模型写的方式原文与新衍生
  const transformText = (item) => `${item.name}（${[item.method, item.to || '去掉衍生'].filter(Boolean).join('，')}）`;
  if (node.transformedBy?.length) rows.push(['转化者', node.transformedBy.map(transformText).join('、')]);
  if (node.transformed?.length) rows.push(['转化了', node.transformed.map(transformText).join('、')]);
  if (node.kind === 'unregistered') rows.push(['状态', '未注册（仅作为亲代出现）']);
  if (node.kind === 'sire') rows.push(['状态', '已建档的精方']);
  // 只在亲代那行空着时才补这句：有亲代时它是废话，没亲代时它是唯一线索，
  // 说明这人确实在故事里出生过，只是上一代被深度截断或没登记。
  if (node.kind === 'character' && node.childId && node.parents.length === 0) {
    rows.push(['出身', '在本故事中出生（上代未显示）']);
  }
  if (Array.isArray(node.extraSources) && node.extraSources.length > 0) {
    rows.push(['其他来源', `${node.extraSources.join('、')}（嵌合体，仅首位连线）`]);
  }
  if (node.birth) rows.push(['出生', describeBirthRecord(node.birth)]);
  if (node.incubation) {
    const incubationText = describeChildIncubation(node.incubation);
    if (incubationText) rows.push(['孵育', incubationText]);
  }
  if (node.pouchCare) {
    const { holder } = node.pouchCare;
    const past = describePouchCaregivers(node.pouchCare);
    if (holder || past) rows.push(['袋内育幼', [holder ? `现在由${holder}育幼` : '已经离袋', past].filter(Boolean).join('；')]);
  }
  if (node.secrecy) {
    const known = Array.isArray(node.secrecy.knownBy) ? node.secrecy.knownBy.filter(Boolean) : [];
    rows.push(['秘密移蛋', known.length > 0 ? `知情：${known.join('、')}` : '尚无他人知情']);
  }
  if (node.prenatalSummary) rows.push(['孕期', describePrenatalSummary(node.prenatalSummary)]);
  return rows
    .map(([label, value]) => `<div class="bs-bt-lineage__detail-row"><span class="bs-bt-lineage__detail-label">${escapeHtml(label)}</span><span class="bs-bt-lineage__detail-value">${escapeHtml(String(value))}</span></div>`)
    .join('');
}

/**
 * 肖像牌上的字：没有头像素材，用名字压缩成两格。
 * 只取一个字会撞——「祖母」与「祖父」都会变成「祖」，族谱上分不出谁是谁。
 * 拉丁名取各段字首（John Smith → JS），其余（含中日韩）取前两个字。
 */
function lineageInitial(name) {
  const text = String(name || '').trim();
  if (!text) return '?';
  if (/^[a-z0-9][a-z0-9\s._'-]*$/i.test(text)) {
    const words = text.split(/[\s._-]+/).filter(Boolean);
    if (words.length > 1) return (words[0][0] + words[1][0]).toUpperCase();
    return text.slice(0, 2).toUpperCase();
  }
  return [...text].slice(0, 2).join('');
}

const LINEAGE_SEX_GLYPHS = { 男: '♂︎', 女: '♀︎', 雄: '♂︎', 雌: '♀︎' };

function lineageSexGlyph(node) {
  const gender = String(node?.gender || '').trim();
  if (!gender) return '';
  for (const [key, glyph] of Object.entries(LINEAGE_SEX_GLYPHS)) {
    if (gender.includes(key)) return glyph;
  }
  return '⚥';
}

function renderLineageCard(node, realistic = false) {
  const sex = lineageSexGlyph(node);
  // 写实世界全是人类，种族图示与「人类」一行都不带资讯：改用人生阶段（精方／卵方与按年龄分段）。
  // 没有对应图示（自订或未知种族、判断不出阶段）时退回姓名首字
  const icon = realistic
    ? lifeStageIconSvg(node.lifeStage)
    : raceIconSvg({ race: node.race, bloodline: node.bloodline, motherBloodline: node.tieBloodline, paternalTie: node.paternalTie === true, derivedType: node.derivedType, label: node.raceLabel });
  const sub = (realistic ? node.lifeStage : node.raceLabel) || (node.kind === 'unregistered' ? '未注册' : '—');
  const bloodlineLabel = realistic ? '' : node.bloodlineLabel;
  return `
    <button type="button"
      class="bs-bt-lineage__card${node.isCenter ? ' is-center' : ''}${node.kind === 'unregistered' ? ' is-ghost' : ''}"
      data-lineage-node="${escapeHtml(node.id)}"
      ${node.hasDetail ? '' : 'disabled'}>
      <span class="bs-bt-lineage__portrait${icon ? ' has-icon' : ''}">
        ${icon || `<span class="bs-bt-lineage__initial">${escapeHtml(lineageInitial(node.displayName))}</span>`}
        ${sex ? `<span class="bs-bt-lineage__sex">${sex}</span>` : ''}
      </span>
      <span class="bs-bt-lineage__card-name">${escapeHtml(node.displayName)}</span>
      <span class="bs-bt-lineage__card-sub">${escapeHtml(sub)}</span>
      ${bloodlineLabel ? `<span class="bs-bt-lineage__card-sub" title="${escapeHtml(bloodlineLabel)}">${escapeHtml(bloodlineLabel)}</span>` : ''}
      <span class="bs-bt-lineage__card-age">${escapeHtml(node.ageLabel || '')}</span>
      ${node.isCenter ? '<span class="bs-bt-lineage__badge">本人</span>' : ''}
    </button>
  `;
}

/** 一丛手足共用的亲代标注，兼作连接线的起点 */
function renderLineageCluster(cluster, realistic = false) {
  const caption = cluster.parents
    .map((item) => `${item.relation} ${item.name}`)
    .join(' × ');
  return `
    <div class="bs-bt-lineage__cluster">
      ${caption ? `<div class="bs-bt-lineage__cluster-parents">${escapeHtml(caption)}</div>` : ''}
      <div class="bs-bt-lineage__cluster-cards${caption ? ' has-link' : ''}">
        ${cluster.nodes.map((node) => renderLineageCard(node, realistic)).join('')}
      </div>
    </div>
  `;
}

function renderLineageChart(view) {
  if (view.empty) {
    return `<div class="bs-bt-lineage__empty">找不到 ${escapeHtml(view.centerName)} 的血缘记录。</div>`;
  }
  return view.generations
    .map((row) => `
      <div class="bs-bt-lineage__row">
        <div class="bs-bt-lineage__row-label"><span>${escapeHtml(row.label)}</span></div>
        <div class="bs-bt-lineage__row-scroll">
          <div class="bs-bt-lineage__clusters">
            ${row.clusters.map((cluster) => renderLineageCluster(cluster, view.realisticWorld)).join('')}
          </div>
        </div>
      </div>
    `)
    .join('');
}

let lineageViewCache = null;

function selectLineageNode(nodeId) {
  const root = document.getElementById(LINEAGE_ID);
  if (!root || !lineageViewCache) return;
  const node = lineageViewCache.nodes.find((item) => item.id === nodeId) || null;
  const related = new Set(node ? relatedNodeIds(lineageViewCache, nodeId) : []);
  root.classList.toggle('has-selection', Boolean(node));
  root.querySelectorAll('[data-lineage-node]').forEach((cell) => {
    const id = cell.dataset.lineageNode;
    cell.classList.toggle('is-selected', Boolean(node) && id === nodeId);
    cell.classList.toggle('is-related', related.has(id));
  });
  const detail = root.querySelector('.bs-bt-lineage__detail');
  if (!detail) return;
  // 父方（精方或路人）可以直接开精方表单；路人以子女记录的父方快照预填
  const isSireCandidate = node && (node.kind === 'sire' || (node.kind === 'unregistered' && node.lifeStage === '精方'));
  const sireAction = isSireCandidate
    ? `<button type="button" class="menu_button bs-bt-lineage__sire" data-lineage-sire="${escapeHtml(node.id)}">${node.kind === 'sire' ? '变量' : '建立精方档案'}</button>`
    : '';
  detail.innerHTML = node
    ? `<div class="bs-bt-lineage__detail-title">${escapeHtml(node.displayName)}</div>${lineageDetailRows(node)}${sireAction}`
    : '<div class="bs-bt-lineage__detail-title">选择一个人查看详情</div>';
}

/** 族谱或胎儿卡的父方 → 共用注册页（未建档预选精方，已有卵方进入补登精方确认） */
function openSireFormWithPrefill(ctx, name, prefill, sourceLabel) {
  closeLineageWindow();
  setView('register');
  renderRegisterChildSourceOptions(ctx);
  setRegisterTab('registry');
  loadSireIntoForm(ctx, name, prefill);
  const chatState = getChatState(ctx, getSettings(ctx));
  const identity = resolvePersonIdentity(chatState, name);
  setRegisterStatus(identity.isPureEgg
    ? `已带入 ${name} 在${sourceLabel}里的资料；该角色已有卵方档案，可直接补登精方身份（保留既有共用资料）。`
    : `已带入 ${name} 在${sourceLabel}里的父方资料，已预选精方身份；确认后按「注册精方角色」。`);
}

function openSireFormFromLineage(ctx, nodeId) {
  const node = lineageViewCache?.nodes.find((item) => item.id === nodeId);
  if (!node?.name) return;
  // 已建档的精方和卵方一样到变量页修改
  if (node.kind === 'sire') {
    showFullStateSire(ctx, node.name);
    return;
  }
  openSireFormWithPrefill(ctx, node.name, {
    race: node.race,
    bloodline: node.bloodline,
    bloodlineSource: node.bloodlineSource,
    derivedType: node.derivedType,
    bodySize: node.bodySize,
    age: node.age,
  }, '子女记录');
}

/** 胎儿卡的父方按钮：已建档开统一追踪页，否则带这胎的父方快照开表单 */
function openSireFromFetusCard(ctx, name, embryoId) {
  const chatState = getChatState(ctx, getSettings(ctx));
  if (getSireRecord(chatState, name)) {
    selectedTrackName = name;
    if (resolvePersonIdentity(chatState, name).isPureSire && selectedTrackSubpage === 'pregnancy') {
      selectedTrackSubpage = 'overview';
    }
    renderStatusPanel(ctx);
    setView('track-char');
    return;
  }
  const fetuses = chatState.characters?.[selectedTrackName]?.profile?.pregnant?.fetuses || [];
  const fetus = fetuses.find((item) => String(item?.embryoId) === String(embryoId));
  openSireFormWithPrefill(ctx, name, {
    race: fetus?.fatherRace,
    bloodline: fetus?.fatherBloodline,
    bloodlineSource: fetus?.fatherBloodlineSource,
    derivedType: fetus?.fatherDerivedType,
    bodySize: fetus?.fatherBodySize,
  }, '胎儿记录');
}

function ensureLineageWindow(ctx) {
  let root = document.getElementById(LINEAGE_ID);
  // 族谱开在装置萤幕里，和机制说明阅读器一样盖满萤幕、跟着装置移动与缩放；
  // 萤幕不存在时（面板尚未挂载）才退回整页
  const host = document.getElementById('bs-bt-doc-viewer')?.parentElement || document.getElementById(MODAL_ID) || document.body;
  if (root) {
    if (host && root.parentElement !== host) host.appendChild(root);
    return root;
  }
  root = document.createElement('div');
  root.id = LINEAGE_ID;
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-label', '族谱');
  // 退回整页时拿不到面板作用域的主题变数，所以仍自带主题 class
  root.className = `bs-bt-lineage theme-${getSettings(ctx).theme || 'retro'}`;
  root.innerHTML = `
    <div class="bs-bt-lineage__head">
      <div class="bs-bt-lineage__title"></div>
      <div class="bs-bt-lineage__hint">点选查看关系</div>
      <button type="button" class="bs-bt-lineage__close" aria-label="返回">×</button>
    </div>
    <div class="bs-bt-lineage__body">
      <div class="bs-bt-lineage__chart"></div>
      <div class="bs-bt-lineage__detail"></div>
    </div>
  `;
  host.appendChild(root);
  root.querySelector('.bs-bt-lineage__close')?.addEventListener('click', () => closeLineageWindow());
  root.querySelector('.bs-bt-lineage__chart')?.addEventListener('click', (event) => {
    const cell = event.target?.closest?.('[data-lineage-node]');
    if (!cell || cell.disabled) return;
    selectLineageNode(cell.dataset.lineageNode);
  });
  root.querySelector('.bs-bt-lineage__detail')?.addEventListener('click', (event) => {
    const button = event.target?.closest?.('[data-lineage-sire]');
    if (button) openSireFormFromLineage(ctx, button.dataset.lineageSire);
  });
  return root;
}

function centerLineageCard(root) {
  const card = root?.querySelector('.bs-bt-lineage__card.is-center');
  const scroller = card?.closest?.('.bs-bt-lineage__row-scroll');
  if (!card || !scroller) return;
  // scrollIntoView 会继续捲动外层 ST 页面；Android 浏览器因此可能把全屏族谱推离视窗。
  // 这里只移动该世代自己的横向卷轴。
  const cardRect = card.getBoundingClientRect();
  const scrollRect = scroller.getBoundingClientRect();
  const left = Math.max(0, scroller.scrollLeft
    + cardRect.left - scrollRect.left
    - (scrollRect.width - cardRect.width) / 2);
  if (typeof scroller.scrollTo === 'function') scroller.scrollTo({ left, behavior: 'auto' });
  else scroller.scrollLeft = left;
}

function closeLineageWindow() {
  const root = document.getElementById(LINEAGE_ID);
  if (!root) return;
  root.classList.remove('is-open', 'has-selection');
  lineageViewCache = null;
}

function openLineageWindow(ctx, centerName) {
  const settings = getSettings(ctx);
  const chatState = getChatState(ctx, settings);
  const view = buildLineageView(chatState, centerName);
  // 写实世界可能绑在角色卡上，按这个聊天的生效设定判断
  view.realisticWorld = isRealisticWorld(getEffectiveSettings(ctx, settings));
  lineageViewCache = view;
  const root = ensureLineageWindow(ctx);
  root.className = `bs-bt-lineage theme-${settings.theme || 'retro'}`;
  if (!document.getElementById('bs-bt-doc-viewer')?.parentElement?.contains(root)) root.classList.add('is-fullscreen');
  root.querySelector('.bs-bt-lineage__title').textContent = `${centerName} 的血缘`;
  root.querySelector('.bs-bt-lineage__chart').innerHTML = renderLineageChart(view);
  root.classList.add('is-open');
  selectLineageNode(view.empty ? null : view.centerId);
  // 窄屏上每一代各自横向卷动，开窗时只把中心角色所在的这一列卷到中央。
  centerLineageCard(root);
}

/**
 * 时间轴（认知纪录与胎儿事件）的卷动位置与展开的条目：追踪页会定时重绘，重绘前记下、重绘后套回，
 * 读到一半的抽屉才不会自己收回去。同一个角色的几条时间轴按 aria-label 分开记。
 */
function rememberCognitionTimeline(content) {
  const timelines = [...(content?.querySelectorAll('.bs-bt-cognition-timeline') || [])];
  for (const timeline of timelines) {
    const owner = timeline.dataset.cognitionOwner;
    if (!owner || timeline.dataset.cognitionRestorePending || !timeline.getClientRects().length) continue;
    const views = cognitionTimelineViews.get(owner) || {};
    views[timeline.getAttribute('aria-label') || ''] = {
      scrollTop: timeline.scrollTop,
      expanded: new Set([...timeline.querySelectorAll('[data-timeline-entry]')]
        .filter((entry) => entry.open).map((entry) => entry.dataset.timelineEntry)),
    };
    cognitionTimelineViews.set(owner, views);
  }
  while (cognitionTimelineViews.size > 50) cognitionTimelineViews.delete(cognitionTimelineViews.keys().next().value);
}

function restoreCognitionTimeline(content, owner) {
  for (const timeline of content.querySelectorAll('.bs-bt-cognition-timeline')) {
    timeline.dataset.cognitionOwner = owner;
    // A hidden page has no scroll range; restore only after setView makes it visible.
    if (!timeline.getClientRects().length) {
      timeline.dataset.cognitionRestorePending = 'true';
      continue;
    }
    delete timeline.dataset.cognitionRestorePending;
    const state = cognitionTimelineViews.get(owner)?.[timeline.getAttribute('aria-label') || ''];
    const entries = [...timeline.querySelectorAll('[data-timeline-entry]')];
    entries.forEach((entry) => { entry.open = state?.expanded.has(entry.dataset.timelineEntry) ?? false; });
    timeline.scrollTop = state?.scrollTop || 0;
    timeline.addEventListener('scroll', () => {
      if (timeline.isConnected) rememberCognitionTimeline(content);
    }, { passive: true });
    entries.forEach((entry) => entry.addEventListener('toggle', () => {
      if (entry.isConnected) rememberCognitionTimeline(content);
    }));
  }
}

/** 认知纪录附带的心理变化：「心理：受孕意愿 +5、育儿信心 −2」 */
function describeCognitionPsychology(effects) {
  const entries = Object.entries(effects && typeof effects === 'object' ? effects : {}).filter(([, delta]) => Number(delta));
  if (entries.length === 0) return '';
  return `心理：${entries.map(([field, delta]) => `${MOOD_AXIS_LABELS_V183[field] || PSY_AXIS_LABELS[field] || field} ${Number(delta) > 0 ? '+' : '−'}${Math.abs(Number(delta))}`).join('、')}`;
}

function renderCognitionTimeline(records, earlier = '') {
  if (!records.length && !earlier) return '<div class="bs-bt-track-description-empty">暂无认知纪录；不代表角色相信未孕。</div>';
  const methodLabels = { test: '检测', prenatal: '诊察', perception: '感知', informed: '告知', guess: '猜测', experience: '经历' };
  return `${earlier ? `<div class="bs-bt-track-description-empty">${escapeHtml(earlier)}</div>` : ''}
  ${renderTimelineLegend(COGNITION_LEGEND)}
  <div class="bs-bt-cognition-timeline" tabindex="0" role="region" aria-label="认知纪录时间轴">
    <ol class="bs-bt-cognition-timeline-list">
      ${records.map((item, index) => `<li class="bs-bt-cognition-timeline-stop is-method-${escapeHtml(item.method)}">
        <details class="bs-bt-track-card bs-bt-cognition-entry" data-timeline-entry="${escapeHtml(JSON.stringify([item.id ?? null, item.sequence ?? index, item.time, item.method]))}">
          <summary class="bs-bt-track-card-title"><span>${item.pin ? PIN_BADGE_HTML : ''}${escapeHtml(item.time)} · ${escapeHtml(methodLabels[item.method] || item.method)}</span></summary>
          <div class="bs-bt-track-card-note">${escapeHtml(item.content)}</div>
          ${describeCognitionPsychology(item.psychology) ? `<div class="bs-bt-track-card-note bs-bt-fetal-event-effect">${escapeHtml(describeCognitionPsychology(item.psychology))}</div>` : ''}
        </details>
      </li>`).join('')}
    </ol>
  </div>`;
}

/** 日记一页：日期当标题、右上页码；内文照原本的分行分段，每段首行缩排，便于阅读 */
function renderDiaryPage(item, index, total) {
  const paragraphs = String(item?.content || '').split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  return `<article class="bs-bt-diary-page">
    <header class="bs-bt-diary-head">
      <span class="bs-bt-diary-date">${escapeHtml(item?.time || `日记 ${index + 1}`)}</span>
      ${item?.dateLabel && !String(item?.time || '').includes(String(item.dateLabel)) ? `<span class="bs-bt-diary-calendar" title="写下时的历法日期">${escapeHtml(item.dateLabel)}</span>` : ''}
      ${total > 1 ? `<span class="bs-bt-diary-folio">${index + 1} / ${total}</span>` : ''}
    </header>
    <div class="bs-bt-diary-body">${paragraphs.map((line) => `<p>${escapeHtml(line)}</p>`).join('') || '<p></p>'}</div>
  </article>`;
}

function renderTrackDiary(viewModel, ctx = getContextSafe(), chatState = null) {
  const effectiveChat = chatState || (ctx ? getChatState(ctx, getSettings(ctx)) : null);
  const diaryEnabled = viewModel.diary?.enabled !== false;
  const entries = Array.isArray(viewModel.diary?.entries) ? viewModel.diary.entries : [];
  const ownerKey = `${ctx ? getChatKey(ctx) : ''}::${viewModel.name}`;
  const selectedContextId = selectedMoodContextByOwner.get(ownerKey) || '';
  const cognitionTimelineHtml = renderCognitionTimeline(viewModel.description?.cognitionRecords || [], viewModel.description?.cognitionEarlier || '');
  const diarySectionHtml = diaryEnabled
    ? renderCardCarouselSection(
      '日记',
      entries,
      (item, index) => renderDiaryPage(item, index, entries.length),
      '当前无日记记录',
      'diary',
    )
    : '';
  return renderV183MoodTab({
    chatState: effectiveChat,
    ctx,
    name: viewModel.name,
    role: 'female',
    selectedContextId,
    cognitionTimelineHtml,
    diarySectionHtml,
    pinBadgeHtml: PIN_BADGE_HTML,
  });
}

function renderTrackDebug(viewModel, fetalTalentHtml = '', sireCheatHtml = '') {
  const immune = viewModel.debug?.immune || {};
  const isHere = viewModel.debug?.isHere !== false;
  const counts = viewModel.debug?.counts || {};
  const hasConceptionState = Boolean(viewModel.debug?.hasConceptionState);
  const gestationModifier = viewModel.debug?.gestationModifier || {};
  const derivedType = String(viewModel.debug?.derivedType || '').trim();
  const currentStage = viewModel.base?.stage || '';
  const currentBlockageKey = String(viewModel.debug?.blockage?.key || '');
  const currentAccelerationKey = String(viewModel.debug?.acceleration?.key || '');
  const boons = viewModel.debug?.boons || {};
  const blockageExemptions = derivedType ? new Set(getDerivedTypeMetabolismExemptions(derivedType)) : new Set();
  // 泄意、食意的症状落在底下的池（1.5.4）；1.8.1 起四池都能落
  const SYMPTOM_POOLS = { blockage: ['stool', 'urine', 'food', 'thirst'], acceleration: ['urine', 'stool', 'thirst', 'food'] };
  const POOL_PARENTS = { urine: 'excretion', stool: 'excretion', food: 'hunger', thirst: 'hunger' };
  const symptomKeysFor = (type) => {
    const keys = [
      ...SYMPTOM_POOLS[type].filter((pool) => !blockageExemptions.has(POOL_PARENTS[pool])),
      ...METABOLISM_DISPLAY_ORDER.filter((key) => !['excretion', 'hunger'].includes(key) && !blockageExemptions.has(key)),
    ];
    if (derivedType) keys.push('fluxPositive', 'fluxNegative');
    return keys;
  };
  const blockageKeys = symptomKeysFor('blockage');
  const blockageOptions = [
    `<option value=""${currentBlockageKey ? '' : ' selected'}>无</option>`,
    ...blockageKeys.map((key) =>
      `<option value="${escapeHtml(key)}"${currentBlockageKey === key ? ' selected' : ''}>${escapeHtml(DEBUG_BLOCKAGE_LABELS[key] || key)}</option>`,
    ),
  ].join('');
  const accelerationOptions = [
    `<option value=""${currentAccelerationKey ? '' : ' selected'}>无</option>`,
    ...symptomKeysFor('acceleration').map((key) =>
      `<option value="${escapeHtml(key)}"${currentAccelerationKey === key ? ' selected' : ''}>${escapeHtml(DEBUG_BLOCKAGE_LABELS[key] || key)}</option>`,
    ),
  ].join('');
  const needBoonOptions = [
    `<option value=""${boons.need ? '' : ' selected'}>无</option>`,
    ...[...new Set([...(boons.needKeys || []), boons.need].filter(Boolean))].map((key) =>
      `<option value="${escapeHtml(key)}"${boons.need === key ? ' selected' : ''}>${escapeHtml(DEBUG_BOON_LABELS[key] || key)}</option>`,
    ),
  ].join('');

  const hasProtectedPregnancyState = hasConceptionState || ['胚前期', '孕早期', '孕中期', '孕晚期', '临产期', '逾期', '延产期', '产兆前驱', '第一产程', '第二产程', '第三产程'].includes(currentStage);
  const canEnterProdromal = ['孕晚期', '临产期', '逾期', '延产期'].includes(currentStage);
  const isProdromal = currentStage === '产兆前驱';
  const prodromalOrigin = String(viewModel.pregnancy?.prodromalOriginStage || '');
  const canExtendPregnancy = currentStage === '逾期' || (isProdromal && (prodromalOrigin === '逾期' || prodromalOrigin === '延产期'));
  const canInducePregnancy = currentStage === '延产期';
  const extensionCount = Math.max(0, Number(viewModel.pregnancy?.extensionCount) || 0);
  const uterineAtony = Math.max(0, Number(viewModel.pregnancy?.uterineAtony) || 0);
  const canSetProdromal = canEnterProdromal || isProdromal;
  const prodromalProgress = isProdromal && Number(viewModel.overview?.stageProgress?.max) > 0
    ? Math.round(Math.max(0, Math.min(100, (Number(viewModel.overview.stageProgress.value) / Number(viewModel.overview.stageProgress.max)) * 100)))
    : 0;

  const phaseOptions = ['卵泡期', '排卵期', '黄体期', '月经期', '乏情期', '假孕期', '产后恢复'].map(phase =>
    `<option value="${phase}"${currentStage === phase ? ' selected' : ''}>${phase}</option>`
  ).join('');

  const defaultFather = String(getContextSafe()?.name1 || '').trim();
  if (debugInjectDraft.owner !== selectedTrackName) {
    debugInjectDraft = {
      ...debugInjectDraft,
      owner: selectedTrackName,
      mode: (currentStage === '胚前期' || currentStage === '孕早期') ? 'superfetation' : 'normal',
      father: defaultFather,
      hostFetusIndex: '',
    };
  }
  const debugFetuses = Array.isArray(viewModel.debug?.fetuses) ? viewModel.debug.fetuses : [];
  const implantedFetuses = debugFetuses.filter((fetus) => !fetus.pendingImplantation);
  const canStartNewPregnancy = !hasConceptionState;
  const canWombReturn = canStartNewPregnancy && ['卵泡期', '排卵期', '黄体期', '月经期', '乏情期', '无经期'].includes(currentStage);
  const canAddDuringPregnancy = (currentStage === '胚前期' || currentStage === '孕早期') && implantedFetuses.length > 0;
  // 孕中孕宿主：五种胚型都可以（1.5.2 起，canHostNested 照 canHostNestedPregnancy）；卵生、卵胎生、胎转卵生的内胎会被封住，随宿主一起娩出
  const nestedHostFetuses = implantedFetuses.filter((fetus) => fetus.canHostNested);
  const conceptionModes = {
    normal: { label: '一般受孕', available: canStartNewPregnancy, description: '建立新的受精／妊娠状态；孕龄 0 代表尚未着床。' },
    surrogacy: { label: '代孕／托卵',
      available: canStartNewPregnancy || canAddDuringPregnancy,
      description: canAddDuringPregnancy
        ? '保留原胎并植入外源胚胎；新胎同时标记代孕与异期复孕。'
        : '由当前角色承载，胎儿母源归属于指定卵源。',
    },
    womb_return: { label: '胎内回归', available: canWombReturn, description: '跳过回归期，直接从胚前期第 1 天开始；已登记回归者会被冻结。' },
    superfetation: { label: '异期受孕', available: canAddDuringPregnancy, description: '仅限胚前期、孕早期；保留原胎并加入一批等待着床的新胚胎。' },
    nested: { label: '孕中孕', available: canAddDuringPregnancy && nestedHostFetuses.length > 0, description: '仅限胚前期、孕早期；必须指定一颗已着床的胎儿作为宿主（五种胚型皆可；卵生、卵胎生、胎转卵生宿主会把内胎封住，随宿主一起娩出）。' },
  };
  const requestedMode = Object.prototype.hasOwnProperty.call(conceptionModes, debugInjectDraft.mode) ? debugInjectDraft.mode : 'normal';
  const fallbackMode = Object.keys(conceptionModes).find((key) => conceptionModes[key].available) || requestedMode;
  const conceptionMode = conceptionModes[requestedMode].available ? requestedMode : fallbackMode;
  debugInjectDraft.mode = conceptionMode;
  const selectedMode = conceptionModes[conceptionMode];
  const isAdditionalSurrogacy = conceptionMode === 'surrogacy' && hasConceptionState;
  const modeOptions = Object.entries(conceptionModes).map(([key, item]) =>
    `<option value="${key}"${conceptionMode === key ? ' selected' : ''}${item.available ? '' : ' disabled'}>${escapeHtml(item.label)}${item.available ? '' : '（当前不可用）'}</option>`
  ).join('');
  const fatherValue = escapeHtml(debugInjectDraft.father || defaultFather);
  const raceValue = escapeHtml(debugInjectDraft.race || '人类');
  const countValue = escapeHtml(debugInjectDraft.fetusCount || '1');
  const gendersValue = escapeHtml(debugInjectDraft.genders || '女');
  const daysValue = escapeHtml(debugInjectDraft.equivalentDays || '0');
  const providerValue = escapeHtml(debugInjectDraft.provider || '');
  const providerRaceValue = escapeHtml(debugInjectDraft.providerRace || '');
  const secondaryProviderValue = escapeHtml(debugInjectDraft.secondaryProvider || '');
  const secondaryProviderRaceValue = escapeHtml(debugInjectDraft.secondaryProviderRace || '');
  const returnerValue = escapeHtml(debugInjectDraft.returner || '');
  const returnerRaceValue = escapeHtml(debugInjectDraft.returnerRace || '');
  const selectedHostIndex = nestedHostFetuses.some((fetus) => String(fetus.index) === String(debugInjectDraft.hostFetusIndex))
    ? String(debugInjectDraft.hostFetusIndex)
    : String(nestedHostFetuses[0]?.index ?? '');
  debugInjectDraft.hostFetusIndex = selectedHostIndex;
  const hostOptions = nestedHostFetuses.map((fetus) =>
    `<option value="${fetus.index}"${selectedHostIndex === String(fetus.index) ? ' selected' : ''}>胎 ${fetus.index + 1}｜${escapeHtml(fetus.embryoType)}｜${escapeHtml(fetus.fathers)}｜${escapeHtml(fetus.gender)}｜${escapeHtml(fetus.race)}</option>`
  ).join('');
  const modifierDraftActive = debugGestationModifierDraft.owner === selectedTrackName;
  const modifierNameValue = escapeHtml(modifierDraftActive ? debugGestationModifierDraft.name : (gestationModifier.name || ''));
  const modifierMultiplierValue = escapeHtml(modifierDraftActive ? debugGestationModifierDraft.multiplier : String(gestationModifier.multiplier ?? 1));
  const modifierDescriptionValue = escapeHtml(modifierDraftActive ? debugGestationModifierDraft.description : (gestationModifier.description || ''));
  // 胎位调试列出全部胎儿（含未揭晓的），下标即完整阵列下标
  const positionFetusOptions = implantedFetuses.map((fetus) =>
    `<option value="${fetus.index}">胎 ${fetus.index + 1}｜${escapeHtml(fetus.positionText)}${fetus.isPresenting ? '（先露）' : ''}｜${Math.round(fetus.tendencyAngle)}°</option>`
  ).join('');
  const descentOptions = [['', '保持不变'], ['-3', '-3 顶到宫顶'], ['-2', '-2 宫中'], ['-1', '-1 子宫低位'], ['0', '0 入盆'], ['1', '1 进入产道'], ['2', '2 着冠'], ['3', '3 先露部已出']]
    .map(([value, label]) => `<option value="${value}">${label}</option>`).join('');
  const debugRacePalette = () => '';
  return `
    <div class="bs-bt-track-section">
      <div class="bs-bt-track-section-title">快捷调试</div>
      <div class="bs-bt-track-debug-list">
        <button type="button" class="bs-bt-track-debug-button${immune.metabolism ? ' is-active' : ''}" data-debug-immune="metabolism">
          <span class="bs-bt-track-debug-title">代谢免疫</span>
          <span class="bs-bt-track-debug-state">${immune.metabolism ? 'ON' : 'OFF'}</span>
        </button>
        <button type="button" class="bs-bt-track-debug-button${immune.miscarriage ? ' is-active' : ''}" data-debug-immune="miscarriage">
          <span class="bs-bt-track-debug-title">流产免疫</span>
          <span class="bs-bt-track-debug-state">${immune.miscarriage ? 'ON' : 'OFF'}</span>
        </button>
        <button type="button" class="bs-bt-track-debug-button${immune.realisticLabor ? ' is-active' : ''}" data-debug-immune="realisticLabor">
          <span class="bs-bt-track-debug-title">真实产程</span>
          <span class="bs-bt-track-debug-state">${immune.realisticLabor ? 'ON' : 'OFF'}</span>
        </button>
        <button type="button" class="bs-bt-track-debug-button${immune.crossSpecies ? ' is-active' : ''}" data-debug-immune="crossSpecies" title="任何物种的种都怀得上：跨种与胚型不同都不加受精难度；不受雄核、雌核约束，孩子一律混血；血脉比例相同时（胚型、伴生卵、族谱图示）随父方">
          <span class="bs-bt-track-debug-title">万族相容</span>
          <span class="bs-bt-track-debug-state">${immune.crossSpecies ? 'ON' : 'OFF'}</span>
        </button>
        <button type="button" class="bs-bt-track-debug-button${immune.painPleasure ? ' is-active' : ''}" data-debug-immune="painPleasure" title="分娩、妊娠、月经的刺激在正文中按原强度描写为快感；身体负担、产程与性欲照常结算">
          <span class="bs-bt-track-debug-title">痛即为爽</span>
          <span class="bs-bt-track-debug-state">${immune.painPleasure ? 'ON' : 'OFF'}</span>
        </button>
        <button type="button" class="bs-bt-track-debug-button${immune.lactating ? ' is-active' : ''}" data-debug-immune="lactating" title="产乳体质：不怀孕也照产后的量产乳，怀孕与产后再叠一份">
          <span class="bs-bt-track-debug-title">产乳体质</span>
          <span class="bs-bt-track-debug-state">${immune.lactating ? 'ON' : 'OFF'}</span>
        </button>
        ${(isProlapseEnabled() || isAnalProlapseEnabled()) ? `<button type="button" class="bs-bt-track-debug-button${immune.prolapse ? ' is-active' : ''}" data-debug-immune="prolapse" title="宫脱免疫：宫压、产程、插入、剧情都不会让子宫脱垂，也不会脱肛、肛裂；已经有的照常回复">
          <span class="bs-bt-track-debug-title">宫脱免疫</span>
          <span class="bs-bt-track-debug-state">${immune.prolapse ? 'ON' : 'OFF'}</span>
        </button>` : ''}
        <button type="button" class="bs-bt-track-debug-button${isHere ? ' is-active' : ''}" data-debug-action="toggle-presence">
          <span class="bs-bt-track-debug-title">在场</span>
          <span class="bs-bt-track-debug-state">${isHere ? 'ON' : 'OFF'}</span>
        </button>
        ${renderMoodToggleRow({ name: viewModel.name, enabled: getCharacterMoodEnabled(getChatState(getContextSafe(), getSettings(getContextSafe())), viewModel.name, getContextSafe()), entry: 'debug', compact: true })}
        <button type="button" class="bs-bt-track-debug-button" data-debug-clear="sperms">
          <span class="bs-bt-track-debug-title">淨空精液</span>
          <span class="bs-bt-track-debug-state">${Number(counts.sperms) || 0}</span>
        </button>
        <button type="button" class="bs-bt-track-debug-button" data-debug-clear="fetuses">
          <span class="bs-bt-track-debug-title">淨空胎儿</span>
          <span class="bs-bt-track-debug-state">${Number(counts.fetuses) || 0}</span>
        </button>
        <button type="button" class="bs-bt-track-debug-button" data-debug-clear="children">
          <span class="bs-bt-track-debug-title">淨空孩子</span>
          <span class="bs-bt-track-debug-state">${Number(counts.children) || 0}</span>
        </button>
      </div>
      <div class="bs-bt-track-debug-hint">淨空胎儿时，若当前已是着床后的妊娠状态，会追加一次流产经验；尚未着床的受精卵不计入。</div>
      ${sireCheatHtml}
    </div>
    ${renderEnvHeatControl('female', viewModel.name, viewModel.overview?.envHeat, viewModel.overview?.nowMinutes)}
    ${renderDebugPaceSection(viewModel.name, viewModel.overview?.pace)}
    ${renderBodyDebugSection(viewModel.debug?.body || {})}
    ${renderOutletLayoutDebugSection(viewModel.debug?.outletLayout || {})}
    ${renderBirthdayDebugSection(viewModel.debug?.body || {})}
    ${renderDrugDebugSection(viewModel.debug?.drugs || {})}
    <div class="bs-bt-track-section" style="margin-top: 10px;">
      <div class="bs-bt-track-section-title">妊娠需求症状调试</div>
      <fieldset class="bs-bt-track-debug-form">
        <div class="bs-bt-track-debug-field">
          <div class="bs-bt-track-debug-label">阻塞：降低排解效果（当前强度 ${Number(viewModel.debug?.blockage?.severity || 0).toFixed(2)}）</div>
          <div class="bs-bt-track-inline-action">
            <select id="bs-bt-debug-blockage-select" class="text_pole">
              ${blockageOptions}
            </select>
            <button type="button" class="menu_button bs-bt-inline-button" data-debug-action="set-blockage">应用阻塞</button>
          </div>
        </div>
        <div class="bs-bt-track-debug-field">
          <div class="bs-bt-track-debug-label">快积：增加累积速度（当前强度 ${Number(viewModel.debug?.acceleration?.severity || 0).toFixed(2)}）</div>
          <div class="bs-bt-track-inline-action">
            <select id="bs-bt-debug-acceleration-select" class="text_pole">
              ${accelerationOptions}
            </select>
            <button type="button" class="menu_button bs-bt-inline-button" data-debug-action="set-acceleration">应用快积</button>
          </div>
        </div>
        <div class="bs-bt-track-debug-field">
          <div class="bs-bt-track-debug-label">增益（需求慢积 ×0.7／耐痛 ×0.8）${boons.need ? `：剩 ${boons.needLeft.toFixed(1)} 天` : ''}</div>
          <div class="bs-bt-track-inline-action">
            <select id="bs-bt-debug-need-boon-select" class="text_pole">
              ${needBoonOptions}
            </select>
            <button type="button" class="menu_button bs-bt-inline-button" data-debug-action="set-need-boon">应用增益</button>
          </div>
        </div>
        <div class="bs-bt-track-debug-field">
          <div class="bs-bt-track-debug-label">孕期光环（契合累积 ×1.25）${boons.halo ? `：剩 ${boons.haloLeft.toFixed(1)} 天` : ''}</div>
          <div class="bs-bt-track-inline-action">
            <select id="bs-bt-debug-halo-boon-select" class="text_pole">
              <option value=""${boons.halo ? '' : ' selected'}>无</option>
              <option value="halo"${boons.halo ? ' selected' : ''}>孕期光环</option>
            </select>
            <button type="button" class="menu_button bs-bt-inline-button" data-debug-action="set-halo-boon">应用光环</button>
          </div>
        </div>
      </fieldset>
      <div class="bs-bt-track-debug-hint">阻塞、快积与慢积不能作用于同一需求；设置冲突项时会自动替换原症状。增益持续 3～5 天，只在妊娠各期有效，下次推进时间时若照顾不好会提早结束。</div>
    </div>
    ${renderHoldingControl(viewModel.name, viewModel.overview?.holding)}
    ${renderIntimacySeedControl(viewModel.name, viewModel.debug?.intimacyPartners)}
    <div class="bs-bt-track-section" style="margin-top: 10px;">
      <div class="bs-bt-track-section-title">生理周期强制切換</div>
      <fieldset class="bs-bt-track-debug-form"${hasProtectedPregnancyState ? ' disabled' : ''}>
        <div class="bs-bt-track-inline-action">
          <select id="bs-bt-debug-phase-select" class="text_pole">
            ${phaseOptions}
          </select>
          <button type="button" class="menu_button bs-bt-inline-button" data-debug-action="set-phase">执行切換</button>
        </div>
      </fieldset>
      <div class="bs-bt-track-debug-hint">${hasProtectedPregnancyState ? '当前角色处于妊娠/分娩状态，已禁用此操作。' : '强制切換阶段，會連帶重置階段天數與觸發狀態。'}</div>
    </div>
    <div class="bs-bt-track-section bs-bt-debug-conception" style="margin-top: 10px;">
      <div class="bs-bt-track-section-title">特殊受孕注入</div>
      <fieldset class="bs-bt-track-debug-form"${selectedMode.available ? '' : ' disabled'}>
        <label class="bs-bt-track-debug-field">
          <span class="bs-bt-track-debug-label">受孕类型</span>
          <select id="bs-bt-debug-conception-mode" class="text_pole">${modeOptions}</select>
        </label>
        <div class="bs-bt-debug-mode-note"><strong>${escapeHtml(selectedMode.label)}</strong><span>${escapeHtml(selectedMode.description)}</span></div>
        ${conceptionMode === 'surrogacy' ? `
        <label class="bs-bt-track-debug-field">
          <span class="bs-bt-track-debug-label">卵源／托卵者名字</span>
          <input id="bs-bt-debug-provider" class="text_pole" type="text" value="${providerValue}" placeholder="必填；须与承载者不同" />
        </label>
        <label class="bs-bt-track-debug-field">
          <span class="bs-bt-track-debug-label">卵源种族</span>
          <div class="bs-bt-race-picker-wrap">
            <div class="bs-bt-race-input-row">
              <input id="bs-bt-debug-provider-race" class="text_pole" type="text" value="${providerRaceValue}" placeholder="默认承载者种族" />
              <button type="button" class="bs-bt-race-picker-button" data-race-picker-target="bs-bt-debug-provider-race" title="种族调色盘" aria-label="卵源种族调色盘">☥</button>
            </div>
            ${debugRacePalette('bs-bt-debug-provider-race')}
          </div>
        </label>
        ${debugInjectDraft.forceChimera ? `
        <div class="bs-bt-debug-mode-note"><strong>四源嵌合（可选）</strong><span>第二颗胚胎可指定另一名卵源；配合两位父亲即可保留两母源＋两父源。</span></div>
        <label class="bs-bt-track-debug-field">
          <span class="bs-bt-track-debug-label">第二卵源名字</span>
          <input id="bs-bt-debug-secondary-provider" class="text_pole" type="text" value="${secondaryProviderValue}" placeholder="留空则沿用第一卵源" />
        </label>
        <label class="bs-bt-track-debug-field">
          <span class="bs-bt-track-debug-label">第二卵源种族</span>
          <div class="bs-bt-race-picker-wrap">
            <div class="bs-bt-race-input-row">
              <input id="bs-bt-debug-secondary-provider-race" class="text_pole" type="text" value="${secondaryProviderRaceValue}" placeholder="已登记角色可留空读取本身种族" />
              <button type="button" class="bs-bt-race-picker-button" data-race-picker-target="bs-bt-debug-secondary-provider-race" title="种族调色盘" aria-label="第二卵源种族调色盘">☥</button>
            </div>
            ${debugRacePalette('bs-bt-debug-secondary-provider-race')}
          </div>
        </label>` : ''}` : ''}
        ${conceptionMode === 'womb_return' ? `
        <label class="bs-bt-track-debug-field">
          <span class="bs-bt-track-debug-label">回归者名字</span>
          <input id="bs-bt-debug-returner" class="text_pole" type="text" value="${returnerValue}" placeholder="必填；不可与承载者相同" />
        </label>
        <label class="bs-bt-track-debug-field">
          <span class="bs-bt-track-debug-label">回归者种族</span>
          <div class="bs-bt-race-picker-wrap">
            <div class="bs-bt-race-input-row">
              <input id="bs-bt-debug-returner-race" class="text_pole" type="text" value="${returnerRaceValue}" placeholder="已登记角色可留空读取本身种族" />
              <button type="button" class="bs-bt-race-picker-button" data-race-picker-target="bs-bt-debug-returner-race" title="种族调色盘" aria-label="回归者种族调色盘">☥</button>
            </div>
            ${debugRacePalette('bs-bt-debug-returner-race')}
          </div>
        </label>` : ''}
        ${conceptionMode === 'nested' ? `
        <label class="bs-bt-track-debug-field">
          <span class="bs-bt-track-debug-label">胎内宿主（必选）</span>
          <select id="bs-bt-debug-host-fetus" class="text_pole">${hostOptions}</select>
        </label>` : ''}
        ${conceptionMode !== 'womb_return' ? `
        <label class="bs-bt-track-debug-field">
          <span class="bs-bt-track-debug-label">父亲名字</span>
          <input id="bs-bt-debug-father" class="text_pole" type="text" value="${fatherValue}" placeholder="可用逗号分隔，默认当前 user" />
        </label>
        <label class="bs-bt-track-debug-field">
          <span class="bs-bt-track-debug-label">父亲种族</span>
          <div class="bs-bt-race-picker-wrap">
            <div class="bs-bt-race-input-row">
              <input id="bs-bt-debug-race" class="text_pole" type="text" value="${raceValue}" placeholder="可用逗号分隔，默认人类" />
              <button type="button" class="bs-bt-race-picker-button" data-race-picker-target="bs-bt-debug-race" title="种族调色盘" aria-label="种族调色盘">☥</button>
            </div>
            ${debugRacePalette('bs-bt-debug-race')}
          </div>
        </label>
        <label class="bs-bt-track-debug-field">
          <span class="bs-bt-track-debug-label">基础胚胎数</span>
          <input id="bs-bt-debug-count" class="text_pole" type="number" min="1" max="9" value="${countValue}" />
        </label>` : ''}
        <label class="bs-bt-track-debug-field">
          <span class="bs-bt-track-debug-label">${conceptionMode === 'womb_return' ? '回归胎性别' : '胚胎性别'}</span>
          <input id="bs-bt-debug-genders" class="text_pole" type="text" value="${gendersValue}" placeholder="男/女/双/无，多胎用逗号分隔" />
        </label>
        ${conceptionMode === 'normal' || (conceptionMode === 'surrogacy' && !isAdditionalSurrogacy) ? `
        <label class="bs-bt-track-debug-field">
          <span class="bs-bt-track-debug-label">孕龄天数(人類等效产科孕期，0代表刚受精)</span>
          <input id="bs-bt-debug-days" class="text_pole" type="number" min="0" max="300" value="${daysValue}" />
        </label>` : ''}
        ${conceptionMode === 'normal' || conceptionMode === 'surrogacy' ? `
        <label class="bs-bt-debug-identical-option">
          <input id="bs-bt-debug-force-chimera" type="checkbox"${debugInjectDraft.forceChimera ? ' checked' : ''} />
          <span><strong>强制嵌合胎</strong><small>至少输入 2 颗基础胚胎；前两颗会在着床前融合为 1 颗，并保留双方父系、母源、种族与性别来源。</small></span>
        </label>` : ''}
        <label class="bs-bt-debug-identical-option">
          <input id="bs-bt-debug-force-identical" type="checkbox"${conceptionMode !== 'womb_return' && debugInjectDraft.forceIdentical ? ' checked' : ''}${conceptionMode === 'womb_return' ? ' disabled' : ''} />
          <span><strong>强制同卵分裂</strong><small>${conceptionMode === 'womb_return' ? '胎内回归的正式机制没有同卵分裂，此项不可用。' : '每颗融合处理后的胚胎依下方胎数分裂为一组同卵胎；若同时强制嵌合，会先嵌合再分裂。'}</small></span>
        </label>
        ${conceptionMode === 'womb_return' ? '' : `
        <label class="bs-bt-track-debug-field">
          <span class="bs-bt-track-debug-label">同卵每组胎数（2–5，逗号逐颗；留空为双胎，1 为该颗不分裂）</span>
          <input id="bs-bt-debug-identical-sizes" class="text_pole" type="text" value="${escapeHtml(debugInjectDraft.identicalSizes || '')}" placeholder="例如 4,3：第一颗分 4 胎、第二颗分 3 胎" />
        </label>
        <label class="bs-bt-track-debug-field">
          <span class="bs-bt-track-debug-label">同卵怎么分（每组都照这个；卵生系的胎盘换成蛋、羊膜囊换成卵黄）</span>
          <select id="bs-bt-debug-identical-split" class="text_pole">
            ${[['', '照机率（早 30%／中 66%／晚 4%）'], ['separate', '各自一块胎盘、各自羊膜囊'], ['placenta', '共用胎盘、各自羊膜囊'], ['sac', '共用胎盘、同一个羊膜囊']]
              .map(([value, label]) => `<option value="${value}"${(debugInjectDraft.identicalSplit || '') === value ? ' selected' : ''}>${label}</option>`).join('')}
          </select>
        </label>`}
        <button type="button" class="menu_button" data-debug-action="inject-pregnancy">执行${escapeHtml(selectedMode.label)}注入</button>
      </fieldset>
      <div class="bs-bt-track-debug-hint">${selectedMode.available ? (conceptionMode === 'womb_return' ? '此调试模式不计算回归期，执行后立即是胚前期第 1 天。' : conceptionMode === 'nested' ? '宿主须是已着床的胎儿；卵生、卵胎生、胎转卵生宿主的内胎会随宿主一起娩出。' : conceptionMode === 'superfetation' ? '新胎使用当前妊娠时钟记录受孕时间，并先进入等待着床状态。' : isAdditionalSurrogacy ? '新胎沿用当前妊娠时钟并等待著床，同时带有代孕与异期复孕标记。' : '父亲名字、父亲种族、性别可用逗号逐胎填写。') : '当前阶段没有可执行的受孕注入模式。'}</div>
    </div>
    <div class="bs-bt-track-section" style="margin-top: 10px;">
      <div class="bs-bt-track-section-title">产兆前驱调试</div>
      <fieldset class="bs-bt-track-debug-form"${canSetProdromal ? '' : ' disabled'}>
        <label class="bs-bt-track-debug-field">
          <span class="bs-bt-track-debug-label">前驱进度 <output id="bs-bt-debug-prodromal-output">${prodromalProgress}%</output></span>
          <input id="bs-bt-debug-prodromal-progress" type="range" min="0" max="100" step="1" value="${prodromalProgress}" />
        </label>
        <button type="button" class="menu_button" data-debug-action="set-prodromal">${isProdromal ? '应用进度' : '切换并应用'}</button>
      </fieldset>
      <div class="bs-bt-track-debug-hint">${canSetProdromal ? '0% 为刚进入产兆前驱，100% 为剩余时间耗尽；设为 100% 后，下一次时间推进会进入第一产程。' : '只有孕晚期、临产期、逾期或延产期角色可以切换至产兆前驱。'}</div>
    </div>
    <div class="bs-bt-track-section" style="margin-top: 10px;">
      <div class="bs-bt-track-section-title">延产调试</div>
      <div class="bs-bt-track-inline-action bs-bt-track-inline-action-equal">
        <button type="button" class="menu_button bs-bt-inline-button" data-debug-action="extend-pregnancy"${canExtendPregnancy ? '' : ' disabled'}>延产</button>
        <button type="button" class="menu_button bs-bt-inline-button" data-debug-action="induce-pregnancy"${canInducePregnancy ? '' : ' disabled'}>引产</button>
      </div>
      <div class="bs-bt-track-debug-hint">已延产 ${extensionCount} 次，子宫乏力 ${uterineAtony} 级 <a class="bs-bt-doc-link" href="https://github.com/Liuuuu54/st_bs_biotracker/blob/main/docs/mechanics/pregnancy-and-labor.md#延產期" target="_blank" rel="noopener noreferrer" title="延产说明" aria-label="延产说明">?</a></div>
    </div>
    <div class="bs-bt-track-section" style="margin-top: 10px;">
      <div class="bs-bt-track-section-title">胎位与下降调试</div>
      <fieldset class="bs-bt-track-debug-form"${implantedFetuses.length > 0 ? '' : ' disabled'}>
        <label class="bs-bt-track-debug-field">
          <span class="bs-bt-track-debug-label">胎儿</span>
          <select id="bs-bt-debug-position-fetus" class="text_pole">${positionFetusOptions}</select>
        </label>
        <label class="bs-bt-track-debug-field">
          <span class="bs-bt-track-debug-label">胎位角（留空不变）</span>
          <input id="bs-bt-debug-position-angle" class="text_pole" type="number" min="0" max="360" step="1" placeholder="0 头位／180 臀位／90 横位" />
        </label>
        <label class="bs-bt-track-debug-field">
          <span class="bs-bt-track-debug-label">胎背方位</span>
          <select id="bs-bt-debug-position-back" class="text_pole"><option value="">保持不变</option><option value="左前">左前</option><option value="右前">右前</option><option value="左后">左后（枕后位）</option><option value="右后">右后（枕后位）</option></select>
        </label>
        <label class="bs-bt-track-debug-field">
          <span class="bs-bt-track-debug-label">下降位置</span>
          <select id="bs-bt-debug-position-descent" class="text_pole">${descentOptions}</select>
        </label>
        <label class="bs-bt-debug-identical-option">
          <input id="bs-bt-debug-position-presenting" type="checkbox" />
          <span><strong>设为先露胎</strong><small>只在入口以后或第二产程才会保持锁定。</small></span>
        </label>
        <label class="bs-bt-debug-identical-option">
          <input id="bs-bt-debug-position-pathological" type="checkbox" />
          <span><strong>允许病理状态</strong><small>真实分娩模式下，让这一胎与已在入口的臀位先露胎互锁（这一胎须为头位）。</small></span>
        </label>
        <button type="button" class="menu_button" data-debug-action="set-fetal-position">应用</button>
      </fieldset>
      <div class="bs-bt-track-debug-hint">${implantedFetuses.length > 0 ? '设定后仍会按阶段上限与入口容量协调：超出范围的位置会被夹回，一般操作造不出不可能的状态。' : '需要已着床的胎儿。'}</div>
    </div>
    ${renderFluidDebug(viewModel.pregnancy?.womb?.gestationView, escapeHtml)}
    ${renderAfterbirthDebug(viewModel.pregnancy)}
    ${fetalTalentHtml}
  `;
}

function renderTrackCharacterContent(viewModel, ctx = getContextSafe(), chatState = null) {
  if (selectedTrackSubpage === 'description') return renderTrackDescription(viewModel);
  if (selectedTrackSubpage === 'pregnancy') return renderTrackPregnancy(viewModel);
  if (selectedTrackSubpage === 'experience') return renderTrackExperience(viewModel);
  if (selectedTrackSubpage === 'diary') return renderTrackDiary(viewModel, ctx, chatState);
  return renderTrackOverview(viewModel);
}

/** 变量页调试分栏的卵方倾向与鞘偏移（v1.8.3 §6.9：体格、骨架、体重、肌肉、胸臀已统一移至「外观」分栏，不留第二套身材滑杆） */
const BODY_DEBUG_FIELDS = Object.freeze([
  { key: 'allocationBias', label: '母体倾向', min: -1, max: 1, step: 0.05, word: (value) => getAllocationText(value) },
  { key: 'bustGain', label: '胸部增长倾向', min: 0, max: 3, step: 0.05, word: (value) => `平衡时约大 ${value} 个罩杯` },
  { key: 'hipGain', label: '臀部增长倾向', min: 0, max: 2, step: 0.05, word: (value) => `约宽 ${value} 级` },
  { key: 'sheathOffset', label: '鞘偏移', min: -1, max: 1, step: 0.25, word: (value) => describeSheathOffset(value) },
]);

function renderBodyDebugSection(body = {}) {
  const rows = BODY_DEBUG_FIELDS.map((field) => {
    const value = Number(body[field.key] ?? 0);
    return `<div class="bs-bt-track-debug-field">
        <div class="bs-bt-track-debug-label">${escapeHtml(field.label)}：<span data-body-debug-word="${field.key}">${escapeHtml(`${field.word(value, body)}（${value}）`)}</span></div>
        <input type="range" data-body-debug="${field.key}" min="${field.min}" max="${field.max}" step="${field.step}" value="${value}" aria-label="${escapeHtml(field.label)}" />
      </div>`;
  }).join('');
  return `
    <div class="bs-bt-track-section" style="margin-top: 10px;">
      <div class="bs-bt-track-section-title">孕期倾向与鞘偏移</div>
      <fieldset class="bs-bt-track-debug-form">
        ${rows}
        <div class="bs-bt-track-inline-action"><button type="button" class="menu_button" data-debug-action="set-body">套用倾向与鞘</button></div>
      </fieldset>
      <div class="bs-bt-track-debug-hint">体格、连续骨架、体重、肌肉、胸臀基准请至「外观」分栏实时预览与调整；此处仅保留卵方专属的孕期倾向与鞘偏移。</div>
    </div>`;
}

/** 调试页的外口布局覆盖（1.7.6）：可即时切换六种外口验证外阴画面与漏尿／宫脱／分娩联动 */
function renderOutletLayoutDebugSection(outlet = {}) {
  const preset = normalizeOutletLayout(outlet.preset) || 'separate';
  const explicit = normalizeOutletLayout(outlet.explicit);
  const current = normalizeOutletLayout(outlet.current) || preset;
  const options = [
    `<option value=""${explicit ? '' : ' selected'}>沿用种族预设（${escapeHtml(OUTLET_LAYOUT_LABELS[preset] || preset)}）</option>`,
    ...OUTLET_LAYOUTS.map((layout) => `<option value="${layout}"${explicit === layout ? ' selected' : ''}>${escapeHtml(OUTLET_LAYOUT_LABELS[layout] || layout)}</option>`),
  ].join('');
  return `
    <div class="bs-bt-track-section" style="margin-top: 10px;">
      <div class="bs-bt-track-section-title">外口布局调试</div>
      <fieldset class="bs-bt-track-debug-form">
        <div class="bs-bt-track-debug-label">当前生效：${escapeHtml(OUTLET_LAYOUT_LABELS[current] || current)}${explicit ? '（已覆盖）' : '（种族预设）'}</div>
        <div class="bs-bt-track-inline-action">
          <select id="bs-bt-debug-outlet-layout" class="text_pole" aria-label="调试外口布局">${options}</select>
          <button type="button" class="menu_button bs-bt-inline-button" data-debug-action="set-outlet-layout">套用布局</button>
        </div>
      </fieldset>
      <div class="bs-bt-track-debug-hint">用于即时切换六种外口（含尿生殖共道）与测试外阴画面；选孕夫布局（阴茎／肛门分娩）若尚无同名精方档会自动建立。</div>
    </div>`;
}

/** 变量页的生日（1.5.3）：设了历法才有；法定岁数不动，只把生日挪到选的那天 */
function renderBirthdayDebugSection(body = {}) {
  const calendar = getActiveCalendar();
  const age = Number(body.age ?? NaN);
  if (!calendar || !Number.isFinite(age)) return '';
  const current = birthdayOf(age, calendar, Number(body.nowMinutes) || 0);
  const label = formatBirthday(age, calendar, Number(body.nowMinutes) || 0);
  return `
    <div class="bs-bt-track-section" style="margin-top: 10px;">
      <div class="bs-bt-track-section-title">生日</div>
      <fieldset class="bs-bt-track-debug-form">
        <div class="bs-bt-birthday-picker" data-birthday-debug data-month="${escapeHtml(current?.month ?? 1)}" data-day="${escapeHtml(current?.day ?? 1)}">
          <div class="bs-bt-track-debug-label">现在：${escapeHtml(label || '未知')}（${escapeHtml(legalAge(age, calendar))} 岁）　改成：<span data-role="value"></span></div>
          <div class="bs-bt-birthday-row">
            <select data-role="month" class="text_pole" aria-label="生日月份"></select>
            <input data-role="day" class="text_pole" type="number" min="1" step="1" value="1" aria-label="生日日" />
            <span>日</span>
            <button data-role="roll" class="menu_button" type="button" title="重掷生日" aria-label="重掷生日">⚄ 重掷</button>
          </div>
        </div>
        <div class="bs-bt-track-inline-action"><button type="button" class="menu_button" data-debug-action="set-birthday">套用生日</button></div>
      </fieldset>
      <div class="bs-bt-track-debug-hint">岁数不变，只把下一个生日挪到选的那天；1.5.3 以前注册的角色生日都落在注册那天，可以在这里重掷。</div>
    </div>`;
}

/** 变量页的生殖药物（1.5.4）：生效中的药可以逐笔停掉或全部清除，也能从名录手动服用 */
/** 状态值标题旁的药效小圆饼：圆里是药名第一个字，扇形是还剩多少；滑鼠停着看完整文字 */
/** 药效小圆饼的资料：每种生效中的药一个，照剩余时间递减。卵方传 profile，精方传 { base: 精方档案 } */
function buildDrugPies(profile, now = 0) {
  const labels = describeReproEffects(profile, now);
  return normalizeReproEffects(profile?.base?.reproEffects, now).map((item, index) => {
    const span = Math.max(1, item.untilMinutes - item.fromMinutes);
    return {
      label: labels[index] || item.name,
      glyph: Array.from(String(item.name || REPRO_EFFECTS[item.effect]?.label || '药'))[0],
      percent: Math.round(Math.max(0, Math.min(1, (item.untilMinutes - now) / span)) * 100),
    };
  });
}

function renderDrugPies(pies = []) {
  if (!Array.isArray(pies) || !pies.length) return '';
  return `<span class="bs-bt-drug-pies" role="list" aria-label="生效中的药">${pies.map((pie) => `<span class="bs-bt-drug-pie" role="listitem" style="--bsbt-pie:${Number(pie.percent) || 0}" title="${escapeHtml(pie.label)}" aria-label="${escapeHtml(pie.label)}"><span>${escapeHtml(pie.glyph)}</span></span>`).join('')}</span>`;
}

// 八意代谢与经前专用 SVG（固定池）＋ 17 种覆盖 129 族＋13 衍生的通用躯体 SVG
const SYMPTOM_ICON_PATHS = Object.freeze({
  // ---- 八意阻塞／快积／增益／经前专用 ----
  nausea: '<path d="M4 13c1.5-2 3-2 4.5 0s3 2 4.5 0 3-2 4.5 0 2.5 1.5 2.5 0"/><path d="M6.5 8c1.5-1.5 3.5-1.5 5 0s3.5 1.5 5 0"/><path d="M8 18h8"/>',
  blockedDrop: '<path d="M12 3.5C8.5 8 6.5 11 6.5 14a5.5 5.5 0 0 0 11 0c0-3-2-6-5.5-10.5Z"/><line x1="7" y1="17" x2="17" y2="7"/>',
  looseStool: '<path d="M4 8c2-2 4-2 6 0s4 2 6 0 3-2 4-1"/><path d="M4 13c2-2 4-2 6 0s4 2 6 0 3-2 4-1"/><path d="M12 17v4m-3-3 3 3 3-3"/>',
  // 坐垫圈：脱肛、肛裂用的小标，只表示坐着不舒服
  cushion: '<ellipse cx="12" cy="13" rx="9" ry="6"/><ellipse cx="12" cy="12" rx="3.2" ry="1.8"/><path d="M8 4v2m4-3v2m4-1v2"/>',
  constipation: '<path d="M7 7h8a3 3 0 0 1 0 6H9a3 3 0 0 0 0 6h8"/><line x1="15" y1="4.5" x2="9" y2="19.5"/>',
  tenderChest: '<path d="M5 13a7 7 0 0 0 14 0"/><circle cx="12" cy="14" r="1.4" fill="currentColor" stroke="none"/><path d="M7 7l1.5 2M17 7l-1.5 2M12 5v2.5"/>',
  insomnia: '<path d="M3.5 12s3.5-5 8.5-5 8.5 5 8.5 5-3.5 5-8.5 5-8.5-5-8.5-5Z"/><circle cx="12" cy="12" r="2.2"/>',
  secretion: '<path d="M12 4c-2 2.8-3 4.6-3 6.2a3 3 0 0 0 6 0C15 8.6 14 6.8 12 4Z"/><path d="M6.5 13.5c-1.2 1.6-1.8 2.6-1.8 3.5a1.8 1.8 0 0 0 3.6 0c0-.9-.6-1.9-1.8-3.5Z"/><path d="M17.5 13.5c-1.2 1.6-1.8 2.6-1.8 3.5a1.8 1.8 0 0 0 3.6 0c0-.9-.6-1.9-1.8-3.5Z"/>',
  avoidance: '<circle cx="9.5" cy="8" r="3"/><path d="M4 19a5.5 5.5 0 0 1 11 0"/><path d="M16 9l4 4m0-4l-4 4"/>',
  fluxBlock: '<polygon points="12 3 19 12 12 21 5 12"/><line x1="7" y1="12" x2="17" y2="12"/>',
  frequentUrine: '<path d="M9 5C6.5 8.3 5 10.5 5 12.8a4 4 0 0 0 8 0C13 10.5 11.5 8.3 9 5Z"/><path d="M16.5 11c-1.5 2-2.5 3.4-2.5 4.8a2.5 2.5 0 0 0 5 0c0-1.4-1-2.8-2.5-4.8Z"/>',
  thirst: '<path d="M6 6h12l-1.5 13a2 2 0 0 1-2 1.8h-5a2 2 0 0 1-2-1.8L6 6Z"/><path d="M12 10c-1.2 1.6-1.8 2.6-1.8 3.6a1.8 1.8 0 0 0 3.6 0c0-1-.6-2-1.8-3.6Z"/>',
  hungry: '<path d="M7 4v16M4.8 4v4.5a2.2 2.2 0 0 0 4.4 0V4"/><path d="M16.5 4c1.6 0 2.5 1.8 2.5 4s-.9 3.5-2.5 3.5V20"/>',
  fastMilk: '<path d="M9.5 6c-2.5 3.4-4 5.6-4 8a4 4 0 0 0 8 0c0-2.4-1.5-4.6-4-8Z"/><path d="M15.5 10.5 18 8l2.5 2.5M15.5 15 18 12.5 20.5 15"/>',
  drowsy: '<path d="M15 15.5A6 6 0 0 1 9.5 6a6 6 0 1 0 8.5 8.5 5.9 5.9 0 0 1-3 1Z"/><path d="M14 5h4l-4 4h4"/>',
  warmSweat: '<path d="M10 5a2 2 0 0 1 4 0v8.2a3.5 3.5 0 1 1-4 0V5Z"/><path d="M17.5 7c1 1 1 2.5 0 3.5M17.5 13c1 1 1 2.5 0 3.5"/>',
  clingy: '<path d="M12 19.5s-7-4.3-7-9.2A4.2 4.2 0 0 1 12 7.2a4.2 4.2 0 0 1 7 3.1c0 4.9-7 9.2-7 9.2Z"/>',
  fluxFast: '<polygon points="13 2.5 5 13.5 11.5 13.5 11 21.5 19 10.5 12.5 10.5"/>',
  gasBloat: '<circle cx="12" cy="12" r="5.2"/><path d="M4.5 9 3 12l1.5 3M19.5 9 21 12l-1.5 3"/>',
  cravingFood: '<path d="M5 13.5h14a7 7 0 0 1-14 0Z"/><path d="M12 4l.8 2.2L15 7l-2.2.8L12 10l-.8-2.2L9 7l2.2-.8Z"/>',
  cravingDrink: '<path d="M7 7h10l-1.2 12a1.8 1.8 0 0 1-1.8 1.5h-4a1.8 1.8 0 0 1-1.8-1.5L7 7Z"/><path d="M14.5 3.5 13 7"/><rect x="10" y="11.5" width="4" height="4" rx="0.6"/>',
  milkEase: '<path d="M5 12a7 7 0 0 0 14 0"/><circle cx="12" cy="13.5" r="1.4" fill="currentColor" stroke="none"/><path d="M7 6.5c1.7-1.3 3.3-1.3 5 0s3.3 1.3 5 0"/>',
  energetic: '<circle cx="12" cy="12" r="3.8"/><path d="M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M18.4 5.6l-1.8 1.8M7.4 16.6l-1.8 1.8"/>',
  scent: '<circle cx="12" cy="12" r="2.2"/><path d="M12 5a2.5 2.5 0 0 1 2.5 2.5M19 12a2.5 2.5 0 0 1-2.5 2.5M12 19a2.5 2.5 0 0 1-2.5-2.5M5 12a2.5 2.5 0 0 1 2.5-2.5"/><path d="M12 5a2.5 2.5 0 0 0-2.5 2.5M19 12a2.5 2.5 0 0 0-2.5-2.5M12 19a2.5 2.5 0 0 0 2.5-2.5M5 12a2.5 2.5 0 0 0 2.5 2.5"/>',
  calmCompanion: '<circle cx="12" cy="12" r="7.5"/><path d="M12 15.5s-3.5-2.2-3.5-4.7a2.1 2.1 0 0 1 3.5-1.5 2.1 2.1 0 0 1 3.5 1.5c0 2.5-3.5 4.7-3.5 4.7Z"/>',
  fluxCalm: '<polygon points="12 4 20 12 12 20 4 12"/><path d="M8.5 12c1.2-1.2 2.3-1.2 3.5 0s2.3 1.2 3.5 0"/>',
  painRelief: '<path d="M12 3.5 5.5 6v5.5c0 4.2 2.7 7.2 6.5 9 3.8-1.8 6.5-4.8 6.5-9V6L12 3.5Z"/><path d="M8.5 12h7"/>',
  halo: '<ellipse cx="12" cy="6" rx="5.5" ry="2"/><path d="M12 20s-5-3-5-6.4A2.9 2.9 0 0 1 12 11.7a2.9 2.9 0 0 1 5 1.9C17 17 12 20 12 20Z"/>',
  irritability: '<path d="M7 7.5 10 10.5 7 13.5M17 7.5l-3 3 3 3M9.5 17.5 12 14.5l2.5 3"/>',
  // ---- 17 种通用躯体 SVG（覆盖 129 族＋13 衍生） ----
  pain: '<path d="M3.5 12h3.5l2-5 3 10 2.5-7 1.5 2h4.5"/>',
  pressure: '<path d="M5 13.5a7 7 0 0 0 14 0"/><path d="M12 4v8m-3-3 3 3 3-3"/>',
  breath: '<path d="M3.5 9h10.5a2.3 2.3 0 1 0-2.3-2.3"/><path d="M3.5 13h14a2.3 2.3 0 1 1-2.3 2.3"/><path d="M3.5 17h7.5a1.8 1.8 0 1 1-1.8 1.8"/>',
  dizzy: '<path d="M12 12a1.5 1.5 0 1 1 1.5-1.5c0 2-1.8 3.2-3.5 3.2-2.4 0-4-2-4-4.2 0-3 2.5-5.2 5.6-5.2 3.8 0 6.6 3 6.6 6.8 0 4.3-3.4 7.6-7.8 7.6"/>',
  weak: '<path d="M12 19V9"/><path d="M12 11c0-4 3.5-6 7-5.5-.5 3.5-2.5 5.5-7 5.5Z"/><path d="M12 13c0-3-3-4.5-6-4 .5 3 2.5 4.5 6 4Z"/>',
  fluid: '<path d="M12 4c-2.6 3.5-4 5.7-4 8a4 4 0 0 0 8 0c0-2.3-1.4-4.5-4-8Z"/><path d="M5.5 18.5c2 1.2 11 1.2 13 0"/>',
  shell: '<polygon points="12 3 19 7 19 17 12 21 5 17 5 7"/><path d="M12 3v9m0 0 4 2.5M12 12l-3.5 3"/>',
  spore: '<path d="M12 20v-7"/><path d="M12 13c0-3 2.5-5 5.5-4.5-.5 2.8-2.5 4.5-5.5 4.5Z"/><circle cx="7.5" cy="7.5" r="1.4"/><circle cx="12" cy="5.5" r="1.2"/><circle cx="17.5" cy="14" r="1.2"/>',
  heat: '<path d="M12 3.5c2 2.8 5 5.3 5 9.2a5 5 0 1 1-10 0c0-2.1 1-4 2.2-5.4.3 1.4 1.2 2.2 2.2 2.2-.3-2.2 0-4.2.6-6Z"/>',
  cold: '<path d="M12 3v18M4.5 7.5l15 9M19.5 7.5l-15 9M10 5l2 2 2-2M10 19l2-2 2 2"/>',
  shock: '<path d="M13 3 7 12h5l-2 9 7-10h-5l1-8Z"/>',
  glow: '<path d="M12 3.5 13.8 9.2 19.5 11l-5.7 1.8L12 18.5l-1.8-5.7L4.5 11l5.7-1.8Z"/><path d="M5.5 5.5 7 7M18.5 5.5 17 7M5.5 17.5 7 16M18.5 17.5 17 16"/>',
  magic: '<circle cx="12" cy="12" r="7.5"/><path d="M12 6.5 13.5 10.5 17.5 12 13.5 13.5 12 17.5 10.5 13.5 6.5 12 10.5 10.5Z"/>',
  curse: '<path d="M4.5 13.5c1.8-4.2 4.3-6.5 7.5-6.5s5.7 2.3 7.5 6.5"/><circle cx="12" cy="12" r="2.2"/><path d="M6 18c2-1.4 3.8-2 6-2s4 .6 6 2"/><line x1="5.5" y1="5.5" x2="18.5" y2="18.5"/>',
  signal: '<circle cx="12" cy="15" r="1.4" fill="currentColor" stroke="none"/><path d="M8.5 12a5 5 0 0 1 7 0M5.5 9a9 9 0 0 1 13 0M8 19h8"/>',
  sense: '<path d="M6 17c1.2-1.5 1.2-3.5 0-5s-1.2-3.5 0-5M12 17c1.2-1.5 1.2-3.5 0-5s-1.2-3.5 0-5M18 17c1.2-1.5 1.2-3.5 0-5s-1.2-3.5 0-5"/>',
  instinct: '<path d="M6.5 6c2 4 3 8 3.3 12M12 5c.9 4.5 1.3 9 1.3 14M17.5 6.5c-.6 4-1.6 8-3 11.5"/>',
});

const SYMPTOM_ID_TO_ICON = Object.freeze({
  'blockage:food': 'nausea',
  'blockage:urine': 'blockedDrop',
  'blockage:stool': 'constipation',
  'blockage:thirst': 'thirst',
  'blockage:milk': 'tenderChest',
  'blockage:sleep': 'insomnia',
  'blockage:odor': 'secretion',
  'blockage:companionship': 'avoidance',
  'blockage:fluxPositive': 'fluxBlock',
  'blockage:fluxNegative': 'fluxBlock',
  'acceleration:urine': 'frequentUrine',
  'acceleration:stool': 'looseStool',
  'acceleration:thirst': 'thirst',
  'acceleration:food': 'hungry',
  'acceleration:milk': 'fastMilk',
  'acceleration:sleep': 'drowsy',
  'acceleration:odor': 'warmSweat',
  'acceleration:companionship': 'clingy',
  'acceleration:fluxPositive': 'fluxFast',
  'acceleration:fluxNegative': 'fluxFast',
  'boon:sleep': 'energetic',
  'boon:odor': 'scent',
  'boon:companionship': 'calmCompanion',
  'boon:flux': 'fluxCalm',
  'boon:milk': 'milkEase',
  'boon:pain': 'painRelief',
  'boon:halo': 'halo',
  'somatic:cravingFood': 'cravingFood',
  'somatic:cravingDrink': 'cravingDrink',
  'somatic:gasBloat': 'gasBloat',
  'anal:prolapse': 'cushion',
  'pms:breast': 'tenderChest',
  'pms:cravings': 'cravingFood',
  'pms:bloating': 'gasBloat',
  'pms:fatigue': 'drowsy',
  'pms:irritability': 'irritability',
});

function renderSymptomIconSvg(badge) {
  const iconKey = SYMPTOM_ID_TO_ICON[badge?.id]
    || (badge?.icon && SYMPTOM_ICON_PATHS[badge.icon] ? badge.icon : 'pain');
  const paths = SYMPTOM_ICON_PATHS[iconKey] || SYMPTOM_ICON_PATHS.pain;
  return `<svg class="bs-bt-symptom-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;
}

/** 症状列 SVG 小标（1.6.7）：合并在状态值区块底部；仅走单一主题气泡，不叠浏览器原生 title */
function renderSymptomBadges(badges = []) {
  if (!Array.isArray(badges) || !badges.length) return '';
  return `<span class="bs-bt-symptom-badges" role="list" aria-label="当前症状">${badges.map((badge) => `<button type="button" class="bs-bt-symptom-badge bs-bt-symptom-badge--${escapeHtml(badge.type)}" role="listitem" data-symptom-badge="${escapeHtml(badge.id)}" aria-label="${escapeHtml(badge.tooltip)}">${renderSymptomIconSvg(badge)}</button>`).join('')}</span>`;
}

let activeSymptomBubbleState = null;
let symptomBubbleOutsideBound = false;

function closeSymptomBubble() {
  document.querySelectorAll('.bs-bt-symptom-bubble').forEach((node) => node.remove());
  document.querySelectorAll('[data-symptom-badge].is-open').forEach((node) => node.classList.remove('is-open'));
  activeSymptomBubbleState = null;
}

function showSymptomBubble(badge, anchor, { pinned = false } = {}) {
  closeSymptomBubble();
  if (!badge || !anchor) return;
  const bubble = document.createElement('div');
  bubble.className = 'bs-bt-wardrobe-detail-bubble bs-bt-symptom-bubble';
  bubble.setAttribute('role', 'tooltip');
  bubble.innerHTML = `
    <div class="bs-bt-symptom-bubble-head">
      <strong>${escapeHtml(badge.typeLabel)} · ${escapeHtml(badge.shortLabel)}</strong>
      ${badge.detail ? `<span class="bs-bt-symptom-bubble-detail">${escapeHtml(badge.detail)}</span>` : ''}
    </div>
    ${badge.flavor ? `<div class="bs-bt-symptom-bubble-flavor">${escapeHtml(badge.flavor)}</div>` : ''}
    <div class="bs-bt-symptom-bubble-plain">${escapeHtml(badge.plain)}</div>
  `;
  anchor.classList.add('is-open');
  (document.getElementById(PANEL_ID) || document.body).appendChild(bubble);
  positionWardrobeItemBubble(bubble, anchor);
  activeSymptomBubbleState = { id: badge.id, pinned, anchor };
}

function bindSymptomBadges(root, badges = []) {
  if (!root || !Array.isArray(badges) || !badges.length) return;
  const byId = new Map(badges.map((badge) => [badge.id, badge]));
  if (!symptomBubbleOutsideBound) {
    symptomBubbleOutsideBound = true;
    document.addEventListener('pointerdown', (event) => {
      if (!activeSymptomBubbleState) return;
      const target = event.target;
      if (target instanceof Element && target.closest('[data-symptom-badge]')) return;
      closeSymptomBubble();
    });
  }
  root.querySelectorAll('[data-symptom-badge]').forEach((node) => {
    const id = String(node.getAttribute('data-symptom-badge') || '');
    const badge = byId.get(id);
    if (!badge) return;
    node.addEventListener('pointerenter', (event) => {
      if (event.pointerType === 'touch') return;
      if (activeSymptomBubbleState?.pinned && activeSymptomBubbleState.id !== id) return;
      showSymptomBubble(badge, node, { pinned: Boolean(activeSymptomBubbleState?.pinned && activeSymptomBubbleState.id === id) });
    });
    node.addEventListener('pointerleave', (event) => {
      if (event.pointerType === 'touch') return;
      if (activeSymptomBubbleState?.id === id && !activeSymptomBubbleState.pinned) closeSymptomBubble();
    });
    node.addEventListener('click', (event) => {
      event.stopPropagation();
      if (activeSymptomBubbleState?.pinned && activeSymptomBubbleState.id === id) {
        closeSymptomBubble();
      } else {
        showSymptomBubble(badge, node, { pinned: true });
      }
    });
    node.addEventListener('focus', () => {
      if (!activeSymptomBubbleState?.pinned) showSymptomBubble(badge, node, { pinned: false });
    });
    node.addEventListener('blur', () => {
      if (activeSymptomBubbleState?.id === id && !activeSymptomBubbleState.pinned) closeSymptomBubble();
    });
  });
}

function renderDrugDebugSection(drugs = {}) {
  const active = Array.isArray(drugs.active) ? drugs.active : [];
  const catalog = Array.isArray(drugs.catalog) ? drugs.catalog : [];
  const rows = active.length
    ? active.map((item) => `<div class="bs-bt-track-inline-action bs-bt-drug-debug-row"><span>${escapeHtml(item.label)}</span><button type="button" class="menu_button" data-debug-drug-stop="${escapeHtml(item.key)}">停药</button></div>`).join('')
    : '<div class="bs-bt-track-debug-hint">身上没有生效中的药。</div>';
  return `
    <div class="bs-bt-track-section" style="margin-top: 10px;">
      <div class="bs-bt-track-section-title">生殖药物</div>
      <fieldset class="bs-bt-track-debug-form">
        ${rows}
        ${active.length > 1 ? '<div class="bs-bt-track-inline-action"><button type="button" class="menu_button" data-debug-action="drug-clear">全部清除</button></div>' : ''}
        ${catalog.length ? `<div class="bs-bt-track-inline-action bs-bt-drug-debug-row">
          <select class="text_pole" data-debug-drug-pick aria-label="要服用的药">${catalog.map((name) => `<option value="${escapeHtml(name)}">${escapeHtml(name)}</option>`).join('')}</select>
          <button type="button" class="menu_button" data-debug-action="drug-take">服用</button>
        </div>` : ''}
      </fieldset>
      <div class="bs-bt-track-debug-hint">停药与全部清除只拿掉药效，不会倒转已经发生的事（已经排出的卵、已经结算的事后避孕）。服用照名录结算，与追踪模型用的是同一个工具。</div>
    </div>`;
}

function buildSireDrugDebugView(record, now = 0) {
  const pseudoProfile = { base: record || {} };
  const labels = describeReproEffects(pseudoProfile, now);
  const catalog = getActiveDrugCatalog()
    .filter((drug) => {
      const effects = Array.isArray(drug?.effects) ? drug.effects : [{ effect: drug?.effect }];
      return effects.some((entry) => SIRE_REPRO_EFFECTS.includes(entry?.effect) || entry?.effect === 'cleanse');
    })
    .map((drug) => drug.name);
  return {
    active: normalizeReproEffects(record?.reproEffects, now).map((item, index) => ({
      key: `${item.effect}|${item.name}|${item.fromMinutes}`,
      label: labels[index] || item.name,
    })),
    catalog,
  };
}

function bindDrugDebugControls(ctx, root, { targetName = '', isSire = false } = {}) {
  if (!root) return;
  const finish = (chatState, reason, message) => {
    recordChatStateSnapshot(ctx, chatState, { reason });
    saveSettings(ctx);
    renderStatusPanel(ctx);
    renderFullStatePage(ctx);
    updateMainFlowPrompt(ctx);
    globalThis.toastr?.success?.(`[BS BioTracker] ${message}`);
  };
  const target = () => {
    const name = String(targetName || selectedTrackName || selectedFullStateName || '').trim();
    if (!name) return null;
    const chatState = getChatState(ctx, getSettings(ctx));
    if (isSire && !chatState.characters?.[name]) {
      const record = getSireRecord(chatState, name);
      return record ? { chatState, name, profile: { base: record }, sireRecord: record } : null;
    }
    const character = chatState.characters?.[name];
    return character?.profile?.base ? { chatState, name, profile: character.profile, sireRecord: null } : null;
  };
  root.querySelectorAll('[data-debug-drug-stop]').forEach((button) => button.addEventListener('click', () => {
    const found = target();
    if (!found) return;
    const key = button.getAttribute('data-debug-drug-stop');
    const removed = removeReproEffects(found.profile, (item) => `${item.effect}|${item.name}|${item.fromMinutes}` === key, Number(found.chatState.minutesPassed) || 0);
    if (removed) finish(found.chatState, 'debug_drug_stop', `${found.name} 停了这一笔药`);
  }));
  root.querySelectorAll('[data-debug-action="drug-clear"]').forEach((button) => button.addEventListener('click', () => {
    const found = target();
    if (!found) return;
    const removed = removeReproEffects(found.profile, () => true, Number(found.chatState.minutesPassed) || 0);
    if (removed) finish(found.chatState, 'debug_drug_clear', `${found.name} 身上的药效全部清除（${removed} 笔）`);
  }));
  root.querySelectorAll('[data-debug-action="drug-take"]').forEach((button) => button.addEventListener('click', () => {
    const found = target();
    const drug = root.querySelector('[data-debug-drug-pick]')?.value;
    if (!found || !drug) return;
    const result = applyToolCall(found.chatState, { name: 'bsReproductiveIntervention', arguments: { female: found.name, drug } });
    if (!result?.applied) {
      globalThis.toastr?.warning?.(String(result?.message || '服用失败').replace(/^bsReproductiveIntervention skipped[^:]*: /, ''), '[BS BioTracker]');
      return;
    }
    finish(found.chatState, 'debug_drug_take', `${found.name} 服用了${drug}`);
  }));
}

function bindBirthdayDebugControls(ctx, root, targetName = '') {
  const node = root?.querySelector('[data-birthday-debug]');
  if (!node) return;
  bindBirthdayPicker(node);
  renderBirthdayPicker(node);
  const calendar = getActiveCalendar();
  if (calendar) setBirthdayPickerValue(birthdayPickerParts(node), calendar, { month: Number(node.dataset.month), day: Number(node.dataset.day) });
  root.querySelectorAll('[data-debug-action="set-birthday"]').forEach((button) =>
    button.addEventListener('click', () => applySelectedTrackBirthday(ctx, node, targetName)),
  );
}

function applySelectedTrackBirthday(ctx, node, targetName = '') {
  const name = String(targetName || selectedTrackName || selectedFullStateName || '').trim();
  if (!name) return;
  const calendar = getActiveCalendar();
  if (!calendar) return;
  const settings = getSettings(ctx);
  const chatState = getChatState(ctx, settings);
  const identity = resolvePersonIdentity(chatState, name);
  const ageOwner = identity.hasEgg ? identity.character?.profile?.base : (identity.isPureSire ? chatState.sires?.[name] : null);
  const age = Number(ageOwner?.age ?? NaN);
  if (!ageOwner || !Number.isFinite(age)) return;
  const parts = birthdayPickerParts(node);
  const birthday = { month: Number(parts.month.value), day: Number(parts.day.value) };
  ageOwner.age = earthAgeForBirthday(legalAge(age, calendar), calendar, Number(chatState.minutesPassed) || 0, birthday);
  recordChatStateSnapshot(ctx, chatState, { reason: 'debug_birthday' });
  saveSettings(ctx);
  renderStatusPanel(ctx);
  renderFullStatePage(ctx);
  globalThis.toastr?.success?.(`[BS BioTracker] ${name} 的生日改成 ${formatBirthday(ageOwner.age, calendar, Number(chatState.minutesPassed) || 0)}`);
}

/** 身材拉杆：拖动时更新读数，按「套用身材」才写入 */
function bindBodyDebugControls(ctx, root) {
  if (!root) return;
  bindBirthdayDebugControls(ctx, root);
  bindDrugDebugControls(ctx, root);
  root.querySelectorAll('[data-body-debug]').forEach((node) =>
    node.addEventListener('input', () => {
      const field = BODY_DEBUG_FIELDS.find((item) => item.key === node.dataset.bodyDebug);
      const word = root.querySelector(`[data-body-debug-word="${node.dataset.bodyDebug}"]`);
      if (field && word) word.textContent = `${field.word(Number(node.value))}（${node.value}）`;
    }),
  );
  root.querySelectorAll('[data-debug-action="set-body"]').forEach((node) =>
    node.addEventListener('click', () => {
      applySelectedTrackBody(ctx, root);
    }),
  );
  root.querySelectorAll('[data-debug-action="set-outlet-layout"]').forEach((node) =>
    node.addEventListener('click', () => {
      applySelectedTrackOutletLayout(ctx, root);
    }),
  );
}

function applySelectedTrackOutletLayout(ctx, root) {
  if (!selectedTrackName) return;
  const settings = getSettings(ctx);
  const chatState = getChatState(ctx, settings);
  const character = chatState.characters?.[selectedTrackName];
  const base = character?.profile?.base;
  if (!base) return;
  const raw = String(root.querySelector('#bs-bt-debug-outlet-layout')?.value || '').trim();
  const chosen = normalizeOutletLayout(raw);
  const preset = getRaceOutletLayout(base.race || '人类', base.bloodline || null, null, null, base);
  if (!chosen || chosen === preset) {
    delete base.outletLayout;
  } else {
    base.outletLayout = chosen;
    if (['penile', 'anal'].includes(chosen) && !getSireRecord(chatState, selectedTrackName)) {
      chatState.sires = chatState.sires || {};
      chatState.sires[selectedTrackName] = normalizeSireRecord({
        race: base.race || '人类',
        bloodline: base.bloodline || null,
        age: base.age,
        bodySize: base.bodySize,
      });
    }
  }
  recordChatStateSnapshot(ctx, chatState, { reason: 'debug_outlet_layout' });
  saveSettings(ctx);
  renderStatusPanel(ctx);
  renderFullStatePage(ctx);
  updateMainFlowPrompt(ctx);
  const effective = getCharacterOutletLayout(base);
  globalThis.toastr?.success?.(`[BS BioTracker] ${selectedTrackName} 的外口布局已设为 ${OUTLET_LAYOUT_LABELS[effective] || effective}`);
}

function applySelectedTrackBody(ctx, root) {
  if (!selectedTrackName) return;
  const settings = getSettings(ctx);
  const chatState = getChatState(ctx, settings);
  const character = chatState.characters?.[selectedTrackName];
  if (!character?.profile?.base) return;
  for (const field of BODY_DEBUG_FIELDS) {
    const input = root.querySelector(`[data-body-debug="${field.key}"]`);
    const value = Number(input?.value);
    if (!Number.isFinite(value)) continue;
    character.profile.base[field.key] = field.key === 'sheathOffset'
      ? normalizeSheathOffset(value)
      : Math.round(Math.max(field.min, Math.min(field.max, value)) * 100) / 100;
  }
  recordChatStateSnapshot(ctx, chatState, { reason: 'debug_body' });
  saveSettings(ctx);
  renderStatusPanel(ctx);
  renderFullStatePage(ctx);
  globalThis.toastr?.success?.(`[BS BioTracker] ${selectedTrackName} 的身材已更新`);
}

function toggleSelectedTrackImmune(ctx, immuneKey) {
  if (!selectedTrackName) return;
  if (!['metabolism', 'miscarriage', 'realisticLabor', 'crossSpecies', 'painPleasure', 'lactating', 'prolapse'].includes(immuneKey)) return;
  const settings = getSettings(ctx);
  const chatState = getChatState(ctx, settings);
  const character = chatState.characters?.[selectedTrackName];
  if (!character?.profile) return;

  const nextValue = !Boolean(character.profile.immune?.[immuneKey]);
  if (immuneKey === 'metabolism') {
    setCharacterMetabolismImmune(chatState, selectedTrackName, nextValue);
  } else {
    character.profile.immune = {
      ...(character.profile.immune || {}),
      [immuneKey]: nextValue,
    };
  }
  recordChatStateSnapshot(ctx, chatState, { reason: `debug_immune_${immuneKey}` });
  saveSettings(ctx);
  renderStatusPanel(ctx);
  renderFullStatePage(ctx);
  globalThis.toastr?.success?.(
    `[BS BioTracker] ${selectedTrackName} 的 ${{ metabolism: '代谢免疫', miscarriage: '流产免疫', realisticLabor: '真实产程', crossSpecies: '万族相容', painPleasure: '痛即为爽', lactating: '产乳体质', prolapse: '宫脱免疫' }[immuneKey]}已${nextValue ? '开启' : '关闭'}`,
  );
}

function toggleSelectedTrackPresence(ctx) {
  if (!selectedTrackName) return;
  const settings = getSettings(ctx);
  const chatState = getChatState(ctx, settings);
  const character = chatState.characters?.[selectedTrackName];
  if (!character?.profile) return;

  const nextValue = character.profile.base?.isHere === false;
  const result = applyToolCall(chatState, {
    name: 'bsSetCharacterPresence',
    arguments: {
      female: selectedTrackName,
      isPresent: nextValue,
    },
  });
  if (!result?.applied) {
    globalThis.toastr?.warning?.(result?.message || '[BS BioTracker] 在场状态切换失败');
    return;
  }
  recordChatStateSnapshot(ctx, chatState, { reason: 'debug_toggle_presence' });
  saveSettings(ctx);
  renderStatusPanel(ctx);
  renderFullStatePage(ctx);
  updateMainFlowPrompt(ctx);
  resetPoller(ctx, trackerDeps);
  globalThis.toastr?.success?.(`[BS BioTracker] ${selectedTrackName} 已${nextValue ? '标记为在场' : '标记为离场'}`);
}

function injectSelectedTrackPregnancy(ctx) {
  if (!selectedTrackName) return;
  const settings = getSettings(ctx);
  const chatState = getChatState(ctx, settings);
  debugInjectDraft = {
    ...debugInjectDraft,
    owner: selectedTrackName,
    mode: String(document.getElementById('bs-bt-debug-conception-mode')?.value || debugInjectDraft.mode || 'normal'),
    father: String(document.getElementById('bs-bt-debug-father')?.value ?? debugInjectDraft.father ?? '').trim(),
    race: String(document.getElementById('bs-bt-debug-race')?.value ?? debugInjectDraft.race ?? '人类').trim() || '人类',
    fetusCount: String(document.getElementById('bs-bt-debug-count')?.value ?? debugInjectDraft.fetusCount ?? '1'),
    genders: String(document.getElementById('bs-bt-debug-genders')?.value ?? debugInjectDraft.genders ?? '').trim(),
    equivalentDays: String(document.getElementById('bs-bt-debug-days')?.value ?? debugInjectDraft.equivalentDays ?? '0'),
    provider: String(document.getElementById('bs-bt-debug-provider')?.value ?? debugInjectDraft.provider ?? '').trim(),
    providerRace: String(document.getElementById('bs-bt-debug-provider-race')?.value ?? debugInjectDraft.providerRace ?? '').trim(),
    secondaryProvider: String(document.getElementById('bs-bt-debug-secondary-provider')?.value ?? debugInjectDraft.secondaryProvider ?? '').trim(),
    secondaryProviderRace: String(document.getElementById('bs-bt-debug-secondary-provider-race')?.value ?? debugInjectDraft.secondaryProviderRace ?? '').trim(),
    returner: String(document.getElementById('bs-bt-debug-returner')?.value ?? debugInjectDraft.returner ?? '').trim(),
    returnerRace: String(document.getElementById('bs-bt-debug-returner-race')?.value ?? debugInjectDraft.returnerRace ?? '').trim(),
    hostFetusIndex: String(document.getElementById('bs-bt-debug-host-fetus')?.value ?? debugInjectDraft.hostFetusIndex ?? ''),
    forceIdentical: Boolean(document.getElementById('bs-bt-debug-force-identical')?.checked),
    identicalSizes: String(document.getElementById('bs-bt-debug-identical-sizes')?.value ?? debugInjectDraft.identicalSizes ?? '').trim(),
    identicalSplit: String(document.getElementById('bs-bt-debug-identical-split')?.value ?? debugInjectDraft.identicalSplit ?? ''),
    forceChimera: Boolean(document.getElementById('bs-bt-debug-force-chimera')?.checked),
  };
  if (debugInjectDraft.mode === 'womb_return') debugInjectDraft.forceIdentical = false;
  const result = applyToolCall(chatState, {
    name: 'bsDebugInjectPregnancy',
    arguments: {
      female: selectedTrackName,
      mode: debugInjectDraft.mode,
      father: debugInjectDraft.father || String(getContextSafe()?.name1 || '').trim(),
      race: debugInjectDraft.race || '人类',
      fetusCount: Number(debugInjectDraft.fetusCount || 1),
      genders: debugInjectDraft.genders,
      equivalentDays: Number(debugInjectDraft.equivalentDays || 0),
      provider: debugInjectDraft.provider,
      providerRace: debugInjectDraft.providerRace,
      secondaryProvider: debugInjectDraft.secondaryProvider,
      secondaryProviderRace: debugInjectDraft.secondaryProviderRace,
      returner: debugInjectDraft.returner,
      returnerRace: debugInjectDraft.returnerRace,
      hostFetusIndex: Number(debugInjectDraft.hostFetusIndex),
      forceIdentical: debugInjectDraft.forceIdentical,
      identicalSizes: debugInjectDraft.identicalSizes,
      identicalSplit: debugInjectDraft.identicalSplit,
      forceChimera: debugInjectDraft.forceChimera,
    },
  });
  if (!result?.applied) {
    globalThis.toastr?.warning?.(result?.message || '[BS BioTracker] 注入失败');
    return;
  }
  recordChatStateSnapshot(ctx, chatState, { reason: 'debug_inject_pregnancy' });
  saveSettings(ctx);
  renderStatusPanel(ctx);
  renderFullStatePage(ctx);
  globalThis.toastr?.success?.(`[BS BioTracker] 已为 ${selectedTrackName} 注入调试妊娠状态`);
}

function bindDebugPregnancyDraftControls(root, refresh) {
  const bindText = (selector, key, fallback = '') => {
    root.querySelector(selector)?.addEventListener('input', (event) => {
      debugInjectDraft[key] = String(event.target?.value ?? fallback);
    });
  };
  root.querySelector('#bs-bt-debug-conception-mode')?.addEventListener('change', (event) => {
    debugInjectDraft.mode = String(event.target?.value || 'normal');
    closeRacePalettePopover();
    refresh();
  });
  bindText('#bs-bt-debug-father', 'father');
  bindText('#bs-bt-debug-race', 'race', '人类');
  bindText('#bs-bt-debug-count', 'fetusCount', '1');
  bindText('#bs-bt-debug-genders', 'genders');
  bindText('#bs-bt-debug-days', 'equivalentDays', '0');
  bindText('#bs-bt-debug-provider', 'provider');
  bindText('#bs-bt-debug-provider-race', 'providerRace');
  bindText('#bs-bt-debug-secondary-provider', 'secondaryProvider');
  bindText('#bs-bt-debug-secondary-provider-race', 'secondaryProviderRace');
  bindText('#bs-bt-debug-returner', 'returner');
  bindText('#bs-bt-debug-returner-race', 'returnerRace');
  bindText('#bs-bt-debug-identical-sizes', 'identicalSizes');
  root.querySelector('#bs-bt-debug-host-fetus')?.addEventListener('change', (event) => {
    debugInjectDraft.hostFetusIndex = String(event.target?.value || '');
  });
  root.querySelector('#bs-bt-debug-identical-split')?.addEventListener('change', (event) => {
    debugInjectDraft.identicalSplit = String(event.target?.value || '');
  });
  root.querySelector('#bs-bt-debug-force-identical')?.addEventListener('change', (event) => {
    debugInjectDraft.forceIdentical = Boolean(event.target?.checked);
  });
  root.querySelector('#bs-bt-debug-force-chimera')?.addEventListener('change', (event) => {
    debugInjectDraft.forceChimera = Boolean(event.target?.checked);
    closeRacePalettePopover();
    refresh();
  });
}

// ── 妊娠变速拉杆：对数刻度（0.03～280 差近一万倍，线性拉杆在慢的那端没有解析度），冻结（0）另外勾选 ──
const GESTATION_SLIDER_STEPS = 1000;

function gestationMultiplierToSliderPosition(multiplier) {
  const value = Math.max(GESTATION_SPEED_MIN, Math.min(GESTATION_SPEED_MAX, Number(multiplier) || 1));
  return Math.round(GESTATION_SLIDER_STEPS * Math.log(value / GESTATION_SPEED_MIN) / Math.log(GESTATION_SPEED_MAX / GESTATION_SPEED_MIN));
}

function sliderPositionToGestationMultiplier(position) {
  const ratio = Math.max(0, Math.min(GESTATION_SLIDER_STEPS, Number(position) || 0)) / GESTATION_SLIDER_STEPS;
  const raw = GESTATION_SPEED_MIN * ((GESTATION_SPEED_MAX / GESTATION_SPEED_MIN) ** ratio);
  // 拉到 1 附近就吸到 1（没有变速），其余取三位有效数字
  if (Math.abs(raw - 1) < 0.02) return 1;
  return Number(raw.toPrecision(3));
}

function formatGestationLength(days) {
  const value = Math.max(1, Math.round(days));
  if (value < 60) return `约 ${value} 天`;
  if (value < 730) return `约 ${value} 天（约 ${Math.round(value / 28)} 个月）`;
  return `约 ${value} 天（约 ${(value / 365).toFixed(1)} 年）`;
}

/** 拉杆下方的一句话：以种族速度 × 倍率换算整个孕期多长 */
function describeGestationSpeed(multiplier, speciesSpeed = 1) {
  const modifier = Number(multiplier);
  if (modifier === 0) return '冻结：胎儿停止发育，孕期不会推进';
  const species = Math.max(GESTATION_SPEED_MIN, Math.min(GESTATION_SPEED_MAX, Number(speciesSpeed) || 1));
  const speed = Math.max(GESTATION_SPEED_MIN, Math.min(GESTATION_SPEED_MAX, species * (Number.isFinite(modifier) ? modifier : 1)));
  const speciesNote = Math.abs(species - 1) > 1e-6 ? `（含种族速度 ×${Number(species.toPrecision(3))}）` : '';
  return `整个孕期${formatGestationLength(280 / speed)}${speciesNote}`;
}

function renderGestationSpeedSlider({ inputId, multiplier, speciesSpeed = 1, allowFreeze = true }) {
  const value = Number(multiplier);
  const frozen = allowFreeze && value === 0;
  const position = gestationMultiplierToSliderPosition(frozen ? 1 : value);
  const shown = frozen ? 0 : sliderPositionToGestationMultiplier(position);
  return `<div class="bs-bt-gestation-slider" data-gestation-slider data-species-speed="${escapeHtml(String(speciesSpeed))}">
      <div class="bs-bt-gestation-slider-head">
        <span>倍率 <output data-role="value">×${escapeHtml(String(shown))}</output></span>
        ${allowFreeze ? `<label class="bs-bt-gestation-slider-freeze"><input type="checkbox" data-role="freeze"${frozen ? ' checked' : ''} /> 冻结</label>` : ''}
      </div>
      <input type="range" data-role="range" min="0" max="${GESTATION_SLIDER_STEPS}" step="1" value="${position}"${frozen ? ' disabled' : ''} />
      <div class="bs-bt-gestation-slider-scale"><span>慢 ×${GESTATION_SPEED_MIN}</span><span>×1</span><span>快 ×${GESTATION_SPEED_MAX}</span></div>
      <input type="hidden" id="${escapeHtml(inputId)}" value="${escapeHtml(String(shown))}" />
      <small data-role="summary">${escapeHtml(describeGestationSpeed(shown, speciesSpeed))}</small>
    </div>`;
}

/** 绑定拉杆：数值写进隐藏栏位并触发 input，既有的草稿保存照旧运作 */
function bindGestationSpeedSlider(root) {
  root.querySelectorAll('[data-gestation-slider]').forEach((node) => {
    if (node.dataset.bound === 'true') return;
    node.dataset.bound = 'true';
    const range = node.querySelector('[data-role="range"]');
    const freeze = node.querySelector('[data-role="freeze"]');
    const hidden = node.querySelector('input[type="hidden"]');
    const output = node.querySelector('[data-role="value"]');
    const summary = node.querySelector('[data-role="summary"]');
    const update = () => {
      const frozen = Boolean(freeze?.checked);
      if (range) range.disabled = frozen;
      const value = frozen ? 0 : sliderPositionToGestationMultiplier(range?.value);
      if (hidden) {
        hidden.value = String(value);
        hidden.dispatchEvent(new Event('input', { bubbles: true }));
      }
      if (output) output.textContent = `×${value}`;
      if (summary) summary.textContent = describeGestationSpeed(value, node.dataset.speciesSpeed);
    };
    range?.addEventListener('input', update);
    freeze?.addEventListener('change', update);
  });
}

function setGestationSliderSpeciesSpeed(root, speciesSpeed) {
  root.querySelectorAll('[data-gestation-slider]').forEach((node) => {
    node.dataset.speciesSpeed = String(speciesSpeed);
    const hidden = node.querySelector('input[type="hidden"]');
    const summary = node.querySelector('[data-role="summary"]');
    if (summary) summary.textContent = describeGestationSpeed(hidden?.value, speciesSpeed);
  });
}

function getRegisterRaceSpeciesSpeed() {
  const race = String(document.getElementById('bs-bt-register-race')?.value || '').trim() || '人类';
  return Number(getMergedRacePhysiologyProfile(race)?.gestationSpeciesSpeed) || 1;
}

/** 注册页：勾「此角色使用妊娠变速」才显示拉杆；孕期长度随注册种族换算 */
function setupRegisterGestationSlider() {
  const toggle = document.getElementById('bs-bt-register-gestation-modifier');
  const anchor = document.getElementById('bs-bt-register-gestation-slider');
  if (!toggle || !anchor || anchor.dataset.ready === 'true') return;
  anchor.dataset.ready = 'true';
  anchor.innerHTML = renderGestationSpeedSlider({
    inputId: 'bs-bt-register-gestation-multiplier',
    multiplier: 1,
    speciesSpeed: getRegisterRaceSpeciesSpeed(),
    // 开局就冻结的角色极少，也容易被误当成延产或慢孕；真的需要就注册后到调试面板冻结
    allowFreeze: false,
  });
  bindGestationSpeedSlider(anchor);
  const sync = () => {
    anchor.hidden = !toggle.checked;
    const targetRow = document.getElementById('bs-bt-register-gestation-days-row');
    if (targetRow) targetRow.hidden = !toggle.checked;
    setGestationSliderSpeciesSpeed(anchor, getRegisterRaceSpeciesSpeed());
  };
  toggle.addEventListener('change', sync);
  const raceInput = document.getElementById('bs-bt-register-race');
  raceInput?.addEventListener('input', sync);
  raceInput?.addEventListener('change', sync);
  sync();
}

/**
 * 注册页的外口布局、育儿袋（1.6.0）与储精囊（1.6.3）：预设「交给模型」（照角色卡，没写照种族）；选了就以使用者为准。
 * 外口布局列出种族选项与两种孕夫布局，种族栏改了就重列。
 */
function setupRegisterOutletSelects() {
  const outlet = document.getElementById('bs-bt-register-outlet');
  const pouch = document.getElementById('bs-bt-register-pouch');
  const storage = document.getElementById('bs-bt-register-sperm-storage');
  if (!outlet || !pouch || outlet.dataset.ready === 'true') return;
  outlet.dataset.ready = 'true';
  const raceInput = document.getElementById('bs-bt-register-race');
  const sync = () => {
    const race = String(raceInput?.value || '').trim() || '人类';
    const options = getRegistryOutletOptions(race);
    const keep = outlet.value;
    outlet.innerHTML = [`<option value="">交给模型（种族预设：${escapeHtml(OUTLET_LAYOUT_LABELS[options[0]])}）</option>`,
      ...options.map((layout) => `<option value="${layout}">${escapeHtml(OUTLET_LAYOUT_LABELS[layout])}</option>`)].join('');
    outlet.value = options.includes(keep) ? keep : '';
    const keepPouch = pouch.value;
    pouch.innerHTML = `<option value="">交给模型（种族预设：${getPouchDefault(race) === 'on' ? '有' : '没有'}）</option><option value="on">有</option><option value="off">没有</option>`;
    pouch.value = keepPouch;
    if (storage) {
      const keepStorage = storage.value;
      const days = getRaceSpermStorageDays(race);
      storage.innerHTML = `<option value="">交给模型（种族预设：${days > 0 ? `有，约 ${Math.round(days * 10) / 10} 天减半` : '没有'}）</option>`
        + `<option value="on">有${days > 0 ? '' : `（约 ${SPERM_STORAGE_DAYS_DEFAULT} 天减半）`}</option><option value="off">没有</option>`;
      storage.value = keepStorage;
    }
  };
  raceInput?.addEventListener('input', sync);
  raceInput?.addEventListener('change', sync);
  // 种族调色盘改值不一定发事件：打开选单前再对一次
  outlet.addEventListener('focus', sync);
  pouch.addEventListener('focus', sync);
  storage?.addEventListener('focus', sync);
  sync();
}

function applySelectedTrackGestationModifier(ctx, clear = false) {
  if (!selectedTrackName) return;
  const settings = getSettings(ctx);
  const chatState = getChatState(ctx, settings);
  const name = String(document.getElementById('bs-bt-debug-gestation-name')?.value || '').trim();
  const multiplier = String(document.getElementById('bs-bt-debug-gestation-multiplier')?.value || '').trim();
  const description = String(document.getElementById('bs-bt-debug-gestation-description')?.value || '').trim();
  debugGestationModifierDraft = {
    owner: selectedTrackName,
    name,
    multiplier,
    description,
  };
  const result = applyToolCall(chatState, {
    name: 'bsDebugSetGestationModifier',
    arguments: {
      female: selectedTrackName,
      clear,
      name,
      multiplier: Number(multiplier || 1),
      description,
    },
  });
  if (!result?.applied) {
    globalThis.toastr?.warning?.(result?.message || '[BS BioTracker] 妊娠变速效果设置失败');
    return;
  }
  if (clear) {
    debugGestationModifierDraft = {
      owner: selectedTrackName,
      name: '',
      multiplier: '',
      description: '',
    };
  }
  recordChatStateSnapshot(ctx, chatState, { reason: clear ? 'debug_clear_gestation_modifier' : 'debug_set_gestation_modifier' });
  saveSettings(ctx);
  renderStatusPanel(ctx);
  renderFullStatePage(ctx);
  globalThis.toastr?.success?.(
    clear
      ? `[BS BioTracker] 已清除 ${selectedTrackName} 的妊娠变速效果`
      : `[BS BioTracker] 已为 ${selectedTrackName} 设置妊娠变速效果`,
  );
}

function setSelectedTrackProdromal(ctx, progressPercent) {
  if (!selectedTrackName) return;
  const settings = getSettings(ctx);
  const chatState = getChatState(ctx, settings);
  const result = applyToolCall(chatState, {
    name: 'bsDebugSetProdromal',
    arguments: {
      female: selectedTrackName,
      progressPercent: Number(progressPercent) || 0,
    },
  });
  if (!result?.applied) {
    globalThis.toastr?.warning?.(result?.message || '[BS BioTracker] 产兆前驱调试设置失败');
    return;
  }
  recordChatStateSnapshot(ctx, chatState, { reason: 'debug_set_prodromal' });
  saveSettings(ctx);
  renderStatusPanel(ctx);
  renderFullStatePage(ctx);
  globalThis.toastr?.success?.(`[BS BioTracker] 已将 ${selectedTrackName} 的产兆前驱进度设为 ${Math.round(Number(progressPercent) || 0)}%`);
}

function applySelectedTrackExtension(ctx, action) {
  if (!selectedTrackName) return;
  const settings = getSettings(ctx);
  const chatState = getChatState(ctx, settings);
  const result = applyToolCall(chatState, {
    name: 'bsExtendPregnancy',
    arguments: { female: selectedTrackName, action, reason: '调试面板' },
  });
  if (!result?.applied) {
    globalThis.toastr?.warning?.(result?.message || '[BS BioTracker] 延产调试失败');
    return;
  }
  recordChatStateSnapshot(ctx, chatState, { reason: action === 'induce' ? 'debug_induce_pregnancy' : 'debug_extend_pregnancy' });
  saveSettings(ctx);
  renderStatusPanel(ctx);
  renderFullStatePage(ctx);
  globalThis.toastr?.success?.(action === 'induce'
    ? `[BS BioTracker] 已为 ${selectedTrackName} 引产，进入产兆前驱`
    : `[BS BioTracker] 已为 ${selectedTrackName} 延产`);
}

function setSelectedTrackFetalPosition(ctx, scope) {
  if (!selectedTrackName) return;
  const read = (id) => scope.querySelector(id);
  const settings = getSettings(ctx);
  const chatState = getChatState(ctx, settings);
  const result = applyToolCall(chatState, {
    name: 'bsDebugSetFetalPosition',
    arguments: {
      female: selectedTrackName,
      fetusIndex: Number(read('#bs-bt-debug-position-fetus')?.value),
      tendencyAngle: read('#bs-bt-debug-position-angle')?.value ?? '',
      backSide: read('#bs-bt-debug-position-back')?.value ?? '',
      descentStage: read('#bs-bt-debug-position-descent')?.value ?? '',
      makePresenting: Boolean(read('#bs-bt-debug-position-presenting')?.checked),
      allowPathologicalState: Boolean(read('#bs-bt-debug-position-pathological')?.checked),
    },
  });
  if (!result?.applied) {
    globalThis.toastr?.warning?.(result?.message || '[BS BioTracker] 胎位调试失败');
    return;
  }
  recordChatStateSnapshot(ctx, chatState, { reason: 'debug_set_fetal_position' });
  saveSettings(ctx);
  renderStatusPanel(ctx);
  renderFullStatePage(ctx);
  globalThis.toastr?.success?.(`[BS BioTracker] ${result.message}`);
}

function toggleCharacterMoodEnabled(ctx, name) {
  const target = String(name || '').trim();
  if (!target) return;
  const settings = getSettings(ctx);
  const chatState = getChatState(ctx, settings);
  const next = !getCharacterMoodEnabled(chatState, target, ctx);
  if (!setCharacterMoodEnabled(chatState, target, next)) return;
  recordChatStateSnapshot(ctx, chatState, { reason: 'toggle_breeding_mood' });
  saveSettings(ctx);
  renderStatusPanel(ctx);
  renderFullStatePage(ctx);
  syncRegisterMoodToggleForTarget(ctx);
  updateMainFlowPrompt(ctx);
  globalThis.toastr?.success?.(`[BS BioTracker] ${target} 的繁育心情已${next ? '开启' : '关闭'}`);
}

function clearSelectedTrackContainer(ctx, container) {
  if (!selectedTrackName) return;
  if (!['sperms', 'fetuses', 'children'].includes(container)) return;
  const settings = getSettings(ctx);
  const chatState = getChatState(ctx, settings);
  const result = applyToolCall(chatState, {
    name: 'bsDebugClearContainers',
    arguments: {
      female: selectedTrackName,
      container,
    },
  });
  if (!result?.applied) {
    globalThis.toastr?.warning?.(result?.message || '[BS BioTracker] 容器淨空失败');
    return;
  }
  recordChatStateSnapshot(ctx, chatState, { reason: `debug_clear_${container}` });
  saveSettings(ctx);
  renderStatusPanel(ctx);
  renderFullStatePage(ctx);
  const label = container === 'sperms' ? '精液' : container === 'fetuses' ? '胎儿' : '孩子';
  globalThis.toastr?.success?.(`[BS BioTracker] 已为 ${selectedTrackName} 淨空${label}`);
}

/** 调试设定阻塞、快积时，同一项需求的慢积让位 */
function dropConflictingBoon(profile, symptomKey) {
  if (getBoonConflictKeys(profile.pregnant?.boons?.need?.key).includes(symptomKey)) setPregnancyBoon(profile, 'need', '');
}

function setSelectedTrackBlockage(ctx, key) {
  if (!selectedTrackName) return;
  const settings = getSettings(ctx);
  const chatState = getChatState(ctx, settings);
  const character = chatState.characters?.[selectedTrackName];
  if (!character?.profile) return;

  const profile = character.profile;
  const derivedType = String(profile?.base?.derivedType || '').trim();
  const exemptions = derivedType ? new Set(getDerivedTypeMetabolismExemptions(derivedType)) : new Set();
  const allowed = new Set(METABOLISM_DISPLAY_ORDER.filter((item) => !exemptions.has(item)));
  // 1.5.4 拆池：泄意、食意的症状落在底下的池
  for (const [pool, parent] of Object.entries({ urine: 'excretion', stool: 'excretion', food: 'hunger', thirst: 'hunger' })) if (!exemptions.has(parent)) allowed.add(pool);
  if (derivedType) {
    allowed.add('fluxPositive');
    allowed.add('fluxNegative');
  }

  const nextKey = String(key || '').trim();
  profile.pregnant = profile.pregnant && typeof profile.pregnant === 'object' ? profile.pregnant : {};
  if (!nextKey) {
    profile.pregnant.blockage = null;
  } else if (!allowed.has(nextKey)) {
    globalThis.toastr?.warning?.('[BS BioTracker] 该角色不能使用这个妊娠阻塞项');
    return;
  } else {
    profile.pregnant.blockage = {
      key: nextKey,
      severity: DEBUG_BLOCKAGE_DEFAULT_SEVERITY[nextKey] || 0.5,
    };
    if (profile.pregnant.acceleration?.key === nextKey) profile.pregnant.acceleration = null;
    dropConflictingBoon(profile, nextKey);
  }

  recordChatStateSnapshot(ctx, chatState, { reason: 'debug_set_pregnancy_blockage' });
  saveSettings(ctx);
  renderStatusPanel(ctx);
  renderFullStatePage(ctx);
  globalThis.toastr?.success?.(
    nextKey
      ? `[BS BioTracker] 已设置 ${selectedTrackName} 的妊娠阻塞：${DEBUG_BLOCKAGE_LABELS[nextKey] || nextKey}`
      : `[BS BioTracker] 已清除 ${selectedTrackName} 的妊娠阻塞`,
  );
}

function setSelectedTrackAcceleration(ctx, key) {
  if (!selectedTrackName) return;
  const settings = getSettings(ctx);
  const chatState = getChatState(ctx, settings);
  const character = chatState.characters?.[selectedTrackName];
  if (!character?.profile) return;

  const profile = character.profile;
  const derivedType = String(profile?.base?.derivedType || '').trim();
  const exemptions = derivedType ? new Set(getDerivedTypeMetabolismExemptions(derivedType)) : new Set();
  const allowed = new Set(METABOLISM_DISPLAY_ORDER.filter((item) => !exemptions.has(item)));
  // 1.5.4 拆池：泄意、食意的症状落在底下的池
  for (const [pool, parent] of Object.entries({ urine: 'excretion', stool: 'excretion', food: 'hunger', thirst: 'hunger' })) if (!exemptions.has(parent)) allowed.add(pool);
  if (derivedType) {
    allowed.add('fluxPositive');
    allowed.add('fluxNegative');
  }
  const nextKey = String(key || '').trim();
  profile.pregnant = profile.pregnant && typeof profile.pregnant === 'object' ? profile.pregnant : {};
  if (!nextKey) {
    profile.pregnant.acceleration = null;
  } else if (!allowed.has(nextKey)) {
    globalThis.toastr?.warning?.('[BS BioTracker] 该角色不能使用这个妊娠快积项');
    return;
  } else {
    profile.pregnant.acceleration = {
      key: nextKey,
      severity: DEBUG_BLOCKAGE_DEFAULT_SEVERITY[nextKey] || 0.5,
    };
    if (profile.pregnant.blockage?.key === nextKey) profile.pregnant.blockage = null;
    dropConflictingBoon(profile, nextKey);
  }
  recordChatStateSnapshot(ctx, chatState, { reason: 'debug_set_pregnancy_acceleration' });
  saveSettings(ctx);
  renderStatusPanel(ctx);
  renderFullStatePage(ctx);
  globalThis.toastr?.success?.(
    nextKey
      ? `[BS BioTracker] 已设置 ${selectedTrackName} 的妊娠快积：${DEBUG_BLOCKAGE_LABELS[nextKey] || nextKey}`
      : `[BS BioTracker] 已清除 ${selectedTrackName} 的妊娠快积`,
  );
}

function setSelectedTrackBoon(ctx, slot, key) {
  if (!selectedTrackName) return;
  const settings = getSettings(ctx);
  const chatState = getChatState(ctx, settings);
  const profile = chatState.characters?.[selectedTrackName]?.profile;
  if (!profile) return;
  const nextKey = String(key || '').trim();
  const label = slot === 'halo' ? '孕期光环' : '妊娠增益';
  if (!profile.pregnant || !setPregnancyBoon(profile, slot, nextKey, Number(chatState.minutesPassed) || 0)) {
    globalThis.toastr?.warning?.(slot === 'halo'
      ? '[BS BioTracker] 现在不能设置孕期光环：需要在妊娠期，且她心里有认定的父亲'
      : '[BS BioTracker] 该角色现在不能使用这个妊娠增益');
    return;
  }
  recordChatStateSnapshot(ctx, chatState, { reason: 'debug_set_pregnancy_boon' });
  saveSettings(ctx);
  renderStatusPanel(ctx);
  renderFullStatePage(ctx);
  globalThis.toastr?.success?.(
    nextKey
      ? `[BS BioTracker] 已设置 ${selectedTrackName} 的${label}${slot === 'halo' ? '' : `：${DEBUG_BOON_LABELS[nextKey] || nextKey}`}`
      : `[BS BioTracker] 已清除 ${selectedTrackName} 的${label}`,
  );
}

function bindDebugPanelControls(ctx, root, refresh = () => renderFullStatePage(ctx)) {
  bindGestationSpeedSlider(root);
  if (!root) return;
  bindDebugPregnancyDraftControls(root, refresh);
  root.querySelectorAll('[data-debug-immune]').forEach((node) =>
    node.addEventListener('click', () => {
      toggleSelectedTrackImmune(ctx, String(node.dataset.debugImmune || ''));
    }),
  );
  root.querySelectorAll('[data-env-heat-set]').forEach((node) =>
    node.addEventListener('click', () => {
      applyEnvHeatChange(ctx, {
        targetKind: node.getAttribute('data-env-heat-kind') || 'female',
        name: node.getAttribute('data-env-heat-name') || selectedTrackName || selectedFullStateName,
        envHeat: node.getAttribute('data-env-heat-set') || 'season',
      });
    }),
  );
  bindDebugPaceSection(root, {
    onApply: (name, action, fields) => applyPaceFromPanel(ctx, name, action, fields),
  });
  bindBodyDebugControls(ctx, root);
  root.querySelectorAll('[data-debug-action="inject-pregnancy"]').forEach((node) =>
    node.addEventListener('click', () => {
      injectSelectedTrackPregnancy(ctx);
    }),
  );
  root.querySelectorAll('[data-debug-action="toggle-presence"]').forEach((node) =>
    node.addEventListener('click', () => {
      toggleSelectedTrackPresence(ctx);
    }),
  );
  root.querySelectorAll('[data-fluid-key], [data-afterbirth-edit]').forEach((node) => {
    node.addEventListener('click', () => {
      if (!selectedTrackName) return;
      const birth = node.hasAttribute('data-afterbirth-edit');
      let edit;
      if (birth) {
        edit = readAfterbirthEdit(node);
        if (!edit) return;
      } else {
        const input = node.closest('.bs-bt-track-debug-field')?.querySelector('input');
        if (!input?.reportValidity()) return;
        const poolKey = node.dataset.fluidKey;
        edit = poolKey ? { poolKey, volumeMl: input.valueAsNumber } : { cervicalSeal: input.valueAsNumber };
      }
      const chatState = getChatState(ctx, getSettings(ctx));
      const result = applyToolCall(chatState, {
        name: birth ? 'bsDebugSetAfterbirth' : 'bsDebugSetGestationFluid',
        arguments: { female: selectedTrackName, ...edit },
      });
      if (!result?.applied) {
        globalThis.toastr?.warning?.(result?.message || '调试设置失败');
        return;
      }
      recordChatStateSnapshot(ctx, chatState, { reason: birth ? 'debug_set_afterbirth' : 'debug_set_gestation_fluid' });
      saveSettings(ctx);
      renderStatusPanel(ctx);
      renderFullStatePage(ctx);
      globalThis.toastr?.success?.(birth ? '已更新产后组织' : edit.poolKey ? '已更新液量' : '已更新宫颈封闭度');
    });
  });
  root.querySelectorAll('[data-debug-action="set-gestation-modifier"]').forEach((node) =>
    node.addEventListener('click', () => {
      applySelectedTrackGestationModifier(ctx, false);
    }),
  );
  root.querySelectorAll('[data-debug-action="clear-gestation-modifier"]').forEach((node) =>
    node.addEventListener('click', () => {
      applySelectedTrackGestationModifier(ctx, true);
    }),
  );
  root.querySelectorAll('[data-debug-action="set-prodromal"]').forEach((node) =>
    node.addEventListener('click', () => {
      const progressPercent = root.querySelector('#bs-bt-debug-prodromal-progress')?.value || '0';
      setSelectedTrackProdromal(ctx, progressPercent);
    }),
  );
  root.querySelectorAll('[data-debug-action="extend-pregnancy"]').forEach((node) =>
    node.addEventListener('click', () => applySelectedTrackExtension(ctx, 'extend')),
  );
  root.querySelectorAll('[data-debug-action="induce-pregnancy"]').forEach((node) =>
    node.addEventListener('click', () => applySelectedTrackExtension(ctx, 'induce')),
  );
  root.querySelectorAll('[data-mood-toggle-entry="debug"]').forEach((node) =>
    node.addEventListener('click', () => {
      toggleCharacterMoodEnabled(ctx, String(node.getAttribute('data-mood-toggle-name') || selectedTrackName || selectedFullStateName || ''));
    }),
  );
  root.querySelectorAll('[data-debug-action="set-fetal-position"]').forEach((node) =>
    node.addEventListener('click', () => setSelectedTrackFetalPosition(ctx, root)),
  );
  root.querySelectorAll('[data-debug-action="set-phase"]').forEach((node) =>
    node.addEventListener('click', () => {
      const stage = root.querySelector('#bs-bt-debug-phase-select')?.value;
      if (!stage || !selectedTrackName) return;
      const settings = getSettings(ctx);
      const chatState = getChatState(ctx, settings);
      const result = applyToolCall(chatState, {
        name: 'bsSetMenstrualPhases',
        arguments: { female: selectedTrackName, stage },
      });
      if (!result?.applied) {
        globalThis.toastr?.warning?.(result?.message || '[BS BioTracker] 切换失败');
        return;
      }
      recordChatStateSnapshot(ctx, chatState, { reason: 'debug_set_phase' });
      saveSettings(ctx);
      renderStatusPanel(ctx);
      renderFullStatePage(ctx);
      globalThis.toastr?.success?.(`[BS BioTracker] 已强制将 ${selectedTrackName} 切換至 ${stage}`);
    }),
  );
  root.querySelectorAll('[data-debug-action="set-blockage"]').forEach((node) =>
    node.addEventListener('click', () => {
      const key = root.querySelector('#bs-bt-debug-blockage-select')?.value || '';
      setSelectedTrackBlockage(ctx, key);
    }),
  );
  root.querySelectorAll('[data-holding-apply]').forEach((node) =>
    node.addEventListener('click', () => applyHoldingFromPanel(ctx, node.closest('[data-holding-for]'))),
  );
  root.querySelectorAll('[data-intimacy-apply]').forEach((node) =>
    node.addEventListener('click', () => applyIntimacySeedFromPanel(ctx, node.closest('[data-intimacy-seed-for]'))),
  );
  root.querySelectorAll('[data-debug-action="set-acceleration"]').forEach((node) =>
    node.addEventListener('click', () => {
      const key = root.querySelector('#bs-bt-debug-acceleration-select')?.value || '';
      setSelectedTrackAcceleration(ctx, key);
    }),
  );
  for (const slot of ['need', 'halo']) {
    root.querySelectorAll(`[data-debug-action="set-${slot}-boon"]`).forEach((node) =>
      node.addEventListener('click', () => {
        setSelectedTrackBoon(ctx, slot, root.querySelector(`#bs-bt-debug-${slot}-boon-select`)?.value || '');
      }),
    );
  }
  root.querySelectorAll('[data-debug-clear]').forEach((node) =>
    node.addEventListener('click', () => {
      clearSelectedTrackContainer(ctx, String(node.getAttribute('data-debug-clear') || ''));
    }),
  );
  root.querySelector('#bs-bt-debug-prodromal-progress')?.addEventListener('input', (event) => {
    const output = root.querySelector('#bs-bt-debug-prodromal-output');
    if (output) output.textContent = `${String(event.target?.value || '0')}%`;
  });
  root.querySelector('#bs-bt-debug-gestation-name')?.addEventListener('input', (event) => {
    debugGestationModifierDraft.owner = selectedTrackName;
    debugGestationModifierDraft.name = String(event.target?.value || '');
  });
  root.querySelector('#bs-bt-debug-gestation-multiplier')?.addEventListener('input', (event) => {
    debugGestationModifierDraft.owner = selectedTrackName;
    debugGestationModifierDraft.multiplier = String(event.target?.value || '');
  });
  root.querySelector('#bs-bt-debug-gestation-description')?.addEventListener('input', (event) => {
    debugGestationModifierDraft.owner = selectedTrackName;
    debugGestationModifierDraft.description = String(event.target?.value || '');
  });
  root.querySelectorAll('[data-race-picker-target]').forEach((node) =>
    node.addEventListener('click', () => {
      const target = String(node.dataset.racePickerTarget || '');
      if (racePaletteState.isOpen && racePaletteState.targetInputId === target) closeRacePalettePopover();
      else openRacePalettePopover(target);
      refresh();
    }),
  );
  root.querySelector('#bs-bt-race-derived')?.addEventListener('change', (event) => {
    racePaletteState.selectedDerivedType = String(event.target?.value || '');
    refresh();
  });
  root.querySelector('#bs-bt-race-derived-subtype')?.addEventListener('input', (event) => {
    racePaletteState.derivedSubtype = String(event.target?.value || '');
  });
  root.querySelector('#bs-bt-race-primary')?.addEventListener('change', (event) => {
    racePaletteState.selectedRace = String(event.target?.value || '人类');
    refresh();
  });
  root.querySelector('#bs-bt-race-subtype')?.addEventListener('input', (event) => {
    racePaletteState.subtype = String(event.target?.value || '');
  });
  root.querySelectorAll('[data-race-remove-index]').forEach((node) =>
    node.addEventListener('click', () => {
      const index = Number(node.getAttribute('data-race-remove-index'));
      if (!Number.isInteger(index) || index < 0) return;
      removeRacePaletteTag(racePaletteState, index);
      refresh();
    }),
  );
  root.querySelector('[data-race-action="append"]')?.addEventListener('click', () => {
    const raceName = String(racePaletteState.selectedRace || '').trim();
    const subtype = String(racePaletteState.subtype || '').trim();
    const raceTag = raceName ? `${raceName}${subtype ? `-${subtype}` : ''}` : '';
    if (!raceTag) {
      globalThis.toastr?.warning?.('[BS BioTracker] 请先选择种族');
      return;
    }
    appendRacePaletteTag(racePaletteState, raceTag);
    racePaletteState.selectedRace = '人类';
    racePaletteState.subtype = '';
    refresh();
  });
  root.querySelector('[data-race-action="cancel"]')?.addEventListener('click', () => {
    closeRacePalettePopover();
    refresh();
    refreshRegisterRacePalette();
  });
  root.querySelector('[data-race-action="confirm"]')?.addEventListener('click', () => {
    const descriptor = buildRacePaletteDescriptor(racePaletteState);
    if (!descriptor) {
      globalThis.toastr?.warning?.('[BS BioTracker] 请先加入至少一个种族 tag');
      return;
    }
    const target = document.getElementById(racePaletteState.targetInputId);
    if (!target) return;
    const current = String(target.value || '').trim();
    target.value = isRegisterRaceTarget(racePaletteState.targetInputId) ? descriptor : (current ? `${current},${descriptor}` : descriptor);
    // 注册页的外口、育儿袋与剑外形选单照种族重列
    if (isRegisterRaceTarget(racePaletteState.targetInputId)) target.dispatchEvent(new Event('change', { bubbles: true }));
    const draftRaceKey = {
      'bs-bt-debug-race': 'race',
      'bs-bt-debug-provider-race': 'providerRace',
      'bs-bt-debug-secondary-provider-race': 'secondaryProviderRace',
      'bs-bt-debug-returner-race': 'returnerRace',
    }[racePaletteState.targetInputId];
    if (draftRaceKey) debugInjectDraft[draftRaceKey] = target.value;
    closeRacePalettePopover();
    refresh();
    refreshRegisterRacePalette();
  });
}

function openRacePalettePopover(targetInputId) {
  const editsExistingValue = isRegisterRaceTarget(targetInputId) || isCalculatorRaceTarget(targetInputId);
  const selection = createRacePaletteSelection(editsExistingValue ? document.getElementById(targetInputId)?.value : '');
  racePaletteState = {
    targetInputId,
    isOpen: true,
    selectedRace: '人类',
    subtype: '',
    ...selection,
    shareInvalid: false,
  };
  refreshRegisterRacePalette();
}

function closeRacePalettePopover() {
  racePaletteState.isOpen = false;
  refreshRegisterRacePalette();
}

function refreshRegisterRacePalette() {
  racePaletteState.shareInvalid = false;
  const paletteModal = document.getElementById('bs-bt-race-palette-modal');
  if (paletteModal) {
    paletteModal.hidden = !racePaletteState.isOpen;
    paletteModal.innerHTML = racePaletteState.isOpen ? renderRacePaletteBody() : '';
  }
  document.querySelectorAll('[data-race-palette-anchor]').forEach((anchor) => {
    anchor.innerHTML = '';
  });
}

function bindCalculatorRacePalette() {
  const root = document.querySelector('[data-encyclopedia-page="calculator"]');
  if (!(root instanceof HTMLElement) || root.dataset.racePaletteBound === 'true') return;
  root.dataset.racePaletteBound = 'true';

  root.addEventListener('click', (event) => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    const pickerButton = target.closest('[data-race-picker-target]');
    if (pickerButton) {
      const inputId = String(pickerButton.getAttribute('data-race-picker-target') || '');
      if (!isCalculatorRaceTarget(inputId)) return;
      if (racePaletteState.isOpen && racePaletteState.targetInputId === inputId) closeRacePalettePopover();
      else openRacePalettePopover(inputId);
      refreshRegisterRacePalette();
    }
  });
}

function bindRacePaletteModal(ctx) {
  const modal = document.getElementById('bs-bt-race-palette-modal');
  if (!(modal instanceof HTMLElement) || modal.dataset.racePaletteBound === 'true') return;
  modal.dataset.racePaletteBound = 'true';

  modal.addEventListener('click', (event) => {
    const target = event.target;
    if (!(target instanceof Element) || !racePaletteState.isOpen) return;
    const removeButton = target.closest('[data-race-remove-index]');
    if (removeButton) {
      const index = Number(removeButton.getAttribute('data-race-remove-index'));
      if (Number.isInteger(index) && index >= 0) {
        removeRacePaletteTag(racePaletteState, index);
        refreshRegisterRacePalette();
      }
      return;
    }

    const actionButton = target.closest('[data-race-action]');
    if (!actionButton) return;
    const action = String(actionButton.getAttribute('data-race-action') || '');
    if (action === 'equalize') {
      equalizeRacePalette(racePaletteState);
      refreshRegisterRacePalette();
      return;
    }
    if (action === 'append') {
      const raceName = String(racePaletteState.selectedRace || '').trim();
      const subtype = String(racePaletteState.subtype || '').trim();
      const raceTag = raceName ? `${raceName}${subtype ? `-${subtype}` : ''}` : '';
      if (!raceTag) {
        globalThis.toastr?.warning?.('[BS BioTracker] 请先选择种族');
        return;
      }
      appendRacePaletteTag(racePaletteState, raceTag);
      racePaletteState.selectedRace = '人类';
      racePaletteState.subtype = '';
      refreshRegisterRacePalette();
      return;
    }
    if (action === 'cancel') {
      closeRacePalettePopover();
      refreshRegisterRacePalette();
      return;
    }
    if (action === 'confirm') {
      const descriptor = buildRacePaletteDescriptor(racePaletteState);
      if (!descriptor) {
        globalThis.toastr?.warning?.('[BS BioTracker] 请先加入至少一个种族 tag');
        return;
      }
      const input = document.getElementById(racePaletteState.targetInputId);
      if (!(input instanceof HTMLInputElement)) return;
      const replacesValue = isRegisterRaceTarget(racePaletteState.targetInputId)
        || isCalculatorRaceTarget(racePaletteState.targetInputId);
      const current = String(input.value || '').trim();
      input.value = replacesValue ? descriptor : (current ? `${current},${descriptor}` : descriptor);
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
      const draftRaceKey = {
        'bs-bt-debug-race': 'race',
        'bs-bt-debug-provider-race': 'providerRace',
        'bs-bt-debug-secondary-provider-race': 'secondaryProviderRace',
        'bs-bt-debug-returner-race': 'returnerRace',
      }[racePaletteState.targetInputId];
      if (draftRaceKey) debugInjectDraft[draftRaceKey] = input.value;
      closeRacePalettePopover();
      if (draftRaceKey && ctx) renderStatusPanel(ctx);
    }
  });

  modal.addEventListener('change', (event) => {
    const target = event.target;
    if (!(target instanceof HTMLSelectElement) || !racePaletteState.isOpen) return;
    if (target.id === 'bs-bt-race-derived') racePaletteState.selectedDerivedType = String(target.value || '');
    if (target.id === 'bs-bt-race-primary') racePaletteState.selectedRace = String(target.value || '人类');
    refreshRegisterRacePalette();
  });

  modal.addEventListener('input', (event) => {
    const target = event.target;
    if (!(target instanceof HTMLInputElement) || !racePaletteState.isOpen) return;
    if (target.hasAttribute('data-race-share-index')) {
      const index = Number(target.dataset.raceShareIndex);
      const valid = setRacePalettePercent(racePaletteState, index, target.value);
      racePaletteState.shareInvalid = !valid;
      const status = modal.querySelector('[data-race-share-status]');
      if (status) status.textContent = valid ? '合计 100%' : '请输入 0–100 之间的百分比';
      const confirm = modal.querySelector('[data-race-action="confirm"]');
      if (confirm) confirm.disabled = !valid;
      if (valid) modal.querySelectorAll('[data-race-share-index]').forEach((node) => {
        if (node !== target) node.value = palettePercentText(racePaletteState.bloodline[racePaletteState.raceTags[Number(node.dataset.raceShareIndex)]]);
      });
      return;
    }
    if (target.id === 'bs-bt-race-derived-subtype') racePaletteState.derivedSubtype = String(target.value || '');
    if (target.id === 'bs-bt-race-subtype') racePaletteState.subtype = String(target.value || '');
  });
}

/** 连接配置组下拉：只列名称，Key 不显示 */
function renderApiProfileSelect(settings, selectedName = '') {
  const select = document.getElementById('bs-bt-api-profile-select');
  if (!select) return;
  const profiles = Array.isArray(settings.apiProfiles) ? settings.apiProfiles : [];
  const keep = selectedName || select.value;
  select.innerHTML = profiles.length > 0
    ? `<option value="">选择配置组以套用</option>${profiles.map((profile) => `<option value="${escapeHtml(profile.name)}">${escapeHtml(profile.name)}</option>`).join('')}`
    : '<option value="">尚未保存配置组</option>';
  select.value = profiles.some((profile) => profile.name === keep) ? keep : '';
}

function populateModelList(settings) {
  const select = document.getElementById('bs-bt-model-list');
  if (!select) return;
  const models = Array.isArray(settings.modelOptions) ? settings.modelOptions : [];
  select.innerHTML = '';
  if (models.length === 0) {
    const option = document.createElement('option');
    option.value = '';
    option.textContent = '请先连接并拉取模型';
    select.appendChild(option);
    return;
  }
  const placeholder = document.createElement('option');
  placeholder.value = '';
  placeholder.textContent = '选择一个模型';
  select.appendChild(placeholder);
  for (const modelId of models) {
    const option = document.createElement('option');
    option.value = modelId;
    option.textContent = modelId;
    if (modelId === settings.model) option.selected = true;
    select.appendChild(option);
  }
}

async function connectAndLoadModels(ctx) {
  const settings = getSettings(ctx);
  const button = document.getElementById('bs-bt-connect');
  setButtonBusy(button, true, '连接中...');
  setConnectStatus('连接中，正在拉取模型...');
  try {
    const models = await fetchModelList(settings);
    settings.modelOptions = models;
    if (!settings.model || !models.includes(settings.model)) settings.model = models[0];
    saveSettings(ctx);
    populateModelList(settings);
    const modelInput = document.getElementById('bs-bt-model');
    if (modelInput) modelInput.value = settings.model;
    setConnectStatus(`已连接，拉取到 ${models.length} 个模型`);
    globalThis.toastr?.success?.(`[BS BioTracker] 已拉取 ${models.length} 个模型`);
  } catch (error) {
    console.error('[BS BioTracker] connectAndLoadModels failed', error);
    setConnectStatus(String(error?.message || error), true);
    globalThis.toastr?.error?.(String(error?.message || error), '[BS BioTracker]');
  } finally {
    setButtonBusy(button, false, '连接并拉取模型');
  }
}

/** 实际父方名单：嵌合体读 fatherSources，否则拆「A × B」 */
function listGeneticFathers(record) {
  const sources = Array.isArray(record?.chimera?.fatherSources) && record.chimera.fatherSources.length > 0
    ? record.chimera.fatherSources
    : String(record?.fathers || '').split('×');
  return sources.map((part) => String(part || '').trim()).filter(Boolean);
}

// 精方单页的「孕中胎儿」预设折叠，使用者展开后重绘仍保持
let sireFetusesOpen = false;

/**
 * 精方的血缘：子女只计数，要看谁是谁点族谱；
 * 还在肚子里的胎儿另列——他是亲生父亲，或母亲认定孩子是他的（可能不是亲生）。
 */
function collectSireLineage(chatState, sireName) {
  let childCount = 0;
  const fetuses = [];
  for (const [ownerName, character] of Object.entries(chatState.characters || {})) {
    for (const child of (Array.isArray(character?.profile?.children) ? character.profile.children : [])) {
      if (listGeneticFathers(child).includes(sireName)) childCount += 1;
    }
    (Array.isArray(character?.profile?.pregnant?.fetuses) ? character.profile.pregnant.fetuses : []).forEach((fetus, index) => {
      const isGenetic = listGeneticFathers(fetus).includes(sireName);
      const isClaimed = String(fetus?.selectedFather || '').trim() === sireName;
      if (!isGenetic && !isClaimed) return;
      // 亲生：遗传上是他的；认定：母亲认定父亲是他（selectedFather），实际不是
      const relation = isGenetic && isClaimed ? '亲生·认定' : isGenetic ? '亲生' : '认定';
      fetuses.push({ name: `${ownerName} 胎儿${index + 1}`, relation });
    });
  }
  return { childCount, fetuses };
}

/** 扶她的生理资料与描述读卵方，精方档案只留精方专属栏位 */
function getSireTrackBase(chatState, name) {
  const isFuta = Object.prototype.hasOwnProperty.call(chatState.characters || {}, name);
  return { isFuta, base: isFuta ? (chatState.characters[name]?.profile?.base || {}) : getSireRecord(chatState, name) };
}

function buildSireOverviewStats(chatState, name, identity, record) {
  if (identity.hasEgg && identity.character?.profile) {
    const base = identity.character.profile.base || {};
    const stage = String(base.stage || '');
    const profile = identity.character.profile;
    return [
      { label: '活力', value: Number(base.vitality) || 0, cap: VITALITY_CAPS[Math.max(1, Math.min(7, Math.round(Number(base.vitalityLevel) || 4)))] || 125 },
      { label: '性欲', value: Number(base.libido) || 0, cap: getLibidoCap(stage, profile) },
      { label: '情压', value: Number(base.psyStress) || 0, cap: PSY_STRESS_CAPS[Math.max(1, Math.min(7, Math.round(Number(base.psyStressLevel) || 4)))] || 110 },
      { label: '宫压', value: Number(base.uterinePressure) || 0, cap: getUterinePressureCap(stage, profile) },
    ];
  }
  const sireBase = identity.sharedBase || record || {};
  const vitLevel = Math.max(1, Math.min(7, Math.round(Number(sireBase?.vitalityLevel) || 4)));
  const psyLevel = Math.max(1, Math.min(7, Math.round(Number(sireBase?.psyStressLevel) || 4)));
  const vitCap = VITALITY_CAPS[vitLevel] || 125;
  const psyCap = PSY_STRESS_CAPS[psyLevel] || 110;
  return [
    { label: '活力', value: sireBase?.vitality != null && Number.isFinite(Number(sireBase.vitality)) ? Number(sireBase.vitality) : vitCap, cap: vitCap },
    { label: '性欲', value: sireBase?.libido != null && Number.isFinite(Number(sireBase.libido)) ? Number(sireBase.libido) : 0, cap: 100 },
    { label: '情压', value: sireBase?.psyStress != null && Number.isFinite(Number(sireBase.psyStress)) ? Number(sireBase.psyStress) : Math.round(psyCap * 0.5), cap: psyCap },
  ];
}

function renderSireReserveCollapsibleSection(chatState, name, record, base, metaRow, ownerKey) {
  const state = getSireQualityState(chatState, name);
  const sword = formatSwordLabel(base || {}, record.swordOffset);
  const volumeVal = normalizeSemenVolume(record.semenVolume);
  const volumeLabel = `${SEMEN_VOLUME_LABELS[volumeVal] || '一般'} ×${volumeVal}`;
  const isOpen = sireCycleDetailsOpenByOwner.get(ownerKey) === true;
  const reservePct = state ? Math.round(Math.max(0, Math.min(1, state.reserve)) * 100) : 100;
  const recoveryText = state && Number.isFinite(Number(state.recoveryRate))
    ? ` · 恢复 ×${Number(state.recoveryRate).toFixed(2)}${Number.isFinite(Number(state.halfLifeHours)) ? `（半衰期 ${Number(state.halfLifeHours).toFixed(1)}h）` : ''}`
    : '';
  const reserveSummary = state?.alwaysPeak
    ? '恒定巅峰（满存量·作弊锁定）'
    : `存量 ${reservePct}%${recoveryText}${state && state.restDays >= 1 ? ` · 上次射精约 ${Math.floor(state.restDays)} 天前` : ''}`;
  const detailRows = [
    ...renderSireQualityRows(chatState, name, record, metaRow),
    metaRow('精量', volumeLabel),
    ...(state && state.vitalityQuality != null ? [metaRow('活力品质倍率', `×${Number(state.vitalityQuality).toFixed(2)}`)] : []),
    ...(state && state.stressQuality != null ? [metaRow('情压品质倍率', `×${Number(state.stressQuality).toFixed(2)}`)] : []),
    ...(state && state.recoveryRate != null ? [metaRow('存量恢复倍率', `×${Number(state.recoveryRate).toFixed(2)}${state.halfLifeHours != null ? `（半衰期 ${Number(state.halfLifeHours).toFixed(1)}h）` : ''}`)] : []),
    ...(state && state.amountHint != null ? [metaRow('性欲精量参考', `×${Number(state.amountHint).toFixed(2)}（仅供 LLM 参考）`)] : []),
    ...(sword ? [metaRow('剑', sword.value, sword.title)] : []),
    ...(record.alwaysPeak ? [metaRow('恒定巅峰', '作弊开启')] : []),
    ...(record.fetalGuard ? [metaRow('胎儿守护', '作弊开启')] : []),
  ].join('');
  return `
    <div class="bs-bt-track-section bs-bt-sire-reserve-summary">
      <div class="bs-bt-track-section-title">精方存量与恢复</div>
      <div class="bs-bt-track-meta">
        ${metaRow('当前状态', reserveSummary)}
      </div>
      <details class="bs-bt-sire-reserve-details" data-sire-reserve-details="${escapeHtml(ownerKey)}"${isOpen ? ' open' : ''}>
        <summary>展开查看精子品质、精量、剑偏移与周期明细</summary>
        <div class="bs-bt-track-meta">${detailRows}</div>
        ${renderSireCycleSections(chatState, name)}
      </details>
    </div>
  `;
}

function renderSireSkillSection(chatState, name, identity) {
  if (!extensionSystems.skill) return '';
  const profile = identity.sharedProfile || (identity.hasEgg ? identity.character?.profile : identity.sire);
  const skillCatalog = chatState?.skillCatalog || [];
  const enrichSkill = (entry) => ({ ...entry, name: getSkillDefinitionDisplay(skillCatalog, entry.skillId).name });
  const enrichTalent = (entry) => ({ ...entry, name: getSkillDefinitionDisplay(skillCatalog, entry.skillId).name, label: getTalentLabel(entry) });
  return renderTrackSkillSection({
    name,
    experience: {
      skills: normalizeSkillList(profile?.skills).map(enrichSkill),
      talents: normalizeTalentList(profile?.talents).map(enrichTalent),
      skillHistory: Array.isArray(profile?.skillHistory)
        ? profile.skillHistory.map((ev) => ({ ...ev, skillName: getSkillDefinitionDisplay(skillCatalog, ev.skillId).name }))
        : [],
    },
  });
}

function renderPureSireTrackContent(chatState, name, subpage, ctx, content) {
  if (!content) return;
  const activeTab = subpage === 'pregnancy' || !TRACK_SIRE_SUBPAGES.includes(subpage) ? 'overview' : subpage;
  const record = getSireRecord(chatState, name);
  if (!name || !record) {
    content.innerHTML = '<div class="bs-bt-connect-status">请从人物清单选择一位角色。</div>';
    trackContentRenderCache.delete(content);
    return;
  }
  const identity = resolvePersonIdentity(chatState, name);
  const { sharedBase: base } = identity;
  const sharedProfile = identity.sharedProfile || record;
  const minutesPassed = Number(chatState.minutesPassed) || 0;
  const chatKey = ctx ? getChatKey(ctx) : '';
  const ownerKey = `${chatKey}::${name}`;
  const viewKey = JSON.stringify([ownerKey, 'sire', activeTab]);

  const metaRow = (label, value, title = '') => `<div class="bs-bt-track-meta-row"${title ? ` title="${escapeHtml(title)}"` : ''}><span class="bs-bt-track-meta-label">${escapeHtml(label)}</span><span class="bs-bt-track-meta-value">${escapeHtml(String(value))}</span></div>`;
  const section = (title, rows) => `<div class="bs-bt-track-section"><div class="bs-bt-track-section-title">${escapeHtml(title)}</div><div class="bs-bt-track-meta">${rows}</div></div>`;

  const outfitView = buildOutfitView(sharedProfile, chatState, name);
  const bodySummaryRows = buildSharedBodySummaryRows(chatState, name);
  const closeupInput = buildSharedBellyCloseupInput(chatState, name, {
    outfitView,
    minutesPassed,
  });
  const immuneMeta = getCharacterMetabolismImmune(chatState, name);
  const stats = buildSireOverviewStats(chatState, name, identity, record);
  const lineage = collectSireLineage(chatState, name);
  const symptoms = listCouvadeBadges(chatState, name);

  let markup = '';
  if (activeTab === 'overview') {
    const metabHtml = immuneMeta
      ? '<div class="bs-bt-track-description-empty">代谢免疫已开启（可在变量页「调试」中解除，解除后显示适用需求与自理设置）</div>'
      : renderMetabolismSummary(getMetabolismSummary(sharedProfile?.metabolism || {}, { metabolism: false }, base?.derivedType, null, null, null));
    const transformSource = { base: { transforming: sharedProfile?.base?.transforming ?? record.transforming } };
    const transformItems = transformSource?.base?.transforming ? getTransformProgressItems(transformSource, minutesPassed) : [];
    const outfitCompactHtml = extensionSystems.wardrobe && outfitView.enabled
      ? `<div class="bs-bt-track-section"><div class="bs-bt-track-section-title">穿着与衣柜</div><div class="bs-bt-track-meta">${metaRow('当前穿着', getOutfitSummary(outfitView))}</div><div class="bs-bt-action-row"><button type="button" class="menu_button" data-open-wardrobe-for="${escapeHtml(name)}">打开衣柜</button></div></div>`
      : '';
    markup = [
      section('角色概览', [
        metaRow('姓名', name),
        metaRow('身份', '纯精方'),
        metaRow('在场', base?.isHere === false ? '离场' : '在场'),
        metaRow('种族', formatRaceLabel(base?.race, base?.derivedType)),
        metaRow('血脉', formatBloodlineLabel(base?.race, base?.bloodline, base?.bloodlineSource) || '未知'),
        metaRow('年龄', base?.age !== null && base?.age !== undefined ? formatAgeWithBirthday(base.age, minutesPassed) : '未记录'),
        metaRow('体型', formatCharacterBodySizeLabel(base || {})),
        ...(formatAltFormBodySizeLabel(base || {}) ? [metaRow('变化态体型', formatAltFormBodySizeLabel(base || {}))] : []),
      ].join('')),
      `<div class="bs-bt-track-section">
        <div class="bs-bt-track-section-title">状态值</div>
        <div class="bs-bt-track-progress-list">${renderProgressList(stats)}</div>
        ${symptoms.length ? `<div class="bs-bt-symptom-bar"><span class="bs-bt-symptom-bar-label">症状</span>${renderSymptomBadges(symptoms)}</div>` : ''}
      </div>`,
      renderSireReserveCollapsibleSection(chatState, name, record, base, metaRow, ownerKey),
      outfitCompactHtml,
      `<div class="bs-bt-track-section"><div class="bs-bt-track-section-title">代谢需求</div>${metabHtml}</div>`,
      renderPouchSection(chatState, name, base, minutesPassed),
      transformItems.length ? `<div class="bs-bt-track-section bs-bt-track-stage-progress"><div class="bs-bt-track-section-title">转化进度</div>${renderProgressList(transformItems)}</div>` : '',
      `<div class="bs-bt-action-row"><button type="button" class="menu_button" data-sire-full-state="${escapeHtml(name)}">变量</button></div>`,
    ].join('');
  } else if (activeTab === 'description') {
    const rawNormalDesc = sharedProfile?.descriptions?.normalDescription ?? record?.descriptions?.normalDescription;
    const descriptions = parseDescriptionBlocks(rawNormalDesc, minutesPassed);
    const fakeViewModel = {
      name,
      overview: {
        bodySizeLabel: formatCharacterBodySizeLabel(base || {}),
        altFormBodySizeLabel: formatAltFormBodySizeLabel(base || {}),
        bellySize: closeupInput?.bellySize || 0,
        nowMinutes: minutesPassed,
      },
      outfit: outfitView,
      pregnancy: {
        closeup: closeupInput || { drawable: false },
        displayColors: readSharedDisplay(chatState, name),
        womb: null,
      },
    };
    markup = [
      renderBellyCloseupSection(fakeViewModel),
      renderBodySummarySection(bodySummaryRows),
      section('种族与血脉', [
        metaRow('种族', formatRaceLabel(base?.race, base?.derivedType)),
        metaRow('血脉', formatBloodlineLabel(base?.race, base?.bloodline, base?.bloodlineSource) || '未知'),
        ...(normalizeDerivedTransformLog(sharedProfile?.derivedTransforms ?? record?.derivedTransforms).length
          ? [metaRow('转化经历', normalizeDerivedTransformLog(sharedProfile?.derivedTransforms ?? record?.derivedTransforms).slice(-2).map((item) => `${item.time ? `${item.time} ` : ''}${describeDerivedTransform(item)}`).join('；'))]
          : []),
      ].join('')),
      renderWardrobeDescriptionSection(fakeViewModel),
      renderDescriptionGroup('基本描述', descriptions),
    ].join('');
  } else if (activeTab === 'experience') {
    markup = [
      section('经历与关系', renderSireExperienceRows(chatState, name, metaRow)),
      renderSireSkillSection(chatState, name, identity),
      `<div class="bs-bt-track-section">
        <div class="bs-bt-track-section-title">血缘</div>
        <div class="bs-bt-track-meta">
          <div class="bs-bt-track-meta-row bs-bt-track-lineage-row">
            <span class="bs-bt-track-meta-label">${escapeHtml(lineage.childCount > 0 ? `共 ${lineage.childCount} 名子女` : '暂无子女记录')}</span>
            <button type="button" class="menu_button bs-bt-library-save" data-library-kind="sire" data-library-name="${escapeHtml(name)}" title="把这名精方的基础资料存进全域角色库，别的聊天可在注册页带入">存入角色库</button>
            <button type="button" class="menu_button bs-bt-lineage-open" data-lineage-center="${escapeHtml(name)}">族谱</button>
          </div>
          ${lineage.fetuses.length > 0 ? `<details class="bs-bt-track-sire-fetuses"${sireFetusesOpen ? ' open' : ''}>
            <summary title="亲生：他是遗传上的父亲；认定：母亲认定父亲是他，实际不是">孕中胎儿（${lineage.fetuses.length}）</summary>
            ${lineage.fetuses.map((fetus) => metaRow(fetus.name, fetus.relation)).join('')}
          </details>` : ''}
        </div>
      </div>`,
    ].join('');
  } else {
    const cognitionRecords = Array.isArray(sharedProfile?.cognitionRecords) ? sharedProfile.cognitionRecords : [];
    const cognitionEarlier = describeCognitionSummary(sharedProfile?.cognitionSummary);
    const diaryEnabled = extensionSystems.diary;
    const diaryEntries = Array.isArray(sharedProfile?.diary) ? sharedProfile.diary : [];
    const selectedContextId = selectedMoodContextByOwner.get(ownerKey) || '';
    const diarySectionHtml = diaryEnabled
      ? renderCardCarouselSection('日记', diaryEntries, (item, index) => renderDiaryPage(item, index, diaryEntries.length), '当前无日记记录', `sire-diary:${name}`)
      : '';
    markup = renderV183MoodTab({
      chatState,
      ctx,
      name,
      role: 'sire',
      selectedContextId,
      cognitionTimelineHtml: renderCognitionTimeline(cognitionRecords, cognitionEarlier),
      diarySectionHtml,
      pinBadgeHtml: PIN_BADGE_HTML,
    });
  }

  const cached = trackContentRenderCache.get(content);
  if (cached?.viewKey === viewKey && cached.markup === markup) {
    if (activeTab === 'diary' && content.querySelector('.bs-bt-cognition-timeline')?.dataset.cognitionRestorePending) {
      restoreCognitionTimeline(content, ownerKey);
    }
    return;
  }
  const keepEggDrafts = cached?.viewKey === viewKey && content.querySelector('[data-egg-manage], .bs-bt-nest-manager, [data-pouch-form]');
  const drafts = keepEggDrafts ? rememberEggForms(content) : null;
  closeSymptomBubble();
  content.innerHTML = markup;
  content.querySelectorAll(eggFormSelector).forEach((node) => eggFormMarkup.set(node, node.outerHTML));
  drafts?.();
  trackContentRenderCache.set(content, { viewKey, markup });
  restoreCognitionTimeline(content, ownerKey);
  fitSkillNumerals(content);
  bindSymptomBadges(content, symptoms);
  if (activeTab === 'description' && closeupInput && ctx) {
    mountBellyView(ctx, content, {
      name,
      pregnancy: {
        closeup: closeupInput,
        displayColors: readSharedDisplay(chatState, name),
        womb: null,
        visualCue: null,
      },
    });
  }
  content.querySelectorAll('[data-mood-context-select]').forEach((node) => {
    node.addEventListener('change', () => {
      selectedMoodContextByOwner.set(ownerKey, String(node.value || ''));
      if (ctx) renderStatusPanel(ctx);
    });
  });
  content.querySelectorAll('[data-open-wardrobe-for]').forEach((node) => {
    node.addEventListener('click', () => {
      selectedWardrobeName = String(node.getAttribute('data-open-wardrobe-for') || name);
      selectedWardrobeSubpage = 'characters';
      if (ctx) renderWardrobePage(ctx);
      setView('wardrobe');
    });
  });
  content.querySelectorAll('[data-card-nav]').forEach((node) => {
    node.addEventListener('click', () => {
      const kind = String(node.getAttribute('data-card-nav') || '').trim();
      const step = Number(node.getAttribute('data-card-step') || 0);
      const count = Number(node.getAttribute('data-card-count') || 0);
      if (!kind || !step || !Number.isFinite(count) || count <= 1) return;
      const currentIndex = getTrackCardIndex(kind, count);
      setTrackCardIndex(kind, (currentIndex + step + count) % count, count);
      if (ctx) renderStatusPanel(ctx);
    });
  });
}

/** 经历与关系（1.8.3）：双身份从精方页查看直接呈现同一人的对象与关系，移除「见卵方页」占位文字 */
function renderSireExperienceRows(chatState, name, metaRow) {
  const experience = getSireExperience(chatState, name);
  const first = metaRow('初次对象', describeFirstPartner(experience.virginity, '无（童贞）'), '插入别人的初次。未记录：旧档案没有记过，不等于童贞；到变量页的调试分页修改');
  return [
    first,
    metaRow('最近对象', experience.latestSexPartner || '无'),
    metaRow('情感对象', experience.emotionalMates.join('、') || '无'),
    metaRow('婚姻对象', experience.marriageMates.join('、') || '无'),
  ].join('');
}

/** 扶她卵方页的「精方」段：精子品质、剑、胎儿守护与精力周期；不是扶她回传空字串 */
function renderFutaSireSection(chatState, name) {
  if (!name || !Object.prototype.hasOwnProperty.call(chatState?.characters || {}, name)) return '';
  const record = getSireRecord(chatState, name);
  if (!record) return '';
  const { base } = getSireTrackBase(chatState, name);
  const sword = formatSwordLabel(base || {}, record.swordOffset);
  const metaRow = (label, value, title = '') => `<div class="bs-bt-track-meta-row"${title ? ` title="${escapeHtml(title)}"` : ''}><span class="bs-bt-track-meta-label">${escapeHtml(label)}</span><span class="bs-bt-track-meta-value">${escapeHtml(String(value))}</span></div>`;
  const rows = [
    ...renderSireQualityRows(chatState, name, record, metaRow),
    ...(sword ? [metaRow('剑', sword.value, sword.title)] : []),
    metaRow('插入方初次', describeFirstPartner(record.virginity, '无（童贞）'), '她用自己的剑插入别人的初次，与被插入的「初次对象」分开'),
    ...(record.fetalGuard ? [metaRow('胎儿守护', '作弊开启')] : []),
  ].join('');
  return `<div class="bs-bt-track-section"><div class="bs-bt-track-section-title">精方（扶她）</div><div class="bs-bt-track-meta">${rows}</div></div>${renderSireCycleSections(chatState, name)}`;
}

/** 精方概览里的精子品质一行：档案值 → 当下值，滑鼠提示看分项 */
function renderSireQualityRows(chatState, name, record, metaRow) {
  const state = getSireQualityState(chatState, name);
  const tier = getSpermQualityTier(record.spermQuality);
  if (!state) return [metaRow('精子品质', tier, `档案值 ${record.spermQuality}`)];
  if (state.alwaysPeak) return [metaRow('精子品质', `${tier}（作弊锁定）`, `作弊开启：当下恒等于档案值 ${record.spermQuality}，不受繁殖季、精力周期、存量与禁欲影响；要改品质到变量页`)];
  const parts = [
    `档案 ${state.quality}`,
    `季节 ×${state.season.toFixed(2)}`,
    `精力周期 ×${state.cycle.toFixed(2)}`,
    `存量 ×${state.freshness.toFixed(2)}`,
    ...(state.abstinence < 1 ? [`禁欲 ×${state.abstinence.toFixed(2)}`] : []),
  ];
  // 显示分级文字，数字放滑鼠提示；当下与档案同级就只写一次
  const now = getSpermQualityTier(state.effective);
  const condition = describeSireCondition(state);
  const detail = describeSpermQuality(state.quality);
  return [
    metaRow('精子品质', now === tier ? tier : `${tier}，当下${now}`,
      [`当下 ${state.effective.toFixed(2)} ＝ ${parts.join(' × ')}`, detail, condition].filter(Boolean).join('；')),
  ];
}

/**
 * 精方单页的「周期」与「状态值」，与卵方的「阶段」「状态值」同一个样子：
 * 繁殖季（有乏情的物种）与精力周期各一条进度条，标题右侧标出现在是不是繁殖季；存量一条。
 */
function renderSireCycleSections(chatState, name) {
  const state = getSireQualityState(chatState, name);
  if (!state) return '';
  // 精方那侧的药效小圆饼（1.5.4）：接在「周期与存量」标题后面，样式与卵方的同一个
  const sireRecord = getSireRecord(chatState, name);
  const sirePies = sireRecord ? renderDrugPies(buildDrugPies({ base: sireRecord }, Number(chatState?.minutesPassed) || 0)) : '';
  if (state.alwaysPeak) {
    return `
    <div class="bs-bt-track-section bs-bt-track-stage-progress">
      <div class="bs-bt-track-section-title bs-bt-track-section-title--split"><span class="bs-bt-track-title-left">${renderTrackTitle('周期与存量')}${sirePies}</span><span class="bs-bt-track-title-badge">作弊·品质锁定</span></div>
      <div class="bs-bt-track-description-empty">精子品质恒等于档案值，不受繁殖季、精力周期、存量与禁欲影响。到变量页这位精方的调试分页关闭。</div>
    </div>`;
  }
  const badge = state.inSeason === null ? '全年可育' : state.inSeason ? '繁殖季' : '非繁殖季';
  const pct = (value) => `${Math.max(0, Math.min(100, value * 100)).toFixed(2)}%`;
  const gauge = (label, note, body, title = '') => `<div class="bs-bt-sire-gauge"${title ? ` title="${escapeHtml(title)}"` : ''}>
      <div class="bs-bt-sire-gauge-head"><span class="bs-bt-sire-gauge-label">${escapeHtml(label)}</span><span class="bs-bt-sire-gauge-note">${escapeHtml(note)}</span></div>
      ${body}
    </div>`;
  const gauges = [];

  // 繁殖季：整季一条时间轴，实心段是繁殖季、淡的是乏情，竖线是现在
  if (state.seasonTotal) {
    const left = Math.max(1, Math.ceil(state.seasonDaysLeft));
    gauges.push(gauge(
      state.inSeason ? '繁殖季' : '非繁殖季',
      state.inSeason ? `约 ${left} 天后结束` : `约 ${left} 天后回季`,
      `<div class="bs-bt-sire-track">
        <div class="bs-bt-sire-track-active" style="width:${pct(state.seasonActive / state.seasonTotal)};"></div>
        <div class="bs-bt-sire-marker" style="left:${pct(state.seasonDay / state.seasonTotal)};"></div>
      </div>
      <div class="bs-bt-sire-scale"><span>繁殖季 ${Math.round(state.seasonActive)} 天</span><span>乏情 ${Math.round(state.seasonTotal - state.seasonActive)} 天</span></div>`,
      `非繁殖季精力较弱，品质 ×0.6；交界前后各 1.5 天渐变${state.seasonAnchored ? '。照历法：每年从同一天进繁殖季，同族一起' : ''}`,
    ));
  } else if (state.inSeason !== null) {
    gauges.push(gauge(state.inSeason ? '繁殖季' : '非繁殖季', '随卵方周期', ''));
  }

  // 精方周期：照世界基准的幅度与峰期画出这一轮的形状（平滑波或尖峰），点是现在
  const cyclePos = state.cycleDay / state.cycleDays;
  const samples = Array.from({ length: 121 }, (_, i) => getSpermCycleFactor(i / 120, state.cycleShape));
  const low = Math.min(...samples);
  const high = Math.max(...samples);
  const toY = (factor) => (high - low < 1e-6 ? 12 : 21 - ((factor - low) / (high - low)) * 18);
  const wave = samples.map((factor, i) => `${(i / 1.2).toFixed(2)},${toY(factor).toFixed(2)}`).join(' ');
  const peakMode = state.cycleShape.peakDays > 0;
  const trend = state.cycle >= 1.3 ? '高峰' : state.cycle >= 1.03 ? '偏高' : state.cycle <= 0.97 ? '偏低' : '平稳';
  const amplitudePct = Math.round(state.cycleShape.amplitude * 100);
  const weak = state.cycleShape.amplitude < 0;
  const peakWord = weak ? '低谷' : '高峰';
  // 尖峰型（易感期这类）报倒数：还有几天进入高峰、高峰还剩几天
  const peakStart = (state.cycleDays - state.cycleShape.peakDays) / 2;
  const peakEnd = peakStart + state.cycleShape.peakDays;
  const peakNote = state.cycleDay >= peakStart && state.cycleDay < peakEnd
    ? `${peakWord}中·约 ${Math.max(1, Math.ceil(peakEnd - state.cycleDay))} 天后退`
    : `约 ${Math.max(1, Math.ceil(((peakStart - state.cycleDay) % state.cycleDays + state.cycleDays) % state.cycleDays))} 天后${peakWord}`;
  gauges.push(gauge(
    '精力周期',
    peakMode ? peakNote : amplitudePct > 0 ? `${trend}·第 ${Math.floor(state.cycleDay) + 1}／${Math.round(state.cycleDays)} 天` : state.cycleBirthdayMissing ? '恒定·设历法与年龄后生效' : '无精力周期·恒定',
    `<div class="bs-bt-sire-wave">
        <svg viewBox="0 0 100 24" preserveAspectRatio="none" aria-hidden="true"><polyline points="${wave}" /></svg>
        <div class="bs-bt-sire-wave-dot" style="left:${pct(cyclePos)};top:${(toY(state.cycle) / 24 * 100).toFixed(1)}%;"></div>
      </div>`,
    peakMode
      ? `${state.cycleBirthday ? `以这位的生日为中心，每年一轮（${Math.round(state.cycleDays)} 天）` : state.cycleAnchored ? `照历法每年一轮（${Math.round(state.cycleDays)} 天），从定好的那天起${peakWord}，同型一起` : `这位约 ${Math.round(state.cycleDays)} 天一轮（照精子品质与经期倍率）`}；平时持平，中间约 ${state.cycleShape.peakDays} 天${weak ? '变弱，最低' : '冲高，最高'}品质 ×${(1 + state.cycleShape.amplitude).toFixed(2)}（看衍生类型，百科可调）`
      : amplitudePct > 0
        ? `这位约 ${Math.round(state.cycleDays)} 天一轮（照精子品质与经期倍率），品质随之起伏约 ±${amplitudePct}%（看衍生类型，百科可调）`
        : state.cycleBirthdayMissing
          ? `这个衍生类型照个人生日变化，还缺${state.cycleBirthdayMissing === 'calendar' ? '历法' : '这位的年龄'}，目前品质恒定`
          : '这个衍生类型没有精力周期，品质恒定（百科可调）',
  ));

  // 存量：十格，射过之后精液变稀，标出品质掉了多少
  const thinning = Math.round((1 - state.freshness) * 100);
  const cells = Math.round(state.reserve * 10);
  gauges.push(gauge(
    '存量',
    thinning < 3 ? '饱满' : `${state.reserve < 0.5 ? '稀薄' : '渐稀'}·品质 −${thinning}%`,
    `<div class="bs-bt-sire-cells">${Array.from({ length: 10 }, (_, i) => `<span${i < cells ? ' class="is-on"' : ''}></span>`).join('')}</div>`,
    `每次射精扣掉一部分、按半衰期回复；存量越低精液越稀，品质最多掉一半。${state.restDays >= 1 ? `上次射精约 ${Math.floor(state.restDays)} 天前。` : ''}`,
  ));

  return `
    <div class="bs-bt-track-section bs-bt-sire-cycle">
      <div class="bs-bt-track-section-title bs-bt-track-section-title--split"><span class="bs-bt-track-title-left">${renderTrackTitle('周期与存量')}${sirePies}</span><span class="bs-bt-track-title-badge">${escapeHtml(badge)}</span></div>
      <div class="bs-bt-sire-gauges">${gauges.join('')}</div>
    </div>`;
}

// 宿主会给按钮补上 interactable、tabindex 等属性，只比对插入当下的原始表单。
const eggFormSelector = '[data-egg-quick], [data-egg-manage], .bs-bt-nest-manager, [data-pouch-form]';
const eggFormMarkup = new WeakMap();

function rememberEggForms(content) {
  const key = node => JSON.stringify([node.dataset.eggQuick, node.dataset.eggManage, node.dataset.pouchForm]);
  const forms = new Map([...content.querySelectorAll(eggFormSelector)].map(node => [key(node), node]));
  const focus = document.activeElement;
  const anchor = content.contains(focus) && focus.closest(eggFormSelector) ? focus : null;
  const top = anchor?.getBoundingClientRect().top;
  const scroll = content.scrollTop;
  return () => {
    for (const fresh of content.querySelectorAll(eggFormSelector)) {
      const old = forms.get(key(fresh));
      if (!old) continue;
      if (eggFormMarkup.get(old) === eggFormMarkup.get(fresh)) fresh.replaceWith(old);
      else if (fresh.tagName === 'DETAILS') fresh.open = old.open;
    }
    content.scrollTop = scroll;
    if (!anchor || !content.contains(anchor)) return;
    anchor.focus({ preventScroll: true });
    // 上方蛋卡换行会改变输入框的纵坐标，补偿实际滚动容器里的高度差。
    for (let box = anchor.parentElement; box; box = box.parentElement) {
      if (box.scrollHeight <= box.clientHeight || !/^(auto|scroll)$/.test(getComputedStyle(box).overflowY)) continue;
      box.scrollTop += anchor.getBoundingClientRect().top - top;
      break;
    }
  };
}

function renderTrackPersonRoleIcon(person) {
  const kind = person?.isDual ? 'dual' : (person?.isPureSire ? 'sire' : 'egg');
  if (kind === 'dual') {
    return `<span class="bs-bt-track-character-role-icon" data-role-icon="dual" title="双身份（卵方＋精方）" aria-label="双身份"><svg viewBox="0 0 28 16" aria-hidden="true"><circle cx="7" cy="8" r="5" fill="none" stroke="currentColor" stroke-width="1.5"/><circle cx="7" cy="8" r="1.9" fill="currentColor"/><ellipse cx="18.2" cy="8" rx="2.8" ry="2" fill="currentColor"/><path d="M20.9 8c1.3-1.8 2.3 1.8 3.6 0 0.6-0.7 1.1-0.6 1.5-0.1" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg></span>`;
  }
  if (kind === 'sire') {
    return `<span class="bs-bt-track-character-role-icon" data-role-icon="sire" title="精方" aria-label="精方"><svg viewBox="0 0 16 16" aria-hidden="true"><ellipse cx="5.2" cy="8" rx="3" ry="2.2" fill="currentColor"/><path d="M8.1 8c1.5-1.9 2.6 1.9 4.1 0 0.7-0.8 1.3-0.7 1.8-0.1" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg></span>`;
  }
  return `<span class="bs-bt-track-character-role-icon" data-role-icon="egg" title="卵方" aria-label="卵方"><svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="5.3" fill="none" stroke="currentColor" stroke-width="1.5"/><circle cx="8" cy="8" r="2.1" fill="currentColor"/></svg></span>`;
}

function formatSireTrackCardStatus(chatState, person, isOffscreen) {
  const name = person.name;
  const record = person.sire || getSireRecord(chatState, name);
  const state = getSireQualityState(chatState, name);
  let status = '';
  if (state?.alwaysPeak || record?.alwaysPeak) {
    status = '品质锁定';
  } else {
    const reservePct = Math.round(Math.max(0, Math.min(1, Number(state?.reserve ?? record?.reserve ?? 1))) * 100);
    const seasonText = state?.inSeason === true ? '繁殖季' : state?.inSeason === false ? '非繁殖季' : '';
    status = seasonText ? `${seasonText} · 存量 ${reservePct}%` : `存量 ${reservePct}%`;
  }
  return `${status}${isOffscreen ? ' · 离场' : ''}`;
}

function renderStatusPanel(ctx) {
  const settings = getSettings(ctx);
  const chatState = getChatState(ctx, settings);
  const characters = Object.values(chatState.characters || {});
  const list = document.getElementById('bs-bt-track-character-list');
  const latestCall = document.getElementById('bs-bt-track-last-call');
  const content = document.getElementById('bs-bt-track-content');
  rememberCognitionTimeline(content);
  const tabs = document.querySelectorAll('#bs-bt-track-tabs .bs-bt-track-tab');
  if (!list) return;
  updateBatteryIndicator(settings);
  updateSignalIndicator(settings);

  list.innerHTML = '';
  const pollWait = document.getElementById('bs-bt-track-poll-wait');
  if (pollWait) {
    // 轮询待命提示是暂态：只读模块级状态，不动最后一次真实追踪结果
    pollWait.textContent = getPollWaitStatus(ctx)?.message || '';
  }
  // 最近一次追踪失败时把「API 日志」钮标亮，提醒可以看原始回应
  document.getElementById('bs-bt-track-open-api-log')?.classList.toggle('is-alert', Boolean(chatState.lastRawResult?.error));
  if (latestCall) {
    const toolCalls = Array.isArray(chatState.lastRawResult?.tool_calls) ? chatState.lastRawResult.tool_calls : [];
    const characterChecks = Array.isArray(chatState.lastRawResult?.character_checks) ? chatState.lastRawResult.character_checks : [];
    const operationLogs = Array.isArray(chatState.lastOperationLogs) ? chatState.lastOperationLogs : [];
    if (toolCalls.length > 0 || characterChecks.length > 0 || operationLogs.length > 0) {
      const toolCallView = { tool_calls: toolCalls };
      if (characterChecks.length > 0) toolCallView.character_checks = characterChecks;
      if (chatState.lastRawResult?.character_check_coverage) toolCallView.character_check_coverage = chatState.lastRawResult.character_check_coverage;
      if (chatState.lastRawResult?.message) toolCallView.message = chatState.lastRawResult.message;
      if (chatState.lastRawResult?.error) toolCallView.error = chatState.lastRawResult.error;
      latestCall.innerHTML = [
        `<pre class="bs-bt-debug-json">${escapeHtml(JSON.stringify(toolCallView, null, 2))}</pre>`,
        operationLogs.length > 0
          ? `<details class="bs-bt-debug-details"><summary>执行结果 (${operationLogs.length})</summary><pre class="bs-bt-debug-json">${escapeHtml(JSON.stringify(operationLogs, null, 2))}</pre></details>`
          : '',
      ].join('');
    } else {
      latestCall.textContent = chatState.lastRawResult
        ? JSON.stringify(chatState.lastRawResult, null, 2)
        : '尚无数据';
    }
  }

  const people = listUniqueRegisteredPeople(chatState);
  if (people.length === 0) {
    selectWombCardsOwner('');
    selectedTrackName = '';
    if (content) { content.innerHTML = ''; trackContentRenderCache.delete(content); }
    list.innerHTML = '<div class="bs-bt-connect-status">当前聊天没有已注册角色</div>';
    return;
  }

  const personNames = people.map((item) => item?.name).filter(Boolean);
  if (!personNames.includes(selectedTrackName)) selectedTrackName = '';
  if (!TRACK_SUBPAGES.includes(selectedTrackSubpage)) selectedTrackSubpage = 'overview';

  for (const person of people) {
    const name = person.name;
    const isOffscreen = person.sharedBase?.isHere === false;
    const stageLabel = person.isPureSire
      ? formatSireTrackCardStatus(chatState, person, isOffscreen)
      : `${String(person.character?.profile?.base?.stage || '未设定')}${isOffscreen ? ' · 离场' : ''}`;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = `bs-bt-track-character-button${name === selectedTrackName ? ' is-active' : ''}${isOffscreen ? ' is-offscreen' : ''}`;
    button.dataset.trackPersonKind = person.isDual ? 'dual' : (person.isPureSire ? 'sire' : 'egg');
    button.innerHTML = `<span class="bs-bt-track-character-name">${escapeHtml(name)}</span>${renderTrackPersonRoleIcon(person)}<span class="bs-bt-track-character-stage">${escapeHtml(stageLabel)}</span>`;
    button.addEventListener('click', () => {
      const samePerson = selectedTrackName === name;
      selectedTrackName = name;
      if (!samePerson) selectedTrackSubpage = 'overview';
      if (person.isPureSire && selectedTrackSubpage === 'pregnancy') selectedTrackSubpage = 'overview';
      renderStatusPanel(ctx);
      setView('track-char');
    });
    list.appendChild(button);
  }

  if (!content) return;
  const selectedIdentity = selectedTrackName ? resolvePersonIdentity(chatState, selectedTrackName) : null;
  if (selectedIdentity?.isPureSire && selectedTrackSubpage === 'pregnancy') {
    selectedTrackSubpage = 'overview';
  }
  tabs.forEach((node) => {
    const isDisabled = Boolean(selectedIdentity?.isPureSire && node.dataset.trackTab === 'pregnancy');
    node.disabled = isDisabled;
    node.setAttribute('aria-disabled', isDisabled ? 'true' : 'false');
    node.title = isDisabled ? '纯精方无妊娠分栏' : '';
    node.classList.toggle('is-active', !isDisabled && node.dataset.trackTab === selectedTrackSubpage);
  });

  if (!selectedTrackName || !selectedIdentity || (!selectedIdentity.hasEgg && !selectedIdentity.hasSire)) {
    selectWombCardsOwner('');
    content.innerHTML = '';
    trackContentRenderCache.delete(content);
    return;
  }

  if (selectedIdentity.isPureSire) {
    selectWombCardsOwner('');
    renderPureSireTrackContent(chatState, selectedTrackName, selectedTrackSubpage, ctx, content);
    return;
  }

  const current = selectedIdentity.character;
  const viewModel = buildTrackCharacterViewModel(current, Number(chatState.minutesPassed) || 0, chatState);
  const owner = JSON.stringify([getChatKey(ctx), selectedTrackName]);
  selectWombCardsOwner(owner);
  const viewKey = JSON.stringify([owner, selectedTrackSubpage]);
  // 扶她（1.5.1）：概览接上精方那份（精子品质、剑、季节），不必再去精方页
  viewModel.futaSireHtml = selectedTrackSubpage === 'overview' ? renderFutaSireSection(chatState, selectedTrackName) : '';
  const markup = renderTrackCharacterContent(viewModel, ctx, chatState);
  const cached = trackContentRenderCache.get(content);
  // Unchanged poll/status refreshes must not replace the reader's scroll/focus DOM.
  if (selectedTrackSubpage === 'diary' && cached?.viewKey === viewKey && cached.markup === markup) {
    if (content.querySelector('.bs-bt-cognition-timeline')?.dataset.cognitionRestorePending) restoreCognitionTimeline(content, owner);
    return;
  }
  // 相同聊天、角色和分页才保留草稿。蛋的操作选项有变化时使用新表单。
  const keepEggDrafts = cached?.viewKey === viewKey && content.querySelector('[data-egg-manage], .bs-bt-nest-manager, [data-pouch-form]');
  if (keepEggDrafts && cached.markup === markup) return;
  const drafts = keepEggDrafts ? rememberEggForms(content) : null;
  closeSymptomBubble();
  content.innerHTML = markup;
  content.querySelectorAll(eggFormSelector).forEach(node => eggFormMarkup.set(node, node.outerHTML));
  drafts?.();
  trackContentRenderCache.set(content, { viewKey, markup });
  restoreCognitionTimeline(content, owner);
  fitSkillNumerals(content);
  bindSymptomBadges(content, viewModel.overview?.symptomBadges);
  mountBellyView(ctx, content, viewModel);
  mountWombView(ctx, content, viewModel);
  bindDebugPregnancyDraftControls(content, () => renderStatusPanel(ctx));
  content.querySelectorAll('[data-card-nav]').forEach((node) =>
    node.addEventListener('click', () => {
      const kind = String(node.getAttribute('data-card-nav') || '').trim();
      const step = Number(node.getAttribute('data-card-step') || 0);
      // 直接用按钮上的 data-card-count，不再按 kind 逐一映射回 viewModel：
      // 旧写法漏掉一种 kind，那一组的左右切换就会静默失效。
      const count = Number(node.getAttribute('data-card-count') || 0);
      if (!kind || !step || !Number.isFinite(count) || count <= 1) return;
      const currentIndex = getTrackCardIndex(kind, count);
      const nextIndex = (currentIndex + step + count) % count;
      setTrackCardIndex(kind, nextIndex, count);
      renderStatusPanel(ctx);
    }),
  );
  content.querySelectorAll('[data-debug-immune]').forEach((node) =>
    node.addEventListener('click', () => {
      toggleSelectedTrackImmune(ctx, String(node.dataset.debugImmune || ''));
    }),
  );
  bindBodyDebugControls(ctx, content);
  content.querySelectorAll('[data-debug-action="inject-pregnancy"]').forEach((node) =>
    node.addEventListener('click', () => {
      injectSelectedTrackPregnancy(ctx);
    }),
  );
  content.querySelectorAll('[data-debug-action="set-gestation-modifier"]').forEach((node) =>
    node.addEventListener('click', () => {
      applySelectedTrackGestationModifier(ctx, false);
    }),
  );
  content.querySelectorAll('[data-debug-action="clear-gestation-modifier"]').forEach((node) =>
    node.addEventListener('click', () => {
      applySelectedTrackGestationModifier(ctx, true);
    }),
  );
  content.querySelectorAll('[data-debug-action="set-blockage"]').forEach((node) =>
    node.addEventListener('click', () => {
      const key = content.querySelector('#bs-bt-debug-blockage-select')?.value || '';
      setSelectedTrackBlockage(ctx, key);
    }),
  );
  content.querySelectorAll('[data-debug-action="set-acceleration"]').forEach((node) =>
    node.addEventListener('click', () => {
      const key = content.querySelector('#bs-bt-debug-acceleration-select')?.value || '';
      setSelectedTrackAcceleration(ctx, key);
    }),
  );
  for (const slot of ['need', 'halo']) {
    content.querySelectorAll(`[data-debug-action="set-${slot}-boon"]`).forEach((node) =>
      node.addEventListener('click', () => {
        setSelectedTrackBoon(ctx, slot, content.querySelector(`#bs-bt-debug-${slot}-boon-select`)?.value || '');
      }),
    );
  }
  content.querySelectorAll('[data-debug-action="set-prodromal"]').forEach((node) =>
    node.addEventListener('click', () => {
      const progressPercent = content.querySelector('#bs-bt-debug-prodromal-progress')?.value || '0';
      setSelectedTrackProdromal(ctx, progressPercent);
    }),
  );
  content.querySelectorAll('[data-debug-action="set-fetal-position"]').forEach((node) =>
    node.addEventListener('click', () => setSelectedTrackFetalPosition(ctx, content)),
  );
  content.querySelectorAll('[data-mood-context-select]').forEach((node) => {
    node.addEventListener('change', () => {
      const owner = String(node.getAttribute('data-mood-context-owner') || selectedTrackName || '');
      selectedMoodContextByOwner.set(`${getChatKey(ctx)}::${owner}`, String(node.value || ''));
      renderStatusPanel(ctx);
    });
  });
  content.querySelectorAll('[data-debug-action="set-phase"]').forEach((node) =>
    node.addEventListener('click', () => {
      const stage = content.querySelector('#bs-bt-debug-phase-select')?.value;
      if (!stage || !selectedTrackName) return;
      const settings = getSettings(ctx);
      const chatState = getChatState(ctx, settings);
      const result = applyToolCall(chatState, {
        name: 'bsSetMenstrualPhases',
        arguments: { female: selectedTrackName, stage },
      });
      if (!result?.applied) {
        globalThis.toastr?.warning?.(result?.message || '[BS BioTracker] 切换失败');
        return;
      }
      recordChatStateSnapshot(ctx, chatState, { reason: 'debug_set_phase' });
      saveSettings(ctx);
      renderStatusPanel(ctx);
      globalThis.toastr?.success?.(`[BS BioTracker] 已强制将 ${selectedTrackName} 切換至 ${stage}`);
    }),
  );
  content.querySelectorAll('[data-debug-clear]').forEach((node) =>
    node.addEventListener('click', () => {
      clearSelectedTrackContainer(ctx, String(node.getAttribute('data-debug-clear') || ''));
    }),
  );
  content.querySelector('#bs-bt-debug-prodromal-progress')?.addEventListener('input', (event) => {
    const output = content.querySelector('#bs-bt-debug-prodromal-output');
    if (output) output.textContent = `${String(event.target?.value || '0')}%`;
  });
  bindGestationSpeedSlider(content);
  content.querySelector('#bs-bt-debug-gestation-name')?.addEventListener('input', (event) => {
    debugGestationModifierDraft.owner = selectedTrackName;
    debugGestationModifierDraft.name = String(event.target?.value || '');
  });
  content.querySelector('#bs-bt-debug-gestation-multiplier')?.addEventListener('input', (event) => {
    debugGestationModifierDraft.owner = selectedTrackName;
    debugGestationModifierDraft.multiplier = String(event.target?.value || '');
  });
  content.querySelector('#bs-bt-debug-gestation-description')?.addEventListener('input', (event) => {
    debugGestationModifierDraft.owner = selectedTrackName;
    debugGestationModifierDraft.description = String(event.target?.value || '');
  });
  content.querySelectorAll('[data-race-picker-target]').forEach((node) =>
    node.addEventListener('click', () => {
      const target = String(node.dataset.racePickerTarget || '');
      if (racePaletteState.isOpen && racePaletteState.targetInputId === target) closeRacePalettePopover();
      else openRacePalettePopover(target);
      renderStatusPanel(ctx);
    }),
  );
  content.querySelector('#bs-bt-race-derived')?.addEventListener('change', (event) => {
    racePaletteState.selectedDerivedType = String(event.target?.value || '');
    renderStatusPanel(ctx);
  });
  content.querySelector('#bs-bt-race-derived-subtype')?.addEventListener('input', (event) => {
    racePaletteState.derivedSubtype = String(event.target?.value || '');
  });
  content.querySelector('#bs-bt-race-primary')?.addEventListener('change', (event) => {
    racePaletteState.selectedRace = String(event.target?.value || '人类');
    renderStatusPanel(ctx);
  });
  content.querySelector('#bs-bt-race-subtype')?.addEventListener('input', (event) => {
    racePaletteState.subtype = String(event.target?.value || '');
  });
  content.querySelectorAll('[data-race-remove-index]').forEach((node) =>
    node.addEventListener('click', () => {
      const index = Number(node.getAttribute('data-race-remove-index'));
      if (!Number.isInteger(index) || index < 0) return;
      removeRacePaletteTag(racePaletteState, index);
      renderStatusPanel(ctx);
    }),
  );
  content.querySelector('[data-race-action="append"]')?.addEventListener('click', () => {
    const raceName = String(racePaletteState.selectedRace || '').trim();
    const subtype = String(racePaletteState.subtype || '').trim();
    const raceTag = raceName ? `${raceName}${subtype ? `-${subtype}` : ''}` : '';
    if (!raceTag) {
      globalThis.toastr?.warning?.('[BS BioTracker] 请先选择种族');
      return;
    }
    appendRacePaletteTag(racePaletteState, raceTag);
    racePaletteState.selectedRace = '人类';
    racePaletteState.subtype = '';
    renderStatusPanel(ctx);
  });
  content.querySelector('[data-race-action="cancel"]')?.addEventListener('click', () => {
    closeRacePalettePopover();
    renderStatusPanel(ctx);
    refreshRegisterRacePalette();
  });
  content.querySelector('[data-race-action="confirm"]')?.addEventListener('click', () => {
    const descriptor = buildRacePaletteDescriptor(racePaletteState);
    if (!descriptor) {
      globalThis.toastr?.warning?.('[BS BioTracker] 请先加入至少一个种族 tag');
      return;
    }
    const target = document.getElementById(racePaletteState.targetInputId);
    if (!target) return;
    const current = String(target.value || '').trim();
    target.value = isRegisterRaceTarget(racePaletteState.targetInputId) ? descriptor : (current ? `${current},${descriptor}` : descriptor);
    // 注册页的外口、育儿袋与剑外形选单照种族重列
    if (isRegisterRaceTarget(racePaletteState.targetInputId)) target.dispatchEvent(new Event('change', { bubbles: true }));
    const draftRaceKey = {
      'bs-bt-debug-race': 'race',
      'bs-bt-debug-provider-race': 'providerRace',
      'bs-bt-debug-secondary-provider-race': 'secondaryProviderRace',
      'bs-bt-debug-returner-race': 'returnerRace',
    }[racePaletteState.targetInputId];
    if (draftRaceKey) debugInjectDraft[draftRaceKey] = target.value;
    closeRacePalettePopover();
    renderStatusPanel(ctx);
    refreshRegisterRacePalette();
  });
}

function closeFullStateConfirm() {
  const box = document.getElementById('bs-bt-full-state-confirm');
  const textEl = document.getElementById('bs-bt-full-state-confirm-text');
  if (box) box.style.display = 'none';
  if (textEl) textEl.textContent = '请选择角色。';
}

function setFullStateEditStatus(message, kind = 'info') {
  const status = document.getElementById('bs-bt-full-state-edit-status');
  if (!status) return;
  status.textContent = message;
  status.dataset.kind = kind;
}

function updateFullStateControls(ctx) {
  const button = document.getElementById('bs-bt-full-state-unregister');
  const applyButton = document.getElementById('bs-bt-full-state-apply');
  const resetButton = document.getElementById('bs-bt-full-state-reset');
  if (!selectedFullStateName) {
    if (button) {
      button.disabled = true;
      button.textContent = '注销当前角色';
    }
    if (applyButton) applyButton.disabled = true;
    if (resetButton) resetButton.disabled = true;
    return;
  }
  if (button) {
    button.disabled = false;
    button.textContent = selectedFullStateKind === 'sire' ? `删除精方：${selectedFullStateName}` : `注销当前角色：${selectedFullStateName}`;
  }
  if (applyButton) applyButton.disabled = false;
  if (resetButton) resetButton.disabled = false;
}

/**
 * 完整变量页「外观」子页（v1.8.3 §6.9）：卵方、纯精方、双身份统一共用。
 * 含体格底模、连续骨架、体重、肌肉、胸臀基准编辑 + 肤色/乳头色 + 实时像素预览（复用 buildBellyCloseupState + createBellyAnimator）。
 * 换人/换聊天隔离草稿；预览叠加当下孕期/产后增量，套用绝不将增量写回基准，也不消耗季度成长次数。
 */
function renderFullStateAppearance(ctx, name) {
  const host = document.getElementById('bs-bt-full-state-appearance');
  if (!host || !name) return;
  const settings = getSettings(ctx);
  const chatState = getChatState(ctx, settings);
  const chatKey = getChatKey(ctx);
  const identity = resolvePersonIdentity(chatState, name);
  if (!identity.canonicalKind) {
    host.innerHTML = '<div class="bs-bt-connect-status">请选择角色后查看外观。</div>';
    return;
  }
  const draft = appearanceDraftManager.ensure(chatKey, name, chatState);
  const colors = normalizeDisplay(draft.display);
  const keepOriginalColors = settings.keepOriginalColors === true;
  const themeColors = readWombThemeColors(settings.theme, keepOriginalColors);
  const wombPalette = getUterusPalette(themeColors);
  const base = identity.sharedBase || {};
  const surfacePreview = buildBellySurfaceConfig({
    race: base.race || '人类',
    bloodline: base.bloodline || null,
    tie: base,
    derivedType: base.derivedType || null,
    flux: Number(identity.sharedProfile?.metabolism?.flux) || 0,
    customSkin: colors.skinColor || null,
    theme: themeColors.name,
    wombWall: wombPalette.wall,
    realistic: keepOriginalColors,
  });
  const palette = createBellyThemePalette(wombPalette, {
    theme: themeColors.name,
    realistic: keepOriginalColors,
    skin: surfacePreview.skin || colors.skinColor,
    nipple: colors.nippleColor,
  });
  const mono = !keepOriginalColors && BELLY_THEME_MODES[themeColors.name] === 'mono';
  const lockedRowsHtml = identity.hasEgg ? renderLockedBodyRows(ctx, name, identity.character) : '';

  host.innerHTML = renderSharedAppearanceEditorHtml({
    chatState,
    name,
    draft,
    palette,
    keepOriginalColors,
    mono,
    lockedRowsHtml,
  });

  const refreshPreview = () => {
    const latestDraft = appearanceDraftManager.ensure(chatKey, name, chatState);
    const previewHost = host.querySelector('[data-appearance-belly-host]');
    const badge = host.querySelector('[data-appearance-dirty-badge]');
    if (badge) badge.textContent = latestDraft.dirty ? '有未套用草稿' : '与当前档案一致';
    const outfitView = buildOutfitView(identity.sharedProfile || {}, chatState, name);
    const closeupInput = buildSharedBellyCloseupInput(chatState, name, {
      draftBody: latestDraft.body,
      draftDisplay: latestDraft.display,
      outfitView,
      minutesPassed: Number(chatState.minutesPassed) || 0,
    });
    mountAppearanceBellyPreview(ctx, previewHost, name, closeupInput, latestDraft.display);
  };

  refreshPreview();

  host.querySelectorAll('[data-appearance-physique]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const nextPhysique = String(btn.getAttribute('data-appearance-physique') || '');
      appearanceDraftManager.updateBody(chatKey, name, chatState, { physique: nextPhysique });
      host.querySelectorAll('[data-appearance-physique]').forEach((el) => {
        const active = el.getAttribute('data-appearance-physique') === nextPhysique;
        el.classList.toggle('is-active', active);
        el.setAttribute('aria-pressed', active ? 'true' : 'false');
      });
      refreshPreview();
    });
  });

  host.querySelectorAll('[data-appearance-frame-preset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const val = Number(btn.getAttribute('data-appearance-frame-preset'));
      if (!Number.isFinite(val)) return;
      const latest = appearanceDraftManager.updateBody(chatKey, name, chatState, { frame: val });
      const range = host.querySelector('[data-appearance-body="frame"]');
      if (range instanceof HTMLInputElement) {
        range.value = String(val);
        syncRangeFill(range);
      }
      const word = host.querySelector('[data-appearance-body-word="frame"]');
      if (word) word.textContent = formatAppearanceBodyReadout('frame', latest.body);
      host.querySelectorAll('[data-appearance-frame-preset]').forEach((chip) => {
        chip.classList.toggle('is-active', Number(chip.getAttribute('data-appearance-frame-preset')) === val);
      });
      refreshPreview();
    });
  });

  host.querySelectorAll('[data-appearance-body]').forEach((range) => {
    range.addEventListener('input', () => {
      const key = String(range.getAttribute('data-appearance-body') || '');
      const val = Number(range.value);
      if (!key || !Number.isFinite(val)) return;
      const latest = appearanceDraftManager.updateBody(chatKey, name, chatState, { [key]: val });
      const word = host.querySelector(`[data-appearance-body-word="${key}"]`);
      if (word) word.textContent = formatAppearanceBodyReadout(key, latest.body);
      if (key === 'muscle') {
        const buildWord = host.querySelector('[data-appearance-body-word="build"]');
        if (buildWord) buildWord.textContent = formatAppearanceBodyReadout('build', latest.body);
      }
      if (key === 'frame') {
        host.querySelectorAll('[data-appearance-frame-preset]').forEach((chip) => {
          chip.classList.toggle('is-active', Number(chip.getAttribute('data-appearance-frame-preset')) === Math.round(val));
        });
      }
      refreshPreview();
    });
  });

  host.querySelector('[data-appearance-apply]')?.addEventListener('click', () => {
    const latestDraft = appearanceDraftManager.ensure(chatKey, name, chatState);
    const result = applyAppearanceDraftToState(chatState, name, latestDraft);
    if (!result?.applied) {
      globalThis.toastr?.warning?.(`[BS BioTracker] ${result?.message || '外观没有变动。'}`);
      return;
    }
    latestDraft.dirty = false;
    recordChatStateSnapshot(ctx, chatState, { reason: 'appearance' });
    saveSettings(ctx);
    renderStatusPanel(ctx);
    renderFullStatePage(ctx);
    updateMainFlowPrompt(ctx);
    globalThis.toastr?.success?.(`[BS BioTracker] ${result.message || `已套用 ${name} 的外观与体态基准`}`);
  });

  host.querySelector('[data-appearance-reset]')?.addEventListener('click', () => {
    appearanceDraftManager.reset(chatKey, name, chatState);
    renderFullStateAppearance(ctx, name);
  });

  host.querySelectorAll('button[data-display-key]').forEach((node) => node.addEventListener('click', () => {
    appearanceDraftManager.updateDisplay(chatKey, name, chatState, node.dataset.displayKey, node.dataset.displayColor || null);
    renderFullStateAppearance(ctx, name);
  }));
  host.querySelectorAll('input[type="color"][data-display-key]').forEach((node) => node.addEventListener('change', () => {
    appearanceDraftManager.updateDisplay(chatKey, name, chatState, node.dataset.displayKey, node.value);
    renderFullStateAppearance(ctx, name);
  }));
  host.querySelectorAll('input[data-display-scale]').forEach((node) => node.addEventListener('change', () => {
    appearanceDraftManager.updateDisplay(chatKey, name, chatState, node.dataset.displayScale, Number(node.value));
    refreshPreview();
  }));
  host.querySelectorAll('button[data-display-option]').forEach((node) => node.addEventListener('click', () => {
    const key = node.dataset.displayOption;
    const raw = node.dataset.displayValue || null;
    appearanceDraftManager.updateDisplay(chatKey, name, chatState, key, raw === null ? null : key === 'nippleSize' ? Number(raw) : raw);
    renderFullStateAppearance(ctx, name);
  }));
}

/** 外观子页底下：注册后锁住的身体构造，只显示不给改（会影响正文描写） */
function renderLockedBodyRows(ctx, name, character) {
  const base = character?.profile?.base || {};
  const chatState = getChatState(ctx, getSettings(ctx));
  const sire = getSireRecord(chatState, name);
  const rows = [
    ['外口布局', OUTLET_LAYOUT_LABELS[getCharacterOutletLayout(base)] || ''],
    ['育儿袋', hasPouch(base) ? '有' : '没有'],
    ...(sire ? [['剑', describeSireSword(sire, Number(chatState.minutesPassed) || 0, base.race || '人类') || '与体型相称、圆钝、平滑']] : []),
  ];
  return `<div class="bs-bt-color-group">
    <div class="bs-bt-color-title">身体构造<span class="bs-bt-inline-status">注册时决定，会影响正文描写所以锁住；重新注册或剧情里的身体转化才会改</span></div>
    ${rows.map(([label, value]) => `<div class="bs-bt-inline-status">${escapeHtml(label)}：${escapeHtml(value)}</div>`).join('')}
  </div>`;
}

function setDisplayColor(ctx, name, key, value) {
  if (!['skinColor', 'nippleColor', 'nippleSize', 'navel', 'navelSize', 'stretchMarks', 'anusShape', 'vulvaMaturity', 'vulvaTraces'].includes(key)) return;
  const settings = getSettings(ctx);
  const chatState = getChatState(ctx, settings);
  const character = chatState.characters?.[name];
  if (!character?.profile) return;
  const isColor = ['skinColor', 'nippleColor'].includes(key);
  const next = normalizeDisplay({ ...normalizeDisplay(character.profile.display), [key]: isColor ? normalizeDisplayColor(value) : value });
  character.profile.display = next;
  recordChatStateSnapshot(ctx, chatState, { reason: 'display_color' });
  saveSettings(ctx);
  renderStatusPanel(ctx);
  renderFullStatePage(ctx);
}

function updateFullStateSubpage() {
  if (!FULL_STATE_SUBPAGES.includes(selectedFullStateSubpage)) selectedFullStateSubpage = 'variables';
  // v1.8.3 §6.9：精卵方统一提供「变量、调试、快照、外观」四页
  const debugTab = document.querySelector('#bs-bt-full-state-tabs [data-full-state-tab="debug"]');
  if (debugTab) debugTab.hidden = false;
  const appearanceTab = document.querySelector('#bs-bt-full-state-tabs [data-full-state-tab="appearance"]');
  if (appearanceTab) appearanceTab.hidden = false;
  const tabRow = document.getElementById('bs-bt-full-state-tabs');
  if (tabRow) tabRow.style.gridTemplateColumns = 'repeat(4, minmax(0, 1fr))';
  const hasSelectedCharacter = Boolean(selectedFullStateName);
  const tabs = document.getElementById('bs-bt-full-state-tabs');
  const varsPanel = document.getElementById('bs-bt-full-state-vars-panel');
  const debugSection = document.getElementById('bs-bt-full-state-debug-section');
  const historyPanel = document.getElementById('bs-bt-full-state-history-panel');
  if (tabs?.parentElement) tabs.parentElement.hidden = !hasSelectedCharacter;
  if (varsPanel) varsPanel.hidden = !hasSelectedCharacter || selectedFullStateSubpage !== 'variables';
  if (debugSection) debugSection.hidden = !hasSelectedCharacter || selectedFullStateSubpage !== 'debug';
  if (historyPanel) historyPanel.hidden = !hasSelectedCharacter || selectedFullStateSubpage !== 'history';
  const appearancePanel = document.getElementById('bs-bt-full-state-appearance-panel');
  if (appearancePanel) appearancePanel.hidden = !hasSelectedCharacter || selectedFullStateSubpage !== 'appearance';
  document.querySelectorAll('#bs-bt-full-state-tabs [data-full-state-tab]').forEach((node) => {
    node.classList.toggle('is-active', String(node.getAttribute('data-full-state-tab') || '') === selectedFullStateSubpage);
  });
}

const FULL_STATE_SUBPAGES = Object.freeze(['variables', 'debug', 'history', 'appearance']);
// 回溯页目前选的快照；换角色或快照清单变动时回到最新一份
let selectedHistorySnapshotIndex = null;

function formatHistorySnapshotLabel(entry) {
  const time = entry.createdAt ? new Date(entry.createdAt).toLocaleString() : '时间不明';
  return `第 ${entry.messageCount} 楼｜${time}｜${entry.reason}`;
}

function formatHistoryValue(value) {
  if (value === undefined) return '（无）';
  const text = JSON.stringify(value);
  return text.length > 120 ? `${text.slice(0, 117)}…` : text;
}

/** 回溯页：唯读显示某份快照当时这个角色的状态，或与目前状态的差异 */
function renderFullStateHistory(ctx) {
  const select = document.getElementById('bs-bt-history-snapshot');
  const output = document.getElementById('bs-bt-history-output');
  const diffOnly = Boolean(document.getElementById('bs-bt-history-diff-only')?.checked);
  if (!select || !output) return;
  if (!selectedFullStateName) {
    select.innerHTML = '';
    output.textContent = '请选择角色。';
    return;
  }
  const settings = getSettings(ctx);
  const chatState = getChatState(ctx, settings);
  const entries = listChatStateSnapshots(chatState);
  if (entries.length === 0) {
    select.innerHTML = '';
    output.textContent = '这个聊天还没有楼层快照。追踪处理过楼层后才会开始保存。';
    return;
  }
  if (!entries.some((entry) => entry.index === selectedHistorySnapshotIndex)) selectedHistorySnapshotIndex = entries[0].index;
  select.innerHTML = entries.map((entry) => (
    `<option value="${entry.index}"${entry.index === selectedHistorySnapshotIndex ? ' selected' : ''}>${escapeHtml(formatHistorySnapshotLabel(entry))}</option>`
  )).join('');
  const isSire = selectedFullStateKind === 'sire';
  const past = isSire
    ? getSnapshotSire(chatState, selectedHistorySnapshotIndex, selectedFullStateName)
    : getSnapshotCharacter(chatState, selectedHistorySnapshotIndex, selectedFullStateName);
  if (!past) {
    output.textContent = `这份快照当时还没有 ${selectedFullStateName} 的${isSire ? '精方档案' : '资料'}。`;
    return;
  }
  if (!diffOnly) {
    output.textContent = JSON.stringify(cloneJsonValue(past), null, 2);
    return;
  }
  const current = (isSire ? getSireRecord(chatState, selectedFullStateName) : chatState.characters?.[selectedFullStateName]) || null;
  // updatedAt、runtime 只是内部记帐（快照也不保存），列出来只会是杂讯
  const changes = diffStateValues(cloneJsonValue(past), cloneJsonValue(current))
    .filter((change) => change.path !== 'updatedAt' && !/^runtime(\.|\[|$)/.test(change.path));
  const LIMIT = 200;
  output.textContent = changes.length === 0
    ? '与目前状态完全相同。'
    : [
      `共 ${changes.length} 处不同（快照 → 目前）：`,
      ...changes.slice(0, LIMIT).map((change) => `${change.path}：${formatHistoryValue(change.before)} → ${formatHistoryValue(change.after)}`),
      ...(changes.length > LIMIT ? [`……另有 ${changes.length - LIMIT} 处未列出`] : []),
    ].join('\n');
}

function getSelectedFullStateRecord(chatState) {
  if (!selectedFullStateName) return null;
  return selectedFullStateKind === 'sire'
    ? getSireRecord(chatState, selectedFullStateName)
    : (chatState.characters?.[selectedFullStateName] || null);
}

function getFullStateEditorText(character) {
  return JSON.stringify(cloneJsonValue(character), null, 2);
}

function renderSelectedFullStateEditor(ctx) {
  const settings = getSettings(ctx);
  const chatState = getChatState(ctx, settings);
  const output = document.getElementById('bs-bt-full-state-output');
  if (!output) return;
  const selected = getSelectedFullStateRecord(chatState);
  if (selected) {
    output.value = getFullStateEditorText(selected);
    setFullStateEditStatus('可直接编辑 JSON，应用前会检查格式与基础结构。外口布局与育儿袋注册后锁住，改了不算数。');
  } else {
    output.value = '请选择角色查看完整变量。';
    setFullStateEditStatus('请选择角色后再编辑。');
  }
  renderChildMoveControls(ctx);
  updateFullStateControls(ctx);
  renderFullStateHistory(ctx);
}

function setChildMoveStatus(message, isError = false) {
  const node = document.getElementById('bs-bt-child-move-status');
  if (!node) return;
  node.textContent = String(message || '');
  node.dataset.state = isError ? 'error' : 'normal';
}

function formatChildMoveLabel(child, index) {
  const name = String(child?.name || '').trim() || `孩子 ${index + 1}`;
  const provider = String(child?.provider || '').trim();
  const registered = String(child?.registeredAs || '').trim();
  const marks = [`来源 ${provider}`];
  if (registered) marks.push(`已注册为 ${registered}`);
  return `${name}（${marks.join('，')}）`;
}

/** 只有代孕／寄生（带 provider）的孩子需要搬移；自然生育的归属本来就没有疑义 */
function getMovableChildEntries(character) {
  const children = Array.isArray(character?.profile?.children) ? character.profile.children : [];
  return children
    .map((child, index) => ({ child, index }))
    .filter((entry) => String(entry.child?.provider || '').trim().length > 0);
}

function getChildMoveTargets(child) {
  const sources = Array.isArray(child?.providerSources)
    ? child.providerSources.map((value) => String(value || '').trim()).filter(Boolean)
    : [];
  const provider = String(child?.provider || '').trim();
  return [...new Set(sources.length > 0 ? sources : [provider].filter(Boolean))];
}

function syncChildMoveTarget(sourceSelect, targetSelect, movable) {
  const selectedIndex = Number(sourceSelect?.value);
  const entry = movable.find((candidate) => candidate.index === selectedIndex) || movable[0];
  const targets = Array.isArray(entry?.targets) ? entry.targets : [];
  targetSelect.innerHTML = targets
    .map((target) => `<option value="${escapeHtml(target)}">${escapeHtml(target)}</option>`)
    .join('');
  targetSelect.disabled = targets.length <= 1;
}

function renderChildMoveControls(ctx) {
  const section = document.getElementById('bs-bt-child-move-section');
  const sourceSelect = document.getElementById('bs-bt-child-move-source');
  const targetSelect = document.getElementById('bs-bt-child-move-target');
  if (!section || !sourceSelect || !targetSelect) return;
  const settings = getSettings(ctx);
  const chatState = getChatState(ctx, settings);
  const current = selectedFullStateName && selectedFullStateKind !== 'sire' ? chatState.characters?.[selectedFullStateName] : null;
  // 只能转交给 provider／providerSources 指定且已经注册的归属方。
  const movable = getMovableChildEntries(current)
    .map((entry) => ({
      ...entry,
      targets: getChildMoveTargets(entry.child)
        .filter((target) => target !== selectedFullStateName && Boolean(chatState.characters?.[target]?.profile)),
    }))
    .filter((entry) => entry.targets.length > 0);
  section.hidden = movable.length === 0;
  if (section.hidden) return;
  sourceSelect.innerHTML = movable
    .map(({ child, index }) => `<option value="${index}">${escapeHtml(formatChildMoveLabel(child, index))}</option>`)
    .join('');
  syncChildMoveTarget(sourceSelect, targetSelect, movable);
  sourceSelect.onchange = () => syncChildMoveTarget(sourceSelect, targetSelect, movable);
  setChildMoveStatus('只能转交给 provider 指定且已注册的归属方；双母嵌合体可选择其中一位。');
}

/**
 * 把一笔孩子记录搬到另一个角色名下。
 *
 * childSource 是用 { motherName, childIndex } 定位的，所以搬移必须同步修正
 * 所有指向该母亲的引用：被搬走那笔改指新家长，排在它后面的索引各减一，
 * 否则已注册孩子的「注册来源」会指到别人身上。
 */
function moveChildRecord(ctx, fromName, childIndex, toName) {
  const settings = getSettings(ctx);
  const chatState = getChatState(ctx, settings);
  const from = chatState.characters?.[fromName];
  if (!from?.profile) throw new Error('找不到来源角色。');
  const children = Array.isArray(from.profile.children) ? from.profile.children : [];
  if (!Number.isInteger(childIndex) || childIndex < 0 || childIndex >= children.length) {
    throw new Error('找不到要搬移的孩子记录。');
  }
  // 只开放代孕／寄生的孩子：自然生育的归属是既成事实，不该被搬走
  const providers = getChildMoveTargets(children[childIndex]);
  if (providers.length === 0) {
    throw new Error('只有代孕、寄生或多母源嵌合所生的孩子可以搬移。');
  }
  if (!providers.includes(toName)) {
    throw new Error('孩子只能搬给 provider 指定的归属方。');
  }
  const to = chatState.characters?.[toName];
  if (!to?.profile) throw new Error('provider 指定的归属方尚未注册。');

  const nextFromChildren = children.slice();
  const [child] = nextFromChildren.splice(childIndex, 1);
  // 已经搬到指定家长名下，代孕来源标记就完成任务了
  const { provider: _provider, providerSources: _providerSources, ...moved } = child;
  const nextToChildren = [...(Array.isArray(to.profile.children) ? to.profile.children : []), moved];
  from.profile.children = nextFromChildren;
  to.profile.children = nextToChildren;
  const movedIndex = nextToChildren.length - 1;

  for (const character of Object.values(chatState.characters || {})) {
    const source = character?.profile?.childSource;
    if (!source || String(source.motherName || '') !== fromName) continue;
    const index = Number(source.childIndex);
    if (!Number.isInteger(index)) continue;
    if (index === childIndex) {
      source.motherName = toName;
      source.childIndex = movedIndex;
    } else if (index > childIndex) {
      source.childIndex = index - 1;
    }
  }

  recordChatStateSnapshot(ctx, chatState, { reason: 'manual_child_move' });
  saveSettings(ctx);
  return { child: moved, to: toName };
}

function isPlainObject(value) {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function validateManualCharacterState(next, currentName) {
  const errors = [];
  if (!isPlainObject(next)) errors.push('顶层必须是 JSON 对象。');
  if (!errors.length && String(next.name || '').trim() !== currentName) errors.push('不能在这里修改角色 name；请保持与当前选中角色一致。');
  if (!isPlainObject(next.profile)) errors.push('profile 必须是对象。');

  const profile = isPlainObject(next.profile) ? next.profile : {};
  for (const path of ['base', 'pregnant', 'experience', 'bio', 'metabolism', 'notify', 'immune', 'psychology', 'wardrobe', 'outfit', 'descriptions', 'cooldown']) {
    if (profile[path] !== undefined && !isPlainObject(profile[path])) errors.push(`profile.${path} 必须是对象。`);
  }
  if (profile.cognitionRecords !== undefined && !Array.isArray(profile.cognitionRecords)) errors.push('profile.cognitionRecords 必须是数组。');
  if (profile.belief !== undefined && profile.belief !== null && !isPlainObject(profile.belief)) errors.push('profile.belief 必须是对象或 null。');
  if (profile.lastExam !== undefined && profile.lastExam !== null && !isPlainObject(profile.lastExam)) errors.push('profile.lastExam 必须是对象或 null。');
  if (profile.children !== undefined && !Array.isArray(profile.children)) errors.push('profile.children 必须是数组。');
  if (profile.skills !== undefined && !Array.isArray(profile.skills)) errors.push('profile.skills 必须是数组。');
  if (profile.talents !== undefined && !Array.isArray(profile.talents)) errors.push('profile.talents 必须是数组。');
  if (profile.skillHistory !== undefined && !Array.isArray(profile.skillHistory)) errors.push('profile.skillHistory 必须是数组。');
  if (profile.base?.sperms !== undefined && !Array.isArray(profile.base.sperms)) errors.push('profile.base.sperms 必须是数组。');
  if (profile.pregnant?.fetuses !== undefined && !Array.isArray(profile.pregnant.fetuses)) errors.push('profile.pregnant.fetuses 必须是数组。');
  if (profile.base?.stage !== undefined && typeof profile.base.stage !== 'string') errors.push('profile.base.stage 必须是文字。');
  if (profile.base?.selfCareLevel !== undefined && !['diligent', 'normal', 'lax', 'enduring'].includes(profile.base.selfCareLevel)) {
    errors.push('profile.base.selfCareLevel 只能是 diligent（勤快）、normal（一般）、lax（拖延）、enduring（忍耐）。');
  }

  const numericPaths = [
    ['profile', 'base', 'days'],
    ['profile', 'base', 'age'],
    ['profile', 'base', 'vitality'],
    ['profile', 'base', 'vitalityLevel'],
    ['profile', 'base', 'psyStress'],
    ['profile', 'base', 'psyStressLevel'],
    ['profile', 'base', 'libido'],
    ['profile', 'base', 'fertilizationDays'],
    ['profile', 'base', 'uterinePressure'],
    ['profile', 'pregnant', 'pregnantDays'],
    ['profile', 'pregnant', 'effectivePregnantDays'],
    ['profile', 'pregnant', 'laborHours'],
    ['profile', 'pregnant', 'effectiveLaborHours'],
    ['profile', 'pregnant', 'laborBirthNumber'],
    ['profile', 'pregnant', 'laborPain'],
    ['profile', 'pregnant', 'prodromalRemainingHours'],
    ['profile', 'pregnant', 'prodromalDelayProgressHours'],
    ['profile', 'pregnant', 'fetusesCount'],
    ['profile', 'pregnant', 'fetalEnergyDrain'],
  ];
  for (const path of numericPaths) {
    let current = next;
    for (const key of path) current = current?.[key];
    if (current === null && path[1] === 'base' && path[2] === 'age') continue;
    if (current !== undefined && (typeof current !== 'number' || !Number.isFinite(current))) errors.push(`${path.join('.')} 必须是有限数字。`);
  }

  // base.days 是阶段内的 0 基天数：注册与每次阶段切换都会重置成 0，界面再按「第 N+1 天」显示。
  // 旧规则要求 >= 1，导致刚切换排卵周期（days=0）的角色一改变量就被判为非法。
  if (typeof profile.base?.days === 'number' && profile.base.days < 0) errors.push('profile.base.days 不能是负数。');
  if (typeof profile.base?.vitalityLevel === 'number' && (profile.base.vitalityLevel < 1 || profile.base.vitalityLevel > 7)) errors.push('profile.base.vitalityLevel 必须在 1 到 7 之间。');
  if (typeof profile.base?.psyStressLevel === 'number' && (profile.base.psyStressLevel < 1 || profile.base.psyStressLevel > 7)) errors.push('profile.base.psyStressLevel 必须在 1 到 7 之间。');
  (Array.isArray(profile.pregnant?.fetuses) ? profile.pregnant.fetuses : []).forEach((fetus, index) => {
    const value = fetus?.descentStage;
    if (value === undefined || value === null) return;
    if (!Number.isInteger(value) || value < -3 || value > 3) errors.push(`profile.pregnant.fetuses[${index}].descentStage 必须是 -3 到 3 的整数。`);
  });

  if (errors.length > 0) return { ok: false, errors };

  const normalized = normalizeCharacterPsychologyState(cloneJsonValue(next));
  if (Array.isArray(normalized.profile?.pregnant?.fetuses)) {
    normalized.profile.pregnant.fetusesCount = normalized.profile.pregnant.fetuses.length;
  }
  // 手改的供养器官马上对齐（1.7.0）：坏栏位清掉、器官只留现存胎儿、缺的补上，子宫图才不会读到半套资料
  if (normalized.profile?.pregnant) reconcileNourishment(normalized.profile);
  return { ok: true, value: normalized };
}

// 注册后锁住的栏位（1.6.0）：会影响正文描写，注册时决定，之后只有剧情里的身体转化会改
const LOCKED_BODY_FIELDS = Object.freeze(['outletLayout', 'pouch']);
const LOCKED_FIELDS_NOTE = '外口布局、育儿袋与剑的大小、外形是注册时决定的，手改不算数，已换回原本的（重新注册或剧情里的身体转化才会改）。';

function applyFullStateManualEdit(ctx) {
  if (!selectedFullStateName) {
    globalThis.toastr?.warning?.('[BS BioTracker] 请先选择角色');
    return;
  }
  const output = document.getElementById('bs-bt-full-state-output');
  if (!output) return;
  let parsed;
  try {
    parsed = JSON.parse(String(output.value || ''));
  } catch (error) {
    const message = `JSON 格式错误：${String(error?.message || error)}`;
    setFullStateEditStatus(message, 'error');
    globalThis.toastr?.error?.(`[BS BioTracker] ${message}`);
    return;
  }

  if (selectedFullStateKind === 'sire') {
    applySireManualEdit(ctx, parsed);
    return;
  }
  const result = validateManualCharacterState(parsed, selectedFullStateName);
  if (!result.ok) {
    const message = `无法应用修改：\n${result.errors.map((item) => `- ${item}`).join('\n')}`;
    setFullStateEditStatus(message, 'error');
    globalThis.toastr?.error?.('[BS BioTracker] 变量检查未通过');
    return;
  }

  const settings = getSettings(ctx);
  const chatState = getChatState(ctx, settings);
  if (!chatState.characters?.[selectedFullStateName]) {
    globalThis.toastr?.warning?.(`[BS BioTracker] 找不到角色 ${selectedFullStateName}`);
    renderFullStatePage(ctx);
    return;
  }
  // 外口布局与育儿袋注册后锁住（1.6.0）：手改不算数，换回原本的
  const lockedChanged = keepLockedFields(chatState.characters[selectedFullStateName].profile?.base, result.value.profile?.base, LOCKED_BODY_FIELDS);
  runWithThermalSettlement(chatState, () => {
    chatState.characters[selectedFullStateName] = result.value;
  });
  reconcileEggCare(chatState);
  recordChatStateSnapshot(ctx, chatState, { reason: 'manual_full_state_edit' });
  saveSettings(ctx);
  renderStatusPanel(ctx);
  renderFullStatePage(ctx);
  updateMainFlowPrompt(ctx);
  resetPoller(ctx, trackerDeps);
  setFullStateEditStatus(`已应用 ${selectedFullStateName} 的变量修改。${lockedChanged ? LOCKED_FIELDS_NOTE : ''}`, 'success');
  globalThis.toastr?.success?.(`[BS BioTracker] 已应用 ${selectedFullStateName} 的变量修改`);
}

/** 精方的变量只有档案本身：正规化后整份取代，栏位格式不对的会被改回预设 */
function applySireManualEdit(ctx, parsed) {
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    setFullStateEditStatus('无法应用修改：精方档案必须是 JSON 物件。', 'error');
    return;
  }
  const settings = getSettings(ctx);
  const chatState = getChatState(ctx, settings);
  const name = selectedFullStateName;
  if (!getSireRecord(chatState, name)) {
    globalThis.toastr?.warning?.(`[BS BioTracker] 找不到精方 ${name}`);
    renderFullStatePage(ctx);
    return;
  }
  // 剑的大小与外形注册后锁住（1.6.0）：手改不算数，换回原本的
  const lockedChanged = keepLockedFields(getSireRecord(chatState, name), parsed, LOCKED_SIRE_FIELDS);
  chatState.sires[name] = normalizeSireRecord(parsed, Number(chatState.minutesPassed) || 0);
  recordChatStateSnapshot(ctx, chatState, { reason: 'manual_sire_edit' });
  saveSettings(ctx);
  renderStatusPanel(ctx);
  renderFullStatePage(ctx);
  updateMainFlowPrompt(ctx);
  resetPoller(ctx, trackerDeps);
  setFullStateEditStatus(`已应用精方 ${name} 的变量修改。${lockedChanged ? LOCKED_FIELDS_NOTE : ''}`, 'success');
  globalThis.toastr?.success?.(`[BS BioTracker] 已应用精方 ${name} 的变量修改`);
}

function showFullStateSire(ctx, name) {
  if (!getSireRecord(getChatState(ctx, getSettings(ctx)), name)) {
    globalThis.toastr?.warning?.(`[BS BioTracker] 找不到精方 ${name}`);
    return;
  }
  selectedFullStateName = name;
  selectedFullStateKind = 'sire';
  fullStateFocused = true;
  renderFullStatePage(ctx);
  setView('full-state');
}

/** 精方的作弊开关（只有使用者能切，模型不会判断）；与卵方的免疫开关同一种按钮 */
const SIRE_CHEATS = Object.freeze([
  { key: 'alwaysPeak', label: '品质锁定', title: '作弊：当下精子品质恒等于档案品质，不受繁殖季、精力周期、存量与禁欲影响。要改品质就到变量分页改档案' },
  { key: 'fetalGuard', label: '胎儿守护', title: '作弊：这位精方在场（母体也在场）时，他的胎儿健康每小时回复 2%，回到平稳为止；不会让胎儿长得更大。嵌合胎有一位父方在场就算' },
]);

/** 扶她（1.5.2）：精方的作弊开关并进卵方的快捷调试，分隔线下另成一组、按钮标上「精」 */
function renderFutaSireCheats(record) {
  if (!record) return '';
  const buttons = SIRE_CHEATS.map(({ key, label, title }) => `
        <button type="button" class="bs-bt-track-debug-button is-sire${record?.[key] ? ' is-active' : ''}" data-debug-sire-cheat="${key}" title="${escapeHtml(`精方档：${title}`)}">
          <span class="bs-bt-track-debug-title"><span class="bs-bt-track-debug-tag">精</span>${label}</span>
          <span class="bs-bt-track-debug-state">${record?.[key] ? 'ON' : 'OFF'}</span>
        </button>`).join('');
  return `<div class="bs-bt-track-debug-subtitle">精方（扶她）</div>
      <div class="bs-bt-track-debug-list">${buttons}
      </div>${renderSireVolumeChips(record)}${renderSireExperienceEditor(record, true)}`;
}

function renderSireDebug(record, { chatState = null, name = '', ctx = null } = {}) {
  const metabImmune = chatState && name ? getCharacterMetabolismImmune(chatState, name) : (record?.immune?.metabolism !== false);
  const lactatingImmune = Boolean(record?.profile?.immune?.lactating);
  const moodEnabled = chatState && name ? getCharacterMoodEnabled(chatState, name, ctx) : false;
  const isHere = chatState && name ? getCharacterPresence(chatState, name) : (record?.isHere !== false);
  const nowMinutes = Number(chatState?.minutesPassed) || 0;
  const sireProfile = record?.profile && typeof record.profile === 'object' ? record.profile : {};
  const sireHoldingProfile = {
    base: { ...(sireProfile.base || {}), derivedType: record?.derivedType ?? sireProfile.base?.derivedType },
    metabolism: sireProfile.metabolism || {},
  };
  const buttons = SIRE_CHEATS.map(({ key, label, title }) => `
        <button type="button" class="bs-bt-track-debug-button${record?.[key] ? ' is-active' : ''}" data-debug-sire-cheat="${key}" title="${escapeHtml(title)}">
          <span class="bs-bt-track-debug-title">${label}</span>
          <span class="bs-bt-track-debug-state">${record?.[key] ? 'ON' : 'OFF'}</span>
        </button>`).join('');
  return `
    <div class="bs-bt-track-section">
      <div class="bs-bt-track-section-title">快捷调试</div>
      <div class="bs-bt-track-debug-list">
        <button type="button" class="bs-bt-track-debug-button${metabImmune ? ' is-active' : ''}" data-debug-sire-immune="metabolism" title="代谢免疫：开启时停止日常需求累积与自理；关闭后启用完整需求系统">
          <span class="bs-bt-track-debug-title">代谢免疫</span>
          <span class="bs-bt-track-debug-state">${metabImmune ? 'ON' : 'OFF'}</span>
        </button>
        <button type="button" class="bs-bt-track-debug-button${lactatingImmune ? ' is-active' : ''}" data-debug-sire-immune="lactating" title="产乳体质：不怀孕也照产后的量产乳">
          <span class="bs-bt-track-debug-title">产乳体质</span>
          <span class="bs-bt-track-debug-state">${lactatingImmune ? 'ON' : 'OFF'}</span>
        </button>
        <button type="button" class="bs-bt-track-debug-button${isHere ? ' is-active' : ''}" data-debug-sire-presence="true">
          <span class="bs-bt-track-debug-title">在场</span>
          <span class="bs-bt-track-debug-state">${isHere ? 'ON' : 'OFF'}</span>
        </button>
        ${renderMoodToggleRow({ name, enabled: moodEnabled, entry: 'debug', compact: true })}
        ${buttons}
      </div>
      ${renderSireVolumeChips(record)}
      ${renderSireExperienceEditor(record)}
    </div>
    ${chatState && name ? renderEnvHeatControl('sire', name, getEnvHeatInfoView(chatState, name), nowMinutes, { readOnly: false }) : ''}
    ${name ? renderDebugPaceSection(name, buildPaceView(chatState ? getPersonProfileShared(chatState, name) : sireProfile, { now: nowMinutes }), { needOnly: true }) : ''}
    ${renderBirthdayDebugSection({ age: record?.age, nowMinutes })}
    ${renderDrugDebugSection(buildSireDrugDebugView(record, nowMinutes))}
    ${!metabImmune && name ? renderHoldingControl(name, buildHoldingView(sireHoldingProfile)) : ''}`;
}

/** 调试页的经历与关系（1.8.1）；扶她只有插入方的初次，其余在卵方变量里 */
function renderSireExperienceEditor(record, isFuta = false) {
  if (!record) return '';
  const { virginity } = record;
  const state = virginity === undefined ? 'unrecorded' : virginity === null ? 'never' : 'had';
  const options = [['unrecorded', '未记录'], ['never', '童贞'], ['had', '有过']]
    .map(([value, label]) => `<option value="${value}"${value === state ? ' selected' : ''}>${label}</option>`).join('');
  const field = (label, key, value, placeholder) => `<label class="bs-bt-track-debug-field"><span class="bs-bt-track-debug-label">${label}</span><input class="text_pole" type="text" data-sire-experience="${key}" value="${escapeHtml(value)}" placeholder="${placeholder}"></label>`;
  return `<div class="bs-bt-track-debug-subtitle">${isFuta ? '插入方的初次' : '经历与关系'}</div>
      <div class="bs-bt-track-debug-form">
        <label class="bs-bt-track-debug-field"><span class="bs-bt-track-debug-label">初次</span><select class="text_pole" data-sire-experience="state">${options}</select></label>
        ${field('初次对象', 'first', virginity && virginity !== FIRST_PARTNER_UNKNOWN ? virginity : '', '选「有过」时填，留空为不明')}
        ${isFuta ? '' : `${field('最近对象', 'latest', record.latestSexPartner || '', '留空为无')}
        ${field('情感对象', 'lovers', (record.emotionalMates || []).join('、'), '多人用、分开')}
        ${field('婚姻对象', 'spouses', (record.marriageMates || []).join('、'), '多人用、分开')}`}
        <button type="button" class="menu_button bs-bt-inline-button" data-sire-experience-apply>套用</button>
      </div>`;
}

/** 表单值 → 精方档案栏位；没有的栏位（扶她）不动 */
function applySireExperience(ctx, name, root) {
  const chatState = getChatState(ctx, getSettings(ctx));
  const record = getSireRecord(chatState, name);
  if (!record) return;
  const read = (key) => root.querySelector(`[data-sire-experience="${key}"]`)?.value;
  const first = String(read('first') || '').trim();
  const state = read('state');
  const list = (value) => String(value).split(/[、,，\n]/).map((item) => item.trim()).filter(Boolean);
  chatState.sires[name] = normalizeSireRecord({
    ...record,
    virginity: state === 'never' ? null : state === 'had' ? first || FIRST_PARTNER_UNKNOWN : undefined,
    ...(read('latest') !== undefined ? { latestSexPartner: read('latest') } : {}),
    ...(read('lovers') !== undefined ? { emotionalMates: list(read('lovers')) } : {}),
    ...(read('spouses') !== undefined ? { marriageMates: list(read('spouses')) } : {}),
  }, Number(chatState.minutesPassed) || 0);
  recordChatStateSnapshot(ctx, chatState, { reason: 'debug_sire_experience' });
  saveSettings(ctx);
  renderStatusPanel(ctx);
  renderFullStatePage(ctx);
  updateMainFlowPrompt(ctx);
  globalThis.toastr?.success?.(`[BS BioTracker] 已更新 ${name} 的经历`);
}

/** 精量（1.6.0）：每次射精量的倍率，口味设定、不影响身体构造，所以调试页随时可改 */
function renderSireVolumeChips(record) {
  if (!record) return '';
  const current = normalizeSemenVolume(record.semenVolume);
  const chips = SEMEN_VOLUMES.map((value) => `<button type="button" class="bs-bt-option-chip${value === current ? ' is-active' : ''}" data-debug-sire-volume="${value}">${SEMEN_VOLUME_LABELS[value]} ×${value}</button>`).join('');
  return `<div class="bs-bt-track-debug-subtitle" title="每次射精量是同体型的人的几倍；模型照平常给量，系统乘上倍率">精量</div>
      <div class="bs-bt-color-swatches">${chips}</div>`;
}

function setSireVolume(ctx, name, value) {
  const chatState = getChatState(ctx, getSettings(ctx));
  const record = getSireRecord(chatState, name);
  if (!record) return;
  chatState.sires[name] = normalizeSireRecord({ ...record, semenVolume: Number(value) }, Number(chatState.minutesPassed) || 0);
  recordChatStateSnapshot(ctx, chatState, { reason: 'debug_sire_volume' });
  saveSettings(ctx);
  renderStatusPanel(ctx);
  renderFullStatePage(ctx);
  updateMainFlowPrompt(ctx);
}

function toggleSireCheat(ctx, name, key) {
  if (!SIRE_CHEATS.some((cheat) => cheat.key === key)) return;
  const chatState = getChatState(ctx, getSettings(ctx));
  const record = getSireRecord(chatState, name);
  if (!record) return;
  const nextValue = record[key] !== true;
  chatState.sires[name] = normalizeSireRecord({ ...record, [key]: nextValue }, Number(chatState.minutesPassed) || 0);
  recordChatStateSnapshot(ctx, chatState, { reason: `debug_sire_${key}` });
  saveSettings(ctx);
  renderStatusPanel(ctx);
  renderFullStatePage(ctx);
  updateMainFlowPrompt(ctx);
  globalThis.toastr?.success?.(`[BS BioTracker] ${name} 的${SIRE_CHEATS.find((cheat) => cheat.key === key).label}已${nextValue ? '开启' : '关闭'}`);
}

function purgeUnregisteredCrossState(chatState, name) {
  const target = String(name ?? '').trim();
  if (!target || !chatState || typeof chatState !== 'object') return;
  if (Array.isArray(chatState.pregnancyViews)) {
    chatState.pregnancyViews = chatState.pregnancyViews.filter((item) => {
      const holder = String(item?.holder ?? '').trim();
      const subject = String(item?.subject ?? '').trim();
      return holder !== target && subject !== target;
    });
    if (!chatState.pregnancyViews.length) delete chatState.pregnancyViews;
  }
  if (chatState.couvade && typeof chatState.couvade === 'object') {
    if (Array.isArray(chatState.couvade.pairs)) {
      chatState.couvade.pairs = chatState.couvade.pairs.filter((item) => {
        const partner = String(item?.partner ?? '').trim();
        const carrier = String(item?.carrier ?? '').trim();
        return partner !== target && carrier !== target;
      });
    }
    if (Array.isArray(chatState.couvade.reactions)) {
      chatState.couvade.reactions = chatState.couvade.reactions.filter((item) => {
        const partner = String(item?.partner ?? '').trim();
        const carrier = String(item?.carrier ?? '').trim();
        return partner !== target && carrier !== target;
      });
    }
    if (Array.isArray(chatState.couvade.flavors)) {
      chatState.couvade.flavors = chatState.couvade.flavors.filter((item) => String(item?.partner ?? '').trim() !== target);
      if (!chatState.couvade.flavors.length) delete chatState.couvade.flavors;
    }
    if (String(chatState.couvade.held?.partner ?? '').trim() === target) {
      delete chatState.couvade.held;
    }
    if (!chatState.couvade.pairs?.length && !chatState.couvade.reactions?.length && !chatState.couvade.flavors?.length && !chatState.couvade.off) {
      delete chatState.couvade;
    }
  }
}

function tryRemoveDualSireIdentity(ctx, chatState, name) {
  if (!CORE_INTEGRATION.person || !resolvePersonIdentity(chatState, name).isDual) return false;
  const result = removePersonIdentity(chatState, name, 'sire');
  if (!result.applied) { globalThis.toastr?.warning?.(`[BS BioTracker] ${result.message}`); return true; }
  recordChatStateSnapshot(ctx, chatState, { reason: 'registry_sire_delete' });
  saveSettings(ctx);
  selectedFullStateName = name;
  selectedFullStateKind = 'character';
  renderStatusPanel(ctx);
  renderFullStatePage(ctx);
  renderSireOptions(ctx);
  updateMainFlowPrompt(ctx);
  resetPoller(ctx, trackerDeps);
  globalThis.toastr?.success?.(`[BS BioTracker] ${result.message}`);
  return true;
}

function deleteFullStateSire(ctx, name) {
  const chatState = getChatState(ctx, getSettings(ctx));
  if (tryRemoveDualSireIdentity(ctx, chatState, name)) return;
  if (!Object.prototype.hasOwnProperty.call(chatState.characters || {}, name)) {
    toolsApi.removePersonFromEggs?.(chatState, name);
  }
  const result = deleteSireRecord(chatState, name);
  if (!result.applied) {
    globalThis.toastr?.warning?.(`[BS BioTracker] ${result.message}`);
    return;
  }
  if (!Object.prototype.hasOwnProperty.call(chatState.characters || {}, name)) {
    purgeUnregisteredCrossState(chatState, name);
  }
  recordChatStateSnapshot(ctx, chatState, { reason: 'registry_sire_delete' });
  saveSettings(ctx);
  selectedFullStateName = '';
  selectedFullStateKind = 'character';
  renderStatusPanel(ctx);
  renderFullStatePage(ctx);
  renderSireOptions(ctx);
  updateMainFlowPrompt(ctx);
  resetPoller(ctx, trackerDeps);
  globalThis.toastr?.success?.(`[BS BioTracker] ${result.message}`);
}

function showFullState(ctx, name) {
  const settings = getSettings(ctx);
  const chatState = getChatState(ctx, settings);
  const target = chatState.characters[name];
  if (!target) {
    globalThis.toastr?.warning?.(`[BS BioTracker] 找不到角色 ${name}`);
    return;
  }
  selectedFullStateName = name;
  selectedFullStateKind = 'character';
  fullStateFocused = true;
  selectedFullStateSubpage = ['variables', 'debug', 'appearance'].includes(selectedFullStateSubpage) ? selectedFullStateSubpage : 'variables';
  renderFullStatePage(ctx);
  setView('full-state');
  globalThis.toastr?.success?.(`[BS BioTracker] 已显示 ${name} 的完整变量`);
}

function openFullStateMenu(ctx) {
  fullStateFocused = false;
  selectedFullStateName = '';
  selectedFullStateKind = 'character';
  selectedFullStateSubpage = 'variables';
  closeFullStateConfirm();
  renderFullStatePage(ctx);
  setView('full-state');
}

function openFullStateConfirm(ctx) {
  if (!selectedFullStateName) {
    globalThis.toastr?.warning?.('[BS BioTracker] 请先选择角色');
    return;
  }
  const chatState = getChatState(ctx, getSettings(ctx));
  const identity = resolvePersonIdentity(chatState, selectedFullStateName);
  const box = document.getElementById('bs-bt-full-state-confirm');
  const textEl = document.getElementById('bs-bt-full-state-confirm-text');
  if (textEl) textEl.textContent = selectedFullStateKind === 'sire'
    ? (identity.isDual
      ? `确定要移除双身份角色 ${selectedFullStateName} 的精方身份吗？身体、衣柜、日记与心情会保留在卵方。`
      : `确定要删除精方 ${selectedFullStateName} 吗？既有胎儿与孩子保留当时的父方快照。`)
    : (identity.isDual
      ? `确定要移除双身份角色 ${selectedFullStateName} 的卵方身份吗？身体、衣柜、日记与心情会保留在精方。${toolsApi.describeUnregisterLoss?.(chatState, selectedFullStateName) || ''}`
      : `确定要注销角色 ${selectedFullStateName} 吗？${toolsApi.describeUnregisterLoss?.(chatState, selectedFullStateName) || ''}`);
  if (box) {
    box.style.display = '';
    box.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }
}

async function tryRemoveDualEggIdentity(ctx, settings, chatState, name, previousChatState) {
  if (!CORE_INTEGRATION.person || !Object.prototype.hasOwnProperty.call(chatState.sires || {}, name)) return false;
  const chatKey = getChatKey(ctx);
  const targetName = String(name ?? '').trim();
  const removed = removePersonIdentity(chatState, name, 'egg');
  if (!removed.applied) {
    globalThis.toastr?.warning?.(`[BS BioTracker] ${removed.message}`);
    return true;
  }
  if (Array.isArray(chatState.pregnancyViews)) {
    const keptViews = chatState.pregnancyViews.filter((item) => String(item?.subject ?? '').trim() !== targetName);
    if (keptViews.length) chatState.pregnancyViews = keptViews;
    else delete chatState.pregnancyViews;
  }
  try {
    recordChatStateSnapshot(ctx, chatState, { reason: 'unregister_character' });
    await saveSettingsNow(ctx);
  } catch (error) {
    settings.chatStates[chatKey] = previousChatState;
    globalThis.toastr?.error?.(`[BS BioTracker] 移除卵方身份后保存失败，已恢复：${error?.message || error}`);
    return true;
  }
  selectedTrackName = '';
  selectedFullStateName = name;
  selectedFullStateKind = 'sire';
  renderStatusPanel(ctx);
  renderFullStatePage(ctx);
  renderRegisterChildSourceOptions(ctx);
  updateMainFlowPrompt(ctx);
  resetPoller(ctx, trackerDeps);
  globalThis.toastr?.success?.(`[BS BioTracker] ${removed.message}`);
  return true;
}

async function unregisterCharacter(ctx, name) {
  const settings = getSettings(ctx);
  const chatState = getChatState(ctx, settings);
  if (!chatState.characters[name]) { globalThis.toastr?.warning?.(`[BS BioTracker] 找不到角色 ${name}`); return; }
  const chatKey = getChatKey(ctx);
  const previousChatState = cloneValue(chatState);
  if (typeof tryRemoveDualEggIdentity === 'function' && await tryRemoveDualEggIdentity(ctx, settings, chatState, name, previousChatState)) return;
  const hadEggRemovalApi = typeof toolsApi.removePersonFromEggs === 'function';
  if (hadEggRemovalApi) toolsApi.removePersonFromEggs(chatState, name);
  delete chatState.characters[name];
  if (!hadEggRemovalApi) reconcileEggCare(chatState);
  for (const character of Object.values(chatState.characters || {})) {
    for (const child of (Array.isArray(character?.profile?.children) ? character.profile.children : [])) {
      if (String(child?.registeredAs || '') === name) delete child.registeredAs;
    }
  }
  // 1.7.6 注销前移除该角色相关的跨人怀孕认知（holder 或 subject）与伴孕配对／反应，防止同名新角色继承旧人秘密；
  // 历史快照保留不动，若下方保存失败则由 previousChatState 完整回滚。
  const targetName = String(name ?? '').trim();
  if (Array.isArray(chatState.pregnancyViews)) {
    chatState.pregnancyViews = chatState.pregnancyViews.filter((item) => {
      const holder = String(item?.holder ?? '').trim();
      const subject = String(item?.subject ?? '').trim();
      return holder !== targetName && subject !== targetName;
    });
    if (!chatState.pregnancyViews.length) delete chatState.pregnancyViews;
  }
  if (chatState.couvade && typeof chatState.couvade === 'object') {
    if (Array.isArray(chatState.couvade.pairs)) {
      chatState.couvade.pairs = chatState.couvade.pairs.filter((item) => {
        const partner = String(item?.partner ?? '').trim();
        const carrier = String(item?.carrier ?? '').trim();
        return partner !== targetName && carrier !== targetName;
      });
    }
    if (Array.isArray(chatState.couvade.reactions)) {
      chatState.couvade.reactions = chatState.couvade.reactions.filter((item) => {
        const partner = String(item?.partner ?? '').trim();
        const carrier = String(item?.carrier ?? '').trim();
        return partner !== targetName && carrier !== targetName;
      });
    }
    if (Array.isArray(chatState.couvade.flavors)) {
      chatState.couvade.flavors = chatState.couvade.flavors.filter((item) => String(item?.partner ?? '').trim() !== targetName);
      if (!chatState.couvade.flavors.length) delete chatState.couvade.flavors;
    }
    if (String(chatState.couvade.held?.partner ?? '').trim() === targetName) {
      delete chatState.couvade.held;
    }
    if (!chatState.couvade.pairs?.length && !chatState.couvade.reactions?.length && !chatState.couvade.flavors?.length && !chatState.couvade.off) {
      delete chatState.couvade;
    }
  }
  recordChatStateSnapshot(ctx, chatState, { reason: 'unregister' });
  try {
    await saveSettingsNow(ctx);
  } catch (error) {
    console.error('[BS BioTracker] 注销角色保存失败', error);
    // 落盘失败就恢复内存状态，避免画面说已删除、重开后却又出现。
    settings.chatStates[chatKey] = previousChatState;
    saveSettings(ctx);
    globalThis.toastr?.error?.(`[BS BioTracker] ${name} 注销失败，原资料已恢复，请稍后重试。`);
    renderStatusPanel(ctx);
    renderFullStatePage(ctx);
    updateMainFlowPrompt(ctx);
    return;
  }
  renderStatusPanel(ctx);
  renderFullStatePage(ctx);
  updateMainFlowPrompt(ctx);
  globalThis.toastr?.success?.(`[BS BioTracker] 已注销 ${name}`);
}

function getFetalTalentDebugSelection(chatState, character) {
  const fetuses = Array.isArray(character?.profile?.pregnant?.fetuses) ? character.profile.pregnant.fetuses : [];
  const catalog = Array.isArray(chatState?.skillCatalog) ? chatState.skillCatalog : [];
  const draftActive = debugFetalTalentDraft.owner === character?.name;
  const fetusIndex = Math.max(0, Math.min(fetuses.length - 1, draftActive ? Number(debugFetalTalentDraft.fetusIndex) || 0 : 0));
  const requestedSkillId = draftActive ? Number(debugFetalTalentDraft.skillId) || 0 : 0;
  const skillId = catalog.some((definition) => Number(definition.id) === requestedSkillId)
    ? requestedSkillId
    : Number(catalog[0]?.id) || 0;
  const fetus = fetuses[fetusIndex] || null;
  const talent = (Array.isArray(fetus?.talents) ? fetus.talents : []).find((entry) => Number(entry?.skillId) === skillId) || null;
  return { fetuses, catalog, fetusIndex, skillId, fetus, talent };
}

function renderFetalTalentDebugEditor(chatState, character) {
  const selection = getFetalTalentDebugSelection(chatState, character);
  if (selection.fetuses.length === 0) {
    return `<div class="bs-bt-track-section bs-bt-fetal-talent-editor" data-fetal-talent-editor>
      <div class="bs-bt-track-section-title">胎儿天赋调整</div>
      <div class="bs-bt-track-description-empty">当前角色没有胎儿资料。</div>
    </div>`;
  }
  if (selection.catalog.length === 0) {
    return `<div class="bs-bt-track-section bs-bt-fetal-talent-editor" data-fetal-talent-editor>
      <div class="bs-bt-track-section-title">胎儿天赋调整</div>
      <div class="bs-bt-track-description-empty">全局技能图鉴为空，请先登记技能定义。</div>
    </div>`;
  }
  const fetusOptions = selection.fetuses.map((fetus, index) => {
    const details = [getDisclosedFetusSex(fetus), fetus?.race].map((value) => String(value || '').trim()).filter(Boolean).join('／');
    return `<option value="${index}"${index === selection.fetusIndex ? ' selected' : ''}>胎儿 ${index + 1}${details ? `（${escapeHtml(details)}）` : ''}</option>`;
  }).join('');
  const skillOptions = selection.catalog.map((definition) => `<option value="${escapeHtml(definition.id)}"${Number(definition.id) === selection.skillId ? ' selected' : ''}>#${escapeHtml(definition.id)} ${escapeHtml(definition.name)}</option>`).join('');
  const talents = Array.isArray(selection.fetus?.talents) ? selection.fetus.talents : [];
  const talentList = talents.length > 0
    ? talents.map((entry) => {
      const definition = getSkillDefinitionDisplay(selection.catalog, entry.skillId);
      return `<div class="bs-bt-fetal-talent-current-row"><span>#${escapeHtml(entry.skillId)} ${escapeHtml(definition.name)}</span><span>${escapeHtml(getTalentLabel(entry))} · EXP ${escapeHtml(entry.exp)}</span></div>`;
    }).join('')
    : '<div class="bs-bt-track-description-empty">该胎儿尚无天赋。</div>';
  return `<div class="bs-bt-track-section bs-bt-fetal-talent-editor" data-fetal-talent-editor>
    <div class="bs-bt-track-section-title">胎儿天赋调整</div>
    <div class="bs-bt-fetal-talent-current">${talentList}</div>
    <div class="bs-bt-track-debug-form">
      <label class="bs-bt-track-debug-field"><span class="bs-bt-track-debug-label">胎儿</span><select id="bs-bt-debug-fetal-talent-fetus" class="text_pole">${fetusOptions}</select></label>
      <label class="bs-bt-track-debug-field"><span class="bs-bt-track-debug-label">天赋</span><select id="bs-bt-debug-fetal-talent-skill" class="text_pole">${skillOptions}</select></label>
      <div class="bs-bt-fetal-talent-values">
        <label class="bs-bt-track-debug-field"><span class="bs-bt-track-debug-label">Lv（负数为苦手）</span><input id="bs-bt-debug-fetal-talent-level" class="text_pole" type="number" min="-${TALENT_MAX_LEVEL}" max="${TALENT_MAX_LEVEL}" step="1" value="${escapeHtml(selection.talent?.level ?? 0)}"></label>
        <label class="bs-bt-track-debug-field"><span class="bs-bt-track-debug-label">EXP（正擅长／负苦手）</span><input id="bs-bt-debug-fetal-talent-exp" class="text_pole" type="number" min="-1000000" max="1000000" step="1" value="${escapeHtml(selection.talent?.exp ?? 0)}"></label>
      </div>
      <div class="bs-bt-fetal-talent-actions">
        <button type="button" class="menu_button" data-fetal-talent-save>写入天赋</button>
        <button type="button" class="menu_button" data-fetal-talent-delete${selection.talent ? '' : ' disabled'}>删除天赋</button>
      </div>
      <div id="bs-bt-debug-fetal-talent-status" class="bs-bt-inline-status">${selection.talent ? escapeHtml(`当前：${getTalentLabel(selection.talent)}`) : '当前尚未持有此天赋。'}</div>
    </div>
  </div>`;
}

function applyFetalTalentDebugChange(ctx, action) {
  const settings = getSettings(ctx);
  const chatState = getChatState(ctx, settings);
  const character = chatState.characters?.[selectedFullStateName];
  if (!character) throw new Error('找不到当前角色。');
  const fetusIndex = Number(document.getElementById('bs-bt-debug-fetal-talent-fetus')?.value);
  const skillId = Number(document.getElementById('bs-bt-debug-fetal-talent-skill')?.value);
  const fetuses = Array.isArray(character.profile?.pregnant?.fetuses) ? character.profile.pregnant.fetuses : [];
  const fetus = Number.isInteger(fetusIndex) ? fetuses[fetusIndex] : null;
  const definition = resolveSkillDefinition(chatState.skillCatalog, skillId);
  if (!fetus) throw new Error('找不到指定胎儿。');
  if (!definition) throw new Error('找不到指定的全局技能定义。');
  const currentTalents = normalizeTalentList(fetus.talents);
  if (action === 'delete') {
    if (!currentTalents.some((entry) => entry.skillId === definition.id)) throw new Error('该胎儿尚未持有此天赋。');
    fetus.talents = currentTalents.filter((entry) => entry.skillId !== definition.id);
  } else {
    const level = Number(document.getElementById('bs-bt-debug-fetal-talent-level')?.value);
    const exp = Number(document.getElementById('bs-bt-debug-fetal-talent-exp')?.value);
    if (!Number.isInteger(level) || level < -TALENT_MAX_LEVEL || level > TALENT_MAX_LEVEL) throw new Error(`天赋等级必须是 -${TALENT_MAX_LEVEL} 到 ${TALENT_MAX_LEVEL} 的整数。`);
    if (!Number.isInteger(exp) || exp < -1000000 || exp > 1000000) throw new Error('天赋 EXP 必须是范围内的整数。');
    const normalized = normalizeTalentList([{ skillId: definition.id, level, exp }])[0];
    if (!normalized) throw new Error('无法建立天赋资料。');
    fetus.talents = normalizeTalentList([...currentTalents.filter((entry) => entry.skillId !== definition.id), normalized]);
  }
  character.updatedAt = Date.now();
  debugFetalTalentDraft = { owner: character.name, fetusIndex, skillId: definition.id };
  recordChatStateSnapshot(ctx, chatState, { reason: action === 'delete' ? 'manual_fetal_talent_delete' : 'manual_fetal_talent_update' });
  saveSettings(ctx);
  renderStatusPanel(ctx);
  renderSkillCatalogPage(ctx);
  renderFullStatePage(ctx);
  updateMainFlowPrompt(ctx);
  resetPoller(ctx, trackerDeps);
  const message = action === 'delete'
    ? `已删除胎儿 ${fetusIndex + 1} 的「${definition.name}」天赋。`
    : `已写入胎儿 ${fetusIndex + 1} 的「${definition.name}」天赋。`;
  const status = document.getElementById('bs-bt-debug-fetal-talent-status');
  if (status) status.textContent = message;
  globalThis.toastr?.success?.(message, '[BS BioTracker]');
}

function bindFetalTalentDebugControls(ctx, panel) {
  panel.querySelectorAll('#bs-bt-debug-fetal-talent-fetus, #bs-bt-debug-fetal-talent-skill').forEach((node) => {
    node.addEventListener('change', () => {
      debugFetalTalentDraft = {
        owner: selectedFullStateName,
        fetusIndex: Number(panel.querySelector('#bs-bt-debug-fetal-talent-fetus')?.value) || 0,
        skillId: Number(panel.querySelector('#bs-bt-debug-fetal-talent-skill')?.value) || 0,
      };
      renderFullStatePage(ctx);
    });
  });
  panel.querySelector('[data-fetal-talent-save]')?.addEventListener('click', () => {
    try {
      applyFetalTalentDebugChange(ctx, 'save');
    } catch (error) {
      const message = String(error?.message || error);
      const status = document.getElementById('bs-bt-debug-fetal-talent-status');
      if (status) status.textContent = message;
      globalThis.toastr?.error?.(message, '[BS BioTracker]');
    }
  });
  panel.querySelector('[data-fetal-talent-delete]')?.addEventListener('click', () => {
    try {
      applyFetalTalentDebugChange(ctx, 'delete');
    } catch (error) {
      const message = String(error?.message || error);
      const status = document.getElementById('bs-bt-debug-fetal-talent-status');
      if (status) status.textContent = message;
      globalThis.toastr?.error?.(message, '[BS BioTracker]');
    }
  });
}

// ---------- 日历页（1.5.2）：首页「日历」格 ----------
// 月曆格：选角色（可多选），每格画她那天在哪一段；往前用楼层快照回推（纪录），今天以后照现在的阶段推算。
// 没设历法时一个月当 30 天（「故事第 N 月」）。只读，不改状态。
let storyCalendarCursor = null; // { year, month }（有历法）或 { index }（没历法，第几个 30 天）
const storyCalendarPeople = new Set();
let storyCalendarPeoplePicked = false; // 使用者勾过之后不再套预设
const STORY_CALENDAR_MAX_PEOPLE = 4;
const STORY_MONTH_DAYS = 30;

function getStoryCalendarCandidates(chatState) {
  return Object.entries(chatState?.characters || {})
    .filter(([, item]) => String(item?.profile?.base?.stage || '').trim())
    .map(([name]) => name);
}

function storyCalendarMonthOf(calendar, minutes) {
  if (!calendar) return { index: Math.max(0, Math.floor(minutes / 1440 / STORY_MONTH_DAYS)) };
  const date = dateAt(calendar, minutes);
  return { year: date.year, month: date.month };
}

function shiftStoryCalendarMonth(calendar, cursor, delta) {
  if (!calendar) return { index: Math.max(0, cursor.index + delta) };
  let { year, month } = cursor;
  month += delta;
  while (month < 1) { year -= 1; month += monthCount(calendar); }
  while (month > monthCount(calendar)) { month -= monthCount(calendar); year += 1; }
  return { year, month };
}

const sameStoryMonth = (a, b) => (a?.index !== undefined ? a.index === b?.index : a?.year === b?.year && a?.month === b?.month);

/** 一个月的格子：每格 { label, start（minutesPassed）} 与前面空几格、一列几格 */
function buildStoryCalendarMonth(calendar, cursor) {
  if (!calendar) {
    const first = cursor.index * STORY_MONTH_DAYS;
    return {
      title: `故事第 ${cursor.index + 1} 月`,
      subtitle: `第 ${first + 1}～${first + STORY_MONTH_DAYS} 天`,
      columns: 7, lead: 0, weekdayNames: [],
      days: Array.from({ length: STORY_MONTH_DAYS }, (_, i) => ({ label: String(first + i + 1), start: (first + i) * 1440 })),
    };
  }
  const count = monthDays(calendar, cursor.year, cursor.month);
  const firstStart = minutesAtDate(calendar, cursor.year, cursor.month, 1);
  const week = calendar.weekdays.length;
  const aligned = week >= 2 && week <= 10;
  const firstWeekday = aligned ? dateAt(calendar, firstStart).weekday : 0;
  return {
    title: `${calendar.era ? `${calendar.era} ` : ''}${cursor.year}年 ${monthName(calendar, cursor.month)}`,
    // 这个月经过的季节（月初那季→月中换的季）
    subtitle: [`${count} 天`, [...new Set(Array.from({ length: count }, (_, i) => dateAt(calendar, firstStart + i * 1440).season).filter(Boolean))].join('→')].filter(Boolean).join('・'),
    columns: aligned ? week : 7,
    lead: aligned ? firstWeekday || 0 : 0,
    weekdayNames: aligned ? calendar.weekdays : [],
    days: Array.from({ length: count }, (_, i) => ({ label: String(i + 1), start: firstStart + i * 1440 })),
  };
}

function renderStoryCalendarPage(ctx = getContextSafe()) {
  const grid = document.getElementById('bs-bt-story-calendar-grid');
  if (!grid || !ctx) return;
  const settings = getSettings(ctx);
  const chatState = getChatState(ctx, settings);
  const calendar = getActiveCalendar();
  const now = Math.max(0, Number(chatState?.minutesPassed) || 0);
  const todayStart = calendar ? minutesAtDate(calendar, dateAt(calendar, now).year, dateAt(calendar, now).month, dateAt(calendar, now).day) : Math.floor(now / 1440) * 1440;
  const firstMonth = storyCalendarMonthOf(calendar, 0);
  if (!storyCalendarCursor || (calendar ? storyCalendarCursor.index !== undefined : storyCalendarCursor.index === undefined)) storyCalendarCursor = storyCalendarMonthOf(calendar, now);

  // 角色：预设选前几位；角色不在了就拿掉
  const candidates = getStoryCalendarCandidates(chatState);
  for (const name of [...storyCalendarPeople]) if (!candidates.includes(name)) storyCalendarPeople.delete(name);
  if (!storyCalendarPeoplePicked && !storyCalendarPeople.size) candidates.slice(0, STORY_CALENDAR_MAX_PEOPLE).forEach((name) => storyCalendarPeople.add(name));
  const people = candidates.filter((name) => storyCalendarPeople.has(name));

  const month = buildStoryCalendarMonth(calendar, storyCalendarCursor);
  const monthEnd = (month.days.at(-1)?.start ?? now) + 1440;
  const timelines = new Map(people.map((name) => [name, buildStageTimeline(
    listSnapshotCharacterTimeline(chatState, name),
    { minutes: now, profile: chatState.characters[name].profile },
    Math.max(monthEnd, now),
  )]));

  const setText = (id, value) => { const node = document.getElementById(id); if (node) node.textContent = value; };
  setText('bs-bt-story-calendar-title', month.title);
  setText('bs-bt-story-calendar-subtitle', calendar ? month.subtitle : `${month.subtitle}（没设历法，一个月当 ${STORY_MONTH_DAYS} 天）`);
  setText('bs-bt-story-calendar-people-summary', people.length ? `角色：${people.map((name, index) => `${index + 1}.${name}`).join(' ')}` : '角色：没选');
  const prev = document.getElementById('bs-bt-story-calendar-prev');
  if (prev) prev.disabled = sameStoryMonth(storyCalendarCursor, firstMonth);

  const peopleNode = document.getElementById('bs-bt-story-calendar-people');
  if (peopleNode) {
    peopleNode.innerHTML = candidates.length
      ? candidates.map((name) => {
        const order = people.indexOf(name);
        return `<label class="bs-bt-story-calendar__person${order >= 0 ? ' is-picked' : ''}"><input type="checkbox" data-story-calendar-person="${escapeHtml(name)}"${order >= 0 ? ' checked' : ''}${order < 0 && people.length >= STORY_CALENDAR_MAX_PEOPLE ? ' disabled' : ''} />${order >= 0 ? `<span class="bs-bt-story-calendar__order">${order + 1}</span>` : ''}${escapeHtml(name)}</label>`;
      }).join('')
      : '<div class="bs-bt-inline-status">还没有有生理周期的角色。</div>';
  }

  grid.style.setProperty('--bsbt-calendar-columns', String(month.columns));
  const head = month.weekdayNames.map((name) => `<div class="bs-bt-story-calendar__weekday">${escapeHtml(name)}</div>`).join('');
  const blanks = Array.from({ length: month.lead }, () => '<div class="bs-bt-story-calendar__blank"></div>').join('');
  // 扶她的双周期：卵方阶段画色条，精方的精力高峰另标 ☿（照衍生幅度，接近波峰的日子）
  const futaPeak = (name, dayStart) => {
    if (!getSireRecord(chatState, name)) return null;
    const state = getSireQualityState(chatState, name, { minutesPassed: dayStart + 720 });
    const amplitude = Number(state?.cycleShape?.amplitude) || 0;
    if (!state || state.alwaysPeak || amplitude <= 0) return null;
    return state.cycle >= 1 + amplitude * 0.8 ? state.cycle : null;
  };
  // 生日（1.5.3）：照活过的时间，每满一个当地年一次；只在设了历法时标
  const yearMinutes = averageYearDays(calendar) * 1440;
  const firstBirthday = new Map(people.map((name) => {
    const age = Number(chatState.characters?.[name]?.profile?.base?.age ?? NaN);
    return [name, calendar && Number.isFinite(age) ? nextBirthdayMinutes(age, calendar, now) : null];
  }));
  const isBirthdayOn = (name, dayStart) => {
    const first = firstBirthday.get(name);
    if (first === null || first === undefined) return false;
    const n = Math.round((dayStart + 720 - first) / yearMinutes);
    const at = first + n * yearMinutes;
    return at >= dayStart && at < dayStart + 1440;
  };
  const cells = month.days.map((day) => {
    const infos = people.map((name) => stageOnDay(timelines.get(name), day.start));
    const peaks = people.filter((name) => futaPeak(name, day.start));
    // 只画重点阶段；看机率、画不出结束的推算（今天以后的逾期）不画，今天与纪录照画
    const bars = infos.map((info, index) => (info?.marks?.includes('mensesRange') && info.group !== 'menses' && (!info.group || info.group === 'luteal' || info.group === '')
      ? `<span class="bs-bt-story-calendar__bar bs-bt-cal-stage--menses is-possible" title="${escapeHtml(`${people[index]}：可能来月经（周期不规律）`)}"></span>`
      : info?.stage && info.group && (!(info.open && info.predicted) || day.start === todayStart)
      ? `<span class="bs-bt-story-calendar__bar bs-bt-cal-stage--${info.group}" title="${escapeHtml(`${people[index]}：${info.stage}`)}"></span>`
      : '<span class="bs-bt-story-calendar__bar is-empty"></span>')).join('');
    const due = infos.some((info) => info?.marks?.includes('due'));
    const extensionEnd = infos.some((info) => info?.marks?.includes('extension'));
    const birthdays = people.filter((name) => isBirthdayOn(name, day.start));
    const classes = ['bs-bt-story-calendar__day'];
    if (day.start === todayStart) classes.push('is-today');
    if (day.start + 1440 <= 0) classes.push('is-before-story');
    return `<div class="${classes.join(' ')}" data-story-calendar-day="${day.start}"><span class="bs-bt-story-calendar__num">${escapeHtml(day.label)}${due ? '<span class="bs-bt-story-calendar__due" title="预产期">☉</span>' : ''}${extensionEnd ? '<span class="bs-bt-story-calendar__due" title="延产期限">⧗</span>' : ''}${birthdays.length ? `<span class="bs-bt-story-calendar__due" title="${escapeHtml(`生日：${birthdays.join('、')}`)}">✶</span>` : ''}${peaks.length ? `<span class="bs-bt-story-calendar__due" title="${escapeHtml(`精力高峰：${peaks.join('、')}`)}">☿</span>` : ''}</span><span class="bs-bt-story-calendar__bars">${bars}</span></div>`;
  }).join('');
  grid.innerHTML = head + blanks + cells;

  const legend = document.getElementById('bs-bt-story-calendar-legend');
  if (legend) {
    legend.innerHTML = CALENDAR_STAGE_GROUPS.map((group) => `<span class="bs-bt-story-calendar__key"><span class="bs-bt-story-calendar__swatch bs-bt-cal-stage--${group.key}"></span>${escapeHtml(group.label)}</span>`).join('')
      + '<span class="bs-bt-story-calendar__key"><span class="bs-bt-story-calendar__swatch bs-bt-cal-stage--menses is-possible"></span>可能来月经</span><span class="bs-bt-story-calendar__key">☉ 预产期</span><span class="bs-bt-story-calendar__key">⧗ 延产期限</span><span class="bs-bt-story-calendar__key">☿ 扶她的精力高峰</span>'
      + (calendar ? '<span class="bs-bt-story-calendar__key">✶ 生日</span>' : '');
  }

}

function bindStoryCalendarPage(ctx) {
  const view = document.getElementById('bs-bt-view-story-calendar');
  if (!view) return;
  const move = (delta) => {
    const calendar = getActiveCalendar();
    if (!storyCalendarCursor) return;
    storyCalendarCursor = shiftStoryCalendarMonth(calendar, storyCalendarCursor, delta);
    renderStoryCalendarPage(ctx);
  };
  document.getElementById('bs-bt-story-calendar-prev')?.addEventListener('click', () => move(-1));
  document.getElementById('bs-bt-story-calendar-next')?.addEventListener('click', () => move(1));
  document.getElementById('bs-bt-story-calendar-today')?.addEventListener('click', () => {
    storyCalendarCursor = null;
    renderStoryCalendarPage(ctx);
  });
  document.getElementById('bs-bt-story-calendar-settings')?.addEventListener('click', () => {
    renderRaceEncyclopediaPage(ctx);
    setEncyclopediaSubpage('calendar');
    setView('race-encyclopedia');
  });
  document.getElementById('bs-bt-story-calendar-vars')?.addEventListener('click', () => openFullStateMenu(ctx));
  view.addEventListener('change', (event) => {
    const input = event.target;
    if (!(input instanceof HTMLInputElement) || !input.dataset.storyCalendarPerson) return;
    const name = input.dataset.storyCalendarPerson;
    if (input.checked) storyCalendarPeople.add(name);
    else storyCalendarPeople.delete(name);
    storyCalendarPeoplePicked = true;
    renderStoryCalendarPage(ctx);
  });
}

function renderFullStatePage(ctx) {
  const settings = getSettings(ctx);
  const chatState = getChatState(ctx, settings);
  const list = document.getElementById('bs-bt-home-full-state-list');
  const output = document.getElementById('bs-bt-full-state-output');
  const debugPanel = document.getElementById('bs-bt-full-state-debug-panel');
  if (!list || !output) return;
  const names = Object.keys(chatState.characters || {});
  const sireNames = Object.keys(chatState.sires || {});
  list.innerHTML = '';
  if (names.length === 0 && sireNames.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'bs-bt-connect-status';
    empty.textContent = '当前聊天没有已注册角色';
    list.appendChild(empty);
    selectedFullStateName = '';
    output.value = '请选择角色查看完整变量。';
    setFullStateEditStatus('请选择角色后再编辑。');
    if (debugPanel) debugPanel.innerHTML = '<div class="bs-bt-connect-status">请选择角色后使用调试工具。</div>';
    updateFullStateControls(ctx);
    updateFullStateSubpage();
    closeFullStateConfirm();
    return;
  }

  if (selectedFullStateName && !getSelectedFullStateRecord(chatState)) {
    selectedFullStateName = '';
    selectedFullStateKind = 'character';
  }

  if (fullStateFocused && selectedFullStateName) {
    renderFullStateFocusHeader(ctx, list, chatState);
  } else for (const name of names) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = `bs-bt-theme-option${name === selectedFullStateName && selectedFullStateKind === 'character' ? ' is-active' : ''}`;
    button.textContent = name;
    button.addEventListener('click', () => showFullState(ctx, name));
    list.appendChild(button);
  }
  if (sireNames.length > 0 && !(fullStateFocused && selectedFullStateName)) {
    const title = document.createElement('div');
    title.className = 'bs-bt-full-state-group-title';
    title.textContent = '精方';
    list.appendChild(title);
  }
  for (const name of fullStateFocused && selectedFullStateName ? [] : sireNames) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = `bs-bt-theme-option${name === selectedFullStateName && selectedFullStateKind === 'sire' ? ' is-active' : ''}`;
    button.textContent = name;
    button.addEventListener('click', () => showFullStateSire(ctx, name));
    list.appendChild(button);
  }

  if (selectedFullStateKind === 'sire' && selectedFullStateName) {
    output.value = getFullStateEditorText(getSireRecord(chatState, selectedFullStateName));
    setFullStateEditStatus('精方档案：可直接编辑 JSON，应用时会正规化，格式不对的栏位改回预设。剑的大小与外形注册后锁住，改了不算数。');
    if (debugPanel) {
      const sireName = selectedFullStateName;
      debugPanel.innerHTML = renderSireDebug(getSireRecord(chatState, sireName), { chatState, name: sireName, ctx });
      debugPanel.querySelectorAll('[data-debug-sire-cheat]').forEach((node) =>
        node.addEventListener('click', () => toggleSireCheat(ctx, sireName, String(node.dataset.debugSireCheat || ''))));
      debugPanel.querySelectorAll('[data-debug-sire-immune="metabolism"]').forEach((node) =>
        node.addEventListener('click', () => {
          const latest = getChatState(ctx, getSettings(ctx));
          const next = !getCharacterMetabolismImmune(latest, sireName);
          setCharacterMetabolismImmune(latest, sireName, next);
          recordChatStateSnapshot(ctx, latest, { reason: 'debug_sire_immune_metabolism' });
          saveSettings(ctx);
          renderStatusPanel(ctx);
          renderFullStatePage(ctx);
          updateMainFlowPrompt(ctx);
          globalThis.toastr?.success?.(`[BS BioTracker] ${sireName} 的代谢免疫已${next ? '开启' : '关闭'}`);
        }));
      debugPanel.querySelectorAll('[data-debug-sire-immune="lactating"]').forEach((node) =>
        node.addEventListener('click', () => {
          const latest = getChatState(ctx, getSettings(ctx));
          const sire = getSireRecord(latest, sireName);
          if (!sire) return;
          sire.profile = sire.profile && typeof sire.profile === 'object' ? sire.profile : {};
          sire.profile.immune = sire.profile.immune && typeof sire.profile.immune === 'object' ? sire.profile.immune : {};
          const next = !sire.profile.immune.lactating;
          sire.profile.immune.lactating = next;
          recordChatStateSnapshot(ctx, latest, { reason: 'debug_sire_immune_lactating' });
          saveSettings(ctx);
          renderStatusPanel(ctx);
          renderFullStatePage(ctx);
          updateMainFlowPrompt(ctx);
          globalThis.toastr?.success?.(`[BS BioTracker] ${sireName} 的产乳体质已${next ? '开启' : '关闭'}`);
        }));
      debugPanel.querySelectorAll('[data-debug-sire-presence]').forEach((node) =>
        node.addEventListener('click', () => {
          const latest = getChatState(ctx, getSettings(ctx));
          const next = !getCharacterPresence(latest, sireName);
          setCharacterPresence(latest, sireName, next);
          recordChatStateSnapshot(ctx, latest, { reason: 'debug_sire_presence' });
          saveSettings(ctx);
          renderStatusPanel(ctx);
          renderFullStatePage(ctx);
          updateMainFlowPrompt(ctx);
          globalThis.toastr?.success?.(`[BS BioTracker] ${sireName} 已设为${next ? '在场' : '离场'}`);
        }));
      debugPanel.querySelectorAll('[data-mood-toggle-entry="debug"]').forEach((node) =>
        node.addEventListener('click', () => toggleCharacterMoodEnabled(ctx, sireName)));
      debugPanel.querySelectorAll('[data-env-heat-set]').forEach((node) =>
        node.addEventListener('click', () => applyEnvHeatChange(ctx, {
          targetKind: 'sire',
          name: node.getAttribute('data-env-heat-name') || sireName,
          envHeat: node.getAttribute('data-env-heat-set') || 'season',
        })));
      bindDebugPaceSection(debugPanel, {
        onApply: (n, action, fields) => applyPaceFromPanel(ctx, n, action, fields),
      });
      bindBirthdayDebugControls(ctx, debugPanel, sireName);
      bindDrugDebugControls(ctx, debugPanel, { targetName: sireName, isSire: true });
      debugPanel.querySelectorAll('[data-holding-apply]').forEach((node) =>
        node.addEventListener('click', () => applyHoldingFromPanel(ctx, node.closest('[data-holding-for]'))));
      debugPanel.querySelectorAll('[data-debug-sire-volume]').forEach((node) =>
        node.addEventListener('click', () => setSireVolume(ctx, sireName, node.dataset.debugSireVolume)));
      debugPanel.querySelector('[data-sire-experience-apply]')?.addEventListener('click', () => applySireExperience(ctx, sireName, debugPanel));
    }
    renderFullStateAppearance(ctx, selectedFullStateName);
  } else if (selectedFullStateName && chatState.characters[selectedFullStateName]) {
    const current = chatState.characters[selectedFullStateName];
    selectedTrackName = selectedFullStateName;
    output.value = getFullStateEditorText(current);
    setFullStateEditStatus('可直接编辑 JSON，应用前会检查格式与基础结构。外口布局与育儿袋注册后锁住，改了不算数。');
    if (debugPanel) {
      const futaSire = getSireRecord(chatState, selectedFullStateName);
      debugPanel.innerHTML = renderTrackDebug(buildTrackCharacterViewModel(current, Number(chatState.minutesPassed) || 0, chatState), renderFetalTalentDebugEditor(chatState, current), renderFutaSireCheats(futaSire));
      const futaName = selectedFullStateName;
      debugPanel.querySelectorAll('[data-debug-sire-cheat]').forEach((node) =>
        node.addEventListener('click', () => toggleSireCheat(ctx, futaName, String(node.dataset.debugSireCheat || ''))));
      debugPanel.querySelectorAll('[data-debug-sire-volume]').forEach((node) =>
        node.addEventListener('click', () => setSireVolume(ctx, futaName, node.dataset.debugSireVolume)));
      debugPanel.querySelector('[data-sire-experience-apply]')?.addEventListener('click', () => applySireExperience(ctx, futaName, debugPanel));
      bindFetalTalentDebugControls(ctx, debugPanel);
      bindDebugPanelControls(ctx, debugPanel, () => renderFullStatePage(ctx));
    }
    renderFullStateAppearance(ctx, selectedFullStateName);
  } else {
    output.value = '请选择角色查看完整变量。';
    setFullStateEditStatus('请选择角色后再编辑。');
    if (debugPanel) debugPanel.innerHTML = '<div class="bs-bt-connect-status">请选择角色后使用调试工具。</div>';
  }
  renderChildMoveControls(ctx);
  collapseFullStateSections(document.getElementById('bs-bt-view-full-state'));
  updateFullStateControls(ctx);
  updateFullStateSubpage();
  closeFullStateConfirm();
}

/** 聚焦模式的标题列：名字、扶她的卵方／精方切换、返回追踪页 */
function renderFullStateFocusHeader(ctx, list, chatState) {
  const name = selectedFullStateName;
  const isFuta = Boolean(chatState.characters?.[name]) && Boolean(getSireRecord(chatState, name));
  const kindLabel = selectedFullStateKind === 'sire' ? (isFuta ? '扶她' : '精方') : (isFuta ? '扶她' : '卵方');
  const head = document.createElement('div');
  head.className = 'bs-bt-full-state-focus';
  head.innerHTML = `<div class="bs-bt-full-state-focus__name"><b>${escapeHtml(name)}</b><span>${kindLabel}</span></div>`
    + (isFuta ? `<div class="bs-bt-track-tabs bs-bt-full-state-focus__kinds">
        <button type="button" class="bs-bt-track-tab${selectedFullStateKind === 'character' ? ' is-active' : ''}" data-full-state-kind="character">卵方</button>
        <button type="button" class="bs-bt-track-tab${selectedFullStateKind === 'sire' ? ' is-active' : ''}" data-full-state-kind="sire">精方</button>
      </div>` : '')
    + `<div class="bs-bt-full-state-focus__actions">
        <button type="button" class="menu_button" data-full-state-back>返回追踪</button>
        <button type="button" class="menu_button" data-full-state-all>所有角色</button>
      </div>`;
  head.querySelectorAll('[data-full-state-kind]').forEach((node) => node.addEventListener('click', () => {
    if (node.dataset.fullStateKind === 'sire') showFullStateSire(ctx, name);
    else showFullState(ctx, name);
  }));
  head.querySelector('[data-full-state-back]')?.addEventListener('click', () => {
    selectedTrackName = name;
    if (resolvePersonIdentity(chatState, name).isPureSire && selectedTrackSubpage === 'pregnancy') {
      selectedTrackSubpage = 'overview';
    }
    renderStatusPanel(ctx);
    setView('track-char');
  });
  head.querySelector('[data-full-state-all]')?.addEventListener('click', () => {
    fullStateFocused = false;
    renderFullStatePage(ctx);
  });
  list.appendChild(head);
}

/** 把变量页里有标题的区块改成可折叠（预设收起，展开过的记着）；区块本身不换掉，绑在上面的事件照旧 */
function collapseFullStateSections(root) {
  if (!root) return;
  root.querySelectorAll('#bs-bt-full-state-debug-panel .bs-bt-track-section, #bs-bt-full-state-appearance .bs-bt-track-section').forEach((section) => {
    if (section.tagName === 'DETAILS' || section.querySelector(':scope > details.bs-bt-full-state-fold')) return;
    const title = section.querySelector(':scope > .bs-bt-track-section-title');
    if (!title) return;
    const key = title.textContent.trim();
    const details = document.createElement('details');
    details.className = 'bs-bt-full-state-fold';
    details.open = fullStateOpenSections.has(key);
    const summary = document.createElement('summary');
    summary.className = 'bs-bt-track-section-title';
    summary.innerHTML = title.innerHTML;
    title.remove();
    details.appendChild(summary);
    while (section.firstChild) details.appendChild(section.firstChild);
    section.appendChild(details);
    details.addEventListener('toggle', () => {
      if (details.open) fullStateOpenSections.add(key);
      else fullStateOpenSections.delete(key);
    });
  });
}

function updateClock(settings) {
  const timeEl = document.getElementById('bs-bt-time');
  if (!timeEl) return;
  const ctx = getContextSafe();
  if (!ctx) return;
  const currentSettings = settings || getSettings(ctx);
  const chatState = getChatState(ctx, currentSettings);
  const totalMins = Math.max(0, Number(chatState?.minutesPassed) || 0);
  // 日历页开着时跟着时间与状态重画
  if (document.getElementById(PANEL_ID)?.dataset.view === 'story-calendar') renderStoryCalendarPage(ctx);
  // 对话历法（1.5.2）：有历法就显示故事日期，滑鼠提示是经过的时间
  const calendar = getActiveCalendar();
  timeEl.title = '';
  if (calendar) {
    const date = dateAt(calendar, totalMins);
    timeEl.textContent = calendar.mode === 'custom' ? `${date.monthName}${date.day}日` : `${date.month}/${date.day}`;
    timeEl.title = `${formatCalendarDate(calendar, date, { withTime: true, withWeekday: true })}（故事第 ${Math.floor(totalMins / 1440) + 1} 天）`;
    return;
  }

  let days = Math.floor(totalMins / 1440);
  const hrs = Math.floor((totalMins % 1440) / 60);
  const mins = Math.floor(totalMins % 60);

  if (days >= 365) {
    const y = Math.floor(days / 365);
    days = days % 365;
    const m = Math.floor(days / 30);
    timeEl.textContent = m > 0 ? `${y}年${m}月` : `${y}年`;
  } else if (days >= 30) {
    const m = Math.floor(days / 30);
    days = days % 30;
    timeEl.textContent = days > 0 ? `${m}个月${days}天` : `${m}个月`;
  } else if (days > 0) {
    timeEl.textContent = `第 ${days + 1} 天`;
  } else if (hrs > 0) {
    timeEl.textContent = `${hrs} 小时`;
  } else if (mins > 0) {
    timeEl.textContent = `${mins} 分钟`;
  } else {
    timeEl.textContent = '【初始】';
  }
}

/**
 * iPhone 主题的可自订字体。只给整组字体堆叠，不让使用者直接填 font-family——
 * 填错会整个面板掉回预设字体，而且中文字型必须留 fallback 才不会缺字。
 */
const IPHONE_FONT_STACKS = {
  system: "-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'PingFang TC', 'Microsoft JhengHei', 'Noto Sans TC', system-ui, sans-serif",
  rounded: "'SF Pro Rounded', 'Nunito', 'Quicksand', 'PingFang TC', 'Microsoft JhengHei', system-ui, sans-serif",
  serif: "'Noto Serif TC', 'Songti TC', 'Source Han Serif TC', Georgia, serif",
  mono: "'SF Mono', 'JetBrains Mono', 'Cascadia Code', Consolas, 'Noto Sans Mono CJK TC', monospace",
  hand: "'LXGW WenKai TC', 'Klee One', 'Yuanti TC', cursive",
};

function normalizeHexColor(value, fallback) {
  const text = String(value || '').trim();
  return /^#[0-9a-f]{6}$/i.test(text) ? text.toLowerCase() : fallback;
}

const normalizeIphoneAccent = (value) => normalizeHexColor(value, '#0a84ff');
const normalizeIphoneCase = (value) => normalizeHexColor(value, '#c8c2b8');

/**
 * 三个挂载点（面板／浮球／族谱视窗）各自独立，所以自订值写在 documentElement 上，
 * 靠继承一次覆盖到底，不必每个节点各设一遍。非 iphone 主题会清掉，避免残留。
 */
function applyIphoneCustomization(settings) {
  const root = document.documentElement;
  if (!root) return;
  if (String(settings?.theme || '') !== 'iphone') {
    root.removeAttribute('data-bsbt-iphone-base');
    root.style.removeProperty('--bsbt-user-accent');
    root.style.removeProperty('--bsbt-user-case');
    root.style.removeProperty('--bsbt-user-font');
    return;
  }
  root.dataset.bsbtIphoneBase = String(settings?.iphoneBase || 'light') === 'dark' ? 'dark' : 'light';
  root.style.setProperty('--bsbt-user-accent', normalizeIphoneAccent(settings?.iphoneAccent));
  root.style.setProperty('--bsbt-user-case', normalizeIphoneCase(settings?.iphoneCase));
  const fontKey = String(settings?.iphoneFont || 'system');
  root.style.setProperty('--bsbt-user-font', IPHONE_FONT_STACKS[fontKey] || IPHONE_FONT_STACKS.system);
}

// 背光（1.6.7）：单色液晶主题可换背光颜色，第一个是预设。值写在 documentElement 上，三个挂载点一起继承（同 iphone 的做法）
const THEME_BACKLIGHTS = Object.freeze({
  retro: Object.freeze(['green', 'blue', 'amber']),
  wasteland: Object.freeze(['green', 'amber', 'white']),
});
// 废土是发光屏，叫「磷光」；其余叫「背光」
const THEME_BACKLIGHT_TITLES = Object.freeze({ wasteland: '磷光' });

function getThemeBacklight(settings) {
  const theme = String(settings?.theme || '');
  const options = THEME_BACKLIGHTS[theme];
  if (!options) return '';
  const value = String(settings?.themeBacklight?.[theme] || '');
  return options.includes(value) ? value : options[0];
}

function applyThemeBacklight(settings) {
  const root = document.documentElement;
  if (!root) return;
  const value = getThemeBacklight(settings);
  if (value) root.dataset.bsbtBacklight = value;
  else root.removeAttribute('data-bsbt-backlight');
  const panel = document.getElementById('bs-bt-backlight-panel');
  if (panel) panel.hidden = !value;
  const title = document.getElementById('bs-bt-backlight-title');
  if (title) title.textContent = THEME_BACKLIGHT_TITLES[String(settings?.theme || '')] || '背光';
  const options = THEME_BACKLIGHTS[String(settings?.theme || '')] || [];
  document.querySelectorAll('#bs-biotracker-settings [data-backlight-option]').forEach((node) => {
    node.hidden = !options.includes(node.dataset.backlightOption);
    node.classList.toggle('is-active', node.dataset.backlightOption === value);
  });
}

function syncIphonePanel(settings) {
  const panel = document.getElementById('bs-bt-iphone-panel');
  if (!panel) return;
  const isIphone = String(settings?.theme || '') === 'iphone';
  panel.hidden = !isIphone;
  if (!isIphone) return;
  const base = String(settings?.iphoneBase || 'light') === 'dark' ? 'dark' : 'light';
  document.querySelectorAll('#bs-biotracker-settings [data-iphone-base-option]').forEach((node) => {
    node.classList.toggle('is-active', String(node.dataset.iphoneBaseOption) === base);
  });
  const accent = normalizeIphoneAccent(settings?.iphoneAccent);
  document.querySelectorAll('#bs-biotracker-settings [data-iphone-accent-option]').forEach((node) => {
    node.classList.toggle('is-active', String(node.dataset.iphoneAccentOption).toLowerCase() === accent);
  });
  const accentInput = document.getElementById('bs-bt-iphone-accent');
  if (accentInput) accentInput.value = accent;
  const caseColor = normalizeIphoneCase(settings?.iphoneCase);
  document.querySelectorAll('#bs-biotracker-settings [data-iphone-case-option]').forEach((node) => {
    node.classList.toggle('is-active', String(node.dataset.iphoneCaseOption).toLowerCase() === caseColor);
  });
  const caseInput = document.getElementById('bs-bt-iphone-case');
  if (caseInput) caseInput.value = caseColor;
  const fontSelect = document.getElementById('bs-bt-iphone-font');
  if (fontSelect) fontSelect.value = IPHONE_FONT_STACKS[String(settings?.iphoneFont || '')] ? String(settings.iphoneFont) : 'system';
}

function getSphereSize(settings) {
  const size = String(settings?.sphereSize || '').trim();
  return ['small', 'standard', 'large'].includes(size) ? size : 'standard';
}

/** 常驻悬浮球：面板没开时把悬浮球摆回上次的位置并显示 */
function showFloatingSphereIfAlways(ctx) {
  const settings = getSettings(ctx);
  const sphere = document.getElementById('bs-bt-floating-sphere');
  const modal = document.getElementById(MODAL_ID);
  if (!sphere || settings.sphereAlways === false || modal?.classList.contains('is-open')) return;
  // 先显示再定位：隐藏时量不到宽度，夹进视窗会算错
  sphere.style.display = 'flex';
  restoreFloatingSpherePositionForElement(sphere);
}

function syncStaticMotionClass(animated) {
  const isStatic = !animated;
  document.getElementById(PANEL_ID)?.classList.toggle('bs-bt-static-motion', isStatic);
  document.getElementById('bs-bt-floating-sphere')?.classList.toggle('bs-bt-static-motion', isStatic);
}

function applyTheme(settings) {
  const root = document.getElementById(PANEL_ID);
  const sphere = document.getElementById('bs-bt-floating-sphere');
  if (!root) return;
  syncStaticMotionClass(settings?.wombAnimation !== false);
  for (const key of Object.keys(THEME_CONFIG)) {
    root.classList.remove(`theme-${key}`);
    if (sphere) sphere.classList.remove(`theme-${key}`);
  }
  root.classList.add(`theme-${settings.theme}`);
  if (sphere) sphere.classList.add(`theme-${settings.theme}`);
  const sphereSize = getSphereSize(settings);
  if (sphere) {
    sphere.classList.remove('sphere-small', 'sphere-standard', 'sphere-large');
    sphere.classList.add(`sphere-${sphereSize}`);
  }
  document.querySelectorAll('#bs-biotracker-settings [data-sphere-size-option]').forEach((node) => {
    node.classList.toggle('is-active', String(node.dataset.sphereSizeOption || 'standard') === sphereSize);
  });
  const sphereAlways = document.getElementById('bs-bt-sphere-always');
  if (sphereAlways) sphereAlways.checked = settings.sphereAlways !== false;
  root.classList.remove('size-phone', 'size-tablet', 'font-compact', 'font-standard', 'font-large');
  const deviceSize = String(settings.deviceSize || 'phone').trim() === 'tablet' ? 'tablet' : 'phone';
  const fontSize = ['compact', 'standard', 'large'].includes(String(settings.fontSize || '').trim()) ? String(settings.fontSize).trim() : 'standard';
  root.classList.add(`size-${deviceSize}`);
  root.classList.add(`font-${fontSize}`);
  document.querySelectorAll('#bs-biotracker-settings [data-device-size-option]').forEach((node) => {
    node.classList.toggle('is-active', String(node.dataset.deviceSizeOption || 'phone') === deviceSize);
  });
  document.querySelectorAll('#bs-biotracker-settings [data-font-size-option]').forEach((node) => {
    node.classList.toggle('is-active', String(node.dataset.fontSizeOption || 'standard') === fontSize);
  });
  applyIphoneCustomization(settings);
  syncIphonePanel(settings);
  applyThemeBacklight(settings);
  const brand = document.getElementById('bs-bt-brand');
  if (brand) brand.textContent = 'Bastneth';
  updateBatteryIndicator(settings);
  updateSignalIndicator(settings);
  updateClock();
}

/** 讯号格已经替哪一笔失败自动开过日志 */
let signalLogShownId = 0;

/** 最近一笔失败的 API 调用（日志只在这个分页的记忆体里，重新整理后就没有） */
function getLatestFailedApiLogId() {
  return getApiLogCalls().find((call) => call.status === 'error')?.id || 0;
}

/**
 * 讯号格（1.5.4）：没填好 API 打叉闪烁；还没发过请求三格；最近一次请求成功满格、失败一格。
 * 「跟随酒馆设定」不必填网址与模型，照请求结果。点它进 SYSTEM。
 */
function updateSignalIndicator(settings = getSettings(getContextSafe())) {
  const button = document.getElementById('bs-bt-system-button');
  if (!button) return;
  const followHost = String(settings?.apiFormat || '') === 'follow_host';
  const configured = followHost || (String(settings?.apiUrl || '').trim() && String(settings?.model || '').trim());
  const signal = getConnectionSignal();
  const state = !configured ? 'none' : signal.state;
  const text = state === 'none'
    ? '还没设定 API：点这里到 SYSTEM 填写'
    : state === 'ok'
      ? '连线正常（最近一次请求成功）'
      : state === 'fail'
        ? `最近一次请求失败${signal.message ? `：${signal.message}` : ''}${getLatestFailedApiLogId() && getLatestFailedApiLogId() !== signalLogShownId ? '（点这里看 API 日志）' : '（点这里到 SYSTEM）'}`
        : '已设定 API，还没发过请求';
  button.dataset.signal = state;
  button.title = `SYSTEM · ${text}`;
  button.setAttribute('aria-label', `SYSTEM，${text}`);
}

function setView(view) {
  const root = document.getElementById(PANEL_ID);
  if (!root) return;
  const requestedView = view === 'time-lapse' ? 'story-calendar' : view === 'track-sire' ? 'track-char' : view;
  const normalizedView = (requestedView === 'wardrobe' && !extensionSystems.wardrobe) || (requestedView === 'skill-catalog' && !extensionSystems.skill)
    ? 'home'
    : requestedView;
  const next = ['home', 'help', 'theme', 'system', 'register', 'worldbook-filter', 'track-list', 'track-char', 'full-state', 'story-calendar', 'race-encyclopedia', 'tracker-preset', 'wardrobe', 'skill-catalog', 'edit-gate'].includes(normalizedView) ? normalizedView : 'home';
  if (root.dataset.view !== next && racePaletteState.isOpen) {
    closeRacePalettePopover();
    refreshRegisterRacePalette();
  }
  // 族谱盖在萤幕上：换页（含实体按键回首页）时收起，免得盖住新页面
  if (root.dataset.view !== next) closeLineageWindow();
  root.dataset.view = next;
  try {
    globalThis.localStorage?.setItem(LAST_VIEW_STORAGE_KEY, next);
  } catch {}
  document.querySelectorAll('#bs-biotracker-settings .bs-bt-view').forEach((node) => node.classList.toggle('is-active', node.dataset.view === next));
  if (next === 'track-char') {
    const content = document.getElementById('bs-bt-track-content');
    const timeline = content?.querySelector('.bs-bt-cognition-timeline[data-cognition-restore-pending]');
    if (timeline) restoreCognitionTimeline(content, timeline.dataset.cognitionOwner);
    if (selectedTrackSubpage === 'pregnancy') revealWombOnEntry();
  }
  if (next === 'help') {
    const viewport = document.getElementById('bs-bt-viewport');
    if (viewport) viewport.scrollTop = 0;
  }
  const title = document.getElementById('bs-bt-title');
  if (title) title.textContent = next === 'help' ? 'HELP' : next === 'theme' ? 'THEME' : next === 'system' ? 'SYSTEM' : next === 'register' ? 'REGISTRY' : next === 'worldbook-filter' ? 'WORLDBOOK' : next === 'track-list' ? 'TRACK LIST' : next === 'track-char' ? 'TRACK CHAR' : next === 'track-sire' ? 'TRACK SIRE' : next === 'full-state' ? 'FULL STATE' : next === 'story-calendar' ? 'CALENDAR' : next === 'race-encyclopedia' ? 'RACE DATA' : next === 'tracker-preset' ? 'PRESET' : next === 'wardrobe' ? 'WARDROBE' : next === 'skill-catalog' ? 'SKILLS' : next === 'edit-gate' ? 'EDIT CHECK' : 'HOME';
}

/** 追踪页的修改后重追判断：勾上才显示设置入口；重追判断页与系统页的状态行提示决策接口填好没有 */
function renderEditGateStatus(settings) {
  const entry = document.getElementById('bs-bt-edit-gate-entry');
  const disabled = settings.retrackOnEdit === false || settings.trackSkipLatest === true;
  const gate = document.getElementById('bs-bt-edit-gate-enabled');
  if (gate) gate.disabled = disabled;
  if (entry) entry.hidden = disabled || settings.editGateEnabled !== true;
  const source = settings.editGateSource || 'systemone';
  for (const name of ['systemone', 'gemini', 'openai-decisions', 'openai', 'tracker']) {
    const fields = document.getElementById('bs-bt-edit-' + name);
    if (fields) fields.hidden = source !== name;
  }
  let problem = ['tracker', 'gemini', 'openai-decisions'].includes(source) ? '' : describeEditGateUrlProblem(source === 'openai' ? settings.editChatUrl : settings.editGateApiUrl);
  if (!problem && !disabled && settings.editGateEnabled && !isEditGateConfigured(settings)) {
    problem = '所选决策来源尚未设好，判断不了时会照常重新追踪。';
  }
  // 重追判断页与系统页的决策接口区各有一行状态，内容相同
  for (const id of ['bs-bt-edit-gate-status', 'bs-bt-decision-api-status']) {
    const node = document.getElementById(id);
    if (!node) continue;
    node.dataset.kind = problem ? 'error' : '';
    node.textContent = problem;
    node.hidden = !problem;
  }
}

function getLastPagerView() {
  try {
    const value = String(globalThis.localStorage?.getItem(LAST_VIEW_STORAGE_KEY) || '').trim();
    if (value === 'time-lapse') return 'story-calendar';
    if (value === 'track-sire') return 'track-char';
    if (['home', 'help', 'theme', 'system', 'register', 'worldbook-filter', 'track-list', 'track-char', 'full-state', 'story-calendar', 'race-encyclopedia', 'tracker-preset', 'wardrobe', 'skill-catalog', 'edit-gate'].includes(value)) {
      return value;
    }
  } catch {}
  return 'home';
}

function updateApiEndpointPreview() {
  try {
    const baseInput = document.getElementById('bs-bt-api-url');
    const formatInput = document.getElementById('bs-bt-api-format');
    const modelInput = document.getElementById('bs-bt-model');
    const keyInput = document.getElementById('bs-bt-api-key');
    const previewCode = document.getElementById('bs-bt-api-endpoint-preview-code');
    if (!previewCode) return;
    const fmt = normalizeApiFormat(formatInput?.value);
    if (fmt === 'follow_host') {
      // 跟随酒馆设定：没有自己的端点，直接说清楚借的是哪条连接
      const hostConnection = describeHostChatConnection();
      const parts = [hostConnection.sourceLabel || '酒馆主聊天'];
      if (hostConnection.model) parts.push(hostConnection.model);
      previewCode.textContent = `跟随酒馆设定：${parts.join(' / ')}`;
      return;
    }
    const rawBase = normalizeApiBaseUrl(baseInput?.value);
    // Google AI Studio：Base URL 留空就是官方主机（与 api.js getApiBase 的补默认一致）
    const base = rawBase || (fmt === 'gemini_generate_content' ? GOOGLE_AI_STUDIO_BASE_URL : '');
    // Gemini 原生格式的模型在路径里：还没填模型时给个占位符，免得预览看起来缺一段
    const previewModel = String(modelInput?.value || '').trim() || '<模型>';
    previewCode.textContent = redactApiUrl(getApiUrlForFormat(base || '<Base URL>', fmt, {
      model: previewModel,
      apiKey: String(keyInput?.value || '').trim(),
    }));
  } catch {}
}

/** 温度数字框跟随档位：非手动档禁用并清空；omit 档占位符显示 N/A，其余显示 default。 */
function syncTemperatureInput() {
  const modeNode = document.getElementById('bs-bt-temperature-mode');
  const inputNode = document.getElementById('bs-bt-temperature');
  if (!modeNode || !inputNode) return;
  const mode = normalizeTemperatureMode(modeNode.value);
  const isManual = mode === 'manual';
  inputNode.disabled = !isManual;
  if (!isManual) inputNode.value = '';
  inputNode.placeholder = mode === 'omit' ? 'N/A' : 'default';
}

function applySettingsToForm(ctx) {
  const settings = getSettings(ctx);
  syncRacePhysiologyOverrides(settings);
  const setValue = (id, value) => {
    const node = document.getElementById(id);
    if (!node) return;
    if (node.type === 'checkbox') node.checked = Boolean(value);
    else node.value = value ?? '';
  };
  setValue('bs-bt-enabled', settings.enabled);
  setValue('bs-bt-auto-track', settings.autoTrackEnabled !== false);
  setValue('bs-bt-time-flow', settings.timeFlowEnabled !== false);
  setValue('bs-bt-retrack-edit', settings.retrackOnEdit !== false);
  setValue('bs-bt-edit-source', settings.editGateSource || 'systemone');
  setValue('bs-bt-edit-gemini-key', settings.editGeminiKey || '');
  setValue('bs-bt-edit-gemini-model', settings.editGeminiModel || '');
  setValue('bs-bt-edit-openai-decisions-key', settings.editOpenAIDecisionsKey || '');
  setValue('bs-bt-edit-openai-decisions-model', settings.editOpenAIDecisionsModel || '');
  setValue('bs-bt-edit-chat-url', settings.editChatUrl || '');
  setValue('bs-bt-edit-chat-key', settings.editChatKey || '');
  setValue('bs-bt-edit-chat-model', settings.editChatModel || '');
  setValue('bs-bt-edit-gate-enabled', settings.editGateEnabled === true);
  setValue('bs-bt-track-skip-latest', settings.trackSkipLatest === true);
  setValue('bs-bt-edit-gate-url', settings.editGateApiUrl || '');
  setValue('bs-bt-edit-gate-key', settings.editGateApiKey || '');
  setValue('bs-bt-edit-gate-model', settings.editGateModel || '');
  setValue('bs-bt-edit-gate-keep-floors', normalizeEditGateKeepFloors(settings.editGateKeepFloors));
  setValue('bs-bt-edit-gate-threshold', normalizeEditGateThresholdPercent(settings.editGateThresholdPercent));
  renderEditGateStatus(settings);
  setValue('bs-bt-tracker-preset-list', settings.useStPresetForAsync ? CURRENT_PRESET_OPTION_VALUE : (settings.trackerPresetName || NO_PRESET_OPTION_VALUE));
  setValue('bs-bt-api-url', settings.apiUrl);
  setValue('bs-bt-api-format', normalizeApiFormat(settings.apiFormat));
  setValue('bs-bt-host-fallback', settings.hostFallbackEnabled === true);
  setValue('bs-bt-api-key', settings.apiKey);
  renderApiProfileSelect(settings);
  setValue('bs-bt-model', settings.model);
  setValue('bs-bt-temperature', resolveUserTemperature(settings) ?? '');
  setValue('bs-bt-temperature-mode', normalizeTemperatureMode(settings.temperatureMode));
  syncTemperatureInput();
  setValue('bs-bt-reasoning-effort', normalizeReasoningEffort(settings.reasoningEffort));
  setValue('bs-bt-reply-format', normalizeReplyFormat(settings.replyFormat, settings));
  updateApiEndpointPreview();
  setValue('bs-bt-poll-ms', settings.pollMs);
  setValue('bs-bt-auto-track-every', normalizeAutoTrackEveryReplies(settings.autoTrackEveryReplies));
  setValue('bs-bt-api-timeout-sec', Math.round((Number(settings.apiTimeoutMs) || 0) / 1000));
  setValue('bs-bt-context-size', settings.contextSize);
  setValue('bs-bt-mainflow-copy-char-limit', normalizeMainflowCopyCharLimit(settings.mainflowCopyCharLimit));
  setValue('bs-bt-tracker-token-budget', settings.trackerTokenBudget);
  setValue('bs-bt-luker-multi-agent-manual-only', settings.lukerMultiAgentManualOnly);
  setValue('bs-bt-womb-animation', settings.wombAnimation !== false);
  setValue('bs-bt-genital-detail', settings.genitalDetail === true);
  setValue('bs-bt-narrative-perspective', normalizeNarrativePerspective(settings.narrativePerspective));
  setValue('bs-bt-narrative-density', normalizeNarrativeDensity(settings.narrativeDensity));
  setValue('bs-bt-narrative-style', normalizeNarrativeStyle(settings.narrativeStyle));
  setValue('bs-bt-belly-closeup', settings.bellyCloseup !== false);
  setValue('bs-bt-keep-original-colors', settings.keepOriginalColors === true);
  setValue('bs-bt-couvade-enabled', settings.couvadeEnabled !== false);
  bellyCloseupEnabled = settings.bellyCloseup !== false;
  setValue('bs-bt-wardrobe-system-enabled', isWardrobeSystemEnabled(settings));
  setValue('bs-bt-pseudo-pregnancy-enabled', settings.pseudoPregnancyEnabled !== false);
  setValue('bs-bt-prolapse-enabled', settings.prolapseEnabled !== false);
  setValue('bs-bt-anal-prolapse-enabled', settings.analProlapseEnabled !== false);
  setValue('bs-bt-skill-system-enabled', isSkillSystemEnabled(settings));
  applyExtensionSystemVisibility(settings);
  setValue('bs-bt-diary-recent-limit', settings.diaryRecentLimit);
  renderRecordLimitControls(settings);
  setValue('bs-bt-targets', settings.targetNames);
  setValue('bs-bt-tracker-worldbook-mode', normalizeWorldbookMode(settings.trackerWorldbookMode));
  setValue('bs-bt-system-prompt', settings.systemPrompt);
  setValue('bs-bt-world-baseline-prompt', settings.worldBaselinePrompt);
  renderReproductiveControls(settings);
  setValue('bs-bt-register-custom-notes', settings.registryCustomNotes);
  setValue('bs-bt-register-skill-prompt', settings.registrySkillPrompt);
  setValue('bs-bt-register-outfit-prompt', settings.registryOutfitPrompt);
  // 预设规则是程式里的模板字串，开头有空行、每行有缩排；编辑框里拿掉
  setValue('bs-bt-registry-normal-description', formatGuideForEditor(settings.registryDescriptionGuides?.normalDescription));
  setValue('bs-bt-registry-pregnant-description', formatGuideForEditor(settings.registryDescriptionGuides?.pregnantDescription));
  setValue('bs-bt-registry-sire-description', formatGuideForEditor(settings.registryDescriptionGuides?.sireDescription));
  setValue('bs-bt-diary-writing-prompt', settings.diaryWritingPrompt);
  setValue('bs-bt-wardrobe-prep-prompt', settings.wardrobePrepPrompt);
  populateModelList(settings);
  setConnectStatus(settings.modelOptions.length > 0 ? `已缓存 ${settings.modelOptions.length} 个模型` : '尚未连接');
  syncRegisterPageOnOpen(ctx);
  syncWorldbookFilterInput(ctx);
  renderWorldbookEntryList(ctx, parseWorldbookExcludeNamesInput(settings.trackerWorldbookExcludeNames));
  renderWorldbookEntryList(ctx, [], { scope: 'global' });
  setWorldbookScopeTab(selectedWorldbookScopeTab);
  applyTheme(settings);
  renderStatusPanel(ctx);
  renderFullStatePage(ctx);
  renderSkillCatalogPage(ctx);
  renderRaceEncyclopediaPage(ctx);
  refreshRegisterRacePalette();
  renderRegisterChildSourceOptions(ctx);
  syncTrackerPresetSelectionUi(ctx);
  setView(getLastPagerView());
}

const trackerDeps = { renderStatusPanel, updateClock };

function getWorldbookFilterSnapshot(ctx) {
  const settings = getSettings(ctx);
  const mode = normalizeWorldbookMode(settings.trackerWorldbookMode);
  const names = mode === 'allowlist_all'
    ? settings.trackerWorldbookIncludeNames
    : settings.trackerWorldbookExcludeNames;
  const globalNames = mode === 'allowlist_all'
    ? settings.trackerGlobalWorldbookIncludeNames
    : settings.trackerGlobalWorldbookExcludeNames;
  return `${mode}\n${String(names || '').trim()}\n---global---\n${String(globalNames || '').trim()}`;
}

function persistWorldbookFilterIfChanged(ctx, beforeSnapshot) {
  if (getWorldbookFilterSnapshot(ctx) === beforeSnapshot) return;
  saveSettings(ctx);
  updateMainFlowPrompt(ctx);
  resetPoller(ctx, trackerDeps);
}

async function refreshWorldbookFilterPage(ctx) {
  const beforeSnapshot = getWorldbookFilterSnapshot(ctx);
  try {
    const result = await inspectCurrentCharacterWorldbook(ctx);
    applyWorldbookFilterSelection(ctx, result.foundEntries);
    applyGlobalWorldbookFilterSelection(ctx, result.globalEntries);
    persistWorldbookFilterIfChanged(ctx, beforeSnapshot);
  } catch (error) {
    applyWorldbookFilterSelection(ctx, []);
    applyGlobalWorldbookFilterSelection(ctx, []);
    throw error;
  }
}

let cachedPresetManager = null;
let cachedPresetData = null;
const cachedPresetPromptMap = new Map();
const cachedPresetDetailsMap = new Map();
let cachedActivePresetName = '';
const CURRENT_PRESET_OPTION_VALUE = '__bsbt_current_preset__';
const NO_PRESET_OPTION_VALUE = '__bsbt_no_preset__';

function normalizeTrackerPresetSelectionValue(name) {
  const next = String(name || '').trim();
  return next === NO_PRESET_OPTION_VALUE || next === CURRENT_PRESET_OPTION_VALUE ? '' : next;
}

function syncTrackerPresetSelectionUi(ctx) {
  const select = document.getElementById('bs-bt-tracker-preset-list');
  if (!(select instanceof HTMLSelectElement)) return;
  select.disabled = false;
  select.title = '';
}

async function refreshTrackerPresetPage(ctx) {
  const select = document.getElementById('bs-bt-tracker-preset-list');
  if (!select) return;
  const settings = getSettings(ctx);
  const savedName = String(settings.trackerPresetName || '').trim();
  const previousValue = String(select.value || '').trim();
  cachedPresetPromptMap.clear();
  cachedPresetDetailsMap.clear();

  let presetNames = [];
  let activeName = '';

  // 策略 1: bastneth 自訂 API — ST_API.preset.list()
  try {
    {
      const result = await listHostPresets();
      if (Array.isArray(result?.presets)) {
        result.presets.forEach((preset) => {
          const name = String(preset?.name || '').trim();
          if (!name) return;
          cachedPresetDetailsMap.set(name, preset);
          if (Array.isArray(preset?.prompts) && preset.prompts.length > 0) {
            cachedPresetPromptMap.set(name, preset.prompts);
          }
        });
        presetNames = result.presets.map((p) => String(p?.name || '').trim()).filter(Boolean);
        activeName = String(result?.active || '').trim();
      }
    }
  } catch {}

  // 策略 2: SillyTavern PresetManager
  try {
    try {
      const stCtx = getHostContext();
      const pm = getHostPresetManager(stCtx, 'openai');
      if (pm) {
        cachedPresetManager = pm;
        // getAllPresets() 返回 select 中選項文字陣列
        if (typeof pm.getAllPresets === 'function') {
          const names = pm.getAllPresets();
          if (Array.isArray(names) && names.length > 0) {
            presetNames = names.map((n) => String(n || '').trim()).filter(Boolean);
          }
        }
        // getPresetList() 返回 { presets, preset_names, settings }
        if (typeof pm.getPresetList === 'function') {
          const data = pm.getPresetList();
          cachedPresetData = data;
          if (presetNames.length === 0) {
            if (data?.preset_names && typeof data.preset_names === 'object') {
              presetNames = Object.keys(data.preset_names).filter(Boolean);
            } else if (data?.presets && typeof data.presets === 'object') {
              presetNames = Object.keys(data.presets).filter(Boolean);
            }
          }
          if (Array.isArray(presetNames) && typeof pm.getCompletionPresetByName === 'function') {
            presetNames.forEach((name) => {
              try {
                const preset = pm.getCompletionPresetByName(name);
                if (preset && typeof preset === 'object') {
                  cachedPresetDetailsMap.set(name, preset);
                  if (Array.isArray(preset.prompts) && preset.prompts.length > 0) {
                    cachedPresetPromptMap.set(name, preset.prompts);
                  }
                }
              } catch {}
            });
          }
        }
        // 從 oai_settings 獲取 active preset name
        try {
          if (typeof pm.getSelectedPresetName === 'function') {
            activeName = String(pm.getSelectedPresetName() || '').trim();
          }
          const oai = getHostChatCompletionSettings(stCtx);
          if (!activeName && oai?.preset_settings_openai) activeName = String(oai.preset_settings_openai).trim();
        } catch {}
      }
    } catch {}
  } catch {}

  // 策略 3: 至少保留使用者目前存的 trackerPresetName
  if (presetNames.length === 0 && savedName) {
    presetNames = [savedName];
  }
  cachedActivePresetName = activeName;

  // 填充 dropdown
  select.innerHTML = `<option value="${CURRENT_PRESET_OPTION_VALUE}">跟随 ST 当前预设</option><option value="${NO_PRESET_OPTION_VALUE}">裸请求（不套用预设）</option>`;
  presetNames.forEach((name) => {
    const option = document.createElement('option');
    option.value = name;
    option.textContent = name + (name === activeName ? ' (当前)' : '');
    select.appendChild(option);
  });

  if (presetNames.length === 0 && !savedName && !settings.useStPresetForAsync) {
    const opt = document.createElement('option');
    opt.value = NO_PRESET_OPTION_VALUE;
    opt.disabled = true;
    opt.textContent = '未找到任何 ST 预设，请检查 ST 是否已配置预设';
    select.appendChild(opt);
  }

  const preferredSelectedValue = previousValue && previousValue !== NO_PRESET_OPTION_VALUE
    ? previousValue
    : '';
  const uiSelectedValue = preferredSelectedValue || (settings.useStPresetForAsync
    ? CURRENT_PRESET_OPTION_VALUE
    : (savedName || NO_PRESET_OPTION_VALUE));
  select.value = Array.from(select.options).some((option) => option.value === uiSelectedValue)
    ? uiSelectedValue
    : NO_PRESET_OPTION_VALUE;
  syncTrackerPresetSelectionUi(ctx);

  // 渲染 prompt toggle 列表
  const targetPresetName = settings.useStPresetForAsync
    ? resolveTrackerPresetName(CURRENT_PRESET_OPTION_VALUE, true)
    : resolveTrackerPresetName(select.value || savedName, false);
  await renderPromptToggles(ctx, targetPresetName);
}

function resolveTrackerPresetName(name, fallbackToActive = true) {
  const raw = String(name || '').trim();
  if (raw === CURRENT_PRESET_OPTION_VALUE) {
    return String(cachedActivePresetName || '').trim();
  }
  if (raw === NO_PRESET_OPTION_VALUE) {
    return '';
  }
  const next = normalizeTrackerPresetSelectionValue(raw);
  if (next) return next;
  return fallbackToActive ? String(cachedActivePresetName || '').trim() : '';
}

function getTrackerPromptOverrideMap(settings, presetName) {
  const allOverrides = settings?.trackerPromptToggleOverrides;
  if (!allOverrides || typeof allOverrides !== 'object') return {};
  const presetOverrides = allOverrides[presetName];
  return presetOverrides && typeof presetOverrides === 'object' ? presetOverrides : {};
}

function getPromptOrderEntriesFromSettings(settings, stCtx = null) {
  const direct = Array.isArray(settings?.prompt_order) ? settings.prompt_order : null;
  if (direct) return direct;
  const chatCompletionSettings = getHostChatCompletionSettings(stCtx);
  const runtime = Array.isArray(chatCompletionSettings?.prompt_order) ? chatCompletionSettings.prompt_order : null;
  return runtime || [];
}

function pickPromptOrderList(promptOrderEntries, stCtx = null) {
  if (!Array.isArray(promptOrderEntries) || promptOrderEntries.length === 0) return [];
  const groupId = stCtx?.groupId;
  const characterId = stCtx?.characterId;
  const candidates = [
    promptOrderEntries.find((entry) => String(entry?.character_id) === String(groupId) && Array.isArray(entry?.order)),
    promptOrderEntries.find((entry) => String(entry?.character_id) === String(characterId) && Array.isArray(entry?.order)),
    promptOrderEntries.find((entry) => Array.isArray(entry?.order) && entry.order.length > 0),
  ];
  return candidates.find(Boolean)?.order || [];
}

function normalizePromptListForDisplay(prompts, presetName) {
  const list = Array.isArray(prompts)
    ? prompts.filter((prompt) => prompt && typeof prompt === 'object' && prompt.identifier)
    : [];
  const stCtx = getHostContext();
  const isActivePreset = presetName && presetName === String(cachedActivePresetName || '').trim();
  const promptOrderEntries = isActivePreset
    ? pickPromptOrderList(getPromptOrderEntriesFromSettings(cachedPresetData?.settings, stCtx), stCtx)
    : [];

  if (!Array.isArray(promptOrderEntries) || promptOrderEntries.length === 0) {
    return list.map((prompt) => ({
      ...prompt,
      _sourceEnabled: prompt.enabled !== false,
    }));
  }

  const byId = new Map(list.map((prompt) => [prompt.identifier, prompt]));
  const ordered = promptOrderEntries
    .map((entry) => {
      const prompt = byId.get(entry?.identifier);
      if (!prompt) return null;
      return {
        ...prompt,
        _sourceEnabled: entry?.enabled !== false,
      };
    })
    .filter(Boolean);
  return ordered;
}

function getPromptTypeGlyph(prompt) {
  const isMarkerPrompt = !!prompt?.marker && Number(prompt?.injection_position) !== 1;
  const isImportantPrompt = !prompt?.marker && !!prompt?.system_prompt && Number(prompt?.injection_position) !== 1 && !!prompt?.forbid_overrides;
  const isSystemPrompt = !prompt?.marker && !!prompt?.system_prompt && Number(prompt?.injection_position) !== 1 && !prompt?.forbid_overrides;
  const isInjectionPrompt = Number(prompt?.injection_position) === 1;
  if (isMarkerPrompt) return '•';
  if (isImportantPrompt) return '★';
  if (isSystemPrompt) return '■';
  if (isInjectionPrompt) return '↳';
  return '✶';
}

function extractVisibleText(node) {
  if (!node) return '';
  const clone = node.cloneNode(true);
  clone.querySelectorAll('input, button, select, textarea, svg, img, i').forEach((child) => child.remove());
  return String(clone.textContent || '')
    .replace(/\s+/g, ' ')
    .trim();
}

function getAccessibleDocuments() {
  const docs = [document];
  try {
    if (globalThis.parent?.document && globalThis.parent.document !== document) docs.push(globalThis.parent.document);
  } catch {}
  try {
    if (globalThis.top?.document && !docs.includes(globalThis.top.document)) docs.push(globalThis.top.document);
  } catch {}
  return docs;
}

function getToggleState(node) {
  if (!node || !(node instanceof HTMLElement)) return null;
  if (node.matches('input[type="checkbox"]')) return !!node.checked;
  const ariaChecked = node.getAttribute('aria-checked');
  if (ariaChecked === 'true') return true;
  if (ariaChecked === 'false') return false;
  if (node.getAttribute('data-value') === 'true') return true;
  if (node.getAttribute('data-value') === 'false') return false;
  return null;
}

function collectToggleNodes(root) {
  return Array.from(root.querySelectorAll([
    'input[type="checkbox"]',
    '[role="switch"]',
    '[role="checkbox"]',
    '[aria-checked]',
    '.toggle-control',
    '.menu_toggle',
    '.checkbox',
  ].join(', ')));
}

function findPromptListScopes(doc) {
  const nodes = Array.from(doc.querySelectorAll('div, section, form'));
  return nodes.filter((node) => {
    if (!(node instanceof HTMLElement)) return false;
    const text = String(node.textContent || '');
    if (!/名称|name/i.test(text) || !/token/i.test(text)) return false;
    const toggleCount = collectToggleNodes(node).length;
    return toggleCount >= 3 && toggleCount <= 80;
  }).sort((a, b) => a.textContent.length - b.textContent.length);
}

function isPromptListRow(row) {
  if (!(row instanceof HTMLElement)) return false;
  const text = extractVisibleText(row);
  if (!text || text.length < 2 || text.length > 120) return false;
  if (/刷新预设列表|跟随 ST 当前预设|裸请求|Tracker 专用预设|总 Token 数量/.test(text)) return false;
  const toggleCount = collectToggleNodes(row).length;
  if (toggleCount !== 1) return false;
  const actionButtons = row.querySelectorAll('button, [role="button"]');
  return actionButtons.length >= 2;
}

function scrapePromptManagerDomBlocks() {
  const rows = [];
  const seen = new Set();
  const docs = getAccessibleDocuments();
  let debugCounts = [];

  docs.forEach((doc, docIndex) => {
    const scopes = findPromptListScopes(doc);
    debugCounts.push(`doc${docIndex}:scopes=${scopes.length}`);
    scopes.forEach((scope, scopeIndex) => {
      const toggleNodes = collectToggleNodes(scope);
      debugCounts.push(`doc${docIndex}.scope${scopeIndex}:toggles=${toggleNodes.length}`);
      toggleNodes.forEach((toggleNode, index) => {
        const candidates = [
          toggleNode.closest('li'),
          toggleNode.closest('tr'),
          toggleNode.closest('div'),
        ].filter(Boolean);
        const row = candidates.find(isPromptListRow);
        if (!row || seen.has(row)) return;
        seen.add(row);
        const name = extractVisibleText(row);
        const enabled = getToggleState(toggleNode);
        rows.push({
          identifier: `dom-${docIndex}-${scopeIndex}-${index}-${name}`,
          name,
          enabled: enabled !== false,
          source: 'dom',
        });
      });
    });
  });

  const filtered = rows.filter((row) => {
    const text = String(row.name || '');
    return text.length >= 2
      && !/^Token$/i.test(text)
      && !/^名称$/i.test(text)
      && !/刷新预设列表|跟随 ST 当前预设|裸请求|Tracker 专用预设/.test(text);
  });
  filtered._debugSummary = debugCounts.join(' ; ');
  return filtered;
}

async function getPresetPromptList(presetName) {
  const targetPresetName = resolveTrackerPresetName(presetName, false);
  if (!targetPresetName) return [];
  try {
    if (cachedPresetManager && typeof cachedPresetManager.getCompletionPresetByName === 'function') {
      const preset = cachedPresetManager.getCompletionPresetByName(targetPresetName);
      if (preset && typeof preset === 'object') {
        cachedPresetDetailsMap.set(targetPresetName, preset);
        if (Array.isArray(preset.prompts) && preset.prompts.length > 0) {
          cachedPresetPromptMap.set(targetPresetName, preset.prompts);
          return preset.prompts;
        }
      }
    }
    if (cachedPresetDetailsMap.has(targetPresetName)) {
      const prompts = cachedPresetDetailsMap.get(targetPresetName)?.prompts;
      if (Array.isArray(prompts) && prompts.length > 0) {
        cachedPresetPromptMap.set(targetPresetName, prompts);
        return prompts;
      }
    }
    // 從 getPresetList 取得的 presets 物件中撈
    if (cachedPresetData?.presets?.[targetPresetName]?.prompts) {
      return cachedPresetData.presets[targetPresetName].prompts;
    }
    if (cachedPresetPromptMap.has(targetPresetName)) {
      return cachedPresetPromptMap.get(targetPresetName) || [];
    }
    const stCtx = getHostContext();
    const hostPreset = await getHostPreset(targetPresetName, stCtx);
    const prompts = Array.isArray(hostPreset?.prompts) ? hostPreset.prompts : [];
    if (prompts.length > 0) cachedPresetPromptMap.set(targetPresetName, prompts);
    if (prompts.length > 0) return prompts;
  } catch {}
  const domPrompts = scrapePromptManagerDomBlocks();
  if (domPrompts.length > 0) return domPrompts;
  return [];
}

async function renderPromptToggles(ctx, presetName) {
  const container = document.getElementById('bs-bt-prompt-toggles');
  if (!container) return;
  const settings = getSettings(ctx);
  const targetPresetName = settings?.useStPresetForAsync
    ? resolveTrackerPresetName(presetName, true)
    : resolveTrackerPresetName(presetName, false);
  const prompts = normalizePromptListForDisplay(await getPresetPromptList(targetPresetName), targetPresetName);

  if (!targetPresetName || prompts.length === 0) {
    container.style.display = 'none';
    container.innerHTML = '';
    return;
  }

  container.style.display = '';
  const presetOverrides = getTrackerPromptOverrideMap(settings, targetPresetName);
  container.innerHTML = prompts
    .map((p) => {
      const isEnabled = Object.hasOwn(presetOverrides, p.identifier)
        ? !!presetOverrides[p.identifier]
        : p._sourceEnabled !== false;
      const disabledClass = isEnabled ? '' : ' is-disabled';
      const glyph = getPromptTypeGlyph(p);
      return `<div class="bs-bt-prompt-toggle-item${disabledClass}" data-prompt-id="${escapeHtml(p.identifier)}">
        <span class="bs-bt-prompt-toggle-name" title="${escapeHtml(String(p.name || p.identifier || 'Unnamed Prompt'))}">
          <span class="bs-bt-prompt-toggle-glyph">${escapeHtml(glyph)}</span>
          <span>${escapeHtml(String(p.name || p.identifier || 'Unnamed Prompt'))}</span>
        </span>
        <button type="button" class="bs-bt-prompt-toggle-action${isEnabled ? ' is-on' : ''}" data-prompt-id="${escapeHtml(p.identifier)}" aria-pressed="${isEnabled ? 'true' : 'false'}" title="${isEnabled ? 'Disable' : 'Enable'}">
          <span class="bs-bt-prompt-toggle-thumb"></span>
        </button>
      </div>`;
    })
    .join('');

  container.querySelectorAll('.bs-bt-prompt-toggle-action').forEach((button) => {
    button.addEventListener('click', () => {
      const pid = button.dataset.promptId;
      if (!pid) return;
      if (!settings.trackerPromptToggleOverrides || typeof settings.trackerPromptToggleOverrides !== 'object') {
        settings.trackerPromptToggleOverrides = {};
      }
      if (!settings.trackerPromptToggleOverrides[targetPresetName] || typeof settings.trackerPromptToggleOverrides[targetPresetName] !== 'object') {
        settings.trackerPromptToggleOverrides[targetPresetName] = {};
      }
      const sourcePrompt = prompts.find((prompt) => prompt.identifier === pid);
      const currentEnabled = Object.hasOwn(settings.trackerPromptToggleOverrides[targetPresetName], pid)
        ? !!settings.trackerPromptToggleOverrides[targetPresetName][pid]
        : sourcePrompt?._sourceEnabled !== false;
      settings.trackerPromptToggleOverrides[targetPresetName][pid] = !currentEnabled;
      saveSettings(ctx);
      void renderPromptToggles(ctx, targetPresetName);
    });
  });
}

function scheduleWorldbookFilterReload(ctx, reason = 'chat_changed') {
  globalThis.clearTimeout?.(globalThis[WORLDBOOK_RELOAD_TIMER_KEY]);
  globalThis[WORLDBOOK_RELOAD_TIMER_KEY] = globalThis.setTimeout?.(async () => {
    try {
      await refreshWorldbookFilterPage(ctx);
    } catch (error) {
      console.error(`[BS BioTracker] refreshWorldbookFilterPage after ${reason} failed`, error);
    }
  }, 250);
}

async function clearCurrentWorldbookExcludeSelections(ctx) {
  const result = await inspectCurrentCharacterWorldbook(ctx);
  const settings = getSettings(ctx);
  if (normalizeWorldbookMode(settings.trackerWorldbookMode) === 'allowlist_all') {
    saveWorldbookIncludeNamesFromList(ctx, []);
  } else {
    const currentEntryNames = new Set((Array.isArray(result?.foundEntries) ? result.foundEntries : []).map((entry) => String(entry?.name || '').trim()).filter(Boolean));
    const preserved = parseWorldbookExcludeNamesInput(settings.trackerWorldbookExcludeNames).filter((name) => !currentEntryNames.has(name));
    saveWorldbookExcludeNamesFromList(ctx, preserved);
  }
  await refreshWorldbookFilterPage(ctx);
}

async function clearCurrentGlobalWorldbookSelections(ctx) {
  const settings = getSettings(ctx);
  if (normalizeWorldbookMode(settings.trackerWorldbookMode) === 'allowlist_all') {
    saveGlobalWorldbookIncludeNamesFromList(ctx, []);
  } else {
    saveGlobalWorldbookExcludeNamesFromList(ctx, []);
  }
  await refreshWorldbookFilterPage(ctx);
}

function updateMainFlowPrompt(ctx) {
  const settings = getSettings(ctx);
  syncRacePhysiologyOverrides(settings);
  // 重新注册、在精方页建档变扶她这类追踪外的改动：旧身份的症状风味不再送（1.6.7）
  syncSymptomFlavorIdentity(getChatState(ctx, settings));
  // 总开关关掉时连状态都不注入；写空字串把先前注入的清掉
  const prompt = settings.enabled ? buildMainFlowPrompt(ctx, settings) : '';
  const previousCapture = globalThis[MAINFLOW_PROMPT_TOKEN_INPUT_KEY]?.capturedAt || 0;
  globalThis[MAINFLOW_PROMPT_TOKEN_INPUT_KEY] = { capturedAt: Math.max(Date.now(), previousCapture + 1), prompt };
  try {
    ctx.setExtensionPrompt?.(MAINFLOW_PROMPT_KEY, prompt, 1, Math.max(2, Number(settings.contextSize) || 12), false);
    ctx.setExtensionPrompt?.(MAINFLOW_CUE_KEY, settings.enabled ? buildMainFlowCuePrompt(ctx, settings) : '', 1, 1, false);
  } catch (error) {
    console.warn('[BS BioTracker] setExtensionPrompt failed', error);
  }
  updateBatteryIndicator(settings);
  updateSignalIndicator(settings);
}

function readSettingsFromForm(ctx) {
  const settings = getSettings(ctx);
  const getValue = (id) => document.getElementById(id)?.value ?? '';
  settings.enabled = !!document.getElementById('bs-bt-enabled')?.checked;
  settings.autoTrackEnabled = !!document.getElementById('bs-bt-auto-track')?.checked;
  settings.timeFlowEnabled = !!document.getElementById('bs-bt-time-flow')?.checked;
  const trackerPresetSelectionValue = String(getValue('bs-bt-tracker-preset-list')).trim();
  if (trackerPresetSelectionValue) {
    settings.useStPresetForAsync = trackerPresetSelectionValue === CURRENT_PRESET_OPTION_VALUE;
    settings.trackerPresetName = normalizeTrackerPresetSelectionValue(trackerPresetSelectionValue);
  }
  settings.apiUrl = String(getValue('bs-bt-api-url')).trim();
  settings.apiFormat = normalizeApiFormat(getValue('bs-bt-api-format'));
  settings.hostFallbackEnabled = document.getElementById('bs-bt-host-fallback')
    ? Boolean(document.getElementById('bs-bt-host-fallback').checked)
    : settings.hostFallbackEnabled === true;
  settings.apiKey = String(getValue('bs-bt-api-key')).trim();
  settings.model = String(getValue('bs-bt-model')).trim();
  settings.temperatureMode = normalizeTemperatureMode(getValue('bs-bt-temperature-mode'));
  settings.temperature = settings.temperatureMode === 'manual'
    ? resolveUserTemperature({ temperature: getValue('bs-bt-temperature') })
    : null;
  settings.reasoningEffort = normalizeReasoningEffort(getValue('bs-bt-reasoning-effort'));
  settings.replyFormat = normalizeReplyFormat(getValue('bs-bt-reply-format'));
  settings.pollMs = Math.max(800, Number(getValue('bs-bt-poll-ms')) || 1800);
  settings.autoTrackEveryReplies = normalizeAutoTrackEveryReplies(getValue('bs-bt-auto-track-every'));
  const rawApiTimeoutSec = String(getValue('bs-bt-api-timeout-sec')).trim();
  const apiTimeoutSec = rawApiTimeoutSec === '' ? NaN : Number(rawApiTimeoutSec);
  settings.apiTimeoutMs = !Number.isFinite(apiTimeoutSec)
    ? 180000
    : (apiTimeoutSec <= 0 ? 0 : Math.max(1, Math.min(1800, Math.floor(apiTimeoutSec))) * 1000);
  settings.contextSize = Math.max(2, Number(getValue('bs-bt-context-size')) || 12);
  settings.mainflowCopyCharLimit = normalizeMainflowCopyCharLimit(getValue('bs-bt-mainflow-copy-char-limit'));
  settings.trackerTokenBudget = Math.max(500, Math.min(100000, Math.floor(Number(getValue('bs-bt-tracker-token-budget')) || DEFAULT_SETTINGS.trackerTokenBudget)));
  settings.lukerMultiAgentManualOnly = Boolean(document.getElementById('bs-bt-luker-multi-agent-manual-only')?.checked);
  settings.wombAnimation = Boolean(document.getElementById('bs-bt-womb-animation')?.checked);
  syncStaticMotionClass(settings.wombAnimation);
  settings.genitalDetail = Boolean(document.getElementById('bs-bt-genital-detail')?.checked);
  settings.narrativePerspective = normalizeNarrativePerspective(document.getElementById('bs-bt-narrative-perspective')?.value);
  settings.narrativeDensity = normalizeNarrativeDensity(document.getElementById('bs-bt-narrative-density')?.value);
  settings.narrativeStyle = normalizeNarrativeStyle(document.getElementById('bs-bt-narrative-style')?.value);
  settings.bellyCloseup = document.getElementById('bs-bt-belly-closeup') ? Boolean(document.getElementById('bs-bt-belly-closeup').checked) : settings.bellyCloseup !== false;
  bellyCloseupEnabled = settings.bellyCloseup !== false;
  const keepOriginalBefore = settings.keepOriginalColors === true;
  settings.keepOriginalColors = document.getElementById('bs-bt-keep-original-colors') ? Boolean(document.getElementById('bs-bt-keep-original-colors').checked) : settings.keepOriginalColors === true;
  const couvadeBefore = settings.couvadeEnabled !== false;
  settings.couvadeEnabled = document.getElementById('bs-bt-couvade-enabled') ? Boolean(document.getElementById('bs-bt-couvade-enabled').checked) : settings.couvadeEnabled !== false;
  const wardrobeBefore = isWardrobeSystemEnabled(settings);
  const nextWardrobeEnabled = Boolean(document.getElementById('bs-bt-wardrobe-system-enabled')?.checked);
  if (wardrobeBefore !== nextWardrobeEnabled) {
    runWithThermalSettlement(getChatState(ctx, settings), () => {
      settings.wardrobeSystemEnabled = nextWardrobeEnabled;
    });
  } else {
    settings.wardrobeSystemEnabled = nextWardrobeEnabled;
  }
  settings.pseudoPregnancyEnabled = document.getElementById('bs-bt-pseudo-pregnancy-enabled')?.checked ?? (settings.pseudoPregnancyEnabled !== false);
  const prolapseBefore = settings.prolapseEnabled !== false;
  settings.prolapseEnabled = document.getElementById('bs-bt-prolapse-enabled')?.checked ?? (settings.prolapseEnabled !== false);
  const analProlapseBefore = settings.analProlapseEnabled !== false;
  settings.analProlapseEnabled = document.getElementById('bs-bt-anal-prolapse-enabled')?.checked ?? (settings.analProlapseEnabled !== false);
  setProlapseEnabled(settings.prolapseEnabled);
  setAnalProlapseEnabled(settings.analProlapseEnabled);
  settings.skillSystemEnabled = Boolean(document.getElementById('bs-bt-skill-system-enabled')?.checked);
  settings.diaryRecentLimit = Math.max(0, Math.min(20, Math.floor(Number(getValue('bs-bt-diary-recent-limit')) || 0)));
  readRecordLimitControlsInto(settings);
  applyExtensionSystemVisibility(settings);
  settings.diaryWritingPrompt = String(getValue('bs-bt-diary-writing-prompt')).trim();
  settings.wardrobePrepPrompt = String(getValue('bs-bt-wardrobe-prep-prompt')).trim();
  settings.targetNames = String(getValue('bs-bt-targets')).trim();
  settings.trackerWorldbookMode = normalizeWorldbookMode(getValue('bs-bt-tracker-worldbook-mode'));
  const filterNames = String(getValue('bs-bt-worldbook-filter-input')).trim();
  if (settings.trackerWorldbookMode === 'allowlist_all') settings.trackerWorldbookIncludeNames = filterNames;
  else settings.trackerWorldbookExcludeNames = filterNames;
  const globalFilterNames = String(getValue('bs-bt-global-worldbook-filter-input')).trim();
  if (settings.trackerWorldbookMode === 'allowlist_all') settings.trackerGlobalWorldbookIncludeNames = globalFilterNames;
  else settings.trackerGlobalWorldbookExcludeNames = globalFilterNames;
  settings.systemPrompt = String(getValue('bs-bt-system-prompt')).trim() || DEFAULT_SYSTEM_PROMPT;
  settings.registryCustomNotes = String(getValue('bs-bt-register-custom-notes')).trim();
  settings.registrySkillPrompt = String(getValue('bs-bt-register-skill-prompt')).trim();
  settings.registryOutfitPrompt = String(getValue('bs-bt-register-outfit-prompt')).trim();
  settings.registryDescriptionGuides = {
    normalDescription: String(getValue('bs-bt-registry-normal-description')).trim(),
    pregnantDescription: String(getValue('bs-bt-registry-pregnant-description')).trim(),
    sireDescription: String(getValue('bs-bt-registry-sire-description')).trim(),
  };
  syncRacePhysiologyOverrides(settings);
  if (couvadeBefore !== settings.couvadeEnabled) {
    // 读一次聊天状态就会套上开关：收掉等着送的伴孕提示，或从现在接着走
    getChatState(ctx, settings);
    renderStatusPanel(ctx);
  }
  if (keepOriginalBefore !== settings.keepOriginalColors || prolapseBefore !== settings.prolapseEnabled || analProlapseBefore !== settings.analProlapseEnabled) {
    renderStatusPanel(ctx);
    renderFullStatePage(ctx);
  }
  saveSettings(ctx);
  updateMainFlowPrompt(ctx);
  resetPoller(ctx, trackerDeps);
}

function closeModal() {
  const modal = document.getElementById(MODAL_ID);
  if (!modal) return;
  modal.classList.remove('is-open');
  modal.setAttribute('aria-hidden', 'true');
}

function clampModalPosition(left, top, dialog) {
  const width = dialog?.offsetWidth || 420;
  const height = dialog?.offsetHeight || 540;
  const gapX = Math.min(MODAL_EDGE_GAP, Math.max(0, (window.innerWidth - width) / 2));
  const gapY = Math.min(MODAL_EDGE_GAP, Math.max(0, (window.innerHeight - height) / 2));
  return {
    left: Math.max(gapX, Math.min(left, window.innerWidth - width - gapX)),
    top: Math.max(gapY, Math.min(top, window.innerHeight - height - gapY)),
  };
}

function setModalPosition(modal, left, top, dragged = false) {
  const dialog = modal?.querySelector('.bs-bt-modal__dialog');
  if (!modal || !dialog) return;
  const next = clampModalPosition(left, top, dialog);
  dialog.style.left = `${next.left}px`;
  dialog.style.top = `${next.top}px`;
  // 缩窄视窗只限制当前坐标，不能覆盖桌机拖动位置。
  if (dragged) {
    modal.dataset.left = String(next.left);
    modal.dataset.top = String(next.top);
  }
  modal.dataset.positioned = 'true';
}

function clampFloatingSpherePositionForElement(sphere, left, top) {
  const width = sphere?.offsetWidth || 56;
  const height = sphere?.offsetHeight || 56;
  const maxLeft = Math.max(0, window.innerWidth - width);
  const maxTop = Math.max(0, window.innerHeight - height);
  return {
    left: Math.max(0, Math.min(left, maxLeft)),
    top: Math.max(0, Math.min(top, maxTop)),
  };
}

function setFloatingSpherePositionForElement(sphere, left, top, persist = true) {
  if (!sphere) return;
  const next = clampFloatingSpherePositionForElement(sphere, left, top);
  sphere.style.left = `${next.left}px`;
  sphere.style.top = `${next.top}px`;
  if (!persist) return;
  try {
    globalThis.localStorage?.setItem(FLOATING_SPHERE_POSITION_KEY, JSON.stringify(next));
  } catch {}
}

function restoreFloatingSpherePositionForElement(sphere, persist = false) {
  if (!sphere) return false;
  try {
    const raw = globalThis.localStorage?.getItem(FLOATING_SPHERE_POSITION_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      const left = Number(parsed?.left);
      const top = Number(parsed?.top);
      if (Number.isFinite(left) && Number.isFinite(top)) {
        setFloatingSpherePositionForElement(sphere, left, top, persist);
        return true;
      }
    }
  } catch {}

  const currentLeft = Number.parseFloat(sphere.style.left);
  const currentTop = Number.parseFloat(sphere.style.top);
  if (Number.isFinite(currentLeft) && Number.isFinite(currentTop)) {
    setFloatingSpherePositionForElement(sphere, currentLeft, currentTop, persist);
    return true;
  }
  return false;
}

function ensureModalPosition(modal) {
  const dialog = modal?.querySelector('.bs-bt-modal__dialog');
  if (!modal || !dialog) return;
  const storedLeft = Number(modal.dataset.left);
  const storedTop = Number(modal.dataset.top);
  if (Number.isFinite(storedLeft) && Number.isFinite(storedTop)) {
    setModalPosition(modal, storedLeft, storedTop);
    return;
  }
  const defaultLeft = window.innerWidth - dialog.offsetWidth - MODAL_EDGE_GAP;
  const defaultTop = MODAL_EDGE_GAP;
  setModalPosition(modal, defaultLeft, defaultTop);
}

function initDraggableModal(modal) {
  if (!modal || modal.dataset.dragReady === 'true') return;
  const dialog = modal.querySelector('.bs-bt-modal__dialog');
  const dragHandles = modal.querySelectorAll('.bs-bt-drag-handle');
  if (!dialog || dragHandles.length === 0) return;

  let dragState = null;

  const stopDragging = () => {
    dragState = null;
    dialog.classList.remove('is-dragging');
  };

  const onPointerMove = (event) => {
    if (!dragState) return;
    setModalPosition(modal, event.clientX - dragState.offsetX, event.clientY - dragState.offsetY, true);
  };

  const onPointerUp = () => {
    stopDragging();
  };

  dragHandles.forEach((handle) =>
    handle.addEventListener('pointerdown', (event) => {
      if (event.button !== 0) return;
      if (event.target instanceof Element && event.target.closest('button, a, input, select, textarea, [role="button"]')) return;
      dragState = {
        offsetX: event.clientX - dialog.offsetLeft,
        offsetY: event.clientY - dialog.offsetTop,
      };
      dialog.classList.add('is-dragging');
      handle.setPointerCapture?.(event.pointerId);
      event.preventDefault();
    }),
  );

  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);
  window.addEventListener('resize', () => {
    ensureModalPosition(modal);
    if (selectedTrackSubpage === 'pregnancy') revealWombOnEntry(true);
  });
  modal.dataset.dragReady = 'true';
}

function initDraggableSphere(sphere, ctx) {
  let dragState = null;
  let hasMoved = false;
  let longPressTriggered = false;
  let longPressTimer = null;
  let pointerDownX = 0;
  let pointerDownY = 0;

  const clearLongPressTimer = () => {
    if (longPressTimer) clearTimeout(longPressTimer);
    longPressTimer = null;
  };

  const dismissFloatingSphere = () => {
    if (getHostKind() === 'tauritavern' && !hasFloatingSphereRecoveryEntry()) {
      globalThis.toastr?.warning?.('TauriTavern 的扩展菜单入口尚未就绪；为避免无法重新打开，悬浮球不会隐藏。');
      return;
    }
    clearLongPressTimer();
    dragState = null;
    longPressTriggered = true;
    sphere.classList.remove('is-dragging');
    window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('pointerup', onPointerUp);
    sphere.classList.add('is-shrinking');
    setTimeout(() => {
      sphere.style.display = 'none';
      sphere.classList.remove('is-shrinking');
    }, 200);
  };

  const persistFloatingSpherePosition = () => {
    const left = Number.parseFloat(sphere.style.left);
    const top = Number.parseFloat(sphere.style.top);
    if (!Number.isFinite(left) || !Number.isFinite(top)) return;
    setFloatingSpherePositionForElement(sphere, left, top);
  };

  const setFloatingSpherePosition = (left, top, persist = true) => {
    setFloatingSpherePositionForElement(sphere, left, top, persist);
  };

  const onPointerMove = (event) => {
    if (!dragState) return;
    const deltaX = event.clientX - pointerDownX;
    const deltaY = event.clientY - pointerDownY;
    if (!hasMoved && Math.hypot(deltaX, deltaY) >= FLOATING_SPHERE_DRAG_THRESHOLD) {
      hasMoved = true;
      clearLongPressTimer();
    }
    if (!hasMoved) return;
    const left = event.clientX - dragState.offsetX;
    const top = event.clientY - dragState.offsetY;
    setFloatingSpherePosition(left, top, false);
  };

  const onPointerUp = () => {
    if (!dragState) return;
    clearLongPressTimer();
    dragState = null;
    sphere.classList.remove('is-dragging');
    window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('pointerup', onPointerUp);

    if (longPressTriggered) {
      longPressTriggered = false;
    } else if (hasMoved) {
      persistFloatingSpherePosition();
    } else {
      sphere.classList.add('is-shrinking');
      setTimeout(() => {
        sphere.style.display = 'none';
        sphere.classList.remove('is-shrinking');
        openModal(ctx);
      }, 200);
    }
  };

  sphere.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return;
    dragState = {
      offsetX: event.clientX - sphere.offsetLeft,
      offsetY: event.clientY - sphere.offsetTop,
    };
    pointerDownX = event.clientX;
    pointerDownY = event.clientY;
    hasMoved = false;
    longPressTriggered = false;
    sphere.classList.add('is-dragging');
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    clearLongPressTimer();
    longPressTimer = setTimeout(() => {
      if (dragState && !hasMoved) dismissFloatingSphere();
    }, FLOATING_SPHERE_LONG_PRESS_MS);
    event.preventDefault();
  });

  if (!restoreFloatingSpherePositionForElement(sphere)) {
    const defaultLeft = window.innerWidth - sphere.offsetWidth - MODAL_EDGE_GAP;
    const defaultTop = Math.max(MODAL_EDGE_GAP, Math.round(window.innerHeight * 0.4));
    setFloatingSpherePosition(defaultLeft, defaultTop, false);
  }
  window.addEventListener('resize', () => {
    const left = Number.parseFloat(sphere.style.left);
    const top = Number.parseFloat(sphere.style.top);
    if (!Number.isFinite(left) || !Number.isFinite(top)) return;
    setFloatingSpherePosition(left, top);
  });
}

function clearFloatingSphereUpdateCue() {
  const sphere = document.getElementById('bs-bt-floating-sphere');
  if (!sphere) return;
  sphere.classList.remove('has-update', 'is-pulsing');
}

function triggerFloatingSphereUpdateCue(detail = {}) {
  const sphere = document.getElementById('bs-bt-floating-sphere');
  if (!sphere || detail?.hasChanges === false) return;
  sphere.classList.add('has-update');
  sphere.classList.remove('is-pulsing');
  void sphere.offsetWidth;
  sphere.classList.add('is-pulsing');
  globalThis.clearTimeout?.(sphere._bsBtPulseTimer);
  sphere._bsBtPulseTimer = globalThis.setTimeout(() => {
    sphere.classList.remove('is-pulsing');
  }, 1200);
}


function openModal(ctx) {
  const modal = document.getElementById(MODAL_ID);
  if (!modal) return;
  clearFloatingSphereUpdateCue();
  applySettingsToForm(ctx);
  modal.classList.add('is-open');
  modal.setAttribute('aria-hidden', 'false');
  ensureModalPosition(modal);
  // 面板隐藏时 getBBox 量不到，渲染时的自动缩放会跳过，这里补一次
  fitSkillNumerals(modal);
  // 开面板正是使用者要看「注册了谁」的时刻：按真源补一次载入，避免之前载入失败留下的空面板
  ensureChatStateHydrated(ctx).then(() => {
    renderStatusPanel(ctx);
    renderFullStatePage(ctx);
    fitSkillNumerals(modal);
  }).catch((error) => console.warn('[BS BioTracker] 开启面板时载入状态失败', error));

  const sphere = document.getElementById('bs-bt-floating-sphere');
  if (sphere && sphere.style.display !== 'none') {
    sphere.classList.add('is-shrinking');
    setTimeout(() => {
      sphere.style.display = 'none';
      sphere.classList.remove('is-shrinking');
    }, 200);
  }
}

function toggleModal(ctx) {
  const modal = document.getElementById(MODAL_ID);
  if (!modal) return;
  modal.classList.contains('is-open') ? closeModal() : openModal(ctx);
}

async function ensureModal(ctx) {
  let modal = document.getElementById(MODAL_ID);
  if (modal) return modal;
  const settingsUrl = new URL('./settings.html', import.meta.url);
  const html = await fetch(settingsUrl).then((response) => response.text());
  modal = document.createElement('div');
  modal.id = MODAL_ID;
  modal.className = 'bs-bt-modal';
  modal.setAttribute('aria-hidden', 'true');
  modal.innerHTML = `<div class="bs-bt-modal__backdrop"></div><div class="bs-bt-modal__dialog" role="dialog" aria-modal="false"><div class="bs-bt-modal__body">${html}</div></div>`;
  document.body.appendChild(modal);
  applySettingsToForm(ctx);
  document.querySelector('#bs-biotracker-settings .bs-bt-brand')?.classList.add('bs-bt-drag-handle');
  document.querySelector('#bs-biotracker-settings .bs-bt-screen-header')?.classList.add('bs-bt-drag-handle');
  initDraggableModal(modal);

  let sphere = document.getElementById('bs-bt-floating-sphere');
  if (!sphere) {
    sphere = document.createElement('div');
    sphere.id = 'bs-bt-floating-sphere';
    sphere.className = `bs-bt-floating-sphere theme-${getSettings(ctx).theme || 'retro'} sphere-${getSphereSize(getSettings(ctx))}`;
    sphere.style.display = 'none';
    sphere.innerHTML = `𓃠`;
    document.body.appendChild(sphere);
    initDraggableSphere(sphere, ctx);
  }
  if (!globalThis.__bsBtUpdateCueHandler__) {
    globalThis.__bsBtUpdateCueHandler__ = (event) => {
      triggerFloatingSphereUpdateCue(event?.detail || {});
    };
    globalThis.addEventListener(UPDATE_CUE_EVENT, globalThis.__bsBtUpdateCueHandler__);
  }

  document.querySelectorAll('#bs-biotracker-settings [data-nav-view]').forEach((node) =>
    node.addEventListener('click', async () => {
      const nextView = node.dataset.navView || 'home';
      if (nextView === 'track-list') {
        renderStatusPanel(ctx);
        selectedTrackName = '';
      }
      if (nextView === 'worldbook-filter') {
        readSettingsFromForm(ctx);
        await refreshWorldbookFilterPage(ctx).catch((error) => {
          console.error('[BS BioTracker] refreshWorldbookFilterPage failed', error);
        });
      }
      if (nextView === 'full-state') {
        openFullStateMenu(ctx);
        return;
      }
      if (nextView === 'race-encyclopedia') renderRaceEncyclopediaPage(ctx);
      if (nextView === 'story-calendar') {
        storyCalendarCursor = null;
            renderStoryCalendarPage(ctx);
      }
      if (nextView === 'wardrobe') renderWardrobePage(ctx);
      if (nextView === 'skill-catalog') renderSkillCatalogPage(ctx);
      if (nextView === 'register') renderRegisterChildSourceOptions(ctx);
      if (nextView === 'tracker-preset') {
        await refreshTrackerPresetPage(ctx).catch((error) => {
          console.error('[BS BioTracker] refreshTrackerPresetPage failed', error);
        });
      }
      setView(nextView);
    }),
  );
  document.querySelectorAll('#bs-bt-wardrobe-tabs [data-wardrobe-tab]').forEach((node) => {
    node.addEventListener('click', () => {
      const tab = String(node.getAttribute('data-wardrobe-tab') || '');
      selectedWardrobeSubpage = tab === 'prep' ? 'prep' : 'characters';
      selectedWardrobeItemId = 0;
      renderWardrobePage(ctx);
    });
  });
  document.getElementById('bs-bt-wardrobe-add-close')?.addEventListener('click', () => closeWardrobeAddModal());
  document.getElementById('bs-bt-wardrobe-add-modal')?.addEventListener('click', (event) => {
    if (event.target === event.currentTarget) closeWardrobeAddModal();
  });
  document.getElementById('bs-bt-wardrobe-head')?.addEventListener('click', (event) => {
    if (!(event.target instanceof Element) || !event.target.closest('[data-wardrobe-back]')) return;
    selectedWardrobeName = '';
    selectedWardrobeSubpage = 'characters';
    selectedWardrobeItemId = 0;
    renderWardrobePage(ctx);
  });
  const wardrobeList = document.getElementById('bs-bt-wardrobe-list');
  const wardrobeAddPage = document.getElementById('bs-bt-wardrobe-add-page');
  const enforceAccessoryEffectLimit = (container, selector, changedInput) => {
    if (!container || !(changedInput instanceof HTMLInputElement) || !changedInput.checked) return;
    const dim = String(changedInput.getAttribute('data-wardrobe-effect-dim') || '');
    const checked = Array.from(container.querySelectorAll(`${selector}:checked`));
    for (const box of checked) {
      if (box !== changedInput && dim && String(box.getAttribute('data-wardrobe-effect-dim') || '') === dim) {
        box.checked = false;
      }
    }
    const remaining = Array.from(container.querySelectorAll(`${selector}:checked`));
    if (remaining.length > 2) {
      changedInput.checked = false;
      globalThis.toastr?.info?.('配件效果最多只能选择两项（不同维度）。', '[BS BioTracker]');
    }
  };
  wardrobeAddPage?.addEventListener('change', (event) => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    if (target.matches('#bs-bt-wardrobe-item-slot')) updateWardrobeAddTypeFields();
    if (target.matches('[data-wardrobe-item-effect]')) enforceAccessoryEffectLimit(wardrobeAddPage, '[data-wardrobe-item-effect]', target);
  });
  wardrobeList?.addEventListener('change', (event) => {
    const target = event.target;
    if (target instanceof Element && target.matches('[data-wardrobe-edit-effect]')) {
      enforceAccessoryEffectLimit(wardrobeList, '[data-wardrobe-edit-effect]', target);
    }
  });
  wardrobeList?.addEventListener('click', (event) => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    const characterButton = target.closest('[data-wardrobe-character]');
    if (characterButton) {
      const characterName = String(characterButton.getAttribute('data-wardrobe-character') || '');
      const character = getChatState(ctx, getSettings(ctx)).characters?.[characterName];
      if (character) {
        if (selectedWardrobePrepName !== characterName) {
          const editor = document.getElementById('bs-bt-wardrobe-prep-json');
          if (editor) editor.value = '';
          selectedWardrobePrepName = characterName;
        }
        selectedWardrobeName = characterName;
        selectedWardrobeSubpage = 'characters';
        selectedWardrobeItemId = 0;
        renderWardrobePage(ctx);
      }
      return;
    }
    const keepButton = target.closest('[data-wardrobe-transient-keep]');
    if (keepButton && selectedWardrobeName) {
      const profile = getChatState(ctx, getSettings(ctx)).characters?.[selectedWardrobeName]?.profile;
      const itemId = Number(keepButton.getAttribute('data-wardrobe-transient-keep'));
      const transient = getTransientOutfitItems(profile).find((item) => Number(item.id) === itemId);
      if (!transient) return;
      const { source: _source, ...item } = transient;
      try {
        const result = applyManualWardrobeTool(ctx, {
          name: 'bsAddWardrobeItem', arguments: { female: selectedWardrobeName, item },
        }, 'manual_wardrobe_transient_keep');
        globalThis.toastr?.success?.(result.message, '[BS BioTracker]');
      } catch (error) {
        globalThis.toastr?.error?.(String(error?.message || error), '[BS BioTracker]');
      }
      return;
    }
    const addButton = target.closest('[data-wardrobe-add-slot]');
    if (addButton && selectedWardrobeName) {
      openWardrobeAddModal(
        addButton.getAttribute('data-wardrobe-add-slot'),
        addButton.getAttribute('data-wardrobe-add-category'),
        addButton.getAttribute('data-wardrobe-add-label'),
      );
      return;
    }
    const editButton = target.closest('[data-wardrobe-item-edit]');
    if (editButton && selectedWardrobeName) {
      selectedWardrobeItemId = Number(editButton.getAttribute('data-wardrobe-item-edit')) || 0;
      renderWardrobePage(ctx);
      return;
    }
    if (target.closest('[data-wardrobe-item-edit-cancel]')) {
      selectedWardrobeItemId = 0;
      renderWardrobePage(ctx);
      return;
    }
    const editSaveButton = target.closest('[data-wardrobe-item-edit-save]');
    if (editSaveButton && selectedWardrobeName) {
      const itemId = Number(editSaveButton.getAttribute('data-wardrobe-item-edit-save'));
      const character = getChatState(ctx, getSettings(ctx)).characters?.[selectedWardrobeName];
      const existing = findWardrobeViewItem(character?.profile, itemId);
      if (!existing) return;
      try {
        const name = String(document.getElementById('bs-bt-wardrobe-edit-name')?.value || '').trim();
        if (!name) throw new Error('衣物名称不能为空。');
        const duplicate = getWardrobeItems(character?.profile).some((item) => item.id !== itemId && String(item.name || '').trim().toLocaleLowerCase() === name.toLocaleLowerCase());
        if (duplicate) throw new Error(`衣物名称「${name}」已存在。`);
        const defaultFit = getWardrobeDefaultFitProfile();
        const editedSemantic = existing.slot === 'accessory'
          ? {
            category: normalizeWardrobeCategoryKey(document.getElementById('bs-bt-wardrobe-edit-category')?.value || existing.category),
            effects: Array.from(wardrobeList.querySelectorAll('[data-wardrobe-edit-effect]:checked'))
              .map((node) => String(node.getAttribute('data-wardrobe-edit-effect') || ''))
              .filter(Boolean)
              .slice(0, 2),
          }
          : {
            fitProfile: Object.fromEntries(Object.keys(WARDROBE_DIMENSION_LABELS).map((key) => [
              key,
              String(document.getElementById(`bs-bt-wardrobe-edit-${key}`)?.value || defaultFit[key]),
            ])),
          };
        const result = applyManualWardrobeTool(ctx, {
          name: 'bsAddWardrobeItem',
          arguments: {
            female: selectedWardrobeName,
            item: {
              ...existing,
              ...editedSemantic,
              id: itemId,
              name,
              note: String(document.getElementById('bs-bt-wardrobe-edit-note')?.value || '').trim(),
              maternity: Boolean(document.getElementById('bs-bt-wardrobe-edit-maternity')?.checked),
            },
          },
        }, 'manual_wardrobe_item_update');
        const status = document.getElementById('bs-bt-wardrobe-manual-status');
        if (status) status.textContent = `已保存「${name}」的衣物定义。`;
        globalThis.toastr?.success?.(result.message, '[BS BioTracker]');
      } catch (error) {
        globalThis.toastr?.error?.(String(error?.message || error), '[BS BioTracker]');
      }
      return;
    }
    const deleteButton = target.closest('[data-wardrobe-item-delete]');
    if (deleteButton && selectedWardrobeName) {
      const itemId = Number(deleteButton.getAttribute('data-wardrobe-item-delete'));
      const character = getChatState(ctx, getSettings(ctx)).characters?.[selectedWardrobeName];
      const item = findWardrobeViewItem(character?.profile, itemId);
      if (!item) return;
      if (globalThis.confirm && !globalThis.confirm(`确定从 ${selectedWardrobeName} 的衣柜删除「${item.name}」？`)) return;
      try {
        const result = applyManualWardrobeTool(ctx, {
          name: 'bsRemoveWardrobeItem', arguments: { female: selectedWardrobeName, itemId },
        }, 'manual_wardrobe_item_delete');
        globalThis.toastr?.success?.(result.message, '[BS BioTracker]');
      } catch (error) {
        globalThis.toastr?.error?.(String(error?.message || error), '[BS BioTracker]');
      }
      return;
    }
    if (target.closest('[data-wardrobe-outfit-apply]') && selectedWardrobeName) {
      try {
        const accessoryItemIds = Array.from(wardrobeList.querySelectorAll('[data-wardrobe-outfit-accessory]:checked'))
          .map((node) => Number(node.getAttribute('data-wardrobe-outfit-accessory')))
          .filter(Number.isInteger);
        const rawMainItemId = String(document.getElementById('bs-bt-wardrobe-outfit-main')?.value || 'unknown');
        const result = applyManualWardrobeTool(ctx, {
          name: 'bsChangeOutfit',
          arguments: {
            female: selectedWardrobeName,
            mainItemId: rawMainItemId === 'unknown' ? null : Number(rawMainItemId),
            accessoryItemIds,
            wearState: String(document.getElementById('bs-bt-wardrobe-outfit-state')?.value || '整齐'),
          },
        }, 'manual_wardrobe_outfit');
        globalThis.toastr?.success?.(result.message, '[BS BioTracker]');
      } catch (error) {
        globalThis.toastr?.error?.(String(error?.message || error), '[BS BioTracker]');
      }
      return;
    }
  });
  wardrobeAddPage?.addEventListener('click', (event) => {
    const target = event.target;
    if (!(target instanceof Element) || !target.closest('[data-wardrobe-item-save]')) return;
    const characterName = selectedWardrobeName;
    if (!characterName) return;
    const settings = getSettings(ctx);
    const chatState = getChatState(ctx, settings);
    const character = chatState.characters?.[characterName];
    if (!character) return;
    try {
      const slot = String(document.getElementById('bs-bt-wardrobe-item-slot')?.value || 'main');
      const defaultFit = getWardrobeDefaultFitProfile();
      const item = {
        name: String(document.getElementById('bs-bt-wardrobe-item-name')?.value || '').trim(),
        note: String(document.getElementById('bs-bt-wardrobe-item-note')?.value || '').trim(),
        slot,
        maternity: Boolean(document.getElementById('bs-bt-wardrobe-item-maternity')?.checked),
        ...(slot === 'accessory' ? {
          category: normalizeWardrobeCategoryKey(document.getElementById('bs-bt-wardrobe-item-category')?.value || 'other'),
          effects: Array.from(document.querySelectorAll('[data-wardrobe-item-effect]:checked'))
            .map((node) => String(node.getAttribute('data-wardrobe-item-effect') || ''))
            .filter(Boolean)
            .slice(0, 2),
        } : {}),
        ...(slot === 'main' ? {
          parts: String(document.getElementById('bs-bt-wardrobe-item-parts')?.value || '').split(/[,，]/).map((part) => part.trim()).filter(Boolean),
          fitProfile: Object.fromEntries(Object.keys(WARDROBE_DIMENSION_LABELS).map((key) => [key, String(document.getElementById(`bs-bt-wardrobe-item-${key}`)?.value || defaultFit[key])])),
        } : {}),
      };
      if (!item.name) throw new Error('衣物名称不能为空。');
      // 失败时 applyManualWardrobeTool 先抛错，视窗与填好的内容都留着
      const result = applyManualWardrobeTool(ctx, {
        name: 'bsAddWardrobeItem', arguments: { female: characterName, item },
      }, 'manual_wardrobe_item_add');
      closeWardrobeAddModal();
      globalThis.toastr?.success?.(result.message, '[BS BioTracker]');
    } catch (error) {
      const message = String(error?.message || error);
      const status = document.getElementById('bs-bt-wardrobe-add-status');
      if (status) status.textContent = message;
      globalThis.toastr?.error?.(message, '[BS BioTracker]');
    }
  });
  wardrobeList?.addEventListener('pointerdown', (event) => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    const itemButton = target.closest('[data-wardrobe-item-id]');
    if (!itemButton || !selectedWardrobeName) return;
    event.preventDefault();
    itemButton.setPointerCapture?.(event.pointerId);
    showWardrobeItemBubble(ctx, selectedWardrobeName, itemButton.getAttribute('data-wardrobe-item-id'), itemButton);
  });
  wardrobeList?.addEventListener('pointerup', closeWardrobeItemBubble);
  wardrobeList?.addEventListener('pointercancel', closeWardrobeItemBubble);
  wardrobeList?.addEventListener('pointerleave', closeWardrobeItemBubble);
  document.querySelectorAll('#bs-bt-track-tabs .bs-bt-track-tab').forEach((node) =>
    node.addEventListener('click', () => {
      if (node.disabled || node.getAttribute('aria-disabled') === 'true') return;
      const nextTab = String(node.dataset.trackTab || 'overview');
      if (!TRACK_SUBPAGES.includes(nextTab)) return;
      selectedTrackSubpage = nextTab;
      renderStatusPanel(ctx);
      if (nextTab === 'pregnancy') revealWombOnEntry();
    }),
  );
  document.querySelectorAll('#bs-bt-full-state-tabs [data-full-state-tab]').forEach((node) =>
    node.addEventListener('click', () => {
      const nextTab = String(node.getAttribute('data-full-state-tab') || 'variables');
      if (!FULL_STATE_SUBPAGES.includes(nextTab)) return;
      selectedFullStateSubpage = nextTab;
      updateFullStateSubpage();
      if (nextTab === 'debug') renderFullStatePage(ctx);
      if (nextTab === 'history') renderFullStateHistory(ctx);
      if (nextTab === 'appearance') renderFullStateAppearance(ctx, selectedFullStateName);
    }),
  );
  document.getElementById('bs-bt-history-snapshot')?.addEventListener('change', (event) => {
    selectedHistorySnapshotIndex = Number(event.target?.value);
    renderFullStateHistory(ctx);
  });
  document.getElementById('bs-bt-history-diff-only')?.addEventListener('change', () => renderFullStateHistory(ctx));
  document.querySelectorAll('#bs-biotracker-settings [data-theme-option]').forEach((node) =>
    node.addEventListener('click', () => {
      const nextTheme = node.dataset.themeOption || 'retro';
      // TT 下 host context 偶发未就绪：主题切换是纯 UI 操作，不该因设置读写失败而整个失效
      let settings = null;
      try {
        settings = getSettings(ctx);
      } catch (error) {
        console.error('[BS BioTracker] getSettings failed on theme switch, applying without persistence', error);
      }
      if (settings) {
        settings.theme = nextTheme;
        try {
          saveSettings(ctx);
        } catch (error) {
          console.error('[BS BioTracker] saveSettings failed on theme switch', error);
        }
        applyTheme(settings);
      } else {
        applyTheme({ theme: nextTheme, deviceSize: 'phone', fontSize: 'standard' });
      }
      setView('theme');
    }),
  );
  // iPhone 主题的三项自订：与主题切换同样容错，设置读写失败也要让 UI 先套用
  const commitIphoneSetting = (mutate) => {
    let settings = null;
    try {
      settings = getSettings(ctx);
    } catch (error) {
      console.error('[BS BioTracker] getSettings failed on iphone customization', error);
      return;
    }
    mutate(settings);
    try {
      saveSettings(ctx);
    } catch (error) {
      console.error('[BS BioTracker] saveSettings failed on iphone customization', error);
    }
    applyTheme(settings);
  };
  document.querySelectorAll('#bs-biotracker-settings [data-backlight-option]').forEach((node) =>
    node.addEventListener('click', () => {
      commitIphoneSetting((settings) => {
        const theme = String(settings.theme || '');
        if (!THEME_BACKLIGHTS[theme]?.includes(node.dataset.backlightOption)) return;
        const saved = settings.themeBacklight && typeof settings.themeBacklight === 'object' ? settings.themeBacklight : {};
        settings.themeBacklight = { ...saved, [theme]: node.dataset.backlightOption };
      });
    }),
  );
  document.querySelectorAll('#bs-biotracker-settings [data-iphone-base-option]').forEach((node) =>
    node.addEventListener('click', () => {
      const next = String(node.dataset.iphoneBaseOption) === 'dark' ? 'dark' : 'light';
      commitIphoneSetting((settings) => { settings.iphoneBase = next; });
    }),
  );
  document.querySelectorAll('#bs-biotracker-settings [data-iphone-accent-option]').forEach((node) =>
    node.addEventListener('click', () => {
      const next = normalizeIphoneAccent(node.dataset.iphoneAccentOption);
      commitIphoneSetting((settings) => { settings.iphoneAccent = next; });
    }),
  );
  document.getElementById('bs-bt-iphone-accent')?.addEventListener('input', (event) => {
    const next = normalizeIphoneAccent(event.target?.value);
    commitIphoneSetting((settings) => { settings.iphoneAccent = next; });
  });
  document.querySelectorAll('#bs-biotracker-settings [data-iphone-case-option]').forEach((node) =>
    node.addEventListener('click', () => {
      const next = normalizeIphoneCase(node.dataset.iphoneCaseOption);
      commitIphoneSetting((settings) => { settings.iphoneCase = next; });
    }),
  );
  document.getElementById('bs-bt-iphone-case')?.addEventListener('input', (event) => {
    const next = normalizeIphoneCase(event.target?.value);
    commitIphoneSetting((settings) => { settings.iphoneCase = next; });
  });
  document.getElementById('bs-bt-iphone-font')?.addEventListener('change', (event) => {
    const raw = String(event.target?.value || 'system');
    const next = IPHONE_FONT_STACKS[raw] ? raw : 'system';
    commitIphoneSetting((settings) => { settings.iphoneFont = next; });
  });
  document.querySelectorAll('#bs-biotracker-settings [data-device-size-option]').forEach((node) =>
    node.addEventListener('click', () => {
      const settings = getSettings(ctx);
      settings.deviceSize = String(node.dataset.deviceSizeOption || 'phone') === 'tablet' ? 'tablet' : 'phone';
      saveSettings(ctx);
      applyTheme(settings);
      setView('theme');
      ensureModalPosition(document.getElementById('bs-biotracker-modal'));
    }),
  );
  document.querySelectorAll('#bs-biotracker-settings [data-sphere-size-option]').forEach((node) =>
    node.addEventListener('click', () => {
      const settings = getSettings(ctx);
      settings.sphereSize = String(node.dataset.sphereSizeOption || 'standard').trim();
      saveSettings(ctx);
      applyTheme(settings);
      // 换了大小，位置要重新夹进视窗
      const sphere = document.getElementById('bs-bt-floating-sphere');
      if (sphere && sphere.style.display !== 'none') restoreFloatingSpherePositionForElement(sphere);
    }),
  );
  document.getElementById('bs-bt-sphere-always')?.addEventListener('change', (event) => {
    const settings = getSettings(ctx);
    settings.sphereAlways = event.currentTarget.checked;
    saveSettings(ctx);
  });
  document.querySelectorAll('#bs-biotracker-settings [data-font-size-option]').forEach((node) =>
    node.addEventListener('click', () => {
      const settings = getSettings(ctx);
      const nextFontSize = String(node.dataset.fontSizeOption || 'standard').trim();
      settings.fontSize = ['compact', 'standard', 'large'].includes(nextFontSize) ? nextFontSize : 'standard';
      saveSettings(ctx);
      applyTheme(settings);
      setView('theme');
    }),
  );
  // 讯号格（1.6.2）：最近一次请求失败、日志里也有那一笔时，点它直接看日志（日志的「设定 API」再回系统页）；其余照旧进系统页
  // 请求失败后第一次点讯号格先看那笔失败的日志；同一笔只自动开一次，再点就进 SYSTEM 改设定
  // （之前每次都开日志，要等下一次请求成功才进得去，连线设定坏着就一直进不去）
  document.getElementById('bs-bt-system-button')?.addEventListener('click', () => {
    const failed = getConnectionSignal().state === 'fail' ? getLatestFailedApiLogId() : 0;
    if (failed && failed !== signalLogShownId) {
      signalLogShownId = failed;
      openApiLogViewer(failed);
      updateSignalIndicator();
    } else setView('system');
  });
  document.getElementById('bs-bt-track-open-api-log')?.addEventListener('click', () => openApiLogViewer(getLatestFailedApiLogId()));
  setApiLogSettingsHandler(async () => {
    await ensureModal(ctx);
    openModal(ctx);
    setView('system');
  });
  // 每次请求结束更新讯号格
  globalThis.addEventListener?.(CONNECTION_SIGNAL_EVENT, () => updateSignalIndicator());
  let steampunkSteamTimer = null;
  document.getElementById('bs-bt-home-button')?.addEventListener('click', () => {
    const panel = document.getElementById(PANEL_ID);
    const bar = panel?.querySelector('.bs-bt-physical-buttons');
    if (panel?.classList.contains('theme-steampunk') && !panel.classList.contains('bs-bt-static-motion') && bar) {
      bar.classList.remove('is-steam-venting');
      void bar.offsetWidth;
      bar.classList.add('is-steam-venting');
      clearTimeout(steampunkSteamTimer);
      steampunkSteamTimer = setTimeout(() => bar.classList.remove('is-steam-venting'), 950);
    }
    setView('home');
  });
  document.getElementById('bs-bt-track-back')?.addEventListener('click', () => setView('track-list'));
  // 统一追踪页底部的「变量」入口及表单事件委派
  const trackContentEl = document.getElementById('bs-bt-track-content');
  trackContentEl?.addEventListener('change', (event) => {
    if (event.target.matches('[data-egg-recipient]')) updateEggRecipient(event.target);
  });
  trackContentEl?.addEventListener('toggle', (event) => {
    rememberPouchToggle(event);
    if (event.target?.classList?.contains('bs-bt-track-sire-fetuses')) sireFetusesOpen = event.target.open;
    const reserveKey = event.target?.getAttribute?.('data-sire-reserve-details');
    if (reserveKey) sireCycleDetailsOpenByOwner.set(reserveKey, Boolean(event.target.open));
  }, true);
  trackContentEl?.addEventListener('click', (event) => {
    if (handlePouchClick(ctx, event)) return;
    const quick = event.target?.closest?.('[data-egg-quick-action]');
    if (quick) {
      event.preventDefault();
      quickEggCare(ctx, quick);
      return;
    }
    const eggButton = event.target?.closest?.('[data-egg-action]');
    if (eggButton) {
      event.preventDefault();
      const rawMember = eggButton.getAttribute('data-egg-member');
      const parsedMember = rawMember !== null && rawMember !== '' ? Number(rawMember) : null;
      const feedbackNode = eggButton.closest('.bs-bt-hatching-eggs')?.querySelector('[data-egg-feedback]') || null;
      applyManualEggAction(ctx, {
        eggId: eggButton.getAttribute('data-egg-id'),
        action: eggButton.getAttribute('data-egg-action'),
        memberId: Number.isInteger(parsedMember) ? parsedMember : null,
        feedbackNode,
      });
      return;
    }
    const careApplyBtn = event.target?.closest?.('[data-egg-care-apply]');
    if (careApplyBtn) {
      event.preventDefault();
      applyManualEggCare(ctx, careApplyBtn.getAttribute('data-egg-care-apply'), careApplyBtn.closest('[data-egg-manage]'));
      return;
    }
    const repairBtn = event.target?.closest?.('[data-egg-repair]');
    if (repairBtn) {
      event.preventDefault();
      applyManualEggRepair(ctx, repairBtn.getAttribute('data-egg-id'), repairBtn.getAttribute('data-egg-repair'));
      return;
    }
    const transferApplyBtn = event.target?.closest?.('[data-egg-transfer-apply]');
    if (transferApplyBtn) {
      event.preventDefault();
      applyManualEggTransfer(ctx, transferApplyBtn.getAttribute('data-egg-transfer-apply'), transferApplyBtn.closest('[data-egg-manage]'));
      return;
    }
    if (event.target?.closest?.('[data-nest-create]')) {
      event.preventDefault();
      const name = String(document.getElementById('bs-bt-new-nest-name')?.value || '').trim();
      if (!name) {
        globalThis.toastr?.warning?.('请输入新巢穴名称。', '[BS BioTracker]');
        return;
      }
      applyManualNestAction(ctx, 'create', { name });
      return;
    }
    const nestDeviceBtn = event.target?.closest?.('[data-nest-device]');
    if (nestDeviceBtn) {
      event.preventDefault();
      applyManualNestAction(ctx, 'device', {
        nestId: nestDeviceBtn.getAttribute('data-nest-id'),
        heat: nestDeviceBtn.getAttribute('data-nest-device'),
      });
      return;
    }
    const nestRenameBtn = event.target?.closest?.('[data-nest-rename]');
    if (nestRenameBtn) {
      event.preventDefault();
      const current = nestRenameBtn.getAttribute('data-nest-name') || '';
      const next = typeof globalThis.prompt === 'function' ? globalThis.prompt('输入新的巢穴名称：', current) : null;
      if (next && next.trim() && next.trim() !== current) {
        applyManualNestAction(ctx, 'rename', { nestId: nestRenameBtn.getAttribute('data-nest-rename'), name: next.trim() });
      }
      return;
    }
    const nestRemoveBtn = event.target?.closest?.('[data-nest-remove]');
    if (nestRemoveBtn) {
      event.preventDefault();
      const nestName = nestRemoveBtn.getAttribute('data-nest-name') || nestRemoveBtn.getAttribute('data-nest-remove');
      if (typeof globalThis.confirm !== 'function' || globalThis.confirm(`确定删除巢穴「${nestName}」？巢内待孵蛋会留在原位环境。`)) {
        applyManualNestAction(ctx, 'remove', { nestId: nestRemoveBtn.getAttribute('data-nest-remove') });
      }
      return;
    }
    const button = event.target?.closest?.('[data-character-full-state]');
    if (button) showFullState(ctx, button.dataset.characterFullState);
    const sireFullBtn = event.target?.closest?.('[data-sire-full-state]');
    if (sireFullBtn) showFullStateSire(ctx, sireFullBtn.dataset.sireFullState);
    const sireButton = event.target?.closest?.('[data-fetus-sire]');
    if (sireButton) {
      event.preventDefault();
      openSireFromFetusCard(ctx, sireButton.dataset.fetusSire, sireButton.dataset.fetusEmbryo);
    }
  });
  trackContentEl?.addEventListener('change', (event) => {
    const awareBox = event.target?.closest?.('[data-egg-aware-toggle]');
    if (awareBox instanceof HTMLInputElement) {
      applyManualEggAwareness(
        ctx,
        awareBox.getAttribute('data-egg-aware-toggle'),
        awareBox.getAttribute('data-egg-aware-person'),
        awareBox.checked,
      );
    }
  });
  document.getElementById('bs-bt-api-profile-select')?.addEventListener('change', (event) => {
    const name = String(event.target?.value || '');
    if (!name) return;
    try {
      const settings = getSettings(ctx);
      applyApiProfile(settings, name);
      saveSettings(ctx);
      applySettingsToForm(ctx);
      renderApiProfileSelect(settings, name);
      const nameInput = document.getElementById('bs-bt-api-profile-name');
      if (nameInput) nameInput.value = name;
      setConnectStatus('已切换配置组，需要时重新连接拉取模型');
      globalThis.toastr?.success?.(`[BS BioTracker] 已套用配置组「${name}」`);
    } catch (error) {
      globalThis.toastr?.error?.(String(error?.message || error), '[BS BioTracker]');
    }
  });
  document.getElementById('bs-bt-api-profile-save')?.addEventListener('click', () => {
    const name = String(document.getElementById('bs-bt-api-profile-name')?.value || '').trim();
    try {
      readSettingsFromForm(ctx);
      const settings = getSettings(ctx);
      const exists = (settings.apiProfiles || []).some((profile) => profile.name === name);
      if (exists && globalThis.confirm && !globalThis.confirm(`已有配置组「${name}」，要用当前设置覆盖吗？`)) return;
      saveApiProfile(settings, name);
      saveSettings(ctx);
      renderApiProfileSelect(settings, name);
      globalThis.toastr?.success?.(`[BS BioTracker] 已${exists ? '覆盖' : '保存'}配置组「${name}」`);
    } catch (error) {
      globalThis.toastr?.warning?.(String(error?.message || error), '[BS BioTracker]');
    }
  });
  document.getElementById('bs-bt-api-profile-delete')?.addEventListener('click', () => {
    const name = String(document.getElementById('bs-bt-api-profile-select')?.value || document.getElementById('bs-bt-api-profile-name')?.value || '').trim();
    if (!name) {
      globalThis.toastr?.warning?.('[BS BioTracker] 请先选择要删除的配置组');
      return;
    }
    if (globalThis.confirm && !globalThis.confirm(`确定删除配置组「${name}」？当前连接设置不受影响。`)) return;
    try {
      const settings = getSettings(ctx);
      deleteApiProfile(settings, name);
      saveSettings(ctx);
      renderApiProfileSelect(settings);
      globalThis.toastr?.success?.(`[BS BioTracker] 已删除配置组「${name}」`);
    } catch (error) {
      globalThis.toastr?.error?.(String(error?.message || error), '[BS BioTracker]');
    }
  });
  document.getElementById('bs-bt-model-list')?.addEventListener('change', (event) => {
    const nextModel = String(event.target?.value || '').trim();
    if (!nextModel) return;
    const modelInput = document.getElementById('bs-bt-model');
    if (modelInput) modelInput.value = nextModel;
  });
  // 「?」与说明连结改在插件内的阅读器打开本机 docs；按住修饰键或中键仍照原样去 GitHub
  const docViewer = createDocViewer(document.getElementById('bs-bt-doc-viewer'));
  document.addEventListener('click', (event) => {
    const link = event.target?.closest?.('#bs-biotracker-settings a[href]');
    if (!link || link.closest('#bs-bt-doc-viewer') || event.ctrlKey || event.metaKey || event.shiftKey || event.button) return;
    const doc = parseDocHref(link.getAttribute('href'));
    if (!doc) return;
    event.preventDefault();
    docViewer.show(doc.path, doc.anchor);
  });
  // 追踪页会整段重绘，存入角色库按钮也用委派监听
  document.addEventListener('click', (event) => {
    const trigger = event.target?.closest?.('.bs-bt-library-save');
    if (!trigger) return;
    event.preventDefault();
    const name = String(trigger.dataset.libraryName || '').trim();
    if (name) saveToLibraryFromTrack(ctx, trigger.dataset.libraryKind === 'sire' ? 'sire' : 'egg', name);
  });
  // 追踪页会整段重绘，族谱按钮用委派监听
  document.addEventListener('click', (event) => {
    const trigger = event.target?.closest?.('.bs-bt-lineage-open');
    if (!trigger) return;
    event.preventDefault();
    const centerName = String(trigger.dataset.lineageCenter || '').trim();
    if (centerName) openLineageWindow(ctx, centerName);
  });
  document.addEventListener('input', (event) => {
    // 端点预览跟着网址、模型、Key 一起变：Gemini 原生格式的模型在路径里，Google AI Studio 的 Key 在查询串里
    if (['bs-bt-api-url', 'bs-bt-model', 'bs-bt-api-key'].includes(event.target?.id)) updateApiEndpointPreview();
  });
  document.addEventListener('change', (event) => {
    if (event.target?.id === 'bs-bt-api-format') {
      updateApiEndpointPreview();
      try { readSettingsFromForm(ctx); saveSettings(ctx); } catch {}
      console.log('[BS BioTracker] apiFormat changed ->', normalizeApiFormat(event.target?.value));
    }
    if (event.target?.id === 'bs-bt-host-fallback') {
      try { readSettingsFromForm(ctx); saveSettings(ctx); } catch {}
    }
  });
  document.getElementById('bs-bt-tracker-preset-list')?.addEventListener('change', async () => {
    readSettingsFromForm(ctx);
    saveSettings(ctx);
    const settings = getSettings(ctx);
    const selectedValue = String(document.getElementById('bs-bt-tracker-preset-list')?.value || '').trim();
    const targetPresetName = settings?.useStPresetForAsync
      ? resolveTrackerPresetName(selectedValue, true)
      : resolveTrackerPresetName(selectedValue, false);
    await renderPromptToggles(ctx, targetPresetName).catch((error) => {
      console.error('[BS BioTracker] renderPromptToggles failed', error);
    });
  });
  document.getElementById('bs-bt-refresh-presets')?.addEventListener('click', async (event) => {
    const button = event.currentTarget;
    if (button.disabled) return;
    setButtonBusy(button, true, '刷新中...');
    try {
      await refreshTrackerPresetPage(ctx).catch((error) => {
        console.error('[BS BioTracker] refreshTrackerPresetPage failed', error);
      });
    } finally {
      setButtonBusy(button, false, '刷新预设列表');
    }
  });
  document.getElementById('bs-bt-custom-race-template')?.addEventListener('change', (event) => {
    const template = String(event.target?.value || '人类');
    fillCustomRaceIconSelect(document.getElementById('bs-bt-custom-race-icon'), ALL_BUILTIN_RACES.includes(template) ? template : getCustomRaceIconRace(template) || '人类');
  });
  document.getElementById('bs-bt-custom-race-create')?.addEventListener('click', () => runWorldSettingAction(ctx, async () => {
    try { await createCustomRaceFromPanel(ctx); } catch (error) { setCustomRaceStatus(error.message, 'error'); }
  }));
  document.getElementById('bs-bt-custom-race-export')?.addEventListener('click', () => {
    try { exportCustomRaceToPanel(); } catch (error) { setCustomRaceStatus(error.message, 'error'); }
  });
  document.getElementById('bs-bt-custom-race-import')?.addEventListener('click', () => runWorldSettingAction(ctx, async () => {
    try { await importCustomRaceFromPanel(ctx); } catch (error) { setCustomRaceStatus(error.message, 'error'); }
  }));
  document.getElementById('bs-bt-race-select')?.addEventListener('change', (event) => {
    selectedRaceEncyclopedia = String(event.target?.value || '');
    racePhysiologyEditorOpen = false;
    renderRaceEncyclopediaPage(ctx);
  });
  bindCalendarEditor(ctx);
  bindDrugEditor(ctx);
  bindStoryCalendarPage(ctx);
  document.getElementById('bs-bt-world-setting-target')?.addEventListener('change', () => {
    calendarEditorDirty = false;
    drugEditorDirty = false;
    closeRacePhysiologyEditor();
    closeDerivedTypeEditor();
    renderRaceEncyclopediaPage(ctx);
  });
  document.getElementById('bs-bt-card-baseline-reset')?.addEventListener('click', () => runWorldSettingAction(ctx, async () => {
    calendarEditorDirty = false;
    drugEditorDirty = false;
    await saveEncyclopediaPatch(ctx, { worldBaselinePrompt: undefined, raceCatalogSelection: undefined, reproductiveSettings: undefined, realisticWorld: undefined, specialTools: undefined, calendar: undefined, drugCatalog: undefined });
    globalThis.toastr?.success?.('已清除卡片基准覆盖，沿用全域。');
  }));
  document.getElementById('bs-bt-catalog-checklist')?.addEventListener('change', (event) => {
    const input = event.target;
    if (!(input instanceof HTMLInputElement) || !input.dataset.catalogName) return;
    runWorldSettingAction(ctx, () => setRaceCatalogEntryIncluded(ctx, input.dataset.catalogKind === 'derived' ? 'derived' : 'race', input.dataset.catalogName, input.checked));
  });
  document.getElementById('bs-bt-catalog-checklist')?.addEventListener('click', (event) => {
    const button = event.target instanceof Element ? event.target.closest('[data-catalog-group]') : null;
    if (button) runWorldSettingAction(ctx, () => toggleRaceCatalogGroup(ctx, Number(button.getAttribute('data-catalog-group'))));
  });
  document.getElementById('bs-bt-realistic-world')?.addEventListener('change', (event) => {
    const checked = event.target instanceof HTMLInputElement && event.target.checked;
    runWorldSettingAction(ctx, () => saveEncyclopediaPatch(ctx, { realisticWorld: checked }));
  });
  document.querySelectorAll('[data-special-tool]').forEach((input) => input.addEventListener('change', () => {
    const key = input.getAttribute('data-special-tool');
    const checked = input instanceof HTMLInputElement && input.checked;
    // 卡片只存改过的那一项，其余照旧沿用全域
    runWorldSettingAction(ctx, () => saveEncyclopediaPatch(ctx, (current) => ({ specialTools: { ...(current?.specialTools || {}), [key]: checked } })));
  }));
  document.getElementById('bs-bt-race-catalog-select-all')?.addEventListener('click', () => runWorldSettingAction(ctx, async () => {
    await saveRaceCatalogSelection(ctx, {
      races: [...getRaceEncyclopediaList()],
      derivedTypes: [...DERIVED_ENCYCLOPEDIA_LIST],
    });
    globalThis.toastr?.success?.('[BS BioTracker] 已将全部种族与衍生类型加入提示词名录');
  }));
  document.getElementById('bs-bt-race-catalog-clear-all')?.addEventListener('click', () => runWorldSettingAction(ctx, async () => {
    await saveRaceCatalogSelection(ctx, { races: [], derivedTypes: [] });
    globalThis.toastr?.success?.('[BS BioTracker] 已清空提示词名录勾选');
  }));
  const applyWorldPreset = (mode) => runWorldSettingAction(ctx, async () => {
    const select = document.getElementById('bs-bt-world-preset-select');
    const preset = select instanceof HTMLSelectElement ? getWorldPreset(select.value) : null;
    if (!preset) return;
    const settings = getEncyclopediaEditorSettings(ctx);
    const currentSelection = getRaceCatalogSelection(settings);
    const nextSelection = applyRaceCatalogPreset(currentSelection, preset.id, { mode });
    if (!nextSelection) return;
    const withDrugs = document.getElementById('bs-bt-world-preset-with-drugs');
    const syncDrugs = !(withDrugs instanceof HTMLInputElement) || withDrugs.checked;
    const patch = { raceCatalogSelection: nextSelection };
    if (mode !== 'append') patch.realisticWorld = preset.realisticWorld === true;
    let drugCount = 0;
    if (syncDrugs) {
      const baseDrugs = Array.isArray(settings?.drugCatalog) ? settings.drugCatalog : DEFAULT_DRUG_CATALOG;
      const nextDrugs = applyDrugCatalogPreset(baseDrugs, preset.id, { mode });
      if (nextDrugs) {
        patch.drugCatalog = nextDrugs;
        drugCount = nextDrugs.length;
        drugEditorDirty = false;
      }
      if (mode !== 'append') {
        const nextRepro = applyReproductiveSettingsPreset(settings?.reproductiveSettings, preset.id);
        if (nextRepro) patch.reproductiveSettings = nextRepro;
        patch.specialTools = {
          ...normalizeSpecialTools(settings?.specialTools),
          reproductiveDrugs: preset.reproductiveDrugs !== false,
        };
      }
    }
    await saveEncyclopediaPatch(ctx, patch);
    const drugToast = syncDrugs
      ? `、${drugCount === 0 ? '无药单（禁用生殖药物）' : `${drugCount} 种药`}${mode !== 'append' ? '与避孕／魔药基准' : ''}`
      : '';
    globalThis.toastr?.success?.(
      `[BS BioTracker] 已${mode === 'append' ? '追加' : '套用'}「${preset.label}」：${preset.realisticWorld && mode !== 'append' ? '写实世界' : `${nextSelection.races.length} 族、${nextSelection.derivedTypes.length} 衍生`}${drugToast}。`,
    );
  });
  document.getElementById('bs-bt-world-preset-select')?.addEventListener('change', updateWorldPresetHints);
  document.getElementById('bs-bt-world-preset-apply')?.addEventListener('click', () => applyWorldPreset('replace'));
  document.getElementById('bs-bt-world-preset-append')?.addEventListener('click', () => applyWorldPreset('append'));
  document.getElementById('bs-bt-initial-cognition-add')?.addEventListener('click', addInitialCognitionRow);
  document.getElementById('bs-bt-reproductive-save')?.addEventListener('click', () => runWorldSettingAction(ctx, async () => {
      const reproductiveSettings = readReproductiveControls(getEncyclopediaEditorSettings(ctx));
      await saveEncyclopediaPatch(ctx, { reproductiveSettings });
      globalThis.toastr?.success?.('生殖世界基准已保存。');
  }));
  document.getElementById('bs-bt-world-baseline-save')?.addEventListener('click', () => runWorldSettingAction(ctx, async () => {
    const value = document.getElementById('bs-bt-world-baseline-prompt')?.value || '';
    await saveWorldBaselinePrompt(ctx, value);
    globalThis.toastr?.success?.('[BS BioTracker] 世界基准提示词已保存');
  }));
  document.getElementById('bs-bt-tracker-worldbook-mode')?.addEventListener('change', async () => {
    readSettingsFromForm(ctx);
    syncWorldbookFilterInput(ctx);
    try {
      await refreshWorldbookFilterPage(ctx);
    } catch (error) {
      console.error('[BS BioTracker] refreshWorldbookFilterPage after mode change failed', error);
    }
  });
  document.getElementById('bs-bt-worldbook-filter-input')?.addEventListener('change', async (event) => {
    const names = parseWorldbookExcludeNamesInput(String(event.target?.value || ''));
    if (normalizeWorldbookMode(getSettings(ctx).trackerWorldbookMode) === 'allowlist_all') saveWorldbookIncludeNamesFromList(ctx, names);
    else saveWorldbookExcludeNamesFromList(ctx, names);
    try {
      await refreshWorldbookFilterPage(ctx);
    } catch (error) {
      console.error('[BS BioTracker] refreshWorldbookFilterPage after filter change failed', error);
    }
  });
  document.querySelectorAll('#bs-bt-worldbook-scope-tabs [data-worldbook-scope-tab]').forEach((node) => {
    node.addEventListener('click', () => setWorldbookScopeTab(node.dataset.worldbookScopeTab));
  });
  document.getElementById('bs-bt-global-worldbook-filter-input')?.addEventListener('change', async (event) => {
    const names = parseWorldbookExcludeNamesInput(String(event.target?.value || ''));
    if (normalizeWorldbookMode(getSettings(ctx).trackerWorldbookMode) === 'allowlist_all') saveGlobalWorldbookIncludeNamesFromList(ctx, names);
    else saveGlobalWorldbookExcludeNamesFromList(ctx, names);
    try {
      await refreshWorldbookFilterPage(ctx);
    } catch (error) {
      console.error('[BS BioTracker] refreshWorldbookFilterPage after global filter change failed', error);
    }
  });
  document.getElementById('bs-bt-worldbook-entry-search')?.addEventListener('input', (event) => {
    worldbookEntrySearch = String(event.target?.value || '').trim();
    renderWorldbookEntryList(ctx, latestWorldbookEntries);
  });
  document.getElementById('bs-bt-global-worldbook-entry-search')?.addEventListener('input', (event) => {
    globalWorldbookEntrySearch = String(event.target?.value || '').trim();
    renderWorldbookEntryList(ctx, latestGlobalWorldbookEntries, { scope: 'global' });
  });
  document.getElementById('bs-bt-derived-select')?.addEventListener('change', (event) => {
    selectedDerivedEncyclopedia = String(event.target?.value || '');
    derivedTypeEditorOpen = false;
    renderRaceEncyclopediaPage(ctx);
  });
  document.getElementById('bs-bt-derived-open-editor')?.addEventListener('click', () => {
    if (!selectedDerivedEncyclopedia) return;
    setEncyclopediaSubpage('derived');
    scrollEncyclopediaToTop();
    derivedTypeEditorOpen = true;
    renderRaceEncyclopediaPage(ctx);
  });
  document.getElementById('bs-bt-derived-editor-close')?.addEventListener('click', closeDerivedTypeEditor);
  document.getElementById('bs-bt-derived-editor-modal')?.addEventListener('click', (event) => {
    if (event.target === event.currentTarget) closeDerivedTypeEditor();
  });
  document.getElementById('bs-bt-derived-save-override')?.addEventListener('click', () => runWorldSettingAction(ctx, async () => {
    const name = selectedDerivedEncyclopedia;
    await saveDerivedTypeOverrideFromEditor(ctx);
    globalThis.toastr?.success?.(`[BS BioTracker] 已保存 ${name} 的衍生参数覆盖`);
  }));
  document.getElementById('bs-bt-derived-reset-override')?.addEventListener('click', () => runWorldSettingAction(ctx, async () => {
    const name = selectedDerivedEncyclopedia;
    await resetDerivedTypeOverride(ctx);
    globalThis.toastr?.success?.(`[BS BioTracker] 已清除 ${name} 的当前范围覆盖`);
  }));
  document.getElementById('bs-bt-race-open-editor')?.addEventListener('click', () => {
    setEncyclopediaSubpage('race');
    scrollEncyclopediaToTop();
    openRacePhysiologyEditor(ctx);
  });
  document.getElementById('bs-bt-race-editor-close')?.addEventListener('click', () => {
    closeRacePhysiologyEditor();
  });
  document.getElementById('bs-bt-race-editor-modal')?.addEventListener('click', (event) => {
    if (event.target === event.currentTarget) closeRacePhysiologyEditor();
  });
  document.getElementById('bs-bt-race-use-human')?.addEventListener('click', () => {
    copyHumanPhysiologyToEditor();
    const status = document.getElementById('bs-bt-race-editor-status');
    if (status) status.textContent = '已填入人类数值，点击“保存覆盖”后生效。';
  });
  document.getElementById('bs-bt-race-save-override')?.addEventListener('click', () => runWorldSettingAction(ctx, async () => {
    await saveRacePhysiologyOverrideFromEditor(ctx, 'diff');
    globalThis.toastr?.success?.(`[BS BioTracker] 已保存 ${selectedRaceEncyclopedia} 的种族参数覆盖`);
  }));
  document.getElementById('bs-bt-race-reset-override')?.addEventListener('click', () => runWorldSettingAction(ctx, async () => {
    await resetRacePhysiologyOverride(ctx);
    globalThis.toastr?.success?.(`[BS BioTracker] 已清除 ${selectedRaceEncyclopedia} 的当前范围覆盖`);
  }));
  document.getElementById('bs-bt-override-list')?.addEventListener('click', (event) => {
    const button = event.target?.closest?.('[data-override-name]');
    if (!button) return;
    const name = String(button.dataset.overrideName || '');
    runWorldSettingAction(ctx, async () => {
      await clearOverrideEntry(ctx, String(button.dataset.overrideKind || 'race'), name);
      globalThis.toastr?.success?.(`[BS BioTracker] 已清除 ${name} 的当前范围覆写`);
    });
  });
  document.getElementById('bs-bt-override-clear-all')?.addEventListener('click', () => runWorldSettingAction(ctx, async () => {
    await clearAllOverrideEntries(ctx);
    globalThis.toastr?.success?.('[BS BioTracker] 已清除全部种族与衍生参数覆写');
  }));
  document.getElementById('bs-bt-connect')?.addEventListener('click', async () => {
    readSettingsFromForm(ctx);
    await connectAndLoadModels(ctx);
  });
  // 总开关与自动追踪切了立即生效，不必再按「保存设置」：总开关同时决定要不要注入状态
  document.getElementById('bs-bt-enabled')?.addEventListener('change', (event) => {
    const settings = getSettings(ctx);
    settings.enabled = Boolean(event.currentTarget?.checked);
    saveSettings(ctx);
    updateMainFlowPrompt(ctx);
    globalThis.toastr?.info?.(settings.enabled
      ? '[BS BioTracker] 已启用：注入状态并追踪'
      : '[BS BioTracker] 已停用：不注入状态、不追踪，资料保留');
  });
  document.getElementById('bs-bt-time-flow')?.addEventListener('change', (event) => {
    const settings = getSettings(ctx);
    settings.timeFlowEnabled = Boolean(event.currentTarget?.checked);
    saveSettings(ctx);
    globalThis.toastr?.info?.(settings.timeFlowEnabled
      ? '[BS BioTracker] 时间恢复推进'
      : '[BS BioTracker] 时间已冻结：追踪不再推进时间，其余照常结算');
  });
  document.getElementById('bs-bt-auto-track')?.addEventListener('change', (event) => {
    const settings = getSettings(ctx);
    settings.autoTrackEnabled = Boolean(event.currentTarget?.checked);
    saveSettings(ctx);
    globalThis.toastr?.info?.(settings.autoTrackEnabled
      ? '[BS BioTracker] 已开启自动追踪：AI 回复后自动分析'
      : '[BS BioTracker] 已关闭自动追踪：只在手动分析时追踪，状态注入照常');
  });
  // 修改后重追判断：追踪页勾选后显示入口，接口设置在单开的一页，各栏改完即存
  document.getElementById('bs-bt-edit-gate-back')?.addEventListener('click', () => setView('track-list'));
  document.getElementById('bs-bt-track-skip-latest')?.addEventListener('change', (event) => {
    const settings = getSettings(ctx);
    settings.trackSkipLatest = Boolean(event.currentTarget?.checked);
    renderEditGateStatus(settings);
    saveSettings(ctx);
  });
  document.getElementById('bs-bt-edit-gate-enabled')?.addEventListener('change', (event) => {
    const settings = getSettings(ctx);
    settings.editGateEnabled = Boolean(event.currentTarget?.checked);
    saveSettings(ctx);
    renderEditGateStatus(settings);
  });
  document.getElementById('bs-bt-retrack-edit')?.addEventListener('change', (event) => {
    const settings = getSettings(ctx);
    settings.retrackOnEdit = event.currentTarget.checked;
    saveSettings(ctx);
    renderEditGateStatus(settings);
  });
  document.getElementById('bs-bt-edit-example')?.addEventListener('change', (event) => {
    document.getElementById('bs-bt-edit-custom').hidden = event.currentTarget.value !== 'custom';
    document.getElementById('bs-bt-edit-gate-test-status').textContent = '';
  });
  const editGateFields = [
    ['bs-bt-edit-gemini-key', 'editGeminiKey'],
    ['bs-bt-edit-gemini-model', 'editGeminiModel'],
    ['bs-bt-edit-openai-decisions-key', 'editOpenAIDecisionsKey'],
    ['bs-bt-edit-openai-decisions-model', 'editOpenAIDecisionsModel'],
    ['bs-bt-edit-source', 'editGateSource'], ['bs-bt-edit-chat-url', 'editChatUrl'],
    ['bs-bt-edit-chat-key', 'editChatKey'], ['bs-bt-edit-chat-model', 'editChatModel'],
    ['bs-bt-edit-gate-url', 'editGateApiUrl'], ['bs-bt-edit-gate-key', 'editGateApiKey'], ['bs-bt-edit-gate-model', 'editGateModel']];
  const readEditGateFields = () => {
    const settings = getSettings(ctx);
    for (const [id, key] of editGateFields) {
      const node = document.getElementById(id);
      if (node) settings[key] = String(node.value || '').trim();
    }
    return settings;
  };
  const saveStatus = document.getElementById('bs-bt-edit-saved');
  document.getElementById('bs-bt-edit-save')?.addEventListener('click', async () => {
    renderEditGateStatus(readEditGateFields());
    try {
      await saveSettingsNow(ctx);
      if (saveStatus) saveStatus.textContent = '决策配置已保存。';
    } catch {
      if (saveStatus) saveStatus.textContent = '保存失败，请重试。';
    }
  });
  for (const [id] of editGateFields) {
    document.getElementById(id)?.addEventListener('change', () => {
      const settings = readEditGateFields();
      saveSettings(ctx);
      renderEditGateStatus(settings);
    });
  }
  // 高级参数：超出范围或清空时规整后写回输入框
  for (const [id, key, normalize] of [
    ['bs-bt-edit-gate-keep-floors', 'editGateKeepFloors', normalizeEditGateKeepFloors],
    ['bs-bt-edit-gate-threshold', 'editGateThresholdPercent', normalizeEditGateThresholdPercent],
  ]) {
    const node = document.getElementById(id);
    node?.addEventListener('change', () => {
      const settings = getSettings(ctx);
      settings[key] = normalize(node.value);
      node.value = String(settings[key]);
      saveSettings(ctx);
    });
  }
  document.getElementById('bs-bt-edit-gate-test')?.addEventListener('click', async (event) => {
    const button = event.currentTarget;
    const status = document.getElementById('bs-bt-edit-gate-test-status');
    const settings = readEditGateFields();
    saveSettings(ctx);
    renderEditGateStatus(settings);
    const show = (text, kind = '') => {
      if (!status) return;
      status.dataset.kind = kind;
      status.textContent = text;
    };
    if (!isEditGateConfigured(settings)) {
      show(settings.editGateSource === 'gemini' ? '请填写 Google AI Studio API Key。' : '请先配置所选决策来源。', 'error');
      return;
    }
    const examples = {
      style: ['雨滴落在屋顶上。', '雨点轻敲屋顶。', false],
      image: ['窗外下着雨。她在看书。', '窗外下着雨。<image tags="rain, window">她在看书。', false],
      time: ['一小时后，她醒了。', '一天后，她醒了。', true],
      clothes: ['她穿着大衣走进房间。', '她脱下大衣走进房间。', true],
      custom: ['before', 'after'].map(id => document.getElementById('bs-bt-edit-' + id).value),
    };
    const [before, after, expected] = examples[document.getElementById('bs-bt-edit-example').value];
    if (before === after) return show('请输入不同的修改前后内容。', 'error');
    if (button) button.disabled = true;
    show('正在判断这组修改……');
    const startedAt = Date.now();
    try {
      const decision = await requestEditGateDecision(settings, before, after);
      const [topic, score] = Object.entries(decision.scores).sort((a, b) => b[1] - a[1])[0];
      const result = decision.retrack ? '重新追踪' : '沿用上次结果';
      const mismatch = expected !== undefined && expected !== decision.retrack;
      show(`判断为${result}${mismatch ? '（与预期不符）' : ''}，最高分为${EDIT_GATE_TOPIC_LABELS[topic] || topic} ${Math.round(score * 100)}%，用时 ${Date.now() - startedAt} 毫秒。`, mismatch ? 'error' : '');
    } catch (error) {
      show(`测试失败：${String(error?.message || error)}`, 'error');
    } finally {
      if (button) button.disabled = false;
    }
  });
  document.getElementById('bs-bt-open-api-log')?.addEventListener('click', () => openApiLogViewer());
  document.getElementById('bs-bt-save')?.addEventListener('click', () => {
    readSettingsFromForm(ctx);
    globalThis.toastr?.success?.('[BS BioTracker] 设置已保存');
  });
  document.getElementById('bs-bt-womb-animation')?.addEventListener('change', (event) => {
    syncStaticMotionClass(Boolean(event.currentTarget?.checked));
  });
  document.getElementById('bs-bt-temperature-mode')?.addEventListener('change', () => {
    syncTemperatureInput();
  });
  document.getElementById('bs-bt-worldbook-clear-all')?.addEventListener('click', async () => {
    try {
      await clearCurrentWorldbookExcludeSelections(ctx);
      syncWorldbookFilterInput(ctx);
      const mode = normalizeWorldbookMode(getSettings(ctx).trackerWorldbookMode);
      globalThis.toastr?.success?.(mode === 'allowlist_all'
        ? '[BS BioTracker] 已清空角色可参考条目文本框'
        : '[BS BioTracker] 已清空角色可排除条目文本框');
    } catch (error) {
      console.error('[BS BioTracker] clearCurrentWorldbookExcludeSelections failed', error);
      globalThis.toastr?.error?.(String(error?.message || error), '[BS BioTracker]');
    }
  });
  document.getElementById('bs-bt-global-worldbook-clear-all')?.addEventListener('click', async () => {
    try {
      await clearCurrentGlobalWorldbookSelections(ctx);
      syncWorldbookFilterInput(ctx);
      const mode = normalizeWorldbookMode(getSettings(ctx).trackerWorldbookMode);
      globalThis.toastr?.success?.(mode === 'allowlist_all'
        ? '[BS BioTracker] 已清空全域可参考条目文本框'
        : '[BS BioTracker] 已清空全域可排除条目文本框');
    } catch (error) {
      console.error('[BS BioTracker] clearCurrentGlobalWorldbookSelections failed', error);
      globalThis.toastr?.error?.(String(error?.message || error), '[BS BioTracker]');
    }
  });
  document.querySelectorAll('#bs-bt-register-tabs [data-register-tab]').forEach((node) => {
    node.addEventListener('click', () => {
      setRegisterTab(String(node.getAttribute('data-register-tab') || 'registry'));
    });
  });
  document.querySelectorAll('#bs-bt-register-role-tabs [data-register-role]').forEach((node) => {
    node.addEventListener('click', () => {
      const nextRole = normalizeRegisterRole(node.getAttribute('data-register-role'));
      const rawName = String(document.getElementById('bs-bt-register-name')?.value || '').trim();
      const targetName = resolveRegistryTargetName(ctx, rawName);
      if (targetName) {
        registerDraftStore.save(getChatKey(ctx), targetName, captureRegisterDraftFromDom(ctx));
      }
      selectedRegisterRole = nextRole;
      syncRegisterRoleUi();
      syncRegisterModeBanner(ctx);
    });
  });
  document.querySelectorAll('[data-register-frame-preset]').forEach((node) => {
    node.addEventListener('click', () => {
      const val = Number(node.getAttribute('data-register-frame-preset'));
      if (!Number.isFinite(val)) return;
      setOverrideSlider('bs-bt-register-frame', val);
    });
  });
  document.getElementById('bs-bt-register-mood-enabled')?.addEventListener('change', (event) => {
    const checked = Boolean(event.target?.checked);
    registerMoodManuallyToggled = true;
    const sliders = document.getElementById('bs-bt-register-mood-sliders');
    if (sliders) sliders.classList.toggle('is-muted', !checked);
    const rawName = String(document.getElementById('bs-bt-register-name')?.value || '').trim();
    const targetName = resolveRegistryTargetName(ctx, rawName);
    const chatState = getChatState(ctx, getSettings(ctx));
    if (targetName && resolvePersonIdentity(chatState, targetName).canonicalKind) {
      setCharacterMoodEnabled(chatState, targetName, checked);
      recordChatStateSnapshot(ctx, chatState, { reason: 'register_mood_toggle' });
      saveSettings(ctx);
      renderStatusPanel(ctx);
      renderFullStatePage(ctx);
      updateMainFlowPrompt(ctx);
    }
  });
  for (const [id, action] of [
    ['bs-bt-card-skills-import', 'import'], ['bs-bt-card-skills-save', 'save'], ['bs-bt-card-skills-remove', 'remove'],
  ]) {
    document.getElementById(id)?.addEventListener('click', async () => {
      const buttons = ['bs-bt-card-skills-import', 'bs-bt-card-skills-save', 'bs-bt-card-skills-remove'].map(key => document.getElementById(key)).filter(Boolean);
      if (buttons.some(button => button.disabled)) return;
      buttons.forEach(button => { button.disabled = true; });
      try {
        await hydrateChatStateFromHost(ctx, getSettings(ctx));
        if (!isHostChatStateConfirmed(ctx)) throw new Error('聊天状态尚未载入，请稍后重试。');
        const settings = getSettings(ctx);
        const chatState = getChatState(ctx, settings);
        if (!isSkillSystemEnabled(settings)) throw new Error('技能系统已关闭。');
        if (action === 'import') {
          const result = importCardSkillSeed(ctx, settings, chatState, { manual: true });
          if (!result.applied) throw new Error('角色卡没有可带入的技能种子。');
          recordChatStateSnapshot(ctx, chatState, { reason: 'manual_card_skill_seed' });
          saveSettings(ctx);
          setSkillCatalogStatus(`已从角色卡带入 ${result.created} 个新技能；同名沿用现有定义。`);
        } else {
          await updateCardSettings(ctx, { skills: action === 'save' ? exportCardSkillSeed(chatState) : undefined });
          setSkillCatalogStatus(action === 'save' ? '技能图鉴与基准已存到角色卡。' : '已清除卡片技能种子，聊天技能保留。');
        }
        renderSkillCatalogPage(ctx);
        updateMainFlowPrompt(ctx);
      } catch (error) { setSkillCatalogStatus(error.message, true); }
      finally { buttons.forEach(button => { button.disabled = false; }); }
    });
  }
  document.getElementById('bs-bt-skill-definition-add')?.addEventListener('click', () => {
    const nameNode = document.getElementById('bs-bt-skill-definition-name');
    const descriptionNode = document.getElementById('bs-bt-skill-definition-description');
    const settings = getSettings(ctx);
    const chatState = getChatState(ctx, settings);
    const result = applyToolCall(chatState, {
      name: 'bsRegisterSkillDefinition',
      arguments: {
        name: String(nameNode?.value || '').trim(),
        description: String(descriptionNode?.value || '').trim(),
      },
    });
    if (!result.applied) {
      setSkillCatalogStatus(result.message, true);
      return;
    }
    recordChatStateSnapshot(ctx, chatState, { reason: 'manual_skill_definition' });
    saveSettings(ctx);
    if (nameNode) nameNode.value = '';
    if (descriptionNode) descriptionNode.value = '';
    renderSkillCatalogPage(ctx);
    updateMainFlowPrompt(ctx);
    setSkillCatalogStatus(result.message);
  });
  document.getElementById('bs-bt-skill-catalog-list')?.addEventListener('click', (event) => {
    const deleteButton = event.target.closest('[data-skill-definition-delete]');
    if (deleteButton) {
      event.preventDefault();
      event.stopPropagation();
      if (!deleteButton.disabled) deleteSkillDefinitionFromCatalog(ctx, Number(deleteButton.getAttribute('data-skill-definition-delete')));
      return;
    }
    const card = event.target.closest('[data-skill-definition-open]');
    if (!card) return;
    selectedSkillDefinitionId = Number(card.getAttribute('data-skill-definition-open')) || 0;
    renderSkillCatalogPage(ctx);
  });
  document.getElementById('bs-bt-skill-preset-development')?.addEventListener('click', () => importSkillPreset(ctx, 'development'));
  document.getElementById('bs-bt-skill-preset-behavior')?.addEventListener('click', () => importSkillPreset(ctx, 'behavior'));
  document.getElementById('bs-bt-skill-baseline-save')?.addEventListener('click', () => saveSkillBaselinePrompt(ctx));
  document.getElementById('bs-bt-skill-catalog-list')?.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    if (event.target.closest('[data-skill-definition-delete]')) return;
    const card = event.target.closest('[data-skill-definition-open]');
    if (!card) return;
    event.preventDefault();
    selectedSkillDefinitionId = Number(card.getAttribute('data-skill-definition-open')) || 0;
    renderSkillCatalogPage(ctx);
  });
  document.getElementById('bs-bt-skill-detail-back')?.addEventListener('click', () => {
    selectedSkillDefinitionId = 0;
    renderSkillCatalogPage(ctx);
  });
  document.getElementById('bs-bt-skill-detail-save')?.addEventListener('click', () => saveSkillDefinitionEdit(ctx));
  document.getElementById('bs-bt-skill-detail-characters')?.addEventListener('change', (event) => {
    const target = event.target;
    if (!(target instanceof Element) || !target.matches('[data-character-skill-level], [data-character-skill-exp]')) return;
    const setStatus = (message, isError = false) => {
      const node = document.getElementById('bs-bt-character-skill-status');
      if (!node) return;
      node.textContent = String(message || '');
      node.dataset.state = isError ? 'error' : 'normal';
    };
    try {
      const row = target.closest('[data-character-skill-row]');
      const [kind, rawSkillId] = String(row?.getAttribute('data-character-skill-row') || '').split(':');
      const skillId = Number(rawSkillId);
      const listKey = kind === 'talent' ? 'talents' : 'skills';
      const level = Number(row?.querySelector('[data-character-skill-level]')?.value);
      const exp = Number(row?.querySelector('[data-character-skill-exp]')?.value);
      const characterCard = target.closest('[data-character-skill-character]');
      const characterName = String(characterCard?.getAttribute('data-character-skill-character') || '').trim();
      if (characterCard?.getAttribute('data-skill-holder') === 'sire') {
        applyManualSireSkillChange(ctx, characterName, listKey, { skillId, level, exp, isTalent: kind === 'talent' });
        setStatus(`已自动更新精方 ${characterName} 的${kind === 'talent' ? '天赋' : '技能'}。`);
        return;
      }
      applyManualCharacterSkillChange(ctx, characterName, (config) => {
        const index = config[listKey].findIndex((entry) => Number(entry.skillId) === skillId);
        const meansAbsent = kind === 'talent' ? level === 0 && exp === 0 : level <= 0;
        if (meansAbsent) {
          if (index >= 0) config[listKey].splice(index, 1);
          return;
        }
        const nextEntry = { skillId, level, exp };
        if (index < 0) config[listKey].push(nextEntry);
        else config[listKey][index] = nextEntry;
      }, 'manual_character_skill_auto_update');
      setStatus(`已自动更新 ${characterName} 的${kind === 'talent' ? '天赋' : '技能'}。`);
    } catch (error) {
      setStatus(String(error?.message || error), true);
    }
  });
  document.getElementById('bs-bt-register-skill-generate')?.addEventListener('click', () => generateRegistrySkillSetup(ctx));
  document.getElementById('bs-bt-register-skill-write')?.addEventListener('click', () => writeRegistrySkillSetup(ctx));
  document.getElementById('bs-bt-register-outfit-generate')?.addEventListener('click', () => generateRegistryOutfit(ctx));
  document.getElementById('bs-bt-register-outfit-write')?.addEventListener('click', () => writeRegistryOutfit(ctx));
  document.getElementById('bs-bt-register-source')?.addEventListener('change', () => syncRegisterChildSourceFields(ctx));
  setupRegisterGestationSlider();
  setupRegisterOutletSelects();
  bindOverrideSliders();
  bindRangeFill();
  syncRegisterRoleUi();
  document.getElementById('bs-bt-register-name')?.addEventListener('input', () => {
    handleRegisterNameChanged(ctx);
  });
  document.querySelectorAll('#bs-bt-encyclopedia-tabs [data-encyclopedia-tab]').forEach((node) => {
    node.addEventListener('click', () => {
      closeRacePhysiologyEditor();
      closeDerivedTypeEditor();
      setEncyclopediaSubpage(String(node.dataset.encyclopediaTab || 'race'));
      scrollEncyclopediaToTop();
    });
  });
  document.getElementById('bs-bt-wardrobe-prep-run')?.addEventListener('click', () => runWardrobePrepInference(ctx));
  document.getElementById('bs-bt-wardrobe-prep-apply')?.addEventListener('click', () => applyWardrobePrep(ctx));
  document.getElementById('bs-bt-diary-generate')?.addEventListener('click', () => generateRegistryDiary(ctx));
  document.getElementById('bs-bt-diary-apply')?.addEventListener('click', () => applyRegistryDiary(ctx));
  // 勾了才展开该项的设定，收起来时六项就只是一份可读的清单
  document.querySelector('.bs-bt-special-fetus')?.addEventListener('change', (event) => {
    const toggle = event.target;
    if (!(toggle instanceof HTMLInputElement)) return;
    const key = String(toggle.getAttribute('data-special-toggle') || '');
    if (!key) return;
    const body = document.querySelector(`[data-special-body="${key}"]`);
    if (body) body.hidden = !toggle.checked;
    if (toggle.checked) body?.querySelector('input')?.focus();
  });

  const applySharedPostRegisterOverrides = (chatState, name, sharedPayload, { isSupplemental = false, preservedShared = null } = {}) => {
    const identity = resolvePersonIdentity(chatState, name);
    if (!identity.canonicalKind) return;
    if (preservedShared && identity.hasEgg && identity.character?.profile) {
      // 精方补登卵方：保留原有共用体态、心情开关、常驻心情、衣柜、日记与认知纪录
      const base = identity.character.profile.base;
      for (const key of ['physique', 'frame', 'muscle', 'build', 'bust', 'hip', 'bodyChangedAtMinute']) {
        if (preservedShared.body[key] !== undefined && preservedShared.body[key] !== null) base[key] = preservedShared.body[key];
      }
      if (preservedShared.display) identity.character.profile.display = preservedShared.display;
      if (preservedShared.wardrobe) identity.character.profile.wardrobe = preservedShared.wardrobe;
      if (preservedShared.outfit) identity.character.profile.outfit = preservedShared.outfit;
      if (Array.isArray(preservedShared.diary) && preservedShared.diary.length) identity.character.profile.diary = preservedShared.diary;
      if (Array.isArray(preservedShared.cognitionRecords) && preservedShared.cognitionRecords.length) identity.character.profile.cognitionRecords = preservedShared.cognitionRecords;
      if (preservedShared.psychology) identity.character.profile.psychology = preservedShared.psychology;
      if (preservedShared.immune && typeof preservedShared.immune.metabolism === 'boolean') {
        identity.character.profile.immune = { ...(identity.character.profile.immune || {}), metabolism: preservedShared.immune.metabolism };
      }
      return;
    }
    if (isSupplemental) return;
    if (sharedPayload.bodyOverrides) {
      writeSharedBodyBaseline(chatState, name, sharedPayload.bodyOverrides);
    }
    setCharacterMoodEnabled(chatState, name, sharedPayload.moodEnabled);
    if (sharedPayload.normalMoodOverrides) {
      const targetHolder = identity.hasEgg
        ? identity.character.profile
        : (identity.sire.profile = identity.sire.profile && typeof identity.sire.profile === 'object' ? identity.sire.profile : {});
      targetHolder.psychology = targetHolder.psychology && typeof targetHolder.psychology === 'object' ? targetHolder.psychology : {};
      targetHolder.psychology.version = 183;
      targetHolder.psychology.constant = {
        ...(targetHolder.psychology.constant || {}),
        ...sharedPayload.normalMoodOverrides,
      };
    }
  };

  const registerFromForm = async ({ bundle = false, bodyOnly = false } = {}) => {
    if (isRegistryOperationPending('register') || isRegistryOperationPending('registerBundle')) {
      globalThis.toastr?.info?.('[BS BioTracker] 注册请求正在进行中，请等待完成');
      return;
    }
    const formValues = getRegisterFormValues(ctx);
    const currentChatState = getChatState(ctx, getSettings(ctx));
    const validation = validateAndBuildRegisterPayload(formValues, { chatState: currentChatState, ctx });
    if (!validation.ok) {
      setRegisterStatus(validation.error, true);
      globalThis.toastr?.warning?.(validation.error, '[BS BioTracker]');
      return;
    }
    const { role, mode, shared, egg, sire } = validation.payload;
    const targetName = shared.targetName;
    if (bodyOnly && !currentChatState?.characters?.[targetName]?.initialized) {
      setRegisterStatus(`「只补身材」需要已注册的角色：${targetName}`, true);
      return;
    }
    readSettingsFromForm(ctx);

    // 优先走核心正式统一注册入口 runPersonRegistry（含卵方、精方、双身份与双向补登，整批验证与失败自动回滚）
    if (!bodyOnly && CORE_INTEGRATION.personRegistry) {
      const opKey = bundle ? 'registerBundle' : 'register';
      const identityArg = mode === 'supplement-sire' ? 'sire' : mode === 'supplement-egg' ? 'egg' : role;
      const busyMessage = mode === 'supplement-sire'
        ? `正在为 ${targetName} 补登精方身份...`
        : mode === 'supplement-egg'
          ? `正在为 ${targetName} 补登卵方身份...`
          : role === 'sire'
            ? `正在注册精方 ${targetName}...`
            : role === 'dual'
              ? `正在注册双身份角色 ${targetName}...`
              : `正在注册 ${targetName}${bundle ? `（含${getRegisterBundleParts().map((part) => part.label).join('、')}）` : ''}...`;
      beginRegistryOperation(opKey, busyMessage);
      try {
        const prefill = pendingSirePrefill?.name === targetName ? pendingSirePrefill : null;
        const childSource = getSelectedRegisterChildSource(ctx);
        const bundleOptions = bundle ? {
          outfitPrompt: String(document.getElementById('bs-bt-register-outfit-prompt')?.value || '').trim(),
          diaryWritingPrompt: String(document.getElementById('bs-bt-diary-writing-prompt')?.value || '').trim(),
          requestedDate: String(document.getElementById('bs-bt-diary-date')?.value || '').trim(),
          skillPrompt: String(document.getElementById('bs-bt-register-skill-prompt')?.value || '').trim(),
        } : undefined;
        const bundleReport = {};
        const isSupplement = mode === 'supplement-sire' || mode === 'supplement-egg';
        const person = await runPersonRegistryShared(ctx, {
          identity: identityArg,
          needSpeedMultiplier: shared.needSpeedMultiplier ?? null,
          targetName,
          declaredRace: shared.declaredRace,
          customNotes: shared.customNotes,
          ...(isSupplement ? {} : {
            body: shared.bodyOverrides || undefined,
            mood: {
              enabled: shared.moodEnabled,
              ...(shared.normalMoodOverrides ? { constant: shared.normalMoodOverrides } : {}),
            },
          }),
          ...(egg ? {
            egg: {
              initialCognitionRecords: shared.initialCognitionRecords,
              sourceChild: shared.sourceChild,
              specialFetus: egg.specialFetus || null,
              useGestationModifier: Boolean(egg.useGestationModifier),
              sheathOffset: egg.sheathOffset ?? null,
              outletLayout: egg.outletLayout ?? null,
              pouch: shared.pouch,
              spermStorage: egg.spermStorage ?? null,
              eggQuality: egg.eggQuality ?? null,
              birthday: shared.birthday,
              ...(egg.useGestationModifier ? { gestationModifierMultiplier: egg.gestationModifierMultiplier, gestationTargetDays: egg.gestationTargetDays } : {}),
              laborSpeedMultiplier: egg.laborSpeedMultiplier ?? null,
            },
          } : {}),
          ...(sire ? {
            sire: {
              ...(!isSupplement && identityArg === 'sire' && typeof shared.pouch === 'boolean' ? { pouch: shared.pouch } : {}),
              ...(sire.spermQuality != null ? { spermQuality: sire.spermQuality } : {}),
              ...(sire.swordOffset != null ? { swordOffset: sire.swordOffset } : {}),
              ...(sire.semenVolume != null ? { semenVolume: sire.semenVolume } : {}),
              ...(prefill ? { prefill } : {}),
              ...(childSource ? { sourceChild: { motherName: childSource.motherName, childIndex: childSource.childIndex } } : {}),
              ...(shared.birthday ? { birthday: shared.birthday } : {}),
            },
          } : {}),
          ...(bundleOptions ? { bundle: bundleOptions, bundleReport } : {}),
        });
        pendingSirePrefill = null;
        registerDraftStore.clearPerson(getChatKey(ctx), person?.name || targetName);
        resetPoller(ctx, trackerDeps);
        renderStatusPanel(ctx);
        renderFullStatePage(ctx);
        renderSkillCatalogPage(ctx);
        renderRegisterChildSourceOptions(ctx);
        syncRegisterModeBanner(ctx);
        updateMainFlowPrompt(ctx);
        const resolvedName = person?.name || targetName;
        const missingSpecial = person?.character ? describeMissingSpecialFetus(egg?.specialFetus || null, person.character) : '';
        const bundleNote = bundle ? describeRegistryBundle(ctx, resolvedName, bundleReport) : '';
        const followupPages = getRegisterBundleParts().map((part) => part.page);
        setRegisterStatus([
          mode === 'supplement-sire' ? `已为 ${resolvedName} 补登精方身份，原有共用资料、衣柜、日记与心情均已保留。`
            : mode === 'supplement-egg' ? `已为 ${resolvedName} 补登卵方身份，既有共用资料已保留。`
              : role === 'sire' ? `精方注册完成：${resolvedName}。`
                : role === 'dual' ? `双身份注册完成：${resolvedName}。`
                  : `注册完成：${resolvedName}。`,
          bundleNote || (mode !== 'supplement-sire' && followupPages.length ? `可到${followupPages.join('、')}继续设定。` : ''),
          missingSpecial,
        ].filter(Boolean).join(' '));
        globalThis.toastr?.success?.(`[BS BioTracker] 已完成 ${resolvedName} 的注册`);
      } catch (error) {
        console.error('[BS BioTracker] registerFromForm failed', error);
        const message = String(error?.message || error);
        setRegisterStatus(message, true);
        toastOperationFailure(error);
      } finally {
        endRegistryOperation(opKey);
      }
      return;
    }

    // 以下为独立 UI 分支未合入核心 runPersonRegistry 时的兼容路径（或 bodyOnly）
    // 卵方补登精方：不重跑卵方或重建共用资料，只新增精方一侧
    if (mode === 'supplement-sire' && sire) {
      const herBase = currentChatState.characters[targetName]?.profile?.base || {};
      const previous = getSireRecord(currentChatState, targetName);
      const result = upsertSireRecord(currentChatState, targetName, {
        spermQuality: sire.spermQuality ?? previous?.spermQuality ?? 1,
        swordOffset: sire.swordOffset ?? previous?.swordOffset ?? 0,
        semenVolume: sire.semenVolume ?? previous?.semenVolume ?? 1,
        ...(previous ? {} : getRaceSwordSuggestion(herBase.race || '人类', herBase.bloodline || null, herBase)),
      });
      if (!result.applied) {
        setRegisterStatus(result.message, true);
        return;
      }
      recordChatStateSnapshot(ctx, currentChatState, { reason: 'registry_supplement_sire' });
      saveSettings(ctx);
      resetPoller(ctx, trackerDeps);
      renderStatusPanel(ctx);
      renderFullStatePage(ctx);
      renderRegisterChildSourceOptions(ctx);
      syncRegisterModeBanner(ctx);
      updateMainFlowPrompt(ctx);
      setRegisterStatus(`已为 ${targetName} 补登精方身份，原有共用资料、衣柜、日记与心情均已保留。`);
      globalThis.toastr?.success?.(`[BS BioTracker] 已为 ${targetName} 补登精方身份`);
      return;
    }

    const opKey = bundle ? 'registerBundle' : 'register';
    const busyMessage = bodyOnly
      ? `正在补 ${targetName} 的身材...`
      : mode === 'supplement-egg'
        ? `正在为 ${targetName} 补登卵方身份...`
        : role === 'sire'
          ? `正在注册精方 ${targetName}...`
          : role === 'dual'
            ? `正在注册双身份角色 ${targetName}...`
            : `正在注册 ${targetName}${bundle ? `（含${getRegisterBundleParts().map((part) => part.label).join('、')}）` : ''}...`;
    beginRegistryOperation(opKey, busyMessage);

    // 若为精方补登卵方，先拍下原有共用资料（优先读 sire.profile，兼容平面栏位），防止补登过程覆盖既有体态/日记/心情/衣柜
    const existingSireBefore = mode === 'supplement-egg' ? structuredClone(getSireRecord(currentChatState, targetName)) : null;
    const existingSireProfile = existingSireBefore?.profile && typeof existingSireBefore.profile === 'object' ? existingSireBefore.profile : existingSireBefore;
    const existingSireBase = existingSireProfile?.base && typeof existingSireProfile.base === 'object' ? existingSireProfile.base : existingSireBefore;
    const preservedShared = existingSireBefore
      ? {
        body: {
          physique: existingSireBase?.physique ?? existingSireBefore.physique,
          frame: existingSireBase?.frame ?? existingSireBefore.frame,
          muscle: existingSireBase?.muscle ?? existingSireBefore.muscle,
          build: existingSireBase?.build ?? existingSireBefore.build,
          bust: existingSireBase?.bust ?? existingSireBefore.bust,
          hip: existingSireBase?.hip ?? existingSireBefore.hip,
          bodyChangedAtMinute: existingSireBase?.bodyChangedAtMinute ?? existingSireBefore.bodyChangedAtMinute,
        },
        display: existingSireProfile?.display ?? existingSireBefore.display,
        wardrobe: existingSireProfile?.wardrobe ?? existingSireBefore.wardrobe,
        outfit: existingSireProfile?.outfit ?? existingSireBefore.outfit,
        diary: existingSireProfile?.diary ?? existingSireBefore.diary,
        cognitionRecords: existingSireProfile?.cognitionRecords ?? existingSireBefore.cognitionRecords,
        psychology: existingSireProfile?.psychology ?? existingSireBefore.psychology,
        immune: existingSireProfile?.immune ?? existingSireBefore.immune,
      }
      : null;

    const hadEggBefore = Boolean(currentChatState?.characters?.[targetName]);
    try {
      if (role === 'sire' && sire && !egg) {
        const prefill = pendingSirePrefill?.name === targetName ? pendingSirePrefill : null;
        const childSource = getSelectedRegisterChildSource(ctx);
        if (childSource?.child?.registeredAs) {
          throw new Error(`这个孩子已经注册为 ${childSource.child.registeredAs}。`);
        }
        const extracted = await runRegistrySireExtraction(ctx, {
          targetName,
          declaredRace: shared.declaredRace,
          userInstruction: shared.customNotes,
          prefill,
          sourceChild: childSource ? { motherName: childSource.motherName, childIndex: childSource.childIndex } : null,
          birthday: shared.birthday,
        });
        const latest = getChatState(ctx, getSettings(ctx));
        const current = getSireRecord(latest, targetName);
        const result = upsertSireRecord(latest, targetName, {
          race: shared.declaredRace,
          age: extracted.age ?? current?.age ?? prefill?.age ?? null,
          bodySize: extracted.bodySize ?? current?.bodySize ?? prefill?.bodySize ?? null,
          spermQuality: sire.spermQuality ?? extracted.spermQuality ?? current?.spermQuality ?? 1,
          swordOffset: sire.swordOffset ?? extracted.swordOffset ?? current?.swordOffset ?? 0,
          semenVolume: sire.semenVolume ?? extracted.semenVolume ?? current?.semenVolume ?? 1,
          ...(current ? {} : getRaceSwordSuggestion(shared.declaredRace)),
          ...(extracted.sword || {}),
          isHere: extracted.isHere,
          ...(current?.virginity === undefined || (current.virginity === FIRST_PARTNER_UNKNOWN && extracted.virginity) ? { virginity: extracted.virginity } : {}),
          ...(current?.latestSexPartner ? {} : { latestSexPartner: extracted.latestSexPartner }),
          ...(current?.emotionalMates ? {} : { emotionalMates: extracted.emotionalMates }),
          ...(current?.marriageMates ? {} : { marriageMates: extracted.marriageMates }),
          ...(extracted.talents !== null ? { talents: extracted.talents } : {}),
          ...(extracted.skills !== null && extracted.skills !== undefined ? { skills: extracted.skills } : {}),
          descriptions: extracted.descriptions.length > 0
            ? extracted.descriptions
            : (current?.descriptions?.normalDescription || []).map((entry) => ({ name: entry.name, value: entry.value })),
        });
        if (!result.applied) throw new Error(result.message || '精方建档失败');
        applySharedPostRegisterOverrides(latest, targetName, shared);
        if (childSource) {
          applyRegistryChildToSire(latest, targetName, { motherName: childSource.motherName, childIndex: childSource.childIndex });
        }
        pendingSirePrefill = null;
        registerDraftStore.clearPerson(getChatKey(ctx), targetName);
        recordChatStateSnapshot(ctx, latest, { reason: 'registry_sire' });
        saveSettings(ctx);
        resetPoller(ctx, trackerDeps);
        renderStatusPanel(ctx);
        renderFullStatePage(ctx);
        renderSkillCatalogPage(ctx);
        renderRegisterChildSourceOptions(ctx);
        syncRegisterModeBanner(ctx);
        updateMainFlowPrompt(ctx);
        setRegisterStatus(`精方注册完成：${targetName}。`);
        globalThis.toastr?.success?.(`[BS BioTracker] 已注册精方 ${targetName}`);
        return;
      }

      // 卵方或双身份注册
      const bundleOptions = bundle ? {
        outfitPrompt: String(document.getElementById('bs-bt-register-outfit-prompt')?.value || '').trim(),
        diaryWritingPrompt: String(document.getElementById('bs-bt-diary-writing-prompt')?.value || '').trim(),
        requestedDate: String(document.getElementById('bs-bt-diary-date')?.value || '').trim(),
        skillPrompt: String(document.getElementById('bs-bt-register-skill-prompt')?.value || '').trim(),
      } : null;
      const bundleReport = {};
      const character = await runRegistry(ctx, {
        targetName,
        customNotes: shared.customNotes,
        initialCognitionRecords: shared.initialCognitionRecords,
        declaredRace: shared.declaredRace,
        sourceChild: shared.sourceChild,
        specialFetus: egg?.specialFetus || null,
        useGestationModifier: Boolean(egg?.useGestationModifier),
        sheathOffset: egg?.sheathOffset ?? null,
        outletLayout: egg?.outletLayout ?? null,
        pouch: shared.pouch,
        spermStorage: egg?.spermStorage ?? null,
        eggQuality: egg?.eggQuality ?? null,
        birthday: shared.birthday,
        bodyOverrides: shared.bodyOverrides,
        bodyOnly,
        ...(egg?.useGestationModifier ? { gestationModifierMultiplier: egg.gestationModifierMultiplier, gestationTargetDays: egg.gestationTargetDays } : {}),
        laborSpeedMultiplier: egg?.laborSpeedMultiplier ?? null,
        needSpeedMultiplier: shared.needSpeedMultiplier ?? null,
        ...(bundleOptions ? { bundle: bundleOptions, bundleReport } : {}),
      });
      const latest = getChatState(ctx, getSettings(ctx));
      applySharedPostRegisterOverrides(latest, character.name, shared, {
        isSupplemental: mode === 'supplement-egg',
        preservedShared,
      });

      if (role === 'dual' && sire) {
        const herBase = latest.characters[character.name]?.profile?.base || {};
        const previousSire = getSireRecord(latest, character.name);
        const sireRes = upsertSireRecord(latest, character.name, {
          spermQuality: sire.spermQuality ?? previousSire?.spermQuality ?? 1,
          swordOffset: sire.swordOffset ?? previousSire?.swordOffset ?? 0,
          semenVolume: sire.semenVolume ?? previousSire?.semenVolume ?? 1,
          ...(previousSire ? {} : getRaceSwordSuggestion(herBase.race || '人类', herBase.bloodline || null, herBase)),
        });
        if (!sireRes.applied) {
          // 双身份原子回滚：若精方建档失败且卵方是本次新建的，清除卵方避免只建一半
          if (!hadEggBefore) delete latest.characters[character.name];
          throw new Error(sireRes.message || '双身份精方侧建档失败，已回滚');
        }
      }
      saveSettings(ctx);
      registerDraftStore.clearPerson(getChatKey(ctx), character.name);
      renderStatusPanel(ctx);
      renderFullStatePage(ctx);
      renderSkillCatalogPage(ctx);
      renderRegisterChildSourceOptions(ctx);
      syncRegisterModeBanner(ctx);
      updateMainFlowPrompt(ctx);
      const missingSpecial = describeMissingSpecialFetus(egg?.specialFetus || null, character);
      const bundleNote = bundle ? describeRegistryBundle(ctx, character.name, bundleReport) : '';
      const followupPages = getRegisterBundleParts().map((part) => part.page);
      setRegisterStatus([
        bodyOnly ? `身材已更新：${character.name}。`
          : mode === 'supplement-egg' ? `已为 ${character.name} 补登卵方身份，既有共用资料已保留。`
            : role === 'dual' ? `双身份注册完成：${character.name}。`
              : `注册完成：${character.name}。`,
        bundleNote || (followupPages.length ? `可到${followupPages.join('、')}继续设定。` : ''),
        missingSpecial,
      ].filter(Boolean).join(' '));
      globalThis.toastr?.success?.(`[BS BioTracker] 已注册 ${character.name}`);
    } catch (error) {
      console.error('[BS BioTracker] registerFromForm failed', error);
      const message = String(error?.message || error);
      setRegisterStatus(message, true);
      toastOperationFailure(error);
    } finally {
      endRegistryOperation(opKey);
    }
  };
  document.getElementById('bs-bt-register-run')?.addEventListener('click', () => registerFromForm());
  document.getElementById('bs-bt-register-run-bundle')?.addEventListener('click', () => registerFromForm({ bundle: true }));
  document.getElementById('bs-bt-register-run-body')?.addEventListener('click', () => registerFromForm({ bodyOnly: true }));
  document.getElementById('bs-bt-library-import')?.addEventListener('click', () => importFromLibrary(ctx));
  document.getElementById('bs-bt-library-delete')?.addEventListener('click', () => deleteFromLibrary(ctx));
  document.querySelector('#bs-bt-view-register .bs-bt-race-picker-wrap')?.addEventListener('click', (event) => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    const pickerButton = target.closest('[data-race-picker-target]');
    if (pickerButton) {
      const inputId = String(pickerButton.getAttribute('data-race-picker-target') || '');
      if (racePaletteState.isOpen && racePaletteState.targetInputId === inputId) closeRacePalettePopover();
      else openRacePalettePopover(inputId);
      refreshRegisterRacePalette();
      return;
    }
    const removeButton = target.closest('[data-race-remove-index]');
    if (removeButton && isRegisterRaceTarget(racePaletteState.targetInputId)) {
      const index = Number(removeButton.getAttribute('data-race-remove-index'));
      if (Number.isInteger(index) && index >= 0) {
        removeRacePaletteTag(racePaletteState, index);
        refreshRegisterRacePalette();
      }
      return;
    }
    const actionButton = target.closest('[data-race-action]');
    if (!actionButton || !isRegisterRaceTarget(racePaletteState.targetInputId)) return;
    const action = String(actionButton.getAttribute('data-race-action') || '');
    if (action === 'append') {
      const raceName = String(racePaletteState.selectedRace || '').trim();
      const subtype = String(racePaletteState.subtype || '').trim();
      const raceTag = raceName ? `${raceName}${subtype ? `-${subtype}` : ''}` : '';
      if (!raceTag) {
        globalThis.toastr?.warning?.('[BS BioTracker] 请先选择种族');
        return;
      }
      appendRacePaletteTag(racePaletteState, raceTag);
      racePaletteState.selectedRace = '人类';
      racePaletteState.subtype = '';
      refreshRegisterRacePalette();
      return;
    }
    if (action === 'cancel') {
      closeRacePalettePopover();
      refreshRegisterRacePalette();
      return;
    }
    if (action === 'confirm') {
      const descriptor = buildRacePaletteDescriptor(racePaletteState);
      if (!descriptor) {
        globalThis.toastr?.warning?.('[BS BioTracker] 请先加入至少一个种族 tag');
        return;
      }
      const input = document.getElementById('bs-bt-register-race');
      if (input) { input.value = descriptor; input.dispatchEvent(new Event('change', { bubbles: true })); }
      closeRacePalettePopover();
      refreshRegisterRacePalette();
    }
  });
  document.querySelector('#bs-bt-view-register .bs-bt-race-picker-wrap')?.addEventListener('change', (event) => {
    const target = event.target;
    if (!(target instanceof HTMLSelectElement) || !isRegisterRaceTarget(racePaletteState.targetInputId)) return;
    if (target.id === 'bs-bt-race-derived') racePaletteState.selectedDerivedType = String(target.value || '');
    if (target.id === 'bs-bt-race-primary') racePaletteState.selectedRace = String(target.value || '人类');
    refreshRegisterRacePalette();
  });
  document.querySelector('#bs-bt-view-register .bs-bt-race-picker-wrap')?.addEventListener('input', (event) => {
    const target = event.target;
    if (!(target instanceof HTMLInputElement) || !isRegisterRaceTarget(racePaletteState.targetInputId)) return;
    if (target.id === 'bs-bt-race-derived-subtype') racePaletteState.derivedSubtype = String(target.value || '');
    if (target.id === 'bs-bt-race-subtype') racePaletteState.subtype = String(target.value || '');
  });
  document.getElementById('bs-bt-run')?.addEventListener('click', async (event) => {
    const button = event.currentTarget;
    if (button.disabled) return;
    if (!getSettings(ctx).enabled) {
      globalThis.toastr?.warning?.('[BS BioTracker] 已停用（系统页总开关），不会分析');
      return;
    }
    try {
      setButtonBusy(button, true, '分析请求发送中...');
      globalThis.toastr?.info?.('[BS BioTracker] 开始手动发送分析请求...');
      readSettingsFromForm(ctx);
      const result = await runTracker(ctx, trackerDeps, 'manual');
      if (result?.skipped && result.reason === 'already_running') {
        globalThis.toastr?.info?.('[BS BioTracker] 已有一轮追踪正在执行，本次未重复发送');
      } else if (result?.skipped && result.reason === 'empty_chat') {
        globalThis.toastr?.warning?.('[BS BioTracker] 当前对话没有可分析的消息');
      } else if (result?.skipped && result.reason === 'no_registered_targets') {
        globalThis.toastr?.warning?.('[BS BioTracker] 尚无已注册角色，无法发送追踪请求');
      }
    } finally {
      setButtonBusy(button, false, '立即分析当前对话');
    }
  });
  document.getElementById('bs-bt-full-state-unregister')?.addEventListener('click', () => {
    if (!selectedFullStateName) return;
    openFullStateConfirm(ctx);
  });
  document.getElementById('bs-bt-full-state-apply')?.addEventListener('click', () => {
    applyFullStateManualEdit(ctx);
  });
  document.getElementById('bs-bt-full-state-reset')?.addEventListener('click', () => {
    renderSelectedFullStateEditor(ctx);
  });
  document.getElementById('bs-bt-child-move-apply')?.addEventListener('click', () => {
    if (!selectedFullStateName) return;
    const childIndex = Number(document.getElementById('bs-bt-child-move-source')?.value);
    const target = String(document.getElementById('bs-bt-child-move-target')?.value || '').trim();
    if (!Number.isInteger(childIndex) || !target) {
      setChildMoveStatus('请先选择要搬移的孩子与目标角色。', true);
      return;
    }
    try {
      const { child } = moveChildRecord(ctx, selectedFullStateName, childIndex, target);
      renderStatusPanel(ctx);
      renderFullStatePage(ctx);
      updateMainFlowPrompt(ctx);
      const name = String(child?.name || '').trim() || '该孩子';
      setChildMoveStatus(`已把 ${name} 搬到 ${target} 名下。`);
      globalThis.toastr?.success?.(`[BS BioTracker] 已把孩子搬给 ${target}`);
    } catch (error) {
      const message = String(error?.message || error);
      setChildMoveStatus(message, true);
      globalThis.toastr?.error?.(message, '[BS BioTracker]');
    }
  });
  document.getElementById('bs-bt-full-state-confirm-yes')?.addEventListener('click', async () => {
    if (!selectedFullStateName) return;
    if (selectedFullStateKind === 'sire') {
      deleteFullStateSire(ctx, selectedFullStateName);
      return;
    }
    await unregisterCharacter(ctx, selectedFullStateName);
  });
  document.getElementById('bs-bt-full-state-confirm-no')?.addEventListener('click', () => {
    closeFullStateConfirm();
  });
  document.getElementById('bs-bt-clear')?.addEventListener('click', async () => {
    const settings = getSettings(ctx);
    const chatKey = getChatKey(ctx);
    const previousChatState = cloneValue(settings.chatStates[chatKey]);
    settings.chatStates[chatKey] = createEmptyChatState();
    try {
      await saveSettingsNow(ctx);
    } catch (error) {
      console.error('[BS BioTracker] 清除当前聊天状态保存失败', error);
      settings.chatStates[chatKey] = previousChatState;
      saveSettings(ctx);
      renderStatusPanel(ctx);
      renderFullStatePage(ctx);
      updateMainFlowPrompt(ctx);
      setRegisterStatus('清除失败，原状态已恢复。', true);
      globalThis.toastr?.error?.('[BS BioTracker] 清除失败，原状态已恢复，请稍后重试');
      return;
    }
    renderStatusPanel(ctx);
    renderFullStatePage(ctx);
    updateMainFlowPrompt(ctx);
    setRegisterStatus('当前聊天状态已清除。');
    globalThis.toastr?.success?.('[BS BioTracker] 当前聊天状态已清除');
  });
  const clearAllChatsButton = document.getElementById('bs-bt-clear-all-chats');
  const clearAllChatsRow = clearAllChatsButton?.closest('.bs-bt-action-row');
  if (clearAllChatsRow && ['tauritavern', 'luker'].includes(getHostKind())) clearAllChatsRow.hidden = true;
  clearAllChatsButton?.addEventListener('click', () => {
    const settings = getSettings(ctx);
    const storedEntries = Object.entries(settings.chatStates || {});
    const chatCount = storedEntries.filter(([, chatState]) => !isChatStateEffectivelyEmpty(chatState)).length;
    if (chatCount <= 0) {
      if (storedEntries.length > 0) {
        settings.chatStates = {};
        saveSettings(ctx);
      }
      globalThis.toastr?.info?.('[BS BioTracker] 没有可清除的聊天追踪状态');
      return;
    }
    const confirmed = globalThis.confirm?.(
      `[BS BioTracker] 确定清空全部 ${chatCount} 个聊天的追踪状态吗？\n\n角色状态、快照、日记与累计时间都会删除，且无法复原。设置与种族参数不会被清除。`,
    );
    if (!confirmed) return;
    settings.chatStates = {};
    selectedTrackName = '';
    selectedFullStateName = '';
    closeFullStateConfirm();
    saveSettings(ctx);
    renderStatusPanel(ctx);
    renderFullStatePage(ctx);
    updateMainFlowPrompt(ctx);
    setRegisterStatus(`已清空全部 ${chatCount} 个聊天的 BioTracker 追踪状态。`);
    globalThis.toastr?.success?.(`[BS BioTracker] 已清空全部 ${chatCount} 个聊天的追踪状态`);
  });
  document.getElementById('bs-bt-close')?.addEventListener('click', () => {
    if (racePaletteState.isOpen) closeRacePalettePopover();
    const modalRoot = document.getElementById(MODAL_ID);
    const dialog = modalRoot?.querySelector('.bs-bt-modal__dialog');
    const sphere = document.getElementById('bs-bt-floating-sphere');

    if (!modalRoot || !dialog || !sphere) {
      closeModal();
      return;
    }

    dialog.classList.add('is-shrinking');
    setTimeout(() => {
      dialog.classList.remove('is-shrinking');
      closeModal();

      restoreFloatingSpherePositionForElement(sphere);
      sphere.style.display = 'flex';
      sphere.classList.add('is-appearing');
      setTimeout(() => sphere.classList.remove('is-appearing'), 300);
    }, 300);
  });

  document.getElementById('bs-bt-time-lapse-submit')?.addEventListener('click', () => {
    const year = Number(document.getElementById('bs-bt-time-year')?.value) || 0;
    const month = Number(document.getElementById('bs-bt-time-month')?.value) || 0;
    const week = Number(document.getElementById('bs-bt-time-week')?.value) || 0;
    const day = Number(document.getElementById('bs-bt-time-day')?.value) || 0;
    const hour = Number(document.getElementById('bs-bt-time-hour')?.value) || 0;
    const minute = Number(document.getElementById('bs-bt-time-minute')?.value) || 0;

    const args = {};
    if (year > 0) args.year = year;
    if (month > 0) args.month = month;
    if (week > 0) args.week = week;
    if (day > 0) args.day = day;
    if (hour > 0) args.hour = hour;
    if (minute > 0) args.minute = minute;

    executeTimeLapse(ctx, args);
  });

  resetClockTicker();
  return modal;
}

function resetClockTicker() {
  if (globalThis[CLOCK_RUNTIME_KEY]) {
    globalThis.clearInterval?.(globalThis[CLOCK_RUNTIME_KEY]);
  }
  globalThis[CLOCK_RUNTIME_KEY] = globalThis.setInterval(() => updateClock(), 1000);
}

async function cleanupDeletedChatState(ctx, chatName, { group = false } = {}) {
  const settings = getSettings(ctx);
  const keys = await findDeletedChatStateKeys(ctx, settings, String(chatName || '').trim(), { group });
  if (keys.length === 0) return false;
  for (const key of keys) delete settings.chatStates[key];
  saveSettings(ctx);
  if (keys.includes(getChatKey(ctx))) {
    renderStatusPanel(ctx);
    renderFullStatePage(ctx);
    updateMainFlowPrompt(ctx);
    setRegisterStatus('当前聊天对应的 BioTracker 状态已随聊天删除清理。');
  }
  console.info(`[BS BioTracker] cleaned orphaned chat state: ${keys.join(', ')}`);
  return true;
}

function tryInheritForkedChatState(ctx, reason = 'chat_changed') {
  const settings = getSettings(ctx);
  const result = inheritChatStateFromMatchingChat(ctx, settings);
  if (result?.inherited || !['empty_chat'].includes(result?.reason || '')) {
    globalThis[PENDING_CHAT_INHERIT_KEY] = false;
  }
  if (!result?.inherited) return result;
  saveSettings(ctx);
  renderStatusPanel(ctx);
  renderFullStatePage(ctx);
  updateMainFlowPrompt(ctx);
  console.info(`[BS BioTracker] inherited chat state from ${result.fromChatKey} to ${getChatKey(ctx)} (${reason})`);
  return result;
}

function executeTimeLapse(ctx, args) {
  const elStatus = document.getElementById('bs-bt-time-lapse-status');
  if (!args || Object.keys(args).length === 0) {
    if (elStatus) elStatus.innerText = '未选择任何时间或时间无效。';
    return;
  }

  const settings = getSettings(ctx);
  const chatState = getChatState(ctx, settings);

  const result = applyToolCall(chatState, {
    name: 'bsPassedTime',
    arguments: args,
  }, { diaryEnabled: isDiarySystemEnabled(settings) });

  if (!result?.applied) {
    const msg = result?.message || '[BS BioTracker] 时间流逝执行失败';
    globalThis.toastr?.warning?.(msg);
    if (elStatus) elStatus.innerText = msg;
    return;
  }

  recordChatStateSnapshot(ctx, chatState, { reason: 'manual_time_lapse' });
  saveSettings(ctx);
  renderStatusPanel(ctx);
  if (typeof renderFullStatePage === 'function') renderFullStatePage(ctx);
  if (typeof updateMainFlowPrompt === 'function') updateMainFlowPrompt(ctx);

  globalThis.toastr?.success?.('[BS BioTracker] 已推进所有角色的生理时间');

  const timeStr = [];
  if (args.year) timeStr.push(`${args.year}年`);
  if (args.month) timeStr.push(`${args.month}月`);
  if (args.week) timeStr.push(`${args.week}周`);
  if (args.day) timeStr.push(`${args.day}天`);
  if (args.hour) timeStr.push(`${args.hour}小时`);
  if (args.minute) timeStr.push(`${args.minute}分钟`);

  if (elStatus) elStatus.innerText = `执行成功。\n\n受影响角色数量：${Object.keys(chatState.characters || {}).length}\n流逝时间量：${timeStr.join('')}。`;
}

function hasFloatingSphereRecoveryEntry() {
  const menu = document.getElementById('extensionsMenu');
  if (!menu) return false;
  return Array.from(menu.children).some((node) => {
    const label = String(node.textContent || '').trim();
    return node.id === MENU_ITEM_ID
      || ((node.id === MENU_API_ID || label === 'BS BioTracker') && label === 'BS BioTracker');
  });
}

function createManualMenuItem(ctx) {
  if (hasFloatingSphereRecoveryEntry()) return true;
  const menu = document.getElementById('extensionsMenu');
  if (!menu) return false;
  const item = document.createElement('div');
  item.id = MENU_ITEM_ID;
  item.className = 'list-group-item flex-container flexGap5 interactable';
  item.tabIndex = 0;
  item.innerHTML = `<div class="fa-solid fa-person-pregnant extensionsMenuExtensionButton"></div><span>BS BioTracker</span>`;
  const handleActivate = (event) => {
    if (event.type === 'keydown' && event.key !== 'Enter' && event.key !== ' ') return;
    if (event.type === 'keydown') event.preventDefault();
    toggleModal(ctx);
  };
  item.addEventListener('click', handleActivate);
  item.addEventListener('keydown', handleActivate);
  menu.appendChild(item);
  return true;
}

function ensureManualMenuItem(ctx, retries = 20) {
  if (createManualMenuItem(ctx)) return;
  if (retries <= 0) {
    console.warn('[BS BioTracker] 未找到 #extensionsMenu，无法插入菜单项。');
    return;
  }
  setTimeout(() => ensureManualMenuItem(ctx, retries - 1), 500);
}

function ensureTauriMenuRecovery(ctx) {
  const insertRecoveryEntry = () => {
    if (!createManualMenuItem(ctx)) return false;
    document.getElementById('extensionsMenuButton')?.style.setProperty('display', 'flex');
    return true;
  };

  insertRecoveryEntry();
  if (globalThis[TAURI_MENU_RECOVERY_OBSERVER_KEY] || typeof MutationObserver !== 'function' || !document.body) return;

  let scheduled = false;
  const observer = new MutationObserver((mutations) => {
    const menuChanged = mutations.some((mutation) => {
      if (mutation.target instanceof Element && mutation.target.id === 'extensionsMenu') return true;
      return Array.from(mutation.addedNodes).some((node) => (
        node instanceof Element && (node.id === 'extensionsMenu' || Boolean(node.querySelector?.('#extensionsMenu')))
      ));
    });
    if (!menuChanged) return;
    if (scheduled) return;
    scheduled = true;
    setTimeout(() => {
      scheduled = false;
      insertRecoveryEntry();
    }, 0);
  });
  globalThis[TAURI_MENU_RECOVERY_OBSERVER_KEY] = observer;
  observer.observe(document.body, { childList: true, subtree: true });
}

async function registerMenuItem(ctx) {
  // The real wand menu must not depend on optional host APIs resolving. In
  // TauriTavern, either readiness or the legacy menu API can remain pending.
  ensureTauriMenuRecovery(ctx);
  ensureManualMenuItem(ctx, TAURI_MENU_RECOVERY_RETRY_COUNT);

  const tauriReady = globalThis.__TAURITAVERN__?.ready || globalThis.__TAURITAVERN_MAIN_READY__;
  if (tauriReady && typeof tauriReady.then === 'function') {
    try {
      await tauriReady;
    } catch (error) {
      console.warn('[BS BioTracker] 等待 TauriTavern 宿主就绪失败。', error);
    }
  }
  let registered = false;
  try {
    registered = await registerHostExtensionMenuItem({
        id: MENU_API_ID,
        label: 'BS BioTracker',
        icon: 'fa-solid fa-person-pregnant',
        onClick: () => toggleModal(ctx),
    });
  } catch (error) {
    console.warn('[BS BioTracker] host 菜单注册失败，改用手动注入。', error);
  }
  if (!registered) ensureManualMenuItem(ctx);
}

/**
 * 载入聊天状态，且永不抛出。
 * TT 在没有活动角色时会抛 Failed to resolve active character id；原本只有 bootstrap 有容错，
 * chatChanged 没有，一抛就把后面的面板刷新与主流程提示词更新一起中断掉。
 */
async function hydrateChatStateSafely(ctx) {
  try {
    await hydrateChatStateFromHost(ctx, getSettings(ctx));
  } catch (error) {
    const message = String(error?.message || error);
    if (getHostKind() === 'tauritavern' && /failed to resolve active character id/i.test(message)) {
      console.warn('[BS BioTracker] 当前没有活动角色；将在进入聊天后加载追踪状态。');
      return;
    }
    console.warn('[BS BioTracker] 载入聊天追踪状态失败，稍后重试。', error);
  }
}

/**
 * 载入状态；若这次没能确认 sidecar 内容就安排重试。
 *
 * TT／Luker 上 sidecar 是唯一真源，读不到时面板会画成「没有注册角色」。
 * 而重开存档若直接落在同一个聊天，不会触发 chatChanged，轮询又预设关闭，
 * 于是没有任何东西会再载入一次——使用者只能看到空面板并以为要重新注册。
 */
/**
 * 记下当前聊天「已与宿主同步」的内容基准（跨分页同步用，见 state.js）。
 * 记之前先确认手上的不是别的分页存过之后的旧副本：是的话先读回，再正规化后记基准。
 */
async function syncCurrentChatBaseline(ctx) {
  try {
    const chatKey = getChatKey(ctx);
    if (findStaleChatKeys(ctx).includes(chatKey)) await refreshChatStatesFromHost(ctx, [chatKey]);
    getChatState(ctx, getSettings(ctx));
    markChatStatesSynced(ctx, [chatKey]);
  } catch (error) {
    console.warn('[BS BioTracker] unable to record chat state baseline', error);
  }
}

async function ensureChatStateHydrated(ctx) {
  clearTimeout(globalThis[HYDRATE_RETRY_TIMER_KEY]);
  await hydrateChatStateSafely(ctx);
  await syncCurrentChatBaseline(ctx);
  if (isHostChatStateConfirmed(ctx)) return;
  let attempt = 0;
  const retry = async () => {
    await hydrateChatStateSafely(ctx);
    await syncCurrentChatBaseline(ctx);
    if (isHostChatStateConfirmed(ctx)) {
      renderStatusPanel(ctx);
      renderFullStatePage(ctx);
      updateMainFlowPrompt(ctx);
      return;
    }
    attempt += 1;
    if (attempt < HYDRATE_RETRY_DELAYS_MS.length) {
      globalThis[HYDRATE_RETRY_TIMER_KEY] = setTimeout(retry, HYDRATE_RETRY_DELAYS_MS[attempt]);
    }
  };
  globalThis[HYDRATE_RETRY_TIMER_KEY] = setTimeout(retry, HYDRATE_RETRY_DELAYS_MS[0]);
}

/**
 * 存档防护（见 save_sync.js）：
 * - 宿主回报设定已写入时，清掉待存标记并通知其他分页
 * - 别的分页存过更新的版本时，从宿主读回那些聊天并重绘
 * - 还有存档没写完时关闭或刷新页面：立即补存，并请浏览器挡一下离开
 */
const VARIABLE_ISOLATION_INSTALLED_KEY = '__bs_biotracker_variable_isolation_installed__';

/**
 * MVU 额外模型解析的请求送出前，把插件注入的 <bs_biotracker> 状态段拿掉：
 * 它会把这段 JSON 当成自己的变量写 JSONPatch（见 variable_isolation.js）。
 * 提示词就绪与设定就绪两处都处理，酒馆助手的生成函式至少会经过其中一处。
 */
function installVariableIsolation(ctx) {
  if (globalThis[VARIABLE_ISOLATION_INSTALLED_KEY]) return;
  const source = ctx?.eventSource;
  const types = ctx?.eventTypes || ctx?.event_types || {};
  if (!source || typeof source.on !== 'function') return;
  globalThis[VARIABLE_ISOLATION_INSTALLED_KEY] = true;
  const strip = (messages) => {
    if (!isMvuExtraAnalysisInFlight()) return;
    const removed = stripBioTrackerInjection(messages);
    if (removed > 0) console.debug('[BS BioTracker] removed the tracker state from an MVU extra-analysis request');
  };
  if (types.CHAT_COMPLETION_PROMPT_READY) {
    source.on(types.CHAT_COMPLETION_PROMPT_READY, (data) => { if (!data?.dryRun) strip(data?.chat); });
  }
  if (types.CHAT_COMPLETION_SETTINGS_READY) {
    source.on(types.CHAT_COMPLETION_SETTINGS_READY, (data) => strip(data?.messages));
  }
}

function installSaveGuards(ctx) {
  globalThis[SETTINGS_UPDATED_HANDLER_KEY] = replaceHostEventSubscription(
    ctx,
    'settingsUpdated',
    globalThis[SETTINGS_UPDATED_HANDLER_KEY],
    () => settleHostSettingsSave(),
  );
  if (globalThis[SAVE_GUARD_INSTALLED_KEY]) return;
  globalThis[SAVE_GUARD_INSTALLED_KEY] = true;
  installSaveSync({
    onRemoteSaved: (revisions) => {
      const runtime = getContextSafe();
      const chatStates = getSettings(runtime)?.chatStates || {};
      const newer = Object.entries(revisions)
        .filter(([key, revision]) => Number(revision) > (Number(chatStates[key]?.saveRevision) || 0))
        .map(([key]) => key);
      if (newer.length > 0) void refreshChatStatesFromHost(runtime, newer);
    },
  });
  globalThis.addEventListener?.('bs-biotracker:chat-states-refreshed', () => {
    const runtime = getContextSafe();
    renderStatusPanel(runtime);
    updateMainFlowPrompt(runtime);
  });
  globalThis.addEventListener?.('beforeunload', (event) => {
    if (!hasPendingHostSave({ sidecarQueued: getQueuedHostChatStateSaveCount() })) return;
    void saveSettingsNow(getContextSafe()).catch(() => {});
    event.preventDefault();
    event.returnValue = '';
  });
}

// ---- 主题对话泡 ----
// 插件介面里的 title 原本是浏览器的白框，与主题格格不入。滑鼠移到（或键盘聚焦、触控点一下）
// 带 title 的元素时，把 title 收进 data-bs-tip，改用跟着主题配色的泡泡显示；重绘后的新元素照样处理。
const THEMED_TIP_INSTALLED_KEY = '__bs_biotracker_themed_tip_installed__';
const THEMED_TIP_ROOTS = '#bs-biotracker-settings, .bs-bt-floating-sphere, .bs-bt-lineage';
const THEMED_TIP_VARS = ['--bsbt-lcd-bg', '--bsbt-lcd-text', '--bsbt-font-main'];
const THEMED_TIP_INTERACTIVE = 'button, a, input, select, textarea, summary, label, [role="button"], [data-card-nav], [contenteditable="true"]';

function installThemedTooltips() {
  if (globalThis[THEMED_TIP_INSTALLED_KEY] || typeof document === 'undefined') return;
  globalThis[THEMED_TIP_INSTALLED_KEY] = true;
  const tip = document.createElement('div');
  tip.id = 'bs-bt-themed-tip';
  tip.className = 'bs-bt-tip';
  tip.setAttribute('role', 'tooltip');
  tip.hidden = true;
  document.body.appendChild(tip);
  let current = null;
  let lastPointerWasTouch = false;

  const targetOf = (node) => {
    const el = node?.closest?.('[title], [data-bs-tip]');
    if (!el) return null;
    const root = el.closest(THEMED_TIP_ROOTS);
    return root ? { el, root } : null;
  };
  // 每次都重读 title：程式之后改了 title 时以新的为准
  const textOf = (el) => {
    if (el.hasAttribute('title')) {
      const title = el.getAttribute('title') || '';
      el.removeAttribute('title');
      if (title) el.dataset.bsTip = title;
      else delete el.dataset.bsTip;
    }
    return el.dataset.bsTip || '';
  };
  const hide = () => {
    if (current) current.removeAttribute('aria-describedby');
    current = null;
    tip.hidden = true;
  };
  const place = (el) => {
    const rect = el.getBoundingClientRect();
    const gap = 8;
    tip.style.left = '0px';
    tip.style.top = '0px';
    const box = tip.getBoundingClientRect();
    const left = Math.min(Math.max(8, rect.left + rect.width / 2 - box.width / 2), window.innerWidth - box.width - 8);
    const below = rect.bottom + gap;
    const top = below + box.height <= window.innerHeight - 8 ? below : Math.max(8, rect.top - gap - box.height);
    tip.style.left = `${Math.round(left)}px`;
    tip.style.top = `${Math.round(top)}px`;
  };
  const show = (el, root) => {
    if (el.matches('[data-womb-cards-toggle][aria-expanded=true]')) return hide();
    const text = textOf(el);
    if (!text) return hide();
    const style = getComputedStyle(root);
    for (const name of THEMED_TIP_VARS) tip.style.setProperty(name, style.getPropertyValue(name));
    tip.style.fontSize = `${Math.max(11, Math.round(parseFloat(style.fontSize || '14') * 0.82))}px`;
    tip.textContent = text;
    tip.hidden = false;
    if (current && current !== el) current.removeAttribute('aria-describedby');
    current = el;
    el.setAttribute('aria-describedby', tip.id);
    place(el);
  };

  document.addEventListener('pointerdown', (event) => { lastPointerWasTouch = event.pointerType === 'touch'; }, true);
  document.addEventListener('pointerover', (event) => {
    if (event.pointerType === 'touch') return;
    const target = targetOf(event.target);
    if (!target) return;
    if (target.el !== current) show(target.el, target.root);
  });
  document.addEventListener('pointerout', (event) => {
    if (!current || event.pointerType === 'touch') return;
    if (event.relatedTarget && current.contains(event.relatedTarget)) return;
    hide();
  });
  document.addEventListener('focusin', (event) => {
    const target = targetOf(event.target);
    if (target && target.el === event.target) show(target.el, target.root);
  });
  document.addEventListener('focusout', () => hide());
  // 触控没有悬停：点一下非按钮的元素显示，再点一次或点别处收起；按钮照常执行，不弹泡泡
  document.addEventListener('click', (event) => {
    if (event.target.closest?.('[data-womb-cards-toggle]')) return hide();
    if (!lastPointerWasTouch) return;
    const target = targetOf(event.target);
    if (!target || target.el.matches(THEMED_TIP_INTERACTIVE) || target.el.closest(THEMED_TIP_INTERACTIVE)) {
      hide();
      return;
    }
    if (current === target.el) hide();
    else show(target.el, target.root);
  });
  document.addEventListener('keydown', (event) => { if (event.key === 'Escape') hide(); });
  document.addEventListener('scroll', () => hide(), true);
  window.addEventListener('blur', () => hide());
}

async function bootstrap() {
  const ctx = getContextSafe();
  if (!ctx) return;
  if (globalThis[BOOTSTRAP_RUNTIME_KEY]) return;
  globalThis[BOOTSTRAP_RUNTIME_KEY] = true;
  installThemedTooltips();
  // 对话历法（1.5.2）：引擎推进时间（bsPassedTime 的月、年）与画面读目前生效的历法：角色卡优先，再来全域
  setCalendarProvider(() => getEffectiveSettings(getContextSafe() || ctx, getSettings(getContextSafe() || ctx)).calendar);
  setDrugCatalogProvider(() => {
    const effective = getEffectiveSettings(getContextSafe() || ctx, getSettings(getContextSafe() || ctx));
    if (Array.isArray(effective.drugCatalog)) return effective.drugCatalog;
    return DEFAULT_DRUG_CATALOG;
  });
  try {
    // 载入当下记忆体里的各聊天都视为与宿主同步，之后的改动才算这个分页的新改动
    markChatStatesSynced(ctx);
    await ensureChatStateHydrated(ctx);
    installMainflowRequestCapture(ctx);
    installVariableIsolation(ctx);
    await ensureModal(ctx);
    await registerMenuItem(ctx);
    showFloatingSphereIfAlways(ctx);
    trackerDeps.updateMainFlowPrompt = updateMainFlowPrompt;
    resetPoller(ctx, trackerDeps);
    updateMainFlowPrompt(ctx);
    globalThis[CHAT_CHANGED_HANDLER_KEY] = replaceHostEventSubscription(
      ctx,
      'chatChanged',
      globalThis[CHAT_CHANGED_HANDLER_KEY],
      async () => {
        for (const avatar of [...renamedAvatars]) {
          if (getHostChatScope(ctx) === avatar) continue;
          renamedAvatars.delete(avatar);
          if (dropCharacterChatStates(getSettings(ctx), avatar)) saveSettings(ctx);
        }
        // 不能让载入失败中断后面的刷新，否则面板会停在上一个聊天或空状态
        await ensureChatStateHydrated(ctx);
        if (globalThis[PENDING_CHAT_INHERIT_KEY]) {
          tryInheritForkedChatState(ctx, 'chat_changed');
        }
        renderStatusPanel(ctx);
        updateMainFlowPrompt(ctx);
        scheduleWorldbookFilterReload(ctx, 'chat_changed');
      },
    );
    globalThis[CHAT_CREATED_HANDLER_KEY] = replaceHostEventSubscription(
      ctx,
      'chatCreated',
      globalThis[CHAT_CREATED_HANDLER_KEY],
      () => {
        globalThis[PENDING_CHAT_INHERIT_KEY] = true;
        tryInheritForkedChatState(ctx, 'chat_created');
        scheduleWorldbookFilterReload(ctx, 'chat_created');
      },
    );
    globalThis[CHAT_DELETED_HANDLER_KEY] = replaceHostEventSubscription(
      ctx,
      'chatDeleted',
      globalThis[CHAT_DELETED_HANDLER_KEY],
      (payload) => {
        const chatKey = extractDeletedChatKey(payload);
        return cleanupDeletedChatState(ctx, chatKey);
      },
    );
    globalThis[GROUP_CHAT_DELETED_HANDLER_KEY] = replaceHostEventSubscription(
      ctx,
      'groupChatDeleted',
      globalThis[GROUP_CHAT_DELETED_HANDLER_KEY],
      (payload) => {
        const chatKey = extractDeletedChatKey(payload);
        return cleanupDeletedChatState(ctx, chatKey, { group: true });
      },
    );
    globalThis[CHAT_RENAMED_HANDLER_KEY] = replaceHostEventSubscription(
      ctx,
      'chatRenamed',
      globalThis[CHAT_RENAMED_HANDLER_KEY],
      (payload) => {
        if (!renameChatStateKey(getSettings(ctx), payload)) return;
        saveSettings(ctx);
        renderStatusPanel(ctx);
        updateMainFlowPrompt(ctx);
      },
    );
    // 使用者送出的话要赶在这一轮生成前算进主线提示（自行验孕的结果看最近两则讯息）：宿主把讯息放进聊天后才发、会等处理完才组提示
    globalThis[MESSAGE_SENT_HANDLER_KEY] = replaceHostEventSubscription(
      ctx,
      'messageSent',
      globalThis[MESSAGE_SENT_HANDLER_KEY],
      () => updateMainFlowPrompt(getContextSafe() || ctx),
    );
    globalThis[CHARACTER_RENAMED_HANDLER_KEY] = replaceHostEventSubscription(
      ctx,
      'characterRenamed',
      globalThis[CHARACTER_RENAMED_HANDLER_KEY],
      (oldAvatar, newAvatar) => {
        if (!copyCharacterChatStates(getSettings(ctx), oldAvatar, newAvatar)) return;
        renamedAvatars.add(oldAvatar);
        saveSettings(ctx);
      },
    );
    installSaveGuards(ctx);
    globalThis[GROUP_CHAT_CREATED_HANDLER_KEY] = replaceHostEventSubscription(
      ctx,
      'groupChatCreated',
      globalThis[GROUP_CHAT_CREATED_HANDLER_KEY],
      () => {
        globalThis[PENDING_CHAT_INHERIT_KEY] = true;
        tryInheritForkedChatState(ctx, 'group_chat_created');
        scheduleWorldbookFilterReload(ctx, 'group_chat_created');
      },
    );
  } catch (error) {
    globalThis[BOOTSTRAP_RUNTIME_KEY] = false;
    throw error;
  }
}

const ctx = getContextSafe();
globalThis[APP_READY_HANDLER_KEY] = replaceHostEventSubscription(
  ctx,
  'appReady',
  globalThis[APP_READY_HANDLER_KEY],
  bootstrap,
);
// TauriTavern can finish APP_READY before third-party extensions register
// their listener, and may not expose the compatibility context immediately.
// Retry only until bootstrap claims the runtime, then stop permanently.
function scheduleBootstrapFallback(retries = 60) {
  const attempt = () => {
    bootstrap()
      .catch((error) => console.error('[BS BioTracker] bootstrap failed', error))
      .finally(() => {
        if (!globalThis[BOOTSTRAP_RUNTIME_KEY] && retries > 0) {
          retries -= 1;
          setTimeout(attempt, 500);
        }
      });
  };
  setTimeout(attempt, 250);
}

scheduleBootstrapFallback();
