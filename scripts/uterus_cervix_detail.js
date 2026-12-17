// v1.7.5 第五階段：宮頸局部放大鏡繪製模組（120×96 像素）
// 由 scripts/uterus_gestation.js 轉出 drawCervixDetail(ctx, layout, P, t) 供 uterus_render.js 呼叫。
// 只讀 layout 真實欄位（tract / womb / extensionSeal / pressureLevel / atony / fetuses / organs / gestationView），
// 嚴格不推測開指（layout 無 cervixOpen），不把黏液栓脫落畫成宮口全開，不畫持續見紅或假外漏。
// 所有色值皆自 P 透過 mixColor 推導，確保深淺色、專屬主題、單色螢幕與水墨筆觸皆自動適配。
import { organColors } from './uterus_organs.js';

export const CERVIX_DETAIL_CANVAS = Object.freeze({ width: 120, height: 96 });

const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

function hexToRgb(hex) {
  const value = String(hex || '').trim().replace('#', '');
  const full = value.length === 3 ? value.split('').map((c) => c + c).join('') : value;
  const n = Number.parseInt(full.slice(0, 6), 16);
  return Number.isFinite(n) ? [(n >> 16) & 255, (n >> 8) & 255, n & 255] : [0, 0, 0];
}

export function mixColor(from, to, ratio) {
  const r = clamp(Number(ratio) || 0, 0, 1);
  const a = hexToRgb(from);
  const b = hexToRgb(to);
  return `#${a.map((v, i) => Math.round(v * (1 - r) + b[i] * r).toString(16).padStart(2, '0')).join('')}`;
}

/**
 * 統一原位子宮圖與局部特寫的宮頸黏液栓四階段閾值：
 * - > 60：intact（完整）
 * - > 40：thinning（黏液增多／變薄垂絲）
 * - > 0 ：loosened（栓體鬆脫）
 * - <= 0：shed（脫落）
 */
export function getCervicalSealStage(seal) {
  if (seal == null || !Number.isFinite(Number(seal))) return null;
  const s = clamp(Number(seal), 0, 100);
  if (s > 60) return 'intact';
  if (s > 40) return 'thinning';
  if (s > 0) return 'loosened';
  return 'shed';
}

function makePen(ctx, P) {
  const px = (x, y, w = 1, h = 1, color = P.wall) => {
    const rw = Math.round(w);
    const rh = Math.round(h);
    if (rw <= 0 || rh <= 0) return;
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x), Math.round(y), rw, rh);
  };
  const hline = (x0, x1, y, color) => {
    const a = Math.round(Math.min(x0, x1));
    const b = Math.round(Math.max(x0, x1));
    px(a, Math.round(y), b - a + 1, 1, color);
  };
  const vline = (x, y0, y1, color) => {
    const a = Math.round(Math.min(y0, y1));
    const b = Math.round(Math.max(y0, y1));
    px(Math.round(x), a, 1, b - a + 1, color);
  };
  const line = (x0, y0, x1, y1, color) => {
    let a = Math.round(x0);
    let b = Math.round(y0);
    const c = Math.round(x1);
    const d = Math.round(y1);
    const dx = Math.abs(c - a);
    const dy = Math.abs(d - b);
    const sx = a < c ? 1 : -1;
    const sy = b < d ? 1 : -1;
    let err = dx - dy;
    ctx.fillStyle = color;
    for (;;) {
      ctx.fillRect(a, b, 1, 1);
      if (a === c && b === d) break;
      const e2 = err * 2;
      if (e2 > -dy) { err -= dy; a += sx; }
      if (e2 < dx) { err += dx; b += sy; }
    }
  };
  const ellipse = (cx, cy, rx, ry, color) => {
    const x0 = Math.floor(cx - rx);
    const x1 = Math.ceil(cx + rx);
    const y0 = Math.floor(cy - ry);
    const y1 = Math.ceil(cy + ry);
    ctx.fillStyle = color;
    for (let y = y0; y <= y1; y += 1) {
      for (let x = x0; x <= x1; x += 1) {
        const dx = (x + 0.5 - cx) / Math.max(0.5, rx);
        const dy = (y + 0.5 - cy) / Math.max(0.5, ry);
        if (dx * dx + dy * dy <= 1) ctx.fillRect(x, y, 1, 1);
      }
    }
  };
  return { px, hline, vline, line, ellipse };
}

/** 輕量水墨飛白／暈染處理（對齊 uterus_render.js，供 P.brush 啟用時維持畫風一致） */
function applyInkBrush(ctx, P, width, height) {
  let image;
  try {
    image = ctx.getImageData(0, 0, width, height);
  } catch {
    return;
  }
  const d = image.data;
  const lum = (i) => (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) / 255;
  const dark = new Uint8Array(width * height);
  for (let p = 0; p < width * height; p += 1) dark[p] = lum(p * 4) < 0.4 ? 1 : 0;
  const paper = hexToRgb(P.bg);
  const ink = hexToRgb(P.ink || P.wallDark);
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
        if (darkNeighbors < 4 && noise(x, y) < 0.18) {
          d[i] = Math.round(d[i] * 0.35 + paper[0] * 0.65);
          d[i + 1] = Math.round(d[i + 1] * 0.35 + paper[1] * 0.65);
          d[i + 2] = Math.round(d[i + 2] * 0.35 + paper[2] * 0.65);
        }
      } else if (darkNeighbors > 0 && noise(y, x) < 0.42) {
        const k = 0.10 * darkNeighbors;
        d[i] = Math.round(d[i] * (1 - k) + ink[0] * k);
        d[i + 1] = Math.round(d[i + 1] * (1 - k) + ink[1] * k);
        d[i + 2] = Math.round(d[i + 2] * (1 - k) + ink[2] * k);
      }
    }
  }
  ctx.putImageData(image, 0, 0);
}

