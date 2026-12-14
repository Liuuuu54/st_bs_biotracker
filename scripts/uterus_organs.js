// 供养器官图层（1.7.0）：胎盘、卵黄、不定型组织，以及从胎儿腹部拉向器官的活动脐带／卵黄柄／组织丝。
// 移植自已验证的预览（previews/nourishment/organs.js）：三轴座标 { side, height, face }，颜色全由 getUterusPalette() 推导。
// 器官资料由 uterus_layout.js 的 buildOrganViews 整理好（共用层级、份额、目前位置都已推导），这里只照着画。
// 图层：后壁器官与腔内器官在胎儿之前（beforeFetuses）；全部活动连线、前壁器官与挤占警示在胎儿之后（afterFetuses）。
import { isFetalForm } from './fetus_sprite.js';
import { wombRadius } from './uterus_layout.js';
import { getPreviaGrade, normalizeOrganPosition } from './nourishment.js';

const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

// 固定的偽隨機：像素質感與邊緣起伏不隨幀閃動
function hash01(x, y) {
  const v = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return v - Math.floor(v);
}

/** 判斷器官是否處於有效的外部擠壓（排除共用器官成員自己壓自己的防呆） */
function isEffectivelyCompressed(organ) {
  if (!organ?.compressedBy) return false;
  if (Array.isArray(organ.embryoIds) && organ.embryoIds.includes(organ.compressedBy)) return false;
  return true;
}

/** 取得有效的外部施壓胎座標（若 compressedBy 屬於本器官成員則回傳 null） */
function resolveCompressor(organ, fetusPositions) {
  if (!isEffectivelyCompressed(organ)) return null;
  return fetusPositions?.has(organ.compressedBy) ? fetusPositions.get(organ.compressedBy) : null;
}

/** 計算從目標中心指向施壓胎的 2D 單位方向向量（反映上下／左右／斜向交錯站位） */
function compressionAxis(fromX, fromY, compressor) {
  if (!compressor) return { nx: -1, ny: 0 };
  const dx = compressor.x - fromX;
  const dy = compressor.y - fromY;
  const len = Math.hypot(dx, dy);
  if (len < 0.5) return { nx: -1, ny: 0 };
  return { nx: dx / len, ny: dy / len };
}

/** 像素座標打包鍵（供快速查詢胎兒像素遮罩） */
function pxKey(x, y) {
  return ((x & 0x3ff) << 10) | (y & 0x3ff);
}

/**
 * 壓迫物（compressor）與被壓迫器官（organInside）之間的邊緣閃爍動畫：
 * 1. 若施壓胎像素輪廓與被壓器官直接相鄰／重疊，沿施壓胎外緣緊貼被壓器官的交界弧面畫 1px 閃爍亮邊（完全不蓋在胎兒臉上）。
 * 2. 若兩者之間有空隙（如相鄰兩顆蛋、卵黃囊或貼壁胎盤），沿被壓器官朝向施壓胎那一側的外輪廓弧面畫 1px 閃爍亮邊。
 * 動畫開啟（tick > 0）：每 ~320ms 在亮黃 → 黃紅交替 → 暗閃之間循環；靜態（tick === 0）畫清晰黃紅交替亮弧。
 */
function drawContactBlink(pen, P, tick, compressor, organInside, box, fallbackCenter = null) {
  const rim = [];
  const seen = new Set();
  const pushRim = (x, y) => {
    const k = pxKey(x, y);
    if (seen.has(k)) return;
    seen.add(k);
    rim.push([x, y]);
  };

  // 路徑 1：優先抓施壓胎外輪廓 1px 緊貼被壓器官的交界像素弧（最精準、貼合胎體曲線）
  if (compressor?.pixelMask?.size && Array.isArray(compressor.spritePoints) && organInside) {
    const cx0 = Math.round(compressor.x);
    const cy0 = Math.round(compressor.y);
    const mask = compressor.pixelMask;
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    for (const [dx, dy] of compressor.spritePoints) {
      const px = cx0 + dx;
      const py = cy0 + dy;
      for (const [ox, oy] of dirs) {
        const nx = px + ox;
        const ny = py + oy;
        if (mask.has(pxKey(nx, ny))) continue;
        if (organInside(nx, ny)) {
          pushRim(nx, ny);
        }
      }
    }
  }

  // 路徑 2：兩者之間未直接像素接觸時，改取被壓器官朝向施壓胎一側的外緣接觸弧
  if (rim.length === 0 && organInside && box) {
    const ocx = fallbackCenter ? fallbackCenter.x : (box.x0 + box.x1) * 0.5;
    const ocy = fallbackCenter ? fallbackCenter.y : (box.y0 + box.y1) * 0.5;
    const axis = compressionAxis(ocx, ocy, compressor);
    const rx = Math.max(1, (box.x1 - box.x0) * 0.5);
    const ry = Math.max(1, (box.y1 - box.y0) * 0.5);
    for (let y = box.y0 - 1; y <= box.y1 + 1; y += 1) {
      for (let x = box.x0 - 1; x <= box.x1 + 1; x += 1) {
        if (organInside(x, y)) continue;
        const adj = organInside(x - 1, y) || organInside(x + 1, y) || organInside(x, y - 1) || organInside(x, y + 1);
        if (!adj) continue;
        const vx = (x - ocx) / rx;
        const vy = (y - ocy) / ry;
        const len = Math.hypot(vx, vy) || 1;
        const dot = (vx / len) * axis.nx + (vy / len) * axis.ny;
        if (dot >= 0.42) pushRim(x, y);
      }
    }
  }

  if (rim.length === 0) return;

  // 閃爍節奏：對齊 uterus_render.js 的 360ms 閃爍拍，在亮黃（P.signal）↔ 警示紅（P.wallTense）之間脈動閃爍；靜態模式顯示黃紅交替亮弧
  const phase = tick > 0 ? Math.floor(tick / 360) % 2 : -1;
  for (let i = 0; i < rim.length; i += 1) {
    const [x, y] = rim[i];
    if (phase === 0) {
      pen.px(x, y, 1, 1, P.signal);
    } else if (phase === 1) {
      pen.px(x, y, 1, 1, (x + y) % 2 === 0 ? P.wallTense : P.signal);
    } else {
      pen.px(x, y, 1, 1, i % 3 === 0 ? P.wallTense : P.signal);
    }
  }
}

/** 判斷像素是否落在「非本胎兒」的其他胎兒精靈圖遮罩內（避免後壁臍帶劈過別胎頭臉） */
function makeOtherFetusSkipper(fetusPositions, ownerEmbryoId) {
  const masks = [];
  for (const [id, pos] of fetusPositions.entries()) {
    if (id === ownerEmbryoId || !pos?.pixelMask?.size) continue;
    masks.push(pos.pixelMask);
  }
  if (masks.length === 0) return null;
  return (x, y) => {
    const k = pxKey(x, y);
    for (let i = 0; i < masks.length; i += 1) {
      if (masks[i].has(k)) return true;
    }
    return false;
  };
}

/** 低完整度（integrity < 0.78）時在蛋殼表面畫連續 1px 折線暗裂紋；< 0.45 追加分岔裂痕 */
function drawEggCrack(pen, cx, cy, rx, ry, integrity, C) {
  if (integrity >= 0.78) return;
  const sev = clamp((0.78 - integrity) / 0.78, 0, 1);
  const insideShell = (x, y) => ((x - cx) / Math.max(1, rx)) ** 2 + ((y - cy) / Math.max(1, ry)) ** 2 <= 0.94;
  const drawSeg = (x0, y0, x1, y1) => {
    const steps = Math.max(1, Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)));
    for (let i = 0; i <= steps; i += 1) {
      const x = Math.round(x0 + ((x1 - x0) * i) / steps);
      const y = Math.round(y0 + ((y1 - y0) * i) / steps);
      if (insideShell(x, y)) pen.px(x, y, 1, 1, C.crack);
    }
  };

  // 從蛋殼上緣偏右切入的經典「閃電折線」裂紋（避開正中大卵黃雜亂感，裂紋連續不斷點）
  const p0x = Math.round(cx + rx * 0.48);
  const p0y = Math.round(cy - ry * 0.68);
  const p1x = Math.round(cx + rx * 0.16);
  const p1y = Math.round(cy - ry * 0.28);
  const p2x = Math.round(cx + rx * (0.28 - sev * 0.12));
  const p2y = Math.round(cy - ry * (0.1 - sev * 0.22));
  const p3x = Math.round(cx - rx * (0.05 + sev * 0.24));
  const p3y = Math.round(cy + ry * (0.08 + sev * 0.34));

  drawSeg(p0x, p0y, p1x, p1y);
  if (sev > 0.2) drawSeg(p1x, p1y, p2x, p2y);
  if (sev > 0.45) drawSeg(p2x, p2y, p3x, p3y);

  // 嚴重龜裂（integrity < 0.45）：從中段分岔出一道短橫裂
  if (integrity < 0.45) {
    const f1x = Math.round(p1x - Math.max(2, rx * 0.44));
    const f1y = Math.round(p1y - Math.max(1, ry * 0.14));
    drawSeg(p1x, p1y, f1x, f1y);
  }
}

/** 依主題色表推導三類器官的獨立色票（均由主色盤派生，換主題也能保持辨識度） */
export function organColors(P, mixColor) {
  // 傳統肉色盤保留原有色調；其餘主題使用專屬器官色，受壓閃爍另讀 P.signal。
  const placenta = P.organPlacenta ?? P.blood;
  const yolk = P.organYolk ?? P.signal;
  const core = P.organCore ?? P.water;
  const highlight = P.organHighlight ?? (P.organYolk ? P.shine : '#ffffff');
  const blobBase = mixColor(P.fetus, core, P.organCore ? 0.78 : 0.34);
  const blobDeep = mixColor(blobBase, P.cavityDeep, 0.45);
  return {
    // 1. 胎盤：本體、絨毛溝與動脈樹
    placentaDeep: mixColor(placenta, P.cavityDeep, 0.65),
    placenta: P.organPlacenta ?? mixColor(placenta, P.ovaryHot, 0.32),
    placentaMid: mixColor(placenta, P.cavityDeep, 0.2),
    placentaLight: mixColor(placenta, P.wallLight, 0.5),
    vessel: mixColor(placenta, P.shine, 0.48),
    vesselDark: mixColor(placenta, P.cavityDeep, 0.78),
    // 低效率（褪色黯淡血肉＋暗血管）與低完整度（鈣化灰白斑點）
    placentaDull: mixColor(placenta, P.cavity, 0.52),
    placentaDullEdge: mixColor(P.cavityDeep, placenta, 0.45),
    vesselDull: mixColor(placenta, P.wallDark, 0.55),
    calcify: mixColor(P.egg, highlight, 0.35),
    calcifyBright: mixColor(P.egg, highlight, 0.72),
    crack: mixColor(P.cavityDeep, P.eggShade, 0.28),
    // 被擠佔時壓低明度
    compressed: mixColor(P.cavityDeep, placenta, 0.24),
    compressedDeep: mixColor(P.cavityDeep, P.frame, 0.38),
    compressedVessel: mixColor(P.cavityDeep, P.wallDark, 0.48),

    // 正常臍帶沿用胎盤色，受壓時取主題膜色與暗部色
    cord: mixColor(P.fetus, placenta, 0.28),
    cordBright: mixColor(P.fetusLight, placenta, 0.14),
    cordShade: mixColor(placenta, P.fetus, 0.52),
    cordDim: mixColor(P.cavity, P.fetus, 0.44),
    cordCompressed: mixColor(P.water, P.wallDark, 0.58),
    cordCompressedShade: mixColor(P.cavityDeep, P.frame, 0.65),

    // 2. 卵黃：主題色球囊＋暗邊＋點高光；另備「濃／稀」兩階表達共用不均衡（不與 reserve 大小相衝）
    yolk: mixColor(yolk, P.fetus, 0.22),
    yolkGlow: mixColor(yolk, P.shine, 0.34),
    yolkLight: mixColor(yolk, highlight, 0.68),
    yolkDark: mixColor(yolk, placenta, 0.44),
    // 濃醇（強勢高份額）
    yolkRich: mixColor(yolk, placenta, 0.24),
    yolkRichGlow: mixColor(yolk, P.fetus, 0.08),
    yolkRichLight: mixColor(yolk, highlight, 0.52),
    yolkRichDark: mixColor(placenta, yolk, 0.42),
    // 稀薄（弱勢低份額）
    yolkPale: mixColor(P.egg, yolk, 0.28),
    yolkPaleGlow: mixColor(P.egg, highlight, 0.52),
    yolkPaleLight: mixColor(P.egg, highlight, 0.78),
    yolkPaleDark: mixColor(P.eggShade, yolk, 0.26),
    yolkVestige: mixColor(P.cavity, P.eggShade, 0.5),
    stalk: mixColor(yolk, P.fetusLight, 0.45),

    // 胎轉卵生過渡色與結晶殼
    convertMid: mixColor(placenta, yolk, 0.46),
    convertWarm: mixColor(placenta, yolk, 0.72),
    eggShell: P.egg,
    eggShade: mixColor(P.egg, P.eggShade, 0.45),
    eggShine: mixColor(P.egg, highlight, 0.58),
    lattice: mixColor(P.eggShade, P.water, 0.34),
    membrane: mixColor(P.water, P.cavity, 0.2),

    // 3. 不定型組織：膠質軟團、根鬚與發亮核泡
    amorphous: blobBase,
    amorphousShade: blobDeep,
    amorphousLight: mixColor(blobBase, P.shine, 0.54),
    amorphousRim: mixColor(core, highlight, 0.42),
    amorphousNode: mixColor(P.shine, highlight, 0.72),
    amorphousRoot: mixColor(core, P.cavityDeep, 0.35),
    amorphousStrand: mixColor(core, P.fetusLight, 0.45),
  };
}

