// UI 测试页的种子名单：一人一个主题，种族、衍生、身材、衣着、胎儿都拉开（规划见 plan/UI_HARNESS_ROSTER_PLAN.md）。
// 角色以 createDefaultFemaleState 为底（栏位齐全，推进时间不报错）；衣着、转化、回归、经历样本走公开工具实际套用，不手填结果。

import { createDefaultFemaleState } from '/scripts/state.js';
import { applyToolCall } from '/scripts/tools.js';
import { getRacePhysiologyProfile } from '/scripts/race_config.js';
import { DEFAULT_DRUG_CATALOG, setDrugCatalogProvider } from '/scripts/repro_effects.js';

export const USER_NAME = '旅人';

const isPlain = (value) => value && typeof value === 'object' && !Array.isArray(value);
function merge(target, source) {
  for (const [key, value] of Object.entries(source || {})) {
    if (isPlain(value) && isPlain(target[key])) merge(target[key], value);
    else target[key] = value;
  }
  return target;
}

/** 卵方：overrides 依 profile 结构深合并（阵列整个取代） */
function female(name, overrides = {}) {
  const character = createDefaultFemaleState(name);
  character.initialized = true;
  character.updatedAt = Date.now();
  merge(character.profile, overrides);
  return character;
}

let fetusSeq = 0;
/** 胎儿：给定的栏位覆盖预设 */
const fetus = (fields = {}) => ({
  embryoId: ++fetusSeq, fathers: '凯', fatherRace: '人类', race: '人类', embryoType: '胎生', gender: '女',
  weight: 1, tendencyAngle: 0, affinity: 0, amnionDurability: 100, descentStage: -2, health: 60, healthMax: 100,
  maternalDerivedTypeProgress: 0, fusionCheckedWith: [], tags: [], talents: [], ...fields,
});

/** 妊娠阶段的天数：effectivePregnantDays 从孕早期起算 */
const STAGE_START = { 孕早期: 0, 孕中期: 98, 孕晚期: 196, 临产期: 259, 逾期: 294, 延产期: 294 };
const pregnancy = (stage, days, fields = {}) => ({
  base: { stage, days, eggs: 0 },
  pregnant: { effectivePregnantDays: (STAGE_START[stage] ?? 266) + days, pregnantDays: Math.max(0.001, (STAGE_START[stage] ?? 266) + days - 14), ...fields },
});

const desc = (pairs) => pairs.map(([name, value]) => ({ name, value, updatedAt: 0 }));
const kid = (fields) => ({ talents: [], age: 0, ...fields });

/**
 * 供养器官（1.7.0）：写明的才固定；没写的胎儿由同步（reconcileNourishment）照胚型与决定性种子补上。
 * 胎盘的 height 是著床值，偏低的会照孕龄往上移；这里挑的编号与位置都不会移（前置、低置一直看得到）。
 */
const organ = (id, kind, embryoIds, fields = {}) => ({ id, kind, embryoIds, state: 'active', integrity: 1, ...fields });
const at = (face, side, height) => ({ face, side, height });

/**
 * 对话历法（1.5.2）：真机「从角色卡拟定」的结果（Seraphina／Eldoria 世界书，deepseek-flash，2026-11-22），
 * 一年 12 个月各 30 天、七曜、四季，60 个有乏情期的物种各自的繁殖季开始日。故事开始＝新历 9年 一月5日 20:00。
 */
export const HARNESS_CALENDAR = Object.freeze({
  mode: 'custom', era: '新历',
  months: ["一月","二月","三月","四月","五月","六月","七月","八月","九月","十月","十一月","十二月"].map((name) => ({ name, days: 30 })),
  weekdays: ["日曜","月曜","星曜","风曜","雨曜","雷曜","霜曜"],
  start: { year: 9, month: 1, day: 5, hour: 20, minute: 0, weekday: 1 },
  seasons: [{ name: '春', month: 1, day: 1 }, { name: '夏', month: 4, day: 1 }, { name: '秋', month: 7, day: 1 }, { name: '冬', month: 10, day: 1 }],
  breedingSeasons: {
    爱那温: { month: 2, day: 12 }, 白泽: { month: 1, day: 20 }, 半人鹿: { month: 9, day: 10 }, 半人马: { month: 5, day: 20 },
    宝石人: { month: 12, day: 1 }, 地狱犬: { month: 6, day: 6 }, 灯神: { month: 5, day: 5 }, 东方龙: { month: 2, day: 2 },
    独角兽: { month: 3, day: 21 }, 杜拉罕: { month: 9, day: 30 }, 夺心魔: { month: 9, day: 5 }, 恶魔: { month: 7, day: 20 },
    凤凰: { month: 6, day: 21 }, 龟族: { month: 5, day: 30 }, 海德拉: { month: 3, day: 5 }, 海马族: { month: 2, day: 25 },
    华根蕴桃: { month: 3, day: 10 }, 化狸: { month: 9, day: 25 }, 虾蟹族: { month: 6, day: 1 }, 鲛人: { month: 5, day: 10 },
    精灵: { month: 2, day: 28 }, 巨人: { month: 11, day: 5 }, 卡玛佐兹: { month: 8, day: 20 }, 空鲸: { month: 8, day: 8 },
    穹鹏族: { month: 6, day: 12 }, 镰鼬: { month: 11, day: 20 }, 貓又: { month: 2, day: 5 }, 梅杜莎: { month: 3, day: 18 },
    米戈: { month: 8, day: 5 }, 米诺陶族: { month: 3, day: 30 }, 魔族: { month: 7, day: 25 }, 鸟族: { month: 3, day: 1 },
    宁芙: { month: 1, day: 15 }, 麒麟: { month: 2, day: 18 }, 绒虫族: { month: 4, day: 20 }, 蝾螈族: { month: 5, day: 15 },
    萨堤尔族: { month: 9, day: 1 }, 赛尔克族: { month: 6, day: 18 }, 赛壬: { month: 3, day: 25 }, 蛇人: { month: 1, day: 28 },
    深潜者: { month: 1, day: 5 }, 狮鹫: { month: 4, day: 8 }, 兽耳族: { month: 1, day: 25 }, 斯芬克斯: { month: 5, day: 18 },
    天狗: { month: 9, day: 20 }, 天马: { month: 4, day: 25 }, 天使: { month: 12, day: 21 }, 蛙族: { month: 2, day: 8 },
    西方龙: { month: 6, day: 28 }, 蜥蜴人: { month: 5, day: 25 }, 星繭族: { month: 7, day: 15 }, 熊人族: { month: 6, day: 10 },
    修格斯: { month: 8, day: 28 }, 眼魔: { month: 7, day: 1 }, 妖狐: { month: 2, day: 20 }, 妖精: { month: 6, day: 24 },
    鱼人: { month: 3, day: 8 }, 羽蛇: { month: 7, day: 7 }, 月兔: { month: 8, day: 15 }, 卓尔: { month: 10, day: 15 },
  },
  // 手加（模型没给）：兽化的发情期改成每年一月十日起，格雷五天后进高峰
  derivedPeaks: { 兽化: { month: 1, day: 10 } },
});

/** 主题说明：页首照这份自动列出 */
export const ROSTER_NOTES = {
  卡蜜拉: '月经期｜血族千年萝（1200 岁、外表少女），族谱第一代，转化了银月与珂赛特',
  晴岚: '乏情期｜扶她双周期：卵方乏情（妖狐，二月二十日进繁殖季）→ 精方跟着非繁殖季 ×0.6，精力周期另外照跑；精方专属技能；衣着未记录',
  塞拉菲: '排卵期｜天使，繁殖季中（十二月二十一日起一轮约 42 天，之后乏情到明年同一天）',
  朵拉: '黄体期｜卵子品质很差（×0.3）、周期不规律：这一轮偏短；下一次月经日子已定（实心），再往后每次月经前约 4 天画淡色的可能范围；着床失败率约 30%',
  伊芙: '乏情期｜兽耳族-狼，乏情中、一月二十五日进繁殖季（季内三轮），日历页看得到对齐',
  索菲亚: '卵泡期｜媚魔，未孕综合：技能天赋、三源精液灌满、储精囊、沉睡胚胎、族谱分支、1.8.3 常驻四轴心情（含未明）、日记、关系',
  小茉: '黄体期｜人类x兽耳族-兔，族谱第三代，刚受精特写',
  银月: '孕早期｜转化中（被卡蜜拉初拥，进度条）；饥饿咕噜；衣着余裕',
  诺艾尔: '孕中期｜兽化；肌肉发达女体格（frame 60 / muscle 78）；1.8.3 本人妊娠五轴＋已封存历史 archives、纪录堆、虚弱胎、未揭露异期复孕',
  汐: '孕中期｜1.8.3 男体格男孕（physique=male / frame 25 / bust 0）；海马族 序列-ABO Omega 男性，胎父是使用者；卵胎生异卵同壳；借穿临时衣物',
  望舒: '孕中期｜月兔，同卵五胎（1.7.0／1.7.1）：后壁一块胎盘喂三胎（第 3 胎偏小＋发育偏缓＋供养偏弱）、前壁宫顶一块喂两胎；保胎药生效中；双池胎儿记忆',
  珂赛特: '孕晚期｜六胎标签大全（含巨大胎）、衍生遗传、血脉排斥进行中；五种供养器官齐（胎转卵生已转结晶蛋、卵胎生卵黄囊、不定型前壁沾粘活性偏低）；衣着不足',
  黛安娜: '临产期｜神祇；孕体特写外观全套（深肤色、大乳晕、外凸大肚脐、妊娠纹）、全裸放松胸型、假宫缩；外星胎父；单胎偏大＋前壁胎盘（胎动较闷）＋单胎记忆＋增重药生效中',
  蕾妮亚: '临产期｜西方龙（高耐受 3），双龙蛋结晶壳；孕肚虽大仍扛得住（burden 略有负担），照常穿战裙行动',
  赫拉: '产兆前驱｜半人马（兽躯孕肚）、变异、臀位、超巨胎、胎动激烈；后壁右缘胎盘边缘前置；特制托带',
  薇拉丝: '第一产程｜卓尔 魔导，双胎互锁、同型遗传；第 2 胎的胎盘被第 1 胎压住（带 compressedUntil 时限与手足记忆）；产袍撩起',
  布丽姬: '第二产程｜矮人 机械，肩难产；臭烟；工作服撕开',
  雪见: '延产期｜雪族 修炼-金丹，延产＋子宫乏力、横位危急；胎盘老化（胎盘机能受损、供养很差）＋胎儿很小且明显迟缓；打瞌睡；衣着不足',
  玛格丽特: '产后恢复｜七种经历工具样本、产后妊娠纹、漏奶、产后宫缩；孕妇裙余裕；减重药生效中',
  噗露: '回归期｜史莱姆 器灵，胎内回归、撑满之痛；只有饰品',
  萝丝: '孕晚期｜触手怪（非人形，没有特写）咒缚，一窝八颗卵（1.7.2 前排 5＋后排 3），其中三颗同卵挤在同一颗巨蛋里共吃一颗卵黄（生的时候整颗一起出来）；衣着未记录',
  珊妮: '孕晚期｜1.7.2 卵胎生六胎综合（前排 5 胎＋后排 1 胎、跨排同壳双黄待破、已孵出幼体子宫乳不足、剩余伴生卵与相残危机警示条）',
  桃豚: '孕中期｜1.7.6 豕族（尿生殖共道 urogenital＋多乳列粉肤孕肚）、三胎、妊娠耐痛与孕期光环增益',
  霓羽: '假孕期｜1.7.6 蜂鸟、需求变速状态（振翅代谢）、假孕＋跨人妊娠认知（凯信以为真）＋伴孕反应（凯同住触发）',
  星角: '孕晚期｜1.7.6 摩羯（育儿袋预设＋神祇正极星辉光晕）、跨人认知对照（索菲亚知双胎保密 vs 凯不知情）',
  烬羽: '产后恢复｜1.8.0 冢雉族（横斑羽＋喉胸斑）、体外孵蛋两枚（热堆温控孵育＋裂壳受损预警）与早孵体弱雏鸟',
  潮甲: '产后恢复｜1.8.0 足具虫族（叠片甲壳＋魔导正极电弧光晕）、育儿袋自动袋孵（袋内 1 枚待孵蛋鼓袋特写）',
  林溪: '孕中期｜1.8.0 河狸族（尿生殖共道 urogenital＋厚短毛多乳列＋修炼正极炁流光晕）、妊娠目标天数变速',
  玄曜: '孕晚期｜1.8.0 八咫乌（胎转卵生双胎、月轮胸斑＋黑羽腹背、妖怪正极妖焰光晕＋火焰卵巢子宫）',
  泽鳞: '产后恢复｜1.8.2 鳄族（TSD 感温性别、环境温度偏热覆盖、命名巢穴控温设备、三级修壳、秘密换卵、族谱孵育摘要）',
  阿米特: '孕晚期｜1.8.2 阿米特（新增预设育儿袋＋代孵袋内待孵蛋 1 枚、4D 衣着藏肚/合身量表与保暖/掀解胶囊）',
  星澜: '卵泡期｜1.8.2 星之彩（不定型新族、非孕衣着保暖与掀解状态胶囊）',
  月衡: '孕中期｜1.8.3 双身份综合（卵方五页↔精方四页互切、常驻五轴含 0 与 100、本人妊娠五轴含未明＋对汐与诺艾尔的亲职五轴多情境下拉切换＋已封存历史）',
  '精方·霜华': '纯精方｜1.8.3 女体格纯精方（physique=female / frame 25 / muscle 65）、解除代谢免疫、共用衣柜／日记／认知／常驻四轴与对汐的亲职五轴、四页追踪＋共用外观',
  '精方·凯': '纯精方｜1.8.3 男体格魁梧高肌（physique=male / frame 85 / muscle 86 / bust 0）、精方存量与恢复明细、对诺艾尔与霓羽的亲职五轴',
  '精方·旅人': '纯精方（使用者）｜1.8.3 心情默认关闭（enabled=false）但保留本人日记与认知纪录对照样本',
};

