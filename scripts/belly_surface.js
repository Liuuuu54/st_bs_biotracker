// 180 族孕肚特写「纯肤色＋腹背分色＋胸／阴部花样＋分区表面材质＋乳头类型＋13 衍生极性光晕」正式模块（1.8.0）。
// 纯计算、不碰 DOM，Node 可测；预览页 previews/belly-race-surface-preview.html 与插件主体共用这一份数据源。
// 设计原则（零外挂配饰、画布永不外扩）：
//   1. skin＝侧腰／背侧主色（与 scripts/vulva_race_presets.js 表皮主色呼应）；
//   2. ventral＝正面胸腹／孕肚底盘色（反影分色）；null 表匀色；
//   3. pattern＝表面花纹（spots/stripes/calico 严格限在侧腰 atFlank，abdomen 严格限在正面腹肚）；
//   4. chestMark＝胸口花样（none / bib / gorget / crescent / gem）；
//   5. pubicMark＝阴部／下腹耻丘花样（none / tuft / wombCrest / pelvisTransition）；
//   6. nipple＝乳头类型（human / multi / teat / slit / none / node）；
//   7. zones＝[胸, 腹, 胯] 正面材质；flank＝侧腰／背侧材质；育儿袋预设由 scripts/belly_pouch.js 统一管理。

import { BELLY_SKIN_BASE, BELLY_THEME_MODES, createBellyPalette, halfTint } from './belly_render.js';
import { getBaseRaceName, pickDominantRaceName } from './race_config.js';
import { mixHex } from './vulva_params.js';

const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
const mod = (value, n) => ((value % n) + n) % n;
const isHex = (value) => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value);

function noise(x, y, seed = 0) {
  const hash = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1013904223);
  const mixed = Math.imul(hash ^ (hash >>> 13), 1274126177);
  return ((mixed ^ (mixed >>> 16)) >>> 0) / 4294967296;
}

function packedColor(hex, alpha = 255) {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return (((alpha & 0xff) << 24) | (b << 16) | (g << 8) | r) >>> 0;
}

