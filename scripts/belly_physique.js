import { frames, torso } from './belly_reference.js';
import * as body from './maternal_body.js';

const unit = x => Math.min(1, Math.max(0, x));
const mix = (a, b, t) => a + (b - a) * t;
const smooth = x => unit(x) ** 2 * (3 - 2 * unit(x));
const bell = x => Math.exp(-x * x);
const level = x => Number.isFinite(x) ? unit(x / 100) : 0.5;

export function frameWidths(physique, value) {
  const model = frames[physique];
  const pos = 4 * level(value), k = Math.min(3, Math.floor(pos));
  return model[k].map((n, j) => mix(n, model[k + 1][j], pos - k) / model[2][j] - 1);
}

export function definition(muscle, build, bellySize) {
  const input = { muscle, build, bellySize };
  // The standalone art harness may still load the 1.8.2 body module.
  if (!body.getMuscleDefinition) {
    const surface = smooth(level(muscle)) * (1 - .5 * unit(2 * level(build) - 1));
    return { surface, abdomen: surface * (1 - unit(bellySize / 8)) };
  }
  return { surface: body.getMuscleDefinition(input), abdomen: body.getAbdomenDefinition(input) };
}

// Interpolate both muscle and anatomical height. Values 0 and 1 are the
// chest extents, followed by 48 samples in local torso coordinates.
function torsoRow(mass, height) {
  const m = 4 * mass, i = Math.min(3, Math.floor(m));
  const y = 68 * unit((height - 145) / 340), j = Math.min(67, Math.floor(y));
  const at = (k, x) => mix(torso[k][j][x], torso[k][j + 1][x], y - j);
  return x => mix(at(i, x), at(i + 1, x), m - i);
}

const stops = [0, .26, .45, .68, .84, 1];
const gains = [51, 46, 24, 46, 51, 34];
function widthAt(t, widths) {
  const j = Math.max(0, stops.findLastIndex(v => v <= t && v < 1));
  const delta = i => gains[i] * widths[Math.min(i, 4)];
  return mix(delta(j), delta(j + 1), smooth((t - stops[j]) / (stops[j + 1] - stops[j])));
}

function blend(a, b, amount) {
  let color = 0xff000000;
  for (let shift = 0; shift <= 16; shift += 8) {
    color |= Math.round(mix(a >>> shift & 255, b >>> shift & 255, amount)) << shift;
  }
  return color >>> 0;
}

// Work in the source grid before material overlays. Leave garments, marks,
// animation layers and the user's palette intact.
export function shadePhysique(frame, layers, state, grid) {
  const { width: w } = grid;
  const { skin, under, belly, view } = layers;
  const male = state.physique === 'male';
  const { ubRow, navelRow } = frame.fig.rows;
  const { surface, abdomen } = definition(state.muscle, state.build, frame.fig.pressure);
  for (let y = view.y; y < Math.min(view.y + view.h, frame.fig.rows.hipRow); y++) {
    const row = y * w;
    let a = 0, b = w - 1;
    while (a < b && !frame.owner[row + a]) a++;
    while (a < b && !frame.owner[row + b]) b--;
    const ry = referenceY(y, view.y, ubRow, navelRow);
    const sample = male && ry < 485 ? torsoRow(level(state.muscle), ry) : null;
    for (let x = a + 1; x < b; x++) {
      const i = row + x, owner = frame.owner[i];
      if (owner !== 1 && owner !== 3) continue;
      const plane = owner === 3 ? belly : under;
      let shade = skin.indexOf(plane[i]);
      if (shade < 0) continue;
      const u = (x - a) / (b - a);
      // Pattern and ventral maps use exact palette keys. Keep their five
      // original shades until the material pass has applied the local ramp.
      const tint = (index, amount) => {
        if (!state.surface) return blend(plane[i], skin[index], amount);
        return skin[Math.round(mix(shade, index, amount))];
      };
      if (owner === 3 && frame.fig.bulk > .4 && u < .86 && y > ubRow &&
          !(Math.abs(y - navelRow) < 2 && u < .24)) {
        shade = Math.max(2, shade);
        plane[i] = skin[shade];
        plane[i] = tint(1, smooth((u - .49) / .37) * .85);
        continue;
      }
      if (sample && (!state.cup || ry > 274)) {
        const value = sample(2 + Math.round(u * 47));
        const index = value < 99 + 20 * smooth((state.muscle - 75) / 25) ? 0
          : value < 139 ? 1 : value < 187 ? 2 : value < 208 ? 3 : 4;
        const chest = 1 - smooth((ry - 245) / 65);
        const strength = mix(abdomen, .72 + .28 * surface, chest) * (1 - smooth((ry - 425) / 60));
        plane[i] = tint(index, strength);
      } else if (y > ubRow && abdomen > 0) {
        const v = (y - ubRow) / Math.max(1, navelRow - ubRow);
        const dist = Math.abs(u - .215 - .056 * smooth(v));
        const line = bell(dist / .022) + .66 * bell((dist - .17) / .025);
        const strength = smooth(v * 9) * (1 - smooth((v - 1) / .55)) * abdomen;
        if (line > .04) plane[i] = tint(Math.max(0, shade - 1), line * strength);
      }
    }
  }
}

