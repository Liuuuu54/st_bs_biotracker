import assert from 'node:assert/strict';
import test from 'node:test';

import * as state from '../scripts/state.js';
import { applyToolCall } from '../scripts/tools.js';
import {
  ALL_BUILTIN_RACES,
  RACE_INHERITANCE_MODES,
  deriveFetusRace,
  getFetusInheritanceTag,
  getEmbryoTypeByRace,
  getRaceInheritanceMode,
  getRacePhysiologyProfile,
  setRacePhysiologyOverrides,
} from '../scripts/race_config.js';

function makeHost(name, race) {
  return {
    name,
    initialized: true,
    profile: {
      base: { stage: '卵泡期', days: 0, race, vitality: 100 },
      pregnant: { fetuses: [], fetusesCount: 0 },
      bio: {}, immune: {}, metabolism: {}, children: [], notify: {},
    },
  };
}

test('内建名录共 199 个物种，新增种族进入正确胚胎分组', () => {
  assert.equal(ALL_BUILTIN_RACES.length, 199);
  assert.equal(ALL_BUILTIN_RACES.filter((race) => race !== '人类').length, 198);
  const groupCounts = {};
  for (const race of ALL_BUILTIN_RACES) groupCounts[getEmbryoTypeByRace(race)] = (groupCounts[getEmbryoTypeByRace(race)] || 0) + 1;
  assert.deepEqual(groupCounts, { 胎生: 50, 卵生: 50, 卵胎生: 33, 胎转卵生: 33, 不定型: 33 });
  const expected = {
    卡玛佐兹: '胎生',
    乌尔萨: '胎生',
    夢貘: '胎生',
    洪兽族: '胎生',
    尼米亚族: '胎生',
    鲸豚族: '胎生',
    山魈: '胎生',
    棘甲族: '胎生',
    玛坦戈: '卵生',
    原兽族: '卵生',
    蜻蛉族: '卵生',
    陆行鸟: '卵生',
    企鹅族: '卵生',
    禾灵: '卵生',
    脉望: '卵生',
    杜鹃族: '卵生',
    穹鹏族: '卵生',
    双生螳螂: '卵胎生',
    棘皮族: '卵胎生',
    圣甲虫: '胎转卵生',
    帝江: '胎转卵生',
    灰人: '不定型',
    宁芙: '不定型',
    卓尔: '胎生',
    米诺陶族: '胎生',
    魔族: '胎生',
    蝎罗: '卵胎生',
    拜亚基: '卵生',
    海德拉: '胎转卵生',
    华根蕴果: '卵胎生',
    灯笼鱼族: '卵胎生',
    景天族: '胎转卵生',
    鸡蛇族: '卵生',
    妖精: '胎转卵生',
    蜃族: '卵胎生',
    避役族: '卵胎生',
    渊蛟族: '卵胎生',
    金蝉族: '胎转卵生',
    貔貅: '胎转卵生',
    卡邦克尔: '胎转卵生',
    核焰族: '不定型',
    图帕: '不定型',
    镜灵: '不定型',
    律灵: '不定型',
    反迷因体: '不定型',
    高维体: '不定型',
    怪兽类: '胎生',
    怪鸟类: '卵生',
    怪鱼类: '卵生',
    半人驼: '胎生',
    狛犬: '胎生',
    豕族: '胎生',
    飞棍: '卵生',
    蜂鸟: '卵生',
    腔棘鱼: '卵胎生',
    阳螺: '卵胎生',
    蜾捻族: '卵胎生',
    巴洛美兹: '胎转卵生',
    摩羯: '胎转卵生',
    伊斯族: '卵生',
    廷达洛斯猎犬: '不定型',
    三目族: '胎生',
    翼人: '胎生',
    沙番族: '胎生',
    河狸族: '胎生',
    蚊魔: '卵生',
    足具虫族: '卵生',
    蚯蚓族: '卵生',
    冢雉族: '卵生',
    独眼族: '胎生',
    阿修罗: '胎生',
    侏儒: '胎生',
    树懒族: '胎生',
    臭鼬族: '胎生',
    树妖: '卵生',
    蝗魔: '卵生',
    长生民: '卵生',
    鳄族: '卵生',
    鲎族: '卵生',
    寄木族: '卵胎生',
    海蝶族: '卵胎生',
    曼德拉草: '卵胎生',
    聂法雷姆: '胎转卵生',
    獬豸: '胎转卵生',
    阿米特: '胎转卵生',
    幽魂: '不定型',
    星之彩: '不定型',
    布妖: '不定型',
    本耶普: '卵胎生',
    单卡拉比族: '卵胎生',
    卡律布狄斯: '卵胎生',
    凯尔派: '胎转卵生',
    独角兔: '胎转卵生',
    八咫乌: '胎转卵生',
    太岁: '不定型',
    黑森幼体: '不定型',
    飞天水螅: '不定型',
    星繭族: '胎转卵生',
    夢魔: '不定型',
    西方龙: '胎转卵生',
    东方龙: '胎转卵生',
    巨魔: '胎生',
    化狸: '胎生',
    爱那温: '卵生',
    怪爬虫类: '卵生',
    鲛人: '卵胎生',
    炉蚜: '卵胎生',
    蝇魔: '卵胎生',
    独居虫人: '卵生',
    地狱犬: '胎生',
    啮齿族: '胎生',
    仙鹤: '卵生',
    夜枭: '卵生',
    恐龙族: '卵生',
    蜚蠊族: '卵胎生',
    枭熊: '胎转卵生',
    电子幽灵: '不定型',
    天马: '胎转卵生',
    烧瓶小人: '不定型',
    墨灵: '不定型',
    鬣狗族: '胎生',
    赛尔克族: '胎生',
    半人鹿: '胎生',
    修格斯: '不定型',
    绒虫族: '卵胎生',
    羽蛇: '胎转卵生',
    鵺: '胎转卵生',
    菌毒族: '不定型',
  };
  for (const [race, embryoType] of Object.entries(expected)) {
    assert.ok(getRacePhysiologyProfile(race), `${race} 应有完整生理参数`);
    assert.equal(getEmbryoTypeByRace(race), embryoType);
  }
  const beast = getRacePhysiologyProfile('怪兽类');
  const bird = getRacePhysiologyProfile('怪鸟类');
  const fish = getRacePhysiologyProfile('怪鱼类');
  const cocoon = getRacePhysiologyProfile('星繭族');
  assert.deepEqual(
    [beast.gestationSpeciesSpeed, beast.orgasmOvulationAmount, beast.identicalProbability],
    [2, 3, 1],
    '怪兽类应采用现实哺乳动物的折衷值',
  );
  assert.deepEqual(
    [bird.gestationSpeciesSpeed, bird.orgasmOvulationAmount, bird.identicalProbability],
    [20, 3, 1],
    '怪鸟类应短孕并以多卵表现窝产',
  );
  assert.deepEqual(
    [fish.gestationSpeciesSpeed, fish.orgasmOvulationAmount, fish.identicalProbability],
    [8, 8, 0],
    '怪鱼类应多产而非沿用鱼人的长孕少产',
  );
  assert.equal(cocoon.gestationSpeciesSpeed, 0.667, '星繭族孕期约为人类的 1.5 倍（60 周）');
  assert.deepEqual(
    [cocoon.birthDifficulty, cocoon.breedTolerance, cocoon.impregnationDifficulty, cocoon.orgasmOvulationAmount, cocoon.identicalProbability, cocoon.genderRatio],
    [3, 0.25, 2, 0, 0, 0],
    '星繭族是虫族里的精灵：难产、承载极低、难受孕、单胎且纯雌',
  );
  const westernDragon = getRacePhysiologyProfile('西方龙');
  const easternDragon = getRacePhysiologyProfile('东方龙');
  assert.deepEqual(
    [westernDragon.impregnationDifficulty, westernDragon.orgasmOvulationAmount, westernDragon.breedTolerance],
    [2, 2, 3],
    '西方龙应较高产、易受精且高承载',
  );
  assert.deepEqual(
    [easternDragon.impregnationDifficulty, easternDragon.orgasmOvulationAmount, easternDragon.breedTolerance],
    [5, 0, 1 / 3],
    '东方龙应低产、难受精且低承载',
  );
  assert.equal(getRacePhysiologyProfile('白泽').breedTolerance, 0.4, '白泽承载耐受应提升至 0.4');
  assert.equal(getRacePhysiologyProfile('伊斯族').genderRatio, -1, '伊斯族无性');
  assert.equal(getRacePhysiologyProfile('伊斯族').gestationSpeciesSpeed, 1.2, '伊斯族改为卵生，孕速 1.2（约 233 天）');
  assert.equal(getRacePhysiologyProfile('修格斯').gestationSpeciesSpeed, 1, '修格斯改为不定型，孕速 1（280 天）');
  assert.equal(getRacePhysiologyProfile('狛犬').dormancyDays, 344, '狛犬一年一季（21+344=365）');
  assert.equal(getRacePhysiologyProfile('豕族').gestationSpeciesSpeed, 2.45, '豕族约 114 天');
  assert.equal(getRacePhysiologyProfile('腔棘鱼').gestationSpeciesSpeed, 0.15, '腔棘鱼约 5 年');
});

