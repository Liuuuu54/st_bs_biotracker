import { toSimplifiedName } from './race_names.js';
import { setRaceIconAliases } from './race_icons.js';
import { getDefaultFetalGrowthShape, normalizeFetalGrowthShape } from './fetal_growth.js';

export const EMBRYO_TYPES = Object.freeze(["胎生", "卵生", "卵胎生", "胎转卵生", "不定型"]);
/** 胚型是字串，不进 RACE_PHYSIOLOGY_FIELDS（那里的栏位会被当数值平均） */
export const RACE_EMBRYO_TYPE_FIELD = "embryoType";
export const RACE_INTRODUCTION_FIELD = "introductionLine";
export const RACE_DISPLAY_NAME_FIELD = "displayName";
export const RACE_INHERITANCE_FIELD = "inheritanceMode";
/** 胎儿生长型（fetal_growth.js 的 FETAL_GROWTH_SHAPES 之一）；是字串，不进数值栏位 */
export const RACE_GROWTH_SHAPE_FIELD = "fetalGrowthShape";
export const RACE_INHERITANCE_MODES = Object.freeze({
  NORMAL: "normal",
  PATERNAL: "paternal",
  MATERNAL: "maternal",
});

/** 可被百科覆写、混血时按血统加权的数值栏位 */
export const RACE_PHYSIOLOGY_FIELDS = Object.freeze([
  "menstrualLengthRatio",
  "dormancyDays",
  "seasonCycles",
  "gestationSpeciesSpeed",
  "birthDifficulty",
  "breedTolerance",
  "impregnationDifficulty",
  "orgasmOvulationAmount",
  "identicalProbability",
  "companionEggsMean",
  "fetalBulkRatio",
  "recoveryCoefficient",
  "spermStorageDays",
  "genderRatio"
]);

/**
 * 体型栏位不进 RACE_PHYSIOLOGY_FIELDS：bodySize 可为 null（可变）或 'individual'（依个体），
 * 混血也不是单纯加权平均，另由 getMergedRaceBodySize 处理。
 */
/** 乏情天数上限：十年一次 */
export const DORMANCY_DAYS_MAX = 3650;
/** 储精半衰期上限（天） */
export const SPERM_STORAGE_DAYS_MAX = 3650;
/** 注册页把不会储精的种族指定成「有」时用的半衰期（天），与媚魔相同 */
export const SPERM_STORAGE_DAYS_DEFAULT = 30;
/**
 * 储精（1.6.3）：卵方把精子存在储精囊里，之后再放出来受精。数值是囊里精子的半衰期（天），0＝不能储精。
 * 现实依据：鸟一两周、爬虫数月到数年、社会性昆虫的女王终生、鲨与蝙蝠数月；
 * 媚魔是种族天性；母系主导的星繭族、炉蚜也适合。没列的种族不能储精（个体可另外写明）。
 */
const BUILTIN_SPERM_STORAGE_DAYS = Object.freeze({
  海蛞蝓族: 30, 斯库拉: 90, 绒虫族: 180, 羽蛇: 120,
  海德拉: 365, 西方龙: 730, 渊蛟族: 1095, 东方龙: 1825,
  鸟族: 7, 怪鸟类: 7, 仙鹤: 7, 夜枭: 7, 天狗: 7, 赛壬: 7, 穹鹏族: 14, 鸡蛇族: 14,
  陆行鸟: 14, 杜鹃族: 14, 企鹅族: 7,
  蜥蜴人: 60, 怪爬虫类: 60, 恐龙族: 30, 蛇人: 120, 梅杜莎: 120, 龟族: 240, 避役族: 120,
  群居虫人: 730, 独居虫人: 60, 怪虫类: 30, 圣甲虫: 60, 双生螳螂: 30, 蝇魔: 14, 蜚蠊族: 60,
  蜻蛉族: 45, 脉望: 30, 金蝉族: 365,
  炉蚜: 180, 阿拉克涅: 120, 百足氏: 60, 虾蟹族: 60, 蝎罗氏: 120, 蜃族: 60,
  鲛人: 120, 灯笼鱼族: 3650, 蝾螈族: 90, 卡玛佐兹: 60, 媚魔: 30, 星繭族: 365,
  飞棍: 7, 蜂鸟: 7, 阳螺: 90, 蜾捻族: 60,
  蚊魔: 30, 足具虫族: 90, 蚯蚓族: 60, 冢雉族: 14, 本耶普: 60, 卡律布狄斯: 60, 八咫乌: 14,
  树妖: 60, 蝗魔: 45, 长生民: 30, 鳄族: 90, 寄木族: 60, 海蝶族: 30, 布妖: 30,
});
export const SEASON_CYCLES_MAX = 99;
export const FETAL_BULK_RATIO_MIN = 0.05;
export const FETAL_BULK_RATIO_MAX = 3;

export const RACE_BODY_SIZE_FIELDS = Object.freeze(["bodySize", "bodySizeSd", "altFormBodySize"]);
export const BODY_SIZE_INDIVIDUAL = "individual";
export const BODY_SIZE_MIN = 1;
export const BODY_SIZE_MAX = 7;
export const BODY_SIZE_SD_MAX = 3;
export const BODY_SIZE_LEVEL_NAMES = Object.freeze(["掌上", "矮小", "偏小", "人类", "高大", "巨大", "巨兽"]);

/**
 * 体态：给日后的三围与孕肚变化用，目前不接任何机制、也不送提示词。
 * - humanoid 人形：胸、腰、臀三围都能套用，孕肚是人类式的前腹隆起（人鱼、拉弥亚也算）
 * - hybrid 半人形：人类上身接非人下半身。兽躯（半人马、阿拉克涅）的子宫与孕肚在兽躯；
 *   尾身（拉弥亚、人鱼、斯库拉）没有腿，孕肚在前腹
 * - beast 非人形：动物或异形体型，三围不适用
 * - any 任意：形体不固定，能变化形体（修格斯化成人形女仆），或同族形态差异大（图帕）
 * 能变形的种族与体型一样记常态（人态）。
 */
export const RACE_BODY_PLANS = Object.freeze(["humanoid", "hybrid", "beast", "any"]);
export const RACE_BODY_PLAN_LABELS = Object.freeze({ humanoid: "人形", hybrid: "半人形", beast: "非人形", any: "任意" });

/**
 * 内置种族的唯一资料来源：新增种族只在这里加一笔，下方的种族清单与生理表都由此推导。
 * 栏位名与百科覆写一致，键的先后即名录、调色盘与百科的排列顺序。
 *
 * - embryoType：EMBRYO_TYPES 之一，决定卵壳、胎背、伴生卵与嵌套宿主等行为
 * - introductionLine：名录与提示词的短敘述，「英文原名，一句中文」；留空则提示词略过该行
 * - inheritanceMode：normal 一般；paternal 雄核（仅一方具核型时后代取精方种族，如哥布林）；
 *   maternal 雌核（取卵方种族，如媚魔）
 * - menstrualLengthRatio：活动周期（卵泡、排卵、黄体、月经四期）的长度倍率，人类为 1
 * - dormancyDays：月经后到下一轮卵泡期之间的乏情天数，不排卵、不受孕；人类为 0，没写的物种也是 0。
 *   「很久才有一次机会」的长周期物种用乏情表达，倍率只管活动周期，排卵窗口与着床前才不会跟着拉长
 * - seasonCycles：每个繁殖季连续跑几轮活动周期才进乏情（马、鹿、猫、鸟在季内反复发情）；人类与没写的物种为 1
 * - gestationSpeciesSpeed：孕速倍率，越高孕期越短；混血按「280／孕速」加权平均
 * - birthDifficulty：分娩难度；breedTolerance：承载耐受，越高孕期负担越轻
 * - impregnationDifficulty：受精难度，越高越难受孕、跨种越难
 * - orgasmOvulationAmount：高潮额外排卵数（整数）；identicalProbability：同卵分裂率（%）
 * - genderRatio：后代雄性百分比；null 为雌雄同体或双性，-1 为无性
 * - companionEggsMean：每个有效胚胎平均伴随多少颗不会发育成胎儿卡的背景卵（伴生卵）。
 *   胚型只代表「允许多卵」，不会让卵生／卵胎生／不定型自动高产；胎生与胎转卵生恒无伴生卵
 * - fetalBulkRatio：每胎占肚子的份量倍率（标准胎为 1），只管孕肚大小、宫压累积与子宫容量，不改胎重。
 *   内置表不写＝自动，由额外排卵、同卵率与伴生卵推出一窝的大小（见 getAutoFetalBulkRatio）；百科填了才覆写
 * - fetalGrowthShape：胎儿生长型（胎量什么时候长，见 fetal_growth.js）；内置表只写有依据的例外，
 *   没写的照胚型预设：胎生人类型、卵生早熟型、卵胎生均匀型、胎转卵生两段型、不定型均匀型
 * - spermStorageDays：储精囊里精子的半衰期（天），0＝不能储精；内置值见 BUILTIN_SPERM_STORAGE_DAYS
 * - recoveryCoefficient：产后恢复系数，以人类 56 天为 1，只看母体物种（混血取各成分平均），衍生类型不参与；
 *   实际天数在分娩／流产当下再乘活力、经产与胎数因子，见 computePostpartumRecoveryDays
 * - bodySize：常态（人态）体型 1–7 级，人类为 4；null 为可变（随对象调整，与任何对象都恰好契合）；
 *   'individual' 为依个体（大小固定但同族差异过大，由子项或个体决定）
 * - bodySizeSd：族内个体体型的标准差（级）；可变与依个体为 null
 * - altFormBodySize：变化态体型（龙的真身、妖精的适应态等），没有变化态为 null
 * - bodyPlan：体态，RACE_BODY_PLANS 之一（见上方说明）
 *
 * 种族图示另存于 race_icons.js（由预览工具汇出），tests/race_icons.test.mjs 会核对两边名单一致。
 */
