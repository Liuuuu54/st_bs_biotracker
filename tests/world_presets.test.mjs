// 世界观预设快捷（1.7.4）：9 组世界观名录＋配套药单完整度与套用／追加逻辑。
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { ALL_BUILTIN_RACES, DERIVED_TYPE_RACES, RACE_CATALOG_SELECTION_VERSION } from '../scripts/race_config.js';
import { normalizeDrugCatalog } from '../scripts/repro_effects.js';
import { sanitizeCardSettings } from '../scripts/card_settings.js';
import { WORLD_PRESETS, applyDrugCatalogPreset, applyRaceCatalogPreset, getWorldPreset } from '../scripts/world_presets.js';

test('9 组世界观预设全部有效：种族、衍生与药单无拼写错误、无丢弃、无重复', () => {
  assert.equal(WORLD_PRESETS.length, 9);
  const ids = new Set();
  const labels = new Set();
  for (const preset of WORLD_PRESETS) {
    assert.ok(preset.id && !ids.has(preset.id), `重复或空 id: ${preset.id}`);
    assert.ok(preset.label && !labels.has(preset.label), `重复或空 label: ${preset.label}`);
    ids.add(preset.id);
    labels.add(preset.label);
    assert.ok(preset.summary.length > 0, `${preset.id} 应有说明`);
    assert.ok(preset.races.length > 0, `${preset.id} 应至少含 1 个种族`);
    assert.ok(preset.derivedTypes.length > 0, `${preset.id} 应至少含 1 个衍生`);
    assert.ok(preset.drugs.length >= 8, `${preset.id} 应有配套药单`);
    assert.equal(new Set(preset.races).size, preset.races.length, `${preset.id} 种族不重复`);
    assert.equal(new Set(preset.derivedTypes).size, preset.derivedTypes.length, `${preset.id} 衍生不重复`);
    for (const race of preset.races) {
      assert.ok(ALL_BUILTIN_RACES.includes(race), `${preset.id} 含未收录种族：${race}`);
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
  }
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