export function buildRoster() {
  fetusSeq = 0;
  const skillCatalog = [
    { id: 1, name: '剑术', description: '使用长剑进行攻防的实战技巧。' },
    { id: 2, name: '魔力感知', description: '辨识周遭魔力流动的能力。' },
    { id: 3, name: '察言观色', description: '从神情与语气读出对方真意。' },
    { id: 4, name: '隐忍含蓄', description: '压下情绪不形于色。' },
    { id: 5, name: '才情雅艺', description: '诗书琴画一类的雅致修养。' },
    { id: 6, name: '阴茎开发', description: '阴茎的敏感与耐力。', body: 'sword' },
    { id: 7, name: '子宫开发', description: '子宫与宫口的敏感。', body: 'womb' },
  ];

  const characters = {
    // 第一代：千年萝。孩子索菲亚已注册
    卡蜜拉: female('卡蜜拉', {
      base: { stage: '月经期', days: 1, age: 1200, race: '人类', derivedType: '血族', bodySize: 3, build: 28, bust: 25, hip: 32, pms: { keys: ['cravings', 'irritability'] } },
      display: { skinColor: '#ebe7ee', nippleColor: '#eaa3a3' },
      descriptions: { normalDescription: desc([['外貌', '银发红瞳、娇小苍白，看上去不过十四五岁'], ['神态', '慵懒地托着腮，眼底是活了千年的厌倦']]) },
      children: [kid({ id: 'cam-1', name: '索菲亚', gender: '女', race: '媚魔', fathers: '古老的骑士', fatherRace: '人类', age: 40, registeredAs: '索菲亚' })],
      metabolism: { hunger: 40, flux: 60 },
      symptomFlavors: {
        'pms:cravings': '喉头干得发痒，半夜总想找温热的红茶或带腥气的点心',
        'pms:irritability': '眼底红光隐隐发躁，稍有响动就想把人赶出窗外',
      },
    }),
    // 第二代：未孕综合
    晴岚: female('晴岚', {
      // 扶她双周期：照妖狐的生理（乏情 337 天、一季一轮），乏情已过 250 天，推进时间对齐到二月二十日
      bio: getRacePhysiologyProfile('妖狐'),
      base: { stage: '乏情期', days: 250, seasonCycle: 0, age: 300, race: '妖狐', derivedType: '妖怪', physique: 'female', frame: 45, muscle: 52, build: 50, bust: 62, hip: 55 },
      display: { skinColor: '#f9e0cc' },
      descriptions: { normalDescription: desc([['外貌', '九条狐尾、金瞳，裙下藏着不该有的东西'], ['神态', '笑眯眯地打量每一个人']]) },
      psychology: {
        version: 183,
        enabled: true,
        constant: { mastery: 80, conceptionDesire: 0, impregnationDesire: 92, autonomy: 88, confidence: 70 },
        pregnancy: null,
        archives: [],
      },
      skills: [{ skillId: 6, level: 2, exp: 40 }, { skillId: 7, level: 1, exp: 0 }],
    }),
    // 繁殖季（1.5.2 历法定锚）：天使十二月二十一日起，现在是季内第 15 天、排卵中
    塞拉菲: female('塞拉菲', {
      bio: getRacePhysiologyProfile('天使'),
      base: { stage: '排卵期', days: 1.5, seasonCycle: 0, eggs: 1, age: 500, race: '天使', build: 40, bust: 48, hip: 50 },
      display: { skinColor: '#fbf1e6' },
      descriptions: { normalDescription: desc([['外貌', '白翼收在背后，金发垂到腰间'], ['神态', '端庄，却掩不住季节带来的燥热']]) },
    }),
    // 乏情中：兽耳族-狼一月二十五日进繁殖季
    朵拉: female('朵拉', {
      base: { stage: '黄体期', days: 3, eggs: 0, age: 34, eggQuality: 0.3, cycleEggQuality: 0.27, cycleLengthFactor: 0.86, vitalityLevel: 2, build: 30, bust: 32, hip: 38 },
      descriptions: { normalDescription: desc([['外貌', '面色苍白、眼下发青，瘦得锁骨分明'], ['神态', '说话总是轻声细气，像怕打扰到谁']]) },
    }),
    // 第三代：刚受精
    伊芙: female('伊芙', {
      bio: getRacePhysiologyProfile('兽耳族-狼'),
      base: { stage: '乏情期', days: 60, seasonCycle: 0, eggs: 0, age: 22, race: '兽耳族-狼', build: 45, bust: 50, hip: 55 },
      descriptions: { normalDescription: desc([['外貌', '灰色狼耳与蓬松尾巴，琥珀色眼睛'], ['神态', '懒洋洋的，对谁都提不起兴致']]) },
    }),
    // 卵子品质很差、周期不规律（1.5.3）
    索菲亚: female('索菲亚', {
      bio: getRacePhysiologyProfile('媚魔'),
      base: {
        race: '媚魔', stage: '卵泡期', days: 3, age: 40, eggs: 2, physique: 'female', frame: 25, muscle: 35, build: 35, bust: 40, hip: 45,
        sperms: [
          { male: '凯', race: '人类', derivedType: null, value: 70 },
          { male: '泽塔', race: '灰人', derivedType: '星际', value: 40 },
          { male: '深渊之触', race: '触手怪', derivedType: null, value: 20 },
        ],
        // 储精（1.6.3）：媚魔照种族能存精（30 天减半）；囊里三位精方分层
        spermStore: {
          entries: [
            { male: '凯', race: '人类', derivedType: null, quality: 1, value: 9, storedAtMinute: 0 },
            { male: '泽塔', race: '灰人', derivedType: '星际', quality: 1, value: 5, storedAtMinute: 0 },
            { male: '深渊之触', race: '触手怪', derivedType: null, quality: 1, value: 2, storedAtMinute: 0 },
          ],
          lastMinute: 0,
        },
        // 滞育（1.6.4）：哥布林的种在她虚弱时睡下；触手怪植入的胚体潜伏中
        dormantEmbryos: [
          { mode: 'condition', conceivedMinute: 0, wakeMinute: 40 * 1440, reason: '虚弱', father: '哥布林首领', sireRace: '哥布林', spermAmount: 30, poorConditions: ['虚弱'],
            fetus: { fathers: '哥布林首领', fatherRace: '哥布林', race: '哥布林', embryoType: '胎生', weight: 1, tags: [] } },
          { mode: 'implant', conceivedMinute: 0, wakeMinute: 12 * 1440, reason: 'implant', father: '深渊之触', sireRace: '触手怪', provider: '深渊之触', spermAmount: 0,
            fetus: { fathers: '深渊之触', fatherRace: '触手怪', race: '触手怪', embryoType: '卵生', weight: 1, tags: [] } },
        ],
      },
      descriptions: { normalDescription: desc([['外貌', '黑发碧眼，身形修长'], ['神态', '从容微笑']]) },
      cognitionRecords: [{ time: '旅途第六日', method: 'guess', content: '她猜测自己可能怀孕，但还没确认。' }],
      psychology: {
        version: 183,
        enabled: true,
        constant: { mastery: 62, conceptionDesire: 58, impregnationDesire: null, autonomy: 35, confidence: null },
        pregnancy: null,
        archives: [],
      },
      diary: [
        { time: '旅途第三日', content: '凯又在门边看我。我装作没发现。', storyDayIndex: 0, createdAt: 1 },
        { time: '旅途第五日', content: '母亲说千年来她只后悔过一件事，却不肯说是哪件。', storyDayIndex: 1, createdAt: 2 },
      ],
      skills: [{ skillId: 1, level: 3, exp: 120 }, { skillId: 3, level: 3, exp: 0 }, { skillId: 4, level: 5, exp: 1200 }, { skillId: 5, level: 10, exp: 0 }, { skillId: 7, level: 2, exp: 30 }],
      // 楔形角标：苦手 Lv2／擅长 Lv3／擅长 Lv5（满）／苦手 Lv1；skillId 2 有天赋无技能不显示
      talents: [{ skillId: 1, level: -2, exp: -40 }, { skillId: 2, level: 1, exp: 30 }, { skillId: 3, level: 3, exp: 0 }, { skillId: 4, level: 5, exp: 0 }, { skillId: 5, level: -1, exp: 0 }],
      skillHistory: [{ skillId: 1, fromLevel: 1, toLevel: 3, reason: '在连续实战中掌握了新的剑术节奏。', source: 'story', timestamp: Date.now() - 3600000 }],
      children: [
        // 已注册（第三代）
        kid({ id: 'so-1', name: '小茉', gender: '女', race: '人类x兽耳族-兔', fathers: '兔耳旅人', fatherRace: '兽耳族-兔', age: 18, registeredAs: '小茉' }),
        // 未注册的路人父亲，带衍生与 1.7.1 出生胎儿记忆（常驻不送提示，注册该孩子时才给）
        kid({ id: 'so-2', name: '次子', gender: '男', race: '人类x西方龙', fathers: '无名旅人', fatherRace: '西方龙', fatherDerivedType: '血族', age: 6, birthEmbryoId: 2, birthWeeks: 39, birthWeight: 1.15, fetalMemories: [{ who: '凯', kind: 'familiar', count: 4, lastAt: 0 }, { who: 'self', kind: 'knockedOrgan', count: 2, lastAt: 0 }] }),
        // 代孕：索菲亚只是承载者，卵源是珂赛特
        kid({ id: 'so-3', name: '寄养儿', gender: '女', race: '魔族x人类', fathers: '凯', fatherRace: '人类', provider: '珂赛特', providerSources: ['珂赛特'], age: 3 }),
        // 嵌合：两位父源
        kid({ id: 'so-4', name: '融合儿', gender: '双', race: '人类x灰人', fathers: '凯×泽塔', fatherRace: '人类x灰人', chimera: { fatherSources: ['凯', '泽塔'], maternalSources: ['索菲亚'] }, age: 1 }),
        // 自交
        kid({ id: 'so-5', name: '孤生子', gender: '女', race: '媚魔', fathers: '索菲亚', fatherRace: '媚魔', age: 0 }),
        // 扶她当父亲
        kid({ id: 'so-6', name: '狐丸', gender: '男', race: '人类x妖狐', fathers: '晴岚', fatherRace: '妖狐', fatherDerivedType: '妖怪', age: 2 }),
      ],
    }),
    小茉: female('小茉', {
      base: { stage: '黄体期', days: 1, age: 18, race: '人类x兽耳族-兔', bloodline: { 人类: 0.5, 兽耳族: 0.5 }, bloodlineSource: 'explicit', eggs: 0, fertilizationDays: 0.3, bodySize: 3, build: 30, bust: 35, hip: 40, sperms: [{ male: '凯', race: '人类', derivedType: null, value: 35 }] },
      visualCue: { type: 'fertilization', seq: 1 },
      pregnant: { fetuses: [fetus({ race: '人类x兽耳族-兔' })] },
    }),
    // 转化中（工具套用后再把时间拨到中段）
    银月: female('银月', merge(pregnancy('孕早期', 40), {
      bio: getRacePhysiologyProfile('精灵'),
      base: { age: 210, race: '精灵', build: 40, bust: 45, hip: 50 },
      metabolism: { hunger: 125 },
      pregnant: {
        blockage: { key: 'food', severity: 0.3 },
        somatic: { slot: 0, key: 'smellSensitivity' },
        fetuses: [fetus({ race: '精灵', fatherRace: '精灵', fathers: '林间的游吟诗人', gender: '男', affinity: 15, health: 60, weight: 0.9 })],
      },
      symptomFlavors: {
        'blockage:food': '体内魔力被腹中往里牵，闻到甜味就反胃，吃不下东西',
      },
      somaticBandPool: [
        { title: '魔力逆流', desc: '指尖凝聚术式时灵流忽然往小腹倒卷，耳尖跟着发烫发麻', icon: 'magic' },
        { title: '尖耳敏嗅', desc: '尖耳微动就能嗅到远处油烟味，腻得连吟唱都接不下去', icon: 'sense' },
        { title: '林息微晕', desc: '一离开草木气息就头晕发飘，眼底微光跟着暗下去', icon: 'dizzy' },
      ],
    })),
    // 纪录堆（原诺拉）；四类孕期症状全齐样本（阻塞／快积／增益／躯体）
    诺艾尔: female('诺艾尔', merge(pregnancy('孕中期', 30), {
      base: { age: 24, derivedType: '兽化', vitalityLevel: 5, physique: 'female', frame: 60, muscle: 78, build: 55, bust: 55, hip: 60 },
      metabolism: { excretion: 128 },
      symptomFlavors: {
        'blockage:food': '肚里一翻腾就不想碰熟食，只想啃点生冷浆果压胃',
        'acceleration:urine': '下腹发沉压着膀胱，才刚歇下来没多久又想找地方解决',
        'boon:sleep': '像换了一身夏毛，天没亮就精神抖擞，想出去跑一圈',
      },
      somaticBandPool: [
        { title: '筑巢躁动', desc: '兽性本能阵阵上涌，总忍不住把毛毯与暖物往床边堆成一圈', icon: 'instinct' },
        { title: '脊骨发沉', desc: '腰后兽脊发僵发酸，站久了总忍不住扶着后腰缓气', icon: 'pain' },
        { title: '嗅觉躁敏', desc: '鼻尖对生人气息格外警觉，稍微靠近便脊背发紧', icon: 'sense' },
      ],
      cognitionRecords: [
        { id: 'r:4', sequence: 4, time: '霜月二日', method: 'prenatal', content: '产婆温特按过小腹，说孩子大小对得上、位置也正，嘱她不许提重物、子时前睡下。', pin: true, minutesPassed: 0, storyDayIndex: 0 },
        { id: 'r:5', sequence: 5, time: '霜月九日', method: 'perception', content: '夜里第一次清楚感觉到胎动，像小鱼在肚子里翻身。', minutesPassed: 0, storyDayIndex: 0 },
        { id: 'r:6', sequence: 6, time: '霜月十一日', method: 'informed', content: '凯说孩子一定是他的，她没有反驳。', minutesPassed: 0, storyDayIndex: 0, psychology: { stance: 2 } },
        { id: 'r:7', sequence: 7, time: '霜月十二日', method: 'experience', content: '和凯吵完架的第二天，她摸着肚子想了一整夜，决定不管凯怎么样都要把孩子生下来。', minutesPassed: 0, storyDayIndex: 0, psychology: { acceptance: 5, confidence: -2 } },
      ],
      psychology: {
        version: 183,
        enabled: true,
        constant: { mastery: 68, conceptionDesire: 45, impregnationDesire: null, autonomy: 72, confidence: 38 },
        pregnancy: { preg: 'preg-noel-1', acceptance: 62, pregnancyEnjoyment: 55, stance: 30, parentalResponsibility: 85, birthConfidence: null },
        archives: [
          { preg: 'preg-noel-0', outcome: 'birth', endedAtMinute: 0, values: { acceptance: 70, pregnancyEnjoyment: 60, stance: 45, parentalResponsibility: 80, birthConfidence: 65 } },
        ],
      },
      cognitionSummary: { count: 3, methods: { guess: 1, test: 1, perception: 1 }, from: '雨月二十日', to: '雨月底', notes: '月事迟了十来天、闻到油烟就想吐；用药草验过，确认有孕' },
      pregnant: {
        prenatalCare: 'attentive',
        blockage: { key: 'food', severity: 0.28 },
        acceleration: { key: 'urine', severity: 0.32 },
        boons: { need: { key: 'sleep', since: 0, until: 5 * 1440 }, halo: { since: 0, until: 4 * 1440, target: '凯' } },
        somatic: { slot: 0, key: 'backache' },
        fetuses: [
          fetus({ gender: '女', weight: 1.04, affinity: 6, health: 30, spermQuality: 1.2, talents: [{ skillId: 2, level: 1, exp: 20 }] }),
          // 未揭露的异期复孕
          fetus({ gender: '男', weight: 0.4, affinity: 0, health: 55, conceivedAtDays: 100, tags: ['superfetation'], revealed: false }),
        ],
        fetalEventSummary: { count: 5, kinds: { substance: 2, overexertion: 1, rest: 2 }, from: '雨月二十日', to: '雨月底', notes: '不知道怀孕时在酒馆喝过两次；搬货扭了腰，产婆说已无大碍', byEmbryo: {} },
        fetalEvents: [
          { sequence: 6, time: '霜月二日', kind: 'checkup', change: 'slight_increase', scope: 'all', embryoIds: [], content: '产婆温特上门按腹诊察，说胎儿大小对得上、位置也正。', effects: {}, counted: true, pin: true, minutesPassed: 0, storyDayIndex: 0 },
          { sequence: 8, time: '霜月五日', kind: 'trauma', change: 'significant_decrease', scope: 'all', embryoIds: [], content: '下楼时踩空，肚子撞上楼梯扶手。', effects: {}, pressure: 12, counted: true, minutesPassed: 0, storyDayIndex: 0 },
          { sequence: 9, time: '霜月九日', kind: 'bonding', change: 'slight_increase', scope: 'one', embryoIds: [], content: '她抚着肚子哼家乡的摇篮曲，胎儿轻轻顶了顶她的掌心。', effects: {}, counted: true, minutesPassed: 0, storyDayIndex: 0 },
          { sequence: 10, time: '霜月九日', kind: 'bonding', change: 'slight_increase', scope: 'one', embryoIds: [], content: '睡前又对着肚子说了一会儿话。', effects: {}, counted: false, minutesPassed: 0, storyDayIndex: 0 },
          { sequence: 11, time: '霜月十一日', kind: 'estrangement', change: 'slight_decrease', scope: 'one', embryoIds: [], content: '和凯吵完架，她对着肚子说要是没有你就好了，胎儿整夜不安地乱动。', effects: {}, counted: true, minutesPassed: 0, storyDayIndex: 0 },
        ],
      },
    })),
    // 会怀孕的男性：序列-ABO 的 Omega；胎父是使用者本人（在场、胎儿守护）
    汐: female('汐', merge(pregnancy('孕中期', 50), {
      bio: getRacePhysiologyProfile('海马族'),
      base: { age: 19, race: '海马族', derivedType: '序列-ABO', physique: 'male', frame: 25, muscle: 45, build: 40, bust: 0, hip: 40 },
      descriptions: { normalDescription: desc([['外貌', '清瘦的男体格少年，颈后有 Omega 的腺体，下身是银蓝的海马尾'], ['神态', '护着隆起的肚子，耳根发红']]) },
      psychology: {
        version: 183,
        enabled: true,
        constant: { mastery: 52, conceptionDesire: 40, impregnationDesire: null, autonomy: 48, confidence: 66 },
        pregnancy: { preg: 'preg-xi-1', acceptance: 78, pregnancyEnjoyment: 35, stance: 20, parentalResponsibility: 88, birthConfidence: 42 },
        archives: [],
      },
      pregnant: {
        fetuses: [
          // 异卵同壳（1.7.0）：共用 sacId、各自一颗卵黄囊；孕晚卵黄耗尽破壳后解绑
          fetus({ embryoId: 401, sacId: 401, fathers: USER_NAME, fatherRace: '人类', race: '人类x海马族', embryoType: '卵胎生', gender: '男', affinity: 25, health: 70, weight: 0.8 }),
          fetus({ embryoId: 402, sacId: 401, fathers: USER_NAME, fatherRace: '人类', race: '人类x海马族', embryoType: '卵胎生', gender: '无', affinity: 8, health: 55, weight: 0.7, tendencyAngle: 270 }),
        ],
      },
    })),
    // 同卵五胎（1.7.0 分裂上限 5 ＋ 1.7.1 发育偏缓、保胎药、双池记忆）：中期分裂出两块胎盘，后壁那块再分出同羊膜囊的一对
    望舒: female('望舒', merge(pregnancy('孕中期', 60), {
      bio: getRacePhysiologyProfile('月兔'),
      base: { age: 23, race: '月兔', build: 38, bust: 46, hip: 52 },
      descriptions: { pregnantDescription: desc([['孕态', '五胎挤得肚子圆滚，走路要扶着腰']]) },
      pregnant: {
        fetalEnergyDrain: 0.92,
        fetuses: [601, 602, 603, 604, 605].map((embryoId, index) => fetus({
          embryoId, identicalGroup: 601, tags: ['identical'], fathers: '凯', race: '人类x月兔', gender: '女', weight: [1.05, 0.95, 0.75, 0.9, 0.9][index],
          ...(index === 2 ? { weightAtConception: 1.0 } : {}),
          tendencyAngle: [0, 45, 180, 315, 0][index], affinity: [12, 8, -6, 20, 15][index], health: [75, 68, 48, 70, 72][index], descentStage: [-2, -2, -1, -3, -3][index],
          supplyShare: [0.45, 0.33, 0.22, 0.5, 0.5][index], ...(index < 2 ? { sacId: 601 } : {}),
          ...(index === 0 ? { memories: [{ who: 602, kind: 'kicked', count: 3, lastAt: 0 }, { who: '凯', kind: 'familiar', count: 2, lastAt: 0 }, { who: 'self', kind: 'knockedOrgan', count: 2, lastAt: 0 }] } : {}),
          ...(index === 2 ? { memories: [{ who: 601, kind: 'shovedBy', count: 2, lastAt: 0 }, { who: 'womb', kind: 'deprived', count: 3, lastAt: 0 }, { who: 'womb', kind: 'cramped', count: 2, lastAt: 0 }] } : {}),
        })),
        nutrients: [
          organ(1, 'placenta', [601, 602, 603], { position: at('posterior', -1, -2), efficiency: 1 }),
          organ(2, 'placenta', [604, 605], { position: at('anterior', 1, -3), efficiency: 1 }),
        ],
      },
    })),
    // 六胎标签大全（原琪拉）；血脉排斥由工具套用
    珂赛特: female('珂赛特', merge(pregnancy('孕晚期', 14), {
      bio: getRacePhysiologyProfile('魔族'),
      base: {
        age: 26, race: '魔族', bodySize: 4.6, build: 45, bust: 55, hip: 55,
        sperms: [{ male: '莱昂', race: '人类', derivedType: '血族', value: 180 }, { male: '无名旅人', race: '西方龙', derivedType: null, value: 120 }],
      },
      display: { skinColor: '#c0504a' },
      descriptions: { pregnantDescription: desc([['孕态', '六胎撑得腹部巨大，几乎站不稳']]) },
      intimacy: { 莱昂: { count: 12, effective: 10, lastMinutes: 0, compatLabel: '恰好契合' }, 海德: { count: 7, effective: 6, lastMinutes: 0, compatLabel: '略有落差' } },
      pregnant: {
        nextEmbryoId: 108,
        fetuses: [
          // 卵生・胎内回归（回到子宫里的鸟人）
          fetus({ embryoId: 101, descentStage: -3, fathers: '翼', fatherRace: '鸟族', race: '魔族x鸟族', embryoType: '卵生', gender: '女', weight: 1.6, tendencyAngle: 45, affinity: 20, amnionDurability: 85, tags: ['rebirth'], health: 80 }),
          // 胎生・代孕（卵源索菲亚），孕中孕的宿主；声称父亲与实际不同；胎父莱昂血族，轴偏父
          fetus({ embryoId: 102, descentStage: -1, fathers: '莱昂', fatherDerivedType: '血族', maternalDerivedTypeProgress: -20, selectedFather: '卡尔', paternityClaims: [{ time: '第三日', content: '珂赛特对卡尔说孩子是他的，卡尔半信半疑。', minutesPassed: 0 }], provider: '索菲亚', providerSources: ['索菲亚'], race: '人类', embryoType: '胎生', gender: '女', weight: 1.1, affinity: 40, amnionDurability: 90, talents: [{ skillId: 1, level: 2, exp: 40 }], health: 70 }),
          // 胎转卵生・嵌合；负亲和、苦手
          fetus({ embryoId: 103, descentStage: -3, fathers: '莱昂 × 无名旅人', fatherRace: '人类x西方龙', chimera: { sourceCount: 2, fatherSources: ['莱昂', '无名旅人'], maternalSources: ['珂赛特'], genderSources: ['男', '女'] }, race: '魔族x西方龙', embryoType: '胎转卵生', gender: '双', weight: 1.0, tendencyAngle: 180, affinity: -35, amnionDurability: 45, talents: [{ skillId: 2, level: -1, exp: -30 }], health: 45 }),
          // 卵胎生・异期复孕，三颗伴生卵；胎父海德不死，轴偏母
          fetus({ embryoId: 104, descentStage: -1, fathers: '海德', fatherDerivedType: '不死', maternalDerivedTypeProgress: 10, selectedFather: '海德', paternityClaims: [{ time: '第五日', content: '珂赛特告诉海德孩子是他的，海德欣然认领。', minutesPassed: 0 }], fatherRace: '人鱼', race: '魔族x人鱼', embryoType: '卵胎生', gender: '女', weight: 0.85, tendencyAngle: 90, affinity: 10, amnionDurability: 70, conceivedAtDays: 30, companionEggCount: 3, tags: ['superfetation'], revealed: true, health: 60 }),
          // 不定型・自交＋雌核
          fetus({ embryoId: 105, descentStage: -2, fathers: '珂赛特', fatherRace: '魔族x史萊姆', race: '魔族x史萊姆', embryoType: '不定型', gender: '女', weight: 0.8, tendencyAngle: 270, affinity: 5, tags: ['gynogenesis'], health: 60 }),
          // 孕中孕：长在 102 体内
          fetus({ embryoId: 106, fathers: '莱昂', fatherRace: '人类', race: '人类', gender: '男', weight: 0.6, affinity: 0, nestedInEmbryoId: 102, conceivedAtDays: 60, tags: ['superfetation', 'nested'], revealed: true, health: 60 }),
          // 1.5.2：卵生宿主里的孕中孕（封在蛋里，随宿主一起产出）
          fetus({ embryoId: 107, fathers: '翼', fatherRace: '鸟族', race: '鸟族', embryoType: '卵生', gender: '女', weight: 0.5, affinity: 5, nestedInEmbryoId: 101, conceivedAtDays: 70, tags: ['superfetation', 'nested'], revealed: true, health: 60 }),
        ],
        // 只固定不定型组织（前壁沾粘宫顶、活性偏低）；其余照胚型自动补：103 已过孕晚转成结晶蛋、104 卵胎生卵黄囊
        nutrients: [organ(9, 'amorphous', [105], { position: at('anterior', -2, -3), efficiency: 0.5 })],
      },
    })),
    // 孕体特写外观全套；外星胎父，轴偏父；开启代谢免疫但仍显示独立症状区块的纯体感 somatic
    黛安娜: female('黛安娜', merge(pregnancy('临产期', 10), {
      base: { age: 29, derivedType: '神祇', build: 65, bust: 85, hip: 85 },
      immune: { metabolism: true },
      display: { skinColor: '#7e4e35', nippleColor: '#3d2c33', nippleSize: 1.6, navel: 'outie', navelSize: 'large', stretchMarks: 'both' },
      visualCue: { type: 'falseContraction', seq: 1 },
      pregnant: {
        fetalEnergyDrain: 1.18,
        prenatalCare: 'devoted',
        somatic: { slot: 0, key: 'breathless' },
        fetuses: [fetus({ embryoId: 701, fathers: '泽塔', fatherRace: '灰人', fatherDerivedType: '星际', maternalDerivedTypeProgress: -40, race: '人类x灰人', gender: '女', weight: 1.3, health: 95, descentStage: -1, affinity: 30, memories: [{ who: '泽塔', kind: 'familiar', count: 3, lastAt: 0 }, { who: 'self', kind: 'knockedOrgan', count: 2, lastAt: 0 }, { who: 'self', kind: 'flipped', count: 1, lastAt: 0 }] })],
        // 单胎前壁：提示只在这种例外才送胎盘
        nutrients: [organ(1, 'placenta', [701], { position: at('anterior', 1, -2), efficiency: 1.1 })],
      },
      somaticBandPool: [
        { title: '神辉发滞', desc: '周身神光被腹中异星胎牵扯得忽明忽暗，走两步便胸口发闷', icon: 'glow' },
        { title: '星频杂音', desc: '耳畔时不时泛起细碎灵能杂讯，像有远方网路在低声回响', icon: 'signal' },
        { title: '腹坠沉压', desc: '临产巨腹沉得连神躯都微微前倾，每迈一步骨盆都发胀', icon: 'pressure' },
      ],
    })),
    // 1.7.1 高耐受扛肚代表：西方龙（耐受 3），临产双龙蛋结晶壳，肚子很大但 burden 仅「略有负担」
    蕾妮亚: female('蕾妮亚', merge(pregnancy('临产期', 14), {
      bio: getRacePhysiologyProfile('西方龙'),
      base: { age: 180, race: '西方龙', bodySize: 5, vitalityLevel: 6, build: 58, bust: 68, hip: 72 },
      display: { skinColor: '#edd8c8' },
      descriptions: {
        normalDescription: desc([['外貌', '红金竖瞳与一对弯曲龙角，披散着暗红长发'], ['神态', '叉腰昂首，对隆起的双蛋龙腹毫不以为意']]),
        pregnantDescription: desc([['孕态', '两颗结晶龙蛋把下腹撑得沉实饱满，但她步伐依旧稳健有力']]),
      },
      pregnant: {
        fetalEnergyDrain: 0.46,
        fetuses: [
          fetus({ embryoId: 951, fathers: '凯', fatherRace: '人类', race: '西方龙', embryoType: '胎转卵生', gender: '女', weight: 1.05, health: 88, descentStage: -1, affinity: 22 }),
          fetus({ embryoId: 952, fathers: '凯', fatherRace: '人类', race: '西方龙', embryoType: '胎转卵生', gender: '男', weight: 1.0, health: 85, descentStage: -2, affinity: 18 }),
        ],
      },
    })),
    // 产兆前驱，半人马兽躯孕肚，臀位，超巨胎，胎动激烈
    赫拉: female('赫拉', {
      bio: getRacePhysiologyProfile('半人马'),
      base: { stage: '产兆前驱', days: 0, eggs: 0, age: 31, race: '半人马', derivedType: '变异', bodySize: 5, vitalityLevel: 6, build: 70, bust: 60, hip: 75 },
      pregnant: {
        effectivePregnantDays: 275, pregnantDays: 261, prodromalOriginStage: '临产期', prodromalRemainingHours: 20, fetalEnergyDrain: 4.9,
        fetuses: [fetus({ embryoId: 801, race: '半人马x人类', gender: '男', weight: 2.1, weightAtConception: 2.0, tendencyAngle: 180, health: 90, descentStage: -1, affinity: 12 })],
        // 边缘前置（1.7.0 只显示，不挡产程）；编号 1 的这个位置不会上移
        nutrients: [organ(1, 'placenta', [801], { position: at('posterior', 2, 0), efficiency: 1 })],
      },
    }),
    // 双胎互锁（原妮拉）
    薇拉丝: female('薇拉丝', {
      bio: getRacePhysiologyProfile('卓尔'),
      base: { stage: '第一产程', days: 0, eggs: 0, age: 120, race: '卓尔', derivedType: '魔导', uterinePressure: 120, build: 45, bust: 50, hip: 55 },
      display: { skinColor: '#7a7390' },
      immune: { realisticLabor: true },
      pregnant: {
        effectivePregnantDays: 275, pregnantDays: 261, laborPhase: '活跃期', presentingEmbryoId: 201, fetalEnergyDrain: 5.4,
        fetuses: [
          fetus({ embryoId: 201, race: '卓尔x人类', weight: 0.95, tendencyAngle: 180, affinity: 5, amnionDurability: 40, descentStage: 0, maternalDerivedTypeProgress: 40, health: 70, memories: [{ who: 202, kind: 'pressing', count: 3, lastAt: 0 }, { who: 202, kind: 'kicked', count: 2, lastAt: 0 }] }),
          fetus({ embryoId: 202, race: '卓尔x人类', fatherDerivedType: '魔导', weight: 0.95, tendencyAngle: 0, affinity: -30, maternalDerivedTypeProgress: 80, amnionDurability: 60, descentStage: 0, inletIntruder: true, health: 65, memories: [{ who: 201, kind: 'pressedBy', count: 3, lastAt: 0 }, { who: 'womb', kind: 'deprived', count: 2, lastAt: 0 }] }),
        ],
        // 各自一块胎盘；第 2 胎的被第 1 胎压住（1.7.1 供给打 8 折，带自动松开时限）
        nutrients: [
          organ(1, 'placenta', [201], { position: at('posterior', -1, -2), efficiency: 1 }),
          organ(2, 'placenta', [202], { position: at('posterior', 1, -2), efficiency: 1, compressedBy: 201, compressedUntil: 36 * 60 }),
        ],
      },
    }),
    // 肩难产（原妲拉）
    布丽姬: female('布丽姬', {
      bio: getRacePhysiologyProfile('矮人'),
      base: { stage: '第二产程', days: 0, eggs: 0, age: 60, race: '矮人', derivedType: '机械', bodySize: 3, vitality: 0, uterinePressure: 150, build: 72, bust: 60, hip: 70 },
      metabolism: { odor: 128 },
      immune: { realisticLabor: true },
      pregnant: {
        effectivePregnantDays: 280, pregnantDays: 266, laborPhase: '胎体娩出', laborBirthNumber: 1, presentingEmbryoId: 301,
        fetuses: [
          fetus({ embryoId: 301, race: '矮人', fatherRace: '矮人', fathers: '铁砧', gender: '男', weight: 1.2, affinity: 10, amnionDurability: 0, descentStage: 3, shoulderDystocia: true, health: 50 }),
          fetus({ embryoId: 302, race: '矮人', fatherRace: '矮人', fathers: '铁砧', weight: 1.0, tendencyAngle: 180, affinity: -10, amnionDurability: 70, descentStage: -1, health: 60 }),
        ],
      },
    }),
    // 延产＋子宫乏力（原芙拉），横位危急＋老化胎盘＋发育明显迟缓
    雪见: female('雪见', {
      bio: getRacePhysiologyProfile('雪族'),
      base: { stage: '延产期', days: 106, eggs: 0, age: 28, race: '雪族', derivedType: '修炼-金丹', uterinePressure: 30, uterineAtony: 2, build: 40, bust: 45, hip: 50 },
      display: { skinColor: '#f9e0cc' },
      metabolism: { sleep: 128 },
      pregnant: {
        effectivePregnantDays: 400, pregnantDays: 386, extensionCount: 3, extensionUntilDays: 420,
        blockage: { key: 'sleep', severity: 0.4 },
        somatic: { slot: 0, key: 'pelvicOverload' },
        fetuses: [fetus({ embryoId: 901, race: '雪族', fatherRace: '雪族', fathers: '冬之狩人', weight: 0.65, weightAtConception: 1.1, tendencyAngle: 90, affinity: 12, descentStage: -1, health: 8 })],
        // 过期老化的胎盘：机能受损、供养很差（1.7.1 真扣供给并拖慢成长）
        nutrients: [organ(1, 'placenta', [901], { position: at('posterior', 0, -3), efficiency: 0.6, integrity: 0.35 })],
      },
      symptomFlavors: {
        'blockage:sleep': '灵台困倦却合不上眼，腹中寒沉压得翻身即醒',
      },
      somaticBandPool: [
        { title: '霜脉凝滞', desc: '丹田寒气被超期孕肚拖得凝滞结霜，四肢隐隐发僵', icon: 'cold' },
        { title: '冰石坠盆', desc: '腹中久滞不落，骨盆像坠了整块寒冰，迈步都吃力', icon: 'pressure' },
        { title: '雪肤紧绷', desc: '肚皮绷得发亮起细霜，轻轻一碰就又紧又痒', icon: 'shell' },
      ],
    }),
    // 产后恢复：经历工具样本另外套用；写实人类原文症状样本（无风味）
    玛格丽特: female('玛格丽特', {
      base: { stage: '产后恢复', days: 10, age: 27, eggs: 0, build: 55, bust: 70, hip: 65, sperms: [{ male: '凯', race: '人类', derivedType: null, value: 140 }] },
      display: { stretchMarks: 'lower' },
      metabolism: { milk: 128 },
      bio: { recoveryDays: 56 },
      experience: { pregnantExperience: 1, naturalBirthExperience: 1 },
      pregnant: { deliveredBulk: 1.2, acceleration: { key: 'milk', severity: 0.3 }, somatic: { key: 'afterpains' } },
      children: [kid({ id: 'mg-1', name: '待命名新生儿', selectedFather: null, gender: '女', race: '人类', fathers: '凯', fatherRace: '人类' })],
    }),
    // 回归期：bsWombReturn 套用
    噗露: female('噗露', { base: { stage: '卵泡期', days: 2, age: 5, race: '史萊姆', derivedType: '器灵', build: 50, bust: 50, hip: 50 } }),
    // 非人形：没有特写
    萝丝: female('萝丝', merge(pregnancy('孕晚期', 20), {
      bio: getRacePhysiologyProfile('触手怪'),
      base: { age: 80, race: '触手怪', derivedType: '咒缚' },
      pregnant: {
        fetuses: Array.from({ length: 8 }, (_, index) => fetus({
          embryoId: 501 + index,
          fathers: '深渊之触', fatherRace: '触手怪', race: '触手怪', embryoType: '卵生', gender: index < 3 ? '女' : ['女', '男', '无', '双'][index % 4],
          weight: 0.35, tendencyAngle: (index * 45) % 360, affinity: [-20, 0, 10, 30][index % 4], health: [90, 60, 40, 75][index % 4], descentStage: -3,
          // 前三颗同卵、晚期分裂：同一个壳（sacId）、共吃一颗卵黄，浓淡表示分得多少
          ...(index < 3 ? { identicalGroup: 501, tags: ['identical'], sacId: 501, supplyShare: [0.45, 0.35, 0.2][index] } : {}),
        })),
        nutrients: [organ(1, 'yolk', [501, 502, 503], { reserve: 0.9 })],
      },
    })),
    // 1.7.2 卵胎生综合样本：六胎（前排 5＋后排 1）、已孵出缺乳＋剩余伴生卵＋相残危机警示＋跨排同壳双黄待破
    珊妮: female('珊妮', merge(pregnancy('孕晚期', 28), {
      bio: getRacePhysiologyProfile('兽耳族-猫'),
      base: { age: 24, race: '兽耳族-猫', build: 45, bust: 52, hip: 56 },
      pregnant: {
        uterineMilk: {
          settledTo: 224,
          ratios: { 601: 0.82, 602: 0.56, 603: 0.34, 604: 0.48 },
          crisis: { victim: 603, eater: 601, at: 224 * 1440 },
        },
        fetuses: [
          fetus({ embryoId: 601, row: 0, lane: 0, descentStage: -3, fathers: '海德', fatherRace: '人鱼', race: '兽耳族-猫x人鱼', embryoType: '卵胎生', gender: '女', weight: 1.15, health: 58, amnionDurability: 0, companionEggCount: 2 }),
          fetus({ embryoId: 602, row: 0, lane: 1, descentStage: -3, fathers: '海德', fatherRace: '人鱼', race: '兽耳族-猫x人鱼', embryoType: '卵胎生', gender: '男', weight: 0.95, health: 34, amnionDurability: 0, companionEggCount: 1 }),
          fetus({ embryoId: 603, row: 0, lane: 0, descentStage: -2, fathers: '海德', fatherRace: '人鱼', race: '兽耳族-猫x人鱼', embryoType: '卵胎生', gender: '女', weight: 0.78, health: 8, healthWarned: true, amnionDurability: 0, companionEggCount: 0 }),
          fetus({ embryoId: 604, row: 0, lane: 1, descentStage: -2, fathers: '海德', fatherRace: '人鱼', race: '兽耳族-猫x人鱼', embryoType: '卵胎生', gender: '男', weight: 0.9, health: 28, amnionDurability: 0, companionEggCount: 3 }),
          // 605（前排）与 606（后排）：异卵跨排同壳双黄，605 卵黄已吃完在卵膜里等破壳
          fetus({ embryoId: 605, row: 0, lane: 0, descentStage: -1, sacId: 605, fathers: '海德', fatherRace: '人鱼', race: '兽耳族-猫x人鱼', embryoType: '卵胎生', gender: '女', weight: 0.92, health: 42, amnionDurability: 100, companionEggCount: 2 }),
          fetus({ embryoId: 606, row: 1, lane: 0, descentStage: -1, sacId: 605, fathers: '海德', fatherRace: '人鱼', race: '兽耳族-猫x人鱼', embryoType: '卵胎生', gender: '男', weight: 0.88, health: 52, amnionDurability: 100, companionEggCount: 4 }),
        ],
        nutrients: [
          organ(1, 'yolk', [601], { state: 'depleted', reserve: 0, integrity: 0 }),
          organ(2, 'yolk', [602], { state: 'depleted', reserve: 0, integrity: 0 }),
          organ(3, 'yolk', [603], { state: 'depleted', reserve: 0, integrity: 0 }),
          organ(4, 'yolk', [604], { state: 'depleted', reserve: 0, integrity: 0 }),
          organ(5, 'yolk', [605], { state: 'active', reserve: 0, integrity: 0.75 }),
          organ(6, 'yolk', [606], { state: 'active', reserve: 0.22, integrity: 0.75 }),
        ],
      },
    })),
    // 1.7.6：豕族（urogenital 共道＋多乳列孕肚＋妊娠耐痛／光环增益）
    桃豚: female('桃豚', merge(pregnancy('孕中期', 22), {
      bio: getRacePhysiologyProfile('豕族'),
      base: { age: 25, race: '豕族', outletLayout: 'urogenital', build: 58, bust: 66, hip: 68 },
      descriptions: { normalDescription: desc([['外貌', '圆润粉嫩的豕族姑娘，一对微卷垂耳与柔软粉腹'], ['神态', '哼着小调，双手托着圆滚的孕肚']]) },
      intimacy: { 凯: { count: 6, effective: 5, lastMinutes: 0, compatLabel: '恰好契合' } },
      pregnant: {
        prenatalCare: 'attentive',
        boons: { need: { key: 'pain', since: 0, until: 4 * 1440 }, halo: { since: 0, until: 4 * 1440, target: '凯' } },
        fetuses: [
          fetus({ embryoId: 1101, fathers: '凯', fatherRace: '人类', race: '豕族x人类', gender: '女', weight: 1.0, affinity: 16, health: 82 }),
          fetus({ embryoId: 1102, fathers: '凯', fatherRace: '人类', race: '豕族x人类', gender: '男', weight: 0.96, affinity: 14, health: 78 }),
          fetus({ embryoId: 1103, fathers: '凯', fatherRace: '人类', race: '豕族x人类', gender: '女', weight: 0.92, affinity: 18, health: 80 }),
        ],
      },
    })),
    // 1.7.6：蜂鸟假孕期＋需求变速＋跨人认知＋伴孕反应
    霓羽: female('霓羽', {
      bio: getRacePhysiologyProfile('蜂鸟'),
      base: { stage: '假孕期', days: 18, eggs: 0, age: 21, race: '蜂鸟', bodySize: 2.6, build: 34, bust: 36, hip: 42 },
      descriptions: { normalDescription: desc([['外貌', '翠金虹羽在肩背闪光，身形纤巧轻盈'], ['神态', '捧着微微发胀的小腹，满眼期待']]) },
      belief: { pregnancyBelief: 'convinced', gestationDays: 24, fetusCount: 1 },
      pregnant: { pseudoKey: 'pseudo:霓羽:0', pseudoDurationDays: 42, pseudoNatural: true, pregnantDays: 18, effectivePregnantDays: 18 },
    }),
    // 1.7.6：摩羯育儿袋预设＋神祇正极星辉光晕＋跨人认知对照
    星角: female('星角', merge(pregnancy('孕晚期', 10), {
      bio: getRacePhysiologyProfile('摩羯'),
      base: { age: 160, race: '摩羯', derivedType: '神祇', pouch: true, build: 46, bust: 52, hip: 58 },
      metabolism: { flux: 120 },
      descriptions: { normalDescription: desc([['外貌', '星纹弯角、深海青鳞覆过下胯，腹下有护幼星袋'], ['神态', '神色沉静，习惯用披肩掩住隆起的双卵']]) },
      pregnant: {
        fetuses: [
          fetus({ embryoId: 1201, fathers: '凯', fatherRace: '人类', race: '摩羯', embryoType: '胎转卵生', gender: '女', weight: 1.05, affinity: 20, health: 86 }),
          fetus({ embryoId: 1202, fathers: '凯', fatherRace: '人类', race: '摩羯', embryoType: '胎转卵生', gender: '男', weight: 0.98, affinity: 15, health: 84 }),
        ],
      },
    })),
    // 1.8.0：冢雉族体外单颗孵蛋（温控热堆＋壳伤预警）与早孵体弱雏鸟
    烬羽: female('烬羽', {
      bio: getRacePhysiologyProfile('冢雉族'),
      base: { stage: '产后恢复', days: 6, eggs: 0, age: 26, race: '冢雉族', build: 48, bust: 50, hip: 56 },
      descriptions: { normalDescription: desc([['外貌', '褐灰横斑羽配赭橙喉胸斑，眼尾带着暖红'], ['神态', '细心拨弄着温热腐叶土堆，留神每颗蛋的温度']]) },
      experience: { pregnantExperience: 1, naturalBirthExperience: 1 },
      hatchingEggs: [
        {
          id: 'egg-megapode-1', birthPregnancy: 'preg-megapode-1', mode: 'natural',
          laidAtMinute: 0, settledAtMinute: 0, incubatedDays: 34, hatchDays: 84,
          shellIntegrity: 0.96, membrane: 0.96,
          care: { site: 'environment', holder: null, heat: null },
          members: [{ embryoId: 1301, race: '冢雉族', gender: '女', sexRoll: 48, health: 84, reserve: 0.85, fathers: '凯', fatherRace: '人类', embryoType: '卵生' }],
        },
        {
          id: 'egg-megapode-2', birthPregnancy: 'preg-megapode-1', mode: 'natural',
          laidAtMinute: 0, settledAtMinute: 0, incubatedDays: 52, hatchDays: 84,
          shellIntegrity: 0.65, membrane: 0.72,
          care: { site: 'environment', holder: null, heat: null },
          members: [{ embryoId: 1302, race: '冢雉族', gender: '男', sexRoll: 62, health: 68, reserve: 0.7, fathers: '凯', fatherRace: '人类', embryoType: '卵生' }],
        },
        {
          id: 'egg-megapode-3', birthPregnancy: 'preg-megapode-1', mode: 'natural',
          laidAtMinute: 0, settledAtMinute: 0, incubatedDays: 60, hatchDays: 84,
          shellIntegrity: 0.02, membrane: 0, breach: true,
          care: { site: 'environment', holder: null, heat: null },
          members: [
            { embryoId: 1303, race: '冢雉族', gender: '女', health: 52, reserve: 0.78, fathers: '凯', fatherRace: '人类', embryoType: '卵生' },
            { embryoId: 1304, race: '冢雉族', gender: '男', health: 15, reserve: 0.3, rescue: { settledAt: 0, gained: 0 }, fathers: '凯', fatherRace: '人类', embryoType: '卵生' },
          ],
        },
      ],
      children: [
        kid({ id: 'mp-1', name: '早雏', gender: '女', race: '冢雉族', fathers: '凯', fatherRace: '人类', age: 0.01, birth: { frailDays: 18 } }),
      ],
    }),
    // 1.8.0：足具虫族育儿袋自动袋孵＋叠片甲壳＋魔导正极电弧光晕
    潮甲: female('潮甲', {
      bio: getRacePhysiologyProfile('足具虫族'),
      base: { stage: '产后恢复', days: 4, eggs: 0, age: 30, race: '足具虫族', derivedType: '魔导', pouch: true, build: 52, bust: 48, hip: 60 },
      metabolism: { flux: 115 },
      descriptions: { normalDescription: desc([['外貌', '深海灰青叠片甲壳与浅白软腹，下腹覆卵板微微鼓起'], ['神态', '指尖跃动淡青魔纹，稳稳护着腹袋里的卵']]) },
      experience: { pregnantExperience: 1, naturalBirthExperience: 1 },
      hatchingEggs: [
        {
          id: 'egg-isopod-1', birthPregnancy: 'preg-isopod-1', mode: 'natural',
          laidAtMinute: 0, settledAtMinute: 0, incubatedDays: 18, hatchDays: 56,
          shellIntegrity: 0.94, membrane: 0.95,
          care: { site: 'pouch', holder: null, heat: null },
          members: [{ embryoId: 1401, race: '足具虫族', gender: '女', health: 88, reserve: 0.9, fathers: '凯', fatherRace: '人类', embryoType: '卵生' }],
        },
      ],
    }),
    // 1.8.0：河狸族（urogenital 共道＋厚短毛多乳列＋修炼正极炁流＋妊娠目标天数变速）
    林溪: female('林溪', merge(pregnancy('孕中期', 35), {
      bio: getRacePhysiologyProfile('河狸族'),
      base: { age: 24, race: '河狸族', derivedType: '修炼', outletLayout: 'urogenital', build: 56, bust: 58, hip: 64 },
      metabolism: { flux: 110 },
      descriptions: { normalDescription: desc([['外貌', '厚实栗褐防水绒毛配奶油软腹，身后一条宽扁鳞尾'], ['神态', '盘膝吐纳温养腹中灵胎，周身浮着淡淡青金炁流']]) },
      pregnant: {
        fetuses: [
          fetus({ embryoId: 1501, fathers: '凯', fatherRace: '人类', race: '河狸族', gender: '女', weight: 1.0, affinity: 22, health: 88 }),
          fetus({ embryoId: 1502, fathers: '凯', fatherRace: '人类', race: '河狸族', gender: '男', weight: 0.95, affinity: 18, health: 85 }),
        ],
      },
    })),
    // 1.8.0：八咫乌（胎转卵生＋月轮胸斑＋黑羽腹背＋妖怪正极妖焰光晕）
    玄曜: female('玄曜', merge(pregnancy('孕晚期', 18), {
      bio: getRacePhysiologyProfile('八咫乌'),
      base: { age: 340, race: '八咫乌', derivedType: '妖怪', build: 44, bust: 52, hip: 54 },
      metabolism: { flux: 125 },
      descriptions: { normalDescription: desc([['外貌', '墨黑羽肤映着胸口一轮赤金月纹，眼瞳如日蚀般灼亮'], ['神态', '轻拂腹中两枚灼热日卵，周身妖焰微扬']]) },
      pregnant: {
        fetuses: [
          fetus({ embryoId: 1601, fathers: '凯', fatherRace: '人类', race: '八咫乌', embryoType: '胎转卵生', gender: '女', weight: 1.12, affinity: 28, health: 92 }),
          fetus({ embryoId: 1602, fathers: '凯', fatherRace: '人类', race: '八咫乌', embryoType: '胎转卵生', gender: '男', weight: 1.04, affinity: 20, health: 88 }),
        ],
      },
    })),
    // 1.8.2：鳄族（TSD 感温性别、手动偏热环境、巢穴设备、修壳、秘密换卵、族谱孵育摘要）
    泽鳞: female('泽鳞', {
      bio: getRacePhysiologyProfile('鳄族'),
      base: { stage: '产后恢复', days: 6, eggs: 0, age: 42, race: '鳄族', build: 58, bust: 54, hip: 64 },
      envHeat: 'hot',
      envHeatUntilMinute: 720,
      descriptions: { normalDescription: desc([['外貌', '暗碧鳄鳞延至肩背，琥珀竖瞳沉静锐利'], ['神态', '守在暖砂巢边仔细察看蛋壳温度与裂纹']]) },
      experience: { pregnantExperience: 2, naturalBirthExperience: 2 },
      hatchingEggs: [
        {
          id: 'egg-croc-1', birthPregnancy: 'preg-croc-2', mode: 'natural',
          laidAtMinute: 0, settledAtMinute: 0, incubatedDays: 28, hatchDays: 80,
          shellIntegrity: 0.78, membrane: 0.96,
          repair: { day: 18, degree: 'significant' },
          care: { site: 'environment', holder: null, heat: null, nestId: 'nest-1' },
          members: [{ embryoId: 1701, race: '鳄族', gender: '未定', sexRoll: 42, health: 90, reserve: 0.92, fathers: '凯', fatherRace: '人类', embryoType: '卵生' }],
        },
        {
          id: 'egg-croc-2', birthPregnancy: 'preg-croc-2', mode: 'natural',
          laidAtMinute: 0, settledAtMinute: 0, incubatedDays: 26, hatchDays: 80,
          shellIntegrity: 0.95, membrane: 0.98,
          care: { site: 'pouch', holder: '阿米特', heat: null, nestId: null },
          members: [{ embryoId: 1702, race: '鳄族', gender: '未定', health: 92, reserve: 0.94, fathers: '凯', fatherRace: '人类', embryoType: '卵生' }],
        },
        {
          id: 'egg-croc-3', birthPregnancy: 'preg-croc-2', mode: 'natural',
          laidAtMinute: 0, settledAtMinute: 0, incubatedDays: 20, hatchDays: 80,
          shellIntegrity: 0.88, membrane: 0.94,
          care: { site: 'environment', holder: null, heat: 'cool', nestId: 'nest-2' },
          secrecy: { knownBy: ['索菲亚'], believed: { location: { type: 'nest', nestId: 'nest-1' }, care: { site: 'environment' } } },
          members: [{ embryoId: 1703, race: '鳄族', gender: '未定', health: 86, reserve: 0.9, fathers: '凯', fatherRace: '人类', embryoType: '卵生' }],
        },
      ],
      children: [
        kid({
          id: 'croc-c1', name: '青牙', gender: '女', race: '鳄族', fathers: '凯', fatherRace: '人类', age: 1,
          incubation: {
            caregivers: [{ name: '泽鳞', broodDays: 24.5, pouchDays: 0 }, { name: '阿米特', broodDays: 0, pouchDays: 12 }],
            hatchedBy: '泽鳞',
            partial: true,
          },
          secrecy: { knownBy: ['索菲亚'] },
        }),
      ],
    }),
    // 1.8.2：阿米特（胎转卵生＋新增预设育儿袋＋代孵袋内蛋＋4D 保暖/掀解状态）
    阿米特: female('阿米特', merge(pregnancy('孕晚期', 24), {
      bio: getRacePhysiologyProfile('阿米特'),
      base: { age: 180, race: '阿米特', pouch: true, build: 62, bust: 60, hip: 68 },
      envHeat: 'hot',
      envHeatUntilMinute: 1440,
      descriptions: { normalDescription: desc([['外貌', '鳄首狮鬃与厚实河马下腹，金饰腰带斜托着沉甸甸的孕腹与育儿袋'], ['神态', '护着袋里寄孵的鳄卵，眉间带着热气蒸腾的微汗']]) },
      pregnant: {
        fetuses: [
          fetus({ embryoId: 1801, fathers: '凯', fatherRace: '人类', race: '阿米特', embryoType: '胎转卵生', gender: '女', weight: 1.18, affinity: 30, health: 94 }),
        ],
      },
    })),
    // 1.8.2：星之彩（不定型新族、非孕衣着保暖与掀解状态）
    星澜: female('星澜', {
      bio: getRacePhysiologyProfile('星之彩'),
      base: { stage: '卵泡期', days: 4, eggs: 1, age: 120, race: '星之彩', build: 36, bust: 42, hip: 44 },
      descriptions: { normalDescription: desc([['外貌', '半透明虹彩水母般的星辉躯壳，在暗处泛出难以名状的异色微光'], ['神态', '静静漂浮，折射着周遭温度的微妙起伏']]) },
    }),
    // 1.8.3：双身份综合（本人妊娠＋对两位对象的亲职五轴＋常驻五轴含 0 与 100＋已封存历史）
    月衡: female('月衡', merge(pregnancy('孕中期', 42), {
      bio: getRacePhysiologyProfile('精灵'),
      base: { age: 165, race: '精灵', physique: 'female', frame: 50, muscle: 58, build: 48, bust: 45, hip: 54, bodyChangedAtMinute: null },
      display: { skinColor: '#f5dec9', nippleColor: '#c98882' },
      descriptions: { normalDescription: desc([['外貌', '银灰长发束在肩侧，兼具卵方与精方双重身份，身形匀称挺拔'], ['神态', '一手轻按微隆的孕腹，一手记录着伴侣们的孕程变化']]) },
      pregnant: {
        pregnancyKey: 'preg-yueheng-1',
        fetuses: [
          fetus({ embryoId: 1901, fathers: '霜华', fatherRace: '人类', race: '精灵x人类', gender: '女', weight: 1.02, affinity: 26, health: 92 }),
        ],
      },
      psychology: {
        version: 183,
        enabled: true,
        constant: { mastery: 76, conceptionDesire: 0, impregnationDesire: 100, autonomy: 70, confidence: 64 },
        pregnancy: { preg: 'preg-yueheng-1', acceptance: 82, pregnancyEnjoyment: null, stance: 55, parentalResponsibility: 90, birthConfidence: 48 },
        archives: [
          { preg: 'preg-yueheng-0', outcome: 'birth', endedAtMinute: 0, values: { acceptance: 68, pregnancyEnjoyment: 74, stance: 50, parentalResponsibility: 84, birthConfidence: 60 } },
        ],
      },
      diary: [{ time: '新历9年 一月5日', content: '自己怀着霜华的孩子，同时也牵挂着汐与诺艾尔的孕况。' }],
      cognitionRecords: [{ id: 'yh:1', sequence: 1, time: '新历9年 一月5日', method: 'prenatal', content: '确认腹中单胎发育安稳。', minutesPassed: 0, storyDayIndex: 0 }],
    })),
  };

  const sires = {
    凯: {
      race: '人类', age: 32, bodySize: 4.5, isHere: true,
      spermQuality: 1.4, swordOffset: 0.5, reserve: 0.65, reserveAt: 0, lastEjaculationAt: 0,
      descriptions: { normalDescription: desc([['外貌', '黑发、宽厚魁梧的男体格，肌肉分明，左眉一道旧疤'], ['性器', '粗长，青筋明显'], ['行动', '靠在门边看着她']]) },
      profile: {
        base: { physique: 'male', frame: 85, muscle: 86, build: 62, bust: 0, hip: 52, vitalityLevel: 5, vitality: 155, psyStressLevel: 4, psyStress: 48, libido: 68, selfCareLevel: 'normal', bodyChangedAtMinute: null },
        immune: { metabolism: true },
        psychology: {
          version: 183, enabled: true,
          constant: { mastery: 58, conceptionDesire: null, impregnationDesire: 74, autonomy: 82, confidence: 60 },
          pregnancy: null, archives: [],
        },
        diary: [{ time: '新历9年 一月5日', content: '替诺艾尔和霓羽备好了温热的草药汤。' }],
        cognitionRecords: [{ id: 'kai:1', sequence: 1, time: '新历9年 一月5日', method: 'informed', content: '得知诺艾尔胎气略虚，决定多留些时日陪在身旁。', minutesPassed: 0, storyDayIndex: 0 }],
      },
    },
    // 1.8.3：女体格纯精方（女 A，解除代谢免疫＋衣柜＋日记＋心情＋四页追踪）
    霜华: {
      race: '人类', age: 24, bodySize: 4, isHere: true,
      spermQuality: 1.5, swordOffset: 0.25, reserve: 0.72, reserveAt: 0, lastEjaculationAt: 0,
      descriptions: { normalDescription: desc([['外貌', '纤细却带着利落肌理的女体格纯精方，银蓝短发，目光沉静'], ['神态', '习惯打理好日常起居与衣着，说话简洁直白']]) },
      profile: {
        base: { physique: 'female', frame: 25, muscle: 65, build: 45, bust: 35, hip: 50, vitalityLevel: 5, vitality: 148, psyStressLevel: 4, psyStress: 52, libido: 42, selfCareLevel: 'diligent', bodyChangedAtMinute: null },
        immune: { metabolism: false },
        metabolism: { hunger: 28, sleep: 22, excretion: 18, odor: 10 },
        display: { skinColor: '#f3dfd0', nippleColor: '#c98d84' },
        psychology: {
          version: 183, enabled: true,
          constant: { mastery: 72, conceptionDesire: null, impregnationDesire: 40, autonomy: 84, confidence: null },
          pregnancy: null, archives: [],
        },
        diary: [{ time: '新历9年 一月5日', content: '身为纯精方也照常记日记与打理衣柜，今天去探望了汐与月衡。' }],
        cognitionRecords: [{ id: 'sh:1', sequence: 1, time: '新历9年 一月5日', method: 'informed', content: '月衡告知自己已怀胎，决定承担共同亲职。', minutesPassed: 0, storyDayIndex: 0 }],
      },
    },
    [USER_NAME]: {
      race: '人类', age: 25, isHere: true, fetalGuard: true,
      descriptions: { normalDescription: desc([['外貌', '背着行囊的旅人']]) },
      profile: {
        base: { physique: 'male', frame: 50, muscle: 55, build: 50, bust: 0, hip: 50, vitalityLevel: 4, vitality: 125, psyStressLevel: 4, psyStress: 40, libido: 35, selfCareLevel: 'normal', bodyChangedAtMinute: null },
        immune: { metabolism: true },
        psychology: {
          version: 183, enabled: false,
          constant: { mastery: 50, conceptionDesire: null, impregnationDesire: 50, autonomy: 50, confidence: 50 },
          pregnancy: null, archives: [],
        },
        diary: [{ time: '新历9年 一月5日', content: '玩家角色默认关闭繁育心情，但日记与认知纪录照常保留显示。' }],
        cognitionRecords: [{ id: 'u:1', sequence: 1, time: '新历9年 一月5日', method: 'informed', content: '知道汐正怀着自己的海马双胎。', minutesPassed: 0, storyDayIndex: 0 }],
      },
    },
    莱昂: { race: '人类', derivedType: '血族', age: 27, isHere: false },
    卡尔: { race: '[血族]人类', age: 140, bodySize: 4, isHere: false },
    海德: { race: '人鱼', derivedType: '不死', age: 300, isHere: false },
    泽塔: { race: '灰人', derivedType: '星际', age: 60, bodySize: 3, isHere: false },
    深渊之触: { race: '触手怪', age: 500, bodySize: 6, isHere: false, descriptions: { normalDescription: desc([['外貌', '一团缠绕的深色触手，中央有一只眼']]) } },
    // 季节性纯精方（1.5.2）+ 1.8.2 环境温度覆盖样例
    格雷: { race: '兽耳族-狼', derivedType: '兽化', age: 28, bodySize: 4.5, isHere: true, envHeat: 'cool', envHeatUntilMinute: 960, descriptions: { normalDescription: desc([['外貌', '高大的狼耳男人，颈后一道爪痕'], ['行动', '在角落里来回踱步']]) } },
    // 双身份精方侧（不含 profile，共用资料读卵方那份）
    晴岚: { race: '妖狐', isHere: true, skills: [{ skillId: 6, level: 2, exp: 40 }], descriptions: { normalDescription: desc([['性器', '狐尾间藏着一根细长的']]) } },
    月衡: { spermQuality: 1.6, swordOffset: 0, reserve: 0.9, reserveAt: 0, lastEjaculationAt: 0 },
  };

  const nests = [
    { id: 'nest-1', name: '暖砂孵巢', device: { on: true, heat: 'hot' } },
    { id: 'nest-2', name: '凉荫石窝', device: null },
  ];

  return { characters, sires, skillCatalog, nextSkillId: 8, nests, nextNestId: 3 };
}