const RACE_DEFINITIONS = Object.freeze({
  "人类": {
    embryoType: "胎生",
    introductionLine: "Human，其余物种的参照：经期约 28 天、孕期约 280 天、产后约 56 天恢复，各物种的倍率都以人类预设值为 1。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 1, dormancyDays: 0, seasonCycles: 1, gestationSpeciesSpeed: 1, birthDifficulty: 1, breedTolerance: 1,
    impregnationDifficulty: 1, orgasmOvulationAmount: 1, identicalProbability: 1, genderRatio: 50,
    companionEggsMean: 0, recoveryCoefficient: 1,
    bodySize: 4, bodySizeSd: 0.4, altFormBodySize: null, bodyPlan: "humanoid",
  },
  "精灵": {
    embryoType: "胎生",
    introductionLine: "Elf，长寿的尖耳亚人，面容姣好、擅长魔法。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 1.25, dormancyDays: 295, seasonCycles: 2, gestationSpeciesSpeed: 0.5, birthDifficulty: 0.8, breedTolerance: 0.33,
    impregnationDifficulty: 3, orgasmOvulationAmount: 0, identicalProbability: 2, genderRatio: 45,
    companionEggsMean: 0, recoveryCoefficient: 4.9,
    bodySize: 4, bodySizeSd: 0.4, altFormBodySize: null, bodyPlan: "humanoid",
  },
  "卓尔": {
    embryoType: "胎生",
    introductionLine: "Drow，即暗精灵，肤色深青或灰褐、多居地底的精灵分支；比精灵易受孕，分娩却更艰难。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 1.25, dormancyDays: 49, gestationSpeciesSpeed: 0.5, birthDifficulty: 1.5, breedTolerance: 0.33,
    impregnationDifficulty: 1.5, orgasmOvulationAmount: 0, identicalProbability: 2, genderRatio: 45,
    companionEggsMean: 0, recoveryCoefficient: 4.9,
    bodySize: 4, bodySizeSd: 0.4, altFormBodySize: null, bodyPlan: "humanoid",
  },
  "兽耳族": {
    embryoType: "胎生",
    introductionLine: "Kemonomimi／Beastfolk，保有人形、带兽耳兽尾或毛绒特征的泛哺乳亚人，日系兽娘与西方 furry 皆归此类，承接无独立生殖生理特例的一般兽族；较人类更易受孕、保留春秋发情季且多子多耐受。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 1, dormancyDays: 90, seasonCycles: 3, gestationSpeciesSpeed: 1.2, birthDifficulty: 0.85, breedTolerance: 2.5,
    impregnationDifficulty: 0.7, orgasmOvulationAmount: 3, identicalProbability: 8, genderRatio: 50,
    companionEggsMean: 0, recoveryCoefficient: 0.5,
    bodySize: 4, bodySizeSd: 0.5, altFormBodySize: null, bodyPlan: "humanoid",
  },
  "鬣狗族": {
    embryoType: "胎生",
    fetalGrowthShape: "late",
    introductionLine: "Gnoll／Hyena-folk，斑鬣狗系亚人，母系社会，雌性比雄性高大强势；雌性经伪阴茎分娩，初产极难，是胎生中分娩最艰难的种族。雌核遗传：孩子随母族。",
    inheritanceMode: "maternal",
    menstrualLengthRatio: 0.5, gestationSpeciesSpeed: 2.5, birthDifficulty: 4.5, breedTolerance: 2,
    impregnationDifficulty: 1, orgasmOvulationAmount: 1, identicalProbability: 5, genderRatio: 50,
    companionEggsMean: 0, recoveryCoefficient: 0.9,
    bodySize: 4, bodySizeSd: 0.5, altFormBodySize: null, bodyPlan: "humanoid",
  },
  "米诺陶族": {
    embryoType: "胎生",
    fetalGrowthShape: "late",
    introductionLine: "Minotaur／Cowfolk，牛系亚人，从牛头壮汉到丰乳牛娘皆归此类，不写作兽耳族-牛；承载耐受为胎生之最，乳量充沛。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 0.75, dormancyDays: 120, seasonCycles: 3, gestationSpeciesSpeed: 1, birthDifficulty: 1.5, breedTolerance: 5,
    impregnationDifficulty: 0.8, orgasmOvulationAmount: 1, identicalProbability: 5, genderRatio: 50,
    companionEggsMean: 0, recoveryCoefficient: 0.5,
    bodySize: 5, bodySizeSd: 0.6, altFormBodySize: null, bodyPlan: "humanoid",
  },
  "萨堤尔族": {
    embryoType: "胎生",
    fetalGrowthShape: "late",
    introductionLine: "Satyr／Faun，羊系亚人，从羊蹄羊腿、追随牧神潘的萨堤尔到卷角绵羊娘皆归此类，不写作兽耳族-羊；双胎常见。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 0.75, dormancyDays: 120, seasonCycles: 3, gestationSpeciesSpeed: 1.6, birthDifficulty: 1, breedTolerance: 1.5,
    impregnationDifficulty: 1, orgasmOvulationAmount: 2, identicalProbability: 15, genderRatio: 50,
    companionEggsMean: 0, recoveryCoefficient: 0.4,
    bodySize: 4, bodySizeSd: 0.4, altFormBodySize: null, bodyPlan: "humanoid",
  },
  "乌尔萨": {
    embryoType: "胎生",
    fetalGrowthShape: "late",
    introductionLine: "Ursa／Bearfolk，源自大熊座之名的熊系亚人，无论熊耳熊娘或可化巨熊的狂战士皆归此类；各地传说如鬼熊、熊女与披熊皮战士皆源出此脉。具季节性滞育，幼崽出生时极小，孕肚比同胎数的人类小。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 1, dormancyDays: 337, seasonCycles: 1, gestationSpeciesSpeed: 1, birthDifficulty: 0.5, breedTolerance: 2.5,
    impregnationDifficulty: 1, orgasmOvulationAmount: 2, identicalProbability: 5, genderRatio: 50,
    companionEggsMean: 0, fetalBulkRatio: 0.4, recoveryCoefficient: 0.25,
    bodySize: 5, bodySizeSd: 0.6, altFormBodySize: 6, bodyPlan: "humanoid",
  },
  "怪兽类": {
    embryoType: "胎生",
    fetalGrowthShape: "even",
    introductionLine: "Beast，异种交配情境中的完整兽形动物；具体物种写作怪兽类-狼、怪兽类-马等。",
    inheritanceMode: "paternal",
    menstrualLengthRatio: 0.75, gestationSpeciesSpeed: 2, birthDifficulty: 0.8, breedTolerance: 3,
    impregnationDifficulty: 0.5, orgasmOvulationAmount: 3, identicalProbability: 1, genderRatio: 50,
    companionEggsMean: 0, recoveryCoefficient: 0.25,
    bodySize: "individual", bodySizeSd: null, altFormBodySize: null, bodyPlan: "beast",
  },
  "袋兽族": {
    embryoType: "胎生",
    fetalGrowthShape: "early",
    introductionLine: "Marsupial-folk，有袋目亚人。幼体极早产出后转入育儿袋，因此子宫承载耐受极低；怀双胎时常于孕晚期提前发动产出，属常态生态，幼崽偏小也能在袋中安稳长成，惟三胎以上仍易超出浅窄子宫负荷。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 0.4, gestationSpeciesSpeed: 5, birthDifficulty: 0.3, breedTolerance: 0.01,
    impregnationDifficulty: 1, orgasmOvulationAmount: 1, identicalProbability: 25, genderRatio: 50,
    companionEggsMean: 0, recoveryCoefficient: 3,
    bodySize: 4, bodySizeSd: 0.4, altFormBodySize: null, bodyPlan: "humanoid",
  },
  "赛尔克族": {
    embryoType: "胎生",
    fetalGrowthShape: "late",
    introductionLine: "Selkie，海豹人外：人类上身接海豹的下半身与鳍，脱下海豹皮便化出人腿上陆。海豹是哺乳类，胎生、一胎一仔；传说多为女性。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 1, dormancyDays: 337, gestationSpeciesSpeed: 0.8, birthDifficulty: 1.2, breedTolerance: 2,
    impregnationDifficulty: 1.5, orgasmOvulationAmount: 0, identicalProbability: 1, genderRatio: 35,
    companionEggsMean: 0, recoveryCoefficient: 0.8,
    bodySize: 4, bodySizeSd: 0.5, altFormBodySize: 4, bodyPlan: "hybrid",
  },
  "哥布林": {
    embryoType: "胎生",
    introductionLine: "Goblin，西幻小型怪物，繁殖力旺盛且几乎只诞下雄性；少数雌性个体存在。",
    inheritanceMode: "paternal",
    menstrualLengthRatio: 0.5, gestationSpeciesSpeed: 2.5, birthDifficulty: 2, breedTolerance: 1,
    impregnationDifficulty: 0.2, orgasmOvulationAmount: 2, identicalProbability: 10, genderRatio: 95,
    companionEggsMean: 0, recoveryCoefficient: 0.8,
    bodySize: 2, bodySizeSd: 0.3, altFormBodySize: null, bodyPlan: "humanoid",
  },
  "欧克": {
    embryoType: "胎生",
    introductionLine: "Orc，绿皮的高大战斗种族，旧称兽人、半兽人。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 0.75, gestationSpeciesSpeed: 1.25, birthDifficulty: 1, breedTolerance: 2,
    impregnationDifficulty: 0.8, orgasmOvulationAmount: 1, identicalProbability: 20, genderRatio: 75,
    companionEggsMean: 0, recoveryCoefficient: 0.4,
    bodySize: 5, bodySizeSd: 0.5, altFormBodySize: null, bodyPlan: "humanoid",
  },
  "矮人": {
    embryoType: "胎生",
    introductionLine: "Dwarf，居于矿山、擅长锻造的短躯亚人。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 1, gestationSpeciesSpeed: 1, birthDifficulty: 2, breedTolerance: 1,
    impregnationDifficulty: 1, orgasmOvulationAmount: 1, identicalProbability: 2, genderRatio: 60,
    companionEggsMean: 0, recoveryCoefficient: 2,
    bodySize: 3, bodySizeSd: 0.3, altFormBodySize: null, bodyPlan: "humanoid",
  },
  "半身人": {
    embryoType: "胎生",
    introductionLine: "Halfling，又称哈比人，身形矮小的和平亚人。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 0.75, gestationSpeciesSpeed: 1.25, birthDifficulty: 1.5, breedTolerance: 2,
    impregnationDifficulty: 0.8, orgasmOvulationAmount: 3, identicalProbability: 10, genderRatio: 50,
    companionEggsMean: 0, recoveryCoefficient: 0.6,
    bodySize: 2, bodySizeSd: 0.3, altFormBodySize: null, bodyPlan: "humanoid",
  },
  "半人马": {
    embryoType: "胎生",
    fetalGrowthShape: "late",
    introductionLine: "Centaur，上身为人、下身为马的亚人，源自希腊神话。可借魔法化出人腿。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 0.75, dormancyDays: 197, seasonCycles: 8, gestationSpeciesSpeed: 0.8, birthDifficulty: 1.5, breedTolerance: 0.5,
    impregnationDifficulty: 2, orgasmOvulationAmount: 1, identicalProbability: 5, genderRatio: 66,
    companionEggsMean: 0, recoveryCoefficient: 3.8,
    bodySize: 5, bodySizeSd: 0.4, altFormBodySize: 4, bodyPlan: "hybrid",
  },
  "半人鹿": {
    embryoType: "胎生",
    fetalGrowthShape: "late",
    introductionLine: "Deer-taur，上身为人、下身为鹿的半人形，比照半人马之于马；北美鹿女、凯尔特鹿角神与鹿化少女、中国鹿女夫人皆以此形象出现。可借魔法化出人腿，化人后更娇小。只有鹿耳鹿角的人形写作兽耳族-鹿。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 0.65, dormancyDays: 257, seasonCycles: 6, gestationSpeciesSpeed: 1.1, birthDifficulty: 1, breedTolerance: 0.8,
    impregnationDifficulty: 1.2, orgasmOvulationAmount: 2, identicalProbability: 5, genderRatio: 30,
    companionEggsMean: 0, recoveryCoefficient: 1.1,
    bodySize: 4, bodySizeSd: 0.5, altFormBodySize: 3, bodyPlan: "hybrid",
  },
  "巨人": {
    embryoType: "胎生",
    introductionLine: "Giant，体型远超人类的种族；独眼巨人、泰坦皆归此类。难以受孕，但庞大的身躯承载妊娠游刃有余。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 1.25, dormancyDays: 21, gestationSpeciesSpeed: 0.4, birthDifficulty: 3, breedTolerance: 2.5,
    impregnationDifficulty: 4, orgasmOvulationAmount: 0, identicalProbability: 2, genderRatio: 50,
    companionEggsMean: 0, recoveryCoefficient: 8,
    bodySize: 7, bodySizeSd: 0.7, altFormBodySize: null, bodyPlan: "humanoid",
  },
  "巨魔": {
    embryoType: "胎生",
    introductionLine: "Troll，长鼻獠牙、皮糙肉厚的粗野亚人，食人妖、山怪皆归此类；伤口转眼愈合，传说遇日光会石化。族中多为雄性、雄核遗传：男巨魔让他族女子生下巨魔，女巨魔怀上外族则生下纯种外族。",
    inheritanceMode: "paternal",
    menstrualLengthRatio: 1, gestationSpeciesSpeed: 0.8, birthDifficulty: 2, breedTolerance: 2,
    impregnationDifficulty: 1, orgasmOvulationAmount: 1, identicalProbability: 2, genderRatio: 75,
    companionEggsMean: 0, recoveryCoefficient: 1.3,
    bodySize: 5, bodySizeSd: 0.5, altFormBodySize: null, bodyPlan: "humanoid",
  },
  "媚魔": {
    embryoType: "胎生",
    introductionLine: "Succubus，近乎纯女性的性欲特化恶魔系亚人；与近乎纯男性的夢魔为对应种族。",
    inheritanceMode: "maternal",
    menstrualLengthRatio: 1, gestationSpeciesSpeed: 1, birthDifficulty: 0.5, breedTolerance: 3,
    impregnationDifficulty: 1, orgasmOvulationAmount: 2, identicalProbability: 10, genderRatio: 5,
    companionEggsMean: 0, recoveryCoefficient: 0.25,
    bodySize: 4, bodySizeSd: 0.4, altFormBodySize: null, bodyPlan: "humanoid",
  },
  "雪族": {
    embryoType: "胎生",
    introductionLine: "Yuki-onna／Yeti，雪女与雪怪的复合群体，栖于严寒。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 1.25, gestationSpeciesSpeed: 1, birthDifficulty: 1, breedTolerance: 0.8,
    impregnationDifficulty: 0.75, orgasmOvulationAmount: 1, identicalProbability: 5, genderRatio: 40,
    companionEggsMean: 0, recoveryCoefficient: 1.3,
    bodySize: 4, bodySizeSd: 0.6, altFormBodySize: null, bodyPlan: "humanoid",
  },
  "夜叉": {
    embryoType: "胎生",
    introductionLine: "Yaksha／Oni，头生角的日系鬼族，罗刹归此类（多臂战神一脉已独立为阿修罗）；长寿而易受孕，与人类所生的半鬼屡见于传说。双胎与人类同样罕见，族中视之为不祥。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 0.75, gestationSpeciesSpeed: 0.5, birthDifficulty: 4, breedTolerance: 0.8,
    impregnationDifficulty: 0.5, orgasmOvulationAmount: 1, identicalProbability: 3, genderRatio: 50,
    companionEggsMean: 0, recoveryCoefficient: 5,
    bodySize: 5, bodySizeSd: 0.6, altFormBodySize: null, bodyPlan: "humanoid",
  },
  "妖狐": {
    embryoType: "胎生",
    introductionLine: "Kitsune，祖先为兽耳族，沾妖后独立演化的狐系妖族，修行增尾；未沾妖的兽耳狐娘应写作兽耳族-狐。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 1, dormancyDays: 337, gestationSpeciesSpeed: 0.8, birthDifficulty: 1.5, breedTolerance: 0.5,
    impregnationDifficulty: 3, orgasmOvulationAmount: 0, identicalProbability: 5, genderRatio: 50,
    companionEggsMean: 0, recoveryCoefficient: 3.8,
    bodySize: 4, bodySizeSd: 0.4, altFormBodySize: null, bodyPlan: "humanoid",
  },
  "貓又": {
    embryoType: "胎生",
    introductionLine: "Nekomata，祖先为兽耳族，沾妖后独立演化的猫系妖族，久养成妖、尾端分岔；未沾妖的兽耳猫娘应写作兽耳族-猫。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 0.75, dormancyDays: 113, seasonCycles: 12, gestationSpeciesSpeed: 1, birthDifficulty: 1, breedTolerance: 1.5,
    impregnationDifficulty: 2.5, orgasmOvulationAmount: 2, identicalProbability: 20, genderRatio: 50,
    companionEggsMean: 0, recoveryCoefficient: 0.7,
    bodySize: 4, bodySizeSd: 0.4, altFormBodySize: null, bodyPlan: "humanoid",
  },
  "镰鼬": {
    embryoType: "胎生",
    introductionLine: "Kamaitachi，祖先为兽耳族，沾妖后独立演化的鼬系妖族，乘旋风而行、前肢如镰；传说三兄妹同行，一推倒、一割伤、一敷药，族中多胞胎常见。未沾妖的兽耳鼬娘应写作兽耳族-鼬。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 0.75, dormancyDays: 344, gestationSpeciesSpeed: 1.25, birthDifficulty: 0.8, breedTolerance: 1.5,
    impregnationDifficulty: 0.8, orgasmOvulationAmount: 2, identicalProbability: 10, genderRatio: 50,
    companionEggsMean: 0, recoveryCoefficient: 0.4,
    bodySize: 3, bodySizeSd: 0.4, altFormBodySize: null, bodyPlan: "humanoid",
  },
  "化狸": {
    embryoType: "胎生",
    introductionLine: "Tanuki，祖先为兽耳族，沾妖后独立演化的狸系妖族，顶叶变身、拍肚为鼓，圆润好生养；未沾妖的兽耳狸娘应写作兽耳族-狸。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 0.75, dormancyDays: 344, gestationSpeciesSpeed: 1.25, birthDifficulty: 0.8, breedTolerance: 2,
    impregnationDifficulty: 1.5, orgasmOvulationAmount: 2, identicalProbability: 10, genderRatio: 50,
    companionEggsMean: 0, recoveryCoefficient: 0.3,
    bodySize: 3, bodySizeSd: 0.4, altFormBodySize: null, bodyPlan: "humanoid",
  },
  "夢貘": {
    embryoType: "胎生",
    fetalGrowthShape: "late",
    introductionLine: "Baku，日本传说中吞食恶梦的灵兽；人形少女带着貘的短鼻，配色如马来貘般黑白分明，性情温吞。孕期漫长，一胎一仔。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 1, gestationSpeciesSpeed: 0.7, birthDifficulty: 1.2, breedTolerance: 1.5,
    impregnationDifficulty: 2, orgasmOvulationAmount: 0, identicalProbability: 1, genderRatio: 40,
    companionEggsMean: 0, recoveryCoefficient: 1.1,
    bodySize: 4, bodySizeSd: 0.5, altFormBodySize: null, bodyPlan: "humanoid",
  },
  "月兔": {
    embryoType: "胎生",
    fetalGrowthShape: "peak",
    introductionLine: "Moon Rabbit，居于月球的兔系亚人；繁殖力为胎生种族之最，族中多为雌性。雄核遗传：月兔女子所生皆随父族，因而成为各族争夺的孕母，能延续族裔的雄兔被视为至宝。",
    inheritanceMode: "paternal",
    menstrualLengthRatio: 0.5, dormancyDays: 120, seasonCycles: 3, gestationSpeciesSpeed: 2, birthDifficulty: 0.6, breedTolerance: 2.5,
    impregnationDifficulty: 0.4, orgasmOvulationAmount: 4, identicalProbability: 10, genderRatio: 30,
    companionEggsMean: 0, recoveryCoefficient: 0.25,
    bodySize: 3, bodySizeSd: 0.4, altFormBodySize: null, bodyPlan: "humanoid",
  },
  "杜拉罕": {
    embryoType: "胎生",
    introductionLine: "Dullahan，可将头颅离体持握的亚人，青春期后头颅方与躯干分离，颈上或燃着无实体的火焰；躯体不依赖头颅运作。爱尔兰原典近于精怪，奇幻创作多作不死——取后者写作 [不死]杜拉罕。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 1.25, dormancyDays: 21, gestationSpeciesSpeed: 0.8, birthDifficulty: 1, breedTolerance: 1.2,
    impregnationDifficulty: 2.5, orgasmOvulationAmount: 1, identicalProbability: 5, genderRatio: 50,
    companionEggsMean: 0, recoveryCoefficient: 0.4,
    bodySize: 4, bodySizeSd: 0.4, altFormBodySize: null, bodyPlan: "humanoid",
  },
  "魔族": {
    embryoType: "胎生",
    introductionLine: "Mazoku，日系奇幻中体内生有魔力器官（魔核、魔石）、天生善用魔法的人形族裔，常生角、寿命长；属凡世种族，与魔界的「恶魔」不同。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 1.25, dormancyDays: 21, gestationSpeciesSpeed: 0.7, birthDifficulty: 1.5, breedTolerance: 1.2,
    impregnationDifficulty: 2, orgasmOvulationAmount: 0, identicalProbability: 3, genderRatio: 50,
    companionEggsMean: 0, recoveryCoefficient: 2.5,
    bodySize: 4, bodySizeSd: 0.4, altFormBodySize: null, bodyPlan: "humanoid",
  },
  "卡玛佐兹": {
    embryoType: "胎生",
    fetalGrowthShape: "valley",
    introductionLine: "Camazotz，玛雅神话蝙蝠神的后裔：蝠翼、大耳、倒挂而眠的夜行亚人，蝙蝠娘皆归此类。一胎一仔，幼仔可达母体四分之一重，分娩辛苦。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 0.75, dormancyDays: 281, seasonCycles: 3, gestationSpeciesSpeed: 1.25, birthDifficulty: 2.5, breedTolerance: 1,
    impregnationDifficulty: 1.5, orgasmOvulationAmount: 0, identicalProbability: 1, genderRatio: 50,
    companionEggsMean: 0, fetalBulkRatio: 1.4, recoveryCoefficient: 2,
    bodySize: 3, bodySizeSd: 0.4, altFormBodySize: null, bodyPlan: "humanoid",
  },  "地狱犬": {
    embryoType: "胎生",
    fetalGrowthShape: "even",
    introductionLine: "Hellhound，冥界的黑犬，浑身燃着地狱之火，可在人态与完全犬形之间转换；三头犬刻耳柏洛斯亦归此类，族中多胞胎常见。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 0.75, dormancyDays: 161, gestationSpeciesSpeed: 2, birthDifficulty: 1, breedTolerance: 2,
    impregnationDifficulty: 1.5, orgasmOvulationAmount: 3, identicalProbability: 15, genderRatio: 50,
    companionEggsMean: 0, recoveryCoefficient: 1,
    bodySize: 4, bodySizeSd: 0.5, altFormBodySize: 5, bodyPlan: "humanoid",
  },
  "啮齿族": {
    embryoType: "胎生",
    fetalGrowthShape: "peak",
    introductionLine: "Rodent-folk，涵盖鼠、松鼠、仓鼠与水豚等啮齿目亚人（半水生筑坝的河狸归河狸族），穴居速产的真盲缺目鼹鼠、鼩鼱与裸鼹鼠亦可共用此模组（写作啮齿族-鼹鼠等），不限兽耳或毛绒画风；民间「老鼠娶亲」以鼠喻婚嫁多子，周期极短、无乏情，孕期短、产后很快又能再怀。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 0.25, gestationSpeciesSpeed: 3, birthDifficulty: 0.4, breedTolerance: 3,
    impregnationDifficulty: 0.4, orgasmOvulationAmount: 3, identicalProbability: 10, genderRatio: 50,
    companionEggsMean: 0, recoveryCoefficient: 0.2,
    bodySize: 3, bodySizeSd: 0.5, altFormBodySize: null, bodyPlan: "humanoid",
  },
  "洪兽族": {
    embryoType: "胎生",
    fetalGrowthShape: "late",
    introductionLine: "Behemoth-folk，洪荒陆地巨兽亚人，旧约比蒙与象、河马、犀牛等厚皮巨躯皆归此类，与穹苍的穹鹏族、深渊的渊蛟族并称三巨兽；常态即为七级巨躯、化人收束亦达六级，孕期漫长、承载耐受直逼胎生之最，多为一胎一仔。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 1.5, dormancyDays: 120, seasonCycles: 1, gestationSpeciesSpeed: 0.5, birthDifficulty: 1.2, breedTolerance: 4.8,
    impregnationDifficulty: 1.8, orgasmOvulationAmount: 0, identicalProbability: 2, genderRatio: 50,
    companionEggsMean: 0, recoveryCoefficient: 3,
    bodySize: 7, bodySizeSd: 0.6, altFormBodySize: 6, bodyPlan: "humanoid",
  },
  "尼米亚族": {
    embryoType: "胎生",
    introductionLine: "Nemean-folk，源自神话巨狮一脉的大型猫科亚人，狮、虎、豹与美洲豹皆归此类，可在人形与巨兽真身间转换；体魄强健、交配诱发排卵，孕期短而多仔。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 0.75, dormancyDays: 90, seasonCycles: 3, gestationSpeciesSpeed: 2.5, birthDifficulty: 0.7, breedTolerance: 3,
    impregnationDifficulty: 0.9, orgasmOvulationAmount: 4, identicalProbability: 5, genderRatio: 50,
    companionEggsMean: 0, recoveryCoefficient: 0.5,
    bodySize: 5, bodySizeSd: 0.5, altFormBodySize: 6, bodyPlan: "humanoid",
  },
  "鲸豚族": {
    embryoType: "胎生",
    fetalGrowthShape: "late",
    introductionLine: "Cetacean-folk，栖于海洋与大河的胎生哺乳亚人，鲸、虎鲸、白鲸与海豚皆归此类（天空鲲鹏归空鲸、鲨鳐归鲛人、海豹归赛尔克族），可化人腿上陆；兼具南美粉红河豚化人诱孕与极地虎鲸传说，孕期长、耐受高，习于水下尾先出分娩。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 1.25, dormancyDays: 120, seasonCycles: 2, gestationSpeciesSpeed: 0.65, birthDifficulty: 0.8, breedTolerance: 3.5,
    impregnationDifficulty: 1.4, orgasmOvulationAmount: 0, identicalProbability: 2, genderRatio: 50,
    companionEggsMean: 0, recoveryCoefficient: 1.8,
    bodySize: 5, bodySizeSd: 0.6, altFormBodySize: 6, bodyPlan: "hybrid",
  },
  "山魈": {
    embryoType: "胎生",
    introductionLine: "Shanxiao／Vanara-folk，祖先为兽耳族，沾妖后独立演化的猴系妖族，善攀崖跃涧，东方山魈猴妖与南亚瓦纳拉传说皆源出此脉。周期近人而孕期较短，偶见双胎，产后恢复极快。未沾妖的猴、猿与狒狒亚人分别写作兽耳族-猴、兽耳族-猿、兽耳族-狒狒。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 1, dormancyDays: 0, seasonCycles: 1, gestationSpeciesSpeed: 1.8, birthDifficulty: 0.65, breedTolerance: 1.6,
    impregnationDifficulty: 0.8, orgasmOvulationAmount: 2, identicalProbability: 12, genderRatio: 50,
    companionEggsMean: 0, recoveryCoefficient: 0.4,
    bodySize: 4, bodySizeSd: 0.5, altFormBodySize: null, bodyPlan: "humanoid",
  },
  "棘甲族": {
    embryoType: "胎生",
    introductionLine: "Armored-folk，背覆硬甲或棘刺、遇险能蜷成球状防身的哺乳亚人，犰狳、穿山甲与刺猬皆归此类（下蛋的针鼹归原兽族）；具季节性滞育，单颗受精卵极易分裂成同卵多胞胎。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 1, dormancyDays: 253, seasonCycles: 1, gestationSpeciesSpeed: 1.8, birthDifficulty: 0.65, breedTolerance: 2.4,
    impregnationDifficulty: 1.1, orgasmOvulationAmount: 0, identicalProbability: 90, genderRatio: 50,
    companionEggsMean: 0, fetalBulkRatio: 0.45, recoveryCoefficient: 0.7,
    bodySize: 3, bodySizeSd: 0.4, altFormBodySize: null, bodyPlan: "humanoid",
  },
  "半人驼": {
    embryoType: "胎生",
    fetalGrowthShape: "late",
    introductionLine: "Camelidtaur，上身人形、下身为驼躯的荒漠高原亚人，涵盖双峰、单峰与羊驼、骆马等无峰支系，与半人马、半人鹿并称「半人三杰」；孕期漫长、可借魔法化出人腿。仅有驼耳的人形归兽耳族-驼，完整兽形归怪兽类-驼。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 0.75, dormancyDays: 197, seasonCycles: 6, gestationSpeciesSpeed: 0.7, birthDifficulty: 1.3, breedTolerance: 2.2,
    impregnationDifficulty: 1.5, orgasmOvulationAmount: 1, identicalProbability: 2, genderRatio: 50,
    companionEggsMean: 0, recoveryCoefficient: 1.6,
    bodySize: 5, bodySizeSd: 0.5, altFormBodySize: 4, bodyPlan: "hybrid",
  },
  "狛犬": {
    embryoType: "胎生",
    introductionLine: "Komainu，祖先为兽耳族（狼、犬一脉），沾妖后独立演化的犬狼系妖族，与妖狐、猫又、镰鼬、化狸同源而别支，可于人形与巨犬／妖狼真身间转换。一年一季单发情、具交尾锁结习性与阿吽成对的守护执念，同卵双生比例偏高。未沾妖的一般犬娘、狼娘仍写作兽耳族-犬、兽耳族-狼，冥界炎犬归地狱犬。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 0.75, dormancyDays: 344, seasonCycles: 1, gestationSpeciesSpeed: 1.4, birthDifficulty: 0.9, breedTolerance: 1.8,
    impregnationDifficulty: 1.8, orgasmOvulationAmount: 2, identicalProbability: 35, genderRatio: 50,
    companionEggsMean: 0, recoveryCoefficient: 0.7,
    bodySize: 5, bodySizeSd: 0.5, altFormBodySize: 6, bodyPlan: "humanoid",
  },
  "豕族": {
    embryoType: "胎生",
    fetalGrowthShape: "peak",
    introductionLine: "Boarfolk／Pigfolk，俗称「猪猪」，天生体格厚实的猪系亚人，从披甲獠牙的野猪战士到丰腴爱吃的猪耳娘皆归此类，独立于绿皮欧克，亦不写作兽耳族-猪。孕期约一一四天，多产、承载与供养负担高但产后恢复极快。完整野猪兽形归怪兽类-猪。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 0.75, dormancyDays: 0, seasonCycles: 1, gestationSpeciesSpeed: 2.45, birthDifficulty: 0.7, breedTolerance: 3.2,
    impregnationDifficulty: 0.6, orgasmOvulationAmount: 4, identicalProbability: 10, genderRatio: 50,
    companionEggsMean: 0, recoveryCoefficient: 0.3,
    bodySize: 5, bodySizeSd: 0.5, altFormBodySize: null, bodyPlan: "humanoid",
  },
  "三目族": {
    embryoType: "胎生",
    introductionLine: "Triclops／Three-Eyed Folk，额生眉心第三眼的人形亚人，原型涵盖二郎神、眉间轮与三目灵族；松果体顶眼借光周期暗中调控孕程节奏，天生可内视宫腔、卵泡与孕液变化，孕期偏长而产后调理稳健。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 1, dormancyDays: 0, seasonCycles: 1, gestationSpeciesSpeed: 0.85, birthDifficulty: 1.1, breedTolerance: 1.1,
    impregnationDifficulty: 1.6, orgasmOvulationAmount: 0, identicalProbability: 3, genderRatio: 50,
    companionEggsMean: 0, recoveryCoefficient: 1.2,
    bodySize: 4, bodySizeSd: 0.4, altFormBodySize: null, bodyPlan: "humanoid",
  },
  "翼人": {
    embryoType: "胎生",
    fetalGrowthShape: "late",
    introductionLine: "Avariel／Winged Folk，背生双翼的六肢胎生亚人，骨架中空轻盈且体内具多组气囊，有别于下蛋的鸟族与胎转卵生的天使；孕早中期仍能轻巧滑翔，孕晚胎重剧增则显著拖累升力与平衡，常须停飞安胎。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 1, dormancyDays: 90, seasonCycles: 3, gestationSpeciesSpeed: 1.15, birthDifficulty: 1.3, breedTolerance: 0.7,
    impregnationDifficulty: 1.8, orgasmOvulationAmount: 0, identicalProbability: 2, genderRatio: 50,
    companionEggsMean: 0, fetalBulkRatio: 0.85, recoveryCoefficient: 1.1,
    bodySize: 3, bodySizeSd: 0.4, altFormBodySize: null, bodyPlan: "humanoid",
  },
  "沙番族": {
    embryoType: "胎生",
    fetalGrowthShape: "early",
    introductionLine: "Shaphan／Hyrax-folk，典出《圣经》岩穴隐藏者、揉合蹄兔与跳鼠特征的娇小岩漠亚人；虽体型小巧，生理却近于象与有蹄类，孕期反常地漫长、幼仔出生即睁眼善奔，极耐干旱且低耗节能。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 0.75, dormancyDays: 323, seasonCycles: 2, gestationSpeciesSpeed: 1.2, birthDifficulty: 1.4, breedTolerance: 1.8,
    impregnationDifficulty: 1.1, orgasmOvulationAmount: 2, identicalProbability: 5, genderRatio: 50,
    companionEggsMean: 0, fetalBulkRatio: 1.15, recoveryCoefficient: 0.7,
    bodySize: 2, bodySizeSd: 0.3, altFormBodySize: null, bodyPlan: "humanoid",
  },
  "河狸族": {
    embryoType: "胎生",
    fetalGrowthShape: "late",
    introductionLine: "Beaver-folk／Castor，揉合河狸生态与中世纪圣兽寓言的半水生啮齿亚人，独立于速产的啮齿族；厚绒耐寒、擅筑坝封巢护幼，一年一季、一窝数仔，孕期宫颈闭合紧密以防冷水倒灌。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 0.75, dormancyDays: 323, seasonCycles: 2, gestationSpeciesSpeed: 2.6, birthDifficulty: 0.75, breedTolerance: 2.6,
    impregnationDifficulty: 0.85, orgasmOvulationAmount: 2, identicalProbability: 8, genderRatio: 50,
    companionEggsMean: 0, recoveryCoefficient: 0.45,
    bodySize: 3, bodySizeSd: 0.4, altFormBodySize: null, bodyPlan: "humanoid",
  },
  "独眼族": {
    embryoType: "胎生",
    introductionLine: "Cyclops，额生单眼的亚人，涵盖娇小单眼娘与高大独眼工匠；单眼欠缺立体视差但动态视觉敏锐，体格较常人厚实，孕晚重心前移时对距离感影响尤为明显。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 1, dormancyDays: 0, seasonCycles: 1, gestationSpeciesSpeed: 0.8, birthDifficulty: 1.3, breedTolerance: 1.3,
    impregnationDifficulty: 1.5, orgasmOvulationAmount: 0, identicalProbability: 3, genderRatio: 50,
    companionEggsMean: 0, recoveryCoefficient: 1.2,
    bodySize: 5, bodySizeSd: 0.8, altFormBodySize: null, bodyPlan: "humanoid",
  },
  "阿修罗": {
    embryoType: "胎生",
    introductionLine: "Asura，自夜叉析出的多臂战神魔裔，常具四臂或六臂乃至三面特征；胸肩骨骼厚实、代谢与战意俱旺，多胎承载力远胜忌讳双胎的夜叉，产后凭强韧体魄迅速复原。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 0.85, dormancyDays: 0, seasonCycles: 1, gestationSpeciesSpeed: 0.65, birthDifficulty: 2.2, breedTolerance: 2,
    impregnationDifficulty: 0.9, orgasmOvulationAmount: 2, identicalProbability: 8, genderRatio: 50,
    companionEggsMean: 0, recoveryCoefficient: 1.8,
    bodySize: 5, bodySizeSd: 0.5, altFormBodySize: null, bodyPlan: "humanoid",
  },
  "侏儒": {
    embryoType: "胎生",
    introductionLine: "Gnome，带有大地精怪血脉的尖耳小人族，身形娇小幼态如拉拉肥、擅长幻术与精巧工造；较凡人血统的半身人更为长寿且慢育难孕，跨族怀胎时体型落差尤为鲜明。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 1.25, dormancyDays: 0, seasonCycles: 1, gestationSpeciesSpeed: 0.75, birthDifficulty: 2.2, breedTolerance: 0.9,
    impregnationDifficulty: 2.2, orgasmOvulationAmount: 0, identicalProbability: 6, genderRatio: 50,
    companionEggsMean: 0, recoveryCoefficient: 1.6,
    bodySize: 2, bodySizeSd: 0.35, altFormBodySize: null, bodyPlan: "humanoid",
  },
  "树懒族": {
    embryoType: "胎生",
    fetalGrowthShape: "early",
    introductionLine: "Sloth-folk，栖于林冠、代谢迟缓如冷血生物的贫齿亚人，性喜独居慢行；孕期漫长如二趾树懒近乎全年，常倒挂树枝顺重力产下单胎幼崽，耗能极低而复原徐缓。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 1.5, dormancyDays: 90, seasonCycles: 1, gestationSpeciesSpeed: 0.8, birthDifficulty: 0.8, breedTolerance: 0.8,
    impregnationDifficulty: 1.8, orgasmOvulationAmount: 0, identicalProbability: 2, genderRatio: 50,
    companionEggsMean: 0, fetalBulkRatio: 0.8, recoveryCoefficient: 1.5,
    bodySize: 3, bodySizeSd: 0.4, altFormBodySize: null, bodyPlan: "humanoid",
  },
  "臭鼬族": {
    embryoType: "胎生",
    fetalGrowthShape: "late",
    introductionLine: "Skunk-folk，独立于啮齿与鼬科的臭鼬亚人，黑白蓬松大尾与发情腺体气味极具辨识度；春季单季发情、交配诱发排卵并具季节性延迟着床，一窝常产数仔，受惊或发情时费洛蒙气息浓烈。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 0.75, dormancyDays: 330, seasonCycles: 1, gestationSpeciesSpeed: 2.2, birthDifficulty: 0.65, breedTolerance: 2.4,
    impregnationDifficulty: 0.9, orgasmOvulationAmount: 3, identicalProbability: 5, genderRatio: 50,
    companionEggsMean: 0, fetalBulkRatio: 0.65, recoveryCoefficient: 0.45,
    bodySize: 3, bodySizeSd: 0.4, altFormBodySize: null, bodyPlan: "humanoid",
  },

  "原兽族": {
    embryoType: "卵生",
    introductionLine: "Monotreme-folk，原兽亚纲（单孔目）的亚人，下蛋却以乳哺育的哺乳类，排泄与生殖共用泄殖腔；一年一季、一窝一两颗蛋，孵化很快。子项写作原兽族-鸭嘴兽（扁喙蹼足、半水栖，雄性后脚带毒刺）、原兽族-针鼹（背生棘刺、形似刺猬，蛋直接产进腹部育儿袋里孵）。针鼹英名 Echidna 取自希腊神话生下奇美拉、海德拉、刻耳柏洛斯与斯芬克斯的「万妖之母」。刺猬归棘甲族，不归原兽族。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 0.4, dormancyDays: 270, gestationSpeciesSpeed: 10, birthDifficulty: 0.3, breedTolerance: 1,
    impregnationDifficulty: 1.5, orgasmOvulationAmount: 1, identicalProbability: 1, genderRatio: 50,
    companionEggsMean: 0, recoveryCoefficient: 1.5,
    bodySize: 3, bodySizeSd: 0.4, altFormBodySize: null, bodyPlan: "humanoid",
  },
  "鸟族": {
    embryoType: "卵生",
    introductionLine: "Harpy，典型形象为哈比，带翼的鸟类亚人；现代创作已性别比正常化。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 1, dormancyDays: 253, seasonCycles: 4, gestationSpeciesSpeed: 4, birthDifficulty: 0.33, breedTolerance: 1,
    impregnationDifficulty: 0.5, orgasmOvulationAmount: 3, identicalProbability: 15, genderRatio: 50,
    companionEggsMean: 0, recoveryCoefficient: 0.5,
    bodySize: 3, bodySizeSd: 0.4, altFormBodySize: null, bodyPlan: "humanoid",
  },
  "怪鸟类": {
    embryoType: "卵生",
    introductionLine: "Monstrous Bird，异种交配情境中的完整鸟形动物；具体物种写作怪鸟类-鹰、怪鸟类-鸦等。",
    inheritanceMode: "paternal",
    menstrualLengthRatio: 0.15, gestationSpeciesSpeed: 20, birthDifficulty: 0.2, breedTolerance: 1,
    impregnationDifficulty: 0.4, orgasmOvulationAmount: 3, identicalProbability: 1, genderRatio: 50,
    companionEggsMean: 3, recoveryCoefficient: 0.25,
    bodySize: "individual", bodySizeSd: null, altFormBodySize: null, bodyPlan: "beast",
  },  "仙鹤": {
    embryoType: "卵生",
    fetalGrowthShape: "even",
    introductionLine: "Immortal Crane，道家仙人的坐骑，鹤寿千年、餐风饮露，一年一季、一季一两颗蛋，一生只认一个伴侣；化为女子嫁人报恩、夜里拔羽织布的「鹤的报恩」亦归此类。真身是能载人的仙鹤。鹤娘归此类，不写作鸟族-鹤。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 1, dormancyDays: 253, gestationSpeciesSpeed: 1.6, birthDifficulty: 0.5, breedTolerance: 1,
    impregnationDifficulty: 2, orgasmOvulationAmount: 1, identicalProbability: 5, genderRatio: 50,
    companionEggsMean: 0, recoveryCoefficient: 2,
    bodySize: 4, bodySizeSd: 0.4, altFormBodySize: 5, bodyPlan: "humanoid",
  },
  "夜枭": {
    embryoType: "卵生",
    introductionLine: "Strix，夜行独居的鸮羽亚人，飞行无声、转头近乎半圈，一窝数蛋；罗马传说的斯忒里克斯是夜里吸食婴儿之血的鸮形魔女，「女巫（strega）」一词即由此而来。猫头鹰娘归此类，不写作鸟族-鸮。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 1, dormancyDays: 253, gestationSpeciesSpeed: 3, birthDifficulty: 0.5, breedTolerance: 1.2,
    impregnationDifficulty: 1, orgasmOvulationAmount: 2, identicalProbability: 10, genderRatio: 50,
    companionEggsMean: 1, recoveryCoefficient: 0.6,
    bodySize: 3, bodySizeSd: 0.4, altFormBodySize: null, bodyPlan: "humanoid",
  },
  "鸡蛇族": {
    embryoType: "卵生",
    introductionLine: "Cockatrice，鸡翼鸡爪、拖着蛇尾的魔物娘，传说由公鸡所下的蛋孵出，凝视能使人石化。",
    inheritanceMode: "paternal",
    menstrualLengthRatio: 0.75, gestationSpeciesSpeed: 4, birthDifficulty: 0.6, breedTolerance: 1.2,
    impregnationDifficulty: 1, orgasmOvulationAmount: 2, identicalProbability: 5, genderRatio: 50,
    companionEggsMean: 1, recoveryCoefficient: 0.25,
    bodySize: 3, bodySizeSd: 0.4, altFormBodySize: null, bodyPlan: "humanoid",
  },
  "赛壬": {
    embryoType: "卵生",
    introductionLine: "Siren，人身鸟翼、下半身为鱼尾的海妖，以歌声引诱水手；全为雌性，崖边产卵。可借魔法化出人腿。",
    inheritanceMode: "maternal",
    menstrualLengthRatio: 1, dormancyDays: 281, seasonCycles: 3, gestationSpeciesSpeed: 2.5, birthDifficulty: 0.8, breedTolerance: 1,
    impregnationDifficulty: 1.5, orgasmOvulationAmount: 2, identicalProbability: 10, genderRatio: 0,
    companionEggsMean: 1, recoveryCoefficient: 0.6,
    bodySize: 4, bodySizeSd: 0.4, altFormBodySize: 4, bodyPlan: "hybrid",
  },
  "怪植类": {
    embryoType: "卵生",
    fetalGrowthShape: "peak",
    introductionLine: "Monstrous Plant，异种交配情境中的完整植物形魔物，具自花授粉特性；具体物种写作怪植类-食人花、怪植类-藤蔓、怪植类-树妖等。人形的花中少女归爱那温。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 0.8, gestationSpeciesSpeed: 5, birthDifficulty: 0.25, breedTolerance: 1,
    impregnationDifficulty: 1, orgasmOvulationAmount: 6, identicalProbability: 5, genderRatio: null,
    companionEggsMean: 4, recoveryCoefficient: 0.3,
    bodySize: "individual", bodySizeSd: null, altFormBodySize: null, bodyPlan: "beast",
  },
  "爱那温": {
    embryoType: "卵生",
    fetalGrowthShape: "peak",
    introductionLine: "Alraune，花中少女，上身为人、下身为花冠与根系的植系亚人；外表是少女，生理上雌雄同体。雌核遗传：自己受孕才生出爱那温，以花粉让他族受孕则生出对方的纯种。子项可依花种写，例如爱那温-蔷薇。",
    inheritanceMode: "maternal",
    menstrualLengthRatio: 1, dormancyDays: 281, seasonCycles: 3, gestationSpeciesSpeed: 4, birthDifficulty: 0.4, breedTolerance: 1.5,
    impregnationDifficulty: 1, orgasmOvulationAmount: 3, identicalProbability: 5, genderRatio: null,
    companionEggsMean: 2, recoveryCoefficient: 0.25,
    bodySize: 4, bodySizeSd: 0.5, altFormBodySize: null, bodyPlan: "hybrid",
  },
  "群居虫人": {
    embryoType: "卵生",
    introductionLine: "Eusocial Insectfolk，蜜蜂与蚂蚁一类的真社会性虫人，以雌性为绝对多数。",
    inheritanceMode: "maternal",
    menstrualLengthRatio: 0.75, gestationSpeciesSpeed: 5, birthDifficulty: 0.2, breedTolerance: 1.33,
    impregnationDifficulty: 0.2, orgasmOvulationAmount: 8, identicalProbability: 0, genderRatio: 10,
    companionEggsMean: 16, recoveryCoefficient: 0.25,
    bodySize: 3, bodySizeSd: 0.5, altFormBodySize: null, bodyPlan: "humanoid",
  },
  "怪虫类": {
    embryoType: "卵生",
    introductionLine: "Monstrous Insect，异种交配情境中的完整虫形节肢动物与蠕虫；具体物种写作怪虫类-寄生蜂、怪虫类-蚁、怪虫类-蛛、怪虫类-蟹、怪虫类-沙虫等，寄生蜂类以产卵管把卵注入宿主体内。",
    inheritanceMode: "paternal",
    menstrualLengthRatio: 0.15, gestationSpeciesSpeed: 20, birthDifficulty: 0.2, breedTolerance: 2,
    impregnationDifficulty: 0.3, orgasmOvulationAmount: 6, identicalProbability: 0, genderRatio: 50,
    companionEggsMean: 20, recoveryCoefficient: 0.25,
    bodySize: "individual", bodySizeSd: null, altFormBodySize: null, bodyPlan: "beast",
  },
  "沙虫族": {
    embryoType: "卵生",
    fetalGrowthShape: "even",
    introductionLine: "Sandworm，潜行沙海的沙虫族，巨虫口中探出人形上身；鳞片分泌香料（即其乳意），幼体为沙鳟，对震动与水气敏感。雌雄同体、雄核遗传：播种给他族才生出沙虫族，自己受孕时孕育的是纯种外族。完整的巨虫写作怪虫类-沙虫。",
    inheritanceMode: "paternal",
    menstrualLengthRatio: 0.5, gestationSpeciesSpeed: 6, birthDifficulty: 0.3, breedTolerance: 2,
    impregnationDifficulty: 0.5, orgasmOvulationAmount: 5, identicalProbability: 5, genderRatio: null,
    companionEggsMean: 8, recoveryCoefficient: 0.25,
    bodySize: 6, bodySizeSd: 0.8, altFormBodySize: null, bodyPlan: "hybrid",
  },
  "蜥蜴人": {
    embryoType: "卵生",
    introductionLine: "Lizardfolk，又称亚龙人的鳞甲亚人；设定上从部落怪物到与人平起平坐皆有。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 0.75, dormancyDays: 281, seasonCycles: 4, gestationSpeciesSpeed: 2.5, birthDifficulty: 0.8, breedTolerance: 1,
    impregnationDifficulty: 1.5, orgasmOvulationAmount: 3, identicalProbability: 20, genderRatio: 50,
    companionEggsMean: 4, recoveryCoefficient: 0.8,
    bodySize: 4, bodySizeSd: 0.5, altFormBodySize: null, bodyPlan: "humanoid",
  },
  "怪爬虫类": {
    embryoType: "卵生",
    introductionLine: "Monstrous Reptile，异种交配情境中的完整爬虫形动物；具体物种写作怪爬虫类-蛇、怪爬虫类-蜥、怪爬虫类-鳄等。",
    inheritanceMode: "paternal",
    menstrualLengthRatio: 0.5, gestationSpeciesSpeed: 4, birthDifficulty: 0.4, breedTolerance: 2,
    impregnationDifficulty: 0.5, orgasmOvulationAmount: 3, identicalProbability: 1, genderRatio: 50,
    companionEggsMean: 6, recoveryCoefficient: 0.25,
    bodySize: "individual", bodySizeSd: null, altFormBodySize: null, bodyPlan: "beast",
  },  "恐龙族": {
    embryoType: "卵生",
    fetalGrowthShape: "valley",
    introductionLine: "Dinosaur Folk，古代巨兽的后裔，恒温、可生羽毛的鳞甲亚人，真身是完整的恐龙；一年两窝，一窝蛋多。没有龙血与龙力：冷血、偏小的鳞甲亚人写作蜥蜴人，有龙血、龙息的写作龙与他族的混血。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 1, dormancyDays: 200, seasonCycles: 2, gestationSpeciesSpeed: 1.6, birthDifficulty: 1.2, breedTolerance: 2.5,
    impregnationDifficulty: 1.5, orgasmOvulationAmount: 2, identicalProbability: 5, genderRatio: 50,
    companionEggsMean: 2, recoveryCoefficient: 1,
    bodySize: 5, bodySizeSd: 0.6, altFormBodySize: 7, bodyPlan: "humanoid",
  },

  "触手怪": {
    embryoType: "卵生",
    fetalGrowthShape: "even",
    introductionLine: "Tentacle Monster，起源不明、擅长拟态的异形外星群体生命；主要向异族宿主植入同族胚体扩散，真正与宿主发生遗传融合的案例极少。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 0.25, gestationSpeciesSpeed: 10, birthDifficulty: 0.2, breedTolerance: 1.67,
    impregnationDifficulty: 0.25, orgasmOvulationAmount: 9, identicalProbability: 25, genderRatio: -1,
    companionEggsMean: 3, recoveryCoefficient: 0.25,
    bodySize: null, bodySizeSd: null, altFormBodySize: null, bodyPlan: "beast",
  },
  "蜻蛉族": {
    embryoType: "卵生",
    introductionLine: "Dragonfly-folk，古称秋津、英文称作飞龙虫的蜻蜓亚人，四翅悬停、复眼敏锐；幼体水虿栖于水中，雄性交配时会先清除雌性储精囊中的旧精，雌性则点水产卵。雄核遗传：后代随父族。",
    inheritanceMode: "paternal",
    menstrualLengthRatio: 0.5, dormancyDays: 180, seasonCycles: 2, gestationSpeciesSpeed: 7, birthDifficulty: 0.35, breedTolerance: 1.1,
    impregnationDifficulty: 0.6, orgasmOvulationAmount: 4, identicalProbability: 0, genderRatio: 50,
    companionEggsMean: 15, recoveryCoefficient: 0.3,
    bodySize: 3, bodySizeSd: 0.4, altFormBodySize: null, bodyPlan: "humanoid",
  },
  "怪蕈类": {
    embryoType: "卵生",
    fetalGrowthShape: "late",
    introductionLine: "Monstrous Fungus，异种交配情境中的完整蕈类魔物，具自体授粉特性；具体物种写作怪蕈类-寄生菇等。蕈类的类人归玛坦戈。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 0.65, gestationSpeciesSpeed: 6, birthDifficulty: 0.25, breedTolerance: 1,
    impregnationDifficulty: 0.8, orgasmOvulationAmount: 4, identicalProbability: 5, genderRatio: null,
    companionEggsMean: 6, recoveryCoefficient: 0.25,
    bodySize: "individual", bodySizeSd: null, altFormBodySize: null, bodyPlan: "beast",
  },
  "玛坦戈": {
    embryoType: "卵生",
    fetalGrowthShape: "late",
    introductionLine: "Matango，蕈类的类人，头顶伞盖、四处撒播孢子的菌娘。雌雄同体、雄核遗传：孢子让他族受孕才生出玛坦戈，自己受孕时孕育的是纯种外族。完整的蘑菇魔物写作怪蕈类。",
    inheritanceMode: "paternal",
    menstrualLengthRatio: 0.5, gestationSpeciesSpeed: 6, birthDifficulty: 0.3, breedTolerance: 1.2,
    impregnationDifficulty: 0.5, orgasmOvulationAmount: 4, identicalProbability: 30, genderRatio: null,
    companionEggsMean: 8, recoveryCoefficient: 0.25,
    bodySize: 3, bodySizeSd: 0.5, altFormBodySize: null, bodyPlan: "humanoid",
  },
  "米戈": {
    embryoType: "卵生",
    fetalGrowthShape: "late",
    introductionLine: "Mi-go，克苏鲁神话中来自犹格斯的真菌生物，形如长着膜翼与成对附肢的蘑菇虾子，头部是布满触须、会变色的菌褶；性别不定，以菌囊产卵，寻常相机拍不到其身影。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 1.25, dormancyDays: 7, gestationSpeciesSpeed: 2, birthDifficulty: 0.5, breedTolerance: 1.5,
    impregnationDifficulty: 3, orgasmOvulationAmount: 0, identicalProbability: 5, genderRatio: null,
    companionEggsMean: 4, recoveryCoefficient: 0.3,
    bodySize: 4, bodySizeSd: 0.5, altFormBodySize: null, bodyPlan: "beast",
  },
  "海蛞蝓族": {
    embryoType: "卵生",
    introductionLine: "Sea Slug-folk，海兔拟人，下半身是蛞蝓的腹足，可借魔法化出人腿，化人后更娇小；雌雄同体，交配方式奇特（交配列车、阴茎击剑）。陆生的蛞蝓、鼻涕虫归绒虫族。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 0.5, gestationSpeciesSpeed: 6.6, birthDifficulty: 0.25, breedTolerance: 0.65,
    impregnationDifficulty: 0.25, orgasmOvulationAmount: 5, identicalProbability: 10, genderRatio: null,
    companionEggsMean: 9, recoveryCoefficient: 0.9,
    bodySize: 3, bodySizeSd: 0.4, altFormBodySize: 2, bodyPlan: "hybrid",
  },
  "龟族": {
    embryoType: "卵生",
    fetalGrowthShape: "late",
    introductionLine: "Turtle-folk，龟类拟人，长寿而孕期极长。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 1, dormancyDays: 337, gestationSpeciesSpeed: 1.25, birthDifficulty: 0.3, breedTolerance: 1.8,
    impregnationDifficulty: 2, orgasmOvulationAmount: 4, identicalProbability: 15, genderRatio: 50,
    companionEggsMean: 7, recoveryCoefficient: 1.8,
    bodySize: 4, bodySizeSd: 0.4, altFormBodySize: null, bodyPlan: "humanoid",
  },
  "虾蟹族": {
    embryoType: "卵生",
    fetalGrowthShape: "even",
    introductionLine: "Crustacean-folk，蟹、虾、龙虾与寄居蟹一类的十足目甲壳亚人，覆硬壳带螯足、腹下具抱卵瓣可护卵，一窝伴生卵甚多；等足目（大王具足虫、鼠妇）归足具虫族，固着藤壶归卡律布狄斯。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 1, dormancyDays: 281, seasonCycles: 3, gestationSpeciesSpeed: 3.2, birthDifficulty: 0.4, breedTolerance: 1,
    impregnationDifficulty: 2.5, orgasmOvulationAmount: 4, identicalProbability: 20, genderRatio: 50,
    companionEggsMean: 20, recoveryCoefficient: 0.5,
    bodySize: 4, bodySizeSd: 0.5, altFormBodySize: null, bodyPlan: "humanoid",
  },
  "宝箱怪": {
    embryoType: "卵生",
    fetalGrowthShape: "valley",
    introductionLine: "Mimic，宝箱拟态怪，人形少女寄居在宝箱里、以宝箱为壳，可爬出活动；雌雄同体，所产之卵呈金币状。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 1, gestationSpeciesSpeed: 3.34, birthDifficulty: 0.6, breedTolerance: 1.2,
    impregnationDifficulty: 0.6, orgasmOvulationAmount: 6, identicalProbability: 66, genderRatio: null,
    companionEggsMean: 7, recoveryCoefficient: 0.3,
    bodySize: 3, bodySizeSd: 0.5, altFormBodySize: null, bodyPlan: "humanoid",
  },
  "阿拉克涅": {
    embryoType: "卵生",
    introductionLine: "Arachne，上身为人、下身为蜘蛛的亚人，源自希腊神话；络新妇、蜘蛛女同属母系传说，雌核遗传，孩子随母族。可借魔法化出人腿。",
    inheritanceMode: "maternal",
    menstrualLengthRatio: 0.75, gestationSpeciesSpeed: 4, birthDifficulty: 1.5, breedTolerance: 1.33,
    impregnationDifficulty: 2, orgasmOvulationAmount: 6, identicalProbability: 0, genderRatio: 25,
    companionEggsMean: 12, recoveryCoefficient: 0.6,
    bodySize: 5, bodySizeSd: 0.5, altFormBodySize: 4, bodyPlan: "hybrid",
  },
  "百足氏": {
    embryoType: "卵生",
    introductionLine: "Centipede-folk，上身为人、下身为蜈蚣的亚人，雅称天龙；可视为蜈蚣版的阿拉克涅。可借魔法化出人腿。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 1, gestationSpeciesSpeed: 4, birthDifficulty: 3.5, breedTolerance: 1.33,
    impregnationDifficulty: 1.5, orgasmOvulationAmount: 6, identicalProbability: 0, genderRatio: 40,
    companionEggsMean: 10, recoveryCoefficient: 1.3,
    bodySize: 5, bodySizeSd: 0.6, altFormBodySize: 4, bodyPlan: "hybrid",
  },
  "天狗": {
    embryoType: "卵生",
    introductionLine: "Tengu，日系妖怪，形象有鸦、狼、长鼻数种；族群政治性强。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 1, dormancyDays: 253, seasonCycles: 4, gestationSpeciesSpeed: 2, birthDifficulty: 1, breedTolerance: 1,
    impregnationDifficulty: 1, orgasmOvulationAmount: 1, identicalProbability: 20, genderRatio: 50,
    companionEggsMean: 0, recoveryCoefficient: 2,
    bodySize: 4, bodySizeSd: 0.4, altFormBodySize: null, bodyPlan: "humanoid",
  },
  "深潜者": {
    embryoType: "卵生",
    fetalGrowthShape: "late",
    introductionLine: "Deep One，潜伏人类社会的克苏鲁系海洋异种，雄核遗传。本为卵生却伪装成胎生：孕期较人类短，长出似胎盘的组织但养分仍来自卵黄，总以包膜分娩；撕破卵膜即是早产，跳过与产后恢复等长的孵化期，生下的婴儿与人类无异，成年后受深海呼唤才渐渐显出原形（印斯茅斯之相）。",
    inheritanceMode: "paternal",
    menstrualLengthRatio: 1.25, dormancyDays: 7, gestationSpeciesSpeed: 2, birthDifficulty: 1.2, breedTolerance: 1,
    impregnationDifficulty: 0.5, orgasmOvulationAmount: 3, identicalProbability: 10, genderRatio: 75,
    companionEggsMean: 0, recoveryCoefficient: 2,
    bodySize: 4, bodySizeSd: 0.4, altFormBodySize: null, bodyPlan: "humanoid",
  },
  "拜亚基": {
    embryoType: "卵生",
    introductionLine: "Byakhee，哈斯塔的眷族，平时是生有蝠翼的蝙蝠娘，真身则是能载人穿越星际虚空的有翼使魔；与深潜者所属的克苏鲁一系对立。族中多为雌性、雄核遗传：女子怀上外族的孩子会生出纯种外族，因而沦为主人与信徒差遣的孕母，族裔只靠稀有的雄性延续。孕期短、一窝常带数枚伴生卵。",
    inheritanceMode: "paternal",
    menstrualLengthRatio: 0.75, gestationSpeciesSpeed: 3.2, birthDifficulty: 0.6, breedTolerance: 1.5,
    impregnationDifficulty: 1.5, orgasmOvulationAmount: 3, identicalProbability: 10, genderRatio: 25,
    companionEggsMean: 2, recoveryCoefficient: 0.7,
    bodySize: 4, bodySizeSd: 0.5, altFormBodySize: 6, bodyPlan: "humanoid",
  },
  "伊斯族": {
    embryoType: "卵生",
    fetalGrowthShape: "valley",
    introductionLine: "Great Race of Yith，百科全称「伊斯之伟大种族」，能跨越纪元投射心智的古老异星存在；现存形体是其夺占的皱褶圆锥躯壳，顶端伸出双螯、喇叭口与三眼球首四条肢体。无性，产下类似海绵芽球的孢子卵，于水中孵育，形体随宿体而变；天然受孕极难，一旦成孕极易分裂出同卵体。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 1.25, dormancyDays: 14, seasonCycles: 1, gestationSpeciesSpeed: 1.2, birthDifficulty: 1.4, breedTolerance: 2,
    impregnationDifficulty: 4.5, orgasmOvulationAmount: 0, identicalProbability: 45, genderRatio: -1,
    companionEggsMean: 0, recoveryCoefficient: 1.8,
    bodySize: null, bodySizeSd: null, altFormBodySize: null, bodyPlan: "any",
  },
  "狗头人": {
    embryoType: "卵生",
    introductionLine: "Kobold，与哥布林同生态位的小型犬首亚人；却如鸭嘴兽般产卵，分娩负担远低于哥布林。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 0.5, gestationSpeciesSpeed: 5, birthDifficulty: 0.4, breedTolerance: 1,
    impregnationDifficulty: 0.3, orgasmOvulationAmount: 3, identicalProbability: 20, genderRatio: 50,
    companionEggsMean: 1, recoveryCoefficient: 0.4,
    bodySize: 2, bodySizeSd: 0.3, altFormBodySize: null, bodyPlan: "humanoid",
  },
  "陆行鸟": {
    embryoType: "卵生",
    fetalGrowthShape: "late",
    introductionLine: "Ratite／Chocobo-folk，不擅飞翔却善奔跑的高大平胸走禽亚人，鸵鸟、鸸鹋与奇幻陆行鸟皆归此类；所产巨蛋为鸟类之最，结壳偏晚、分娩吃力，多由雄性孵蛋。雄核遗传：孩子随父族。",
    inheritanceMode: "paternal",
    menstrualLengthRatio: 1, dormancyDays: 180, seasonCycles: 2, gestationSpeciesSpeed: 3.2, birthDifficulty: 2, breedTolerance: 2.6,
    impregnationDifficulty: 0.8, orgasmOvulationAmount: 2, identicalProbability: 5, genderRatio: 50,
    companionEggsMean: 1, fetalBulkRatio: 1.6, recoveryCoefficient: 0.8,
    bodySize: 5, bodySizeSd: 0.5, altFormBodySize: null, bodyPlan: "humanoid",
  },
  "企鹅族": {
    embryoType: "卵生",
    fetalGrowthShape: "even",
    introductionLine: "Penguin-folk，栖于寒海、双翼化鳍的水栖鸟类亚人，毛利传说以雷光喻冠企鹅的金眉、以小蓝企鹅为生命之兆；厚脂耐寒，一年一季、一窝一两蛋，常由雄性孵育。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 1, dormancyDays: 280, seasonCycles: 1, gestationSpeciesSpeed: 2.8, birthDifficulty: 0.7, breedTolerance: 2.5,
    impregnationDifficulty: 1.1, orgasmOvulationAmount: 1, identicalProbability: 5, genderRatio: 50,
    companionEggsMean: 0, recoveryCoefficient: 0.9,
    bodySize: 3, bodySizeSd: 0.4, altFormBodySize: null, bodyPlan: "humanoid",
  },
  "禾灵": {
    embryoType: "卵生",
    fetalGrowthShape: "peak",
    introductionLine: "Grain-folk，象征丰收的禾本科植物少女，稻、麦、玉米与竹皆归此类；雌雄同体，孕育如谷穗扬花授粉后历经灌浆充实、完熟结壳，一穗常伴多粒谷卵。雄核遗传：播什么种便长出父方纯种。",
    inheritanceMode: "paternal",
    menstrualLengthRatio: 1, dormancyDays: 180, seasonCycles: 2, gestationSpeciesSpeed: 4.4, birthDifficulty: 0.35, breedTolerance: 1.8,
    impregnationDifficulty: 0.6, orgasmOvulationAmount: 3, identicalProbability: 8, genderRatio: null,
    companionEggsMean: 12, recoveryCoefficient: 0.4,
    bodySize: 4, bodySizeSd: 0.4, altFormBodySize: null, bodyPlan: "humanoid",
  },
  "脉望": {
    embryoType: "卵生",
    introductionLine: "Silverfish／Bookworm-folk，典出《酉阳杂俎》三食神仙字化灵的蠹鱼；身形娇小、尾拖三丝，栖于书阁暗缝、终身蜕皮，雄性留精包由雌性自行拾取受精，产下极小微卵。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 0.75, dormancyDays: 0, seasonCycles: 1, gestationSpeciesSpeed: 5, birthDifficulty: 0.3, breedTolerance: 0.9,
    impregnationDifficulty: 1.5, orgasmOvulationAmount: 2, identicalProbability: 10, genderRatio: 35,
    companionEggsMean: 3, fetalBulkRatio: 0.35, recoveryCoefficient: 0.4,
    bodySize: 2, bodySizeSd: 0.3, altFormBodySize: null, bodyPlan: "humanoid",
  },
  "杜鹃族": {
    embryoType: "卵生",
    introductionLine: "Cuckoo-folk，擅拟态蛋壳花纹的巢寄生鸟类亚人，东方望帝化鹃与欧洲布谷鸟传说皆归此类；孕期极短、产后几乎无须恢复，一季连产多枚单蛋，常偷塞入他族蛋巢抢先孵出。雌核遗传：蛋壳拟态与血脉随母族。",
    inheritanceMode: "maternal",
    menstrualLengthRatio: 0.5, dormancyDays: 180, seasonCycles: 8, gestationSpeciesSpeed: 7.6, birthDifficulty: 0.3, breedTolerance: 1.1,
    impregnationDifficulty: 0.5, orgasmOvulationAmount: 0, identicalProbability: 2, genderRatio: 50,
    companionEggsMean: 0, recoveryCoefficient: 0.1,
    bodySize: 3, bodySizeSd: 0.4, altFormBodySize: null, bodyPlan: "humanoid",
  },
  "穹鹏族": {
    embryoType: "卵生",
    fetalGrowthShape: "late",
    introductionLine: "Ziz／Roc-folk，遮天蔽日的穹苍神鸟，旧约席兹、大鹏金翅鸟、洛克鸟、迦楼罗与振翅成雷的雷鸟皆归此类，与陆地的洪兽族、深渊的渊蛟族并称三巨兽；常态即为七级巨躯、收束化人亦达六级，体外孵育巨卵。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 1.25, dormancyDays: 63, seasonCycles: 1, gestationSpeciesSpeed: 1.8, birthDifficulty: 1.8, breedTolerance: 2.8,
    impregnationDifficulty: 2.8, orgasmOvulationAmount: 1, identicalProbability: 5, genderRatio: 50,
    companionEggsMean: 0, recoveryCoefficient: 1.5,
    bodySize: 7, bodySizeSd: 0.6, altFormBodySize: 6, bodyPlan: "humanoid",
  },
  "怪鱼类": {
    embryoType: "卵生",
    fetalGrowthShape: "early",
    introductionLine: "Monstrous Fish，异种交配情境中的完整鱼形动物，涵盖硬骨鱼与各类水生奇行种；具体物种写作怪鱼类-鲤、怪鱼类-鲑、怪鱼类-深海巨鱼等。人形鱼裔归鱼人、人鱼、鲛人、灯笼鱼族或腔棘鱼。",
    inheritanceMode: "paternal",
    menstrualLengthRatio: 0.25, gestationSpeciesSpeed: 8, birthDifficulty: 0.2, breedTolerance: 2,
    impregnationDifficulty: 0.3, orgasmOvulationAmount: 8, identicalProbability: 0, genderRatio: 50,
    companionEggsMean: 32, recoveryCoefficient: 0.25,
    bodySize: "individual", bodySizeSd: null, altFormBodySize: null, bodyPlan: "beast",
  },
  "飞棍": {
    embryoType: "卵生",
    fetalGrowthShape: "early",
    introductionLine: "Skyfish／Mayfly-kin，揉合蜉蝣意象与「飞棍」都市传说的异星卵生族，生于高速自转的强磁场母星；身侧展半透明波浪翼，在母星节奏极促、爆发产卵，离开母星进入低磁或失磁环境时生物钟失锁、步调放缓。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 0.2, dormancyDays: 0, seasonCycles: 1, gestationSpeciesSpeed: 16, birthDifficulty: 0.3, breedTolerance: 1.2,
    impregnationDifficulty: 0.4, orgasmOvulationAmount: 5, identicalProbability: 0, genderRatio: 50,
    companionEggsMean: 18, recoveryCoefficient: 0.15,
    bodySize: 2, bodySizeSd: 0.3, altFormBodySize: null, bodyPlan: "humanoid",
  },
  "蜂鸟": {
    embryoType: "卵生",
    fetalGrowthShape: "early",
    introductionLine: "Hummingbird／战神裔，揉合蜂鸟战神与难产母魂传说的娇小鸟系亚人，不写作鸟族-蜂鸟。羽翼泛金属虹彩、善悬停倒飞，日间代谢极快须频密摄蜜，能量见底或入夜时可沉入低温蛰伏节流；单窝多仅双卵，蛋重体比极高。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 0.5, dormancyDays: 150, seasonCycles: 4, gestationSpeciesSpeed: 7, birthDifficulty: 1.2, breedTolerance: 1,
    impregnationDifficulty: 0.8, orgasmOvulationAmount: 1, identicalProbability: 15, genderRatio: 50,
    companionEggsMean: 0, fetalBulkRatio: 1.45, recoveryCoefficient: 0.4,
    bodySize: 1, bodySizeSd: 0.3, altFormBodySize: null, bodyPlan: "humanoid",
  },
  "蚊魔": {
    embryoType: "卵生",
    introductionLine: "Mosquito-fiend／Lilith-kin，莉莉丝眷属的魔蚊亚人，口器细长、薄翼轻盈，与别西卜系单胎卵胎生的蝇魔、阿巴顿系群聚迁飞的蝗魔并称三大魔虫；须藉吸血催熟卵群，极速结卵后于水面产下成排卵筏，雌性占绝对多数，雄性仅吸花露。雌核遗传：后代随母族。",
    inheritanceMode: "maternal",
    menstrualLengthRatio: 0.25, dormancyDays: 0, seasonCycles: 1, gestationSpeciesSpeed: 20, birthDifficulty: 0.2, breedTolerance: 1.3,
    impregnationDifficulty: 0.35, orgasmOvulationAmount: 6, identicalProbability: 0, genderRatio: 15,
    companionEggsMean: 24, fetalBulkRatio: 0.3, recoveryCoefficient: 0.15,
    bodySize: 3, bodySizeSd: 0.4, altFormBodySize: null, bodyPlan: "humanoid",
  },
  "足具虫族": {
    embryoType: "卵生",
    fetalGrowthShape: "even",
    introductionLine: "Isopod-folk，虾蟹族近亲的等足目亚人，涵盖深海大王具足虫与陆生潮虫（鼠妇）；背覆节片硬甲、遇险可蜷身护腹，卵粒饱满且伴生卵远少于蟹虾，腹面生有覆卵板育儿囊，常以囊中液态环境随身护卵。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 1.25, dormancyDays: 260, seasonCycles: 2, gestationSpeciesSpeed: 2, birthDifficulty: 0.65, breedTolerance: 1.6,
    impregnationDifficulty: 2, orgasmOvulationAmount: 3, identicalProbability: 10, genderRatio: 50,
    companionEggsMean: 4, recoveryCoefficient: 0.7,
    bodySize: 3, bodySizeSd: 0.6, altFormBodySize: null, bodyPlan: "humanoid",
  },
  "蚯蚓族": {
    embryoType: "卵生",
    fetalGrowthShape: "even",
    introductionLine: "Earthworm-folk／Oligochaeta，寡毛纲环节亚人，肌肤柔润微湿、腰腹间生有一圈色泽较浅的生殖环带；雌雄同体、异体互授，受精卵并不经传统产道，而是由环带分泌黏液鞘褪离身躯凝作卵茧，留于湿土中孵化。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 0.5, dormancyDays: 0, seasonCycles: 1, gestationSpeciesSpeed: 5, birthDifficulty: 0.25, breedTolerance: 1.5,
    impregnationDifficulty: 0.4, orgasmOvulationAmount: 4, identicalProbability: 10, genderRatio: null,
    companionEggsMean: 6, fetalBulkRatio: 0.55, recoveryCoefficient: 0.25,
    bodySize: 3, bodySizeSd: 0.5, altFormBodySize: null, bodyPlan: "humanoid",
  },
  "冢雉族": {
    embryoType: "卵生",
    fetalGrowthShape: "late",
    introductionLine: "Megapode-folk，原型为大洋洲丛冢雉与火山地热鸟的走禽亚人，不写作鸟族-雉；母体从不抱孵，将高蛋黄比的巨卵埋入腐叶发酵冢或火山热沙床，靠环境余温漫长孵化，雏鸟破壳即具飞羽独立奔行。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 0.75, dormancyDays: 218, seasonCycles: 7, gestationSpeciesSpeed: 3.2, birthDifficulty: 1.6, breedTolerance: 2,
    impregnationDifficulty: 0.7, orgasmOvulationAmount: 1, identicalProbability: 3, genderRatio: 50,
    companionEggsMean: 0, fetalBulkRatio: 1.5, recoveryCoefficient: 0.5,
    bodySize: 3, bodySizeSd: 0.4, altFormBodySize: null, bodyPlan: "humanoid",
  },
  "树妖": {
    embryoType: "卵生",
    fetalGrowthShape: "even",
    introductionLine: "Dryad／Phasma-folk，世人眼中的森林树妖与木魅，实为拟态枝叶的䗛目竹节虫与叶脩一脉；林间静止近乎不耗能，几近全雌且具孤雌繁衍倾向，所产硬壳卵拟态如植物种子并带油质体诱蚁搬运护育。雌核遗传：后代随母族。",
    inheritanceMode: "maternal",
    menstrualLengthRatio: 1, dormancyDays: 180, seasonCycles: 3, gestationSpeciesSpeed: 5, birthDifficulty: 0.35, breedTolerance: 1.6,
    impregnationDifficulty: 0.7, orgasmOvulationAmount: 3, identicalProbability: 25, genderRatio: 5,
    companionEggsMean: 8, fetalBulkRatio: 0.45, recoveryCoefficient: 0.35,
    bodySize: 4, bodySizeSd: 0.5, altFormBodySize: null, bodyPlan: "humanoid",
  },
  "蝗魔": {
    embryoType: "卵生",
    fetalGrowthShape: "peak",
    introductionLine: "Locust-fiend／Abaddon-kin，无底坑之王阿巴顿眷属的蝗魔亚人，与莉莉丝系蚊魔、别西卜系蝇魔并称三大魔虫；平时独处温顺如绿蝗，群聚受激则转为黑金披甲的迁飞狂食相，以产卵管埋下泡沫卵囊、遇雨齐发。雄核遗传：后代随父族，蝗魔雄方播散深渊蝗群，母体受异族之种则如散居温蝗般诞下父方纯种。",
    inheritanceMode: "paternal",
    menstrualLengthRatio: 0.5, dormancyDays: 120, seasonCycles: 2, gestationSpeciesSpeed: 12, birthDifficulty: 0.4, breedTolerance: 2.2,
    impregnationDifficulty: 0.3, orgasmOvulationAmount: 6, identicalProbability: 5, genderRatio: 50,
    companionEggsMean: 20, fetalBulkRatio: 0.35, recoveryCoefficient: 0.2,
    bodySize: 3, bodySizeSd: 0.4, altFormBodySize: null, bodyPlan: "humanoid",
  },
  "长生民": {
    embryoType: "卵生",
    fetalGrowthShape: "even",
    introductionLine: "Immortal-kin／Tardigrade-folk，典出《山海经》不死国，肤黑如漆、寿而不老的娇小亚人，实为揉合缓步动物水熊虫隐生奇能的活人，与死气驱动的 [不死]（Undead）全然无关；须借水膜维生，遇旱、极寒或绝境即脱水蜷缩进入隐生休眠，复水如初，常随蜕皮将卵封护于旧壳之中。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 0.75, dormancyDays: 0, seasonCycles: 1, gestationSpeciesSpeed: 6, birthDifficulty: 0.3, breedTolerance: 1.8,
    impregnationDifficulty: 0.8, orgasmOvulationAmount: 3, identicalProbability: 30, genderRatio: 25,
    companionEggsMean: 4, fetalBulkRatio: 0.4, recoveryCoefficient: 0.2,
    bodySize: 2, bodySizeSd: 0.3, altFormBodySize: 1, bodyPlan: "humanoid",
  },
  "鳄族": {
    embryoType: "卵生",
    fetalGrowthShape: "late",
    introductionLine: "Crocodilian／Sobek-kin，披覆厚鳞巨颚的水陆顶级爬虫亚人，埃及鳄神索贝克传说源出此脉；一年一季于水畔筑腐植温床产卵并严密护巢，破壳时甚至以巨口轻衔幼鳄入水。孵化期温度决定子代性别（冷热两端皆偏雌）。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 1, dormancyDays: 300, seasonCycles: 1, gestationSpeciesSpeed: 4, birthDifficulty: 0.9, breedTolerance: 2.6,
    impregnationDifficulty: 1.2, orgasmOvulationAmount: 2, identicalProbability: 4, genderRatio: 50,
    companionEggsMean: 10, fetalBulkRatio: 0.6, recoveryCoefficient: 0.9,
    bodySize: 5, bodySizeSd: 0.5, altFormBodySize: 6, bodyPlan: "humanoid",
  },
  "鲎族": {
    embryoType: "卵生",
    fetalGrowthShape: "even",
    introductionLine: "Horseshoe Crab-folk／Xiphosura，补齐水生螯肢亚门的剑尾目蓝血活化石，背负圆盔硬甲、尾曳锋锐长剑尾，兼具海剑娘英姿；体内流淌抗菌蓝铜血，雌大雄小，常随大潮登滩掘沙产下成簇碧绿珠卵。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 1, dormancyDays: 280, seasonCycles: 2, gestationSpeciesSpeed: 3.5, birthDifficulty: 0.35, breedTolerance: 2.4,
    impregnationDifficulty: 1.4, orgasmOvulationAmount: 5, identicalProbability: 5, genderRatio: 45,
    companionEggsMean: 24, fetalBulkRatio: 0.3, recoveryCoefficient: 1.1,
    bodySize: 4, bodySizeSd: 0.4, altFormBodySize: null, bodyPlan: "humanoid",
  },
  "人鱼": {
    embryoType: "卵胎生",
    introductionLine: "Mermaid，以鱼尾替代双足的美人鱼；可借魔法置换双足上陆。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 1, gestationSpeciesSpeed: 0.8, birthDifficulty: 1.5, breedTolerance: 0.75,
    impregnationDifficulty: 2, orgasmOvulationAmount: 2, identicalProbability: 20, genderRatio: 50,
    companionEggsMean: 0, recoveryCoefficient: 2.5,
    bodySize: 4, bodySizeSd: 0.4, altFormBodySize: null, bodyPlan: "hybrid",
  },
  "鱼人": {
    embryoType: "卵胎生",
    fetalGrowthShape: "late",
    introductionLine: "Fishfolk，硬骨鱼系的海中亚人，人形而带鱼鳍、鳞片与粗尾鳍，可视为海中的精灵——孕期长、产子少。萨尔达的佐拉族属此；鲨、鳐等软骨鱼归鲛人。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 1, dormancyDays: 281, seasonCycles: 3, gestationSpeciesSpeed: 0.5, birthDifficulty: 2, breedTolerance: 1,
    impregnationDifficulty: 3, orgasmOvulationAmount: 0, identicalProbability: 2, genderRatio: 50,
    companionEggsMean: 0, recoveryCoefficient: 5,
    bodySize: 4, bodySizeSd: 0.5, altFormBodySize: null, bodyPlan: "humanoid",
  },
  "鲛人": {
    embryoType: "卵胎生",
    fetalGrowthShape: "human",
    introductionLine: "Shark-folk／Jiaoren，软骨鱼系的海中亚人，鲨与鳐皆归此类（子项写作鲛人-鲨、鲛人-魟）；上身为人、下身为鲨尾，泣泪成珠。子宫里常伴有不发育的营养卵供胎儿取食，可借魔法化出人腿。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 1, dormancyDays: 337, gestationSpeciesSpeed: 0.4, birthDifficulty: 1.5, breedTolerance: 1.5,
    impregnationDifficulty: 1.5, orgasmOvulationAmount: 2, identicalProbability: 5, genderRatio: 50,
    companionEggsMean: 2, recoveryCoefficient: 2.5,
    bodySize: 5, bodySizeSd: 0.5, altFormBodySize: 4, bodyPlan: "hybrid",
  },
  "斯库拉": {
    embryoType: "卵胎生",
    introductionLine: "Scylla，章鱼乌贼一类，以触腕替代双足；无须变形即可上陆，亦可借魔法化出人腿。雌核遗传，孩子随母族。",
    inheritanceMode: "maternal",
    menstrualLengthRatio: 0.5, gestationSpeciesSpeed: 1, birthDifficulty: 3, breedTolerance: 0.45,
    impregnationDifficulty: 1, orgasmOvulationAmount: 2, identicalProbability: 5, genderRatio: 33,
    companionEggsMean: 10, recoveryCoefficient: 10,
    bodySize: 5, bodySizeSd: 0.6, altFormBodySize: 4, bodyPlan: "hybrid",
  },
  "独居虫人": {
    embryoType: "卵生",
    introductionLine: "Solitary Insectfolk，与群居虫人相对的独居性虫人；蝶、蛾、螳螂、甲虫等不带神魔或异星血脉的寻常虫娘皆归此，具体物种写作独居虫人-凤蝶、独居虫人-螳螂等，已自成一族者（如蜻蛉族、星繭族、圣甲虫、双生螳螂）从其本族；部分会将卵寄入异族代孕孵化。完整的巨虫写作怪虫类。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 0.5, gestationSpeciesSpeed: 8, birthDifficulty: 0.5, breedTolerance: 1,
    impregnationDifficulty: 0.5, orgasmOvulationAmount: 4, identicalProbability: 0, genderRatio: 30,
    companionEggsMean: 6, recoveryCoefficient: 0.25,
    bodySize: 3, bodySizeSd: 0.6, altFormBodySize: null, bodyPlan: "humanoid",
  },
  "双生螳螂": {
    embryoType: "卵胎生",
    fetalGrowthShape: "peak",
    introductionLine: "Twin Mantis，与铁线虫共生演化的螳螂虫娘：铁线虫卵早早孵化、钻进螳螂卵里一同发育，每颗卵都是一对。族中雌多雄少。一般的螳螂娘写作独居虫人。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 0.5, gestationSpeciesSpeed: 2.5, birthDifficulty: 0.6, breedTolerance: 1.2,
    impregnationDifficulty: 0.6, orgasmOvulationAmount: 3, identicalProbability: 50, genderRatio: 20,
    companionEggsMean: 10, recoveryCoefficient: 0.25,
    bodySize: 4, bodySizeSd: 0.5, altFormBodySize: null, bodyPlan: "humanoid",
  },
  "蝇魔": {
    embryoType: "卵胎生",
    fetalGrowthShape: "peak",
    introductionLine: "Beelzebub-kin，蝇王别西卜的眷属，与莉莉丝系蚊魔、阿巴顿系蝗魔并称三大魔虫：复眼、薄翅、细长腹节的蝇娘，个子娇小却魔力惊人，能高速飞行。生殖仿采采蝇：一次只怀一只幼体，卵在宫内孵化后靠子宫里的乳腺分泌喂养，临盆时产下几乎与母体等重、落地就能爬行的幼虫，生完很快又能再孕；只有一胎，没有卵胎生的同胞相残。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 0.4, gestationSpeciesSpeed: 5, birthDifficulty: 3, breedTolerance: 1.5,
    impregnationDifficulty: 0.5, orgasmOvulationAmount: 0, identicalProbability: 0, genderRatio: 40,
    companionEggsMean: 0, recoveryCoefficient: 0.25, fetalBulkRatio: 1.5,
    bodySize: 3, bodySizeSd: 0.4, altFormBodySize: null, bodyPlan: "humanoid",
  },
  "炉蚜": {
    embryoType: "卵胎生",
    fetalGrowthShape: "late",
    introductionLine: "Ovenaphis，娇小的四臂蚜虫娘，蜜色肌肤、琥珀小翅，腹部天生圆润；自己的胚胎无法单独存活，须先为他族代孕，再把自己的受精卵嵌进代孕胎儿体内，借它当外壳一同孕育。翅膀分泌的蜜露即其乳意。",
    inheritanceMode: "maternal",
    menstrualLengthRatio: 1, gestationSpeciesSpeed: 0.8, birthDifficulty: 1.5, breedTolerance: 0.5,
    impregnationDifficulty: 0.5, orgasmOvulationAmount: 1, identicalProbability: 0, genderRatio: 0,
    companionEggsMean: 0, recoveryCoefficient: 3.8,
    bodySize: 3, bodySizeSd: 0.4, altFormBodySize: null, bodyPlan: "humanoid",
  },  "蜚蠊族": {
    embryoType: "卵胎生",
    fetalGrowthShape: "peak",
    introductionLine: "Roachfolk，打不死、什么都吃的蟑螂亚人，甲翅油亮、触角修长；卵鞘留在体内孵化，一次产下一窝。现实中的硬蠊多为卵胎生，太平洋折翅蠊更会分泌乳汁哺育胚胎。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 0.5, gestationSpeciesSpeed: 2.5, birthDifficulty: 0.6, breedTolerance: 2,
    impregnationDifficulty: 0.4, orgasmOvulationAmount: 2, identicalProbability: 5, genderRatio: 50,
    companionEggsMean: 6, recoveryCoefficient: 0.3,
    bodySize: 3, bodySizeSd: 0.5, altFormBodySize: null, bodyPlan: "humanoid",
  },

  "绒虫族": {
    embryoType: "卵胎生",
    fetalGrowthShape: "peak",
    introductionLine: "Velvet Worm-folk，外形像陆生蛞蝓的柔软虫娘：天鹅绒般湿软的身躯、下身成排短肉足，能喷黏液缠住猎物；蛞蝓、鼻涕虫一类的陆生软体人外归此。原型是栉蚕：胎盘胎生、孕期长达一年多，常同时怀着不同大小的数胎，雌多雄少。可借魔法化出人腿。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 1, dormancyDays: 281, seasonCycles: 3, gestationSpeciesSpeed: 0.6, birthDifficulty: 0.8, breedTolerance: 1.2,
    impregnationDifficulty: 0.8, orgasmOvulationAmount: 2, identicalProbability: 0, genderRatio: 30,
    companionEggsMean: 1, recoveryCoefficient: 1.1,
    bodySize: 3, bodySizeSd: 0.5, altFormBodySize: 3, bodyPlan: "hybrid",
  },
  "蛇人": {
    embryoType: "卵胎生",
    fetalGrowthShape: "late",
    introductionLine: "Lamia，上身为人、下身为蛇的亚人，形象参考拉米亚。可借魔法化出人腿。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 1, dormancyDays: 337, gestationSpeciesSpeed: 1, birthDifficulty: 1.2, breedTolerance: 2,
    impregnationDifficulty: 1, orgasmOvulationAmount: 2, identicalProbability: 10, genderRatio: 50,
    companionEggsMean: 0, recoveryCoefficient: 1.2,
    bodySize: 5, bodySizeSd: 0.5, altFormBodySize: 4, bodyPlan: "hybrid",
  },
  "蛙族": {
    embryoType: "卵胎生",
    fetalGrowthShape: "late",
    introductionLine: "Frogfolk，蛙类拟人，孕期中段母体所处环境偏热时子代偏雄（基准雄率 50%），出生前性别未定。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 0.5, dormancyDays: 281, seasonCycles: 6, gestationSpeciesSpeed: 3.3, birthDifficulty: 0.25, breedTolerance: 1,
    impregnationDifficulty: 0.7, orgasmOvulationAmount: 4, identicalProbability: 10, genderRatio: 50,
    companionEggsMean: 35, recoveryCoefficient: 0.25,
    bodySize: 3, bodySizeSd: 0.4, altFormBodySize: null, bodyPlan: "humanoid",
  },
  "蝾螈族": {
    embryoType: "卵胎生",
    introductionLine: "Salamander-folk，蝾螈拟人的两栖亚人，皮肤湿润、拖着扁尾，再生力极强；子项可写作蝾螈族-沙罗曼达（火蝾螈，尾端燃焰，传说中的火之精灵）、蝾螈族-六角恐龙（美西螈，头生外鳃、终生保有幼态）。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 1, dormancyDays: 281, seasonCycles: 3, gestationSpeciesSpeed: 1.25, birthDifficulty: 0.6, breedTolerance: 1.5,
    impregnationDifficulty: 1, orgasmOvulationAmount: 2, identicalProbability: 10, genderRatio: 50,
    companionEggsMean: 2, recoveryCoefficient: 0.3,
    bodySize: 4, bodySizeSd: 0.6, altFormBodySize: null, bodyPlan: "humanoid",
  },
  "眼魔": {
    embryoType: "卵胎生",
    introductionLine: "Oculoid／Gazer，眼魔：额上生有单眼的人形少女，背后伸出多条末端带眼的触手，以目光施展各种魔眼。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 1.25, dormancyDays: 21, gestationSpeciesSpeed: 1.25, birthDifficulty: 0.5, breedTolerance: 0.75,
    impregnationDifficulty: 3, orgasmOvulationAmount: 1, identicalProbability: 2, genderRatio: 50,
    companionEggsMean: 0, recoveryCoefficient: 1.1,
    bodySize: 4, bodySizeSd: 0.5, altFormBodySize: null, bodyPlan: "humanoid",
  },
  "水母族": {
    embryoType: "卵胎生",
    introductionLine: "Jellyfish-folk，水母拟人，伞盖与触手垂落如裙摆；幼体（水螅体）与成体（水母体）形态差异极大。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 1, gestationSpeciesSpeed: 1.25, birthDifficulty: 0.2, breedTolerance: 0.65,
    impregnationDifficulty: 0.33, orgasmOvulationAmount: 5, identicalProbability: 50, genderRatio: null,
    companionEggsMean: 14, recoveryCoefficient: 0.6,
    bodySize: 4, bodySizeSd: 0.5, altFormBodySize: null, bodyPlan: "humanoid",
  },
  "海马族": {
    embryoType: "卵胎生",
    fetalGrowthShape: "peak",
    introductionLine: "Seahorse-folk，海马与海龙一类（海龙科）拟人的海系亚人，属雄性孕育系，腹下具育儿袋；形如男孕的人鱼，下半身是卷曲的海马尾，可借魔法化出人腿。",
    inheritanceMode: "paternal",
    menstrualLengthRatio: 0.5, dormancyDays: 225, seasonCycles: 10, gestationSpeciesSpeed: 0.625, birthDifficulty: 2, breedTolerance: 0.8,
    impregnationDifficulty: 4, orgasmOvulationAmount: 2, identicalProbability: 25, genderRatio: 66,
    companionEggsMean: 12, recoveryCoefficient: 0.5,
    bodySize: 4, bodySizeSd: 0.4, altFormBodySize: null, bodyPlan: "hybrid",
  },
  "棘皮族": {
    embryoType: "卵胎生",
    introductionLine: "Echinoderm-folk，海参、海胆与海百合等棘皮亚人，五辐对称、再生力强，部分于体腔内卵胎生育幼；魔化海星分支归单卡拉比族。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 1, gestationSpeciesSpeed: 0.8, birthDifficulty: 0.4, breedTolerance: 2,
    impregnationDifficulty: 1, orgasmOvulationAmount: 3, identicalProbability: 30, genderRatio: 50,
    companionEggsMean: 6, recoveryCoefficient: 0.25,
    bodySize: 4, bodySizeSd: 0.6, altFormBodySize: null, bodyPlan: "humanoid",
  },
  "河童": {
    embryoType: "卵胎生",
    introductionLine: "Kappa，头顶盛水皿的日系妖怪，蛙族的妖系分支。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 1, gestationSpeciesSpeed: 0.8, birthDifficulty: 1.5, breedTolerance: 1.5,
    impregnationDifficulty: 2.5, orgasmOvulationAmount: 1, identicalProbability: 15, genderRatio: 50,
    companionEggsMean: 0, recoveryCoefficient: 2.5,
    bodySize: 3, bodySizeSd: 0.3, altFormBodySize: null, bodyPlan: "humanoid",
  },
  "梅杜莎": {
    embryoType: "卵胎生",
    fetalGrowthShape: "late",
    introductionLine: "Medusa，蛇人沾妖后独立演化的分支，发为群蛇；比蛇人更难受孕、孕期更长。可借魔法化出人腿。",
    inheritanceMode: "maternal",
    menstrualLengthRatio: 1.25, dormancyDays: 7, gestationSpeciesSpeed: 0.7, birthDifficulty: 1.5, breedTolerance: 1,
    impregnationDifficulty: 2.5, orgasmOvulationAmount: 1, identicalProbability: 5, genderRatio: 50,
    companionEggsMean: 0, recoveryCoefficient: 4.3,
    bodySize: 5, bodySizeSd: 0.5, altFormBodySize: 4, bodyPlan: "hybrid",
  },
  "蝎罗氏": {
    embryoType: "卵胎生",
    fetalGrowthShape: "valley",
    introductionLine: "Scorpion-folk，带蝎尾、螯钳与甲壳的亚人，人形占比高于阿拉克涅；幼体出生后会攀在母体背上一段时间。可借魔法化出人腿，化人后身形较娇小。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 1, gestationSpeciesSpeed: 1.25, birthDifficulty: 1.2, breedTolerance: 1.8,
    impregnationDifficulty: 1.5, orgasmOvulationAmount: 3, identicalProbability: 0, genderRatio: 40,
    companionEggsMean: 6, recoveryCoefficient: 0.8,
    bodySize: 4, bodySizeSd: 0.5, altFormBodySize: 3, bodyPlan: "hybrid",
  },
  "华根蕴果": {
    embryoType: "卵胎生",
    fetalGrowthShape: "valley",
    introductionLine: "Huagen Fruit，修仙系的灵植族：胎内由一颗种子发芽结出灵果，雌性生为仙果娘（桃、梨等灵果皆可），雄性则是同株异位发育的灵根人参精，伴生的嫩参灵果是珍贵灵物。雌核遗传；栖于小灵地，以食人藤蔓捕食散修。",
    inheritanceMode: "maternal",
    menstrualLengthRatio: 1, dormancyDays: 337, gestationSpeciesSpeed: 0.4, birthDifficulty: 0.8, breedTolerance: 2,
    impregnationDifficulty: 3, orgasmOvulationAmount: 0, identicalProbability: 35, genderRatio: 50,
    companionEggsMean: 1, recoveryCoefficient: 1,
    bodySize: 3, bodySizeSd: 0.5, altFormBodySize: null, bodyPlan: "humanoid",
  },
  "灯笼鱼族": {
    embryoType: "卵胎生",
    fetalGrowthShape: "peak",
    introductionLine: "Anglerfish-folk，额悬发光诱饵的深海鱼人，雌性高大独居、雄性娇小；交配时雄方寄生融合于母体，令雌性拥有近乎终生的储精能力。雌核遗传：由母体主导、孩子随母族。",
    inheritanceMode: "maternal",
    menstrualLengthRatio: 1.25, dormancyDays: 180, seasonCycles: 1, gestationSpeciesSpeed: 0.8, birthDifficulty: 0.9, breedTolerance: 2,
    impregnationDifficulty: 0.3, orgasmOvulationAmount: 3, identicalProbability: 5, genderRatio: 20,
    companionEggsMean: 6, recoveryCoefficient: 1.2,
    bodySize: 5, bodySizeSd: 0.8, altFormBodySize: null, bodyPlan: "hybrid",
  },
  "蜃族": {
    embryoType: "卵胎生",
    fetalGrowthShape: "late",
    introductionLine: "Shen／Bivalve-folk，栖于巨贝中的双壳贝类人外，吐雾成楼之蜃与蛤女房传说皆归此类；雌雄同体、于鳃腔卵胎生育幼，伴生卵常凝成珍珠。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 1.25, dormancyDays: 180, seasonCycles: 1, gestationSpeciesSpeed: 0.7, birthDifficulty: 0.8, breedTolerance: 3,
    impregnationDifficulty: 1.4, orgasmOvulationAmount: 2, identicalProbability: 10, genderRatio: null,
    companionEggsMean: 8, recoveryCoefficient: 1.2,
    bodySize: 4, bodySizeSd: 0.5, altFormBodySize: 5, bodyPlan: "hybrid",
  },
  "避役族": {
    embryoType: "卵胎生",
    fetalGrowthShape: "valley",
    introductionLine: "Chameleon-folk，古称避役的变色龙亚人，非洲创世神话中背负永生迟到宿命的慢行使者；善拟态独居、可长期储精，以透明薄膜包裹幼体直接产出，落地即破膜爬行。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 1, dormancyDays: 180, seasonCycles: 1, gestationSpeciesSpeed: 1.4, birthDifficulty: 0.55, breedTolerance: 1.4,
    impregnationDifficulty: 1, orgasmOvulationAmount: 3, identicalProbability: 8, genderRatio: 50,
    companionEggsMean: 1, recoveryCoefficient: 0.8,
    bodySize: 3, bodySizeSd: 0.4, altFormBodySize: null, bodyPlan: "humanoid",
  },
  "渊蛟族": {
    embryoType: "卵胎生",
    fetalGrowthShape: "late",
    introductionLine: "Leviathan-folk，统御深渊的上位水栖巨蛟，旧约海怪利维坦与深海龙王皆归此类，与陆地的洪兽族、天空的穹鹏族并称三巨兽；常态即为七级巨躯、收束化人亦达六级，孕期漫长、耐受深海高压，卵于体内孵出后全赖母体子宫乳哺育。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 1.5, dormancyDays: 70, seasonCycles: 1, gestationSpeciesSpeed: 0.35, birthDifficulty: 2.8, breedTolerance: 3.8,
    impregnationDifficulty: 3, orgasmOvulationAmount: 1, identicalProbability: 10, genderRatio: 50,
    companionEggsMean: 0, recoveryCoefficient: 4.5,
    bodySize: 7, bodySizeSd: 0.6, altFormBodySize: 6, bodyPlan: "humanoid",
  },
  "腔棘鱼": {
    embryoType: "卵胎生",
    fetalGrowthShape: "late",
    introductionLine: "Coelacanth，隐居深海岩洞的活化石肉鳍鱼亚人，素称「深海长老」；上身人形、下身带叶状偶鳍与厚重蓝灰骨鳞鱼尾，可借魔法化出人腿。低代谢极长寿，孕期绵延约五年（全表最长），幼裔于宫内长成近乎小型成体方才产出。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 1.5, dormancyDays: 330, seasonCycles: 1, gestationSpeciesSpeed: 0.15, birthDifficulty: 2.2, breedTolerance: 2.2,
    impregnationDifficulty: 3.5, orgasmOvulationAmount: 0, identicalProbability: 2, genderRatio: 50,
    companionEggsMean: 0, fetalBulkRatio: 1.5, recoveryCoefficient: 6,
    bodySize: 5, bodySizeSd: 0.5, altFormBodySize: 4, bodyPlan: "hybrid",
  },
  "阳螺": {
    embryoType: "卵胎生",
    fetalGrowthShape: "even",
    introductionLine: "Brotia／淡水胎生螺，背负螺旋高塔硬壳的淡水腹足亚人，可借魔法化出人腿，化人后更娇小；育儿囊呈多阶段分层堆叠，常同时容纳卵团、嫩幼与已开始钙化生壳的小螺，部分支系具孤雌生殖倾向。雌核遗传，后代随母族。",
    inheritanceMode: "maternal",
    menstrualLengthRatio: 0.75, dormancyDays: 0, seasonCycles: 1, gestationSpeciesSpeed: 1.5, birthDifficulty: 0.9, breedTolerance: 2,
    impregnationDifficulty: 0.7, orgasmOvulationAmount: 3, identicalProbability: 25, genderRatio: 15,
    companionEggsMean: 6, recoveryCoefficient: 0.5,
    bodySize: 3, bodySizeSd: 0.4, altFormBodySize: 2, bodyPlan: "hybrid",
  },
  "蜾捻族": {
    embryoType: "卵胎生",
    fetalGrowthShape: "valley",
    introductionLine: "Guonian-kin，三层超寄生族群。寄生蜂以细腰和长产卵器为特征，腹节里蜷伏着捻翅虫群，虫体内又寄居着能改写心志的菌灵。旧谣所唱的「螟蛉有子，祝曰类我」，说的正是三者共传一脉。雌核遗传，所育皆归同族。",
    inheritanceMode: "maternal",
    menstrualLengthRatio: 0.6, dormancyDays: 0, seasonCycles: 1, gestationSpeciesSpeed: 2, birthDifficulty: 1, breedTolerance: 1.3,
    impregnationDifficulty: 0.6, orgasmOvulationAmount: 2, identicalProbability: 30, genderRatio: 15,
    companionEggsMean: 8, recoveryCoefficient: 0.5,
    bodySize: 3, bodySizeSd: 0.4, altFormBodySize: null, bodyPlan: "humanoid",
  },
  "本耶普": {
    embryoType: "卵胎生",
    fetalGrowthShape: "late",
    introductionLine: "Bunyip，澳洲原住民传说中的淡水沼泽水兽半人形，上身人形、下身覆着防水厚毛皮的修长水兽蛇尾，可借魔法化出人腿；习于低温泥泽伏击，孕期偏长、寒季可延缓发育，孕期中段偏冷时子代偏雌（出生前性别未定）。雄核遗传，后代随父族。",
    inheritanceMode: "paternal",
    menstrualLengthRatio: 1, dormancyDays: 337, seasonCycles: 1, gestationSpeciesSpeed: 0.85, birthDifficulty: 1.3, breedTolerance: 2.2,
    impregnationDifficulty: 1.5, orgasmOvulationAmount: 1, identicalProbability: 8, genderRatio: 50,
    companionEggsMean: 0, recoveryCoefficient: 1.4,
    bodySize: 5, bodySizeSd: 0.5, altFormBodySize: 4, bodyPlan: "hybrid",
  },
  "单卡拉比族": {
    embryoType: "卵胎生",
    introductionLine: "Decarabia-folk，自棘皮族析出的魔化海星亚人，原型源自五芒星魔神单卡拉比，体表缀有星芒纹路与幽光单眼；体内五道辐射状腔室可多点同步育幼，受创时甚至能断肢再生裹护卵幼，恢复力冠绝卵胎生。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 1, dormancyDays: 0, seasonCycles: 1, gestationSpeciesSpeed: 0.9, birthDifficulty: 0.45, breedTolerance: 2.6,
    impregnationDifficulty: 1.4, orgasmOvulationAmount: 4, identicalProbability: 45, genderRatio: 50,
    companionEggsMean: 5, recoveryCoefficient: 0.2,
    bodySize: 4, bodySizeSd: 0.5, altFormBodySize: null, bodyPlan: "humanoid",
  },
  "卡律布狄斯": {
    embryoType: "卵胎生",
    fetalGrowthShape: "late",
    introductionLine: "Charybdis，揉合希腊漩涡海怪与藤壶生态的固着海族，与斯库拉隔海峡相对；下身嵌于厚重石灰岩状固着甲壳中，借吸吐海流捕食，雌雄同体、于外套膜腔内卵胎生育幼，待大潮汐时集束喷排满腔幼体。雄核遗传，后代随父族。",
    inheritanceMode: "paternal",
    menstrualLengthRatio: 1, dormancyDays: 180, seasonCycles: 3, gestationSpeciesSpeed: 0.9, birthDifficulty: 0.7, breedTolerance: 3.2,
    impregnationDifficulty: 0.8, orgasmOvulationAmount: 5, identicalProbability: 10, genderRatio: null,
    companionEggsMean: 25, recoveryCoefficient: 0.9,
    bodySize: 5, bodySizeSd: 0.6, altFormBodySize: 4, bodyPlan: "hybrid",
  },
  "寄木族": {
    embryoType: "卵胎生",
    fetalGrowthShape: "peak",
    introductionLine: "Mistletoe-thrips／Gall-kin，揉合寄生植物槲寄生与缨翅目管尾蓟马的树栖亚人，背生流苏薄翼、善以吸器扎入巨木汲养并诱导宿木结出虫瘿巢室；卵于母腹内孵化后直产带翼幼灵，群居护瘿、雌多雄少。雌核遗传：后代随母族。",
    inheritanceMode: "maternal",
    menstrualLengthRatio: 0.75, dormancyDays: 120, seasonCycles: 2, gestationSpeciesSpeed: 3, birthDifficulty: 0.6, breedTolerance: 1.8,
    impregnationDifficulty: 0.7, orgasmOvulationAmount: 3, identicalProbability: 20, genderRatio: 20,
    companionEggsMean: 4, fetalBulkRatio: 0.5, recoveryCoefficient: 0.45,
    bodySize: 2, bodySizeSd: 0.4, altFormBodySize: null, bodyPlan: "humanoid",
  },
  "海蝶族": {
    embryoType: "卵胎生",
    fetalGrowthShape: "even",
    introductionLine: "Sea Angel／Gymnosomata，又称裸海蝶的极海透明亚人，通体澄澈、振翼游弋如冰海天使，唯捕食或动情时头冠裂开六条口锥触手显露反差真貌；雌雄同体、极耐饥寒，半透明体腔内可直接映见胚胎流光。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 0.8, dormancyDays: 0, seasonCycles: 1, gestationSpeciesSpeed: 1.8, birthDifficulty: 0.25, breedTolerance: 1.1,
    impregnationDifficulty: 0.5, orgasmOvulationAmount: 4, identicalProbability: 20, genderRatio: null,
    companionEggsMean: 8, fetalBulkRatio: 0.4, recoveryCoefficient: 0.5,
    bodySize: 2, bodySizeSd: 0.3, altFormBodySize: null, bodyPlan: "humanoid",
  },
  "曼德拉草": {
    embryoType: "卵胎生",
    fetalGrowthShape: "late",
    introductionLine: "Mandrake／Mangrove-kin，以红树林胎生苗为生理本体的潮间带植系亚人，常半埋盐泽泥滩、强行拔起时会发出震慑心神的尖啸；雌雄同体，受精种子不离母体而径自萌发为带根人形幼苗，成熟脱落直插泥沼扎根。雌核遗传：后代随母族。",
    inheritanceMode: "maternal",
    menstrualLengthRatio: 1, dormancyDays: 150, seasonCycles: 2, gestationSpeciesSpeed: 1.1, birthDifficulty: 0.7, breedTolerance: 1.8,
    impregnationDifficulty: 0.9, orgasmOvulationAmount: 2, identicalProbability: 15, genderRatio: null,
    companionEggsMean: 3, fetalBulkRatio: 0.8, recoveryCoefficient: 0.7,
    bodySize: 2, bodySizeSd: 0.4, altFormBodySize: null, bodyPlan: "humanoid",
  },
  "西方龙": {
    embryoType: "胎转卵生",
    introductionLine: "Western Dragon，近似 D&D 的西方巨龙，可在人态与完全龙形间转换；性欲旺盛、乐于跨种族交配，龙卵产量也高于东方龙。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 1.5, dormancyDays: 70, gestationSpeciesSpeed: 0.25, birthDifficulty: 4, breedTolerance: 3,
    impregnationDifficulty: 2, orgasmOvulationAmount: 2, identicalProbability: 25, genderRatio: 50,
    companionEggsMean: 0, recoveryCoefficient: 7,
    bodySize: 5, bodySizeSd: 0.5, altFormBodySize: 7, bodyPlan: "humanoid",
  },
  "东方龙": {
    embryoType: "胎转卵生",
    introductionLine: "Eastern Dragon，汲取天地灵气的东方神龙，可化为人形；孕期漫长而自身承载耐受很低，产后需要长期恢复。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 1.5, dormancyDays: 70, gestationSpeciesSpeed: 0.25, birthDifficulty: 4, breedTolerance: 1 / 3,
    impregnationDifficulty: 5, orgasmOvulationAmount: 0, identicalProbability: 5, genderRatio: 50,
    companionEggsMean: 0, recoveryCoefficient: 10,
    bodySize: 4, bodySizeSd: 0.5, altFormBodySize: 7, bodyPlan: "humanoid",
  },
  "羽蛇": {
    embryoType: "胎转卵生",
    introductionLine: "Feathered Serpent，奎查尔科亚特尔一类、身披彩羽的有翼蛇神（阿兹特克、玛雅神话），可在人态与完全态之间转换；有翼有羽，与东方龙、蛇人区隔。传说其母吞玉成孕、难产而亡，又与昏星之神修洛特尔为孪生，故易受孕、难分娩、多双生，孕期约一个金星会合周期。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 1.25, dormancyDays: 49, gestationSpeciesSpeed: 0.5, birthDifficulty: 4.5, breedTolerance: 1.5,
    impregnationDifficulty: 1, orgasmOvulationAmount: 0, identicalProbability: 40, genderRatio: 50,
    companionEggsMean: 0, recoveryCoefficient: 6,
    bodySize: 4, bodySizeSd: 0.4, altFormBodySize: 6, bodyPlan: "humanoid",
  },
  "海德拉": {
    embryoType: "胎转卵生",
    introductionLine: "Hydra，多头龙族，一具身躯生有多个头颅，仍是单一个体；以断首再生著称，是胎转卵生中产后恢复最快的一族。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 1.25, dormancyDays: 21, gestationSpeciesSpeed: 0.4, birthDifficulty: 3, breedTolerance: 1.5,
    impregnationDifficulty: 4, orgasmOvulationAmount: 1, identicalProbability: 5, genderRatio: 50,
    companionEggsMean: 0, recoveryCoefficient: 1.5,
    bodySize: 5, bodySizeSd: 0.5, altFormBodySize: 7, bodyPlan: "humanoid",
  },
  "狮鹫": {
    embryoType: "胎转卵生",
    fetalGrowthShape: "even",
    introductionLine: "Griffin，鹰首狮身的上位幻兽，可在人态与完全态之间转换。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 1.25, dormancyDays: 63, gestationSpeciesSpeed: 0.33, birthDifficulty: 3, breedTolerance: 1.8,
    impregnationDifficulty: 4, orgasmOvulationAmount: 2, identicalProbability: 25, genderRatio: 50,
    companionEggsMean: 0, recoveryCoefficient: 5.1,
    bodySize: 4, bodySizeSd: 0.4, altFormBodySize: 6, bodyPlan: "humanoid",
  },
  "斯芬克斯": {
    embryoType: "胎转卵生",
    fetalGrowthShape: "human",
    introductionLine: "Sphinx，人首狮身、背生双翼的上位幻兽，以谜题闻名，可在人态与完全态之间转换。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 1.25, dormancyDays: 49, gestationSpeciesSpeed: 0.4, birthDifficulty: 3, breedTolerance: 1.5,
    impregnationDifficulty: 4, orgasmOvulationAmount: 1, identicalProbability: 20, genderRatio: 50,
    companionEggsMean: 0, recoveryCoefficient: 5,
    bodySize: 4, bodySizeSd: 0.4, altFormBodySize: 6, bodyPlan: "humanoid",
  },
  "天使": {
    embryoType: "胎转卵生",
    fetalGrowthShape: "human",
    introductionLine: "Angel，天界种族，以「天使之卵」孕育。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 1.5, dormancyDays: 322, gestationSpeciesSpeed: 0.8, birthDifficulty: 2.5, breedTolerance: 1.4,
    impregnationDifficulty: 3, orgasmOvulationAmount: 1, identicalProbability: 10, genderRatio: 50,
    companionEggsMean: 0, recoveryCoefficient: 2.2,
    bodySize: 4, bodySizeSd: 0.4, altFormBodySize: null, bodyPlan: "humanoid",
  },
  "恶魔": {
    embryoType: "胎转卵生",
    fetalGrowthShape: "human",
    introductionLine: "Demon，魔界种族，以「恶魔之卵」孕育。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 1.5, dormancyDays: 322, gestationSpeciesSpeed: 0.8, birthDifficulty: 2.5, breedTolerance: 1.4,
    impregnationDifficulty: 3, orgasmOvulationAmount: 1, identicalProbability: 10, genderRatio: 50,
    companionEggsMean: 0, recoveryCoefficient: 2.2,
    bodySize: 4, bodySizeSd: 0.6, altFormBodySize: null, bodyPlan: "humanoid",
  },
  "奇美拉": {
    embryoType: "胎转卵生",
    fetalGrowthShape: "even",
    introductionLine: "Chimera，合成兽，可化为身带多种兽类部位的人形，真身是约狮子大小的合成兽。胎转卵生的过程可在孕育期平衡混杂血脉的冲突。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 1, gestationSpeciesSpeed: 0.4, birthDifficulty: 4, breedTolerance: 2.4,
    impregnationDifficulty: 4, orgasmOvulationAmount: 1, identicalProbability: 20, genderRatio: 50,
    companionEggsMean: 0, recoveryCoefficient: 4.2,
    bodySize: 4, bodySizeSd: 0.5, altFormBodySize: 5, bodyPlan: "humanoid",
  },  "枭熊": {
    embryoType: "胎转卵生",
    fetalGrowthShape: "even",
    introductionLine: "Owlbear，枭首熊身的魔兽，传说是疯狂法师的杂交实验；以熊的身体怀胎，却生下枭的蛋。人态是带羽冠与熊爪的枭熊娘，真身是巨大的枭熊。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 1, dormancyDays: 300, gestationSpeciesSpeed: 0.5, birthDifficulty: 3, breedTolerance: 2.5,
    impregnationDifficulty: 2.5, orgasmOvulationAmount: 1, identicalProbability: 10, genderRatio: 50,
    companionEggsMean: 0, recoveryCoefficient: 3,
    bodySize: 4, bodySizeSd: 0.5, altFormBodySize: 6, bodyPlan: "humanoid",
  },


  "麒麟": {
    embryoType: "胎转卵生",
    fetalGrowthShape: "human",
    introductionLine: "Qilin，东方上位神兽，汲取环境灵气孕育，自身承载耐受偏低；可拟人化。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 1.25, dormancyDays: 14, gestationSpeciesSpeed: 0.3, birthDifficulty: 3, breedTolerance: 0.8,
    impregnationDifficulty: 4, orgasmOvulationAmount: 0, identicalProbability: 5, genderRatio: 50,
    companionEggsMean: 0, recoveryCoefficient: 8,
    bodySize: 3, bodySizeSd: 0.4, altFormBodySize: 5, bodyPlan: "humanoid",
  },
  "凤凰": {
    embryoType: "胎转卵生",
    fetalGrowthShape: "late",
    introductionLine: "Phoenix，东方上位神兽，浴火重生，汲取环境灵气孕育；可拟人化。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 1.25, dormancyDays: 14, gestationSpeciesSpeed: 0.4, birthDifficulty: 5, breedTolerance: 0.5,
    impregnationDifficulty: 3.5, orgasmOvulationAmount: 0, identicalProbability: 5, genderRatio: 50,
    companionEggsMean: 0, recoveryCoefficient: 3,
    bodySize: 4, bodySizeSd: 0.4, altFormBodySize: 6, bodyPlan: "humanoid",
  },
  "圣甲虫": {
    embryoType: "胎转卵生",
    introductionLine: "Scarab，古埃及凯布利的神圣甲虫：推动日轮、象征重生，卵球如滚动的太阳；可在人态与神圣甲虫真身之间转换。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 1, gestationSpeciesSpeed: 0.6, birthDifficulty: 2.5, breedTolerance: 2,
    impregnationDifficulty: 3, orgasmOvulationAmount: 0, identicalProbability: 5, genderRatio: 50,
    companionEggsMean: 0, recoveryCoefficient: 2.1,
    bodySize: 3, bodySizeSd: 0.4, altFormBodySize: 5, bodyPlan: "humanoid",
  },
  "白泽": {
    embryoType: "胎转卵生",
    fetalGrowthShape: "human",
    introductionLine: "Bai Ze，东方上位神兽，通晓万物，汲取环境灵气孕育；自身承载耐受偏低。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 1.25, dormancyDays: 14, gestationSpeciesSpeed: 0.35, birthDifficulty: 4, breedTolerance: 0.4,
    impregnationDifficulty: 5, orgasmOvulationAmount: 0, identicalProbability: 5, genderRatio: 50,
    companionEggsMean: 0, recoveryCoefficient: 9,
    bodySize: 4, bodySizeSd: 0.4, altFormBodySize: 5, bodyPlan: "humanoid",
  },
  "帝江": {
    embryoType: "胎转卵生",
    fetalGrowthShape: "early",
    introductionLine: "Dijiang，《山海经》中的神：浑圆如黄囊、赤如丹火，六足双翼、浑敦无面目，识歌舞；人态为少女，真身是无面的毛球。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 1, gestationSpeciesSpeed: 0.4, birthDifficulty: 2, breedTolerance: 2.5,
    impregnationDifficulty: 4, orgasmOvulationAmount: 0, identicalProbability: 10, genderRatio: 50,
    companionEggsMean: 0, recoveryCoefficient: 2,
    bodySize: 3, bodySizeSd: 0.4, altFormBodySize: 5, bodyPlan: "humanoid",
  },
  "鵺": {
    embryoType: "胎转卵生",
    fetalGrowthShape: "even",
    introductionLine: "Nue，日本的合成妖兽，以猴为主体：猿首、狸身、虎足、蛇尾，夜啼不祥；可在人态与完全态之间转换，与白泽同为东方的「四不像」。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 1, gestationSpeciesSpeed: 0.6, birthDifficulty: 2.5, breedTolerance: 2,
    impregnationDifficulty: 2.5, orgasmOvulationAmount: 1, identicalProbability: 15, genderRatio: 60,
    companionEggsMean: 0, recoveryCoefficient: 2.1,
    bodySize: 3, bodySizeSd: 0.5, altFormBodySize: 5, bodyPlan: "humanoid",
  },
  "独角兽": {
    embryoType: "胎转卵生",
    fetalGrowthShape: "peak",
    introductionLine: "Unicorn，额生独角的上位幻兽，可在人态与完全态之间转换。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 0.75, dormancyDays: 281, seasonCycles: 4, gestationSpeciesSpeed: 0.5, birthDifficulty: 3.5, breedTolerance: 1.6,
    impregnationDifficulty: 5, orgasmOvulationAmount: 1, identicalProbability: 25, genderRatio: 66,
    companionEggsMean: 0, recoveryCoefficient: 4.4,
    bodySize: 3, bodySizeSd: 0.4, altFormBodySize: 5, bodyPlan: "humanoid",
  },
  "天马": {
    embryoType: "胎转卵生",
    fetalGrowthShape: "peak",
    introductionLine: "Pegasus，背生双翼的白马，上位幻兽，可在人态与完全态之间转换。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 0.75, dormancyDays: 281, seasonCycles: 4, gestationSpeciesSpeed: 0.5, birthDifficulty: 3, breedTolerance: 1.6,
    impregnationDifficulty: 3, orgasmOvulationAmount: 1, identicalProbability: 25, genderRatio: 50,
    companionEggsMean: 0, recoveryCoefficient: 3.8,
    bodySize: 4, bodySizeSd: 0.4, altFormBodySize: 5, bodyPlan: "humanoid",
  },
  "空鲸": {
    embryoType: "胎转卵生",
    fetalGrowthShape: "peak",
    introductionLine: "Sky Whale，翱翔天际的巨鲸，属鲸类而非鱼，可在常态人形与巨态鲸形间切换；北冥之鲲化而为鹏的鲲鹏亦归此类，孕期为胎转卵生中最长。海洋鲸豚归鲸豚族，鲸鲨是鲨，归鲛人。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 1.25, dormancyDays: 49, gestationSpeciesSpeed: 0.2, birthDifficulty: 5, breedTolerance: 2,
    impregnationDifficulty: 6, orgasmOvulationAmount: 1, identicalProbability: 5, genderRatio: 33,
    companionEggsMean: 0, recoveryCoefficient: 12,
    bodySize: 5, bodySizeSd: 0.4, altFormBodySize: 7, bodyPlan: "humanoid",
  },
  "星繭族": {
    embryoType: "胎转卵生",
    fetalGrowthShape: "late",
    introductionLine: "Astral Cocoon-folk，能撕开虫洞在星际间穿行的蛾娘；单胎于子宫中度过幼虫期，分娩时产下虫繭而非虫卵；会让异族女性以假孕分摊孕育能量。",
    inheritanceMode: "maternal",
    menstrualLengthRatio: 1.25, dormancyDays: 7, gestationSpeciesSpeed: 0.667, birthDifficulty: 3, breedTolerance: 0.25,
    impregnationDifficulty: 2, orgasmOvulationAmount: 0, identicalProbability: 0, genderRatio: 0,
    companionEggsMean: 0, recoveryCoefficient: 5,
    bodySize: 3, bodySizeSd: 0.5, altFormBodySize: null, bodyPlan: "humanoid",
  },
  "金蝉族": {
    embryoType: "胎转卵生",
    fetalGrowthShape: "late",
    introductionLine: "Cicada-kin，融合周期蝉漫长休眠与道家金蝉脱壳意象的蝉灵，与星茧族分居东西方化茧一脉；乏情休眠甚长，破土之夏连开数轮，灵气充足时于体内化作玉蝉茧产下。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 1, dormancyDays: 730, seasonCycles: 3, gestationSpeciesSpeed: 0.75, birthDifficulty: 2.2, breedTolerance: 0.8,
    impregnationDifficulty: 2, orgasmOvulationAmount: 1, identicalProbability: 5, genderRatio: 50,
    companionEggsMean: 0, recoveryCoefficient: 3,
    bodySize: 3, bodySizeSd: 0.4, altFormBodySize: null, bodyPlan: "humanoid",
  },
  "貔貅": {
    embryoType: "胎转卵生",
    fetalGrowthShape: "even",
    introductionLine: "Pixiu，龙首马身麟脚的东方瑞兽奇美拉，相传吞金纳宝、只进不出；代谢旺盛、喜食灵气财货，吃饱蓄养充盈时将满腹灵华凝为金玉宝卵产下，挨饿则径行生胎。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 1.25, dormancyDays: 30, seasonCycles: 1, gestationSpeciesSpeed: 0.5, birthDifficulty: 3.2, breedTolerance: 2.6,
    impregnationDifficulty: 3.5, orgasmOvulationAmount: 0, identicalProbability: 8, genderRatio: 50,
    companionEggsMean: 0, recoveryCoefficient: 3.5,
    bodySize: 4, bodySizeSd: 0.5, altFormBodySize: 5, bodyPlan: "humanoid",
  },
  "卡邦克尔": {
    embryoType: "胎转卵生",
    fetalGrowthShape: "peak",
    introductionLine: "Carbuncle，源自拉丁美洲传说的娇小宝石幻兽，额嵌发光红玉；在胎转卵生中体型小巧且偏胎，平常多直生绒毛幼兽，唯有悉心安胎蓄养方凝出稀世红玉之卵。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 1, dormancyDays: 0, seasonCycles: 1, gestationSpeciesSpeed: 1.2, birthDifficulty: 1.3, breedTolerance: 1.6,
    impregnationDifficulty: 2.2, orgasmOvulationAmount: 1, identicalProbability: 15, genderRatio: 40,
    companionEggsMean: 0, fetalBulkRatio: 0.6, recoveryCoefficient: 1.8,
    bodySize: 2, bodySizeSd: 0.4, altFormBodySize: 1, bodyPlan: "humanoid",
  },
  "景天族": {
    embryoType: "胎转卵生",
    fetalGrowthShape: "peak",
    introductionLine: "Crassulaceae／Succulent-folk，取名自多肉植物大科景天科，肥厚蓄水、极耐干旱的石莲、落地生根与仙人掌植物少女皆归此类；雌雄同体，既可由母株维管供养开花结果，也能离壁转为休眠果芽或落叶归根萌发带根幼苗，同卵复制体极多，遇旱可暂缓发育。雌核遗传：母株萌发的幼体随母族。",
    inheritanceMode: "maternal",
    menstrualLengthRatio: 1, dormancyDays: 90, seasonCycles: 2, gestationSpeciesSpeed: 0.95, birthDifficulty: 0.5, breedTolerance: 2.6,
    impregnationDifficulty: 0.9, orgasmOvulationAmount: 2, identicalProbability: 60, genderRatio: null,
    companionEggsMean: 0, recoveryCoefficient: 1.8,
    bodySize: 3, bodySizeSd: 0.5, altFormBodySize: null, bodyPlan: "humanoid",
  },
  "妖精": {
    embryoType: "胎转卵生",
    fetalGrowthShape: "peak",
    introductionLine: "fairy，娇小带翅的精怪；与长身尖耳的「精灵」不同。孕育兼具胎生与卵生两种可能，灵韵充盈时可离壁凝为灵卵产出，平素或耗损时亦能直生幼婴。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 1, dormancyDays: 281, seasonCycles: 3, gestationSpeciesSpeed: 0.8, birthDifficulty: 1, breedTolerance: 1,
    impregnationDifficulty: 3, orgasmOvulationAmount: 1, identicalProbability: 2, genderRatio: 50,
    companionEggsMean: 0, recoveryCoefficient: 1.8,
    bodySize: 1, bodySizeSd: 0.4, altFormBodySize: 4, bodyPlan: "humanoid",
  },
  "巴洛美兹": {
    embryoType: "胎转卵生",
    fetalGrowthShape: "valley",
    introductionLine: "Barometz／植物羊，又称鞑靼植物羊，茎叶与绒毛共生的植兽亚人；茎蔓扎土吸养，既能直生绒毛幼羔，亦可在养分丰沛时于瓜果般的灵囊内凝卵离枝。与萨堤尔族、摩羯同属羊系而各立一脉。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 1, dormancyDays: 120, seasonCycles: 2, gestationSpeciesSpeed: 1, birthDifficulty: 0.9, breedTolerance: 1.8,
    impregnationDifficulty: 1.2, orgasmOvulationAmount: 2, identicalProbability: 20, genderRatio: 50,
    companionEggsMean: 0, recoveryCoefficient: 1.8,
    bodySize: 3, bodySizeSd: 0.4, altFormBodySize: null, bodyPlan: "humanoid",
  },
  "摩羯": {
    embryoType: "胎转卵生",
    fetalGrowthShape: "valley",
    introductionLine: "Capricornus，上半身为弯角山羊亚人、下半身为长尾鳞鱼的古星神水陆半人形，可借魔法化出人腿；耐深水寒潮，腹下有育儿袋护持幼裔或星海灵卵，既可直生幼裔，也能凝出星海灵卵，与萨堤尔族、巴洛美兹形成羊系三脉。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 0.85, dormancyDays: 180, seasonCycles: 3, gestationSpeciesSpeed: 0.65, birthDifficulty: 1.6, breedTolerance: 2,
    impregnationDifficulty: 2.2, orgasmOvulationAmount: 1, identicalProbability: 15, genderRatio: 50,
    companionEggsMean: 0, recoveryCoefficient: 2.2,
    bodySize: 4, bodySizeSd: 0.4, altFormBodySize: 5, bodyPlan: "hybrid",
  },
  "凯尔派": {
    embryoType: "胎转卵生",
    introductionLine: "Kelpie，苏格兰传说中的水鬼马妖灵，体表常覆湿黏水膜与藻色鬃发，可在人形与黑骏水马真身间转换；水陆双栖，孕前期以水膜裹胎，离壁后凝成如水草般富弹性的革质囊卵，较独角兽与天马更易产下。雄核遗传，后代随父族。",
    inheritanceMode: "paternal",
    menstrualLengthRatio: 0.75, dormancyDays: 281, seasonCycles: 4, gestationSpeciesSpeed: 0.65, birthDifficulty: 1.8, breedTolerance: 2,
    impregnationDifficulty: 2, orgasmOvulationAmount: 1, identicalProbability: 15, genderRatio: 50,
    companionEggsMean: 0, recoveryCoefficient: 2.2,
    bodySize: 4, bodySizeSd: 0.4, altFormBodySize: 5, bodyPlan: "humanoid",
  },
  "独角兔": {
    embryoType: "胎转卵生",
    fetalGrowthShape: "peak",
    introductionLine: "Al-mi'raj，典出阿拉伯奇书、额生单根黑色螺旋角的幻兽兔亚人，北美鹿角兔可作子项变体（独角兔-鹿角兔）；身形娇小却性情悍勇，直生时如兔般轻快，离壁转卵时则分泌厚实角质凝成硬角卵，娩出远比直生吃力。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 0.65, dormancyDays: 165, seasonCycles: 3, gestationSpeciesSpeed: 1.3, birthDifficulty: 1.8, breedTolerance: 1.8,
    impregnationDifficulty: 1.6, orgasmOvulationAmount: 2, identicalProbability: 12, genderRatio: 50,
    companionEggsMean: 0, fetalBulkRatio: 0.7, recoveryCoefficient: 1.6,
    bodySize: 2, bodySizeSd: 0.3, altFormBodySize: 1, bodyPlan: "humanoid",
  },
  "八咫乌": {
    embryoType: "胎转卵生",
    fetalGrowthShape: "late",
    introductionLine: "Yatagarasu／Three-Legged Crow，融合三足金乌与日本引路神鸟八咫乌的太阳神禽，可在人形与三足巨鸦真身间转换；体内以核融辐射炉心供能而有别于凤凰的浴火重生，高温胎态离壁后凝成炽热日轮卵，耐压抗热而极难受孕。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 1.25, dormancyDays: 30, seasonCycles: 1, gestationSpeciesSpeed: 0.45, birthDifficulty: 3.8, breedTolerance: 1.4,
    impregnationDifficulty: 4, orgasmOvulationAmount: 0, identicalProbability: 2, genderRatio: 50,
    companionEggsMean: 0, recoveryCoefficient: 2.5,
    bodySize: 4, bodySizeSd: 0.4, altFormBodySize: 6, bodyPlan: "humanoid",
  },
  "聂法雷姆": {
    embryoType: "胎转卵生",
    fetalGrowthShape: "human",
    introductionLine: "Nephalem，天使与恶魔历代繁衍稳定成族的圣魔后裔，常具光暗双翼或异色双瞳，潜能凌驾天魔两界；平素凭强韧肉身直生幼裔，体内圣光与魔焰冲突剧烈或充盈时，则离壁凝成黑白圣魔卵以调和血脉。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 1.25, dormancyDays: 180, seasonCycles: 2, gestationSpeciesSpeed: 0.85, birthDifficulty: 2, breedTolerance: 1.8,
    impregnationDifficulty: 2.2, orgasmOvulationAmount: 1, identicalProbability: 12, genderRatio: 50,
    companionEggsMean: 0, recoveryCoefficient: 1.6,
    bodySize: 4, bodySizeSd: 0.5, altFormBodySize: null, bodyPlan: "humanoid",
  },
  "獬豸": {
    embryoType: "胎转卵生",
    fetalGrowthShape: "human",
    introductionLine: "Xiezhi，额生独角、明辨忠奸的东方司法神兽，形兼神羊与威狮，可化作端肃法袍人形；较仙气纤柔的麒麟与白泽更为刚直厚实，重誓约秩序、极难轻率成孕，安胎圆满时凝出温润如玉印的獬豸灵卵。雄核遗传：秉公不夺他族血脉，后代随父族。",
    inheritanceMode: "paternal",
    menstrualLengthRatio: 1.25, dormancyDays: 60, seasonCycles: 1, gestationSpeciesSpeed: 0.4, birthDifficulty: 2.8, breedTolerance: 1.6,
    impregnationDifficulty: 4.5, orgasmOvulationAmount: 0, identicalProbability: 4, genderRatio: 50,
    companionEggsMean: 0, recoveryCoefficient: 3.8,
    bodySize: 4, bodySizeSd: 0.4, altFormBodySize: 5, bodyPlan: "humanoid",
  },
  "阿米特": {
    embryoType: "胎转卵生",
    fetalGrowthShape: "even",
    introductionLine: "Ammit，鳄首、狮躯、河马后腹的古埃及冥界审判三合兽，东方大食凶兽饕餮一脉亦可归此（写作阿米特-饕餮），与东方司法神兽獬豸遥相对照；食量无底、腹腔承载冠绝神兽，吞噬盈能时凝出重甲冥渊审卵，饥饿则径行直生暴食幼兽。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 1, dormancyDays: 30, seasonCycles: 1, gestationSpeciesSpeed: 0.55, birthDifficulty: 3, breedTolerance: 3.2,
    impregnationDifficulty: 2.8, orgasmOvulationAmount: 1, identicalProbability: 10, genderRatio: 35,
    companionEggsMean: 0, recoveryCoefficient: 3,
    bodySize: 5, bodySizeSd: 0.5, altFormBodySize: 6, bodyPlan: "humanoid",
  },
  "史萊姆": {
    embryoType: "不定型",
    introductionLine: "Slime，繁殖策略极多样：可无性分裂，可孕育任何种族之胎，亦可寄入异族子宫。与菌毒族不同：史莱姆是凝胶身躯，菌毒族是微生物的聚合。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 0.25, gestationSpeciesSpeed: 3, birthDifficulty: 0.25, breedTolerance: 2,
    impregnationDifficulty: 1, orgasmOvulationAmount: 3, identicalProbability: 75, genderRatio: null,
    companionEggsMean: 3, recoveryCoefficient: 0.25,
    bodySize: null, bodySizeSd: null, altFormBodySize: null, bodyPlan: "any",
  },
  "菌毒族": {
    embryoType: "不定型",
    fetalGrowthShape: "late",
    introductionLine: "Microbe-folk，细菌、病毒一类的微生物拟人（工作细胞、病毒娘之属）：菌落可聚成娇小人形也可散开，靠分裂增殖与感染宿主繁衍，族中多同卵的复制体；无性。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 0.25, gestationSpeciesSpeed: 4, birthDifficulty: 0.3, breedTolerance: 1.5,
    impregnationDifficulty: 0.5, orgasmOvulationAmount: 5, identicalProbability: 60, genderRatio: -1,
    companionEggsMean: 8, recoveryCoefficient: 0.5,
    bodySize: 2, bodySizeSd: 0.8, altFormBodySize: null, bodyPlan: "any",
  },
  "石像鬼": {
    embryoType: "不定型",
    fetalGrowthShape: "late",
    introductionLine: "Gargoyle，人类造物之一，石质无性种族；受精难度极高，繁殖基本限于同族。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 1, gestationSpeciesSpeed: 0.4, birthDifficulty: 2.5, breedTolerance: 1,
    impregnationDifficulty: 6, orgasmOvulationAmount: 0, identicalProbability: 5, genderRatio: -1,
    companionEggsMean: 0, recoveryCoefficient: 8,
    bodySize: 4, bodySizeSd: 0.5, altFormBodySize: null, bodyPlan: "humanoid",
  },
  "烛灵": {
    embryoType: "不定型",
    fetalGrowthShape: "early",
    introductionLine: "Candle Spirit，人类造物之一，烛火所寄的无性种族；受精难度极高，繁殖基本限于同族。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 1, gestationSpeciesSpeed: 1.6, birthDifficulty: 0.5, breedTolerance: 1,
    impregnationDifficulty: 6, orgasmOvulationAmount: 0, identicalProbability: 40, genderRatio: -1,
    companionEggsMean: 0, recoveryCoefficient: 0.6,
    bodySize: 1, bodySizeSd: 0.4, altFormBodySize: 3, bodyPlan: "any",
  },
  "人偶": {
    embryoType: "不定型",
    introductionLine: "Living Doll，人类造物之一，得灵的人偶，无性；受精难度极高，繁殖基本限于同族。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 1, gestationSpeciesSpeed: 0.8, birthDifficulty: 1.5, breedTolerance: 1,
    impregnationDifficulty: 6, orgasmOvulationAmount: 0, identicalProbability: 10, genderRatio: -1,
    companionEggsMean: 0, recoveryCoefficient: 3.8,
    bodySize: 3, bodySizeSd: 0.7, altFormBodySize: null, bodyPlan: "humanoid",
  },
  "魔像": {
    embryoType: "不定型",
    fetalGrowthShape: "late",
    introductionLine: "Golem / Stone Folk，岩石之躯的无性种族：天生于山岩矿脉的石人，或以黏土、岩石、金属塑成、由核心驱动的造物；能与他族混血，但受孕偏难、孕期漫长。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 1, gestationSpeciesSpeed: 0.5, birthDifficulty: 2, breedTolerance: 3,
    impregnationDifficulty: 3, orgasmOvulationAmount: 0, identicalProbability: 5, genderRatio: -1,
    companionEggsMean: 0, recoveryCoefficient: 1.3,
    bodySize: 5, bodySizeSd: 0.6, altFormBodySize: null, bodyPlan: "humanoid",
  },
  "烧瓶小人": {
    embryoType: "不定型",
    introductionLine: "Homunculus，人类造物之一，以炼金术在烧瓶中培育的血肉小人；无性，正统造法全程在瓶中完成，本不经怀孕。以他族子宫代替烧瓶、用肉身孕育反属异常：自然受孕极难，多须植入炼成的胚种，胎儿体外并无烧瓶，足月时直接产下小人。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 1, gestationSpeciesSpeed: 2, birthDifficulty: 1.5, breedTolerance: 1,
    impregnationDifficulty: 8, orgasmOvulationAmount: 0, identicalProbability: 0, genderRatio: -1,
    companionEggsMean: 0, recoveryCoefficient: 0.8,
    bodySize: 1, bodySizeSd: 0.3, altFormBodySize: null, bodyPlan: "humanoid",
  },
  "墨灵": {
    embryoType: "不定型",
    fetalGrowthShape: "late",
    introductionLine: "Ink Spirit，从画中走出的墨灵，身躯由墨与纸构成，怕水；胎儿在孕早是一团晕开的墨，到孕晚才渐渐被「画」出五官与轮廓。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 1, gestationSpeciesSpeed: 1, birthDifficulty: 0.8, breedTolerance: 0.8,
    impregnationDifficulty: 3, orgasmOvulationAmount: 0, identicalProbability: 10, genderRatio: 30,
    companionEggsMean: 0, recoveryCoefficient: 1,
    bodySize: 4, bodySizeSd: 0.4, altFormBodySize: null, bodyPlan: "humanoid",
  },
  "图帕": {
    embryoType: "不定型",
    fetalGrowthShape: "human",
    introductionLine: "Tulpa，由专注信念、集体想象或强烈执念凝聚而成的念想生命：良性者如想象之友，由人心黑暗与负面情绪催生的「坏图帕」则化作魔法少女之敌一类的异形怪人；后代多继承母方的念想形貌。",
    inheritanceMode: "maternal",
    menstrualLengthRatio: 1, gestationSpeciesSpeed: 1, birthDifficulty: 2.5, breedTolerance: 0.8,
    impregnationDifficulty: 1, orgasmOvulationAmount: 0, identicalProbability: 20, genderRatio: 50,
    companionEggsMean: 0, recoveryCoefficient: 5,
    bodySize: "individual", bodySizeSd: null, altFormBodySize: null, bodyPlan: "any",
  },
  "夢魔": {
    embryoType: "不定型",
    fetalGrowthShape: "human",
    introductionLine: "Incubus，近乎纯男性的性欲特化恶魔系不定型种族，四处播种；雌核遗传，与异族所生的孩子随母族，只有族中极少数的女性夢魔才生得出夢魔。与媚魔是对应种族。",
    inheritanceMode: "maternal",
    menstrualLengthRatio: 1, gestationSpeciesSpeed: 1, birthDifficulty: 0.5, breedTolerance: 1,
    impregnationDifficulty: 1, orgasmOvulationAmount: 2, identicalProbability: 10, genderRatio: 95,
    companionEggsMean: 0, recoveryCoefficient: 0.7,
    bodySize: 4, bodySizeSd: 0.4, altFormBodySize: null, bodyPlan: "humanoid",
  },
  "宝石人": {
    embryoType: "不定型",
    fetalGrowthShape: "valley",
    introductionLine: "Gem-folk，矿物构成的种族，可参考宝石之国一类的设定；孕期中段晶核分化受孕体所处环境温度影响，偏冷偏雄、偏热偏雌（出生前性别未定）。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 1.25, dormancyDays: 49, gestationSpeciesSpeed: 0.8, birthDifficulty: 3, breedTolerance: 1,
    impregnationDifficulty: 7, orgasmOvulationAmount: 0, identicalProbability: 5, genderRatio: 50,
    companionEggsMean: 0, recoveryCoefficient: 10,
    bodySize: 4, bodySizeSd: 0.4, altFormBodySize: null, bodyPlan: "humanoid",
  },
  "奈米丛族": {
    embryoType: "不定型",
    fetalGrowthShape: "late",
    introductionLine: "Nanite Swarm，由亿级奈米机械单元构成的液态金属体。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 1, gestationSpeciesSpeed: 2, birthDifficulty: 1, breedTolerance: 1.5,
    impregnationDifficulty: 7, orgasmOvulationAmount: 0, identicalProbability: 1, genderRatio: null,
    companionEggsMean: 0, recoveryCoefficient: 0.3,
    bodySize: null, bodySizeSd: null, altFormBodySize: null, bodyPlan: "any",
  },  "电子幽灵": {
    embryoType: "不定型",
    fetalGrowthShape: "valley",
    introductionLine: "Cyber Ghost，寄宿在网络与装置里的电子意识（AI、虚拟伴侣、「电子老婆」），以投影、义体或附身的肉身显形，没有固定形体；饿是电力与算力，困是待机与重开机。要让资料写进现实很难，一旦成孕常复制分叉出同卵。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 1, gestationSpeciesSpeed: 2, birthDifficulty: 1, breedTolerance: 1.5,
    impregnationDifficulty: 6, orgasmOvulationAmount: 0, identicalProbability: 50, genderRatio: 25,
    companionEggsMean: 0, recoveryCoefficient: 0.5,
    bodySize: null, bodySizeSd: null, altFormBodySize: null, bodyPlan: "any",
  },

  "元素灵": {
    embryoType: "不定型",
    introductionLine: "Elemental，自然元素的拟人体，如水元素温蒂妮。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 0.5, gestationSpeciesSpeed: 1, birthDifficulty: 0.5, breedTolerance: 1.25,
    impregnationDifficulty: 6, orgasmOvulationAmount: 0, identicalProbability: 5, genderRatio: -1,
    companionEggsMean: 0, recoveryCoefficient: 0.4,
    bodySize: null, bodySizeSd: null, altFormBodySize: null, bodyPlan: "any",
  },
  "宁芙": {
    embryoType: "不定型",
    fetalGrowthShape: "human",
    introductionLine: "Nymph，泉水妖精：从元素灵与妖精更进一步、带着自然神性的泉之少女；全为雌性、雌核遗传，宁芙怀上的女儿都是宁芙。",
    inheritanceMode: "maternal",
    menstrualLengthRatio: 1, dormancyDays: 281, seasonCycles: 3, gestationSpeciesSpeed: 0.8, birthDifficulty: 0.6, breedTolerance: 1.2,
    impregnationDifficulty: 2, orgasmOvulationAmount: 1, identicalProbability: 10, genderRatio: 0,
    companionEggsMean: 0, recoveryCoefficient: 0.6,
    bodySize: 4, bodySizeSd: 0.4, altFormBodySize: null, bodyPlan: "humanoid",
  },
  "灯神": {
    embryoType: "不定型",
    fetalGrowthShape: "peak",
    introductionLine: "Djinn，阿拉丁神灯一类的愿望之灵。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 1.25, dormancyDays: 7, gestationSpeciesSpeed: 0.66, birthDifficulty: 2, breedTolerance: 1.5,
    impregnationDifficulty: 5, orgasmOvulationAmount: 1, identicalProbability: 0, genderRatio: 50,
    companionEggsMean: 0, recoveryCoefficient: 2,
    bodySize: 4, bodySizeSd: 0.5, altFormBodySize: 6, bodyPlan: "humanoid",
  },
  "影魔": {
    embryoType: "不定型",
    introductionLine: "Shadow-folk，可在平面与立体之间切换、投影于影中的种族。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 1, gestationSpeciesSpeed: 0.75, birthDifficulty: 0.6, breedTolerance: 1.25,
    impregnationDifficulty: 0.5, orgasmOvulationAmount: 0, identicalProbability: 33, genderRatio: 50,
    companionEggsMean: 0, fetalBulkRatio: 0.6, recoveryCoefficient: 0.6,
    bodySize: null, bodySizeSd: null, altFormBodySize: null, bodyPlan: "any",
  },
  "活体铠甲": {
    embryoType: "不定型",
    introductionLine: "Living Armor，寄生型无性种族，附着于冒险者身上；将卵寄入宿主体内孵化，不自行孕育。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 1, gestationSpeciesSpeed: 1.5, birthDifficulty: 1.5, breedTolerance: 1,
    impregnationDifficulty: 0.5, orgasmOvulationAmount: 4, identicalProbability: 15, genderRatio: -1,
    companionEggsMean: 5, recoveryCoefficient: 2,
    bodySize: null, bodySizeSd: null, altFormBodySize: null, bodyPlan: "beast",
  },
  "伪人": {
    embryoType: "不定型",
    fetalGrowthShape: "human",
    introductionLine: "Doppelganger，模仿并取代人类的不定型种族；各项生理刻意贴近人类，同卵分裂倾向极高。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 1, gestationSpeciesSpeed: 1, birthDifficulty: 1, breedTolerance: 1,
    impregnationDifficulty: 3, orgasmOvulationAmount: 1, identicalProbability: 33, genderRatio: 50,
    companionEggsMean: 0, recoveryCoefficient: 2,
    bodySize: null, bodySizeSd: null, altFormBodySize: null, bodyPlan: "any",
  },
  "灰人": {
    embryoType: "不定型",
    introductionLine: "Grey，经典的灰色外星人：矮小、大头、杏仁大眼；无性，天然受孕极难，靠绑架与胚胎植入推行混血计划。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 1, gestationSpeciesSpeed: 1.5, birthDifficulty: 1, breedTolerance: 1,
    impregnationDifficulty: 5, orgasmOvulationAmount: 0, identicalProbability: 40, genderRatio: -1,
    companionEggsMean: 0, recoveryCoefficient: 0.7,
    bodySize: 2, bodySizeSd: 0.3, altFormBodySize: null, bodyPlan: "humanoid",
  },
  "核焰族": {
    embryoType: "不定型",
    fetalGrowthShape: "late",
    introductionLine: "Fusionkin，体内燃着核聚变之火的等离子生命，概念近似 Starbound 的 Novakid 与漫威的活体星球 Ego。族中多为雄性，四处播种；雌核遗传——父方只是点燃的契机，如超新星的冲击触发星云坍缩，孩子的物质与形貌皆来自母体，唯有核焰族母亲这片恒星育婴室能孕育纯种的恒星之子。孕期漫长；如恒星常伴伴星般多生双胎，但从不同卵分裂。",
    inheritanceMode: "maternal",
    menstrualLengthRatio: 1, gestationSpeciesSpeed: 0.5, birthDifficulty: 2.5, breedTolerance: 1,
    impregnationDifficulty: 0.7, orgasmOvulationAmount: 1, identicalProbability: 0, genderRatio: 90,
    companionEggsMean: 0, recoveryCoefficient: 0.5,
    bodySize: 4, bodySizeSd: 0.5, altFormBodySize: 7, bodyPlan: "humanoid",
  },
  "镜灵": {
    embryoType: "不定型",
    introductionLine: "Mirror-folk，寄宿于镜面与倒影的器物之灵，日本云外镜与镜中女妖皆归此类；体型随所映对象变化，受孕偏难，一旦成孕极易分裂出镜像同卵双生子。雄核遗传：如镜映物，母体怀他族则映出父方纯种，镜灵雄方则将镜像印入他族。",
    inheritanceMode: "paternal",
    menstrualLengthRatio: 1, dormancyDays: 0, seasonCycles: 1, gestationSpeciesSpeed: 1, birthDifficulty: 0.7, breedTolerance: 1,
    impregnationDifficulty: 3, orgasmOvulationAmount: 0, identicalProbability: 75, genderRatio: 40,
    companionEggsMean: 0, recoveryCoefficient: 0.8,
    bodySize: null, bodySizeSd: null, altFormBodySize: null, bodyPlan: "humanoid",
  },
  "律灵": {
    embryoType: "不定型",
    fetalGrowthShape: "peak",
    introductionLine: "Harmonic-folk，由音律、和声与节拍构成的共振生命，典故近于山林回声与天籁；仰赖歌声乐曲与听者共鸣显形受孕，多胎如复调和声，胎动常伴心跳节拍与隐约旋律。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 1, dormancyDays: 0, seasonCycles: 1, gestationSpeciesSpeed: 1.5, birthDifficulty: 0.6, breedTolerance: 1.1,
    impregnationDifficulty: 2, orgasmOvulationAmount: 2, identicalProbability: 25, genderRatio: 35,
    companionEggsMean: 0, recoveryCoefficient: 0.7,
    bodySize: 4, bodySizeSd: 0.4, altFormBodySize: null, bodyPlan: "any",
  },
  "反迷因体": {
    embryoType: "不定型",
    fetalGrowthShape: "late",
    introductionLine: "Antimeme-folk，自带自我抹除认知特性的异常存在，旁人与母体皆极易遗忘其容貌、胎数乃至受孕本身，孕肚也常被视线滑过，只能靠纸笔纪录与间接征兆察觉；无性、形体不定。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 1, dormancyDays: 0, seasonCycles: 1, gestationSpeciesSpeed: 1, birthDifficulty: 0.8, breedTolerance: 1.3,
    impregnationDifficulty: 1.5, orgasmOvulationAmount: 0, identicalProbability: 15, genderRatio: -1,
    companionEggsMean: 0, fetalBulkRatio: 0.45, recoveryCoefficient: 0.5,
    bodySize: null, bodySizeSd: null, altFormBodySize: null, bodyPlan: "any",
  },
  "高维体": {
    embryoType: "不定型",
    fetalGrowthShape: "valley",
    introductionLine: "Hyper-being，以四维几何截面、克莱因瓶拓扑或数理思想实验妖形态现身的异维存在；三维度所见仅为其降维投影，共生核天然垂直贯穿子宫各排，无性且受孕偏难。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 1.25, dormancyDays: 0, seasonCycles: 1, gestationSpeciesSpeed: 0.5, birthDifficulty: 1.8, breedTolerance: 3,
    impregnationDifficulty: 4.5, orgasmOvulationAmount: 0, identicalProbability: 40, genderRatio: -1,
    companionEggsMean: 0, recoveryCoefficient: 1.2,
    bodySize: null, bodySizeSd: null, altFormBodySize: null, bodyPlan: "any",
  },
  "修格斯": {
    embryoType: "不定型",
    fetalGrowthShape: "even",
    introductionLine: "Shoggoth，古老者以原始海绵般的全能细胞造出的太古仆役，形似史莱姆却能随需长出眼、口与肢体，打散后亦可自行聚合复原（与管水母构型的飞天水螅、栉水母构型的星之彩共成远古无脊椎三脉）；常化作人形女仆侍奉主人，承载力极强而极难受孕，一胎只怀一个。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 1.25, dormancyDays: 21, gestationSpeciesSpeed: 1, birthDifficulty: 2, breedTolerance: 2.4,
    impregnationDifficulty: 5, orgasmOvulationAmount: 0, identicalProbability: 0, genderRatio: null,
    companionEggsMean: 0, recoveryCoefficient: 0.8,
    bodySize: null, bodySizeSd: null, altFormBodySize: null, bodyPlan: "any",
  },
  "廷达洛斯猎犬": {
    embryoType: "不定型",
    fetalGrowthShape: "late",
    introductionLine: "Hound of Tindalos，名虽称犬却非犬类，而是栖于时间夹角之外的异维时空守卫与猎手，循尖角与时间畸变现身，身躯如浓烟与锐角裂隙凝成；无性、非人形异维怪物，与冥界炎犬（地狱犬）、犬狼妖族（狛犬）及一般犬狼兽耳族皆无血缘。雄核遗传，后代随父族。",
    inheritanceMode: "paternal",
    menstrualLengthRatio: 0.75, dormancyDays: 0, seasonCycles: 1, gestationSpeciesSpeed: 1.25, birthDifficulty: 1.2, breedTolerance: 1.6,
    impregnationDifficulty: 1.2, orgasmOvulationAmount: 1, identicalProbability: 30, genderRatio: -1,
    companionEggsMean: 0, fetalBulkRatio: 0.65, recoveryCoefficient: 0.7,
    bodySize: null, bodySizeSd: null, altFormBodySize: null, bodyPlan: "beast",
  },
  "太岁": {
    embryoType: "不定型",
    introductionLine: "Taisui／Slime Mold，揉合肉灵芝传说与黏菌生态的多核原质团生命，呈柔润肉块状、无固定形体与产道，可铺展游动；借原质融合孕育并常分株同卵增殖，遇旱或逆境则脱水凝成休眠菌核，复水即能再生。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 0.5, dormancyDays: 0, seasonCycles: 1, gestationSpeciesSpeed: 1.2, birthDifficulty: 0.25, breedTolerance: 2.6,
    impregnationDifficulty: 1.2, orgasmOvulationAmount: 3, identicalProbability: 65, genderRatio: null,
    companionEggsMean: 4, recoveryCoefficient: 0.25,
    bodySize: null, bodySizeSd: null, altFormBodySize: null, bodyPlan: "beast",
  },
  "黑森幼体": {
    embryoType: "不定型",
    fetalGrowthShape: "peak",
    introductionLine: "Dark Young，克苏鲁神话中黑山羊的眷属，如活体黑木般耸立的树状肉质祭坛；无常规妊娠边界，体内多点孢子囊与肉芽同时增殖，多胎承载力冠绝不定型。雌核遗传：由母体祭坛孕育的幼裔随母族。",
    inheritanceMode: "maternal",
    menstrualLengthRatio: 1, dormancyDays: 0, seasonCycles: 1, gestationSpeciesSpeed: 0.7, birthDifficulty: 1.6, breedTolerance: 4.2,
    impregnationDifficulty: 0.4, orgasmOvulationAmount: 6, identicalProbability: 35, genderRatio: null,
    companionEggsMean: 10, recoveryCoefficient: 0.6,
    bodySize: 7, bodySizeSd: 0.6, altFormBodySize: null, bodyPlan: "beast",
  },
  "飞天水螅": {
    embryoType: "不定型",
    fetalGrowthShape: "valley",
    introductionLine: "Flying Polyp，克苏鲁神话中与伊斯族为敌的古老异星存在，呈半物质气态、无骨骼，常于狂风尖啸中隐现，漂浮气囊与长垂触丝宛若空中游弋的巨型管水母群体（与海绵构型的修格斯、栉水母构型的星之彩共成远古无脊椎三脉）；以声波与气压共振维系胚胎形态，无性且受孕艰难，受创或失压时可暂缓发育。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 1.25, dormancyDays: 21, seasonCycles: 1, gestationSpeciesSpeed: 0.65, birthDifficulty: 0.7, breedTolerance: 2.2,
    impregnationDifficulty: 4.5, orgasmOvulationAmount: 0, identicalProbability: 25, genderRatio: -1,
    companionEggsMean: 0, fetalBulkRatio: 0.7, recoveryCoefficient: 1.2,
    bodySize: null, bodySizeSd: null, altFormBodySize: null, bodyPlan: "beast",
  },
  "幽魂": {
    embryoType: "不定型",
    fetalGrowthShape: "valley",
    introductionLine: "Ghost／Wraith，由低温半透明灵质凝成的无实体幽灵，报丧女妖与游魂皆归此类，有别于死气驱动亡者躯壳的 [不死] 与数码构成的电子幽灵；可穿墙飘浮或凭依活体受孕，半透明灵腹中常隐约透出微光灵胎。雄核遗传：无实体血脉可承，女幽魂怀他族则以灵质孕育父方纯种，男幽魂则将阴灵鬼胎种入他族。",
    inheritanceMode: "paternal",
    menstrualLengthRatio: 1, dormancyDays: 0, seasonCycles: 1, gestationSpeciesSpeed: 0.9, birthDifficulty: 0.4, breedTolerance: 1.2,
    impregnationDifficulty: 3.5, orgasmOvulationAmount: 0, identicalProbability: 25, genderRatio: 45,
    companionEggsMean: 0, fetalBulkRatio: 0.65, recoveryCoefficient: 0.7,
    bodySize: null, bodySizeSd: null, altFormBodySize: null, bodyPlan: "any",
  },
  "星之彩": {
    embryoType: "不定型",
    fetalGrowthShape: "early",
    introductionLine: "Colour Out of Space／Ctenophora，以栉水母门为生物原型的克苏鲁异星色光生命，与海绵构型的修格斯、管水母构型的飞天水螅共成远古无脊椎三脉；体表八列栉板折射出不可名状的七彩虹光，雌雄同体且可自体受精，借汲取周遭土地与生灵之生机孕育微光子体。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 1, dormancyDays: 14, seasonCycles: 1, gestationSpeciesSpeed: 0.85, birthDifficulty: 0.3, breedTolerance: 2,
    impregnationDifficulty: 2.8, orgasmOvulationAmount: 2, identicalProbability: 45, genderRatio: null,
    companionEggsMean: 5, fetalBulkRatio: 0.6, recoveryCoefficient: 0.8,
    bodySize: null, bodySizeSd: null, altFormBodySize: null, bodyPlan: "any",
  },
  "布妖": {
    embryoType: "不定型",
    fetalGrowthShape: "even",
    introductionLine: "Cloth-yokai／Platyhelminthes，揉合日本一反木绵、魔毯飞布怪与扁形动物门海扁虫、涡虫的无体腔柔薄生命；游动飘飞如素白棉布，平展薄躯怀胎时中央鼓起鲜明胎影，雌雄同体且具涡虫般的断裂无限再生分身之力。",
    inheritanceMode: "normal",
    menstrualLengthRatio: 0.75, dormancyDays: 0, seasonCycles: 1, gestationSpeciesSpeed: 1.5, birthDifficulty: 0.25, breedTolerance: 2,
    impregnationDifficulty: 0.9, orgasmOvulationAmount: 3, identicalProbability: 60, genderRatio: null,
    companionEggsMean: 3, fetalBulkRatio: 0.55, recoveryCoefficient: 0.2,
    bodySize: null, bodySizeSd: null, altFormBodySize: null, bodyPlan: "any",
  },
});

