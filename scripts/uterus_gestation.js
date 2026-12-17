// v1.7.5 孕液、宮頸封閉度與第三產程滯留：像素繪製模組（移植自 Gemini 的 previews/v175/uterus_gestation.js）。
// 只讀 layout（含可選的 layout.gestationView）與 cue，無生理判定、無存檔寫入、無獨立計時循環。
// 所有顏色皆由 getUterusPalette() 的 P 透過 mixColor() 推導，確保深淺主題、專屬主題、單色螢幕與水墨筆觸皆自動適配。
import { isFetalForm } from './fetus_sprite.js';
import { UTERUS_CANVAS, wombRadius } from './uterus_layout.js';
import { getCavityMetrics, organColors } from './uterus_organs.js';
import { normalizeOrganPosition } from './nourishment.js';
import { CERVIX_DETAIL_CANVAS, getCervicalSealStage, renderCervixDetail } from './uterus_cervix_detail.js';

export { CERVIX_DETAIL_CANVAS, getCervicalSealStage };

/** 繪製 120×96 宮頸局部放大鏡（供 uterus_render.js 的 setCervixDetail 呼叫） */
export function drawCervixDetail(ctx, layout, P, t = 0) {
  return renderCervixDetail(ctx, layout, P, t, gestationColors);
}

const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

function hexToRgb(hex) {
  const value = String(hex || '').trim().replace('#', '');
  const full = value.length === 3 ? value.split('').map((c) => c + c).join('') : value;
  const n = Number.parseInt(full.slice(0, 6), 16);
  return Number.isFinite(n) ? [(n >> 16) & 255, (n >> 8) & 255, n & 255] : [0, 0, 0];
}

function luminance(hex) {
  const [r, g, b] = hexToRgb(hex);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
}

function hash01(x, y) {
  const v = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return v - Math.floor(v);
}

function stringHash(text) {
  let h = 2166136261;
  const s = String(text || '');
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967295;
}

/**
 * 依主題色表 P 推導 v1.7.5 所有孕液、宮頸黏液栓、見紅與殘留物專用色鍵。
 * 嚴格不寫死外部色碼（僅從 P 混色），因此：
 * - 單色主題（retro / wasteland / 灰階）完全維持單色通道，不串色；
 * - 淺底主題（sakura / ink）自動切換高對比輪廓與深暖液面線；
 * - 深底與各專屬主題（default / iphone / cultivation / fantasy / cyber-egypt / holo / gothic / steampunk / eldritch / constructivism）皆保有冷羊水 vs 暖象牙子宮乳 vs 共生介質之區分。
 */
export function gestationColors(P, mixColor) {
  const cavityLum = luminance(P.cavityDeep);
  const lightCavity = cavityLum > 0.52;
  const highlight = P.organHighlight || P.shine;
  const yolkBase = P.organYolk || P.fetusLight;
  const coreBase = P.organCore || P.water;
  const placentaBase = P.organPlacenta || P.blood;
  const darkAnchor = P.ink || P.wallDark;

  // 1. 子宮乳：暖象牙基調（完全自 P 混色，單色主題嚴格保持同色通道，不寫死外部色碼）
  const warmAnchor = P.organYolk
    ? mixColor(P.egg, yolkBase, lightCavity ? 0.42 : 0.24)
    : mixColor(P.egg, P.fetusLight, 0.42);

  let milkBody;
  let milkDeep;
  let milkCream;
  let milkMeniscus;
  let milkDrop;
  let milkDropRim;
  let milkGap;

  if (lightCavity) {
    // 淺底主題（sakura / ink）：宮腔本為粉／宣紙中亮色，若乳層用中淺粉會融進內壁。
    // 改以「高明度奶白掛壁本體（milkCream）＋深暖杏褐／赭墨內緣描邊（milkMeniscus）」拉出清晰輪廓，
    // 讓掛壁泌乳在粉底／宣紙底上一眼跳出，同時與冷羊水、粉紫精液與純白胎兒清楚分開。
    milkCream = mixColor(P.egg, highlight, 0.72);
    milkBody = mixColor(P.egg, yolkBase, 0.30);
    milkDeep = mixColor(P.egg, yolkBase, 0.52);
    milkMeniscus = mixColor(yolkBase, P.frame, 0.34);
    milkDrop = highlight;
    milkDropRim = mixColor(yolkBase, darkAnchor, 0.52);
    milkGap = mixColor(yolkBase, darkAnchor, 0.38);
  } else {
    // 深底與單色主題：以掛壁泌乳與底層淺池為主，色調取更乾淨的「暖象牙乳白」，與宮壁肉色及精液紫明確拉開
    milkBody = mixColor(P.cavityDeep, warmAnchor, 0.58);
    if (Math.abs(luminance(milkBody) - cavityLum) < 0.18) {
      milkBody = mixColor(P.cavityDeep, warmAnchor, 0.68);
    }
    milkDeep = mixColor(P.cavityDeep, warmAnchor, 0.36);
    milkCream = mixColor(P.cavity, warmAnchor, 0.76);
    milkMeniscus = mixColor(warmAnchor, highlight, 0.45);
    milkDrop = mixColor(warmAnchor, highlight, 0.72);
    milkDropRim = mixColor(P.cavityDeep, warmAnchor, 0.24);
    milkGap = mixColor(P.cavityDeep, warmAnchor, 0.18);
  }

  // 2. 羊水：沿用冷色透明感（深底從 cavityDeep 往 P.water 推，拉開與暖象牙子宮乳的色溫差）
  const amnioticFill = lightCavity
    ? mixColor(P.cavity, P.water, 0.46)
    : mixColor(P.cavityDeep, P.water, 0.44);
  const amnioticDeep = lightCavity
    ? mixColor(P.cavityDeep, P.water, 0.58)
    : mixColor(P.cavityDeep, P.water, 0.28);
  const amnioticSurface = lightCavity
    ? mixColor(P.water, darkAnchor, 0.28)
    : mixColor(P.water, P.waterLight, 0.60);
  const amnioticRim = lightCavity
    ? mixColor(P.water, darkAnchor, 0.18)
    : mixColor(P.water, P.cavity, 0.20);
  const amnioticRimThin = mixColor(P.water, P.cavity, 0.52);
  const amnioticDrop = lightCavity ? mixColor(P.water, darkAnchor, 0.15) : P.waterLight;
  const amnioticDropShade = lightCavity ? mixColor(P.water, darkAnchor, 0.35) : P.water;

  // 3. 卵內液：封於完整蛋殼內，極淡透色
  const eggFluidFill = lightCavity
    ? mixColor(P.egg, P.water, 0.22)
    : mixColor(P.egg, P.water, 0.25);
  const eggFluidRim = mixColor(P.egg, highlight, 0.52);

  // 4. 共生介質：跟隨主題共生核色（P.organCore，單色回退 P.water）
  const symbioticFill = lightCavity
    ? mixColor(P.cavity, coreBase, 0.28)
    : mixColor(P.cavity, coreBase, 0.30);
  const symbioticDeep = lightCavity
    ? mixColor(P.cavityDeep, coreBase, 0.40)
    : mixColor(P.cavityDeep, coreBase, 0.20);
  const symbioticRim = lightCavity
    ? mixColor(coreBase, P.wallDark, 0.22)
    : mixColor(coreBase, highlight, 0.25);
  const symbioticMote = lightCavity
    ? mixColor(coreBase, P.wallDark, 0.12)
    : mixColor(coreBase, highlight, 0.62);
  const symbioticDim = mixColor(P.cavityDeep, coreBase, 0.22);

  // 5. 宮頸黏液栓與見紅：柔和凝膠色＋細絲血色（與延產 P.water 晶鎖、經血 P.blood 濃滴、精液 P.fluidLight、奶白乳滴區分）
  const mucusBody = lightCavity
    ? mixColor(P.egg, P.eggShade, 0.28)
    : mixColor(P.lining, P.egg, 0.48);
  const mucusShade = lightCavity
    ? mixColor(P.frame, P.wallDark, 0.56)
    : mixColor(P.cavityDeep, P.eggShade, 0.52);
  const mucusShine = lightCavity
    ? mixColor(P.egg, highlight, 0.80)
    : mixColor(P.egg, highlight, 0.55);
  const mucusThread = lightCavity
    ? mixColor(P.frame, P.wallDark, 0.50)
    : mixColor(P.lining, highlight, 0.46);
  const bloodStreak = mixColor(P.blood, P.wallTense, 0.32);

  // 6. 滯留物標記（其餘組織本體沿用 organColors；淺底用 P.frame 拉開牽拉絲與斷殼裂線對比）
  const tether = lightCavity
    ? mixColor(placentaBase, P.frame, 0.45)
    : mixColor(placentaBase, P.wallDark, 0.48);
  const embeddedAnchor = lightCavity
    ? mixColor(P.blood, P.frame, 0.35)
    : mixColor(P.blood, P.cavityDeep, 0.25);

  return {
    lightCavity,
    milkDeep,
    milkBody,
    milkCream,
    milkMeniscus,
    milkDrop,
    milkDropRim,
    milkGap,
    amnioticFill,
    amnioticDeep,
    amnioticSurface,
    amnioticRim,
    amnioticRimThin,
    amnioticDrop,
    amnioticDropShade,
    eggFluidFill,
    eggFluidRim,
    symbioticFill,
    symbioticDeep,
    symbioticRim,
    symbioticMote,
    symbioticDim,
    mucusBody,
    mucusShade,
    mucusShine,
    mucusThread,
    bloodStreak,
    tether,
    embeddedAnchor,
  };
}

/** 依 embryoIds 對應畫面可見的胎兒陣列（嚴禁以陣列順序猜測） */
export function resolvePoolMembers(pool, layout) {
  if (!pool || !Array.isArray(pool.embryoIds) || !Array.isArray(layout?.fetuses)) return [];
  const idSet = new Set(pool.embryoIds);
  return layout.fetuses.filter((f) => idSet.has(f.embryoId));
}

/** 找出某胎兒所屬的池 */
export function findPoolOfEmbryo(gestationView, embryoId) {
  const pools = Array.isArray(gestationView?.pools) ? gestationView.pools : [];
  return pools.find((p) => Array.isArray(p?.embryoIds) && p.embryoIds.includes(embryoId)) || null;
}

/** 找出與某個池相關聯的供養器官（供共生介質讀取實際供養 efficiency / state） */
function findLinkedOrgan(pool, layout) {
  if (!pool || !Array.isArray(layout?.organs)) return null;
  const idSet = new Set(pool.embryoIds || []);
  return layout.organs.find((o) => o && Array.isArray(o.embryoIds) && o.embryoIds.some((id) => idSet.has(id))) || null;
}