/** 衣着、转化、回归、经历都走公开工具；失败就丢出来，免得静默留下半套样本 */
export function applyRosterTools(chatState) {
  const call = (name, args, sourceId) => {
    const result = applyToolCall(chatState, { name, arguments: args, ...(sourceId ? { sourceId } : {}) });
    if (!result.applied) throw new Error(`测试页样本未套用：${name} ${JSON.stringify(args)} → ${result.message}`);
    return result;
  };
  const wear = (female, items, outfit) => {
    for (const item of items) call('bsAddWardrobeItem', { female, item });
    call('bsChangeOutfit', { female, ...outfit });
  };
  const fit = (masking, support, capacity, convenience) => ({ masking, support, capacity, convenience });

  wear('卡蜜拉', [
    { name: '哥德礼服', note: '黑红层叠蕾丝，高领。', slot: 'main', fitProfile: fit('high', 'normal', 'fitted', 'inconvenient') },
    { name: '天鹅绒披风', note: '暗红内衬。', slot: 'accessory', category: 'outerwear', effects: ['masking_up'] },
  ], { mainItemId: '哥德礼服', accessoryItemIds: ['天鹅绒披风'] });
  wear('索菲亚', [
    { name: '白色连身裙', note: '及膝雪纺，方领。', slot: 'main', parts: ['连身裙'], fitProfile: fit('medium', 'normal', 'fitted', 'normal') },
    { name: '衬衫牛仔裤', note: '白衬衫配直筒牛仔裤。', slot: 'main', parts: ['白衬衫', '牛仔裤'], fitProfile: fit('high', 'normal', 'fitted', 'convenient') },
    { name: '蕾丝内衣', note: '浅色蕾丝，贴身。', slot: 'accessory', category: 'underwear', effects: ['support_up'] },
    { name: '针织外套', note: '米色开衫。', slot: 'accessory', category: 'outerwear', effects: ['masking_up'] },
  ], { mainItemId: '白色连身裙', accessoryItemIds: ['蕾丝内衣', '针织外套'], wearState: '敞开' });
  wear('小茉', [{ name: '兔女郎装', note: '黑色高衩连身衣配网袜。', slot: 'main', fitProfile: fit('low', 'strong', 'tight', 'inconvenient') }], { mainItemId: '兔女郎装' });
  wear('银月', [{ name: '宽松长袍', note: '月白丝袍，腰间系带。', slot: 'main', fitProfile: fit('high', 'none', 'loose', 'convenient') }], { mainItemId: '宽松长袍' });
  wear('诺艾尔', [
    { name: '托腹孕妇裙', note: '魔法伸缩布料，前片加厚托住孕肚。', slot: 'main', fitProfile: fit('high', 'strong', 'stretch', 'normal'), maternity: true },
    { name: '孕肚托带', note: '宽版弹力托带。', slot: 'accessory', category: 'support', effects: ['support_up', 'capacity_up'], maternity: true },
  ], { mainItemId: '托腹孕妇裙', accessoryItemIds: ['孕肚托带'] });
  // 借穿：临时衣物，不进衣柜
  call('bsChangeOutfit', { female: '汐', scope: 'temporary', main: { name: '借来的宽大衬衫', note: `${USER_NAME}的白衬衫，下摆盖到尾根。`, fitProfile: fit('medium', 'none', 'loose', 'convenient') } });
  wear('珂赛特', [{ name: '紧身晚礼服', note: '酒红缎面鱼尾裙，孕前订做。', slot: 'main', fitProfile: fit('medium', 'normal', 'tight', 'inconvenient') }], { mainItemId: '紧身晚礼服' });
  call('bsChangeOutfit', { female: '黛安娜', mainItemId: 0 });
  wear('蕾妮亚', [{ name: '暗红龙鳞战裙', note: '侧开叉弹性革裙，腰腹留出宽裕护片。', slot: 'main', fitProfile: fit('medium', 'strong', 'stretch', 'convenient'), maternity: true }], { mainItemId: '暗红龙鳞战裙' });
  wear('赫拉', [
    { name: '马甲背心', note: '皮革短背心。', slot: 'main', fitProfile: fit('medium', 'normal', 'fitted', 'convenient') },
    { name: '兽躯托带', note: '从马背绕到马腹的宽皮带，托住下垂的孕肚。', slot: 'accessory', category: 'support', effects: ['support_up', 'capacity_up'], maternity: true },
  ], { mainItemId: '马甲背心', accessoryItemIds: ['兽躯托带'] });
  wear('薇拉丝', [{ name: '产袍', note: '前开的宽松白袍。', slot: 'main', fitProfile: fit('medium', 'none', 'loose', 'convenient') }], { mainItemId: '产袍', wearState: '撩起' });
  wear('布丽姬', [{ name: '锻造工作服', note: '帆布连身工作服，满是油污。', slot: 'main', fitProfile: fit('high', 'normal', 'fitted', 'normal') }], { mainItemId: '锻造工作服', wearState: '撕开' });
  wear('雪见', [{ name: '白无垢', note: '层层裹紧的白绢和服。', slot: 'main', fitProfile: fit('high', 'normal', 'tight', 'inconvenient') }], { mainItemId: '白无垢' });
  wear('玛格丽特', [
    { name: '孕妇裙', note: '高腰伞形，弹性面料。', slot: 'main', fitProfile: fit('medium', 'normal', 'stretch', 'normal') },
    { name: '哺乳内衣', note: '前开扣。', slot: 'accessory', category: 'underwear', effects: ['support_up'] },
  ], { mainItemId: '孕妇裙', accessoryItemIds: ['哺乳内衣'] });

  // 1.7.1 保胎药与体重药：给望舒套「保胎药」、黛安娜套「增重药」、玛格丽特套「减重药」
  setDrugCatalogProvider(() => DEFAULT_DRUG_CATALOG);
  call('bsReproductiveIntervention', { female: '望舒', drug: '保胎药' });
  call('bsReproductiveIntervention', { female: '黛安娜', drug: '增重药' });
  call('bsReproductiveIntervention', { female: '玛格丽特', drug: '减重药' });

  // 胎内回归，再把剩余时间拨到四成（撑满之痛约 2.4）
  call('bsWombReturn', { female: '噗露', returner: '小史', returnerRace: '史萊姆', hours: 20 });
  chatState.characters['噗露'].profile.pregnant.wombReturn.remainingHours = 8;
  // 只有饰品：主衣着全裸
  call('bsChangeOutfit', { female: '噗露', mainItemId: 0, accessories: [{ name: '铃铛项圈', note: '红绳系着的小铜铃。', category: 'ornament', effects: [] }], scope: 'owned' });

  // 转化：卡蜜拉初拥银月（花 30 小时，拨到 18 小时过半）；珂赛特先被初拥，再服丹换修炼引起排斥（48 小时，拨到 12 小时）
  call('bsRecordExperience', { female: '银月', action: 'transform', time: '霜月一日夜', derivedType: '血族', partner: '卡蜜拉', content: '被卡蜜拉咬住颈侧初拥', hours: 30 });
  shiftTransform(chatState.characters['银月'].profile, 18);
  call('bsRecordExperience', { female: '珂赛特', action: 'transform', time: '霜月三日', derivedType: '血族', partner: '卡蜜拉', content: '被卡蜜拉初拥' });
  call('bsRecordExperience', { female: '珂赛特', action: 'transform', time: '霜月九日', derivedType: '修炼', content: '服下洗髓丹，逼出血族之血', hours: 48 });
  shiftTransform(chatState.characters['珂赛特'].profile, 12);

  // 产后恢复的经历样本（七种 action、五种认知方式）
  const samples = [
    { action: 'date', time: '旅途第1日', partner: '旧恋人' },
    { action: 'date', time: '旅途第2日', partner: '凯' },
    { action: 'date', time: '旅途第3日', partner: '莉雅' },
    { action: 'breakup', time: '旅途第4日', partner: '旧恋人' },
    { action: 'marry', time: '旅途第5日', partner: '前配偶' },
    { action: 'divorce', time: '旅途第6日', partner: '前配偶' },
    { action: 'marry', time: '旅途第7日', partner: '莱昂' },
    { action: 'marry', time: '旅途第8日', partner: '莉雅' },
    { action: 'cognition', time: '旅途第28日', method: 'perception', content: '月经迟迟没来，她注意到身体变化，但以为只是旅途劳累。' },
    { action: 'cognition', time: '旅途第30日', method: 'guess', content: '她猜测自己可能怀孕，尚未确认。' },
    { action: 'cognition', time: '旅途第35日', method: 'informed', content: '助产士告诉她可能怀孕；她听进了建议，但仍有疑虑。' },
    { action: 'cognition', time: '旅途第42日', method: 'test', content: '验孕结果呈阳性，她据此相信自己已经怀孕。' },
    { action: 'cognition', time: '旅途第100日', method: 'prenatal', content: '产检时被告知是一名单胎。' },
    { action: 'child', time: '产后第10日', childIndex: 0, name: '星禾' },
    { action: 'claim', time: '产后第10日', childIndex: 0, content: '玛格丽特对莱昂说星禾是他的孩子，莱昂当场认领。', selectedFather: '莱昂' },
  ];
  samples.forEach((args, index) => call('bsRecordExperience', { female: '玛格丽特', ...args }, `harness:margaret:${index}`));
  // 索菲亚的关系
  call('bsRecordExperience', { female: '索菲亚', action: 'date', time: '旅途第2日', partner: '凯' }, 'harness:sophia:0');
  call('bsRecordExperience', { female: '索菲亚', action: 'marry', time: '十年前', partner: '泽塔' }, 'harness:sophia:1');

  // 1.7.6 & 1.8.0 公开工具样本：三轴变速、跨人妊娠认知、伴孕、体外孵蛋照护与外伤
  call('bsRecordExperience', { female: '桃豚', action: 'date', time: '霜月一日', partner: '凯' }, 'harness:v176:taotun:date');
  call('bsRecordExperience', { female: '桃豚', action: 'cognition', time: '霜月六日', method: 'prenatal', content: '产婆诊出三胎皆安稳，嘱她保持好心情。', belief: { pregnancyBelief: 'convinced', fetusCount: 3 } }, 'harness:v176:taotun:cog');
  call('bsRecordExperience', { female: '霓羽', action: 'marry', time: '去年春', partner: '凯' }, 'harness:v176:niyu:marry');
  call('bsPhysiology', { female: '霓羽', action: 'state', time: '霜月八日', content: '高频振翅耗能剧增，各项代谢需求加快。', state: { name: '振翅代谢', duration: 'condition', condition: '停栖静养后消退', need: 1.8 } }, 'harness:v176:niyu:pace');
  call('bsRecordExperience', { female: '凯', subject: '霓羽', action: 'cognition', time: '霜月九日', method: 'informed', content: '霓羽兴冲冲告诉凯自己有孕，凯深信不疑。', belief: { pregnancyBelief: 'convinced', fetusCount: 1 } }, 'harness:v176:niyu:view');
  call('bsRecordExperience', { female: '霓羽', action: 'companion', time: '霜月九日', partner: '凯', content: '凯同住细心照料霓羽，受契约共感触发伴孕反应。', bond: { livingTogether: true, activeCare: true, empathyPact: true, knows: true } }, 'harness:v176:niyu:couvade');
  call('bsRecordExperience', { female: '索菲亚', subject: '星角', action: 'cognition', time: '霜月十日', method: 'prenatal', content: '索菲亚把脉摸出一对星海灵卵，先替她隐瞒。', belief: { pregnancyBelief: 'convinced', fetusCount: 2 } }, 'harness:v176:xingjiao:view1');
  call('bsRecordExperience', { female: '凯', subject: '星角', action: 'cognition', time: '霜月十日', method: 'guess', content: '凯见星角拢紧宽袍，只当她畏寒，完全不知有孕。', belief: { pregnancyBelief: 'unaware' } }, 'harness:v176:xingjiao:view2');
  call('bsIncubateEgg', { eggIds: ['egg-megapode-1'], site: 'environment', heat: 'hot' }, 'harness:v180:jinyu:heat');
  call('bsIncubateEgg', { eggIds: ['egg-megapode-2'], damage: 'significant' }, 'harness:v180:jinyu:dmg');
  call('bsPhysiology', { female: '林溪', action: 'state', time: '霜月十一日', content: '闭关吐纳以灵气温养双胎，将足月期稳住为一百二十天。', state: { name: '温养灵胎', duration: 'pregnancy', gestationDays: 120 } }, 'harness:v180:linxi:pace');

  // 1.8.2：4D 衣着（含腰腹带 waist、保暖与掀解客观状态展示样本；兼容 v1.8.1 合入前与 v1.8.2 合入后）
  wear('阿米特', [
    { name: '织金厚礼袍', note: '沉重多层织锦长袍，高领密扣。', slot: 'main', fitProfile: { masking: 'high', support: 'normal', capacity: 'tight', convenience: 'inconvenient', warmth: 'warm', access: 'hard' } },
    { name: '鳄鳞腰腹带', note: '雕纹金扣宽腰带。', slot: 'accessory', category: 'waist', effects: ['capacity_up', 'warmth_up'] },
  ], { mainItemId: '织金厚礼袍', accessoryItemIds: ['鳄鳞腰腹带'], wearState: '整齐' });
  wear('星澜', [
    { name: '星纱轻裙', note: '半透明轻纱长裙，肩带一拉即解。', slot: 'main', fitProfile: { masking: 'low', support: 'none', capacity: 'loose', convenience: 'convenient', warmth: 'light', access: 'easy' } },
  ], { mainItemId: '星纱轻裙', wearState: '敞开' });
  // 合入前补上与引擎契约一致的派生展示快照（核心合入后会被 describeOutfitClimate 即时计算覆盖）
  if (!chatState.characters['阿米特'].profile.outfit.thermal) {
    chatState.characters['阿米特'].profile.outfit.thermal = {
      known: true, heat: 'hot', source: 'override', clothWarmth: 4, draftPenalty: 0.8, effectiveWarmth: 3.2, bellyHeat: 0.76, drafty: true, highBellyHeat: true,
    };
    chatState.characters['阿米特'].profile.outfit.access = {
      known: true, base: 1, level: 0, label: '困难', hardToVent: true,
    };
  }
  if (!chatState.characters['星澜'].profile.outfit.thermal) {
    chatState.characters['星澜'].profile.outfit.thermal = {
      known: true, heat: 'mild', source: 'season', clothWarmth: 1, draftPenalty: 0.8, effectiveWarmth: 0.2, bellyHeat: 0, drafty: true, highBellyHeat: false,
    };
    chatState.characters['星澜'].profile.outfit.access = {
      known: true, base: 3, level: 3, label: '易掀易解', hardToVent: false,
    };
  }

  // 1.8.3：双身份多情境亲职五轴（月衡对汐与诺艾尔）、纯精方亲职五轴（霜华对月衡、凯对诺艾尔）与纯精方衣柜样例
  chatState.pregnancyViews = [
    ...(Array.isArray(chatState.pregnancyViews) ? chatState.pregnancyViews : []),
    {
      holder: '月衡',
      subject: '汐',
      preg: 'preg-xi-1',
      belief: { pregnancyBelief: 'convinced', fetusCount: 2 },
      parental: { parentalIdentity: 86, offspringAnticipation: 0, parentalDisclosure: 30, parentalResponsibility: 92, partnerCare: 96 },
      parentalMeta: { preg: 'preg-xi-1', basis: 'coparent', births: 0, daily: {} },
      cognitionRecords: [{ id: 'yh-xi:1', time: '新历9年 一月5日', method: 'informed', content: '汐分享了双胎产检情况，月衡决定一同照料。' }],
    },
    {
      holder: '月衡',
      subject: '诺艾尔',
      preg: 'preg-noel-1',
      belief: { pregnancyBelief: 'convinced', fetusCount: 1 },
      parental: { parentalIdentity: 62, offspringAnticipation: 88, parentalDisclosure: null, parentalResponsibility: 70, partnerCare: 80 },
      parentalMeta: { preg: 'preg-noel-1', basis: 'named', births: 0, daily: {} },
      cognitionRecords: [{ id: 'yh-noel:1', time: '新历9年 一月5日', method: 'informed', content: '关切诺艾尔的孕程。' }],
    },
    {
      holder: '霜华',
      subject: '月衡',
      preg: 'preg-yueheng-1',
      belief: { pregnancyBelief: 'convinced', fetusCount: 1 },
      parental: { parentalIdentity: 94, offspringAnticipation: 90, parentalDisclosure: 55, parentalResponsibility: 95, partnerCare: 92 },
      parentalMeta: { preg: 'preg-yueheng-1', basis: 'claims', births: 0, daily: {} },
      cognitionRecords: [{ id: 'sh-yh:1', time: '新历9年 一月5日', method: 'informed', content: '认领月衡腹中的孩子并细心照顾。' }],
    },
    {
      holder: '凯',
      subject: '诺艾尔',
      preg: 'preg-noel-1',
      belief: { pregnancyBelief: 'convinced', fetusCount: 1 },
      parental: { parentalIdentity: 90, offspringAnticipation: 75, parentalDisclosure: 65, parentalResponsibility: 84, partnerCare: 88 },
      parentalMeta: { preg: 'preg-noel-1', basis: 'claims', births: 0, daily: {} },
      cognitionRecords: [{ id: 'kai-noel:1', time: '新历9年 一月5日', method: 'informed', content: '诺艾尔确认怀孕后一直留心她的身体状况。' }],
    },
  ];

  // 纯精方「霜华」自带一套衣柜与当下穿着（纯精方正本在 sires[name].profile）
  if (chatState.sires?.['霜华']?.profile) {
    chatState.sires['霜华'].profile.wardrobe = {
      enabled: true,
      items: [
        { id: 0, name: '全裸', note: '未着衣物。', slot: 'main', masking: 0, capacity: 10, warmth: 0, access: 3 },
        { id: 1, name: '立领骑士衬衫与长裤', note: '利落修身的浅灰衬衣配深蓝长裤。', slot: 'main', masking: 3, capacity: 2, warmth: 2, access: 2 },
      ],
    };
    chatState.sires['霜华'].profile.outfit = {
      mainItemId: 1,
      accessoryItemIds: [],
      transientItems: [],
      wearState: '整齐',
      pregFit: null,
    };
  }
  return samples;
}

/** 测试页要看中段：把转化（与等长的排斥）往前拨 elapsedHours 小时 */
function shiftTransform(profile, elapsedHours) {
  const t = profile?.base?.transforming;
  if (t) {
    t.startedMinutes -= elapsedHours * 60;
    t.untilMinutes -= elapsedHours * 60;
  }
  const crisis = profile?.pregnant?.rejectionCrisis;
  if (crisis) {
    const share = Math.min(1, elapsedHours / crisis.totalHours);
    crisis.remainingHours = Math.max(0, crisis.totalHours - elapsedHours);
    for (const entry of Object.values(crisis.losses || {})) entry.remaining = Math.round(entry.total * (1 - share) * 100) / 100;
  }
}
