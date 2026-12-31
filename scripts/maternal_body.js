// 母胎分配与孕期身体（1.3.1，见 plan/done/MATERNAL_FETAL_ALLOCATION_PLAN.md §0）。
//
// 单向的链：
//   母体倾向 ＋ 每胎索取 → 本胎 α（只决定母体留多少）→ 体重（脂肪储备）→ 外溢到臀与胸
//   胸部增长倾向 → 胸（荷尔蒙），臀部增长倾向 → 臀（骨盆变宽）：个人体质，与 α 无关
// 每胎索取、本胎 α、孕期增量都即时算出、不存；只存基准、倾向，与产后待回落的那一份。
import { getFetalGrowthShapeByRace, getMergedRacePhysiologyProfile, getNormalLitterSize } from './race_config.js';
import { getFetalGrowth } from './fetal_growth.js';
import { DUE_DATE_DAYS, FIRST_TRIMESTER_END_DAYS, GESTATION_SPEED_MAX, GESTATION_SPEED_MIN, PREGNANCY_STAGE_DAYS } from './stage_config.js';

export const BODY_BASE_DEFAULTS = Object.freeze({ build: 50, bust: 40, hip: 50 });
/** 体格底模（1.8.3）：与生殖身份、性别、ABO 都无关，只能由使用者、注册或身体转化决定 */
export const PHYSIQUES = Object.freeze(['male', 'female']);
/** 两种体格缺值时的预设；活力不参与 */
export const PHYSIQUE_DEFAULTS = Object.freeze({
  male: Object.freeze({ frame: 50, muscle: 50, build: 50, bust: 0, hip: 50 }),
  female: Object.freeze({ frame: 50, muscle: 50, build: 50, bust: 40, hip: 50 }),
});
/** 骨架的五个参考点；存档与渲染都不吸附 */
export const FRAME_REFERENCE_POINTS = Object.freeze([0, 25, 50, 75, 100]);
export const BODY_VALUE_FIELDS = Object.freeze(['frame', 'muscle', 'build', 'bust', 'hip']);
export const BODY_BASE_MAX = 100;
/** 胸部孕期可到 150（N 罩杯）：每 10 一个罩杯，0＝AAA、40＝C、100＝I */
export const BUST_MAX = 150;

export const ALLOCATION_BIAS_SD = 0.3;
export const BUST_GAIN_MEAN = 1.5;
export const BUST_GAIN_MAX = 3;
export const HIP_GAIN_MEAN = 0.5;
export const HIP_GAIN_MAX = 2;
/** 增长倾向的个体差异：平均 × e^(0.3z) */
export const BODY_GAIN_LOG_SD = 0.3;

/** 每胎索取：同族 1，耐受差距越大越吃力（不分方向），上限 2；再乘核型 */
export const DEMAND_TOLERANCE_SLOPE = 0.25;
export const DEMAND_MAX = 2;
export const DEMAND_NUCLEUS = Object.freeze({ androgenesis: 1.25, gynogenesis: 0.8 });
/** 本胎 α ＝ 母体倾向 ＋ 0.5 ×（平均索取 − 1） */
export const ALPHA_DEMAND_WEIGHT = 0.5;

/** α 作用在胎儿健康与需求（§0.3） */
export const DRAIN_BIAS_WEIGHT = 0.25;
export const FETAL_GAIN_ALPHA_WEIGHT = 0.4;
export const FETAL_LOSS_ALPHA_WEIGHT = 0.4;
export const TARGET_ALPHA_SHIFT = 8;
export const TARGET_MIN = 10;
export const TARGET_MAX = 90;

/** 身体增量（§0.4） */
export const BUILD_GAIN_AT_TERM = 8;
export const BUILD_THINNING_WEIGHT = 0.4;
export const FAT_SPILL_HIP = 0.4;
export const FAT_SPILL_BUST = 0.15;
export const BULK_DRIVE_MAX = 2;
export const BODY_PROGRESS_MAX = 1.25;
/** 假孕只长到孕早期结束的程度 */
export const PSEUDO_PREGNANCY_PROGRESS_CAP = 84 / DUE_DATE_DAYS;
export const BUILD_CARE_FACTORS = Object.freeze({
  abusive: 0.3, neglect: 0.6, unaware: 0.9, normal: 1, attentive: 1.2, devoted: 1.5,
});

