// 特写头像的像素稿（1.4.4 草稿）：48×48，朝左的四分之三侧脸，中长直发、遮眼瀏海。
// 底图用几何形状算出来（脸、后发、瀏海、脖子），每一格记材质与明暗阶，上色时照色表换色；
// 表情部件（嘴、眉尾、眼睑线、红晕、汗、口水）是贴在固定锚点上的小印章。

export const AVATAR_SIZE = 48;
const S = AVATAR_SIZE;

// 材质
export const AVATAR_MATERIAL = Object.freeze({ NONE: 0, SKIN: 1, HAIR: 2 });

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const inEllipse = (x, y, cx, cy, rx, ry) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1;
function inPolygon(x, y, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i];
    const [xj, yj] = pts[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

// ---- 形状（格的中心取 x+0.5、y+0.5）----
// 头颅与脸：朝左，脸的前缘在左边
// 侧脸前缘：额 → 眉骨 → 鼻梁 → 鼻尖 → 人中 → 唇 → 下巴 → 颚角 → 耳下
const FACE_FRONT = [[14, 14], [13.2, 18], [12.6, 21.5], [12.2, 23.5], [11.2, 25.6], [10.6, 26.6], [11.6, 27.3], [12.4, 28.2], [12.2, 29.4], [12.8, 30.4], [12.6, 31.4], [13.4, 33.4], [15.6, 35.4], [19, 36], [23.5, 34.6], [28.5, 31], [31.5, 27], [33, 20], [30, 12]];
const face = (x, y) => inEllipse(x, y, 24.5, 20.5, 11.5, 11.5) || inPolygon(x, y, FACE_FRONT);
const ear = (x, y) => inEllipse(x, y, 31.4, 26.2, 1.7, 2.8);
const neck = (x, y) => inPolygon(x, y, [[19.5, 33], [29.5, 29], [31, 41], [21, 43]]);
const shoulders = (x, y) => inPolygon(x, y, [[6, 48], [10, 43.5], [20, 40.5], [31, 39.5], [40, 42], [45, 48]]);
// 后发：头颅外圈＋披到肩上的部分（在脸的后面）
const hairBack = (x, y) =>
  inEllipse(x, y, 26, 19.5, 14, 13.2)
  || inPolygon(x, y, [[27, 22], [39.6, 20], [41.5, 30], [41, 40], [38.5, 45], [33.5, 44.5], [30.5, 36]]);
// 瀏海：从发际线盖到眼睛下缘，下缘是几缕尖端；前缘贴着额头往前略凸
function bangs(x, y) {
  if (!inEllipse(x, y, 25.5, 19.5, 14.2, 13.4) && !inPolygon(x, y, [[11, 14], [14, 9], [22, 6], [33, 8], [38, 14], [36, 20], [12, 22]])) return false;
  if (y < 12) return true;
  // 下缘：一缕缕尖端（照 x 起伏），整体前低后高
  // 一缕一个尖：尖端深浅交错，缝里透出额头
  const tips = [[10.8, 23.2], [12.6, 21.6], [14.4, 26.4], [16.4, 21.4], [18.6, 27.2], [20.6, 21.8], [22.8, 27.2], [24.8, 22], [26.8, 26.4], [28.6, 22.6], [30, 24]];
  let edge = 22;
  for (let k = 0; k < tips.length - 1; k++) {
    const [x0, y0] = tips[k];
    const [x1, y1] = tips[k + 1];
    if (x >= x0 && x <= x1) edge = y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
  }
  if (x < tips[0][0]) edge = 22;
  if (x > tips.at(-1)[0]) edge = 24;
  return y <= edge && x >= 10;
}
// 耳前的一缕侧发（盖住耳朵的前半，垂到下颚）
const sideLock = (x, y) => inPolygon(x, y, [[27.5, 16], [32, 16], [33.4, 23], [32.4, 24.2], [33.2, 30], [32.4, 35.5], [30.2, 38], [29.4, 31], [28.4, 26]]);

/** 底图：每格的材质与明暗阶（1 最暗～4 最亮），以及上色顺序（后发 → 皮肤 → 前发） */
export function buildAvatarBase() {
  const material = new Uint8Array(S * S);
  const tone = new Uint8Array(S * S);
  const set = (i, m, t) => { material[i] = m; tone[i] = t; };
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const px = x + 0.5;
      const py = y + 0.5;
      const i = y * S + x;
      // 后发
      if (hairBack(px, py)) {
        const back = clamp((px - 27) / 14, 0, 1);
        set(i, AVATAR_MATERIAL.HAIR, py > 30 ? (back > 0.6 ? 1 : 2) : back > 0.7 ? 1 : 2);
      }
      // 肩、脖子、脸、耳
      if (shoulders(px, py)) {
        // 肩是圆的：离左上的亮点越远越暗
        const d = Math.hypot(px - 15, (py - 43) * 1.6);
        set(i, AVATAR_MATERIAL.SKIN, d < 7 ? 4 : d < 17 ? 3 : 2);
      }
      if (neck(px, py)) set(i, AVATAR_MATERIAL.SKIN, py < 36.5 ? 1 : px < 24 ? 3 : 2); // 下巴底下的影子
      if (face(px, py)) {
        // 光从左上来：前额、颧骨亮，耳边与下颚暗
        // 颧骨一团亮，往耳边、下颚变暗（椭圆等高线，不是直线分界）
        const d = Math.hypot((px - 16) / 1.1, (py - 25) / 1.35);
        set(i, AVATAR_MATERIAL.SKIN, d < 4.2 ? 4 : d < 10.5 ? 3 : 2);
      }
      if (ear(px, py)) set(i, AVATAR_MATERIAL.SKIN, px < 31 ? 3 : 2);
      // 前发
      if (bangs(px, py) || sideLock(px, py)) {
        // 天使环：头顶一道亮弧
        const ring = Math.abs(Math.hypot(px - 25.5, py - 22) - 13.2) < 1.1 && px < 34 && py < 15;
        const lower = py > 20;
        // 瀏海下半段比头顶亮一阶（受光、发丝薄），免得整片黑得像眼罩
        set(i, AVATAR_MATERIAL.HAIR, ring ? 4 : sideLock(px, py) ? (px > 31 ? 2 : 3) : lower && px < 28.5 ? 4 : 3);
      }
    }
  }
  // 瀏海在额头上投下一列阴影
  for (let x = 0; x < S; x++) for (let y = 1; y < S; y++) {
    const i = y * S + x;
    if (material[i] === AVATAR_MATERIAL.SKIN && material[i - S] === AVATAR_MATERIAL.HAIR && y < 30) tone[i] = Math.max(1, tone[i] - 1);
  }
  // 发丝：前发上几道暗线（从发际往尖端）
  const strands = [[14, 12, 14.4, 26], [16.4, 10, 16.4, 21], [18.6, 10, 18.6, 27], [20.6, 9, 20.6, 21.5], [22.8, 9, 22.8, 27], [24.8, 9, 24.8, 21.5], [26.8, 10, 26.8, 26]];
  for (const [x0, y0, x1, y1] of strands) {
    for (let t = 0; t <= 1; t += 0.05) {
      const x = Math.round(x0 + (x1 - x0) * t);
      const y = Math.round(y0 + (y1 - y0) * t);
      const i = y * S + x;
      if (material[i] === AVATAR_MATERIAL.HAIR && tone[i] >= 3 && t > 0.3) tone[i] = 3 - (t > 0.7 ? 0 : 1) + (tone[i] === 4 ? 0 : 0);
    }
  }
  return { material, tone, landmarks: AVATAR_LANDMARKS };
}