/** 胎盤／組織大小隨孕週變化：胚前期（≤35 天）為 0 不畫，孕早期平滑長出，14 週起隨孕週長大 */
export function getPlacentaScale(days, stage) {
  if (stage === '第三产程') return 0.88;
  const d = Math.max(0, Number(days) || 0);
  if (d <= 35) return 0;
  if (d < 98) {
    const u = (d - 35) / (98 - 35);
    const ramp = u * u * (3 - 2 * u);
    return 0.22 + 0.26 * ramp;
  }
  const t = clamp((d - 98) / (280 - 98), 0, 1);
  return 0.48 + 0.52 * (t ** 0.85);
}

/** 宮腔幾何與共用三軸座標映射（嚴格對齊 uterus_layout.js 的 descent 與 5 欄橫向分布） */
export function getCavityMetrics(layout) {
  const { womb, wallInset, tract } = layout;
  const innerRx = Math.max(3, womb.rx - wallInset);
  const innerRy = Math.max(4, womb.ry - wallInset);
  const freeY = womb.cy + 4;
  const topStep = Math.max(5, Math.round(innerRy * 0.6));
  const cavityTop = freeY - innerRy;
  const cavityBottom = freeY + innerRy;
  const lowY = freeY + Math.max(2, Math.round(innerRy * 0.25));
  const engageY = freeY + Math.max(3, Math.round(innerRy * 0.55));
  const innerHalfW = (y) => Math.max(2, wombRadius(womb, y, -wallInset, 4));
  return {
    cx: womb.cx,
    freeY,
    innerRx,
    innerRy,
    cavityTop,
    cavityBottom,
    osY: cavityBottom,
    osHalfW: 3 + Math.floor((tract?.canalLoose || 0) / 2),
    descentY(height) {
      if (height <= -3) return freeY - topStep;
      if (height === -2) return freeY;
      if (height === -1) return lowY;
      return engageY;
    },
    innerHalfW,
    /** X 軸 5 格（-2..+2）映射到該高度的橫向座標 */
    sideX(side, y) {
      const hw = innerHalfW(y);
      if (side === 0) return womb.cx;
      if (Math.abs(side) === 1) return Math.round(womb.cx + side * Math.max(3, hw * 0.42));
      return Math.round(womb.cx + Math.sign(side) * Math.max(5, hw * 0.86));
    },
  };
}

/** 依胎兒姿態推算腹部肚臍（活動臍帶／卵黃柄起點）座標，精準貼齊被擦除的固定臍帶根部 */
function getFetusBelly(pos) {
  const { x, y, fetus } = pos;
  const squeeze = fetus.squeeze ?? 1;
  const isEmbryo = fetus.sprite?.stage === 0;
  const rX = isEmbryo
    ? Math.max(1, Math.round(fetus.size * 0.16 * squeeze))
    : Math.max(2, Math.round(fetus.size * 0.28 * squeeze));
  const rY = isEmbryo
    ? -Math.max(0, Math.round(fetus.size * 0.06))
    : -Math.max(1, Math.round(fetus.size * 0.16));
  const rad = ((fetus.angle || 0) * Math.PI) / 180;
  const localX = (fetus.sprite?.mirror ? -1 : 1) * rX;
  const localY = rY;
  const dx = Math.round(localX * Math.cos(rad) - localY * Math.sin(rad));
  const dy = Math.round(localX * Math.sin(rad) + localY * Math.cos(rad));
  return { x: Math.round(x + dx), y: Math.round(y + dy), frontDir: fetus.sprite?.mirror ? -1 : 1 };
}

/** 整數像素二次貝茲曲線（不抗鋸齒，可指定粗細、螺旋花紋、虛線與遮擋過濾 skipPixel） */
function drawPixelCurve(pen, x0, y0, cx, cy, x1, y1, {
  color,
  altColor = null,
  thick = 1,
  dashed = false,
  alpha = 1,
  ctx = null,
  skipPixel = null,
} = {}) {
  const dist = Math.hypot(x1 - x0, y1 - y0) + Math.hypot(cx - x0, cy - y0) + Math.hypot(x1 - cx, y1 - cy);
  const steps = Math.max(6, Math.ceil(dist * 1.45));
  if (ctx && alpha < 1) {
    ctx.save();
    ctx.globalAlpha = alpha;
  }
  let lastX = null;
  let lastY = null;
  let stepIndex = 0;
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const mt = 1 - t;
    const px = Math.round(mt * mt * x0 + 2 * mt * t * cx + t * t * x1);
    const py = Math.round(mt * mt * y0 + 2 * mt * t * cy + t * t * y1);
    if (px === lastX && py === lastY) continue;
    lastX = px;
    lastY = py;
    stepIndex += 1;
    if (dashed && stepIndex % 3 === 0) continue;
    const c = altColor && stepIndex % 3 === 0 ? altColor : color;
    if (!skipPixel?.(px, py)) pen.px(px, py, 1, 1, c);
    if (thick >= 2) {
      const tx = 2 * mt * (cx - x0) + 2 * t * (x1 - cx);
      const ty = 2 * mt * (cy - y0) + 2 * t * (y1 - cy);
      const nx = Math.abs(ty) >= Math.abs(tx) ? 1 : 0;
      const ny = nx ? 0 : 1;
      if (!skipPixel?.(px + nx, py + ny)) {
        pen.px(px + nx, py + ny, 1, 1, altColor && (stepIndex + 1) % 3 === 0 ? color : (altColor || color));
      }
    }
  }
  if (ctx && alpha < 1) ctx.restore();
}

// ============================================================================
// 1. 胎盤（PLACENTA）：厚實分瓣絨毛餅／月牙壁墊＋放射狀分岔血管樹＋活動螺旋臍帶
// ============================================================================

/** 計算胎盤在畫布上的幾何中心、半徑、貼壁形態與臍帶插入點 */
function computePlacentaGeom(organ, layout, fetusPositions) {
  const m = getCavityMetrics(layout);
  const scale = getPlacentaScale(layout.days, layout.stage);
  if (scale <= 0) return null;

  const pos = normalizeOrganPosition(organ.position, 'placenta');
  const { side, height, face } = pos;
  const previa = getPreviaGrade(pos);
  const isShared = (organ.shared === 'outer' || organ.shared === 'all') && (organ.embryoIds?.length || 0) >= 2;
  const sharedCount = isShared ? organ.embryoIds.length : 1;
  const wallFlank = Math.abs(side) === 2 && height !== -3 && height !== 0;

  // 基礎半徑隨宮腔與孕週成長；多胎 4–5 胎各自一塊時略微收斂以免互蓋，共用 3–5 胎時適度加寬成巨盤
  const fetusCount = Math.max(1, layout.fetuses?.length || 1);
  const crowdScale = !isShared && fetusCount >= 4 ? 0.68 : !isShared && fetusCount === 3 ? 0.82 : 1;
  let rx = Math.max(3, Math.round(Math.min(m.innerRx * 0.66, 4 + 9.5 * scale) * crowdScale));
  let ry = Math.max(3, Math.round(Math.min(m.innerRy * 0.46, 3 + 10.5 * scale) * crowdScale));
  if (isShared) {
    const multX = sharedCount >= 4 ? 1.52 : sharedCount === 3 ? 1.4 : 1.34;
    const multY = sharedCount >= 4 ? 1.28 : sharedCount === 3 ? 1.2 : 1.14;
    rx = Math.min(Math.round(m.innerRx * 0.92), Math.round(rx * multX));
    ry = Math.min(Math.round(m.innerRy * 0.58), Math.round(ry * multY));
  }

  // Y 軸對齊 height（-3..0）
  let cy;
  if (height === -3) {
    ry = Math.max(4, Math.round(ry * 0.82));
    rx = Math.min(Math.round(m.innerRx * 0.88), Math.round(rx * 1.24));
    cy = m.cavityTop + Math.max(2, Math.round(ry * 0.46));
  } else if (previa === 'complete') {
    rx = Math.max(m.osHalfW + 5, Math.min(Math.round(m.innerRx * 0.84), Math.round(rx * 1.18)));
    ry = Math.max(4, Math.round(ry * 0.78));
    cy = m.cavityBottom - Math.max(1, Math.round(ry * 0.24));
  } else if (previa === 'partial') {
    rx = Math.max(m.osHalfW + 3, Math.round(rx * 0.96));
    ry = Math.max(4, Math.round(ry * 0.78));
    cy = m.cavityBottom - Math.max(2, Math.round(ry * 0.38));
  } else if (previa === 'marginal') {
    rx = Math.max(5, Math.round(rx * 0.92));
    ry = Math.max(6, Math.round(ry * 1.15));
    // 沿宮頸漏斗下斜壁略往上延伸成彎弧墊，既擦過宮頸口外側、在足月大胎入盆時也看得到露出來的胎盤緣
    cy = m.cavityBottom - Math.max(5, Math.round(ry * 0.95));
  } else if (height === -1) {
    cy = m.descentY(-1) + Math.max(1, Math.round(m.innerRy * 0.04));
    cy = Math.min(cy, m.cavityBottom - ry - Math.max(4, Math.round(m.innerRy * 0.2)));
  } else {
    cy = m.descentY(-2);
  }

  // X 軸對齊 5 格 side（-2..+2）
  const localHalfW = m.innerHalfW(cy);
  let cx = m.cx;
  if (previa === 'complete') {
    cx = m.cx;
  } else if (previa === 'partial') {
    // 偏左／偏右跨過宮頸口中線，遮住約 55%～65% 開口，留對側窄縫
    const dir = Math.sign(side);
    cx = m.cx + dir * Math.max(2, Math.round(rx * 0.44));
  } else if (previa === 'marginal') {
    // 貼在宮頸漏斗內側斜壁、內緣擦過宮頸口外側且夾進 localHalfW 確保胎盤清楚露出
    const dir = Math.sign(side);
    const desired = Math.max(5, Math.round(rx * 0.65) + m.osHalfW - 1);
    const maxOffset = Math.max(m.osHalfW + 1, localHalfW - Math.max(2, Math.round(rx * 0.3)));
    cx = m.cx + dir * Math.min(desired, maxOffset);
  } else if (wallFlank) {
    const dir = Math.sign(side);
    cx = m.cx + dir * localHalfW;
  } else {
    cx = m.sideX(side, cy);
  }

  // 被擠佔時不強行瞬移胎盤；僅記錄有效外部施壓胎座標供缺血凹陷與頂層受壓標記參考
  const compressor = resolveCompressor(organ, fetusPositions);

  // 臍帶插入點
  let insertX = cx;
  let insertY = cy;
  if (height === -3) {
    insertY = cy + Math.max(1, Math.round(ry * 0.48));
  } else if (previa === 'complete') {
    insertY = cy - Math.max(2, Math.round(ry * 0.52));
  } else if (previa === 'partial' || previa === 'marginal') {
    insertX = cx - Math.sign(side) * Math.max(1, Math.round(rx * 0.22));
    insertY = cy - Math.max(1, Math.round(ry * 0.42));
  } else if (wallFlank) {
    const dir = Math.sign(side);
    const thickness = Math.max(3, Math.round(Math.min(localHalfW * 0.56, rx * 0.88)));
    insertX = m.cx + dir * Math.max(2, localHalfW - thickness + 1);
  }

  return {
    face,
    side,
    height,
    previa,
    wallFlank,
    isShared,
    cx: Math.round(cx),
    cy: Math.round(cy),
    rx,
    ry,
    insertX: Math.round(insertX),
    insertY: Math.round(insertY),
    scale,
    compressor,
    metrics: m,
  };
}

/** 在胎盤本體內畫分岔絨毛血管樹（動脈亮紋＋細末分岔） */
function drawPlacentaVessels(pen, geom, insideFn, color, darkColor, { alpha = 1, ctx = null, biasX = 0, branches = 6, lengthScale = 0.78 } = {}) {
  if (ctx && alpha < 1) {
    ctx.save();
    ctx.globalAlpha = alpha;
  }
  const ix = geom.insertX + biasX;
  const iy = geom.insertY;
  const len = Math.max(3, Math.round(Math.max(geom.rx, geom.ry) * lengthScale));
  let angles;
  if (geom.height === -3) {
    angles = [-2.6, -2.15, -1.75, -1.38, -0.98, -0.52];
  } else if (geom.previa === 'complete') {
    angles = [2.6, 2.15, 1.75, 1.38, 0.98, 0.52];
  } else if (geom.wallFlank) {
    const dir = Math.sign(geom.side);
    angles = dir < 0 ? [-2.35, -2.75, Math.PI, 2.75, 2.35] : [-0.78, -0.38, 0, 0.38, 0.78];
  } else {
    angles = Array.from({ length: branches }, (_, i) => (i * Math.PI * 2) / branches + 0.25);
  }
  if (branches < angles.length) {
    const picked = [];
    for (let i = 0; i < branches; i += 1) {
      const idx = branches === 1
        ? Math.floor(angles.length / 2)
        : Math.round((i * (angles.length - 1)) / (branches - 1));
      picked.push(angles[idx]);
    }
    angles = picked;
  }
  for (let b = 0; b < angles.length; b += 1) {
    const a = angles[b];
    for (let step = 1; step <= len; step += 1) {
      const wobble = Math.sin(step * 0.85 + b * 2.1) * 0.2;
      const x = Math.round(ix + Math.cos(a + wobble) * step);
      const y = Math.round(iy + Math.sin(a + wobble) * step);
      if (insideFn(x, y)) pen.px(x, y, 1, 1, step === 1 && darkColor ? darkColor : color);
      if (step === Math.max(2, Math.floor(len * 0.55)) && len >= 4) {
        for (const fork of [-0.62, 0.62]) {
          const bx = Math.round(x + Math.cos(a + fork) * 2);
          const by = Math.round(y + Math.sin(a + fork) * 2);
          if (insideFn(bx, by)) pen.px(bx, by, 1, 1, color);
        }
      }
    }
  }
  if (ctx && alpha < 1) ctx.restore();
}

