import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

import { ALL_BUILTIN_RACES } from '../scripts/race_config.js';
import { VULVA_RACE_PRESETS } from '../scripts/vulva_race_presets.js';
import { getVulvaRacePreset } from '../scripts/vulva_params.js';
import {
  BELLY_CHEST_MARKS,
  BELLY_DERIVED_OVERLAYS,
  BELLY_MATERIALS,
  BELLY_NIPPLE_TYPES,
  BELLY_PATTERNS,
  BELLY_PUBIC_MARKS,
  BELLY_SURFACE_PRESETS,
  adjustDerivedSkin,
  buildBellySurfaceConfig,
  paintDerivedAuraOnFrame,
  resolveBellyPouchPalette,
} from '../scripts/belly_surface.js';
import { decodeBellyData } from '../scripts/belly_data.js';
import { createBellyLayout } from '../scripts/belly_layout.js';
import { createBellyPainter, createBellyThemePalette } from '../scripts/belly_render.js';
import { getUterusPalette } from '../scripts/uterus_render.js';
import { createBellyAnimator } from '../scripts/belly_anim.js';
import { buildBellyCloseupState } from '../scripts/belly_state.js';
import { getPouchDefault } from '../scripts/belly_pouch.js';

const HEX_RE = /^#[0-9a-f]{6}$/i;
const ROOT = resolve(import.meta.dirname, '..');

function loadRealBellyPipeline() {
  const bin = readFileSync(resolve(ROOT, 'assets/belly/closeup-data.bin'));
  const patchesRaw = JSON.parse(readFileSync(resolve(ROOT, 'assets/belly/closeup-patches.json'), 'utf8'));
  const data = decodeBellyData(bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.byteLength));
  const layout = createBellyLayout(data, { patches: patchesRaw?.patches ?? [] });
  const painter = createBellyPainter(layout);
  return { layout, painter };
}

test('BELLY_SURFACE_PRESETS and VULVA_RACE_PRESETS cover all 199 built-in races with valid fields', () => {
  assert.equal(ALL_BUILTIN_RACES.length, 199);
  const presetKeys = Object.keys(BELLY_SURFACE_PRESETS);
  const missingBelly = ALL_BUILTIN_RACES.filter((r) => !Object.hasOwn(BELLY_SURFACE_PRESETS, r));
  const extraBelly = presetKeys.filter((r) => !ALL_BUILTIN_RACES.includes(r));
  assert.deepEqual(missingBelly, [], `Missing belly surface presets: ${missingBelly.join(', ')}`);
  assert.deepEqual(extraBelly, [], `Extra belly surface presets: ${extraBelly.join(', ')}`);

  const missingVulva = ALL_BUILTIN_RACES.filter((r) => !getVulvaRacePreset(r));
  assert.deepEqual(missingVulva, [], `Missing vulva presets: ${missingVulva.join(', ')}`);

  for (const race of ALL_BUILTIN_RACES) {
    const p = BELLY_SURFACE_PRESETS[race];
    assert.match(p.skin, HEX_RE, `${race}.skin invalid: ${p.skin}`);
    if (p.ventral != null) assert.match(p.ventral, HEX_RE, `${race}.ventral invalid`);
    if (p.marking != null) assert.match(p.marking, HEX_RE, `${race}.marking invalid`);
    assert.ok(Object.hasOwn(BELLY_PATTERNS, p.pattern), `${race}.pattern invalid: ${p.pattern}`);
    assert.ok(Array.isArray(p.zones) && p.zones.length === 3, `${race}.zones must have 3 items`);
    for (const z of p.zones) assert.ok(Object.hasOwn(BELLY_MATERIALS, z), `${race}.zone invalid: ${z}`);
    assert.ok(Object.hasOwn(BELLY_MATERIALS, p.flank), `${race}.flank invalid: ${p.flank}`);
    assert.ok(Object.hasOwn(BELLY_NIPPLE_TYPES, p.nipple), `${race}.nipple invalid: ${p.nipple}`);
    assert.ok(Object.hasOwn(BELLY_CHEST_MARKS, p.chestMark), `${race}.chestMark invalid: ${p.chestMark}`);
    assert.ok(Object.hasOwn(BELLY_PUBIC_MARKS, p.pubicMark), `${race}.pubicMark invalid: ${p.pubicMark}`);
    assert.ok(getVulvaRacePreset(race), `${race} must resolve vulva preset`);
  }
});