/** 表情部件的锚点（格） */
export const AVATAR_LANDMARKS = Object.freeze({
  mouth: [14, 30], // 嘴的中心
  brow: [19, 20], // 近侧的眉（画在瀏海上，ACG 透过瀏海看得到眉的画法）
  browFar: [13, 20], // 远侧的眉，只露一小段
  lid: [18, 26], // 瀏海下缘露出眼睑线的位置
  cheek: [19, 28], // 红晕
  temple: [28, 21], // 冷汗起点
  forehead: [12, 22],
});

// ---- 表情印章：[dx, dy, 颜色键]，颜色键见 paintAvatar ----
const L = 'line';
const D = 'mouthDark';
const T = 'teeth';
const G = 'tongue';
// 嘴在侧脸的前缘：dx 往右（往脸里）是嘴角
export const AVATAR_MOUTHS = Object.freeze({
  flat: [[0, 0, L], [1, 0, L], [2, 0, L]],
  slight: [[0, 0, L], [1, 0, D], [2, 0, L], [1, 1, L]],
  pant: [[0, -1, L], [1, -1, L], [0, 0, D], [1, 0, D], [2, 0, L], [0, 1, D], [1, 1, G], [2, 1, L], [1, 2, L]],
  yawn: [[0, -1, L], [1, -1, L], [2, -1, L], [0, 0, D], [1, 0, D], [2, 0, D], [3, 0, L], [0, 1, D], [1, 1, D], [2, 1, D], [3, 1, L], [0, 2, D], [1, 2, G], [2, 2, D], [1, 3, L], [2, 3, L]],
  biteLip: [[0, 0, L], [1, 0, L], [2, 0, L], [3, 0, L], [1, 1, T], [2, 1, T]],
  grit: [[0, -1, L], [1, -1, L], [2, -1, L], [0, 0, T], [1, 0, L], [2, 0, T], [3, 0, L], [0, 1, L], [1, 1, L], [2, 1, L]],
  frown: [[0, 0, L], [1, 0, L], [2, 0, L], [3, 1, L]],
  exhale: [[0, -1, L], [1, -1, L], [0, 0, D], [1, 0, D], [2, 0, L], [0, 1, D], [1, 1, D], [2, 1, L], [0, 2, L], [1, 2, L]],
  smileOpen: [[0, 0, D], [1, 0, D], [2, 0, D], [3, -1, L], [0, 1, D], [1, 1, G], [2, 1, L], [1, 2, L]],
});
// 眉：画在瀏海上（透过头发看得到），内端在左（靠鼻梁）、外端在右（太阳穴）
export const AVATAR_BROWS = Object.freeze({
  flat: [[-2, 0, 'brow'], [-1, -1, 'brow'], [0, -1, 'brow'], [1, -1, 'brow'], [2, 0, 'brow']],
  furrow: [[-2, 1, 'brow'], [-1, 0, 'brow'], [0, 0, 'brow'], [1, -1, 'brow'], [2, -1, 'brow']], // 内端压低：皱眉、忍痛
  troubled: [[-2, -1, 'brow'], [-1, -1, 'brow'], [0, 0, 'brow'], [1, 0, 'brow'], [2, 1, 'brow']], // 内端上挑、外端下垂：八字眉
  droop: [[-2, 0, 'brow'], [-1, 0, 'brow'], [0, 0, 'brow'], [1, 1, 'brow'], [2, 1, 'brow']],
});
export const AVATAR_FAR_BROWS = Object.freeze({
  flat: [[0, 0, 'brow'], [1, 0, 'brow']],
  furrow: [[0, 0, 'brow'], [1, 1, 'brow']],
  troubled: [[0, 1, 'brow'], [1, 0, 'brow']],
  droop: [[0, 0, 'brow'], [1, 0, 'brow']],
});
export const AVATAR_LIDS = Object.freeze({
  none: [],
  half: [[-2, 0, L], [-1, 0, L], [0, 0, L], [1, 0, L], [2, 1, L], [-2, 1, 'lash']],
  closed: [[-2, 0, L], [-1, 1, L], [0, 1, L], [1, 1, L], [2, 0, L]],
});

