// 世界观预设快捷（1.7.4／199 族扩编）：13 组经典题材的「种族名录＋衍生类型＋配套药单」一键配置。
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
import { normalizeReproductiveSettings } from './reproductive.js';

export const PRESET_REPRODUCTIVE_KEYS = Object.freeze([
  'condomCapacity',
  'condomReliability',
  'ovulationExtraEggsMax',
  'twinningMaxMultiplier',
  'chimeraMaxMultiplier',
  'selfTestLevel',
]);

const BUILTIN_RACE_SET = new Set(ALL_BUILTIN_RACES);
const BUILTIN_DERIVED_SET = new Set(DERIVED_TYPE_RACES);

const freezeDrug = (drug) => Object.freeze({
  ...drug,
  effects: Object.freeze(drug.effects.map((entry) => Object.freeze({ ...entry }))),
});

const freezeReproductive = (raw = {}) => {
  const normalized = normalizeReproductiveSettings(raw);
  return Object.freeze(Object.fromEntries(PRESET_REPRODUCTIVE_KEYS.map((key) => [key, normalized[key]])));
};

const definePreset = ({ id, label, summary, races, derivedTypes, drugs, reproductiveSettings, realisticWorld = false, reproductiveDrugs = true }) => Object.freeze({
  id,
  label,
  summary,
  realisticWorld: realisticWorld === true,
  reproductiveDrugs: reproductiveDrugs !== false,
  races: Object.freeze([...races]),
  derivedTypes: Object.freeze([...derivedTypes]),
  drugs: Object.freeze(drugs.map(freezeDrug)),
  reproductiveSettings: freezeReproductive(reproductiveSettings),
});