/** 計算單個胎囊／羊膜泡的目標幾何：水量多寡直接以「囊膜飽滿膨脹 ↔ 緊縮貼身／洩氣塌陷」表達（囊內無空氣，不畫半杯水平面） */
export function adjustSacGeomForPool(baseGeom, pool, layout) {
  if (!baseGeom || !pool) return baseGeom;
  const ratio = pool.ratio == null ? 1 : clamp(Number(pool.ratio), 0, 2.5);
  const volumeMl = Math.max(0, Number(pool.volumeMl) || 0);
  const m = getCavityMetrics(layout);
  const maxRx = Math.max(baseGeom.rx, m.innerRx - 1);
  const maxRy = Math.max(baseGeom.ry, m.innerRy - 1);

  if (volumeMl <= 0) {
    // 排空：殘膜緊貼胎體外緣
    return {
      cx: baseGeom.cx,
      cy: baseGeom.cy,
      rx: Math.max(3, baseGeom.rx * 0.90),
      ry: Math.max(3, baseGeom.ry * 0.90),
    };
  }

  // 依 ratio 決定囊體縮放倍率：
  // 過少 (0.15..0.45) 緊貼收縮 0.88..0.93；正常 (1.0) 1.03；過多 (1.8) 飽滿撐大至 1.24（並夾在宮腔內）
  let scale;
  if (ratio < 0.7) {
    scale = 0.87 + (ratio / 0.7) * 0.11;
  } else if (ratio <= 1.25) {
    scale = 0.98 + ((ratio - 0.7) / 0.55) * 0.08;
  } else {
    scale = 1.06 + clamp((ratio - 1.25) / 0.75, 0, 1) * 0.20;
  }
  // 已破膜時失去內壓，囊體額外略洩氣收緊
  if (pool.ruptured) scale *= 0.94;

  const rx = clamp(baseGeom.rx * scale, 3, maxRx);
  const ry = clamp(baseGeom.ry * scale, 3, maxRy);
  // 夾緊中心，避免過多膨大時撞出宮腔上下緣太多
  const cy = clamp(baseGeom.cy, m.cavityTop + Math.min(ry * 0.65, m.innerRy * 0.45), m.cavityBottom - Math.min(ry * 0.65, m.innerRy * 0.45));
  return { cx: baseGeom.cx, cy, rx, ry };
}