export const ALL_BUILTIN_RACES = Object.freeze(Object.keys(RACE_DEFINITIONS));

/**
 * 代谢步调（1.5.4）：吃、喝、尿、便、困随时间累积的快慢，人类（恒温）为 1。
 * 种族不豁免需求（只有衍生类型能豁免），只调快慢；体型另乘系数（见 getBodySizePaceFactor）。
 * 臭意跟着排泄的连锁自然变，乳意归生殖、伴意归社会性，都不在这里。
 */
/**
 * 沉睡之种（1.6.4）：这族精方留下的胚胎会不会先睡（胚胎滞育）。看的是精方的种族，不是卵方的。
 * none＝没有；season＝必睡，到这族的醒来季才醒，没定醒来季就睡 60～180 天（菌毒族的潜伏期就是这种）；condition＝看处境，受精当下母体差才睡。
 * 百科可覆写（自订物种也能设）；规则见 diapause.js
 */
export const RACE_DIAPAUSE_FIELD = "diapauseMode";
export const RACE_DIAPAUSE_MODES = Object.freeze(["none", "season", "condition"]);
/** 内置带沉睡之种的种族（按基种族）；没列的为 none */
export const BUILTIN_RACE_DIAPAUSE = Object.freeze({
  乌尔萨: "season", 赛尔克族: "season", 镰鼬: "season", 半人鹿: "season", 雪族: "season", 巨魔: "season",
  棘甲族: "season", 蜻蛉族: "season", 禾灵: "season", 金蝉族: "season",
  玛坦戈: "season", 怪蕈类: "season", 怪植类: "season", 沙虫族: "season", 怪虫类: "season", 怪鱼类: "season",
  卡玛佐兹: "condition", 袋兽族: "condition", 哥布林: "condition", 深潜者: "condition",
  怪兽类: "condition", 怪爬虫类: "condition", 绒虫族: "condition",
  灯笼鱼族: "condition", 景天族: "condition", 史萊姆: "condition",
  菌毒族: "season", 巴洛美兹: "season", 本耶普: "season",
  蜾捻族: "condition", 伊斯族: "condition", 廷达洛斯猎犬: "condition",
  太岁: "condition", 飞天水螅: "condition", 蚊魔: "condition", 蚯蚓族: "condition",
  臭鼬族: "season", 树妖: "condition", 蝗魔: "condition", 长生民: "condition",
  寄木族: "season", 海蝶族: "condition", 星之彩: "condition", 布妖: "condition",
  // 1.8.2 按 155 族盘点补上
  鲛人: "season", 枭熊: "season", 米戈: "season", 龟族: "season", 避役族: "season", 独居虫人: "season",
  啮齿族: "condition", 修格斯: "condition",
});
export const RACE_METABOLISM_FIELD = "metabolismType";
/** 水栖：一直泡在水里，渴慢下来（×0.3） */
export const RACE_AQUATIC_FIELD = "aquatic";
export const AQUATIC_THIRST_FACTOR = 0.3;
/** 独居：天性独来独往，伴意慢下来（×0.3，约 23 天才满） */
export const RACE_SOLITARY_FIELD = "solitary";
export const SOLITARY_COMPANIONSHIP_FACTOR = 0.3;
export const METABOLISM_TYPES = Object.freeze({
  warm: Object.freeze({ label: "恒温", pace: Object.freeze({ food: 1, thirst: 1, urine: 1, stool: 1, sleep: 1 }), hint: "" }),
  fast: Object.freeze({ label: "高代谢", pace: Object.freeze({ food: 1.5, thirst: 1.5, urine: 1.3, stool: 1.3, sleep: 1 }), hint: "代谢快，饿与渴来得比人类快" }),
  cold: Object.freeze({ label: "冷血", pace: Object.freeze({ food: 0.15, thirst: 0.5, urine: 0.5, stool: 0.15, sleep: 1.2 }), hint: "一次吃饱能撑四五天，便意十天左右才来，常晒太阳打盹" }),
  absorb: Object.freeze({ label: "光合／吸收", pace: Object.freeze({ food: 0.2, thirst: 1, urine: 0.8, stool: 0.1, sleep: 0.8 }), hint: "靠光合或吸收养分，很少进食但要水，几乎不排便" }),
  spirit: Object.freeze({ label: "灵养", pace: Object.freeze({ food: 0.3, thirst: 0.5, urine: 0.5, stool: 0.3, sleep: 0.7 }), hint: "以灵气、神性或梦、情绪、精气为食，两三天才需要进食" }),
  inert: Object.freeze({ label: "非生物", pace: Object.freeze({ food: 0.1, thirst: 0.1, urine: 0.1, stool: 0.05, sleep: 0.5 }), hint: "饿意是魔力或燃料补给、渴意是冷却润滑或元素补充、尿意便意是排出废料残渣、困意是休眠充能，都来得很慢" }),
});
export const METABOLISM_TYPE_KEYS = Object.freeze(Object.keys(METABOLISM_TYPES));
export const METABOLISM_PACE_KEYS = Object.freeze(["food", "thirst", "urine", "stool", "sleep"]);
/** 内置种族的代谢型：没列的是恒温 */
const BUILTIN_METABOLISM_GROUPS = Object.freeze({
  fast: ["鸟族", "怪鸟类", "夜枭", "啮齿族", "狗头人", "月兔", "镰鼬", "卡玛佐兹", "天狗", "鸡蛇族", "半身人", "蝇魔", "炉蚜", "蜻蛉族", "杜鹃族", "貔貅", "飞棍", "蜂鸟", "翼人", "蚊魔", "独角兔", "阿修罗", "蝗魔", "阿米特"],
  cold: ["蜥蜴人", "怪爬虫类", "蛇人", "梅杜莎", "龟族", "蛙族", "蝾螈族", "河童", "鱼人", "人鱼", "鲛人", "怪鱼类", "斯库拉", "虾蟹族", "海马族", "棘皮族", "群居虫人", "独居虫人", "怪虫类", "双生螳螂", "阿拉克涅", "百足氏", "蝎罗氏", "绒虫族", "星繭族", "宝箱怪", "沙虫族", "蜚蠊族", "蜃族", "灯笼鱼族", "避役族", "腔棘鱼", "阳螺", "蜾捻族", "足具虫族", "蚯蚓族", "本耶普", "卡律布狄斯", "树懒族", "鳄族", "鲎族"],
  absorb: ["妖精", "怪植类", "爱那温", "怪蕈类", "玛坦戈", "华根蕴果", "禾灵", "景天族", "米戈", "史萊姆", "修格斯", "菌毒族", "海蛞蝓族", "水母族", "触手怪", "巴洛美兹", "太岁", "黑森幼体", "树妖", "长生民", "寄木族", "海蝶族", "曼德拉草", "星之彩", "布妖"],
  spirit: ["仙鹤", "穹鹏族", "西方龙", "海德拉", "东方龙", "羽蛇", "麒麟", "凤凰", "白泽", "帝江", "圣甲虫", "渊蛟族", "金蝉族", "卡邦克尔", "脉望", "天使", "恶魔", "宁芙", "夢貘", "图帕", "律灵", "媚魔", "夢魔", "眼魔", "摩羯", "伊斯族", "单卡拉比族", "八咫乌", "聂法雷姆", "獬豸"],
  inert: ["石像鬼", "烛灵", "人偶", "魔像", "墨灵", "宝石人", "奈米丛族", "元素灵", "灯神", "影魔", "活体铠甲", "核焰族", "电子幽灵", "镜灵", "反迷因体", "高维体", "廷达洛斯猎犬", "飞天水螅", "幽魂"],
});
const BUILTIN_METABOLISM_TYPE = Object.freeze(Object.fromEntries(Object.entries(BUILTIN_METABOLISM_GROUPS).flatMap(([type, races]) => races.map((race) => [race, type]))));
const BUILTIN_SOLITARY_RACES = Object.freeze(new Set(["原兽族", "独居虫人", "阿拉克涅", "蝎罗氏", "百足氏", "双生螳螂", "圣甲虫", "怪虫类", "蛇人", "梅杜莎", "龟族", "鸡蛇族", "怪爬虫类", "乌尔萨", "棘甲族", "蜻蛉族", "脉望", "杜鹃族", "蜃族", "灯笼鱼族", "避役族", "渊蛟族", "反迷因体", "高维体", "斯库拉", "西方龙", "海德拉", "沙虫族", "穹鹏族", "宝箱怪", "眼魔", "影魔", "灯神", "独角兽", "凤凰", "斯芬克斯", "鵺", "雪族", "夢貘", "石像鬼", "怪植类", "爱那温", "华根蕴果", "夜枭", "枭熊", "蜂鸟", "腔棘鱼", "蜾捻族", "廷达洛斯猎犬", "太岁", "飞天水螅", "冢雉族", "本耶普", "单卡拉比族", "卡律布狄斯", "凯尔派", "独角兔", "八咫乌", "树懒族", "臭鼬族", "树妖", "鳄族", "曼德拉草", "獬豸", "阿米特", "幽魂", "星之彩", "布妖"]));
const BUILTIN_AQUATIC_RACES = Object.freeze(new Set(["赛尔克族", "鲸豚族", "赛壬", "企鹅族", "蜻蛉族", "蛙族", "蝾螈族", "河童", "鱼人", "人鱼", "鲛人", "怪鱼类", "斯库拉", "虾蟹族", "海马族", "棘皮族", "海蛞蝓族", "水母族", "蜃族", "灯笼鱼族", "渊蛟族", "宁芙", "腔棘鱼", "阳螺", "摩羯", "河狸族", "足具虫族", "本耶普", "单卡拉比族", "卡律布狄斯", "凯尔派", "长生民", "鳄族", "鲎族", "海蝶族", "曼德拉草"]));

