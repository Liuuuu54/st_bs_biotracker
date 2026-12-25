// 世界观预设快捷（1.7.4／180 族扩编）：13 组世界观名录＋配套药单完整度与套用／追加逻辑。
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { ALL_BUILTIN_RACES, DERIVED_TYPE_RACES, RACE_CATALOG_SELECTION_VERSION } from '../scripts/race_config.js';
import { REPRO_EFFECTS, normalizeDrugCatalog } from '../scripts/repro_effects.js';
import { sanitizeCardSettings } from '../scripts/card_settings.js';
import { PRESET_REPRODUCTIVE_KEYS, WORLD_PRESETS, applyDrugCatalogPreset, applyRaceCatalogPreset, applyReproductiveSettingsPreset, getWorldPreset } from '../scripts/world_presets.js';

test('13 组世界观预设全部有效：种族、衍生与药单无拼写错误、无丢弃、无重复，并完整覆盖 180 族', () => {
  assert.equal(WORLD_PRESETS.length, 13);
  const coveredRaces = new Set();
  const ids = new Set();
  const labels = new Set();
  for (const preset of WORLD_PRESETS) {
    assert.ok(preset.id && !ids.has(preset.id), `重复或空 id: ${preset.id}`);
    assert.ok(preset.label && !labels.has(preset.label), `重复或空 label: ${preset.label}`);
    ids.add(preset.id);
    labels.add(preset.label);
    assert.ok(preset.summary.length > 0, `${preset.id} 应有说明`);
    assert.ok(preset.races.length > 0, `${preset.id} 应至少含 1 个种族`);
    if (preset.realisticWorld) {
      assert.deepEqual(preset.races, ['人类']);
      assert.deepEqual(preset.derivedTypes, []);
      for (const drug of preset.drugs) {
        for (const eff of drug.effects) {
          assert.equal(REPRO_EFFECTS[eff.effect]?.realistic, true, `${preset.id} 药物 ${drug.name} 不应含非写实效果 ${eff.effect}`);
        }
      }
    } else {
      assert.ok(preset.derivedTypes.length > 0, `${preset.id} 应至少含 1 个衍生`);
    }
    if (preset.reproductiveDrugs) {
      assert.ok(preset.drugs.length >= 8, `${preset.id} 应有配套药单`);
    } else {
      assert.equal(preset.drugs.length, 0, `${preset.id} 禁用生殖药物时应为空药单`);
    }
    assert.equal(new Set(preset.races).size, preset.races.length, `${preset.id} 种族不重复`);
    assert.equal(new Set(preset.derivedTypes).size, preset.derivedTypes.length, `${preset.id} 衍生不重复`);
    for (const race of preset.races) {
      assert.ok(ALL_BUILTIN_RACES.includes(race), `${preset.id} 含未收录种族：${race}`);
      coveredRaces.add(race);
    }
    for (const derived of preset.derivedTypes) {
      assert.ok(DERIVED_TYPE_RACES.includes(derived), `${preset.id} 含未收录衍生：${derived}`);
    }
    const normalizedDrugs = normalizeDrugCatalog(preset.drugs);
    assert.equal(normalizedDrugs.length, preset.drugs.length, `${preset.id} 药单不应有任何条目被 normalizeDrugCatalog 丢弃`);
    for (let i = 0; i < preset.drugs.length; i += 1) {
      assert.equal(normalizedDrugs[i].name, preset.drugs[i].name, `${preset.id} 药名不应被截断`);
      assert.equal(normalizedDrugs[i].effects.length, preset.drugs[i].effects.length, `${preset.id} ${preset.drugs[i].name} 效果不应丢失`);
    }
    assert.deepEqual(Object.keys(preset.reproductiveSettings), [...PRESET_REPRODUCTIVE_KEYS], `${preset.id} 应含完整的 7 项世界科技／魔药上限`);
  }
  const missing = ALL_BUILTIN_RACES.filter((race) => !coveredRaces.has(race));
  assert.deepEqual(missing, [], `仍有内置种族未被任何世界观预设覆盖：${missing.join('、')}`);
});

