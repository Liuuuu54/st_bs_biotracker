// 子宫像素图的版面：只读角色状态，算出 96×120 画布上要画什么、画在哪。
// 纯函式，不碰 DOM、不写回状态；状态改变时算一次，绘制层每帧只照着画。
// 几何沿用 Sol 6 试作：子宫在画框中央随孕程从小长到大，胎儿按左右顺序排格、
// 按下降位置分高度，再做有轮数上限的推挤。
import { FIRST_TRIMESTER_END_DAYS, LABOR_STAGES, PREGNANCY_STAGE_DAYS } from './stage_config.js';
import { describeFetalPosition, getAfterbirthStatus, getCervicalSeal, getFetusGrowthShape, getGestationPools, getLaborObstruction, getPendingAfterbirth, getPregnancyPressureRisk, isFetusKnownToCharacter, isSpermStoreOpen } from './tools.js';
import { getSpermStorageDays, getSpermStoreCapacity, getSpermStoreEntries } from './sperm_store.js';
import { getFetalGrowth } from './fetal_growth.js';
import { getDisclosedFetusSex } from './egg_incubation.js';
import { getFetusRow, getFetusSide, hasWombSlot, reconcileWombSlots } from './womb_space.js';
import { deriveOrganShared, getNutrients, getOrganOfFetus, getOrganPosition, getSacId, getSupplyShare } from './nourishment.js';
import {
  EMPTY_STAGES,
  FULL_TERM_DAYS,
  GESTATION_STAGES,
  getEmptyLining,
  getPressureLevel,
  getProfileSemenCapacity,
  getSemenCapacity,
  getUterusOccupyingFetuses,
} from './semen_capacity.js';

// 精液容量搬到 semen_capacity.js，与引擎的溢出共用；这里转出给既有的呼叫端
export { getSemenCapacity };

export const UTERUS_CANVAS = Object.freeze({ width: 96, height: 120 });
export const MAX_DRAWN_FETUSES = 5;
/** 阴道长度（像素）：相称时 22，随鞘相对体型的级数变化 */
export const SHEATH_BASE_LENGTH = 22;
export const SHEATH_MIN_LENGTH = 14;
export const SHEATH_MAX_LENGTH = 32;
/** 剑的宽度（像素）：相称时 9 */
export const SWORD_BASE_WIDTH = 9;
export const SWORD_WIDTH_STEP = 2;

/**
 * 两支量尺在画布上的栏位：子宫那支在子宫左侧（子宫很大时贴着画布左缘），产道那支在产道左侧。
 * 绘制（uterus_render.js）与页面上的数字（index.js）共用。
 */
export function getUterusGaugeColumns(layout) {
  const womb = layout?.womb || {};
  return { womb: Math.max(5, Math.round((womb.cx ?? 48) - (womb.rx ?? 20) - 7)), sheath: Math.round((womb.cx ?? 48) - 13) };
}

/**
 * 插入中的契合画面：从 base.penetrationFit（插入时结算、拔出清除）读，不重算。
 * tier 0–4 对应恰好契合、略有落差、明显不合、极不相称、体型悬殊；direction 正是剑大（硬挤）、负是鞘大（松脱）。
 * 剑的宽度照分段一段差 2 像素（产道内宽 6、外宽 8），所以每一段在画面上都分得出来。
 * 魔法消弭体型差、可变体型一律是恰好契合；旧纪录没有带正负号的差距时也当恰好契合画。
 */
export function getPenetrationFitView(record) {
  if (!record || typeof record !== 'object') return null;
  const diff = record.sizeBridge ? 0 : Number(record.diff);
  if (!Number.isFinite(diff)) return { tier: 0, direction: 0, swordWidth: SWORD_BASE_WIDTH, swordLength: SHEATH_BASE_LENGTH, diff: null };
  const gap = Math.abs(diff);
  const tier = gap < 0.5 ? 0 : gap < 1.5 ? 1 : gap < 2.5 ? 2 : gap < 4 ? 3 : 4;
  return {
    tier,
    direction: tier === 0 ? 0 : Math.sign(diff),
    // 每一段差 2 像素、一律奇数（左右对称）：剑大 11、13、15、17，鞘大 7、5、3、1（细针）
    swordWidth: SWORD_BASE_WIDTH + Math.sign(diff) * SWORD_WIDTH_STEP * tier,
    // 长度跟着粗细等比例（相称时与产道同长 22）：剑大 27、32、37、42，鞘大 17、12、7，细针 6
    swordLength: Math.max(6, Math.round(SHEATH_BASE_LENGTH * (SWORD_BASE_WIDTH + Math.sign(diff) * SWORD_WIDTH_STEP * tier) / SWORD_BASE_WIDTH)),
    diff,
  };
}

