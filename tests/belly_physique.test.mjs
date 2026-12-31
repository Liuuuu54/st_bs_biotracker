import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createBellyAnimator, chestMotionProfile } from '../scripts/belly_anim.js';
import { createBellyPainter } from '../scripts/belly_render.js';
import { decodeBellyData } from '../scripts/belly_data.js';
import { createBellyLayout } from '../scripts/belly_layout.js';
import { buildBellyCloseupState } from '../scripts/belly_state.js';
import { frameWidths, definition } from '../scripts/belly_physique.js';
import { buildBellySurfaceConfig, BELLY_SURFACE_PRESETS } from '../scripts/belly_surface.js';
import * as body from '../scripts/maternal_body.js';

const data = decodeBellyData(readFileSync(new URL('../assets/belly/closeup-data.bin', import.meta.url)));
const { patches } = JSON.parse(readFileSync(new URL('../assets/belly/closeup-patches.json', import.meta.url)));
const layout = createBellyLayout(data, { patches });
const animator = createBellyAnimator(layout, createBellyPainter(layout));
const state = (physique, frame, muscle, sigma = 0, bellySize = 0, outfit) => buildBellyCloseupState({
  sigma, bellySize, outfit, body: { physique, frame, muscle, hip: 50, build: 50, bust: physique === 'male' ? 0 : 40 },
});

test('Continuous frame, including midpoints and explicit zeros', () => {
  for (const sex of ['male', 'female']) {
    let last = frameWidths(sex, 0);
    for (let f = .5; f <= 100; f += .5) {
      const next = frameWidths(sex, f);
      assert.ok(next.every((v, i) => v >= last[i] && v - last[i] < .01));
      last = next;
    }
    assert.deepEqual(frameWidths(sex, 50), [0, 0, 0, 0, 0]);
    assert.equal(state(sex, 0, 0).muscle, 0);
    assert.equal(state(sex, 0, 0).frame, 0);
    assert.equal(state(sex).frame, 50);
    assert.equal(state(sex).muscle, 50);
  }
});

test('Load attenuates abdominal detail independently from the chest', () => {
  assert.equal(definition(0, 0, 0).surface, 0);
  assert.ok(definition(90, 90, 0).surface < definition(90, 50, 0).surface);
  const { surface } = definition(100, 50, 0);
  for (const bellySize of [0, .9, 2.5, 4.75, 7, 8]) {
    const actual = definition(100, 50, bellySize);
    assert.equal(actual.surface, surface);
    if (body.getAbdomenDefinition) {
      const input = { muscle: 100, build: 50, bellySize };
      assert.equal(actual.surface, body.getMuscleDefinition(input));
      assert.equal(actual.abdomen, body.getAbdomenDefinition(input));
    }
  }
  assert.equal(definition(100, 50, 8).abdomen, 0);
});

// Independently flood the exterior from every edge, including diagonal gaps.
function assertNoHoles({ pixels, width, height }, bg) {
  const seen = new Uint8Array(pixels.length), pending = [];
  function visit(i) {
    if (!seen[i] && pixels[i] === bg) { seen[i] = 1; pending.push(i); }
  }
  for (let x = 0; x < width; x++) { visit(x); visit(pixels.length - width + x); }
  for (let y = 0; y < height; y++) { visit(y * width); visit((y + 1) * width - 1); }
  while (pending.length) {
    const i = pending.pop(), x = i % width;
    for (const row of [i - width, i, i + width]) {
      visit(row);
      if (x) visit(row - 1);
      if (x + 1 < width) visit(row + 1);
    }
  }
  const hole = pixels.findIndex((v, i) => v === bg && !seen[i]);
  assert.equal(hole, -1, 'internal background pixel at ' + hole);
}

function check(s) {
  animator.setState(s);
  const { pixels, width, height } = animator.tick(0, { still: true });
  const bg = animator.scene.layers.background;
  assert.equal(pixels.length, width * height);
  assert.ok(pixels.some(p => p !== bg));
  assertNoHoles({ pixels, width, height }, bg);
  for (let y = 0; y < height; y++) {
    assert.equal(pixels[y * width], bg);
    assert.equal(pixels[y * width + width - 1], bg);
  }
  return { width, height, pixels: pixels.slice() };
}

