// 1.1.4、1.2.1 种族改名与繁简别名：旧名、繁体、简体与混写都对到同一个内置种族；旧存档一次改写成新名。
import assert from 'node:assert/strict';
import test from 'node:test';

import * as state from '../scripts/state.js';
import {
  ALL_BUILTIN_RACES,
  DERIVED_TYPE_RACES,
  RACE_RENAMES,
  canonicalizeRaceDescriptor,
  canonicalizeRaceName,
  getBaseDerivedTypeName,
  getBloodlineInfo,
  getRacePhysiologyProfile,
  normalizeRaceCatalogSelection,
  parseRaceDescriptor,
} from '../scripts/race_config.js';
import { toSimplifiedName, toTraditionalName } from '../scripts/race_names.js';

test('每个内置种族与衍生类型的繁体、简体写法都对到规范名', () => {
  for (const race of ALL_BUILTIN_RACES) {
    assert.equal(canonicalizeRaceName(race), race);
    assert.equal(canonicalizeRaceName(toTraditionalName(race)), race, `${race} 的繁体写法`);
    assert.equal(canonicalizeRaceName(toSimplifiedName(race)), race, `${race} 的简体写法`);
    assert.ok(getRacePhysiologyProfile(toTraditionalName(race)), `${race} 繁体写法应查得到参数`);
  }
  for (const type of DERIVED_TYPE_RACES) {
    assert.equal(getBaseDerivedTypeName(toTraditionalName(type)), type, `${type} 的繁体写法`);
    assert.equal(getBaseDerivedTypeName(toSimplifiedName(type)), type, `${type} 的简体写法`);
  }
  assert.equal(canonicalizeRaceName('星茧族'), '星繭族', '混写也认得');
});

test('旧名对到新名，保留装饰子项、衍生前缀与比例写法', () => {
  assert.equal(Object.keys(RACE_RENAMES).length, 29);
  assert.equal(canonicalizeRaceName('甲壳族'), '虾蟹族');
  assert.equal(canonicalizeRaceName('甲殼族'), '虾蟹族');
  assert.equal(canonicalizeRaceName('蚊族'), '蚊魔');
  assert.equal(canonicalizeRaceName('涅法雷姆'), '聂法雷姆');
  assert.equal(canonicalizeRaceName('奈非天'), '聂法雷姆');
  assert.equal(canonicalizeRaceName('不死民'), '长生民');
  assert.equal(canonicalizeRaceName('長生民'), '长生民');
  assert.equal(canonicalizeRaceName('伊斯之伟大种族'), '伊斯族');
  assert.equal(canonicalizeRaceName('伊斯之偉大種族'), '伊斯族');
  for (const [from, to] of Object.entries(RACE_RENAMES)) {
    assert.equal(canonicalizeRaceName(from), to);
    assert.equal(canonicalizeRaceName(toTraditionalName(from)), to, `${from} 的繁体旧名`);
    assert.ok(ALL_BUILTIN_RACES.includes(to));
    assert.equal(ALL_BUILTIN_RACES.includes(from), false);
  }
  assert.equal(canonicalizeRaceDescriptor('[吸血鬼-真祖]百足姬-赤x1/4蠍羅'), '[吸血鬼-真祖]百足氏-赤x1/4蝎罗氏');
  assert.equal(canonicalizeRaceDescriptor('[魔導]月兔族25%x狮鹫族75%'), '[魔导]月兔25%x狮鹫75%');
  assert.equal(canonicalizeRaceDescriptor('自订族x鳥人'), '自订族x鸟族', '自订种族原样保留');
  assert.equal(canonicalizeRaceDescriptor('獨居蟲族-蛾x社會蟲族'), '独居虫人-蛾x群居虫人');
  assert.equal(canonicalizeRaceName('植物亞人'), '爱那温', '植物亚人改指花中少女');
  assert.equal(canonicalizeRaceName('真菌亚人'), '真菌亚人', '真菌亚人没有亚人可接，当自订种族');
  assert.deepEqual(parseRaceDescriptor('精灵25%x月兔族75%'), { race: '精灵x月兔', derivedType: null, bloodline: { 精灵: 0.25, 月兔: 0.75 } });
});