/**
 * 計算宮頸局部幾何（只讀 layout.tract / layout.fetuses 真實欄位）：
 * - tract.neckLength (9 → 4) 真實決定宮頸管長短（孕晚期自然變短）
 * - 絕不從 stage 或 cervicalSeal === 0 推測開指寬度
 * - 僅當真實有胎兒 descent >= 1（已進入產道）時，管口才因胎體實際佔位而略寬
 */
function computeCervixGeometry(layout, width, height) {
  const cx = Math.floor(width / 2);
  const neckLenRaw = clamp(Number(layout?.tract?.neckLength ?? 7), 4, 9);
  const effaceT = clamp((9 - neckLenRaw) / 5, 0, 1); // 0=早中期長頸, 1=足月短頸
  const canalH = Math.round(32 - effaceT * 13);       // 32px → 19px
  const internalOsY = Math.round(24 + effaceT * 7);   // 24 → 31
  const externalOsY = internalOsY + canalH;           // 56 → 50

  const fetuses = Array.isArray(layout?.fetuses) ? layout.fetuses : [];
  const presenting = fetuses.find((f) => f?.presenting) || fetuses.find((f) => Number(f?.descent) >= 0) || null;
  const descent = presenting ? clamp(Number(presenting.descent ?? -2), -3, 3) : -2;
  const inCanal = descent >= 1;

  // 中性宮頸管半寬 7px（寬 15px 供四階段黏液栓清楚辨識）；不因 seal=0 而變寬。
  // 僅真實 descent >= 1（胎體已入產道）時依實際佔位拓寬。
  const canalHalfW = inCanal ? (descent >= 2 ? 12 : 10) : 7;
  const lipOuterHalfW = clamp(canalHalfW + 17 - Math.round(effaceT * 2), 21, 29);
  const vaultLoose = layout?.tract?.canalLoose ? 2 : 0;
  const vaultHalfW = clamp(lipOuterHalfW + 8 + vaultLoose, 29, 40);

  return {
    cx,
    width,
    height,
    effaceT,
    internalOsY,
    externalOsY,
    canalH,
    canalHalfW,
    lipOuterHalfW,
    vaultHalfW,
    presenting,
    descent,
    inCanal,
  };
}

/** 給定 y 回傳內腔／宮頸管／陰道穹窿的左右半寬（完全對稱平滑剖面） */
function lumenHalfWidthAt(y, g) {
  const { internalOsY, externalOsY, canalHalfW, vaultHalfW } = g;
  if (y < internalOsY) {
    // 宮腔下段漏斗：由內口往上柔弧張開
    const dy = internalOsY - y;
    const t = clamp(dy / Math.max(1, internalOsY - 4), 0, 1);
    return canalHalfW + Math.round((vaultHalfW + 5 - canalHalfW) * (t ** 0.72));
  }
  if (y <= externalOsY) {
    // 宮頸管核心：微弧雙腰造型（內外口微收、中段柔潤），不假造開指
    const u = (y - internalOsY) / Math.max(1, externalOsY - internalOsY);
    const bulge = Math.round(Math.sin(u * Math.PI) * 1.3);
    return canalHalfW + bulge;
  }
  // 陰道上段穹窿：繞過宮頸唇瓣後柔和收束往下
  const dy = y - externalOsY;
  if (dy <= 8) {
    const t = dy / 8;
    return canalHalfW + Math.round((vaultHalfW - canalHalfW) * Math.sin(t * Math.PI * 0.5));
  }
  const tailT = clamp((dy - 8) / Math.max(1, g.height - 6 - externalOsY), 0, 1);
  return Math.round(vaultHalfW - tailT * 7);
}