test('新增两组世界观预设：暗黑克系地城自救药薄弱、后启示录动物园无人类无怪X类无兽化', () => {
  const eldritch = getWorldPreset('eldritch_dungeon');
  assert.ok(eldritch);
  for (const race of ['怪兽类', '怪鸟类', '怪鱼类', '怪爬虫类', '怪虫类', '怪植类', '怪蕈类', '黑森幼体', '飞天水螅', '伊斯族', '廷达洛斯猎犬']) {
    assert.ok(eldritch.races.includes(race), `eldritch_dungeon 应包含 ${race}`);
  }
  const byName = Object.fromEntries(eldritch.drugs.map((d) => [d.name, d]));
  assert.equal(byName['劣质防孕苦草'].effects[0].strength, 'light');
  assert.equal(byName['稀释事后苦水'].effects[0].strength, 'light');
  assert.equal(byName['残缺落胎毒汤'].effects[0].strength, 'light');
  assert.equal(byName['黑山羊丰饶圣乳'].effects[0].strength, 'strong');
  assert.equal(byName['巢穴固胎囊液'].effects[0].strength, 'strong');

  const zoo = getWorldPreset('post_apoc_zoo');
  assert.ok(zoo);
  assert.equal(zoo.races.includes('人类'), false, '后启示录动物园不含人类');
  assert.equal(zoo.races.some((r) => /^怪.+类$/.test(r)), false, '后启示录动物园不含怪X类');
  assert.equal(zoo.derivedTypes.includes('兽化'), false, '无人类不需要兽化');
  assert.ok(zoo.races.includes('河狸族') && zoo.races.includes('沙番族') && zoo.races.includes('冢雉族') && zoo.races.includes('本耶普'));

  const west = getWorldPreset('western_fantasy');
  const westDrugs = Object.fromEntries(west.drugs.map((d) => [d.name, d]));
  assert.equal(westDrugs['神殿丰饶圣水'].effects[0].strength, 'strong');
  assert.equal(westDrugs['教会护胎圣膏'].effects[0].strength, 'strong');
  assert.equal(westDrugs['女巫月光避孕茶'].effects[0].strength, 'light');
  assert.equal(westDrugs['暗巷落胎苦汤'].effects[0].strength, 'light');

  const realistic = getWorldPreset('realistic_modern');
  assert.ok(realistic);
  assert.equal(WORLD_PRESETS[0].id, 'realistic_modern', '现代写实应置顶为第一项');
  assert.equal(realistic.realisticWorld, true);
  assert.equal(getWorldPreset('western_fantasy').realisticWorld, false);
  assert.deepEqual(realistic.races, ['人类']);
  assert.deepEqual(realistic.derivedTypes, []);

  const historical = getWorldPreset('realistic_historical');
  assert.ok(historical);
  assert.equal(WORLD_PRESETS[1].id, 'realistic_historical', '古代写实／历史剧紧接现代写实之后');
  assert.equal(historical.realisticWorld, true);
  assert.equal(historical.reproductiveDrugs, false, '历史剧关闭生殖药物，民间偏方仅作迷信叙事');
  assert.deepEqual(historical.drugs, []);
  assert.equal(historical.reproductiveSettings.condomCapacity, 0);
  assert.equal(historical.reproductiveSettings.condomReliability, 0);
  assert.equal(historical.reproductiveSettings.pillReliability, 0);
  assert.equal(historical.reproductiveSettings.emergencyEffectiveness, 0);
  assert.equal(historical.reproductiveSettings.ovulationExtraEggsMax, 0);
  assert.deepEqual(applyDrugCatalogPreset([{ name: '旧药', description: '旧', effects: [{ effect: 'pill', strength: 'normal' }], days: 30 }], 'realistic_historical', { mode: 'replace' }), []);
});

test('套用生殖世界基准预设：只改 7 项世界科技与魔药上限，保留契合度、精方存量与滞育手感', () => {
  const custom = {
    condomCapacity: 50,
    condomReliability: 0.95,
    intimacyHalfLifeDays: 180,
    intimacyBaseline: 5,
    sireReserveHalfLifeHours: 24,
    sireReserveDrain: 0.25,
    diapauseRate: 0.5,
  };
  const eldritchRepro = applyReproductiveSettingsPreset(custom, 'eldritch_dungeon');
  assert.equal(eldritchRepro.condomReliability, 0.45);
  assert.equal(eldritchRepro.emergencyEffectiveness, 0.35);
  assert.equal(eldritchRepro.pillReliability, 0.6);
  assert.equal(eldritchRepro.ovulationExtraEggsMax, 5);
  assert.equal(eldritchRepro.twinningMaxMultiplier, 8);
  assert.equal(eldritchRepro.chimeraMaxMultiplier, 10);
  // 通用手感参数不被覆盖
  assert.equal(eldritchRepro.intimacyHalfLifeDays, 180);
  assert.equal(eldritchRepro.intimacyBaseline, 5);
  assert.equal(eldritchRepro.sireReserveHalfLifeHours, 24);
  assert.equal(eldritchRepro.sireReserveDrain, 0.25);
  assert.equal(eldritchRepro.diapauseRate, 0.5);

  const zooRepro = applyReproductiveSettingsPreset(custom, 'post_apoc_zoo');
  assert.equal(zooRepro.condomCapacity, 0);
  assert.equal(zooRepro.condomReliability, 0);
  assert.equal(zooRepro.diapauseRate, 0.5);
  assert.equal(applyReproductiveSettingsPreset(custom, 'nonexistent'), null);
});