test('Small frame shows the hip and extends to the bottom of a full-term belly', () => {
  for (const sex of ['male', 'female']) {
    const small = check(state(sex, 12.5, 0, -3));
    assert.equal(small.height, Math.round(animator.scene.rows.hipRow) - animator.scene.layers.view.y + 1);
    const full = check(state(sex, 12.5, 0, -3, 7));
    assert.ok(full.height > small.height);
    assert.ok(full.height + animator.scene.layers.view.y > animator.scene.bellyBottom);
    assert.notDeepEqual(check(state(sex, 12.5, 100, -3)).pixels, small.pixels);
  }
});

test('Animation keeps a stable camera and switching back restores the legacy frame', () => {
  const before = check(state(undefined));
  const wide = check(state('male', 100, 100, 3, 13));
  const moving = animator.tick(20);
  assert.equal(moving.width, wide.width);
  assert.equal(moving.height, wide.height);
  assert.deepEqual(check(state(undefined)), before);
});

test('Dress, undress and restore both physiques, including formerly broken silhouettes', () => {
  for (const physique of ['male', 'female']) for (const bust of [0, 40, 150]) {
    const make = (id) => buildBellyCloseupState({
      body: { physique, bust, frame: 0, hip: 0, muscle: 100, build: 50 },
      sigma: -3, bellySize: 7, outfit: { enabled: true, main: { id } },
    });
    const dressed = make(1), bare = make(0);
    assert.equal(dressed.showBra, physique !== 'male' || bust !== 0);
    assert.equal(dressed.showShorts, true);
    assert.equal(bare.showShorts, false);
    assert.equal(bare.showBra, false);
    const first = check(dressed);
    assert.notDeepEqual(check(bare).pixels, first.pixels);
    assert.deepEqual(check(dressed), first);
    for (const showBra of [false, true]) for (const showShorts of [false, true]) {
      check({ ...dressed, showBra, showShorts });
      animator.motion.jiggles.push({ start: 0, size: 1 });
      for (const t of [40, 120, 360]) assertNoHoles(animator.tick(t), animator.scene.layers.background);
      animator.motion.jiggles.length = 0;
    }
  }
  const twins = { ...state('male', 0, 0, 1.5), days: 280, count: 2 };
  delete twins.pressure;
  check(twins);
});

for (const id of process.env.BT_MATRIX === '1' ? [1, 0] : []) {
  const outfit = { enabled: true, main: { id } };
  const mode = id ? 'dressed' : 'undressed';
  test('Each surface preset works with both physiques: ' + mode, () => {
    for (const race of Object.keys(BELLY_SURFACE_PRESETS)) {
      for (const physique of ['male', 'female']) {
        check({ ...state(physique, 37, 75, 0, 4, outfit), surface: buildBellySurfaceConfig({ race, realistic: true }) });
      }
    }
  });

  test('1,050 physique combinations: ' + mode, () => {
    let count = 0;
    for (const physique of ['male', 'female']) for (const sigma of [-3, -1.5, 0, 1.5, 3]) {
      for (const [days, n] of [[0, 1], [140, 1], [224, 1], [280, 1], [280, 2], [280, 3], [280, 5]]) {
        for (const frame of [0, 25, 50, 75, 100]) for (const muscle of [0, 25, 100]) {
          const s = { ...state(physique, frame, muscle, sigma, 0, outfit), days, count: n, weight: 1 };
          delete s.pressure;
          try { check(s); } catch (e) { throw new Error(JSON.stringify({physique, sigma, frame, muscle, days, n}), {cause:e}); }
          count++;
        }
      }
    }
    assert.equal(count, 1050);
  });
}