/** 畫胎盤（分瓣絨毛餅／貼壁月牙／前置拱墊），含前壁半透、共用領地不對稱（A+B）、integrity 鈣化剝離、efficiency 血管疏密與 2D 擠佔缺血 */
function drawPlacentaBody(hookCtx, organ, geom, C) {
  const { ctx, pen, fetusPositions } = hookCtx;
  const isAnterior = geom.face === 'anterior';
  const compressed = isEffectivelyCompressed(organ);
  const compressStyle = organ.compressStyle || 'merged';
  const shares = organ.shares || null;
  const integrity = clamp(Number(organ.integrity ?? 1), 0, 1);
  const efficiency = clamp(Number(organ.efficiency ?? 1), 0.2, 1.2);
  const calcifyStrength = integrity < 0.78 ? clamp((0.78 - integrity) / 0.78, 0, 1) : 0;
  const abruption = integrity < 0.75 ? clamp((0.75 - integrity) / 0.75, 0, 1) : 0;
  const lowEff = !compressed && efficiency < 0.75;
  const veryLowEff = !compressed && efficiency < 0.48;
  const effBranches = compressed ? 3 : veryLowEff ? 2 : lowEff ? 4 : 6;
  const effLength = compressed ? 0.55 : veryLowEff ? 0.42 : lowEff ? 0.58 : 0.76;
  const isTransitional = (organ.embryoIds || []).some((id) => fetusPositions?.get(id)?.fetus?.embryoType === '胎转卵生');

  // 定案 A+B（面積部分）：依著床固定領地 organ.embryoIds 的份額算左右面積比例（不隨胎兒換位翻轉）
  let asymLeft = 1;
  let asymRight = 1;
  let watershedX = null;
  if (geom.isShared && shares && (organ.embryoIds?.length || 0) >= 2) {
    const ids = organ.embryoIds;
    const mid = Math.ceil(ids.length / 2);
    const leftSum = ids.slice(0, mid).reduce((s, id) => s + (shares[id] ?? 1 / ids.length), 0);
    const rightSum = ids.slice(mid).reduce((s, id) => s + (shares[id] ?? 1 / ids.length), 0);
    const ratio = clamp(leftSum / Math.max(0.01, leftSum + rightSum), 0.25, 0.75);
    if (Math.abs(ratio - 0.5) >= 0.08) {
      asymLeft = 0.72 + ratio * 0.72;
      asymRight = 0.72 + (1 - ratio) * 0.72;
      watershedX = Math.round(geom.cx + (ratio - 0.5) * geom.rx * 1.05);
    }
  }

  const axis = compressionAxis(geom.cx, geom.cy, geom.compressor);
  const compDir = axis.nx <= 0 ? -1 : 1;

  // 定義外型：純胎生＝圓潤 6 葉分瓣絨毛餅；胎轉卵生（轉前）＝帶稜角切面的六角／八角結晶盾盤
  let x0; let x1; let y0; let y1;
  let baseInside;
  if (geom.wallFlank) {
    const dir = Math.sign(geom.side);
    const m = geom.metrics;
    const thickness = Math.max(3, Math.round(Math.min(m.innerRx * 0.54, geom.rx * 0.94)));
    y0 = Math.floor(geom.cy - geom.ry);
    y1 = Math.ceil(geom.cy + geom.ry);
    x0 = dir < 0 ? m.cx - m.innerRx - 1 : m.cx - 2;
    x1 = dir < 0 ? m.cx + 2 : m.cx + m.innerRx + 1;
    baseInside = (x, y) => {
      const ny = (y - geom.cy) / Math.max(1, geom.ry);
      if (Math.abs(ny) >= 1) return false;
      const wallX = m.cx + dir * m.innerHalfW(y);
      let bulge;
      if (isTransitional) {
        // 胎轉卵生貼壁：斜切稜角梯形晶盾（平直斜邊，非圓月牙）
        const facet = Math.min(1, (1 - Math.abs(ny)) * 1.9);
        bulge = thickness * facet;
      } else {
        const scallop = 0.92 + 0.12 * Math.cos(ny * Math.PI * 3.5);
        bulge = thickness * Math.sqrt(Math.max(0, 1 - ny * ny)) * scallop * (compressed ? 0.8 : 1);
      }
      const innerEdge = wallX - dir * bulge;
      return dir < 0 ? (x >= wallX - 2 && x <= innerEdge) : (x <= wallX + 2 && x >= innerEdge);
    };
  } else {
    const maxRx = Math.ceil(geom.rx * Math.max(asymLeft, asymRight)) + 3;
    x0 = Math.floor(geom.cx - maxRx);
    x1 = Math.ceil(geom.cx + maxRx);
    y0 = Math.floor(geom.cy - geom.ry - 2);
    y1 = Math.ceil(geom.cy + geom.ry + 2);
    baseInside = (x, y) => {
      let dx = x - geom.cx;
      let dy = y - geom.cy;
      const localRx = dx < 0 ? geom.rx * asymLeft : geom.rx * asymRight;
      if (compressed && compressStyle !== 'shadow') {
        const u = dx * axis.nx + dy * axis.ny;
        if (u > 0) {
          dx += axis.nx * u * 0.48;
          dy += axis.ny * u * 0.48;
        }
      }
      if (isTransitional) {
        // 胎轉卵生轉前：稜角分明的八角／六角結晶盾盤，明顯不同於純胎生圓餅
        const ax = Math.abs(dx) / Math.max(1, localRx);
        const ay = Math.abs(dy) / Math.max(1, geom.ry);
        return Math.max(ax, ay, (ax + ay) * 0.72) <= 1;
      }
      const ang = Math.atan2(dy, dx);
      const lobe = 0.94 + 0.1 * Math.abs(Math.cos(ang * 3 + 0.35));
      const nx = dx / Math.max(1, localRx * lobe);
      const ny = dy / Math.max(1, geom.ry * lobe);
      return nx * nx + ny * ny <= 1;
    };
  }

  // 低完整度（integrity < 0.75）：在胎盤邊緣切出 1～2px 剝離缺口
  const inside = abruption <= 0
    ? baseInside
    : (x, y) => {
      if (!baseInside(x, y)) return false;
      const onRim = !baseInside(x - 1, y) || !baseInside(x + 1, y) || !baseInside(x, y - 1) || !baseInside(x, y + 1);
      const nearRim = !onRim && abruption > 0.5 && (!baseInside(x - 2, y) || !baseInside(x + 2, y) || !baseInside(x, y - 2) || !baseInside(x, y + 2));
      if (!onRim && !nearRim) return true;
      const ang = Math.atan2(y - geom.cy, x - geom.cx);
      const wave = Math.sin(ang * 4 + 1.15 + geom.side * 0.7);
      if (onRim && wave > 0.78 - abruption * 0.52) return false;
      if (nearRim && wave > 0.92 - abruption * 0.32) return false;
      return true;
    };

  // 將實際輪廓函式與外接框掛回 geom，供交界閃爍動畫使用
  geom.inside = inside;
  geom.box = { x0, x1, y0, y1 };

  const bodyColor = compressed ? C.compressed : lowEff ? C.placentaDull : C.placenta;
  const edgeColor = compressed ? C.compressedDeep : lowEff ? C.placentaDullEdge : C.placentaDeep;
  const vesselColor = compressed ? C.compressedVessel : lowEff ? C.vesselDull : isTransitional ? C.convertWarm : C.vessel;

  const isCalcifiedPixel = (x, y) => {
    if (calcifyStrength <= 0) return 0;
    const fine = hash01(x * 1.37 + 11, y * 1.73 + 7);
    const clump = hash01(Math.floor(x / 2) * 3.1 + 5, Math.floor(y / 2) * 2.7 + 9);
    if (fine < calcifyStrength * 0.11 || (calcifyStrength > 0.45 && clump < calcifyStrength * 0.09)) return 2;
    if (fine < calcifyStrength * 0.28 || (calcifyStrength > 0.32 && clump < calcifyStrength * 0.18)) return 1;
    return 0;
  };

  if (isAnterior) {
    ctx.save();
    for (let y = y0; y <= y1; y += 1) {
      for (let x = x0; x <= x1; x += 1) {
        if (!inside(x, y)) continue;
        const isEdge = !inside(x - 1, y) || !inside(x + 1, y) || !inside(x, y - 1) || !inside(x, y + 1);
        if (isEdge) {
          ctx.globalAlpha = 0.86;
          pen.px(x, y, 1, 1, lowEff ? C.placentaDullEdge : isTransitional && (x + y) % 2 === 0 ? C.yolk : C.placentaLight);
        } else if ((x + y) % 2 === 0) {
          const calc = isCalcifiedPixel(x, y);
          if (calc > 0) {
            ctx.globalAlpha = 0.64;
            pen.px(x, y, 1, 1, calc === 2 ? C.calcifyBright : C.calcify);
          } else {
            ctx.globalAlpha = 0.28;
            pen.px(x, y, 1, 1, lowEff ? C.placentaDull : isTransitional ? C.convertMid : C.placenta);
          }
        } else {
          ctx.globalAlpha = 0.11;
          pen.px(x, y, 1, 1, edgeColor);
        }
      }
    }
    ctx.restore();
    drawPlacentaVessels(pen, geom, inside, lowEff ? C.vesselDull : isTransitional ? C.yolk : C.placentaLight, null, {
      alpha: lowEff ? 0.42 : 0.58,
      ctx,
      branches: effBranches,
      lengthScale: effLength,
    });
    ctx.save();
    ctx.globalAlpha = 0.9;
    pen.px(geom.insertX - 1, geom.insertY, 3, 1, isTransitional ? C.yolkLight : C.placentaLight);
    pen.px(geom.insertX, geom.insertY - 1, 1, 3, isTransitional ? C.yolkLight : C.placentaLight);
    pen.px(geom.insertX, geom.insertY, 1, 1, C.cordBright);
    ctx.restore();
    return;
  }

  for (let y = y0; y <= y1; y += 1) {
    for (let x = x0; x <= x1; x += 1) {
      if (!inside(x, y)) continue;
      const isEdge = !inside(x - 1, y) || !inside(x + 1, y) || !inside(x, y - 1) || !inside(x, y + 1);
      if (isEdge) {
        if (isTransitional) {
          // 結晶盾盤斜角亮邊：受壓時轉缺血暗紫灰，低效率轉黯淡，仍維持稜角切面輪廓
          const topLeft = (x - geom.cx) + (y - geom.cy) <= 0;
          pen.px(x, y, 1, 1, compressed
            ? (topLeft ? C.compressedVessel : C.compressedDeep)
            : lowEff
              ? (topLeft ? C.placentaDull : C.placentaDullEdge)
              : (topLeft ? C.yolkLight : C.convertMid));
        } else {
          pen.px(x, y, 1, 1, edgeColor);
        }
        continue;
      }
      // 鈣化斑點（integrity < 0.78）：灰白色細碎鈣化結節，直接疊在血肉／晶盾本體上
      const calc = isCalcifiedPixel(x, y);
      if (calc > 0) {
        pen.px(x, y, 1, 1, calc === 2 ? C.calcifyBright : C.calcify);
        continue;
      }
      if (compressed && compressStyle === 'shadow') {
        const onPressedSide = (x - geom.cx) * compDir >= -1;
        const c = onPressedSide
          ? ((x + y) % 3 === 0 ? C.compressedDeep : C.compressed)
          : ((x + y) % 4 === 0 ? C.compressed : C.placenta);
        pen.px(x, y, 1, 1, c);
        continue;
      }
      if (isTransitional) {
        // 胎轉卵生晶盤表面：斜向菱形晶格脈絡；受壓時轉缺血暗紫、低效率轉褪色暗晶面
        const onLattice = (((x + y) % 4) + 4) % 4 === 0 || (((x - y) % 4) + 4) % 4 === 0;
        const distNorm = Math.hypot((x - geom.cx) / Math.max(1, geom.rx), (y - geom.cy) / Math.max(1, geom.ry));
        const tone = compressed
          ? (onLattice ? C.compressedVessel : (distNorm > 0.72 ? C.compressedDeep : C.compressed))
          : lowEff
            ? (onLattice ? C.vesselDull : (distNorm > 0.72 ? C.placentaDullEdge : C.placentaDull))
            : (onLattice ? (distNorm > 0.65 ? C.yolk : C.convertWarm) : (distNorm > 0.72 ? C.convertMid : C.placenta));
        pen.px(x, y, 1, 1, tone);
        continue;
      }
      const ang = Math.atan2(y - geom.cy, x - geom.cx);
      const distNorm = Math.hypot((x - geom.cx) / Math.max(1, geom.rx), (y - geom.cy) / Math.max(1, geom.ry));
      const inGroove = !geom.wallFlank && distNorm > 0.38 && Math.abs(Math.cos(ang * 3 + 0.35)) < 0.14;
      const speck = hash01(x * 0.75, y * 0.75);
      const tone = inGroove
        ? edgeColor
        : speck < 0.14 ? edgeColor : speck > 0.8 ? (compressed ? C.compressedVessel : lowEff ? C.vesselDull : C.placentaMid) : bodyColor;
      pen.px(x, y, 1, 1, tone);
    }
  }

  // 共用胎盤面積不對稱時的中央血管分界溝與主／副血管叢
  if (watershedX !== null) {
    for (let y = y0; y <= y1; y += 1) {
      const wx = watershedX + Math.round(Math.sin((y - geom.cy) * 0.45) * 0.8);
      if (inside(wx, y)) pen.px(wx, y, 1, 1, edgeColor);
    }
    const leftDominant = asymLeft >= asymRight;
    const effScale = veryLowEff ? 0.55 : lowEff ? 0.75 : 1;
    drawPlacentaVessels(pen, geom, inside, leftDominant ? vesselColor : (lowEff ? C.vesselDull : C.placentaLight), C.vesselDark, {
      biasX: -Math.round(geom.rx * 0.35),
      branches: Math.max(2, Math.round((leftDominant ? 5 : 3) * effScale)),
      lengthScale: (leftDominant ? 0.7 : 0.48) * effScale,
    });
    drawPlacentaVessels(pen, geom, inside, leftDominant ? (lowEff ? C.vesselDull : C.placentaLight) : vesselColor, C.vesselDark, {
      biasX: Math.round(geom.rx * 0.42),
      branches: Math.max(2, Math.round((leftDominant ? 3 : 5) * effScale)),
      lengthScale: (leftDominant ? 0.48 : 0.7) * effScale,
    });
  } else {
    drawPlacentaVessels(pen, geom, inside, vesselColor, C.vesselDark, { branches: effBranches, lengthScale: effLength });
  }

  if (inside(geom.insertX, geom.insertY)) {
    pen.px(geom.insertX, geom.insertY, 1, 1, compressed ? C.compressedDeep : C.vesselDark);
  }
}

