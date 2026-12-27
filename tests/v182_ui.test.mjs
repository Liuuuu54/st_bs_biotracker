import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { ALL_BUILTIN_RACES, getRacePhysiologyProfile } from '../scripts/race_config.js';
import { buildRaceTraitTags, renderRaceSheetHtml } from '../scripts/encyclopedia_sheet.js';
import { buildLineageGraph } from '../scripts/lineage.js';
import { buildLineageView } from '../scripts/lineage_view.js';
import { createDefaultFemaleState, createEmptyChatState } from '../scripts/state.js';
import { drawGenderIcon } from '../scripts/uterus_render.js';

const ROOT = resolve(import.meta.dirname, '..');
const indexSrc = readFileSync(resolve(ROOT, 'index.js'), 'utf8');
const styleSrc = readFileSync(resolve(ROOT, 'style.css'), 'utf8');
const settingsHtml = readFileSync(resolve(ROOT, 'settings.html'), 'utf8');

const EXPECTED_16_TSD_RACES = [
  '龟族', '冢雉族', '怪爬虫类', '蜥蜴人', '鳄族', '怪鱼类',
  '渊蛟族', '避役族', '鱼人', '人鱼', '鲛人', '蝾螈族', '蛙族', '河童', '本耶普', '宝石人',
];

test('百科资料卡：199 族均可渲染，且恰好 16 族标注感温性别（TSD）', () => {
  const allRaces = ALL_BUILTIN_RACES;
  assert.equal(allRaces.length, 199);

  const tsdFound = [];
  for (const race of allRaces) {
    const tags = buildRaceTraitTags(race);
    const html = renderRaceSheetHtml(race);
    assert.ok(html.length > 100, `${race} 百科资料卡渲染过短`);
    if (tags.includes('感温性别')) {
      tsdFound.push(race);
      assert.match(html, /感温性别/, `${race} 百科正文应含感温性别列`);
    }
  }
  assert.deepEqual([...tsdFound].sort(), [...EXPECTED_16_TSD_RACES].sort());

  // 蛙族不再是雌雄同体，改为 50 性别比 + 感温性别
  assert.equal(getRacePhysiologyProfile('蛙族').genderRatio, 50);
  assert.ok(!buildRaceTraitTags('蛙族').includes('雌雄同体'));
  assert.ok(buildRaceTraitTags('蛙族').includes('感温性别'));

  // 本耶普与宝石人百科简介含感温设定说明
  assert.match(renderRaceSheetHtml('本耶普'), /温度|感温/);
  assert.match(renderRaceSheetHtml('宝石人'), /温度|感温/);
});

test('族谱资料图与视图：透传 child.incubation 与 child.secrecy 供详情栏展示', () => {
  const chatState = createEmptyChatState();
  const mother = createDefaultFemaleState('泽鳞');
  mother.initialized = true;
  mother.profile.base.race = '鳄族';
  mother.profile.children = [
    {
      id: 'c-inc-1',
      name: '青牙',
      race: '鳄族',
      gender: '女',
      fathers: '凯',
      fatherRace: '人类',
      age: 1,
      incubation: {
        caregivers: [{ name: '泽鳞', broodDays: 20, pouchDays: 0 }, { name: '阿米特', broodDays: 0, pouchDays: 10 }],
        hatchedBy: '泽鳞',
        partial: true,
      },
      secrecy: { knownBy: ['索菲亚'] },
    },
  ];
  chatState.characters['泽鳞'] = mother;

  const graph = buildLineageGraph(chatState);
  const childNode = graph.nodes.find((node) => node.name === '青牙');
  assert.ok(childNode);
  assert.equal(childNode.incubation.hatchedBy, '泽鳞');
  assert.equal(childNode.incubation.caregivers.length, 2);
  assert.deepEqual(childNode.secrecy, { knownBy: ['索菲亚'] });

  const view = buildLineageView(chatState, '泽鳞');
  const viewChild = view.nodes.find((node) => node.name === '青牙');
  assert.ok(viewChild);
  assert.equal(viewChild.incubation.partial, true);
  assert.deepEqual(viewChild.secrecy, { knownBy: ['索菲亚'] });
});

