// 子宫像素图的绘制层：把 computeUterusLayout 的结果画到 96×120 的画布上。
// 画法沿用 Sol 6 试作。只画、不算版面；动画以每 180 毫秒一帧推进，
// 只在画面可见时跑，系统设定减少动态效果或关闭动画时只画静态图。
import { buildFetusGrid, hasFluidSac, isFetalForm, membraneLevel } from './fetus_sprite.js';
import { getUterusGaugeColumns, quantizeAngle, UTERUS_CANVAS, wombRadius } from './uterus_layout.js';
import { createOrganHooks, getSharedEggGeom } from './uterus_organs.js';
// 1.7.5 孕液／宫颈／第三产程绘制（移植自 previews/v175，掛点标 [v1.7.5 HOOK n]）
import { drawCervixDetail, createGestationHooks, GESTATION_CUE_DURATIONS } from './uterus_gestation.js';

const BASE_PALETTE = Object.freeze({
  bg: '#1c1726', void: '#140f1b', frame: '#47283d', wallDark: '#803b58', wall: '#c85f78', wallLight: '#ee9290',
  wallTense: '#ec586d', shine: '#ffd0a4', cavity: '#672d51', cavityDeep: '#421d3d', fluid: '#b980aa',
  fluidLight: '#e5adc9', water: '#a5c9de', waterLight: '#e4f5f1', sac: '#ffd0b0', shadow: '#72455f',
  fetus: '#f8ae96', fetusLight: '#ffe0ad', egg: '#f8d9b0', eggShade: '#ae778c', signal: '#ffe27d',
  blood: '#b94460', lining: '#f3a891', ovaryHot: '#ae4557', ovaryGlow: '#ffd079',
});

const FRAME_MS = 180;
const CUE_MS = 2400;
/** 被撑开的产道在拔出（插入演出结束）后缩回原宽的时间 */
const SHEATH_RECOIL_MS = 2500;
export const EMOTE_MS = 1400;
const RUPTURE_MS = 2800;
/** 子宫图不演的画面事件：假宫缩交给 1.4.0 孕体特写（子宫图已随宫压反映收缩） */
const UTERUS_SILENT_CUES = new Set(['falseContraction', 'orgasm', 'siblingKick', 'siblingShove', 'siblingCuddle']);
// 会让剑插进产道的演出（破处也是一次插入）
const INSERT_CUES = new Set(['insert', 'insertCondom', 'deflower']);
// 破处：剑头先顶着膜（膜绷亮），这时裂开，之后剑照常插进去、膜剩殘痕、入口滴两三滴血
const HYMEN_TEAR_MS = 420;

function hexToRgb(hex) {
  const value = String(hex || '').trim().replace('#', '');
  const full = value.length === 3 ? value.split('').map((c) => c + c).join('') : value;
  const n = Number.parseInt(full.slice(0, 6), 16);
  return Number.isFinite(n) ? [(n >> 16) & 255, (n >> 8) & 255, n & 255] : [0, 0, 0];
}

/** 乏情期的灰褐色调：宫壁、内膜与卵巢往这个色混，和卵泡期的亮粉拉开差距；各主题共用 */
const DORMANT_TINT = '#7a6152';

export function mixColor(from, to, ratio) {
  const t = Math.max(0, Math.min(1, ratio));
  const a = hexToRgb(from);
  const b = hexToRgb(to);
  return `#${a.map((v, i) => Math.round(v * (1 - t) + b[i] * t).toString(16).padStart(2, '0')).join('')}`;
}

/** 读 CSS 的颜色字串（#rgb、#rrggbb、rgb()、rgba()）；半透明的叠在黑底上当成实色 */
function parseCssColor(value) {
  const text = String(value || '').trim();
  const rgb = text.match(/^rgba?\(([^)]+)\)$/i);
  if (rgb) {
    const [r, g, b, a = 1] = rgb[1].split(/[\s,/]+/).filter(Boolean).map(Number);
    const alpha = Number.isFinite(a) ? Math.max(0, Math.min(1, a)) : 1;
    return `#${[r, g, b].map((v) => Math.round((Number(v) || 0) * alpha).toString(16).padStart(2, '0')).join('')}`;
  }
  return /^#[0-9a-f]{3}([0-9a-f]{3})?$/i.test(text) ? text : null;
}

// 配色选项 C：子宫与胎儿维持肉色，往主题的代表色偏；背景、刻度直接由代表色调出来。
// 代表色取萤幕、文字、边框三者里最饱和的一个：浅色主题的萤幕近乎白，色相其实在文字色上（例如 sakura 的深粉）。
// 胎儿、卵、胎囊只偏一半，保持好认；警示黄与羊水不偏
const FLESH_TINT = 0.16;
const FETUS_TINT = 0.08;
const FETUS_KEYS = new Set(['fetus', 'fetusLight', 'egg', 'eggShade', 'sac']);
const FIXED_KEYS = new Set(['signal', 'water', 'waterLight']);

function chromaOf(hex) {
  const rgb = hexToRgb(hex);
  return Math.max(...rgb) - Math.min(...rgb);
}

/** 保留色相、把最亮的通道缩放到 level，得到亮度一致的颜色 */
function toBrightness(hex, level) {
  const rgb = hexToRgb(hex);
  const top = Math.max(1, ...rgb);
  return `#${rgb.map((v) => Math.round((v * level) / top).toString(16).padStart(2, '0')).join('')}`;
}

function pickThemeHue(theme) {
  const candidates = [theme.screen, theme.text, theme.border].map(parseCssColor).filter(Boolean);
  if (candidates.length === 0) return null;
  return candidates.reduce((best, color) => (chromaOf(color) > chromaOf(best) ? color : best));
}

/**
 * 各主题自己的子宫配色，对应主题的创作背景。只给几组锚点，其余颜色由 themedPalette 推出：
 * flesh 宫壁（暗、中、亮）、cavity 宫腔（底、深）、fetus 胎儿（底、亮、高光）、egg 卵（壳、暗面）、
 * membrane 膜线（底、亮）、sac 胎囊、blood 经血与充血、glow 卵巢发光；ink 是眼睛与斑纹的线色，
 * signal 覆盖警示色，brush 开启水墨的笔触后处理。仿真与废土本来就是单色萤幕，走单色调；iPhone 走肉色写实
 */
const THEME_WOMB_PALETTES = Object.freeze({
  // 修仙：玉器。深绿碧玉的宫壁、羊脂白玉的胎儿、金镶玉的膜，经血用朱砂
  cultivation: {
    organs: ['#42896f', '#eac25e', '#86d9bf'],
    bg: '#10261f', void: '#0a1a15', tick: '#4db6ac',
    flesh: ['#245842', '#4f8f6f', '#94c7a6'], cavity: ['#173a30', '#0e271f'],
    fetus: ['#e6ecd6', '#f6f7ec', '#ffffff'], egg: ['#dfe8cf', '#86ad93'],
    membrane: ['#c8a94f', '#f0dca0'], sac: '#a8d8c0', blood: '#b8392f', glow: '#f0dca0', ink: '#2f5d49',
  },
  // 奇幻：羊皮卷手抄本。皮革与棕红墨的宫壁、羊皮纸的胎儿、金箔的膜
  fantasy: {
    organs: ['#a24932', '#e5b44d', '#9cba9b'],
    bg: '#2b1d14', void: '#1a110b', tick: '#c9a25a',
    flesh: ['#5e2a20', '#9c4a36', '#d4886a'], cavity: ['#3a2619', '#26170e'],
    fetus: ['#f2e2bf', '#fbf1d9', '#fffaf0'], egg: ['#efdcb2', '#8b6a3e'],
    membrane: ['#d4af37', '#f5dc8a'], sac: '#b89a6a', blood: '#8b1e1e', glow: '#f5dc8a', ink: '#4a2c1a',
  },
  // 埃及（赛博 2077）：黄蓝霓虹。金黄的宫壁、青色发光的胎儿与膜、深海军蓝的宫腔；警示改桃红，免得撞宫壁的黄
  'cyber-egypt': {
    organs: ['#c69a29', '#ffdf58', '#00ddec'],
    bg: '#06121f', void: '#030a12', tick: '#00f2ff',
    flesh: ['#7a5a00', '#d4af37', '#fce94f'], cavity: ['#0a2238', '#051626'],
    fetus: ['#7ff6ff', '#d8feff', '#ffffff'], egg: ['#d4f8ff', '#2e8fa3'],
    membrane: ['#00f2ff', '#a8fbff'], sac: '#00b8d4', blood: '#ff2a6d', glow: '#fcee0a', ink: '#003a45', signal: '#ff2a6d',
  },
  // 樱花（翻盖机）：粉白软绵绵。淡粉的背景与宫腔、白胎儿配粉色阴影、玫瑰色的眼睛，整体低对比
  sakura: {
    organs: ['#da598c', '#f58f75', '#ad73c9'],
    bg: '#fff0f5', void: '#ffe1eb', tick: '#f48fb1',
    flesh: ['#ec7fa6', '#f7b3cb', '#fde1eb'], cavity: ['#f8c6d7', '#f2afc6'],
    fetus: ['#fffafc', '#ffffff', '#ffffff'], egg: ['#fff5f9', '#f3a2bf'],
    membrane: ['#c48bd8', '#ecd4f5'], sac: '#ffffff', blood: '#e91e63', glow: '#ffffff', ink: '#c2185b', signal: '#ffb300',
  },
  // 全息：青色投影，膜带洋红的虹彩
  holo: {
    organs: ['#178dc2', '#8df7ff', '#dc83f9'],
    bg: '#020d18', void: '#010710', tick: '#4adfff',
    flesh: ['#0a5a7a', '#1fa8d0', '#7fe8ff'], cavity: ['#04213a', '#021428'],
    fetus: ['#c8fbff', '#f2feff', '#ffffff'], egg: ['#bff6ff', '#3a8fb0'],
    membrane: ['#e27dff', '#ffc8ff'], sac: '#5ad8ff', blood: '#ff4fd8', glow: '#8df7ff', ink: '#0a4a66',
  },
  // 哥特：中二吸血鬼。黑底、血红天鹅绒的宫壁、苍白象牙的胎儿、红眼睛、银紫的膜
  gothic: {
    organs: ['#ae1c3b', '#e5bfa1', '#b097c5'],
    bg: '#0d0508', void: '#060204', tick: '#8f3f4b',
    flesh: ['#4a0d1a', '#8b1a2e', '#c43a4e'], cavity: ['#1a0610', '#0c0308'],
    fetus: ['#e9dde8', '#fbf4f7', '#ffffff'], egg: ['#e8dde6', '#6b2a44'],
    membrane: ['#b9a7c9', '#e6dcef'], sac: '#5c1f33', blood: '#b0001e', glow: '#ff3355', ink: '#c8102e',
  },
  // 蒸汽：黄铜机械。红铜的宫壁、黄铜象牙的胎儿、铜绿的膜
  steampunk: {
    organs: ['#bd6837', '#eab04f', '#4ab49b'],
    bg: '#1d1510', void: '#120c08', tick: '#d1a85a',
    flesh: ['#5a2e18', '#a0552b', '#d98a4e'], cavity: ['#2a1c12', '#1a110b'],
    fetus: ['#f0d9a8', '#fbeccb', '#fff6e0'], egg: ['#e8cf9a', '#8a6a2d'],
    membrane: ['#3fa38a', '#8fd6c0'], sac: '#b88a3d', blood: '#8a1f12', glow: '#ffcf6b', ink: '#4a2f1f',
  },
  // 克系：触手。章鱼紫的宫壁、深渊青黑的宫腔、病态骨白偏绿的胎儿、生物萤光青的膜，经血是紫色体液
  eldritch: {
    organs: ['#94569a', '#b2d789', '#4de0cb'],
    bg: '#070b0a', void: '#030605', tick: '#68d6c2',
    flesh: ['#3b2240', '#6e3f78', '#b27ab8'], cavity: ['#0e2422', '#081614'],
    fetus: ['#cfe3c8', '#e9f5e2', '#f7fff2'], egg: ['#b9d8c6', '#3b5e57'],
    membrane: ['#68d6c2', '#b8fff0'], sac: '#2e5c54', blood: '#6a2360', glow: '#68d6c2', ink: '#1b3b36',
  },
  // 水墨：宣纸底、淡墨的宫腔、浓墨的宫壁，警示用朱砂；另外画完再做一次笔触处理（飞白与晕染）
  ink: {
    organs: ['#565c57', '#9d8e72', '#849992'],
    bg: '#f3ead8', void: '#e6dbc4', tick: '#1f2522',
    flesh: ['#1f2522', '#4b514c', '#8a8d86'], cavity: ['#dcd3bf', '#cbc2ab'],
    fetus: ['#faf6ec', '#ffffff', '#ffffff'], egg: ['#f6f0e2', '#8a8d86'],
    membrane: ['#5c6660', '#9aa39c'], sac: '#b9b3a2', blood: '#b23a2e', glow: '#b23a2e', ink: '#1f2522', signal: '#c0392b', brush: true,
  },
  // 建构：苏联构成主义海报，单色。米色海报底、黑宫腔、黑灰的宫壁、米白胎儿，大块平涂；红只留给经血与警示
  // （2026-11-15：原本宫壁是红的，整颗子宫红通通的看起来吓人）
  constructivism: {
    organs: ['#777367', '#e4d9bb', '#aaa79e'],
    bg: '#e2dccb', void: '#cfc7b2', tick: '#141414',
    flesh: ['#141414', '#4a473f', '#8a8577'], cavity: ['#2a2a2a', '#141414'],
    fetus: ['#ece3cf', '#f7f1e3', '#ffffff'], egg: ['#ece3cf', '#8a8577'],
    membrane: ['#c9c3b3', '#ffffff'], sac: '#8a8577', blood: '#b62525', glow: '#ece3cf', ink: '#141414',
  },
});

/** 从主题锚点推出整组色盘 */
function themedPalette(spec) {
  // 胎盘、卵黄、共生核分别取主题主色、次色与对照色。经血和警示保留独立用途。
  const [organPlacenta, organYolk, organCore] = spec.organs;
  const [fleshDark, flesh, fleshLight] = spec.flesh;
  const [cavity, cavityDeep] = spec.cavity;
  const [fetus, fetusLight, shine] = spec.fetus;
  return {
    organPlacenta, organYolk, organCore,
    bg: spec.bg,
    void: spec.void,
    tick: spec.tick,
    frame: mixColor(fleshDark, '#000000', 0.35),
    wallDark: fleshDark,
    wall: flesh,
    wallLight: fleshLight,
    wallTense: mixColor(flesh, spec.blood, 0.45),
    shine,
    cavity,
    cavityDeep,
    fluid: mixColor(cavity, fleshLight, 0.45),
    fluidLight: mixColor(cavity, fetusLight, 0.6),
    water: spec.membrane[0],
    waterLight: spec.membrane[1],
    sac: spec.sac,
    shadow: mixColor(cavityDeep, fleshDark, 0.5),
    fetus,
    fetusLight,
    egg: spec.egg[0],
    eggShade: spec.egg[1],
    signal: spec.signal || BASE_PALETTE.signal,
    blood: spec.blood,
    lining: fleshLight,
    ovaryHot: spec.blood,
    ovaryGlow: spec.glow,
    ...(spec.ink ? { ink: spec.ink } : {}),
    ...(spec.brush ? { brush: true } : {}),
  };
}

function luminance(hex) {
  const [r, g, b] = hexToRgb(hex);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
}