/** 畫活動臍帶（從已擦除固定臍帶的胎兒腹部連向胎盤插入點，隨呼吸與時間輕微擺動） */
function drawPlacentaCords(hookCtx, organ, geom, C) {
  const { ctx, pen, layout, fetusPositions, P, tick = 0 } = hookCtx;
  const targets = (organ.embryoIds || []).map((id) => fetusPositions.get(id)).filter(Boolean);

  // 第三產程：胎兒已娩出，留一段垂入宮頸口的殘餘臍帶
  if (targets.length === 0 && layout.stage === '第三产程') {
    const endX = layout.womb.cx + clamp(geom.side, -1, 1);
    const endY = Math.min(layout.tract.canalTop + 4, geom.metrics.cavityBottom + 5);
    const sway = tick ? Math.round(Math.sin(tick / 900) * 1.2) : 0;
    const ctrlX = Math.round((geom.insertX + endX) / 2 + (geom.insertX <= layout.womb.cx ? 3 : -3) + sway);
    const ctrlY = Math.round((geom.insertY + endY) / 2 + 2);
    drawPixelCurve(pen, geom.insertX, geom.insertY, ctrlX, ctrlY, endX, endY, {
      color: C.cord,
      altColor: C.cordShade,
      thick: 1,
    });
    return;
  }

  const shares = organ.shares || null;
  const compressed = isEffectivelyCompressed(organ);
  const compressStyle = organ.compressStyle || 'merged';

  targets.forEach((pos, idx) => {
    const belly = getFetusBelly(pos);
    const isTransitional = pos.fetus?.embryoType === '胎转卵生';
    let ix = geom.insertX;
    let iy = geom.insertY;
    const count = targets.length;
    if (count >= 2) {
      const frac = (idx / (count - 1)) * 2 - 1;
      if (organ.shared === 'all') {
        const tight = Math.min(3, Math.max(1, Math.round(count * 0.6)));
        ix = Math.round(geom.insertX + frac * tight);
      } else {
        const spread = Math.max(2, Math.round(geom.rx * (count >= 4 ? 0.68 : 0.48)));
        ix = Math.round(geom.insertX + frac * spread);
      }
    }

    // 讓活動臍帶從胎兒腹前自然彎弧出發，再連到胎盤插入點；開啟動畫時隨節奏輕擺
    const sway = tick ? Math.sin(tick / 850 + idx * 1.9 + pos.fetus.embryoId) * 1.4 : 0;
    const archX = belly.frontDir * (count >= 4 ? 2 : 3);
    let ctrlX = Math.round((belly.x + ix) / 2 + archX + (idx % 2 === 0 ? -1 : 1) + sway);
    let ctrlY = Math.round((belly.y + iy) / 2 + (geom.height === -3 ? 2 : -2) + sway * 0.5);
    if (count >= 2 && organ.shared === 'all') {
      const cross = (idx % 2 === 0 ? 1 : -1) * Math.min(4, 2 + Math.floor(count / 2));
      ctrlX = Math.round(geom.cx + cross + sway);
      ctrlY = Math.round((belly.y + iy) / 2);
    }

    let color = isTransitional ? C.convertWarm : C.cord;
    let altColor = isTransitional ? C.yolkLight : C.cordShade;
    let thick = 1;
    let dashed = false;
    let alpha = 1;

    // 定案 A+B（臍帶部分）：一律畫連續實線（不用虛線，避免看起來像臍帶斷掉）
    if (geom.isShared && shares) {
      const share = shares[pos.fetus.embryoId] ?? 0.5;
      if (share >= 0.58) {
        color = C.cordBright;
        altColor = C.cord;
        thick = 2;
      } else if (share <= 0.42) {
        color = C.cordDim;
        altColor = null;
        alpha = 0.85;
      }
    }

    if (compressed) {
      // 受壓缺血／缺氧臍帶：鮮明暗紫藍連續實線，在淺肉胎體與暗紫宮腔前都一眼看得出血流受阻
      color = C.cordCompressed;
      altColor = C.cordCompressedShade;
      thick = 1;
      alpha = 1;
    }

    // 後壁胎盤的活動臍帶遇到「其他胎兒」的頭臉／身體遮罩時自然繞到背後，絕不劈過別胎臉正中
    const skipPixel = geom.face === 'posterior' ? makeOtherFetusSkipper(fetusPositions, pos.fetus.embryoId) : null;
    drawPixelCurve(pen, ix, iy, ctrlX, ctrlY, belly.x, belly.y, { color, altColor, thick, dashed: false, alpha, ctx, skipPixel });
  });
}

/** 擠佔警示覆蓋層：在壓迫物（compressor）與被壓迫器官之間的真實交界弧面畫閃爍亮邊（無雜亂短線或浮空十字） */
function drawCompressionOverlay(hookCtx, organ, geom) {
  const { pen, P, tick = 0 } = hookCtx;
  if (!isEffectivelyCompressed(organ)) return;
  const compressStyle = organ.compressStyle || 'merged';
  if (compressStyle !== 'merged' && compressStyle !== 'stress') return;

  const insideFn = geom.inside || ((x, y) => {
    const nx = (x - geom.cx) / Math.max(1, geom.rx);
    const ny = (y - geom.cy) / Math.max(1, geom.ry);
    return nx * nx + ny * ny <= 1;
  });
  const box = geom.box || {
    x0: Math.floor(geom.cx - geom.rx - 1),
    x1: Math.ceil(geom.cx + geom.rx + 1),
    y0: Math.floor(geom.cy - geom.ry - 1),
    y1: Math.ceil(geom.cy + geom.ry + 1),
  };
  drawContactBlink(pen, P, tick, geom.compressor, insideFn, box, { x: geom.cx, y: geom.cy });
}

// ============================================================================
// 2. 卵黃（YOLK）：光滑飽滿金橙圓球／晶亮淚滴卵黃囊＋暖核高光＋細金柄（固定 face: cavity）
// ============================================================================

/** 依濃淡檔位（'rich' | 'normal' | 'pale'）取卵黃四階色票，與 reserve（大小）完全解耦 */
function yolkToneSet(C, density = 'normal') {
  if (density === 'rich') {
    return { main: C.yolkRich, glow: C.yolkRichGlow, light: C.yolkRichLight, dark: C.yolkRichDark };
  }
  if (density === 'pale') {
    return { main: C.yolkPale, glow: C.yolkPaleGlow, light: C.yolkPaleLight, dark: C.yolkPaleDark };
  }
  return { main: C.yolk, glow: C.yolkGlow, light: C.yolkLight, dark: C.yolkDark };
}

/** 畫單顆光滑飽滿的金橙卵黃球（支援 density 濃／稀 與 2D 方向 squish 受擊變形） */
function drawYolkOrb(pen, cx, cy, r, C, { density = 'normal', squish = false, nx = -1, ny = 0 } = {}) {
  if (r <= 0) return;
  const T = yolkToneSet(C, density);
  if (r === 1) {
    pen.px(cx, cy, 2, 2, T.main);
    pen.px(cx, cy, 1, 1, T.light);
    return;
  }
  const pad = Math.ceil(r * (squish ? 1.28 : 1.05)) + 1;
  const ru = Math.max(1, r * 0.72);
  const rv = r * 1.22;
  for (let y = cy - pad; y <= cy + pad; y += 1) {
    for (let x = cx - pad; x <= cx + pad; x += 1) {
      const dx = x - cx;
      const dy = y - cy;
      let d;
      if (squish) {
        // 沿真實 2D 施壓軸 (nx, ny) 壓扁、垂直切線方向拉長，靠施壓側明顯平壓凹進
        let u = dx * nx + dy * ny;
        const v = -dx * ny + dy * nx;
        if (u > 0) u *= 1.35;
        const wobble = 1 + 0.08 * Math.sin(v * 1.1);
        d = Math.hypot(u / Math.max(0.5, ru * wobble), v / Math.max(0.5, rv));
      } else {
        d = Math.hypot(dx / r, dy / r);
      }
      if (d > 1.03) continue;
      let tone = T.main;
      if (d > 0.78) {
        tone = dx + dy > 0 ? T.dark : T.main;
      } else if (d < 0.56 && dx <= 0 && dy <= 0) {
        tone = T.glow;
      }
      pen.px(x, y, 1, 1, tone);
    }
  }
  const hx = cx - Math.max(1, Math.round(r * 0.32));
  const hy = cy - Math.max(1, Math.round(r * 0.32));
  pen.px(hx, hy, 1, 1, T.light);
  if (r >= 4 && !squish) pen.px(hx + 1, hy - 1, 1, 1, T.glow);
}

/** 畫胎轉卵生專用的「菱形切面琥珀晶核」（支援濃／稀與 2D 方向受擊擠扁歪斜） */
function drawCrystalYolkCore(pen, cx, cy, r, C, { density = 'normal', squish = false, nx = -1, ny = 0 } = {}) {
  if (r <= 0) return;
  const T = yolkToneSet(C, density);
  const rx = Math.max(2, Math.round(r * 0.95));
  const ry = Math.max(2, Math.round(r * 1.22));
  const ru = Math.max(2, Math.round(r * 0.68));
  const rv = Math.max(2, Math.round(r * 1.3));
  const pad = Math.max(rx, ry, ru, rv) + 1;
  const insideGem = (x, y) => {
    const dx = x - cx;
    const dy = y - cy;
    if (squish) {
      let u = dx * nx + dy * ny;
      const v = -dx * ny + dy * nx;
      if (u > 0) u *= 1.26;
      return (Math.abs(u) / ru) + (Math.abs(v) / rv) <= 1.05;
    }
    return (Math.abs(dx) / rx) + (Math.abs(dy) / ry) <= 1.05;
  };
  for (let y = cy - pad; y <= cy + pad; y += 1) {
    for (let x = cx - pad; x <= cx + pad; x += 1) {
      if (!insideGem(x, y)) continue;
      const dx = x - cx;
      const dy = y - cy;
      const edge = !insideGem(x - 1, y) || !insideGem(x + 1, y) || !insideGem(x, y - 1) || !insideGem(x, y + 1);
      let tone;
      if (edge) {
        tone = dx + dy <= 0 ? T.light : T.dark;
      } else if (dx <= 0 && dy <= 0) {
        tone = T.glow;
      } else if (dx > 0 && dy > 0) {
        tone = T.dark;
      } else {
        tone = T.main;
      }
      pen.px(x, y, 1, 1, tone);
    }
  }
  if (!squish) pen.px(cx, cy - ry + 1, 1, 1, C.eggShine);
  pen.px(cx, cy, 1, 1, T.light);
}