// 胚胎／中期／后期外形与羊膜囊可见，跟孕期曆的孕中期（14 周）、孕晚期（28 周）起点对齐；胚前期与孕早期共用胚胎图
const MID_TRIMESTER_DAYS = FIRST_TRIMESTER_END_DAYS;
const LATE_TRIMESTER_DAYS = FIRST_TRIMESTER_END_DAYS + PREGNANCY_STAGE_DAYS.孕中期;
const SAC_VISIBLE_DAYS = MID_TRIMESTER_DAYS;

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const finite = (value, fallback = 0) => (Number.isFinite(Number(value)) ? Number(value) : fallback);

/** 子宫外形在某一行的半宽；下半部收窄成梨形。pad 往外扩、shift 整体下移 */
export function wombRadius(womb, y, pad = 0, shift = 0) {
  const ry = womb.ry + pad;
  const n = (y - womb.cy - shift) / ry;
  if (Math.abs(n) >= 1) return 0;
  return Math.max(0, Math.round((womb.rx + pad) * Math.sqrt(1 - n * n) * (n > 0 ? 1 - 0.43 * n : 1)));
}

/** 产后刚生完的子宫约等于孕 20 周的大小 */
const POSTPARTUM_START_SIZE_DAYS = 140;
/** 精液灌满时子宫微胀的像素 */
const SEMEN_SWELL_PX = 1;


/** 孕程长大曲线：头三个月几乎不变，之后加速 */
function getGrowth(days) {
  return clamp(days / FULL_TERM_DAYS, 0, 1) ** 1.7;
}

/** 孕晚期子宫颈缩短（9 → 4 像素） */
function getCervicalLength(days) {
  const t = clamp((days - 168) / 112, 0, 1);
  return 9 - Math.round(5 * t * t * (3 - 2 * t));
}

/**
 * 胎儿图块规格：胚型、孕期，以及胎背方位决定的镜像与朝向。
 * 胎背朝右的左右翻转；胎背朝后（枕后位）时脸朝外，画出眼睛与嘴，朝前时看到背脊
 */
export function getFetusSpriteSpec(fetus, ownAge, pregnant) {
  const backSide = String(fetus?.backSide || '');
  let type = String(fetus?.embryoType || '胎生');
  let stage = getSpriteStage(ownAge);
  if (pregnant && (type === '卵生' || type === '胎转卵生')) {
    const organ = getOrganOfFetus(pregnant, fetus);
    if (organ?.kind === 'yolk' && (organ.state === 'depleted' || organ.integrity <= 0)) {
      type = '卵胎生';
      stage = Math.max(stage, 1);
    } else if (type === '胎转卵生') {
      if (organ?.kind === 'placenta') type = '胎生';
      if (organ?.kind === 'yolk') stage = Math.max(stage, 2);
    }
  }
  return {
    type,
    stage,
    mirror: backSide.startsWith('右'),
    posterior: backSide.endsWith('后'),
  };
}

/** 胎儿图块阶段：以自身孕龄分头三个月（胚前、孕早）、孕中、孕晚 */
export function getSpriteStage(ownAge) {
  if (ownAge < MID_TRIMESTER_DAYS) return 0;
  if (ownAge < LATE_TRIMESTER_DAYS) return 1;
  return 2;
}

/** 胎位角量化成 8 个方向（每 45°），像素图块旋转才干净。0° 为头位 */
export function quantizeAngle(angle) {
  const normalized = ((finite(angle) % 360) + 360) % 360;
  return (Math.round(normalized / 45) * 45) % 360;
}

/** 胎囊分组改读 sacId（1.7.0）：同卵只共胎盘、各自羊膜囊的各画各的囊 */
function getSharedSacKey(fetus) {
  const sac = getSacId(fetus);
  return sac > 0 ? `s${sac}` : `e${fetus?.embryoId}`;
}

const ORGAN_RETAINING_STAGES = new Set(['第二产程', '第三产程']);

/**
 * 供养器官的画面资料（1.7.0）：只画至少一胎有画出来的器官，以及胎儿生完、还留在宫壁上的胎盘。
 * 共用层级、份额（换算成两胎为 0.5 的相对值，三胎以上也用同一组阈值）与目前位置在这里推好；
 * 同一颗蛋壳里各自一颗卵黄的几笔卵黄并成一颗多黄巨蛋；胎转卵生按实际连结的器官显示。
 */