test('二十五个雄核与二十五个雌核种族配置完整（普通 149）', () => {
  const paternal = ['哥布林', '深潜者', '海马族', '怪兽类', '怪鸟类', '怪鱼类', '拜亚基', '月兔族', '鸡蛇族', '沙虫族', '巨魔', '怪虫类', '怪爬虫类', '玛坦戈', '蜻蛉族', '陆行鸟', '禾灵', '镜灵', '本耶普', '卡律布狄斯', '凯尔派', '廷达洛斯猎犬', '蝗魔', '獬豸', '幽魂'];
  const maternal = ['媚魔', '夢魔', '图帕', '星繭族', '群居虫人', '梅杜莎', '华根蕴果', '核焰族', '爱那温', '赛壬', '炉蚜', '阿拉克涅', '斯库拉', '鬣狗族', '宁芙', '杜鹃族', '灯笼鱼族', '景天族', '蜾捻族', '黑森幼体', '蚊魔', '阳螺', '树妖', '寄木族', '曼德拉草'];
  for (const race of paternal) {
    assert.equal(getRaceInheritanceMode(race), RACE_INHERITANCE_MODES.PATERNAL, race);
  }
  for (const race of maternal) {
    assert.equal(getRaceInheritanceMode(race), RACE_INHERITANCE_MODES.MATERNAL, race);
  }
  assert.equal(
    ALL_BUILTIN_RACES.filter((race) => getRaceInheritanceMode(race) === RACE_INHERITANCE_MODES.PATERNAL).length,
    25,
  );
  assert.equal(
    ALL_BUILTIN_RACES.filter((race) => getRaceInheritanceMode(race) === RACE_INHERITANCE_MODES.MATERNAL).length,
    25,
  );
  assert.equal(
    ALL_BUILTIN_RACES.filter((race) => getRaceInheritanceMode(race) === RACE_INHERITANCE_MODES.NORMAL).length,
    149,
  );
  for (const beastRace of ['飞天水螅', '廷达洛斯猎犬', '黑森幼体', '太岁']) {
    assert.equal(getRacePhysiologyProfile(beastRace).bodyPlan, 'beast', beastRace);
  }
  assert.equal(getRacePhysiologyProfile('本耶普').bodyPlan, 'hybrid', '本耶普为类拉米亚半人形');
  assert.equal(getRacePhysiologyProfile('飞棍').bodyPlan, 'humanoid', '飞棍为蜉蝣亚人');
});