/** 畫卵胎生專用的「帶膜框與微血管網的梨形垂掛卵黃囊」（支援 density 濃／稀、integrity 囊膜缺口、柄粗細與 2D 受壓暗紫壓扁） */
function drawYolkSac(pen, cx, cy, r, stalkX, stalkY, C, {
  P = null,
  compressed = false,
  compressor = null,
  tick = 0,
  nx = -1,
  ny = 0,
  integrity = 1,
  density = 'normal',
  stalkThick = 1,
  stalkDim = false,
  ctx = null,
} = {}) {
  const T = yolkToneSet(C, density);
  const rx = Math.max(2, Math.round(r * 1.08));
  const ryTop = Math.max(2, Math.round(r * 1.25));
  const ryBot = Math.max(2, Math.round(r * 0.95));
  const neckY = cy - ryTop;
  const tearStrength = integrity < 0.78 ? clamp((0.78 - integrity) / 0.78, 0, 1) : 0;

  // 帶微血管的卵黃柄（受壓時轉鮮明缺氧暗紫藍連續實線；高份額 2px 粗亮、低份額 1px 細淡）
  drawPixelCurve(pen, stalkX, stalkY, Math.round((stalkX + cx) / 2), Math.round((stalkY + neckY) / 2) + 1, cx, neckY, {
    color: compressed ? C.cordCompressed : stalkDim ? C.cordDim : stalkThick >= 2 ? T.main : C.stalk,
    altColor: compressed ? C.cordCompressedShade : stalkDim ? null : C.convertMid,
    thick: compressed ? 1 : stalkThick,
    alpha: stalkDim && !compressed ? 0.85 : 1,
    ctx,
  });

  // 梨形／水滴垂袋輪廓（受壓時沿真實 2D 施壓軸向凹扁）
  const insidePear = (x, y) => {
    let dx = x - cx;
    let dy = y - cy;
    if (compressed) {
      const u = dx * nx + dy * ny;
      if (u > 0) {
        dx += nx * u * 0.45;
        dy += ny * u * 0.45;
      }
    }
    const ry = dy < 0 ? ryTop : ryBot;
    const taper = dy < 0 ? 1 - 0.42 * (-dy / Math.max(1, ryTop)) : 1 + 0.08 * (dy / Math.max(1, ryBot));
    const effRx = Math.max(1, rx * taper);
    return (dx / effRx) ** 2 + (dy / ry) ** 2 <= 1;
  };

  for (let y = cy - ryTop - 1; y <= cy + ryBot + 1; y += 1) {
    for (let x = cx - rx - 1; x <= cx + rx + 1; x += 1) {
      if (!insidePear(x, y)) continue;
      const dx = x - cx;
      const dy = y - cy;
      const edge = !insidePear(x - 1, y) || !insidePear(x + 1, y) || !insidePear(x, y - 1) || !insidePear(x, y + 1);
      if (edge) {
        // 低完整度（integrity < 0.78）：外圍囊膜框出現缺口／破損
        if (tearStrength > 0 && hash01(x * 1.9 + 3, y * 2.3 + 1) < tearStrength * 0.62) continue;
        pen.px(x, y, 1, 1, compressed ? C.compressedDeep : (dx + dy > 0 ? C.eggShade : C.membrane));
        continue;
      }
      const tone = compressed
        ? (dx + dy > r * 0.4 ? C.compressedDeep : C.compressed)
        : (dx + dy > r * 0.6 ? T.dark : (dx <= 0 && dy <= 0 ? T.glow : T.main));
      pen.px(x, y, 1, 1, tone);
    }
  }

  // 囊面 2 條細微血管紋（濃時更明顯、稀時轉淡、受壓轉暗紫缺血血管）
  for (let step = 0; step <= Math.max(2, Math.round(r * 1.4)); step += 1) {
    const t = step / Math.max(1, Math.round(r * 1.4));
    const vy = Math.round(neckY + 1 + t * (ryTop + ryBot * 0.55));
    const vxL = Math.round(cx - Math.sin(t * Math.PI * 0.85) * rx * 0.55);
    const vxR = Math.round(cx + Math.sin(t * Math.PI * 0.75) * rx * 0.45);
    const vColor = compressed ? C.compressedVessel : density === 'pale' ? C.eggShade : C.convertMid;
    if (insidePear(vxL, vy)) pen.px(vxL, vy, 1, 1, vColor);
    if (r >= 3 && step % 2 === 0 && insidePear(vxR, vy)) pen.px(vxR, vy, 1, 1, compressed ? C.compressedVessel : density === 'pale' ? C.membrane : C.placentaLight);
  }

  pen.px(cx - Math.max(1, Math.floor(rx * 0.35)), cy - Math.max(0, Math.floor(ryTop * 0.15)), 1, 1, compressed ? C.compressedVessel : T.light);

  // 受壓時在壓迫物與卵黃囊交界弧面畫閃爍亮邊
  if (compressed && P) {
    drawContactBlink(pen, P, tick, compressor, insidePear, {
      x0: cx - rx - 1, x1: cx + rx + 1, y0: cy - ryTop - 1, y1: cy + ryBot + 1,
    }, { x: cx, y: cy });
  }
}

/** 計算同殼多黃／同殼同黃巨蛋的安全幾何（隨同窩他蛋收斂並夾緊在宮腔內，絕不被宮壁切平；供羊膜囊與巨蛋共用對齊） */
export function getSharedEggGeom(organ, members, layout) {
  // 壳的形状看已揭晓成员总数，中心与尺寸只取有投影坐标的成员。
  const count = organ.embryoIds?.length || members.length;
  const m = getCavityMetrics(layout);
  let cx = Math.round(members.reduce((s, item) => s + item.x, 0) / members.length);
  let cy = Math.round(members.reduce((s, item) => s + item.y, 0) / members.length);
  const avgSize = members.reduce((s, item) => s + item.fetus.size, 0) / members.length;
  const hasOtherSiblings = (layout?.fetuses?.length || 0) > members.length;
  const crowdMult = hasOtherSiblings ? 0.72 : 1;

  const isDual = count === 2 && organ.shared === 'outer';
  const rawMaxRx = Math.max(6, Math.round(m.innerRx * (hasOtherSiblings ? 0.56 : 0.88)));
  const rawMaxRy = Math.max(7, Math.round(m.innerRy * (hasOtherSiblings ? 0.44 : 0.8)));

  let rx = isDual
    ? clamp(Math.round((avgSize * 1.15 + 3) * crowdMult), 7, rawMaxRx)
    : clamp(Math.round((avgSize * (count >= 4 ? 1.55 : count === 3 ? 1.38 : 1.18) + 2) * crowdMult), 8, rawMaxRx);
  let ryTop = isDual
    ? clamp(Math.round((avgSize * 0.92 + 2) * crowdMult), 6, rawMaxRy)
    : clamp(Math.round(rx * 1.08), 8, rawMaxRy);
  let ryBot = isDual
    ? clamp(Math.round((avgSize * 0.88 + 2) * crowdMult), 6, rawMaxRy)
    : clamp(Math.round(rx * 0.96), 7, rawMaxRy);

  // 先上下夾進宮腔，再依該高度的局部宮腔內寬夾左右（必要時等比縮小），絕不撞出宮壁被切平
  cy = clamp(cy, Math.ceil(m.cavityTop + ryTop + 2), Math.floor(m.cavityBottom - ryBot - 2));
  const localHalfW = Math.min(
    m.innerHalfW(cy),
    m.innerHalfW(Math.max(m.cavityTop + 1, cy - Math.round(ryTop * 0.65))),
    m.innerHalfW(Math.min(m.cavityBottom - 1, cy + Math.round(ryBot * 0.65))),
  );
  if (rx > localHalfW - 2) {
    const shrink = Math.max(0.55, (localHalfW - 2) / Math.max(1, rx));
    rx = Math.max(6, Math.floor(rx * shrink));
    ryTop = Math.max(6, Math.floor(ryTop * shrink));
    ryBot = Math.max(6, Math.floor(ryBot * shrink));
  }
  const maxOffsetX = Math.max(0, localHalfW - rx - 2);
  cx = clamp(cx, Math.round(m.cx - maxOffsetX), Math.round(m.cx + maxOffsetX));

  return { cx, cy, rx, ryTop, ryBot, avgRy: Math.round((ryTop + ryBot) * 0.5), isDual };
}

/**
 * 畫同殼多黃（outer）或同殼同黃（all）的巨卵，支援 2～5 胎、份額不均（shares）、殼裂（integrity）與 2D 受壓（compressedBy）：
 * - outer：無分隔線多黃巨蛋；份額不均改以濃橙金／稀淡黃色階區分，不與 reserve 大小相衝
 * - all：單巨黃（胎轉卵生為菱形琥珀晶核）＋柔和濃稀過渡＋強弱大小／明暗各異的外緣胚點
 */
function drawSharedShellEgg(hookCtx, organ, members, C) {
  const { pen, P, layout, fetusPositions, tick = 0 } = hookCtx;
  const count = organ.embryoIds.length;
  const first = members[0].fetus;
  const isLattice = first.sprite.type === '胎转卵生';
  const compressed = isEffectivelyCompressed(organ);
  const compressor = resolveCompressor(organ, fetusPositions);
  const integrity = clamp(Number(organ.integrity ?? 1), 0, 1);
  const shares = organ.shares || null;

  const { cx, cy, rx, ryTop, ryBot, avgRy, isDual } = getSharedEggGeom(organ, members, layout);
  const axis = compressionAxis(cx, cy, compressor);

  const insideEgg = (x, y) => {
    let dx = x - cx;
    let dy = y - cy;
    if (compressed) {
      const u = dx * axis.nx + dy * axis.ny;
      if (u > 0) {
        dx += axis.nx * u * 0.28;
        dy += axis.ny * u * 0.28;
      }
    }
    const ry = dy < 0 ? ryTop : ryBot;
    const waist = isDual ? 1 - 0.1 * Math.exp(-((dx / Math.max(2, rx * 0.32)) ** 2)) : 1;
    const effRy = Math.max(2, ry * waist);
    return (dx / rx) ** 2 + (dy / effRy) ** 2 <= 1;
  };

  for (let y = cy - ryTop - 1; y <= cy + ryBot + 1; y += 1) {
    for (let x = cx - rx - 1; x <= cx + rx + 1; x += 1) {
      if (insideEgg(x, y)) {
        const outerEdge = !insideEgg(x - 1, y) || !insideEgg(x + 1, y) || !insideEgg(x, y - 1) || !insideEgg(x, y + 1);
        const shade = !insideEgg(x + 1, y + 1) || (!insideEgg(x + 1, y) && !insideEgg(x, y + 1));
        const innerRing = !outerEdge && (!insideEgg(x - 2, y) || !insideEgg(x + 2, y) || !insideEgg(x, y - 2) || !insideEgg(x, y + 2));
        const onLattice = isLattice && ((((x + y) % 4) + 4) % 4 === 0 || (((x - y) % 4) + 4) % 4 === 0);
        let tone = shade ? C.eggShade : innerRing ? C.eggShine : C.eggShell;
        if (onLattice) tone = C.lattice;
        pen.px(x, y, 1, 1, tone);
      } else if (insideEgg(x - 1, y) || insideEgg(x + 1, y) || insideEgg(x, y - 1) || insideEgg(x, y + 1)) {
        pen.px(x, y, 1, 1, P.cavityDeep);
      }
    }
  }

  const reserve = clamp(Number(organ.reserve ?? 1), 0, 1);
  const drawCore = (x, y, r, opts) => (isLattice ? drawCrystalYolkCore(pen, x, y, r, C, opts) : drawYolkOrb(pen, x, y, r, C, opts));
  const shiftX = compressed ? Math.round(-axis.nx * 2) : 0;
  const shiftY = compressed ? Math.round(-axis.ny * 2) : 0;

  if (organ.shared === 'outer') {
    const ox = Math.max(3, Math.round(rx * 0.44));
    const oy = Math.max(3, Math.round(ryBot * 0.42));
    let slots;
    let baseYr;
    if (count === 2) {
      slots = [[-ox, 0], [ox, 0]];
      baseYr = Math.max(2, Math.round(Math.min(rx * 0.34, ryBot * 0.56) * Math.sqrt(Math.max(0.25, reserve))));
    } else if (count === 3) {
      slots = [[0, -Math.round(oy * 0.95)], [-ox, Math.round(oy * 0.72)], [ox, Math.round(oy * 0.72)]];
      baseYr = Math.max(2, Math.round(Math.min(rx * 0.28, ryBot * 0.38) * Math.sqrt(Math.max(0.25, reserve))));
    } else if (count === 4) {
      const gx = Math.max(3, Math.round(rx * 0.4));
      const gy = Math.max(3, Math.round(ryBot * 0.4));
      slots = [[-gx, -gy], [gx, -gy], [-gx, gy], [gx, gy]];
      baseYr = Math.max(2, Math.round(Math.min(rx * 0.25, ryBot * 0.32) * Math.sqrt(Math.max(0.25, reserve))));
    } else {
      const gx = Math.max(4, Math.round(rx * 0.5));
      const gy = Math.max(4, Math.round(ryBot * 0.48));
      slots = [[0, 0], [-gx, -gy + 1], [gx, -gy + 1], [-gx, gy], [gx, gy]];
      baseYr = Math.max(2, Math.round(Math.min(rx * 0.21, ryBot * 0.27) * Math.sqrt(Math.max(0.25, reserve))));
    }
    // 共用不均衡：大小完全留給 reserve，份額改由「濃橙金 ↔ 稀淡白黃」表達
    slots.forEach(([dx, dy], i) => {
      const id = organ.embryoIds?.[i];
      const share = shares && id != null ? (shares[id] ?? 1 / count) : 1 / count;
      const density = shares ? (share >= 0.58 ? 'rich' : share <= 0.42 ? 'pale' : 'normal') : 'normal';
      drawCore(cx + dx + shiftX, cy + dy + shiftY, baseYr, { density, squish: compressed, nx: axis.nx, ny: axis.ny });
    });
  } else {
    const yr = Math.max(3, Math.round(Math.min(rx * 0.58, ryBot * 0.64) * Math.sqrt(Math.max(0.28, reserve))));
    // all 共用不均衡：巨黃呈上下／左右濃稀漸層（強勢側濃橙金、弱勢側稀淡黃），且強勢胚點亮大、弱勢胚點淡小
    let biasY = 0;
    if (shares && organ.embryoIds?.length >= 2) {
      const s0 = shares[organ.embryoIds[0]] ?? 0.5;
      const s1 = shares[organ.embryoIds[1]] ?? 0.5;
      biasY = s0 > s1 + 0.1 ? -1 : s1 > s0 + 0.1 ? 1 : 0;
    }
    drawCore(cx + shiftX, cy + 1 + biasY + shiftY, yr, { density: shares ? 'rich' : 'normal', squish: compressed, nx: axis.nx, ny: axis.ny });
    if (shares && !isLattice) {
      // 弱勢那半邊以弧形柔和漸層淡化（濃橘金 → 常態金 → 稀淡黃，不用生硬棋盤格）
      const paleDir = biasY <= 0 ? 1 : -1;
      for (let dy = -yr; dy <= yr; dy += 1) {
        for (let dx = -yr; dx <= yr; dx += 1) {
          const dist = Math.hypot(dx, dy);
          if (dist > yr - 0.35) continue;
          const curve = (dx * dx) / Math.max(4, yr * yr * 2.6);
          const rel = (dy * paleDir) / Math.max(1, yr) - curve;
          if (rel > 0.42) {
            pen.px(cx + shiftX + dx, cy + 1 + biasY + shiftY + dy, 1, 1, dist > yr * 0.78 ? C.yolkPaleDark : C.yolkPale);
          } else if (rel > 0.14) {
            pen.px(cx + shiftX + dx, cy + 1 + biasY + shiftY + dy, 1, 1, C.yolk);
          }
        }
      }
    }
    const orbitR = yr + 1.4;
    const nBuds = Math.min(count, 5);
    for (let i = 0; i < nBuds; i += 1) {
      const ang = -Math.PI / 2 + (i * Math.PI * 2) / nBuds;
      const bx = Math.round(cx + shiftX + Math.cos(ang) * orbitR);
      const by = Math.round(cy + 1 + biasY + shiftY + Math.sin(ang) * orbitR);
      const id = organ.embryoIds?.[i];
      const share = shares && id != null ? (shares[id] ?? 1 / count) : 1 / count;
      if (insideEgg(bx, by)) {
        if (shares && share >= 0.58) {
          pen.px(bx - 1, by, 3, 2, P.fetus);
          pen.px(bx, by, 2, 1, P.fetusLight);
        } else if (shares && share <= 0.42) {
          pen.px(bx, by, 1, 1, C.cordDim);
        } else {
          pen.px(bx, by, 2, 2, P.fetus);
          pen.px(bx, by, 1, 1, P.fetusLight);
        }
      }
    }
  }

  pen.px(cx - Math.round(rx * 0.46), cy - Math.round(ryTop * 0.46), 2, 1, C.eggShine);
  pen.px(cx - Math.round(rx * 0.36), cy - Math.round(ryTop * 0.6), 1, 1, C.eggShine);

  // 低完整度（integrity < 0.78）：蛋殼表面鋸齒暗裂紋
  drawEggCrack(pen, cx, cy, rx, avgRy, integrity, C);

  // 受壓警示：在壓迫物與巨蛋交界弧面畫閃爍亮邊
  if (compressed) {
    drawContactBlink(pen, P, tick, compressor, insideEgg, {
      x0: cx - rx - 1, x1: cx + rx + 1, y0: cy - ryTop - 1, y1: cy + ryBot + 1,
    }, { x: cx, y: cy });
  }
}

