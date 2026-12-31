// 衣着四维（1.8.2）：藏肚、容身两条量表对着孕肚看；保暖、掀解各自 0–4，另外算成「保暖与环境」「掀解」两个状态。
export const WARDROBE_DIMENSIONS = Object.freeze(['masking', 'capacity', 'warmth', 'access']);
/** 只有这两维跟孕肚大小比余裕（outfit.pregFit） */
export const WARDROBE_BELLY_DIMENSIONS = Object.freeze(['masking', 'capacity']);

export const WARDROBE_MAIN_LEVELS = Object.freeze({
  masking: Object.freeze({ very_low: 2, low: 4, medium: 6, high: 8 }),
  capacity: Object.freeze({ tight: 1, fitted: 3, stretch: 7, loose: 9 }),
  warmth: Object.freeze({ light: 1, normal: 2, warm: 3 }),
  access: Object.freeze({ hard: 1, normal: 2, easy: 3 }),
});

export const WARDROBE_MAIN_LEVEL_LABELS = Object.freeze({
  masking: Object.freeze({ very_low: '極低', low: '低', medium: '中', high: '高' }),
  capacity: Object.freeze({ tight: '緊繃', fitted: '合身', stretch: '彈性', loose: '寬鬆' }),
  warmth: Object.freeze({ light: '輕薄', normal: '普通', warm: '保暖' }),
  access: Object.freeze({ hard: '難解', normal: '普通', easy: '易解' }),
});

export const DEFAULT_MAIN_FIT_PROFILE = Object.freeze({
  masking: 'medium', capacity: 'fitted', warmth: 'normal', access: 'normal',
});

export const WARDROBE_ACCESSORY_CATEGORIES = Object.freeze([
  'underwear', 'outerwear', 'waist', 'footwear', 'headwear', 'ornament', 'other',
]);

export const WARDROBE_ACCESSORY_CATEGORY_LABELS = Object.freeze({
  underwear: '內衣', outerwear: '外搭', waist: '腰腹帶', footwear: '鞋襪', headwear: '頭飾',
  ornament: '飾品', other: '其他',
});

export const WARDROBE_ACCESSORY_EFFECTS = Object.freeze({
  masking_up: Object.freeze({ dimension: 'masking', amount: 2, label: '藏肚上升' }),
  masking_down: Object.freeze({ dimension: 'masking', amount: -2, label: '藏肚下降' }),
  capacity_up: Object.freeze({ dimension: 'capacity', amount: 2, label: '容身上升' }),
  capacity_down: Object.freeze({ dimension: 'capacity', amount: -2, label: '容身下降' }),
  warmth_up: Object.freeze({ dimension: 'warmth', amount: 1, label: '保暖上升' }),
  warmth_down: Object.freeze({ dimension: 'warmth', amount: -1, label: '保暖下降' }),
  access_up: Object.freeze({ dimension: 'access', amount: 1, label: '掀解上升' }),
  access_down: Object.freeze({ dimension: 'access', amount: -1, label: '掀解下降' }),
});

// ---- 1.8.1 以前的旧栏位 ----
// 存档、匯入、快照与还照旧格式写的模型都会带进来；这里接住，写出去一律新键。旧承托维度没有对应，直接略去。
const LEGACY_CONVENIENCE_TO_ACCESS = Object.freeze({ inconvenient: 'hard', normal: 'normal', convenient: 'easy' });
const LEGACY_EFFECTS = Object.freeze({ convenience_up: 'access_up', convenience_down: 'access_down' });
const LEGACY_CATEGORIES = Object.freeze({ support: 'waist' });

export const DEFAULT_WARDROBE_ITEM = Object.freeze({
  id: 0, name: '全裸', note: '未着衣物。', slot: 'main',
  masking: 0, capacity: 10, warmth: 0, access: 3,
});

export function createDefaultWardrobeItem() { return { ...DEFAULT_WARDROBE_ITEM }; }

function readLevel(dimension, value) {
  const direct = String(value ?? '').trim();
  return Object.hasOwn(WARDROBE_MAIN_LEVELS[dimension], direct) ? direct : null;
}

const WARM_WORDS = /毛衣|毛呢|大衣|厚|羽[绒絨]|加[绒絨]|抓[绒絨]|棉[袄襖袍]|皮草|毛皮|皮裘|裘|冬[装裝衣]|雪地/;
const LIGHT_WORDS = /薄|[纱紗]|背心|泳[衣装裝]|比基尼|吊[带帶]|蕾[丝絲]|透[视視明]|[凉涼]|夏[装裝衣季]|肚兜/;