function unpackRgbHex(packed) {
  const r = packed & 0xff;
  const g = (packed >>> 8) & 0xff;
  const b = (packed >>> 16) & 0xff;
  return `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

function hexLuma(hex) {
  const r = parseInt(hex.slice(1, 3), 16) / 255;
  const g = parseInt(hex.slice(3, 5), 16) / 255;
  const b = parseInt(hex.slice(5, 7), 16) / 255;
  return 0.299 * r + 0.587 * g + 0.114 * b;
}

export const BELLY_MATERIALS = Object.freeze({
  smooth: '光滑',
  fur: '短毛',
  denseFur: '厚短毛',
  feathers: '羽毛',
  softFeathers: '细绒羽',
  barredFeathers: '横斑羽',
  looseFeathers: '松散羽丝',
  snowyFeathers: '雪鸮断斑羽',
  scales: '细鳞',
  coarseScales: '粗鳞',
  slantedScales: '错排斜鳞',
  plates: '弧形腹甲',
  chitin: '甲壳',
  polishedChitin: '亮面甲壳',
  bands: '腹节色带',
  mothDown: '蛾绒',
  honey: '蜜黄透腹',
  bark: '树皮纤维',
  gills: '菌褶纹',
  crystal: '晶面',
  stone: '粗岩肌理',
  wax: '蜡质柔光',
  seams: '接缝',
  metal: '金属拉丝',
  pixel: '像素扫描',
  ink: '墨晕飞白',
  shadow: '影雾流纹',
  slime: '黏液光泽',
});

export const BELLY_PATTERNS = Object.freeze({
  none: '无副色（匀色）',
  ventral: '正面底盘（腹背分色）',
  ventralWide: '宽正面底盘（圆腹浅底）',
  saddle: '环身鞍斑',
  chest: '胸部色斑',
  abdomen: '正面腹斑／透腹（限腹面）',
  spots: '侧腰斑点＋正面底盘',
  stripes: '侧腰横斑＋正面底盘',
  calico: '侧腰三花斑＋洁白底盘',
  gradient: '上下渐层',
  veins: '灵纹／叶脉',
  marbled: '石纹／雾纹／墨纹',
});

export const BELLY_CHEST_MARKS = Object.freeze({
  none: '无胸口花样',
  bib: '胸前绒毛／羽领',
  gorget: '虹彩喉胸斑',
  crescent: '月轮胸斑',
  gem: '胸口魔石／花蕊印',
});

export const BELLY_PUBIC_MARKS = Object.freeze({
  none: '无阴部花样',
  tuft: '耻丘毛簇／深色阴毛区',
  wombCrest: '下腹魔纹／淫纹',
  pelvisTransition: '下胯鳞甲／花萼过渡',
});

export const BELLY_NIPPLE_TYPES = Object.freeze({
  human: '标准人型',
  multi: '多对乳列（胸＋腹伴生）',
  teat: '兽型（窄乳晕／修长乳头）',
  slit: '收敛乳裂（水生／原兽）',
  none: '无乳头（平滑胸面）',
  node: '微光／器物节点',
});

export const BELLY_DERIVED_OVERLAYS = Object.freeze({
  none: { label: '无衍生（原族）', fluxName: '', note: '显示基种族原本肤色与花纹，无轮廓光晕' },
  修炼: {
    label: '修炼・炁', fluxName: '炁', posLabel: '走火入魔', negLabel: '散功衰败',
    posColors: ['#44bfa8', '#8cf0dc', '#f6dc84'], balColor: '#6ab8a8', negColors: ['#587478', '#3c4e54', '#7a9498'],
    posShape: 'spiral', negShape: 'sink',
    note: '正极：青金能量狂潮轮廓＋螺旋升腾气流；负极：黯青断续薄边＋下沉熄灭微点',
  },
  魔导: {
    label: '魔导・魔力', fluxName: '魔力', posLabel: '魔力暴走', negLabel: '魔力枯竭',
    posColors: ['#7d56e8', '#b89cff', '#e2d4ff'], balColor: '#8d74c8', negColors: ['#526c94', '#394b68', '#8eb0d8'],
    posShape: 'arc', negShape: 'flake',
    note: '正极：亮紫蓝高压轮廓＋跳跃细电弧；负极：冰蓝暗边＋缓慢下坠霜屑',
  },
  妖怪: {
    label: '妖怪・妖力', fluxName: '妖力', posLabel: '大妖／神隐', negLabel: '物化／归寂',
    posColors: ['#7c2d68', '#d94a72', '#ff8aa8'], balColor: '#9b587c', negColors: ['#786c82', '#4c4454', '#aba2b4'],
    posShape: 'wisp', negShape: 'dissolve',
    note: '正极：猩红墨紫妖焰晕＋上升鬼火；负极：边缘碎化＋半透飘散微尘',
  },
  神祇: {
    label: '神祇・信仰', fluxName: '信仰', posLabel: '神格吞噬', negLabel: '堕落／坠星',
    posColors: ['#e8a642', '#fff0b8', '#ffffff'], balColor: '#d49a58', negColors: ['#9a6c48', '#624532', '#cf9c68'],
    posShape: 'cross', negShape: 'flake',
    note: '正极：白金双层圣光轮廓＋十字星芒；负极：破碎古铜金断边＋坠落金屑',
  },
  不死: {
    label: '不死・死气', fluxName: '死气', posLabel: '腐败暴走', negLabel: '回光残影',
    posColors: ['#5a3d72', '#5294ad', '#88d0e4'], balColor: '#567888', negColors: ['#9cb8c2', '#6e848e', '#dceef2'],
    posShape: 'mist', negShape: 'dissolve',
    note: '正极：暗紫黑与幽青四溢阴雾；负极：苍白柔光碎片飘散',
  },
  血族: {
    label: '血族・血欲', fluxName: '血欲', posLabel: '渴血戒断', negLabel: '醉血迷离',
    posColors: ['#961c34', '#dc3452', '#ff6e84'], balColor: '#9e4a5e', negColors: ['#c86c8a', '#8e4860', '#f4a8be'],
    posShape: 'droplet', negShape: 'drift',
    note: '正极：深猩红脉动锐边＋窜动血粒；负极：玫瑰粉柔雾晕＋慵懒浮光',
  },
  星际: {
    label: '星际・连结力', fluxName: '连结力', posLabel: '群体覆写', negLabel: '虚空孤绝',
    posColors: ['#3c9ce0', '#86dcff', '#e4f8ff'], balColor: '#6aa4cc', negColors: ['#3c587c', '#2b3e58', '#6a8cb8'],
    posShape: 'net', negShape: 'blink',
    note: '正极：青白高频同步边＋连线星群网格；负极：断讯闪灭暗蓝噪点',
  },
  机械: {
    label: '机械・负载', fluxName: '负载', posLabel: '超载暴走', negLabel: '节能休眠',
    posColors: ['#d83c28', '#ff7a42', '#fff0d8'], balColor: '#5cb4b8', negColors: ['#405c7c', '#2c4058', '#6c92ba'],
    posShape: 'spark', negShape: 'blink',
    note: '正极：红橙警报闪边＋喷射火花；负极：低电量暗蓝间歇闪灭',
  },
  器灵: {
    label: '器灵・共鸣', fluxName: '共鸣', posLabel: '反噬／夺舍', negLabel: '灵寂／蒙尘',
    posColors: ['#d4883c', '#f0f6fc', '#ffffff'], balColor: '#a8c2c8', negColors: ['#7c6e6a', '#524846', '#a89a94'],
    posShape: 'slash', negShape: 'flake',
    note: '正极：寒白金赤剑芒边＋迸射凶光；负极：灰锈暗沉断边＋剥落锈尘下坠',
  },
  变异: {
    label: '变异・异能', fluxName: '异能', posLabel: '基因失控', negLabel: '感官失能',
    posColors: ['#c838a8', '#48e4e8', '#ff7ae2'], balColor: '#9064b4', negColors: ['#6c4884', '#48305a', '#9c7ab4'],
    posShape: 'shard', negShape: 'twitch',
    note: '正极：品红与电青剧烈闪烁边＋畸变晶粒；负极：不稳暗紫抽搐残影',
  },
  序列: {
    label: '序列・序列活性', fluxName: '序列活性', posLabel: '序列过载', negLabel: '序列失衡',
    posColors: ['#e0587a', '#ff9888', '#ffd4c8'], balColor: '#cc889c', negColors: ['#6e5e82', '#4c405c', '#9a8ab0'],
    posShape: 'orb', negShape: 'sink',
    note: '正极：炙热桃红／琥珀热浪晕＋升腾信息素微珠；负极：沉郁暗紫薄边＋下沉冷雾点',
  },
  兽化: {
    label: '兽化・兽性', fluxName: '兽性', posLabel: '野性显化', negLabel: '本能失调',
    posColors: ['#c45828', '#f29442', '#ffd078'], balColor: '#b48058', negColors: ['#6e625e', '#4c4442', '#968882'],
    posShape: 'claw', negShape: 'twitch',
    note: '正极：琥珀橘红野性气场边＋张扬兽气跃点；负极：黯灰萎靡断续边＋紊乱暗点',
  },
  咒缚: {
    label: '咒缚・咒蚀', fluxName: '咒蚀', posLabel: '咒印反噬', negLabel: '欠契追讨',
    posColors: ['#68226a', '#e0345c', '#ff7894'], balColor: '#7c4476', negColors: ['#443a4e', '#2c2434', '#6c5e78'],
    posShape: 'ember', negShape: 'flake',
    note: '正极：黑紫镶猩红灼热咒边＋升腾符火余烬；负极：墨黑溃痕下沉晕＋下坠黑灰',
  },
});

export const BELLY_SURFACE_PRESETS = Object.freeze({
  // ── 胎生（50）──
  人类: { skin: '#efbba2', ventral: null, pattern: 'none', zones: ['smooth', 'smooth', 'smooth'], flank: 'smooth', nipple: 'human', chestMark: 'none', pubicMark: 'none' },
  精灵: { skin: '#e7b8b1', ventral: null, pattern: 'none', zones: ['smooth', 'smooth', 'smooth'], flank: 'smooth', nipple: 'human', chestMark: 'none', pubicMark: 'none' },
  卓尔: { skin: '#596676', ventral: null, pattern: 'none', zones: ['smooth', 'smooth', 'smooth'], flank: 'smooth', nipple: 'human', chestMark: 'none', pubicMark: 'none' },
  兽耳族: { skin: '#e5b89e', ventral: null, pattern: 'none', zones: ['smooth', 'smooth', 'smooth'], flank: 'smooth', nipple: 'human', chestMark: 'none', pubicMark: 'tuft' },
  鬣狗族: { skin: '#b88a57', ventral: '#e4cfa6', pattern: 'spots', marking: '#553f34', zones: ['fur', 'fur', 'denseFur'], flank: 'denseFur', nipple: 'multi', chestMark: 'bib', pubicMark: 'tuft' },
  米诺陶族: { skin: '#a87d68', ventral: '#e4d5c8', pattern: 'spots', marking: '#543c35', zones: ['fur', 'fur', 'denseFur'], flank: 'denseFur', nipple: 'teat', chestMark: 'none', pubicMark: 'tuft' },
  萨堤尔族: { skin: '#c4947a', ventral: '#e6c6b0', pattern: 'ventral', zones: ['smooth', 'smooth', 'denseFur'], flank: 'fur', nipple: 'teat', chestMark: 'none', pubicMark: 'pelvisTransition' },
  乌尔萨: { skin: '#785646', ventral: '#b89072', pattern: 'ventralWide', marking: '#f0dec4', zones: ['denseFur', 'fur', 'denseFur'], flank: 'denseFur', nipple: 'teat', chestMark: 'crescent', pubicMark: 'tuft' },
  怪兽类: { skin: '#8d6c58', ventral: '#d4b89c', pattern: 'ventral', zones: ['fur', 'fur', 'denseFur'], flank: 'denseFur', nipple: 'multi', chestMark: 'bib', pubicMark: 'tuft' },
  袋兽族: { skin: '#94807b', ventral: '#d4c2b6', pattern: 'ventral', zones: ['fur', 'fur', 'denseFur'], flank: 'denseFur', nipple: 'multi', chestMark: 'none', pubicMark: 'none' },
  赛尔克族: { skin: '#c8b4ad', ventral: '#98a0a8', pattern: 'none', zones: ['smooth', 'smooth', 'fur'], flank: 'smooth', nipple: 'human', chestMark: 'none', pubicMark: 'pelvisTransition' },
  哥布林: { skin: '#72996d', ventral: null, pattern: 'none', zones: ['smooth', 'smooth', 'smooth'], flank: 'smooth', nipple: 'human', chestMark: 'none', pubicMark: 'none' },
  欧克: { skin: '#7e927c', ventral: null, pattern: 'none', zones: ['smooth', 'smooth', 'smooth'], flank: 'smooth', nipple: 'human', chestMark: 'none', pubicMark: 'none' },
  矮人: { skin: '#ddb098', ventral: null, pattern: 'none', zones: ['smooth', 'smooth', 'smooth'], flank: 'smooth', nipple: 'human', chestMark: 'none', pubicMark: 'none' },
  半身人: { skin: '#ecc0a8', ventral: null, pattern: 'none', zones: ['smooth', 'smooth', 'smooth'], flank: 'smooth', nipple: 'human', chestMark: 'none', pubicMark: 'none' },
  半人马: { skin: '#d8ab92', ventral: '#a76c54', pattern: 'none', zones: ['smooth', 'smooth', 'fur'], flank: 'smooth', nipple: 'human', chestMark: 'none', pubicMark: 'pelvisTransition' },
  半人鹿: { skin: '#dcb39b', ventral: '#b88669', pattern: 'none', zones: ['smooth', 'smooth', 'fur'], flank: 'smooth', nipple: 'human', chestMark: 'none', pubicMark: 'pelvisTransition' },
  巨人: { skin: '#d8a690', ventral: null, pattern: 'none', zones: ['smooth', 'smooth', 'smooth'], flank: 'smooth', nipple: 'human', chestMark: 'none', pubicMark: 'none' },
  巨魔: { skin: '#7e927c', ventral: '#a4b29a', pattern: 'marbled', marking: '#566856', zones: ['stone', 'smooth', 'stone'], flank: 'stone', nipple: 'human', chestMark: 'none', pubicMark: 'none' },
  媚魔: { skin: '#d49cb8', ventral: null, pattern: 'none', marking: '#c84b86', zones: ['smooth', 'smooth', 'smooth'], flank: 'smooth', nipple: 'human', chestMark: 'none', pubicMark: 'wombCrest' },
  雪族: { skin: '#dce6ee', ventral: null, pattern: 'none', zones: ['smooth', 'smooth', 'smooth'], flank: 'smooth', nipple: 'human', chestMark: 'none', pubicMark: 'none' },
  夜叉: { skin: '#cc7a74', ventral: null, pattern: 'none', zones: ['smooth', 'smooth', 'smooth'], flank: 'smooth', nipple: 'human', chestMark: 'none', pubicMark: 'none' },
  妖狐: { skin: '#c88352', ventral: '#f3dcc0', pattern: 'ventral', zones: ['smooth', 'fur', 'denseFur'], flank: 'denseFur', nipple: 'multi', chestMark: 'bib', pubicMark: 'tuft' },
  貓又: { skin: '#d4864a', ventral: '#f4eee6', pattern: 'calico', marking: '#3e333a', zones: ['smooth', 'fur', 'fur'], flank: 'denseFur', nipple: 'multi', chestMark: 'bib', pubicMark: 'tuft' },
  镰鼬: { skin: '#c4c1c4', ventral: '#f0ede8', pattern: 'ventral', zones: ['fur', 'fur', 'denseFur'], flank: 'denseFur', nipple: 'multi', chestMark: 'bib', pubicMark: 'tuft' },
  化狸: { skin: '#8e6e60', ventral: '#dcc6ac', pattern: 'ventralWide', zones: ['fur', 'denseFur', 'denseFur'], flank: 'denseFur', nipple: 'multi', chestMark: 'none', pubicMark: 'tuft' },
  夢貘: { skin: '#584f5e', ventral: '#dcd7de', pattern: 'saddle', zones: ['smooth', 'fur', 'fur'], flank: 'fur', nipple: 'teat', chestMark: 'none', pubicMark: 'none' },
  月兔: { skin: '#d8bcc6', ventral: '#f5edf0', pattern: 'ventralWide', zones: ['fur', 'fur', 'denseFur'], flank: 'denseFur', nipple: 'multi', chestMark: 'bib', pubicMark: 'tuft' },
  杜拉罕: { skin: '#c5bbc4', ventral: null, pattern: 'none', zones: ['smooth', 'smooth', 'smooth'], flank: 'smooth', nipple: 'human', chestMark: 'none', pubicMark: 'none' },
  魔族: { skin: '#e8c4bc', ventral: null, pattern: 'none', zones: ['smooth', 'smooth', 'smooth'], flank: 'smooth', nipple: 'human', chestMark: 'none', pubicMark: 'none' },
  卡玛佐兹: { skin: '#70505a', ventral: '#b48a8e', pattern: 'ventral', zones: ['fur', 'fur', 'denseFur'], flank: 'denseFur', nipple: 'teat', chestMark: 'bib', pubicMark: 'tuft' },
  地狱犬: { skin: '#494153', ventral: '#7c5652', pattern: 'veins', marking: '#db7554', zones: ['fur', 'fur', 'denseFur'], flank: 'denseFur', nipple: 'multi', chestMark: 'none', pubicMark: 'tuft' },
  啮齿族: { skin: '#a88490', ventral: '#e4ccd2', pattern: 'ventral', zones: ['fur', 'fur', 'fur'], flank: 'denseFur', nipple: 'multi', chestMark: 'none', pubicMark: 'tuft' },
  洪兽族: { skin: '#94807b', ventral: '#c4b4ae', pattern: 'ventral', zones: ['stone', 'smooth', 'stone'], flank: 'stone', nipple: 'teat', chestMark: 'none', pubicMark: 'none' },
  尼米亚族: { skin: '#b58b5c', ventral: '#e6cfa8', pattern: 'ventral', zones: ['fur', 'fur', 'denseFur'], flank: 'denseFur', nipple: 'multi', chestMark: 'bib', pubicMark: 'tuft' },
  鲸豚族: { skin: '#72889e', ventral: '#e0e9f0', pattern: 'ventralWide', zones: ['smooth', 'smooth', 'smooth'], flank: 'smooth', nipple: 'slit', chestMark: 'none', pubicMark: 'none' },
  山魈: { skin: '#a8785f', ventral: '#dab8a0', pattern: 'ventral', zones: ['fur', 'smooth', 'fur'], flank: 'denseFur', nipple: 'teat', chestMark: 'none', pubicMark: 'tuft' },
  棘甲族: { skin: '#8d6c58', ventral: '#dac0a6', pattern: 'spots', marking: '#5c463c', zones: ['smooth', 'fur', 'fur'], flank: 'plates', nipple: 'multi', chestMark: 'none', pubicMark: 'none' },
  半人驼: { skin: '#deb89e', ventral: '#c49a74', pattern: 'none', zones: ['smooth', 'smooth', 'fur'], flank: 'smooth', nipple: 'human', chestMark: 'none', pubicMark: 'pelvisTransition' },
  狛犬: { skin: '#c8a896', ventral: '#f2e6dc', pattern: 'ventralWide', zones: ['fur', 'fur', 'denseFur'], flank: 'denseFur', nipple: 'multi', chestMark: 'bib', pubicMark: 'tuft' },
  豕族: { skin: '#d89b96', ventral: '#f4d2ca', pattern: 'ventralWide', zones: ['smooth', 'smooth', 'smooth'], flank: 'smooth', nipple: 'multi', chestMark: 'none', pubicMark: 'tuft' },
  三目族: { skin: '#e5bfa8', ventral: null, pattern: 'none', marking: '#c89c52', zones: ['smooth', 'smooth', 'smooth'], flank: 'smooth', nipple: 'human', chestMark: 'gem', pubicMark: 'none' },
  翼人: { skin: '#ecd0be', ventral: '#f6ede6', pattern: 'ventral', marking: '#d6c4b8', zones: ['smooth', 'smooth', 'softFeathers'], flank: 'softFeathers', nipple: 'human', chestMark: 'bib', pubicMark: 'none' },
  沙番族: { skin: '#9e846c', ventral: '#dfd0bc', pattern: 'ventralWide', marking: '#6e5846', zones: ['fur', 'fur', 'denseFur'], flank: 'denseFur', nipple: 'multi', chestMark: 'bib', pubicMark: 'tuft' },
  河狸族: { skin: '#6e4d3a', ventral: '#b89578', pattern: 'ventral', marking: '#4a3224', zones: ['denseFur', 'denseFur', 'denseFur'], flank: 'denseFur', nipple: 'multi', chestMark: 'bib', pubicMark: 'tuft' },
  独眼族: { skin: '#ddb298', ventral: null, pattern: 'none', zones: ['smooth', 'smooth', 'smooth'], flank: 'smooth', nipple: 'human', chestMark: 'none', pubicMark: 'none' },
  阿修罗: { skin: '#c46c62', ventral: null, pattern: 'none', marking: '#e4b25c', zones: ['smooth', 'smooth', 'smooth'], flank: 'smooth', nipple: 'human', chestMark: 'gem', pubicMark: 'none' },
  侏儒: { skin: '#ebc2aa', ventral: null, pattern: 'none', zones: ['smooth', 'smooth', 'smooth'], flank: 'smooth', nipple: 'human', chestMark: 'none', pubicMark: 'none' },
  树懒族: { skin: '#8d8274', ventral: '#cfc6b4', pattern: 'ventral', marking: '#5d6b58', zones: ['denseFur', 'fur', 'denseFur'], flank: 'denseFur', nipple: 'teat', chestMark: 'bib', pubicMark: 'tuft' },
  臭鼬族: { skin: '#38343c', ventral: '#f0eef2', pattern: 'stripes', marking: '#f0eef2', zones: ['fur', 'fur', 'denseFur'], flank: 'denseFur', nipple: 'multi', chestMark: 'bib', pubicMark: 'tuft' },

  // ── 卵生（50）──
  原兽族: { skin: '#8f6b56', ventral: '#cca98c', pattern: 'ventral', zones: ['fur', 'fur', 'denseFur'], flank: 'denseFur', nipple: 'slit', chestMark: 'none', pubicMark: 'none' },
  鸟族: { skin: '#8f8d66', ventral: '#dcd2b4', pattern: 'ventral', zones: ['feathers', 'softFeathers', 'feathers'], flank: 'feathers', nipple: 'none', chestMark: 'bib', pubicMark: 'none' },
  怪鸟类: { skin: '#8c6f5a', ventral: '#d4bca2', pattern: 'ventral', zones: ['feathers', 'softFeathers', 'barredFeathers'], flank: 'barredFeathers', nipple: 'none', chestMark: 'bib', pubicMark: 'none' },
  仙鹤: { skin: '#c0c2ca', ventral: '#f2eee8', pattern: 'ventralWide', zones: ['softFeathers', 'softFeathers', 'feathers'], flank: 'feathers', nipple: 'none', chestMark: 'bib', pubicMark: 'none' },
  夜枭: { skin: '#9a7865', ventral: '#e4dace', pattern: 'spots', marking: '#664e44', zones: ['snowyFeathers', 'snowyFeathers', 'snowyFeathers'], flank: 'barredFeathers', nipple: 'none', chestMark: 'bib', pubicMark: 'none' },
  鸡蛇族: { skin: '#b88258', ventral: '#e6c28a', pattern: 'ventral', zones: ['feathers', 'softFeathers', 'scales'], flank: 'feathers', nipple: 'none', chestMark: 'bib', pubicMark: 'pelvisTransition' },
  赛壬: { skin: '#d8c2bc', ventral: '#78869d', pattern: 'none', zones: ['smooth', 'smooth', 'scales'], flank: 'smooth', nipple: 'human', chestMark: 'none', pubicMark: 'pelvisTransition' },
  怪植类: { skin: '#6e9468', ventral: '#a9c890', pattern: 'veins', marking: '#486c44', zones: ['bark', 'smooth', 'bark'], flank: 'bark', nipple: 'none', chestMark: 'none', pubicMark: 'pelvisTransition' },
  爱那温: { skin: '#eabac8', ventral: '#c4789e', pattern: 'none', marking: '#d8c05a', zones: ['smooth', 'smooth', 'bark'], flank: 'smooth', nipple: 'human', chestMark: 'gem', pubicMark: 'pelvisTransition' },
  群居虫人: { skin: '#b9954f', ventral: '#edd48c', pattern: 'stripes', marking: '#4c3828', zones: ['polishedChitin', 'bands', 'chitin'], flank: 'polishedChitin', nipple: 'none', chestMark: 'none', pubicMark: 'none' },
  怪虫类: { skin: '#6b7556', ventral: '#b6bc90', pattern: 'ventral', zones: ['chitin', 'bands', 'chitin'], flank: 'polishedChitin', nipple: 'none', chestMark: 'none', pubicMark: 'none' },
  沙虫族: { skin: '#d8b49c', ventral: '#b28e6d', pattern: 'none', zones: ['smooth', 'smooth', 'bands'], flank: 'smooth', nipple: 'human', chestMark: 'none', pubicMark: 'pelvisTransition' },
  蜥蜴人: { skin: '#6c7c58', ventral: '#ccd4a2', pattern: 'ventral', zones: ['scales', 'plates', 'scales'], flank: 'slantedScales', nipple: 'none', chestMark: 'none', pubicMark: 'none' },
  怪爬虫类: { skin: '#566b52', ventral: '#d9d2a6', pattern: 'ventral', zones: ['scales', 'plates', 'plates'], flank: 'coarseScales', nipple: 'none', chestMark: 'none', pubicMark: 'none' },
  恐龙族: { skin: '#7b6a52', ventral: '#d4c09a', pattern: 'ventral', zones: ['scales', 'plates', 'coarseScales'], flank: 'coarseScales', nipple: 'none', chestMark: 'none', pubicMark: 'none' },
  触手怪: { skin: '#ac6e9c', ventral: '#dcaac8', pattern: 'ventral', zones: ['slime', 'slime', 'smooth'], flank: 'slime', nipple: 'none', chestMark: 'none', pubicMark: 'none' },
  蜻蛉族: { skin: '#5a8e9c', ventral: '#a8d2da', pattern: 'ventral', zones: ['polishedChitin', 'bands', 'chitin'], flank: 'polishedChitin', nipple: 'none', chestMark: 'none', pubicMark: 'none' },
  怪蕈类: { skin: '#ccbdac', ventral: '#e8ded2', pattern: 'spots', marking: '#9c8a78', zones: ['gills', 'gills', 'smooth'], flank: 'gills', nipple: 'none', chestMark: 'none', pubicMark: 'none' },
  玛坦戈: { skin: '#dfc9bc', ventral: '#bdab96', pattern: 'spots', marking: '#988270', zones: ['smooth', 'smooth', 'gills'], flank: 'gills', nipple: 'human', chestMark: 'none', pubicMark: 'none' },
  米戈: { skin: '#9b678c', ventral: '#d0a2be', pattern: 'ventral', zones: ['chitin', 'gills', 'chitin'], flank: 'chitin', nipple: 'none', chestMark: 'none', pubicMark: 'none' },
  海蛞蝓族: { skin: '#ae78a3', ventral: '#e6c2de', pattern: 'spots', marking: '#f0d88c', zones: ['slime', 'slime', 'slime'], flank: 'slime', nipple: 'none', chestMark: 'none', pubicMark: 'none' },
  龟族: { skin: '#6b7854', ventral: '#d8ce96', pattern: 'ventral', zones: ['plates', 'plates', 'scales'], flank: 'coarseScales', nipple: 'none', chestMark: 'none', pubicMark: 'none' },
  虾蟹族: { skin: '#b35c50', ventral: '#e6c6a8', pattern: 'ventral', zones: ['polishedChitin', 'plates', 'chitin'], flank: 'polishedChitin', nipple: 'none', chestMark: 'none', pubicMark: 'none' },
  宝箱怪: { skin: '#e6bda6', ventral: null, pattern: 'none', zones: ['smooth', 'smooth', 'smooth'], flank: 'smooth', nipple: 'human', chestMark: 'none', pubicMark: 'none' },
  阿拉克涅: { skin: '#ddd2dc', ventral: '#4f415d', pattern: 'none', zones: ['smooth', 'smooth', 'chitin'], flank: 'smooth', nipple: 'human', chestMark: 'none', pubicMark: 'pelvisTransition' },
  百足氏: { skin: '#dfb8a8', ventral: '#9d594f', pattern: 'none', zones: ['smooth', 'smooth', 'polishedChitin'], flank: 'smooth', nipple: 'human', chestMark: 'none', pubicMark: 'pelvisTransition' },
  天狗: { skin: '#555970', ventral: '#9c99aa', pattern: 'ventral', zones: ['feathers', 'smooth', 'feathers'], flank: 'feathers', nipple: 'none', chestMark: 'bib', pubicMark: 'none' },
  深潜者: { skin: '#697e6a', ventral: '#b4c6ae', pattern: 'ventral', zones: ['slime', 'scales', 'scales'], flank: 'coarseScales', nipple: 'none', chestMark: 'none', pubicMark: 'none' },
  拜亚基: { skin: '#5a4858', ventral: '#967a84', pattern: 'marbled', marking: '#3c2f3f', zones: ['fur', 'chitin', 'coarseScales'], flank: 'chitin', nipple: 'none', chestMark: 'none', pubicMark: 'none' },
  修格斯: { skin: '#3f564e', ventral: '#718e7e', pattern: 'spots', marking: '#9ab898', zones: ['slime', 'slime', 'slime'], flank: 'slime', nipple: 'none', chestMark: 'none', pubicMark: 'none' },
  狗头人: { skin: '#986057', ventral: '#dcb49a', pattern: 'ventral', zones: ['fur', 'fur', 'fur'], flank: 'denseFur', nipple: 'none', chestMark: 'none', pubicMark: 'none' },
  陆行鸟: { skin: '#b8935d', ventral: '#ead2a2', pattern: 'ventral', zones: ['looseFeathers', 'softFeathers', 'looseFeathers'], flank: 'looseFeathers', nipple: 'none', chestMark: 'bib', pubicMark: 'none' },
  企鹅族: { skin: '#555c6e', ventral: '#eeecf2', pattern: 'ventralWide', zones: ['softFeathers', 'softFeathers', 'softFeathers'], flank: 'softFeathers', nipple: 'none', chestMark: 'none', pubicMark: 'none' },
  禾灵: { skin: '#e8cfa6', ventral: '#b58b5c', pattern: 'veins', marking: '#d8b85a', zones: ['smooth', 'smooth', 'bark'], flank: 'smooth', nipple: 'human', chestMark: 'none', pubicMark: 'pelvisTransition' },
  脉望: { skin: '#9698a8', ventral: '#d8dae6', pattern: 'ventral', zones: ['chitin', 'bands', 'chitin'], flank: 'polishedChitin', nipple: 'none', chestMark: 'none', pubicMark: 'none' },
  杜鹃族: { skin: '#86828a', ventral: '#d8d2d6', pattern: 'stripes', marking: '#58525e', zones: ['barredFeathers', 'barredFeathers', 'softFeathers'], flank: 'barredFeathers', nipple: 'none', chestMark: 'bib', pubicMark: 'none' },
  穹鹏族: { skin: '#556c96', ventral: '#b0c6e8', pattern: 'veins', marking: '#d1e8ff', zones: ['feathers', 'softFeathers', 'barredFeathers'], flank: 'feathers', nipple: 'none', chestMark: 'gorget', pubicMark: 'none' },
  怪鱼类: { skin: '#5e788a', ventral: '#c6d8e0', pattern: 'ventral', zones: ['scales', 'scales', 'scales'], flank: 'coarseScales', nipple: 'none', chestMark: 'none', pubicMark: 'none' },
  飞棍: { skin: '#94b5d4', ventral: '#d8ecfa', pattern: 'gradient', zones: ['slime', 'slime', 'smooth'], flank: 'slime', nipple: 'none', chestMark: 'none', pubicMark: 'none' },
  蜂鸟: { skin: '#5a9480', ventral: '#c86a92', pattern: 'chest', marking: '#d85c88', zones: ['softFeathers', 'softFeathers', 'feathers'], flank: 'feathers', nipple: 'none', chestMark: 'gorget', pubicMark: 'none' },
  独居虫人: { skin: '#746c54', ventral: '#c6c098', pattern: 'ventral', zones: ['chitin', 'bands', 'chitin'], flank: 'polishedChitin', nipple: 'none', chestMark: 'none', pubicMark: 'none' },
  蚊魔: { skin: '#523e4a', ventral: '#b85468', pattern: 'abdomen', marking: '#d8485c', zones: ['polishedChitin', 'bands', 'polishedChitin'], flank: 'polishedChitin', nipple: 'none', chestMark: 'none', pubicMark: 'pelvisTransition' },
  足具虫族: { skin: '#8d8a96', ventral: '#d8d2cc', pattern: 'stripes', marking: '#5c5966', zones: ['chitin', 'plates', 'plates'], flank: 'chitin', nipple: 'none', chestMark: 'none', pubicMark: 'pelvisTransition' },
  蚯蚓族: { skin: '#b8736c', ventral: '#e4afa4', pattern: 'saddle', marking: '#f0d0b8', zones: ['slime', 'bands', 'slime'], flank: 'slime', nipple: 'none', chestMark: 'none', pubicMark: 'none' },
  冢雉族: { skin: '#5c4a46', ventral: '#d49b6a', pattern: 'ventral', marking: '#d85a48', zones: ['softFeathers', 'softFeathers', 'barredFeathers'], flank: 'barredFeathers', nipple: 'none', chestMark: 'gorget', pubicMark: 'pelvisTransition' },
  树妖: { skin: '#7c8c64', ventral: '#c4cfa0', pattern: 'veins', marking: '#546444', zones: ['bark', 'chitin', 'bark'], flank: 'bark', nipple: 'none', chestMark: 'none', pubicMark: 'pelvisTransition' },
  蝗魔: { skin: '#4b4c38', ventral: '#d4b45a', pattern: 'stripes', marking: '#2d2b24', zones: ['polishedChitin', 'bands', 'chitin'], flank: 'polishedChitin', nipple: 'none', chestMark: 'none', pubicMark: 'none' },
  长生民: { skin: '#4a4145', ventral: '#756a6c', pattern: 'saddle', marking: '#a8442f', zones: ['smooth', 'bands', 'smooth'], flank: 'smooth', nipple: 'none', chestMark: 'none', pubicMark: 'none' },
  鳄族: { skin: '#50644a', ventral: '#cfc898', pattern: 'ventral', marking: '#384634', zones: ['coarseScales', 'plates', 'coarseScales'], flank: 'coarseScales', nipple: 'none', chestMark: 'none', pubicMark: 'none' },
  鲎族: { skin: '#62707a', ventral: '#b8cedc', pattern: 'ventral', marking: '#4c88b8', zones: ['polishedChitin', 'plates', 'chitin'], flank: 'polishedChitin', nipple: 'none', chestMark: 'none', pubicMark: 'none' },

  // ── 卵胎生（33）──
  人鱼: { skin: '#e6c0b2', ventral: '#679ea4', pattern: 'none', zones: ['smooth', 'smooth', 'scales'], flank: 'smooth', nipple: 'human', chestMark: 'none', pubicMark: 'pelvisTransition' },
  鱼人: { skin: '#5c8580', ventral: '#bcd6ca', pattern: 'ventral', zones: ['scales', 'scales', 'scales'], flank: 'coarseScales', nipple: 'none', chestMark: 'none', pubicMark: 'none' },
  鲛人: { skin: '#d8cdd0', ventral: '#748aa2', pattern: 'none', zones: ['smooth', 'smooth', 'scales'], flank: 'smooth', nipple: 'human', chestMark: 'none', pubicMark: 'pelvisTransition' },
  斯库拉: { skin: '#d8b4c4', ventral: '#a06285', pattern: 'none', zones: ['smooth', 'smooth', 'slime'], flank: 'smooth', nipple: 'human', chestMark: 'none', pubicMark: 'pelvisTransition' },
  双生螳螂: { skin: '#64885a', ventral: '#b8cc96', pattern: 'ventral', zones: ['polishedChitin', 'chitin', 'chitin'], flank: 'polishedChitin', nipple: 'none', chestMark: 'none', pubicMark: 'none' },
  蝇魔: { skin: '#4b5e56', ventral: '#9c8c6e', pattern: 'ventral', zones: ['polishedChitin', 'chitin', 'bands'], flank: 'polishedChitin', nipple: 'none', chestMark: 'none', pubicMark: 'none' },
  炉蚜: { skin: '#dba85c', ventral: '#f6d884', pattern: 'abdomen', zones: ['smooth', 'honey', 'polishedChitin'], flank: 'polishedChitin', nipple: 'none', chestMark: 'none', pubicMark: 'none' },
  蜚蠊族: { skin: '#8d594c', ventral: '#ca9a80', pattern: 'ventral', zones: ['polishedChitin', 'chitin', 'bands'], flank: 'polishedChitin', nipple: 'none', chestMark: 'none', pubicMark: 'none' },
  绒虫族: { skin: '#9d7768', ventral: '#dabcae', pattern: 'ventral', zones: ['slime', 'bands', 'slime'], flank: 'slime', nipple: 'none', chestMark: 'none', pubicMark: 'none' },
  蛇人: { skin: '#dfb8a6', ventral: '#688a72', pattern: 'none', zones: ['smooth', 'smooth', 'scales'], flank: 'smooth', nipple: 'human', chestMark: 'none', pubicMark: 'pelvisTransition' },
  蛙族: { skin: '#688e64', ventral: '#d6e0b6', pattern: 'ventralWide', zones: ['slime', 'smooth', 'slime'], flank: 'slime', nipple: 'none', chestMark: 'none', pubicMark: 'none' },
  蝾螈族: { skin: '#64766c', ventral: '#e2b480', pattern: 'spots', marking: '#d89a5a', zones: ['slime', 'smooth', 'slime'], flank: 'slime', nipple: 'none', chestMark: 'none', pubicMark: 'none' },
  眼魔: { skin: '#dfbcc6', ventral: null, pattern: 'none', zones: ['smooth', 'smooth', 'smooth'], flank: 'smooth', nipple: 'human', chestMark: 'none', pubicMark: 'none' },
  水母族: { skin: '#84bec8', ventral: '#d2f0f4', pattern: 'abdomen', zones: ['slime', 'slime', 'slime'], flank: 'slime', nipple: 'none', chestMark: 'none', pubicMark: 'none' },
  海马族: { skin: '#e2bfa8', ventral: '#d39a56', pattern: 'none', zones: ['smooth', 'smooth', 'bands'], flank: 'smooth', nipple: 'human', chestMark: 'none', pubicMark: 'pelvisTransition' },
  棘皮族: { skin: '#c46c5c', ventral: '#ecb6a4', pattern: 'spots', marking: '#f0d0b8', zones: ['coarseScales', 'scales', 'coarseScales'], flank: 'coarseScales', nipple: 'none', chestMark: 'none', pubicMark: 'none' },
  河童: { skin: '#6d9268', ventral: '#d8d69a', pattern: 'ventral', zones: ['slime', 'plates', 'slime'], flank: 'slime', nipple: 'none', chestMark: 'none', pubicMark: 'none' },
  梅杜莎: { skin: '#d4d0be', ventral: '#7c9a7c', pattern: 'none', zones: ['smooth', 'smooth', 'scales'], flank: 'smooth', nipple: 'human', chestMark: 'none', pubicMark: 'pelvisTransition' },
  蝎罗氏: { skin: '#d4c0c8', ventral: '#604851', pattern: 'none', zones: ['smooth', 'smooth', 'polishedChitin'], flank: 'smooth', nipple: 'human', chestMark: 'none', pubicMark: 'pelvisTransition' },
  华根蕴果: { skin: '#eec2c8', ventral: null, pattern: 'none', marking: '#d892a2', zones: ['smooth', 'smooth', 'smooth'], flank: 'smooth', nipple: 'human', chestMark: 'gem', pubicMark: 'none' },
  灯笼鱼族: { skin: '#4b415e', ventral: '#788ea2', pattern: 'spots', marking: '#6ad8d0', zones: ['slime', 'smooth', 'slime'], flank: 'slime', nipple: 'none', chestMark: 'none', pubicMark: 'none' },
  蜃族: { skin: '#ebd4dc', ventral: '#f8f0f4', pattern: 'gradient', zones: ['slime', 'smooth', 'slime'], flank: 'crystal', nipple: 'none', chestMark: 'none', pubicMark: 'none' },
  避役族: { skin: '#689064', ventral: '#bed6a0', pattern: 'stripes', marking: '#4c6c4a', zones: ['scales', 'scales', 'scales'], flank: 'scales', nipple: 'none', chestMark: 'none', pubicMark: 'none' },
  渊蛟族: { skin: '#698098', ventral: '#c6dae6', pattern: 'ventral', zones: ['scales', 'plates', 'scales'], flank: 'coarseScales', nipple: 'none', chestMark: 'none', pubicMark: 'none' },
  腔棘鱼: { skin: '#b8c4ce', ventral: '#526c84', pattern: 'none', zones: ['smooth', 'smooth', 'coarseScales'], flank: 'smooth', nipple: 'human', chestMark: 'none', pubicMark: 'pelvisTransition' },
  阳螺: { skin: '#9d8a74', ventral: '#dfd2be', pattern: 'ventral', zones: ['slime', 'slime', 'smooth'], flank: 'bands', nipple: 'none', chestMark: 'none', pubicMark: 'none' },
  蜾捻族: { skin: '#9e7f44', ventral: '#e6cc7e', pattern: 'stripes', marking: '#443226', zones: ['polishedChitin', 'bands', 'chitin'], flank: 'polishedChitin', nipple: 'none', chestMark: 'none', pubicMark: 'none' },
  本耶普: { skin: '#4c5c52', ventral: '#b8c2a6', pattern: 'ventral', marking: '#323e38', zones: ['denseFur', 'plates', 'plates'], flank: 'denseFur', nipple: 'teat', chestMark: 'none', pubicMark: 'pelvisTransition' },
  单卡拉比族: { skin: '#583e66', ventral: '#c996b8', pattern: 'spots', marking: '#f0cc68', zones: ['scales', 'scales', 'coarseScales'], flank: 'coarseScales', nipple: 'node', chestMark: 'gem', pubicMark: 'wombCrest' },
  卡律布狄斯: { skin: '#6d7a82', ventral: '#c8d4d8', pattern: 'marbled', marking: '#465864', zones: ['stone', 'plates', 'plates'], flank: 'stone', nipple: 'slit', chestMark: 'none', pubicMark: 'pelvisTransition' },
  寄木族: { skin: '#869a6c', ventral: '#d8e4b6', pattern: 'veins', marking: '#d25864', zones: ['bark', 'smooth', 'chitin'], flank: 'bark', nipple: 'none', chestMark: 'gem', pubicMark: 'pelvisTransition' },
  海蝶族: { skin: '#a4cce2', ventral: '#e4f4fc', pattern: 'gradient', marking: '#f2786c', zones: ['slime', 'slime', 'slime'], flank: 'slime', nipple: 'none', chestMark: 'none', pubicMark: 'none' },
  曼德拉草: { skin: '#9a7e64', ventral: '#d6c29e', pattern: 'veins', marking: '#5d8452', zones: ['bark', 'smooth', 'bark'], flank: 'bark', nipple: 'human', chestMark: 'none', pubicMark: 'pelvisTransition' },

  // ── 胎转卵生（33）──
  西方龙: { skin: '#8d4c46', ventral: '#e0ba8e', pattern: 'ventral', zones: ['scales', 'plates', 'coarseScales'], flank: 'coarseScales', nipple: 'none', chestMark: 'none', pubicMark: 'none' },
  东方龙: { skin: '#4f8c78', ventral: '#dad6a6', pattern: 'ventral', zones: ['scales', 'plates', 'scales'], flank: 'slantedScales', nipple: 'none', chestMark: 'none', pubicMark: 'none' },
  羽蛇: { skin: '#588c8a', ventral: '#daca8e', pattern: 'ventral', marking: '#2fa890', zones: ['feathers', 'plates', 'scales'], flank: 'feathers', nipple: 'none', chestMark: 'gorget', pubicMark: 'none' },
  海德拉: { skin: '#547462', ventral: '#b6c8aa', pattern: 'ventral', zones: ['coarseScales', 'plates', 'coarseScales'], flank: 'coarseScales', nipple: 'none', chestMark: 'none', pubicMark: 'none' },
  狮鹫: { skin: '#b08456', ventral: '#e6ca9a', pattern: 'ventral', zones: ['feathers', 'fur', 'denseFur'], flank: 'feathers', nipple: 'teat', chestMark: 'bib', pubicMark: 'tuft' },
  斯芬克斯: { skin: '#b58b5c', ventral: '#eacea0', pattern: 'ventral', zones: ['smooth', 'fur', 'denseFur'], flank: 'fur', nipple: 'teat', chestMark: 'none', pubicMark: 'tuft' },
  天使: { skin: '#f2dcd2', ventral: null, pattern: 'none', marking: '#e9cf93', zones: ['smooth', 'smooth', 'smooth'], flank: 'smooth', nipple: 'human', chestMark: 'crescent', pubicMark: 'none' },
  恶魔: { skin: '#b87680', ventral: null, pattern: 'none', marking: '#c85070', zones: ['smooth', 'smooth', 'smooth'], flank: 'smooth', nipple: 'human', chestMark: 'none', pubicMark: 'wombCrest' },
  奇美拉: { skin: '#a67b5c', ventral: '#e0c29e', pattern: 'ventral', zones: ['fur', 'plates', 'denseFur'], flank: 'denseFur', nipple: 'teat', chestMark: 'bib', pubicMark: 'tuft' },
  枭熊: { skin: '#7c5948', ventral: '#c6a482', pattern: 'ventral', zones: ['barredFeathers', 'denseFur', 'denseFur'], flank: 'barredFeathers', nipple: 'teat', chestMark: 'bib', pubicMark: 'tuft' },
  麒麟: { skin: '#bfa068', ventral: '#eee2b8', pattern: 'ventral', zones: ['scales', 'plates', 'fur'], flank: 'slantedScales', nipple: 'teat', chestMark: 'none', pubicMark: 'none' },
  凤凰: { skin: '#bc644c', ventral: '#f4c276', pattern: 'gradient', marking: '#f6d268', zones: ['feathers', 'softFeathers', 'barredFeathers'], flank: 'feathers', nipple: 'none', chestMark: 'gorget', pubicMark: 'none' },
  圣甲虫: { skin: '#6e7e4e', ventral: '#cac688', pattern: 'ventral', marking: '#e8b83c', zones: ['polishedChitin', 'polishedChitin', 'chitin'], flank: 'polishedChitin', nipple: 'none', chestMark: 'crescent', pubicMark: 'none' },
  白泽: { skin: '#d0d2d8', ventral: '#f4f2ee', pattern: 'ventral', zones: ['fur', 'fur', 'denseFur'], flank: 'denseFur', nipple: 'teat', chestMark: 'bib', pubicMark: 'none' },
  帝江: { skin: '#ce8250', ventral: '#f2c078', pattern: 'ventralWide', zones: ['softFeathers', 'denseFur', 'denseFur'], flank: 'softFeathers', nipple: 'none', chestMark: 'none', pubicMark: 'none' },
  鵺: { skin: '#867062', ventral: '#d6c09c', pattern: 'stripes', marking: '#4a3c38', zones: ['fur', 'denseFur', 'scales'], flank: 'denseFur', nipple: 'teat', chestMark: 'bib', pubicMark: 'tuft' },
  独角兽: { skin: '#dfd2d8', ventral: '#f6eff2', pattern: 'ventral', zones: ['smooth', 'smooth', 'fur'], flank: 'fur', nipple: 'teat', chestMark: 'none', pubicMark: 'none' },
  天马: { skin: '#c8c8d2', ventral: '#f2f0f4', pattern: 'ventral', zones: ['smooth', 'softFeathers', 'fur'], flank: 'softFeathers', nipple: 'teat', chestMark: 'none', pubicMark: 'none' },
  空鲸: { skin: '#8ea4c0', ventral: '#e2ecf6', pattern: 'ventralWide', zones: ['smooth', 'smooth', 'smooth'], flank: 'smooth', nipple: 'slit', chestMark: 'none', pubicMark: 'none' },
  星繭族: { skin: '#5e5c90', ventral: '#a6a4d4', pattern: 'spots', marking: '#c0cbff', zones: ['mothDown', 'softFeathers', 'mothDown'], flank: 'mothDown', nipple: 'none', chestMark: 'none', pubicMark: 'none' },
  金蝉族: { skin: '#8a8e56', ventral: '#d2d69e', pattern: 'ventral', zones: ['chitin', 'bands', 'chitin'], flank: 'polishedChitin', nipple: 'none', chestMark: 'none', pubicMark: 'none' },
  貔貅: { skin: '#b58b5c', ventral: '#ead298', pattern: 'ventral', zones: ['fur', 'scales', 'denseFur'], flank: 'scales', nipple: 'teat', chestMark: 'bib', pubicMark: 'none' },
  卡邦克尔: { skin: '#dfd0d6', ventral: '#f6edf2', pattern: 'ventral', zones: ['fur', 'fur', 'denseFur'], flank: 'fur', nipple: 'teat', chestMark: 'none', pubicMark: 'none' },
  景天族: { skin: '#7e927c', ventral: '#bad0ac', pattern: 'gradient', zones: ['smooth', 'smooth', 'smooth'], flank: 'bark', nipple: 'none', chestMark: 'none', pubicMark: 'none' },
  妖精: { skin: '#edd0d8', ventral: null, pattern: 'none', zones: ['smooth', 'smooth', 'smooth'], flank: 'smooth', nipple: 'human', chestMark: 'none', pubicMark: 'none' },
  巴洛美兹: { skin: '#8ea874', ventral: '#e8dec8', pattern: 'ventralWide', zones: ['fur', 'denseFur', 'fur'], flank: 'bark', nipple: 'teat', chestMark: 'bib', pubicMark: 'none' },
  摩羯: { skin: '#d8cbbd', ventral: '#647e94', pattern: 'none', zones: ['fur', 'fur', 'scales'], flank: 'fur', nipple: 'teat', chestMark: 'none', pubicMark: 'pelvisTransition' },
  凯尔派: { skin: '#3c5458', ventral: '#8aaea8', pattern: 'veins', marking: '#58847a', zones: ['slime', 'slime', 'slime'], flank: 'slime', nipple: 'slit', chestMark: 'none', pubicMark: 'none' },
  独角兔: { skin: '#d4a85c', ventral: '#f6ead0', pattern: 'ventralWide', marking: '#40363e', zones: ['fur', 'fur', 'denseFur'], flank: 'denseFur', nipple: 'multi', chestMark: 'bib', pubicMark: 'tuft' },
  八咫乌: { skin: '#323442', ventral: '#e8a84c', pattern: 'gradient', marking: '#ffdf78', zones: ['feathers', 'softFeathers', 'feathers'], flank: 'feathers', nipple: 'none', chestMark: 'crescent', pubicMark: 'pelvisTransition' },
  聂法雷姆: { skin: '#dfd0d4', ventral: null, pattern: 'none', marking: '#c898b0', zones: ['smooth', 'smooth', 'smooth'], flank: 'smooth', nipple: 'human', chestMark: 'crescent', pubicMark: 'wombCrest' },
  獬豸: { skin: '#586274', ventral: '#d8dee8', pattern: 'ventral', marking: '#c4b47c', zones: ['fur', 'plates', 'denseFur'], flank: 'denseFur', nipple: 'teat', chestMark: 'bib', pubicMark: 'none' },
  阿米特: { skin: '#6a6e54', ventral: '#d2c298', pattern: 'ventral', marking: '#8a5e44', zones: ['coarseScales', 'fur', 'stone'], flank: 'coarseScales', nipple: 'teat', chestMark: 'bib', pubicMark: 'tuft' },

  // ── 不定型（33）──
  史萊姆: { skin: '#6bb892', ventral: '#aae4c0', pattern: 'abdomen', zones: ['slime', 'slime', 'slime'], flank: 'slime', nipple: 'none', chestMark: 'none', pubicMark: 'none' },
  菌毒族: { skin: '#858063', ventral: '#babe8e', pattern: 'spots', marking: '#626e42', zones: ['gills', 'gills', 'slime'], flank: 'gills', nipple: 'none', chestMark: 'none', pubicMark: 'none' },
  石像鬼: { skin: '#7b8492', ventral: '#aab2be', pattern: 'marbled', marking: '#505866', zones: ['stone', 'stone', 'stone'], flank: 'stone', nipple: 'none', chestMark: 'none', pubicMark: 'none' },
  烛灵: { skin: '#e0d1b7', ventral: '#f6e8c8', pattern: 'abdomen', zones: ['wax', 'wax', 'wax'], flank: 'wax', nipple: 'node', chestMark: 'none', pubicMark: 'none' },
  人偶: { skin: '#dfd3d8', ventral: null, pattern: 'none', zones: ['seams', 'seams', 'seams'], flank: 'seams', nipple: 'node', chestMark: 'none', pubicMark: 'none' },
  魔像: { skin: '#948274', ventral: '#bfb0a0', pattern: 'marbled', marking: '#62544a', zones: ['stone', 'stone', 'stone'], flank: 'stone', nipple: 'none', chestMark: 'gem', pubicMark: 'none' },
  烧瓶小人: { skin: '#cfe0d4', ventral: null, pattern: 'none', zones: ['smooth', 'smooth', 'smooth'], flank: 'smooth', nipple: 'human', chestMark: 'none', pubicMark: 'none' },
  墨灵: { skin: '#585062', ventral: '#968c9e', pattern: 'marbled', marking: '#2d2734', zones: ['ink', 'ink', 'ink'], flank: 'ink', nipple: 'none', chestMark: 'none', pubicMark: 'none' },
  图帕: { skin: '#8e627c', ventral: null, pattern: 'none', zones: ['smooth', 'smooth', 'smooth'], flank: 'shadow', nipple: 'human', chestMark: 'none', pubicMark: 'none' },
  夢魔: { skin: '#b49cc6', ventral: null, pattern: 'none', marking: '#8d58b8', zones: ['smooth', 'smooth', 'smooth'], flank: 'smooth', nipple: 'human', chestMark: 'none', pubicMark: 'wombCrest' },
  宝石人: { skin: '#77aab6', ventral: '#b6dee6', pattern: 'marbled', marking: '#daf2f8', zones: ['crystal', 'crystal', 'crystal'], flank: 'crystal', nipple: 'none', chestMark: 'gem', pubicMark: 'none' },
  奈米丛族: { skin: '#9a9ca8', ventral: '#ced2de', pattern: 'marbled', marking: '#6e7280', zones: ['slime', 'metal', 'slime'], flank: 'metal', nipple: 'none', chestMark: 'none', pubicMark: 'none' },
  电子幽灵: { skin: '#6792b2', ventral: '#a4d4ee', pattern: 'stripes', marking: '#5ad0e0', zones: ['pixel', 'pixel', 'pixel'], flank: 'pixel', nipple: 'node', chestMark: 'none', pubicMark: 'none' },
  元素灵: { skin: '#c7815d', ventral: '#f4c688', pattern: 'gradient', marking: '#f8e090', zones: ['smooth', 'slime', 'smooth'], flank: 'crystal', nipple: 'node', chestMark: 'gem', pubicMark: 'none' },
  宁芙: { skin: '#c2dce0', ventral: null, pattern: 'none', zones: ['smooth', 'smooth', 'smooth'], flank: 'smooth', nipple: 'human', chestMark: 'none', pubicMark: 'none' },
  灯神: { skin: '#7c9cba', ventral: null, pattern: 'none', marking: '#e0c060', zones: ['smooth', 'smooth', 'smooth'], flank: 'shadow', nipple: 'human', chestMark: 'gem', pubicMark: 'none' },
  影魔: { skin: '#4b415e', ventral: '#7a6e8e', pattern: 'marbled', marking: '#282036', zones: ['shadow', 'shadow', 'shadow'], flank: 'shadow', nipple: 'none', chestMark: 'none', pubicMark: 'none' },
  活体铠甲: { skin: '#767983', ventral: '#aaafb9', pattern: 'ventral', zones: ['metal', 'seams', 'metal'], flank: 'metal', nipple: 'none', chestMark: 'none', pubicMark: 'none' },
  伪人: { skin: '#e8bba6', ventral: null, pattern: 'none', zones: ['smooth', 'smooth', 'smooth'], flank: 'smooth', nipple: 'human', chestMark: 'none', pubicMark: 'none' },
  灰人: { skin: '#a4a0a9', ventral: null, pattern: 'none', zones: ['smooth', 'smooth', 'smooth'], flank: 'smooth', nipple: 'none', chestMark: 'none', pubicMark: 'none' },
  核焰族: { skin: '#c97448', ventral: '#f6c27c', pattern: 'veins', marking: '#f8e0a0', zones: ['stone', 'smooth', 'stone'], flank: 'stone', nipple: 'node', chestMark: 'gem', pubicMark: 'none' },
  镜灵: { skin: '#a7a8b6', ventral: '#dee4ec', pattern: 'gradient', zones: ['crystal', 'crystal', 'crystal'], flank: 'crystal', nipple: 'none', chestMark: 'none', pubicMark: 'none' },
  律灵: { skin: '#6c96b4', ventral: '#b6d8f0', pattern: 'veins', marking: '#c0cbff', zones: ['crystal', 'smooth', 'crystal'], flank: 'pixel', nipple: 'node', chestMark: 'none', pubicMark: 'none' },
  反迷因体: { skin: '#94909c', ventral: '#c4c0ca', pattern: 'marbled', marking: '#585460', zones: ['shadow', 'pixel', 'shadow'], flank: 'shadow', nipple: 'none', chestMark: 'none', pubicMark: 'none' },
  高维体: { skin: '#67659a', ventral: '#a69ed6', pattern: 'marbled', marking: '#c4b4f0', zones: ['crystal', 'crystal', 'crystal'], flank: 'crystal', nipple: 'none', chestMark: 'gem', pubicMark: 'none' },
  伊斯族: { skin: '#867896', ventral: '#c4b8d2', pattern: 'ventral', zones: ['bands', 'bands', 'bands'], flank: 'bands', nipple: 'none', chestMark: 'none', pubicMark: 'none' },
  廷达洛斯猎犬: { skin: '#4d5c78', ventral: '#869aba', pattern: 'marbled', marking: '#6d8ac4', zones: ['shadow', 'crystal', 'shadow'], flank: 'crystal', nipple: 'none', chestMark: 'none', pubicMark: 'none' },
  太岁: { skin: '#c9a68a', ventral: '#f0dfc8', pattern: 'marbled', marking: '#9e7458', zones: ['wax', 'slime', 'wax'], flank: 'wax', nipple: 'none', chestMark: 'none', pubicMark: 'none' },
  黑森幼体: { skin: '#3d453a', ventral: '#6d484d', pattern: 'veins', marking: '#98424c', zones: ['bark', 'gills', 'bark'], flank: 'bark', nipple: 'multi', chestMark: 'none', pubicMark: 'wombCrest' },
  飞天水螅: { skin: '#6e7f96', ventral: '#b8cde0', pattern: 'gradient', marking: '#d4eaf8', zones: ['shadow', 'shadow', 'shadow'], flank: 'shadow', nipple: 'none', chestMark: 'none', pubicMark: 'none' },
  幽魂: { skin: '#b8cce0', ventral: '#e8f2fa', pattern: 'gradient', marking: '#7c94b8', zones: ['shadow', 'shadow', 'shadow'], flank: 'shadow', nipple: 'none', chestMark: 'none', pubicMark: 'none' },
  星之彩: { skin: '#8c6ab4', ventral: '#d4b8ec', pattern: 'marbled', marking: '#6ce2d8', zones: ['crystal', 'slime', 'crystal'], flank: 'crystal', nipple: 'none', chestMark: 'gem', pubicMark: 'none' },
  布妖: { skin: '#e2dcd4', ventral: '#f6f2ec', pattern: 'stripes', marking: '#b46268', zones: ['smooth', 'smooth', 'smooth'], flank: 'seams', nipple: 'none', chestMark: 'none', pubicMark: 'none' },
});

/** 解析衍生基名（例如 "序列-ABO" → "序列"，"修炼-金丹" → "修炼"） */
export function resolveDerivedBase(derivedType) {
  const raw = String(derivedType || '').trim();
  if (!raw || raw === 'none') return 'none';
  const base = raw.split('-')[0].trim();
  return BELLY_DERIVED_OVERLAYS[base] ? base : 'none';
}

/** 种族的孕肚表面预设；混血取占比最大的那一族，子项照基种族，名录外回传人类默认 */
export function getBellySurfacePreset(race, bloodline = null, tie = null) {
  const base = getBaseRaceName(pickDominantRaceName(race || '人类', bloodline, null, null, tie) || race || '人类');
  return BELLY_SURFACE_PRESETS[base] || BELLY_SURFACE_PRESETS['人类'];
}

/** 血族／不死／神祇的肤色微调（连续内插，零跳变） */
export function adjustDerivedSkin(hex, derivedType, flux = 0) {
  if (!isHex(hex)) return hex;
  const derived = resolveDerivedBase(derivedType);
  const f = clamp((Number(flux) || 0) / 150, -1, 1);
  if (derived === '血族') {
    const pale = mixHex(hex, '#f0eaf2', 0.34 + 0.18 * Math.max(0, f));
    return f < 0 ? mixHex(pale, '#e89aa8', 0.38 * (-f)) : pale;
  }
  if (derived === '不死') return mixHex(hex, '#7e9396', 0.38);
  if (derived === '神祇' && f > 0) return mixHex(hex, '#fff4dc', 0.24 * f);
  return hex;
}

/**
 * 综合种族表面预设、角色自订肤色、衍生类型与主题模式，产生传给 belly_anim.js 的 surface 描述。
 * 主题模式：full 全彩｜half 半彩（经 wombWall 打主题色光）｜mono 单色（只保留浮雕材质与乳头结构，不叠异色）。
 */
export function buildBellySurfaceConfig({
  race = '人类', bloodline = null, tie = null, derivedType = null, flux = 0,
  customSkin = null, theme = 'retro', wombWall = null, forceHumanNipple = false, realistic = false,
} = {}) {
  const preset = getBellySurfacePreset(race, bloodline, tie);
  const derived = resolveDerivedBase(derivedType);
  const mode = realistic ? 'full' : (BELLY_THEME_MODES[theme] || 'half');
  const baseSkin = isHex(customSkin) ? customSkin.toLowerCase() : (preset.skin || BELLY_SKIN_BASE);
  const skin = adjustDerivedSkin(baseSkin, derived, flux);
  // 若使用者手动覆写了肤色，有副色的种族按同一色偏柔和重算底盘，避免硬拼原种族色
  const rawVentral = preset.ventral
    ? (isHex(customSkin) ? mixHex(skin, preset.ventral, 0.55) : adjustDerivedSkin(preset.ventral, derived, flux))
    : null;
  const rawMarking = preset.marking || null;
  return {
    race: getBaseRaceName(pickDominantRaceName(race || '人类', bloodline, null, null, tie) || race || '人类'),
    mode,
    tintWall: mode === 'half' && isHex(wombWall) ? wombWall : null,
    skin,
    // ventral / marking 保留未打光原色，交由 recolorBellySurfaceLayers 统一套一次 halfTint，避免半彩主题重复叠色
    ventral: mode === 'mono' ? null : rawVentral,
    marking: mode === 'mono' ? null : rawMarking,
    pattern: preset.pattern || 'none',
    zones: preset.zones || ['smooth', 'smooth', 'smooth'],
    flank: preset.flank || 'smooth',
    chestMark: preset.chestMark || 'none',
    pubicMark: preset.pubicMark || 'none',
    nipple: forceHumanNipple ? 'human' : (preset.nipple || 'human'),
    derived,
    flux: clamp(Number(flux) || 0, -150, 150),
  };
}

function scaleRelief(u, v, width, height) {
  const column = mod(u + Math.floor(v / height) * (width / 2), width) / width;
  const row = mod(v, height);
  const curve = height - 1 - Math.round(Math.abs(column - 0.5) * height * 1.45);
  return row === curve ? -1 : row === 1 && column > 0.22 && column < 0.6 ? 1 : 0;
}

export function surfaceRelief(material, u, v) {
  switch (material) {
    case 'fur':
    case 'denseFur': {
      const density = material === 'denseFur' ? 0.14 : 0.08;
      if (noise(u, v, 1) < density || noise(u + 1, v - 1, 1) < density) return -1;
      return noise(u - 1, v, 1) < density ? 1 : 0;
    }
    case 'snowyFeathers': {
      const band = Math.floor(v / 7);
      const jitter = Math.floor(noise(0, band, 61) * 4);
      const across = mod(u + band * 5 + jitter, 10);
      const along = mod(v, 7);
      if (across >= 2 && across <= 7 && along === 3 + Math.floor(Math.abs(across - 4) / 2)) return -2;
      return along === 2 && across > 2 && across < 6 ? 1 : 0;
    }
    case 'looseFeathers': {
      const strand = Math.floor((v + Math.round(u / 3)) / 7);
      const across = mod(u + strand * 3, 6);
      const along = mod(v + Math.round(u / 3), 7);
      if (across === 2 && along >= 2) return -1;
      return across === 3 && along >= 4 && noise(u, v, 14) > 0.34 ? 1 : 0;
    }
    case 'feathers':
    case 'softFeathers':
    case 'barredFeathers': {
      const soft = material === 'softFeathers';
      const width = soft ? 4 : 6;
      const height = soft ? 5 : 8;
      const row = Math.floor(v / height);
      const column = mod(u + row * width / 2, width);
      const along = mod(v, height);
      const tip = height - 1 - Math.abs(column - width / 2);
      if (material === 'barredFeathers' && along === 3 && column > 0 && column < 5) return -1;
      return along === tip ? -1 : column === width / 2 && along > 1 && along < height - 2 ? 1 : 0;
    }
    case 'scales': return scaleRelief(u, v, 6, 4);
    case 'coarseScales': return scaleRelief(u, v, 10, 6);
    case 'slantedScales': return scaleRelief(u, v - Math.round(u * 0.42), 7, 5);
    case 'plates': {
      const row = mod(v + Math.round((u - 13) ** 2 / 105), 8);
      return row === 0 ? -2 : row === 1 && u > 3 && u < 30 ? 1 : 0;
    }
    case 'chitin': return [-2, 1, 0, 0, 0, 0][mod(v + Math.floor((u - 21) ** 2 / 180), 6)];
    case 'bands': {
      const band = mod(v + Math.round((u - 16) ** 2 / 115), 11);
      return band <= 2 ? -2 : band === 3 ? 1 : 0;
    }
    case 'polishedChitin': {
      const shine = 11 + Math.round(3 * Math.sin(v / 11));
      if (mod(v + Math.floor((u - 21) ** 2 / 170), 8) === 0) return -1;
      return Math.abs(u - shine) <= 1 ? 1 : 0;
    }
    case 'mothDown': {
      const strand = mod(u + Math.floor(v / 4) * 3, 7);
      const fringe = mod(v, 4);
      if (strand === 2 && fringe >= 1 && noise(u, v, 31) > 0.22) return 1;
      return strand < 2 && fringe === 3 ? -1 : 0;
    }
    case 'honey': {
      const arc = 8 + Math.round((v - 11) ** 2 / 52);
      if (v > 1 && v < 22 && Math.abs(u - arc) <= 1) return 1;
      if (v > 14 && noise(u, v, 51) > 0.982) return 1;
      return u > 25 || v > 25 ? -1 : 0;
    }
    case 'bark': {
      const grain = mod(u + Math.round(Math.sin(v / 6) * 2), 6);
      if (grain === 0 && noise(u, Math.floor(v / 3), 23) > 0.25) return -1;
      return grain === 1 && noise(u, Math.floor(v / 4), 29) > 0.55 ? 1 : 0;
    }
    case 'gills': {
      const rib = mod(u + Math.floor(v / 6), 4);
      return rib === 0 ? -1 : rib === 2 ? 1 : 0;
    }
    case 'crystal': {
      const facet = Math.floor((u + v * 0.58) / 8);
      const edge = mod(Math.round(v - u * 0.45), 7) === 0 || mod(Math.round(u + v * 0.58), 8) === 0;
      return edge ? -1 : noise(facet, Math.floor((v - u * 0.45) / 7), 3) > 0.67 ? 1 : 0;
    }
    case 'stone': {
      const n = noise(Math.floor(u / 2), Math.floor(v / 2), 41);
      if (n < 0.16) return -1;
      return n > 0.86 ? 1 : 0;
    }
    case 'wax': {
      const drip = 10 + Math.round(3 * Math.sin(v / 8));
      if (Math.abs(u - drip) <= 1 && mod(v, 9) < 6) return 1;
      return mod(u + Math.floor(v / 9) * 3, 13) === 0 && mod(v, 9) === 8 ? -1 : 0;
    }
    case 'seams': return mod(v, 14) === 0 || u === 28 ? (mod(u + v, 3) === 1 ? 1 : -1) : 0;
    case 'metal': {
      const gloss = 10 + Math.round(2 * Math.sin(v / 14));
      if (mod(v, 15) === 0) return -1;
      if (Math.abs(u - gloss) <= 1) return 1;
      return Math.abs(u - (gloss + 5)) === 0 ? 1 : 0;
    }
    case 'pixel': {
      if (mod(v, 4) === 0) return -1;
      return mod(Math.floor(u / 2) + Math.floor(v / 2), 5) === 0 ? 1 : 0;
    }
    case 'ink': {
      const sw = Math.sin((u * 0.28) + Math.cos(v * 0.22) * 2.2);
      return sw > 0.74 ? 1 : sw < -0.68 ? -1 : 0;
    }
    case 'shadow': {
      const wisp = Math.sin((u + v * 0.7) * 0.25) + Math.cos((u * 0.5 - v * 0.4) * 0.35);
      return wisp < -0.95 ? -1 : wisp > 1.25 ? 1 : 0;
    }
    case 'slime': {
      const stripe = 8 + Math.round(2 * Math.sin(v / 9));
      return Math.abs(u - stripe) <= 1 || noise(u, v, 7) > 0.985 ? 1 : u > 34 ? -1 : 0;
    }
    default: return 0;
  }
}

export function computeTorsoRows(layout, frame) {
  const { width, height } = layout.grid;
  const { body, belly } = frame.layers;
  const chest = Math.round(frame.fig.rows.ubRow);
  const hip = Math.round(frame.fig.rows.hipRow);
  const rows = Array.from({ length: height }, (_, y) => {
    const offset = y * width;
    let left = width;
    let right = -1;
    for (let x = 0; x < width; x += 1) {
      const i = offset + x;
      if (body.mask[i] || belly.mask[i]) {
        if (x < left) left = x;
        right = x;
      }
    }
    return { left, right };
  });
  const shoulder = rows[Math.max(0, chest - 8)] || { left: 0, right: width - 1 };
  const depth = Math.max(8, (shoulder.right - shoulder.left) * 0.4);
  return rows.map(({ left, right }, y) => {
    const backs = rows.slice(Math.max(0, y - 2), y + 3).filter((r) => r.left <= r.right).map((r) => r.right);
    const back = backs.reduce((sum, edge) => sum + edge, 0) / Math.max(1, backs.length);
    const down = clamp((y - chest) / Math.max(1, hip - chest), 0, 1);
    const reach = depth * (0.88 + 0.24 * Math.sin(Math.PI * down));
    const flank = clamp(back - reach, left + (right - left) * 0.46, right - 2);
    return { left, right, flank };
  });
}

function applyNippleTypeToFrame(frame, nippleType, rows) {
  const orig = frame.nipples || [];
  if (!nippleType || nippleType === 'human') return frame;
  if (nippleType === 'none' || nippleType === 'slit' || nippleType === 'node') {
    return { ...frame, nipples: [] };
  }
  if (nippleType === 'teat') {
    return {
      ...frame,
      nipples: orig.map((s) => ({
        ...s,
        rx: Math.max(0.75, s.rx * 0.62),
        ry: Math.max(0.85, s.ry * 0.68),
        ryDown: s.ryDown ? Math.max(0.95, s.ryDown * 0.72) : undefined,
        erect: 1,
      })),
    };
  }
  if (nippleType === 'multi') {
    const base = orig.map((s) => ({
      ...s,
      rx: Math.max(0.8, s.rx * 0.78),
      ry: Math.max(0.85, s.ry * 0.78),
      ryDown: s.ryDown ? s.ryDown * 0.8 : undefined,
    }));
    const { ubRow, hipRow } = frame.fig.rows;
    const chestY = Math.round(ubRow);
    const hipY = Math.round(hipRow);
    const span = Math.max(12, hipY - chestY);
    const extra = [];
    for (const frac of [0.24, 0.54]) {
      const y = clamp(Math.round(chestY + span * frac), 2, rows.length - 3);
      const r = rows[y];
      if (!r || r.left > r.right) continue;
      const nearX = r.left + 2;
      const farX = Math.round(r.left + (r.flank - r.left) * 0.56);
      extra.push({ x: nearX, y, rx: 1.05, ry: 1.15, tint: orig[0]?.tint ?? 0.3, erect: 0.8 });
      if (farX > nearX + 4) extra.push({ x: farX, y: y - 1, rx: 0.95, ry: 1.05, tint: orig[0]?.tint ?? 0.3, erect: 0.6 });
    }
    return { ...frame, nipples: [...base, ...extra] };
  }
  return frame;
}

/**
 * 第一阶段（成图之后、上色之前）：把分区材质浮雕写进 body/belly 的 tone，并算出副色／花纹／胸口＆耻丘遮罩与乳头变形。
 */
export function prepareBellySurfaceFrame(layout, frame, surface, { guides = false } = {}) {
  if (!surface) return { frame, ventralMask: null, markingMask: null, accentMask: null, origNipples: frame.nipples || [] };
  const { width, height } = layout.grid;
  const { SKIN } = layout.labels;
  const { body, belly } = frame.layers;
  const rows = computeTorsoRows(layout, frame);
  const choices = surface.zones || ['smooth', 'smooth', 'smooth'];
  const flankMat = surface.flank || 'smooth';
  const pattern = surface.pattern || 'none';
  const chestMark = surface.chestMark || 'none';
  const pubicMark = surface.pubicMark || 'none';

  const needsRelief = guides || choices.some((m) => m !== 'smooth') || flankMat !== 'smooth' || chestMark === 'bib';
  const needsMasks = surface.mode !== 'mono' && (pattern !== 'none' || chestMark !== 'none' || pubicMark !== 'none');
  const origNipples = frame.nipples || [];

  if (!needsRelief && !needsMasks) {
    const nextFrame = applyNippleTypeToFrame(frame, surface.nipple, rows);
    return { frame: nextFrame, ventralMask: null, markingMask: null, accentMask: null, origNipples };
  }

  const N = width * height;
  const ventralMask = needsMasks && pattern !== 'none' ? new Uint8Array(N) : null;
  const markingMask = needsMasks && ['spots', 'stripes', 'calico', 'veins', 'marbled'].includes(pattern) ? new Uint8Array(N) : null;
  const accentMask = needsMasks && (chestMark !== 'none' || pubicMark !== 'none') ? new Uint8Array(N) : null;
  const bodyTone = body.tone.slice();
  const bellyTone = belly.tone.slice();

  const { ubRow, hipRow } = frame.fig.rows;
  const chestLine = Math.round(ubRow);
  const hipLine = Math.max(chestLine + 9, Math.round(hipRow));
  const shadeStrength = clamp((frame.fig.bulk - 1.6) / 1.2, 0, 1);
  const abdomenHeight = hipLine - chestLine;
  const chestRow = rows[Math.max(0, chestLine - 8)] || { left: 0, right: width - 1 };
  const chestWidth = Math.max(1, chestRow.right - chestRow.left);

  for (let y = 0; y < height; y += 1) {
    const offset = y * width;
    const { left, right, flank: shadowEdge } = rows[y];
    if (left > right) continue;
    const span = Math.max(1, right - left);
    const underBelly = clamp(((y - chestLine) / abdomenHeight - 0.55) / 0.36, 0, 1);
    const shadedHip = shadowEdge - (right - shadowEdge) * 0.68 * underBelly;
    const wideEdge = shadowEdge + (right - shadowEdge) * 0.28;
    const gradT = clamp((y - (chestLine - 10)) / Math.max(1, (hipLine + 14) - (chestLine - 10)), 0, 1);
    const bellyMidY = chestLine + abdomenHeight * 0.52;
    const bellyCx = left + (shadowEdge - left) * 0.42;
    const bellyRx = Math.max(4, (shadowEdge - left) * 0.56);
    const bellyRy = Math.max(6, abdomenHeight * 0.46);

    for (let x = left; x <= right; x += 1) {
      const i = offset + x;
      if (frame.label[i] !== SKIN) continue;
      const u = Math.round((x - left) * 42 / span);
      const chestEdge = chestLine + Math.round((u - 21) / 9);
      const hipEdge = hipLine - Math.round((u - 21) / 11);
      const stagger = Math.floor(noise(u, y - chestLine, 9) * 3) - 1;
      const onBelly = Boolean(frame.visibleBelly[i] && belly.mask[i]);
      const zone = y < chestEdge + stagger ? 0 : y >= hipEdge + stagger && !onBelly ? 2 : 1;
      const v = zone === 0 ? y - chestLine : zone === 2 ? y - hipLine
        : Math.round((y - chestLine) * 30 / (hipLine - chestLine));

      const atFlank = x >= shadowEdge + stagger;
      const inVentral = !atFlank;
      const inVentralWide = x < wideEdge + stagger;

      if (ventralMask) {
        const inSaddle = y >= chestLine + 8 + Math.round((21 - u) / 7) + stagger
          && y < hipLine - 3 + Math.round(u / 5) + stagger;
        const chestU = clamp((x - chestRow.left) * 42 / chestWidth, -8, 42);
        const frontDrop = Math.round(9 * Math.max(0, 1 - ((chestU - 10) / 19) ** 2));
        const bibEdge = chestLine + 3 + Math.round((chestU - 21) / 9 - (chestU - 19) ** 2 / 96);
        const underbust = chestLine + Math.round(2 * Math.min(1, ((chestU - 12) / 6) ** 2));
        const inChest = y <= Math.min(bibEdge + frontDrop + stagger, underbust);
        const inAbdomen = inVentral && (frame.fig.pressure > 0
          ? (onBelly && x < shadowEdge - 1)
          : (zone === 1 && ((x - bellyCx) / bellyRx) ** 2 + ((y - bellyMidY) / bellyRy) ** 2 <= 1));

        let applyVentral = false;
        if (pattern === 'ventral' || pattern === 'spots' || pattern === 'stripes') applyVentral = inVentral;
        else if (pattern === 'calico') {
          const patchField = Math.sin(u * 0.19 + Math.cos(y * 0.15) * 1.4) + Math.cos((u * 0.14 - y * 0.18));
          applyVentral = inVentral || patchField < -0.45;
        } else if (pattern === 'ventralWide') applyVentral = inVentralWide;
        else if (pattern === 'saddle') applyVentral = inSaddle;
        else if (pattern === 'chest') applyVentral = inChest;
        else if (pattern === 'abdomen') applyVentral = inAbdomen;
        else if (pattern === 'gradient') applyVentral = gradT + (noise(u, y, 71) - 0.5) * 0.22 > 0.48;
        else if (pattern === 'veins' || pattern === 'marbled') applyVentral = inVentral;
        if (applyVentral) ventralMask[i] = 1;
      }

      if (markingMask) {
        let mark = false;
        if (pattern === 'spots' && atFlank) {
          const gx = Math.floor(u / 6);
          const gy = Math.floor((y - chestLine) / 6);
          const ox = gx * 6 + 1 + Math.floor(noise(gx, gy, 33) * 3);
          const oy = gy * 6 + 1 + Math.floor(noise(gx, gy, 37) * 3);
          const d2 = (u - ox) ** 2 + ((y - chestLine) - oy) ** 2;
          mark = d2 <= (noise(gx, gy, 39) > 0.45 ? 3 : 2);
        } else if (pattern === 'stripes' && atFlank) {
          const wave = Math.round(Math.sin(u * 0.28) * 2);
          mark = mod(v + wave, 8) <= 2;
        } else if (pattern === 'calico' && atFlank) {
          const darkPatch = Math.sin((u * 0.21 + 2.1) + Math.sin(y * 0.17) * 1.3) + Math.cos(y * 0.21 - u * 0.12);
          mark = darkPatch > 0.65;
        } else if (pattern === 'veins') {
          const branch = Math.abs(Math.sin((u * 0.24) + Math.sin(v * 0.18) * 1.6));
          const branch2 = Math.abs(Math.cos((v * 0.22) - (u * 0.14)));
          mark = branch < 0.09 || (branch2 < 0.07 && u > 8 && u < 34);
        } else if (pattern === 'marbled') {
          const m = Math.sin((u * 0.22) + Math.sin(v * 0.19) * 2.1 + noise(Math.floor(u / 3), Math.floor(v / 3), 83) * 1.4);
          mark = m > 0.68;
        }
        if (mark) markingMask[i] = 1;
      }

      if (accentMask) {
        let acc = 0;
        if (chestMark !== 'none' && zone === 0 && inVentral) {
          const cyChest = chestLine - 7;
          const cxChest = left + (shadowEdge - left) * 0.48;
          const dx = x - cxChest;
          const dy = y - cyChest;
          if (chestMark === 'bib' && y < chestEdge - 1 && x < shadowEdge - 1) acc = 1;
          else if (chestMark === 'gorget' && y <= chestLine - 2 && y >= chestLine - 11 && x < shadowEdge + 2) acc = 2;
          else if (chestMark === 'crescent') {
            const r1 = Math.hypot(dx, dy * 1.25);
            const r2 = Math.hypot(dx + 2.2, (dy + 2.0) * 1.25);
            if (r1 <= 6.2 && r2 >= 4.6 && dy >= -2) acc = 2;
          } else if (chestMark === 'gem') {
            if (Math.abs(dx) + Math.abs(dy * 1.1) <= 3.1) acc = 2;
          }
        }
        if (pubicMark !== 'none') {
          const groinTop = hipLine - 2;
          const groinX = left + (shadowEdge - left) * 0.42;
          if (pubicMark === 'tuft' && y >= groinTop + 2 && x <= shadowEdge - 1) {
            const t = clamp((y - (groinTop + 2)) / 10, 0, 1);
            const halfW = 5.5 * (1 - t * 0.45);
            if (Math.abs(x - groinX) <= halfW + (noise(x, y, 17) - 0.5) * 2) acc = 3;
          } else if (pubicMark === 'wombCrest' && inVentral && y >= hipLine - 12 && y <= hipLine + 2) {
            const dx = (x - groinX) / 5.5;
            const dy = (y - (hipLine - 6)) / 4.5;
            const heart = (dx * dx + dy * dy - 1) ** 3 - dx * dx * (-dy) ** 3;
            const wing = Math.abs(dy + 0.25) < 0.26 && Math.abs(dx) > 0.55 && Math.abs(dx) < 1.65;
            const diamond = Math.abs(dx) + Math.abs(dy) < 0.68 && Math.abs(dx) + Math.abs(dy) > 0.34;
            if ((heart < 0 && heart > -0.55) || wing || diamond) acc = 2;
          } else if (pubicMark === 'pelvisTransition' && y >= hipEdge + stagger && !onBelly) {
            acc = 4;
          }
        }
        if (acc) accentMask[i] = acc;
      }

      if (needsRelief) {
        const atGuide = guides && (Math.abs(x - Math.round(shadowEdge)) <= 1
          || (!atFlank && (Math.abs(y - chestEdge) <= 1 || (!onBelly && Math.abs(y - hipEdge) <= 1))));
        const inHipTransition = pubicMark === 'pelvisTransition' && y >= hipEdge + stagger && !onBelly;
        const material = inHipTransition ? choices[2] : (atFlank ? flankMat : choices[zone]);
        const bibShift = (accentMask?.[i] === 1 && chestMark === 'bib') ? surfaceRelief('fur', u, y - chestLine) : 0;
        const relV = inHipTransition ? y - hipLine : (atFlank ? y - chestLine : v);
        const shift = atGuide ? (mod(u + y, 3) ? 1 : -2) : surfaceRelief(material, u, relV) + bibShift;
        const tone = onBelly ? bellyTone : bodyTone;
        const sideShade = onBelly ? 0 : shadeStrength * underBelly * clamp((x - shadedHip) / Math.max(5, (right - shadowEdge) * 0.55), 0, 1);
        const litTone = tone[i] - Math.round(Math.max(0, tone[i] - 1) * sideShade);
        tone[i] = clamp(litTone + shift, 0, 4);
      }
    }
  }

  let nextFrame = needsRelief
    ? { ...frame, layers: { ...frame.layers, body: { ...body, tone: bodyTone }, belly: { ...belly, tone: bellyTone } } }
    : frame;
  nextFrame = applyNippleTypeToFrame(nextFrame, surface.nipple, rows);
  return { frame: nextFrame, ventralMask, markingMask, accentMask, origNipples };
}

function buildRampForHex(hex, tintFn) {
  const pal = createBellyPalette({ skinBase: hex });
  return (tintFn ? pal.skin.map(tintFn) : pal.skin).map((c) => packedColor(c));
}

function makeSkinRemap(fromSkinPacked, toSkinPacked) {
  const map = new Map();
  for (let i = 0; i < fromSkinPacked.length; i += 1) map.set(fromSkinPacked[i], toSkinPacked[i]);
  return map;
}

/**
 * 第二阶段（paintLayers 之后）：把副色、花纹、胸／耻丘花样覆色进 under 与 belly 图层，并在 nipples 层画 slit/node 特殊乳头。
 * 同时附加 layers.surfaceRamps，让胎动鼓包与咕噜波纹在底盘色／花纹上照常明暗过渡。
 */
export function recolorBellySurfaceLayers(layout, origFrame, layers, prep, palette, surface) {
  if (!surface) return layers;
  const { width, height } = layout.grid;
  const { SKIN } = layout.labels;
  const baseSkinPacked = layers.skin;
  const surfaceRamps = [baseSkinPacked];
  const tintFn = surface.mode === 'half' && isHex(surface.tintWall) ? halfTint(surface.tintWall) : null;

  const remapLayer = (buf, mask, map, matchVal = 1) => {
    if (!mask || !map) return;
    for (let i = 0; i < buf.length; i += 1) {
      if (mask[i] !== matchVal) continue;
      const p = buf[i];
      if (!p) continue;
      const next = map.get(p);
      if (next !== undefined) buf[i] = next;
    }
  };

  if (surface.mode !== 'mono') {
    const skinHex = surface.skin || BELLY_SKIN_BASE;
    const ventralHex = surface.ventral;
    const markingHex = surface.marking || ventralHex || '#4c3e3a';

    if (prep.ventralMask && isHex(ventralHex)) {
      const ventralRamp = buildRampForHex(ventralHex, tintFn);
      surfaceRamps.push(ventralRamp);
      const map = makeSkinRemap(baseSkinPacked, ventralRamp);
      remapLayer(layers.under, prep.ventralMask, map, 1);
      remapLayer(layers.belly, prep.ventralMask, map, 1);
    }
    if (prep.markingMask && isHex(markingHex)) {
      const markRamp = buildRampForHex(markingHex, tintFn);
      surfaceRamps.push(markRamp);
      // 同时接受由底色或底盘色映射过来（如 veins/marbled 跨底盘时也能显色）
      const map = makeSkinRemap(baseSkinPacked, markRamp);
      if (surfaceRamps.length > 1) {
        const vr = surfaceRamps[1];
        for (let t = 0; t < vr.length; t += 1) map.set(vr[t], markRamp[t]);
      }
      remapLayer(layers.under, prep.markingMask, map, 1);
      remapLayer(layers.belly, prep.markingMask, map, 1);
    }
    if (prep.accentMask) {
      const bibBase = isHex(ventralHex) ? ventralHex : skinHex;
      const bibHex = hexLuma(bibBase) > 0.82 ? mixHex(bibBase, '#9a8c84', 0.24) : mixHex(bibBase, '#ffffff', 0.42);
      const tuftHex = mixHex(skinHex, '#20181d', 0.56);
      const pelvisHex = isHex(ventralHex) ? ventralHex : markingHex;
      const accentSpecs = [
        [1, bibHex],
        [2, markingHex],
        [3, tuftHex],
        [4, pelvisHex],
      ];
      for (const [val, hex] of accentSpecs) {
        if (!isHex(hex)) continue;
        const ramp = buildRampForHex(hex, tintFn);
        surfaceRamps.push(ramp);
        const map = new Map();
        for (const srcRamp of surfaceRamps.slice(0, 3)) {
          for (let t = 0; t < srcRamp.length; t += 1) map.set(srcRamp[t], ramp[t]);
        }
        remapLayer(layers.under, prep.accentMask, map, val);
        remapLayer(layers.belly, prep.accentMask, map, val);
      }
    }
  }

  // slit（水生／原兽隐藏乳裂）与 node（微光／器物节点）直接画进 nipples 层，跟着乳房动画移动
  if ((surface.nipple === 'slit' || surface.nipple === 'node') && !origFrame.fig.layerVisibility.bra) {
    const spots = prep.origNipples || [];
    const view = layers.view;
    const put = (bx, by, hex) => {
      const ix = Math.round(bx);
      const iy = Math.round(by);
      if (ix < view.x || ix >= view.x + view.w || iy < view.y || iy >= view.y + view.h) return;
      if (ix < 0 || ix >= width || iy < 0 || iy >= height) return;
      if (origFrame.label[iy * width + ix] !== SKIN) return;
      layers.nipples[iy * width + ix] = packedColor(hex);
    };
    const darkSkin = palette.skin[0];
    const midSkin = palette.skin[1];
    const nodeCore = (surface.mode !== 'mono' && isHex(surface.marking)) ? surface.marking : palette.milk[0];
    const nodeRim = mixHex(nodeCore, midSkin, 0.5);
    for (const s of spots) {
      const cx = s.edge != null ? s.edge + 1 : Math.round(s.x);
      const cy = Math.round(s.y);
      if (surface.nipple === 'slit') {
        put(cx, cy - 1, midSkin);
        put(cx, cy, darkSkin);
        put(cx, cy + 1, midSkin);
      } else {
        put(cx - 1, cy, nodeRim);
        put(cx + 1, cy, nodeRim);
        put(cx, cy - 1, nodeRim);
        put(cx, cy + 1, nodeRim);
        put(cx, cy, nodeCore);
      }
    }
  }

  layers.surfaceRamps = surfaceRamps;
  return layers;
}

/**
 * 第三阶段（belly_anim.js compose 动画每帧）：在纯背景像素上画 13 衍生「轮廓光晕＋粒子 × 需求极性 flux」。
 * 严格避开身体像素（out[i] !== bgColor || source[i] >= 0）与顶部平切边（minBodyY 以上），且不影响臭烟起点的 source 判定。
 */
export function paintDerivedAuraOnFrame(out, source, width, height, palette, surface, odorPct, nowMs) {
  if (!surface || !surface.derived || surface.derived === 'none') return;
  const spec = BELLY_DERIVED_OVERLAYS[surface.derived];
  if (!spec || !spec.posColors) return;

  const bgPacked = packedColor(palette.bg);
  const bgHex = palette.bg;
  const body = new Uint8Array(width * height);
  let minBodyY = height;
  for (let y = 0; y < height; y += 1) {
    const off = y * width;
    for (let x = 0; x < width; x += 1) {
      const i = off + x;
      if (source[i] >= 0 || out[i] !== bgPacked) {
        body[i] = 1;
        if (y < minBodyY) minBodyY = y;
      }
    }
  }
  const dist = new Uint8Array(width * height);
  const edgePoints = [];
  for (let y = Math.max(1, minBodyY); y < height - 1; y += 1) {
    const off = y * width;
    for (let x = 1; x < width - 1; x += 1) {
      const i = off + x;
      if (body[i]) continue;
      if (body[i - 1] || body[i + 1] || (y > minBodyY && body[i - width]) || body[i + width]) {
        dist[i] = 1;
        edgePoints.push([x, y]);
      }
    }
  }
  for (let y = Math.max(1, minBodyY); y < height - 1; y += 1) {
    const off = y * width;
    for (let x = 1; x < width - 1; x += 1) {
      const i = off + x;
      if (body[i] || dist[i]) continue;
      if (dist[i - 1] === 1 || dist[i + 1] === 1 || (y > minBodyY && dist[i - width] === 1) || dist[i + width] === 1) dist[i] = 2;
    }
  }
  if (!edgePoints.length) return;

  const flux = clamp(Number(surface.flux) || 0, -150, 150);
  const absFlux = Math.abs(flux);
  const isPos = flux >= 25;
  const isNeg = flux <= -25;
  const intensity = isPos ? clamp((flux - 25) / 125, 0, 1) : isNeg ? clamp((-flux - 25) / 125, 0, 1) : 0;
  const phase = (nowMs % 2400) / 2400;
  const pulse = 0.5 + 0.5 * Math.sin(phase * Math.PI * 2);

  // 主题模式适配：mono 用主题高亮墨色带、half 经 tintWall 打光、full 用原色
  const tintFn = surface.mode === 'half' && isHex(surface.tintWall) ? halfTint(surface.tintWall) : null;
  const monoPos = [palette.skin[2], palette.skin[3], palette.skin[4]];
  const monoNeg = [palette.skin[1], palette.skin[0], palette.skin[2]];
  const mapCol = (hex, fallbackMono) => {
    if (surface.mode === 'mono') return fallbackMono;
    return tintFn ? tintFn(hex) : hex;
  };
  const posCols = spec.posColors.map((c, idx) => mapCol(c, monoPos[idx]));
  const negCols = spec.negColors.map((c, idx) => mapCol(c, monoNeg[idx]));
  const balCol = mapCol(spec.balColor, palette.skin[2]);

  const putBgOnly = (x, y, hex) => {
    const ix = Math.round(x);
    const iy = Math.round(y);
    if (ix < 0 || ix >= width || iy < minBodyY || iy >= height) return;
    const idx = iy * width + ix;
    if (body[idx]) return;
    out[idx] = packedColor(hex);
  };

  if (!isPos && !isNeg) {
    const balSoft = mixHex(bgHex, balCol, 0.3 + 0.14 * pulse);
    for (const [x, y] of edgePoints) {
      if ((x + y) % 2 === 0 || absFlux >= 10) putBgOnly(x, y, balSoft);
    }
    return;
  }

  if (isPos) {
    const innerHex = mixHex(bgHex, posCols[1], 0.48 + 0.44 * intensity * (0.78 + 0.22 * pulse));
    const outerHex = mixHex(bgHex, posCols[0], 0.28 + 0.42 * intensity * (0.7 + 0.3 * pulse));
    for (let y = 1; y < height - 1; y += 1) {
      for (let x = 1; x < width - 1; x += 1) {
        const d = dist[y * width + x];
        if (!d) continue;
        if (d === 1) {
          if (surface.derived === '变异' && noise(x, y + Math.floor(nowMs / 160), 13) > 0.85) {
            putBgOnly(x, y, posCols[2]);
          } else {
            putBgOnly(x, y, innerHex);
          }
        } else if (d === 2 && intensity >= 0.35) {
          const wave = Math.sin((y * 0.35) - phase * Math.PI * 4 + x * 0.15);
          if (intensity > 0.72 || wave > 0.15) putBgOnly(x, y, outerHex);
        }
      }
    }
  } else if (isNeg) {
    const dimHex = mixHex(bgHex, negCols[0], 0.34 + 0.36 * intensity);
    const faintHex = mixHex(bgHex, negCols[1], 0.28 + 0.24 * intensity);
    for (const [x, y] of edgePoints) {
      const gap = noise(x, Math.floor((y - Math.floor(phase * 6)) / 2), 47);
      if (gap < 0.32 + 0.28 * intensity) continue;
      putBgOnly(x, y, gap > 0.75 ? dimHex : faintHex);
    }
  }

  const odorLevel = odorPct >= 83 ? 2 : odorPct >= 66 ? 1 : 0;
  const odorThrottle = odorLevel >= 2 ? 0.5 : odorLevel === 1 ? 0.68 : 1;
  const baseCount = Math.round((6 + 14 * intensity) * odorThrottle);
  const stride = Math.max(1, Math.floor(edgePoints.length / Math.max(1, baseCount)));
  const pCol = isPos ? posCols[2] : negCols[2];
  const pMid = isPos ? posCols[1] : negCols[0];
  const shape = isPos ? spec.posShape : spec.negShape;
  const nodes = [];

  for (let k = 0; k < baseCount; k += 1) {
    const idx = (k * stride + Math.floor(noise(k, 3, 73) * stride)) % edgePoints.length;
    const [ex, ey] = edgePoints[idx];
    let nx = 0;
    let ny = 0;
    if (ex > 0 && body[ey * width + (ex - 1)]) nx += 1;
    if (ex + 1 < width && body[ey * width + (ex + 1)]) nx -= 1;
    if (ey > 0 && body[(ey - 1) * width + ex]) ny += 1;
    if (ey + 1 < height && body[(ey + 1) * width + ex]) ny -= 1;
    if (nx === 0 && ny === 0) nx = ex < width / 2 ? -1 : 1;

    const life = (phase + noise(k, 7, 19)) % 1;
    const fade = life < 0.75 ? 1 : (1 - life) / 0.25;
    const col = mixHex(bgHex, fade > 0.55 ? pCol : pMid, 0.35 + 0.65 * fade);

    if (isPos) {
      const outDist = 2 + Math.round(life * (4 + 4 * intensity));
      let px = ex + nx * outDist;
      let py = ey + ny * outDist - Math.round(life * 7);
      if (shape === 'spiral') {
        px += Math.round(Math.sin(life * Math.PI * 3 + k) * 2.5);
        putBgOnly(px, py, col);
        putBgOnly(px - nx, py + 1, mixHex(bgHex, pMid, 0.55));
      } else if (shape === 'arc') {
        const jx = Math.round(Math.sin(k * 2.1 + Math.floor(nowMs / 180)) * 2);
        putBgOnly(px, py, col);
        putBgOnly(px + nx, py - 1 + jx, col);
        putBgOnly(px + nx * 2, py - 2, pMid);
      } else if (shape === 'cross') {
        putBgOnly(px, py, col);
        if (fade > 0.45) {
          putBgOnly(px - 1, py, pMid);
          putBgOnly(px + 1, py, pMid);
          putBgOnly(px, py - 1, pMid);
          putBgOnly(px, py + 1, pMid);
        }
      } else if (shape === 'wisp' || shape === 'orb') {
        putBgOnly(px, py, col);
        putBgOnly(px + 1, py, pMid);
        putBgOnly(px, py + 1, pMid);
      } else if (shape === 'net') {
        py = ey + ny * outDist - Math.round(life * 3);
        putBgOnly(px, py, col);
        nodes.push([Math.round(px), Math.round(py)]);
      } else if (shape === 'spark') {
        const sx = ex + nx * (2 + Math.round(life * 9));
        const sy = ey - Math.round(life * 5) + Math.round((noise(k, 2, 5) - 0.5) * 4);
        putBgOnly(sx, sy, col);
        putBgOnly(sx - nx, sy, pMid);
      } else if (shape === 'slash') {
        putBgOnly(px, py, col);
        putBgOnly(px + nx, py - 1, pMid);
        putBgOnly(px - nx, py + 1, pMid);
      } else if (shape === 'shard' || shape === 'claw') {
        putBgOnly(px, py, col);
        putBgOnly(px + nx, py, pMid);
        putBgOnly(px, py - 1, pCol);
      } else {
        putBgOnly(px, py, col);
        if (life < 0.5) putBgOnly(px, py + 1, pMid);
      }
    } else {
      const outDist = 2 + Math.round(life * (3 + 3 * intensity));
      let px = ex + nx * outDist;
      let py = ey + Math.round(life * 9);
      if (shape === 'blink') {
        if (Math.sin(nowMs / 170 + k * 2.7) > 0.1) putBgOnly(px, ey + Math.round(life * 3), col);
      } else if (shape === 'drift') {
        px += Math.round(Math.sin(life * Math.PI * 2 + k) * 2);
        py = ey - Math.round(Math.sin(life * Math.PI) * 3);
        putBgOnly(px, py, col);
      } else if (shape === 'twitch') {
        const tx = Math.round((noise(k, Math.floor(nowMs / 150), 89) - 0.5) * 4);
        putBgOnly(px + tx, ey + Math.round(life * 5), col);
      } else {
        px += Math.round(Math.sin(life * Math.PI * 2 + k) * 1.2);
        putBgOnly(px, py, col);
      }
    }
  }

  if (isPos && shape === 'net' && nodes.length >= 2) {
    const lineCol = mixHex(bgHex, posCols[0], 0.42);
    for (let a = 0; a < nodes.length; a += 1) {
      for (let b = a + 1; b < nodes.length; b += 1) {
        const [x0, y0] = nodes[a];
        const [x1, y1] = nodes[b];
        const d = Math.hypot(x1 - x0, y1 - y0);
        if (d < 4 || d > 22) continue;
        const steps = Math.ceil(d);
        for (let s = 1; s < steps; s += 1) {
          putBgOnly(x0 + (x1 - x0) * s / steps, y0 + (y1 - y0) * s / steps, lineCol);
        }
      }
    }
  }
}

const VENTRAL_POUCH_PATTERNS = new Set(['ventral', 'ventralWide', 'spots', 'stripes', 'calico']);

/** 育儿袋唇边沿用正面底盘肤色（mono 维持主题单色） */
export function resolveBellyPouchPalette(palette, surface) {
  if (!surface || surface.mode === 'mono' || !isHex(surface.ventral) || !VENTRAL_POUCH_PATTERNS.has(surface.pattern)) {
    return palette;
  }
  const tintFn = surface.mode === 'half' && isHex(surface.tintWall) ? halfTint(surface.tintWall) : null;
  const pal = createBellyPalette({ skinBase: surface.ventral });
  return {
    ...palette,
    skin: tintFn ? pal.skin.map(tintFn) : pal.skin,
    crease: tintFn ? tintFn(pal.crease) : pal.crease,
  };
}

export { unpackRgbHex };
