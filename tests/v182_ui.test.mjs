import test from 'node:test';
import * as eggApi from '../scripts/egg_incubation.js';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { buildVulvaParams, buildWombAppearance, getVulvaRacePreset } from '../scripts/vulva_params.js';
import { computeUterusLayout } from '../scripts/uterus_layout.js';
import { getSpermStorageDays } from '../scripts/sperm_store.js';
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
  assert.match(indexSrc, /待孵蛋 \$\{eggs\} 枚/);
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

test('199 族预览与剖面方向一致，储精能力按角色覆写，单侧 14、双侧 52', () => {
  const chat = createEmptyChatState();
  const ch = createDefaultFemaleState('A');
  chat.characters.A = ch;
  const base = ch.profile.base;
  const left = '鸟族 怪鸟类 仙鹤 夜枭 陆行鸟 企鹅族 杜鹃族 穹鹏族 蜂鸟 冢雉族 凤凰 八咫乌 原兽族 鸡蛇族 赛壬'.split(' ');
  const counts = [0, 0, 0];
  for (const race of ALL_BUILTIN_RACES) {
    base.race = race;
    const appearance = buildWombAppearance(ch);
    const side = left.includes(race) ? 'left' : ['鲛人', '腔棘鱼'].includes(race) ? 'right' : 'both';
    assert.equal(appearance.ovarySide, side, race);
    assert.equal(buildVulvaParams(chat, 'A')['ovary-side'], side, race);
    const layout = computeUterusLayout(ch.profile, { appearance });
    counts[layout.spermStore ? (side === 'both' ? 2 : 1) : 0]++;
  }
  assert.deepEqual(counts, [133, 14, 52]);
  Object.assign(base, { race: '人类x企鹅族', bloodline: { 人类: 0.3, 企鹅族: 0.7 }, spermStorageDays: 0 });
  assert.equal(buildWombAppearance(ch).ovarySide, 'left');
  assert.equal(computeUterusLayout(ch.profile).spermStore, null);
  Object.assign(base, { race: '腔棘鱼', bloodline: null, spermStorageDays: 30 });
  assert.equal(buildWombAppearance(ch).ovarySide, 'right');
  assert.ok(computeUterusLayout(ch.profile).spermStore);
});

test('八族半衰期与旧名相容，外观预设落在绘图器支持的范围', () => {
  for (const [race, days] of Object.entries({
    海蛞蝓族: 30, 斯库拉: 90, 绒虫族: 180, 羽蛇: 120,
    海德拉: 365, 西方龙: 730, 渊蛟族: 1095, 东方龙: 1825, 不死民: 30,
  })) assert.equal(getSpermStorageDays({ base: { race } }), days, race);
  for (const race of ALL_BUILTIN_RACES) {
    const preset = getVulvaRacePreset(race);
    assert.ok(['oval', 'slender', 'broad', 'shield'].includes(preset['outlet-body']), race);
    assert.ok(['round', 'transverse', 'longitudinal', 'pore'].includes(preset['outlet-shape']), race);
    assert.ok(['rounded', 'glans', 'tapered', 'flared', 'flower', 'valves', 'hyena'].includes(preset['tube-tip']), race);
    assert.notEqual(preset['tube-texture'], 'ringed', race);
    assert.ok(!['seed', 'orb'].includes(preset.ovary), race);
  }
});

test('日常孵蛋请求明确指定接手者，身份不明时先选人，放下只传环境孵', () => {
  const start = indexSrc.indexOf('function updateEggRecipient(');
  const end = indexSrc.indexOf('function applyManualEggCare(', start);
  const quick = new Function('submitEggCare', indexSrc.slice(start, end) + 'return quickEggCare;')((ctx, args) => args);
  const picker = { hidden: true, querySelector: () => ({}) };
  const select = { value: '', selectedOptions: [{ dataset: { pouch: 'false' } }], closest: () => picker, focus() {} };
  const root = { dataset: { eggQuick: 'e2' }, querySelector: key => key === '[data-egg-picker]' ? picker : select };
  const click = (action, name1) => quick({ name1 }, { dataset: { eggQuickAction: action }, closest: () => root });
  assert.equal(click('self'), undefined);
  assert.equal(picker.hidden, false);
  assert.deepEqual(click('self', '甲'), { eggIds: ['e2'], site: 'brood', holder: '甲' });
  assert.equal(click('give', '甲'), undefined);
  select.value = '乙';
  select.selectedOptions[0].dataset.pouch = 'true';
  assert.deepEqual(click('pouch'), { eggIds: ['e2'], site: 'pouch', holder: '乙' });
  assert.deepEqual(click('down'), { eggIds: ['e2'], site: 'environment' });
});