function buildOrganViews(pregnant, items, stage, occupants) {
  const organs = getNutrients(pregnant);
  if (organs.length === 0) return [];
  const fetuses = Array.isArray(pregnant.fetuses) ? pregnant.fetuses : [];
  const itemById = new Map(items.map((item) => [item.embryoId, item]));
  const views = [];
  const shells = new Map();
  const known = new Map(occupants.map(f => [f.embryoId, f]));
  const drawnShells = new Set(items.map(item => getSacId(known.get(item.embryoId))).filter(Boolean));
  for (const organ of organs) {
    const base = {
      id: organ.id,
      state: organ.state,
      integrity: organ.integrity,
      compressedBy: organ.compressedBy || null,
    };
    if (organ.embryoIds.length === 0) {
      if (organ.kind !== 'yolk' && ORGAN_RETAINING_STAGES.has(stage)) {
        views.push({ ...base, kind: organ.kind, embryoIds: [], shared: 'none', shares: null, position: getOrganPosition(organ, pregnant), efficiency: organ.efficiency });
      }
      continue;
    }
    // 后排同壳成员参与蛋体造型，但不增加前排图块。未揭晓的成员不计入。
    const memberIds = organ.embryoIds.filter(id => known.has(id));
    const sac = organ.kind === 'yolk' && memberIds.length ? getSacId(known.get(memberIds[0])) : 0;
    if (!memberIds.some(id => itemById.has(id)) && !(sac && drawnShells.has(sac))) continue;
    const n = organ.embryoIds.length;
    let shares = null;
    if (n >= 2) {
      const relative = Object.fromEntries(organ.embryoIds.map((id) => [id, 0.5 * n * getSupplyShare(fetuses.find((fetus) => fetus.embryoId === id), organ)]));
      if (Object.values(relative).some((value) => Math.abs(value - 0.5) >= 0.02)) shares = relative;
    }
    if (organ.kind === 'yolk') {
      const view = { ...base, kind: 'yolk', embryoIds: memberIds, shared: memberIds.length > 1 ? 'all' : 'none',
        shares: memberIds.length === n ? shares : null, reserve: organ.reserve };
      if (sac > 0) {
        if (!shells.has(sac)) shells.set(sac, []);
        shells.get(sac).push(view);
      } else {
        views.push(view);
      }
      continue;
    }
    views.push({ ...base, kind: organ.kind, embryoIds: [...organ.embryoIds], shared: deriveOrganShared(organ, fetuses), shares, position: getOrganPosition(organ, pregnant), efficiency: organ.efficiency });
  }
  for (const group of shells.values()) {
    if (group.length === 1) {
      views.push(group[0]);
      continue;
    }
    // 同壳多黄：各自的卵黄并成一颗巨蛋（大小看平均存量，不画分隔线）
    views.push({
      ...group[0],
      embryoIds: group.flatMap((view) => view.embryoIds),
      shared: 'outer',
      shares: null,
      reserve: group.reduce((sum, view) => sum + (Number(view.reserve) || 0), 0) / group.length,
      integrity: Math.min(...group.map((view) => Number(view.integrity) || 0)),
      compressedBy: group.find((view) => view.compressedBy)?.compressedBy || null,
    });
  }
  return views;
}

/**
 * 孕液、宫颈与产后组织的画面资料（1.7.5，plan/V175_FLUID_PLAN.md §9.1）：每次更新画面时推一次，不写回存档。
 * pools 只列至少有一名画面认得的成员的池；embryoIds 只列认得的成员（照这个对应图块，别用阵列顺序猜），
 * 量照全池算（含画面外与未察觉的成员）。ratio 为 V/N，N 为零时 null；volumeMl 为实际余量。
 * ruptured 专指可破水的膜已破（羊膜）；宫腔乳液池、殼内液恒为 false。没有妊娠时回 null，画法退回旧版。
 */