/** 没写保暖档位时照衣名与部件猜；两边的词都有（薄大衣、羽绒背心）就当普通 */
function guessWarmth(value) {
  const text = [value?.name, ...(Array.isArray(value?.parts) ? value.parts : [])].map((part) => String(part ?? '')).join(' ');
  const warm = WARM_WORDS.test(text);
  if (warm === LIGHT_WORDS.test(text)) return DEFAULT_MAIN_FIT_PROFILE.warmth;
  return warm ? 'warm' : 'light';
}

function normalizeFitProfile(value) {
  const source = value?.fitProfile && typeof value.fitProfile === 'object' ? value.fitProfile : {};
  const legacyAccess = String(source.convenience ?? '').trim();
  return {
    masking: readLevel('masking', source.masking) || DEFAULT_MAIN_FIT_PROFILE.masking,
    capacity: readLevel('capacity', source.capacity) || DEFAULT_MAIN_FIT_PROFILE.capacity,
    warmth: readLevel('warmth', source.warmth) || guessWarmth(value),
    access: readLevel('access', source.access)
      || (Object.hasOwn(LEGACY_CONVENIENCE_TO_ACCESS, legacyAccess) ? LEGACY_CONVENIENCE_TO_ACCESS[legacyAccess] : DEFAULT_MAIN_FIT_PROFILE.access),
  };
}

/** 同一维度只留一个：新键优先于旧键换来的，其余先写的优先；换算与去重做完才套两项上限 */
function normalizeAccessoryEffects(value) {
  const picked = new Map();
  for (const raw of Array.isArray(value?.effects) ? value.effects : []) {
    const text = String(raw ?? '').trim();
    const legacy = Object.hasOwn(LEGACY_EFFECTS, text);
    const effect = legacy ? LEGACY_EFFECTS[text] : text;
    if (!Object.hasOwn(WARDROBE_ACCESSORY_EFFECTS, effect)) continue;
    const { dimension } = WARDROBE_ACCESSORY_EFFECTS[effect];
    const existing = picked.get(dimension);
    if (!existing || (existing.legacy && !legacy)) picked.set(dimension, { effect, legacy });
  }
  return [...picked.values()].slice(0, 2).map(({ effect }) => effect);
}

function getAccessoryCategory(value) {
  const category = String(value?.category ?? '').trim();
  if (Object.hasOwn(LEGACY_CATEGORIES, category)) return LEGACY_CATEGORIES[category];
  return WARDROBE_ACCESSORY_CATEGORIES.includes(category) ? category : 'other';
}

const emptyMetrics = () => Object.fromEntries(WARDROBE_DIMENSIONS.map((key) => [key, 0]));

export function getWardrobeItemMetrics(item) {
  if (!item || typeof item !== 'object') return emptyMetrics();
  if (Number(item.id) === 0 && item.slot !== 'accessory') {
    return Object.fromEntries(WARDROBE_DIMENSIONS.map((key) => [key, DEFAULT_WARDROBE_ITEM[key]]));
  }
  if (item.slot === 'accessory') {
    const metrics = emptyMetrics();
    for (const effect of normalizeAccessoryEffects(item)) {
      const definition = WARDROBE_ACCESSORY_EFFECTS[effect];
      metrics[definition.dimension] += definition.amount;
    }
    return metrics;
  }
  const profile = normalizeFitProfile(item);
  return Object.fromEntries(WARDROBE_DIMENSIONS.map((key) => [key, WARDROBE_MAIN_LEVELS[key][profile[key]]]));
}

export function normalizeWardrobeItemId(value, fallback = null) {
  if (value === 'nude') return 0;
  const numeric = Number(value);
  if (Number.isInteger(numeric) && numeric >= 0) return numeric;
  return fallback;
}

export const DEFAULT_WEAR_STATE = '整齐';
const WEAR_STATE_MAX_LENGTH = 12;

export function sanitizeWearState(value, fallback = DEFAULT_WEAR_STATE) {
  const text = String(value ?? '').replace(/[|;\r\n]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!text) return fallback;
  return Array.from(text).slice(0, WEAR_STATE_MAX_LENGTH).join('');
}

/**
 * 藏肚与容身的上限：平常加总夹在 10（三胎足月的孕肚大小）。穿着任一件「特制孕妇用品」
 * （maternity，例如孕肚托、魔法伸缩布料）时放宽到 15，叠得够高就压得住爆表的孕肚。
 */
export const WARDROBE_DIMENSION_CAP = 10;
export const WARDROBE_MATERNITY_CAP = 15;
/** 保暖与掀解的上限，不受孕妇用品影响 */
export const WARDROBE_CLIMATE_CAP = 4;

// ---- 保暖、漏风与掀解 ----