/**
 * 上色：expression = { mouth, brow, lid, blush 0–3, sweat 0–2, drool, pale, tilt: [dx, dy] }
 * colors = { skin: 5 阶, hair: 4 阶, line, mouthDark, teeth, tongue, blush, sweat, sweatShine, drool }
 * 回传 RGBA（Uint8ClampedArray，48×48）
 */
export function paintAvatar(base, expression = {}, colors) {
  const out = new Uint8ClampedArray(S * S * 4);
  const hex = (h) => [1, 3, 5].map((k) => parseInt(h.slice(k, k + 2), 16));
  const mix = (a, b, t) => a.map((v, k) => Math.round(v + (b[k] - v) * t));
  const [tx, ty] = expression.tilt || [0, 0];
  const skin = colors.skin.map(hex);
  const pale = clamp(expression.pale || 0, 0, 1);
  const skinAt = (t) => (pale ? mix(skin[t], [236, 230, 232], 0.35 * pale) : skin[t]);
  const hair = colors.hair.map(hex);
  const put = (x, y, rgb) => { if (x < 0 || y < 0 || x >= S || y >= S) return; const i = (y * S + x) * 4; out[i] = rgb[0]; out[i + 1] = rgb[1]; out[i + 2] = rgb[2]; out[i + 3] = 255; };
  const at = (x, y) => { const sx = x - tx; const sy = y - ty; if (sx < 0 || sy < 0 || sx >= S || sy >= S) return -1; return sy * S + sx; };
  const { material, tone } = base;
  // 底图＋外框（材质外缘的一圈用较深的颜色）
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = at(x, y);
    if (i < 0 || !material[i]) continue;
    const m = material[i];
    const sx = i % S;
    const sy = (i / S) | 0;
    const edge = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => { const nx = sx + dx; const ny = sy + dy; return nx < 0 || ny < 0 || nx >= S || ny >= S || !material[ny * S + nx]; });
    if (m === AVATAR_MATERIAL.HAIR) put(x, y, edge ? hair[0] : hair[tone[i] - 1] || hair[0]);
    else put(x, y, edge && sy < 44 ? hex(colors.line) : skinAt(tone[i]));
  }
  const stamp = (list, [ax, ay]) => {
    for (const [dx, dy, key] of list) {
      // 眉画在瀏海上：用比发色亮的一笔（像透出来的肤色），黑发上看得到
      // 浅色发（金、银）上改用深的一笔
      const light = (hair[2][0] * 0.299 + hair[2][1] * 0.587 + hair[2][2] * 0.114) > 120;
      const color = key === 'brow' ? (light ? mix(hair[0], skin[0], 0.4) : mix(hair[3], skin[2], 0.55)) : key === 'lash' ? hair[0] : hex(colors[key] || colors.line);
      put(ax + dx + tx, ay + dy + ty, color);
    }
  };
  const lm = AVATAR_LANDMARKS;
  // 红晕：颧骨上几道斜线，阶数越高越多、底色越粉
  const blush = clamp(expression.blush || 0, 0, 3);
  if (blush > 0) {
    const [cx, cy] = lm.cheek;
    const tint = hex(colors.blush);
    for (let y = cy - 1; y <= cy + 1 + (blush > 2 ? 1 : 0); y++) for (let x = cx - 2 - blush; x <= cx + 2; x++) {
      const i = at(x, y);
      if (i < 0 || material[i] !== AVATAR_MATERIAL.SKIN) continue;
      const cur = out.slice((y * S + x) * 4, (y * S + x) * 4 + 3);
      put(x, y, mix([...cur], tint, 0.25 + 0.15 * blush));
    }
    const lines = blush === 1 ? 2 : blush === 2 ? 3 : 4;
    const deep = mix(tint, hex(colors.line), 0.25);
  for (let k = 0; k < lines; k++) { const x = cx - 2 - blush + 2 * k; put(x + tx, cy + ty, deep); put(x + 1 + tx, cy - 1 + ty, deep); }
  }
  stamp(AVATAR_MOUTHS[expression.mouth || 'flat'] || AVATAR_MOUTHS.flat, lm.mouth);
  stamp(AVATAR_BROWS[expression.brow || 'flat'] || AVATAR_BROWS.flat, lm.brow);
  stamp(AVATAR_FAR_BROWS[expression.brow || 'flat'] || AVATAR_FAR_BROWS.flat, lm.browFar);
  stamp(AVATAR_LIDS[expression.lid || 'none'] || [], lm.lid);
  if (expression.drool) { const [mx, my] = lm.mouth; put(mx + 2 + tx, my + 2 + ty, hex(colors.drool)); put(mx + 2 + tx, my + 3 + ty, hex(colors.drool)); put(mx + 2 + tx, my + 4 + ty, hex(colors.sweatShine)); }
  // 汗：一滴 2×3，带一格高光
  const drops = [lm.temple, [lm.forehead[0] + 2, lm.forehead[1] - 6]].slice(0, clamp(expression.sweat || 0, 0, 2));
  for (const [sx, sy] of drops) {
    const y0 = sy + (expression.sweatFall || 0);
    put(sx + tx, y0 + ty, hex(colors.sweat));
    put(sx + tx, y0 + 1 + ty, hex(colors.sweat)); put(sx + 1 + tx, y0 + 1 + ty, hex(colors.sweat));
    put(sx + tx, y0 + 2 + ty, hex(colors.sweat)); put(sx + 1 + tx, y0 + 2 + ty, hex(colors.sweatShine));
  }
  return out;
}

