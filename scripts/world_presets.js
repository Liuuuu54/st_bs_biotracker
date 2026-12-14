// 世界观预设快捷（1.7.4）：9 组经典题材的「种族名录＋衍生类型＋配套药单」一键配置。
// 纯资料与纯函数，不碰 DOM；套用时直接写入现有的 raceCatalogSelection 与 drugCatalog（支持全域与绑卡）。

import {
  ALL_BUILTIN_RACES,
  DERIVED_TYPE_RACES,
  RACE_CATALOG_SELECTION_VERSION,
  canonicalizeDerivedTypeName,
  canonicalizeRaceName,
  normalizeRaceCatalogSelection,
} from './race_config.js';
import { normalizeDrugCatalog } from './repro_effects.js';

const BUILTIN_RACE_SET = new Set(ALL_BUILTIN_RACES);
const BUILTIN_DERIVED_SET = new Set(DERIVED_TYPE_RACES);

const freezeDrug = (drug) => Object.freeze({
  ...drug,
  effects: Object.freeze(drug.effects.map((entry) => Object.freeze({ ...entry }))),
});

const definePreset = ({ id, label, summary, races, derivedTypes, drugs }) => Object.freeze({
  id,
  label,
  summary,
  races: Object.freeze([...races]),
  derivedTypes: Object.freeze([...derivedTypes]),
  drugs: Object.freeze(drugs.map(freezeDrug)),
});