test('精方与卵方核型依完整九格矩阵决定胎儿种族', () => {
  const cases = [
    ['一般 x 一般', '人类', '精灵', '精灵x人类'],
    ['精方雄核 x 卵方一般', '人类', '哥布林', '哥布林'],
    ['精方雌核 x 卵方一般', '人类', '媚魔', '人类'],
    ['精方一般 x 卵方雄核', '哥布林', '人类', '人类'],
    ['精方一般 x 卵方雌核', '媚魔', '人类', '媚魔'],
    ['雄核 x 雄核', '深潜者', '哥布林', '哥布林x深潜者'],
    ['雄核 x 雌核', '媚魔', '哥布林', '哥布林x媚魔'],
    ['雌核 x 雄核', '哥布林', '媚魔', '媚魔x哥布林'],
    ['雌核 x 雌核', '图帕', '媚魔', '媚魔x图帕'],
  ];
  for (const [label, eggRace, spermRace, expected] of cases) {
    assert.equal(deriveFetusRace(eggRace, spermRace), expected, label);
  }
});

test('只有单侧特殊核型会产生雄核或雌核胎儿标签', () => {
  assert.equal(getFetusInheritanceTag('人类', '哥布林'), 'androgenesis');
  assert.equal(getFetusInheritanceTag('哥布林', '人类'), 'androgenesis');
  assert.equal(getFetusInheritanceTag('人类', '媚魔'), 'gynogenesis');
  assert.equal(getFetusInheritanceTag('媚魔', '人类'), 'gynogenesis');
  assert.equal(getFetusInheritanceTag('人类', '精灵'), null);
  assert.equal(getFetusInheritanceTag('深潜者', '哥布林'), null);
  assert.equal(getFetusInheritanceTag('心魇', '媚魔'), null);
});