/** 预设的头像色（全彩、预设肤色、黑发）；上色的其余颜色 */
export const AVATAR_DEFAULT_COLORS = Object.freeze({
  hair: Object.freeze(['#0e0c12', '#1d1924', '#2e2938', '#4a4458']),
  mouthDark: '#5e2f35', teeth: '#f6f1e7', tongue: '#d4707a', blush: '#e0707a', sweat: '#a8d4ec', sweatShine: '#f2fbff', drool: '#cfe6f2',
});

/**
 * 发色色带：由一个基准色（中间亮度那一阶）生成 4 阶，最暗当外框。黑发的高光偏冷、带一点紫，
 * 浅色发（金、银）高光不超过 0.92 亮度，免得整片白掉。
 */
export function createAvatarHairRamp(base) {
  const hex = (h) => [1, 3, 5].map((k) => parseInt(h.slice(k, k + 2), 16) / 255);
  const toHex = (rgb) => `#${rgb.map((v) => Math.round(clamp(v, 0, 1) * 255).toString(16).padStart(2, '0')).join('')}`;
  const [r, g, b] = hex(base);
  const max = Math.max(r, g, b); const min = Math.min(r, g, b); const l = (max + min) / 2; const d = max - min;
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  let h = 0;
  if (d) h = (max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4) * 60;
  const hsl = (hh, ss, ll) => { const c = (1 - Math.abs(2 * ll - 1)) * ss; const hp = (((hh % 360) + 360) % 360) / 60; const x = c * (1 - Math.abs((hp % 2) - 1)); const [a, bb, cc] = hp < 1 ? [c, x, 0] : hp < 2 ? [x, c, 0] : hp < 3 ? [0, c, x] : hp < 4 ? [0, x, c] : hp < 5 ? [x, 0, c] : [c, 0, x]; const m = ll - c / 2; return toHex([a + m, bb + m, cc + m]); };
  const dark = l < 0.2;
  return [
    hsl(h, s, l * 0.4),
    hsl(h, s, l * 0.68),
    base.toLowerCase(),
    dark ? hsl(h + 15, Math.max(s, 0.12), l + 0.16) : hsl(h, s * 0.9, Math.min(0.92, l + 0.18 + 0.12 * (1 - l))),
  ];
}
/** 预设发色：黑（基准是中间那一阶） */
export const AVATAR_DEFAULT_HAIR = '#2e2938';