/** 畫卵黃器官（固定在 cavity 腔內層；支援卵生／卵胎生／胎轉卵生轉後的不均衡 shares、完整度 integrity 與 2D 擠壓 compressedBy） */
function drawYolkOrgan(hookCtx, organ, C, pass) {
  const { ctx, pen, P, fetusPositions, skipFetusIds, tick = 0 } = hookCtx;
  const members = (organ.embryoIds || []).map((id) => fetusPositions.get(id)).filter(Boolean);
  if (members.length === 0) return;

  const first = members[0].fetus;
  const eggForm = !isFetalForm(first.sprite.type, first.sprite.stage);
  const reserve = clamp(Number(organ.reserve ?? 0.6), 0, 1);
  const integrity = clamp(Number(organ.integrity ?? 1), 0, 1);
  const compressed = isEffectivelyCompressed(organ);
  const compressor = resolveCompressor(organ, fetusPositions);
  const shares = organ.shares || null;

  if (eggForm && organ.embryoIds.length >= 2 && (organ.shared === 'outer' || organ.shared === 'all')) {
    if (pass === 'before') {
      for (const m of members) skipFetusIds.add(m.fetus.embryoId);
    } else {
      drawSharedShellEgg(hookCtx, organ, members, C);
    }
    return;
  }

  if (eggForm) {
    if (pass !== 'after') return;
    const isLattice = first.sprite.type === '胎转卵生';
    for (const pos of members) {
      const axis = compressionAxis(pos.x, pos.y, compressor);
      const eggRx = Math.max(3, Math.round(pos.fetus.size * 0.52));
      const eggRy = Math.max(4, Math.round(pos.fetus.size * 0.64));
      // 單顆蛋受壓：在壓迫物與蛋殼交界弧面畫閃爍亮邊（不在白殼塗髒暗塊）
      if (compressed) {
        const ex = Math.round(pos.x);
        const ey = Math.round(pos.y);
        const insideSingleEgg = (x, y) => ((x - ex) / Math.max(1, eggRx)) ** 2 + ((y - ey) / Math.max(1, eggRy)) ** 2 <= 1;
        drawContactBlink(pen, P, tick, compressor, insideSingleEgg, {
          x0: ex - eggRx - 1, x1: ex + eggRx + 1, y0: ey - eggRy - 1, y1: ey + eggRy + 1,
        }, { x: ex, y: ey });
      }
      if (reserve > 0.02) {
        const maxR = Math.max(2, Math.round(pos.fetus.size * (isLattice ? 0.38 : 0.44)));
        const r = Math.max(1, Math.round(maxR * Math.sqrt(reserve)));
        const baseY = Math.round(pos.y + Math.max(1, pos.fetus.size * (isLattice ? 0.1 : 0.14)));
        // 單顆素面蛋受壓時，先用蛋殼底色蓋掉原本居中的淡影，讓受擊擠偏的 2D 變形卵黃乾淨清楚
        if (compressed && !isLattice) {
          pen.ellipse(Math.round(pos.x), baseY, Math.max(2, r), Math.max(2, r), C.eggShell);
        }
        const shiftX = compressed ? Math.round(-axis.nx * 2) : 0;
        const shiftY = compressed ? Math.round(-axis.ny * 1.8) : 0;
        const yx = Math.round(pos.x + shiftX);
        const yy = clamp(Math.round(baseY + shiftY), Math.round(pos.y - eggRy + r), Math.round(pos.y + eggRy - r));
        if (isLattice) {
          ctx.save();
          ctx.globalAlpha = 0.78;
          drawCrystalYolkCore(pen, yx, yy, r, C, { squish: compressed, nx: axis.nx, ny: axis.ny });
          ctx.restore();
        } else {
          drawYolkOrb(pen, yx, yy, r, C, { squish: compressed, nx: axis.nx, ny: axis.ny });
        }
      }
      // 低完整度（integrity < 0.78）：蛋殼表面鋸齒暗裂紋（畫在卵黃之後確保裂紋清楚）
      drawEggCrack(pen, Math.round(pos.x), Math.round(pos.y), eggRx, eggRy, integrity, C);
    }
    return;
  }

  // 卵胎生胎兒形態：改畫在前景層（after）讓微血管梨形卵黃囊、份額不均柄粗細與受壓缺氧紫藍柄絕不被大胎兒遮蔽
  if (pass !== 'after') return;

  // 同殼共用同一顆大梨形卵黃囊（all）
  if (members.length >= 2 && organ.shared === 'all') {
    const baseCx = Math.round(members.reduce((s, item) => s + item.x, 0) / members.length);
    const baseCy = Math.round(members.reduce((s, item) => s + item.y, 0) / members.length) + 5;
    const axis = compressionAxis(baseCx, baseCy, compressor);
    const cx = compressed ? Math.round(baseCx - axis.nx * 1.5) : baseCx;
    const cy = compressed ? Math.round(baseCy - axis.ny * 1.5) : baseCy;
    const avgSize = members.reduce((s, item) => s + item.fetus.size, 0) / members.length;
    const r = Math.max(3, Math.round((2.5 + avgSize * 0.32) * Math.sqrt(Math.max(0.15, reserve))));
    // 先畫各胎連往共用卵黃囊的卵黃柄（強勢 2px 粗亮、弱勢 1px 細淡、受壓紫藍實線）
    const neckY = cy - Math.max(2, Math.round(r * 1.2));
    for (const pos of members) {
      const belly = getFetusBelly(pos);
      const share = shares ? (shares[pos.fetus.embryoId] ?? 1 / members.length) : 1 / members.length;
      const thick = shares && share >= 0.58 ? 2 : 1;
      const dim = Boolean(shares && share <= 0.42);
      drawPixelCurve(pen, belly.x, belly.y, Math.round((belly.x + cx) / 2), Math.round((belly.y + neckY) / 2) + 1, cx, neckY, {
        color: compressed ? C.cordCompressed : dim ? C.cordDim : thick >= 2 ? C.yolkLight : C.stalk,
        altColor: compressed ? C.cordCompressedShade : dim ? null : C.convertMid,
        thick: compressed ? 1 : thick,
        alpha: dim && !compressed ? 0.85 : 1,
        ctx,
      });
    }
    drawYolkSac(pen, cx, cy, r, cx, neckY, C, { P, compressed, compressor, tick, nx: axis.nx, ny: axis.ny, integrity, stalkThick: 1, ctx });
    return;
  }

  // 各自梨形卵黃囊（none 或 outer 同殼多囊）：多胎時略收緊水平偏距避免互疊，受壓時沿 2D 軸退讓凹扁
  const totalFetuses = fetusPositions?.size || members.length;
  const offsetMult = totalFetuses >= 3 ? 0.34 : totalFetuses === 2 ? 0.39 : 0.48;
  for (const pos of members) {
    const belly = getFetusBelly(pos);
    const sway = tick ? Math.round(Math.sin(tick / 950 + pos.fetus.embryoId) * 1) : 0;
    const offset = clamp(Math.round(pos.fetus.size * offsetMult), 3, 7);
    const baseYx = Math.round(belly.x + belly.frontDir * offset + sway);
    const baseYy = Math.round(belly.y + Math.max(3, Math.round(pos.fetus.size * 0.25)));
    if (reserve <= 0.02) {
      const vx = Math.round(belly.x + belly.frontDir * 3);
      const vy = Math.round(belly.y + 2);
      pen.line(belly.x, belly.y, vx, vy, C.yolkVestige);
      pen.px(vx, vy, 2, 1, C.yolkVestige);
      continue;
    }
    const count = members.length;
    const share = shares ? (shares[pos.fetus.embryoId] ?? 1 / count) : 1 / count;
    const density = shares && count >= 2 ? (share >= 0.58 ? 'rich' : share <= 0.42 ? 'pale' : 'normal') : 'normal';
    const r = Math.max(2, Math.round((2 + pos.fetus.size * 0.28) * Math.sqrt(reserve)));
    const axis = compressionAxis(baseYx, baseYy, compressor);
    const yx = compressed ? Math.round(baseYx - axis.nx * 1.6) : baseYx;
    const yy = compressed ? Math.round(baseYy - axis.ny * 1.6) : baseYy;
    drawYolkSac(pen, yx, yy, r, belly.x, belly.y, C, {
      P,
      compressed,
      compressor,
      tick,
      nx: axis.nx,
      ny: axis.ny,
      integrity,
      density,
      stalkThick: shares && count >= 2 && share >= 0.58 ? 2 : 1,
      stalkDim: Boolean(shares && count >= 2 && share <= 0.42),
      ctx,
    });
  }
}

// ============================================================================
// 胎轉卵生轉換中（placenta → converting → yolk）三種過渡方案
// ============================================================================