/**
 * 外口布局（1.6.0／1.7.6 扩充尿生殖共道）：产道从哪个口出来。只决定外阴画面、肛交算不算产道、提示词里的一句话，不改子宫与产道的形状（各族共用）。
 * - separate 分离开口：阴道、尿道、肛门各自分开（人类，没列的种族都是这个）
 * - urogenital 尿生殖共道：尿道与阴道共用一个非管状外口（无独立可见尿道口，体内可有尿道），肛门另外分开
 * - cloaca 泄殖腔：只有一个外口，没有独立的肛门，所以肛交就是插进产道
 * - tube 管状：产道末端是一根管（鬣狗的伪阴茎、花蕊、产卵管）；肛门另外分开
 * - penile 阴茎分娩：孕夫从阴茎尿道口生；肛门另外分开
 * - anal 孕夫・肛门分娩：精方长出子宫，产道通到肛门，所以肛门就是产道
 * penile 与 anal 只给孕夫（没有种族预设）；角色的 base.outletLayout 有填就照填，没填照种族。
 */
export const OUTLET_LAYOUTS = Object.freeze(["separate", "urogenital", "cloaca", "tube", "penile", "anal"]);
export const OUTLET_LAYOUT_LABELS = Object.freeze({
  separate: "分离开口", urogenital: "尿生殖共道（尿道与阴道共用外口，肛门分开）", cloaca: "泄殖腔（单一外口）", tube: "管状（产道末端是一根管）", penile: "阴茎分娩（孕夫）", anal: "肛门分娩（孕夫）",
});
/** 这两种布局的肛门就是产道：肛交照产道算（会受孕、算宫脱与顶胎） */
export const ANAL_BIRTH_CANAL_LAYOUTS = Object.freeze(new Set(["cloaca", "anal"]));
const BUILTIN_OUTLET_LAYOUT_GROUPS = Object.freeze({
  urogenital: [
    // 非管状尿生殖共道（1.7.6／1.8.2）：非灵长类胎盘哺乳兽形、半人兽躯、有蹄类、大型食肉类、鳍足与鲸目、厚皮与贫齿类
    "怪兽类", "半人马", "半人鹿", "半人驼", "赛尔克族", "鲸豚族", "米诺陶族", "萨堤尔族", "豕族",
    "乌尔萨", "洪兽族", "尼米亚族", "地狱犬", "夢貘", "棘甲族", "独角兽", "天马", "空鲸", "河狸族", "凯尔派", "树懒族",
  ],
  cloaca: ["袋兽族", "原兽族", "鸟族", "怪鸟类", "仙鹤", "夜枭", "鸡蛇族", "赛壬", "陆行鸟", "企鹅族", "杜鹃族", "飞棍", "蜂鸟", "沙虫族", "蜥蜴人", "怪爬虫类", "恐龙族", "怪蕈类", "海蛞蝓族", "龟族", "虾蟹族", "宝箱怪", "阿拉克涅", "百足氏", "天狗", "深潜者", "拜亚基", "修格斯", "狗头人", "人鱼", "鱼人", "鲛人", "怪鱼类", "腔棘鱼", "阳螺", "斯库拉", "绒虫族", "蛇人", "蛙族", "蝾螈族", "眼魔", "水母族", "棘皮族", "河童", "梅杜莎", "蝎罗氏", "蜃族", "灯笼鱼族", "避役族", "帝江", "摩羯", "史萊姆", "菌毒族", "烛灵", "图帕", "奈米丛族", "元素灵", "影魔", "活体铠甲", "灰人", "反迷因体", "高维体", "廷达洛斯猎犬",
    "太岁", "黑森幼体", "飞天水螅", "足具虫族", "蚯蚓族", "冢雉族", "本耶普", "单卡拉比族", "卡律布狄斯",
    "长生民", "鳄族", "鲎族", "海蝶族", "幽魂", "星之彩", "布妖",
    // 奇美拉与神兽系胎转卵生（鸡蛇族已在上面）：下半身照有袋类的袋鼠型外口（使用者 2026-11-28／1.7.4 补貔貅／1.8.2 补獬豸、阿米特）
    "奇美拉", "鵺", "狮鹫", "斯芬克斯", "白泽", "麒麟", "枭熊", "貔貅", "獬豸", "阿米特"],
  tube: ["鬣狗族", "怪植类", "爱那温", "群居虫人", "怪虫类", "独居虫人", "双生螳螂", "蝇魔", "蜚蠊族", "触手怪", "米戈", "炉蚜", "海马族", "蜻蛉族", "脉望", "金蝉族", "蜾捻族", "蚊魔", "树妖", "蝗魔", "寄木族", "曼德拉草"],
});
const BUILTIN_OUTLET_LAYOUT = Object.freeze(Object.fromEntries(Object.entries(BUILTIN_OUTLET_LAYOUT_GROUPS).flatMap(([layout, races]) => races.map((race) => [race, layout]))));