/** 撑开衣摆露肚、或衣服掀开敞开时，保暖漏掉多少算「漏风」；孕腹产热到多少算「高」 */
const DRAFTY_MIN = 0.6;
const HIGH_BELLY_HEAT = 0.6;
const OPEN_WEAR_DRAFT = 0.8;
const MAX_DRAFT = 1.5;
/** 孕肚到这么大（约孕六七月），弯腰伸手解衣服就不顺 */
const ACCESS_BELLY_SIZE = 6;
export const WARDROBE_ACCESS_LABELS = Object.freeze(['困難', '不便', '普通', '易掀易解', '易掀易解']);

const NEGATED_OPEN = /(?:未|[没沒]有?|不|[别別]|[无無])(?:[被曾再]|有)?(?:掀[起开開]?|撩[起开開]?|敞[开開]?|解(?:[开開]|[扣带帶])?|半[脱脫褪])/g;
const OPEN_WORDS = /掀|撩|敞|解[扣开開了带帶]|[扣带帶][子扣]?.{0,2}解|半[脱脫褪]/;
/** wearState 写的是掀起、撩起、敞开、解扣、半脱吗；「未解扣」之类的否定不算 */
export function isWearOpened(wearState) {
  return OPEN_WORDS.test(String(wearState ?? '').replace(NEGATED_OPEN, ' '));
}

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const round3 = (value) => Math.round(value * 1000) / 1000;

/**
 * 保暖与掀解的派生值，只描述衣物与身体的客观条件；怕不怕冷、舒不舒服由模型照人物与种族写。
 * items 是实际穿着（主服＋配件）；没有主服记录＝衣着未知（known:false）。
 */
export function describeClothing({ items = null, bellySize = 0, wearState = '' } = {}) {
  const belly = Math.max(0, Number(bellySize) || 0);
  const bellyHeat = round3(clamp(belly / 12, 0, 1.2));
  const heatInfo = { bellyHeat, highBellyHeat: bellyHeat >= HIGH_BELLY_HEAT };
  if (!Array.isArray(items) || !items.some((item) => item?.slot !== 'accessory')) {
    return {
      thermal: { known: false, clothWarmth: null, draftPenalty: null, effectiveWarmth: null, drafty: false, ...heatInfo },
      access: { known: false, base: null, level: null, label: '未知' },
    };
  }
  const sum = (key) => items.reduce((total, item) => total + (Number(item?.[key]) || 0), 0);
  const cap = items.some((item) => item?.maternity === true) ? WARDROBE_MATERNITY_CAP : WARDROBE_DIMENSION_CAP;
  const capacityGap = clamp(sum('capacity'), 0, cap) - belly;
  const clothWarmth = clamp(sum('warmth'), 0, WARDROBE_CLIMATE_CAP);
  const draftPenalty = Math.min(MAX_DRAFT, clothWarmth, clamp(-capacityGap / 4, 0, 1) + (isWearOpened(wearState) ? OPEN_WEAR_DRAFT : 0));
  const base = clamp(sum('access'), 0, WARDROBE_CLIMATE_CAP);
  const level = base < 3 && (belly >= ACCESS_BELLY_SIZE || capacityGap < 0) ? Math.max(0, base - 1) : base;
  return {
    thermal: { known: true, clothWarmth, draftPenalty: round3(draftPenalty), effectiveWarmth: round3(clothWarmth - draftPenalty), drafty: draftPenalty >= DRAFTY_MIN, ...heatInfo },
    access: { known: true, base, level, label: WARDROBE_ACCESS_LABELS[level] },
  };
}

export function normalizeWardrobeItem(value, { allowMissingId = false } = {}) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const hasId = Object.hasOwn(value, 'id') && value.id !== undefined;
  if (hasId && (!Number.isInteger(value.id) || value.id < 0)) return null;
  const id = Number.isInteger(value.id) && value.id >= 0 ? value.id : null;
  const name = String(value.name || '').trim();
  const slot = String(value.slot || '').trim() === 'accessory' ? 'accessory' : 'main';
  const note = String(value.note || '').trim();
  if ((id === null && !allowMissingId) || !name) return null;
  if (id === 0 && slot === 'main') return createDefaultWardrobeItem();
  const parts = slot === 'main' && Array.isArray(value.parts)
    ? value.parts.map((part) => String(part ?? '').trim()).filter(Boolean).slice(0, 6)
    : [];
  const semantic = slot === 'main'
    ? { fitProfile: normalizeFitProfile(value) }
    : { category: getAccessoryCategory(value), effects: normalizeAccessoryEffects(value) };
  const item = { id, name, note, slot, ...(parts.length ? { parts } : {}), ...semantic, ...(value.maternity === true ? { maternity: true } : {}),
    // 服装像素覆层的外观设定：这里不解读，原样带着
    ...(value.visual && typeof value.visual === 'object' ? { visual: structuredClone(value.visual) } : {}) };
  return { ...item, ...getWardrobeItemMetrics(item) };
}