/** 产后留存（§0.5）：其余在产后恢复期间线性回落 */
export const BODY_RETENTION = Object.freeze({ build: 0.3, bust: 0.25, hip: 0.4 });

function clamp(value, min, max, fallback) {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, num));
}

/**
 * 这一胎是否已经被角色本人知道。异期胎在揭晓（妊娠期一半）之前，
 * 提示词投影与追踪页都看不到它——它在状态里照常存在、照常发育、照常吃供养力，
 * 所以模型会看到「负担莫名偏高」，那是伏笔而不是穿帮。完整变量页仍然看得到。
 */
export function isFetusKnownToCharacter(fetus) {
  if (!fetus || typeof fetus !== 'object') return false;
  if (fetus.pendingImplantation) return false;
  if (!fetus.conceivedAtDays) return true;
  return Boolean(fetus.revealed);
}

/** 多胎让产程更吃力：每多一胎分娩难度 +8% */
export function getFetusCountBirthModifier(fetusCount) {
  return 1 + ((Math.max(1, fetusCount) - 1) * 0.08);
}

// 结算传全部胎儿，主线只传可见成员。均从孕前耐受计算，避免叠加已结算的胎数折减。
export function calculatePregnancyPhysiology(base, fetuses, originalBio) {
  // 孕期取最长（最慢）那一胎：母体要怀到最慢的那胎长好，快的那胎只是多待。
  // 胎儿大小按孕程进度计，不按实际天数，所以多待不会撑出异常巨大的胎儿。
  let slowestGestation = GESTATION_SPEED_MAX;
  let birthAccumulator = 0;

  for (const fetus of fetuses) {
    const raceProfile = getMergedRacePhysiologyProfile(fetus?.race, fetus?.bloodline) || {};
    const gestationSpeed = clamp(fetus?.legacyEggSpeed ?? raceProfile.gestationSpeciesSpeed, GESTATION_SPEED_MIN, GESTATION_SPEED_MAX, 1.0);
    slowestGestation = Math.min(slowestGestation, gestationSpeed);
    birthAccumulator += clamp(raceProfile.birthDifficulty, 0.1, 100, 1.0);
  }

  const averageBirth = birthAccumulator / fetuses.length;
  const fetusCountModifier = getFetusCountBirthModifier(fetuses.length);
  // 胎数折减只算超过母亲那一族正常窝数的部分（1.7.1）：多产物种怀自己的正常窝数不算多胎负担；人类正常窝数 1，照旧从第 2 胎起扣
  const normalLitter = Math.max(1, Math.round(getNormalLitterSize(base?.race, base?.bloodline)));
  const toleranceCountModifier = Math.max(0.6, 1 - (Math.max(0, fetuses.length - normalLitter) * 0.04));
  return {
    gestationSpeciesSpeed: slowestGestation,
    birthDifficulty: clamp(averageBirth * fetusCountModifier, 0.1, 100, originalBio.birthDifficulty),
    breedTolerance: clamp(originalBio.breedTolerance * toleranceCountModifier, 0.1, 100, originalBio.breedTolerance),
  };
}