// 保留原色的项目：警示黄要一眼看得到，不跟着主题变单色
const RAMP_FIXED_KEYS = new Set(['signal']);
// 代表色彩度低于这个值（近乎黑白的主题）就改用灰阶
const RAMP_GRAY_CHROMA = 40;

/**
 * 单色调配色：每个颜色依亮度对应到主题代表色的一条明暗色阶（最暗 → 代表色中间调 → 最浅的淡色），
 * 亮暗关系不变，所以胎儿、宫壁、羊水泡、卵壳仍分得开，整张图变成同一个色系（像 Game Boy）
 */
function rampPalette(hue) {
  const base = chromaOf(hue) < RAMP_GRAY_CHROMA ? '#8c8c8c' : hue;
  const dark = toBrightness(base, 34);
  const mid = toBrightness(base, 176);
  const light = mixColor(toBrightness(base, 255), '#ffffff', 0.72);
  const palette = {};
  for (const [key, color] of Object.entries(BASE_PALETTE)) {
    if (RAMP_FIXED_KEYS.has(key)) {
      palette[key] = color;
      continue;
    }
    const t = Math.max(0, Math.min(1, (luminance(color) - 0.06) / 0.86));
    palette[key] = t < 0.5 ? mixColor(dark, mid, t / 0.5) : mixColor(mid, light, (t - 0.5) / 0.5);
  }
  // 单色屏按亮度分层，卵黄不借用保留原色的警示黄。
  palette.organPlacenta = palette.wall;
  palette.organYolk = palette.wallLight;
  palette.organHighlight = palette.waterLight;
  palette.organCore = palette.water;
  palette.bg = toBrightness(base, 46);
  palette.void = toBrightness(base, 26);
  palette.tick = toBrightness(base, 120);
  return palette;
}

/**
 * @param theme { name, screen, text, border }：主题名与当下的 --bsbt-lcd-bg、--bsbt-lcd-text、--bsbt-border-color。
 *        有专属配色的主题用 THEME_WOMB_PALETTES；仿真、废土这类单色萤幕整张换成代表色的单色调；
 *        iPhone 维持肉色的写实配色（只往代表色轻微偏）。给不出颜色时退回原本的深紫肉色配色
 */
export function getUterusPalette(theme = {}) {
  if (theme?.realistic === true) {
    const themed = getUterusPalette({ ...theme, realistic: false });
    return {
      ...BASE_PALETTE,
      bg: themed.bg,
      void: themed.void,
      tick: themed.tick,
      frame: themed.frame || BASE_PALETTE.frame,
    };
  }
  if (THEME_WOMB_PALETTES[theme.name]) return themedPalette(THEME_WOMB_PALETTES[theme.name]);
  const hue = pickThemeHue(theme);
  if (hue && theme.name && theme.name !== 'iphone') return rampPalette(hue);
  const palette = {};
  for (const [key, color] of Object.entries(BASE_PALETTE)) {
    const amount = !hue || FIXED_KEYS.has(key) ? 0 : FETUS_KEYS.has(key) ? FETUS_TINT : FLESH_TINT;
    palette[key] = amount ? mixColor(color, hue, amount) : color;
  }
  palette.tick = BASE_PALETTE.wallDark;
  if (hue) {
    palette.bg = toBrightness(hue, 46);
    palette.void = toBrightness(hue, 26);
    palette.tick = toBrightness(hue, 120);
  }
  return palette;
}

// ---- 水墨笔触：整张画完后再处理一次 ----
// 飞白：浓墨像素贴着浅色的地方，按固定规律掉成纸色，像干笔擦过；
// 晕染：紧贴浓墨的浅色像素往墨色渗一点。规律只看座标，每帧相同，不会闪
function inkBrush(ctx, P) {
  const { width, height } = ctx.canvas;
  const image = ctx.getImageData(0, 0, width, height);
  const d = image.data;
  const lum = (i) => (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) / 255;
  const dark = new Uint8Array(width * height);
  for (let p = 0; p < width * height; p += 1) dark[p] = lum(p * 4) < 0.4 ? 1 : 0;
  const paper = hexToRgb(P.bg);
  const ink = hexToRgb(P.ink || '#1f2522');
  const noise = (x, y) => {
    const v = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
    return v - Math.floor(v);
  };
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const p = y * width + x;
      const i = p * 4;
      const near = (dx, dy) => {
        const nx = x + dx;
        const ny = y + dy;
        return nx >= 0 && ny >= 0 && nx < width && ny < height ? dark[ny * width + nx] : 0;
      };
      const darkNeighbors = near(1, 0) + near(-1, 0) + near(0, 1) + near(0, -1);
      if (dark[p]) {
        // 笔画边缘（有浅色邻居）才会飞白
        if (darkNeighbors < 4 && noise(x, y) < 0.22) {
          d[i] = Math.round(d[i] * 0.3 + paper[0] * 0.7);
          d[i + 1] = Math.round(d[i + 1] * 0.3 + paper[1] * 0.7);
          d[i + 2] = Math.round(d[i + 2] * 0.3 + paper[2] * 0.7);
        }
      } else if (darkNeighbors > 0 && noise(y, x) < 0.5) {
        const t = 0.12 * darkNeighbors;
        d[i] = Math.round(d[i] * (1 - t) + ink[0] * t);
        d[i + 1] = Math.round(d[i + 1] * (1 - t) + ink[1] * t);
        d[i + 2] = Math.round(d[i + 2] * (1 - t) + ink[2] * t);
      }
    }
  }
  ctx.putImageData(image, 0, 0);
}

// ---- 像素小字：数字、+、! 用 3×5 点阵，不用 fillText（会被抗锯齿糊掉） ----
const GLYPHS = Object.freeze({
  0: ['111', '101', '101', '101', '111'], 1: ['010', '110', '010', '010', '111'], 2: ['111', '001', '111', '100', '111'],
  3: ['111', '001', '111', '001', '111'], 4: ['101', '101', '111', '001', '001'], 5: ['111', '100', '111', '001', '111'],
  6: ['111', '100', '111', '101', '111'], 7: ['111', '001', '010', '010', '010'], 8: ['111', '101', '111', '101', '111'],
  9: ['111', '101', '111', '001', '111'], '+': ['000', '010', '111', '010', '000'], '!': ['010', '010', '010', '000', '010'],
});

// ---- 性别像素图标（8×8），给胎儿卡用 ----
const GENDER_ICONS = Object.freeze({
  男: ['....####', '......##', '.....#.#', '.###.#..', '#...#...', '#...#...', '#...#...', '.###....'],
  女: ['..###...', '.#...#..', '.#...#..', '.#...#..', '..###...', '...#....', '.#####..', '...#....'],
  双: ['.#...#..', '.##.##..', '..###...', '.#...#..', '.#...#..', '..###...', '...#....', '.#####..'],
  无: ['..###...', '.#..##..', '.#.#.#..', '.##..#..', '..###...', '........', '........', '........'],
  // 胚前期（自身孕龄 5 周内）或感温性别尚未决定：问号
  未分化: ['..###...', '.#...#..', '.....#..', '....#...', '...#....', '...#....', '........', '...#....'],
  未定: ['..###...', '.#...#..', '.....#..', '....#...', '...#....', '...#....', '........', '...#....'],
});

export function drawGenderIcon(canvas, gender, color = '#ffd0a4') {
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const rows = GENDER_ICONS[String(gender || '').trim()] || GENDER_ICONS.无;
  ctx.fillStyle = color;
  rows.forEach((row, y) => [...row].forEach((c, x) => { if (c === '#') ctx.fillRect(x, y, 1, 1); }));
}

/** 画笔：所有座标取整，只用填色矩形 */
function makePen(ctx, P) {
  const px = (x, y, w = 1, h = 1, color = P.wall) => {
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  };
  const ellipse = (cx, cy, rx, ry, color) => {
    ctx.fillStyle = color;
    for (let y = Math.ceil(cy - ry); y <= Math.floor(cy + ry); y += 1) {
      const q = 1 - ((y - cy) / ry) ** 2;
      if (q < 0) continue;
      const hw = Math.floor(rx * Math.sqrt(q));
      ctx.fillRect(Math.round(cx - hw), y, hw * 2 + 1, 1);
    }
  };
  const line = (x0, y0, x1, y1, color) => {
    x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
    const dx = Math.abs(x1 - x0);
    const sx = x0 < x1 ? 1 : -1;
    const dy = -Math.abs(y1 - y0);
    const sy = y0 < y1 ? 1 : -1;
    let e = dx + dy;
    for (let guard = 0; guard < 400; guard += 1) {
      px(x0, y0, 1, 1, color);
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * e;
      if (e2 >= dy) { e += dy; x0 += sx; }
      if (e2 <= dx) { e += dx; y0 += sy; }
    }
  };
  const ring = (cx, cy, rx, ry, color, skip = null) => {
    for (let a = 0; a < 360; a += 3) {
      if (skip && a > skip[0] && a < skip[1]) continue;
      const r = (a * Math.PI) / 180;
      px(cx + Math.cos(r) * rx, cy + Math.sin(r) * ry, 1, 1, color);
    }
  };
  const glyphs = (text, x, y, color) => {
    [...String(text)].forEach((ch, i) => {
      const rows = GLYPHS[ch];
      if (!rows) return;
      rows.forEach((row, dy) => [...row].forEach((c, dx) => { if (c === '1') px(x + i * 4 + dx, y + dy, 1, 1, color); }));
    });
  };
  return { px, ellipse, line, ring, glyphs };
}

// ---- 胎儿、卵与不定型都由 fetus_sprite.js 栅格化成色调代号，这里只负责上色与快取 ----

/** 色调代号 → 主题颜色；没有外框，只靠色调分部件 */
function fetusTones(P) {
  return {
    head: mixColor(P.fetus, P.fetusLight, 0.55),
    body: P.fetus,
    shade: mixColor(P.fetus, P.wallDark, 0.3),
    cord: mixColor(P.fetus, P.fetusLight, 0.35),
    face: P.ink || mixColor(P.fetus, P.cavityDeep, 0.7),
    shell: P.eggShade,
    shellLight: P.egg,
    gap: P.cavity,
    // 整颗卵的壳（碎壳与成形中的壳另用 shell）
    eggShell: P.egg,
    shellShade: mixColor(P.egg, P.eggShade, 0.45),
    yolk: mixColor(P.fetusLight, P.signal, 0.4),
    ghost: mixColor(P.egg, P.eggShade, 0.32),
    speck: P.ink ? mixColor(P.eggShade, P.ink, 0.4) : mixColor(P.egg, P.eggShade, 0.6),
    shine: mixColor(P.egg, '#ffffff', 0.55),
    // 不定型
    blob: mixColor(P.fetus, P.wall, 0.4),
    blobShade: mixColor(mixColor(P.fetus, P.wall, 0.4), P.wallDark, 0.35),
    core: mixColor(P.fetusLight, P.shine, 0.3),
    // 胎转卵生：蛋壳上的结晶格；硬化后贴在蛋上的羊膜（蒙在殼上的膜色与外缘膜线，与羊水囊膜线同色）
    lattice: mixColor(P.eggShade, P.water, 0.3),
    eggFilm: mixColor(P.egg, P.water, 0.3),
    filmShade: mixColor(mixColor(P.egg, P.water, 0.3), P.eggShade, 0.45),
    membrane: mixColor(P.water, P.cavity, 0.2),
    membraneThin: mixColor(P.water, P.cavity, 0.55),
  };
}

const FETUS_CACHE_LIMIT = 160;

/**
 * 供养器官层（1.7.0）：有器官的胎儿擦掉图块里固定的脐带（'cord'），改由器官层画连向器官的活动连线；
 * 擦掉后露出来的腹缘补上暗面，免得看起来缺一块
 */
function stripFixedCord(grid) {
  let stripped = false;
  for (let y = 0; y < grid.height; y += 1) {
    for (let x = 0; x < grid.width; x += 1) {
      if (grid.cells[y][x] === 'cord') {
        grid.cells[y][x] = null;
        stripped = true;
      }
    }
  }
  if (!stripped) return;
  const atCell = (x, y) => (y >= 0 && y < grid.height && x >= 0 && x < grid.width ? grid.cells[y][x] : null);
  const shaded = [];
  for (let y = 0; y < grid.height; y += 1) {
    for (let x = 0; x < grid.width; x += 1) {
      if (grid.cells[y][x] !== 'body') continue;
      if (!atCell(x + 1, y + 1) || (!atCell(x + 1, y) && !atCell(x, y + 1))) shaded.push([x, y]);
    }
  }
  for (const [x, y] of shaded) grid.cells[y][x] = 'shade';
}

/**
 * 图块快取：依大小、方向、镜像、朝向、挤压、贴卵羊膜与空隙色直接栅格化，
 * 回传 { canvas, anchorX, anchorY, bounds }，画的时候不再旋转缩放
 */
function createSpriteCache(P) {
  const fetal = new Map();
  const tones = fetusTones(P);
  return {
    fetus(spec) {
      const gap = spec.gap || tones.gap;
      const key = [spec.type, spec.stage, spec.height, spec.angle, spec.mirror ? 1 : 0, spec.posterior ? 1 : 0, spec.squeeze.toFixed(2), membraneLevel(spec.membrane), spec.nestedHost ? 1 : 0, spec.stripCord ? 1 : 0, gap].join('|');
      if (!fetal.has(key)) {
        if (fetal.size >= FETUS_CACHE_LIMIT) fetal.clear();
        const grid = buildFetusGrid(spec);
        if (spec.stripCord) stripFixedCord(grid);
        const off = document.createElement('canvas');
        off.width = grid.width;
        off.height = grid.height;
        const ctx = off.getContext('2d');
        const filled = (x, y) => Boolean(grid.cells[y]?.[x]);
        const box = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
        const points = [];
        grid.cells.forEach((row, y) => row.forEach((tone, x) => {
          if (tone) {
            ctx.fillStyle = tones[tone];
            ctx.fillRect(x, y, 1, 1);
            points.push([x - grid.anchorX, y - grid.anchorY]);
            box.x0 = Math.min(box.x0, x); box.x1 = Math.max(box.x1, x);
            box.y0 = Math.min(box.y0, y); box.y1 = Math.max(box.y1, y);
          } else if (filled(x - 1, y) || filled(x + 1, y) || filled(x, y - 1) || filled(x, y + 1)) {
            // 一圈与背景同色的空隙：在底色上看不出来，叠到别的胎儿上时切出一道缝，多胎才分得开。
            // 背景是羊膜囊时用羊水色，孕早还没有囊或已破水时用宫腔色
            ctx.fillStyle = gap;
            ctx.fillRect(x, y, 1, 1);
          }
        }));
        // 本体范围（相对于锚点），羊膜囊依它贴合
        const bounds = { x0: box.x0 - grid.anchorX, y0: box.y0 - grid.anchorY, x1: box.x1 - grid.anchorX, y1: box.y1 - grid.anchorY };
        fetal.set(key, { canvas: off, anchorX: grid.anchorX, anchorY: grid.anchorY, bounds, points });
      }
      return fetal.get(key);
    },
  };
}

/** 胎儿本体的像素高度：layout 的 size 以 32 格图块为基准 */
function fetusHeightFor(size) {
  return Math.max(6, Math.round((32 * size) / 10 * 0.66));
}

// ---- 亲和特效：只在胎儿详细点缩图时，在缩图里的胎儿头上冒出像素表情 ----
const EMOTE_ICONS = Object.freeze({
  heart: ['.##.##.', '#######', '#######', '.#####.', '..###..', '...#...'],
  sparkle: ['..#..', '..#..', '#####', '..#..', '..#..'],
  drop: ['..#..', '.###.', '#####', '#####', '.###.'],
  anger: ['.#.#.', '##.##', '.....', '##.##', '.#.#.'],
  dot: ['##', '##'],
});