function referenceY(y, top, ub, navel) {
  const chest = top + (ub - top) * .9;
  return y < chest ? 150 + 112 * (y - top) / Math.max(1, chest - top)
    : 262 + 165 * (y - chest) / Math.max(1, navel - chest);
}

// Rounding adjacent scanlines can isolate background pixels between layers.
// Follow diagonal openings too, so a narrow notch on the outline stays open.
function createGapRepair(pixels, width, height, background) {
  const visited = new Uint8Array(pixels.length);
  const queue = new Int32Array(pixels.length);
  const neighbors = [-width, width, -1, 1, -width-1, -width+1, width-1, width+1];
  return () => {
    visited.fill(0);
    for (let y = 1; y < height - 1; y++) {
      let left = y * width, right = left + width - 1;
      while (left < right && pixels[left] === background) left++;
      while (right > left && pixels[right] === background) right--;
      for (let i = left + 1; i < right; i++) {
        if (pixels[i] !== background || visited[i]) continue;
        let size = 1, open = false;
        queue[0] = i;
        visited[i] = 1;
        for (let j = 0; j < size; j++) {
          const at = queue[j];
          if (at < width || at >= pixels.length - width || at % width === 0 || at % width === width - 1) {
            open = true;
            continue;
          }
          for (const offset of neighbors) {
            const next = at + offset;
            if (pixels[next] !== background || visited[next]) continue;
            visited[next] = 1;
            queue[size++] = next;
          }
        }
        if (open) continue;
        // Copy local palette colors, preferring pixels on the same column.
        for (let j = 0; j < size; j++) {
          const at = queue[j];
          for (const offset of neighbors) {
            const color = pixels[at + offset];
            if (color !== background) { pixels[at] = color; break; }
          }
        }
      }
    }
  };
}