function round(value, digits = 2) {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function hashUnit(text) {
  let hash = 2166136261;
  for (const char of String(text || '')) {
    hash ^= char.codePointAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return ((hash >>> 0) + 0.5) / 4294967297;
}

function normalFromUniforms(u, v) {
  return Math.sqrt(-2 * Math.log(Math.max(Number.EPSILON, u))) * Math.cos(2 * Math.PI * v);
}

function traitsFromNormals(zBias, zBust, zHip) {
  const z = (value) => Math.max(-3, Math.min(3, value));
  return {
    allocationBias: round(clamp(ALLOCATION_BIAS_SD * z(zBias), -1, 1, 0), 2),
    bustGain: round(clamp(BUST_GAIN_MEAN * Math.exp(BODY_GAIN_LOG_SD * z(zBust)), 0, BUST_GAIN_MAX, BUST_GAIN_MEAN), 2),
    hipGain: round(clamp(HIP_GAIN_MEAN * Math.exp(BODY_GAIN_LOG_SD * z(zHip)), 0, HIP_GAIN_MAX, HIP_GAIN_MEAN), 2),
  };
}

/** 角色卡没写时抽样：母体倾向 N(0, 0.3)，胸臀增长倾向 平均 × e^(0.3z) */
export function sampleBodyTraits(random = Math.random) {
  const n = () => normalFromUniforms(random(), random());
  return traitsFromNormals(n(), n(), n());
}

/**
 * 按名字固定抽样：预设角色、存档迁移与楼层快照都用它，同一个名字每次得到同一组值，
 * 快照还原时不会和主档对不上。
 */
export function deterministicBodyTraits(name) {
  const key = String(name || '');
  const n = (tag) => normalFromUniforms(hashUnit(`${key}#${tag}#u`), hashUnit(`${key}#${tag}#v`));
  return traitsFromNormals(n('bias'), n('bust'), n('hip'));
}

/**
 * 新角色 base 的身体栏位：中性预设（母体倾向 0、增长倾向取平均）。
 * 个体差异在注册时抽样或照角色卡填（registry.js），旧档迁移按名字固定抽样。
 */
export function createBodyBaseFields(physique = 'female') {
  return { physique, ...PHYSIQUE_DEFAULTS[physique], bodyChangedAtMinute: null, allocationBias: 0, bustGain: BUST_GAIN_MEAN, hipGain: HIP_GAIN_MEAN };
}

const isBlank = (value) => value === null || value === undefined || value === '' || typeof value === 'boolean' || !Number.isFinite(Number(value));

/** 合法的体格代号，其余回 null */
export function normalizePhysique(value) {
  return PHYSIQUES.includes(value) ? value : null;
}

/** 读 base 的身体基准与倾向（缺栏位时照体格退回预设，读的时候夹值；0 是有效值） */
export function getBodyBaseline(base = {}) {
  const physique = normalizePhysique(base?.physique) || 'female';
  const defaults = PHYSIQUE_DEFAULTS[physique];
  const read = (key) => (isBlank(base?.[key]) ? defaults[key] : clamp(base[key], 0, BODY_BASE_MAX, defaults[key]));
  return {
    physique,
    frame: read('frame'),
    muscle: read('muscle'),
    build: read('build'),
    bust: read('bust'),
    hip: read('hip'),
    allocationBias: clamp(base?.allocationBias, -1, 1, 0),
    bustGain: clamp(base?.bustGain, 0, BUST_GAIN_MAX, BUST_GAIN_MEAN),
    hipGain: clamp(base?.hipGain, 0, HIP_GAIN_MAX, HIP_GAIN_MEAN),
  };
}

/**
 * 补齐体格五项（1.8.3，就地修改）：先定体格再照它的预设补缺值，合法值（含 0）一律保留，不看活力。
 * fallback 是另一份档案已有的值（双身份先看卵方、缺的才看精方）。
 */
export function fillPhysiqueFields(base, physique = 'female', fallback = null) {
  if (!base || typeof base !== 'object') return base;
  base.physique = normalizePhysique(base.physique) || normalizePhysique(fallback?.physique) || physique;
  for (const key of BODY_VALUE_FIELDS) {
    const source = [base[key], fallback?.[key]].find((value) => !isBlank(value));
    base[key] = source === undefined ? PHYSIQUE_DEFAULTS[base.physique][key] : clamp(source, 0, BODY_BASE_MAX, PHYSIQUE_DEFAULTS[base.physique][key]);
  }
  return base;
}

/** 补齐缺的身体栏位（就地修改）；迁移与注册用。身材上次改变的年龄（bsGrowBody 的门槛）填当下年龄 */
export function ensureBodyBaseFields(base, name = '', { force = false } = {}) {
  if (!base || typeof base !== 'object') return base;
  // force（v14→v15 迁移）：旧档载入时已先和新预设合并，栏位是中性预设值而不是缺栏位，
  // 所以倾向一律按名字重抽、锚点一律填当下年龄；体重、胸、臀维持预设
  if ((force || base.bodyChangedAtAge == null || !Number.isFinite(Number(base.bodyChangedAtAge))) && base.age != null && base.age !== '' && Number.isFinite(Number(base.age))) base.bodyChangedAtAge = Number(base.age);
  const traits = deterministicBodyTraits(name);
  for (const [key, value] of Object.entries(BODY_BASE_DEFAULTS)) {
    if (!Number.isFinite(Number(base[key]))) base[key] = value;
  }
  for (const key of ['allocationBias', 'bustGain', 'hipGain']) {
    if (force || !Number.isFinite(Number(base[key]))) base[key] = traits[key];
  }
  return base;
}

// ---- 母胎分配 ----

function getRaceTolerance(race, bloodline) {
  return clamp(getMergedRacePhysiologyProfile(String(race || ''), bloodline ?? null)?.breedTolerance, 0.01, 100, 1);
}

function getDemandNucleusFactor(fetus) {
  const tags = Array.isArray(fetus?.tags) ? fetus.tags : [];
  const andro = tags.includes('androgenesis');
  const gyno = tags.includes('gynogenesis');
  // 嵌合胎两种核型都有时互相抵消，当一般
  if (andro && !gyno) return DEMAND_NUCLEUS.androgenesis;
  if (gyno && !andro) return DEMAND_NUCLEUS.gynogenesis;
  return 1;
}

/**
 * 每胎索取：这一胎向母体要多少。由母体族与胎儿族承载耐受的差距推得，不分方向
 * （人类怀龙胎、龙娘怀人类胎都比同族吃力），再乘核型（父系基因多要、母系基因克制）。不存。
 * 两边都读种族表（混血按血脉加权）：母体当下的 bio.breedTolerance 在多胎时会打折，
 * 拿它比会让同族双胎也算成跨族。
 */
export function getFetusDemand(profile, fetus) {
  const mother = getRaceTolerance(profile?.base?.race, profile?.base?.bloodline);
  const child = getRaceTolerance(fetus?.race, fetus?.bloodline);
  const gap = Math.abs(Math.log2(mother / child));
  return round(Math.min(DEMAND_MAX, 1 + DEMAND_TOLERANCE_SLOPE * gap) * getDemandNucleusFactor(fetus), 4);
}

function getFetusOwnAge(profile, fetus) {
  const eff = clamp(profile?.pregnant?.effectivePregnantDays, 0, 9999, 0);
  return Math.max(0, eff - clamp(fetus?.conceivedAtDays, 0, 9999, 0));
}

/**
 * 本胎 α：−1 偏养母 ～ +1 偏养宝。母体倾向加上各胎索取（按生长型份量 × 胎重加权）偏离 1 的部分。
 * 没有着床的胎儿（假孕、未孕）时就是母体倾向。
 */
export function getAllocationAlpha(profile) {
  const bias = clamp(profile?.base?.allocationBias, -1, 1, 0);
  const fetuses = (Array.isArray(profile?.pregnant?.fetuses) ? profile.pregnant.fetuses : [])
    .filter((fetus) => fetus && !fetus.pendingImplantation);
  if (fetuses.length === 0) return round(bias, 4);
  let weightSum = 0;
  let demandSum = 0;
  for (const fetus of fetuses) {
    const shape = getFetalGrowthShapeByRace(fetus?.race, fetus?.bloodline, profile?.base?.race || null, profile?.base?.bloodline || null, fetus);
    const weight = getFetalGrowth(getFetusOwnAge(profile, fetus), shape) * clamp(fetus?.weight, 0.33, 3, 1);
    weightSum += weight;
    demandSum += weight * getFetusDemand(profile, fetus);
  }
  const meanDemand = weightSum > 0
    ? demandSum / weightSum
    : fetuses.reduce((sum, fetus) => sum + getFetusDemand(profile, fetus), 0) / fetuses.length;
  return round(clamp(bias + ALPHA_DEMAND_WEIGHT * (meanDemand - 1), -1, 1, bias), 4);
}

export function getAllocationText(alpha) {
  const value = clamp(alpha, -1, 1, 0);
  if (Math.abs(value) < 0.2) return '平衡';
  const side = value < 0 ? '偏养母' : '偏养宝';
  return Math.abs(value) >= 0.6 ? `极度${side}` : side;
}

/** 胎儿消耗的倍率：每胎乘索取由调用端处理，这里是总和乘的母体倾向项 */
export function getDrainBiasFactor(profile) {
  return 1 + DRAIN_BIAS_WEIGHT * clamp(profile?.base?.allocationBias, -1, 1, 0);
}

/** 照料加分给胎儿的倍率 */
export function getFetalGainAllocationFactor(alpha) {
  return 1 + FETAL_GAIN_ALPHA_WEIGHT * clamp(alpha, -1, 1, 0);
}

/** 爆的扣分给胎儿的倍率：偏养宝时母体先扛 */
export function getFetalLossAllocationFactor(alpha) {
  return 1 - FETAL_LOSS_ALPHA_WEIGHT * clamp(alpha, -1, 1, 0);
}

/** 周回归目标：产前护理目标 ＋ 8α，夹在 10～90 */
export function shiftCareTarget(target, alpha) {
  return clamp(Number(target) + TARGET_ALPHA_SHIFT * clamp(alpha, -1, 1, 0), TARGET_MIN, TARGET_MAX, Number(target));
}

/** 母体份额：偏养母 1.75、平衡 1、偏养宝 0.25 */
export function getMaternalShare(alpha) {
  return 1 - 0.75 * clamp(alpha, -1, 1, 0);
}

// ---- 孕期身体增量 ----

const BODY_RAMP_START = PREGNANCY_STAGE_DAYS.胚前期;

/** 胚前期 0、孕早期 smoothstep 接上、14 周起 1：孕期身体与孕肚的孕程项都乘它 */
export function getEarlyBodyRamp(effectivePregnantDays) {
  const days = clamp(effectivePregnantDays, 0, 99999, 0);
  if (days >= FIRST_TRIMESTER_END_DAYS) return 1;
  if (days <= BODY_RAMP_START) return 0;
  const u = (days - BODY_RAMP_START) / (FIRST_TRIMESTER_END_DAYS - BODY_RAMP_START);
  return u * u * (3 - 2 * u);
}

/**
 * 逾期、延产期超过 280 的部分只算一半，上限 1.25。
 * 胚前期（前 5 周）身体不变；孕早期平滑接上，14 周起与原本相同（同胎儿生长曲线的做法）。
 */
export function getBodyProgress(effectivePregnantDays) {
  const days = clamp(effectivePregnantDays, 0, 99999, 0);
  if (days < FIRST_TRIMESTER_END_DAYS) return (days / DUE_DATE_DAYS) * getEarlyBodyRamp(days);
  if (days <= DUE_DATE_DAYS) return days / DUE_DATE_DAYS;
  return Math.min(BODY_PROGRESS_MAX, 1 + 0.5 * ((days - DUE_DATE_DAYS) / DUE_DATE_DAYS));
}

/** 胎量带动：单胎 1、双胎 √2、三胎 √3，最多 2；胎量是 tools.js getFetalBulk */
export function getBulkDrive(bulk, progress) {
  if (!(progress > 0) || !(bulk > 0)) return 1;
  return clamp(Math.sqrt(bulk / Math.min(1, progress)), 1, BULK_DRIVE_MAX, 1);
}

/**
 * 三项孕期增量（体重、胸、臀，单位与基准相同）。
 * input：{ progress, bulkDrive, alpha, care, averageHealthRatio, bustGain, hipGain }
 * - 体重 ＝ 8 × 母体份额 × 护理系数 × p − 偏养宝消瘦（偏养宝又照料差、胎儿健康低时母体被榨瘦）
 * - 胸 ＝ 10 × 胸部倾向 × 胎量带动 × p^0.7 ＋ 0.15 × 体重增量（荷尔蒙长得早，加脂肪外溢）
 * - 臀 ＝ 10 × 臀部倾向 × 胎量带动 × p^1.2 ＋ 0.4 × 体重增量（骨盆长得晚，孕期脂肪偏好堆在臀腿）
 */
export function computeBodyIncrements(input = {}) {
  const p = clamp(input.progress, 0, BODY_PROGRESS_MAX, 0);
  if (p <= 0) return { build: 0, bust: 0, hip: 0 };
  const alpha = clamp(input.alpha, -1, 1, 0);
  const drive = clamp(input.bulkDrive, 1, BULK_DRIVE_MAX, 1);
  const care = BUILD_CARE_FACTORS[input.care] ?? BUILD_CARE_FACTORS.normal;
  const health = clamp(input.averageHealthRatio, 0, 1, 0.5) * 100;
  const thinning = Math.max(0, alpha) * Math.max(0, 50 - health) * BUILD_THINNING_WEIGHT * p;
  const build = BUILD_GAIN_AT_TERM * getMaternalShare(alpha) * care * p - thinning;
  const bust = 10 * clamp(input.bustGain, 0, BUST_GAIN_MAX, BUST_GAIN_MEAN) * drive * p ** 0.7 + FAT_SPILL_BUST * build;
  const hip = 10 * clamp(input.hipGain, 0, HIP_GAIN_MAX, HIP_GAIN_MEAN) * drive * p ** 1.2 + FAT_SPILL_HIP * build;
  return { build: round(build, 2), bust: round(bust, 2), hip: round(hip, 2) };
}

/** 基准＋增量，夹在范围内（胸 0～150，其余 0～100） */
export function combineBody(baseline, increments = {}) {
  return {
    ...(baseline.physique ? { physique: baseline.physique, frame: baseline.frame, muscle: baseline.muscle } : {}),
    build: round(clamp(baseline.build + (Number(increments.build) || 0), 0, BODY_BASE_MAX, baseline.build), 2),
    bust: round(clamp(baseline.bust + (Number(increments.bust) || 0), 0, BUST_MAX, baseline.bust), 2),
    hip: round(clamp(baseline.hip + (Number(increments.hip) || 0), 0, BODY_BASE_MAX, baseline.hip), 2),
  };
}

/** 产后待回落的那一份：随恢复进度线性归零 */
export function decayPostpartumBody(remainder, recoveryProgress) {
  const left = 1 - clamp(recoveryProgress, 0, 1, 0);
  const value = remainder && typeof remainder === 'object' ? remainder : {};
  return {
    build: round((Number(value.build) || 0) * left, 2),
    bust: round((Number(value.bust) || 0) * left, 2),
    hip: round((Number(value.hip) || 0) * left, 2),
  };
}

/** 妊娠结束时拆成留存（加回基准）与回落（产后递减）两份 */
export function splitPregnancyEndIncrements(increments = {}) {
  const retained = {};
  const remainder = {};
  for (const key of ['build', 'bust', 'hip']) {
    const value = Number(increments[key]) || 0;
    retained[key] = round(value * BODY_RETENTION[key], 2);
    remainder[key] = round(value - retained[key], 2);
  }
  return { retained, remainder };
}

// ---- 体态（半人形、非人形）----

/**
 * 角色的体态（race_config 的 bodyPlan：humanoid 人形、hybrid 半人形、beast 非人形、any 形体不定），混血按血脉合并。
 * 身材都是「人类等效值」：半人形指人身上半部（或化人形时），形体不定指平常最常维持的形态；
 * 非人形没有罩杯与臀可言，只用体重比例。
 */
export function getBodyPlan(base = {}) {
  return getMergedRacePhysiologyProfile(String(base?.race || ''), base?.bloodline ?? null)?.bodyPlan || 'humanoid';
}

export function hasHumanFigure(base = {}) {
  return getBodyPlan(base) !== 'beast';
}

// ---- 文字刻度（不给百分比）----

const CUP_LETTERS = ['AAA', 'AA', 'A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M', 'N'];

export function getCupLabel(bust) {
  const index = Math.round(clamp(bust, 0, BUST_MAX, BODY_BASE_DEFAULTS.bust) / 10);
  return CUP_LETTERS[Math.max(0, Math.min(CUP_LETTERS.length - 1, index))];
}

/** 骨架五级的名字；照整数显示值判读，数值本身不吸附 */
export function getFrameText(frame) {
  const value = Math.round(clamp(frame, 0, BODY_BASE_MAX, 50));
  if (value <= 12) return '纤巧';
  if (value <= 37) return '纤细';
  if (value <= 62) return '标准';
  if (value <= 87) return '宽厚';
  return '魁梧';
}

/** 肌肉量六级的名字；活力不参与 */
export function getMuscleText(muscle) {
  const value = Math.round(clamp(muscle, 0, BODY_BASE_MAX, 50));
  if (value < 20) return '极低';
  if (value < 40) return '偏低';
  if (value < 60) return '标准';
  if (value < 80) return '发达';
  if (value < 95) return '高度发达';
  return '极度发达';
}

const BUILD_WORDS = Object.freeze([
  // [体重上限, 肌肉偏低, 标准, 发达, 高度发达]
  [20, '纤弱', '纤瘦', '精瘦', '精瘦、肌肉分明'],
  [40, '纤弱', '偏瘦', '精实', '精瘦、肌肉分明'],
  [60, '柔弱匀称', '匀称', '结实匀称', '健美'],
  [80, '丰腴绵软', '丰满', '壮硕', '壮硕、肌肉厚实'],
  [Infinity, '肥软', '丰硕', '厚实壮硕', '力量型壮硕'],
]);

/** 体重 × 肌肉量（1.8.3 起不看活力）：量由体重比例给，肉还是肌肉由 muscle 给 */
export function getBuildText(build, muscle) {
  const value = clamp(build, 0, BODY_BASE_MAX, BODY_BASE_DEFAULTS.build);
  const row = BUILD_WORDS.find(([limit]) => value < limit);
  const strength = isBlank(muscle) ? 50 : Math.round(clamp(muscle, 0, BODY_BASE_MAX, 50));
  return row[strength < 40 ? 1 : strength < 60 ? 2 : strength < 80 ? 3 : 4];
}

// ---- 肌肉线条清晰度（1.8.3）：显示时推导，不存档，也不回写 muscle 或 build ----

const smooth = (t) => { const x = Math.max(0, Math.min(1, t)); return x * x * (3 - 2 * x); };

/** 全身线条清晰度 0–1：肌肉量给上限，体重再遮蔽。瘦但没有肌肉的人不会因为瘦就有线条 */
export function getMuscleDefinition({ muscle, build } = {}) {
  const strength = isBlank(muscle) ? 50 : clamp(muscle, 0, BODY_BASE_MAX, 50);
  const weight = isBlank(build) ? 50 : clamp(build, 0, BODY_BASE_MAX, 50);
  const visible = Math.max(0, Math.min(1, (strength - 25) / 65));
  return round(visible * (1 - 0.75 * smooth((weight - 30) / 70)), 4);
}

/** 腹肌保留倍率的取样点：[孕肚大小, 倍率]，中间线性接上，分娩与产后恢复都不会跳 */
const ABDOMEN_RETENTION_POINTS = Object.freeze([[0, 1], [0.9, 0.85], [2.5, 0.6], [4.75, 0.3], [7, 0.1], [8, 0]]);

/** 腹肌保留倍率 0–1：只看实际孕肚负荷（getBellySize），不看孕周 */
export function getAbdomenRetention(bellySize) {
  const size = Math.max(0, Number(bellySize) || 0);
  for (let index = 1; index < ABDOMEN_RETENTION_POINTS.length; index += 1) {
    const [right, end] = ABDOMEN_RETENTION_POINTS[index];
    if (size > right) continue;
    const [left, start] = ABDOMEN_RETENTION_POINTS[index - 1];
    return round(start + (end - start) * ((size - left) / (right - left)), 4);
  }
  return 0;
}

/** 腹肌线条：全身清晰度再乘腹部负荷；胸、臀腿的线条用 getMuscleDefinition */
export function getAbdomenDefinition({ muscle, build, bellySize } = {}) {
  return round(getMuscleDefinition({ muscle, build }) * getAbdomenRetention(bellySize), 4);
}

export function getHipText(hip) {
  const value = clamp(hip, 0, BODY_BASE_MAX, BODY_BASE_DEFAULTS.hip);
  if (value < 25) return '窄';
  if (value < 45) return '偏窄';
  if (value < 60) return '适中';
  if (value < 80) return '丰满';
  return '宽大丰满';
}

/** 孕肚大小的文字级距（主线状态与叙事导演共用） */
export const BELLY_SIZE_TIERS = Object.freeze([[0.3, '平坦'], [1.5, '微隆'], [3.5, '明显隆起'], [6, '浑圆'], [8, '足月大小'], [10, '硕大'], [Infinity, '巨大（任何衣服都包不住）']]);

/** 孕肚落在第几级（0 是平坦） */
export function getBellySizeTier(value) {
  const num = Number(value) || 0;
  const index = BELLY_SIZE_TIERS.findIndex(([limit]) => num < limit);
  return index < 0 ? BELLY_SIZE_TIERS.length - 1 : index;
}

export function describeBellySize(value) {
  return BELLY_SIZE_TIERS[getBellySizeTier(value)][1];
}

/**
 * 孕期对行动与体力的拖累（1.7.1 承载耐受重新定位）：照后台的 pregnant.fetalEnergyDrain 换成白话，
 * 与症状、需求上涨、羊膜磨损同一个数（各胎负荷 × 索取 ÷ 母体承载耐受），不另起一套。
 * 人类单胎：孕 120 天约 0.41、180 天约 0.74、足月约 0.90～0.93；双胎足月约 1.88～1.93。
 * 耐受 5 单胎足月约 0.18，耐受 3 约 0.25～0.30；大窝多产族正常窝数足月多落 0.5～1.57（明显～沉重）
 */
export const PREGNANCY_BURDEN_TIERS = Object.freeze([
  [0.25, '几乎无碍，照常行动'],
  [0.5, '略有负担：久站久走容易累，弯腰不便'],
  [0.8, '明显负担：动作放慢、容易喘、常要扶腰歇息'],
  [1.6, '沉重：步履蹒跚、起身吃力，剧烈活动力不从心'],
  [Infinity, '极其沉重：行动大受限制，多半要人搀扶或卧床'],
]);

export function describePregnancyBurden(fetalEnergyDrain, bellySize = 0) {
  const drain = Math.max(0, Number(fetalEnergyDrain) || 0);
  const text = PREGNANCY_BURDEN_TIERS.find(([limit]) => drain < limit)[1];
  // 肚子明明很大却没什么负担：点明是她扛得住，免得模型照外观写成步履蹒跚
  return Number(bellySize) >= 6 && drain < PREGNANCY_BURDEN_TIERS[1][0] ? `孕肚虽大，身体扛得住：${text}` : text;
}

/** 胸部比孕前大了多少（增量的罩杯数，四舍五入到半个） */
export function getBustGrowthText(increment) {
  const cups = Math.round((Number(increment) || 0) / 5) / 2;
  if (cups < 0.5) return '';
  return `比孕前大了约${cups}个罩杯`;
}

// ---- 衣柜算子（只改 outfit.pregFit.gap，不改孕肚大小与身体）----

/**
 * 显怀系数：同样的孕肚大小，多早藏不住。只乘在遮蔽那一维。
 * 高挑、结实、丰腴、大胸的人较晚显怀，瘦小、经产的人较早。夹 0.6～1.4。
 * input：{ sigma（同族标准差）, muscle, build, bust（当下，含孕期增量）, births }
 */
export function getShowingFactor(input = {}) {
  const sigma = clamp(input.sigma, -3, 3, 0);
  const build = clamp(input.build, 0, BODY_BASE_MAX, BODY_BASE_DEFAULTS.build);
  const bust = clamp(input.bust, 0, BUST_MAX, BODY_BASE_DEFAULTS.bust);
  const births = Math.max(0, Number(input.births) || 0);
  const height = -0.06 * sigma;
  const muscle = -0.003 * ((isBlank(input.muscle) ? 50 : clamp(input.muscle, 0, BODY_BASE_MAX, 50)) - 50);
  const weight = build < 40 ? 0.1 * ((40 - build) / 40) : build > 60 ? -0.2 * ((build - 60) / 40) : 0;
  const parity = Math.min(0.25, 0.1 * births);
  const chest = bust > 50 ? -Math.min(0.2, 0.03 * ((bust - 50) / 10)) : 0;
  return round(clamp(1 + height + muscle + weight + parity + chest, 0.6, 1.4, 1), 4);
}

/** 足月前人人都会藏不住：孕程 60%→100% 之间系数平滑收敛到 1 */
export function getShowingConvergence(effectivePregnantDays) {
  const x = clamp((clamp(effectivePregnantDays, 0, 99999, 0) / DUE_DATE_DAYS - 0.6) / 0.4, 0, 1, 0);
  return x * x * (3 - 2 * x);
}

export function getEffectiveShowingFactor(factor, effectivePregnantDays) {
  const t = getShowingConvergence(effectivePregnantDays);
  return round(clamp(factor, 0.6, 1.4, 1) * (1 - t) + t, 4);
}

/** 胸部孕期增量撑紧内衣的程度：每长一个罩杯 0.75，最多 3 */
export function getBustSupportPenalty(bustIncrement) {
  const cups = Math.max(0, Number(bustIncrement) || 0) / 10;
  return round(Math.min(3, 0.75 * cups), 2);
}