test('携带时只调温不放下，从抱孵切换到环境孵才指定 site', () => {
  const start = indexSrc.indexOf('function applyManualEggCare(');
  const end = indexSrc.indexOf('function submitEggCare(', start);
  const apply = new Function('submitEggCare', indexSrc.slice(start, end) + 'return applyManualEggCare;')((ctx, args) => args);
  const drawer = {
    dataset: { currentSite: 'environment' },
    querySelector: key => ({ value: key.includes('site') ? 'environment' : key.includes('heat') ? 'hot' : '' }),
  };
  assert.deepEqual(apply({}, 'e1', drawer), { eggIds: ['e1'], heat: 'hot' });
  drawer.dataset.currentSite = 'brood';
  assert.deepEqual(apply({}, 'e1', drawer), { eggIds: ['e1'], site: 'environment', heat: 'hot' });
});


test('蛋卡感温跟随实际时钟、袋孵与破膜，不展示抽样结果', () => {
  const phase = new Function('eggApi', indexSrc.slice(indexSrc.indexOf('function eggThermalPhase('),
    indexSrc.indexOf('function buildHatchingEggView(')) + 'return eggThermalPhase;')(eggApi);
  const egg = { settledAtMinute: 100, incubatedDays: 0, hatchDays: 3, members: [{}, { sexRoll: 0 }] };
  assert.equal(phase(egg, 1539), 'before');
  assert.equal(phase(egg, 1540), 'during');
  assert.equal(phase(egg, 2980), 'after');
  egg.care = { site: 'pouch' };
  assert.equal(phase(egg, 820), 'during');
  assert.equal(phase(egg, 1540), 'after');
  assert.equal(phase({ ...egg, breach: true }, 820), 'after');
  assert.equal(phase({ ...egg, members: [{}] }, 820), null);
});

test('重复照护、设备与移巢无须报警，实际错误仍要提示', () => {
  const unchanged = new Function(indexSrc.slice(indexSrc.indexOf('function eggOperationUnchanged('),
    indexSrc.indexOf('function submitEggCare(')) + 'return eggOperationUnchanged;')();
  assert.equal(unchanged({ applied: true, unchanged: true }), true);
  assert.equal(unchanged({ applied: false, message: 'bsIncubateEgg skipped: 这些蛋已经是这样孵了。' }), true);
  assert.equal(unchanged({ applied: false, message: 'bsIncubateEgg skipped: 甲没有育儿袋' }), false);
  assert.equal(unchanged({ applied: true }), false);
});

test('重画比对初始表单，忽略宿主追加属性，保留焦点和位置但更新已改变的照护', () => {
  const code = indexSrc.slice(indexSrc.indexOf('const eggFormSelector ='), indexSrc.indexOf('function renderStatusPanel('));
  const box = { scrollHeight: 640, clientHeight: 200, scrollTop: 55 };
  const anchor = { parentElement: box, closest: () => true, focus() { this.focused = true; },
    getBoundingClientRect: () => ({ top: box.height - box.scrollTop }) };
  const { rememberEggForms, eggFormMarkup } = new Function('document', 'getComputedStyle',
    code + 'return { rememberEggForms, eggFormMarkup };')({ activeElement: anchor }, () => ({ overflowY: 'auto' }));
  const form = (id, markup) => {
    const node = { dataset: { eggManage: id }, tagName: 'DETAILS', open: false, outerHTML: markup,
      replaceWith(other) { this.reused = other; } };
    eggFormMarkup.set(node, markup);
    return node;
  };
  const first = form('a', 'brood');
  const second = form('b', 'environment');
  first.open = second.open = true;
  second.outerHTML += ' interactable tabindex';
  const content = { forms: [first, second], contains: node => node === anchor, querySelectorAll() { return this.forms; } };
  box.height = 120;
  const restore = rememberEggForms(content);
  box.height += 18;
  content.forms = [form('a', 'pouch'), form('b', 'environment')];
  restore();
  assert.equal(content.forms[0].reused, undefined);
  assert.equal(content.forms[0].open, true);
  assert.equal(content.forms[1].reused, second);
  assert.equal(anchor.focused, true);
  assert.equal(box.scrollTop, 73);
});

test('照护摘要按故事时间显示天、小时和分钟，袋孵不重复加速', () => {
  const render = new Function('escapeHtml', indexSrc.slice(indexSrc.indexOf('function formatEggCareDuration('),
    indexSrc.indexOf('function renderHatchingEggManageDrawer(')) + 'return renderEggCareHistory;')(String);
  const html = render({ incubation: { caregivers: [
    { name: '甲', broodMinutes: 1501, pouchMinutes: 2880 }, { name: '乙', broodMinutes: 59, pouchMinutes: 60 },
  ] } });
  assert.match(html, /甲 · 抱孵 1 天 1 小时 1 分钟，袋孵 2 天/);
  assert.match(html, /乙 · 抱孵 59 分钟，袋孵 1 小时/);
});