export const WORLD_PRESETS = Object.freeze([
  definePreset({
    id: 'realistic_modern',
    label: '现代写实／纯人类',
    summary: '纯人类现代日常与医疗设定：套用时自动开启写实世界（精简提示词、族谱改人生阶段图示），并配套纯写实临床药单。',
    realisticWorld: true,
    reproductiveSettings: { condomCapacity: 50, condomReliability: 0.98, ovulationExtraEggsMax: 2, twinningMaxMultiplier: 1, chimeraMaxMultiplier: 1, selfTestLevel: 2 },
    races: ['人类'],
    derivedTypes: [],
    drugs: [
      { name: '短效避孕药', description: '每日服用的现代口服避孕药，规律抑制排卵或使精液失活。', effects: [{ effect: 'pill', strength: 'normal' }], days: 30 },
      { name: '事后避孕药', description: '无保护性行为后尽快服用的紧急避孕药片。', effects: [{ effect: 'emergency', strength: 'normal' }], days: 0, reliability: 0.85 },
      { name: '调经药', description: '调节内分泌、令经期恢复规律的妇科处方药。', effects: [{ effect: 'regulate', strength: 'normal' }], days: 30 },
      { name: '促排卵药', description: '生殖医学科常用促排药物，增加单周期排卵数。', effects: [{ effect: 'ovulation', strength: 'normal' }], days: 5, reliability: 0.85 },
      { name: '黄体酮保胎针', description: '临床常规保胎用药，稳定胎盘与胎膜、抑制早产宫缩。', effects: [{ effect: 'amnion', strength: 'normal' }], days: 14, reliability: 0.85 },
      { name: '催产素', description: '产科静脉滴注的宫缩诱导药物，促使规律宫缩发动分娩。', effects: [{ effect: 'induce', strength: 'normal' }], days: 0 },
      { name: '堕胎药', description: '现代药物流产组合，孕早期最有效。', effects: [{ effect: 'abortifacient', strength: 'normal' }], days: 0 },
      { name: '情趣助兴剂', description: '提升情欲反应与身体敏感度的现代情趣催情制剂。', effects: [{ effect: 'aphrodisiac', strength: 'light' }], days: 0.25, reliability: 0.45 },
      { name: '孕期营养补剂', description: '高热能医疗营养补剂，帮助增重并在孕期滋养胎儿。', effects: [{ effect: 'gain', strength: 'normal' }], days: 30 },
      { name: '减重代餐药', description: '抑制食欲的体重管理制剂，孕期会同步减缓胎重增长。', effects: [{ effect: 'lose', strength: 'normal' }], days: 30, reliability: 0.85 },
    ],
  }),
  definePreset({
    id: 'realistic_historical',
    label: '古代写实／历史剧',
    summary: '纯人类古代与历史剧设定：开启写实世界、关闭生殖药物并清空药单（无保险套与有效避孕药），坊间偏方与求子汤药全属故事人物的迷信心理安慰，不具实际生理药效。',
    realisticWorld: true,
    reproductiveDrugs: false,
    reproductiveSettings: { condomCapacity: 0, condomReliability: 0, ovulationExtraEggsMax: 0, twinningMaxMultiplier: 1, chimeraMaxMultiplier: 1, selfTestLevel: 0 },
    races: ['人类'],
    derivedTypes: [],
    drugs: [],
  }),
  definePreset({
    id: 'western_fantasy',
    label: '王道西幻',
    summary: '剑与魔法、教会与地城：经典奇幻亚人、龙族与幻兽；教会垄断正统祝孕保胎圣药，避孕与落胎仅能靠女巫黑市私酿。',
    reproductiveSettings: { condomCapacity: 35, condomReliability: 0.65, ovulationExtraEggsMax: 3, twinningMaxMultiplier: 4, chimeraMaxMultiplier: 5, selfTestLevel: 1 },
    races: [
      '人类', '精灵', '卓尔', '矮人', '半身人', '侏儒', '兽耳族', '翼人', '米诺陶族', '萨堤尔族', '半人马', '半人鹿',
      '豕族', '哥布林', '欧克', '巨人', '独眼族', '巨魔', '地狱犬', '魔族', '媚魔', '夢魔', '树妖', '曼德拉草',
      '西方龙', '海德拉', '狮鹫', '奇美拉', '斯芬克斯', '阿米特', '枭熊', '鸡蛇族', '穹鹏族', '独角兽', '天马', '凯尔派', '独角兔', '卡邦克尔',
      '巴洛美兹', '摩羯', '圣甲虫', '天使', '恶魔', '聂法雷姆', '幽魂', '元素灵', '石像鬼', '宝石人', '烧瓶小人', '灯神', '史萊姆',
    ],
    derivedTypes: ['魔导', '不死', '血族', '兽化', '咒缚'],
    drugs: [
      { name: '神殿丰饶圣水', description: '教会垄断的祝孕圣药：大幅提高卵子品质与受孕机率，精方饮下则精力倍增。', effects: [{ effect: 'fertility', strength: 'strong' }], days: 7 },
      { name: '教廷多子圣露', description: '教会祈子秘仪所赐圣露，强效刺激卵巢在本轮排出多枚成熟卵子。', effects: [{ effect: 'ovulation', strength: 'strong' }], days: 5, reliability: 0.95 },
      { name: '圣殿双生祝油', description: '教会为王公贵族祈求双胎所用的祝圣香油，提高同卵多胞胎机率。', effects: [{ effect: 'twinning', strength: 'normal' }], days: 7, reliability: 0.75 },
      { name: '教会护胎圣膏', description: '神殿专控的高阶安胎圣膏，强力修护羊膜与胎盘、压制早产宫缩。', effects: [{ effect: 'amnion', strength: 'strong' }], days: 14 },
      { name: '祈生圣水', description: '教会产婆专用的催产圣水，强效催动足月或近足月母体临盆。', effects: [{ effect: 'induce', strength: 'strong' }], days: 0 },
      { name: '神殿净化圣水', description: '教会掌控的净化圣水，驱散体内残留的一切药效、催情与魔药影响。', effects: [{ effect: 'cleanse', strength: 'normal' }], days: 0 },
      { name: '圣殿养胎蜜露', description: '教会发放的孕期滋补蜜露，温补母体增重并促进胎重增长。', effects: [{ effect: 'gain', strength: 'normal' }], days: 30 },
      { name: '女巫月光避孕茶', description: '教会明禁避孕后流传于暗巷的女巫私酿，药效偏短且需隐秘取得。', effects: [{ effect: 'pill', strength: 'normal' }], days: 14, reliability: 0.75 },
      { name: '黑市事后苦露', description: '地下药师暗售的事后草药苦露，药力偏弱，需在事后尽快服下。', effects: [{ effect: 'emergency', strength: 'normal' }], days: 0, reliability: 0.5 },
      { name: '暗巷落胎苦汤', description: '教会严禁的地下堕胎苦药，成功率低且伤身，孕期越晚越难奏效。', effects: [{ effect: 'abortifacient', strength: 'light' }], days: 0, reliability: 0.75 },
      { name: '魅魔私酿香露', description: '黑市暗售的淡紫色催情魔药：女方对刺激格外敏感，男方迅速重振精力。', effects: [{ effect: 'aphrodisiac', strength: 'normal' }], days: 0.25, reliability: 0.85 },
    ],
  }),
  definePreset({
    id: 'monster_girl',
    label: '日系魔物娘／异世界',
    summary: '多族共居的冒险者公会与魔物娘生态，含奇美拉嵌合与百合融卵素材。',
    reproductiveSettings: { condomCapacity: 50, condomReliability: 0.85, ovulationExtraEggsMax: 4, twinningMaxMultiplier: 4, chimeraMaxMultiplier: 6, selfTestLevel: 1 },
    races: [
      '人类', '独眼族', '侏儒', '兽耳族', '翼人', '米诺陶族', '萨堤尔族', '半人马', '半人鹿', '半人驼', '豕族', '鬣狗族', '尼米亚族', '地狱犬',
      '鸟族', '陆行鸟', '蜂鸟', '爱那温', '树妖', '曼德拉草', '巴洛美兹', '蜥蜴人', '鳄族', '阿拉克涅', '百足氏', '蚊魔', '足具虫族',
      '人鱼', '鲛人', '斯库拉', '卡律布狄斯', '单卡拉比族', '海蝶族', '蛇人', '梅杜莎', '双生螳螂',
      '史萊姆', '魔像', '活体铠甲', '杜拉罕', '幽魂', '妖精', '宁芙', '媚魔', '聂法雷姆', '西方龙', '奇美拉', '鸡蛇族', '摩羯', '独角兽', '天马', '凯尔派', '独角兔', '卡邦克尔',
    ],
    derivedTypes: ['魔导', '血族', '兽化'],
    drugs: [
      { name: '史莱姆避孕凝胶', description: '由温和凝胶提炼的避孕药剂，长效阻断受孕。', effects: [{ effect: 'pill', strength: 'normal' }], days: 30, reliability: 0.95 },
      { name: '事后解孕水', description: '冒险者常备的紧急避孕药水，须在事后尽快服下。', effects: [{ effect: 'emergency', strength: 'normal' }], days: 0, reliability: 0.75 },
      { name: '魔物排卵蜜', description: '掺入魔素花蜜的甜稠药浆，诱发本轮额外排卵。', effects: [{ effect: 'ovulation', strength: 'normal' }], days: 5, reliability: 0.9 },
      { name: '精灵丰饶露', description: '提升受孕率与配子活力的生命之露，对跨种族繁衍尤为有效。', effects: [{ effect: 'fertility', strength: 'normal' }], days: 7, reliability: 0.95 },
      { name: '双生魔实', description: '双核魔树的果实精华，大幅提高同卵分裂机率。', effects: [{ effect: 'twinning', strength: 'normal' }], days: 7, reliability: 0.75 },
      { name: '奇美拉嵌合药', description: '以合成兽秘术调制的药剂，促使同池多颗胚胎融合成嵌合体。', effects: [{ effect: 'chimera', strength: 'normal' }], days: 3, reliability: 0.65 },
      { name: '百合融卵蜜', description: '令服药卵方暂时获得卵液交合能力，可让另一位卵方怀上两人的孩子。', effects: [{ effect: 'ovumBond', strength: 'normal' }], days: 1, reliability: 0.8 },
      { name: '发情催情露', description: '萃取自曼德拉与魔花的浓烈催情药，令感官与契合暴涨。', effects: [{ effect: 'aphrodisiac', strength: 'normal' }], days: 0.25, reliability: 0.9 },
      { name: '净化史莱姆液', description: '清澈的中和凝胶，一口清掉身上所有生效中的药效。', effects: [{ effect: 'cleanse', strength: 'normal' }], days: 0 },
      { name: '安胎魔膏', description: '温润的安胎药膏，修护胎膜与胎盘、压下早产宫缩。', effects: [{ effect: 'amnion', strength: 'normal' }], days: 14 },
      { name: '孕期滋补魔乳', description: '魔物牧场特酿的浓稠营养乳，滋养母体与胎儿一同增重。', effects: [{ effect: 'gain', strength: 'normal' }], days: 30 },
      { name: '催产药', description: '助产婆使用的催产药水，推动产程立即发动。', effects: [{ effect: 'induce', strength: 'normal' }], days: 0 },
      { name: '堕胎草药', description: '强效落胎煎药，可用于终止妊娠。', effects: [{ effect: 'abortifacient', strength: 'strong' }], days: 0, reliability: 0.9 },
    ],
  }),
  definePreset({
    id: 'eastern_xianxia',
    label: '东方仙侠／妖怪',
    summary: '修真宗门、百鬼夜行与山海神兽，配套丹药、符水与灵果秘方。',
    reproductiveSettings: { condomCapacity: 35, condomReliability: 0.6, ovulationExtraEggsMax: 3, twinningMaxMultiplier: 4, chimeraMaxMultiplier: 5, selfTestLevel: 1 },
    races: [
      '人类', '三目族', '阿修罗', '妖狐', '貓又', '狛犬', '镰鼬', '化狸', '夜叉', '雪族', '夢貘', '月兔', '山魈', '长生民',
      '仙鹤', '天狗', '穹鹏族', '八咫乌', '脉望', '蜾捻族', '河童', '蜃族', '华根蕴果', '太岁', '幽魂', '布妖',
      '东方龙', '羽蛇', '麒麟', '凤凰', '白泽', '帝江', '鵺', '貔貅', '獬豸', '金蝉族', '墨灵', '镜灵',
    ],
    derivedTypes: ['修炼', '妖怪', '神祇', '器灵', '咒缚'],
    drugs: [
      { name: '避子汤', description: '江湖与宗门常备的草药避孕煎汤，连服压住排卵与精元活性。', effects: [{ effect: 'pill', strength: 'normal' }], days: 30, reliability: 0.85 },
      { name: '事后寒凉散', description: '房事后急服的寒性药散，阻断精卵成胎。', effects: [{ effect: 'emergency', strength: 'normal' }], days: 0, reliability: 0.6 },
      { name: '洗髓净灵丹', description: '清脉化毒的灵丹，瞬间化解体内所有丹药与催情药力。', effects: [{ effect: 'cleanse', strength: 'normal' }], days: 0 },
      { name: '孕灵丹', description: '蕴含生机灵气的助孕灵丹，温养胞宫并大幅提高受孕机率。', effects: [{ effect: 'fertility', strength: 'normal' }], days: 7, reliability: 0.95 },
      { name: '多子灵果', description: '采自灵脉的朱红灵果，服之令本轮多排灵卵。', effects: [{ effect: 'ovulation', strength: 'normal' }], days: 5, reliability: 0.8 },
      { name: '双生莲子', description: '并蒂仙莲所结莲子，能令一胎分作同卵双生。', effects: [{ effect: 'twinning', strength: 'normal' }], days: 7, reliability: 0.65 },
      { name: '阴阳融卵丹', description: '取子母河水与阴阳灵药炼成，令女子可与同性交合融卵成孕。', effects: [{ effect: 'ovumBond', strength: 'normal' }], days: 1, reliability: 0.75 },
      { name: '合欢散', description: '药性炽烈的催情香散，情欲高涨、精元回涌。', effects: [{ effect: 'aphrodisiac', strength: 'normal' }], days: 0.25, reliability: 0.9 },
      { name: '固元安胎丹', description: '稳固胎气与胎盘的珍贵丹药，防滑胎早产。', effects: [{ effect: 'amnion', strength: 'normal' }], days: 14 },
      { name: '培元养胎糕', description: '灵谷与参茸炼制的温补灵点，助母体增重养胎。', effects: [{ effect: 'gain', strength: 'normal' }], days: 30 },
      { name: '轻身辟谷丹', description: '清减浊气的修真丹药，减重并略缓胎重疯长。', effects: [{ effect: 'lose', strength: 'normal' }], days: 30, reliability: 0.9 },
      { name: '催生符水', description: '产婆化符入水供产妇饮下，即刻催动临盆。', effects: [{ effect: 'induce', strength: 'normal' }], days: 0, reliability: 0.85 },
      { name: '红花落胎汤', description: '以藏红花与麝香煎制的落胎汤药，用于打胎。', effects: [{ effect: 'abortifacient', strength: 'normal' }], days: 0, reliability: 0.8 },
    ],
  }),
  definePreset({
    id: 'furry_beastfolk',
    label: '福瑞／兽人世界',
    summary: '全动物亚人生态与季节性发情文化，配套抑情、发情诱导与多仔草药。',
    reproductiveSettings: { condomCapacity: 55, condomReliability: 0.75, ovulationExtraEggsMax: 3, twinningMaxMultiplier: 3, chimeraMaxMultiplier: 3, selfTestLevel: 1 },
    races: [
      '兽耳族', '鬣狗族', '米诺陶族', '萨堤尔族', '半人驼', '乌尔萨', '袋兽族', '赛尔克族',
      '洪兽族', '尼米亚族', '鲸豚族', '豕族', '棘甲族', '啮齿族', '河狸族', '沙番族', '树懒族', '臭鼬族', '月兔', '独角兔', '卡玛佐兹',
      '原兽族', '鸟族', '夜枭', '陆行鸟', '企鹅族', '蜂鸟', '杜鹃族', '冢雉族', '本耶普',
      '蜥蜴人', '鳄族', '蛇人', '龟族', '避役族', '蛙族', '蝾螈族', '狗头人',
    ],
    derivedTypes: ['兽化', '序列'],
    drugs: [
      { name: '抑情避孕草', description: '压下发情冲动并抑制受孕的苦香草药。', effects: [{ effect: 'pill', strength: 'normal' }], days: 30, reliability: 0.82 },
      { name: '事后苦根', description: '交配后嚼服的野生苦根，紧急避孕。', effects: [{ effect: 'emergency', strength: 'normal' }], days: 0, reliability: 0.6 },
      { name: '调经暖身汤', description: '调理发情周期与气血的温补草汤。', effects: [{ effect: 'regulate', strength: 'normal' }], days: 30, reliability: 0.85 },
      { name: '发情诱导香', description: '以雄麝与花蕊制成的熏香，令卵方直接进入排卵期并强烈发情。', effects: [{ effect: 'phase', strength: 'normal', stage: '排卵期' }, { effect: 'aphrodisiac', strength: 'normal' }], days: 0.5, reliability: 0.9 },
      { name: '多仔促排草', description: '兽人部落求子用的嫩芽草药，增加单窝排卵数。', effects: [{ effect: 'ovulation', strength: 'normal' }], days: 5, reliability: 0.8 },
      { name: '壮阳固精汤', description: '提高受孕成功率与雄方精力的浓汤。', effects: [{ effect: 'fertility', strength: 'normal' }], days: 7, reliability: 0.85 },
      { name: '双胎根粉', description: '提高同卵多仔机率的珍稀块根粉。', effects: [{ effect: 'twinning', strength: 'normal' }], days: 7, reliability: 0.55 },
      { name: '安胎兽骨汤', description: '富含骨髓与草药的安胎浓汤，护胎防早产。', effects: [{ effect: 'amnion', strength: 'normal' }], days: 14, reliability: 0.9 },
      { name: '备冬育仔膏', description: '高脂坚果与蜂蜜熬成的营养膏，助母体蓄脂并滋养腹中幼仔。', effects: [{ effect: 'gain', strength: 'normal' }], days: 30 },
      { name: '催产草根', description: '临盆时嚼服以催动宫缩的草根。', effects: [{ effect: 'induce', strength: 'normal' }], days: 0, reliability: 0.85 },
      { name: '解毒奶草', description: '清掉身上残留药效与发情香气的乳汁草药。', effects: [{ effect: 'cleanse', strength: 'normal' }], days: 0 },
      { name: '落仔苦汁', description: '用于终止妊娠的苦涩草汁。', effects: [{ effect: 'abortifacient', strength: 'normal' }], days: 0, reliability: 0.8 },
    ],
  }),
  definePreset({
    id: 'urban_occult',
    label: '现代都市／灵异怪谈',
    summary: '现代社会表层下的图帕、镜灵、怪谈、异常与都市异能，兼备现代医药与咒物。',
    reproductiveSettings: { condomCapacity: 50, condomReliability: 0.95, ovulationExtraEggsMax: 2, twinningMaxMultiplier: 3, chimeraMaxMultiplier: 4, selfTestLevel: 2 },
    races: [
      '人类', '三目族', '图帕', '律灵', '镜灵', '墨灵', '烛灵', '人偶', '烧瓶小人', '影魔',
      '伪人', '幽魂', '布妖', '电子幽灵', '星之彩', '反迷因体', '高维体', '廷达洛斯猎犬', '飞棍', '太岁', '眼魔', '单卡拉比族', '凯尔派', '本耶普', '雪族', '妖狐', '狛犬',
    ],
    derivedTypes: ['妖怪', '血族', '不死', '序列', '器灵', '咒缚'],
    drugs: [
      { name: '短效避孕药', description: '现代药房常备的口服避孕药，规律抑制受孕。', effects: [{ effect: 'pill', strength: 'normal' }], days: 30, reliability: 0.98 },
      { name: '事后避孕药', description: '紧急避孕药片，事后尽快服用。', effects: [{ effect: 'emergency', strength: 'normal' }], days: 0, reliability: 0.85 },
      { name: '调经药', description: '调节内分泌、令经期恢复规律的处方药。', effects: [{ effect: 'regulate', strength: 'normal' }], days: 30 },
      { name: '生殖科促排药', description: '医院或秘仪流通的促排卵药片，增加单周期成熟卵数。', effects: [{ effect: 'ovulation', strength: 'normal' }], days: 5, reliability: 0.85 },
      { name: '黄体酮保胎针', description: '医院常规保胎用药，稳定胎盘与胎膜、抑制早产宫缩。', effects: [{ effect: 'amnion', strength: 'normal' }], days: 14, reliability: 0.85 },
      { name: '催产素', description: '产科静脉滴注的宫缩诱导药物，发动分娩。', effects: [{ effect: 'induce', strength: 'normal' }], days: 0 },
      { name: '堕胎药', description: '现代药物流产组合，孕早期最有效。', effects: [{ effect: 'abortifacient', strength: 'normal' }], days: 0 },
      { name: '缘结符水', description: '隐秘神社或怪谈黑市流通的求子符水，大幅提升成孕机率。', effects: [{ effect: 'fertility', strength: 'normal' }], days: 7, reliability: 0.55 },
      { name: '双生咒印', description: '镜面怪谈系的秘术药剂，令胚胎分裂出镜像双胎。', effects: [{ effect: 'twinning', strength: 'normal' }], days: 7, reliability: 0.45 },
      { name: '迷情熏香', description: '都市夜店或秘仪使用的催情熏香，放大情欲与身体敏感度。', effects: [{ effect: 'aphrodisiac', strength: 'normal' }], days: 0.25, reliability: 0.7 },
      { name: '净秽符', description: '化水服下可清掉体内一切药物与怪谈催情效果。', effects: [{ effect: 'cleanse', strength: 'normal' }], days: 0 },
    ],
  }),
  definePreset({
    id: 'scifi_xeno',
    label: '科幻／星际异星',
    summary: '星际联邦、异形寄生、克苏鲁星外眷属、奈米与高维存在，配套高科生医针剂。',
    reproductiveSettings: { condomCapacity: 80, condomReliability: 0.99, ovulationExtraEggsMax: 4, twinningMaxMultiplier: 5, chimeraMaxMultiplier: 8, selfTestLevel: 2 },
    races: [
      '人类', '灰人', '触手怪', '米戈', '修格斯', '深潜者', '拜亚基', '伊斯族', '黑森幼体', '飞天水螅', '星之彩', '廷达洛斯猎犬', '眼魔', '长生民',
      '沙虫族', '飞棍', '星繭族', '奈米丛族', '电子幽灵', '宝石人', '核焰族', '菌毒族', '反迷因体', '高维体', '空鲸',
    ],
    derivedTypes: ['星际', '机械', '变异', '序列'],
    drugs: [
      { name: '长效避孕晶片', description: '皮下微针缓释激素，稳定阻断受孕或使精液失活。', effects: [{ effect: 'pill', strength: 'normal' }], days: 30, reliability: 0.995 },
      { name: '紧急阻断针', description: '瞬间中和配子并阻止受精卵着床的纳米阻断剂。', effects: [{ effect: 'emergency', strength: 'normal' }], days: 0, reliability: 0.95 },
      { name: '基因助孕针', description: '跨物种兼容优化针剂，提高配子品质与异种受孕率。', effects: [{ effect: 'fertility', strength: 'strong' }], days: 7, reliability: 0.95 },
      { name: '多卵刺激剂', description: '精准刺激卵巢在单周期释放多枚成熟卵子。', effects: [{ effect: 'ovulation', strength: 'normal' }], days: 5, reliability: 0.95 },
      { name: '胚胎倍增剂', description: '人工诱导受精卵对称裂殖，大幅提高同卵多胎率。', effects: [{ effect: 'twinning', strength: 'normal' }], days: 7, reliability: 0.9 },
      { name: '嵌合诱导剂', description: '软化透明带并诱导多枚胚胎融合为异源嵌合体。', effects: [{ effect: 'chimera', strength: 'normal' }], days: 3, reliability: 0.85 },
      { name: '体细胞配子合成剂', description: '生物工程制剂，令同性卵方可通过卵液完成双母受孕。', effects: [{ effect: 'ovumBond', strength: 'normal' }], days: 1, reliability: 0.95 },
      { name: '神经催情剂', description: '直接作用于边缘系统与末梢神经的高效催情制剂。', effects: [{ effect: 'aphrodisiac', strength: 'normal' }], days: 0.25, reliability: 0.95 },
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
    reproductiveSettings: { condomCapacity: 40, condomReliability: 0.65, ovulationExtraEggsMax: 3, twinningMaxMultiplier: 4, chimeraMaxMultiplier: 5, selfTestLevel: 1 },
    races: [
      '人类', '赛尔克族', '鲸豚族', '河狸族', '赛壬', '企鹅族', '海蛞蝓族', '海蝶族', '阳螺', '龟族', '鳄族', '虾蟹族', '鲎族', '足具虫族',
      '深潜者', '人鱼', '鱼人', '鲛人', '腔棘鱼', '怪鱼类', '斯库拉', '卡律布狄斯', '水母族', '海马族', '棘皮族', '单卡拉比族',
      '蜃族', '灯笼鱼族', '渊蛟族', '摩羯', '凯尔派', '本耶普', '宁芙', '蛙族', '蝾螈族', '曼德拉草',
    ],
    derivedTypes: ['神祇', '咒缚'],
    drugs: [
      { name: '海藻避孕膏', description: '以深海苦藻炼制的避孕药膏，温和压抑排卵与精子活性。', effects: [{ effect: 'pill', strength: 'normal' }], days: 30, reliability: 0.85 },
      { name: '事后盐露', description: '事后饮用的高矿海盐药露，阻断受精着床。', effects: [{ effect: 'emergency', strength: 'normal' }], days: 0, reliability: 0.65 },
      { name: '鲛泪安胎珠', description: '鲛人珠粉融水服下，护住胎膜胎盘、稳胎防早产。', effects: [{ effect: 'amnion', strength: 'normal' }], days: 14, reliability: 0.95 },
      { name: '海妖催情露', description: '赛壬与深海腺体调制的芳香药露，情潮汹涌。', effects: [{ effect: 'aphrodisiac', strength: 'normal' }], days: 0.25, reliability: 0.9 },
      { name: '双珠卵黄素', description: '取自双心巨贝的精华，令受精卵更易分裂成双生。', effects: [{ effect: 'twinning', strength: 'normal' }], days: 7, reliability: 0.7 },
      { name: '深海丰饶髓', description: '富含生命力的深海灵髓，提升受孕与卵黄品质。', effects: [{ effect: 'fertility', strength: 'normal' }], days: 7, reliability: 0.9 },
      { name: '潮汐促排露', description: '仿大潮节律的催卵药露，诱发多排卵。', effects: [{ effect: 'ovulation', strength: 'normal' }], days: 5, reliability: 0.75 },
      { name: '珍珠净化泉', description: '洗净体内一切药力与催情毒素的清冽泉露。', effects: [{ effect: 'cleanse', strength: 'normal' }], days: 0 },
      { name: '海神催产露', description: '祈求海潮送子的助产药水，立刻发动产程。', effects: [{ effect: 'induce', strength: 'normal' }], days: 0, reliability: 0.9 },
      { name: '黑潮落胎液', description: '寒性深海毒草炼成的落胎药液。', effects: [{ effect: 'abortifacient', strength: 'normal' }], days: 0, reliability: 0.85 },
    ],
  }),
  definePreset({
    id: 'insect_plant_dungeon',
    label: '虫植／地下城生态',
    summary: '地底巢穴、虫母植娘、蕈菇与宝箱史莱姆生态，配套花粉、蜜露与虫腺药剂。',
    reproductiveSettings: { condomCapacity: 0, condomReliability: 0, ovulationExtraEggsMax: 5, twinningMaxMultiplier: 6, chimeraMaxMultiplier: 7, selfTestLevel: 0 },
    races: [
      '人类', '卓尔', '哥布林', '狗头人', '群居虫人', '独居虫人', '怪虫类', '蜻蛉族', '脉望', '蚊魔', '蝗魔', '树妖', '寄木族', '蜾捻族', '圣甲虫', '足具虫族', '蚯蚓族',
      '阿拉克涅', '百足氏', '双生螳螂', '蝇魔', '炉蚜', '蜚蠊族', '蝎罗氏', '绒虫族', '阳螺', '布妖',
      '怪植类', '爱那温', '曼德拉草', '禾灵', '景天族', '巴洛美兹', '怪蕈类', '玛坦戈', '太岁', '黑森幼体', '宝箱怪', '史萊姆',
    ],
    derivedTypes: ['变异', '魔导'],
    drugs: [
      { name: '苦藤避孕汁', description: '地底苦藤榨取的避孕汁液，长效抑制受孕。', effects: [{ effect: 'pill', strength: 'normal' }], days: 30, reliability: 0.78 },
      { name: '事后酸浆', description: '事后服用的酸涩果浆，紧急阻止受精与着床。', effects: [{ effect: 'emergency', strength: 'normal' }], days: 0, reliability: 0.55 },
      { name: '虫母催卵蜜', description: '蜂王与虫母分泌的高营养蜜露，同时促排卵并大幅助孕。', effects: [{ effect: 'ovulation', strength: 'normal' }, { effect: 'fertility', strength: 'normal' }], days: 5, reliability: 0.95 },
      { name: '孢子分裂囊', description: '刺激胚胎连续分裂增殖的活性菌囊。', effects: [{ effect: 'twinning', strength: 'strong' }], days: 7, reliability: 0.8 },
      { name: '共生嵌合浆', description: '令不同来源的胚体融合成嵌合体的共生黏浆。', effects: [{ effect: 'chimera', strength: 'normal' }], days: 3, reliability: 0.7 },
      { name: '百花催情粉', description: '爱那温与魔花散播的甜腻花粉，强烈催情并放大快感。', effects: [{ effect: 'aphrodisiac', strength: 'strong' }], days: 0.25, reliability: 0.95 },
      { name: '花蕊融卵蜜', description: '植物雌雄同株的授粉秘蜜，令同性卵方彼此受孕。', effects: [{ effect: 'ovumBond', strength: 'normal' }], days: 1, reliability: 0.8 },
      { name: '藤蔓固膜露', description: '韧性十足的灵植树露，加固胎膜胎盘防早产。', effects: [{ effect: 'amnion', strength: 'normal' }], days: 14, reliability: 0.9 },
      { name: '催熟肥蜜', description: '高糖分虫巢蜜浆，令宿主快速增重并催肥腹中卵胎。', effects: [{ effect: 'gain', strength: 'normal' }], days: 30 },
      { name: '净化树汁', description: '中和花粉、虫毒与一切生殖药效的清甜树汁。', effects: [{ effect: 'cleanse', strength: 'normal' }], days: 0 },
      { name: '催产腺液', description: '促使宿主或母体立即发动产卵／分娩的虫腺分泌物。', effects: [{ effect: 'induce', strength: 'normal' }], days: 0, reliability: 0.95 },
      { name: '枯萎落胎孢', description: '令胚胎停止发育并排出的枯萎孢子粉。', effects: [{ effect: 'abortifacient', strength: 'normal' }], days: 0, reliability: 0.75 },
    ],
  }),
  definePreset({
    id: 'eldritch_dungeon',
    label: '暗黑地城／克系异种巢穴',
    summary: '不可名状外神祭坛与全七类异种魔物巢穴：巢穴催孕保胎药效极烈，冒险者自救避孕与落胎手段极为匮乏薄弱。',
    reproductiveSettings: { condomCapacity: 30, condomReliability: 0.45, ovulationExtraEggsMax: 5, twinningMaxMultiplier: 8, chimeraMaxMultiplier: 10, selfTestLevel: 0 },
    races: [
      '人类', '精灵', '卓尔', '矮人', '半身人', '侏儒', '翼人', '兽耳族',
      '怪兽类', '怪鸟类', '怪鱼类', '怪爬虫类', '怪虫类', '怪植类', '怪蕈类',
      '黑森幼体', '飞天水螅', '伊斯族', '星之彩', '廷达洛斯猎犬', '深潜者', '拜亚基', '修格斯', '米戈',
      '触手怪', '眼魔', '哥布林', '欧克', '狗头人', '史萊姆', '宝箱怪', '蚊魔', '蝗魔', '蝇魔', '蜾捻族', '沙虫族', '单卡拉比族', '卡律布狄斯', '阿米特', '布妖',
    ],
    derivedTypes: ['变异', '咒缚', '魔导', '不死', '血族'],
    drugs: [
      { name: '黑山羊丰饶圣乳', description: '邪神祭坛渗出的浓稠乳汁，强力催熟多颗卵泡并令异种受孕几乎必中。', effects: [{ effect: 'fertility', strength: 'strong' }, { effect: 'ovulation', strength: 'strong' }], days: 7 },
      { name: '深渊裂殖黏液', description: '触手与异形分泌的诡异黏液，强行诱导胚胎一再裂殖成同卵多胎。', effects: [{ effect: 'twinning', strength: 'strong' }], days: 7, reliability: 0.95 },
      { name: '外神嵌合原浆', description: '扭曲血脉界线的星外原浆，强迫不同源胚胎强行融合成畸变嵌合体。', effects: [{ effect: 'chimera', strength: 'strong' }], days: 3, reliability: 0.85 },
      { name: '秘教迷情孢雾', description: '迷宫深处弥漫的暗红孢雾，令身体极度敏感且彻底压垮抗拒意志。', effects: [{ effect: 'aphrodisiac', strength: 'strong' }], days: 0.5 },
      { name: '强制发情触须汁', description: '直接灌入体内的催情腺液，强行扭转周期至排卵期并引发剧烈发情。', effects: [{ effect: 'phase', strength: 'strong', stage: '排卵期' }, { effect: 'aphrodisiac', strength: 'strong' }], days: 0.5 },
      { name: '巢穴固胎囊液', description: '锁死宫腔与胎膜的强效保胎秘液，让宿主难以流产、只能把异种幼体养足月。', effects: [{ effect: 'amnion', strength: 'strong' }], days: 14 },
      { name: '肥胎滋养秘浆', description: '巢穴强行灌喂的高热秘浆，迅速催肥母体与腹中异种幼胎。', effects: [{ effect: 'gain', strength: 'strong' }], days: 30 },
      { name: '催生蠕动腺液', description: '触发剧烈宫缩与宫颈强开的催产腺液，强迫宿主立刻临盆产巢。', effects: [{ effect: 'induce', strength: 'strong' }], days: 0 },
      { name: '劣质防孕苦草', description: '冒险者行会廉价贩售的粗制草药，药效短促、难敌巢穴反复灌注，聊胜于无。', effects: [{ effect: 'pill', strength: 'normal' }], days: 7, reliability: 0.45 },
      { name: '稀释事后苦水', description: '黑市兑水贩售的急救草汁，药力微弱，仅勉强对寻常受精有些微阻挡。', effects: [{ effect: 'emergency', strength: 'normal' }], days: 0, reliability: 0.25 },
      { name: '残缺落胎毒汤', description: '残方煎出的劣质落胎药，成功率极低且折损元气，孕中后期几乎无效。', effects: [{ effect: 'abortifacient', strength: 'light' }], days: 0, reliability: 0.55 },
      { name: '黯淡驱秽圣水', description: '旧神殿遗留的稀缺净化圣水，极难取得，是冒险者少数能清掉体内异种药效的救命物。', effects: [{ effect: 'cleanse', strength: 'light' }], days: 0 },
    ],
  }),
  definePreset({
    id: 'post_apoc_zoo',
    label: '后启示录动物园（无人类）',
    summary: '人类消失后被野生园区、海洋馆与变异生态接管的末世动物园：不含人类与怪X类，配套废弃兽医站库存与变异野果。',
    reproductiveSettings: { condomCapacity: 0, condomReliability: 0, ovulationExtraEggsMax: 3, twinningMaxMultiplier: 4, chimeraMaxMultiplier: 6, selfTestLevel: 1 },
    races: [
      '兽耳族', '乌尔萨', '尼米亚族', '洪兽族', '鬣狗族', '米诺陶族', '半人马', '半人鹿', '半人驼', '豕族',
      '啮齿族', '河狸族', '沙番族', '树懒族', '臭鼬族', '袋兽族', '原兽族', '棘甲族', '山魈', '卡玛佐兹', '独角兔',
      '鸟族', '夜枭', '仙鹤', '陆行鸟', '企鹅族', '蜂鸟', '杜鹃族', '冢雉族',
      '鲸豚族', '赛尔克族', '腔棘鱼', '海蝶族', '蜥蜴人', '鳄族', '蛇人', '龟族', '避役族', '蛙族', '蝾螈族', '恐龙族', '本耶普',
      '足具虫族', '蚯蚓族', '长生民', '蚊魔', '虾蟹族', '鲎族', '阳螺', '棘皮族', '太岁', '菌毒族',
    ],
    derivedTypes: ['变异', '序列'],
    drugs: [
      { name: '兽用长效避孕针', description: '废弃动物园兽医站留存的种群控管针剂，长效抑制排卵与精液活性。', effects: [{ effect: 'pill', strength: 'normal' }], days: 30, reliability: 0.82 },
      { name: '紧急抑孕片', description: '园区药柜翻出的兽用紧急抑孕药片，交配后尽早服下。', effects: [{ effect: 'emergency', strength: 'normal' }], days: 0, reliability: 0.65 },
      { name: '园区调经补剂', description: '用于稳定季节发情与恢复周期的兽医内分泌制剂。', effects: [{ effect: 'regulate', strength: 'normal' }], days: 30, reliability: 0.8 },
      { name: '兽用发情诱导针', description: '原用于濒危种人工繁育的促情针剂，直接拉入排卵期并唤起强烈发情。', effects: [{ effect: 'phase', strength: 'normal', stage: '排卵期' }, { effect: 'aphrodisiac', strength: 'normal' }], days: 0.5, reliability: 0.85 },
      { name: '促排多仔营养针', description: '提高受孕率并诱导单窝多排卵的繁育针剂。', effects: [{ effect: 'ovulation', strength: 'normal' }, { effect: 'fertility', strength: 'normal' }], days: 5, reliability: 0.85 },
      { name: '废土双生变异果', description: '生于废弃温室的辐射变异野果，服后极易孕出同卵多仔。', effects: [{ effect: 'twinning', strength: 'normal' }], days: 7, reliability: 0.5 },
      { name: '辐射嵌合原露', description: '渗自旧生物实验室的变异原露，促使多颗胚胎融合成跨种嵌合体。', effects: [{ effect: 'chimera', strength: 'normal' }], days: 3, reliability: 0.45 },
      { name: '兽医保胎稳定剂', description: '兽医站保胎针剂，稳定胎膜胎盘、减缓早产宫缩。', effects: [{ effect: 'amnion', strength: 'normal' }], days: 14, reliability: 0.8 },
      { name: '解毒抗血清', description: '广谱兽用抗血清，清除体内残留药剂与变异毒素效果。', effects: [{ effect: 'cleanse', strength: 'normal' }], days: 0 },
      { name: '兽用缩宫催产针', description: '产房常备的兽用缩宫素，立刻发动分娩。', effects: [{ effect: 'induce', strength: 'normal' }], days: 0, reliability: 0.85 },
      { name: '野生落仔苦果', description: '废墟蔓生的剧苦野果，可用于终止妊娠。', effects: [{ effect: 'abortifacient', strength: 'normal' }], days: 0, reliability: 0.65 },
      { name: '过冬增脂营养膏', description: '高热量兽用越冬营养膏，助母体增重并滋养腹中幼仔。', effects: [{ effect: 'gain', strength: 'normal' }], days: 30 },
    ],
  }),
  definePreset({
    id: 'human_derived_abo',
    label: '仅人类＋衍生（现代／ABO）',
    summary: '人类社会叠加 ABO、哨兵向导、血族、异能等衍生设定，配套抑制剂与发情诱导剂。',
    reproductiveSettings: { condomCapacity: 60, condomReliability: 0.95, ovulationExtraEggsMax: 3, twinningMaxMultiplier: 3, chimeraMaxMultiplier: 3, selfTestLevel: 2 },
    races: ['人类'],
    derivedTypes: ['序列', '血族', '魔导', '修炼', '变异', '兽化'],
    drugs: [
      { name: '短效避孕药', description: '每日服用的现代避孕药，抑制排卵或使精液失活。', effects: [{ effect: 'pill', strength: 'normal' }], days: 30, reliability: 0.96 },
      { name: '事后避孕药', description: '无保护性行为后尽快服用的紧急避孕药。', effects: [{ effect: 'emergency', strength: 'normal' }], days: 0, reliability: 0.85 },
      { name: '抑制剂', description: 'ABO／序列常备针剂或口服药，稳定周期并抑制受孕。', effects: [{ effect: 'pill', strength: 'normal' }, { effect: 'regulate', strength: 'normal' }], days: 30, reliability: 0.92 },
      { name: '发情／易感诱导剂', description: '打破抑制、强行拉入排卵发情并放大信息素与情欲反应的强效药剂。', effects: [{ effect: 'phase', strength: 'normal', stage: '排卵期' }, { effect: 'aphrodisiac', strength: 'strong' }], days: 0.5 },
      { name: '促排卵药', description: '生殖科排卵诱导药物，增加单周期排卵数。', effects: [{ effect: 'ovulation', strength: 'normal' }], days: 5, reliability: 0.85 },
      { name: '信息素中和剂', description: '快速清除体内残留的诱导剂、抑制剂与催情药效。', effects: [{ effect: 'cleanse', strength: 'normal' }], days: 0 },
      { name: '黄体酮保胎针', description: '临床安胎药物，护住胎盘胎膜、抑制早产宫缩。', effects: [{ effect: 'amnion', strength: 'normal' }], days: 14, reliability: 0.88 },
      { name: '催产素', description: '促使子宫规律收缩、发动分娩的产科药物。', effects: [{ effect: 'induce', strength: 'normal' }], days: 0 },
      { name: '堕胎药', description: '现代药物流产组合，用于终止妊娠。', effects: [{ effect: 'abortifacient', strength: 'normal' }], days: 0 },
      { name: '增重营养剂', description: '高热能医疗营养补剂，增重并在孕期滋养胎儿。', effects: [{ effect: 'gain', strength: 'normal' }], days: 30 },
      { name: '减重代餐药', description: '抑制食欲的减重制剂，孕期会同步减缓胎重增长。', effects: [{ effect: 'lose', strength: 'normal' }], days: 30, reliability: 0.85 },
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

/**
 * 把世界观预设里的 6 项世界科技／魔药上限覆写到生殖世界基准（reproductiveSettings），
 * 其余 6 项通用手感参数（契合度、精方存量、滞育机率）与纪录上限维持原样。
 */
export function applyReproductiveSettingsPreset(currentSettings, presetId) {
  const preset = getWorldPreset(presetId);
  if (!preset) return null;
  const base = normalizeReproductiveSettings(currentSettings);
  return normalizeReproductiveSettings({ ...base, ...preset.reproductiveSettings });
}