function drawConvertingOrgan(hookCtx, organ, C, pass) {
  const { ctx, pen, fetusPositions } = hookCtx;
  const variant = organ.convertStyle || 'peel';
  const target = (organ.embryoIds || []).map((id) => fetusPositions.get(id)).find(Boolean);
  if (!target) return;
  const geom = computePlacentaGeom(organ, hookCtx.layout, fetusPositions);
  if (!geom) return;
  const belly = getFetusBelly(target);

  if (pass === 'back') {
    const dir = geom.side < 0 ? -1 : 1;
    const m = geom.metrics;
    if (variant === 'peel') {
      const thickness = Math.max(4, Math.round(geom.rx * 0.85));
      const ry = Math.max(6, Math.round(geom.ry * 0.98));
      for (let y = geom.cy - ry; y <= geom.cy + ry; y += 1) {
        const ny = (y - geom.cy) / ry;
        if (Math.abs(ny) >= 1) continue;
        const wallX = m.cx + dir * m.innerHalfW(y);
        const peelGap = Math.round(Math.abs(ny) ** 1.35 * 4.2);
        const startX = wallX - dir * peelGap;
        const len = Math.max(2, Math.round(thickness * Math.sqrt(1 - ny * ny)));
        for (let step = 0; step < len; step += 1) {
          const x = Math.round(startX - dir * step);
          const u = step / Math.max(1, len - 1);
          const color = step === 0 ? C.placentaDeep : u < 0.34 ? C.placenta : u < 0.68 ? C.convertMid : C.yolk;
          pen.px(x, y, 1, 1, color);
        }
      }
      const tipWallTop = m.cx + dir * (m.innerHalfW(geom.cy - ry + 2) - 4);
      const tipWallBot = m.cx + dir * (m.innerHalfW(geom.cy + ry - 2) - 4);
      pen.px(tipWallTop, geom.cy - ry + 2, 2, 1, C.yolkLight);
      pen.px(tipWallBot, geom.cy + ry - 2, 2, 1, C.yolkLight);

      const yolkX = belly.x + belly.frontDir * 4;
      const yolkY = belly.y + 3;
      drawPixelCurve(pen, geom.insertX - dir * 1, geom.cy, Math.round((geom.insertX + yolkX) / 2), geom.cy + 2, yolkX, yolkY, {
        color: C.convertWarm,
        altColor: C.yolkLight,
        thick: 1,
      });
      drawYolkOrb(pen, yolkX, yolkY, 3, C);
    } else if (variant === 'retract') {
      for (let dy = -6; dy <= 6; dy += 1) {
        const y = geom.cy + dy;
        const wx = m.cx + dir * (m.innerHalfW(y) - 1);
        pen.px(wx, y, 1, 1, Math.abs(dy) % 2 === 0 ? C.placenta : C.placentaDeep);
      }
      const orbX = Math.round(belly.x * 0.42 + (m.cx + dir * (m.innerHalfW(geom.cy) - 4)) * 0.58);
      const orbY = Math.round(belly.y + 4);
      const r = Math.max(3, Math.round(target.fetus.size * 0.36));
      for (let y = orbY - r; y <= orbY + r; y += 1) {
        for (let x = orbX - r; x <= orbX + r; x += 1) {
          const d = Math.hypot(x - orbX, y - orbY);
          if (d > r + 0.2) continue;
          const t = ((x - orbX) * -dir + r) / Math.max(1, r * 2);
          const tone = d > r - 0.7 ? C.placentaDeep : t < 0.38 ? C.placenta : t < 0.68 ? C.convertMid : C.yolk;
          pen.px(x, y, 1, 1, tone);
        }
      }
      pen.px(orbX - dir, orbY - 1, 1, 1, C.yolkLight);
      drawPixelCurve(pen, orbX, orbY, Math.round((orbX + belly.x) / 2), orbY + 1, belly.x, belly.y, {
        color: C.yolk,
        altColor: C.convertWarm,
        thick: 1,
      });
    } else {
      const orbX = target.x + belly.frontDir * 1;
      const orbY = target.y + Math.max(4, Math.round(target.fetus.size * 0.52));
      pen.ellipse(orbX, orbY, 5, 3, C.placenta);
      pen.ellipse(orbX, orbY, 4, 2, C.convertMid);
      pen.ellipse(orbX, orbY, 3, 2, C.yolk);
      pen.px(orbX - 1, orbY - 1, 1, 1, C.yolkLight);
      drawPixelCurve(pen, orbX, orbY - 1, belly.x, orbY - 1, belly.x, belly.y, { color: C.stalk });
    }
    return;
  }

  const rx = Math.max(6, Math.round(target.fetus.size * target.fetus.squeeze * 0.82) + 3);
  const ry = Math.max(7, Math.round(target.fetus.size * 0.9) + 4);
  const cx = target.x;
  const cy = target.y + (variant === 'cocoon' ? 2 : 0);

  ctx.save();
  if (variant === 'peel') {
    ctx.globalAlpha = 0.92;
    for (let deg = 0; deg < 360; deg += 4) {
      if ((deg >= 40 && deg <= 88) || (deg >= 145 && deg <= 205) || (deg >= 260 && deg <= 312)) continue;
      const a = (deg * Math.PI) / 180;
      const x = Math.round(cx + Math.cos(a) * rx);
      const y = Math.round(cy + Math.sin(a) * ry);
      pen.px(x, y, 1, 1, deg % 16 === 0 ? C.eggShine : C.eggShell);
    }
  } else if (variant === 'retract') {
    ctx.globalAlpha = 0.94;
    for (let deg = 0; deg < 360; deg += 3) {
      const inTop = deg >= 205 && deg <= 335;
      const inBot = deg >= 25 && deg <= 155;
      if (!inTop && !inBot) continue;
      const a = (deg * Math.PI) / 180;
      const x = Math.round(cx + Math.cos(a) * rx);
      const y = Math.round(cy + Math.sin(a) * ry);
      pen.px(x, y, 1, 1, deg % 12 === 0 ? C.eggShine : C.eggShell);
      const x2 = Math.round(cx + Math.cos(a) * (rx - 1));
      const y2 = Math.round(cy + Math.sin(a) * (ry - 1));
      pen.px(x2, y2, 1, 1, deg % 9 === 0 ? C.lattice : C.eggShade);
    }
  } else {
    for (let deg = 0; deg < 360; deg += 2) {
      const a = (deg * Math.PI) / 180;
      const localRy = Math.sin(a) < 0 ? ry * 1.12 : ry * 1.05;
      const x = Math.round(cx + Math.cos(a) * (rx + 1));
      const y = Math.round(cy + Math.sin(a) * localRy);
      ctx.globalAlpha = deg % 12 === 0 ? 0.55 : 0.95;
      pen.px(x, y, 1, 1, deg % 14 === 0 ? C.lattice : C.eggShell);
    }
    ctx.globalAlpha = 0.85;
    pen.px(cx - Math.round(rx * 0.55), cy - Math.round(ry * 0.55), 2, 1, C.eggShine);
    pen.px(cx - 2, cy + ry - 1, 2, 1, C.yolkLight);
    pen.px(cx + 2, cy + ry - 2, 1, 1, C.yolk);
  }
  ctx.restore();
}

// ============================================================================
// 3. 不定型組織（AMORPHOUS）：
//    - face: 'cavity'（游離）→ 羊水中漂浮的「星狀觸手軟團」（凹腰＋放射偽足＋亮核泡）
//    - face: 'posterior'|'anterior'（沾黏）→ 緊貼宮壁的「根鬚菌毯吸盤墊」（平攤＋抓壁根鬚＋高效率亮核）
// ============================================================================

/** 計算不定型組織的幾何位置與半徑（供本體、前景供養絲與擠佔覆蓋層共用） */
function computeAmorphousGeom(organ, layout, fetusPositions, tick = 0) {
  const pos = normalizeOrganPosition(organ.position, 'amorphous');
  const { side, height, face } = pos;
  const isCavity = face === 'cavity';
  const isAdhered = !isCavity;
  const previa = getPreviaGrade(pos);
  const scale = getPlacentaScale(layout.days, layout.stage);
  if (scale <= 0) return null;

  const m = getCavityMetrics(layout);
  const baseR = Math.max(3, Math.round(Math.min(m.innerRx * 0.42, 3 + 5.8 * scale)));

  let cy = m.descentY(height);
  if (height === -3) {
    cy = m.cavityTop + Math.max(2, Math.round(baseR * (isAdhered ? 0.55 : 0.9)));
  } else if (height === 0) {
    if (isAdhered && previa === 'complete') cy = m.cavityBottom - Math.max(1, Math.round(baseR * 0.25));
    else if (isAdhered && previa === 'partial') cy = m.cavityBottom - Math.max(2, Math.round(baseR * 0.42));
    else if (isAdhered && previa === 'marginal') cy = m.cavityBottom - Math.max(2, Math.round(baseR * 0.6));
    else cy = m.cavityBottom - Math.max(3, Math.round(baseR * 0.75));
  } else if (height === -1) {
    cy = Math.min(cy, m.cavityBottom - baseR - 4);
  }

  let cx = m.sideX(side, cy);
  if (isAdhered && previa === 'complete') {
    cx = m.cx;
  } else if (isAdhered && previa === 'partial') {
    cx = m.cx + Math.sign(side) * Math.max(2, Math.round(baseR * 0.55));
  } else if (isAdhered && previa === 'marginal') {
    cx = m.cx + Math.sign(side) * Math.max(5, baseR + m.osHalfW);
  } else if (isCavity) {
    const hw = m.innerHalfW(cy);
    if (Math.abs(side) === 2) cx = m.cx + Math.sign(side) * Math.max(6, Math.round(hw * 0.7));
    if (tick) cy += Math.round(Math.sin(tick / 900 + side) * 1);
  }

  const sideWallCling = isAdhered && Math.abs(side) === 2 && height !== -3 && height !== 0;
  const rx = isCavity
    ? baseR
    : sideWallCling ? Math.max(3, Math.round(baseR * 0.72)) : Math.max(5, Math.round(baseR * (previa === 'complete' ? 1.65 : 1.42)));
  const ry = isCavity
    ? baseR
    : sideWallCling ? Math.max(5, Math.round(baseR * 1.48)) : Math.max(3, Math.round(baseR * 0.74));
  const compressor = resolveCompressor(organ, fetusPositions);

  return {
    side, height, face, isCavity, isAdhered, isAnterior: face === 'anterior', previa, sideWallCling,
    wallFlank: sideWallCling,
    cx: Math.round(cx), cy: Math.round(cy), baseR, rx, ry,
    insertX: Math.round(cx), insertY: Math.round(cy),
    compressor,
  };
}

/** 計算不定型組織供養絲連向史萊姆胎體的外側接點（依實際圖塊像素半徑，接在外側下緣／底緣，完全避開臉部亮核與雙眼） */
function getAmorphousAttachPoint(target, geom) {
  const size = target.fetus?.size || 10;
  // 對齊 uterus_render.js 的 fetusHeightFor(size) = round((32 * size) / 10 * 0.66)
  const pxH = Math.max(6, Math.round((32 * size) / 10 * 0.66));
  const rx = Math.max(3, Math.round(pxH * 0.37));
  const ry = Math.max(3, Math.round(pxH * 0.35));
  const dx = geom.cx - target.x;
  const dy = geom.cy - target.y;
  const dirX = dx === 0 ? (geom.side < 0 ? -1 : 1) : Math.sign(dx);

  // 組織在正下方（如完全前置）→ 接史萊姆最底緣
  if (dy > Math.abs(dx) * 0.75 + 2) {
    return {
      x: Math.round(target.x + dirX * Math.min(2, Math.round(rx * 0.2))),
      y: Math.round(target.y + ry),
      tangentX: 1,
      tangentY: 0,
    };
  }
  // 組織在正上方（宮頂）→ 接史萊姆外側肩緣（繞開臉與兔耳正中）
  if (dy < -Math.abs(dx) * 0.75 - 2) {
    return {
      x: Math.round(target.x + dirX * Math.round(rx * 0.9)),
      y: Math.round(target.y - Math.round(ry * 0.3)),
      tangentX: 0,
      tangentY: 1,
    };
  }
  // 組織在左／右側或前壁正中 → 接朝向該側的外側下緣（完全在臉部亮核外側）
  return {
    x: Math.round(target.x + dirX * rx),
    y: Math.round(target.y + Math.round(ry * 0.55)),
    tangentX: 0,
    tangentY: 1,
  };
}

/** 畫不定型組織的活動伸縮供養絲（支援共用份額不均 shares 粗亮多股 vs 單股細絲，以及受壓缺氧紫藍實線；接於體側／底緣不遮臉） */
function drawAmorphousStrands(hookCtx, organ, geom, C) {
  const { ctx, pen, fetusPositions, tick = 0 } = hookCtx;
  const targets = (organ.embryoIds || []).map((id) => fetusPositions.get(id)).filter(Boolean);
  const compressed = isEffectivelyCompressed(organ);
  const efficiency = clamp(Number(organ.efficiency ?? 1), 0.2, 1.2);
  const lowEff = !compressed && efficiency < 0.55;
  const shares = organ.shares || null;
  const sway = tick ? Math.sin(tick / 800 + geom.side) * 1.2 : 0;

  for (const target of targets) {
    const attach = getAmorphousAttachPoint(target, geom);
    const dist = Math.hypot(attach.x - geom.cx, attach.y - geom.cy);
    const ctrlX = Math.round((geom.cx + attach.x) / 2 + (geom.cx <= attach.x ? -1 : 1) + sway);
    const ctrlY = Math.round((geom.cy + attach.y) / 2 + 1 + sway * 0.5);
    const share = shares ? (shares[target.fetus.embryoId] ?? 1 / targets.length) : 1 / targets.length;
    const strong = Boolean(!compressed && !lowEff && shares && targets.length >= 2 && share >= 0.58);
    const weak = Boolean(!compressed && (lowEff || (shares && targets.length >= 2 && share <= 0.42)));
    const mainColor = compressed ? C.cordCompressed : weak ? C.cordDim : strong ? C.amorphousNode : C.amorphousStrand;
    const altColor = compressed ? C.cordCompressedShade : weak ? null : C.amorphousNode;
    drawPixelCurve(pen, geom.cx, geom.cy, ctrlX, ctrlY, attach.x, attach.y, {
      color: mainColor,
      altColor,
      thick: strong ? 2 : 1,
      dashed: false,
      alpha: weak ? 0.82 : 1,
      ctx,
    });
    if (!compressed && !weak && (strong || geom.isAdhered || dist <= 15)) {
      const tx = attach.tangentX * 2;
      const ty = attach.tangentY * 2;
      drawPixelCurve(pen, geom.cx - tx, geom.cy - ty, ctrlX - tx, ctrlY - ty - 1, attach.x - tx, attach.y - ty, { color: strong ? C.amorphousRim : C.amorphousStrand, alpha: 0.85, ctx });
      drawPixelCurve(pen, geom.cx + tx, geom.cy + ty, ctrlX + tx, ctrlY + ty + 1, attach.x + tx, attach.y + ty, { color: C.amorphousRoot, alpha: 0.85, ctx });
    }
  }
}