/**
 * 非血肉的通道纹理（1.6.0）：这几族的产道内壁不是湿热的肉，模型照常写成肉壁会和画面冲突，提示词附一句；
 * 皱襞、环褶、光滑、纵纹、经络都接近血肉，不送。
 */
const BUILTIN_CANAL_TEXTURE_GROUPS = Object.freeze({
  "叶脉（植物的叶脉与纤维）": ["怪植类", "爱那温", "华根蕴果", "禾灵", "景天族", "巴洛美兹", "寄木族", "曼德拉草"],
  "菌褶（蕈伞下的菌褶）": ["怪蕈类", "玛坦戈", "菌毒族", "黑森幼体"],
  "鳞衬（内壁衬着细鳞）": ["西方龙", "东方龙", "海德拉", "麒麟", "渊蛟族"],
  "晶面（矿物或镜面晶面，坚硬冰凉）": ["石像鬼", "魔像", "宝石人", "镜灵", "高维体"],
  "蜡滴（温热的蜡质）": ["烛灵"],
  "接缝（人造的拼接缝）": ["人偶", "活体铠甲"],
  "墨晕（晕开的墨色）": ["墨灵"],
  "金属格（细密的金属网格）": ["奈米丛族"],
  "像素（数据化的像素与扫描线）": ["电子幽灵"],
  "影纹（流动的影子）": ["影魔", "反迷因体", "廷达洛斯猎犬", "飞天水螅", "幽魂", "星之彩"],
});
const BUILTIN_CANAL_TEXTURE = Object.freeze(Object.fromEntries(Object.entries(BUILTIN_CANAL_TEXTURE_GROUPS).flatMap(([texture, races]) => races.map((race) => [race, texture]))));