test('旧名的血统比例不会被丢弃成均分', () => {
  assert.deepEqual(getBloodlineInfo('月兔族x人类', { 月兔族: 0.25, 人类: 0.75 }), {
    bloodline: { 月兔: 0.25, 人类: 0.75 },
    bloodlineSource: 'explicit',
  });
});

test('名录勾选的旧名与繁体写法一并收敛', () => {
  assert.deepEqual(
    normalizeRaceCatalogSelection({ version: 2, races: ['百足姬', '蛙人', '貓又', '猫又'], derivedTypes: ['咒縛', '咒缚'] }),
    { version: 2, races: ['百足氏', '蛙族', '貓又'], derivedTypes: ['咒缚'] },
  );
});

test('v6 存档迁移：角色、精液、胎儿、孩子与快照里的旧名都改写成新名', () => {
  const ctx = { chatId: 'rename-v7', chat: [], extensionSettings: {}, saveSettingsDebounced() {} };
  const settings = state.getSettings(ctx);
  const chatState = state.createEmptyChatState();
  const character = state.createDefaultFemaleState('兔娘');
  character.initialized = true;
  character.profile.base.race = '月兔族x人类';
  character.profile.base.bloodline = { 月兔族: 0.5, 人类: 0.5 };
  character.profile.base.sperms = [{ male: '蛙', race: '蛙人', bloodline: { 蛙人: 1 }, value: 10 }];
  character.profile.pregnant.fetuses = [{ embryoId: 1, race: '月兔族x蛙人', fatherRace: '[魔導]蛙人', bloodline: { 月兔族: 0.25, 人类: 0.25, 蛙人: 0.5 }, fatherBloodline: { 蛙人: 1 } }];
  character.profile.children = [{ name: '小鳥', race: '鳥人-鹰', fathers: '鳥人', bloodline: { '鳥人-鹰': 1 } }];
  chatState.characters['兔娘'] = character;
  chatState.schemaVersion = 6;
  state.recordChatStateSnapshot(ctx, chatState, { reason: 'legacy' });
  settings.chatStates['rename-v7'] = chatState;

  const migrated = state.getChatState(ctx, settings);
  assert.equal(migrated.schemaVersion, 28);
  const profile = migrated.characters['兔娘'].profile;
  assert.equal(profile.base.race, '月兔x人类');
  assert.deepEqual(profile.base.bloodline, { 月兔: 0.5, 人类: 0.5 });
  assert.equal(profile.base.sperms[0].race, '蛙族');
  assert.deepEqual(profile.base.sperms[0].bloodline, { 蛙族: 1 });
  assert.equal(profile.pregnant.fetuses[0].race, '月兔x蛙族');
  assert.equal(profile.pregnant.fetuses[0].fatherRace, '[魔导]蛙族');
  assert.deepEqual(profile.pregnant.fetuses[0].fatherBloodline, { 蛙族: 1 });
  assert.equal(profile.children[0].race, '鸟族-鹰');
  assert.equal(profile.children[0].fathers, '鳥人', '人名不动，只改种族栏位');

  state.restoreChatStateFromSnapshot(migrated, migrated.snapshots[0]);
  assert.equal(migrated.characters['兔娘'].profile.base.race, '月兔x人类', '回溯快照也已改名');
});