function drawAmorphousOrgan(hookCtx, organ, geom, C) {
  const { ctx, pen, tick = 0 } = hookCtx;
  const { cx, cy, baseR, isCavity, isAnterior, previa } = geom;
  const compressed = isEffectivelyCompressed(organ);
  const axis = compressionAxis(cx, cy, geom.compressor);
  const integrity = clamp(Number(organ.integrity ?? 1), 0, 1);
  const efficiency = clamp(Number(organ.efficiency ?? 1), 0.2, 1.2);
  const erosion = integrity < 0.78 ? clamp((0.78 - integrity) / 0.78, 0, 1) : 0;
  const highEff = !compressed && efficiency >= 0.95;
  const lowEff = !compressed && efficiency < 0.55;

  const bodyC = compressed ? C.compressed : lowEff ? C.amorphousShade : C.amorphous;
  const shadeC = compressed ? C.compressedDeep : C.amorphousShade;
  const rimC = compressed ? C.compressedVessel : C.amorphousRim;
  const lightC = compressed ? C.compressedVessel : lowEff ? C.amorphous : C.amorphousLight;
  const nodeC = compressed ? C.compressedVessel : lowEff ? C.amorphousRim : C.amorphousNode;
  const rootC = compressed ? C.compressedDeep : C.amorphousRoot;

  if (isAnterior) {
    ctx.save();
    ctx.globalAlpha = 0.52;
  }

  if (isCavity) {
    // ---- 游離形態：5 隻短觸手偽足的凹腰星狀軟團（支援 2D 受壓、integrity 邊緣消散、efficiency 核泡亮度與顆數） ----
    const armCount = 5;
    const pad = baseR + 5;
    const insideStar = (x, y) => {
      let dx = x - cx;
      let dy = y - cy;
      if (compressed) {
        const u = dx * axis.nx + dy * axis.ny;
        if (u > 0) {
          dx += axis.nx * u * 0.45;
          dy += axis.ny * u * 0.45;
        }
      }
      const ang = Math.atan2(dy, dx);
      const r = Math.hypot(dx, dy);
      const wave = 0.68 + 0.34 * Math.cos(ang * armCount + 0.4) + 0.12 * Math.sin(ang * 3 - 0.6);
      return r <= baseR * wave;
    };
    geom.inside = insideStar;
    geom.box = { x0: cx - pad, x1: cx + pad, y0: cy - pad, y1: cy + pad };
    for (let y = cy - pad; y <= cy + pad; y += 1) {
      for (let x = cx - pad; x <= cx + pad; x += 1) {
        if (!insideStar(x, y)) continue;
        const edge = !insideStar(x - 1, y) || !insideStar(x + 1, y) || !insideStar(x, y - 1) || !insideStar(x, y + 1);
        // 低完整度（integrity < 0.78）：邊緣像素缺蝕／消散孔洞
        if (erosion > 0 && hash01(x * 2.1 + 7, y * 1.7 + 13) < erosion * (edge ? 0.64 : 0.24)) continue;
        const shade = !insideStar(x + 1, y + 1) || (!insideStar(x + 1, y) && !insideStar(x, y + 1));
        const tone = edge ? rimC : shade ? shadeC : bodyC;
        pen.px(x, y, 1, 1, tone);
      }
    }
    for (let k = 0; k < armCount; k += 1) {
      // 低完整度時部分觸手消散斷缺
      if (erosion > 0.45 && k % 2 === 1 && hash01(k * 7.3, geom.side + 2) < erosion) continue;
      const ang = (k * Math.PI * 2) / armCount - 0.08 + (tick ? Math.sin(tick / 1100 + k) * 0.12 : 0);
      const r0 = baseR * 0.85;
      const r1 = baseR * (compressed ? 1.15 : erosion > 0.3 ? 1.18 : 1.42) + 1;
      const tx0 = Math.round(cx + Math.cos(ang) * r0);
      const ty0 = Math.round(cy + Math.sin(ang) * r0);
      const tx1 = Math.round(cx + Math.cos(ang + 0.22) * r1);
      const ty1 = Math.round(cy + Math.sin(ang + 0.22) * r1);
      pen.line(tx0, ty0, tx1, ty1, rimC);
      if (!lowEff) pen.px(tx1, ty1, 1, 1, nodeC);
    }
    // 內部發亮營養核泡：依 efficiency 縮放顆數與明亮度
    pen.px(cx, cy, 1, 1, nodeC);
    if (!lowEff && baseR >= 4) {
      pen.px(cx - 1, cy - 1, 1, 1, highEff ? nodeC : lightC);
      pen.px(cx + 1, cy + 1, 1, 1, nodeC);
      if (highEff) {
        pen.px(cx + 1, cy - 1, 1, 1, lightC);
        pen.px(cx - 1, cy + 1, 1, 1, lightC);
      }
    }
  } else {
    // ---- 沾黏形態：寬扁緊貼宮壁的吸盤菌毯＋向四周抓壁的根鬚吸盤（支援 2D 受壓、integrity 缺蝕與 efficiency 核亮） ----
    const matRx = geom.rx;
    const matRy = geom.ry;
    const padX = matRx + 5;
    const padY = matRy + 5;

    const insideMat = (x, y) => {
      let dx = x - cx;
      let dy = y - cy;
      if (compressed) {
        const u = dx * axis.nx + dy * axis.ny;
        if (u > 0) {
          dx += axis.nx * u * 0.45;
          dy += axis.ny * u * 0.45;
        }
      }
      const ang = Math.atan2(dy, dx);
      const wobble = 0.86 + 0.2 * Math.sin(ang * 4 + 0.5) + 0.1 * Math.cos(ang * 7);
      const nx = dx / Math.max(1, matRx * wobble);
      const ny = dy / Math.max(1, matRy * wobble);
      return nx * nx + ny * ny <= 1;
    };
    geom.inside = insideMat;
    geom.box = { x0: cx - padX, x1: cx + padX, y0: cy - padY, y1: cy + padY };

    const rootCount = previa === 'complete' ? 8 : 6;
    for (let k = 0; k < rootCount; k += 1) {
      if (erosion > 0.45 && k % 3 === 1) continue;
      const ang = (k * Math.PI * 2) / rootCount + 0.3;
      const rx0 = Math.round(cx + Math.cos(ang) * matRx * 0.75);
      const ry0 = Math.round(cy + Math.sin(ang) * matRy * 0.75);
      const reach = erosion > 0.3 ? 1.5 : 3;
      const rx1 = Math.round(cx + Math.cos(ang) * (matRx + reach));
      const ry1 = Math.round(cy + Math.sin(ang) * (matRy + reach));
      pen.line(rx0, ry0, rx1, ry1, rootC);
      pen.px(rx1, ry1, 1, 1, rimC);
    }

    for (let y = cy - padY; y <= cy + padY; y += 1) {
      for (let x = cx - padX; x <= cx + padX; x += 1) {
        if (!insideMat(x, y)) continue;
        const edge = !insideMat(x - 1, y) || !insideMat(x + 1, y) || !insideMat(x, y - 1) || !insideMat(x, y + 1);
        if (erosion > 0 && hash01(x * 2.1 + 7, y * 1.7 + 13) < erosion * (edge ? 0.62 : 0.22)) continue;
        const shade = !insideMat(x + 1, y + 1) || (!insideMat(x + 1, y) && !insideMat(x, y + 1));
        const net = (x + y * 2) % 4 === 0;
        const tone = edge
          ? (isAnterior ? rimC : rootC)
          : shade ? shadeC : net ? lightC : bodyC;
        pen.px(x, y, 1, 1, tone);
      }
    }

    pen.px(cx, cy, 1, 1, nodeC);
    if (!lowEff) {
      pen.px(cx - Math.max(1, Math.round(matRx * 0.4)), cy, 1, 1, nodeC);
      pen.px(cx + Math.max(1, Math.round(matRx * 0.4)), cy, 1, 1, nodeC);
      if (highEff) {
        pen.px(cx, cy - 1, 1, 1, lightC);
        pen.px(cx, cy + 1, 1, 1, lightC);
      }
    }
  }

  if (isAnterior) ctx.restore();
}

// ============================================================================
// 掛點整合（Layer 3 後壁 → Layer 4 胎兒／腔內／活動連線 → Layer 5 前壁）
// ============================================================================

/**
 * 建立一組掛進 uterus_render_organs.js 的前後兩層繪製掛點。
 * @param {() => Array<object>} getOrgans 回傳當下的 nutrients[] 假資料
 */
export function createOrganHooks(getOrgans) {
  const resolveList = () => {
    const list = typeof getOrgans === 'function' ? getOrgans() : getOrgans;
    return Array.isArray(list) ? list : [];
  };
  let frameGeoms = new Map();

  return {
    beforeFetuses(hookCtx) {
      frameGeoms = new Map();
      const organs = resolveList();
      if (organs.length === 0) return;
      const C = organColors(hookCtx.P, hookCtx.mixColor);

      // 1. Layer 3：後壁（posterior）胎盤本體與後壁沾黏不定型組織
      for (const organ of organs) {
        if (!organ || organ.state === 'delivered') continue;
        if (organ.kind === 'placenta') {
          if (organ.state === 'converting') {
            drawConvertingOrgan(hookCtx, organ, C, 'back');
            continue;
          }
          const geom = computePlacentaGeom(organ, hookCtx.layout, hookCtx.fetusPositions);
          if (!geom) continue;
          frameGeoms.set(organ, geom);
          if (geom.face === 'posterior') {
            drawPlacentaBody(hookCtx, organ, geom, C);
          }
        } else if (organ.kind === 'amorphous') {
          const geom = computeAmorphousGeom(organ, hookCtx.layout, hookCtx.fetusPositions, hookCtx.tick);
          if (geom) {
            frameGeoms.set(organ, geom);
            if (geom.face === 'posterior') drawAmorphousOrgan(hookCtx, organ, geom, C);
          }
        }
      }

      // 2. 腔內子層（胎兒層底下）：游離不定型組織（cavity）、卵胎生卵黃囊與卵黃柄
      for (const organ of organs) {
        if (!organ || organ.state === 'delivered') continue;
        if (organ.kind === 'amorphous') {
          const geom = frameGeoms.get(organ) || computeAmorphousGeom(organ, hookCtx.layout, hookCtx.fetusPositions, hookCtx.tick);
          if (geom) {
            frameGeoms.set(organ, geom);
            if (geom.face === 'cavity') drawAmorphousOrgan(hookCtx, organ, geom, C);
          }
        } else if (organ.kind === 'yolk') {
          drawYolkOrgan(hookCtx, organ, C, 'before');
        }
      }
    },

    afterFetuses(hookCtx) {
      const organs = resolveList();
      if (organs.length === 0) return;
      const C = organColors(hookCtx.P, hookCtx.mixColor);

      // Layer 4.5～5：
      // 先畫全部胎盤的活動臍帶與不定型組織的活動供養絲（後壁臍帶遇非本胎兒自動繞後不劈臉），
      // 再疊前壁（anterior）半透明胎盤／沾黏不定型本體、卵生蛋內卵黃，最後畫壓迫交界閃爍亮邊
      const placentas = [];
      const amorphousList = [];
      for (const organ of organs) {
        if (!organ || organ.state === 'delivered') continue;
        if (organ.kind === 'placenta') {
          if (organ.state === 'converting') {
            drawConvertingOrgan(hookCtx, organ, C, 'front');
            continue;
          }
          const geom = frameGeoms.get(organ) || computePlacentaGeom(organ, hookCtx.layout, hookCtx.fetusPositions);
          if (!geom) continue;
          drawPlacentaCords(hookCtx, organ, geom, C);
          placentas.push({ organ, geom });
        } else if (organ.kind === 'yolk') {
          drawYolkOrgan(hookCtx, organ, C, 'after');
        } else if (organ.kind === 'amorphous') {
          const geom = frameGeoms.get(organ) || computeAmorphousGeom(organ, hookCtx.layout, hookCtx.fetusPositions, hookCtx.tick);
          if (!geom) continue;
          drawAmorphousStrands(hookCtx, organ, geom, C);
          amorphousList.push({ organ, geom });
        }
      }
      for (const { organ, geom } of placentas) {
        if (geom.face === 'anterior') drawPlacentaBody(hookCtx, organ, geom, C);
        if (isEffectivelyCompressed(organ)) drawCompressionOverlay(hookCtx, organ, geom);
      }
      for (const { organ, geom } of amorphousList) {
        if (geom.face === 'anterior') drawAmorphousOrgan(hookCtx, organ, geom, C);
        if (isEffectivelyCompressed(organ)) drawCompressionOverlay(hookCtx, organ, geom);
      }
    },
  };
}
