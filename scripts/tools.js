import {
  calculatePregnancyPhysiology, getFetusCountBirthModifier, isFetusKnownToCharacter,
  PSEUDO_PREGNANCY_PROGRESS_CAP, combineBody, computeBodyIncrements, decayPostpartumBody, getAllocationAlpha, getMaternalShare, getBellySizeTier, getBodyBaseline, getBuildText,
  getCupLabel, getHipText, hasHumanFigure, BELLY_SIZE_TIERS,
  getBodyProgress, getBulkDrive, getEarlyBodyRamp, getBustSupportPenalty, getDrainBiasFactor, getEffectiveShowingFactor, getFetalGainAllocationFactor,
  getFetalLossAllocationFactor, getFetusDemand, getShowingFactor, shiftCareTarget, splitPregnancyEndIncrements,
} from './maternal_body.js';
import { getPregnancyBelief, getPregnancyView, describeBeliefNote, describeCountNote, suspectsPregnancy, advanceBelief, markBeliefStale, archivePregnancyBelief, syncBeliefFathers, recordReproductiveExam, getPseudoPregnancyChance, drawPseudoDuration } from './cognition.js';
import { pushCognitionRecord, recordExperience, normalizePaternityClaims, normalizeReproductiveSettings, refreshCognition, syncPsychologyLifecycle, psychologySide, experienceSnapshot, experienceFactor, naturalNoticeDays } from './reproductive.js';
import { GESTATION_STAGES, getEmptyLining, getPressureLevel, getProfileSemenCapacity } from './semen_capacity.js';
import { drainSpermPool } from './sperm_pool.js';
import { DIAPAUSE_IMPLANT_MAX_DAYS, DIAPAUSE_MAX_SLEEPING, getDormantEmbryos, getPoorConditions, getRaceDiapauseMode, getWakeAction, planDiapause } from './diapause.js';
import { SPERM_STORE_AUTO_SHARE, SPERM_STORE_LEAK_RATE_BOOST, SPERM_STORE_OVULATION_LEAK, addToSpermStore, canStoreSperm, decaySpermStore, describeStoredAge, getSpermStorageDays, getSpermStoreCapacity, getSpermStoreEntries, getSpermStoreRoom, getSpermStoreTotal, identityOf, listSpermStoreMales, summarizeSpermStore, takeFromSpermStore, takeFromUterus } from './sperm_store.js';
import { depositPooledSource, enablePooledConception, invalidatePooledSegment, projectPooledSperms } from './pooled_reproduction.js';
import { advancePooledTimeline } from './pooled_timeline.js';
import { getStageProgress } from './stage_progress.js';
import { collectCouvadeCue, describeCouvadeBonds, flushHeldCouvadeCue, getHeldCouvade, isCouvadeOn, isCouvadePartnerHere, isCouvadePartnerRegistered, listCouvadeReactions, setCouvadeBond, setCouvadeFlavor, settleCouvade } from './couvade.js';
import { advancePregnancyViews, listPregnancyViewRows, recordPregnancyView, settlePregnancyViews, syncViewWithKnows } from './pregnancy_views.js';
import { syncCardSettings } from './card_settings.js';
import { getHostChat } from './host.js';
import {
  FETAL_BURST_MAX_DAYS_PER_PASS, FETAL_CARE_GAIN_SCALE, FETAL_CARE_LOSS_SCALE, FETAL_EVENT_AFFINITY, FETAL_EVENT_CHANGES,
  FETAL_EVENT_DAILY_AFFINITY_CAP, FETAL_EVENT_DAILY_CARE_CAP, FETAL_EVENT_DECAY_DAYS, FETAL_EVENT_FLUID, FETAL_EVENT_HEALTH, FETAL_EVENT_KINDS,
  FETAL_EVENT_NESTED_FACTOR, FETAL_EVENT_PRESSURE, FETAL_HEALTH_BASE, FETAL_HEALTH_BOTTOM_RATIO, FETAL_HEALTH_FLOOR_RATIO, addFetalHealth, buildPrenatalLogDraft, buildPrenatalSummary, compactFetalEvents,
  createFetalHealthFields, describeFetalEventKind, describeFetalEventMagnitude, getChangeMagnitude, getChangeSign,
  applyFetalGuardRegen, getAllOrNoneLossChance, isAllOrNoneFetalEvent, getFetalEventSensitivity, resolveFetalEventKind, getFetalEventToolKind, knowsPregnancy, getPrenatalCareKey, getPrenatalCareTarget, getPrenatalRoutine, ROUTINE_FETAL_EVENT_KINDS, getFetalHarmFactor, getFetalHealthRatio, getMaternalStrainFactor, isPhysicalFetalEvent, ORGAN_STRAIN_DAMAGE, getStoryDayIndex, normalizeFetalEventList, normalizeFetalHealthFields, sampleFetalInitialHealth, PRENATAL_CARE_LEVELS,
  settleFetalHealthWeek,
  getConceptionTimingFactor,
} from './fetal_health.js';
import { sanitizeFetusTagList } from './fetus_tags.js';
import { DESCRIPTION_FIELDS, applyDescriptionPatch } from './descriptions.js';
import { applyRegistryResult } from './registry.js';
import { eggWeightFactor, implantationFailChance, normalizeEggQuality, rollCycleEgg } from './egg_quality.js';
import { findMostReliableDrug, getDrugReliability, needsConstitutionRoll, bodyWeightDrugDose, ABORTIFACIENT_CHANCE, ABORTIFACIENT_HARM, INDUCE_AUGMENT_PRESSURE, INDUCE_CHANCE, INDUCE_RIPEN, getInduceSealFactor, OVUM_FLUID_BASE, REPRO_EFFECTS, ovumBondFactor, amnionProtection, chanceMultiplier, extraOvulationEggs, fertilityMultiplier, findDrug, getActiveDrugCatalog, getActiveReproEffect, normalizeEffectKey, normalizeReproEffects, normalizeStrength, pillSuppression, SIRE_REPRO_EFFECTS, scaleLibidoDelta, aphrodisiacCompatMultiplier, resolveEffectValue } from './repro_effects.js';
import { SEASON_HEATS, averageMonthDays, averageYearDays, dateAt, formatStoryDate, fromLocalYears, getActiveCalendar, getBreedingAnchor, getDiapauseWakeAnchor, legalAge, minutesAtDate, monthCount, monthDays, nextAnchorMinutes, previousAnchorMinutes } from './calendar.js';
import { FIRST_PARTNER_UNKNOWN, advanceSireAges, consumeSireReserve, normalizeSireRecord, pruneFutaSireRecord, recordSirePartner, upsertSireRecord, getGuardingSire, getParentTalents, getSireQualityState, getSireRecord, getEffectiveSwordOffset, getSpermQualityFactors, normalizeSemenVolume, normalizeSpermQuality, resolveSireBase } from './sires.js';
import { GESTATION_MODIFIER_MAX, NEED_SPEED_KEYS, clearSpeedState, describePhysiology, describeSpeedAxes, expireSpeedStates, getLaborSpeed, getNeedSpeed, getNextSpeedExpiry, setSpeedState } from './speed_states.js';
import { CARE_DEGREES, CARE_INTEGRITY, CARE_MEMBRANE, CARE_OPERATIONS, CARE_TARGETS, getCervixRepairLimit } from './reproductive_care.js';
import { FORCED_UNLOCK_STRAIN, addProlapse, applyDeliveryProlapse, applyProlapseAction, applyProlapseTick, takeThrustStrain, getProlapseValue, getProlapseFirstStageFactor, getPushProlapseStrain, getProlapseGrade, getProlapsePregnancyHealthDrain, getProlapseSusceptibility, getProlapseUrineFactor, getProlapseUrineRetention, getSwordProlapseStrain, isProlapseEnabled, PROLAPSE_ACTIONS, PROLAPSE_LABELS, THRUST_VIGOR } from './prolapse.js';
import { ANAL_FISSURE_DAYS, ANAL_FISSURE_DIFF, ANAL_PROLAPSE_LABELS, addAnalFissure, addAnalProlapse, applyAnalProlapseAction, applyAnalProlapseTick, applyDeliveryAnalProlapse, getAnalHoldFactor, getAnalProlapseGrade, getAnalPushStrain, getAnalStoolRetention, getSharedConstipationStrain, hasSeparateAnus, isAnalProlapseEnabled, isStoolPainful } from './anal_prolapse.js';
import { BOON_PAIN_FACTOR, HALO_COMPANY_MINUTES, HALO_STAGE_CHANCE, NEED_BOON_KEYS, NEED_BOON_STAGE_CHANCE, getBoonCareFactor, getBoonConflictKeys, getHaloIntimacyFactor, getHaloTargets, BOON_NEED_FACTOR, BOON_STAGES, SLOW_NEED_KEYS, dropExpiredBoons, hasNeedBoon, isBoonStage, judgeBoonCare, rollBoonMinutes } from './pregnancy_boons.js';
import { getCompatMultiplier, getIntimacyRanking, getSheathStretch, recordIntimacyInsert, recordIntimacySemen } from './intimacy.js';
import { clampIndividualBodySize, describeBodySizeFit, getBodySizePaceFactor, normalizeSwordOffset, getAltFormBodySize, getBodySizeSigma, getBodySizeVolumeFactor, getUterusVolumeFactor, resolveBodySize, resolveConceptionWeightRatio } from './body_size.js';
import {
  cloneValue,
  createChildId,
  getContextSafe,
  derivePregnancyStageState,
  getGestationEffectiveSpeed,
  getGestationSpeciesSpeed,
  getGestationModifierMultiplier,
  getChatState,
  getPsyStressInitByLevel,
  getSettings,
  getVitalityInitByLevel,
  isSkillSystemEnabled,
  normalizeNarrativeDensity,
  isDiarySystemEnabled,
  isWardrobeSystemEnabled,
  saveSettings,
  setVisualCue,
  summarizeOperationLogs,
  summarizeRawResult,
  syncCharacterStageFromProfile,
} from './state.js';
import {
  buildEmptyPsychologyGroup,
  normalizePsychologyGroup,
  normalizePsychologyStageProfiles,
  PSY_MENS_FIELDS,
  PSY_MENS_BOOL_FIELDS,
  PSY_PREG_FIELDS,
  PSY_PREG_BOOL_FIELDS,
  PSY_AXIS_LABELS,
} from './registry_psy_config.js';
import {
  DEFAULT_WARDROBE_ITEM,
  DEFAULT_WEAR_STATE,
  getNextWardrobeItemId,
  normalizeTransientOutfitItems,
  normalizeWardrobeItem,
  WARDROBE_BELLY_DIMENSIONS,
  WARDROBE_CLIMATE_CAP,
  WARDROBE_DIMENSION_CAP,
  describeClothing,
  WARDROBE_MATERNITY_CAP,
  resolveWardrobeItemRef,
  sanitizeWearState,
  WARDROBE_DIMENSIONS,
} from './wardrobe_config.js';
import {
  DUE_DATE_DAYS,
  EXTENSION_MONTH_DAYS,
  EXTENSION_ATONY_FREE_DAYS,
  FIRST_STAGE_NATURAL_BIRTH_EXPERIENCE,
  GESTATION_SPEED_MAX,
  GESTATION_SPEED_MIN,
  LABOR_STAGES,
  LABOR_STAGE_BASE_HOURS,
  LABOR_STAGE_INCREMENT,
  LABOR_POSTPARTUM_OBSERVATION_HOURS,
  DORMANCY_STAGE,
  MENSTRUAL_STAGE_DAYS,
  MENSTRUAL_STAGES,
  PREGNANCY_STAGE_DAYS,
  POSTTERM_START_DAYS,
  PREGNANCY_STAGES,
  TERM_START_DAYS,
  FIRST_TRIMESTER_END_DAYS,
  EMBRYONIC_STAGE_LAST_DAY,
  isFirstTrimesterStage,
} from './stage_config.js';
import {
  computePostpartumRecoveryDays,
  deriveFetusRace,
  deriveFetusAncestry,
  getBloodlineInfo,
  mergeFetusAncestry,
  getFetusInheritanceTag,
  getBaseRaceName,
  pickDominantRaceName,
  getDerivedTypeMetabolismExemptions,
  getEmbryoTypeByRace,
  getMergedRacePhysiologyProfile,
  getWeightedRaceParts,
  DORMANCY_DAYS_MAX,
  SEASON_CYCLES_MAX,
  getRecoveryCoefficientByRace,
  rollCompanionEggCount,
  getCompanionEggBulk,
  getFetalBulkRatioByRace,
  getFetalGrowthShapeByRace,
  parseRaceDescriptor,
  getRaceDescriptorComponents,
  canonicalizeDerivedTypeName as canonicalDerivedName,
  getMergedMetabolismPace,
  getMergedLactation,
  ANAL_BIRTH_CANAL_LAYOUTS,
  getCharacterOutletLayout,
  getRaceOutletLayout,
  getRaceOutletOptions,
  getRaceSwordSuggestion,
  getNormalLitterSize,
  getBaseDerivedTypeName,
  getDerivedTypeFluxProfile,
} from './race_config.js';
import { getFetalGrowth, getFetalGrowthRate, getFetalKickStrength, getFetalLoadFactor } from './fetal_growth.js';
import { describeMovementCue, getFetalDailyActivity } from './fetal_activity.js';
import {
  calculateDerivedInheritanceProgress,
  getFertilizationSourceRates,
  calculateImplantationDays,
  DERIVED_INHERITANCE_BASELINE_DAYS,
  DERIVED_INHERITANCE_THRESHOLD,
  getDerivedInheritanceSeed,
} from './calculator.js';
export {
  calculateDerivedInheritanceProgress,
  DERIVED_INHERITANCE_BASELINE_DAYS,
  DERIVED_INHERITANCE_THRESHOLD,
} from './calculator.js';
import { addSkillExperience, addTalentExperience, appendSkillHistory, canBodyHaveSkill, normalizeSkillList, normalizeTalentList, registerSkillDefinition, requiredExp, resolveSkillDefinition, seedInnateTalents } from './skill_config.js';
import { TOOL_DEFINITIONS } from './prompts/tool_definitions.js';
import {
  REJECTION_AMNION_TOTAL, REJECTION_BONDING_HEALTH, getRejectionPainLevel, REJECTION_PRESSURE_TOTAL, REJECTION_SURVIVOR_AFFINITY,
  REJECTION_VITALITY_PER_HOUR, TRANSFORMING_VITALITY_PER_HOUR, buildDerivedTransformRecord, causesRejection, classifyDerivedTransform,
  describeDerivedTransform, getAffinityCoefficient, getRejectionHours, getRejectionLoss, normalizeDerivedTransformLog,
  remapInheritanceProgress, resolveDerivedTypeInput,
  BODY_TRANSFORMS,
  getRejectionFluxFactor,
  getTransformInitialFlux,
} from './derived_transform.js';
import { SPECIAL_TOOLS, getDisabledSpecialToolNames, normalizeSpecialTools } from './world_mode.js';
import { getFetalSizeTier } from './fetal_size.js';
import { ANTERIOR_CUSHION_FEEL_FACTOR, MAX_IDENTICAL_SPLIT, applyShareFloor, getSupplyShare, getSupplyShareFloor, clearNourishment, getNutrients, getOrganKindForEmbryoType, getOrganQuality, getOrganSupply, getCervixBlockingOrgan, getOrganOfFetus, getShellOrgans, getUnitShellStart, isHatchedInUtero, isAnteriorCushion, gatherSacMembers, getDeliveryUnit, getSacId, normalizeIdenticalSplit, getThirdStageOrgans, reconcileNourishment, releaseDeliveredFetuses, hatchYolkShell, getOrganPosition, getPreviaGrade, createSeededRandom } from './nourishment.js';
import { WOMB_CELLS, ROW_CAPACITY, areFetusesAdjacent, assignLaneAtLevel, canReachWallOrgan, countRows, getCavityRowCount, getDeepestRow, getFetusCell, getFetusRow, getInletDepthFactor, getInletStrength, getPelvicZ, getPlaneDistanceToOrgan, getWombNeighbors, hasFreeCell, hasWombSlot, promoteAfterDelivery, reconcileWombSlots, resolveInletRound, trySwapFetuses } from './womb_space.js';
import {
  getEggRoute, getShellStartDay, settleEggDeposition,
  describeShell, getEggClockMultiplier, getEggPassageLoad, getNaturalShellRepair,
  shellFloor, resolveEggBirthForm, buildHatchHandoff, isShellStarted, applyShellNodeWear, getEggPassageForm, resolveEggKnock, capEggKnockPressure, applyEggImpact, EGG_SIBLING_PUSH_DAMAGE, getDrugShellRepair, getOffscreenEggDamage, getEggDemand, getEggDepositionHealthDelta,
} from './egg_development.js';
import { hasPouch } from './belly_pouch.js';
import { adoptLegacyPouchCare, canPouchChild, getPouchLeaveMinute, listAllChildren, renameInPouchCare, settlePouchChild, startPouchCare } from './pouch_care.js';
import { clearExpiredEnvHeat, findNest, findNestsByName, getEggEnv, getEggLocation, getEnvHeat, getEnvHeatInfo, getEnvRecord, getSeasonHeat, listAllEggs, nextShieldSample, nextThermalCut, normalizeNests, normalizeNextNestId, writeEnvHeat } from './environment.js';
import { isSexSetByHeat, accrueThermalSex, getCarrierThermalProtection, getEggHatchMinute, getNestHeat, isEggHeatSensitive, mergeCaregivers, repairEgg, resolveThermalSex, startThermalSex, EGG_REPAIR, EGG_REPAIR_LABELS } from './egg_incubation.js';
import { getEarlyHatchToll, getFrailDaysLeft, EGG_DAMAGE, EGG_DAMAGE_LABELS, damageEgg, describeEggOutlook, describeEggStatus, resolveEgg, startRescue, EGG_SITES, accrueEggHeat, assignSexRoll, createEggId, describeEggCare, getEggCare, getEggHabit, settleEgg, getDisclosedFetusSex, resolveHatchSex, hasEggTiming, isHatchableEgg, startEggTiming } from './egg_incubation.js';
import { planOrganSpan, commitCoreSpan, commitConversions, placentaSupply } from './nourishment_span.js';
import { getOrganStorageModifiers, getStorageModifiers } from './placenta_conversion.js';
import { getMaternalActivity, getCoreConversionFactor, calculateAmorphousLaborSignal,
  applyCoreDamageBatch, calculateCoreDamage, getCoreState, resolveCervixSqueezeOff, getCoreWindowUsage, resolveCoreFusion, resolveCoreSplit, resolveCoreForcedDetach, resolveProdromalCoreYield, classifyCoreKnockAction, resolveCoreAssist, resolveCoreSummon, resolveCoreDrawResonance } from './symbiotic_core.js';
import { allocateNourishment } from './nourishment_budget.js';
import {
  describeHardBlock, AFTERBIRTH_LABELS, AFTERBIRTH_MAX_SEVERITY, AFTERBIRTH_TYPES, advanceAfterbirth, getAfterbirthThreshold, getFluidMotionFactors, applyBellyFluid,
  PREVIA_FACTOR, RUPTURE_GUSH_SHARE, getPlacentaFluidSupply, SEAL_REAL_TIME_STAGES, SEAL_STAGE_RATES, getCrossedSealThresholds, getDefaultCervicalSeal, getDescentFactor,
  getFetusNormalFluid, getFluidRatio, getFluidSupplyFactor, getFluidTendency, getHatchDecay, getLeakRate, getRefillRate, getSealLossRate,
  getShellDamage, getUterineScarFactor, integrateFluidSpan, resolveAfterbirthItem, sortAfterbirth,
} from './gestation_fluid.js';
import { buildFluidPools, estimateFluidShare, getFluidPoolKey, migrateGestationFluid } from './gestation_pools.js';
import { getMembraneKnockChance, getMembraneKnockCost, WAITING_HEALTH_PER_DAY, YOLK_EPSILON, getYolkDemand, distributeKnockMilk, distributeMilk, getActivityFactor, getAutonomousWallKnockChance, getBroodMultiplier, getEggHealthGain, getEggWeightGain, getForagingTier, getGrowthDemand, getKnockQuotaWindow, getMembraneBirthBonus, getMembranePassageLoad, getMilkCapacity, getMilkCompetition, getMilkDemand, getMilkExtensionFactor, getMilkHealthDelta, getMilkNutritionFactor, getMilkRatio, getMilkVitalityFactor, getMilkAdaptation, getMembraneNodeWear, getMixedTermMultiplier, getOvoviviSignal, getPosttermFloor, getWallKnockEffect, scaleCooperativeKnocks, shouldEatCompanionEgg, KNOCK_MILK_QUOTA_SHARE, KNOCK_PRESSURE_QUOTA_SHARE } from './ovovivi.js';
import { arbitrateIntents, canGiveFood, getDailyRivalryCap, getEggShareChance, getEggStealSuccess, getGiveChance, getMilkGiveAmount, getMilkStealAmount, getRivalryChance, getRivalryState, getStealSuccess, getStealWill, getAttack, shuffle as shuffleList } from './sibling_feed.js';
export { TOOL_DEFINITIONS };

function clampNumber(value, min, max, fallback = 0) {
  const next = Number(value);
  if (!Number.isFinite(next)) return fallback;
  return Math.max(min, Math.min(max, next));
}

function ensureWardrobeState(profile) {
  if (!profile.wardrobe || typeof profile.wardrobe !== 'object' || Array.isArray(profile.wardrobe)) profile.wardrobe = {};
  profile.wardrobe.enabled = true;
  const sourceItems = Array.isArray(profile.wardrobe.items) ? profile.wardrobe.items : [];
  const items = [];
  for (const source of sourceItems) {
    const item = normalizeWardrobeItem(source);
    if (!item || items.some((existing) => existing.id === item.id)) continue;
    items.push(item);
  }
  if (!items.some((item) => item.id === DEFAULT_WARDROBE_ITEM.id)) items.unshift({ ...DEFAULT_WARDROBE_ITEM });
  profile.wardrobe.items = items;
  return profile.wardrobe;
}

function hasBreedingPsychology(profile) {
  const stageProfiles = profile?.psychology?.stageProfiles;
  return Boolean(stageProfiles && typeof stageProfiles === 'object' && !Array.isArray(stageProfiles)
    && Object.keys(stageProfiles).length > 0);
}

function getAvailableOutfitItems(profile) {
  const wardrobe = ensureWardrobeState(profile);
  const transientItems = Array.isArray(profile?.outfit?.transientItems)
    ? profile.outfit.transientItems.map(normalizeWardrobeItem).filter(Boolean).map((item) => ({ ...item, source: 'transient' }))
    : [];
  return [...wardrobe.items, ...transientItems.filter((item) => item.id !== DEFAULT_WARDROBE_ITEM.id)];
}

function findOutfitItem(profile, itemRef, slot = '') {
  return resolveWardrobeItemRef(getAvailableOutfitItems(profile), itemRef, slot);
}

function ensureOutfitState(profile) {
  ensureWardrobeState(profile);
  if (!profile.outfit || typeof profile.outfit !== 'object' || Array.isArray(profile.outfit)) profile.outfit = {};
  profile.outfit.transientItems = normalizeTransientOutfitItems(profile.outfit.transientItems);
  const mainItem = profile.outfit.mainItemId === null || profile.outfit.mainItemId === undefined
    ? null
    : findOutfitItem(profile, profile.outfit.mainItemId, 'main');
  const accessoryItems = Array.isArray(profile.outfit.accessoryItemIds)
    ? profile.outfit.accessoryItemIds
      .map((ref) => findOutfitItem(profile, ref, 'accessory'))
      .filter(Boolean)
    : [];
  profile.outfit.mainItemId = mainItem ? mainItem.id : null;
  profile.outfit.accessoryItemIds = accessoryItems
    .map((item) => item.id)
    .filter((id, index, list) => list.indexOf(id) === index);
  profile.outfit.wearState = sanitizeWearState(profile.outfit.wearState);
  if (!('pregFit' in profile.outfit)) profile.outfit.pregFit = null;
  return profile.outfit;
}

function getOutfitItems(profile) {
  const outfit = ensureOutfitState(profile);
  const main = outfit.mainItemId === null ? null : findOutfitItem(profile, outfit.mainItemId, 'main');
  const accessories = outfit.accessoryItemIds
    .map((id) => findOutfitItem(profile, id, 'accessory'))
    .filter(Boolean);
  return [...(main ? [main] : []), ...accessories];
}

function getOutfitDimensionTotals(profile) {
  const totals = Object.fromEntries(WARDROBE_DIMENSIONS.map((key) => [key, 0]));
  const items = getOutfitItems(profile);
  for (const item of items) {
    for (const key of WARDROBE_DIMENSIONS) totals[key] += clampNumber(item[key], -10, 10, 0);
  }
  const cap = items.some((item) => item?.maternity === true) ? WARDROBE_MATERNITY_CAP : WARDROBE_DIMENSION_CAP;
  for (const key of WARDROBE_DIMENSIONS) totals[key] = clampNumber(totals[key], 0, WARDROBE_BELLY_DIMENSIONS.includes(key) ? cap : WARDROBE_CLIMATE_CAP, 0);
  return totals;
}

/** 这一胎的生长型：看胎儿自己的族与血统，占比相同随母、万族相容受孕的随父（race_config.js pickDominantRaceName） */
export function getFetusGrowthShape(profile, fetus) {
  return getFetalGrowthShapeByRace(fetus?.race, fetus?.bloodline, profile?.base?.race || null, profile?.base?.bloodline || null, fetus);
}

/**
 * 胎量与胎重：胎重（fetus.weight）是这一胎足月时比同族标准胎大多少（1.0 ＝ 该族理想的足月大小，不跨族比较；
 *   混血与跨族受孕由体型差换算），受精时就定下、整个孕期不变；
 * 份量倍率（fetalBulkRatio）是这一族每胎占肚子多少；生长型份量（0 → 足月 1）是现在长到哪里。
 * 某一刻的胎量 ＝ 生长型份量 × 胎重 × 份量倍率（伴生卵另计）。
 */
export function getFetusBulk(profile, fetus) {
  const effectivePregnantDays = clampNumber(profile?.pregnant?.effectivePregnantDays, 0, 9999, 0);
  const ownAge = Math.max(0, effectivePregnantDays - clampNumber(fetus?.conceivedAtDays, 0, 9999, 0));
  return getFetalGrowth(ownAge, getFetusGrowthShape(profile, fetus))
    * clampNumber(fetus?.weight, 0.33, 3.0, 1.0) * getFetalBulkRatioByRace(fetus?.race, fetus?.bloodline);
}

/**
 * 母体感觉得到胎动的胎量门槛：人类型单胎约孕 18–19 周（份量 0.16）；经产妇早一点（×0.75，约 16–17 周）。
 * 看胎量不看孕龄：早熟型的族早早就感觉得到，晚成型、窝仔小的族要晚得多。
 */
export const FETAL_MOVEMENT_PERCEIVE_BULK = 0.16;
export const FETAL_MOVEMENT_PAROUS_FACTOR = 0.75;
/** 假宫缩的胎量门槛（整窝合计）：人类型单胎约孕 20 周 */
export const FALSE_CONTRACTION_MIN_BULK = 0.2;

/** 她现在感觉得到胎动吗：有一胎（能自由动、不在宿主体内）胎量过门槛；前壁胎盘隔着的那一胎门槛 ×1.3 */
export function canFeelFetalMovement(profile) {
  const stage = String(profile?.base?.stage || '');
  if (!PREGNANCY_STAGES.includes(stage) && stage !== '产兆前驱' && !LABOR_STAGES.includes(stage)) return false;
  const fetuses = Array.isArray(profile?.pregnant?.fetuses) ? profile.pregnant.fetuses : [];
  const births = clampNumber(profile?.experience?.naturalBirthExperience, 0, 999, 0) + clampNumber(profile?.experience?.surgicalBirthExperience, 0, 999, 0);
  const threshold = FETAL_MOVEMENT_PERCEIVE_BULK * (births > 0 ? FETAL_MOVEMENT_PAROUS_FACTOR : 1);
  return fetuses.some((fetus) => fetus && !fetus.pendingImplantation && !getEnclosingHost(fetus, fetuses)
    && getFetusBulk(profile, fetus) >= threshold
      * (isAnteriorCushion(getOrganOfFetus(profile.pregnant, fetus), profile.pregnant) ? ANTERIOR_CUSHION_FEEL_FACTOR : 1));
}

/**
 * 肚子实际装了多少：每胎「生长型份量 × 胎重 × 份量倍率」加总，伴生卵按份量随所属那胎一起长大。
 * 生长型份量足月为 1（fetal_growth.js），各型只差在什么时候长得快。
 * 份量倍率表达窝仔物种每只较小（getFetalBulkRatioByRace），只管肚子大小，胎重本身不动。
 * 与 fetalEnergyDrain 同源但不除以承载耐受——耐受是「扛不扛得住」，
 * 肚子多大只看装了多少；除下去会让高耐受的龙娘足月像七个月、低耐受的一胎就撑爆
 */
export function getFetalBulk(profile) {
  const fetuses = Array.isArray(profile?.pregnant?.fetuses) ? profile.pregnant.fetuses : [];
  return fetuses.reduce((sum, fetus) => sum + getFetusOccupiedBulk(profile, fetus), 0);
}

/** 一胎连同它的伴生卵占的胎量：孕肚大小与子宫内各层的空间都照它算 */
function getFetusOccupiedBulk(profile, fetus) {
  const effectivePregnantDays = clampNumber(profile?.pregnant?.effectivePregnantDays, 0, 9999, 0);
  const ownAge = Math.max(0, effectivePregnantDays - clampNumber(fetus?.conceivedAtDays, 0, 9999, 0));
  const weight = clampNumber(fetus?.weight, 0.33, 3.0, 1.0);
  const eggs = Math.max(0, Math.floor(Number(fetus?.companionEggCount) || 0));
  // 伴生卵只影响孕肚大小，不进代谢负担；单颗份量依胎儿族的典型卵群缩小
  const eggBulk = eggs > 0 ? eggs * getCompanionEggBulk(fetus?.race, fetus?.bloodline, fetus) : 0;
  return getFetalGrowth(ownAge, getFetusGrowthShape(profile, fetus)) * (weight * getFetalBulkRatioByRace(fetus?.race, fetus?.bloodline) + eggBulk);
}

/**
 * 孕肚大小 = 基础 + 子宫、羊水、胎盘随孕周长大 + 肚子装的量（胎量）。锚点：
 * 足月单胎 1.0 = 7、双胎 1.0 = 8.5、三胎 1.0 = 10，与母体种族无关。
 * 它是身体量，不属于衣柜：像素图、外观描述、衣服合身度都读它（getBellySize）。
 * 10 是任何衣服的极限（衣柜量表满格）；之后照样往上算到 15「爆表」：足月五胎约 13，过期再撑到 15 为止，
 * 免得巨胎或大量伴生卵算出没有意义的大数。产后恢复与胎内回归不是撑大的肚子，仍以 10 为顶。
 */
export const BELLY_SIZE_FULL = 10;
export const BELLY_SIZE_MAX = 15;
export function calculatePregnantBellySize(profile) {
  const pregnant = profile?.pregnant || {};
  const effectiveDays = clampNumber(pregnant.effectivePregnantDays, 0, 9999, 0);
  // 胚前期还没开始长（基础、孕程项与胎量都是 0），孕早期平滑接上，14 周起与原本相同
  const ramp = getEarlyBodyRamp(effectiveDays);
  if (ramp <= 0) return 0;
  // 以预产期为准，不用各阶段总长：临产期延到 42 周后总长是 294，会把孕程项整体压低
  const progress = Math.min(1.25, effectiveDays / DUE_DATE_DAYS) * ramp;
  const base = 0.5 * ramp;
  const progressSize = Math.pow(progress, 1.35) * 5;
  const bulkSize = getFetalBulk(profile) * 1.5;
  return applyGestationFluidToBelly(profile, base + progressSize + bulkSize);
}

/**
 * 1.7.5 孕液修正（主案 §6）：孕肚 = clamp(原始未截顶孕肚 + 0.8 × (ΣV − B) / 800, 0, 15)。
 * B 是同龄胎生的外观基线 Σ S_i × F(各胎有效孕周)，逐胎相加、不看分池，免得解殼瞬间跳变；
 * 所以正常胎生 V = N = B 时不变，孵后宫腔液补足会变大、转殼回收会回缩、破水后变小（胎儿仍在）
 */
function applyGestationFluidToBelly(profile, raw) {
  const pools = buildFluidPools(profile?.pregnant);
  if (!pools.length) return clampNumber(raw, 0, BELLY_SIZE_MAX, 0);
  let volume = 0;
  let baseline = 0;
  for (const pool of pools) {
    for (const member of pool.members) {
      volume += member.stored ?? estimateFluidShare(pool, member);
      baseline += getFetusNormalFluid({ curve: 'F', ownDays: member.ownDays, sacFactor: 1, bulkRatio: member.bulkRatio, weight: member.weight });
    }
  }
  return applyBellyFluid(raw, volume, baseline);
}

// 产后的孕肚：从产后初期的大小随恢复进度线性回缩到 0。
const POSTPARTUM_START_BELLY_SIZE = 4;

/**
 * 胎内回归。一名已注册角色回到另一名角色子宫内成为胎儿，
 * 经过一段过渡后转入正常妊娠，出生时是全新个体（新的 child id）。
 *
 * 之所以需要一个独立阶段而不是直接塞进孕早期：过渡期间胎重是上限 3.0
 * （一个成人体积的东西刚进去），孕肚大小顶到上限，两者都要随时间回落。
 * 直接进孕早期的话，updateFetalEnergyDrain 会拿 3.0 的胎重去算供养力，
 * 变成一场怪物妊娠。
 */
/**
 * 工具参数里的人名允许直接写 ST 的 user 宏。这些名字会原样存进 sperms[*].male、
 * fetuses[*].fathers、children[*].fathers，最后成为血缘图上的节点 id——
 * 不解析的话族谱上会冒出一个叫「{{user}}」的人，而且同一个人写法不同就变成两个节点。
 *
 * 刻意只认完整的 user 别名，不跑 substituteParams：那会把任何含大括号的名字一起改写，
 * 风险大于收益。
 */
const ST_USER_NAME_ALIASES = new Set(['user', '{user}', '{{user}}', '<user>']);
const PERSON_NAME_ARG_KEYS = ['female', 'male', 'provider', 'fathers', 'returner', 'partner', 'selectedFather', 'to', 'subject', 'holder', 'actor'];

function resolveUserAliasName(value) {
  const raw = String(value ?? '').trim();
  if (!raw || !ST_USER_NAME_ALIASES.has(raw.toLowerCase())) return null;
  const userName = String(getContextSafe()?.name1 || '').trim();
  return userName || null;
}

export function resolvePersonNameField(value) {
  if (typeof value !== 'string') return value;
  const whole = resolveUserAliasName(value);
  if (whole) return whole;
  // 嵌合体的双父源写成 "A × B"。只按全角 × 拆——lineage 读取时也接受拉丁 x，
  // 但拿它来改写会把 Max 这种名字切坏，宁可漏解析也不要毁掉名字。
  if (!value.includes('×')) return value;
  const parts = value.split('×');
  let changed = false;
  const next = parts.map((part) => {
    const resolved = resolveUserAliasName(part);
    if (resolved) { changed = true; return resolved; }
    return part.trim();
  });
  return changed ? next.filter(Boolean).join(' × ') : value;
}

function resolvePersonNameArgs(args) {
  if (!args || typeof args !== 'object' || Array.isArray(args)) return args;
  let changed = false;
  const next = { ...args };
  for (const key of PERSON_NAME_ARG_KEYS) {
    const resolved = resolvePersonNameField(next[key]);
    if (resolved !== next[key]) {
      next[key] = resolved;
      changed = true;
    }
  }
  return changed ? next : args;
}

/** 已经警告过的未知阶段，避免每次推进都刷一次 console */
const reportedUnknownStages = new Set();

const WOMB_RETURN_STAGE = '回归期';
/** 回归期刚开始的生殖疼痛（撑满之痛），照剩余时间线性降到 0 */
const WOMB_RETURN_PAIN = 6;
const WOMB_RETURN_PEAK_BELLY_SIZE = 10;
const WOMB_RETURN_PEAK_WEIGHT = 3.0;

/** 承载者允许被回归的阶段：子宫得是空的（有东西会被净空），且不能正在妊娠或生产 */
function canAcceptWombReturn(stage) {
  return MENSTRUAL_STAGES.includes(stage) || stage === '无经期';
}

/** 这个角色现在是别人肚子里的一颗胎儿 */
function getWombReturnHost(character) {
  return String(character?.profile?.base?.wombReturnHost || '').trim();
}

/**
 * 被冻结的角色不得再被生理类工具改动。冻结原本只挡住 bsPassedTime，
 * 但 bsSetMenstrualPhases 之类照样能改她的阶段——一颗胎儿被设成排卵期，
 * 而且她的阶段永远不会再推进，等于把状态锁在一个假值上。
 */
const WOMB_FROZEN_BLOCKED_TOOLS = new Set([
  'bsSetMenstrualPhases',
  'bsReproductiveIntervention',
  'bsAssistFetalPosition',
  'bsAddSperm',
  'bsDrainSperm',
  'bsImplantEmbryo',
  'bsAbortion',
  'bsChildbirth',
  'bsExtendPregnancy',
  'bsFetalEvent',
  'bsReproductiveCare',
  'bsReproductiveExam',
  'bsPhysiology',
  'bsExcreteMetabolism',
  'bsAdjustMetabolism',
]);

function wombReturnProgress(state) {
  const total = clampNumber(state?.totalHours, 0, 99999, 0);
  if (total <= 0) return 1;
  const remaining = clampNumber(state?.remainingHours, 0, 99999, 0);
  return clampNumber(1 - (remaining / total), 0, 1, 1);
}

/** 过渡期间的胎重：3.0 线性回落到 1.0 */
function applyWombReturnWeight(profile) {
  const state = profile?.pregnant?.wombReturn;
  const fetuses = Array.isArray(profile?.pregnant?.fetuses) ? profile.pregnant.fetuses : [];
  const progress = wombReturnProgress(state);
  const weight = WOMB_RETURN_PEAK_WEIGHT - ((WOMB_RETURN_PEAK_WEIGHT - 1) * progress);
  for (const fetus of fetuses) {
    if (!Array.isArray(fetus?.tags) || !fetus.tags.includes('rebirth')) continue;
    fetus.weight = clampNumber(weight, 0.33, 3.0, 1.0);
  }
  updateFetalEnergyDrain(profile);
}

/**
 * 结算回归期：转入胚前期。overflowDays 是超出回归期的那段时间，
 * 带进妊娠而不是丢掉——否则一次推进 5 小时、回归期只剩 2 小时的话，
 * 另外 3 小时会凭空消失。
 */
function finishWombReturn(profile, overflowDays, name, notify) {
  const base = profile.base || {};
  const pregnant = profile.pregnant || {};
  const state = pregnant.wombReturn || {};
  state.remainingHours = 0;
  applyWombReturnWeight(profile);
  delete pregnant.wombReturn;

  // 胚前期第一天。不能从 0 起算——syncCharacterStageFromProfile 会把
  // 「妊娠阶段但孕龄 0」判定成尚未着床，直接把阶段弹回排卵期，回归结果就此消失。
  // 也不套用正常受孕的产科偏移（约半个周期）：回归没有受精事件，
  // 凭空多出两周孕龄会让它变成「胚前期第 14 天」，与「回归结束即第一天」矛盾。
  const carried = Math.max(0, Number(overflowDays) || 0);
  const speed = clampNumber(getGestationEffectiveSpeed(profile), 0, GESTATION_SPEED_MAX, 1);
  const startDays = 1 + carried;
  pregnant.pregnantDays = startDays;
  pregnant.effectivePregnantDays = startDays * speed;
  for (const fetus of Array.isArray(pregnant.fetuses) ? pregnant.fetuses : []) fetus.amnionDurability = AMNION_INTACT;
  pregnant.fetusesCount = Array.isArray(pregnant.fetuses) ? pregnant.fetuses.length : 0;
  base.stage = '胚前期';
  base.days = startDays;
  base.fertilizationDays = 0;
  profile.experience = {
    ...(profile.experience || {}),
    pregnantExperience: clampNumber(profile?.experience?.pregnantExperience, 0, 999, 0) + 1,
  };
  refreshOutfitPregFit(profile);
  updateFetalEnergyDrain(profile);
  if (notify) notify.firstly = `${name}的回归期结束，进入了胚前期`;
  return true;
}

/** 回归期的时间推进。回传是否已结算进胚前期 */
function advanceWombReturn(profile, deltaDays, name, notify) {
  const base = profile.base || {};
  const pregnant = profile.pregnant || {};
  const state = pregnant.wombReturn;
  if (!state) return finishWombReturn(profile, 0, name, notify);

  const remaining = clampNumber(state.remainingHours, 0, 99999, 0);
  const passedHours = Math.max(0, Number(deltaDays) || 0) * 24;
  if (passedHours < remaining) {
    state.remainingHours = remaining - passedHours;
    base.days = clampNumber(base.days, 0, 9999, 0) + deltaDays;
    applyWombReturnWeight(profile);
    refreshOutfitPregFit(profile);
    return false;
  }
  return finishWombReturn(profile, (passedHours - remaining) / 24, name, notify);
}

function applyWombReturn(chatState, args) {
  const female = String(args?.female || '').trim();
  const returnerName = String(args?.returner || '').trim();
  const character = chatState.characters?.[female];
  if (!female || !character) {
    return { applied: false, message: `bsWombReturn skipped: unknown character ${female || '(empty)'}.` };
  }
  if (!returnerName) {
    return { applied: false, message: `bsWombReturn skipped for ${female}: returner 不可为空。` };
  }
  // returner 不必是已注册角色。常态其实是 user 被吞、或吞一个路人——
  // 两者都不在 characters 里；硬性要求注册会把最常见的用法挡在门外。
  const returner = chatState.characters?.[returnerName] || null;
  // 钻进自己的子宫在物理上说不通，而且母父同一人会被标成自交
  if (returnerName === female) {
    return { applied: false, message: `bsWombReturn skipped for ${female}: 角色不能回归自己的子宫。` };
  }
  // 承载者自己是别人肚子里的胎儿：她的阶段永远不会推进，回归期会卡死在里面
  const hostFrozenIn = getWombReturnHost(character);
  if (hostFrozenIn) {
    return {
      applied: false,
      message: `bsWombReturn skipped for ${female}: 她本人正在 ${hostFrozenIn} 体内作为胎儿，不能同时作为承载者。`,
    };
  }
  // 一个人不能同时是两个人肚子里的胎儿（只有已注册角色才追踪得到这件事）
  const returnerFrozenIn = returner ? getWombReturnHost(returner) : '';
  if (returnerFrozenIn) {
    return {
      applied: false,
      message: `bsWombReturn skipped for ${female}: ${returnerName} 已经在 ${returnerFrozenIn} 体内，不能重复回归。`,
    };
  }
  const stage = String(character?.profile?.base?.stage || '');
  if (stage === WOMB_RETURN_STAGE) {
    return { applied: false, message: `bsWombReturn skipped for ${female}: 已经在回归期，不能重复回归。` };
  }
  if (!canAcceptWombReturn(stage)) {
    return {
      applied: false,
      message: `bsWombReturn skipped for ${female}: 当前阶段为 ${stage || '未知'}，只有月经阶段或无经期才能接受胎内回归。`,
    };
  }

  const next = cloneValue(character);
  const profile = next.profile || {};
  const base = profile.base || {};
  const pregnant = profile.pregnant || {};

  // 子宫直接净空：残留精液不清的话，回归期结束进胚前期时会再受精一次，
  // 变成「回归胎 + 野生胎」的双胞胎
  base.sperms = [];
  base.eggs = 0;
  base.fertilizationDays = 0;
  base.penetrationState = 'idle';
  base.penetrationSource = null;
  base.penetrationFit = null;
  pregnant.fetuses = [];
  pregnant.fetusesCount = 0;
  pregnant.fetalEnergyDrain = 0;

  const returnerProfile = returner?.profile || {};
  const returnerBase = returnerProfile.base || {};
  const motherRace = parseRaceDescriptor(base.race || '人类').race || '人类';
  // 种族来源依序：显式传入 > 已注册角色自己的种族 > 与承载者同族
  const explicitRace = String(args?.returnerRace || '').trim();
  const parsedReturner = explicitRace ? parseRaceDescriptor(explicitRace) : null;
  const fatherRace = parsedReturner?.race
    || parseRaceDescriptor(returnerBase.race || motherRace).race
    || motherRace;
  const fatherAncestry = getBloodlineInfo(fatherRace, parsedReturner?.bloodline ?? returnerBase.bloodline,
    parsedReturner?.bloodline ? 'explicit' : returnerBase.bloodlineSource);
  const ancestry = deriveFetusAncestry(base, { race: fatherRace, ...fatherAncestry });
  const fetusRace = ancestry.race;
  const fatherDerivedType = parsedReturner?.derivedType
    || (returnerBase.derivedType ? String(returnerBase.derivedType) : null);
  const derivedSeed = getDerivedInheritanceSeed(base.derivedType ? String(base.derivedType) : null, fatherDerivedType);

  pregnant.fetuses = [{
    embryoId: allocateEmbryoId(pregnant),
    fusionCheckedWith: [],
    tags: ['rebirth'],
    fathers: returnerName,
    provider: null,
    providerSources: [],
    ...ancestry,
    fatherRace,
    fatherBloodline: fatherAncestry.bloodline,
    fatherBloodlineSource: fatherAncestry.bloodlineSource,
    fatherDerivedType,
    fatherBodySize: clampIndividualBodySize(returnerBase.bodySize),
    gender: deriveFetusGender(fetusRace, ancestry.bloodline),
    embryoType: getEmbryoTypeByRace(fetusRace, ancestry.bloodline, getBloodlineInfo(base.race || '人类', base.bloodline, base.bloodlineSource).bloodline),
    // 回归者本身就是唯一的有效个体，没有伴生卵。
    companionEggCount: 0,
    // 刚进去时是一个成人的体积，之后随回归期线性回落到 1.0
    weight: WOMB_RETURN_PEAK_WEIGHT,
    tendencyAngle: randomInt(0, 360),
    backSide: randomBackSide(),
    affinity: derivedSeed.affinity,
    maternalDerivedTypeProgress: derivedSeed.progress,
    // 天赋跟着回归者走，技能不传：身体是新的，资质是旧的
    talents: normalizeTalentList(returnerProfile.talents),
  }];
  pregnant.fetusesCount = 1;
  setVisualCue(profile, 'rebirth');

  // 不能静默把垃圾值当成 0：那会让「传错参数」变成「瞬间完成回归」，
  // 与本档其他工具要求显式传值的做法一致
  const rawHours = args?.hours === undefined || args?.hours === null ? 0 : Number(args.hours);
  if (!Number.isFinite(rawHours) || rawHours < 0) {
    return { applied: false, message: `bsWombReturn skipped for ${female}: hours 必须是不小于 0 的数字。` };
  }
  const hours = clampNumber(rawHours, 0, 99999, 0);
  pregnant.wombReturn = { returner: returnerName, totalHours: hours, remainingHours: hours };
  base.stage = WOMB_RETURN_STAGE;
  base.days = 0;
  profile.base = base;
  profile.pregnant = pregnant;
  next.profile = profile;

  const notify = profile.notify || {};
  if (hours <= 0) {
    // 瞬间完成：当场结算进胚前期，否则阶段会停在「回归期、剩 0 小时」，
    // 要等下一次 bsPassedTime 才翻页
    finishWombReturn(profile, 0, female, notify);
  } else {
    applyWombReturnWeight(profile);
    refreshOutfitPregFit(profile);
    notify.firstly = `${returnerName}回到了${female}的子宫内`;
  }
  profile.notify = notify;
  chatState.characters[female] = next;

  // 只有已注册角色需要冻结；未注册的 returner 本来就不在系统里跑
  if (returner) {
    const frozen = cloneValue(returner);
    frozen.profile = frozen.profile || {};
    frozen.profile.base = { ...(frozen.profile.base || {}), isHere: false, wombReturnHost: female };
    chatState.characters[returnerName] = frozen;
  }

  return {
    applied: true,
    message: `bsWombReturn applied: ${returnerName} returned into ${female}`
      + `${hours > 0 ? ` for ${hours}h` : ' instantly'}`
      + `${returner ? `; ${returnerName} frozen.` : '; returner is unregistered, nothing frozen.'}`,
  };
}


function calculatePostpartumBellySize(profile) {
  const days = clampNumber(profile?.base?.days, 0, 9999, 0);
  const recoveryDays = getStageLimit(profile, '产后恢复') || 56;
  const progress = Math.min(1, days / recoveryDays);
  return clampNumber(POSTPARTUM_START_BELLY_SIZE * (1 - progress), 0, BELLY_SIZE_FULL, 0);
}

/**
 * 回归期的孕肚：一个成人体积的东西刚进去，直接顶到上限，
 * 再随剩余时间线性回落。不能走 calculatePregnantBellySize——那个是从
 * effectivePregnantDays 与胎量推的，回归期两者都是 0，
 * 算出来只有 0.5，与「肚子直接撑满」完全相反。
 */
function calculateWombReturnBellySize(profile) {
  const state = profile?.pregnant?.wombReturn;
  const total = clampNumber(state?.totalHours, 0, 99999, 0);
  if (total <= 0) return 0;
  const remaining = clampNumber(state?.remainingHours, 0, 99999, 0);
  return clampNumber(WOMB_RETURN_PEAK_BELLY_SIZE * (remaining / total), 0, BELLY_SIZE_FULL, 0);
}

/** 有孕肚的阶段：真妊娠、产兆前驱、产程、产后恢复、回归期；其余为 0 */
function hasBellyStage(stage) {
  return stage === '产后恢复'
    || stage === WOMB_RETURN_STAGE
    || isTruePregnancyStage(stage)
    || stage === '产兆前驱'
    || LABOR_STAGES.includes(stage);
}

/**
 * 孕肚大小（0–15，10 为衣服的极限，超过为爆表）。身体量，不看衣柜开没开：
 * 由当下的孕程、胎量、产后恢复或回归进度即时算出，不存档。
 */
export function getBellySize(profile) {
  const stage = String(profile?.base?.stage || '');
  if (!hasBellyStage(stage)) return 0;
  if (stage === WOMB_RETURN_STAGE) return calculateWombReturnBellySize(profile);
  if (stage === '产后恢复') return calculatePostpartumBellySize(profile);
  return calculatePregnantBellySize(profile);
}

// ---- 身材的长期变化（bsGrowBody，1.3.1）----
// 门槛：上次改变（base.bodyChangedAtAge）之后过了一个生日（法定岁数多了 1，1.5.3），之后任何时候都能记，剧情什么时候变就什么时候记。
// 幅度不设上限，种族之间差太多，交给模型照种族与年龄判断，只夹在栏位本身的范围内。

/** 上次改变后要过几个生日才能再记 */
export const GROWTH_MIN_YEARS = 1;

/**
 * 还要等几年（地球年，≤ 0 表示现在就能记）：等到上次改变之后的下一个生日（照聊天历法的年）。
 * 没有年龄或锚点时当作刚注册，等满一个当地年。
 */
export function getGrowthWaitYears(base = {}) {
  const calendar = getActiveCalendar();
  const age = Number(base?.age);
  const anchor = Number(base?.bodyChangedAtAge);
  if (!Number.isFinite(age) || !Number.isFinite(anchor)) return fromLocalYears(GROWTH_MIN_YEARS, calendar);
  return fromLocalYears(legalAge(anchor, calendar) + GROWTH_MIN_YEARS, calendar) - age;
}

/**
 * 精方的长期变化（male）：体型、剑偏移、档案精子品质。门槛与卵方相同，锚点存在精方档案；
 * 扶她的体型在卵方那份，要用 female 改。精方没有认知纪录，变化只写在回传里。
 */
function applyGrowSire(chatState, args, male) {
  const skip = (reason) => ({ applied: false, message: `bsGrowBody skipped for ${male}: ${reason}` });
  const record = getSireRecord(chatState, male);
  if (!record) return skip('unknown sire; male must be a registered sire.');
  const resolved = resolveSireBase(chatState, male);
  const age = Number(resolved?.base?.age);
  if (!Number.isFinite(age) || age <= 0) return skip('this sire has no recorded age; set it on the variables page first.');
  if (record.bodyChangedAtAge == null || !Number.isFinite(Number(record.bodyChangedAtAge))) record.bodyChangedAtAge = age;
  const wait = getGrowthWaitYears({ age, bodyChangedAtAge: record.bodyChangedAtAge });
  if (wait > 1e-9) return skip(`no birthday has passed since the last change (age ${Math.round(age * 100) / 100}, last change at ${Math.round(Number(record.bodyChangedAtAge) * 100) / 100}); next birthday in about ${Math.ceil(wait * 365)} days.`);
  for (const key of ['vitalityLevel', 'psyStressLevel', 'build', 'bust', 'hip', 'eggQuality']) {
    if (args?.[key] !== undefined) return skip(`${key} is a female field; sires take bodySize, swordOffset or spermQuality.`);
  }
  const delta = (key) => {
    const value = Number(args?.[key]);
    return Number.isFinite(value) && value !== 0 ? value : null;
  };
  const changes = [];
  const sizeDelta = delta('bodySize');
  if (sizeDelta !== null) {
    if (resolved.kind === 'character') return skip('a futa keeps her body size on the female record; change it with female.');
    const size = resolveBodySize({ race: record.race, bloodline: record.bloodline, bodySize: record.bodySize });
    if (size.kind !== 'fixed') return skip('this sire has a variable or unknown body size.');
    const nextSize = clampIndividualBodySize(size.size + sizeDelta);
    if (nextSize !== null) {
      changes.push(`bodySize ${size.size}→${nextSize}`);
      record.bodySize = nextSize;
    }
  }
  const swordDelta = delta('swordOffset');
  if (swordDelta !== null) {
    const before = normalizeSwordOffset(record.swordOffset);
    record.swordOffset = normalizeSwordOffset(before + swordDelta);
    changes.push(`swordOffset ${before}→${record.swordOffset}`);
  }
  const qualityDelta = delta('spermQuality');
  if (qualityDelta !== null) {
    const before = normalizeSpermQuality(record.spermQuality);
    record.spermQuality = Math.round(normalizeSpermQuality(before + qualityDelta) * 100) / 100;
    changes.push(`spermQuality ${before}→${record.spermQuality}`);
  }
  if (changes.length === 0) return skip('give at least one non-zero change (bodySize, swordOffset or spermQuality).');
  record.bodyChangedAtAge = age;
  return { applied: true, message: `bsGrowBody applied for sire ${male}: ${changes.join(', ')}.` };
}

function applyGrowBody(chatState, args, sourceId = '') {
  const male = String(args?.male || '').trim();
  if (male && String(args?.female || '').trim()) return { applied: false, message: 'bsGrowBody skipped: give female or male, not both.' };
  if (male) {
    if (!String(args?.reason || '').trim() || !String(args?.time || '').trim()) return { applied: false, message: `bsGrowBody skipped for ${male}: reason and time are required.` };
    return applyGrowSire(chatState, args, male);
  }
  const female = String(args?.female || '').trim();
  const character = chatState.characters?.[female];
  const skip = (reason) => ({ applied: false, message: `bsGrowBody skipped for ${female || '(empty)'}: ${reason}` });
  if (!female || !character) return skip('unknown character.');
  const reason = String(args?.reason || '').trim();
  const time = String(args?.time || '').trim();
  if (!reason || !time) return skip('reason and time are required.');
  const base = character.profile?.base || {};
  if (base.age == null || base.age === '' || !Number.isFinite(Number(base.age))) return skip('no recorded age; set it on the variables page first.');
  if (base.bodyChangedAtAge == null || !Number.isFinite(Number(base.bodyChangedAtAge))) base.bodyChangedAtAge = clampNumber(base.age, 0, 99999, 0);
  const wait = getGrowthWaitYears(base);
  if (wait > 1e-9) {
    return skip(`no birthday has passed since the last change (age ${Math.round(Number(base.age) * 100) / 100}, last change at ${Math.round(Number(base.bodyChangedAtAge) * 100) / 100}); next birthday in about ${Math.ceil(wait * 365)} days.`);
  }
  const delta = (key) => {
    const value = Number(args?.[key]);
    return Number.isFinite(value) && value !== 0 ? value : null;
  };
  const changes = [];
  for (const key of ['swordOffset', 'spermQuality']) {
    if (args?.[key] !== undefined) return skip(`${key} is a sire field; change it with male.`);
  }
  for (const key of ['vitalityLevel', 'psyStressLevel']) {
    const d = delta(key);
    if (d === null) continue;
    const before = Math.round(clampNumber(base[key], 1, 7, 4));
    base[key] = Math.round(clampNumber(before + d, 1, 7, before));
    changes.push(`${key} ${before}→${base[key]}`);
  }
  // 卵子品质（1.5.3）：与精方的精子品质同一把尺、同一种增减；改的是个人基准，下一轮开始掷的卵才跟着变
  const eggDelta = delta('eggQuality');
  if (eggDelta !== null) {
    const before = normalizeEggQuality(base.eggQuality);
    base.eggQuality = normalizeEggQuality(before + eggDelta);
    changes.push(`eggQuality ${before}→${base.eggQuality}`);
  }
  const baseline = getBodyBaseline(base);
  for (const key of ['build', 'bust', 'hip']) {
    const d = delta(key);
    if (d === null) continue;
    base[key] = Math.round(clampNumber(baseline[key] + d, 0, 100, baseline[key]) * 100) / 100;
    changes.push(`${key} ${baseline[key]}→${base[key]}`);
  }
  const sizeDelta = delta('bodySize');
  if (sizeDelta !== null) {
    const resolved = resolveBodySize({ race: base.race, bloodline: base.bloodline, bodySize: base.bodySize });
    if (resolved.kind === 'fixed') {
      const nextSize = clampIndividualBodySize(resolved.size + sizeDelta);
      if (nextSize !== null) {
        base.bodySize = nextSize;
        changes.push(`bodySize ${resolved.size}→${nextSize}`);
      }
    } else changes.push('bodySize skipped (variable or unknown size)');
  }
  if (changes.length === 0) return skip('give at least one non-zero change.');
  base.bodyChangedAtAge = clampNumber(base.age, 0, 99999, 0);
  character.profile.base = base;
  refreshOutfitPregFit(character.profile);
  // 变化留在时间轴上：记成一条「经历」认知，不另开历史栏位
  recordExperience(chatState, { female, action: 'cognition', time, method: 'experience', content: `身材变化：${reason}` }, sourceId);
  return { applied: true, message: `bsGrowBody applied for ${female}: ${changes.join(', ')}.` };
}

/**
 * 体重药（1.7.1）：这一段时间里增重、减重药的药效。没怀孕全给母亲（base.build）；
 * 有着床的胎儿时照 α 分：增重母亲拿 getMaternalShare(α)/2、胎儿拿其余，减重反过来（偏养宝时母体先扛）。
 * 胎儿那份直接乘进胎重（夹在 0.33～3），孕肚、胎儿负担、难产风险都跟着胎重走。
 */
export function applyBodyWeightDrugs(profile, tick) {
  const base = profile?.base;
  const end = Number(tick?.nowMinutes);
  const span = Number(tick?.deltaMinutes);
  if (!base || !Number.isFinite(end) || !(span > 0)) return;
  const dose = bodyWeightDrugDose(profile, end - span, end);
  if (!dose.gain.build && !dose.lose.build) return;
  const fetuses = hasBodyGrowthStage(String(base.stage || '')) ? getImplantedFetuses(profile) : [];
  const half = fetuses.length ? getMaternalShare(getAllocationAlpha(profile)) / 2 : null;
  const motherGain = half === null ? 1 : half;
  const motherLose = half === null ? 1 : 1 - half;
  const buildDelta = dose.gain.build * motherGain - dose.lose.build * motherLose;
  if (buildDelta) base.build = Math.round(clampNumber(getBodyBaseline(base).build + buildDelta, 0, 100, 50) * 100) / 100;
  if (half === null) return;
  const fetalLog = dose.gain.fetal * (1 - motherGain) - dose.lose.fetal * (1 - motherLose);
  if (!fetalLog) return;
  for (const fetus of fetuses) {
    fetus.weight = Math.round(clampNumber((Number(fetus.weight) || 1) * Math.exp(fetalLog), 0.33, 3, 1) * 1000) / 1000;
  }
}

// ---- 孕期身体（1.3.1，maternal_body.js）----

/** 身体会随孕程长的阶段：真妊娠、产兆、产程（假孕另算，回归期不长） */
function hasBodyGrowthStage(stage) {
  return isTruePregnancyStage(stage) || stage === '产兆前驱' || LABOR_STAGES.includes(stage);
}

/**
 * 当下的孕期身体增量（体重、胸、臀）。即时算出、不存。
 * 产程中已娩出的胎儿仍算进胎量带动，免得多胎一边生一边缩。
 */
export function getPregnancyBodyIncrements(profile) {
  const base = profile?.base || {};
  const pregnant = profile?.pregnant || {};
  const stage = String(base.stage || '');
  const baseline = getBodyBaseline(base);
  const care = getPrenatalCareKey(pregnant, profile?.belief);
  if (stage === '假孕期') {
    const limit = getPseudoPregnancyLimit(profile);
    const progress = PSEUDO_PREGNANCY_PROGRESS_CAP * Math.min(1, Math.max(clampNumber(base.days, 0, 99999, 0), clampNumber(pregnant.pregnantDays, 0, 99999, 0)) / limit);
    return computeBodyIncrements({ progress, bulkDrive: 1, alpha: baseline.allocationBias, care, averageHealthRatio: 0.5, bustGain: baseline.bustGain, hipGain: baseline.hipGain });
  }
  if (!hasBodyGrowthStage(stage)) return { build: 0, bust: 0, hip: 0 };
  const progress = getBodyProgress(pregnant.effectivePregnantDays);
  const delivered = LABOR_STAGES.includes(stage) ? Math.max(0, Number(pregnant.deliveredCount) || 0) * Math.min(1, progress) : 0;
  const implanted = getImplantedFetuses(profile);
  const averageHealthRatio = implanted.length > 0
    ? implanted.reduce((sum, fetus) => sum + getFetalHealthRatio(fetus), 0) / implanted.length
    : 0.5;
  return computeBodyIncrements({
    progress,
    bulkDrive: getBulkDrive(getFetalBulk(profile) + delivered, progress),
    alpha: getAllocationAlpha(profile),
    care,
    averageHealthRatio,
    bustGain: baseline.bustGain,
    hipGain: baseline.hipGain,
  });
}

/** 产后还没回落的那一份（随恢复进度线性归零） */
function getPostpartumBodyRemainder(profile) {
  if (String(profile?.base?.stage || '') !== '产后恢复') return { build: 0, bust: 0, hip: 0 };
  const recoveryDays = getStageLimit(profile, '产后恢复') || 56;
  const progress = Math.min(1, clampNumber(profile?.base?.days, 0, 9999, 0) / recoveryDays);
  return decayPostpartumBody(profile?.pregnant?.postpartumBody, progress);
}

/**
 * 当下的身体：基准＋孕期增量（或产后待回落的那一份）。
 * 回传 { build, bust, hip, increments }，increments 是相对基准的变化。
 */
export function getCurrentBody(profile) {
  const baseline = getBodyBaseline(profile?.base || {});
  const increments = String(profile?.base?.stage || '') === '产后恢复'
    ? getPostpartumBodyRemainder(profile)
    : getPregnancyBodyIncrements(profile);
  return { ...combineBody(baseline, increments), increments };
}

/**
 * 妊娠结束（分娩、流产、堕胎、见底中断）当下：增量拆成留存（直接加回基准）与回落（产后递减）。
 * 只在身体真的长过的阶段做；产后再清一次不会把待回落的那份洗掉。
 */
function settleBodyAtPregnancyEnd(profile) {
  const base = profile?.base;
  const pregnant = profile?.pregnant;
  if (!base || !pregnant || !hasBodyGrowthStage(String(base.stage || ''))) return;
  const { retained, remainder } = splitPregnancyEndIncrements(getPregnancyBodyIncrements(profile));
  const baseline = getBodyBaseline(base);
  base.build = Math.round(clampNumber(baseline.build + retained.build, 0, 100, baseline.build) * 100) / 100;
  base.bust = Math.round(clampNumber(baseline.bust + retained.bust, 0, 100, baseline.bust) * 100) / 100;
  base.hip = Math.round(clampNumber(baseline.hip + retained.hip, 0, 100, baseline.hip) * 100) / 100;
  pregnant.postpartumBody = remainder;
}

/**
 * 衣服对孕肚的余裕：藏肚、容身两维总值减去孕肚大小。只在有孕肚的阶段存在；保暖与掀解另见 describeOutfitCondition。
 * 藏肚再乘显怀系数（高挑、结实、丰腴、大胸的人较晚藏不住，经产妇较早；足月前收敛到 1，产后不套）。只改 gap，不改孕肚大小。
 */
function refreshOutfitPregFit(profile) {
  if (!profile?.wardrobe?.enabled) return null;
  const outfit = ensureOutfitState(profile);
  const stage = String(profile?.base?.stage || '');
  if (outfit.mainItemId === null || !hasBellyStage(stage)) {
    outfit.pregFit = null;
    return outfit;
  }
  const totals = getOutfitDimensionTotals(profile);
  const bellySize = getBellySize(profile);
  const body = getCurrentBody(profile);
  const experience = profile?.experience || {};
  const showing = hasBodyGrowthStage(stage)
    ? getEffectiveShowingFactor(getShowingFactor({
      sigma: getBodySizeSigma(profile?.base),
      vitalityLevel: profile?.base?.vitalityLevel,
      build: body.build,
      bust: body.bust,
      births: (Number(experience.naturalBirthExperience) || 0) + (Number(experience.surgicalBirthExperience) || 0),
    }), profile?.pregnant?.effectivePregnantDays)
    : 1;
  const cap = getOutfitItems(profile).some((item) => item?.maternity === true) ? WARDROBE_MATERNITY_CAP : WARDROBE_DIMENSION_CAP;
  // totals 与 cap 给画面画量表：藏肚扣的不只是孕肚大小，不能用 gap ＋ 孕肚反推总值
  outfit.pregFit = {
    totals: { masking: totals.masking, capacity: totals.capacity },
    cap,
    gap: {
      masking: clampNumber(totals.masking - bellySize * showing, -20, 20, 0),
      capacity: clampNumber(totals.capacity - bellySize, -20, 20, 0),
    },
  };
  return outfit;
}

/** 这身衣服的保暖、漏风与掀解（客观条件，非孕也有）；衣柜没开或衣着没记录时 known:false。即时算，不存档 */
export function describeOutfitCondition(profile) {
  const bellySize = getBellySize(profile);
  if (!profile?.wardrobe?.enabled || !profile.outfit || profile.outfit.mainItemId === null || profile.outfit.mainItemId === undefined) return describeClothing({ bellySize });
  return describeClothing({ items: getOutfitItems(profile), bellySize, wearState: profile.outfit.wearState });
}

/**
 * 单个排卵期自然排出的卵数：所有物种都是 1 颗。
 *
 * orgasmOvulationAmount 只在高潮时作用（见 maybeTriggerOrgasmOvulation，按活力占比排出），
 * 不再加进自然排卵：否则人类每周期固定 2 颗，受孕率与双胎率绑死，双胎压不下来；
 * 多产物种平时也只排 1 颗，要靠高潮才成窝。
 * 自然排卵也不随排卵期长短累加，「一年一次经期」这类长周期设定才成立。
 */
function getNaturalOvulationTotal() {
  return 1;
}

/**
 * 这次自然排卵排几颗（1.5.3）：避孕药照可靠度压住（乱数从底端判成功：测试固定成 0 时照样压住），
 * 促排卵另外多排几颗
 */
function getOvulationEggCount(profile) {
  const suppression = pillSuppression(profile);
  if (suppression > 0 && Math.random() < suppression) return 0;
  return getNaturalOvulationTotal(profile) + extraOvulationEggs(profile);
}

/** 自然排卵每个排卵期只发生一次，离开排卵期即重置 */
function shouldResetNaturalOvulation(stage) {
  return stage !== '排卵期';
}

// 着床前天数与产科偏移只看活动周期：乏情期不排卵，与这一轮受孕无关
function getImplantationDays(profile) {
  const cycleLength = getActiveMenstrualCycleLength(profile);
  return calculateImplantationDays(cycleLength);
}

function getObstetricPregnancyOffsetDays(profile) {
  return Math.max(0, getActiveMenstrualCycleLength(profile) / 2);
}

/** 人类著床当下的产科孕龄：受精后约 6 天著床，加上末次月经起算的 14 天 */
const HUMAN_IMPLANTATION_GESTATION_DAYS = calculateImplantationDays(28) + 14;
const IMPLANTATION_GESTATION_CAP_DAYS = FIRST_TRIMESTER_END_DAYS;

/**
 * 著床当下的孕龄（有效孕日）。原始值是（著床前天数 + 半个周期）× 妊娠速度，也就是这段时间占物种孕期的比例换回人类刻度；
 * 它是线性的，周期很长（天使、恶魔约一年）或孕速很快（10 倍以上）的物种一著床就会冲过孕早期。
 * 改用饱和曲线：孕龄 = 上限 × 原始 ÷（原始 + 上限 − 20），人类原始 20 仍是 20，排序不变，越接近 14 周越平，永远到不了孕中期。
 * 1.6.6 起着床一律落在胚前期：曲线值超过胚前期最后一天（34）就夹到 34。
 * 1.8.0 卵生孕期减半后多数族会一起撞上 34，所以卵生母体最后四天改成平滑趋近上限，保留族间差异。
 * scale 是压缩比例，产科偏移（妊娠察觉用来扣掉的那段）按同一比例缩。
 */
export function getImplantationGestation(profile) {
  const speed = clampNumber(getGestationEffectiveSpeed(profile), 0, GESTATION_SPEED_MAX, 1);
  const raw = (getImplantationDays(profile) + getObstetricPregnancyOffsetDays(profile)) * speed;
  const cap = IMPLANTATION_GESTATION_CAP_DAYS;
  const age = raw > 0 ? (cap * raw) / (raw + cap - HUMAN_IMPLANTATION_GESTATION_DAYS) : 0;
  const excess = age - (EMBRYONIC_STAGE_LAST_DAY - 4);
  const days = excess > 0 && getEmbryoTypeByRace(profile.base?.race, profile.base?.bloodline) === '卵生'
    ? EMBRYONIC_STAGE_LAST_DAY - 16 / (4 + excess)
    : Math.min(EMBRYONIC_STAGE_LAST_DAY, age);
  const scale = raw > 0 ? days / raw : 1;
  return { days, scale, speed, offsetDays: getObstetricPregnancyOffsetDays(profile) * speed * scale };
}

function randomNumber(min, max, random = Math.random) {
  return random() * (max - min) + min;
}

function randomInt(min, max, random = Math.random) {
  return Math.floor(randomNumber(min, max + 1, random));
}

function wrapAngle(angle) {
  let next = Number(angle) || 0;
  while (next < 0) next += 360;
  while (next >= 360) next -= 360;
  return next;
}

function angleDistance(from, to) {
  const direct = Math.abs(from - to);
  return Math.min(direct, 360 - direct);
}

function shuffleInPlace(list, random = Math.random) {
  for (let index = list.length - 1; index > 0; index -= 1) {
    const swapIndex = randomInt(0, index, random);
    [list[index], list[swapIndex]] = [list[swapIndex], list[index]];
  }
}

function deriveFetusEmbryoType(race) {
  return getEmbryoTypeByRace(race);
}

export function deriveFetusGender(race, bloodline = null, random = Math.random) {
  const profile = getMergedRacePhysiologyProfile(race, bloodline);
  if (profile?.genderRatio === -1) return '无';
  if (profile?.genderRatio === null) return '双';
  const ratio = clampNumber(profile?.genderRatio, 0, 100, 50);
  return random() < (ratio / 100) ? '男' : '女';
}

/**
 * 受精胎重：只剩性别与体型（承载）系数。受孕时机与天生变异（1.3.0 起）改乘在胎儿健康的上限上，
 * 大小差异在孕期中随照料长出来（fetal_health.js）。
 */
export function getConceptionWeight(gender, weightRatio = 1.0) {
  const sexMultiplier = gender === '男' ? 1.05 : gender === '女' ? 1 / 1.05 : 1.0;
  return Math.max(0.33, Math.min(3.0, Number(sexMultiplier * weightRatio)));
}

/**
 * 异期复孕：已在妊娠中再次受精，两胎孕龄不同步。
 *
 * 孕龄在这个引擎里是 pregnant.effectivePregnantDays 这一个共用数字（被引用 30 处，
 * 驱动阶段、产程、代谢、逾期）。不去动它，改成每胎存一个「受精当下的共用时钟读数」，
 * 该胎自己的年龄 = 共用时钟 − 该读数。阶段仍由共用时钟（＝最早那胎）驱动，
 * 这也是对的：母体的身体状态取决于最成熟的那一胎。
 *
 * 有效孕日对所有物种都是 0-280 的同一把尺（累加时乘妊娠速度，阶段门槛用固定值），
 * 所以下面这些天数不必再乘物种项。
 */
/** 异期复孕看头三个月（胚前期＋孕早期），用 isFirstTrimesterStage 判断 */
const SUPERFETATION_FULL_TERM_DAYS = DUE_DATE_DAYS;
/** 头三个月（14 周），也就是可以再受精的原始视窗。从阶段表推导，别再写死一次 */
const SUPERFETATION_RAW_WINDOW_DAYS = FIRST_TRIMESTER_END_DAYS;
/**
 * 揭晓时机：孕中期一开始，也就是头三个月结束的那一刻。
 * 在此之前模型与追踪页都看不到这一胎。
 * 这同时也是待著床胚胎被清除的时点——到了孕中期，没著床的没了，
 * 著床了的当场揭晓，不会有「已经存在却还藏着」的中间地带。
 */
const SUPERFETATION_REVEAL_DAYS = SUPERFETATION_RAW_WINDOW_DAYS;

/**
 * 孕中孕：异期受精的那一颗落进另一颗胎儿体内，成为胎中胎。
 *
 * 走的是同一条高潮排卵的异期受精路径，额外三个条件同时成立才会变成孕中孕。
 * 三个都是硬筛子，不必再加机率系数：
 *  - 视窗 8-12 周（有效孕日 56-84），比异期本身更窄
 *  - 宿主胎儿的胎重 >= 1.25（1.7.1 起，原 1.5）：约天生 +1.7σ，或父系体型大才碰得到；
 *    视窗与子宫精液两道硬篩照旧
 *  - 子宫内精液总量 > 100（人类尺度，按女方子宫容积倍率换算）。bsAddSperm 建议单次 10-30、
 *    每天衰减 10，要短时间内多次性交才堆得起来
 */
const NESTED_WINDOW_MIN_DAYS = 56;
const NESTED_HOST_MIN_WEIGHT = 1.25;
const NESTED_MIN_SPERM = 100;
/** 揭晓时机比一般异期胎晚得多：要到孕晚期才看得到 */
const NESTED_REVEAL_DAYS = SUPERFETATION_RAW_WINDOW_DAYS + (Number(PREGNANCY_STAGE_DAYS['孕中期']) || 105);

/**
 * 能当孕中孕宿主的胚型：1.5.2 起五种都可以。奇幻处理——胎生也有羊膜挡着，本来就不是「精液进得去」的事，
 * 所以不再拿壳或卵膜当理由。带壳或包在卵膜里的宿主，内胎会被一起封住（见 isSealedNestedFetus）。性别不设限
 */
const NESTED_HOST_EMBRYO_TYPES = new Set(['胎生', '卵生', '卵胎生', '胎转卵生', '不定型']);
/** 内胎会被封在宿主里、只能随宿主一起娩出的宿主胚型：胎转卵生、卵生（壳里）、卵胎生（卵膜里；1.7.0 孕晚破壳也不放出，临产随宿主一起娩出，等卵胎生完善再改） */
const SEALED_NESTED_HOST_EMBRYO_TYPES = new Set(['胎转卵生', '卵生', '卵胎生']);

export function canHostNestedPregnancy(fetus) {
  return NESTED_HOST_EMBRYO_TYPES.has(String(fetus?.embryoType || '胎生'));
}

/** 宿主带壳或包在卵膜里（胎转卵生、卵生、卵胎生）时，内胎跟着被封在里面：胎膜破不了，只能随宿主一起娩出 */
function isSealedNestedFetus(fetus, fetuses) {
  const host = getEnclosingHost(fetus, fetuses);
  return Boolean(host) && SEALED_NESTED_HOST_EMBRYO_TYPES.has(String(host.embryoType || '胎生'));
}

/**
 * 挑一颗够大的胎儿当宿主：取最重的，同重时优先女胎。
 * 只挑已著床的——待著床的胚胎自己都还没安顿好——而且胚型要进得去。
 */
function pickNestedHostFetus(profile) {
  const candidates = getImplantedFetuses(profile)
    .filter((fetus) => canHostNestedPregnancy(fetus))
    .filter((fetus) => clampNumber(fetus?.weight, 0.33, 3.0, 1.0) >= NESTED_HOST_MIN_WEIGHT);
  if (candidates.length === 0) return null;
  return candidates.reduce((best, fetus) => {
    const bestWeight = clampNumber(best?.weight, 0.33, 3.0, 1.0);
    const weight = clampNumber(fetus?.weight, 0.33, 3.0, 1.0);
    if (weight > bestWeight) return fetus;
    if (weight < bestWeight) return best;
    // 同重时优先女胎
    if (fetus?.gender === '女' && best?.gender !== '女') return fetus;
    return best;
  });
}

/**
 * 受精视窗上限。不是整个头三个月——着床要花 getImplantationDays 个真实日，
 * 视窗末尾受精的胚胎会来不及着床就撞上孕中期的强制清除，形成一段
 * 「受精看似成功、实则注定作废」的死区。把视窗提前关闭，死区由构造上消失。
 * 妊娠速度极快的物种可能算出负值，那就是该物种不可能异期复孕。
 */
function getSuperfetationWindowDays(profile) {
  const speed = clampNumber(getGestationEffectiveSpeed(profile), GESTATION_SPEED_MIN, GESTATION_SPEED_MAX, 1);
  return Math.max(0, SUPERFETATION_RAW_WINDOW_DAYS - (getImplantationDays(profile) * speed));
}

/** 这一胎自己的有效孕龄。既有胎儿没有 conceivedAtDays，视为 0 */
function getFetusEffectiveAge(pregnant, fetus) {
  const shared = clampNumber(pregnant?.effectivePregnantDays, 0, 9999, 0);
  const conceivedAt = clampNumber(fetus?.conceivedAtDays, 0, 9999, 0);
  return Math.max(0, shared - conceivedAt);
}

export { isFetusKnownToCharacter };

/**
 * 已着床的胎儿。没有 pendingImplantation 旗标＝已着床，
 * 所以存量存档不必迁移。随机挑胎、胎教、母胎互动都只能挑这些。
 */
function isImplantedFetus(fetus) {
  return Boolean(fetus) && !fetus.pendingImplantation;
}

function getImplantedFetuses(profile) {
  const fetuses = Array.isArray(profile?.pregnant?.fetuses) ? profile.pregnant.fetuses : [];
  return fetuses.filter(isImplantedFetus);
}

/**
 * 从已着床的胎儿里随机挑一个，回传它在原阵列里的索引；没有可挑的回 -1。
 * 不能改成先过滤再挑——胎教与母胎互动最后都会 pregnant.fetuses = fetuses
 * 整批写回，过滤过的阵列会把待著床的胚胎直接删掉。
 */
function pickImplantedFetusIndex(fetuses) {
  const eligible = [];
  for (let index = 0; index < fetuses.length; index += 1) {
    if (isImplantedFetus(fetuses[index])) eligible.push(index);
  }
  if (eligible.length === 0) return -1;
  return eligible[randomInt(0, eligible.length - 1)];
}

/**
 * 受精胎重系数：体型差或承载耐受，算法见 body_size.js 的 resolveConceptionWeightRatio（异种百科计算机也用它）。
 * 母方承载耐受看这个人（孕期调整过的值），父方看种族。
 */
function getConceptionWeightRatio(profile, sperm) {
  const base = profile?.base || {};
  return resolveConceptionWeightRatio(
    { race: base.race, bloodline: base.bloodline, bodySize: base.bodySize, breedTolerance: clampNumber(profile?.bio?.breedTolerance, 0.1, 100, 1.0) },
    { race: sperm?.race, bloodline: sperm?.bloodline, bodySize: sperm?.bodySize },
  ).ratio;
}

function updateDerivedTypeProgress(profile, tick) {
  const base = profile.base || {};
  const pregnant = profile.pregnant || {};
  const fetuses = Array.isArray(pregnant.fetuses) ? pregnant.fetuses : [];
  const motherDerivedType = base.derivedType ? String(base.derivedType) : null;
  const passedDays = Math.max(0, tick.passedDays);
  // 目标孕期天数与具名状态也算变速：取有效孕速对物种孕速的倍数
  const gestationModifierMultiplier = getGestationEffectiveSpeed(profile) / getGestationSpeciesSpeed(profile);
  if (fetuses.length === 0 || passedDays <= 0) return;

  // 父方拉力看母亲与胎父（嵌合胎取首位）的契合度；孕期中再交合会让它往上走
  const ranking = getIntimacyRanking(profile, { minutesPassed: tick.nowMinutes ?? 0, reproductiveSettings: tick.reproductiveSettings });
  for (const fetus of fetuses) {
    const fatherDerivedType = fetus?.fatherDerivedType ? String(fetus.fatherDerivedType) : null;
    if (!motherDerivedType && !fatherDerivedType) continue;
    const currentProgress = clampNumber(fetus?.maternalDerivedTypeProgress, -100, 100, 0);
    const father = (Array.isArray(fetus?.chimera?.fatherSources) && fetus.chimera.fatherSources[0]) || String(fetus?.fathers || '').split('×')[0].trim();
    fetus.maternalDerivedTypeProgress = calculateDerivedInheritanceProgress({
      currentProgress,
      affinity: fetus?.affinity,
      paternalFit: ranking.find((item) => item.name === father)?.fit ?? 0,
      motherDerivedType,
      fatherDerivedType,
      fetusRace: fetus?.race,
      fetusBloodline: fetus?.bloodline,
      legacyEggSpeed: fetus?.legacyEggSpeed,
      passedDays,
      gestationModifierMultiplier,
    });
  }

  pregnant.fetuses = fetuses;
  profile.pregnant = pregnant;
}

/** 这一胎的伴生卵数；0 表示没有 */
function getCompanionEggCount(fetus) {
  return Math.max(0, Math.floor(Number(fetus?.companionEggCount) || 0));
}

/**
 * 同卵分裂不是新的独立受精，不重新抽伴生卵：把原卡的数量以整数平分给整组，
 * 余数给排在前面的，总和保持不变。
 */
function shareCompanionEggs(group) {
  const total = group.reduce((sum, fetus) => sum + getCompanionEggCount(fetus), 0);
  const each = Math.floor(total / group.length);
  group.forEach((fetus, index) => { fetus.companionEggCount = each + (index < total % group.length ? 1 : 0); });
}

// ---- 胎背方位 ----
// 胎背朝向母体的哪一侧：左右一轴、前后一轴，组成产科的四种枕位（左前 LOA、右前 ROA、左后 LOP、右后 ROP）。
// 与 tendencyAngle（剖面上的旋转）互相独立：同一个头位可以胎背朝左前，也可以朝右后。
export const BACK_SIDES = Object.freeze(['左前', '右前', '左后', '右后']);

function randomBackSide(random = Math.random) {
  return BACK_SIDES[randomInt(0, BACK_SIDES.length - 1, random)];
}

function normalizeBackSide(value) {
  return BACK_SIDES.includes(value) ? value : null;
}

/** 镜像：左右对调、前后不变（同卵分裂出的那一胎） */
function mirrorBackSide(side) {
  const value = normalizeBackSide(side) || randomBackSide();
  return `${value[0] === '左' ? '右' : '左'}${value[1]}`;
}

/** 卵生、胎转卵生出生时是蛋：没有头、胎背、下巴与肩，胎背方位、枕后位与双胎互锁都不适用 */
const SHELLED_AT_BIRTH_EMBRYO_TYPES = new Set(['卵生', '胎转卵生']);
export function isShelledAtBirth(fetus) {
  if (fetus?.embryoType === '胎转卵生' && fetus.shellFate !== 'egg' && (fetus.nutrientId || fetus.shellFate)) return false;
  return SHELLED_AT_BIRTH_EMBRYO_TYPES.has(String(fetus?.embryoType || '胎生'));
}

export function isPosteriorBack(fetus) {
  return !isShelledAtBirth(fetus) && String(fetus?.backSide || '').endsWith('后');
}

/** 缺胎背方位的胎儿（注册、手动编辑写入的）补一个随机值；只补同一格式内的缺值 */
function ensureBackSideMetadata(pregnant) {
  for (const fetus of Array.isArray(pregnant?.fetuses) ? pregnant.fetuses : []) {
    if (!normalizeBackSide(fetus?.backSide)) fetus.backSide = randomBackSide();
  }
}

/**
 * 胎背方位的描写。纵产式（头位、臀位、斜位）直接说左前、右后；
 * 横位时胎儿横躺，左右那一轴变成朝上或朝下，前后照旧
 */
export function describeBackSide(fetus) {
  if (isShelledAtBirth(fetus)) return '';
  const side = normalizeBackSide(fetus?.backSide);
  if (!side) return '';
  const angle = ((Number(fetus?.tendencyAngle) || 0) % 360 + 360) % 360;
  const transverse = (angle >= 75 && angle <= 105) || (angle >= 255 && angle <= 285);
  if (!transverse) return `胎背朝${side}`;
  return `胎背朝${side[0] === '左' ? '上' : '下'}、偏${side[1]}`;
}

function cloneIdenticalFetus(fetus) {
  // 器官与胎囊不跟着复制：分裂后由 reconcileNourishment 照分裂树重新分配
  const { nutrientId: _nutrientId, sacId: _sacId, supplyShare: _supplyShare, ...source } = fetus || {};
  return {
    ...source,
    embryoId: null,
    // 同卵复制上限与当前健康
    companionEggCount: 0,
    fusionCheckedWith: [],
    providerSources: Array.isArray(fetus?.providerSources) ? [...fetus.providerSources] : undefined,
    chimera: fetus?.chimera ? cloneValue(fetus.chimera) : undefined,
    tendencyAngle: randomInt(0, 360),
    // 镜像双胞胎：左右相反、前后相同
    backSide: mirrorBackSide(fetus?.backSide),
    affinity: 0,
  };
}

function uniqueNonEmptyStrings(values) {
  const result = [];
  for (const value of values || []) {
    const text = String(value ?? '').trim();
    if (text && !result.includes(text)) result.push(text);
  }
  return result;
}

function getMaxEmbryoId(fetuses) {
  return fetuses.reduce((max, fetus) => {
    const value = Number(fetus?.embryoId);
    return Number.isInteger(value) && value > max ? value : max;
  }, 0);
}

/**
 * 发一个新的 embryoId。计数器挂在母体的 pregnant 上、跨胎次不归零，号码永不重用：
 * 先露胎、孕中孕宿主与出生编号都靠它跨时间指认同一胎，
 * 若按「现有最大值 + 1」现算，移除一胎后下一个新胎就会接手它的号码。
 * 所有引用都只在同一母体内部，所以不需要整个聊天共用一个计数器。
 */
/** 计数器至少要越过现存的每个号码，手动、注册或调试写入的编号才不会被重发 */
function syncEmbryoCounter(pregnant) {
  const fetuses = Array.isArray(pregnant?.fetuses) ? pregnant.fetuses : [];
  const stored = Number(pregnant?.nextEmbryoId);
  pregnant.nextEmbryoId = Math.max(Number.isInteger(stored) && stored > 0 ? stored : 1, getMaxEmbryoId(fetuses) + 1);
  return pregnant.nextEmbryoId;
}

function allocateEmbryoId(pregnant) {
  const id = syncEmbryoCounter(pregnant);
  pregnant.nextEmbryoId = id + 1;
  return id;
}

function ensureEmbryoMetadata(pregnant) {
  const fetuses = Array.isArray(pregnant?.fetuses) ? pregnant.fetuses : [];
  const used = new Set();
  for (const fetus of fetuses) {
    let id = Number(fetus?.embryoId);
    if (!Number.isInteger(id) || id <= 0 || used.has(id)) id = allocateEmbryoId(pregnant);
    fetus.embryoId = id;
    used.add(id);
  }
  syncEmbryoCounter(pregnant);
  for (const fetus of fetuses) {
    fetus.fusionCheckedWith = [...new Set(
      (Array.isArray(fetus?.fusionCheckedWith) ? fetus.fusionCheckedWith : [])
        .map(Number)
        .filter((id) => Number.isInteger(id) && id > 0 && id !== fetus.embryoId),
    )];
  }
  return fetuses;
}

/**
 * 胎儿被融合取代后，把指向旧号码的引用改指新号码，同一笔交易内完成，
 * 不留短暂悬空的引用。目前只有孕中孕宿主会跨胎指认。
 */
function remapEmbryoReferences(pregnant, remap) {
  if (!remap || remap.size === 0) return;
  for (const fetus of Array.isArray(pregnant?.fetuses) ? pregnant.fetuses : []) {
    if (remap.has(fetus?.nestedInEmbryoId)) fetus.nestedInEmbryoId = remap.get(fetus.nestedInEmbryoId);
  }
}

function getFetusFatherSources(fetus) {
  return uniqueNonEmptyStrings(
    Array.isArray(fetus?.chimera?.fatherSources)
      ? fetus.chimera.fatherSources
      : String(fetus?.fathers || '').split(/\s*[×Xx]\s*/),
  );
}

function getFetusMaternalSources(fetus, carrierName) {
  if (Array.isArray(fetus?.providerSources) && fetus.providerSources.length > 0) {
    return uniqueNonEmptyStrings(fetus.providerSources);
  }
  const provider = String(fetus?.provider || '').trim();
  return uniqueNonEmptyStrings([provider || carrierName]);
}

function getFetusGenderSources(fetus) {
  return Array.isArray(fetus?.chimera?.genderSources) && fetus.chimera.genderSources.length > 0
    ? fetus.chimera.genderSources.map((value) => String(value || '未知'))
    : [String(fetus?.gender || '未知')];
}

/** 嵌合胎由几颗受精卵组成；一般胚胎是 1 */
function getChimeraSourceCount(fetus) {
  return Math.max(1, Math.floor(Number(fetus?.chimera?.sourceCount)) || 1);
}

/** 一个嵌合胎最多由几颗受精卵组成：与同卵分裂上限对称 */
const MAX_CHIMERA_SOURCES = MAX_IDENTICAL_SPLIT;
/** 每一步融合最多九成：多胎种族配上促嵌合也不会必定融合 */
const MAX_CHIMERA_STEP_CHANCE = 0.9;

function combineRaceDescriptors(...values) {
  return uniqueNonEmptyStrings(values.flatMap((value) => getRaceDescriptorComponents(value))).join('x') || '人类';
}

export function calculateChimeraFusionProbability(fetusA, fetusB) {
  const derivedA = String(fetusA?.fatherDerivedType || '').trim();
  const derivedB = String(fetusB?.fatherDerivedType || '').trim();
  let derivedMultiplier = 1;
  if (derivedA && derivedB) {
    if (derivedA !== derivedB) return 0;
    derivedMultiplier = 1.5;
  } else if (derivedA || derivedB) {
    derivedMultiplier = 0.5;
  }

  const raceA = String(fetusA?.race || '人类');
  const raceB = String(fetusB?.race || '人类');
  const physiologyA = getMergedRacePhysiologyProfile(raceA, fetusA?.bloodline);
  const physiologyB = getMergedRacePhysiologyProfile(raceB, fetusB?.bloodline);
  const identicalA = clampNumber(physiologyA?.identicalProbability, 0, 100, 5);
  const identicalB = clampNumber(physiologyB?.identicalProbability, 0, 100, 5);
  const difficultyA = clampNumber(physiologyA?.impregnationDifficulty, 0.1, 100, 1);
  const difficultyB = clampNumber(physiologyB?.impregnationDifficulty, 0.1, 100, 1);
  const identicalFactor = Math.sqrt(identicalA * identicalB);
  const difficultyFactor = 2 / (1 + Math.sqrt(difficultyA * difficultyB));
  const typeMultiplier = String(fetusA?.embryoType || deriveFetusEmbryoType(raceA))
    === String(fetusB?.embryoType || deriveFetusEmbryoType(raceB)) ? 1 : 0.25;
  return clampNumber(identicalFactor * difficultyFactor * typeMultiplier * derivedMultiplier, 0, 75, 0);
}

/** 嵌合胎的父方体型：两边都有取平均，只有一边有就沿用 */
function mergeFatherBodySize(fetusA, fetusB) {
  const sizes = [fetusA?.fatherBodySize, fetusB?.fatherBodySize].map(clampIndividualBodySize).filter((size) => size !== null);
  return sizes.length === 0 ? null : clampIndividualBodySize(sizes.reduce((sum, size) => sum + size, 0) / sizes.length);
}

function createChimeraFetus(profile, carrierName, fetusA, fetusB, embryoId, random = Math.random) {
  const fathers = uniqueNonEmptyStrings([...getFetusFatherSources(fetusA), ...getFetusFatherSources(fetusB)]);
  const maternalSources = uniqueNonEmptyStrings([
    ...getFetusMaternalSources(fetusA, carrierName),
    ...getFetusMaternalSources(fetusB, carrierName),
  ]);
  // 再嵌合时沿用各自原本的性别来源（不是融合后的「待定」），一路摊平
  const genderSources = [...getFetusGenderSources(fetusA), ...getFetusGenderSources(fetusB)];
  const hasMale = genderSources.includes('男');
  const hasFemale = genderSources.includes('女');
  const gender = hasMale && hasFemale
    ? '待定'
    : (genderSources.every((value) => value === genderSources[0]) ? genderSources[0] : (genderSources.includes('双') ? '双' : genderSources[0]));
  const fatherDerivedType = fetusA?.fatherDerivedType || fetusB?.fatherDerivedType || null;
  const race = combineRaceDescriptors(fetusA?.race, fetusB?.race);
  const embryoType = deriveFetusEmbryoType(race);
  const motherDerivedType = profile?.base?.derivedType ? String(profile.base.derivedType) : null;
  const derivedSeed = getDerivedInheritanceSeed(motherDerivedType, fatherDerivedType);
  const providerSources = maternalSources.length > 1
    ? maternalSources
    : maternalSources.filter((source) => source !== carrierName);
  const fatherAncestry = mergeFetusAncestry([fetusA, fetusB].map((fetus) => ({
    race: fetus.fatherRace || '未知', bloodline: fetus.fatherBloodline,
    bloodlineSource: fetus.fatherBloodlineSource, chimera: fetus.chimera,
  })));
  return {
    embryoId,
    contactIds: [...new Set([...(fetusA.contactIds || []), ...(fetusB.contactIds || [])])],
    // Keep constituent embryos so a successful preimplantation attempt removes only its source.
    contactEmbryos: [cloneValue(fetusA), cloneValue(fetusB)],
    fusionCheckedWith: [],
    // 嵌合本身由 chimera 栏位推导，这里只承接两边已落盘的标签
    tags: sanitizeFetusTagList([...(fetusA?.tags || []), ...(fetusB?.tags || [])]),
    fathers: fathers.join(' × ') || '未知',
    ...mergePaternityClaims(fetusA, fetusB),
    ...([fetusA, fetusB].every((fetus) => Array.isArray(fetus?.fatherClues)) ? { fatherClues: uniqueNonEmptyStrings([...fetusA.fatherClues, ...fetusB.fatherClues]) } : {}),
    provider: providerSources.length === 0 ? null : providerSources.join(' × '),
    providerSources,
    race,
    ...mergeFetusAncestry([fetusA, fetusB]),
    fatherRace: combineRaceDescriptors(fetusA?.fatherRace, fetusB?.fatherRace),
    fatherBloodline: fatherAncestry.bloodline,
    fatherBloodlineSource: fatherAncestry.bloodlineSource,
    fatherDerivedType,
    fatherBodySize: mergeFatherBodySize(fetusA, fetusB),
    gender,
    embryoType,
    // 嵌合不是新的独立受精：不重新抽签，承接两边伴生卵的总和
    companionEggCount: getCompanionEggCount(fetusA) + getCompanionEggCount(fetusB),
    weight: (clampNumber(fetusA?.weight, 0.33, 3, 1) + clampNumber(fetusB?.weight, 0.33, 3, 1)) / 2,
    // 嵌合取平均
    spermQuality: (clampNumber(fetusA?.spermQuality, 0.25, 4, 1) + clampNumber(fetusB?.spermQuality, 0.25, 4, 1)) / 2,
    health: (normalizeFetalHealthFields({ ...fetusA }).health + normalizeFetalHealthFields({ ...fetusB }).health) / 2,
    tendencyAngle: randomInt(0, 360, random),
    backSide: normalizeBackSide(fetusA?.backSide) || randomBackSide(random),
    affinity: derivedSeed.affinity,
    maternalDerivedTypeProgress: derivedSeed.progress,
    chimera: {
      sourceCount: getChimeraSourceCount(fetusA) + getChimeraSourceCount(fetusB),
      fatherSources: fathers,
      maternalSources,
      genderSources,
    },
  };
}

/**
 * 嵌合胎的胎父认定：认定的父亲只能一位。纪录依时间串接；两边认定相同就保留，
 * 不同就取最后一笔纪录所属那一胎的值。融合发生在着床前，实际很少已有认定。
 */
export function mergePaternityClaims(fetusA, fetusB) {
  const tagged = [fetusA, fetusB].flatMap((fetus) => normalizePaternityClaims(fetus?.paternityClaims).map((claim) => ({ claim, fetus })));
  tagged.sort((left, right) => left.claim.minutesPassed - right.claim.minutesPassed);
  const claimed = [fetusA, fetusB].map((fetus) => (fetus?.selectedFather ? String(fetus.selectedFather) : null));
  const selectedFather = claimed[0] === claimed[1] ? claimed[0] : (tagged.at(-1)?.fetus?.selectedFather || claimed[0] || claimed[1]);
  return {
    ...(selectedFather ? { selectedFather: String(selectedFather) } : {}),
    ...(tagged.length ? { paternityClaims: tagged.map(({ claim }) => claim) } : {}),
  };
}

export function applyChimeraFusion(profile, carrierName, random = Math.random, atFirstDayBoundary = false) {
  const pregnant = profile.pregnant || {};
  const fetuses = ensureEmbryoMetadata(pregnant);
  const waited = clampNumber(profile?.base?.fertilizationDays, 0, 9999, 0);
  if ((atFirstDayBoundary ? waited < 1 : waited <= 1) || fetuses.length < 2) return;

  // 可以一再嵌合（与同卵分裂对称）：融合出来的嵌合胎有新编号，下一轮再跟其余胚胎各掷一次，
  // 最多 MAX_CHIMERA_SOURCES 颗受精卵；合成 n 颗要过 q^(n-1)（q 是这一对的融合机率），越合越难，每步最多九成。
  // 待著床的异期胚胎不与已著床的胎儿配对：三个月大的胎儿与新受精卵融合说不通
  let anyFused = false;
  for (let round = 0; round < MAX_CHIMERA_SOURCES; round += 1) {
    const current = pregnant.fetuses;
    const candidates = current.filter((fetus) => !fetus?.pendingImplantation && getChimeraSourceCount(fetus) < MAX_CHIMERA_SOURCES);
    const pairs = [];
    for (let left = 0; left < candidates.length; left += 1) {
      for (let right = left + 1; right < candidates.length; right += 1) {
        const fetusA = candidates[left];
        const fetusB = candidates[right];
        if (getChimeraSourceCount(fetusA) + getChimeraSourceCount(fetusB) > MAX_CHIMERA_SOURCES) continue;
        if (!fetusA.fusionCheckedWith.includes(fetusB.embryoId)
          && !fetusB.fusionCheckedWith.includes(fetusA.embryoId)) {
          pairs.push([fetusA, fetusB]);
        }
      }
    }
    if (pairs.length === 0) break;
    shuffleInPlace(pairs, random);
    const consumed = new Set();
    const fused = [];
    const remap = new Map();
    for (const [fetusA, fetusB] of pairs) {
      fetusA.fusionCheckedWith.push(fetusB.embryoId);
      fetusB.fusionCheckedWith.push(fetusA.embryoId);
      if (consumed.has(fetusA.embryoId) || consumed.has(fetusB.embryoId)) continue;
      const q = Math.min(100, calculateChimeraFusionProbability(fetusA, fetusB) * chanceMultiplier(profile, 'chimera')) / 100;
      const chance = Math.min(MAX_CHIMERA_STEP_CHANCE, q ** (getChimeraSourceCount(fetusA) + getChimeraSourceCount(fetusB) - 1));
      if (chance > 0 && random() < chance) {
        consumed.add(fetusA.embryoId);
        consumed.add(fetusB.embryoId);
        const chimera = createChimeraFetus(profile, carrierName, fetusA, fetusB, allocateEmbryoId(pregnant), random);
        remap.set(fetusA.embryoId, chimera.embryoId);
        remap.set(fetusB.embryoId, chimera.embryoId);
        fused.push(chimera);
      }
    }
    if (fused.length === 0) break;
    anyFused = true;
    pregnant.fetuses = [...current.filter((fetus) => !consumed.has(fetus.embryoId)), ...fused];
    remapEmbryoReferences(pregnant, remap);
  }
  if (anyFused) setVisualCue(profile, 'chimera');
  pregnant.fetusesCount = pregnant.fetuses.length;
}

/** 调试工具的确定性嵌合：把指定批次的前两颗胚胎融合为一颗。 */
function forceChimeraFusion(profile, carrierName, batch) {
  const pregnant = profile.pregnant || {};
  const fetuses = ensureEmbryoMetadata(pregnant);
  const sources = Array.isArray(batch) ? batch.filter((fetus) => fetuses.includes(fetus)) : [];
  if (sources.length < 2) return null;
  const [fetusA, fetusB] = sources;
  const chimera = createChimeraFetus(profile, carrierName, fetusA, fetusB, allocateEmbryoId(pregnant));
  const consumed = new Set([fetusA, fetusB]);
  pregnant.fetuses = [...fetuses.filter((fetus) => !consumed.has(fetus)), chimera];
  remapEmbryoReferences(pregnant, new Map([[fetusA.embryoId, chimera.embryoId], [fetusB.embryoId, chimera.embryoId]]));
  pregnant.fetusesCount = pregnant.fetuses.length;
  return [...sources.filter((fetus) => !consumed.has(fetus)), chimera];
}

function resolvePendingChimeraGenders(fetuses, random = Math.random) {
  const resolvedIdenticalGroups = new Map();
  for (const fetus of fetuses) {
    if (fetus?.gender !== '待定') continue;
    const identicalGroup = Number(fetus?.identicalGroup);
    if (Number.isInteger(identicalGroup) && identicalGroup > 0 && resolvedIdenticalGroups.has(identicalGroup)) {
      fetus.gender = resolvedIdenticalGroups.get(identicalGroup);
      continue;
    }
    const roll = random();
    fetus.gender = roll < 0.4 ? '男' : roll < 0.8 ? '女' : '双';
    if (Number.isInteger(identicalGroup) && identicalGroup > 0) {
      resolvedIdenticalGroups.set(identicalGroup, fetus.gender);
    }
  }
}

/**
 * @param batch 只对这一批胚胎掷分裂骰；省略＝全部。
 *   异期复孕时新胚胎著床会再跑一次这个函式，不限定批次的话，
 *   已经三个月大的先来那胎会被重新掷一次分裂骰，可能凭空变成双胞胎。
 */
function applyIdenticalSplit(profile, batch = null, random = Math.random) {
  const pregnant = profile.pregnant || {};
  const fetuses = ensureEmbryoMetadata(pregnant);
  if (fetuses.length === 0) return;
  const targets = batch ? new Set(batch) : null;

  const result = [];
  for (const baseFetus of fetuses) {
    if (targets && !targets.has(baseFetus)) {
      result.push(baseFetus);
      continue;
    }
    result.push(baseFetus);
    // 调试工具可能已明确把这颗胚胎分进同卵组；著床时不可再次掷骰分裂。
    if (Number.isInteger(Number(baseFetus?.identicalGroup)) && Number(baseFetus.identicalGroup) > 0) continue;
    const physiology = getMergedRacePhysiologyProfile(baseFetus?.race, baseFetus?.bloodline);
    const splitRate = Math.min(1, clampNumber(
      physiology?.identicalProbability,
      0,
      100,
      clampNumber(profile?.bio?.identicalProbability, 0, 100, 5),
    ) / 100 * chanceMultiplier(profile, 'twinning'));
    let targetCount = 1;
    if (splitRate > 0 && random() < splitRate) {
      targetCount = 2;
      if (random() < splitRate * splitRate) {
        targetCount = 3;
        if (random() < splitRate * splitRate * splitRate) {
          targetCount = 4;
          if (MAX_IDENTICAL_SPLIT >= 5 && random() < splitRate ** 4) targetCount = 5;
        }
      }
    }
    // 分裂发生时才标记：复制体在栏位上与原胚一模一样，事后无从分辨谁跟谁同卵，
    // 只能在这一刻把整组打上 identical 与共用的 identicalGroup
    if (targetCount > 1) {
      baseFetus.identicalGroup = baseFetus.embryoId;
      baseFetus.tags = sanitizeFetusTagList([...(baseFetus.tags || []), 'identical']);
    }
    const group = [baseFetus];
    while (targetCount > 1) {
      const clone = cloneIdenticalFetus(baseFetus);
      clone.embryoId = allocateEmbryoId(pregnant);
      clone.identicalGroup = baseFetus.identicalGroup;
      result.push(clone);
      group.push(clone);
      targetCount -= 1;
    }
    if (group.length > 1) shareCompanionEggs(group);
  }
  pregnant.fetuses = result;
  pregnant.fetusesCount = result.length;
}

/**
 * 调试工具的确定性同卵分裂。sizes 依序给每颗指定胚胎分成几胎（1–5，1 为不分裂）；
 * 没给到的沿用最后一个值，完全没给时每颗固定分成双胎。
 */
function forceIdenticalTwinSplit(profile, batch = null, sizes = [], split = null) {
  const pregnant = profile.pregnant || {};
  const fetuses = ensureEmbryoMetadata(pregnant);
  if (fetuses.length === 0) return;
  const targets = batch ? new Set(batch) : new Set(fetuses);
  const result = [];
  let targetIndex = 0;
  for (const fetus of fetuses) {
    result.push(fetus);
    if (!targets.has(fetus)) continue;
    const size = sizes.length > 0 ? sizes[Math.min(targetIndex, sizes.length - 1)] : 2;
    targetIndex += 1;
    if (size < 2) continue;
    fetus.identicalGroup = fetus.embryoId;
    fetus.tags = sanitizeFetusTagList([...(fetus.tags || []), 'identical']);
    if (split) fetus.identicalSplit = split;
    const group = [fetus];
    for (let count = 1; count < size; count += 1) {
      const twin = cloneIdenticalFetus(fetus);
      twin.embryoId = allocateEmbryoId(pregnant);
      twin.identicalGroup = fetus.identicalGroup;
      if (split) twin.identicalSplit = split;
      group.push(twin);
      result.push(twin);
    }
    shareCompanionEggs(group);
  }
  pregnant.fetuses = result;
  pregnant.fetusesCount = result.length;
}

/**
 * @param profile 承载妊娠的角色（决定孕育环境：体重倍率、亲和度种子）
 * @param options.geneticProfile 提供卵子的一方；代孕／注卵时与承载者不同。
 *        胎儿种族按她推导；母系衍生类型始终来自实际孕育胚胎的承载者。
 */
function createSimpleFetus(profile, sperm, cycleStage, options = {}) {
  const random = options.random || Math.random;
  const geneticProfile = options.geneticProfile || profile;
  const eggQuality = normalizeEggQuality(options.eggQuality ?? geneticProfile?.base?.cycleEggQuality ?? geneticProfile?.base?.eggQuality);
  const motherRace = parseRaceDescriptor(geneticProfile?.base?.race || '人类').race || '人类';
  const fatherRace = parseRaceDescriptor(sperm?.race || motherRace || '人类').race || motherRace || '人类';
  // 卵方的万族相容：不论核型一律混血，血脉比例平手时（胚型、伴生卵、图示）改随父方；跨种受精障碍另在 getFertilizationSourceRates 取消
  const crossSpecies = Boolean(options.crossSpecies ?? geneticProfile?.immune?.crossSpecies);
  const ancestry = deriveFetusAncestry({ ...geneticProfile.base, race: motherRace }, { ...sperm, race: fatherRace }, { crossSpecies });
  const fatherBloodline = getBloodlineInfo(fatherRace, sperm?.bloodline, sperm?.bloodlineSource);
  const motherBloodline = getBloodlineInfo(motherRace, geneticProfile?.base?.bloodline, geneticProfile?.base?.bloodlineSource).bloodline;
  const tieBloodline = crossSpecies ? fatherBloodline.bloodline : motherBloodline;
  const fetusRace = ancestry.race;
  const inheritanceTag = getFetusInheritanceTag(motherRace, fatherRace, { crossSpecies });
  const gender = deriveFetusGender(fetusRace, ancestry.bloodline, random);
  const weightRatio = getConceptionWeightRatio(profile, sperm);
  const motherDerivedType = profile?.base?.derivedType ? String(profile.base.derivedType) : null;
  const fatherDerivedType = sperm?.derivedType ? String(sperm.derivedType) : null;
  const derivedSeed = getDerivedInheritanceSeed(motherDerivedType, fatherDerivedType);
  const embryoType = getEmbryoTypeByRace(fetusRace, ancestry.bloodline, tieBloodline, { paternalTie: crossSpecies });
  const fetus = {
    embryoId: null,
    fusionCheckedWith: [],
    // 嵌合／代孕／自交都能从既有栏位推导，不写进来；这里只留给推导不出来的标签
    tags: inheritanceTag ? [inheritanceTag] : [],
    fathers: String(sperm?.male || '未知'),
    // 自然受精恒为 null；代孕／注卵由植入工具指定归属
    provider: options.provider ? String(options.provider) : null,
    providerSources: options.provider ? [String(options.provider)] : [],
    ...ancestry,
    fatherRace,
    fatherBloodline: fatherBloodline.bloodline,
    fatherBloodlineSource: fatherBloodline.bloodlineSource,
    fatherDerivedType,
    // 精液纪录只在个体已知时带体型；精液清掉后仍查得到父方多大
    fatherBodySize: clampIndividualBodySize(sperm?.bodySize),
    // 平手随父方：随胎儿卡带到孩子，族谱图示与日后的胎儿像素图照这个取
    ...(crossSpecies ? { paternalTie: true } : {}),
    gender,
    embryoType,
    // 一次受孕只抽一次；之后随胎儿卡保存，不随渲染或日期推进重抽。
    // 精液量按承载者的子宫容积换算成人类尺度，同体型的一对与人类一样
    companionEggCount: rollCompanionEggCount(fetusRace, random, Number.isFinite(Number(sperm?.value)) ? Number(sperm.value) / getUterusVolumeFactor(profile?.base) : undefined, ancestry.bloodline, tieBloodline, { paternalTie: crossSpecies }),
    // 这一轮的卵子品质（1.5.3）：照提供卵子的一方（代孕／注卵是卵源），胎重小幅跟着
    weight: clampNumber(getConceptionWeight(gender, weightRatio) * eggWeightFactor(eggQuality), 0.33, 3.0, 1.0),
    // 卵子品质快照：这一轮的品质 × 受孕时机（不在排卵期受孕的卵本来就差一点），决定着床
    eggQuality: Math.round(eggQuality * getConceptionTimingFactor(cycleStage) * 100) / 100,
    // 受孕时的精子品质快照：决定初始健康与胎儿顽强度（耐疏忽与伤害）
    spermQuality: Math.round(clampNumber(sperm?.quality, 0.25, 4, 1) * 100) / 100,
    // 健康上限一律 100；初始值 = 50 × 精子品质^0.25（射精当下的快照）× 天生变异，夹在 35～70。
    // 受孕时机 1.7.1 起交给胎盘（eggQuality 快照已乘时机 → 器官品质）；卵黄系到 1.7.2 前仍乘在这里
    ...createFetalHealthFields(sampleFetalInitialHealth({
      quality: sperm?.quality, eggQuality, stage: cycleStage, random, timing: getOrganKindForEmbryoType(embryoType) === 'yolk',
    })),
    tendencyAngle: randomInt(0, 360, random),
    backSide: randomBackSide(random),
    affinity: derivedSeed.affinity,
    maternalDerivedTypeProgress: derivedSeed.progress,
    // 先天天赋：遗传母方与父方各 25%；之后的胎教在这上面加减
    talents: seedInnateTalents(geneticProfile?.talents, options.fatherTalents),
  };
  // 受精时的胎重（1.7.0）：日后判 FGR 跟这胎自己的潜力比
  fetus.weightAtConception = fetus.weight;
  return fetus;
}

/** 负担的下限：已长成份量的比例（足月人类成长速度 × 0.5 约 0.93，取 0.9 不改人类） */
const FETAL_LOAD_MASS_FLOOR = 0.9;
/** 单胎对母体的负担；fetalEnergyDrain 是全部胎儿的合计 */
function getFetusEnergyDrain(profile, fetus) {
  const effectivePregnantDays = clampNumber(profile?.pregnant?.effectivePregnantDays, 0, 9999, 0);
  const motherBreedTolerance = clampNumber(profile?.bio?.breedTolerance, 0.1, 100, 1.0);
  const weight = clampNumber(fetus?.weight, 0.33, 3.0, 1.0);
  // 每胎用自己的孕龄：异期复孕时晚到那胎不该按先来者的进度计算负担。
  // 既有胎儿没有 conceivedAtDays，算出来就是共用时钟，行为不变。
  const ownAge = Math.max(0, effectivePregnantDays - clampNumber(fetus?.conceivedAtDays, 0, 9999, 0));
  // 1.4.1 起跟成长速度走：长得快的那段最吃母体，整个孕期的总负担与旧的直线相同。
  // 1.7.1：另取已长成份量的 0.9 倍当下限（人类曲线几乎不变）——前期长得快的物种（卵生 early、peak）
  // 到了足月肚子最大时负担不该反而最轻；每胎再乘份量倍率，窝仔物种每只较小，与孕肚同一把尺
  const shape = getFetusGrowthShape(profile, fetus);
  const fetalLoad = Math.max(getFetalLoadFactor(ownAge, shape), FETAL_LOAD_MASS_FLOOR * getFetalGrowth(ownAge, shape))
    * weight * getFetalBulkRatioByRace(fetus?.race, fetus?.bloodline);
  // 每胎索取（1.3.1）：与母体耐受差距越大、雄核胎越吃力；同族为 1
  return (fetalLoad / motherBreedTolerance) * getFetusDemand(profile, fetus);
}

/** 总和再乘母体倾向：偏养宝的母体给得更多，需求涨得更快（maternal_body.js） */
function updateFetalEnergyDrain(profile) {
  const fetuses = Array.isArray(profile?.pregnant?.fetuses) ? profile.pregnant.fetuses : [];
  profile.pregnant.fetalEnergyDrain = fetuses.reduce((sum, fetus) => sum + getFetusEnergyDrain(profile, fetus), 0) * getDrainBiasFactor(profile);
}

function snapshotOriginalPregnancyBio(character) {
  const runtime = character.runtime || {};
  if (runtime.originalPregnancyBio) return runtime.originalPregnancyBio;
  const bio = character?.profile?.bio || {};
  const snapshot = {
    gestationSpeciesSpeed: clampNumber(getGestationSpeciesSpeed(character?.profile), GESTATION_SPEED_MIN, GESTATION_SPEED_MAX, 1.0),
    birthDifficulty: clampNumber(bio.birthDifficulty, 0.1, 100, 1.0),
    breedTolerance: clampNumber(bio.breedTolerance, 0.1, 100, 1.0),
  };
  runtime.originalPregnancyBio = snapshot;
  character.runtime = runtime;
  return snapshot;
}

function applyPregnancyPhysiology(profile, runtime) {
  const pregnant = profile.pregnant || {};
  const fetuses = Array.isArray(pregnant.fetuses) ? pregnant.fetuses : [];
  if (fetuses.length === 0) return false;

  const originalBio = runtime?.originalPregnancyBio || {
    gestationSpeciesSpeed: clampNumber(getGestationSpeciesSpeed(profile), GESTATION_SPEED_MIN, GESTATION_SPEED_MAX, 1.0),
    birthDifficulty: clampNumber(profile?.bio?.birthDifficulty, 0.1, 100, 1.0),
    breedTolerance: clampNumber(profile?.bio?.breedTolerance, 0.1, 100, 1.0),
  };

  const shift = calculatePregnancyPhysiology(profile.base, fetuses, originalBio);
  // 药效只影响实际推进速度，产后恢复天数在分娩或流产当下另算。
  profile.bio = {
    ...(profile.bio || {}),
    ...shift,
  };
  profile.bio.gestationEffectiveSpeed = getGestationEffectiveSpeed(profile);
  return true;
}

/**
 * 第二产程逐胎娩出，用正在娩出那一胎自己的分娩难度（仍乘胎数修正）；
 * 第一、三产程与间歇期沿用全体平均（bio.birthDifficulty）。同族多胎两者相同。
 */
function getPresentingBirthDifficulty(profile) {
  const fetuses = Array.isArray(profile?.pregnant?.fetuses) ? profile.pregnant.fetuses : [];
  const fetus = getPresentingFetus(profile?.pregnant);
  if (!fetus) return clampNumber(profile?.bio?.birthDifficulty, 0.1, 100, 1);
  const raceDifficulty = clampNumber(getMergedRacePhysiologyProfile(fetus.race, fetus.bloodline)?.birthDifficulty, 0.1, 100, 1);
  return clampNumber(raceDifficulty * getFetusCountBirthModifier(fetuses.length), 0.1, 100, 1);
}

function restorePregnancyPhysiology(profile, runtime) {
  const originalBio = runtime?.originalPregnancyBio;
  if (!originalBio) return false;
  profile.bio = {
    ...(profile.bio || {}),
    gestationSpeciesSpeed: clampNumber(originalBio.gestationSpeciesSpeed, GESTATION_SPEED_MIN, GESTATION_SPEED_MAX, 1.0),
    birthDifficulty: clampNumber(originalBio.birthDifficulty, 0.1, 100, 1.0),
    breedTolerance: clampNumber(originalBio.breedTolerance, 0.1, 100, 1.0),
  };
  profile.bio.gestationEffectiveSpeed = getGestationEffectiveSpeed(profile);
  delete runtime.originalPregnancyBio;
  return true;
}

/**
 * 在清空妊娠之前调用：按母体物种的恢复系数、活力等级、之前的分娩次数与这次娩出的胎数，
 * 定下这次产后恢复的天数。流产另乘孕程比例（有效孕日／280，最少 1/4）。
 * 这次娩出的胎数＝产程中已逐胎娩出的 deliveredCount ＋ 还留在子宫里的胎儿。
 */
function settlePostpartumRecoveryDays(profile, { miscarriage = false } = {}) {
  const base = profile.base || {};
  const pregnant = profile.pregnant || {};
  const experience = profile.experience || {};
  const remaining = Array.isArray(pregnant.fetuses) ? pregnant.fetuses.length : 0;
  const delivered = clampNumber(pregnant.deliveredCount, 0, 99, 0);
  const heaviest = miscarriage ? 0 : Math.max(clampNumber(pregnant.deliveredMaxWeight, 0, 3, 0),
    ...(Array.isArray(pregnant.fetuses) ? pregnant.fetuses : []).map(fetusWeightOf));
  const recoveryDays = computePostpartumRecoveryDays({
    largeFetusTier: Math.max(0, getFetalSizeTier(heaviest).tier - 1),
    recoveryCoefficient: getRecoveryCoefficientByRace(base.race, base.bloodline),
    vitalityLevel: base.vitalityLevel,
    priorBirths: clampNumber(experience.naturalBirthExperience, 0, 999, 0) + clampNumber(experience.surgicalBirthExperience, 0, 999, 0),
    fetusCount: Math.max(1, delivered + remaining),
    progressRatio: miscarriage ? clampNumber(pregnant.effectivePregnantDays, 0, 9999, 0) / 280 : 1,
    atonyLevel: getUterineAtony(profile),
  });
  return recoveryDays;
}

function assignPostpartumRecoveryDays(profile, recoveryDays) {
  profile.bio = { ...(profile.bio || {}), recoveryDays };
}

function isObliquePosition(angle, fetus) {
  if (fetus && (fetus.embryoType === '胎转卵生' || fetus.embryoType === '不定型')) return false;
  const normalized = wrapAngle(angle);
  if ((normalized >= 0 && normalized <= 15) || (normalized >= 345 && normalized <= 360)) return false;
  if (normalized >= 165 && normalized <= 195) return false;
  if (getTransverseDistance(normalized) <= 15) return false;
  return true;
}

function calculateNearestMainPosition(angle) {
  const normalized = wrapAngle(angle);
  const positions = [0, 90, 180, 270];
  let nearest = positions[0];
  let minDiff = angleDistance(normalized, positions[0]);
  for (const position of positions) {
    const diff = angleDistance(normalized, position);
    if (diff < minDiff) {
      minDiff = diff;
      nearest = position;
    }
  }
  return nearest;
}

/** 离最近的横位（90° 或 270°）几度；两侧对称，以前 270° 那侧写成 265–285，与 90° 侧不一致 */
function getTransverseDistance(angle) {
  const normalized = wrapAngle(angle);
  return Math.min(angleDistance(normalized, 90), angleDistance(normalized, 270));
}

function isTransversePosition(angle) {
  return getTransverseDistance(angle) <= 15;
}


/** 胎位不正的后果，歪到横放时的幅度；中间照歪斜程度按比例。时间只是次要的一项 */
export const POSITION_SKEW_EFFECTS = Object.freeze({ time: 0.25, pain: 1.5, fatigue: 0.3, prolapse: 0.5 });

/**
 * 歪斜程度 0–1：身体长轴偏离产道几度，15° 以内是 0、75° 起是 1。头朝下与尾朝下一样算对正。
 * 各胚型共用同一条（种族体形千差万别，头臀之分没有意义）；不定型没有胎位可言，固定 0。
 */
export function getPositionSkew(angle, fetus) {
  if (fetus?.embryoType === '不定型') return 0;
  const normalized = wrapAngle(angle);
  const deviation = Math.min(angleDistance(normalized, 0), angleDistance(normalized, 180));
  return clampNumber((deviation - 15) / 60, 0, 1, 0);
}

/** 第二产程的时间倍率：对正 1.0、横放 1.25 */
export function calculatePositionDifficulty(angle, fetus) {
  return 1 + POSITION_SKEW_EFFECTS.time * getPositionSkew(angle, fetus);
}

/** 先露胎的歪斜程度；没有先露胎时 0 */
function getPresentingSkew(profile) {
  const lead = getPresentingFetus(profile?.pregnant);
  return lead ? getPositionSkew(Number.isFinite(Number(lead.tendencyAngle)) ? lead.tendencyAngle : 0, lead) : 0;
}

// ── 自然胎动 ─────────────────────────────────────────
// 每胎每个时间单位（孕期为一天）判定一次，最多产生一类意图：上下移动、左右换位，
// 没有位移的那天才照原有规则转动角度。先依快照逐胎产生意图，再统一结算，
// 阵列遍历先后不会让谁天然占便宜；最后交给 reconcileFetalDescent 夹上限与容量。

/** 各孕期阶段一天内产生位移（上下或左右）的机率；多胎时再乘 1/√胎数，表示挤 */
const FETAL_MOVE_CHANCE = Object.freeze({ 胚前期: 0, 孕早期: 0.6, 孕中期: 0.5, 孕晚期: 0.35, 临产期: 0.25, 逾期: 0.15, 延产期: 0.15 });
/** 位移中上下移动所占比例，其余为左右换位 */
const FETAL_VERTICAL_SHARE = 0.6;
/** 越接近足月越倾向往下 */
const FETAL_DOWNWARD_MATURITY_BIAS = Object.freeze({ 孕晚期: 0.1, 临产期: 0.15, 逾期: 0.15, 延产期: 0.15 });

/** 能自行活动的胎儿：已着床、没被包在宿主体内、还没入盆 */
function canMoveFreely(fetus, fetuses) {
  return !fetus?.pendingImplantation && !getEnclosingHost(fetus, fetuses) && getDescentStage(fetus) < DESCENT_INLET;
}

function rollFetalDownward(profile, stage) {
  const pressureCap = getUterinePressureCap(profile);
  const pressureRatio = clampNumber(profile?.base?.uterinePressure, 0, pressureCap, 0) / Math.max(pressureCap, 1);
  const chance = clampNumber(0.5 + (pressureRatio * 0.25) + (FETAL_DOWNWARD_MATURITY_BIAS[stage] || 0), 0.1, 0.9, 0.5);
  return Math.random() < chance;
}

/** 原有的孕期角度规则：多胎时按胎重占比决定这天转不转得动 */
function driftPregnancyAngle(fetus, stage, gestationSpeed, totalWeight, fetusCount) {
  if (stage === '逾期' || stage === '延产期') return;
  const successRate = fetusCount > 1 ? clampNumber(fetus?.weight, 0.33, 3.0, 1.0) / Math.max(totalWeight, 0.33) : 1;
  if (Math.random() > successRate) return;
  const currentAngle = wrapAngle(fetus.tendencyAngle);
  if (stage === '孕早期') {
    fetus.tendencyAngle = wrapAngle(currentAngle + (randomInt(-45, 45) * gestationSpeed));
  } else if (stage === '孕中期') {
    fetus.tendencyAngle = wrapAngle(currentAngle + (randomInt(-30, 30) * gestationSpeed));
  } else if (stage === '孕晚期') {
    if (currentAngle >= 0 && currentAngle <= 180) {
      fetus.tendencyAngle = Math.max(0, currentAngle - (randomInt(1, 5) * gestationSpeed));
    } else {
      const shifted = currentAngle + (randomInt(1, 5) * gestationSpeed);
      fetus.tendencyAngle = shifted >= 360 ? 0 : shifted;
    }
    if (fetus.tendencyAngle === 0 || fetus.tendencyAngle === 360) {
      fetus.tendencyAngle = wrapAngle(Number(fetus.tendencyAngle || 0) + (randomInt(-2, 2) * gestationSpeed));
    }
  } else if (stage === '临产期') {
    const targetAngle = calculateNearestMainPosition(currentAngle);
    let diff = targetAngle - currentAngle;
    if (diff > 180) diff -= 360;
    if (diff < -180) diff += 360;
    if (angleDistance(currentAngle, targetAngle) > 15) {
      fetus.tendencyAngle = wrapAngle(currentAngle + (Math.sign(diff) * randomInt(1, 3) * gestationSpeed));
    }
  }
}

function isHeadDown(angle) {
  const normalized = wrapAngle(angle);
  return normalized <= 15 || normalized >= 345;
}

/**
 * 左右换位。同一胎囊（同卵共用）内的两胎可以互换；跨胎囊时整个胎囊一起搬，
 * 不会有别的胎儿夹进同一个胎囊中间。两边都得全员可自由活动、这一轮还没换过
 */
function swapLateral(pregnant, fetus, other, movers, swapped) {
  const fetuses = pregnant.fetuses;
  // 1.7.2：换的是三维格位（同排对调、跨排一进一退；同殼整颗、同囊维持连通），不再搬动阵列顺序
  ensureWombSlots(fetuses);
  const involved = [...getShellMates(pregnant, fetus), ...getShellMates(pregnant, other)];
  if (involved.some((member) => swapped.has(member) || !movers.includes(member))) return false;
  const result = trySwapFetuses(getWombOccupants(fetuses), fetus, other, getWombSwapOptions(pregnant));
  if (!result.ok) return false;
  for (const member of result.moved) swapped.add(member);
  return true;
}

// 胎背翻身：孕期每天、没有位移的那天才可能翻；胎儿越大越难翻
const FETAL_ROLL_CHANCE = Object.freeze({ 孕中期: 0.06, 孕晚期: 0.03, 临产期: 0.02, 逾期: 0.01, 延产期: 0.01 });
// 产兆前驱与产程中，还在高位自由活动的胎儿每小时
const LABOR_FETAL_ROLL_CHANCE = 0.01;
// 已入盆的枕后位胎儿每小时自然转成枕前位（左右不变）；现实中多数枕后位会在产程中自己转正
const POSTERIOR_ROTATION_CHANCE = Object.freeze({ 产兆前驱: 0.03, 第一产程: 0.08, 第二产程: 0.05 });

function maybeRollBackSide(fetus, chance) {
  if (!(chance > 0) || Math.random() >= chance) return;
  const current = normalizeBackSide(fetus.backSide);
  const options = BACK_SIDES.filter((side) => side !== current);
  fetus.backSide = options[randomInt(0, options.length - 1)];
}

function maybeRotateToAnterior(fetus, chance) {
  if (!isPosteriorBack(fetus) || !(chance > 0) || Math.random() >= chance) return;
  fetus.backSide = `${fetus.backSide[0]}前`;
}

/**
 * 1.7.5 孕液对胎动的倍率（主案 §6，按所在池的 r）：活动 clamp(√r)、冲击 clamp(1/√r)、转位 clamp(r^0.65)。
 * 只作用于可自由活动的胎；封殼、宿主体内等不能自由活动的照旧回 1（既有限制优先）
 */
function getFluidMotionOf(profile) {
  const fetuses = Array.isArray(profile?.pregnant?.fetuses) ? profile.pregnant.fetuses : [];
  const neutral = { activity: 1, impact: 1, turn: 1 };
  const map = new Map();
  for (const pool of getGestationPools(profile, { withTarget: false })) {
    const factors = getFluidMotionFactors(pool.ratio);
    for (const member of pool.members) map.set(member.embryoId, factors);
  }
  return (fetus) => (fetus && canMoveFreely(fetus, fetuses) && map.get(Number(fetus.embryoId))) || neutral;
}

/** 一个时间单位的胎动。回传这一轮值得通报的位置事件 */
function stepFetalActivity(profile, stage, gestationSpeed) {
  const fetuses = profile.pregnant.fetuses;
  const movers = fetuses.filter((fetus) => canMoveFreely(fetus, fetuses));
  if (movers.length === 0) return [];
  for (const fetus of movers) {
    if (!Number.isFinite(Number(fetus?.tendencyAngle))) fetus.tendencyAngle = randomInt(0, 360);
  }
  const fluidMotion = getFluidMotionOf(profile);

  // 第一阶段：依快照逐胎产生意图，这时还不改动任何东西
  const moveChance = (FETAL_MOVE_CHANCE[stage] || 0) / Math.sqrt(movers.length);
  const intents = movers.map((fetus) => {
    if (Math.random() >= moveChance) return { fetus, type: 'angle' };
    const neighbors = getSpatialNeighbors(fetuses, fetus).filter((other) => movers.includes(other));
    if (neighbors.length > 0 && Math.random() >= FETAL_VERTICAL_SHARE) {
      return { fetus, type: 'lateral', with: neighbors[randomInt(0, neighbors.length - 1)] };
    }
    return { fetus, type: 'vertical', step: rollFetalDownward(profile, stage) ? 1 : -1 };
  });

  // 第二阶段：统一结算。角度与上下互不冲突；换位依快照的左右顺序处理，
  // 每胎一轮最多换一次，对象已换过就放弃
  const events = [];
  const cap = getDescentCap(stage);
  const totalWeight = fetuses.reduce((sum, fetus) => sum + clampNumber(fetus?.weight, 0.33, 3.0, 1.0), 0);
  if (stage === '孕晚期' && movers.length > 1) {
    // 原有规则：随机挑一个已转成头位、这轮没有位移的胎儿，按胎重占比决定会不会被挤歪
    const heads = intents.filter((intent) => intent.type === 'angle' && isHeadDown(intent.fetus.tendencyAngle));
    if (heads.length > 0) {
      const target = heads[randomInt(0, heads.length - 1)].fetus;
      const successRate = clampNumber(target?.weight, 0.33, 3.0, 1.0) / Math.max(totalWeight, 0.33);
      if (Math.random() > successRate) {
        target.tendencyAngle = wrapAngle(Number(target.tendencyAngle || 0) + (randomInt(-15, 15) * gestationSpeed));
      }
    }
  }
  const swapped = new Set();
  for (const intent of intents) {
    const { fetus } = intent;
    if (intent.type === 'angle') {
      const angleBefore = wrapAngle(fetus.tendencyAngle); driftPregnancyAngle(fetus, stage, gestationSpeed, totalWeight, fetuses.length);
      // 1.7.5：羊水多好转、少难转（转位倍率乘在这次偏转量上）
      const turn = fluidMotion(fetus).turn;
      if (turn !== 1) {
        let diff = wrapAngle(fetus.tendencyAngle) - angleBefore;
        if (diff > 180) diff -= 360;
        if (diff < -180) diff += 360;
        fetus.tendencyAngle = wrapAngle(angleBefore + diff * turn);
      }
      settleNaturalCrowding(profile, fetuses, fetus, angleBefore);
      maybeRollBackSide(fetus, FETAL_ROLL_CHANCE[stage] || 0);
    } else if (intent.type === 'vertical') {
      const before = getDescentStage(fetus);
      const after = Math.max(DESCENT_TOP, Math.min(cap, before + intent.step));
      // 那一层挤不下就不动（孕晚起）
      if (after !== before && !canEnterLevel(profile, fetus, after)) continue;
      if (after !== before && hasWombSlot(fetus) && !moveFetusToLevel(profile.pregnant, fetus, after)) continue;
      fetus.descentStage = after;
      if (after !== before && (after === DESCENT_TOP || after === DESCENT_LOW)) events.push({ fetus, descentStage: after });
    } else {
      swapLateral(profile.pregnant, fetus, intent.with, movers, swapped);
    }
  }
  return events;
}

/**
 * 把这一轮的位置事件汇整成一句，追加在 notify.secondly 之后，不覆盖既有讯息。
 * 胎儿标号用结算后的可见列表；未揭晓的胎儿不出现，免得剧透。
 */
function appendFetalActivityNotice(profile, female, events) {
  const visible = profile.pregnant.fetuses.filter(isFetusKnownToCharacter);
  const latest = new Map();
  for (const event of events) {
    if (!visible.includes(event.fetus)) continue;
    latest.delete(event.fetus);
    latest.set(event.fetus, event.descentStage);
  }
  // 事件之后又离开了该位置的不必再报
  for (const [fetus, descentStage] of latest) if (getDescentStage(fetus) !== descentStage) latest.delete(fetus);
  if (latest.size === 0) return;
  const phrases = [...latest].slice(0, 3).map(([fetus, descentStage]) => (
    `第${visible.indexOf(fetus) + 1}胎${descentStage === DESCENT_TOP ? '顶到了宫顶' : '下降到子宫低位'}`
  ));
  if (latest.size > 3) phrases.push(`另有${latest.size - 3}胎位置改变`);
  const notify = profile.notify || {};
  const current = String(notify.secondly || '').trim();
  const message = `${female}腹中${phrases.join('，')}`;
  profile.notify = { ...notify, secondly: current ? `${current}；${message}` : message };
}

function updateFetalPositions(profile, tick, female) {
  const stage = String(profile?.base?.stage || '');
  const pregnant = profile.pregnant || {};
  if (!Array.isArray(pregnant.fetuses) || pregnant.fetuses.length === 0 || !PREGNANCY_STAGES.includes(stage)) return;
  // 头三个月的胚胎只有几毫米到几公分，谈不上胎位或「降到子宫低位」；孕中期（约略也是能感觉到胎动的时候）才开始浮动
  if (isFirstTrimesterStage(stage)) return;

  const gestationSpeed = clampNumber(getGestationEffectiveSpeed(profile), 0, GESTATION_SPEED_MAX, 1);
  // 逐日步进的上限：bsPassedTime 可以叠出十几万天，逐日推进会拖死 UI。
  // 10 年远超任何种族的妊娠期（最慢的 gestationSpeciesSpeed=0.1 也才 2800 天），
  // 正常剧情不会触到；只有荒谬的时间跳跃才会被截断。
  const MAX_DAILY_STEPS = 3650;
  const iterations = Math.min(MAX_DAILY_STEPS, Math.max(0, tick.passedDays));
  if (iterations <= 0) return;

  reconcileFetalDescent(profile);
  const events = [];
  for (let step = 0; step < iterations; step += 1) {
    events.push(...stepFetalActivity(profile, stage, gestationSpeed));
    reconcileFetalDescent(profile);
  }
  pregnant.fetusesCount = pregnant.fetuses.length;
  appendFetalActivityNotice(profile, female, events);
}

// ── 产兆前驱与产程的每小时胎动 ─────────────────────────
// 与孕期同一套两阶段引擎，只是改为每小时判定、更偏向垂直移动。
// 只有还在高位的胎儿能自行活动；前驱领头胎儿的位置由剩余时间推导，也不参与随机位移。
// 角度：高位胎儿往最近的主胎位靠（5°/小时 ÷ 分娩难度，斜位才转）；
// 已入盆或在产道里的先露胎只做速度减半的小幅校正。
const LABOR_FETAL_MOVE_CHANCE = 0.08;
const LABOR_FETAL_VERTICAL_SHARE = 0.7;
const LABOR_ACTIVITY_STAGES = Object.freeze(['产兆前驱', '第一产程', '第二产程']);

function correctTowardMainPosition(fetus, degrees) {
  const currentAngle = Number.isFinite(Number(fetus?.tendencyAngle)) ? wrapAngle(fetus.tendencyAngle) : randomInt(0, 360);
  fetus.tendencyAngle = currentAngle;
  if (!isObliquePosition(currentAngle, fetus)) return;
  const targetAngle = calculateNearestMainPosition(currentAngle);
  let diff = targetAngle - currentAngle;
  if (diff > 180) diff -= 360;
  if (diff < -180) diff += 360;
  fetus.tendencyAngle = wrapAngle(currentAngle + (Math.sign(diff) * Math.min(angleDistance(currentAngle, targetAngle), degrees)));
}

function rollLaborDownward(profile) {
  const pressureCap = getUterinePressureCap(profile);
  const pressureRatio = clampNumber(profile?.base?.uterinePressure, 0, pressureCap, 0) / Math.max(pressureCap, 1);
  return Math.random() < clampNumber(0.6 + (pressureRatio * 0.3), 0.1, 0.9, 0.6);
}

function stepLaborFetalActivity(profile, stage) {
  const pregnant = profile.pregnant;
  const fetuses = pregnant.fetuses;
  const correction = 5 / clampNumber(profile?.bio?.birthDifficulty, 0.1, 100, 1);
  const lead = stage === '产兆前驱' ? fetuses.find((fetus) => fetus.embryoId === pregnant.prodromalLeadEmbryoId) : null;
  const movers = fetuses.filter((fetus) => canMoveFreely(fetus, fetuses) && fetus !== lead);
  const engaged = fetuses.filter((fetus) => !fetus?.pendingImplantation && !getEnclosingHost(fetus, fetuses)
    && (fetus === lead || getDescentStage(fetus) >= DESCENT_INLET));

  // 第一阶段：依快照产生意图
  const moveChance = movers.length > 0 ? LABOR_FETAL_MOVE_CHANCE / Math.sqrt(movers.length) : 0;
  const intents = movers.map((fetus) => {
    if (Math.random() >= moveChance) return { fetus, type: 'angle' };
    const neighbors = getSpatialNeighbors(fetuses, fetus).filter((other) => movers.includes(other));
    if (neighbors.length > 0 && Math.random() >= LABOR_FETAL_VERTICAL_SHARE) {
      return { fetus, type: 'lateral', with: neighbors[randomInt(0, neighbors.length - 1)] };
    }
    return { fetus, type: 'vertical', step: rollLaborDownward(profile) ? 1 : -1 };
  });

  // 真实模式的病理性突破：先露胎已在入口 0，另一胎同一小时由 -1 往下，
  // 且胎重相近、宫压够强时，它也挤进入口（互锁只看构型，不看亲和）。同一结算只允许编号最小的一胎尝试
  const intruder = pickInletIntruder(profile, stage, intents);

  // 第二阶段：统一结算；非领头胎儿在产程中最多到子宫低位，入口由协调函数把关
  const events = [];
  const swapped = new Set();
  for (const intent of intents) {
    const { fetus } = intent;
    if (intent.type === 'angle') {
      correctTowardMainPosition(fetus, correction);
      maybeRollBackSide(fetus, LABOR_FETAL_ROLL_CHANCE);
    } else if (intent.type === 'vertical') {
      if (fetus === intruder) {
        fetus.descentStage = DESCENT_INLET;
        fetus.inletIntruder = true;
        continue;
      }
      const before = getDescentStage(fetus);
      const after = Math.max(DESCENT_TOP, Math.min(DESCENT_LOW, before + intent.step));
      if (after !== before && !canEnterLevel(profile, fetus, after)) continue;
      if (after !== before && hasWombSlot(fetus) && !moveFetusToLevel(profile.pregnant, fetus, after)) continue;
      fetus.descentStage = after;
      if (after !== before && (after === DESCENT_TOP || after === DESCENT_LOW)) events.push({ fetus, descentStage: after });
    } else {
      swapLateral(profile.pregnant, fetus, intent.with, movers, swapped);
    }
  }
  for (const fetus of engaged) {
    correctTowardMainPosition(fetus, correction / 2);
    maybeRotateToAnterior(fetus, POSTERIOR_ROTATION_CHANCE[stage] || 0);
  }

  return events;
}

function pickInletIntruder(profile, stage, intents) {
  if (!isRealisticLabor(profile) || !OBSTRUCTION_STAGES.includes(stage)) return null;
  const pregnant = profile.pregnant;
  const fetuses = pregnant.fetuses;
  const presenting = fetuses.find((fetus) => fetus.embryoId === pregnant.presentingEmbryoId);
  if (!presenting || getDescentStage(presenting) !== DESCENT_INLET) return null;
  if (fetuses.some((fetus) => fetus.inletIntruder && getDescentStage(fetus) === DESCENT_INLET)) return null;
  const pressureCap = getUterinePressureCap(profile);
  if (clampNumber(profile?.base?.uterinePressure, 0, pressureCap, 0) < pressureCap * INLET_INTRUSION_PRESSURE_RATIO) return null;
  const presentingWeight = clampNumber(presenting.weight, 0.33, 3.0, 1.0);
  const candidates = intents
    .filter((intent) => intent.type === 'vertical' && intent.step > 0 && getDescentStage(intent.fetus) === DESCENT_LOW)
    .map((intent) => intent.fetus)
    .filter((fetus) => {
      const weight = clampNumber(fetus.weight, 0.33, 3.0, 1.0);
      return Math.min(weight, presentingWeight) / Math.max(weight, presentingWeight) >= INLET_INTRUSION_WEIGHT_RATIO
        && isLockedTwins(presenting, fetus);
    })
    .sort((left, right) => Number(left.embryoId) - Number(right.embryoId));
  // 构型对了也不是每次都会卡上：每次尝试 20%
  if (!candidates[0] || Math.random() >= INLET_INTRUSION_CHANCE) return null;
  return candidates[0];
}

/**
 * 产程中的每小时事件（胎动、换位、转正）：每小时先结算一次，再走这一小时的产程，和逐小时推进同一个顺序。
 * 整批先跑完再推进产程的话，一次推很久时，第一胎娩出后才该发生的事会提早发生，结果跟着步长变。
 * runUntil(minute) 跑完这一刻（含）以前还没跑的；minute 从这段产程跨度的开头算起。
 */
function createLaborHourEvents(profile, tick) {
  // 逐小时步进的上限：产程远短于一个月，超长跳跃只是不再线性增加胎动次数
  const MAX_HOURLY_STEPS = 24 * 30;
  const total = Math.min(MAX_HOURLY_STEPS, Math.max(0, tick.passedHours));
  const events = [];
  let passed = 0;
  // 入口竞争、孵化等照故事时钟判定：时钟跟着走到这一小时的终点，不提早拨到整次推进的终点
  const end = Math.max(0, Number(tick.nowMinutes) || 0);
  const setClock = (minute) => {
    wombClockMinutes = Math.max(0, Math.min(end, end - tick.deltaMinutes + minute));
    laborDayLag = Math.max(0, (Number(tick.prodromalMinutes) || 0) - minute) / 1440;
  };
  return {
    total,
    events,
    get next() { return passed < total ? passed * 60 : Infinity; },
    runUntil(minute) {
      for (; passed < total && passed * 60 <= minute + 1e-6; passed += 1) {
        setClock((passed + 1) * 60);
        const stage = String(profile?.base?.stage || '');
        if (!LABOR_ACTIVITY_STAGES.includes(stage) || !profile.pregnant?.fetuses?.length) continue;
        reconcileFetalDescent(profile);
        events.push(...stepLaborFetalActivity(profile, stage));
        reconcileFetalDescent(profile);
      }
      // 每小时事件都跑完了：剩下不满一小时的零头走到推进的终点
      if (passed >= total && minute + 1e-6 >= total * 60) setClock(Infinity);
    },
  };
}

/** 角色当下的精液容量，与子宫图同一套算法（见 semen_capacity.js） */
export function getCharacterSemenCapacity(profile) {
  const progress = getStageProgress(profile);
  const max = Number(progress?.max) || 0;
  const stageProgress = max > 0 ? Math.max(0, Math.min(1, (Number(progress.value) || 0) / max)) : 0;
  return getProfileSemenCapacity(profile, { pressureCap: getUterinePressureCap(profile), stageProgress });
}

/**
 * 超过子宫容量的精液当下就流出：各来源按比例缩到刚好装满，接触纪录跟着缩。
 * 大体型射进小体型时不会留上好几周；回传流出的量。
 */
function spillSpermOverflow(profile, { formBodySize = null } = {}) {
  const base = profile?.base;
  const contacts = Array.isArray(base?.spermContacts) ? base.spermContacts : [];
  const total = contacts.reduce((amount, item) => amount + Math.max(0, Number(item.value) || 0), 0);
  // 射精当下若卵方是变化态（龙的真身等），容量按那个体型算；变回常态后多出来的在下次推进时流出
  const capacity = getCharacterSemenCapacity(formBodySize === null ? profile : { ...profile, base: { ...base, bodySize: formBodySize } });
  if (!(total > capacity)) return 0;
  const ratio = capacity > 0 ? capacity / total : 0;
  base.spermContacts = contacts.map((item) => ({ ...item, value: item.value * ratio }));
  projectPooledSperms(base);
  return total - Math.max(0, capacity);
}

/**
 * 受孕难度（越高越难）：助孕药按强度除掉一部分（1.5.3）。只作用在卵方这一侧，
 * 跨族时与精方难度取几何平均，药效跟着打对折。没有助孕时回传原值（可能是 undefined，交给计算器照种族补）。
 */
export function getEffectiveImpregnationDifficulty(profile) {
  const raw = profile?.bio?.impregnationDifficulty;
  const multiplier = fertilityMultiplier(profile);
  if (multiplier === 1) return raw;
  const fallback = getMergedRacePhysiologyProfile(profile?.base?.race, profile?.base?.bloodline)?.impregnationDifficulty ?? 1;
  const value = raw === null || raw === undefined || raw === '' ? fallback : raw;
  return Math.max(0.1, clampNumber(value, 0.1, 100, 1) / multiplier);
}

/**
 * 把新胚胎标成异期胎：记下受精当下的共用时钟、标为待着床、按落后进度打胎重折扣。
 *
 * 胎重折扣取 (1 − 落后 / 280)²。平方是因为生长亏损是复利而不是等差：
 * 线性版本在视窗上限只掉到 0.70，平方版本落到 0.49，符合「落后一整个孕早期
 * 大约只有一半重」的直觉。这是乘在 getConceptionWeight（性别与体型系数）之上，
 * 种族混血偏移（weightRatio）照常生效；两者都不利时会撞到 0.33 的地板。
 */
function markSuperfetationFetus(profile, fetus) {
  const pregnant = profile.pregnant || {};
  const conceivedAt = clampNumber(pregnant.effectivePregnantDays, 0, 9999, 0);
  const lag = Math.min(conceivedAt / SUPERFETATION_FULL_TERM_DAYS, 1);
  fetus.conceivedAtDays = conceivedAt;
  fetus.pendingImplantation = true;
  fetus.tags = sanitizeFetusTagList([...(fetus.tags || []), 'superfetation']);
  fetus.weight = clampNumber(fetus.weight * ((1 - lag) ** 2), 0.33, 3.0, 1.0);
}

/**
 * 待着床的异期胚胎。刻意不重用一般的着床区块——那一段成功时会把阶段设成孕早期、
 * 重设两个孕龄时钟、重置羊膜耐久、并多记一次怀孕经验，等于把先来那胎的妊娠整个洗掉；
 * 失败时更会 pregnant.fetuses = [] 把既有胎儿一起清空。
 *
 * 这里只做属于新胚胎自己的事：倒数、着床成败、分裂与融合都只作用於本批。
 */
/**
 * 异期胎的揭晓。在此之前它在状态里照常存在、照常发育，只是提示词投影与追踪页
 * 都看不到它——角色本人还不知道自己怀了两胎。隐藏期间它仍然吃供养力，
 * 所以模型会看到「负担莫名偏高」，那是伏笔而不是穿帮。
 */
function revealSuperfetationFetuses(profile, name, notify, { force = false } = {}) {
  const pregnant = profile.pregnant || {};
  const fetuses = Array.isArray(pregnant.fetuses) ? pregnant.fetuses : [];
  const shared = clampNumber(pregnant.effectivePregnantDays, 0, 9999, 0);
  let revealed = 0;
  for (const fetus of fetuses) {
    if (!fetus?.conceivedAtDays || fetus.revealed || fetus.pendingImplantation) continue;
    // 孕中孕藏得比一般异期胎久：要到孕晚期才看得到
    const threshold = fetus.nestedInEmbryoId ? NESTED_REVEAL_DAYS : SUPERFETATION_REVEAL_DAYS;
    if (!force && shared < threshold) continue;
    fetus.revealed = true;
    revealed += 1;
  }
  if (revealed > 0 && notify) {
    notify.firstly = `${name}被检查出体内另有 ${revealed} 胎，孕龄与先来者并不一致`;
  }
  return revealed > 0;
}

/**
 * 把新胚胎标成孕中孕：母方是宿主胎儿（用 embryoId 指过去，出生后再解析成孩子 id），
 * 父方照常是精源。它同时也是异期胎，所以两个标签都带。
 */
function markNestedFetus(profile, fetus, host) {
  markSuperfetationFetus(profile, fetus);
  fetus.nestedInEmbryoId = host.embryoId;
  fetus.tags = sanitizeFetusTagList([...(fetus.tags || []), 'nested']);
}

function pooledFetusRandom(seed, eggId) {
  let state = 2166136261;
  for (const ch of `${seed}:fetus:${eggId}`) state = Math.imul(state ^ ch.charCodeAt(0), 16777619) >>> 0;
  return () => {
    state = (state + 0x6D2B79F5) >>> 0;
    let n = Math.imul(state ^ (state >>> 15), 1 | state);
    n ^= n + Math.imul(n ^ (n >>> 7), 61 | n);
    return ((n ^ (n >>> 14)) >>> 0) / 4294967296;
  };
}

/** 只规划生殖事件；完整角色与其他系统每次外部推进仍只批量执行一次。 */
function processPooledConception(profile, tick, notify, name) {
  const base = profile.base;
  const pregnant = profile.pregnant || (profile.pregnant = {});
  const startMinute = tick.nowMinutes - tick.deltaMinutes;
  const runtime = profile.__runtimeRef || {};
  const startingSexDays = base.latestSexDays;
  const eventRandom = (role) => pooledFetusRandom(base.spermPool.seed, role);
  const phaseChange = (p, { from, to, atMinute }) => {
    const previousCycle = Number(p.cognitionCycle) || 0;
    // 假孕入口仍使用到这一事件为止的近期接触，不让整段末态倒灌回过去。
    if (startingSexDays >= 0) {
      const fullDays = Math.floor(((Number(runtime.dayCarryMinutes) || 0) + atMinute - startMinute) / 1440);
      if (startingSexDays + fullDays >= getActiveMenstrualCycleLength(p)) {
        p.experience = { ...(p.experience || {}), latestSexPartner: null };
      }
    }
    const pseudoDays = from === '黄体期' && to === '月经期' && tick.pseudoPregnancyEnabled !== false
      ? drawNaturalPseudoPregnancy(p, { startingSexDays, passedDays: ((Number(runtime.dayCarryMinutes) || 0) + atMinute - startMinute) / 1440 }) : 0;
    if (pseudoDays) {
      p.pregnant.pseudoDurationDays = pseudoDays;
      p.pregnant.pseudoNatural = true;
      p.pregnant.pseudoKey = `pseudo:${p.base.spermPool?.seed ?? name}:${Number(p.cognitionCycle) || 0}`;
      p.base.stage = '假孕期'; p.base.days = 0;
      p.pregnant.pregnantDays = 0; p.pregnant.effectivePregnantDays = 0;
    } else {
      p.base.stage = to;
      if (to === '月经期') {
        refreshCognition(p);
        p.base.eggs = 0;
        p.base.spermContacts = (p.base.spermContacts || []).map((source) => ({ ...source, value: 0 }));
        p.pregnant.fetuses = [];
        p.pregnant.fetusesCount = 0; p.pregnant.fetalEnergyDrain = 0;
        p.base.fertilizationDays = 0;
        if (from === '假孕期') { clearPseudoPregnancy(p.pregnant); delete p.pregnant.prenatalCare; p.pregnant.pregnantDays = 0; p.pregnant.effectivePregnantDays = 0; }
        if (from === '产后恢复') {
          p.base.uterineAtony = 0;
          delete p.base.postpartumMilkScale;
          delete p.pregnant.postpartumBody;
          Object.assign(p.pregnant, { pregnantDays: 0, effectivePregnantDays: 0, laborHours: 0,
            effectiveLaborHours: 0, laborPhase: null, laborBirthNumber: 0, presentingEmbryoId: null, laborPain: 0 });
          clearProdromalState(p.pregnant);
        }
      }
      if (isFirstTrimesterStage(from) && !isFirstTrimesterStage(to)) {
        p.pregnant.fetuses = (p.pregnant.fetuses || []).filter((fetus) => !fetus.pendingImplantation);
        p.pregnant.fetusesCount = p.pregnant.fetuses.length;
        p.base.fertilizationDays = 0;
        if (p.pregnant.fetuses.length) applyPregnancyPhysiology(p, runtime);
        updateFetalEnergyDrain(p);
      }
      if (to === '产兆前驱' && from === '延产期') enterProdromalStage(p, name, from, `${name}的延产期已满，开始出现分娩前兆`);
    }
    // 「本次妊娠」的变速到恢复期结束为止：从这一刻起回到原速，同一次推进里后面的周期不再加速
    if (noteExpiredSpeedStates(p, name, atMinute)) tick.speedChangedAt = atMinute;
    const stage = p.base.stage;
    const cooldown = p.cooldown || {};
    p.cooldown = { ...cooldown, ...nextOrgasmOvulationCooldown(stage, cooldown),
      naturalOvulationUsed: shouldResetNaturalOvulation(stage) ? false : Boolean(cooldown.naturalOvulationUsed) };
    syncPsychologyLifecycle(p, from, (Number(p.cognitionCycle) || 0) !== previousCycle);
    invalidatePooledSegment(p.base);
    projectPooledSperms(p.base);
    return stage;
  };
  const implant = (p, { atMinute, superfetation }) => {
    const batch = superfetation ? p.pregnant.fetuses.filter((fetus) => fetus.pendingImplantation) : p.pregnant.fetuses;
    if (!batch.length) return false;
    const ids = batch.map((fetus) => fetus.embryoId).sort((a, b) => a - b).join(',');
    const random = eventRandom(`implant:${ids}`);
    const failChance = getImplantationFailChance(p, batch);
    p.base.fertilizationDays = 0;
    // 从乱数的顶端判失败：机率不变，测试把乱数固定成 0 时照旧著床成功
    if (random() > 1 - failChance) {
      const removed = new Set(batch);
      p.pregnant.fetuses = p.pregnant.fetuses.filter((fetus) => !removed.has(fetus));
      notify.secondly = `${name}的${superfetation ? '新' : ''}受精卵未能著床`;
      if (!superfetation) setVisualCue(p, 'implantationFailed');
    } else {
      // 首次着床初值沿用着床前孕速，之后的真实余段再按新胎组合孕速推进。
      const initial = superfetation ? null : getImplantationGestation(p);
      for (const fetus of batch) delete fetus.pendingImplantation;
      applyIdenticalSplit(p, batch, random);
      resolvePendingChimeraGenders(p.pregnant.fetuses, random);
      if (!superfetation) {
        p.base.stage = '胚前期'; p.base.days = 0;
        p.pregnant.effectivePregnantDays = initial.days;
        p.pregnant.pregnantDays = initial.speed > 0 ? initial.days / initial.speed
          : getImplantationDays(p) + getObstetricPregnancyOffsetDays(p);
        p.experience = { ...(p.experience || {}), pregnantExperience: clampNumber(p.experience?.pregnantExperience, 0, 999, 0) + 1 };
        syncPsychologyLifecycle(p, '卵泡期');
        setVisualCue(p, 'implantation');
        notify.firstly = `${name}的受精卵著床，进入了胚前期`;
      }
      for (const fetus of batch) fetus.amnionDurability = AMNION_INTACT;
    }
    p.pregnant.fetusesCount = p.pregnant.fetuses.length;
    if (isTruePregnancyStage(p.base.stage) && p.pregnant.fetuses.length) applyPregnancyPhysiology(p, runtime);
    updateFetalEnergyDrain(p);
    return true;
  };
  // 繁殖季定锚（1.5.2）：混合池走自己的时间线，同样在进乏情那刻算到下一个开始日；已在乏情、还没算过的从乏情开始对齐
  if (profile.base?.stage === DORMANCY_STAGE && !Number.isFinite(Number(profile.base.seasonDormancyDays))) {
    applySeasonAnchor(profile, startMinute - Math.max(0, Number(profile.base.days) || 0) * 1440);
  }
  const plan = advancePooledTimeline(profile, {
    fromMinute: startMinute, toMinute: tick.nowMinutes,
    dayCarryMinutes: Number(runtime.dayCarryMinutes) || 0, hourCarryMinutes: Number(runtime.hourCarryMinutes) || 0,
  }, {
    stageLimit: (p, stage) => stage === '假孕期' ? getPseudoPregnancyLimit(p) : getStageLimit(p, stage),
    nextMenstrualStage: (p, stage, atMinute) => {
      if (stage === '月经期' && Number.isFinite(atMinute)) applySeasonAnchor(p, atMinute);
      const next = getNextMenstrualStage(p, stage);
      if (next !== DORMANCY_STAGE && p.base) delete p.base.seasonDormancyDays;
      if (next === '卵泡期') startNewCycle(p, atMinute);
      return next;
    },
    implantationDays: getImplantationDays, gestationSpeed: getGestationEffectiveSpeed, recoverySpeed: getLaborSpeed,
    superfetationWindowDays: getSuperfetationWindowDays, volumeFactor: (p) => getUterusVolumeFactor(p.base),
    sourceRate: (p, source) => source?.ovumSpent ? 0 : getFertilizationSourceRates({ eggRace: p.base.race,
      impregnationDifficulty: getEffectiveImpregnationDifficulty(p), spermSources: [source],
      crossSpecies: Boolean(p.immune?.crossSpecies) })[0]?.rate * (source?.storeLeak ? SPERM_STORE_LEAK_RATE_BOOST : 1) || 0,
    onPhaseChange: phaseChange, onImplantation: implant,
    onOvulation: (p, atMinute) => {
      p.base.eggs = clampNumber(p.base.eggs, 0, 99, 0) + getOvulationEggCount(p);
      p.cooldown = { ...(p.cooldown || {}), naturalOvulationUsed: true }; setVisualCue(p, 'ovulation');
      leakSpermStoreAtOvulation(p, atMinute);
    },
    onCapacity: (p) => {
      const stage = p.base.stage;
      const limit = getStageLimit(p, stage) || 1;
      // 日历容量事件精确落在内膜台阶；吸收分次加钟的末位误差，实际容量与签名同时读规范日。
      const corners = ['月经期', '卵泡期'].includes(stage) ? [0.25, 0.75] : stage === '黄体期' ? [0.5] : [];
      for (const fraction of corners) {
        const boundary = limit * fraction;
        if (Math.abs(p.base.days - boundary) <= 256 * Number.EPSILON * Math.max(1, limit, Math.abs(p.base.days))) {
          p.base.days = boundary;
        }
      }
      const lining = MENSTRUAL_STAGES.includes(stage) ? getEmptyLining(stage, p.base.days / limit) : null;
      const signature = JSON.stringify([stage, lining, getUterusVolumeFactor(p.base),
        getPressureLevel((Number(p.base.uterinePressure) || 0) / getUterinePressureCap(p)),
        (p.pregnant.fetuses || []).map((fetus) => [fetus.embryoId, fetus.weight, fetus.companionEggCount,
          Boolean(fetus.pendingImplantation), fetus.nestedInEmbryoId, fetus.nestedReleased])]);
      if (p.base.spermPool.capacitySignature === signature) return;
      p.base.spermPool.capacitySignature = signature;
      spillSpermOverflow(p);
    },
    nextCapacityMinute: (p, cursor) => {
      const stage = p.base.stage;
      const fractions = ['月经期', '卵泡期'].includes(stage) ? [0.25, 0.75] : stage === '黄体期' ? [0.5] : [];
      const limit = getStageLimit(p, stage);
      const next = fractions.map((fraction) => limit * fraction).find((day) => day > p.base.days + 1e-12);
      return next === undefined ? Infinity : cursor + (next - p.base.days) * 1440;
    },
    onFusion: (p) => {
      // +1日是单独生殖事件，不在每个积分节点反复抽嵌合骰。
      applyChimeraFusion(p, name, eventRandom(`fusion:${p.pregnant.fetuses.map((fetus) => fetus.embryoId).join(',')}`), true);
    },
    onConception: (p, events, { stage, superfetation, atMinute }) => {
      for (const event of events) {
        const winner = event.winner;
        // 卵液（1.6.5）：一份只带一颗卵，受精一次就用掉；同一刻第二颗卵也选中它时那颗卵就没了
        if (winner.ovumFusion) {
          const contact = (p.base.spermContacts || []).find((source) => source.id === event.winnerSpermId);
          if (contact?.ovumSpent) continue;
          if (contact) { contact.ovumSpent = true; invalidatePooledSegment(p.base); }
        }
        const fetus = createSimpleFetus(p, { ...winner, value: event.winnerPhysicalAmount }, stage, {
          fatherTalents: tick.parentTalentsOf ? tick.parentTalentsOf(winner.male) : [],
          random: pooledFetusRandom(base.spermPool.seed, event.eggId),
        });
        fetus.amnionDurability = AMNION_INTACT; fetus.contactIds = [event.winnerSpermId];
        fetus.fatherClues = captureFatherClues(p, atMinute);
        if (winner.minutesPassed !== undefined) fetus.contactMinutes = winner.minutesPassed;
        // 储精囊放出来的精子受孕（1.6.3）：记下是多久以前存的
        const storedAt = Number.isFinite(Number(winner.storedAtMinute)) ? Number(winner.storedAtMinute) : null;
        if (storedAt !== null) fetus.fromSpermStore = { storedAtMinute: storedAt };
        // 经由另一位卵方转来的精液（1.6.5）：父亲照旧，只记来历
        const via = winner.viaFemale ? String(winner.viaFemale) : '';
        if (via) fetus.viaFemale = via;
        // 百合妊娠（1.6.5）：两位母亲、没有 Y，男一律改女（无性、雌雄同体照种族）；fathers 记的是另一位母亲
        const ovumMother = winner.ovumFusion ? String(winner.male || '') : '';
        if (ovumMother) {
          fetus.ovumFusion = true;
          if (fetus.gender === '男') {
            fetus.gender = '女';
            fetus.weight = clampNumber(fetus.weight / 1.05 / 1.05, 0.33, 3, 1);
          }
        }
        // 滞育（1.6.4）：带沉睡之种的精方，胚胎先睡，不进胎儿清单
        const sleeping = planEmbryoDiapause(p, fetus, { atMinute, spermAmount: event.activePhysicalAmount,
          random: eventRandom(`diapause:${event.eggId}`), settings: tick.reproductiveSettings });
        if (sleeping) {
          fetus.pooledConception = { model: 'pooled-v1', minute: event.minute, atMinute: event.atMinute,
            eggId: event.eggId, winnerContactId: event.winnerSpermId, initialWeight: fetus.weight };
          p.base.dormantEmbryos = [...getDormantEmbryos(p.base), sleeping];
          tick.pooledEvents?.push({ female: name, minute: event.minute, atMinute: event.atMinute,
            eggId: event.eggId, father: String(winner.male || '未知'), winnerContactId: event.winnerSpermId, diapause: sleeping.mode });
          notify.secondly = `${name}在累计第 ${event.minute} 分钟受精，胚胎带着${String(winner.male || '未知')}的种先睡了（滞育，系统结算，不代表角色知情）`;
          continue;
        }
        const conceivedAt = clampNumber(p.pregnant.effectivePregnantDays, 0, 9999, 0);
        const nestedHost = superfetation && conceivedAt >= NESTED_WINDOW_MIN_DAYS
          && event.activePhysicalAmount > NESTED_MIN_SPERM * getUterusVolumeFactor(base) ? pickNestedHostFetus(p) : null;
        if (nestedHost) markNestedFetus(p, fetus, nestedHost);
        else if (superfetation) markSuperfetationFetus(p, fetus);
        fetus.pooledConception = { model: 'pooled-v1', minute: event.minute, atMinute: event.atMinute,
          eggId: event.eggId, winnerContactId: event.winnerSpermId, initialWeight: fetus.weight };
        if (!p.pregnant.experienceBeforePregnancy && !superfetation) p.pregnant.experienceBeforePregnancy = experienceSnapshot(p.experience);
        p.pregnant.fetuses = [...(p.pregnant.fetuses || []), fetus]; ensureEmbryoMetadata(p.pregnant);
        if (superfetation) applyPregnancyPhysiology(p, runtime);
        tick.pooledEvents?.push({ female: name, minute: event.minute, atMinute: event.atMinute,
          eggId: event.eggId, father: String(winner.male || '未知'), winnerContactId: event.winnerSpermId,
          ...(storedAt !== null ? { storedAtMinute: storedAt } : {}), ...(via ? { viaFemale: via } : {}), ...(ovumMother ? { ovumFusion: true } : {}) });
        notify.secondly = `${name}在累计第 ${event.minute} 分钟受精成功${storedAt !== null ? `，用的是${describeStoredAge(storedAt, event.atMinute)}存进储精囊、${String(winner.male || '未知')} 的精子` : ''}${via ? `，是经由${via}转来的 ${String(winner.male || '未知')} 的精子` : ''}${ovumMother ? `，是 ${ovumMother} 的卵液（百合妊娠，两位母亲的女儿）` : ''}（系统结算，不代表角色知情）`;
        if (!superfetation) setVisualCue(p, 'fertilization');
      }
    },
  });
  // 储精囊（1.6.3）：只照半衰期衰减，怎么切都一样
  wakeDormantEmbryos(profile, tick.nowMinutes, { implant, runtime, notify, name });
  decaySpermStore(profile.base, tick.nowMinutes, getSpermStorageDays(profile));
  updateFetalEnergyDrain(profile);
  return plan;
}

/**
 * 受精当下决定胚胎睡不睡（1.6.4）。精方种族带沉睡之种、世界开着滞育、睡着的还没满才睡；
 * 看处境型只在她当下虚弱、情压高、饿或渴时睡。回传要存进 base.dormantEmbryos 的一笔，不睡回 null。
 */
function planEmbryoDiapause(profile, fetus, { atMinute, spermAmount = 0, random = Math.random, settings, recheck = false } = {}) {
  const sireRace = getBaseRaceName(String(fetus?.fatherRace || ''));
  const mode = getRaceDiapauseMode(sireRace);
  if (!mode) return null;
  const rate = normalizeReproductiveSettings(settings || {}).diapauseRate;
  // 补判（recheck）沿用受精当下已经掷过的机率，不再掷一次
  if (!recheck && (!(rate > 0) || random() >= rate)) return null;
  const base = profile.base || {};
  if (getDormantEmbryos(base).length >= DIAPAUSE_MAX_SLEEPING) return null;
  const metabolism = profile.metabolism || {};
  const poorConditions = mode === 'condition' ? getPoorConditions({
    vitality: base.vitality, vitalityCap: Math.max(1, getVitalityInitByLevel(base.vitalityLevel)),
    stress: base.psyStress, stressCap: Math.max(1, getPsyStressInitByLevel(base.psyStressLevel) * 2),
    food: metabolism.food, foodCap: getMetabolismCap(profile, 'food'),
    thirst: metabolism.thirst, thirstCap: getMetabolismCap(profile, 'thirst'),
  }) : [];
  // 看处境型受精当下处境还好：先照常等着床，记一笔，这一轮追踪结束时再看一次（settleConditionDiapause）
  if (mode === 'condition' && !poorConditions.length) {
    if (!recheck) fetus.diapauseRecheck = true;
    return null;
  }
  const calendar = mode === 'season' ? getActiveCalendar() : null;
  const anchor = calendar ? getDiapauseWakeAnchor(calendar, sireRace) : null;
  const plan = planDiapause({
    mode, conceivedMinute: atMinute, implantationDays: getImplantationDays(profile),
    cycleLength: getActiveMenstrualCycleLength(profile), poorConditions,
    sireSpeed: getMergedRacePhysiologyProfile(sireRace)?.gestationSpeciesSpeed ?? 1,
    nextAnchor: anchor ? (after) => nextAnchorMinutes(calendar, anchor, after) : null, random,
  });
  if (!plan) return null;
  return { ...plan, sireRace, father: String(fetus.fathers || '未知'), spermAmount: Number(spermAmount) || 0,
    ...(poorConditions.length ? { poorConditions } : {}), fetus };
}

/**
 * 看处境型的补判（1.6.4）：追踪模型照规则先推进时间、才记下这段剧情里她受的惊吓与饥渴，
 * 所以受精那一刻读到的常是旧状态。这一轮追踪结束时，这轮刚受精、还没着床、当时处境还好的看处境型胚胎，
 * 照她此刻的处境再看一次：差就睡下（仍是一次定案，醒了不再睡）。只看这一轮，不会拖到之后；
 * 孕中受孕（异期、胎中胎）不补判。
 */
export function settleConditionDiapause(chatState) {
  const settings = chatState?.reproductiveSettings;
  for (const [name, character] of Object.entries(chatState?.characters || {})) {
    const profile = character?.profile;
    const fetuses = profile?.pregnant?.fetuses;
    if (!Array.isArray(fetuses) || !fetuses.some((fetus) => fetus?.diapauseRecheck)) continue;
    const notImplanted = MENSTRUAL_STAGES.includes(String(profile.base?.stage || ''));
    const keep = [];
    const slept = [];
    for (const fetus of fetuses) {
      if (!fetus?.diapauseRecheck) { keep.push(fetus); continue; }
      delete fetus.diapauseRecheck;
      // 孕中受孕（异期、胎中胎）牵涉宿主与孕龄标记，不补判；只补第一胎还没着床的
      const waiting = notImplanted && !fetus.pendingImplantation;
      const entry = waiting ? planEmbryoDiapause(profile, fetus, {
        atMinute: Number(fetus.pooledConception?.atMinute) || Number(chatState.minutesPassed) || 0,
        settings, recheck: true,
      }) : null;
      if (entry) slept.push(entry);
      else keep.push(fetus);
    }
    if (!slept.length) continue;
    profile.pregnant.fetuses = keep;
    profile.pregnant.fetusesCount = keep.length;
    if (!keep.length) profile.base.fertilizationDays = 0;
    profile.base.dormantEmbryos = [...getDormantEmbryos(profile.base), ...slept];
    profile.notify = profile.notify || {};
    const text = slept.map((entry) => `${name}受精后处境太差（${(entry.poorConditions || []).join('、')}），带着${entry.father}的种的胚胎先睡了（滞育，系统结算，不代表角色知情）`).join('；');
    profile.notify.secondly = profile.notify.secondly ? `${profile.notify.secondly}；${text}` : text;
  }
}

/**
 * 到点的沉睡胚胎醒来（1.6.4）：一次定案，醒了不再睡。
 * 月经周期里直接着床（等待天数已含在睡眠里）；胚前期、孕早期窗口内照孕中受孕（够条件成胎中胎）；
 * 产后恢复、假孕、回归期顺延；其余孕程已过窗口，着不上床就消失。
 */
function joinNotifyParts(current, message) {
  const parts = String(current || '').split('；').map((part) => part.trim()).filter(Boolean);
  return [...new Set([...parts, message])].join('；');
}

function wakeDormantEmbryos(profile, nowMinute, { implant, notify, name } = {}) {
  const base = profile.base;
  const sleeping = getDormantEmbryos(base);
  if (!sleeping.length) return;
  const keep = [];
  for (const item of sleeping) {
    if (!(Number(item.wakeMinute) <= nowMinute)) { keep.push(item); continue; }
    const stage = String(base.stage || '');
    const action = getWakeAction(stage, { menstrualStages: MENSTRUAL_STAGES,
      withinSuperfetationWindow: isFirstTrimesterStage(stage) && clampNumber(profile.pregnant?.effectivePregnantDays, 0, 9999, 0) < getSuperfetationWindowDays(profile) });
    if (action === 'wait') { keep.push({ ...item, postponed: true }); continue; }
    const fetus = item.fetus;
    const pregnant = profile.pregnant || (profile.pregnant = {});
    // 契约型（1.6.5）：醒来时她还怀着别胎、过了异期窗口，就等这胎生完、恢复到周期再着床（契约一定兑现）
    if (action === 'lost' && item.mode === 'contract') { keep.push({ ...item, postponed: true }); continue; }
    if (action === 'lost') {
      // 第三栏在推进结束时会被提醒整个重写，结算消息放第二栏（1.6.4）
      notify.secondly = joinNotifyParts(notify.secondly, `${name}体内沉睡的胚胎醒来时子宫已被占着、过了能着床的时候，没能着床（系统结算，不代表角色知情）`);
      continue;
    }
    // 睡着时她转化过（契约型就是为了等这个）：胚胎还没着床、没被拉锯过，照她现在的衍生重新起算，不算血脉排斥（1.6.5）
    fetus.maternalDerivedTypeProgress = getDerivedInheritanceSeed(base.derivedType ? String(base.derivedType) : null,
      fetus.fatherDerivedType ? String(fetus.fatherDerivedType) : null).progress;
    fetus.diapause = { mode: item.mode, conceivedMinute: item.conceivedMinute, wokeMinute: nowMinute };
    if (action !== 'pseudo') notify.secondly = joinNotifyParts(notify.secondly, `${name}体内沉睡的胚胎醒了，开始着床（滞育结束，系统结算，不代表角色知情）`);
    fetus.tags = sanitizeFetusTagList([...(fetus.tags || []), 'diapause']);
    if (action === 'pseudo') {
      // 假孕成真（1.6.4）：她本来就以为怀上了，身体也在装；醒来的胚胎直接着床，没着上就照旧假孕。
      // 着床会把孕期心理当成从周期进来而重开一轮，假孕时已经是孕期那一侧，照原样留着
      const psychology = profile.psychology ? cloneValue(profile.psychology) : null;
      pregnant.fetuses = [fetus]; ensureEmbryoMetadata(pregnant);
      pregnant.fetusesCount = 1;
      notify.secondly = joinNotifyParts(notify.secondly, `${name}体内沉睡的胚胎在假孕中醒了，开始着床（假孕可能成真，系统结算，不代表角色知情）`);
      implant(profile, { atMinute: nowMinute, superfetation: false });
      if (isTruePregnancyStage(base.stage)) {
        // 护理方针、认知与伴孕的识别码都接着用
        if (pregnant.pseudoKey) pregnant.pregnancyKey = pregnant.pseudoKey;
        clearPseudoPregnancy(pregnant);
      }
      if (psychology && isTruePregnancyStage(base.stage)) profile.psychology = psychology;
      continue;
    }
    if (action === 'implant') {
      const waiting = (pregnant.fetuses || []).length > 0;
      pregnant.fetuses = [...(pregnant.fetuses || []), fetus]; ensureEmbryoMetadata(pregnant);
      pregnant.fetusesCount = pregnant.fetuses.length;
      // 已有一批在等着床：跟着那批一起着；否则醒来就着床（等待天数已算在睡眠里）
      if (!waiting) implant(profile, { atMinute: nowMinute, superfetation: false });
      continue;
    }
    const conceivedAt = clampNumber(pregnant.effectivePregnantDays, 0, 9999, 0);
    const otherPending = (pregnant.fetuses || []).some((x) => x?.pendingImplantation);
    const nestedHost = conceivedAt >= NESTED_WINDOW_MIN_DAYS
      && Number(item.spermAmount) > NESTED_MIN_SPERM * getUterusVolumeFactor(base) ? pickNestedHostFetus(profile) : null;
    if (nestedHost) markNestedFetus(profile, fetus, nestedHost);
    else markSuperfetationFetus(profile, fetus);
    pregnant.fetuses = [...(pregnant.fetuses || []), fetus]; ensureEmbryoMetadata(pregnant);
    pregnant.fetusesCount = pregnant.fetuses.length;
    if (!otherPending) implant(profile, { atMinute: nowMinute, superfetation: true });
  }
  if (keep.length) base.dormantEmbryos = keep;
  else delete base.dormantEmbryos;
}

/**
 * 排卵时储精囊自己漏出一部分（1.6.3）：囊里各份按比例放 SPERM_STORE_OVULATION_LEAK 回输卵管，照一般沉积进共池。
 * 剧情没写到也会发生，存着的精子才用得上（鸟类的储精管也是在排卵前后放精）。只有自然排卵算，高潮诱发的不算。
 * 漏出的那份标 storeLeak，受孕力乘 SPERM_STORE_LEAK_RATE_BOOST（1.6.4）。
 */
function leakSpermStoreAtOvulation(profile, atMinute) {
  const base = profile?.base;
  if (!base || !canStoreSperm(profile) || !isSpermStoreOpen(profile)) return 0;
  const now = Number(atMinute);
  if (!Number.isFinite(now) || base.spermPool?.lastMinute !== now) return 0;
  decaySpermStore(base, now, getSpermStorageDays(profile));
  const total = getSpermStoreTotal(base);
  if (!(total > 0)) return 0;
  const parts = takeFromSpermStore(base, total * SPERM_STORE_OVULATION_LEAK);
  const capacity = getCharacterSemenCapacity(profile);
  let moved = 0;
  for (const part of parts) {
    depositPooledSource(base, { ...identityOf(part), value: part.value, storedAtMinute: part.storedAtMinute, minutesPassed: now, storeLeak: true }, capacity, now);
    moved += part.value;
  }
  return moved;
}

/**
 * 储精囊开着没（1.6.3）：月经周期内（含乏情）照常收、放；胚前期、孕早期在异期复孕窗口内也照常；
 * 孕中期起宫颈黏液栓封住，新射进来的上不来、也不放（没有排卵），产后恢复期一样封着，等回到月经周期。
 */
export function isSpermStoreOpen(profile) {
  const stage = String(profile?.base?.stage || '');
  if (MENSTRUAL_STAGES.includes(stage)) return true;
  if (isFirstTrimesterStage(stage)) return clampNumber(profile?.pregnant?.effectivePregnantDays, 0, 9999, 0) < getSuperfetationWindowDays(profile);
  return false;
}

function normalizeToolCallArguments(value) {
  if (value && typeof value === 'object' && !Array.isArray(value)) return value;
  if (typeof value !== 'string') return {};
  try {
    const parsed = JSON.parse(value);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

function isPregnancyStage(stage) {
  return PREGNANCY_STAGES.includes(stage) || stage === '假孕期' || stage === '产兆前驱' || LABOR_STAGES.includes(stage);
}

function isTruePregnancyStage(stage) {
  return PREGNANCY_STAGES.includes(stage) || stage === '产兆前驱' || LABOR_STAGES.includes(stage);
}

function canProduceMilk(profile) {
  // 产乳体质（1.5.4，作弊）：不怀孕也能产奶
  if (profile?.immune?.lactating === true) return true;
  const stage = String(profile?.base?.stage || '');
  return stage === '假孕期' || stage === '产后恢复' || isTruePregnancyStage(stage);
}

function hasDerivedMetabolism(profile) {
  return Boolean(String(profile?.base?.derivedType || '').trim());
}

function getMetabolismExemptionSet(profile) {
  if (!hasDerivedMetabolism(profile)) return new Set();
  return new Set(getDerivedTypeMetabolismExemptions(profile?.base?.derivedType));
}

// ---- 泄意、食意的隐性两池（1.5.4）----
// 显示（UI、提示词、照料计分、动画）仍是一池：泄意＝尿池与便池里比较急的那个，食意＝饿池与渴池里比较急的那个；
// 底下分开累积、分开解除，剧情才写得出「去大号」与「去小便」、「吃饭」与「喝水」的差别。
export const NEED_POOLS = Object.freeze({ excretion: Object.freeze(['urine', 'stool']), hunger: Object.freeze(['food', 'thirst']) });
const POOL_PARENT = Object.freeze({ urine: 'excretion', stool: 'excretion', food: 'hunger', thirst: 'hunger' });
export const POOL_LABELS = Object.freeze({ urine: '尿意', stool: '便意', food: '饿意', thirst: '渴意' });
/** 两池差不多急时的合称 */
const POOL_BOTH_LABELS = Object.freeze({ excretion: '泄意', hunger: '食意' });
/** 两池急迫度（占各自容量）差这么多以上才标主导的那一边，免得每轮跳来跳去 */
const POOL_LEAD_GAP = 20 / 150;

function isMetabolismExempt(profile, key) {
  const set = getMetabolismExemptionSet(profile);
  return set.has(key) || set.has(POOL_PARENT[key]);
}

function applyDerivedMetabolismExemptions(profile) {
  if (!hasDerivedMetabolism(profile)) return;
  const metabolism = profile.metabolism || {};
  for (const key of getMetabolismExemptionSet(profile)) {
    metabolism[key] = 0;
    for (const pool of NEED_POOLS[key] || []) metabolism[pool] = 0;
  }
  profile.metabolism = metabolism;
}

const BASE_METABOLISM_CAP = 150;
/**
 * 妊娠降低忍耐（1.6.2，叙事导演）：不再压缩任何一池的容量（1.5.4 起尿池随宫压缩小，已拿掉），
 * 改成「撑到爆以后还撑得了多久」统一乘这个系数：宫压满时剩六成，产兆前驱与产程再减半。
 */
const PREGNANCY_HOLD_SQUEEZE = 0.4;
const LABOR_HOLD_FACTOR = 0.5;

/** 旧存档的症状是挂在整个泄意／食意上：照症状种类换成对应的那一池 */
function normalizeSymptomKey(type, key) {
  if (key === 'excretion') return type === 'acceleration' ? 'urine' : 'stool';
  if (key === 'hunger') return 'food';
  return key;
}

/** 妊娠让人更撑不住（1.6.2）：真妊娠到产程，照宫压比例；假孕不算 */
function getPregnancyHoldFactor(profile) {
  const stage = String(profile?.base?.stage || '');
  if (!isTruePregnancyStage(stage)) return 1;
  const cap = Math.max(1, getUterinePressureCap(profile));
  const ratio = clampNumber(profile?.base?.uterinePressure, 0, cap, 0) / cap;
  const labor = stage === '产兆前驱' || LABOR_STAGES.includes(stage) ? LABOR_HOLD_FACTOR : 1;
  return (1 - PREGNANCY_HOLD_SQUEEZE * ratio) * labor;
}

/**
 * 两池的来源：旧存档只有一池时，整个值放进主池（尿池、饥池），另一池从 0 开始，行为与旧版相同；
 * 有人直接改了合计值（注册、调试页、旧测试）时，也照这个值放进主池，另一池不超过它，改成 X 就真的是 X。
 */
const POOL_PRIMARY = Object.freeze({ excretion: 'urine', hunger: 'food' });
function ensureNeedPools(profile) {
  const metabolism = profile?.metabolism;
  if (!metabolism) return;
  for (const [parent, pools] of Object.entries(NEED_POOLS)) {
    const total = Number(metabolism[parent]) || 0;
    const primary = POOL_PRIMARY[parent];
    const other = pools.find((pool) => pool !== primary);
    if (metabolism[primary] === undefined && metabolism[other] === undefined) {
      metabolism[primary] = total;
      metabolism[other] = 0;
      continue;
    }
    // 只缺一池（不完整的资料）：缺的那池从 0 开始，不动已有的
    if (metabolism[primary] === undefined) metabolism[primary] = 0;
    if (metabolism[other] === undefined) metabolism[other] = 0;
    const synced = metabolism[`${parent}Synced`];
    if (synced !== undefined && Math.abs(Number(synced) - total) > 1e-6) {
      metabolism[primary] = total;
      metabolism[other] = Math.min(Number(metabolism[other]) || 0, total);
    }
  }
}

/**
 * 两池算回一池：泄意／食意＝比较急（占各自容量比例高）的那一池，容量跟着那一池；
 * excretionLead／hungerLead 标主导的是哪一池，两池差不多时是 both。
 */
export function syncNeedTotals(profile) {
  const metabolism = profile?.metabolism;
  if (!metabolism) return;
  ensureNeedPools(profile);
  for (const [parent, pools] of Object.entries(NEED_POOLS)) {
    if (isMetabolismExempt(profile, parent)) {
      metabolism[parent] = 0;
      for (const pool of pools) metabolism[pool] = 0;
      metabolism[`${parent}Cap`] = BASE_METABOLISM_CAP;
      metabolism[`${parent}Lead`] = 'both';
      metabolism[`${parent}Synced`] = 0;
      continue;
    }
    const rows = pools.map((pool) => {
      const cap = getPoolCap(profile, pool);
      const value = clampNumber(metabolism[pool], 0, cap, 0);
      metabolism[pool] = value;
      return { pool, cap, value, ratio: value / cap };
    });
    const [a, b] = rows;
    const top = a.ratio >= b.ratio ? a : b;
    metabolism[parent] = Math.round(top.value * 100) / 100;
    metabolism[`${parent}Cap`] = top.cap;
    metabolism[`${parent}Lead`] = Math.abs(a.ratio - b.ratio) >= POOL_LEAD_GAP ? top.pool : 'both';
    metabolism[`${parent}Synced`] = metabolism[parent];
  }
}

/** 妊娠症状给模型看的文字（1.5.4 拆池；1.6.7 新增 somatic 纯体感躯体症状）：种类 × 落在哪一项 */
const SYMPTOM_TEXT = Object.freeze({
  blockage: Object.freeze({
    stool: '便秘：上了厕所也只清得掉一部分', urine: '尿不干净、总有残尿感', food: '孕吐、消化不良：吃了也不太解饿', thirst: '口干：喝了也不太解渴',
    milk: '乳房胀痛、敏感', sleep: '失眠', odor: '分泌物增多', companionship: '社交回避',
    fluxPositive: '正极需求解放受阻', fluxNegative: '负极需求解放受阻',
  }),
  acceleration: Object.freeze({
    urine: '频尿', stool: '腹泻：肚子一阵阵绞，老想跑厕所', thirst: '口渴、一直想喝水', food: '容易饿',
    milk: '乳房胀得快', sleep: '晕眩、嗜睡', odor: '体温高、容易出汗', companionship: '黏人',
    fluxPositive: '正极需求累积加快', fluxNegative: '负极需求累积加快',
  }),
  boon: Object.freeze({
    sleep: '精力旺盛：精神好，没那么容易困',
    odor: '孕期体香：身上带着淡淡的香气，没那么快显脏',
    companionship: '胎伴：心里像有个伴，比平常耐得住独处',
    flux: '极性安定：体内的极性比平常平稳，积得慢',
    milk: '乳房舒缓：胸口松软舒服，没那么快发胀',
    pain: '耐痛：胎动、肚子发紧时的痛比平常轻',
    halo: '孕期光环：和心里那个人在一起时格外安稳，亲近时身体也更贴合',
  }),
  somatic: Object.freeze({
    dizziness: '头晕目眩，起身或站久了容易眼前发黑',
    mildCramps: '下腹隐隐牵扯闷痛',
    smellSensitivity: '嗅觉过分敏锐，闻到气味就发腻',
    headache: '昏沉、隐隐作痛的偏头痛',
    backache: '腰背酸痛发沉',
    legCramp: '小腿容易抽筋，夜里更明显',
    heartburn: '烧心反酸，胸口发灼',
    edema: '下肢或手脚水肿发紧',
    breathless: '胸闷气喘，走几步就得停下来换气',
    pelvicPain: '耻骨与骨盆撑痛、迈步发沉',
    pelvicOverload: '骨盆与耻骨持续坠痛，迈步吃力',
    heavyBackache: '腰背被沉重孕肚拖得直不起来',
    heavyEdema: '下肢沉重浮肿，久站发胀',
    skinTight: '肚皮绷得发紧发痒',
    afterpains: '产后宫缩阵痛，喂奶时更明显',
    soreness: '骨盆与下身酸痛，坐卧都得小心',
    weakness: '全身虚软无力，站久了发飘',
    nightSweats: '产后盗汗，稍微一动就出虚汗',
    cravingFood: '孕期怪口味：特别想吃某些平常不碰的东西',
    cravingDrink: '想喝怪东西：总惦记冰的、酸的',
    gasBloat: '肠胃胀气，老想打嗝、放屁',
  }),
});

/** 症状风味与躯体症状的 5 个阶段档位（1.6.7）：假孕与孕早共用，产后独立一档，换档滚动覆盖不累积 */
export const SYMPTOM_STAGE_BAND_HINTS = Object.freeze({
  early: '孕早期／假孕期：荷尔蒙刚变化，害喜敏感、口味变怪、头晕倦怠，肚子还没明显撑大',
  mid: '孕中期：开始显怀，口味变怪、肠胃渐慢容易胀气，腰背与下肢开始出现负担',
  late: '孕晚期／临产期：大肚子带来明显物理压迫（顶胃、压膀胱、腰骶吃重、翻身或喘气费劲）',
  over: '逾期／延产期：超期滞留、超负荷沉重与持续紧绷，骨盆与腰背压迫感极强',
  postpartum: '产后恢复期：胎儿已娩出，处于泌乳、子宫收缩复旧、骨盆酸痛与身体虚弱阶段',
});

const SOMATIC_BAND_KEYS = Object.freeze({
  early: Object.freeze(['dizziness', 'mildCramps', 'smellSensitivity', 'headache', 'cravingFood', 'cravingDrink']),
  mid: Object.freeze(['backache', 'legCramp', 'heartburn', 'edema', 'dizziness', 'cravingFood', 'cravingDrink', 'gasBloat']),
  late: Object.freeze(['backache', 'breathless', 'pelvicPain', 'edema', 'heartburn', 'legCramp', 'gasBloat']),
  over: Object.freeze(['pelvicOverload', 'breathless', 'heavyBackache', 'heavyEdema', 'skinTight']),
  postpartum: Object.freeze(['afterpains', 'soreness', 'weakness', 'nightSweats']),
});

export function getSymptomStageBand(stage) {
  const s = String(stage || '').trim();
  if (s === '孕早期' || s === '假孕期') return 'early';
  if (s === '孕中期') return 'mid';
  if (s === '孕晚期' || s === '临产期' || s === '产兆前驱' || LABOR_STAGES.includes(s)) return 'late';
  if (s === '逾期' || s === '延产期') return 'over';
  if (s === '产后恢复') return 'postpartum';
  return '';
}

/** 17 种覆盖 151 族＋13 衍生的通用躯体症状 SVG 图标键（1.6.7） */
export const SOMATIC_ICON_KEYS = Object.freeze([
  'pain', 'pressure', 'breath', 'dizzy', 'weak',
  'fluid', 'shell', 'spore',
  'heat', 'cold', 'shock', 'glow',
  'magic', 'curse', 'signal',
  'sense', 'instinct',
]);

export const SOMATIC_KEY_TO_ICON = Object.freeze({
  dizziness: 'dizzy',
  mildCramps: 'pain',
  smellSensitivity: 'sense',
  headache: 'pain',
  backache: 'pain',
  legCramp: 'shock',
  heartburn: 'heat',
  edema: 'fluid',
  breathless: 'breath',
  pelvicPain: 'pressure',
  pelvicOverload: 'pressure',
  heavyBackache: 'pressure',
  heavyEdema: 'fluid',
  skinTight: 'shell',
  afterpains: 'pain',
  soreness: 'pain',
  weakness: 'weak',
  nightSweats: 'fluid',
  cravingFood: 'instinct',
  cravingDrink: 'instinct',
  gasBloat: 'pressure',
});

export const SOMATIC_BAND_POOL_SIZE = 3;
export const SOMATIC_TITLE_MAX = 12;

function getCustomSomaticItem(somatic, somaticBandPool) {
  if (!somatic || typeof somatic !== 'object' || !Array.isArray(somaticBandPool)) return null;
  const slot = Number(somatic.slot);
  if (!Number.isInteger(slot) || slot < 0 || slot >= SOMATIC_BAND_POOL_SIZE) return null;
  const item = somaticBandPool[slot];
  if (!item || typeof item !== 'object') return null;
  const title = String(item.title || '').trim();
  const desc = String(item.desc || '').trim();
  if (!title || !desc) return null;
  const icon = SOMATIC_ICON_KEYS.includes(String(item.icon || '').trim()) ? String(item.icon).trim() : 'pain';
  return { slot, title, desc, icon };
}

/** pregnant 上的症状（阻塞／快积／增益／纯体感躯体症状）；非写实异种优先读本档 somaticBandPool */
function listPregnancySymptomEntries(pregnant = {}, { metabolismImmune = false, somaticBandPool = null } = {}) {
  const entries = [];
  const types = metabolismImmune ? ['boon', 'somatic'] : ['blockage', 'acceleration', 'boon', 'somatic'];
  for (const type of types) {
    if (type === 'boon') {
      // 增益（1.7.6）：代谢免疫时慢积没有意义，只剩耐痛与光环；光环的对象不写进文字
      const needKey = String(pregnant?.boons?.need?.key || '');
      const keys = [needKey && (!metabolismImmune || needKey === 'pain') ? needKey : '', pregnant?.boons?.halo ? 'halo' : ''];
      for (const key of keys) if (SYMPTOM_TEXT.boon[key]) entries.push({ id: `boon:${key}`, type, key, plain: SYMPTOM_TEXT.boon[key] });
      continue;
    }
    if (type === 'somatic') {
      const somatic = pregnant?.somatic;
      const custom = getCustomSomaticItem(somatic, somaticBandPool);
      if (custom) {
        entries.push({
          id: `somatic:slot:${custom.slot}`,
          type: 'somatic',
          key: `slot:${custom.slot}`,
          custom: true,
          title: custom.title,
          plain: custom.desc,
          icon: custom.icon,
        });
        continue;
      }
      const rawKey = String(somatic?.key || '').trim();
      const text = SYMPTOM_TEXT.somatic?.[rawKey];
      if (text) entries.push({ id: `somatic:${rawKey}`, type: 'somatic', key: rawKey, plain: text, icon: SOMATIC_KEY_TO_ICON[rawKey] || 'pain' });
      continue;
    }
    const rawKey = String(pregnant?.[type]?.key || '').trim();
    const key = normalizeSymptomKey(type, rawKey);
    const text = SYMPTOM_TEXT[type]?.[key];
    if (text) entries.push({ id: `${type}:${key}`, type, key, plain: text });
  }
  return entries;
}

/** 有风味（1.6.7）就写「风味（原文）」；异种自由编的 somatic 直接写「标题：描述」 */
function describeSymptomEntry(entry, flavors) {
  if (entry?.custom) return `${entry.title}：${entry.plain}`;
  const flavor = String(flavors?.[entry.id] || '').trim();
  return flavor ? `${flavor}（${entry.plain}）` : entry.plain;
}

/** pregnant 上的症状换成一句句文字；flavors 是角色身上的 symptomFlavors；开代谢免疫时只保留纯体感 somatic */
export function describePregnancySymptoms(pregnant = {}, flavors = null, { metabolismImmune = false, somaticBandPool = null } = {}) {
  return listPregnancySymptomEntries(pregnant, { metabolismImmune, somaticBandPool }).map((entry) => describeSymptomEntry(entry, flavors));
}

const SYMPTOM_TYPE_LABELS = Object.freeze({
  somatic: '躯体',
  pms: '经前',
  blockage: '阻塞',
  acceleration: '快积',
  boon: '增益',
});

const SYMPTOM_BADGE_META = Object.freeze({
  somatic: Object.freeze({
    dizziness: ['晕', '头晕'],
    mildCramps: ['闷', '下腹闷痛'],
    smellSensitivity: ['嗅', '嗅觉敏感'],
    headache: ['痛', '偏头痛'],
    backache: ['腰', '腰背酸痛'],
    legCramp: ['筋', '小腿抽筋'],
    heartburn: ['灼', '烧心反酸'],
    edema: ['肿', '水肿发紧'],
    breathless: ['喘', '胸闷气喘'],
    pelvicPain: ['盆', '耻骨撑痛'],
    pelvicOverload: ['坠', '骨盆坠痛'],
    heavyBackache: ['腰', '腰背吃重'],
    heavyEdema: ['肿', '下肢浮肿'],
    skinTight: ['绷', '肚皮发紧'],
    afterpains: ['缩', '产后宫缩'],
    soreness: ['酸', '下身酸痛'],
    weakness: ['虚', '全身虚软'],
    nightSweats: ['汗', '产后盗汗'],
    cravingFood: ['味', '怪口味'],
    cravingDrink: ['饮', '想喝怪饮'],
    gasBloat: ['胀', '肠胃胀气'],
  }),
  pms: Object.freeze({
    breast: ['乳', '经前乳胀'],
    cravings: ['馋', '经前嘴馋'],
    bloating: ['胀', '经前腹胀'],
    fatigue: ['倦', '经前疲倦'],
    irritability: ['躁', '经前烦躁'],
  }),
  blockage: Object.freeze({
    stool: ['便', '便秘'],
    urine: ['尿', '残尿感'],
    food: ['吐', '孕吐'],
    thirst: ['干', '喝不解渴'],
    milk: ['乳', '乳胀痛'],
    sleep: ['眠', '失眠'],
    odor: ['泌', '分泌增多'],
    companionship: ['避', '社交回避'],
    fluxPositive: ['正', '正极受阻'],
    fluxNegative: ['负', '负极受阻'],
  }),
  acceleration: Object.freeze({
    urine: ['频', '频尿'],
    stool: ['泻', '腹泻'],
    thirst: ['渴', '口渴'],
    food: ['饿', '易饿'],
    milk: ['涨', '乳胀加快'],
    sleep: ['困', '嗜睡'],
    odor: ['热', '易出汗'],
    companionship: ['黏', '黏人'],
    fluxPositive: ['正', '正极加快'],
    fluxNegative: ['负', '负极加快'],
  }),
  boon: Object.freeze({
    sleep: ['旺', '精力旺盛'],
    odor: ['香', '孕期体香'],
    companionship: ['伴', '胎伴'],
    flux: ['稳', '极性安定'],
    milk: ['舒', '乳房舒缓'],
    pain: ['耐', '耐痛'],
    halo: ['晕', '孕期光环'],
  }),
});

const BOON_BADGE_DETAIL = Object.freeze({ pain: '痛感 ×0.8', halo: '契合累积 ×1.25' });

/** UI 症状区块的图标资料（1.6.7）：统一汇总 somatic、经前与阻塞／快积／增益；代谢免疫时仍保留纯体感 somatic */
export function listActiveSymptomBadges(profile) {
  if (!profile || typeof profile !== 'object') return [];
  const metabolismImmune = Boolean(profile?.immune?.metabolism);
  const pregnant = profile.pregnant || {};
  const flavors = profile.symptomFlavors || {};
  const entries = [
    ...listPregnancySymptomEntries(pregnant, { metabolismImmune, somaticBandPool: profile.somaticBandPool }),
    ...(metabolismImmune ? [] : getPmsKeys(profile).map((key) => ({ id: `pms:${key}`, type: 'pms', key, plain: PMS_TEXT[key] }))),
  ];
  return entries.filter((entry) => entry.id !== 'boon:halo' || getHaloTargets(profile).includes(pregnant.boons?.halo?.target)).map((entry) => {
    const typeLabel = SYMPTOM_TYPE_LABELS[entry.type] || entry.type;
    if (entry.custom) {
      const headline = `${typeLabel}·${entry.title}`;
      return {
        id: entry.id,
        type: entry.type,
        typeLabel,
        glyph: entry.title[0] || '症',
        shortLabel: entry.title,
        icon: entry.icon,
        flavor: '',
        plain: entry.plain,
        detail: '',
        tooltip: `${headline}：${entry.plain}`,
      };
    }
    const [glyph, shortLabel] = SYMPTOM_BADGE_META[entry.type]?.[entry.key] || ['症', entry.key];
    const flavor = String(flavors[entry.id] || '').trim();
    let detail = '';
    if (entry.type === 'blockage') detail = `阻塞 ${Math.round((Number(pregnant.blockage?.severity) || 0) * 100)}%`;
    else if (entry.type === 'acceleration') detail = `快积 ${Math.round((Number(pregnant.acceleration?.severity) || 0) * 100)}%`;
    else if (entry.type === 'boon') detail = BOON_BADGE_DETAIL[entry.key] || '随时间累积 ×0.7';
    const headline = `${typeLabel}·${shortLabel}${detail ? `（${detail}）` : ''}`;
    const body = flavor ? `${flavor}｜${entry.plain}` : entry.plain;
    return {
      id: entry.id,
      type: entry.type,
      typeLabel,
      glyph,
      shortLabel,
      icon: entry.type === 'somatic' ? (entry.icon || SOMATIC_KEY_TO_ICON[entry.key] || 'pain') : '',
      flavor,
      plain: entry.plain,
      detail,
      tooltip: `${headline}：${body}`,
    };
  });
}

// ---- 经前症状（1.6.7）：黄体期最后 3 天到月经期第 2 天，每个周期进窗口时掷一次 ----
const PMS_TEXT = Object.freeze({
  breast: '乳房胀痛：一碰就疼，乳意累积得快',
  cravings: '嘴馋：特别想吃甜的咸的，容易饿',
  bloating: '腹胀水肿：肚子胀、裤头变紧，排便不顺',
  fatigue: '疲倦嗜睡：整天没精神、想睡',
  irritability: '烦躁易怒：小事也容易发火或想哭',
});
const PMS_KEYS = Object.freeze(Object.keys(PMS_TEXT));
const PMS_CHANCE = 0.6;
const PMS_SECOND_CHANCE = 0.25;
const PMS_LUTEAL_DAYS = 3;
const PMS_MENSES_DAYS = 2;
const PMS_ACCELERATION = Object.freeze({ food: ['cravings', 0.3], sleep: ['fatigue', 0.3] });
const PMS_BREAST_MULTIPLIER = 1.5;
const PMS_BLOATING_RETENTION = 0.2;
const PMS_IRRITABILITY_STRESS = 10;

function isInPmsWindow(profile) {
  const stage = String(profile?.base?.stage || '');
  const days = clampNumber(profile?.base?.days, 0, 9999, 0);
  if (stage === '月经期') return days < PMS_MENSES_DAYS;
  if (stage !== '黄体期') return false;
  return days >= getStageLimit(profile, '黄体期') - PMS_LUTEAL_DAYS;
}

function getPmsKeys(profile) {
  const keys = profile?.base?.pms?.keys;
  return Array.isArray(keys) ? keys.filter((key) => PMS_KEYS.includes(key)) : [];
}

function hasPms(profile, key) {
  return getPmsKeys(profile).includes(key) && !profile?.immune?.metabolism;
}

/** 进窗口那一刻掷一次（没中也记下，免得每天重掷）；离开窗口清掉 */
function refreshPmsSymptoms(profile) {
  const base = profile?.base;
  if (!base) return;
  if (profile.immune?.metabolism || !isInPmsWindow(profile)) {
    delete base.pms;
    return;
  }
  if (!base.pms || typeof base.pms !== 'object') {
    const keys = [];
    if (Math.random() < PMS_CHANCE) {
      const pool = PMS_KEYS.filter((key) => !(key === 'breast' && isMetabolismExempt(profile, 'milk')));
      const pick = () => pool.splice(Math.floor(Math.random() * pool.length), 1)[0];
      if (pool.length) keys.push(pick());
      if (pool.length && Math.random() < PMS_SECOND_CHANCE) keys.push(pick());
    }
    base.pms = { keys };
    // 烦躁易怒：进窗口那一刻加一次情压（不逐日加：情压会影响周期结算，逐段改会打乱混合池时间线）
    if (keys.includes('irritability')) raisePsyStress(profile, PMS_IRRITABILITY_STRESS);
  }
}

/** 经前症状给模型看的文字（有风味照风味） */
export function describePmsSymptoms(profile) {
  return getPmsKeys(profile).map((key) => describeSymptomEntry({ id: `pms:${key}`, plain: PMS_TEXT[key] }, profile?.symptomFlavors));
}

// ---- 症状风味（1.6.7）：系统决定症状做什么，追踪后另发一次命名请求照种族写一句「长什么样」，之后一直沿用 ----
export const SYMPTOM_FLAVOR_MAX = 40;

function listActiveSymptomEntries(profile) {
  const metabolismImmune = Boolean(profile?.immune?.metabolism);
  return [
    ...listPregnancySymptomEntries(profile?.pregnant || {}, { metabolismImmune, somaticBandPool: profile?.somaticBandPool }),
    ...(metabolismImmune ? [] : getPmsKeys(profile).map((key) => ({ id: `pms:${key}`, type: 'pms', key, plain: PMS_TEXT[key] }))),
  ];
}

/** 本档是否需要为异种自由拟定 3 格躯体症状池（1.6.7）：当前有带 slot 的 somatic 且本档池还没编好（也未手填旧 somatic 键风味） */
export function needsSomaticBandPool(profile) {
  const somatic = profile?.pregnant?.somatic;
  if (!somatic || typeof somatic !== 'object') return false;
  const slot = Number(somatic.slot);
  if (!Number.isInteger(slot) || slot < 0 || slot >= SOMATIC_BAND_POOL_SIZE) return false;
  if (getCustomSomaticItem(somatic, profile.somaticBandPool)) return false;
  const legacyKey = String(somatic.key || '').trim();
  if (legacyKey && String(profile?.symptomFlavors?.[`somatic:${legacyKey}`] || '').trim()) return false;
  return Boolean(getSymptomStageBand(profile?.base?.stage));
}

/** 正在生效、还没命名的症状（代谢豁免时仍保留纯体感 somatic；带 slot 且将走自由池的 somatic 不放进固定命名列表） */
export function listSymptomsToName(profile) {
  const flavors = profile?.symptomFlavors || {};
  const inventSomatic = needsSomaticBandPool(profile);
  return listActiveSymptomEntries(profile).filter((entry) => {
    if (entry.custom) return false;
    if (inventSomatic && entry.type === 'somatic') return false;
    return !String(flavors[entry.id] || '').trim();
  });
}

/** 写入本档自由拟定的躯体症状池（最多 3 格，每格含 title / desc / icon） */
export function setSomaticBandPool(profile, items) {
  if (!profile || !Array.isArray(items)) return [];
  const clean = [];
  for (const raw of items) {
    if (clean.length >= SOMATIC_BAND_POOL_SIZE) break;
    if (!raw || typeof raw !== 'object') continue;
    const title = String(raw.title ?? '').replace(/[\r\n\t]+/g, ' ').replace(/<\/?/g, '').trim().slice(0, SOMATIC_TITLE_MAX).replace(/[。．.，,；;！!、\s]+$/u, '');
    const desc = String(raw.desc ?? '').replace(/[\r\n\t]+/g, ' ').replace(/<\/?/g, '').trim().slice(0, SYMPTOM_FLAVOR_MAX).replace(/[。．.，,；;！!、\s]+$/u, '');
    const rawIcon = String(raw.icon ?? '').trim();
    const icon = SOMATIC_ICON_KEYS.includes(rawIcon) ? rawIcon : 'pain';
    if (title && desc) clean.push({ title, desc, icon });
  }
  if (!clean.length) return [];
  profile.somaticBandPool = clean;
  return clean;
}

function isKnownSymptomId(id) {
  const [type, key] = String(id || '').split(':');
  return type === 'pms' ? Boolean(PMS_TEXT[key]) : Boolean(SYMPTOM_TEXT[type]?.[key]);
}

/** 症状风味是照这副身体命名的：种族、衍生类型、有没有阴茎（扶她）任一样变了，旧名字就不算数 */
function getSymptomFlavorIdentity(chatState, name, profile) {
  const base = profile?.base || {};
  return [String(base.race || '').trim(), String(base.derivedType || '').trim(), hasSireBody(chatState, name) ? 'sword' : ''].join('|');
}

/**
 * 身份变了（转化、重新注册、长出或失去阴茎）：清掉症状风味；原本有命名的，正在生效的症状与这一轮的经前症状当作新出现，
 * 导演会照新身份重新命名、重新提一次。第一次看到（还没记身份）只记下，不清。
 */
/** 这次怀的胎儿种族（去重排序）；孕期症状照它命名，换了种族的胎就重来 */
export function getFetalRaceSet(profile) {
  const fetuses = Array.isArray(profile?.pregnant?.fetuses) ? profile.pregnant.fetuses : [];
  return [...new Set(fetuses.map((fetus) => String(fetus?.race || '').trim()).filter(Boolean))].sort();
}

const SYMPTOM_CARRYOVER_MAX = 3;

function clearPregnancySymptomFlavors(profile, { keepCarryover = false } = {}) {
  if (!profile) return false;
  const flavors = profile.symptomFlavors && typeof profile.symptomFlavors === 'object' ? profile.symptomFlavors : null;
  const pregnancyIds = flavors ? Object.keys(flavors).filter((id) => !id.startsWith('pms:')) : [];
  const namedEntries = pregnancyIds
    .map((id) => [id, String(flavors[id] || '').trim()])
    .filter(([, text]) => text);
  for (const id of pregnancyIds) delete flavors[id];
  const oldPool = Array.isArray(profile.somaticBandPool) ? profile.somaticBandPool.filter((item) => item?.title && item?.desc) : [];
  delete profile.somaticBandPool;
  const carryoverEntries = [
    ...namedEntries,
    ...oldPool.map((item, idx) => [`somatic:${idx}`, `${item.title}：${item.desc}`]),
  ];
  if (keepCarryover && carryoverEntries.length) {
    profile.symptomFlavorCarryover = Object.fromEntries(carryoverEntries.slice(0, SYMPTOM_CARRYOVER_MAX));
  } else {
    delete profile.symptomFlavorCarryover;
  }
  if (!namedEntries.length && !oldPool.length) return false;
  if (Array.isArray(profile.base?.bodyCueSnapshot?.symptomsSeen)) profile.base.bodyCueSnapshot.symptomsSeen = [];
  return true;
}

export function syncSymptomFlavorIdentity(chatState) {
  const changed = [];
  for (const [name, character] of Object.entries(chatState?.characters || {})) {
    const profile = character?.profile;
    if (!profile?.base) continue;
    let rolled = false;
    // 1. 孕期／产后分档滚动覆盖（1.6.7）：5 档（early/mid/late/over/postpartum），换档清掉旧孕期键（经前保留），留最多 3 条作新档语气参考
    const band = getSymptomStageBand(profile.base.stage);
    if (band) {
      const previousBand = profile.symptomFlavorBand;
      profile.symptomFlavorBand = band;
      if (previousBand !== undefined && previousBand !== band) {
        if (clearPregnancySymptomFlavors(profile, { keepCarryover: true })) rolled = true;
      }
    }
    // 2. 孕期症状另看胎儿：怀的是另一族的胎就清掉孕期那几项（经前照旧）；没怀孕时不动，下次怀同一族照旧沿用
    const fetalRaces = getFetalRaceSet(profile).join('、');
    if (fetalRaces) {
      const previousFetal = profile.symptomFlavorFetalRaces;
      profile.symptomFlavorFetalRaces = fetalRaces;
      if (previousFetal !== undefined && previousFetal !== fetalRaces) {
        if (clearPregnancySymptomFlavors(profile, { keepCarryover: false })) rolled = true;
      }
    }
    if (rolled) changed.push(name);
    // 3. 自身身份变了（种族、衍生、扶她）：全部清掉重来
    const identity = getSymptomFlavorIdentity(chatState, name, profile);
    const previous = profile.symptomFlavorIdentity;
    profile.symptomFlavorIdentity = identity;
    if (previous === undefined || previous === identity) continue;
    const hadFlavors = Object.values(profile.symptomFlavors || {}).some((text) => String(text || '').trim())
      || (Array.isArray(profile.somaticBandPool) && profile.somaticBandPool.length > 0);
    delete profile.symptomFlavors;
    delete profile.somaticBandPool;
    delete profile.symptomFlavorCarryover;
    if (!hadFlavors) continue;
    if (Array.isArray(profile.base.bodyCueSnapshot?.symptomsSeen)) profile.base.bodyCueSnapshot.symptomsSeen = [];
    if (profile.base.pms) delete profile.base.pms.cued;
    if (!changed.includes(name)) changed.push(name);
  }
  return changed;
}

function cleanSymptomFlavor(value) {
  return String(value ?? '').replace(/[\r\n\t]+/g, ' ').replace(/<\/?/g, '').trim().slice(0, SYMPTOM_FLAVOR_MAX)
    // 句尾标点去掉：显示时后面紧接「（原文）」
    .replace(/[。．.，,；;！!、\s]+$/u, '');
}

/** 存一句症状风味：只认合法编号（不要求还在生效：同一轮症状重掷掉了照样收）；去掉换行与闭合标签、截到上限 */
export function setSymptomFlavor(profile, id, value) {
  const symptom = String(id || '').trim();
  const text = cleanSymptomFlavor(value);
  if (!profile || !isKnownSymptomId(symptom) || !text) return false;
  profile.symptomFlavors = { ...(profile.symptomFlavors && typeof profile.symptomFlavors === 'object' ? profile.symptomFlavors : {}), [symptom]: text };
  return true;
}

/** 主导那一池的叫法：尿意／便意／泄意、食意／渴意／食意 */
export function getNeedLeadLabel(metabolism, parent) {
  const lead = metabolism?.[`${parent}Lead`];
  return POOL_LABELS[lead] || POOL_BOTH_LABELS[parent] || parent;
}

function getPoolCap(profile, pool) {
  return getMetabolismCap(profile, pool);
}

/**
 * 某一池加减（会套快积、夹在容量内），之后同步回一池。
 * accelerate=false：连锁（喝水加尿、吃饭加便、睡觉加饿渴）不套快积——快积只管随时间累积与刚降下来的回弹，
 * 否则频尿会把「喝下去的水变成尿意」也加速，刚尿干净一喝水就回到爆（1.5.4 实机第六轮）
 */
function addPoolValue(profile, pool, delta, { accelerate = true } = {}) {
  if (!delta || profile?.immune?.metabolism || isMetabolismExempt(profile, pool)) return 0;
  ensureNeedPools(profile);
  const metabolism = profile.metabolism;
  const cap = getPoolCap(profile, pool);
  const current = clampNumber(metabolism[pool], 0, cap, 0);
  const adjusted = delta > 0 && accelerate ? delta * getActiveAccelerationMultiplier(profile, pool) : delta;
  const next = clampNumber(current + adjusted, 0, cap, current);
  metabolism[pool] = next;
  syncNeedTotals(profile);
  return next - current;
}

/**
 * 八意（1.5.4）：尿、便、饿、渴、困、乳、臭、伴。bsAdjustMetabolism 加减同一种写法——分级，不给数字；
 * 幅度照那一项的容量算。
 */
export const METABOLISM_NEED_KEYS = Object.freeze(['urine', 'stool', 'food', 'thirst', 'sleep', 'milk', 'odor', 'companionship']);
export const METABOLISM_GRADE_RATIO = Object.freeze({ slight: 0.15, significant: 0.4, severe: 0.8 });
const METABOLISM_GRADE_PATTERN = /^(slight|significant|severe)_(increase|decrease)$/;

function parseMetabolismGrade(value) {
  const match = METABOLISM_GRADE_PATTERN.exec(String(value || '').trim());
  return match ? { level: match[1], ratio: METABOLISM_GRADE_RATIO[match[1]], sign: match[2] === 'increase' ? 1 : -1 } : null;
}

/**
 * 睡着时代谢慢下来（1.5.4）：bsPassedTime 是全域的，不知道谁在睡；模型替她降困（睡了）时，
 * 把最近一次推进里累积的饿、渴、尿、便、乳退回一部分——睡饱一觉（severe）退一半、小睡（significant）退四分之一，打盹不退；
 * 睡着时困意本身也不该再涨：那段时间涨的困，睡饱一觉全退、小睡退一半。
 * 只在同一轮里成立：记录放在 character.runtime，快照不带，下一轮从快照还原时自然清掉。
 * 先降困、后推进时间也认：先记着，接下来从同一刻开始的那次推进再退。一次推进 12 小时以上已经当作照常生活，不退。
 */
const SLEEP_REFUND_RATIO = Object.freeze({ severe: 0.5, significant: 0.25 });
/** 困意本身的退还：睡着就不再变困 */
const SLEEP_SELF_REFUND_RATIO = Object.freeze({ 0.5: 1, 0.25: 0.5 });
const SLEEP_REFUND_KEYS = Object.freeze(['food', 'thirst', 'urine', 'stool', 'milk', 'sleep']);

function readSleepRefundSource(profile) {
  const metabolism = profile?.metabolism || {};
  return Object.fromEntries(SLEEP_REFUND_KEYS.map((key) => [key, Number(metabolism[key]) || 0]));
}

function refundNeedGain(profile, gains, ratio) {
  if (!gains || !(ratio > 0)) return;
  for (const key of SLEEP_REFUND_KEYS) {
    const keyRatio = key === 'sleep' ? (SLEEP_SELF_REFUND_RATIO[ratio] ?? ratio) : ratio;
    const amount = Math.max(0, Number(gains[key]) || 0) * keyRatio;
    if (!amount) continue;
    if (POOL_PARENT[key]) addPoolValue(profile, key, -amount);
    else addMetabolismValue(profile, key, -amount, 0, 150);
  }
  syncNeedTotals(profile);
}

/** 推进时间后：记下这次累积了多少；有先记着的睡眠退还就套上 */
function recordNeedGainAfterPass(character, before, fromMinutes, toMinutes) {
  if (!character?.profile) return;
  const runtime = character.runtime = character.runtime || {};
  const pending = runtime.pendingSleepRefund;
  delete runtime.pendingSleepRefund;
  if ((toMinutes - fromMinutes) >= ROUTINE_SKIP_HOURS * 60) {
    delete runtime.needGain;
    return;
  }
  const after = readSleepRefundSource(character.profile);
  const gains = Object.fromEntries(SLEEP_REFUND_KEYS.map((key) => [key, Math.max(0, after[key] - before[key])]));
  if (pending && pending.at === fromMinutes) {
    refundNeedGain(character.profile, gains, pending.ratio);
    delete runtime.needGain;
    return;
  }
  runtime.needGain = { from: fromMinutes, to: toMinutes, gains };
}

/** 模型主动加的需求：照分级直接加，不再乘快积（快积只管自然累积与解除后的反弹） */
function raiseNeed(profile, key, amount) {
  if (!(amount > 0) || isMetabolismExempt(profile, key)) return 0;
  ensureNeedPools(profile);
  const metabolism = profile.metabolism;
  const cap = getMetabolismCap(profile, key);
  const current = clampNumber(metabolism[key], 0, cap, 0);
  metabolism[key] = Math.min(cap, current + amount);
  if (POOL_PARENT[key]) syncNeedTotals(profile);
  return metabolism[key] - current;
}

/** 每一项需求的容量：1.7.6 拿掉扩容后一律 150（衍生极性是正负 150） */
function getMetabolismCap(_profile, _key, _currentFlux = 0) {
  return BASE_METABOLISM_CAP;
}

function applyMetabolismCapacityLimits(profile) {
  const metabolism = profile?.metabolism || {};
  for (const key of ['sleep', 'milk', 'odor', 'companionship']) {
    metabolism[key] = isMetabolismExempt(profile, key)
      ? 0
      : clampNumber(metabolism[key], 0, getMetabolismCap(profile, key), 0);
  }
  if (hasDerivedMetabolism(profile)) {
    const flux = Number(metabolism.flux) || 0;
    const cap = getMetabolismCap(profile, 'flux', flux);
    metabolism.flux = clampNumber(flux, -cap, cap, 0);
  }
  profile.metabolism = metabolism;
  // 两池各自夹在容量内，再算回一池
  syncNeedTotals(profile);
}

function addMetabolismValue(profile, key, delta, min = 0, max = 150, { accelerate = true } = {}) {
  if (!delta || profile?.immune?.metabolism || isMetabolismExempt(profile, key)) return 0;
  const metabolism = profile.metabolism || {};
  const activeMax = max === BASE_METABOLISM_CAP ? getMetabolismCap(profile, key, Number(metabolism[key]) || 0) : max;
  const current = clampNumber(metabolism[key], min, activeMax, 0);
  const adjustedDelta = delta > 0 && accelerate ? delta * getActiveAccelerationMultiplier(profile, key) : delta;
  const next = clampNumber(current + adjustedDelta, min, activeMax, current);
  metabolism[key] = next;
  profile.metabolism = metabolism;
  return next - current;
}

/**
 * 乳意的基本速度（1.5.4 重订，照八意的「多久到满」）：负荷 1＝产后单胎，约 6 小时从 0 到满（哺乳期三四小时喂一次）。
 * 各阶段的负荷是相对产后的比例：孕早期约一周、孕晚期约两天才满（胀痛、偶尔溢出初乳），假孕约四天，产乳体质约十小时。
 */
export const MILK_HOURLY_BASE = 100 / 6;
const MILK_POSTPARTUM_BASE = 1;
/** 孕期：0.025 ＋ 0.1 × 孕程进度（孕早期约一周、足月约两天） */
const MILK_PREGNANCY_FLOOR = 0.025;
const MILK_PREGNANCY_SLOPE = 0.1;
const MILK_PSEUDO_BASE = 6 / 96;
/** 多胎乳量：要喂几个（胎数）的 0.8 次方，双胎约 1.7、三胎约 2.4 倍。看胎数不看胎量：乳量跟着吃奶的嘴，不跟胎儿大小 */
const MILK_COUNT_EXPONENT = 0.8;
/** 母体倾向：偏养母（−1）把养分存在自己身上（脂肪、胸），产后化成乳汁，乳量 1.4 倍；偏养宝（＋1）0.6 倍 */
const MILK_ALLOCATION_WEIGHT = 0.4;
/** 胸部增长倾向（荷尔蒙体质，平均 1.5）：÷1.5，最少 0.5（非人形的增长倾向是 0，动物照样产奶）、最多 2 */
const MILK_BUST_GAIN_MEAN = 1.5;
/** 产乳体质（作弊，immune.lactating）：不怀孕也产乳，约十小时满，与孕期、产后的那一份叠加 */
const MILK_CONSTITUTION_BASE = 0.6;

/** 怀着几个要喂的：着床的胎（套在宿主里的内胎跟着宿主，不另算）；伴生卵不吃奶 */
function getNursingCount(profile) {
  const stage = String(profile?.base?.stage || '');
  if (stage === '产后恢复') return Math.max(1, Math.round(clampNumber(profile?.base?.postpartumCount, 0, 99, 1)) || 1);
  return Math.max(1, getImplantedFetuses(profile).filter((fetus) => !(fetus.nestedInEmbryoId && !fetus.nestedReleased)).length);
}

/**
 * 乳意的阶段负荷（1.5.4）：孕程进度 × 胎数，产后看这次生下几个；不再经过含承载耐受的胎儿耗能。
 * 产乳体质的那一份另外叠上去。
 */
function getMilkFetalLoad(profile) {
  const stage = String(profile?.base?.stage || '');
  const constitution = profile?.immune?.lactating === true ? MILK_CONSTITUTION_BASE : 0;
  if (stage === '产后恢复') {
    // 流产、堕胎后的泌乳照怀到哪里算（越早越少）；分娩没有这个栏位，照足量
    const lossScale = clampNumber(profile?.base?.postpartumMilkScale, 0, 1, 1);
    return MILK_POSTPARTUM_BASE * getNursingCount(profile) ** MILK_COUNT_EXPONENT * lossScale + constitution;
  }
  if (stage === '假孕期') return MILK_PSEUDO_BASE + constitution;
  if (!isTruePregnancyStage(stage)) return constitution;
  const effectiveDays = clampNumber(profile?.pregnant?.effectivePregnantDays, 0, 9999, 0);
  const progress = clampNumber(effectiveDays / 280, 0, 1.5, 0);
  return (MILK_PREGNANCY_FLOOR + MILK_PREGNANCY_SLOPE * progress) * getNursingCount(profile) ** MILK_COUNT_EXPONENT + constitution;
}

/**
 * 乳意的倍率（1.5.4 与承载耐受脱钩）：阶段负荷 × 胚型泌乳量（混血加权）× 胸部增长倾向 × 母体倾向。
 * 牛娘这类高产不靠种族栏位：卡上写一怀孕胸就涨得夸张的，注册时胸部增长倾向本来就高。
 */
function getMilkGainMultiplier(profile) {
  const fetalLoad = getMilkFetalLoad(profile);
  if (fetalLoad <= 0) return 0;
  const base = profile?.base || {};
  const lactation = getMergedLactation(base.race || '', base.bloodline || null);
  const bustGain = Number.isFinite(Number(base.bustGain)) ? Number(base.bustGain) : MILK_BUST_GAIN_MEAN;
  const hormone = clampNumber(bustGain / MILK_BUST_GAIN_MEAN, 0.5, 2, 1);
  const allocation = 1 - MILK_ALLOCATION_WEIGHT * clampNumber(base.allocationBias, -1, 1, 0);
  return fetalLoad * lactation * hormone * allocation;
}

function applyRetention(reduction, retentionRate) {
  const value = Math.max(0, Number(reduction) || 0);
  if (value <= 0 || retentionRate <= 0) return value;
  return value * (1 - retentionRate);
}

// 胚前期（0～5 周）完全没有症状：孕吐、频尿都从孕早期才开始
const PREGNANCY_BLOCKAGE_STAGE_CHANCE = Object.freeze({
  假孕期: 10,
  胚前期: 0,
  孕早期: 28,
  孕中期: 22,
  孕晚期: 34,
  临产期: 42,
  逾期: 48,
  延产期: 48,
  产兆前驱: 55,
  第一产程: 60,
  第二产程: 65,
  第三产程: 35,
  产后恢复: 25,
});

const PREGNANCY_BLOCKAGE_STAGE_SEVERITY = Object.freeze({
  假孕期: 0.12,
  孕早期: 0.20,
  孕中期: 0.18,
  孕晚期: 0.26,
  临产期: 0.32,
  逾期: 0.36,
  延产期: 0.36,
  产兆前驱: 0.40,
  第一产程: 0.42,
  第二产程: 0.45,
  第三产程: 0.25,
  产后恢复: 0.22,
});

// 各阶段症状落在哪一池的权重（1.5.4 拆池）：孕早期孕吐、频尿；孕中期便秘、口渴；孕晚期起频尿最重；产后便秘、哺乳口渴。
// 每种症状只在它能落的池里挑（SYMPTOM_POOL_KEYS），这里的权重对两种症状共用
const PREGNANCY_BLOCKAGE_STAGE_WEIGHTS = Object.freeze({
  假孕期: { milk: 3, food: 3, sleep: 2, companionship: 2, odor: 1, thirst: 1 },
  孕早期: { food: 5, urine: 4, sleep: 3, thirst: 2, companionship: 2, odor: 1, milk: 1, stool: 1 },
  孕中期: { stool: 5, thirst: 3, food: 3, urine: 3, sleep: 3, companionship: 2, milk: 2, odor: 1 },
  孕晚期: { urine: 6, stool: 4, sleep: 3, milk: 3, food: 2, thirst: 2, companionship: 2, odor: 2 },
  临产期: { urine: 6, stool: 3, sleep: 3, milk: 3, odor: 2, food: 2, thirst: 2, companionship: 2 },
  逾期: { urine: 6, stool: 3, sleep: 4, milk: 3, odor: 2, food: 2, thirst: 2, companionship: 2 },
  延产期: { urine: 6, stool: 3, sleep: 4, milk: 3, odor: 2, food: 2, thirst: 2, companionship: 2 },
  产兆前驱: { urine: 6, stool: 3, sleep: 4, milk: 3, odor: 2, companionship: 2, thirst: 2, food: 1 },
  第一产程: { urine: 5, stool: 3, sleep: 4, odor: 2, milk: 2, companionship: 2, thirst: 2, food: 1 },
  第二产程: { stool: 4, urine: 3, sleep: 4, odor: 2, milk: 2, companionship: 2, thirst: 2, food: 1 },
  第三产程: { sleep: 4, odor: 3, milk: 3, companionship: 3, urine: 2, thirst: 2, stool: 1, food: 1 },
  产后恢复: { milk: 5, sleep: 4, companionship: 4, stool: 3, thirst: 3, odor: 3, urine: 2, food: 1 },
});

const PREGNANCY_BLOCKAGE_KEY_SEVERITY_MULTIPLIER = Object.freeze({
  urine: 1.35,
  stool: 1.35,
  food: 1.15,
  thirst: 1.15,
  excretion: 1.35,
  sleep: 1.15,
  milk: 1.15,
  hunger: 1.15,
  odor: 0.85,
  companionship: 1.0,
  fluxPositive: 1.25,
  fluxNegative: 1.25,
});

const PREGNANCY_BLOCKAGE_KEY_SEVERITY_CAP = Object.freeze({
  urine: 0.90,
  stool: 0.90,
  food: 0.75,
  thirst: 0.75,
  excretion: 0.90,
  sleep: 0.75,
  milk: 0.75,
  hunger: 0.75,
  odor: 0.65,
  companionship: 0.75,
  fluxPositive: 0.85,
  fluxNegative: 0.85,
});

function canHavePregnancyBlockage(profile) {
  const stage = String(profile?.base?.stage || '');
  const fetuses = Array.isArray(profile?.pregnant?.fetuses) ? profile.pregnant.fetuses : [];
  return fetuses.length > 0
    || PREGNANCY_STAGES.includes(stage)
    || stage === '假孕期'
    || stage === '产兆前驱'
    || LABOR_STAGES.includes(stage)
    || stage === '产后恢复';
}

/**
 * 每种症状能落在哪几池（1.5.4；1.8.1 起八意全抽）：快积＝频尿、腹泻、口渴、嘴馋；阻塞＝便秘、尿不干净、孕吐、喝了不解渴；
 * 怪口味、想喝怪饮、胀气自 1.7.6 起是躯体症状，不带数值。
 */
const SYMPTOM_POOL_KEYS = Object.freeze({
  blockage: Object.freeze(['stool', 'urine', 'food', 'thirst']),
  acceleration: Object.freeze(['urine', 'stool', 'thirst', 'food']),
});

/** 1.8.1 补上的两格另有权重，不跟同一池的便秘、口渴共用：腹泻全期少见、临产前后较多；喝了不解渴一直少见 */
const LATE_LOOSE_STOOL_STAGES = new Set(['临产期', '逾期', '延产期', '产兆前驱', '第一产程']);
function getOwnSymptomWeight(type, key, stage) {
  if (type === 'acceleration' && key === 'stool') return LATE_LOOSE_STOOL_STAGES.has(stage) ? 4 : 1;
  if (type === 'blockage' && key === 'thirst') return 1;
  return null;
}

export function getAvailablePregnancySymptomKeys(profile, type = 'blockage') {
  const isDerived = hasDerivedMetabolism(profile);
  const keys = [...(SYMPTOM_POOL_KEYS[type] || []), 'sleep', 'milk', 'odor', 'companionship'].filter((key) => !isMetabolismExempt(profile, key));
  if (isDerived) keys.push('fluxPositive', 'fluxNegative');
  return keys;
}

function getPregnancyBlockageChance(profile) {
  const stage = String(profile?.base?.stage || '');
  const baseChance = PREGNANCY_BLOCKAGE_STAGE_CHANCE[stage] || 0;
  if (baseChance <= 0) return 0;
  const fetalEnergyDrain = clampNumber(profile?.pregnant?.fetalEnergyDrain, 0, 9999, 0);
  const vitality = clampNumber(profile?.base?.vitality, 0, 200, 100);
  const psyStress = clampNumber(profile?.base?.psyStress, 0, 200, 100);
  const lowVitalityBonus = Math.max(0, 100 - vitality) * 0.12;
  const stressBonus = psyStress > 120 ? 8 : 0;
  return clampNumber(baseChance + (fetalEnergyDrain * 8) + lowVitalityBonus + stressBonus, 0, 85, 0);
}

function getPregnancyBlockageSeverity(profile, key) {
  const stage = String(profile?.base?.stage || '');
  const baseSeverity = PREGNANCY_BLOCKAGE_STAGE_SEVERITY[stage] || 0.10;
  const fetalEnergyDrain = clampNumber(profile?.pregnant?.fetalEnergyDrain, 0, 9999, 0);
  const vitality = clampNumber(profile?.base?.vitality, 0, 200, 100);
  const lowVitalityBonus = vitality < 80 ? 0.06 : 0;
  const multiplier = PREGNANCY_BLOCKAGE_KEY_SEVERITY_MULTIPLIER[key] || 1;
  const cap = PREGNANCY_BLOCKAGE_KEY_SEVERITY_CAP[key] || 0.75;
  return clampNumber((baseSeverity * multiplier) + (fetalEnergyDrain * 0.035) + lowVitalityBonus, 0.10, cap, 0.10);
}

function pickWeightedKey(weightMap) {
  const entries = Object.entries(weightMap)
    .map(([key, weight]) => [key, Math.max(0, Number(weight) || 0)])
    .filter(([, weight]) => weight > 0);
  const total = entries.reduce((sum, [, weight]) => sum + weight, 0);
  if (total <= 0) return null;
  let cursor = Math.random() * total;
  for (const [key, weight] of entries) {
    cursor -= weight;
    if (cursor <= 0) return key;
  }
  return entries[entries.length - 1]?.[0] || null;
}

function pickPregnancySymptomKey(profile, excludedKeys = [], type = 'blockage') {
  const excluded = new Set(Array.isArray(excludedKeys) ? excludedKeys : [excludedKeys]);
  const available = new Set(getAvailablePregnancySymptomKeys(profile, type).filter((key) => !excluded.has(key)));
  if (available.size === 0) return null;
  const stage = String(profile?.base?.stage || '');
  const weights = { ...(PREGNANCY_BLOCKAGE_STAGE_WEIGHTS[stage] || {}) };
  if (hasDerivedMetabolism(profile)) {
    const flux = Number(profile?.metabolism?.flux) || 0;
    weights.fluxPositive = (weights.fluxPositive || 1) + (flux > 0 ? 3 : 0);
    weights.fluxNegative = (weights.fluxNegative || 1) + (flux < 0 ? 3 : 0);
  }
  for (const key of Object.keys(weights)) {
    if (!available.has(key)) delete weights[key];
  }
  for (const key of available) weights[key] = getOwnSymptomWeight(type, key, stage) ?? weights[key] ?? 1;
  return pickWeightedKey(weights);
}

function pickSomaticSymptomKey(profile) {
  const band = getSymptomStageBand(profile?.base?.stage);
  const pool = SOMATIC_BAND_KEYS[band] || [];
  if (!pool.length) return null;
  return pool[Math.floor(Math.random() * pool.length)] || null;
}

function refreshPregnancySymptoms(profile, tick) {
  const pregnant = profile?.pregnant || {};
  if (tick.passedDays <= 0) return;
  if (!canHavePregnancyBlockage(profile)) {
    pregnant.blockage = null;
    pregnant.acceleration = null;
    pregnant.somatic = null;
    profile.pregnant = pregnant;
    return;
  }
  const chance = getPregnancyBlockageChance(profile);
  // 正在慢积的那一项不落阻塞、快积（1.7.6）
  const boonKeys = getBoonConflictKeys(pregnant.boons?.need?.key);
  const key = chance > 0 && Math.random() * 100 < chance ? pickPregnancySymptomKey(profile, boonKeys, 'blockage') : null;
  pregnant.blockage = key
    ? { key, severity: getPregnancyBlockageSeverity(profile, key) }
    : null;
  const acceleratedKey = chance > 0 && Math.random() * 100 < chance ? pickPregnancySymptomKey(profile, [key, ...boonKeys], 'acceleration') : null;
  pregnant.acceleration = acceleratedKey
    ? { key: acceleratedKey, severity: getPregnancyBlockageSeverity(profile, acceleratedKey) }
    : null;
  const somaticKey = chance > 0 && Math.random() * 100 < chance ? pickSomaticSymptomKey(profile) : null;
  const poolLen = Array.isArray(profile.somaticBandPool) && profile.somaticBandPool.length ? profile.somaticBandPool.length : SOMATIC_BAND_POOL_SIZE;
  pregnant.somatic = somaticKey ? { slot: Math.floor(Math.random() * poolLen), key: somaticKey } : null;
  profile.pregnant = pregnant;
}

// ---- 妊娠增益（1.7.6，数值与光环对象见 pregnancy_boons.js）----

/** 照料与陪伴的累计：每个故事日掷完就清 */
function addBoonCare(profile, kind, amount) {
  if (!(amount > 0) || !profile?.pregnant || !isBoonStage(profile)) return;
  const care = profile.pregnant.boonCare || {};
  profile.pregnant.boonCare = { ...care, [kind]: (Number(care[kind]) || 0) + amount };
}

/** 她现在能得到哪几种需求／痛感增益：抵免的需求、产乳体质的乳意不抽，感觉不到胎动时不抽耐痛 */
export function getAvailableNeedBoonKeys(profile) {
  if (!isBoonStage(profile)) return [];
  const immune = Boolean(profile?.immune?.metabolism);
  return NEED_BOON_KEYS.filter((key) => {
    if (key === 'pain') return canFeelFetalMovement(profile);
    if (immune || isMetabolismExempt(profile, key)) return false;
    if (key === 'flux') return hasDerivedMetabolism(profile);
    if (key === 'milk') return profile?.immune?.lactating !== true && getMilkGainMultiplier(profile) > 0;
    return true;
  });
}

function judgeCurrentBoonCare(profile, tick = {}) {
  const immune = Boolean(profile?.immune?.metabolism);
  const levels = immune ? [] : Object.values(getNutritionNeedLevels(profile));
  return judgeBoonCare(profile, {
    burst: levels.includes('爆'),
    strained: levels.includes('满'),
    routine: immune || Number(tick.passedHours) >= ROUTINE_SKIP_HOURS,
  });
}

/** 已经不适用的增益当场拿掉：离开妊娠期、体质或认知变了、改认别人；光环不看照料 */
function dropInvalidBoons(profile) {
  const boons = profile?.pregnant?.boons;
  if (!boons) return;
  const need = boons.need && getAvailableNeedBoonKeys(profile).includes(boons.need.key) ? boons.need : null;
  const halo = boons.halo && isBoonStage(profile) && getHaloTargets(profile).includes(boons.halo.target) ? boons.halo : null;
  if (need !== (boons.need ?? null) || halo !== (boons.halo ?? null)) profile.pregnant.boons = need || halo ? { ...(need ? { need } : {}), ...(halo ? { halo } : {}) } : null;
}

/** 每次推进时间：到期、离开妊娠期、照顾不好、不再适用的增益先结束，再记下这段时间谁陪着她 */
function settlePregnancyBoons(profile, tick) {
  const pregnant = profile?.pregnant;
  if (!pregnant) return;
  if (!isBoonStage(profile)) {
    pregnant.boons = null;
    delete pregnant.boonCare;
    return;
  }
  const now = Number(tick.nowMinutes) || 0;
  const targets = getHaloTargets(profile);
  // 光环还在的那几分钟不算下一次的陪伴，只算它结束以后
  const haloEnd = pregnant.boons?.halo ? Number(pregnant.boons.halo.until) || 0 : 0;
  dropInvalidBoons(profile);
  dropExpiredBoons(profile, now);
  if (pregnant.boons?.need && judgeCurrentBoonCare(profile, tick) === 'poor') pregnant.boons = pregnant.boons.halo ? { halo: pregnant.boons.halo } : null;
  if (profile.base?.isHere === false || pregnant.boons?.halo || !targets.length || typeof tick.presentCompanionsOf !== 'function') return;
  const present = tick.presentCompanionsOf().filter((name) => targets.includes(name));
  if (!present.length) return;
  // 跨过故事日的那次推进：前一天的份先记，过了日界的留到掷完再记
  const start = Math.max(now - Math.max(0, Number(tick.deltaMinutes) || 0), haloEnd);
  const dayEnd = tick.passedDays > 0 ? now - Math.max(0, Number(tick.nextRuntime?.dayCarryMinutes) || 0) : now;
  addBoonCompany(pregnant, present, dayEnd - start);
  tick.lateCompany = { present, minutes: now - Math.max(start, dayEnd) };
}

function addBoonCompany(pregnant, names, minutes) {
  if (!(minutes > 0)) return;
  const care = pregnant.boonCare || {};
  const company = { ...(care.company || {}) };
  for (const name of names) company[name] = (Number(company[name]) || 0) + minutes;
  pregnant.boonCare = { ...care, company };
}

/** 工具做完当场检查：不适用的拿掉；处置或疏忽造成照顾不好（撑爆、不良纪录、产前护理转差）时需求／痛感增益立刻结束，不等下一次推进 */
function revokePoorCareBoon(profile) {
  const pregnant = profile?.pregnant;
  dropInvalidBoons(profile);
  if (!pregnant?.boons?.need || !isBoonStage(profile) || judgeCurrentBoonCare(profile) !== 'poor') return;
  pregnant.boons = pregnant.boons.halo ? { halo: pregnant.boons.halo } : null;
}

/** 每个故事日掷一次：需求／痛感合抽一项（照顾得好）、光环另计（认定的对象有陪伴）。离场不掷，只清累计 */
function rollPregnancyBoons(profile, tick) {
  const pregnant = profile?.pregnant;
  if (!(tick.passedDays > 0) || !pregnant || !isBoonStage(profile)) return;
  const stage = String(profile.base?.stage || '');
  const now = Number(tick.nowMinutes) || 0;
  const boons = { ...(pregnant.boons || {}) };
  if (profile.base?.isHere !== false) {
    if (!boons.need && NEED_BOON_STAGE_CHANCE[stage] && judgeCurrentBoonCare(profile, tick) === 'good') {
      const taken = [pregnant.blockage?.key, pregnant.acceleration?.key];
      const keys = getAvailableNeedBoonKeys(profile).filter((key) => !getBoonConflictKeys(key).some((item) => taken.includes(item)));
      if (keys.length && Math.random() < NEED_BOON_STAGE_CHANCE[stage]) {
        const key = keys[Math.min(keys.length - 1, Math.floor(Math.random() * keys.length))];
        boons.need = { key, since: now, until: now + rollBoonMinutes() };
      }
    }
    if (!boons.halo && HALO_STAGE_CHANCE[stage]) {
      const company = pregnant.boonCare?.company || {};
      const window = Math.max(1440, Number(tick.deltaMinutes) || 0);
      const target = getHaloTargets(profile).find((name) => {
        const last = Number(profile.intimacy?.[name]?.lastInsertMinutes ?? NaN);
        return Number(company[name]) >= HALO_COMPANY_MINUTES || now - last <= window;
      });
      if (target && Math.random() < HALO_STAGE_CHANCE[stage]) boons.halo = { since: now, until: now + rollBoonMinutes(), target };
    }
  }
  delete pregnant.boonCare;
  pregnant.boons = boons.need || boons.halo ? boons : null;
  if (!boons.halo && tick.lateCompany) addBoonCompany(pregnant, tick.lateCompany.present, tick.lateCompany.minutes);
}

/** 调试页手动设定：slot 是 need／halo；key 空字串＝清除。撞到同一项的阻塞、快积一起拿掉。回传有没有套用 */
export function setPregnancyBoon(profile, slot, key, now = 0) {
  const pregnant = profile?.pregnant;
  if (!pregnant || !['need', 'halo'].includes(slot)) return false;
  const boons = { ...(pregnant.boons || {}) };
  delete boons[slot];
  if (key) {
    const span = { since: now, until: now + rollBoonMinutes() };
    if (slot === 'halo') {
      const [target] = isBoonStage(profile) ? getHaloTargets(profile) : [];
      if (!target) return false;
      boons.halo = { ...span, target };
    } else {
      if (!getAvailableNeedBoonKeys(profile).includes(key)) return false;
      boons.need = { key, ...span };
      for (const type of ['blockage', 'acceleration']) if (getBoonConflictKeys(key).includes(pregnant[type]?.key)) pregnant[type] = null;
    }
    // 只清这一格自己的累计：需求看照料分，光环看陪伴
    const { good, bad, company } = pregnant.boonCare || {};
    const rest = slot === 'halo' ? { ...(good ? { good } : {}), ...(bad ? { bad } : {}) } : { ...(company ? { company } : {}) };
    if (Object.keys(rest).length) pregnant.boonCare = rest;
    else delete pregnant.boonCare;
  }
  pregnant.boons = boons.need || boons.halo ? boons : null;
  return true;
}

function getActiveBlockageRetention(profile, key, currentFlux = 0) {
  // 经前腹胀（1.6.7）：排便轻度不顺；孕期没有阻塞时才看它（经前与孕期不会同时）
  const pmsRetention = key === 'stool' && hasPms(profile, 'bloating') && !isMetabolismExempt(profile, key) ? PMS_BLOATING_RETENTION : 0;
  const blockage = profile?.pregnant?.blockage;
  if (!blockage || typeof blockage !== 'object') return pmsRetention;
  const blockageKey = normalizeSymptomKey('blockage', String(blockage.key || '').trim());
  if (!blockageKey) return 0;
  if (blockageKey === 'fluxPositive') {
    return hasDerivedMetabolism(profile) && currentFlux > 0 ? clampNumber(blockage.severity, 0, PREGNANCY_BLOCKAGE_KEY_SEVERITY_CAP.fluxPositive, 0) : 0;
  }
  if (blockageKey === 'fluxNegative') {
    return hasDerivedMetabolism(profile) && currentFlux < 0 ? clampNumber(blockage.severity, 0, PREGNANCY_BLOCKAGE_KEY_SEVERITY_CAP.fluxNegative, 0) : 0;
  }
  if (blockageKey !== key || isMetabolismExempt(profile, key)) return 0;
  return clampNumber(blockage.severity, 0, PREGNANCY_BLOCKAGE_KEY_SEVERITY_CAP[key] || 0.75, 0);
}

function getActiveAccelerationMultiplier(profile, key, currentFlux = 0) {
  const [pmsKey, pmsBoost] = PMS_ACCELERATION[key] || [];
  if (pmsKey && hasPms(profile, pmsKey) && !isMetabolismExempt(profile, key)) return 1 + pmsBoost;
  const acceleration = profile?.pregnant?.acceleration;
  if (!acceleration || typeof acceleration !== 'object') return 1;
  const accelerationKey = normalizeSymptomKey('acceleration', String(acceleration.key || '').trim());
  const isMatch = accelerationKey === key
    || (key === 'flux' && currentFlux > 0 && accelerationKey === 'fluxPositive')
    || (key === 'flux' && currentFlux < 0 && accelerationKey === 'fluxNegative');
  if (!isMatch || isMetabolismExempt(profile, key)) return 1;
  const cap = PREGNANCY_BLOCKAGE_KEY_SEVERITY_CAP[accelerationKey] || 0.75;
  return 1 + clampNumber(acceleration.severity, 0, cap, 0);
}

function applyMilkGain(profile, rawAmount) {
  const multiplier = getMilkGainMultiplier(profile);
  if (multiplier <= 0 || rawAmount <= 0) return 0;
  return addMetabolismValue(profile, 'milk', rawAmount * multiplier, 0, 150);
}

function applyCycleBreastNeedGain(profile, hours) {
  const stage = String(profile?.base?.stage || '');
  const hourlyRate = stage === '黄体期' ? 0.15 : stage === '月经期' ? 0.10 : 0;
  if (hourlyRate <= 0) return 0;
  const pms = hasPms(profile, 'breast') ? PMS_BREAST_MULTIPLIER : 1;
  return addMetabolismValue(profile, 'milk', hourlyRate * hours * pms, 0, 150);
}

/**
 * 八意随时间累积（1.5.4）：每小时加多少，照「从零到满（100）要多久」定——
 * 尿 8 小时、渴 12 小时、饿 16 小时、便 1.5 天、困 18 小时、臭 4 天、伴 7 天；乳意照周期与泌乳另算。
 * 怀孕另有额外的负担（applyHourlyPregnancyMetabolism），快积症状照样加速。
 */
export const HOURLY_NEED_RATE = Object.freeze({
  urine: 100 / 8,
  thirst: 100 / 12,
  food: 100 / 16,
  stool: 100 / 36,
  sleep: 100 / 18,
  odor: 100 / 96,
  companionship: 100 / 168,
});
/** 一次推进这么久以上，没写到的时段当作照常生活：吃喝拉撒睡都有处理，需求最多停在「中」 */
export const ROUTINE_SKIP_HOURS = 12;
const ROUTINE_NEED_RATIO = 60 / 150;
/**
 * 照常生活里每一项多久处理一次（人类）：尿 4 小时、渴 3 小时、饿 5 小时、便一天、醒着 16 小时、洗澡一天、见人三天。
 * 种族步调慢的，间隔照比例拉长（冷血四五天才吃一次）。
 */
export const ROUTINE_INTERVAL_HOURS = Object.freeze({ urine: 4, thirst: 3, food: 5, stool: 24, sleep: 16, odor: 24, companionship: 72 });
/**
 * 衍生种族的极性需求（1.5.4）：flux 是一种平衡，没解放就沿着目前的方向（正往更正、负往更负，0 时往正）慢慢偏，
 * 步调 1 约两天到 100；心理压力与快积照样加速。照常生活里约一天解放一次。
 * 1.8.1 起乘衍生类型自己的步调（getDerivedFluxPace），累积得快就解放得勤；不看原种族的代谢型。
 */
export const HOURLY_FLUX_RATE = 100 / 48;
const ROUTINE_FLUX_INTERVAL_HOURS = 24;
const ROUTINE_MILK_INTERVAL_HOURS = 3;

function getFluxStressMultiplier(profile) {
  return clampNumber(1 + ((clampNumber(profile?.base?.psyStress, 0, 200, 100) - 100) / 200), 0.5, 1.5, 1.0);
}

/** 衍生类型的极性步调（1.8.1），见 DERIVED_TYPE_FLUX_PROFILES；没有收录回 1 */
export function getDerivedFluxPace(profile) {
  const pace = Number(getDerivedTypeFluxProfile(profile?.base?.derivedType)?.fluxPace);
  return pace > 0 ? pace : 1;
}

/** factor 没给时（敲胎盘等一次性的增量）照当下有没有血脉排斥 */
function driftDerivedFlux(profile, amount, factor = getRejectionFluxFactor(profile?.pregnant?.rejectionCrisis)) {
  if (!(amount > 0) || !hasDerivedMetabolism(profile)) return;
  const metabolism = profile.metabolism || {};
  const direction = getDerivedFluxDirection(metabolism.flux, 1);
  const acceleration = getActiveAccelerationMultiplier(profile, 'flux', Number(metabolism.flux) || direction);
  const fluxCap = getMetabolismCap(profile, 'flux', Number(metabolism.flux) || direction);
  metabolism.flux = clampNumber((Number(metabolism.flux) || 0) + (amount * getFluxStressMultiplier(profile) * direction * acceleration * factor), -fluxCap, fluxCap, metabolism.flux || 0);
  profile.metabolism = metabolism;
}

/**
 * 照常生活（1.5.4）：八意（乳意除外，泌乳另有规则）换成「上次处理之后又过了多久」——
 * 跳过的总时数除以各自的处理间隔，余数乘上累积速度。跳不同长度落点就不同，不会六项都整整齐齐停在同一格；
 * 同样的跳跃得到同样的结果（不用乱数）。最后仍压在「中」以下。
 */
function settleRoutineNeeds(profile, hours, tick = {}, { accrued = true } = {}) {
  if (profile?.immune?.metabolism || !profile?.metabolism) return;
  ensureNeedPools(profile);
  const metabolism = profile.metabolism;
  const pace = getNeedPace(profile);
  const total = Math.max(0, Number(hours) || 0);
  // 需求倍率跟种族步调一样，积得快就处理得勤；慢积只让「上次处理之后」那一段积得慢，处理间隔不变。
  // 回传那一段折算成几小时的累积；倍率是 0（冻结）时回 null，留着原来的数值
  const sinceLast = (key, interval) => getRoutineTailHours(tick.needClock, key, total, interval);
  for (const [key, rate] of Object.entries(HOURLY_NEED_RATE)) {
    // 忍着的需求（1.6.2）她一直在撑，不算照常生活
    if (isMetabolismExempt(profile, key) || isNeedHeld(profile, key)) continue;
    const speed = pace[key] || 1;
    const interval = ROUTINE_INTERVAL_HOURS[key] / speed;
    const since = sinceLast(key, interval);
    if (since === null) continue;
    const ceiling = getMetabolismCap(profile, key) * ROUTINE_NEED_RATIO;
    metabolism[key] = Math.round(Math.min(ceiling, rate * speed * since) * 100) / 100;
  }
  // 乳意（1.5.4）：会产奶时照常生活约三小时挤或喂一次；不产奶的不动（周期胀痛另算）
  if (canProduceMilk(profile) && !isMetabolismExempt(profile, 'milk') && !isNeedHeld(profile, 'milk')) {
    const milkRate = MILK_HOURLY_BASE * getMilkGainMultiplier(profile);
    if (milkRate > 0) {
      const ceiling = getMetabolismCap(profile, 'milk') * ROUTINE_NEED_RATIO;
      const since = sinceLast('milk', ROUTINE_MILK_INTERVAL_HOURS);
      if (since !== null) metabolism.milk = Math.round(Math.min(ceiling, milkRate * since) * 100) / 100;
    }
  }
  if (hasDerivedMetabolism(profile) && !isNeedHeld(profile, 'flux')) {
    // 极性需求同样换成「上次解放后又过了多久」，方向不变。
    // 跳过的时间还不到一次解放的间隔（1.8.1）：没解放过，只累积；长周期的衍生才不会每跳一晚就归零
    const pace = getDerivedFluxPace(profile);
    const interval = ROUTINE_FLUX_INTERVAL_HOURS / pace;
    if (getFluxPacedHours(tick.needClock, total) < interval) {
      if (!accrued) driftDerivedFlux(profile, HOURLY_FLUX_RATE * pace * total, getNeedRate(tick.needClock, 'flux', 0, total));
      if (tick.selfCare !== false) applyFluxSelfCare(profile);
      syncNeedTotals(profile);
      return;
    }
    const flux = Number(metabolism.flux) || 0;
    const direction = getDerivedFluxDirection(flux, 1);
    const fluxCap = getMetabolismCap(profile, 'flux', flux || direction);
    const since = sinceLast('flux', interval);
    if (since !== null) metabolism.flux = Math.round(direction * Math.min(fluxCap * ROUTINE_NEED_RATIO, HOURLY_FLUX_RATE * pace * since) * 100) / 100;
  }
  syncNeedTotals(profile);
}

/** 到期的变速状态拿掉并告诉主线；妊娠中连带更新有效孕速。回传有没有拿掉 */
function noteExpiredSpeedStates(profile, name, now) {
  const expired = expireSpeedStates(profile, now);
  if (!expired.length) return false;
  if (profile.bio) profile.bio.gestationEffectiveSpeed = getGestationEffectiveSpeed(profile);
  noteNarrativeEvent(profile, `${name}身上的「${expired.map((item) => item.name).join('」「')}」结束了，身体的步调恢复原样`);
  return true;
}

// ---- 需求的倍率时钟（1.7.6）：需求只在跨过整点时累积，这里记住每一分钟当时的倍率 ----

/**
 * 把这次推进拆成倍率固定的小段：需求倍率（speed）与妊娠增益（boons，各项另乘）。
 * 上次不满一小时的零头带着当时的倍率（profile.needRateCarry），所以 30＋30 分钟与一次 60 分钟结果相同，
 * 增益在零头里到期、状态在零头里解除也不会丢。window 是这次真的结算的整点区间。
 */
function beginNeedClock(profile, tick, before, spans) {
  const end = Number(tick.nowMinutes) || 0;
  const start = end - Math.max(0, Number(tick.deltaMinutes) || 0);
  const leftover = Math.max(0, Number(tick.nextRuntime?.hourCarryMinutes) || 0);
  const hours = Math.max(0, Number(tick.passedHours) || 0);
  const to = end - leftover;
  const from = to - hours * 60;
  const pastMinutes = Math.max(0, hours > 0 ? start - from : leftover - (end - start));
  const carry = profile.needRateCarry;
  const pieces = [];
  if (pastMinutes > 1e-6) {
    const valid = carry && Math.abs(Number(carry.minutes) - pastMinutes) < 0.01;
    pieces.push({ from: start - pastMinutes, to: start, speed: valid ? Number(carry.speed) : 1, boons: (valid && carry.boons) || {} });
  }
  const { boon } = before;
  // 极性另有两段（1.8.1）：血脉排斥期间加快；这次推进里转化落地之前的不算（落地时已给初生极性）
  const crisis = profile.pregnant?.rejectionCrisis;
  const crisisUntil = crisis ? start + Math.max(0, Number(crisis.remainingHours) || 0) * 60 : start;
  const crisisFactor = getRejectionFluxFactor(crisis);
  const landedAt = Number.isFinite(tick.derivedLandedAt) ? tick.derivedLandedAt : null;
  if (landedAt !== null) for (const piece of pieces) piece.boons = { ...piece.boons, flux: 0 };
  const changedAt = Number.isFinite(tick.speedChangedAt) ? tick.speedChangedAt : end;
  const speedAfter = getNeedSpeed(profile);
  const cuts = [start, end, changedAt, crisisUntil, ...(landedAt === null ? [] : [landedAt]), ...(boon ? [Number(boon.since), Number(boon.until), ...spans.flatMap((span) => [span.fromMinute, span.toMinute])] : [])]
    .filter((minute) => minute >= start && minute <= end).sort((a, b) => a - b);
  for (let index = 1; index < cuts.length; index += 1) {
    if (cuts[index] - cuts[index - 1] <= 1e-9) continue;
    const middle = (cuts[index] + cuts[index - 1]) / 2;
    const active = boon && middle >= Number(boon.since) && middle < Number(boon.until)
      && spans.some((span) => middle >= span.fromMinute && middle < span.toMinute && BOON_STAGES.includes(span.stage));
    const boons = active ? { [boon.key]: BOON_NEED_FACTOR } : {};
    if (landedAt !== null && middle < landedAt) boons.flux = 0;
    else if (middle < crisisUntil && crisisFactor !== 1) boons.flux = (boons.flux ?? 1) * crisisFactor;
    pieces.push({ from: cuts[index - 1], to: cuts[index], speed: middle < changedAt ? before.speed : speedAfter, boons });
  }
  tick.needClock = { from, to, pieces };
  // 剩下的零头留给下一次
  delete profile.needRateCarry;
  const restFrom = end - leftover;
  if (leftover > 1e-6) {
    const speed = integrateNeedRate(tick.needClock, 'food', restFrom, end) / leftover;
    const boons = {};
    for (const key of SLOW_NEED_KEYS) {
      const plain = NEED_SPEED_KEYS.includes(key) ? speed * leftover : leftover;
      const ratio = plain > 0 ? integrateNeedRate(tick.needClock, key, restFrom, end) / plain : 1;
      if (Math.abs(ratio - 1) > 1e-9) boons[key] = ratio;
    }
    if (Math.abs(speed - 1) > 1e-9 || Object.keys(boons).length) profile.needRateCarry = { minutes: leftover, speed, boons };
  }
}

/** 这一小段里 key 的倍率 */
function pieceRate(piece, key) {
  return (NEED_SPEED_KEYS.includes(key) ? piece.speed : 1) * (piece.boons[key] ?? 1);
}

/** from～to 之间倍率对时间的积分（分钟） */
function integrateNeedRate(clock, key, from, to) {
  let total = 0;
  for (const piece of clock.pieces) total += Math.max(0, Math.min(to, piece.to) - Math.max(from, piece.from)) * pieceRate(piece, key);
  return total;
}

/** 结算区间里第 fromHour～toHour 小时的平均倍率 */
function getNeedRate(clock, key, fromHour, toHour) {
  if (!clock || !(toHour > fromHour)) return 1;
  return integrateNeedRate(clock, key, clock.from + fromHour * 60, clock.from + toHour * 60) / ((toHour - fromHour) * 60);
}

/** 这次推进对极性来说过了几小时（乘需求变速）；转化落地之前的不算 */
function getFluxPacedHours(clock, total) {
  if (!clock) return total;
  return clock.pieces.reduce((sum, piece) => (piece.boons.flux === 0 ? sum
    : sum + Math.max(0, Math.min(clock.to, piece.to) - Math.max(clock.from, piece.from)) * piece.speed), 0) / 60;
}

/** 照常生活：离上次处理的那一段，折算成几小时的累积。没有时钟就照原速 */
function getRoutineTailHours(clock, key, total, interval) {
  if (!clock) return total % interval;
  const speeded = NEED_SPEED_KEYS.includes(key);
  const pieces = clock.pieces
    .map((piece) => ({ minutes: Math.min(clock.to, piece.to) - Math.max(clock.from, piece.from), speed: speeded ? piece.speed : 1, rate: pieceRate(piece, key) }))
    .filter((piece) => piece.minutes > 0);
  const paced = pieces.reduce((sum, piece) => sum + piece.minutes * piece.speed, 0) / 60;
  if (!(paced > 0)) return null;
  let left = paced % interval;
  let result = 0;
  for (const piece of pieces.reverse()) {
    if (left <= 0) break;
    if (!(piece.speed > 0)) continue;
    const used = Math.min(left, piece.minutes * piece.speed / 60);
    result += used * (piece.rate / piece.speed);
    left -= used;
  }
  return result;
}

/** 吃、喝、尿、便乘体型系数；困只看代谢型 */
const SIZE_PACED_NEEDS = Object.freeze(new Set(['food', 'thirst', 'urine', 'stool']));

/**
 * 这个角色每一项需求的步调（1.5.4）：种族代谢型（混血按血统加权、水栖渴慢）× 体型系数（只乘吃喝尿便）。
 * 臭意、伴意不看种族，回传 1。
 */
export function getNeedPace(profile) {
  const base = profile?.base || {};
  const pace = getMergedMetabolismPace(base.race || '', base.bloodline || null, null, null, base);
  const resolved = resolveBodySize({ race: base.race, bloodline: base.bloodline, bodySize: base.bodySize });
  const sizeFactor = resolved.kind === 'fixed' ? getBodySizePaceFactor(resolved.size) : 1;
  const result = { type: pace.type, sizeFactor };
  for (const key of Object.keys(HOURLY_NEED_RATE)) {
    result[key] = (Number(pace[key]) || 1) * (SIZE_PACED_NEEDS.has(key) ? sizeFactor : 1);
  }
  return result;
}

/**
 * 某段时间的自然累积（八意、乳意、周期胀痛、衍生极性）；hours 可以是 1（逐小时）或整段。
 * 每一项＝基本速度 × 种族与体型步调（getNeedPace）× 需求倍率 × 妊娠增益（后两个来自倍率时钟，1.7.6）；快积在加进去时再乘。
 * from／to 是这一段的起讫分钟，增益途中到期时照比例算。
 */
function accrueNeeds(profile, hours, clock, fromHour = 0) {
  const factor = (key) => getNeedRate(clock, key, fromHour, fromHour + hours);
  applyCycleBreastNeedGain(profile, hours * factor('milk'));
  applyMilkGain(profile, MILK_HOURLY_BASE * hours * factor('milk'));
  const pace = getNeedPace(profile);
  for (const [key, rate] of Object.entries(HOURLY_NEED_RATE)) {
    const amount = rate * hours * (pace[key] ?? 1) * factor(key);
    if (POOL_PARENT[key]) addPoolValue(profile, key, amount);
    else addMetabolismValue(profile, key, amount, 0, 150);
  }
  driftDerivedFlux(profile, HOURLY_FLUX_RATE * getDerivedFluxPace(profile) * hours, factor('flux'));
}

/**
 * 时间推进时的需求（1.6.2 叙事导演）：
 * - 有镜头外自理（描写密度不是「沉浸」）或有需求忍着时，逐小时累积，每小时结束看要不要自理、忍着的有没有撑到极限；
 * - 否则照旧整段一次累积。
 * 一次推进 12 小时以上仍照「照常生活」结算，忍着的需求不在其内（她一直在撑）。
 */
function applyPassiveMetabolism(profile, tick) {
  if (profile?.immune?.metabolism) return;
  const hours = Math.max(0, tick.passedHours);
  const holding = hasHeldNeeds(profile);
  const now = Number(tick.nowMinutes) || 0;
  // 忍着的需求撑到极限照确切的分钟算：不到一小时的推进、以及整点之间的零头也要看（实测：差 3 分钟没触发）
  if (hours <= 0) {
    if (holding) applyHoldingStep(profile, now, tick.characterName || '她');
    return;
  }
  const selfCare = tick.selfCare !== false;
  const stepwise = (selfCare && hours < ROUTINE_SKIP_HOURS) || holding;
  const startMinute = now - (Number(tick.deltaMinutes) || hours * 60);
  if (!stepwise) {
    accrueNeeds(profile, hours, tick.needClock);
    if (hours >= ROUTINE_SKIP_HOURS) settleRoutineNeeds(profile, hours, tick);
    return;
  }
  const steps = Math.min(hours, MAX_NEED_STEPS);
  for (let step = 1; step <= steps; step += 1) {
    accrueNeeds(profile, step === steps ? hours - steps + 1 : 1, tick.needClock, step - 1);
    const minute = Math.min(now, startMinute + step * 60);
    if (selfCare && hours < ROUTINE_SKIP_HOURS) applySelfCareStep(profile);
    if (holding) applyHoldingStep(profile, minute, tick.characterName || '她');
  }
  if (holding && hasHeldNeeds(profile)) applyHoldingStep(profile, now, tick.characterName || '她');
  if (hours >= ROUTINE_SKIP_HOURS) settleRoutineNeeds(profile, hours, tick);
}

// ---- 叙事导演（1.6.2）：镜头外自理、忍着、撑到极限 ----

/** 自理档位：镜头外到哪一级就自己处理掉（勤快、一般、拖延、忍耐） */
export const SELF_CARE_LEVELS = Object.freeze({
  diligent: Object.freeze({ label: '勤快', threshold: '中' }),
  normal: Object.freeze({ label: '一般', threshold: '高' }),
  lax: Object.freeze({ label: '拖延', threshold: '满' }),
  enduring: Object.freeze({ label: '忍耐', threshold: '爆' }),
});
export const DEFAULT_SELF_CARE_LEVEL = 'normal';
const NEED_LEVEL_ORDER = Object.freeze(['无', '低', '中', '高', '满', '爆']);
/** 镜头外自理的需求：一趟厕所尿便一起解、一顿饭吃喝一起解；衍生极性另算 */
const SELF_CARE_GROUPS = Object.freeze([Object.freeze(['urine', 'stool']), Object.freeze(['food', 'thirst'])]);
/** 可以标「忍着」的需求：八意与衍生极性 */
export const HOLDABLE_NEEDS = Object.freeze(['urine', 'stool', 'food', 'thirst', 'sleep', 'milk', 'odor', 'companionship', 'flux']);
/** 没指定哪几项时，忍着的是吃喝拉撒 */
const DEFAULT_HELD_NEEDS = Object.freeze(['urine', 'stool', 'food', 'thirst']);
/** 撑到爆以后还撑得了多久（小时，人类、未孕）；臭、伴没有极限事件 */
const HOLD_BASE_HOURS = Object.freeze({ urine: 1, stool: 3, sleep: 4, food: 12, thirst: 12, milk: 3, flux: 6 });
const MIN_HOLD_MINUTES = 15;
/** 撑不住之后需求已经解掉的几项（饥渴除外：头晕虚弱不会解饿解渴） */
const BREAK_RELEASES_HOLD = new Set(['urine', 'stool', 'sleep', 'milk', 'flux']);
/** 衍生极性解放到这个量（预设的一次解放）以上才算处理了、放开忍着；少于它是偷偷泄一点 */
const FLUX_HOLD_RELEASE_AMOUNT = 40;
/** 忍耐的人习惯撑，撑得比较久 */
const ENDURING_HOLD_FACTOR = 1.5;
/** 逐小时推进的上限：忍着时一次跳很久也只逐小时算一个月 */
const MAX_NEED_STEPS = 24 * 30;

export function getSelfCareLevel(profile) {
  const key = String(profile?.base?.selfCareLevel || '');
  return Object.hasOwn(SELF_CARE_LEVELS, key) ? key : DEFAULT_SELF_CARE_LEVEL;
}

function levelAtLeast(level, threshold) {
  return NEED_LEVEL_ORDER.indexOf(level) >= NEED_LEVEL_ORDER.indexOf(threshold);
}

function getHolding(profile) {
  const holding = profile?.metabolism?.holding;
  return holding && typeof holding === 'object' && !Array.isArray(holding) ? holding : {};
}

function hasHeldNeeds(profile) {
  return Object.keys(getHolding(profile)).some((key) => HOLDABLE_NEEDS.includes(key) && !isMetabolismExempt(profile, key));
}

export function isNeedHeld(profile, key) {
  return Boolean(getHolding(profile)[key]) && !isMetabolismExempt(profile, key);
}

/** 某一项需求现在的分级（两池各看各的；衍生极性看绝对值） */
function getNeedLevel(profile, key) {
  const metabolism = profile?.metabolism || {};
  if (key === 'flux') {
    const flux = Number(metabolism.flux) || 0;
    return getDerivedFluxLevel(flux, getMetabolismCap(profile, 'flux', flux));
  }
  const cap = POOL_PARENT[key] ? getPoolCap(profile, key) : getMetabolismCap(profile, key);
  return getMetabolismLevel(Number(metabolism[key]) || 0, cap);
}

/** 镜头外自理一次：到了档位门槛的那一组整组解掉（走解除的共用流程：连锁、阻塞、回弹、照料分照算） */
function applySelfCareStep(profile) {
  const threshold = SELF_CARE_LEVELS[getSelfCareLevel(profile)].threshold;
  const metabolism = profile.metabolism || (profile.metabolism = {});
  let handled = 0;
  for (const group of SELF_CARE_GROUPS) {
    const free = group.filter((key) => !isMetabolismExempt(profile, key) && !isNeedHeld(profile, key));
    if (!free.some((key) => levelAtLeast(getNeedLevel(profile, key), threshold))) continue;
    // 忍耐的人撑到爆才去：进了爆先照规矩扣一次，再去处理
    if (threshold === '爆') syncNutritionBurst(profile);
    const reductions = Object.fromEntries(free.map((key) => [key, METABOLISM_GRADE_RATIO.severe * getPoolCap(profile, key)]));
    const levelsBefore = getNutritionNeedLevels(profile);
    relieveNeeds(profile, reductions);
    applyNutritionReliefGain(profile, levelsBefore);
    handled += 1;
  }
  if (handled) metabolism.selfCareCount = (Number(metabolism.selfCareCount) || 0) + handled;
  applyFluxSelfCare(profile);
}

/** 镜头外到了自理档位就自己解放一次极性 */
function applyFluxSelfCare(profile) {
  if (!hasDerivedMetabolism(profile) || isMetabolismExempt(profile, 'flux') || isNeedHeld(profile, 'flux')) return;
  if (!levelAtLeast(getNeedLevel(profile, 'flux'), SELF_CARE_LEVELS[getSelfCareLevel(profile)].threshold)) return;
  releaseFluxQuietly(profile, 40);
  profile.metabolism.selfCareCount = (Number(profile.metabolism.selfCareCount) || 0) + 1;
}

/** 镜头外的极性解放：照阻塞打折，不越过 0（不翻转），不写通知 */
function releaseFluxQuietly(profile, amount) {
  const metabolism = profile.metabolism || {};
  const flux = Number(metabolism.flux) || 0;
  if (!flux) return;
  const retention = getActiveBlockageRetention(profile, flux > 0 ? 'fluxPositive' : 'fluxNegative', flux);
  const power = applyRetention(amount, retention);
  metabolism.flux = Math.sign(flux) * Math.max(0, Math.abs(flux) - power);
}

/** 用角色种子抽 0～1（同样的输入同样的结果：推进怎么切都一样） */
function seededUnit(profile, ...parts) {
  const text = JSON.stringify([profile?.base?.spermPool?.seed ?? profile?.base?.name ?? '', ...parts]);
  let hash = 2166136261;
  for (let i = 0; i < text.length; i += 1) hash = Math.imul(hash ^ text.charCodeAt(i), 16777619);
  hash ^= hash >>> 16;
  hash = Math.imul(hash, 0x7feb352d);
  hash ^= hash >>> 15;
  hash = Math.imul(hash, 0x846ca68b);
  hash ^= hash >>> 16;
  return ((hash >>> 0) + 0.5) / 4294967296;
}

/**
 * 撑到爆以后还撑得了多少分钟（1.6.2）：基准 × 个体（种族步调、活力、忍耐）× 妊娠（统一系数）× 症状 × 抖动，最少 15 分钟。
 * 宫脱（II 度起每级少一成）是撑尿的系数：压力性尿失禁＝撑不住，不是膀胱变小。
 */
export function getHoldMinutes(profile, key, atMinute = 0) {
  const baseHours = HOLD_BASE_HOURS[key];
  if (!baseHours) return Infinity;
  const pace = getNeedPace(profile);
  const vitality = 0.7 + (clampNumber(profile?.base?.vitalityLevel, 1, 7, 4) - 1) * 0.1;
  let factor = vitality / (key === 'flux' ? getFluxStressMultiplier(profile) : (pace[key] || 1));
  if (getSelfCareLevel(profile) === 'enduring') factor *= ENDURING_HOLD_FACTOR;
  factor *= getPregnancyHoldFactor(profile);
  if (key === 'urine') factor *= getProlapseUrineFactor(profile);
  const flux = Number(profile?.metabolism?.flux) || 0;
  factor /= getActiveAccelerationMultiplier(profile, key, flux);
  if (key === 'stool') factor *= (1 + getActiveBlockageRetention(profile, 'stool')) * getAnalHoldFactor(profile);
  const jitter = 0.8 + 0.4 * seededUnit(profile, 'hold', key, Math.round(Number(atMinute) || 0));
  return Math.max(MIN_HOLD_MINUTES, baseHours * 60 * factor * jitter);
}

/** 忍着的需求撑到爆：记下进爆的时刻，撑满时限就发生系统事件；降到爆以下就重新计时 */
function applyHoldingStep(profile, minute, female) {
  const holding = getHolding(profile);
  for (const [key, entry] of Object.entries(holding)) {
    if (!entry || typeof entry !== 'object' || !HOLDABLE_NEEDS.includes(key) || isMetabolismExempt(profile, key)) continue;
    if (key === 'flux' && !hasDerivedMetabolism(profile)) continue;
    if (getNeedLevel(profile, key) !== '爆') {
      delete entry.burstAt;
      delete entry.breakAt;
      continue;
    }
    if (!Number.isFinite(Number(entry.burstAt))) {
      entry.burstAt = minute;
      const limit = getHoldMinutes(profile, key, minute);
      if (Number.isFinite(limit)) entry.breakAt = Math.round(minute + limit);
      continue;
    }
    if (!Number.isFinite(Number(entry.breakAt)) || minute < Number(entry.breakAt)) continue;
    applyHoldingBreak(profile, key, female);
    // 撑不住就是没忍住：失禁、睡着、溢奶、暴走都已经把那一项解掉了，忍着跟着放开（实测：追踪模型看到失禁仍续标忍着、再加尿意）
    if (BREAK_RELEASES_HOLD.has(key)) {
      delete holding[key];
      continue;
    }
    // 饥渴撑不住只是头晕，需求还在：仍停在爆就从现在重新计时；降下来了就等下次再进爆
    if (getNeedLevel(profile, key) === '爆') {
      entry.burstAt = minute;
      const next = getHoldMinutes(profile, key, minute);
      if (Number.isFinite(next)) entry.breakAt = Math.round(minute + next);
      else delete entry.breakAt;
    } else {
      delete entry.burstAt;
      delete entry.breakAt;
    }
  }
  if (profile?.metabolism?.holding && !Object.keys(holding).length) delete profile.metabolism.holding;
}

function raisePsyStress(profile, amount) {
  const base = profile.base || {};
  const cap = Math.max(1, getPsyStressInitByLevel(base.psyStressLevel) * 2);
  base.psyStress = clampNumber((Number(base.psyStress) || 0) + amount, 0, cap, base.psyStress || 0);
}

/** 肛裂或脱肛时，剧情里排一次便加的情压（1.8.1） */
const STOOL_PAIN_STRESS = 3;

/** 撑不住的系统事件：写成不由自主的身体反应（主模型不必替谁决定什么） */
function applyHoldingBreak(profile, key, female) {
  const metabolism = profile.metabolism || {};
  const cap = (pool) => (POOL_PARENT[pool] ? getPoolCap(profile, pool) : getMetabolismCap(profile, pool));
  let message = '';
  if (key === 'urine') {
    relieveNeeds(profile, { urine: METABOLISM_GRADE_RATIO.severe * cap('urine') });
    applyOdorGain(profile, 20, { accelerate: false });
    message = `${female}憋不住，尿了出来`;
  } else if (key === 'stool') {
    relieveNeeds(profile, { stool: METABOLISM_GRADE_RATIO.severe * cap('stool') });
    applyOdorGain(profile, 40, { accelerate: false });
    message = `${female}憋不住，失禁弄脏了身下`;
  } else if (key === 'sleep') {
    relieveNeeds(profile, { sleep: 0.5 * cap('sleep') });
    message = `${female}撑不住，睡着了`;
  } else if (key === 'food' || key === 'thirst') {
    raisePsyStress(profile, 10);
    message = key === 'food' ? `${female}饿得头晕眼花、手脚发软` : `${female}渴得嘴唇干裂、一阵阵发晕`;
  } else if (key === 'milk') {
    relieveNeeds(profile, { milk: 0.5 * cap('milk') });
    applyOdorGain(profile, 10, { accelerate: false });
    message = `${female}的乳房胀到极限，奶水溢了出来`;
  } else if (key === 'flux') {
    const flux = Number(metabolism.flux) || 0;
    metabolism.flux = Math.sign(flux) * Math.min(Math.abs(flux), 5);
    raisePsyStress(profile, 10);
    message = flux >= 0 ? `${female}压不住正极需求，失控暴走了` : `${female}压不住负极需求，彻底枯竭了`;
  }
  syncNeedTotals(profile);
  if (!message) return;
  metabolism.holdingBreakCount = (Number(metabolism.holdingBreakCount) || 0) + 1;
  // 叙事提示也带上（1.6.2 实测：只放在 notify 里，主模型当没发生，继续写她在排队）
  metabolism.recentBreaks = [...(Array.isArray(metabolism.recentBreaks) ? metabolism.recentBreaks : []), message].slice(-6);
  // 原地改：时间推进时 applyTimeToCharacter 还握着同一个 notify 物件
  const notify = profile.notify || (profile.notify = {});
  const current = String(notify.secondly || '').trim();
  notify.secondly = current ? `${current}；${message}` : message;
}

/**
 * 标「忍着」或放开（1.6.2）：needs 没给是吃喝拉撒；source 是 story（追踪模型照剧情）、user（玩家手动）。
 * 回传实际动到的需求。
 */
export function setNeedHolding(profile, { needs, reason = '', release = false, source = 'story', now = 0 } = {}) {
  if (!profile) return [];
  const metabolism = profile.metabolism || (profile.metabolism = {});
  const list = (Array.isArray(needs) && needs.length ? needs : DEFAULT_HELD_NEEDS)
    .map((key) => String(key || '').trim())
    .filter((key) => HOLDABLE_NEEDS.includes(key) && !isMetabolismExempt(profile, key) && (key !== 'flux' || hasDerivedMetabolism(profile)));
  const holding = { ...getHolding(profile) };
  for (const key of list) {
    if (release) delete holding[key];
    else {
      // 重新标一次就算续上（拿掉这一轮的「待续」记号）
      const { stale: _stale, ...previous } = holding[key] || {};
      holding[key] = { ...previous, reason: String(reason || previous.reason || '').trim().slice(0, 60), source, since: previous.since ?? Math.round(Number(now) || 0) };
    }
  }
  if (Object.keys(holding).length) metabolism.holding = holding;
  else delete metabolism.holding;
  return list;
}

/**
 * 剧情标的忍着要每轮续（1.6.2 实测：巴士上四人都标了忍尿，下车后只放开两人，另外两人一路「忍」到隔天）。
 * 每轮追踪开始时把剧情标的先记成待续；这一轮模型又给了 hold 就续上。玩家手动标的不受影响。
 */
function markStoryHoldsStale(chatState) {
  for (const character of Object.values(chatState?.characters || {})) {
    for (const entry of Object.values(getHolding(character?.profile))) {
      if (entry && typeof entry === 'object' && entry.source === 'story') entry.stale = true;
    }
  }
}

/** 这一轮结束：推进了时间却没再标的剧情忍着就放开（她已经能处理了）；没推进时间就照旧留着。回传放开的「名字:需求」 */
function expireStaleStoryHolds(chatState, timePassed) {
  const released = [];
  for (const [name, character] of Object.entries(chatState?.characters || {})) {
    const profile = character?.profile;
    const holding = getHolding(profile);
    for (const [key, entry] of Object.entries(holding)) {
      if (!entry?.stale) continue;
      if (timePassed) {
        delete holding[key];
        released.push(`${name}:${key}`);
      } else {
        delete entry.stale;
      }
    }
    if (profile?.metabolism?.holding && !Object.keys(holding).length) delete profile.metabolism.holding;
  }
  return released;
}

/** 剧情处理了某一项（降它）就不必再忍：那一项自动放开 */
function releaseHeldOnRelief(profile, keys) {
  const holding = getHolding(profile);
  let changed = false;
  for (const key of keys) {
    const targets = key === 'excretion' ? ['urine', 'stool'] : key === 'hunger' ? ['food', 'thirst'] : [key];
    for (const target of targets) {
      if (holding[target]) {
        delete holding[target];
        changed = true;
      }
    }
  }
  if (changed && !Object.keys(holding).length) delete profile.metabolism.holding;
}

function applyMilkFromLibido(profile, changeValue) {
  // 性欲下降不该泌乳：调用方传的是带符号的增量
  const delta = Number(changeValue) || 0;
  if (delta <= 0) return;
  if (String(profile?.base?.stage || '') === '排卵期') {
    addMetabolismValue(profile, 'milk', delta * 0.05, 0, 150);
  }
  applyMilkGain(profile, delta * 0.18);
}

function applyOdorGain(profile, amount, options = {}) {
  return addMetabolismValue(profile, 'odor', Math.max(0, Number(amount) || 0), 0, 150, options);
}

function getOdorCompanionshipReliefMultiplier(odor) {
  const value = clampNumber(odor, 0, 150, 0);
  if (value >= 125) return 0.45;
  if (value >= 100) return 0.60;
  if (value >= 75) return 0.75;
  return 1;
}

function applyAccelerationRebound(profile, key, relievedAmount) {
  const released = Math.max(0, Number(relievedAmount) || 0);
  const severity = getActiveAccelerationMultiplier(profile, key) - 1;
  if (released <= 0 || severity <= 0) return 0;
  if (POOL_PARENT[key]) return addPoolValue(profile, key, released * severity * 0.25);
  return addMetabolismValue(profile, key, released * severity * 0.25, 0, 150);
}

function getDerivedFluxDirection(currentFlux, fallbackDirection = 1) {
  const current = Number(currentFlux) || 0;
  if (current > 0) return 1;
  if (current < 0) return -1;
  return fallbackDirection >= 0 ? 1 : -1;
}

function shouldResetOrgasmOvulation(stage) {
  return stage === '月经期' || stage === '产后恢复';
}

const UTERINE_ATONY_STEP = 0.1;

/** 子宫乏力级数：第二次延产起每延一次加 1，产后恢复结束才清零 */
function getUterineAtony(profile) {
  return Math.max(0, Math.floor(clampNumber(profile?.base?.uterineAtony, 0, 99, 0)));
}

/** 乏力让孕期涨上去的上限往回缩：每级 −10%，最低缩回非孕期的上限 */
function applyAtonyToCap(profile, pregnancyCap, baselineCap) {
  const multiplier = Math.max(0, 1 - UTERINE_ATONY_STEP * getUterineAtony(profile));
  return Math.max(baselineCap, Math.round(pregnancyCap * multiplier));
}

export function getLibidoCap(profile) {
  const stage = profile?.base?.stage;
  if (!isTruePregnancyStage(stage)) return 100;
  const effectivePregnantDays = clampNumber(profile?.pregnant?.effectivePregnantDays, 0, 9999, 0);
  const months = Math.floor(effectivePregnantDays / 28);
  const progress = Math.max(0, Math.min(10, months)) / 10;
  return applyAtonyToCap(profile, Math.round(100 + (150 - 100) * progress), 100);
}

export function getUterinePressureCap(profile) {
  const stage = profile?.base?.stage;
  if (!isTruePregnancyStage(stage)) return 50;
  const effectivePregnantDays = clampNumber(profile?.pregnant?.effectivePregnantDays, 0, 9999, 0);
  const months = Math.floor(effectivePregnantDays / 28);
  const progress = Math.max(0, Math.min(10, months)) / 10;
  return applyAtonyToCap(profile, Math.round(50 + (150 - 50) * progress), 50);
}

/**
 * 孕期负担的节奏（1.5.4）：每一胎照自己种族的代谢步调（混血按血统、标签平手随母），按各胎索取量加权；
 * 没有着床的胎（或算不出索取量）就各胎平均，一胎也没有时用母亲自己的步调。
 * 吃、喝、尿、便再乘母亲的体型系数（每单位体重的代谢看母体），困不乘。
 */
export function getPregnancyLoadPace(profile) {
  const mother = getNeedPace(profile);
  const fetuses = getImplantedFetuses(profile);
  if (!fetuses.length) return mother;
  const weights = fetuses.map((fetus) => Math.max(0, Number(getFetusEnergyDrain(profile, fetus)) || 0));
  const totalWeight = weights.reduce((sum, value) => sum + value, 0);
  const share = (index) => (totalWeight > 0 ? weights[index] / totalWeight : 1 / fetuses.length);
  const result = { type: mother.type, sizeFactor: mother.sizeFactor };
  const keys = ['food', 'thirst', 'urine', 'stool', 'sleep'];
  for (const key of keys) result[key] = 0;
  fetuses.forEach((fetus, index) => {
    const pace = getMergedMetabolismPace(fetus?.race || profile?.base?.race || '', fetus?.bloodline || null, profile?.base?.race || null, profile?.base?.bloodline || null, fetus);
    for (const key of keys) result[key] += share(index) * (Number(pace[key]) || 1);
  });
  for (const key of keys) if (SIZE_PACED_NEEDS.has(key)) result[key] *= mother.sizeFactor;
  return result;
}

/** 孕期负担占基本速度的比例 ÷ 胎儿胃口（胃口 1 ≈ 单胎足月） */
export const PREGNANCY_LOAD_FACTOR = 0.3;

/** 胎儿的胃口：胎儿耗能乘回母亲的承载耐受，即「胎儿负荷 × 索取」，不随母体耐受变 */
export function getPregnancyAppetite(profile) {
  const drain = clampNumber(profile?.pregnant?.fetalEnergyDrain, 0, 9999, 0);
  return drain * clampNumber(profile?.bio?.breedTolerance, 0.1, 100, 1.0);
}

/** 这一胎现在算哪种衍生：与出生时同一个门槛（buildChildRecord），没过就是凡胎 */
function getFetusDerivedType(profile, fetus) {
  const progress = clampNumber(fetus?.maternalDerivedTypeProgress, -100, 100, 0);
  if (progress > DERIVED_INHERITANCE_THRESHOLD) return profile?.base?.derivedType ? String(profile.base.derivedType) : null;
  if (progress < -DERIVED_INHERITANCE_THRESHOLD) return fetus?.fatherDerivedType ? String(fetus.fatherDerivedType) : null;
  return null;
}

/**
 * 胎儿的衍生血脉对母亲极性的加成（1.8.1）：同类共振 ×1.2，每多一胎同类 +0.1、最多 ×1.5；有异种 ×1.3；
 * 两样都有取大的。只比大类；正负不互抵。
 */
export function getFetalBloodlineFluxFactor(profile) {
  const mother = getBaseDerivedTypeName(profile?.base?.derivedType);
  if (!mother) return 1;
  let same = 0;
  let other = false;
  for (const fetus of Array.isArray(profile?.pregnant?.fetuses) ? profile.pregnant.fetuses : []) {
    const type = isImplantedFetus(fetus) ? getBaseDerivedTypeName(getFetusDerivedType(profile, fetus)) : null;
    if (!type) continue;
    if (type === mother) same += 1;
    else other = true;
  }
  return Math.max(same ? Math.min(1.5, 1.2 + 0.1 * (same - 1)) : 1, other ? 1.3 : 1);
}

function applyHourlyPregnancyMetabolism(profile, tick) {
  const immune = profile?.immune || {};
  if (immune.metabolism) return;
  const stage = String(profile?.base?.stage || '');
  if (!isTruePregnancyStage(stage)) return;
  if (tick.passedHours <= 0) return;

  // 这一轮只有前段或后段在妊娠中时，只取那几个小时的倍率
  const allHours = tick.needClock ? Math.round((tick.needClock.to - tick.needClock.from) / 60) : tick.passedHours;
  const offset = tick.pregnantFromStart === false ? Math.max(0, allHours - tick.passedHours) : 0;
  const rateOf = (key) => getNeedRate(tick.needClock, key, offset, offset + tick.passedHours);

  // 孕期多出来的这一份（1.5.4）：基本速度 × 胎儿的代谢步调 × 0.3 × 胎儿的胃口。
  // 胃口＝胎儿负荷 × 索取，不除以母亲的承载耐受（与孕肚大小同理）：耐受是「扛不扛得住」，
  // 胎儿要吃多少只看胎儿；单胎足月约 +33%、双胎 28 周约 +60%。耐受怎么让母体扛得住留给供养器官层（plan）。
  // 节奏照胎儿的代谢型（按各胎索取量加权），不另乘母亲的代谢型；体型系数仍看母亲
  const pace = getPregnancyLoadPace(profile);
  const load = PREGNANCY_LOAD_FACTOR * getPregnancyAppetite(profile) * tick.passedHours;
  for (const key of ['urine', 'stool', 'thirst', 'food']) addPoolValue(profile, key, HOURLY_NEED_RATE[key] * pace[key] * load * rateOf(key));
  addMetabolismValue(profile, 'sleep', HOURLY_NEED_RATE.sleep * pace.sleep * load * rateOf('sleep'), 0, 150);
  // 极性（1.8.1）也照同一个写法，步调看母亲的衍生类型；胎儿的血脉只加快、不改方向
  driftDerivedFlux(profile, HOURLY_FLUX_RATE * getDerivedFluxPace(profile) * load * getFetalBloodlineFluxFactor(profile), rateOf('flux'));
  applyDerivedMetabolismExemptions(profile);
}

// 胎儿健康（1.3.0，见 fetal_health.js）：需求照料的点数每次计分当下就按各胎需求拆开、加进各胎的健康。
// 1.7.1 起供养看器官，不看胎儿站在哪（上下、左右的位置系数都拿掉）：
// - 切块（零和）：权重 ＝ 成长速度 × 共用器官的份额权重（supplyShare × 同器官胎数）。被抢的那份给了同器官的别胎。
// - 经过器官（直接损失）：每胎切到的那块再乘自己器官的供给倍率（getOrganSupply）；打掉的不分给别胎。
//   扣分（疏忽）时反过来除：器官差的那胎扣得更多。

// 1.7.3 D：根据段首实际连结分配。只读快照，不建帐、不扣库存。
export function getNourishmentSnapshot(profile, from = Number(profile?.pregnant?.effectivePregnantDays) || 0, days = 1) {
  const pregnant = profile?.pregnant;
  const fetuses = Array.isArray(pregnant?.fetuses) ? pregnant.fetuses : [];
  const entries = [];
  const milk = [];
  const seen = new Set();
  for (const fetus of fetuses) {
    if (!isImplantedFetus(fetus) || getEnclosingHost(fetus, fetuses) || Number(fetus.conceivedAtDays) > from + 1e-9) continue;
    const embryoId = Number(fetus.embryoId);
    const organ = getOrganOfFetus(pregnant, fetus);
    if (!organ || organ.state === 'detached' || !Number.isInteger(embryoId) || seen.has(embryoId)) continue;
    seen.add(embryoId);
    const entry = { embryoId, nutrientId: organ.id, supplyShare: fetus.supplyShare, route: organ.kind };
    if (organ.kind === 'yolk') {
      const age = getOwnDays(pregnant, fetus, from);
      if (isHatchedInUtero(pregnant, fetus) && getDescentStage(fetus) < 1) {
        entry.route = 'milk';
        entry.demand = getBroodMilkDemand(profile, fetus, days, from + days / 2);
        if (entry.demand > 0) milk.push({ fetus, demand: entry.demand });
      } else {
        entry.route = fetus.embryoType === '卵生' && organ.state === 'active'
          ? getEggRoute({ ownDays: age, reserve: organ.reserve, shellLost: organ.integrity <= 0,
            shellStart: getShellStartDay(getFetusGrowthShape(profile, fetus)) })
          : 'reserve';
      }
    }
    entries.push(entry);
  }
  const normalLitter = getNormalLitterSize(profile?.base?.race, profile?.base?.bloodline);
  return { ...allocateNourishment({ normalLitter, days, entries }), milk };
}

/** 追踪页与追踪提示的供养文字（1.7.1，不露小数）：器官供给倍率 0.9 以上不标 */
export function describeFetusSupply(profile, fetus) {
  if (!fetus || fetus.pendingImplantation) return '';
  // 1.7.2：宫内孵出的幼体看子宫乳供需比；殼里等破殼的写在等
  if (isHatchedInUtero(profile?.pregnant, fetus)) {
    const ratio = Number(profile.pregnant.uterineMilk?.ratios?.[fetus.embryoId]);
    if (!Number.isFinite(ratio) || ratio >= 0.95) return '';
    return ratio >= 0.75 ? '子宫乳略少' : ratio >= 0.5 ? '子宫乳不够吃' : '子宫乳严重不足';
  }
  if (isWaitingInShell(profile?.pregnant, fetus)) return '卵黄已吃完，在卵膜里等着破出';
  const organ = getOrganOfFetus(profile.pregnant, fetus);
  if (organ?.kind === 'yolk' && !isOvoviviFetus(fetus)) {
    const egg = getEggDetails(profile, getDeliveryUnit(profile.pregnant.fetuses, fetus, profile.pregnant));
    return egg.integrity <= 0 ? '已失壳，靠内膜和剩余卵黄维持' : egg.stageLabel;
  }
  const factor = getFetusSupplyFactor(profile, fetus);
  // 人类双胎光是超容量就 0.71（略差）、三胎 0.58（偏弱）
  return factor >= 0.9 ? '' : factor >= 0.7 ? '供养略差' : factor >= 0.5 ? '供养偏弱' : '供养很差';
}

/** 这一胎的器官供给倍率（1.7.1）；没有器官时 1。孕中孕的内胎吃宿主的，跟宿主同一个倍率 */
function getFetusSupplyFactor(profile, fetus, budget = getNourishmentSnapshot(profile)) {
  const fetuses = Array.isArray(profile?.pregnant?.fetuses) ? profile.pregnant.fetuses : [];
  const host = getEnclosingHost(fetus, fetuses);
  const target = host || fetus;
  const shareFactor = budget.shareFactors.get(Number(target.embryoId));
  const organ = getOrganOfFetus(profile.pregnant, target);
  if (organ?.kind === 'amorphous') {
    const { conversionFactor } = getCoreConversionFactor({ organ, fetusOrCell: target, maternalActivity: getCoreActivity(profile) });
    return Math.max(0.001, (shareFactor ?? 1) * conversionFactor);
  }
  if (organ?.kind === 'placenta' && target.embryoType === '胎转卵生') {
    return Math.max(0.3, placentaSupply(profile, target, organ, shareFactor).R);
  }
  return getOrganSupply(profile, target, organ, { shareFactor }).factor;
}

/**
 * 分配权重取自身成长速度。组内分食已含在器官份额，不能再乘。分配不乘胎重（大胎会越分越多、
 * 把既有大小差不断放大），不乘种族承载差（跨种族负担在受精时已换算进胎重）。待着床的胚胎还没接上供养。
 */
function getNutritionDemand(profile, fetus, effectivePregnantDays) {
  if (fetus?.pendingImplantation) return 0;
  // 1.7.2：宫内孵出的卵胎生改吃子宫乳、殼里等破殼的另扣等待收支，饮食照料不再直接加减它们的健康
  if (isHatchedInUtero(profile?.pregnant, fetus) || isWaitingInShell(profile?.pregnant, fetus)) return 0;
  const ownAge = Math.max(0, effectivePregnantDays - clampNumber(fetus?.conceivedAtDays, 0, 9999, 0));
  if (ownAge <= 0) return 0;
  return getFetalGrowthRate(ownAge, getFetusGrowthShape(profile, fetus));
}

/**
 * 按计分当下的需求把照料点数拆给各胎、加进健康；一胎都接不上供养（全在待着床）时点数作废。
 * 点数先换成健康：加分 × 0.18、扣分 × 0.9，再乘孕速，
 * 让不同孕期长度的物种在「每个孕周」上的照料效果相近。
 */
function addNutrition(profile, amount) {
  const pregnant = profile?.pregnant || {};
  const fetuses = Array.isArray(pregnant.fetuses) ? pregnant.fetuses : [];
  const effectivePregnantDays = clampNumber(pregnant.effectivePregnantDays, 0, 9999, 0);
  const demands = fetuses.map((fetus) => getNutritionDemand(profile, fetus, effectivePregnantDays));
  const totalDemand = demands.reduce((sum, value) => sum + value, 0);
  if (!amount || totalDemand <= 0) return 0;
  // 乘孕速、不夹值：需求按日历时间涨落，孕速越快一个孕周里的照料机会越少，乘回来才是每孕周等量
  const speed = clampNumber(getGestationEffectiveSpeed(profile), 0, GESTATION_SPEED_MAX, 1);
  // 母胎分配（1.3.1）：偏养宝时照料多给胎儿、需求爆时母体先扛；偏养母反之
  const alpha = getAllocationAlpha(profile);
  const allocation = amount > 0 ? getFetalGainAllocationFactor(alpha) : getFetalLossAllocationFactor(alpha);
  const health = amount * (amount > 0 ? FETAL_CARE_GAIN_SCALE : FETAL_CARE_LOSS_SCALE) * speed * allocation;
  const budget = getNourishmentSnapshot(profile);
  for (let i = 0; i < fetuses.length; i += 1) {
    if (demands[i] <= 0) continue;
    if (amount < 0 && (getOrganOfFetus(pregnant, fetuses[i])?.kind === 'amorphous'
      || (fetuses[i].embryoType === '卵生' && budget.shareFactors.has(fetuses[i].embryoId)))) continue;
    normalizeFetalHealthFields(fetuses[i]);
    const supply = getFetusSupplyFactor(profile, fetuses[i], budget);
    // 扣分另乘耐受系数（母体体质 × 胎儿顽强度），强壮的母体、高品质精子受孕的胎儿较耐疏忽
    const resilience = amount < 0 ? getFetalHarmFactor(profile, fetuses[i]) : 1;
    const organ = amount > 0 ? supply : 1 / supply;
    addFetalHealth(fetuses[i], health * (demands[i] / totalDemand) * resilience * organ);
  }
  return amount;
}

/** 有效孕日逐小时累加会留下浮点尾数（272.9999999）；差一点点就到整天的归到整天 */
function snapWholeDay(days) {
  const whole = Math.round(days);
  return Math.abs(days - whole) < 1e-7 ? whole : days;
}

/** 有效孕日落在第几孕周；尾数不会让已经跨过的那一周退回去、下一次推进再结算一遍 */
function gestationWeekOf(days) {
  return Math.floor(snapWholeDay(days) / 7);
}

/**
 * 周结算按孕周：有效孕日每跨过一个 7 的倍数结算一次（跨几个就结几次），所有物种同一把尺——
 * 孕速 10 的怪鸟一个日历周结算约 10 次，孕速 0.25 的龙约 4 周一次。
 * pregnant.healthSettledWeek 记已结算到第几孕周，重复呼叫不会重算；缺这个栏位时从 startWeek 起算。
 * 每次结算的时刻（妊娠日历天数）按孕速往回推，给见底的搶救缓冲用。
 * 不在场时只往前推进度、不结算（离场没有照料也没有疏忽，回场时不追算）。
 */
function syncFetalHealthWeeks(profile, isHere, startWeek = null, throughDay = Number(profile?.pregnant?.effectivePregnantDays) || 0, netSupply = null) {
  const pregnant = profile?.pregnant;
  if (!pregnant || typeof pregnant !== 'object') return;
  const eff = clampNumber(pregnant.effectivePregnantDays, 0, 9999, 0);
  const week = gestationWeekOf(throughDay);
  const stored = Number(pregnant.healthSettledWeek);
  const from = Number.isInteger(stored) ? stored : Number.isInteger(startWeek) ? Math.min(startWeek, week) : week;
  pregnant.healthSettledWeek = week;
  if (!isHere || week <= from) return;
  const fetuses = Array.isArray(pregnant.fetuses) ? pregnant.fetuses : [];
  const speed = clampNumber(getGestationEffectiveSpeed(profile), 0, GESTATION_SPEED_MAX, 1);
  const days = clampNumber(pregnant.pregnantDays, 0, 99999, 0);
  // 产前护理的目标再按母胎分配偏 ±8（偏养宝往上）
  const target = shiftCareTarget(getPrenatalCareTarget(pregnant, profile.belief), getAllocationAlpha(profile));
  for (let k = from + 1; k <= week; k += 1) {
    const at = speed > 0 ? Math.max(0, days - (eff - k * 7) / speed) : days;
    // 镜头外胎儿事件（1.6.2）：这一个孕周照产前护理抽几件，先结算再周结算
    applyRoutineFetalWeek(profile, k);
    agePlacentas(profile, k);
    const budget = getNourishmentSnapshot(profile, k * 7);
    for (const fetus of fetuses) {
      if (!isImplantedFetus(fetus)) continue;
      normalizeFetalHealthFields(fetus);
      // 1.7.1：胎重照健康 × 器官供给长（胎盘功能差，照料再好也会发育偏缓）
      settleFetalHealthWeek(fetus, { at, target, supply: netSupply?.get(fetus.embryoId) ?? getFetusSupplyFactor(profile, fetus, budget) });
    }
  }
  // 血脉排斥期间不判见底：危机结束时一次定生死（1.5.0）
  if (pregnant.rejectionCrisis) holdRejectionFloors(pregnant);
}

// ---- 镜头外胎儿事件（1.6.2 叙事导演）----

const ROUTINE_MAX_PER_WEEK = 12;
/** 测试量周回归等机制本身时关掉镜头外事件（正式环境一律开着） */
let routineFetalEventsEnabled = true;
export function setRoutineFetalEventsEnabled(enabled) {
  routineFetalEventsEnabled = enabled !== false;
}

/**
 * 这一个孕周的镜头外事件：泊松抽件数、再抽每件的方向与类别，全用角色种子 × 这一胎（第一个着床胎的编号）× 孕周，
 * 所以推进怎么切都一样。回传 [{ kind, change }]。
 */
export function drawRoutineFetalWeek(profile, week) {
  const pregnant = profile?.pregnant;
  const routine = getPrenatalRoutine(pregnant, profile?.belief);
  const lambda = Math.max(0, Number(routine?.perWeek) || 0);
  if (!lambda) return [];
  const anchor = (Array.isArray(pregnant?.fetuses) ? pregnant.fetuses : []).find(isImplantedFetus)?.embryoId ?? 0;
  const unit = (...parts) => seededUnit(profile, 'fetal-routine', anchor, week, ...parts);
  const u = unit('count');
  let count = 0;
  let term = Math.exp(-lambda);
  let cdf = term;
  while (u > cdf && count < ROUTINE_MAX_PER_WEEK) {
    count += 1;
    term *= lambda / count;
    cdf += term;
  }
  const events = [];
  for (let i = 0; i < count; i += 1) {
    const positive = unit(i, 'direction') < (Number(routine.positive) || 0);
    const kinds = positive ? ROUTINE_FETAL_EVENT_KINDS.positive : ROUTINE_FETAL_EVENT_KINDS.negative;
    const kind = kinds[Math.min(kinds.length - 1, Math.floor(unit(i, 'kind') * kinds.length))];
    const change = positive ? 'slight_increase'
      : (unit(i, 'severity') < (Number(routine.significant) || 0) ? 'significant_decrease' : 'slight_decrease');
    events.push({ kind, change });
  }
  return events;
}

/**
 * 一件镜头外事件作用到全部着床的胎（多胎都算）；伤害照样乘种族敏感度与耐受，不受每天上限与递减限制。
 * 日常过劳也先由母体吸收（承受系数），但不扣器官：每周抽的量太细，扣器官会被周数放大
 */
export function applyRoutineFetalEffect(profile, kind, change, stage) {
  const meta = FETAL_EVENT_KINDS[kind];
  const strain = isPhysicalFetalEvent(kind) ? getMaternalStrainFactor(profile) : 1;
  const pregnant = profile.pregnant || {};
  const fetuses = Array.isArray(pregnant.fetuses) ? pregnant.fetuses : [];
  const magnitude = getChangeMagnitude(change);
  const effects = {};
  if (kind === 'overexertion' && routineFetalEventsEnabled) {
    damageOrgansByStrain(profile, fetuses, fetuses.filter(isImplantedFetus), kind, magnitude, stage, strain, true);
  }
  for (const fetus of fetuses.filter(isImplantedFetus)) {
    normalizeFetalHealthFields(fetus);
    const nested = getEnclosingHost(fetus, fetuses) ? FETAL_EVENT_NESTED_FACTOR : 1;
    let amount = FETAL_EVENT_HEALTH[magnitude] * nested;
    if (meta?.group === 'harm') amount = -amount * getFetalEventSensitivity(kind, stage) * getFetalHarmFactor(profile, fetus) * strain;
    const applied = addFetalHealth(fetus, amount);
    if (applied) effects[String(fetus.embryoId ?? '')] = applied;
  }
  return effects;
}

/** 一个孕周的镜头外事件：结算并攒进这次推进的草稿（profile.__routineCollect，推进结束时写成一条） */
function applyRoutineFetalWeek(profile, week) {
  if (!routineFetalEventsEnabled) return;
  // 胚前期（5 周内）多半还不知道怀孕，谈不上产前照料，镜头外事件不抽
  const day = week * 7;
  if (day < PREGNANCY_STAGE_DAYS.胚前期) return;
  const events = drawRoutineFetalWeek(profile, week);
  if (!events.length) return;
  // 敏感度看这一周落在哪个孕期（不是推进结束时的阶段），一次跳很久也和逐日推进一样
  const stage = day < FIRST_TRIMESTER_END_DAYS ? '孕早期' : day < FIRST_TRIMESTER_END_DAYS + PREGNANCY_STAGE_DAYS.孕中期 ? '孕中期' : '孕晚期';
  const collect = profile.__routineCollect || (profile.__routineCollect = { kinds: {}, positive: 0, negative: 0, effects: {} });
  for (const { kind, change } of events) {
    const effects = applyRoutineFetalEffect(profile, kind, change, stage);
    collect.kinds[kind] = (collect.kinds[kind] || 0) + 1;
    if (getChangeSign(change) > 0) collect.positive += 1;
    else collect.negative += 1;
    for (const [id, value] of Object.entries(effects)) collect.effects[id] = (collect.effects[id] || 0) + value;
  }
}

const ROUTINE_KIND_LABELS = Object.freeze({ rest: '休养', other_care: '进补', overexertion: '过劳', substance: '吃喝了不该碰的', other_harm: '作息' });
/** 补写退路：连续这么多轮追踪没补，就换成通用句 */
export const ROUTINE_FILL_ROUNDS = 2;
const ROUTINE_FALLBACK_TEXT = '日常作息的起伏';

function describeRoutineSpan(minutes) {
  const days = Math.max(0, Number(minutes) || 0) / 1440;
  return days >= 1 ? `${Math.round(days)} 天` : `${Math.max(1, Math.round(days * 24))} 小时`;
}

function describeRoutineTally(entry) {
  const parts = Object.entries(entry.routine?.kinds || {}).map(([kind, count]) => `${ROUTINE_KIND_LABELS[kind] || kind} ${count}`);
  return parts.join('、');
}

/** 推进结束：这次的镜头外事件写成一条（待补写），等追踪模型照剧情编一句 */
function finalizeRoutineFetalEvents(profile, tick) {
  const collect = profile.__routineCollect;
  delete profile.__routineCollect;
  if (!collect || !(collect.positive + collect.negative)) return;
  const pregnant = profile.pregnant;
  if (!pregnant || typeof pregnant !== 'object') return;
  const events = normalizeFetalEventList(pregnant.fetalEvents);
  const now = Math.max(0, Number(tick.nowMinutes) || 0);
  const sequence = (events.at(-1)?.sequence || 0) + 1;
  const dominant = Object.entries(collect.kinds).sort((a, b) => b[1] - a[1])[0][0];
  const net = collect.positive - collect.negative;
  const calendar = getActiveCalendar();
  const span = describeRoutineSpan(tick.deltaMinutes);
  const entry = {
    id: `${sequence}`,
    sequence,
    origin: 'routine',
    pending: true,
    pendingRounds: 0,
    time: calendar ? formatStoryDate(calendar, now) : `第${getStoryDayIndex(now) + 1}天`,
    minutesPassed: now,
    storyDayIndex: getStoryDayIndex(now),
    kind: dominant,
    change: net >= 0 ? 'slight_increase' : 'slight_decrease',
    scope: 'all',
    embryoIds: Object.keys(collect.effects).map((id) => (Number.isFinite(Number(id)) ? Number(id) : id)),
    routine: { span, kinds: collect.kinds, positive: collect.positive, negative: collect.negative },
    effects: Object.fromEntries(Object.entries(collect.effects).map(([id, value]) => [id, { health: Math.round(value * 100) / 100 }])),
    counted: true,
  };
  entry.content = `（镜头外 ${span}，待补写）${describeRoutineTally(entry)}`;
  events.push(entry);
  pregnant.fetalEvents = events;
  compactFetalEvents(pregnant, tick.reproductiveSettings, now);
}

/** 待补写的镜头外事件（给追踪模型）：她知不知道怀孕决定补写的口吻 */
export function listPendingRoutineEvents(profile) {
  const events = normalizeFetalEventList(profile?.pregnant?.fetalEvents);
  const aware = knowsPregnancy(profile);
  return events.filter((event) => event.origin === 'routine' && event.pending).map((event) => ({
    routineId: event.id,
    span: event.routine?.span || '',
    direction: (event.routine?.positive || 0) >= (event.routine?.negative || 0) ? '有利' : '不利',
    kinds: describeRoutineTally(event),
    aware,
  }));
}

/** 追踪模型补写（bsFetalEvent 给 routineId）：只换内容，数值早已结算 */
function fillRoutineFetalEvent(chatState, female, routineId, content) {
  const character = chatState.characters?.[female];
  const pregnant = character?.profile?.pregnant;
  const events = normalizeFetalEventList(pregnant?.fetalEvents);
  const target = events.find((event) => event.origin === 'routine' && String(event.id) === String(routineId));
  if (!target) return { applied: false, message: `bsFetalEvent skipped for ${female}: 找不到待补写的 routineId ${routineId}。` };
  if (!target.pending) return { applied: false, unchanged: true, message: `bsFetalEvent: routineId ${routineId} 已补写过。` };
  const text = String(content || '').trim().replace(/^（镜头外[^）]*）/, '').slice(0, 200);
  if (!text) return { applied: false, message: `bsFetalEvent skipped for ${female}: 补写需要 content。` };
  target.content = `（镜头外 ${target.routine?.span || ''}）${text}`;
  target.pending = false;
  delete target.pendingRounds;
  pregnant.fetalEvents = events;
  return { applied: true, message: `bsFetalEvent applied to ${female}: 补写镜头外事件 ${routineId}。` };
}

// ---- 叙事提示（1.6.2 叙事导演）：每轮追踪结束时决定这一楼给写剧情的模型哪几句 ----

/** 平衡模式：全对话共用，每这么多楼最多一则日常需求提示（在场人数再多也一样） */
export const ROUTINE_CUE_FLOORS = 15;
const CUE_LEVEL_TEXT = Object.freeze({ 高: '开始难耐', 满: '很难受了', 爆: '快到极限' });
const ROUTINE_CUE_TEXT = Object.freeze({
  urine: '想上厕所', stool: '想去大号', food: '饿了', thirst: '渴了', sleep: '困了',
  milk: '胀奶了', odor: '想洗个澡', companionship: '想有人陪', flux: '体内的极性需求在躁动',
});
const ENDURING_REASON = '习惯忍着';
/** 撑不住的事件在叙事提示里的开头：主线照它知道这是已经发生的事 */
export const BREAK_CUE_PREFIX = '刚刚发生：';

function needLabelFor(profile, key) {
  return key === 'flux' ? getDerivedFluxNeedLabel(Number(profile?.metabolism?.flux) || 0) : HELD_NEED_LABELS[key];
}

function levelRank(level) {
  return NEED_LEVEL_ORDER.indexOf(level);
}

/**
 * 忍着的需求（含天性「忍耐」的自理需求）：每升一级给一则，同一级不重复；降回高以下就重来。
 * 回到场上那一轮，已在高以上的再给一则（同一人这一轮最多一则回场提示）。离场不提示。
 */
function collectHeldCues(name, profile, { present, returned }) {
  // 同一个原因的合成一则（1.6.2 实测：忍耐的人一楼同时冒出尿、饿、渴三则）
  const items = [];
  const metabolism = profile.metabolism || {};
  const enduring = getSelfCareLevel(profile) === 'enduring';
  const enduringCued = { ...(metabolism.enduringCued || {}) };
  let returnCue = false;
  for (const key of HOLDABLE_NEEDS) {
    if (isMetabolismExempt(profile, key) || (key === 'flux' && !hasDerivedMetabolism(profile))) continue;
    const held = isNeedHeld(profile, key);
    const trait = !held && enduring && (SELF_CARE_GROUPS.some((group) => group.includes(key)) || key === 'flux');
    if (!held && !trait) {
      continue;
    }
    const level = getNeedLevel(profile, key);
    const entry = held ? getHolding(profile)[key] : null;
    const previous = held ? String(entry.cued || '') : String(enduringCued[key] || '');
    const setCued = (value) => {
      if (held) {
        if (value) entry.cued = value;
        else delete entry.cued;
      } else if (value) enduringCued[key] = value;
      else delete enduringCued[key];
    };
    if (!levelAtLeast(level, '高')) {
      setCued('');
      continue;
    }
    if (!present) continue;
    const rose = levelRank(level) > levelRank(previous || '中');
    if (!rose && !(returned && !returnCue)) continue;
    if (!rose) returnCue = true;
    setCued(level);
    const reason = held ? String(entry.reason || '').trim() : ENDURING_REASON;
    items.push({ label: needLabelFor(profile, key), level, reason });
  }
  if (Object.keys(enduringCued).length) metabolism.enduringCued = enduringCued;
  else delete metabolism.enduringCued;
  const groups = new Map();
  for (const item of items) {
    const group = groups.get(item.reason) || { labels: [], level: '高' };
    group.labels.push(item.label);
    if (levelRank(item.level) > levelRank(group.level)) group.level = item.level;
    groups.set(item.reason, group);
  }
  return [...groups.entries()].map(([reason, group]) => `${name}正忍着${group.labels.join('、')}${reason ? `（${reason}）` : ''}，${CUE_LEVEL_TEXT[group.level] || `已到${group.level}`}`);
}

/** 平衡模式的日常提示：在场、没忍着的需求到高以上，挑最急的一类，同类的人合成一则 */
function pickRoutineCue(candidates) {
  if (!candidates.length) return '';
  const byKey = new Map();
  for (const item of candidates) {
    const group = byKey.get(item.key) || { key: item.key, names: [], rank: -1, ratio: 0 };
    group.names.push(item.name);
    group.rank = Math.max(group.rank, item.rank);
    group.ratio = Math.max(group.ratio, item.ratio);
    byKey.set(item.key, group);
  }
  const top = [...byKey.values()].sort((a, b) => b.rank - a.rank || b.ratio - a.ratio)[0];
  const who = top.names.length > 1 ? `${top.names.join('、')}都` : top.names[0];
  return `${who}${ROUTINE_CUE_TEXT[top.key]}（日常需求，可一笔带过）`;
}

/** 胎动提示（1.5.3）：角色已知、已着床、没封在宿主里的胎儿各自今天的动静；有好动以上的胎儿时 push 为 true */
export function buildMovementCue(profile, minutesPassed = 0) {
  const pregnant = profile?.pregnant || {};
  const fetuses = (pregnant.fetuses || []).filter((fetus) => fetus && !fetus.pendingImplantation && isFetusKnownToCharacter(fetus) && !(fetus.nestedInEmbryoId && !fetus.nestedReleased));
  const stressCap = Math.max(1, getPsyStressInitByLevel(profile?.base?.psyStressLevel) * 2);
  const fluidMotion = getFluidMotionOf(profile);
  return describeMovementCue(fetuses, {
    storyDay: Math.floor((Number(minutesPassed) || 0) / 1440),
    effectiveDays: Number(pregnant.effectivePregnantDays) || 0,
    stressRatio: (Number(profile?.base?.psyStress) || 0) / stressCap,
    fluidActivityOf: (fetus) => fluidMotion(fetus).activity,
  });
}

// 沉浸模式的胎动提示间隔：故事时间与楼层取较严的那个，跳时间时也不会每楼都推
const IMMERSIVE_MOVEMENT_CUE_MINUTES = 360;
const IMMERSIVE_MOVEMENT_CUE_FLOORS = 5;

/**
 * 胎动进叙事导演（1.6.7）：这一楼够格给胎动提示的人。剧情优先不推；平衡只在有好动以上的胎儿时、
 * 每人每个故事日一次；沉浸只要不是整天安静，每人隔六个故事小时。同一楼只挑一人（见 pickMovementCue）。
 */
function getMovementCueCandidate(name, profile, density, minutesPassed) {
  if (density === 'story' || !canFeelFetalMovement(profile)) return null;
  const cue = buildMovementCue(profile, minutesPassed);
  if (!cue.text) return null;
  const now = Number(minutesPassed) || 0;
  const lastRaw = profile.base?.movementCueAt;
  const last = lastRaw === undefined || lastRaw === null || lastRaw === '' ? NaN : Number(lastRaw);
  if (density === 'immersive') {
    if (!cue.level) return null;
    if (Number.isFinite(last) && now - last < IMMERSIVE_MOVEMENT_CUE_MINUTES) return null;
  } else {
    if (!cue.push) return null;
    if (Number.isFinite(last) && Math.floor(last / 1440) === Math.floor(now / 1440)) return null;
  }
  return { name, profile, cue, last: Number.isFinite(last) ? last : -Infinity };
}

/** 多人时同一楼只给一行：最好动的优先，一样好动就给最久没提过的；没轮到的人留到后面的楼层 */
function pickMovementCue(candidates, minutesPassed) {
  if (!candidates.length) return '';
  const { name, profile, cue } = [...candidates].sort((a, b) => b.cue.level - a.cue.level || a.last - b.last)[0];
  profile.base.movementCueAt = Number(minutesPassed) || 0;
  const note = describeBeliefNote(profile, { unaware: '照她的理解写成胀气、肠胃蠕动', count: countKnownFetuses(profile) });
  // 单胎的描述本身以「腹中」开头（「腹中的孩子今天格外好动」），多胎以「老大」开头
  const line = cue.text.startsWith('腹中') ? `${name}${cue.text}` : `${name}腹中，${cue.text}`;
  return `胎动：${line}（这一轮正文带一笔胎动，一句即可${note}）`;
}

// 产程宫缩节奏（1.6.7）：写节奏与间歇，不只写痛。阶段一换就给；平衡、沉浸另按楼层间隔再给，剧情优先只在换阶段时给
const LABOR_CUE_STAGES = Object.freeze(['产兆前驱', '第一产程', '第二产程', '第三产程']);
const LABOR_CUE_FLOORS = Object.freeze({ balanced: 4, immersive: 2 });
const LABOR_RHYTHM = Object.freeze({
  产兆前驱: { rhythm: '肚子不时发紧、往下坠，还不规律，十几分钟到半小时一阵', feel: '像经痛或腰酸', gap: '其余时间如常' },
  潜伏期: { rhythm: '宫缩开始规律，五到十分钟一阵，每阵三四十秒', feel: '腰酸、下腹发紧', gap: '间歇时能说话、走动、做手边的事' },
  活跃期: { rhythm: '宫缩三到五分钟一阵，每阵约一分钟', feel: '一阵比一阵紧，来时得停下来喘气', gap: '间歇还能说上几句话' },
  过渡期: { rhythm: '宫缩几乎一阵接一阵', feel: '下坠与压迫感很重，开始想用力', gap: '间歇很短，只够喘口气' },
  胎体下降: { rhythm: '宫缩一来就忍不住往下用力', feel: '压迫感一路往下移', gap: '间歇时喘口气、攒力气' },
  胎体娩出: { rhythm: '孩子快出来了，只剩最后几阵', feel: '被撑开的灼热感', gap: '每阵之间几乎没有空档' },
  间歇期: { rhythm: '宫缩缓了下来', feel: '累，肚子还隐隐发紧', gap: '能歇口气，等下一胎' },
  供养器官娩出: { rhythm: '还有几阵轻一些的宫缩', feel: '胎盘还没出来', gap: '大部分时间能歇着' },
});

function laborRhythmKey(profile) {
  const stage = String(profile?.base?.stage || '');
  if (!LABOR_CUE_STAGES.includes(stage)) return '';
  return stage === '产兆前驱' ? stage : String(profile.pregnant?.laborPhase || '');
}

function buildLaborCue(name, profile, key) {
  const rhythm = LABOR_RHYTHM[key];
  if (!rhythm) return '';
  const painPleasure = profile.immune?.painPleasure;
  const ask = `${painPleasure ? '这一轮带一笔即可；她把这份痛感受为快感，主观感受按快感描写' : '这一轮带一笔即可，别整段只写痛'}${key === '产兆前驱' ? '' : describeBeliefNote(profile, { unaware: '她不一定认得出这是要生了' })}`;
  if (key === '产兆前驱' && !knowsPregnancy(profile)) return `宫缩：${name}的肚子不时发紧、往下坠，她不明白是怎么回事；其余时间如常（${ask}）`;
  const feel = painPleasure ? '' : `，${rhythm.feel}`;
  return `宫缩：${name}${rhythm.rhythm}${feel}；${rhythm.gap}（${ask}）`;
}

/** 这一楼要不要给她宫缩提示；不在产程就清掉记号 */
function collectLaborCue(name, profile, density, floor, { hadEvent }) {
  const base = profile.base;
  const key = laborRhythmKey(profile);
  if (!key || !LABOR_RHYTHM[key]) {
    delete base.laborCueKey;
    delete base.laborCueFloor;
    delete base.obstructionCued;
    delete base.laborStallCued;
    return '';
  }
  if (base.isHere === false) return '';
  const changed = key !== base.laborCueKey;
  const last = Number(base.laborCueFloor);
  const gap = LABOR_CUE_FLOORS[density];
  const due = Boolean(gap) && (!Number.isFinite(last) || floor - last >= gap);
  if (!changed && !due) return '';
  base.laborCueKey = key;
  base.laborCueFloor = floor;
  // 同一楼已经有「刚刚发生」（例如正式开始分娩）就不再叠一行，节奏照样从这一楼起算
  return hadEvent ? '' : buildLaborCue(name, profile, key);
}

// 身材与孕期变化（1.6.7）：主模型只看得到当下快照，看不出「变了」。跨一级才给一次，只给变大、变紧的方向
const PREG_FIT_CUE_TEXT = Object.freeze({
  masking: '衣服遮不住肚子了',
  bust: '内衣和上衣撑不住，勒得难受',
  capacity: '衣服绷得紧紧的，扣子快扣不上',
  access: '肚子挡着，掀衣解扣、弯腰穿鞋都费劲',
});
/** 胸部比孕前多撑了这么多（约两个罩杯），身上又穿着内衣时，提一次勒得难受 */
const BUST_CUE_PENALTY = 1.5;

/** 这身衣服现在哪里不合身，键同 PREG_FIT_CUE_TEXT */
function listTightFit(profile, body) {
  const gap = profile.outfit?.pregFit?.gap;
  if (!gap) return [];
  const tight = WARDROBE_BELLY_DIMENSIONS.filter((key) => Number(gap[key]) < 0);
  if (getBustSupportPenalty(body.increments.bust) >= BUST_CUE_PENALTY && getOutfitItems(profile).some((item) => item.category === 'underwear')) tight.push('bust');
  const { access } = describeOutfitCondition(profile);
  if (access.known && access.level < access.base) tight.push('access');
  return tight;
}
const BODY_CUE_STAGES = Object.freeze(['胚前期', '孕早期', '孕中期', '孕晚期', '临产期', '逾期', '延产期', '假孕期', '产后恢复']);

function takeBodySnapshot(profile) {
  const body = getCurrentBody(profile);
  return {
    build: Math.round(Number(body.build) || 0),
    buildText: getBuildText(body.build, profile.base?.vitalityLevel),
    bust: Math.round(Number(body.bust) || 0),
    cup: hasHumanFigure(profile.base) ? getCupLabel(body.bust) : '',
    hip: Math.round(Number(body.hip) || 0),
    hipText: hasHumanFigure(profile.base) ? getHipText(body.hip) : '',
    belly: getBellySizeTier(getBellySize(profile)),
    tight: listTightFit(profile, body),
    symptoms: listPregnancySymptomEntries(profile.pregnant || {}, { metabolismImmune: Boolean(profile?.immune?.metabolism), somaticBandPool: profile.somaticBandPool }).map((entry) => entry.id),
  };
}

function buildBodyCueLine(name, profile, parts) {
  if (!parts.length) return '';
  const isPostpartum = String(profile?.base?.stage || '') === '产后恢复';
  const unawareNote = isPostpartum ? '' : describeBeliefNote(profile, { unaware: '照她的理解写成发胖、衣服缩水、肠胃不好' });
  return `身体变化：${name}${parts.join('；')}（这一轮让她察觉到一处即可${unawareNote}）`;
}

function describeFreshSymptoms(profile, ids) {
  const entries = listPregnancySymptomEntries(profile.pregnant || {}, { metabolismImmune: Boolean(profile?.immune?.metabolism), somaticBandPool: profile.somaticBandPool }).filter((entry) => {
    if (ids.includes(entry.id)) return true;
    // 压着等异种 somatic 自由池命名时，压之前记的是 somatic:<key>，命名后变成 somatic:slot:<n>
    if (entry.custom && ids.some((id) => id.startsWith('somatic:'))) return true;
    return false;
  });
  const prefix = String(profile?.base?.stage || '') === '产后恢复' ? '新出现的产后不适' : '新出现的孕期变化';
  return entries.length ? `${prefix}：${entries.map((entry) => describeSymptomEntry(entry, profile.symptomFlavors)).join('、')}` : '';
}

/**
 * 和上一份快照比：变大、变紧、新冒出的症状各一句；第一次只记不给（升级或刚注册不会一口气冒一串）。
 * 新冒出的症状还没命名（非人类）：整行先压着（base.bodyCueHeld），等追踪后的命名请求跑完由 flushHeldSymptomCues 补上，
 * 主模型第一次写到就是种族版；没补上（命名没跑、聊天换了）就在下一轮照原文给，只等一轮。
 */
function collectBodyCue(name, profile) {
  const base = profile.base;
  const held = base.bodyCueHeld && typeof base.bodyCueHeld === 'object' ? base.bodyCueHeld : null;
  delete base.bodyCueHeld;
  if (base.isHere === false) return '';
  const stage = String(base.stage || '');
  if (!BODY_CUE_STAGES.includes(stage)) {
    delete base.bodyCueSnapshot;
    return '';
  }
  const now = takeBodySnapshot(profile);
  const before = base.bodyCueSnapshot;
  base.bodyCueSnapshot = now;
  if (!before || typeof before !== 'object') {
    now.symptomsSeen = [...now.symptoms];
    return '';
  }
  const aware = suspectsPregnancy(profile);
  const parts = held && Array.isArray(held.parts) ? [...held.parts] : [];
  if (stage !== '产后恢复') {
    if (now.belly > (Number(before.belly) || 0) && now.belly >= 1) {
      parts.push(aware ? `肚子又大了一圈（${BELLY_SIZE_TIERS[now.belly][1]}）` : `小腹好像鼓起来了${getPregnancyBelief(profile) === 'unaware' ? '，她以为是胖了' : ''}`);
    }
    if (now.cup && now.bust > (Number(before.bust) || 0) && now.cup !== before.cup) parts.push(`胸部涨到${now.cup}罩杯，内衣紧了`);
    if (now.hipText && now.hip > (Number(before.hip) || 0) && now.hipText !== before.hipText) parts.push(`臀部变得${now.hipText}`);
    if (now.build > (Number(before.build) || 0) && now.buildText !== before.buildText) parts.push(`体重上来了，身形${now.buildText}`);
    const tightBefore = Array.isArray(before.tight) ? before.tight : [];
    for (const key of now.tight) if (!tightBefore.includes(key)) parts.push(PREG_FIT_CUE_TEXT[key]);
  }
  // 症状每天重掷：这次怀孕第一次出现才提，之后它再来来去去不提
  const seen = Array.isArray(before.symptomsSeen) ? before.symptomsSeen : [];
  const waited = held && Array.isArray(held.ids) ? held.ids : [];
  const freshIds = now.symptoms.filter((id) => !seen.includes(id));
  now.symptomsSeen = [...seen, ...freshIds];
  const toName = new Set(listSymptomsToName(profile).map((entry) => entry.id));
  const needPool = needsSomaticBandPool(profile) && freshIds.some((id) => id.startsWith('somatic:') && !waited.includes(id));
  if (needPool || freshIds.some((id) => toName.has(id) && !waited.includes(id))) {
    base.bodyCueHeld = { parts, ids: [...new Set([...waited, ...freshIds])] };
    return '';
  }
  const symptomPart = describeFreshSymptoms(profile, [...new Set([...waited, ...freshIds])]);
  if (symptomPart) parts.push(symptomPart);
  return buildBodyCueLine(name, profile, parts);
}

/** 经前症状（1.6.7）：进窗口后她在场的第一楼给一行；剧情优先只记下不给；还没命名的先压一轮等命名（同身体变化） */
function collectPmsCue(name, profile, density) {
  const pms = profile.base?.pms;
  if (!pms || pms.cued || profile.base.isHere === false || !getPmsKeys(profile).length) return '';
  if (density !== 'story' && !pms.held && listSymptomsToName(profile).some((entry) => entry.id.startsWith('pms:'))) {
    pms.held = true;
    return '';
  }
  pms.cued = true;
  delete pms.held;
  if (density === 'story') return '';
  return buildPmsCueLine(name, profile);
}

function buildPmsCueLine(name, profile) {
  return `经前：${name}这几天${describePmsSymptoms(profile).join('；')}（一笔即可）`;
}

/** 这一轮被压着等命名的角色名（追踪后的命名请求只需处理这些人） */
export function listHeldSymptomCueNames(chatState) {
  return Object.entries(chatState?.characters || {})
    .filter(([, character]) => character?.profile?.base?.bodyCueHeld || (character?.profile?.base?.pms?.held && !character.profile.base.pms.cued))
    .map(([name]) => name);
}

/**
 * 命名请求跑完（成功与否都调）：把这一轮压着的身体变化与经前那一行补进 narrativeCues。
 * 只补这两种，不重跑 updateNarrativeCues（事件与冷却已经消耗过）。回传补上的行。
 */
export function flushHeldSymptomCues(chatState) {
  if (!chatState) return [];
  const density = normalizeNarrativeDensity(chatState.narrativeDensity);
  const added = [];
  for (const [name, character] of Object.entries(chatState.characters || {})) {
    const profile = character?.profile;
    const base = profile?.base;
    if (!base) continue;
    const held = base.bodyCueHeld;
    if (held && typeof held === 'object') {
      delete base.bodyCueHeld;
      const parts = Array.isArray(held.parts) ? [...held.parts] : [];
      const symptomPart = describeFreshSymptoms(profile, Array.isArray(held.ids) ? held.ids : []);
      if (symptomPart) parts.push(symptomPart);
      const customSomatic = getCustomSomaticItem(profile.pregnant?.somatic, profile.somaticBandPool);
      if (customSomatic && Array.isArray(base.bodyCueSnapshot?.symptomsSeen)) {
        const slotId = `somatic:slot:${customSomatic.slot}`;
        if (!base.bodyCueSnapshot.symptomsSeen.includes(slotId)) base.bodyCueSnapshot.symptomsSeen.push(slotId);
      }
      const line = density === 'story' ? '' : buildBodyCueLine(name, profile, parts);
      if (line) added.push(line);
    }
    const pms = base.pms;
    if (pms?.held && !pms.cued) {
      pms.cued = true;
      delete pms.held;
      if (getPmsKeys(profile).length) added.push(buildPmsCueLine(name, profile));
    }
  }
  const couvadeLine = flushHeldCouvadeCue(chatState, { density, listOwn: listActiveSymptomEntries });
  if (couvadeLine) added.push(couvadeLine);
  if (added.length) chatState.narrativeCues = [...(Array.isArray(chatState.narrativeCues) ? chatState.narrativeCues : []), ...added];
  return added;
}

/**
 * 破水限制按胎囊分：单一胎囊沿用旧句；混合胚型、分囊多胎逐囊列出没破的，已破的另注可写，
 * 宫内孵出的卵胎生只说明它没有破水这一步，不遮蔽完整胎囊
 */
function describeRuptureRestriction(pregnant) {
  const status = getRuptureStatus(pregnant);
  if (!status.sacs.length) {
    if (status.hatched && !status.hiddenRuptured) return '腹中的卵胎生已在宫内破壳孵出、胎膜跟着蛋壳破了：这次不会破水，不要写破水、羊水流出';
    if (status.hatched || status.hiddenRuptured) return '';
    return Number(getPresentingAmnionDurability(pregnant)) > 0 ? '还没破水：不要写破水、羊水流出' : '';
  }
  if (status.single) return status.intact.length ? '还没破水：不要写破水、羊水流出' : '';
  if (!status.intact.length) return '';
  const notes = [];
  if (status.ruptured.length) notes.push(`${joinSacLabels(status.ruptured)}的胎囊已破水，那边的羊水照写`);
  else if (status.hiddenRuptured) notes.push('已有羊水流出可以照写');
  if (status.hatched) notes.push('宫内孵出的卵胎生没有破水这一步');
  return `${joinSacLabels(status.intact)}的胎囊还没破：不要写这${status.intact.length > 1 ? '几' : '一'}囊破水、流出羊水${notes.length ? `（${notes.join('；')}）` : ''}`;
}

/**
 * 限制（1.6.7）：系统还没结算的事，主线不能抢先写成已经发生。原本挂在 notify 里给主线，
 * 主线不再读 notify 后改由导演每楼给（不看密度，只要她在场）；工具指引仍留在 notify 给追踪模型
 */
function collectRestrictionCue(name, profile) {
  const base = profile.base;
  if (base.isHere === false) return '';
  const stage = String(base.stage || '');
  const parts = [];
  if (stage === '延产期') parts.push('在延产期：不会破水，也不会发动分娩');
  else if (['临产期', '逾期', '产兆前驱', '第一产程', '第二产程'].includes(stage)) {
    const rupture = describeRuptureRestriction(profile.pregnant || {});
    if (rupture) parts.push(rupture);
  }
  if (['临产期', '逾期', '产兆前驱', '第一产程'].includes(stage)) parts.push('还没到第二产程：不要写孩子经产道生下来（剖腹等手术产照剧情写）');
  if (!parts.length) return '';
  const countNote = parts.some((part) => /第\d+胎|老[大二三四五六七八九十]/.test(part)) ? describeCountNote(profile, countKnownFetuses(profile)) : '';
  return `限制：${name}${parts.join('；')}${countNote ? `（${countNote}）` : ''}`;
}

/** 追踪提醒逐囊版（混合胚型、分囊多胎）：没破的逐囊禁写并指向 fetusIndex，已破的照写 */
function describeRuptureReminders(female, stage, status) {
  const out = [];
  if (status.intact.length) {
    const labels = joinSacLabels(status.intact);
    const left = status.intact.map((sac) => `${Math.round(sac.durability)}%`).join('、');
    const canRupture = RUPTURE_ALLOWED_PRELABOR_STAGES.includes(stage) || ['第一产程', '第二产程'].includes(stage);
    const head = `${female}${labels}的胎囊尚未破水（膜耐性还有${left}）：禁止描写这${status.intact.length > 1 ? '几' : '一'}囊破水、羊水流出或羊膜破裂。`;
    out.push(head + (canRupture
      ? '若剧情确实需要破这一囊，必须先调用 bsAssistFetalPosition（action=rupture，fetusIndex 指那一胎），成功后才可如此描写'
      : stage === '延产期'
        ? '延产期间无法破水，也不会自然发动；剧情要结束延产，必须先调用 bsExtendPregnancy（action=induce）引产进入产兆前驱'
        : '此阶段无法破水，必须先进入产兆前驱'));
  }
  if (stage !== '第三产程') {
    if (status.ruptured.length) out.push(`${female}${joinSacLabels(status.ruptured)}的胎囊已破水`);
    else if (status.hiddenRuptured) out.push(`${female}已有羊水流出`);
  }
  if (status.hatched) out.push(`${female}腹中宫内孵出的卵胎生没有破水这一步，不要为它调用 bsAssistFetalPosition（action=rupture）`);
  return out;
}

/** 身体步调（1.7.6）：状态换了（含玩家在面板上设的）就给一次，之后靠角色状态里的 physiology；解除另走「刚刚发生」 */
function collectPaceCue(name, profile, seen, now) {
  const view = describePhysiology(profile, { now, gestationSpeed: getGestationEffectiveSpeed(profile), speciesSpeed: getGestationSpeciesSpeed(profile) });
  const key = view ? JSON.stringify([(profile.speedStates || []).map((item) => [item.name, describeSpeedAxes(item)]), profile.bio?.gestationModifierMultiplier, profile.bio?.gestationTargetDays, getLaborSpeed(profile), getNeedSpeed(profile)]) : '';
  if (!key) { delete seen[name]; return ''; }
  if (seen[name] === key) return '';
  seen[name] = key;
  return `步调：${name}的身体快慢与平常不同（${view.states.join('／')}）。照它写身体反应来得快或慢，不写倍率；原因是系统事实，她不一定知道`;
}

/** 等命名的伴侣与项目（命名请求用）；没有回 null */
export const getHeldCouvadeToName = (chatState) => getHeldCouvade(chatState, { listOwn: listActiveSymptomEntries });

/** 收一句伴孕反应的命名：长度与字元规则同症状风味 */
export function setCouvadeName(chatState, name, key, value) {
  return setCouvadeFlavor(chatState, name, key, cleanSymptomFlavor(value));
}

/** 给追踪模型的伴侣状态（只有剧情写明的事实） */
export const listPregnancyCompanions = (chatState) => describeCouvadeBonds(chatState);
/** 跨角色的妊娠认知（1.7.6），送提示词用；只有两人都在场、写过的才有 */
export const listPregnancyViews = (chatState, mode) => listPregnancyViewRows(chatState, { mode, visibleIndexOf: (name, id) => (chatState.characters?.[name]?.profile?.pregnant?.fetuses || []).filter(isFetusKnownToCharacter).findIndex((fetus) => fetus?.embryoId === id) });

/** 状态页的伴孕小标；开关关着回空 */
export function listCouvadeBadges(chatState, name) {
  return listCouvadeReactions(chatState, name, { listOwn: listActiveSymptomEntries }).map((item) => ({
    id: item.id, type: 'couvade', typeLabel: '伴孕', glyph: item.glyph, shortLabel: item.title, icon: item.icon, flavor: item.flavor, plain: item.plain,
    detail: `受${item.sources.join('、')}影响`,
    tooltip: `伴孕·${item.title}（受${item.sources.join('、')}影响）：${item.flavor ? `${item.flavor}｜` : ''}${item.plain}`,
  }));
}

/** 每轮追踪结束：算出这一楼的叙事提示，存在 chatState.narrativeCues（主线每次生成都读它） */
export function updateNarrativeCues(chatState, floor = 0) {
  if (!chatState) return [];
  const density = normalizeNarrativeDensity(chatState.narrativeDensity);
  const director = chatState.narrativeDirector && typeof chatState.narrativeDirector === 'object' ? chatState.narrativeDirector : {};
  const wasHere = { ...(director.wasHere || {}) };
  const pace = { ...(director.pace || {}) };
  const cues = [];
  const routine = [];
  for (const [name, character] of Object.entries(chatState.characters || {})) {
    const profile = character?.profile;
    // 系统结算的事件（1.6.7：破水、生产、流产、分娩前兆、月经来潮）：不看代谢，在场就给，给一次就清
    if (character?.initialized && profile?.base) {
      const events = Array.isArray(profile.base.narrativeEvents) ? profile.base.narrativeEvents : [];
      const here = profile.base.isHere !== false;
      if (here) for (const text of events) cues.push(`${BREAK_CUE_PREFIX}${text}`);
      delete profile.base.narrativeEvents;
      const laborCue = collectLaborCue(name, profile, density, floor, { hadEvent: here && events.length > 0 });
      if (laborCue) cues.push(laborCue);
      // 剧情优先只给已结算的事；身材变化是描写层的，平衡、沉浸才给
      const bodyCue = collectBodyCue(name, profile);
      if (bodyCue && density !== 'story') cues.push(bodyCue);
      const pmsCue = collectPmsCue(name, profile, density);
      if (pmsCue) cues.push(pmsCue);
      if (here) {
        const paceCue = collectPaceCue(name, profile, pace, Number(chatState.minutesPassed) || 0);
        if (paceCue) cues.push(paceCue);
      }
      const restriction = collectRestrictionCue(name, profile);
      if (restriction) cues.push(restriction);
    }
    if (!character?.initialized || !profile?.metabolism || profile.immune?.metabolism) continue;
    const present = profile.base?.isHere !== false;
    const returned = present && wasHere[name] === false;
    wasHere[name] = present;
    // 撑不住的系统事件：已经发生的事，正文要写到（不受密度与冷却限制，只给一次）；人不在场就不要求这一幕写，notify 仍留给追踪模型
    const breaks = Array.isArray(profile.metabolism.recentBreaks) ? profile.metabolism.recentBreaks : [];
    if (present) for (const text of breaks) cues.push(`${BREAK_CUE_PREFIX}${text}`);
    delete profile.metabolism.recentBreaks;
    cues.push(...collectHeldCues(name, profile, { present, returned }));
    if (!present || density === 'story') continue;
    const own = [];
    for (const key of HOLDABLE_NEEDS) {
      if (isMetabolismExempt(profile, key) || isNeedHeld(profile, key) || (key === 'flux' && !hasDerivedMetabolism(profile))) continue;
      if (getSelfCareLevel(profile) === 'enduring' && (SELF_CARE_GROUPS.some((group) => group.includes(key)) || key === 'flux')) continue;
      const level = getNeedLevel(profile, key);
      if (!levelAtLeast(level, '高')) continue;
      const cap = key === 'flux' ? getMetabolismCap(profile, 'flux', Number(profile.metabolism.flux) || 0) : (POOL_PARENT[key] ? getPoolCap(profile, key) : getMetabolismCap(profile, key));
      const value = key === 'flux' ? Math.abs(Number(profile.metabolism.flux) || 0) : Number(profile.metabolism[key]) || 0;
      own.push({ name, key, level, rank: levelRank(level), ratio: value / Math.max(1, cap) });
    }
    // 沉浸（1.6.7）：原本靠主线读 notify 每轮看到需求，主线不再读 notify 后改由导演每楼逐人给一行
    if (density === 'immersive') {
      if (own.length) cues.push(`需求：${name}${own.sort((a, b) => b.rank - a.rank || b.ratio - a.ratio).map((item) => `${ROUTINE_CUE_TEXT[item.key]}（${CUE_LEVEL_TEXT[item.level] || item.level}）`).join('、')}`);
    } else routine.push(...own);
  }
  const last = Number(director.lastRoutineCueFloor);
  if (density === 'balanced' && routine.length && (!Number.isFinite(last) || floor - last >= ROUTINE_CUE_FLOORS)) {
    const cue = pickRoutineCue(routine);
    if (cue) {
      cues.push(cue);
      director.lastRoutineCueFloor = floor;
    }
  }
  const lastMovement = Number(director.lastMovementCueFloor);
  if (density !== 'immersive' || !Number.isFinite(lastMovement) || floor - lastMovement >= IMMERSIVE_MOVEMENT_CUE_FLOORS) {
    const candidates = Object.entries(chatState.characters || {})
      .filter(([, character]) => character?.initialized && character.profile?.base && character.profile.base.isHere !== false)
      .map(([name, character]) => getMovementCueCandidate(name, character.profile, density, chatState.minutesPassed))
      .filter(Boolean);
    const cue = pickMovementCue(candidates, chatState.minutesPassed);
    if (cue) {
      cues.push(cue);
      director.lastMovementCueFloor = floor;
    }
  }
  const couvadeCue = collectCouvadeCue(chatState, { density, floor, listOwn: listActiveSymptomEntries });
  if (couvadeCue) cues.push(couvadeCue);
  chatState.narrativeDirector = { ...director, wasHere, ...(Object.keys(pace).length || director.pace ? { pace } : {}) };
  chatState.narrativeCues = cues;
  return cues;
}

/** 这一轮开始时就在等补写的（角色名:编号） */
function collectPendingRoutineIds(chatState) {
  const ids = new Set();
  for (const [name, character] of Object.entries(chatState?.characters || {})) {
    for (const event of Array.isArray(character?.profile?.pregnant?.fetalEvents) ? character.profile.pregnant.fetalEvents : []) {
      if (event?.origin === 'routine' && event.pending) ids.add(`${name}:${event.id}`);
    }
  }
  return ids;
}

/** 每轮追踪结束：这一轮之前就在等、这一轮还是没补的算一轮，满了换成通用句（这一轮才产生的不算） */
export function ageRoutineFetalEvents(chatState, pendingBefore = null) {
  for (const [name, character] of Object.entries(chatState?.characters || {})) {
    const pregnant = character?.profile?.pregnant;
    if (!pregnant || !Array.isArray(pregnant.fetalEvents)) continue;
    for (const event of pregnant.fetalEvents) {
      if (event?.origin !== 'routine' || !event.pending) continue;
      if (pendingBefore && !pendingBefore.has(`${name}:${event.id}`)) continue;
      event.pendingRounds = (Number(event.pendingRounds) || 0) + 1;
      if (event.pendingRounds >= ROUTINE_FILL_ROUNDS) {
        event.content = `（镜头外 ${event.routine?.span || ''}）${ROUTINE_FALLBACK_TEXT}`;
        event.pending = false;
        delete event.pendingRounds;
      }
    }
  }
}

/** 见底警告中的提醒（每轮由 updateAdvisoryNotify 重算，回升后自动消失）；角色还不知道的那一胎不点名 */
function describeFetalHealthWarning(profile, female) {
  const fetuses = Array.isArray(profile?.pregnant?.fetuses) ? profile.pregnant.fetuses : [];
  const pending = fetuses.filter((fetus) => isImplantedFetus(fetus) && fetus.healthWarned);
  if (pending.length === 0) return '';
  const stage = String(profile?.base?.stage || '');
  const outcome = profile?.immune?.miscarriage || !['胚前期', '孕早期', '孕中期', '孕晚期', '临产期', '逾期'].includes(stage) ? ''
    : (isFirstTrimesterStage(stage) || stage === '孕中期')
      ? (getImplantedFetuses(profile).length > pending.length ? '停止发育、被母体吸收' : '流产')
      : '早产';
  const visible = fetuses.filter(isFetusKnownToCharacter);
  const names = pending.filter((fetus) => visible.includes(fetus)).map((fetus) => `第${visible.indexOf(fetus) + 1}胎`);
  const who = names.length > 0 && names.length === pending.length ? `腹中${names.join('、')}` : '腹中胎儿';
  return `${female}${who}的健康已到危急${outcome ? `，下一次周结算仍未好转就会${outcome}` : ''}；休养、进补、治疗与照顾好需求能让它回升`;
}

/**
 * 见底中断：连续两次周结算见底的胎儿。孕早中期单胎（或全部见底）流产、多胎只吸收那一胎，
 * 孕晚期起早产（进产兆前驱）。流产免疫、延产期与其他阶段不中断，健康停在 1%。
 */
/**
 * 流产、堕胎进产后恢复前（清空妊娠之前）调用：泌乳照怀到哪里、怀了几个算。
 * 分娩另由 recordDeliveredBulk 写胎数并清掉比例。
 */
function markPregnancyLossLactation(profile) {
  const base = profile.base || (profile.base = {});
  const lost = getImplantedFetuses(profile).filter((fetus) => !(fetus.nestedInEmbryoId && !fetus.nestedReleased)).length;
  base.postpartumCount = Math.max(1, lost);
  base.postpartumMilkScale = Math.round(clampNumber(clampNumber(profile.pregnant?.effectivePregnantDays, 0, 9999, 0) / DUE_DATE_DAYS, 0, 1, 0) * 1000) / 1000;
}

/**
 * 胚前期整个妊娠结束（流产、堕胎、全有或全无判死）：不进产后恢复，那次出血就当晚来的月经，
 * 直接从月经期第 0 天开始新的一轮。身体没长过、不涨奶，也没有产后宫缩；经验由呼叫端照记。
 */
function endEmbryonicPregnancyAsMenses(profile, runtime) {
  const base = profile.base || (profile.base = {});
  const previousStage = String(base.stage || '');
  clearPregnancyState(profile);
  restorePregnancyPhysiology(profile, runtime || {});
  delete profile.pregnant?.postpartumBody;
  base.stage = '月经期';
  base.days = 0;
  base.eggs = 0;
  base.spermContacts = (base.spermContacts || []).map((source) => ({ ...source, value: 0 }));
  profile.base = base;
  refreshCognition(profile);
  const cooldown = profile.cooldown || {};
  profile.cooldown = { ...cooldown, ...nextOrgasmOvulationCooldown('月经期', cooldown),
    naturalOvulationUsed: shouldResetNaturalOvulation('月经期') ? false : Boolean(cooldown.naturalOvulationUsed) };
  syncPsychologyLifecycle(profile, previousStage, true);
}

function applyFetalHealthCrisis(profile, runtime, female) {
  const base = profile?.base || {};
  const pregnant = profile?.pregnant || {};
  const fetuses = Array.isArray(pregnant.fetuses) ? pregnant.fetuses : [];
  const collapsed = fetuses.filter((fetus) => isImplantedFetus(fetus) && fetus.healthCollapsed);
  if (collapsed.length === 0) return { changed: false };
  const stage = String(base.stage || '');
  const notify = profile.notify || {};
  const visible = fetuses.filter(isFetusKnownToCharacter);
  const hold = (message) => {
    for (const fetus of collapsed) {
      delete fetus.healthCollapsed;
      fetus.health = Math.max(Number(fetus.health) || 0, 100 * FETAL_HEALTH_FLOOR_RATIO);
    }
    if (message) profile.notify = { ...notify, secondly: message };
    return { changed: false };
  };
  if (profile?.immune?.miscarriage) return hold(`${female}腹中胎儿的健康见底，但受到保护，依旧留着`);
  if (!['胚前期', '孕早期', '孕中期', '孕晚期', '临产期', '逾期'].includes(stage)) return hold('');
  // 1.7.2 同胞相残的危机：吃子宫乳的幼体见底、仍缺乳、拿不到伴生卵，旁边有健康平稳的幼体——
  // 只记危机、留在原地（不移除、不给取食收益）；之后只有主线 action=devour 重验通过才执行
  const inCrisis = collapsed.filter((fetus) => findBroodCrisisPair(profile, fetus));
  if (inCrisis.length) {
    const [victim] = inCrisis;
    getUterineMilkLedger(pregnant).crisis = { victim: Number(victim.embryoId), eater: Number(findBroodCrisisPair(profile, victim).embryoId), at: wombClockMinutes };
    for (const fetus of inCrisis) {
      delete fetus.healthCollapsed;
      fetus.health = Math.max(Number(fetus.health) || 0, 100 * FETAL_HEALTH_FLOOR_RATIO);
    }
    profile.notify = { ...notify, secondly: `${female}腹中饿极了的幼体挤成一团躁动不安，下腹一阵阵发紧——再不让它们吃上东西，里面恐怕会出事` };
    noteNarrativeEvent(profile, `${female}腹中的幼体饿得躁动不安，挤成一团`);
    if (inCrisis.length === collapsed.length) return { changed: false, broodCrisis: true };
    return applyFetalHealthCrisis(profile, runtime, female);
  }

  if (isFirstTrimesterStage(stage) || stage === '孕中期') {
    // 宿主没了，还套在它体内的那一胎也活不下来；没有着床的胎儿留下就是整个流产
    const survivors = dropFetusesWithEnclosed(fetuses, collapsed);
    if (survivors.some(isImplantedFetus)) {
      const known = collapsed.filter((fetus) => visible.includes(fetus)).map((fetus) => `第${visible.indexOf(fetus) + 1}胎`);
      pregnant.fetuses = survivors;
      pregnant.fetusesCount = pregnant.fetuses.length;
      updateFetalEnergyDrain(profile);
      applyPregnancyPhysiology(profile, runtime || {});
      profile.notify = {
        ...notify,
        // 角色还不知道的那一胎不能因吸收而曝光
        secondly: known.length === collapsed.length
          ? `${female}腹中${known.join('、')}停止发育，被母体吸收了`
          : `${female}下腹隐隐作痛，有少量出血`,
      };
      noteNarrativeEvent(profile, `${female}下腹隐隐作痛，有少量出血`);
      return { changed: true, absorbed: collapsed.length };
    }
    const experience = profile.experience || {};
    experience.miscarriageExperience = clampNumber(experience.miscarriageExperience, 0, 999, 0) + 1;
    if (stage === '胚前期') {
      // 清空妊娠之前先取她的认知；正文只写体感，流产是系统事实、不替她下诊断
      const aware = suspectsPregnancy(profile);
      endEmbryonicPregnancyAsMenses(profile, runtime);
      profile.experience = experience;
      profile.notify = { ...notify, firstly: `${female}进入了月经期`, secondly: `${female}腹中的胚胎停止发育，随这次出血流掉了，像一次晚来、量多一些的月经` };
      noteNarrativeEvent(profile, aware
        ? `${female}下身出血，比平常晚，量也多一些（系统事实：早期流产，胚胎随血流掉了；她认为自己怀孕，但还没有人告诉她流产，照她的理解写）`
        : `${female}的月经来了，比平常晚，量也多一些`);
      return { changed: true, miscarried: true };
    }
    const recoveryDays = settlePostpartumRecoveryDays(profile, { miscarriage: true });
    markPregnancyLossLactation(profile);
    clearPregnancyState(profile);
    restorePregnancyPhysiology(profile, runtime || {});
    assignPostpartumRecoveryDays(profile, recoveryDays);
    base.stage = '产后恢复';
    base.days = 0;
    profile.experience = experience;
    profile.notify = { ...notify, firstly: `${female}进入了产后恢复`, secondly: `${female}腹中胎儿的健康衰竭，流产了` };
    noteNarrativeEvent(profile, `${female}流产了：腹部绞痛、下身大量出血`);
    return { changed: true, miscarried: true };
  }
  for (const fetus of collapsed) delete fetus.healthCollapsed;
  enterProdromalStage(profile, female, stage, `${female}腹中胎儿的健康衰竭，提早出现了分娩前兆`);
  return { changed: true, preterm: true };
}

// 足月自然发动：宫压过上限一半先示警，下次推进仍未缓解就进入产兆前驱（applyPressureCrisis；66% 则当下发动）。孕晚期改成照超出的量掷机率（1.5.3）。
// 参数用真实引擎逐日推进校准（人类单胎、剧情完全不碰宫压）：中位 39 周 6 天，九成落在 38 周 5 天～42 周 1 天，
// 约 6% 拖到 42 周；双胎中位约 38 周 5 天、三胎约 38 周 2 天。发动体质抽到下限时约 43 周多也会发动。
// 剧情推高宫压只会更早
const TERM_READINESS_MEDIAN = 2.3;
const TERM_READINESS_SPREAD = 0.5;
// 临产期内每过 14 个有效日，累积速度多一倍；满 42 周后再乘 2
const TERM_PRESSURE_RAMP_DAYS = 14;
const POSTTERM_PRESSURE_MULTIPLIER = 2;

// 分娩时钟（1.7.1）：供养器官发出的足月讯号。讯号比＝Σ 各器官（效率 × 完整度，共用的算 √胎数块）÷ 种族正常窩数，
// 发动孕日＝足月 × 讯号比^(−k)。比正常窝大往前（k 0.15），比正常窝小只略晚（k 0.05，最多约 5%）；
// 卵生每颗蛋讯号 1、k 一律 0.05，主要靠撑大那条路提前。卵胎生到 1.7.2 前卵黄当胎盘、效率取 1。
// 不存累积量：把孕日平移成「时钟孕日」，宫压照原本的时间表从时钟 37 周起累积
const LABOR_CLOCK_DUE_DAYS = 280;
const LABOR_CLOCK_K_LARGE = 0.11;
const LABOR_CLOCK_K_SMALL = 0.05;
const LABOR_CLOCK_K_EGG = 0.05;
const LABOR_CLOCK_STAGES = Object.freeze(['孕晚期', '临产期', '逾期']);
// 保胎（只撑到 42 周：防早产，不是延产）：「比足月提前」的那段打折（中效提前 20 天变 14 天），
// 撑大那条路的宫压累积也乘同一个倍率；42 周后两者都照常
const AMNION_CLOCK_UNTIL_DAYS = POSTTERM_START_DAYS;

/** 足月讯号：{ ratio, k }；没有着床的胎时 null */
export function getLaborSignal(profile) {
  const pregnant = profile?.pregnant;
  const all = Array.isArray(pregnant?.fetuses) ? pregnant.fetuses : [];
  const fetuses = all.filter((fetus) => !fetus?.pendingImplantation && !getEnclosingHost(fetus, all));
  if (!fetuses.length) return null;
  const { baseline, brood, eggs } = getLaborBranches(profile, fetuses);
  const signal = baseline + brood.length + eggs.length;
  const ratio = signal / Math.max(1, getNormalLitterSize(profile?.base?.race, profile?.base?.bloodline));
  const eggOnly = eggs.length > 0 && !brood.length && fetuses.every(f => getOrganOfFetus(pregnant, f)?.kind === 'yolk');
  const k = eggOnly ? LABOR_CLOCK_K_EGG : ratio > 1 ? LABOR_CLOCK_K_LARGE : LABOR_CLOCK_K_SMALL;
  return { ratio, k };
}

function getLaborBranches(profile, fetuses) {
  const pregnant = profile.pregnant;
  const brood = [], eggs = [];
  const seen = new Set();
  let baseline = 0;
  for (const organ of getNutrients(pregnant)) {
    if (organ.state === 'detached') continue;
    const members = fetuses.filter(f => !seen.has(f) && organ.embryoIds.includes(Number(f.embryoId)));
    if (!members.length) continue;
    if (organ.kind === 'yolk') {
      for (const fetus of members) {
        if (seen.has(fetus)) continue;
        if (isOvoviviFetus(fetus) || organ.state === 'depleted' || organ.integrity <= 0) {
          brood.push(fetus);
          seen.add(fetus);
          continue;
        }
        const unit = getDeliveryUnit(fetuses, fetus, pregnant);
        unit.forEach(member => seen.add(member));
        const egg = getEggDetails(profile, unit);
        eggs.push({ embryoId: fetus.embryoId, sacId: getSacId(fetus) || null, maturity: egg.maturity });
      }
      continue;
    }
    members.forEach(f => seen.add(f));
    const output = clampNumber(organ.efficiency, 0, 2, 1) * clampNumber(organ.integrity, 0, 1, 1);
    if (organ.kind === 'placenta') baseline += output * Math.sqrt(members.length);
  }
  baseline += calculateAmorphousLaborSignal({ organs: getNutrients(pregnant), fetuses }).signal;
  baseline += fetuses.length - seen.size;
  return { baseline, brood, eggs };
}

// 兼容旧调用名。按各路原始讯号加权，只修正自然宫压。
export function getOvoviviTermMultiplier(profile) {
  const pregnant = profile?.pregnant;
  const all = Array.isArray(pregnant?.fetuses) ? pregnant.fetuses : [];
  const present = all.filter(f => isImplantedFetus(f) && !getEnclosingHost(f, all));
  if (!present.length) return 1;
  const { baseline, brood, eggs } = getLaborBranches(profile, present);
  const signals = brood.map(fetus => getOvoviviSignal({
    ownDays: getOwnDays(pregnant, fetus), shape: getFetusGrowthShape(profile, fetus),
    hatched: isHatchedInUtero(pregnant, fetus), reserve: Number(getOrganOfFetus(pregnant, fetus)?.reserve) || 0,
  }));
  const maternalDays = Number(pregnant.effectivePregnantDays) || 0;
  return getMixedTermMultiplier([
    { signal: baseline, multiplier: 1 },
    { signal: brood.length, multiplier: Math.max(getBroodMultiplier(signals), getPosttermFloor(maternalDays)) },
    getEggClockMultiplier({ eggs, maternalDays }),
  ]);
}

/** 时钟比足月提前（负）或延后（正）几个有效日 */
export function getLaborClockShift(profile) {
  const signal = getLaborSignal(profile);
  if (!signal || !(signal.ratio > 0)) return 0;
  return LABOR_CLOCK_DUE_DAYS * (signal.ratio ** -signal.k - 1);
}

/** 时钟孕日：有效孕日扣掉平移 */
function getLaborClockDays(profile, effectiveDays = profile?.pregnant?.effectivePregnantDays) {
  const days = clampNumber(effectiveDays, 0, 9999, 0);
  const shift = getLaborClockShift(profile);
  const amnion = shift < 0 && days < AMNION_CLOCK_UNTIL_DAYS ? (amnionProtection(profile)?.clockFactor ?? 1) : 1;
  return days - shift * amnion;
}

/** 时钟已到 37 周、可以照足月方式发动：临产期、逾期一律算；孕晚期要时钟提前到了才算（这时发动就是早产） */
function isTermOnsetStage(profile, stage = String(profile?.base?.stage || '')) {
  if (stage === '临产期' || stage === '逾期') return true;
  return stage === '孕晚期' && getLaborClockDays(profile) >= TERM_START_DAYS;
}

function randomStandardNormal(random = Math.random) {
  const u = Math.max(Number.EPSILON, random());
  const v = Math.max(Number.EPSILON, random());
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

// 发动体质的等级修正只往早偏移：基础体能 1–2 级、情绪反应 6–7 级时提早。
const VITALITY_LEVEL_READINESS = Object.freeze({ 1: 1.6, 2: 1.3 });
const PSY_STRESS_LEVEL_READINESS = Object.freeze({ 6: 1.25, 7: 1.5 });

function getTermReadinessAnchor(pregnant) {
  const fetuses = Array.isArray(pregnant?.fetuses) ? pregnant.fetuses : [];
  return fetuses.map((fetus) => fetus?.embryoId).find((id) => id !== null && id !== undefined) ?? null;
}

/** 已抽好的发动体质；这次妊娠还没抽时回 null */
function peekTermReadiness(pregnant) {
  const stored = pregnant?.termReadiness;
  if (!stored || typeof stored !== 'object' || !(pregnant.fetuses || []).length) return null;
  const value = Number(stored.value);
  return Number.isFinite(value) ? value : null;
}

/**
 * 这一胎的「发动体质」：每次妊娠抽一次，决定不靠剧情时大概几周发动，抽的当下套上活力与情压等级。
 * 同次妊娠固定；减胎或换位不重抽。结束妊娠由 clearPregnancyState 清除，注册新妊娠也重置。
 */
export function ensureNaturalNoticeSample(profile, config = {}) {
  const pregnant = profile?.pregnant;
  const fetuses = pregnant?.fetuses || [];
  if (!pregnant || !fetuses.some((x) => !x.pendingImplantation) || !isTruePregnancyStage(profile.base?.stage)) return null;
  if (!pregnant.noticeSample) {
    const prior = pregnant.experienceBeforePregnancy || experienceSnapshot(profile.experience, true);
    pregnant.experienceBeforePregnancy = prior;
    pregnant.noticeSample = { z: randomStandardNormal(), vitalityLevel: profile.base?.vitalityLevel,
      psyStressLevel: profile.base?.psyStressLevel, experience: prior, config: normalizeReproductiveSettings(config),
      obstetricOffsetDays: getImplantationGestation(profile).offsetDays };
  }
  return pregnant.noticeSample;
}

function getTermReadiness(profile) {
  const pregnant = profile?.pregnant || {};
  const stored = peekTermReadiness(pregnant);
  if (stored !== null) return stored;
  const base = profile?.base || {};
  const levelFactor = (VITALITY_LEVEL_READINESS[Math.round(Number(base.vitalityLevel))] || 1)
    * (PSY_STRESS_LEVEL_READINESS[Math.round(Number(base.psyStressLevel))] || 1);
  const rolled = TERM_READINESS_MEDIAN * Math.exp(TERM_READINESS_SPREAD * randomStandardNormal()) * levelFactor * experienceFactor(pregnant.experienceBeforePregnancy || experienceSnapshot(profile.experience, true), pregnant.noticeSample?.config || normalizeReproductiveSettings(), 'labor');
  const value = clampNumber(rolled, 0.5, 15, TERM_READINESS_MEDIAN);
  pregnant.termReadiness = { embryoId: getTermReadinessAnchor(pregnant), value };
  return value;
}

/**
 * 37 周起宫压按肚子实际装的量自行累积（与孕肚大小同一个胎量，不除承载耐受，
 * 否则高耐受的龙娘要拖到 46 周），越接近、越超过预产期累积越快
 */
function applyTermPressure(profile, tick, female) {
  const base = profile?.base || {};
  const stage = String(base.stage || '');
  if (!LABOR_CLOCK_STAGES.includes(stage) || tick.passedDays <= 0) return;

  const pregnant = profile?.pregnant || {};
  const effectivePregnantDays = clampNumber(pregnant.effectivePregnantDays, 0, 9999, 0);
  const clockDays = getLaborClockDays(profile, effectivePregnantDays);
  const gestationSpeed = clampNumber(getGestationEffectiveSpeed(profile), 0, GESTATION_SPEED_MAX, 1);
  const elapsed = Math.min(tick.passedDays * gestationSpeed, Math.max(0, clockDays - TERM_START_DAYS));
  if (elapsed <= 0) return;
  const midpointDays = clockDays - elapsed / 2;
  const ramp = 1 + Math.max(0, midpointDays - TERM_START_DAYS) / TERM_PRESSURE_RAMP_DAYS;
  const postTerm = stage === '逾期' || midpointDays >= POSTTERM_START_DAYS ? POSTTERM_PRESSURE_MULTIPLIER : 1;
  const amnion = effectivePregnantDays < AMNION_CLOCK_UNTIL_DAYS ? (amnionProtection(profile)?.clockFactor ?? 1) : 1;
  const increment = getFetalBulk(profile) * getTermReadiness(profile) * ramp * postTerm * amnion * elapsed * getOvoviviTermMultiplier(profile);
  const pressureCap = getUterinePressureCap(profile);
  base.uterinePressure = clampNumber((base.uterinePressure || 0) + increment, 0, pressureCap, base.uterinePressure || 0);
  profile.base = base;
  if (stage === '逾期') {
    profile.notify = {
      ...(profile.notify || {}),
      secondly: `${female}已逾期，宫缩压力持续增强`,
    };
  }
}

function applyNaturalMetabolismRecovery(profile, tick) {
  const immune = profile?.immune || {};
  const metabolism = profile?.metabolism || {};
  if (immune.metabolism) {
    metabolism.excretion = 0;
    metabolism.hunger = 0;
    for (const pool of ['urine', 'stool', 'food', 'thirst']) metabolism[pool] = 0;
    metabolism.sleep = 0;
    metabolism.flux = 0;
    metabolism.milk = 0;
    metabolism.odor = 0;
    metabolism.companionship = 0;
    profile.metabolism = metabolism;
    return;
  }
  applyDerivedMetabolismExemptions(profile);

  // 1.5.4 起需求与极性需求都不再每天自动回落：照常生活交给 settleRoutineNeeds（一次推进很久、或人不在场）
  void tick;
}

function applyWeeklyMetabolismRoutine(profile, tick, options = {}) {
  if (profile?.immune?.metabolism) return;
  const metabolism = profile.metabolism || {};
  // 1.5.4 起每周不再清臭意、扣伴意：照常生活交给 settleRoutineNeeds
  if (options.enteredFollicular && !canProduceMilk({ ...profile, base: { ...(profile.base || {}), stage: options.stage } })) {
    metabolism.milk = 0;
  }
  applyDerivedMetabolismExemptions(profile);
  profile.metabolism = metabolism;
}

function applyMetabolismFromVitality(profile, changeValue) {
  const immune = profile?.immune || {};
  const metabolism = profile?.metabolism || {};
  const base = profile?.base || {};
  if (immune.metabolism || !changeValue) return;

  const stressMultiplier = clampNumber(1 + ((clampNumber(base.psyStress, 0, 200, 100) - 100) / 200), 0.5, 1.5, 1.0);
  const delta = Math.abs(Number(changeValue) || 0) * stressMultiplier;
  if (delta <= 0) return;

  if (hasDerivedMetabolism(profile)) {
    const direction = getDerivedFluxDirection(metabolism.flux, Math.sign(Number(changeValue) || 1));
    const acceleration = getActiveAccelerationMultiplier(profile, 'flux', Number(metabolism.flux) || direction);
    const fluxCap = getMetabolismCap(profile, 'flux', Number(metabolism.flux) || direction);
    metabolism.flux = clampNumber((Number(metabolism.flux) || 0) + (delta * direction * acceleration), -fluxCap, fluxCap, metabolism.flux || 0);
    profile.metabolism = metabolism;
  }

  if (changeValue > 0) {
    addPoolValue(profile, 'urine', delta);
    addPoolValue(profile, 'stool', delta * 0.5);
  } else {
    addPoolValue(profile, 'thirst', delta);
    addPoolValue(profile, 'food', delta * 0.7);
    addMetabolismValue(profile, 'sleep', delta, 0, 150);
  }
  applyDerivedMetabolismExemptions(profile);
}

function getMetabolismLevel(value, cap = BASE_METABOLISM_CAP) {
  const scale = Math.max(1, Number(cap) || BASE_METABOLISM_CAP) / BASE_METABOLISM_CAP;
  if (value >= 125 * scale) return '爆';
  if (value >= 100 * scale) return '满';
  if (value >= 75 * scale) return '高';
  if (value >= 50 * scale) return '中';
  if (value >= 25 * scale) return '低';
  return '无';
}

/** 尿意、便意各自的分級（外陰圖用，1.6.0）：0 平常、1 满、2 爆；免除代谢或没有这一池时是 0 */
export function getExcretionUrgency(profile) {
  const metabolism = profile?.metabolism || {};
  const level = (key) => {
    if (metabolism[key] === undefined || isMetabolismExempt(profile, 'excretion')) return 0;
    const text = getMetabolismLevel(Number(metabolism[key]) || 0, getMetabolismCap(profile, key));
    return text === '爆' ? 2 : text === '满' ? 1 : 0;
  };
  return { urine: level('urine'), stool: level('stool') };
}

function getDerivedFluxLevel(value, cap = BASE_METABOLISM_CAP) {
  return getMetabolismLevel(Math.abs(Number(value) || 0), cap);
}

/** 主线用的需求分级（1.5.3）：数值换成与通知同一套字，按各需求的实际容量判定；免疫的需求不列 */
export function getNarrativeNeedLevels(profile) {
  const metabolism = profile?.metabolism || {};
  const levels = {};
  for (const key of ['excretion', 'hunger', 'sleep', 'milk', 'odor', 'companionship']) {
    if (metabolism[key] === undefined || isMetabolismExempt(profile, key)) continue;
    const level = getMetabolismLevel(Number(metabolism[key]) || 0, getMetabolismCap(profile, key));
    // 泄意、食意（1.5.4）：中以上且有明显主导时标出是哪一池
    levels[key] = NEED_POOLS[key] && ['中', '高', '满', '爆'].includes(level) && metabolism[`${key}Lead`] && metabolism[`${key}Lead`] !== 'both'
      ? `${level}（${getNeedLeadLabel(metabolism, key)}）`
      : level;
  }
  if (hasDerivedMetabolism(profile) && metabolism.flux !== undefined) {
    const flux = Number(metabolism.flux) || 0;
    const level = getDerivedFluxLevel(flux, getMetabolismCap(profile, 'flux', flux));
    if (level !== '无') levels.flux = `${getDerivedFluxNeedLabel(flux)}:${level}`;
  }
  return levels;
}

function getDerivedFluxNeedLabel(value) {
  return (Number(value) || 0) >= 0 ? '正极释放需求' : '负极释放需求';
}

// 照料点数来自需求：在「高」时处理到「无」+1（1.6.2 起在「中」处理到「无」+0.5），拖到「爆」−1、停在爆每满 24 小时再 −1（点数再按种族归一化），
// 再由 addNutrition 换成胎儿健康。「满」是中性区；产程中已无周结算，计分到产兆前驱为止。
const NUTRITION_NEED_KEYS = Object.freeze(['excretion', 'hunger', 'sleep', 'milk', 'odor', 'companionship']);
const NUTRITION_BURST_REPEAT_MINUTES = 24 * 60;

function canScoreNutrition(profile) {
  if (profile?.immune?.metabolism) return false;
  const stage = String(profile?.base?.stage || '');
  if (!PREGNANCY_STAGES.includes(stage) && stage !== '产兆前驱') return false;
  return Array.isArray(profile?.pregnant?.fetuses) && profile.pregnant.fetuses.length > 0;
}

/** 当前参与计分的需求及其等级；flux 按绝对值、按当前极性的容量判定 */
function getNutritionNeedLevels(profile) {
  const metabolism = profile?.metabolism || {};
  const levels = {};
  for (const key of NUTRITION_NEED_KEYS) {
    if (isMetabolismExempt(profile, key)) continue;
    levels[key] = getMetabolismLevel(Number(metabolism[key]) || 0, getMetabolismCap(profile, key));
  }
  if (hasDerivedMetabolism(profile)) {
    const flux = Number(metabolism.flux) || 0;
    levels.flux = getDerivedFluxLevel(flux, getMetabolismCap(profile, 'flux', flux));
  }
  return levels;
}

/**
 * 每次计分的点数先归一化，让不同种族照顾得一样好就得到一样的结果：
 * - 需求项数：衍生类型抵免掉的需求越多，计分机会越少，按 6 项折算；
 * - 加分再除以 (1 + 胎儿胃口)：怀得越重需求涨得越快、处理机会越多，不除的话反而最容易养出巨胎。
 *   1.5.4 起除的是胃口（胎儿负荷 × 索取），不再含承载耐受：孕期需求的速度已经不看耐受。
 *   扣分按天计，不受需求速度影响，不必再除。
 */
function getNutritionPointScale(levels) {
  const count = Math.max(1, Object.keys(levels).length);
  return NUTRITION_NEED_KEYS.length / count;
}

/**
 * 处理加分：处理前在「高」、处理后降到「无」。
 * 门槛压到「无」是防刷：处理一半就算的话，需求回升周期短，频繁半处理比处理干净更划算。
 * 不需要另存上膛旗标——要再拿一次，需求必须先重新涨回「高」。
 */
function applyNutritionReliefGain(profile, levelsBefore) {
  if (!canScoreNutrition(profile)) return 0;
  const levelsAfter = getNutritionNeedLevels(profile);
  // 1.6.2：「爆」之前处理掉都算照料——处理前在「高」一份、在「中」半份（勤快的人不该比一般人养得差）
  let count = 0;
  let handled = 0;
  for (const [key, before] of Object.entries(levelsBefore)) {
    if (levelsAfter[key] !== '无') continue;
    const point = before === '高' ? 1 : before === '中' ? 0.5 : 0;
    handled += point;
    // 慢积中的那一项处理机会变少，加分除回来（1.7.6）
    count += point * getBoonCareFactor(profile, key);
  }
  if (count === 0) return 0;
  addBoonCare(profile, 'good', handled);
  // 1.5.4：除以胎儿的胃口而不是耗能——孕期需求涨多快看胃口（不含承载耐受），除数跟着它
  return addNutrition(profile, count * getNutritionPointScale(levelsAfter) / (1 + getPregnancyAppetite(profile)));
}

/**
 * 进入爆的扣分与来源无关：任何改动需求的操作结束后扫一次。
 * nutritionBurst 是 {需求: 距上次扣分的分钟数}，只记「已扣过、仍停在爆」的需求；
 * 降到爆以下即移除、重新上膛。停在爆的时长由时间推进累加（accrueNutritionBurst）。
 * 不能计分的阶段只同步不扣分，着床当下已在爆的需求因此不会被追扣；
 * 从未同步过（没有 nutritionBurst）的角色第一次也只建档。
 */
function syncNutritionBurst(profile) {
  if (!profile || profile?.immune?.metabolism) return 0;
  const pregnant = profile.pregnant;
  if (!pregnant || typeof pregnant !== 'object') return 0;
  const levels = getNutritionNeedLevels(profile);
  const previous = pregnant.nutritionBurst && typeof pregnant.nutritionBurst === 'object' ? pregnant.nutritionBurst : null;
  const scoring = canScoreNutrition(profile) && previous !== null;
  const next = {};
  let charged = 0;
  for (const key of Object.keys(levels)) {
    if (levels[key] !== '爆') continue;
    if (previous && Object.hasOwn(previous, key)) {
      next[key] = clampNumber(previous[key], 0, NUTRITION_BURST_REPEAT_MINUTES, 0);
    } else {
      next[key] = 0;
      if (scoring) charged += 1;
    }
  }
  pregnant.nutritionBurst = next;
  if (charged === 0) return 0;
  addBoonCare(profile, 'bad', charged);
  return addNutrition(profile, -charged * getNutritionPointScale(levels));
}

/**
 * 停在爆的时长。只累加推进前就已扣过、推进后仍在爆的需求——
 * 这一轮才冲进爆的，由随后的 syncNutritionBurst 扣第一次并从 0 起算。
 */
function accrueNutritionBurst(profile, deltaMinutes) {
  if (!profile || profile?.immune?.metabolism || !(deltaMinutes > 0)) return 0;
  const pregnant = profile.pregnant;
  const burst = pregnant?.nutritionBurst;
  if (!burst || typeof burst !== 'object') return 0;
  const levels = getNutritionNeedLevels(profile);
  const scoring = canScoreNutrition(profile);
  let charged = 0;
  for (const key of Object.keys(burst)) {
    if (levels[key] !== '爆') continue;
    let minutes = clampNumber(burst[key], 0, NUTRITION_BURST_REPEAT_MINUTES, 0) + deltaMinutes;
    const repeats = Math.floor(minutes / NUTRITION_BURST_REPEAT_MINUTES);
    minutes -= repeats * NUTRITION_BURST_REPEAT_MINUTES;
    burst[key] = minutes;
    // 单次推进超过 7 天只扣 7 天份：长时间跳过代表镜头外照常生活，要写成疏于照料就分段推进
    if (scoring) charged += Math.min(repeats, FETAL_BURST_MAX_DAYS_PER_PASS);
  }
  if (charged === 0) return 0;
  addBoonCare(profile, 'bad', charged);
  return addNutrition(profile, -charged * getNutritionPointScale(levels));
}

function syncAllNutritionBurst(chatState) {
  for (const character of Object.values(chatState?.characters || {})) {
    if (character?.profile) syncNutritionBurst(character.profile);
  }
}

/** 这一次工具调用的描写密度（applyToolCall 开头从 chatState 取）：提醒照它决定送哪些需求 */
let activeNarrativeDensity = 'balanced';

const HELD_NEED_LABELS = Object.freeze({ ...POOL_LABELS, sleep: '困意', milk: '乳意', odor: '臭意', companionship: '伴意' });

/**
 * 需求提醒（1.6.2 叙事导演）：日常需求在镜头外自理，不再推「应优先处理」。
 * 只提忍着的需求（到高以上，附原因）与到爆的需求；「沉浸」维持旧写法（每项到高都提）。
 */
function describeNeedReminders(profile, female) {
  const reminders = [];
  const parts = [];
  for (const key of HOLDABLE_NEEDS) {
    if (isMetabolismExempt(profile, key) || (key === 'flux' && !hasDerivedMetabolism(profile))) continue;
    const level = getNeedLevel(profile, key);
    const held = isNeedHeld(profile, key);
    if (held ? !levelAtLeast(level, '高') : level !== '爆') continue;
    const flux = Number(profile?.metabolism?.flux) || 0;
    const label = key === 'flux' ? getDerivedFluxNeedLabel(flux) : HELD_NEED_LABELS[key];
    const reason = held ? String(getHolding(profile)[key]?.reason || '').trim() : '';
    parts.push(`${held ? '忍着' : ''}${label}:${level}${reason ? `（${reason}）` : ''}`);
  }
  if (parts.length) reminders.push(`${female}的生理需求（${parts.join('、')}）`);
  return reminders;
}

function updateAdvisoryNotify(profile, female) {
  const notify = profile?.notify || {};
  const metabolism = profile?.metabolism || {};
  const base = profile?.base || {};
  const pregnant = profile?.pregnant || {};
  const needs = [];
  const immersive = activeNarrativeDensity === 'immersive';

  const excretionLevel = getMetabolismLevel(metabolism.excretion, getMetabolismCap(profile, 'excretion'));
  const hungerLevel = getMetabolismLevel(metabolism.hunger, getMetabolismCap(profile, 'hunger'));
  const sleepLevel = getMetabolismLevel(metabolism.sleep, getMetabolismCap(profile, 'sleep'));
  const milkLevel = getMetabolismLevel(metabolism.milk, getMetabolismCap(profile, 'milk'));
  const odorLevel = getMetabolismLevel(metabolism.odor, getMetabolismCap(profile, 'odor'));
  const companionshipLevel = getMetabolismLevel(metabolism.companionship, getMetabolismCap(profile, 'companionship'));
  const maybePushNeed = (key, label, level) => {
    if (!isMetabolismExempt(profile, key) && ['高', '满', '爆'].includes(level)) needs.push(`${label}:${level}`);
  };

  // 泄意、食意写主导的那一池（尿意／便意、饿意／渴意），两池差不多时写合称
  maybePushNeed('excretion', getNeedLeadLabel(metabolism, 'excretion'), excretionLevel);
  maybePushNeed('hunger', getNeedLeadLabel(metabolism, 'hunger'), hungerLevel);
  maybePushNeed('sleep', '困意', sleepLevel);
  maybePushNeed('milk', '乳意', milkLevel);
  maybePushNeed('odor', '臭意', odorLevel);
  maybePushNeed('companionship', '伴意', companionshipLevel);

  const reminders = immersive ? [] : describeNeedReminders(profile, female);
  if (!immersive) {
    // 日常需求镜头外已处理：下面这段旧提醒只在「沉浸」送
  } else if (hasDerivedMetabolism(profile)) {
    const fluxCap = getMetabolismCap(profile, 'flux', Number(metabolism.flux) || 0);
    const flux = clampNumber(metabolism.flux, -fluxCap, fluxCap, 0);
    if (Math.abs(flux) >= 75) {
      reminders.push(`${female}的${getDerivedFluxNeedLabel(flux)}已达到${getDerivedFluxLevel(flux, fluxCap)}，应优先使用 bsAdjustMetabolism 进行解放；若释放量足够大，需求极性才会跨过 0 翻转`);
    }
    if (needs.length > 0) {
      reminders.push(`${female}仍有未被衍生代谢抵免的生理需求（${needs.join('、')}），可用 bsAdjustMetabolism 处理`);
    }
  } else if (needs.length > 0) {
    reminders.push(`${female}有强烈的生理需求（${needs.join('、')}），应优先使用 bsAdjustMetabolism 缓解生理不适`);
  }
  if (immersive && !isMetabolismExempt(profile, 'companionship') && ['高', '满', '爆'].includes(companionshipLevel)) {
    reminders.push(odorLevel === '高' || odorLevel === '满' || odorLevel === '爆'
      ? `${female}渴望陪伴，但当前臭意会妨碍社交舒适度；清洁后再给予陪伴或安抚更有效`
      : `${female}渴望陪伴，可优先给予陪伴、交流或安抚`);
  }
  if (canScoreNutrition(profile)) {
    const levels = getNutritionNeedLevels(profile);
    // 1.6.2：自理的照料分已在镜头外算了，只有忍着的需求到「高」才提
    const heldHigh = HOLDABLE_NEEDS.some((key) => isNeedHeld(profile, key) && getNeedLevel(profile, key) === '高');
    if (immersive ? Object.values(levels).includes('高') : heldHigh) {
      reminders.push(`${female}有需求正处于「高」：趁现在彻底处理能让胎儿更健康，拖到「爆」则会伤到胎儿`);
    }
  }

  const stage = String(base.stage || '');
  if (['临产期', '逾期', '延产期', '产兆前驱', '第一产程', '第二产程'].includes(stage)) {
    const amnion = clampNumber(getPresentingAmnionDurability(pregnant), -100, 100, 0);
    const rupture = getRuptureStatus(pregnant);
    const perSac = rupture.sacs.length > 0 && !rupture.single;
    if (perSac) {
      reminders.push(...describeRuptureReminders(female, stage, rupture));
    } else if (!rupture.sacs.length && rupture.hiddenRuptured) {
      // 可见的只剩孵出胎、但未察觉的胎囊已破：不禁写，也不透露是哪一胎
      if (stage !== '第三产程') reminders.push(`${female}已有羊水流出`);
    } else if (isWaterlessBrood(pregnant)) {
      reminders.push(`${female}腹中的卵胎生已在宫内破壳孵出，胎膜跟着蛋壳破了：没有破水这一步，禁止描写破水或羊水流出；不要调用 bsAssistFetalPosition（action=rupture）`);
    } else if (amnion > 0) {
      // 陈述句会被当成背景资讯忽略，必须写成禁令：设定上产程前羊膜恒不破，
      // 模型却很常自行写出破水，导致叙事与系统状态脱节。
      // 但只在真的能破水的阶段才指向工具——临产期／逾期调用必被拒，
      // 提示它去调等于教它做一件必定失败的事。
      const canRupture = RUPTURE_ALLOWED_PRELABOR_STAGES.includes(stage) || ['第一产程', '第二产程'].includes(stage);
      reminders.push(canRupture
        ? `${female}尚未破水（膜耐性还有${Math.round(amnion)}%）：禁止描写破水、羊水流出或羊膜破裂。若剧情确实需要破水，必须先调用 bsAssistFetalPosition（action=rupture），成功后才可如此描写`
        : stage === '延产期'
          ? `${female}正在延产期（膜耐性还有${Math.round(amnion)}%）：禁止描写破水、羊水流出、羊膜破裂或分娩发动。延产期间无法破水，也不会自然发动；剧情要结束延产，必须先调用 bsExtendPregnancy（action=induce）引产进入产兆前驱`
          : `${female}尚未破水（膜耐性还有${Math.round(amnion)}%）：禁止描写破水、羊水流出或羊膜破裂。此阶段无法破水，必须先进入产兆前驱`);
    } else if (stage !== '第三产程') {
      reminders.push(`${female}已破水`);
    }
  }
  // 与破水同理写成禁令：第二产程前旁白很常一口气写完分娩，系统只能事后补记
  if (['临产期', '逾期', '产兆前驱', '第一产程'].includes(stage)) {
    reminders.push(`${female}尚未进入第二产程：禁止描写胎儿经产道娩出、自然生下孩子；剖腹等手术产不受此限，可以照剧情写。若剧情已经写出自然分娩，以 bsChildbirth（mode=natural）同步`);
  }

  if (stage === '产兆前驱') {
    reminders.push(Boolean(profile?.immune?.realisticLabor)
      ? `${female}正处于产兆前驱阶段；若剧情明确把胎儿往上托，可用 bsAssistFetalPosition（action=lift）延后分娩，需要足够活力；真实产程下分娩只能延后、无法取消，累计延后到上限后必然进入产程`
      : `${female}正处于产兆前驱阶段；若剧情明确把胎儿往上托，可用 bsAssistFetalPosition（action=lift）延后分娩，需要足够活力`);
  }

  const healthWarning = describeFetalHealthWarning(profile, female);
  if (healthWarning) reminders.push(healthWarning);

  profile.notify = {
    ...notify,
    thirdly: reminders.join('；'),
  };
}

function applyAmnionDurabilityFromPressure(profile, finalPressure, female) {
  const base = profile?.base || {};
  const pregnant = profile?.pregnant || {};
  const stage = String(base.stage || '');
  if (!PREGNANCY_STAGES.includes(stage)) return;

  const pressureCap = getUterinePressureCap(profile);
  const warningThreshold = pressureCap * 0.33;
  if (finalPressure <= warningThreshold) return;

  // 随机抽一个实际胎囊受损；多胎的总负担一起压在它上面，胎数越多扣得越重。
  // 产程前任何磨损都只让羊膜变薄，不会磨穿
  const sacs = getAmnionSacs(pregnant);
  if (sacs.length > 0) {
    const sac = sacs[Math.min(sacs.length - 1, Math.floor(Math.random() * sacs.length))];
    // 保胎药（1.5.3 固膜，1.7.1 改名）：磨损只剩几成
    const drain = Math.max(1, clampNumber(pregnant.fetalEnergyDrain, 0, 9999, 1)) * (amnionProtection(profile)?.wearFactor ?? 1);
    setSacDurability(sac, Math.max(1, getSacDurability(sac) - drain));
  }
  profile.pregnant = pregnant;

  const notify = profile.notify || {};
  if (isFirstTrimesterStage(stage) || stage === '孕中期') {
    notify.secondly = `${female}子宫压力过高，再不缓解会伤到胎儿`;
  } else if (stage === '延产期') {
    notify.secondly = `${female}子宫压力升高，但延产手段压住了宫缩，不会因此发动`;
  } else {
    notify.secondly = `${female}子宫收缩强烈，产程即将开始（她未必意识到）`;
  }
  profile.notify = notify;
}

/** 衍生种族的 flux 解放（数值；不传量用预设 40） */
function releaseDerivedFlux(profile, female, amount) {
  const metabolism = profile.metabolism || {};
  const fluxCap = getMetabolismCap(profile, 'flux', Number(metabolism.flux) || 0);
  const currentFlux = clampNumber(metabolism.flux, -fluxCap, fluxCap, 0);
  const direction = getDerivedFluxDirection(currentFlux, 1);
  const blockageRetention = getActiveBlockageRetention(profile, currentFlux > 0 ? 'fluxPositive' : 'fluxNegative', currentFlux);
  const releasePower = applyRetention(amount !== undefined ? Math.max(0, Number(amount) || 0) : 40, blockageRetention);
  metabolism.flux = clampNumber(currentFlux - (direction * releasePower), -fluxCap, fluxCap, currentFlux);
  profile.metabolism = metabolism;
  const nextFlux = clampNumber(metabolism.flux, -fluxCap, fluxCap, 0);
  const didFlip = currentFlux !== 0 && Math.sign(currentFlux) !== Math.sign(nextFlux) && nextFlux !== 0;
  profile.notify = {
    ...(profile.notify || {}),
    secondly: didFlip
      ? `${female}完成了一次${direction > 0 ? '正极' : '负极'}解放，需求强度被压过头，极性翻转为${nextFlux > 0 ? '正极' : '负极'}`
      : `${female}完成了一次${direction > 0 ? '正极' : '负极'}解放，当前需求降为 ${Math.round(nextFlux)}`,
  };
}

/**
 * 解除需求的共用流程（1.5.4）：reductions 是八意各要降多少（数值）。
 * 阻塞照样打折；伴意的社交缓解看解完臭意后剩多少。连锁照旧由系统算：
 * 解渴加尿、解饿加便、吃喝加一点困、睡觉加一点饿与渴、排泄与产乳加臭，快积让刚解的回弹。
 */
function relieveNeeds(profile, reductions) {
  ensureNeedPools(profile);
  syncNeedTotals(profile);
  const metabolism = profile.metabolism;
  const relieved = {};
  for (const key of METABOLISM_NEED_KEYS) {
    const amount = Math.max(0, Number(reductions?.[key]) || 0);
    if (!amount || isMetabolismExempt(profile, key)) continue;
    const cap = getMetabolismCap(profile, key);
    const current = clampNumber(metabolism[key], 0, cap, 0);
    let power = applyRetention(amount, getActiveBlockageRetention(profile, key));
    // 脱肛、肛裂（1.8.1）：在便秘之外再少排一点，乘上去所以永远排得出来
    if (key === 'stool') power = applyRetention(power, getAnalStoolRetention(profile, wombClockMinutes));
    // 宫脱脱出外口压着尿道（1.8.1）：同样少排一点
    if (key === 'urine') power = applyRetention(power, getProlapseUrineRetention(profile));
    if (key === 'companionship') power *= getOdorCompanionshipReliefMultiplier(Number(metabolism.odor) || 0);
    const done = Math.min(current, power);
    metabolism[key] = Math.max(0, current - done);
    relieved[key] = done;
  }
  syncNeedTotals(profile);
  const got = (key) => relieved[key] || 0;
  // 连锁不套快积（见 addPoolValue）
  const chain = { accelerate: false };
  addPoolValue(profile, 'urine', got('thirst') * 0.5, chain);
  addPoolValue(profile, 'stool', got('food') * 0.5, chain);
  addMetabolismValue(profile, 'sleep', (got('food') + got('thirst')) * 0.1, 0, 150, chain);
  addPoolValue(profile, 'food', got('sleep') * 0.1, chain);
  addPoolValue(profile, 'thirst', got('sleep') * 0.1, chain);
  applyOdorGain(profile, ((got('urine') + got('stool')) * 0.12) + (canProduceMilk(profile) ? got('milk') * 0.05 : 0), chain);
  for (const [key, amount] of Object.entries(relieved)) applyAccelerationRebound(profile, key, amount);
  if (got('sleep') >= SLEEP_TURN_RELIEF) loosenCompressionsInSleep(profile);
  if (isMetabolismExempt(profile, 'odor')) metabolism.odor = 0;
  if (isMetabolismExempt(profile, 'companionship')) metabolism.companionship = 0;
  return relieved;
}

/** 两个工具共用的前后处理：复制角色、挡免疫、套豁免与容量，结束时算照料分与提醒 */
function withMetabolismProfile(chatState, female, toolName, work) {
  const character = chatState.characters?.[female];
  if (!female || !character) return { applied: false, message: `${toolName} skipped: unknown character ${female || '(empty)'}.` };
  const next = cloneValue(character);
  const profile = next.profile || {};
  profile.base = profile.base || {};
  profile.metabolism = profile.metabolism || {};
  if (profile.immune?.metabolism) return { applied: false, message: `${toolName} skipped for ${female}: metabolism immune.` };
  applyDerivedMetabolismExemptions(profile);
  applyMetabolismCapacityLimits(profile);
  const nutritionLevelsBefore = getNutritionNeedLevels(profile);
  const result = work(profile, next);
  if (result && result.applied === false) return result;
  applyDerivedMetabolismExemptions(profile);
  applyNutritionReliefGain(profile, nutritionLevelsBefore);
  updateAdvisoryNotify(profile, female);
  next.profile = profile;
  chatState.characters[female] = next;
  return { applied: true, message: `${toolName} applied to ${female}${result?.summary ? `: ${result.summary}` : ''}.` };
}

/**
 * 旧写法（1.5.3 以前的 bsExcreteMetabolism，以及 bsAdjustMetabolism 收到数字时）：options 是各项要降的数值；
 * 泄意、食意照 excretionKind／hungerKind 解那一池，没给就解比较急的那一池；不传 options 时用预设量。
 */
function applyExcreteMetabolism(chatState, args, toolName = 'bsExcreteMetabolism') {
  const female = String(args?.female || '').trim();
  const options = args?.options && typeof args.options === 'object' ? args.options : {};
  return withMetabolismProfile(chatState, female, toolName, (profile) => {
    const metabolism = profile.metabolism;
    const isDerived = hasDerivedMetabolism(profile);
    const hasOptions = Object.keys(options).length > 0;
    if (isDerived && (!hasOptions || options.flux !== undefined)) releaseDerivedFlux(profile, female, options.flux);
    ensureNeedPools(profile);
    syncNeedTotals(profile);
    const pickPool = (parent, kind, map) => {
      const chosen = map[String(kind || '').trim()];
      if (chosen) return chosen;
      const lead = metabolism[`${parent}Lead`];
      if (NEED_POOLS[parent].includes(lead)) return lead;
      const [a, b] = NEED_POOLS[parent];
      return (Number(metabolism[a]) || 0) / getPoolCap(profile, a) >= (Number(metabolism[b]) || 0) / getPoolCap(profile, b) ? a : b;
    };
    const useDefaults = !hasOptions && !isDerived;
    const amount = (key, fallback = 0) => Math.max(0, options[key] !== undefined ? Number(options[key]) || 0 : (useDefaults ? fallback : 0));
    const reductions = {
      sleep: amount('sleep', 40),
      milk: amount('milk', 30),
      odor: amount('odor'),
      companionship: amount('companionship'),
    };
    reductions[pickPool('excretion', options.excretionKind, { pee: 'urine', poop: 'stool' })] = amount('excretion', 30);
    reductions[pickPool('hunger', options.hungerKind, { eat: 'food', drink: 'thirst' })] = amount('hunger', 40);
    for (const pool of METABOLISM_NEED_KEYS.slice(0, 4)) if (options[pool] !== undefined) reductions[pool] = amount(pool);
    relieveNeeds(profile, reductions);
    return {};
  });
}

/**
 * bsAdjustMetabolism（1.5.4）：八意各给一个分级（slight／significant／severe 加 _increase／_decrease），
 * 加减同一种写法；幅度＝那一项容量的 15%／40%／80%。降照解除的流程（阻塞、连锁、回弹），升直接加。
 * flux 维持数值（衍生种族的极性解放）。收到旧的数字写法就照旧走排解。
 */
function applyAdjustMetabolism(chatState, args) {
  const female = String(args?.female || '').trim();
  const options = args?.options && typeof args.options === 'object' ? args.options : {};
  const legacy = ['excretion', 'hunger', 'excretionKind', 'hungerKind'].some((key) => options[key] !== undefined)
    || METABOLISM_NEED_KEYS.some((key) => typeof options[key] === 'number');
  if (legacy) return applyExcreteMetabolism(chatState, args, 'bsAdjustMetabolism');
  const grades = METABOLISM_NEED_KEYS
    .map((key) => ({ key, grade: parseMetabolismGrade(options[key]) }))
    .filter((item) => item.grade);
  const invalid = METABOLISM_NEED_KEYS.filter((key) => options[key] !== undefined && !parseMetabolismGrade(options[key]));
  const hold = options.hold && typeof options.hold === 'object' && !Array.isArray(options.hold) ? options.hold : null;
  if (!grades.length && options.flux === undefined && !hold) {
    return { applied: false, message: `bsAdjustMetabolism skipped for ${female || '(empty)'}: options 要给八意的分级（例如 urine: "severe_decrease"）或 hold${invalid.length ? `；认不出：${invalid.join('、')}` : ''}。` };
  }
  const reason = String(args?.reason || '').trim().slice(0, 120);
  return withMetabolismProfile(chatState, female, 'bsAdjustMetabolism', (profile, next) => {
    if (options.flux !== undefined) {
      if (!hasDerivedMetabolism(profile)) return { applied: false, message: `bsAdjustMetabolism skipped for ${female}: flux 只给衍生种族。` };
      releaseDerivedFlux(profile, female, options.flux);
    }
    const reductions = {};
    for (const { key, grade } of grades) if (grade.sign < 0) reductions[key] = grade.ratio * getMetabolismCap(profile, key);
    relieveNeeds(profile, reductions);
    // 剧情处理了那一项就不必再忍（1.6.2）；偷偷释放一点（slight）不算，她还在忍（实测：放映厅里偷挤一点奶，乳意的忍着就被放开了）
    const handled = grades.filter(({ grade }) => grade.sign < 0 && grade.level !== 'slight').map(({ key }) => key);
    if (options.flux !== undefined && Number(options.flux) >= FLUX_HOLD_RELEASE_AMOUNT) handled.push('flux');
    releaseHeldOnRelief(profile, handled);
    let holdNote = '';
    if (hold) {
      const now = Math.max(0, Number(chatState.minutesPassed) || 0);
      const touched = setNeedHolding(profile, { needs: hold.needs, reason: hold.reason, release: hold.release === true, source: 'story', now });
      holdNote = touched.length ? `${hold.release === true ? '不再忍着' : '忍着'}：${touched.join('、')}${hold.reason && hold.release !== true ? `（${String(hold.reason).slice(0, 60)}）` : ''}` : 'hold 没有可用的需求';
    }
    // 排便把肛内残精一起带出来
    const analFlushed = reductions.stool > 0 && Number(profile.base?.analSemen) > 0;
    if (analFlushed) delete profile.base.analSemen;
    // 肛裂或脱在外面时排便会疼（1.8.1）
    const stoolHurts = reductions.stool > 0 && isStoolPainful(profile, Math.max(0, Number(chatState.minutesPassed) || 0));
    if (stoolHurts && !profile.immune?.painPleasure) raisePsyStress(profile, STOOL_PAIN_STRESS);
    for (const { key, grade } of grades) if (grade.sign > 0) raiseNeed(profile, key, grade.ratio * getMetabolismCap(profile, key));
    // 睡了：退回最近一次推进的一部分累积（或先记着，等接下来的推进）
    const sleepGrade = grades.find(({ key, grade }) => key === 'sleep' && grade.sign < 0)?.grade;
    const refundRatio = sleepGrade ? (SLEEP_REFUND_RATIO[sleepGrade.level] || 0) : 0;
    let refundNote = '';
    if (refundRatio > 0) {
      const runtime = next.runtime = next.runtime || {};
      const now = Math.max(0, Number(chatState.minutesPassed) || 0);
      if (runtime.needGain && runtime.needGain.to === now) {
        refundNeedGain(profile, runtime.needGain.gains, refundRatio);
        delete runtime.needGain;
        refundNote = `睡着时代谢变慢，退回这段时间 ${Math.round(refundRatio * 100)}% 的累积`;
      } else {
        runtime.pendingSleepRefund = { at: now, ratio: refundRatio };
        refundNote = `睡着时代谢变慢，接下来推进的时间少累积 ${Math.round(refundRatio * 100)}%`;
      }
    }
    const parts = grades.map(({ key }) => `${key} ${options[key]}`);
    if (holdNote) parts.push(holdNote);
    if (refundNote) parts.push(refundNote);
    if (analFlushed) parts.push('排便时肛内残精一起排出');
    if (stoolHurts) parts.push('肛门有伤或脱出，排便时会疼、排不干净');
    if (invalid.length) parts.push(`认不出：${invalid.join('、')}`);
    if (reason) parts.push(`原因：${reason}`);
    return { summary: parts.join('，') };
  });
}

function archiveBeliefAtBirth(profile) {
  const summary = archivePregnancyBelief(profile);
  if (summary) pushCognitionRecord(profile, { time: '分娩时', content: `先前对怀孕的认知到此为止：${summary}`, minutesPassed: wombClockMinutes, source: `birth:${wombClockMinutes}` });
}

/** 生下一胎之后还剩几胎；她以为的总数对不上时附注这是系统事实 */
function describeStillInside(profile, left) {
  const note = describeCountNote(profile, Math.max(2, (Number(profile.pregnant?.deliveredCount) || 0) + left));
  return `，肚子里还有${left}胎${note ? `（${note}）` : ''}`;
}

/** 角色已知、已着床的胎儿数（不含还包在宿主里的） */
function countKnownFetuses(profile) {
  return getImplantedFetuses(profile).filter((fetus) => isFetusKnownToCharacter(fetus) && !(fetus.nestedInEmbryoId && !fetus.nestedReleased)).length;
}

/** 这份药当天服下、药效由生殖干预结算：同一件事不再当成胎儿照料加一次健康 */
function hasSettledDrugFor(profile, content, today) {
  return normalizeReproEffects(profile?.base?.reproEffects).some((item) => getStoryDayIndex(item.fromMinutes) === today
    && ((item.name && content.includes(item.name)) || (item.effect === 'amnion' && content.includes('保胎'))));
}

function clearPregnancyState(profile) {
  delete profile.__routineCollect;
  const base = profile.base || {};
  const pregnant = profile.pregnant || {};
  // 先结算身体：增量要用清掉前的孕程与胎儿
  settleBodyAtPregnancyEnd(profile);
  delete pregnant.noticeSample;
  delete pregnant.experienceBeforePregnancy;
  delete pregnant.fatherClues;
  delete pregnant.termReadiness;
  base.fertilizationDays = 0;
  base.uterinePressure = 0;
  pregnant.pregnantDays = 0;
  pregnant.effectivePregnantDays = 0;
  pregnant.laborHours = 0;
  pregnant.effectiveLaborHours = 0;
  pregnant.laborPhase = null;
  pregnant.laborBirthNumber = 0;
  pregnant.deliveredCount = 0;
  delete pregnant.deliveredBulk;
  delete pregnant.deliveredNursing;
  delete pregnant.deliveredMaxWeight;
  pregnant.extensionCount = 0;
  pregnant.extensionUntilDays = null;
  pregnant.presentingEmbryoId = null;
  pregnant.laborPain = 0;
  delete pregnant.pushFatigue;
  delete pregnant.laborEffort;
  delete pregnant.laborEffortManual;
  pregnant.prodromalOriginStage = null;
  pregnant.prodromalRemainingHours = 0;
  pregnant.prodromalDelayProgressHours = 0;
  // 回归期被中断（流产／堕胎）时也要清掉，否则残留的进度会继续撑着孕肚大小
  delete pregnant.wombReturn;
  clearNourishment(pregnant);
  pregnant.fetuses = [];
  pregnant.fetusesCount = 0;
  pregnant.fetalEnergyDrain = 0;
  pregnant.fetalEvents = [];
  delete pregnant.fetalEventSummary;
  delete pregnant.familiarMinutes;
  delete pregnant.healthSettledWeek;
  delete pregnant.prenatalCare;
  // 1.7.2：子宫乳帐本、入口竞争、薄膜磨损与这次妊娠的识别码随妊娠结束清掉
  delete pregnant.uterineMilk;
  delete pregnant.inletContest;
  delete pregnant.inletPelvicZ;
  delete pregnant.membraneWear;
  delete pregnant.pregnancyKey;
  clearPseudoPregnancy(pregnant);
  markBeliefStale(profile);
  // 1.7.5：宫颈封闭度与产后组织清单整次妊娠共用，结束时一并清掉
  delete pregnant.cervicalSeal;
  delete pregnant.afterbirth;
  delete pregnant.lastHatchedAtDays;
  delete pregnant.leakNotice;
  pregnant.blockage = null;
  pregnant.acceleration = null;
  pregnant.boons = null;
  delete pregnant.boonCare;
  pregnant.somatic = null;
  profile.base = base;
  profile.pregnant = pregnant;
}

// 释放连结前冻结出生形式。手术产也走相同入口；交接资料不放在产后会清掉的 pregnant。
function prepareEggBirths(profile, fetuses) {
  const pregnant = profile.pregnant;
  const done = new Set();
  for (const f of fetuses) {
    if (done.has(f) || f.eggBirth || !SHELLED_AT_BIRTH_EMBRYO_TYPES.has(f.embryoType)) continue;
    const organ = getOrganOfFetus(pregnant, f);
    if (!organ || organ.kind !== 'yolk') continue;
    const unit = getDeliveryUnit(fetuses, f, pregnant);
    const shell = getEggDetails(profile, unit);
    const birth = resolveEggBirthForm({ ...shell, hatchedInUtero: organ.state === 'depleted' });
    for (const member of unit) {
      done.add(member);
      member.eggBirth = birth;
      if (birth.form === 'membrane') member.birthMembrane = { reserve: getOrganOfFetus(pregnant, member).reserve };
    }
    if (birth.form !== 'egg') continue;
    const handoff = buildHatchHandoff({ ...shell, sacId: getSacId(f) || null, members: unit.map(member => ({
      ...member, ownDays: getOwnDays(pregnant, member), reserve: getOrganOfFetus(pregnant, member).reserve,
      memory: member.memories ? cloneValue(member.memories) : null,
    })) });
    handoff.members.forEach((m, index) => {
      const { embryoType, fathers, race, gender, provider, bloodline, legacyEggSpeed } = unit[index];
      Object.assign(m, { embryoType, fathers, race, gender, provider, bloodline, birthCompanionEggCount: getCompanionEggCount(unit[index]),
        ...(legacyEggSpeed == null ? {} : { legacyEggSpeed }) });
    });
    unit[0].hatchHandoff = handoff;
  }
}

function buildChildRecord(profile, fetus, { birthPregnancy, mode, order, total }) {
  const motherDerivedType = profile.base?.derivedType ? String(profile.base.derivedType) : null;
  const childDerivedType = getFetusDerivedType(profile, fetus);

  // 代孕／寄生：孩子不属于承载者，但先如实记下并标注 provider。
  // 之前是直接 continue 跳过，孩子记录会凭空消失——承载者不得、提供者也没有。
  // 之后由 transferProviderChildren 在拿得到 chatState 的层级转交给 provider。
  const provider = fetus?.provider === null || fetus?.provider === undefined
    ? null
    : String(fetus.provider).trim() || null;
  // 1.7.2 帶膜出生：每名幼体只补一次，已破膜者不补；手术产依实际取出时的膜况
  const membrane = fetus.eggBirth?.form === 'egg' ? null : getMembraneBirth(profile.pregnant, fetus);
  if (membrane) {
    fetus.birthMembrane = membrane;
    normalizeFetalHealthFields(fetus);
    fetus.health = Math.min(100, (Number(fetus.health) || 0) + getMembraneBirthBonus(membrane.reserve));
  }
  return {
    name: null,
    fathers: String(fetus?.fathers || '未知'),
    // 胎儿阶段的认定原样带到孩子；没认定过就是 null，与孩子既有的预设一致
    selectedFather: fetus?.selectedFather ? String(fetus.selectedFather) : null,
    ...(normalizePaternityClaims(fetus?.paternityClaims).length ? { paternityClaims: normalizePaternityClaims(fetus.paternityClaims) } : {}),
    provider,
    providerSources: Array.isArray(fetus?.providerSources) ? [...fetus.providerSources] : [],
    chimera: fetus?.chimera ? cloneValue(fetus.chimera) : null,
    tags: sanitizeFetusTagList(fetus?.tags),
    identicalGroup: Number.isFinite(Number(fetus?.identicalGroup)) ? Number(fetus.identicalGroup) : null,
    // 孕中孕：出生时把「宿主胎儿的 embryoId」换成宿主孩子的稳定 id。
    // 产程是一胎一胎娩出的，宿主可能比被套的那胎晚出来，所以先记编号，
    // 等两边都进了 children 再解析（linkNestedChildren）。
    birthEmbryoId: Number.isFinite(Number(fetus?.embryoId)) ? Number(fetus.embryoId) : null,
    ...(birthPregnancy ? { birthPregnancy } : {}),
    ...(fetus?.paternalTie ? { paternalTie: true } : {}),
    // 百合妊娠（1.6.5）：fathers 是另一位母亲
    ...(fetus?.ovumFusion ? { ovumFusion: true } : {}),
    nestedInEmbryoId: Number.isFinite(Number(fetus?.nestedInEmbryoId)) ? Number(fetus.nestedInEmbryoId) : null,
    nestedInChildId: null,
    gender: String(fetus?.gender || '未知'),
    race: String(fetus?.race || '未知'),
    ...getBloodlineInfo(fetus?.race || '未知', fetus?.bloodline, fetus?.bloodlineSource),
    // 父系种族在胎儿上本来就有，此前分娩时被丢掉，血缘图便无从得知路人父亲的血统
    fatherRace: fetus?.fatherRace ? String(fetus.fatherRace) : null,
    fatherBloodline: fetus?.fatherBloodline ? cloneValue(fetus.fatherBloodline) : null,
    fatherBloodlineSource: fetus?.fatherBloodlineSource || null,
    fatherDerivedType: fetus?.fatherDerivedType ? String(fetus.fatherDerivedType) : null,
    fatherBodySize: clampIndividualBodySize(fetus?.fatherBodySize),
    derivedType: childDerivedType,
    age: 0,
    birthWeightRatio: clampNumber(fetus?.weight, 0.33, 3.0, 1.0),
    // 伴生卵只留下出生背景；无论几枚，祖谱仍只新增这一名有效后代。
    birthCompanionEggCount: getCompanionEggCount(fetus),
    birthAffinity: clampNumber(fetus?.affinity, -50, 50, 0),
    // 胎儿记忆（1.7.1）：对人 3 格＋自身与宫内 2 格，who 是手足的 embryoId（对照手足孩子纪录的 birthEmbryoId）、角色名、'self' 或 'womb'；不送提示词，注册时才给
    ...(Array.isArray(fetus?.memories) && fetus.memories.length ? { fetalMemories: cloneValue(fetus.memories) } : {}),
    // 胎儿事件堆在妊娠结束时清掉，孩子身上只留摘要（只是纪录，不影响孩子本身）
    prenatalSummary: buildPrenatalSummary(profile.pregnant, fetus),
    ...(() => {
      const birth = buildBirthRecord(profile, fetus, {
        mode,
        order,
        of: Number.isInteger(total) ? total : null,
      });
      const prenatalLog = buildPrenatalLogDraft(profile.pregnant, fetus, describeBirthRecord(birth), describeLivedMemories(fetus));
      // 固定格式先存着，下一轮追踪后由纪录摘要整理改写（prenatalLogPending）
      return { birth, ...(prenatalLog ? { prenatalLog, prenatalLogPending: true } : {}) };
    })(),
    talents: normalizeTalentList(fetus?.talents),
  };
}

/**
 * 到期的蛋各自破壳（1.8.0）：看蛋自己的时钟，不看母体在哪个阶段；年龄只算破壳后的时间。
 * envOf(owner, egg) 给孵化者与巢穴这一段的冷热（getEggEnv）；推进途中不会变，所以与角色处理的先后无关。
 */
function hatchDueEggs(profile, name, nowMinute, envOf = () => ({ owner: name })) {
  if (!Array.isArray(profile.hatchingEggs) || !profile.hatchingEggs.length) return;
  const remaining = [];
  const hatched = [];
  const lost = [];
  const messages = [];
  let hatchedEggs = 0;
  const calendar = getActiveCalendar();
  for (const pending of profile.hatchingEggs) {
    const egg = accrueEggHeat(pending, nowMinute, calendar, envOf(name, pending));
    if (!isHatchableEgg(egg)) remaining.push(egg);
    // 没有计时资料的蛋从这一刻起算，不猜它孵了多久
    else if (!hasEggTiming(egg)) remaining.push(startEggTiming({ ...egg, id: egg.id || createEggId(egg, egg.birthPregnancy || createChildId()) }, nowMinute));
    else {
      const result = resolveEgg(egg, nowMinute, name);
      hatched.push(...result.hatched.map((item) => ({ ...item, egg })));
      lost.push(...result.lost.map((item) => ({ ...item, egg })));
      if (result.hatched.some((item) => item.progress >= 1)) hatchedEggs += 1;
      if (!result.egg) continue;
      if (result.breached) messages.push(`${name}有1枚蛋的内膜破了，壳里${result.egg.members.length}名幼体还不能自己离壳，${describeEggStatus(result.egg, nowMinute)}`);
      // 撑不到足期的只提醒一次，换孵法时工具会回报新的预估
      const outlook = result.egg.warned ? '' : describeEggOutlook(result.egg, nowMinute);
      if (outlook) messages.push(`${name}有1枚蛋壳伤较重，${outlook}`);
      remaining.push(outlook ? { ...result.egg, warned: true } : result.egg);
    }
  }
  if (remaining.length) profile.hatchingEggs = remaining;
  else delete profile.hatchingEggs;
  if (hatched.length) {
    hatched.sort((a, b) => a.at - b.at);
    const pregnancies = new Map();
    const newborns = hatched.map(({ egg, member, at, progress, rescued, incubation }) => {
      if (!pregnancies.has(egg)) pregnancies.set(egg, egg.birthPregnancy || createChildId());
      // 旧存档只有交接资料，不借用下一次妊娠的孕日或事件。
      const record = member.childRecord ?? buildChildRecord(
        { pregnant: { effectivePregnantDays: member.ownDays } },
        { ...member, memories: member.memory, companionEggCount: member.birthCompanionEggCount, eggBirth: { form: 'egg' } },
        { birthPregnancy: pregnancies.get(egg), mode: egg.mode },
      );
      const gender = resolveHatchSex(egg, member) || record.gender;
      const early = {};
      if (progress < 1) {
        const toll = getEarlyHatchToll(progress, egg.hatchDays);
        const health = Number(record.birth?.healthRatio);
        early.birth = { ...(record.birth || {}), hatchProgress: Math.round(progress * 1000) / 1000, ...(rescued ? { hatchRescued: true } : {}), frailDays: toll.frailDays,
          ...(Number.isFinite(health) ? { healthRatio: Math.round(health * toll.healthFactor * 100) / 100 } : {}) };
        early.birthWeightRatio = Math.round(clampNumber((Number(record.birthWeightRatio) || 1) * toll.weightFactor, 0.33, 3, 1) * 1000) / 1000;
      }
      return { ...record, ...early, gender, id: createChildId(), age: (nowMinute - at) / 1440 / 365,
        ...(incubation ? { incubation } : {}), ...(egg.secrecy ? { secrecy: { eggId: egg.id, knownBy: [...egg.secrecy.knownBy] } } : {}) };
    });
    profile.children = [...(profile.children || []), ...newborns];
    linkNestedChildren(profile);
    const early = hatched.filter((item) => item.progress < 1);
    if (hatchedEggs) messages.unshift(`${name}的${hatchedEggs}枚蛋已孵化，${hatched.length - early.length}名幼体破壳而出${hatched.some(({ egg }) => egg.secrecy && !egg.secrecy.knownBy.includes(name)) ? `（有蛋被暗中移走过，${name}还不知情）` : ''}`);
    if (early.length) messages.push(`${name}有${early.length}名幼体提前离壳（发育约${[...new Set(early.map((item) => `${Math.floor(item.progress * 100)}%`))].join('、')}），体弱，约要${[...new Set(early.map((item) => getEarlyHatchToll(item.progress, item.egg.hatchDays).frailDays))].join('、')}天才追得上，需要多照护`);
  }
  if (lost.length) {
    recordLostEggs(profile, lost, 'exhausted');
    messages.push(`${name}有${lost.length}名幼体保育到最后仍没能离壳，没有活下来`);
  }
  addEggNotice(profile, messages);
}

function addEggNotice(profile, messages) {
  if (!messages.length) return;
  profile.notify = { ...(profile.notify || {}), secondly: [profile.notify?.secondly, ...messages].filter(Boolean).join('；') };
  for (const message of messages) noteNarrativeEvent(profile, message);
}

/** 没能离壳的留一笔纪录，不算子女。reason：exhausted 保育额度用完、declined 放弃 */
function recordLostEggs(profile, lost, reason) {
  profile.lostEggs = [...(Array.isArray(profile.lostEggs) ? profile.lostEggs : []), ...lost.map(({ egg, member, at, progress }) => ({
    eggId: egg.id, embryoId: member.embryoId, race: member.race, birthPregnancy: egg.birthPregnancy ?? null,
    minute: at, progress: Math.round(progress * 1000) / 1000, reason,
  }))];
}

/** 孵蛋的人还能不能照原样孵：人还在、没被吞进子宫，袋孵的还要有育儿袋。回传不行的原因，可以就是空字串 */
function getHolderProblem(chatState, name, site) {
  const base = chatState.characters?.[name]?.profile?.base ?? chatState.sires?.[name];
  if (!base) return `${name}不在追踪名单里`;
  if (getWombReturnHost(chatState.characters?.[name])) return `${name}正在别人体内`;
  return site === 'pouch' && !hasPouch(base) ? `${name}没有育儿袋` : '';
}

/** 他还不知道、或以为孩子是别人的：交给他抱孵会说破 */
function wouldExposeFather(chatState, owner, father, egg) {
  const sameBirth = (record) => record && (!record.preg || record.preg === egg.birthPregnancy);
  const view = getPregnancyView(chatState, father, owner);
  if (sameBirth(view)) {
    const belief = getPregnancyBelief(view);
    if (belief && belief !== 'convinced') return true;
    if ((view.belief?.fetuses || []).some((item) => item.father && item.father !== father)) return true;
  }
  return (chatState.couvade?.pairs || []).some((pair) => pair.partner === father && pair.carrier === owner && sameBirth(pair) && pair.knows === false);
}

/** 受孕前多久以内的亲密还算可能（储精的种族照半衰期往前推） */
const FATHER_CLUE_DAYS = 14;
const getFatherClueMinutes = (profile) => Math.max(FATHER_CLUE_DAYS, getSpermStorageDays(profile) * 6) * 1440;
const getLastIntimacyMinute = (record) => Math.max(Number(record?.lastInsertMinutes) || 0, Number(record?.lastMinutes) || 0);

/**
 * 受孕当下她知道的可能父亲：在这之前的一段时间里亲密过的人、储精囊里存着谁的精。
 * 亲密纪录只留最后一次的时间，之后再有往来就看不出受孕时的样子，所以当下记在胚胎上。不看遗传父亲。
 */
function captureFatherClues(profile, minute) {
  const since = minute - getFatherClueMinutes(profile);
  return uniqueNonEmptyStrings([
    ...Object.entries(profile?.intimacy || {}).filter(([, record]) => getLastIntimacyMinute(record) >= since).map(([name]) => name),
    ...getSpermStoreEntries(profile?.base).map((entry) => entry.male),
  ]);
}

/** 一胎的受孕线索 { names, unsure }。没有当时的纪录（旧档、注册时已怀孕）只能照最后时间推，受孕后还有往来的算不准 */
function readFatherClues(profile, fetus, nowMinute) {
  if (Array.isArray(fetus?.fatherClues)) return { names: fetus.fatherClues, unsure: false };
  const pregnant = profile.pregnant || {};
  const known = [fetus?.pooledConception?.atMinute, fetus?.diapause?.conceivedMinute].find((value) => Number.isFinite(value));
  const speed = Number(profile.bio?.gestationSpeciesSpeed) || 1;
  const conceived = known ?? nowMinute - Math.max(0, (Number(pregnant.pregnantDays) || 0) - (Number(fetus?.conceivedAtDays) || 0) / speed) * 1440;
  const since = conceived - getFatherClueMinutes(profile);
  const seen = [
    ...Object.entries(profile.intimacy || {}).map(([name, record]) => [name, getLastIntimacyMinute(record)]),
    ...getSpermStoreEntries(profile.base).map((entry) => [entry.male, Number(entry.storedAtMinute) || 0]),
  ];
  return { names: seen.filter(([, minute]) => minute >= since && minute <= conceived).map(([name]) => name), unsure: seen.some(([, minute]) => minute > conceived) };
}

/**
 * 整窝共用的可能父亲 { names, unsure }：各胎受孕当时的线索，加上她对这几胎的认定与猜测。
 * 分次娩出时已生的胎儿不在清单里了，所以线索累积在 pregnant.fatherClues，妊娠结束就清掉。
 */
function listFatherSuspects(profile, fetuses, birthPregnancy, nowMinute) {
  const pregnant = profile.pregnant || {};
  const all = [...new Set([...(Array.isArray(pregnant.fetuses) ? pregnant.fetuses : []), ...fetuses])];
  const before = pregnant.fatherClues?.key === birthPregnancy ? pregnant.fatherClues : null;
  const clues = all.map((fetus) => readFatherClues(profile, fetus, nowMinute));
  const names = uniqueNonEmptyStrings([
    ...(before?.names || []), ...clues.flatMap((item) => item.names),
    ...all.map((fetus) => fetus?.selectedFather), ...(profile.belief?.fetuses || []).map((item) => item?.father),
  ]);
  const unsure = Boolean(before?.unsure) || clues.some((item) => item.unsure);
  if (profile.pregnant) profile.pregnant.fatherClues = { key: birthPregnancy, names, unsure };
  return { names, unsure };
}

/**
 * 这枚蛋交给哪位精方：她认定了一人就是他（与遗传生父无关），没认定时要线索只指向一人。
 * 受孕时的线索算不准（suspects.unsure）、认定的人不合格都直接回 null，不另找遗传生父；认定互相冲突、只留下「不确定是谁」的说法也回 null。
 */
function findBroodingSire(chatState, owner, egg, suspects) {
  const claimed = uniqueNonEmptyStrings(egg.members.map((member) => member.childRecord?.selectedFather));
  if (!claimed.length && egg.members.some((member) => member.childRecord?.paternityClaims?.length)) return null;
  if (!claimed.length && suspects.unsure) return null;
  const names = claimed.length ? claimed : suspects.names;
  const [father] = names;
  if (names.length !== 1 || father === owner || !isCouvadePartnerHere(chatState, owner) || !isCouvadePartnerHere(chatState, father)) return null;
  return getHolderProblem(chatState, father, 'brood') || wouldExposeFather(chatState, owner, father, egg) ? null : father;
}

/** 刚产下的蛋照产蛋者的习性决定第一次照护，只做一次；从产下那一分钟起算。之后放下、交接、读档都不会再派 */
function assignNewEggCare(chatState, owner, profile) {
  if (!Array.isArray(profile?.hatchingEggs) || !profile.hatchingEggs.some((egg) => egg?.newlyLaid)) return;
  const habit = getEggHabit(profile.base?.race, profile.base?.bloodline, profile.base);
  profile.hatchingEggs = profile.hatchingEggs.map((egg) => {
    if (!egg?.newlyLaid) return egg;
    const { newlyLaid, ...laid } = egg;
    const site = habit === 'pouch' ? 'pouch' : habit === 'sire' || habit === 'brood' ? 'brood' : 'environment';
    if (site === 'environment' || laid.care) return laid;
    const father = habit === 'sire' ? findBroodingSire(chatState, owner, laid, newlyLaid.suspects) : null;
    if (!father && (getWombReturnHost({ profile }) || (site === 'pouch' && !hasPouch(profile.base)))) return laid;
    return withEggCare(laid, { site, holder: father, heat: null }, { shield: shieldFromProfile(father ? chatState.characters?.[father]?.profile : profile) });
  });
}

/** 孵蛋的人不在了或失去育儿袋：结清到当下，退回环境孵并通知，蛋不会丢 */
export function reconcileEggCare(chatState) {
  releaseEggCare(chatState, (holder, site) => getHolderProblem(chatState, holder, site));
}

/** problemOf(holder, site) 回传为什么不能再孵；有原因的那几颗照旧条件结清后退回环境孵 */
function releaseEggCare(chatState, problemOf) {
  const now = Math.max(0, Number(chatState?.minutesPassed) || 0);
  for (const [owner, character] of Object.entries(chatState?.characters || {})) {
    const profile = character?.profile;
    if (!Array.isArray(profile?.hatchingEggs)) continue;
    const reasons = new Map();
    const eggs = profile.hatchingEggs.map((egg) => {
      const care = getEggCare(egg);
      const problem = care.site === 'environment' || !hasEggTiming(egg) ? '' : problemOf(care.holder || owner, care.site);
      if (!problem) return egg;
      reasons.set(problem, (reasons.get(problem) || 0) + 1);
      return withEggCare(settleEgg(egg, now, getActiveCalendar(), getEggEnv(chatState, owner, egg)), { site: 'environment', holder: null, heat: null });
    });
    if (!reasons.size) continue;
    profile.hatchingEggs = eggs;
    const text = [...reasons].map(([reason, count]) => `${reason}，${owner}的${count}枚蛋改为放在环境里孵`).join('；');
    profile.notify = { ...(profile.notify || {}), secondly: [profile.notify?.secondly, text].filter(Boolean).join('；') };
    noteNarrativeEvent(profile, text);
  }
}

// ---- 袋内育幼（1.8.2，见 pouch_care.js）----

/** 刚活产的：生母有袋就由她育幼，没有就只留计时，之后可以托付。孩子转给代孕的提供者之前就要决定 */
function assignNewbornCare(chatState) {
  for (const { owner, child } of listAllChildren(chatState.characters)) {
    if (!child?.pouchCare?.newborn) continue;
    const { newborn: _newborn, ...care } = child.pouchCare;
    child.pouchCare = { ...care, bearer: owner, holder: getHolderProblem(chatState, owner, 'pouch') ? null : owner };
  }
}

/** 现在能把幼体放进育儿袋的人，不限种族、性别与血缘 */
export function listPouchCarers(chatState) {
  return [...new Set([...Object.keys(chatState?.characters || {}), ...Object.keys(chatState?.sires || {})])].filter((name) => !getHolderProblem(chatState, name, 'pouch'));
}

const nameChildren = (children) => { const names = children.map((child) => String(child.name || '').trim()).filter(Boolean); return names.length ? `（${names.join('、')}）` : ''; };

/**
 * 袋内育幼结清到当下：到期的先离袋，育幼的人被注销、被收进别人体内或失去育儿袋时交还生母，生母不行就结束。
 * 只在时间前进与动作前后呼叫；没有新时间、没有人出状况就什么都不变。without 是正要注销的人。
 */
export function reconcilePouchCare(chatState, without = '') {
  const now = Math.max(0, Number(chatState?.minutesPassed) || 0);
  for (const [name, character] of Object.entries(chatState?.characters || {})) adoptLegacyPouchCare(character, name, now);
  assignNewbornCare(chatState);
  const notices = new Map();
  const note = (owner, holder, key, text, child) => {
    const id = `${key}:${holder}`;
    if (!notices.has(id)) notices.set(id, { profile: (chatState.characters[holder] || chatState.characters[owner]).profile, text, children: [] });
    notices.get(id).children.push(child);
  };
  const problemOf = (name) => (name === without ? `${name}离开了追踪名单` : getHolderProblem(chatState, name, 'pouch'));
  for (const [owner, character] of Object.entries(chatState?.characters || {})) {
    if (!Array.isArray(character?.profile?.children)) continue;
    character.profile.children = character.profile.children.map((child) => {
      const holder = child?.pouchCare?.holder;
      const next = settlePouchChild(child, now);
      if (!holder) return next;
      if (next.pouchCare.endedAt !== undefined) {
        note(owner, holder, 'weaned', (list) => `${holder}袋里的${list.length}名幼体${nameChildren(list)}长到可以离袋了，已经离开育儿袋`, next);
        return next;
      }
      const problem = problemOf(holder);
      if (!problem) return next;
      const { bearer } = next.pouchCare;
      const back = bearer && bearer !== holder && !problemOf(bearer);
      note(owner, holder, back ? `back:${bearer}` : 'stopped', (list) => `${problem}，袋里的${list.length}名幼体${nameChildren(list)}${back ? `交还给${bearer}育幼` : '没有人能接手，不再留在育儿袋里'}`, next);
      return { ...next, pouchCare: { ...next.pouchCare, ...(back ? { holder: bearer } : { holder: null, endedAt: now, end: 'stopped' }) } };
    });
  }
  for (const { profile, text, children } of notices.values()) addEggNotice(profile, [text(children)]);
}

/** bsTransferEgg 的 childIds：把幼体交给另一个有育儿袋的人。期限从出生算，换人不重算；先全部检查过才动 */
function applyTransferChild(chatState, args, ids, skip) {
  if (readEggIds(args.eggIds).length) return skip('eggIds 与 childIds 一次只能给一种。');
  if (readEggIds(args.exchangeEggIds).length || String(args.actor ?? '').trim() || args.secret === true) return skip('childIds 不能和 exchangeEggIds、actor、secret 一起给。');
  let raw = args.destination;
  if (typeof raw === 'string' && raw.trim().startsWith('{')) { try { raw = JSON.parse(raw); } catch { raw = null; } }
  const wanted = raw?.type === 'pouch' ? String(resolvePersonNameField(raw.name) ?? '').trim() : '';
  if (!wanted) return skip('childIds 的 destination 只能是 {"type":"pouch","name":"有育儿袋的接手者"}。');
  if (raw.nestId) return skip('幼体不能放进巢里。');
  const people = [...new Set([...Object.keys(chatState.characters || {}), ...Object.keys(chatState.sires || {})])].filter((name) => name.trim() === wanted);
  if (people.length > 1) return skip(`有 ${people.length} 个人都叫${wanted}，分不清是谁。`);
  const holder = people[0] || wanted;
  const problem = getHolderProblem(chatState, holder, 'pouch');
  if (problem) return skip(`${problem}，不能放进育儿袋。`);
  const now = Math.max(0, Number(chatState.minutesPassed) || 0);
  const all = listAllChildren(chatState.characters);
  const found = [];
  for (const id of ids) {
    const matches = all.filter(({ child }) => child?.id === id);
    if (matches.length !== 1) return skip(`找不到幼体 ${id}。`);
    const { child } = matches[0];
    if (!child.pouchCare) return skip(`${id} 是破壳来的，或早就离开了育幼期，不能放进育儿袋。`);
    if (!canPouchChild(child, now)) return skip(`${id} 的育幼期已经结束，不能再入袋。`);
    found.push(child);
  }
  const moving = found.filter((child) => child.pouchCare.holder !== holder);
  if (!moving.length) return { applied: true, unchanged: true, message: `bsTransferEgg applied: 这些幼体已经由${holder}育幼，没有变动。` };
  const movingIds = new Set(moving.map((child) => child.id));
  for (const character of Object.values(chatState.characters)) {
    if (!Array.isArray(character?.profile?.children)) continue;
    character.profile.children = character.profile.children.map((child) => {
      if (!movingIds.has(child?.id)) return child;
      const settled = settlePouchChild(child, now);
      return { ...settled, pouchCare: { ...settled.pouchCare, holder, settledAt: now } };
    });
  }
  const told = moving.map((child) => `${String(child.name || '').trim() || child.id}（约剩 ${Math.ceil((getPouchLeaveMinute(child.pouchCare) - now) / 1440)} 天离袋）`).join('、');
  return { applied: true, message: `bsTransferEgg applied: ${told}改由${holder}放在育儿袋里育幼，不用再呼叫 bsIncubateEgg。` };
}

/** bsIncubateEgg：换孵法、换人或换冷热，记蛋受伤，破膜后保育或放弃。先全部检查过才动，任何一颗不行就整批不改 */
function applyIncubateEgg(chatState, args) {
  const skip = (reason) => ({ applied: false, message: `bsIncubateEgg skipped: ${reason}` });
  const ids = [...new Set((Array.isArray(args?.eggIds) ? args.eggIds : [args?.eggIds]).map((id) => String(id ?? '').trim()).filter(Boolean))];
  if (!ids.length) return skip('eggIds 必填，照 hatchingEggList 的 id。');
  const given = (key) => args[key] !== undefined && args[key] !== null && String(args[key]).trim() !== '';
  const caring = given('site') || given('heat') || given('holder');
  const rescue = args.rescue === true;
  const decline = args.decline === true;
  const damage = given('damage') ? args.damage : '';
  const repair = given('repair') ? args.repair : '';
  if (damage && !Object.hasOwn(EGG_DAMAGE, damage)) return skip(`damage 必须是 ${Object.keys(EGG_DAMAGE).join('、')}。`);
  if (repair && !Object.hasOwn(EGG_REPAIR, repair)) return skip(`repair 必须是 ${Object.keys(EGG_REPAIR).join('、')}。`);
  if (given('nestHeat')) {
    // 蛋本来就在巢里环境孵时，顺手重写一次 site=environment 只是复述，不算另外换照护
    const restated = args.site === 'environment' && !given('heat') && !given('holder')
      && (findPendingEggs(chatState, ids).eggs || []).every(({ egg }) => getEggCare(egg).site === 'environment');
    if ((caring && !restated) || rescue || decline || damage || repair || given('memberIds')) return skip('nestHeat 调整整个巢的设备，要单独调用。');
    return applyNestHeat(chatState, ids, args.nestHeat, skip);
  }
  if (!caring && !rescue && !decline && !damage && !repair) return skip('site、holder、heat、nestHeat、damage、repair、rescue、decline 至少给一项。');
  if (damage && repair) return skip('damage 和 repair 不能一起给；照剧情先后分两次。');
  if (repair && (rescue || decline)) return skip('repair 不能和 rescue、decline 一起给；内膜破了就不能再修壳。');
  if (damage && (rescue || decline)) return skip('damage 不能和 rescue、decline 一起给；先记受伤，再决定保育或放弃。');
  if (decline && (rescue || caring)) return skip('decline 是放弃，不能同时保育或换孵法。');
  const memberIds = new Set((Array.isArray(args.memberIds) ? args.memberIds : given('memberIds') ? [args.memberIds] : []).map(Number));
  if (memberIds.size && !rescue && !decline) return skip('memberIds 只配合 rescue 或 decline。');
  if (memberIds.size && ids.length > 1) return skip('给 memberIds 时一次只能指一颗蛋。');
  if (given('site') && !Object.hasOwn(EGG_SITES, args.site)) return skip(`site 必须是 ${Object.keys(EGG_SITES).join('、')}。`);
  if (given('heat') && !Object.hasOwn(SEASON_HEATS, args.heat)) return skip(`heat 必须是 ${Object.keys(SEASON_HEATS).join('、')}。`);
  const now = Math.max(0, Number(chatState.minutesPassed) || 0);
  const holderArg = given('holder') ? String(args.holder).trim() : '';
  const plans = new Map();
  for (const id of ids) {
    const matches = Object.entries(chatState.characters || {}).filter(([, item]) => (Array.isArray(item?.profile?.hatchingEggs) ? item.profile.hatchingEggs : [])
      .some((egg) => egg?.id === id && isHatchableEgg(egg) && hasEggTiming(egg)));
    if (matches.length !== 1) return skip(`找不到待孵蛋 ${id}（可能已经破壳）。`);
    const [owner, item] = matches[0];
    const egg = item.profile.hatchingEggs.find((entry) => entry.id === id);
    if (damage && egg.breach) return skip(`${id} 的内膜已经破了，不用再记受伤，只剩保育或放弃。`);
    if (repair && egg.breach) return skip(`${id} 的内膜已经破了，修外壳没有用，只剩保育或放弃。`);
    const hurts = (damage && damageEgg(egg, damage, now) !== null) || (repair && repairEgg(egg, repair, now) !== null);
    let targets = null;
    if (rescue || decline) {
      if (!egg.breach) return skip(`${id} 的内膜还没破，不需要保育或放弃。`);
      const unknown = [...memberIds].filter((memberId) => !egg.members.some((member) => member.embryoId === memberId));
      if (unknown.length) return skip(`${id} 里没有编号 ${unknown.join('、')} 的幼体。`);
      targets = new Set(egg.members.filter((member) => (!memberIds.size || memberIds.has(member.embryoId)) && (decline || !member.rescue)).map((member) => member.embryoId));
    }
    const before = getEggCare(egg);
    if (!caring) {
      if (targets?.size || hurts) plans.set(id, { owner, care: null, targets, hurts });
      continue;
    }
    const site = given('site') ? args.site : before.site;
    if (site === 'environment' && holderArg) return skip('环境孵没有孵化者，不要给 holder；要由人孵就用 brood 或 pouch。');
    const holder = site === 'environment' ? owner : holderArg || (site === before.site && before.holder) || owner;
    const problem = site === 'environment' ? '' : getHolderProblem(chatState, holder, site);
    if (problem) return skip(`${problem}，不能${EGG_SITES[site].label}。`);
    if (site !== 'environment' && given('heat')) return skip(`${EGG_SITES[site].label}的冷热看孵化者身边的环境，用 bsUpdateCharacterStatus 的 envHeat；heat 只给环境孵。`);
    const care = { site, holder: holder === owner ? null : holder, heat: given('heat') ? args.heat : null, nestId: site === 'environment' ? before.nestId : null };
    // 明写放在环境里：还有人带着的就是原地放下；只调冷热（没给 site）的照旧带着
    const putDown = given('site') && site === 'environment' && before.site === 'environment' && egg.location?.type === 'carried';
    if (putDown || ['site', 'holder', 'heat'].some((key) => care[key] !== before[key]) || targets?.size || hurts) plans.set(id, { owner, care, targets, hurts, putDown });
  }
  if (!plans.size) return skip(damage ? '今天已经记过一样或更重的伤，不重复扣。' : repair ? '今天已经修过同级或更高级，或外壳本来就完整，不重复补。' : rescue ? '已经在保育了，额度不会重新计算。' : '这些蛋已经是这样孵了。');
  const calendar = getActiveCalendar();
  const done = [];
  for (const owner of new Set([...plans.values()].map((plan) => plan.owner))) {
    const next = cloneValue(chatState.characters[owner]);
    const lost = [];
    next.profile.hatchingEggs = next.profile.hatchingEggs.flatMap((egg) => {
      const plan = plans.get(egg.id);
      if (!plan) return egg;
      let moved = settleEgg(egg, now, calendar, getEggEnv(chatState, owner, egg));
      const shellBefore = Number.isFinite(moved.shellIntegrity) ? moved.shellIntegrity : 1;
      if (plan.hurts) moved = damage ? damageEgg(moved, damage, now) : repairEgg(moved, repair, now);
      if (plan.care) moved = withEggCare(moved, plan.care, { keepPlace: !plan.putDown && getEggCare(egg).site === 'environment' && plan.care.site === 'environment', shield: getCarrierShield(chatState, plan.care.holder || owner) });
      if (decline) {
        const given = moved.members.filter((member) => plan.targets.has(member.embryoId));
        lost.push(...given.map((member) => ({ egg, member, at: now, progress: (moved.incubatedDays + (member.rescue?.gained || 0)) / egg.hatchDays })));
        moved.members = moved.members.filter((member) => !plan.targets.has(member.embryoId));
        done.push(`${owner}的 ${egg.id}：放弃${given.length}名幼体${moved.members.length ? `，${describeEggStatus(moved, now)}` : ''}`);
        return moved.members.length ? moved : [];
      }
      if (rescue) moved.members = moved.members.map((member) => (plan.targets.has(member.embryoId) ? startRescue(member, now) : member));
      const told = `${owner}的 ${egg.id}：${!plan.hurts ? '' : damage ? `${EGG_DAMAGE_LABELS[damage]}，` : `${EGG_REPAIR_LABELS[repair]}，外壳 ${Math.round(shellBefore * 100)}% → ${Math.round(moved.shellIntegrity * 100)}%，`}`;
      const after = plan.hurts ? resolveEgg(moved, now, owner).egg : moved;
      done.push(after ? `${told}${describeEggCare(after, owner, chatState.nests)}，${describeEggStatus(after, now)}` : `${told}幼体已经够大，提前离壳`);
      return moved;
    });
    if (!next.profile.hatchingEggs.length) delete next.profile.hatchingEggs;
    if (lost.length) {
      recordLostEggs(next.profile, lost, 'declined');
      addEggNotice(next.profile, [`${owner}有${lost.length}名没能离壳的幼体被放弃了`]);
    }
    if (damage) hatchDueEggs(next.profile, owner, now, (who, egg) => getEggEnv(chatState, who, egg)); // 当场破膜的立刻结算，撑不到足期的重新提醒
    chatState.characters[owner] = next;
  }
  if (damage) transferProviderChildren(chatState);
  return { applied: true, message: `bsIncubateEgg applied: ${done.join('；')}.` };
}

/** 换照护：贴身孵的跟着孵化者走（不在巢里）；环境孵之间调整才保留原位置 */
function withEggCare(egg, care, { keepPlace = false, location = null, shield = null } = {}) {
  const { location: before, shield: _shield, ...rest } = egg;
  const { nestId, ...plain } = care;
  const place = keepPlace ? before : location;
  return { ...rest, care: nestId ? { ...plain, nestId } : plain, ...(place ? { location: place } : {}),
    ...(care.site !== 'environment' && Number.isFinite(shield) ? { shield } : {}) };
}

/** 孵化者此刻的衣物替蛋挡掉多少冷；只有精方档案或衣着未知的用原本的五成 */
const getCarrierShield = (chatState, name) => shieldFromProfile(chatState.characters?.[name]?.profile);
function shieldFromProfile(profile) {
  return getCarrierThermalProtection(profile ? describeOutfitCondition(profile).thermal.effectiveWarmth : null);
}

/** 所有蛋的冷热先照现在的条件累计到当下；没有新时间就什么都不变 */
function accrueAllEggs(chatState) {
  const now = Math.max(0, Number(chatState.minutesPassed) || 0);
  for (const [owner, character] of Object.entries(chatState.characters || {})) {
    const profile = character?.profile;
    if (Array.isArray(profile?.hatchingEggs)) profile.hatchingEggs = profile.hatchingEggs.map((egg) => accrueEggHeat(egg, now, getActiveCalendar(), getEggEnv(chatState, owner, egg)));
  }
}

const listCarriedEggs = (chatState) => listAllEggs(chatState).filter(({ egg }) => getEggCare(egg).site !== 'environment' && isEggHeatSensitive(egg));

/** 正在孵感温蛋的人，各自的衣物保护：{ 名字: 系数 } */
function readCarrierShields(chatState) {
  const names = new Set(listCarriedEggs(chatState).map(({ owner, egg }) => getEggCare(egg).holder || owner));
  return Object.fromEntries([...names].map((name) => [name, getCarrierShield(chatState, name)]));
}

/** 换装、掀露、身体突然改变等明确事件：和事件前不同的人，从这一分钟起用新的保护；envChanged 列出刚改过冷热的人 */
function refreshChangedShields(chatState, before, envChanged = []) {
  for (const { owner, egg } of listCarriedEggs(chatState)) {
    const name = getEggCare(egg).holder || owner;
    const shield = getCarrierShield(chatState, name);
    if (!Number.isFinite(egg.shield) || before[name] !== shield || envChanged.includes(name)) egg.shield = shield;
  }
}

/** 推进到这一刻：到期的局部环境清掉；是取样日开头的，记下孵化者当时的衣物保护 */
function settleThermalBoundary(chatState) {
  const now = chatState.minutesPassed;
  clearExpiredEnvHeat(chatState, now);
  const cal = getActiveCalendar();
  for (const { owner, egg } of listCarriedEggs(chatState)) {
    if (nextShieldSample(egg, now, cal) === now) egg.shield = getCarrierShield(chatState, getEggCare(egg).holder || owner);
  }
}

/**
 * 画面上不经工具直接改历法、衣着、育儿袋或巢穴时用这个包住：先照旧条件结清，改完再更新衣物保护。
 * mutate 可以是 async；回传它的结果。
 */
export function withThermalSettlement(chatState, mutate) {
  accrueAllEggs(chatState);
  const before = readCarrierShields(chatState);
  const finish = (result) => { refreshChangedShields(chatState, before); return result; };
  const result = mutate();
  return typeof result?.then === 'function' ? result.then(finish) : finish(result);
}

/** 画面用：衣物保暖、漏风、掀解，加上她身边现在的冷热与来源 */
export function describeOutfitClimate(chatState, name) {
  const profile = chatState?.characters?.[name]?.profile;
  const { thermal, access } = profile ? describeOutfitCondition(profile) : describeClothing();
  const env = getEnvHeatInfo(chatState, name);
  return {
    thermal: { ...thermal, heat: env.heat, source: env.source, untilMinute: env.untilMinute },
    access: { ...access, hardToVent: env.heat === 'hot' && access.known && thermal.effectiveWarmth >= 2 && access.level <= 1 },
  };
}
export { getEnvHeatInfo, getEggLocation };

// ---- 巢穴与移蛋（1.8.2）----

const HEAT_CHOICES = Object.freeze(Object.keys(SEASON_HEATS));
/** 指不出是哪里的写法不能拿来建巢 */
const VAGUE_PLACES = /^(?:这里|這裡|那里|那裡|这边|那边|這邊|那邊|某处|某處|别处|別處|原处|原處|原地|另一处|另一處|其他地方|外面|不明|未知|下落不明)$/;

function addNest(chatState, name) {
  const nests = normalizeNests(chatState.nests);
  const nextId = normalizeNextNestId(nests, chatState.nextNestId);
  const nest = { id: `nest-${nextId}`, name, device: null };
  chatState.nests = [...nests, nest];
  chatState.nextNestId = nextId + 1;
  return nest;
}

export function createNest(chatState, name) {
  const text = String(name ?? '').trim();
  if (!text) return { applied: false, message: '请先填写巢穴名称。' };
  const nest = addNest(chatState, text);
  return { applied: true, nestId: nest.id, message: `已建立巢穴${text}。` };
}

export function renameNest(chatState, nestId, name) {
  const text = String(name ?? '').trim();
  const nest = findNest(chatState, nestId);
  if (!nest || !text) return { applied: false, message: nest ? '请先填写巢穴名称。' : '找不到这个巢穴。' };
  chatState.nests = chatState.nests.map((item) => (item === nest ? { ...item, name: text } : item));
  return { applied: true, nestId, message: `${nest.name}改名为${text}。` };
}

/** 巢里的蛋照旧条件结清后留在环境孵，蛋上自己指定的冷热保留 */
export function removeNest(chatState, nestId) {
  const nest = findNest(chatState, nestId);
  if (!nest) return { applied: false, message: '找不到这个巢穴。' };
  settleEggsWhere(chatState, (egg) => getEggCare(egg).nestId === nestId, (egg) => {
    const { nestId: _nestId, ...care } = egg.care;
    return { ...egg, care };
  });
  chatState.nests = chatState.nests.filter((item) => item !== nest);
  return { applied: true, message: `已删除巢穴${nest.name}，里面的蛋留在环境里孵。` };
}

/** 控温设备：cool／mild／hot 建立并开启，off 关掉。先照旧档位结清整巢 */
export function setNestDevice(chatState, nestId, heat) {
  const nest = findNest(chatState, nestId);
  if (!nest) return { applied: false, message: '找不到这个巢穴。' };
  if (heat !== 'off' && !HEAT_CHOICES.includes(heat)) return { applied: false, message: `巢穴设备只能是 ${[...HEAT_CHOICES, 'off'].join('、')}。` };
  const label = heat === 'off' ? '设备关着，跟随季节' : `设备维持${SEASON_HEATS[heat]}`;
  if (heat === 'off' ? !nest.device?.on : getNestHeat(nest) === heat) return { applied: true, unchanged: true, nestId, message: `${nest.name}的${label}，没有变动。` };
  settleEggsWhere(chatState, (egg) => getEggCare(egg).nestId === nestId, (egg) => egg);
  chatState.nests = chatState.nests.map((item) => (item === nest ? { ...item, device: heat === 'off' ? { ...item.device, on: false } : { on: true, heat } } : item));
  const inside = listAllEggs(chatState).filter(({ egg }) => getEggCare(egg).nestId === nestId);
  const following = inside.filter(({ egg }) => !getEggCare(egg).heat).length;
  return { applied: true, nestId, message: `${nest.name}的${label}，巢里 ${inside.length} 枚蛋，其中 ${following} 枚跟着设备。` };
}

function applyNestHeat(chatState, ids, heat, skip) {
  const found = findPendingEggs(chatState, ids);
  if (found.error) return skip(found.error);
  const nestIds = new Set(found.eggs.map(({ egg }) => getEggCare(egg).nestId));
  const [nestId] = nestIds;
  if (nestIds.size !== 1 || !findNest(chatState, nestId)) return skip('nestHeat 的蛋要都在同一个有名字的巢里环境孵；要先搬进巢就先用 bsTransferEgg。');
  const result = setNestDevice(chatState, nestId, heat);
  return result.applied ? { ...result, message: `bsIncubateEgg applied: ${result.message}` } : skip(result.message);
}

/** 把符合条件的蛋结清到当下，再套用 change；角色名下其他资料不动 */
function settleEggsWhere(chatState, match, change) {
  const now = Math.max(0, Number(chatState.minutesPassed) || 0);
  for (const [owner, character] of Object.entries(chatState.characters || {})) {
    const profile = character?.profile;
    if (!Array.isArray(profile?.hatchingEggs) || !profile.hatchingEggs.some((egg) => match(egg, owner))) continue;
    profile.hatchingEggs = profile.hatchingEggs.map((egg) => (match(egg, owner)
      ? change(hasEggTiming(egg) ? settleEgg(egg, now, getActiveCalendar(), getEggEnv(chatState, owner, egg)) : egg, owner) : egg));
  }
}

/** 照编号找还能操作的蛋；有一颗不成立就回 error */
function findPendingEggs(chatState, ids) {
  const now = Math.max(0, Number(chatState.minutesPassed) || 0);
  const all = listAllEggs(chatState);
  const eggs = [];
  for (const id of ids) {
    const matches = all.filter(({ egg }) => egg?.id === id && isHatchableEgg(egg) && hasEggTiming(egg));
    if (matches.length !== 1 || (!matches[0].egg.breach && getEggHatchMinute(matches[0].egg) <= now)) return { error: `找不到待孵蛋 ${id}（可能已经破壳）。` };
    eggs.push(matches[0]);
  }
  return { eggs };
}

const readEggIds = (value) => [...new Set((Array.isArray(value) ? value : [value]).map((id) => String(id ?? '').trim()).filter(Boolean))];

/** 目的地 → { place } 或 { error }；place = { type, nestId?, name?, create? } */
function readEggDestination(chatState, raw) {
  const byName = (text) => {
    if (!text || VAGUE_PLACES.test(text)) return { error: 'destination 要写得出是哪里；不知道去向用 {"type":"unknown"}。' };
    const matches = findNestsByName(chatState, text);
    if (matches.length > 1) return { error: `有 ${matches.length} 个巢都叫${text}，改用 {"type":"nest","nestId":"…"}：${matches.map((nest) => nest.id).join('、')}。` };
    const nest = matches[0] || findNest(chatState, text);
    return { place: nest ? { type: 'nest', nestId: nest.id, name: nest.name } : { type: 'nest', name: text, create: true } };
  };
  if (typeof raw === 'string') {
    // 有的模型把物件写成 JSON 字串送来
    if (!raw.trim().startsWith('{')) return byName(raw.trim());
    try { return readEggDestination(chatState, JSON.parse(raw)); } catch { return { error: 'destination 的格式读不懂。' }; }
  }
  const type = String(raw?.type || '');
  if (type === 'pouch') return { error: '蛋不能直接移进育儿袋；要交给别人袋孵用 bsIncubateEgg（site=pouch、holder）。' };
  if (type === 'unknown') return { place: { type } };
  if (type === 'carried') {
    const name = String(resolvePersonNameField(raw.name) ?? '').trim();
    return name ? { place: { type, name } } : { error: 'carried 要写是谁带着（name）。' };
  }
  if (type === 'nest') {
    const id = String(raw.nestId ?? '').trim();
    if (!id) return byName(String(raw.name ?? '').trim());
    const nest = findNest(chatState, id);
    return nest ? { place: { type, nestId: nest.id, name: nest.name } } : { error: `没有编号 ${id} 的巢。` };
  }
  return { error: 'destination 是地名，或 {"type":"nest","nestId"}、{"type":"carried","name"}、{"type":"unknown"}。' };
}

const isSamePlace = (a, b) => a.type === b.type && (a.type === 'nest' ? a.nestId === b.nestId : a.type !== 'carried' || a.name === b.name);
const describePlace = (place) => ({ nest: place.name, carried: `由${place.name}随身带着`, unknown: '下落不明', none: '没有指定巢' })[place.type];

/**
 * bsTransferEgg：只改位置，蛋的血缘、进度、伤与知情纪录都跟着蛋走。先全部检查过才动，任何一颗不行就整批不改。
 * 移动后一律改为环境孵、清掉蛋上指定的冷热；已经在目的地的蛋不动，重送同一次移动不会洗掉之后设的照护。
 */
function applyTransferEgg(chatState, args) {
  const skip = (reason) => ({ applied: false, message: `bsTransferEgg skipped: ${reason}` });
  // 幼体编号先逐项查过再去重：混了空的就整批不动，不能悄悄略过。空清单当作没给
  const rawChildIds = Array.isArray(args?.childIds) ? args.childIds : [args?.childIds].filter((id) => id !== undefined && id !== null && id !== '');
  if (rawChildIds.some((id) => typeof id !== 'string' || !id.trim())) return skip('childIds 里有空的或不是文字的编号，整批没有移交。照 pouchChildList 的 id 逐个填。');
  const childIds = readEggIds(rawChildIds);
  if (childIds.length) return applyTransferChild(chatState, args, childIds, skip);
  const ids = readEggIds(args?.eggIds);
  const exchangeIds = readEggIds(args?.exchangeEggIds);
  if (!ids.length) return skip('eggIds（待孵蛋，照 hatchingEggList 的 id）或 childIds（幼体，照 pouchChildList 的 id）必填一种。');
  if (exchangeIds.some((id) => ids.includes(id))) return skip('eggIds 与 exchangeEggIds 不能有同一颗蛋。');
  const target = readEggDestination(chatState, args.destination);
  if (target.error) return skip(target.error);
  const moving = findPendingEggs(chatState, ids);
  if (moving.error) return skip(moving.error);
  const exchanged = findPendingEggs(chatState, exchangeIds);
  if (exchanged.error) return skip(exchanged.error);
  let { place } = target;
  const placeOf = ({ owner, egg }) => getEggLocation(chatState, owner, egg);
  let source = null;
  if (exchangeIds.length) {
    if (place.type !== 'nest' || place.create) return skip('交换的目的地必须是已经有的巢。');
    const sources = moving.eggs.map(placeOf);
    const others = exchanged.eggs.map(placeOf);
    const done = sources.every((item) => isSamePlace(item, place)) && others.every((item) => item.type === 'nest' && !isSamePlace(item, place) && isSamePlace(item, others[0]));
    if (done) return { applied: true, unchanged: true, message: 'bsTransferEgg applied: 这些蛋已经交换过了，没有变动。' };
    [source] = sources;
    if (source.type !== 'nest' || isSamePlace(source, place) || !sources.every((item) => isSamePlace(item, source))) return skip('交换时 eggIds 要都来自同一个别的巢。');
    if (!others.every((item) => isSamePlace(item, place))) return skip(`exchangeEggIds 要都在${place.name}里。`);
  }
  const moves = new Map();
  for (const item of moving.eggs) if (place.create || !isSamePlace(placeOf(item), place)) moves.set(item.egg.id, 'in');
  for (const item of exchanged.eggs) moves.set(item.egg.id, 'out');
  if (!moves.size) return { applied: true, unchanged: true, message: `bsTransferEgg applied: 蛋已经在那里了（${describePlace(place)}），没有变动。` };
  const created = place.create === true;
  if (created) {
    const nest = addNest(chatState, place.name);
    place = { type: 'nest', nestId: nest.id, name: nest.name };
  }
  const secret = args.secret === true;
  const actor = String(args.actor ?? '').trim();
  const told = [];
  settleEggsWhere(chatState, (egg) => moves.has(egg.id), (egg, owner) => {
    const to = moves.get(egg.id) === 'in' ? place : source;
    const before = getEggLocation(chatState, owner, egg);
    told.push(`${owner}的 ${egg.id}：${describePlace(before)} → ${describePlace(to)}`);
    const next = withEggCare(egg, { site: 'environment', holder: null, heat: null, nestId: to.type === 'nest' ? to.nestId : null },
      { location: to.type === 'carried' ? { type: 'carried', name: to.name } : to.type === 'unknown' ? { type: 'unknown' } : null });
    if (secret || egg.secrecy) {
      next.secrecy = {
        believed: egg.secrecy?.believed || before,
        knownBy: [...new Set([...(egg.secrecy?.knownBy || []), actor, to.type === 'carried' ? to.name : ''])].filter(Boolean),
      };
    }
    return next;
  });
  return { applied: true, ...(place.nestId ? { nestId: place.nestId, nestCreated: created } : {}),
    message: `bsTransferEgg applied: ${told.join('；')}${place.type === 'nest' ? `（巢 ${place.nestId}${created ? '，新建' : ''}）` : ''}，都改为环境孵${secret ? `；只有${actor || '动手的人'}知道` : ''}。` };
}

/** 玩家更新谁知道蛋被暗中移动过；破壳后的孩子也照同一颗蛋的编号改 */
export function setEggAwareness(chatState, eggIds, name, aware) {
  const ids = readEggIds(eggIds);
  const who = String(name ?? '').trim();
  let count = 0;
  const change = (item) => {
    count += 1;
    const rest = item.secrecy.knownBy.filter((entry) => entry !== who);
    return { ...item, secrecy: { ...item.secrecy, knownBy: aware ? [...rest, who] : rest } };
  };
  if (who) {
    for (const character of Object.values(chatState.characters || {})) {
      const profile = character?.profile;
      if (Array.isArray(profile?.hatchingEggs)) profile.hatchingEggs = profile.hatchingEggs.map((egg) => (egg.secrecy && ids.includes(egg.id) ? change(egg) : egg));
      if (Array.isArray(profile?.children)) profile.children = profile.children.map((child) => (child?.secrecy && ids.includes(child.secrecy.eggId) ? change(child) : child));
    }
  }
  return count ? { applied: true, message: `${who}${aware ? '现在知道' : '不知道'}这${count}枚蛋的去向。` } : { applied: false, message: who ? '这些蛋没有被暗中移动过。' : '请先选择角色。' };
}

/** 注销角色或精方「之前」呼叫：这人替别人孵的蛋照旧条件结清、退回环境孵。已记的照护时间与名字留着 */
export function removePersonFromEggs(chatState, name) {
  reconcilePouchCare(chatState, name);
  releaseEggCare(chatState, (holder) => (holder === name ? `${name}离开了追踪名单` : ''));
  settleEggsWhere(chatState, (egg) => egg.location?.type === 'carried' && egg.location.name === name, (egg) => { const { location: _location, ...rest } = egg; return rest; });
}

/** 注销这个人会一并删掉的东西，给确认视窗用；没有就是空字串 */
export function describeUnregisterLoss(chatState, name) {
  const profile = chatState?.characters?.[name]?.profile;
  const count = (list) => (Array.isArray(list) ? list.length : 0);
  const children = Array.isArray(profile?.children) ? profile.children : [];
  const parts = [[children.length, '个孩子'], [count(profile?.hatchingEggs), '枚待孵蛋'], [count(profile?.pregnant?.fetuses), '个胎儿'], [count(profile?.base?.dormantEmbryos), '个沉睡胚胎']]
    .filter(([total]) => total > 0).map(([total, unit]) => `${total} ${unit}`);
  if (!parts.length) return '';
  const fostered = children.filter((child) => child?.pouchCare?.holder && child.pouchCare.holder !== name).length;
  return `名下的 ${parts.join('、')}会一并删除${fostered ? `，包括正由别人育幼的 ${fostered} 名` : ''}。`;
}

/** 改名「之前」呼叫：先结清，再把孵化者、携带者、进行中的照护统计与知情名单一起换名。孩子已封存的摘要维持当时的名字 */
export function renamePersonInEggs(chatState, from, to) {
  reconcilePouchCare(chatState);
  const swap = (name) => (name === from ? to : name);
  const rows = (list) => mergeCaregivers(list.map((row) => ({ ...row, name: swap(row.name) })));
  settleEggsWhere(chatState, () => true, (egg, owner) => {
    const next = { ...egg };
    if (egg.care?.holder) next.care = { ...egg.care, holder: swap(egg.care.holder) === swap(owner) ? null : swap(egg.care.holder) };
    if (egg.location?.name) next.location = { ...egg.location, name: swap(egg.location.name) };
    if (egg.incubation?.caregivers) next.incubation = { ...egg.incubation, caregivers: rows(egg.incubation.caregivers) };
    if (egg.secrecy) {
      const { believed, knownBy } = egg.secrecy;
      next.secrecy = { ...egg.secrecy, knownBy: [...new Set(knownBy.map(swap))], ...(believed?.type === 'carried' ? { believed: { ...believed, name: swap(believed.name) } } : {}) };
    }
    next.members = (egg.members || []).map((member) => (member?.incubation ? { ...member, incubation: rows(member.incubation) } : member));
    return next;
  });
  for (const character of Object.values(chatState.characters || {})) {
    const profile = character?.profile;
    for (const fetus of [...(profile?.pregnant?.fetuses || []), ...(profile?.base?.dormantEmbryos || []).map((item) => item?.fetus)]) if (fetus?.fatherClues) fetus.fatherClues = fetus.fatherClues.map(swap);
    if (profile?.pregnant?.fatherClues) profile.pregnant.fatherClues.names = profile.pregnant.fatherClues.names.map(swap);
    if (Array.isArray(profile?.children)) profile.children = profile.children.map((child) => (child?.secrecy || child?.pouchCare ? { ...child,
      ...(child.secrecy ? { secrecy: { ...child.secrecy, knownBy: [...new Set(child.secrecy.knownBy.map(swap))] } } : {}),
      ...(child.pouchCare ? { pouchCare: renameInPouchCare(child.pouchCare, swap) } : {}) } : child));
  }
}

function appendChildrenFromFetuses(profile, fetuses, { mode = 'natural', firstOrder = null, total = null } = {}) {
  // 1.7.2：同一次妊娠出生的孩子共用 birthPregnancy，注册时手足名字只在同一次妊娠里唯一对上才用
  const pregnant = profile.pregnant && typeof profile.pregnant === 'object' ? profile.pregnant : null;
  if (pregnant && !pregnant.pregnancyKey) pregnant.pregnancyKey = createChildId();
  const birthPregnancy = pregnant?.pregnancyKey || null;
  for (const fetus of fetuses) resolveThermalSex(fetus);
  prepareEggBirths(profile, fetuses);
  const children = Array.isArray(profile.children) ? profile.children.map((item) => ({ ...item })) : [];
  // 整蛋先冻结出生资料，破壳时才分配子女 ID。每枚蛋只在首胎携带交接单。
  const pending = new Map();
  for (const fetus of fetuses) {
    if (fetus.eggBirth?.form !== 'egg' || !fetus.hatchHandoff) continue;
    if (!Array.isArray(profile.hatchingEggs)) profile.hatchingEggs = [];
    const egg = { ...fetus.hatchHandoff, birthPregnancy, mode };
    egg.id = createEggId(egg, birthPregnancy || createChildId());
    egg.membrane = egg.amnionDurability / 100;
    for (const member of egg.members) assignSexRoll(member, fetuses.find((item) => item.embryoId === member.embryoId), egg.id, birthPregnancy);
    egg.newlyLaid = { suspects: listFatherSuspects(profile, fetuses, birthPregnancy, wombClockMinutes) }; // 初始照护要看精方与在场，由 assignNewEggCare 决定一次后拿掉
    // 产程中娩出的，processLabor 随后改记成实际娩出的那一分钟
    profile.hatchingEggs.push(startEggTiming(egg, wombClockMinutes));
    for (const member of fetus.hatchHandoff.members) pending.set(member.embryoId, member);
  }
  for (const [index, fetus] of fetuses.entries()) {
    const order = Number.isInteger(firstOrder) ? firstOrder + index : null;
    const record = buildChildRecord(profile, fetus, { birthPregnancy, mode, order, total });
    const member = pending.get(fetus.embryoId);
    if (member) member.childRecord = record;
    else children.push({ id: createChildId(), ...record, pouchCare: startPouchCare(record, String(fetus.embryoType || ''), wombClockMinutes) });
  }
  profile.children = children;
  linkNestedChildren(profile);
}

// 胚胎编号只在本次妊娠内有效。缺胎次或同次重号时，不凭年龄或数组顺序猜测。
function uniqueBirthSibling(children, child, embryoId) {
  if (!child?.birthPregnancy) return null;
  const matches = children.filter(other => other !== child && other?.birthPregnancy === child.birthPregnancy
    && other.birthEmbryoId === embryoId);
  return matches.length === 1 ? matches[0] : null;
}

function linkNestedChildren(profile) {
  const children = Array.isArray(profile?.children) ? profile.children : [];
  for (const child of children) {
    if (!child?.nestedInEmbryoId || child.nestedInChildId) continue;
    const host = uniqueBirthSibling(children, child, child.nestedInEmbryoId);
    if (host?.id) child.nestedInChildId = host.id;
  }
}

/**
 * 把代孕／寄生产下的孩子转交给 provider。
 *
 * 分娩逻辑只拿得到单一角色的 profile，无法写进别人的资料，
 * 所以先把孩子留在承载者名下并标注 provider，再由这里（有 chatState）转交。
 * provider 尚未注册时保留在承载者名下且保留标记，等对方注册后仍可辨认，
 * 总之不能像先前那样直接丢弃。
 */
function transferProviderChildren(chatState) {
  const characters = chatState?.characters;
  if (!characters || typeof characters !== 'object') return;
  assignNewbornCare(chatState);
  for (const [hostName, host] of Object.entries(characters)) {
    const children = Array.isArray(host?.profile?.children) ? host.profile.children : null;
    if (!children || children.length === 0) continue;
    const kept = [];
    let moved = false;
    for (const child of children) {
      const providerSources = uniqueNonEmptyStrings(child?.providerSources);
      // 多母源嵌合体默认登记在孕育者名下，只允许之后手动转移给其中一位母源。
      if (providerSources.length > 1) {
        kept.push(child);
        continue;
      }
      const provider = providerSources[0] || String(child?.provider || '').trim();
      const target = provider && provider !== hostName ? characters[provider] : null;
      if (!target?.profile) {
        kept.push(child);
        continue;
      }
      // 已经在正确的人名下，不必再留 provider 标记
      const { provider: _ignored, providerSources: _sources, ...received } = child;
      target.profile.children = [...(Array.isArray(target.profile.children) ? target.profile.children : []), received];
      moved = true;
    }
    if (moved) host.profile.children = kept;
  }
}

function resolveLaborStageHours(stage, fetusesCount, birthDifficulty) {
  const safeCount = Math.max(1, fetusesCount);
  const baseHours = LABOR_STAGE_BASE_HOURS[stage] || 0;
  const increment = LABOR_STAGE_INCREMENT[stage] || 0;
  return (baseHours + ((safeCount - 1) * increment)) * birthDifficulty;
}

function applyChildbirthInternal(profile, female, isNatural) {
  const pregnant = profile.pregnant || {};
  const base = profile.base || {};
  const notify = profile.notify || {};
  // 生出来了就没有藏的余地
  revealSuperfetationFetuses(profile, female, null, { force: true });
  const experience = profile.experience || {};
  const runtime = profile.__runtimeRef || null;
  // 出生顺序：先露那一胎先出，其余照下降得深的先出（原本照阵列顺序，先露的那胎可能被记成第 2 胎）
  const presentingId = pregnant.presentingEmbryoId;
  const remainingFetuses = (Array.isArray(pregnant.fetuses) ? pregnant.fetuses.map((item) => ({ ...item })) : [])
    .map((fetus, index) => ({ fetus, index }))
    .sort((a, b) => (Number(b.fetus.embryoId === presentingId) - Number(a.fetus.embryoId === presentingId))
      || ((Number(b.fetus.descentStage) || 0) - (Number(a.fetus.descentStage) || 0))
      || (a.index - b.index))
    .map(({ fetus }) => fetus);
  const companionEggs = remainingFetuses.reduce((sum, fetus) => sum + getCompanionEggCount(fetus), 0);
  const companionNote = companionEggs > 0 ? `，并排出${companionEggs}枚伴生卵` : '';
  const prolapseBefore = getProlapseGrade(profile);
  const analBefore = getAnalProlapseGrade(profile);
  if (remainingFetuses.length > 0) {
    recordDeliveredBulk(profile, remainingFetuses);
    // 阴道娩出才会把子宫往下带；手术产不算
    if (isNatural) {
      applyDeliveryProlapse(profile, remainingFetuses);
      applyDeliveryAnalProlapse(profile, remainingFetuses);
    }
    const deliveredBefore = clampNumber(pregnant.deliveredCount, 0, 99, 0);
    appendChildrenFromFetuses(profile, remainingFetuses, {
      mode: isNatural ? 'natural' : 'surgical',
      firstOrder: deliveredBefore + 1,
      total: deliveredBefore + remainingFetuses.length,
    });
  }
  const eggCount = remainingFetuses.filter(f => f.hatchHandoff).length;
  const childCount = remainingFetuses.filter(f => f.eggBirth?.form !== 'egg').length;
  const birthSummary = [childCount ? childCount + '个孩子' : '', eggCount ? eggCount + '枚待孵化的蛋' : ''].filter(Boolean).join('和');
  // 1.7.5：在场真实分娩的自然同步遇上 3 级硬滞留：孩子照记，但停在第三产程等处置，不直接进产后恢复
  if (isNatural && remainingFetuses.length > 0 && holdNaturalBirthForAfterbirth(profile, female, [...pregnant.fetuses])) {
    const blocked = getPendingAfterbirth(profile)[0];
    profile.notify = {
      ...notify,
      firstly: `${female}进入了第三产程·${AFTERBIRTH_DISPLAY_PHASE}`,
      secondly: `${female}自然分娩，生下了${birthSummary}${companionNote}；${blocked ? describeHardRetention(blocked) : '产后组织还没排出，要靠处置取出'}`,
    };
    noteProlapseWorsened(profile, female, prolapseBefore);
    noteAnalWorsened(profile, female, analBefore);
    return true;
  }
  const recoveryDays = settlePostpartumRecoveryDays(profile);
  // 生完是她亲身经历的结束：旧的怀孕认知归档，不必等模型补
  archiveBeliefAtBirth(profile);
  clearPregnancyState(profile);
  if (runtime) restorePregnancyPhysiology(profile, runtime);
  assignPostpartumRecoveryDays(profile, recoveryDays);
  base.stage = '产后恢复';
  base.days = 0;
  experience.naturalBirthExperience = clampNumber(experience.naturalBirthExperience, 0, 999, 0) + (isNatural ? 1 : 0);
  experience.surgicalBirthExperience = clampNumber(experience.surgicalBirthExperience, 0, 999, 0) + (isNatural ? 0 : 1);
  profile.experience = experience;
  profile.notify = {
    ...notify,
    firstly: `${female}进入了产后恢复`,
    secondly: remainingFetuses.length > 0
      ? (isNatural
        ? `${female}自然分娩，生下了${birthSummary}${companionNote}`
        : `${female}通过手术分娩，生下了${birthSummary}${companionNote}`)
      : (isNatural
        ? `${female}完成了自然分娩，进入产后恢复`
        : `${female}完成了手术分娩，进入产后恢复`),
  };
  profile.base = base;
  noteProlapseWorsened(profile, female, prolapseBefore);
  noteAnalWorsened(profile, female, analBefore);
  return true;
}

// ── 孕中孕的空间关系 ─────────────────────────────────
// nestedInEmbryoId 记的是血缘（内胎的母亲是宿主），永远保留给族谱用。
// 空间上是否还在宿主体内另看 nestedReleased：内胎胎囊破了，就代表宿主在母体宫内
// 把它生了出来，从此成为独立胎儿、自己竞争先露；没破的话两胎一起娩出。

/** 内胎仍包在宿主体内时回传宿主；已被生出（胎囊破）或宿主已不在时回传 null */
function getEnclosingHost(fetus, fetuses) {
  const hostId = fetus?.nestedInEmbryoId;
  if (hostId === undefined || hostId === null || fetus?.nestedReleased) return null;
  return fetuses.find((candidate) => candidate?.embryoId === hostId) || null;
}

/** 拿掉 lost 里的胎儿后留下的名单：还包在宿主体内的跟着宿主走（一层层往内算），已脱离的独立内胎留下、血缘不动 */
function dropFetusesWithEnclosed(fetuses, lost) {
  const gone = new Set(lost);
  let size;
  do {
    size = gone.size;
    for (const fetus of fetuses) if (gone.has(getEnclosingHost(fetus, fetuses))) gone.add(fetus);
  } while (gone.size > size);
  return fetuses.filter((fetus) => !gone.has(fetus));
}

// ── 三维子宫空间（1.7.2）───────────────────────────────
// 胎位改读 row（排）、lane（层内格位）与 descentStage；手足互动、壓迫、敲器官、鏡頭外手足戲与子宫图共用（womb_space.js）

/** 实际占空间的胎儿：已着床、没被包在宿主体内 */
function getWombOccupants(fetuses) {
  const list = Array.isArray(fetuses) ? fetuses : [];
  return list.filter((fetus) => fetus && !fetus.pendingImplantation && !getEnclosingHost(fetus, list));
}

/** 同殼（剛性，整颗平移）的成员：卵生系同 sacId 一颗蛋，含卵胎生未孵出的薄膜卵 */
function getShellMates(pregnant, fetus) {
  const unit = getDeliveryUnit(getWombOccupants(pregnant.fetuses), fetus, pregnant);
  return unit.length > 1 ? unit : [fetus];
}

/** 同囊（柔性，交换后整组仍须连通）的成员：胎生系同 sacId；同殼的不算在这里 */
function getSoftSacMates(pregnant, fetus) {
  if (getShellMates(pregnant, fetus).length > 1) return [fetus];
  const sac = getSacId(fetus);
  return sac ? getWombOccupants(pregnant.fetuses).filter((other) => getSacId(other) === sac) : [fetus];
}

/** 单胎上下移一层：同殼（刚性）不单独上下；同囊（柔性）落脚后整组仍须连通 */
function moveFetusToLevel(pregnant, fetus, level) {
  const fetuses = pregnant.fetuses;
  if (getShellMates(pregnant, fetus).length > 1) return false;
  return assignLaneAtLevel(getWombOccupants(fetuses), fetus, level, { group: getSoftSacMates(pregnant, fetus) });
}

/** 补齐格位（旧档第一次推进时迁移；之后读存好的位置）；pregnant 给了就把先露、前驱领头优先留在 Z0 */
function ensureWombSlots(fetuses, pregnant = null) {
  const occupants = getWombOccupants(fetuses);
  if (!occupants.length) return false;
  const pinnedIds = new Set([pregnant?.presentingEmbryoId, pregnant?.prodromalLeadEmbryoId].filter((id) => id !== null && id !== undefined));
  const pinned = new Set(occupants.filter((fetus) => pinnedIds.has(fetus.embryoId)));
  return reconcileWombSlots(occupants, { pinned, sacOf: getSacId });
}

/**
 * 读格位但不写回：全部都有格位就直接用；还有没补齐的（旧档、测试资料）就在副本上补齐再对照回原胎儿，
 * 查询（相邻、可及）不会顺手改到存档
 */
function readWombSlots(fetuses) {
  const occupants = getWombOccupants(fetuses);
  if (occupants.every(hasWombSlot)) return { occupants, of: (fetus) => fetus, back: (fetus) => fetus };
  const copies = occupants.map((fetus) => ({ ...fetus }));
  const toCopy = new Map(occupants.map((fetus, i) => [fetus, copies[i]]));
  const toOriginal = new Map(copies.map((copy, i) => [copy, occupants[i]]));
  reconcileWombSlots(copies, { sacOf: getSacId });
  return { occupants: copies, of: (fetus) => toCopy.get(fetus) || null, back: (copy) => toOriginal.get(copy) };
}

function getWombSwapOptions(pregnant, locked = new Set()) {
  return { shellOf: (fetus) => getShellMates(pregnant, fetus), sacOf: (fetus) => getSoftSacMates(pregnant, fetus), locked };
}

// ── 下降阶段 ─────────────────────────────────────────
// fetus.descentStage 是粗粒度的空间深度，阶段内的连续位置由产程进度派生，不另存：
// -3 宫顶、-2 宫中、-1 子宫低位、0 入盆、1 进入产道、2 着冠、3 先露部已出。
const DESCENT_TOP = -3;
const DESCENT_START = -2;
const DESCENT_LOW = -1;
const DESCENT_INLET = 0;
const DESCENT_CROWNED_OUT = 3;

/**
 * 子宫内各层的空间：宫顶窄、宫中最宽、低位次之，挤满时每层最多装全部胎量的这个比例；
 * 每层至少容得下一个单位（一胎，或同一颗蛋整组）。入口以下（>=0）由先露规则管。
 * 不看孕期阶段，看总胎量：一个足月胎（胎量 1）以内羊水空间够、不设限，
 * 之后逐渐收紧，到足月双胎（胎量 2）收到底。所以双胎约孕 28 周起一高一低、三胎孕晚初各占一层、
 * 五胎孕中就开始摊开，最后 2／2／1；逾期胎量再大也停在收到底的比例。
 */
const LEVEL_CAPACITY_SHARE = Object.freeze({ [-3]: 0.4, [-2]: 0.5, [-1]: 0.4 });
const LEVEL_CAPACITY_FREE_BULK = 1;
const LEVEL_CAPACITY_TIGHT_BULK = 2;
const CAPACITY_EPSILON = 1e-9;

/** 这一层此刻能装全部胎量的多少：没挤到时 1（不设限），挤满时降到 LEVEL_CAPACITY_SHARE */
function getLevelCapacity(level, totalBulk) {
  const tightness = clampNumber((totalBulk - LEVEL_CAPACITY_FREE_BULK) / (LEVEL_CAPACITY_TIGHT_BULK - LEVEL_CAPACITY_FREE_BULK), 0, 1, 0);
  return 1 - (1 - LEVEL_CAPACITY_SHARE[level]) * tightness;
}

/** 占空间的单位（同一颗蛋整组算一个）：成员、占全部胎量的比例、所在层（取最深的成员） */
function getSpaceUnits(profile, active) {
  const bulks = new Map(active.map((fetus) => [fetus, getFetusOccupiedBulk(profile, fetus)]));
  const total = [...bulks.values()].reduce((sum, value) => sum + value, 0);
  const units = [];
  for (const fetus of active) {
    const members = getDeliveryUnit(active, fetus, profile.pregnant);
    if (members[0] !== fetus) continue;
    const bulk = members.reduce((sum, member) => sum + (bulks.get(member) || 0), 0);
    units.push({
      members,
      share: total > 0 ? bulk / total : members.length / active.length,
      level: Math.max(...members.map((member) => getDescentStage(member))),
      order: Math.max(...members.map((member) => Number(member.embryoId) || 0)),
    });
  }
  units.totalBulk = total;
  return units;
}

/** unit 放进 level 后这一层装不装得下（这一层只有它自己时一律装得下） */
function levelFits(units, unit, level, totalBulk) {
  const others = units.filter((other) => other !== unit && other.level === level);
  if (others.length === 0) return true;
  const load = others.reduce((sum, other) => sum + other.share, 0) + unit.share;
  return load <= getLevelCapacity(level, totalBulk) + CAPACITY_EPSILON;
}

/** 胎动往上或往下移一层前先问：那一层还有没有空间 */
function canEnterLevel(profile, fetus, level) {
  const fetuses = Array.isArray(profile?.pregnant?.fetuses) ? profile.pregnant.fetuses : [];
  // 1.7.2：每格一胎，同排那一层要有空格。1.7.3 中央入口：各排 F、G 都能申请 H，入口由入盆竞争把关
  if (hasWombSlot(fetus)) {
    const occupants = getWombOccupants(fetuses);
    if (level < DESCENT_INLET && level !== getDescentStage(fetus) && !hasFreeCell(occupants, getFetusRow(fetus), level, fetus)) return false;
  }
  if (!(level in LEVEL_CAPACITY_SHARE)) return true;
  const row = hasWombSlot(fetus) ? getFetusRow(fetus) : null;
  const active = fetuses.filter((other) => !other?.pendingImplantation && !getEnclosingHost(other, fetuses)
    && (row === null || !hasWombSlot(other) || getFetusRow(other) === row));
  const all = getSpaceUnits(profile, active);
  const units = all.filter((unit) => unit.level <= DESCENT_LOW || unit.members.includes(fetus));
  const unit = units.find((item) => item.members.includes(fetus));
  return !unit || levelFits(units, unit, level, all.totalBulk);
}

/**
 * 超出容量的层把多的挤到相邻还有空间的层：挑最小、最晚来的先挪；宫顶往下挤、低位往上挤、宫中先往下。
 * 先露胎与产兆前驱的领头胎不挪（它们的位置由产程决定），但照样占空间。
 */
function settleLevelCapacity(profile, active, fixed) {
  // 1.7.2：容量按排各自整理（局部拥挤），换层时同排那一层要有足够空格
  const rows = new Map();
  for (const fetus of active) {
    const row = getFetusRow(fetus);
    if (!rows.has(row)) rows.set(row, []);
    rows.get(row).push(fetus);
  }
  for (const members of rows.values()) settleRowCapacity(profile, members, fixed);
}

function settleRowCapacity(profile, active, fixed) {
  const all = getSpaceUnits(profile, active);
  const totalBulk = all.totalBulk;
  if (totalBulk <= LEVEL_CAPACITY_FREE_BULK) return;
  const units = all.filter((unit) => unit.level <= DESCENT_LOW);
  if (units.length < 2) return;
  const loadOf = (level) => units.filter((unit) => unit.level === level).reduce((sum, unit) => sum + unit.share, 0);
  const routes = { [-3]: [-2, -1], [-2]: [-1, -3], [-1]: [-2, -3] };
  for (let guard = 0; guard < units.length * 4; guard += 1) {
    const over = [-3, -2, -1].find((level) => units.filter((unit) => unit.level === level).length > 1
      && loadOf(level) > getLevelCapacity(level, totalBulk) + CAPACITY_EPSILON);
    if (over === undefined) break;
    const movable = units.filter((unit) => unit.level === over && !unit.members.some((member) => fixed.has(member)))
      .sort((a, b) => a.share - b.share || b.order - a.order);
    let moved = false;
    for (const unit of movable) {
      const lanesFree = (level) => {
        const cells = level === -2 ? 3 : 2;
        const used = units.filter((other) => other !== unit && other.level === level).reduce((sum, other) => sum + other.members.length, 0);
        return cells - used >= unit.members.length;
      };
      const target = routes[over].find((level) => levelFits(units, unit, level, totalBulk) && lanesFree(level));
      if (target === undefined) continue;
      unit.level = target;
      moved = true;
      break;
    }
    if (!moved) break;
  }
  for (const unit of units) {
    for (const member of unit.members) {
      if (getDescentStage(member) === unit.level) continue;
      member.descentStage = unit.level;
      if (hasWombSlot(member)) assignLaneAtLevel(active, member, unit.level);
    }
  }
}

/**
 * 母体阶段决定一般胎儿最多能降到哪里（上限，不是固定值）。
 * 孕期各阶段都只到子宫低位，产兆前驱起才能入盆，第二产程才进产道。
 * 异期胎的「自身孕龄上限」在孕期同样是 -1，与母体上限一致，因此不另算。
 */
function getDescentCap(stage) {
  if (stage === '第二产程' || stage === '第三产程') return DESCENT_CROWNED_OUT;
  if (stage === '产兆前驱' || stage === '第一产程') return DESCENT_INLET;
  return DESCENT_LOW;
}

function getDescentStage(fetus) {
  const value = Number(fetus?.descentStage);
  return Number.isFinite(value) ? value : DESCENT_START;
}

// ── 真实分娩模式的硬阻塞 ─────────────────────────────
// 只在真实分娩模式成立；关闭时不建立、也不保留任何会让产程停住的结构性阻塞。
// 结果是结构化的 { type, embryoIds, message, hardBlock }，通知、调试、助产工具与未来 SVG 共用。
const OBSTRUCTION_STAGES = Object.freeze(['产兆前驱', '第一产程', '第二产程']);
/** 病理性双胎同时入盆的门槛 */
const INLET_INTRUSION_WEIGHT_RATIO = 0.85;
const INLET_INTRUSION_PRESSURE_RATIO = 0.66;
/** 构型成立时，第二胎每次往下挤真的卡进入口形成互锁的机率 */
const INLET_INTRUSION_CHANCE = 0.2;


// ── 产程伤胎与出生纪录（1.4.2）─────────────────────────
// 难产卡住、第二产程拖长、肩难产助产、急产会伤到胎儿；扣的是健康上限（100）的比例，
// 产程中不会因此流产，最低停在 1%。生蛋的不会缺氧，改扣那颗蛋的蛋壳（卵黄器官的 integrity，同壳一起扣）并记蛋壳受损；
// 不定型照魔法要害规则减半。
// 每一胎的经过记在 fetus.laborRecord，出生时整理进孩子的 birth。
export const LABOR_FETAL_HARM = Object.freeze({
  obstructedPerHour: 0.02,
  obstructedLatePerHour: 0.04,
  obstructedLateAfterHours: 2,
  prolongedPerHour: 0.01,
  prolongedFactor: 2,
  shoulderExtract: 0.025,
  shoulderInjuryChance: 0.15,
  precipitous: 0.015,
  precipitousInjuryChance: 0.1,
});
/** 早产、过期的界线（自身有效孕龄，人类换算） */
export const BIRTH_PRETERM_BEFORE_DAYS = 259;
export const BIRTH_POSTTERM_AFTER_DAYS = 294;

function getLaborRecord(fetus) {
  if (!fetus.laborRecord || typeof fetus.laborRecord !== 'object') fetus.laborRecord = { complications: [], injuries: [] };
  if (!Array.isArray(fetus.laborRecord.complications)) fetus.laborRecord.complications = [];
  if (!Array.isArray(fetus.laborRecord.injuries)) fetus.laborRecord.injuries = [];
  return fetus.laborRecord;
}

function noteLaborComplication(fetus, code) {
  const record = getLaborRecord(fetus);
  if (code && !record.complications.includes(code)) record.complications.push(code);
}

function noteLaborInjury(fetus, code) {
  const record = getLaborRecord(fetus);
  if (code && !record.injuries.includes(code)) record.injuries.push(code);
}

/** 扣胎儿健康（上限的比例）；生蛋的改扣蛋壳，出生纪录记蛋壳受损 */
function harmLaborFetus(fetus, ratio, pregnant = null) {
  if (!fetus || !(ratio > 0)) return 0;
  if (isShelledAtBirth(fetus) && !isHatchedInUtero(pregnant, fetus) && getOrganOfFetus(pregnant, fetus)?.kind !== 'placenta') {
    noteLaborComplication(fetus, 'shell_damaged');
    for (const organ of getShellOrgans(pregnant, fetus)) {
      organ.integrity = roundLaborTally(Math.max(shellFloor(getOwnDays(pregnant, fetus)), clampNumber(organ.integrity, 0, 1, 1) - ratio));
    }
    return 0;
  }
  const scale = String(fetus.embryoType || '胎生') === '不定型' ? 0.5 : 1;
  const floor = FETAL_HEALTH_BASE * FETAL_HEALTH_FLOOR_RATIO;
  const before = clampNumber(fetus.health, 0, FETAL_HEALTH_BASE, FETAL_HEALTH_BASE * 0.5);
  const after = Math.max(Math.min(before, floor), before - FETAL_HEALTH_BASE * ratio * scale);
  return addFetalHealth(fetus, after - before);
}

/** 产程里逐段累加的帐只去掉浮点尾数：取到两三位的话，推进切得越细、舍入次数越多，结果会跟着步长漂 */
function roundLaborTally(value) {
  return Math.round(value * 1e9) / 1e9;
}

/** 卡住的这段时间：前 2 小时每小时 2%，之后 4%（缺氧加重） */
function harmObstructedFetuses(pregnant, obstruction, hours) {
  if (!obstruction || !(hours > 0)) return;
  const fetuses = Array.isArray(pregnant?.fetuses) ? pregnant.fetuses : [];
  for (const id of obstruction.embryoIds || []) {
    const fetus = fetuses.find((item) => item.embryoId === id);
    if (!fetus) continue;
    const record = getLaborRecord(fetus);
    const before = clampNumber(record.obstructedHours, 0, 9999, 0);
    const after = before + hours;
    const limit = LABOR_FETAL_HARM.obstructedLateAfterHours;
    const early = Math.max(0, Math.min(after, limit) - before);
    const late = Math.max(0, after - Math.max(before, limit));
    record.obstructedHours = roundLaborTally(after);
    noteLaborComplication(fetus, obstruction.type);
    // 前置堵住的是宫颈口，不是挤压胎儿：1.7.0 不扣胎儿健康（出血与它的后果在 1.7.1）
    if (obstruction.type === 'placenta_previa') continue;
    harmLaborFetus(fetus, early * LABOR_FETAL_HARM.obstructedPerHour + late * LABOR_FETAL_HARM.obstructedLatePerHour, pregnant);
  }
}

/** 胎体下降拖过这一族预期时数的 2 倍：超出的每小时 1% */
function harmProlongedDescent(fetus, hours, expectedHours, pregnant = null) {
  if (!fetus || !(hours > 0) || !(expectedHours > 0)) return;
  const record = getLaborRecord(fetus);
  const before = clampNumber(record.descentHours, 0, 9999, 0);
  const after = before + hours;
  record.descentHours = roundLaborTally(after);
  const limit = expectedHours * LABOR_FETAL_HARM.prolongedFactor;
  const excess = Math.max(0, after - limit) - Math.max(0, before - limit);
  if (excess <= 0) return;
  noteLaborComplication(fetus, 'prolonged_second_stage');
  harmLaborFetus(fetus, excess * LABOR_FETAL_HARM.prolongedPerHour, pregnant);
}

export const LABOR_COMPLICATION_LABELS = Object.freeze({
  shoulder_dystocia: '肩难产',
  twin_lock: '双胎互锁',
  transverse: '横位难产',
  placenta_previa: '胎盘前置',
  cephalopelvic: '太大卡在入口',
  prolonged_second_stage: '第二产程延长',
  precipitous: '急产',
  shell_damaged: '蛋壳受损',
  membrane_rupture_in_labor: '产程中破膜',
});
// 产伤不写具体部位与症状：121 族的身体各不相同（史莱姆没有神经、蛋没有头皮），交给模型照这一族的身体描写
export const LABOR_INJURY_LABELS = Object.freeze({ stuck: '卡住时留下的产伤', rushed: '急产留下的产伤' });
export const BIRTH_MODE_LABELS = Object.freeze({ natural: '自然产', assisted: '助产', surgical: '手术产' });
export const BIRTH_TERM_LABELS = Object.freeze({ preterm: '早产', term: '足月', postterm: '过期' });

/** 产程中这一胎遇到的事（文字），没有就回空字串 */
export function describeLaborRecord(record) {
  if (!record || typeof record !== 'object') return '';
  // 卡住的时数一并写出：产伤怎么描写，要看这次分娩的整体情况（卡了多久、多急）
  const stuckHours = clampNumber(record.obstructedHours, 0, 9999, 0);
  return [
    ...(Array.isArray(record.complications) ? record.complications.map((code) => {
      const label = LABOR_COMPLICATION_LABELS[code] || code;
      return stuckHours >= 0.5 && ['shoulder_dystocia', 'twin_lock', 'transverse', 'placenta_previa', 'cephalopelvic'].includes(code) ? `${label}（卡住约 ${Math.round(stuckHours)} 小时）` : label;
    }) : []),
    ...(Array.isArray(record.injuries) ? record.injuries.map((code) => LABOR_INJURY_LABELS[code] || code) : []),
  ].join('、');
}

/** 没孵到足期就离壳的，写进出生纪录；足期的回空字串 */
function describeEarlyHatch(birth, detailed = false) {
  if (!(Number(birth.hatchProgress) < 1)) return '';
  return `${birth.hatchRescued ? '破膜后保育离壳' : '提前破壳'}${detailed ? `（发育约 ${Math.floor(Number(birth.hatchProgress) * 100)}%${birth.frailDays > 0 ? `，虚弱期 ${birth.frailDays} 天` : ''}）` : ''}`;
}

/** 孩子的出生纪录文字：「第 2 胎（共 3 胎），孕 38 周早产，自然产，肩难产，出生健康 72%」 */
export function describeBirthRecord(birth) {
  if (!birth || typeof birth !== 'object') return '';
  const order = Number.isInteger(birth.order) && Number.isInteger(birth.of) && birth.of > 1 ? `第 ${birth.order} 胎（共 ${birth.of} 胎）` : '';
  const weeks = Number.isFinite(Number(birth.gestationDays)) ? `孕 ${Math.round(Number(birth.gestationDays) / 7)} 周${BIRTH_TERM_LABELS[birth.term] || ''}` : '';
  const labor = describeLaborRecord(birth);
  const health = Number.isFinite(Number(birth.healthRatio)) ? `出生健康 ${Math.round(Number(birth.healthRatio) * 100)}%` : '';
  const membrane = birth.membrane ? `带膜出生${Number(birth.yolkReserve) > 0 ? '（卵黄还剩一些）' : ''}` : '';
  return [order, weeks, BIRTH_MODE_LABELS[birth.mode] || '', birth.form === 'egg' ? '整蛋娩出' : '', describeEarlyHatch(birth, true), membrane, labor, health].filter(Boolean).join('，');
}

/**
 * 出生概况一句（常驻提示词）：足月或早产、生产方式、多胞胎中第几个。
 * 孕周、难产、产伤、出生健康这些细节只在注册这个孩子时给（describeBirthRecord）
 */
export function describeBirthNote(birth) {
  if (!birth || typeof birth !== 'object') return '';
  const term = BIRTH_TERM_LABELS[birth.term] || '';
  const mode = BIRTH_MODE_LABELS[birth.mode] || '';
  const order = Number.isInteger(birth.order) && Number.isInteger(birth.of) && birth.of > 1 ? `${birth.of} 胞胎中第 ${birth.order} 个出生` : '';
  return [`${term}${mode}`, birth.form === 'egg' ? '体外孵化' : '', describeEarlyHatch(birth), order].filter(Boolean).join('，');
}

/** 早孵的孩子现在还弱不弱：虚弱期内才有字，追上后回空字串 */
export function describeFrailChild(child) {
  const days = getFrailDaysLeft(child);
  return days > 0 ? `体弱，要保暖、勤喂，约 ${days} 天后追上` : '';
}

/** 出生纪录：生产方式、出生孕龄与早产／过期、第几个出生、并发症、产伤、出生健康 */
function buildBirthRecord(profile, fetus, { mode = 'natural', order = null, of = null } = {}) {
  const effectivePregnantDays = clampNumber(profile?.pregnant?.effectivePregnantDays, 0, 99999, 0);
  const gestationDays = Math.round(Math.max(0, effectivePregnantDays - clampNumber(fetus?.conceivedAtDays, 0, 99999, 0)));
  const record = fetus?.laborRecord && typeof fetus.laborRecord === 'object' ? fetus.laborRecord : {};
  return {
    mode: record.mode === 'assisted' && mode === 'natural' ? 'assisted' : mode,
    gestationDays,
    term: gestationDays < BIRTH_PRETERM_BEFORE_DAYS ? 'preterm' : gestationDays > BIRTH_POSTTERM_AFTER_DAYS ? 'postterm' : 'term',
    ...(Number.isInteger(order) && order > 0 ? { order } : {}),
    ...(Number.isInteger(of) && of > 0 ? { of } : {}),
    complications: Array.isArray(record.complications) ? [...record.complications] : [],
    injuries: Array.isArray(record.injuries) ? [...record.injuries] : [],
    // 卡住的时数一并留着：出生纪录的文字要写出卡了多久
    ...(clampNumber(record.obstructedHours, 0, 9999, 0) > 0 ? { obstructedHours: Math.round(clampNumber(record.obstructedHours, 0, 9999, 0) * 100) / 100 } : {}),
    healthRatio: Math.round(getFetalHealthRatio(fetus) * 100) / 100,
    ...(fetus?.eggBirth ? { embryoType: fetus.embryoType, form: fetus.eggBirth.form, eggReason: fetus.eggBirth.reason } : {}),
    ...(fetus?.birthMembrane ? { membrane: true, yolkReserve: Number(fetus.birthMembrane.reserve) || 0 } : {}),
  };
}

/** 各类硬阻塞可用的助产解法，写进难产警示 */
const OBSTRUCTION_ADVICE = Object.freeze({
  transverse: '可用 bsAssistFetalPosition（action=rotate）把胎儿转成头位或臀位，',
  twin_lock: '可用 bsAssistFetalPosition（action=rotate）把其中一胎小幅转开解开互锁（两胎都已入盆，最多转 30°，例如头位那胎转到 targetAngle=30），',
  shoulder_dystocia: '可用 bsAssistFetalPosition（action=rotate）转动肩部或（action=extract）助产拉出，',
});
/** 这几种只有手术产解得开：转、托、拉都没用 */
const SURGERY_ONLY_OBSTRUCTIONS = Object.freeze(['placenta_previa', 'cephalopelvic']);

// ── 胎重难产与急产（1.7.1，并入 LABOR_FETAL_WEIGHT_PLAN）─────────────
// 胎重是相对母体的大小（体型差受孕时已换算），母体体型不再打折；承载耐受与经产经验可抵消偏大的难产。
// 偏大（1.25）不给硬难产，只走既有的产程时间、疲劳、疼痛乘数。
// 头盆不称：真实模式、超巨胎（≥ 2.0）起，先露胎入盆时判一次（2.0 约 8%、2.5 约 20%、3.0 约 32%），只能手术产。
// 肩难产：真实模式、巨大胎（≥ 1.5）起另一条胎重路径（1.5 约 5%、2.0 约 12%、3.0 约 26%），与「宫压满＋活力归零」并存。
// 急产：两种模式都有，很小（≤ 0.67）起、宫缩够强（宫压 ≥ 66%）时每小时掷（0.67 约 4%、0.5 约 10%、0.33 约 18%）
const CEPHALOPELVIC_MIN_WEIGHT = 2.0;
const CEPHALOPELVIC_BASE = 0.08;
const CEPHALOPELVIC_SLOPE = 0.24;
const CEPHALOPELVIC_MAX = 0.4;
const HEAVY_SHOULDER_MIN_WEIGHT = 1.5;
const HEAVY_SHOULDER_BASE = 0.05;
const HEAVY_SHOULDER_SLOPE = 0.14;
const HEAVY_SHOULDER_MAX = 0.3;
const SMALL_PRECIPITOUS_MAX_WEIGHT = 0.67;
const SMALL_PRECIPITOUS_SLOPE = 0.08;
const SMALL_PRECIPITOUS_MAX = 0.2;
// 经产：每次自然产 −15%，最多 −45%
const HEAVY_DYSTOCIA_PARITY_STEP = 0.15;
const HEAVY_DYSTOCIA_PARITY_MAX_BIRTHS = 3;

/** 偏大难产的机率倍率：承载耐受高（> 1）按比例打折，经产再打折 */
function getHeavyDystociaRelief(profile) {
  const tolerance = clampNumber(profile?.bio?.breedTolerance, 0.1, 100, 1);
  const births = Math.min(HEAVY_DYSTOCIA_PARITY_MAX_BIRTHS, Math.floor(clampNumber(profile?.experience?.naturalBirthExperience, 0, 999, 0)));
  return (1 / Math.max(1, tolerance)) * (1 - HEAVY_DYSTOCIA_PARITY_STEP * births);
}

const fetusWeightOf = (fetus) => clampNumber(fetus?.weight, 0.33, 3.0, 1.0);
// 乱数从顶端判：测试把 Math.random 固定成 0 时不发生
const rollFromTop = (chance) => chance > 0 && Math.random() > 1 - chance;

/** 先露胎入盆时判一次头盆不称，结果记在胎儿身上（之后不重抽）；离场、非真实模式、蛋不判 */
function rollCephalopelvic(profile, fetus) {
  if (!fetus || fetus.cephalopelvic !== undefined || !isRealisticLabor(profile) || profile?.base?.isHere === false) return;
  const embryoType = String(fetus.embryoType || '胎生');
  if (embryoType !== '胎生' && embryoType !== '卵胎生') return;
  const weight = fetusWeightOf(fetus);
  if (weight < CEPHALOPELVIC_MIN_WEIGHT) return;
  const chance = Math.min(CEPHALOPELVIC_MAX, CEPHALOPELVIC_BASE + CEPHALOPELVIC_SLOPE * (weight - CEPHALOPELVIC_MIN_WEIGHT)) * getHeavyDystociaRelief(profile);
  fetus.cephalopelvic = rollFromTop(chance);
}

/** 胎重路径的肩难产：先露部刚出时判一次 */
function rollHeavyShoulderDystocia(profile, fetus) {
  if (!isRealisticLabor(profile) || fetus?.shoulderRelieved || profile?.base?.isHere === false) return false;
  if (String(fetus?.embryoType || '胎生') !== '胎生' || !isHeadPresentation(fetus)) return false;
  const weight = fetusWeightOf(fetus);
  if (weight < HEAVY_SHOULDER_MIN_WEIGHT) return false;
  const chance = Math.min(HEAVY_SHOULDER_MAX, HEAVY_SHOULDER_BASE + HEAVY_SHOULDER_SLOPE * (weight - HEAVY_SHOULDER_MIN_WEIGHT)) * getHeavyDystociaRelief(profile);
  return rollFromTop(chance);
}

/** 小胎急产每小时的机率（领头那胎够小才有）：偏离 s＝ln(胎重)／ln(1.5) */
function getSmallPrecipitousChance(fetus) {
  const weight = fetusWeightOf(fetus);
  if (!fetus || weight > SMALL_PRECIPITOUS_MAX_WEIGHT) return 0;
  const s = Math.log(weight) / Math.log(1.5);
  return clampNumber(SMALL_PRECIPITOUS_SLOPE * (-s - 0.5), 0, SMALL_PRECIPITOUS_MAX, 0);
}

/** 第一产程：胎重 < 1 时总时数乘 胎重^0.5（小的开得快）；偏重不放慢（第二产程已乘胎重） */
function getSmallFetusFirstStageFactor(profile) {
  const pregnant = profile?.pregnant;
  if (!pregnant) return 1;
  const lead = getPresentingFetus(pregnant) || pickDeepestFetus(getFreeFetuses(pregnant));
  if (!lead) return 1;
  return Math.min(1, Math.sqrt(fetusWeightOf(lead)));
}

function isRealisticLabor(profile) {
  return Boolean(profile?.immune?.realisticLabor);
}

/** 横位只对胎生、卵胎生与锁定生胎的胎转卵生构成硬阻塞；蛋与不定型不会卡住 */
function isHardTransverse(fetus) {
  const embryoType = String(fetus?.embryoType || '胎生');
  const lockedLive = embryoType === '胎转卵生' && !isShelledAtBirth(fetus);
  if (embryoType !== '胎生' && embryoType !== '卵胎生' && !lockedLive) return false;
  return isTransversePosition(Number.isFinite(Number(fetus?.tendencyAngle)) ? fetus.tendencyAngle : 0);
}

/**
 * 双胎互锁（locked twins）只有一种构型：先露胎臀位先下来、第二胎头位，两个下巴互相勾住。
 * 反过来（先露头位、第二胎臀位）不算，第二胎只会在子宫低位等候
 */
function isLockedTwins(presenting, second) {
  if (isShelledAtBirth(presenting) || isShelledAtBirth(second)) return false;
  const lead = Number.isFinite(Number(presenting?.tendencyAngle)) ? wrapAngle(presenting.tendencyAngle) : 0;
  const breech = lead >= 165 && lead <= 195;
  return breech && isHeadPresentation(second);
}

function isHeadPresentation(fetus) {
  const angle = Number.isFinite(Number(fetus?.tendencyAngle)) ? wrapAngle(fetus.tendencyAngle) : 0;
  return angle <= 15 || angle >= 345;
}

/** 正要通过入口的那一胎：已锁定的先露胎、前驱领头胎儿，否则是最深者 */
function getInletCandidate(profile, active) {
  const pregnant = profile.pregnant;
  return active.find((fetus) => fetus.embryoId === pregnant.presentingEmbryoId)
    || active.find((fetus) => fetus.embryoId === pregnant.prodromalLeadEmbryoId)
    || pickDeepestFetus(active);
}

function getFreeFetuses(pregnant) {
  const fetuses = Array.isArray(pregnant?.fetuses) ? pregnant.fetuses : [];
  return fetuses.filter((fetus) => !fetus?.pendingImplantation && !getEnclosingHost(fetus, fetuses));
}

/**
 * 当前的硬阻塞（依位置、角度与胚型判定，不另掷骰）：
 * - shoulder_dystocia：先露胎已在 3 并留下肩难产标记，直到助产或手术产处理。
 * - twin_lock：臀位先露胎在入口 0，头位的第二胎病理性挤进来与它下巴互勾；不会自己解开，只能转开或手术产。
 * - transverse：正要通过入口的胎儿（<=0）为胎生／卵胎生横位，只能停在子宫低位。
 * - placenta_previa：胎盘完全前置（或不定型组织沾粘）堵住宫颈口，谁都过不了入口，只能手术产。
 *   这一项不看真实分娩模式，两种模式都成立：提示早已告诉模型「不能顺产」，系统不能自己顺产生下来。
 */
export function getLaborObstruction(profile) {
  // 离场没人能助产或手术产：硬阻塞一律不成立，产程自己走完；回场后恢复判定
  if (profile?.base?.isHere === false) return null;
  if (!OBSTRUCTION_STAGES.includes(String(profile?.base?.stage || ''))) return null;
  const pregnant = profile.pregnant || {};
  const active = getFreeFetuses(pregnant);
  if (active.length === 0) return null;
  const blocking = getCervixBlockingOrgan(pregnant);
  if (blocking) {
    const candidate = getInletCandidate(profile, active);
    return {
      type: 'placenta_previa',
      embryoIds: candidate ? [candidate.embryoId] : [],
      message: blocking.kind === 'amorphous' ? '共生核扎根堵住宫颈口，无法自然分娩' : '胎盘完全前置、堵住宫颈口，无法自然分娩',
      hardBlock: true,
    };
  }
  if (!isRealisticLabor(profile)) return null;
  const presenting = active.find((fetus) => fetus.embryoId === pregnant.presentingEmbryoId) || null;

  if (presenting?.shoulderDystocia) {
    return { type: 'shoulder_dystocia', embryoIds: [presenting.embryoId], message: '胎头已出但肩部卡住（肩难产）', hardBlock: true };
  }
  if (presenting?.cephalopelvic === true && getDescentStage(presenting) <= DESCENT_INLET) {
    return { type: 'cephalopelvic', embryoIds: [presenting.embryoId], message: '胎儿太大，卡在骨盆入口下不来', hardBlock: true };
  }
  const intruder = active.find((fetus) => fetus.inletIntruder && getDescentStage(fetus) === DESCENT_INLET);
  if (intruder && presenting && getDescentStage(presenting) === DESCENT_INLET && isLockedTwins(presenting, intruder)) {
    return {
      type: 'twin_lock',
      embryoIds: [presenting.embryoId, intruder.embryoId],
      message: '臀位的先露胎与头位的另一胎在骨盆入口互锁',
      hardBlock: true,
    };
  }
  const candidate = getInletCandidate(profile, active);
  if (candidate && getDescentStage(candidate) <= DESCENT_INLET && isHardTransverse(candidate)) {
    return { type: 'transverse', embryoIds: [candidate.embryoId], message: '领头的胎儿呈横位，无法入盆', hardBlock: true };
  }
  return null;
}

/**
 * 肩难产：真实模式、胎生头位的先露胎刚到 3，宫压已达上限而活力归零。
 * 条件缺一不成立；成立后留下持久标记，普通时间推进不会移除胎儿或新增孩子。
 */
function isShoulderDystocia(profile, fetus) {
  if (!isRealisticLabor(profile) || fetus?.shoulderRelieved) return false;
  if (profile?.base?.isHere === false) return false;
  if (String(fetus?.embryoType || '胎生') !== '胎生' || !isHeadPresentation(fetus)) return false;
  if (getDescentStage(fetus) !== DESCENT_CROWNED_OUT) return false;
  const pressureCap = getUterinePressureCap(profile);
  if (clampNumber(profile?.base?.uterinePressure, 0, pressureCap, 0) < pressureCap) return false;
  return clampNumber(profile?.base?.vitality, 0, 9999, 100) <= 0;
}

const DESCENT_STAGE_TEXT = Object.freeze({
  '-3': '顶到宫顶', '-2': '宫中', '-1': '子宫低位', 0: '入盆', 1: '进入产道', 2: '着冠', 3: '先露部已出',
});

/**
 * 给提示词与追踪页用的紧凑位置文字；数值、座标与内部编号都不外露。
 * 卡住的状况直接写进文字，让叙事知道这一胎现在动不了。
 */
export function describeFetalPosition(pregnant, fetus) {
  const fetuses = Array.isArray(pregnant?.fetuses) ? pregnant.fetuses : [];
  if (fetus?.pendingImplantation) return '待着床';
  if (getEnclosingHost(fetus, fetuses)) return '在宿主胎儿体内';
  if (fetus?.shoulderDystocia) return '先露部已出，肩部卡住';
  const depth = getDescentStage(fetus);
  if (fetus?.inletIntruder && depth === DESCENT_INLET) return '与另一胎在入口互锁';
  return DESCENT_STAGE_TEXT[depth] || '宫中';
}

/** 下降最深者；同值取 embryoId 较小者（稳定、与阵列顺序无关） */
function pickDeepestFetus(fetuses) {
  if (fetuses.length === 0) return null;
  return fetuses.reduce((best, fetus) => (
    getDescentStage(fetus) > getDescentStage(best)
    || (getDescentStage(fetus) === getDescentStage(best) && Number(fetus.embryoId) < Number(best.embryoId))
      ? fetus : best
  ));
}

/**
 * 产兆前驱的领头胎儿：进入前驱时选定并记在 prodromalLeadEmbryoId，
 * 中途不因别的胎儿刚好也降到低位就换人；原本那胎不在了才重选。
 */
function getProdromalLead(profile, active) {
  const pregnant = profile.pregnant;
  // 1.7.3 中央入口：各排都能产生领头，换排不取消领头、不重置倒数；
  // 原领头不在了才重选：下降最深者，同深取离入口深度近的，再取 embryoId 小的
  const current = active.find((fetus) => fetus.embryoId === pregnant.prodromalLeadEmbryoId);
  if (current) return current;
  const lead = pickInletCandidate(active, getOpenPelvicZ(active));
  pregnant.prodromalLeadEmbryoId = lead ? lead.embryoId : null;
  return lead;
}

/** H 空着时这一轮的入口深度：按当时宫腔排数重新定中心（入盆以后读 pregnant.inletPelvicZ 的锁定值） */
function getOpenPelvicZ(active) {
  return getPelvicZ(getCavityRowCount(active));
}

/** 下降最深者；同深取原排离入口深度近的，再取 embryoId 小的（与阵列顺序无关）。单排时等同 pickDeepestFetus */
function pickInletCandidate(fetuses, pelvicZ) {
  if (fetuses.length === 0) return null;
  const gap = (fetus) => Math.abs(getFetusRow(fetus) - pelvicZ);
  return fetuses.reduce((best, fetus) => {
    const depth = getDescentStage(fetus) - getDescentStage(best);
    if (depth !== 0) return depth > 0 ? fetus : best;
    const closer = gap(best) - gap(fetus);
    if (Math.abs(closer) > 1e-9) return closer > 0 ? fetus : best;
    return Number(fetus.embryoId) < Number(best.embryoId) ? fetus : best;
  });
}

/**
 * 产兆前驱的助产位置带是 -2 → -1 → 0，每一格对应初始前驱时长 T 的一半：
 * 剩余 > T 为 -2（被托高过）、T/2~T 为 -1、<= T/2 入盆。
 * 托高／促降（bsAssistFetalPosition）只需把剩余时间加减 T/2，位置自然跟着一致。
 */
function getProdromalLeadDescent(profile) {
  const initialHours = getProdromalInitialHours(profile);
  const remaining = clampNumber(profile?.pregnant?.prodromalRemainingHours, 0, 9999, initialHours);
  if (remaining > initialHours) return DESCENT_START;
  if (remaining > initialHours / 2) return DESCENT_LOW;
  return DESCENT_INLET;
}

/**
 * 所有位置变更后都要经过这里，维持空间不变量：
 * 1. 待着床的胚胎没有位置；包在宿主体内的内胎与宿主同步。
 * 2. 其余胎儿夹在 [-3, 母体阶段上限]，缺值者从 -2（宫中）起算。
 * 3. 有胎儿到达入口（>=0）而尚无先露胎时，锁定下降最深者（同值取 embryoId 较小者）。
 * 4. 入口以后（>=0）只容先露胎一胎；其他越界者退回子宫低位 -1。
 *    病理性的双胎同时入盆由 F 步的硬阻塞判定另行开放。
 */
function reconcileFetalDescent(profile) {
  const pregnant = profile?.pregnant;
  const fetuses = Array.isArray(pregnant?.fetuses) ? pregnant.fetuses : [];
  if (fetuses.length === 0) return;
  gatherSharedSacs(fetuses);
  const stage = String(profile?.base?.stage || '');
  const cap = getDescentCap(stage);

  const realistic = isRealisticLabor(profile);

  const active = [];
  for (const fetus of fetuses) {
    if (fetus?.pendingImplantation) {
      delete fetus.descentStage;
      continue;
    }
    if (getEnclosingHost(fetus, fetuses)) continue;
    fetus.descentStage = Math.max(DESCENT_TOP, Math.min(cap, Math.round(getDescentStage(fetus))));
    active.push(fetus);
  }

  // 1.7.2：格位（排、层内格）先补齐。1.7.3 中央入口：各排 F、G 都能入盆、当前驱领头或参与互锁，
  // 入盆后保留原排原格，不再强制换到 Z0
  ensureWombSlots(fetuses, pregnant);
  const presentingAtInlet = () => active.some((fetus) => fetus.descentStage >= DESCENT_INLET
    && (fetus.embryoId === pregnant.presentingEmbryoId || !pregnant.presentingEmbryoId));

  if (stage === '产兆前驱') {
    // 领头胎儿（暂定）的位置由前驱剩余时间推导，但最多到子宫低位；到了可以入盆的时候（过半），
    // 由各排 F、G 一起竞争中央入口（多胎抢入盆），不再让原领头直接入盆
    const lead = getProdromalLead(profile, active);
    const allowed = getProdromalLeadDescent(profile);
    const presentingFetus = active.find((fetus) => fetus.embryoId === pregnant.presentingEmbryoId && fetus.descentStage >= DESCENT_INLET);
    if (allowed < DESCENT_INLET && presentingFetus) {
      // 托高回去：已入盆的先露退回低位，之后重新竞争
      presentingFetus.descentStage = Math.min(presentingFetus.descentStage, allowed);
    }
    if (lead && lead !== presentingFetus) {
      const target = Math.min(allowed, DESCENT_LOW);
      if (target !== lead.descentStage && (target < lead.descentStage || hasFreeCell(getWombOccupants(fetuses), getFetusRow(lead), target, lead))) {
        lead.descentStage = target;
        assignLaneAtLevel(getWombOccupants(fetuses), lead, target);
      }
    }
    for (const fetus of active) {
      if (fetus !== lead && fetus.embryoId !== pregnant.presentingEmbryoId) fetus.descentStage = Math.min(fetus.descentStage, DESCENT_LOW);
    }
    if (allowed >= DESCENT_INLET && !presentingAtInlet()) settleInletContest(profile, active, { prodromal: true });
  } else if ((stage === '第一产程' || (stage === '第二产程' && pregnant.laborPhase === '间歇期'))
    && !active.some((fetus) => fetus.descentStage >= DESCENT_INLET)) {
    // 第一产程没有胎儿在入口（例如前驱早段破水），或多胎间歇期上一胎刚出生时：各排 F、G 竞争中央入口，
    // 当轮必定决胜（不得卡住产程）；各排 F、G 都空着才由最深的胎儿入盆（同深取离入口深度近的）。
    // 下一胎从入口开始下降，不继承上一胎的进度
    if (!settleInletContest(profile, active, { prodromal: false })) {
      const pelvicZ = getOpenPelvicZ(active);
      const deepest = pickInletCandidate(realistic ? active.filter((fetus) => !isHardTransverse(fetus)) : active, pelvicZ);
      if (deepest) {
        deepest.descentStage = DESCENT_INLET;
        pregnant.inletPelvicZ = pelvicZ;
      }
    }
  }

  if (!realistic) {
    // 关闭真实分娩模式：清掉结构性阻塞的标记，不移动任何胎儿（多出来的入口占用由容量规则收回）
    for (const fetus of fetuses) {
      delete fetus.inletIntruder;
      delete fetus.shoulderDystocia;
    }
  } else {
    // 真实模式：胎生／卵胎生横位最多停在子宫低位，不能入盆
    for (const fetus of active) {
      if (fetus.descentStage === DESCENT_INLET && isHardTransverse(fetus)) fetus.descentStage = DESCENT_LOW;
    }
  }
  // 完全前置堵住宫颈口（两种模式都挡；离场时照其他硬阻塞放行）：谁都过不了入口
  if (profile?.base?.isHere !== false && OBSTRUCTION_STAGES.includes(stage) && getCervixBlockingOrgan(pregnant)) {
    for (const fetus of active) fetus.descentStage = Math.min(fetus.descentStage, DESCENT_LOW);
  }

  let presenting = active.find((fetus) => fetus.embryoId === pregnant.presentingEmbryoId) || null;
  // 先露锁定只在入口以后成立：退回负值区域（托高、退回妊娠阶段）就释放，之后重新竞争。
  // 第二、三产程例外——每胎开始胎体下降时即锁定，E 步接上产程下降前它可能还在高位。
  const inBirthStage = cap >= DESCENT_CROWNED_OUT;
  if (presenting && !inBirthStage && presenting.descentStage < DESCENT_INLET) presenting = null;
  if (!presenting && !inBirthStage) pregnant.presentingEmbryoId = null;
  if (!presenting) {
    presenting = pickDeepestFetus(active.filter((fetus) => fetus.descentStage >= DESCENT_INLET));
    if (presenting) pregnant.presentingEmbryoId = presenting.embryoId;
  }
  // 入口以后只容先露胎；唯一的例外是真实模式的互锁：头位的第二胎与仍在 0 的臀位先露胎卡在一起。
  // 互锁一被转开就不成立，第二胎随即退回子宫低位——这正是 rotate 解开互锁的方式
  let intruderKept = false;
  for (const fetus of active) {
    if (fetus === presenting || fetus.descentStage < DESCENT_INLET) {
      if (fetus.descentStage < DESCENT_INLET) delete fetus.inletIntruder;
      continue;
    }
    const mayIntrude = realistic && fetus.inletIntruder && !intruderKept && fetus.descentStage === DESCENT_INLET
      && presenting && presenting.descentStage === DESCENT_INLET && isLockedTwins(presenting, fetus);
    if (mayIntrude) {
      intruderKept = true;
      continue;
    }
    fetus.descentStage = DESCENT_LOW;
    delete fetus.inletIntruder;
  }

  // 先露胎入盆（停在入口）那一刻判一次头盆不称；判中就卡在入口，下面的进产道被挡住
  if (presenting && OBSTRUCTION_STAGES.includes(stage) && presenting.descentStage === DESCENT_INLET) rollCephalopelvic(profile, presenting);

  // 第二产程的位置只读 phase 边界：胎体下降进产道 1、胎体娩出着冠 2；
  // 受入口阻塞时先露胎留在原地，肩难产停在 3。阶段内细进度由 effectiveLaborHours / threshold 派生
  if (stage === '第二产程' && presenting && !presenting.shoulderDystocia) {
    const obstruction = getLaborObstruction(profile);
    const inletBlocked = obstruction && obstruction.type !== 'shoulder_dystocia';
    if (!inletBlocked && presenting.descentStage <= DESCENT_INLET && PUSH_PHASES.has(pregnant.laborPhase)) {
      squeezeCervicalCores(profile, presenting);
    }
    if (pregnant.laborPhase === '胎体下降' && !inletBlocked) presenting.descentStage = Math.max(presenting.descentStage, 1);
    if (pregnant.laborPhase === '胎体娩出' && !inletBlocked) presenting.descentStage = Math.max(presenting.descentStage, 2);
  }

  // 孕晚起各层有容量：多胎不会全挤在宫顶。入口竞争期间保留各排低位并排的候选（判胜负前不把较小的推回宫中）
  const fixed = new Set([presenting, active.find((fetus) => fetus.embryoId === pregnant.prodromalLeadEmbryoId)].filter(Boolean));
  if (OBSTRUCTION_STAGES.includes(stage)) {
    for (const fetus of active) if (fetus.descentStage === DESCENT_LOW) fixed.add(fetus);
  }
  settleLevelCapacity(profile, active, fixed);

  // 同一颗蛋（带壳出生、同 sacId）是一个物理单位：整组跟着领头的位置（先露在组里就照先露，否则照最深的）
  for (const fetus of active) {
    const unit = getDeliveryUnit(active, fetus, profile.pregnant);
    if (unit.length < 2 || unit[0] !== fetus) continue;
    const lead = unit.find((member) => member === presenting) || pickDeepestFetus(unit);
    for (const member of unit) {
      member.descentStage = lead.descentStage;
      if (member !== lead) delete member.inletIntruder;
    }
  }

  for (const fetus of fetuses) {
    const host = getEnclosingHost(fetus, fetuses);
    if (host && !fetus.pendingImplantation) fetus.descentStage = getDescentStage(host);
  }
  ensureWombSlots(fetuses, pregnant);
  syncInletLock(pregnant, active);
  wearLaborMembranes(profile);
}

/**
 * 1.7.3：入口深度锁定到入盆者退出或娩出为止；H 与产道都空了就解除，下一轮按当时排数重新定中心。
 * 旧档（或除错工具直接放进入口）缺锁定值时，按入盆者原排在内的当时排数补一次，之后读档、重画都不重算。
 */
function syncInletLock(pregnant, active) {
  if (!active.some((fetus) => getDescentStage(fetus) >= DESCENT_INLET)) {
    delete pregnant.inletPelvicZ;
    return;
  }
  if (typeof pregnant.inletPelvicZ !== 'number' || !Number.isFinite(pregnant.inletPelvicZ)) {
    pregnant.inletPelvicZ = getPelvicZ(countRows(active));
  }
}

// ── 多胎抢入盆（1.7.2；1.7.3 中央入口）─────────────────
// 各排 F、G 都能申请唯一的 H，H 位于中央深度 pelvicZ = (R − 1) / 2，竞争力多乘深度倍率 D。
// 母体亲合度与手足记忆只给模型决定搶先或退讓的意图，不进胜负公式。
// 同一轮（同一个故事小时）重算、读档、重画都读同一份结果，不重掷、不重扣。
const INLET_TIE_VITALITY = 2;

/** 现在这一轮的钥匙：阶段 × 妊娠小时 × 产程小时 */
function getInletRoundKey(profile) {
  const pregnant = profile.pregnant || {};
  return `${profile?.base?.stage || ''}:${Math.floor(clampNumber(pregnant.pregnantDays - laborDayLag, 0, 99999, 0) * 24 + 1e-6)}:${Math.floor(clampNumber(pregnant.effectiveLaborHours, 0, 99999, 0))}`;
}

function getInletPresentation(fetus, unit, pregnant) {
  if (unit.length > 1 || isShelledAtBirth(fetus) || (String(fetus?.embryoType || '') === '卵胎生' && !isHatchedInUtero(pregnant, fetus))) return 'egg';
  if (String(fetus?.embryoType || '') === '不定型') return 'amorphous';
  if (isHeadPresentation(fetus)) return 'head';
  const angle = Number.isFinite(Number(fetus?.tendencyAngle)) ? wrapAngle(fetus.tendencyAngle) : 0;
  if (angle >= 165 && angle <= 195) return 'breech';
  if (isTransversePosition(angle)) return 'transverse';
  return 'oblique';
}

/** 一个竞争单位的入盆竞争力（同殼整颗：胎重取总和、健康与活动取平均）；depth 为先露端原排的深度倍率 */
function getInletUnitStrength(profile, unit, leadId, depth = 1) {
  const pregnant = profile.pregnant || {};
  const day = Math.floor(clampNumber(pregnant.pregnantDays - laborDayLag, 0, 99999, 0) + 1e-7);
  const options = { storyDay: day, effectiveDays: (Number(pregnant.effectivePregnantDays) || 0) - laborDayLag * clampNumber(getGestationEffectiveSpeed(profile), 0, PRODROMAL_GESTATION_SPEED_MAX, 1) };
  const weight = unit.reduce((sum, fetus) => sum + clampNumber(fetus.weight, 0.33, 3, 1), 0);
  const health = unit.reduce((sum, fetus) => sum + clampNumber(fetus.health, 0, 100, 50), 0) / unit.length;
  const activity = unit.reduce((sum, fetus) => sum + getActivityFactor(getFetalDailyActivity(fetus, options)), 0) / unit.length;
  return getInletStrength({ weight, activity, health, presentation: getInletPresentation(unit[0], unit, pregnant), isLead: unit.some((fetus) => fetus.embryoId === leadId), depth });
}

/** 竞争单位的身分：成员里最小的 embryoId（与阵列顺序无关） */
function getInletUnitId(unit) {
  return Math.min(...unit.map((fetus) => Number(fetus.embryoId) || 0));
}

/**
 * H 空着时收齐各排 F、G 的下降意图（按分娩单位去重）：只有一个合格单位就直接入盆；两个以上同轮竞争。
 * 同囊（柔性）各自竞争；同殼（刚性）整颗只竞争一次，以先露端（低位成员里离入口深度最近者）的原排算一次 D。
 * 三个以上单位按 E^γ / Σ E^γ 一次抽出胜者；僵持只看竞争力最高的两个单位。
 * 产兆前驱允许僵持（维持并排、H 仍空、扣母体活力、僵持的两单位记一次推挤）；正式产程当轮决胜。
 * 入盆时锁定本轮 pelvicZ（pregnant.inletPelvicZ），胜者保留原排原格。回传是否有单位入盆。
 */
function settleInletContest(profile, active, { prodromal = false } = {}) {
  const pregnant = profile.pregnant;
  if (profile?.base?.isHere !== false && getCervixBlockingOrgan(pregnant)) return false;
  if (getCavityRowCount(active) === 0) return false;
  const realistic = isRealisticLabor(profile);
  const pelvicZ = getOpenPelvicZ(active);
  const gap = (fetus) => Math.abs(getFetusRow(fetus) - pelvicZ);
  const units = [];
  const seen = new Set();
  for (const fetus of active) {
    if (seen.has(fetus) || fetus.descentStage !== DESCENT_LOW) continue;
    const members = getDeliveryUnit(active, fetus, profile.pregnant).filter((member) => active.includes(member));
    for (const member of members) seen.add(member);
    if (realistic && members.some(isHardTransverse)) continue;
    // 同殼整颗只由低位的先露端申请一次；先露端取离入口深度最近者，同距取 embryoId 小的
    const head = members.filter((member) => member.descentStage === DESCENT_LOW)
      .sort((a, b) => gap(a) - gap(b) || Number(a.embryoId) - Number(b.embryoId))[0] || fetus;
    units.push({ members, head, id: getInletUnitId(members), depth: getInletDepthFactor(getFetusRow(head), pelvicZ) });
  }
  if (units.length === 0) return false;
  const enter = (unit) => {
    for (const member of unit.members) member.descentStage = DESCENT_INLET;
    pregnant.presentingEmbryoId = unit.head.embryoId;
    if (prodromal) pregnant.prodromalLeadEmbryoId = unit.head.embryoId;
    pregnant.inletPelvicZ = pelvicZ;
    return true;
  };
  if (units.length === 1) return enter(units[0]);
  // 不依阵列顺序、排号、左右格或编号先到先得：单位照身分排好再交给决定性乱数（顺序只决定乱数对应到谁）
  units.sort((a, b) => a.id - b.id);
  const key = `${getInletRoundKey(profile)}:${units.map((unit) => unit.id).join('/')}`;
  const cached = pregnant.inletContest && pregnant.inletContest.key === key ? pregnant.inletContest : null;
  let result = cached;
  if (!result) {
    const leadId = pregnant.prodromalLeadEmbryoId;
    const strengths = units.map((unit) => getInletUnitStrength(profile, unit.members, leadId, unit.depth));
    const cap = Math.max(1, getUterinePressureCap(profile));
    const u = clampNumber(profile?.base?.uterinePressure, 0, cap, 0) / cap;
    const outcome = resolveInletRound(strengths, { u, prodromal, random: createSeededRandom(`inlet:${key}`) });
    result = { key, tie: outcome.tie, winner: outcome.winner === null ? null : units[outcome.winner].id, pelvicZ };
    if (outcome.pair) result.pair = outcome.pair.map((index) => units[index].id);
    pregnant.inletContest = result;
    if (result.tie) {
      const [a, b] = outcome.pair.map((index) => units[index].head);
      applyInletStalemate(profile, a, b);
    }
  }
  if (result.tie) return false;
  const winner = units.find((unit) => unit.id === result.winner || unit.members.some((member) => member.embryoId === result.winner));
  return winner ? enter(winner) : false;
}

/** 僵持：扣母体活力 2 × 耐受承受係数（不扣胎儿），双方各记一次推挤；体感提示节流到这一轮一次 */
function applyInletStalemate(profile, a, b) {
  const base = profile.base || {};
  base.vitality = Math.max(0, clampNumber(base.vitality, 0, 9999, 100) - INLET_TIE_VITALITY * getMaternalStrainFactor(profile));
  const now = Math.max(0, Number(wombClockMinutes) || 0);
  recordFetalMemory(profile, a, b.embryoId, 'shoved', now);
  recordFetalMemory(profile, a, b.embryoId, 'shovedBy', now);
  recordFetalMemory(profile, b, a.embryoId, 'shoved', now);
  recordFetalMemory(profile, b, a.embryoId, 'shovedBy', now);
  const notify = profile.notify || {};
  const note = '下腹两侧同时往下挤，谁也没先挤进骨盆，压迫感一阵阵加重';
  const current = String(notify.secondly || '').trim();
  if (!current.includes(note)) profile.notify = { ...notify, secondly: current ? `${current}；${note}` : note };
}

/** 胎儿记忆与入盆僵持用的故事时钟（分钟）：时间推进与工具呼叫时更新 */
let wombClockMinutes = 0;
/** 产兆前驱推进到一半时，孕日已经先加到终点；这里记当下离终点还差几天，按小时判定的事照当时的孕日算 */
let laborDayLag = 0;

/** 胎囊已破的内胎解绑：保留当下的位置，之后与其他胎儿一样活动与竞争入口 */
function releaseRupturedNestedFetuses(pregnant) {
  const fetuses = Array.isArray(pregnant?.fetuses) ? pregnant.fetuses : [];
  for (const fetus of fetuses) {
    const host = getEnclosingHost(fetus, fetuses);
    if (!host || clampNumber(fetus?.amnionDurability, -100, 100, 100) > 0) continue;
    if (isSealedNestedFetus(fetus, fetuses)) continue;
    fetus.nestedReleased = true;
    if (Number.isFinite(Number(host.descentStage))) fetus.descentStage = Number(host.descentStage);
  }
}

// ── 胎囊 ─────────────────────────────────────────────
// 羊膜耐久存在每胎的 fetus.amnionDurability。同一 sacId 共用一个胎囊（1.7.0 起；同卵只共胎盘、各自羊膜囊的不算）：
// 扣一次、结果同步给整组。待着床胚胎还没有胎囊；孕中孕内胎有自己的胎囊，
// 它一破，内胎就被宿主生出来（见 releaseRupturedNestedFetuses）。
const AMNION_INTACT = 100;

function hasMaternalSac(fetus) {
  return !fetus?.pendingImplantation;
}

/** 共用胎囊（胎生同羊膜囊、卵生系同壳）的组号；待着床或独立囊为 0 */
function getSharedSacGroup(fetus) {
  if (!hasMaternalSac(fetus)) return 0;
  return getSacId(fetus);
}

/** 与这一胎同一胎囊的全部成员（阵列顺序）；没有共用胎囊时就是自己 */
function getSacBlock(fetuses, fetus) {
  const group = getSharedSacGroup(fetus);
  return group > 0 ? fetuses.filter((other) => getSharedSacGroup(other) === group) : [fetus];
}

/**
 * 一个胎囊在子宫里是一整块空间：同一胎囊的成员在阵列（左右顺序）中必须相邻。
 * 就地收拢到该组第一个成员的位置，组内与其余胎儿的相对顺序不变
 */
function gatherSharedSacs(fetuses) {
  gatherSacMembers(fetuses);
}

function getAmnionSacs(pregnant) {
  const fetuses = Array.isArray(pregnant?.fetuses) ? pregnant.fetuses : [];
  const sacs = [];
  const byGroup = new Map();
  for (const fetus of fetuses) {
    if (!hasMaternalSac(fetus)) continue;
    // 卵胎生已在宫内孵出：胎膜随蛋壳破了，不再是胎囊（不算母亲破水）
    if (isHatchedInUtero(pregnant, fetus)) continue;
    // 封在胎转卵生宿主壳里的内胎：胎囊碰不到，不扣耐久、也不能破
    if (isSealedNestedFetus(fetus, fetuses)) continue;
    const group = getSharedSacGroup(fetus);
    if (group > 0) {
      if (byGroup.has(group)) {
        byGroup.get(group).members.push(fetus);
        continue;
      }
      const sac = { members: [fetus] };
      byGroup.set(group, sac);
      sacs.push(sac);
    } else {
      sacs.push({ members: [fetus] });
    }
  }
  return sacs;
}

function getSacDurability(sac) {
  return Math.min(...sac.members.map((fetus) => clampNumber(fetus?.amnionDurability, -100, 100, AMNION_INTACT)));
}

function setSacDurability(sac, value) {
  for (const fetus of sac.members) fetus.amnionDurability = value;
}

function getSacOfFetus(pregnant, fetus) {
  if (!fetus) return null;
  return getAmnionSacs(pregnant).find((sac) => sac.members.includes(fetus)) || null;
}

// 助产和急产只强制破普通胎囊。卵膜由产程节点磨损，出生形式按当下壳膜判定。
function ruptureDeliverySacs(profile, sacs) {
  const intact = sacs.filter(sac => sac && getSacDurability(sac) > 0
    && !sac.members.some(f => getOrganOfFetus(profile.pregnant, f)?.kind === 'yolk'));
  const before = intact.map(getSacDurability);
  for (const sac of intact) setSacDurability(sac, 0);
  cueRupture(profile, intact, applyRuptureGush(profile, intact, before));
}

/** 缺值的胎儿补成完整胎囊；同卵组若数值不一致，以较破的那个为准同步 */
function ensureAmnionMetadata(pregnant) {
  for (const fetus of Array.isArray(pregnant?.fetuses) ? pregnant.fetuses : []) {
    if (!Number.isFinite(Number(fetus?.amnionDurability))) fetus.amnionDurability = AMNION_INTACT;
  }
  for (const sac of getAmnionSacs(pregnant)) setSacDurability(sac, getSacDurability(sac));
  releaseRupturedNestedFetuses(pregnant);
}

/** 子宫里剩下的全是已在宫内孵出的卵胎生：没有任何胎囊，母亲这次不会破水（不是「已破水」） */
export function isWaterlessBrood(pregnant) {
  const fetuses = Array.isArray(pregnant?.fetuses) ? pregnant.fetuses : [];
  return getAmnionSacs(pregnant).length === 0 && fetuses.some((fetus) => isHatchedInUtero(pregnant, fetus));
}

/** 这一胎所在胎囊的耐久；还没着床（没有胎囊）时回传 null */
export function getFetusAmnionDurability(pregnant, fetus) {
  const sac = getSacOfFetus(pregnant, fetus);
  return sac ? getSacDurability(sac) : null;
}

/** 先露胎的胎囊耐久：提示与追踪页据此判断「是否已破水」。没有胎囊可看时回传 null */
export function getPresentingAmnionDurability(pregnant) {
  const sac = getSacOfFetus(pregnant, getPresentingFetus(pregnant)) || getAmnionSacs(pregnant)[0];
  return sac ? getSacDurability(sac) : null;
}

/** 下降越深的胎囊分到越多磨损；descentStage 建立前一律视为 -2，等于平均分 */
function getSacWearWeight(sac) {
  const depth = Math.max(...sac.members.map((fetus) => (Number.isFinite(Number(fetus?.descentStage)) ? Number(fetus.descentStage) : -2)));
  return Math.max(1, depth + 4);
}

function isSacVisible(sac) {
  return sac.members.some(isFetusKnownToCharacter);
}

/**
 * 破水状态按胎囊分（1.7.5 第四阶段）：混合胚型、分囊多胎不能只看先露。
 * sacs 只列可见胎囊（标签用可见序号）；未察觉的胎囊只透露「有没有已破的」，不给身份。
 * hatched：有可见胎已在宫内孵出（没有破水这一步），不遮蔽其他完整胎囊。
 * single：只有一个可见胎囊、没有孵出胎、也没有未察觉的已破囊，沿用整体一句的旧说法
 */
export function getRuptureStatus(pregnant) {
  const fetuses = Array.isArray(pregnant?.fetuses) ? pregnant.fetuses : [];
  const visible = fetuses.filter(isFetusKnownToCharacter);
  const all = getAmnionSacs(pregnant);
  const sacs = all.filter(isSacVisible).map((sac) => {
    const numbers = sac.members.filter(isFetusKnownToCharacter).map((fetus) => visible.indexOf(fetus) + 1).sort((a, b) => a - b);
    const durability = getSacDurability(sac);
    return { label: `第${numbers.join('、')}胎`, durability, intact: durability > 0 };
  });
  const hiddenRuptured = all.some((sac) => !isSacVisible(sac) && getSacDurability(sac) <= 0);
  const hatched = visible.some((fetus) => isHatchedInUtero(pregnant, fetus));
  const intact = sacs.filter((sac) => sac.intact);
  const ruptured = sacs.filter((sac) => !sac.intact);
  return { sacs, intact, ruptured, hiddenRuptured, hatched, single: sacs.length === 1 && !hatched && !hiddenRuptured };
}

const joinSacLabels = (list) => list.map((sac) => sac.label).join('、');

/** 破水的画面事件：破掉的胎囊里有看得见的胎儿才记；未揭晓的隐藏胎破水不记，免得剧透 */
function cueRupture(profile, sacs, gushes = []) {
  if (!sacs.some(isSacVisible)) return;
  // 画面演看得见的那一囊（分囊破水不能演错池）
  const visible = sacs.filter(isSacVisible).map(getSacPoolKey);
  const gush = gushes.find((item) => visible.includes(item.poolKey)) || null;
  const poolKey = gush?.poolKey || visible[0] || null;
  const round = getFluidRound(profile);
  // 同批已见红：破水直接带血，盖过见红演出
  const bloody = round.bloodyShow ? { bloody: true } : {};
  if (round.bloodyShow) round.bloodyRupture = true;
  const cue = setRoundCue(profile, 'rupture', { payload: poolKey ? { poolKey, medium: 'amniotic', ...(gush ? { amountMl: gush.amountMl } : {}), ...bloody } : (round.bloodyShow ? bloody : null) });
  if (cue?.type === 'rupture') round.ruptureSeq = cue.seq;
}

/**
 * 一次事件的磨损：total 是全部胎儿负担的合计，多胎挤在同一个子宫里，
 * 每个胎囊都承受这份总压力——下降最深的吃满，较高位的按深度比例递减，
 * 所以胎数越多、每个胎囊破得越快。floor 是这一阶段不准磨穿的下限（产程前为 1）。
 * factorOf 是各囊自己的折扣（蛋壳保护），不影响其他囊分到的份量。
 * 回传这一次被磨破的胎囊。
 */
function distributeAmnionWear(sacs, total, floor = -100, onRupture = null, factorOf = () => 1) {
  const weights = sacs.map(getSacWearWeight);
  const deepest = Math.max(1, ...weights);
  const ruptures = [];
  sacs.forEach((sac, index) => {
    const current = getSacDurability(sac);
    if (current <= 0) return;
    const wear = (total * weights[index]) / deepest * factorOf(sac);
    const next = Math.max(floor, current - wear);
    // 1.7.5 第四阶段：磨损在这一段内线性累积，磨穿的囊记下在段内第几成磨穿，按先后逐囊破
    if (next <= 0) ruptures.push({ sac, next, fraction: wear > 0 ? clampNumber(current / wear, 0, 1, 1) : 1 });
    else setSacDurability(sac, next);
  });
  ruptures.sort((a, b) => a.fraction - b.fraction);
  for (const { sac, next, fraction } of ruptures) {
    if (onRupture) onRupture(sac, next, fraction);
    else setSacDurability(sac, next);
  }
  return ruptures.map((item) => item.sac);
}

/** 有蛋壳挡着的内膜，产程中按时间的磨损打几折（1.8.0） */
export const SHELLED_LABOR_AMNION_WEAR = 0.5;

/** 这一囊外面有没有实体蛋壳：整颗蛋（同壳一起）以硬壳形式过产道才算。薄膜卵、失壳、未转卵与普通羊膜都不算 */
function hasShellAroundSac(profile, sac) {
  const pregnant = profile.pregnant;
  const [lead] = sac.members;
  if (!isShelledAtBirth(lead) || getOrganOfFetus(pregnant, lead)?.kind !== 'yolk' || isHatchedInUtero(pregnant, lead)) return false;
  return getEggPassageForm(getEggDetails(profile, getDeliveryUnit(pregnant.fetuses, lead, pregnant))) === 'shell';
}

/**
 * 产程中的羊膜磨损与强制破膜。
 * - forceRupture：scope='presenting' 只破先露普通胎囊（快速娩出），'all' 破全部普通胎囊（第三产程收尾）。
 * - 第一产程：总扣量按下降位置分给全部胎囊；第二产程只磨先露胎囊。有蛋壳的囊只受一半。
 */
function applyLaborAmnionWear(profile, female, options = {}) {
  const pregnant = profile.pregnant || {};
  const stage = String(profile?.base?.stage || '');
  const presentingSac = getSacOfFetus(pregnant, getPresentingFetus(pregnant));

  if (options.forceRupture) {
    ruptureDeliverySacs(profile, options.scope === 'all' ? getAmnionSacs(pregnant) : [presentingSac]);
    profile.pregnant = pregnant;
    return false;
  }

  const drainBase = Math.max(1, clampNumber(pregnant.fetalEnergyDrain, 0, 9999, 1));
  // 磨损倍率就是这一段的时数换算，不设上下限：几分钟的零头不补到 0.1，一次推进很久也不封顶
  const multiplier = clampNumber(options.multiplier, 0, 9999, 1);
  const sacs = stage === '第二产程' ? [presentingSac].filter(Boolean) : getAmnionSacs(pregnant);
  // 段内磨穿时点：先把孕液结清到那一刻（还没破），再破膜、一次涌出，之后的时间按破了的池算
  const window = options.window;
  const gushes = [];
  const ruptured = distributeAmnionWear(sacs, drainBase * multiplier, -100, (sac, next, fraction) => {
    if (window) settleFluidAtLaborHours(profile, window.start + fraction * window.hours);
    setSacDurability(sac, next);
    gushes.push(...applyRuptureGush(profile, [sac], [1]));
  }, (sac) => (hasShellAroundSac(profile, sac) ? SHELLED_LABOR_AMNION_WEAR : 1));
  // distributeAmnionWear 只回传这次由正值磨穿的囊
  cueRupture(profile, ruptured, gushes);
  releaseRupturedNestedFetuses(pregnant);
  profile.pregnant = pregnant;

  // 未揭晓的异期胎破水不通报，免得剧透
  if (ruptured.some(isSacVisible) && !options.silent) {
    profile.notify = {
      ...(profile.notify || {}),
      secondly: `${female}破水了`,
    };
    noteNarrativeEvent(profile, `${female}破水了：一股温热的羊水顺着腿流下来`);
  }
  return ruptured.length > 0;
}

/**
 * 产兆前驱的初始时长。前驱是子宫在准备发动，跟胎儿过不过得了产道无关，所以不乘分娩难度：
 * 难产的苦留给产程本身（龙族难度 4，产程约三天三夜），不再让前驱拖上一周多。
 */
export function getProdromalInitialHours(_profile) {
  return PRODROMAL_BASE_HOURS;
}

const PRODROMAL_BASE_HOURS = 48;

/** 真实产程下产兆前驱的累计延后上限（占初始时长的比例）：只能拖，拖不掉 */
const REALISTIC_PRODROMAL_DELAY_CAP_RATIO = 1.0;

function clearProdromalState(pregnant) {
  pregnant.prodromalOriginStage = null;
  pregnant.prodromalRemainingHours = 0;
  pregnant.prodromalDelayProgressHours = 0;
  pregnant.prodromalLeadEmbryoId = null;
  delete pregnant.prodromalSealLoss;
}

function beginLaborPhase(pregnant, phase, birthNumber = 0) {
  pregnant.laborPhase = phase;
  pregnant.laborBirthNumber = birthNumber;
  pregnant.laborHours = 0;
  pregnant.effectiveLaborHours = 0;
  // 每一胎开始下降时锁定先露胎；之后换位、分裂、插入都不能让它漂移。
  // 对应的下降位置由 reconcileFetalDescent 依阶段推导（受阻时不前进）
  if (phase === '胎体下降') selectPresentingFetus(pregnant);
  // 推／休：进入这几个阶段时换成该阶段的预设（下降开始用力，其余先歇着）；疲劳一路带着，只靠休息消退。
  // 一次分娩从潜伏期开始，疲劳从零算（也盖掉旧版分娩结束时没清掉的值）
  const effortDefault = LABOR_EFFORT_PHASE_DEFAULTS[phase];
  if (effortDefault) {
    pregnant.laborEffort = effortDefault;
    delete pregnant.laborEffortManual;
  }
  if (phase === '潜伏期') pregnant.pushFatigue = 0;
}

/**
 * 工具入口的一次性选择器：把当轮 prompt 可见列表的 fetusIndex 解析成胎儿本体。
 * 跨时间的引用一律改存 embryoId，index 只在这一刻有效。
 */
function resolveVisibleFetus(fetuses, fetusIndex) {
  if (!Number.isInteger(fetusIndex) || fetusIndex < 0) return null;
  const visible = (Array.isArray(fetuses) ? fetuses : []).filter(isFetusKnownToCharacter);
  return visible[fetusIndex] || null;
}

/**
 * 先露胎可以竞争的对象：待着床的胚胎还没接上母体，
 * 孕中孕内胎只要还包在宿主体内就跟着宿主，不单独占用入口。
 */
function isPresentingCandidate(fetus, fetuses) {
  if (fetus?.pendingImplantation) return false;
  return !getEnclosingHost(fetus, fetuses);
}

/**
 * 当前先露胎（不写入）：已锁定的直接回传；未锁定时预选下降最深者，同值依阵列顺序。
 * descentStage 建立前全部同值，结果等同过去的首位胎；只剩不合格的胎儿时退回全体。
 */
export function getPresentingFetus(pregnant) {
  const fetuses = Array.isArray(pregnant?.fetuses) ? pregnant.fetuses : [];
  if (fetuses.length === 0) return null;
  const locked = fetuses.find((fetus) => fetus?.embryoId === pregnant?.presentingEmbryoId);
  if (locked) return locked;
  const candidates = fetuses.filter((fetus) => isPresentingCandidate(fetus, fetuses));
  const pool = candidates.length > 0 ? candidates : fetuses;
  const depth = (fetus) => (Number.isFinite(Number(fetus?.descentStage)) ? Number(fetus.descentStage) : -Infinity);
  return pool.reduce((best, fetus) => (depth(fetus) > depth(best) ? fetus : best), pool[0]);
}

function selectPresentingFetus(pregnant) {
  const fetus = getPresentingFetus(pregnant);
  pregnant.presentingEmbryoId = fetus ? fetus.embryoId : null;
  return fetus;
}

// ── 1.7.2 整颗蛋的产道胎重、薄膜卵通过与帶膜出生 ─────────
/** 这一胎的卵膜还完整（卵胎生未孵出，或在产道里才破膜、暂留同组）：回传整组卵黄器官 */
function getIntactMembraneOrgans(pregnant, unit) {
  if (!unit.length) return [];
  const organs = [...new Set(unit.map((fetus) => getOrganOfFetus(pregnant, fetus)).filter((organ) => organ?.kind === 'yolk'))];
  return organs.length && organs.every((organ) => organ.state === 'active') ? organs : [];
}

/**
 * 产道负担用的胎重：同一颗蛋（同殼、按 embryoId 去重）＝每胎当前胎重总和，不截回单胎上限 3、不回写个体；
 * 卵膜完整的薄膜卵再乘 (0.70 + 0.15 × integrity)。其余照先露胎自己的胎重
 */
// 只使用真实卵黄连结；同殼多黄按成员平摊存量、整殼只计算一次成熟度。
export function getEggDetails(profile, unit, day = profile.pregnant.effectivePregnantDays) {
  const organs = unit.map(f => getOrganOfFetus(profile.pregnant, f));
  const ownDays = getOwnDays(profile.pregnant, unit[0], day);
  const shellStart = getUnitShellStart(profile.pregnant, unit, f => getFetusGrowthShape(profile, f));
  const avgReserve = organs.reduce((sum, o) => sum + (Number(o?.reserve) || 0), 0) / unit.length;
  const integrity = Math.min(...organs.map(o => clampNumber(o?.integrity, shellFloor(ownDays), 1, 1)));
  const amnionDurability = Math.min(...unit.map(f => clampNumber(f.amnionDurability, 0, 100, 100)));
  const shell = { ownDays, shellStart, avgReserve, integrity, amnionDurability };
  return { ...shell, ...describeShell(shell), started: isShellStarted(ownDays, shellStart) };
}

function getCanalLoad(profile, fetus = getPresentingFetus(profile.pregnant)) {
  const pregnant = profile.pregnant;
  if (!fetus) return 1;
  const all = Array.isArray(pregnant?.fetuses) ? pregnant.fetuses : [];
  const unit = [...new Map(getDeliveryUnit(all, fetus, pregnant).map((member) => [member.embryoId, member])).values()];
  if (!isOvoviviFetus(fetus) && getOrganOfFetus(pregnant, fetus)?.kind === 'yolk' && !isHatchedInUtero(pregnant, fetus)) {
    return getEggPassageLoad({ ...getEggDetails(profile, unit), weights: unit.map(f => fetusWeightOf(f)) });
  }
  if (unit.length < 2 && !getIntactMembraneOrgans(pregnant, unit).length) return fetusWeightOf(fetus);
  const total = unit.reduce((sum, member) => sum + fetusWeightOf(member), 0);
  const organs = getIntactMembraneOrgans(pregnant, unit);
  if (!organs.length) return total;
  return getMembranePassageLoad(total, Math.min(...organs.map((organ) => clampNumber(organ.integrity, 0, 1, 1))));
}

const MEMBRANE_NODE_ORDER = Object.freeze(['engaged', 'firstStageDone', 'canal', 'crowned']);

/**
 * 薄膜卵首次跨越各产程节点各磨一次卵膜（整组一次，不按成员、画面或推进次数重扣），乘胎重负担修正；
 * 磨穿就在当下位置破膜：未入盆原地解绑重新竞争、已入盆保留先露、已进产道整组锁定一起娩出（记「产程中破膜」）
 */
function wearLaborMembranes(profile) {
  const pregnant = profile?.pregnant;
  const stage = String(profile?.base?.stage || '');
  if (!pregnant || !(stage === '产兆前驱' || LABOR_STAGES.includes(stage))) return;
  const lead = getPresentingFetus(pregnant);
  if (!lead || getOrganOfFetus(pregnant, lead)?.kind !== 'yolk') return;
  const all = pregnant.fetuses;
  const unit = getDeliveryUnit(all, lead, pregnant);
  const organs = getIntactMembraneOrgans(pregnant, unit);
  if (!organs.length || isHatchedInUtero(pregnant, lead)) return;
  const descent = getDescentStage(lead);
  const reached = {
    engaged: descent >= DESCENT_INLET,
    firstStageDone: stage === '第二产程' || stage === '第三产程',
    canal: descent >= 1,
    crowned: descent >= 2,
  };
  const ledger = pregnant.membraneWear && typeof pregnant.membraneWear === 'object' ? pregnant.membraneWear : {};
  const key = String(Math.min(...unit.map((member) => Number(member.embryoId))));
  const done = new Set(Array.isArray(ledger[key]) ? ledger[key] : []);
  const total = unit.reduce((sum, member) => sum + fetusWeightOf(member), 0);
  // 宫缩越强磨得越多：u = 当前宫压 / 宫压上限
  const pressureRatio = clampNumber(profile.base?.uterinePressure, 0, 9999, 0) / Math.max(1, getUterinePressureCap(profile));
  for (const node of MEMBRANE_NODE_ORDER) {
    if (!reached[node] || done.has(node)) continue;
    done.add(node);
    const native = isOvoviviFetus(lead);
    if (!native) {
      const shell = getEggDetails(profile, unit);
      if (getEggPassageForm(shell) === 'shell') {
        const wear = applyShellNodeWear({ ownDays: shell.ownDays, node, totalWeight: total, pressureRatio, integrity: shell.integrity });
        for (const organ of organs) organ.integrity = wear.integrity;
        continue;
      }
    }
    const integrity = native ? Math.min(...organs.map(o => o.integrity))
      : Math.min(...unit.map(f => clampNumber(f.amnionDurability, 0, 100, 100))) / 100;
    const next = Math.round(Math.max(0, integrity - getMembraneNodeWear(node, total, pressureRatio)) * 1e6) / 1e6;
    if (native) for (const organ of organs) organ.integrity = next;
    else for (const member of unit) member.amnionDurability = next * 100;
    if (next > 0) continue;
    if (descent >= 1) {
      // 已整组进入产道：卵黄归零、胎膜破，但保留同组（sacId）到一起娩出，不退回宫内、不拆成多次
      for (const organ of organs) Object.assign(organ, { state: 'depleted', reserve: 0 });
      for (const member of unit) {
        member.amnionDurability = 0;
        const record = member.laborRecord && typeof member.laborRecord === 'object' ? member.laborRecord : {};
        record.complications = [...new Set([...(Array.isArray(record.complications) ? record.complications : []), 'membrane_rupture_in_labor'])];
        member.laborRecord = record;
      }
    } else {
      hatchOvoviviShell(profile, unit, wombClockMinutes);
      for (const member of unit) {
        const record = member.laborRecord && typeof member.laborRecord === 'object' ? member.laborRecord : {};
        record.complications = [...new Set([...(Array.isArray(record.complications) ? record.complications : []), 'membrane_rupture_in_labor'])];
        member.laborRecord = record;
      }
      if (descent < DESCENT_INLET && Number(pregnant.presentingEmbryoId) === Number(lead.embryoId)) pregnant.presentingEmbryoId = null;
    }
    break;
  }
  ledger[key] = [...done];
  pregnant.membraneWear = ledger;
}

/** 娩出时卵膜还完整：记下剩余卵黄（共用卵黄按器官存量），出生时补 min(10, reserve × 10) 健康 */
function getMembraneBirth(pregnant, fetus) {
  if (fetus?.birthMembrane && typeof fetus.birthMembrane === 'object') return fetus.birthMembrane;
  if (!isOvoviviFetus(fetus) || isHatchedInUtero(pregnant, fetus)) return null;
  const organ = getOrganOfFetus(pregnant, fetus);
  if (organ?.kind !== 'yolk' || organ.state !== 'active') return null;
  return { reserve: Math.round(Math.max(0, Number(organ.reserve) || 0) * 10000) / 10000 };
}

/**
 * 按先露胎的身分移除出生的那一胎；不再用 shift() 把最左侧误当成出生目标。
 * 同一颗蛋里的其他胎（带壳出生、同 sacId）与仍包在体内的孕中孕内胎（胎囊没破）在同一次娩出里一起生下来。
 * 回传这次娩出的全部胎儿，先露胎排第一、同蛋的接着、内胎最后；没有可娩出的回传空阵列。
 */
function removePresentingFetus(profile) {
  const pregnant = profile.pregnant;
  const fetuses = Array.isArray(pregnant?.fetuses) ? pregnant.fetuses : [];
  const baby = selectPresentingFetus(pregnant);
  if (!baby) return [];
  const unit = [baby, ...getDeliveryUnit(fetuses, baby, pregnant).filter((fetus) => fetus !== baby)];
  const enclosed = fetuses.filter((fetus) => unit.includes(getEnclosingHost(fetus, fetuses)));
  const born = [...unit, ...enclosed];
  for (const fetus of born) resolveThermalSex(fetus);
  prepareEggBirths(profile, unit);
  // 1.7.2：带膜出生要在器官释放前记下剩余卵黄；这一组的磨膜纪录随娩出清掉
  for (const fetus of born) {
    const membrane = getMembraneBirth(pregnant, fetus);
    if (membrane) fetus.birthMembrane = membrane;
  }
  if (pregnant.membraneWear) {
    for (const fetus of born) delete pregnant.membraneWear[String(fetus.embryoId)];
    if (!Object.keys(pregnant.membraneWear).length) delete pregnant.membraneWear;
  }
  // 1.7.5：共池留下的成员接手份额；器官解绑前登记产后组织候选（胎盘、共生核、碎殼、残膜）
  settleFluidOnDelivery(profile, born);
  registerDeliveryAfterbirth(profile, born);
  // 卵黄与带壳出生的器官跟着走；胎盘、不定型组织留在宫壁上等第三产程
  releaseDeliveredFetuses(pregnant, born);
  pregnant.fetuses = fetuses.filter((fetus) => !born.includes(fetus));
  pregnant.fetusesCount = pregnant.fetuses.length;
  // 1.7.2：真正娩出才释出名额，由后排逐排递补（一次每胎最多前移一排，不继承入口或先露权）
  promoteAfterDelivery(getWombOccupants(pregnant.fetuses), getWombSwapOptions(pregnant));
  // 产后恢复要按「这次一共生了几胎」算，逐胎娩出的要先记下来
  pregnant.deliveredCount = clampNumber(pregnant.deliveredCount, 0, 99, 0) + born.length;
  pregnant.presentingEmbryoId = null;
  // 1.7.3：先完成递补与撤排，入口才解除锁定；下一轮按当时排数重新定中心
  if (!pregnant.fetuses.some((fetus) => getDescentStage(fetus) >= DESCENT_INLET)) delete pregnant.inletPelvicZ;
  return born;
}

/**
 * 胎儿都生完后进第三产程（1.7.0 照器官实体数）：还有胎盘或不定型组织留在宫壁上就从「供养器官娩出」开始；
 * 卵生、胎转卵生（带壳出生）、卵胎生的器官跟着胎儿或蛋出来了，直接进产后观察，不再卡在等胎盘。
 * 回传要排的器官叫什么（「胎盘」「2块胎盘」「类胎盘组织」）；没有要排的回传空字串。
 */
function enterThirdStage(profile) {
  const base = profile.base || {};
  const pregnant = profile.pregnant || {};
  // 1.7.5：先结清候选膜（按孵后天数定级），旧档补回宫壁上还没登记的器官；清单空就直接观察
  resolveHatchMembraneCandidates(profile);
  backfillAfterbirth(profile, { force: true });
  const pending = getPendingAfterbirth(profile);
  const phase = pending.length > 0 ? '供养器官娩出' : '产后观察';
  base.stage = '第三产程';
  base.days = 0;
  beginLaborPhase(pregnant, phase, 0);
  updateLaborPain(profile, '第三产程', phase, 0);
  return describeAfterbirthItems(pending);
}


/**
 * 第二产程娩出当前先露胎（连同仍包在它体内的孕中孕内胎），登记孩子，
 * 再转入间歇期或第三产程。自然娩出与助产拉出（extract）共用。
 * 回传是否真的生下了胎儿。
 */
/** 逐胎娩出时的出生顺位：removePresentingFetus 已把这次的 born 计入 deliveredCount */
function birthOrderOf(pregnant, born) {
  const delivered = clampNumber(pregnant?.deliveredCount, 0, 99, 0);
  const remaining = Array.isArray(pregnant?.fetuses) ? pregnant.fetuses.length : 0;
  return { mode: 'natural', firstOrder: delivered - born.length + 1, total: delivered + remaining };
}

function deliverPresentingFetus(profile, female, notify, { lead = '', cueBirth = false } = {}) {
  const base = profile.base || {};
  const pregnant = profile.pregnant || {};
  const born = removePresentingFetus(profile);
  if (born.length === 0) return false;
  const father = String(born[0]?.fathers || '未知');
  const gender = String(born[0]?.gender || '未知');
  const companionEggs = born.reduce((sum, fetus) => sum + getCompanionEggCount(fetus), 0);
  const enclosedNote = `${describeEnclosedBirths(born)}${companionEggs > 0 ? `，同时排出${companionEggs}枚伴生卵` : ''}`;
  recordDeliveredBulk(profile, born);
  const prolapseBefore = getProlapseGrade(profile);
  const analBefore = getAnalProlapseGrade(profile);
  applyDeliveryProlapse(profile, born);
  applyDeliveryAnalProlapse(profile, born);
  appendChildrenFromFetuses(profile, born, birthOrderOf(pregnant, born));
  updateFetalEnergyDrain(profile);
  const remaining = pregnant.fetuses;
  if (remaining.length === 0) {
    const organs = enterThirdStage(profile);
    profile.notify = {
      ...notify,
      firstly: `${female}进入了第三产程·${organs ? AFTERBIRTH_DISPLAY_PHASE : '产后观察'}`,
      secondly: `${lead}${female}生下了${born[0]?.hatchHandoff ? '一枚待孵化的蛋' : father + '的孩子，性别为' + gender}${enclosedNote}，${organs ? `正在排出${organs}` : '没有产后组织要另外排出'}`,
    };
    if (cueBirth) noteNarrativeEvent(profile, `${female}生下了${born[0]?.hatchHandoff ? '一枚待孵化的蛋' : '一个孩子（' + gender + '）'}${enclosedNote}${organs ? `，${organs}还没出来` : ''}`);
  } else {
    beginLaborPhase(pregnant, '间歇期', pregnant.laborBirthNumber);
    updateLaborPain(profile, '第二产程', '间歇期', 0);
    profile.notify = {
      ...notify,
      firstly: `${female}进入了第二产程·第${pregnant.laborBirthNumber}胎后间歇期`,
      secondly: `${lead}${female}生下了${born[0]?.hatchHandoff ? '一枚待孵化的蛋' : father + '的孩子，性别为' + gender}${enclosedNote}，仍有${remaining.length}胎待产`,
    };
    if (cueBirth) noteNarrativeEvent(profile, `${female}生下了${born[0]?.hatchHandoff ? '一枚待孵化的蛋' : '一个孩子（' + gender + '）'}${enclosedNote}${describeStillInside(profile, remaining.length)}`);
  }
  noteProlapseWorsened(profile, female, prolapseBefore);
  noteAnalWorsened(profile, female, analBefore);
  return true;
}

/** 宫脱分级（画面上看到的）比 before 高时，在次级提示补一句 */
function noteProlapseWorsened(profile, female, before) {
  const after = getProlapseGrade(profile);
  if (after <= before) return '';
  const text = `${female}的子宫下垂加重到${PROLAPSE_LABELS[after]}`;
  const notify = profile.notify || {};
  profile.notify = { ...notify, secondly: [notify.secondly, text].filter(Boolean).join('；') };
  return text;
}

/** bsAddSperm 回报的 minutes、vigor：补算抽送造成的宫脱，回传加重的提示 */
function settleReportedThrust(profile, female, args, now, slots) {
  const notice = settleThrust(profile, female, { total: args.minutes, vigor: args.vigor }, now, slots);
  if (notice) profile.notify = { ...(profile.notify || {}), secondly: [profile.notify?.secondly, notice].filter(Boolean).join('；') };
  return notice;
}

/** 怀孕的便秘程度（0–0.9）；经前腹胀不算便秘 */
function getConstipationSeverity(profile) {
  return profile?.pregnant?.blockage ? getActiveBlockageRetention(profile, 'stool') : 0;
}

/** 腹泻中（1.8.1）：一直擦、一直跑厕所，肛裂合不上 */
function hasDiarrhea(profile) {
  return profile?.pregnant?.acceleration?.key === 'stool' && !isMetabolismExempt(profile, 'stool');
}

/** 脱肛分级比 before 高时，在次级提示补一句（1.8.1） */
function noteAnalWorsened(profile, female, before) {
  const after = getAnalProlapseGrade(profile);
  if (after <= before) return '';
  const text = `${female}的${after < 3 ? '痔疮' : '脱肛'}加重到${ANAL_PROLAPSE_LABELS[after]}`;
  const notify = profile.notify || {};
  profile.notify = { ...notify, secondly: [notify.secondly, text].filter(Boolean).join('；') };
  return text;
}

/** 抽送加重（1.8.1）：产道那一格加宫脱，双剑两边都加；肛门那一格加脱肛。回传跨级的提示，由呼叫端决定写去哪 */
function settleThrust(profile, female, thrust, now, { vaginal = true, anal = true } = {}) {
  const { base } = profile;
  const before = getProlapseGrade(profile);
  const analBefore = getAnalProlapseGrade(profile);
  if (vaginal) {
    const strain = takeThrustStrain(base.penetrationFit, thrust);
    addProlapse(profile, strain, { now });
    if (base.penetrationChannel === 'both') addAnalProlapse(profile, strain, { now });
  }
  if (anal && base.analPenetration?.fit) addAnalProlapse(profile, takeThrustStrain(base.analPenetration.fit, thrust), { now });
  const quiet = () => ({ base, notify: {} });
  return [noteProlapseWorsened(quiet(), female, before), noteAnalWorsened(quiet(), female, analBefore)].filter(Boolean).join('；');
}

/** 剑太大的一次肛门插入：往外拖一点，差太多就裂；回传提示 */
function strainAnalInsert(profile, female, diff, now) {
  const before = getAnalProlapseGrade(profile);
  addAnalProlapse(profile, getSwordProlapseStrain(diff), { now });
  const torn = isAnalProlapseEnabled() && Number(diff) >= ANAL_FISSURE_DIFF && addAnalFissure(profile, ANAL_FISSURE_DAYS.oversized, now);
  return [noteAnalWorsened({ base: profile.base, notify: {} }, female, before), torn ? `${female}的肛门被撑裂了一点` : ''].filter(Boolean).join('；');
}

/** 锁住硬拔肛门：拖出一点并撕裂；回传跨级的提示 */
function strainAnalUnlock(profile, female, now) {
  const before = getAnalProlapseGrade(profile);
  addAnalProlapse(profile, FORCED_UNLOCK_STRAIN, { now });
  addAnalFissure(profile, ANAL_FISSURE_DAYS.forced, now);
  return noteAnalWorsened({ base: profile.base, notify: {} }, female, before);
}

/** 时间推进：第二产程高宫压下实际用力的时数会加重，没在用力时自然回复；头三个月脱出外口会伤胎（prolapse.js） */
function applyProlapseTimeTick(profile, tick, female) {
  const hours = Math.max(0, Number(tick?.passedHours) || 0);
  if (hours <= 0 || !profile?.base) return;
  const before = getProlapseGrade(profile);
  const pregnant = profile.pregnant || {};
  // 产程里实际用力的时数与加重量（notePushStrain）；其余时间自然回复
  const pushed = profile.__pushStrain || { hours: 0, strain: 0, analStrain: 0, settledHours: 0 };
  delete profile.__pushStrain;
  const now = Number(tick.nowMinutes) || 0;
  const restHours = Math.max(0, hours - pushed.settledHours - pushed.hours / Math.max(1e-6, getLaborSpeed(profile)));
  const recoveryCoefficient = getRecoveryCoefficientByRace(profile.base.race, profile.base.bloodline);
  const constipation = getConstipationSeverity(profile);
  applyProlapseTick(profile, {
    hours: restHours,
    now,
    strain: pushed.strain + getSharedConstipationStrain(profile, { constipation, hours: restHours, value: getProlapseValue(profile) }),
    recoveryCoefficient,
  });
  const analBefore = getAnalProlapseGrade(profile);
  applyAnalProlapseTick(profile, { hours: restHours, now, strain: pushed.analStrain, constipation, irritated: hasDiarrhea(profile), recoveryCoefficient });
  noteProlapseWorsened(profile, female, before);
  noteAnalWorsened(profile, female, analBefore);
  // 头三个月 III 度以上：宫颈外露，每天扣一点胎儿健康；见底才会流产（由胎儿健康危机结算）
  const drain = getProlapsePregnancyHealthDrain(profile, hours);
  if (drain > 0) {
    const floor = FETAL_HEALTH_BASE * FETAL_HEALTH_FLOOR_RATIO;
    let hurt = 0;
    for (const fetus of Array.isArray(pregnant.fetuses) ? pregnant.fetuses : []) {
      if (!isImplantedFetus(fetus)) continue;
      normalizeFetalHealthFields(fetus);
      const previous = Number(fetus.health) || 0;
      fetus.health = Math.round(Math.max(floor, previous - drain) * 10000) / 10000;
      if (fetus.health < previous) hurt += 1;
    }
    if (hurt > 0) {
      const notify = profile.notify || {};
      const text = `${female}的子宫脱出外口，宫颈外露容易受伤，胎儿正在受损`;
      if (!String(notify.secondly || '').includes(text)) profile.notify = { ...notify, secondly: [notify.secondly, text].filter(Boolean).join('；') };
    }
  }
}

/** 一起娩出的同蛋胎与孕中孕内胎（胎囊没破）写进通知：先露胎之外的每一胎 */
function describeEnclosedBirths(born) {
  const child = (fetus) => `${String(fetus?.fathers || '未知')}的孩子（${String(getDisclosedFetusSex(fetus) || '未知')}）`;
  const sac = getSacId(born[0]);
  const shellMates = sac ? born.slice(1).filter((fetus) => getSacId(fetus) === sac) : [];
  const enclosed = born.slice(1).filter((fetus) => !shellMates.includes(fetus));
  return [
    shellMates.length > 0 ? `，同一颗蛋里还有${shellMates.map(child).join('、')}，整颗一起产出` : '',
    enclosed.length > 0 ? `，体内还包着${enclosed.map(child).join('、')}，一并娩出` : '',
  ].join('');
}

/** 先露引用必须指向现存胎儿；融合、减胎、流产或妊娠结束后立即清空 */
function reconcilePresentingReference(pregnant) {
  if (!pregnant || typeof pregnant !== 'object') return;
  if (pregnant.presentingEmbryoId === undefined || pregnant.presentingEmbryoId === null) return;
  const fetuses = Array.isArray(pregnant.fetuses) ? pregnant.fetuses : [];
  if (!fetuses.some((fetus) => fetus?.embryoId === pregnant.presentingEmbryoId)) pregnant.presentingEmbryoId = null;
}

/**
 * 系统自己结算、剧情还没写到的事（1.6.7）：叙事导演在她在场时给「刚刚发生：」，给一次就清（updateNarrativeCues）。
 * 剧情先写、追踪再记的（bsChildbirth、bsAbortion、手动破水）不要走这里，免得主模型重写一次。
 */
export function noteNarrativeEvent(profile, text) {
  const value = String(text || '').trim();
  const base = profile?.base;
  if (!base || !value) return;
  const list = Array.isArray(base.narrativeEvents) ? base.narrativeEvents : [];
  if (!list.includes(value)) base.narrativeEvents = [...list, value].slice(-6);
}

/** 产程卡住（1.6.7）：同一种卡法只给主线一次，解开后再卡才再给 */
function noteObstructionEvent(profile, female, obstruction) {
  const base = profile?.base;
  if (!base || base.obstructionCued === obstruction.type) return;
  base.obstructionCued = obstruction.type;
  noteNarrativeEvent(profile, obstruction.type === 'shoulder_dystocia'
    ? `${female}的孩子头已经出来了，肩膀却卡住，生不下来`
    : `${female}的产程卡住了：${String(obstruction.message || '').replace(/（[^）]*）$/, '')}`);
}

/** 她知不知道自己怀孕：做过产检就算知道（与胎动提示同一个判断） */
// 同轮可能有多颗核。只描述新判定，偏侧未退让不代表完全堵塞。
function describeCoreYield(decisions) {
  const rolled = decisions.filter(d => d.rolled);
  if (!rolled.length) return '';
  const parts = [];
  if (rolled.some(d => d.yielded)) parts.push('宫颈口的共生核松开根须，向一旁让开，下腹的牵扯感随之一松');
  if (rolled.some(d => d.stillBlockingH)) parts.push('共生核仍牢牢扎根，堵住宫颈口，不能顺产');
  else if (rolled.some(d => !d.yielded)) parts.push('宫颈口旁的共生核仍未松动，宫缩时一侧隐隐发紧');
  return parts.join('；');
}

function enterProdromalStage(profile, female, stage, message, { cue = true } = {}) {
  const base = profile.base || {};
  const pregnant = profile.pregnant || {};
  const cores = getNutrients(pregnant).filter(o => o.kind === 'amorphous');
  const yieldResult = resolveProdromalCoreYield({ organs: cores, maternalActivity: getCoreActivity(profile),
    alreadyRolledOrganIds: cores.filter(o => o.yieldChecked).map(o => o.id) });
  const yieldNote = describeCoreYield(yieldResult.decisions);
  for (const decision of yieldResult.decisions) {
    if (!decision.rolled) continue;
    const core = cores.find(o => o.id === decision.organId);
    core.yieldChecked = true;
    if (decision.yielded) core.position = decision.positionAfter;
  }
  base.stage = '产兆前驱';
  base.days = 0;
  // 妊娠增益到产兆前驱为止；当场清掉，引产后立刻再延产也不会带回来
  pregnant.boons = null;
  delete pregnant.boonCare;
  pregnant.laborHours = 0;
  pregnant.effectiveLaborHours = 0;
  pregnant.laborPhase = null;
  pregnant.laborBirthNumber = 0;
  pregnant.presentingEmbryoId = null;
  pregnant.prodromalOriginStage = stage;
  // 不论是延产期满、引产还是调试进来的，延产到期日都作废：产兆前驱里要再延产得重新使用工具
  pregnant.extensionUntilDays = null;
  pregnant.prodromalRemainingHours = getProdromalInitialHours(profile);
  pregnant.prodromalDelayProgressHours = 0;
  pregnant.prodromalLeadEmbryoId = null;
  pregnant.prodromalSealLoss = 0;
  pregnant.laborPain = 0; base.uterinePressure = Math.max(clampNumber(base.uterinePressure, 0, 9999, 0), Math.ceil(getUterinePressureCap(profile) * 0.66)); // 宫压至少补到自然发动门槛：延产把宫压归零、离场在 50% 就发动、调试直接跳入，否则真实产程模式几乎每次都判宫缩微弱
  profile.pregnant = pregnant;
  updateLaborPain(profile, '产兆前驱', null, 0);
  profile.notify = {
    ...(profile.notify || {}),
    firstly: `${female}进入了产兆前驱`,
    secondly: yieldNote ? `${message}；${yieldNote}` : message,
  };
  if (cue) {
    const aware = knowsPregnancy(profile);
    const onset = aware ? `${female}开始出现分娩前兆：肚子一阵阵发紧、往下坠，宫缩还不规律`
      : `${female}的肚子一阵阵发紧、往下坠，她不明白是怎么回事`;
    // 尚未知孕时保留体感，不把器官身份或分娩方式写进她的认知。
    const felt = yieldResult.decisions.some(d => d.rolled && d.yielded)
      ? '下腹深处像有什么松开了' : '下腹深处那股牵扯感一直没有松开';
    noteNarrativeEvent(profile, yieldNote ? `${onset}；${aware ? yieldNote : felt}` : onset);
  }
  return yieldNote;
}

const EXTENSION_AMNION_REGEN_PER_DAY = 5;

// 胎盘老化（1.7.1）：足月起胎盘完整度每孕周往下掉，过了预产期掉得更快；照供给公式慢慢拖小胎儿、拖越久越危险。
// 延产期凍结（延产手段整个停住，不老化）；保胎药让老化变慢。卵黄与不定型不走血肉老化。
const PLACENTA_AGING_PER_WEEK = 0.01;
const PLACENTA_AGING_POSTTERM_PER_WEEK = 0.03;
/** 过了预产期（40 周）掉得更快；临产期从 37 周开始，逾期另从 42 周算 */
const PLACENTA_DUE_DAYS = 280;

function agePlacentas(profile, week) {
  const days = week * 7;
  if (days < TERM_START_DAYS || String(profile?.base?.stage || '') === '延产期') return;
  const rate = (days >= PLACENTA_DUE_DAYS ? PLACENTA_AGING_POSTTERM_PER_WEEK : PLACENTA_AGING_PER_WEEK)
    * (amnionProtection(profile)?.agingFactor ?? 1);
  for (const organ of getNutrients(profile?.pregnant)) {
    if (organ.kind !== 'placenta' || organ.state !== 'active') continue;
    organ.integrity = Math.round(Math.max(0, clampNumber(organ.integrity, 0, 1, 1) * (1 - rate)) * 1000) / 1000;
  }
}

/** 保胎药（1.5.3 固膜，1.7.1 改名）：孕期中（产程前）羊膜每天修复一点，最多回满；破了的不补。胎盘、不定型的完整度也每天修一点 */
function regenerateMedicatedAmnion(profile, tick) {
  const days = Math.max(0, Number(tick?.deltaDays) || 0);
  const protection = amnionProtection(profile);
  if (days <= 0 || !protection) return;
  for (const organ of getNutrients(profile?.pregnant)) {
    if (organ.kind === 'yolk' && organ.state === 'active') {
      const f = profile.pregnant.fetuses.find(f => organ.embryoIds.includes(f.embryoId));
      if (f && !isOvoviviFetus(f)) {
        const { started } = getEggDetails(profile, getDeliveryUnit(profile.pregnant.fetuses, f, profile.pregnant));
        organ.integrity = getDrugShellRepair({ integrity: organ.integrity, started, days, repairPerDay: protection.repairPerDay }).integrity;
      }
      continue;
    }
    if (organ.kind !== 'placenta' || organ.state !== 'active') continue;
    organ.integrity = Math.round(Math.min(1, clampNumber(organ.integrity, 0, 1, 1) + protection.repairPerDay * days) * 1000) / 1000;
  }
  for (const sac of getAmnionSacs(profile?.pregnant)) {
    const current = getSacDurability(sac);
    if (current <= 0 || current >= AMNION_INTACT) continue;
    setSacDurability(sac, Math.min(AMNION_INTACT, Math.round((current + protection.regenPerDay * days) * 100) / 100));
  }
}

/** 延产期羊膜每天回复一点，最多回满；延产期本来就不会破水，这里只补磨损 */
function regenerateExtensionAmnion(profile, tick) {
  const days = Math.max(0, Number(tick?.deltaDays) || 0);
  if (days <= 0) return;
  for (const sac of getAmnionSacs(profile?.pregnant)) {
    const current = getSacDurability(sac);
    if (current <= 0 || current >= AMNION_INTACT) continue;
    setSacDurability(sac, Math.min(AMNION_INTACT, current + EXTENSION_AMNION_REGEN_PER_DAY * days));
  }
}

/**
 * 延产：第一次在逾期，或由逾期发动的产兆前驱使用；之后在延产期满（或引产）进入的产兆前驱再用。
 * 每次都延 28 天（4 周）；终点超过 52 周的那几次，每次子宫乏力 +1（52 周以内不伤子宫）。action=induce 是延产期唯一的出口：立即进入产兆前驱。
 */
function applyExtendPregnancy(chatState, args) {
  const female = String(args?.female || '').trim();
  const action = String(args?.action || 'extend').trim();
  const reason = String(args?.reason || '').trim();
  const character = chatState.characters?.[female];
  if (!female || !character) {
    return { applied: false, message: `bsExtendPregnancy skipped: unknown character ${female || '(empty)'}.` };
  }
  if (action !== 'extend' && action !== 'induce') {
    return { applied: false, message: `bsExtendPregnancy skipped for ${female}: action must be extend or induce.` };
  }
  const next = cloneValue(character);
  const profile = next.profile || {};
  const base = profile.base || {};
  const pregnant = profile.pregnant || {};
  const stage = String(base.stage || '');
  if (getImplantedFetuses(profile).length === 0) {
    return { applied: false, message: `bsExtendPregnancy skipped for ${female}: no implanted fetuses.` };
  }
  const reasonNote = reason ? `（${reason}）` : '';

  if (action === 'induce') {
    if (stage !== '延产期') {
      return { applied: false, message: `bsExtendPregnancy skipped for ${female}: 只有延产期可以引产（目前为 ${stage || '(none)'}）。` };
    }
    enterProdromalStage(profile, female, '延产期', `${female}经引产结束延产${reasonNote}，开始出现分娩前兆`);
    next.profile = profile;
    chatState.characters[female] = next;
    return { applied: true, message: `bsExtendPregnancy induced labor for ${female}: entered 产兆前驱.` };
  }

  const origin = String(pregnant.prodromalOriginStage || '');
  const fromOverdue = stage === '逾期' || (stage === '产兆前驱' && origin === '逾期');
  const fromExtension = stage === '产兆前驱' && origin === '延产期';
  if (!fromOverdue && !fromExtension) {
    return {
      applied: false,
      message: `bsExtendPregnancy skipped for ${female}: 只能在逾期、或由逾期／延产期进入的产兆前驱使用（目前为 ${stage || '(none)'}${stage === '产兆前驱' ? `，由${origin || '未知阶段'}进入` : ''}）。`,
    };
  }
  if (getAmnionSacs(pregnant).some((sac) => getSacDurability(sac) <= 0)) {
    return { applied: false, message: `bsExtendPregnancy skipped for ${female}: 已经破水，无法延产。` };
  }

  const effectiveDays = clampNumber(pregnant.effectivePregnantDays, 0, 9999, 0);
  const previousCount = Math.max(0, Math.floor(clampNumber(pregnant.extensionCount, 0, 999, 0)));
  const count = previousCount + 1;
  // 每次都延 4 周（1.6.5 起；以前第一次一口气延到 52 周、之后每次 4 周）。
  // 乏力照旧是「拖过 52 周才伤子宫」：这次的终点超过 52 周才加
  const untilDays = effectiveDays + EXTENSION_MONTH_DAYS;
  const atonyRaised = untilDays > EXTENSION_ATONY_FREE_DAYS;
  if (atonyRaised) base.uterineAtony = getUterineAtony(profile) + 1;

  // 回到延产期：产兆前驱与产程的暂态全部作废，已入盆的胎儿退回子宫低位
  clearProdromalState(pregnant);
  pregnant.laborHours = 0;
  pregnant.effectiveLaborHours = 0;
  pregnant.laborPhase = null;
  pregnant.laborBirthNumber = 0;
  pregnant.presentingEmbryoId = null;
  pregnant.laborPain = 0;
  for (const fetus of Array.isArray(pregnant.fetuses) ? pregnant.fetuses : []) {
    if (getDescentStage(fetus) >= DESCENT_INLET) fetus.descentStage = DESCENT_LOW;
  }
  for (const sac of getAmnionSacs(pregnant)) setSacDurability(sac, AMNION_INTACT);
  // 延产成功：宫颈重新闭紧，之后延产期内冻结
  pregnant.cervicalSeal = 100;
  pregnant.extensionCount = count;
  pregnant.extensionUntilDays = untilDays;
  base.stage = '延产期';
  base.days = Math.max(0, effectiveDays - POSTTERM_START_DAYS);
  base.uterinePressure = 0;
  profile.cooldown = { ...(profile.cooldown || {}), pregnancyPressureWarning: false };
  profile.base = base;
  profile.pregnant = pregnant;
  reconcileFetalDescent(profile);

  const untilWeeks = Math.floor(untilDays / 7);
  const atonyNote = atonyRaised ? `；子宫乏力加深至 ${getUterineAtony(profile)} 级` : '';
  profile.notify = {
    ...(profile.notify || {}),
    firstly: `${female}进入了延产期`,
    secondly: `${female}第 ${count} 次延产${reasonNote}，妊娠将维持到第 ${untilWeeks} 周（有效孕日 ${Math.round(untilDays)}）${atonyNote}`,
  };
  next.profile = profile;
  chatState.characters[female] = next;
  return {
    applied: true,
    message: `bsExtendPregnancy applied to ${female}: extension #${count}, until effective day ${Math.round(untilDays)} (week ${untilWeeks}), uterine atony ${getUterineAtony(profile)}.`,
  };
}

function maybeStartLabor(profile, tick, female) {
  const base = profile.base || {};
  const stage = String(base.stage || '');
  if (!isTermOnsetStage(profile, stage) || tick.passedHours <= 0) return false;
  if (stage === '孕晚期' && profile.immune?.miscarriage) return false;

  const pressureCap = getUterinePressureCap(profile);
  const currentPressure = clampNumber(base.uterinePressure, 0, pressureCap, 0);
  if (currentPressure < pressureCap * getOnsetPressureRatios(profile, true).onset) return false;

  enterProdromalStage(profile, female, stage, `${female}开始出现分娩前兆，距离正式产程已经不远`);
  return true;
}

/** 离场角色的发动期限：满 44 周一定发动，剧情压低宫压或旧存档卡在逾期都不会一路拖下去 */
const OFFSCREEN_ONSET_DEADLINE_DAYS = 308;
/** 产兆前驱里孕日照走，但最快仍是 30 倍：时长由分娩倍率决定，照 280 倍走的话半天就多出上百个孕日 */
const PRODROMAL_GESTATION_SPEED_MAX = 30;

/**
 * 离场角色的足月发动：宫压照同一条时间表累积，过上限一半就直接发动，
 * 不走「示警、下回合才发动」——那是给在场剧情反应用的
 */
function maybeStartOffscreenLabor(profile, female) {
  const base = profile.base || {};
  const stage = String(base.stage || '');
  if (!isTermOnsetStage(profile, stage)) return false;
  if (stage === '孕晚期' && profile.immune?.miscarriage) return false;
  const pressureCap = getUterinePressureCap(profile);
  const currentPressure = clampNumber(base.uterinePressure, 0, pressureCap, 0);
  const effectiveDays = clampNumber(profile?.pregnant?.effectivePregnantDays, 0, 9999, 0);
  if (currentPressure < pressureCap * getOnsetPressureRatios(profile, true).warn && effectiveDays < OFFSCREEN_ONSET_DEADLINE_DAYS) return false;
  enterProdromalStage(profile, female, stage, `${female}在场外出现分娩前兆，已进入待产`, { cue: false });
  return true;
}

function shouldKeepPregnancyPressureWarning(profile) {
  const base = profile?.base || {};
  const stage = String(base.stage || '');
  if (!isPregnancyStage(stage)) return false;
  const pressureCap = getUterinePressureCap(profile);
  const currentPressure = clampNumber(base.uterinePressure, 0, pressureCap, 0);
  return currentPressure >= (pressureCap * getOnsetPressureRatios(profile, isTermOnsetStage(profile, stage)).warn);
}

/**
 * 宫压危机（1.5.3 改）：过上限一半先示警；之后——
 * 孕早、孕中：不再直接流产，按超出的量每小时扣胎儿健康，流产只走健康见底那条（有示警、有缓冲、流产免疫挡得住）；
 * 孕晚：每次推进照超出的量与时数掷一次会不会提前发动（早产），不再必定发动；
 * 临产、逾期：照旧，示警后下次推进进入产兆前驱（66% 则当下自然发动）。
 */
const PRESSURE_CRISIS_DRAIN_MIN = 0.15; // 健康／小时：刚过门槛
const PRESSURE_CRISIS_DRAIN_MAX = 0.5; // 满宫压：从平常的 50 扣到见底（10）约 3～4 天
const PRETERM_ONSET_PER_HOUR = 0.03; // 孕晚期满宫压：每小时提前发动的机率（约一天一半）
const PRETERM_ONSET_MIN_SHARE = 0.2; // 刚过门槛也有一点机率

function pressureExcess(ratio) {
  return clampNumber((ratio - 0.5) / 0.5, 0, 1, 0);
}

/**
 * 宫压危机的当下风险，给子宫图的警告用；门槛与 applyPressureCrisis、maybeStartLabor 一致。
 * 孕早、孕中：宫压过半伤胎（damage）；孕晚：可能早产（进入产兆前驱）；临产、逾期：发动产程。
 * imminent：已经警告过（孕早中期正在伤胎、孕晚期每次推进都可能发动、临产逾期下次推进就发动），或临产、逾期宫压已达 66%。
 * 受流产免疫保护的孕晚期不算风险（早产被挡）；孕早中期仍会伤胎，只是见底不会流产
 */
export function getPregnancyPressureRisk(profile) {
  const stage = String(profile?.base?.stage || '');
  if (!PREGNANCY_STAGES.includes(stage) || stage === '延产期') return null;
  const pressureCap = getUterinePressureCap(profile);
  const ratio = clampNumber(profile?.base?.uterinePressure, 0, pressureCap, 0) / Math.max(pressureCap, 1);
  // 临产、逾期宫压达 66% 时下一小时就自然发动，不看流产免疫
  const termStage = isTermOnsetStage(profile, stage);
  const thresholds = getOnsetPressureRatios(profile, termStage);
  const termOnset = termStage && ratio >= thresholds.onset;
  if (!termOnset && ratio < thresholds.warn) return null;
  const type = isFirstTrimesterStage(stage) || stage === '孕中期' ? 'damage' : termStage ? 'labor' : 'preterm';
  if (stage === '孕晚期' && type !== 'damage' && profile?.immune?.miscarriage) return null;
  const imminent = termOnset || Boolean(profile?.cooldown?.pregnancyPressureWarning);
  const percent = Math.round(ratio * 100);
  const message = type === 'damage'
    ? (imminent ? `宫压已达上限的 ${percent}%，正在伤到胎儿；不降下来会一路扣胎儿健康，见底就会流产` : `宫压已达上限的 ${percent}%，再不缓解会伤到胎儿`)
    : type === 'preterm'
      ? (imminent ? `宫压已达上限的 ${percent}%，每次时间推进都可能提前发动（早产）` : `宫压已达上限的 ${percent}%，有早产的风险`)
      : (imminent ? `宫压已达上限的 ${percent}%，下次时间推进仍未缓解就会发动产程` : `宫压已达上限的 ${percent}%，有发动产程的风险`);
  return { type, imminent, ratio, message };
}

function applyPressureCrisis(profile, runtime, female, tick = null) {
  const base = profile?.base || {};
  const pregnant = profile?.pregnant || {};
  const immune = profile?.immune || {};
  const cooldown = profile?.cooldown || {};
  const stage = String(base.stage || '');
  if (!isPregnancyStage(stage)) return { changed: false, warned: false };
  // 延产期宫压照常显示，也能被工具调整，但任何高度都不会引发流产或产程，连警告都不发
  if (stage === '延产期') return { changed: false, warned: false };

  const pressureCap = getUterinePressureCap(profile);
  const currentPressure = clampNumber(base.uterinePressure, 0, pressureCap, 0);
  const ratio = currentPressure / Math.max(pressureCap, 1);
  const termStage = isTermOnsetStage(profile, stage);
  if (ratio < getOnsetPressureRatios(profile, termStage).warn) return { changed: false, warned: false };

  const notify = profile.notify || {};
  if (!cooldown.pregnancyPressureWarning) {
    const warningText = (isFirstTrimesterStage(stage) || stage === '孕中期')
      ? `${female}子宫压力过高；若一直不缓解，会持续伤到胎儿，伤到见底就可能流产`
      : stage === '孕晚期' && !termStage
        ? `${female}子宫压力过高，有提前发动的风险；宫压越高、拖得越久越可能早产`
        : `${female}子宫压力过高，有提前发动产程的风险；若下次时间推进时仍未缓解，可能会进入产兆前驱`;
    profile.cooldown = { ...cooldown, pregnancyPressureWarning: true };
    profile.notify = { ...notify, secondly: warningText };
    // 主线读不到 notify（1.6.7）：每一波高宫压给一次体感，不讲后果
    noteNarrativeEvent(profile, (isFirstTrimesterStage(stage) || stage === '孕中期' || !knowsPregnancy(profile))
      ? `${female}小腹一阵阵发紧、坠胀，不太舒服`
      : `${female}的肚子一阵阵发紧、发硬，又不像真的要生`);
    return { changed: false, warned: true };
  }

  const hours = Math.max(0, Number(tick?.deltaMinutes) || 0) / 60;
  const excess = pressureExcess(ratio);

  if (isFirstTrimesterStage(stage) || stage === '孕中期') {
    if (hours <= 0) return { changed: false, warned: false };
    const drain = hours * (PRESSURE_CRISIS_DRAIN_MIN + (PRESSURE_CRISIS_DRAIN_MAX - PRESSURE_CRISIS_DRAIN_MIN) * excess);
    const floor = FETAL_HEALTH_BASE * FETAL_HEALTH_FLOOR_RATIO;
    let hurt = 0;
    for (const fetus of Array.isArray(pregnant.fetuses) ? pregnant.fetuses : []) {
      if (!isImplantedFetus(fetus)) continue;
      normalizeFetalHealthFields(fetus);
      const before = Number(fetus.health) || 0;
      fetus.health = Math.round(Math.max(floor, before - drain) * 10000) / 10000;
      if (fetus.health < before) hurt += 1;
    }
    if (hurt > 0) {
      profile.notify = {
        ...notify,
        secondly: `${female}子宫压力过高，胎儿正在受损${immune.miscarriage ? '（受到保护，见底也不会流产）' : '；不缓解会一路伤到见底而流产'}`,
      };
    }
    return { changed: false, warned: false };
  }

  if (stage === '孕晚期' && immune.miscarriage) {
    profile.notify = { ...notify, secondly: `${female}的胎儿受到保护，早产被阻止了` };
    return { changed: false, warned: false };
  }

  if (stage === '孕晚期' && !termStage) {
    if (hours <= 0) return { changed: false, warned: false };
    // 保胎：撑大引起的早产机率跟着时钟一起打折
    const hazard = PRETERM_ONSET_PER_HOUR * Math.max(PRETERM_ONSET_MIN_SHARE, excess) * (amnionProtection(profile)?.clockFactor ?? 1);
    const chance = 1 - Math.exp(-hazard * hours);
    // 乱数从顶端判发动：测试固定成 0 时不发动
    if (Math.random() > 1 - chance) {
      enterProdromalStage(profile, female, stage, `${female}子宫压力一直降不下来，提前出现分娩前兆`);
      return { changed: true, warned: false };
    }
    profile.notify = { ...notify, secondly: `${female}子宫压力过高，宫缩一阵一阵，暂时还没发动` };
    return { changed: false, warned: false };
  }

  if (stage === '临产期' && immune.miscarriage) {
    profile.notify = { ...notify, secondly: `${female}的胎儿受到保护，早产被阻止了` };
    return { changed: false, warned: false };
  }

  if (termStage) {
    enterProdromalStage(profile, female, stage, `${female}子宫压力达到临界值，开始出现分娩前兆`);
    return { changed: true, warned: false };
  }

  return { changed: false, warned: false };
}

function resolveSecondPhaseHours(profile, phase) {
  if (phase === '间歇期') return Math.max(0.5, clampNumber(profile?.bio?.birthDifficulty, 0.1, 100, 1) * 0.5);
  const birthDifficulty = getPresentingBirthDifficulty(profile);
  const firstFetus = getPresentingFetus(profile?.pregnant);
  const fetalAngle = Number.isFinite(Number(firstFetus?.tendencyAngle)) ? wrapAngle(firstFetus.tendencyAngle) : 0;
  const positionDifficulty = firstFetus ? calculatePositionDifficulty(fetalAngle, firstFetus) : 1;
  const fetalWeight = firstFetus ? getCanalLoad(profile, firstFetus) : 1;
  const total = resolveLaborStageHours('第二产程', 1, birthDifficulty) * positionDifficulty * fetalWeight;
  return total * (phase === '胎体娩出' ? 0.4 : 0.6);
}

function resolveFirstStageExperienceMultiplier(profile) {
  const naturalBirthCount = Math.min(
    FIRST_STAGE_NATURAL_BIRTH_EXPERIENCE.maxCount,
    Math.floor(clampNumber(profile?.experience?.naturalBirthExperience, 0, 999, 0)),
  );
  return Math.max(
    FIRST_STAGE_NATURAL_BIRTH_EXPERIENCE.minMultiplier,
    1 - (naturalBirthCount * FIRST_STAGE_NATURAL_BIRTH_EXPERIENCE.reductionPerBirth),
  );
}

export function resolveLaborPhaseHours(profile, stage, phase, fetuses = profile?.pregnant?.fetuses || [], { fullStage = false } = {}) {
  const birthDifficulty = clampNumber(profile?.bio?.birthDifficulty, 0.1, 100, 1);
  if (stage === '第一产程') {
    const total = resolveLaborStageHours('第一产程', Math.max(fetuses.length, 1), birthDifficulty)
      * resolveFirstStageExperienceMultiplier(profile)
      // 宫脱 III 度以上：宫颈外露水肿，扩张变慢
      * getProlapseFirstStageFactor(profile)
      * getSmallFetusFirstStageFactor(profile);
    if (fullStage) return total;
    if (phase === '活跃期') return total * 0.35;
    if (phase === '过渡期') return total * 0.15;
    return total * 0.5;
  }
  if (stage === '第二产程') return resolveSecondPhaseHours(profile, phase);
  if (stage === '第三产程') {
    if (phase === '产后观察') return Math.max(
      LABOR_POSTPARTUM_OBSERVATION_HOURS,
      birthDifficulty * LABOR_POSTPARTUM_OBSERVATION_HOURS,
    );
    // 1.7.5：产后组织逐件排出，门槛是队首这一件的 H = B × W × K × A（3 级按 2 级给有限值，硬卡另判）
    const head = getAfterbirthHead(profile);
    return head ? head.threshold : Math.max(0.5, resolveLaborStageHours('第三产程', 1, birthDifficulty));
  }
  return 1;
}

export function getLaborPhaseForStage(stage, currentPhase) {
  if (stage === '第一产程') return ['潜伏期', '活跃期', '过渡期'].includes(currentPhase) ? currentPhase : '潜伏期';
  if (stage === '第二产程') return ['胎体下降', '胎体娩出', '间歇期'].includes(currentPhase) ? currentPhase : '胎体下降';
  if (stage === '第三产程') return ['供养器官娩出', '产后观察'].includes(currentPhase) ? currentPhase : '供养器官娩出';
  return null;
}

function updateLaborPain(profile, stage, phase, progress = 0, obstruction = false) {
  const pregnant = profile.pregnant || {};
  const base = profile.base || {};
  const ratio = clampNumber(progress, 0, 1, 0);
  const ranges = {
    产兆前驱: [0.5, 2.5],
    潜伏期: [2, 4],
    活跃期: [4, 7],
    过渡期: [7, 8.5],
    胎体下降: [6, 8],
    胎体娩出: [8, 9],
    间歇期: [3, 5],
    供养器官娩出: [3, 5.5],
    产后观察: [1, 3],
  };
  const range = stage === '产兆前驱' ? ranges.产兆前驱 : (ranges[phase] || [0, 0]);
  let pain = range[0] + ((range[1] - range[0]) * ratio);
  const birthDifficulty = ['胎体下降', '胎体娩出'].includes(phase)
    ? getPresentingBirthDifficulty(profile)
    : clampNumber(profile?.bio?.birthDifficulty, 0.1, 100, 1);
  const difficultyWeight = stage === '产兆前驱' ? (0.25 + (ratio * 0.25)) : (phase === '潜伏期' ? (0.25 + (ratio * 0.75)) : (phase === '产后观察' ? 0.5 : 1));
  pain += clampNumber((birthDifficulty - 1) * 1.5, -1.5, 3, 0) * difficultyWeight;
  const toleranceWeight = stage === '产兆前驱' ? 0.5 : (phase === '潜伏期' ? (0.5 + (ratio * 0.5)) : (phase === '产后观察' ? 0.5 : 1));
  pain += (4 - clampNumber(base.vitalityLevel, 1, 7, 4)) * toleranceWeight;
  pain += ((clampNumber(base.psyStressLevel, 1, 7, 4) - 4) * 0.5) * toleranceWeight;
  if (obstruction) pain += 1.5;
  if (isPosteriorPresentingLabor(profile, stage)) pain += POSTERIOR_PAIN_BONUS;
  const effortMode = getLaborEffortMode(stage, phase);
  const pushingNow = effortMode && getLaborEffort(pregnant, stage, phase) === 'push';
  if (isPushingPhase(stage, phase)) {
    // 大胎下降与娩出更痛：2 倍胎重 +1、3 倍 +2，小胎稍微轻松
    const weight = getCanalLoad(profile);
    pain += clampNumber(weight - 1, -0.5, 2, 0);
    pain += POSITION_SKEW_EFFECTS.pain * getPresentingSkew(profile);
    // 下降与娩出时停下来不用力稍微缓和，宫缩照样痛；其他阶段本来就是歇着，不减
    if (!pushingNow) pain -= 1;
  }
  // 产程中宫压是取舍：宫缩越强产程越快，也越痛；满宫压 +1、半宫压 −1
  if (effortMode) pain += (getLaborPressureRatio(profile) - 0.75) * LABOR_PRESSURE_PAIN_SCALE;
  // 硬撑着推到力竭更痛，哪个阶段都一样
  if (pushingNow) pain += clampNumber((getPushFatigue(pregnant) - PUSH_FATIGUE_EFFICIENT_LIMIT) / (PUSH_FATIGUE_MAX - PUSH_FATIGUE_EFFICIENT_LIMIT), 0, 1, 0);
  // 助产操作留下的瞬时痛感，每小时减半（见 decayAssistPainBoost）
  pain += clampNumber(pregnant.assistPainBoost, 0, ASSIST_PAIN_BOOST_CAP, 0);
  pregnant.laborPain = Math.round(clampNumber(pain, 0, 10, 0) * 10) / 10;
  profile.pregnant = pregnant;
  return pregnant.laborPain;
}

function processLabor(profile, tick, female) {
  const base = profile.base || {};
  const pregnant = profile.pregnant || {};
  const notify = profile.notify || {};
  let stage = String(base.stage || '');
  // 分娩倍率（1.7.6）：整个产程在自己的时间里走，用力、疲劳、停滞都照那个时间算；切点换回真实小时给孕液用。
  // ×0 时产程停住，已有的进度与位置都不动
  const laborSpeed = getLaborSpeed(profile);
  let rawHours = tick.deltaDays * 24 * laborSpeed;
  const hourEvents = createLaborHourEvents(profile, tick);
  if (rawHours <= 0) {
    hourEvents.runUntil(Infinity);
    if (hourEvents.events.length) appendFetalActivityNotice(profile, female, hourEvents.events);
    if (laborSpeed === 0) profile.notify = { ...notify, secondly: `${female}的分娩进程停住了，宫缩没有继续推进` };
    return false;
  }
  // 1.7.5：记下这一段里阶段与分期在第几小时切换，孕液结算按实际分期算封闭度（只在本次推进内有效，不存档）
  const cuts = [{ atHours: 0, stage, phase: pregnant.laborPhase ?? null }];
  profile.__laborCuts = cuts;
  const totalHours = rawHours;
  const noteCut = (atHours) => {
    const last = cuts[cuts.length - 1];
    const now = { stage: String(base.stage || ''), phase: pregnant.laborPhase ?? null };
    if (now.stage !== last.stage || now.phase !== last.phase) cuts.push({ atHours: Math.min(totalHours / laborSpeed, Math.max(last.atHours, atHours / laborSpeed)), ...now });
  };

  const libido = clampNumber(base.libido, 0, getLibidoCap(profile), 0);
  const libidoMultiplier = 1 + (libido / Math.max(getLibidoCap(profile), 1)) * 0.25;
  let enteredFirstStage = false;

  if (stage === '产兆前驱') {
    const initialHours = getProdromalInitialHours(profile);
    const leadWasEngaged = getProdromalLeadDescent(profile) >= DESCENT_INLET;
    const hoursBefore = clampNumber(pregnant.prodromalRemainingHours, 0, 9999, initialHours);
    const remainingHours = hoursBefore - rawHours;
    // 前驱里的每小时事件逐个结算；正好落在前驱结束那一刻的算第一产程的
    for (let at = (hourEvents.next / 60) * laborSpeed; at < Math.min(rawHours, hoursBefore) - 1e-9; at = (hourEvents.next / 60) * laborSpeed) {
      pregnant.prodromalRemainingHours = hoursBefore - at;
      if (at > 0) reconcileFetalDescent(profile);
      hourEvents.runUntil(hourEvents.next);
    }
    pregnant.prodromalRemainingHours = Math.max(0, remainingHours);
    if (remainingHours > 1e-9) hourEvents.runUntil(Infinity);
    reconcileFetalDescent(profile);
    let engageNote = '';
    if (!leadWasEngaged && getProdromalLeadDescent(profile) >= DESCENT_INLET) {
      const lead = pregnant.fetuses.find((fetus) => fetus.embryoId === pregnant.prodromalLeadEmbryoId);
      const visible = pregnant.fetuses.filter(isFetusKnownToCharacter);
      if (lead && visible.includes(lead) && getDescentStage(lead) >= DESCENT_INLET) engageNote = `；第${visible.indexOf(lead) + 1}胎入盆了`;
    }
    updateLaborPain(profile, stage, null, 1 - (Math.max(0, remainingHours) / initialHours));
    if (remainingHours > 1e-9) {
      notify.secondly = `${female}仍处于产兆前驱，距离正式产程约剩${Math.ceil(remainingHours / laborSpeed)}小时${engageNote}`;
      profile.notify = notify;
      return false;
    }
    base.stage = '第一产程';
    base.days = 0;
    beginLaborPhase(pregnant, '潜伏期', 0);
    updateLaborPain(profile, '第一产程', '潜伏期', 0);
    clearProdromalState(pregnant);
    profile.notify = {
      ...notify,
      firstly: `${female}进入了第一产程`,
      secondly: `${female}的产兆前驱结束，宫缩进一步加剧，正式进入分娩`,
    };
    noteNarrativeEvent(profile, `${female}的宫缩变得规律、一阵比一阵紧，正式开始分娩`);
    // 前驱走完后多出来的时间带进第一产程，不丢弃
    enteredFirstStage = true;
    stage = '第一产程';
    rawHours = -remainingHours;
    noteCut(totalHours - rawHours);
    if (rawHours <= 1e-9) {
      hourEvents.runUntil(Infinity);
      return true;
    }
  }

  if (!LABOR_STAGES.includes(stage)) return false;

  // 真实分娩模式的停滞：跨过的每个整点判定一次，停滞的那几小时没有进度，其余时间照常推进
  const stall = settleHourlyLaborStall(profile, female, tick, rawHours);
  // 停滞给主线一次（1.6.7）：同一段停滞不重复，宫缩回来后再停才再给
  if (stall.hours > 0) {
    if (!base.laborStallCued) noteNarrativeEvent(profile, `${female}的宫缩变弱、变稀，产程停住了`);
    base.laborStallCued = true;
  } else delete base.laborStallCued;
  if (stall.hours >= rawHours - 1e-9) {
    hourEvents.runUntil(Infinity);
    return enteredFirstStage;
  }
  rawHours -= stall.hours;

  // 一次推进跨过多个产程阶段时，以剩余原始小时逐段消耗：每一段只给到当前阶段门槛所需的时间，
  // 完成该阶段的转移、磨损与阻塞检查后，把剩下的时间带进下一阶段。
  // 每走一小时停一下结算每小时事件，再接着走同一阶段。
  // 宫缩微弱停滞与高宫压快速路径每次推进只在第一段判定一次。
  let remainingHours = rawHours;
  let stageChanged = enteredFirstStage;
  const laborStartMinute = Number(tick.nowMinutes) - tick.deltaMinutes;
  // 停滞的小时排在这次推进的前头（与 settleHourlyLaborStall 的扣法一致）
  const segmentStart = totalHours - rawHours;
  // 每一段都会写通知；跨过多个阶段时接在前一段后面，出生、换阶段等讯息不被下一段的进度覆盖
  let carried = enteredFirstStage ? { firstly: profile.notify?.firstly, secondly: profile.notify?.secondly } : null;
  let effortNote = '';
  for (let segment = 0; segment < 64 + hourEvents.total * 2 && remainingHours > 1e-9; segment += 1) {
    if (!LABOR_STAGES.includes(String(base.stage || ''))) break;
    const elapsed = segmentStart + rawHours - remainingHours;
    // 停滞占掉的那几小时也在这里补上
    hourEvents.runUntil((elapsed / laborSpeed) * 60);
    const phaseHours = Math.min(remainingHours, getLaborSegmentHours(profile, libidoMultiplier));
    const segmentHours = Math.min(phaseHours, (hourEvents.next / 60) * laborSpeed - elapsed);
    markFluidSegmentStart(profile, elapsed / laborSpeed);
    profile.__laborSegmentAt = (Number(tick.leadHours) || 0) + elapsed / laborSpeed;
    profile.__laborSegmentNow = laborStartMinute + (elapsed / laborSpeed) * 60;
    const eggsBefore = profile.hatchingEggs?.length || 0;
    const childrenBefore = profile.children?.length || 0;
    const secondlyBefore = profile.notify?.secondly;
    const waitingBefore = pregnant.fetuses?.length || 0;
    // 急产照原本整段判定、用掉整段时间，不因为中途有每小时事件就少算
    const result = processLaborSegment(profile, female, segmentHours, { firstSegment: segment === 0, rushHours: phaseHours, libidoMultiplier, crossedHour: tick.passedHours >= 1, effortNote });
    remainingHours -= Number.isFinite(result.consumedHours) ? result.consumedHours : segmentHours;
    effortNote = result.ongoing ? result.effortNote || '' : '';
    // 生出一胎后，母体的分娩难度与负担立刻照剩下的胎数算，不等到下一次推进
    if (pregnant.fetuses?.length > 0 && pregnant.fetuses.length < waitingBefore) {
      applyPregnancyPhysiology(profile, profile.__runtimeRef);
      updateFetalEnergyDrain(profile);
    }
    noteCut(segmentStart + rawHours - remainingHours);
    // 一次推进可能连下几颗蛋，各自从娩出的那一刻开始孵
    const bornAt = laborStartMinute + ((segmentStart + rawHours - remainingHours) / laborSpeed) * 60;
    for (const egg of (profile.hatchingEggs || []).slice(eggsBefore)) startEggTiming(egg, bornAt);
    for (const child of (profile.children || []).slice(childrenBefore)) {
      if (child.pouchCare?.newborn) Object.assign(child.pouchCare, { bornMinute: Math.max(0, Math.round(bornAt)), settledAt: Math.max(0, Math.round(bornAt)) });
    }
    stageChanged = stageChanged || result.stageChanged;
    if (result.ongoing && remainingHours > 1e-9) {
      // 只是停下来结算每小时事件，这个阶段还没完：进度通知留给接下来的那一段写
      profile.notify = { ...(profile.notify || {}), secondly: secondlyBefore };
      continue;
    }
    if (carried) {
      const merged = { ...(profile.notify || {}) };
      for (const key of ['firstly', 'secondly']) {
        const previous = String(carried[key] || '').trim();
        const current = String(merged[key] || '').trim();
        if (previous && current && current !== previous && !current.includes(previous)) merged[key] = `${previous}；${current}`;
        else if (previous && !current) merged[key] = previous;
      }
      profile.notify = merged;
    }
    carried = { firstly: profile.notify?.firstly, secondly: profile.notify?.secondly };
    if (result.halt) break;
  }
  delete profile.__laborSegmentAt;
  delete profile.__laborSegmentNow;
  hourEvents.runUntil(Infinity);
  if (stall.notice) {
    const text = String(profile.notify?.secondly || '').trim();
    profile.notify = { ...(profile.notify || {}), secondly: text ? `${stall.notice}；${text}` : stall.notice };
  }
  return stageChanged;
}

/**
 * 真实分娩模式下宫压低于上限 66% 时宫缩微弱：每跨过一个整点（每小时事件）判定一次，机率 1 − 宫压比例，
 * 停滞的那一小时产程不前进。原本整次推进只判一次、全有或全无，推进得越久结果越极端。
 * 停滞期间推／休的疲劳照样结算；第三产程胎儿都生完后不判定。回传停滞时数与要放进通知的话。
 */
function settleHourlyLaborStall(profile, female, tick, rawHours) {
  const none = { hours: 0, notice: '' };
  if (!profile?.immune?.realisticLabor) return none;
  const base = profile.base || {};
  const pregnant = profile.pregnant || {};
  const stage = String(base.stage || '');
  if (!LABOR_STAGES.includes(stage)) return none;
  if (stage === '第三产程' && !(Array.isArray(pregnant.fetuses) && pregnant.fetuses.length > 0)) return none;
  const cap = getUterinePressureCap(profile);
  const pressure = clampNumber(base.uterinePressure, 0, cap, 0);
  if (pressure >= cap * 0.66) return none;
  const chance = clampNumber(1 - (cap > 0 ? pressure / cap : 0), 0, 1, 0);
  // 分娩加速时一个钟头里走了好几个产程小时，停滞照产程小时判
  const hourChecks = Math.min(Math.max(0, Math.floor((Number(tick?.passedHours) || 0) * Math.max(1, getLaborSpeed(profile)))), 24 * 30);
  let stalled = 0;
  for (let hour = 0; hour < hourChecks; hour += 1) if (Math.random() < chance) stalled += 1;
  const hours = Math.min(stalled, rawHours);
  if (hours <= 0) return none;
  const phase = getLaborPhaseForStage(stage, String(pregnant.laborPhase || ''));
  pregnant.laborPhase = phase;
  pregnant.laborHours = clampNumber(pregnant.laborHours, 0, 9999, 0) + hours;
  const note = getLaborEffortMode(stage, phase) ? settleWastedLaborEffort(profile, hours) : '';
  const threshold = Math.max(1e-6, resolveLaborPhaseHours(profile, stage, phase, pregnant.fetuses || []));
  updateLaborPain(profile, stage, phase, clampNumber(pregnant.effectiveLaborHours, 0, 9999, 0) / threshold, Boolean(getLaborObstruction(profile)));
  const all = hours >= rawHours - 1e-9;
  const notice = all
    ? `${female}的子宫收缩微弱，产程进展停滞${describeLaborEffort(pregnant, stage, phase, note)}`
    : `${female}的子宫收缩微弱，其中${Math.round(hours * 10) / 10}小时产程停滞`;
  if (all) profile.notify = { ...(profile.notify || {}), secondly: notice };
  return { hours, notice: all ? '' : notice };
}

/**
 * 推／休：产妇自己用力或停下来喘口气，由追踪模型以 bsAssistFetalPosition 的 action=push／rest 切换，
 * 切换后维持到下次切换；没指定时，下降与娩出自动轮替（累到 60 就歇、退到 20 再推，卡住或宫缩停滞时先歇着）。系统不替角色扣活力，活力照剧情由模型自己增减。各阶段效果不同：
 * - 第二产程胎体下降与娩出（descent）：推时疲劳 60 以下全速，60→100 效率由 1 线性降到 0.2；休只靠宫缩，0.1 倍速。
 * - 第三产程娩出供养器官（placenta）：推 2 倍速（同样受疲劳效率影响）；休照常速度。
 * - 第一产程与间歇期（wasted）：宫口没开全、或下一胎还没开始下降，推是白费力气，只累积疲劳，进度照常。
 * 推每小时疲劳 +40 × 胎重^1.5（胎盘按胎重 1）× 胎位（横放 1.3）；休每小时 −180 ×（1.5 − 情压比例），越冷静恢复越快。
 * 疲劳不随换阶段归零，第一产程白推的疲劳会带进第二产程；分娩结束才清掉。
 */
const PUSH_PHASES = new Set(['胎体下降', '胎体娩出']);
const FIRST_STAGE_PHASES = new Set(['潜伏期', '活跃期', '过渡期']);
// 进入这些阶段时换成的预设：下降开始时用力，其余阶段先歇着
const LABOR_EFFORT_PHASE_DEFAULTS = Object.freeze({ 潜伏期: 'rest', 胎体下降: 'push', 间歇期: 'rest', 供养器官娩出: 'rest', 产后观察: 'rest' });
const PLACENTA_PUSH_MULTIPLIER = 2;
const LABOR_PRESSURE_PAIN_SCALE = 4;
// 宫压达上限的快速通道（产程突然加速）：要先缓过来（疲劳 20 以下）才会触发；每跳一次急产耗力，疲劳 +30，
// 所以不能连跳，中间一定要休息
const PRECIPITOUS_FATIGUE_COST = 30;
// 过产道的难度途中会变时，多久重算一次：推进时间的最小单位
const LABOR_LOAD_STEP_HOURS = 1 / 60;
const PUSH_FATIGUE_PER_HOUR = 40;
const PUSH_FATIGUE_EFFICIENT_LIMIT = 60;
const PUSH_FATIGUE_MAX = 100;
const PUSH_MIN_EFFICIENCY = 0.2;
const REST_RECOVERY_PER_HOUR = 180;
const REST_PROGRESS_MULTIPLIER = 0.1;
const REST_RECOVERED_NOTICE = 20;

function isPushingPhase(stage, phase) {
  return stage === '第二产程' && PUSH_PHASES.has(phase);
}

/** 这个阶段推／休的效果：descent、placenta、wasted；产后观察与产程以外回传 null（不接受推／休） */
export function getLaborEffortMode(stage, phase) {
  if (stage === '第一产程') return FIRST_STAGE_PHASES.has(phase) || !phase ? 'wasted' : null;
  if (stage === '第二产程') return PUSH_PHASES.has(phase) ? 'descent' : phase === '间歇期' ? 'wasted' : null;
  if (stage === '第三产程') return phase === '供养器官娩出' ? 'placenta' : null;
  return null;
}

/** 目前推还是休；没切换过时，下降与娩出预设推、其余阶段预设休 */
export function getLaborEffort(pregnant, stage = '', phase = '') {
  if (pregnant?.laborEffort === 'rest' || pregnant?.laborEffort === 'push') return pregnant.laborEffort;
  return getLaborEffortMode(stage, phase || pregnant?.laborPhase) === 'descent' ? 'push' : 'rest';
}

/** 产妇自己推或休（bsAssistFetalPosition action=push／rest）：只切换模式，疲劳与进度在时间推进时结算 */
function applyLaborEffortSwitch(character, female, effort, bySelf, skip) {
  if (bySelf) return skip('a fetus cannot push or rest for its mother; this is the mother’s own effort.');
  const profile = character.profile || {};
  const stage = String(profile.base?.stage || '');
  const phase = String(profile.pregnant?.laborPhase || '');
  if (!getLaborEffortMode(stage, phase)) return skip(`${effort} only works during labor (第一产程、第二产程、第三产程的供养器官娩出; now ${stage || '(none)'}${phase ? ` ${phase}` : ''}).`);
  profile.pregnant.laborEffort = effort;
  // 明确指定过就照指定的来，直到换成有预设的阶段
  profile.pregnant.laborEffortManual = true;
  return { applied: true, message: `bsAssistFetalPosition ${effort} applied to ${female}: fatigue ${Math.round(getPushFatigue(profile.pregnant))}.` };
}

function getPushFatigue(pregnant) {
  return clampNumber(pregnant?.pushFatigue, 0, PUSH_FATIGUE_MAX, 0);
}

function getPushEfficiency(fatigue) {
  if (fatigue <= PUSH_FATIGUE_EFFICIENT_LIMIT) return 1;
  const over = (fatigue - PUSH_FATIGUE_EFFICIENT_LIMIT) / (PUSH_FATIGUE_MAX - PUSH_FATIGUE_EFFICIENT_LIMIT);
  return Math.max(PUSH_MIN_EFFICIENCY, 1 - over * (1 - PUSH_MIN_EFFICIENCY));
}

function getPushFatigueRate(profile) {
  const weight = getCanalLoad(profile);
  return PUSH_FATIGUE_PER_HOUR * (weight ** 1.5) * (1 + POSITION_SKEW_EFFECTS.fatigue * getPresentingSkew(profile));
}

function getRestRecoveryRate(profile) {
  const base = profile?.base || {};
  const stressCap = Math.max(1, getPsyStressInitByLevel(base.psyStressLevel) * 2);
  const stressRatio = clampNumber(base.psyStress, 0, stressCap, 0) / stressCap;
  // 宫缩一阵接一阵、没有间隙时喘不过气：满宫压只剩一半，半宫压以下不打折
  const pressureFactor = Math.min(1, 1.5 - getLaborPressureRatio(profile));
  return REST_RECOVERY_PER_HOUR * (1.5 - stressRatio) * pressureFactor;
}

/** 下降与娩出时没有明确指定推或休：由系统轮替 */
function isAutoLaborEffort(pregnant, stage, phase) {
  return isPushingPhase(stage, phase) && !pregnant?.laborEffortManual;
}

/**
 * 用力加重宫脱：照实际用力的时数逐段记，易脱系数用当下的（产次、托住、休养），推进结束时由 applyProlapseTimeTick 一次加上去（中途不舍入，切成几段都一样）。
 * fatigueRate 是这段时间每小时累积的疲劳；疲劳封顶后维持 100。
 */
function notePushStrain(profile, hours, fatigue, fatigueRate) {
  if (!(hours > 0)) return;
  const rising = fatigueRate > 0 ? Math.min(hours, (PUSH_FATIGUE_MAX - fatigue) / fatigueRate) : 0;
  const fatigueHours = (fatigue + (fatigueRate * rising) / 2) * rising + (fatigue + fatigueRate * rising) * (hours - rising);
  const now = Number.isFinite(profile.__laborSegmentNow) ? profile.__laborSegmentNow : null;
  const noted = profile.__pushStrain || { hours: 0, strain: 0, analStrain: 0, settledHours: 0 };
  if (!profile.__pushStrain) {
    // 这次推进里开始用力之前的时间先回复掉，不能拿去抵销后来才加重的量
    noted.settledHours = Math.max(0, Number(profile.__laborSegmentAt) || 0);
    const recoveryCoefficient = getRecoveryCoefficientByRace(profile.base?.race, profile.base?.bloodline);
    applyProlapseTick(profile, { hours: noted.settledHours, now, recoveryCoefficient });
    applyAnalProlapseTick(profile, { hours: noted.settledHours, now, constipation: getConstipationSeverity(profile), irritated: hasDiarrhea(profile), recoveryCoefficient });
  }
  noted.hours += hours;
  const pushStrain = getPushProlapseStrain({ hours, fatigueHours, pressureRatio: getLaborPressureRatio(profile) });
  noted.analStrain += getAnalPushStrain(profile, pushStrain, now);
  noted.strain += pushStrain
    * (1 + POSITION_SKEW_EFFECTS.prolapse * getPresentingSkew(profile))
    * getProlapseSusceptibility(profile, now);
  profile.__pushStrain = noted;
}

/** 宫压占上限的比例（0–1） */
function getLaborPressureRatio(profile) {
  const cap = Math.max(1, getUterinePressureCap(profile));
  return clampNumber(profile?.base?.uterinePressure, 0, cap, 0) / cap;
}

/** 用力疲劳由 0 累积到 fatigue，效率对疲劳的积分：60 以下全速，60→100 由 1 线性降到 0.2 */
function pushEfficiencyArea(fatigue) {
  const over = Math.max(0, fatigue - PUSH_FATIGUE_EFFICIENT_LIMIT);
  return fatigue - (over * over * (1 - PUSH_MIN_EFFICIENCY)) / (2 * (PUSH_FATIGUE_MAX - PUSH_FATIGUE_EFFICIENT_LIMIT));
}

/** 从这个疲劳开始连推 hours 小时，折合多少小时的全速用力（逐刻积分，中途切开再接着算结果一样） */
function getPushedHours(fatigue, fatigueRate, hours) {
  if (!(fatigueRate > 0)) return hours * getPushEfficiency(fatigue);
  const rising = Math.min(hours, (PUSH_FATIGUE_MAX - fatigue) / fatigueRate);
  return (pushEfficiencyArea(fatigue + fatigueRate * rising) - pushEfficiencyArea(fatigue)) / fatigueRate
    + (hours - rising) * getPushEfficiency(PUSH_FATIGUE_MAX);
}

/**
 * 推／休的一段时间：累积或消退疲劳，算出这段的有效产程时数。
 * 走到门槛（neededEffective）就停，回传实际用掉的原始时数，剩下的交给下一阶段。
 * 下降与娩出没指定推或休时自动轮替：疲劳到 60 就歇、退到 20 再推，切换点落在确切的时刻，与推进多久无关。
 * live：过产道的难度在这段时间里会自己变（见 trackPassageLoad）。每走一小步先结清损伤，再用新的门槛与疲劳速度往下走。
 */
function simulateLaborEffort(profile, rawHours, rate, neededEffective, mode = 'descent', live = null) {
  const pregnant = profile.pregnant || {};
  const auto = isAutoLaborEffort(pregnant, profile.base?.stage, pregnant.laborPhase);
  let pushing = getLaborEffort(pregnant, profile.base?.stage, pregnant.laborPhase) === 'push';
  const speedOf = () => rate * (pushing ? (mode === 'placenta' ? PLACENTA_PUSH_MULTIPLIER : 1) : (mode === 'descent' ? REST_PROGRESS_MULTIPLIER : 1));
  const fatigueRateOf = () => (pushing ? getPushFatigueRate(profile) : -getRestRecoveryRate(profile));
  const startedPushing = pushing;
  const before = getPushFatigue(pregnant);
  let speed = speedOf();
  let fatigueRate = fatigueRateOf();
  let turns = 0;
  let fatigue = before;
  let usedHours = 0;
  let gain = 0;
  let target = Math.max(0, neededEffective) + 1e-6;
  const gainOver = (hours) => speed * (pushing ? getPushedHours(fatigue, fatigueRate, hours) : hours);
  while (usedHours < rawHours - 1e-9 && gain < target) {
    if (auto && (pushing ? fatigue >= PUSH_FATIGUE_EFFICIENT_LIMIT - 1e-6 : fatigue <= REST_RECOVERED_NOTICE + 1e-6)) {
      pushing = !pushing;
      turns += 1;
      pregnant.laborEffort = pushing ? 'push' : 'rest';
      speed = speedOf();
      fatigueRate = fatigueRateOf();
    }
    const untilTurn = auto ? ((pushing ? PUSH_FATIGUE_EFFICIENT_LIMIT : REST_RECOVERED_NOTICE) - fatigue) / fatigueRate : Infinity;
    let step = Math.min(rawHours - usedHours, live ? live.nextStep() : Infinity, untilTurn);
    const reached = gain + gainOver(step) >= target;
    if (reached) {
      // 进度随时间单调增加，二分找出刚好到门槛的时刻
      let low = 0;
      for (let i = 0; i < 48; i += 1) {
        const middle = (low + step) / 2;
        if (gain + gainOver(middle) >= target) step = middle;
        else low = middle;
      }
    }
    gain = reached ? target : gain + gainOver(step);
    if (pushing && mode === 'descent') notePushStrain(profile, step, fatigue, fatigueRate);
    fatigue = clampNumber(fatigue + fatigueRate * step, 0, PUSH_FATIGUE_MAX, 0);
    live?.settle(step, usedHours);
    usedHours += step;
    if (reached) break;
    if (live) {
      target = Math.max(0, live.needed()) + 1e-6;
      if (pushing) fatigueRate = fatigueRateOf();
    }
  }
  pregnant.pushFatigue = roundLaborTally(fatigue);
  let note = '';
  if (turns > 1) note = '累了就歇、缓过来再推';
  else if (turns === 1) note = startedPushing ? '用力到力竭，推不动了，停下来喘口气' : '缓过来了，又开始用力';
  else if (pushing && before < PUSH_FATIGUE_EFFICIENT_LIMIT && fatigue >= PUSH_FATIGUE_EFFICIENT_LIMIT) note = '用力到力竭，推不动了，需要喘口气';
  else if (!pushing && before > REST_RECOVERED_NOTICE && fatigue <= REST_RECOVERED_NOTICE) note = '缓过来了，可以再用力';
  return { gain, usedHours, note };
}

/**
 * 带壳的蛋下降拖长会扣壳，薄膜卵过产道时内膜一路在磨；两者都会让蛋变好过，门槛跟着降。
 * 只在每次推进开头重算门槛的话，一次推很久就用旧门槛多走一段、多扣一段。改成照实际过程走：
 * 还没变化时一步走到拖长的界线，开始变化之后以推进的最小单位（1 分钟）重算。
 * 过产道的难度不会在途中变的胎儿回传 null，整段一次算完。
 */
function trackPassageLoad(profile, phase, fetus, startEffective, { harm, wear }) {
  const pregnant = profile.pregnant || {};
  if (!fetus || isOvoviviFetus(fetus) || getOrganOfFetus(pregnant, fetus)?.kind !== 'yolk' || isHatchedInUtero(pregnant, fetus)) return null;
  const unit = getDeliveryUnit(pregnant.fetuses, fetus, pregnant);
  const thinning = () => getEggPassageForm(getEggDetails(profile, unit)) !== 'shell' && clampNumber(fetus.amnionDurability, 0, 100, 0) > 0;
  let threshold = resolveSecondPhaseHours(profile, phase);
  return {
    get threshold() { return threshold; },
    needed: () => threshold - startEffective,
    nextStep() {
      if (thinning()) return LABOR_LOAD_STEP_HOURS;
      if (phase !== '胎体下降') return Infinity;
      const untilProlonged = threshold * LABOR_FETAL_HARM.prolongedFactor - clampNumber(getLaborRecord(fetus).descentHours, 0, 9999, 0);
      return untilProlonged > 1e-9 ? untilProlonged : LABOR_LOAD_STEP_HOURS;
    },
    settle(hours, usedBefore) {
      harm(hours, threshold);
      wear(hours, usedBefore);
      threshold = resolveSecondPhaseHours(profile, phase);
    },
  };
}

/** 第一产程、间歇期，以及下降与娩出中卡住或宫缩停滞时，推是白费力气：只累积或消退疲劳，不改进度 */
function settleWastedLaborEffort(profile, rawHours) {
  const pregnant = profile.pregnant || {};
  const stage = String(profile.base?.stage || '');
  // 卡住或没有宫缩时推不动：没指定就先歇着
  if (isAutoLaborEffort(pregnant, stage, pregnant.laborPhase)) pregnant.laborEffort = 'rest';
  const effort = getLaborEffort(pregnant, stage, pregnant.laborPhase);
  const before = getPushFatigue(pregnant);
  if (effort === 'push' && isPushingPhase(stage, pregnant.laborPhase)) notePushStrain(profile, rawHours, before, getPushFatigueRate(profile));
  const rate = effort === 'push' ? getPushFatigueRate(profile) : -getRestRecoveryRate(profile);
  const fatigue = clampNumber(before + rate * rawHours, 0, PUSH_FATIGUE_MAX, 0);
  pregnant.pushFatigue = roundLaborTally(fatigue);
  if (effort === 'push' && before < PUSH_FATIGUE_EFFICIENT_LIMIT && fatigue >= PUSH_FATIGUE_EFFICIENT_LIMIT) return '白白用力到力竭，需要喘口气';
  if (effort === 'rest' && before > REST_RECOVERED_NOTICE && fatigue <= REST_RECOVERED_NOTICE) return '缓过来了';
  return '';
}

/** 通知里的推／休状态；第一产程与间歇期只在用力或还累着时才提 */
function describeLaborEffort(pregnant, stage, phase, note) {
  const mode = getLaborEffortMode(stage, phase);
  if (!mode) return '';
  const effort = getLaborEffort(pregnant, stage, phase);
  const fatigue = Math.round(getPushFatigue(pregnant));
  if (mode === 'wasted' && effort === 'rest' && fatigue <= 0 && !note) return '';
  const label = effort === 'rest' ? '休息中' : mode === 'wasted' ? '用力中（还不到用力的时候，白费力气）' : '用力中';
  return `，${label}，用力疲劳${fatigue}${note ? `（${note}）` : ''}`;
}

/** 每一原始小时换算成多少有效产程小时：宫缩倍率（不含性欲倍率与推／休） */
function getLaborProgressMultiplier(profile, stage, phase) {
  const currentPressure = clampNumber(profile?.base?.uterinePressure, 0, getUterinePressureCap(profile), 0);
  const pressureMultiplier = stage === '第三产程' ? 1 : Math.max(0.5, Math.min(1.5, 0.5 + (currentPressure / 150)));
  return pressureMultiplier * getPosteriorMultiplier(profile, stage) * getAtonyLaborMultiplier(profile, stage);
}

/** 子宫乏力让宫缩无力：第一、第二产程每级慢 10%，最低一半 */
function getAtonyLaborMultiplier(profile, stage) {
  if (stage !== '第一产程' && stage !== '第二产程') return 1;
  return Math.max(0.5, 1 - UTERINE_ATONY_STEP * getUterineAtony(profile));
}

// 枕后位（胎背朝后）：真实分娩模式下第一、第二产程的有效进度打折，疼痛略高
const POSTERIOR_PROGRESS_MULTIPLIER = 0.8;
const POSTERIOR_PAIN_BONUS = 0.8;

function isPosteriorPresentingLabor(profile, stage) {
  if (!isRealisticLabor(profile) || (stage !== '第一产程' && stage !== '第二产程')) return false;
  return isPosteriorBack(getPresentingFetus(profile?.pregnant || {}));
}

function getPosteriorMultiplier(profile, stage) {
  return isPosteriorPresentingLabor(profile, stage) ? POSTERIOR_PROGRESS_MULTIPLIER : 1;
}

/** 以目前的推进倍率，走到当前产程阶段门槛还需要多少原始小时（多给一点点，确保越过门槛） */
function getLaborSegmentHours(profile, libidoMultiplier) {
  const base = profile.base || {};
  const pregnant = profile.pregnant || {};
  const stage = String(base.stage || '');
  const fetuses = Array.isArray(pregnant.fetuses) ? pregnant.fetuses : [];
  const phase = getLaborPhaseForStage(stage, String(pregnant.laborPhase || ''));
  // 推／休的速度在一段里会随疲劳变化，估不准：整段交给 processLaborSegment 逐步模拟，它会回报实际用掉多少
  if (isPushingPhase(stage, phase)) return Number.POSITIVE_INFINITY;
  // 1.7.5：产后组织硬卡时整段时间都耗在原地（实际时数、疲劳照算）
  if (stage === '第三产程' && phase === '供养器官娩出' && getAfterbirthHead(profile)?.blocked) return Number.POSITIVE_INFINITY;
  const threshold = resolveLaborPhaseHours(profile, stage, phase, fetuses);
  const rate = Math.max(1e-6, libidoMultiplier * getLaborProgressMultiplier(profile, stage, phase));
  const needed = Math.max(0, threshold - clampNumber(pregnant.effectiveLaborHours, 0, 9999, 0));
  return (needed / rate) + 1e-6;
}

/**
 * 产程中的一段时间。回传 { stageChanged, halt, ongoing }：halt 表示这段之后不该再继续消耗时间
 * （急产、刚发生肩难产或产程结束）；ongoing 表示时间用完了、还停在同一阶段（没走完或受阻），还有时间就接着走。
 */
function processLaborSegment(profile, female, rawHours, { firstSegment, rushHours = rawHours, libidoMultiplier, crossedHour = true, effortNote: earlierNote = '' }) {
  const base = profile.base || {};
  const pregnant = profile.pregnant || {};
  const notify = profile.notify || {};
  const realisticLabor = Boolean(profile?.immune?.realisticLabor);
  const stage = String(base.stage || '');
  const pressureCap = getUterinePressureCap(profile);
  const currentPressure = clampNumber(base.uterinePressure, 0, pressureCap, 0);
  const baseEffectiveHours = rawHours * libidoMultiplier;
  let currentStageHours = clampNumber(pregnant.laborHours, 0, 9999, 0);
  let currentEffectiveHours = clampNumber(pregnant.effectiveLaborHours, 0, 9999, 0);
  // 推／休阶段可能不到整段就走到门槛，回报实际用掉的时数
  let consumedHours = rawHours;
  // 1.7.5 第四阶段：段首（急产等段首事件之前）先把孕液结清到这里
  const segmentFluidStart = getFluidSegmentStart(profile);
  if (segmentFluidStart !== null) settleFluidAtLaborHours(profile, segmentFluidStart);
  const done = (stageChanged) => ({ stageChanged: Boolean(stageChanged), halt: true, consumedHours });
  const next = (stageChanged) => ({ stageChanged: Boolean(stageChanged), halt: false, consumedHours });
  const ongoing = (effortNote = '') => ({ stageChanged: false, halt: false, ongoing: true, consumedHours, effortNote });


  const fetuses = Array.isArray(pregnant.fetuses) ? pregnant.fetuses : [];
  const phase = getLaborPhaseForStage(stage, String(pregnant.laborPhase || ''));
  pregnant.laborPhase = phase;
  if (stage === '第二产程' && clampNumber(pregnant.laborBirthNumber, 0, 99, 0) <= 0) pregnant.laborBirthNumber = 1;
  reconcileFetalDescent(profile);
  const presentingFetus = stage === '第二产程' ? getPresentingFetus(pregnant) : null;
  const obstruction = getLaborObstruction(profile);
  if (obstruction) {
    notify.firstly = SURGERY_ONLY_OBSTRUCTIONS.includes(obstruction.type)
      ? `${female}发生难产警示：${obstruction.message}，必须使用 bsChildbirth 进行手术产`
      : `${female}发生难产警示：${obstruction.message}，${OBSTRUCTION_ADVICE[obstruction.type] || ''}或使用 bsChildbirth 进行手术产`;
    noteObstructionEvent(profile, female, obstruction);
  } else delete base.obstructionCued;
  let threshold = resolveLaborPhaseHours(profile, stage, phase, fetuses);

  currentStageHours += rawHours;
  pregnant.laborHours = currentStageHours;

  // 硬阻塞：入口受阻时胎体下降不前进；肩难产停在 3、不会自然娩出；
  // 胎盘完全前置（或组织沾粘）堵住宫颈口时，整个第二产程都无法通过入口或自然娩出。
  // 普通时间推进解不开，要靠助产或手术产
  const blocksDescent = stage === '第二产程' && obstruction?.hardBlock
    && (obstruction.type === 'shoulder_dystocia' || obstruction.type === 'placenta_previa' || phase === '胎体下降');
  if (blocksDescent) {
    harmObstructedFetuses(pregnant, obstruction, rawHours);
    pregnant.effectiveLaborHours = obstruction.type === 'shoulder_dystocia' ? threshold : currentEffectiveHours;
    // 卡住时进度不动，但时间照样过：还在推就是对着卡住的胎儿白用力，歇着就消退
    const stuckNote = settleWastedLaborEffort(profile, rawHours) || earlierNote;
    updateLaborPain(profile, stage, phase, pregnant.effectiveLaborHours / threshold, true);
    profile.notify = {
      ...notify,
      secondly: `${female}因${obstruction.message}，产程持续受阻${describeLaborEffort(pregnant, stage, phase, stuckNote)}`,
    };
    return ongoing(stuckNote);
  }

  // 1.7.5：产后组织排出。清单空了直接进观察；队首 3 级硬卡（在场、真实分娩）时进度停住，时间、用力疲劳与休息照算
  if (stage === '第三产程' && phase === '供养器官娩出') {
    const head = getAfterbirthHead(profile);
    if (!head) {
      finishAfterbirth(profile);
      profile.notify = { ...notify, firstly: `${female}进入了第三产程·产后观察`, secondly: `${female}的产后组织已全部排出，开始观察产后状态` };
      return next(false);
    }
    if (head.blocked) {
      const stuckNote = settleWastedLaborEffort(profile, rawHours) || earlierNote;
      noticeAfterbirthBlock(profile, female, head.item);
      updateLaborPain(profile, stage, phase, 0, true);
      profile.notify = { ...notify, secondly: `${female}的${describeHardRetention(head.item)}${describeLaborEffort(pregnant, stage, phase, stuckNote)}` };
      return ongoing(stuckNote);
    }
  }

  // 宫缩微弱的停滞只在真实分娩模式出现，改在每小时事件判定（见 settleHourlyLaborStall）。
  // 非真实模式宫压满的快速通道也跟着每小时事件：这次推进跨过整点才会突然加速，几分钟的推进不会一轮跳一个阶段
  const fastTrack = firstSegment && crossedHour && currentPressure >= pressureCap && !realisticLabor
    && getPushFatigue(pregnant) <= REST_RECOVERED_NOTICE;
  // 小胎急产（两种模式都有）：不靠产妇用力，不看也不加用力疲劳
  const rushLead = stage === '第一产程' ? (getPresentingFetus(pregnant) || pickDeepestFetus(getFreeFetuses(pregnant)))
    : stage === '第二产程' && phase !== '间歇期' ? presentingFetus : null;
  const smallRush = !fastTrack && firstSegment && crossedHour && rushLead && currentPressure >= pressureCap * 0.66
    && rollFromTop(1 - (1 - getSmallPrecipitousChance(rushLead)) ** Math.max(1, rushHours));
  if (fastTrack || smallRush) {
    // 急产用掉整段时间，先露胎还在肚里时先结清
    consumedHours = rushHours;
    if (isPushingPhase(stage, phase)) notePushStrain(profile, rushHours, getPushFatigue(pregnant), 0);
    pregnant.laborHours = currentStageHours + rushHours - rawHours;
    if (stage === '第二产程' && phase === '胎体下降') harmProlongedDescent(presentingFetus, rushHours, threshold, pregnant);
    if (fastTrack) pregnant.pushFatigue = roundLaborTally(clampNumber(getPushFatigue(pregnant) + PRECIPITOUS_FATIGUE_COST, 0, PUSH_FATIGUE_MAX, 0));
    if (stage === '第一产程') {
      base.uterinePressure = pressureCap * 0.5;
      base.stage = '第二产程';
      base.days = 0;
      beginLaborPhase(pregnant, '胎体下降', 1);
      // 急产：先露胎来不及适应，小幅受损，少数留下产伤（不指定部位）
      {
        const rushed = getPresentingFetus(pregnant);
        if (rushed) {
          noteLaborComplication(rushed, 'precipitous');
          harmLaborFetus(rushed, LABOR_FETAL_HARM.precipitous, pregnant);
          if (Math.random() < LABOR_FETAL_HARM.precipitousInjuryChance) noteLaborInjury(rushed, 'rushed');
        }
      }
      // 快速进入第二产程只破刚锁定的先露胎囊，不再全体破膜
      applyLaborAmnionWear(profile, female, { forceRupture: true, silent: true });
      updateLaborPain(profile, '第二产程', '胎体下降', 0);
      profile.notify = {
        ...notify,
        firstly: `${female}进入了第二产程`,
        secondly: smallRush ? `${female}的孩子很小，来得又急又猛，宫口一下子开全了` : `${female}宫口开全，产程突然加速`,
      };
      if (smallRush) noteNarrativeEvent(profile, `${female}的孩子很小，产程来得又急又猛，宫口一下子开全了`);
      return done(true);
    }

    if (stage === '第二产程') {
      applyLaborAmnionWear(profile, female, { forceRupture: true, silent: true });
      let father = '未知';
      let gender = '未知';
      let enclosedNote = '';
      const born = removePresentingFetus(profile);
      if (born.length > 0) {
        father = String(born[0]?.fathers || '未知');
        gender = String(born[0]?.gender || '未知');
        enclosedNote = describeEnclosedBirths(born);
        recordDeliveredBulk(profile, born);
        appendChildrenFromFetuses(profile, born, birthOrderOf(pregnant, born));
        updateFetalEnergyDrain(profile);
      }
      const remaining = pregnant.fetuses;
      base.uterinePressure = pressureCap * 0.5;
      if (remaining.length === 0) {
        const organs = enterThirdStage(profile);
        profile.notify = {
          ...notify,
          firstly: `${female}进入了第三产程`,
          secondly: `${female}产程突然加速，生下了${born[0]?.hatchHandoff ? '一枚待孵化的蛋' : father + '的孩子，性别为' + gender}${enclosedNote}，${organs ? `正在排出${organs}` : '没有产后组织要另外排出'}`,
        };
        noteNarrativeEvent(profile, `${female}产程突然加速，一下子生下了${born[0]?.hatchHandoff ? '一枚待孵化的蛋' : '一个孩子（' + gender + '）'}${enclosedNote}${organs ? `，${organs}还没出来` : ''}`);
      } else {
        // 急产省去间歇时间，但仍须在递补后让各排低位重选先露，再锁定下一胎。
        beginLaborPhase(pregnant, '间歇期', pregnant.laborBirthNumber);
        reconcileFetalDescent(profile);
        beginLaborPhase(pregnant, '胎体下降', clampNumber(pregnant.laborBirthNumber, 1, 99, 1) + 1);
        updateLaborPain(profile, '第二产程', '胎体下降', 0);
        profile.notify = {
          ...notify,
          secondly: `${female}产程突然加速，生下了${born[0]?.hatchHandoff ? '一枚待孵化的蛋' : father + '的孩子，性别为' + gender}${enclosedNote}，仍有${remaining.length}胎待产`,
        };
        noteNarrativeEvent(profile, `${female}产程突然加速，一下子生下了${born[0]?.hatchHandoff ? '一枚待孵化的蛋' : '一个孩子（' + gender + '）'}${enclosedNote}${describeStillInside(profile, remaining.length)}`);
      }
      return done(base.stage !== stage);
    }

    if (stage === '第三产程') {
      applyLaborAmnionWear(profile, female, { forceRupture: true, silent: true, scope: 'all' });
      // 快速推进也要检查队首：能排的一路排完，遇上硬卡就停
      if (phase === '供养器官娩出') {
        const { expelled, blocked } = syncAfterbirthNatural(profile);
        if (expelled.length) noteNarrativeEvent(profile, `${female}排出了${describeAfterbirthItems(expelled)}`);
        if (blocked) {
          noticeAfterbirthBlock(profile, female, blocked);
          updateLaborPain(profile, stage, phase, 0, true);
          profile.notify = { ...notify, secondly: `${female}的${describeHardRetention(blocked)}` };
          return done(false);
        }
      }
      return done(applyChildbirthInternal(profile, female, true));
    }
  }

  let effectiveHoursGain = baseEffectiveHours * getLaborProgressMultiplier(profile, stage, phase);
  let effortNote = '';
  const fluidStart = getFluidSegmentStart(profile);
  const effortMode = getLaborEffortMode(stage, phase);
  // 第二产程内膜照实际过去的时数磨；offset 是这一小段从本段的第几小时开始
  const wearDuringBirth = (hours, offset = 0) => applyLaborAmnionWear(profile, female, {
    multiplier: hours * 0.75, window: fluidStart === null ? null : { start: fluidStart + offset, hours },
  });
  // 只算实际花在下降上的时数，提前走完剩下的带进娩出
  const harmDuringDescent = (hours, expected) => {
    if (phase === '胎体下降') harmProlongedDescent(presentingFetus, hours, expected, pregnant);
  };
  const live = effortMode === 'descent'
    ? trackPassageLoad(profile, phase, presentingFetus, currentEffectiveHours, { harm: harmDuringDescent, wear: wearDuringBirth }) : null;
  if (effortMode === 'wasted') effortNote = settleWastedLaborEffort(profile, rawHours);
  else if (effortMode) {
    const effort = simulateLaborEffort(profile, rawHours, libidoMultiplier * getLaborProgressMultiplier(profile, stage, phase), threshold - currentEffectiveHours, effortMode, live);
    effectiveHoursGain = effort.gain;
    effortNote = effort.note;
    consumedHours = effort.usedHours;
    currentStageHours += consumedHours - rawHours;
    pregnant.laborHours = currentStageHours;
    if (live) threshold = live.threshold;
    else harmDuringDescent(consumedHours, threshold);
  }
  effortNote = effortNote || earlierNote;
  currentEffectiveHours += effectiveHoursGain;
  pregnant.effectiveLaborHours = currentEffectiveHours;
  updateLaborPain(profile, stage, phase, currentEffectiveHours / threshold, Boolean(obstruction));

  if (stage === '第一产程') {
    applyLaborAmnionWear(profile, female, { multiplier: rawHours * 0.35, window: fluidStart === null ? null : { start: fluidStart, hours: rawHours } });
  } else if (stage === '第二产程') {
    if (!live) wearDuringBirth(consumedHours);
  } else if (stage === '第三产程') {
    if (fluidStart !== null) settleFluidAtLaborHours(profile, fluidStart + consumedHours);
    applyLaborAmnionWear(profile, female, { forceRupture: true, silent: true, scope: 'all' });
  }
  // 1.7.5 第四阶段：本段剩下的事（换分期、娩出、换先露）都在段末，先把孕液结清到段末
  if (fluidStart !== null) settleFluidAtLaborHours(profile, fluidStart + consumedHours);
  if (pregnant.effectiveLaborHours <= threshold) {
    if (stage === '第二产程' && presentingFetus) {
      const firstFetus = presentingFetus;
      const fetalAngle = Number.isFinite(Number(firstFetus?.tendencyAngle)) ? wrapAngle(firstFetus.tendencyAngle) : 0;
      const positionDifficulty = calculatePositionDifficulty(fetalAngle, firstFetus);
      const fetalWeight = getCanalLoad(profile, firstFetus);
      notify.secondly = phase === '间歇期'
        ? `${female}正在第${pregnant.laborBirthNumber}胎娩出后的间歇期${describeLaborEffort(pregnant, stage, phase, effortNote)}`
        : `${female}正处于第${pregnant.laborBirthNumber}胎的${phase}，胚位${fetalAngle.toFixed(1)}°，难度${positionDifficulty.toFixed(2)}，胎重${fetalWeight.toFixed(2)}，进度${pregnant.effectiveLaborHours.toFixed(2)}/${threshold.toFixed(2)}小时${describeLaborEffort(pregnant, stage, phase, effortNote)}`;
    } else {
      if (stage === '第一产程') {
        notify.secondly = `${female}正处于第一产程的${phase}${describeLaborEffort(pregnant, stage, phase, effortNote)}`;
      } else {
        notify.secondly = phase === '产后观察'
          ? `${female}已进入产后观察，疼痛与出血状况正在监测`
          : `${female}正在排出${getAfterbirthLabel(getAfterbirthHead(profile)?.item.type)}（还剩${getPendingAfterbirth(profile).length}件产后组织），进度${pregnant.effectiveLaborHours.toFixed(2)}/${threshold.toFixed(2)}小时${describeLaborEffort(pregnant, stage, phase, effortNote)}`;
      }
    }
    profile.notify = notify;
    return ongoing(effortNote);
  }

  if (stage === '第一产程') {
    if (phase === '潜伏期') {
      beginLaborPhase(pregnant, '活跃期', 0);
      updateLaborPain(profile, stage, '活跃期', 0);
      profile.notify = { ...notify, firstly: `${female}进入了第一产程·活跃期`, secondly: `${female}的规律宫缩明显加强` };
      return next(false);
    }
    if (phase === '活跃期') {
      beginLaborPhase(pregnant, '过渡期', 0);
      updateLaborPain(profile, stage, '过渡期', 0);
      profile.notify = { ...notify, firstly: `${female}进入了第一产程·过渡期`, secondly: `${female}的分娩疼痛与压迫感进一步攀升` };
      return next(false);
    }
    base.stage = '第二产程';
    base.days = 0;
    beginLaborPhase(pregnant, '胎体下降', 1);
    updateLaborPain(profile, '第二产程', '胎体下降', 0);
    profile.notify = { ...notify, firstly: `${female}进入了第二产程·第1胎体下降`, secondly: `${female}开始推动胎儿下降` };
    return next(true);
  }

  if (stage === '第二产程') {
    if (phase === '胎体下降') {
      beginLaborPhase(pregnant, '胎体娩出', pregnant.laborBirthNumber);
      updateLaborPain(profile, stage, '胎体娩出', 0);
      profile.notify = {
        ...notify,
        firstly: `${female}进入了第二产程·第${pregnant.laborBirthNumber}胎体娩出`,
        secondly: `${female}的第${pregnant.laborBirthNumber}胎开始娩出`,
      };
      return next(false);
    }
    if (phase === '间歇期') {
      const nextIndex = clampNumber(pregnant.laborBirthNumber, 1, 99, 1) + 1;
      beginLaborPhase(pregnant, '胎体下降', nextIndex);
      updateLaborPain(profile, stage, '胎体下降', 0);
      profile.notify = {
        ...notify,
        firstly: `${female}进入了第二产程·第${nextIndex}胎体下降`,
        secondly: `${female}开始推动下一胎下降`,
      };
      return next(false);
    }
    // 胎体娩出走完：先露部已出（3），再做胎体完成检查；没受阻就在同一次结算完成出生
    const crowning = getPresentingFetus(pregnant);
    if (crowning) crowning.descentStage = DESCENT_CROWNED_OUT;
    if (crowning && (isShoulderDystocia(profile, crowning) || rollHeavyShoulderDystocia(profile, crowning))) {
      crowning.shoulderDystocia = true;
      pregnant.effectiveLaborHours = threshold;
      updateLaborPain(profile, stage, phase, 1, true);
      profile.notify = {
        ...notify,
        firstly: `${female}发生难产警示：胎头已出但肩部卡住（肩难产），${OBSTRUCTION_ADVICE.shoulder_dystocia}或使用 bsChildbirth 进行手术产`,
        secondly: `${female}的第${pregnant.laborBirthNumber}胎胎头已经娩出，但肩部卡住，无法自然完成分娩`,
      };
      noteObstructionEvent(profile, female, { type: 'shoulder_dystocia' });
      return done(false);
    }
    if (deliverPresentingFetus(profile, female, notify, { cueBirth: true })) return next(base.stage !== stage);
    enterThirdStage(profile);
    return next(true);
  }

  if (stage === '第三产程') {
    if (phase === '供养器官娩出') {
      // 1.7.5：只排队首这一件，出列后当件有效时数归零，剩下的时间续算下一件（实际产程时数与疲劳连续累积）
      const head = getAfterbirthHead(profile);
      const label = getAfterbirthLabel(head?.item.type);
      if (head) expelAfterbirthItems(profile, [head.item]);
      pregnant.effectiveLaborHours = 0;
      noteNarrativeEvent(profile, `${female}排出了${label}`);
      const following = getPendingAfterbirth(profile)[0];
      if (following) {
        updateLaborPain(profile, stage, phase, 0);
        profile.notify = { ...notify, secondly: `${female}排出了${label}，接着要排出${getAfterbirthLabel(following.type)}` };
        return next(false);
      }
      finishAfterbirth(profile);
      profile.notify = {
        ...notify,
        firstly: `${female}进入了第三产程·产后观察`,
        secondly: `${female}排出了${label}，产后组织已全部排出，开始观察产后状态`,
      };
      return next(false);
    }
    return done(applyChildbirthInternal(profile, female, true));
  }

  return done(false);
}

function applyEmergencyContraception(chatState, args) {
  const female = String(args?.female || '').trim();
  const character = chatState.characters?.[female];
  const skip = (message) => ({ applied: false, message: `bsAbortion emergency skipped: ${message}` });
  if (!character) return skip('未知角色。');
  if (args.force || args.fetusIndex !== undefined) return skip('事后避孕不可 force 或指定 fetusIndex。');
  const profile = character.profile;
  const stage = profile.base?.stage;
  if (isTruePregnancyStage(stage) || stage === WOMB_RETURN_STAGE) return skip('已着床妊娠不适用事后避孕。');
  if (profile.immune?.miscarriage) return skip('受既有保护限制，不自动绕过。');
  const fetuses = profile.pregnant?.fetuses || [];
  const contacts = profile.base?.spermContacts || [];
  const now = Number(chatState.minutesPassed) || 0;
  // 沉睡胚胎（1.6.4）：跟一般胚胎同一个窗口，受精后还没过原本的着床天数就有机会清掉；过了就清不掉
  const dormant = getDormantEmbryos(profile.base);
  const targets = contacts.filter((x) => !x.blocked && (x.value > 0 || fetuses.some((f) => f.contactIds?.includes(x.id))
    || dormant.some((item) => item.fetus?.contactIds?.includes(x.id))));
  const unknownResidue = (profile.base?.sperms || []).some((s) => Number(s.value) > contacts.filter((x) => x.male === s.male).reduce((sum, x) => sum + x.value, 0) + 0.000001);
  if (unknownResidue || fetuses.some((x) => !x.contactIds?.length || x.contactIds.some((id) => !contacts.some((contact) => contact.id === id))) || targets.some((x) => !Number.isFinite(x.minutesPassed) || x.minutesPassed > now)) return skip('旧接触缺少时间或来源，无法结算；请补接触来源时间。');
  if (!targets.length) return skip('无既有可处理接触，不建立长期保护。');
  if (fetuses.some((x) => x.contactIds?.length > 1 && !x.contactEmbryos?.length)) return skip('融合胚胎缺少构成来源，无法安全分离旧资料。');
  const next = cloneValue(character);
  const drug = args?.drug || findMostReliableDrug(getActiveDrugCatalog(), 'emergency');
  if (!drug) return skip('药物名录里没有事后避孕药，这个世界没有这种手段。');
  const reliability = getDrugReliability(drug);
  const windowMinutes = getImplantationDays(profile) * 1440;
  const outcomes = targets.map((x) => {
    const probability = reliability * Math.max(0, 1 - (now - x.minutesPassed) / windowMinutes);
    return { contactId: x.id, probability, success: Math.random() < probability };
  });
  const succeeded = new Set(outcomes.filter((x) => x.success).map((x) => x.contactId));
  for (const contact of next.profile.base.spermContacts) if (succeeded.has(contact.id)) contact.blocked = true;
  const pregnant = next.profile.pregnant;
  const remaining = [];
  for (const fetus of next.profile.pregnant.fetuses) {
    if (fetus.contactIds.every((id) => succeeded.has(id))) continue;
    if (fetus.contactEmbryos && fetus.contactIds.some((id) => succeeded.has(id))) {
      const survivors = fetus.contactEmbryos.filter((part) => !part.contactIds.every((id) => succeeded.has(id)));
      if (survivors.length === 1) remaining.push({ ...survivors[0], embryoId: fetus.embryoId });
      else remaining.push(fetus);
    } else remaining.push(fetus);
  }
  pregnant.fetuses = remaining;
  pregnant.fetusesCount = pregnant.fetuses.length;
  if (!pregnant.fetuses.length) next.profile.base.fertilizationDays = 0;
  const keptDormant = getDormantEmbryos(next.profile.base)
    .filter((item) => !(item.fetus?.contactIds?.length && item.fetus.contactIds.every((id) => succeeded.has(id))));
  if (keptDormant.length) next.profile.base.dormantEmbryos = keptDormant;
  else delete next.profile.base.dormantEmbryos;
  next.profile.lastEmergencyResult = { minutesPassed: now, windowMinutes, outcomes };
  chatState.characters[female] = next;
  return { applied: true, message: `事后避孕尝试已结算：${outcomes.filter((x) => x.success).length}/${outcomes.length} 次接触成功。可见残留不清除，无未来保护；下轮承接，系统结果不等于角色知情。` };
}

function applyAbortion(chatState, args) {
  if (args?.purpose === 'emergency') return applyEmergencyContraception(chatState, { female: args.female });
  if (args?.purpose !== undefined && !['termination', 'miscarriage'].includes(args.purpose)) return { applied: false, message: 'bsAbortion purpose 无效。' };
  const female = String(args?.female || '').trim();
  const force = Boolean(args?.force);
  const fetusIndex = args?.fetusIndex;
  const character = chatState.characters?.[female];
  if (!female || !character) {
    return { applied: false, message: `bsAbortion skipped: unknown character ${female || '(empty)'}.` };
  }

  const next = cloneValue(character);
  const profile = next.profile || {};
  const base = profile.base || {};
  const pregnant = profile.pregnant || {};
  const notify = profile.notify || {};
  const experience = profile.experience || {};
  const immune = profile.immune || {};
  const stage = String(base.stage || '');
  let fetuses = Array.isArray(pregnant.fetuses) ? pregnant.fetuses.map((item) => ({ ...item })) : [];
  const hasConceptionState = fetuses.length > 0 || clampNumber(base.fertilizationDays, 0, 9999, 0) > 0 || isPregnancyStage(stage);

  if (!hasConceptionState) {
    return { applied: false, message: `bsAbortion skipped for ${female}: no conception state.` };
  }

  if (stage === '延产期') {
    return { applied: false, message: `bsAbortion skipped for ${female}: 延产期间不能终止妊娠，需先调用 bsExtendPregnancy（action=induce）引产进入产兆前驱。` };
  }

  // 假孕期没有胎儿：结束假孕请走 bsSetMenstrualPhases，不该记进流产经验
  if (stage === '假孕期' && fetuses.length === 0) {
    return { applied: false, message: `bsAbortion skipped for ${female}: 假孕期无胎儿，请用 bsReproductiveIntervention effect=phase、stage=月经期 结束假孕。` };
  }

  if (immune.miscarriage && !force) {
    profile.notify = {
      ...notify,
      secondly: `${female}的胚胎受到保护，流产无效，胚胎依旧留着`,
    };
    next.profile = profile;
    chatState.characters[female] = next;
    return { applied: false, message: `bsAbortion skipped for ${female}: miscarriage immune.` };
  }

  // fetusIndex 是模型在 prompt 里看到的可见列表下标；未揭晓的异期胎不在那份列表里，
  // 直接拿去索引完整阵列会减错胎，甚至拿掉角色还不知道存在的那一胎
  const targetFetus = fetusIndex === undefined ? null : resolveVisibleFetus(fetuses, fetusIndex);
  if (fetusIndex !== undefined && !targetFetus) {
    return { applied: false, message: `bsAbortion skipped for ${female}: invalid fetusIndex.` };
  }

  if (targetFetus) {
    const removedFetus = targetFetus;
    // 宿主没了，还套在它体内的那一胎也活不下来
    fetuses = dropFetusesWithEnclosed(fetuses, [targetFetus]);
    pregnant.fetuses = fetuses;
    pregnant.fetusesCount = fetuses.length;
    profile.pregnant = pregnant;
    updateFetalEnergyDrain(profile);
    if (fetuses.length > 0) applyPregnancyPhysiology(profile, next.runtime || {});
    if (fetuses.length > 0) {
      const gender = String(getDisclosedFetusSex(removedFetus) || '未知');
      const race = String(removedFetus?.race || '未知');
      profile.notify = {
        ...notify,
        secondly: `${female}的第${fetusIndex + 1}胎（${gender}，${race}）消失了`,
      };
      next.profile = profile;
      chatState.characters[female] = next;
      return { applied: true, message: `bsAbortion reduced fetus count for ${female}.` };
    }
  }

  // 回归期中断＝没能成为胎儿，但她不会被吐回来：这一路走的是「消化吸收」，
  // 回归者就此并入承载者，角色维持冻结、不恢复原状。
  // 胎内回归本来就分两种玩法——重生与消化，中断这条正是后者。
  const digestedReturner = stage === WOMB_RETURN_STAGE
    ? String(pregnant.wombReturn?.returner || '').trim()
    : '';

  const lossField = args.purpose === 'miscarriage' ? 'miscarriageExperience' : 'abortionExperience';
  if (stage === '胚前期') {
    endEmbryonicPregnancyAsMenses(profile, next.runtime || {});
    experience[lossField] = clampNumber(experience[lossField], 0, 999, 0) + 1;
    profile.experience = experience;
    profile.notify = {
      ...notify,
      firstly: `${female}进入了月经期`,
      secondly: `${female}流产了：胚胎随出血流掉，像一次晚来、量多一些的月经`,
    };
    next.profile = profile;
    chatState.characters[female] = syncCharacterStageFromProfile(next);
    return { applied: true, message: `bsAbortion applied to ${female}.` };
  }

  const recoveryDays = settlePostpartumRecoveryDays(profile, { miscarriage: true });
  if (PREGNANCY_STAGES.includes(stage)) markPregnancyLossLactation(profile);
  clearPregnancyState(profile);
  restorePregnancyPhysiology(profile, next.runtime || {});

  if (stage === WOMB_RETURN_STAGE) {
    base.stage = '卵泡期';
    base.days = 0;
    profile.notify = {
      ...notify,
      firstly: `${female}进入了卵泡期`,
      secondly: digestedReturner
        ? `${digestedReturner}在${female}体内被消化吸收，成了她的一部分`
        : `${female}体内的回归者被消化吸收了`,
    };
  } else if (MENSTRUAL_STAGES.includes(stage)) {
    base.stage = '卵泡期';
    base.days = 0;
    profile.notify = {
      ...notify,
      firstly: `${female}进入了卵泡期`,
      secondly: `${female}避孕成功`,
    };
  } else {
    assignPostpartumRecoveryDays(profile, recoveryDays);
    base.stage = '产后恢复';
    base.days = 0;
    experience[lossField] = clampNumber(experience[lossField], 0, 999, 0) + 1;
    profile.experience = experience;
    profile.notify = {
      ...notify,
      firstly: `${female}进入了产后恢复`,
      secondly: `${female}流产了`,
    };
  }

  next.profile = profile;
  chatState.characters[female] = syncCharacterStageFromProfile(next);
  return { applied: true, message: `bsAbortion applied to ${female}.` };
}

/**
 * 植入外源胚胎：代孕、胚胎移植、虫母注卵、寄生产卵。
 *
 * 与自然受精的差别在于胚胎的遗传来源与承载者分离。工具只把受精卵加入
 * 共用 fertilizationDays 窗口，不直接完成着床；遗传资料由 race/fatherRace 描述，
 * provider 只记录母源归属。单一母源出生后自动转交，多母源嵌合体留在孕母名下。
 */
function applyImplantEmbryo(chatState, args) {
  if (String(chatState.characters?.[String(args?.female || '').trim()]?.profile?.base?.stage || '') === WOMB_RETURN_STAGE) {
    return { applied: false, message: 'bsImplantEmbryo skipped: 回归期中不能植入其他胚胎。' };
  }
  const female = String(args?.female || '').trim();
  const character = chatState.characters?.[female];
  if (!female || !character) {
    return { applied: false, message: `bsImplantEmbryo skipped: unknown character ${female || '(empty)'}.` };
  }
  const provider = String(args?.provider || '').trim();
  if (!provider) {
    return { applied: false, message: `bsImplantEmbryo skipped for ${female}: provider is required.` };
  }
  // 植入胎儿体内时可以是承载者自己的胚胎（炉蚜把自己的受精卵嵌进代孕胎儿）
  const nestsInFetus = args?.hostFetusIndex !== undefined && args?.hostFetusIndex !== null;
  // 省略才是一般代孕；给了却不是有效序号（空字串、文字、同一批里已消失的那一胎）就拒绝，不猜成第一胎、也不降级
  if (nestsInFetus && !(Number.isInteger(args.hostFetusIndex) && args.hostFetusIndex >= 0)) {
    return { applied: false, message: `bsImplantEmbryo skipped for ${female}: invalid hostFetusIndex.` };
  }
  // 契约型（1.6.5）也可以是她自己的卵：契约主的种让她的卵受精，睡到她转化完成
  if (provider === female && !nestsInFetus && args?.wakeOnTransform !== true) {
    return { applied: false, message: `bsImplantEmbryo skipped for ${female}: provider must differ from the carrier; use natural conception instead.` };
  }

  const next = cloneValue(character);
  const profile = next.profile || {};
  const base = profile.base || {};
  const pregnant = profile.pregnant || {};
  const notify = profile.notify || {};
  const currentStage = String(base.stage || '');
  const existingFetuses = Array.isArray(pregnant.fetuses) ? pregnant.fetuses : [];
  // 寄生植入的潜伏（1.6.4）：胚体先睡，任何阶段都能种，醒来时才看能不能着床
  const sleepDays = args?.sleepDays === undefined || args?.sleepDays === null ? 0 : Number(args.sleepDays);
  // 契约型（1.6.5）：她正在衍生转化，胚体睡到转化完成那一刻才着床
  const wakeOnTransform = args?.wakeOnTransform === true;
  if (wakeOnTransform) {
    if (sleepDays) return { applied: false, message: `bsImplantEmbryo skipped for ${female}: wakeOnTransform 与 sleepDays 二择一。` };
    if (nestsInFetus) return { applied: false, message: `bsImplantEmbryo skipped for ${female}: wakeOnTransform cannot be combined with hostFetusIndex.` };
    const transforming = character.profile?.base?.transforming;
    if (!transforming || transforming.kind === 'body' || !Number.isFinite(Number(transforming.untilMinutes))) {
      return { applied: false, message: `bsImplantEmbryo skipped for ${female}: wakeOnTransform 要她正在衍生转化；同一轮先用 bsPhysiology action=derived（给 hours）让她开始转化，再植入。` };
    }
    if (!(normalizeReproductiveSettings(chatState.reproductiveSettings).diapauseRate > 0)) {
      return { applied: false, message: `bsImplantEmbryo skipped for ${female}: 这个世界关掉了滞育，不能让胚体等到转化完成。` };
    }
  }
  if (sleepDays) {
    if (!(sleepDays >= 1 && sleepDays <= DIAPAUSE_IMPLANT_MAX_DAYS)) {
      return { applied: false, message: `bsImplantEmbryo skipped for ${female}: sleepDays must be 1–${DIAPAUSE_IMPLANT_MAX_DAYS}.` };
    }
    if (nestsInFetus) {
      return { applied: false, message: `bsImplantEmbryo skipped for ${female}: sleepDays cannot be combined with hostFetusIndex.` };
    }
    if (!(normalizeReproductiveSettings(chatState.reproductiveSettings).diapauseRate > 0)) {
      return { applied: false, message: `bsImplantEmbryo skipped for ${female}: 这个世界关掉了滞育，不能让胚体潜伏。` };
    }
  }
  const isAdditionalSurrogacy = !sleepDays && !wakeOnTransform && isPregnancyStage(currentStage);
  if (isAdditionalSurrogacy) {
    if (!isFirstTrimesterStage(currentStage) || getImplantedFetuses(profile).length === 0) {
      return { applied: false, message: `bsImplantEmbryo skipped for ${female}: additional implantation is only available during early pregnancy.` };
    }
    const windowDays = getSuperfetationWindowDays(profile);
    const conceivedAtDays = clampNumber(pregnant.effectivePregnantDays, 0, 9999, 0);
    if (windowDays <= 0 || conceivedAtDays >= windowDays) {
      return { applied: false, message: `bsImplantEmbryo skipped for ${female}: the superfetation window has closed.` };
    }
  }
  // 植入胎儿体内：走孕中孕的标记，但不受自然孕中孕的三道门槛（8–12 周、宿主胎重、精液量）限制
  let nestedHost = null;
  if (nestsInFetus) {
    if (!isAdditionalSurrogacy) {
      return { applied: false, message: `bsImplantEmbryo skipped for ${female}: hostFetusIndex needs an existing early pregnancy.` };
    }
    nestedHost = resolveVisibleFetus(existingFetuses, args.hostFetusIndex);
    if (!nestedHost || !isImplantedFetus(nestedHost)) {
      return { applied: false, message: `bsImplantEmbryo skipped for ${female}: invalid hostFetusIndex.` };
    }
    if (!canHostNestedPregnancy(nestedHost)) {
      return { applied: false, message: `bsImplantEmbryo skipped for ${female}: ${String(nestedHost.embryoType || '胎生')} 的胎儿不能当孕中孕宿主。` };
    }
  }
  // 承载者自己的胚胎没有要转交的归属方
  const owner = provider === female ? null : provider;

  const count = Math.max(1, Math.min(50, Math.floor(Number(args?.count) || 1)));
  const fathers = String(args?.fathers || '').trim() || '未知';
  // provider 只负责归属；遗传资料来自 race/fatherRace 描述符。
  // race 未提供时，已注册 provider 的状态仅作为兼容性预设，不依赖 provider 名称一定可解析。
  const providerCharacter = chatState.characters?.[provider];
  const explicitRace = String(args?.race || '').trim();
  const providerRace = String(providerCharacter?.profile?.base?.race || '').trim();
  const geneticDescriptor = explicitRace
    ? parseRaceDescriptor(explicitRace)
    : {
      race: parseRaceDescriptor(providerRace || base.race || '人类').race || '人类',
      // 她自己的卵：衍生本来就走母系（承载者），不再占父系槽
      derivedType: owner && providerCharacter?.profile?.base?.derivedType
        ? String(providerCharacter.profile.base.derivedType)
        : null,
    };
  const geneticRace = geneticDescriptor.race || '人类';
  const fatherRaceText = String(args?.fatherRace || '').trim();
  const fatherDescriptor = parseRaceDescriptor(fatherRaceText || geneticRace);
  const geneticProfile = { base: { race: geneticRace, ...getBloodlineInfo(geneticRace,
    geneticDescriptor.bloodline ?? (providerRace === geneticRace ? providerCharacter?.profile?.base?.bloodline : null),
    geneticDescriptor.bloodline ? 'explicit' : providerCharacter?.profile?.base?.bloodlineSource),
    // 卵源这一轮的卵子品质（1.5.3）：没注册的卵源照一般
    ...eggQualityOf(providerCharacter) } };
  const spermSeed = {
    male: fathers,
    race: fatherDescriptor.race || geneticRace,
    ...getBloodlineInfo(fatherDescriptor.race || geneticRace, fatherDescriptor.bloodline
      ?? chatState.characters?.[fathers]?.profile?.base?.bloodline,
      fatherDescriptor.bloodline ? 'explicit' : chatState.characters?.[fathers]?.profile?.base?.bloodlineSource),
    // 所有外部遗传衍生类型都占父系槽：fatherRace 明示者优先，否则退回卵源 race。
    derivedType: fatherDescriptor.derivedType || geneticDescriptor.derivedType || null,
  };

  if (sleepDays || wakeOnTransform) {
    const room = DIAPAUSE_MAX_SLEEPING - getDormantEmbryos(base).length;
    if (room <= 0) {
      return { applied: false, message: `bsImplantEmbryo skipped for ${female}: 体内已有 ${DIAPAUSE_MAX_SLEEPING} 个沉睡的胚胎，满了。` };
    }
    const now = Math.max(0, Number(chatState.minutesPassed) || 0);
    const planted = Math.min(count, room);
    const added = [];
    for (let index = 0; index < planted; index += 1) {
      const fetus = createSimpleFetus(profile, spermSeed, currentStage, {
        geneticProfile, provider: owner, fatherTalents: getParentTalents(chatState, fathers),
        crossSpecies: Boolean((owner ? providerCharacter : character)?.profile?.immune?.crossSpecies),
      });
      fetus.fatherClues = captureFatherClues(profile, now);
      added.push(wakeOnTransform
        ? { mode: 'contract', conceivedMinute: now, wakeMinute: Math.ceil(Number(base.transforming.untilMinutes)), reason: 'transform',
          transformTo: base.transforming.to || null, sireRace: getBaseRaceName(spermSeed.race || ''), father: fathers, provider, spermAmount: 0, fetus }
        : { mode: 'implant', conceivedMinute: now, wakeMinute: Math.round(now + sleepDays * 1440), reason: 'implant',
          sireRace: getBaseRaceName(spermSeed.race || ''), father: fathers, provider, spermAmount: 0, fetus });
    }
    base.dormantEmbryos = [...getDormantEmbryos(base), ...added];
    profile.base = base;
    const target = wakeOnTransform ? (base.transforming.to || '无衍生') : '';
    const hoursLeft = wakeOnTransform ? Math.max(0, Math.ceil((Number(base.transforming.untilMinutes) - now) / 60)) : 0;
    profile.notify = { ...notify, secondly: wakeOnTransform
      ? `${female}体内被种下了${planted}个沉睡的胚体（来自${provider}），等她转化成${target}（约 ${hoursLeft} 小时后）那一刻才着床（契约滞育，系统结算，不代表角色知情）`
      : `${female}体内被植入了${planted}个潜伏的胚体（来自${provider}），约 ${Math.round(sleepDays)} 天后才着床（滞育，系统结算，不代表角色知情）` };
    next.profile = profile;
    chatState.characters[female] = syncCharacterStageFromProfile(next);
    const skipped = planted < count ? `; ${count - planted} skipped (sleeping limit ${DIAPAUSE_MAX_SLEEPING})` : '';
    return { applied: true, message: wakeOnTransform
      ? `bsImplantEmbryo applied to ${female}: ${planted} dormant embryo(s) from ${provider}, waking when she finishes turning into ${target} (about ${hoursLeft} hour(s))${skipped}. 醒来时胚胎照她转化后的衍生对位，不会血脉排斥。`
      : `bsImplantEmbryo applied to ${female}: ${planted} dormant embryo(s) from ${provider}, waking in ${Math.round(sleepDays)} day(s)${skipped}.` };
  }
  const hadPendingImplantation = existingFetuses.some((fetus) => !isImplantedFetus(fetus));
  ensureEmbryoMetadata(pregnant);
  for (let index = 0; index < count; index += 1) {
    const fetus = createSimpleFetus(profile, spermSeed, currentStage, {
      geneticProfile,
      provider: owner,
      fatherTalents: getParentTalents(chatState, fathers),
      // 万族相容属于遗传母方：已注册的 provider 看她自己的，承载者自己的胚胎看承载者
      crossSpecies: Boolean((owner ? providerCharacter : character)?.profile?.immune?.crossSpecies),
    });
    fetus.fatherClues = captureFatherClues(profile, Math.max(0, Number(chatState.minutesPassed) || 0));
    if (nestedHost) markNestedFetus(profile, fetus, nestedHost);
    else if (isAdditionalSurrogacy) markSuperfetationFetus(profile, fetus);
    existingFetuses.push(fetus);
  }
  pregnant.fetuses = existingFetuses;
  ensureEmbryoMetadata(pregnant);
  pregnant.fetusesCount = existingFetuses.length;
  if ((!isAdditionalSurrogacy && existingFetuses.length === count) || (isAdditionalSurrogacy && !hadPendingImplantation)) {
    base.fertilizationDays = 0;
  }

  profile.base = base;
  profile.pregnant = pregnant;
  updateFetalEnergyDrain(profile);
  profile.notify = {
    ...notify,
    secondly: nestedHost
      ? `${female}腹中第${args.hostFetusIndex + 1}胎体内被植入了${count}个胚胎，正等待共同著床窗口`
      : isAdditionalSurrogacy
      ? `${female}在${currentStage}追加了${count}个来自${provider}的代孕异期胚胎，正等待共同著床窗口`
      : `${female}加入了${count}个来自${provider}的受精卵，正等待共同著床窗口`,
  };
  if (!isAdditionalSurrogacy) setVisualCue(profile, 'surrogacy');

  next.profile = profile;
  chatState.characters[female] = syncCharacterStageFromProfile(next);
  return { applied: true, message: nestedHost
    ? `bsImplantEmbryo applied to ${female}: ${count} pre-implantation embryo(s) from ${provider} nested inside fetus ${args.hostFetusIndex}.`
    : `bsImplantEmbryo applied to ${female}: ${count} pre-implantation embryo(s) from ${provider}.` };
}
/** 破水只允许在已进入产兆前驱后作为转入正式产程的受控事件。 */
const RUPTURE_ALLOWED_PRELABOR_STAGES = Object.freeze(['产兆前驱']);
/** 产兆前驱中破水所需的宫压门槛。 */
const RUPTURE_PRESSURE_RATIO = 0.66;

/**
 * 破水。
 *
 * 设定上产程前 amnionDurability 恒 ≥ 1（任何磨损只让羊膜变薄），
 * 所以模型经常写出系统层面不可能发生的破水叙事，两边就此脱节。
 * 这里给出唯一一条受控入口：条件足够才破，并直接推进第一产程；
 * 条件不足则明确拒绝，让模型知道该改写叙事而不是继续假设已破水。
 */
/**
 * 破水：只在产兆前驱（宫压达上限 66%）与第一、第二产程开放，破指定胎儿的胎囊（同卵共囊一起破）。
 * 设定上产程前羊膜恒 ≥ 1，模型却常自行写出破水；这里是唯一受控的入口，条件不足就明确拒绝。
 * 孕中孕内胎的胎囊在宿主体内：破了是宿主在宫内把它生出来，不算母亲破水、不需宫压门槛、不发动产程。
 * 回传 { applied, message, summary }；成功时已改写 profile。
 */
function ruptureFetalSac(profile, female, target) {
  const base = profile.base || {};
  const pregnant = profile.pregnant || {};
  const notify = profile.notify || {};
  const fetuses = Array.isArray(pregnant.fetuses) ? pregnant.fetuses : [];
  const stage = String(base.stage || '');
  const inPrelabor = RUPTURE_ALLOWED_PRELABOR_STAGES.includes(stage);
  const inLabor = ['第一产程', '第二产程'].includes(stage);
  const reject = (reason) => ({ applied: false, message: `bsAssistFetalPosition skipped for ${female}: ${reason}` });
  if (!inPrelabor && !inLabor) return reject(`stage ${stage || '(none)'} cannot rupture; do not narrate rupture yet.`);
  if (isSealedNestedFetus(target, fetuses)) {
    return reject(`this fetus is sealed inside a ${String(getEnclosingHost(target, fetuses)?.embryoType || '胎转卵生')} host's shell or egg membrane; its membrane cannot break on its own, and it will be born together with the host.`);
  }
  if (isHatchedInUtero(pregnant, target)) {
    return reject('this 卵胎生 fetus already hatched inside the uterus (its shell and membrane broke together in late pregnancy); there is no membrane left to break, and her water does not break for it.');
  }
  const sac = getSacOfFetus(pregnant, target);
  if (!sac) return reject('that fetus is not implanted and has no sac yet.');
  if (getSacDurability(sac) <= 0) return reject('already ruptured.');

  if (getEnclosingHost(target, fetuses)) {
    setSacDurability(sac, 0);
    cueRupture(profile, [sac]);
    releaseRupturedNestedFetuses(pregnant);
    return { applied: true, summary: `${female}腹中那一胎体内的胎膜破了，里面的孩子脱离出来，成为独立的一胎` };
  }
  if (inPrelabor) {
    const pressureCap = getUterinePressureCap(profile);
    if (clampNumber(base.uterinePressure, 0, pressureCap, 0) < pressureCap * RUPTURE_PRESSURE_RATIO) {
      return reject('uterine pressure too low to rupture; do not narrate rupture yet.');
    }
  }
  const before = [getSacDurability(sac)];
  setSacDurability(sac, 0);
  cueRupture(profile, [sac], applyRuptureGush(profile, [sac], before));
  if (!inPrelabor) return { applied: true, summary: `${female}破水了` };
  base.stage = '第一产程';
  base.days = 0;
  beginLaborPhase(pregnant, '潜伏期', 0);
  updateLaborPain(profile, '第一产程', '潜伏期', 0);
  clearProdromalState(pregnant);
  profile.notify = { ...notify, firstly: `${female}进入了第一产程` };
  return { applied: true, summary: `${female}破水了，分娩正式开始` };
}

function applyChildbirth(chatState, args) {
  const female = String(args?.female || '').trim();
  const character = chatState.characters?.[female];
  if (!female || !character) {
    return { applied: false, message: `bsChildbirth skipped: unknown character ${female || '(empty)'}.` };
  }

  const next = cloneValue(character);
  const profile = next.profile || {};
  // 1.7.5：第三产程胎儿都生完了，bsChildbirth 只处理产后组织（surgical 处置、natural 同步自然排出）
  if (String(profile?.base?.stage || '') === '第三产程' && getImplantedFetuses(profile).length === 0) {
    if (profile.pregnant?.laborPhase === '产后观察') return { applied: false, message: `bsChildbirth skipped for ${female}: already in postpartum observation; nothing left to deliver or treat.` };
    const outcome = args?.mode === 'natural' ? syncAfterbirthByStory(profile, female) : treatAfterbirthSurgically(profile, female);
    if (!outcome.applied) return { applied: false, message: `bsChildbirth skipped for ${female}: ${outcome.reason}` };
    next.profile = profile;
    chatState.characters[female] = syncCharacterStageFromProfile(next);
    return { applied: true, message: `bsChildbirth ${args?.mode === 'natural' ? 'natural afterbirth sync' : 'afterbirth treatment'} applied to ${female}.` };
  }
  if (getImplantedFetuses(profile).length === 0) {
    return { applied: false, message: `bsChildbirth skipped for ${female}: no fetuses.` };
  }
  const childbirthStage = String(profile?.base?.stage || '');
  if (childbirthStage === '延产期') {
    return { applied: false, message: `bsChildbirth skipped for ${female}: 延产期间不能手术分娩，需先调用 bsExtendPregnancy（action=induce）引产进入产兆前驱。` };
  }
  const childbirthAllowedStages = ['胚前期', '孕早期', '孕中期', '孕晚期', '临产期', '逾期', '产兆前驱', '第一产程', '第二产程', '第三产程'];
  if (!childbirthAllowedStages.includes(childbirthStage)) {
    return { applied: false, message: `bsChildbirth skipped for ${female}: stage ${childbirthStage || '(none)'} 不允许手术分娩（需已着床进入妊娠阶段）。` };
  }
  // 剧情抢在第二产程前写出自然分娩时，没有别的工具能如实记录；胚前、孕早、中期的娩出是流产，不算分娩
  const natural = args?.mode === 'natural';
  if (natural && ['胚前期', '孕早期', '孕中期'].includes(childbirthStage)) {
    return { applied: false, message: `bsChildbirth skipped for ${female}: ${childbirthStage}不能自然分娩；胎儿娩出属于流产。` };
  }
  const blocking = natural && getCervixBlockingOrgan(profile.pregnant);
  if (blocking) {
    const reason = blocking.kind === 'amorphous' ? '共生核扎根堵住宫颈口' : '胎盘完全前置';
    return { applied: false, message: `bsChildbirth skipped for ${female}: ${reason}，无法自然分娩，需手术产（mode=surgical）。` };
  }

  profile.__runtimeRef = next.runtime || {};
  applyChildbirthInternal(profile, female, natural);
  delete profile.__runtimeRef;
  next.profile = profile;
  chatState.characters[female] = syncCharacterStageFromProfile(next);
  transferProviderChildren(chatState);
  return { applied: true, message: `bsChildbirth applied to ${female}.` };
}

// ── 产兆前驱的时间位移 ──────────────────────────────────
/**
 * 把产兆前驱剩余时间加减 deltaHours（托高 +T/2、促降 -T/2），领头胎儿的位置随之推导。
 * 真实产程：分娩只能延后、不能取消，累计延后上限为初始时长的 100%。
 * 非真实产程：累计延后满一个初始时长就退回对应的妊娠阶段。剩余时间归零即进入第一产程。
 * 回传 { outcome: 'first_stage' | 'regressed' | 'shifted' | 'capped', deltaHours, remainingHours }。
 */
function shiftProdromalTime(profile, female, deltaHours) {
  const base = profile.base || {};
  const pregnant = profile.pregnant || {};
  const notify = profile.notify || {};
  const realisticLabor = isRealisticLabor(profile);
  const initialHours = getProdromalInitialHours(profile);
  const currentProgress = Math.max(0, clampNumber(pregnant.prodromalDelayProgressHours, 0, 9999, 0));
  let delta = deltaHours;
  if (realisticLabor && delta > 0) {
    delta = Math.max(0, Math.min(delta, (initialHours * REALISTIC_PRODROMAL_DELAY_CAP_RATIO) - currentProgress));
    if (delta <= 0) return { outcome: 'capped', deltaHours: 0, remainingHours: clampNumber(pregnant.prodromalRemainingHours, 0, 9999, initialHours) };
  }
  const remainingHours = clampNumber(pregnant.prodromalRemainingHours, 0, 9999, initialHours) + delta;
  const progressHours = Math.max(0, currentProgress + delta);
  pregnant.prodromalRemainingHours = Math.max(0, remainingHours);
  pregnant.prodromalDelayProgressHours = progressHours;
  updateLaborPain(profile, '产兆前驱', null, 1 - (Math.max(0, remainingHours) / initialHours));

  if (remainingHours <= 0) {
    base.stage = '第一产程';
    base.days = 0;
    beginLaborPhase(pregnant, '潜伏期', 0);
    updateLaborPain(profile, '第一产程', '潜伏期', 0);
    clearProdromalState(pregnant);
    profile.notify = { ...notify, firstly: `${female}进入了第一产程`, secondly: `${female}的产兆前驱提前结束，正式进入分娩` };
    return { outcome: 'first_stage', deltaHours: delta, remainingHours: 0 };
  }
  if (progressHours >= initialHours && !realisticLabor) {
    const target = derivePregnancyStageState(clampNumber(pregnant.effectivePregnantDays, 0, 9999, 0), 1);
    base.stage = target.stage;
    base.days = target.days;
    base.uterinePressure = Math.floor(clampNumber(base.uterinePressure, 0, 9999, 0) * 0.25);
    pregnant.laborPhase = null;
    pregnant.laborBirthNumber = 0;
    pregnant.presentingEmbryoId = null;
    pregnant.laborHours = 0;
    pregnant.effectiveLaborHours = 0;
    pregnant.laborPain = 0;
    pregnant.assistPainBoost = 0;
    // 只补回这次前驱自然流失的封闭度；原本就有的损耗、用药造成的松动照留
    if (pregnant.prodromalSealLoss > 0) {
      pregnant.cervicalSeal = Math.min(100, (getCervicalSeal(profile) ?? 100) + pregnant.prodromalSealLoss);
    }
    clearProdromalState(pregnant);
    profile.notify = { ...notify, firstly: `${female}进入了${target.stage}`, secondly: `${female}的分娩前兆缓解，回到${target.stage}` };
    return { outcome: 'regressed', deltaHours: delta, remainingHours };
  }
  return { outcome: 'shifted', deltaHours: delta, remainingHours };
}

// ── 助产与明确的胎位操作 ────────────────────────────────
// 通过检查就必定成功；难度完全由检查条件与活力门槛表现。
// 托高是跟宫缩对抗，要母体撑得住：活力不足就拒绝，状态完全不变。
const ASSIST_PAIN_BOOST_CAP = 5;
const ASSIST_ACTIONS = Object.freeze(['rotate', 'lift', 'descend', 'rupture', 'extract', 'push', 'rest', 'sibling', 'tighten', 'knock', 'core', 'devour']);
/** 假宫缩最早出现的有效孕龄（20 周） */
/** 各动作的瞬时痛感（产程相关阶段）；孕期改为心理压力 × 2 */
const ASSIST_PAIN = Object.freeze({ lift: 2, descend: 1.5, rotate: 2, extract: 3, rupture: 0.5 });
/** 活力消耗倍率：托高吃满，顺着宫缩促降与转位减半，外力完成的拉出与破水不扣 */
const ASSIST_VITALITY_SHARE = Object.freeze({ lift: 1, descend: 0.5, rotate: 0.5, extract: 0, rupture: 0 });
/** 已入盆或在产道中的胎儿只能小幅转动 */
const ENGAGED_ROTATION_LIMIT = 30;

function getTendencyAngleLabel(angle) {
  const normalized = wrapAngle(angle);
  if (normalized <= 15 || normalized >= 345) return '头位';
  if (normalized >= 165 && normalized <= 195) return '臀位';
  if (isTransversePosition(normalized)) return '横位';
  return `斜位（${Math.round(normalized)}°）`;
}

function getAssistVitalityCost(profile, fetus, action) {
  const share = ASSIST_VITALITY_SHARE[action] || 0;
  if (share <= 0) return 0;
  const pressureCap = getUterinePressureCap(profile);
  const pressureRatio = clampNumber(profile?.base?.uterinePressure, 0, pressureCap, 0) / Math.max(pressureCap, 1);
  const depthFactor = getDescentStage(fetus) >= DESCENT_INLET ? 1.5 : 1.0;
  return Math.round(10 * clampNumber(fetus?.weight, 0.33, 3.0, 1.0) * (1 + pressureRatio) * depthFactor * share * 10) / 10;
}

function isLaborRelatedStage(stage) {
  return stage === '产兆前驱' || LABOR_STAGES.includes(stage);
}

/**
 * 操作留下的负担：产程相关阶段叠加瞬时痛感（上限 +5，并立即反映在 laborPain），
 * 孕期平时不发送 laborPain，改为提高心理压力。
 */
function applyAssistStrain(profile, action) {
  applyStrain(profile, ASSIST_PAIN[action] || 0);
}

function applyStrain(profile, amount) {
  if (!(amount > 0)) return;
  const base = profile.base || {};
  const pregnant = profile.pregnant || {};
  if (isLaborRelatedStage(String(base.stage || ''))) {
    const before = clampNumber(pregnant.assistPainBoost, 0, ASSIST_PAIN_BOOST_CAP, 0);
    const after = Math.min(ASSIST_PAIN_BOOST_CAP, before + amount);
    pregnant.assistPainBoost = after;
    pregnant.laborPain = Math.round(clampNumber(clampNumber(pregnant.laborPain, 0, 10, 0) + (after - before), 0, 10, 0) * 10) / 10;
  } else {
    const stressCap = getPsyStressInitByLevel(base.psyStressLevel) * 2;
    base.psyStress = clampNumber(clampNumber(base.psyStress, 0, 9999, 0) + (amount * 2), 0, stressCap, base.psyStress || 0);
  }
}

/** 瞬时痛感随时间消退：每小时减半，太小就归零 */

// ── 生殖疼痛（1.4.2）──────────────────────────────────
// 只算分娩、妊娠、月经的痛，每次组提示词时即时算，不存档：
// 产程照 laborPain；月经期前两天、产后恢复前段的宫缩痛给基线；假宫缩与胎儿互踢留下会消退的瞬时痛。
// 个人差异与分娩痛同一套：活力等级越低越痛、情压等级越高越痛。不改任何数值，只给描写。
export const REPRO_PAIN_MENSTRUAL = Object.freeze([3, 2]);
export const REPRO_PAIN_KICK = 1;
/** 胎动的痛：特写里最用力那一胎的踢力 × 0.65（孕晚期约 1～1.5） */
export const REPRO_PAIN_MOVEMENT_SCALE = 0.65;

/** 假宫缩：子宫撑得越大越痛（整窝胎量），宫压越高越紧（越接近真的） */
export function getFalseContractionPainBase(profile) {
  const bulk = getFetalBulk(profile);
  const pressureRatio = clampNumber((Number(profile?.base?.uterinePressure) || 0) / Math.max(1, getUterinePressureCap(profile)), 0, 1, 0);
  return 1 + Math.min(2, 0.5 * bulk) + 0.5 * pressureRatio;
}

/** 产后宫缩痛的起点：撑过越大的子宫收缩越痛（这次生下的胎量合计） */
export function getAfterpainBase(profile) {
  const bulk = clampNumber(profile?.base?.postpartumBulk, 0, 99, 1);
  return 1.5 + 0.5 * Math.min(3, bulk);
}

/** 生下的胎量记在母体上，产后宫缩痛照它放大；胎儿离开子宫前算 */
function recordDeliveredBulk(profile, born) {
  const pregnant = profile?.pregnant;
  if (!pregnant || !Array.isArray(born) || born.length === 0) return;
  const bulk = born.reduce((sum, fetus) => sum + getFetusBulk(profile, fetus), 0);
  pregnant.deliveredBulk = Math.round((clampNumber(pregnant.deliveredBulk, 0, 99, 0) + bulk) * 100) / 100;
  // 产后要喂几个（1.5.4 泌乳看胎数）
  pregnant.deliveredNursing = Math.max(0, Math.round(clampNumber(pregnant.deliveredNursing, 0, 99, 0))) + born.length;
  // 巨大胎以上产后恢复略长（1.7.1）：记下这次生过最重的一胎
  pregnant.deliveredMaxWeight = Math.max(clampNumber(pregnant.deliveredMaxWeight, 0, 3, 0), ...born.map(fetusWeightOf));
  // 就地写入：呼叫端手上还拿着同一个 base
  if (!profile.base || typeof profile.base !== 'object') profile.base = {};
  profile.base.postpartumBulk = pregnant.deliveredBulk;
  profile.base.postpartumCount = pregnant.deliveredNursing;
  delete profile.base.postpartumMilkScale;
}

/** 假宫缩、胎儿互踢留下的瞬时痛：记来源与强度，每故事小时减半 */
function addReproPainBoost(profile, level, source) {
  const pregnant = profile?.pregnant;
  if (!pregnant) return;
  const current = clampNumber(pregnant.reproPainBoost?.level, 0, 10, 0);
  if (level >= current) pregnant.reproPainBoost = { level, source };
}

function decayReproPainBoost(profile, deltaMinutes) {
  const boost = profile?.pregnant?.reproPainBoost;
  if (!boost || !(deltaMinutes > 0)) return;
  const level = clampNumber(boost.level, 0, 10, 0) * (0.5 ** (deltaMinutes / 60));
  if (level < 0.25) delete profile.pregnant.reproPainBoost;
  else boost.level = Math.round(level * 100) / 100;
}

/** 现在的生殖疼痛：{ level 0–10, source }；没有痛回传 null */
export function getReproductivePain(profile) {
  const base = profile?.base || {};
  const pregnant = profile?.pregnant || {};
  const stage = String(base.stage || '');
  const candidates = [];
  if (stage === '产兆前驱' || LABOR_STAGES.includes(stage)) {
    candidates.push({ level: clampNumber(pregnant.laborPain, 0, 10, 0), source: '分娩', personal: false });
  }
  const day = Math.floor(clampNumber(base.days, 0, 9999, 0));
  if (stage === '月经期' && day < REPRO_PAIN_MENSTRUAL.length) {
    candidates.push({ level: REPRO_PAIN_MENSTRUAL[day], source: '月经', personal: true });
  }
  if (stage === '产后恢复') {
    const recoveryDays = getStageLimit(profile, '产后恢复') || 56;
    const progress = Math.min(1, clampNumber(base.days, 0, 99999, 0) / recoveryDays);
    if (progress < 0.3) candidates.push({ level: getAfterpainBase(profile) * (1 - progress / 0.3), source: '产后宫缩', personal: true });
  }
  // 血脉排斥（1.5.0）：危机期间腹中翻搅
  if (PREGNANCY_STAGES.includes(stage) && profile?.pregnant?.rejectionCrisis) {
    candidates.push({ level: getRejectionPainLevel(profile.pregnant.rejectionCrisis), source: '血脉排斥', personal: true });
  }
  // 回归期：一个成人的体积刚挤进子宫，撑满之痛随孕肚一起照剩余时间消退
  if (stage === WOMB_RETURN_STAGE) {
    const total = clampNumber(pregnant.wombReturn?.totalHours, 0, 99999, 0);
    if (total > 0) candidates.push({ level: WOMB_RETURN_PAIN * clampNumber(pregnant.wombReturn?.remainingHours, 0, total, 0) / total, source: '回归撑满', personal: true });
  }
  // 胎动：感觉得到时，取最用力那一胎的踢力（与孕体特写同一条公式）
  if (PREGNANCY_STAGES.includes(stage) && canFeelFetalMovement(profile)) {
    const fetuses = Array.isArray(pregnant.fetuses) ? pregnant.fetuses : [];
    const uterinePct = clampNumber((Number(base.uterinePressure) || 0) / Math.max(1, getUterinePressureCap(profile)), 0, 1, 0) * 100;
    // 1.7.5：冲击倍率只修正母体感知（羊水少踢得更直接，多则被缓冲）
    const fluidMotion = getFluidMotionOf(profile);
    const strongest = fetuses
      .filter((fetus) => fetus && !fetus.pendingImplantation && !getEnclosingHost(fetus, fetuses) && canMoveFreely(fetus, fetuses))
      .reduce((top, fetus) => Math.max(top, getFetalKickStrength({
        size: getFetusBulk(profile, fetus), weight: fetus.weight, healthPct: fetus.health, uterinePct,
      }) * fluidMotion(fetus).impact), 0);
    if (strongest > 0) candidates.push({ level: strongest * REPRO_PAIN_MOVEMENT_SCALE, source: '胎动', personal: true });
  }
  const boost = pregnant.reproPainBoost;
  if (boost && clampNumber(boost.level, 0, 10, 0) > 0) candidates.push({ level: Number(boost.level), source: String(boost.source || '胎动'), personal: true });
  if (candidates.length === 0) return null;
  // 个人差异：分娩痛的公式里已经算过，其他来源加一半的同一套修正
  const personal = (4 - clampNumber(base.vitalityLevel, 1, 7, 4)) * 0.5 + (clampNumber(base.psyStressLevel, 1, 7, 4) - 4) * 0.25;
  // 耐痛（1.7.6）：胎动（含胎儿互踢）与假宫缩的痛打折，别的来源不动
  const relief = (source) => (['胎动', '假宫缩'].includes(source) && hasNeedBoon(profile, 'pain') ? BOON_PAIN_FACTOR : 1);
  const scored = candidates.map((item) => ({ ...item, level: clampNumber(item.level + (item.personal && item.level > 0 ? personal : 0), 0, 10, 0) * relief(item.source) }));
  const top = scored.reduce((best, item) => (item.level > best.level ? item : best), scored[0]);
  const level = Math.round(top.level * 2) / 2;
  return level >= 0.5 ? { level, source: top.source } : null;
}

/** 送进提示词的文字：「3（月经）」；标了痛即为爽的再注明 */
export function describeReproductivePain(profile) {
  const pain = getReproductivePain(profile);
  if (!pain) return '';
  return `${pain.level}（${pain.source}${profile?.immune?.painPleasure ? '；痛即为爽' : ''}）`;
}

function decayAssistPainBoost(profile, deltaMinutes) {
  const pregnant = profile?.pregnant;
  if (!pregnant || !(deltaMinutes > 0)) return;
  const boost = clampNumber(pregnant.assistPainBoost, 0, ASSIST_PAIN_BOOST_CAP, 0) * (0.5 ** (deltaMinutes / 60));
  pregnant.assistPainBoost = boost < 0.05 ? 0 : Math.round(boost * 100) / 100;
}

// ── 插入对胎儿的推顶 ─────────────────────────────────────
// 产兆前驱与产程中，每次 insert 都会顶到最前面的那一胎：前驱领头胎儿被往上顶（延后前驱），
// 产道里的先露胎被顶回（扣掉这段产程的进度），着冠时扣得更多、更痛、更伤胎膜。
// 第一产程只入盆（宫颈未全开）只会痛；先露部已出或肩难产时没有东西可推。
// 被顶的胎儿亲和重挫（反正快出生了，扣重一点才有感）。真实分娩模式倒退得较多。
// 反过来，产兆前驱中射进的精液会催熟子宫颈，缩短前驱。
const INSERT_PUSHBACK = Object.freeze({
  prodromal: { delayShare: 0.25, pain: 1, affinity: -2 },
  inlet: { pain: 1, affinity: -3 },
  canal: { progressShare: 0.3, pain: 2, wear: 25, affinity: -5 },
  crowned: { progressShare: 0.5, pain: 3, wear: 50, affinity: -8 },
});
/** 非真实分娩模式的产程倒退打折 */
const GENTLE_PUSHBACK_FACTOR = 0.6;
/** 产兆前驱中每次射精缩短前驱的比例（占初始时长） */
const PRODROMAL_SEMEN_SHARE = 0.125;

function lowerAffinity(fetus, amount) {
  fetus.affinity = clampNumber(clampNumber(fetus.affinity, -50, 50, 0) + amount, -50, 50, 0);
}

function getFetusLabel(pregnant, fetus) {
  const visible = (Array.isArray(pregnant?.fetuses) ? pregnant.fetuses : []).filter(isFetusKnownToCharacter);
  const index = visible.indexOf(fetus);
  return index >= 0 ? `第${index + 1}胎` : '胎儿';
}

/** 插入时的推顶；回传要写进通知的句子，没有作用时回传空字串 */
function applyInsertionPushback(profile, female) {
  const base = profile.base || {};
  const pregnant = profile.pregnant || {};
  const stage = String(base.stage || '');
  const fetuses = Array.isArray(pregnant.fetuses) ? pregnant.fetuses : [];

  if (stage === '产兆前驱') {
    const lead = fetuses.find((fetus) => fetus.embryoId === pregnant.prodromalLeadEmbryoId);
    if (!lead) return '';
    const rule = INSERT_PUSHBACK.prodromal;
    const label = getFetusLabel(pregnant, lead);
    const shift = shiftProdromalTime(profile, female, getProdromalInitialHours(profile) * rule.delayShare);
    applyStrain(profile, rule.pain);
    lowerAffinity(lead, rule.affinity);
    if (shift.outcome === 'regressed') return `${female}腹中领头的${label}被插入顶了回去，分娩前兆随之平息`;
    if (shift.outcome === 'capped') return `${female}腹中领头的${label}被插入顶到，但分娩已延后到上限，无法再推迟`;
    return `${female}腹中领头的${label}被插入往上顶，产兆前驱延后约${Math.round(shift.deltaHours)}小时（剩余约${Math.ceil(shift.remainingHours)}小时）`;
  }
  if (stage !== '第一产程' && stage !== '第二产程') return '';

  reconcileFetalDescent(profile);
  const presenting = fetuses.find((fetus) => fetus.embryoId === pregnant.presentingEmbryoId);
  if (!presenting || presenting.shoulderDystocia) return '';
  const depth = getDescentStage(presenting);
  if (depth < DESCENT_INLET || depth >= DESCENT_CROWNED_OUT) return '';
  const label = getFetusLabel(pregnant, presenting);
  const phase = String(pregnant.laborPhase || '');

  if (stage === '第一产程' || depth === DESCENT_INLET || !['胎体下降', '胎体娩出'].includes(phase)) {
    const rule = INSERT_PUSHBACK.inlet;
    applyStrain(profile, rule.pain);
    lowerAffinity(presenting, rule.affinity);
    return `${female}被插入时隔着子宫颈顶到入盆的${label}，一阵剧痛`;
  }

  const crowned = depth >= 2;
  const rule = crowned ? INSERT_PUSHBACK.crowned : INSERT_PUSHBACK.canal;
  const threshold = resolveLaborPhaseHours(profile, stage, phase, fetuses);
  const factor = isRealisticLabor(profile) ? 1 : GENTLE_PUSHBACK_FACTOR;
  const progress = clampNumber(pregnant.effectiveLaborHours, 0, 9999, 0);
  const lost = Math.min(progress, threshold * rule.progressShare * factor);
  pregnant.effectiveLaborHours = progress - lost;
  applyStrain(profile, rule.pain);
  lowerAffinity(presenting, rule.affinity);
  const parts = [crowned
    ? `${female}被插入时顶到已着冠的${label}胎头，把它往回顶`
    : `${female}被插入时把产道里的${label}往回顶`];
  parts.push(lost > 0.05 ? `产程进度倒退约${lost.toFixed(1)}小时` : '这段产程才刚开始，没再倒退');

  const sac = getSacOfFetus(pregnant, presenting);
  if (sac && getSacDurability(sac) > 0) {
    const worn = getSacDurability(sac) - rule.wear;
    if (worn > 0) {
      setSacDurability(sac, worn);
    } else {
      const rupture = ruptureFetalSac(profile, female, presenting);
      if (rupture.applied) parts.push(`胎膜被顶破，${rupture.summary}`);
    }
  }
  return parts.join('，');
}

/** 产兆前驱中沉积的精液催熟子宫颈，缩短前驱；回传通知句子或空字串 */
function applyProdromalSemenRipening(profile, female) {
  const pregnant = profile.pregnant || {};
  if (String(profile?.base?.stage || '') !== '产兆前驱' || !pregnant.prodromalLeadEmbryoId) return '';
  const shift = shiftProdromalTime(profile, female, -getProdromalInitialHours(profile) * PRODROMAL_SEMEN_SHARE);
  if (shift.outcome === 'first_stage') return `${female}体内的精液刺激子宫颈成熟，分娩正式开始`;
  return `${female}体内的精液刺激子宫颈成熟，产兆前驱缩短约${Math.round(-shift.deltaHours)}小时（剩余约${Math.ceil(shift.remainingHours)}小时）`;
}

/** 省略 fetusIndex 时的目标：先露胎，否则前驱领头胎儿，否则最深者 */
function resolveAssistTarget(pregnant, fetusIndex) {
  const fetuses = Array.isArray(pregnant?.fetuses) ? pregnant.fetuses : [];
  if (fetusIndex !== undefined && fetusIndex !== null) return resolveVisibleFetus(fetuses, fetusIndex);
  const free = getFreeFetuses(pregnant).filter(isFetusKnownToCharacter);
  return free.find((fetus) => fetus.embryoId === pregnant.presentingEmbryoId)
    || free.find((fetus) => fetus.embryoId === pregnant.prodromalLeadEmbryoId)
    || pickDeepestFetus(free);
}

/**
 * 假宫缩（action=tighten）：肚子一阵阵发紧、发硬。只发画面事件给子宫图演出（1.4.0 孕体特写接动画），
 * 不推产程、不改宫压、不扣健康、不耗活力，没有冷却。胎量够大起（人类型约孕 20 周）到延产期可用；产兆前驱以后的宫缩是真的，跳过。
 */
function applyFalseContraction(character, female, skip) {
  const profile = character?.profile || {};
  const stage = String(profile.base?.stage || '');
  if (!PREGNANCY_STAGES.includes(stage)) return skip(`stage ${stage || '(none)'} has no false contractions; from 产兆前驱 on the contractions are real.`);
  if (getFetalBulk(profile) < FALSE_CONTRACTION_MIN_BULK) return skip('the womb is not big enough for false contractions yet (around week 20 in a human-type pregnancy).');
  setVisualCue(profile, 'falseContraction');
  addReproPainBoost(profile, getFalseContractionPainBase(profile), '假宫缩');
  return { applied: true, message: `${female}: false contraction (irregular tightening that eases with rest); labor, pressure and health unchanged.` };
}

function applyAssistFetalPosition(chatState, args) {
  const female = String(args?.female || '').trim();
  const action = String(args?.action || '').trim();
  const character = chatState.characters?.[female];
  const skip = (reason) => ({ applied: false, message: `bsAssistFetalPosition skipped for ${female || '(empty)'}: ${reason}` });
  if (!female || !character) return skip('unknown character.');
  if (!ASSIST_ACTIONS.includes(action)) return skip(`unknown action ${action || '(empty)'}.`);
  const actor = String(args?.actor || 'assist').trim();
  if (!['assist', 'fetus'].includes(actor)) return skip(`unknown actor ${actor}; use assist or fetus.`);
  // 胎儿自己动：力气是它的，不向母体收活力；但母体一样会痛
  const bySelf = actor === 'fetus';
  if (bySelf && action === 'extract') return skip('a fetus cannot pull itself out; extract needs an assistant.');
  if (action === 'push' || action === 'rest') return applyLaborEffortSwitch(character, female, action, bySelf, skip);
  if (action === 'tighten') return applyFalseContraction(character, female, skip);
  if (action === 'core') return applyCoreInteraction(chatState, character, female, args, skip);
  if (action === 'knock') return applyOrganKnock(chatState, character, female, args, skip);
  if (action === 'devour') return applyBroodDevour(chatState, character, female, skip);
  if (action === 'sibling') {
    const stage = String(character?.profile?.base?.stage || '');
    if (!(PREGNANCY_STAGES.includes(stage) || stage === '产兆前驱' || stage === '第一产程')) return skip(`stage ${stage || '(none)'} has no fetuses that can interact.`);
    return applySiblingInteraction(chatState, character, female, args, skip);
  }

  const next = cloneValue(character);
  const profile = next.profile || {};
  const base = profile.base || {};
  const pregnant = profile.pregnant || {};
  const stage = String(base.stage || '');
  const fetuses = Array.isArray(pregnant.fetuses) ? pregnant.fetuses : [];
  if (fetuses.length === 0 || !(PREGNANCY_STAGES.includes(stage) || stage === '产兆前驱' || stage === '第一产程' || stage === '第二产程')) {
    return skip(`stage ${stage || '(none)'} has no fetus that can be positioned.`);
  }
  reconcileFetalDescent(profile);
  const target = resolveAssistTarget(pregnant, args?.fetusIndex);
  if (!target) return skip('invalid fetusIndex.');
  if (target.pendingImplantation) return skip('that embryo is not implanted yet.');
  // 内胎的胎囊可以单独破（等于被宿主生出来），其他操作都跟着宿主
  if (action !== 'rupture' && getEnclosingHost(target, fetuses)) {
    return skip('that fetus is still inside its host fetus and moves with it; act on the host instead.');
  }

  const visible = fetuses.filter(isFetusKnownToCharacter);
  const label = `第${visible.indexOf(target) + 1}胎`;
  const depth = getDescentStage(target);
  const obstruction = getLaborObstruction(profile);
  const isProdromalLead = stage === '产兆前驱' && target.embryoId === pregnant.prodromalLeadEmbryoId;
  const shoulderStuck = Boolean(target.shoulderDystocia);

  if (bySelf && action === 'rotate' && shoulderStuck) {
    return skip('the fetus cannot free its own stuck shoulder; it needs an assistant to rotate or extract it.');
  }

  // 活力门槛：肩难产发生时母体活力已归零，转动肩部是助产者的手法，不向母体收取活力；胎儿自己动也不收
  const cost = bySelf || (action === 'rotate' && shoulderStuck) ? 0 : getAssistVitalityCost(profile, target, action);
  const vitality = clampNumber(base.vitality, 0, 9999, 0);
  const requireVitality = () => (vitality < cost
    ? skip(`not enough vitality (needs ${cost}, has ${Math.round(vitality * 10) / 10}); the body cannot sustain this maneuver right now.`)
    : null);

  let summary = '';
  if (action === 'rotate') {
    const hasAngle = args?.targetAngle !== undefined && args?.targetAngle !== null && Number.isFinite(Number(args.targetAngle));
    const hasBackSide = args?.backSide !== undefined && args?.backSide !== null && String(args.backSide).trim() !== '';
    const desiredBack = hasBackSide ? normalizeBackSide(String(args.backSide).trim()) : null;
    if (hasBackSide && !desiredBack) return skip(`backSide must be one of ${BACK_SIDES.join('/')}.`);
    if (desiredBack && isShelledAtBirth(target)) return skip(`a ${target.embryoType} fetus is an egg and has no back to turn; use targetAngle only.`);
    if (!hasAngle && !desiredBack && !shoulderStuck) {
      return skip('rotate needs targetAngle (0/360 head-down, 180 breech, 90/270 transverse) or backSide.');
    }
    const current = Number.isFinite(Number(target.tendencyAngle)) ? wrapAngle(target.tendencyAngle) : 0;
    const desired = hasAngle ? wrapAngle(Number(args.targetAngle)) : current;
    if (!shoulderStuck && depth >= DESCENT_INLET && angleDistance(current, desired) > ENGAGED_ROTATION_LIMIT) {
      return skip(`the fetus is already engaged; it can only be corrected by up to ${ENGAGED_ROTATION_LIMIT} degrees.`);
    }
    // 入盆后胎背左右已经固定，只能前后对调（例如枕后位转成枕前位）
    if (desiredBack && depth >= DESCENT_INLET && normalizeBackSide(target.backSide) && desiredBack[0] !== target.backSide[0]) {
      return skip('the fetus is already engaged; its back can only be turned between anterior and posterior on the same side.');
    }
    const lacking = requireVitality();
    if (lacking) return lacking;
    const crowded = shoulderStuck ? { blocked: false, note: '' } : rotateAmongNeighbors(profile, fetuses, target, current, desired); if (crowded.blocked) return skip(crowded.message); target.tendencyAngle = desired;
    if (desiredBack) target.backSide = desiredBack;
    if (shoulderStuck) {
      delete target.shoulderDystocia;
      target.shoulderRelieved = true;
      summary = `${female}的${label}经转动解开了卡住的肩部`;
    } else {
      const parts = [hasAngle ? getTendencyAngleLabel(desired) : '', desiredBack ? `胎背朝${desiredBack}` : ''].filter(Boolean);
      summary = `${female}的${label}${bySelf ? '自己转到' : '被转到'}${parts.join('、')}${crowded.note}`;
    }
  } else if (action === 'lift') {
    if (depth >= 1) return skip('the fetus is already in the birth canal and cannot be pushed back.');
    if ((stage === '第一产程' || stage === '第二产程') && depth >= DESCENT_INLET) {
      return skip('during labor an engaged fetus cannot be pushed back; locked twins can only be turned apart with rotate.');
    }
    if (!isProdromalLead && depth <= DESCENT_TOP) return skip('the fetus is already at the top of the uterus.');
    const lacking = requireVitality();
    if (lacking) return lacking;
    if (isProdromalLead) {
      const shift = shiftProdromalTime(profile, female, getProdromalInitialHours(profile) / 2);
      if (shift.outcome === 'capped') return skip('realistic labor has already been delayed as far as it can go; labor can no longer be postponed.');
      const moved = bySelf ? '自己往上缩回' : '被向上托回';
      summary = shift.outcome === 'regressed'
        ? `${female}的${label}${bySelf ? '自己缩回高处' : '被托回高处'}，分娩前兆随之平息`
        : `${female}的${label}${moved}，产兆前驱延后约${Math.round(shift.deltaHours)}小时（剩余约${Math.ceil(shift.remainingHours)}小时）`;
    } else {
      target.descentStage = depth - 1;
      delete target.inletIntruder;
      summary = `${female}的${label}${bySelf ? '自己往上缩回' : '被向上托回'}`;
    }
  } else if (action === 'descend') {
    if (stage === '第一产程' || stage === '第二产程') return skip('during labor descent is driven by contractions; use time passing instead.');
    if (!isProdromalLead && depth >= getDescentCap(stage === '产兆前驱' ? '孕晚期' : stage)) {
      return skip(`the fetus cannot descend any further in ${stage}.`);
    }
    const lacking = requireVitality();
    if (lacking) return lacking;
    if (isProdromalLead) {
      const shift = shiftProdromalTime(profile, female, -getProdromalInitialHours(profile) / 2);
      summary = shift.outcome === 'first_stage'
        ? `${female}的${label}${bySelf ? '自己钻下入盆' : '被推下入盆'}，分娩正式开始`
        : `${female}的${label}${bySelf ? '自己往下钻' : '被向下推送'}，产兆前驱缩短约${Math.round(-shift.deltaHours)}小时（剩余约${Math.ceil(shift.remainingHours)}小时）`;
    } else {
      target.descentStage = depth + 1;
      summary = `${female}的${label}${bySelf ? '自己往下钻' : '被向下推送'}`;
    }
  } else if (action === 'rupture') {
    const result = ruptureFetalSac(profile, female, target);
    if (!result.applied) return result;
    summary = bySelf ? `${female}的${label}自己踢破了胎膜；${result.summary}` : result.summary;
  } else if (action === 'extract') {
    if (stage !== '第二产程') return skip('extract is only possible during the second stage of labor.');
    if (target.embryoId !== pregnant.presentingEmbryoId || depth < 1) {
      return skip('only the fetus currently descending in the birth canal (presenting, stage 1 or deeper) can be extracted.');
    }
    ruptureDeliverySacs(profile, [getSacOfFetus(pregnant, target)]);
    applyAssistStrain(profile, action);
    // 肩难产被拉出：记成助产，扣一次健康，少数留下产伤（不指定部位）。其余 extract 多半是同步剧情里已自己生下的那一胎，照自然产记
    if (target.shoulderDystocia) {
      getLaborRecord(target).mode = 'assisted';
      noteLaborComplication(target, 'shoulder_dystocia');
      harmLaborFetus(target, LABOR_FETAL_HARM.shoulderExtract, pregnant);
      if (Math.random() < LABOR_FETAL_HARM.shoulderInjuryChance) noteLaborInjury(target, 'stuck');
    }
    deliverPresentingFetus(profile, female, profile.notify || {}); // 不标「助产拉出」：extract 也用来同步剧情里已自己生下的那一胎
    reconcileFetalDescent(profile);
    next.profile = profile;
    chatState.characters[female] = syncCharacterStageFromProfile(next);
    return { applied: true, message: `bsAssistFetalPosition extract applied to ${female}.` };
  }

  if (cost > 0) base.vitality = Math.max(0, vitality - cost);
  applyAssistStrain(profile, action);
  reconcileFetalDescent(profile);
  profile.base = base;
  profile.pregnant = pregnant;
  profile.notify = { ...(profile.notify || {}), secondly: summary };
  next.profile = profile;
  chatState.characters[female] = syncCharacterStageFromProfile(next);
  return { applied: true, message: `bsAssistFetalPosition ${action}${bySelf ? ' (by the fetus itself)' : ''} applied to ${female}.` };
}

const MINUTES_PER_DAY = 1440;

/** 同一胎、同一 kind 在最近 7 天内已结算过几次（递减用） */
function countRecentFetalEvents(events, embryoId, kind, minutesPassed) {
  const since = minutesPassed - FETAL_EVENT_DECAY_DAYS * MINUTES_PER_DAY;
  return events.filter((event) => event.origin !== 'routine' && event.kind === kind && event.counted !== false && Number(event.minutesPassed) > since
    && event.effects?.[embryoId]).length;
}

/** 这一胎今天已用掉的额度：亲和取绝对值加总、照料取正值加总 */
function sumTodayFetalEffect(events, embryoId, today, field, group) {
  return events.filter((event) => event.origin !== 'routine' && Number(event.storyDayIndex) === today && FETAL_EVENT_KINDS[event.kind]?.group === group)
    .reduce((sum, event) => sum + Math.abs(Number(event.effects?.[embryoId]?.[field]) || 0), 0);
}

/**
 * 胎儿事件：健康（伤害、照料）与亲和（母体安抚、胎儿亲近或排斥）合一。
 * 防刷以故事日记帐：同一天同一胎同一 kind 只结算一次；亲和与照料 7 天内递减、每天有上限；伤害不递减。
 * 每次都记进 pregnant.fetalEvents，被挡下的也记（counted=false）。
 */
// ---- 衍生转化（1.5.0，计划 DERIVED_TRANSFORM_PLAN.md）----
// 回归期、产兆前驱与产程中不能转化（等分娩后再转）
const DERIVED_TRANSFORM_BLOCKED_STAGES = new Set([WOMB_RETURN_STAGE, '产兆前驱', ...LABOR_STAGES]);
const SYSTEM_FETAL_EVENT_TIME = '血脉';

/** 扶她：同名精方档案的衍生跟着改（精方没有怀孕，只改档案） */
function syncSireDerivedType(chatState, name, type) {
  const sire = chatState?.sires?.[name];
  if (sire && typeof sire === 'object') sire.derivedType = type || null;
}

/** 系统记的胎儿事件（钉选）：转化、血脉排斥开始、熬过排斥。没有健康效果，只进孕期 log */
function pushSystemFetalEvent(pregnant, { time = '', minutesPassed = 0, kind = 'other_harm', content = '', embryoIds = [], scope = 'all', system = 'derivedTransform' } = {}) {
  const events = normalizeFetalEventList(pregnant.fetalEvents);
  const sequence = (events.at(-1)?.sequence || 0) + 1;
  events.push({
    id: `${sequence}`, sequence, time: time || SYSTEM_FETAL_EVENT_TIME, minutesPassed, storyDayIndex: getStoryDayIndex(minutesPassed),
    kind, scope, embryoIds, content, pin: true, effects: {}, counted: false, system,
  });
  pregnant.fetalEvents = events;
}

function applyDerivedTransform(chatState, args) {
  const female = String(args?.female || '').trim();
  const character = chatState.characters?.[female];
  const skip = (reason) => ({ applied: false, message: `bsRecordExperience transform skipped for ${female || '(empty)'}: ${reason}` });
  if (args?.fetusIndex !== undefined && args?.fetusIndex !== null) return applyFetusSexTransform(chatState, female, args, skip);
  // 身体转化（1.5.1 性转）：与衍生转化共用 transform，一次只做一件
  if (args?.body !== undefined && args?.body !== null && args?.body !== '') {
    if (args?.derivedType !== undefined) return skip('一次只做一件：derivedType 与 body 不能同时给，分两次调用。');
    return applyBodyTransform(chatState, female, args, skip);
  }
  // 纯精方（1.5.1）：只改精方档案，不会怀孕所以没有排斥；扶她走卵方那份、精方跟着同步
  if (female && !character && chatState.sires && Object.prototype.hasOwnProperty.call(chatState.sires, female)) return applySireDerivedTransform(chatState, female, args, skip);
  if (!female || !character) return skip('unknown character.');
  const time = typeof args?.time === 'string' ? args.time.trim() : '';
  const content = typeof args?.content === 'string' ? args.content.trim() : '';
  if (!time) return skip('time is required.');
  if (!content) return skip('content is required（一句话写怎么转化的：初拥、九转金丹入腹、自行顿悟…）.');
  if (!args || !Object.hasOwn(args, 'derivedType')) return skip('derivedType is required（空字串表示去掉衍生）.');
  const to = resolveDerivedTypeInput(args.derivedType);
  if (to === undefined) return skip(`衍生类型「${args.derivedType}」不在名录里。`);
  const base = character.profile?.base || {};
  const stage = String(base.stage || '');
  if (DERIVED_TRANSFORM_BLOCKED_STAGES.has(stage)) return skip(stage === WOMB_RETURN_STAGE ? '回归期中不能转化。' : `${stage}中不能转化，等分娩后再转。`);
  if (base.transforming) return skip(`${female}正在转化成${base.transforming.to || '无衍生'}，等这次完成再转。`);
  const hours = Number(args?.hours);
  if (args?.hours !== undefined && (!Number.isFinite(hours) || hours < 0)) return skip('hours must be a number ≥ 0.');
  const from = base.derivedType ? canonicalDerivedName(String(base.derivedType)) : null;
  const kind = classifyDerivedTransform(from, to);
  if (kind === 'same') return skip(`${female}已经是${to || '无衍生'}。`);
  const minutesPassed = Math.max(0, Number(chatState.minutesPassed) || 0);
  const record = buildDerivedTransformRecord({ time, from, to, kind, partner: args?.partner, content, minutesPassed });

  const next = cloneValue(character);
  const profile = next.profile;
  const rejecting = PREGNANCY_STAGES.includes(stage) && causesRejection(kind)
    && startRejectionCrisis(profile, { from, to, hours: hours > 0 ? hours : 0, time, minutesPassed });
  const tail = rejecting ? '，腹中开始血脉排斥' : '';
  if (hours > 0) {
    profile.base.transforming = { ...record, startedMinutes: minutesPassed, hours, untilMinutes: minutesPassed + hours * 60, body: null };
    profile.notify = { ...(profile.notify || {}), secondly: `${female}开始转化（${describeDerivedTransform(record)}），约需 ${Math.round(hours * 10) / 10} 小时${tail}` };
    chatState.characters[female] = next;
    return { applied: true, message: `${female}开始转化成${to || '无衍生'}，${Math.round(hours * 10) / 10} 小时后完成${tail}。` };
  }
  const done = completeDerivedTransform(profile, female, record, minutesPassed);
  if (tail) profile.notify = { ...(profile.notify || {}), secondly: `${done}${tail}` };
  syncSireDerivedType(chatState, female, to);
  chatState.characters[female] = next;
  return { applied: true, message: `${done}${tail}。` };
}

const FETUS_SEXES = Object.freeze(['男', '女', '双', '无']);
/**
 * 胎儿性转（1.7.6）：剧情明写改变某一胎的性别。四种结果任意互转，盖过种族固定性别，同卵多胎也只动这一胎；
 * 血统、孕程、胎重、巢状关系与母体都不动。
 */
function applyFetusSexTransform(chatState, female, args, skip) {
  const given = (key) => args[key] !== undefined && args[key] !== null && args[key] !== '';
  const mixed = ['derivedType', 'body', 'outletLayout', 'hours'].filter((key) => (key === 'derivedType' ? args[key] !== undefined : given(key)));
  if (mixed.length) return skip(`fetusIndex 是改胎儿的性别，不能同时给 ${mixed.join('、')}。`);
  const character = chatState.characters?.[female];
  if (!character) return skip('unknown character.');
  const time = typeof args.time === 'string' ? args.time.trim() : '';
  const content = typeof args.content === 'string' ? args.content.trim() : '';
  if (!time) return skip('time is required.');
  if (!content) return skip('content is required（一句话写怎么改变的）.');
  const gender = String(args.gender || '');
  if (!FETUS_SEXES.includes(gender)) return skip(`gender 必须是 ${FETUS_SEXES.join('、')}。`);
  const next = cloneValue(character);
  const pregnant = next.profile.pregnant || {};
  const fetus = resolveVisibleFetus(pregnant.fetuses, args.fetusIndex);
  if (!fetus || !isImplantedFetus(fetus)) return skip('invalid fetusIndex.');
  const before = String(getDisclosedFetusSex(fetus) || '未知');
  if (before === gender) return skip(`第${args.fetusIndex + 1}胎的性别已经是${gender}。`);
  fetus.gender = gender;
  fetus.sexFixed = true; // 剧情指定的性别，温度不再改
  delete fetus.thermalSex;
  pushSystemFetalEvent(pregnant, { time, minutesPassed: Math.max(0, Number(chatState.minutesPassed) || 0), kind: 'sex_change', content, embryoIds: [fetus.embryoId], scope: 'one', system: 'fetusSex' });
  next.profile.notify = { ...(next.profile.notify || {}), secondly: `${female}腹中第${args.fetusIndex + 1}胎的性别由${before}变为${gender}（系统结果，不代表她知道）` };
  chatState.characters[female] = next;
  return { applied: true, message: `bsRecordExperience transform applied to ${female}: 第${args.fetusIndex + 1}胎性别 ${before} → ${gender}。` };
}

/** 纯精方的衍生转化：瞬间就改档案；有 hours 就进转化中，时间推进到点才改（advanceSireTransforming） */
function applySireDerivedTransform(chatState, name, args, skip) {
  const time = typeof args?.time === 'string' ? args.time.trim() : '';
  const content = typeof args?.content === 'string' ? args.content.trim() : '';
  if (!time) return skip('time is required.');
  if (!content) return skip('content is required（一句话写怎么转化的）.');
  if (!args || !Object.hasOwn(args, 'derivedType')) return skip('derivedType is required（空字串表示去掉衍生）.');
  const to = resolveDerivedTypeInput(args.derivedType);
  if (to === undefined) return skip(`衍生类型「${args.derivedType}」不在名录里。`);
  const sire = chatState.sires[name];
  if (sire.transforming) return skip(`${name}正在转化成${sire.transforming.to || '无衍生'}，等这次完成再转。`);
  const hours = Number(args?.hours);
  if (args?.hours !== undefined && (!Number.isFinite(hours) || hours < 0)) return skip('hours must be a number ≥ 0.');
  const from = sire.derivedType ? canonicalDerivedName(String(sire.derivedType)) : null;
  const kind = classifyDerivedTransform(from, to);
  if (kind === 'same') return skip(`${name}已经是${to || '无衍生'}。`);
  const minutesPassed = Math.max(0, Number(chatState.minutesPassed) || 0);
  const record = buildDerivedTransformRecord({ time, from, to, kind, partner: args?.partner, content, minutesPassed });
  if (hours > 0) {
    chatState.sires[name] = normalizeSireRecord({ ...sire, transforming: { ...record, startedMinutes: minutesPassed, hours, untilMinutes: minutesPassed + hours * 60, body: null } }, minutesPassed);
    return { applied: true, message: `${name}（精方）开始转化成${to || '无衍生'}，${Math.round(hours * 10) / 10} 小时后完成。` };
  }
  completeSireDerivedTransform(chatState, name, record);
  return { applied: true, message: `${name}（精方）${describeDerivedTransform(record)}。` };
}

function completeSireDerivedTransform(chatState, name, record) {
  const sire = chatState.sires?.[name];
  if (!sire) return;
  const { transforming, ...rest } = sire;
  chatState.sires[name] = normalizeSireRecord({
    ...rest,
    derivedType: record.to || null,
    derivedTransforms: normalizeDerivedTransformLog([...(sire.derivedTransforms || []), record]),
  }, Math.max(0, Number(chatState.minutesPassed) || 0));
}

/** 时间推进时纯精方的转化中跟着走（扶她的转化在卵方那份） */
function advanceSireTransforming(chatState, nowMinutes) {
  for (const [name, sire] of Object.entries(chatState?.sires || {})) {
    const transforming = sire?.transforming;
    if (!transforming || Object.prototype.hasOwnProperty.call(chatState.characters || {}, name)) continue;
    if (Number(nowMinutes) < Number(transforming.untilMinutes)) continue;
    const record = { ...transforming };
    for (const key of ['startedMinutes', 'hours', 'untilMinutes']) delete record[key];
    if (record.kind === 'body') {
      const { transforming: _done, ...rest } = sire;
      chatState.sires[name] = normalizeSireRecord(rest, Number(nowMinutes) || 0);
      // 长回子宫后才有卵方档可以接提示（1.6.7）；纯精方的提示没处给
      const text = completeBodyTransform(chatState, name, record);
      noteNarrativeEvent(chatState.characters?.[name]?.profile, `转化完成了：${text}`);
      continue;
    }
    delete record.body;
    completeSireDerivedTransform(chatState, name, record);
  }
}

/** 停用的身体档（失去子宫的卵方、失去阴茎的精方）：保留不删，换回来时恢复 */
function getDormant(chatState) {
  if (!chatState.dormant || typeof chatState.dormant !== 'object') chatState.dormant = { characters: {}, sires: {} };
  if (!chatState.dormant.characters || typeof chatState.dormant.characters !== 'object') chatState.dormant.characters = {};
  if (!chatState.dormant.sires || typeof chatState.dormant.sires !== 'object') chatState.dormant.sires = {};
  return chatState.dormant;
}

/** 不能失去子宫的阶段：妊娠各期、产兆前驱、产程、回归期、产后恢复（产后的事件堆与回缩还在结算） */
const LOSE_WOMB_BLOCKED_STAGES = new Set([...PREGNANCY_STAGES, '产兆前驱', ...LABOR_STAGES, WOMB_RETURN_STAGE, '产后恢复']);

/**
 * 身体转化（1.5.1 性转）。照有没有子宫（卵方档）、有没有阴茎（精方档）：
 * gainSword 卵方长出阴茎（变扶她）、loseSword 扶她失去阴茎、gainWomb 纯精方长出子宫、loseWomb 扶她失去子宫。
 * 两样都没有的身体不追踪，所以只剩一样时不能再失去它。
 */
function applyBodyTransform(chatState, name, args, skip) {
  const body = String(args.body);
  if (!BODY_TRANSFORMS.includes(body)) return skip(`body 只能是 ${BODY_TRANSFORMS.join('／')}。`);
  const time = typeof args?.time === 'string' ? args.time.trim() : '';
  const content = typeof args?.content === 'string' ? args.content.trim() : '';
  if (!time) return skip('time is required.');
  if (!content) return skip('content is required（一句话写身体怎么变的）.');
  const hours = Number(args?.hours);
  if (args?.hours !== undefined && (!Number.isFinite(hours) || hours < 0)) return skip('hours must be a number ≥ 0.');
  const egg = chatState.characters?.[name] || null;
  const sire = chatState.sires && Object.prototype.hasOwnProperty.call(chatState.sires, name) ? chatState.sires[name] : null;
  if (!egg && !sire) return skip('unknown character.');
  if (body === 'gainSword' && !egg) return skip(`${name}只有精方档，本来就有阴茎。`);
  if (body === 'gainSword' && sire) return skip(`${name}已经有阴茎（扶她）。`);
  if (body === 'loseSword' && !sire) return skip(`${name}没有阴茎。`);
  if (body === 'loseSword' && !egg) return skip(`${name}没有子宫，失去阴茎后两样都没有，系统不追踪这种身体；要先 gainWomb。`);
  if (body === 'gainWomb' && egg) return skip(`${name}已经有子宫。`);
  if (body === 'loseWomb' && !egg) return skip(`${name}没有子宫。`);
  if (body === 'loseWomb' && !sire) return skip(`${name}没有阴茎，失去子宫后两样都没有，系统不追踪这种身体；要先 gainSword。`);
  if (body === 'loseWomb') {
    const stage = String(egg.profile?.base?.stage || '');
    if (LOSE_WOMB_BLOCKED_STAGES.has(stage)) return skip(`${stage}中不能失去子宫，等恢复到月经周期再说。`);
  }
  // 转化中挂在有子宫的那份；纯精方长子宫时挂在精方档
  const holder = body === 'gainWomb' ? sire : egg.profile?.base;
  if (holder?.transforming) return skip(`${name}正在转化（${describeDerivedTransform(holder.transforming)}），等这次完成再转。`);
  const minutesPassed = Math.max(0, Number(chatState.minutesPassed) || 0);
  // 长出子宫时的外口布局（1.6.0）：孕夫的两种，或这个种族注册时可选的范围
  let outletLayout = null;
  if (args?.outletLayout !== undefined && args?.outletLayout !== null && args?.outletLayout !== '') {
    if (body !== 'gainWomb') return skip('outletLayout 只用于 body=gainWomb。');
    const allowed = ['anal', 'penile', ...getRaceOutletOptions(sire?.race || '人类', sire?.bloodline || null, sire)];
    if (!allowed.includes(String(args.outletLayout))) return skip(`outletLayout 只能是 ${[...new Set(allowed)].join('／')}。`);
    outletLayout = String(args.outletLayout);
  }
  const record = buildDerivedTransformRecord({ time, kind: 'body', body, partner: args?.partner, content, minutesPassed, outletLayout });
  if (hours > 0) {
    const transforming = { ...record, startedMinutes: minutesPassed, hours, untilMinutes: minutesPassed + hours * 60 };
    if (body === 'gainWomb') chatState.sires[name] = normalizeSireRecord({ ...sire, transforming }, minutesPassed);
    else {
      const next = cloneValue(egg);
      next.profile.base.transforming = transforming;
      chatState.characters[name] = next;
    }
    return { applied: true, message: `${name}的身体开始变化（${describeDerivedTransform(record)}），${Math.round(hours * 10) / 10} 小时后完成。` };
  }
  return { applied: true, message: `${completeBodyTransform(chatState, name, record)}。` };
}

/** 身体转化完成：建立、停用或恢复卵方／精方档，经历记在两边都看得到的那份 */
function completeBodyTransform(chatState, name, record) {
  const dormant = getDormant(chatState);
  const minutesPassed = Math.max(0, Number(chatState.minutesPassed) || 0);
  const logOn = (target) => { if (target) target.derivedTransforms = normalizeDerivedTransformLog([...(target.derivedTransforms || []), record]); };
  const egg = chatState.characters?.[name];
  if (record.body === 'gainSword' && egg) {
    const base = egg.profile.base || {};
    if (dormant.sires[name]) {
      chatState.sires[name] = normalizeSireRecord({ ...dormant.sires[name], isHere: base.isHere !== false }, minutesPassed);
      delete dormant.sires[name];
    } else {
      // 剑的外形照她的种族建议（1.6.0），之后可在注册页或变量页改
      upsertSireRecord(chatState, name, { race: base.race, age: base.age, bodySize: base.bodySize, spermQuality: 1, swordOffset: 0, virginity: null, ...getRaceSwordSuggestion(base.race || '人类', base.bloodline || null, base), isHere: base.isHere !== false, descriptions: [] }, { source: 'manual' });
    }
    pruneFutaSireRecord(chatState, name);
    logOn(egg.profile);
  } else if (record.body === 'loseSword' && chatState.sires?.[name]) {
    dormant.sires[name] = chatState.sires[name];
    delete chatState.sires[name];
    // 完全变女（1.6.0，使用者 2026-11-28）：孕夫的外口（肛门、阴茎分娩）没有阴茎就不成立，回到种族预设
    if (egg?.profile?.base && ['anal', 'penile'].includes(egg.profile.base.outletLayout)) delete egg.profile.base.outletLayout;
    logOn(egg?.profile);
  } else if (record.body === 'loseWomb' && egg) {
    // 扶她失去子宫：精方档补回种族、年龄等（扶她时只存精子品质），卵方档停用；子宫里的精液与卵清掉
    const profile = egg.profile;
    const base = profile.base || {};
    const sire = chatState.sires[name];
    chatState.sires[name] = normalizeSireRecord({
      ...sire,
      race: base.race, bloodline: base.bloodline, bloodlineSource: base.bloodlineSource, derivedType: base.derivedType || null,
      age: base.age, bodySize: base.bodySize, isHere: base.isHere !== false,
      descriptions: { normalDescription: profile.descriptions?.normalDescription || [] },
      talents: profile.talents || [], skills: profile.skills || [],
      // 最近对象与关系跟着人走（1.8.1）；插入方的初次本来就在精方档案
      latestSexPartner: profile.experience?.latestSexPartner,
      emotionalMates: profile.experience?.emotionalMates,
      marriageMates: profile.experience?.marriageMates,
      envHeat: profile.envHeat, envHeatUntilMinute: profile.envHeatUntilMinute,
    }, minutesPassed);
    delete profile.envHeat;
    delete profile.envHeatUntilMinute;
    logOn(chatState.sires[name]);
    base.sperms = [];
    base.eggs = 0;
    base.fertilizationDays = 0;
    profile.pregnant = { ...(profile.pregnant || {}), fetuses: [], fetusesCount: 0 };
    logOn(profile);
    dormant.characters[name] = egg;
    delete chatState.characters[name];
  } else if (record.body === 'gainWomb' && chatState.sires?.[name] && !egg) {
    const sire = chatState.sires[name];
    if (dormant.characters[name]) {
      const restored = dormant.characters[name];
      delete dormant.characters[name];
      Object.assign(restored.profile.base, { stage: '卵泡期', days: 0, sperms: [], eggs: 0, fertilizationDays: 0, isHere: sire.isHere !== false, derivedType: sire.derivedType || null, ...(sire.age !== null && sire.age !== undefined ? { age: sire.age } : {}) });
      chatState.characters[name] = restored;
    } else {
      applyRegistryResult(chatState, {
        name,
        profile: {
          base: { race: sire.race, bloodline: sire.bloodline, bloodlineSource: sire.bloodlineSource, derivedType: sire.derivedType || null, age: sire.age, bodySize: sire.bodySize, isHere: sire.isHere !== false },
          descriptions: { normalDescription: sire.descriptions?.normalDescription || [] },
        },
      }, { allowBreedingPsychology: false, useGestationModifier: false });
      const created = chatState.characters[name];
      if (created) {
        Object.assign(created.profile.base, { stage: '卵泡期', days: 0 });
        // 年龄照精方档案原样（存的就是地球年，生日不跳）；注册的换算与随机生日只给模型写的岁数用
        if (sire.age !== null && sire.age !== undefined && Number.isFinite(Number(sire.age))) created.profile.base.age = Number(sire.age);
        if (Array.isArray(sire.talents) && sire.talents.length) created.profile.talents = sire.talents;
        if (Array.isArray(sire.skills) && sire.skills.length) created.profile.skills = sire.skills;
        // 子宫是新长的，肛门不是：以前有没有过没人记录
        delete created.profile.experience?.analVirginity;
      }
    }
    // 最近对象与关系以精方档案为准（1.8.1）：停用期间分手、离婚的不能从旧档并回来
    const moved = chatState.characters[name]?.profile;
    if (moved) {
      moved.experience = { ...(moved.experience || {}), latestSexPartner: sire.latestSexPartner || null, emotionalMates: [...(sire.emotionalMates || [])], marriageMates: [...(sire.marriageMates || [])] };
      for (const field of ['latestSexPartner', 'emotionalMates', 'marriageMates']) delete chatState.sires[name][field];
    }
    // 外口布局（1.6.0）：孕夫的产道通到肛门；本来就是泄殖腔或管状的种族照种族
    const grown = chatState.characters[name]?.profile?.base;
    if (grown && record.outletLayout) {
      // 剧情写明的：选到种族预设就不存
      if (record.outletLayout === getRaceOutletLayout(grown.race || '人类', grown.bloodline || null, null, null, grown)) delete grown.outletLayout;
      else grown.outletLayout = record.outletLayout;
    } else if (grown && !grown.outletLayout && ['separate', 'urogenital'].includes(getRaceOutletLayout(grown.race || '人类', grown.bloodline || null, null, null, grown))) grown.outletLayout = 'anal';
    logOn(chatState.characters[name]?.profile);
    logOn(chatState.sires[name]);
    pruneFutaSireRecord(chatState, name);
  }
  const text = `${name}${describeDerivedTransform(record)}`;
  const holder = chatState.characters?.[name]?.profile;
  if (holder) holder.notify = { ...(holder.notify || {}), secondly: text };
  return text;
}

/** 转化完成：改写衍生、遗传轴重新对位、清掉未着床的受精卵（换大类与去衍生）、记经历与通知 */
function completeDerivedTransform(profile, female, record, minutesPassed, hours = 0) {
  const base = profile.base || {};
  const pregnant = profile.pregnant || {};
  const from = record.from || null;
  const to = record.to || null;
  base.derivedType = to;
  delete base.transforming;
  const fetuses = Array.isArray(pregnant.fetuses) ? pregnant.fetuses : [];
  for (const fetus of fetuses) {
    if (!fetus || typeof fetus !== 'object') continue;
    fetus.maternalDerivedTypeProgress = Math.round(remapInheritanceProgress(fetus.maternalDerivedTypeProgress, {
      oldType: from, newType: to, fatherType: fetus.fatherDerivedType || null,
    }) * 100) / 100;
  }
  if (causesRejection(record.kind) && fetuses.length) {
    if (MENSTRUAL_STAGES.includes(String(base.stage || ''))) {
      // 还没着床的受精卵：比照月经排出，不算流产
      pregnant.fetuses = [];
      pregnant.fetusesCount = 0;
      pregnant.fetalEnergyDrain = 0;
      base.fertilizationDays = 0;
    } else {
      pregnant.fetuses = fetuses.filter((fetus) => isImplantedFetus(fetus));
      pregnant.fetusesCount = pregnant.fetuses.length;
    }
  }
  profile.derivedTransforms = normalizeDerivedTransformLog([...(profile.derivedTransforms || []), record]);
  const implanted = (pregnant.fetuses || []).filter(isImplantedFetus);
  if (implanted.length && PREGNANCY_STAGES.includes(String(base.stage || '')) && !causesRejection(record.kind)) {
    pushSystemFetalEvent(pregnant, { time: record.time, minutesPassed, kind: 'other_care', content: `母体${describeDerivedTransform(record)}`, embryoIds: implanted.map((fetus) => fetus.embryoId) });
  }
  profile.base = base;
  profile.pregnant = pregnant;
  // 新的本源还没站稳（1.8.1）：得到衍生或换大类时，极性从偏正开始；同类再转化照旧
  if (['gain', 'switch'].includes(record.kind) && !profile.immune?.metabolism) {
    profile.metabolism = { ...(profile.metabolism || {}), flux: getTransformInitialFlux(hours) };
  }
  applyDerivedMetabolismExemptions(profile);
  const text = `${female}${describeDerivedTransform(record)}`;
  profile.notify = { ...(profile.notify || {}), secondly: text };
  return text;
}

/** 转化中：额外消耗活力，时间到就完成 */
function advanceDerivedTransforming(profile, tick, female) {
  const transforming = profile?.base?.transforming;
  if (!transforming || typeof transforming !== 'object') return;
  const now = Number(tick.nowMinutes);
  const until = Number(transforming.untilMinutes);
  const startOfTick = Number.isFinite(tick.minutesBefore) ? tick.minutesBefore : now - tick.deltaMinutes;
  const hours = Math.max(0, Math.min(tick.deltaMinutes, (Number.isFinite(until) ? until : now) - startOfTick)) / 60;
  if (hours > 0) profile.base.vitality = Math.max(0, (Number(profile.base.vitality) || 0) - TRANSFORMING_VITALITY_PER_HOUR * hours);
  if (Number.isFinite(until) && Number.isFinite(now) && now >= until) {
    const record = { ...transforming };
    for (const key of ['startedMinutes', 'hours', 'untilMinutes']) delete record[key];
    if (record.kind === 'body') {
      // 身体转化会搬动卵方／精方档案，等这轮所有角色都推进完再做
      delete profile.base.transforming;
      tick.onBodyTransformDue?.(female, record);
      return;
    }
    delete record.body;
    // 时间到了才完成的转化是系统结算的（1.6.7）：主线读不到 notify，交给导演
    noteNarrativeEvent(profile, `转化完成了：${completeDerivedTransform(profile, female, record, until, transforming.hours)}`);
    if (['gain', 'switch'].includes(record.kind)) tick.derivedLandedAt = until;
    tick.onDerivedTransformed?.(female, record.to || null);
  }
}

/**
 * 血脉排斥开始：每胎总扣量在这里算定（舊血脈係數、亲密度、耐受、内胎减半），之后按时间摊。
 * 已有危机（又转化一次）时先结束旧的、照当下健康判。没有已着床的胎儿就不开始。
 */
function startRejectionCrisis(profile, { from, to, hours = 0, time = '', minutesPassed = 0 } = {}) {
  const pregnant = profile.pregnant || {};
  if (pregnant.rejectionCrisis) endRejectionCrisis(profile, '', minutesPassed);
  const fetuses = Array.isArray(pregnant.fetuses) ? pregnant.fetuses : [];
  const implanted = fetuses.filter(isImplantedFetus);
  if (!implanted.length) return false;
  const losses = {};
  for (const fetus of implanted) {
    normalizeFetalHealthFields(fetus);
    const loss = getRejectionLoss({
      progress: fetus.maternalDerivedTypeProgress, affinity: fetus.affinity, oldType: from, newType: to,
      fatherType: fetus.fatherDerivedType || null, harmFactor: getFetalHarmFactor(profile, fetus), nested: Boolean(getEnclosingHost(fetus, fetuses)),
    });
    losses[String(fetus.embryoId)] = { total: loss, remaining: loss, affinityCoefficient: getAffinityCoefficient(fetus.affinity) };
  }
  const totalHours = getRejectionHours(hours, getGestationEffectiveSpeed(profile));
  pregnant.rejectionCrisis = { fromType: from || null, toType: to || null, startedMinutes: minutesPassed, totalHours, remainingHours: totalHours, losses };
  pushSystemFetalEvent(pregnant, { time, minutesPassed, kind: 'other_harm', content: `母体血脉由${from || '无衍生'}转为${to || '无衍生'}，腹中开始血脉排斥`, embryoIds: implanted.map((fetus) => fetus.embryoId) });
  profile.pregnant = pregnant;
  return true;
}

/** 危机期间健康最低停在 1%，周结算的见底警告与中断暂停 */
function holdRejectionFloors(pregnant) {
  const floor = FETAL_HEALTH_BASE * FETAL_HEALTH_FLOOR_RATIO;
  for (const fetus of Array.isArray(pregnant?.fetuses) ? pregnant.fetuses : []) {
    if (!fetus || !pregnant.rejectionCrisis?.losses?.[String(fetus.embryoId)]) continue;
    delete fetus.healthWarned;
    delete fetus.healthWarnedAt;
    delete fetus.healthCollapsed;
    if ((Number(fetus.health) || 0) < floor) fetus.health = floor;
  }
}

/** 每次时间推进：照经过的小时摊扣量（亲密度系数重算，安抚有效）、加母体症状，时间到就结束 */
/** 妊娠已经结束（流产、分娩、吸收）或被排斥的胎儿都不在了：排斥危机跟着撤掉，不留在产后恢复里 */
function clearStaleRejectionCrisis(profile) {
  const pregnant = profile?.pregnant;
  const crisis = pregnant?.rejectionCrisis;
  if (!crisis) return;
  const stillPregnant = PREGNANCY_STAGES.includes(String(profile.base?.stage || ''));
  const targets = (Array.isArray(pregnant.fetuses) ? pregnant.fetuses : []).some((fetus) => crisis.losses?.[String(fetus?.embryoId)] && isImplantedFetus(fetus));
  if (!stillPregnant || !targets) delete pregnant.rejectionCrisis;
}

function applyRejectionCrisisTick(profile, tick, female) {
  const pregnant = profile?.pregnant;
  const crisis = pregnant?.rejectionCrisis;
  if (!crisis) return;
  if (!PREGNANCY_STAGES.includes(String(profile.base?.stage || ''))) { delete pregnant.rejectionCrisis; return; }
  const remaining = Math.max(0, Number(crisis.remainingHours) || 0);
  const hours = Math.min(remaining, Math.max(0, Number(tick.deltaMinutes) || 0) / 60);
  if (hours > 0 && remaining > 0) {
    const share = hours / remaining;
    const fetuses = Array.isArray(pregnant.fetuses) ? pregnant.fetuses : [];
    const floor = FETAL_HEALTH_BASE * FETAL_HEALTH_FLOOR_RATIO;
    for (const fetus of fetuses) {
      const entry = crisis.losses?.[String(fetus?.embryoId)];
      if (!entry || !isImplantedFetus(fetus)) continue;
      normalizeFetalHealthFields(fetus);
      const portion = entry.remaining * share;
      entry.remaining = Math.max(0, entry.remaining - portion);
      const drain = portion * (Number(entry.affinityCoefficient) || 1) / getAffinityCoefficient(fetus.affinity);
      fetus.health = Math.max(floor, (Number(fetus.health) || 0) - drain);
      fetus.amnionDurability = Math.max(1, clampNumber(fetus.amnionDurability, -100, 100, 100) - REJECTION_AMNION_TOTAL * hours / crisis.totalHours * (amnionProtection(profile)?.wearFactor ?? 1));
    }
    const base = profile.base;
    const cap = getUterinePressureCap(profile);
    base.uterinePressure = clampNumber((Number(base.uterinePressure) || 0) + REJECTION_PRESSURE_TOTAL * hours / crisis.totalHours, 0, cap, 0);
    base.vitality = Math.max(0, (Number(base.vitality) || 0) - REJECTION_VITALITY_PER_HOUR * hours);
    crisis.remainingHours = Math.round((remaining - hours) * 1000) / 1000;
  }
  if (crisis.remainingHours <= 1e-6) endRejectionCrisis(profile, female, tick.nowMinutes);
}

/**
 * 危机结束：健康见底（≤10%）的胎儿标成见底，交给接着的 applyFetalHealthCrisis（孕早中期吸收或流产、孕晚期起早产、
 * 流产免疫停在 1%）；其余熬过来，亲密度 +2、记一笔钉选事件。
 */
function endRejectionCrisis(profile, female, minutesPassed = 0) {
  const pregnant = profile?.pregnant;
  const crisis = pregnant?.rejectionCrisis;
  if (!crisis) return;
  const bottom = FETAL_HEALTH_BASE * 0.1;
  const survivors = [];
  for (const fetus of Array.isArray(pregnant.fetuses) ? pregnant.fetuses : []) {
    if (!crisis.losses?.[String(fetus?.embryoId)] || !isImplantedFetus(fetus)) continue;
    if ((Number(fetus.health) || 0) <= bottom) fetus.healthCollapsed = true;
    else {
      fetus.affinity = clampNumber((Number(fetus.affinity) || 0) + REJECTION_SURVIVOR_AFFINITY, -50, 50, 0);
      survivors.push(fetus);
    }
  }
  delete pregnant.rejectionCrisis;
  if (survivors.length) {
    pushSystemFetalEvent(pregnant, { minutesPassed: Math.max(0, Number(minutesPassed) || 0), kind: 'other_care', content: '熬过了血脉排斥', embryoIds: survivors.map((fetus) => fetus.embryoId) });
    if (female) profile.notify = { ...(profile.notify || {}), thirdly: `${female}腹中的血脉排斥平息了` };
  }
}

/** 外力打到这几胎的供养器官：只扣 integrity，同一块只扣一次，孕中孕内胎算宿主的；1.7.1 只管胎盘与不定型（卵黄系的殼与膜留给 1.7.2／1.7.3） */
const STRAIN_ORGAN_KINDS = new Set(['placenta', 'amorphous']);
function damageOrgansByStrain(profile, fetuses, struck, kind, magnitude, stage, strain, routine = false, settled = new Set()) {
  const pregnant = profile.pregnant;
  const damage = {};
  const cost = (ORGAN_STRAIN_DAMAGE[kind]?.[magnitude] || 0) * getFetalEventSensitivity(kind, stage) * strain;
  if (!(cost > 0)) return damage;
  const seen = new Set();
  const injuredCores = [];
  for (const fetus of struck) {
    const organ = getOrganOfFetus(pregnant, getEnclosingHost(fetus, fetuses) || fetus);
    if (!organ || seen.has(organ) || organ.state !== 'active' || settled.has(String(organ.id))) continue;
    if (organ.kind === 'yolk' && !isOvoviviFetus(fetus)) {
      const shell = getEggDetails(profile, getDeliveryUnit(fetuses, fetus, pregnant));
      for (const item of getShellOrgans(pregnant, fetus)) {
        seen.add(item);
        const baseDamage = routine ? getOffscreenEggDamage({ base: cost, preScaled: true, care: getPrenatalCareKey(pregnant, profile.belief) }) : cost;
        const hit = applyEggImpact({ ownDays: shell.ownDays, damage: baseDamage, reserve: item.reserve, integrity: shell.integrity, started: shell.started });
        item.reserve = hit.reserve;
        item.integrity = hit.integrity;
        if (hit.integrityLost > 0) damage[item.id] = -hit.integrityLost;
      }
      continue;
    }
    if (!STRAIN_ORGAN_KINDS.has(organ.kind) || (routine && organ.kind === 'placenta')) continue;
    seen.add(organ);
    const before = clampNumber(organ.integrity, 0, 1, 1);
    const loss = organ.kind === 'amorphous' ? calculateCoreDamage({ organ, baseDamage: cost, eventKind: kind, isRoutine: routine, careKey: getPrenatalCareKey(pregnant, profile.belief) }).damage
      : cost * getOrganStorageModifiers(fetuses.filter(f => organ.embryoIds.includes(f.embryoId)).map(f => f.shellReserve ?? 0)).trauma;
    organ.integrity = Math.round(Math.max(0, before - loss) * 1000) / 1000;
    const applied = Math.round((organ.integrity - before) * 1000) / 1000;
    if (applied) damage[String(organ.id)] = applied;
    if (applied < 0 && organ.kind === 'amorphous' && kind === 'trauma' && magnitude === 'severe') injuredCores.push(organ);
  }
  // 整次打击结算完才分裂，避免同一次外伤再命中新核。
  for (const core of injuredCores) attemptCoreChange(profile, core, null, wombClockMinutes, 'severe_trauma');
  return damage;
}

function applyFetalEvent(chatState, args, source = '') {
  const female = String(args?.female || '').trim();
  const character = chatState.characters?.[female];
  const skip = (reason) => ({ applied: false, message: `bsFetalEvent skipped for ${female || '(empty)'}: ${reason}` });
  if (!female || !character) return skip('unknown character.');
  // 补写镜头外事件（1.6.2）：只取 content，kind、change 等照那一条，不另结算
  if (args?.routineId !== undefined && args?.routineId !== null && String(args.routineId).trim()) {
    return fillRoutineFetalEvent(chatState, female, String(args.routineId).trim(), args?.content);
  }
  const kind = resolveFetalEventKind(String(args?.kind || '').trim());
  const meta = FETAL_EVENT_KINDS[kind];
  if (['organ', 'system'].includes(meta?.group)) return skip(`${kind} 由系统或 bsReproductiveCare 写入。`);
  if (!meta) return skip(`unknown kind ${kind || '(empty)'}.`);
  const time = typeof args?.time === 'string' ? args.time.trim() : '';
  const content = typeof args?.content === 'string' ? args.content.trim() : '';
  if (!time || !content) return skip('time and content are required.');
  if (args?.pin !== undefined && typeof args.pin !== 'boolean') return skip('pin must be a boolean.');
  const change = String(args?.change || '').trim();
  if (!FETAL_EVENT_CHANGES.includes(change)) {
    return skip('change must be one of slight/significant/severe with _increase or _decrease.');
  }

  const next = cloneValue(character);
  const profile = next.profile || {};
  const base = profile.base || {};
  const pregnant = profile.pregnant || {};
  const fetuses = Array.isArray(pregnant.fetuses) ? pregnant.fetuses : [];
  const implanted = fetuses.filter(isImplantedFetus);
  if (implanted.length === 0) return skip('no implanted fetus.');
  const events = normalizeFetalEventList(pregnant.fetalEvents);
  if (source && events.some((event) => event.source === source)) return { applied: false, unchanged: true, message: '胎儿事件来源已记录。' };
  if (meta.group === 'fluid') {
    return applyFluidFetalEvent(chatState, { female, next, profile, pregnant, fetuses, events, kind, meta, change, time, content, source, args, skip });
  }

  const stage = String(base.stage || '');
  const minutesPassed = Math.max(0, Number(chatState.minutesPassed) || 0);
  const today = getStoryDayIndex(minutesPassed);
  // 同一次治疗已由器官处置结算、或那天服下的药已在生效：不再另算一份健康
  if (meta.group === 'care' && events.some((event) => FETAL_EVENT_KINDS[event.kind]?.group === 'organ' && String(event.kind).endsWith('_repair') && event.counted !== false
    && Number(event.storyDayIndex) === today && event.content === content)) return skip('这次治疗已由 bsReproductiveCare 结算，不重复计算。');
  if (['medicine', 'checkup'].includes(kind) && hasSettledDrugFor(profile, content, today)) return skip('这份药的药效已由 bsReproductiveIntervention 结算，不重复计算。');
  const hasIndex = args?.fetusIndex !== undefined && args?.fetusIndex !== null;
  let targets;
  if (hasIndex) {
    const target = resolveVisibleFetus(fetuses, args.fetusIndex);
    if (!target || !isImplantedFetus(target)) return skip('invalid fetusIndex.');
    targets = [target];
  } else if (meta.group === 'affinity') {
    targets = [implanted[randomInt(0, implanted.length - 1)]];
  } else {
    targets = implanted;
  }

  if (kind === 'shell') {
    targets = targets.filter(f => f.embryoType === '胎转卵生' && !f.shellFate && getOwnDays(pregnant, f) < 98);
    if (!targets.length) return skip('no undecided conversion candidate before day 98.');
  }
  // 延产期的胎儿被关得太久，对母体的情绪更敏感：亲和波动与每日上限加倍
  const extended = stage === '延产期';
  const magnitude = getChangeMagnitude(change);
  const effects = {};
  const blocked = [];
  // 胚前期毒物：全有或全无，逐胎擲生死（fetal_health.js）
  const allOrNone = isAllOrNoneFetalEvent(kind, stage);
  // 外伤、过劳：母体先吸收一部分（承受系数），剩下的才打到胎儿、宫压与供养器官
  const strain = isPhysicalFetalEvent(kind) ? getMaternalStrainFactor(profile) : 1;
  const lost = [];
  const spared = [];
  for (const fetus of targets) {
    normalizeFetalHealthFields(fetus);
    const id = String(fetus.embryoId ?? '');
    // 镜头外事件（1.6.2）不占「同类一天一次」的名额
    const sameToday = events.some((event) => event.origin !== 'routine' && event.kind === kind && event.counted !== false
      && Number(event.storyDayIndex) === today && event.effects?.[id]);
    if (sameToday) {
      blocked.push(fetus);
      continue;
    }
    if (kind === 'shell') {
      effects[id] = { shell: change.endsWith('_increase') ? 0.15 : -0.15 };
      continue;
    }
    const decay = meta.group === 'harm' ? 1 : 1 / (1 + countRecentFetalEvents(events, id, kind, minutesPassed));
    if (meta.group === 'affinity') {
      const cap = FETAL_EVENT_DAILY_AFFINITY_CAP * (extended ? 2 : 1);
      const room = Math.max(0, cap - sumTodayFetalEffect(events, id, today, 'affinity', 'affinity'));
      // 方向看类别（亲近＋、疏离－），change 只看程度
      const wanted = FETAL_EVENT_AFFINITY[magnitude] * (extended ? 2 : 1) * meta.sign * decay;
      const amount = Math.sign(wanted) * Math.min(Math.abs(wanted), room);
      const before = clampNumber(fetus.affinity, -50, 50, 0);
      fetus.affinity = clampNumber(before + amount, -50, 50, 0);
      const applied = Math.round((fetus.affinity - before) * 100) / 100;
      if (applied !== 0) effects[id] = { affinity: applied };
      // 血脉排斥中的安抚（1.5.0）：亲近另外加健康，算进每天照料上限
      if (meta.sign > 0 && pregnant.rejectionCrisis?.losses?.[id]) {
        const room = Math.max(0, FETAL_EVENT_DAILY_CARE_CAP - sumTodayFetalEffect(events, id, today, 'health', 'care'));
        const healed = Math.round(addFetalHealth(fetus, Math.min(REJECTION_BONDING_HEALTH[magnitude] * decay, room)) * 100) / 100;
        if (healed > 0) effects[id] = { ...(effects[id] || {}), health: healed };
      }
    } else if (allOrNone) {
      const nested = getEnclosingHost(fetus, fetuses) ? FETAL_EVENT_NESTED_FACTOR : 1;
      const chance = getAllOrNoneLossChance(change, getFetalHarmFactor(profile, fetus), nested);
      if (Math.random() < chance) {
        const before = clampNumber(fetus.health, 0, FETAL_HEALTH_BASE, 0);
        fetus.health = 0;
        fetus.healthCollapsed = true;
        effects[id] = { health: -Math.round(before * 100) / 100, lost: true };
        lost.push(fetus);
      } else {
        spared.push(fetus);
      }
    } else {
      const nested = getEnclosingHost(fetus, fetuses) ? FETAL_EVENT_NESTED_FACTOR : 1;
      let amount = FETAL_EVENT_HEALTH[magnitude] * nested * decay;
      if (meta.group === 'harm') {
        // 伤害另乘耐受系数：母体体质与胎儿顽强度（受孕时的精子品质）；外力再乘母体的承受系数
        amount = -amount * getFetalEventSensitivity(kind, stage) * getFetalHarmFactor(profile, fetus) * strain;
      } else {
        const room = Math.max(0, FETAL_EVENT_DAILY_CARE_CAP - sumTodayFetalEffect(events, id, today, 'health', 'care'));
        amount = Math.min(amount, room);
      }
      const applied = Math.round(addFetalHealth(fetus, amount) * 100) / 100;
      if (applied !== 0) effects[id] = { health: applied };
    }
  }

  // 外伤、过劳另加宫压（整个子宫一次，不按胎数），同一天同类已结算就不再加
  let pressure = 0;
  if (meta.pressure && Object.keys(effects).length > 0) {
    const cap = getUterinePressureCap(profile);
    const before = clampNumber(base.uterinePressure, 0, cap, 0);
    base.uterinePressure = clampNumber(before + FETAL_EVENT_PRESSURE[magnitude] * strain, 0, cap, before);
    pressure = Math.round((base.uterinePressure - before) * 100) / 100;
  }
  // 外力剩下的打到供养器官（只扣 integrity）；同一天同类已结算的胎不再算，同一件事已由 bsReproductiveCare 扣过的器官也不再扣
  const settled = new Set(events.filter((event) => FETAL_EVENT_KINDS[event.kind]?.group === 'organ' && Number(event.storyDayIndex) === today && event.content === content)
    .flatMap((event) => Object.keys(event.organs || {}).filter((id) => event.organs[id] < 0)));
  const organs = meta.group === 'harm' && !allOrNone && Object.keys(effects).length > 0
    ? damageOrgansByStrain(profile, fetuses, targets.filter((fetus) => !blocked.includes(fetus)), kind, magnitude, stage, strain, false, settled)
    : {};
  const organHit = Object.keys(organs).length > 0;

  const counted = Object.keys(effects).length > 0 || spared.length > 0;
  const sequence = (events.at(-1)?.sequence || 0) + 1;
  events.push({
    id: `${sequence}`,
    sequence,
    ...(source ? { source } : {}),
    time,
    minutesPassed,
    storyDayIndex: today,
    kind,
    ...(change ? { change } : {}),
    scope: hasIndex || meta.group === 'affinity' ? 'one' : 'all',
    embryoIds: targets.map((fetus) => fetus.embryoId),
    content,
    ...(args.pin === true ? { pin: true } : {}),
    effects,
    ...(pressure > 0 ? { pressure } : {}),
    ...(organHit ? { organs } : {}),
    ...(allOrNone && counted ? { allOrNone: true } : {}),
    counted,
  });
  pregnant.fetalEvents = events;
  compactFetalEvents(pregnant, chatState.reproductiveSettings, minutesPassed);
  profile.base = base;
  profile.pregnant = pregnant;

  const visible = fetuses.filter(isFetusKnownToCharacter);
  const label = (fetus) => (visible.includes(fetus) ? `第${visible.indexOf(fetus) + 1}胎` : '胎儿');
  const targetText = targets.length === 1 ? label(targets[0]) : '腹中胎儿';
  let summary = '';
  if (!counted) {
    summary = '';
  } else if (kind === 'shell') {
    summary = targetText + '的转卵倾向受到影响';
  } else if (meta.group === 'affinity') {
    summary = `${female}与${targetText}${meta.sign > 0 ? '更亲近了' : '疏远了'}（${describeFetalEventMagnitude(change)}）`;
  } else if (allOrNone) {
    summary = lost.length === 0 ? `${targetText}挺过了${describeFetalEventKind(kind)}（胚前期全有或全无：没有留下损伤）` : '';
  } else if (meta.group === 'harm') {
    summary = `${targetText}受到${describeFetalEventKind(kind)}影响（${describeFetalEventMagnitude(change)}）${pressure > 0 ? '，宫压随之升高' : ''}${organHit ? '，供养器官受损' : ''}`;
  } else {
    summary = `${targetText}得到${describeFetalEventKind(kind)}（${describeFetalEventMagnitude(change)}）`;
  }
  if (summary) profile.notify = { ...(profile.notify || {}), secondly: summary };
  // 全有或全无判死的胎当场结算：一胎没了另一胎还在就吸收，全没了就流产；流产免疫挡得住（健康回到见底线）
  if (lost.length) applyFetalHealthCrisis(profile, next.runtime || {}, female);
  next.profile = profile;
  chatState.characters[female] = next;
  if (!counted) {
    return { applied: true, message: `bsFetalEvent recorded for ${female}: ${getFetalEventToolKind(kind)} already counted today (or capped), so it has no further effect.` };
  }
  const partial = blocked.length > 0 ? ` ${blocked.length} fetus(es) already had ${kind} counted today.` : '';
  const verdict = allOrNone ? ` 胚前期全有或全无：${lost.length} 胎停止发育，${spared.length} 胎未受影响。` : '';
  return { applied: true, message: `bsFetalEvent applied to ${female}: ${getFetalEventToolKind(kind)}${change ? ` ${change}` : ''}.${partial}${verdict}` };
}

/**
 * 羊水增多／减少（1.7.5 补充）：一次性改羊水池的实际存量 V，不留持久变量，之后照原目标 T 自然趋近。
 * 幅度 = 池正常量 N × 轻 10%／中 25%／重 50%，方向由 kind 决定，下限 0；不动胎膜、健康、亲和与胎盘。
 * fetusIndex 指定可见胎所在的羊水池（共囊只算一次）；省略时每个羊水池各一次。孕中孕内胎、卵壳液、宫腔液、共生液不收。
 * 同一池同一天同类只结算一次（与其他胎儿事件同一防重）；sourceId 重放不重算
 */
function applyFluidFetalEvent(chatState, ctx) {
  const { female, next, profile, pregnant, fetuses, events, kind, meta, change, time, content, source, args, skip } = ctx;
  if (getCervicalSeal(profile) === null) return skip('not in a gestation stage.');
  if (args?.independentCause !== undefined && typeof args.independentCause !== 'boolean') return skip('independentCause must be a boolean.');
  const independent = args?.independentCause === true;
  ensureGestationFluidState(profile);
  const amniotic = getGestationPools(profile, { withTarget: false }).filter((pool) => pool.medium === 'amniotic');
  const hasIndex = args?.fetusIndex !== undefined && args?.fetusIndex !== null;
  let pools;
  if (hasIndex) {
    const target = resolveVisibleFetus(fetuses, args.fetusIndex);
    if (!target || !isImplantedFetus(target)) return skip('invalid fetusIndex.');
    if (getEnclosingHost(target, fetuses)) return skip('the fetus is enclosed inside another fetus; it has no amniotic pool of its own.');
    const pool = amniotic.find((item) => item.members.some((member) => member.embryoId === Number(target.embryoId)));
    if (!pool) return skip('the fetus is not in an amniotic pool (egg, uterine milk or symbiotic medium).');
    pools = [pool];
  } else {
    pools = amniotic;
  }
  if (!pools.length) return skip('no amniotic pool.');

  const minutesPassed = Math.max(0, Number(chatState.minutesPassed) || 0);
  const today = getStoryDayIndex(minutesPassed);
  const share = FETAL_EVENT_FLUID[getChangeMagnitude(change)] || 0;
  const effects = {};
  const changed = [];
  const blocked = [];
  const empty = [];
  const rupturedSkip = [];
  // 1.7.5 第四阶段：已破池的减量、本批刚破的池增减，外流与首湧已结算；独立原因（independentCause）才放行，完整池照算
  const justRuptured = new Set((profile.fluidRound?.ruptureIds || []).map(Number));
  for (const pool of pools) {
    const ids = pool.members.map((member) => String(member.embryoId));
    // 防重认池成员而非池键：共囊第一名娩出后只剩一胎，池键会从 s<囊> 变回 e<胎>，记录也挂在已离开的那胎上
    const sameToday = events.some((event) => event.origin !== 'routine' && event.kind === kind && event.counted !== false
      && Number(event.storyDayIndex) === today
      && Object.entries(event.effects || {}).some(([id, effect]) => ids.includes(id)
        || (Array.isArray(effect?.members) && effect.members.some((member) => ids.includes(String(member))))));
    if (sameToday) { blocked.push(pool); continue; }
    const fresh = pool.members.some((member) => justRuptured.has(member.embryoId));
    if (!independent && (fresh || (pool.ruptured && meta.sign < 0))) { rupturedSkip.push(pool); continue; }
    const wanted = meta.sign * share * pool.normal;
    const after = Math.max(0, pool.volume + wanted);
    const delta = Math.round((after - pool.volume) * 10) / 10;
    if (delta === 0) { empty.push(pool); continue; }
    rebalanceFluidPool(profile, pool.key, after);
    addFluidRoundAmount(profile, 'adjust', { key: pool.key, medium: pool.medium, embryoIds: pool.members.map((member) => member.embryoId) }, after - pool.volume);
    effects[ids[0]] = { fluidMl: delta, pool: pool.key, members: ids.map(Number), ...(after === 0 && pool.volume + wanted < 0 ? { floored: true } : {}) };
    changed.push(pool);
  }

  const counted = changed.length > 0;
  const sequence = (events.at(-1)?.sequence || 0) + 1;
  events.push({
    id: `${sequence}`, sequence, ...(source ? { source } : {}), time, minutesPassed, storyDayIndex: today, kind, change,
    scope: hasIndex ? 'one' : 'all',
    embryoIds: pools.flatMap((pool) => pool.members.map((member) => member.embryoId)),
    content, ...(args.pin === true ? { pin: true } : {}), effects, counted,
  });
  pregnant.fetalEvents = events;
  compactFetalEvents(pregnant, chatState.reproductiveSettings, minutesPassed);
  const effectOf = (pool) => effects[String(pool.members[0].embryoId)];
  // 工具回传只点名看得见的池（可见序号）；未察觉胎的池照算但不写进回传，免得透露身份
  const named = (list) => list.map((pool) => getFluidPoolLabel(profile, pool.members.map((member) => member.embryoId))).filter(Boolean).join('、');
  // 敘事只说看得见、真的变了的池；只有未察觉胎的池变了就不发
  const shown = changed.filter((pool) => getFluidPoolLabel(profile, pool.members.map((member) => member.embryoId)));
  if (shown.length) {
    const visibleSacs = pools.filter((pool) => getFluidPoolLabel(profile, pool.members.map((member) => member.embryoId))).length;
    const who = shown.length === 1 && visibleSacs > 1 ? `${getFluidPoolLabel(profile, shown[0].members.map((member) => member.embryoId))}的` : '';
    const floored = shown.some((pool) => effectOf(pool).floored) ? '，已见底' : '';
    profile.notify = { ...(profile.notify || {}), secondly: `${who}羊水${meta.sign > 0 ? '增多' : '减少'}了（${describeFetalEventMagnitude(change)}）${floored}` };
  }
  profile.pregnant = pregnant;
  next.profile = profile;
  chatState.characters[female] = next;
  const notes = [
    named(blocked) ? `${named(blocked)} already had ${kind} counted today` : '',
    named(empty) ? `${named(empty)} already at 0 mL, nothing to remove` : '',
    named(rupturedSkip) ? `${named(rupturedSkip)} ruptured (outflow and the first gush are already settled; pass independentCause=true only for a separate cause)` : '',
  ].filter(Boolean).join('; ');
  if (!counted) {
    return { applied: true, message: `bsFetalEvent recorded for ${female}: ${kind} has no effect${notes ? ` (${notes})` : ''}.` };
  }
  const detail = changed.map((pool) => {
    const label = getFluidPoolLabel(profile, pool.members.map((member) => member.embryoId));
    return label ? `${label} ${effectOf(pool).fluidMl > 0 ? '+' : ''}${effectOf(pool).fluidMl} mL${effectOf(pool).floored ? '（见底）' : ''}` : '';
  }).filter(Boolean).join('，');
  return { applied: true, message: `bsFetalEvent applied to ${female}: ${kind} ${change}${detail ? `（${detail}）` : ''}.${notes ? ` Not changed: ${notes}.` : ''}` };
}

/**
 * 高潮排卵的冷却：月经期与产后恢复整个重置；进入黄体期时额外刷新一次。
 * 所以每个周期有两次机会：黄体期以前一次（含排卵期），黄体期一次——
 * 后者可以趁排卵期受精后再多怀几胎，没受精的卵也会带进孕早期，留给异期受孕。
 */
function nextOrgasmOvulationCooldown(stage, cooldown = {}) {
  if (shouldResetOrgasmOvulation(stage)) return { orgasmOvulationUsed: false, lutealOrgasmRefreshed: false };
  if (stage === '黄体期' && !cooldown.lutealOrgasmRefreshed) return { orgasmOvulationUsed: false, lutealOrgasmRefreshed: true };
  return {
    orgasmOvulationUsed: Boolean(cooldown.orgasmOvulationUsed),
    lutealOrgasmRefreshed: Boolean(cooldown.lutealOrgasmRefreshed),
  };
}

/** 乏情期诱发排卵：子宫要灌满（与子宫图「灌满」同一判定），且至少八成是异种精液 */
export const DORMANCY_OVULATION_FOREIGN_SHARE = 0.8;

/** 物理灌满与血统占比读取同一份残留；实验池的父方汇总不代表每笔种族快照。 */
function getPhysicalSpermSources(profile) {
  const base = profile?.base || {};
  return Array.isArray(base.spermContacts) ? base.spermContacts : [];
}

/**
 * 子宫里异种精液的占比。每份精液按「精方与卵方血统不重叠的份额」计入：
 * 纯种异族全算、半精灵射入精灵算一半；衍生类型（[血族]精灵）与子项（兽耳族-猫）只看基种族，算同族。
 */
export function getForeignSemenShare(profile) {
  const base = profile?.base || {};
  const own = new Map(getWeightedRaceParts(base.race, base.bloodline).map((part) => [part.name, part.weight]));
  let total = 0;
  let foreign = 0;
  for (const sperm of getPhysicalSpermSources(profile)) {
    const value = Math.max(0, Number(sperm?.value) || 0);
    if (value <= 0) continue;
    const overlap = getWeightedRaceParts(sperm.race, sperm.bloodline)
      .reduce((sum, part) => sum + Math.min(part.weight, own.get(part.name) || 0), 0);
    total += value;
    foreign += value * Math.max(0, 1 - overlap);
  }
  return total > 0 ? foreign / total : 0;
}

export function canDormancyOvulate(profile) {
  const total = getPhysicalSpermSources(profile).reduce((sum, item) => sum + Math.max(0, Number(item?.value) || 0), 0);
  if (total <= 0 || total < getCharacterSemenCapacity(profile) - 1e-6) return false;
  return getForeignSemenShare(profile) >= DORMANCY_OVULATION_FOREIGN_SHARE - 1e-9;
}

/** 一次高潮排卵：冷却中、假孕期，或乏情期没被异种精液灌满时不触发；排出 0 颗也算用掉这次机会 */
function applyEggGain(profile, amount) {
  const nextAmount = Math.max(0, Math.floor(Number(amount) || 0));
  const base = profile.base || {};
  const cooldown = profile.cooldown || {};
  const stage = String(base.stage || '');
  if (stage === '假孕期' || cooldown.orgasmOvulationUsed) return { applied: false };
  if (stage === DORMANCY_STAGE && !canDormancyOvulate(profile)) return { applied: false };
  if (nextAmount > 0) {
    base.eggs = clampNumber(base.eggs, 0, 999, 0) + nextAmount;
    base.uterinePressure = clampNumber(base.uterinePressure, 0, 999, 0) + 2;
  }
  return { applied: true };
}

/** 额外排卵倾向的每一颗，以「当前活力 ÷ 活力上限」的机率排出：累垮时高潮也排不太出卵 */
/**
 * 高潮时正在插入的对象若是契合度最高的那位，每颗卵的排出机率（活力比例）再 ×(1 + 0.5 × 契合度)，上限 1。
 * 回传那位对象与契合度；不是最熟悉的身体就是 null。
 */
function getOrgasmFamiliarPartner(profile, { minutesPassed = 0, reproductiveSettings = null } = {}) {
  const base = profile?.base || {};
  const source = String(base.penetrationSource || '').trim();
  if (!source || !['inserted', 'spent'].includes(base.penetrationState)) return null;
  const top = getIntimacyRanking(profile, { minutesPassed, reproductiveSettings })[0];
  return top && top.name === source && top.fit > 0 ? { name: source, fit: top.fit } : null;
}

function rollOrgasmOvulationEggs(profile, random = Math.random, familiar = null) {
  const tendency = Math.max(0, Math.round(clampNumber(profile?.bio?.orgasmOvulationAmount, 0, 100, 1)));
  const vitalityCap = Math.max(1, getVitalityInitByLevel(profile?.base?.vitalityLevel));
  const vitalityRatio = clampNumber(clampNumber(profile?.base?.vitality, 0, 9999, vitalityCap) / vitalityCap, 0, 1, 1);
  const ratio = Math.min(1, vitalityRatio * (1 + 0.5 * (familiar?.fit || 0)));
  let eggs = 0;
  for (let index = 0; index < tendency; index += 1) if (random() < ratio) eggs += 1;
  return eggs;
}

function maybeTriggerOrgasmOvulation(character, intimacyOptions = {}) {
  const next = character;
  const profile = next.profile || {};
  const cooldown = profile.cooldown || {};
  const bio = profile.bio || {};
  const base = profile.base || {};
  const notify = profile.notify || {};

  const currentLibido = clampNumber(base.libido, 0, 9999, 0);
  const libidoCap = getLibidoCap(profile);
  if (currentLibido < libidoCap || cooldown.orgasmOvulationUsed) return false;
  // 没有额外排卵倾向的物种（如精灵）不会因高潮排卵
  if (Math.round(clampNumber(bio.orgasmOvulationAmount, 0, 100, 1)) <= 0) return false;

  const familiar = getOrgasmFamiliarPartner(profile, intimacyOptions);
  const amount = rollOrgasmOvulationEggs(profile, Math.random, familiar);
  const familiarNote = familiar ? `（与身体最熟悉的 ${familiar.name} 交合，更容易排卵）` : '';
  if (!applyEggGain(profile, amount).applied) return false;
  if (amount > 0) setVisualCue(profile, 'ovulation');
  base.libido = 0;
  profile.cooldown = { ...cooldown, orgasmOvulationUsed: true };
  profile.notify = {
    ...notify,
    secondly: amount > 0
      ? `${next.name}${String(base.stage || '') === DORMANCY_STAGE ? '在乏情期被异种精液灌满，' : ''}因高潮而额外排卵${amount > 1 ? ` ${amount} 颗` : ''}${familiarNote}，性欲归零`
      : `${next.name}达到高潮，但体力不济，这次没有额外排卵，性欲归零`,
  };
  return true;
}

/** 活动周期：卵泡、排卵、黄体、月经四期，不含乏情 */
function getActiveMenstrualCycleLength(profile) {
  const total = MENSTRUAL_STAGES
    .filter((stage) => stage !== DORMANCY_STAGE)
    .reduce((sum, stage) => sum + (getStageLimit(profile, stage) || 0), 0);
  return Math.max(1, total || 28);
}

export function getDormancyDays(profile) {
  return clampNumber(profile?.bio?.dormancyDays, 0, DORMANCY_DAYS_MAX, 0);
}

/** 每个繁殖季连续几轮活动周期才乏情；混血加权后可能不是整数，四舍五入 */
export function getSeasonCycles(profile) {
  return Math.round(clampNumber(profile?.bio?.seasonCycles, 1, SEASON_CYCLES_MAX, 1));
}

/**
 * 月经结束、要进乏情期时才数这一轮：本季还没跑满 seasonCycles 轮就直接回卵泡期，
 * 跑满了才乏情并把计数归零。base.seasonCycle 是本季已经跑完的轮数。
 */
function nextStageAfterMenstruation(profile) {
  const base = profile.base || {};
  const done = Math.max(0, Math.floor(Number(base.seasonCycle) || 0)) + 1;
  if (getDormancyDays(profile) > 0 && done < getSeasonCycles(profile)) {
    base.seasonCycle = done;
    return '卵泡期';
  }
  base.seasonCycle = 0;
  return DORMANCY_STAGE;
}

/**
 * 两种推进方式共用唯一的月经后继规则；仅在实际消费阶段边界时调用。
 * 月经结束会更新 seasonCycle；零天乏情直接跳过，不创建另一次季节计数。
 */
export function getNextMenstrualStage(profile, stage) {
  if (!MENSTRUAL_STAGES.includes(stage)) return null;
  const next = stage === '月经期' ? nextStageAfterMenstruation(profile)
    : MENSTRUAL_STAGES[(MENSTRUAL_STAGES.indexOf(stage) + 1) % MENSTRUAL_STAGES.length];
  return next === DORMANCY_STAGE && getStageLimit(profile, next) === 0
    ? getNextMenstrualStage(profile, next) : next;
}

function buildTimeTick(character, addedMinutes) {
  const runtime = character?.runtime || {};
  const dayCarryMinutes = clampNumber(runtime.dayCarryMinutes, 0, 24 * 60, 0);
  const hourCarryMinutes = clampNumber(runtime.hourCarryMinutes, 0, 60, 0);
  const lifestyleWeekCarryMinutes = clampNumber(runtime.lifestyleWeekCarryMinutes, 0, 7 * 24 * 60, 0);
  const totalDayMinutes = dayCarryMinutes + addedMinutes;
  const totalHourMinutes = hourCarryMinutes + addedMinutes;
  const totalLifestyleWeekMinutes = lifestyleWeekCarryMinutes + addedMinutes;
  return {
    deltaMinutes: addedMinutes,
    deltaDays: addedMinutes / (24 * 60),
    passedDays: Math.floor(totalDayMinutes / (24 * 60)),
    passedHours: Math.floor(totalHourMinutes / 60),
    passedLifestyleWeeks: Math.floor(totalLifestyleWeekMinutes / (7 * 24 * 60)),
    nextRuntime: {
      dayCarryMinutes: totalDayMinutes % (24 * 60),
      hourCarryMinutes: totalHourMinutes % 60,
      lifestyleWeekCarryMinutes: totalLifestyleWeekMinutes % (7 * 24 * 60),
    },
  };
}

const DIARY_REMINDER = '已跨入新的一天；若角色有值得沉淀的经历、心境、关系或身体变化，可调用 bsWriteDiary 写入主观日记';

export function withoutDiaryReminder(notify) {
  const text = String(notify?.thirdly || '');
  if (!text.includes(DIARY_REMINDER)) return notify;
  return { ...notify, thirdly: text.replaceAll(DIARY_REMINDER, '').split('；').filter(Boolean).join('；') };
}

function appendNotifyReminder(notify, message) {
  const current = String(notify?.thirdly || '').trim();
  notify.thirdly = current ? `${current}；${message}` : message;
}

/** 卵源这一轮的卵子品质（代孕、注卵的人造卵源档案用）；没有就不带，照一般 */
function eggQualityOf(character) {
  const base = character?.profile?.base;
  if (!base) return {};
  return {
    ...(base.eggQuality !== undefined ? { eggQuality: base.eggQuality } : {}),
    ...(base.cycleEggQuality !== undefined ? { cycleEggQuality: base.cycleEggQuality } : {}),
  };
}

/** 着床失败率（1.5.3）：照这批胚胎的卵子品质快照取平均；旧胎儿没有快照时照母体这一轮 */
function getImplantationFailChance(profile, fetuses) {
  const list = Array.isArray(fetuses) ? fetuses : [];
  const fallback = profile?.base?.cycleEggQuality ?? profile?.base?.eggQuality ?? 1;
  const qualities = list.map((fetus) => normalizeEggQuality(fetus?.eggQuality ?? fallback));
  const mean = qualities.length ? qualities.reduce((sum, value) => sum + value, 0) / qualities.length : normalizeEggQuality(fallback);
  return implantationFailChance(mean * fertilityMultiplier(profile));
}

export function getStageLimit(profile, stage) {
  if (stage === DORMANCY_STAGE) {
    // 繁殖季定锚（1.5.2）：进乏情那刻算好「到下一个繁殖季开始还有几天」，存在 base.seasonDormancyDays
    const anchored = Number(profile?.base?.seasonDormancyDays);
    return Number.isFinite(anchored) && anchored >= 0 && getDormancyDays(profile) > 0 ? anchored : getDormancyDays(profile);
  }
  if (MENSTRUAL_STAGE_DAYS[stage]) {
    const ratio = clampNumber(profile?.bio?.menstrualLengthRatio, 0.1, 20, 1);
    // 这一轮的长度系数（1.5.3）：开新一轮时照这一轮的卵子品质掷，这一轮内不变
    const factor = clampNumber(profile?.base?.cycleLengthFactor, 0.5, 1.5, 1);
    return Math.max(1, MENSTRUAL_STAGE_DAYS[stage] * ratio * factor);
  }
  if (stage === '产后恢复') return clampNumber(profile?.bio?.recoveryDays, 0, 9999, 56);
  return null;
}

/** Shared read-only limit for the engine and progress UI; pseudo age uses actual days. */
export function getPseudoPregnancyLimit(profile) {
  const days = profile?.pregnant?.pseudoDurationDays;
  if (Number.isInteger(days) && days >= 1 && days <= 84) return days;
  // 上限仍照 1.7.6 以前的 30 倍：假孕不是真的妊娠，不跟着新的有效孕速上限拉长
  return Math.max(1, 84 * clampNumber(getGestationEffectiveSpeed(profile), GESTATION_SPEED_MIN, PRODROMAL_GESTATION_SPEED_MAX, 1));
}

/**
 * 繁殖季定锚（1.5.2）：聊天历法给这个物种设了繁殖季开始日时，乏情期一律到下一个开始日为止，
 * 同族的人自然同步。atMinutes＝要进乏情（或乏情开始）的那一刻；没有锚点、没有乏情期就拿掉覆盖，照物种天数。
 */
export function applySeasonAnchor(profile, atMinutes) {
  const base = profile?.base;
  if (!base || !Number.isFinite(Number(atMinutes))) return;
  const calendar = getActiveCalendar();
  const anchor = getDormancyDays(profile) > 0 ? getBreedingAnchor(calendar, getBaseRaceName(base.race || '')) : null;
  const next = anchor ? nextAnchorMinutes(calendar, anchor, Number(atMinutes)) : null;
  if (next === null) {
    delete base.seasonDormancyDays;
    return;
  }
  base.seasonDormancyDays = Math.max(0, (next - Number(atMinutes)) / 1440);
  // 繁殖季已经过了（例如季内怀孕、季外才生完，产后恢复结束时早已不是繁殖季）：
  // 这次月经结束直接乏情到明年开季，不在季外补跑剩下的轮数。季长＝季内轮数 × 活动周期，留半轮宽限
  const previous = previousAnchorMinutes(calendar, anchor, Number(atMinutes));
  const cycleDays = getActiveMenstrualCycleLength(profile);
  const seasonDays = getSeasonCycles(profile) * cycleDays;
  if (previous !== null && (Number(atMinutes) - previous) / 1440 > seasonDays + cycleDays / 2) {
    base.seasonCycle = Math.max(0, getSeasonCycles(profile) - 1);
  }
}

/**
 * 开新一轮（进卵泡期）时掷「这一轮的卵」（1.5.3）：品质与周期长度系数同一次掷。
 * 当下活力见底、情压爆表才往下拉；种子用开轮那一刻与角色资料，重新追踪同一段结果相同。
 */
export function startNewCycle(profile, atMinutes = null) {
  const base = profile?.base;
  if (!base) return;
  const vitalityCap = Math.max(1, getVitalityInitByLevel(base.vitalityLevel));
  const stressCap = Math.max(1, getPsyStressInitByLevel(base.psyStressLevel) * 2);
  const rolled = rollCycleEgg(base.eggQuality, {
    vitality: base.vitality, vitalityCap, psyStress: base.psyStress, stressCap,
    seed: `${Number.isFinite(Number(atMinutes)) ? Math.round(Number(atMinutes)) : '?'}|${base.race || ''}|${Number(base.age) || 0}|${base.eggQuality ?? 1}`,
  });
  base.cycleEggQuality = normalizeEggQuality(rolled.quality * fertilityMultiplier(profile, atMinutes));
  base.cycleLengthFactor = getActiveReproEffect(profile, 'regulate', atMinutes) ? 1 : rolled.lengthFactor;
}

/**
 * 自然假孕（1.7.6）：黄体期要转月经时判一次，只看这一轮新形成或重新确认的「怀疑／相信怀孕」。
 * 抽值由混合池种子与周期轮次推出，读档、重新追踪、把时间拆开推都一样；抽过就用掉这一轮的资格。
 * 回传假孕天数，没进就 0。
 */
function drawNaturalPseudoPregnancy(profile, { startingSexDays, passedDays }) {
  const base = profile.base || {};
  if ((profile.pregnant?.fetuses || []).length) return 0;
  const chance = getPseudoPregnancyChance(profile, {
    stressRatio: clampNumber(base.psyStress, 0, 9999, 0) / Math.max(1, getPsyStressInitByLevel(base.psyStressLevel) * 2),
    recentSex: typeof startingSexDays === 'number' && startingSexDays >= 0 && startingSexDays + passedDays < getActiveMenstrualCycleLength(profile),
  });
  if (profile.belief) delete profile.belief.cycle_;
  if (!(chance > 0)) return 0;
  const cycle = Number(profile.cognitionCycle) || 0;
  const draw = (role) => pooledFetusRandom(base.spermPool?.seed, `pseudo:${cycle}:${role}`)();
  return draw('hit') < chance ? drawPseudoDuration(draw('band'), draw('day')) : 0;
}

/** 假孕结束或成真：拿掉假孕自己的栏位；识别码由呼叫端决定要不要交给真孕 */
function clearPseudoPregnancy(pregnant) {
  delete pregnant.pseudoDurationDays;
  delete pregnant.pseudoNatural;
  delete pregnant.pseudoKey;
}

/** 按原始 carry 计实际阶段跨度，不让着床前的时间重复计入孕期批量副作用。 */
function pooledSpanTick(tick, spans, runtime, predicate) {
  const from = tick.nowMinutes - tick.deltaMinutes;
  const selected = spans.filter((span) => predicate(span.stage));
  const count = (period, carry) => selected.reduce((total, span) => total
    + Math.floor((carry + span.toMinute - from) / period)
    - Math.floor((carry + span.fromMinute - from) / period), 0);
  const deltaMinutes = selected.reduce((total, span) => total + span.toMinute - span.fromMinute, 0);
  return { ...tick, deltaMinutes, deltaDays: deltaMinutes / 1440,
    passedHours: count(60, Number(runtime.hourCarryMinutes) || 0),
    passedDays: count(1440, Number(runtime.dayCarryMinutes) || 0),
    passedLifestyleWeeks: count(10080, Number(runtime.lifestyleWeekCarryMinutes) || 0) };
}

/** 共有孕期副作用一次消费真实跨度，不因终点刚换阶段而吞掉前段。 */
function applyPooledPregnancyBatch(profile, tick, plan, runtime, isHere, name, notify, healthStartWeek = null) {
  const pregnancy = (stage) => PREGNANCY_STAGES.includes(stage) || stage === '产兆前驱' || LABOR_STAGES.includes(stage);
  const active = pooledSpanTick(tick, plan.spans, runtime, pregnancy);
  if (active.deltaMinutes <= 0) return;
  settleNourishmentSpan(profile, plan.spans.find(span => pregnancy(span.stage))?.effectiveDaysStart, isHere, healthStartWeek);
  releaseExpiredCompressions(profile, Number(tick.nowMinutes) || 0);
  sampleFetalLife(profile, tick, active.deltaMinutes, isHere);
  syncFetalHealthWeeks(profile, isHere, healthStartWeek);
  updateFetalEnergyDrain(profile);
  updateDerivedTypeProgress(profile, active);
  revealSuperfetationFetuses(profile, name, notify);
  if (isHere) applyHourlyPregnancyMetabolism(profile, { ...active, pregnantFromStart: pregnancy(plan.spans[0]?.stage) });
  const inFrame = (predicate, consume, endClock = false) => {
    const spans = plan.spans.filter((span) => predicate(span.stage));
    if (!spans.length) return;
    const part = pooledSpanTick(tick, spans, runtime, () => true);
    const frame = spans.at(-1);
    const savedStage = profile.base.stage;
    const savedDays = profile.pregnant.effectivePregnantDays;
    profile.base.stage = frame.stage;
    if (endClock) profile.pregnant.effectivePregnantDays = frame.effectiveDaysEnd;
    try { consume(part); }
    finally { profile.base.stage = savedStage; profile.pregnant.effectivePregnantDays = savedDays; }
  };
  inFrame((stage) => PREGNANCY_STAGES.includes(stage) && !isFirstTrimesterStage(stage),
    (part) => updateFetalPositions(profile, part, name));
  inFrame((stage) => LABOR_CLOCK_STAGES.includes(stage), (part) => applyTermPressure(profile, part, name), true);
  inFrame((stage) => stage === '延产期', (part) => regenerateExtensionAmnion(profile, part));
  inFrame((stage) => PREGNANCY_STAGES.includes(stage), (part) => regenerateMedicatedAmnion(profile, part));
}

/** 胎儿守护：母体在场、父方开了守护且在场的胎儿，按经过的小时回复健康（只回到平稳） */
function applyFetalGuard(profile, tick) {
  const guardOf = tick?.guardingSireOf;
  if (typeof guardOf !== 'function' || !(tick.passedHours > 0)) return;
  for (const fetus of Array.isArray(profile?.pregnant?.fetuses) ? profile.pregnant.fetuses : []) {
    if (!isImplantedFetus(fetus) || !guardOf(fetus)) continue;
    normalizeFetalHealthFields(fetus);
    applyFetalGuardRegen(fetus, tick.passedHours);
  }
}

/** 体内感温（1.8.2）：照她身边的冷热与各胎自己走过的孕程累计；产兆前驱多走的那一小段另外接在后面 */
function accrueWombHeat(profile, spans, laborTick, envHeat) {
  const fetuses = (Array.isArray(profile.pregnant?.fetuses) ? profile.pregnant.fetuses : []).filter((fetus) => isImplantedFetus(fetus));
  if (!fetuses.length) return;
  for (const fetus of fetuses) {
    if (!fetus.thermalSex && isSexSetByHeat(fetus)) startThermalSex(fetus, ensurePregnancyKey(profile.pregnant) || profile.pregnant.pregnancyKey);
  }
  const warmed = fetuses.filter((fetus) => fetus.thermalSex);
  if (!warmed.length) return;
  const calendar = getActiveCalendar();
  const parts = spans.map((span) => ({ fromMinute: span.fromMinute, toMinute: span.toMinute, from: span.effectiveDaysStart, to: span.effectiveDaysEnd }));
  if (laborTick.prodromalMinutes > 0) {
    const fromMinute = Number(laborTick.nowMinutes) - laborTick.deltaMinutes;
    parts.push({ fromMinute, toMinute: fromMinute + laborTick.prodromalMinutes, from: Math.max(0, ...parts.map((part) => part.to || 0)), to: Number(profile.pregnant.effectivePregnantDays) || 0 });
  }
  for (const fetus of warmed) {
    const conceivedAt = Number(fetus.conceivedAtDays) || 0;
    for (const part of parts) accrueThermalSex(fetus, { fromMinute: part.fromMinute, toMinute: part.toMinute, fromDay: part.from - conceivedAt, toDay: part.to - conceivedAt }, calendar, envHeat);
  }
}

function applyTimeToCharacter(character, tick) {
  const next = cloneValue(character);
  snapshotOriginalPregnancyBio(next);
  const profile = next.profile || {};
  profile.__runtimeRef = next.runtime || {};
  const base = profile.base || {};
  const pregnant = profile.pregnant || {};
  const notify = {
    firstly: '',
    secondly: '',
    thirdly: '',
  };
  profile.notify = notify;
  const cooldown = profile.cooldown || {};
  const deltaDays = tick.deltaDays;
  const isHere = base.isHere !== false;

  let stage = String(base.stage || '');
  let days = clampNumber(base.days, 0, 9999, 0);
  let stageChanged = false;
  let enteredFollicular = false;
  const oldStage = stage;

  if (deltaDays <= 0) return { character: next, stageChanged: false, oldStage, newStage: stage };
  // 还插着、还没射：剑太大就随抽送的时间加重宫脱（1.8.0）。算在这段时间的开头，之后照常回复
  const thrusting = { vaginal: base.penetrationState === 'inserted', anal: base.analPenetration?.state === 'inserted' };
  if (thrusting.vaginal || thrusting.anal) {
    notify.secondly = settleThrust(profile, next.name, { passed: tick.deltaMinutes }, Math.max(0, Number(tick.nowMinutes) - tick.deltaMinutes), thrusting);
  }
  wombClockMinutes = Math.max(0, Number(tick.nowMinutes) || 0);
  laborDayLag = 0;
  decayAssistPainBoost(profile, tick.deltaMinutes);
  decayReproPainBoost(profile, tick.deltaMinutes);
  dropInvalidBoons(profile);
  noteExpiredSpeedStates(profile, next.name, Number(tick.nowMinutes) - tick.deltaMinutes);
  const needBefore = { boon: profile.pregnant?.boons?.need || null, speed: getNeedSpeed(profile) };
  advanceDerivedTransforming(profile, tick, next.name);

  // 胎儿健康的周结算起点：这一刻已在妊娠中才有意义；这一步才著床的从著床当下起算
  const healthStartWeek = isPregnancyStage(stage) || stage === '产兆前驱'
    ? gestationWeekOf(clampNumber(profile.pregnant?.effectivePregnantDays, 0, 9999, 0)) : null;
  // 生殖时间线（共池＋事件积分）先把周期、孕程、受精与着床按真实边界推进到底，其他系统再按段结算
  const plan = processPooledConception(profile, tick, notify, next.name);
  beginNeedClock(profile, tick, needBefore, plan.spans);
  // 1.7.5 第四阶段：孕液时钟（事件前先结清到事件时点）
  if (GESTATION_STAGES.includes(String(base.stage || stage))) beginFluidClock(profile, plan.spans);
  stage = String(base.stage || stage);
  const pregnancyTick = pooledSpanTick(tick, plan.spans, next.runtime || {}, (value) => PREGNANCY_STAGES.includes(value));
  const laborTick = pooledSpanTick(tick, plan.spans, next.runtime || {},
    (value) => value === '产兆前驱' || LABOR_STAGES.includes(value));
  // 这次推进里产程开始前过了几小时
  laborTick.leadHours = Math.max(0, (Number(laborTick.nowMinutes) - laborTick.deltaMinutes - (Number(tick.nowMinutes) - tick.deltaMinutes)) / 60);
  days = Math.max(0, Number(base.days) || 0);
  enteredFollicular = plan.enteredFollicular;
  if (Array.isArray(pregnant.fetuses) && pregnant.fetuses.length > 0 && isPregnancyStage(stage)) {
    applyPregnancyPhysiology(profile, next.runtime || {});
  }
  // 在周结算之前回复，这一段时间里的守护才挡得住这次结算的见底检查
  if (isHere && (isPregnancyStage(stage) || stage === '产兆前驱' || LABOR_STAGES.includes(stage))) applyFetalGuard(profile, tick);
  if (stage === '产兆前驱') {
    // 前驱走完就进产程，孕日停在那一刻；多出来的时间不再加（和逐小时推进相同）
    const laborSpeed = getLaborSpeed(profile);
    laborTick.prodromalMinutes = laborSpeed > 0
      ? Math.min(laborTick.deltaMinutes, clampNumber(pregnant.prodromalRemainingHours, 0, 9999, getProdromalInitialHours(profile)) / laborSpeed * 60)
      : laborTick.deltaMinutes;
    const prodromalDays = laborTick.prodromalMinutes / 1440;
    pregnant.pregnantDays = snapWholeDay(clampNumber(pregnant.pregnantDays, 0, 9999, 0) + prodromalDays);
    pregnant.effectivePregnantDays = snapWholeDay(clampNumber(pregnant.effectivePregnantDays, 0, 9999, 0)
      + prodromalDays * clampNumber(getGestationEffectiveSpeed(profile), 0, PRODROMAL_GESTATION_SPEED_MAX, 1));
  }
  accrueWombHeat(profile, plan.spans, laborTick, tick.envHeat);
  applyPooledPregnancyBatch(profile, tick, plan, next.runtime || {}, isHere, next.name, notify, healthStartWeek);

  if (MENSTRUAL_STAGES.includes(stage)) {
    // 周期的阶段与天数已由生殖时间线推进
    stageChanged = stage !== oldStage;
  } else if (PREGNANCY_STAGES.includes(stage)) {
    stageChanged = stage !== oldStage;
    base.stage = stage;
    base.days = days;
    if (stage === '延产期') {
      if (clampNumber(pregnant.effectivePregnantDays, 0, 9999, 0) >= clampNumber(pregnant.extensionUntilDays, 0, 9999, 0)) {
        enterProdromalStage(profile, next.name, '延产期', `${next.name}的延产期已满，开始出现分娩前兆；若要再延产，需在产兆前驱期间使用延产手段`);
        stage = String(base.stage || stage);
        days = clampNumber(base.days, 0, 9999, 0);
        stageChanged = true;
      }
    }
    // 第六阶段：先把孕液与封闭度结清到这轮终点，门槛折扣与早期松动风险读的是推时后的封闭度
    if (PREGNANCY_STAGES.includes(stage) && profile.__fluidClock) settleFluidUntil(profile, profile.__fluidClock.end);
    if (PREGNANCY_STAGES.includes(stage) && profile.__fluidClock) noticeEarlySealWarning(profile, next.name);
    if ((stage === '孕中期' || SEAL_PRETERM_ROLL_STAGES.has(stage)) && maybeStartSealPretermOnset(profile, next.name, isHere, next.runtime)) {
      stage = String(base.stage || stage);
      days = clampNumber(base.days, 0, 9999, 0);
      stageChanged = true;
    }
    applyRejectionCrisisTick(profile, tick, next.name);
    const pressureCrisis = isHere && PREGNANCY_STAGES.includes(stage)
      ? applyPressureCrisis(profile, next.runtime || {}, next.name, tick)
      : { changed: false, warned: false };
    if (pressureCrisis.changed) {
      stage = String(base.stage || stage);
      days = clampNumber(base.days, 0, 9999, 0);
      stageChanged = true;
    }
    syncFetalHealthWeeks(profile, isHere, healthStartWeek);
    const healthCrisis = isHere && PREGNANCY_STAGES.includes(stage)
      ? applyFetalHealthCrisis(profile, next.runtime || {}, next.name)
      : { changed: false };
    if (healthCrisis.changed) {
      stage = String(base.stage || stage);
      days = clampNumber(base.days, 0, 9999, 0);
      stageChanged = stageChanged || stage !== oldStage;
    }
    if (!isHere && maybeStartOffscreenLabor(profile, next.name)) {
      stage = String(base.stage || stage);
      days = clampNumber(base.days, 0, 9999, 0);
      stageChanged = true;
    } else if (isHere && !pressureCrisis.warned && maybeStartLabor(profile, pregnancyTick, next.name)) {
      stage = String(base.stage || stage);
      days = clampNumber(base.days, 0, 9999, 0);
      stageChanged = true;
    }
  } else if (['产后恢复', '假孕期'].includes(stage)) {
    // 这两种阶段的时钟和出口已由生殖时间线完成，其他系统仍在下方批量结算。
  } else if (stage === WOMB_RETURN_STAGE) {
    const finished = advanceWombReturn(profile, deltaDays, next.name, notify);
    stage = String(base.stage || stage);
    days = clampNumber(base.days, 0, 9999, 0);
    stageChanged = stageChanged || finished || stage !== oldStage;
  } else if (stage === '产兆前驱') {
    const laborChanged = processLabor(profile, laborTick, next.name);
    stage = String(base.stage || stage);
    days = clampNumber(base.days, 0, 9999, 0);
    stageChanged = stageChanged || laborChanged || stage !== oldStage;
  } else if (LABOR_STAGES.includes(stage)) {
    const laborChanged = processLabor(profile, laborTick, next.name);
    stage = String(base.stage || stage);
    days = clampNumber(base.days, 0, 9999, 0);
    stageChanged = stageChanged || laborChanged || stage !== oldStage;
  } else if (stage === '无经期' || stage === '未激活') {
    days += deltaDays;
  } else {
    // 未知阶段。这里不会让角色卡死——applyTimeToCharacter 结尾一定会过
    // syncCharacterStageFromProfile，不在它保留清单里的阶段会被重设成月经阶段。
    // 真正会卡住的是另一种组合：阶段已加进 state.js 的保留清单、却忘了在这里
    // 加推进分支，那它就会被保留下来又永远不前进。警告是为了照出这一种。
    days += deltaDays;
    if (!reportedUnknownStages.has(stage)) {
      reportedUnknownStages.add(stage);
      console.warn(`[BS BioTracker] 阶段「${stage}」没有对应的推进分支；若它同时在 state.js 的保留清单内，将永远停在原地。`);
    }
  }

  // 1.7.5：孕液与宫颈封闭度逐段结算（阶段与产程分支都跑完后，用这一轮的真实跨度）
  const fluidOutcome = profile.__fluidClock && profile.pregnant ? finishFluidClock(profile) : null;
  delete profile.__fluidClock;
  const laborCuts = profile.__laborCuts;
  delete profile.__laborCuts;
  // 伴孕反应照她这一轮真正走过的阶段判定（passTimeMinutes 全员推完后一起算）
  tick.stageSpans = applyLaborCutsToSpans(plan.spans, laborCuts);
  if (GESTATION_STAGES.includes(stage) && profile.pregnant) {
    if (fluidOutcome) noticeGestationFluid(profile, fluidOutcome, next.name, tick);
    else applyGestationFluidTick(profile, applyLaborCutsToSpans(plan.spans, laborCuts), next.name, tick);
    if (stage === '第二产程' || stage === '第三产程') profile.pregnant.cervicalSeal = 0;
    if (profile.pregnant !== pregnant) pregnant.cervicalSeal = profile.pregnant.cervicalSeal;
  } else if (fluidOutcome) {
    // 这轮里妊娠走完（进产后恢复等）：手机本轮摘要仍记下流失，不发敘事
    recordFluidRoundOutcome(profile, fluidOutcome, tick);
  }

  if (base.latestSexDays !== null && base.latestSexDays !== undefined && Number(base.latestSexDays) >= 0) {
    base.latestSexDays = clampNumber(base.latestSexDays, -1, 9999, 0) + tick.passedDays;
    if (base.latestSexDays >= getActiveMenstrualCycleLength(profile)) {
      base.latestSexDays = -1;
      profile.experience = {
        ...(profile.experience || {}),
        latestSexPartner: null,
      };
    }
  }

  // 人不在场：不累积，但离开够久就当作照常生活（需求最多停在「中」）；
  // 在幕外还忍着（例如被关着，1.6.2）就照常累积、照样会撑不住
  if (isHere || hasHeldNeeds(profile)) applyPassiveMetabolism(profile, tick);
  else if (tick.passedHours >= ROUTINE_SKIP_HOURS) settleRoutineNeeds(profile, tick.passedHours, tick, { accrued: false });
  applyNaturalMetabolismRecovery(profile, tick);
  applyWeeklyMetabolismRoutine(profile, tick, { enteredFollicular, stage });
  applyProlapseTimeTick(profile, tick, next.name);
  decayAnalSemen(base, Math.max(0, Number(tick?.passedHours) || 0));

  base.age = base.age == null || String(base.age).trim() === '' || !Number.isFinite(Number(base.age))
    ? null : clampNumber(base.age, 0, 99999, 0) + (deltaDays / 365);
  if (Array.isArray(profile.children) && profile.children.length > 0) {
    profile.children = profile.children.map((child) => ({
      ...child,
      age: child?.age === null || child?.age === undefined ? child?.age : clampNumber(child.age, 0, 99999, 0) + (deltaDays / 365),
    }));
  }

  if (Array.isArray(pregnant.fetuses) && pregnant.fetuses.length > 0 && clampNumber(pregnant.effectivePregnantDays, 0, 9999, 0) > 0 && !isPregnancyStage(stage)) {
    const derived = derivePregnancyStageState(pregnant.effectivePregnantDays, 1);
    stage = derived.stage;
    days = derived.days;
    stageChanged = stage !== oldStage;
  }

  if ((!Array.isArray(pregnant.fetuses) || pregnant.fetuses.length === 0) && !isPregnancyStage(stage)) {
    restorePregnancyPhysiology(profile, next.runtime || {});
  }

  if (stage !== base.stage) syncPsychologyLifecycle({ ...profile, base: { ...base, stage } }, base.stage);

  profile.base = {
    ...base,
    stage,
    days,
  };
  noteExpiredSpeedStates(profile, next.name, Number(tick.nowMinutes) || 0);
  settlePregnancyBoons(profile, tick);
  refreshPregnancySymptoms(profile, tick);
  rollPregnancyBoons(profile, tick);
  refreshPmsSymptoms(profile);
  applyMetabolismCapacityLimits(profile);
  refreshOutfitPregFit(profile);
  profile.pregnant = {
    ...pregnant,
    blockage: profile.pregnant?.blockage ?? null,
    acceleration: profile.pregnant?.acceleration ?? null,
    boons: profile.pregnant?.boons ?? null,
    boonCare: profile.pregnant?.boonCare,
    fetusesCount: Array.isArray(pregnant.fetuses) ? pregnant.fetuses.length : clampNumber(pregnant.fetusesCount, 0, 99, 0),
  };
  if (!profile.pregnant.boonCare) delete profile.pregnant.boonCare;
  const currentNotify = profile.notify || notify;
  profile.notify = {
    ...currentNotify,
    // 同一 tick 写下的提示（异期胎揭晓、难产警示）不能被阶段提示盖掉；已含阶段提示就不重复
    firstly: stageChanged ? mergeStageNotice(`${next.name}进入了${stage}`, notify.firstly || currentNotify.firstly) : currentNotify.firstly || '',
  };
  tick.assignEggCare?.(next.name, profile);
  hatchDueEggs(profile, next.name, Number(tick.nowMinutes) || 0, tick.eggEnvOf);
  // 照周期来的月经（1.6.7）：从周期里的其他阶段进月经期才算；流产转成的月经在 applyFetalHealthCrisis 另给
  if (stage === '月经期' && oldStage !== '月经期' && MENSTRUAL_STAGES.includes(oldStage)) noteNarrativeEvent(profile, `${next.name}的月经来了`);
  const finalCooldown = profile.cooldown || cooldown;
  profile.cooldown = {
    ...finalCooldown,
    ...nextOrgasmOvulationCooldown(stage, finalCooldown),
    naturalOvulationUsed: shouldResetNaturalOvulation(stage) ? false : Boolean((profile.cooldown || cooldown).naturalOvulationUsed),
    pregnancyPressureWarning: shouldKeepPregnancyPressureWarning(profile) ? Boolean((profile.cooldown || cooldown).pregnancyPressureWarning) : false,
    siblingInteractionUsed: tick.passedHours > 0 ? false : Boolean(cooldown.siblingInteractionUsed),
  };
  accrueNutritionBurst(profile, tick.deltaMinutes);
  // 数值已经逐周入账，叙事记录在同一次推进结束时合并。
  if (tick.finishRoutine) finalizeRoutineFetalEvents(profile, { ...tick, deltaMinutes: tick.routineMinutes });
  reconcileFetalDescent(profile);
  updateAdvisoryNotify(profile, next.name);
  if (tick.passedDays > 0 && tick.diaryEnabled) {
    appendNotifyReminder(profile.notify || notify, DIARY_REMINDER);
  }
  delete profile.__runtimeRef;
  applyBodyWeightDrugs(profile, tick);
  // 生殖干预（1.5.3）：到期的效果在这一轮推进结束时拿掉（推进途中仍算生效）
  if (Array.isArray(profile.base?.reproEffects) && Number.isFinite(Number(tick.nowMinutes))) {
    profile.base.reproEffects = normalizeReproEffects(profile.base.reproEffects, Number(tick.nowMinutes));
  }
  next.profile = profile;
  next.runtime = {
    ...(next.runtime || {}),
    ...tick.nextRuntime,
  };
  return {
    character: syncCharacterStageFromProfile(next),
    stageChanged,
    oldStage,
    newStage: stage,
  };
}

function applyWriteDiary(chatState, args) {
  const female = String(args?.female || '').trim();
  const character = chatState.characters?.[female];
  if (!female || !character) return { applied: false, message: `bsWriteDiary skipped: unknown character ${female || '(empty)'}.` };

  const time = String(args?.time || '').trim();
  const content = String(args?.content || '').trim();
  if (!time) return { applied: false, message: `bsWriteDiary skipped for ${female}: empty time.` };
  if (!content) return { applied: false, message: `bsWriteDiary skipped for ${female}: empty content.` };

  return writeDiaryEntry(chatState, female, { time, content });
}

/**
 * 写一篇日记。同一个故事日只能有一篇：追踪模型写的遇到冷却就跳过；
 * replaceSameDay 给使用者在注册页手动改写用，会直接取代当天那一篇
 */
export function writeDiaryEntry(chatState, female, { time, content } = {}, { replaceSameDay = false } = {}) {
  const character = chatState.characters?.[female];
  const title = String(time || '').trim();
  const body = String(content || '').trim();
  if (!character) return { applied: false, message: `bsWriteDiary skipped: unknown character ${female || '(empty)'}.` };
  if (!title) return { applied: false, message: `bsWriteDiary skipped for ${female}: empty time.` };
  if (!body) return { applied: false, message: `bsWriteDiary skipped for ${female}: empty content.` };
  const next = cloneValue(character);
  const profile = next.profile || {};
  profile.diary = Array.isArray(profile.diary) ? profile.diary : [];
  const currentStoryDayIndex = Math.floor(Math.max(0, Number(chatState?.minutesPassed) || 0) / 1440);
  const sameDayIndex = profile.diary.findIndex((entry) => Number(entry?.storyDayIndex) === currentStoryDayIndex);
  if (sameDayIndex >= 0 && !replaceSameDay) {
    return { applied: false, message: `bsWriteDiary skipped for ${female}: story day ${currentStoryDayIndex + 1} is still on diary cooldown.` };
  }
  // 历法日期在写下那一刻就记住（1.5.3）：之后改了「现在是哪天」（穿越）也不会被换成错的日期
  const calendar = getActiveCalendar();
  const dateLabel = calendar ? formatStoryDate(calendar, Math.max(0, Number(chatState?.minutesPassed) || 0)) : '';
  const entry = { time: title, content: body, storyDayIndex: currentStoryDayIndex, createdAt: Date.now(), ...(dateLabel ? { dateLabel } : {}) };
  if (sameDayIndex >= 0) profile.diary[sameDayIndex] = entry;
  else profile.diary.push(entry);
  next.profile = profile;
  chatState.characters[female] = next;
  return { applied: true, replaced: sameDayIndex >= 0, message: `bsWriteDiary applied to ${female}: ${title}.` };
}

function mergeStageNotice(stageText, own) {
  const text = String(own || '');
  return text.includes(stageText) ? text : [stageText, text].filter(Boolean).join('；');
}

/**
 * bsPassedTime 要推进几分钟。
 * 有历法时 month、year 是「日历上的几个月、几年后」：从今天的日期往后数，到那个月的同一天（那个月没那么多天就到月底），
 * 不是固定换算成平均月长——第一个月 31 天、第二个月 20 天的历法，15 日推一个月就是下个月 15 日。
 * 先算月、年，再加周、天、时、分。没有历法照旧一个月 30 天、一年 365 天。
 */
function requestedTimeMinutes(args, nowMinutes = 0) {
  const minute = clampNumber(args?.minute, 0, 60 * 24 * 365, 0);
  const hour = clampNumber(args?.hour, 0, 24 * 365, 0);
  const day = clampNumber(args?.day, 0, 36500, 0);
  const week = clampNumber(args?.week, 0, 5200, 0);
  const month = clampNumber(args?.month, 0, 1200, 0);
  const year = clampNumber(args?.year, 0, 200, 0);
  const rest = minute + (hour * 60) + (day * 24 * 60) + (week * 7 * 24 * 60);
  const calendar = getActiveCalendar();
  if (!calendar) return rest + Math.round(month * 30 * 24 * 60) + Math.round(year * 365 * 24 * 60);
  const now = Number(nowMinutes) || 0;
  const wholeMonths = Math.floor(month);
  const wholeYears = Math.floor(year);
  // 小数的月、年（「半年」）照平均长度换算
  const fraction = Math.round((month - wholeMonths) * averageMonthDays(calendar) * 24 * 60)
    + Math.round((year - wholeYears) * averageYearDays(calendar) * 24 * 60);
  if (!wholeMonths && !wholeYears) return rest + fraction;
  const today = dateAt(calendar, now);
  const count = monthCount(calendar);
  const monthIndex = (today.month - 1) + wholeMonths;
  const targetYear = today.year + wholeYears + Math.floor(monthIndex / count);
  const targetMonth = (monthIndex % count) + 1;
  const targetDay = Math.min(today.day, monthDays(calendar, targetYear, targetMonth));
  const target = minutesAtDate(calendar, targetYear, targetMonth, targetDay) + today.hour * 60 + today.minute;
  return Math.max(0, target - now) + rest + fraction;
}

function applyPassedTime(chatState, args, diaryEnabled) {
  const totalMinutes = requestedTimeMinutes(args, Number(chatState.minutesPassed) || 0);
  if (totalMinutes <= 0) return { applied: false, message: 'bsPassedTime skipped: no positive duration.' };
  return passTimeSplitAtWakes(chatState, totalMinutes, diaryEnabled);
}

/** 这段时间里最早一个沉睡胚胎的醒来时刻（不含两端）；没有回 null */
function nextDormantWakeWithin(chatState, fromMinute, toMinute) {
  let earliest = null;
  for (const character of Object.values(chatState?.characters || {})) {
    if (String(character?.profile?.base?.wombReturnHost || '').trim()) continue;
    for (const item of getDormantEmbryos(character?.profile?.base)) {
      const at = Math.ceil(Number(item.wakeMinute));
      if (Number.isFinite(at) && at > fromMinute && at < toMinute && (earliest === null || at < earliest)) earliest = at;
    }
  }
  return earliest;
}

/**
 * 沉睡胚胎（1.6.4）要在自己醒来那一刻、照她当下的阶段决定着床、成为异期胎还是消失；
 * 一次推进好几个月时，在醒来时刻切成前后两段（等于模型把时间拆成两次调用），前一段的通知接到后一段。
 */
function passTimeSplitAtWakes(chatState, totalMinutes, diaryEnabled) {
  const start = Math.max(0, Number(chatState.minutesPassed) || 0);
  const wake = nextDormantWakeWithin(chatState, start, start + totalMinutes);
  if (wake === null) return passTimeSteppedForOnset(chatState, totalMinutes, diaryEnabled);
  const first = passTimeSteppedForOnset(chatState, wake - start, diaryEnabled);
  const carried = snapshotNotifies(chatState);
  const second = passTimeSplitAtWakes(chatState, start + totalMinutes - wake, diaryEnabled);
  mergeCarriedNotifies(chatState, carried);
  const pooledEvents = [...(first.conceptionEvents || []), ...(second.conceptionEvents || [])];
  return { applied: true,
    conceptionEvents: pooledEvents,
    message: `bsPassedTime applied ${totalMinutes} minutes; accumulated ${chatState.minutesPassed} minutes.`
      + (pooledEvents.length ? ` 受精：${pooledEvents.map((event) => `${event.female}@${event.minute}分钟（父方${event.father}）`).join('；')}。` : ''),
  };
}

function snapshotNotifies(chatState) {
  return Object.fromEntries(Object.entries(chatState.characters || {})
    .map(([name, character]) => [name, { ...(character?.profile?.notify || {}) }]));
}

/** 切段推进时，前一段的通知接到后一段（同句去重；每栏只留最近几句，跳几个月不会堆成一长串） */
const CARRIED_NOTIFY_MAX_PARTS = 8;
function mergeCarriedNotifies(chatState, carried) {
  for (const [name, earlier] of Object.entries(carried)) {
    const profile = chatState.characters?.[name]?.profile;
    if (!profile) continue;
    const notify = profile.notify || (profile.notify = {});
    for (const key of ['firstly', 'secondly', 'thirdly']) {
      const parts = [...String(earlier[key] || '').split('；'), ...String(notify[key] || '').split('；')]
        .map((part) => part.trim()).filter(Boolean);
      const merged = [...new Set(parts)].slice(-CARRIED_NOTIFY_MAX_PARTS).join('；');
      if (merged) notify[key] = merged;
    }
  }
}

// 宫内位置、器官、自主敲击及母体状态都会影响下一天。整段推进后补抽几天的行为
// 会拿最后一天的快照回算，也会错过中途发动。已有妊娠时按故事日推进，供养仍按有效孕日切段。
const ONSET_STEP_MINUTES = 1440;
/** 有效孕速超过 30 倍（1.7.6 起最高 280）时一天跨太多孕日：每段最多走 7 个有效孕日，器官、转卵与发动的门槛才不会整段跳过 */
const FAST_GESTATION_SPEED = 30;
const FAST_GESTATION_STEP_DAYS = 7;
/** 孕程冻结时宫内不再变化，逐日只为了妊娠增益；增益最长 5 天，冻结很多年时只逐日走最后这一段 */
const FROZEN_DAILY_MINUTES = 30 * 1440;

function nextOnsetStepMinutes(chatState, remaining) {
  // 变速状态到期的那一刻一定切开，前后各用各的倍率
  const now = Math.max(0, Number(chatState.minutesPassed) || 0);
  const profiles = Object.values(chatState.characters || {}).map((character) => character?.profile)
    .filter((profile) => profile && !String(profile.base?.wombReturnHost || '').trim());
  const expiry = Math.min(Infinity, ...profiles.map((profile) => getNextSpeedExpiry(profile, now))) - now;
  const fastest = Math.max(0, ...profiles.filter((profile) => PREGNANCY_STAGES.includes(profile.base?.stage)).map(getGestationEffectiveSpeed));
  const fast = fastest > FAST_GESTATION_SPEED ? Math.max(1, Math.floor(FAST_GESTATION_STEP_DAYS / fastest * 1440)) : Infinity;
  // 局部环境到期、孵化者的衣物取样（1.8.2）：恰好停在那一刻，前后各用各的冷热
  return Math.min(getDailyStepMinutes(chatState, remaining), expiry, fast, nextThermalCut(chatState, now) - now);
}

function getDailyStepMinutes(chatState, remaining) {
  if (remaining <= ONSET_STEP_MINUTES) return remaining;
  let frozen = false;
  for (const character of Object.values(chatState.characters || {})) {
    const profile = character?.profile;
    const stage = profile?.base?.stage;
    if (!profile || String(profile.base?.wombReturnHost || '').trim()) continue;
    if (!PREGNANCY_STAGES.includes(stage)) continue;
    if (getGestationEffectiveSpeed(profile) > 0) return ONSET_STEP_MINUTES;
    frozen = frozen || isBoonStage(profile);
  }
  if (!frozen) return remaining;
  return remaining > FROZEN_DAILY_MINUTES ? remaining - FROZEN_DAILY_MINUTES : ONSET_STEP_MINUTES;
}

function passTimeSteppedForOnset(chatState, totalMinutes, diaryEnabled) {
  let remaining = totalMinutes;
  const pooledEvents = [];
  let result = null;
  while (remaining > 0) {
    const step = Math.min(remaining, nextOnsetStepMinutes(chatState, remaining));
    const carried = result ? snapshotNotifies(chatState) : null;
    result = passTimeMinutes(chatState, step, diaryEnabled, remaining === step, totalMinutes);
    if (carried) mergeCarriedNotifies(chatState, carried);
    pooledEvents.push(...(result.conceptionEvents || []));
    remaining -= step;
    if (remaining > 0) {
      syncAllNutritionBurst(chatState);
      for (const character of Object.values(chatState.characters || {})) {
        const profile = character?.profile;
        if (!profile?.pregnant?.fetuses?.length) continue;
        clearStaleRejectionCrisis(profile);
        reconcilePregnancyAfterTool(profile, chatState.reproductiveSettings);
        syncEmbryoCounter(profile.pregnant);
        ensureAmnionMetadata(profile.pregnant);
      }
    }
  }
  return { applied: true,
    conceptionEvents: pooledEvents,
    message: `bsPassedTime applied ${totalMinutes} minutes; accumulated ${chatState.minutesPassed} minutes.`
      + (pooledEvents.length ? ` 受精：${pooledEvents.map((event) => `${event.female}@${event.minute}分钟（父方${event.father}）`).join('；')}。` : ''),
  };
}

function passTimeMinutes(chatState, totalMinutes, diaryEnabled, finishRoutine, routineMinutes) {
  const dueBodyTransforms = [];
  const pooledEvents = [];
  const stageSpans = Object.create(null);
  const eggEnvOf = (owner, egg) => getEggEnv(chatState, owner, egg);

  for (const name of Object.keys(chatState.characters || {})) {
    const current = chatState.characters[name];
    if (!current || typeof current !== 'object') continue;
    // 被吞进子宫的角色整个冻结：她现在是一颗胎儿，月经周期、代谢、受孕都不该继续跑
    let subject = current;
    const frozenHost = String(current?.profile?.base?.wombReturnHost || '').trim();
    if (frozenHost) {
      // 承载者已经不在了（被注销），再冻着就永远出不来，自动放人后照常推进
      if (chatState.characters?.[frozenHost]) {
        // 生理冻结但世界钟前进；移动等待锚点，不把冻结期间追补为曝光或着床时间。
        const pool = current.profile.base.spermPool;
        pool.lastMinute = Math.max(0, Number(chatState.minutesPassed) || 0) + totalMinutes;
        for (const key of ['timelineImplantStartMinute', 'timelineFusionStartMinute']) {
          if (Number.isFinite(pool[key])) pool[key] += totalMinutes;
        }
        invalidatePooledSegment(current.profile.base);
        // 蛋在体外，母体冻结不影响它们到期
        hatchDueEggs(current.profile, name, pool.lastMinute, eggEnvOf);
        continue;
      }
      subject = cloneValue(current);
      subject.profile = subject.profile || {};
      const thawedBase = { ...(subject.profile.base || {}), isHere: true };
      delete thawedBase.wombReturnHost;
      subject.profile.base = thawedBase;
    }
    const tick = buildTimeTick(subject, totalMinutes);
    // 每角色只完整推进一次；受精内部自行按真实生殖事件积分，不牵动其他系统微步。
    tick.nowMinutes = Math.max(0, Number(chatState.minutesPassed) || 0) + totalMinutes;
    tick.reproductiveSettings = chatState.reproductiveSettings;
    tick.pseudoPregnancyEnabled = chatState.pseudoPregnancyEnabled !== false;
    tick.diaryEnabled = diaryEnabled;
    tick.finishRoutine = finishRoutine;
    tick.routineMinutes = routineMinutes;
    tick.parentTalentsOf = (male) => getParentTalents(chatState, male);
    tick.guardingSireOf = (fetus) => getGuardingSire(chatState, fetus);
    tick.presentCompanionsOf = () => listPresentCompanions(chatState, name);
    tick.pooledEvents = pooledEvents;
    tick.minutesBefore = Math.max(0, Number(chatState.minutesPassed) || 0);
    tick.eggEnvOf = eggEnvOf;
    tick.assignEggCare = (owner, ownProfile) => assignNewEggCare(chatState, owner, ownProfile);
    tick.envHeat = getEnvHeat(chatState, name);
    tick.onDerivedTransformed = (who, type) => syncSireDerivedType(chatState, who, type);
    tick.onBodyTransformDue = (who, record) => dueBodyTransforms.push([who, record]);
    // 叙事导演（1.6.2）：描写密度「沉浸」时不在镜头外自理
    tick.selfCare = chatState.narrativeDensity !== 'immersive';
    tick.characterName = name;
    const needsBefore = readSleepRefundSource(subject.profile);
    const advanced = applyTimeToCharacter(subject, tick).character;
    recordNeedGainAfterPass(advanced, needsBefore, tick.minutesBefore, tick.nowMinutes);
    advanceBelief(advanced.profile, totalMinutes);
    chatState.characters[name] = advanced;
    stageSpans[name] = tick.stageSpans;
  }
  transferProviderChildren(chatState);
  advanceSireAges(chatState, totalMinutes / 1440);
  advanceSireTransforming(chatState, Math.max(0, Number(chatState.minutesPassed) || 0) + totalMinutes);
  for (const [who, record] of dueBodyTransforms) {
    const text = completeBodyTransform(chatState, who, record);
    noteNarrativeEvent(chatState.characters?.[who]?.profile, `转化完成了：${text}`);
  }
  const elapsedMinutes = totalMinutes;
  const previousMinutes = Math.max(0, Number(chatState.minutesPassed) || 0);
  chatState.minutesPassed = previousMinutes + elapsedMinutes;
  settleThermalBoundary(chatState);
  reconcilePouchCare(chatState);
  advancePregnancyViews(chatState, totalMinutes);
  settlePregnancyViews(chatState);
  settleCouvade(chatState, { spans: stageSpans, listOwn: listActiveSymptomEntries });
  pooledEvents.sort((a, b) => a.minute - b.minute || a.female.localeCompare(b.female) || String(a.eggId).localeCompare(String(b.eggId)));
  return { applied: true,
    conceptionEvents: pooledEvents,
    message: `bsPassedTime applied ${elapsedMinutes} minutes; accumulated ${chatState.minutesPassed} minutes.`
      + (pooledEvents.length ? ` 受精：${pooledEvents.map((event) => `${event.female}@${event.minute}分钟（父方${event.father}）`).join('；')}。` : ''),
  };
}

/** 局部环境的写入；heat 是 cool／mild／hot／season */
function setEnvHeat(chatState, name, heat) {
  const now = Math.max(0, Number(chatState.minutesPassed) || 0);
  writeEnvHeat(getEnvRecord(chatState, name), heat === 'season' ? null : heat, now);
  return heat === 'season' ? `${name}身边的冷热改回跟季节（现在${SEASON_HEATS[getSeasonHeat(now)]}）` : `${name}身边${SEASON_HEATS[heat]}，到下一个故事午夜为止`;
}

function applyCharacterStatus(chatState, args) {
  const female = String(args?.female || '').trim();
  const male = String(args?.male || '').trim();
  const options = args?.options && typeof args.options === 'object' ? args.options : {};
  const envGiven = options.envHeat !== undefined && options.envHeat !== null;
  const reject = (reason) => ({ applied: false, message: `bsUpdateCharacterStatus skipped: ${reason}` });
  if (female && male) return reject('female 与 male 只能给一个。');
  if (envGiven && ![...HEAT_CHOICES, 'season'].includes(options.envHeat)) return reject(`envHeat 必须是 ${[...HEAT_CHOICES, 'season'].join('、')}。`);
  if (male) {
    if (!getEnvRecord(chatState, male)) return reject(`${male}不在追踪名单里。`);
    if (!envGiven || Object.keys(options).length !== 1) return reject('male 只能给 options.envHeat。');
    return { applied: true, message: `bsUpdateCharacterStatus applied to ${male}: ${setEnvHeat(chatState, male, options.envHeat)}。` };
  }
  const character = chatState.characters?.[female];
  if (!female || !character) return { applied: false, message: `bsUpdateCharacterStatus skipped: unknown character ${female || '(empty)'}.` };

  const next = cloneValue(character);
  const base = next.profile?.base || {};
  const profile = next.profile || {};
  const vitalityCap = getVitalityInitByLevel(base.vitalityLevel);
  const stressCap = getPsyStressInitByLevel(base.psyStressLevel) * 2;
  const libidoCap = getLibidoCap(profile);
  const uterinePressureCap = getUterinePressureCap(profile);

  if (options.vitality !== undefined) {
    base.vitality = clampNumber((base.vitality || 0) + Number(options.vitality || 0), 0, vitalityCap, base.vitality || 0);
    applyMetabolismFromVitality(profile, Number(options.vitality || 0));
  }
  if (options.psyStress !== undefined) base.psyStress = clampNumber((base.psyStress || 0) + Number(options.psyStress || 0), 0, stressCap, base.psyStress || 0);
  if (options.libido !== undefined) {
    // 催情（1.5.4）：增放大、减打折；四值照样只从这里改
    const libidoDelta = scaleLibidoDelta(profile, Number(options.libido || 0), Number(chatState.minutesPassed) || 0);
    base.libido = clampNumber((base.libido || 0) + libidoDelta, 0, libidoCap, base.libido || 0);
    applyMilkFromLibido(profile, libidoDelta);
  }
  if (options.uterinePressure !== undefined) {
    base.uterinePressure = clampNumber((base.uterinePressure || 0) + Number(options.uterinePressure || 0), 0, uterinePressureCap, base.uterinePressure || 0);
    applyAmnionDurabilityFromPressure(profile, base.uterinePressure, female);
    // 剧情写出分娩前兆而推高宫压：前兆已经发生，当下进入产兆前驱，不走「示警、下次推进才发动」。
    // 示警那一轮是留给宫压自己慢慢累积时让剧情反应的；这里剧情已经先反应了
    const stage = String(base.stage || '');
    if (Number(options.uterinePressure) > 0 && isTermOnsetStage(next.profile, stage)
      && !(stage === '孕晚期' && next.profile.immune?.miscarriage)
      && base.uterinePressure >= uterinePressureCap * getOnsetPressureRatios(next.profile, true).onset) {
      enterProdromalStage(profile, female, stage, `${female}出现分娩前兆，进入产兆前驱`);
    }
  }
  // 高潮＝性欲顶到上限：模型不必知道上限是多少，由这里推满再走同一条高潮排卵结算
  const orgasm = options.orgasm === true;
  if (orgasm) {
    const before = clampNumber(base.libido, 0, libidoCap, 0);
    base.libido = libidoCap;
    applyMilkFromLibido(profile, libidoCap - before);
    // 画面事件：孕体特写演高潮（乳摇、孕肚绷紧、会泌乳时喷乳）；同一轮有射精等顺位高的事件时不盖
    setVisualCue(profile, 'orgasm');
  }
  applyDerivedMetabolismExemptions(profile);

  next.profile.base = base;
  const ovulationSettled = maybeTriggerOrgasmOvulation(next, { minutesPassed: Number(chatState.minutesPassed) || 0, reproductiveSettings: chatState.reproductiveSettings });
  // 冷却中、不排卵的物种或假孕：没有排卵结算，高潮本身仍让性欲归零，不能停在上限像持续发情
  if (orgasm && !ovulationSettled) {
    next.profile.base.libido = 0;
    next.profile.notify = { ...(next.profile.notify || {}), secondly: `${female}达到高潮，性欲归零` };
  }
  chatState.characters[female] = next;
  const env = envGiven ? `: ${setEnvHeat(chatState, female, options.envHeat)}。` : '.';
  return { applied: true, message: `bsUpdateCharacterStatus applied to ${female}${env}` };
}

function applyAddWardrobeItem(chatState, args) {
  const female = String(args?.female || '').trim();
  const character = chatState.characters?.[female];
  if (!female || !character) return { applied: false, message: `bsAddWardrobeItem skipped: unknown character ${female || '(empty)'}.` };
  const item = normalizeWardrobeItem(args?.item, { allowMissingId: true });
  if (!item) return { applied: false, message: `bsAddWardrobeItem skipped for ${female}: invalid item.` };
  if (item.id === DEFAULT_WARDROBE_ITEM.id) return { applied: false, message: `bsAddWardrobeItem skipped for ${female}: id=0 is reserved.` };
  const next = cloneValue(character);
  const profile = next.profile || {};
  const wardrobe = ensureWardrobeState(profile);
  const rawId = args?.item?.id;
  const hasExplicitIntegerId = Number.isInteger(rawId) && rawId > 0;
  // 显式 id 更新对应条目；省略 id 时以名称更新或建立新条目。
  let target = null;
  if (hasExplicitIntegerId) {
    target = wardrobe.items.find((entry) => entry.id === item.id) || null;
  } else {
    target = resolveWardrobeItemRef(wardrobe.items, item.name) || null;
  }
  if (target && target.id === DEFAULT_WARDROBE_ITEM.id) return { applied: false, message: `bsAddWardrobeItem skipped for ${female}: id=0 is reserved.` };
  if (!target) {
    // 引用到正在穿的临时衣物：转为长期收藏，id 与穿着关系都不变
    const outfit = ensureOutfitState(profile);
    const transient = resolveWardrobeItemRef(outfit.transientItems, hasExplicitIntegerId ? item.id : item.name);
    if (transient) {
      // 槽位以正在穿的为准，否则主件／配件关系会断；槽位不同时按正确槽位重新正规化
      const promoted = item.slot === transient.slot
        ? { ...item, id: transient.id }
        : normalizeWardrobeItem({ ...args.item, id: transient.id, slot: transient.slot });
      if (!promoted) return { applied: false, message: `bsAddWardrobeItem skipped for ${female}: invalid item.` };
      outfit.transientItems = outfit.transientItems.filter((entry) => entry.id !== transient.id);
      wardrobe.items.push(promoted);
      item.name = promoted.name;
      item.id = promoted.id;
      refreshOutfitPregFit(profile);
      next.profile = profile;
      chatState.characters[female] = syncCharacterStageFromProfile(next);
      return { applied: true, message: `bsAddWardrobeItem applied to ${female}: 临时衣物 ${item.name} (id=${item.id}) 已收进衣柜，仍在穿着。` };
    }
  }
  if (target) {
    item.id = target.id;
    const existingIndex = wardrobe.items.findIndex((entry) => entry.id === target.id);
    wardrobe.items[existingIndex] = item;
  } else {
    if (!hasExplicitIntegerId) item.id = getNextWardrobeItemId(wardrobe.items);
    wardrobe.items.push(item);
  }
  refreshOutfitPregFit(profile);
  next.profile = profile;
  chatState.characters[female] = syncCharacterStageFromProfile(next);
  return { applied: true, message: `bsAddWardrobeItem applied to ${female}: ${item.name} (id=${item.id}).` };
}

function applyRemoveWardrobeItem(chatState, args) {
  const female = String(args?.female || '').trim();
  const character = chatState.characters?.[female];
  if (!female || !character) return { applied: false, message: `bsRemoveWardrobeItem skipped: unknown character ${female || '(empty)'}.` };
  const next = cloneValue(character);
  const profile = next.profile || {};
  const result = discardWardrobeItems(profile, [args?.itemId]);
  if (result.error) return { applied: false, message: `bsRemoveWardrobeItem skipped for ${female}: ${result.error}` };
  refreshOutfitPregFit(profile);
  next.profile = profile;
  chatState.characters[female] = syncCharacterStageFromProfile(next);
  return { applied: true, message: `bsRemoveWardrobeItem applied to ${female}: ${result.removed.join(', ')}.` };
}

/** 从长期衣柜永久删除几件衣物，并清掉当前穿着对它们的引用；有一件找不到或是 id=0 就整批不删 */
function discardWardrobeItems(profile, refs) {
  const wardrobe = ensureWardrobeState(profile);
  const ids = [];
  for (const ref of refs) {
    const target = resolveWardrobeItemRef(wardrobe.items, ref);
    if (!target) return { error: `item not found (${JSON.stringify(ref ?? null)}).` };
    if (target.id === DEFAULT_WARDROBE_ITEM.id) return { error: 'id=0 cannot be removed.' };
    if (!ids.includes(target.id)) ids.push(target.id);
  }
  wardrobe.items = wardrobe.items.filter((item) => !ids.includes(item.id));
  const outfit = ensureOutfitState(profile);
  if (ids.includes(outfit.mainItemId)) outfit.mainItemId = null;
  outfit.accessoryItemIds = outfit.accessoryItemIds.filter((id) => !ids.includes(id));
  return { removed: ids };
}

function createInlineOutfitItem(profile, source, slot, scope) {
  if (!source || typeof source !== 'object' || Array.isArray(source)) return null;
  const wardrobe = ensureWardrobeState(profile);
  const outfit = ensureOutfitState(profile);
  const occupied = [...wardrobe.items, ...outfit.transientItems];
  const item = normalizeWardrobeItem({
    ...source,
    id: getNextWardrobeItemId(occupied),
    slot,
  });
  if (!item) return null;
  if (scope === 'temporary') outfit.transientItems.push({ ...item, source: 'transient' });
  else wardrobe.items.push(item);
  return item;
}

function applyChangeOutfit(chatState, args) {
  const female = String(args?.female || '').trim();
  const character = chatState.characters?.[female];
  if (!female || !character) return { applied: false, message: `bsChangeOutfit skipped: unknown character ${female || '(empty)'}.` };
  const next = cloneValue(character);
  const profile = next.profile || {};
  const outfit = ensureOutfitState(profile);
  const previousMainItemId = outfit.mainItemId;
  if (args?.mainItemId !== undefined) {
    if (args.mainItemId === null) {
      outfit.mainItemId = null;
    } else {
      const mainItem = findOutfitItem(profile, args.mainItemId, 'main');
      if (!mainItem) return { applied: false, message: `bsChangeOutfit skipped for ${female}: unknown main item ${JSON.stringify(args.mainItemId ?? null)}.` };
      outfit.mainItemId = mainItem.id;
    }
  }
  const inlineScope = args?.scope === 'temporary' ? 'temporary' : 'owned';
  if (args?.main !== undefined) {
    const mainItem = createInlineOutfitItem(profile, args.main, 'main', inlineScope);
    if (!mainItem) return { applied: false, message: `bsChangeOutfit skipped for ${female}: invalid inline main item.` };
    outfit.mainItemId = mainItem.id;
  }
  if (args?.accessories !== undefined) {
    if (!Array.isArray(args.accessories)) return { applied: false, message: `bsChangeOutfit skipped for ${female}: accessories must be an array.` };
    for (const source of args.accessories) {
      const accessory = createInlineOutfitItem(profile, source, 'accessory', inlineScope);
      if (!accessory) return { applied: false, message: `bsChangeOutfit skipped for ${female}: invalid inline accessory item.` };
      if (!outfit.accessoryItemIds.includes(accessory.id)) outfit.accessoryItemIds.push(accessory.id);
    }
  }
  if (args?.accessoryItemIds !== undefined) {
    if (!Array.isArray(args.accessoryItemIds)) return { applied: false, message: `bsChangeOutfit skipped for ${female}: accessoryItemIds must be an array.` };
    const nextAccessoryIds = [];
    for (const rawRef of args.accessoryItemIds) {
      const accessory = findOutfitItem(profile, rawRef, 'accessory');
      if (!accessory) return { applied: false, message: `bsChangeOutfit skipped for ${female}: unknown accessory item ${JSON.stringify(rawRef ?? null)}.` };
      if (!nextAccessoryIds.includes(accessory.id)) nextAccessoryIds.push(accessory.id);
    }
    outfit.accessoryItemIds = nextAccessoryIds;
  } else if (args?.addAccessoryItemIds !== undefined || args?.removeAccessoryItemIds !== undefined) {
    // 增量穿脱：在当前配件列表基础上加/减，避免模型必须整表重述。
    const current = [...outfit.accessoryItemIds];
    if (args?.removeAccessoryItemIds !== undefined) {
      if (!Array.isArray(args.removeAccessoryItemIds)) return { applied: false, message: `bsChangeOutfit skipped for ${female}: removeAccessoryItemIds must be an array.` };
      for (const rawRef of args.removeAccessoryItemIds) {
        const accessory = findOutfitItem(profile, rawRef, 'accessory');
        if (!accessory) return { applied: false, message: `bsChangeOutfit skipped for ${female}: unknown accessory item ${JSON.stringify(rawRef ?? null)}.` };
        const index = current.indexOf(accessory.id);
        if (index >= 0) current.splice(index, 1);
      }
    }
    if (args?.addAccessoryItemIds !== undefined) {
      if (!Array.isArray(args.addAccessoryItemIds)) return { applied: false, message: `bsChangeOutfit skipped for ${female}: addAccessoryItemIds must be an array.` };
      for (const rawRef of args.addAccessoryItemIds) {
        const accessory = findOutfitItem(profile, rawRef, 'accessory');
        if (!accessory) return { applied: false, message: `bsChangeOutfit skipped for ${female}: unknown accessory item ${JSON.stringify(rawRef ?? null)}.` };
        if (!current.includes(accessory.id)) current.push(accessory.id);
      }
    }
    outfit.accessoryItemIds = current;
  }
  if (args?.wearState !== undefined) {
    outfit.wearState = sanitizeWearState(args.wearState);
  } else if (outfit.mainItemId !== previousMainItemId) {
    // 换了主件且未显式指定穿着状态：新衣服默认穿整齐。
    outfit.wearState = DEFAULT_WEAR_STATE;
  }
  const wornIds = new Set([
    ...(outfit.mainItemId === null ? [] : [outfit.mainItemId]),
    ...outfit.accessoryItemIds,
  ]);
  outfit.transientItems = outfit.transientItems.filter((item) => wornIds.has(item.id));
  // 1.5.0：删衣物併进换装（discardItemIds），先换装再删，正在穿的被毁时一次调用就能换下并删除
  let discarded = [];
  if (args?.discardItemIds !== undefined) {
    if (!Array.isArray(args.discardItemIds)) return { applied: false, message: `bsChangeOutfit skipped for ${female}: discardItemIds must be an array.` };
    const result = discardWardrobeItems(profile, args.discardItemIds);
    if (result.error) return { applied: false, message: `bsChangeOutfit skipped for ${female}: ${result.error}` };
    discarded = result.removed;
  }
  refreshOutfitPregFit(profile);
  next.profile = profile;
  chatState.characters[female] = syncCharacterStageFromProfile(next);
  return { applied: true, message: `bsChangeOutfit applied to ${female}${discarded.length ? `; discarded ${discarded.join(', ')}` : ''}.` };
}
/** 精方只有 normalDescription；扶她两边都有时描述放卵方那份，不会走到这里 */
function applySireDescription(chatState, name, sire, options) {
  const minutesPassed = Number(chatState.minutesPassed) || 0;
  if (options.normalDescription === undefined || options.normalDescription === null) {
    return { applied: false, message: `bsSetDescription skipped for ${name}（精方）: 精方只有 normalDescription。` };
  }
  const merged = applyDescriptionPatch(sire.descriptions?.normalDescription, options.normalDescription, minutesPassed);
  const skipped = merged.unknown.length > 0 ? ` normalDescription 没有字段 ${merged.unknown.join('、')}，已略过。` : '';
  if (merged.updated.length === 0 && merged.refreshed.length === 0) {
    return { applied: false, message: `bsSetDescription skipped for ${name}（精方）:${skipped || ' empty options.'}` };
  }
  chatState.sires[name] = { ...sire, descriptions: { ...(sire.descriptions || {}), normalDescription: merged.list } };
  const parts = [
    merged.established ? `建立 ${merged.updated.join('、')}` : (merged.updated.length > 0 ? `更新 ${merged.updated.join('、')}` : ''),
    merged.refreshed.length > 0 ? `确认未变 ${merged.refreshed.join('、')}` : '',
  ].filter(Boolean);
  return { applied: true, message: `bsSetDescription applied to ${name}（精方）: normalDescription: ${parts.join('；')}.${skipped}` };
}

function applyDescription(chatState, args) {
  const female = String(args?.female || '').trim();
  const options = args?.options && typeof args.options === 'object' ? args.options : {};
  const character = chatState.characters?.[female];
  if (female && !character) {
    const sire = getSireRecord(chatState, female);
    if (sire) return applySireDescription(chatState, female, sire, options);
  }
  if (!female || !character) return { applied: false, message: `bsSetDescription skipped: unknown character ${female || '(empty)'}.` };

  const next = cloneValue(character);
  next.profile.descriptions = {
    ...(next.profile?.descriptions || {}),
  };
  // 逐栏、逐字段处理：写错名称的字段只略过那一栏，其余照常更新
  const minutesPassed = Number(chatState.minutesPassed) || 0;
  const reports = [];
  const skipped = [];
  let changed = false;
  for (const key of DESCRIPTION_FIELDS) {
    if (options[key] === undefined || options[key] === null) continue;
    const merged = applyDescriptionPatch(next.profile.descriptions[key], options[key], minutesPassed);
    next.profile.descriptions[key] = merged.list;
    if (merged.updated.length > 0 || merged.refreshed.length > 0) changed = true;
    const parts = [
      merged.established ? `建立 ${merged.updated.join('、')}` : (merged.updated.length > 0 ? `更新 ${merged.updated.join('、')}` : ''),
      merged.refreshed.length > 0 ? `确认未变 ${merged.refreshed.join('、')}` : '',
    ].filter(Boolean);
    if (parts.length > 0) reports.push(`${key}: ${parts.join('；')}`);
    if (merged.unknown.length > 0) skipped.push(`${key} 没有字段 ${merged.unknown.join('、')}，已略过`);
  }
  if (!changed) {
    return { applied: false, message: `bsSetDescription skipped for ${female}: ${skipped.length > 0 ? skipped.join('; ') : 'empty options'}.` };
  }
  chatState.characters[female] = next;
  return { applied: true, message: `bsSetDescription applied to ${female}: ${reports.join('; ')}.${skipped.length > 0 ? ` ${skipped.join('; ')}。` : ''}` };
}

function applySetCharacterPresence(chatState, args) {
  const female = String(args?.female || '').trim();
  const character = chatState.characters?.[female];
  const sire = getSireRecord(chatState, female);
  if (!female || (!character && !sire)) return { applied: false, message: `bsSetCharacterPresence skipped: unknown character ${female || '(empty)'}.` };
  // 缺省视为在场会让模型漏填时静默改状态：要求显式传入
  if (args?.isPresent === undefined) return { applied: false, message: `bsSetCharacterPresence skipped for ${female}: isPresent 必须显式传入 true/false。` };
  const isPresent = Boolean(args.isPresent);
  // 只有精方档案：切精方的在场。扶她两边都有时卵方的在场就是她的在场，精方档案读卵方，不另存
  if (!character) {
    chatState.sires[female] = { ...sire, isHere: isPresent };
    return { applied: true, message: `bsSetCharacterPresence applied to ${female}（精方）: isHere=${isPresent}.` };
  }

  const next = cloneValue(character);
  const profile = next.profile || {};
  const base = profile.base || {};
  base.isHere = isPresent;
  // 设回在场即解除胎内回归的冻结——这是既有的手动逃生口，不必另开工具
  const unfroze = isPresent && Boolean(String(base.wombReturnHost || '').trim());
  if (isPresent) delete base.wombReturnHost;
  profile.base = base;
  next.profile = profile;
  chatState.characters[female] = next;
  return {
    applied: true,
    message: `bsSetCharacterPresence applied to ${female}: isHere=${isPresent}.${unfroze ? ' 已解除胎内回归冻结。' : ''}`,
  };
}

/** 同名也登记成精方（扶她）：她的身体也有阴茎 */
export function hasSireBody(chatState, name) {
  const key = String(name || '').trim();
  return Boolean(key && chatState?.sires && Object.prototype.hasOwnProperty.call(chatState.sires, key));
}

function applyRegisterSkillDefinition(chatState, args) {
  const result = registerSkillDefinition(chatState.skillCatalog, args, chatState.nextSkillId);
  if (!result.ok) return { applied: false, message: `bsRegisterSkillDefinition skipped: ${result.message}` };
  chatState.skillCatalog = result.catalog;
  chatState.nextSkillId = result.nextSkillId;
  return {
    applied: result.created,
    message: result.created
      ? `bsRegisterSkillDefinition registered #${result.definition.id} ${result.definition.name}.`
      : `bsRegisterSkillDefinition skipped: ${result.definition.name} already exists as #${result.definition.id}.`,
  };
}

const FETAL_TALENT_TRANSFER_STAGES = new Set(['孕中期', '孕晚期', '临产期', '逾期', '延产期', '产兆前驱', '第一产程']);

function applyTrainSkill(chatState, args) {
  const female = String(args?.female || '').trim();
  const character = chatState.characters?.[female];
  if (!female || !character) return { applied: false, message: `bsTrainSkill skipped: unknown character ${female || '(empty)'}.` };

  // 1.5.0：登记技能併进训练——图鉴没有的新技能同一次调用给 define，skill 当名称；已有同名就直接沿用
  let definedNote = '';
  if (args?.define && typeof args.define === 'object' && !resolveSkillDefinition(chatState.skillCatalog, args?.skill)) {
    // 先把训练会拒绝的情况挡掉，免得这次调用失败却已经登记进图鉴
    const preExp = Number(args?.skillExp);
    const preReject = !String(args?.reason || '').trim() ? 'training reason is required'
      : args?.talentExp !== undefined ? 'character talents are read-only to LLM tools; remove talentExp'
        : (!Number.isInteger(preExp) || preExp < 0 || preExp > 1000000) ? 'skillExp must be an integer from 0 to 1000000'
          : args?.awaken !== true ? `${String(args?.skill ?? '')} is new, so pass awaken=true only when the story triggers awakening`
            : !canBodyHaveSkill({ body: args.define.body }, { hasWomb: true, hasSword: hasSireBody(chatState, female) }) ? `body=${args.define.body} needs a penis and ${female} is not a futa`
              : '';
    if (preReject) return { applied: false, message: `bsTrainSkill skipped for ${female}: ${preReject}; skill not registered.` };
    const registered = applyRegisterSkillDefinition(chatState, { name: args.skill, description: args.define.description, body: args.define.body });
    if (!registered.applied) return { applied: false, message: `bsTrainSkill skipped for ${female}: ${registered.message}` };
    // 回传里不再出现旧工具名，免得模型以为还要另外呼叫它
    definedNote = ` ${registered.message.replace(/^bsRegisterSkillDefinition /, 'define ')}`;
  }
  const definition = resolveSkillDefinition(chatState.skillCatalog, args?.skill);
  const reason = String(args?.reason || '').trim();
  const skillExp = Number(args?.skillExp);
  if (!definition) return { applied: false, message: `bsTrainSkill skipped for ${female}: skill is not registered in skill_catalog.` };
  // 适用身体（1.4.2）：卵方都有子宫；同名也是精方（扶她）才有阴茎
  if (!canBodyHaveSkill(definition, { hasWomb: true, hasSword: hasSireBody(chatState, female) })) {
    return { applied: false, message: `bsTrainSkill skipped for ${female}: ${definition.name} needs a penis (body=sword) and ${female} is not a futa.` };
  }
  if (!reason) return { applied: false, message: `bsTrainSkill skipped for ${female}: training reason is required.` };
  if (args?.talentExp !== undefined) {
    return { applied: false, message: `bsTrainSkill skipped for ${female}: character talents are read-only to LLM tools; remove talentExp.` };
  }
  if (!Number.isInteger(skillExp) || skillExp < 0 || skillExp > 1000000) {
    return { applied: false, message: `bsTrainSkill skipped for ${female}: skillExp must be an integer from 0 to 1000000.` };
  }

  const next = cloneValue(character);
  const profile = next.profile || {};
  const skills = normalizeSkillList(profile.skills);
  let skill = skills.find((item) => item.skillId === definition.id);
  const previousLevel = skill?.level || 0;
  const awakened = !skill && args?.awaken === true;
  if (!skill && !awakened) {
    return { applied: false, message: `bsTrainSkill skipped for ${female}: ${definition.name} is not awakened; pass awaken=true only when the story triggers awakening.` };
  }
  if (!skill) {
    skill = { skillId: definition.id, level: 1, exp: 0 };
    skills.push(skill);
  }
  const trained = addSkillExperience(skill, skillExp);
  Object.assign(skill, trained);
  profile.skills = skills;

  let levelUpNotify = null;
  if (skill.level > previousLevel) {
    profile.skillHistory = appendSkillHistory(profile.skillHistory, {
      skillId: definition.id,
      fromLevel: previousLevel,
      toLevel: skill.level,
      reason,
      source: 'story',
      timestamp: Date.now(),
    });
    const awakenedNow = previousLevel === 0;
    levelUpNotify = {
      type: awakenedNow ? 'skill_awakened' : 'skill_level_up',
      female,
      skillId: definition.id,
      skillName: definition.name,
      fromLevel: previousLevel,
      toLevel: skill.level,
      awakened: awakenedNow,
      text: awakenedNow
        ? `${female}觉醒了技能「${definition.name}」${skill.level > 1 ? `，并提升至 Lv${skill.level}` : ''}`
        : `${female}的「${definition.name}」由 Lv${previousLevel} 提升至 Lv${skill.level}`,
    };
  }

  let inheritedFetusIndex = -1;
  let inheritedExp = 0;
  const stage = String(profile?.base?.stage || '');
  if (skillExp > 0 && FETAL_TALENT_TRANSFER_STAGES.has(stage)) {
    const pregnant = profile.pregnant || {};
    const fetuses = Array.isArray(pregnant.fetuses) ? pregnant.fetuses.map((fetus) => ({ ...fetus })) : [];
    inheritedFetusIndex = pickImplantedFetusIndex(fetuses);
    if (inheritedFetusIndex >= 0) {
      const selectedFetus = fetuses[inheritedFetusIndex];
      const affinity = clampNumber(selectedFetus?.affinity, -50, 50, 0);
      inheritedExp = Math.round(skillExp * (Math.abs(affinity) / 50)) * Math.sign(affinity);
      const fetusTalents = normalizeTalentList(selectedFetus.talents);
      let fetusTalent = fetusTalents.find((item) => item.skillId === definition.id);
      if (inheritedExp !== 0 && !fetusTalent) {
        fetusTalent = { skillId: definition.id, level: 0, exp: 0 };
        fetusTalents.push(fetusTalent);
      }
      if (inheritedExp !== 0) {
        Object.assign(fetusTalent, addTalentExperience(fetusTalent, inheritedExp));
        selectedFetus.talents = fetusTalents;
      }
    }
    pregnant.fetuses = fetuses;
    profile.pregnant = pregnant;
  }

  next.profile = profile;
  next.updatedAt = Date.now();
  chatState.characters[female] = next;
  return {
    applied: true,
    message: `bsTrainSkill applied to ${female}: ${definition.name} Lv${skill.level}, EXP ${skill.exp}/${skill.level >= 10 ? 0 : requiredExp(skill.level)}${awakened ? '; awakened' : ''}${inheritedFetusIndex >= 0 ? `; fetus #${inheritedFetusIndex + 1} selected${inheritedExp !== 0 ? `, inherited EXP ${inheritedExp}` : ', no inherited EXP'}` : ''}.${definedNote}`,
    ...(levelUpNotify ? { notify: levelUpNotify } : {}),
  };
}

/** 认知纪录附带的心理变化：每轴一个程度，轻微 2、明显 5、严重 10 点 */
const PSY_SHIFT_POINTS = Object.freeze({ slight: 2, significant: 5, severe: 10 });

/**
 * 在 profile 上套用一条认知附带的心理变化（recordExperience 的 shiftPsychology）。
 * 只动当前这一侧的三轴；同一轴同一个故事日只算一次；未推演、推演中或产后恢复不动。
 * 回归期算妊娠侧：写进 mens 的资料会在转入妊娠满 7 天时被清掉，等于白写。
 */
function shiftCognitionPsychology(profile, shifts, today, records) {
  if (!hasBreedingPsychology(profile)) return { effects: {}, notes: ['还没有推演繁育心理'] };
  const psychology = profile.psychology || {};
  const stage = String(profile.base?.stage || '');
  if (stage === '产后恢复' || psychology.pendingSide) return { effects: {}, notes: ['这一侧的心理还在推演'] };
  const isPregnancySide = PREGNANCY_STAGES.includes(stage) || stage === '假孕期' || stage === '产兆前驱' || stage === WOMB_RETURN_STAGE || LABOR_STAGES.includes(stage);
  const side = isPregnancySide ? 'preg' : 'mens';
  const fieldConfig = side === 'preg' ? PSY_PREG_FIELDS : PSY_MENS_FIELDS;
  const boolFieldConfig = side === 'preg' ? PSY_PREG_BOOL_FIELDS : PSY_MENS_BOOL_FIELDS;
  const stageProfiles = normalizePsychologyStageProfiles(psychology.stageProfiles);
  const target = normalizePsychologyGroup(psychology[side], fieldConfig, { booleanFields: boolFieldConfig, stageProfiles: stageProfiles[side] });
  const effects = {};
  const notes = [];
  for (const [field, change] of Object.entries(shifts || {})) {
    const label = PSY_AXIS_LABELS[field] || field;
    if (!Object.hasOwn(fieldConfig, field)) {
      notes.push(`${label}不属于目前的${side === 'preg' ? '妊娠' : '未孕'}心理（这一侧是 ${Object.keys(fieldConfig).join('、')}）`);
      continue;
    }
    if ((records || []).some((record) => record.storyDayIndex === today && Number(record.psychology?.[field]))) {
      notes.push(`${label}今天已经变动过`);
      continue;
    }
    const valueKey = `${field}_value`;
    if (target[valueKey] === null || target[valueKey] === undefined) {
      notes.push(`${label}还是未知`);
      continue;
    }
    const current = clampNumber(target[valueKey], 0, 100, 0);
    const next = clampNumber(current + getChangeSign(change) * (PSY_SHIFT_POINTS[getChangeMagnitude(change)] || 0), 0, 100, current);
    if (next === current) continue;
    target[valueKey] = next;
    effects[field] = next - current;
  }
  if (Object.keys(effects).length > 0) {
    // stageProfiles 照原样留着：正规化会丢掉空的分组，「已推演」的判断看它有没有内容
    profile.psychology = {
      ...psychology,
      [side]: normalizePsychologyGroup(target, fieldConfig, { booleanFields: boolFieldConfig, stageProfiles: stageProfiles[side] }),
    };
  }
  return { effects, notes };
}

/**
 * 插入时的体型契合：卵方看自己的个体体型，精方依序看已注册角色、本次 maleBodySize、种族平均。
 * 回传 record 存在 base.penetrationFit（拔出时清除），notice 进次级提示，message 进回传讯息。
 */
function buildPenetrationFit(base, { male, race, bloodline, fatherBase, args, femaleStretch = 0, swordOffset = 0 }) {
  const maleBodySize = clampIndividualBodySize(fatherBase ? fatherBase.bodySize : args?.maleBodySize);
  const female = resolveBodySize({ race: base.race, bloodline: base.bloodline, bodySize: base.bodySize });
  const maleResolved = fatherBase
    ? resolveBodySize({ race: fatherBase.race, bloodline: fatherBase.bloodline, bodySize: fatherBase.bodySize })
    : resolveBodySize({ race, bloodline, bodySize: maleBodySize });
  const notes = [];
  const applyAltForm = (resolved, flag, label) => {
    if (flag !== true) return resolved;
    const formSize = getAltFormBodySize(resolved);
    if (formSize === null) {
      notes.push(`${label}没有可用的变化态，按常态计算`);
      return resolved;
    }
    return { ...resolved, formSize, altForm: true };
  };
  const sizeBridge = args?.sizeBridge === true;
  const fit = describeBodySizeFit({
    female: applyAltForm(female, args?.femaleAltForm, '卵方'),
    male: applyAltForm(maleResolved, args?.maleAltForm, '精方'),
    sizeBridge,
    femaleStretch,
    // 剑偏移只有建档的精方才有，一次性对象为 0；鞘偏移读卵方自己的
    femaleOffset: base.sheathOffset,
    maleOffset: swordOffset,
  });
  const record = fit || maleBodySize !== null
    ? {
      male,
      maleBodySize,
      label: fit?.label ?? null,
      gap: fit?.gap ?? null,
      // 带正负号的差距（剑 − 鞘），子宫图画硬挤或松脱用；旧纪录没有这一栏
      diff: fit?.diff ?? null,
      text: fit?.text ?? null,
      femaleAltForm: args?.femaleAltForm === true,
      maleAltForm: args?.maleAltForm === true,
      sizeBridge,
    }
    : null;
  const unknownNote = !fit && maleResolved.kind === 'unknown' ? '精方体型未知（依个体种族未给 maleBodySize），不结算体型契合。' : '';
  const message = [fit?.text || unknownNote, ...notes.map((note) => `${note}。`)].filter(Boolean).join(' ');
  // 恰好契合又没变身就不打扰叙述
  const noteworthy = fit && (fit.gap >= 0.5 || fit.bridged || args?.femaleAltForm === true || args?.maleAltForm === true);
  return { fit, record, notice: noteworthy ? fit.text.replace(/。$/, '') : '', message };
}

// 肛交（1.6.0）：射进直肠的精液不会受孕，只有 1% 从体外流进产道（套子照挡）；
// 肛内残精约 3 小时减半，排便一次清空。外口布局表做好前，所有角色都当分离开口
const ANAL_LEAK_TO_VAGINA = 0.01;
const ANAL_SEMEN_HALF_LIFE_HOURS = 3;
// both（1.6.0）：双剑精方一根插产道、一根插肛门，同一个人同时进两个穴
const SPERM_CHANNELS = Object.freeze(['vaginal', 'anal', 'both']);

function decayAnalSemen(base, hours) {
  const value = Number(base?.analSemen) || 0;
  if (value <= 0 || hours <= 0) return;
  const next = value * 0.5 ** (hours / ANAL_SEMEN_HALF_LIFE_HOURS);
  if (next < 1) delete base.analSemen;
  else base.analSemen = Math.round(next * 100) / 100;
}

/**
 * 泄殖腔的鞘内剑（1.6.0）：单孔同时只能用一边。被插入时剑收在鞘里，插别人时才整根翻出；
 * 工具不挡（剧情可能有魔法），只在回传讯息提醒模型。
 */
function describeSingleOutletConflict(chatState, female, male) {
  const characters = chatState.characters || {};
  const isSingleOutletSire = (name) => Boolean(characters[name] && chatState.sires && Object.prototype.hasOwnProperty.call(chatState.sires, name)
    && getCharacterOutletLayout(characters[name].profile?.base) === 'cloaca');
  const notes = [];
  if (isSingleOutletSire(female)) {
    const target = Object.entries(characters).find(([name, item]) => name !== female
      && String(item?.profile?.base?.penetrationSource || '').trim() === female
      && ['inserted', 'spent'].includes(item?.profile?.base?.penetrationState))?.[0];
    if (target) notes.push(`${female}是泄殖腔，正用翻出的剑插着${target}，单孔同时只能用一边：被插入时剑应收回鞘里`);
  }
  if (male !== female && isSingleOutletSire(male) && ['inserted', 'spent'].includes(characters[male].profile?.base?.penetrationState)) {
    notes.push(`${male}是泄殖腔，自己的单孔正被插着，单孔同时只能用一边：被插入时剑收在鞘里，翻不出来`);
  }
  return notes.length ? `${notes.join('；')}（工具照记，剧情若有魔法或特殊设定请写清楚）。` : '';
}

/**
 * 身体做不做得到（1.6.0）：工具照记，只在回传讯息提醒一句。
 * - 同时插着几个地方：一般单剑一处，双剑两处，触手（剑身是触手或触手怪）不限
 * - 阴茎分娩的孕夫：剑就是产道，尿道口被插着时插不了别人，插着别人时尿道口也被占着
 */
function describeBodyConflicts(chatState, female, male) {
  const characters = chatState.characters || {};
  const notes = [];
  const sire = getSireRecord(chatState, male);
  const sireBase = characters[male]?.profile?.base;
  const sireRace = sireBase?.race || sire?.race || '';
  const sireTie = sireBase?.race ? sireBase : sire;
  const tentacle = sire?.swordShaft === 'tentacle' || getBaseRaceName(pickDominantRaceName(sireRace, sireTie?.bloodline || null, null, null, sireTie) || sireRace) === '触手怪';
  if (!tentacle) {
    const places = [];
    for (const [name, item] of Object.entries(characters)) {
      if (name === female) continue;
      const b = item?.profile?.base || {};
      if (String(b.penetrationSource || '').trim() === male && ['inserted', 'spent'].includes(b.penetrationState)) places.push({ label: b.penetrationChannel === 'both' ? `${name}（双穴）` : name, count: b.penetrationChannel === 'both' ? 2 : 1 });
      if (b.analPenetration?.source === male) places.push({ label: `${name}的肛门`, count: 1 });
    }
    const limit = sire?.swordTwin === true ? 2 : 1;
    const used = places.reduce((sum, place) => sum + place.count, 0);
    if (used >= limit) notes.push(`${male}${limit === 2 ? '只有一对双剑' : '只有一根剑'}，正插着${places.map((place) => place.label).join('、')}`);
  }
  const penile = (name) => Boolean(characters[name]) && getCharacterOutletLayout(characters[name].profile?.base) === 'penile';
  if (penile(male) && ['inserted', 'spent'].includes(characters[male].profile?.base?.penetrationState)) {
    notes.push(`${male}是阴茎分娩的孕夫，剑就是产道，尿道口正被插着时插不了别人`);
  }
  if (penile(female) && Object.entries(characters).some(([name, item]) => name !== female
    && String(item?.profile?.base?.penetrationSource || '').trim() === female && ['inserted', 'spent'].includes(item?.profile?.base?.penetrationState))) {
    notes.push(`${female}是阴茎分娩的孕夫，正用剑插着别人，尿道口（产道）同时被插不了`);
  }
  return notes.length ? `${notes.join('；')}（工具照记，剧情若有魔法或特殊设定请写清楚）。` : '';
}

/**
 * 插入或射精套用之后（1.8.1）：精方那一侧的初次与最近对象，以及卵方的肛门初次。
 * 照结算后的实际状态判断插在哪里；泄殖腔与肛门分娩的肛门就是产道，只有 virginity，不另记肛门初次。
 */
function recordSexPartners(chatState, args) {
  if (!['insert', 'deposit'].includes(String(args?.action || '').trim())) return;
  const female = String(args.female || '').trim();
  const male = String(args.male || '').trim();
  const profile = chatState.characters?.[female]?.profile;
  const base = profile?.base;
  if (!base) return;
  const vaginal = base.penetrationSource === male && ['inserted', 'spent'].includes(base.penetrationState);
  const anal = base.analPenetration?.source === male || (vaginal && base.penetrationChannel === 'both');
  if (anal && !ANAL_BIRTH_CANAL_LAYOUTS.has(getCharacterOutletLayout(base))) {
    const first = profile.experience?.analVirginity;
    // 没记录过的旧角色：只能确定现在有过了
    if (first === null || first === undefined) profile.experience = { ...(profile.experience || {}), analVirginity: first === null ? male : FIRST_PARTNER_UNKNOWN };
  }
  recordSirePartner(chatState, male, female, { vaginal });
}

function applyAddSperm(chatState, args) {
  const female = String(args?.female || '').trim();
  const male = String(args?.male || '').trim();
  // 精方有档案（已注册卵方的扶她，或精方档案）就以档案为准，避免同一人每次种族不同；
  // 档案没填体型时才接受本次的 maleBodySize
  const sireInfo = resolveSireBase(chatState, male);
  const fatherBase = sireInfo
    ? { ...sireInfo.base, bodySize: clampIndividualBodySize(sireInfo.base.bodySize) ?? clampIndividualBodySize(args?.maleBodySize) }
    : null;
  const argRace = args?.race ? parseRaceDescriptor(args.race) : null;
  const parsedRace = fatherBase ? parseRaceDescriptor(fatherBase.race || '人类') : (argRace || parseRaceDescriptor('人类'));
  const race = parsedRace.race || '人类';
  const raceNote = fatherBase && argRace?.race && argRace.race !== race
    ? `${male} 有档案，种族以档案的 ${race} 为准（本次传入 ${argRace.race}）。`
    : '';
  const ancestry = fatherBase
    ? getBloodlineInfo(race, fatherBase.bloodline ?? parsedRace.bloodline ?? null, fatherBase.bloodlineSource || null)
    : getBloodlineInfo(race, args?.bloodline ?? parsedRace.bloodline, args?.bloodline || parsedRace.bloodline ? 'explicit' : null);
  const action = String(args?.action || '').trim();
  let amount = Number(args?.amount);
  const character = chatState.characters?.[female];
  if (!female || !character) return { applied: false, message: `bsAddSperm skipped: unknown character ${female || '(empty)'}.` };
  if (!male) return { applied: false, message: 'bsAddSperm skipped: empty male.' };
  if (!['insert', 'deposit', 'withdraw'].includes(action)) {
    return { applied: false, message: 'bsAddSperm skipped: action 必须是 insert、deposit 或 withdraw。' };
  }
  if (!Number.isFinite(amount)) return { applied: false, message: 'bsAddSperm skipped: invalid amount.' };
  if (amount < 0) return { applied: false, message: 'bsAddSperm skipped: negative amount 请改用 bsDrainSperm 扣除精液。' };

  if (args.hasCondom !== undefined && typeof args.hasCondom !== 'boolean') return { applied: false, message: 'hasCondom 必须为 boolean。' };
  // 百合妊娠（1.6.5）：male 是已注册的卵方、没有精方档（不是扶她）时没有剑；在融卵药效中就改成贴合、射出卵液，
  // 没吃药就拒绝（两位卵方磨蹭交换的爱液不记）。扶她＝卵方＋同名精方档（1.2.0 起）
  const ovumGiver = male && male !== female && chatState.characters?.[male]?.profile && !getSireRecord(chatState, male) ? chatState.characters[male] : null;
  const ovumFactor = ovumGiver ? ovumBondFactor(ovumGiver.profile, Number(chatState.minutesPassed) || 0) : 0;
  if (ovumGiver && action !== 'withdraw') {
    if (!ovumFactor) return { applied: false, message: `bsAddSperm skipped for ${female}: ${male} 是卵方、没有阴茎（没有同名精方档），不能当精方射；两人磨蹭、交换爱液不记。她是扶她的话请使用者在精方分页给她建档；剧情里她吃了融卵药（或同效的法术）要先用 bsReproductiveIntervention 记下，才能让对方怀上两人的孩子。` };
    return applyOvumBondSquirt(chatState, female, male, args, action, amount, ovumFactor);
  }
  if (args.channel !== undefined && !SPERM_CHANNELS.includes(args.channel)) {
    return { applied: false, message: `bsAddSperm skipped for ${female}: channel 只能是 vaginal（产道）、anal（肛门）或 both（双剑同时插产道与肛门）。` };
  }
  const next = cloneValue(character);
  const base = next.profile?.base || {};
  const currentState = ['idle', 'inserted', 'spent'].includes(base.penetrationState)
    ? base.penetrationState
    : 'idle';
  const currentSource = String(base.penetrationSource || '').trim();

  // 外口布局（1.6.0）：泄殖腔只有一个外口、孕夫的产道通到肛门，这两种的肛交就是插进产道；
  // 其余布局的肛门是独立的一格（base.analPenetration），3P 时产道与肛门可以是两个人
  const layout = getCharacterOutletLayout(base);
  const singleCanal = ANAL_BIRTH_CANAL_LAYOUTS.has(layout);
  const analSlot = base.analPenetration && typeof base.analPenetration === 'object' ? base.analPenetration : null;
  const bodyNote = describeBodyConflicts(chatState, female, male);
  // 生殖器细节关着（1.6.0，系统页的开关）：只记产道，不记肛交与双穴，剑不锁、不演破处
  const genitalOff = chatState.genitalDetail === false;
  if (genitalOff && ['anal', 'both'].includes(args.channel) && action === 'insert') {
    return { applied: false, message: `bsAddSperm skipped for ${female}: 生殖器细节没开，只记产道的插入（肛交、双穴不记）。` };
  }

  if (action === 'insert') {
    if (amount !== 0) return { applied: false, message: `bsAddSperm skipped for ${female}: insert 的 amount 必须为 0。` };
    // 肛门那一格（1.6.0）
    if (args.channel === 'anal' && !singleCanal) {
      if (analSlot?.locked === true && analSlot.source !== male) {
        return { applied: false, message: `bsAddSperm skipped for ${female}: 肛门正被 ${analSlot.source} 的剑锁住，别人插不进来；先 withdraw（channel=anal，消退后拔出，或 forced=true 硬拔）。` };
      }
      if (base.penetrationChannel === 'both' && currentState !== 'idle' && currentSource && currentSource !== male) {
        return { applied: false, message: `bsAddSperm skipped for ${female}: ${currentSource} 的双剑正占着产道与肛门，先 withdraw。` };
      }
      const fit = buildPenetrationFit(base, {
        male, race, bloodline: ancestry.bloodline, fatherBase, args, femaleStretch: 0,
        swordOffset: getSireRecord(chatState, male) ? getEffectiveSwordOffset(getSireRecord(chatState, male), Number(chatState.minutesPassed) || 0) : (sireInfo?.swordOffset ?? 0),
      });
      const analHandoff = analSlot && analSlot.source && analSlot.source !== male ? analSlot.source : '';
      base.analPenetration = { state: 'inserted', source: male, condom: args.hasCondom ?? false, ...(fit.record ? { fit: fit.record } : {}) };
      base.latestSexDays = 0;
      next.profile.base = base;
      next.profile.experience = { ...(next.profile?.experience || {}), latestSexPartner: male };
      const newSession = recordIntimacyInsert(next.profile, male, {
        minutesPassed: Number(chatState.minutesPassed) || 0,
        compat: getCompatMultiplier(fit.fit) * aphrodisiacCompatMultiplier(next.profile, Number(chatState.minutesPassed) || 0)
          * getHaloIntimacyFactor(next.profile, male, Number(chatState.minutesPassed) || 0),
        compatLabel: fit.fit?.label ?? null,
        reproductiveSettings: chatState.reproductiveSettings,
      });
      if (fit.record && Object.hasOwn(THRUST_VIGOR, String(args.vigor))) base.analPenetration.fit.vigor = args.vigor;
      // 剑太大的肛交算脱肛（1.8.1），与宫脱同一张级差表
      const strainNotice = newSession && !fit.fit?.bridged && !fit.fit?.variable ? strainAnalInsert(next.profile, female, fit.fit?.diff, Number(chatState.minutesPassed) || 0) : '';
      if (strainNotice) next.profile.notify = { ...(next.profile.notify || {}), secondly: strainNotice };
      chatState.characters[female] = next;
      const vaginaNote = currentState !== 'idle' && currentSource && currentSource !== male ? `产道那边 ${currentSource} 还插着，两人同时在。` : '';
      const parts = [
        `bsAddSperm insert applied to ${female}: ${analHandoff ? `肛门 ${analHandoff} → ${male} handoff, ` : ''}肛门 inserted（channel=anal，肛门是独立的一格，不会受孕）.`,
        vaginaNote, fit.message, strainNotice ? `${strainNotice}。` : '', bodyNote, raceNote,
      ];
      return { applied: true, message: parts.filter(Boolean).join(' ') };
    }
    // 剑锁住（1.6.0）：那个口整段被占着，别人插不进来
    if (base.penetrationLocked === true && currentSource && currentSource !== male) {
      return { applied: false, message: `bsAddSperm skipped for ${female}: 正被 ${currentSource} 的剑锁住，别人插不进来；先 withdraw（消退后拔出，或 forced=true 硬拔）。` };
    }
    // 双剑同时插两个穴（1.6.0）：只有精方档案开了 swordTwin 的才行
    if (args.channel === 'both' && getSireRecord(chatState, male)?.swordTwin !== true) {
      return { applied: false, message: `bsAddSperm skipped for ${female}: channel=both 只给双剑（swordTwin）的精方，${male} 一次只能插一个地方。` };
    }
    if (args.channel === 'both' && !singleCanal && analSlot && analSlot.source !== male) {
      return { applied: false, message: `bsAddSperm skipped for ${female}: 肛门正被 ${analSlot.source} 插着，双剑插不了两个穴；先让他 withdraw（channel=anal）。` };
    }
    delete base.penetrationLocked;
    const anal = false;
    const both = args.channel === 'both' && !singleCanal;
    // 双剑占两个穴：肛门那一格若是他自己，并进来
    if (both && analSlot?.source === male) delete base.analPenetration;
    const singleCanalName = layout === 'cloaca' ? `${female}是泄殖腔，只有一个外口` : `${female}是孕夫，肛门就是产道`;
    const routedNote = args.channel === 'anal' && !anal ? `${singleCanalName}，肛交就是插进产道，照产道算。`
      : args.channel === 'both' && !both ? `${singleCanalName}，双剑两根挤进同一条产道，照产道算。`
        : '';
    const singleOutletNote = describeSingleOutletConflict(chatState, female, male);
    base.penetrationState = 'inserted';
    base.penetrationCondom = args.hasCondom ?? false;
    base.penetrationSource = male;
    if (both) base.penetrationChannel = 'both';
    else delete base.penetrationChannel;
    base.latestSexDays = 0;
    next.profile.base = base;
    const experience = { ...(next.profile?.experience || {}), latestSexPartner: male };
    // 子宫图的插入动画只给产道；第一次插进产道演破处（1.6.0，只是画面）
    const deflowered = !anal && (experience.virginity === null || experience.virginity === undefined);
    if (!anal) setVisualCue(next.profile, deflowered && !genitalOff ? 'deflower' : base.penetrationCondom ? 'insertCondom' : 'insert');
    // 肛交不算破处
    if (!anal && (experience.virginity === null || experience.virginity === undefined)) experience.virginity = male;
    next.profile.experience = experience;
    const prolapseBefore = getProlapseGrade(next.profile);
    const fit = buildPenetrationFit(base, {
      male, race, bloodline: ancestry.bloodline, fatherBase, args,
      // 经产扩张只在产道
      femaleStretch: anal ? 0 : getSheathStretch(next.profile?.experience),
      // 强精（1.5.4）：剑暂时加大
      swordOffset: getSireRecord(chatState, male) ? getEffectiveSwordOffset(getSireRecord(chatState, male), Number(chatState.minutesPassed) || 0) : (sireInfo?.swordOffset ?? 0),
    });
    // 激烈程度（1.8.0）：换姿势重插没再给就沿用
    const vigor = args.vigor ?? (currentState !== 'idle' && currentSource === male ? base.penetrationFit?.vigor : undefined);
    base.penetrationFit = fit.record;
    if (fit.record && Object.hasOwn(THRUST_VIGOR, String(vigor))) base.penetrationFit.vigor = vigor;
    // 性爱纪录：相容倍率照体型契合（含经产扩张）；同一场重复 insert 不重算
    const newSession = recordIntimacyInsert(next.profile, male, {
      minutesPassed: Number(chatState.minutesPassed) || 0,
      // 催情（1.5.4）：独立的契合倍率，乘在体型契合之外
      compat: getCompatMultiplier(fit.fit) * aphrodisiacCompatMultiplier(next.profile, Number(chatState.minutesPassed) || 0)
          * getHaloIntimacyFactor(next.profile, male, Number(chatState.minutesPassed) || 0),
      compatLabel: fit.fit?.label ?? null,
      reproductiveSettings: chatState.reproductiveSettings,
    });
    // 宫脱（1.6.0）：剑比鞘大到明显不合起，每一场（不是每次重插）往下拖一点
    // 肛交的剑太大不算进宫脱，算脱肛（1.8.1）；双剑两边都算
    let analNotice = '';
    if (newSession && !anal && !fit.fit?.bridged && !fit.fit?.variable) {
      addProlapse(next.profile, getSwordProlapseStrain(fit.fit?.diff), { now: Number(chatState.minutesPassed) || 0 });
      if (both) analNotice = strainAnalInsert(next.profile, female, fit.fit?.diff, Number(chatState.minutesPassed) || 0);
    }
    const prolapseNotice = noteProlapseWorsened({ base: next.profile.base, notify: {} }, female, prolapseBefore);
    const pushback = anal ? '' : applyInsertionPushback(next.profile, female);
    const secondly = [pushback, fit.notice, prolapseNotice, analNotice].filter(Boolean).join('；');
    if (secondly) next.profile.notify = { ...(next.profile.notify || {}), secondly };
    chatState.characters[female] = pushback ? syncCharacterStageFromProfile(next) : next;
    const handoff = currentState !== 'idle' && currentSource && currentSource !== male;
    return {
      applied: true,
      message: `bsAddSperm insert applied to ${female}: ${handoff ? `${currentSource} → ${male} handoff, ` : ''}penetrationState=inserted${both ? ', channel=both（双剑一根插产道、一根插肛门）' : ''}.${analSlot && analSlot.source !== male && !both ? ` 肛门那边 ${analSlot.source} 还插着，两人同时在。` : ''}${routedNote ? ` ${routedNote}` : ''}${pushback ? ` ${pushback}。` : ''}${fit.message ? ` ${fit.message}` : ''}${singleOutletNote ? ` ${singleOutletNote}` : ''}${bodyNote ? ` ${bodyNote}` : ''}${raceNote ? ` ${raceNote}` : ''}`,
    };
  }

  // 这次 withdraw／deposit 对的是哪一格：明说 anal，或他只在肛门那一格
  const useAnalSlot = !singleCanal && (args.channel === 'anal'
    || (args.channel === undefined && !(currentState !== 'idle' && currentSource === male) && analSlot?.source === male));

  if (action === 'withdraw' && useAnalSlot) {
    if (amount !== 0) return { applied: false, message: `bsAddSperm skipped for ${female}: withdraw 的 amount 必须为 0。` };
    if (analSlot && analSlot.source !== male) {
      return { applied: false, message: `bsAddSperm skipped for ${female}: 肛门插着的是 ${analSlot.source}，不是 ${male}。` };
    }
    const forced = analSlot?.locked === true && args.forced === true;
    const now = Number(chatState.minutesPassed) || 0;
    const thrustNotice = settleReportedThrust(next.profile, female, args, now, { vaginal: false });
    const unlockNotice = forced ? strainAnalUnlock(next.profile, female, now) : '';
    if (unlockNotice) next.profile.notify = { ...(next.profile.notify || {}), secondly: [thrustNotice, unlockNotice].filter(Boolean).join('；') };
    const unlockNote = forced ? ` 锁还没消退就硬拔：肛门被拉伤，很痛${unlockNotice ? `；${unlockNotice}` : ''}。` : analSlot?.locked === true ? ' 锁已消退，顺利拔出。' : '';
    delete base.analPenetration;
    next.profile.base = base;
    chatState.characters[female] = next;
    return { applied: true, message: `bsAddSperm withdraw applied to ${female}: 肛门 idle.${unlockNote}${thrustNotice ? ` ${thrustNotice}。` : ''}` };
  }

  if (action === 'withdraw') {
    if (amount !== 0) return { applied: false, message: `bsAddSperm skipped for ${female}: withdraw 的 amount 必须为 0。` };
    if (currentState !== 'idle' && currentSource && currentSource !== male) {
      return { applied: false, message: `bsAddSperm skipped for ${female}: 当前插入来源是 ${currentSource}，不是 ${male}。` };
    }
    // 剑锁住（1.6.0）：消退后拔出照常；forced=true 是还没消退就硬拔，产道往外拖一把（双剑的肛门那一根算脱肛）
    const wasLocked = base.penetrationLocked === true;
    const forced = wasLocked && args.forced === true;
    const lockedBoth = base.penetrationChannel === 'both';
    // 抽送多久、多激烈（1.8.0）：推进时间时没算到的，照模型回报的总分钟数补上
    const thrustNotice = settleReportedThrust(next.profile, female, args, Number(chatState.minutesPassed) || 0, { anal: false });
    let unlockNote = '';
    if (forced) {
      const prolapseBefore = getProlapseGrade(next.profile);
      addProlapse(next.profile, FORCED_UNLOCK_STRAIN, { now: Number(chatState.minutesPassed) || 0 });
      const prolapseNotice = [
        noteProlapseWorsened({ base: next.profile.base, notify: {} }, female, prolapseBefore),
        lockedBoth ? strainAnalUnlock(next.profile, female, Number(chatState.minutesPassed) || 0) : '',
      ].filter(Boolean).join('；');
      if (prolapseNotice) next.profile.notify = { ...(next.profile.notify || {}), secondly: [thrustNotice, prolapseNotice].filter(Boolean).join('；') };
      const strained = isProlapseEnabled() ? '（加重宫脱）' : '';
      unlockNote = ` 锁还没消退就硬拔：${lockedBoth ? `产道被往外拖了一把${strained}，肛门也被拉伤` : `产道被往外拖了一把${strained}`}，很痛${prolapseNotice ? `；${prolapseNotice}` : ''}。`;
    } else if (wasLocked) unlockNote = ' 锁已消退，顺利拔出。';
    delete base.penetrationLocked;
    base.penetrationState = 'idle';
    base.penetrationSource = null;
    base.penetrationCondom = false;
    base.penetrationFit = null;
    delete base.penetrationChannel;
    next.profile.base = base;
    chatState.characters[female] = next;
    return { applied: true, message: `bsAddSperm withdraw applied to ${female}: penetrationState=idle.${unlockNote}${thrustNotice ? ` ${thrustNotice}。` : ''}` };
  }

  if (amount <= 0) return { applied: false, message: `bsAddSperm skipped for ${female}: deposit 的 amount 必须为正数。` };
  if (useAnalSlot) {
    if (analSlot?.state !== 'inserted') {
      return { applied: false, message: `bsAddSperm skipped for ${female}: 肛门那一格当前为 ${analSlot?.state || 'idle'}，必须先 action=insert、channel=anal。` };
    }
    if (analSlot.source !== male) {
      return { applied: false, message: `bsAddSperm skipped for ${female}: 肛门插着的是 ${analSlot.source}，不是 ${male}。` };
    }
  } else {
    if (currentState !== 'inserted') {
      return { applied: false, message: `bsAddSperm skipped for ${female}: 当前状态为 ${currentState}，必须先 action=insert、amount=0。` };
    }
    if (currentSource && currentSource !== male) {
      return { applied: false, message: `bsAddSperm skipped for ${female}: 当前插入来源是 ${currentSource}，不是 ${male}。` };
    }
  }
  const thrustNotice = settleReportedThrust(next.profile, female, args, Number(chatState.minutesPassed) || 0, { vaginal: !useAnalSlot, anal: useAnalSlot });
  // 精量（1.6.0）：模型照平常给，系统乘上精方档案的倍率
  const semenVolume = normalizeSemenVolume(getSireRecord(chatState, male)?.semenVolume);
  const requestedAmount = amount;
  if (semenVolume !== 1) amount = Math.round(amount * semenVolume * 100) / 100;
  const anal = useAnalSlot;
  const both = !useAnalSlot && base.penetrationChannel === 'both';
  const insertedChannel = anal ? 'anal' : both ? 'both' : 'vaginal';
  const slotFit = anal ? analSlot.fit : base.penetrationFit;
  // 泄殖腔与孕夫的 anal、both 在 insert 时已改走产道，deposit 再写一次也认
  const requestedChannel = ['anal', 'both'].includes(args.channel) && singleCanal ? 'vaginal' : args.channel;
  if (!anal && requestedChannel !== undefined && requestedChannel !== insertedChannel) {
    return { applied: false, message: `bsAddSperm skipped for ${female}: 这次插入的是${{ anal: '肛门', both: '产道与肛门（双剑）', vaginal: '产道' }[insertedChannel]}，要换地方先重新 insert。` };
  }

  // 只记个体已知的体型（已注册角色或本次插入给过）；种族平均不必存，受孕时再查
  const maleBodySize = clampIndividualBodySize(fatherBase?.bodySize)
    ?? (slotFit?.male === male ? clampIndividualBodySize(slotFit.maleBodySize) : null)
    ?? clampIndividualBodySize(args?.maleBodySize);
  const config = normalizeReproductiveSettings(chatState.reproductiveSettings);
  const hasCondom = args.hasCondom ?? (anal ? analSlot.condom : base.penetrationCondom) ?? false;
  // 射精沿用插入时的型态：变化态的套子尺寸与子宫容量按变化态体型；精液纪录与受孕胎重仍记常态（那是遗传上的体型）
  const insertedFit = slotFit?.male === male ? slotFit : null;
  const maleAltForm = (args.maleAltForm ?? insertedFit?.maleAltForm) === true;
  const femaleAltForm = (args.femaleAltForm ?? insertedFit?.femaleAltForm) === true;
  // 套子照精方的尺寸做：容量以人类为准，按精方体型每级翻倍
  const maleSize = resolveBodySize({ race, bloodline: ancestry?.bloodline ?? null, bodySize: maleBodySize });
  const maleFormSize = maleSize.kind === 'fixed' ? (maleAltForm ? getAltFormBodySize(maleSize) ?? maleSize.size : maleSize.size) : null;
  const condomCapacity = config.condomCapacity * (maleFormSize !== null ? getBodySizeVolumeFactor(maleFormSize) : 1);
  const femaleFormSize = femaleAltForm
    ? getAltFormBodySize(resolveBodySize({ race: base.race, bloodline: base.bloodline, bodySize: base.bodySize }))
    : null;
  const condomOverflow = hasCondom && amount > condomCapacity; const condomFailed = condomOverflow || (hasCondom && Math.random() >= config.condomReliability); const condomFailReason = condomFailed ? (condomOverflow ? 'overflow' : 'tear') : null;
  const enteredAmount = hasCondom && !condomFailed ? 0 : amount;
  // 肛交：射进直肠，只有外流的一点进产道
  // 双剑（both）：两根各射一半，进直肠的那一半照肛交算
  const analPart = anal ? enteredAmount : both ? enteredAmount / 2 : 0;
  const leakedAmount = Math.round(analPart * ANAL_LEAK_TO_VAGINA * 100) / 100;
  const vaginalAmount = enteredAmount - analPart + leakedAmount;
  if (analPart > 0) base.analSemen = Math.round(((Number(base.analSemen) || 0) + analPart - leakedAmount) * 100) / 100;
  if (!anal) base.penetrationCondom = hasCondom;
  // 父方衍生类型有档案就由档案带入，不再依赖模型每次在 race 写前缀
  const maleDerivedType = fatherBase ? (fatherBase.derivedType || null) : (parsedRace.derivedType || null);
  // 精子品质在射精当下记快照，比照体型；未注册的一次性对象为 1。之后改档案不影响已射进去的。
  // 有精方档案时记的是有效品质（季节、精力周期、存量、禁欲都算进去），射完再扣存量
  const nowMinutes = Number(chatState.minutesPassed) || 0;
  const qualityState = getSireQualityState(chatState, male, { minutesPassed: nowMinutes });
  const quality = qualityState ? qualityState.effective : (sireInfo ? sireInfo.spermQuality : 1);
  // 男方避孕（1.5.4）：照可靠度掷，掷中这一次的精液进去了但没有活性（与事后避孕失活同一个标记）
  const sireRecordNow = getSireRecord(chatState, male);
  const malePill = sireRecordNow ? pillSuppression({ base: sireRecordNow }, nowMinutes) : 0;
  const inert = malePill > 0 && Math.random() < malePill;
  consumeSireReserve(chatState, male, { minutesPassed: nowMinutes });
  // 共池：未满先填空位，满了按「流入、混匀、等量流出」，回传当场流出的量
  let spilled = 0;
  // 储精囊（1.6.3）：射进来的身体自动收一小份，不进子宫
  const storeOpen = vaginalAmount > 0 && canStoreSperm(next.profile) && isSpermStoreOpen(next.profile);
  // 囊满了就不收，全进子宫
  if (storeOpen) decaySpermStore(base, nowMinutes, getSpermStorageDays(next.profile));
  const autoStored = storeOpen ? Math.min(vaginalAmount * SPERM_STORE_AUTO_SHARE, getSpermStoreRoom(next.profile)) : 0;
  if (autoStored > 0) {
    addToSpermStore(base, [{ male, race, ...ancestry, derivedType: maleDerivedType, bodySize: maleBodySize, quality, blocked: inert, value: autoStored }],
      nowMinutes, getSpermStoreCapacity(next.profile));
  }
  if (vaginalAmount - autoStored > 0) {
    spilled = depositPooledSource(base, {
      male, race, ...ancestry, derivedType: maleDerivedType, bodySize: maleBodySize, quality,
      minutesPassed: nowMinutes, value: vaginalAmount - autoStored, blocked: inert,
    }, getCharacterSemenCapacity(femaleFormSize === null ? next.profile
      : { ...next.profile, base: { ...base, bodySize: femaleFormSize } }), nowMinutes).spilled;
    delete base.spermPool.capacitySignature; // 下次生殖推进先按恢复常态后的容量检查。
  }
  // 扶她吃了融卵药（1.6.5）：同一次射精也带出她的一颗卵（进了产道才算；套子挡住、射进直肠的不带卵）
  const futaOvum = vaginalAmount > 0 && chatState.characters?.[male]?.profile && male !== female
    ? depositOvumFluid(chatState, next.profile, male, nowMinutes, femaleFormSize) : null;
  if (futaOvum?.spilled) spilled += futaOvum.spilled;
  next.profile.lastCondomResult = { hasCondom, condomFailed, condomFailReason, enteredAmount, ...(anal || both ? { channel: insertedChannel } : {}), minutesPassed: Number(chatState.minutesPassed) || 0 };
  base.latestSexDays = 0;
  // 剑锁住（1.6.0）：精方档案开了 swordLock，射精后锁住，拔出前精液排不出来、别人插不进来（锁的是他插着的那一格）
  const locked = !genitalOff && getSireRecord(chatState, male)?.swordLock === true;
  if (anal) {
    base.analPenetration = { ...analSlot, state: 'spent', condom: hasCondom };
    if (locked) base.analPenetration.locked = true;
    else delete base.analPenetration.locked;
  } else {
    base.penetrationState = 'spent';
    base.penetrationSource = male;
    if (locked) base.penetrationLocked = true;
    else delete base.penetrationLocked;
  }
  next.profile.base = base;
  const experience = {
    ...(next.profile?.experience || {}),
    latestSexPartner: male,
  };
  // 肛交不算破处（insert 已经这样，射精时也一样）
  if (!anal && (experience.virginity === null || experience.virginity === undefined)) {
    experience.virginity = male;
  }
  next.profile.experience = experience;
  if (enteredAmount > 0) {
    // 精液加成：内射才算，品质高的加、低的扣（不低于这一场插入加上去的量）
    recordIntimacySemen(next.profile, male, { minutesPassed: Number(chatState.minutesPassed) || 0, quality, gainFactor: getHaloIntimacyFactor(next.profile, male, Number(chatState.minutesPassed) || 0), reproductiveSettings: chatState.reproductiveSettings });
    applyOdorGain(next.profile, Math.min(18, 4 + Math.log10(Math.max(1, enteredAmount)) * 4));
    if (!anal) setVisualCue(next.profile, condomFailed ? (condomOverflow ? 'condomOverflow' : 'condomBreak') : 'ejaculate');
  } else if (hasCondom && !anal) setVisualCue(next.profile, 'ejaculateCondom');
  // 前驱的精液催熟只看进了产道的量
  const ripening = vaginalAmount > 0 ? applyProdromalSemenRipening(next.profile, female) : null;
  if (ripening) next.profile.notify = { ...(next.profile.notify || {}), secondly: [thrustNotice, ripening].filter(Boolean).join('；') };
  chatState.characters[female] = ripening ? syncCharacterStageFromProfile(next) : next;
  return { applied: true, message: `bsAddSperm deposit applied to ${female}: ${anal ? '肛门 spent' : 'penetrationState=spent'}${semenVolume !== 1 ? `，${male} 的精量是平时的 ${semenVolume} 倍：amount ${requestedAmount} × ${semenVolume} ＝ ${amount}` : ''}, hasCondom=${hasCondom}, condomFailed=${condomFailed}${condomFailReason ? ` (${condomFailReason === 'overflow' ? '超过容量撑破' : '套子破裂'})` : ''}, enteredAmount=${enteredAmount}${anal ? `, channel=anal（射进直肠，不会受孕；外流进产道 ${leakedAmount}，肛内残精约 ${Math.round(Number(base.analSemen) || 0)}，约 3 小时减半、排便清空）` : ''}${both ? `, channel=both（双剑各射一半：产道 ${Math.round((enteredAmount - analPart) * 100) / 100}、直肠 ${Math.round(analPart * 100) / 100}，直肠外流进产道 ${leakedAmount}，肛内残精约 ${Math.round(Number(base.analSemen) || 0)}）` : ''}${inert && enteredAmount > 0 ? '，男方服了避孕药：这次的精液没有活性' : ''}${spilled > 0 ? `，超过子宫容量当场流出 ${Math.round(spilled)}` : ''}${autoStored > 0 ? `，储精囊自动收了约 ${Math.round(autoStored * 10) / 10}（囊里共约 ${Math.round(getSpermStoreTotal(base))}）` : ''}（系统结算，不代表角色知情；下轮承接）.${locked ? ` ${male} 的剑射精后锁住了（penetrationLocked）：约 10–30 分钟消退前拔不出来，这段时间精液排不出来、别人也插不进来；消退后照常 withdraw${anal ? '（channel=anal）' : ''}，还没消退就硬拔给 forced=true（${anal ? '会拉伤肛门' : '会加重宫脱'}）。` : ''}${ripening ? ` ${ripening}。` : ''}${thrustNotice ? ` ${thrustNotice}。` : ''}${futaOvum ? ` ${male} 在融卵药效中，这次也带出她的一颗卵，化成约 ${Math.round(futaOvum.value)} 的卵液进了 ${female} 体内（她还剩 ${futaOvum.eggsLeft} 颗卵）。` : ''}${raceNote ? ` ${raceNote}` : ''}` };
}

/**
 * 融卵（1.6.5）：从吃药的卵方（giver）身上带走一颗卵，化成卵液进 receiver 的共池。
 * 卵液是池里的一份来源，身份照 giver 的卵方档案，品质是她这一轮的卵子品质，走精液的规则等排卵、衰减、竞争；
 * 标 ovumFusion，一份只带一颗卵：受精一次就标 ovumSpent，之后只占量。量＝OVUM_FLUID_BASE × 她的体型容积倍率 × 药效倍率。
 * giver 没在药效中或没有卵时回传 null（不动任何东西）。
 */
function depositOvumFluid(chatState, receiverProfile, giverName, nowMinutes, receiverFormSize = null) {
  const giver = chatState.characters?.[giverName];
  const factor = giver?.profile ? ovumBondFactor(giver.profile, nowMinutes) : 0;
  const giverBase = giver?.profile?.base;
  if (!factor || !giverBase || !(Math.floor(Number(giverBase.eggs) || 0) > 0)) return null;
  const race = parseRaceDescriptor(giverBase.race || '人类').race || '人类';
  const size = resolveBodySize({ race, bloodline: giverBase.bloodline, bodySize: giverBase.bodySize });
  const volume = OVUM_FLUID_BASE * (size.kind === 'fixed' ? getBodySizeVolumeFactor(size.size) : 1) * factor;
  const quality = normalizeEggQuality(giverBase.cycleEggQuality ?? giverBase.eggQuality ?? 1);
  const base = receiverProfile.base;
  const spilled = depositPooledSource(base, {
    male: giverName, race, ...getBloodlineInfo(race, giverBase.bloodline, giverBase.bloodlineSource),
    derivedType: giverBase.derivedType ? String(giverBase.derivedType) : null,
    bodySize: clampIndividualBodySize(giverBase.bodySize), quality, value: volume, minutesPassed: nowMinutes,
    ovumFusion: true, ovumKey: `${giverName}@${nowMinutes}#${Math.floor(Number(giverBase.eggs) || 0)}`,
  }, getCharacterSemenCapacity(receiverFormSize === null ? receiverProfile
    : { ...receiverProfile, base: { ...base, bodySize: receiverFormSize } }), nowMinutes).spilled;
  delete base.spermPool.capacitySignature;
  const nextGiver = cloneValue(giver);
  nextGiver.profile.base.eggs = Math.floor(Number(giverBase.eggs) || 0) - 1;
  if (nextGiver.profile.base.spermPool) invalidatePooledSegment(nextGiver.profile.base);
  chatState.characters[giverName] = nextGiver;
  return { value: volume, spilled, eggsLeft: nextGiver.profile.base.eggs };
}

/**
 * 吃了融卵药、没有阴茎的卵方当精方（1.6.5，百合妊娠）：没有剑的插入是贴合——
 * 不看体型契合、不算破处、不拖宫脱、不顶胎儿、不锁、不戴套；射出的只有她的卵液，她子宫里别人的精液不跟着走（要搬用 bsDrainSperm transfer）。
 */
function applyOvumBondSquirt(chatState, female, male, args, action, amount, factor) {
  const skip = (message) => ({ applied: false, message: `bsAddSperm skipped for ${female}: ${message}` });
  if (['anal', 'both'].includes(args.channel)) return skip('融卵只走产道，channel 不给或给 vaginal。');
  const character = chatState.characters[female];
  const next = cloneValue(character);
  const base = next.profile.base || (next.profile.base = {});
  const now = Number(chatState.minutesPassed) || 0;
  const currentState = ['idle', 'inserted', 'spent'].includes(base.penetrationState) ? base.penetrationState : 'idle';
  const currentSource = String(base.penetrationSource || '').trim();
  if (base.penetrationLocked === true && currentSource && currentSource !== male) {
    return skip(`正被 ${currentSource} 的剑锁住，先 withdraw（消退后拔出，或 forced=true 硬拔）。`);
  }
  if (action === 'insert') {
    if (amount !== 0) return skip('insert 的 amount 必须为 0。');
    const handoff = currentState !== 'idle' && currentSource && currentSource !== male;
    Object.assign(base, { penetrationState: 'inserted', penetrationSource: male, penetrationCondom: false, penetrationFit: null, latestSexDays: 0 });
    delete base.penetrationChannel;
    delete base.penetrationLocked;
    next.profile.experience = { ...(next.profile.experience || {}), latestSexPartner: male };
    recordIntimacyInsert(next.profile, male, { minutesPassed: now,
      compat: aphrodisiacCompatMultiplier(next.profile, now) * getHaloIntimacyFactor(next.profile, male, now), compatLabel: '贴合', reproductiveSettings: chatState.reproductiveSettings });
    chatState.characters[female] = next;
    return { applied: true, message: `bsAddSperm insert applied to ${female}: ${handoff ? `${currentSource} → ${male} handoff, ` : ''}penetrationState=inserted（${male} 在融卵药效中，两人贴合：没有剑，不算破处、不看体型契合）.` };
  }
  if (currentState !== 'inserted') return skip(`当前状态为 ${currentState}，必须先 action=insert、amount=0。`);
  if (currentSource && currentSource !== male) return skip(`当前插入来源是 ${currentSource}，不是 ${male}。`);
  const ovum = depositOvumFluid(chatState, next.profile, male, now);
  if (!ovum) return skip(`${male} 体内现在没有卵（排卵后到月经前才有），射不出卵液；两人交换的爱液不记。`);
  Object.assign(base, { penetrationState: 'spent', penetrationSource: male, latestSexDays: 0 });
  next.profile.experience = { ...(next.profile.experience || {}), latestSexPartner: male };
  recordIntimacySemen(next.profile, male, { minutesPassed: now, quality: 1, reproductiveSettings: chatState.reproductiveSettings });
  chatState.characters[female] = next;
  return { applied: true, message: `bsAddSperm deposit applied to ${female}: penetrationState=spent，${male} 射出带着她一颗卵的卵液约 ${Math.round(ovum.value)}（药效 ${factor} 倍；amount 不影响卵液量）${ovum.spilled > 0 ? `，超过子宫容量当场流出 ${Math.round(ovum.spilled)}` : ''}；${male} 还剩 ${ovum.eggsLeft} 颗卵。卵液跟精液一样要等 ${female} 有卵、照池的规则衰减与竞争，一份只能受精一次；成了就是两人的女儿（系统结算，不代表一定怀上）.` };
}

function applyDrainSperm(chatState, args) {
  const female = String(args?.female || '').trim();
  const amount = Number(args?.amount || 0);
  const character = chatState.characters?.[female];
  if (!female || !character) return { applied: false, message: `bsDrainSperm skipped: unknown character ${female || '(empty)'}.` };
  if (!Number.isFinite(amount) || amount <= 0) return { applied: false, message: 'bsDrainSperm skipped: invalid amount.' };
  const mode = String(args?.mode || 'drain').trim();
  if (mode === 'store' || mode === 'release') return applySpermStoreTransfer(chatState, female, character, amount, mode, String(args?.male || '').trim());
  if (mode === 'transfer') return applySpermTransferToFemale(chatState, female, character, amount, String(args?.to || '').trim(), String(args?.male || '').trim());
  if (mode !== 'drain') return { applied: false, message: `bsDrainSperm skipped: 不认得的 mode ${mode}（drain／store／release／transfer）。` };
  // 剑锁住（1.6.0）：堵着，拔出前排不出来
  if (character.profile?.base?.penetrationLocked === true) {
    return { applied: false, message: `bsDrainSperm skipped for ${female}: 正被 ${character.profile.base.penetrationSource || '精方'} 的剑锁住，拔出前排不出来。` };
  }

  const next = cloneValue(character);
  const base = next.profile?.base || {};
  // amount 是绝对尝试量；沿当前比例连续排出，保留品质阻力，不逐笔取整或封顶尝试量
  const result = drainSpermPool(base.spermContacts || [], amount);
  base.spermContacts = result.sources;
  invalidatePooledSegment(base);
  projectPooledSperms(base);
  next.profile.base = base;
  chatState.characters[female] = next;
  return { applied: true,
    drainResult: { minute: Number(chatState.minutesPassed) || 0, attempted: result.attempted,
      before: result.before, removed: result.removed, remaining: result.remaining, sources: result.details },
    message: `${describeDrainResult(female, result.remaining, result.sources)}${getSpermStoreTotal(base) > 0 ? `（储精囊里的约 ${Math.round(getSpermStoreTotal(base))} 不受影响）` : ''}`,
  };
}

/**
 * bsDrainSperm 的储精囊两个方向（1.6.3）：
 * store 把子宫里的按比例吸进储精囊（不看品质）；release 把囊里的按比例放回子宫，下次推进时间照常参与受精。
 * 没有储精能力的拒绝；孕中期起（以及产后恢复）宫颈封住，两个方向都不行。
 */
function applySpermStoreTransfer(chatState, female, character, amount, mode, male = '') {
  const skip = (message) => ({ applied: false, message: `bsDrainSperm ${mode} skipped for ${female}: ${message}` });
  if (!canStoreSperm(character.profile)) return skip('她没有储精囊（种族不能储精，角色卡也没写明），只能照常排出。');
  if (!isSpermStoreOpen(character.profile)) {
    return skip(PREGNANCY_STAGES.includes(String(character.profile?.base?.stage || ''))
      ? '孕中期起宫颈黏液栓封住了，收不进去也放不出来；囊里的照样留着，等产后回到月经周期。'
      : '现在不在月经周期里（产后恢复、假孕等），储精囊封着；囊里的照样留着。');
  }
  const next = cloneValue(character);
  const base = next.profile.base;
  const now = Number(chatState.minutesPassed) || 0;
  const capacity = getSpermStoreCapacity(next.profile);
  const uterusCapacity = getCharacterSemenCapacity(next.profile);
  decaySpermStore(base, now, getSpermStorageDays(next.profile));
  if (mode === 'store') {
    const room = getSpermStoreRoom(next.profile);
    if (!(room >= 0.5)) return skip(`储精囊满了（约 ${Math.round(capacity)}），要先 release 放一些回子宫才收得进去。`);
    const parts = takeFromUterus(base, Math.min(amount, room), { male });
    const moved = parts.reduce((sum, part) => sum + part.value, 0);
    if (!(moved > 0)) return skip(male ? `子宫里没有 ${male} 的精液。` : '子宫里没有可以收的精液。');
    invalidatePooledSegment(base);
    projectPooledSperms(base);
    const { spilled } = addToSpermStore(base, parts, now, capacity);
    setVisualCue(next.profile, 'spermStore');
    next.profile.base = base;
    chatState.characters[female] = next;
    const left = (base.spermContacts || []).reduce((sum, source) => sum + (Number(source.value) || 0), 0);
    return { applied: true, storeResult: { minute: now, mode, moved, spilled, stored: getSpermStoreTotal(base) },
      message: `bsDrainSperm store applied to ${female}: ${male ? `只收 ${male} 的，` : ''}收进储精囊约 ${Math.round(moved)}${getSpermStoreRoom(next.profile) < 0.5 ? '（囊装满了）' : ''}，囊里共约 ${Math.round(getSpermStoreTotal(base))}／${Math.round(capacity)}，子宫里还留 ${Math.round(left)}。存着的不会受孕，月经、排精也带不走，照半衰期慢慢少；要用时 mode=release 放回子宫。` };
  }
  const parts = takeFromSpermStore(base, amount, { male });
  const moved = parts.reduce((sum, part) => sum + part.value, 0);
  if (!(moved > 0)) {
    if (!male) return skip('储精囊是空的。');
    const inside = listSpermStoreMales(base);
    return skip(`储精囊里没有 ${male} 的${inside.length ? `（囊里有：${inside.join('、')}）` : '，囊是空的'}。`);
  }
  let spilled = 0;
  for (const part of parts) {
    spilled += depositPooledSource(base, { ...identityOf(part), value: part.value, storedAtMinute: part.storedAtMinute, minutesPassed: now }, uterusCapacity, now).spilled;
  }
  delete base.spermPool.capacitySignature;
  setVisualCue(next.profile, 'spermRelease');
  next.profile.base = base;
  chatState.characters[female] = next;
  const who = summarizeSpermStore({ spermStore: { entries: parts } })
    .map((group) => `${group.male}（${describeStoredAge(group.storedAtMinute, now)}存的，约 ${Math.round(group.value)}）`).join('、');
  return { applied: true, storeResult: { minute: now, mode, moved, spilled, stored: getSpermStoreTotal(base) },
    message: `bsDrainSperm release applied to ${female}: 从储精囊放出约 ${Math.round(moved)} 进输卵管：${who}${spilled > 0 ? `；子宫装不下，当场流出约 ${Math.round(spilled)}` : ''}；囊里还剩约 ${Math.round(getSpermStoreTotal(base))}。放回子宫的跟一般精液一样，之后推进时间照常参与受精，也照常会被月经或排精带走（系统结算，不代表一定怀上）。` };
}

/**
 * bsDrainSperm 的 transfer（1.6.5）：把她子宫里的精液搬进另一位卵方体内（口移、道具吸出再注入、触手搬运……）。
 * 照各份比例取出、身份不变（精方、种族、血统、品质快照），孩子的父亲仍是原精方；amount 就是进到对方体内的量，不另算损耗。
 * 进对方体内照射精进产道处理：子宫容量照她、储精囊照样自动收一小份；不推进时间，不碰搬出那一方的储精囊。
 */
function applySpermTransferToFemale(chatState, female, character, amount, to, male = '') {
  const skip = (message) => ({ applied: false, message: `bsDrainSperm transfer skipped for ${female}: ${message}` });
  if (!to) return skip('mode=transfer 要给 to（接收的那一位）。');
  if (to === female) return skip('to 不能是她自己。');
  const target = chatState.characters?.[to];
  if (!target?.profile) return skip(`找不到已注册角色 ${to}；只能搬进已注册的卵方体内。`);
  const frozenHost = getWombReturnHost(target);
  if (frozenHost) return skip(`${to} 正在 ${frozenHost} 体内作为胎儿，生理状态已冻结。`);
  if (character.profile?.base?.penetrationLocked === true) {
    return skip(`正被 ${character.profile.base.penetrationSource || '精方'} 的剑锁住，拔出前取不出来。`);
  }
  if (target.profile?.base?.penetrationLocked === true) {
    return skip(`${to} 正被 ${target.profile.base.penetrationSource || '精方'} 的剑锁住，送不进去。`);
  }
  const giver = cloneValue(character);
  const giverBase = giver.profile.base;
  const parts = takeFromUterus(giverBase, amount, { male });
  const moved = parts.reduce((sum, part) => sum + part.value, 0);
  if (!(moved > 0)) {
    const inside = [...new Set((giverBase.spermContacts || []).filter((source) => Number(source.value) > 0).map((source) => String(source.male || '')))].filter(Boolean);
    return skip(male
      ? `她子宫里没有 ${male} 的精液${inside.length ? `（现在有：${inside.join('、')}）` : ''}。`
      : '她子宫里没有精液可以搬。');
  }
  invalidatePooledSegment(giverBase);
  projectPooledSperms(giverBase);
  giver.profile.base = giverBase;

  const receiver = cloneValue(target);
  const base = receiver.profile.base || (receiver.profile.base = {});
  const now = Number(chatState.minutesPassed) || 0;
  // 储精囊（1.6.3）：跟射进产道一样，身体自动收一小份
  const storeOpen = canStoreSperm(receiver.profile) && isSpermStoreOpen(receiver.profile);
  if (storeOpen) decaySpermStore(base, now, getSpermStorageDays(receiver.profile));
  const autoStored = storeOpen ? Math.min(moved * SPERM_STORE_AUTO_SHARE, getSpermStoreRoom(receiver.profile)) : 0;
  const storeShare = moved > 0 ? autoStored / moved : 0;
  if (autoStored > 0) {
    addToSpermStore(base, parts.map((part) => ({ ...part, viaFemale: female, value: part.value * storeShare })), now, getSpermStoreCapacity(receiver.profile));
  }
  const capacity = getCharacterSemenCapacity(receiver.profile);
  let spilled = 0;
  for (const part of parts) {
    const value = part.value * (1 - storeShare);
    if (!(value > 0)) continue;
    spilled += depositPooledSource(base, { ...part, viaFemale: female, value, minutesPassed: now }, capacity, now).spilled;
  }
  if (base.spermPool) delete base.spermPool.capacitySignature;
  base.latestSexDays = 0;
  receiver.profile.base = base;
  // 孕中期起照样灌得进去（不会受孕）；产兆前驱中跟射进来一样催熟子宫颈
  const ripening = applyProdromalSemenRipening(receiver.profile, to);
  if (ripening) receiver.profile.notify = { ...(receiver.profile.notify || {}), secondly: ripening };
  chatState.characters[female] = giver;
  chatState.characters[to] = ripening ? syncCharacterStageFromProfile(receiver) : receiver;
  const left = (giverBase.spermContacts || []).reduce((sum, source) => sum + (Number(source.value) || 0), 0);
  const who = [...new Set(parts.map((part) => String(part.male || '未知')))].join('、');
  return { applied: true,
    transferResult: { minute: now, from: female, to, moved, spilled, autoStored },
    message: `bsDrainSperm transfer applied: 从 ${female} 体内取出约 ${Math.round(moved)} 送进 ${to} 体内（${who} 的${male ? '' : '，各精方按比例'}）${spilled > 0 ? `；${to} 的子宫装不下，当场流出约 ${Math.round(spilled)}` : ''}${autoStored > 0 ? `；${to} 的储精囊自动收了约 ${Math.round(autoStored * 10) / 10}` : ''}；${female} 体内还留约 ${Math.round(left)}。送进去的照 ${to} 的条件参与受精，父亲仍是原精方（系统结算，不代表一定怀上）。${ripening ? ` ${ripening}。` : ''}` };
}

/** bsDrainSperm 的回覆：还留多少、谁的精液浓稠难洗（精确数值留在 drainResult） */
function describeDrainResult(female, remaining, sources) {
  if (!(remaining > 0)) return `bsDrainSperm cleared all sperm for ${female}.`;
  const stubborn = [...new Set((sources || []).filter((item) => item.value > 0 && getSpermQualityFactors(item.quality).drain < 1).map((item) => item.male))];
  return `bsDrainSperm applied to ${female}: 体内还留着 ${Math.round(remaining)}${stubborn.length > 0 ? `（${stubborn.join('、')} 的精液浓稠难洗，比预期排得少）` : ''}.`;
}

/**
 * 生殖干预（1.5.3）：吃药、法术、外力，或照正文对齐阶段，全走这一支。
 * drug 填药物名录的药名（效果照名录）；名录是空的才可以直接给 effect。
 * 立即生效的：phase（切换阶段，原 bsSetMenstrualPhases）、emergency（事后避孕，原 bsAbortion purpose=emergency）。
 * 其余留在角色身上（base.reproEffects）到期为止；数值照套用当下的世界基准算好存进去。
 */
/**
 * 拿掉身上生效中的药（1.5.4，停药与解药共用）：match 回传 true 的纪录拿掉。
 * 拿掉的若有助孕，这一轮已经拉高的卵子品质照比例还原，免得药停了效果还留着。回传拿掉几笔。
 */
export function removeReproEffects(profile, match, nowMinutes = null) {
  const base = profile?.base;
  if (!base) return 0;
  const now = nowMinutes === null ? null : Number(nowMinutes);
  const active = normalizeReproEffects(base.reproEffects, now);
  const kept = active.filter((item) => !match(item));
  const removed = active.length - kept.length;
  if (!removed) return 0;
  const before = fertilityMultiplier(profile, now);
  base.reproEffects = kept;
  const after = fertilityMultiplier(profile, now);
  if (before !== after && base.cycleEggQuality !== undefined) base.cycleEggQuality = normalizeEggQuality(Number(base.cycleEggQuality) * after / before);
  return removed;
}

/**
 * 这种药对这个人有没有效（1.8.0，看体质）：同一次怀孕、或同一轮周期里只掷一次，补吃也是同一个结果。
 * 存的是抽到的数，不是成败，改了药的可靠度马上照新的算。纯精方没有周期，每 30 天重新看。
 */
function didDrugWork(holder, period, drug) {
  const reliability = getDrugReliability(drug);
  if (reliability >= 1) return true;
  const stored = holder.drugResponses?.period === period ? holder.drugResponses.rolls : {};
  const roll = Number.isFinite(stored?.[drug.name]) ? stored[drug.name] : Math.random();
  holder.drugResponses = { period, rolls: { ...stored, [drug.name]: roll } };
  return roll < reliability;
}

function getDrugResponsePeriod(profile, now) {
  if (!profile) return `month:${Math.floor(now / 43200)}`;
  const key = isTruePregnancyStage(profile.base?.stage) ? profile.pregnant?.pregnancyKey : '';
  return key ? `pregnancy:${key}` : `cycle:${Number(profile.cognitionCycle) || 0}`;
}

function applyReproductiveIntervention(chatState, args) {
  const female = String(args?.female || '').trim();
  const character = chatState.characters?.[female];
  // 药不分男女（1.5.4）：female 也可以填精方的名字；扶她两侧都有
  const sireRecord = getSireRecord(chatState, female);
  const skip = (message) => ({ applied: false, message: `bsReproductiveIntervention skipped${female ? ` for ${female}` : ''}: ${message}` });
  if (!character && !sireRecord) return skip('未知角色（不是已注册的卵方，也不是精方档案）。');
  // 停药（1.5.4）：不算药，任何世界、开关都能用；照药名或效果找生效中的那一笔
  if (args?.stop === true) {
    const name = String(args?.drug || '').trim();
    const effect = normalizeEffectKey(args?.effect);
    if (!name && !effect) return skip('停药要填 drug（药名）或 effect。');
    const now = Math.max(0, Number(chatState.minutesPassed) || 0);
    const match = (item) => (name ? item.name === name || REPRO_EFFECTS[item.effect]?.label === name : item.effect === effect);
    let removed = 0;
    if (character) {
      const next = cloneValue(character);
      removed += removeReproEffects(next.profile, match, now);
      chatState.characters[female] = next;
    }
    if (sireRecord) removed += removeReproEffects({ base: sireRecord }, match, now);
    if (!removed) return skip(`身上没有生效中的「${name || REPRO_EFFECTS[effect]?.label || effect}」。`);
    return { applied: true, message: `bsReproductiveIntervention applied to ${female}: 停了${name || REPRO_EFFECTS[effect].label}（${removed} 笔）.` };
  }
  const catalog = getActiveDrugCatalog();
  const drugName = String(args?.drug || '').trim();
  let label = '';
  let entries = [];
  let drugDays = null;
  let catalogDrug = null;
  if (drugName) {
    const drug = findDrug(catalog, drugName);
    if (drug) {
      catalogDrug = drug;
      label = drug.name;
      entries = drug.effects;
      drugDays = drug.days || null;
    } else if (catalog.length) {
      return skip(`药物名录里没有「${drugName}」：只能用 payload.drug_catalog 列出的药。`);
    } else {
      label = drugName;
    }
  }
  if (!entries.length) {
    const effect = normalizeEffectKey(args?.effect);
    if (!effect) return skip(catalog.length ? '要填 drug（药物名录的药名）。' : '要填 effect。');
    // 有药物名录时，药效只能照名录来；切换阶段不算药，照样可以直接给。事后避孕没写药名就用名录里最可靠的那种
    if (catalog.length && !drugName && !['phase', 'emergency'].includes(effect)) return skip('有药物名录时要填 drug（名录里的药名），不能直接给 effect。');
    if (effect === 'emergency') catalogDrug = findMostReliableDrug(catalog, 'emergency');
    if (REPRO_EFFECTS[effect].catalogOnly && !catalogDrug) return skip(`${REPRO_EFFECTS[effect].label}要在药物名录里定义成药才能用。`);
    entries = [{ effect, strength: normalizeStrength(args?.strength), ...(args?.stage ? { stage: String(args.stage).trim() } : {}) }];
  }
  const now = Math.max(0, Number(chatState.minutesPassed) || 0);
  const world = normalizeReproductiveSettings(chatState.reproductiveSettings);
  const skipAmnion = LABOR_STAGES.includes(character?.profile?.base?.stage)
    && entries.some(entry => entry.effect === 'amnion');
  if (skipAmnion) {
    entries = entries.filter(entry => entry.effect !== 'amnion');
    if (!entries.length) return skip('已进入产程，保胎药已无效。');
  }
  // 名录里的药：天数照名录，模型不能自己改（与效果、强度同一个规矩）；名录空着才看模型给的天数
  const fromCatalog = Boolean(drugName && findDrug(catalog, drugName));
  const forcesPseudo = entries.some(entry => entry.effect === 'phase' && entry.stage === '假孕期');
  if (forcesPseudo && !character) return skip('假孕需要已注册的卵方。');
  // 复方先验证假孕，避免拒绝时前面的药效已经写入。
  if (forcesPseudo && entries.length > 1) {
    const check = applySetMenstrualPhases(chatState, { female, stage: '假孕期', days: drugDays }, true);
    if (!check.applied) return skip(check.message.replace(/^bsSetMenstrualPhases skipped[^:]*: /, ''));
  }
  const explicitMinutes = fromCatalog ? 0 : (Number(args?.days) || 0) * 1440 + (Number(args?.hours) || 0) * 60;
  const done = skipAmnion ? ['已进入产程，保胎效果无效'] : [];
  let failed = false;
  if (catalogDrug && entries.some((entry) => needsConstitutionRoll(entry.effect))) {
    if (character) {
      const next = cloneValue(character);
      failed = !didDrugWork(next.profile.base, getDrugResponsePeriod(next.profile, now), catalogDrug);
      chatState.characters[female] = next;
    } else failed = !didDrugWork(sireRecord, getDrugResponsePeriod(null, now), catalogDrug);
    if (failed) done.push('体质不合，这次没有作用（系统结算；同一次怀孕或同一轮周期里再吃也一样，角色只觉得没什么起色）');
  }
  const minutesOf = (meta) => (explicitMinutes > 0 ? explicitMinutes : (Number(drugDays) || meta.days || 1) * 1440);
  for (const entry of entries) {
    const meta = REPRO_EFFECTS[entry.effect];
    // 精方那侧（1.5.4）：避孕、助孕、催情记在精方档案；催情另外马上补满存量、禁欲重算
    const sireSide = sireRecord && SIRE_REPRO_EFFECTS.includes(entry.effect);
    if (sireSide) {
      const minutes = minutesOf(meta);
      sireRecord.reproEffects = [...normalizeReproEffects(sireRecord.reproEffects, now), {
        name: label || meta.label,
        effect: entry.effect,
        strength: normalizeStrength(entry.strength),
        fromMinutes: now,
        untilMinutes: now + minutes,
        value: resolveEffectValue(entry.effect, entry.strength, world, getDrugReliability(catalogDrug)),
        ...(failed && needsConstitutionRoll(entry.effect) ? { failed: true } : {}),
      }];
      if (entry.effect === 'aphrodisiac' && !failed) {
        sireRecord.reserve = 1;
        sireRecord.reserveAt = now;
      }
    }
    // 解药也清精方那侧的药
    const sireCleansed = sireRecord && entry.effect === 'cleanse' ? removeReproEffects({ base: sireRecord }, () => true, now) : 0;
    // 没有卵方那侧（纯精方）：精方的效果记好就结束，卵方专属的效果对他没有作用
    if (!character) {
      if (entry.effect === 'cleanse') done.push(sireCleansed ? `解药（清掉 ${sireCleansed} 种药效）` : '解药（身上本来就没有生效中的药）');
      else done.push(sireSide ? `${meta.label}（精方，${Math.round(minutesOf(meta) / 144) / 10} 天）` : `${meta.label}对精方没有作用`);
      continue;
    }
    if (entry.effect === 'phase') {
      const stage = String(entry.stage || args?.stage || '').trim();
      const result = applySetMenstrualPhases(chatState, {
        female, stage, days: fromCatalog ? drugDays : args?.days, hours: fromCatalog ? undefined : args?.hours,
      });
      if (!result.applied) return skip(result.message.replace(/^bsSetMenstrualPhases skipped[^:]*: /, ''));
      // 被强行切进新的一轮：重掷这一轮的卵（吃当下的折扣），当作一次被外力诱发的周期
      if (['卵泡期', '排卵期'].includes(stage)) startNewCycle(chatState.characters[female].profile, now);
      done.push(stage === '假孕期' ? `进入假孕期（${getPseudoPregnancyLimit(chatState.characters[female].profile)} 天）` : `切换到${stage}`);
      continue;
    }
    if (entry.effect === 'emergency') {
      const result = applyEmergencyContraception(chatState, { female, drug: catalogDrug });
      if (!result.applied) return skip(result.message.replace(/^bsAbortion emergency skipped: /, ''));
      done.push('事后避孕');
      continue;
    }
    if (entry.effect === 'cleanse') {
      const next = cloneValue(chatState.characters[female]);
      const removed = removeReproEffects(next.profile, () => true, now);
      chatState.characters[female] = next;
      done.push(removed ? `解药（清掉 ${removed} 种药效）` : '解药（身上本来就没有生效中的药）');
      continue;
    }
    if (entry.effect === 'abortifacient') {
      const result = applyAbortifacient(chatState, female, normalizeStrength(entry.strength), label || meta.label, getDrugReliability(catalogDrug));
      if (!result.applied) return skip(result.message);
      done.push(result.summary);
      continue;
    }
    if (entry.effect === 'induce') {
      const result = applyInduceDrug(chatState, female, normalizeStrength(entry.strength), label || meta.label, getDrugReliability(catalogDrug));
      if (!result.applied) return skip(result.message);
      done.push(result.summary);
      continue;
    }
    const minutes = minutesOf(meta);
    const next = cloneValue(chatState.characters[female]);
    const base = next.profile.base;
    const record = {
      name: label || meta.label,
      effect: entry.effect,
      strength: normalizeStrength(entry.strength),
      fromMinutes: now,
      untilMinutes: now + minutes,
      value: resolveEffectValue(entry.effect, entry.strength, world, getDrugReliability(catalogDrug)),
      ...(failed && needsConstitutionRoll(entry.effect) ? { failed: true } : {}),
    };
    base.reproEffects = [...normalizeReproEffects(base.reproEffects, now), record];
    if (record.failed) {
      chatState.characters[female] = next;
      continue;
    }
    // 立即的作用：调经让这一轮规律；助孕拉高这一轮的卵；强效促排卵在卵泡期就直接催到排卵期
    if (entry.effect === 'regulate') base.cycleLengthFactor = 1;
    if (entry.effect === 'fertility') base.cycleEggQuality = normalizeEggQuality((base.cycleEggQuality ?? base.eggQuality ?? 1) * fertilityMultiplier(next.profile, now));
    // 助孕叫醒沉睡胚胎（1.6.4）：醒来时刻提前到现在，下次推进时间照醒来规则处理；只会提早、不会延后。
    // 契约型（1.6.5）只跟着转化完成醒，药叫不醒
    if (entry.effect === 'fertility') {
      const sleeping = getDormantEmbryos(base);
      const wakeable = (item) => item.mode !== 'contract' && Number(item.wakeMinute) > now;
      const woken = sleeping.filter(wakeable).length;
      if (woken) {
        base.dormantEmbryos = sleeping.map((item) => (wakeable(item) ? { ...item, wakeMinute: now, forcedWake: true } : item));
        done.push(`叫醒 ${woken} 个沉睡胚胎（系统，她不知道）`);
      }
    }
    chatState.characters[female] = next;
    if (entry.effect === 'ovulation' && record.strength === 'strong' && base.stage === '卵泡期') {
      applySetMenstrualPhases(chatState, { female, stage: '排卵期' });
    }
    done.push(`${meta.label}（${Math.round(minutes / 144) / 10} 天）`);
  }
  if (failed && chatState.characters[female]) noteNarrativeEvent(chatState.characters[female].profile, `${female}服了${label}，好像没什么起色`);
  return { applied: true, message: `bsReproductiveIntervention applied to ${female}${label ? `（${label}）` : ''}: ${done.join('、')}.` };
}

/** 堕胎药的孕期系数：9 周内全效，之后逐渐变差，最低剩四成 */
function abortifacientTermFactor(effectiveDays) {
  return clampNumber(1 - Math.max(0, Number(effectiveDays) - 63) / 266, 0.4, 1, 1);
}

/**
 * 堕胎药（1.5.3）：每一胎各自掷成败（乱数从底端判成功：测试固定成 0 时全部流掉）。
 * 全部流掉＝人工终止（与 bsAbortion 同一条结算）；有没流掉的，就只拿掉流掉的，留下的扣健康，
 * 通知写成「像是流掉了」——她多半以为已经流产，交给认知纪录，系统不替她知道。
 */
function applyAbortifacient(chatState, female, strength, label, reliability = 1) {
  const character = chatState.characters?.[female];
  const profile0 = character?.profile || {};
  const stage = String(profile0.base?.stage || '');
  const fail = (message) => ({ applied: false, message });
  if (stage === '延产期') return fail('延产期间药物压不下来，先引产或催产。');
  if (stage === WOMB_RETURN_STAGE) return fail('回归期没有可以流掉的胎儿；中断回归用 bsAbortion。');
  if (stage === '产兆前驱' || LABOR_STAGES.includes(stage)) return fail('已经在发动，堕胎药没有意义。');
  const implanted = getImplantedFetuses(profile0);
  const dormantChance = (ABORTIFACIENT_CHANCE[strength] ?? ABORTIFACIENT_CHANCE.normal) * reliability;
  if (!PREGNANCY_STAGES.includes(stage) || implanted.length === 0) {
    // 没有成立的妊娠、但宫里睡着胚胎（1.6.4）：药只作用在沉睡胚胎上
    if (getDormantEmbryos(profile0.base).length) {
      if (profile0.immune?.miscarriage) return fail('miscarriage immune：受流产保护，药物无效。');
      const next = cloneValue(character);
      const purged = purgeDormantEmbryos(next.profile, dormantChance);
      next.profile.notify = { ...(next.profile.notify || {}), secondly: `${female}服下${label}，小腹隐隐作痛、见了一点红；${purged ? `系统：冲掉了 ${purged} 个沉睡的胚胎（她不知道）` : '系统：沉睡的胚胎没被冲掉（她不知道）'}` };
      noteNarrativeEvent(next.profile, `${female}服下${label}，小腹隐隐作痛、见了一点红`);
      chatState.characters[female] = next;
      return { applied: true, summary: purged ? `堕胎（冲掉 ${purged} 个沉睡胚胎）` : '堕胎（沉睡胚胎没冲掉）' };
    }
    const pending = (profile0.pregnant?.fetuses || []).some((fetus) => fetus?.pendingImplantation);
    return fail(pending ? '还没着床：用事后避孕（effect=emergency）。' : '没有成立的妊娠。');
  }
  if (profile0.immune?.miscarriage) {
    profile0.notify = { ...(profile0.notify || {}), secondly: `${female}服下${label}，但胚胎受到保护，什么事也没发生` };
    noteNarrativeEvent(profile0, `${female}服下${label}，什么事也没发生`);
    return fail('miscarriage immune：受流产保护，药物无效。');
  }
  const chance = (ABORTIFACIENT_CHANCE[strength] ?? ABORTIFACIENT_CHANCE.normal) * abortifacientTermFactor(profile0.pregnant?.effectivePregnantDays) * reliability;
  // 套在宿主体内的内胎跟着宿主走，不另外掷
  const targets = implanted.filter((fetus) => !(fetus.nestedInEmbryoId && !fetus.nestedReleased));
  const expelled = new Set(targets.filter(() => Math.random() < chance).map((fetus) => Number(fetus.embryoId)));
  if (expelled.size === targets.length) {
    const result = applyAbortion(chatState, { female, purpose: 'termination' });
    if (!result.applied) return fail(result.message);
    const after = chatState.characters[female].profile;
    const purgedAll = purgeDormantEmbryos(after, dormantChance);
    after.notify = { ...(after.notify || {}), secondly: `${female}服下${label}后腹痛出血，胎儿流掉了${purgedAll ? `；系统：另冲掉 ${purgedAll} 个沉睡的胚胎（她不知道）` : ''}` };
    noteNarrativeEvent(after, `${female}服下${label}后腹痛出血，胎儿流掉了`);
    return { applied: true, summary: `堕胎（全部流掉${purgedAll ? `，另冲掉 ${purgedAll} 个沉睡胚胎` : ''}）` };
  }
  const next = cloneValue(character);
  const profile = next.profile;
  const pregnant = profile.pregnant;
  const before = pregnant.fetuses || [];
  pregnant.fetuses = dropFetusesWithEnclosed(before, before.filter((fetus) => expelled.has(Number(fetus?.embryoId))));
  pregnant.fetusesCount = pregnant.fetuses.length;
  const purged = purgeDormantEmbryos(profile, dormantChance);
  // 胚前期全有或全无：没流掉的完全不受影响
  const embryonic = stage === '胚前期';
  const harm = embryonic ? 0 : ABORTIFACIENT_HARM[strength] ?? ABORTIFACIENT_HARM.normal;
  const floor = FETAL_HEALTH_BASE * FETAL_HEALTH_FLOOR_RATIO;
  for (const fetus of harm > 0 ? pregnant.fetuses : []) {
    if (!isImplantedFetus(fetus)) continue;
    normalizeFetalHealthFields(fetus);
    fetus.health = Math.round(Math.max(floor, (Number(fetus.health) || 0) - harm) * 10000) / 10000;
  }
  updateFetalEnergyDrain(profile);
  if (expelled.size > 0) applyPregnancyPhysiology(profile, next.runtime || {});
  const left = getImplantedFetuses(profile).filter((fetus) => isFetusKnownToCharacter(fetus)).length;
  profile.notify = {
    ...(profile.notify || {}),
    secondly: expelled.size > 0
      ? `${female}服下${label}后腹痛出血，流出了一些东西，像是流掉了，其实还有 ${left} 胎留在腹中${embryonic ? '、没受影响' : '、受了伤'}（她不知道，多半以为已经流产）；认知照她的理解写：她以为已经流产，直到剧情里有确认手段或身体征兆让她起疑`
      : `${female}服下${label}后腹痛、少量出血，像是流掉了，其实胎儿还在${embryonic ? '、没受影响' : '、受了伤'}（她不知道，多半以为已经流产）；认知照她的理解写：她以为已经流产，直到剧情里有确认手段或身体征兆让她起疑`,
  };
  noteNarrativeEvent(profile, `${female}服下${label}后腹痛、${expelled.size > 0 ? '出血，流出了一些东西' : '少量出血'}，像是流掉了；其实还有胎儿留在腹中（她不知道，多半以为已经流产）`);
  chatState.characters[female] = next;
  const purgedNote = purged ? `，另冲掉 ${purged} 个沉睡胚胎` : '';
  return { applied: true, summary: expelled.size > 0 ? `堕胎（流掉 ${expelled.size} 胎，还有胎儿留着${purgedNote}）` : `堕胎（没流掉${purgedNote}）` };
}

/** 堕胎药也冲沉睡胚胎（1.6.4）：每个照强度各掷一次，不乘孕周系数。回传冲掉几个 */
function purgeDormantEmbryos(profile, chance) {
  const base = profile?.base;
  const sleeping = getDormantEmbryos(base);
  if (!sleeping.length) return 0;
  const kept = sleeping.filter(() => !(Math.random() < chance));
  if (kept.length) base.dormantEmbryos = kept;
  else delete base.dormantEmbryos;
  return sleeping.length - kept.length;
}

/**
 * 产程中催产（1.7.5，加强宫缩）：产兆前驱、第一、第二产程还有胎儿时，宫压至少拉到上限的几成。
 * 宫缩变强也更痛（痛感照宫压算）；不改封闭度、不直接推进阶段
 */
function applyInduceAugment(chatState, female, strength, label) {
  const next = cloneValue(chatState.characters[female]);
  const profile = next.profile;
  const base = profile.base;
  const cap = getUterinePressureCap(profile);
  const before = clampNumber(base.uterinePressure, 0, cap, 0);
  const target = cap * (INDUCE_AUGMENT_PRESSURE[strength] ?? INDUCE_AUGMENT_PRESSURE.normal);
  const raised = before < target;
  if (raised) base.uterinePressure = target;
  const text = raised ? `${female}用了${label}，宫缩变得又强又密` : `${female}用了${label}，宫缩本来就够强，没什么变化`;
  profile.notify = { ...(profile.notify || {}), secondly: text };
  noteNarrativeEvent(profile, text);
  chatState.characters[female] = next;
  return { applied: true, summary: raised ? '催产（加强宫缩）' : '催产（宫缩已够强）' };
}

/**
 * 催产药（1.5.3；1.7.5 接宫颈）：孕晚期起先促宫颈成熟（封闭度照强度直接降，发不发动都降），
 * 再照强度掷会不会发动（乱数从底端判成功）：机率 × 离足月多远（足月前 9 周剩三成）× 宫颈成熟度（封闭度高的只有一半）。
 * 成了就进入产兆前驱（未足月＝早产）；延产期也能用，等于看机率的引产。流产保护挡住未足月的早产。
 * 已在产兆前驱或第一、二产程时改为加强宫缩
 */
function applyInduceDrug(chatState, female, strength, label, reliability = 1) {
  const character = chatState.characters?.[female];
  const stage = String(character?.profile?.base?.stage || '');
  const fail = (message) => ({ applied: false, message });
  if (stage === '产兆前驱' || stage === '第一产程' || stage === '第二产程') {
    if (getImplantedFetuses(character.profile).length === 0) return fail('胎儿都生完了，没有要催的宫缩。');
    return applyInduceAugment(chatState, female, strength, label);
  }
  if (LABOR_STAGES.includes(stage)) return fail('胎儿都生完了，催产帮不上忙；产后组织排不出要靠处置。');
  if (!['孕晚期', '临产期', '逾期', '延产期'].includes(stage)) {
    return fail(PREGNANCY_STAGES.includes(stage) ? '太早：孕晚期以前催不出来；要拿掉孩子用堕胎药。' : '没有可以催的妊娠。');
  }
  if (getImplantedFetuses(character.profile).length === 0) return fail('no implanted fetuses.');
  if (stage === '孕晚期' && character.profile.immune?.miscarriage) return fail('流产保护开着：未足月的早产被挡住（关掉流产保护，或等到临产期）。');
  const days = clampNumber(character.profile.pregnant?.effectivePregnantDays, 0, 9999, 0);
  const readiness = stage === '孕晚期' ? clampNumber(0.3 + 0.7 * (1 - (TERM_START_DAYS - days) / 63), 0.3, 1, 0.3) : 1;
  const next = cloneValue(character);
  const profile = next.profile;
  const pregnant = profile.pregnant;
  const sealBefore = getCervicalSeal(profile) ?? 100;
  const seal = Math.max(0, sealBefore - (INDUCE_RIPEN[strength] ?? INDUCE_RIPEN.normal));
  pregnant.cervicalSeal = seal;
  const chance = (INDUCE_CHANCE[strength] ?? INDUCE_CHANCE.normal) * readiness * getInduceSealFactor(seal) * reliability;
  if (Math.random() < chance) {
    enterProdromalStage(profile, female, stage, `${female}服下${label}后宫颈软了下来，宫缩渐渐规律，开始出现分娩前兆${stage === '孕晚期' ? '（还没足月）' : ''}`);
    chatState.characters[female] = next;
    return { applied: true, summary: '催产（发动了）' };
  }
  const text = `${female}服下${label}后宫缩了几阵又停了，没有发动${sealBefore > seal ? '，宫颈倒是软了一些' : ''}`;
  profile.notify = { ...(profile.notify || {}), secondly: text };
  noteNarrativeEvent(profile, text);
  chatState.characters[female] = next;
  return { applied: true, summary: '催产（没发动）' };
}

function applySetMenstrualPhases(chatState, args, validateOnly = false) {
  const female = String(args?.female || '').trim();
  let stage = String(args?.stage || '').trim();
  const character = chatState.characters?.[female];
  if (!female || !character) return { applied: false, message: `bsSetMenstrualPhases skipped: unknown character ${female || '(empty)'}.` };
  if (!stage) return { applied: false, message: 'bsSetMenstrualPhases skipped: empty stage.' };

  const allowedStages = new Set([...MENSTRUAL_STAGES, '产后恢复', '假孕期']);
  if (!allowedStages.has(stage)) {
    return { applied: false, message: `bsSetMenstrualPhases skipped: invalid stage ${stage}.` };
  }

  const next = cloneValue(character);
  const profile = next.profile || {};
  const base = profile.base || {};
  const pregnant = profile.pregnant || {};
  const cooldown = profile.cooldown || {};
  const notify = profile.notify || {};
  const currentStage = String(base.stage || '');
  if (stage === '假孕期') {
    if (chatState.pseudoPregnancyEnabled === false) return { applied: false, message: '假孕反应已在系统页关闭。' };
    if (currentStage === '产后恢复') return { applied: false, message: '产后恢复期间不能强制假孕。' };
    const days = args.days ?? 84;
    if (!Number.isInteger(days) || days < 1 || days > 84 || args.hours != null) {
      return { applied: false, message: '强制假孕请用 days 指定 1～84 整天，不填 hours。' };
    }
    pregnant.pseudoDurationDays = days;
    delete pregnant.pseudoNatural;
    if (currentStage !== '假孕期' || !pregnant.pseudoKey) pregnant.pseudoKey = `pseudo:${female}:${Math.max(0, Number(chatState.minutesPassed) || 0)}`;
  } else {
    clearPseudoPregnancy(pregnant);
  }
  if (['产后恢复', '假孕期'].includes(currentStage) && stage !== currentStage) stage = '月经期';
  const fetuses = Array.isArray(pregnant.fetuses) ? pregnant.fetuses : [];
  const hasConceptionState = fetuses.length > 0
    || clampNumber(base.fertilizationDays, 0, 9999, 0) > 0
    || (!['假孕期', '产后恢复'].includes(currentStage) && (clampNumber(pregnant.pregnantDays, 0, 9999, 0) > 0 || clampNumber(pregnant.effectivePregnantDays, 0, 9999, 0) > 0));
  const hasProtectedPregnancyState = PREGNANCY_STAGES.includes(currentStage)
    || currentStage === '产兆前驱'
    || currentStage === WOMB_RETURN_STAGE
    || LABOR_STAGES.includes(currentStage);

  if (hasConceptionState || hasProtectedPregnancyState) {
    return {
      applied: false,
      message: `bsSetMenstrualPhases skipped for ${female}: active conception or pregnancy state must not be overridden.`,
    };
  }

  if (validateOnly) return { applied: true };
  const requestedDormancy = stage === DORMANCY_STAGE;
  if (requestedDormancy && getStageLimit(profile, stage) === 0) stage = getNextMenstrualStage(profile, stage);
  base.stage = stage;
  base.days = 0;
  if (requestedDormancy) base.seasonCycle = 0;
  delete base.postpartumMilkScale;
  if (stage === '月经期' && ['产后恢复', '假孕期'].includes(currentStage)) clearPregnancyState(profile);
  profile.base = base;
  if (stage === '卵泡期') {
    const metabolism = profile.metabolism || {};
    metabolism.milk = 0;
    profile.metabolism = metabolism;
  }
  // 手动切阶段视同进入该阶段：排卵期从新的一轮开始，黄体期吃到那一次刷新；
  // 乏情期自然是从月经期（冷却重置）进来的，所以也给一次新的机会
  if (stage === '排卵期' || requestedDormancy) {
    profile.cooldown = {
      ...cooldown,
      orgasmOvulationUsed: false,
      lutealOrgasmRefreshed: false,
    };
  } else {
    profile.cooldown = {
      ...cooldown,
      ...nextOrgasmOvulationCooldown(stage, stage === '黄体期' ? { ...cooldown, lutealOrgasmRefreshed: false } : cooldown),
      naturalOvulationUsed: false,
    };
  }

  if (stage === '假孕期') {
    pregnant.pregnantDays = 0;
    pregnant.effectivePregnantDays = 0;
  }

  profile.base = base;
  profile.pregnant = pregnant;
  profile.notify = {
    ...notify,
    firstly: `${female}进入了${stage}`,
  };
  next.profile = profile;
  chatState.characters[female] = syncCharacterStageFromProfile(next);
  return { applied: true, message: `bsSetMenstrualPhases applied to ${female}.` };
}

function applyDebugInjectPregnancy(chatState, args) {
  const female = String(args?.female || '').trim();
  const mode = String(args?.mode || 'normal').trim();
  const fatherInput = String(args?.father || '').trim();
  const raceInput = String(args?.race || '人类').trim();
  const fetusCount = Math.floor(clampNumber(args?.fetusCount, 1, 9, 1));
  const equivalentDays = clampNumber(args?.equivalentDays, 0, 300, 0);
  const genderInput = String(args?.genders || '').trim();
  // 胎内回归的正式机制没有同卵分裂；兼容旧 UI 残留值，但不执行。
  const forceIdentical = mode !== 'womb_return' && args?.forceIdentical === true;
  // 强制同卵时每颗胚胎分成几胎，逗号逐颗填，例如「4,3」；一颗受精卵最多 5 胎（1.7.0）
  const identicalSizes = String(args?.identicalSizes ?? '').split(/[,，、\s]+/)
    .filter(Boolean).map((value) => Math.floor(clampNumber(value, 1, MAX_IDENTICAL_SPLIT, 2)));
  // 同卵怎么分（1.7.0）：separate／placenta／sac，省略照机率；每组强制同卵都照它
  const identicalSplit = normalizeIdenticalSplit(args?.identicalSplit);
  const forceChimera = args?.forceChimera === true;
  const character = chatState.characters?.[female];
  if (!female || !character) return { applied: false, message: `bsDebugInjectPregnancy skipped: unknown character ${female || '(empty)'}.` };

  const supportedModes = ['normal', 'surrogacy', 'womb_return', 'superfetation', 'nested'];
  if (!supportedModes.includes(mode)) {
    return { applied: false, message: `bsDebugInjectPregnancy skipped for ${female}: unsupported mode ${mode || '(empty)'}.` };
  }

  const next = cloneValue(character);
  const profile = next.profile || {};
  const base = profile.base || {};
  const pregnant = profile.pregnant || {};
  const experience = profile.experience || {};
  const notify = profile.notify || {};
  const bio = profile.bio || {};
  profile.pregnant = pregnant;
  const currentStage = String(base.stage || '');
  const existingFetuses = Array.isArray(pregnant.fetuses) ? pregnant.fetuses : [];
  const hasConceptionState = existingFetuses.length > 0
    || clampNumber(base.fertilizationDays, 0, 9999, 0) > 0
    || isPregnancyStage(currentStage);
  const isAdditionalSurrogacy = mode === 'surrogacy' && hasConceptionState;
  const isAdditionalConception = mode === 'superfetation' || mode === 'nested' || isAdditionalSurrogacy;
  if (!isAdditionalConception && hasConceptionState) {
    return { applied: false, message: `bsDebugInjectPregnancy skipped for ${female}: pregnancy/conception state already exists.` };
  }
  if (isAdditionalConception && !isFirstTrimesterStage(currentStage)) {
    return { applied: false, message: `bsDebugInjectPregnancy skipped for ${female}: ${mode} is only available during 胚前期 or 孕早期.` };
  }
  if (isAdditionalConception && !existingFetuses.some((fetus) => isImplantedFetus(fetus))) {
    return { applied: false, message: `bsDebugInjectPregnancy skipped for ${female}: an implanted fetus is required.` };
  }
  if (isAdditionalConception) {
    const windowDays = getSuperfetationWindowDays(profile);
    const conceivedAtDays = clampNumber(pregnant.effectivePregnantDays, 0, 9999, 0);
    if (windowDays <= 0 || conceivedAtDays >= windowDays) {
      return { applied: false, message: `bsDebugInjectPregnancy skipped for ${female}: the superfetation window has closed.` };
    }
  }
  if (forceChimera && !['normal', 'surrogacy'].includes(mode)) {
    return { applied: false, message: `bsDebugInjectPregnancy skipped for ${female}: forced chimera is only available for normal or surrogacy conception.` };
  }
  if (forceChimera && fetusCount < 2) {
    return { applied: false, message: `bsDebugInjectPregnancy skipped for ${female}: forced chimera requires at least 2 base embryos.` };
  }

  if (mode === 'womb_return') {
    const returner = String(args?.returner || '').trim();
    const requestedGender = ({ 男: '男', 女: '女', 双: '双', 雙: '双', 無: '无', 无: '无' })[genderInput];
    if (genderInput && !requestedGender) {
      return { applied: false, message: `bsDebugInjectPregnancy skipped for ${female}: womb return gender must be one supported value.` };
    }
    const returned = applyWombReturn(chatState, {
      female,
      returner,
      returnerRace: String(args?.returnerRace || '').trim(),
      hours: 0,
    });
    if (!returned?.applied) return returned;
    const returnedCharacter = chatState.characters?.[female];
    const returnedProfile = returnedCharacter?.profile || {};
    const returnedFetuses = Array.isArray(returnedProfile?.pregnant?.fetuses) ? returnedProfile.pregnant.fetuses : [];
    if (requestedGender && returnedFetuses[0]) Object.assign(returnedFetuses[0], { gender: requestedGender, sexFixed: true });
    if (forceIdentical) forceIdenticalTwinSplit(returnedProfile, returnedFetuses);
    snapshotOriginalPregnancyBio(returnedCharacter);
    applyPregnancyPhysiology(returnedProfile, returnedCharacter.runtime || {});
    updateFetalEnergyDrain(returnedProfile);
    returnedProfile.notify = {
      ...(returnedProfile.notify || {}),
      secondly: `${returner}已由调试工具直接进入${female}的胚前期${forceIdentical ? '，并分裂为同卵双胎' : ''}`,
    };
    return { applied: true, message: `bsDebugInjectPregnancy applied womb return to ${female}.` };
  }

  const rawGenderList = genderInput
    ? genderInput.split(',').map((item) => String(item || '').trim()).filter(Boolean)
    : [];
  if (rawGenderList.length > 1 && rawGenderList.length !== fetusCount) {
    return { applied: false, message: `bsDebugInjectPregnancy skipped for ${female}: genders count must be 1 or match fetusCount.` };
  }

  const rawFatherList = fatherInput
    ? fatherInput.split(',').map((item) => String(item || '').trim()).filter(Boolean)
    : [];
  if (rawFatherList.length > 1 && rawFatherList.length !== fetusCount) {
    return { applied: false, message: `bsDebugInjectPregnancy skipped for ${female}: fathers count must be 1 or match fetusCount.` };
  }

  const rawRaceList = raceInput
    ? raceInput.split(',').map((item) => String(item || '').trim()).filter(Boolean)
    : ['人类'];
  if (rawRaceList.length > 1 && rawRaceList.length !== fetusCount) {
    return { applied: false, message: `bsDebugInjectPregnancy skipped for ${female}: races count must be 1 or match fetusCount.` };
  }

  const allowedGenderMap = {
    男: '男',
    女: '女',
    双: '双',
    雙: '双',
    無: '无',
    无: '无',
  };
  const normalizedGenderList = rawGenderList.map((item) => allowedGenderMap[item]);
  if (normalizedGenderList.some((item) => !item)) {
    return { applied: false, message: `bsDebugInjectPregnancy skipped for ${female}: unsupported gender value.` };
  }

  let geneticProfile = profile;
  let provider = null;
  let secondaryProvider = null;
  let secondaryGeneticProfile = null;
  if (mode === 'surrogacy') {
    provider = String(args?.provider || '').trim();
    if (!provider) {
      return { applied: false, message: `bsDebugInjectPregnancy skipped for ${female}: provider is required for surrogacy.` };
    }
    if (provider === female) {
      return { applied: false, message: `bsDebugInjectPregnancy skipped for ${female}: provider must differ from carrier.` };
    }
    const providerCharacter = chatState.characters?.[provider];
    const providerRaceInput = String(args?.providerRace || '').trim();
    const providerDescriptor = providerRaceInput
      ? parseRaceDescriptor(providerRaceInput)
      : parseRaceDescriptor(providerCharacter?.profile?.base?.race || base.race || '人类');
    geneticProfile = { base: { race: providerDescriptor.race || '人类', ...getBloodlineInfo(providerDescriptor.race || '人类', providerDescriptor.bloodline ?? providerCharacter?.profile?.base?.bloodline, providerDescriptor.bloodline ? 'explicit' : providerCharacter?.profile?.base?.bloodlineSource), ...eggQualityOf(providerCharacter) } };

    if (forceChimera) {
      const requestedSecondaryProvider = String(args?.secondaryProvider || '').trim();
      secondaryProvider = requestedSecondaryProvider || provider;
      if (secondaryProvider === female) {
        return { applied: false, message: `bsDebugInjectPregnancy skipped for ${female}: secondary provider must differ from carrier.` };
      }
      if (requestedSecondaryProvider && secondaryProvider === provider) {
        return { applied: false, message: `bsDebugInjectPregnancy skipped for ${female}: secondary provider must differ from the first provider.` };
      }
      if (!requestedSecondaryProvider) {
        secondaryGeneticProfile = geneticProfile;
      } else {
        const secondaryProviderCharacter = chatState.characters?.[secondaryProvider];
        const secondaryProviderRaceInput = String(args?.secondaryProviderRace || '').trim();
        const secondaryProviderDescriptor = secondaryProviderRaceInput
          ? parseRaceDescriptor(secondaryProviderRaceInput)
          : parseRaceDescriptor(secondaryProviderCharacter?.profile?.base?.race || base.race || '人类');
        secondaryGeneticProfile = { base: { race: secondaryProviderDescriptor.race || '人类', ...getBloodlineInfo(secondaryProviderDescriptor.race || '人类', secondaryProviderDescriptor.bloodline ?? secondaryProviderCharacter?.profile?.base?.bloodline, secondaryProviderDescriptor.bloodline ? 'explicit' : secondaryProviderCharacter?.profile?.base?.bloodlineSource), ...eggQualityOf(secondaryProviderCharacter) } };
      }
    }
  }

  snapshotOriginalPregnancyBio(next);

  ensureEmbryoMetadata(pregnant);
  const hadPendingImplantation = existingFetuses.some((fetus) => !isImplantedFetus(fetus));
  let nestedHost = null;
  if (mode === 'nested') {
    const hostIndex = Number(args?.hostFetusIndex);
    if (!Number.isInteger(hostIndex) || hostIndex < 0 || hostIndex >= existingFetuses.length) {
      return { applied: false, message: `bsDebugInjectPregnancy skipped for ${female}: choose a valid host fetus.` };
    }
    nestedHost = existingFetuses[hostIndex];
    if (!isImplantedFetus(nestedHost)) {
      return { applied: false, message: `bsDebugInjectPregnancy skipped for ${female}: host fetus must already be implanted.` };
    }
    if (!canHostNestedPregnancy(nestedHost)) {
      return { applied: false, message: `bsDebugInjectPregnancy skipped for ${female}: ${String(nestedHost.embryoType || '胎生')} 的胎儿不能当孕中孕宿主。` };
    }
  }

  const fetuses = [];
  for (let index = 0; index < fetusCount; index += 1) {
    const spermSeed = {
      male: rawFatherList.length === 0 ? '未知' : (rawFatherList.length === 1 ? rawFatherList[0] : rawFatherList[index]),
      race: parseRaceDescriptor(rawRaceList.length === 1 ? rawRaceList[0] : rawRaceList[index]).race || '人类',
      derivedType: null,
    };
    const spermDescriptor = parseRaceDescriptor(rawRaceList.length === 1 ? rawRaceList[0] : rawRaceList[index]);
    Object.assign(spermSeed, getBloodlineInfo(spermSeed.race, spermDescriptor.bloodline
      ?? chatState.characters?.[spermSeed.male]?.profile?.base?.bloodline,
      spermDescriptor.bloodline ? 'explicit' : chatState.characters?.[spermSeed.male]?.profile?.base?.bloodlineSource));
    const usesSecondaryProvider = mode === 'surrogacy' && forceChimera && index === 1;
    const fetus = createSimpleFetus(
      profile,
      spermSeed,
      isAdditionalConception || equivalentDays > 0 ? '胚前期' : currentStage,
      {
        geneticProfile: usesSecondaryProvider ? secondaryGeneticProfile : geneticProfile,
        provider: usesSecondaryProvider ? secondaryProvider : provider,
      },
    );
    if (normalizedGenderList.length === 1) {
      fetus.gender = normalizedGenderList[0];
    } else if (normalizedGenderList.length === fetusCount) {
      fetus.gender = normalizedGenderList[index];
    }
    if (normalizedGenderList.length) fetus.sexFixed = true;
    if (mode === 'superfetation' || isAdditionalSurrogacy) markSuperfetationFetus(profile, fetus);
    if (mode === 'nested') markNestedFetus(profile, fetus, nestedHost);
    fetuses.push(fetus);
  }

  pregnant.fetuses = isAdditionalConception ? [...existingFetuses, ...fetuses] : fetuses;
  ensureEmbryoMetadata(pregnant);
  const injectedBatch = forceChimera ? forceChimeraFusion(profile, female, fetuses) : fetuses;
  if (forceIdentical) forceIdenticalTwinSplit(profile, injectedBatch, identicalSizes, identicalSplit);
  pregnant.fetusesCount = pregnant.fetuses.length;
  // 异期、孕中孕与孕期追加的代孕都是隐藏胎，不发事件
  if (!isAdditionalConception) {
    setVisualCue(profile, forceChimera
      ? 'chimera'
      : mode === 'womb_return' ? 'rebirth' : mode === 'surrogacy' ? 'surrogacy' : 'fertilization');
  }
  if (isAdditionalConception) {
    if (!hadPendingImplantation) base.fertilizationDays = 0;
    applyPregnancyPhysiology(profile, next.runtime || {});
    updateFetalEnergyDrain(profile);
    profile.notify = {
      ...notify,
      secondly: mode === 'nested'
        ? `${female}指定胎儿内已注入${fetusCount}个孕中孕胚胎，正等待著床${forceIdentical ? '（已强制同卵分裂）' : ''}`
        : isAdditionalSurrogacy
          ? `${female}已注入${fetusCount}个代孕异期胚胎，正等待著床${forceIdentical ? '（已强制同卵分裂）' : ''}`
          : `${female}已注入${fetusCount}个异期受孕胚胎，正等待著床${forceIdentical ? '（已强制同卵分裂）' : ''}`,
    };
    next.profile = profile;
    chatState.characters[female] = next;
    return { applied: true, message: `bsDebugInjectPregnancy applied ${mode} to ${female}.` };
  }

  pregnant.laborHours = 0;
  pregnant.effectiveLaborHours = 0;
  pregnant.laborPhase = null;
  pregnant.laborBirthNumber = 0;
  pregnant.deliveredCount = 0;
  pregnant.extensionCount = 0;
  pregnant.extensionUntilDays = null;
  pregnant.presentingEmbryoId = null;
  pregnant.laborPain = 0;
  pregnant.prodromalOriginStage = null;
  pregnant.prodromalRemainingHours = 0;
  pregnant.prodromalDelayProgressHours = 0;
  for (const fetus of Array.isArray(pregnant.fetuses) ? pregnant.fetuses : []) fetus.amnionDurability = AMNION_INTACT;
  pregnant.pregnantDays = 0;
  pregnant.effectivePregnantDays = equivalentDays === 0 ? 0 : equivalentDays;

  profile.base = base;
  if (equivalentDays === 0) {
    base.fertilizationDays = 0;
  } else {
    resolvePendingChimeraGenders(pregnant.fetuses);
    applyPregnancyPhysiology(profile, next.runtime || {});
    const actualGestationSpeed = clampNumber(getGestationEffectiveSpeed(profile), 0, GESTATION_SPEED_MAX, 1);
    pregnant.pregnantDays = actualGestationSpeed > 0 ? Math.max(0, equivalentDays / actualGestationSpeed) : equivalentDays;
    pregnant.effectivePregnantDays = Math.max(0, equivalentDays);
    const derived = derivePregnancyStageState(pregnant.effectivePregnantDays, 1);
    base.stage = derived.stage;
    base.days = derived.days;
    base.fertilizationDays = 0;
    experience.pregnantExperience = clampNumber(experience.pregnantExperience, 0, 999, 0) + 1;
  }

  profile.pregnant = pregnant;
  profile.experience = experience;
  updateFetalEnergyDrain(profile);
  profile.notify = {
    ...notify,
    secondly: equivalentDays === 0
      ? `${female}已注入${fetusCount}个刚受精胚胎，尚未着床${forceChimera ? '（前两胎已强制嵌合）' : ''}${forceIdentical ? '（已强制同卵分裂）' : ''}`
      : `${female}已注入${pregnant.fetuses.length}胎，当前为等效妊娠${equivalentDays}天${forceChimera ? '（含强制嵌合胎）' : ''}${forceIdentical ? '（已强制同卵分裂）' : ''}`,
  };

  next.profile = profile;
  chatState.characters[female] = equivalentDays > 0 ? syncCharacterStageFromProfile(next) : next;
  return { applied: true, message: `bsDebugInjectPregnancy applied to ${female}.` };
}

function applyDebugClearContainers(chatState, args) {
  const female = String(args?.female || '').trim();
  const container = String(args?.container || '').trim();
  const character = chatState.characters?.[female];
  if (!female || !character) return { applied: false, message: `bsDebugClearContainers skipped: unknown character ${female || '(empty)'}.` };
  if (!['sperms', 'fetuses', 'children'].includes(container)) {
    return { applied: false, message: `bsDebugClearContainers skipped for ${female}: unsupported container ${container || '(empty)'}.` };
  }

  const next = cloneValue(character);
  const profile = next.profile || {};
  const base = profile.base || {};
  const pregnant = profile.pregnant || {};
  const experience = profile.experience || {};
  const notify = profile.notify || {};
  const stage = String(base.stage || '');

  if (container === 'sperms') {
    const sperms = Array.isArray(base.sperms) ? base.sperms : [];
    const contacts = Array.isArray(base.spermContacts) ? base.spermContacts : [];
    if (sperms.length === 0 && !contacts.some((source) => source.value > 0)) {
      return { applied: false, message: `bsDebugClearContainers skipped for ${female}: no sperms.` };
    }
    // 只归零物理量，保留身份与快照（胎儿父系与事后避孕还要查来源）
    base.spermContacts = contacts.map((source) => ({ ...source, value: 0 }));
    invalidatePooledSegment(base);
    projectPooledSperms(base);
    profile.base = base;
    profile.notify = {
      ...notify,
      secondly: `${female}体内残留精液已被调试淨空`,
    };
    next.profile = profile;
    chatState.characters[female] = next;
    return { applied: true, message: `bsDebugClearContainers cleared sperms for ${female}.` };
  }

  if (container === 'children') {
    const children = Array.isArray(profile.children) ? profile.children : [];
    if (children.length === 0) {
      return { applied: false, message: `bsDebugClearContainers skipped for ${female}: no children.` };
    }
    profile.children = [];
    profile.notify = {
      ...notify,
      secondly: `${female}的孩子记录已被调试淨空`,
    };
    next.profile = profile;
    chatState.characters[female] = next;
    return { applied: true, message: `bsDebugClearContainers cleared children for ${female}.` };
  }

  const fetuses = Array.isArray(pregnant.fetuses) ? pregnant.fetuses : [];
  const fertilizationDays = clampNumber(base.fertilizationDays, 0, 9999, 0);
  const hasConceptionState = fetuses.length > 0 || fertilizationDays > 0 || isPregnancyStage(stage);
  if (!hasConceptionState) {
    return { applied: false, message: `bsDebugClearContainers skipped for ${female}: no fetuses or conception state.` };
  }

  const implantedPregnancy = isPregnancyStage(stage) || clampNumber(pregnant.effectivePregnantDays, 0, 9999, 0) > 0;
  if (stage === '胚前期') {
    endEmbryonicPregnancyAsMenses(profile, next.runtime || {});
    experience.miscarriageExperience = clampNumber(experience.miscarriageExperience, 0, 999, 0) + 1;
    profile.experience = experience;
    profile.notify = { ...notify, firstly: `${female}进入了月经期`, secondly: `${female}的胚胎已被调试淨空，并记录一次流产经验` };
    next.profile = profile;
    chatState.characters[female] = syncCharacterStageFromProfile(next);
    return { applied: true, message: `bsDebugClearContainers cleared implanted pregnancy for ${female}.` };
  }
  const recoveryDays = settlePostpartumRecoveryDays(profile, { miscarriage: true });
  if (implantedPregnancy) markPregnancyLossLactation(profile);
  clearPregnancyState(profile);
  restorePregnancyPhysiology(profile, next.runtime || {});
  if (implantedPregnancy) {
    assignPostpartumRecoveryDays(profile, recoveryDays);
    base.stage = '产后恢复';
    base.days = 0;
    experience.miscarriageExperience = clampNumber(experience.miscarriageExperience, 0, 999, 0) + 1;
    profile.experience = experience;
    profile.notify = {
      ...notify,
      firstly: `${female}进入了产后恢复`,
      secondly: `${female}的胎儿已被调试淨空，并记录一次流产经验`,
    };
    next.profile = profile;
    chatState.characters[female] = syncCharacterStageFromProfile(next);
    return { applied: true, message: `bsDebugClearContainers cleared implanted pregnancy for ${female}.` };
  }

  profile.notify = {
    ...notify,
    secondly: `${female}尚未着床的受精卵已被调试淨空`,
  };
  next.profile = profile;
  chatState.characters[female] = next;
  return { applied: true, message: `bsDebugClearContainers cleared pre-implantation conception for ${female}.` };
}

function applyDebugSetGestationModifier(chatState, args) {
  const female = String(args?.female || '').trim();
  const character = chatState.characters?.[female];
  const clear = Boolean(args?.clear);
  if (!female || !character) return { applied: false, message: `bsDebugSetGestationModifier skipped: unknown character ${female || '(empty)'}.` };

  const next = cloneValue(character);
  const profile = next.profile || {};
  const bio = profile.bio || {};
  const notify = profile.notify || {};
  const stage = String(profile?.base?.stage || '');
  const fetuses = Array.isArray(profile?.pregnant?.fetuses) ? profile.pregnant.fetuses : [];
  const runtimeBaseSpeed = Number(next.runtime?.originalPregnancyBio?.gestationSpeciesSpeed);
  const baseSpeed = clampNumber(
    Number.isFinite(runtimeBaseSpeed) && runtimeBaseSpeed > 0 ? runtimeBaseSpeed : getGestationSpeciesSpeed(profile),
    GESTATION_SPEED_MIN,
    GESTATION_SPEED_MAX,
    1.0,
  );

  bio.gestationSpeciesSpeed = baseSpeed;
  // 倍率与目标孕期天数二择一：这里设倍率（或清除），目标天数就作废
  delete bio.gestationTargetDays;
  if (clear) {
    bio.gestationModifierMultiplier = 1.0;
    bio.gestationModifierName = '';
    bio.gestationModifierDescription = '';
  } else {
    const name = String(args?.name || '').trim();
    const description = String(args?.description || '').trim();
    const multiplier = clampNumber(args?.multiplier, 0, GESTATION_MODIFIER_MAX, 1.0);
    if (!name) return { applied: false, message: `bsDebugSetGestationModifier skipped for ${female}: empty name.` };
    bio.gestationModifierMultiplier = multiplier;
    bio.gestationModifierName = name;
    bio.gestationModifierDescription = description;
  }

  bio.gestationEffectiveSpeed = clampNumber(getGestationEffectiveSpeed({ ...profile, bio }), 0, GESTATION_SPEED_MAX, baseSpeed);
  profile.bio = bio;

  if (fetuses.length > 0 && isPregnancyStage(stage)) {
    applyPregnancyPhysiology(profile, next.runtime || {});
  }

  profile.notify = {
    ...notify,
    firstly: clear
      ? `${female}失去了妊娠变速效果`
      : `${female}获得了妊娠变速效果「${bio.gestationModifierName}」x${Number(bio.gestationModifierMultiplier || 0).toFixed(2)}`,
    secondly: clear
      ? `${female}的妊娠变速效果已被清除`
      : Number(bio.gestationModifierMultiplier || 0) === 0
        ? `${female}的胎儿发育已被冻结`
        : `${female}当前妊娠变速倍率为 x${Number(bio.gestationModifierMultiplier || 0).toFixed(2)}`,
  };

  next.profile = profile;
  chatState.characters[female] = syncCharacterStageFromProfile(next);
  return { applied: true, message: `bsDebugSetGestationModifier applied to ${female}.` };
}

function applyDebugFetalActivity(chatState, args) {
  const female = String(args?.female || '').trim();
  const activityText = String(args?.activityText || '').trim().slice(0, 500);
  const character = chatState.characters?.[female];
  if (!female || !character) return { applied: false, message: `bsDebugFetalActivity skipped: unknown character ${female || '(empty)'}.` };
  if (!activityText) return { applied: false, message: `bsDebugFetalActivity skipped for ${female}: empty activity text.` };

  const next = cloneValue(character);
  const profile = next.profile || {};
  const base = profile.base || {};
  const pregnant = profile.pregnant || {};
  const fetuses = Array.isArray(pregnant.fetuses) ? pregnant.fetuses : [];
  const stage = String(base.stage || '');
  const allowedStages = [...PREGNANCY_STAGES, '产兆前驱', ...LABOR_STAGES];
  if (fetuses.length === 0 || !allowedStages.includes(stage)) {
    return { applied: false, message: `bsDebugFetalActivity skipped for ${female}: fetal activity requires an active pregnancy or labor state with fetuses.` };
  }

  const notify = profile.notify || {};
  const existingSecondary = String(notify.secondly || '').trim();
  profile.notify = {
    ...notify,
    secondly: existingSecondary ? `${existingSecondary}；${activityText}` : activityText,
  };
  next.profile = profile;
  chatState.characters[female] = next;
  return { applied: true, message: `bsDebugFetalActivity applied to ${female}.` };
}

/**
 * 调试：直接设定某一胎的角度、下降位置与先露身分（不对 Tracker 开放）。
 * fetusIndex 是完整阵列的下标（完整变量页看得到全部胎儿，包括未揭晓的）。
 * 设定后仍经过 reconcileFetalDescent：超出阶段上限、入口容量的值会被夹回，一般操作造不出不可能的状态。
 * allowPathologicalState：真实分娩模式下，让这一胎与已在入口 0 的臀位先露胎互锁（这一胎须为头位）。
 */
function applyDebugSetFetalPosition(chatState, args) {
  const female = String(args?.female || '').trim();
  const character = chatState.characters?.[female];
  const skip = (reason) => ({ applied: false, message: `bsDebugSetFetalPosition skipped for ${female || '(empty)'}: ${reason}` });
  if (!female || !character) return skip('unknown character.');
  const next = cloneValue(character);
  const profile = next.profile || {};
  const pregnant = profile.pregnant || {};
  const fetuses = Array.isArray(pregnant.fetuses) ? pregnant.fetuses : [];
  const target = Number.isInteger(Number(args?.fetusIndex)) ? fetuses[Number(args.fetusIndex)] : null;
  if (!target) return skip('invalid fetusIndex.');
  if (target.pendingImplantation) return skip('that embryo is not implanted and has no position.');
  const hasAngle = args?.tendencyAngle !== undefined && args?.tendencyAngle !== null && args?.tendencyAngle !== '' && Number.isFinite(Number(args.tendencyAngle));
  const hasDescent = args?.descentStage !== undefined && args?.descentStage !== null && args?.descentStage !== '' && Number.isFinite(Number(args.descentStage));
  if (hasDescent && getEnclosingHost(target, fetuses)) return skip('that fetus is inside its host and follows the host position.');

  const backSide = normalizeBackSide(String(args?.backSide ?? '').trim());
  if (String(args?.backSide ?? '').trim() && !backSide) return skip(`backSide must be one of ${BACK_SIDES.join('/')}.`);
  if (hasAngle) target.tendencyAngle = wrapAngle(Number(args.tendencyAngle));
  if (backSide) target.backSide = backSide;
  if (hasDescent) target.descentStage = Math.max(DESCENT_TOP, Math.min(DESCENT_CROWNED_OUT, Math.round(Number(args.descentStage))));
  if (args?.makePresenting) pregnant.presentingEmbryoId = target.embryoId;
  if (args?.allowPathologicalState) {
    const presenting = fetuses.find((fetus) => fetus.embryoId === pregnant.presentingEmbryoId);
    if (!isRealisticLabor(profile)) return skip('pathological inlet states only exist in realistic labor mode.');
    if (!presenting || presenting === target || getDescentStage(presenting) !== DESCENT_INLET) {
      return skip('a different presenting fetus must already be engaged at the inlet (0).');
    }
    if (!isLockedTwins(presenting, target)) {
      return skip('locked twins need a breech presenting fetus (about 180°) and this fetus head-down (about 0°).');
    }
    target.descentStage = DESCENT_INLET;
    target.inletIntruder = true;
  }
  profile.pregnant = pregnant;
  reconcileFetalDescent(profile);
  next.profile = profile;
  chatState.characters[female] = syncCharacterStageFromProfile(next);
  const settled = chatState.characters[female].profile.pregnant.fetuses.find((fetus) => fetus.embryoId === target.embryoId);
  return {
    applied: true,
    message: `bsDebugSetFetalPosition applied to ${female}: ${describeFetalPosition(chatState.characters[female].profile.pregnant, settled)}, ${Math.round(Number(settled?.tendencyAngle) || 0)}°, ${describeBackSide(settled)}.`,
  };
}

function applyDebugSetProdromal(chatState, args) {
  const female = String(args?.female || '').trim();
  const character = chatState.characters?.[female];
  if (!female || !character) return { applied: false, message: `bsDebugSetProdromal skipped: unknown character ${female || '(empty)'}.` };

  const next = cloneValue(character);
  const profile = next.profile || {};
  const base = profile.base || {};
  const pregnant = profile.pregnant || {};
  const stage = String(base.stage || '');
  const allowedEntryStages = ['孕晚期', '临产期', '逾期', '延产期'];
  if (!allowedEntryStages.includes(stage) && stage !== '产兆前驱') {
    return { applied: false, message: `bsDebugSetProdromal skipped for ${female}: stage must be late pregnancy, term, overdue, or prodromal.` };
  }

  const progressPercent = clampNumber(args?.progressPercent, 0, 100, 0);
  const enteringProdromal = stage !== '产兆前驱';
  const yieldNote = enteringProdromal
    ? enterProdromalStage(profile, female, stage, `${female}已通过调试进入产兆前驱`, { cue: false }) : '';

  const initialHours = getProdromalInitialHours(profile);
  pregnant.prodromalRemainingHours = initialHours * (1 - (progressPercent / 100));
  pregnant.prodromalDelayProgressHours = 0;
  updateLaborPain(profile, '产兆前驱', null, progressPercent / 100);
  profile.notify = {
    ...(profile.notify || {}),
    firstly: enteringProdromal ? `${female}进入了产兆前驱` : '',
    secondly: `${female}的产兆前驱调试进度设为${Math.round(progressPercent)}%，剩余约${Math.ceil(pregnant.prodromalRemainingHours)}小时${yieldNote ? '；' + yieldNote : ''}`,
  };

  next.profile = profile;
  chatState.characters[female] = syncCharacterStageFromProfile(next);
  return { applied: true, message: `bsDebugSetProdromal applied to ${female}.` };
}

/**
 * 宫脱的剧情处理（1.6.0，bsRecordExperience action=prolapse）：加重、推回、托住、修复。
 * 宫压、产程、插入造成的由系统自己算，不必呼叫。
 */
function applyProlapseExperience(chatState, args) {
  const female = String(args?.female || '').trim();
  const action = String(args?.prolapse || '').trim();
  const skip = (reason) => ({ applied: false, message: `bsRecordExperience prolapse skipped for ${female || '(empty)'}: ${reason}` });
  const character = chatState.characters?.[female];
  if (!character) return skip('unknown character.');
  if (!PROLAPSE_ACTIONS.includes(action)) return skip(`prolapse 必须是 ${PROLAPSE_ACTIONS.join('、')}。`);
  const allowed = new Set(['female', 'action', 'time', 'prolapse', 'content', 'hours']);
  const extra = Object.keys(args || {}).filter((key) => !allowed.has(key));
  if (extra.length) return skip(`含不属于 prolapse 的参数：${extra.join('、')}。`);
  if (args.hours !== undefined && (action !== 'support' || !(Number(args.hours) > 0))) return skip('hours 只给 support，且要大于 0。');
  const next = cloneValue(character);
  next.profile.base = next.profile.base || {};
  const result = applyProlapseAction(next.profile, action, { now: Number(chatState.minutesPassed) || 0, hours: args.hours });
  if (!result.ok) return skip(`${result.message}。`);
  chatState.characters[female] = next;
  const content = String(args?.content || '').trim().slice(0, 120);
  return { applied: true, message: `bsRecordExperience prolapse ${action} applied to ${female}: ${result.message}${content ? `（${content}）` : ''}。` };
}

/** 羊膜处置的对象：普通胎囊（蛋的内膜不收），共囊算一个 */
function getCareSacs(profile, fetuses, wanted) {
  return getAmnionSacs(profile.pregnant)
    .filter((sac) => !sac.members.some((fetus) => getOrganOfFetus(profile.pregnant, fetus)?.kind === 'yolk'))
    .filter((sac) => !wanted || sac.members.includes(wanted));
}

/**
 * 一次处置涉及的实体（同一块胎盘、同一颗核、同一颗蛋、同一个羊膜囊、宫颈各算一个）。
 * 每个实体 { ids 器官编号, members 胎儿编号, before, plan(degree) → { after, note }, commit(after) }
 */
function listCareUnits(profile, target, operation, wanted) {
  const pregnant = profile.pregnant;
  const fetuses = Array.isArray(pregnant.fetuses) ? pregnant.fetuses : [];
  const repairing = operation === 'repair';
  const round = (value) => Math.round(value * 1000) / 1000;
  if (target === 'cervix') {
    const limit = getCervixRepairLimit(String(profile.base?.stage || ''));
    if (limit === null) return [];
    const before = getCervicalSeal(profile);
    return [{ ids: [], members: [], before, plan: (degree) => (before >= limit ? { after: before, note: `封闭度已达这个阶段能修到的上限 ${limit}` }
      : { after: Math.min(limit, before + CARE_MEMBRANE[degree]) }), commit: (after) => { pregnant.cervicalSeal = after; } }];
  }
  if (target === 'amnion') {
    return getCareSacs(profile, fetuses, wanted).map((sac) => {
      const before = getSacDurability(sac);
      return { ids: [], members: sac.members.map((fetus) => fetus.embryoId), before,
        plan: (degree) => (before <= 0 ? { after: before, note: '羊膜已破，不能修复' } : { after: Math.min(AMNION_INTACT, before + CARE_MEMBRANE[degree]) }),
        commit: (after) => setSacDurability(sac, after) };
    });
  }
  const units = [];
  const seen = new Set();
  // 孕中孕内胎跟着宿主的供养器官
  const hosts = (wanted ? [wanted] : fetuses.filter(isImplantedFetus)).map((fetus) => getEnclosingHost(fetus, fetuses) || fetus);
  for (const fetus of hosts) {
    const organ = getOrganOfFetus(pregnant, fetus);
    if (!organ || organ.state !== 'active' || seen.has(organ)) continue;
    if (target === 'shell') {
      if (organ.kind !== 'yolk' || isOvoviviFetus(fetus)) continue;
      const shell = getShellOrgans(pregnant, fetus);
      shell.forEach((item) => seen.add(item));
      const unit = getDeliveryUnit(fetuses, fetus, pregnant);
      const egg = getEggDetails(profile, unit);
      const floor = shellFloor(egg.ownDays);
      const before = egg.integrity;
      units.push({ ids: shell.map((item) => item.id), members: unit.map((member) => member.embryoId), before,
        plan: (degree) => (!egg.started ? { after: before, note: '蛋壳还没形成' }
          : repairing && before <= 0 ? { after: before, note: '已经失壳，不能靠修复长回来' }
            : { after: round(repairing ? Math.min(1, before + CARE_INTEGRITY[degree]) : Math.max(floor, before - CARE_INTEGRITY[degree])) }),
        commit: (after) => shell.forEach((item) => { item.integrity = after; }) });
      continue;
    }
    if (organ.kind !== (target === 'core' ? 'amorphous' : 'placenta')) continue;
    seen.add(organ);
    const before = clampNumber(organ.integrity, 0, 1, 1);
    let struck = null;
    units.push({ ids: [organ.id], members: [...organ.embryoIds], before,
      plan: (degree) => {
        if (repairing) return { after: round(Math.min(1, before + CARE_INTEGRITY[degree])) };
        if (target === 'placenta') return { after: round(Math.max(0, before - CARE_INTEGRITY[degree])) };
        // 共核越多胎越稳：沿用外力伤核的稳定倍率
        [struck] = applyCoreDamageBatch({ organs: [organ], baseDamage: CARE_INTEGRITY[degree], explicitCoreDamage: true });
        return { after: struck.integrityAfter };
      },
      commit: (after) => {
        organ.integrity = after;
        if (!struck) return;
        organ.position = struck.nextPosition;
        if (struck.clearCompressed) releaseCompression(organ);
      } });
  }
  return units;
}

const CARE_TARGET_LABELS = Object.freeze({ placenta: '胎盘', core: '共生核', shell: '蛋壳', amnion: '羊膜', cervix: '宫颈' });
const CARE_MISSING = Object.freeze({
  placenta: '没有可处置的胎盘。', core: '没有可处置的共生核。', shell: '没有可处置的蛋壳。', amnion: '没有可修复的羊膜囊（蛋的内膜不适用）。',
  cervix: '产兆前驱与产程中不能修复宫颈封闭度。',
});

/**
 * 主动处置（1.7.6）：明写的法术、手术、药剂、外力直接损伤或修复孕期的器官。
 * 同一实体每个故事日每个方向一次（先伤后修可以）；被动损伤、自然再生与持续药效不占次数。
 * 只动完整度／耐久／封闭度本身，不另扣健康、不加宫压；纪录与胎儿事件同一堆。
 */
function applyOrganCare(chatState, args, skip) {
  const female = String(args.female).trim();
  const target = String(args.target);
  const operation = String(args.operation);
  const degree = String(args?.degree || '');
  if (!CARE_DEGREES.includes(degree)) return skip(`degree 必须是 ${CARE_DEGREES.join('、')}。`);
  const next = cloneValue(chatState.characters[female]);
  const profile = next.profile;
  const pregnant = profile.pregnant || {};
  const fetuses = Array.isArray(pregnant.fetuses) ? pregnant.fetuses : [];
  const stage = String(profile.base?.stage || '');
  if (getCervicalSeal(profile) === null || !fetuses.some(isImplantedFetus)) return skip('没有怀孕。');
  if (target === 'shell' && !PREGNANCY_STAGES.includes(stage)) return skip('蛋壳只能在妊娠期间处置。');
  const hasIndex = args.fetusIndex !== undefined && args.fetusIndex !== null;
  if (hasIndex && target === 'cervix') return skip('cervix 不分胎儿，不给 fetusIndex。');
  const wanted = hasIndex ? resolveVisibleFetus(fetuses, args.fetusIndex) : null;
  if (hasIndex && (!wanted || !isImplantedFetus(wanted))) return skip('invalid fetusIndex.');
  const units = listCareUnits(profile, target, operation, wanted);
  if (!units.length) return skip(CARE_MISSING[target]);

  const kind = `${target}_${operation}`;
  const events = normalizeFetalEventList(pregnant.fetalEvents);
  const minutesPassed = Math.max(0, Number(chatState.minutesPassed) || 0);
  const today = getStoryDayIndex(minutesPassed);
  const todays = events.filter((event) => event.counted !== false && Number(event.storyDayIndex) === today);
  const touches = (event, unit) => (unit.ids.length ? unit.ids.some((id) => Object.hasOwn(event.organs || {}, String(id)))
    : target === 'cervix' || Object.values(event.effects || {}).some((effect) => (effect?.members || []).some((id) => unit.members.includes(id))));
  const nameOf = (unit) => (target === 'cervix' ? '宫颈' : getFluidPoolLabel(profile, unit.members));
  const organs = {};
  const effects = {};
  const changed = [];
  const notes = [];
  const note = (unit, text) => { if (nameOf(unit)) notes.push(`${nameOf(unit)}：${text}`); };
  for (const unit of units) {
    if (todays.some((event) => event.kind === kind && touches(event, unit))) { note(unit, '今天已经做过同一种处置'); continue; }
    // 同一次治疗已经以胎儿事件记过照料
    if (operation === 'repair' && todays.some((event) => FETAL_EVENT_KINDS[event.kind]?.group === 'care' && event.content === args.content && event.origin !== 'routine')) {
      note(unit, '这次治疗已随胎儿事件结算');
      continue;
    }
    // 同一件外伤、过劳已由胎儿事件扣过器官，不再扣一次
    if (operation === 'damage' && todays.some((event) => FETAL_EVENT_KINDS[event.kind]?.group === 'harm' && event.content === args.content && touches(event, unit))) {
      note(unit, '这件事的损伤已随胎儿事件结算');
      continue;
    }
    const plan = unit.plan(degree);
    const delta = Math.round((plan.after - unit.before) * 1000) / 1000;
    if (plan.note || !delta) { note(unit, plan.note || (operation === 'repair' ? '已经完好' : '已到最低')); continue; }
    unit.commit(plan.after);
    if (unit.ids.length) for (const id of unit.ids) organs[String(id)] = delta;
    else if (target === 'amnion') effects[String(unit.members[0])] = { amnion: delta, members: unit.members };
    changed.push({ unit, delta, after: plan.after });
  }
  if (!changed.length) return skip(notes.join('；') || '没有变化。');

  const sequence = (events.at(-1)?.sequence || 0) + 1;
  events.push({
    id: `${sequence}`, sequence, time: args.time, minutesPassed, storyDayIndex: today, kind, change: `${degree}_${operation === 'repair' ? 'increase' : 'decrease'}`,
    scope: hasIndex ? 'one' : 'all', embryoIds: changed.flatMap(({ unit }) => unit.members), content: args.content,
    ...(args.pin === true ? { pin: true } : {}), effects,
    ...(Object.keys(organs).length ? { organs } : {}), ...(target === 'cervix' ? { cervix: changed[0].delta } : {}), counted: true,
  });
  pregnant.fetalEvents = events;
  compactFetalEvents(pregnant, chatState.reproductiveSettings, minutesPassed);
  const label = CARE_TARGET_LABELS[target];
  const shown = changed.filter(({ unit }) => nameOf(unit));
  if (shown.length) {
    const who = target !== 'cervix' && units.filter(nameOf).length > 1 ? `${shown.map(({ unit }) => nameOf(unit)).join('、')}的` : '';
    const what = operation === 'repair' ? `${label}得到修复` : target === 'placenta' ? '胎盘机能受损' : `${label}受损`;
    profile.notify = { ...(profile.notify || {}), secondly: `${who}${what}（${describeFetalEventMagnitude(`${degree}_increase`)}）` };
  }
  profile.pregnant = pregnant;
  next.profile = profile;
  chatState.characters[female] = next;
  const scale = ['amnion', 'cervix'].includes(target) ? 1 : 100;
  const detail = shown.map(({ unit, delta, after }) => `${nameOf(unit)} ${delta > 0 ? '+' : ''}${Math.round(delta * scale * 10) / 10} → ${Math.round(after * scale * 10) / 10}`).join('，');
  return { applied: true, message: `bsReproductiveCare applied to ${female}: ${target} ${operation} ${degree}${detail ? `（${detail}）` : ''}.${notes.length ? ` Not changed: ${notes.join('；')}.` : ''}` };
}

/** 护理方针（1.7.6）：跟着这次妊娠或假孕；只影响之后的镜头外日常，不产生胎儿事件，也不改她的认知 */
function applyCarePolicy(chatState, female, operation, skip) {
  const profile = chatState.characters[female].profile;
  const pseudo = profile?.base?.stage === '假孕期';
  if (!pseudo && !getImplantedFetuses(profile).length) return skip('目前没有妊娠或假孕可以设定护理方针。');
  const next = cloneValue(chatState.characters[female]);
  if (operation === 'reset') delete next.profile.pregnant.prenatalCare;
  else next.profile.pregnant.prenatalCare = operation;
  chatState.characters[female] = next;
  const label = PRENATAL_CARE_LEVELS[getPrenatalCareKey(next.profile.pregnant, next.profile.belief)].label;
  return { applied: true, message: `bsReproductiveCare applied to ${female}: policy ${operation}（目前：${label}${pseudo ? '；假孕没有胎儿，不产生胎儿事件' : ''}）；不代表她知不知道自己怀孕。` };
}

/** bsReproductiveCare 的入口：宫脱与羊水转给原本的结算，其余走 applyOrganCare */
function applyReproductiveCare(chatState, args) {
  const female = String(args?.female || '').trim();
  const skip = (reason) => ({ applied: false, message: `bsReproductiveCare skipped for ${female || '(empty)'}: ${reason}` });
  if (!chatState.characters?.[female]) return skip('unknown character.');
  const target = String(args?.target || '').trim();
  const operation = String(args?.operation || '').trim();
  if (!CARE_TARGETS.includes(target)) return skip(`target 必须是 ${CARE_TARGETS.join('、')}。`);
  if (!CARE_OPERATIONS[target].includes(operation)) return skip(`${target} 的 operation 必须是 ${CARE_OPERATIONS[target].join('、')}。`);
  const time = typeof args.time === 'string' ? args.time.trim() : '';
  const content = typeof args.content === 'string' ? args.content.trim() : '';
  if (!time || !content) return skip('time and content are required.');
  if (args.pin !== undefined && typeof args.pin !== 'boolean') return skip('pin must be a boolean.');
  const only = (key, allowed) => args[key] === undefined || args[key] === null || allowed;
  if (['prolapse', 'analProlapse'].includes(target)) {
    // 模型顺手多带的参数不影响意思就忽略（1.8.1），免得整笔处置漏结算；只有 strain 的轻重与 degree 互相矛盾才挡
    const strain = operation.startsWith('strain_') ? operation.slice('strain_'.length) : '';
    if (strain && !only('degree', args.degree === strain)) return skip(`degree（${args.degree}）与 operation（${operation}）的轻重不一致；轻重写在 operation，不给 degree。`);
    const { degree, fetusIndex, hours, ...rest } = args;
    args = operation === 'support' && hours !== undefined && hours !== null ? { ...rest, hours } : rest;
  }
  if (!only('degree', target !== 'policy')) return skip(`${target} 的轻重写在 operation，不给 degree。`);
  if (!only('hours', ['prolapse', 'analProlapse'].includes(target))) return skip('hours 只给 prolapse、analProlapse 的 support。');
  if (!only('independentCause', target === 'fluid')) return skip('independentCause 只给 fluid。');
  if (target === 'policy') {
    const extra = ['fetusIndex', 'hours', 'independentCause', 'pin'].filter((key) => args[key] !== undefined && args[key] !== null);
    if (extra.length) return skip(`policy 不给 ${extra.join('、')}。`);
    return applyCarePolicy(chatState, female, operation, skip);
  }
  const relabel = (result, from, to) => ({ ...result, message: String(result.message).replace(from, to) });
  if (target === 'analProlapse' && !isAnalProlapseEnabled()) return skip('脱肛已在系统页关闭。');
  if (target === 'analProlapse' && hasSeparateAnus(chatState.characters[female].profile)) {
    if (args.hours !== undefined && args.hours !== null && !(Number(args.hours) > 0)) return skip('hours 要大于 0。');
    const next = cloneValue(chatState.characters[female]);
    const result = applyAnalProlapseAction(next.profile, operation, { now: Number(chatState.minutesPassed) || 0, hours: args.hours });
    if (!result.ok) return skip(`${result.message}。`);
    chatState.characters[female] = next;
    return { applied: true, message: `bsReproductiveCare analProlapse ${operation} applied to ${female}: ${result.message}（${content.slice(0, 120)}）。` };
  }
  // 肛门就是产道的身体：一个开口只有一条数值，脱肛照宫脱算
  if (target === 'prolapse' || target === 'analProlapse') {
    return relabel(applyProlapseExperience(chatState, { female, action: 'prolapse', time, content, prolapse: operation, ...(args.hours === undefined ? {} : { hours: args.hours }) }),
      'bsRecordExperience prolapse', 'bsReproductiveCare prolapse');
  }
  if (target === 'fluid') {
    if (!CARE_DEGREES.includes(args.degree)) return skip(`degree 必须是 ${CARE_DEGREES.join('、')}。`);
    const { fetusIndex, independentCause, pin } = args;
    return relabel(applyFetalEvent(chatState, { female, time, content, kind: `fluid_${operation}`, change: `${args.degree}_${operation}`,
      ...(fetusIndex === undefined ? {} : { fetusIndex }), ...(independentCause === undefined ? {} : { independentCause }), ...(pin === undefined ? {} : { pin }) }),
    'bsFetalEvent', 'bsReproductiveCare');
  }
  return applyOrganCare(chatState, { ...args, female, time, content }, skip);
}

const COMPANION_ARG_KEYS = new Set(['female', 'action', 'time', 'partner', 'content', 'bond']);
const COMPANION_BOND_KEYS = Object.freeze(['knows', 'livingTogether', 'activeCare', 'empathyPact']);
/** 伴侣与怀孕的她（1.7.6，bsRecordExperience action=companion）：伴侣知不知情、同住、照护、共感契约；只记剧情写明的事实 */
function applyCompanionBond(chatState, args) {
  const female = String(args?.female || '').trim();
  const partner = String(args?.partner || '').trim();
  const skip = (reason) => ({ applied: false, message: `bsRecordExperience companion skipped for ${female || '(empty)'}: ${reason}` });
  if (!isCouvadeOn(chatState)) return skip('伴孕反应已在系统页关闭。');
  const profile = chatState.characters?.[female]?.profile;
  if (!profile) return skip('unknown character.');
  if (!partner || partner === female) return skip('partner 必须是另一个人。');
  if (!isCouvadePartnerRegistered(chatState, partner)) return skip(`${partner} 没有注册。`);
  if (!String(args.time || '').trim()) return skip('time is required.');
  if (!String(args.content || '').trim()) return skip('content is required（一句话写剧情依据）.');
  const extra = Object.keys(args).filter((key) => !COMPANION_ARG_KEYS.has(key));
  if (extra.length) return skip(`含不属于该 action 的参数：${extra.join('、')}。`);
  const bond = args.bond;
  const keys = bond && typeof bond === 'object' && !Array.isArray(bond) ? Object.keys(bond) : [];
  if (!keys.length || keys.some((key) => !COMPANION_BOND_KEYS.includes(key) || typeof bond[key] !== 'boolean')) return skip(`bond 至少给一项布尔值：${COMPANION_BOND_KEYS.join('、')}。`);
  ensurePregnancyKey(profile.pregnant);
  if (profile.base?.stage === '假孕期' && profile.pregnant && !profile.pregnant.pseudoKey) profile.pregnant.pseudoKey = `pseudo:${female}:${Math.max(0, Number(chatState.minutesPassed) || 0)}`;
  const { skipped } = setCouvadeBond(chatState, partner, female, bond);
  if (!skipped) syncViewWithKnows(chatState, partner, female, bond.knows);
  if (skipped && keys.every((key) => ['knows', 'activeCare'].includes(key))) return skip('目前没有妊娠或假孕，knows 与 activeCare 没有记下。');
  return { applied: true, message: `bsRecordExperience companion applied: ${partner} 对 ${female} 的陪伴状态已记录。${skipped ? '目前没有妊娠或假孕，knows 与 activeCare 没有记下。' : ''}` };
}

const PHYSIOLOGY_TOOL_KEYS = Object.freeze({
  state: ['state'], derived: ['derivedType', 'hours', 'partner'], body: ['body', 'outletLayout', 'hours', 'partner'], fetus: ['fetusIndex', 'gender'],
});
/** bsPhysiology（1.7.6）：身体步调、衍生转化、身体转化、胎儿性转的入口；结算与旧的 bsRecordExperience transform／physiology 同一处 */
function applyPhysiologyTool(chatState, args) {
  const female = String(args?.female || '').trim();
  const action = String(args?.action || '').trim();
  const skip = (reason) => ({ applied: false, message: `bsPhysiology skipped for ${female || '(empty)'}: ${reason}` });
  if (!Object.hasOwn(PHYSIOLOGY_TOOL_KEYS, action)) return skip(`action 必须是 ${Object.keys(PHYSIOLOGY_TOOL_KEYS).join('、')}。`);
  const allowed = ['female', 'action', 'time', 'content', ...PHYSIOLOGY_TOOL_KEYS[action]];
  const extra = Object.keys(args).filter((key) => !allowed.includes(key) && args[key] !== undefined && args[key] !== null);
  if (extra.length) return skip(`含不属于 ${action} 的参数：${extra.join('、')}。`);
  const main = PHYSIOLOGY_TOOL_KEYS[action][0];
  if (args[main] === undefined || args[main] === null || (action === 'body' && args[main] === '')) return skip(`${main} is required.`);
  const result = action === 'state' ? applyPhysiologyState(chatState, args) : applyDerivedTransform(chatState, args);
  return { ...result, message: String(result.message).replace(/^bsRecordExperience (?:physiology|transform)/, `bsPhysiology ${action}`) };
}

/** 旧的 bsRecordExperience action=transform／physiology 与 bsPhysiology 对应到同一种内容；不是就回空字串 */
function getPhysiologyAction(name, args) {
  const action = String(args?.action || '');
  if (name === 'bsPhysiology') return action;
  if (name !== 'bsRecordExperience') return '';
  if (action === 'physiology') return 'state';
  if (action !== 'transform') return '';
  const given = (key) => args?.[key] !== undefined && args[key] !== null && args[key] !== '';
  return given('fetusIndex') ? 'fetus' : given('body') ? 'body' : 'derived';
}

const PHYSIOLOGY_STATE_KEYS = new Set(['name', 'clear', 'gestation', 'gestationDays', 'labor', 'need', 'duration', 'hours', 'condition']);
/** 具名的身体步调状态（1.7.6，bsRecordExperience action=physiology）：建立、修改（同名）或解除；玩家设的动不了 */
function applyPhysiologyState(chatState, args) {
  const female = String(args?.female || '').trim();
  const skip = (reason) => ({ applied: false, message: `bsRecordExperience physiology skipped for ${female || '(empty)'}: ${reason}` });
  const character = chatState.characters?.[female];
  if (!character) return skip('unknown character.');
  if (getWombReturnHost(character)) return skip('她正在别人体内作为胎儿，生理状态已冻结。');
  const time = typeof args.time === 'string' ? args.time.trim() : '';
  const content = typeof args.content === 'string' ? args.content.trim() : '';
  if (!time) return skip('time is required.');
  if (!content) return skip('content is required（一句话写剧情或设定的依据）.');
  const input = args.state;
  if (!input || typeof input !== 'object' || Array.isArray(input)) return skip('state is required.');
  const extra = Object.keys(input).filter((key) => !PHYSIOLOGY_STATE_KEYS.has(key));
  if (extra.length) return skip(`state 含不认得的参数：${extra.join('、')}。`);
  if (input.clear !== undefined && typeof input.clear !== 'boolean') return skip('clear must be a boolean.');
  const next = cloneValue(character);
  const now = Math.max(0, Number(chatState.minutesPassed) || 0);
  const result = input.clear === true ? clearSpeedState(next.profile, input.name)
    : setSpeedState(next.profile, { ...input, reason: content }, { source: 'model', now });
  if (!result.ok) return skip(result.message);
  next.profile.bio = { ...(next.profile.bio || {}), gestationEffectiveSpeed: getGestationEffectiveSpeed(next.profile) };
  next.profile.notify = { ...(next.profile.notify || {}), secondly: `${female}的身体步调${result.message}` };
  chatState.characters[female] = next;
  return { applied: true, message: `bsRecordExperience physiology applied to ${female}: ${result.message}。` };
}

export function applyToolCall(chatState, call, options = {}) {
  const result = runToolCall(chatState, call, options);
  // 伴孕反应：阶段、关系、知情可能刚变
  if (result?.applied) {
    settlePregnancyViews(chatState);
    settleCouvade(chatState, { listOwn: listActiveSymptomEntries });
  }
  return result;
}

function runToolCall(chatState, call, { diaryEnabled = true } = {}) {
  if (!diaryEnabled && String(call?.name || '').trim() === 'bsWriteDiary') {
    return { applied: false, message: 'bsWriteDiary skipped: 日记系统已在系统页关闭。' };
  }
  activeNarrativeDensity = normalizeNarrativeDensity(chatState?.narrativeDensity);
  wombClockMinutes = Math.max(0, Number(chatState?.minutesPassed) || 0);
  // 先让每个母体的编号计数器越过现存号码，再执行可能移除胎儿的操作；
  // 否则从未发过号的母体减胎后，会把被移除那胎的号码重发给下一个新胎
  for (const character of Object.values(chatState?.characters || {})) {
    // 混合池是唯一的受孕模型（1.6.1）：新注册、还没接上共池的角色从此刻接上（已接上的不动）
    if (character?.profile?.base && typeof character.profile.base === 'object') {
      enablePooledConception(character.profile.base, Math.max(0, Number(chatState.minutesPassed) || 0));
    }
    if (call?.name === 'bsPassedTime') ensureNaturalNoticeSample(character.profile, chatState.reproductiveSettings);
    if (!['bsRecordExperience', 'bsReproductiveExam'].includes(call?.name) && character?.profile?.pregnant && typeof character.profile.pregnant === 'object') {
      syncEmbryoCounter(character.profile.pregnant);
      // 供养器官与 sacId 先对齐（注册、手动编辑带进来的胎儿），胎囊分组才读得到
      reconcileNourishment(character.profile);
      ensureAmnionMetadata(character.profile.pregnant);
      ensureBackSideMetadata(character.profile.pregnant);
    }
  }
  reconcileEggCare(chatState); // 画面上改过育儿袋或注销过孵化者，先结清到动作之前
  reconcilePouchCare(chatState);
  const args = resolvePersonNameArgs(normalizeToolCallArguments(call?.arguments));
  const target = chatState.characters?.[String(args?.female || '').trim()];
  const guarded = call?.sourceId && target && (['bsRecordExperience', 'bsPhysiology', 'bsReproductiveExam', 'bsReproductiveCare', 'bsAddSperm', 'bsAbortion'].includes(call?.name)
    || (call?.name === 'bsAssistFetalPosition' && args.action === 'core'));
  const previous = guarded && (target.profile.reproductiveOperations || []).find((x) => x.source === call.sourceId);
  if (previous) return { ...previous.result, applied: false, unchanged: true, message: `重复来源：${previous.result.message}` };
  // 植入潜伏的胚体（sleepDays 1.6.4、wakeOnTransform 1.6.5）不算植入妊娠：先睡着，醒来时才照阶段决定
  const sleepingImplant = call?.name === 'bsImplantEmbryo' && (Number(args?.sleepDays) > 0 || args?.wakeOnTransform === true);
  if (['产后恢复', '假孕期'].includes(target?.profile?.base?.stage) && !sleepingImplant && ['bsImplantEmbryo', 'bsDebugInjectPregnancy', 'bsWombReturn'].includes(call?.name)) return { applied: false, message: '恢复/假孕须先进入月经，不能跳过周期刷新植入妊娠。' };
  const oldStages = Object.fromEntries(Object.entries(chatState.characters || {}).map(([name, character]) => [name, character.profile?.base?.stage])); const oldIntact = Object.fromEntries(Object.entries(chatState.characters || {}).map(([name, character]) => [name, hasIntactPresentingSac(character.profile)]));
  const timed = call?.name === 'bsPassedTime';
  if (!timed) accrueAllEggs(chatState);
  const shieldsBefore = timed ? null : readCarrierShields(chatState);
  const result = dispatchToolCall(chatState, call, diaryEnabled);
  for (const [name, character] of Object.entries(chatState.characters || {})) assignNewEggCare(chatState, name, character?.profile);
  if (result.applied) { reconcileEggCare(chatState); reconcilePouchCare(chatState); }
  if (result.applied && !timed) refreshChangedShields(chatState, shieldsBefore, call?.name === 'bsUpdateCharacterStatus' && args?.options?.envHeat !== undefined ? [String(args.female || args.male || '').trim()] : []);
  for (const [name, character] of Object.entries(chatState.characters || {})) {
    const oldStage = oldStages[name];
    const stage = character.profile?.base?.stage;
    if (result.applied && stage === '月经期' && oldStage !== stage && call.name !== 'bsPassedTime') refreshCognition(character.profile);
    if (result.applied && call.name !== 'bsPassedTime') syncPsychologyLifecycle(character.profile, oldStage); if (result.applied && !['bsPassedTime', 'bsExcreteMetabolism', 'bsAdjustMetabolism'].includes(call.name) && (oldStage !== stage || oldIntact[name] !== hasIntactPresentingSac(character.profile))) refreshAdvisoryNotify(character.profile, name);
    if (result.applied && call.name !== 'bsPassedTime') clearResolvedObstructionNotice(character.profile);
    if (result.applied) clearStaleRejectionCrisis(character.profile);
    if (result.applied) syncBeliefFathers(character.profile);
    if (result.applied && call.name !== 'bsPassedTime') {
      revokePoorCareBoon(character.profile);
      noteExpiredSpeedStates(character.profile, name, wombClockMinutes);
    }
  }
  if (guarded && result.applied) {
    const profile = chatState.characters[args.female].profile;
    profile.reproductiveOperations = [...(profile.reproductiveOperations || []), { source: call.sourceId, action: args.action || args.operation || call.name, result }].slice(-512);
  }
  if (call?.name === 'bsReproductiveExam' || (call?.name === 'bsRecordExperience' && String(args?.action || '') !== 'transform')) return result;
  syncAllNutritionBurst(chatState);
  for (const character of Object.values(chatState?.characters || {})) {
    const pregnant = character?.profile?.pregnant;
    if (!pregnant || typeof pregnant !== 'object') continue;
    reconcilePregnancyAfterTool(character.profile, chatState.reproductiveSettings);
  }
  return result;
}

// 工具调用及快进的日间边界共用相同的器官与空间整理顺序。
function reconcilePregnancyAfterTool(profile, settings) {
  const pregnant = profile.pregnant;
  ensureNaturalNoticeSample(profile, settings);
  releaseRupturedNestedFetuses(pregnant);
  reconcileNourishment(profile);
  // 只补识别码；液量缺值留给读取时估、推进时结算落实（被挡下的工具不留痕）
  ensurePregnancyKey(pregnant);
  reconcilePresentingReference(pregnant);
  reconcileFetalDescent(profile);
  ensureBackSideMetadata(pregnant);
}

function dispatchToolCall(chatState, call, diaryEnabled) {
  const name = String(call?.name || '').trim();
  const args = resolvePersonNameArgs(normalizeToolCallArguments(call?.arguments));
  if (!name) return { applied: false, message: 'Empty tool call name.' };
  if (WOMB_FROZEN_BLOCKED_TOOLS.has(name)) {
    const target = String(args?.female || '').trim();
    const host = getWombReturnHost(chatState.characters?.[target]);
    if (host) {
      return {
        applied: false,
        message: `${name} skipped for ${target}: 她正在 ${host} 体内作为胎儿，生理状态已冻结。`,
      };
    }
  }
  if (name === 'bsPassedTime') return applyPassedTime(chatState, args, diaryEnabled);
  if (name === 'bsWriteDiary') return applyWriteDiary(chatState, args);
  if (name === 'bsUpdateCharacterStatus') return applyCharacterStatus(chatState, args);
  if (name === 'bsAddWardrobeItem') return applyAddWardrobeItem(chatState, args);
  if (name === 'bsRemoveWardrobeItem') return applyRemoveWardrobeItem(chatState, args);
  if (name === 'bsChangeOutfit') return applyChangeOutfit(chatState, args);
  if (name === 'bsSetDescription') return applyDescription(chatState, args);
  if (name === 'bsSetCharacterPresence') return applySetCharacterPresence(chatState, args);
  if (name === 'bsPhysiology') return applyPhysiologyTool(chatState, args);
  if (name === 'bsReproductiveExam') return recordReproductiveExam(chatState, args);
  if (name === 'bsIncubateEgg') return applyIncubateEgg(chatState, args);
  if (name === 'bsTransferEgg') return applyTransferEgg(chatState, args);
  if (name === 'bsGrowBody') return applyGrowBody(chatState, args, call.sourceId || '');
  // 衍生转化（1.5.0）走 bsRecordExperience 的 action=transform，套用在这里（会动到孕期与时间推进）
  if (name === 'bsRecordExperience' && String(args?.action || '') === 'transform') return applyDerivedTransform(chatState, args);
  if (name === 'bsRecordExperience' && String(args?.action || '') === 'prolapse') return applyProlapseExperience(chatState, args);
  if (name === 'bsRecordExperience' && String(args?.action || '') === 'physiology') return applyPhysiologyState(chatState, args);
  if (name === 'bsRecordExperience' && String(args?.action || '') === 'companion') return applyCompanionBond(chatState, args);
  if (name === 'bsRecordExperience' && Object.hasOwn(args || {}, 'subject') && args.subject !== null) {
    if (String(args.action || '') !== 'cognition') return { applied: false, message: 'bsRecordExperience skipped: subject 只给 cognition。' };
    if (String(args.subject).trim() !== String(args.female || '').trim()) return recordPregnancyView(chatState, args, call.sourceId || '', { resolveFetus: resolveVisibleFetus });
    return recordExperience(chatState, Object.fromEntries(Object.entries(args).filter(([key]) => key !== 'subject')), call.sourceId || '', { resolveFetus: resolveVisibleFetus, shiftPsychology: shiftCognitionPsychology });
  }
  if (name === 'bsRecordExperience') return recordExperience(chatState, args, call.sourceId || '', { resolveFetus: resolveVisibleFetus, shiftPsychology: shiftCognitionPsychology });
  if (name === 'bsRegisterSkillDefinition') return applyRegisterSkillDefinition(chatState, args);
  if (name === 'bsTrainSkill') return applyTrainSkill(chatState, args);
  if (name === 'bsAddSperm') {
    const result = applyAddSperm(chatState, args);
    if (result.applied) recordSexPartners(chatState, args);
    return result;
  }
  if (name === 'bsDrainSperm') return applyDrainSperm(chatState, args);
  if (name === 'bsSetMenstrualPhases') return applySetMenstrualPhases(chatState, args);
  if (name === 'bsReproductiveIntervention') return applyReproductiveIntervention(chatState, args);
  if (name === 'bsAdjustMetabolism') return applyAdjustMetabolism(chatState, args);
  // 1.5.3 以前的旧名：照旧当成数值排解
  if (name === 'bsExcreteMetabolism') return applyExcreteMetabolism(chatState, args);
  if (name === 'bsAbortion') return applyAbortion(chatState, args);
  if (name === 'bsExtendPregnancy') return applyExtendPregnancy(chatState, args);
  if (name === 'bsImplantEmbryo') return applyImplantEmbryo(chatState, args);
  if (name === 'bsWombReturn') return applyWombReturn(chatState, args);
  if (name === 'bsChildbirth') return applyChildbirth(chatState, args);
  if (name === 'bsFetalEvent') return applyFetalEvent(chatState, args, call.sourceId || '');
  if (name === 'bsReproductiveCare') return applyReproductiveCare(chatState, args);
  if (name === 'bsAssistFetalPosition') return applyAssistFetalPosition(chatState, args);
  if (name === 'bsDebugInjectPregnancy') return applyDebugInjectPregnancy(chatState, args);
  if (name === 'bsDebugClearContainers') return applyDebugClearContainers(chatState, args);
  if (name === 'bsDebugSetGestationModifier') return applyDebugSetGestationModifier(chatState, args);
  if (name === 'bsDebugFetalActivity') return applyDebugFetalActivity(chatState, args);
  if (name === 'bsDebugSetProdromal') return applyDebugSetProdromal(chatState, args);
  if (name === 'bsDebugSetGestationFluid') return applyDebugSetGestationFluid(chatState, args);
  if (name === 'bsDebugSetAfterbirth') return applyDebugSetAfterbirth(chatState, args);
  if (name === 'bsDebugSetFetalPosition') return applyDebugSetFetalPosition(chatState, args);
  return { applied: false, message: `Unsupported tool: ${name}` };
}

const WARDROBE_SYSTEM_TOOLS = new Set(['bsAddWardrobeItem', 'bsRemoveWardrobeItem', 'bsChangeOutfit']);
const SKILL_SYSTEM_TOOLS = new Set(['bsRegisterSkillDefinition', 'bsTrainSkill']);
/** 整支由特殊妊娠工具开关管的（其余开关只管 bsPhysiology、bsReproductiveIntervention 的一部分） */
const SPECIAL_SWITCH_TOOLS = new Set([SPECIAL_TOOLS.implantEmbryo, SPECIAL_TOOLS.wombReturn, SPECIAL_TOOLS.extendPregnancy]);

/** 系统页关掉的扩充系统：工具本来就不会送给模型，模型若凭空呼叫也不执行 */
function getDisabledSystemToolMessage(settings, name, args = null) {
  // 只看开关，不看这一轮的工具清单：同一轮跨期后才用得到的工具照常执行。已在延产、胎归中的由系统照常到期
  if (SPECIAL_SWITCH_TOOLS.has(name) && getDisabledSpecialToolNames(settings).includes(name)) return `${name} skipped: 已在特殊妊娠工具里关闭。`;
  const physiology = getPhysiologyAction(name, args);
  if (['derived', 'body', 'fetus'].includes(physiology)) {
    const isBody = physiology !== 'derived';
    const tools = normalizeSpecialTools(settings?.specialTools);
    if (isBody && tools.transformBody === false) return `${name} skipped: 身体转化已在特殊妊娠工具里关闭。`;
    if (!isBody && tools.transformDerivedType === false) return `${name} skipped: 衍生转化已在特殊妊娠工具里关闭。`;
  }
  if (name === 'bsRecordExperience' && String(args?.action || '') === 'companion' && settings?.couvadeEnabled === false) return 'bsRecordExperience companion skipped: 伴孕反应已在系统页关闭。';
  // 停药不算吃药：开关、写实世界都不挡
  if (name === 'bsReproductiveIntervention' && args?.stop !== true) {
    const tools = normalizeSpecialTools(settings?.specialTools);
    const drug = args?.drug ? findDrug(getActiveDrugCatalog(), args.drug) : null;
    const effects = drug ? drug.effects.map((entry) => entry.effect) : [normalizeEffectKey(args?.effect)].filter(Boolean);
    if (tools.reproductiveDrugs === false && effects.some((effect) => !['phase', 'emergency'].includes(effect))) return 'bsReproductiveIntervention skipped: 生殖药物已在特殊妊娠工具里关闭（只剩切换阶段与事后避孕）。';
    if (settings?.realisticWorld === true && effects.some((effect) => !REPRO_EFFECTS[effect]?.realistic)) return 'bsReproductiveIntervention skipped: 写实世界没有这种效果。';
  }
  if (WARDROBE_SYSTEM_TOOLS.has(name) && !isWardrobeSystemEnabled(settings)) return `${name} skipped: 着衣系统已在系统页关闭。`;
  if (SKILL_SYSTEM_TOOLS.has(name) && !isSkillSystemEnabled(settings)) return `${name} skipped: 技能系统已在系统页关闭。`;
  if (name === 'bsPassedTime' && settings?.timeFlowEnabled === false) return 'bsPassedTime skipped: 时间推进已在追踪页冻结。';
  return '';
}

/**
 * 1.7.5 的 checkup 分不出是检查还是治疗：模型的新回复一律不收，免得纯检查也加健康，也不从内容去猜。
 * 存档里的 checkup 照读（fetal_health.js 仍用它存 treatment）；补写镜头外事件（routineId）不看 kind，不受影响。
 */
function getRetiredCallMessage(name, args) {
  if (name !== 'bsFetalEvent' || String(args?.kind || '').trim() !== 'checkup' || String(args?.routineId ?? '').trim()) return '';
  return 'bsFetalEvent skipped: kind checkup 已停用。纯检查用 bsReproductiveExam，实际治疗用 kind=treatment。';
}

/**
 * 模型给的 fetusIndex 对应它收到 payload 时的可见列表；同一批里前面的工具（例如 bsPassedTime 的胎动换位、
 * 减胎）会改变阵列顺序。先记下这批开始时各角色可见胎儿的 embryoId 顺序，执行每个工具前换成当下的下标；
 * 那一胎已不在（出生、被移除）时给 -1，让工具照常以无效下标拒绝。
 */
function captureVisibleFetusOrder(chatState) {
  const order = {};
  for (const [name, character] of Object.entries(chatState?.characters || {})) {
    const fetuses = Array.isArray(character?.profile?.pregnant?.fetuses) ? character.profile.pregnant.fetuses : [];
    order[name] = fetuses.filter(isFetusKnownToCharacter).map((fetus) => fetus?.embryoId);
  }
  return order;
}

function remapBatchFetusIndex(chatState, batchOrder, call) {
  const args = call?.arguments;
  if (!args || call.name === 'bsDebugSetFetalPosition') return;
  const female = String(args.female || '').trim();
  const fetuses = chatState?.characters?.[female]?.profile?.pregnant?.fetuses;
  const visible = (Array.isArray(fetuses) ? fetuses : []).filter(isFetusKnownToCharacter);
  for (const key of ['fetusIndex', 'otherFetusIndex', 'hostFetusIndex']) {
    if (!Number.isInteger(args[key])) continue;
    const embryoId = batchOrder[female]?.[args[key]];
    if (embryoId === undefined || embryoId === null) continue;
    args[key] = visible.findIndex((fetus) => fetus?.embryoId === embryoId);
  }
  // 主观胎儿关联到的序号也是模型看到的那份；对别人的看法照对象的胎儿对
  const beliefFetuses = args.belief?.fetuses;
  if (!Array.isArray(beliefFetuses)) return;
  const owner = String(args.subject || '').trim() || female;
  const ownerVisible = (chatState?.characters?.[owner]?.profile?.pregnant?.fetuses || []).filter(isFetusKnownToCharacter);
  args.belief = { ...args.belief, fetuses: beliefFetuses.map((item) => {
    const embryoId = Number.isInteger(item?.fetusIndex) ? batchOrder[owner]?.[item.fetusIndex] : null;
    return embryoId === undefined || embryoId === null ? item : { ...item, fetusIndex: ownerVisible.findIndex((fetus) => fetus?.embryoId === embryoId) };
  }) };
}

/**
 * 同一轮追踪的事件提醒（notify.firstly／secondly）只有一格：推进时间会整个重设，
 * 其他工具也直接覆写，先发生的事（例如一胎被吸收）就被后面的宫压提醒盖掉，旁白看不到。
 * 这里记下每次调用前后的分句：被「换成别的内容」或被推进时间洗掉的，留到这一轮结束时补回前面；
 * 只删不加的（例如难产解除时拿掉阻塞提醒）是刻意清掉，不补。advisory（thirdly）每轮重算，不管。
 * 本轮开始前就在的旧提醒不补，免得上一轮的事一直留着。
 */
const NOTIFY_RUN_SLOTS = ['firstly', 'secondly'];

function splitNotify(text) {
  return String(text || '').split('；').map((part) => part.trim()).filter(Boolean);
}

function readNotifyParts(chatState) {
  const parts = {};
  for (const [name, character] of Object.entries(chatState?.characters || {})) {
    parts[name] = Object.fromEntries(NOTIFY_RUN_SLOTS.map((slot) => [slot, splitNotify(character?.profile?.notify?.[slot])]));
  }
  return parts;
}

function trackNotifyLoss(baseline, previous, current, lost, resets) {
  for (const [name, slots] of Object.entries(current)) {
    for (const slot of NOTIFY_RUN_SLOTS) {
      const before = previous[name]?.[slot] || [];
      const after = slots[slot];
      const vanished = before.filter((part) => !after.includes(part));
      const added = after.some((part) => !before.includes(part));
      if (vanished.length === 0 || (!added && !resets)) continue;
      const keep = (lost[name] ||= { firstly: [], secondly: [] })[slot];
      for (const part of vanished) {
        if (!(baseline[name]?.[slot] || []).includes(part) && !keep.includes(part)) keep.push(part);
      }
    }
  }
}

function restoreLostNotify(chatState, lost) {
  for (const [name, slots] of Object.entries(lost)) {
    const profile = chatState.characters?.[name]?.profile;
    if (!profile) continue;
    const notify = profile.notify || {};
    for (const slot of NOTIFY_RUN_SLOTS) {
      const current = splitNotify(notify[slot]);
      const restored = slots[slot].filter((part) => !current.includes(part));
      if (restored.length > 0) notify[slot] = [...restored, ...current].join('；');
    }
    profile.notify = notify;
  }
}

export function applyToolCallsResult(ctx, result, sourceId = '') {
  const settings = syncCardSettings(ctx, getSettings(ctx));
  const chatState = getChatState(ctx, settings);
  const diaryEnabled = isDiarySystemEnabled(settings);
  const toolCalls = Array.isArray(result?.tool_calls) ? result.tool_calls : [];
  const logs = [];
  chatState.reproductiveSettings = normalizeReproductiveSettings(settings.reproductiveSettings);
  // 生殖器细节（1.6.0，系统页开关）：工具照它决定记不记肛交、双穴与剑锁住
  chatState.genitalDetail = settings.genitalDetail === true;
  const batchFetusOrder = captureVisibleFetusOrder(chatState);
  // 叙事导演（1.6.2）：描写密度决定镜头外自理与提醒；镜头外胎儿事件这一轮之前就待补写的，结束时才算一轮没补
  chatState.narrativeDensity = normalizeNarrativeDensity(settings.narrativeDensity);
  const pendingBefore = collectPendingRoutineIds(chatState);
  markStoryHoldsStale(chatState);
  // 1.7.5：本轮产后组织排出以工具批次为界
  resetAfterbirthRounds(chatState);
  let timePassed = false;
  const notifyBaseline = readNotifyParts(chatState);
  let notifyPrevious = notifyBaseline;
  const notifyLost = {};
  for (const [callIndex, call] of toolCalls.entries()) {
    const normalizedCall = {
      name: String(call?.name || '').trim(),
      // 复制一份再换序号：回包物件可能被重用，不能改写
      arguments: cloneValue(resolvePersonNameArgs(normalizeToolCallArguments(call?.arguments))),
      sourceId: sourceId ? `${sourceId}:${callIndex}` : String(call?.id || ''),
    };
    remapBatchFetusIndex(chatState, batchFetusOrder, normalizedCall);
    const disabledMessage = getDisabledSystemToolMessage(settings, normalizedCall.name, normalizedCall.arguments)
      || getRetiredCallMessage(normalizedCall.name, normalizedCall.arguments);
    const appliedResult = disabledMessage
      ? { applied: false, message: disabledMessage }
      : applyToolCall(chatState, normalizedCall, { diaryEnabled });
    if (appliedResult?.notify?.text) globalThis.toastr?.info?.(appliedResult.notify.text, '[BS BioTracker]');
    if (normalizedCall.name === 'bsPassedTime' && appliedResult?.applied) timePassed = true;
    const notifyCurrent = readNotifyParts(chatState);
    trackNotifyLoss(notifyBaseline, notifyPrevious, notifyCurrent, notifyLost, normalizedCall.name === 'bsPassedTime');
    notifyPrevious = notifyCurrent;
    logs.push({
      ...appliedResult,
      name: normalizedCall.name,
      arguments: cloneValue(normalizedCall.arguments),
    });
  }
  restoreLostNotify(chatState, notifyLost);
  settleConditionDiapause(chatState);
  ageRoutineFetalEvents(chatState, pendingBefore);
  expireStaleStoryHolds(chatState, timePassed);
  // 这一轮有人转化、长出或失去阴茎：先清掉旧身份的症状风味，导演才会照新身份重新提
  syncSymptomFlavorIdentity(chatState);
  updateNarrativeCues(chatState, getHostChat(ctx).length);
  if (result?.scene_summary !== undefined) chatState.sceneSummary = String(result.scene_summary || '');
  chatState.lastRawResult = summarizeRawResult(result);
  chatState.lastOperationLogs = summarizeOperationLogs(logs);
  saveSettings(ctx);
  return { chatState, logs };
}

/** 破水、娩出、引产等直接改变阶段或胎膜的工具：重建提醒，否则旁白会同时看到「破水了」与「尚未破水」；跨日的日记提醒照旧保留 */
function hasIntactPresentingSac(profile) {
  // 1.7.5 第四阶段：任一胎囊破了都要重建（不只先露），回传各囊完整与否的签名
  const pregnant = profile?.pregnant || {};
  const sacs = getAmnionSacs(pregnant).map((sac) => (getSacDurability(sac) > 0 ? '1' : '0')).join('');
  return `${clampNumber(getPresentingAmnionDurability(pregnant), -100, 100, 0) > 0}|${sacs}`;
}

/** 助产、离场或手术解开阻塞后，不留下「难产警示／产程持续受阻」给下一轮叙事 */
function clearResolvedObstructionNotice(profile) {
  const notify = profile?.notify;
  if (getLaborObstruction(profile)) return;
  if (profile?.base) delete profile.base.obstructionCued;
  if (!notify) return;
  const strip = (text, marker) => String(text || '').split('；').filter((part) => !part.includes(marker)).join('；');
  if (String(notify.firstly || '').includes('发生难产警示')) notify.firstly = strip(notify.firstly, '发生难产警示');
  if (String(notify.secondly || '').includes('产程持续受阻')) notify.secondly = strip(notify.secondly, '产程持续受阻');
}

function refreshAdvisoryNotify(profile, female) {
  if (!profile) return;
  const text = String(profile.notify?.thirdly || '');
  const kept = text.includes('已跨入新的一天') ? text.slice(text.indexOf('已跨入新的一天')) : '';
  updateAdvisoryNotify(profile, female);
  if (kept) appendNotifyReminder(profile.notify, kept);
}

// ── 多胎胎间：转向牵制与互动（v1.1.1）─────────────────────
// 不存新资料：牵制只看当下的左右顺序、胎重与胎量；互动只改角度或左右顺序，
// 与母胎互动共用每小时一次的冷却。

/** 一次转向超过这个角度才会碰到旁边的胎儿 */
const CROWDED_ROTATION_THRESHOLD = 30;
/** 被带动的邻胎跟着转的比例；同一胎囊贴得更紧 */
const CROWDED_DRAG_SHARE = 0.3;
const CROWDED_DRAG_SHARE_SAME_SAC = 0.5;

/** 子宫有多挤：胎量 0.5 以下不挤，3 以上全满（足月三胎） */
function getUterineCrowding(profile) {
  return clampNumber((getFetalBulk(profile) - 0.5) / 2.5, 0, 1, 0);
}

/** 左右相邻、实际占空间的胎儿（待着床与包在宿主体内的不占位置） */
function getSpatialNeighbors(fetuses, fetus) {
  // 1.7.2：三维相邻（同排七格相邻、相邻排同一格），不再看阵列左右
  const view = readWombSlots(fetuses);
  const self = view.of(fetus);
  if (!self) return [];
  return getWombNeighbors(view.occupants, self).map(view.back);
}

function signedAngleDelta(from, to) {
  return ((wrapAngle(to) - wrapAngle(from) + 540) % 360) - 180;
}

/**
 * 多胎中一胎从 from 转到 to：先逐一判定邻胎会不会挡住，挡住就整次不转、什么都不改；
 * 没挡住时邻胎可能被带着转一点。回传 { blocked, message, note }
 */
function rotateAmongNeighbors(profile, fetuses, fetus, from, to) {
  const delta = signedAngleDelta(from, to);
  if (Math.abs(delta) <= CROWDED_ROTATION_THRESHOLD) return { blocked: false, note: '' };
  const neighbors = getSpatialNeighbors(fetuses, fetus);
  if (neighbors.length === 0) return { blocked: false, note: '' };
  const crowding = getUterineCrowding(profile);
  const ownWeight = clampNumber(fetus?.weight, 0.33, 3.0, 1.0);
  const visible = fetuses.filter(isFetusKnownToCharacter);
  const name = (other) => (visible.includes(other) ? `第${visible.indexOf(other) + 1}胎` : '旁边的胎儿');
  for (const other of neighbors) {
    const otherWeight = clampNumber(other?.weight, 0.33, 3.0, 1.0);
    if (Math.random() < crowding * (otherWeight / (otherWeight + ownWeight))) {
      return { blocked: true, message: `rotation blocked: the uterus is crowded and ${name(other)}挡住了转身的空间; try a smaller turn or wait until there is more room.` };
    }
  }
  const dragged = [];
  for (const other of neighbors) {
    if (!isFetusKnownToCharacter(other) || !canMoveFreely(other, fetuses)) continue;
    if (Math.random() >= crowding * 0.5) continue;
    const group = getSharedSacGroup(fetus);
    const share = group > 0 && group === getSharedSacGroup(other) ? CROWDED_DRAG_SHARE_SAME_SAC : CROWDED_DRAG_SHARE;
    other.tendencyAngle = wrapAngle(clampNumber(other.tendencyAngle, 0, 360, 0) + Math.round(delta * share));
    dragged.push(name(other));
  }
  return { blocked: false, note: dragged.length > 0 ? `，${dragged.join('、')}也被带着转了一点` : '' };
}

/** 自然胎动转得太大时套用牵制：被挡住就退回原角度 */
function settleNaturalCrowding(profile, fetuses, fetus, before) {
  if (fetuses.length < 2) return;
  const result = rotateAmongNeighbors(profile, fetuses, fetus, before, fetus.tendencyAngle);
  if (result.blocked) fetus.tendencyAngle = before;
}

/**
 * bsAssistFetalPosition action=sibling：腹中两胎互动。fetusIndex 动手、otherFetusIndex 被动（省略时从其余的胎里随机取一胎），
 * 两个都省略时随机一对。踢让对方小幅偏转、推挤可能左右换位（只有挨着的两胎会换）、依偎不改位置；不碰亲和与健康。
 * 只限角色已知、已着床的胎儿，不必相邻；孕中孕还包在宿主体内的内胎只碰得到自己的宿主（不改胎位）。每个故事小时最多成功一次。
 */
const SIBLING_INTERACTIONS = Object.freeze(['kick', 'shove', 'cuddle']);

// ── 手足抢食与胎儿记忆（1.7.1，SIBLING_RIVALRY_PLAN）──────────────
// 数值有底线：份额有下限与上限、挤压会自己松开、敲器官有冷却与自停；记仇、结盟这些不写成规则，交给胎儿记忆。
// 进产兆前驱与产程后停止抢食与敲器官（记忆照记）
const SIBLING_SHARE_STEP = 0.02;
const SIBLING_SHARE_MAX = 0.7;
const COMPRESSION_MIN_HOURS = 24;
const COMPRESSION_MAX_HOURS = 48;
// 两池：对人（手足的 embryoId、熟悉的角色名）3 格，自身与宫内环境（'self'、'womb'）2 格；多胎打架洗不掉自己的经验
const FETAL_MEMORY_POOLS = Object.freeze({ people: 3, self: 2 });
const FETAL_MEMORY_SELF_WHO = new Set(['self', 'womb']);
const FETAL_MEMORY_FADE_DAYS = 7;
// 孕早期只记极端的宫内冲击；听得到外面的声音要到 20 周
// 认得外面的人要到孕期过半（有效孕龄已照种族换算）；靠什么认（声音、气味、魔力、体温、震动）不进资料，交给 1.7.2 照种族与胚型演
const FETAL_MEMORY_EARLY_KINDS = new Set(['deprived', 'stressed']);
const FETAL_MEMORY_SENSING_DAYS = 140;
const KNOCK_COOLDOWN_MIN_HOURS = 6;
const KNOCK_COOLDOWN_MAX_HOURS = 12;
const KNOCK_MIN_INTEGRITY = 0.4;
const KNOCK_INTEGRITY_COST = 0.02;
const KNOCK_HEALTH = 1.5;
const KNOCK_HUNGER = 6;
// 卵胎生敲卵黄：吃得快，存量见底就敲不出东西；卵生系敲蛋壳只伤不补
const KNOCK_YOLK_RESERVE_COST = 0.03;
const KNOCK_MIN_YOLK_RESERVE = 0.1;

const isRivalryStage = (stage) => PREGNANCY_STAGES.includes(stage);

const memoryPoolOf = (item) => (FETAL_MEMORY_SELF_WHO.has(item.who) ? 'self' : 'people');

// 胎儿记忆的白话（注册孩子角色时给模型参考）：{对象} 换成手足的称呼或角色名
const FETAL_MEMORY_TEXT = Object.freeze({
  kicked: '踢过{对象}', kickedBy: '被{对象}踢过', shoved: '推挤过{对象}', shovedBy: '被{对象}推挤过',
  pressing: '压住过{对象}的供养', pressedBy: '被{对象}压住过供养', cuddled: '和{对象}依偎过',
  knockedOrgan: '敲过自己的供养器官讨吃的', flipped: '在里面大幅翻过身',
  deprived: '挨过饿（母体供养不上）', stressed: '受过伤、虚弱过', tenseWomb: '感受过母体的紧绷', cramped: '被挤得很紧',
  familiar: '认得{对象}的存在',
  // 1.7.2 手足宫斗与卵胎生
  sharedFood: '把吃的让给过{对象}', fedBy: '饿的时候{对象}让过吃的给自己', stoleFood: '抢过{对象}的吃的', robbedBy: '吃的被{对象}抢过',
  protected: '护过{对象}、帮它推开压着的手足', protectedBy: '被压着时{对象}护过自己', refusedBy: '向{对象}讨吃的被拒绝过',
  sharedShell: '和{对象}在同一个卵膜里长大', savedBy: '快撑不住的时候被{对象}救过', knockedWall: '敲过宫壁讨奶',
});

/**
 * 孩子纪录里的胎儿记忆写成白话：只在注册孩子角色时给，平常不送提示词。
 * 手足姓名只取同次妊娠可唯一确认的孩子。
 */
export function describeFetalMemories(children, childIndex) {
  const child = Array.isArray(children) ? children[childIndex] : null;
  const memories = (Array.isArray(child?.fetalMemories) ? child.fetalMemories : [])
    .filter((item) => item && typeof item === 'object' && Object.hasOwn(FETAL_MEMORY_TEXT, item.kind) && item.who !== 'mother');
  const siblingName = (embryoId) => {
    const name = String(uniqueBirthSibling(children, child, embryoId)?.name || '').trim();
    return name ? `同胎的${name}` : '同胎手足';
  };
  return memories
    .sort((a, b) => (Number(b.count) || 0) - (Number(a.count) || 0))
    .map((item) => {
      const target = typeof item.who === 'number' ? siblingName(item.who) : String(item.who);
      const count = Math.max(1, Math.floor(Number(item.count) || 1));
      return `${FETAL_MEMORY_TEXT[item.kind].replace('{对象}', target)}${count > 1 ? `（约 ${count} 天）` : ''}`;
    });
}

/**
 * 追踪模型参考的胎儿记忆（1.7.2）：照强度挑最多五条白话，手足写成角色已知的「第 N 胎」，
 * 角色不知道或已离场的写「同胎手足」；不外露内部编号与次数
 */
export function describeFetusMemoriesForTracker(fetus, labelOf = () => '') {
  const memories = (Array.isArray(fetus?.memories) ? fetus.memories : [])
    .filter((item) => item && Object.hasOwn(FETAL_MEMORY_TEXT, item.kind) && item.who !== 'mother');
  const latest = memories.reduce((max, item) => Math.max(max, Number(item.lastAt) || 0), 0);
  const score = (item) => (Number(item.count) || 1) / (1 + Math.max(0, latest - (Number(item.lastAt) || 0)) / (FETAL_MEMORY_FADE_DAYS * 1440));
  return memories.sort((a, b) => score(b) - score(a)).slice(0, 5).map((item) => {
    const target = typeof item.who === 'number' ? (labelOf(item.who) || '同胎手足') : String(item.who);
    return FETAL_MEMORY_TEXT[item.kind].replace('{对象}', target);
  });
}

/** 追踪页的相残危机提示：只说腹中躁动，不露身分、数量 */
export function describeBroodCrisis(pregnant) {
  return pregnant?.uterineMilk?.crisis ? '腹中有幼体饿到见底、和旁边的手足挤成一团躁动不安；若一直吃不上东西，可能发生同胎相残（action=devour），先给母亲介入的机会' : '';
}

/**
 * 孕期纪录用的胎内经历：照出生时的记忆强度（次数 × 新近）挑两三条，手足一律写「同胎手足」（名字留到注册时才解析），
 * 母亲的亲近不进来；按孩子视角，不推测性格
 */
function describeLivedMemories(fetus) {
  const memories = (Array.isArray(fetus?.memories) ? fetus.memories : [])
    .filter((item) => item && Object.hasOwn(FETAL_MEMORY_TEXT, item.kind) && item.who !== 'mother');
  const latest = memories.reduce((max, item) => Math.max(max, Number(item.lastAt) || 0), 0);
  const score = (item) => (Number(item.count) || 1) / (1 + Math.max(0, latest - (Number(item.lastAt) || 0)) / (FETAL_MEMORY_FADE_DAYS * 1440));
  return memories.sort((a, b) => score(b) - score(a)).slice(0, 3)
    .map((item) => FETAL_MEMORY_TEXT[item.kind].replace('{对象}', typeof item.who === 'number' ? '同胎手足' : String(item.who)));
}

/** 这时候记得住这种事吗：未着床不记；孕早期只记缺养与受损；认得外面的人要满 20 周 */
function canFormFetalMemory(profile, fetus, kind) {
  if (!fetus || fetus.pendingImplantation) return false;
  if (isFirstTrimesterStage(String(profile?.base?.stage || '')) && !FETAL_MEMORY_EARLY_KINDS.has(kind)) return false;
  if (kind === 'familiar' && getFetusEffectiveAge(profile?.pregnant, fetus) < FETAL_MEMORY_SENSING_DAYS) return false;
  return true;
}

/**
 * 胎儿记忆：胎儿自己在里面经历的事，不抄事件堆（那些走孕期 log）。
 * 每格 { who, kind, count, lastAt }；who 是手足 embryoId、角色名、'self'（自己做的）或 'womb'（宫内环境）。
 * 同对象同种每个故事日最多 +1，count 就是「有印象的天数」；各池满了照「次数 × 新近」淘汰最淡的。
 * 系统自动写，不送提示词（出生后孩子纪录里也拿掉），注册孩子角色时才以白话给模型参考
 */
function recordFetalMemory(profile, fetus, who, kind, at) {
  if (who === null || who === undefined || !canFormFetalMemory(profile, fetus, kind)) return false;
  // 1.7.1 早期版本记过母亲的亲近与疏离，那些归事件堆，顺手清掉
  const memories = (Array.isArray(fetus.memories) ? fetus.memories : []).filter((item) => item && typeof item === 'object' && item.who !== 'mother');
  const found = memories.find((item) => item.who === who && item.kind === kind);
  let counted = true;
  if (found) {
    const sameDay = Math.floor((Number(found.lastAt) || 0) / 1440) === Math.floor(at / 1440);
    if (sameDay) counted = false;
    else found.count = Math.max(0, Math.floor(Number(found.count) || 0)) + 1;
    found.lastAt = Math.max(Number(found.lastAt) || 0, at);
  } else memories.push({ who, kind, count: 1, lastAt: at });
  const score = (item) => item.count / (1 + Math.max(0, at - (Number(item.lastAt) || 0)) / (FETAL_MEMORY_FADE_DAYS * 1440));
  const pool = memoryPoolOf({ who });
  for (;;) {
    const members = memories.filter((item) => memoryPoolOf(item) === pool);
    if (members.length <= FETAL_MEMORY_POOLS[pool]) break;
    const faintest = members.reduce((low, item) => (score(item) < score(low) ? item : low));
    memories.splice(memories.indexOf(faintest), 1);
  }
  fetus.memories = memories;
  return counted;
}

/**
 * 共用器官上挪份额（零和）：赢的那胎 +0.02，其余照比例让出；一胎最多 0.7、照下限保底。
 * 越接近上限越难得手（机率＝离上限还差多少 ÷ 平均份额离上限多少）。回传有没有挪到
 */
function shiftSupplyShare(organ, fetuses, winner, step = SIBLING_SHARE_STEP) {
  const members = fetuses.filter((fetus) => organ.embryoIds.includes(Number(fetus.embryoId)));
  if (members.length < 2 || !members.includes(winner)) return false;
  const shares = members.map((fetus) => getSupplyShare(fetus, organ));
  const total = shares.reduce((sum, value) => sum + value, 0) || 1;
  const normalized = shares.map((value) => value / total);
  const index = members.indexOf(winner);
  const fair = 1 / members.length;
  const room = SIBLING_SHARE_MAX - normalized[index];
  if (room <= 1e-9 || Math.random() >= Math.min(1, room / Math.max(1e-9, SIBLING_SHARE_MAX - fair))) return false;
  const gain = Math.min(step, room);
  const othersTotal = 1 - normalized[index];
  const shifted = normalized.map((value, i) => (i === index ? value + gain : value - gain * (othersTotal > 0 ? value / othersTotal : 0)));
  const floored = applyShareFloor(shifted, getSupplyShareFloor(members.length));
  members.forEach((fetus, i) => { fetus.supplyShare = Math.round(floored[i] * 1000) / 1000; });
  return Math.abs(floored[index] - normalized[index]) > 1e-9;
}

/** 依偎：共用器官上两胎的份额往两者平均拉近一步 */
function evenSupplyShare(organ, fetuses, a, b) {
  const members = fetuses.filter((fetus) => organ.embryoIds.includes(Number(fetus.embryoId)));
  if (!members.includes(a) || !members.includes(b)) return;
  const [shareA, shareB] = [getSupplyShare(a, organ), getSupplyShare(b, organ)];
  const move = Math.min(SIBLING_SHARE_STEP, Math.abs(shareA - shareB) / 2);
  if (move <= 0) return;
  const [high, low] = shareA > shareB ? [a, b] : [b, a];
  high.supplyShare = Math.round((getSupplyShare(high, organ) - move) * 1000) / 1000;
  low.supplyShare = Math.round((getSupplyShare(low, organ) + move) * 1000) / 1000;
}

function releaseCompression(organ) {
  if (!organ) return;
  delete organ.compressedBy;
  delete organ.compressedUntil;
}

/**
 * 挤压自己松开：到期、进了产兆前驱与产程，或压人的那胎已经不挨着这块器官的主人
 * （换了位置、入了盆、不在了）。时间推进与手足互动之后都会检查
 */
function releaseExpiredCompressions(profile, nowMinutes) {
  const stage = String(profile?.base?.stage || '');
  const fetuses = Array.isArray(profile?.pregnant?.fetuses) ? profile.pregnant.fetuses : [];
  for (const organ of getNutrients(profile?.pregnant)) {
    if (!organ?.compressedBy) continue;
    const expired = Number.isFinite(Number(organ.compressedUntil)) && nowMinutes >= Number(organ.compressedUntil);
    const presser = fetuses.find((fetus) => Number(fetus?.embryoId) === Number(organ.compressedBy));
    const neighbors = presser ? getSpatialNeighbors(fetuses, presser) : [];
    const apart = !presser || !canMoveFreely(presser, fetuses)
      || !neighbors.some((fetus) => organ.embryoIds.includes(Number(fetus?.embryoId)));
    if (!isRivalryStage(stage) || expired || apart) releaseCompression(organ);
  }
}

/** 母亲睡了一觉、翻过身：每处挤压各有一半机会松开 */
const SLEEP_TURN_RELIEF = 25;
function loosenCompressionsInSleep(profile) {
  for (const organ of getNutrients(profile?.pregnant)) {
    if (organ?.compressedBy && Math.random() < 0.5) releaseCompression(organ);
  }
}

/** 共生核当日共鸣与结构变更账。 */
function recordCoreEvent(pregnant, now, event) {
  const ledger = getUterineMilkLedger(pregnant);
  const storyDay = Math.floor(now / 1440);
  ledger.coreEvents = (ledger.coreEvents || []).filter(e => e.storyDay === storyDay);
  ledger.coreEvents.push({ ...event, storyDay, windowId: getKnockQuotaWindow(now) });
}

// 只在先露实际通过入口的边界判定。深度进入 1 后，重画、读档和着冠均不重掷。
function squeezeCervicalCores(profile, presenting) {
  const pregnant = profile.pregnant;
  const unit = getDeliveryUnit(pregnant.fetuses, presenting, pregnant);
  const actorForce = getInletUnitStrength(profile, unit, presenting.embryoId);
  for (const organ of getNutrients(pregnant)) {
    if (organ.kind !== 'amorphous' || organ.state !== 'active' || organ.position?.height !== 0) continue;
    const result = resolveCervixSqueezeOff({ organ, actorForce, maternalActivity: getCoreActivity(profile) });
    if (!result.squeezedOff) continue;
    organ.position = result.nextPosition;
    organ.integrity = result.integrityAfter;
    if (result.clearCompressed) releaseCompression(organ);
  }
}

// 两个呼唤者必须位于同一游离核投影的相反方向。深度不影响平面方向。
function oppositeCoreCalls(first, second, position) {
  const vector = f => {
    const cell = WOMB_CELLS[getFetusCell(f)];
    return [cell.side - position.side, cell.level - position.height];
  };
  const [x, y] = vector(first);
  const [u, v] = vector(second);
  return x * u + y * v < 0;
}

function applyCoreInteraction(chatState, character, female, args, skip) {
  const trigger = args.coreEvent;
  const fusion = trigger === 'joint_call' || trigger === 'story_fusion';
  const calling = trigger === 'joint_call' || trigger === 'opposite_summon';
  if (!fusion && !['voluntary_separation', 'opposite_summon', 'story_interference'].includes(trigger)) {
    return skip('unknown coreEvent.');
  }
  const next = cloneValue(character);
  const profile = next.profile;
  const pregnant = profile?.pregnant;
  const fetuses = pregnant?.fetuses || [];
  const now = Number(chatState.minutesPassed) || 0;
  const actor = resolveVisibleFetus(fetuses, args.fetusIndex);
  const other = resolveVisibleFetus(fetuses, args.otherFetusIndex);
  const pair = fusion || calling;
  if (!actor || (pair && (!other || actor === other)) || (!pair && args.otherFetusIndex != null)) {
    return skip('invalid core participants.');
  }
  const participants = pair ? [actor, other] : [actor];
  if (participants.some(f => !isImplantedFetus(f) || f.embryoType !== '不定型' || getEnclosingHost(f, fetuses))) {
    return skip('only linked, implanted core members may participate.');
  }
  const first = getOrganOfFetus(pregnant, actor);
  const second = pair ? getOrganOfFetus(pregnant, other) : null;
  if (!first || (pair && (!second || (first !== second) !== fusion))) return skip('incompatible core links.');
  if (calling) {
    if (isFirstTrimesterStage(profile.base.stage) || participants.some(f => f.knockReadyAt > now)) {
      return skip('core call unavailable during early pregnancy or cooldown.');
    }
    for (const core of new Set([first, second])) {
      const { remaining } = getCoreWindowUsage(pregnant.uterineMilk?.coreEvents, {
        windowId: getKnockQuotaWindow(now), organId: core.id, memberIds: core.embryoIds,
      });
      if (getCoreState(core) !== 'free' || !remaining.summonSteps) return skip('core unavailable for summoning.');
    }
    if (!fusion && !oppositeCoreCalls(actor, other, first.position)) return skip('calls are not opposed.');
  }
  const proposer = trigger === 'voluntary_separation' ? actor.embryoId : null;
  const outcome = attemptCoreChange(profile, first, fusion ? second : null, now, trigger, proposer);
  if (!outcome) return skip('core event ineligible or already resolved.');
  if (calling) {
    // 各核在本窗各用一次召唤。合流后沿成员回溯，两次呼唤不会额外移动核。
    for (const core of new Set([first, second])) {
      recordCoreEvent(pregnant, now, { type: 'summon', steps: 1, organId: core.id, memberIds: [...core.embryoIds] });
    }
    for (const f of participants) f.knockReadyAt = now + randomInt(KNOCK_COOLDOWN_MIN_HOURS, KNOCK_COOLDOWN_MAX_HOURS) * 60;
  }
  const summary = outcome === 'miss' ? '共鸣渐渐平息，共生核维持原状'
    : fusion ? '两处共鸣合为一处' : '一处共鸣分成两处';
  profile.notify = { ...profile.notify, secondly: summary };
  noteNarrativeEvent(profile, `${female}腹中${summary}`);
  chatState.characters[female] = next;
  return { applied: true, message: 'bsAssistFetalPosition core ' + female + '。' + summary };
}

// 一个明确事件只有一次机会。失败只记尝试，不占用成功变更的当日限额。
function attemptCoreChange(profile, first, second, now, trigger, proposerId, snapshot = null) {
  const pregnant = profile.pregnant;
  const structure = {
    storyDay: Math.floor(now / 1440), windowId: getKnockQuotaWindow(now),
    stage: profile.base.stage, sameDayEvents: pregnant.uterineMilk?.coreEvents || [],
  };
  if (!PREGNANCY_STAGES.includes(structure.stage)) return false;
  const involved = second ? [first, second] : [first];
  const idsBefore = involved.flatMap(o => o.embryoIds);
  if (involved.some(o => o.kind !== 'amorphous' || o.state !== 'active' || !pregnant.nutrients.includes(o))
    || idsBefore.length !== new Set(idsBefore).size) return false;
  const eventKey = [now, trigger, ...idsBefore.slice().sort((a, b) => a - b)].join(':');
  if (structure.sameDayEvents.some(e => e.eventKey === eventKey)) return false;
  const members = o => pregnant.fetuses.filter(f => o.embryoIds.includes(f.embryoId))
    .map(f => ({ ...f, ratio: getFetusSupplyFactor(profile, f) / getFetusDemand(profile, f) }));
  const a = snapshot ?? members(first);
  const b = second ? members(second) : [];
  if (a.length + b.length !== idsBefore.length || [...a, ...b].some(f =>
    f.embryoType !== '不定型' || !isImplantedFetus(f) || getEnclosingHost(f, pregnant.fetuses))) return false;
  // 当窗已并入别核的旧编号仍用于追溯额度，不分给无关的新核。
  const reservedIds = structure.sameDayEvents.filter(e => e.windowId === structure.windowId)
    .flatMap(e => e.fromOrganIds || []);
  const result = second
    ? resolveCoreFusion({ ...structure, coreA: first, coreB: second, membersA: a,
      membersB: b, maternalActivity: getCoreActivity(profile) })
    : resolveCoreSplit({ ...structure, organ: first, members: a, triggers: [trigger],
      proposerId, nextOrganId: Math.max(...reservedIds, ...pregnant.nutrients.map(o => o.id)) + 1 });
  if (!result.fused && !result.split) {
    if (result.reason !== 'roll_failed') return false;
    // 失败的合流没有建立连结，不能让额度追踪把两个独立核并池。
    recordCoreEvent(pregnant, now, { type: 'core_attempt', trigger, eventKey });
    return 'miss';
  }
  const replacements = result.fused ? [result.mergedOrgan] : result.organs;
  const ids = replacements.flatMap(o => o.embryoIds);
  const expected = new Set([...first.embryoIds, ...(second?.embryoIds || [])]);
  if (ids.length !== expected.size || ids.some(id => !expected.delete(id))) return false;
  const byId = new Map(pregnant.fetuses.map(f => [f.embryoId, f]));
  if (result.memberUpdates.length !== ids.length || new Set(result.memberUpdates.map(u => u.embryoId)).size !== ids.length
    || result.memberUpdates.some(u => !byId.has(u.embryoId)
      || !replacements.some(o => o.id === u.nutrientId && o.embryoIds.includes(u.embryoId)))) return false;
  pregnant.nutrients = pregnant.nutrients.filter(o => o !== first && o !== second).concat(replacements);
  for (const update of result.memberUpdates) {
    const f = byId.get(update.embryoId);
    f.nutrientId = update.nutrientId;
    if (update.clearSupplyShare) delete f.supplyShare;
    else f.supplyShare = update.supplyShare;
  }
  recordCoreEvent(pregnant, now, { ...result.eventRecord, trigger, eventKey });
  return true;
}

function settleSiblingRivalry(profile, fetuses, actor, target, interaction, now, adjacent) {
  const memo = { kick: ['kicked', 'kickedBy'], shove: ['shoved', 'shovedBy'], cuddle: ['cuddled', 'cuddled'] }[interaction];
  recordFetalMemory(profile, actor, target.embryoId, memo[0], now);
  recordFetalMemory(profile, target, actor.embryoId, memo[1], now);
  if (!isRivalryStage(String(profile?.base?.stage || ''))) return '';
  const pregnant = profile.pregnant;
  const actorOrgan = getOrganOfFetus(pregnant, actor);
  const targetOrgan = getOrganOfFetus(pregnant, target);
  if (adjacent && actorOrgan?.kind === 'amorphous' && targetOrgan?.kind === 'amorphous') {
    if (interaction === 'cuddle' && actorOrgan !== targetOrgan && attemptCoreChange(profile, actorOrgan, targetOrgan, now, 'cuddle') === true) {
      return '，两处共鸣渐渐合在一起';
    }
    if (interaction === 'shove' && actorOrgan === targetOrgan && getBroodActivityLevel(profile, actor) === 3) {
      if (attemptCoreChange(profile, actorOrgan, null, now, 'strong_shove', actor.embryoId) === true) return '，共鸣分成了两处';
    }
  }
  if (actorOrgan && actorOrgan === targetOrgan) {
    if (interaction === 'cuddle') {
      evenSupplyShare(actorOrgan, fetuses, actor, target);
      return '';
    }
    shiftSupplyShare(actorOrgan, fetuses, actor);
    return '';
  }
  if (interaction === 'cuddle') {
    if (actorOrgan?.compressedBy === target.embryoId) releaseCompression(actorOrgan);
    if (targetOrgan?.compressedBy === actor.embryoId) releaseCompression(targetOrgan);
    return '';
  }
  if (interaction !== 'shove') return '';
  // 推回去：自己的器官正被对方压着，就先挣开
  if (actorOrgan?.compressedBy === target.embryoId) {
    releaseCompression(actorOrgan);
    return '，被压住的那一侧松了开来';
  }
  if (!adjacent || !targetOrgan || targetOrgan.state !== 'active' || targetOrgan.compressedBy) return '';
  if (targetOrgan.kind === 'yolk' && !isOvoviviFetus(target)) {
    const unit = getDeliveryUnit(fetuses, target, pregnant);
    const shell = getEggDetails(profile, unit);
    if (shell.integrity <= 0) return '';
    const strong = getBroodActivityLevel(profile, actor) === 3;
    const damage = strong ? EGG_SIBLING_PUSH_DAMAGE.strong : EGG_SIBLING_PUSH_DAMAGE.push;
    for (const item of getShellOrgans(pregnant, target)) {
      const hit = applyEggImpact({ ownDays: shell.ownDays, damage, reserve: item.reserve, integrity: shell.integrity, started: shell.started });
      item.reserve = hit.reserve;
      item.integrity = hit.integrity;
    }
    return shell.started ? '，挤到了旁边的蛋壳' : '，旁边的卵膜受了挤压';
  }
  if (targetOrgan.kind === 'amorphous') {
    const { F } = getRivalryState({ weight: actor.weight, health: actor.health, level: getBroodActivityLevel(profile, actor) });
    const pushed = resolveCoreForcedDetach({ organ: targetOrgan, actor, actorForce: F, maternalActivity: getCoreActivity(profile) });
    if (!pushed.ok) return '';
    targetOrgan.position = pushed.nextPosition;
    targetOrgan.integrity = pushed.integrityAfter;
    if (!pushed.compressedBy) return '，那团共鸣挪开了一点';
  }
  targetOrgan.compressedBy = actor.embryoId;
  targetOrgan.compressedUntil = now + randomInt(COMPRESSION_MIN_HOURS, COMPRESSION_MAX_HOURS) * 60;
  recordFetalMemory(profile, actor, target.embryoId, 'pressing', now);
  recordFetalMemory(profile, target, actor.embryoId, 'pressedBy', now);
  return '，一侧硬硬地顶着，紧挨着的那一侧反常地安静';
}

/** 敲器官的方式：胎盘与不定型＝向母体多讨一份；卵胎生的卵黄＝吃得快；卵生系（含胎转卵生）的蛋壳＝只伤不补 */
function getKnockMode(fetus, organ, pregnant = null) {
  // 1.7.2：宫内孵出的卵胎生改敲宫壁（索乳／催产）；同殼多黄自己的卵黄见底、殼还完整时敲卵膜
  if (pregnant && isHatchedInUtero(pregnant, fetus)) return 'wall';
  if (organ?.kind === 'amorphous') return 'core';
  if (organ?.kind !== 'yolk') return 'draw';
  if (pregnant && isWaitingInShell(pregnant, fetus)) return 'membrane';
  if (!isOvoviviFetus(fetus)) return organ.integrity <= 0 ? 'lost' : 'shell';
  return 'yolk';
}

/**
 * 胎儿够得到自己的器官：卵黄与腔内游离的随身；贴壁的器官要和胎儿左右相差一格以内。
 * 胎儿的左右照占位顺序摊到五格（单胎居中，双胎偏左／偏右，五胎左缘到右缘）
 */
function isOrganWithinReach(fetuses, fetus, organ, pregnant = null) {
  // 1.7.2（§7.2.1）：卵黄对所属成员一律可及；贴壁器官先判排（前壁限 Z0、后壁限最深排），再判平面同格或相邻；
  // 共生核只看平面距离（各排共用投影），腔内游离的随身
  if (!organ || organ.kind === 'yolk') return true;
  const position = pregnant ? getOrganPosition(organ, pregnant) : organ.position;
  if (!position || position.face === 'cavity') return true;
  const view = readWombSlots(fetuses);
  const self = view.of(fetus);
  if (!self) return false;
  if (organ.kind === 'amorphous') return getPlaneDistanceToOrgan(self, position) <= 1;
  return canReachWallOrgan(view.occupants, self, position);
}

/** 这一胎现在敲不了的理由（英文，给工具的 skip）；敲得了回空字串 */
function getOrganKnockBlocker(profile, fetus, fetuses, now) {
  if (getEnclosingHost(fetus, fetuses)) return 'that fetus is still inside its host fetus and cannot reach an organ.';
  const organ = getOrganOfFetus(profile?.pregnant, fetus);
  const mode = getKnockMode(fetus, organ, profile?.pregnant);
  if (mode === 'wall') return getWallKnockBlocker(profile, fetus, fetuses, now);
  if (mode === 'lost') return 'the outer shell has already broken.';
  if (!organ || organ.state !== 'active') return 'that fetus has no working organ to knock on.';
  if (mode === 'core') {
    const result = classifyCoreKnockAction({ organ, actor: fetus, stage: profile.base.stage, nowMinutes: now, knockReadyAt: fetus.knockReadyAt });
    if (!result.ok) return 'core resonance unavailable: ' + result.blocker;
    const preview = planCoreKnock(profile, fetus, organ, result.action, now, () => 0.5);
    return preview.executed ? '' : 'core resonance has no available gain or remaining quota.';
  }
  if (!isOrganWithinReach(fetuses, fetus, organ, profile?.pregnant)) return 'that fetus lies too far from its organ to reach it.';
  if (Number(fetus.knockReadyAt) > now) return 'that fetus knocked on its organ recently; wait a few story hours.';
  if (mode === 'shell') {
    const { branch, reason } = planShellKnock(profile, fetus, organ, 0.5);
    return branch === 'blocked' ? 'egg knock unavailable: ' + reason : '';
  }
  // 敲卵膜：健康还撑得住（≥ 40）照样守 0.4 停手线；久等跌破 40 就不再停手，促成整殼提前破膜
  if (mode === 'membrane') {
    const membrane = isOvoviviFetus(fetus) ? organ.integrity : clampNumber(fetus.amnionDurability, 0, 100, 100) / 100;
    return (Number(fetus.health) || 0) >= 40 && membrane < KNOCK_MIN_INTEGRITY
      ? 'the membrane is already thin; the fetus stops knocking on it for now.' : '';
  }
  if (clampNumber(organ.integrity, 0, 1, 1) < KNOCK_MIN_INTEGRITY) return 'the organ is too worn; the fetus stops knocking on it.';
  if (mode === 'yolk' && clampNumber(organ.reserve, 0, 1, 0.78) < KNOCK_MIN_YOLK_RESERVE) return 'the yolk is nearly used up; there is nothing left to knock loose.';
  return '';
}

// ── 1.7.2 卵胎生敲宫壁（索乳与催产）与敲卵膜 ─────────
function getWallKnockBlocker(profile, fetus, fetuses, now) {
  const stage = String(profile?.base?.stage || '');
  if (!isRivalryStage(stage) || isFirstTrimesterStage(stage)) return `stage ${stage || '(none)'}: a hatched fetus cannot knock on the womb wall now.`;
  if (getDescentStage(fetus) >= 1) return 'that fetus is already in the birth canal.';
  const view = readWombSlots(fetuses);
  const self = view.of(fetus);
  if (!self) return 'that fetus is not in the womb.';
  // Z0 敲前壁，最深排敲后壁；中间排只能分乳或先换位
  const row = getFetusRow(self);
  if (row !== 0 && row !== getDeepestRow(view.occupants)) return 'that fetus lies in a middle row and cannot reach the womb wall; it has to move forward or back first.';
  if (Number(fetus.knockReadyAt) > now) return 'that fetus knocked recently; wait a few story hours.';
  return '';
}

/** 挨着的手足里有没有拿得到的伴生卵（加压条件「无可取得伴生卵」用） */
function hasReachableCompanionEgg(fetuses, fetus) {
  return getCompanionEggCount(fetus) > 0 || getSpatialNeighbors(fetuses, fetus).some((other) => getCompanionEggCount(other) > 0);
}

/**
 * 同一轮敲宫壁（手动一胎、鏡頭外可多胎）：各胎先按敲前快照算 Q、P，协同乘 1/√n，再受六小时段限额；
 * 额外乳 60% 优先补敲壁者、40% 交全窩，只补到 R = 1，按实际吸收量重算一次健康；母亲食慾、口渴各 +6 × 吸收量 / 0.15
 */
function settleWallKnocks(profile, knockers, now) {
  const pregnant = profile.pregnant;
  const fetuses = pregnant.fetuses;
  const ledger = getUterineMilkLedger(pregnant);
  const eff = clampNumber(pregnant.effectivePregnantDays, 0, 9999, 0);
  const fed = getMilkFedFetuses(pregnant);
  const pressureCap = Math.max(1, getUterinePressureCap(profile));
  const capacity = getMaternalMilkCapacity(profile);
  const litter = getNormalLitterSize(profile.base?.race, profile.base?.bloodline);
  const snapshot = new Map(fed.map((fetus) => {
    const demand = getBroodMilkDemand(profile, fetus, 1, eff);
    const ratio = Number.isFinite(Number(ledger.ratios[fetus.embryoId])) ? Number(ledger.ratios[fetus.embryoId]) : 1;
    const adapt = getFetusMilkAdapt(profile, fetus);
    return [fetus, { demand, ratio, adapt, got: (ratio * demand) / adapt }];
  }));
  const effects = knockers.map((fetus) => getWallKnockEffect({
    ownDays: getOwnDays(pregnant, fetus, eff), ratio: snapshot.get(fetus)?.ratio ?? 1, health: Number(fetus.health) || 0,
    weight: fetus.weight, activity: getActivityFactor(getBroodActivityLevel(profile, fetus)), capacity,
    dayDemand: snapshot.get(fetus)?.demand || 0, pressureCap, hasEgg: hasReachableCompanionEgg(fetuses, fetus),
  }));
  const key = `${Math.floor(now / 1440)}|${getKnockQuotaWindow(now % 1440)}`;
  if (!ledger.window || ledger.window.key !== key) ledger.window = { key, milk: 0, pressure: 0 };
  const milk = scaleCooperativeKnocks(effects.map((effect) => effect.Q), Math.max(0, KNOCK_MILK_QUOTA_SHARE * litter - ledger.window.milk));
  // 延产锁定时照样索乳，宫压不加、不补发
  const locked = String(profile.base?.stage || '') === '延产期';
  const pressure = locked ? effects.map(() => 0)
    : scaleCooperativeKnocks(effects.map((effect) => effect.P), Math.max(0, pressureCap * KNOCK_PRESSURE_QUOTA_SHARE - ledger.window.pressure));
  const entries = fed.map((fetus) => ({
    demand: snapshot.get(fetus).demand,
    got: snapshot.get(fetus).got,
    competition: getMilkCompetition({ weight: fetus.weight, activity: getActivityFactor(getBroodActivityLevel(profile, fetus)), health: fetus.health }),
    extra: knockers.includes(fetus) ? milk[knockers.indexOf(fetus)] : 0,
    adapt: snapshot.get(fetus).adapt,
  }));
  const absorbed = distributeKnockMilk(entries);
  let totalAbsorbed = 0;
  fed.forEach((fetus, i) => {
    if (!(absorbed[i] > 0)) return;
    const { demand, ratio, got, adapt } = snapshot.get(fetus);
    const next = getMilkRatio(got + absorbed[i], demand, adapt);
    totalAbsorbed += absorbed[i];
    ledger.ratios[fetus.embryoId] = Math.round(next * 10000) / 10000;
    setFetusHealthPoints(fetus, (Number(fetus.health) || 0) + getMilkHealthDelta(next) - getMilkHealthDelta(ratio));
  });
  ledger.window.milk += milk.reduce((sum, value) => sum + value, 0);
  const addedPressure = pressure.reduce((sum, value) => sum + value, 0);
  ledger.window.pressure += addedPressure;
  if (addedPressure > 0) profile.base.uterinePressure = Math.min(pressureCap, clampNumber(profile.base.uterinePressure, 0, 9999, 0) + addedPressure);
  if (totalAbsorbed > 0) {
    const cost = 6 * (totalAbsorbed / 0.15);
    if (isMetabolismExempt(profile, 'food')) driftDerivedFlux(profile, cost);
    else for (const key2 of ['food', 'thirst']) raiseNeed(profile, key2, cost);
  }
  for (const fetus of knockers) {
    fetus.knockReadyAt = now + randomInt(KNOCK_COOLDOWN_MIN_HOURS, KNOCK_COOLDOWN_MAX_HOURS) * 60;
    recordFetalMemory(profile, fetus, 'self', 'knockedWall', now);
  }
  return { milk: totalAbsorbed, pressure: addedPressure };
}

/** 敲卵膜：整殼完整度 −0.05（同殼一起），不补健康；磨穿就整殼提前破膜孵出 */
function knockOvoviviMembrane(profile, fetus, now) {
  const pregnant = profile.pregnant;
  const shell = getOvoviviShell(pregnant, fetus);
  const organs = [...new Set(shell.map((member) => getOrganOfFetus(pregnant, member)).filter((organ) => organ?.kind === 'yolk'))];
  const membranes = isOvoviviFetus(fetus) ? organs : shell.map(f => ({ integrity: clampNumber(f.amnionDurability, 0, 100, 100) / 100 }));
  const worst = Math.min(...membranes.map(o => o.integrity));
  // 强效固膜撑住（整殼卵黄都见底）时，饿急（健康 < 40）的胎儿敲得更狠
  const drained = organs.every((organ) => !(Number(organ.reserve) > YOLK_EPSILON));
  const cost = getMembraneKnockCost({ strongHold: drained && isStrongMembraneHold(profile, membranes, now), health: fetus.health });
  const next = Math.round(Math.max(0, worst - cost) * 1e6) / 1e6;
  if (isOvoviviFetus(fetus)) for (const organ of organs) organ.integrity = next;
  else for (const member of shell) member.amnionDurability = next * 100;
  fetus.knockReadyAt = now + randomInt(KNOCK_COOLDOWN_MIN_HOURS, KNOCK_COOLDOWN_MAX_HOURS) * 60;
  recordFetalMemory(profile, fetus, 'self', 'knockedOrgan', now);
  if (next <= 0) hatchOvoviviShell(profile, shell, now);
}

/** 敲胎盘时母亲跟着饿起来的体感：抵免饮食的衍生种族照她的极性需求名（血欲、妖力……） */
function describeKnockCraving(profile) {
  if (!isMetabolismExempt(profile, 'food')) return '胃里跟着空了起来，口也干了';
  const fluxName = String(getDerivedTypeFluxProfile(profile.base.derivedType)?.fluxName || '').trim();
  return fluxName ? `对${fluxName}的渴求跟着涌了上来` : '身子跟着发虚';
}

function planShellKnock(profile, fetus, organ, u) {
  const pregnant = profile.pregnant;
  const unit = getDeliveryUnit(pregnant.fetuses, fetus, pregnant);
  return resolveEggKnock({ ...getEggDetails(profile, unit), reserve: organ.reserve,
    pressureCap: getUterinePressureCap(profile), u, extensionLocked: profile.base.stage === '延产期' });
}

function commitShellKnock(profile, fetus, organ, now) {
  const pregnant = profile.pregnant;
  const result = planShellKnock(profile, fetus, organ, Math.random());
  if (result.branch === 'blocked') return;
  organ.reserve = result.reserve;
  for (const item of getShellOrgans(pregnant, fetus)) item.integrity = result.integrity;
  if (result.health > 0) setFetusHealthPoints(fetus, (Number(fetus.health) || 0) + result.health);
  if (result.pressure > 0) {
    const ledger = getUterineMilkLedger(pregnant);
    const key = Math.floor(now / 1440) + '|' + getKnockQuotaWindow(now % 1440);
    if (ledger.window?.key !== key) ledger.window = { key, milk: 0, pressure: 0 };
    const window = ledger.window;
    const id = getSacId(fetus) ? 's' + getSacId(fetus) : 'e' + fetus.embryoId;
    window.eggs ??= {};
    const pressureCap = getUterinePressureCap(profile);
    const [request] = capEggKnockPressure([result.pressure], { pressureCap, used: window.eggs[id] || 0 });
    const gain = Math.min(request, Math.max(0, pressureCap * KNOCK_PRESSURE_QUOTA_SHARE - window.pressure));
    window.eggs[id] = (window.eggs[id] || 0) + gain;
    window.pressure += gain;
    profile.base.uterinePressure = Math.min(pressureCap, (Number(profile.base.uterinePressure) || 0) + gain);
  }
  return result.branch === 'yolk' ? 'yolk' : 'shell';
}

function planCoreKnock(profile, actor, organ, action, now, random) {
  const key = getKnockQuotaWindow(now);
  const { remaining } = getCoreWindowUsage(profile.pregnant.uterineMilk?.coreEvents, {
    windowId: key, organId: organ.id, memberIds: organ.embryoIds,
  });
  if (action === 'assist') {
    const result = resolveCoreAssist({ organ, actor, maternalActivity: getCoreActivity(profile),
      remainingAssistQuota: remaining.assistGain });
    return { ...result, event: { type: 'assist', amount: result.integrityGain || 0 } };
  }
  if (action === 'summon') {
    const result = resolveCoreSummon({ organ, members: profile.pregnant.fetuses.filter(f => organ.embryoIds.includes(f.embryoId)),
      summonerIds: [actor.embryoId], remainingSummonSteps: remaining.summonSteps, random });
    return { ...result, event: { type: 'summon', steps: result.stepsUsed } };
  }
  const result = resolveCoreDrawResonance({ organ, requests: [{ embryoId: actor.embryoId, health: actor.health,
    fetusDemand: getFetusDemand(profile, actor) }], remainingDrawQuota: remaining.drawLoss });
  return { ...result, ...result.allocations[0], event: { type: 'draw', amount: result.totalLoss } };
}

/** 敲一次（getOrganKnockBlocker 已放行）：器官磨损、进冷却、记进胎儿记忆；回传方式 */
function performOrganKnock(profile, fetus, fetuses, now) {
  const organ = getOrganOfFetus(profile.pregnant, fetus);
  const mode = getKnockMode(fetus, organ, profile.pregnant);
  if (mode === 'wall') {
    settleWallKnocks(profile, [fetus], now);
    return mode;
  }
  if (mode === 'membrane') {
    knockOvoviviMembrane(profile, fetus, now);
    return mode;
  }
  fetus.knockReadyAt = now + randomInt(KNOCK_COOLDOWN_MIN_HOURS, KNOCK_COOLDOWN_MAX_HOURS) * 60;
  recordFetalMemory(profile, fetus, 'self', 'knockedOrgan', now);
  if (mode === 'shell') return commitShellKnock(profile, fetus, organ, now);
  if (mode === 'core') {
    const { action, state } = classifyCoreKnockAction({ organ, actor: fetus, stage: profile.base.stage, nowMinutes: now });
    const result = planCoreKnock(profile, fetus, organ, action, now, Math.random);
    if (result.executed) {
      recordCoreEvent(profile.pregnant, now, { ...result.event, organId: organ.id, memberIds: [...organ.embryoIds] });
      if (result.positionAfter) organ.position = result.positionAfter;
      if (Number.isFinite(result.integrityAfter)) organ.integrity = result.integrityAfter;
      if (Number.isFinite(result.healthAfter)) setFetusHealthPoints(fetus, result.healthAfter);
      if (result.maternalNeedCost > 0) {
        if (isMetabolismExempt(profile, 'food')) driftDerivedFlux(profile, result.maternalNeedCost);
        else for (const key of ['food', 'thirst']) raiseNeed(profile, key, result.maternalNeedCost);
      }
    }
    if (result.pleaOnly) return 'core_plea';
    if (result.recoveredFromCollapse) return 'core_recovered';
    if (result.integrityGain > 0) return state === 'collapsed' ? 'core_repair' : 'core_assist';
    return 'core';
  }
  organ.integrity = Math.round(Math.max(0, clampNumber(organ.integrity, 0, 1, 1) - KNOCK_INTEGRITY_COST) * 1000) / 1000;
  normalizeFetalHealthFields(fetus);
  const demand = clampNumber(getFetusDemand(profile, fetus), 0.25, 4, 1);
  addFetalHealth(fetus, KNOCK_HEALTH * demand);
  if (mode === 'yolk') {
    organ.reserve = Math.round(Math.max(0, clampNumber(organ.reserve, 0, 1, 0.78) - KNOCK_YOLK_RESERVE_COST) * 1e10) / 1e10;
    return mode;
  }
  if (organ.embryoIds.length > 1) shiftSupplyShare(organ, fetuses, fetus);
  // 讨的是母亲供养那一侧：饿、渴各一份；抵免饮食的衍生种族（血族、修炼……）改推极性需求 flux，方向照孕期代谢
  if (isMetabolismExempt(profile, 'food')) driftDerivedFlux(profile, KNOCK_HUNGER * demand);
  else for (const key of ['food', 'thirst']) raiseNeed(profile, key, KNOCK_HUNGER * demand);
  return mode;
}

/**
 * bsAssistFetalPosition action=knock：胎儿敲自己的供养器官（像拍贩卖机）。
 * 胎盘按份额取养。共生核依距离与完整度分流到召唤、协助或取养。
 * 卵胎生敲卵黄：健康＋、卵黄存量多耗一点，母亲不会因此饿；卵生系依成熟度敲卵黄、试壳或催产。
 * 器官完整度每次 −0.02，低于 0.4 就不敲了；每胎冷却 6～12 故事小时；要够得到自己的器官；
 * 孕早期、产兆前驱与产程中不敲
 */
function applyOrganKnock(chatState, character, female, args, skip) {
  const stage = String(character?.profile?.base?.stage || '');
  if (!isRivalryStage(stage) || isFirstTrimesterStage(stage)) return skip(`stage ${stage || '(none)'}: no fetus can knock on its organ now.`);
  const next = cloneValue(character);
  const profile = next.profile || {};
  const pregnant = profile.pregnant || {};
  const fetuses = Array.isArray(pregnant.fetuses) ? pregnant.fetuses : [];
  const fetus = resolveVisibleFetus(fetuses, args?.fetusIndex ?? 0);
  if (!fetus || !isImplantedFetus(fetus) || !isFetusKnownToCharacter(fetus)) return skip('invalid fetusIndex.');
  const now = Math.max(0, Number(chatState.minutesPassed) || 0);
  const blocker = getOrganKnockBlocker(profile, fetus, fetuses, now);
  if (blocker) return skip(blocker);
  const mode = performOrganKnock(profile, fetus, fetuses, now);
  addReproPainBoost(profile, REPRO_PAIN_KICK, '胎动');
  const visible = fetuses.filter(isFetusKnownToCharacter);
  const who = `${female}腹中第${visible.indexOf(fetus) + 1}胎`;
  const coreText = {
    core_plea: '已无力回补共生核，只能轻轻颤动着求援，隔着肚皮几乎摸不到',
    core_repair: '吃力地分出一点生机，牵住快要散尽的共生核，下腹传来一阵细弱的拉扯感',
    core_assist: '分出一点生机回补虚弱的共生核，下腹传来一阵细弱的牵引',
    core_recovered: '分出一点生机，散开的共生核重新凝聚，下腹又传来清晰的共鸣',
    core: '呼唤共生核，下腹传来一阵共鸣',
  };
  const summary = coreText[mode] ? who + coreText[mode] : mode === 'draw'
    ? `${who}一下下顶着自己那块，下腹被扯得发紧，${describeKnockCraving(profile)}`
    : mode === 'wall'
      ? `${who}一下下顶着宫壁，下腹一阵阵发紧，${describeKnockCraving(profile)}`
      : mode === 'membrane'
        ? `${who}在薄膜里一下下顶着，下腹传来细细的拱动`
        : mode === 'yolk'
      ? `${who}一下下顶着自己的卵黄，下腹一阵阵发紧，里面那团动得格外起劲`
      : `${who}在壳里一下下敲着，下腹传来细碎的叩击感`;
  profile.notify = { ...(profile.notify || {}), secondly: summary };
  noteNarrativeEvent(profile, summary);
  next.profile = profile;
  chatState.characters[female] = next;
  return { applied: true, message: `bsAssistFetalPosition knock applied to ${female}. ${summary}` };
}

// ── 胎儿自己的经验与镜头外的手足戏（1.7.1，FETAL_MEMORY_QUESTION 覆核）──────────────
// 只看系统数值记，不扫事件堆的文字；条件持续时同一件事每个故事日最多 +1（recordFetalMemory 管）
// 敲器官会永久磨损器官：平常一胎整个孕期只敲个几次，吃不饱时才敲得勤（母亲饿、供给差 ×1.5／×3）
const OFFSCREEN_KNOCK_CHANCE = Object.freeze([0, 0.02, 0.05, 0.1]);
const OFFSCREEN_SIBLING_CHANCE = Object.freeze([0, 0, 0.15, 0.3]);
const OFFSCREEN_AWAY_FACTOR = 0.5;
const OFFSCREEN_SHELL_FACTOR = 0.5;
const OFFSCREEN_MAX_DAYS = 14;
const FAMILIAR_MINUTES = 720;
const FLIP_MEMORY_DEGREES = 90;
const DEPRIVED_SUPPLY = 0.5;
const NEED_RANK = Object.freeze(['无', '低', '中', '高', '满', '爆']);
// 缺养看供养那一侧：吃、喝，衍生种族另看衍生需求（血、精气、魔力……，flux 看绝对值）
const SUPPLY_NEEDS = Object.freeze(['food', 'thirst']);
// 憋满的膀胱、肠子从下面顶着子宫
const PRESSING_NEEDS = Object.freeze(['urine', 'stool']);
const STRESSED_HEALTH_RATIO = 0.35;
const STRESSED_INTEGRITY = 0.5;
const TENSE_STRESS_RATIO = 0.7;
const CRAMPED_RATIO = 0.8;
const CRAMPED_STAGES = new Set(['孕晚期', '临产期', '逾期', '延产期']);

/** 和母亲同在一处的其他人：在场的已注册角色（不含冻结成胎儿的回归者）与明确在场的父方纪录 */
function listPresentCompanions(chatState, mother) {
  const names = new Set();
  for (const [name, character] of Object.entries(chatState?.characters || {})) {
    const base = character?.profile?.base || {};
    if (name !== mother && base.isHere !== false && !base.wombReturnHost) names.add(name);
  }
  for (const [name, sire] of Object.entries(chatState?.sires || {})) {
    if (name !== mother && sire?.isHere === true) names.add(name);
  }
  return [...names];
}

/** 几项需求里最急的那一级（免疫的不算） */
function getWorstNeedLevel(profile, keys) {
  let worst = 0;
  for (const key of keys) {
    if (isMetabolismExempt(profile, key)) continue;
    worst = Math.max(worst, NEED_RANK.indexOf(getNeedLevel(profile, key)));
  }
  return NEED_RANK[Math.max(0, worst)];
}

/** 母亲供养那一侧最缺的一级：饿、渴，衍生种族加衍生需求 */
function getMaternalSupplyNeedLevel(profile) {
  return getWorstNeedLevel(profile, hasDerivedMetabolism(profile) ? [...SUPPLY_NEEDS, 'flux'] : SUPPLY_NEEDS);
}

/** 宫内环境：缺养、受损、母亲情压高、挤紧（晚孕宫压、入盆，或母亲憋到满）；自己大幅翻身 */
function recordWombConditions(profile, fetuses, now) {
  const base = profile.base || {};
  const pregnant = profile.pregnant;
  const all = Array.isArray(pregnant?.fetuses) ? pregnant.fetuses : [];
  const lacking = ['满', '爆'].includes(getMaternalSupplyNeedLevel(profile));
  const holding = ['满', '爆'].includes(getWorstNeedLevel(profile, PRESSING_NEEDS));
  const stressCap = Math.max(1, getPsyStressInitByLevel(base.psyStressLevel) * 2);
  const tense = clampNumber(base.psyStress, 0, stressCap, 0) / stressCap >= TENSE_STRESS_RATIO;
  const late = CRAMPED_STAGES.has(String(base.stage || ''));
  const pressureCap = Math.max(1, getUterinePressureCap(profile));
  const crowded = late && (clampNumber(base.uterinePressure, 0, pressureCap, 0) / pressureCap >= CRAMPED_RATIO || getUterineCrowding(profile) >= CRAMPED_RATIO);
  for (const fetus of fetuses) {
    const organ = getOrganOfFetus(pregnant, getEnclosingHost(fetus, all) || fetus);
    if (lacking || getFetusSupplyFactor(profile, fetus) < DEPRIVED_SUPPLY) recordFetalMemory(profile, fetus, 'womb', 'deprived', now);
    if (getFetalHealthRatio(fetus) < STRESSED_HEALTH_RATIO
      || (organ?.state === 'active' && clampNumber(organ.integrity, 0, 1, 1) < STRESSED_INTEGRITY)) recordFetalMemory(profile, fetus, 'womb', 'stressed', now);
    if (tense) recordFetalMemory(profile, fetus, 'womb', 'tenseWomb', now);
    if (crowded || holding || (late && getDescentStage(fetus) >= DESCENT_INLET)) recordFetalMemory(profile, fetus, 'womb', 'cramped', now);
    const angle = wrapAngle(clampNumber(fetus.tendencyAngle, 0, 360, 0));
    const seen = Number(fetus.angleSeen);
    if (Number.isFinite(seen) && Math.abs(signedAngleDelta(seen, angle)) >= FLIP_MEMORY_DEGREES) recordFetalMemory(profile, fetus, 'self', 'flipped', now);
    fetus.angleSeen = angle;
  }
}

/**
 * 熟悉的存在：母亲在场时，同在一处的人每累计 12 故事小时记一次（母亲本人一直都在，不记）。
 * 不分感官——人类胎听声音，别的种族可能认气味、魔力、体温或震动，由 1.7.2 照种族与胚型诠释
 */
function recordFamiliarPresence(profile, fetuses, companions, deltaMinutes, now) {
  if (!companions.length || !(deltaMinutes > 0)) return;
  const pregnant = profile.pregnant;
  const familiar = pregnant.familiarMinutes && typeof pregnant.familiarMinutes === 'object' ? { ...pregnant.familiarMinutes } : {};
  for (const name of companions) {
    const total = (Number(familiar[name]) || 0) + deltaMinutes;
    const chunks = Math.floor(total / FAMILIAR_MINUTES);
    for (let k = Math.max(0, chunks - OFFSCREEN_MAX_DAYS * 2); k < chunks; k += 1) {
      const at = Math.max(0, now - (chunks - 1 - k) * FAMILIAR_MINUTES);
      for (const fetus of fetuses) recordFetalMemory(profile, fetus, name, 'familiar', at);
    }
    familiar[name] = total - chunks * FAMILIAR_MINUTES;
  }
  pregnant.familiarMinutes = familiar;
}

/**
 * 镜头外的手足戏（导演那一侧）：每个跨过的故事日照当天活力擲一次——好动的胎会自己去敲器官、
 * 挨着的两胎可能踢、推、依偎；每天整个子宫最多一场手足戏。母亲离场时减半；卵生系敲蛋壳只伤不补，再减半。
 * 只结算数值与记忆，不发通知（宫斗提示留给 1.7.2 的叙事导演）
 */
function rollOffscreenRivalry(profile, before, now, isHere) {
  const pregnant = profile.pregnant;
  const fetuses = Array.isArray(pregnant?.fetuses) ? pregnant.fetuses : [];
  const lastDay = Math.floor(now / 1440);
  const firstDay = Math.max(Math.floor(before / 1440) + 1, lastDay - OFFSCREEN_MAX_DAYS + 1);
  if (firstDay > lastDay) return;
  const stressCap = Math.max(1, getPsyStressInitByLevel(profile.base?.psyStressLevel) * 2);
  const stressRatio = clampNumber(profile.base?.psyStress, 0, stressCap, 0) / stressCap;
  const away = isHere ? 1 : OFFSCREEN_AWAY_FACTOR;
  const actors = fetuses.filter((fetus) => isImplantedFetus(fetus) && !getEnclosingHost(fetus, fetuses));
  // 1.7.5 孕液活动倍率（只给可自由活动的胎）；孕期快进逐日步进，池量取当步的值
  const fluidMotion = getFluidMotionOf(profile);
  for (let day = firstDay; day <= lastDay; day += 1) {
    const at = Math.min(now, day * 1440 + 720);
    const options = { storyDay: day, effectiveDays: Number(pregnant.effectivePregnantDays) || 0, stressRatio, fluidActivityOf: (fetus) => fluidMotion(fetus).activity };
    const levels = new Map(actors.map((fetus) => [fetus, getFetalDailyActivity(fetus, options)]));
    const wallKnockers = [];
    for (const fetus of actors) {
      const level = levels.get(fetus);
      const organ = getOrganOfFetus(pregnant, fetus);
      const mode = getKnockMode(fetus, organ, pregnant);
      if (mode === 'wall') {
        // 宫内孵出的幼体：自主敲壁意愿看缺乳、健康与孕周；同一天的敲壁并成一轮协同结算
        const chance = getAutonomousWallKnockChance({ level, ratio: getBroodSupplyRatio(profile, fetus), health: Number(fetus.health) || 0, ownDays: getOwnDays(pregnant, fetus) }) * away;
        if (Math.random() < chance && !getOrganKnockBlocker(profile, fetus, fetuses, at)) wallKnockers.push(fetus);
        continue;
      }
      const shell = organ && mode === 'shell' ? OFFSCREEN_SHELL_FACTOR : 1;
      let chance = OFFSCREEN_KNOCK_CHANCE[level] * shell * getKnockMotive(profile, fetus);
      // 殼里久等、健康跌破 40：敲卵膜机率 ×2，并有缺粮急迫保底（< 25 取 40%、否则 25%），封顶 50%；
      // 安静档基础率 0 也不再锁死。同殼多黄先耗尽与强效固膜待破都适用；离场照旧再乘离场係数
      if (mode === 'membrane' && isWaitingInShell(pregnant, fetus)) chance = getMembraneKnockChance(chance, Number(fetus.health) || 0);
      chance *= away;
      if (Math.random() < chance && !getOrganKnockBlocker(profile, fetus, fetuses, at)) performOrganKnock(profile, fetus, fetuses, at);
    }
    if (wallKnockers.length) settleWallKnocks(profile, wallKnockers, at);
    settleOffscreenSiblings(profile, fetuses, actors, levels, at, !isHere);
  }
}

/**
 * 鏡頭外的手足宫斗（1.7.2）：整轮共用互动前快照；发起者与邻居一律洗牌；
 * 单一路径优先序：必要求生（R < 1）→ 余裕让食／保护解压（健康 ≥ 40）→ 一般肢体互动。
 * 全窩每日上限 min(4, ceil(存活胎数 / 5))，超额保留求生压力 S 高的；配对互斥、对撞并一次、多胎压同器官取 F 最高。
 * 只转移同一份可分配的资源（同池子宫乳、共用器官份额）；各自供养的只走推挤与压迫，不跨器官转帐
 */
function settleOffscreenSiblings(profile, fetuses, actors, levels, at, away) {
  const pregnant = profile.pregnant;
  const live = actors.filter((fetus) => getDescentStage(fetus) < 1);
  if (live.length < 2) return;
  const fed = new Set(getMilkFedFetuses(pregnant));
  const states = new Map(live.map((fetus) => [fetus, { ...getFeedState(profile, fetus), level: levels.get(fetus) ?? 1 }]));
  const sharedOrgan = (a, b) => {
    const organ = getOrganOfFetus(pregnant, a);
    return organ && organ.state === 'active' && organ.embryoIds.length > 1 && organ === getOrganOfFetus(pregnant, b) ? organ : null;
  };
  const intents = [];
  for (const actor of shuffleList(live)) {
    const self = states.get(actor);
    if (Math.random() >= getRivalryChance(self, self.level, away)) continue;
    const neighbors = shuffleList(getSpatialNeighbors(fetuses, actor).filter((other) => states.has(other)));
    if (!neighbors.length) continue;
    const strength = getAttack(self);
    let intent = null;
    if (self.hasNeed && self.R < 1) {
      const milkTarget = fed.has(actor) && neighbors.find((other) => fed.has(other));
      const shareTarget = neighbors.find((other) => sharedOrgan(actor, other));
      if (milkTarget) intent = { actor, target: milkTarget, kind: 'steal', resource: 'milk', strength };
      else if (shareTarget) intent = { actor, target: shareTarget, kind: 'steal', resource: 'share', strength, organId: sharedOrgan(actor, shareTarget).id };
    }
    if (!intent && self.health >= 40) {
      const weak = neighbors.find((other) => states.get(other).R < 1 && self.R > states.get(other).R && ((fed.has(actor) && fed.has(other)) || sharedOrgan(actor, other)));
      const pressed = neighbors.find((other) => {
        const organ = getOrganOfFetus(pregnant, other);
        return organ?.compressedBy && Number(organ.compressedBy) !== Number(actor.embryoId);
      });
      if (weak) intent = { actor, target: weak, kind: 'give', resource: fed.has(actor) && fed.has(weak) ? 'milk' : 'share', strength };
      else if (pressed) intent = { actor, target: pressed, kind: 'protect', resource: 'organ', strength };
    }
    if (!intent) {
      const roll = Math.random();
      const interaction = self.level >= 3 ? (roll < 0.5 ? 'shove' : 'kick') : (roll < 0.4 ? 'kick' : roll < 0.7 ? 'shove' : 'cuddle');
      const target = neighbors[0];
      const organ = getOrganOfFetus(pregnant, target);
      intent = { actor, target, kind: interaction === 'shove' ? 'press' : 'physical', resource: 'body', interaction, strength: self.F, organId: interaction === 'shove' && organ ? organ.id : undefined };
    }
    intents.push(intent);
  }
  const cap = getDailyRivalryCap(live.length);
  const ranked = shuffleList(intents).sort((a, b) => states.get(b.actor).S - states.get(a.actor).S).slice(0, cap);
  for (const intent of arbitrateIntents(ranked, Math.random)) executeSiblingIntent(profile, fetuses, intent, states, at);
}

/** 两胎之间搬一笔子宫乳（一日需求为单位）：供需比与健康收支照搬动后的 R 重算一次 */
function transferBroodMilk(profile, from, to, amount) {
  const pregnant = profile.pregnant;
  const ledger = getUterineMilkLedger(pregnant);
  const eff = clampNumber(pregnant.effectivePregnantDays, 0, 9999, 0);
  for (const [fetus, sign] of [[from, -1], [to, 1]]) {
    const demand = getBroodMilkDemand(profile, fetus, 1, eff);
    if (!(demand > 0)) continue;
    const ratio = Number.isFinite(Number(ledger.ratios[fetus.embryoId])) ? Number(ledger.ratios[fetus.embryoId]) : 1;
    const adapt = getFetusMilkAdapt(profile, fetus);
    const next = getMilkRatio((ratio * demand) / adapt + sign * amount, demand, adapt);
    ledger.ratios[fetus.embryoId] = Math.round(next * 10000) / 10000;
    setFetusHealthPoints(fetus, (Number(fetus.health) || 0) + getMilkHealthDelta(next) - getMilkHealthDelta(ratio));
  }
}

function getBroodMilkSnapshot(profile, fetus) {
  const ledger = getUterineMilkLedger(profile.pregnant);
  const demand = getBroodMilkDemand(profile, fetus, 1, clampNumber(profile.pregnant.effectivePregnantDays, 0, 9999, 0));
  const ratio = Number.isFinite(Number(ledger.ratios[fetus.embryoId])) ? Number(ledger.ratios[fetus.embryoId]) : 1;
  // 以原始乳量计：有效需求 D / adapt，实得 R × D / adapt，让／抢乳公式里的比值即为 R
  const adapt = getFetusMilkAdapt(profile, fetus);
  return { demand: demand / adapt, got: (ratio * demand) / adapt, adapt };
}

/** 执行一笔已裁定的意图；失败不扣健康、零转移不记成功 */
function executeSiblingIntent(profile, fetuses, intent, states, at) {
  const { actor, target } = intent;
  const self = states.get(actor);
  const other = states.get(target);
  const pregnant = profile.pregnant;
  const remember = (a, b, kindA, kindB) => {
    recordFetalMemory(profile, a, Number(b.embryoId), kindA, at);
    if (kindB) recordFetalMemory(profile, b, Number(a.embryoId), kindB, at);
  };
  if (intent.kind === 'steal') {
    if (Math.random() >= getStealWill(self, other) || Math.random() >= getStealSuccess(self, other)) return;
    if (intent.resource === 'milk') {
      const a = getBroodMilkSnapshot(profile, actor);
      const b = getBroodMilkSnapshot(profile, target);
      const amount = getMilkStealAmount({ actorDemand: a.demand, actorGot: a.got, actorS: self.S, targetDemand: b.demand, targetGot: b.got });
      if (amount > 1e-9) {
        transferBroodMilk(profile, target, actor, amount);
        remember(actor, target, 'stoleFood', 'robbedBy');
      }
      return;
    }
    const organ = getOrganOfFetus(pregnant, actor);
    if (organ && shiftSupplyShare(organ, fetuses, actor)) remember(actor, target, 'stoleFood', 'robbedBy');
    return;
  }
  if (intent.kind === 'give') {
    if (!canGiveFood(self, other) || Math.random() >= getGiveChance(self, other)) return;
    const before = Number(target.health) || 0;
    if (intent.resource === 'milk') {
      const a = getBroodMilkSnapshot(profile, actor);
      const b = getBroodMilkSnapshot(profile, target);
      const amount = getMilkGiveAmount({ giverDemand: a.demand, giverGot: a.got, takerDemand: b.demand, takerGot: b.got });
      if (!(amount > 1e-9)) return;
      transferBroodMilk(profile, actor, target, amount);
    } else {
      const organ = getOrganOfFetus(pregnant, actor);
      const shareBefore = organ ? getSupplyShare(target, organ) : 0;
      if (organ) evenSupplyShare(organ, fetuses, actor, target);
      if (!organ || getSupplyShare(target, organ) <= shareBefore) return;
    }
    remember(actor, target, 'sharedFood', 'fedBy');
    if (before <= 10 && (Number(target.health) || 0) > 10) recordFetalMemory(profile, target, Number(actor.embryoId), 'savedBy', at);
    return;
  }
  if (intent.kind === 'protect') {
    if (Math.random() >= getGiveChance(self, other)) return;
    const organ = getOrganOfFetus(pregnant, target);
    if (!organ?.compressedBy) return;
    releaseCompression(organ);
    remember(actor, target, 'protected', 'protectedBy');
    return;
  }
  settleSiblingRivalry(profile, fetuses, actor, target, intent.interaction, at, true);
}

/** 吃不饱的胎敲得勤：母亲供养那一侧（饿、渴、衍生需求）到满／爆或这一胎供给很差 ×3，偏缺或供给略差 ×1.5 */
function getKnockMotive(profile, fetus) {
  const need = getMaternalSupplyNeedLevel(profile);
  const supply = getFetusSupplyFactor(profile, fetus);
  if (['满', '爆'].includes(need) || supply < 0.7) return 3;
  if (need === '高' || supply < 0.9) return 1.5;
  return 1;
}

// ── 1.7.2 卵胎生：卵黄动态消耗、宫内破壳、子宫乳、伴生卵 ─────────
// 帐本放在 pregnant.uterineMilk（不加胎儿栏位）：settledTo 结算到的母体有效孕日、ratios 各幼体当段供需比、
// window 本段六小时敲壁已用额度、crisis 相残危机（只记不执行）
const OVOVIVI_TYPE = '卵胎生';
const isOvoviviFetus = (fetus) => String(fetus?.embryoType || '') === OVOVIVI_TYPE;

function usesBroodRoute(pregnant, fetus) {
  if (isOvoviviFetus(fetus)) return true;
  const organ = getOrganOfFetus(pregnant, fetus);
  return organ?.kind === 'yolk' && (organ.state === 'depleted' || organ.integrity <= 0);
}

function getUterineMilkLedger(pregnant) {
  const ledger = pregnant.uterineMilk && typeof pregnant.uterineMilk === 'object' ? pregnant.uterineMilk : {};
  if (!ledger.ratios || typeof ledger.ratios !== 'object') ledger.ratios = {};
  pregnant.uterineMilk = ledger;
  return ledger;
}

function getOwnDays(pregnant, fetus, maternalDays = Number(pregnant?.effectivePregnantDays) || 0) {
  return Math.max(0, maternalDays - clampNumber(fetus?.conceivedAtDays, 0, 9999, 0));
}

// 逐日切段时当段对应的故事分钟（快进跨好几天时各天各用当天的活动档）；平常就是现在
let broodClockMinutes = null;
let broodEffectiveDays = null;

/** 当天的活动档（与胎动、鏡頭外事件同一个故事日结果） */
function getBroodActivityLevel(profile, fetus) {
  const stressCap = Math.max(1, getPsyStressInitByLevel(profile.base?.psyStressLevel) * 2);
  return getFetalDailyActivity(fetus, {
    storyDay: Math.floor((broodClockMinutes ?? wombClockMinutes) / 1440),
    effectiveDays: broodEffectiveDays ?? (Number(profile.pregnant?.effectivePregnantDays) || 0),
    stressRatio: clampNumber(profile.base?.psyStress, 0, stressCap, 0) / stressCap,
  });
}

/** 自己的卵黄见底、整殼还完整（同殼多黄先见底，或强效固膜撑住）：在卵膜里等破殼 */
function isWaitingInShell(pregnant, fetus) {
  if (!usesBroodRoute(pregnant, fetus)) return false;
  const organ = getOrganOfFetus(pregnant, fetus);
  return organ?.kind === 'yolk' && organ.state === 'active' && !(Number(organ.reserve) > YOLK_EPSILON);
}

/** 吃子宫乳的幼体：宫内孵出、仍在宫腔（没进产道）、不是被包着的内胎 */
function getMilkFedFetuses(pregnant) {
  const all = Array.isArray(pregnant?.fetuses) ? pregnant.fetuses : [];
  return all.filter((fetus) => isImplantedFetus(fetus) && !getEnclosingHost(fetus, all)
    && isHatchedInUtero(pregnant, fetus) && getDescentStage(fetus) < 1);
}

/** 这一胎所在那颗卵（同 sacId 的卵胎生成员；独立卵就是自己） */
function getOvoviviShell(pregnant, fetus) {
  const all = Array.isArray(pregnant?.fetuses) ? pregnant.fetuses : [];
  const sac = getSacId(fetus);
  return sac ? all.filter((other) => usesBroodRoute(pregnant, other) && getSacId(other) === sac) : [fetus];
}

/**
 * 整颗卵孵出：先按实际同殼成员互记 sharedShell，再清 sacId、卵黄归零、胎膜一起破（不算母亲破水）。
 * 1.7.5：sacId 清掉前按殼登记候选残膜（孵化有效孕日）；殼内液原量等量移入宫腔池，再按正常量占比写回（守恒、不外漏）
 */
function hatchOvoviviShell(profile, members, at, effectiveDays = null) {
  if (members.length > 1) {
    for (const fetus of members) {
      for (const other of members) if (other !== fetus) recordFetalMemory(profile, fetus, Number(other.embryoId), 'sharedShell', at);
    }
  }
  const pregnant = profile.pregnant;
  const sac = getSacId(members[0]);
  const shellKey = sac ? `s${sac}` : `e${Number(members[0]?.embryoId)}`;
  const hatchedAtDays = Number.isFinite(Number(effectiveDays)) ? Number(effectiveDays) : clampNumber(pregnant.effectivePregnantDays, 0, 9999, 0);
  materializeFluidShares(profile, members);
  registerAfterbirthCandidate(pregnant, { id: `eggMembrane:${shellKey}`, type: 'eggMembrane', hatchedAtDays });
  // 最近一次宫内孵化的有效孕日：宫腔液「孵后正在补充」的旁注看它（候选膜进第三产程会定级移除，不能靠它）
  pregnant.lastHatchedAtDays = Math.max(Number(pregnant.lastHatchedAtDays) || 0, hatchedAtDays);
  hatchYolkShell(pregnant, members);
  rebalanceFluidPool(profile, 'cavity');
}

/** 母体每段供乳能力 K（营养 × 活力 × 延产，夹 0.25～1.35） */
export function getCoreActivity(profile) {
  const base = profile.base || {};
  const cap = Math.max(1, getVitalityInitByLevel(base.vitalityLevel));
  return getMaternalActivity({
    vitalityRatio: clampNumber(base.vitality, 0, 9999, cap) / cap,
    nutritionLevel: getMaternalSupplyNeedLevel(profile), psyStress: base.psyStress ?? 0,
    psyStressCap: Math.max(1, getPsyStressInitByLevel(base.psyStressLevel) * 2),
  });
}

function getMaternalMilkCapacity(profile) {
  const base = profile.base || {};
  const vitalityCap = Math.max(1, getVitalityInitByLevel(base.vitalityLevel));
  return getMilkCapacity({
    nutrition: getMilkNutritionFactor(getMaternalSupplyNeedLevel(profile)),
    vitality: getMilkVitalityFactor(clampNumber(base.vitality, 0, 9999, vitalityCap) / vitalityCap),
    extension: String(base.stage || '') === '延产期' ? getMilkExtensionFactor(base.days) : 1,
  });
}

/**
 * 母体子宫乳适应性（零新栏位，即时推）：代孕看母体本身是否卵胎生分同胚／异胚；
 * 非代孕时母体非卵胎生为混种异胚，母体卵胎生再分母胎单一相同纯种与含异族混血
 */
export function getFetusMilkAdaptation(profile, fetus) {
  const base = profile?.base || {};
  const motherOvovivi = fetus?.keptMotherOvovivi === true || getEmbryoTypeByRace(base.race, base.bloodline) === OVOVIVI_TYPE;
  const motherParts = getWeightedRaceParts(base.race, base.bloodline);
  const fetusParts = getWeightedRaceParts(fetus?.race, fetus?.bloodline);
  const pure = motherParts.length === 1 && fetusParts.length === 1 && motherParts[0].name === fetusParts[0].name;
  return getMilkAdaptation({ surrogate: Boolean(fetus?.provider), motherOvovivi, pure });
}

function getFetusMilkAdapt(profile, fetus) {
  return getFetusMilkAdaptation(profile, fetus).factor;
}

/** 子宫乳的一胎需求（Δd 有效孕日） */
function getBroodMilkDemand(profile, fetus, days, maternalDays) {
  const own = getOwnDays(profile.pregnant, fetus, maternalDays);
  return getMilkDemand({
    growthDemand: getGrowthDemand(own, getFetusGrowthShape(profile, fetus), OVOVIVI_TYPE),
    weight: fetus.weight,
    activity: getActivityFactor(getBroodActivityLevel(profile, fetus)),
    days,
  });
}

function setFetusHealthPoints(fetus, value) {
  normalizeFetalHealthFields(fetus);
  fetus.health = clampNumber(value, 0, 100, 50);
}

/** 强效保胎／固膜（strong）撑住整殼：轻、中档不挡自然破殼 */
function isStrongMembraneHold(profile, organs, at) {
  if (getActiveReproEffect(profile, 'amnion', at)?.strength !== 'strong') return false;
  return Math.min(...organs.map((organ) => clampNumber(organ.integrity, 0, 1, 1))) > 0.5;
}

// 段内所有成员均处于同一个自身有效日及故事日，需求为常数，耗尽点可直接求得。
function planYolkSpan(profile, from, limit) {
  const pregnant = profile.pregnant;
  const drains = [];
  let end = limit;
  for (const organ of getNutrients(pregnant)) {
    if (organ.kind !== 'yolk' || organ.state !== 'active' || !(Number(organ.reserve) > YOLK_EPSILON)) continue;
    const members = pregnant.fetuses.filter(f => organ.embryoIds.includes(Number(f.embryoId)) && isImplantedFetus(f));
    if (!members.length || !members.every(f => usesBroodRoute(pregnant, f)) || members.some(f => Number(f.conceivedAtDays) > from + 1e-9)) continue;
    let rate = 0;
    for (const fetus of members) {
      const own = getOwnDays(pregnant, fetus, from);
      const age = Math.floor(own + 1e-9);
      end = Math.min(end, from + age + 1 - own);
      rate += getYolkDemand(age, age + 1, {
        shape: getFetusGrowthShape(profile, fetus), embryoType: OVOVIVI_TYPE, weight: fetus.weight,
        activity: getActivityFactor(getBroodActivityLevel(profile, fetus)),
      });
    }
    rate /= members.length;
    if (rate > 0) {
      end = Math.min(end, from + Number(organ.reserve) / rate);
      drains.push({ organ, rate });
    }
  }
  return { drains, end };
}

// 同黄只建一笔沉积计划，先找到全窝最早储满点，切段后再统一写回。
function planEggDeposits(profile, from, limit, budget) {
  const pregnant = profile.pregnant;
  const deposits = [];
  let end = limit;
  for (const organ of getNutrients(pregnant)) {
    if (organ.kind !== 'yolk' || organ.state !== 'active' || organ.integrity <= 0) continue;
    const members = pregnant.fetuses.filter(f => f.embryoType === '卵生' && organ.embryoIds.includes(f.embryoId)
      && budget.shareFactors.has(f.embryoId)).map(f => ({
      embryoId: f.embryoId, ownDays: getOwnDays(pregnant, f, from), days: limit - from,
      shape: getFetusGrowthShape(profile, f), quality: getOrganQuality(f), shareFactor: budget.shareFactors.get(f.embryoId),
    }));
    if (!members.length) continue;
    const result = settleEggDeposition({ reserve: organ.reserve, members, care: getPrenatalCareKey(pregnant, profile.belief) });
    if (result.fullAt > 1e-9) end = Math.min(end, from + result.fullAt);
    deposits.push({ organ, reserve: result.reserve, members });
  }
  return { end, deposits };
}

function repairEggs(profile, from, days) {
  const pregnant = profile.pregnant;
  const seen = new Set();
  for (const fetus of pregnant.fetuses) {
    if (seen.has(fetus) || isOvoviviFetus(fetus) || getOrganOfFetus(pregnant, fetus)?.kind !== 'yolk'
      || usesBroodRoute(pregnant, fetus)) continue;
    const unit = getDeliveryUnit(pregnant.fetuses, fetus, pregnant);
    unit.forEach(f => seen.add(f));
    const shell = getEggDetails(profile, unit, from);
    if (!shell.started || shell.integrity >= 1) continue;
    const result = getNaturalShellRepair({ ...shell, days, care: getPrenatalCareKey(pregnant, profile.belief),
      inLabor: LABOR_STAGES.includes(profile.base.stage) || profile.base.stage === '产兆前驱' });
    for (const member of unit) getOrganOfFetus(pregnant, member).integrity = result.integrity;
  }
}

function resolveHatching(profile, at, effectiveDays = null) {
  const pregnant = profile.pregnant;
  const all = pregnant.fetuses;
  // 破殼检查：整殼的卵黄都见底（自然），或卵膜完整度／胎膜耐久归零（提前破膜）
  const seen = new Set();
  for (const fetus of all) {
    if (!usesBroodRoute(pregnant, fetus) || !isImplantedFetus(fetus) || seen.has(fetus) || isHatchedInUtero(pregnant, fetus)) continue;
    const shell = getOvoviviShell(pregnant, fetus);
    shell.forEach((member) => seen.add(member));
    const organs = [...new Set(shell.map((member) => getOrganOfFetus(pregnant, member)).filter((organ) => organ?.kind === 'yolk'))];
    if (!organs.length) continue;
    const drained = organs.every((organ) => !(Number(organ.reserve) > YOLK_EPSILON));
    const broken = (isOvoviviFetus(fetus) && organs.some((organ) => clampNumber(organ.integrity, 0, 1, 1) <= 0))
      || shell.some((member) => Number(member.amnionDurability) <= 0);
    // 强效固膜生效且整殼完整度 > 0.5：卵黄见底也不自然溶膜，转入殼内待破；停药或失效后下个结算点照常破殼
    const membranes = isOvoviviFetus(fetus) ? organs : shell.map(member => ({
      integrity: clampNumber(member.amnionDurability, 0, 100, 100) / 100,
    }));
    const held = drained && !broken && isStrongMembraneHold(profile, membranes, at);
    if (broken || (drained && !held)) hatchOvoviviShell(profile, shell, at, effectiveDays);
  }
}

/** 快照已扣除其他器官占用的额度，乳养只乘一次母体供乳倍率。 */
function settleMilkSpan(profile, budget, days) {
  const ledger = getUterineMilkLedger(profile.pregnant);
  const supply = budget.milkBudget * getMaternalMilkCapacity(profile);
  const entries = budget.milk.map(({ fetus, demand }) => ({
    demand,
    competition: getMilkCompetition({ weight: fetus.weight, activity: getActivityFactor(getBroodActivityLevel(profile, fetus)), health: fetus.health }),
    adapt: getFetusMilkAdapt(profile, fetus),
  }));
  const got = distributeMilk(entries, supply);
  const ratios = {};
  budget.milk.forEach(({ fetus }, i) => {
    const ratio = getMilkRatio(got[i], entries[i].demand, entries[i].adapt);
    if (ratio === null) return;
    ratios[fetus.embryoId] = Math.round(ratio * 10000) / 10000;
    setFetusHealthPoints(fetus, (Number(fetus.health) || 0) + getMilkHealthDelta(ratio) * days);
  });
  ledger.ratios = ratios;
}

/** 一颗伴生卵的实际份量 B：原持有者当前生长比例 × 种族的伴生卵份量 */
function getCompanionEggPortion(profile, holder) {
  const own = getOwnDays(profile.pregnant, holder);
  return getFetalGrowth(own, getFetusGrowthShape(profile, holder)) * getCompanionEggBulk(holder?.race, holder?.bloodline, holder);
}

/** 一颗伴生卵的原始份量 eggBulk（不乘成长）：健康收益看这个 */
function getCompanionEggRawBulk(holder) {
  return getCompanionEggBulk(holder?.race, holder?.bloodline, holder);
}

/** 当场吃下一颗：扣原持有者一颗，回复 clamp(eggBulk × 100, 4, 18) 健康、按 25% 换回胎重（单胎上限 3） */
function eatCompanionEgg(profile, eater, holder) {
  const bulk = getCompanionEggPortion(profile, holder);
  holder.companionEggCount = Math.max(0, getCompanionEggCount(holder) - 1);
  setFetusHealthPoints(eater, Math.min(100, (Number(eater.health) || 0) + getEggHealthGain(getCompanionEggRawBulk(holder))));
  const growth = getFetalGrowth(getOwnDays(profile.pregnant, eater), getFetusGrowthShape(profile, eater));
  const gain = getEggWeightGain(bulk, growth, getFetalBulkRatioByRace(eater?.race, eater?.bloodline));
  if (gain > 0) eater.weight = Math.round(Math.min(3, clampNumber(eater.weight, 0.33, 3, 1) + gain) * 1000) / 1000;
}

/** 补食用的手足快照：供需比、健康、胎重、活动 */
function getFeedState(profile, fetus) {
  const ratio = getBroodSupplyRatio(profile, fetus);
  return getRivalryState({ ratio, health: Number(fetus.health) || 0, weight: clampNumber(fetus.weight, 0.33, 3, 1), level: getBroodActivityLevel(profile, fetus) });
}

/** 当段实得供养 ÷ 需求：吃子宫乳的读分乳后供需比，殼里等待的算 0，其余读器官供给 */
function getBroodSupplyRatio(profile, fetus) {
  const pregnant = profile.pregnant;
  if (isHatchedInUtero(pregnant, fetus)) {
    const ratio = Number(getUterineMilkLedger(pregnant).ratios[fetus.embryoId]);
    return Number.isFinite(ratio) ? ratio : 1;
  }
  if (isWaitingInShell(pregnant, fetus)) return 0;
  return getFetusSupplyFactor(profile, fetus);
}

// ── 1.7.5 孕液：分池、目标 T、逐段结算、封闭度与产后组织候选 ─────────────
// 分池骨架在 gestation_pools.js（宫内孵出看器官，不看母体种族）；这里加个体倾向与供养算目标，
// 并在推进时逐段结算：固定参数段用闭式解，故事整点为取样边界，事件（孵化、转殼、破膜、娩出）当场改组。

/** 当段供养倍率的原值：殼内液 1；子宫乳读分乳后供需比 R（缺资料 null）；胎盘与共生核读器官实得供养倍率 */
function getFetusFluidSupply(profile, fetus, medium, budget) {
  if (medium === 'egg') return 1;
  if (medium === 'uterineMilk') {
    const ratio = Number(profile.pregnant?.uterineMilk?.ratios?.[fetus.embryoId]);
    return Number.isFinite(ratio) ? ratio : null;
  }
  return getFetusSupplyFactor(profile, fetus, budget());
}

/**
 * 胎盘供应羊水的修正（v175 补充，使用者定案）：拆成分摊 C 与胎盘本身 P，见 getPlacentaFluidSupply。
 * 胎转卵生未转殼沿用储备补偿（储备的供养倍率与压迫减轻），补偿只折进 P 一次。不是胎盘供应的回 null，照原公式
 */
function getPlacentaFluidFactor(profile, fetus, budget) {
  const organ = getOrganOfFetus(profile.pregnant, fetus);
  if (organ?.kind !== 'placenta') return null;
  const share = budget().shareFactors.get(Number(fetus.embryoId));
  const { parts } = getOrganSupply(profile, fetus, organ, { shareFactor: share });
  let compressed = parts.compressed;
  let boost = 1;
  if (fetus.embryoType === '胎转卵生') {
    const storage = getStorageModifiers(fetus.shellReserve);
    compressed = 1 - (1 - parts.compressed) * storage.compression;
    boost = storage.supply;
  }
  return getPlacentaFluidSupply({
    share: parts.overload, crowding: parts.crowding, efficiency: parts.efficiency, integrity: parts.integrity,
    placement: parts.placement, compressed, boost,
  });
}

/** 液量目标的供养修正：胎盘羊水走拆分公式；殼内液、子宫乳、共生照原公式（夹限后开根号） */
function getMemberFluidSupplyFactor(profile, fetus, medium, budget) {
  if (medium === 'amniotic') {
    const placenta = getPlacentaFluidFactor(profile, fetus, budget);
    if (placenta !== null) return placenta;
  }
  return getFluidSupplyFactor(medium, getFetusFluidSupply(profile, fetus, medium, budget));
}

/** 本次妊娠识别码从着床起就要有（孕液倾向、产后组织乱数都靠它重播）；出生时沿用同一个 */
function ensurePregnancyKey(pregnant) {
  if (!pregnant || pregnant.pregnancyKey) return;
  const fetuses = Array.isArray(pregnant.fetuses) ? pregnant.fetuses : [];
  if (fetuses.some(isImplantedFetus)) pregnant.pregnancyKey = createChildId();
}

/**
 * 母体宫内的孕液池。每池：key、medium、curve、members（逐胎 { embryoId, normal, target, volume, estimated, targetFactor }）、
 * normal N、target T、volume V、ratio r（N 为零时 null）、supply（按 N 加权的供养修正）、ruptured、estimated。
 * targetFactor = 个体倾向 × √供养倍率，逐小时结算时乘当下的 N 得目标
 */
export function getGestationPools(profile, { withTarget = true } = {}) {
  const pregnant = profile?.pregnant;
  const skeleton = buildFluidPools(pregnant);
  if (!skeleton.length) return [];
  let snapshot = null;
  const budget = () => (snapshot ||= getNourishmentSnapshot(profile));
  return skeleton.map((pool) => {
    let normal = 0, target = 0, volume = 0, supplyWeight = 0, estimated = false;
    const members = pool.members.map((member) => {
      const supply = withTarget ? getMemberFluidSupplyFactor(profile, member.fetus, pool.medium, budget) : 1;
      const targetFactor = withTarget ? getFluidTendency(member.fetus, pregnant.pregnancyKey) * supply : 1;
      const own = member.stored ?? estimateFluidShare(pool, member);
      if (member.stored === null) estimated = true;
      normal += member.normal;
      target += member.normal * targetFactor;
      volume += own;
      supplyWeight += member.normal * supply;
      return { embryoId: member.embryoId, normal: member.normal, target: member.normal * targetFactor, volume: own,
        estimated: member.stored === null, targetFactor };
    });
    const result = {
      key: pool.key, medium: pool.medium, curve: pool.curve, members,
      normal, target, volume, ratio: getFluidRatio(volume, normal),
      supply: normal > 0 ? supplyWeight / normal : 1, ruptured: pool.ruptured, estimated,
    };
    if (withTarget && isCavityPoolRefilling(profile, result)) result.refilling = true;
    return result;
  });
}

/**
 * 「孵后正在补充」（主案 §3）：宫腔池、最近一次宫内孵化未满 1 有效孕日、V < 0.7N ≤ T、回补 a > 0 且外漏 k = 0。
 * 供应不足（T 不到 0.7N）或正在外漏时照实况显示偏少。进产程后有效孕日停走，仍照 V、T、k 判，补回 0.7N 即结束
 */
function isCavityPoolRefilling(profile, pool) {
  if (pool.medium !== 'uterineMilk' || !(pool.normal > 0)) return false;
  const pregnant = profile.pregnant || {};
  const hatched = Number(pregnant.lastHatchedAtDays);
  if (!Number.isFinite(hatched)) return false;
  if (clampNumber(pregnant.effectivePregnantDays, 0, 99999, 0) - hatched >= 1) return false;
  const floor = 0.7 * pool.normal;
  if (!(pool.volume < floor && floor <= pool.target)) return false;
  const stage = String(profile.base?.stage || '');
  const refill = getRefillRate(clampNumber(getGestationEffectiveSpeed(profile), 0, GESTATION_SPEED_MAX, 1), FLUID_LABOR_STAGES.has(stage));
  if (!(refill > 0)) return false;
  const seal = getCervicalSeal(profile) ?? 100;
  const pressure = clampNumber(profile.base?.uterinePressure, 0, 9999, 0) / Math.max(1, getUterinePressureCap(profile));
  return getLeakRate({ kind: 'cavity', seal, pressure, descent: getPresentingDescentFactor(profile) }) === 0;
}

/** 把这几胎还没存过的份额照估值写成实数（孵化、转殼、合池前先定下原量，免得改组后改按新曲线估） */
function materializeFluidShares(profile, fetuses) {
  const ids = new Set(fetuses.map((fetus) => Number(fetus?.embryoId)));
  for (const pool of buildFluidPools(profile?.pregnant)) {
    for (const member of pool.members) {
      if (ids.has(member.embryoId) && member.stored === null) member.fetus.fluidVolume = estimateFluidShare(pool, member);
    }
  }
}

/** 池内份额按成员正常量占比写回（总量守恒；全为零时均分）。没有这个池就不动 */
function rebalanceFluidPool(profile, key, total = null) {
  const pool = buildFluidPools(profile?.pregnant).find((item) => item.key === key);
  if (!pool || !pool.members.length) return;
  const sum = total ?? pool.members.reduce((acc, member) => acc + (member.stored ?? estimateFluidShare(pool, member)), 0);
  const normal = pool.members.reduce((acc, member) => acc + member.normal, 0);
  for (const member of pool.members) {
    member.fetus.fluidVolume = normal > 0 ? sum * member.normal / normal : sum / pool.members.length;
  }
}

/** 旧档与新胎补值（不发事件）：封闭度、液量缺值，与妊娠识别码 */
function ensureGestationFluidState(profile) {
  const pregnant = profile?.pregnant;
  if (!pregnant || typeof pregnant !== 'object') return;
  ensurePregnancyKey(pregnant);
  migrateGestationFluid(profile);
}

/** 本次妊娠的宫颈封闭度：没有怀孕回 null；旧档缺值按当前阶段补（孕期 100、前驱 60、第一产程 20、第二产程起 0） */
export function getCervicalSeal(profile) {
  const stage = String(profile?.base?.stage || '');
  if (!GESTATION_STAGES.includes(stage)) return null;
  const stored = Number(profile?.pregnant?.cervicalSeal);
  return Number.isFinite(stored) ? clampNumber(stored, 0, 100, 100) : getDefaultCervicalSeal(stage);
}

/** 第三产程已定级的待排项（孕期候选不算），按排出顺序；首项即当前项 */
export function getPendingAfterbirth(profile) {
  const list = Array.isArray(profile?.pregnant?.afterbirth) ? profile.pregnant.afterbirth : [];
  return sortAfterbirth(list.filter((item) => item && item.id && item.type && Number.isFinite(Number(item.severity)) && item.hatchedAtDays === undefined));
}

// ── 破膜一次涌出 ──

/** 一个胎囊的液池键（与 gestation_pools 一致） */
function getSacPoolKey(sac) {
  const lead = sac?.members?.[0];
  return lead ? getFluidPoolKey('amniotic', lead) : null;
}

/**
 * 羊膜由正耐久首次跨到 ≤ 0：对该池一次扣 30% 作初始涌出（自然磨穿、助产、强制破膜共用）。
 * before 是破之前各囊的耐久；已破过的囊、重复工具、共囊第二胎都不再扣。回传 [{ poolKey, amountMl }]
 */
function applyRuptureGush(profile, sacs, before) {
  const pregnant = profile?.pregnant;
  const gushes = [];
  const done = new Set();
  sacs.forEach((sac, index) => {
    if (!sac || !(Number(before[index]) > 0) || getSacDurability(sac) > 0) return;
    const key = getSacPoolKey(sac);
    if (!key || done.has(key)) return;
    done.add(key);
    const pool = buildFluidPools(pregnant).find((item) => item.key === key);
    if (!pool || pool.medium !== 'amniotic') return;
    let amount = 0;
    for (const member of pool.members) {
      // 破之前是完整囊：缺值按 N 估，不套已破的 0.3N
      const share = member.stored ?? member.normal;
      const lost = share * RUPTURE_GUSH_SHARE;
      member.fetus.fluidVolume = share - lost;
      amount += lost;
    }
    gushes.push({ poolKey: key, amountMl: Math.round(amount) });
    const round = getFluidRound(profile);
    for (const member of pool.members) if (!round.ruptureIds.includes(member.embryoId)) round.ruptureIds.push(member.embryoId);
    addFluidRoundAmount(profile, 'gush', { key, medium: pool.medium, embryoIds: pool.members.map((member) => member.embryoId) }, amount);
  });
  return gushes;
}

// ── 封闭度 ──

/** 这一段的封闭度阶段率与取时方式；延产期冻结 */
function getSealStageRate(stage, laborPhase) {
  if (stage === '延产期') return { rate: 0, real: false, frozen: true };
  if (stage === '第一产程') {
    const phase = ['潜伏期', '活跃期', '过渡期'].includes(laborPhase) ? laborPhase : '潜伏期';
    return { rate: SEAL_STAGE_RATES[phase], real: true };
  }
  if (stage === '第二产程' || stage === '第三产程') return { rate: 0, real: true, zero: true };
  return { rate: SEAL_STAGE_RATES[stage] ?? 0, real: SEAL_REAL_TIME_STAGES.has(stage) };
}

/** 先露胎下降阶段换成 d；没有先露胎取 0 */
function getPresentingDescentFactor(profile) {
  const pregnant = profile?.pregnant;
  if (!pregnant?.presentingEmbryoId && pregnant?.presentingEmbryoId !== 0) return 0;
  const fetus = (pregnant.fetuses || []).find((item) => item?.embryoId === pregnant.presentingEmbryoId);
  return fetus ? getDescentFactor(getDescentStage(fetus)) : 0;
}

const FLUID_LABOR_STAGES = new Set(LABOR_STAGES);
const FLUID_SETTLE_STAGES = new Set([...PREGNANCY_STAGES, '产兆前驱', ...LABOR_STAGES]);
/** 本段流出低于这个量不发事件（舍入噪声） */
const FLUID_LEAK_NOTICE_ML = 5;

// ── 1.7.5 第六阶段：封闭度额外损耗、低封闭度降低发动门槛、孕晚期早期松动风险（plan/v175-seal-risk.mjs、v175-seal-onset.mjs）──
const SEAL_STRAIN_STAGES = new Set(['孕中期', '孕晚期']);
/** 发动门槛折扣：封闭度低于 40 起算，到 0 时示警 0.5→0.3、发动 0.66→0.46；只在发动时钟已开放时用 */
const SEAL_ONSET_DISCOUNT = 0.2;
const SEAL_ONSET_DISCOUNT_FROM = 40;
/** 孕晚期时钟未开、封闭度低于 20：每有效孕日的独立发动危险率（封闭度 0 时 0.025） */
const SEAL_PRETERM_HAZARD_PER_DAY = 0.025;
const SEAL_PRETERM_FROM = 20;
const clipUnit = (value) => Math.max(0, Math.min(1, Number(value) || 0));

/** 同族、同孕龄、常态胎数（四舍五入至少 1）、标准胎重、种族基础耐性、无个人偏置的胎儿负担 */
export function getReferenceFetalDrain(profile) {
  const race = profile?.base?.race || '人类';
  const bloodline = profile?.base?.bloodline || null;
  // 混血母体：常态胎数、基础耐性、参考胎与母体都带同一血统，与同族胎量同一把尺
  const count = Math.max(1, Math.round(Number(getNormalLitterSize(race, bloodline)) || 1));
  const reference = {
    base: { race, bloodline, stage: profile?.base?.stage },
    bio: { breedTolerance: clampNumber(getMergedRacePhysiologyProfile(race, bloodline)?.breedTolerance, 0.1, 100, 1) },
    pregnant: { effectivePregnantDays: clampNumber(profile?.pregnant?.effectivePregnantDays, 0, 9999, 0), fetuses: [] },
  };
  // 物种改了胚型、但这一胎还照旧型怀着（keptMotherOvovivi）：同族常态也照旧型算
  const kept = (Array.isArray(profile?.pregnant?.fetuses) ? profile.pregnant.fetuses : []).some((item) => item?.keptMotherOvovivi === true);
  const fetus = { race, bloodline, fatherRace: race, embryoType: kept ? OVOVIVI_TYPE : getEmbryoTypeByRace(race, bloodline, bloodline), ...(kept ? { keptGrowthShape: 'even' } : {}), weight: 1, conceivedAtDays: 0 };
  return count * getFetusEnergyDrain(reference, fetus);
}

/**
 * 孕中、晚期每有效孕日的额外封闭度损耗 min(1, B + 0.45L + 0.2A)（K = 1）：
 * B＝实际胎儿负担对同族常态负担的超载；L＝低位或更低、可先露的最大当前胎量对母体单胎份量的超出；
 * A＝各羊水池超过正常量 1.3 倍的合计（共囊只算一次）。不存档，按当下状态算
 */
function getSealMechanicalStrain(profile) {
  const pregnant = profile?.pregnant;
  const none = { burden: 0, bulk: 0 };
  if (!pregnant || !Array.isArray(pregnant.fetuses) || !pregnant.fetuses.length) return none;
  const drain = clampNumber(pregnant.fetalEnergyDrain, 0, 9999, 0);
  const adjusted = drain / Math.max(1, getReferenceFetalDrain(profile) / 2.5);
  const burden = clipUnit((adjusted - 2.5) / 3) ** 2;
  const lowBulk = Math.max(0, ...pregnant.fetuses
    .filter((fetus) => fetus && !fetus.pendingImplantation && !getEnclosingHost(fetus, pregnant.fetuses) && getDescentStage(fetus) >= -1)
    .map((fetus) => getFetusBulk(profile, fetus)));
  const unit = Math.max(1, Number(getFetalBulkRatioByRace(profile?.base?.race, profile?.base?.bloodline)) || 1);
  const bulk = clipUnit((lowBulk / unit - 1) / 1.5);
  return { burden, bulk };
}

const excessAmnioticVolume = (volume, normal) => Math.max(0, volume - 1.3 * normal);
const combineSealStrain = ({ burden, bulk }, fluid) => Math.min(1, burden + 0.45 * bulk + 0.2 * fluid);

export function getSealStrain(profile) {
  const mechanical = getSealMechanicalStrain(profile);
  const excess = getGestationPools(profile, { withTarget: false }).filter((pool) => pool.medium === 'amniotic')
    .reduce((sum, pool) => sum + excessAmnioticVolume(pool.volume, pool.normal), 0);
  const fluid = clipUnit(excess / 800);
  return { ...mechanical, fluid, extra: combineSealStrain(mechanical, fluid) };
}

/** 发动时钟已开放时，低封闭度把示警与发动门槛各降 0.20 × clip((40 − S) / 40) */
export function getSealOnsetDiscount(profile, term = isTermOnsetStage(profile)) {
  if (!term) return 0;
  const seal = getCervicalSeal(profile);
  if (seal === null) return 0;
  return SEAL_ONSET_DISCOUNT * clipUnit((SEAL_ONSET_DISCOUNT_FROM - seal) / SEAL_ONSET_DISCOUNT_FROM);
}

/** 宫压示警（0.5）与自然发动（0.66）门槛，已扣封闭度折扣 */
function getOnsetPressureRatios(profile, term = isTermOnsetStage(profile)) {
  const discount = getSealOnsetDiscount(profile, term);
  return { warn: 0.5 - discount, onset: 0.66 - discount, discount };
}

/** 孕晚期时钟未开时，封闭度 seal 下每有效孕日的独立发动危险率 */
export function getSealPretermHazard(seal) {
  return SEAL_PRETERM_HAZARD_PER_DAY * clipUnit((SEAL_PRETERM_FROM - Number(seal)) / SEAL_PRETERM_FROM) ** 2;
}

/** 本轮可能带着开钟前危险量的阶段：推时中途跨进临产期、或时钟在孕晚期内开放，开钟前那段暴露照算 */
const SEAL_PRETERM_ROLL_STAGES = new Set(['孕晚期', '临产期', '逾期']);
/** 1.7.5 宫颈机能不全：孕中期与孕晚期（时钟未开）封闭度向下跨过这些门槛时示警 */
const SEAL_EARLY_WARNINGS = Object.freeze([40, 20]);

/** 孕中期或孕晚期时钟未开（会累积危险量、要示警的那段） */
function isEarlySealSpan(profile, stage, effectiveDays) {
  return stage === '孕中期' || (stage === '孕晚期' && getLaborClockDays(profile, effectiveDays) < TERM_START_DAYS);
}

/**
 * 宫颈提早松软的示警（只报这一轮跨过的最低一道）：体感进主线，后果进通知。
 * 孕中期松开就是流产，孕晚期是早产；保胎能减缓，已软化的收不回来
 */
function noticeEarlySealWarning(profile, female) {
  const outcome = profile?.__fluidClock?.outcome;
  const crossed = Array.isArray(outcome?.earlyCrossed) ? outcome.earlyCrossed : [];
  if (outcome) outcome.earlyCrossed = [];
  if (!crossed.length) return false;
  const mark = Math.min(...crossed);
  const stage = String(profile?.base?.stage || '');
  if (stage !== '孕中期' && stage !== '孕晚期') return false;
  const loss = stage === '孕中期' ? '流产' : '早产';
  const guarded = profile.immune?.miscarriage ? '（受到保护，暂时不会因此' + loss + '）' : '';
  profile.notify = { ...(profile.notify || {}), secondly: mark <= 20
    ? `${female}的宫颈已明显松软，随时可能${loss}${guarded}；保胎与休养只能减缓，软化的宫颈收不回来`
    : `${female}的宫颈提早变软了，有${loss}的风险${guarded}；保胎与休养能减缓软化` };
  noteNarrativeEvent(profile, mark <= 20
    ? `${female}下腹一阵阵往下坠，分泌物又多又稀、带着淡淡的粉色`
    : `${female}下腹有些坠胀，分泌物比平常多`);
  return true;
}

/**
 * 宫颈机能不全（孕中期）：宫颈无痛地松开，整个妊娠一起流掉（含未察觉的胎）。走既有流产结算：
 * 流产经验 +1、产后恢复天数照流产算、清空妊娠
 */
function miscarryFromCervix(profile, female, runtime) {
  const base = profile.base;
  const experience = profile.experience || {};
  experience.miscarriageExperience = clampNumber(experience.miscarriageExperience, 0, 999, 0) + 1;
  const recoveryDays = settlePostpartumRecoveryDays(profile, { miscarriage: true });
  markPregnancyLossLactation(profile);
  clearPregnancyState(profile);
  restorePregnancyPhysiology(profile, runtime || {});
  assignPostpartumRecoveryDays(profile, recoveryDays);
  base.stage = '产后恢复';
  base.days = 0;
  profile.experience = experience;
  profile.notify = { ...(profile.notify || {}), firstly: `${female}进入了产后恢复`, secondly: `${female}的宫颈提早松开，没怎么痛就流产了` };
  noteNarrativeEvent(profile, `${female}下腹坠胀、没怎么痛，下身却突然流出大量液体和血——流产了`);
}

/**
 * 推时结清后掷一次：本轮孕晚期（时钟未开）累积的危险量 ∫h 换成 1 − e^(−∫h)。
 * 终点已开钟也照掷（只算开钟前那段）；掷过就清零，同一轮不重复发动。
 * 流产免疫挡下；保胎按时钟打折；有效时间冻结时 ∫h 本来就不长。只进既有产兆前驱，不直接破水或进产程
 */
function maybeStartSealPretermOnset(profile, female, isHere, runtime = null) {
  const outcome = profile?.__fluidClock?.outcome;
  const late = Number(outcome?.pretermHazard) || 0;
  const mid = Number(outcome?.midHazard) || 0;
  if (outcome) { outcome.pretermHazard = 0; outcome.midHazard = 0; }
  const stage = String(profile?.base?.stage || '');
  // 孕中期只掷孕中期的暴露（松开＝流产）；推时中途跨进孕晚期以后，两段一起掷（松开＝早产）
  const hazard = stage === '孕中期' ? mid : SEAL_PRETERM_ROLL_STAGES.has(stage) ? late + mid : 0;
  if (!(hazard > 0)) return false;
  if (profile.immune?.miscarriage) return false;
  const chance = 1 - Math.exp(-hazard * (amnionProtection(profile)?.clockFactor ?? 1));
  if (!rollFromTop(chance)) return false;
  if (stage === '孕中期') {
    miscarryFromCervix(profile, female, runtime);
    return true;
  }
  enterProdromalStage(profile, female, stage, isHere
    ? `${female}宫颈一直松软下来，提前出现分娩前兆`
    : `${female}在场外宫颈松软，提前出现分娩前兆，已进入待产`, { cue: isHere });
  return true;
}

/**
 * 逐段结算孕液与封闭度（plan/V175_FLUID_PLAN.md §4、§5）。
 * spans 是生殖时间线这一轮的阶段跨度（真实分钟 + 有效孕日）；每段按故事整点切小段，段内参数固定，用闭式解。
 * 回补 a：孕期 = 有效孕速 / 24，进产程后 1/24；外漏 k 按实际小时；封闭度孕期读有效孕时、产兆前驱起读实际时数。
 * 回传 { leaked: Map(poolKey → mL), crossed: [门槛], refill }，并写回 fetus.fluidVolume 与 pregnant.cervicalSeal
 */
export function settleGestationFluid(profile, spans) {
  const pregnant = profile?.pregnant;
  const result = { leaked: new Map(), crossed: [], refill: 0, pretermHazard: 0, midHazard: 0, earlyCrossed: [] };
  if (!pregnant || typeof pregnant !== 'object') return result;
  const segments = (Array.isArray(spans) ? spans : []).filter((span) => FLUID_SETTLE_STAGES.has(span?.stage)
    && Number(span.toMinute) > Number(span.fromMinute));
  if (!segments.length) return result;
  ensureGestationFluidState(profile);
  const skeleton = buildFluidPools(pregnant);
  const factors = new Map();
  for (const pool of getGestationPools(profile)) for (const member of pool.members) factors.set(member.embryoId, member.targetFactor);
  const pressure = clampNumber(profile.base?.uterinePressure, 0, 9999, 0) / Math.max(1, getUterinePressureCap(profile));
  const drain = clampNumber(pregnant.fetalEnergyDrain, 0, 9999, 1);
  const descent = getPresentingDescentFactor(profile);
  const laborPhase = pregnant.laborPhase;
  // 产兆前驱起封闭度跟着分娩倍率走
  const laborSpeed = getLaborSpeed(profile);
  let prodromalLoss = 0;
  let seal = clampNumber(pregnant.cervicalSeal, 0, 100, getDefaultCervicalSeal(profile.base?.stage));
  const startSeal = seal;
  const volumes = skeleton.map((pool) => pool.members.reduce((sum, member) => sum + (member.stored ?? estimateFluidShare(pool, member)), 0));
  let lastNormals = skeleton.map((pool) => pool.members.map((member) => member.normal));
  const conceived = (member) => Math.max(0, Number(member.fetus?.conceivedAtDays) || 0);
  // 胎儿负担与位置沿用本段快照，羊水池则随每小时的回补和外流更新。
  const mechanical = segments.some((span) => SEAL_STRAIN_STAGES.has(span.stage)) ? getSealMechanicalStrain(profile) : null;
  for (const span of segments) {
    const from = Number(span.fromMinute);
    const to = Number(span.toMinute);
    const speed = Math.max(0, Number.isFinite(Number(span.gestationSpeed)) ? Number(span.gestationSpeed)
      : clampNumber(getGestationEffectiveSpeed(profile), 0, GESTATION_SPEED_MAX, 1));
    const labor = FLUID_LABOR_STAGES.has(span.stage);
    const effStart = Number.isFinite(Number(span.effectiveDaysStart)) ? Number(span.effectiveDaysStart) : clampNumber(pregnant.effectivePregnantDays, 0, 99999, 0);
    const effRate = labor ? 0 : speed / 1440;
    const sealRule = getSealStageRate(span.stage, span.laborPhase ?? laborPhase);
    const lossRate = sealRule.frozen ? 0 : getSealLossRate({ stageRate: sealRule.rate, pressure, drain, descent });
    const refill = getRefillRate(speed, labor);
    const strained = mechanical && SEAL_STRAIN_STAGES.has(span.stage) && !sealRule.frozen;
    const origin = Number.isFinite(Number(span.originMinute)) ? Number(span.originMinute) : from;
    let cursor = from;
    while (cursor < to - 1e-9) {
      const hourStart = Math.floor((cursor + 1e-7) / 60) * 60;
      const next = Math.min(to, hourStart + 60);
      const hours = (next - cursor) / 60;
      const effMid = effStart + (hourStart + 30 - origin) * effRate;
      let excess = 0;
      skeleton.forEach((pool, index) => {
        const normals = pool.members.map((member) => getFetusNormalFluid({
          curve: member.curve, ownDays: Math.max(0, effMid - conceived(member)), sacFactor: member.sacFactor,
          bulkRatio: member.bulkRatio, weight: member.weight,
        }));
        lastNormals[index] = normals;
        if (strained && pool.medium === 'amniotic') {
          excess += excessAmnioticVolume(volumes[index], normals.reduce((sum, n) => sum + n, 0));
        }
      });
      const extraPerHour = strained ? combineSealStrain(mechanical, clipUnit(excess / 800)) / 24 : 0;
      // 保胎：孕期封闭度流失（阶段率＋额外损耗）只剩几成，按这一小时中点有没有药效；不回升
      const guard = PREGNANCY_STAGES.includes(span.stage) ? (amnionProtection(profile, (cursor + next) / 2)?.sealFactor ?? 1) : 1;
      const sealPerHour = sealRule.zero ? 0 : (lossRate + extraPerHour) * (sealRule.real ? laborSpeed : speed) * guard;
      // 取样点是所在故事整点小时的中点：一次推 6 小时、分 6 次、或不规则分钟切，参数都一样
      const sealAtHour = sealRule.zero ? 0 : Math.min(100, seal + sealPerHour * (cursor - hourStart) / 60);
      const midSeal = Math.max(0, sealAtHour - sealPerHour * 0.5);
      // 封闭度：第二产程起归零；其余按阶段率与取时方式扣
      const nextSeal = sealRule.zero ? 0 : Math.max(0, seal - sealPerHour * hours);
      result.crossed.push(...getCrossedSealThresholds(seal, nextSeal));
      const early = isEarlySealSpan(profile, span.stage, effMid);
      if (span.stage === '产兆前驱') prodromalLoss += Math.max(0, seal - nextSeal);
      if (early) result.earlyCrossed.push(...SEAL_EARLY_WARNINGS.filter((mark) => seal >= mark && nextSeal < mark));
      seal = nextSeal;
      // 孕中期、孕晚期发动时钟未开：按有效孕日累积独立危险量（跨过开钟那一刻就停）；孕中期另记，松开是流产
      if (early) {
        const dose = getSealPretermHazard(midSeal) * hours * 60 * effRate;
        if (span.stage === '孕中期') result.midHazard += dose;
        else result.pretermHazard += dose;
      }
      skeleton.forEach((pool, index) => {
        const normals = lastNormals[index];
        const target = normals.reduce((sum, n, i) => sum + n * (factors.get(pool.members[i].embryoId) ?? 1), 0);
        const kind = pool.ruptured ? 'ruptured' : pool.medium === 'uterineMilk' ? 'cavity' : 'sealed';
        const leak = getLeakRate({ kind, seal: midSeal, pressure, descent });
        // 完整封装液（殼内液、完整羊膜）不外漏，照常回补
        const step = integrateFluidSpan({ volume: volumes[index], target, refill, leak, hours });
        volumes[index] = step.volume;
        result.refill += step.refill;
        if (step.leaked > 0) result.leaked.set(pool.key, (result.leaked.get(pool.key) || 0) + step.leaked);
      });
      cursor = next;
    }
  }
  // 按成员正常量占比写回；全为零时均分
  skeleton.forEach((pool, index) => {
    const normals = lastNormals[index];
    const sum = normals.reduce((acc, n) => acc + n, 0);
    pool.members.forEach((member, i) => {
      member.fetus.fluidVolume = sum > 0 ? volumes[index] * normals[i] / sum : volumes[index] / pool.members.length;
    });
  });
  pregnant.cervicalSeal = Math.round(seal * 1e6) / 1e6;
  // 本次前驱自然流失多少，憋回妊娠时照这个数补回；没有纪录的旧档不猜
  if (prodromalLoss > 0 && Number.isFinite(pregnant.prodromalSealLoss)) pregnant.prodromalSealLoss += prodromalLoss;
  result.startSeal = startSeal;
  result.pools = skeleton.map((pool) => ({ key: pool.key, medium: pool.medium, embryoIds: pool.members.map((m) => m.embryoId) }));
  return result;
}

// ── 1.7.5 第四阶段：同次推时按事件时点结算 ──
// 推时开头建 profile.__fluidClock（不存档）；孵化、转殼、破膜、娩出、换先露、分期切换前，先把孕液结清到事件时点，
// 事件后按新的池与供养算剩下的时间，不再拿段末状态套整段

function emptyFluidOutcome() {
  return { leaked: new Map(), crossed: [], refill: 0, pools: [], pretermHazard: 0, midHazard: 0, earlyCrossed: [] };
}

function beginFluidClock(profile, spans) {
  if (!profile) return;
  delete profile.__fluidClock;
  const list = (Array.isArray(spans) ? spans : []).filter((span) => Number(span?.toMinute) > Number(span?.fromMinute));
  if (!list.length || !profile.pregnant || !buildFluidPools(profile.pregnant).length) return;
  profile.__fluidClock = {
    spans: list, cursor: Number(list[0].fromMinute), end: Number(list.at(-1).toMinute), outcome: emptyFluidOutcome(),
    startSeal: null, segmentStart: null,
  };
}

function clipFluidSpans(spans, from, to) {
  const out = [];
  for (const span of spans) {
    const a = Math.max(from, Number(span.fromMinute));
    const b = Math.min(to, Number(span.toMinute));
    if (b > a + 1e-9) out.push({ ...span, fromMinute: a, toMinute: b, originMinute: Number.isFinite(Number(span.originMinute)) ? Number(span.originMinute) : Number(span.fromMinute) });
  }
  return out;
}

function mergeFluidOutcome(clock, part) {
  const into = clock.outcome;
  for (const [key, amount] of part.leaked) into.leaked.set(key, (into.leaked.get(key) || 0) + amount);
  into.crossed.push(...part.crossed);
  into.refill += part.refill;
  into.pretermHazard = (Number(into.pretermHazard) || 0) + (Number(part.pretermHazard) || 0);
  into.midHazard = (Number(into.midHazard) || 0) + (Number(part.midHazard) || 0);
  into.earlyCrossed = [...(into.earlyCrossed || []), ...(part.earlyCrossed || [])];
  for (const pool of part.pools || []) {
    const known = into.pools.find((item) => item.key === pool.key);
    if (!known) into.pools.push({ ...pool, embryoIds: [...pool.embryoIds] });
    else for (const id of pool.embryoIds) if (!known.embryoIds.includes(id)) known.embryoIds.push(id);
  }
  if (clock.startSeal === null && Number.isFinite(part.startSeal)) clock.startSeal = part.startSeal;
}

/** 把孕液与封闭度结清到故事分钟 minute（只往前走；没有时钟时不动） */
function settleFluidUntil(profile, minute) {
  const clock = profile?.__fluidClock;
  if (!clock || !profile.pregnant) return;
  const to = Math.min(clock.end, Number(minute));
  if (!(to > clock.cursor + 1e-9)) return;
  const spans = clipFluidSpans(applyLaborCutsToSpans(clock.spans, profile.__laborCuts), clock.cursor, to);
  clock.cursor = to;
  if (spans.length) mergeFluidOutcome(clock, settleGestationFluid(profile, spans));
}

const isLaborSpanStage = (stage) => stage === '产兆前驱' || LABOR_STAGES.includes(stage);

/** 产程里的第几小时（processLabor 的计时，从这轮第一段产兆前驱／产程跨度起算）换成故事分钟再结清 */
function settleFluidAtLaborHours(profile, hours) {
  const clock = profile?.__fluidClock;
  if (!clock) return;
  let left = Math.max(0, Number(hours) || 0);
  for (const span of clock.spans) {
    if (!isLaborSpanStage(span.stage)) continue;
    const length = (Number(span.toMinute) - Number(span.fromMinute)) / 60;
    if (left <= length + 1e-9) {
      settleFluidUntil(profile, Number(span.fromMinute) + Math.min(left, length) * 60);
      return;
    }
    left -= length;
  }
  settleFluidUntil(profile, clock.end);
}

function markFluidSegmentStart(profile, hours) {
  if (profile?.__fluidClock) profile.__fluidClock.segmentStart = hours;
}

function getFluidSegmentStart(profile) {
  const start = profile?.__fluidClock?.segmentStart;
  return Number.isFinite(start) ? start : null;
}

/** 推时结束：结清剩下的时间，收掉时钟，回传整轮合计（与 settleGestationFluid 同格式） */
function finishFluidClock(profile) {
  const clock = profile?.__fluidClock;
  if (!clock) return null;
  settleFluidUntil(profile, clock.end);
  delete profile.__fluidClock;
  return { ...clock.outcome, startSeal: clock.startSeal };
}

/**
 * 产程推进里的阶段、分期切点（processLabor 记的小时数）套回时间线跨度：产兆前驱与产程跨度首尾相接，
 * 按切点拆开，每块带上当时的 stage 与 laborPhase。没有切点就原样回传
 */
export function applyLaborCutsToSpans(spans, cuts) {
  if (!Array.isArray(cuts) || cuts.length === 0) return spans;
  const isLabor = (stage) => stage === '产兆前驱' || LABOR_STAGES.includes(stage);
  const out = [];
  let offset = 0;
  for (const span of spans) {
    if (!isLabor(span?.stage)) {
      out.push(span);
      continue;
    }
    const from = Number(span.fromMinute);
    const to = Number(span.toMinute);
    let cursor = from;
    while (cursor < to - 1e-9) {
      const hoursIn = offset + (cursor - from) / 60;
      let index = 0;
      for (let i = 0; i < cuts.length; i += 1) if (cuts[i].atHours <= hoursIn + 1e-9) index = i;
      const nextCut = cuts[index + 1];
      const end = nextCut ? Math.min(to, from + (nextCut.atHours - offset) * 60) : to;
      const stop = end > cursor + 1e-9 ? end : to;
      out.push({ ...span, fromMinute: cursor, toMinute: stop, originMinute: from, stage: cuts[index].stage || span.stage, laborPhase: cuts[index].phase });
      cursor = stop;
    }
    offset += (to - from) / 60;
  }
  return out;
}

/** 这一池有没有画面认得的成员（未察觉的胎不透露分池身份） */
function isPoolVisible(profile, embryoIds) {
  const fetuses = profile?.pregnant?.fetuses || [];
  return embryoIds.some((id) => isFetusKnownToCharacter(fetuses.find((fetus) => Number(fetus?.embryoId) === id)));
}

/** 没有时钟时（旧路径）：一次结算再发提示 */
function applyGestationFluidTick(profile, spans, female, tick = null) {
  const outcome = settleGestationFluid(profile, spans);
  noticeGestationFluid(profile, outcome, female, tick);
  return outcome;
}

// ── 1.7.5 第四阶段：本轮孕液摘要（工具批次为界）与外漏提示节流 ──

/** 外漏提示：累积够这个量才报；同一段流量下至少隔这么久（故事分钟）；流速变成 2 倍或一半以下另报 */
const FLUID_LEAK_NOTICE_INTERVAL_MINUTES = 60;
const FLUID_LEAK_RATE_CHANGE = 2;

let currentFluidBatch = null;
let fluidBatchSeq = 0;

/** 本批的孕液记录：批次变了就重开（resetAfterbirthRounds 开新批次） */
function getFluidRound(profile) {
  const batch = currentFluidBatch;
  let round = profile.fluidRound;
  if (!round || typeof round !== 'object' || (batch !== null && round.batch !== batch)) {
    round = { ...(batch !== null ? { batch } : {}), ruptureIds: [] };
    profile.fluidRound = round;
  }
  if (!Array.isArray(round.ruptureIds)) round.ruptureIds = [];
  return round;
}

/** 演出带上批次：同批才算同一轮（见红与破水合并），没有批次时照 10 秒窗 */
function setRoundCue(profile, type, options = {}) {
  return setVisualCue(profile, type, { ...options, ...(currentFluidBatch !== null ? { round: currentFluidBatch } : {}) });
}

/** 可见池的标签（可见序号；共囊「第1、2胎」）；整池都未察觉回 null */
function getFluidPoolLabel(profile, embryoIds) {
  const visible = (profile?.pregnant?.fetuses || []).filter(isFetusKnownToCharacter);
  const numbers = embryoIds.map((id) => visible.findIndex((fetus) => Number(fetus.embryoId) === Number(id)))
    .filter((index) => index >= 0).map((index) => index + 1).sort((a, b) => a - b);
  return numbers.length ? `第${numbers.join('、')}胎` : null;
}

/** 本批某来源加一笔：合计含全部池；分池只记看得见的池（不透露未察觉胎的身份） */
function addFluidRoundAmount(profile, source, pool, amount) {
  if (!(Math.abs(amount) > 1e-9)) return;
  const round = getFluidRound(profile);
  const section = round[source] && typeof round[source] === 'object' ? round[source] : (round[source] = { totalMl: 0, pools: {} });
  section.totalMl += amount;
  const label = getFluidPoolLabel(profile, pool.embryoIds || []);
  if (!label) return;
  const entry = section.pools[pool.key] || (section.pools[pool.key] = { label, medium: pool.medium, amountMl: 0 });
  entry.label = label;
  entry.amountMl += amount;
}

/** 推时的持续外漏写进本批摘要（不受提示节流影响） */
function recordFluidRoundOutcome(profile, outcome, tick) {
  for (const pool of outcome.pools || []) {
    const amount = outcome.leaked.get(pool.key) || 0;
    if (amount > 0) addFluidRoundAmount(profile, 'leak', pool, amount);
  }
  const hours = Math.max(0, Number(tick?.passedHours) || 0);
  if (hours > 0 && profile.fluidRound?.leak) profile.fluidRound.leak.hours = (Number(profile.fluidRound.leak.hours) || 0) + hours;
}

const roundMl = (value) => Math.round(value * 10) / 10;

/**
 * 手机本轮孕液摘要（plan/V175_PHASE4_API.md §1）：首湧、持续外漏、事件增减分开计；
 * pools 只列看得见的池，未察觉的只算进 totalMl。没有可报的回 null
 */
export function getFluidRoundSummary(profile) {
  const round = profile?.fluidRound;
  if (!round || typeof round !== 'object') return null;
  const section = (source) => {
    const raw = round[source];
    if (!raw || !(Math.abs(Number(raw.totalMl) || 0) > 1e-9)) return null;
    return {
      totalMl: roundMl(Number(raw.totalMl) || 0),
      pools: Object.entries(raw.pools || {}).map(([poolKey, entry]) => ({ poolKey, label: entry.label, medium: entry.medium, amountMl: roundMl(Number(entry.amountMl) || 0) })),
      ...(source === 'leak' && Number(raw.hours) > 0 ? { hours: Math.round(Number(raw.hours) * 1000) / 1000 } : {}),
    };
  };
  const out = { gush: section('gush'), leak: section('leak'), adjust: section('adjust'),
    ...(round.bloodyShow ? { bloodyShow: true } : {}), ...(round.bloodyRupture ? { bloodyRupture: true } : {}) };
  return out.gush || out.leak || out.adjust || out.bloodyShow ? out : null;
}

/** 推进结束时：封闭度门槛提示与见红（同批破水改带血）、本批摘要、持续外流提示（节流） */
function noticeGestationFluid(profile, outcome, female, tick = null) {
  const name = female || '她';
  const crossed = [...new Set(outcome.crossed)];
  const notes = [];
  if (crossed.includes(60)) notes.push('阴道分泌的黏液变多了');
  if (crossed.includes(40)) notes.push('内裤上见到少量带血丝的黏液（见红）');
  if (crossed.includes(0)) notes.push('宫颈黏液栓已完全脱落');
  if (notes.length) noteNarrativeEvent(profile, `${name}${notes.join('，')}`);
  const round = getFluidRound(profile);
  if (crossed.includes(40)) {
    round.bloodyShow = true;
    // 同一批已破水：不另演见红，把这次破水标成带血
    const cue = profile.visualCue;
    if (round.ruptureSeq && cue?.type === 'rupture' && cue.seq === round.ruptureSeq) {
      cue.payload = { ...(cue.payload || {}), bloody: true };
      round.bloodyRupture = true;
    } else {
      setRoundCue(profile, 'bloodyShow', { payload: { withRupture: false } });
    }
  }
  recordFluidRoundOutcome(profile, outcome, tick);
  noticeFluidLeak(profile, outcome, name, tick);
}

/** 外流量的定性：按这段时间每小时的量分三档 */
function describeLeakAmount(ml, hours) {
  const perHour = ml / Math.max(1, hours);
  if (perHour >= 60) return { amniotic: '破口处的羊水不断涌出', uterineMilk: '宫腔液大量从宫口流出', symbiotic: '孕育介质大量从宫口流出' };
  if (perHour >= 15) return { amniotic: '破口处的羊水继续流出', uterineMilk: '宫腔液从宫口持续流出', symbiotic: '孕育介质从宫口持续流出' };
  return { amniotic: '破口处仍有少量羊水渗出', uterineMilk: '宫口仍有少量宫腔液渗出', symbiotic: '宫口仍有少量孕育介质渗出' };
}

/** 正文：按来源（羊水、宫腔液、孕育介质）各给一句定性描述，同时外漏就分列；不写毫升数、不点名胎囊 */
function describeFluidLeakSources(pools, hours) {
  const byMedium = new Map();
  for (const entry of Object.values(pools || {})) {
    const medium = entry.medium === 'uterineMilk' || entry.medium === 'symbiotic' ? entry.medium : 'amniotic';
    byMedium.set(medium, (byMedium.get(medium) || 0) + (Number(entry.ml) || 0));
  }
  const order = ['amniotic', 'uterineMilk', 'symbiotic'];
  return order.filter((medium) => byMedium.get(medium) > 0)
    .map((medium) => describeLeakAmount(byMedium.get(medium), hours)[medium]).join('；');
}

/**
 * 持续外流的提示节流（plan/V175_PHASE4_API.md §2）：累积量存 pregnant.leakNotice，
 * 够 5 mL 且（破水后第一次、距上次满 60 故事分钟、或流速变 2 倍／降一半）才报，报的是自上次以来的合计
 */
function noticeFluidLeak(profile, outcome, name, tick) {
  const pregnant = profile.pregnant;
  if (!pregnant) return;
  const hours = Math.max(0, Number(tick?.passedHours) || 0);
  const now = Number.isFinite(Number(tick?.nowMinutes)) ? Number(tick.nowMinutes) : null;
  let total = 0;
  const raw = pregnant.leakNotice && typeof pregnant.leakNotice === 'object' ? pregnant.leakNotice : null;
  const notice = raw || { ml: 0, pools: {} };
  if (!notice.pools || typeof notice.pools !== 'object') notice.pools = {};
  for (const pool of outcome.pools || []) {
    const amount = outcome.leaked.get(pool.key) || 0;
    // 只算看得见的池：未察觉胎的外流不单独透露（手机摘要的合计另含全部）
    if (!(amount > 0) || !isPoolVisible(profile, pool.embryoIds)) continue;
    total += amount;
    {
      const entry = notice.pools[pool.key] || (notice.pools[pool.key] = { medium: pool.medium, ml: 0 });
      entry.ml += amount;
    }
  }
  if (!(total > 0) && !raw) return;
  notice.ml = (Number(notice.ml) || 0) + total;
  if (!Number.isFinite(Number(notice.since)) && now !== null) notice.since = now - hours * 60;
  const rate = hours > 0 ? total / hours : null;
  const last = Number(notice.lastRate);
  const first = !Number.isFinite(Number(notice.lastAt));
  const waited = now !== null && !first && now - Number(notice.lastAt) >= FLUID_LEAK_NOTICE_INTERVAL_MINUTES - 1e-6;
  const changed = rate !== null && !first && last > 0 && (rate >= last * FLUID_LEAK_RATE_CHANGE || rate <= last / FLUID_LEAK_RATE_CHANGE);
  const shown = Object.entries(notice.pools).sort((a, b) => b[1].ml - a[1].ml)[0];
  if (notice.ml >= FLUID_LEAK_NOTICE_ML && shown && (first || waited || changed || now === null)) {
    const [poolKey, entry] = shown;
    // 演出参数留毫升数（画面要量），正文只按来源定性，不写精确量
    setRoundCue(profile, 'gestationLeak', { payload: { poolKey, medium: entry.medium, amountMl: Math.round(entry.ml) } });
    const span = now !== null && Number.isFinite(Number(notice.since)) ? (now - Number(notice.since)) / 60 : hours;
    noteNarrativeEvent(profile, `${name}${describeFluidLeakSources(notice.pools, span)}`);
    pregnant.leakNotice = { ml: 0, pools: {}, ...(now !== null ? { since: now, lastAt: now } : {}), ...(rate !== null ? { lastRate: rate } : { lastRate: Number.isFinite(last) ? last : 0 }) };
    return;
  }
  pregnant.leakNotice = notice;
}

// ── 娩出、转殼与产后组织候选 ──

/** 第三产程候选或待排项：同一来源键只登记一次（重复孵化、重试、换楼重算不重复） */
function registerAfterbirthCandidate(pregnant, item) {
  if (!item) return false;
  if (!Array.isArray(pregnant.afterbirth)) pregnant.afterbirth = [];
  if (pregnant.afterbirth.some((existing) => existing?.id === item.id)) return false;
  pregnant.afterbirth.push(item);
  return true;
}

/** 既往宫腔负担 X：手术产、人工终止、自然流产（低权重代理） */
function getAfterbirthScar(profile) {
  const experience = profile?.experience || {};
  return getUterineScarFactor({
    surgical: experience.surgicalBirthExperience, abortion: experience.abortionExperience, miscarriage: experience.miscarriageExperience,
  });
}

function getAfterbirthPrevia(organ, pregnant) {
  return PREVIA_FACTOR[getPreviaGrade(getOrganPosition(organ, pregnant)) || 'none'] ?? 0;
}

/** 有判定就登记（留存与分级各掷一次，种子 = 本次妊娠识别码 + 来源键 + 用途） */
function registerResolvedAfterbirth(profile, id, source, factors) {
  const pregnant = profile.pregnant;
  if ((pregnant.afterbirth || []).some((item) => item?.id === id)) return null;
  const item = resolveAfterbirthItem({ id, source, factors, pregnancySeed: pregnant.pregnancyKey || '' });
  if (item) registerAfterbirthCandidate(pregnant, item);
  return item;
}

/** 殼的来源键：同殼按 sacId，独立卵按 embryoId */
function getShellSourceKey(fetus) {
  const sac = getSacId(fetus);
  return sac ? `s${sac}` : `e${Number(fetus?.embryoId)}`;
}

/**
 * 娩出前（器官解绑前）：最后一名相连胎儿带走时登记胎盘、共生核；带殼出生判碎殼；卵胎生带膜出生判破损残膜。
 * 共用判定：器官曾同时连着两胎以上（organ.sharedBirth 在先出生的那胎娩出时记下）；旧档无从还原就不加
 */
function registerDeliveryAfterbirth(profile, born) {
  const pregnant = profile.pregnant;
  if (!pregnant || !born.length) return;
  ensurePregnancyKey(pregnant);
  const X = getAfterbirthScar(profile);
  const bornIds = new Set(born.map((fetus) => Number(fetus.embryoId)));
  for (const organ of getNutrients(pregnant)) {
    const leaving = organ.embryoIds.filter((id) => bornIds.has(id));
    if (!leaving.length) continue;
    const shared = organ.embryoIds.length > 1 || organ.sharedBirth === true;
    if (organ.kind === 'yolk') continue;
    if (organ.embryoIds.length > leaving.length) {
      organ.sharedBirth = true;
      continue;
    }
    const C = shared ? 1 : 0;
    const L = getAfterbirthPrevia(organ, pregnant);
    if (organ.kind === 'placenta') registerResolvedAfterbirth(profile, `placenta:${organ.id}`, 'placenta', { X, L, C });
    else if (organ.kind === 'amorphous') {
      registerResolvedAfterbirth(profile, `symbioticCore:${organ.id}`, organ.state === 'detached' ? 'looseCore' : 'rootedCore', { X, L, C });
    }
  }
  // 殼与卵膜：同殼多黄只判一次（来源键相同）
  const seen = new Set();
  for (const fetus of born) {
    const organ = getOrganOfFetus(pregnant, fetus);
    if (organ?.kind !== 'yolk' || organ.state === 'depleted') continue;
    const key = getShellSourceKey(fetus);
    if (seen.has(key)) continue;
    seen.add(key);
    const shell = getShellOrgans(pregnant, fetus);
    const integrity = Math.min(...(shell.length ? shell : [organ]).map((item) => clampNumber(item.integrity, 0, 1, 1)));
    const D = getShellDamage(integrity);
    if (isOvoviviFetus(fetus)) registerResolvedAfterbirth(profile, `eggMembrane:${key}`, 'birthMembrane', { D, X });
    else registerResolvedAfterbirth(profile, `shellFragment:${key}`, 'shellFragment', { D, X });
  }
}

/**
 * 娩出时的液池去向：共池还有成员留在宫内，这几胎的份额留给他们（按正常量占比）；
 * 末胎离池时封装液随卵带走、游离液随胎排出（份额随胎儿物件一起离开，不另记外漏）
 */
function settleFluidOnDelivery(profile, born) {
  const pregnant = profile.pregnant;
  const bornSet = new Set(born);
  for (const pool of buildFluidPools(pregnant)) {
    const leaving = pool.members.filter((member) => bornSet.has(member.fetus));
    const staying = pool.members.filter((member) => !bornSet.has(member.fetus));
    if (!leaving.length || !staying.length) continue;
    const total = pool.members.reduce((sum, member) => sum + (member.stored ?? estimateFluidShare(pool, member)), 0);
    const normal = staying.reduce((sum, member) => sum + member.normal, 0);
    for (const member of staying) member.fetus.fluidVolume = normal > 0 ? total * member.normal / normal : total / staying.length;
    for (const member of leaving) member.fetus.fluidVolume = 0;
  }
}

/**
 * 胎转卵生成功转殼（commitConversions 前后包一层）：提交前读原胎盘位置并落下液量原值；
 * 提交后每个离壁的囊判一次转化残体，按原囊键保存；多余液体一次回收 V' = min(V, N_E)，回收不计外流
 */
export function commitConversionsWithFluid(profile, plan) {
  const pregnant = profile.pregnant;
  const converting = (plan?.conversions || []).filter((item) => item.result?.event?.type === 'convert');
  const before = converting.map(({ organ, list }) => ({
    list, key: getShellSourceKey(list[0]), L: getAfterbirthPrevia(organ, pregnant),
  }));
  for (const { list } of before) materializeFluidShares(profile, list);
  commitConversions(profile, plan);
  if (!before.length) return;
  const X = getAfterbirthScar(profile);
  ensurePregnancyKey(pregnant);
  for (const { list, key, L } of before) {
    if (!list.some((fetus) => getOrganOfFetus(pregnant, fetus)?.kind === 'yolk')) continue;
    registerResolvedAfterbirth(profile, `conversionRemnant:${key}`, 'conversionRemnant', { X, L });
    const ids = new Set(list.map((fetus) => Number(fetus.embryoId)));
    for (const pool of buildFluidPools(pregnant)) {
      const members = pool.members.filter((member) => ids.has(member.embryoId));
      if (!members.length || pool.medium !== 'egg') continue;
      const volume = members.reduce((sum, member) => sum + (member.stored ?? 0), 0);
      const normal = members.reduce((sum, member) => sum + member.normal, 0);
      const kept = Math.min(volume, normal);
      for (const member of members) member.fetus.fluidVolume = normal > 0 ? kept * member.normal / normal : kept / members.length;
    }
  }
}

/** 进第三产程：宫内孵化的候选残膜按孵后经过天数定级（留下或略过），移除暂存时间 */
function resolveHatchMembraneCandidates(profile) {
  const pregnant = profile.pregnant;
  if (!Array.isArray(pregnant?.afterbirth)) return;
  const X = getAfterbirthScar(profile);
  const now = clampNumber(pregnant.effectivePregnantDays, 0, 99999, 0);
  const kept = [];
  for (const item of pregnant.afterbirth) {
    if (item?.hatchedAtDays === undefined) {
      kept.push(item);
      continue;
    }
    const M = getHatchDecay(Math.max(0, now - Number(item.hatchedAtDays)));
    const resolved = resolveAfterbirthItem({ id: item.id, source: 'hatchMembrane', factors: { M, X }, pregnancySeed: pregnant.pregnancyKey || '' });
    if (resolved) kept.push(resolved);
  }
  pregnant.afterbirth = kept;
}

// ── 第三产程：逐件排出、硬滞留与处置（plan/V175_FLUID_PLAN.md §7.3）──

/** 介面与正文的阶段名称（内部阶段仍叫「供养器官娩出」） */
export const AFTERBIRTH_DISPLAY_PHASE = '产后组织排出';

/** 单件门槛的 B：沿用现有第三产程门槛 */
function getAfterbirthBaseHours(profile) {
  return Math.max(0.5, resolveLaborStageHours('第三产程', 1, clampNumber(profile?.bio?.birthDifficulty, 0.1, 100, 1)));
}

/** 3 级会硬卡：在场且开启真实分娩；离场或关闭真实分娩时按 2 级速度通过（保留原级别） */
function isAfterbirthHardStop(profile) {
  return profile?.base?.isHere !== false && isRealisticLabor(profile);
}

function getAfterbirthLevel(item) {
  return Math.max(0, Math.min(3, Math.floor(Number(item?.severity) || 0)));
}

/** 队首与它的门槛：threshold 恒为有限值（3 级按 2 级），blocked 表示此刻硬卡 */
function getAfterbirthHead(profile) {
  const item = getPendingAfterbirth(profile)[0];
  if (!item) return null;
  const options = { type: item.type, severity: item.severity, baseHours: getAfterbirthBaseHours(profile), atony: getUterineAtony(profile) };
  return {
    item,
    threshold: getAfterbirthThreshold({ ...options, hardStop: false }),
    blocked: getAfterbirthLevel(item) >= 3 && isAfterbirthHardStop(profile),
  };
}

function getAfterbirthLabel(type) {
  return AFTERBIRTH_LABELS[type] || '产后组织';
}

/** 正文称呼：按实际项目（「胎盘与残留卵膜」「2份卵壳碎片」），不统称胎盘 */
function describeAfterbirthItems(items) {
  const counts = new Map();
  for (const item of items) counts.set(item.type, (counts.get(item.type) || 0) + 1);
  return [...counts].map(([type, n]) => (n > 1 ? `${n}份${getAfterbirthLabel(type)}` : getAfterbirthLabel(type))).join('与');
}

/** 硬滞留的说法：胎盘 3 级叫植入、共生核叫嵌合，其余叫嵌入 */
function describeHardRetention(item) {
  const cause = item.type === 'placenta' ? '植入宫壁' : item.type === 'symbioticCore' ? '嵌合在宫壁里' : '嵌在宫壁里';
  return describeHardBlock(item.type, cause);
}

/**
 * 本轮已排出：轮次以工具批次为界（applyToolCallsResult 开头清掉），不看墙钟；
 * 最后一件排完进观察、甚至同一批走到产后恢复也看得到
 */
function noteAfterbirthRound(profile, items) {
  if (!items.length) return;
  const round = profile.afterbirthRound && Array.isArray(profile.afterbirthRound.items) ? profile.afterbirthRound : { items: [] };
  for (const { id, type, severity } of items) {
    if (!round.items.some((existing) => existing.id === id)) round.items.push({ id: String(id), type, severity: getAfterbirthLevel({ severity }) });
  }
  profile.afterbirthRound = round;
}

/** 新的一批工具开始：上一批的排出事件不再算本轮 */
export function resetAfterbirthRounds(chatState) {
  // 1.7.5 第四阶段：孕液本轮摘要、见红与破水合并同一个批次边界
  fluidBatchSeq += 1;
  currentFluidBatch = `${Date.now().toString(36)}-${fluidBatchSeq}`;
  for (const character of Object.values(chatState?.characters || {})) {
    if (!character?.profile) continue;
    delete character.profile.afterbirthRound;
    delete character.profile.fluidRound;
  }
}

/** 胎盘、共生核出列时，宫壁上对应的器官一起移除（只移没有胎儿连着的） */
function removeAfterbirthOrgans(pregnant, items) {
  const ids = new Set(items.filter((item) => item.type === 'placenta' || item.type === 'symbioticCore')
    .map((item) => String(item.id).split(':')[1]));
  if (!ids.size || !Array.isArray(pregnant.nutrients)) return;
  pregnant.nutrients = pregnant.nutrients.filter((organ) => !(ids.has(String(organ.id)) && organ.kind !== 'yolk' && !organ.embryoIds?.length));
}

/** 出列：清单移除、器官移除、本轮记录与演出（同批只留最后一件的演出） */
function expelAfterbirthItems(profile, items) {
  const pregnant = profile.pregnant;
  if (!items.length) return;
  const ids = new Set(items.map((item) => item.id));
  pregnant.afterbirth = (pregnant.afterbirth || []).filter((item) => !ids.has(item?.id));
  removeAfterbirthOrgans(pregnant, items);
  noteAfterbirthRound(profile, items);
  const last = items[items.length - 1];
  setVisualCue(profile, 'afterbirthExit', { payload: { itemId: String(last.id), tissueType: last.type } });
}

/** 清单排空：剩余供养器官一并移除，进产后观察 */
function finishAfterbirth(profile) {
  const pregnant = profile.pregnant;
  clearNourishment(pregnant);
  pregnant.afterbirth = [];
  beginLaborPhase(pregnant, '产后观察', 0);
  updateLaborPain(profile, '第三产程', '产后观察', 0);
}

/**
 * 旧档补清单（§8.6）：没有 afterbirth 栏位时，宫壁上尚待排出的胎盘、共生核按 0 级接回；已在观察就给空清单。
 * force=true（进第三产程时）另补宫壁上还没有对应项的器官；空阵列表示已初始化，不重建
 */
function backfillAfterbirth(profile, { force = false } = {}) {
  const pregnant = profile?.pregnant;
  if (!pregnant) return;
  const missing = !Array.isArray(pregnant.afterbirth);
  if (!missing && !force) return;
  if (missing && profile.base?.stage === '第三产程' && pregnant.laborPhase === '产后观察') {
    pregnant.afterbirth = [];
    return;
  }
  for (const organ of getThirdStageOrgans(pregnant)) {
    const type = organ.kind === 'placenta' ? 'placenta' : 'symbioticCore';
    registerAfterbirthCandidate(pregnant, { id: `${type}:${organ.id}`, type, severity: 0 });
  }
  if (!Array.isArray(pregnant.afterbirth)) pregnant.afterbirth = [];
}

/**
 * 自然排出同步（自然分娩同步、快速推进）：依序排到遇上硬卡为止，硬卡项与其后各项留下。
 * 回传 { expelled, blocked }（blocked 为卡住的那一件或 null）
 */
function syncAfterbirthNatural(profile) {
  const pregnant = profile.pregnant;
  const result = advanceAfterbirth(getPendingAfterbirth(profile), {
    progress: 0, hours: Infinity, baseHours: getAfterbirthBaseHours(profile), atony: getUterineAtony(profile), hardStop: isAfterbirthHardStop(profile),
  });
  expelAfterbirthItems(profile, result.expelled);
  pregnant.effectiveLaborHours = 0;
  return { expelled: result.expelled, blocked: result.blocked ? result.queue[0] : null };
}

/** 队首第一次受阻：提示一次并给主线一笔 */
function noticeAfterbirthBlock(profile, female, item) {
  const stored = (profile.pregnant.afterbirth || []).find((entry) => entry?.id === item.id);
  if (!stored || stored.noticed) return false;
  stored.noticed = true;
  noteNarrativeEvent(profile, `${female}的${describeHardRetention(item)}`);
  return true;
}

/**
 * 手机与介面读的第三产程状态（plan/V175_PHASE3_API.md）：不在第三产程回 null。
 * items 照排出顺序，只有队首有进度；expelled 是本轮已排出
 */
export function getAfterbirthStatus(profile) {
  if (String(profile?.base?.stage || '') !== '第三产程') return null;
  const pregnant = profile.pregnant || {};
  const phase = getLaborPhaseForStage('第三产程', String(pregnant.laborPhase || ''));
  const hardStop = isAfterbirthHardStop(profile);
  const baseHours = getAfterbirthBaseHours(profile);
  const atony = getUterineAtony(profile);
  const hours = clampNumber(pregnant.effectiveLaborHours, 0, 9999, 0);
  const active = phase === '供养器官娩出';
  const items = (active ? getPendingAfterbirth(profile) : []).map((item, index) => {
    const head = index === 0;
    const blocked = getAfterbirthLevel(item) >= 3 && hardStop;
    const threshold = getAfterbirthThreshold({ type: item.type, severity: item.severity, baseHours, atony, hardStop: false });
    return {
      id: String(item.id), type: item.type, label: getAfterbirthLabel(item.type), severity: getAfterbirthLevel(item), head,
      // 硬卡时进度停在原处（不归零）；门槛恒给有限值（3 级按 2 级），卡不卡看 blocked
      progress: head ? clampNumber(hours / threshold, 0, 1, 0) : 0,
      hours: head ? hours : 0,
      thresholdHours: threshold,
      blocked,
    };
  });
  const round = profile.afterbirthRound;
  return {
    phase, displayPhase: active ? AFTERBIRTH_DISPLAY_PHASE : phase, hardStop, items,
    expelled: (Array.isArray(round?.items) ? round.items : []).map((item) => ({ ...item, label: getAfterbirthLabel(item.type) })),
  };
}

const AFTERBIRTH_LEVEL_TEXT = Object.freeze(['正常待排', '轻度滞留', '重度滞留']);

/**
 * 追踪模型看的产后组织清单（文字，不送数值门槛）：「胎盘（正常待排，排出中 40%）」「共生核（嵌合，受阻，要 bsChildbirth 处置）」。
 * 主线不送清单，只收排出、受阻的事件
 */
export function describeAfterbirthForPrompt(profile) {
  const status = getAfterbirthStatus(profile);
  if (!status || !status.items.length) return null;
  return status.items.map((item) => {
    const level = item.severity >= 3 ? (item.type === 'placenta' ? '植入' : item.type === 'symbioticCore' ? '嵌合' : '嵌入') : AFTERBIRTH_LEVEL_TEXT[item.severity];
    const state = item.blocked ? '受阻，要 bsChildbirth 处置'
      : item.head ? `排出中 ${Math.round(item.progress * 100)}%` : '排队';
    return `${item.label}（${level}，${state}）`;
  });
}

/**
 * 第三产程的手术处置（bsChildbirth 在第三产程，没有胎儿时）：清掉全部待排组织与宫壁上剩下的器官，进产后观察。
 * 保留已记录的出生方式、孩子与顺序；不增加生产次数、不跳过观察。清单已空则不生效
 */
function treatAfterbirthSurgically(profile, female) {
  const pregnant = profile.pregnant;
  backfillAfterbirth(profile);
  const pending = getPendingAfterbirth(profile);
  if (!pending.length && !getThirdStageOrgans(pregnant).length) return { applied: false, reason: 'no pending afterbirth tissue to treat.' };
  expelAfterbirthItems(profile, pending);
  finishAfterbirth(profile);
  const what = pending.length ? describeAfterbirthItems(pending) : '残留组织';
  profile.notify = { ...(profile.notify || {}), firstly: `${female}进入了第三产程·产后观察`, secondly: `${female}经处置取出了${what}，开始观察产后状态` };
  noteNarrativeEvent(profile, `${female}经处置取出了${what}`);
  return { applied: true };
}

/** 第三产程的自然排出同步（bsChildbirth mode=natural，没有胎儿时） */
function syncAfterbirthByStory(profile, female) {
  backfillAfterbirth(profile);
  if (!getPendingAfterbirth(profile).length) return { applied: false, reason: 'no pending afterbirth tissue.' };
  const { expelled, blocked } = syncAfterbirthNatural(profile);
  if (!expelled.length) return { applied: false, reason: `${describeHardRetention(blocked)}; it cannot come out naturally in realistic labor, use mode=surgical to treat it.` };
  const parts = [`${female}排出了${describeAfterbirthItems(expelled)}`];
  if (blocked) {
    noticeAfterbirthBlock(profile, female, blocked);
    parts.push(describeHardRetention(blocked));
    profile.notify = { ...(profile.notify || {}), secondly: parts.join('，') };
  } else {
    finishAfterbirth(profile);
    profile.notify = { ...(profile.notify || {}), firstly: `${female}进入了第三产程·产后观察`, secondly: `${parts[0]}，开始观察产后状态` };
  }
  noteNarrativeEvent(profile, parts[0]);
  return { applied: true };
}

/**
 * 调试（bsDebugSetAfterbirth）：第二、第三产程可用。items 给了就整张替换（省略 id 补 debug:<type>:<序号>）；
 * headHours 设队首当件有效时数。第三产程清单由空变非空时回到逐件排出。不发事件、不写敘事
 */
function applyDebugSetAfterbirth(chatState, args) {
  const female = String(args?.female || '').trim();
  const character = chatState.characters?.[female];
  if (!female || !character) return { applied: false, message: `bsDebugSetAfterbirth skipped: unknown character ${female || '(empty)'}.` };
  const next = cloneValue(character);
  const profile = next.profile || {};
  const stage = String(profile.base?.stage || '');
  if (stage !== '第二产程' && stage !== '第三产程') return { applied: false, message: `bsDebugSetAfterbirth skipped for ${female}: only in the second or third stage of labor.` };
  const pregnant = profile.pregnant || (profile.pregnant = {});
  if (Array.isArray(args?.items)) {
    const items = [];
    args.items.forEach((raw, index) => {
      const type = String(raw?.type || '');
      if (!AFTERBIRTH_TYPES.includes(type)) return;
      const severity = Math.min(AFTERBIRTH_MAX_SEVERITY[type] ?? 2, Math.max(0, Math.floor(Number(raw?.severity) || 0)));
      const id = String(raw?.id || `debug:${type}:${index + 1}`);
      if (!items.some((item) => item.id === id)) items.push({ id, type, severity });
    });
    pregnant.afterbirth = items;
    if (stage === '第三产程') {
      const phase = items.length ? '供养器官娩出' : '产后观察';
      if (pregnant.laborPhase !== phase) beginLaborPhase(pregnant, phase, 0);
    }
  }
  if (args?.headHours !== undefined) pregnant.effectiveLaborHours = clampNumber(args.headHours, 0, 9999, 0);
  next.profile = profile;
  chatState.characters[female] = next;
  return { applied: true, message: `bsDebugSetAfterbirth applied to ${female}: ${getPendingAfterbirth(profile).length} item(s).` };
}

/** 在场的整胎自然同步遇上硬滞留：不直接进产后恢复，留在第三产程等处置。回传是否改走第三产程 */
function holdNaturalBirthForAfterbirth(profile, female, delivered) {
  if (!isAfterbirthHardStop(profile)) return false;
  const pregnant = profile.pregnant;
  registerDeliveryAfterbirth(profile, delivered);
  resolveHatchMembraneCandidates(profile);
  backfillAfterbirth(profile, { force: true });
  if (!getPendingAfterbirth(profile).some((item) => getAfterbirthLevel(item) >= 3)) return false;
  releaseDeliveredFetuses(pregnant, delivered);
  pregnant.deliveredCount = clampNumber(pregnant.deliveredCount, 0, 99, 0) + delivered.length;
  pregnant.fetuses = [];
  pregnant.fetusesCount = 0;
  pregnant.presentingEmbryoId = null;
  profile.base.stage = '第三产程';
  profile.base.days = 0;
  beginLaborPhase(pregnant, '供养器官娩出', 0);
  const { expelled, blocked } = syncAfterbirthNatural(profile);
  updateLaborPain(profile, '第三产程', '供养器官娩出', 0, true);
  if (expelled.length) noteNarrativeEvent(profile, `${female}排出了${describeAfterbirthItems(expelled)}`);
  if (blocked) noticeAfterbirthBlock(profile, female, blocked);
  return Boolean(blocked);
}

/**
 * 调试（bsDebugSetGestationFluid）：直接改封闭度或某池实际量；不发事件、不改膜况。
 * args：female、cervicalSeal（0–100）、poolKey 与 volumeMl 或 ratio（× 正常量）
 */
function applyDebugSetGestationFluid(chatState, args) {
  const female = String(args?.female || '').trim();
  const character = chatState.characters?.[female];
  if (!female || !character) return { applied: false, message: `bsDebugSetGestationFluid skipped: unknown character ${female || '(empty)'}.` };
  const next = cloneValue(character);
  const profile = next.profile || {};
  if (getCervicalSeal(profile) === null) return { applied: false, message: `bsDebugSetGestationFluid skipped for ${female}: not pregnant.` };
  ensureGestationFluidState(profile);
  const parts = [];
  if (args?.cervicalSeal !== undefined) {
    profile.pregnant.cervicalSeal = clampNumber(args.cervicalSeal, 0, 100, 100);
    parts.push(`封闭度 ${Math.round(profile.pregnant.cervicalSeal)}`);
  }
  if (args?.poolKey !== undefined) {
    const pool = getGestationPools(profile, { withTarget: false }).find((item) => item.key === String(args.poolKey));
    if (!pool) return { applied: false, message: `bsDebugSetGestationFluid skipped for ${female}: unknown pool ${args.poolKey}.` };
    const total = args.ratio !== undefined ? pool.normal * clampNumber(args.ratio, 0, 10, 1) : clampNumber(args.volumeMl, 0, 99999, pool.volume);
    rebalanceFluidPool(profile, pool.key, total);
    parts.push(`${pool.key} ${Math.round(total)} mL`);
  }
  if (!parts.length) return { applied: false, message: `bsDebugSetGestationFluid skipped for ${female}: nothing to set.` };
  next.profile = profile;
  chatState.characters[female] = next;
  return { applied: true, message: `bsDebugSetGestationFluid applied to ${female}: ${parts.join('，')}.` };
}


/**
 * 伴生卵（每个有效孕日界一次）：缺乳的幼体先吃自己的，再向挨着的手足讨，被拒且健康 < 40 才抢。
 * 产兆前驱与产程只吃自己的（非竞争补食）。伴生卵不占格、不画，可及性借持有者的三维相邻
 */
function settleCompanionEggs(profile, at, competitive) {
  const pregnant = profile.pregnant;
  const all = pregnant.fetuses;
  const random = createSeededRandom(`egg|${Math.floor(at / 1440)}|${Number(pregnant.effectivePregnantDays) || 0}`);
  const eaters = shuffleList(getMilkFedFetuses(pregnant), random);
  const lockedHolders = new Set();
  for (const eater of eaters) {
    const ratio = getBroodSupplyRatio(profile, eater);
    if (!(ratio < 1)) continue;
    const wants = (holder) => shouldEatCompanionEgg({
      eggBulk: getCompanionEggRawBulk(holder), bulk: getCompanionEggPortion(profile, holder), ratio, health: Number(eater.health) || 0,
    });
    if (getCompanionEggCount(eater) > 0 && wants(eater)) {
      eatCompanionEgg(profile, eater, eater);
      continue;
    }
    if (!competitive || getForagingTier((Number(eater.health) || 0) / 100) === 'hold' || getForagingTier((Number(eater.health) || 0) / 100) === 'watch') continue;
    // 原同殼的手足先（破殼前记下的 sharedShell），再其他挨着的
    const shellMates = new Set((eater.memories || []).filter((item) => item.kind === 'sharedShell').map((item) => item.who));
    const holders = shuffleList(getSpatialNeighbors(all, eater).filter((other) => getCompanionEggCount(other) > 0 && !lockedHolders.has(other)), random)
      .sort((a, b) => Number(shellMates.has(Number(b.embryoId))) - Number(shellMates.has(Number(a.embryoId))));
    const holder = holders.find(wants);
    if (!holder) continue;
    lockedHolders.add(holder);
    const count = getCompanionEggCount(holder);
    const taker = getFeedState(profile, eater);
    const giver = getFeedState(profile, holder);
    const before = Number(eater.health) || 0;
    if (random() < getEggShareChance(giver, taker, count)) {
      eatCompanionEgg(profile, eater, holder);
      recordFetalMemory(profile, holder, Number(eater.embryoId), 'sharedFood', at);
      recordFetalMemory(profile, eater, Number(holder.embryoId), 'fedBy', at);
      if (before <= 10 && (Number(eater.health) || 0) > 10) recordFetalMemory(profile, eater, Number(holder.embryoId), 'savedBy', at);
      continue;
    }
    recordFetalMemory(profile, eater, Number(holder.embryoId), 'refusedBy', at);
    if (before >= 40 || random() >= getEggStealSuccess(taker, giver, count)) continue;
    eatCompanionEgg(profile, eater, holder);
    recordFetalMemory(profile, eater, Number(holder.embryoId), 'stoleFood', at);
    recordFetalMemory(profile, holder, Number(eater.embryoId), 'robbedBy', at);
  }
}

/**
 * D：按事件边界同步分配，处理转移和收支，段尾转换后再重建下一段。
 * 卵黄与乳养都看各胎自身有效孕日；重复呼叫、存读档不重扣（settledTo）
 */
function settleNourishmentSpan(profile, spanStart, isHere, healthStartWeek) {
  const pregnant = profile.pregnant;
  const fetuses = Array.isArray(pregnant?.fetuses) ? pregnant.fetuses : [];
  if (!fetuses.some(f => isOvoviviFetus(f) || f.embryoType === '卵生' || f.embryoType === '胎转卵生' || f.embryoType === '不定型')) {
    if (pregnant && pregnant.uterineMilk) delete pregnant.uterineMilk;
    return;
  }
  const ledger = getUterineMilkLedger(pregnant);
  const eff = clampNumber(pregnant.effectivePregnantDays, 0, 9999, 0);
  const settled = Number(ledger.settledTo ?? spanStart);
  if (!Number.isFinite(settled) || settled > eff + 1e-9) {
    ledger.settledTo = eff;
    return;
  }
  const stage = String(profile.base?.stage || '');
  const competitive = !(stage === '产兆前驱' || LABOR_STAGES.includes(stage));
  let cursor = Math.max(0, settled, Number(spanStart) || 0);
  // 有效孕日换回故事分钟：孕速只换算一次，各段用自己那天的活动档与日界
  const speed = Math.max(1e-6, clampNumber(getGestationEffectiveSpeed(profile), 0, GESTATION_SPEED_MAX, 1));
  const minutesAt = (day) => wombClockMinutes - ((eff - day) / speed) * 1440;
  // 到期先解壳，段尾新孵出的幼体自下一段取乳。药效和活动按故事时间切段。
  try {
    if (cursor < eff - 1e-9) {
      settleFluidUntil(profile, minutesAt(cursor));
      resolveHatching(profile, minutesAt(cursor), cursor);
    }
    while (cursor < eff - 1e-9) {
      const startMinute = minutesAt(cursor);
      const midnight = (Math.floor((startMinute + 1e-7) / 1440) + 1) * 1440;
      const hold = getActiveReproEffect(profile, 'amnion', startMinute + 1e-7);
      releaseExpiredCompressions(profile, startMinute + 1e-7);
      const expiries = getNutrients(pregnant).filter(o => o.compressedBy && o.compressedUntil > startMinute + 1e-7)
        .map(o => o.compressedUntil);
      const boundary = Math.min(midnight, hold?.untilMinutes ?? Infinity, ...expiries);
      let limit = Math.min(eff, Math.floor(cursor + 1e-9) + 1,
        cursor + (boundary - startMinute) * speed / 1440);
      broodClockMinutes = startMinute + 1e-7;
      broodEffectiveDays = cursor;
      for (const f of fetuses) {
        const start = Number(f.conceivedAtDays) || 0;
        const boundaryDay = start > cursor + 1e-9 ? start : start + Math.floor(cursor - start + 1e-9) + 1;
        limit = Math.min(limit, boundaryDay);
      }
      const { end: yolkEnd, drains } = planYolkSpan(profile, cursor, limit);
      const ctx = {
        maternalActivity: getCoreActivity(profile), speed, inLabor: !competitive,
        medRepairPerDay: amnionProtection(profile, startMinute + 1e-7)?.repairPerDay ?? 0,
        ownDays: f => getOwnDays(pregnant, f, cursor), shape: f => getFetusGrowthShape(profile, f),
        eggDetails: unit => getEggDetails(profile, unit, cursor), activity: f => getBroodActivityLevel(profile, f),
      };
      let end = yolkEnd, budget, deposits, plan;
      // 缩段重算不抽签，候选决定只在真正到达边界时写回。
      for (;;) {
        ctx.days = end - cursor;
        budget = getNourishmentSnapshot(profile, cursor, ctx.days);
        const eggs = planEggDeposits(profile, cursor, end, budget);
        deposits = eggs.deposits;
        plan = planOrganSpan(profile, budget, ctx);
        const next = Math.min(eggs.end, cursor + plan.elapsed);
        if (next >= end - 1e-9) break;
        end = next;
        if (end <= cursor + 1e-9) break;
      }
      if (end <= cursor + 1e-9 && plan.conversions.some(p => p.result.event && p.result.elapsed <= 1e-9)) {
        settleFluidUntil(profile, minutesAt(cursor));
        commitConversionsWithFluid(profile, { conversions: plan.conversions.filter(p => p.result.event && p.result.elapsed <= 1e-9) });
        continue;
      }
      if (!(end > cursor)) throw new Error('Nourishment span failed to advance');
      const at = minutesAt(end);
      const days = end - cursor;
      settleMilkSpan(profile, budget, days);
      repairEggs(profile, cursor, days);
      for (const deposit of deposits) {
        deposit.organ.reserve = deposit.reserve;
        for (const m of deposit.members) {
          const f = fetuses.find(item => item.embryoId === m.embryoId);
          const demand = getEggDemand(Math.floor(m.ownDays) + 0.5, m.shape);
          const delta = getEggDepositionHealthDelta({ supply: m.shareFactor, demand, days });
          if (delta) setFetusHealthPoints(f, (Number(f.health) || 0) + delta);
        }
      }
      for (const fetus of fetuses) {
        if (isWaitingInShell(pregnant, fetus)) setFetusHealthPoints(fetus, (Number(fetus.health) || 0) + WAITING_HEALTH_PER_DAY * days);
      }
      for (const { organ, rate } of drains) {
        const left = Number(organ.reserve) - rate * days;
        organ.reserve = left <= YOLK_EPSILON ? 0 : left;
      }
      ctx.midnight = Math.abs(at - midnight) < 1e-6;
      ctx.randomForCore = organ => createSeededRandom('core:' + organ.id + ':' + Math.floor(at / 1440));
      ctx.splitImbalancedCore = (organ, members) =>
        attemptCoreChange(profile, organ, null, at, 'supply_imbalance', null, members) === true;
      commitCoreSpan(profile, plan, ctx);
      if (Math.abs(end - Math.round(end)) < 1e-9) settleCompanionEggs(profile, at, competitive);
      if (Math.abs(end / 7 - Math.round(end / 7)) < 1e-10) {
        syncFetalHealthWeeks(profile, isHere, healthStartWeek, Math.round(end), plan.netSupply);
      }
      // 1.7.5 第四阶段：孵化、转殼之前先把孕液结清到段末（这段的乳量已提交，供养取段末值，与原本整轮结算一致）
      settleFluidUntil(profile, at);
      resolveHatching(profile, at + 1e-7, end);
      commitConversionsWithFluid(profile, plan);
      cursor = end;
      ledger.settledTo = cursor;
    }
  } finally {
    broodClockMinutes = null;
    broodEffectiveDays = null;
  }
  ledger.settledTo = eff;
  recheckBroodCrisis(profile);
}

// ── 1.7.2 同胞相残的最后判定（只记危机；执行只走主线 action=devour）─────────
const BROOD_PREDATOR_MIN_HEALTH = 25;
const BROOD_PREDATOR_MIN_GAP = 15;
/**
 * 见底的这名幼体旁边，谁符合相残条件：双方都是宫内孵出、仍在场的卵胎生、三维直接相邻；见底者仍缺乳且拿不到伴生卵；
 * 对方健康 ≥ 25 且比见底者高出至少 15 点（强弱分化才成立，均匀瀕死的窩不误触发）。取最健康的
 */
function findBroodCrisisPair(profile, victim) {
  const pregnant = profile?.pregnant;
  const stage = String(profile?.base?.stage || '');
  if (!PREGNANCY_STAGES.includes(stage)) return null;
  const fetuses = Array.isArray(pregnant?.fetuses) ? pregnant.fetuses : [];
  const fed = getMilkFedFetuses(pregnant);
  if (!fed.includes(victim) || !(getBroodSupplyRatio(profile, victim) < 1) || hasReachableCompanionEgg(fetuses, victim)) return null;
  const floor = Number(victim.health) || 0;
  const eaters = getSpatialNeighbors(fetuses, victim).filter((other) => fed.includes(other)
    && (Number(other.health) || 0) >= BROOD_PREDATOR_MIN_HEALTH && (Number(other.health) || 0) - floor >= BROOD_PREDATOR_MIN_GAP);
  if (!eaters.length) return null;
  return eaters.reduce((best, other) => ((Number(other.health) || 0) > (Number(best.health) || 0) ? other : best));
}

/** 回到推进时重查：条件消失（吃上东西、有卵可取、进前驱或产程、对方不再合格）就解除，不追溯 */
function recheckBroodCrisis(profile) {
  const ledger = profile?.pregnant?.uterineMilk;
  if (!ledger?.crisis) return;
  const victim = (profile.pregnant.fetuses || []).find((fetus) => Number(fetus.embryoId) === Number(ledger.crisis.victim));
  const pair = victim && (Number(victim.health) || 0) <= FETAL_HEALTH_BASE * FETAL_HEALTH_BOTTOM_RATIO + 1e-9 ? findBroodCrisisPair(profile, victim) : null;
  if (!pair) delete ledger.crisis;
  else ledger.crisis.eater = Number(pair.embryoId);
}

/**
 * bsAssistFetalPosition action=devour：主线事件里相残危机重验通过才执行。危机要在更早的推进里记下（母亲至少有一次介入机会），
 * 产兆前驱与产程一律不判。见底胎移除一次，取食者回复 25 点健康（封顶 100），按胎量换回胎重（单胎上限 3）
 */
function applyBroodDevour(chatState, character, female, skip) {
  const stage = String(character?.profile?.base?.stage || '');
  if (!PREGNANCY_STAGES.includes(stage)) return skip(`stage ${stage || '(none)'}: no sibling can be devoured now (labor comes first).`);
  const crisis = character?.profile?.pregnant?.uterineMilk?.crisis;
  if (!crisis) return skip('there is no pending starvation crisis between hatched siblings.');
  const now = Math.max(0, Number(chatState.minutesPassed) || 0);
  if (!(now > Number(crisis.at))) return skip('the crisis was only just noticed; the mother gets a chance to intervene first.');
  const next = cloneValue(character);
  const profile = next.profile;
  const pregnant = profile.pregnant;
  const victim = pregnant.fetuses.find((fetus) => Number(fetus.embryoId) === Number(crisis.victim));
  const eater = victim && (Number(victim.health) || 0) <= FETAL_HEALTH_BASE * FETAL_HEALTH_BOTTOM_RATIO + 1e-9 ? findBroodCrisisPair(profile, victim) : null;
  if (!eater) {
    delete pregnant.uterineMilk.crisis;
    next.profile = profile;
    chatState.characters[female] = next;
    return skip('the crisis has passed (food, an egg or a healthier state is within reach now); nothing happens.');
  }
  const victimBulk = getFetalGrowth(getOwnDays(pregnant, victim), getFetusGrowthShape(profile, victim))
    * fetusWeightOf(victim) * getFetalBulkRatioByRace(victim.race, victim.bloodline);
  const eaterGrowth = getFetalGrowth(getOwnDays(pregnant, eater), getFetusGrowthShape(profile, eater));
  const gain = getEggWeightGain(victimBulk, eaterGrowth, getFetalBulkRatioByRace(eater.race, eater.bloodline), 1);
  if (gain > 0) eater.weight = Math.round(Math.min(3, fetusWeightOf(eater) + gain) * 1000) / 1000;
  setFetusHealthPoints(eater, Math.min(100, (Number(eater.health) || 0) + 25));
  releaseDeliveredFetuses(pregnant, [victim]);
  pregnant.fetuses = pregnant.fetuses.filter((fetus) => fetus !== victim);
  pregnant.fetusesCount = pregnant.fetuses.length;
  promoteAfterDelivery(getWombOccupants(pregnant.fetuses), getWombSwapOptions(pregnant));
  delete pregnant.uterineMilk.crisis;
  delete pregnant.uterineMilk.ratios[victim.embryoId];
  updateFetalEnergyDrain(profile);
  const summary = `${female}腹中一阵剧烈的翻搅之后安静下来，躁动的那团少了一些`;
  profile.notify = { ...(profile.notify || {}), secondly: summary };
  noteNarrativeEvent(profile, summary);
  next.profile = profile;
  chatState.characters[female] = next;
  return { applied: true, message: `bsAssistFetalPosition devour applied to ${female}. ${summary}` };
}

/** 每次时间推进跑一次：宫内环境、熟悉的存在、镜头外的手足戏 */
function sampleFetalLife(profile, tick, deltaMinutes, isHere) {
  const stage = String(profile?.base?.stage || '');
  if (!isRivalryStage(stage)) return;
  const fetuses = (Array.isArray(profile.pregnant?.fetuses) ? profile.pregnant.fetuses : []).filter(isImplantedFetus);
  if (!fetuses.length) return;
  const now = Math.max(0, Number(tick?.nowMinutes) || 0);
  const before = Number.isFinite(Number(tick?.minutesBefore)) ? Number(tick.minutesBefore) : Math.max(0, now - deltaMinutes);
  recordWombConditions(profile, fetuses, now);
  const companions = isHere && typeof tick?.presentCompanionsOf === 'function' ? tick.presentCompanionsOf() : [];
  recordFamiliarPresence(profile, fetuses, companions, deltaMinutes, now);
  // 镜头外的手足戏与敲器官属于叙事导演的镜头外事件，跟着同一个开关（测试量机制本身时关掉）
  if (routineFetalEventsEnabled && !isFirstTrimesterStage(stage)) rollOffscreenRivalry(profile, before, now, isHere);
}

function applySiblingInteraction(chatState, character, female, args, skip) {
  const interaction = String(args?.interaction || '').trim();
  if (!SIBLING_INTERACTIONS.includes(interaction)) return skip('sibling needs interaction=kick, shove or cuddle.');
  if (character?.profile?.cooldown?.siblingInteractionUsed) return skip('a sibling interaction already happened during this story hour.');
  const next = cloneValue(character);
  const profile = next.profile || {};
  const pregnant = profile.pregnant || {};
  const fetuses = Array.isArray(pregnant.fetuses) ? pregnant.fetuses : [];
  const known = (fetus) => isFetusKnownToCharacter(fetus) && !fetus?.pendingImplantation;
  // 孕中孕：还包在宿主体内的内胎只碰得到自己的宿主；宿主碰得到其他胎，也碰得到自己体内的内胎
  const partners = (fetus) => {
    const host = getEnclosingHost(fetus, fetuses);
    if (host) return known(host) ? [host] : [];
    return fetuses.filter((other) => other !== fetus && known(other)
      && (!getEnclosingHost(other, fetuses) || getEnclosingHost(other, fetuses) === fetus));
  };
  const pick = (index) => (index === undefined || index === null ? null : resolveVisibleFetus(fetuses, index));
  let actor = pick(args?.fetusIndex);
  let target = pick(args?.otherFetusIndex);
  if ((args?.fetusIndex !== undefined && args?.fetusIndex !== null && !actor)
    || (args?.otherFetusIndex !== undefined && args?.otherFetusIndex !== null && !target)) return skip('invalid fetusIndex or otherFetusIndex.');
  if ((actor && !known(actor)) || (target && !known(target))) return skip('both fetuses must be implanted and known to the character.');
  if (actor && target && actor === target) return skip('a fetus cannot interact with itself.');
  if (actor && target && !partners(actor).includes(target)) return skip('a fetus still inside its host fetus can only interact with that host.');
  // 1.7.2：手足互动要三维直接相邻（同排七格相邻或相邻排同一格）；内胎与宿主另算
  const touching = (a, b) => getEnclosingHost(a, fetuses) === b || getEnclosingHost(b, fetuses) === a || getSpatialNeighbors(fetuses, a).includes(b);
  if (actor && target && !touching(actor, target)) return skip('those two fetuses are not next to each other in the womb (same row neighbours or the same cell one row apart); pick an adjacent pair.');
  if (!actor && target) [actor, target] = [target, null];
  if (actor && !target) {
    const others = partners(actor).filter((other) => touching(actor, other));
    if (others.length === 0) return skip('that fetus has no known fetus next to it to interact with.');
    target = others[randomInt(0, others.length - 1)];
  } else if (!actor) {
    const candidates = fetuses.filter(known);
    const pairs = [];
    for (let a = 0; a < candidates.length; a += 1) {
      for (let b = a + 1; b < candidates.length; b += 1) if (partners(candidates[a]).includes(candidates[b]) && touching(candidates[a], candidates[b])) pairs.push([candidates[a], candidates[b]]);
    }
    if (pairs.length === 0) return skip('there is no pair of fetuses known to the character.');
    const pair = pairs[randomInt(0, pairs.length - 1)];
    [actor, target] = Math.random() < 0.5 ? pair : [pair[1], pair[0]];
  }
  const visible = fetuses.filter(isFetusKnownToCharacter);
  const name = (fetus) => `第${visible.indexOf(fetus) + 1}胎`;
  let summary;
  const inner = getEnclosingHost(actor, fetuses) === target ? actor : getEnclosingHost(target, fetuses) === actor ? target : null;
  const adjacentBefore = !inner && getSpatialNeighbors(fetuses, actor).includes(target);
  if (inner) {
    // 内胎与宿主：动作都关在宿主体内，力道传不出来，不改任何一胎的胎位
    const host = inner === actor ? target : actor;
    const [innerName, hostName] = [name(inner), name(host)];
    summary = interaction === 'kick'
      ? (inner === actor
        ? `${female}腹中${innerName}在${hostName}体内踢了它一脚，力道没有传出来，只见${hostName}缩了一下`
        : `${female}腹中${hostName}踢了体内的${innerName}一脚，${innerName}在里面回踢了一下`)
      : interaction === 'shove'
        ? `${female}腹中${innerName}在${hostName}体内推挤扭动了一阵，${hostName}跟着动了动，位置没变`
        : `${female}腹中${hostName}和体内的${innerName}依偎在一起，胎动平静了下来`;
  } else if (interaction === 'kick') {
    if (canMoveFreely(target, fetuses)) {
      const before = wrapAngle(clampNumber(target.tendencyAngle, 0, 360, 0));
      target.tendencyAngle = wrapAngle(before + (randomInt(10, 20) * (Math.random() < 0.5 ? -1 : 1)));
      summary = `${female}腹中${name(actor)}踢了${name(target)}一脚，${name(target)}被踢得偏转了一些`;
    } else {
      summary = `${female}腹中${name(actor)}踢了${name(target)}一脚，${name(target)}已经入盆，没有被踢动`;
    }
  } else if (interaction === 'shove') {
    const [actorName, targetName] = [name(actor), name(target)]; // 换位前的编号，与上一轮看到的一致
    const movers = fetuses.filter((fetus) => canMoveFreely(fetus, fetuses));
    // 1.7.2：只有三维相邻的两胎会换位（同排对调、跨排一进一退）；不挨着的推挤不换位
    const apart = !adjacentBefore;
    const crossRow = getFetusRow(actor) !== getFetusRow(target);
    const swappedNow = !apart && swapLateral(profile.pregnant, actor, target, movers, new Set());
    summary = swappedNow
      ? `${female}腹中${actorName}和${targetName}推挤起来，两胎换了${crossRow ? '前后' : '左右'}位置`
      : apart
        ? `${female}腹中${actorName}和${targetName}隔着中间的胎推挤了一阵，位置没变`
        : `${female}腹中${actorName}和${targetName}推挤了一阵，但都挤不动，位置没变`;
  } else {
    summary = `${female}腹中${name(actor)}和${name(target)}依偎在一起，胎动平静了下来`;
  }
  // 抢食与记忆（1.7.1）：内胎与宿主共用宿主的器官，不另外抢
  const now = Math.max(0, Number(chatState.minutesPassed) || 0);
  if (inner) {
    const memo = { kick: ['kicked', 'kickedBy'], shove: ['shoved', 'shovedBy'], cuddle: ['cuddled', 'cuddled'] }[interaction];
    recordFetalMemory(profile, actor, target.embryoId, memo[0], now);
    recordFetalMemory(profile, target, actor.embryoId, memo[1], now);
  } else summary += settleSiblingRivalry(profile, fetuses, actor, target, interaction, now, adjacentBefore);
  // 推挤换了位置：压着第三胎的那一胎可能已经挪开了
  releaseExpiredCompressions(profile, now);
  pregnant.fetuses = fetuses;
  profile.pregnant = pregnant;
  profile.cooldown = { ...(profile.cooldown || {}), siblingInteractionUsed: true };
  profile.notify = { ...(profile.notify || {}), secondly: summary };
  // 画面事件：孕体特写上两胎的位置先后有动静；记下是哪两胎（动手的在前），特写照着演
  if (interaction !== 'cuddle') addReproPainBoost(profile, REPRO_PAIN_KICK, '胎动');
  setVisualCue(profile, { kick: 'siblingKick', shove: 'siblingShove', cuddle: 'siblingCuddle' }[interaction],
    { fetuses: [actor?.embryoId, target?.embryoId] });
  next.profile = profile;
  chatState.characters[female] = next;
  return { applied: true, message: `bsAssistFetalPosition sibling applied to ${female}. ${summary}` };
}