export function buildGestationView(profile, knownIds) {
  const cervicalSeal = getCervicalSeal(profile);
  if (cervicalSeal === null) return null;
  const known = knownIds instanceof Set ? knownIds : new Set(knownIds || []);
  const pools = getGestationPools(profile)
    .map((pool) => ({ pool, embryoIds: pool.members.map((member) => member.embryoId).filter((id) => known.has(id)) }))
    .filter(({ embryoIds }) => embryoIds.length > 0)
    .map(({ pool, embryoIds }) => ({
      key: pool.key,
      embryoIds,
      medium: pool.medium,
      ratio: pool.ratio === null ? null : Math.round(pool.ratio * 1000) / 1000,
      volumeMl: Math.round(pool.volume),
      ruptured: pool.ruptured,
      // 孵后宫腔液（主案 §3）：孵化未满 1 有效孕日、V < 0.7N ≤ T、有回补且不外漏时，画面与小手机写「孵后正在补充」
      ...(pool.refilling ? { refilling: true } : {}),
    }));
  // 第三产程：逐件状态（只有队首有进度；硬卡停在原处）与本轮已排出；孕期候选膜不投影
  const status = getAfterbirthStatus(profile);
  const afterbirth = status
    ? status.items.map(({ id, type, label, severity, head, progress, blocked }) => ({ id, type, label, severity, head, progress: Math.round(progress * 1000) / 1000, blocked }))
    : getPendingAfterbirth(profile).map(({ id, type, severity }) => ({ id: String(id), type, severity: Number(severity) }));
  return {
    cervicalSeal: Math.round(cervicalSeal * 10) / 10,
    pools,
    afterbirth,
    ...(status?.expelled.length ? { afterbirthExpelled: status.expelled } : {}),
  };
}

/**
 * @param profile 角色状态（只读）
 * @param options.libidoCap、options.pressureCap 由呼叫端依阶段算好的上限
 * @param options.stageProgress 未孕阶段的进度 0～1（月经期出血量、内膜厚度用）
 */
/**
 * 储精囊（1.6.3）：有能力才画。fill 是囊里的量对囊容量的比例；layers 由先存的到后存的（画在底下的先），
 * 每位精方一层、最多三层；open 为 false 时（孕中期起、产后恢复）宫颈封着，收放的动画不播。
 */
function spermStoreView(profile) {
  const capacity = getSpermStoreCapacity(profile);
  if (!(getSpermStorageDays(profile) > 0)) return null;
  const groups = new Map();
  for (const entry of getSpermStoreEntries(profile?.base)) {
    const male = String(entry.male || '');
    const group = groups.get(male) || { value: 0, at: Infinity };
    group.value += Number(entry.value) || 0;
    group.at = Math.min(group.at, Number(entry.storedAtMinute) || 0);
    groups.set(male, group);
  }
  const total = [...groups.values()].reduce((sum, group) => sum + group.value, 0);
  const ordered = [...groups.values()].sort((a, b) => a.at - b.at);
  const layers = ordered.slice(0, 2).map((group) => group.value / (total || 1));
  if (ordered.length > 2) layers.push(1 - layers.reduce((sum, value) => sum + value, 0));
  return {
    fill: total > 0 ? clamp(total / Math.max(1, capacity), 0.08, 1) : 0,
    layers,
    open: isSpermStoreOpen(profile),
  };
}

/**
 * 要画的胎儿：宫腔区只画 Z0 那一排（最多 MAX_DRAWN_FETUSES 胎，照左右格位 side，再按 embryoId），
 * 入口与产道另外画（1.7.3 中央入口：后排胜者直接出现在入口，不必换到 Z0；同一胎只画一次）。
 * 宫内所有胎（含未揭晓的）都占格，只画看得见的。回传 { cavity, inlet }
 */
function pickDrawnFetuses(allFetuses, occupants, presenting, gestating) {
  if (!gestating || occupants.length === 0) return { cavity: [], inlet: [] };
  const inWomb = allFetuses.filter((fetus) => fetus && !fetus.pendingImplantation
    && !(fetus.nestedInEmbryoId && !fetus.nestedReleased && allFetuses.some((host) => host?.embryoId === fetus.nestedInEmbryoId)));
  let slotOf = (fetus) => fetus;
  if (!inWomb.every(hasWombSlot)) {
    const copies = inWomb.map((fetus) => ({ ...fetus }));
    reconcileWombSlots(copies, { sacOf: getSacId, pinned: new Set(presenting ? [copies[inWomb.indexOf(presenting)]].filter(Boolean) : []) });
    const map = new Map(inWomb.map((fetus, i) => [fetus, copies[i]]));
    slotOf = (fetus) => map.get(fetus) || fetus;
  }
  const pastInlet = (fetus) => finite(fetus.descentStage, -2) >= 0;
  // 入口与产道：先露在前，其余（互锁的第二胎、同殼成员）照 embryoId
  const inlet = occupants.filter(pastInlet)
    .sort((a, b) => (b === presenting) - (a === presenting) || finite(a.embryoId) - finite(b.embryoId));
  const front = occupants.filter((fetus) => !pastInlet(fetus) && getFetusRow(slotOf(fetus)) === 0);
  front.sort((a, b) => (getFetusSide(slotOf(a)) - getFetusSide(slotOf(b))) || (finite(a.embryoId) - finite(b.embryoId)));
  return { cavity: front.slice(0, MAX_DRAWN_FETUSES), inlet };
}