/** 建立封閉排除罩：完整卵與封閉／獨立羊膜囊的內部不允許子宮乳穿入 */
function buildClosedExclusionMask(layout, fetusPositions, sacGeoms, sharedEggByEmbryo) {
  const exclusions = [];
  const view = layout?.gestationView;
  const pools = Array.isArray(view?.pools) ? view.pools : [];
  const poolByEmbryo = new Map();
  for (const p of pools) {
    for (const id of p.embryoIds || []) poolByEmbryo.set(id, p);
  }

  // 1. 任何非子宮乳池的羊膜囊／共生囊幾何（完整囊與尚存獨立液面的破囊皆排除，避免乳液滲入囊內）
  if (sacGeoms) {
    for (const [sac, geom] of sacGeoms.entries()) {
      const sampleId = sac.embryoIds?.[0];
      const pool = poolByEmbryo.get(sampleId);
      if (pool && pool.medium === 'uterineMilk') continue;
      // 若已破且完全排空（volumeMl <= 0）則不阻擋周圍宮腔液；有餘液或完整膜則保持獨立區隔
      if (pool && pool.ruptured && (Number(pool.volumeMl) || 0) <= 0) continue;
      if (geom && geom.rx > 0 && geom.ry > 0) {
        exclusions.push((x, y) => ((x + 0.5 - geom.cx) / (geom.rx + 0.4)) ** 2 + ((y + 0.5 - geom.cy) / (geom.ry + 0.4)) ** 2 <= 1);
      }
    }
  }

  // 2. 完整卵（egg 池，或尚未孵化的卵形態胎兒）：依共享巨蛋或單卵外接橢圓嚴格排除
  const coveredShared = new Set();
  for (const fetus of layout.fetuses || []) {
    const pool = poolByEmbryo.get(fetus.embryoId);
    const isEggSprite = !isFetalForm(fetus.sprite?.type, fetus.sprite?.stage)
      || (fetus.sprite?.type === '卵胎生' && fetus.sprite?.stage === 1);
    const isEggPool = pool?.medium === 'egg';
    if (!isEggSprite && !isEggPool) continue;

    const shared = sharedEggByEmbryo?.get(fetus.embryoId);
    if (shared) {
      if (coveredShared.has(shared)) continue;
      coveredShared.add(shared);
      exclusions.push((x, y) => {
        const dx = x + 0.5 - shared.cx;
        const dy = y + 0.5 - shared.cy;
        const ry = dy < 0 ? shared.ryTop : shared.ryBot;
        return (dx / (shared.rx + 0.6)) ** 2 + (dy / (ry + 0.6)) ** 2 <= 1;
      });
      continue;
    }

    const pos = fetusPositions?.get(fetus.embryoId);
    if (!pos) continue;
    const rx = Math.max(3, Math.round(fetus.size * fetus.squeeze * 0.62) + 1);
    const ry = Math.max(4, Math.round(fetus.size * 0.72) + 1);
    const cx = pos.x;
    const cy = pos.y;
    exclusions.push((x, y) => ((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2 <= 1);
  }

  if (exclusions.length === 0) return () => false;
  return (x, y) => {
    for (let i = 0; i < exclusions.length; i += 1) {
      if (exclusions[i](x, y)) return true;
    }
    return false;
  };
}

// ============================================================================
// 1. 子宮乳（uterineMilk）：以宮壁掛壁泌乳為主＋宮腔底淺池、短弧液面、稀疏聚滴、封閉區排除
//    保留宮腔中央透氣空間，讓既有精液填入（fluidHeight）、羊膜囊、卵殼與供養器官共存不互蓋
// ============================================================================

function computeMilkCoverage(pool, layout) {
  const volumeMl = Math.max(0, Number(pool.volumeMl) || 0);
  if (volumeMl <= 0) return { poolFrac: 0, wallReach: 0, wallThick: 0, richness: 0 };
  const m = getCavityMetrics(layout);
  const cavityArea = Math.PI * m.innerRx * m.innerRy;
  // 標準足月宮腔（area ~3200）約 1850 mL 達飽滿掛壁；孕中較小宮腔等比縮小基準
  const cavityRefMl = clamp((cavityArea / 3200) * 1850, 220, 2600);
  const volNorm = clamp(volumeMl / cavityRefMl, 0, 2.2);
  const ratio = pool.ratio == null ? 1 : clamp(Number(pool.ratio), 0, 2.5);
  const richness = pool.ratio == null ? clamp(volNorm, 0.25, 1) : clamp(ratio, 0.12, 1.6);

  // 宮腔底積池壓低為淺灘（剛孵／缺乳約 2–3px 薄層 → 足月充足約 7–9px 托住宮底漏斗，不淹胎頭、不搶中央精液空間），
  // 視覺焦點留給宮壁掛壁泌乳與垂滴
  const poolFrac = clamp((volNorm ** 0.72) * 0.14 * clamp(0.75 + 0.25 * Math.min(ratio, 1.5), 0.65, 1.15), 0.05, 0.17);

  // 宮壁掛壁泌乳攀升高度（0.25 僅下側壁微泌 → 1.0 全內壁從宮頂穹弧到側壁濕潤掛乳）
  const wallReach = clamp(0.22 + (volNorm ** 0.65) * 0.78 * clamp(0.65 + 0.35 * Math.min(ratio, 1.4), 0.52, 1.12), 0.20, 1.0);
  // 掛壁乳層厚度（px）：缺乳 1px 零星點狀、累積 1.5–2px 柔弧掛膜、充足 2.5–3.5px 豐厚泌乳掛壁＋垂珠
  const wallThick = richness < 0.45 ? 1.1 : clamp(1.4 + volNorm * 1.6 + Math.max(0, richness - 0.8) * 0.8, 1.4, 3.6);

  return { poolFrac, wallReach, wallThick, richness };
}

/**
 * 繪製宮腔共池的子宮乳（畫在胎兒與器官後方，嚴格裁切於宮腔並排除封閉卵／羊膜囊）：
 * 1) 宮壁內緣掛壁泌乳層（暖象牙乳膜緊貼宮腔內壁、帶柔和波紋與沿壁滲下的乳珠／短垂滴）
 * 2) 宮腔底部淺積池（短弧液面＋稀疏聚滴；若同時有精液 fluidHeight 則在底層保留透氣微隙不完全吃掉精液網點）
 */
function drawUterineMilkPool(hookCtx, pool, G, isExcluded) {
  const { pen, layout, tick = 0 } = hookCtx;
  const { poolFrac, wallReach, wallThick, richness } = computeMilkCoverage(pool, layout);
  if (poolFrac <= 0) return null;

  const { womb, wallInset } = layout;
  const m = getCavityMetrics(layout);
  const topBound = Math.ceil(m.cavityTop + 1);
  const botBound = Math.floor(m.cavityBottom);
  const cavH = Math.max(4, botBound - topBound + 1);
  const poolH = Math.max(2, Math.round(cavH * poolFrac));
  const baseLevelY = clamp(botBound - poolH + 1, topBound + 2, botBound - 1);
  const wallTopY = Math.round(botBound - cavH * wallReach);

  const phase = tick > 0 ? Math.floor(tick / 900) % 4 : 0;
  const sparse = richness < 0.48;
  const rich = richness >= 1.05;
  const hasSemen = (layout.fluidHeight || 0) > 0;
  const arcPeriod = sparse ? 8 : 7;

  // ---- A. 宮壁內緣掛壁泌乳（沿整個宮腔內壁弧線：側壁＋穹頂彎弧柔波乳膜＋垂珠） ----
  const insideCavity = (x, y) => {
    const hw = wombRadius(womb, y, -wallInset, 4);
    return hw > 0 && Math.abs(x - womb.cx) <= hw;
  };

  for (let y = Math.max(topBound, wallTopY); y <= botBound; y += 1) {
    const hw = wombRadius(womb, y, -wallInset, 4);
    if (hw < 2) continue;
    const xMin = womb.cx - hw;
    const xMax = womb.cx + hw;
    const yNorm = (y - topBound) / Math.max(1, cavH); // 0=宮頂, 1=宮底
    const topFade = clamp((y - wallTopY + 2) / 5, 0.35, 1);
    const gravBoost = 0.85 + 0.35 * yNorm;

    // 穹頂彎弧掛乳（wallReach >= 0.78）：依每個 x 到上方內壁的實際垂直距離上色，完全貼合圓頂弧線不出現平頭橫條
    if (wallReach >= 0.78 && y <= topBound + Math.ceil(wallThick * 1.9) + 2) {
      for (let x = xMin; x <= xMax; x += 1) {
        if (isExcluded(x, y)) continue;
        // 往上方量到內壁的距離（最多量 5px）
        let distTop = 99;
        for (let k = 1; k <= 5; k += 1) {
          if (!insideCavity(x, y - k)) { distTop = k - 1; break; }
        }
        if (distTop > 4) continue;
        const domeWave = 0.75 + 0.35 * Math.sin(x * 0.52 + 0.8) + 0.2 * Math.cos(x * 1.05);
        const domeThick = Math.max(1, Math.round(wallThick * 0.85 * domeWave));
        if (distTop >= domeThick) continue;
        if (sparse) {
          if (hash01(x * 1.5 + 3, y * 1.3 + 7) > 0.45) continue;
          pen.px(x, y, 1, 1, distTop === domeThick - 1 ? G.milkMeniscus : (G.lightCavity ? G.milkCream : G.milkBody));
          continue;
        }
        const isRim = distTop === domeThick - 1;
        if (G.lightCavity) {
          // 淺底：貼壁側用高明度奶白跳出宮壁線，內緣用深暖描邊界定波紋輪廓
          pen.px(x, y, 1, 1, isRim ? ((x + phase) % 4 === 0 ? G.milkDropRim : G.milkMeniscus) : (distTop === 0 ? G.milkCream : G.milkBody));
        } else {
          pen.px(x, y, 1, 1, isRim ? ((x + phase) % 3 === 0 ? G.milkDrop : G.milkMeniscus) : (distTop === 0 ? G.milkBody : G.milkCream));
        }
      }
    }

    // 左右側壁掛壁泌乳帶
    const waveL = 0.72 + 0.36 * Math.sin(y * 0.55 + 0.6) + 0.22 * Math.cos(y * 1.15);
    const waveR = 0.72 + 0.36 * Math.sin(y * 0.55 + 2.5) + 0.22 * Math.cos(y * 1.15 + 1.4);
    const thickL = Math.max(1, Math.round(wallThick * waveL * topFade * gravBoost));
    const thickR = Math.max(1, Math.round(wallThick * waveR * topFade * gravBoost));

    for (const [side, thick] of [[-1, thickL], [1, thickR]]) {
      for (let d = 0; d < thick; d += 1) {
        const x = side < 0 ? xMin + d : xMax - d;
        if (x < xMin || x > xMax || isExcluded(x, y)) continue;
        if (sparse) {
          const g = hash01(x * 1.5 + 3, y * 1.3 + 7);
          if (g > 0.46) continue;
          pen.px(x, y, 1, 1, d === thick - 1 ? G.milkMeniscus : (G.lightCavity ? G.milkCream : G.milkBody));
          continue;
        }
        const isInnerRim = d === thick - 1;
        const isWallBase = d === 0;
        if (G.lightCavity) {
          // 淺底高對比掛壁：外貼壁用奶白（milkCream）與粉色／墨色壁線分層，朝腔內緣用深暖描邊（milkMeniscus/milkDropRim）清楚勾勒乳波
          if (isInnerRim) {
            pen.px(x, y, 1, 1, (y + phase) % 4 === 0 ? G.milkDropRim : G.milkMeniscus);
          } else if (isWallBase) {
            pen.px(x, y, 1, 1, G.milkCream);
          } else {
            pen.px(x, y, 1, 1, (x + y) % 2 === 0 ? G.milkCream : G.milkBody);
          }
        } else if (isInnerRim) {
          const gleam = (y + phase) % 3 === 0;
          pen.px(x, y, 1, 1, gleam ? G.milkDrop : G.milkMeniscus);
        } else if (isWallBase) {
          pen.px(x, y, 1, 1, G.milkBody);
        } else {
          pen.px(x, y, 1, 1, (x + y) % 2 === 0 ? G.milkCream : G.milkBody);
        }
      }
    }
  }

  // ---- B. 宮壁向內滲垂的短乳滴／泌乳珠（清楚表現「從宮壁分泌往下流」的動態與質感） ----
  const dripCount = sparse ? 2 : rich ? 8 : 5;
  const dripStep = tick > 0 ? Math.floor(tick / 720) % 3 : 0;
  for (let i = 0; i < dripCount; i += 1) {
    const side = i % 2 === 0 ? -1 : 1;
    const fracY = 0.14 + ((i + 0.5) / dripCount) * 0.62;
    const baseY = clamp(Math.round(topBound + cavH * fracY), Math.max(topBound + 2, wallTopY + 1), baseLevelY - 1);
    const dy = clamp(baseY + (i % 3 === 0 ? dripStep : (dripStep > 0 ? 1 : 0)), topBound + 1, botBound - 1);
    const hw = wombRadius(womb, dy, -wallInset, 4);
    if (hw < 5) continue;
    const inset = Math.round(wallThick) + (i % 2);
    const dx = side < 0 ? (womb.cx - hw + inset) : (womb.cx + hw - inset);
    if (isExcluded(dx, dy) || isExcluded(dx, dy + 1)) continue;
    if (G.lightCavity) {
      // 淺底沿壁垂珠：上亮奶白＋下深暖滴底，與粉色宮腔明確分層
      pen.px(dx, dy, 1, 1, G.milkDrop);
      if (dy + 1 <= botBound && !isExcluded(dx, dy + 1)) pen.px(dx, dy + 1, 1, 1, G.milkDropRim);
    } else {
      pen.px(dx, dy, 1, 1, G.milkCream);
      if (dy + 1 <= botBound && !isExcluded(dx, dy + 1)) pen.px(dx, dy + 1, 1, 1, G.milkDrop);
    }
  }

  // ---- C. 宮腔底部淺灘（克制高度＋輕透乳質＋短弧液面，平滑銜接左右掛壁乳層且不吃掉中央精液） ----
  const surfaceAt = (x) => {
    const hw = Math.max(2, wombRadius(womb, baseLevelY, -wallInset, 4));
    const dx = Math.abs(x - womb.cx);
    // 靠宮壁處毛細微升 1px，柔和銜接左右掛壁乳膜
    const wallLift = dx >= hw - 2 ? -1 : 0;
    const u = ((x + phase) % arcPeriod + arcPeriod) % arcPeriod;
    const arcLift = (u >= 2 && u <= 4) ? -1 : 0;
    return clamp(baseLevelY + wallLift + arcLift, topBound + 1, botBound);
  };

  for (let y = Math.max(topBound, baseLevelY - 2); y <= botBound; y += 1) {
    const hw = wombRadius(womb, y, -wallInset, 4);
    if (hw <= 0) continue;
    const xMin = womb.cx - hw;
    const xMax = womb.cx + hw;
    for (let x = xMin; x <= xMax; x += 1) {
      if (isExcluded(x, y)) continue;
      const sy = surfaceAt(x);
      if (y < sy) continue;

      const depth = (y - sy) / Math.max(1, botBound - sy + 1);
      const nearExclusion = isExcluded(x - 1, y) || isExcluded(x + 1, y) || isExcluded(x, y - 1) || isExcluded(x, y + 1);

      if (y === sy) {
        const u = ((x + phase) % arcPeriod + arcPeriod) % arcPeriod;
        if (u >= 1 && u <= 5) {
          if (!sparse || (u >= 2 && u <= 4)) {
            const crest = u === 3 || (rich && (u === 2 || u === 4));
            pen.px(x, y, 1, 1, G.lightCavity
              ? (crest ? G.milkDropRim : G.milkMeniscus)
              : (crest ? G.milkMeniscus : G.milkCream));
          } else {
            pen.px(x, y, 1, 1, G.lightCavity ? G.milkMeniscus : G.milkBody);
          }
        } else {
          pen.px(x, y, 1, 1, G.lightCavity ? G.milkCream : (sparse ? G.milkDeep : G.milkBody));
        }
        continue;
      }

      if (nearExclusion) {
        pen.px(x, y, 1, 1, (x + y) % 2 === 0 ? G.milkDropRim : G.milkBody);
        continue;
      }

      // 減輕底池實心重量感：有精液時留更多透氣格給粉紫精液，無精液時也在深處保留輕微透底顆粒
      if (hasSemen && (x + y * 2) % 3 !== 0) continue;

      if (sparse) {
        const grain = hash01(x * 1.13 + 3, y * 1.47 + 5);
        if (grain > 0.56) continue;
        pen.px(x, y, 1, 1, G.lightCavity
          ? (grain < 0.35 ? G.milkCream : G.milkBody)
          : (depth > 0.65 ? G.milkDeep : grain < 0.28 ? G.milkCream : G.milkBody));
        continue;
      }

      const spot = hash01(Math.floor(x / 2) * 2.3 + 7, Math.floor(y / 2) * 1.9 + 11);
      const fine = hash01(x * 1.7 + 1, y * 2.1 + 9);
      // 柔和半透淺灘質感：池中下段略透出少量深腔色，避免整塊厚重實心泥塊感
      if (depth > 0.35 && fine < 0.24) continue;
      let tone = G.lightCavity ? G.milkCream : G.milkBody;
      if (G.lightCavity) {
        tone = depth > 0.68 ? G.milkBody : (spot > 0.72 ? G.milkBody : G.milkCream);
      } else {
        if (depth > 0.70) tone = G.milkDeep;
        else if (depth < 0.35) tone = fine < (rich ? 0.55 : 0.40) ? G.milkCream : G.milkBody;
        else if (spot > 0.80) tone = G.milkCream;
        else if (fine < 0.45) tone = G.milkDeep;
      }
      pen.px(x, y, 1, 1, tone);
    }
  }

  // ---- D. 稀疏聚滴（漂浮於底池短弧液面上方與幼體周圍的 1–2px 暖象牙乳珠） ----
  const clusterCount = sparse ? 2 : rich ? 6 : 4;
  const drift = tick > 0 ? Math.round(Math.sin(tick / 1300) * 1) : 0;
  for (let i = 0; i < clusterCount; i += 1) {
    const u = (i + 0.5) / clusterCount;
    const dy = clamp(baseLevelY - 2 + (i % 2 === 0 ? drift : -1), topBound + 2, botBound - 1);
    const hw = wombRadius(womb, dy, -wallInset, 4);
    if (hw < 5) continue;
    const xSpan = Math.max(2, hw - 3);
    const dx = clamp(Math.round(womb.cx + (u * 2 - 1) * xSpan * 0.78), womb.cx - xSpan, womb.cx + xSpan);
    if (isExcluded(dx, dy) || isExcluded(dx + 1, dy)) continue;
    if (G.lightCavity) {
      pen.px(dx, dy, 1, 1, G.milkDropRim);
      if (dy - 1 >= topBound && !isExcluded(dx, dy - 1)) pen.px(dx, dy - 1, 1, 1, G.milkDrop);
    } else {
      pen.px(dx, dy, 1, 1, G.milkDrop);
      if (i % 2 === 0 && !isExcluded(dx + 1, dy) && Math.abs(dx + 1 - womb.cx) < hw) {
        pen.px(dx + 1, dy, 1, 1, G.milkCream);
      }
    }
  }

  return { baseLevelY, poolH, poolFrac, wallReach, richness };
}

// ============================================================================
// 2. 羊膜與共生介質：分開表達膜耐久與水量、破膜餘液與排空、共生核實際供養
// ============================================================================

/**
 * 繪製一個囊（amniotic 或 symbiotic）的液體本體（fillPass）與外膜（membranePass）。
 * - 膜耐久（durability / ruptured）決定外膜完整／變薄／裂開／破膜皺縮殘緣；
 * - 水量（ratio / volumeMl）以「囊膜飽滿大小＋整囊冷色濾鏡濃淡（透明薄洗 → 飽滿深水色）」表達，不畫違背生理的半杯水平空氣線。
 */
export function drawGestationSac(hookCtx, geom, durability, pool, G, { fill = true, membrane = true } = {}) {
  if (!geom || geom.rx <= 0 || geom.ry <= 0) return null;
  const { pen, layout, P, mixColor } = hookCtx;
  const isSymbiotic = pool?.medium === 'symbiotic';
  const ruptured = Boolean(pool?.ruptured) || durability <= 0;
  const volumeMl = Math.max(0, Number(pool?.volumeMl) || 0);
  const ratio = pool?.ratio == null ? (volumeMl > 0 ? 1 : 0) : clamp(Number(pool.ratio), 0, 2.5);
  const hasLiquid = volumeMl > 0;

  // 共生介質讀取實際供養倍率（efficiency / integrity / state）
  let symEff = 1;
  if (isSymbiotic) {
    const organ = findLinkedOrgan(pool, layout);
    if (organ) {
      symEff = clamp(Number(organ.efficiency ?? 1), 0.2, 1.5);
      if (organ.state === 'collapsing' || organ.state === 'depleted') symEff = Math.min(symEff, 0.35);
    }
  }

  // 精液浸滿時羊膜外線微沾精液色（維持既有規則）
  const soak = !isSymbiotic && layout.semenSoaked ? 0.45 : 0;
  const rimFull = soak ? mixColor(G.amnioticRim, P.fluidLight, soak) : (isSymbiotic ? G.symbioticRim : G.amnioticRim);
  const rimThin = soak ? mixColor(G.amnioticRimThin, P.fluidLight, soak) : (isSymbiotic ? G.symbioticDim : G.amnioticRimThin);

  const { cx, cy, rx, ry } = geom;
  // 破膜洩氣時囊廓帶輕微皺摺波形，未破時保持圓潤繃緊輪廓
  const inside = (x, y) => {
    const dx = x + 0.5 - cx;
    const dy = y + 0.5 - cy;
    let wobble = 1;
    if (ruptured) {
      const ang = Math.atan2(dy, dx);
      wobble = 0.96 + 0.055 * Math.sin(ang * 5 + 0.7);
    }
    return (dx / (rx * wobble)) ** 2 + (dy / (ry * wobble)) ** 2 <= 1;
  };
  const xa = Math.floor(cx - rx - 1);
  const xb = Math.ceil(cx + rx + 1);
  const ya = Math.floor(cy - ry - 1);
  const yb = Math.ceil(cy + ry + 1);

  // 依 ratio 推導整囊水色濾鏡濃淡（透明薄洗 ↔ 飽滿深水色，全由 P 派生以維持所有主題與單色適配）
  const waterAnchor = isSymbiotic ? (P.organCore || P.water) : P.water;
  const baseCav = G.lightCavity ? P.cavity : P.cavityDeep;
  // 強度 t：0.15（將乾微膜）→ 0.26（偏少／破膜餘液）→ 0.42（正常）→ 0.58（過多飽滿）
  const tintStrength = !hasLiquid
    ? 0
    : clamp(
      (ratio < 0.7 ? 0.12 + (ratio / 0.7) * 0.22 : ratio <= 1.25 ? 0.34 + ((ratio - 0.7) / 0.55) * 0.12 : 0.46 + clamp((ratio - 1.25) / 0.75, 0, 1) * 0.16)
      * (isSymbiotic ? clamp(0.65 + 0.35 * symEff, 0.55, 1.15) : 1),
      0.11,
      0.62,
    );
  const fillColor = hasLiquid ? mixColor(baseCav, waterAnchor, tintStrength) : null;
  const edgeTint = hasLiquid ? mixColor(baseCav, waterAnchor, clamp(tintStrength + 0.12, 0.18, 0.74)) : null;
  const glossColor = isSymbiotic ? G.symbioticMote : (G.lightCavity ? P.shine : P.waterLight);
  const highVolume = !ruptured && ratio >= 1.3;

  // 1. 整囊均勻水色濾鏡填充（畫在胎兒後方；音量多寡＝囊大小＋水色濾鏡濃淡＋飽滿水光）
  if (fill && hasLiquid) {
    for (let y = ya; y <= yb; y += 1) {
      for (let x = xa; x <= xb; x += 1) {
        if (!inside(x, y)) continue;
        const dx = (x + 0.5 - cx) / Math.max(1, rx);
        const dy = (y + 0.5 - cy) / Math.max(1, ry);
        const rNorm = Math.hypot(dx, dy);

        if (isSymbiotic) {
          const moteChance = symEff >= 0.9 ? 0.12 : symEff >= 0.55 ? 0.06 : 0.025;
          const h = hash01(x * 1.9 + 5, y * 2.3 + 3);
          if (h < moteChance) {
            pen.px(x, y, 1, 1, G.symbioticMote);
          } else {
            pen.px(x, y, 1, 1, rNorm > 0.78 ? edgeTint : fillColor);
          }
        } else {
          // 羊水：整囊平滑冷色濾鏡；過多（r ≥ 1.3）外緣略加深＋左上弧點出飽滿張力高光
          let c = fillColor;
          if (highVolume && rNorm > 0.76 && (x + y) % 2 === 0) {
            c = edgeTint;
          } else if (highVolume && dx < -0.25 && dy < -0.25 && rNorm > 0.62 && rNorm < 0.80 && (x + y) % 3 === 0) {
            c = glossColor;
          } else if (ruptured && ratio < 0.35 && (x + y) % 3 === 0) {
            // 餘液極少時呈現極薄微濕濾鏡（透出底色）
            continue;
          }
          pen.px(x, y, 1, 1, c);
        }
      }
    }
  }

  // 2. 外膜輪廓（依耐久與破膜狀態獨立表達：完整實線／變薄虛線／底部開口／破膜殘緣）
  if (membrane) {
    const thin = !ruptured && durability < 30;
    const membraneColor = ruptured ? rimThin : (durability < 60 ? rimThin : rimFull);
    // 破膜時底部朝宮口大裂開（90° ±68°），排空時只留極少上緣殘膜絲
    const opening = ruptured ? (hasLiquid ? 135 : 210) : (thin ? ((30 - durability) / 30) * 120 : 0);
    const gapRatio = ruptured
      ? (hasLiquid ? 0.32 : 0.68)
      : (durability >= 60 ? 0 : durability >= 30 ? 0.2 + ((60 - durability) / 30) * 0.3 : 0.5);

    for (let y = ya; y <= yb; y += 1) {
      for (let x = xa; x <= xb; x += 1) {
        if (!inside(x, y)) continue;
        const edge = !inside(x - 1, y) || !inside(x + 1, y) || !inside(x, y - 1) || !inside(x, y + 1);
        if (!edge) continue;
        const deg = ((Math.atan2(y + 0.5 - cy, x + 0.5 - cx) * 180) / Math.PI + 360) % 360;
        const broken = (opening && Math.abs(deg - 90) <= opening / 2)
          || (gapRatio && ((Math.floor(deg / 9) * 37 + 11) % 100) < gapRatio * 100);
        if (broken) continue;
        pen.px(x, y, 1, 1, membraneColor);
      }
    }
    // 破膜但尚有餘液時，在裂口兩端畫 1px 外翻殘膜角
    if (ruptured && hasLiquid) {
      const tearY = Math.round(cy + ry * 0.70);
      const tearHalf = Math.max(2, Math.round(rx * 0.52));
      pen.px(Math.round(cx - tearHalf) - 1, tearY + 1, 1, 1, rimThin);
      pen.px(Math.round(cx + tearHalf) + 1, tearY + 1, 1, 1, rimThin);
    }
  }

  return fillColor;
}

/** 完整蛋殼內部微液光（嚴格畫在卵殼範圍內，不外溢、不畫羊膜泡） */
function drawEggInternalFluid(hookCtx, pool, G) {
  const { pen, layout, fetusPositions, sharedEggByEmbryo } = hookCtx;
  const volumeMl = Math.max(0, Number(pool.volumeMl) || 0);
  if (volumeMl <= 0) return;
  const members = resolvePoolMembers(pool, layout);
  if (members.length === 0) return;
  const ratio = pool.ratio == null ? 1 : clamp(Number(pool.ratio), 0, 2);
  const doneShared = new Set();

  for (const fetus of members) {
    const shared = sharedEggByEmbryo?.get(fetus.embryoId);
    let cx; let cy; let rx; let ry;
    if (shared) {
      if (doneShared.has(shared)) continue;
      doneShared.add(shared);
      cx = shared.cx; cy = shared.cy; rx = shared.rx; ry = shared.ryBot;
    } else {
      const pos = fetusPositions?.get(fetus.embryoId);
      if (!pos) continue;
      cx = Math.round(pos.x);
      cy = Math.round(pos.y);
      rx = Math.max(3, Math.round(fetus.size * 0.48));
      ry = Math.max(4, Math.round(fetus.size * 0.58));
    }
    // 僅在卵殼內下弧畫一抹極克制的殼內液月牙光（不遮蛋黃與晶格）
    const levelY = Math.round(cy + ry * clamp(0.45 - ratio * 0.18, 0.12, 0.5));
    const span = Math.max(1, Math.round(rx * 0.52));
    for (let dx = -span; dx <= span; dx += 1) {
      if (Math.abs(dx) % 2 === 0) {
        pen.px(cx + dx, levelY, 1, 1, G.eggFluidFill);
      }
    }
    if (ratio >= 0.7 && rx >= 4) {
      pen.px(cx - Math.max(1, span - 1), levelY - 1, 1, 1, G.eggFluidRim);
    }
  }
}

// ============================================================================
// 3. 宮頸封閉度（黏液栓 100→60→40→0）與持續滲漏
// ============================================================================

/**
 * 繪製原位宮頸黏液栓（四階段統一閾值，獨立於實際宮口開度與延產晶鎖 layout.extensionSeal）：
 * - > 60（intact）：完整飽滿封栓填實宮頸管心（寬 6px＋圓頂高光＋暗底緣），產道與外口乾爽
 * - > 40（thinning）：栓體變薄收凹＋外口垂下 2 條纖細黏液絲（止於產道上段，無血絲、無假外漏）
 * - > 0 （loosened）：中軸裂開顯露深色通道縫，偏側鬆脫半懸凝膠塊＋對側小殘塊（無持續見紅血絲、無假外漏）
 * - 0   （shed）：完全脫落，中央通道淨空（僅管壁側留極微弱 1px 殘跡，絕不假定全開）
 */
export function drawCervicalSeal(hookCtx, G) {
  const { pen, P, layout, tick = 0 } = hookCtx;
  const view = layout?.gestationView;
  if (!view || view.cervicalSeal == null) return;
  const stage = getCervicalSealStage(view.cervicalSeal);
  if (!stage) return;

  const { womb, tract } = layout;
  const cx = womb.cx;
  const topY = tract.neckTop + 1;
  const neckBotY = tract.neckTop + Math.max(2, tract.neckLength - 1);
  const neckMidY = tract.neckTop + Math.max(1, Math.floor(tract.neckLength / 2));
  const canalTop = tract.canalTop;
  const sway = tick > 0 ? Math.floor(tick / 1080) % 2 : 0;
  const hasExt = Boolean(layout.extensionSeal);

  // 延產晶鎖（layout.extensionSeal）位於 neckMidY ±1、晶釘在 cx-6 / cx / cx+6（y±3）；
  // 啟用延產時把黏液栓狀態精準繪於內口上緣或外口下緣的錯位帶，讓黏液栓四階段與延產晶鎖各自可辨、互不覆蓋。
  if (hasExt) {
    const underY = Math.max(canalTop, neckMidY + 3);
    if (stage === 'intact') {
      // 完整封栓緊貼晶鎖上方內口與下方管心兩側（避開 cx 處中晶釘）
      pen.px(cx - 2, Math.max(womb.bottom - 2, tract.neckTop - 1), 5, 2, G.mucusBody);
      pen.px(cx - 1, Math.max(womb.bottom - 2, tract.neckTop - 1), 3, 1, G.mucusShine);
      pen.px(cx - 2, underY, 1, 1, G.mucusShade);
      pen.px(cx + 2, underY, 1, 1, G.mucusShade);
    } else if (stage === 'thinning') {
      // 變薄垂絲：晶鎖下緣露出 2 條纖細垂絲（無血）
      pen.px(cx - 2, underY, 1, 2, G.mucusBody);
      pen.px(cx + 1, underY, 1, 2, G.mucusBody);
      pen.px(cx - 1, underY + 1, 1, 3, G.mucusThread);
      pen.px(cx + 1 + sway, underY + 2, 1, 2, G.mucusThread);
    } else if (stage === 'loosened') {
      // 栓體鬆脫：晶鎖下方偏側懸一團鬆脫凝膠塊＋對側縫隙（無持續見紅）
      pen.px(cx - 2, underY + 1, 2, 2, G.mucusBody);
      pen.px(cx - 2, underY + 1, 1, 1, G.mucusShine);
      pen.px(cx - 1, underY + 3, 1, 1, G.mucusShade);
      pen.px(cx + 2, underY + 1, 1, 1, G.mucusShade);
    } else {
      // 脫落：晶鎖下方完全淨空，僅側壁 1px 殘痕
      pen.px(cx - 2, underY + 1, 1, 1, G.mucusShade);
      pen.px(cx + 2, underY + 1, 1, 1, G.mucusShade);
    }
    return;
  }

  if (stage === 'intact') {
    // 1. 完整（>60）：寬 6px 飽滿凝膠封栓密實填滿宮頸管心，產道下段與外口完全乾爽
    const plugH = clamp(tract.neckLength - 1, 3, 5);
    pen.px(cx - 3, topY, 6, plugH, G.mucusBody);
    pen.px(cx - 2, topY, 4, 1, G.mucusShine);
    pen.px(cx - 3, topY, 1, plugH, G.mucusShade);
    pen.px(cx + 2, topY, 1, plugH, G.mucusShade);
    pen.px(cx - 2, topY + plugH - 1, 4, 1, G.mucusShade);
    return;
  }

  if (stage === 'thinning') {
    // 2. 黏液增多／變薄垂絲（>40）：栓體明顯變薄至 2px 柔弧＋2 條細垂黏液絲止於產道上段（無血絲）
    pen.px(cx - 3, topY + 1, 6, 2, G.mucusBody);
    pen.px(cx - 2, topY + 1, 4, 1, G.mucusShine);
    pen.px(cx - 1, topY + 2, 2, 1, G.mucusShade);
    const threadTop = Math.max(topY + 3, canalTop);
    pen.px(cx - 1, threadTop, 1, 3, G.mucusThread);
    pen.px(cx - 1 + sway, threadTop + 3, 1, 1, G.mucusShine);
    pen.px(cx + 1, threadTop, 1, 2, G.mucusThread);
    return;
  }

  if (stage === 'loosened') {
    // 3. 栓體鬆脫（>0）：中軸顯露深色裂隙，主塊偏側滑懸於宮口、對側留小碎塊（嚴格無持續血絲、不拉至外口）
    pen.px(cx, topY + 1, 1, Math.max(2, neckBotY - topY), P.cavityDeep);
    // 偏左脫滑主塊
    pen.px(cx - 3, neckMidY, 2, 3, G.mucusBody);
    pen.px(cx - 3, neckMidY, 1, 1, G.mucusShine);
    pen.px(cx - 2, neckMidY + 2, 1, 1, G.mucusShade);
    // 短牽拉絲止於產道最上段（不構成假外漏）
    pen.px(cx - 2 + sway, Math.max(neckMidY + 3, canalTop + 1), 1, 2, G.mucusThread);
    // 右側殘留小塊
    pen.px(cx + 1, neckMidY, 2, 1, G.mucusBody);
    pen.px(cx + 2, neckMidY + 1, 1, 1, G.mucusShade);
    return;
  }

  // 4. 脫落（0）：黏液栓已完全脫落，中央通道淨空（保持中性狹長管心，絕不假定開全）
  pen.px(cx - 1, topY + 1, 2, Math.max(2, neckBotY - topY), P.cavityDeep);
  pen.px(cx - 3, neckMidY + 1, 1, 1, G.mucusShade);
  pen.px(cx + 2, neckMidY + 1, 1, 1, G.mucusShade);
}

/**
 * 持續性孕液外流（破膜羊水／宮頸鬆脫後的子宮乳／破膜共生介質）：
 * 關閉動畫時仍以靜態滴珠位置顯示當前滲漏狀態；延產封口（extensionSeal）時禁止外流。
 */
export function drawPassiveGestationLeak(hookCtx, G) {
  const { pen, layout, tick = 0 } = hookCtx;
  const view = layout?.gestationView;
  if (!view || !Array.isArray(view.pools) || layout.extensionSeal) return;
  const seal = view.cervicalSeal == null ? 100 : clamp(Number(view.cervicalSeal), 0, 100);
  const { womb, tract } = layout;

  // 選出正在外漏的池：
  // 1. ruptured 且有餘液的羊水／共生池
  // 2. 子宮乳池且有餘液且宮頸鬆脫（seal < 60）
  const leaking = [];
  for (const pool of view.pools) {
    const vol = Math.max(0, Number(pool?.volumeMl) || 0);
    if (vol <= 0) continue;
    if ((pool.medium === 'amniotic' || pool.medium === 'symbiotic') && pool.ruptured) {
      leaking.push({ pool, medium: pool.medium, intensity: clamp(vol / 500, 0.25, 1) * (1 - 0.65 * (seal / 100)) });
    } else if (pool.medium === 'uterineMilk' && seal < 60) {
      const openness = clamp(1 - seal / 60, 0.18, 1);
      leaking.push({ pool, medium: 'uterineMilk', intensity: clamp(vol / 900, 0.3, 1) * openness });
    }
  }
  if (leaking.length === 0) return;

  const startY = womb.bottom + 1;
  const endY = layout.lock ? Math.min(119, tract.canalBottom) - 7 : Math.min(119, tract.canalBottom + 6);

  leaking.forEach((entry, idx) => {
    const isMilk = entry.medium === 'uterineMilk';
    const isSym = entry.medium === 'symbiotic';
    const period = isMilk ? 3200 : isSym ? 3000 : 2100;
    const count = Math.max(2, Math.min(5, Math.round(1.5 + entry.intensity * 3.5)));
    const xBias = leaking.length > 1 ? (idx === 0 ? -1 : 1) : 0;

    for (let i = 0; i < count; i += 1) {
      const travel = ((tick > 0 ? tick : 0) / period + i / count + idx * 0.23) % 1;
      const eased = isMilk ? travel * (0.45 + 0.55 * travel) : travel;
      const y = Math.round(startY + (endY - startY) * eased);
      const x = womb.cx + xBias + (i % 2 === 0 ? 0 : (i % 4 === 1 ? 1 : -1));
      const out = y >= tract.canalBottom;

      if (isMilk) {
        // 子宮乳真正外漏：飽滿暖象牙乳珠（淺底配深暖外緣＋奶白珠心），明顯區別於僅宮內掛壁（無外滴）、細清羊水與紫色精液
        if (G.lightCavity) {
          pen.px(x, y, 2, 2, G.milkDropRim);
          pen.px(x, y, 1, 1, G.milkDrop);
          if (out) pen.px(x + 1, y + 1, 1, 1, G.milkMeniscus);
        } else {
          pen.px(x, y, out ? 2 : 1, out ? 2 : 2, G.milkMeniscus);
          pen.px(x, y, 1, 1, G.milkDrop);
        }
      } else if (isSym) {
        pen.px(x, y, 1, 2, G.symbioticRim);
        pen.px(x, y, 1, 1, G.symbioticMote);
      } else {
        // 羊水滲漏：細長透明冷色水滴
        pen.px(x, y, 1, out ? 2 : 3, i % 2 === 0 ? G.amnioticDrop : G.amnioticDropShade);
      }
    }
    // 產道外口懸掛珠（明確標示「正在體外滲漏」，與未鬆脫的乾淨外口一目了然區分）
    if (!layout.lock) {
      const osX = womb.cx + xBias;
      if (isMilk) {
        if (G.lightCavity) {
          pen.px(osX - 1, tract.canalBottom, 3, 2, G.milkDropRim);
          pen.px(osX, tract.canalBottom, 1, 1, G.milkDrop);
          pen.px(osX, tract.canalBottom + 2, 1, 1, G.milkMeniscus);
        } else {
          pen.px(osX, tract.canalBottom, 2, 2, G.milkMeniscus);
          pen.px(osX, tract.canalBottom, 1, 1, G.milkDrop);
        }
      } else if (isSym) {
        pen.px(osX, tract.canalBottom, 1, 2, G.symbioticRim);
        pen.px(osX, tract.canalBottom, 1, 1, G.symbioticMote);
      } else {
        pen.px(osX, tract.canalBottom, 1, 2, G.amnioticDrop);
      }
    }
  });
}

// ============================================================================
// 4. 第三產程滯留物（afterbirth）：五種可識別小圖塊、空宮可畫、逐件退場、3 級留原處
// ============================================================================

function drawMiniPlacenta(pen, cx, cy, C, G, severity, tick) {
  // 分瓣圓餅＋分岔亮血管＋下方垂出短斷臍帶（沿用現有胎盤造型語彙，寬度適中於 1× 原生亦清楚）
  pen.ellipse(cx, cy, 6, 4, C.placentaDeep);
  pen.ellipse(cx, cy, 5, 3, C.placenta);
  // 分瓣溝與亮血管樹
  pen.px(cx, cy - 3, 1, 2, C.placentaDeep);
  pen.px(cx - 3, cy, 2, 1, C.vessel);
  pen.px(cx, cy, 1, 1, C.vesselDark);
  pen.px(cx + 2, cy - 1, 2, 1, C.vessel);
  pen.px(cx - 1, cy + 1, 1, 1, C.vessel);
  pen.px(cx + 1, cy + 1, 2, 1, C.placentaMid);
  // 垂下的短斷臍帶
  const sway = tick > 0 && severity < 3 ? (Math.floor(tick / 720) % 2) : 0;
  pen.px(cx, cy + 4, 1, 2, C.cord);
  pen.px(cx + sway, cy + 6, 1, 2, C.cordShade);
  if (severity >= 3) {
    for (const dx of [-4, -1, 1, 4]) pen.px(cx + dx, cy - 5, 1, 1, G.embeddedAnchor);
  }
}

function drawMiniShellFragment(pen, cx, cy, C, G) {
  // 彎弧鋸齒破殼＋暗緣底襯（淺底改用 G.milkDropRim/G.milkMeniscus，避免 C.crack 在粉底融色）＋兩片碎屑
  const crack = G.lightCavity ? G.milkDropRim : C.crack;
  const shade = G.lightCavity ? G.milkMeniscus : C.eggShade;
  pen.px(cx - 5, cy, 2, 1, crack);
  pen.px(cx - 4, cy - 1, 3, 1, shade);
  pen.px(cx - 3, cy - 2, 6, 1, C.eggShell);
  pen.px(cx - 2, cy - 3, 4, 1, C.eggShine);
  pen.px(cx + 2, cy - 1, 3, 1, shade);
  pen.px(cx + 3, cy, 2, 1, crack);
  // 鋸齒折斷內緣
  pen.px(cx - 3, cy, 1, 1, crack);
  pen.px(cx - 1, cy - 1, 2, 1, crack);
  pen.px(cx + 1, cy, 2, 1, crack);
  // 兩顆飛散碎屑
  pen.px(cx - 3, cy + 2, 2, 1, C.eggShell);
  pen.px(cx - 2, cy + 3, 1, 1, crack);
  pen.px(cx + 3, cy + 2, 2, 1, shade);
}

function drawMiniEggMembrane(pen, cx, cy, C, P, G) {
  // 柔軟摺疊半透明薄膜（冷膜色深緣＋中空摺痕，淺色主題不融背景且與硬碎殼清楚區分）
  const rim = G.amnioticRim;
  const hi = G.lightCavity ? G.amnioticSurface : P.waterLight;
  pen.px(cx - 4, cy - 2, 8, 1, rim);
  pen.px(cx - 5, cy - 1, 1, 3, rim);
  pen.px(cx + 4, cy - 1, 1, 2, rim);
  pen.px(cx - 4, cy + 2, 7, 1, rim);
  // 內摺半透明褶線
  pen.px(cx - 3, cy - 1, 3, 1, hi);
  pen.px(cx, cy, 3, 1, rim);
  pen.px(cx - 2, cy + 1, 4, 1, hi);
  pen.px(cx + 3, cy + 1, 1, 1, C.eggShade);
}

function drawMiniConversionRemnant(pen, cx, cy, C, G, severity) {
  // 胎轉卵生殘體：稜角血肉盾基＋琥珀菱形晶格半剝落
  pen.px(cx - 3, cy - 2, 6, 1, C.convertMid);
  pen.px(cx - 4, cy - 1, 8, 3, C.placenta);
  pen.px(cx - 3, cy + 2, 6, 1, C.placentaDeep);
  // 晶格菱面與金黃結晶角
  pen.px(cx - 2, cy - 1, 2, 1, C.yolk);
  pen.px(cx + 1, cy, 2, 1, C.convertWarm);
  pen.px(cx - 1, cy + 1, 2, 1, C.lattice);
  pen.px(cx + 2, cy - 2, 2, 1, C.eggShell);
  pen.px(cx + 3, cy - 1, 1, 1, C.eggShine);
  if (severity >= 3) {
    for (const dx of [-3, 0, 3]) pen.px(cx + dx, cy - 3, 1, 1, G.embeddedAnchor);
  }
}

function drawMiniSymbioticCore(pen, cx, cy, C, G, severity) {
  // 沿用共生核五向星狀軟團＋中心發亮核泡＋短根鬚
  pen.ellipse(cx, cy, 3, 3, C.amorphous);
  pen.px(cx - 2, cy + 2, 4, 1, C.amorphousShade);
  // 五向短偽足
  pen.px(cx, cy - 4, 1, 2, C.amorphousRim);
  pen.px(cx - 4, cy - 1, 2, 1, C.amorphousRim);
  pen.px(cx + 3, cy - 1, 2, 1, C.amorphousRim);
  pen.px(cx - 3, cy + 3, 2, 1, C.amorphousRoot);
  pen.px(cx + 2, cy + 3, 2, 1, C.amorphousRoot);
  // 內部發亮核泡
  pen.px(cx, cy, 1, 1, C.amorphousNode);
  pen.px(cx - 1, cy - 1, 1, 1, C.amorphousLight);
  pen.px(cx + 1, cy + 1, 1, 1, C.amorphousNode);
  if (severity >= 3) {
    // 3 級嵌合：深紮宮壁的雙岔根鬚
    pen.line(cx - 2, cy - 3, cx - 4, cy - 5, C.amorphousRoot);
    pen.line(cx + 2, cy - 3, cx + 4, cy - 5, C.amorphousRoot);
    pen.px(cx, cy - 5, 1, 1, G.embeddedAnchor);
  }
}

const KNOWN_AFTERBIRTH_TYPES = new Set(['placenta', 'shellFragment', 'eggMembrane', 'conversionRemnant', 'symbioticCore']);

/**
 * 推導組織種類（支援清單已移除該項的情境）：
 * 優先順序：payload.tissueType → gestationView.afterbirthExpelled → gestationView.afterbirth → itemId 前綴（如 'eggMembrane:s8'）→ 'placenta'。
 */
export function resolveAfterbirthType(tissueType, itemId, list = [], expelled = []) {
  if (tissueType && KNOWN_AFTERBIRTH_TYPES.has(tissueType)) return tissueType;
  if (itemId) {
    const key = String(itemId);
    for (const source of [expelled, list]) {
      if (!Array.isArray(source)) continue;
      const found = source.find((it) => it && String(it.id) === key);
      if (found && KNOWN_AFTERBIRTH_TYPES.has(found.type)) return found.type;
    }
    if (typeof itemId === 'string') {
      const prefix = itemId.split(':')[0];
      if (KNOWN_AFTERBIRTH_TYPES.has(prefix)) return prefix;
    }
  }
  return 'placenta';
}

export function drawAfterbirthSprite(pen, type, cx, cy, C, G, P, severity = 0, tick = 0) {
  if (type === 'placenta') drawMiniPlacenta(pen, cx, cy, C, G, severity, tick);
  else if (type === 'shellFragment') drawMiniShellFragment(pen, cx, cy, C, G);
  else if (type === 'eggMembrane') drawMiniEggMembrane(pen, cx, cy, C, P, G);
  else if (type === 'conversionRemnant') drawMiniConversionRemnant(pen, cx, cy, C, G, severity);
  else if (type === 'symbioticCore') drawMiniSymbioticCore(pen, cx, cy, C, G, severity);
  else drawMiniPlacenta(pen, cx, cy, C, G, severity, tick);
}

/** 判斷單件待排項的正規化狀態（相容正式 head / blocked / progress 與舊簡化格式） */
function readAfterbirthFlags(item, index) {
  const sev = clamp(Number(item?.severity) || 0, 0, 3);
  const isHead = item?.head != null ? Boolean(item.head) : index === 0;
  // 依 V175_PHASE3_API.md：blocked 代表「3 級且 hardStop 為真」；只有 head && blocked 才是此刻正在受阻
  const isBlocked = item?.blocked != null ? Boolean(item.blocked) : sev >= 3;
  const activelyBlocked = Boolean(isHead && isBlocked);
  const progress = isHead && !isBlocked ? clamp(Number(item?.progress) || 0, 0, 1) : 0;
  return { sev, isHead, isBlocked, activelyBlocked, progress };
}

/**
 * 決定待排組織的示意位置（正式 gestationView.afterbirth 帶 { id, type, label, severity, head, progress, blocked }）：
 * - 3 級滯留於宮壁時（isBlocked 或非隊首）：僅依穩定來源鍵 item.id 雜湊定位於宮頂／上側壁，**不依賴 index**，
 *   前項逐件排出後座標絲毫不動（真正留在原處）。
 * - 3 級但非硬卡且為隊首（hardStop=false 離場或關真實分娩）：隨 progress 由壁面緩緩移向宮頸漏斗。
 * - 一般隊首（head && !blocked）：隨 progress（0..1）由宮腔下段推進至宮頸漏斗。
 * - 其餘待排項（!head && sev < 3）：排列於宮腔中段，避開宮頂 3 級區與下段隊首。
 */
function resolveAfterbirthSlot(item, index, list, layout, flags) {
  const m = getCavityMetrics(layout);
  const { sev, isHead, isBlocked, progress } = flags;

  // 計算 3 級的固定嵌壁原位（僅依 item.position 或 item.id 決定，絕不依賴 index）
  const resolveEmbeddedAnchor = () => {
    if (item.position) {
      const pos = normalizeOrganPosition(item.position, item.type === 'symbioticCore' ? 'amorphous' : 'placenta');
      const y = clamp(m.descentY(pos.height), m.cavityTop + 5, m.cavityBottom - 5);
      const hw = Math.max(4, m.innerHalfW(y) - 4);
      const x = pos.side === 0 ? m.cx : clamp(m.sideX(pos.side, y), m.cx - hw, m.cx + hw);
      return { x, y, anchoredWall: pos.height <= -3 ? 'top' : (pos.side < 0 ? 'left' : pos.side > 0 ? 'right' : 'top') };
    }
    const key = String(item.id || item.type || 'sev3');
    const hx = stringHash(key);
    const hy = stringHash(`${key}:y`);
    const side = hx < 0.38 ? -1 : hx > 0.62 ? 1 : 0;
    const y = clamp(m.cavityTop + 6 + Math.round(hy * 4), m.cavityTop + 5, m.cavityTop + 11);
    const hw = Math.max(3, m.innerHalfW(y) - 5);
    const x = Math.round(m.cx + side * Math.min(hw, Math.round(m.innerRx * 0.44)));
    return { x, y, anchoredWall: side < 0 ? 'left' : side > 0 ? 'right' : 'top' };
  };

  if (sev >= 3) {
    const anchor = resolveEmbeddedAnchor();
    // 正在受阻或尚未輪到隊首：鎖死原位不動
    if (isBlocked || !isHead || progress <= 0) return anchor;
    // hardStop=false（離場／關真實模式）放行時：隊首隨 progress 由原位朝宮口推進
    const targetY = Math.max(anchor.y, m.cavityBottom - 7);
    return {
      x: Math.round(anchor.x + (m.cx - anchor.x) * progress * 0.75),
      y: Math.round(anchor.y + (targetY - anchor.y) * progress),
      anchoredWall: progress < 0.7 ? anchor.anchoredWall : null,
    };
  }

  // 隊首（head && sev < 3）：依 progress 0..1 向下朝宮頸漏斗推進
  if (isHead) {
    const baseY = Math.max(m.cavityTop + 12, m.cavityBottom - 11 - (sev === 2 ? 3 : sev === 1 ? 1 : 0));
    const maxY = Math.max(baseY, m.cavityBottom - 5);
    return {
      x: m.cx,
      y: Math.round(baseY + (maxY - baseY) * progress),
      anchoredWall: sev >= 1 ? 'right' : null,
    };
  }

  // 其餘待排隊列（!head && sev < 3）：排列於宮腔正中段，與宮頂 3 級嵌壁區及下段隊首拉開舒適間距
  const waiting = list.filter((it, idx) => {
    const f = readAfterbirthFlags(it, idx);
    return !f.isHead && f.sev < 3;
  });
  const slotIdx = Math.max(0, waiting.indexOf(item));
  const waitCount = Math.max(1, waiting.length);
  const cols = Math.min(3, waitCount);
  const col = slotIdx % cols;
  const row = Math.floor(slotIdx / cols);
  const midTop = clamp(Math.round((m.cavityTop + m.cavityBottom) * 0.48), m.cavityTop + 18, m.cavityBottom - 16);
  const y = clamp(
    midTop + row * Math.max(8, Math.round(m.innerRy * 0.30)),
    m.cavityTop + 18,
    m.cavityBottom - 16,
  );
  const hw = Math.max(4, m.innerHalfW(y) - 5);
  const frac = cols === 1 ? 0.32 : (col / (cols - 1)) * 2 - 1;
  const x = Math.round(m.cx + frac * Math.min(hw, Math.round(m.innerRx * 0.56)));
  return { x, y, anchoredWall: sev >= 1 ? (frac <= 0 ? 'left' : 'right') : null };
}

/** 繪製第三產程待排清單（空宮無胎兒時同樣正常運作；嚴格區分 head && blocked 正在受阻與未輪到／放行 3 級） */
export function drawAfterbirthItems(hookCtx, G) {
  const { pen, P, layout, tick = 0, mixColor } = hookCtx;
  const list = Array.isArray(layout?.gestationView?.afterbirth) ? layout.gestationView.afterbirth : [];
  if (list.length === 0) return;

  const C = organColors(P, mixColor);
  const m = getCavityMetrics(layout);
  const pulseOn = tick <= 0 || Math.floor(tick / 420) % 2 === 0;

  // 先畫後續項，再畫隊首項（確保當前項最清晰）
  for (let i = list.length - 1; i >= 0; i -= 1) {
    const item = list[i];
    if (!item) continue;
    const flags = readAfterbirthFlags(item, i);
    const { sev, isHead, isBlocked, activelyBlocked, progress } = flags;
    const slot = resolveAfterbirthSlot(item, i, list, layout, flags);
    const bob = (isHead && !isBlocked && tick > 0) ? (Math.floor(tick / 720) % 2) : 0;
    const x = Math.round(slot.x);
    const y = Math.round(slot.y + bob);

    // 1–2 級滯留：連往宮壁的牽拉絲（越高級越密），靜態也一眼分得出輕重滯留
    if (sev === 1 || sev === 2) {
      const hw = m.innerHalfW(y);
      const wallX = slot.anchoredWall === 'left'
        ? m.cx - hw
        : slot.anchoredWall === 'right'
          ? m.cx + hw
          : x;
      const wallY = slot.anchoredWall === 'top' || !slot.anchoredWall ? Math.max(m.cavityTop, y - 5) : y - 1;
      pen.line(x, y - 2, wallX, wallY, G.tether);
      if (sev === 2) {
        pen.line(x + (wallX >= x ? 2 : -2), y, wallX, wallY + 2, G.tether);
      }
    } else if (sev >= 3 && slot.anchoredWall) {
      // 3 級嵌入／植入／嵌合：兩股深紮宮壁的固定根索，無論是否輪到隊首都保留嵌壁特徵
      const hw = m.innerHalfW(y);
      const wallX = slot.anchoredWall === 'left'
        ? m.cx - hw
        : slot.anchoredWall === 'right'
          ? m.cx + hw
          : x;
      const wallY = slot.anchoredWall === 'top' ? m.cavityTop : Math.max(m.cavityTop, y - 4);
      pen.line(x - 2, y - 3, wallX, wallY, G.embeddedAnchor);
      pen.line(x + 2, y - 3, wallX, Math.min(m.cavityBottom, wallY + 2), G.embeddedAnchor);
    }

    // 繪製對應組織圖塊
    drawAfterbirthSprite(pen, item.type, x, y, C, G, P, sev, tick);

    // 只有 head && blocked 才是「此刻正在受阻」：畫閃爍警示點＋'!' 受阻提示（關動畫時恆亮）
    if (activelyBlocked) {
      const markColor = pulseOn ? P.signal : P.wallTense;
      pen.px(x - 4, y - 3, 1, 1, markColor);
      pen.px(x + 4, y - 3, 1, 1, markColor);
      pen.px(x, y - 4, 1, 1, markColor);
      const markX = x + 7 <= m.cx + m.innerRx - 3 ? x + 7 : Math.max(m.cx - m.innerRx + 1, x - 9);
      pen.glyphs('!', markX, Math.max(m.cavityTop + 1, y - 2), markColor);
    } else if (isHead) {
      // 未受阻隊首：顯示退場箭頭；有 progress（>0）時在正下方附一條 5×1 像素微進度條（靜態即可讀排出進度）
      const arrowOff = item.type === 'placenta' ? 8 : 5;
      const arrowY = Math.min(m.cavityBottom, y + arrowOff);
      const activeColor = G.lightCavity
        ? (sev === 0 ? G.amnioticRim : G.milkDropRim)
        : (sev === 0 ? P.waterLight : P.wallLight);
      if (progress > 0) {
        const barW = 5;
        const filled = Math.max(1, Math.min(barW, Math.round(progress * barW)));
        const trackColor = G.lightCavity ? P.cavity : P.cavityDeep;
        pen.px(x - 2, arrowY, barW, 1, trackColor);
        pen.px(x - 2, arrowY, filled, 1, activeColor);
        pen.px(x, Math.min(m.cavityBottom + 1, arrowY + 1), 1, 1, activeColor);
      } else {
        pen.px(x - 1, arrowY, 3, 1, activeColor);
        pen.px(x, Math.min(m.cavityBottom + 1, arrowY + 1), 1, 1, activeColor);
      }
    }
  }
}

// ============================================================================
// 5. 瞬時演出（playCue）：rupture(poolKey)、gestationLeak、bloodyShow、afterbirthExit
// ============================================================================

export const GESTATION_CUE_DURATIONS = Object.freeze({
  rupture: 2800,
  gestationLeak: 2400,
  bloodyShow: 2400,
  afterbirthExit: 2400,
});

/**
 * 繪製 v1.7.5 擴充瞬時演出；回傳 true 表示已接管繪製，false 表示交回原生 drawCue。
 */
export function drawGestationCue(cueCtx, cue, elapsed) {
  if (!cue) return false;
  const { ctx, pen, P, layout, cavityPath, mixColor, bubbleGeometry } = cueCtx;
  const G = gestationColors(P, mixColor);
  const { womb, tract, wallInset } = layout;
  const payload = cue.payload || {};

  // 1. rupture（支援 poolKey 鎖定指定池，未給時回退既有規則）
  if (cue.type === 'rupture') {
    const pools = Array.isArray(layout?.gestationView?.pools) ? layout.gestationView.pools : [];
    const targetPool = payload.poolKey ? pools.find((p) => p.key === payload.poolKey) : null;
    if (!targetPool && !payload.bloody) return false; // 無新參數時直接沿用原生 drawRupture

    const members = targetPool ? resolvePoolMembers(targetPool, layout) : [];
    const fetus = members[0] || layout.fetuses.find((f) => f.presenting) || layout.fetuses[0];
    const sourceX = fetus ? fetus.x : womb.cx;
    const rx = fetus ? Math.round(fetus.size * fetus.squeeze) + 2 : 4;
    const ry = fetus ? fetus.size + 2 : 4;
    const sourceY = fetus ? fetus.y + ry - 1 : womb.bottom - 4;
    const isSym = targetPool?.medium === 'symbiotic';
    const outlet = [];

    ctx.save();
    cavityPath();
    ctx.clip();
    if (members.length > 0 && elapsed < 850 && bubbleGeometry) {
      const g = bubbleGeometry(members, new Map());
      drawGestationSac({ ...cueCtx, tick: elapsed }, g, 5, { ...targetPool, ruptured: true }, G, { fill: false, membrane: true });
      pen.px(sourceX - 2, sourceY, 2, 1, isSym ? G.symbioticMote : P.waterLight);
      pen.px(sourceX + 1, sourceY + 1, 2, 1, isSym ? G.symbioticMote : P.waterLight);
    }
    const end = Math.min(119, tract.canalBottom + 7);
    for (let i = 0; i < 20; i += 1) {
      const age = elapsed - i * 62;
      if (age < 0 || age > 1750) continue;
      const progress = Math.min(1, age / 1550);
      const y = Math.round(sourceY + (end - sourceY) * progress);
      let x = Math.round(sourceX + (womb.cx - sourceX) * progress + Math.sin(i * 2.3) * (1 - progress) * Math.min(4, rx * 0.3));
      if (y >= womb.bottom) x = clamp(x, womb.cx - 2, womb.cx + 2);
      else {
        const edge = Math.max(1, wombRadius(womb, y, -wallInset, 4) - 1);
        x = clamp(x, womb.cx - edge, womb.cx + edge);
      }
      const w = i % 4 === 0 ? 2 : 1;
      const h = i % 3 === 0 ? 3 : 2;
      let color = isSym ? (i % 3 ? G.symbioticRim : G.symbioticMote) : (i % 3 ? G.amnioticDropShade : G.amnioticDrop);
      // 見紅伴破水：偶見 1px 細血絲夾於清液流中
      if (payload.bloody && i % 5 === 2) color = G.bloodStreak;
      pen.px(x, y, w, h, color);
      if (y >= tract.canalBottom) outlet.push([x, y, w, h, color]);
    }
    ctx.restore();
    for (const [x, y, w, h, color] of outlet) pen.px(x, y, w, h, color);
    return true;
  }

  // 2. gestationLeak（poolKey、medium、amountMl）：區分清羊水／暖象牙子宮乳／共生介質外流
  if (cue.type === 'gestationLeak') {
    const pools = Array.isArray(layout?.gestationView?.pools) ? layout.gestationView.pools : [];
    const targetPool = payload.poolKey ? pools.find((p) => p.key === payload.poolKey) : null;
    const medium = payload.medium || targetPool?.medium || 'uterineMilk';
    const amountMl = Math.max(10, Number(payload.amountMl) || 120);
    const count = clamp(Math.round(6 + (amountMl / 300) * 10), 6, 18);
    const startY = womb.bottom - 2;
    const endY = Math.min(119, tract.canalBottom + 7);
    const isMilk = medium === 'uterineMilk';
    const isSym = medium === 'symbiotic';

    for (let i = 0; i < count; i += 1) {
      const age = elapsed - i * 80;
      if (age < 0 || age > 1500) continue;
      const p = clamp(age / 1350, 0, 1);
      const eased = isMilk ? p * (0.5 + 0.5 * p) : p;
      const y = Math.round(startY + (endY - startY) * eased);
      const spread = y >= tract.canalBottom ? 2 : 1;
      const x = womb.cx + ((i % 3) - 1) * spread;
      const out = y >= tract.canalBottom;

      if (isMilk) {
        if (G.lightCavity) {
          pen.px(x, y, 2, 2, G.milkDropRim);
          pen.px(x, y, 1, 1, G.milkDrop);
        } else {
          pen.px(x, y, out ? 2 : 1, 2, G.milkMeniscus);
          pen.px(x, y, 1, 1, G.milkDrop);
          if (out && i % 2 === 0) pen.px(x + 1, y + 1, 1, 1, G.milkCream);
        }
      } else if (isSym) {
        pen.px(x, y, 1, 2, i % 2 ? G.symbioticRim : G.symbioticMote);
      } else {
        pen.px(x, y, 1, out ? 2 : 3, i % 2 ? G.amnioticDrop : G.amnioticDropShade);
      }
    }
    return true;
  }

  // 3. bloodyShow：一次演出，黏液栓鬆脫伴少量細血絲緩緩滑下（與經血粗滴與破水大量湧出分開）
  if (cue.type === 'bloodyShow') {
    const startY = tract.neckTop + 1;
    const endY = Math.min(119, tract.canalBottom + 5);
    const p = clamp(elapsed / 2100, 0, 1);
    const leadY = Math.round(startY + (endY - startY) * p);

    // 黏液拉絲帶＋夾雜 3 截細短血絲
    for (let k = 0; k < 7; k += 1) {
      const y = leadY - k * 2;
      if (y < startY || y > endY) continue;
      const x = womb.cx + (k % 2 === 0 ? 0 : (k % 4 === 1 ? -1 : 1));
      const isBlood = k === 1 || k === 3 || k === 5;
      pen.px(x, y, 1, isBlood ? 1 : 2, isBlood ? G.bloodStreak : G.mucusThread);
      if (!isBlood && k === 0) pen.px(x + 1, y, 1, 1, G.mucusShine);
    }
    // 若同時有破水餘液，加 3 顆清液滴伴行
    if (payload.withRupture) {
      for (let i = 0; i < 4; i += 1) {
        const dp = clamp((elapsed - i * 180) / 1400, 0, 1);
        if (dp <= 0) continue;
        const dy = Math.round(startY + (endY - startY) * dp);
        pen.px(womb.cx + (i % 2 ? 2 : -2), dy, 1, 2, G.amnioticDrop);
      }
    }
    return true;
  }

  // 4. afterbirthExit（itemId、tissueType）：單件產後組織自宮頸口經產道退場。
  //    清單（afterbirth）已移除該排出項、移入 afterbirthExpelled、甚至清空為 [] 或 gestationView 為 null 時仍照常播放！
  if (cue.type === 'afterbirthExit') {
    const list = Array.isArray(layout?.gestationView?.afterbirth) ? layout.gestationView.afterbirth : [];
    const expelled = Array.isArray(layout?.gestationView?.afterbirthExpelled) ? layout.gestationView.afterbirthExpelled : [];
    const tissueType = resolveAfterbirthType(payload.tissueType, payload.itemId, list, expelled);
    const C = organColors(P, mixColor);
    // 自宮頸入口起步（低於宮腔下段待排隊首），滑經產道至外口退出，絕不與宮內留存項目互疊
    const startY = Math.max(womb.bottom - 4, tract.neckTop - 2);
    const endY = Math.min(116, tract.canalBottom + 5);
    const p = clamp(elapsed / 2100, 0, 1);
    const eased = p < 0.30 ? (p / 0.30) * 0.22 : 0.22 + ((p - 0.30) / 0.70) * 0.78;
    const cy = Math.round(startY + (endY - startY) * eased);
    const cx = womb.cx + (p > 0.28 && p < 0.85 ? Math.round(Math.sin(p * Math.PI * 4) * 0.8) : 0);

    ctx.save();
    if (p > 0.82) ctx.globalAlpha = clamp(1 - (p - 0.82) / 0.18, 0, 1);
    // 伴隨 2 顆細微退場拖尾液點（不混同大量經血），增加單件排出動態可讀性
    if (p > 0.12 && p < 0.88) {
      pen.px(cx - 1, cy - 4, 1, 2, G.mucusThread);
      pen.px(cx + 1, cy - 5, 1, 1, G.bloodStreak);
    }
    drawAfterbirthSprite(pen, tissueType, cx, cy, C, G, P, 0, elapsed);
    ctx.restore();
    return true;
  }

  return false;
}

// ============================================================================
// 6. 統一整合掛點工廠（對標 scripts/uterus_organs.js 的 createOrganHooks）
// ============================================================================

/**
 * 建立 v1.7.5 孕液／宮頸／第三產程繪製掛點。
 * 正式整合時於 uterus_render.js 的 frame() / drawFetuses() / drawCue() 呼叫對應方法；
 * 若 layout.gestationView 缺失則完全退回既有畫法。
 */
export function createGestationHooks() {
  return {
    /** 判斷 layout 是否啟用 v1.7.5 畫面資料 */
    hasView(layout) {
      return Boolean(layout && layout.gestationView && typeof layout.gestationView === 'object');
    },

    /** 取得各色鍵（供外部或測試驗證） */
    colors(P, mixColor) {
      return gestationColors(P, mixColor);
    },

    /**
     * [掛點 1] drawFetuses() 內部：計算各囊幾何後、畫後壁器官與胎兒之前呼叫。
     * - 畫宮腔子宮乳共池（排除完整卵與羊膜囊內部）
     * - 畫各池羊水／共生介質液體本體（依 ratio 與 volumeMl，支援破膜餘液）
     * 回傳 { sacFluidBySac, milkPoolInfo, milkEmbryoIds, colors } 供胎兒描邊 gap 與膜線使用。
     */
    beforeOrgansAndFetuses(hookCtx, { sacOf, sacGeoms, sharedEggByEmbryo }) {
      const { layout, P, mixColor } = hookCtx;
      const view = layout?.gestationView;
      if (!view) return null;
      const G = gestationColors(P, mixColor);
      const pools = Array.isArray(view.pools) ? view.pools : [];
      const sacFluidBySac = new Map();
      const milkEmbryoIds = new Set();

      // A. 先調整有對應池的囊幾何（完整囊依 ratio 略微收縮或飽滿，破膜略收）
      const poolBySac = new Map();
      for (const [sac, geom] of sacGeoms.entries()) {
        const pool = pools.find((p) => (p.embryoIds || []).some((id) => sac.embryoIds.includes(id)));
        if (pool && (pool.medium === 'amniotic' || pool.medium === 'symbiotic')) {
          poolBySac.set(sac, pool);
          sacGeoms.set(sac, adjustSacGeomForPool(geom, pool, layout));
        } else if (pool && (pool.medium === 'egg' || pool.medium === 'uterineMilk')) {
          // 完整卵或已孵出進入宮腔子宮乳池的幼體：不畫羊膜水泡
          poolBySac.set(sac, pool);
        }
      }

      // B. 建立封閉區排除罩，畫共池子宮乳（只畫一次）
      const isExcluded = buildClosedExclusionMask(layout, hookCtx.fetusPositions, sacGeoms, sharedEggByEmbryo);
      let milkInfo = null;
      for (const pool of pools) {
        if (pool.medium === 'uterineMilk') {
          milkInfo = drawUterineMilkPool(hookCtx, pool, G, isExcluded);
          for (const id of pool.embryoIds || []) milkEmbryoIds.add(id);
        }
      }

      // C. 畫每個羊水／共生囊的液體本體（fill only）
      for (const [sac, geom] of sacGeoms.entries()) {
        const pool = poolBySac.get(sac);
        if (!pool) continue;
        if (pool.medium === 'egg' || pool.medium === 'uterineMilk') {
          sacFluidBySac.set(sac, null);
          continue;
        }
        const fluidTone = drawGestationSac(hookCtx, geom, sac.durability, pool, G, { fill: true, membrane: false });
        sacFluidBySac.set(sac, fluidTone);
      }

      return { G, poolBySac, sacFluidBySac, milkInfo, milkEmbryoIds };
    },

    /**
     * [掛點 2] drawFetuses() 內部：後壁器官之後、胎兒本體之前呼叫，畫各囊外膜（完整／薄／破膜殘緣）。
     */
    drawSacMembranes(hookCtx, state, { sacGeoms }) {
      if (!state) return;
      for (const [sac, geom] of sacGeoms.entries()) {
        const pool = state.poolBySac.get(sac);
        if (!pool) continue;
        if (pool.medium === 'egg' || pool.medium === 'uterineMilk') continue;
        drawGestationSac(hookCtx, geom, sac.durability, pool, state.G, { fill: false, membrane: true });
      }
    },

    /**
     * [掛點 3] drawFetuses() 內部：胎兒與前景器官畫完之後呼叫（仍在宮腔 clip 內）。
     * - 完整卵的殼內微液光（嚴格畫在卵內）
     * - 第三產程待排組織（即使 layout.fetuses 為空也能畫！）
     */
    afterFetusesInCavity(hookCtx, state) {
      const { layout, P, mixColor } = hookCtx;
      const view = layout?.gestationView;
      if (!view) return;
      const G = state?.G || gestationColors(P, mixColor);
      const pools = Array.isArray(view.pools) ? view.pools : [];

      for (const pool of pools) {
        if (pool.medium === 'egg') drawEggInternalFluid(hookCtx, pool, G);
      }
      drawAfterbirthItems(hookCtx, G);
    },

    /**
     * [掛點 4] frame() 內部：drawFrontWall() 之後、drawObstruction() 之前呼叫（不在宮腔 clip 內，可延伸至產道與外口）。
     * - 宮頸黏液栓（cervicalSeal 100→60→40→0）
     * - 持續性孕液滲漏（羊水／子宮乳／共生介質）
     */
    afterFrontWall(hookCtx) {
      const { layout, P, mixColor, pen } = hookCtx;
      if (!layout?.gestationView) return;
      const G = gestationColors(P, mixColor);
      drawCervicalSeal(hookCtx, G);
      drawPassiveGestationLeak(hookCtx, G);
      // 若本輪剛有產後組織排出（afterbirthExpelled 非空）且非延產封口，於宮口留極微弱本輪排出微痕（靜態不重播動畫）
      const expelled = layout.gestationView.afterbirthExpelled;
      if (Array.isArray(expelled) && expelled.length > 0 && !layout.extensionSeal) {
        const { womb, tract } = layout;
        pen.px(womb.cx - 1, tract.canalBottom, 1, 1, G.mucusThread);
        pen.px(womb.cx + 1, tract.canalBottom, 1, 1, G.bloodStreak);
      }
    },

    /**
     * [掛點 5] drawCue() 內部最前面呼叫：處理 rupture(poolKey)、gestationLeak、bloodyShow、afterbirthExit。
     */
    drawCue(cueCtx, cue, elapsed) {
      return drawGestationCue(cueCtx, cue, elapsed);
    },
  };
}