export function normalizeTransientOutfitItems(value) {
  if (!Array.isArray(value)) return [];
  const items = [];
  for (const source of value) {
    const item = normalizeWardrobeItem(source);
    if (!item || item.id === 0 || items.some((existing) => existing.id === item.id)) continue;
    items.push({ ...item, source: 'transient' });
  }
  return items;
}

export function resolveWardrobeItemRef(items, ref, slot = '') {
  if (ref === undefined || ref === null) return null;
  const list = (Array.isArray(items) ? items : []).filter((item) => item && (!slot || item.slot === slot));
  if (typeof ref === 'number' || typeof ref === 'boolean') {
    const numeric = Number(ref);
    if (!Number.isInteger(numeric) || numeric < 0) return null;
    return list.find((item) => item.id === numeric) || null;
  }
  const text = String(ref).trim();
  if (!text) return null;
  if (/^\d+$/.test(text)) return list.find((item) => item.id === Number(text)) || null;
  if (text === 'nude') return list.find((item) => item.id === 0) || null;
  const lower = text.toLowerCase();
  const byName = list.find((item) => String(item.name || '').trim() === text)
    || list.find((item) => String(item.name || '').trim().toLowerCase() === lower);
  return byName || null;
}

export function getNextWardrobeItemId(items) {
  const used = new Set((Array.isArray(items) ? items : []).map((item) => Number(item?.id)).filter((id) => Number.isInteger(id) && id >= 0));
  let candidate = 1;
  for (const id of used) if (id >= candidate) candidate = id + 1;
  while (used.has(candidate)) candidate += 1;
  return candidate;
}

// ---- 存档正规化（卵方与精方共用，1.8.3 从 state.js 搬来）----

export function normalizeWardrobeState(value) {
  const items = [];
  for (const source of (Array.isArray(value?.items) ? value.items : [])) {
    const item = normalizeWardrobeItem(source);
    if (!item || items.some((existing) => existing.id === item.id)) continue;
    items.push(item);
  }
  if (!items.some((item) => item.id === 0)) items.unshift(createDefaultWardrobeItem());
  return { enabled: true, items };
}

function normalizePregFitState(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const normalizeGap = (gapValue) => {
    const next = Number(gapValue);
    if (!Number.isFinite(next)) return 0;
    return Math.max(-20, Math.min(20, next));
  };
  const gapSource = value.gap && typeof value.gap === 'object' ? value.gap : {};
  // 孕肚大小是身体量（tools.js getBellySize），即时算出不存；旧档的 pregWearPressure 在这里丢弃
  const totalsSource = value.totals && typeof value.totals === 'object' ? value.totals : null;
  const cap = Number(value.cap) === 15 ? 15 : 10;
  return {
    ...(totalsSource ? { totals: Object.fromEntries(WARDROBE_BELLY_DIMENSIONS.map((key) => [key, Math.max(0, Math.min(15, Number(totalsSource[key]) || 0))])) } : {}),
    cap,
    gap: {
      masking: normalizeGap(gapSource.masking),
      capacity: normalizeGap(gapSource.capacity),
    },
  };
}

export function normalizeOutfitState(value, wardrobe) {
  const wardrobeItems = Array.isArray(wardrobe?.items) ? wardrobe.items : [];
  const transientItems = normalizeTransientOutfitItems(value?.transientItems);
  const availableItems = [...wardrobeItems, ...transientItems];
  const hasItem = (id, slot = '') => availableItems.some((item) => item.id === id && (!slot || item.slot === slot));
  const requestedMainId = value?.mainItemId === null || value?.mainItemId === undefined
    ? null
    : normalizeWardrobeItemId(value.mainItemId, null);
  const mainItemId = requestedMainId !== null && hasItem(requestedMainId, 'main') ? requestedMainId : null;
  const accessoryItemIds = Array.isArray(value?.accessoryItemIds)
    ? value.accessoryItemIds
      .map((item) => normalizeWardrobeItemId(item))
      .filter((id, index, list) => id !== null && list.indexOf(id) === index && hasItem(id, 'accessory'))
    : [];
  return {
    mainItemId,
    accessoryItemIds,
    transientItems,
    wearState: sanitizeWearState(value?.wearState),
    pregFit: normalizePregFitState(value?.pregFit),
  };
}