test('v9 存档迁移：植物族、真菌族、虫族的旧名在角色、精方档案与快照里改写成新名', () => {
  const ctx = { chatId: 'rename-v10', chat: [], extensionSettings: {}, saveSettingsDebounced() {} };
  const settings = state.getSettings(ctx);
  const chatState = state.createEmptyChatState();
  const character = state.createDefaultFemaleState('希尔瓦');
  character.initialized = true;
  character.profile.base.race = '植物族x人类';
  character.profile.base.bloodline = { 植物族: 0.5, 人类: 0.5 };
  character.profile.base.sperms = [{ male: '工蜂', race: '社会虫族', bloodline: { 社会虫族: 1 }, value: 10 }];
  character.profile.children = [{ name: '孢子', race: '真菌族', fathers: '菇菇', fatherRace: '独居虫族-蛾' }];
  chatState.characters['希尔瓦'] = character;
  chatState.sires['蛾先生'] = { race: '独居虫族-蛾', bloodline: { 独居虫族: 1 } };
  chatState.schemaVersion = 9;
  state.recordChatStateSnapshot(ctx, chatState, { reason: 'legacy' });
  settings.chatStates['rename-v10'] = chatState;

  const migrated = state.getChatState(ctx, settings);
  assert.equal(migrated.schemaVersion, 28);
  const profile = migrated.characters['希尔瓦'].profile;
  assert.equal(profile.base.race, '怪植类x人类');
  assert.deepEqual(profile.base.bloodline, { 怪植类: 0.5, 人类: 0.5 });
  assert.equal(profile.base.sperms[0].race, '群居虫人');
  // 真菌族在 1.2.1 改名怪菌类，1.4.1 再改名怪蕈类：一路对到最新的名字
  assert.equal(profile.children[0].race, '怪蕈类');
  assert.equal(profile.children[0].fatherRace, '独居虫人-蛾');
  assert.equal(migrated.sires['蛾先生'].race, '独居虫人-蛾');

  state.restoreChatStateFromSnapshot(migrated, migrated.snapshots[0]);
  assert.equal(migrated.characters['希尔瓦'].profile.base.race, '怪植类x人类', '回溯快照也已改名');
  assert.equal(migrated.sires['蛾先生'].race, '独居虫人-蛾', '快照里的精方档案也已改名');
});

test('v15 存档迁移：怪菌类改名怪蕈类，角色、精方档案与快照一并改写', () => {
  const ctx = { chatId: 'rename-v16', chat: [], extensionSettings: {}, saveSettingsDebounced() {} };
  const settings = state.getSettings(ctx);
  const chatState = state.createEmptyChatState();
  const character = state.createDefaultFemaleState('菇娘');
  character.initialized = true;
  character.profile.base.race = '怪菌类-寄生菇x人类';
  character.profile.base.bloodline = { '怪菌类-寄生菇': 0.5, 人类: 0.5 };
  character.profile.children = [{ name: '孢子', race: '怪菌類', fathers: '菇菇', fatherRace: '怪菌类' }];
  chatState.characters['菇娘'] = character;
  chatState.sires['菇菇'] = { race: '怪菌类', bloodline: { 怪菌类: 1 } };
  chatState.schemaVersion = 15;
  state.recordChatStateSnapshot(ctx, chatState, { reason: 'legacy' });
  settings.chatStates['rename-v16'] = chatState;

  const migrated = state.getChatState(ctx, settings);
  assert.equal(migrated.schemaVersion, 28);
  const profile = migrated.characters['菇娘'].profile;
  assert.equal(profile.base.race, '怪蕈类-寄生菇x人类');
  assert.deepEqual(profile.base.bloodline, { '怪蕈类-寄生菇': 0.5, 人类: 0.5 });
  assert.equal(profile.children[0].race, '怪蕈类');
  assert.equal(profile.children[0].fatherRace, '怪蕈类');
  assert.equal(migrated.sires['菇菇'].race, '怪蕈类');
  state.restoreChatStateFromSnapshot(migrated, migrated.snapshots[0]);
  assert.equal(migrated.characters['菇娘'].profile.base.race, '怪蕈类-寄生菇x人类', '回溯快照也已改名');
});