/** 繪製放大鏡底框、子宮下段、宮頸唇瓣與陰道上段剖面 */
function drawAnatomyBase(pen, g, layout, P, G) {
  const { cx, width, height, internalOsY, externalOsY, lipOuterHalfW, vaultHalfW } = g;
  const wallTone = layout?.pressureLevel >= 2
    ? mixColor(P.wall, P.wallTense, layout.pressureLevel === 3 ? 0.55 : 0.28)
    : P.wall;
  const liningTone = P.lining || P.wallLight;
  const wallOuter = P.wallDark;
  const muscleShade = mixColor(wallTone, P.wallDark, 0.35);
  const muscleHi = P.wallLight;
  const cryptShade = mixColor(P.cavityDeep, P.wallDark, 0.32);

  // 1. 畫布底色與局部放大鏡極簡角標框
  pen.px(0, 0, width, height, P.bg);
  pen.px(2, 2, width - 4, height - 4, P.void);
  pen.px(3, 3, width - 6, height - 6, P.bg);

  // 2. 逐行繪製剖面肌層、內膜與內腔（柔弧過渡，貼近子宮主圖像素筆法）
  const neckWaistHW = Math.min(cx - 8, lipOuterHalfW + 1);
  for (let y = 4; y <= height - 5; y += 1) {
    const lumenHW = lumenHalfWidthAt(y, g);
    let outerHW;
    if (y < internalOsY + 2) {
      // 子宮下段肌肩：由上方向宮頸腰部柔弧收束，無生硬直角階梯
      const targetUpper = Math.min(cx - 8, lumenHW + 11);
      const blend = clamp((internalOsY + 2 - y) / 10, 0, 1);
      const smooth = blend * blend * (3 - 2 * blend);
      outerHW = Math.round(neckWaistHW + (targetUpper - neckWaistHW) * smooth);
    } else if (y <= externalOsY + 5) {
      // 宮頸厚實肌壁往陰道穹窿柔弧微張
      const t = clamp((y - (internalOsY + 2)) / Math.max(1, externalOsY + 5 - (internalOsY + 2)), 0, 1);
      const flare = Math.round((vaultHalfW + 8 - neckWaistHW) * (t * t));
      outerHW = Math.min(cx - 8, neckWaistHW + flare);
    } else {
      // 陰道側壁隨穹窿微收
      outerHW = Math.min(cx - 8, lumenHW + 9);
    }

    // 2a. 外框與肌壁本體
    pen.hline(cx - outerHW - 1, cx + outerHW + 1, y, P.frame);
    pen.hline(cx - outerHW, cx + outerHW, y, wallOuter);
    if (outerHW - 2 > lumenHW) {
      pen.hline(cx - outerHW + 2, cx + outerHW - 2, y, wallTone);
    }

    // 2b. 柔弧側穹窿凹槽（宮頸外唇兩側向上拱起的陰道穹窿弧袋）
    if (y >= externalOsY - 4 && y <= externalOsY + 5) {
      const fT = clamp((y - (externalOsY - 4)) / 9, 0, 1);
      // 唇瓣底緣圓弧收圓，側穹窿隨之圓潤張開
      const lipRound = y >= externalOsY ? Math.round(((y - externalOsY) / 5) ** 1.6 * 4) : 0;
      const fornixInner = Math.max(lumenHW + 5, lipOuterHalfW - 2 - lipRound);
      const fornixOuter = Math.min(outerHW - 4, Math.round(lipOuterHalfW + 1 + (vaultHalfW - lipOuterHalfW) * Math.sin(fT * Math.PI * 0.5)));
      if (fornixOuter > fornixInner) {
        pen.hline(cx - fornixOuter, cx - fornixInner, y, P.cavityDeep);
        pen.hline(cx + fornixInner, cx + fornixOuter, y, P.cavityDeep);
        // 側穹窿頂弧與唇瓣外弧描線
        pen.px(cx - fornixOuter, y, 1, 1, P.cavity);
        pen.px(cx + fornixOuter, y, 1, 1, P.cavity);
        pen.px(cx - fornixInner, y, 1, 1, liningTone);
        pen.px(cx + fornixInner, y, 1, 1, liningTone);
        if (y === externalOsY - 4) {
          pen.hline(cx - fornixOuter + 1, cx - fornixInner - 1, y, P.cavity);
          pen.hline(cx + fornixInner + 1, cx + fornixOuter - 1, y, P.cavity);
        }
      }
    }

    // 2c. 肌壁內側亮邊與皺襞質感
    if (y >= internalOsY && y <= externalOsY) {
      const hiX = lumenHW + 4;
      if (hiX < outerHW - 4) {
        pen.px(cx - hiX - 1, y, 2, 1, muscleHi);
        pen.px(cx + hiX, y, 2, 1, muscleHi);
      }
      pen.px(cx - outerHW + 2, y, 2, 1, muscleShade);
      pen.px(cx + outerHW - 3, y, 2, 1, muscleShade);
    } else if (y > externalOsY + 6) {
      const fold = (y - externalOsY) % 4 === 0;
      pen.px(cx - lumenHW - 4, y, 2, 1, fold ? muscleHi : muscleShade);
      pen.px(cx + lumenHW + 3, y, 2, 1, fold ? muscleHi : muscleShade);
    } else if (y < internalOsY - 2) {
      pen.px(cx - lumenHW - 4, y, 2, 1, muscleHi);
      pen.px(cx + lumenHW + 3, y, 2, 1, muscleHi);
    }

    // 2d. 黏膜內緣（lining）
    pen.px(cx - lumenHW - 2, y, 2, 1, liningTone);
    pen.px(cx + lumenHW + 1, y, 2, 1, liningTone);

    // 2e. 內腔與宮頸管心（cavityDeep + 兩側 cavity 柔邊）
    pen.hline(cx - lumenHW, cx + lumenHW, y, P.cavityDeep);
    if (lumenHW >= 3) {
      pen.px(cx - lumenHW, y, 1, 1, P.cavity);
      pen.px(cx + lumenHW, y, 1, 1, P.cavity);
    }

    // 2f. 宮頸管內壁黏膜腺褶（plical folds，每 4px 朝中軸斜向微凹，增加解剖真實感）
    if (y >= internalOsY + 2 && y <= externalOsY - 2 && (y - internalOsY) % 4 === 0) {
      pen.px(cx - lumenHW + 1, y, 1, 1, cryptShade);
      pen.px(cx + lumenHW - 1, y, 1, 1, cryptShade);
      pen.px(cx - lumenHW - 1, y, 1, 1, P.wallDark);
      pen.px(cx + lumenHW + 1, y, 1, 1, P.wallDark);
    }
  }

  // 3. 宮頸外口圓潤唇瓣（兩側探入穹窿的柔弧肌唇，帶內緣高光與底弧收邊）
  const lipRx = Math.max(4, Math.floor((lipOuterHalfW - g.canalHalfW - 2) * 0.5));
  const lipCy = externalOsY + 1;
  const lipLx = cx - g.canalHalfW - lipRx - 1;
  const lipRxPos = cx + g.canalHalfW + lipRx + 1;
  for (const lx of [lipLx, lipRxPos]) {
    pen.ellipse(lx, lipCy + 1, lipRx, 4, wallOuter);
    pen.ellipse(lx, lipCy, lipRx - 1, 3, wallTone);
    pen.hline(lx - Math.max(1, lipRx - 2), lx + Math.max(1, lipRx - 2), lipCy - 1, muscleHi);
    pen.hline(lx - Math.max(1, lipRx - 2), lx + Math.max(1, lipRx - 2), lipCy + 2, liningTone);
  }
  // 重新淨化宮頸外口中央通道像素，避免左右唇瓣邊緣侵入管心
  for (let y = externalOsY - 2; y <= externalOsY + 5; y += 1) {
    const hw = Math.min(g.canalHalfW, lumenHalfWidthAt(y, g));
    pen.hline(cx - hw, cx + hw, y, P.cavityDeep);
    pen.px(cx - hw, y, 1, 1, P.cavity);
    pen.px(cx + hw, y, 1, 1, P.cavity);
  }

  // 4. 子宮乏力細紋（若有 atony > 0，僅畫於上方子宮肌肩，維持與主圖一致語彙）
  const atony = clamp(Number(layout?.atony) || 0, 0, 9);
  if (atony > 0) {
    const striae = mixColor(wallTone, P.wallDark, 0.42);
    const lines = Math.min(3, Math.ceil(atony / 3));
    for (let i = 0; i < lines; i += 1) {
      const sy = 9 + i * 4;
      const hw = lumenHalfWidthAt(sy, g) + 6;
      pen.px(cx - hw, sy, 3, 1, striae);
      pen.px(cx + hw - 2, sy, 3, 1, striae);
    }
  }

  // 5. 放大鏡四角取景準星與右側微刻度
  const tickColor = P.tick || P.wallDark;
  for (const [bx, sx] of [[4, 1], [width - 5, -1]]) {
    for (const [by, sy] of [[4, 1], [height - 5, -1]]) {
      pen.px(bx, by, sx > 0 ? 5 : 1, 1, tickColor);
      if (sx < 0) pen.px(bx - 4, by, 5, 1, tickColor);
      pen.px(bx, sy > 0 ? by : by - 4, 1, 5, tickColor);
    }
  }
  for (let i = 0; i < 6; i += 1) {
    const ty = 18 + i * 11;
    const len = i % 2 === 0 ? 4 : 2;
    pen.px(width - 6 - len, ty, len, 1, tickColor);
  }

  // 6. 上下內腔微紋理（不喧賓奪主）
  for (let y = 7; y < internalOsY - 2; y += 4) {
    const hw = lumenHalfWidthAt(y, g) - 3;
    for (let x = cx - hw; x <= cx + hw; x += 6) {
      if ((x + y) % 5 === 0) pen.px(x, y, 1, 1, P.cavity);
    }
  }
  for (let y = externalOsY + 12; y <= height - 8; y += 5) {
    const hw = lumenHalfWidthAt(y, g) - 4;
    for (let x = cx - hw; x <= cx + hw; x += 7) {
      if ((x * 3 + y) % 4 === 0) pen.px(x, y, 1, 1, G.lightCavity ? P.cavity : P.cavity);
    }
  }
}