export function computeUterusLayout(profile, options = {}) {
  const base = profile?.base || {};
  const pregnant = profile?.pregnant || {};
  const stage = String(base.stage || '').trim();
  const allFetuses = Array.isArray(pregnant.fetuses) ? pregnant.fetuses : [];
  const effectiveDays = Math.max(0, finite(pregnant.effectivePregnantDays));
  const gestating = GESTATION_STAGES.includes(stage);
  const days = gestating ? effectiveDays : 0;

  // 看得见、已着床的胎儿；被包在宿主体内的内胎另外挂在宿主身上。
  // 一般受孕在着床前没有 pendingImplantation 标记，靠「还在月经周期阶段」判断，所以只在妊娠阶段取胎儿
  const visible = gestating
    ? allFetuses.filter((fetus) => fetus && !fetus.pendingImplantation && isFetusKnownToCharacter(fetus))
    : [];
  const isEnclosed = (fetus) => Boolean(fetus.nestedInEmbryoId) && !fetus.nestedReleased
    && visible.some((host) => host.embryoId === fetus.nestedInEmbryoId);
  const occupants = visible.filter((fetus) => !isEnclosed(fetus));

  // 宫腔只画前壁侧 Z0（一排最多 5 胎），左右照格位；还没格位的旧档在副本上补齐，不写回存档。
  // 1.7.3：入口按中央深度投影、产道照产程独立画，不占 Z0 的五胎名额
  const showsPresenting = stage === '产兆前驱' || LABOR_STAGES.includes(stage);
  const presentingId = showsPresenting ? pregnant.presentingEmbryoId : null;
  const presenting = occupants.find((fetus) => fetus.embryoId === presentingId) || null;
  const picked = pickDrawnFetuses(allFetuses, occupants, presenting, gestating);
  // 渲染器逆序绘制：入口独立投影在前，宫腔保持原本的左右顺序。
  const drawn = [...picked.inlet, ...picked.cavity];

  const pressureCap = Math.max(1, finite(options.pressureCap, 50));
  const pressureRatio = clamp(finite(base.uterinePressure) / pressureCap, 0, 1);
  const pressureLevel = getPressureLevel(pressureRatio);
  const emptyStage = visible.length === 0 && EMPTY_STAGES.includes(stage) ? stage : null;
  const emptyProgress = clamp(finite(options.stageProgress), 0, 1);
  const wallInset = emptyStage
    ? Math.min(9, getEmptyLining(emptyStage, emptyProgress) + pressureLevel)
    : 7 + pressureLevel;

  // 产后子宫刚生完约孕 20 周大，随恢复进度缩回原大（子宫复旧）；假孕的子宫本身不会变大，只是内膜较厚
  const sizeDays = emptyStage === '产后恢复' ? POSTPARTUM_START_SIZE_DAYS * (1 - emptyProgress) ** 1.5 : days;
  const growth = getGrowth(sizeDays);
  const extra = Math.max(0, picked.cavity.length - 1) * 1.1;
  const womb = {
    cx: 48,
    cy: Math.round(53 + growth * 2),
    rx: Math.round(11 + growth * 26 + extra),
    ry: Math.round(12 + growth * 32 + extra * 0.7),
  };

  // 精液：液面按「目前量 ÷ 容量」画，到容量时刚好到宫腔顶。
  // 未孕到容量是「灌满」：子宫微胀 1 像素、宫口滴漏；怀孕到容量是「浸满」：精液填在羊膜囊之间，
  // 膜线沾上精液色，子宫不再胀（已撑大，绷紧的是胎儿），宫颈有黏液栓所以滴得更慢更少。只是画面，精液量不减
  const totalSperm = (Array.isArray(base.sperms) ? base.sperms : []).reduce((sum, item) => sum + Math.max(0, finite(item?.value)), 0);
  const bodyFetuses = getUterusOccupyingFetuses(profile);
  const semenCapacity = getProfileSemenCapacity(profile, { pressureCap, stageProgress: emptyProgress });
  const semenFull = totalSperm > 0 && totalSperm >= semenCapacity;
  const semenSoaked = semenFull && bodyFetuses.length > 0;
  const semenOverflow = semenFull ? clamp((totalSperm - semenCapacity) / semenCapacity, 0, 1) : 0;
  if (semenFull && !semenSoaked) {
    womb.rx += SEMEN_SWELL_PX;
    womb.ry += SEMEN_SWELL_PX;
  }
  womb.top = womb.cy - womb.ry;
  womb.bottom = womb.cy + womb.ry;

  const neckLength = getCervicalLength(days);
  const canalTop = womb.bottom + Math.max(0, neckLength - 5);
  // 阴道（鞘）照她自己的身体比例画：相对值 ＝ 鞘 − 她的体型（高挑的人相对偏短、娇小的偏长，鞘偏移与经产扩张照加），
  // 每级体积翻倍、长度 ×2^(1/3)。夹在 14～32 像素，并留在画布内；经产松宽的再宽 1 像素。
  const sheath = options.sheath || {};
  const canalLength = Math.min(clamp(Math.round(SHEATH_BASE_LENGTH * 2 ** (finite(sheath.relative) / 3)), SHEATH_MIN_LENGTH, SHEATH_MAX_LENGTH),
    Math.max(SHEATH_MIN_LENGTH, UTERUS_CANVAS.height - 2 - canalTop));
  const tract = { neckTop: womb.bottom - 1, neckLength, canalTop, canalBottom: canalTop + canalLength, canalLength, canalLoose: sheath.loose ? 1 : 0 };

  const libidoCap = Math.max(1, finite(options.libidoCap, 100));
  const libidoHeat = clamp((finite(base.libido) / libidoCap - 0.27) / 0.73, 0, 1);

  const innerRy = womb.ry - wallInset;
  const cavityHeight = Math.max(1, innerRy * 2);
  const fluidHeight = totalSperm <= 0
    ? 0
    : Math.max(1, Math.round(cavityHeight * Math.min(1, totalSperm / semenCapacity) ** 0.7));

  const obstruction = gestating ? getLaborObstruction(profile) : null;
  const blocked = new Set(obstruction?.embryoIds || []);

  const n = picked.cavity.length;
  const locked = obstruction?.type === 'twin_lock'
    ? picked.inlet.filter(f => blocked.has(f.embryoId) && f.descentStage === 0) : [];
  // 接着供养器官的胎儿：图块里固定的脐带擦掉，改由器官层画活动连线
  const fedFetuses = new Set(getNutrients(pregnant).flatMap((organ) => organ.embryoIds));
  const squeeze = n < 3 ? 1 : n === 3 ? 0.82 : n === 4 ? 0.7 : 0.61;
  const room = womb.rx - 8;
  const gap = n <= 1 ? 0 : Math.min(18, (room * 1.65) / (n - 1));
  const freeY = womb.cy + 4;
  const topStep = Math.max(5, Math.round(innerRy * 0.6));
  const lowStep = Math.max(2, Math.round(innerRy * 0.25));
  const levelOf = (fetus) => clamp(Math.round(finite(fetus.descentStage, -2)), -3, 3);
  // 同一层的几胎上下错开一点；只在同层里交替，幅度小于到相邻层距离的一半，宫中与低位才不会错开到同一个高度
  const staggerOf = (fetus) => {
    const level = levelOf(fetus);
    if (level >= 0) return 0;
    const peers = drawn.filter((other) => levelOf(other) === level);
    if (peers.length < 2) return 0;
    const reach = level === -3 ? topStep : lowStep;
    const amount = Math.min(n >= 3 ? 7 : 3, Math.floor(reach * 0.4));
    return peers.indexOf(fetus) % 2 ? amount : -amount;
  };
  // 各层的上下界（到相邻层的中线为止）：推挤与错开都不越界，画出来宫顶、宫中、低位的高低一定分得开
  const topMid = freeY - topStep / 2;
  const lowMid = freeY + lowStep / 2;
  const levelBand = (level) => (level === -3 ? [-Infinity, topMid - 0.5]
    : level === -2 ? [topMid + 0.5, lowMid - 0.5]
      : level === -1 ? [lowMid + 0.5, Infinity] : [-Infinity, Infinity]);
  const items = drawn.map((fetus) => {
    const ownAge = Math.max(0, effectiveDays - Math.max(0, finite(fetus.conceivedAtDays)));
    // 图块大小照生长型份量（足月为 1；画布有限，逾期不再放大）
    const grown = clamp(getFetalGrowth(ownAge, getFetusGrowthShape(profile, fetus)), 0, 1);
    const weight = clamp(finite(fetus.weight, 1), 0.33, 3);
    const naturalSize = Math.max(2, Math.round((1.5 + 20.5 * grown) * Math.sqrt(weight)));
    // 互锁时给两侧各留半幅，在宫口上方保留可辨认的轮廓。
    const size = locked.length === 2 && locked.includes(fetus)
      ? Math.min(naturalSize, Math.max(5, Math.round(innerRy * 0.43))) : naturalSize;
    const descent = levelOf(fetus);
    const stagger = staggerOf(fetus);
    const y = descent === -3 ? freeY - topStep + stagger
      : descent === -2 ? freeY + stagger
        : descent === -1 ? freeY + lowStep + stagger
          : descent === 0 ? freeY + Math.max(3, Math.round(innerRy * 0.55))
            : womb.bottom - 6 + descent * 8;
    return {
      embryoId: fetus.embryoId,
      embryoType: fetus.embryoType,
      index: visible.indexOf(fetus),
      x: womb.cx + (descent >= 0 ? 0 : (picked.cavity.indexOf(fetus) - (n - 1) / 2) * gap),
      y,
      size,
      squeeze: locked.length === 2 && locked.includes(fetus) ? 0.72 : squeeze,
      descent,
      ownAge,
      angle: quantizeAngle(fetus.tendencyAngle),
      sprite: { ...getFetusSpriteSpec(fetus, ownAge, pregnant), ...(fedFetuses.has(fetus.embryoId) ? { stripCord: true } : {}) },
      sacKey: getSharedSacKey(fetus),
      amnion: clamp(finite(fetus.amnionDurability, 100), -100, 100),
      presenting: fetus === presenting,
      obstruction: blocked.has(fetus.embryoId) ? obstruction.type : null,
      gender: String(getDisclosedFetusSex(fetus) || ''),
      affinity: clamp(finite(fetus.affinity), -50, 50),
      inner: [],
    };
  });

  // 有轮数上限的推挤：同囊可重叠，入口与产道独立投影，不推挤 Z0
  for (let pass = 0; pass < 12; pass += 1) {
    for (let i = 0; i < items.length; i += 1) {
      for (let j = i + 1; j < items.length; j += 1) {
        const a = items[i];
        const b = items[j];
        if (a.sacKey === b.sacKey || a.descent >= 0 || b.descent >= 0) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const limit = (a.size + b.size) * squeeze * 0.52 + 3;
        if (Math.abs(dx) < limit && Math.abs(dy) < (a.size + b.size) * 0.55) {
          const push = Math.min(0.7, (limit - Math.abs(dx)) * 0.13);
          a.x -= push;
          b.x += push;
          // 上下照层次推开：层次高的往上（同层照当下谁高），推挤不会把宫中挤到低位之下
          const up = a.descent !== b.descent ? Math.sign(b.descent - a.descent) : (b.y >= a.y ? 1 : -1);
          a.y -= 0.16 * up;
          b.y += 0.16 * up;
        }
      }
    }
    for (const item of items) {
      if (item.descent >= 0) {
        // 互锁共用一个 H 位，按先露顺序向中轴两侧错开，产道仍居中。
        if (locked.length === 2 && item.descent === 0 && blocked.has(item.embryoId)) {
          const offset = clamp(Math.round(innerRy * 0.27), 4, 10);
          item.x = womb.cx + (item.embryoId === locked[0].embryoId ? -offset : offset);
        }
        continue;
      }
      const [bandTop, bandBottom] = levelBand(item.descent);
      item.y = clamp(item.y, bandTop, bandBottom);
      item.y = clamp(item.y, womb.top + wallInset - 2 + item.size * 0.6, womb.bottom - wallInset - item.size * 0.6);
      const edge = wombRadius(womb, item.y);
      const maxX = Math.max(0, edge - wallInset + 1 - item.size * item.squeeze * 0.54);
      item.x = clamp(item.x, womb.cx - maxX, womb.cx + maxX);
    }
  }
  for (const item of items) {
    item.x = Math.round(item.x);
    item.y = Math.round(item.y);
  }

  // 孕中孕：内胎画在宿主图块里面，不占母体格位
  for (const fetus of visible.filter(isEnclosed)) {
    const host = items.find((item) => item.embryoId === fetus.nestedInEmbryoId);
    if (!host) continue;
    const ownAge = Math.max(0, effectiveDays - Math.max(0, finite(fetus.conceivedAtDays)));
    host.inner.push({
      embryoId: fetus.embryoId,
      index: visible.indexOf(fetus),
      // 照内胎自己的生长型长大（与母体格位的胎儿同一条公式），最多画到宿主的六成，免得挤出宿主
      size: Math.max(2, Math.min(Math.round(host.size * 0.6), Math.round((1.5 + 20.5 * clamp(getFetalGrowth(ownAge, getFetusGrowthShape(profile, fetus)), 0, 1)) * Math.sqrt(clamp(finite(fetus.weight, 1), 0.33, 3))))),
      sprite: getFetusSpriteSpec(fetus, ownAge, pregnant),
      angle: quantizeAngle(fetus.tendencyAngle),
    });
  }

  // 胎囊：同卵共用一个，外框包住全部成员；孕龄够大才画
  const sacScale = 0.7 + 0.3 * Math.min(days / LATE_TRIMESTER_DAYS, 1);
  const sacs = [];
  for (const key of [...new Set(items.map((item) => item.sacKey))]) {
    const members = items.filter((item) => item.sacKey === key);
    if (Math.max(...members.map((item) => item.ownAge)) < SAC_VISIBLE_DAYS) continue;
    const xs = members.map((item) => item.x);
    const ys = members.map((item) => item.y);
    const halfW = Math.max(...members.map((item) => item.size * item.squeeze * sacScale + 2));
    const halfH = Math.max(...members.map((item) => item.size * sacScale + 2));
    sacs.push({
      key,
      embryoIds: members.map((item) => item.embryoId),
      cx: Math.round((Math.min(...xs) + Math.max(...xs)) / 2),
      cy: Math.round((Math.min(...ys) + Math.max(...ys)) / 2),
      rx: Math.round((Math.max(...xs) - Math.min(...xs)) / 2 + halfW),
      ry: Math.round((Math.max(...ys) - Math.min(...ys)) / 2 + halfH),
      durability: Math.min(...members.map((item) => item.amnion)),
    });
  }

  const summary = visible.length === 0
    ? `${stage || '未设定'}，子宫内没有胎儿`
    : `${stage}，${visible.length} 胎：${visible.map((fetus, i) => `第${i + 1}胎${describeFetalPosition(pregnant, fetus)}`).join('，')}`;

  return {
    canvas: UTERUS_CANVAS,
    stage,
    gestating,
    days,
    growth,
    womb,
    tract,
    penetrationFit: getPenetrationFitView(base.penetrationFit),
    // 种族外观（1.6.0）：卵巢造型与底色、产道纹理、子宫叠色；由呼叫端照种族表与外观设定给，没有就照原本的画法
    appearance: options.appearance || null,
    // 精方的剑射精后锁住（1.6.0）：{ knot } 有球结时入口卡一颗黑影球，没有时入口一圈收紧的亮边
    lock: base.penetrationLocked === true ? { knot: options.lockKnot === true } : null,
    // 处女膜（1.6.0）：'intact' 完整、'torn' 殘痕、null 不画（孕夫不画，照 experience.virginity）
    hymen: options.hymen === 'intact' || options.hymen === 'torn' ? options.hymen : null,
    wallInset,
    pressureRatio,
    pressureLevel,
    emptyStage,
    emptyProgress,
    libidoHeat,
    fluidHeight,
    semenCapacity,
    semenFull,
    semenSoaked,
    semenOverflow,
    spermStore: spermStoreView(profile),
    lateBulge: days >= LATE_TRIMESTER_DAYS,
    // 延产期在宫颈画封口；子宫乏力在宫壁画妊娠纹似的细纹（都不改宫壁颜色，免得跟宫压变色混在一起）
    extensionSeal: stage === '延产期',
    atony: clamp(Math.floor(finite(base.uterineAtony)), 0, 9),
    fetuses: items,
    sacs,
    // 供养器官（1.7.0）：画在宫壁、羊水腔与胎儿前后的那一层；没有 nutrients[] 就是空的，不乱掷位置
    organs: gestating ? buildOrganViews(pregnant, items, stage, occupants) : [],
    hiddenCount: Math.max(0, occupants.length - drawn.length),
    obstruction: obstruction ? { type: obstruction.type, embryoIds: [...blocked], message: String(obstruction.message || '') } : null,
    // 孕液池、宫颈封闭度与第三产程待排项（1.7.5）：可缺，缺了照旧版画
    gestationView: gestating ? buildGestationView(profile, new Set(visible.map((fetus) => Number(fetus.embryoId)))) : null,
    pressureRisk: getPregnancyPressureRisk(profile),
    summary,
  };
}