test('Both physiques retain chest motion, covered wet spots and uncovered milk effects', () => {
  for (const physique of ['male', 'female']) for (const bust of [0, 40, 100]) {
    for (const covered of [true, false]) {
      const s = buildBellyCloseupState({
        body: { physique, frame: 37, muscle: 60, build: 50, bust, hip: 50 },
        stage: '孕晚期', effectiveDays: 270, bellySize: 6,
        needs: { milk: { value: 99, cap: 100 } },
        outfit: covered ? null : { enabled: true, main: null },
      });
      const make = (input) => {
        let seed = 6;
        const a = createBellyAnimator(layout, createBellyPainter(layout), {
          random: () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32,
        });
        a.setState(input);
        a.tick(0);
        return a;
      };
      const label = JSON.stringify({physique, bust, covered});
      const a = make(s), still = make({ ...s, overlays: false });
      let wet = false;
      for (let t = 120; t < 60000 && !wet; t += 120) {
        const p = a.tick(t), q = still.tick(t);
        wet = p.pixels.subarray(0, p.width * Math.floor(p.height * .4)).some((pixel, i) => pixel !== q.pixels[i]);
      }
      assert.ok(wet, 'milk effect ' + label);
      assert.equal(make(s).trigger('spray'), !s.showBra, label);
      assert.equal(make({ ...s, noMilk: true }).trigger('spray'), false);
      assert.equal(make({ ...s, hormStage: 'cycle' }).trigger('spray'), false);
      const shake = make({ ...s, noMilk: true }), control = make({ ...s, noMilk: true });
      // Isolate the bounce from simultaneous contractions and breathing.
      shake.motion.bounces.push({ start: 0, size: 1.4 });
      let moved = false;
      assert.equal(shake.chestMoving(), bust > 0);
      const interval = shake.chestMoving() ? 40 : 120;
      for (let t = interval; t <= 960; t += interval) {
        const moving = shake.tick(t), idle = control.tick(t);
        const chest = moving.width * Math.floor(moving.height * .32);
        if (moving.pixels.subarray(0, chest).some((px, i) => px !== idle.pixels[i])) moved = true;
      }
      assert.equal(moved, bust > 0, 'chest motion ' + label);
      shake.tick(1300);
      assert.equal(shake.chestMoving(), false);
    }
  }
});

test('Current bust drives independent motion, not the baseline or physique', () => {
  for (const physique of ['male', 'female']) {
    const a = createBellyAnimator(layout, createBellyPainter(layout), { random: () => .5 });
    for (const bust of [0, 60, 0]) {
      a.setState(buildBellyCloseupState({
        body: { physique, bust, muscle: 0, hip: 50, build: 50 },
        baseline: { bust: 0, hip: 50, build: 50 },
        stage: '孕晚期', effectiveDays: 260, bellySize: 6,
      }));
      a.motion.bounces.length = 0;
      a.motion.jiggles.length = 0;
      a.motion.jiggles.push({ start: 0, size: 1 });
      const m = a.tick(45).motion;
      assert.notEqual(m.jiggle, 0);
      assert.equal(m.wob !== 0, bust > 0);
      const delayed = a.tick(115).motion;
      assert.equal(delayed.nippleWob !== 0, bust > 0);
      if (!bust) {
        assert.equal(m.lift, m.steady);
        assert.equal(m.nippleLift, m.steady);
        assert.equal(delayed.nippleLift, delayed.steady);
      }
    }
  }
});

test('Chest amplitude, decay and support use the approved curves once', () => {
  const points = [[0,0],[10,.15],[20,.3],[30,.45],[40,.6],[50,.75],[60,.9],[70,1],[80,1.1],[90,1.175],[100,1.25],[150,1.5]];
  for (const [cup, gain] of points) {
    const bare = chestMotionProfile({ cup, showBra: false });
    for (const muscle of [0, 25, 50, 75, 100]) {
      const m = chestMotionProfile({ cup, muscle, showBra: false });
      const k = 1.2 - .004 * muscle;
      assert.ok(Math.abs(m.gain - gain * k) < 1e-8);
      assert.ok(Math.abs(m.tau / bare.tau - k) < 1e-8);
      assert.equal(m.period, bare.period);
      assert.equal(chestMotionProfile({ cup, muscle, showBra: true }, { rest: 1 }).gain, m.gain * .68 * .5);
    }
  }
});