test('混血固定一般，装饰子项继承纯种核型，旧称不兼容', () => {
  assert.equal(getRaceInheritanceMode('哥布林x人类'), RACE_INHERITANCE_MODES.NORMAL);
  assert.equal(getRaceInheritanceMode('怪兽类-狼'), RACE_INHERITANCE_MODES.PATERNAL);
  assert.equal(getRaceInheritanceMode('[血族]怪兽类-狼'), RACE_INHERITANCE_MODES.PATERNAL);
  for (const oldName of ['龙族', '魅魔', '海龙人', '兽类-狼', '鸟类', '鱼类']) {
    assert.equal(getRaceInheritanceMode(oldName), RACE_INHERITANCE_MODES.NORMAL, oldName);
    assert.equal(getRacePhysiologyProfile(oldName), null, oldName);
  }
});

test('核型可由种族参数覆写且非法值会被忽略', () => {
  try {
    setRacePhysiologyOverrides({
      人类: { inheritanceMode: 'paternal' },
      精灵: { inheritanceMode: 'invalid' },
    });
    assert.equal(getRaceInheritanceMode('人类'), RACE_INHERITANCE_MODES.PATERNAL);
    assert.equal(getRaceInheritanceMode('精灵'), RACE_INHERITANCE_MODES.NORMAL);
  } finally {
    setRacePhysiologyOverrides({});
  }
});

test('植入胚胎按遗传卵方与精方核型计算，承载者不混入血统', () => {
  const maternalState = state.createEmptyChatState();
  maternalState.characters['人类宿主'] = makeHost('人类宿主', '人类');
  maternalState.characters['媚魔卵源'] = makeHost('媚魔卵源', '媚魔');
  applyToolCall(maternalState, {
    name: 'bsImplantEmbryo',
    arguments: { female: '人类宿主', provider: '媚魔卵源', fathers: '人类父亲', fatherRace: '人类' },
  });
  const maternalFetus = maternalState.characters['人类宿主'].profile.pregnant.fetuses[0];
  assert.equal(maternalFetus.race, '媚魔');
  assert.deepEqual(maternalFetus.tags, ['gynogenesis']);
  assert.equal(maternalState.characters['人类宿主'].profile.visualCue.type, 'surrogacy');

  const paternalState = state.createEmptyChatState();
  paternalState.characters['精灵宿主'] = makeHost('精灵宿主', '精灵');
  paternalState.characters['人类卵源'] = makeHost('人类卵源', '人类');
  applyToolCall(paternalState, {
    name: 'bsImplantEmbryo',
    arguments: { female: '精灵宿主', provider: '人类卵源', fathers: '哥布林父亲', fatherRace: '哥布林' },
  });
  const paternalFetus = paternalState.characters['精灵宿主'].profile.pregnant.fetuses[0];
  assert.equal(paternalFetus.race, '哥布林');
  assert.deepEqual(paternalFetus.tags, ['androgenesis']);
});