/** 繪製子宮下段真實上下文（壁面掛乳、下方羊膜囊弧、先露胎極／前置器官；完全讀自 layout） */
function drawUpperCavityContext(pen, g, layout, P, G, t) {
  const { cx, internalOsY, externalOsY, canalHalfW, presenting, descent, inCanal } = g;
  const view = layout?.gestationView;
  const pools = Array.isArray(view?.pools) ? view.pools : [];
  const milkPool = pools.find((p) => p?.medium === 'uterineMilk' && (Number(p.volumeMl) || 0) > 0) || null;
  const sacPool = pools.find((p) => (p?.medium === 'amniotic' || p?.medium === 'symbiotic') && (Number(p.volumeMl) || 0) > 0) || null;
  const phase = t > 0 ? Math.floor(t / 900) % 4 : 0;

  // 1. 宮壁掛壁子宮乳（貼附於上方宮腔下段內壁，中央留空間，絕不誤畫進封閉卵／羊膜）
  if (milkPool) {
    const ratio = milkPool.ratio == null ? 1 : clamp(Number(milkPool.ratio), 0.1, 2);
    const sparse = ratio < 0.48;
    const thick = sparse ? 2 : clamp(Math.round(2 + ratio * 2), 2, 5);
    for (let y = 5; y <= internalOsY - 1; y += 1) {
      const hw = lumenHalfWidthAt(y, g);
      if (hw < 4) continue;
      for (const side of [-1, 1]) {
        const wave = Math.round(Math.sin(y * 0.45 + (side < 0 ? 0 : 1.7)) * 0.7);
        const w = Math.max(1, thick + wave);
        for (let d = 0; d < w; d += 1) {
          if (sparse && (y + d * 3) % 3 === 0) continue;
          const x = side < 0 ? cx - hw + d : cx + hw - d;
          const isRim = d === w - 1;
          const color = G.lightCavity
            ? (isRim ? ((y + phase) % 4 === 0 ? G.milkDropRim : G.milkMeniscus) : (d === 0 ? G.milkCream : G.milkBody))
            : (isRim ? ((y + phase) % 3 === 0 ? G.milkDrop : G.milkMeniscus) : (d === 0 ? G.milkBody : G.milkCream));
          pen.px(x, y, 1, 1, color);
        }
      }
    }
    // 淺乳液在內口上方彎弧處輕積 2px（止步於內口，不越過完整黏液栓）
    const poolY = internalOsY - 2;
    const poolHW = Math.max(2, lumenHalfWidthAt(poolY, g) - 1);
    for (let x = cx - poolHW; x <= cx + poolHW; x += 1) {
      if (sparse && (x % 2 === 0)) continue;
      pen.px(x, poolY, 1, 2, G.lightCavity ? G.milkCream : G.milkBody);
      if ((x + phase) % 4 === 0) pen.px(x, poolY - 1, 1, 1, G.milkMeniscus);
    }
  }

  // 2. 下方羊膜囊／共生囊弧（若有羊水或共生池且非純子宮乳）
  if (sacPool) {
    const isSym = sacPool.medium === 'symbiotic';
    const ruptured = Boolean(sacPool.ruptured);
    const ratio = sacPool.ratio == null ? 1 : clamp(Number(sacPool.ratio), 0, 2);
    const tintBase = G.lightCavity ? P.cavity : P.cavityDeep;
    const anchor = isSym ? (P.organCore || P.water) : P.water;
    const fill = mixColor(tintBase, anchor, clamp(0.18 + ratio * 0.22, 0.16, 0.56));
    const rim = ruptured
      ? (isSym ? G.symbioticDim : G.amnioticRimThin)
      : (isSym ? G.symbioticRim : G.amnioticRim);
    const domeBottomY = internalOsY - 2;
    const domeRx = Math.max(10, lumenHalfWidthAt(8, g) - 4);
    const domeRy = Math.max(8, domeBottomY - 4);
    const domeCy = domeBottomY - domeRy;

    for (let y = 5; y <= domeBottomY; y += 1) {
      const hw = lumenHalfWidthAt(y, g) - 1;
      for (let x = cx - hw; x <= cx + hw; x += 1) {
        const dx = (x + 0.5 - cx) / domeRx;
        const dy = (y + 0.5 - domeCy) / domeRy;
        const d2 = dx * dx + dy * dy;
        if (d2 > 1) continue;
        // 破膜時下弧中央留出明顯裂口
        const isEdge = d2 > 0.84;
        if (ruptured && y >= domeBottomY - 3 && Math.abs(x - cx) <= 5) continue;
        if (isEdge) {
          if (ruptured && (x + y) % 3 === 0) continue;
          pen.px(x, y, 1, 1, rim);
        } else {
          if (isSym && (x * 7 + y * 13) % 19 === 0) pen.px(x, y, 1, 1, G.symbioticMote);
          else pen.px(x, y, 1, 1, fill);
        }
      }
    }
    // 破膜時下緣兩側外翻殘膜角
    if (ruptured) {
      pen.px(cx - 6, domeBottomY, 2, 1, rim);
      pen.px(cx - 7, domeBottomY + 1, 1, 1, rim);
      pen.px(cx + 5, domeBottomY, 2, 1, rim);
      pen.px(cx + 7, domeBottomY + 1, 1, 1, rim);
    }
  }

  // 3. 前置胎盤／前置共生核覆蓋內口提示（僅讀真實 layout.obstruction）
  const obsType = layout?.obstruction?.type;
  if (obsType === 'placenta_previa' || obsType === 'core_previa') {
    const C = organColors(P, mixColor);
    const isCore = obsType === 'core_previa';
    const py = internalOsY - 4;
    pen.ellipse(cx, py, 12, 4, isCore ? C.amorphous : C.placentaDeep);
    pen.ellipse(cx, py, 10, 3, isCore ? C.amorphousRim : C.placenta);
    pen.px(cx - 5, py, 3, 1, isCore ? C.amorphousNode : C.vessel);
    pen.px(cx + 2, py - 1, 3, 1, isCore ? C.amorphousLight : C.vessel);
    return;
  }

  // 4. 先露極真實輪廓（入盆 descent=0 輕抵內口上方；入產道 descent>=1 實質下探管內）
  if (presenting && descent >= 0) {
    const isEgg = presenting.embryoType === '卵生' || (presenting.embryoType === '胎转卵生' && presenting.sprite?.type === '卵生');
    const poleFill = isEgg ? P.egg : P.fetus;
    const poleHi = isEgg ? P.shine : P.fetusLight;
    const poleRim = isEgg ? P.eggShade : P.wallDark;
    const poleRx = inCanal ? Math.max(6, canalHalfW - 2) : 11;
    const poleRy = inCanal ? 12 : 8;
    const poleCy = inCanal
      ? clamp(internalOsY + (descent >= 2 ? Math.round((externalOsY - internalOsY) * 0.65) : 4), internalOsY + 2, externalOsY - 2)
      : internalOsY - 7;

    // 僅繪製在上方宮腔／管心範圍內
    for (let y = Math.max(5, poleCy - poleRy); y <= Math.min(externalOsY + 2, poleCy + poleRy); y += 1) {
      const maxHW = lumenHalfWidthAt(y, g) - 1;
      for (let x = cx - Math.min(maxHW, poleRx); x <= cx + Math.min(maxHW, poleRx); x += 1) {
        const dx = (x + 0.5 - cx) / poleRx;
        const dy = (y + 0.5 - poleCy) / poleRy;
        const d2 = dx * dx + dy * dy;
        if (d2 > 1) continue;
        if (d2 > 0.78) pen.px(x, y, 1, 1, poleRim);
        else if (dx < -0.15 && dy < 0.1 && d2 > 0.25) pen.px(x, y, 1, 1, poleHi);
        else pen.px(x, y, 1, 1, poleFill);
      }
    }
  }
}