export function normalizeOutletLayout(value) {
  const key = String(value || "").trim();
  return OUTLET_LAYOUTS.includes(key) ? key : null;
}

/** 种族预设的外口布局；混血取血统占比最大的那一族（平手规则见 pickDominantRaceName），名录外的自订种族当分离开口 */
export function getRaceOutletLayout(race, bloodline = null, motherRace = null, motherBloodline = null, tie = null) {
  const dominant = pickDominantRaceName(race, bloodline, motherRace, motherBloodline, tie);
  return BUILTIN_OUTLET_LAYOUT[getBaseRaceName(dominant || race)] || "separate";
}

/**
 * 注册时可选的外口布局（1.6.0，使用者 2026-11-28）：种族预设，加上少数个体差异。
 * - 分离开口每族都能选（角色卡写明下身是人形，例如拉弥亚化出人腿）。
 * - 下面这几族另可选泄殖腔或管状（真身是鸟、爬虫或虫的形态，见 plan/REPRODUCTIVE_LAYOUT_RACE_MATRIX.md）。
 * 孕夫的两种外口由注册流程另行提供。此处只列种族选项，身体转化也使用这份列表。
 */
const EXTRA_OUTLET_OPTIONS = Object.freeze({
  urogenital: ["兽耳族", "妖狐", "貓又", "镰鼬", "化狸", "狛犬", "月兔", "卡玛佐兹", "巴洛美兹", "沙番族", "独角兔", "臭鼬族"],
  cloaca: ["穹鹏族", "凤凰", "西方龙", "东方龙", "羽蛇", "海德拉", "渊蛟族", "群居虫人", "独居虫人", "怪虫类", "双生螳螂", "蜻蛉族", "伊斯族", "八咫乌"],
  tube: ["怪虫类", "独居虫人", "飞棍"],
});
export const REGISTRY_OUTLET_LAYOUTS = OUTLET_LAYOUTS;

/** 这个种族注册时可选的外口布局，第一个是预设 */
export function getRaceOutletOptions(race, bloodline = null, tie = null) {
  const preset = getRaceOutletLayout(race || "人类", bloodline, null, null, tie);
  const name = getBaseRaceName(pickDominantRaceName(race || "人类", bloodline, null, null, tie) || race || "人类");
  const options = [preset, "separate", ...Object.entries(EXTRA_OUTLET_OPTIONS).filter(([, races]) => races.includes(name)).map(([layout]) => layout)];
  return [...new Set(options)];
}

/** 注册另允许明确指定两种孕夫布局，种族预设仍在首位。 */
export function getRegistryOutletOptions(race, bloodline = null, tie = null) {
  return [...getRaceOutletOptions(race, bloodline, tie), "penile", "anal"];
}

/** 角色当下的外口布局：base.outletLayout 有填就照填，没填照种族 */
export function getCharacterOutletLayout(base) {
  return normalizeOutletLayout(base?.outletLayout) || getRaceOutletLayout(base?.race || "人类", base?.bloodline || null, null, null, base);
}

/**
 * 剑外形的种族建议（1.6.0）：注册精方或长出阴茎时，模型照设定判断不出来的项才拿来补，使用者之后可改。
 * 种族不决定剑的外形；子项不带专属建议（照基种族）；没列的种族不补。栏位同 sires.js 的 SWORD_TRAIT_FIELDS。
 */
const TWIN_HIDDEN = Object.freeze({ swordTwin: true, swordScrotum: false });
const BUILTIN_SWORD_SUGGESTIONS = Object.freeze({
  // 犬科：尖锥头＋根部球结，射精后结住
  地狱犬: { swordTip: "tapered", swordKnot: true, swordLock: true },
  狛犬: { swordTip: "tapered", swordKnot: true, swordLock: true },
  // 马科：喇叭头
  半人马: { swordTip: "flared" }, 天马: { swordTip: "flared" }, 独角兽: { swordTip: "flared" }, 凯尔派: { swordTip: "flared" },
  // 鹿、牛、驼：细长尖锥
  半人鹿: { swordTip: "tapered" }, 半人驼: { swordTip: "tapered" }, 米诺陶族: { swordTip: "tapered" },
  // 猫科：冠下倒刺
  貓又: { swordBarbs: true }, 斯芬克斯: { swordBarbs: true }, 尼米亚族: { swordBarbs: true },
  // 兽人、巨魔：青筋
  欧克: { swordShaft: "veined" }, 巨魔: { swordShaft: "veined" },
  // 有袋类：分叉成两个头；单孔目：藏在泄殖腔里的双头剑，没有阴囊
  袋兽族: { swordTwin: true }, 原兽族: TWIN_HIDDEN,
  // 爬虫、鲨：一对半阴茎（鲨是一对鳍脚），没有阴囊
  蜥蜴人: TWIN_HIDDEN, 怪爬虫类: TWIN_HIDDEN, 蛇人: TWIN_HIDDEN, 梅杜莎: TWIN_HIDDEN, 鸡蛇族: TWIN_HIDDEN, 狗头人: TWIN_HIDDEN, 鲛人: TWIN_HIDDEN, 避役族: TWIN_HIDDEN,
  // 龟、恐龙、鸟、鲸豚、鱼、两栖：睾丸在体内
  龟族: { swordScrotum: false }, 恐龙族: { swordScrotum: false }, 鸟族: { swordScrotum: false }, 怪鸟类: { swordScrotum: false },
  仙鹤: { swordScrotum: false }, 夜枭: { swordScrotum: false }, 天狗: { swordScrotum: false }, 赛壬: { swordScrotum: false },
  陆行鸟: { swordScrotum: false }, 企鹅族: { swordScrotum: false }, 杜鹃族: { swordScrotum: false }, 蜂鸟: { swordScrotum: false }, 冢雉族: { swordScrotum: false }, 八咫乌: { swordScrotum: false }, 鲸豚族: { swordScrotum: false },
  人鱼: { swordScrotum: false }, 鱼人: { swordScrotum: false }, 怪鱼类: { swordScrotum: false }, 腔棘鱼: { swordScrotum: false }, 摩羯: { swordScrotum: false }, 深潜者: { swordScrotum: false }, 灯笼鱼族: { swordScrotum: false },
  蛙族: { swordScrotum: false }, 蝾螈族: { swordScrotum: false }, 河童: { swordScrotum: false }, 本耶普: { swordScrotum: false }, 鳄族: { swordScrotum: false }, 鲎族: { swordScrotum: false },
  // 龙：一节节的棱环，鳞下藏着
  西方龙: { swordShaft: "ridged", swordScrotum: false }, 东方龙: { swordShaft: "ridged", swordScrotum: false }, 海德拉: { swordShaft: "ridged", swordScrotum: false }, 渊蛟族: { swordShaft: "ridged", swordScrotum: false },
  // 触手：能弯、会自己动的尖剑
  触手怪: { swordTip: "tapered", swordShaft: "tentacle", swordScrotum: false }, 斯库拉: { swordTip: "tapered", swordShaft: "tentacle", swordScrotum: false }, 卡律布狄斯: { swordTip: "tapered", swordShaft: "tentacle", swordScrotum: false },
  // 虫：分节的棱环
  群居虫人: { swordShaft: "ridged", swordScrotum: false }, 独居虫人: { swordShaft: "ridged", swordScrotum: false }, 怪虫类: { swordShaft: "ridged", swordScrotum: false },
  蜚蠊族: { swordShaft: "ridged", swordScrotum: false }, 蝇魔: { swordShaft: "ridged", swordScrotum: false }, 双生螳螂: { swordShaft: "ridged", swordScrotum: false },
  蜻蛉族: { swordShaft: "ridged", swordScrotum: false }, 脉望: { swordShaft: "ridged", swordScrotum: false }, 金蝉族: { swordShaft: "ridged", swordScrotum: false },
  飞棍: { swordShaft: "ridged", swordScrotum: false }, 蜾捻族: { swordShaft: "ridged", swordScrotum: false }, 蚊魔: { swordShaft: "ridged", swordScrotum: false },
  树妖: { swordShaft: "ridged", swordScrotum: false }, 蝗魔: { swordShaft: "ridged", swordScrotum: false }, 寄木族: { swordShaft: "ridged", swordScrotum: false },
});

/** 种族的剑外形建议；混血取占比最大的那一族，没有建议回传空物件 */
export function getRaceSwordSuggestion(race, bloodline = null, tie = null) {
  const dominant = pickDominantRaceName(race, bloodline, null, null, tie);
  return { ...(BUILTIN_SWORD_SUGGESTIONS[getBaseRaceName(dominant || race)] || {}) };
}

/** 种族的非血肉通道纹理（给提示词的一句），血肉的种族回传 null；混血取占比最大的那一族 */
export function getRaceCanalTexture(race, bloodline = null, tie = null) {
  const dominant = pickDominantRaceName(race, bloodline, null, null, tie);
  return BUILTIN_CANAL_TEXTURE[getBaseRaceName(dominant || race)] || null;
}

/**
 * 泌乳量（1.5.4）：乳意累积的倍率，与承载耐受脱钩，只看胚型（不是种族栏位，不进百科、不进提示词）——
 * 生下来要不要吃奶主要看胚型：胎生最高，再来卵胎生、不定型、胎转卵生，卵生最低。
 */
export const LACTATION_BY_EMBRYO_TYPE = Object.freeze({ "胎生": 1, "卵胎生": 0.6, "不定型": 0.5, "胎转卵生": 0.4, "卵生": 0.3 });

/** 混血的泌乳量：各成分照自己的胚型，按血统加权；没收录的成分当 1 */
export function getMergedLactation(race, bloodline = null) {
  const parts = getWeightedRaceParts(race, bloodline);
  let total = 0;
  let sum = 0;
  for (const part of parts) {
    const profile = getRacePhysiologyProfile(part.name);
    sum += part.weight * (profile ? (LACTATION_BY_EMBRYO_TYPE[profile[RACE_EMBRYO_TYPE_FIELD]] ?? 1) : 1);
    total += part.weight;
  }
  return total > 0 ? roundTo(sum / total, 4) : 1;
}

export function normalizeMetabolismType(value) {
  const key = String(value || "").trim();
  return METABOLISM_TYPE_KEYS.includes(key) ? key : null;
}

/** 自订物种缺栏位时的底：人类的内置值（不含短敘述） */
const HUMAN_TEMPLATE_PROFILE = (() => {
  const { [RACE_INTRODUCTION_FIELD]: _line, ...profile } = RACE_DEFINITIONS['人类'];
  return Object.freeze(profile);
})();

/**
 * 改名：旧名在读取时一律换成新名（存档另由 state_migration 一次改写）。
 * 只列内置种族的基名，装饰子项（百足姬-赤）由 canonicalizeRaceName 保留。
 * 1.1.4 一批；1.2.1 植物族、真菌族改成非人形的怪植类、怪菌类，虫族改称虫人（与完整虫形的怪虫类区隔），
 * 植物亚人改指花中少女爱那温，真菌亚人没有亚人可接（当时菌类的类人归米戈），不再收；1.4.1 起蕈类的类人是玛坦戈。
 */
export const RACE_RENAMES = Object.freeze({
  百足姬: '百足氏',
  蝎罗: '蝎罗氏',
  植物亚人: '爱那温',
  植物族: '怪植类',
  真菌族: '怪蕈类',
  // 1.4.1：「菌」容易让人想到细菌，完整的蘑菇魔物改称怪蕈类
  怪菌类: '怪蕈类',
  社会虫族: '群居虫人',
  独居虫族: '独居虫人',
  月兔族: '月兔',
  狮鹫族: '狮鹫',
  蛙人: '蛙族',
  鸟人: '鸟族',
  兽人: '欧克',
  半兽人: '欧克',
  // 1.3.1：赛壬（Siren）入名录后，「海妖」改用介绍里的 Scylla 本名，免得两族同名
  海妖: '斯库拉',
  // 1.7.4：151 族扩编改名与清理
  心魇: '图帕',
  华根蕴桃: '华根蕴果',
  熊人族: '乌尔萨',
  鼠人: '啮齿族',
  夺心魔: '触手怪',
  // 1.7.4+：三巨兽改名（陆洪兽／天穹鹏／海渊蛟）
  比蒙族: '洪兽族',
  雷鸟: '穹鹏族',
  利维亚桑族: '渊蛟族',
  // 1.7.6：百科全称指向简称键名
  伊斯之伟大种族: '伊斯族',
  // 1.8.2：改名与译名别名
  甲壳族: '虾蟹族',
  蚊族: '蚊魔',
  涅法雷姆: '聂法雷姆',
  奈非天: '聂法雷姆',
  不死民: '长生民',
});

// 以简体字形为键：模型写繁体、简体或混用都能对上内置名称
const RACE_NAME_LOOKUP = new Map([
  ...ALL_BUILTIN_RACES.map((race) => [toSimplifiedName(race), race]),
  ...Object.entries(RACE_RENAMES).map(([from, to]) => [toSimplifiedName(from), to]),
]);

// 百科自订物种的名称（setRacePhysiologyOverrides 时重建）：繁简写法都对得上
let customRaceNameLookup = new Map();
// 百科内置物种的族名覆盖反查（setRacePhysiologyOverrides 时重建）：显示名（简体归一化）→ 内置基名
let raceDisplayNameLookup = new Map();
// 百科衍生类型的显示名覆盖反查（setDerivedTypeOverrides 时重建）：显示名（简体归一化）→ 衍生基名
let derivedDisplayNameLookup = new Map();

/** 单一成分（可带 -装饰子项）的规范名；查不到的名录外种族原样返回 */
export function canonicalizeRaceName(component) {
  const value = String(component || '').trim();
  if (!value) return '';
  const separatorIndex = value.indexOf('-');
  const base = separatorIndex >= 0 ? value.slice(0, separatorIndex).trim() : value;
  const subtype = separatorIndex >= 0 ? value.slice(separatorIndex) : '';
  const simplified = toSimplifiedName(base);
  return (RACE_NAME_LOOKUP.get(simplified) || customRaceNameLookup.get(simplified) || raceDisplayNameLookup.get(simplified) || base) + subtype;
}

/**
 * 整串种族描述的规范化：保留 [衍生] 前缀、x 分隔与 1/4、25% 之类的比例写法，只换种族与衍生的名称。
 * 存档迁移与 parseRaceDescriptor 共用。
 */
export function canonicalizeRaceDescriptor(rawRace) {
  const value = String(rawRace || '').trim();
  if (!value) return value;
  const derivedMatch = value.match(/^\[([^\]]+)\](.*)$/);
  const prefix = derivedMatch ? `[${canonicalizeDerivedTypeName(derivedMatch[1])}]` : '';
  const body = derivedMatch ? derivedMatch[2] : value;
  const canonicalBody = body.split(/([xX×])/).map((part, index) => {
    if (index % 2 === 1) return part;
    const match = part.match(/^(\s*(?:\d+(?:\.\d+)?\s*\/\s*\d+(?:\.\d+)?|\d+(?:\.\d+)?\s*%)?\s*)(.*?)(\s*(?:\d+(?:\.\d+)?\s*%)?\s*)$/);
    if (!match || !match[2]) return part;
    return match[1] + canonicalizeRaceName(match[2]) + match[3];
  }).join('');
  return prefix + canonicalBody;
}
const racesByEmbryoType = (type) => Object.freeze(ALL_BUILTIN_RACES.filter((race) => RACE_DEFINITIONS[race].embryoType === type));
export const VIVIPAROUS_RACES = racesByEmbryoType("胎生");
export const OVIPAROUS_RACES = racesByEmbryoType("卵生");
export const OVOVIVIPAROUS_RACES = racesByEmbryoType("卵胎生");
export const METOVIVIPAROUS_RACES = racesByEmbryoType("胎转卵生");
export const AMORPHOUS_RACES = racesByEmbryoType("不定型");

/** 大多数物种不写的栏位：没有乏情、每季一轮 */
const PHYSIOLOGY_FIELD_DEFAULTS = Object.freeze({ dormancyDays: 0, seasonCycles: 1, fetalBulkRatio: null, spermStorageDays: 0 });
const BASE_PHYSIOLOGY_FIELDS = RACE_PHYSIOLOGY_FIELDS.filter((field) => field !== "companionEggsMean" && field !== "recoveryCoefficient" && field !== "fetalBulkRatio");
/** 只含八项基础生理数值的内置表（伴生卵、恢复系数、核型与胚型见 getBuiltinRacePhysiologyProfile） */
export const RACE_PHYSIOLOGY_PROFILES = Object.freeze(Object.fromEntries(ALL_BUILTIN_RACES.map((race) => [
  race,
  Object.fromEntries(BASE_PHYSIOLOGY_FIELDS.map((field) => [field, RACE_DEFINITIONS[race][field]
    ?? (field === "spermStorageDays" ? BUILTIN_SPERM_STORAGE_DAYS[race] : undefined) ?? PHYSIOLOGY_FIELD_DEFAULTS[field]])),
])));

export const DERIVED_TYPE_RACES = Object.freeze([
  "修炼",
  "魔导",
  "妖怪",
  "神祇",
  "不死",
  "血族",
  "星际",
  "机械",
  "器灵",
  "变异",
  "序列",
  "兽化",
  "咒缚"
]);

export const DERIVED_TYPE_INTRODUCTION_LINES = Object.freeze({
  "修炼": "Cultivator，东方修仙体系；吸收天地灵气、化为自身超凡力量的个体。",
  "魔导": "Magus，西方魔法体系：以魔力与术式为根基；巫师血脉、猎魔士与法师皆归此类，不限性别。",
  "妖怪": "Youkai，由执念生智、汲取世人畏惧与认知而存在的异类，遵循自身的怪谈规则。",
  "神祇": "Deity，受凡人祈求与香火供奉而维持神格的存在，具明确神职领域。",
  "不死": "Undead，以死气驱动躯壳的亡者，保留生前记忆但情感淡漠。",
  "血族": "Vampire，以血为食的优雅掠食者，畏光。",
  "星际": "Xeno，具蜂群思维或高维精神体特质的星际物种，与母体网路心灵共鸣。",
  "机械": "Android，以核心能源与算力驱动的机械体，具拟似人格。",
  "器灵": "Artifact Spirit，器物生智而成的灵体，与持有者共鸣。",
  "变异": "Mutant，基因突变而获得超自然能力的个体。",
  "序列": "Secondary Dynamics，在原有性别与种族之外具有第二生理或精神序列的个体；涵盖 ABO、哨兵／向导与 Dom／Sub Universe。",
  "兽化": "Therian，原种族个体带有动物性身体特征与本能；程度可仅有兽耳、尾巴、敏锐感官与发情周期，也可进一步半兽化或化为完整兽形。",
  "咒缚": "Hexbound，先祖与某个存在立约、诅咒随血脉代代相传的一族，近似整个家系都签了约的邪术师（Warlock）；契约主常伴左右，无论本人意愿。",
});

export const DERIVED_TYPE_INHERITANCE_PROFILES = Object.freeze({
  "修炼": Object.freeze({
    inheritanceSpeed: 0.8
  }),
  "魔导": Object.freeze({
    inheritanceSpeed: 1.0
  }),
  "妖怪": Object.freeze({
    inheritanceSpeed: 1.25
  }),
  "神祇": Object.freeze({
    inheritanceSpeed: 0.25
  }),
  "不死": Object.freeze({
    inheritanceSpeed: 2.5
  }),
  "血族": Object.freeze({
    inheritanceSpeed: 1.9
  }),
  "星际": Object.freeze({
    inheritanceSpeed: 1.7
  }),
  "机械": Object.freeze({
    inheritanceSpeed: 0.5
  }),
  "器灵": Object.freeze({
    inheritanceSpeed: 0.65
  }),
  "变异": Object.freeze({
    inheritanceSpeed: 1.55
  }),
  "序列": Object.freeze({
    inheritanceSpeed: 1.1
  }),
  "兽化": Object.freeze({
    inheritanceSpeed: 1.4
  }),
  // 整个家系都在约中：遗传速度取系统上限，最难摆脱
  "咒缚": Object.freeze({
    inheritanceSpeed: 3
  })
});

/** 极性步调可覆写的范围；0 会让极性永远不动，下限留 0.05 */
export const FLUX_PACE_MIN = 0.05;
export const FLUX_PACE_MAX = 5;
/**
 * fluxPace（1.8.1）：极性需求累积的步调，1 ＝ 48 小时从 0 到 100。跟衍生类型走，不乘原种族的代谢型：
 * 原种族管吃喝尿便困，衍生管超凡本源多久失衡一次。
 */
export const DERIVED_TYPE_FLUX_PROFILES = Object.freeze({
  "修炼": Object.freeze({
    fluxPace: 0.65,
    fluxName: "炁",
    fluxDefinition: "个体吸收天地灵气转化为自身的超凡生命能量。\n[平衡] 气息绵长，身心空灵，能完美掌控超凡能力，与自然环境共鸣。\n[正极] 表现为‘走火入魔’：生理上经脉胀痛欲裂、体表溢出肉眼可见的能量狂潮甚至七窍流血；心理上狂躁易怒、心魔幻象丛生，容易失去理智进行无差别破坏。\n[负极] 表现为‘散功衰败’：生理上经脉萎缩闭塞、肉身加速衰老、畏寒骨痛；心理上神识昏沉、感知迟钝，完全无法调动任何术法，甚至退化为凡人状态。",
  }),
  "魔导": Object.freeze({
    fluxPace: 1,
    fluxName: "魔力",
    fluxDefinition: "体内蓄积并循环的魔力总量与操控余裕，是施术与维持术式的基础。\n[平衡] 魔力循环平顺，能稳定维持术式与结界，咏唱精准；对魔力波动的感知敏锐，研究与日常生活兼顾。\n[正极] 表现为‘魔力暴走’：生理上魔纹自体表浮现并发烫、魔力外泄扭曲周遭（灯火自燃、物件浮空、气温骤降），指尖不受控地放电；心理上被求知欲与万能感吞噬，无视代价推进禁忌术式，对旁人的劝阻显出居高临下的不耐。\n[负极] 表现为‘魔力枯竭’：生理上失温畏寒、指节僵冷、咏唱中断，连最基础的术式都点不燃，伴随剧烈偏头痛与耳鸣；心理上陷入‘不再是魔法师’的存在危机，回避同行，藏起法杖与魔导书。",
  }),
  "妖怪": Object.freeze({
    fluxPace: 0.5,
    fluxName: "妖力",
    fluxDefinition: "由执念生智并汲取世人‘畏惧与认知’而存在的异类法则，与常理相悖。\n[平衡] 具备独特的人格与癖好，能披着人皮或化为人形在现世中游荡，既保留异类的诡谲，又沾染着人世的烟火气，行为遵循自身的‘专属怪谈规则’。\n[正极] 表现为‘大妖/神隐’(不入世)：生理上彻底褪去人形，显露出庞大或恐怖的本体（或化为纯粹的自然现象/概念），周围常理被扭曲（如重力失效、时间错乱）；心理上视角拔高至‘非人’，彻底失去对人类的共情与兴趣，逻辑变得古老、傲慢且无法沟通，随时准备脱离现世前往彼岸。\n[负极] 表现为‘物化/归寂’(被世界吞噬)：生理上身躯逐渐变得半透明或边缘破碎，不可逆地退化回未开智的本源状态（如变回一只普通的野狐、一把破伞、一阵无形的风）；心理上陷入强烈的存在危机与迷茫，逐渐遗忘自己的名字与记忆，语言能力退化，充满即将被世界规则‘抹消’的无力感与恐惧。"
  }),
  "神祇": Object.freeze({
    fluxPace: 0.2,
    fluxName: "信仰",
    fluxDefinition: "源自凡人祈求、敬畏与香火供奉的概念集合体，是维持神力与神格的基石。\n[平衡] 威严且从容，具备明确的神职领域（如丰收、战争），能轻易展现与自身领域相关的神迹，对凡人抱持着宏观的慈悲或理性的管理者姿态。\n[正极] 表现为‘神格吞噬’：生理上神光刺眼夺目，周身充斥着令人无法直视的极端威压，随口一言皆成法则；心理上‘神性’彻底压倒‘人性’，自我意识被狂热信徒的‘期望’所绑架，成为冰冷、绝对且不知变通的‘概念机器’（例如正义之神变得为了惩罚罪恶而无差别屠戮），失去个人情感与私心。\n[负极] 表现为‘堕落/坠星’：生理上神环破碎、神力枯竭，肉身变得如同凡人般脆弱、会生病受伤流血，甚至衣衫褴褛如流浪者；心理上承受着被世人遗忘的巨大孤独与恐慌，从云端跌落后‘人性’剧烈反弹，变得极度渴望被关注、情绪化、甚至会为了一点点微小的供奉或陪伴而对凡人展现出卑微与依赖。"
  }),
  "不死": Object.freeze({
    fluxPace: 0.55,
    fluxName: "死气",
    fluxDefinition:"维持亡者驱壳活动的负面能量，与生前记忆形成互斥。\n[平衡] 气息阴冷，行动安静隐密，展现出无机质的冰冷理智，保留基础认知但情感淡漠。\n[正极] 表现为‘腐败暴走’：生理上死气不受控地四溢，导致周遭环境枯萎、物质腐化，肉体呈现骇人的非人扭曲；心理上彻底丧失理智与人性，被纯粹的破坏欲、饥饿或生前执念的阴暗面支配，如同狂暴的野兽。\n[负极] 表现为‘回光残影’：生理上失去驱动力，肢体僵硬迟缓、甚至面临形体崩解消散的危机；心理上却因死气退散而迎来‘人性觉醒’，清晰忆起生前的情感与记忆，表现出极度的哀伤、温柔或懊悔，语气变得极具人情味。"
  }),
  "血族": Object.freeze({
    fluxPace: 1.8,
    fluxName: "血欲",
    fluxDefinition: "驱动吸血种族生理机能的血液渴求度，与理智防线呈反比。\n[平衡] 举止优雅从容，具备完美的掠食者隐蔽性，能冷静克制本能，展现出高智商与绝对的自控力。\n[正极] 表现为‘渴血戒断’：生理上肉体呈现病态的干瘪虚弱、畏光加剧、犬齿不受控地暴突、对血液气味极度敏感；心理上备受饥饿折磨，理智濒临崩溃，会展现出焦躁、卑微乞求或不择手段的疯狂索求姿态。\n[负极] 表现为‘醉血迷离’：生理上面色异常红润、体温微升、感官迟钝，步态与动作如同微醺般慵懒松懈；心理上处于极度满足的‘嗑嗨’状态，情绪异常高昂或多话，彻底丧失防御心与优雅包袱，容易做出轻浮、傲慢或过度亲昵的越界行为。"
  }),
  "星际": Object.freeze({
    fluxPace: 1,
    fluxName: "连结力",
    fluxDefinition: "维持星际物种（如蜂群思维、高维精神体）与母体网路或同族间的心灵共鸣度。\n[平衡] 具备独立思考能力但情绪稳定，能流畅地与周遭环境或同伴进行无声的意识交流，展现出高度的共情与超然的理性。\n[正极] 表现为‘群体覆写’：生理上瞳孔失焦或发出异光，说话时不自觉使用‘我们’而非‘我’，动作展现出诡异的绝对精准与同步率；心理上‘自我’边界消融，被庞大的群体意识强制接管，失去个人情感与道德观，会为了‘集体利益’做出绝对冷酷的决策，甚至试图强行同化他人。\n[负极] 表现为‘虚空孤绝’：生理上出现强烈的幻痛与感官剥夺感，肢体不自觉地颤抖、蜷缩，极度渴望物理层面的接触与拥抱；心理上陷入深渊般的绝对孤独与恐慌（类似重度社交剥夺），会像溺水者般疯狂黏着身边任何具备意识的个体，将其视为‘代偿网路’，展现出极度脆弱与依赖的幼态行为。"
  }),
  "机械": Object.freeze({
    fluxPace: 1.6,
    fluxName: "负载",
    fluxDefinition: "驱动机械体运作的核心能源输出与算力占用率。\n[平衡] 系统运行流畅，散热稳定。动作精准无多余消耗，语音模组与情感模拟器（人格）正常运作，展现出高度理智与最佳化的执行效率。\n[正极/负载超频] 表现为‘超载暴走’：生理上核心温度飙升，机体各处喷射蒸气、火花或发出红色警报光，无顾忌地发挥撕裂自身零件的恐怖破坏力；心理上‘安全限制器’解除，算力全部集中于单一目标（如‘排除敌人’），强制关闭情感与痛觉模组，语音变得充满杂音、卡顿、疯狂重复战术指令，呈现出冷酷且毁灭性的纯粹机器特质。\n[负极/负载过低] 表现为‘节能休眠’：生理上动力流失，关节伺服马达变得迟缓沉重，光学感测器（眼睛）闪烁变暗，各种武装与外挂机能强制下线；心理上为了节省算力，会主动剥离‘拟似人格’与‘幽默感’，说话变得毫无起伏的电子合成音，甚至出现断片与逻辑运算超时的现象，带着一种即将被关机（死亡）的平静与机械式的不安。"
  }),
  "器灵": Object.freeze({
    fluxPace: 0.3,
    fluxName: "共鸣",
    fluxDefinition: "器物生智后与持有者（宿主）之间的灵魂/意识同步率。\n[平衡] 人器合一。器灵能维持稳定的灵体显现，与持有者心意相通，战斗时如臂使指，能像默契极佳的搭档般流畅对话与协同作战。\n[正极] 表现为‘反噬/夺舍’：生理上器物本体爆发出刺眼光芒或凶气，甚至强行操控持有者的肢体（如眼睛变色、动作生硬却爆发力极强）；心理上器灵的意识（原初的杀戮欲、傲慢或执念）完全压过持有者，喧宾夺主，将持有者视为单纯的‘供能电池’或‘剑鞘’，语气变得狂妄、极具支配欲。\n[负极] 表现为‘灵寂/蒙尘’：生理上器物本体变得黯淡无光、沉重、甚至出现锈迹或裂痕，器灵的投影变得半透明、闪烁不定直至无法维持身形；心理上器灵失去感知外界与沟通的能力，陷入深沉的沉睡或被抛弃的无力感中，退化为一把‘凡铁’，只剩下微弱的本能悲鸣。"
  }),
  "变异": Object.freeze({
    fluxPace: 1.1,
    fluxName: "异能",
    fluxDefinition: "基因突变所产生的超自然能力输出频率。\n[平衡] 异能如同呼吸与肌肉般自然运作，能完美控制力道，将能力无缝融入日常生理活动与战斗中，身心协调无负担。\n[正极] 表现为‘基因失控’：生理上异能特征以极具侵略性的方式外显（如体表长出结晶、自燃、周遭重力异常），肉体承受着被自身力量撕裂的痛苦；心理上被能力的‘属性本能’反向支配（例如火系变得狂躁暴戾、精神系变得神经质且多疑），理智断线，充满无差别的破坏欲，无法停止力量的宣泄。\n[负极] 表现为‘感官失能’：生理上如同突然失去了一条重要的肢体（幻肢痛），出现严重的平衡感丧失、动作笨拙、神经抽搐与极度虚弱；心理上陷入强烈的困惑、自我怀疑与恐慌，因为原本依赖的‘第六感（异能）’被剥夺，对世界感到极度陌生与毫无安全感，表现出防御性极强的暴躁或严重的退缩。"
  }),
  "序列": Object.freeze({
    fluxPace: 1.2,
    fluxName: "序列活性",
    fluxDefinition: "原有性别与种族之外的第二生理或精神序列活跃度；子项可写作序列-ABO、序列-哨兵、序列-向导、序列-Dom或序列-Sub。\n[平衡] 序列特征稳定，个体能控制本能并维持健康界线；ABO的信息素、哨兵／向导的感官与精神连结、Dom／Sub的支配服从需求皆能正常调节。\n[正极] 表现为‘序列过载’：本能与感官压倒理性；ABO进入发情或易感，哨兵感官暴走、向导精神海泛滥，Dom／Sub则出现无法克制的命令或服从冲动。\n[负极] 表现为‘序列失衡’：配对、疏导或回馈长期缺失；可表现为信息素紊乱、精神屏障崩解、感官封闭、Drop／Subdrop，以及强烈的被排斥感与自我认同动摇。"
  }),
  "兽化": Object.freeze({
    fluxPace: 1.5,
    fluxName: "兽性",
    fluxDefinition: "动物性身体特征、感官与本能的显化程度；轻度可仅有兽耳、尾巴、发情周期与动物习性，重度可进入半兽或完整兽形。\n[平衡] 兽征与人性自然协调，感官、本能和社会行为皆可自主控制。\n[正极] 表现为‘野性显化’：兽耳、尾巴、爪牙或体毛更鲜明，发情、护群、领地、追猎等本能增强；重度者会进入半兽或纯兽形态。\n[负极] 表现为‘本能失调’：兽征萎靡、感官错乱、尾耳失去控制；个体既无法顺从动物本能，也难以适应纯人类行为，产生强烈的身分残缺与不安。"
  }),
  "咒缚": Object.freeze({
    fluxPace: 0.55,
    fluxName: "咒蚀",
    fluxDefinition: "先祖与契约主立下、随血脉代代相传的咒缚之力；后代一出生即在约中，契约主始终随侍在侧，无论本人意愿。子项可写作咒缚-深渊、咒缚-妖精等，标明契约主。后代由契约哺育，乳意不单独追踪。契约主也可能趁人立约、转化成咒缚之际种下沉睡的胚体，等她转化完成才着床。\n[平衡] 咒印沉睡、契约静默；代价按约支付，借来的力量运用自如，与契约主的低语维持着彼此心知肚明的距离。\n[正极] 表现为‘咒印反噬’：生理上咒纹自体表蔓延、灼热发光，瞳色或声线染上契约主的特征；心理上契约主的意志渗入，言行带着不属于自己的古老口吻，为履约不择手段，视违约者与阻碍者为必须清偿的债。\n[负极] 表现为‘欠契追讨’：生理上体力衰败、伤口难愈、厄运缠身，咒纹转为溃烂的黑痕，连血亲也开始出现同样的征兆；心理上被‘全族都被拖下水’的愧疚与恐惧折磨，焦躁地寻找还债或毁约的方法，对契约主的低语既抗拒又依赖。"
  })
});

/**
 * 精方的精力周期（1.2.4）：精子品质随一轮约 64±7 天（照档案品质，1.5.1）× 经期倍率起伏。衍生类型决定形状与幅度：
 * - sireCycleAnchor（1.8.1）：'default' 照各自的周期或历法定的日子；'birthday' 以个人生日为中心，每个当地年一轮，
 *   没有历法或没填年龄就品质恒定
 * - sireCycleAmplitude：波峰品质 ×(1＋幅度)；0 为没有周期、品质恒定。负值是那几天变弱（最低 ×0.2），要有峰期天数才有效
 * - sireCyclePeakDays：0 为平滑起伏；填几天就是平时持平、每轮只有那几天冲高（易感期、发情期）
 * - sireCyclePrompt：冲到高峰时给模型的短叙述，使用者可改写成自己的设定
 * 没有衍生类型的精方用 DEFAULT_SIRE_CYCLE_PROFILE。
 */
export const DEFAULT_SIRE_CYCLE_PROFILE = Object.freeze({ sireCycleAmplitude: 0.1, sireCyclePeakDays: 0, sireCyclePrompt: '' });
export const SIRE_CYCLE_ANCHORS = Object.freeze(['default', 'birthday']);
export const SIRE_CYCLE_AMPLITUDE_MIN = -0.8;
export const SIRE_CYCLE_AMPLITUDE_MAX = 3;
const birthdaySireCycle = (sireCycleAmplitude, sireCyclePrompt) => Object.freeze({ sireCycleAnchor: 'birthday', sireCycleAmplitude, sireCyclePeakDays: 3, sireCyclePrompt });
const STEADY_SIRE_CYCLE = Object.freeze({ sireCycleAmplitude: 0, sireCyclePeakDays: 0, sireCyclePrompt: '' });
export const DERIVED_TYPE_SIRE_CYCLE_PROFILES = Object.freeze({
  "修炼": DEFAULT_SIRE_CYCLE_PROFILE,
  "魔导": DEFAULT_SIRE_CYCLE_PROFILE,
  "妖怪": DEFAULT_SIRE_CYCLE_PROFILE,
  // 没有生理节律：平时品质恒定，只有个人生日前后不同（1.8.1）
  "神祇": birthdaySireCycle(0.5, "正值诞辰祭日：香火与祈愿汇聚，神威鼎盛、神性外溢，精力充沛，精液浓稠量多"),
  "不死": birthdaySireCycle(-0.4, "正值生前的生辰：死气退散、回光转弱，生前的记忆与余温涌上来，精力低落，精液稀薄量少"),
  "血族": DEFAULT_SIRE_CYCLE_PROFILE,
  "星际": DEFAULT_SIRE_CYCLE_PROFILE,
  "机械": STEADY_SIRE_CYCLE,
  "器灵": birthdaySireCycle(0.4, "正值铸成之日：灵体与本体器物共鸣最盛，灵力充盈，精力旺盛，精液浓稠量多"),
  "变异": DEFAULT_SIRE_CYCLE_PROFILE,
  // ABO 的易感期；哨兵／向导、Dom／Sub 的卡把幅度覆写成 0 即可
  "序列": Object.freeze({
    sireCycleAmplitude: 1,
    sireCyclePeakDays: 3,
    sireCyclePrompt: "正值易感期：信息素浓烈失控，占有与标记冲动强烈，对伴侣格外黏缠，精液浓稠量多",
  }),
  "兽化": Object.freeze({
    sireCycleAmplitude: 0.5,
    sireCyclePeakDays: 5,
    sireCyclePrompt: "正值发情期：兽性占上风，嗅觉敏锐、交配冲动亢进而难以克制，精液浓稠量多",
  }),
  "咒缚": birthdaySireCycle(0.6, "正值立约周年的诞辰：咒印发烫、咒力涌动，契约主的低语格外清晰，欲念亢进，精液浓稠量多"),
});