const EMOTE_COLORS = Object.freeze({ heart: '#ff6f9c', sparkle: '#ffe27d', drop: '#7fc4ff', anger: '#e8323c', dot: '#ffffff' });

function stamp(ctx, name, x, y) {
  const rows = EMOTE_ICONS[name];
  ctx.fillStyle = EMOTE_COLORS[name];
  const ox = Math.round(x - rows[0].length / 2);
  const oy = Math.round(y - rows.length / 2);
  rows.forEach((row, dy) => [...row].forEach((c, dx) => { if (c === '#') ctx.fillRect(ox + dx, oy + dy, 1, 1); }));
}

/**
 * 画一格亲和特效。(x, y) 是胎儿头顶，t 是 0～1 的播放进度。
 * 依恋：三颗爱心往上飘；亲近：一颗爱心加闪光；平淡：「…」依序出现；疏离：汗滴滑下；排斥：怒筋闪动
 */
export function drawAffinityEmote(ctx, band, x, y, t) {
  const rise = Math.round(t * 6);
  if (band === 2) {
    [[-6, 0], [0, 0.18], [6, 0.36]].forEach(([dx, delay]) => {
      const local = t - delay;
      if (local < 0 || local > 0.8) return;
      stamp(ctx, 'heart', x + dx, y - 3 - Math.round(local * 10));
    });
  } else if (band === 1) {
    stamp(ctx, 'heart', x, y - 3 - rise);
    if (Math.floor(t * 8) % 2 === 0) stamp(ctx, 'sparkle', x + 6, y - 7 - rise);
  } else if (band === 0) {
    const shown = Math.min(3, Math.floor(t * 4) + 1);
    for (let i = 0; i < shown; i += 1) stamp(ctx, 'dot', x - 4 + i * 4, y - 4);
  } else if (band === -1) {
    stamp(ctx, 'drop', x + 5, y - 5 + Math.round(t * 5));
  } else if (Math.floor(t * 10) % 3 !== 2) {
    stamp(ctx, 'anger', x + 4, y - 4);
  }
}

/** 给胎儿详细画缩图（32×32）；emote 有值时在头顶叠一格亲和特效（排斥会让缩图轻微抖动） */
export function drawFetusThumb(canvas, sprite, angle, theme, emote = null) {
  const P = getUterusPalette(theme);
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = P.cavityDeep;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const shake = emote && emote.band === -2 ? (Math.floor(emote.t * 12) % 2 ? 1 : -1) : 0;
  const cx = Math.round(canvas.width / 2 + shake);
  const cy = Math.round(canvas.height / 2 + (emote ? 3 : 0));
  const spec = { type: sprite.type, stage: sprite.stage, height: 20, angle: quantizeAngle(angle), mirror: Boolean(sprite.mirror), posterior: Boolean(sprite.posterior), squeeze: 1 };
  const { canvas: off, anchorX, anchorY } = createSpriteCache(P).fetus(spec);
  ctx.drawImage(off, cx - anchorX, cy - anchorY);
  if (emote) drawAffinityEmote(ctx, emote.band, canvas.width / 2, 9, emote.t);
}

// 亲和五级：≥25 依恋、5～24 亲近、-4～4 平淡、-24～-5 疏离、≤-25 排斥（-25 是病理性挤进入口的门槛）
export function getAffinityBand(affinity) {
  const value = Number(affinity) || 0;
  if (value >= 25) return 2;
  if (value >= 5) return 1;
  if (value > -5) return 0;
  if (value > -25) return -1;
  return -2;
}

export const AFFINITY_WORDS = Object.freeze({ 2: '依恋', 1: '亲近', 0: '平淡', '-1': '疏离', '-2': '排斥' });

/**
 * 建立一个子宫图绘制器。canvas 只在建立时设定尺寸一次。
 * @returns {{ setLayout, setCervixDetail, setTheme, playCue, setAnimated, destroy, canvas }}
 */