/**
 * 繪製四階段宮頸黏液栓（局部放大鏡核心主角）：
 * - intact   (>60)：飽滿凝膠完整封住整段宮頸管，雙端圓潤微光，外口以下陰道乾爽無垂絲
 * - thinning (>40)：栓體明顯變薄內凹、拉長並自外口垂下 2–3 條細韌透明黏液絲（無血絲、不滴落底緣）
 * - loosened (>0) ：中軸裂開顯露管腔空隙，主栓偏側脫滑半懸於外口、一側殘留細絲牽連，對側留小片殘塊（無持續見紅血絲、無假水滴）
 * - shed     (0)  ：管心完全淨空，僅內外口唇邊偶留 1px 微弱殘跡，絕不假裝宮口全開
 */
function drawCervixDetailPlug(pen, g, seal, P, G, t) {
  const stage = getCervicalSealStage(seal);
  if (!stage) return;
  const { cx, internalOsY, externalOsY, canalH, canalHalfW } = g;
  const s = clamp(Number(seal), 0, 100);
  const sway = t > 0 ? Math.round(Math.sin(t / 920)) : 0;
  const slowBob = t > 0 ? Math.round(Math.sin(t / 1150) * 0.65) : 0;

  // 放大鏡專用凝膠層次色（全自 P / G 派生，深淺與單色主題皆清楚分層）
  const gelCore = G.mucusBody;
  const gelEdge = G.mucusShade;
  const gelGloss = G.mucusShine;
  const gelSoft = mixColor(G.mucusBody, P.cavityDeep, G.lightCavity ? 0.22 : 0.34);
  const strand = G.mucusThread;

  if (stage === 'intact') {
    // 1. 完整：由內口直達外口的飽滿凝膠封栓（完整貼合左右管壁，毫無裂縫）
    const topY = internalOsY + 1;
    const botY = externalOsY - 1;
    const midY = Math.round((topY + botY) / 2);
    for (let y = topY; y <= botY; y += 1) {
      const hw = Math.max(3, lumenHalfWidthAt(y, g) - 1);
      const isTop = y === topY;
      const isBot = y === botY;
      const span = isTop || isBot ? Math.max(2, hw - 1) : hw;
      for (let x = cx - span; x <= cx + span; x += 1) {
        const edgeX = x === cx - span || x === cx + span;
        if (isTop || isBot || edgeX) {
          pen.px(x, y, 1, 1, isTop ? gelGloss : gelEdge);
        } else if (x < cx - 1 && y < midY && (x + y) % 2 === 0) {
          pen.px(x, y, 1, 1, gelGloss);
        } else if (y > midY + 2 && (x + y) % 3 === 0) {
          pen.px(x, y, 1, 1, gelSoft);
        } else {
          pen.px(x, y, 1, 1, gelCore);
        }
      }
    }
    // 頂部與左側高光凝膠光弧＋外口圓底封弧
    pen.hline(cx - Math.max(2, canalHalfW - 3), cx + Math.max(1, canalHalfW - 4), topY + 2, gelGloss);
    pen.vline(cx - Math.max(2, canalHalfW - 3), topY + 2, Math.min(botY - 2, topY + 7), gelGloss);
    // 細微氣泡點展現黏稠凝膠感
    if (canalH >= 18) {
      pen.px(cx + 2, midY - 2, 2, 2, gelGloss);
      pen.px(cx + 3, midY - 1, 1, 1, gelCore);
      pen.px(cx - 2, midY + 3, 1, 1, gelGloss);
    }
    return;
  }

  if (stage === 'thinning') {
    // 2. 黏液增多／變薄垂絲：栓體明顯收薄成上下收凹的柔弧膜層，並自外口懸垂 2–3 條拉長黏液絲
    const thinFrac = clamp((s - 40) / 20, 0, 1); // 0=接近40較薄, 1=接近60稍厚
    const bandH = Math.max(5, Math.round(canalH * (0.34 + thinFrac * 0.16)));
    const topY = internalOsY + Math.round((canalH - bandH) * 0.45);
    const botY = Math.min(externalOsY, topY + bandH);

    for (let y = topY; y <= botY; y += 1) {
      const hw = Math.max(3, lumenHalfWidthAt(y, g) - 1);
      // 上下邊緣朝中央內凹，呈現栓體被拉薄變軟的輪廓
      const ny = (y - topY) / Math.max(1, botY - topY);
      for (let x = cx - hw; x <= cx + hw; x += 1) {
        const nx = Math.abs(x - cx) / Math.max(1, hw);
        // 靠中軸最薄、靠兩壁稍厚
        const pinch = (1 - nx) * 0.28;
        if (ny < pinch || ny > 1 - pinch * 0.8) continue;
        const isEdge = x === cx - hw || x === cx + hw || ny < pinch + 0.18 || ny > 1 - pinch * 0.8 - 0.18;
        if (isEdge) {
          pen.px(x, y, 1, 1, ny < 0.35 ? gelGloss : gelEdge);
        } else if (nx < 0.35 && (x + y) % 2 === 0) {
          pen.px(x, y, 1, 1, gelSoft);
        } else {
          pen.px(x, y, 1, 1, gelCore);
        }
      }
    }

    // 自變薄下緣垂入陰道穹窿的 3 條細黏液絲（嚴格止於穹窿中上段，無血絲、無外口漏滴）
    const threads = [
      { ox: -3, len: 10, phaseBias: 0 },
      { ox: 0, len: 15, phaseBias: 1 },
      { ox: 3, len: 8, phaseBias: -1 },
    ];
    for (const tr of threads) {
      const startY = botY;
      const endY = Math.min(g.height - 16, externalOsY + tr.len);
      for (let y = startY; y <= endY; y += 1) {
        const p = (y - startY) / Math.max(1, endY - startY);
        const curve = Math.round(Math.sin(p * Math.PI * 1.1 + tr.phaseBias) * (p > 0.25 ? 1 : 0)) + (p > 0.55 ? sway : 0);
        const x = cx + tr.ox + curve;
        pen.px(x, y, 1, 1, p > 0.78 ? gelGloss : strand);
      }
      // 黏液絲末梢 2×2 圓潤凝膠小垂珠（黏稠懸垂，非下落水滴）
      const tipX = cx + tr.ox + sway;
      pen.px(tipX, endY, 2, 2, gelEdge);
      pen.px(tipX, endY, 1, 1, gelGloss);
    }
    return;
  }

  if (stage === 'loosened') {
    // 3. 栓體鬆脫：栓體已從中軸與右側撕裂分離、明顯見縫；主團偏左滑落半懸於外口，嚴格無血絲（避免持續見紅）
    const slipShift = Math.round((1 - s / 40) * 5) + slowBob;
    const clumpCx = cx - Math.max(2, Math.round(canalHalfW * 0.42));
    const clumpCy = clamp(externalOsY + 1 + slipShift, internalOsY + 6, g.height - 20);
    const clumpRx = Math.max(3, Math.round(canalHalfW * 0.62));
    const clumpRy = 5;

    // 3a. 偏側脫滑的主栓團（不規則凝膠塊，清楚偏離中軸露出開放縫隙）
    for (let y = clumpCy - clumpRy; y <= clumpCy + clumpRy; y += 1) {
      for (let x = clumpCx - clumpRx; x <= clumpCx + clumpRx; x += 1) {
        const dx = (x + 0.5 - clumpCx) / clumpRx;
        const dy = (y + 0.5 - clumpCy) / clumpRy;
        const d2 = dx * dx + dy * dy;
        if (d2 > 1) continue;
        if (d2 > 0.68) pen.px(x, y, 1, 1, dy < 0 ? gelGloss : gelEdge);
        else if (dx < 0 && dy < 0) pen.px(x, y, 1, 1, gelGloss);
        else pen.px(x, y, 1, 1, (x + y) % 3 === 0 ? gelSoft : gelCore);
      }
    }

    // 3b. 一側牽連黏液細絲（由左側管壁內緣拉至滑落主團）
    const anchorX = cx - canalHalfW + 1;
    const anchorY = Math.max(internalOsY + 3, externalOsY - Math.round(canalH * 0.45));
    pen.line(anchorX, anchorY, clumpCx - 1, clumpCy - clumpRy + 1, strand);
    pen.line(anchorX + 1, anchorY + 2, clumpCx + 1, clumpCy - clumpRy + 1, gelSoft);

    // 3c. 對側管壁殘留一小片已脫開的黏液碎塊（與主團之間留出清晰深色裂隙！）
    const rightX = cx + canalHalfW - 2;
    const rightY = Math.round((internalOsY + externalOsY) * 0.52);
    pen.px(rightX - 1, rightY - 2, 3, 5, gelEdge);
    pen.px(rightX - 1, rightY - 1, 2, 3, gelCore);
    pen.px(rightX - 1, rightY - 1, 1, 1, gelGloss);

    // 3d. 主團底部一條短短拉斷的黏液尾絲（止於穹窿中段，絕不拉到底緣成假外漏）
    const tailEnd = Math.min(g.height - 15, clumpCy + clumpRy + 5);
    pen.line(clumpCx, clumpCy + clumpRy, clumpCx + sway, tailEnd, strand);
    pen.px(clumpCx + sway, tailEnd, 1, 1, gelGloss);
    return;
  }

  // 4. shed (seal === 0)：黏液栓完全脫落，整段宮頸管乾爽淨空（僅唇邊偶見極微弱 1px 黏膜殘跡）
  pen.px(cx - canalHalfW + 1, externalOsY - 2, 1, 2, gelEdge);
  pen.px(cx + canalHalfW - 1, externalOsY - 1, 1, 1, gelEdge);
  pen.px(cx - canalHalfW + 2, externalOsY + 1, 1, 1, strand);
}