export const DERIVED_TYPE_METABOLISM_EXEMPTIONS = Object.freeze({
  // 以血为食，没有消化残渣
  "血族": Object.freeze(["hunger", "excretion"]),
  // 死躯不眠、不泌乳；尸身照样有气味
  "不死": Object.freeze(["sleep", "milk"]),
  // 辟谷、闭关清修
  "修炼": Object.freeze(["hunger", "companionship"]),
  // 冥想代替睡眠，清洁术处理体味
  "魔导": Object.freeze(["sleep", "odor"]),
  // 不食人间烟火、没有人气；怕被遗忘，仍要人陪
  "妖怪": Object.freeze(["hunger", "odor"]),
  // 神体无垢、不眠；照样享用供品
  "神祇": Object.freeze(["excretion", "sleep"]),
  // 不进食、不泌乳；排泄与体味对应冷却液与机油
  "机械": Object.freeze(["hunger", "milk"]),
  // 器物不食不眠
  "器灵": Object.freeze(["hunger", "sleep"]),
  // 蜂群意识轮替休眠，母体网路即陪伴
  "星际": Object.freeze(["sleep", "companionship"]),
  // 辐射般改写的体质：腺体失能，不泌乳、不生体味
  "变异": Object.freeze(["milk", "odor"]),
  // 信息素与配对连结比体味和陪伴更全面，由序列本身调节
  "序列": Object.freeze(["odor", "companionship"]),
  // 理毛自洁，排泄当作领地标记；乳意保留
  "兽化": Object.freeze(["excretion", "odor"]),
  // 契约主随侍在侧，后代由契约哺育
  "咒缚": Object.freeze(["milk", "companionship"]),
});

let customRacePhysiologyProfiles = {};
let customDerivedTypeProfiles = {};

function sanitizeDisplayNameValue(value) {
  const text = String(value || '').trim();
  if (!text) return '';
  if ([...text].length > CUSTOM_RACE_NAME_MAX_LENGTH) return '';
  if (/[-xX×\[\]%\/\s]/.test(text)) return '';
  return text;
}

export function sanitizeDerivedTypeProfilePatch(profile) {
  if (!profile || typeof profile !== 'object' || Array.isArray(profile)) return null;
  const result = {};
  if (Object.prototype.hasOwnProperty.call(profile, RACE_DISPLAY_NAME_FIELD)) {
    const displayName = sanitizeDisplayNameValue(profile[RACE_DISPLAY_NAME_FIELD]);
    if (displayName) result[RACE_DISPLAY_NAME_FIELD] = displayName;
  }
  for (const field of ['introductionLine', 'fluxDefinition']) {
    if (!Object.prototype.hasOwnProperty.call(profile, field)) continue;
    const value = String(profile[field] || '').trim();
    if (value) result[field] = value;
  }
  if (Object.prototype.hasOwnProperty.call(profile, 'inheritanceSpeed')) {
    const value = Number(profile.inheritanceSpeed);
    if (Number.isFinite(value)) result.inheritanceSpeed = Math.max(0, value);
  }
  if (Object.prototype.hasOwnProperty.call(profile, 'fluxPace')) {
    const value = Number(profile.fluxPace);
    if (Number.isFinite(value) && value > 0) result.fluxPace = Math.max(FLUX_PACE_MIN, Math.min(FLUX_PACE_MAX, value));
  }
  if (SIRE_CYCLE_ANCHORS.includes(profile.sireCycleAnchor)) result.sireCycleAnchor = profile.sireCycleAnchor;
  // 精力周期：幅度 −0.8–3（负值是变弱）、峰期 0–60 天；短叙述可以存空字串（把内建的叙述拿掉）
  if (Object.prototype.hasOwnProperty.call(profile, 'sireCycleAmplitude')) {
    const value = Number(profile.sireCycleAmplitude);
    if (Number.isFinite(value)) result.sireCycleAmplitude = Math.max(SIRE_CYCLE_AMPLITUDE_MIN, Math.min(SIRE_CYCLE_AMPLITUDE_MAX, value));
  }
  if (Object.prototype.hasOwnProperty.call(profile, 'sireCyclePeakDays')) {
    const value = Number(profile.sireCyclePeakDays);
    if (Number.isFinite(value)) result.sireCyclePeakDays = Math.max(0, Math.min(60, value));
  }
  if (Object.prototype.hasOwnProperty.call(profile, 'sireCyclePrompt') && typeof profile.sireCyclePrompt === 'string') {
    result.sireCyclePrompt = profile.sireCyclePrompt.trim().slice(0, 300);
  }
  return Object.keys(result).length > 0 ? result : null;
}

export function setDerivedTypeOverrides(overrides = {}) {
  const next = {};
  const displayLookup = new Map();
  if (overrides && typeof overrides === 'object' && !Array.isArray(overrides)) {
    for (const [derivedType, profile] of Object.entries(overrides)) {
      const key = DERIVED_TYPE_LOOKUP.get(toSimplifiedName(String(derivedType || '').trim())) || String(derivedType || '').trim();
      const patch = sanitizeDerivedTypeProfilePatch(profile);
      if (key && patch) {
        const displayName = patch[RACE_DISPLAY_NAME_FIELD];
        if (displayName) {
          const simplified = toSimplifiedName(displayName);
          const collides = (DERIVED_TYPE_LOOKUP.has(simplified) && DERIVED_TYPE_LOOKUP.get(simplified) !== key)
            || RACE_NAME_LOOKUP.has(simplified)
            || customRaceNameLookup.has(simplified)
            || displayLookup.has(simplified);
          if (collides) {
            const { [RACE_DISPLAY_NAME_FIELD]: _drop, ...rest } = patch;
            if (Object.keys(rest).length > 0) next[key] = Object.freeze(rest);
            continue;
          }
          if (simplified !== toSimplifiedName(key)) displayLookup.set(simplified, key);
        }
        next[key] = Object.freeze(patch);
      }
    }
  }
  customDerivedTypeProfiles = Object.freeze(next);
  derivedDisplayNameLookup = displayLookup;
}

export function getDerivedTypeOverride(derivedType) {
  const baseName = getBaseDerivedTypeName(derivedType);
  const profile = customDerivedTypeProfiles[baseName];
  return profile ? {
    ...profile,
  } : null;
}

export function getDerivedTypeIntroductionLine(derivedType) {
  const baseName = getBaseDerivedTypeName(derivedType);
  // 使用者覆写优先，内建为 fallback（与 getRaceIntroductionLine 同规则）
  const customLine = customDerivedTypeProfiles[baseName]?.introductionLine;
  if (customLine !== undefined) return String(customLine || '').trim();
  return String(DERIVED_TYPE_INTRODUCTION_LINES[baseName] || '').trim();
}

export function sanitizeRacePhysiologyProfilePatch(profile) {
  if (!profile || typeof profile !== 'object' || Array.isArray(profile)) return null;
  const result = {};
  // 自订物种：条目带 custom 与借用的族谱图示（内置物种名）
  if (profile[CUSTOM_RACE_FIELD] === true) result[CUSTOM_RACE_FIELD] = true;
  if (typeof profile[CUSTOM_RACE_ICON_FIELD] === 'string' && profile[CUSTOM_RACE_ICON_FIELD].trim()) {
    result[CUSTOM_RACE_ICON_FIELD] = profile[CUSTOM_RACE_ICON_FIELD].trim();
  }
  if (Object.prototype.hasOwnProperty.call(profile, RACE_DISPLAY_NAME_FIELD)) {
    const displayName = sanitizeDisplayNameValue(profile[RACE_DISPLAY_NAME_FIELD]);
    if (displayName) result[RACE_DISPLAY_NAME_FIELD] = displayName;
  }
  if (Object.prototype.hasOwnProperty.call(profile, RACE_INTRODUCTION_FIELD)) {
    const introductionLine = String(profile[RACE_INTRODUCTION_FIELD] || '').trim();
    if (introductionLine) result[RACE_INTRODUCTION_FIELD] = introductionLine;
  }
  if (Object.prototype.hasOwnProperty.call(profile, RACE_INHERITANCE_FIELD)) {
    const inheritanceMode = String(profile[RACE_INHERITANCE_FIELD] || '').trim();
    if (Object.values(RACE_INHERITANCE_MODES).includes(inheritanceMode)) {
      result[RACE_INHERITANCE_FIELD] = inheritanceMode;
    }
  }
  if (Object.prototype.hasOwnProperty.call(profile, RACE_EMBRYO_TYPE_FIELD)) {
    const embryoType = String(profile[RACE_EMBRYO_TYPE_FIELD] || '').trim();
    if (EMBRYO_TYPES.includes(embryoType)) result[RACE_EMBRYO_TYPE_FIELD] = embryoType;
  }
  if (Object.prototype.hasOwnProperty.call(profile, RACE_GROWTH_SHAPE_FIELD)) {
    const shape = normalizeFetalGrowthShape(profile[RACE_GROWTH_SHAPE_FIELD]);
    if (shape) result[RACE_GROWTH_SHAPE_FIELD] = shape;
  }
  for (const field of RACE_PHYSIOLOGY_FIELDS) {
    if (!Object.prototype.hasOwnProperty.call(profile, field)) continue;
    if ((field === 'genderRatio' || field === 'fetalBulkRatio') && profile[field] === null) {
      result[field] = null;
      continue;
    }
    const value = Number(profile[field]);
    if (!Number.isFinite(value)) continue;
    if (field === 'genderRatio') result[field] = Math.max(-1, Math.min(100, Math.round(value)));
    else if (field === 'orgasmOvulationAmount') result[field] = Math.max(0, Math.round(value));
    else if (field === 'companionEggsMean') result[field] = Math.max(0, Math.min(9999, Math.round(value)));
    else if (field === 'fetalBulkRatio') result[field] = Math.max(FETAL_BULK_RATIO_MIN, Math.min(FETAL_BULK_RATIO_MAX, value));
    else if (field === 'identicalProbability') result[field] = Math.max(0, Math.min(100, value));
    else if (field === 'recoveryCoefficient') result[field] = Math.max(0.01, Math.min(100, value));
    else if (field === 'dormancyDays') result[field] = Math.max(0, Math.min(DORMANCY_DAYS_MAX, value));
    else if (field === 'spermStorageDays') result[field] = Math.max(0, Math.min(SPERM_STORAGE_DAYS_MAX, value));
    else if (field === 'seasonCycles') result[field] = Math.max(1, Math.min(SEASON_CYCLES_MAX, Math.round(value)));
    else result[field] = Math.max(0, value);
  }
  if (Object.prototype.hasOwnProperty.call(profile, 'bodySize')) {
    const value = profile.bodySize;
    if (value === null || value === BODY_SIZE_INDIVIDUAL) result.bodySize = value;
    else {
      const level = sanitizeBodySizeLevel(value);
      if (level !== null) result.bodySize = level;
    }
  }
  if (Object.prototype.hasOwnProperty.call(profile, 'bodySizeSd')) {
    const value = profile.bodySizeSd === null ? null : Number(profile.bodySizeSd);
    if (value === null) result.bodySizeSd = null;
    else if (Number.isFinite(value)) result.bodySizeSd = roundTo(Math.max(0, Math.min(BODY_SIZE_SD_MAX, value)), 2);
  }
  if (Object.prototype.hasOwnProperty.call(profile, 'bodyPlan') && RACE_BODY_PLANS.includes(profile.bodyPlan)) {
    result.bodyPlan = profile.bodyPlan;
  }
  if (Object.prototype.hasOwnProperty.call(profile, RACE_METABOLISM_FIELD)) {
    const type = normalizeMetabolismType(profile[RACE_METABOLISM_FIELD]);
    if (type) result[RACE_METABOLISM_FIELD] = type;
  }
  if (RACE_DIAPAUSE_MODES.includes(profile[RACE_DIAPAUSE_FIELD])) result[RACE_DIAPAUSE_FIELD] = profile[RACE_DIAPAUSE_FIELD];
  if (typeof profile[RACE_AQUATIC_FIELD] === 'boolean') result[RACE_AQUATIC_FIELD] = profile[RACE_AQUATIC_FIELD];
  if (typeof profile[RACE_SOLITARY_FIELD] === 'boolean') result[RACE_SOLITARY_FIELD] = profile[RACE_SOLITARY_FIELD];
  if (Object.prototype.hasOwnProperty.call(profile, 'altFormBodySize')) {
    if (profile.altFormBodySize === null) result.altFormBodySize = null;
    else {
      const level = sanitizeBodySizeLevel(profile.altFormBodySize);
      if (level !== null) result.altFormBodySize = level;
    }
  }
  return Object.keys(result).length > 0 ? result : null;
}

function roundTo(value, digits) {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

/** 种族层级的体型取整数级；空字串与非数值视为无效，不当成 0 */
function sanitizeBodySizeLevel(value) {
  if (value === '' || value === undefined || typeof value === 'boolean') return null;
  const num = Number(value);
  if (!Number.isFinite(num)) return null;
  return Math.max(BODY_SIZE_MIN, Math.min(BODY_SIZE_MAX, Math.round(num)));
}

export function setRacePhysiologyOverrides(overrides = {}) {
  const next = {};
  const customNames = [];
  const nameLookup = new Map();
  const displayLookup = new Map();
  const iconAliases = {};
  if (overrides && typeof overrides === 'object' && !Array.isArray(overrides)) {
    for (const [race, profile] of Object.entries(overrides)) {
      const isCustom = profile?.[CUSTOM_RACE_FIELD] === true;
      // 自订物种用原名当键；内置物种的覆写收敛到基名
      const key = isCustom ? normalizeCustomRaceName(race) : getBaseRaceName(race);
      const patch = sanitizeRacePhysiologyProfilePatch(profile);
      if (!key || !patch) continue;
      if (isCustom) {
        if (validateCustomRaceName(key, { allowExisting: true })) continue;
        // 自订物种没有内置值可退：缺的栏位以人类补齐
        const { [RACE_DISPLAY_NAME_FIELD]: _dropDisplay, ...customPatch } = patch;
        next[key] = Object.freeze({ ...HUMAN_TEMPLATE_PROFILE, ...customPatch, [CUSTOM_RACE_FIELD]: true });
        customNames.push(key);
        nameLookup.set(toSimplifiedName(key), key);
        const icon = customPatch[CUSTOM_RACE_ICON_FIELD];
        if (icon && RACE_DEFINITIONS[icon]) iconAliases[key] = icon;
      } else if (RACE_DEFINITIONS[key]) {
        next[key] = Object.freeze(patch);
      }
    }
    // 二次扫描内置物种的 displayName：确保不与其他内置、旧名、衍生、自订或其他覆盖名撞名
    for (const [key, patch] of Object.entries(next)) {
      if (patch[CUSTOM_RACE_FIELD] === true || !patch[RACE_DISPLAY_NAME_FIELD]) continue;
      const displayName = patch[RACE_DISPLAY_NAME_FIELD];
      const simplified = toSimplifiedName(displayName);
      const collides = (RACE_NAME_LOOKUP.has(simplified) && RACE_NAME_LOOKUP.get(simplified) !== key)
        || DERIVED_TYPE_LOOKUP.has(simplified)
        || derivedDisplayNameLookup.has(simplified)
        || nameLookup.has(simplified)
        || displayLookup.has(simplified);
      if (collides) {
        const { [RACE_DISPLAY_NAME_FIELD]: _drop, ...rest } = patch;
        if (Object.keys(rest).length > 0) next[key] = Object.freeze(rest);
        else delete next[key];
      } else if (simplified !== toSimplifiedName(key)) {
        displayLookup.set(simplified, key);
      }
    }
  }
  customRacePhysiologyProfiles = Object.freeze(next);
  customRaceNames = Object.freeze(customNames);
  customRaceNameLookup = nameLookup;
  raceDisplayNameLookup = displayLookup;
  setRaceIconAliases(iconAliases);
}

/** 自订物种的栏位：标记与借用的族谱图示 */
export const CUSTOM_RACE_FIELD = 'custom';
export const CUSTOM_RACE_ICON_FIELD = 'iconRace';
export const CUSTOM_RACE_NAME_MAX_LENGTH = 12;
let customRaceNames = Object.freeze([]);

function normalizeCustomRaceName(name) {
  return String(name || '').trim();
}

/** 目前生效的自订物种（全域与当前角色卡合并后），依建立先后 */
export function getCustomRaceNames() {
  return [...customRaceNames];
}

export function isCustomRace(race) {
  const key = getBaseRaceName(race);
  return customRaceNames.includes(key);
}

/** 内置 151 族加上目前生效的自订物种 */
export function getAllRaces() {
  return [...ALL_BUILTIN_RACES, ...customRaceNames];
}

/**
 * 自订物种名的检查；回传错误讯息，合法时回传空字串。
 * 不能与内置物种、旧名、衍生类型同名（含繁简），不能含子项与混血分隔符。
 * allowExisting：编辑既有自订物种时不算与自己冲突
 */
export function validateCustomRaceName(name, { allowExisting = false } = {}) {
  const value = normalizeCustomRaceName(name);
  if (!value) return '请输入物种名称';
  if ([...value].length > CUSTOM_RACE_NAME_MAX_LENGTH) return `名称最多 ${CUSTOM_RACE_NAME_MAX_LENGTH} 字`;
  if (/[-xX×\[\]%\/\s]/.test(value)) return '名称不能含 -、x、×、[]、%、/ 或空白（这些用来写子项、混血与衍生）';
  const simplified = toSimplifiedName(value);
  if (RACE_NAME_LOOKUP.has(simplified)) return `与内置物种「${RACE_NAME_LOOKUP.get(simplified)}」同名`;
  if (DERIVED_TYPE_RACES.some((type) => toSimplifiedName(type) === simplified)) return '与衍生类型同名';
  if (!allowExisting && customRaceNameLookup.has(simplified)) return `已有自订物种「${customRaceNameLookup.get(simplified)}」`;
  if (raceDisplayNameLookup.has(simplified)) return `与「${raceDisplayNameLookup.get(simplified)}」的族名覆盖同名`;
  return '';
}

/** 百科族名覆盖（显示名）检查；留空合法（表示清除覆盖），冲突时回传错误讯息 */
export function validateRaceDisplayName(name, race) {
  const value = normalizeCustomRaceName(name);
  if (!value) return '';
  if ([...value].length > CUSTOM_RACE_NAME_MAX_LENGTH) return `名称最多 ${CUSTOM_RACE_NAME_MAX_LENGTH} 字`;
  if (/[-xX×\[\]%\/\s]/.test(value)) return '名称不能含 -、x、×、[]、%、/ 或空白（这些用来写子项、混血与衍生）';
  const key = getBaseRaceName(race);
  const simplified = toSimplifiedName(value);
  if (RACE_NAME_LOOKUP.has(simplified) && RACE_NAME_LOOKUP.get(simplified) !== key) return `与内置物种「${RACE_NAME_LOOKUP.get(simplified)}」同名`;
  if (DERIVED_TYPE_LOOKUP.has(simplified) || derivedDisplayNameLookup.has(simplified)) return '与衍生类型同名';
  if (customRaceNameLookup.has(simplified)) return `与自订物种「${customRaceNameLookup.get(simplified)}」同名`;
  if (raceDisplayNameLookup.has(simplified) && raceDisplayNameLookup.get(simplified) !== key) return `与「${raceDisplayNameLookup.get(simplified)}」的族名覆盖冲突`;
  return '';
}

/** 衍生类型显示名覆盖检查；留空合法（表示清除覆盖），冲突时回传错误讯息 */
export function validateDerivedTypeDisplayName(name, derivedType) {
  const value = normalizeCustomRaceName(name);
  if (!value) return '';
  if ([...value].length > CUSTOM_RACE_NAME_MAX_LENGTH) return `名称最多 ${CUSTOM_RACE_NAME_MAX_LENGTH} 字`;
  if (/[-xX×\[\]%\/\s]/.test(value)) return '名称不能含 -、x、×、[]、%、/ 或空白';
  const key = getBaseDerivedTypeName(derivedType);
  const simplified = toSimplifiedName(value);
  if (DERIVED_TYPE_LOOKUP.has(simplified) && DERIVED_TYPE_LOOKUP.get(simplified) !== key) return `与衍生类型「${DERIVED_TYPE_LOOKUP.get(simplified)}」同名`;
  if (RACE_NAME_LOOKUP.has(simplified) || customRaceNameLookup.has(simplified) || raceDisplayNameLookup.has(simplified)) return '与物种名冲突';
  if (derivedDisplayNameLookup.has(simplified) && derivedDisplayNameLookup.get(simplified) !== key) return `与「${derivedDisplayNameLookup.get(simplified)}」的显示名覆盖冲突`;
  return '';
}

/** 单一物种成分（可带 -装饰子项）的显示名：有百科族名覆盖就用覆盖名，保留 -子项；不改存档键 */
export function getRaceDisplayName(component) {
  const value = String(component || '').trim();
  if (!value) return '';
  const separatorIndex = value.indexOf('-');
  const rawBase = separatorIndex >= 0 ? value.slice(0, separatorIndex).trim() : value;
  const subtype = separatorIndex >= 0 ? value.slice(separatorIndex) : '';
  const canonicalBase = canonicalizeRaceName(rawBase);
  const display = customRacePhysiologyProfiles[canonicalBase]?.[RACE_DISPLAY_NAME_FIELD];
  return (display || canonicalBase || rawBase) + subtype;
}

/** 衍生类型（可带 -子项）的显示名：有覆盖就用覆盖名，保留 -子项 */
export function getDerivedTypeDisplayName(derivedType) {
  const value = String(derivedType || '').trim();
  if (!value) return '';
  const separatorIndex = value.indexOf('-');
  const rawBase = separatorIndex >= 0 ? value.slice(0, separatorIndex).trim() : value;
  const subtype = separatorIndex >= 0 ? value.slice(separatorIndex) : '';
  const canonicalBase = getBaseDerivedTypeName(rawBase);
  const display = customDerivedTypeProfiles[canonicalBase]?.[RACE_DISPLAY_NAME_FIELD];
  return (display || canonicalBase || rawBase) + subtype;
}

/** 整串种族描述的显示版：保留 [衍生]、x 分隔与比例，把基种族与衍生换成百科显示名覆盖 */
export function formatRaceDescriptorDisplay(rawRace) {
  const value = String(rawRace || '').trim();
  if (!value) return value;
  const derivedMatch = value.match(/^\[([^\]]+)\](.*)$/);
  const prefix = derivedMatch ? `[${getDerivedTypeDisplayName(derivedMatch[1])}]` : '';
  const body = derivedMatch ? derivedMatch[2] : value;
  const formattedBody = body.split(/([xX×])/).map((part, index) => {
    if (index % 2 === 1) return part;
    const match = part.match(/^(\s*(?:\d+(?:\.\d+)?\s*\/\s*\d+(?:\.\d+)?|\d+(?:\.\d+)?\s*%)?\s*)(.*?)(\s*(?:\d+(?:\.\d+)?\s*%)?\s*)$/);
    if (!match || !match[2]) return part;
    return match[1] + getRaceDisplayName(match[2]) + match[3];
  }).join('');
  return prefix + formattedBody;
}

/** 自订物种借用的族谱图示（内置物种名）；没有就回 null */
export function getCustomRaceIconRace(race) {
  const key = getBaseRaceName(race);
  const icon = customRacePhysiologyProfiles[key]?.[CUSTOM_RACE_ICON_FIELD];
  return customRaceNames.includes(key) && icon && RACE_DEFINITIONS[icon] ? icon : null;
}

/**
 * 以既有物种为范本建立自订物种的完整定义（含短敘述与借用图示）；
 * 范本可以是内置或另一个自订物种，生效中的百科覆写也一起带过来
 */
export function buildCustomRaceFromTemplate(templateRace = '人类') {
  const template = getRacePhysiologyProfile(templateRace) || getRacePhysiologyProfile('人类');
  const { [CUSTOM_RACE_FIELD]: _custom, [CUSTOM_RACE_ICON_FIELD]: templateIcon, ...fields } = template;
  const icon = RACE_DEFINITIONS[getBaseRaceName(templateRace)] ? getBaseRaceName(templateRace) : (templateIcon || '人类');
  return { ...fields, [RACE_INTRODUCTION_FIELD]: '', [CUSTOM_RACE_FIELD]: true, [CUSTOM_RACE_ICON_FIELD]: icon };
}

export function getRacePhysiologyOverride(race) {
  const key = getBaseRaceName(race);
  const profile = customRacePhysiologyProfiles[key];
  return profile ? { ...profile } : null;
}

/**
 * 把覆写表的键位收敛成执行期真正用来查表的基名。
 *
 * 覆写生效时走的是基名（getBaseRaceName / getBaseDerivedTypeName），
 * 但覆写被写进设定档时用的是使用者当下选到的字串——带子项、带别名、带空白都算数。
 * 键与查法对不上时覆写照样生效，UI 的「恢复内置」却删不到那一笔，
 * 使用者只剩下手动翻 SillyTavern 设定档这条路。这里让「存」与「查」走同一个基名。
 */
function rekeyOverrideMap(overrides, toBaseName) {
  const source = overrides && typeof overrides === 'object' && !Array.isArray(overrides) ? overrides : {};
  const result = {};
  for (const [rawKey, profile] of Object.entries(source)) {
    const key = toBaseName(rawKey);
    if (!key || !profile || typeof profile !== 'object' || Array.isArray(profile)) continue;
    // 同一基名下的多笔旧键合并，后写入的栏位盖过先前的；宁可留下一笔可删的覆写，
    // 也不要在正规化时凭空丢掉使用者设定过的数值。
    result[key] = { ...(result[key] || {}), ...profile };
  }
  return result;
}

function removeOverrideEntry(overrides, name, toBaseName) {
  const source = overrides && typeof overrides === 'object' && !Array.isArray(overrides) ? overrides : {};
  const target = toBaseName(name);
  const result = {};
  for (const [rawKey, profile] of Object.entries(source)) {
    // 连同所有会正规化到同一基名的旧键一起删，否则删完重开又被旧键喂回来。
    if (target && toBaseName(rawKey) === target) continue;
    result[rawKey] = profile;
  }
  return result;
}

export function normalizeRaceOverrideMap(overrides) {
  return rekeyOverrideMap(overrides, getBaseRaceName);
}

export function normalizeDerivedOverrideMap(overrides) {
  return rekeyOverrideMap(overrides, getBaseDerivedTypeName);
}

export function removeRaceOverrideEntry(overrides, race) {
  return removeOverrideEntry(overrides, race, getBaseRaceName);
}

export function removeDerivedOverrideEntry(overrides, derivedType) {
  return removeOverrideEntry(overrides, derivedType, getBaseDerivedTypeName);
}

export function getBuiltinRacePhysiologyProfile(race) {
  const key = getBaseRaceName(race);
  const definition = Object.prototype.hasOwnProperty.call(RACE_DEFINITIONS, key) ? RACE_DEFINITIONS[key] : null;
  if (!definition) return null;
  // 短敘述走 getRaceIntroductionLine，不混进生理资料
  const { [RACE_INTRODUCTION_FIELD]: _introductionLine, ...profile } = definition;
  return {
    ...PHYSIOLOGY_FIELD_DEFAULTS,
    ...profile,
    spermStorageDays: profile.spermStorageDays ?? BUILTIN_SPERM_STORAGE_DAYS[key] ?? 0,
    [RACE_METABOLISM_FIELD]: BUILTIN_METABOLISM_TYPE[key] || "warm",
    [RACE_AQUATIC_FIELD]: BUILTIN_AQUATIC_RACES.has(key),
    [RACE_SOLITARY_FIELD]: BUILTIN_SOLITARY_RACES.has(key),
    [RACE_DIAPAUSE_FIELD]: BUILTIN_RACE_DIAPAUSE[key] || "none",
  };
}

/** 只看内置的短敘述，不含百科覆写；百科编辑器用来预填与比对差异 */
export function getBuiltinRaceIntroductionLine(race) {
  return String(RACE_DEFINITIONS[getBaseRaceName(race)]?.[RACE_INTRODUCTION_FIELD] || '').trim();
}

export function getRaceIntroductionLine(race) {
  const key = getBaseRaceName(race);
  if (!key) return '';
  const customLine = customRacePhysiologyProfiles[key]?.[RACE_INTRODUCTION_FIELD];
  if (customLine !== undefined) return String(customLine || '').trim();
  return String(RACE_DEFINITIONS[key]?.[RACE_INTRODUCTION_FIELD] || '').trim();
}

function getEffectiveRacePhysiologyProfileValue(race) {
  const key = getBaseRaceName(race);
  const builtin = getBuiltinRacePhysiologyProfile(key);
  if (!builtin) {
    // 自订物种：条目本身就是完整定义（短敘述另走 getRaceIntroductionLine）
    if (!customRaceNames.includes(key)) return null;
    const { [RACE_INTRODUCTION_FIELD]: _line, ...profile } = customRacePhysiologyProfiles[key];
    return profile;
  }
  const { [RACE_INTRODUCTION_FIELD]: _line, [RACE_DISPLAY_NAME_FIELD]: _display, ...override } = customRacePhysiologyProfiles[key] || {};
  return {
    ...builtin,
    ...override,
  };
}

export function getRacePhysiologyProfile(race) {
  const key = getBaseRaceName(race);
  const profile = getEffectiveRacePhysiologyProfileValue(key);
  return profile ? { ...profile } : null;
}

/**
 * 名录勾选的存档版本。v2 起人类与其他物种一样可勾选；v1（1.1.3 以前）的勾选里从来没有人类，
 * 因为当时人类恒被视为可用。读到 v1 时：有勾任何项目的视为奇幻设定，补回人类；
 * 全部清空的视为现代设定，维持不送人类。
 */
export const RACE_CATALOG_SELECTION_VERSION = 2;

export function normalizeRaceCatalogSelection(selection) {
  if (!selection || typeof selection !== 'object' || !Array.isArray(selection.races) || !Array.isArray(selection.derivedTypes)) return null;
  const races = [...new Set(selection.races.map((race) => canonicalizeRaceName(race)).filter(Boolean))];
  const derivedTypes = [...new Set(selection.derivedTypes.map((type) => canonicalizeDerivedTypeName(type)).filter(Boolean))];
  if (selection.version !== RACE_CATALOG_SELECTION_VERSION && (races.length > 0 || derivedTypes.length > 0) && !races.includes('人类')) {
    races.unshift('人类');
  }
  return { version: RACE_CATALOG_SELECTION_VERSION, races, derivedTypes };
}

/** 没有勾选设定时全部启用 */
export function isRaceInCatalogSelection(selection, race) {
  const normalized = normalizeRaceCatalogSelection(selection);
  return !normalized || normalized.races.includes(race);
}

/** 内置物种按「当前生效」的胚型分组（百科改过胚型的物种会移到新组） */
export function getRaceGroupsByEmbryoType() {
  const groups = new Map(EMBRYO_TYPES.map((type) => [type, []]));
  for (const race of getAllRaces()) {
    const type = getEffectiveRacePhysiologyProfileValue(race)?.[RACE_EMBRYO_TYPE_FIELD];
    groups.get(EMBRYO_TYPES.includes(type) ? type : '胎生').push(race);
  }
  return EMBRYO_TYPES.map((type) => ({ label: type, races: groups.get(type) }));
}

// 基础体能 1–7 级对应的产后恢复倍率
const POSTPARTUM_VITALITY_FACTORS = Object.freeze([1.5, 1.3, 1.15, 1.0, 0.9, 0.85, 0.75]);

function getPostpartumParityFactor(priorBirths) {
  const count = Math.max(0, Math.floor(Number(priorBirths) || 0));
  if (count === 0) return 1.0;
  return count <= 3 ? 0.9 : 1.1;
}

/**
 * 产后恢复天数 = 56 × 恢复系数 × 活力因子 × 经产因子 × 胎数因子（× 流产的孕程比例）。
 * 恢复系数只看母体物种；不看妊娠速度、分娩难度、承载耐受与胚型。
 * - priorBirths：这次之前的分娩次数（自然＋手术），不含流产
 * - fetusCount：这次娩出的胎数，不含伴生卵
 * - progressRatio：流产时的孕程比例（有效孕日／280）；足月分娩传 1
 * - atonyLevel：子宫乏力级数（反复延产留下），每级恢复期多 10%
 */
export function computePostpartumRecoveryDays({
  recoveryCoefficient = 1,
  vitalityLevel = 4,
  priorBirths = 0,
  fetusCount = 1,
  progressRatio = 1,
  atonyLevel = 0,
  largeFetusTier = 0,
} = {}) {
  const coefficient = Number.isFinite(Number(recoveryCoefficient)) && Number(recoveryCoefficient) > 0 ? Number(recoveryCoefficient) : 1;
  const level = Math.max(1, Math.min(7, Math.round(Number(vitalityLevel) || 4)));
  const count = Math.max(1, Math.floor(Number(fetusCount) || 1));
  const fetusFactor = Math.min(2, 1 + (0.15 * (count - 1)));
  const progress = Number.isFinite(Number(progressRatio)) ? Math.max(0.25, Math.min(1, Number(progressRatio))) : 1;
  const atony = 1 + 0.1 * Math.max(0, Math.floor(Number(atonyLevel) || 0));
  // 生过巨大胎（1）、超巨胎（2）：恢复 +10%／+20%
  const large = 1 + 0.1 * Math.max(0, Math.min(2, Math.floor(Number(largeFetusTier) || 0)));
  const days = 56 * coefficient * POSTPARTUM_VITALITY_FACTORS[level - 1] * getPostpartumParityFactor(priorBirths) * fetusFactor * progress * atony * large;
  return Math.max(1, Math.round(days));
}

/** 母体的恢复系数：混血取各成分平均，衍生类型不参与；未收录的种族按 1 */
export function getRecoveryCoefficientByRace(race, bloodline = null) {
  const value = Number(getMergedRacePhysiologyProfile(race, bloodline)?.recoveryCoefficient);
  return Number.isFinite(value) && value > 0 ? value : 1;
}

/** 衍生类型的繁体写法映射到简体基名，模型写哪种字形都认得 */
const DERIVED_TYPE_LOOKUP = new Map(DERIVED_TYPE_RACES.map((type) => [toSimplifiedName(type), type]));

/** 衍生类型（可带 -子项）的规范名；繁体、简体都认得 */
export function canonicalizeDerivedTypeName(derivedType) {
  const value = String(derivedType || '').trim();
  if (!value) return '';
  const separatorIndex = value.indexOf('-');
  const base = separatorIndex >= 0 ? value.slice(0, separatorIndex).trim() : value;
  const subtype = separatorIndex >= 0 ? value.slice(separatorIndex) : '';
  const simplified = toSimplifiedName(base);
  return (DERIVED_TYPE_LOOKUP.get(simplified) || derivedDisplayNameLookup.get(simplified) || base) + subtype;
}

export function getBaseDerivedTypeName(derivedType) {
  const value = String(derivedType || '').trim();
  if (!value) return '';
  const subtypeMatch = value.match(/^(.+?)-(.+)$/);
  const base = subtypeMatch ? subtypeMatch[1].trim() : value;
  const simplified = toSimplifiedName(base);
  return DERIVED_TYPE_LOOKUP.get(simplified) || derivedDisplayNameLookup.get(simplified) || base;
}

export function getDerivedTypeInheritanceProfile(derivedType) {
  const baseName = getBaseDerivedTypeName(derivedType);
  if (!baseName) return null;
  const builtin = DERIVED_TYPE_INHERITANCE_PROFILES[baseName];
  if (!builtin) return null;
  const inheritanceSpeed = customDerivedTypeProfiles[baseName]?.inheritanceSpeed;
  return inheritanceSpeed === undefined ? builtin : { ...builtin, inheritanceSpeed };
}

