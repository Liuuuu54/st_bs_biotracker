/**
 * 胎儿标签：给一颗胎儿标注「它是怎么来的／它现在处于什么特殊状态」。
 *
 * 分两类来源，合并后去重：
 * 1. 可从既有栏位推导的（嵌合体、代孕、自交）——不落盘。存量存档不需要迁移就能显示，
 *    也不会出现「资料改了但标签还留着旧的」这种两份真相打架的情况。
 * 2. 推导不出来的（同卵分裂、胎内回归、异期复孕、孕中孕、雄雌核发生）
 *    ——写进 fetus.tags 落盘。这些事件的证据在发生当下就消失了：同卵分裂产生的复制体
 *    和原胚在栏位上完全一样，事后无从分辨；未来那几项则根本没有对应栏位。
 *
 * 本模块是纯资料层，不依赖引擎也不依赖宿主 API。
 */

/**
 * id 稳定且与语言无关（落盘的是 id，不是中文字），label 供介面显示，
 * short 只在该标签真的出现在本轮 payload 时才注入提示词——与种族短叙述同规则，
 * 没用到的标签不占 token。
 */
export const FETUS_TAG_CATALOG = [
  {
    id: 'chimera',
    label: '嵌合体',
    derived: true,
    short: '两颗以上的受精卵在著床前融合成了一个个体，所以它身上同时带有多套血统与性别来源。',
  },
  {
    id: 'surrogacy',
    label: '代孕',
    derived: true,
    short: '卵来自 provider，承载者只提供子宫、不是遗传母亲。出生后孩子通常登记回 provider 名下。',
  },
  {
    id: 'selfing',
    label: '自交',
    derived: true,
    short: '父方与遗传母方是同一个人，双亲同源。',
  },
  {
    id: 'identical',
    label: '同卵',
    short: '著床时由同一颗受精卵分裂而来；带同一个 identicalGroup 的几胎基因一致。',
  },
  // ── 以下标签由事件发生当下写入，事后仅凭一般亲代栏位无法完整反推。
  {
    id: 'rebirth',
    label: '胎内回归',
    short: '一名已经出生的角色重新回到子宫内、成为这一胎。产出后是全新的个体，与原来那个人在系统上不是同一笔资料；原角色仍然存在，只是被冻结。',
  },
  {
    id: 'superfetation',
    label: '异期复孕',
    short: '母体已经怀孕后才又受精或植入的一胎。它比同腹其他胎儿晚形成或进入子宫，孕龄与发育都落后一截，出生时通常明显更小，但仍与先来那胎一起娩出。',
  },
  {
    id: 'nested',
    label: '孕中孕',
    short: '它长在另一颗胎儿的体内（nestedInEmbryoId 指向作为宿主的那一胎）。它的母亲就是那颗胎儿本身、父亲是精液来源，所以承载者这一胎次会同时生下孩子与孙辈；两者一起娩出。宿主是胎转卵生时，壳合拢后它被一起封在里面，胎膜无法单独破开，只会随宿主一起娩出。',
  },
  {
    id: 'diapause',
    label: '滞育',
    short: '受精后没有马上着床，带着精方的种先睡了一段时间才醒来着床（1.6.4）；孕龄从醒来著床起算，比受精那天晚得多。',
  },
  {
    id: 'androgenesis',
    label: '雄核发生',
    short: '细胞核只来自父方，母方仅提供卵细胞质与孕育环境。',
  },
  {
    id: 'gynogenesis',
    label: '雌核发生',
    short: '细胞核只来自母方，精子仅触发发育而不提供遗传物质。',
  },
];

const TAG_BY_ID = new Map(FETUS_TAG_CATALOG.map((tag) => [tag.id, tag]));
const TAG_ORDER = new Map(FETUS_TAG_CATALOG.map((tag, index) => [tag.id, index]));

export function isKnownFetusTag(id) {
  return TAG_BY_ID.has(String(id || ''));
}

/** 未收录的 id 一律丢弃：落盘资料只允许出现目录里有的标签 */
export function sanitizeFetusTagList(value) {
  if (!Array.isArray(value)) return [];
  const seen = new Set();
  for (const item of value) {
    const id = String(item || '').trim();
    if (isKnownFetusTag(id)) seen.add(id);
  }
  return sortFetusTags([...seen]);
}

function sortFetusTags(ids) {
  return [...ids].sort((a, b) => (TAG_ORDER.get(a) ?? 999) - (TAG_ORDER.get(b) ?? 999));
}

function splitSources(value) {
  return String(value || '')
    .split(/\s*[×Xx]\s*/)
    .map((part) => part.trim())
    .filter(Boolean);
}

/** 遗传母方名单：优先取 providerSources，再退到 provider，最后是嵌合体的母源 */
function maternalNames(fetus, carrierName) {
  if (Array.isArray(fetus?.providerSources) && fetus.providerSources.length > 0) {
    return fetus.providerSources.map((item) => String(item || '').trim()).filter(Boolean);
  }
  const provider = String(fetus?.provider || '').trim();
  if (provider) return splitSources(provider);
  if (Array.isArray(fetus?.chimera?.maternalSources) && fetus.chimera.maternalSources.length > 0) {
    return fetus.chimera.maternalSources.map((item) => String(item || '').trim()).filter(Boolean);
  }
  const carrier = String(carrierName || '').trim();
  return carrier ? [carrier] : [];
}

/**
 * 一颗胎儿（或一笔孩子记录）当前的完整标签集合。
 * @param context.carrierName 承载者名字；判断代孕与自交都要拿它作基准
 */
export function deriveFetusTags(fetus, { carrierName = '' } = {}) {
  if (!fetus || typeof fetus !== 'object') return [];
  const found = new Set(sanitizeFetusTagList(fetus.tags));
  const carrier = String(carrierName || '').trim();

  if (fetus.chimera) found.add('chimera');

  const mothers = maternalNames(fetus, carrier);
  if (carrier && mothers.some((name) => name && name !== carrier)) found.add('surrogacy');

  const fathers = splitSources(fetus.fathers).filter((name) => name && name !== '未知');
  if (fathers.length > 0 && mothers.length > 0 && fathers.some((name) => mothers.includes(name))) {
    found.add('selfing');
  }

  return sortFetusTags([...found]);
}

export function getFetusTagLabel(id) {
  return TAG_BY_ID.get(String(id || ''))?.label || String(id || '');
}

export function getFetusTagLabels(ids) {
  return (Array.isArray(ids) ? ids : []).map(getFetusTagLabel);
}

/** 提示词用：只描述本轮真的出现过的标签 */
export function describeFetusTags(ids) {
  const wanted = new Set((Array.isArray(ids) ? ids : []).filter(isKnownFetusTag));
  return FETUS_TAG_CATALOG
    .filter((tag) => wanted.has(tag.id))
    .map((tag) => `  - ${tag.id}（${tag.label}）：${tag.short}`);
}