/**
 * 繪製延產晶鎖（layout.extensionSeal === true）：
 * 獨立於黏液栓與開指！採雙唇外夾晶條＋左右與外口三顆稜晶，中央留透窗以便同時辨識管內黏液栓狀態。
 */
function drawDetailExtensionSeal(pen, g, P, t) {
  const { cx, internalOsY, externalOsY, canalHalfW, lipOuterHalfW } = g;
  const barY = Math.round((internalOsY + externalOsY) * 0.5) + 1;
  const span = lipOuterHalfW + 3;
  const sparkle = t > 0 && Math.floor(t / 700) % 2 === 0;
  const crystal = P.water;
  const crystalHi = P.waterLight;
  const crystalEdge = mixColor(P.water, P.frame, 0.42);

  // 左右外夾晶臂（從外唇夾至管緣，中央管心改以纖細單線虛橋跨越，保留下方黏液栓可視度）
  for (const side of [-1, 1]) {
    const xStart = side < 0 ? cx - span : cx + canalHalfW + 1;
    const xEnd = side < 0 ? cx - canalHalfW - 1 : cx + span;
    pen.hline(xStart, xEnd, barY - 2, crystalEdge);
    pen.hline(xStart, xEnd, barY - 1, crystal);
    pen.hline(xStart, xEnd, barY, crystalHi);
    pen.hline(xStart, xEnd, barY + 1, crystal);
    pen.hline(xStart, xEnd, barY + 2, crystalEdge);
  }
  // 橫跨管心的半透晶絲鎖橋（只佔 1px 細虛線，不蓋死後方的黏液栓）
  for (let x = cx - canalHalfW; x <= cx + canalHalfW; x += 2) {
    pen.px(x, barY, 1, 1, crystalHi);
    if ((x - cx) % 4 === 0) pen.px(x, barY - 1, 1, 1, crystal);
  }

  // 三枚菱形晶釘（左唇、右唇與外口正下方外鎖）
  const studs = [
    { x: cx - Math.round((canalHalfW + span) * 0.52), y: barY },
    { x: cx + Math.round((canalHalfW + span) * 0.52), y: barY },
    { x: cx, y: externalOsY + 4 },
  ];
  for (const st of studs) {
    pen.px(st.x, st.y - 4, 1, 9, crystalEdge);
    pen.px(st.x - 1, st.y - 3, 3, 7, crystal);
    pen.px(st.x - 2, st.y - 2, 5, 5, crystal);
    pen.px(st.x - 3, st.y - 1, 7, 3, crystalEdge);
    pen.px(st.x - 2, st.y - 1, 5, 3, crystal);
    pen.px(st.x - 1, st.y - 2, 3, 4, crystalHi);
    pen.px(st.x, st.y - 3, 1, 2, sparkle ? P.shine : crystalHi);
  }
  // 兩側外口斜向晶紋連往外口主晶鎖
  pen.line(cx - canalHalfW - 2, barY + 2, cx - 3, externalOsY + 3, crystal);
  pen.line(cx + canalHalfW + 2, barY + 2, cx + 3, externalOsY + 3, crystal);
}