export function createUterusRenderer(canvas, { theme = {}, animated = true } = {}) {
  canvas.width = UTERUS_CANVAS.width;
  canvas.height = UTERUS_CANVAS.height;
  const ctx = canvas.getContext('2d', { alpha: false });
  ctx.imageSmoothingEnabled = false;

  let P = getUterusPalette(theme);
  // 主题色表；种族有子宫叠色时每格从它推出叠了色的那一份（overlayFor）
  let baseP = P;
  let overlayCache = { key: '', palette: null };
  // 借来的画法（1.6.0）：{ ovarySprite(shape, side, heat, color), texture(ctx, points, material, color, strength, light) }，由页面注入
  let art = null;
  let pen = makePen(ctx, P);
  let spriteOf = createSpriteCache(P);
  let layout = null;
  let cue = null;
  // [v1.7.5 HOOK 0] 建立唯讀繪製掛點（無獨立計時循環）
  const gestation = createGestationHooks();
  let detailCtx = null;
  let wantsAnimation = animated;
  let visible = true;
  let timer = 0;
  const reducedMotion = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

  const stretch = { amount: 0, endAt: 0 };
  let lastTick = 0;
  function frame(tick = performance.now()) {
    lastTick = tick;
    if (!layout) return;
    usePalette(overlayFor(layout.appearance?.overlay));
    const { px } = pen;
    px(0, 0, UTERUS_CANVAS.width, UTERUS_CANVAS.height, P.bg);
    // 明显不合的剑顶到宫颈口时，整个子宫被顶高 1 像素（剑本身不跟着动）
    drawGauges();
    const lifted = cervixHit(tick) ? 1 : 0;
    ctx.save();
    ctx.translate(0, -lifted);
    drawUterus(tick);
    drawSpermStore();
    ctx.save();
    cavityPath();
    ctx.clip();
    drawFluid();
    drawEmptyStage();
    drawFetuses(tick);
    ctx.restore();
    drawFrontWall();
    // [v1.7.5 HOOK 4] 宮頸黏液栓（cervicalSeal）與持續性孕液外流（羊水／子宮乳／共生介質）
    if (gestation.hasView(layout)) {
      gestation.afterFrontWall({ ctx, pen, P, layout, tick: wantsMotion() ? tick : 0, mixColor });
    }
    drawMenstrualFlow(tick);
    drawSemenLeak(tick);
    drawObstruction(tick);
    ctx.restore();
    drawCue(tick);
    if (!cue && layout.lock) drawLock();
    // 处女膜（1.6.0）：插入与破处的演出自己画，其余时候照状态（完整或殘痕）
    if (layout.hymen && !(cue && INSERT_CUES.has(cue.type))) drawHymen(layout.hymen);
    // 刻度与超出显示数
    for (let i = 0; i < 8; i += 1) {
      // (左边那排刻度拿掉了：位置让给精液容量的量尺)
      px(88, 35 + i * 8, i % 2 ? 2 : 4, 1, P.tick);
    }
    if (layout.hiddenCount > 0) pen.glyphs(`+${layout.hiddenCount}`, 80 - String(layout.hiddenCount).length * 4, 112, P.signal);
    if (P.brush) inkBrush(ctx, P);
    // 与子宫图共用时钟、暂停策略和主题，关闭时无需另跑动画。
    if (detailCtx) drawCervixDetail(detailCtx, layout, P, wantsMotion() ? tick : 0);
  }

  /** 换这一格用的色表（叠色只改肉的颜色，背景、刻度、信号色照主题） */
  function usePalette(next) {
    if (next === P) return;
    P = next;
    pen = makePen(ctx, P);
  }

  /**
   * 子宫叠色（1.6.0）：非血肉的种族（宝石人、核焰族…）把肉色往种族的主题色混约三成，水墨这类有笔触的主题不叠
   */
  function overlayFor(color) {
    if (!color || !/^#[0-9a-f]{6}$/i.test(color) || baseP.brush) return baseP;
    if (overlayCache.key === color && overlayCache.base === baseP) return overlayCache.palette;
    const palette = { ...baseP };
    for (const key of ['wall', 'wallDark', 'wallLight', 'wallTense', 'lining', 'cavity', 'cavityDeep', 'frame']) {
      if (palette[key]) palette[key] = mixColor(palette[key], color, 0.3);
    }
    overlayCache = { key: color, base: baseP, palette };
    return palette;
  }

  /**
   * 锁住（1.6.0）：射精后剑还卡在里面。剑停在最深处；有球结时入口卡一颗黑影球（剑宽再胖 2 格），
   * 没有球结时入口两侧各一道收紧的亮边。
   */
  function drawLock() {
    const { womb, tract } = layout;
    const headY = shaft(reachOf());
    const fit = layout.penetrationFit;
    const half = ((fit?.swordWidth ?? 9) - 1) >> 1;
    const mouth = Math.min(UTERUS_CANVAS.height, tract.canalBottom) - 4;
    const silhouette = mixColor(P.cavityDeep, '#0b0710', 0.65);
    if (layout.lock.knot) {
      const rx = half + 2;
      pen.ellipse(womb.cx, mouth, rx + 1, 3, P.shine);
      pen.ellipse(womb.cx, mouth, rx, 2, silhouette);
    } else {
      pen.px(womb.cx - half - 2, mouth - 1, 2, 3, P.shine);
      pen.px(womb.cx + half + 1, mouth - 1, 2, 3, P.shine);
    }
    return headY;
  }

  /** 处女膜那一列：阴道口往里 6 格（剑头顶在入口时就在它下面） */
  function hymenRow() {
    return Math.min(UTERUS_CANVAS.height - 1, layout.tract.canalBottom) - 6;
  }

  /**
   * 处女膜（1.6.0）：intact 横过产道的一层薄膜、中间一格小孔；tense 被剑头顶着往里鼓、绷亮；torn 两侧各剩一点殘痕。
   */
  function drawHymen(state) {
    const { womb, tract } = layout;
    const row = hymenRow();
    const left = womb.cx - 3;
    const width = 6 + (tract.canalLoose || 0);
    const membrane = mixColor(P.wallLight, P.shine, 0.3);
    if (state === 'intact') {
      pen.px(left, row, width, 1, membrane);
      pen.px(womb.cx, row, 1, 1, P.cavityDeep);
    } else if (state === 'tense') {
      pen.px(left, row, 1, 1, membrane);
      pen.px(left + width - 1, row, 1, 1, membrane);
      pen.px(left + 1, row - 1, width - 2, 1, P.shine);
    } else if (state === 'torn') {
      pen.px(left, row, 1, 1, P.wallLight);
      pen.px(left + width - 1, row, 1, 1, P.wallLight);
    }
  }

  /** 破处的血：从膜那一列往阴道口外滴两三滴 */
  function drawHymenBlood(elapsed) {
    const { womb, tract } = layout;
    const row = hymenRow();
    const end = Math.min(119, tract.canalBottom + 6);
    for (let i = 0; i < 3; i += 1) {
      const age = elapsed - i * 260;
      if (age < 0 || age > 1200) continue;
      const y = Math.round(row + 1 + (end - row - 1) * Math.min(1, age / 1000));
      pen.px(womb.cx - 2 + i * 2, y, 1, 2, P.blood);
    }
  }

  /**
   * 两支量尺（与孕体特写的体型量尺同款：一条直线、上下两端各一道横杠、中间留空放数字，数字由页面叠上去）：
   * 子宫左侧那支标子宫的高度（数字是精液容量），产道左侧那支标鞘的长度（数字是鞘的级数）。
   * 画在子宫之前，子宫大到碰到量尺时由子宫盖过去。
   */
  function drawGauges() {
    const { womb, tract } = layout;
    const columns = getUterusGaugeColumns(layout);
    const ruler = (x, top, bottom, gap) => {
      const middle = Math.round((top + bottom) / 2);
      for (let y = top; y <= bottom; y += 1) {
        const cap = y === top || y === bottom;
        if (!cap && Math.abs(y - middle) <= gap) continue;
        pen.px(cap ? x - 2 : x, y, cap ? 5 : 1, 1, P.tick);
      }
    };
    ruler(columns.womb, Math.round(womb.top) + 2, Math.round(womb.bottom) - 2, 5);
    ruler(columns.sheath, tract.canalTop, tract.canalTop + (tract.canalLength ?? 22) - 1, 4);
  }

  function liningTone() {
    const { emptyStage, pressureLevel } = layout;
    if (!emptyStage) return pressureLevel >= 2 ? P.wallTense : P.wallLight;
    if (emptyStage === '乏情期') return mixColor(mixColor(P.wall, P.wallDark, 0.4), DORMANT_TINT, 0.45);
    return { 月经期: P.blood, 卵泡期: P.wallLight, 排卵期: P.shine, 黄体期: P.lining, 产后恢复: P.blood, 假孕期: P.lining }[emptyStage] || P.wallLight;
  }

  function wallTone() {
    const tone = layout.pressureLevel >= 2 ? P.wallTense : layout.pressureLevel >= 1 ? P.wallLight : P.wall;
    return layout.emptyStage === '乏情期' ? mixColor(tone, DORMANT_TINT, 0.35) : tone;
  }

  function paintWomb(pad, shift, color) {
    const { womb } = layout;
    for (let y = Math.ceil(womb.cy + shift - womb.ry - pad); y <= Math.floor(womb.cy + shift + womb.ry + pad); y += 1) {
      const r = wombRadius(womb, y, pad, shift);
      if (r) pen.px(womb.cx - r, y, r * 2 + 1, 1, color);
    }
  }

  function outlineWomb(pad, shift, color) {
    const { womb } = layout;
    for (let y = Math.ceil(womb.cy + shift - womb.ry - pad); y <= Math.floor(womb.cy + shift + womb.ry + pad); y += 1) {
      const r = wombRadius(womb, y, pad, shift);
      if (r) { pen.px(womb.cx - r, y, 1, 1, color); pen.px(womb.cx + r, y, 1, 1, color); }
    }
  }

  function traceWomb(pad, shift) {
    const { womb } = layout;
    const top = Math.ceil(womb.cy + shift - womb.ry - pad);
    const bottom = Math.floor(womb.cy + shift + womb.ry + pad);
    ctx.moveTo(womb.cx, top);
    for (let y = top; y <= bottom; y += 1) ctx.lineTo(womb.cx - wombRadius(womb, y, pad, shift), y);
    for (let y = bottom; y >= top; y -= 1) ctx.lineTo(womb.cx + wombRadius(womb, y, pad, shift), y);
    ctx.closePath();
  }

  function cavityPath() {
    const { womb, tract, wallInset } = layout;
    ctx.beginPath();
    traceWomb(-wallInset, 4);
    ctx.rect(womb.cx - 3, womb.bottom - 6, 6 + (tract.canalLoose || 0), tract.canalBottom - womb.bottom + 6);
  }

  /**
   * 子宫乏力：宫壁外缘的斜向细纹，级数越高越密（每级每侧两道，最多 12 道）。
   * 用图样而不是换色：宫壁颜色留给宫压，单色主题也看得出来
   */
  function drawAtonyStriae() {
    const level = Math.min(6, Math.max(0, Math.floor(Number(layout.atony) || 0)));
    if (level <= 0) return;
    const { px } = pen;
    const { womb } = layout;
    const count = level * 2;
    for (let i = 0; i < count; i += 1) {
      const y = Math.round(womb.cy - womb.ry * 0.6 + ((i + 0.5) * womb.ry * 1.2) / count);
      const edge = wombRadius(womb, y);
      if (!edge) continue;
      for (const side of [-1, 1]) {
        for (let d = 0; d < 3; d += 1) px(womb.cx + side * (edge - 1 - d), y + d - 1, 1, 1, P.wallDark);
      }
    }
  }

  /** 延产期：宫颈横一道膜色的封口，三颗结晶钉住；引产或延产期满就不画，看得出封印解开 */
  function drawExtensionSeal() {
    if (!layout.extensionSeal) return;
    const { px } = pen;
    const { womb, tract } = layout;
    const cx = womb.cx;
    const y = tract.neckTop + Math.max(1, Math.floor(tract.neckLength / 2));
    px(cx - 9, y - 1, 18, 3, P.water);
    px(cx - 8, y, 16, 1, P.waterLight);
    for (const x of [cx - 6, cx, cx + 6]) {
      px(x - 1, y - 2, 3, 1, P.waterLight);
      px(x, y - 3, 1, 1, P.waterLight);
      px(x - 1, y + 2, 3, 1, P.water);
      px(x, y + 3, 1, 1, P.water);
    }
  }

  function drawUterus(tick) {
    const { px, line, ellipse } = pen;
    const { womb, tract, wallInset, libidoHeat, pressureLevel } = layout;
    const { cx, cy, rx, ry, top } = womb;
    // 输卵管与卵巢：卵巢随性欲变红，接近上限时中心发黄光。
    // 乏情期卵巢休止：小一圈、内芯不发光，性欲再高也只微微泛红
    const tubeY = top + Math.round(ry * 0.48);
    const dormant = layout.emptyStage === '乏情期';
    const heat = dormant ? libidoHeat * 0.3 : libidoHeat;
    const ovaryOuter = mixColor(dormant ? mixColor(P.wallDark, DORMANT_TINT, 0.4) : P.wallDark, P.ovaryHot, heat);
    const ovaryInner = dormant ? mixColor(P.wallDark, P.wall, 0.5) : mixColor(P.wallLight, P.ovaryGlow, heat);
    // 种族的卵巢造型（1.6.0）：照预览的画法贴上去；橢圓（compact）又没有种族底色时照原本的画法；none（孕夫）不画卵巢
    const shape = layout.appearance?.ovary || 'compact';
    for (const side of [-1, 1]) {
      const start = cx + side * wombRadius(womb, tubeY);
      const end = cx + side * Math.min(42, rx + 10);
      line(start, tubeY, end, tubeY - 5, P.wallDark);
      line(start, tubeY - 1, end, tubeY - 6, P.wallLight);
      if (shape === 'none') continue;
      const ovaryShape = activeSides().includes(side) ? shape : 'vestige';
      if ((ovaryShape !== 'compact' || layout.appearance?.ovaryColor) && art?.ovarySprite) {
        const sprite = art.ovarySprite(ovaryShape, side, heat, layout.appearance?.ovaryColor || null);
        if (sprite) { ctx.drawImage(sprite, end - 16, tubeY - 6 - 16); continue; }
      }
      if (ovaryShape === 'vestige') {
        ellipse(end, tubeY - 6, 2, 3, ovaryInner);
        continue;
      }
      ellipse(end, tubeY - 6, dormant ? 3 : 4, dormant ? 4 : 5, ovaryOuter);
      ellipse(end - side, tubeY - 7, dormant ? 1 : 2, dormant ? 2 : 3, ovaryInner);
      if (!dormant) px(end - side, tubeY - 8, 1, 1, P.shine);
    }
    // 子宫颈（孕晚期变短）与产道
    px(cx - 8, tract.neckTop, 16, tract.neckLength + 1, P.wallDark);
    px(cx - 7, tract.neckTop, 14, tract.neckLength, P.wall);
    // 产道：长度照鞘（tract.canalLength），经产松宽的宽 1 像素；被大的剑撑开时（flare）往两侧各让出几像素、壁色转淡
    const canal = canalShape(tick);
    px(cx - 4 - canal.flare, tract.canalTop, 8 + canal.loose + 2 * canal.flare, canal.length, canal.flare ? P.wall : P.wallDark);
    px(cx - 3 - canal.flare, tract.canalTop, 6 + canal.loose + 2 * canal.flare, canal.length - 1, P.cavityDeep);
    px(cx - 6 - canal.flare, tract.canalTop + 4, 2, Math.max(1, canal.length - 9), P.wallLight);
    px(cx + 4 + canal.loose + canal.flare, tract.canalTop + 4, 2, Math.max(1, canal.length - 9), P.wallLight);
    // 种族的产道纹理（1.6.0）：内壁两条与管腔照预览的画法铺纹理；皱襞（人类预设）照原本的素色
    const material = layout.appearance?.canalMaterial;
    if (material && material !== 'folds' && art?.texture) {
      const top = tract.canalTop;
      const bottom = top + canal.length - 1;
      const rect = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
      art.texture(ctx, rect(cx - 6 - canal.flare, top + 4, 2, Math.max(1, canal.length - 9)), material, P.wallLight, 1, layout.appearance.light || null, heat);
      art.texture(ctx, rect(cx + 4 + canal.loose + canal.flare, top + 4, 2, Math.max(1, canal.length - 9)), material, P.wallLight, 1, layout.appearance.light || null, heat);
      art.texture(ctx, rect(cx - 3 - canal.flare, top, 6 + canal.loose + 2 * canal.flare, Math.max(1, bottom - top)), material, P.cavityDeep, 0.43, layout.appearance.light || null, heat);
    }
    // 子宫壁与宫腔
    paintWomb(3, 0, P.frame);
    paintWomb(1, 0, P.wallDark);
    paintWomb(0, 0, wallTone());
    paintWomb(-3, 1, liningTone());
    paintWomb(-wallInset + 2, 2, P.cavity);
    paintWomb(-wallInset, 4, P.cavityDeep);
    for (let y = top + wallInset + 1; y < cy + ry - wallInset; y += 3) {
      for (let x = cx - rx + wallInset; x < cx + rx - wallInset; x += 3) {
        if (Math.abs(x - cx) < wombRadius(womb, y, -wallInset, 4) - 2 && (x * 13 + y * 7) % 5 === 0) px(x, y, 1, 1, P.cavity);
      }
    }
    outlineWomb(-3, 1, layout.emptyStage ? liningTone() : (pressureLevel >= 2 ? P.wallLight : P.shine));
    // 内层宫腔会盖掉宫壁带，细纹要等轮廓画完才画
    drawAtonyStriae();
    drawExtensionSeal();
    // 孕晚期胎儿把子宫壁顶出 1～2 像素
    if (layout.lateBulge) {
      for (const fetus of layout.fetuses) {
        if (fetus.descent >= 1) continue;
        for (let dy = -5; dy <= 5; dy += 1) {
          const y = Math.round(fetus.y + dy);
          const edge = wombRadius(womb, y);
          if (!edge) continue;
          for (const side of [-1, 1]) {
            const reach = side * (fetus.x - cx) + fetus.size * fetus.squeeze * 0.9;
            if (reach < edge - 3) continue;
            const bump = Math.max(1, 2 - Math.floor(Math.abs(dy) / 4));
            for (let d = 1; d <= bump; d += 1) px(cx + side * (edge + d), y, 1, 1, d === bump ? P.wallDark : P.wall);
            px(cx + side * (edge - 1), y, 1, 1, P.wallLight);
          }
        }
        if (Math.abs(fetus.x - cx) < rx * 0.35 && fetus.y - fetus.size < top + 18) {
          const x = Math.max(cx - rx + 5, Math.min(cx + rx - 5, Math.round(fetus.x)));
          const offset = (x - cx) / (rx + 2);
          const localTop = Math.round(cy - (ry + 2) * Math.sqrt(Math.max(0, 1 - offset * offset)));
          px(x - 1, localTop, 3, 1, P.wallDark);
          px(x - 2, localTop + 1, 5, 1, P.wall);
          px(x - 3, localTop + 2, 7, 1, P.wallLight);
        }
      }
    }
    // 宫压颤动：只有侧壁每 1.5 秒抖一下
    if (pressureLevel >= 3 && wantsMotion()) {
      const phase = tick % 1500;
      if (phase < 320) {
        const shift = phase < 160 ? 1 : -1;
        for (let y = cy - 7; y <= cy + 7; y += 2) {
          const edge = wombRadius(womb, y, 1);
          px(cx - edge - 1 + shift, y, 1, 2, P.wallTense);
          px(cx + edge + 1 + shift, y, 1, 2, P.wallTense);
        }
      }
    }
  }

  // 正面图的右边是角色左侧。两囊共用一份库存和一组动画时钟。
  function activeSides() {
    const side = layout.appearance?.ovarySide;
    return side === 'left' ? [1] : side === 'right' ? [-1] : [-1, 1];
  }

  // F 外框、W 囊壁、L 亮面、c 可填的囊腔
  const SAC_MASK = [
    '..FFFFF..',
    '.FWLLLWF.',
    'FWcccccWF',
    'FWcccccWF',
    'FWcccccWF',
    'FWcccccWF',
    '.FWcccWF.',
    '..FWWWF..',
    '...FFF...',
  ];
  // 孕晚期子宫撑满画框、卵巢造型又大时换小一号的；连小的都放不下就不画（已封住，追踪页照样看得到囊里有什么）
  const SAC_MASK_SMALL = [
    '.FFF.',
    'FWLWF',
    'FcccF',
    'FcccF',
    '.FWF.',
    '..F..',
  ];
  let sacCache = { layout: null, palette: null, art: null, place: null };

  /** 输卵管：子宫端（start）到卵巢端（end），与 drawUterus 同一条线 */
  function storeTube(side) {
    const { womb } = layout;
    const { cx, rx, ry, top } = womb;
    const tubeY = top + Math.round(ry * 0.48);
    const start = cx + side * wombRadius(womb, tubeY);
    const end = cx + side * Math.min(42, rx + 10);
    const at = (t) => ({ x: Math.round(start + (end - start) * t), y: Math.round(tubeY - 5 * t) });
    return { start: { x: start, y: tubeY }, end: { x: end, y: tubeY - 5 }, at };
  }

  /** 从 a 走到 b 的像素（不含 b） */
  function stepLine(a, b) {
    const steps = Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y));
    const out = [];
    for (let i = 0; i < steps; i += 1) out.push({ x: Math.round(a.x + (b.x - a.x) * i / steps), y: Math.round(a.y + (b.y - a.y) * i / steps) });
    return out;
  }

  /**
   * 囊放在哪：锚点（输卵管上的接点）正上方留 3 格导管，照画好的像素找一块空地，
   * 囊与外围一格都不碰子宫、卵巢、量尺；导管一路只走空地，碰到输卵管就停（不压到卵巢造型）。
   * 锚点先试从卵巢端算起约六成处，走不通再沿输卵管换位置。同一张图只找一次。
   */
  function spermStoreGeometry() {
    const sides = activeSides();
    // 在左侧坐标系搜寻，候选位置必须在所有实际显示的侧边都可用。
    const tube = storeTube(-1);
    const mirrorX = (x, side) => side < 0 ? x : 2 * layout.womb.cx - x;
    if (sacCache.layout === layout && sacCache.palette === P && sacCache.art === art) {
      return sacCache.place;
    }
    let background = () => true;
    try {
      const pixels = ctx.getImageData(0, 0, UTERUS_CANVAS.width, UTERUS_CANVAS.height).data;
      const bg = [pixels[0], pixels[1], pixels[2]];
      background = (x, y) => {
        if (x < 0 || y < 0 || x >= UTERUS_CANVAS.width || y >= UTERUS_CANVAS.height) return false;
        const i = (y * UTERUS_CANVAS.width + x) * 4;
        return Math.abs(pixels[i] - bg[0]) + Math.abs(pixels[i + 1] - bg[1]) + Math.abs(pixels[i + 2] - bg[2]) < 6;
      };
    } catch { /* 读不到像素（离屏测试）就照目标位置画 */ }
    const isFree = (x, y) => x < layout.womb.cx && sides.every(side => background(mirrorX(x, side), y));
    const sacFits = (mask, left, topY) => {
      for (let dy = -1; dy <= mask.length; dy += 1) {
        for (let dx = -1; dx <= mask[0].length; dx += 1) {
          const near = [-1, 0, 1].some((oy) => [-1, 0, 1].some((ox) => (mask[dy + oy]?.[dx + ox] ?? '.') !== '.'));
          if (near && !isFree(left + dx, topY + dy)) return false;
        }
      }
      return true;
    };
    // 导管：从囊底往锚点走，只铺空地；碰到的第一个非空像素必须是锚点本身（离一格内），不能是卵巢或量尺
    const ductTo = (exit, anchor) => {
      const duct = [];
      for (const cell of stepLine(exit, anchor)) {
        if (!isFree(cell.x, cell.y)) return Math.abs(cell.x - anchor.x) <= 1 && Math.abs(cell.y - anchor.y) <= 1 ? duct : null;
        duct.push(cell);
      }
      return duct;
    };
    // 锚点：先试输卵管上（从卵巢端算起约六成处最好）；孕晚期子宫撑到画框边、输卵管被大卵巢盖住时，
    // 改接左侧宫角（子宫肩上缘，输卵管本来就从这里接进子宫）
    const { womb } = layout;
    const anchors = [0.4, 0.5, 0.3, 0.6, 0.2, 0.7, 0.15].map((t) => ({ point: tube.at(t), penalty: Math.abs(t - 0.4) * 20 }));
    for (let y = tube.start.y - 1; y >= Math.ceil(womb.top) + 1; y -= 1) {
      const edge = wombRadius(womb, y, 3);
      if (edge) anchors.push({ point: { x: Math.round(womb.cx - edge), y }, penalty: 30 + (tube.start.y - y) });
    }
    // 越靠近锚点正上方越好；锚点偏离六成处、离得越远越扣分。孕晚期子宫撑满、卵巢造型又大时往外找，导管跟着拉长
    const options = [];
    for (const { point, penalty } of anchors) {
      for (let dy = -26; dy <= 4; dy += 1) {
        for (let dx = -18; dx <= 18; dx += 1) options.push({ anchor: point, dx, dy, score: Math.hypot(dx * 1.4, dy) + penalty });
      }
    }
    options.sort((p, q) => p.score - q.score);
    let found = null;
    for (const mask of [SAC_MASK, SAC_MASK_SMALL]) {
      const bottomX = Math.floor(mask[0].length / 2);
      for (const { anchor, dx, dy } of options) {
        const left = anchor.x - bottomX + dx;
        const topY = anchor.y - mask.length - 3 + dy;
        if (!sacFits(mask, left, topY)) continue;
        const exit = { x: left + bottomX, y: topY + mask.length };
        const duct = ductTo(exit, anchor);
        if (duct) {
          found = { mask, place: { left, topY }, exit, anchor, duct, center: { x: left + bottomX, y: topY + Math.floor(mask.length / 2) } };
          break;
        }
      }
      if (found) break;
    }
    const place = !found ? [] : sides.map(side => {
      const project = ({ x, y }) => ({ x: mirrorX(x, side), y });
      return {
        side, tube: storeTube(side), mask: found.mask,
        place: { left: project(found.center).x - Math.floor(found.mask[0].length / 2), topY: found.place.topY },
        exit: project(found.exit), center: project(found.center), anchor: project(found.anchor),
        duct: found.duct.map(project),
      };
    });
    sacCache = { layout, palette: P, art, place };
    return place;
  }

  function storeLayerColors() {
    // 每位精方一层：亮、偏肉色、偏暗，照主题色表调，换主题也分得出来
    return [P.fluidLight, mixColor(P.fluidLight, P.wallLight, 0.65), mixColor(P.fluidLight, P.cavity, 0.5)];
  }

  function drawSpermStore() {
    const store = layout.spermStore;
    if (!store) return;
    for (const geometry of spermStoreGeometry()) drawStoreSac(store, geometry);
  }

  function drawStoreSac(store, { mask, place, duct, side }) {
    const { px } = pen;
    // 导管：从囊底垂下接到输卵管
    for (const cell of duct) px(cell.x, cell.y, 1, 1, P.wallDark);
    const tone = { F: P.wallDark, W: P.wall, L: P.wallLight, c: P.cavityDeep };
    const cavity = [];
    mask.forEach((row, dy) => [...row].forEach((code, dx) => {
      if (code === '.') return;
      px(place.left + dx, place.topY + dy, 1, 1, tone[code]);
      if (code === 'c') cavity.push({ x: place.left + dx, y: place.topY + dy });
    }));
    // 由下往上填：先存的在底，每位精方一层；每一列最上面那格提亮
    cavity.sort((a, b) => b.y - a.y || side * (b.x - a.x));
    const filled = Math.round(cavity.length * store.fill);
    if (filled > 0) {
      const colors = storeLayerColors();
      const bounds = [];
      let acc = 0;
      for (const share of store.layers.length ? store.layers : [1]) { acc += share; bounds.push(acc); }
      const tops = new Map();
      cavity.slice(0, filled).forEach((cell, index) => {
        const level = (index + 0.5) / filled;
        const color = colors[Math.max(0, bounds.findIndex((b) => level <= b + 1e-9)) % colors.length];
        px(cell.x, cell.y, 1, 1, color);
        if (!tops.has(cell.x) || tops.get(cell.x).y > cell.y) tops.set(cell.x, { ...cell, color });
      });
      for (const cell of tops.values()) px(cell.x, cell.y, 1, 1, mixColor(cell.color, P.shine, 0.35));
    }
    // 封着（孕中期起）：导管接输卵管处一颗暗点
    const seal = duct.at(-1);
    if (!store.open && seal) px(seal.x, seal.y, 1, 1, P.frame);
  }

  /** 沿折线走的几颗点：phase 0..1，count 颗错开 */
  function drawStoreStream(points, phase, count, color) {
    const lengths = [];
    let total = 0;
    for (let i = 1; i < points.length; i += 1) {
      const d = Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
      lengths.push(d);
      total += d;
    }
    if (!(total > 0)) return;
    for (let k = 0; k < count; k += 1) {
      const s = phase * (1 + 0.6) - k * (0.6 / count);
      if (s < 0 || s > 1) continue;
      let at = s * total;
      let i = 0;
      while (i < lengths.length - 1 && at > lengths[i]) { at -= lengths[i]; i += 1; }
      const u = lengths[i] > 0 ? Math.min(1, at / lengths[i]) : 0;
      const a = points[i];
      const b = points[i + 1];
      pen.px(a.x + (b.x - a.x) * u, a.y + (b.y - a.y) * u, 1, 1, k % 2 ? P.shine : color);
    }
  }

  /** 收进：产道→宫腔→宫角→输卵管峡部→导管→囊；放出：囊→导管→输卵管往卵巢端（壶腹），不回产道 */
  function drawStoreCue(type, elapsed, limit = CUE_MS) {
    const store = layout.spermStore;
    if (!store || !store.open) return;
    const phase = Math.min(1, elapsed / limit);
    for (const geometry of spermStoreGeometry()) drawStorePath(type, phase, geometry);
  }

  function drawStorePath(type, phase, { exit, center, anchor, tube, side }) {
    const { womb, tract } = layout;
    if (type === 'in') {
      drawStoreStream([{ x: womb.cx, y: tract.neckTop + 2 }, { x: womb.cx + 4 * side, y: womb.cy }, { x: tube.start.x - 2 * side, y: tube.start.y },
        anchor, exit, center], phase, 6, P.fluidLight);
    } else {
      drawStoreStream([center, exit, anchor, { x: tube.end.x - 3 * side, y: tube.end.y + 1 }], phase, 5, P.fluidLight);
    }
  }

  function drawFluid() {
    const { womb, wallInset, fluidHeight } = layout;
    if (!fluidHeight) return;
    const innerRy = womb.ry - wallInset;
    const bottom = womb.cy + 4 + innerRy - 1;
    const level = bottom - fluidHeight + 1;
    const left = womb.cx - womb.rx + wallInset;
    const right = womb.cx + womb.rx - wallInset;
    for (let y = level; y <= bottom; y += 1) {
      for (let x = left; x < right; x += 1) if ((x + y * 2) % 4 < 2) pen.px(x, y, 1, 1, P.fluid);
    }
    for (let x = left; x < right; x += 3) pen.px(x, Math.min(bottom, level + (x % 2)), 2, 1, P.fluidLight);
  }

  function menstrualIntensity() {
    return Math.max(0, Math.sin(Math.PI * (0.08 + 0.92 * layout.emptyProgress)));
  }

  function drawEmptyStage() {
    const { emptyStage, emptyProgress, womb, wallInset } = layout;
    if (!emptyStage) return;
    const cx = womb.cx;
    const cy = womb.cy + 4;
    if (emptyStage === '月经期') {
      const marks = Math.ceil(menstrualIntensity() * 5);
      for (let i = 0; i < marks; i += 1) pen.px(cx - 4 + i * 2, cy + 2 + (i % 3) * 3, 1, 2, P.blood);
    } else if (emptyStage === '黄体期' || emptyStage === '假孕期') {
      const edge = Math.max(1, womb.rx - wallInset - 2);
      for (let y = cy - 5; y <= cy + 6; y += 3) { pen.px(cx - edge, y, 1, 1, P.lining); pen.px(cx + edge, y + 1, 1, 1, P.lining); }
    } else if (emptyStage === '产后恢复') {
      const marks = Math.round(7 * (1 - emptyProgress));
      for (let i = 0; i < marks; i += 1) pen.px(cx - 5 + ((i * 3) % 10), cy - 5 + ((i * 7) % 12), 1, 2, i % 2 ? P.blood : P.wallLight);
    }
  }

  function drawMenstrualFlow(tick) {
    if (layout.emptyStage !== '月经期') return;
    const intensity = menstrualIntensity();
    const drops = intensity < 0.05 ? 0 : Math.ceil(intensity * 4);
    const { womb, tract } = layout;
    const start = womb.bottom + 2;
    const end = Math.min(119, tract.canalBottom + 7);
    for (let i = 0; i < drops; i += 1) {
      const travel = ((wantsMotion() ? tick : 0) / 1600 + i / drops) % 1;
      const y = Math.round(start + (end - start) * travel);
      const x = womb.cx + (i % 3) - 1;
      const out = y >= tract.canalBottom;
      pen.px(x, y, out ? 2 : 1, out ? 2 : 3, P.blood);
      if (out) pen.px(x + 1, y + 1, 1, 1, P.wallLight);
    }
  }

  // 精液到容量时从宫口缓慢渗出，比经血（1.6 秒）与破水演出（2.8 秒）都慢；溢出越多同时渗出越多。
  // 未孕灌满：一轮 4.2 秒、最多 3 滴；怀孕浸满：宫颈有黏液栓，一轮 6 秒、最多 2 滴。只是画面，精液量不减
  const SEMEN_LEAK_MS = 4200;
  const SOAKED_LEAK_MS = 6000;

  function drawSemenLeak(tick) {
    if (!layout.semenFull) return;
    const soaked = layout.semenSoaked;
    const period = soaked ? SOAKED_LEAK_MS : SEMEN_LEAK_MS;
    const drops = 1 + Math.round(layout.semenOverflow * (soaked ? 1 : 2));
    const { womb, tract } = layout;
    const start = womb.bottom + 1;
    // 剑锁住时被球结与剑堵着，只渗到入口内侧，不滴出体外（1.6.0）
    const end = layout.lock ? Math.min(119, tract.canalBottom) - 7 : Math.min(119, tract.canalBottom + 5);
    for (let i = 0; i < drops; i += 1) {
      const travel = ((wantsMotion() ? tick : 0) / period + i / drops) % 1;
      // 先慢后快：黏稠的液体在宫口积一下才往下掉
      const eased = travel * travel;
      const y = Math.round(start + (end - start) * eased);
      const x = womb.cx + (i % 2 === 0 ? 0 : (i % 4 === 1 ? 1 : -1));
      const out = y >= tract.canalBottom;
      // 浸满时滴得更细：只有一像素
      pen.px(x, y, 1, soaked ? 1 : 2, P.fluidLight);
      if (!out && !soaked) pen.px(x, y - 1, 1, 1, P.fluid);
    }
    // 宫口挂着一小滴
    pen.px(womb.cx, tract.canalBottom, 1, 1, P.fluidLight);
  }

  function breathOf(fetus, tick) {
    return wantsMotion() ? Math.floor((tick + fetus.index * 450) / 1200) % 2 : 0;
  }

  function fetusSpec(size, sprite, angle, squeeze = 1, gap = null, membrane = 100, nestedHost = false) {
    return {
      type: sprite.type, stage: sprite.stage, height: fetusHeightFor(size), angle,
      mirror: Boolean(sprite.mirror), posterior: Boolean(sprite.posterior), squeeze: Math.round(squeeze * 20) / 20,
      membrane, nestedHost, stripCord: Boolean(sprite.stripCord),
      ...(gap ? { gap } : {}),
    };
  }

  function drawSprite(x, y, size, sprite, angle, squeeze = 1, gap = null, membrane = 100, nestedHost = false) {
    // 依大小、胎位角、胎背方位与挤压直接栅格化，1:1 贴上，不做旋转缩放；membrane 给贴在卵上的羊膜用
    const { canvas: off, anchorX, anchorY } = spriteOf.fetus(fetusSpec(size, sprite, angle, squeeze, gap, membrane, nestedHost));
    ctx.drawImage(off, Math.round(x) - anchorX, Math.round(y) - anchorY);
  }

  // ---- 羊膜囊（水泡）：实心的羊水色加一条连续膜线，贴合实际画出的胎儿，由后往前与胎儿交替画 ----
  function bubbleColors() {
    // 精液浸满时，膜线沾上一层精液色，看得出囊外被浸着
    const soak = layout.semenSoaked ? 0.45 : 0;
    return {
      fluid: mixColor(P.cavity, P.fluidLight, 0.2),
      thinFluid: mixColor(P.cavity, P.fluidLight, 0.1),
      // 膜线用偏羊水的冷色，才不会被看成胎儿的轮廓
      membrane: mixColor(mixColor(P.water, P.cavity, 0.2), P.fluidLight, soak),
      thinMembrane: mixColor(mixColor(P.water, P.cavity, 0.55), P.fluidLight, soak),
    };
  }

  /** 这个囊的成员实际画出来的范围（含呼吸位移），外扩一点成椭圆 */
  /**
   * 羊膜泡：中心与长短轴比例跟着胎儿图的外框，大小再放到能包住每一个有画的像素。
   * 只按外框放大 1.12 倍时，外框四角落在椭圆外（要约 1.41 倍才包得住），
   * 胎儿蜷成一团时角落是空的看不出来，手脚往斜角伸出去就会戳出羊膜
   */
  function bubbleGeometry(members, breaths) {
    const points = [];
    for (const fetus of members) {
      const y = Math.round(fetus.y + (breaths.get(fetus.embryoId) || 0));
      const x = Math.round(fetus.x);
      const sprite = spriteOf.fetus(fetusSpec(fetus.size, fetus.sprite, fetus.angle, fetus.squeeze, null, 100, fetus.inner.length > 0));
      for (const [dx, dy] of sprite.points) points.push([x + dx, y + dy]);
    }
    if (points.length === 0) return { cx: 0, cy: 0, rx: 0, ry: 0 };
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    for (const [x, y] of points) {
      x0 = Math.min(x0, x); x1 = Math.max(x1, x);
      y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    }
    const cx = (x0 + x1 + 1) / 2;
    const cy = (y0 + y1 + 1) / 2;
    const halfW = (x1 - x0 + 1) / 2;
    const halfH = (y1 - y0 + 1) / 2;
    // 每个像素四个角都要在椭圆内：取离中心最远的那个角，换算成外框的倍数
    let reach = 1;
    for (const [x, y] of points) {
      const nx = Math.max(Math.abs(x - cx), Math.abs(x + 1 - cx)) / halfW;
      const ny = Math.max(Math.abs(y - cy), Math.abs(y + 1 - cy)) / halfH;
      reach = Math.max(reach, Math.hypot(nx, ny));
    }
    const scale = Math.max(1.12, reach);
    return { cx, cy, rx: halfW * scale + 1.5, ry: halfH * scale + 1.5 };
  }

  /**
   * 耐久 ≥ 60 整圈实线；30～60 膜线开始缺口；< 30 底部开口、羊水变淡；≤ 0 已破不画。
   * 回传这个囊的羊水色，给里面胎儿的空隙用。fill=false 只画膜线（破水演出叠在胎儿上用）
   */
  function drawBubble({ cx, cy, rx, ry }, durability, { fill = true, membrane: drawMembrane = true } = {}) {
    if (durability <= 0) return null;
    const C = bubbleColors();
    const thin = durability < 30;
    const fluid = thin ? C.thinFluid : C.fluid;
    const membrane = durability < 60 ? C.thinMembrane : C.membrane;
    const opening = thin ? ((30 - durability) / 30) * 120 : 0;
    const gapRatio = durability >= 60 ? 0 : durability >= 30 ? 0.2 + ((60 - durability) / 30) * 0.3 : 0.5;
    const inside = (x, y) => ((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2 <= 1;
    const xa = Math.floor(cx - rx);
    const xb = Math.ceil(cx + rx);
    const ya = Math.floor(cy - ry);
    const yb = Math.ceil(cy + ry);
    for (let y = ya; y <= yb; y += 1) {
      for (let x = xa; x <= xb; x += 1) {
        if (!inside(x, y)) continue;
        const edge = !inside(x - 1, y) || !inside(x + 1, y) || !inside(x, y - 1) || !inside(x, y + 1);
        if (!edge) {
          if (fill) pen.px(x, y, 1, 1, fluid);
          continue;
        }
        if (!drawMembrane) {
          if (fill) pen.px(x, y, 1, 1, fluid);
          continue;
        }
        // 膜线：底部（朝宫口）开口；变薄时按角度规律留缺口
        const deg = ((Math.atan2(y + 0.5 - cy, x + 0.5 - cx) * 180) / Math.PI + 360) % 360;
        const broken = (opening && Math.abs(deg - 90) <= opening / 2)
          || (gapRatio && ((Math.floor(deg / 9) * 37 + 11) % 100) < gapRatio * 100);
        if (broken) {
          if (fill) pen.px(x, y, 1, 1, fluid);
          continue;
        }
        pen.px(x, y, 1, 1, membrane);
      }
    }
    return fluid;
  }

  /**
   * 胎儿与供养器官（1.7.0 图层）：羊水底色 → 后壁器官、腔内卵黄与游离组织 → 膜线 → 胎儿（由后往前）
   * → 全部活动连线、前壁器官与挤占警示。没有器官资料时器官那两层什么都不画
   */
  function drawFetuses(tick) {
    const breaths = new Map(layout.fetuses.map((fetus) => [fetus.embryoId, breathOf(fetus, tick)]));
    const sacOf = new Map();
    for (const sac of layout.sacs) for (const id of sac.embryoIds) sacOf.set(id, sac);
    const drawnSacs = new Map();
    const sacGeoms = new Map();
    // 剑顶到宫颈口时，最下面那一胎被顶得往上弹 2 像素
    const jolted = joltedFetus(tick);
    const fetusPositions = new Map();
    for (const fetus of layout.fetuses) {
      const y = fetus.y + (breaths.get(fetus.embryoId) || 0) - (jolted === fetus.embryoId ? 2 : 0);
      const sprite = spriteOf.fetus(fetusSpec(fetus.size, fetus.sprite, fetus.angle, fetus.squeeze, null, 100, fetus.inner.length > 0));
      const rx0 = Math.round(fetus.x);
      const ry0 = Math.round(y);
      const pixelMask = new Set();
      for (const [dx, dy] of sprite.points) {
        pixelMask.add((((rx0 + dx) & 0x3ff) << 10) | ((ry0 + dy) & 0x3ff));
      }
      fetusPositions.set(fetus.embryoId, { x: fetus.x, y, fetus, spritePoints: sprite.points, pixelMask });
    }
    // 同殼多黃／同殼同黃巨蛋：讓羊膜囊直接貼合巨蛋實際中心與半徑，避免下方殘留空羊膜月牙
    const sharedEggByEmbryo = new Map();
    for (const organ of layout.organs || []) {
      if (!organ || organ.state === 'delivered' || organ.kind !== 'yolk') continue;
      if (organ.shared !== 'outer' && organ.shared !== 'all') continue;
      const members = (organ.embryoIds || []).map((id) => fetusPositions.get(id)).filter(Boolean);
      if (!members.length || organ.embryoIds.length < 2) continue;
      if (isFetalForm(members[0].fetus.sprite.type, members[0].fetus.sprite.stage)) continue;
      const eggGeom = getSharedEggGeom(organ, members, layout);
      for (const m of members) sharedEggByEmbryo.set(m.fetus.embryoId, eggGeom);
    }
    const hasGestation = gestation.hasView(layout);
    for (let i = layout.fetuses.length - 1; i >= 0; i -= 1) {
      const sac = sacOf.get(layout.fetuses[i].embryoId);
      if (!sac || drawnSacs.has(sac)) continue;
      const members = layout.fetuses.filter((item) => sac.embryoIds.includes(item.embryoId));
      // 胎转卵生孕晚的羊膜已硬化、贴在卵上（画在卵里），没有羊水囊可画
      const fluid = members.some((item) => hasFluidSac(item.sprite.type, item.sprite.stage));
      if (fluid) {
        const eggGeom = sharedEggByEmbryo.get(members[0]?.embryoId);
        const geom = eggGeom
          ? { cx: eggGeom.cx, cy: eggGeom.cy, rx: eggGeom.rx + 2, ry: Math.max(eggGeom.ryTop, eggGeom.ryBot) + 2 }
          : bubbleGeometry(members, breaths);
        sacGeoms.set(sac, geom);
        if (!hasGestation) drawnSacs.set(sac, drawBubble(geom, sac.durability, { fill: true, membrane: false }));
        else drawnSacs.set(sac, null);
      } else {
        drawnSacs.set(sac, null);
      }
    }
    const skipFetusIds = new Set();
    // 第三產程空宮且 gestationView.afterbirth 已啟用時，交由 afterbirth 逐件繪製，避免與 layout.organs 重覆疊畫
    const skipOrganLayer = hasGestation && layout.fetuses.length === 0 && Array.isArray(layout.gestationView.afterbirth);
    const hooks = skipOrganLayer ? null : organHooks();
    const hookCtx = { ctx, pen, P, layout, tick: wantsMotion() ? tick : 0, breaths, fetusPositions, sharedEggByEmbryo, skipFetusIds, mixColor };
    // [v1.7.5 HOOK 1] 畫宮腔子宮乳共池（排除封閉卵／羊膜囊）與各囊液體本體（支援破膜餘液）
    const gState = hasGestation ? gestation.beforeOrgansAndFetuses(hookCtx, { sacOf, sacGeoms, sharedEggByEmbryo }) : null;
    if (gState) {
      for (const [sac, fluidTone] of gState.sacFluidBySac.entries()) drawnSacs.set(sac, fluidTone);
    }
    hooks?.beforeFetuses(hookCtx);
    // [v1.7.5 HOOK 2] 畫各囊外膜（完整／薄／破膜殘緣；完整卵與已孵子宮乳不畫羊膜圈）
    if (hasGestation) {
      gestation.drawSacMembranes(hookCtx, gState, { sacGeoms });
    } else {
      for (const [sac, geom] of sacGeoms.entries()) drawBubble(geom, sac.durability, { fill: false, membrane: true });
    }
    for (let i = layout.fetuses.length - 1; i >= 0; i -= 1) {
      const fetus = layout.fetuses[i];
      if (skipFetusIds.has(fetus.embryoId)) continue;
      const sac = sacOf.get(fetus.embryoId);
      const pos = fetusPositions.get(fetus.embryoId);
      const nestedHost = fetus.inner.length > 0;
      const gap = gState?.milkEmbryoIds.has(fetus.embryoId)
        ? gState.G.milkGap
        : ((sac && drawnSacs.get(sac)) || null);
      drawSprite(pos.x, pos.y, fetus.size, fetus.sprite, fetus.angle, fetus.squeeze, gap, sac ? sac.durability : fetus.amnion, nestedHost);
      // 内胎被宿主身体或蛋壳遮住，只以鼓起的体型和挤眼表情表示孕中孕。
    }
    hooks?.afterFetuses(hookCtx);
    // [v1.7.5 HOOK 3] 完整卵殼內液光與第三產程滯留物（空宮無胎兒時亦可顯示）
    if (hasGestation) gestation.afterFetusesInCavity(hookCtx, gState);
  }

  /** 器官图层的掛点：照 layout.organs 建一次，版面换了才重建 */
  let organHookCache = { layout: null, hooks: null };
  function organHooks() {
    const organs = Array.isArray(layout?.organs) ? layout.organs : [];
    if (organs.length === 0) return null;
    if (organHookCache.layout !== layout) organHookCache = { layout, hooks: createOrganHooks(() => layout.organs) };
    return organHookCache.hooks;
  }

  function drawFrontWall() {
    const { womb, tract, wallInset } = layout;
    const { px } = pen;
    outlineWomb(-wallInset + 1, 4, wallTone());
    outlineWomb(-wallInset, 4, P.wallDark);
    px(womb.cx - 8, tract.neckTop + 1, 2, tract.neckLength - 1, P.wallDark);
    px(womb.cx + 6, tract.neckTop + 1, 2, tract.neckLength - 1, P.wallDark);
    px(womb.cx - 6, tract.neckTop + 1, 1, tract.neckLength - 1, P.wallLight);
    px(womb.cx + 5, tract.neckTop + 1, 1, tract.neckLength - 1, P.wallLight);
    const canal = canalShape(lastTick);
    px(womb.cx - 6 - canal.flare, tract.canalTop, 2, Math.max(1, canal.length - 5), P.wallLight);
    px(womb.cx + 4 + canal.loose + canal.flare, tract.canalTop, 2, Math.max(1, canal.length - 5), P.wallLight);
  }

  // 阻塞：卡住的胎儿外框换警示色闪烁，位置标记依类型不同
  function drawObstruction(tick) {
    const { obstruction } = layout;
    if (!obstruction) return;
    const on = !wantsMotion() || Math.floor(tick / 360) % 2 === 0;
    const stuck = layout.fetuses.filter((fetus) => obstruction.embryoIds.includes(fetus.embryoId));
    const { womb, tract } = layout;
    for (const fetus of stuck) {
      if (on) {
        const r = Math.max(3, Math.round(fetus.size * 0.75));
        pen.ring(fetus.x, fetus.y, Math.round(r * fetus.squeeze) + 1, r + 1, P.signal);
      }
    }
    const mark = (x, y) => pen.glyphs('!', x, y, on ? P.signal : P.wallTense);
    if (obstruction.type === 'shoulder_dystocia') {
      mark(womb.cx - 11, tract.canalTop + 8);
      mark(womb.cx + 8, tract.canalTop + 8);
    } else if (obstruction.type === 'transverse') {
      const fetus = stuck[0];
      if (fetus) {
        pen.px(fetus.x - fetus.size - 3, fetus.y, 3, 1, on ? P.signal : P.wallTense);
        pen.px(fetus.x + fetus.size + 1, fetus.y, 3, 1, on ? P.signal : P.wallTense);
      }
      mark(womb.cx - 1, womb.bottom - 4);
    } else {
      if (obstruction.type === 'twin_lock' && stuck.length === 2) pen.line(stuck[0].x, stuck[0].y, stuck[1].x, stuck[1].y, on ? P.signal : P.wallTense);
      mark(womb.cx - 1, womb.bottom - 4);
    }
  }

  // ---- 事件演出 ----
  /**
   * 套子与精液的颜色跟着主题走，但浅色或单色主题里膜会融进柱身、白色精液会融进背景：
   * 依背景深浅往白或往暗推，直到和背景、柱身、宫腔都拉开亮度差为止
   */
  let condomPalette = null;
  function condomTones() {
    if (condomPalette) return condomPalette;
    const darkTheme = luminance(P.void) < 0.5;
    const target = darkTheme ? '#ffffff' : mixColor(P.wallDark, '#000000', 0.35);
    // cap 限制最多推多远：精液在浅色主题只压成米灰，不能变成黑洞
    const guard = (color, against, min, cap = 1) => {
      for (let t = 0; t <= cap + 0.001; t += 0.1) {
        const c = mixColor(color, target, t);
        if (against.every((other) => Math.abs(luminance(c) - luminance(other)) >= min)) return c;
      }
      return mixColor(color, target, cap);
    };
    const latex = guard(P.waterLight, [P.wallLight, P.fetusLight, P.void], 0.14);
    const semen = guard(P.fluidLight, [P.void, P.cavity, P.cavityDeep], 0.18, darkTheme ? 1 : 0.6);
    condomPalette = { latex, semen, semenHi: guard(mixColor(semen, P.shine, 0.5), [P.void, P.cavity, P.cavityDeep], 0.18, darkTheme ? 1 : 0.6) };
    return condomPalette;
  }

  /** condom=true 时外面再包一层膜，前端留套尖；回传头部 y，供套尖鼓胀与破口定位 */
  /**
   * 产道此刻的形状：长度、经产松宽、被撑开的量。
   * 剑比鞘大时插入把壁往外撑（明显不合 1 像素、极不相称 2 像素、体型悬殊只撑开入口）；
   * 拔出后在 2.5 秒内缩回，经产的松宽不回。
   */
  function canalShape(tick) {
    const tract = layout.tract;
    let flare = 0;
    if (stretch.amount > 0) {
      const since = tick - stretch.endAt;
      flare = since <= 0 ? stretch.amount : Math.round(stretch.amount * Math.max(0, 1 - since / SHEATH_RECOIL_MS));
      if (since > SHEATH_RECOIL_MS) stretch.amount = 0;
    }
    return { length: tract.canalLength ?? 22, loose: tract.canalLoose || 0, flare };
  }
  /**
   * 剑顶到宫颈口的那几格（插入演出中）：相称时每次往里送都顶到；略有落差在入口顿过之后；明显不合在三段挤进去之后。
   * 极不相称以上、或鞘比剑大时够不到。
   */
  function cervixTouch(tick) {
    if (!cue || !INSERT_CUES.has(cue.type)) return false;
    const fit = layout.penetrationFit;
    const elapsed = tick - cue.start;
    if (elapsed < 0 || elapsed > CUE_MS) return false;
    const phase = Math.floor(elapsed / 180) % 4;
    if (phase !== 1 && phase !== 2) return false;
    if (!fit || fit.tier === 0) return true;
    if (fit.direction < 0 || fit.tier >= 3) return false;
    return elapsed >= (fit.tier === 1 ? 500 : 3 * 420);
  }
  /** 被顶到的那一胎：最靠近宫颈口（最下面）的一胎。没有胎儿时回传 null */
  function joltedFetus(tick) {
    if (!layout.fetuses.length || !cervixTouch(tick)) return null;
    return layout.fetuses.reduce((low, fetus) => (fetus.y > low.y ? fetus : low)).embryoId;
  }
  /** 明显不合（剑大）的插入，三段挤进去之后每次顶到底的那几格 */
  function cervixHit(tick) {
    const fit = layout.penetrationFit;
    if (!cue || !INSERT_CUES.has(cue.type) || !fit || fit.direction <= 0 || fit.tier !== 2) return false;
    const elapsed = tick - cue.start;
    const phase = Math.floor(elapsed / 180) % 4;
    return elapsed >= 3 * 420 && elapsed <= CUE_MS && (phase === 1 || phase === 2);
  }
  /** 这次插入最深到哪（头部 y）：硬挤时进不到底，松脱时够不到宫颈口 */
  function reachOf() {
    const { tract, penetrationFit: fit } = layout;
    const length = tract.canalLength ?? 22;
    if (!fit || fit.tier === 0) return tract.canalTop;
    if (fit.direction > 0) return tract.canalTop + (fit.tier >= 4 ? length - 2 : fit.tier === 3 ? Math.round(length / 2) : 0);
    // 鞘比剑大：剑根留在入口，头只到它自己的长度够得着的地方
    return Math.max(tract.canalTop, tract.canalTop + length - fit.swordLength);
  }

  /** condom=true 时外面再包一层膜，前端留套尖；回传头部 y，供套尖鼓胀与破口定位。宽度照契合（剑对鞘的落差） */
  function shaft(tip, condom = false, sway = 0) {
    const { womb, tract, penetrationFit: fit } = layout;
    // 尺寸有落差时剑照它自己的长度画（长度跟着粗细等比例）：大的伸出画布下缘，小的整支都在画面里；相称时照旧只画在产道里
    const mismatch = Boolean(fit && fit.tier > 0);
    const headY = Math.min(Math.min(120, tract.canalBottom) - (mismatch ? 2 : 5), Math.round(Math.max(tip, reachOf())));
    const bottom = mismatch ? Math.min(UTERUS_CANVAS.height, headY + fit.swordLength) : Math.min(120, tract.canalBottom);
    const width = fit?.swordWidth ?? 9;
    const half = (width - 1) >> 1;
    const cx = womb.cx + sway;
    // 剑画成黑影加 1 px 亮边（1.6.0）：与先露黑影同一套象征，不随精方种族或子宫材质染色；
    // 产道中央本来就暗，只画黑影会消失，所以一定带亮边
    const silhouette = mixColor(P.cavityDeep, '#0b0710', 0.65);
    if (fit && fit.direction < 0 && fit.tier >= 4) {
      // 体型悬殊（鞘大得多）：像一根细针，碰不到任何一边的壁
      pen.px(cx, headY + 1, 1, bottom - headY - 1, mixColor(P.shine, silhouette, 0.45));
      pen.px(cx, headY, 1, 1, P.shine);
      return headY;
    }
    const headRy = Math.max(1, Math.min(3, half));
    pen.px(cx - half, headY + 2, width, bottom - headY - 2, P.shine);
    pen.ellipse(cx, headY + 2, half, headRy, P.shine);
    if (width > 2) {
      pen.px(cx - half + 1, headY + 2, width - 2, bottom - headY - 2, silhouette);
      if (half >= 2 && headRy >= 2) pen.ellipse(cx, headY + 2, half - 1, headRy - 1, silhouette);
    }
    if (condom && width !== 9) {
      // 尺寸不相称时套子照剑的宽度贴着画
      pen.px(cx - half - 1, headY + 3, 1, bottom - headY - 3, condomTones().latex);
      pen.px(cx + half + 1, headY + 3, 1, bottom - headY - 3, condomTones().latex);
      pen.ring(cx, headY + 2, half + 1, Math.max(2, Math.min(4, half + 1)), condomTones().latex, [200, 340]);
      teat(headY, 0);
      return headY;
    }
    if (condom) {
      pen.px(womb.cx - 5, headY + 3, 1, bottom - headY - 3, condomTones().latex);
      pen.px(womb.cx + 5, headY + 3, 1, bottom - headY - 3, condomTones().latex);
      pen.ring(womb.cx, headY + 2, 5, 4, condomTones().latex, [200, 340]);
      teat(headY, 0);
      pen.px(womb.cx + 2, headY + 4, 1, Math.max(1, Math.round((bottom - headY) / 3)), P.shine);
    }
    return headY;
  }

  /**
   * 正常射在套里：精液先积进前端的套尖，满了就沿龟头在膜里摊开，套子外形不变。
   * fill 0..1；回传套尖顶端 y。
   */
  function teat(headY, fill) {
    const { womb } = layout;
    const h = 3;
    const top = headY - 1 - h;
    pen.px(womb.cx - 2, top, 5, h + 1, condomTones().latex);
    pen.px(womb.cx - 1, top + 1, 3, h - 1, P.cavityDeep);
    const tipRows = Math.min(h - 1, Math.round(fill * 1.6 * (h - 1)));
    if (tipRows > 0) pen.px(womb.cx - 1, top + 1, 3, tipRows, condomTones().semen);
    // 套尖满了以后，龟头周围的膜透出一圈精液，并沿柱身往下渗一点
    const film = Math.max(0, Math.round((fill - 0.55) / 0.45 * 4));
    if (film > 0) {
      pen.px(womb.cx - 5, headY + 2, 1, film, condomTones().semen);
      pen.px(womb.cx + 5, headY + 2, 1, film, condomTones().semen);
      pen.px(womb.cx - 3, headY - 1, 7, 1, condomTones().semen);
    }
    pen.px(womb.cx - 1, top, 1, 1, P.shine);
    return top;
  }

  /** 撑爆专用：量超过容量时套尖被撑成球；fill 0..1 决定鼓起多少 */
  function reservoir(headY, fill, color = condomTones().semen) {
    const { womb } = layout;
    const r = 1 + Math.round(3 * fill);
    const cy = headY - 2 - r;
    pen.ellipse(womb.cx, cy, r + 1, r + 1, condomTones().latex);
    if (fill > 0) pen.ellipse(womb.cx, cy, r, r, color);
    pen.px(womb.cx - Math.max(1, r - 1), cy - r, 1, 1, P.shine);
    return cy;
  }

  /** 精液从 originY 往宫腔上方喷：没戴套从龟头出，破套从破口出；dx 让侧面裂缝的喷流偏向一边起喷 */
  function spray(originY, elapsed, count = 13, dx = 0) {
    const { womb } = layout;
    ctx.save();
    cavityPath();
    ctx.clip();
    for (let i = 0; i < count; i += 1) {
      const release = elapsed - i * 75;
      if (release < 0) continue;
      const travel = Math.min(35, release / 45);
      const spread = Math.min(3, travel / 7);
      const x = womb.cx + Math.round(dx * Math.max(0, 1 - travel / 12)) + Math.round(Math.sin(i * 2.4 + travel * 0.3) * spread);
      pen.px(x, originY - travel, i % 3 ? 1 : 2, i % 3 ? 1 : 2, i % 2 ? condomTones().semenHi : condomTones().semen);
    }
    ctx.restore();
  }

  function divisionCells(cx, cy, count, k) {
    const positions = {
      1: [[0, 0]], 2: [[-3, 0], [3, 0]], 4: [[-3, -3], [3, -3], [-3, 3], [3, 3]],
      8: [[-5, -4], [0, -5], [5, -4], [-5, 1], [0, 1], [5, 1], [-3, 6], [3, 6]],
    };
    for (const [dx, dy] of positions[count]) {
      const r = Math.round((count === 8 ? 2 : 3) * k);
      pen.ellipse(cx + dx * k, cy + dy * k, r, r, P.fetusLight);
      pen.px(cx + dx * k - 1, cy + dy * k - 1, 1, 1, P.shine);
    }
  }

  // 小窗特写：右上角，约占画面一半（左上角留给胎儿卡按钮）；k 把 Sol 6 的 38×38 构图等比放大
  function cueInset(type, elapsed) {
    const { px, ellipse, ring, line } = pen;
    const x = UTERUS_CANVAS.width - 3 - 48;
    const y = 3;
    const W = 48;
    const H = 52;
    const k = 1.25;
    const cx = x + Math.round(W / 2);
    const cy = y + Math.round(H / 2);
    const p = Math.min(1, elapsed / 1200);
    px(x - 2, y - 2, W + 4, H + 4, P.frame);
    px(x, y, W, H, P.void);
    px(x + 1, y + 1, W - 2, 1, P.wallDark);
    px(x + 1, y + H - 2, W - 2, 1, P.wallDark);
    ctx.save();
    ctx.beginPath();
    ctx.rect(x + 1, y + 2, W - 2, H - 4);
    ctx.clip();
    if (type === 'ovulation') {
      ellipse(x + W - 10, y + H - 16, 11 * k, 13 * k, P.wallDark);
      ellipse(x + W - 11, y + H - 17, 9 * k, 11 * k, P.wall);
      ellipse(x + W - 16, y + H - 23, 4 * k, 4 * k, P.wallLight);
      px(x + W - 17, y + H - 24, 2, 1, P.shine);
      const eggX = x + W - 22 - Math.round(16 * p);
      ellipse(eggX, y + H - 25, 3 * k, 3 * k, P.egg);
      px(eggX - 1, y + H - 26, 1, 1, P.shine);
    } else if (type === 'implantation' || type === 'implantationFailed') {
      const failed = type === 'implantationFailed';
      if (failed) ctx.globalAlpha = elapsed < 1100 ? 1 : Math.max(0, 1 - (elapsed - 1100) / 1100);
      const count = elapsed < 450 ? 1 : elapsed < 900 ? 2 : elapsed < 1350 ? 4 : 8;
      if (failed) {
        divisionCells(cx, cy, elapsed < 450 ? 1 : 2, k);
        if (elapsed >= 1100) for (let i = 0; i < 5; i += 1) px(cx - 12 + i * 6, cy + 14 + (i % 2), 1, 1, P.shadow);
      } else divisionCells(cx, cy, count, k);
      ctx.globalAlpha = 1;
    } else if (type === 'fertilization') {
      ring(cx, cy, 12 * k, 12 * k, P.eggShade);
      ellipse(cx, cy, 11 * k, 11 * k, P.egg);
      ellipse(cx, cy, 5 * k, 5 * k, P.wallLight);
      px(cx - 4, cy - 5, 2, 2, P.shine);
      for (let i = 0; i < 11; i += 1) {
        const a = (i * Math.PI * 2) / 11;
        const r = (21 - 7 * Math.min(1, elapsed / 1050)) * k;
        const sx = cx + Math.cos(a) * r;
        const sy = cy + Math.sin(a) * r;
        ellipse(sx, sy, 1, 2, P.fetusLight);
        line(sx + Math.cos(a) * 2, sy + Math.sin(a) * 2, sx + Math.cos(a) * 5, sy + Math.sin(a) * 5, P.fluidLight);
      }
    } else if (type === 'surrogacy') {
      ellipse(cx, y + 17, 14 * k, 10 * k, P.wallDark);
      ellipse(cx, y + 17, 11 * k, 7 * k, P.cavityDeep);
      px(cx - 6, y + 25, 12, 6, P.wall);
      px(cx - 4, y + 28, 8, H - 30, P.wallDark);
      px(cx - 2, y + 28, 4, H - 30, P.cavityDeep);
      for (let i = 0; i < 3; i += 1) {
        if (elapsed < i * 540) continue;
        const progress = Math.max(0, Math.min(1, (elapsed - i * 540) / 1050));
        const ey = y + H - 6 - Math.round((H - 23) * progress);
        const inChamber = Math.max(0, (progress - 0.68) / 0.32);
        const ex = cx + Math.round((i - 1) * 10 * inChamber) + Math.round(Math.sin(progress * Math.PI * 4 + i) * Math.min(1, 1 - inChamber));
        ring(ex, ey, 2, 2, P.sac);
        px(ex, ey, 1, 1, P.fetusLight);
        px(ex + (Math.floor(progress * 8) % 3) - 1, ey - 1, 1, 1, P.shine);
      }
    } else if (type === 'chimera') {
      const sep = Math.round(12 * (1 - p));
      if (elapsed < 1300) {
        for (const side of [-1, 1]) { ring(cx + side * sep, cy, 6, 6, P.eggShade); ellipse(cx + side * sep, cy, 5, 5, P.fetusLight); }
      } else {
        ring(cx, cy, 9, 9, P.eggShade);
        ellipse(cx, cy, 8, 8, P.fetusLight);
        line(cx, cy - 5, cx, cy + 5, P.eggShade);
      }
    } else if (type === 'rebirth') {
      const curl = Math.min(1, elapsed / 1650);
      if (elapsed < 1750) {
        const off = document.createElement('canvas');
        off.width = 32;
        off.height = 32;
        const offCtx = off.getContext('2d');
        const offPen = makePen(offCtx, P);
        offPen.ellipse(16, 6 + Math.round(4 * curl), 3, 3, P.fetusLight);
        offPen.ellipse(16, 17, 4, 6, P.fetus);
        offPen.line(13, 13, 7 + Math.round(7 * curl), 17 + Math.round(2 * curl), P.fetusLight);
        offPen.line(19, 13, 25 - Math.round(7 * curl), 17 + Math.round(2 * curl), P.fetusLight);
        offPen.line(14, 21, 10 + Math.round(5 * curl), 29 - Math.round(8 * curl), P.fetusLight);
        offPen.line(18, 21, 22 - Math.round(5 * curl), 29 - Math.round(8 * curl), P.fetusLight);
        const size = Math.round(40 - 21 * curl);
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(curl * Math.PI * 1.7);
        ctx.globalAlpha = elapsed < 1150 ? 1 : Math.max(0, 1 - (elapsed - 1150) / 600);
        ctx.drawImage(off, -Math.round(size / 2), -Math.round(size / 2), size, size);
        ctx.restore();
      }
      if (elapsed >= 1050) {
        ctx.globalAlpha = Math.min(1, (elapsed - 1050) / 650);
        ellipse(cx + 2, cy + 3, 6, 6, P.fetus);
        ellipse(cx - 3, cy - 2, 5, 5, P.fetusLight);
        px(cx - 6, cy - 3, 1, 1, P.cavityDeep);
        line(cx + 5, cy + 6, cx + 1, cy + 8, P.fetusLight);
        ctx.globalAlpha = 1;
      }
    } else if (type === 'condomBreak') {
      // 特写套子前端：不会鼓胀；射到第二股时膜在龟头侧面裂开，精液从裂缝斜喷出去
      const tear = 600;
      const bodyTop = y + 26;
      px(cx - 9, bodyTop, 1, H - (bodyTop - y), condomTones().latex);
      px(cx + 9, bodyTop, 1, H - (bodyTop - y), condomTones().latex);
      px(cx - 8, bodyTop, 17, H - (bodyTop - y), P.wallLight);
      ellipse(cx, bodyTop, 8, 5, P.fetusLight);
      ring(cx, bodyTop, 9, 6, condomTones().latex, [0, 0]);
      px(cx + 6, bodyTop + 4, 1, 14, P.shine);
      px(cx - 3, bodyTop - 11, 7, 6, condomTones().latex);
      px(cx - 2, bodyTop - 10, 5, 4, P.cavityDeep);
      const rows = Math.min(4, Math.floor(Math.min(elapsed, tear) / 250) + 1);
      px(cx - 2, bodyTop - 10, 5, rows, condomTones().semen);
      px(cx - 2, bodyTop - 11, 1, 1, P.shine);
      if (elapsed >= tear - 120 && elapsed < tear) line(cx + 9, bodyTop - 2, cx + 8, bodyTop + 1, P.void);
      if (elapsed >= tear) {
        const torn = elapsed - tear;
        const gap = Math.min(3, 1 + Math.floor(torn / 150));
        // 裂缝：膜往两边掀开，缝里看得到精液
        px(cx + 8, bodyTop - 3, gap, 7, P.void);
        px(cx + 8, bodyTop - 2, 1, 5, condomTones().semen);
        line(cx + 8 + gap, bodyTop - 4, cx + 10 + gap, bodyTop - 6, condomTones().latex);
        line(cx + 8 + gap, bodyTop + 4, cx + 10 + gap, bodyTop + 6, condomTones().latex);
        for (let i = 0; i < 14; i += 1) {
          const age = torn - i * 55;
          if (age < 0) continue;
          const dist = Math.min(24, age / 28);
          const sx = cx + 10 + gap + Math.round(dist * 0.55);
          const sy = bodyTop - Math.round(dist * 0.9) + Math.round((dist * dist) / 90) + (i % 3) - 1;
          px(sx, sy, i % 3 ? 1 : 2, i % 3 ? 1 : 2, i % 2 ? condomTones().semenHi : condomTones().semen);
        }
        // 也有一点顺着柱身外侧往下流
        px(cx + 10, bodyTop + 4, 1, Math.min(12, Math.round(torn / 80)), condomTones().semen);
      }
    } else if (type === 'condomOverflow') {
      // 特写套子前端：套尖越撑越薄，到点沿顶部裂开，碎膜翻开、精液从裂口喷出
      const tear = 900;
      const swell = Math.min(1, elapsed / tear);
      const tipY = y + 20;
      const bodyTop = tipY + 6;
      px(cx - 9, bodyTop, 1, H - (bodyTop - y), condomTones().latex);
      px(cx + 9, bodyTop, 1, H - (bodyTop - y), condomTones().latex);
      px(cx - 8, bodyTop, 17, H - (bodyTop - y), P.wallLight);
      ellipse(cx, bodyTop, 8, 5, P.fetusLight);
      px(cx + 6, bodyTop + 4, 1, 14, P.shine);
      if (elapsed < tear) {
        const rx = Math.round((5 + 4 * swell) * k * 0.8);
        const ry = Math.round((4 + 6 * swell) * k * 0.8);
        const ty = tipY - ry + 3;
        ellipse(cx, ty, rx + 1, ry + 1, condomTones().latex);
        ellipse(cx, ty, rx, ry, condomTones().semen);
        px(cx - Math.round(rx / 2), ty - ry + 1, 2, 1, P.shine);
        // 快撑破时膜变薄：顶端闪出几点细纹
        if (swell > 0.7 && Math.floor(elapsed / 120) % 2 === 0) {
          line(cx - 2, ty - ry, cx, ty - ry + 2, P.void);
          line(cx, ty - ry + 2, cx + 2, ty - ry, P.void);
        }
      } else {
        const torn = elapsed - tear;
        const rx = 8;
        // 残膜还套在龟头上：边缘从囊口往裂缝收，两片碎膜往外翻开
        const ty = bodyTop - 3;
        const open = Math.min(4, 1 + torn / 120);
        ellipse(cx, ty + 1, rx - 1, 3, condomTones().semen);
        line(cx - rx, ty + 1, cx - 3, ty - 4, condomTones().latex);
        line(cx + rx, ty + 1, cx + 3, ty - 4, condomTones().latex);
        line(cx - 3, ty - 4, cx - 3 - open, ty - 6 - open, condomTones().latex);
        line(cx + 3, ty - 4, cx + 3 + open, ty - 6 - open, condomTones().latex);
        // 裂口正中一道液柱往上冲，两侧液滴放慢散开
        const column = Math.min(16, Math.round(torn / 35));
        for (let j = 0; j < column; j += 1) px(cx - 1 + (j % 2), ty - 5 - j, 2, 1, j % 3 ? condomTones().semen : condomTones().semenHi);
        for (let i = 0; i < 12; i += 1) {
          const age = torn - i * 70;
          if (age < 0) continue;
          const dist = Math.min(18, age / 55);
          const a = -Math.PI / 2 + (i % 2 ? 1 : -1) * (0.35 + (i % 4) * 0.18);
          const dx = Math.round(Math.cos(a) * dist);
          const dy = Math.round(Math.sin(a) * dist + (dist * dist) / 70);
          px(cx + dx, ty - 5 + dy, i % 3 ? 1 : 2, i % 3 ? 1 : 2, i % 2 ? condomTones().semenHi : condomTones().semen);
        }
      }
    }
    ctx.restore();
  }

  function drawRupture(elapsed) {
    const fetus = layout.fetuses.find((item) => item.presenting) || layout.fetuses[0];
    const { womb, tract, wallInset } = layout;
    const sourceX = fetus ? fetus.x : womb.cx;
    const rx = fetus ? Math.round(fetus.size * fetus.squeeze) + 2 : 4;
    const ry = fetus ? fetus.size + 2 : 4;
    const sourceY = fetus ? fetus.y + ry - 1 : womb.bottom - 4;
    const outlet = [];
    ctx.save();
    cavityPath();
    ctx.clip();
    if (fetus && elapsed < 850) {
      // 破掉的膜：只剩膜线，底部裂开
      drawBubble(bubbleGeometry([fetus], new Map()), 5, { fill: false });
      pen.px(sourceX - 2, sourceY, 2, 1, P.waterLight);
      pen.px(sourceX + 1, sourceY + 1, 2, 1, P.waterLight);
    }
    const end = Math.min(119, tract.canalBottom + 7);
    for (let i = 0; i < 20; i += 1) {
      const age = elapsed - i * 62;
      if (age < 0 || age > 1750) continue;
      const progress = Math.min(1, age / 1550);
      const y = Math.round(sourceY + (end - sourceY) * progress);
      let x = Math.round(sourceX + (womb.cx - sourceX) * progress + Math.sin(i * 2.3) * (1 - progress) * Math.min(4, rx * 0.3));
      if (y >= womb.bottom) x = Math.max(womb.cx - 2, Math.min(womb.cx + 2, x));
      else {
        const edge = Math.max(1, wombRadius(womb, y, -wallInset, 4) - 1);
        x = Math.max(womb.cx - edge, Math.min(womb.cx + edge, x));
      }
      const w = i % 4 === 0 ? 2 : 1;
      const h = i % 3 === 0 ? 3 : 2;
      const color = i % 3 ? P.water : P.waterLight;
      pen.px(x, y, w, h, color);
      if (y >= tract.canalBottom) outlet.push([x, y, w, h, color]);
    }
    ctx.restore();
    for (const [x, y, w, h, color] of outlet) pen.px(x, y, w, h, color);
  }

  // 套子失效都分两段：小窗特写先演失效的那一刻；小窗遮住产道中线，所以等它在 CONDOM_INSET_MS
  // 收起后，主画面才演精液冲进宫腔。机率破裂（condomBreak）不鼓胀，射到一半侧面裂开；
  // 超过容量（condomOverflow）则套尖先被撑成球，到 CONDOM_BURST_MS 才爆开。
  const CONDOM_TEAR_MS = 600;
  const CONDOM_BURST_MS = 900;
  const CONDOM_INSET_MS = 1500;
  const CONDOM_FAIL_MS = 3300;

  /** 正常射精是一股一股的：每股约 250ms，前几股最多 */
  function spurtFill(elapsed, total = 1300) {
    return Math.min(1, (Math.floor(elapsed / 250) + 1) * 250 / total);
  }

  function drawCue(tick) {
    if (!cue) return;
    const elapsed = Number.isFinite(cue.frozenElapsed) ? cue.frozenElapsed : Math.max(0, tick - cue.start);
    const limit = GESTATION_CUE_DURATIONS[cue.type] || (cue.type === 'rupture' ? RUPTURE_MS : (cue.type === 'condomBreak' || cue.type === 'condomOverflow') ? CONDOM_FAIL_MS : CUE_MS);
    if (!Number.isFinite(cue.frozenElapsed) && elapsed > limit) { cue = null; return; }
    // [v1.7.5 HOOK 5] 處理 rupture(poolKey)、gestationLeak、bloodyShow、afterbirthExit 瞬時演出
    if (gestation.drawCue({ ctx, pen, P, layout, cavityPath, mixColor, bubbleGeometry }, cue, elapsed)) return;
    const { womb, tract } = layout;
    if (cue.type === 'rupture') drawRupture(elapsed);
    else if (cue.type === 'deflower' && elapsed < HYMEN_TEAR_MS + 600) {
      // 破处：先顶着膜，裂开后剑一路送到最深处
      const row = hymenRow();
      if (elapsed < HYMEN_TEAR_MS) {
        shaft(row + 1);
        drawHymen('tense');
      } else {
        const progress = Math.min(1, (elapsed - HYMEN_TEAR_MS) / 600);
        shaft(row + 1 + (reachOf() - row - 1) * progress);
        drawHymen('torn');
      }
      if (elapsed >= HYMEN_TEAR_MS) drawHymenBlood(elapsed - HYMEN_TEAR_MS);
    } else if (INSERT_CUES.has(cue.type)) {
      const phase = Math.floor(elapsed / 180) % 4;
      const fit = layout.penetrationFit;
      const condom = cue.type === 'insertCondom';
      const length = tract.canalLength ?? 22;
      if (!fit || fit.tier === 0) {
        shaft(tract.canalTop + (phase === 1 || phase === 2 ? 0 : 8), condom);
        if (phase === 1 || phase === 2) { pen.px(womb.cx - 8, tract.canalTop + 3, 2, 1, P.shine); pen.px(womb.cx + 7, tract.canalTop + 3, 2, 1, P.shine); }
      } else if (fit.direction > 0) {
        // 硬挤：略有落差先在入口顿一下；明显不合分三段挤进去；极不相称只进一半、冒汗；体型悬殊进不去，顶在入口
        const entrance = tract.canalTop + length - 6;
        const deepest = reachOf();
        let tip;
        if (fit.tier === 1) tip = elapsed < 500 ? entrance : deepest + (phase === 1 || phase === 2 ? 0 : 8);
        else if (fit.tier >= 4) tip = entrance + (phase === 1 || phase === 2 ? 0 : 2);
        else { const steps = 3; const step = Math.min(steps, Math.floor(elapsed / 420)); tip = step < steps ? entrance + (deepest - entrance) * step / steps : deepest + (phase === 1 || phase === 2 ? 0 : 3); }
        shaft(tip, condom);
        if (fit.tier >= 4) {
          // 进不去：头顶在入口外，入口被顶得往外翻开（最下面四列的壁一列比一列往外）
          const mouth = Math.min(119, tract.canalBottom) - 1;
          const loose = tract.canalLoose || 0;
          for (let k = 0; k < 4; k += 1) {
            const y = mouth - 3 + k;
            const out = k + 1;
            pen.px(womb.cx - 3 - out, y, 6 + loose + 2 * out, 1, P.cavityDeep);
            pen.px(womb.cx - 5 - out, y, 2, 1, P.wall);
            pen.px(womb.cx + 3 + loose + out, y, 2, 1, P.wall);
            pen.px(womb.cx - 4 - out, y, 1, 1, P.wallLight);
            pen.px(womb.cx + 3 + loose + out, y, 1, 1, P.wallLight);
          }
          shaft(tip, condom);
        }
        if (fit.tier >= 3) {
          // 受压线：剑两侧各三道短横线，一抖一抖
          const side = ((fit.swordWidth - 1) >> 1) + 3;
          const y0 = Math.min(UTERUS_CANVAS.height - 9, Math.round(tip) + 3);
          for (let k = 0; k < 3; k += 1) { pen.px(womb.cx + side + (phase % 2), y0 + k * 3, 2, 1, P.shine); pen.px(womb.cx - side - 1 - (phase % 2), y0 + k * 3, 2, 1, P.shine); }
        }
        if (fit.tier === 2 && Math.round(tip) === deepest) pen.px(womb.cx - 2, tract.canalTop - 1, 5, 1, P.shine);   // 顶到宫颈口
      } else {
        // 松脱：两侧留缝，够不到宫颈口；明显不合起在里面左右晃；极不相称以上头顶冒问号
        const sway = fit.tier >= 2 ? (phase === 1 ? -1 : phase === 3 ? 1 : 0) : 0;
        shaft(reachOf() + (phase === 1 || phase === 2 ? 0 : 6), condom, sway);
        if (fit.tier >= 3) {
          const qx = womb.cx + 7;
          const qy = tract.canalTop + 1;
          pen.px(qx, qy, 3, 1, P.shine); pen.px(qx + 2, qy + 1, 1, 1, P.shine); pen.px(qx + 1, qy + 2, 1, 1, P.shine); pen.px(qx + 1, qy + 4, 1, 1, P.shine);
        }
      }
    } else if (cue.type === 'spermStore') drawStoreCue('in', elapsed);
    else if (cue.type === 'spermRelease') drawStoreCue('out', elapsed);
    else if (cue.type === 'ejaculate') {
      // 射精从头部所在的位置出来：进不到底、够不到宫颈口时，就从停住的地方往上喷
      const headY = shaft(tract.canalTop + 1);
      spray(headY + 1, elapsed);
      // 有储精囊的：后半段一小份沿输卵管上去（自动收的那 15%）
      if (elapsed > 900) drawStoreCue('in', elapsed - 900, CUE_MS - 900);
    } else if (cue.type === 'ejaculateCondom') {
      // 一股一股积进套尖，满了在膜里摊开；宫腔里不出现任何飞沫
      const headY = shaft(tract.canalTop + 4, true);
      teat(headY, spurtFill(elapsed));
    } else if (cue.type === 'condomBreak') {
      const headY = shaft(tract.canalTop + 4, true);
      // 裂开前只积了一两股；裂开后从侧面漏掉，套尖不再变满
      teat(headY, spurtFill(Math.min(elapsed, CONDOM_TEAR_MS)));
      if (elapsed >= CONDOM_TEAR_MS) {
        const gap = Math.min(3, 1 + Math.floor((elapsed - CONDOM_TEAR_MS) / 200));
        pen.px(womb.cx + 5, headY + 2, 1, gap + 1, P.cavityDeep);
        pen.px(womb.cx + 6, headY + 2, 1, 1, condomTones().latex);
        pen.px(womb.cx + 6, headY + 3 + gap, 1, 1, condomTones().latex);
        pen.px(womb.cx + 4, headY + 2, 1, gap + 1, condomTones().semen);
        if (elapsed >= CONDOM_INSET_MS) spray(headY + 2, elapsed - CONDOM_INSET_MS, 13, 5);
      }
      if (elapsed < CONDOM_INSET_MS) cueInset('condomBreak', elapsed);
    } else if (cue.type === 'condomOverflow') {
      const headY = shaft(tract.canalTop + 4, true);
      if (elapsed < CONDOM_BURST_MS) {
        reservoir(headY, Math.min(1, elapsed / CONDOM_BURST_MS) * 1.15);
      } else {
        // 撑爆：囊壁剩两片碎膜往两侧翻开，精液从顶端破口直冲宫腔
        const torn = elapsed - CONDOM_BURST_MS;
        const flap = Math.min(3, 1 + torn / 200);
        pen.px(womb.cx - 2 - flap, headY - 4, 2, 1, condomTones().latex);
        pen.px(womb.cx + 1 + flap, headY - 4, 2, 1, condomTones().latex);
        pen.px(womb.cx - 1, headY - 2, 3, 1, condomTones().semen);
        if (elapsed >= CONDOM_INSET_MS) spray(headY - 3, elapsed - CONDOM_INSET_MS, 15);
      }
      if (elapsed < CONDOM_INSET_MS) cueInset('condomOverflow', elapsed);
    } else cueInset(cue.type, elapsed);
    // 破处的后半段照一般插入抽送，膜的殘痕与血一直画到演出结束
    if (cue.type === 'deflower' && elapsed >= HYMEN_TEAR_MS + 600) {
      drawHymen('torn');
      drawHymenBlood(elapsed - HYMEN_TEAR_MS);
    }
  }

  // ---- 播放控制 ----
  function wantsMotion() {
    return wantsAnimation && !reducedMotion;
  }

  function needsTicking() {
    return Boolean(cue) || stretch.amount > 0 || (wantsMotion() && visible);
  }

  function loop() {
    timer = 0;
    if (!layout || !canvas.isConnected) return;
    frame(performance.now());
    if (needsTicking()) timer = setTimeout(loop, FRAME_MS);
  }

  function kick() {
    if (timer) clearTimeout(timer);
    timer = 0;
    loop();
  }

  const observer = typeof IntersectionObserver === 'function'
    ? new IntersectionObserver((entries) => {
      visible = entries.some((entry) => entry.isIntersecting);
      if (visible) kick();
    })
    : null;
  observer?.observe(canvas);
  const onVisibility = () => {
    visible = document.visibilityState === 'visible';
    if (visible) kick();
  };
  document.addEventListener('visibilitychange', onVisibility);

  return {
    canvas,
    setCervixDetail(next) {
      detailCtx = next;
      if (next) kick();
    },
    setLayout(next) {
      detailCtx = null;
      layout = next;
      kick();
    },
    /** 借来的画法（卵巢造型、通道纹理），页面用外阴图的绘图器提供 */
    setArt(next) {
      art = next || null;
      kick();
    },
    setTheme(next) {
      P = getUterusPalette(next);
      baseP = P;
      condomPalette = null;
      pen = makePen(ctx, P);
      spriteOf = createSpriteCache(P);
      kick();
    },
    setAnimated(value) {
      wantsAnimation = Boolean(value);
      kick();
    },
    /**
     * 事件演出不受「关闭动画」影响：它只播一次，是资讯而不是装饰。
     * 系统开了「减少动态效果」时不自动播；但使用者按重播是明确要看（userRequested），照播。
     * WebView2（TauriTavern）跟着 Windows 的「动画效果」设定，关掉的人不少，按重播却毫无反应会像坏掉。
     */
    playCue(type, options = {}) {
      const { userRequested = false, frozenElapsed = undefined } = options;
      if (UTERUS_SILENT_CUES.has(type)) return false;
      if (reducedMotion && !userRequested) return false;
      cue = { type, start: performance.now(), payload: options, ...(Number.isFinite(frozenElapsed) ? { frozenElapsed } : {}) };
      // 剑比鞘大的插入把产道撑开，演完后慢慢缩回
      const fit = layout?.penetrationFit;
      if (INSERT_CUES.has(type) && fit && fit.direction > 0 && fit.tier >= 2) {
        stretch.amount = fit.tier === 3 ? 2 : 1;
        if (fit.tier >= 4) stretch.amount = 0;   // 体型悬殊进不去，只有入口被撑开
        stretch.endAt = cue.start + CUE_MS;
      }
      kick();
      return true;
    },
    clearCue() {
      cue = null;
      stretch.amount = 0;
      stretch.endAt = 0;
      kick();
    },
    destroy() {
      detailCtx = null;
      if (timer) clearTimeout(timer);
      observer?.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
    },
  };
}