test('new 1.8.0 and 1.8.2 races have synced skin hexes between belly surface and vulva presets', () => {
  const newRaces = [
    '太岁', '黑森幼体', '飞天水螅', '三目族', '翼人', '沙番族', '河狸族',
    '蚊魔', '足具虫族', '蚯蚓族', '冢雉族', '本耶普', '单卡拉比族',
    '卡律布狄斯', '凯尔派', '独角兔', '八咫乌',
    '独眼族', '阿修罗', '侏儒', '树懒族', '臭鼬族', '树妖', '蝗魔', '长生民', '鳄族', '鲎族',
    '寄木族', '海蝶族', '曼德拉草', '聂法雷姆', '獬豸', '阿米特', '幽魂', '星之彩', '布妖',
  ];
  for (const race of newRaces) {
    assert.equal(
      BELLY_SURFACE_PRESETS[race].skin.toLowerCase(),
      getVulvaRacePreset(race).skin.toLowerCase(),
      `Skin mismatch between belly & vulva for ${race}`,
    );
  }
});

test('buildBellySurfaceConfig respects custom skin override and theme modes (full/half/mono)', () => {
  const custom = buildBellySurfaceConfig({
    race: '八咫乌',
    derivedType: '妖怪',
    flux: 120,
    theme: 'iphone',
    customSkin: '#c48a72',
  });
  assert.equal(custom.mode, 'full');
  assert.equal(custom.skin, '#c48a72');
  assert.equal(custom.derived, '妖怪');
  assert.equal(custom.chestMark, 'crescent');

  const half = buildBellySurfaceConfig({
    race: '冢雉族',
    derivedType: '魔导',
    flux: 80,
    theme: 'cyberpunk',
    wombWall: '#253048',
  });
  assert.equal(half.mode, 'half');
  assert.equal(half.tintWall, '#253048');
  assert.equal(half.ventral, BELLY_SURFACE_PRESETS['冢雉族'].ventral);

  const mono = buildBellySurfaceConfig({
    race: '河狸族',
    derivedType: '修炼',
    flux: 90,
    theme: 'retro',
  });
  assert.equal(mono.mode, 'mono');
  assert.equal(mono.ventral, null);
  assert.equal(mono.marking, null);

  // Bloodline adjustment continuity check for 血族
  const palePos = adjustDerivedSkin('#e8c4b0', '血族', 100);
  const paleZero = adjustDerivedSkin('#e8c4b0', '血族', 0);
  const paleNeg = adjustDerivedSkin('#e8c4b0', '血族', -100);
  assert.match(palePos, HEX_RE);
  assert.match(paleZero, HEX_RE);
  assert.match(paleNeg, HEX_RE);
  assert.notEqual(palePos, paleNeg);
});

test('createBellyAnimator integrates 180-race surfaces, pouched races, theme modes, and non-destructive derived aura', () => {
  const { layout, painter } = loadRealBellyPipeline();

  const renderFor = (race, opts = {}) => {
    const theme = opts.theme || 'iphone';
    const womb = getUterusPalette(theme);
    const surface = buildBellySurfaceConfig({
      race,
      derivedType: opts.derivedType || null,
      flux: opts.flux ?? 0,
      theme,
      wombWall: womb?.wall || null,
    });
    const palette = createBellyThemePalette(womb, { theme, skin: surface.skin });
    const state = buildBellyCloseupState({
      days: opts.days ?? 210,
      count: 1,
      weight: 1,
      hormStage: opts.hormStage || 'pregnant',
      pouch: opts.pouch ?? (getPouchDefault(race) === 'on' ? { brood: null, recovery: 0 } : null),
      odor: opts.odor ?? 0,
      surface,
    });
    const animator = createBellyAnimator(layout, painter, { seed: 42 });
    animator.setState(state, palette);
    const frame = animator.tick(opts.nowMs ?? 1200);
    return { frame, surface, palette };
  };

  const human = renderFor('人类');
  const megapode = renderFor('冢雉族');
  const beaver = renderFor('河狸族', { derivedType: '修炼', flux: 110 });
  const yatagarasu = renderFor('八咫乌', { derivedType: '妖怪', flux: 125 });
  const isopod = renderFor('足具虫族', { days: 0, hormStage: 'postpartum', pouch: { brood: { kind: 'egg', count: 1 }, recovery: 0.4 }, derivedType: '魔导', flux: 115 });
  const halfMegapode = renderFor('冢雉族', { theme: 'cyberpunk', derivedType: '星际', flux: 100 });
  const monoCat = renderFor('貓又', { theme: 'retro', derivedType: '血族', flux: 100 });

  assert.equal(megapode.frame.pixels.length, human.frame.pixels.length);
  let diffMegapode = 0;
  for (let i = 0; i < human.frame.pixels.length; i += 1) {
    if (human.frame.pixels[i] !== megapode.frame.pixels[i]) diffMegapode += 1;
  }
  assert.ok(diffMegapode > 200, `Expected 冢雉族 surface to differ clearly from 人类 (diff=${diffMegapode})`);
  assert.ok(beaver.frame.pixels.some((p) => p !== beaver.frame.pixels[0]));
  assert.ok(yatagarasu.frame.pixels.some((p) => p !== yatagarasu.frame.pixels[0]));
  assert.ok(isopod.frame.pixels.some((p) => p !== isopod.frame.pixels[0]));
  assert.ok(halfMegapode.frame.pixels.some((p) => p !== halfMegapode.frame.pixels[0]));
  assert.ok(monoCat.frame.pixels.some((p) => p !== monoCat.frame.pixels[0]));

  // Pouch lip palette should adopt ventral color for ventral-patterned pouched races
  const isopodPouchPal = resolveBellyPouchPalette(isopod.palette, isopod.surface);
  assert.notEqual(isopodPouchPal.skin[4], isopod.palette.skin[4]);
  const monoPouchPal = resolveBellyPouchPalette(monoCat.palette, monoCat.surface);
  assert.equal(monoPouchPal, monoCat.palette);
});