test('uterus_render.drawGenderIcon：未定性别绘制问号像素图（与未分化一致，不落回无性别符号）', () => {
  const capturePixels = (gender) => {
    const rects = [];
    const mockCanvas = {
      width: 8,
      height: 8,
      getContext: () => ({
        fillStyle: '',
        clearRect() {},
        fillRect(x, y, w, h) { rects.push(`${x},${y},${w},${h}`); },
      }),
    };
    drawGenderIcon(mockCanvas, gender);
    return rects;
  };
  const undetermined = capturePixels('未定');
  const undifferentiated = capturePixels('未分化');
  const none = capturePixels('无');
  assert.deepEqual(undetermined, undifferentiated);
  assert.notDeepEqual(undetermined, none);
});

test('v1.8.2 前端契约：衣柜四维、两条孕肚量表、保暖/掀解胶囊、环境温度、孵蛋巢穴与生命周期挂钩', () => {
  // 1. 衣柜四维与两条量表
  assert.match(indexSrc, /WARDROBE_DIMENSION_LABELS = Object\.freeze\(\{ masking: '藏肚', capacity: '容身', warmth: '保暖', access: '掀解' \}\)/);
  assert.match(indexSrc, /PREGFIT_DIM_LABELS = Object\.freeze\(\{ masking: '藏肚', capacity: '合身' \}\)/);
  assert.match(indexSrc, /function normalizeWardrobeCategoryKey\(category\)[\s\S]*?if \(key === 'support'\) return 'waist'/);
  assert.match(indexSrc, /function renderOutfitClimateCapsules\(/);
  assert.match(indexSrc, /toolsApi\.describeOutfitClimate/);
  assert.match(settingsHtml, /waist 腰腹带/);

  // 2. 角色与精方环境温度切换，经正式工具入口 bsUpdateCharacterStatus
  assert.match(indexSrc, /function renderEnvHeatControl\(/);
  assert.match(indexSrc, /function applyEnvHeatChange\(/);
  assert.match(indexSrc, /name: 'bsUpdateCharacterStatus'/);
  assert.match(indexSrc, /renderEnvHeatControl\('female'/);
  assert.match(indexSrc, /renderEnvHeatControl\('sire'/);

  // 3. 孵蛋、巢穴管理、三级修壳、移巢换卵、知情权限与袋内蛋数
  assert.match(indexSrc, /function renderNestManagerSection\(/);
  assert.match(indexSrc, /toolsApi\.createNest/);
  assert.match(indexSrc, /toolsApi\.renameNest/);
  assert.match(indexSrc, /toolsApi\.removeNest/);
  assert.match(indexSrc, /toolsApi\.setNestDevice/);
  assert.match(indexSrc, /toolsApi\.setEggAwareness/);
  assert.match(indexSrc, /name: 'bsTransferEgg'/);
  assert.match(indexSrc, /data-egg-repair="slight"/);
  assert.match(indexSrc, /data-egg-repair="significant"/);
  assert.match(indexSrc, /data-egg-repair="severe"/);
  assert.match(indexSrc, /袋内待孵蛋/);
  assert.match(indexSrc, /eggApi\.getThermalPhase/);
  assert.match(indexSrc, /function describeChildIncubation\(/);

  // 4. 生命周期挂钩（删除前先 removePersonFromEggs；历法与衣柜开关包 withThermalSettlement）
  const unregStart = indexSrc.indexOf('async function unregisterCharacter(');
  const unregSlice = indexSrc.slice(unregStart, unregStart + 700);
  const removeEggIdx = unregSlice.indexOf('toolsApi.removePersonFromEggs(chatState, name)');
  const deleteCharIdx = unregSlice.indexOf('delete chatState.characters[name]');
  assert.ok(removeEggIdx > 0 && deleteCharIdx > removeEggIdx, 'unregisterCharacter 必须在 delete 之前调用 removePersonFromEggs');

  const delSireStart = indexSrc.indexOf('function deleteFullStateSire(');
  const delSireSlice = indexSrc.slice(delSireStart, delSireStart + 400);
  assert.ok(delSireSlice.indexOf('removePersonFromEggs') > 0 && delSireSlice.indexOf('removePersonFromEggs') < delSireSlice.indexOf('deleteSireRecord'), 'deleteFullStateSire 必须在删除精方前调用 removePersonFromEggs');

  assert.match(indexSrc, /function runWithThermalSettlement\(/);
  assert.match(indexSrc, /toolsApi\.withThermalSettlement/);

  // 5. 样式兼容主题变量
  assert.match(styleSrc, /\.bs-bt-climate-capsules/);
  assert.match(styleSrc, /\.bs-bt-env-heat-group/);
  assert.match(styleSrc, /\.bs-bt-egg-manage/);
  assert.match(styleSrc, /\.bs-bt-nest-manager/);
});