test('v22 存档迁移：1.7.4 改名（心魇→图帕、华根蕴桃→华根蕴果、熊人族→乌尔萨、鼠人→啮齿族、夺心魔→触手怪）', () => {
  const ctx = { chatId: 'rename-v23', chat: [], extensionSettings: {}, saveSettingsDebounced() {} };
  const settings = state.getSettings(ctx);
  const chatState = state.createEmptyChatState();
  const character = state.createDefaultFemaleState('桃桃');
  character.initialized = true;
  character.profile.base.race = '华根蕴桃x熊人族';
  character.profile.base.bloodline = { 华根蕴桃: 0.5, 熊人族: 0.5 };
  character.profile.children = [
    { name: '念念', race: '心魇', fathers: '鼠王', fatherRace: '鼠人' },
    { name: '小触', race: '夺心魔', fathers: '无', fatherRace: '夺心魔' },
  ];
  chatState.characters['桃桃'] = character;
  chatState.sires['鼠王'] = { race: '鼠人', bloodline: { 鼠人: 1 } };
  chatState.schemaVersion = 22;
  state.recordChatStateSnapshot(ctx, chatState, { reason: 'legacy' });
  settings.chatStates['rename-v23'] = chatState;

  const migrated = state.getChatState(ctx, settings);
  assert.equal(migrated.schemaVersion, 28);
  const profile = migrated.characters['桃桃'].profile;
  assert.equal(profile.base.race, '华根蕴果x乌尔萨');
  assert.deepEqual(profile.base.bloodline, { 华根蕴果: 0.5, 乌尔萨: 0.5 });
  assert.equal(profile.children[0].race, '图帕');
  assert.equal(profile.children[0].fatherRace, '啮齿族');
  assert.equal(profile.children[1].race, '触手怪');
  assert.equal(migrated.sires['鼠王'].race, '啮齿族');
  state.restoreChatStateFromSnapshot(migrated, migrated.snapshots[0]);
  assert.equal(migrated.characters['桃桃'].profile.base.race, '华根蕴果x乌尔萨', '回溯快照也已改名');
  assert.equal(migrated.sires['鼠王'].race, '啮齿族', '快照里的精方档案也已改名');
});

test('v23 存档迁移：三巨兽改名（比蒙族→洪兽族、雷鸟→穹鹏族、利维亚桑族→渊蛟族）', () => {
  const ctx = { chatId: 'rename-v24', chat: [], extensionSettings: {}, saveSettingsDebounced() {} };
  const settings = state.getSettings(ctx);
  const chatState = state.createEmptyChatState();
  const character = state.createDefaultFemaleState('沧浪');
  character.initialized = true;
  character.profile.base.race = '利维亚桑族x比蒙族';
  character.profile.base.bloodline = { 利维亚桑族: 0.5, 比蒙族: 0.5 };
  character.profile.children = [
    { name: '翼鸣', race: '雷鸟', fathers: '苍岚', fatherRace: '雷鸟' },
  ];
  chatState.characters['沧浪'] = character;
  chatState.sires['苍岚'] = { race: '雷鸟', bloodline: { 雷鸟: 1 } };
  chatState.schemaVersion = 23;
  state.recordChatStateSnapshot(ctx, chatState, { reason: 'legacy-v23' });
  settings.chatStates['rename-v24'] = chatState;

  const migrated = state.getChatState(ctx, settings);
  assert.equal(migrated.schemaVersion, 28);
  const profile = migrated.characters['沧浪'].profile;
  assert.equal(profile.base.race, '渊蛟族x洪兽族');
  assert.deepEqual(profile.base.bloodline, { 渊蛟族: 0.5, 洪兽族: 0.5 });
  assert.equal(profile.children[0].race, '穹鹏族');
  assert.equal(profile.children[0].fatherRace, '穹鹏族');
  assert.equal(migrated.sires['苍岚'].race, '穹鹏族');
  state.restoreChatStateFromSnapshot(migrated, migrated.snapshots[0]);
  assert.equal(migrated.characters['沧浪'].profile.base.race, '渊蛟族x洪兽族', '回溯快照也已改名');
  assert.equal(migrated.sires['苍岚'].race, '穹鹏族', '快照里的精方档案也已改名');
});