test('套用与追加世界观名录预设：覆盖清掉旧项，追加保留现有勾选与自订物种并去重', () => {
  const initial = {
    version: RACE_CATALOG_SELECTION_VERSION,
    races: ['人类', '翼兔'],
    derivedTypes: ['血族'],
  };
  const replaced = applyRaceCatalogPreset(initial, 'eastern_xianxia', { mode: 'replace' });
  assert.equal(replaced.version, RACE_CATALOG_SELECTION_VERSION);
  assert.equal(replaced.races.includes('翼兔'), false);
  assert.ok(replaced.races.includes('华根蕴果') && replaced.races.includes('貔貅') && replaced.races.includes('镜灵'));
  assert.deepEqual(replaced.derivedTypes, ['修炼', '妖怪', '神祇', '器灵', '咒缚']);

  const appended = applyRaceCatalogPreset(initial, 'scifi_xeno', { mode: 'append' });
  assert.ok(appended.races.includes('翼兔'), '追加模式应保留既有自订物种');
  assert.ok(appended.races.includes('高维体') && appended.races.includes('反迷因体'));
  assert.equal(appended.races.filter((r) => r === '人类').length, 1, '重复种族应去重');
  assert.ok(appended.derivedTypes.includes('血族') && appended.derivedTypes.includes('星际'));
  assert.equal(applyRaceCatalogPreset(initial, 'nonexistent'), null);
});

test('套用与追加药单预设：可覆写、可追加并去重，且通过绑卡设定消毒', () => {
  const customDrug = [{ name: '自制灵液', description: '自订药。', effects: [{ effect: 'fertility', strength: 'strong' }], days: 3 }];
  const replaced = applyDrugCatalogPreset(customDrug, 'western_fantasy', { mode: 'replace' });
  assert.equal(replaced.some((d) => d.name === '自制灵液'), false);
  assert.ok(replaced.some((d) => d.name === '神殿净化圣水'));

  const appended = applyDrugCatalogPreset(customDrug, 'human_derived_abo', { mode: 'append' });
  assert.equal(appended[0].name, '自制灵液', '追加应保留既有自订药');
  assert.ok(appended.some((d) => d.name === '抑制剂'));
  assert.ok(appended.some((d) => d.name === '发情／易感诱导剂'));

  // 同名药再次追加不重复
  const appendedAgain = applyDrugCatalogPreset(appended, 'human_derived_abo', { mode: 'append' });
  assert.equal(appendedAgain.length, appended.length);

  // 角色卡绑定设定可完整保存整套预设
  const card = sanitizeCardSettings({
    version: 1,
    raceCatalogSelection: applyRaceCatalogPreset(null, 'monster_girl'),
    drugCatalog: applyDrugCatalogPreset(null, 'monster_girl'),
  });
  assert.equal(card.raceCatalogSelection.races.length, getWorldPreset('monster_girl').races.length);
  assert.equal(card.drugCatalog.length, getWorldPreset('monster_girl').drugs.length);
});

test('settings.html 具备世界观与药单快捷控件，且「同时套用对应药单」预设打勾', () => {
  const html = readFileSync(new URL('../settings.html', import.meta.url), 'utf8');
  for (const id of [
    'bs-bt-world-preset-select',
    'bs-bt-world-preset-apply',
    'bs-bt-world-preset-append',
    'bs-bt-race-catalog-clear-all',
    'bs-bt-world-preset-with-drugs',
    'bs-bt-drug-preset-select',
    'bs-bt-drug-preset-apply',
    'bs-bt-drug-preset-append',
  ]) {
    assert.ok(html.includes(`id="${id}"`), `settings.html 缺少 #${id}`);
  }
  assert.match(html, /id="bs-bt-world-preset-with-drugs"[^>]*checked/, '同时套用对应药单应预设打勾');
});

test('settings.html 系統頁與百科頁皆以 bs-bt-drawer 抽屜分組，紀錄上限移至系統頁', () => {
  const html = readFileSync(new URL('../settings.html', import.meta.url), 'utf8');
  const systemStart = html.indexOf('id="bs-bt-view-system"');
  const encyclopediaStart = html.indexOf('id="bs-bt-view-race-encyclopedia"');
  assert.ok(systemStart > 0 && encyclopediaStart > systemStart, 'settings.html 應包含系統與百科檢視');
  const systemSlice = html.slice(systemStart, html.indexOf('</section>', systemStart));
  const encSlice = html.slice(encyclopediaStart, html.indexOf('</section>', encyclopediaStart));

  assert.ok(systemSlice.includes('id="bs-bt-record-limit-controls"'), '紀錄提示詞上限控制項應在系統頁內');
  assert.ok(!encSlice.includes('id="bs-bt-record-limit-controls"'), '紀錄提示詞上限不應出現在百科頁');
  assert.ok((systemSlice.match(/class="bs-bt-drawer\b/g) || []).length >= 6, '系統頁應有至少 6 個摺疊抽屜');
  assert.ok((encSlice.match(/class="bs-bt-drawer\b/g) || []).length >= 8, '百科頁應有至少 8 個摺疊抽屜');
});