export const WORLD_PRESETS = Object.freeze([
  definePreset({
    id: 'western_fantasy',
    label: '王道西幻',
    summary: '剑与魔法、神殿与地城：经典奇幻亚人、龙族、天使恶魔与炼金魔药。',
    races: [
      '人类', '精灵', '卓尔', '矮人', '半身人', '兽耳族', '米诺陶族', '萨堤尔族', '半人马',
      '哥布林', '欧克', '巨人', '巨魔', '魔族', '媚魔', '夢魔',
      '西方龙', '狮鹫', '独角兽', '天使', '恶魔', '史萊姆',
    ],
    derivedTypes: ['魔导', '不死', '血族', '兽化', '咒缚'],
    drugs: [
      { name: '月光草避孕茶', description: '炼金草药茶，持续抑制受孕：卵方压住排卵、精方使精液失活。', effects: [{ effect: 'pill', strength: 'normal' }], days: 30 },
      { name: '事后净露', description: '事后服下的苦味草药浓缩液，紧急阻止受精与着床。', effects: [{ effect: 'emergency', strength: 'normal' }], days: 0 },
      { name: '神殿净化圣水', description: '驱散体内残留的一切药效、催情与魔药影响。', effects: [{ effect: 'cleanse', strength: 'normal' }], days: 0 },
      { name: '丰饶祝圣水', description: '丰收神殿祈福而成的灵药：提高卵子品质与受孕机率，精方饮下则精力倍增。', effects: [{ effect: 'fertility', strength: 'normal' }], days: 7 },
      { name: '炼金促排剂', description: '刺激卵巢在本轮多排出一至数枚卵子。', effects: [{ effect: 'ovulation', strength: 'normal' }], days: 5 },
      { name: '双子秘药', description: '令受精卵更易分裂成同卵多胞胎的秘制魔药。', effects: [{ effect: 'twinning', strength: 'normal' }], days: 7 },
      { name: '生命护膜药', description: '强化羊膜与胎盘、缓和宫缩，预防早产与胎膜磨损。', effects: [{ effect: 'amnion', strength: 'normal' }], days: 14 },
      { name: '祈生催产剂', description: '促使足月或近足月的母体立刻发动产程。', effects: [{ effect: 'induce', strength: 'normal' }], days: 0 },
      { name: '魅魔香露', description: '淡紫色的催情魔药：女方对刺激格外敏感，男方迅速重振精力。', effects: [{ effect: 'aphrodisiac', strength: 'normal' }], days: 0.25 },
      { name: '落胎苦药', description: '以剧烈苦草熬制的堕胎药剂，孕期越晚成功率越低。', effects: [{ effect: 'abortifacient', strength: 'normal' }], days: 0 },
    ],
  }),
  definePreset({
    id: 'monster_girl',
    label: '日系魔物娘／异世界',
    summary: '多族共居的冒险者公会与魔物娘生态，含奇美拉嵌合与百合融卵素材。',
    races: [
      '人类', '兽耳族', '米诺陶族', '萨堤尔族', '半人马', '鬣狗族', '尼米亚族',
      '鸟族', '陆行鸟', '爱那温', '蜥蜴人', '阿拉克涅', '百足氏',
      '人鱼', '鲛人', '斯库拉', '蛇人', '双生螳螂',
      '史萊姆', '魔像', '活体铠甲', '杜拉罕', '妖精', '媚魔', '西方龙', '独角兽',
    ],
    derivedTypes: ['魔导', '血族', '兽化'],
    drugs: [
      { name: '史莱姆避孕凝胶', description: '由温和凝胶提炼的避孕药剂，长效阻断受孕。', effects: [{ effect: 'pill', strength: 'normal' }], days: 30 },
      { name: '事后解孕水', description: '冒险者常备的紧急避孕药水，须在事后尽快服下。', effects: [{ effect: 'emergency', strength: 'normal' }], days: 0 },
      { name: '魔物排卵蜜', description: '掺入魔素花蜜的甜稠药浆，诱发本轮额外排卵。', effects: [{ effect: 'ovulation', strength: 'normal' }], days: 5 },
      { name: '精灵丰饶露', description: '提升受孕率与配子活力的生命之露，对跨种族繁衍尤为有效。', effects: [{ effect: 'fertility', strength: 'normal' }], days: 7 },
      { name: '双生魔实', description: '双核魔树的果实精华，大幅提高同卵分裂机率。', effects: [{ effect: 'twinning', strength: 'normal' }], days: 7 },
      { name: '奇美拉嵌合药', description: '以合成兽秘术调制的药剂，促使同池多颗胚胎融合成嵌合体。', effects: [{ effect: 'chimera', strength: 'normal' }], days: 3 },
      { name: '百合融卵蜜', description: '令服药卵方暂时获得卵液交合能力，可让另一位卵方怀上两人的孩子。', effects: [{ effect: 'ovumBond', strength: 'normal' }], days: 1 },
      { name: '发情催情露', description: '萃取自曼德拉与魔花的浓烈催情药，令感官与契合暴涨。', effects: [{ effect: 'aphrodisiac', strength: 'normal' }], days: 0.25 },
      { name: '净化史莱姆液', description: '清澈的中和凝胶，一口清掉身上所有生效中的药效。', effects: [{ effect: 'cleanse', strength: 'normal' }], days: 0 },
      { name: '安胎魔膏', description: '温润的安胎药膏，修护胎膜与胎盘、压下早产宫缩。', effects: [{ effect: 'amnion', strength: 'normal' }], days: 14 },
      { name: '催产药', description: '助产婆使用的催产药水，推动产程立即发动。', effects: [{ effect: 'induce', strength: 'normal' }], days: 0 },
      { name: '堕胎草药', description: '强效落胎煎药，可用于终止妊娠。', effects: [{ effect: 'abortifacient', strength: 'normal' }], days: 0 },
    ],
  }),
  definePreset({
    id: 'eastern_xianxia',
    label: '东方仙侠／妖怪',
    summary: '修真宗门、百鬼夜行与山海神兽，配套丹药、符水与灵果秘方。',
    races: [
      '人类', '妖狐', '貓又', '镰鼬', '化狸', '夜叉', '雪族', '夢貘', '月兔', '山魈',
      '仙鹤', '天狗', '脉望', '河童', '蜃族', '华根蕴果',
      '东方龙', '麒麟', '凤凰', '白泽', '帝江', '鵺', '貔貅', '金蝉族', '墨灵', '镜灵',
    ],
    derivedTypes: ['修炼', '妖怪', '神祇', '器灵', '咒缚'],
    drugs: [
      { name: '避子汤', description: '江湖与宗门常备的草药避孕煎汤，连服压住排卵与精元活性。', effects: [{ effect: 'pill', strength: 'normal' }], days: 30 },
      { name: '事后寒凉散', description: '房事后急服的寒性药散，阻断精卵成胎。', effects: [{ effect: 'emergency', strength: 'normal' }], days: 0 },
      { name: '洗髓净灵丹', description: '清脉化毒的灵丹，瞬间化解体内所有丹药与催情药力。', effects: [{ effect: 'cleanse', strength: 'normal' }], days: 0 },
      { name: '孕灵丹', description: '蕴含生机灵气的助孕灵丹，温养胞宫并大幅提高受孕机率。', effects: [{ effect: 'fertility', strength: 'normal' }], days: 7 },
      { name: '多子灵果', description: '采自灵脉的朱红灵果，服之令本轮多排灵卵。', effects: [{ effect: 'ovulation', strength: 'normal' }], days: 5 },
      { name: '双生莲子', description: '并蒂仙莲所结莲子，能令一胎分作同卵双生。', effects: [{ effect: 'twinning', strength: 'normal' }], days: 7 },
      { name: '阴阳融卵丹', description: '取子母河水与阴阳灵药炼成，令女子可与同性交合融卵成孕。', effects: [{ effect: 'ovumBond', strength: 'normal' }], days: 1 },
      { name: '合欢散', description: '药性炽烈的催情香散，情欲高涨、精元回涌。', effects: [{ effect: 'aphrodisiac', strength: 'normal' }], days: 0.25 },
      { name: '固元安胎丹', description: '稳固胎气与胎盘的珍贵丹药，防滑胎早产。', effects: [{ effect: 'amnion', strength: 'normal' }], days: 14 },
      { name: '催生符水', description: '产婆化符入水供产妇饮下，即刻催动临盆。', effects: [{ effect: 'induce', strength: 'normal' }], days: 0 },
      { name: '红花落胎汤', description: '以藏红花与麝香煎制的落胎汤药，用于打胎。', effects: [{ effect: 'abortifacient', strength: 'normal' }], days: 0 },
    ],
  }),
  definePreset({
    id: 'furry_beastfolk',
    label: '福瑞／兽人世界',
    summary: '全动物亚人生态与季节性发情文化，配套抑情、发情诱导与多仔草药。',
    races: [
      '兽耳族', '鬣狗族', '米诺陶族', '萨堤尔族', '乌尔萨', '袋兽族', '赛尔克族',
      '比蒙族', '尼米亚族', '鲸豚族', '山魈', '棘甲族', '啮齿族', '月兔',
      '原兽族', '鸟族', '夜枭', '陆行鸟', '企鹅族', '蜥蜴人', '狗头人',
    ],
    derivedTypes: ['兽化', '序列'],
    drugs: [
      { name: '抑情避孕草', description: '压下发情冲动并抑制受孕的苦香草药。', effects: [{ effect: 'pill', strength: 'normal' }], days: 30 },
      { name: '事后苦根', description: '交配后嚼服的野生苦根，紧急避孕。', effects: [{ effect: 'emergency', strength: 'normal' }], days: 0 },
      { name: '调经暖身汤', description: '调理发情周期与气血的温补草汤。', effects: [{ effect: 'regulate', strength: 'normal' }], days: 30 },
      { name: '发情诱导香', description: '以雄麝与花蕊制成的熏香，令卵方直接进入排卵期并强烈发情。', effects: [{ effect: 'phase', strength: 'normal', stage: '排卵期' }, { effect: 'aphrodisiac', strength: 'normal' }], days: 0.5 },
      { name: '多仔促排草', description: '兽人部落求子用的嫩芽草药，增加单窝排卵数。', effects: [{ effect: 'ovulation', strength: 'normal' }], days: 5 },
      { name: '壮阳固精汤', description: '提高受孕成功率与雄方精力的浓汤。', effects: [{ effect: 'fertility', strength: 'normal' }], days: 7 },
      { name: '双胎根粉', description: '提高同卵多仔机率的珍稀块根粉。', effects: [{ effect: 'twinning', strength: 'normal' }], days: 7 },
      { name: '安胎兽骨汤', description: '富含骨髓与草药的安胎浓汤，护胎防早产。', effects: [{ effect: 'amnion', strength: 'normal' }], days: 14 },
      { name: '催产草根', description: '临盆时嚼服以催动宫缩的草根。', effects: [{ effect: 'induce', strength: 'normal' }], days: 0 },
      { name: '解毒奶草', description: '清掉身上残留药效与发情香气的乳汁草药。', effects: [{ effect: 'cleanse', strength: 'normal' }], days: 0 },
      { name: '落仔苦汁', description: '用于终止妊娠的苦涩草汁。', effects: [{ effect: 'abortifacient', strength: 'normal' }], days: 0 },
    ],
  }),
  definePreset({
    id: 'urban_occult',
    label: '现代都市／灵异怪谈',
    summary: '现代社会表层下的图帕、镜灵、怪谈、异常与都市异能，兼备现代医药与咒物。',
    races: [
      '人类', '图帕', '律灵', '镜灵', '墨灵', '烛灵', '人偶', '影魔',
      '伪人', '电子幽灵', '反迷因体', '高维体', '雪族', '妖狐',
    ],
    derivedTypes: ['妖怪', '血族', '不死', '序列', '器灵', '咒缚'],
    drugs: [
      { name: '短效避孕药', description: '现代药房常备的口服避孕药，规律抑制受孕。', effects: [{ effect: 'pill', strength: 'normal' }], days: 30 },
      { name: '事后避孕药', description: '紧急避孕药片，事后尽快服用。', effects: [{ effect: 'emergency', strength: 'normal' }], days: 0 },
      { name: '调经药', description: '调节内分泌、令经期恢复规律的处方药。', effects: [{ effect: 'regulate', strength: 'normal' }], days: 30 },
      { name: '黄体酮保胎针', description: '医院常规保胎用药，稳定胎盘与胎膜、抑制早产宫缩。', effects: [{ effect: 'amnion', strength: 'normal' }], days: 14 },
      { name: '催产素', description: '产科静脉滴注的宫缩诱导药物，发动分娩。', effects: [{ effect: 'induce', strength: 'normal' }], days: 0 },
      { name: '堕胎药', description: '现代药物流产组合，孕早期最有效。', effects: [{ effect: 'abortifacient', strength: 'normal' }], days: 0 },
      { name: '缘结符水', description: '隐秘神社或怪谈黑市流通的求子符水，大幅提升成孕机率。', effects: [{ effect: 'fertility', strength: 'normal' }], days: 7 },
      { name: '双生咒印', description: '镜面怪谈系的秘术药剂，令胚胎分裂出镜像双胎。', effects: [{ effect: 'twinning', strength: 'normal' }], days: 7 },
      { name: '迷情熏香', description: '都市夜店或秘仪使用的催情熏香，放大情欲与身体敏感度。', effects: [{ effect: 'aphrodisiac', strength: 'normal' }], days: 0.25 },
      { name: '净秽符', description: '化水服下可清掉体内一切药物与怪谈催情效果。', effects: [{ effect: 'cleanse', strength: 'normal' }], days: 0 },
    ],
  }),
  definePreset({
    id: 'scifi_xeno',
    label: '科幻／星际异星',
    summary: '星际联邦、异形寄生、克苏鲁星外眷属、奈米与高维存在，配套高科生医针剂。',
    races: [
      '人类', '灰人', '触手怪', '米戈', '修格斯', '深潜者', '拜亚基', '沙虫族',
      '星繭族', '奈米丛族', '电子幽灵', '核焰族', '菌毒族', '反迷因体', '高维体', '空鲸',
    ],
    derivedTypes: ['星际', '机械', '变异', '序列'],
    drugs: [
      { name: '长效避孕晶片', description: '皮下微针缓释激素，稳定阻断受孕或使精液失活。', effects: [{ effect: 'pill', strength: 'normal' }], days: 30 },
      { name: '紧急阻断针', description: '瞬间中和配子并阻止受精卵着床的纳米阻断剂。', effects: [{ effect: 'emergency', strength: 'normal' }], days: 0 },
      { name: '基因助孕针', description: '跨物种兼容优化针剂，提高配子品质与异种受孕率。', effects: [{ effect: 'fertility', strength: 'strong' }], days: 7 },
      { name: '多卵刺激剂', description: '精准刺激卵巢在单周期释放多枚成熟卵子。', effects: [{ effect: 'ovulation', strength: 'normal' }], days: 5 },
      { name: '胚胎倍增剂', description: '人工诱导受精卵对称裂殖，大幅提高同卵多胎率。', effects: [{ effect: 'twinning', strength: 'normal' }], days: 7 },
      { name: '嵌合诱导剂', description: '软化透明带并诱导多枚胚胎融合为异源嵌合体。', effects: [{ effect: 'chimera', strength: 'normal' }], days: 3 },
      { name: '体细胞配子合成剂', description: '生物工程制剂，令同性卵方可通过卵液完成双母受孕。', effects: [{ effect: 'ovumBond', strength: 'normal' }], days: 1 },
      { name: '神经催情剂', description: '直接作用于边缘系统与末梢神经的高效催情制剂。', effects: [{ effect: 'aphrodisiac', strength: 'normal' }], days: 0.25 },
      { name: '代谢中和剂', description: '广谱生物解毒针，立刻清除体内所有残留生医药效。', effects: [{ effect: 'cleanse', strength: 'normal' }], days: 0 },
      { name: '人工胎盘稳定剂', description: '纳米修护供养界面与胎膜，防止早产与排斥磨损。', effects: [{ effect: 'amnion', strength: 'strong' }], days: 14 },
      { name: '宫缩诱导素', description: '精准启动分娩程序的医疗催产针。', effects: [{ effect: 'induce', strength: 'normal' }], days: 0 },
      { name: '终止妊娠剂', description: '星际医疗标准流产制剂，促使胚胎排出。', effects: [{ effect: 'abortifacient', strength: 'normal' }], days: 0 },
    ],
  }),
  definePreset({
    id: 'oceanic_archipelago',
    label: '海洋／群岛奇幻',
    summary: '深海王国、群岛海妖与鲸豚人鱼生态，配套珍珠、鲛泪与海藻素材药剂。',
    races: [
      '人类', '赛尔克族', '鲸豚族', '赛壬', '企鹅族', '海蛞蝓族', '龟族', '甲壳族',
      '深潜者', '人鱼', '鱼人', '鲛人', '斯库拉', '水母族', '海马族', '棘皮族',
      '蜃族', '灯笼鱼族', '利维亚桑族',
    ],
    derivedTypes: ['神祇', '咒缚'],
    drugs: [
      { name: '海藻避孕膏', description: '以深海苦藻炼制的避孕药膏，温和压抑排卵与精子活性。', effects: [{ effect: 'pill', strength: 'normal' }], days: 30 },
      { name: '事后盐露', description: '事后饮用的高矿海盐药露，阻断受精着床。', effects: [{ effect: 'emergency', strength: 'normal' }], days: 0 },
      { name: '鲛泪安胎珠', description: '鲛人珠粉融水服下，护住胎膜胎盘、稳胎防早产。', effects: [{ effect: 'amnion', strength: 'normal' }], days: 14 },
      { name: '海妖催情露', description: '赛壬与深海腺体调制的芳香药露，情潮汹涌。', effects: [{ effect: 'aphrodisiac', strength: 'normal' }], days: 0.25 },
      { name: '双珠卵黄素', description: '取自双心巨贝的精华，令受精卵更易分裂成双生。', effects: [{ effect: 'twinning', strength: 'normal' }], days: 7 },
      { name: '深海丰饶髓', description: '富含生命力的深海灵髓，提升受孕与卵黄品质。', effects: [{ effect: 'fertility', strength: 'normal' }], days: 7 },
      { name: '潮汐促排露', description: '仿大潮节律的催卵药露，诱发多排卵。', effects: [{ effect: 'ovulation', strength: 'normal' }], days: 5 },
      { name: '珍珠净化泉', description: '洗净体内一切药力与催情毒素的清冽泉露。', effects: [{ effect: 'cleanse', strength: 'normal' }], days: 0 },
      { name: '海神催产露', description: '祈求海潮送子的助产药水，立刻发动产程。', effects: [{ effect: 'induce', strength: 'normal' }], days: 0 },
      { name: '黑潮落胎液', description: '寒性深海毒草炼成的落胎药液。', effects: [{ effect: 'abortifacient', strength: 'normal' }], days: 0 },
    ],
  }),
  definePreset({
    id: 'insect_plant_dungeon',
    label: '虫植／地下城生态',
    summary: '地底巢穴、虫母植娘、蕈菇与宝箱史莱姆生态，配套花粉、蜜露与虫腺药剂。',
    races: [
      '人类', '卓尔', '哥布林', '狗头人', '群居虫人', '独居虫人', '怪虫类', '蜻蛉族', '脉望',
      '阿拉克涅', '百足氏', '双生螳螂', '蝇魔', '炉蚜', '蜚蠊族', '蝎罗氏', '绒虫族',
      '怪植类', '爱那温', '禾灵', '景天族', '怪蕈类', '玛坦戈', '宝箱怪', '史萊姆',
    ],
    derivedTypes: ['变异', '魔导'],
    drugs: [
      { name: '苦藤避孕汁', description: '地底苦藤榨取的避孕汁液，长效抑制受孕。', effects: [{ effect: 'pill', strength: 'normal' }], days: 30 },
      { name: '事后酸浆', description: '事后服用的酸涩果浆，紧急阻止受精与着床。', effects: [{ effect: 'emergency', strength: 'normal' }], days: 0 },
      { name: '虫母催卵蜜', description: '蜂王与虫母分泌的高营养蜜露，同时促排卵并大幅助孕。', effects: [{ effect: 'ovulation', strength: 'normal' }, { effect: 'fertility', strength: 'normal' }], days: 5 },
      { name: '孢子分裂囊', description: '刺激胚胎连续分裂增殖的活性菌囊。', effects: [{ effect: 'twinning', strength: 'strong' }], days: 7 },
      { name: '共生嵌合浆', description: '令不同来源的胚体融合成嵌合体的共生黏浆。', effects: [{ effect: 'chimera', strength: 'normal' }], days: 3 },
      { name: '百花催情粉', description: '爱那温与魔花散播的甜腻花粉，强烈催情并放大快感。', effects: [{ effect: 'aphrodisiac', strength: 'strong' }], days: 0.25 },
      { name: '花蕊融卵蜜', description: '植物雌雄同株的授粉秘蜜，令同性卵方彼此受孕。', effects: [{ effect: 'ovumBond', strength: 'normal' }], days: 1 },
      { name: '藤蔓固膜露', description: '韧性十足的灵植树露，加固胎膜胎盘防早产。', effects: [{ effect: 'amnion', strength: 'normal' }], days: 14 },
      { name: '净化树汁', description: '中和花粉、虫毒与一切生殖药效的清甜树汁。', effects: [{ effect: 'cleanse', strength: 'normal' }], days: 0 },
      { name: '催产腺液', description: '促使宿主或母体立即发动产卵／分娩的虫腺分泌物。', effects: [{ effect: 'induce', strength: 'normal' }], days: 0 },
      { name: '枯萎落胎孢', description: '令胚胎停止发育并排出的枯萎孢子粉。', effects: [{ effect: 'abortifacient', strength: 'normal' }], days: 0 },
    ],
  }),
  definePreset({
    id: 'human_derived_abo',
    label: '仅人类＋衍生（现代／ABO）',
    summary: '人类社会叠加 ABO、哨兵向导、血族、异能等衍生设定，配套抑制剂与发情诱导剂。',
    races: ['人类'],
    derivedTypes: ['序列', '血族', '魔导', '修炼', '变异', '兽化'],
    drugs: [
      { name: '短效避孕药', description: '每日服用的现代避孕药，抑制排卵或使精液失活。', effects: [{ effect: 'pill', strength: 'normal' }], days: 30 },
      { name: '事后避孕药', description: '无保护性行为后尽快服用的紧急避孕药。', effects: [{ effect: 'emergency', strength: 'normal' }], days: 0 },
      { name: '抑制剂', description: 'ABO／序列常备针剂或口服药，稳定周期并抑制受孕。', effects: [{ effect: 'pill', strength: 'normal' }, { effect: 'regulate', strength: 'normal' }], days: 30 },
      { name: '发情／易感诱导剂', description: '打破抑制、强行拉入排卵发情并放大信息素与情欲反应的强效药剂。', effects: [{ effect: 'phase', strength: 'normal', stage: '排卵期' }, { effect: 'aphrodisiac', strength: 'normal' }], days: 0.5 },
      { name: '促排卵药', description: '生殖科排卵诱导药物，增加单周期排卵数。', effects: [{ effect: 'ovulation', strength: 'normal' }], days: 5 },
      { name: '信息素中和剂', description: '快速清除体内残留的诱导剂、抑制剂与催情药效。', effects: [{ effect: 'cleanse', strength: 'normal' }], days: 0 },
      { name: '黄体酮保胎针', description: '临床安胎药物，护住胎盘胎膜、抑制早产宫缩。', effects: [{ effect: 'amnion', strength: 'normal' }], days: 14 },
      { name: '催产素', description: '促使子宫规律收缩、发动分娩的产科药物。', effects: [{ effect: 'induce', strength: 'normal' }], days: 0 },
      { name: '堕胎药', description: '现代药物流产组合，用于终止妊娠。', effects: [{ effect: 'abortifacient', strength: 'normal' }], days: 0 },
      { name: '增重营养剂', description: '高热能医疗营养补剂，增重并在孕期滋养胎儿。', effects: [{ effect: 'gain', strength: 'normal' }], days: 30 },
      { name: '减重代餐药', description: '抑制食欲的减重制剂，孕期会同步减缓胎重增长。', effects: [{ effect: 'lose', strength: 'normal' }], days: 30 },
    ],
  }),
]);