export function getDerivedTypeFluxProfile(derivedType) {
  const baseName = getBaseDerivedTypeName(derivedType);
  if (!baseName) return null;
  const builtin = DERIVED_TYPE_FLUX_PROFILES[baseName];
  if (!builtin) return null;
  const override = customDerivedTypeProfiles[baseName] || {};
  return {
    ...builtin,
    ...(override.fluxDefinition !== undefined ? { fluxDefinition: override.fluxDefinition } : {}),
    ...(override.fluxPace !== undefined ? { fluxPace: override.fluxPace } : {}),
  };
}

/** 精方精力周期的设定：衍生类型（含使用者覆写）；没有衍生类型或未收录回预设平滑 ±10% */
export function getDerivedTypeSireCycleProfile(derivedType) {
  const baseName = getBaseDerivedTypeName(derivedType);
  const builtin = (baseName && DERIVED_TYPE_SIRE_CYCLE_PROFILES[baseName]) || DEFAULT_SIRE_CYCLE_PROFILE;
  const override = (baseName && customDerivedTypeProfiles[baseName]) || {};
  return {
    sireCycleAnchor: override.sireCycleAnchor ?? builtin.sireCycleAnchor ?? 'default',
    sireCycleAmplitude: override.sireCycleAmplitude ?? builtin.sireCycleAmplitude,
    sireCyclePeakDays: override.sireCyclePeakDays ?? builtin.sireCyclePeakDays,
    sireCyclePrompt: override.sireCyclePrompt ?? builtin.sireCyclePrompt,
  };
}

export function getDerivedTypeMetabolismExemptions(derivedType) {
  const baseName = getBaseDerivedTypeName(derivedType);
  if (!baseName) return [];
  return [...(DERIVED_TYPE_METABOLISM_EXEMPTIONS[baseName] || [])];
}

export function parseRaceDescriptor(rawRace) {
  const value = canonicalizeRaceDescriptor(rawRace);
  if (!value) {
    return {
      race: '',
      derivedType: null,
    };
  }
  const derivedMatch = value.match(/^\[([^\]]+)\](.+)$/);
  if (!derivedMatch) {
    const weighted = parseWeightedRaceText(value);
    return {
      race: weighted?.race || value,
      derivedType: null,
      ...(weighted ? { bloodline: weighted.bloodline } : {}),
    };
  }
  const weighted = parseWeightedRaceText(String(derivedMatch[2] || '').trim());
  return {
    race: weighted?.race || String(derivedMatch[2] || '').trim(),
    derivedType: String(derivedMatch[1] || '').trim() || null,
    ...(weighted ? { bloodline: weighted.bloodline } : {}),
  };
}

/** 支持「1/4精灵x3/4人类」「精灵25%x人类75%」；缺失份额不得猜成某个种族。 */
function parseWeightedRaceText(value) {
  const parts = value.split(/[xX×]/).map((part) => part.trim()).filter(Boolean);
  let hasWeight = false;
  const entries = parts.map((part) => {
    const fraction = part.match(/^(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)\s*(.+)$/);
    const percent = part.match(/^(\d+(?:\.\d+)?)\s*%\s*(.+)$/);
    const suffix = part.match(/^(.+?)\s*(\d+(?:\.\d+)?)\s*%$/);
    if (fraction) { hasWeight = true; return [fraction[3].trim(), Number(fraction[1]) / Number(fraction[2])]; }
    if (percent) { hasWeight = true; return [percent[2].trim(), Number(percent[1]) / 100]; }
    if (suffix) { hasWeight = true; return [suffix[1].trim(), Number(suffix[2]) / 100]; }
    return [part, null];
  });
  if (!hasWeight) return null;
  const specified = entries.reduce((sum, [, weight]) => sum + (weight ?? 0), 0);
  const missing = entries.filter(([, weight]) => weight === null).length;
  if (!Number.isFinite(specified) || specified < 0 || specified > 1 + 1e-9) return null;
  // 单写 1/4精灵时，剩余血脉记为未知，而不是错误地归一化成纯精灵。
  if (!missing && specified < 1 - 1e-9) entries.push(['未知', 1 - specified]);
  const weights = new Map();
  for (const [name, value] of entries) {
    const weight = value === null ? Math.max(0, 1 - specified) / missing : value;
    if (name && weight > 0) weights.set(name, (weights.get(name) || 0) + weight);
  }
  if (!weights.size) return null;
  return { race: [...weights.keys()].join('x'), bloodline: Object.fromEntries(weights) };
}

/** 比例为 0..1；字串旧档按基种族均分，装饰子项分享该基种族的份额。 */
export function getBloodlineInfo(race, bloodline = null, source = null) {
  const parsed = parseRaceDescriptor(race);
  const parts = [...new Set(getRaceDescriptorComponents(parsed.race))];
  const raw = bloodline ?? parsed.bloodline;
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    const merged = new Map();
    for (const [key, value] of Object.entries(raw)) {
      const name = canonicalizeRaceName(key);
      merged.set(name, merged.has(name) && typeof value === 'number' ? merged.get(name) + value : value);
    }
    const entries = [...merged];
    const allowed = new Set(parts);
    const valid = entries.length > 0 && entries.every(([key, value]) => allowed.has(key) && typeof value === 'number' && Number.isFinite(value) && value >= 0);
    const sum = valid ? entries.reduce((total, [, value]) => total + value, 0) : 0;
    if (Number.isFinite(sum) && sum > 0) {
      return {
        bloodline: Object.fromEntries(entries.filter(([, value]) => value > 0).map(([key, value]) => [key, value / sum])),
        bloodlineSource: ['explicit', 'inherited', 'estimated', 'pure'].includes(source) ? source : 'explicit',
      };
    }
  }
  const bases = new Map();
  for (const part of parts) {
    const key = getBaseRaceComponentName(part);
    if (!bases.has(key)) bases.set(key, []);
    bases.get(key).push(part);
  }
  return {
    bloodline: Object.fromEntries([...bases.values()].flatMap((variants) => variants.map((part) => [part, 1 / bases.size / variants.length]))),
    bloodlineSource: parts.length <= 1 ? 'pure' : 'estimated',
  };
}

export function normalizeBloodline(race, bloodline = null) {
  return getBloodlineInfo(race, bloodline).bloodline;
}

export function formatBloodline(race, bloodline = null, source = null) {
  const info = getBloodlineInfo(race, bloodline, source);
  const text = Object.entries(info.bloodline).map(([name, value]) => {
    const percent = value * 100;
    const label = percent >= 0.01 ? String(Number(percent.toFixed(2))) : percent.toPrecision(2);
    return `${getRaceDisplayName(name)} ${label}%`;
  }).join(' · ');
  return text + (text && info.bloodlineSource === 'estimated' ? '（比例推定）' : '');
}

/** 画面用：不加「比例推定」。提示词仍用 formatBloodline，让模型知道均分的比例不是定论 */
export function formatBloodlineLabel(race, bloodline = null, source = null) {
  return formatBloodline(race, bloodline, source).replace(/（比例推定）$/, '');
}

/** 普通遗传父母各半；核型沿用现有九格规则，只取被选中的遗传方。 */
export function deriveFetusAncestry(egg, sperm, { crossSpecies = false } = {}) {
  const eggRecord = typeof egg === 'string' ? { race: egg } : egg || {};
  const spermRecord = typeof sperm === 'string' ? { race: sperm } : sperm || {};
  const eggRace = eggRecord.race || '人类', spermRace = spermRecord.race || eggRace;
  const eggMode = getRaceInheritanceMode(eggRace), spermMode = getRaceInheritanceMode(spermRace);
  let parents = [spermRecord, eggRecord];
  if (!crossSpecies && (eggMode !== RACE_INHERITANCE_MODES.NORMAL) !== (spermMode !== RACE_INHERITANCE_MODES.NORMAL)) {
    const activeMode = eggMode !== RACE_INHERITANCE_MODES.NORMAL ? eggMode : spermMode;
    parents = [activeMode === RACE_INHERITANCE_MODES.PATERNAL ? spermRecord : eggRecord];
  }
  const infos = parents.map((parent) => getBloodlineInfo(parent.race || '人类', parent.bloodline, parent.bloodlineSource));
  const weights = new Map();
  for (const info of infos) for (const [name, value] of Object.entries(info.bloodline)) weights.set(name, (weights.get(name) || 0) + value / infos.length);
  return {
    race: [...weights.keys()].join('x') || '人类',
    bloodline: Object.fromEntries(weights),
    bloodlineSource: infos.some((info) => info.bloodlineSource === 'estimated') ? 'estimated' : 'inherited',
  };
}

/** 嵌合体按参与受精卵数量加权，三个来源不能因融合顺序变成 1/4、1/4、1/2。 */
export function mergeFetusAncestry(fetuses) {
  const weights = new Map();
  let total = 0, estimated = false;
  for (const fetus of fetuses) {
    const count = Math.max(1, Number(fetus?.chimera?.sourceCount) || 1);
    const info = getBloodlineInfo(fetus?.race, fetus?.bloodline, fetus?.bloodlineSource);
    estimated ||= info.bloodlineSource === 'estimated';
    for (const [name, value] of Object.entries(info.bloodline)) weights.set(name, (weights.get(name) || 0) + value * count);
    total += count;
  }
  return { bloodline: Object.fromEntries([...weights].map(([name, value]) => [name, value / total])), bloodlineSource: estimated ? 'estimated' : 'inherited' };
}

/** 混血各基种族与血统份额（合计 1），生理数值按这个加权 */
export function getWeightedRaceParts(race, bloodline) {
  const totals = new Map();
  for (const [name, weight] of Object.entries(normalizeBloodline(race, bloodline))) {
    const base = getBaseRaceComponentName(name);
    totals.set(base, (totals.get(base) || 0) + weight);
  }
  return [...totals].map(([name, weight]) => ({ name, weight }));
}

function canonicalizeRaceComponent(component) {
  return canonicalizeRaceName(component);
}

export function getRaceDescriptorComponents(race) {
  const value = parseRaceDescriptor(race).race;
  if (!value) return [];
  return value.split(/[xX×]/).map(canonicalizeRaceComponent).filter(Boolean);
}

function getBaseRaceComponentName(component) {
  const value = canonicalizeRaceComponent(component);
  if (!value) return '';
  const separatorIndex = value.indexOf('-');
  return separatorIndex >= 0 ? value.slice(0, separatorIndex).trim() : value;
}

export function getBaseRaceName(race) {
  const [first = ''] = getRaceDescriptorComponents(race);
  return getBaseRaceComponentName(first);
}

export function getRaceComponents(race) {
  // 同基种族带不同装饰子项（如「兽耳族-兔x兽耳族-猫」）时按基种族去重，避免平均时双重加权
  const seen = new Set();
  return getRaceDescriptorComponents(race)
    .map((component) => getBaseRaceComponentName(component))
    .filter((name) => {
      if (!name || seen.has(name)) return false;
      seen.add(name);
      return true;
    });
}

/** 双性成分合计达到这个血脉份额，后代才固定为双性 */
const HERMAPHRODITE_BLOODLINE_THRESHOLD = 0.25;

/**
 * 性别比按血脉份额加权。双性优先于数值平均：多一套器官是稳定的身体构造，
 * 否则「史莱姆x人类」会被平均成普通男女，双性只剩嵌合体那条 20% 的路径；
 * 但份额要够——祖先只剩零点几成的双性血统，不该让每一代都固定双性。
 * 无性不比照办理——它是「少一套」的减法，让触手怪x人类的后代全部绝育过重。
 */
function mergeWeightedGenderRatio(genders) {
  const hermaphroditeShare = genders.filter(({ value }) => value === null).reduce((sum, item) => sum + item.weight, 0);
  if (hermaphroditeShare >= HERMAPHRODITE_BLOODLINE_THRESHOLD - 1e-9) return null;
  const normal = genders.filter(({ value }) => Number.isFinite(value) && value >= 0 && value <= 100);
  const normalWeight = normal.reduce((sum, item) => sum + item.weight, 0);
  if (normal.length > 0 && normalWeight > 0) return normal.reduce((sum, item) => sum + item.value * item.weight, 0) / normalWeight;
  if (genders.some(({ value }) => value === -1)) return -1;
  return 50;
}

/**
 * 混血体型：只有数值体型的成分参与，可变（null）与依个体都不进平均。
 * - 平均按血统加权；标准差 σ² = Σw·(σᵢ² + (μᵢ − μ)²)，父母体型差越大，个体越难预测
 * - 变化态：任一成分有变化态即有，没有的成分以常态体型参与加权（半龙半人 = 5.5）
 * - 没有任何数值成分时：含依个体即为依个体，否则为可变
 * 未收录的种族不参与；全部未收录时三栏皆为 null。
 * individualSizes：依个体成分的已知体型（如父方大蟑螂一人高 → { 怪虫类: 4 }），以该值与
 * BODY_SIZE_KNOWN_INDIVIDUAL_SD 参与加权；没给的依个体成分照旧排除。
 */
export const BODY_SIZE_KNOWN_INDIVIDUAL_SD = 0.4;

export function getMergedRaceBodySize(race, bloodline = null, { individualSizes = null } = {}) {
  const empty = { bodySize: null, bodySizeSd: null, altFormBodySize: null };
  const parts = getWeightedRaceParts(race, bloodline)
    .map((part) => {
      const profile = getRacePhysiologyProfile(part.name);
      const known = Number(individualSizes?.[part.name]);
      if (profile?.bodySize === BODY_SIZE_INDIVIDUAL && Number.isFinite(known)) {
        return { profile: { ...profile, bodySize: known, bodySizeSd: BODY_SIZE_KNOWN_INDIVIDUAL_SD }, weight: part.weight };
      }
      return { profile, weight: part.weight };
    })
    .filter(({ profile }) => profile && typeof profile === 'object');
  if (parts.length === 0) return empty;
  const numeric = parts.filter(({ profile }) => typeof profile.bodySize === 'number' && Number.isFinite(profile.bodySize));
  const totalWeight = numeric.reduce((sum, { weight }) => sum + weight, 0);
  if (numeric.length === 0 || totalWeight <= 0) {
    const individual = parts.some(({ profile }) => profile.bodySize === BODY_SIZE_INDIVIDUAL);
    return { ...empty, bodySize: individual ? BODY_SIZE_INDIVIDUAL : null };
  }
  const mean = numeric.reduce((sum, { profile, weight }) => sum + weight * profile.bodySize, 0) / totalWeight;
  const variance = numeric.reduce((sum, { profile, weight }) => {
    const sd = Number(profile.bodySizeSd);
    return sum + weight * ((Number.isFinite(sd) ? sd * sd : 0) + (profile.bodySize - mean) ** 2);
  }, 0) / totalWeight;
  const hasAltForm = numeric.some(({ profile }) => typeof profile.altFormBodySize === 'number');
  const altMean = hasAltForm
    ? numeric.reduce((sum, { profile, weight }) => sum + weight * (typeof profile.altFormBodySize === 'number' ? profile.altFormBodySize : profile.bodySize), 0) / totalWeight
    : null;
  return {
    bodySize: roundTo(mean, 1),
    bodySizeSd: roundTo(Math.sqrt(variance), 2),
    altFormBodySize: altMean === null ? null : roundTo(altMean, 1),
  };
}

/**
 * 混血体态：按血统加权，占比最高的体态胜出；任意不参与投票（史莱姆 × 人类仍是人形）。
 * 平手时取较接近人类的（人形 > 半人形 > 非人形）；全部都是任意才得任意，没有资料得 null。
 */
export function getMergedRaceBodyPlan(race, bloodline = null) {
  const totals = new Map();
  let any = false;
  for (const part of getWeightedRaceParts(race, bloodline)) {
    const plan = getRacePhysiologyProfile(part.name)?.bodyPlan;
    if (!RACE_BODY_PLANS.includes(plan)) continue;
    if (plan === 'any') { any = true; continue; }
    totals.set(plan, (totals.get(plan) || 0) + part.weight);
  }
  if (totals.size === 0) return any ? 'any' : null;
  return ['humanoid', 'hybrid', 'beast']
    .filter((plan) => totals.has(plan))
    .reduce((best, plan) => (totals.get(plan) > totals.get(best) + 1e-9 ? plan : best));
}

/**
 * 混血的代谢步调：吃、喝、尿、便、困的倍率按血统加权；没收录的成分当恒温。
 * 水栖、独居两个标签不加权，取血统占比最大那一族（平手规则见 pickDominantRaceName）：
 * 水栖的渴 ×0.3、独居的伴 ×0.3。回传 { food, thirst, urine, stool, sleep, companionship, type, aquatic, solitary }，
 * type 是占比最高的代谢型。
 */
export function getMergedMetabolismPace(race, bloodline = null, motherRace = null, motherBloodline = null, tie = null) {
  const parts = getWeightedRaceParts(race, bloodline);
  const pace = Object.fromEntries(METABOLISM_PACE_KEYS.map((key) => [key, 0]));
  const typeWeights = new Map();
  let total = 0;
  for (const part of parts) {
    const profile = getRacePhysiologyProfile(part.name) || {};
    const type = normalizeMetabolismType(profile[RACE_METABOLISM_FIELD]) || "warm";
    const base = METABOLISM_TYPES[type].pace;
    for (const key of METABOLISM_PACE_KEYS) pace[key] += part.weight * base[key];
    typeWeights.set(type, (typeWeights.get(type) || 0) + part.weight);
    total += part.weight;
  }
  if (total <= 0) return { ...METABOLISM_TYPES.warm.pace, companionship: 1, type: "warm", aquatic: false, solitary: false };
  for (const key of METABOLISM_PACE_KEYS) pace[key] = roundTo(pace[key] / total, 4);
  const type = [...typeWeights].reduce((best, entry) => (entry[1] > best[1] + 1e-9 ? entry : best))[0];
  const dominant = getRacePhysiologyProfile(pickDominantRaceName(race, bloodline, motherRace, motherBloodline, tie)) || {};
  const aquatic = dominant[RACE_AQUATIC_FIELD] === true;
  const solitary = dominant[RACE_SOLITARY_FIELD] === true;
  if (aquatic) pace.thirst = roundTo(pace.thirst * AQUATIC_THIRST_FACTOR, 4);
  return { ...pace, companionship: solitary ? SOLITARY_COMPANIONSHIP_FACTOR : 1, type, aquatic, solitary };
}

/** tie：这笔纪录本身（见 pickDominantRaceName），只影响取主血统的几项（伴生卵、储精、生长型） */
export function getMergedRacePhysiologyProfile(race, bloodline = null, tie = null) {
  const parts = getWeightedRaceParts(race, bloodline);
  if (parts.length === 0) return null;

  const profiles = parts
    .map((part) => ({ profile: getRacePhysiologyProfile(part.name), weight: part.weight }))
    .filter(({ profile }) => profile && typeof profile === 'object');
  if (profiles.length === 0) return null;

  const merged = {};
  for (const field of RACE_PHYSIOLOGY_FIELDS) {
    if (field === 'genderRatio' || field === 'companionEggsMean' || field === 'fetalBulkRatio' || field === 'spermStorageDays') continue;
    const values = profiles
      .map(({ profile, weight }) => ({ value: Number(profile[field]), weight }))
      .filter(({ value }) => Number.isFinite(value));
    if (values.length > 0) {
      const valid = field === 'gestationSpeciesSpeed' ? values.filter(({ value }) => value > 0) : values;
      const totalWeight = valid.reduce((sum, item) => sum + item.weight, 0);
      if (totalWeight > 0) {
        const mean = valid.reduce((sum, item) => sum + item.weight * (field === 'gestationSpeciesSpeed' ? 280 / item.value : item.value), 0) / totalWeight;
        merged[field] = field === 'gestationSpeciesSpeed' ? 280 / mean : mean;
      }
    }
  }

  merged.companionEggsMean = getCompanionEggsMeanByRace(race, bloodline, null, tie);
  merged.spermStorageDays = getRaceSpermStorageDays(race, bloodline, tie);
  merged.fetalBulkRatio = getFetalBulkRatioByRace(race, bloodline);
  merged[RACE_GROWTH_SHAPE_FIELD] = getFetalGrowthShapeByRace(race, bloodline, null, null, tie);
  merged.genderRatio = mergeWeightedGenderRatio(profiles.map(({ profile, weight }) => ({ value: profile.genderRatio, weight })));
  Object.assign(merged, getMergedRaceBodySize(race, bloodline));
  merged.bodyPlan = getMergedRaceBodyPlan(race, bloodline);
  // 核型不按生理数值混合；任何复合种族都回归一般遗传。
  merged[RACE_INHERITANCE_FIELD] = RACE_INHERITANCE_MODES.NORMAL;
  // 存在未收录的混血成分：不静默丢弃，标记出来让提示词明确「数值仅供参考」
  if (profiles.length < parts.length) merged.hasUnknownRace = true;
  return merged;
}

export function getRaceInheritanceMode(race) {
  const descriptorParts = getRaceDescriptorComponents(race);
  if (descriptorParts.length !== 1) return RACE_INHERITANCE_MODES.NORMAL;
  const key = getBaseRaceComponentName(descriptorParts[0]);
  const profile = getEffectiveRacePhysiologyProfileValue(key);
  const mode = String(profile?.[RACE_INHERITANCE_FIELD] || '');
  return Object.values(RACE_INHERITANCE_MODES).includes(mode)
    ? mode
    : RACE_INHERITANCE_MODES.NORMAL;
}

function combineRaceDescriptors(spermRace, eggRace) {
  const combined = [
    ...getRaceDescriptorComponents(spermRace),
    ...getRaceDescriptorComponents(eggRace),
  ].filter(Boolean);
  if (combined.length === 0) return '人类';
  return [...new Set(combined)].join('x');
}

/**
 * 依精方与卵方的核型决定胎儿种族。只有一方具核型时，雄核保留精方、雌核保留卵方；
 * 双方皆一般或皆具核型时形成混血。混血亲本本身一律按一般处理。
 * crossSpecies：卵方个体的万族相容（immune.crossSpecies），不论核型一律混血。
 */
export function deriveFetusRace(eggRace, spermRace, { crossSpecies = false } = {}) {
  const eggMode = getRaceInheritanceMode(eggRace);
  const spermMode = getRaceInheritanceMode(spermRace);
  const eggHasNucleus = eggMode !== RACE_INHERITANCE_MODES.NORMAL;
  const spermHasNucleus = spermMode !== RACE_INHERITANCE_MODES.NORMAL;

  if (!crossSpecies && eggHasNucleus !== spermHasNucleus) {
    const activeMode = eggHasNucleus ? eggMode : spermMode;
    const selectedRace = activeMode === RACE_INHERITANCE_MODES.PATERNAL ? spermRace : eggRace;
    const selectedParts = getRaceDescriptorComponents(selectedRace);
    if (selectedParts.length > 0) return [...new Set(selectedParts)].join('x');
  }
  return combineRaceDescriptors(spermRace, eggRace);
}

/**
 * 只有精卵双方恰有一方使用特殊核型时，胚胎才属于雄核或雌核发生。
 * 双方皆一般或双方皆有特殊核型时依九格规则形成混血，不附核型标签。
 */
export function getFetusInheritanceTag(eggRace, spermRace, { crossSpecies = false } = {}) {
  const eggMode = getRaceInheritanceMode(eggRace);
  const spermMode = getRaceInheritanceMode(spermRace);
  const eggHasNucleus = eggMode !== RACE_INHERITANCE_MODES.NORMAL;
  const spermHasNucleus = spermMode !== RACE_INHERITANCE_MODES.NORMAL;
  if (crossSpecies || eggHasNucleus === spermHasNucleus) return null;
  const activeMode = eggHasNucleus ? eggMode : spermMode;
  return activeMode === RACE_INHERITANCE_MODES.PATERNAL ? 'androgenesis' : 'gynogenesis';
}

/**
 * 混血胚型：血脉占比最高的成分决定；占比相同时取孕期较长（gestationSpeciesSpeed 较低）的，
 * 仍相同再取 tieBloodline 里占比较高的（平常是母系卵源，万族相容受孕时是父方），
 * 都相同则照写法「父x母」：平常取后面的母系，tie 纪录带 paternalTie 时取前面的父系。
 */
export function getEmbryoTypeByRace(race, bloodline = null, motherBloodline = null, tie = null) {
  const parts = getWeightedRaceParts(race, bloodline);
  if (parts.length === 0) return '胎生';
  const motherShares = new Map(motherBloodline && typeof motherBloodline === 'object'
    ? getWeightedRaceParts(Object.keys(motherBloodline).join('x'), motherBloodline).map((part) => [part.name, part.weight]) : []);
  const gestationSpeed = (name) => {
    const value = Number(getEffectiveRacePhysiologyProfileValue(name)?.gestationSpeciesSpeed);
    return Number.isFinite(value) ? value : Number.POSITIVE_INFINITY;
  };
  const EPSILON = 1e-9;
  let dominant = parts[0];
  for (const part of parts.slice(1)) {
    const shareDiff = part.weight - dominant.weight;
    if (Math.abs(shareDiff) > EPSILON) { if (shareDiff > 0) dominant = part; continue; }
    const speedDiff = gestationSpeed(part.name) - gestationSpeed(dominant.name);
    if (Math.abs(speedDiff) > EPSILON) { if (speedDiff < 0) dominant = part; continue; }
    const tieDiff = (motherShares.get(part.name) || 0) - (motherShares.get(dominant.name) || 0);
    if (Math.abs(tieDiff) > EPSILON) { if (tieDiff > 0) dominant = part; continue; }
    if (!isPaternalTie(tie)) dominant = part;
  }
  const dominantRace = dominant.name;

  // 百科可以改胚型：先看生效中的覆写，没有覆写才落回内置分组
  const embryoType = getEffectiveRacePhysiologyProfileValue(dominantRace)?.[RACE_EMBRYO_TYPE_FIELD];
  return EMBRYO_TYPES.includes(embryoType) ? embryoType : '胎生';
}

/** 单一种族生效中的生长型：百科覆写 → 内置例外 → 依生效中的胚型给预设 */
function getSingleRaceGrowthShape(race) {
  const profile = getEffectiveRacePhysiologyProfileValue(race);
  const shape = normalizeFetalGrowthShape(profile?.[RACE_GROWTH_SHAPE_FIELD]);
  if (shape) return shape;
  const embryoType = profile?.[RACE_EMBRYO_TYPE_FIELD];
  return getDefaultFetalGrowthShape(EMBRYO_TYPES.includes(embryoType) ? embryoType : '胎生');
}

/** 内置的生长型（不含百科覆写），百科编辑器用来预填与比对差异 */
export function getBuiltinFetalGrowthShape(race) {
  const definition = RACE_DEFINITIONS[getBaseRaceName(race)];
  if (!definition) return null;
  return normalizeFetalGrowthShape(definition[RACE_GROWTH_SHAPE_FIELD]) || getDefaultFetalGrowthShape(definition.embryoType);
}

/** 这笔纪录（角色 base、精方、胎儿、孩子）的混血平手是否随父：受孕时卵方有万族相容（1.6.4） */
export function isPaternalTie(record) {
  return record?.paternalTie === true;
}

/**
 * 取血统占比最大的那一族（不加权）。所有「混血取主血统」的特征都走这里，平手规则只有一套：
 * - 平常随母：母方占比较高的那一族；并列的族都不在母方血统里时，用母方自己占比最大那一族。
 *   不知道母方（已注册的成年角色没有记母亲）时，混血写法是「父x母」，取种族文字里排在后面的（母系）。
 * - tie 纪录带 paternalTie（受孕时卵方有万族相容）时整个反过来随父：看 tie.fatherRace／fatherBloodline，
 *   不知道父方时取写在前面的（父系）。
 * tie 直接传角色 base、精方纪录或胎儿／孩子纪录即可。
 */
export function pickDominantRaceName(race, bloodline = null, motherRace = null, motherBloodline = null, tie = null) {
  const parts = getWeightedRaceParts(race, bloodline);
  if (parts.length === 0) return null;
  const EPSILON = 1e-9;
  const top = Math.max(...parts.map((part) => part.weight));
  const tied = parts.filter((part) => top - part.weight <= EPSILON);
  if (tied.length === 1) return tied[0].name;
  const paternal = isPaternalTie(tie);
  const sideRace = paternal ? tie?.fatherRace : motherRace;
  const sideBloodline = paternal ? tie?.fatherBloodline : motherBloodline;
  const sideParts = sideRace ? getWeightedRaceParts(sideRace, sideBloodline || null) : [];
  // 不知道那一方是谁时照写法：混血写法是「父x母」（孩子的种族由系统照这个顺序写），随母取后面、随父取前面
  if (sideParts.length === 0) return (paternal ? tied[0] : tied[tied.length - 1]).name;
  const sideShare = new Map(sideParts.map((part) => [part.name, part.weight]));
  let pick = null;
  for (const part of tied) {
    const share = sideShare.get(part.name) || 0;
    if (share > EPSILON && (!pick || share > (sideShare.get(pick.name) || 0) + EPSILON)) pick = part;
  }
  if (pick) return pick.name;
  return sideParts.reduce((best, part) => (part.weight > best.weight + EPSILON ? part : best), sideParts[0]).name;
}

/**
 * 储精（1.6.3）：混血不加权，看血统占比最大的那一族（平手规则见 pickDominantRaceName）。
 * 主血统会储精就有一个完整的囊、照那一族的半衰期；不会就没有。
 */
export function getRaceSpermStorageDays(race, bloodline = null, tie = null) {
  const dominant = pickDominantRaceName(race, bloodline, null, null, tie) || race;
  const value = Number(getRacePhysiologyProfile(dominant)?.spermStorageDays);
  return Number.isFinite(value) ? Math.max(0, Math.min(SPERM_STORAGE_DAYS_MAX, value)) : 0;
}

/** 胎儿的生长型：取血统占比最大那一族的型，不加权；平手规则见 pickDominantRaceName（tie 传胎儿本身） */
export function getFetalGrowthShapeByRace(race, bloodline = null, motherRace = null, motherBloodline = null, tie = null) {
  // 物种改了胚型时，已经怀上的胎儿照受孕当时的型长完（见 state_migration.js v25 → v26）
  const kept = normalizeFetalGrowthShape(tie?.keptGrowthShape);
  if (kept) return kept;
  const name = pickDominantRaceName(race, bloodline, motherRace, motherBloodline, tie);
  return name ? getSingleRaceGrowthShape(name) : 'human';
}

/**
 * 混血胚型见 getEmbryoTypeByRace：占比最高者决定，平手看孕期长短，再看母系。
 * 胎生与胎转卵生恒无伴生卵；其余类型在「整群＝伴生卵＋1」的尺度上对所有成分做几何平均再减一，
 * 与旧的卵群几何平均完全一致（全为 0 的仍是 0）。
 */
export function getCompanionEggsMeanByRace(race, bloodline = null, motherBloodline = null, tie = null) {
  const embryoType = getEmbryoTypeByRace(race, bloodline, motherBloodline, tie);
  if (embryoType === '胎生' || embryoType === '胎转卵生') return 0;
  const parts = getWeightedRaceParts(race, bloodline);
  if (parts.length === 0) return 0;
  const clutches = parts.map((part) => {
    const profile = getEffectiveRacePhysiologyProfileValue(part.name);
    const value = Number(profile?.companionEggsMean);
    return { value: (Number.isFinite(value) && value >= 0 ? value : 0) + 1, weight: part.weight };
  });
  const clutch = clutches.length === 1
    ? clutches[0].value
    : Math.exp(clutches.reduce((sum, item) => sum + item.weight * Math.log(item.value), 0));
  return Math.max(0, clutch - 1);
}

// 人类的窝数指数：额外排卵 1、同卵率 1%、没有伴生卵
const HUMAN_LITTER_INDEX = (1 + 1 / 2) * 1.01;

/**
 * 没覆写时每胎占肚子的份量：一窝越大的物种每只越小。
 * 窝数指数 ＝ (1 ＋ 额外排卵 ÷ 2) × (1 ＋ 同卵率) × √(1 ＋ 典型伴生卵 ÷ 8)，
 * 倍率 ＝ √(人类指数 ÷ 窝数指数)，最多 1；开根号让一窝的总份量仍比单胎大，只是不照胎数线性增长。
 * 月兔约 0.68、阿拉克涅约 0.49、蛙族约 0.44；多产性不高于人类的都是 1。
 */
export function getAutoFetalBulkRatio(race) {
  const profile = getEffectiveRacePhysiologyProfileValue(race);
  if (!profile) return 1;
  return computeAutoFetalBulkRatio({ ...profile, companionEggsMean: getCompanionEggsMeanByRace(race) });
}

/** 自动倍率的纯计算；companionEggsMean 要先按胚型归零（胎生、胎转卵生为 0）。百科编辑器用它即时预览 */
export function computeAutoFetalBulkRatio({ orgasmOvulationAmount, identicalProbability, companionEggsMean }) {
  const ovulation = Math.max(0, Number(orgasmOvulationAmount) || 0);
  const identical = Math.max(0, Math.min(100, Number(identicalProbability) || 0));
  const eggs = Math.max(0, Number(companionEggsMean) || 0);
  const index = (1 + ovulation / 2) * (1 + identical / 100) * Math.sqrt(1 + eggs / 8);
  return Math.min(1, Math.sqrt(HUMAN_LITTER_INDEX / index));
}

/** 每胎份量倍率：各血统成分取百科覆写或自动值，按血统比例加权平均；未收录的种族为 1 */
export function getFetalBulkRatioByRace(race, bloodline = null) {
  const parts = getWeightedRaceParts(race, bloodline);
  if (parts.length === 0) return 1;
  const totalWeight = parts.reduce((sum, part) => sum + part.weight, 0);
  if (!(totalWeight > 0)) return 1;
  return parts.reduce((sum, part) => {
    const explicit = getEffectiveRacePhysiologyProfileValue(part.name)?.fetalBulkRatio;
    const ratio = explicit === null || explicit === undefined || !Number.isFinite(Number(explicit))
      ? getAutoFetalBulkRatio(part.name)
      : Math.max(FETAL_BULK_RATIO_MIN, Math.min(FETAL_BULK_RATIO_MAX, Number(explicit)));
    return sum + part.weight * ratio;
  }, 0) / totalWeight;
}

/**
 * 正常窝数（1.7.1 分娩时钟、整窝超容量）：这一族正常一胎怀几个。只算会长成胎儿的，不算伴生卵。
 * ＝ (1 ＋ 额外排卵 ÷ 2) × (1 ＋ 同卵率) ÷ 人类的同一值，最少 1；人类算出 1。混血按血统加权。
 */
export function getNormalLitterSize(race, bloodline = null) {
  const parts = getWeightedRaceParts(race, bloodline);
  if (parts.length === 0) return 1;
  const totalWeight = parts.reduce((sum, part) => sum + part.weight, 0);
  if (!(totalWeight > 0)) return 1;
  const human = 1.5 * 1.01;
  const value = parts.reduce((sum, part) => {
    const profile = getEffectiveRacePhysiologyProfileValue(part.name);
    if (!profile) return sum + part.weight;
    const ovulation = Math.max(0, Number(profile.orgasmOvulationAmount) || 0);
    const identical = Math.max(0, Math.min(100, Number(profile.identicalProbability) || 0));
    return sum + part.weight * Math.max(1, ((1 + ovulation / 2) * (1 + identical / 100)) / human);
  }, 0) / totalWeight;
  return Math.round(value * 1000) / 1000;
}

/**
 * 一颗伴生卵占肚子的份量，以足月标准胎为 1。典型卵群越大的物种单颗越小：0.15 ÷ (1 ＋ 典型数量 ÷ 8)，
 * 赛壬（1）约 0.13、阿拉克涅（12）0.06、蛙族（35）约 0.03，满窝的总量才不会把小卵物种撑成五胞胎。
 * 典型数量看胎儿自己的族（混血按血统加权）；孕肚大小的胎量与子宫容量共用。
 */
export function getCompanionEggBulk(race, bloodline = null, tie = null) {
  return 0.15 / (1 + getCompanionEggsMeanByRace(race, bloodline, null, tie) / 8);
}

/**
 * 精液量 20 视为标准剂量；10／20／30／40 分别对应 0.75／1／1.25／1.5 倍的整群规模。
 * 这里只读取受精当下的有效量，不代表液体被胚胎消耗。
 */
export function getSpermDoseCompanionMultiplier(spermValue = 20) {
  const dose = Number.isFinite(Number(spermValue)) ? Math.max(0, Number(spermValue)) : 20;
  return Math.max(0.5, Math.min(1.5, 0.5 + (dose / 40)));
}

/**
 * 每个独立受精形成的有效胚胎抽一次并落盘。在「整群＝伴生卵＋1」的尺度上乘精液倍率与 ±10% 波动，
 * 取整后再减一，分布与旧卵群完全相同。均值 0 是硬特例：任何浮动或倍率都不会凭空产生伴生卵。
 */
export function rollCompanionEggCount(race, random = Math.random, spermValue = 20, bloodline = null, motherBloodline = null, tie = null) {
  const mean = getCompanionEggsMeanByRace(race, bloodline, motherBloodline, tie);
  if (!Number.isFinite(mean) || mean <= 0) return 0;
  const variation = 0.9 + (Math.max(0, Math.min(1, Number(random()) || 0)) * 0.2);
  const clutch = (mean + 1) * getSpermDoseCompanionMultiplier(spermValue) * variation;
  return Math.max(0, Math.min(12499, Math.round(clutch) - 1));
}