/** 僅在真實存在破水或鬆脫宮腔乳外漏時，於穹窿畫出對應介質滴珠（絕不製造假外漏） */
function drawDetailTrueLeak(pen, g, layout, G, t) {
  const view = layout?.gestationView;
  if (!view || !Array.isArray(view.pools) || layout.extensionSeal) return;
  const seal = view.cervicalSeal == null ? 100 : clamp(Number(view.cervicalSeal), 0, 100);
  const leaks = [];
  for (const pool of view.pools) {
    const vol = Math.max(0, Number(pool?.volumeMl) || 0);
    if (vol <= 0) continue;
    if ((pool.medium === 'amniotic' || pool.medium === 'symbiotic') && pool.ruptured) {
      leaks.push(pool.medium);
    } else if (pool.medium === 'uterineMilk' && seal < 60) {
      leaks.push('uterineMilk');
    }
  }
  if (leaks.length === 0) return;

  const { cx, externalOsY, height } = g;
  const startY = externalOsY + 3;
  const endY = height - 7;
  leaks.forEach((medium, idx) => {
    const isMilk = medium === 'uterineMilk';
    const isSym = medium === 'symbiotic';
    const period = isMilk ? 3000 : 2100;
    const xBase = leaks.length > 1 ? (idx === 0 ? cx - 4 : cx + 4) : cx + 3;
    const count = 3;
    for (let i = 0; i < count; i += 1) {
      const p = (((t > 0 ? t : 0) / period) + i / count + idx * 0.25) % 1;
      const y = Math.round(startY + (endY - startY) * p);
      const x = xBase + (i % 2 === 0 ? 0 : (idx % 2 === 0 ? -2 : 2));
      if (isMilk) {
        pen.px(x - 1, y, 3, 3, G.milkDropRim);
        pen.px(x, y, 2, 2, G.milkCream);
        pen.px(x, y, 1, 1, G.milkDrop);
      } else if (isSym) {
        pen.px(x, y, 2, 3, G.symbioticRim);
        pen.px(x, y, 1, 1, G.symbioticMote);
      } else {
        pen.px(x, y, 2, 4, G.amnioticDropShade);
        pen.px(x, y, 1, 3, G.amnioticDrop);
      }
    }
  });
}