test('paintDerivedAuraOnFrame covers all 13 derived types without touching body pixels or drawing a top bar', () => {
  const { layout, painter } = loadRealBellyPipeline();
  const womb = getUterusPalette('iphone');
  const baseSurface = buildBellySurfaceConfig({ race: '貓又', theme: 'iphone', wombWall: womb?.wall || null });
  const palette = createBellyThemePalette(womb, { theme: 'iphone', skin: baseSurface.skin });
  const state = buildBellyCloseupState({ days: 220, count: 1, weight: 1, hormStage: 'pregnant', surface: baseSurface });
  const animator = createBellyAnimator(layout, painter, { seed: 7 });
  animator.setState(state, palette);
  const baseFrame = animator.tick(1000);
  const { width, height, pixels: basePixels } = baseFrame;
  const bgPacked = basePixels[0];

  const source = new Int32Array(width * height).fill(-1);
  let minBodyY = height;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const i = y * width + x;
      if (basePixels[i] !== bgPacked) {
        source[i] = i;
        if (y < minBodyY) minBodyY = y;
      }
    }
  }

  const derivedKeys = Object.keys(BELLY_DERIVED_OVERLAYS).filter((k) => k !== 'none');
  assert.equal(derivedKeys.length, 13);

  for (const derived of derivedKeys) {
    for (const flux of [120, 0, -120]) {
      const out = basePixels.slice();
      const surf = { ...baseSurface, derived, flux };
      paintDerivedAuraOnFrame(out, source, width, height, palette, surf, 0, 1200);
      let bodyTouched = 0;
      let topBarPixels = 0;
      let auraPixels = 0;
      for (let y = 0; y < height; y += 1) {
        for (let x = 0; x < width; x += 1) {
          const i = y * width + x;
          if (out[i] !== basePixels[i]) {
            if (source[i] >= 0) bodyTouched += 1;
            else {
              auraPixels += 1;
              if (y < minBodyY) topBarPixels += 1;
            }
          }
        }
      }
      assert.equal(bodyTouched, 0, `${derived} (flux=${flux}) overwrote ${bodyTouched} body pixels`);
      assert.equal(topBarPixels, 0, `${derived} (flux=${flux}) drew ${topBarPixels} pixels above top edge`);
      assert.ok(auraPixels > 0, `${derived} (flux=${flux}) produced 0 aura pixels`);
    }
  }
});

test('ui-harness-roster builds and applies all 1.7.6 & 1.8.0 showcase seeds without error', async () => {
  const scriptsUrl = pathToFileURL(`${resolve(ROOT, 'scripts')}/`).href;
  const src = readFileSync(resolve(ROOT, 'tests/ui-harness-roster.mjs'), 'utf8').replaceAll("'/scripts/", `'${scriptsUrl}`);
  const mod = await import(`data:text/javascript;base64,${Buffer.from(src).toString('base64')}`);
  const roster = mod.buildRoster();
  const chatState = {
    schemaVersion: 99,
    skillCatalog: roster.skillCatalog,
    nextSkillId: roster.nextSkillId,
    characters: roster.characters,
    sires: roster.sires,
    snapshots: [],
    lastOperationLogs: [],
  };
  mod.applyRosterTools(chatState);
  for (const name of ['桃豚', '霓羽', '星角', '烬羽', '潮甲', '林溪', '玄曜']) {
    assert.ok(chatState.characters[name], `Missing showcase character ${name}`);
    assert.ok(mod.ROSTER_NOTES[name], `Missing ROSTER_NOTES for ${name}`);
  }
  assert.ok(chatState.characters['烬羽'].profile.hatchingEggs?.length === 3);
  assert.ok(chatState.characters['潮甲'].profile.hatchingEggs?.length === 1);
  assert.ok(chatState.characters['霓羽'].profile.speedStates?.length >= 1);
  assert.ok(chatState.characters['林溪'].profile.speedStates?.length >= 1);
  assert.ok(chatState.pregnancyViews?.length >= 3);
  assert.ok(chatState.couvade?.pairs?.length >= 1);
});