// Cache a scanline map per scene, independent of breathing and other motion.
export function createPhysiqueView(scene, state, grid, raster) {
  const { rest, layers } = scene;
  const { width: w } = grid;
  const { view, offsetX, offsetY, background } = layers;
  const { hipRow, ubRow, navelRow } = rest.fig.rows;
  const bulk = rest.fig.bulk, male = state.physique === 'male';
  const mass = level(state.muscle), frame = level(state.frame);
  const widths = frameWidths(state.physique, state.frame);
  const naturalHeight = rest.view.h;
  const size = naturalHeight / 85;
  const rows = [];
  const bottom = Math.min(view.y + view.h, Math.max(Math.round(hipRow) + 1, scene.bellyBottom + 3));
  for (let y = view.y; y < bottom; y++) {
    let a = 0, b = w - 1;
    while (a < b && !rest.owner[y * w + a]) a++;
    while (b > a && !rest.owner[y * w + b]) b--;
    if (a === b) continue;
    rows.push({ y, a, b, t: (y - view.y) / naturalHeight });
  }
  if (!rows.length) return null;
  const meanBack = j => {
    const local = rows.slice(Math.max(0, j - 5), j + 6);
    return local.reduce((sum, row) => sum + row.b, 0) / local.length;
  };
  const anchor = meanBack(Math.min(rows.length - 1, Math.round(naturalHeight * .39))) - 10 * size;
  for (const [j, row] of rows.entries()) {
    const { t, a, b, y } = row;
    const upper = 1 - smooth((t - .18) / .22), waist = bell((t - .37) / .19);
    const hip = smooth((t - .49) / .32);
    let left = a - size * ((male ? 1 : 0) + mass * 2) * upper + (male ? 1.7 * waist + size * hip : 0);
    let right = mix(b, meanBack(j), male ? 1 : smooth((t - .41) / .17)) +
      size * (mass * (6 * upper + 3.4 * waist + 3 * hip) + (male ? 9 * waist + 4 * upper - 7 * hip : 0));
    if (male) {
      const ry = referenceY(y, view.y, ubRow, navelRow);
      const sample = torsoRow(mass, ry);
      const scale = size * (.184 + state.sigma * .009);
      const weight = 1 - smooth((ry - 315) / 205);
      const projection = smooth(state.cup / 50) * (1 - smooth((ry - 275) / 110));
      const power = smooth((mass - .75) * 4) * upper;
      left = mix(left, anchor + sample(0) * scale - 1.7 * power,
        weight * (1 - smooth(bulk * 1.25) * smooth((ry - 238) / 75)) * (1 - projection));
      right = mix(right, anchor + sample(1) * scale + size * 4 * smooth((ry - 250) / 170) + 2.5 * power, weight * .82);
    }
    const delta = size * widthAt(t, widths);
    const protect = unit(bulk * 1.5) * Math.exp(-(((t - .59) / .31) ** 4));
    const front = (male ? .38 : .23 + .16 * unit(t * 2)) * (1 - protect);
    const inset = (male ? 3 : 8) * size * unit(1 - 2 * frame) * smooth((t - .50) / .32);
    const share = .35 * (1 - smooth(bulk * 2));
    row.left = Math.round(left - delta * front + inset * share);
    row.right = Math.max(row.left + 2, Math.round(right + delta * (1 - front) - inset * (1 - share)));
  }
  // Carry the flank into the waistband without flattening a loaded abdomen.
  if (male) {
    const start = rows.findIndex(r => referenceY(r.y, view.y, ubRow, navelRow) >= 320);
    const end = rows.findIndex(r => r.t >= .79);
    if (start >= 0 && end > start) {
      for (const side of ['left', 'right']) {
        const weight = .95 * (side === 'left' ? 1 - smooth(bulk * 3) : 1);
        for (let j = start + 1; j < end; j++) {
          const line = mix(rows[start][side], rows[end][side], (j - start) / (end - start));
          rows[j][side] = Math.round(mix(rows[j][side], line, weight));
        }
      }
    }
  }
  const min = Math.min(...rows.map(r => r.left)), max = Math.max(...rows.map(r => r.right));
  const height = bottom - view.y;
  const width = Math.max(Math.round(height * 136 / 99), max - min + 5);
  const origin = Math.round((min + max + 1 - width) / 2);
  const indices = new Int32Array(width * height).fill(-1);
  const pixels = new Uint32Array(indices.length);
  const repair = createGapRepair(pixels, width, height, background);
  for (const { a, b, left, right, y } of rows) {
    for (let x = 0; x < width; x++) {
      const local = x + origin;
      // Preserve pixels outside the resting silhouette during movement.
      const dx = local < left ? a + local - left : local > right ? b + local - right
        : Math.round(mix(a, b, (local - left) / (right - left)));
      const sx = dx + offsetX, sy = y + offsetY;
      if (sx >= 0 && sx < raster.width && sy >= 0 && sy < raster.height) {
        indices[(y - view.y) * width + x] = sy * raster.width + sx;
      }
    }
  }
  return source => {
    for (let i = 0; i < indices.length; i++) pixels[i] = indices[i] < 0 ? background : source[indices[i]];
    repair();
    return { pixels, width, height };
  };
}