const PRESET_MAP = Object.freeze(Object.fromEntries(WORLD_PRESETS.map((preset) => [preset.id, preset])));

export function getWorldPreset(id) {
  return PRESET_MAP[String(id || '').trim()] || null;
}

/**
 * 把世界观预设套用到提示词名录（raceCatalogSelection）。
 * - mode === 'replace'：覆盖为该预设的种族与衍生清单
 * - mode === 'append'：保留现有勾选（含自订物种），追加该预设的种族与衍生并去重
 */
export function applyRaceCatalogPreset(currentSelection, presetId, { mode = 'replace' } = {}) {
  const preset = getWorldPreset(presetId);
  if (!preset) return null;
  const presetRaces = preset.races.map((r) => canonicalizeRaceName(r)).filter((r) => BUILTIN_RACE_SET.has(r));
  const presetDerived = preset.derivedTypes.map((d) => canonicalizeDerivedTypeName(d)).filter((d) => BUILTIN_DERIVED_SET.has(d));
  if (mode !== 'append') {
    return {
      version: RACE_CATALOG_SELECTION_VERSION,
      races: [...new Set(presetRaces)],
      derivedTypes: [...new Set(presetDerived)],
    };
  }
  const base = normalizeRaceCatalogSelection(currentSelection) || {
    version: RACE_CATALOG_SELECTION_VERSION,
    races: [],
    derivedTypes: [],
  };
  return {
    version: RACE_CATALOG_SELECTION_VERSION,
    races: [...new Set([...base.races, ...presetRaces])],
    derivedTypes: [...new Set([...base.derivedTypes, ...presetDerived])],
  };
}

/**
 * 把世界观预设套用到药物名录（drugCatalog）。
 * - mode === 'replace'：覆盖为该预设的配套药单
 * - mode === 'append'：保留现有药单并追加该预设中尚未同名的药物
 */
export function applyDrugCatalogPreset(currentCatalog, presetId, { mode = 'replace' } = {}) {
  const preset = getWorldPreset(presetId);
  if (!preset) return null;
  const incoming = normalizeDrugCatalog(preset.drugs);
  if (mode !== 'append') return incoming;
  const base = normalizeDrugCatalog(currentCatalog);
  return normalizeDrugCatalog([...base, ...incoming]);
}