/**
 * 繪製 120×96 像素宮頸局部放大鏡（由 uterus_gestation.js 轉出 drawCervixDetail(ctx, layout, P, t) 供 uterus_render.js 呼叫）。
 * @param {CanvasRenderingContext2D} ctx - 120×96 畫布的 2D context
 * @param {object} layout - computeUterusLayout() 產出的真實版面物件
 * @param {object} P - getUterusPalette() 產出的主題色表
 * @param {number} [t=0] - 沿用主圖動畫時間（毫秒；靜態模式為 0）
 * @param {Function} [resolveGestationColors] - 由 uterus_gestation.js 傳入的 gestationColors 函式（避免循環依賴）
 */
export function renderCervixDetail(ctx, layout, P, t = 0, resolveGestationColors = null) {
  if (!ctx || !P) return;
  const width = Math.max(1, Math.round(ctx.canvas?.width || CERVIX_DETAIL_CANVAS.width));
  const height = Math.max(1, Math.round(ctx.canvas?.height || CERVIX_DETAIL_CANVAS.height));
  const time = Number.isFinite(Number(t)) && Number(t) > 0 ? Number(t) : 0;

  ctx.save();
  if ('imageSmoothingEnabled' in ctx) ctx.imageSmoothingEnabled = false;
  // 若外部畫布尺寸異於 120×96，仍按 120×96 邏輯像素空間縮放，避免裁切
  const logicW = CERVIX_DETAIL_CANVAS.width;
  const logicH = CERVIX_DETAIL_CANVAS.height;
  if (width !== logicW || height !== logicH) {
    ctx.scale(width / logicW, height / logicH);
  }

  const pen = makePen(ctx, P);
  const G = typeof resolveGestationColors === 'function'
    ? resolveGestationColors(P, mixColor)
    : {
      lightCavity: false,
      milkDeep: P.eggShade,
      milkBody: P.egg,
      milkCream: P.egg,
      milkMeniscus: P.shine,
      milkDrop: P.shine,
      milkDropRim: P.wallDark,
      amnioticRim: P.water,
      amnioticRimThin: P.water,
      amnioticDrop: P.waterLight,
      amnioticDropShade: P.water,
      symbioticRim: P.organCore || P.water,
      symbioticDim: P.organCore || P.water,
      symbioticMote: P.shine,
      mucusBody: mixColor(P.lining || P.wallLight, P.egg, 0.48),
      mucusShade: mixColor(P.cavityDeep, P.eggShade, 0.52),
      mucusShine: mixColor(P.egg, P.shine, 0.55),
      mucusThread: mixColor(P.lining || P.wallLight, P.shine, 0.46),
    };
  const g = computeCervixGeometry(layout || {}, logicW, logicH);

  // 1. 放大鏡解剖底圖（宮腔下段＋宮頸管＋宮頸唇瓣＋陰道上段穹窿）
  drawAnatomyBase(pen, g, layout || {}, P, G);
  // 2. 上方宮腔真實上下文（掛壁子宮乳、下段羊膜囊、先露極、前置器官）
  drawUpperCavityContext(pen, g, layout || {}, P, G, time);
  // 3. 四階段宮頸黏液栓（>60 完整／>40 變薄垂絲／>0 鬆脫無持續見紅／0 脫落淨空）
  const seal = layout?.gestationView?.cervicalSeal;
  if (seal != null) {
    drawCervixDetailPlug(pen, g, seal, P, G, time);
  }
  // 4. 延產晶鎖（獨立覆蓋於外唇與外口，保留管心透窗使黏液栓階段仍可辨）
  if (layout?.extensionSeal) {
    drawDetailExtensionSeal(pen, g, P, time);
  }
  // 5. 真實外漏滴珠（僅已破水或宮頸鬆脫子宮乳；絕不偽造外漏）
  drawDetailTrueLeak(pen, g, layout || {}, G, time);

  ctx.restore();

  if (P.brush) {
    applyInkBrush(ctx, P, width, height);
  }
}
