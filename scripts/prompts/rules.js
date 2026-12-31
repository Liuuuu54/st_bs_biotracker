// 送给模型的写作规则与提示文字集中在这里，方便逐节检阅。工具说明另在 prompts/tool_definitions.js。
//
// 各节：
//   一、追踪模型：系统提示、变量语义说明、追踪与主线提示词的组装、主线叙事提醒、格式化输出与重答指示
//   二、种族与胚胎设定：种族名录、种族生理、伴生卵、胚胎类型 lore
//   三、注册：注册初始化、精方档案、特殊胎儿来历、初始技能、日记、一次注册附带项
//   四、衣柜：备装与起始着衣
//   五、描述范本与日记写作的预设
//   六、纪录摘要整理：胎儿事件堆与认知纪录压缩时的要点整理
//
// 不在这里的（程序执行结果，和逻辑绑在一起）：
//   - 工具执行后回给模型的系统通知（notify、advisory、工具回传讯息），在 tools.js 各工具里
//   - 手动改楼后的重追判断（edit_gate.js）：给决策接口的选项说明，按改动内容组句
//   - 追踪视角里数值换成的文字刻度（健康、亲密度等），在 tracker.js 的视角投影
import { MOOD_CONSTANT_AXES, MOOD_PREGNANCY_AXES, getConstantAxisKeys } from '../mood_axes.js';
import { BODY_SIZE_INDIVIDUAL, BODY_SIZE_LEVEL_NAMES, computePostpartumRecoveryDays, DERIVED_TYPE_RACES, deriveFetusAncestry, formatBloodline, getAllRaces, getCompanionEggsMeanByRace, getDerivedTypeDisplayName, getDerivedTypeFluxProfile, getDerivedTypeIntroductionLine, getDerivedTypeMetabolismExemptions, getEmbryoTypeByRace, getMergedMetabolismPace, METABOLISM_TYPES, getFetalBulkRatioByRace, getFetalGrowthShapeByRace, getMergedRacePhysiologyProfile, getRaceComponents, getRaceDisplayName, getRaceGroupsByEmbryoType, getRaceInheritanceMode, getRaceIntroductionLine, getRacePhysiologyProfile, getRecoveryCoefficientByRace, isPaternalTie, isRaceInCatalogSelection, normalizeRaceCatalogSelection, RACE_BODY_PLAN_LABELS } from '../race_config.js';
import { deriveFetusTags, describeFetusTags } from '../fetus_tags.js';
import { FETAL_GROWTH_SHAPE_HINTS, FETAL_GROWTH_SHAPE_LABELS, normalizeFetalGrowthShape } from '../fetal_growth.js';
import { GESTATION_SPEED_MAX, GESTATION_SPEED_MIN, LABOR_STAGES, MENSTRUAL_STAGES, PREGNANCY_STAGES } from '../stage_config.js';
import { parseDescriptionGuideFields, stripDescriptionGuideStars } from '../descriptions.js';
import { isProlapseEnabled } from '../prolapse.js';
import { CROSS_RACE_DIFFICULTY_MULTIPLIER, EMBRYO_TYPE_MISMATCH_MULTIPLIER, calculateImplantationDays } from '../calculator.js';
import { isRealisticWorld } from '../world_mode.js';
import { normalizeTargetDays } from '../speed_states.js';
import { DIAPAUSE_MODES, getRaceDiapauseMode } from '../diapause.js';
import { getBaseRaceName } from '../race_config.js';
import { calculatePregnancyPhysiology, isFetusKnownToCharacter } from '../maternal_body.js';
import { getThermalSexRule, summarizeHatchingEggs } from '../egg_incubation.js';
import { getMainlinePlacentaNote } from '../nourishment.js';
import { getActiveCalendar } from '../calendar.js';
import {
  buildNarrativePerspectiveBlock,
  filterDirectorCuesForPerspective,
  normalizeNarrativePerspective,
  projectCharacterPerspectiveProfile,
  sanitizeBeliefForMainline,
  sanitizeLastExamForMainline,
} from './narrative_perspective.js';

export const VITALITY_LEVEL_LABELS = Object.freeze([
  '体质极羸弱，起身、走几步或梳洗都可能耗尽体力，基本日常也常需分段完成',
  '能自理并做轻便杂务，连续走动或久站就需要歇息',
  '能完成日常走动与家务，快走赶路或搬重物仍要分段休息',
  '能连续做完一般强度的差事，如走一段路或搬一批物品，做完需要休息',
  '做完一段费力活动还有余力处理杂事，再做一轮同强度活动前需要休息',
  '能接连做几轮费力活动，如往返搬运重物，之后需要较充分的休息',
  '能把多轮高强度活动排进同一日程，例如负重长途跋涉后还能投入重体力工作',
]);

export const PSY_STRESS_LEVEL_LABELS = Object.freeze([
  '情绪反应近乎机器，连切身的重大事件也几乎不起情绪波澜，主要按事实和目标行动',
  '重要的得失才会明显牵动心绪，日常计划落空通常也能平静处理',
  '日常计划落空时会短暂失落，转去做别的事便能恢复原本的心情',
  '在意的约定取消时会明显失落，往往要等事情告一段落才缓过来',
  '小小的肯定或冷淡的回应就会明显改变心情，事后还会回味或挂心',
  '熟人的一句赞许或责备就能引起强烈的欣喜或难过，当下往往需要停一下才能专注原本的事',
  '还没有明确的赞许或责备，单是熟人的语气或神情略有变化，就可能引起强烈的欣喜、紧张或失落',
]);

// ═══ 一、追踪模型 ════════════════════════════════════════════════

export const DEFAULT_SYSTEM_PROMPT = [
  '你是 AIRP 角色生理状态追踪器的工具调度器。',
  '工具参数中的 female 指「孕育者」——被追踪的承载方，不限定性别；扶她、孕夫、雄性孕育系（如海马族）同样使用该字段。',
  '你要根据角色卡、最近对话、已有状态，决定这次应调用哪些工具更新状态。',
  '只输出 JSON，不要输出额外解释。',
  'JSON 结构必须是：',
  '{',
  '  "tool_calls": [',
  '    {',
  '      "name": "string",',
  '      "arguments": {}',
  '    }',
  '  ],',
  '  "character_checks": [',
  '    { "female": "string", "status": "no_change|updated|present|offscreen" }',
  '  ]',
  '}',
  'character_checks 是逐角色检查清单：必须对 tracked_females 中每名角色恰好输出一笔；只写本轮检查结论，不直接改变状态。真正更新仍必须用 tool_calls。',
  '可用工具会通过 available_tools 传入。只能调用其中存在的工具，参数名必须完全匹配。',
  '没有足够依据时，tool_calls 返回空数组。',
  '如果对话明确发生了时间流逝，优先调用 bsPassedTime。',
  '如果只是活力、情压、性欲、宫压波动，使用 bsUpdateCharacterStatus。',
  '心理数值与主观认知由 bsRecordExperience（action=cognition）记录：用 belief 做局部更新（省略不变、null 清空），并在 psychology 给变化程度；没有独立的心理工具。',
  '剧情出现别人替她做的生殖或产前检查（把脉、超声、法术探查、触诊等；自己验孕不算）时，用 bsReproductiveExam 记录本次检查经过与口头诊断（checkup）及 GM 客观对照（truth）；纯检查不掷骰、不自动改认知、不产生健康增益，角色被告知或相信另用 bsRecordExperience(action=cognition)。',
  '血脉／衍生转化、身体转化（长出或失去阴茎／子宫）、胎儿性转与身体步调具名状态统一使用 bsPhysiology（action=derived / body / fetus / state），不要再用 bsRecordExperience。',
  '如果只是描述文字变化，使用 bsSetDescription。',
  '剧情中出现穿上、脱下、更衣、借穿、被脱除、淋湿更换、洗浴后重新着装等衣着变化时，必须用 bsChangeOutfit 同步当前穿着；只更新衣着描述文字而不换装是错误的。角色获得新长期衣物用 bsAddWardrobeItem，永久失去衣物用 bsChangeOutfit 的 discardItemIds。',
  '可受孕生殖道的插入／精液沉积／拔出用 bsAddSperm 状态机，精方射在体外用它的 action=external；排出既有残留精液用 bsDrainSperm；增减生理需求用 bsAdjustMetabolism。',
  '跨日、重大事件或 notify 提醒时，可用 bsWriteDiary 为角色追加主观日记。',
  '吃药、法术、外力改变生殖状态（事后避孕、避孕药、调经、促排卵、助孕、促分裂、促嵌合），或月经阶段要切换、要照正文对齐时，用 bsReproductiveIntervention；不要用它覆盖正在进行的受精、真妊娠或产程。',
  '剧情以特殊手段让逾期的妊娠延后不生用 bsExtendPregnancy（action=extend），结束延产用 action=induce；延产期间不能用 bsAbortion 或 bsChildbirth。',
  '流产用 bsAbortion；剖腹等手术产（孕晚期排定的、产程中紧急的都算）或立即结束分娩用 bsChildbirth；角色在场状态变化用 bsSetCharacterPresence，参数必须为 female 和 isPresent（布尔值 true/false，不要使用 isHere）。角色明确回到当前场景、重新同行或参与当前互动时应设为 true；明确离开、失联或转为幕外时才设为 false。',
  '腹中胎儿受到伤害（喝酒、外伤、过劳、生病、诅咒）、得到照料治疗（安胎药、实际治疗 treatment、休养、祝福；纯产检无健康增益，用 bsReproductiveExam）、促成转卵（eggTransition），或母胎之间亲近、疏离（母体安抚、胎教，胎儿回应或排斥）时，用 bsFetalEvent 记一件事；吃睡排泄等需求照料系统已自动计入胎儿健康，药效、直接治疗与器官处置同效果不重算，不要重复记。pregnant.pendingOffscreen 是系统照产前护理方针在镜头外补上的日常起伏（数值已结算），用 bsFetalEvent 只需传 female、routineId、content 补写内容，不要另记成新事件。腹中两胎互踢、推挤、依偎用 bsAssistFetalPosition（action=sibling）。剧情明确出现人工胎位操作（转位、托高延后分娩、推送），或胎儿有意识地自己转身、缩回、往下钻时用 bsAssistFetalPosition（后者加 actor=fetus）。',
  '剧情明写直接损伤或修复胎盘、共生核、蛋壳，修复羊膜、宫颈封闭度，处理宫脱（加重、推回、托住、修复），以法术、药物直接增减羊水，或设定／更改镜头外产前护理方针（target=policy，operation=abusive/neglect/normal/attentive/devoted/reset，免 degree，可用于假孕且假孕不产生胎儿事件）时，用 bsReproductiveCare；纯检查读值、持续状态、破水、漏液都已是系统结果，不要记。同一件外伤已用 bsFetalEvent 记过就不再记器官损伤。',
  '不要编造怀孕天数、胎数、流产、分娩或其他高影响事件。',
].join('\n');

const CONDOM_LEVEL_TEXT = {
  poor: '很不牢靠，经常破裂或失效',
  unreliable: '不太牢靠，时有破裂',
  reliable: '大致可靠，偶有意外',
  certain: '不会破裂，只有超过容量才会撑破',
};
const EMERGENCY_LEVEL_TEXT = {
  poor: '效果很差，多半无效',
  unreliable: '时灵时不灵',
  reliable: '多数有效，但不保证',
  certain: '及时使用必定有效',
};

/**
 * 百科的套子可靠度、药物名录里避孕药与事后药的可靠度换成分级描述；0 是本世界没有这种手段，主流与追踪都要知道。
 * 成败一律由系统结算：主流知道「很不牢靠」后曾在同一轮自己写出滑脱、漏出，追踪再照正文改记没戴套，
 * 可靠度抽签根本没发生；所以主流要等下一轮的结果，追踪照实记戴套。
 */
function buildContraceptionBlock(levels, forTracker) {
  if (!levels || typeof levels !== 'object') return '';
  const condom = levels.condom === 'none'
    ? `- 屏障式避孕（套子，或羊肠套、魔法屏障等等效手段）：本世界不存在，剧情不得出现${forTracker ? '；bsAddSperm 不得传 hasCondom=true' : ''}。`
    : CONDOM_LEVEL_TEXT[levels.condom] ? `- 屏障式避孕（套子或世界观中的等效手段）：${CONDOM_LEVEL_TEXT[levels.condom]}。${forTracker ? '正文写到戴着套就传 hasCondom=true，即使正文写了破裂、滑脱或漏出也照传，成败由系统结算，不要改记成没戴套。' : '这一次破没破由系统结算，下一轮才会告诉你；这一轮正文不要自己写破裂、滑脱或漏出，可以写担心。'}` : '';
  const emergency = levels.emergency === 'none'
    ? `- 事后避孕（避孕药，或药草、魔法等等效手段）：本世界不存在，剧情不得出现${forTracker ? '；不得调用 bsReproductiveIntervention effect=emergency' : ''}。`
    : EMERGENCY_LEVEL_TEXT[levels.emergency] ? `- 事后避孕（避孕药或世界观中的等效手段）：${EMERGENCY_LEVEL_TEXT[levels.emergency]}；越晚使用效果越差，着床后无效。${forTracker ? '' : '有没有效由系统结算，角色当下不会知道，正文不要写成已经确定。'}` : '';
  const pill = levels.pill === 'none'
    ? `- 平日服用的避孕药（或药草、魔法等等效手段）：本世界不存在，剧情不得出现${forTracker ? '；不得调用 bsReproductiveIntervention effect=pill' : ''}。` : '';
  return condom || emergency || pill ? ['[本世界的避孕手段]', condom, emergency, pill].filter(Boolean).join('\n') : '';
}

const SELF_TEST_TEXT = {
  auto: '有没有照世界观判断，没有的世界不要写出来；有的话',
  unreliable: '有，但不太准；',
  reliable: '有，大致可靠；',
};

/** 自行验孕（1.8.0）：自己就能做的，与别人做的产检分开 */
function buildSelfTestBlock(key, forTracker, results = null) {
  if (key === 'none') return '[本世界的自行验孕]\n- 验孕棒、试纸，或自己能做的药草、法术检测：本世界不存在，剧情不得出现；只能靠身体变化，或找人诊察。';
  if (!SELF_TEST_TEXT[key]) return '';
  const lines = ['[本世界的自行验孕]', `- 验孕棒、试纸，或自己能做的药草、法术检测：${SELF_TEST_TEXT[key]}只看得出有没有怀孕，看不出胎数、孕周、父亲与健康，太早验会验不出来。`];
  if (forTracker) lines.push('- 正文自己验了，用 bsRecordExperience action=cognition、method=test 照正文记她看到的结果与她信不信；这不是产检，不要用 bsReproductiveExam。');
  else if (results) lines.push(`- 现在验会看到：${Object.entries(results).map(([name, result]) => `${name} ${result}`).join('；')}。只有剧情里真的动手验的那位才写出结果，没验的不要提。`);
  else lines.push('- 结果由系统给：这一轮才刚拿出来验的，写到动手、等待为止，不要自己写出结果。');
  return lines.join('\n');
}

/** 本轮 payload 里真的出现过的胎儿标签；没出现的标签不必浪费 token 去解释 */
// 胎儿来历里角色本人无从知道的：滞育（1.6.4）醒来后就是一般怀孕，她不知道这胎睡过，主线不送
const NARRATIVE_HIDDEN_FETUS_TAGS = new Set(['diapause']);

function stripNarrativeHiddenTags(record) {
  if (!record || typeof record !== 'object') return record;
  const list = Array.isArray(record.tags) ? record.tags : [];
  if (!record.diapause && !record.diapauseRecheck && !list.some((tag) => NARRATIVE_HIDDEN_FETUS_TAGS.has(tag))) return record;
  const { tags: _tags, diapause: _diapause, diapauseRecheck: _recheck, ...rest } = record;
  const tags = list.filter((tag) => !NARRATIVE_HIDDEN_FETUS_TAGS.has(tag));
  return tags.length > 0 ? { ...rest, tags } : rest;
}

function collectRelevantFetusTags(payload = {}) {
  const found = new Set();
  const state = payload?.existing_state;
  if (!state || typeof state !== 'object') return [];
  for (const [name, item] of Object.entries(state)) {
    const carrierName = item?.name || name;
    const profile = item?.profile || {};
    const fetuses = Array.isArray(profile?.pregnant?.fetuses) ? profile.pregnant.fetuses : [];
    const children = Array.isArray(profile?.children) ? profile.children : [];
    for (const record of [...fetuses, ...children]) {
      for (const tag of deriveFetusTags(record, { carrierName })) {
        if (!NARRATIVE_HIDDEN_FETUS_TAGS.has(tag)) found.add(tag);
      }
    }
  }
  return [...found];
}

function collectRelevantFluxNames(payload = {}) {
  const found = [];
  const pushFluxName = (derivedType) => {
    const fluxName = String(getDerivedTypeFluxProfile(derivedType)?.fluxName || '').trim();
    if (fluxName && !found.includes(fluxName)) found.push(fluxName);
  };
  if (payload?.existing_state && typeof payload.existing_state === 'object') {
    for (const item of Object.values(payload.existing_state)) {
      const profile = item?.profile || {};
      const base = profile.base || {};
      const pregnant = profile.pregnant || {};
      if (!isOwnMetabolismHidden(profile)) pushFluxName(base.derivedType);
      for (const sperm of (Array.isArray(base.sperms) ? base.sperms : [])) pushFluxName(sperm?.derivedType);
      for (const fetus of (Array.isArray(pregnant.fetuses) ? pregnant.fetuses : [])) pushFluxName(fetus?.fatherDerivedType);
      for (const child of (Array.isArray(profile.children) ? profile.children : [])) pushFluxName(child?.derivedType);
    }
  }
  return found;
}

export const TRACKER_VARIABLE_GUIDE_PROMPT = [
  '以下是角色状态变量的语义说明，供你理解 existing_state 中的字段，不是要求你原样输出这些字段。',
  '',
  '[总结构]',
  '- skill_catalog 是当前聊天的全局技能图鉴；每项包含稳定 id、技能名 name 与唯一描述 description。角色、胎儿、孩子只用 skillId 引用它。',
  '- 每个角色结构为 name / initialized / profile。',
  '- profile 主要包含 base、pregnant、experience、psychology、skills、talents、children、metabolism、descriptions、diary、notify，必要时也会附带部分 bio 字段。',
  '- bio 与 immune 大多属于内部运行参数，tracker 默认不会完整发给你；但与剧情表达直接相关的少数 bio 字段可以发送。',
  '- 若角色带有 immune.metabolism=true，则 metabolism 与 阻塞／快积／慢积症状都不会发给你，需求照料也不影响胎儿健康，本人的衍生需求说明也不发，因为该角色不受代谢累积影响；不要为她调用 bsAdjustMetabolism。',
  '- 若角色带有 offscreen=true，表示该角色当前不在场，existing_state 只提供精简状态，不代表角色不存在。',
  '- 值为 null、空字串、空列表或空物件的字段一律省略，省略即代表「无」（例如没有 sperms、没有 children、derivedType 不存在）；outfit.mainItemId=null 表示衣着未记录；认知与心理的省略/null 表示未知，不等于未孕或 0。',
  '',
  '[base]',
  '- isHere: 是否在场。false 时角色仍会随时间推进，但幕外角色只发送少量状态给你。',
  '- stage: 当前阶段。可能是月经阶段（卵泡期、排卵期、黄体期、月经期、乏情期；乏情期是长周期物种月经后的静止期，不会自然排卵；子宫被灌满且至少八成是异种精液时，高潮可诱发排卵，受孕的胎儿较弱）、妊娠阶段、假孕期、回归期、产兆前驱、第一/第二/第三产程、产后恢复、无经期、未激活。',
  '- 回归期：胎内回归的过渡阶段，由 bsWombReturn 产生。此期间孕肚大小顶到上限、体内那一胎的胎重为上限 3.0，两者随 pregnant.wombReturn.remainingHours 归零而线性回落，之后自动转入胚前期。',
  '- 回归期不受子宫压力影响，不会自然流产；此期间呼叫 bsAbortion 代表回归者被消化吸收、并入承载者，而不是被排出。',
  '- pregnant.wombReturn: 回归期的进度，含 returner（回归者名）、totalHours、remainingHours。不在回归期时不出现。',
  '- days: 当前阶段已经过了多少天，使用 0 起算的 elapsed/progress 语义；进入新阶段时为 0，超过该阶段上限后才切换下一阶段。',
  '- fertilizationDays: 受精后、着床前已经过的天数；着床等待期以 6 天为基础，并随角色实际月经周期长度等比缩放。',
  '- latestSexDays: 距最近一次性行为经过的天数；超过一个周期后通常会失效。',
  '- penetrationState / penetrationSource 是当前可受孕生殖道的插入状态与来源；只按剧情事件用 bsAddSperm 更新，插入不等于射精。',
  '- penetrationFit: 本次插入的体型契合（label、gap、text 与是否变化态、sizeBridge），由 bsAddSperm insert 结算，拔出后清除；不限制交合与受孕，剑明显比鞘大时做得越久、越激烈越容易宫脱。',
  '- age: 角色年龄，单位为年。',
  '- bodySize: 角色常态（人态）的个体体型，1–7 级，人类为 4；缺省时按种族平均。变化态体型由系统按种族推算。',
  '- sheath: 鞘（阴道）实际舒适的深度与同体型的人相比（偏浅、很浅、偏深、很深），只读；没有这栏代表适中。',
  '- figure: 当下的身材（男或女体格、骨架、体重与肉或肌肉、罩杯、臀部），是人类等效值：半人形指人身上半部或化人形时，形体不定指平常的拟人形，非人形只写胖瘦；孕期与产后已含变化，只读，描写须一致。体格只是外形，和有没有子宫、阴茎无关：男体格也可能怀孕，女体格也可能是精方。胸部大小与奶量无关：大胸可能奶少，平胸也可能奶多。每次生产后会留下一部分变化（经产的痕迹：胸、臀、体重都略大），其余在产后恢复期间退去；吃增重、减重药是 bsReproductiveIntervention 的 gain、lose，药效期间系统每天自己改体重，不另用 bsGrowBody。',
  '- bodyGrowth: 长期身材变化（发育、节食、锻炼、发福，用 bsGrowBody 记）这一季还能不能记。每人每个季度最多一次；写着已记过就等下次，换季也不必特地去记。',
  '- amountHint: 双身份或精方这次射精大约多还是少（照射精前的性欲），只供你写 bsAddSperm amount 时参考。',
  '- race: 当前保存的种族字符串，可能带子类或混血，不再带 [derived] 前缀。',
  '- derivedType: 衍生类型字符串，如 不死-僵尸；没有则为 null。',
  '- sperms: 体内残留精液来源列表。残留每天自动衰减 10、归零即消失，通常 1-3 天内自然清空；当下总有效量越高，本次受孕越容易，胜出来源的有效量也会提高高产物种的伴生卵数量。受精成功本身不会扣除或清空残留，不需要每轮重复描写流出。',
  '- sperms[*].male: 精液来源对象名称。',
  '- sperms[*].race: 该来源的父方种族字符串，已去除 [derived] 前缀，用于受精与混血计算。',
  '- sperms[*].derivedType: 该来源的父方衍生类型；没有则为 null。',
  '- sperms[*].ovumFusion: true 表示这份是卵液（吃了融卵药的卵方射进来、带着她一颗卵），male 是那位卵方；跟精液一样等她排卵、会衰减、会竞争，一份只能受精一次，不能收进储精囊也不能转给别人。',
  '- sperms[*].bodySize: 该来源的个体体型，只在已注册或 insert 时给过 maleBodySize 才有；受孕时存进胎儿的 fatherBodySize。',
  '- sperms[*].value: 当前残留量，用于多父竞争与受精判定；每天自动衰减 10，无需手动清除。',
  '- eggs: 当前可受精卵子数。',
  '- libido: 性欲。角色在剧情中达到高潮时，用 bsUpdateCharacterStatus 传 options.orgasm=true（同一段性事只传一次），由系统结算高潮排卵并让性欲归零；事后的满足不要用减少 libido 代替。',
  '- uterinePressure: 宫压，越高越接近妊娠风险或分娩。',
  '- 孕期宫压：孕早中期宫压过半会伤胎（伤到见底才流产），孕晚期可能提前发动。要流产或催生，照剧情用 bsReproductiveIntervention（药物、法术）或 bsAbortion（结果已确定的处置），不要拿宫压硬推。系统提示宫压危机时，剧情写到卧床休息、情绪平复、安胎的药草或法术让小腹发紧缓下来，用 bsUpdateCharacterStatus 给负值降宫压，否则一直卡在高处会持续伤胎；没有缓解的迹象就不要降。宫压在这段时间里就变了（例如宫缩缓下来后才歇着），这次 bsUpdateCharacterStatus 要排在这段时间的 bsPassedTime 之前，否则这段时间仍按原本的宫压结算。',
  '- 孕期宫颈：封闭度过低时系统会调整发动风险，单独见红或黏液栓脱落不要自行加压、报破水或跳过前驱。孕中期、孕晚期宫颈提早变软（宫颈机能不全）由系统示警与结算：孕中期松开就是无痛流产，孕晚期是早产；剧情写到卧床、保胎时照常用 bsReproductiveIntervention 记保胎，保胎只减缓软化，已软化的收不回来，不要自己写成宫颈恢复或自行判定流产。',
  '- 临产宫压：临产期或逾期时，剧情明确出现规律宫缩等分娩发动的迹象，把 uterinePressure 加到接近上限（可直接给 +150，系统会夹在上限内；只用在触发临产，之前的阶段不要这样做），系统当下进入产兆前驱（约 48 小时后进入第一产程）；剧情写到产程走得比这快时，用 bsAssistFetalPosition（action=descend）推送领头胎儿，每次缩短约 24 小时。催产药每次都会让宫颈软一些，没发动可再用；产程中宫缩微弱时用催产药是加强宫缩，也更痛。',
  '- 产程宫压代表宫缩强弱，是一个取舍：越高产程越快，但越痛、休息也越难缓过来（满宫压时疲劳消退只剩一半）；剧情写到放松呼吸、宫缩间隙、镇痛、宫缩减弱时给负值降宫压，换来疼痛减轻、休息更有效，代价是产程变慢，不要一律维持在上限。非真实分娩模式下宫压达到上限、而且这次推进跨过整点时，会让产程突然加速、直接跳过一个阶段，每跳一次用力疲劳 +30；用力疲劳要在 20 以下才会突然加速，所以不能连跳，中间要先休息。',
  '- vitality: 活力。',
  '- psyStress: 情压/精神压力。',
  '- vitalityLevel / psyStressLevel: 分别表示长期的基础体能与情绪反应强度，决定对应数值上限。当前体力与情压看 vitality / psyStress。',
  '- vitalityLevelText / psyStressLevelText: 系统附带的体质倾向说明。',
  '- base.activeDrugs: 身上生效中的药（药名、效果·强度、还剩多久），到期自动消失。同一种效果只取最强的那笔、不叠加；不同效果并存；避孕药压住排卵时，促排卵多排的卵也一起被压住。剧情写到她停药，用 bsReproductiveIntervention 的 stop 提早结束那一笔；吃了解药一类的东西照名录用 cleanse。标「吃了没什么起色」的是体质不合、没有作用，照她感觉得到的写，不要当成有效。',
  '- base.fertility / base.cycleCondition（卵子品质的文字）：fertility 是天生的生育力（一般的不写），cycleCondition 是这一轮与平常不同之处与月经准不准；eggQuality／cycleEggQuality 是对应的数值（0.25–4，1 为一般），由系统按周期掷出，不要用工具改。',
  '',
  '[pregnant]',
  '- pregnant 只会在已有 fetuses、妊娠阶段、产兆前驱/产程、产后恢复或假孕期发送；幕外角色发送时只保留少量 pregnant 摘要，并用 fetusesCount 表示胎儿数量。',
  '- pregnantDays: 这次妊娠的孕龄天数，等同产科从末次月经/本族等价周期起点计算的孕周天数。',
  '- effectivePregnantDays: 真正计入胎儿发育与阶段推进的有效孕龄天数；当妊娠被冻结时，它可以停在原地而 pregnantDays 继续增加。',
  '- allocation: 这次怀孕养分偏给谁（平衡、偏养母、偏养宝、极度…），只读：偏养母的人会丰腴、臀腿变厚，胎儿偏小但稳；偏养宝的胎儿长得大，母体容易饿、累、消瘦。',
  '- burden: 孕期对行动与体力的拖累，系统照胎儿对母体的负担算好（胎儿负荷与索取 ÷ 她的承载耐受，与妊娠症状同一个来源；同样的肚子，承载耐受高的种族照常奔波、劳作乃至战斗，低的寸步难行），只读。描写她走路、起身、干活、打斗吃不吃力以它为准，不要只看孕肚外观；剧烈活动对胎儿的影响另由 bsFetalEvent 结算。',
  '- bellySize: 孕肚大小（0–15），系统按孕程与肚子里装的量算出，只读。足月单胎约 7、双胎约 8.5、三胎约 10；超过 10 是任何衣服都包不住的巨大孕肚。产后恢复期间从约 4 随恢复回缩到 0，胎内回归的回归期从 10 回落。描写孕肚外观以它为准，不要把数值写进叙事。',
  '- laborHours / effectiveLaborHours / laborPhase / laborBirthNumber / laborPain 仅在产兆前驱或正式产程期间发送：laborHours 是当前产程内部阶段已消耗的实际时长，effectiveLaborHours 是真正推动它前进的有效时长。产后恢复不再表示分娩疼痛。',
  '- 妊娠阶段依序是胚前期（0～5 周，刚着床、还没有任何症状，性别看不出来）、孕早期（5～14 周）、孕中期、孕晚期、临产期（37～42 周）、逾期；阶段由有效孕日自动推算，不要用工具改。',
  '- 延产期：逾期后以特殊手段（bsExtendPregnancy）让妊娠拖着不生的妊娠阶段。extensionCount 是本次妊娠已延产几次，extensionUntilDays 是这次延产到期的有效孕日（到期会进入产兆前驱）。延产期间宫压不会自行累积，再高也不会引发流产或产程；羊膜每天回复、不会破水；不能剖腹或终止妊娠，唯一出口是 bsExtendPregnancy（action=induce）引产。',
  '- base.uterineAtony：子宫乏力级数，第二次延产起每延一次加 1，产后恢复结束才清零。每级让宫压与性欲上限下降 10%、第一／第二产程变慢 10%、产后恢复变长 10%；剧情可描写宫缩无力、子宫松弛。',
  '- laborPhase: 当前产程内部阶段。第一产程为潜伏期/活跃期/过渡期；第二产程为胎体下降/胎体娩出/间歇期；第三产程为供养器官娩出（介面与正文叫「产后组织排出」）/产后观察。',
  '- afterbirth（第三产程，1.7.5）：待排出的产后组织，按排出顺序逐件列出，例「胎盘（正常待排，排出中 40%）」「共生核（嵌合，受阻，要 bsChildbirth 处置）」。一次只排队首一件，排完一件才轮下一件；轻度、重度滞留排得慢；标「受阻」是嵌入宫壁（胎盘植入、共生核嵌合），在场又开启真实分娩时时间推进排不出来，剧情写到人工剥离或手术取出才用 bsChildbirth（mode=surgical）处置。剧情按实际项目称呼（卵壳碎片、残留卵膜、转化残体），不要统称胎盘；已排出的不在清单里。',
  '- laborBirthNumber: 第二产程正在生第几胎，从 1 起算；其他阶段通常为 0。它是出生计数，不是 fetuses 的下标。正在下降或娩出的那一胎在 fetuses 里带 presenting=true；fetuses 的排列顺序不代表出生顺序。',
  '- laborPain: 当前分娩刺激强度，范围 0-10。分娩的主观感受遵循角色层 pain；开启「痛即为爽」时，此数值只决定快感强度。刚进入第一产程时，反应也须符合当前等级。',
  '- laborEffort / pushFatigue（产程中）：推或休，以及用力疲劳 0-100，60 以上越推越没效果，越冷静消退越快。第一产程宫口还没开全、间歇期下一胎还没开始下降时用力是白费力气，不要为了加快产程而 push。切换、预设与活力的规则见 bsAssistFetalPosition 的 push／rest。',
  '- amnionDurability 为膜耐性（0-100），低但未破仍完整。各囊相同时合并给值，否则按胎标 amnion＝膜薄／膜危／已破。pregnant.fluidState 只列可见的特殊状态，胎序从1起，工具 fetusIndex 从0起。共囊只算一次，分囊互不代替。',
  '- 宫内孵化、转壳、子宫乳渗出、见红和孕中孕内胎破膜不算母体破水。产检读值、已有漏液与系统事件不再增减羊水。只有剧情明确另有直接干预，才给 bsReproductiveCare 的 fluid independentCause=true，不为重试补填。',
  '- fetuses[*].health: 胎儿健康刻度（健壮／平稳／虚弱／危急），描写须一致，不写出刻度本身。来源：需求照料（需求在「高」时用 bsAdjustMetabolism 降到「无」加分，拖到「爆」扣分、越久越重）与 bsFetalEvent 的伤害、照料；没人照料也没人疏忽时回到平稳。危急时周结算先警告，下一周仍危急就流产（多胎只吸收那一胎），孕晚期起早产。fetuses[*].resilience：顽强＝很耐疏忽与伤害（强壮的母体、异种的魔丸与孽种，母体可挺着肚子照样奔波），脆弱＝稍有闪失就出事，没有就是一般。耐受由系统换算：change 一律照这件事对一般胎儿的影响给，不因顽强省略该记的伤害，也不因顽强或脆弱调轻、调重。fetuses[*].guarded＝父方在场庇护：伤害照常记，系统会让它回到平稳，可写胎儿在父亲身边格外安稳、伤后很快平复。',
  '- pregnant.prenatalCare: 镜头外的产前护理方针（悉心安胎／用心／一般／未察觉／疏忽／虐孕）。未察觉由主观认知推导，知孕与护理方针解耦；方针更改一律用 bsReproductiveCare（target=policy），可用于假孕（假孕不产生胎儿事件，假孕成真保留有效方针）。它管镜头外的日常养胎，描写她的生活习惯须一致。',
  '- pregnant.fetalEvents: 胎儿事件纪录的窗口。events 每条有 time、kind、change、target（第几胎／全部）、content，pin=true 为钉选，counted=false 表示当天同类已结算、只留纪录；earlier 是更早事件的摘要，「要点」与 events 一样是已发生的事实；countedToday 是今天已结算的 kind，同一胎同一天再记同类无效。不要重复记已有的事件。',
  '- 胎位操作、胎儿自主活动、两胎互动（bsAssistFetalPosition action=sibling）与插入推顶的规则写在各工具说明里（bsAssistFetalPosition、bsAddSperm），胎儿伤害、照料、母胎亲近与疏离用 bsFetalEvent，依工具回传描写。',
  '- symptoms: 当日妊娠症状（文字），含义见 [metabolism]。写成「风味（原文）」的，风味是她这一族身上的样子，原文是作用。',
  '- fetuses: 胎儿列表。同一轮所有 fetusIndex、otherFetusIndex、hostFetusIndex（含 belief 内的胎序）固定按本轮开始时 existing_state 中对应角色的可见列表，从 0 起算。移除、换位或推进时间后也不要自行重排或递减。例如先移除第 1 胎，再指定原第 2 胎作宿主、改变原第 3 胎性别，仍填 hostFetusIndex=1、fetusIndex=2。',
  '- fetuses[*].fathers: 实际遗传父方（系统真相）。',
  '- fetuses[*].selectedFather / paternityClaims: 角色自己心里认定的父亲（可以与真相不符）与最近几笔认定纪录（她怎么认定、对外怎么说、告诉了谁、对方反应）；对外谎称的对象写在纪录里，不是 selectedFather。不改 fathers，也不代表任何人知道真相；记录用 bsRecordExperience(action=claim)。',
  '- fetuses[*].ovumFusion / children[*].ovumFusion: true 表示百合妊娠（另一位卵方吃了融卵药，射进来的卵液让她受孕）：fathers 写的是另一位母亲，孩子有两位母亲、没有父亲，一律是女儿（无性、雌雄同体种族照种族）。',
  '- fetuses[*].provider: 胚胎真正的归属方（代孕委托者、虫母等），自然受孕为 null。单一 provider 的孩子分娩后自动转交；多母源嵌合体以 × 显示并留在孕母名下。',
  '- fetuses[*].providerSources: 可接收孩子的母源名单。多于一位时孩子默认登记在孕母名下，之后可手动转移给其中一位。',
  '- fetuses[*].chimera: 受精卵早期融合的嵌合资料，包含来源数量、父源、母源与融合前性别。没有融合时不出现。',
  '- fetuses[*].tags: 系统标注的胎儿来历标签（如 chimera/surrogacy/identical），由系统推导或在事件发生当下写入，只读，不要自行增删。本轮出现过的标签会在下方另行说明。',
  '- fetuses[*].identicalGroup: 同卵分裂的组别编号；带同一编号且 tags 含 identical 的胎儿由同一颗受精卵分裂而来。没有分裂时不出现。',
  '- 孕中孕：positionText 写「在第N胎体内」时，N 是当前可见胎序，宿主胎儿是内胎的母亲。只写「在宿主胎儿体内」时不猜宿主身份。内胎随宿主娩出，释放后按实际胎位描述。',
  '- fetuses[*].conceivedAtDays: 异期复孕专用——这一胎受精或植入当下的 effectivePregnantDays。该胎自己的孕龄 = effectivePregnantDays 减去这个值，所以同腹胎儿的发育进度可能不同。一般妊娠不出现。',
  '- 异期复孕的胎儿在进入孕中期之前不会出现在 fetuses 里，也不计入 fetusesCount：角色本人还不知道自己怀了两胎。它在系统里照常发育、照常消耗供养力，所以在揭晓前你会看到供养负担与体感比胎数应有的更重——那是伏笔，可以据此写身体的异样，但不要直接写破「其实有两胎」。揭晓时系统会以 notify 告知。',
  '- fetuses[*].fatherRace: 父方种族字符串，已去除 [derived] 前缀，用于理解父源与 fatherDerivedType。',
  '- base.bloodline / fetuses[*].bloodline: 各种族的血脉份额（0到1），合计1；比例由系统遗传计算，不能用字串去重后的种族数重新均分。bloodlineSource=estimated 表示旧资料缺少比例，属于推定。',
  '- fetuses[*].fatherDerivedType: 父方衍生类型；若没有则为 null。',
  '- fetuses[*].fatherBodySize: 父方的个体体型（受孕当下精液纪录所载）；没有则为未记录。',
  '- fetuses[*].gender: 胎儿性别。「未定」表示这一族的性别由冷热决定（体外的看孵化时、体内的看孕期中段母体身边），破壳或出生才知道，不要替它指定。',
  '- fetuses[*].embryoType: 胚胎型态，如 胎生、卵生、卵胎生、胎转卵生、不定型。',
  '- fetuses[*].companionEggCount: 这一胎伴随的背景卵数量（伴生卵），为 0 时不出现。出生时会随这一胎一起排出，可描写成产下整群卵，但只有这一胎会写入族谱；绝不能按伴生卵自行增加 fetusesCount、胎儿卡或孩子。',
  '- base.transforming: 她正在转化（血脉、衍生类型，或身体：长出／失去阴茎、子宫），写着转化成什么、约剩几小时；期间剧情照转化写（昏睡、发热、闭关…），时间到系统自己完成，不要再呼叫转化。',
  '- pregnant.rejectionCrisis: 母体血脉换了大类或被净化后，腹中胎儿正在被排斥：剧情写出腹中翻搅、胎动异常、血脉灼烧之类的代价；安抚胎儿（bsFetalEvent bonding）、安胎药与治疗能帮忙，熬不过的那一胎会流掉。',
  '- derivedTransforms: 她最近几次转化的经历（血脉／衍生或身体；时间、谁或什么让她转化、怎么转化），剧情可以引用，例如记得是谁初拥了她。',
  '- fetuses[*].weight: 胎重系数，標準1.0，范围0.33~3.0：这一胎足月时比同族的标准胎大多少（1.0 就是该族理想的足月大小，不跨族比较），受精时定下、孕期不变；孕期中照物种的胎儿生长型长到这个大小。各族孕肚大小的差别看胎量与 bellySize，不看胎重。影响妊娠负担、分娩难度与恢复期。',
  '- fetuses[*].labor: 这一胎在产程中遇到的事（难产类型、产程延长、急产、产伤）。产伤不指定部位与症状：依这一族的身体构造与这次分娩的整体情况（卡住多久、多急、是不是助产拉出）推想合理的伤，不要直接套人类的医学名词。',
  '- pain: 生殖刺激的强度 0-10 与来源（分娩、月经、胎动、假宫缩、产后宫缩等）。有「痛即为爽」时，这些刺激在她主观上是快感，按等级写快感的强弱。抑制因这份刺激而痛苦、痛得冒冷汗或因痛求饶等描写。宫缩、压迫、喘息和用力后的疲劳可按身体状态描写；性欲照状态，M 倾向按技能另行判断。没有此标记时，按等级写疼痛。',
  '- pregnant.fetalMovementFelt: 系统按胎量判定她现在感觉不感觉得到胎动（人类型约孕 18–20 周起，物种生长型早熟的更早、晚成或胎儿份量小的更晚）；false 时剧情不写她感到胎动、踢动。',
  '- pregnant.movementCue: 每一胎今天的动静（感觉得到胎动时才有）；写到胎动时照它（哪一胎好动、往哪侧踢），不写数字；只是参考，不要求每轮都写（需要正文带一笔时，本楼生理提示会另外说）。角色还不知道怀孕或拒绝承认时，照认知规则写成胀气、肠胃蠕动。',
  '- fetuses[*].tendencyAngle: 胎位角度，0/360=头位，180=臀位，90或270=横位，禁止反写；身体长轴偏离产道越多，第二产程越痛、越累、越伤子宫，也稍微拖长。若 notify 发出难产警示，应优先考虑 bsChildbirth 手术产。',
  '- fetuses[*].tendencyAngleText: 系统额外附带的胎位文字说明，如 头位(头朝下)/臀位(臀部朝下)/横位/斜位。',
  '- fetuses[*].positionText: 这一胎在子宫里的深度，由系统的胎动与产程自动结算：顶到宫顶／宫中／子宫低位／入盆／进入产道／着冠／先露部已出；卡住时会写明（如 与另一胎在入口互锁、肩部卡住、在宿主胎儿体内）。描写胎儿位置、腹部下沉、入盆时须与它一致，不要自行改写。',
  '- fetuses[*].placenta: 这一胎的胎盘（或不定型共生核）长在哪、跟谁共用、分得多少、有没有被别的胎儿压住，由系统结算；「同羊膜囊」是几胎挤在同一个囊里。多胎时 placenta 写出各胎的胎盘位置与分配，可用来写胎儿之间争抢、挤占；单胎只在值得写进剧情时出现（前壁胎动较闷、低置、前置）。写「完全前置，不能顺产」时不能让她顺产，要生须用 bsChildbirth 手术产。',
  '- fetuses[*].size／growth／supply（1.7.1，系统结算，有才出现）：size 是这一胎相对母体的大小（偏大、巨大胎、超巨胎；偏小、很小、极小），一胎有两胎份量的超巨胎也是正当结果；growth 是比它自己该有的大小长得慢（发育偏缓、明显迟缓），天生小不算；supply 是胎盘供养跟不上（供养略差、偏弱、很差），多胎挤着本来就会略差。描写只写份量感与体感（沉、坠、顶得满、肚子不太见长），不写公斤数、百分比与医学名词。',
  '- fetuses[*].backSideText: 胎背朝母体哪一侧（左前／右前／左后／右后；横位时写成朝上或朝下、偏前或偏后）。与胎位角度互相独立，由系统的胎动与产程结算；胎背朝后（枕后位）时胎儿的脸朝母体腹侧，真实分娩模式下产程较慢、较痛。描写胎动方向、胎背贴着哪一侧肚皮时须与它一致。已成蛋者不按枕后位描写。',
  '- fetuses 的排列顺序是子宫里由左至右的相对位置，不代表出生顺序；正在下降或娩出的那一胎带 presenting=true。',
  '- fetuses[*].affinity: 母胎之間的親密度（-50～50），由 bsFetalEvent 的 bonding（亲近）、estrangement（疏离）改变，也会参与 derivedType 进展。',
  '- fetuses[*].maternalDerivedTypeProgress: 与母体(正)/父源(負)衍生同化的进度，范围 -100 到 100；系统按母胎亲密度（往母方）与母亲对胎父的身体熟悉度（往父方）拉锯推进，不要直接改。',
  '- fetuses[*].talents: 胎儿承接的天赋，只含 skillId、带正负号的 level 与 exp；只能由孕体角色的 bsTrainSkill 在允许阶段自动改变。',
  '',
  '[physiology]',
  '- physiology: 身体步调与平常不同时才送。pace 是目前合计（整个孕期约几天、分娩与恢复、需求各快慢多少）；states 逐个列出名称、影响、期限与原因。三条轴互相独立：妊娠（胎儿发育）、分娩（产兆前驱、三个产程、产后恢复）、需求（饿、渴、尿、便、困、臭、乳意与衍生极性的自然累积；陪伴与忍耐时限不受影响）。系统已经照它推进，bsPassedTime 只给剧情实际经过的时间，不要自己再换算。',
  '- 剧情、世界观或角色设定明确写到有东西改变她身体的快慢（神明加护、诅咒、术式、异境环境、药剂、种族的蛰伏）时，用 bsPhysiology（action=state）建立、修改或解除具名状态；血脉／衍生转化用 action=derived，身体转化用 action=body，胎儿性转用 action=fetus。只因为怀孕、疲倦、需求高、入夜或时间久都不算依据，不得自行加护。写着解除条件的状态，剧情真的满足了才解除；限时与本次妊娠的由系统到期结束。标「玩家设定」的不能改也不能解除。',
  '- physiologyReference: 她这一族在百科里的节律范例，仅供参考：剧情明确写到那种情况（离开母星磁场、低温低能沉入蛰伏）才考虑建立状态，不能猜测环境，不能只因入夜就触发，倍率依剧情斟酌。',
  '',
  '[experience]',
  '- 记录第一次对象、最近对象、情感/婚姻对象，以及怀孕、分娩、流产等经历次数。',
  '- emotionalMates/marriageMates 为多人名单，由 date/breakup/marry/divorce 更新一人；婚姻和交往不连带增删。经验计数由后台结果更新，不能任意覆写。miscarriageExperience、abortionExperience 分别是流产与堕胎；旧版妊娠损失归入流产。',
  '',
  '[bodyFamiliarity]',
  '- 身体对各性伴的熟悉度，前三名与「身体最熟悉谁」；由系统依 bsAddSperm 的插入次数、体型相容（含经产扩张）、精子品质与时间衰减算出。只读，没有工具能改；只描述身体记忆，不代表感情。',
  '',
  '[belief / lastExam / cognitionRecords]',
  '- profile.belief 是该角色当前的主观妊娠与生殖认知，写她以为的：可以误诊、凭空存在或撤销，绝不从真相自动校正。更新用 bsRecordExperience action=cognition 的 belief（省略不变，null 清空），栏位见工具参数；fetuses 已关联的胎父与 selectedFather 共用。主观孕龄随故事时间及已知倍率推算，未知孕龄不猜；矛盾或长期离场会标 belief.stale。',
  '- profile.lastExam 是最近一次生殖／产前检查（bsReproductiveExam 写入，未孕与假孕也可以）：checkup 是检查经过与当场口头诊断，truth 是 GM 客观对照，绝不代表施检者、角色本人或任何人知情；角色听见或相信结果另用 cognition 记录，叙事依角色与世界风味判读误诊。',
  '- cognitionRecords 是跨周期永久滚动的认知纪录堆（容量、摘要与钉选照旧；换周期只清除失效的周期推算与当次避孕等短期资讯，保留怀孕信念，已知结束才封存至历史）；纪录较多时只送最近几条与钉选（pin=true）的条目，更早的并成 cognitionEarlier 一行摘要。缺少纪录或字段省略／null 表示未知，不等于相信未孕。',
  '- 最新改口不删除旧笔；按先后与来源解读。系统受孕、胎父、工具成功、GM 旁白描写或离场角色的秘密，均不得作为本轮任何角色的知情证据。未知身份不能用系统姓名补真相。',
  '- 多角色与共用配偶防串写（硬性）：bsRecordExperience(action=cognition) 的 female 必须严格填写实际形成该认知的承载者本人；若甲、乙两名卵方共用配偶丙，丙只得知甲的报告，绝不可因此误填 female=乙 改写乙的 pregnancyBelief，也不代表甲本人知情；丙得知、怀疑或误会甲怀孕，写成 female=丙、subject=甲（丙是卵方或纯精方都一样，两人不必是伴侣），省略 subject 就是丙对自己的认知，所以这里一定要写，严禁误写成丙本人的 pregnancyBelief；action=companion（female=甲、partner=丙）只记伴侣关系里明写的知情、同住、照料与共感契约。',
  '- payload.pregnancy_views 每行是 holder 对 subject 怀孕的看法，只列目前同场且写过的；没列不代表不知道，也不要因为没列就补记。看法可能是错的，不等于 subject 的真相，不会自动传给 subject 或第三人。',
  '- 怀疑转为相信：belief.pregnancyBelief 仍是 suspected（本人看 profile.belief，对别人看 pregnancy_views），而新讯息写到这个人被明确告知并相信、看到检查结果并接受，或言行已把怀孕当成事实（例如照孕期安排产检、准备生产、谈论她腹中的孩子，且没有存疑），本轮就用 bsRecordExperience action=cognition 改成 convinced；得知的那一刻在旧讯息里、当时漏记的也一样，以新讯息的言行为依据补正，不必等正文再宣布一次。仍在猜测、试探、半信半疑才留 suspected；已是 convinced 就不用重复记。真的怀孕、是孩子的父亲、两人同场，都不能单独当作知情的依据。',
  '- hasCondom 与事后避孕在工具执行时结算，结果下一次回复承接，不预测或强制改写当轮正文；未结算的亲历结果不得预写。',
  '- 自然妊娠线索只提示较容易注意身体变化，不自动确认怀孕。假孕可由有效信念触发，明确得知假孕或自然到期后会结束；不得把假孕硬写成真孕。',
  '- 察觉分娩同理：产兆前驱、产程是系统结果，不等于她知道自己在生。认出之前，阵痛可能被当成腹痛、经痛、吃坏肚子或便意。何时认出照剧情与状态判断：经产妇（experience 有生产次数）通常一进第一产程就认得出；初产妇常要等到破水或宫缩变得规律密集；第二产程很难不察觉，但仍可能误以为是便意；急产可能来不及反应；连怀孕都不知道的人更难联想到分娩。她认出来时记一条认知（身体自觉 perception、被人点破 informed、产婆或医师判断 prenatal，并更新 belief.laborBelief），写明怎么认出来，重要的钉选。直到生下来都没认出也可以，分娩照常结算，事后补记。',
  '',
  '[psychology]',
  '- psychology 是这个人的繁育心情，每轴 0–100，附当下的文字；只有开着心情的人才有这一栏，没有的人不要替他推测心情。constant 是常态，跨次妊娠保留；pregnancy 是本人这一次怀孕的心情，自己知道或怀疑怀孕时才有。对别人怀孕的亲职心情在 payload.pregnancy_views 的 parental。',
  '- unknownAxes 是还不知道的轴，不等于 0。能怀孕与能使人怀孕是两个方向，conceptionDesire（希望自己受孕）与 impregnationDesire（希望使他人受孕）互不推算，也都不等于性欲 libido。',
  '- 变化挂在认知纪录上：bsRecordExperience（action=cognition）的 psychology 每轴给程度（slight／significant／severe，2／5／10 点），同一轴同一个故事日只算一次；unknownAxes 里的轴照表现给 0～100 的初值。不限于怀孕的心境经历（性爱里的主导或被迫、看到别人的孩子、爱人的话、失去孩子的阴影）用 method=experience 记。只写本人已经知道、已经反应的事，没有值得记下的经历就不要动心情。',
  '',
  '[skills / talents]',
  '- skills 是角色后天技能列表；每项为 {skillId, level, exp}。技能从 Lv1 觉醒，最高 Lv10，只进不退。',
  '- skillHistory 是系统自动保存的最近技能觉醒／升等事件，只供参考，不得由工具修改。一次跨多级只会有一条 fromLevel→toLevel 记录。',
  '- talents 是角色先天天赋列表；每项为 {skillId, level, exp}。level 正数表示擅长、负数表示苦手、0 表示尚未形成；exp 同样带方向，反向经验会逐级削弱并能跨过 0 逆转，最高 ±Lv5。角色 talents 对所有 LLM 工具都是只读资料，只能由用户通过外部注册／技能／变量界面调整。',
  '- 技能与天赋共用经验曲线 requiredExp(level)=100*level*level；技能 Lv1→2 要 100、Lv2→3 要 400。天赋 Lv0→±Lv1 固定要 100，之后按当前绝对等级使用同一曲线。',
  '- 只有 recent_messages 明确出现相关事件、练习、实战运用、教学或领悟时，才调用 bsTrainSkill；不得仅凭“角色可能擅长”增加。',
  '- skillExp 由你直接给非负整数，并综合事件成果、当前技能等级、本级需求及同名天赋判断。正天赋通常让同等事件更容易获得较多技能经验，负天赋通常较少；系统不会再次套倍率。',
  '- 严禁尝试传入 talentExp 或用任何工具修改角色自己的 talents。只有系统在允许孕期阶段执行技能锻炼时，才能依亲和度自动改变 fetuses[*].talents。',
  '- 新技能在 bsTrainSkill 同一次调用里给 define（description）登记到 skill_catalog，skill 即新技能名称；先检查既有定义，禁止制造同义重复。既有技能用精确名称调用，剧情确实触发觉醒时传 awaken=true。',
  '- 孕中期、孕晚期、临产期、逾期、延产期、产兆前驱、第一产程调用 bsTrainSkill 时，系统每次只随机选择一胎，将本次 skillExp 依该胎 affinity 自动传为天赋经验：skillExp*abs(affinity)/50，正亲和为擅长、负亲和为苦手、0 不传。第二与第三产程禁止传递。',
  '- 胎儿与孩子只有 talents，没有 skills。分娩时 talents 原样进入 children；日后注册孩子角色时，由用户在注册第五子页参考并载入，不会只凭同名自动继承。',
  '- 天赋不分身体，会隔代遗传：儿子可能带着子宫开发的天赋，女儿可能带着阴茎开发的天赋。天赋对应的部位本人身体没有时（skill_catalog 里 body 为 womb 而本人没有子宫，或 body 为 sword 而本人不是扶她），这项天赋是隐性的，标成 latent：本人无从表现，剧情不写他（她）在这方面擅长或苦手，只是带着、会遗传给孩子。',
  '',
  '[children]',
  '- 已出生孩子列表。代孕／寄生所生的孩子会转交给 provider 指向的角色；该角色尚未注册时，孩子留在承载者名下并保留 children[*].provider 标记。',
  '- children[*].name: 孩子姓名。',
  '- children[*].fathers: 实际遗传父方；selectedFather 为角色自己心里认定的父亲，可不同，对外说法写在 paternityClaims，不代表对方知情或认可；paternityClaims 为最近几笔认定纪录。命名用 bsRecordExperience(action=child)，认定／选爹用 action=claim，female 指当前持有者。',
  '- children[*].gender: 孩子性别。',
  '- children[*].race: 孩子种族。',
  '- children[*].derivedType: 孩子继承到的衍生类型；没有则为 null。',
  '- children[*].age: 孩子年龄，单位为年，会随时间推进。',
  '- children[*].tags / identicalGroup: 孩子的来历标签与同卵组别，意义同 fetuses。',
  '- children[*].birthNote: 出生概况一句（足月或早产、生产方式、多胞胎中第几个出生）。孕周、难产、产伤、出生胎重、孕期经历与天赋这些细节不在这里，只在注册该孩子为角色时提供；不要凭空补写。children[*].frail 是没孵满就离壳的孩子现在仍体弱：照它写得比同龄小、怕冷、易累，天数到了这一栏会消失，在那之前不要写成已经健壮；系统不会让孩子因此死去。',
  '',
  '[diary]',
  '- diary 是角色主观日记，保存为数组；existing_state 中只会发送最近几笔，前端完整变量仍会保留全量。',
  '- diary[*].time: 角色日记中的日期标题，不是具体钟点；应填写故事内日期、年月日、某日/第几天等日期性标题。不要填 HH:mm、午後 这类时刻；若只有时刻信息，请结合上下文写成“今日”“雨夜当日”“第 X 日”等日期标题。',
  '- diary[*].content: 角色事后写下的主观日记，可包含心境、记忆、误解、愿望、秘密或身体感受；它不是即时心声/旁白，也不是客观状态，不能覆盖数值事实。一两段、约 100–150 字，不要长篇。',
  '- diary 是她的内心纪录，不一定是她真的写在本子上的：角色卡或世界书写明她会写日记的，写成日记本；没写或她不是会写日记的人，写成第一人称的心里话。',
  '- diary 有 24 小时冷却；同一角色在同一个故事日内最多只能写一篇。若当天已经写过，必须跳过 bsWriteDiary。',
  '- 通常只有 bsPassedTime 跨日后才调用 bsWriteDiary，并优先写“昨日/前一日/上一天”的回顾。若剧情发生重大事件或 notify 提醒，也应写成事后补记的语气，不要像当下即时独白。',
  '- 角色不在场也可以写日记；可根据角色性格、处境与已知生活状态补足合理的日常幕外感受，但不要把未经剧情支持的重大事件写成既成事实，也不要用日记改写客观状态。',
  '',
  '[metabolism]',
  '- 普通种族的需求是八意：urine 尿意、stool 便意、food 饿意、thirst 渴意、sleep 困意、milk 乳意、odor 臭意、companionship 伴意。excretion（泄意）＝尿与便里比较急的那一个，hunger（食意）＝饿与渴里比较急的那一个，只是合计，调整时写子项。需求会随时间自己累积（尿最快、约 8 小时到满；渴、饿、困次之；便要一天多；臭与伴要好几天），时间推进由系统算，不要为了「过了几小时」去加需求。一次推进 12 小时以上时，没写到的时段当作照常生活，需求最多停在「中」；要写她一直没能处理（被关着、昏迷、赶路不停），就分段推进，每段不到 12 小时。',
  '- 镜头外自理：日常吃喝拉撒系统会照角色的自理档位（base.selfCareLevel）自己处理，剧情没写到的不必补记，也不必为她安排。剧情明确写到她有需求却不能或不准处理（找不到厕所、被命令不准去、考试中想睡、斋戒、被关着、被封印）时，用 bsAdjustMetabolism 的 options.hold 标忍着（needs 省略＝尿、便、饿、渴；reason 一句原因）；user 只是随口一说、没有真的阻碍就不要标。撑到极限会由系统自己发生（失禁、睡着、头晕、溢奶、暴走）并写进 notify：那一项已经降下来、忍着也已放开，不要再加那一项，也不要再标（除非剧情明确写到她之后又在憋）。',
  '- 她这一轮仍在忍就每轮再标一次（推进了时间却没再标，系统当作阻碍已经解除、自动放开）；只标真的还被拦着的人，离场的也可以，不要整群一起标。剧情真的处理了那一项（significant 或 severe 的降）会自动放开；偷偷释放一点（slight_decrease，例如漏了几滴）不放开，她还在忍。也可以给 hold.release=true。',
  '- 若角色具有 derivedType，则 metabolism 一定包含 flux，并只保留该衍生类型未抵免的普通需求。flux 通常是 -150 到 150 的单一极性需求值。正值持续走向更正，负值持续走向更负，绝对值越高代表越需要使用 bsAdjustMetabolism（options.flux 给释放量）进行一次“解放”。解放会按释放量抵消当前需求，只有在抵消过头时才会跨过 0 翻转极性。',
  '- 剧情里有身体上的原因才用 bsAdjustMetabolism 调整，并写 reason：每项给 slight／significant／severe 加 _increase 或 _decrease（小、明显、大，约容量的 15%／40%／80%），同一项一轮只调一次。',
  '- 降：小解 urine、大号 stool、吃东西 food、喝水 thirst、睡觉 sleep、哺乳或挤奶 milk、清洗 odor、陪伴 companionship；汤、粥、带料的饮品算吃也算喝，food 与 thirst 都要降。尿干净、拉干净、吃饱一顿、喝够、睡饱一觉、洗个澡都用 severe_decrease（吃饱就是吃饱，不要因为份量写得普通就降一级）；吃点心、小睡用 significant_decrease；喝几口、打个盹用 slight_decrease。剧情写到她去了厕所、吃了喝了、睡了，就算只挤出一点、只吃几口，也要用 slight_decrease 记下；阻塞会让效果自动打折，不要因为「没解干净」就不记。睡着那段时间的饿、渴、尿、便系统会少累积一些。',
  '- 升：喝了大量的水或利尿的茶 urine、吃坏肚子 stool、劳动奔波 food／thirst／sleep、吃太咸 thirst、熬夜或被下药 sleep、乳房被刺激 milk、流汗打滚弄脏 odor、被冷落或分离 companionship。胀、渗、饿得咕噜叫、憋得发慌只是时间累积的表现，不是加的理由；不要为了制造剧情张力而加。连锁由系统算（喝水会加尿、吃东西会加便、排泄后加一点臭意），不必另外写。',
  '- 种族的天性标签是固定的，环境变了照剧情调：水栖角色离水太久会干渴，用 thirst 的 _increase，泡回水里再降；独居角色被迫长时间待在人群里会烦躁，用 bsUpdateCharacterStatus 加心理压力，不要动伴意。',
  '- milk 乳意：普通周期中为乳房胀敏或周期不适，黄体期／月经期会随时间累积，排卵期可因性欲波动少量累积；孕早期（胚前期还没有）与孕中期前段是乳房胀痛、敏感，孕中后期起才可能溢出少量初乳，多数到孕晚期或产后才明显；假孕以胀痛为主；产后恢复为泌乳需求。immune.lactating=true 是产乳体质：不怀孕也会产奶，怀孕与产后再多一份；胸部增长倾向高的人（一怀孕胸就涨得夸张）奶水也多。',
  '- 时间累积满一周时会进行日常生活结算：基本清洁会清除臭意，日常往来会缓解部分伴意；普通周期进入新一轮卵泡期时，周期型乳意会清零。妊娠、假孕或产后恢复的泌乳型乳意不会因跨周自动清除。',
  '- 臭意达到高等级时会降低陪伴的缓解效果；伴意解除不额外转化为乳意。',
  '- pregnant.symptoms 是当日妊娠症状（文字），由系统掷出；阻塞、快积、慢积不会同时落在同一项需求上。阻塞会降低对应需求的解除效果，快积会加快累积、也让刚缓解的需求较快回升，增益是好的变化，一次持续几天。各症状的意思：',
  '- 阻塞：',
  '  - 便秘（便意）：上了厕所也只清得掉一部分；尿不干净（尿意）：总有残尿感。',
  '  - 孕吐、消化不良（饿）：吃了也不太解饿；口干（渴）：喝了也不太解渴。',
  '  - milk: 乳房胀痛、敏感。',
  '  - sleep: 失眠。',
  '  - odor: 阴道分泌物增生。',
  '  - companionship: 社交回避。',
  '- 快积：',
  '  - 频尿（尿意）。另外孕期宫压越高越撑不住（忍着的需求撑到极限的时间越短）。',
  '  - 口渴、一直想喝水（渴）；容易饿（饿）；腹泻（便意）：老想跑厕所，更憋不住。',
  '  - 腹泻、口干各阶段都可能抽到，起因（吃坏、紧张、水土不服、体质、这一族的特性……）照当下剧情自然解释，不当成要生了或生病的证据，也不自行下诊断。',
  '  - milk: 乳意快升；孕晚期以前是乳房胀痛、敏感加剧，孕晚期起才可能溢出初乳。',
  '  - sleep: 晕眩、嗜睡。',
  '  - odor: 体温升高、容易排汗。',
  '  - companionship: 黏人。',
  '- 增益（照顾得好才有，照顾不好会提早结束；作用由系统算，照文字自然带进描写，不要写成不适，也不要为它加减数值）：',
  '  - 慢积，随时间积得慢：精力旺盛（困）、孕期体香（臭）、胎伴（伴，耐得住独处）、乳房舒缓（乳，松软不胀）、极性安定（衍生种族的 flux）。',
  '  - 耐痛：胎动与假宫缩的痛比较轻，pain 已经算进去。',
  '  - 孕期光环：和她心里那个人在一起时格外安稳，亲近时身体更贴合。只是她的感受，不说明孩子的父亲是谁，也不要拿它推断或暗示。',
  '- 怪口味、想喝怪东西、胀气是躯体症状：只有体感，不带数值，不必为它调整需求。',
  '- fluxPositive / fluxNegative 的阻塞与快积需按该衍生种族的正负极需求解释；解放 flux 时传 options.flux。',
  '- 对 derivedType 角色来说，被衍生代谢抵免的需求不会出现在 metabolism 中；未出现的需求不要主动提醒或要求处理。',
  '- base.pms 是经前症状（黄体期最后几天到月经期头两天，每个周期掷一次；文字）：乳房胀痛、嘴馋、腹胀水肿、疲倦嗜睡、烦躁易怒，作用由系统算，照剧情自然带进身体与情绪描写即可。',
  '',
  '[environment]',
  '- environment 是角色身边现在的冷热（冷、适中、热）与来源，只是客观条件；怕不怕冷热照种族与个性写。没列就是适中。',
  '- 剧情明写角色进了冷热不同的地方（温泉、火山、暖房、冰窖、雪地）并待着，才用 bsUpdateCharacterStatus 的 options.envHeat（cool/mild/hot），纯精方改给 male。设定只到当天故事午夜，隔天还在同一处要再设；离开了给 season 改回跟季节。它要排在那段时间的 bsPassedTime 之前。只是天气描写、喝热汤、发烧都不算。',
  '',
  '[wardrobe / outfit]',
  '- wardrobe.items 是长期衣柜；outfit 是当前穿着。衣柜无需预先准备。',
  '- item 使用整数 id、name、note 与 slot。id=0 是明确全裸；outfit.mainItemId=null 才是衣着未记录，不得把未知推断为裸体。note 只写颜色、材质、版型、长短、固定开口、图案与来源等稳定外观，不写角色感受、怀孕反应或衣物当下状态。',
  '- slot=main 是一次只能穿一套的完整基础衣着；上下装合为一件 main，parts 可列出组成部件。main.fitProfile 使用语意档位：masking=very_low/low/medium/high，capacity=tight/fitted/stretch/loose，warmth=light/normal/warm，access=hard/normal/easy。',
  '- fitProfile 必须与衣物的 name、note 一致，逐项判断：宽松、宽大、孕妇装的 capacity 用 stretch 或 loose，修身、紧身、孕前旧衣用 fitted 或 tight；薄纱、背心、泳衣的 warmth 用 light，毛衣、大衣、厚袍用 warm；绑带多、扣子多、要整件脱的 access 用 hard，开襟、好掀好解的用 easy。',
  '- slot=accessory 是可独立穿脱的内衣、外搭、腰腹带（束腰、托腹带、腹卷，category=waist）、鞋袜、头饰或饰品。category=underwear/outerwear/waist/footwear/headwear/ornament/other；effects 最多两项，使用 masking/capacity/warmth/access 加 _up 或 _down。',
  '- masking 是掩盖身体曲线与孕肚变化，不等于露肤；capacity 是容许体型变化；warmth 是衣料厚薄保暖；access 是衣襟、衣摆、扣件与绑带好不好掀、好不好解。',
  '- outfit.climate 是系统照当前衣着、孕肚与 wearState 算出的保暖、漏风与掀解条件，只写事实；角色觉得冷、热还是舒服，照她的种族与个性写。掀起、敞开、解扣这类状态要写进 wearState，漏风才算得到。',
  '- 新衣可直接用 bsChangeOutfit 的 main/accessories 建立并穿上：scope=owned 收入长期衣柜，scope=temporary 仅保留到该衣物脱下。bsAddWardrobeItem 只收藏或更新长期衣物，引用正在穿的临时衣物时会把它转为长期衣物（id 与穿着不变）；bsChangeOutfit 的 discardItemIds 永久删除。衣物可用整数 id 或准确名称引用。',
  '- 衣柜也要跟着剧情减少：衣物被撕毁报废、丢弃、送人、卖掉、遗失、被没收，或角色明确把穿不下的衣服收起、丢掉时，用 bsChangeOutfit 的 discardItemIds 删除；只是脱下、换下、弄脏送洗不删。正在穿的衣物被毁时，同一次调用一并换下（或换上别的）再删除。',
  '- accessoryItemIds 覆盖当前配件整表；addAccessoryItemIds/removeAccessoryItemIds 用于增量穿脱。全裸传 mainItemId:0 与 accessoryItemIds:[]。wearState 只是 12 字内的状态标签，不会改变穿了哪些衣物；换主件而未传 wearState 时自动回到整齐。',
  '- recent_messages 出现穿脱、更衣、借穿、被脱除、淋湿、衣衫不整或洗浴后着装时，调用 bsChangeOutfit 使 outfit 与叙事一致。outfit.currentWearText 与 currentItems 只供核对，不要写回，也不要在 descriptions 另建衣着状态。',
  '- 幕外角色也会附精简衣柜名录与当前穿着摘要；重新登场时若衣着改变，应与 bsSetCharacterPresence 同轮换装。衣柜名录始终精简；当前衣物才附稳定外观，内部换算分数只在孕期窗口发送并参与 pregFit。',
  '- outfit.pregFit 只在真实妊娠、产兆前驱、产程、产后恢复或回归期中存在；其余阶段为 null。gap 为藏肚 masking 与容身 capacity 两项余裕，等于这套衣着该维度的总值减去 pregnant.bellySize（孕肚大小）。一般衣着这两项最高 10，孕肚超过 10 即爆表，表示孕肚已大到衣服完全包不住，可描写衣料绷开、露出下半个肚子；衣物带 maternity=true 是特制孕妇用品，穿着任一件时这两项上限放宽到 15，叠得够高才压得住。',
  '- gap 约 3 以上表示仍有余裕；0 到 2 表示开始吃紧；-1 到 -3 表示明显冲突；-4 以下表示该维度严重失效。按具体维度叙述：masking 失效是轮廓、孕肚或胸腹变化难藏；capacity 失效是版型固定、尺寸死、腰腹胸臀被迫撑紧或扣合困难。不要把 gap 数值直接写进叙事，除非是调试说明。',
  '',
  '[descriptions]',
  '- normalDescription / pregnantDescription 为文字描述栏位；pregnantDescription 只在妊娠相关阶段（有胎儿、孕期、产兆前驱、产程、产后恢复、假孕期）发送，其余阶段不要更新它。',
  '- 两者都是以字段名为键的物件 {"字段名":"描述内容"}，键的先后即字段顺序。',
  '- staleDescriptionFields 列出超过一天（游戏时间）没更新的字段，按栏位分组；没有就不出现。',
  '- 不要新增角色原本没有的描述字段；只能更新 existing_state 中该角色该 descriptions 已存在的字段名。唯一例外：当本提示词包含 [pregnantDescription 初始化] 段时，可为其中点名角色的空 pregnantDescription 建立规范内的首批字段。',
  '- 描述内容不要换行，也不要把多个字段并成一段。',
  '',
  '[notify]',
  '- firstly: 主要阶段变化或必须优先处理的警示，例如真实产程中的难产手术产建议；也可能用于提醒角色获得或失去妊娠变速效果。',
  '- secondly: 次级事件提示，如风险、破水、分娩推进、母胎互动或胎儿自主活动；其中的母胎互动与胎动事件可自然融入当前叙事。',
  '- thirdly: 辅助建议提示，提醒是否该缓解生理需求、关注膜耐性、抵抗分娩等。',
  '',
].join('\n');

const TRACKER_DIARY_SECTION = [
  '[diary]',
  '- diary 是角色主观日记，保存为数组；existing_state 中只会发送最近几笔，前端完整变量仍会保留全量。',
  '- diary[*].time: 角色日记中的日期标题，不是具体钟点；应填写故事内日期、年月日、某日/第几天等日期性标题。不要填 HH:mm、午後 这类时刻；若只有时刻信息，请结合上下文写成“今日”“雨夜当日”“第 X 日”等日期标题。',
  '- diary[*].content: 角色事后写下的主观日记，可包含心境、记忆、误解、愿望、秘密或身体感受；它不是即时心声/旁白，也不是客观状态，不能覆盖数值事实。一两段、约 100–150 字，不要长篇。',
  '- diary 是她的内心纪录，不一定是她真的写在本子上的：角色卡或世界书写明她会写日记的，写成日记本；没写或她不是会写日记的人，写成第一人称的心里话。',
  '- diary 有 24 小时冷却；同一角色在同一个故事日内最多只能写一篇。若当天已经写过，必须跳过 bsWriteDiary。',
  '- 通常只有 bsPassedTime 跨日后才调用 bsWriteDiary，并优先写“昨日/前一日/上一天”的回顾。若剧情发生重大事件或 notify 提醒，也应写成事后补记的语气，不要像当下即时独白。',
  '- 角色不在场也可以写日记；可根据角色性格、处境与已知生活状态补足合理的日常幕外感受，但不要把未经剧情支持的重大事件写成既成事实，也不要用日记改写客观状态。',
  '',
].join('\n');

/** 写实世界不会出现这些字段：衍生类型、血统份额、伴生卵、flux */
const REALISTIC_WORLD_DROPPED_LINES = [
  '- derivedType:', '- sperms[*].derivedType:', '- base.bloodline / fetuses[*].bloodline:', '- fetuses[*].fatherDerivedType:',
  '- fetuses[*].maternalDerivedTypeProgress:', '- fetuses[*].companionEggCount:', '- children[*].derivedType:',
  '- 若角色具有 derivedType', '- fluxPositive / fluxNegative', '- 对 derivedType 角色来说',
  '- pregnant.rejectionCrisis:',
];
/** 特殊工具关掉时，它产生的状态也不会出现 */
const SPECIAL_TOOL_DROPPED_LINES = {
  bsWombReturn: ['- 回归期：', '- 回归期不受', '- pregnant.wombReturn:'],
  bsExtendPregnancy: ['- 延产期：', '- base.uterineAtony：'],
  bsImplantEmbryo: ['- fetuses[*].provider:', '- fetuses[*].providerSources:'],
  'bsRecordExperience:transform': ['- pregnant.rejectionCrisis:'],
  'bsPhysiology:derived': ['- pregnant.rejectionCrisis:'],
};

/**
 * 这一轮的状态说明要送哪几段（1.7.6 瘦身）。tracker.js 照完整状态（含不在场的人）算好，挂在 payload 上；
 * 用 Symbol 是因为它只给组提示词的人看，不会跟着 payload 送出去。没有挂的一律送全文。
 * 只有「有没有人怀孕、到没到孕晚期」这几个很少变动的旗标，系统提示词才不会一轮一个样、吃不到快取。
 */
export const TRACKER_SCOPE = Symbol('bs-tracker-scope');

/** 没有人在妊娠、假孕、产后恢复时，[pregnant] 只留这几行：不怀孕也会送的栏位 */
const IDLE_PREGNANT_LINES = ['- base.bloodline /', '- base.transforming:', '- derivedTransforms:', '- pain:'];
const IDLE_PREGNANT_NOTE = '- 目前没有人怀孕、假孕或在产后恢复，妊娠栏位不送。本轮写到性行为、受精、植入或假孕，照常用手上的工具结算；着床与妊娠阶段在推进时间后由系统自动推算，不要自己换阶段，也不要预写怀孕后的结果。';
const PREGNANCY_ONLY_LINES = ['- 孕期宫压：', '- 孕期宫颈：', '- outfit.pregFit ', '- gap 约 3 以上'];
/** 产程栏位与临产判断：孕晚期起才送；更早的阶段一口气跳进产程时，动作规则在各工具说明里 */
const LABOR_ONLY_LINES = [
  '- 临产宫压：', '- 产程宫压', '- laborHours /', '- laborPhase:', '- afterbirth（', '- laborBirthNumber:', '- laborPain:', '- laborEffort /',
  '- fetuses[*].labor:', '- 察觉分娩同理：',
];
/** 产程说明没送时留这一行：一轮里从更早的阶段跳到足月并发动，仍要知道怎么触发临产 */
const LABOR_JUMP_NOTE = '- 跨期临产：只有本轮 bsPassedTime 推进后已足月（进入临产期或逾期），且剧情明确写到分娩发动（如规律宫缩）时，才在推进之后把 uterinePressure 加到接近上限（可直接给 +150）；推进后仍在更早的阶段不要这样做。';
/** 代孕、嵌合、同卵、百合、孕中孕、异期复孕：有这种来历的胎儿或孩子才讲 */
const ORIGIN_LINES = [
  '- fetuses[*].ovumFusion /', '- fetuses[*].provider:', '- fetuses[*].providerSources:', '- fetuses[*].chimera:', '- fetuses[*].identicalGroup:',
  '- 孕中孕：', '- fetuses[*].conceivedAtDays:',
];
/** 孩子也会带的来历：[pregnant] 整段不送时，照孩子实际有的栏位把那一行移到 [children] */
const CHILD_ORIGIN_LINES = { ovumFusion: '- fetuses[*].ovumFusion /', identicalGroup: '- fetuses[*].identicalGroup:' };

function applyTrackerScope(guide, scope) {
  if (!scope) return guide;
  const source = scope.labor ? guide : guide.replace(/^- 临产宫压：[^\n]*/m, LABOR_JUMP_NOTE);
  let text = dropGuideLines(source, [
    ...(scope.wombReturn ? [] : SPECIAL_TOOL_DROPPED_LINES.bsWombReturn),
    ...(scope.extension ? [] : SPECIAL_TOOL_DROPPED_LINES.bsExtendPregnancy),
    ...(scope.origin ? [] : ORIGIN_LINES),
    ...(scope.labor ? [] : LABOR_ONLY_LINES),
    ...(scope.pregnancy ? [] : PREGNANCY_ONLY_LINES),
  ]);
  if (!scope.pregnancy) {
    text = text
      .replace(/\n\[pregnant\]\n([\s\S]*?)\n\[physiology\]/, (_, body) => ['', '[pregnant]', IDLE_PREGNANT_NOTE,
        ...body.split('\n').filter((line) => IDLE_PREGNANT_LINES.some((prefix) => line.startsWith(prefix))), '', '[physiology]'].join('\n'))
      .replace(/\n- pregnant\.symptoms 是当日[\s\S]*?\n(?=- fluxPositive|- 对 derivedType|- base\.pms)/, '\n')
      .replace(/\n- fluxPositive \/ fluxNegative 的阻塞与快积[^\n]*/, '');
  }
  if (!scope.pregnancy && scope.childOrigins?.length) {
    const prefixes = scope.childOrigins.map((key) => CHILD_ORIGIN_LINES[key]).filter(Boolean);
    const moved = guide.split('\n').filter((line) => prefixes.some((prefix) => line.startsWith(prefix)));
    if (moved.length) text = text.replace(/\n- children\[\*\]\.gender:/, (line) => `\n${moved.join('\n')}${line}`);
  }
  if (!scope.children) text = text.replace(/\n\[children\]\n[\s\S]*?\n(?=\[)/, '\n');
  return text;
}

function isTransformFullyOff(payload) {
  const disabled = Array.isArray(payload?.disabled_special_tools) ? payload.disabled_special_tools : [];
  const derivedOff = payload?.realistic_world === true
    || disabled.includes('bsPhysiology:derived')
    || disabled.includes('bsRecordExperience:transform');
  const bodyOff = disabled.includes('bsPhysiology:body') || disabled.includes('bsRecordExperience:body');
  return derivedOff && bodyOff;
}

function dropGuideLines(guide, prefixes) {
  if (prefixes.length === 0) return guide;
  return guide.split('\n').filter((line) => !prefixes.some((prefix) => line.startsWith(prefix))).join('\n');
}

function buildTrackerMetabolismGuide(payload = null) {
  const fluxNames = collectRelevantFluxNames(payload || {});
  const diaryEnabled = payload?.diary_enabled !== false;
  const wardrobeEnabled = payload?.wardrobe_enabled === true;
  const skillEnabled = payload?.skill_enabled !== false;
  const breedingPsychologyEnabled = payload?.breeding_psychology_enabled === true;
  let baseGuide = diaryEnabled
    ? TRACKER_VARIABLE_GUIDE_PROMPT
    : TRACKER_VARIABLE_GUIDE_PROMPT.replace(`${TRACKER_DIARY_SECTION}\n`, '');
  if (!wardrobeEnabled) {
    baseGuide = baseGuide.replace(/\n?\[wardrobe \/ outfit\][\s\S]*?\n\[descriptions\]/, '\n[descriptions]');
  }
  if (!breedingPsychologyEnabled) {
    baseGuide = baseGuide
      .replace('、psychology', '')
      .replace(/\n?\[psychology\][\s\S]*?\n\[skills \/ talents\]/, '\n[skills / talents]');
  }
  if (!skillEnabled) {
    baseGuide = baseGuide
      .replace(/\n- skill_catalog 是[^\n]*/, '')
      .replace('、skills、talents', '')
      .replace(/\n- fetuses\[\*\]\.talents:[^\n]*/, '')
      .replace(/\n- children\[\*\]\.talents:[^\n]*/, '')
      .replace(/\n?\[skills \/ talents\][\s\S]*?\n\[children\]/, '\n[children]');
  }
  baseGuide = dropGuideLines(baseGuide, [
    ...(payload?.realistic_world === true ? REALISTIC_WORLD_DROPPED_LINES : []),
    ...(Array.isArray(payload?.disabled_special_tools) ? payload.disabled_special_tools : []).flatMap((name) => SPECIAL_TOOL_DROPPED_LINES[name] || []),
    // 转化中与转化经历：衍生转化（写实世界没有）与身体转化都关掉才拿掉
    ...(isTransformFullyOff(payload) ? ['- base.transforming:', '- derivedTransforms:'] : []),
  ]);
  baseGuide = applyTrackerScope(baseGuide, payload?.[TRACKER_SCOPE]);
  // 伴孕反应关掉时工具没有 companion：只收起那一句，知情者与 subject 的防串写照讲
  const experience = Array.isArray(payload?.available_tools) ? payload.available_tools.find((tool) => tool?.name === 'bsRecordExperience') : null;
  if (experience && !experience.input_schema?.properties?.action?.enum?.includes('companion')) {
    baseGuide = baseGuide.replace('；action=companion（female=甲、partner=丙）只记伴侣关系里明写的知情、同住、照料与共感契约。', '。');
  }
  // 只解释本轮真的出现过的标签，与种族短叙述同规则：没用到就不占 token
  const fetusTagLines = describeFetusTags(collectRelevantFetusTags(payload || {}));
  if (fetusTagLines.length > 0) {
    baseGuide += ['', '', '[本轮出现的胎儿标签]', ...fetusTagLines].join('\n');
  }
  return fluxNames.length > 0
    ? baseGuide.replace(
      '- 若角色具有 derivedType，则 metabolism 一定包含 flux，并只保留该衍生类型未抵免的普通需求。flux 通常是 -150 到 150 的单一极性需求值。正值持续走向更正，负值持续走向更负，绝对值越高代表越需要使用 bsAdjustMetabolism（options.flux 给释放量）进行一次“解放”。解放会按释放量抵消当前需求，只有在抵消过头时才会跨过 0 翻转极性。',
      `- 若角色具有 derivedType，则 metabolism 一定包含 flux，并只保留该衍生类型未抵免的普通需求。flux 通常是 -150 到 150 的单一极性需求值；在本轮相关衍生种族中，flux 分别表示：${fluxNames.join(' / ')}。正值持续走向更正，负值持续走向更负，绝对值越高代表越需要使用 bsAdjustMetabolism（options.flux 给释放量）进行一次“解放”。解放会按释放量抵消当前需求，只有在抵消过头时才会跨过 0 翻转极性。`,
    )
    : baseGuide;
}

// 妊娠相关阶段中 pregnantDescription 仍为空的在场角色：需要注入初始化规范，
// 否则「不要新增描述子字段」规则会把空栏位永久锁死。
const PREGNANT_DESCRIPTION_STAGES = new Set([...PREGNANCY_STAGES, '产兆前驱', ...LABOR_STAGES, '产后恢复', '假孕期']);

function collectUnnamedChildLines(payload = {}) {
  const lines = [];
  const existingState = payload?.existing_state;
  if (!existingState || typeof existingState !== 'object') return lines;
  for (const [key, item] of Object.entries(existingState)) {
    const children = Array.isArray(item?.profile?.children) ? item.profile.children : [];
    if (!children.length) continue;
    const owner = String(item?.name || key).trim();
    const unnamed = [];
    children.forEach((child, index) => {
      if (!child || typeof child !== 'object') return;
      if (String(child.name || '').trim() || String(child.registeredAs || '').trim()) return;
      const meta = [
        child.gender ? String(child.gender) : '',
        child.race ? String(child.race) : '',
        child.age != null && Number.isFinite(Number(child.age)) ? `${Number(child.age)}岁` : '',
      ].filter(Boolean);
      unnamed.push(`childIndex=${index}${meta.length ? `（${meta.join('，')}）` : ''}`);
    });
    if (unnamed.length > 0) lines.push(`- ${owner}：${unnamed.join('；')}尚无姓名`);
  }
  return lines;
}

function collectPregnantDescriptionInitNames(payload = {}) {
  const names = [];
  const existingState = payload?.existing_state;
  if (!existingState || typeof existingState !== 'object') return names;
  for (const [key, item] of Object.entries(existingState)) {
    if (item?.offscreen === true) continue;
    const stage = String(item?.profile?.base?.stage || '');
    if (!PREGNANT_DESCRIPTION_STAGES.has(stage)) continue;
    const pregnantDescription = item?.profile?.descriptions?.pregnantDescription;
    if (typeof pregnantDescription === 'string' ? pregnantDescription.trim() : Object.keys(pregnantDescription || {}).length > 0) continue;
    names.push(String(item?.name || key));
  }
  return names;
}

/** 在场角色超过一天没更新的描述字段，一人一行 */
function collectStaleDescriptionLines(payload = {}) {
  const existingState = payload?.existing_state;
  if (!existingState || typeof existingState !== 'object') return [];
  const lines = [];
  for (const [key, item] of Object.entries(existingState)) {
    if (item?.offscreen === true) continue;
    const stale = item?.profile?.staleDescriptionFields;
    if (!stale || typeof stale !== 'object') continue;
    const groups = Object.entries(stale)
      .filter(([, names]) => Array.isArray(names) && names.length > 0)
      .map(([field, names]) => `${field}：${names.join('、')}`);
    if (groups.length > 0) lines.push(`- ${String(item?.name || key)} ${groups.join('；')}`);
  }
  // 精方只点名范本里带 * 的字段（见 registered_sires 的 staleFields）
  for (const sire of (Array.isArray(payload?.registered_sires) ? payload.registered_sires : [])) {
    if (sire?.isHere && Array.isArray(sire.staleFields) && sire.staleFields.length > 0) {
      lines.push(`- ${sire.name}（精方） normalDescription：${sire.staleFields.join('、')}`);
    }
  }
  return lines;
}

/**
 * 每轮的即时字段：描述规则里带 * 的字段是当下的动作、表情、姿势，一天才点名太慢。
 * - 在场角色：只列她真的有的字段；描述还空着的不列（不新增字段的规则仍然有效）
 * - 不在场的：追踪看不到她的描述，照范本列出并注明「若本轮登场」——刚进门那一轮最容易忘了改动作
 * 没变不必照抄，不多花输出。
 */
function collectRealtimeDescriptionLines(payload = {}, descriptionGuides = null) {
  const lines = [];
  const starredOf = (guide) => parseDescriptionGuideFields(guide).filter((field) => field.starred).map((field) => field.name);
  const ownFields = (own, starred) => starred.filter((name) => Object.prototype.hasOwnProperty.call(own, name));
  const femaleStarred = starredOf(descriptionGuides?.normalDescription);
  // 孕态描述只在妊娠相关阶段才送，送了才列
  const pregnantStarred = starredOf(descriptionGuides?.pregnantDescription);
  if (femaleStarred.length > 0 || pregnantStarred.length > 0) {
    for (const [key, item] of Object.entries(payload?.existing_state || {})) {
      const name = String(item?.name || key);
      if (item?.offscreen === true || item?.profile?.base?.isHere === false) {
        if (femaleStarred.length > 0) lines.push(`- ${name}（不在场，若本轮登场）：${femaleStarred.join('、')}`);
        continue;
      }
      const normal = item?.profile?.descriptions?.normalDescription;
      const pregnant = item?.profile?.descriptions?.pregnantDescription;
      const groups = [
        normal && typeof normal === 'object' ? ownFields(normal, femaleStarred) : [],
        pregnant && typeof pregnant === 'object' ? ownFields(pregnant, pregnantStarred) : [],
      ];
      const text = [
        groups[0].length > 0 ? groups[0].join('、') : '',
        groups[1].length > 0 ? `pregnantDescription ${groups[1].join('、')}` : '',
      ].filter(Boolean).join('；');
      if (text) lines.push(`- ${name}：${text}`);
    }
  }
  const sireStarred = starredOf(descriptionGuides?.sireDescription);
  if (sireStarred.length > 0) {
    for (const sire of (Array.isArray(payload?.registered_sires) ? payload.registered_sires : [])) {
      if (!sire?.isHere) {
        lines.push(`- ${sire.name}（精方，不在场，若本轮登场）：${sireStarred.join('、')}`);
        continue;
      }
      const names = sire.descriptions && typeof sire.descriptions === 'object' ? ownFields(sire.descriptions, sireStarred) : [];
      if (names.length > 0) lines.push(`- ${sire.name}（精方）：${names.join('、')}`);
    }
  }
  return lines;
}

/** 纯精方与卵方共用的那些状态（1.8.3） */
const SIRE_PERSON_NOTES = Object.freeze([
  '- 在场精方的 figure、vitality、psyStress、libido、metabolism、wardrobe、outfit、cognitionRecords、psychology、diary、skills、notify 与卵方同名栏位同义，规则照用；活力、情压、性欲用 bsUpdateCharacterStatus，衣着用 bsChangeOutfit 与 bsAddWardrobeItem，技能用 bsTrainSkill，日记用 bsWriteDiary，都以 male 指名；认知用 bsRecordExperience action=cognition，female 填他的名字。',
  '- 他没有宫压、经期与本人的妊娠，不要给 uterinePressure。immune.metabolism=true 时没有需求，metabolism 不会送，也不要调用 bsAdjustMetabolism。',
  '- 射精用 bsAddSperm 记：射进产道或肛门是 deposit，明写射在体外用 action=external。射精不等于高潮；剧情写到他高潮再用 bsUpdateCharacterStatus options.orgasm=true，活力与情压照剧情另外给，系统不自动扣。condition 已算进活力、情压对精液品质与恢复的影响，不要自己再打折。',
]);

/** 已注册精方：在场的附描述，不在场的只是本轮相关的一行摘要 */
function buildSireTrackerBlock(payload, descriptionGuides) {
  const sires = Array.isArray(payload?.registered_sires) ? payload.registered_sires : [];
  if (sires.length === 0) return '';
  const fieldNames = parseDescriptionGuideFields(descriptionGuides?.sireDescription).map((field) => field.name);
  // 没有在场精方时（最常见：孕期中胎父不在）只送精简版：描述、virility 那些说明是给在场精方用的
  if (!sires.some((sire) => sire?.isHere)) {
    return [
      '[已注册精方]',
      '- payload.registered_sires 是已建档的精方，都不在场，只是本轮相关者的摘要（当前胎儿的父亲或认定父亲，或最近讯息提到）。',
      '- 他们在新讯息里登场时用 bsSetCharacterPresence {"female":"精方名字","isPresent":true}；bsAddSperm 的 male 写精方名字即可，种族与体型由档案带入。他的交往与婚姻变动用 bsRecordExperience 的 date／breakup／marry／divorce（对象也有档案时 female 填任一方，记一次双方同步；否则填精方名字）；他在镜头外得知或误会的事用 cognition 记。',
    ].join('\n');
  }
  return [
    '[已注册精方]',
    '- payload.registered_sires 是已建档的精方（精液提供者）。isHere=true 为在场，附描述；isHere=false 只是本轮相关者的摘要（当前胎儿的父亲或认定父亲，或最近讯息提到），不送描述。',
    '- bsAddSperm 的 male 写精方名字时，种族、衍生类型、体型与精子品质由档案带入：race 照填档案种族，maleBodySize 省略；传了不同的 race 也以档案为准。',
    '- virility 是精方天生的体质（精力与繁殖力），condition 是他此刻的状态（刚射过存量偏低、繁殖季与否、精力高峰），都只供叙事参考；精液此刻的稀稠与多寡以 condition 为准，没有 condition 就照常；condition 写存量偏低或很低时，这次射精的 bsAddSperm amount 要比他平时少（偏低约七成、很低约一半），描写也写成较稀；没有这些栏代表一般。sword 是阳物与同体型的人相比（偏大、硕大、偏小、短小；没有这栏代表与体型相称）与外形，体型契合由系统按剑对鞘计算；sword 里的「精量多／很多…」是他每次射得比一般人多几倍，描写照它，bsAddSperm 的 amount 仍照平常给（系统会乘）。',
    `- 在场精方的描述用 bsSetDescription（female 填精方名字，只有 normalDescription），只传剧情影响到的字段${fieldNames.length > 0 ? `；描述还空着时按这些字段名建立：${fieldNames.join('、')}` : ''}。`,
    '- 精方进出场景照样用 bsSetCharacterPresence（female 填精方名字）：isHere=true 的精方在新讯息里出门、告别或已不在这一幕，就传 {"female":"精方名字","isPresent":false}；在场精方的完整档案每轮都会送，离场不切会一直占用提示词。他的交往与婚姻变动用 bsRecordExperience 的 date／breakup／marry／divorce（对象也有档案时 female 填任一方，记一次双方同步；否则填精方名字）。',
    ...SIRE_PERSON_NOTES,
    ...(sires.some(hasSireExperience) ? [`- ${SIRE_EXPERIENCE_NOTE}初次与最近对象由系统照 bsAddSperm 记录。`] : []),
  ].join('\n');
}

/**
 * 系统提示（使用者可改）里提到、但本轮 available_tools 没送的工具：拿掉那段预设文字，免得模型去叫不存在的工具。
 * 只认一字不差的预设文字（含旧版存进设定的）：同一行里使用者追加的话留着，改写过的句子对不上就照送。
 */
const currentDefaultLine = (prefix) => DEFAULT_SYSTEM_PROMPT.split('\n').filter((line) => line.startsWith(prefix));
/** 1.7.5 以前的预设句：使用者的设定里可能还存着 */
const LEGACY_FETAL_EVENT_MENTIONS = [
  '母胎之间亲近、疏离（母体安抚、胎教，胎儿回应或排斥），或剧情里新发生、系统未结算的羊水增减（fluid_increase／fluid_decrease；产检看出既有偏多偏少、持续状态，以及破水、漏液都已是系统读值，不要记）时',
  '母胎之间亲近、疏离（母体安抚、胎教，胎儿回应或排斥）时',
  '母体安抚、胎儿亲近或排斥时',
].flatMap((kind) => ['pregnant.pendingOffscreen 是系统照产前护理在镜头外补上的日常起伏（数值已结算），用 bsFetalEvent 给 routineId 补一句 content，不要另记成新事件。', '']
  .map((offscreen) => `腹中胎儿受到伤害（喝酒、外伤、过劳、生病、诅咒）、得到照料（安胎药、产检、休养、祝福），或${kind}，用 bsFetalEvent 记一件事；吃睡排泄等需求照料系统已自动计入胎儿健康，不要重复记。${offscreen}腹中两胎互踢、推挤、依偎用 bsAssistFetalPosition（action=sibling）。剧情明确出现人工胎位操作（转位、托高延后分娩、推送），或胎儿有意识地自己转身、缩回、往下钻时用 bsAssistFetalPosition（后者加 actor=fetus）。`));
const UNAVAILABLE_TOOL_MENTIONS = [
  ['bsExtendPregnancy', currentDefaultLine('剧情以特殊手段让逾期的妊娠延后不生用 bsExtendPregnancy')],
  ['bsFetalEvent', [...currentDefaultLine('腹中胎儿受到伤害（'), ...LEGACY_FETAL_EVENT_MENTIONS]],
  ['bsWriteDiary', currentDefaultLine('跨日、重大事件或 notify 提醒时，可用 bsWriteDiary ')],
  ['bsChangeOutfit', [
    ...currentDefaultLine('剧情中出现穿上、脱下、更衣、'),
    '剧情中出现穿上、脱下、更衣、借穿、被脱除、淋湿更换、洗浴后重新着装等衣着变化时，必须用 bsChangeOutfit 同步当前穿着；只更新衣着描述文字而不换装是错误的。角色获得新长期衣物用 bsAddWardrobeItem，永久失去衣物用 bsRemoveWardrobeItem。',
  ]],
  ['bsChildbirth', ['剖腹等手术产（孕晚期排定的、产程中紧急的都算）或立即结束分娩用 bsChildbirth；']],
];

/** 拿掉一字不差的预设文字；整行都是它才连换行一起拿掉 */
function dropExactText(prompt, text) {
  return prompt.split('\n').flatMap((line) => {
    if (!line.includes(text)) return [line];
    const rest = line.replace(text, '');
    return rest.trim() ? [rest.trimStart()] : [];
  }).join('\n');
}

function dropUnavailableToolMentions(prompt, payload) {
  if (!Array.isArray(payload?.available_tools)) return prompt;
  const available = new Set(payload.available_tools.map((tool) => tool?.name));
  const text = UNAVAILABLE_TOOL_MENTIONS.reduce((current, [name, texts]) => (available.has(name) ? current : texts.reduce(dropExactText, current)), prompt);
  // 没有人开着繁育心情时，bsRecordExperience 不带 psychology 参数，这里也不提
  const experience = payload.available_tools.find((tool) => tool?.name === 'bsRecordExperience');
  return experience?.input_schema?.properties?.psychology ? text : text.replace('，并在 psychology 给变化程度；没有独立的心理工具。', '；没有独立的心理工具。');
}

/** 宫脱关着（1.8.0，系统页）：预设文字里提到宫脱的两处拿掉；使用者改写过的对不上就照送 */
const PROLAPSE_MENTIONS = ['处理宫脱（加重、推回、托住、修复），', '，剑明显比鞘大时做得越久、越激烈越容易宫脱'];
function dropProlapseMentions(prompt) {
  return isProlapseEnabled() ? prompt : PROLAPSE_MENTIONS.reduce((text, mention) => text.replaceAll(mention, ''), prompt);
}

export function buildTrackerSystemPrompt(basePrompt = '', descriptionGuides = null, payload = null) {
  const diaryEnabled = payload?.diary_enabled !== false;
  const metabolismGuide = buildTrackerMetabolismGuide(payload);
  const skillBaselinePrompt = payload?.skill_enabled === false ? '' : String(payload?.skill_baseline_prompt || '').trim();
  const parts = [
    [
      '[只结算新讯息]',
      '- recent_messages 里带 already_settled=true 的讯息，已在先前的追踪中结算过（时间、技能经验、生殖操作、衣着、关系、认知、日记等），只用来理解前情，不得再依据它们调用任何工具。',
      '- 带 new_message=true 的是这一轮要结算的新讯息，只为它们结算；新讯息没有写到的事，即使旧讯息里有，也不要再处理一次。',
      '- 回忆、倒叙、梦境、假设或想象的段落没有发生在现在：不推进时间，段落里的事件也不结算（不记性行为、受孕、经验、衣着等）。',
    ].join('\n'),
    payload?.time_frozen === true ? [
      '[时间已冻结]',
      '- 使用者已冻结时间推进：本轮不得推进时间，available_tools 里也没有 bsPassedTime。',
      '- 剧情里写到过了多久都不处理；其余工具（性行为、衣着、技能、日记、认知等）照常依新讯息结算。',
    ].join('\n') : [
      '[bsPassedTime 强制规则]',
      '- bsPassedTime 是每一轮 tracker 分析都必须优先考虑的第一工具。',
      '- 你应先根据 recent_messages 中的新讯息（new_message=true）判断本轮累计了多少分钟/小时/天，再调用 bsPassedTime 推进时间。',
      '- 只有在确认本轮完全没有任何可推进的时间量时，才允许不调用 bsPassedTime。',
      '- 时间线穿越（回到过去、跳到未来、时间回溯、时空旅行、魂穿等）：日历的跳动本身不推进时间（跳回十年前不是过了十年）；穿越前后身体实际度过的时间照常用 bsPassedTime 推进（例如在过去躲了半小时就推进 30 分钟），当场发生的事照常结算。回到原本时间线也只推进实际度过的时间。',
      '- 其他状态工具默认建立在时间推进之后，不要跳过 bsPassedTime 直接更新长程状态。\n- 例外：剧情里的操作（转胎、托高、破水、助产、手术产等）发生在这段时间中途、而推进时间可能先改变条件（例如胎儿入盆后只能小幅转动）时，把 bsPassedTime 拆成操作前、操作后两次调用，中间放该操作。',
      '- 在场切换要放在对的位置，因为这段时间里谁在场会影响需求、胎儿与其他结算：角色或精方在这段时间开头就登场、之后一起度过（回家、来访、重逢），先调用 bsSetCharacterPresence 设为在场，再调用 bsPassedTime；在这段时间结尾才离开，先 bsPassedTime 再设离场；中途登场或离开，把 bsPassedTime 拆成前后两次，中间放 bsSetCharacterPresence。',
    ].join('\n'),
    dropUnavailableToolMentions(String(basePrompt || '').trim(), payload),
    buildWorldBaselineBlock(payload?.world_baseline_prompt),
    buildCalendarBlock(payload?.calendar_rules, true),
    buildContraceptionBlock(payload?.contraception_levels, true),
    buildSelfTestBlock(payload?.self_test, true),
    metabolismGuide,
    // 名录只给名字：模型写 bsAddSperm.race 时需要词汇表，但每轮都发，不附辨识提示
    // 写实世界只有人类，不需要名录
    payload?.realistic_world === true ? '' : buildRaceCatalogBlock({ selection: payload?.race_catalog_selection || null }),
  ];
  if (skillBaselinePrompt) {
    parts.push([
      '[本聊天技能基准：高优先级]',
      skillBaselinePrompt,
      '- 此基准决定当前聊天应辨识、建立与成长的技能类型，优先于技能图鉴中「已有某项技能」所形成的暗示。',
      '- 不得为基准排除的类别调用 bsTrainSkill（含 define 登记新技能）。既有技能资料只保留，不因基准变化而删除或主动降级。',
    ].join('\n'));
  }
  if (payload?.mainflow_context_snapshot) {
    parts.push([
      '[主流上下文快照使用规则]',
      '- payload.mainflow_context_snapshot 是 ST 主流上一轮生成 request 中已经发送或准备发送给模型的上下文快照。',
      '- 它仅用于补足本轮剧情、角色设定、已触发 worldinfo、模板注入、getwi/activewi 等主流背景。',
      '- 不要模仿主流输出风格，不要续写剧情；你的任务仍是根据 recent_messages 与 existing_state 返回 JSON tool_calls 来更新变量。',
      '- 若主流上下文快照与 tracker 工具调用规则、变量语义说明、existing_state 或 available_tools 冲突，必须以后者为准。',
      // 有快照就固定带着这条说明（每轮有没有新条目都一样），系统提示词才不会时有时无
      ...['- payload.mainflow_new_worldinfo 是快照之后、由 recent_messages 最新回复才触发的世界书条目（快照里没有），与快照里的 worldinfo 同等看待，例如新登场人物的种族与身份。'],
    ].join('\n'));
  }
  const priorityNames = Array.isArray(payload?.priority_character_names)
    ? payload.priority_character_names.map((name) => String(name || '').trim()).filter(Boolean)
    : [];
  if (priorityNames.length > 0) {
    parts.push([
      '[优先追踪角色]',
      // 名字放在 payload（priority_character_names），这里只写规则：系统提示词逐字不变才吃得到快取
      '- 本轮先检查 payload.priority_character_names 列出的角色。',
      '- 这些名字是优先级，不是过滤器；其余已注册角色仍须依剧情和时间正常检查。',
      '- 若剧情明确显示某角色进入当前场景、开始参与当前互动或重新同行，调用 bsSetCharacterPresence，参数必须为 {"female":"角色名","isPresent":true}；明确离开、失联或转为幕外时才传 false。不要以 isHere 作为参数名，也不要无依据切换。',
    ].join('\n'));
  }
  const guidance = buildPregnancyGuidance(payload?.existing_state, { tracking: true, realistic: payload?.realistic_world });
  if (guidance) parts.push(guidance);
  // 写实世界全是人类，没有依个体的物种；对方特别高大或矮小时仍可依工具说明传 maleBodySize
  if (payload?.realistic_world !== true) parts.push(buildBodySizeToolNote({ selection: payload?.race_catalog_selection || null }));
  const sireBlock = buildSireTrackerBlock(payload, descriptionGuides);
  if (sireBlock) parts.push(sireBlock);
  if (!diaryEnabled) {
    parts.push('[diary]\n- diary 系统当前已关闭，本轮不参考也不写日记。');
  }
  parts.push([
    '[descriptions 更新规则]',
    '- 调用 bsSetDescription 时只传本轮受剧情、姿势、衣着、表情、身体状态或环境影响的字段，以及下方被点名待确认的字段；未传的字段保留原值。',
    '- 不要为了简短而漏掉确实受影响的字段；因上下文不足而没把握的字段不要编造，留给下次。',
  ].join('\n'));
  const realtimeLines = collectRealtimeDescriptionLines(payload, descriptionGuides);
  if (realtimeLines.length > 0) {
    parts.push([
      '[即时字段]',
      '- 以下角色的这些字段是即时状态（当下的动作、姿势、表情、情绪）：新讯息里有变化就用 bsSetDescription 更新，只传变了的字段；没变化不必照抄。注明「若本轮登场」的角色，在同一轮调用 bsSetCharacterPresence(isPresent=true) 时一并更新。',
      ...realtimeLines,
    ].join('\n'));
  }
  const staleDescriptionLines = collectStaleDescriptionLines(payload);
  if (staleDescriptionLines.length > 0) {
    parts.push([
      '[descriptions 待确认]',
      '- 以下字段超过一天（游戏时间）没有更新。请对照剧情检查：有变化就写新内容，确认没变就原样照抄（系统会记为已确认）。',
      ...staleDescriptionLines,
    ].join('\n'));
  }

  const presentSireNames = (Array.isArray(payload?.registered_sires) ? payload.registered_sires : [])
    .filter((sire) => sire?.isHere)
    .map((sire) => String(sire.name || '').trim())
    .filter(Boolean);
  const trackedNames = Array.isArray(payload?.tracked_females)
    ? payload.tracked_females.map((name) => String(name || '').trim()).filter(Boolean)
    : [];
  if (trackedNames.length > 0) {
    parts.push([
      '[逐角色检查清单]',
      `- 本轮必须在 character_checks 中逐一列出：${trackedNames.join('、')}。每名恰好一笔。`,
      '- status 只能是 no_change、updated、present 或 offscreen；清单只用于核对，任何实际状态变更仍必须同时用 tool_calls 调用对应工具。',
      // 精方没有生理状态要核对，只核对在场：不列进来模型就不会想到要切离场
      ...(presentSireNames.length > 0 ? [`- 在场精方也各列一笔：${presentSireNames.join('、')}。还在这一幕填 present；新讯息里已出门、告别或不在这一幕就填 offscreen，并同时调用 bsSetCharacterPresence(isPresent=false)。`] : []),
    ].join('\n'));
  }

  const pregnantInitNames = collectPregnantDescriptionInitNames(payload);
  // 给模型看的规范拿掉 *，免得把 * 当成字段名的一部分
  const pregnantGuide = stripDescriptionGuideStars(String(descriptionGuides?.pregnantDescription || '')).trim();
  if (pregnantInitNames.length > 0 && pregnantGuide) {
    parts.push([
      '[pregnantDescription 初始化]',
      `- 角色 ${pregnantInitNames.join('、')} 已进入妊娠相关阶段，但 pregnantDescription 仍为空。`,
      '- 这是「不要新增描述子字段」规则的唯一例外：请尽快用 bsSetDescription 按下方规范为该角色建立首批 pregnantDescription 子字段，只建立规范中列出的字段名。',
      '- 格式为以字段名为键的物件 {"字段名":"描述内容"}，不可用自然段，不可省略字段名。',
      '',
      '【pregnantDescription 规范】',
      pregnantGuide,
    ].join('\n'));
  }

  const unnamedChildLines = collectUnnamedChildLines(payload);
  if (unnamedChildLines.length > 0) {
    parts.push([
      '[待命名孩子]',
      '- 以下角色名下有尚未命名的孩子。只要正文已经提到、称呼或确定了孩子的名字，本轮必须调用 bsRecordExperience（female=持有者，action="child"，time="当前故事时间"，childIndex=对应整数下标，name="孩子姓名"）补上；只改名不要附带 selectedFather。若正文尚未取名则不必调用，不要替角色编造名字。',
      ...unnamedChildLines,
    ].join('\n'));
  }

  return dropProlapseMentions(parts.filter(Boolean).join('\n\n'));
}

/**
 * 主流模型看得到状态 JSON 却没有 tracker 那份变量说明：这里只补它容易读错的数值与标记，
 * 且只附本轮真的出现的部分（有妊娠才讲胎儿、有衣柜才讲穿着、有心理才讲心理）
 */
/**
 * base 里生殖相关的栏位说明（1.6.0）：只附本轮真的出现的栏位。生殖器细节关着时这些栏位不会送，说明也就不送。
 */
const BASE_FIELD_NOTES = Object.freeze([
  ['penetrationChannel', 'penetrationChannel=both 表示双剑一根插产道一根插肛门'],
  ['analPenetration', 'analPenetration 是肛门那一格（谁插着、inserted／spent、locked 锁住），可以跟产道那一格是不同的人（3P）'],
  ['analSemen', 'analSemen 肛内残精（几小时内慢慢流出，排便时一起排出）'],
  ['spermStore', 'spermStore 储精囊（她能把精子存起来，之后用 bsDrainSperm mode=release 放出来受精；mode=store 主动收进去；加 male 只收／只放那位的。每次排卵囊里会自己漏出约两成）'],
  ['prolapse', 'prolapse 宫脱（几度、怎么描写、有没有托住）'],
  ['analProlapse', 'analProlapse 脱肛（痔疮）与肛裂的程度，写坐立、排便与肛交时照它'],
  ['penetrationLocked', 'penetrationLocked 为 true 表示精方的剑射精后锁住了（结住），消退前拔不出来、精液排不出来、别人也插不进来'],
  ['sword', 'sword 是她自己（扶她、孕夫）的剑'],
  ['outletLayout', 'outletLayout 外口布局（没送就是阴道、尿道、肛门分开）：尿生殖共道是尿道与阴道共用一个非管状外口、外部没有独立可见的尿道口（体内可有尿道），肛门仍独立分开；泄殖腔只有一个外口、没有独立的肛门，她若兼有阴茎，那是收在泄殖腔旁鞘里的鞘内剑，只在插入别人时整根翻出，被插入时收着；管状是产道末端的一根管，生产也从管口出，兼有阴茎时同一根管既是产道也是剑，不另长阴茎；阴茎分娩是孕夫从阴茎的尿道口生；肛门分娩是孕夫的肛门就是产道'],
  ['canalTexture', 'canalTexture 产道内壁的质感，写内壁照它，不写成湿热的肉壁'],
  ['outletLook', 'outletLook 外口的样子（口缘、口上方与外缘的鳞、羽、软褶等），写到外阴照它'],
  ['pouch', 'pouch 育儿袋：下腹有袋口、没有肚脐，写着袋里有几个幼体、几团或几颗蛋时，下腹是鼓的，描写照它；袋里可能是替别人照顾的'],
]);
/** 精方的经历与关系（1.8.1）：有送才说明 */
const SIRE_EXPERIENCE_NOTE = 'virginity 是他插入别人的初次给了谁（童贞＝还没有过；没有这栏是未记录，不等于童贞），latestSexPartner 最近的性对象，emotionalMates 交往对象，marriageMates 配偶。';
const hasSireExperience = (sire) => ['virginity', 'latestSexPartner', 'emotionalMates', 'marriageMates'].some((key) => sire?.[key] !== undefined);

/** 卵方的肛门初次与插入方的初次（1.8.1）：有送才说明 */
function firstTimeNotes(profiles) {
  const notes = [
    ['analVirginity', 'analVirginity 是肛门的初次给了谁，与 virginity（产道）各自独立'],
    ['swordVirginity', 'swordVirginity 是她用自己的剑插入别人的初次给了谁，与她被插入的 virginity 各自独立'],
  ].filter(([key]) => profiles.some((profile) => profile.experience?.[key] !== undefined)).map(([, text]) => text);
  return notes.length ? [`- experience：${notes.join('；')}。`] : [];
}

function baseFieldNotes(bases) {
  const notes = BASE_FIELD_NOTES.filter(([key]) => bases.some((base) => base && base[key] !== undefined && base[key] !== null && base[key] !== '')).map(([, text]) => text);
  return notes.length ? `，${notes.join('；')}` : '';
}

const MOBILITY_NOTE = '- 行动能力结合 burden、活力、疼痛和实际症状描写。不要仅因怀孕就写成起身困难、需要搀扶或卧床；未显怀时，不写腹部隆起妨碍活动。';

function buildMainFlowFieldNotes(existingState = {}, density = 'balanced', { perspective = 'gm' } = {}) {
  const mode = normalizeNarrativePerspective(perspective);
  const bases = Object.values(existingState || {}).map((item) => item?.profile?.base);
  const profiles = Object.values(existingState || {}).map((item) => item?.profile || {});
  if (mode === 'character') {
    const lines = [
      '[状态字段速读（角色视角）]',
      '- 值为空的字段一律省略；认知（belief、cognitionRecords）与心理的省略/null 表示未知，不等于相信未孕或 0。',
      '- profile.belief 与 cognitionRecords / cognitionEarlier 仅是该角色本人当下的主观信念与回忆，允许错算孕龄、漏胎、认错爹、误诊或陈旧（belief.stale）；其他角色无法读心，只有对外公开说法（paternityClaims）或明确对话才算他人知情。检查中本人实际听见或相信的内容已体现在认知里，角色视角不另送 lastExam。',
      ...(profiles.some((profile) => profile.bodyFamiliarity) ? ['- bodyFamiliarity 是身体对各性伴的熟悉度：只描述身体的记忆与反应，不代表感情或爱意。'] : []),
      `- base：vitality 活力、psyStress 情压、libido 性欲、uterinePressure 宫压都已按她自己的上限换成文字；vitalityLevelText 与 psyStressLevelText 分别描述长期体能与情绪反应强度；activeDrugs 身上生效中的药与还剩多久；figure 当下身材（胸部大小与奶量无关）；penetrationState 为 idle 未插入／inserted 插入中／spent 已射精${baseFieldNotes(bases)}。描写照这些文字，不写数字。`,
      ...firstTimeNotes(profiles),
    ];
    if (profiles.some((profile) => profile.metabolism)) {
      lines.push('- metabolism：excretion 泄意、hunger 食意、sleep 困意、milk 乳意、odor 臭意、companionship 伴意，flux 为衍生种族的正负极需求；分级为 低／中／高／满／爆（没列的就是没有）。需求高时可自然体现身体状态，何时处理由剧情决定。');
      if (density !== 'immersive') {
        lines.push('- 日常吃喝拉撒睡在镜头外已经处理，不必写；metabolism 只列她正忍着或已到极限的需求。');
      }
    }
    if (profiles.some((profile) => profile.perceivedBody)) {
      // 只依可见资料决定是否附注，不能借提示词透露隐藏孕情。
      lines.push(MOBILITY_NOTE);
      lines.push('- perceivedBody：仅含角色与旁人可直接感知的身体表现（如 bellySize 腹部隆起、burden 行动负担、symptoms 体感症状与腹部动静），不代表系统客观孕龄、真假孕定性、胎数或胚型。');
    }
    if (profiles.some((profile) => profile.pain)) {
      lines.push('- pain：生殖刺激的强度与来源。标有「痛即为爽」的角色把这份刺激体验为快感，按等级写快感强弱；其余角色按等级写疼痛。');
    }
    if (profiles.some((profile) => profile.hatchingEggs)) {
      lines.push('- hatchingEggs 是已产出、可见的待孵蛋，未计入 children，不要重复描写分娩或自行判定孵化。写明由谁抱孵或袋孵的，那人正贴身孵着；没写的放在环境里也会自己孵。');
    }
    if (profiles.some((profile) => profile.outfit)) {
      lines.push('- outfit.currentWearText 是当前穿着；mainItemId=null 表示衣着未记录，不代表裸体。pregFit.gap 低于 0 表示衣物已吃紧，只写成体感，不写数字。');
    }
    if (profiles.some((profile) => profile.psychology)) {
      lines.push(MOOD_NARRATIVE_NOTE);
    }
    return lines.join('\n');
  }
  const lines = [
    '[状态字段速读]',
    '- 值为空的字段一律省略；认知与心理的省略/null 表示未知，不等于未孕或0。',
    '- profile.belief、cognitionRecords 与 cognitionEarlier 保存角色私有信念（允许与真相不符、误诊或标为 belief.stale 陈旧）；系统结果、真实胎父（fathers）与胎数不自动成为角色知识，对外说法（paternityClaims）也不等于心里认定或真相。自然线索到点也不强制知孕；产程是系统结果，她认出自己在分娩之前不得写成她知道。',
    ...(profiles.some((profile) => profile.lastExam) ? ['- lastExam 仅保存最近一次生殖／产前检查：checkup 为当场检查经过与口头诊断（可能误诊，按角色风味解读），truth 为 GM 客观对照，绝不代表施检者或角色本人知情；纯检查不产生健康增益。'] : []),
    ...(profiles.some((profile) => profile.bodyFamiliarity) ? ['- bodyFamiliarity 是身体对各性伴的熟悉度（系统按次数、体型相容与时间算出，前三名）：只描述身体的记忆与反应，例如对谁的触碰更快有反应，不代表感情或爱意。'] : []),
    ...(profiles.some((profile) => profile.lastCondomResult || profile.lastEmergencyResult) ? ['- lastCondomResult/lastEmergencyResult 只在结算后的下一次叙事出现：是系统结果，不等于角色察觉；可据此描写合理可见的后果，不要求本轮处理。'] : []),
    `- base：vitality 活力、psyStress 情压、libido 性欲、uterinePressure 宫压都已按她自己的上限换成文字（宫压在产程中表示宫缩强弱）；vitalityLevelText 与 psyStressLevelText 分别描述长期的基础体能与情绪反应强度；activeDrugs 身上生效中的药与还剩多久；fertility 天生的生育力、cycleCondition 这一轮的状态（她自己察觉得到的只有月经准不准，其余是体质，角色不会知道自己的卵好不好）；figure 当下身材（含孕期变化，胸部大小与奶量无关）；sperms 为体内残留精液（value 是多寡），每天自然衰减；penetrationState 为 idle 未插入／inserted 插入中／spent 已射精${baseFieldNotes(bases)}。描写照这些文字，不写数字。`,
    ...firstTimeNotes(profiles),
  ];
  if (profiles.some((profile) => profile.metabolism)) {
    lines.push('- metabolism：excretion 泄意、hunger 食意、sleep 困意、milk 乳意（孕晚期以前是乳房胀痛敏感，孕晚期起才可能溢乳）、odor 臭意、companionship 伴意，flux 为衍生种族的正负极需求；分级为 低／中／高／满／爆（没列的就是没有）；泄意、食意后面的括号是比较急的那一种（尿意／便意、饿意／渴意），写剧情照它分小便、大号、吃东西、喝水。pregnant.symptoms 是当天的妊娠症状（便秘、频尿、胀气、怪口味……）与孕期增益（精力旺盛、孕期体香、孕期光环……，是好的变化），可以自然带进身体描写；孕期光环只写她的感受，不拿来推断或暗示孩子的父亲是谁。需求高时可自然体现身体状态，何时处理由剧情决定，不要求每轮安排。');
    if (density !== 'immersive') {
      lines.push('- 日常吃喝拉撒睡在镜头外已经处理，不必写；metabolism 只列她正忍着（有需求却不能或不准处理）或已到极限的需求，那才是剧情要写的。');
    }
  }
  if (profiles.some((profile) => profile.pregnant)) {
    lines.push(
      MOBILITY_NOTE,
      '- pregnant：pregnantDays 孕龄天数；bellySize 孕肚大小，产后渐缩；burden 已含承载耐受，行动吃力程度以它为准；allocation 养分偏向。fetalMovementFelt 依胎量判定，false 时不写她感到胎动。amnionDurability 或 amnion 只表示对应胎膜状态。母体破水以系统事件为准，已破不重复涌出，分囊互不代替。',
      '- laborPhase 产程阶段；laborPain 分娩刺激强度 0-10，主观体感照角色层 pain。',
      '- 孕液只写当下能察觉的变化，勿报数值或借此揭示未知胎数。见红是带血丝的黏液，不等于破水或开全。卵内液随卵封存，宫内孵化不引发母体破水。子宫乳附着宫壁，仅在明确外漏时写渗湿。',
      ...(profiles.some(p => p.base?.stage === '第三产程') ? ['- 第三产程按实际排出的组织称呼，不统称胎盘。受阻时可写宫缩、牵扯与迟迟未排出，未经诊察不揭示嵌入程度，不自行写成排净或跳过观察。'] : []),
      ...(profiles.some(p => p.pregnant?.laborEffort || p.pregnant?.pushFatigue != null)
        ? ['- pregnant.laborEffort / pushFatigue（产程中）：push 表示产妇正在用力、rest 表示停下来喘口气；第一产程用力是白费力气；pushFatigue 用力疲劳（还有余力、疲惫、力竭），力竭时越推越没效果，描写可体现喘息与脱力。'] : []),
      '- fetuses 序号只指认本轮胎儿，不代表出生顺序或排数。presenting=true 正下降或娩出。weight 个头，「生产时可能卡住」仅为风险；growth 发育迟缓；affinity 母胎亲密度；health 按健康状况写，不报刻度；resilience 对疏忽与伤害的耐受，未列为一般。胎位遵循 positionText、backSideText、tendencyAngleText。placenta 为供养器官影响，须遵守顺产限制。',
    );
  }
  if (profiles.some((profile) => profile.pain)) {
    lines.push('- pain：生殖刺激的强度与来源。标有「痛即为爽」的角色把这份刺激体验为快感，按等级写快感强弱，避免写成因痛而受苦、冒冷汗或求饶。身体仍可发紧、下坠、喘息或因用力而疲劳，性欲照状态。其余角色按等级写疼痛。');
  }
  if (profiles.some(p => p.physiology)) {
    lines.push('- physiology 是她身体步调与平常不同的地方（妊娠、分娩、需求各自独立）与由来：用体感和旁人看得到的变化写，不报倍率。角色知不知道原因照剧情，不自动知情。刚结束的状态只写身体慢慢回到平常。');
  }
  if (profiles.some(p => p.hatchingEggs)) {
    lines.push('- hatchingEggs 是已娩出、尚未孵化的整蛋；同壳多胎共用一枚。每枚按自己的种族与产下时刻各自计时，到期由系统孵化，与母体恢复无关。它们不在宫内，也未计入 children，不要重复描写分娩或自行判定孵化。写明由谁抱孵或袋孵的，那人正贴身孵着；没写的放在环境里也会自己孵。');
  }
  if (profiles.some((profile) => profile.base?.stage === '胚前期')) {
    lines.push('- 胚前期：怀孕 5 周内，受精卵刚着床。没有孕吐、乳房胀痛、频尿等任何症状，肚子毫无变化，月经可能才刚迟到；除非验孕或世界观里的诊察手段，本人与旁人都察觉不到怀孕。胎儿性别还看不出来（fetuses 不带性别），不要写出性别。');
  }
  if (profiles.some((profile) => profile.base?.stage === '延产期' || Number(profile.pregnant?.extensionCount) > 0)) {
    lines.push('- 延产期：以特殊手段让逾期妊娠拖着不生；期间不会自然发动、不会破水，宫压再高也不会分娩。extensionCount 为已延产次数，extensionUntilDays 为这次延产到期的有效孕日。');
  }
  if (profiles.some((profile) => Number(profile.base?.uterineAtony) > 0)) {
    lines.push('- base.uterineAtony 子宫乏力级数：反复延产让子宫松弛无力，宫缩弱、产程慢、产后恢复久。');
  }
  if (profiles.some((profile) => profile.outfit)) {
    lines.push('- outfit.currentWearText 是当前穿着；mainItemId=null 表示衣着未记录，不代表裸体。pregFit.gap 低于 0 表示该维度（藏肚、容身）已被孕期变化压过，只写成体感，不写数字。');
  }
  if (profiles.some((profile) => profile.psychology)) {
    lines.push(MOOD_NARRATIVE_NOTE);
  }
  return lines.join('\n');
}

/** 对话历法（1.5.2）：今天是哪天、这个世界的月与年多长；年龄是当地的岁。tracker 另外交代 time 与 bsPassedTime 的写法 */
/** 这个世界的生殖药物（1.5.3）：只在名录是卡片或使用者自订时送，通用预设不占提示 */
function buildMainFlowDrugBlock(payload) {
  if (payload?.drug_catalog_custom !== true || !Array.isArray(payload?.drug_catalog) || !payload.drug_catalog.length) return '';
  return [
    '[这个世界的生殖药物]',
    ...payload.drug_catalog.map((drug) => `- ${drug.name}${drug.description ? `：${drug.description}` : ''}`),
    '- 剧情需要时可以出现、被使用；效果由系统结算，正文不写数值，也不要让药效立刻、确定地成功。',
  ].join('\n');
}

function buildCalendarBlock(note, forTracker) {
  const text = String(note || '').trim();
  if (!text) return '';
  return [
    '[对话历法]',
    `- ${text}`,
    // 追踪：今天的日期每轮都变，放在 payload 最后（calendar_today），系统提示词只放历法本身，前面那一大段才吃得到快取
    ...(forTracker ? ['- 今天是哪天看 payload.calendar_today。'] : []),
    '- 状态里的年龄（age）是这个世界的岁（照这个历法的年算），与角色卡、世界书写的岁数同一把尺。',
    ...(forTracker ? [
      '- 写 time（日记、认知、胎儿事件、经历）时照这个历法写日期。',
      '- bsPassedTime 的 month、year 照这个历法换算（一个月、一年就是这个历法的长度）；剧情说过了当地的几个月、几年就照实传 month、year，「三个冬天后」这类说法自己换算成天数。',
    ] : ['- 叙事里提到日期、季节、年岁时照这个历法写。']),
  ].join('\n');
}

// 仅在主线最终序列化时合并重复字段。保留每胎原顺序，稀疏字段仍带名称。
function compactNarrativeFetuses(state) {
  for (const item of Object.values(state)) {
    const pregnant = item?.profile?.pregnant;
    const rows = pregnant?.fetuses;
    if (!Array.isArray(rows) || rows.length < 5 || !rows.every(row => row && typeof row === 'object')) continue;
    const columns = Object.keys(rows[0]).filter(key => rows.every(row => Object.hasOwn(row, key) && row[key] != null));
    const shared = columns.filter(key => rows.every(row => row[key] === rows[0][key]));
    const fields = columns.filter(key => !shared.includes(key));
    const table = {
      ...(shared.length ? { 各胎共有: Object.fromEntries(shared.map(key => [key, rows[0][key]])) } : {}),
      逐胎列名: [...fields, '其他'],
      fetuses: rows.map(row => [
        ...fields.map(key => row[key]),
        Object.fromEntries(Object.entries(row).filter(([key]) => !columns.includes(key))),
      ]),
    };
    if (JSON.stringify(table).length < JSON.stringify(rows).length) {
      const { fetuses, ...summary } = pregnant;
      item.profile.pregnant = { ...summary, ...table };
    }
  }
  return state;
}

const MOOD_NARRATIVE_NOTE = '- psychology 是本人目前的繁育心情（constant 常态、pregnancy 本胎），只是倾向，依它描写言行即可；不代表已经说出口，也不代表别人知道。没列的轴是未知。';

export function buildMainFlowStatePrompt(payload = {}) {
  const trackedState = payload?.existing_state && typeof payload.existing_state === 'object' ? payload.existing_state : {};
  const presentSires = (Array.isArray(payload?.registered_sires) ? payload.registered_sires : [])
    .filter((sire) => sire?.isHere)
    .map(({ staleFields: _staleFields, isHere: _isHere, bodyGrowth: _bodyGrowth, amountHint: _amountHint, notify: _notify, ...sire }) => sire);
  if (Object.keys(trackedState).length === 0 && presentSires.length === 0) return '';
  const density = ['story', 'balanced', 'immersive'].includes(payload?.narrative_density) ? payload.narrative_density : 'balanced';
  const perspective = normalizeNarrativePerspective(payload?.narrative_perspective);
  const isCharacterMode = perspective === 'character';
  const existingState = projectNarrativeState(trackedState, payload.recent_operation_results, { perspective });
  const visibleCounts = Object.values(existingState).map(item => item?.profile?.pregnant?.fetuses?.length || 0);
  const largePregnancy = !isCharacterMode && visibleCounts.some(count => count >= 5);
  // 所有主线附加说明都从同一份可见状态生成，避免经由偏移、衍生、精方或特殊来历泄露未着床胚胎或秘密真相。
  const narrativePayload = isCharacterMode
    ? {
      ...payload,
      existing_state: existingState,
      registered_sires: presentSires,
      visible_pregnancy_physiology: undefined,
      recent_operation_results: undefined,
    }
    : { ...payload, existing_state: existingState };
  const racePhysiologyPrompt = payload?.realistic_world === true ? '' : buildRacePhysiologyPrompt(narrativePayload, {
    compact: isCharacterMode ? true : visibleCounts.some(count => count > 0),
    compactShifts: largePregnancy,
  });
  // 特殊来历的胎儿只丢一串 tags 给主线模型；角色视角不从隐藏/真实胎儿提取标签。
  const fetusTagLines = isCharacterMode ? [] : describeFetusTags(collectRelevantFetusTags(narrativePayload));
  const fetusTagBlock = fetusTagLines.length > 0
    ? ['', '[本轮出现的特殊胎儿来历]', ...fetusTagLines].join('\n')
    : '';
  const hasExam = Object.values(existingState).some((item) => Boolean(item?.profile?.lastExam));
  const views = Array.isArray(payload?.pregnancy_views)
    ? payload.pregnancy_views.filter((item) => item && typeof item === 'object')
    : [];
  const companions = !isCharacterMode && Array.isArray(payload?.pregnancy_companions)
    ? payload.pregnancy_companions.filter((item) => item && typeof item === 'object')
    : [];
  const pregnancyGuidance = isCharacterMode
    ? ''
    : buildPregnancyGuidance(existingState, { cues: payload.narrative_cues, realistic: payload.realistic_world });
  return [
    buildWorldBaselineBlock(payload?.world_baseline_prompt),
    buildCalendarBlock(payload?.calendar_note, false),
    buildContraceptionBlock(payload?.contraception_levels, false),
    buildSelfTestBlock(payload?.self_test, false, payload?.self_test_results),
    buildMainFlowDrugBlock(payload),
    racePhysiologyPrompt,
    '<bs_biotracker>',
    '[并行生理追踪上下文]',
    '以下内容来自并行运行的角色生理状态追踪支流。',
    '已注册角色状态仅供叙事参考，不要在回复中复述字段、JSON 或本段上下文。',
    '状态为只读；若剧情没有明确触发变化，不要编造与之冲突的生理、心理或关系变化。',
    '本段不是 MVU、小白 X 或任何变量系统的变量，由插件自行维护：不得对其中任何字段输出 UpdateVariable、JSONPatch、<state> 或其他变量更新。',
    '',
    buildNarrativePerspectiveBlock(perspective, { hasExam }),
    pregnancyGuidance,
    buildMainFlowFieldNotes(existingState, density, { perspective }),
    ...(largePregnancy ? ['有逐胎列名时，fetuses 每行一胎，按列名读取并合并各胎共有信息。行号从1起，仅用于本轮指认。'] : []),
    '',
    '[当前已注册角色状态]',
    serializeStateForPrompt(largePregnancy ? compactNarrativeFetuses(existingState) : existingState),
    ...(companions.length > 0 ? [
      '[有向伴侣知情范围（GM 参考）]',
      '每笔记录仅限定该名伴侣（partner）对该名孕育者（female）的知情状态，严禁跨角色迁移（配偶知甲不代表知乙，不代表孕育者本人知情，也不代表配偶自身怀孕）；知情仅限怀孕这件事本身，不得推论其知晓胎数、真实胎父或真假孕真相；未知／未记录不等于一定不知。',
      serializeStateForPrompt(companions),
    ] : []),
    ...(views.length > 0 ? [
      '[在场角色对他人怀孕的看法]',
      '每笔只是 holder 自己对 subject 是否怀孕、孕龄、胎数等的看法，可能有误；只用来写 holder 的言行，不得当成事实，也不代表 subject 本人或其他人知道。没列出的看法一律视为未知。',
      serializeStateForPrompt(views),
    ] : []),
    ...(presentSires.length > 0 ? ['[在场精方]', '已建档的精方（精液提供者）；只读，描写须与描述一致。virility 是天生的精力与繁殖力，condition 是此刻的状态（存量、繁殖季、精力高峰；存量偏低时射精较稀、量较少），精液的稀稠多寡以 condition 为准；sword 是阳物与同体型的人相比（偏大、硕大、偏小、短小）；没有这些栏代表一般、与体型相称。figure、活力、情压、性欲、需求、穿着、认知与日记和上面角色状态的同名栏位同义；日记与认知是他本人的，别人不会知道。', ...(presentSires.some((sire) => sire.psychology) ? [MOOD_NARRATIVE_NOTE] : []), ...(presentSires.some(hasSireExperience) ? [SIRE_EXPERIENCE_NOTE] : []), serializeStateForPrompt(presentSires)] : []),
    ...(!isCharacterMode && payload.recent_operation_results?.length ? ['[上轮已结算的生殖操作结果]', '可据此描写合理可见的后果（例如破套可能当场被发现），不要求本轮处理；这不是角色已知的事实，不得让角色无依据得知受孕、胎数或胎父，也不能自动写入认知。', serializeStateForPrompt(payload.recent_operation_results.map(({ name, applied, message }) => ({ name, applied, message })))] : []),
    fetusTagBlock,
    '</bs_biotracker>',
  ].filter((part) => part !== '').join('\n');
}

/**
 * 本楼生理提示（1.6.2 叙事导演）：单独注入在最近一则讯息之前（深度 1），不跟状态一起放在十几楼之前——
 * 实测放在状态里时，主模型常把「刚刚发生」的失禁当作没看见。没有提示时回空字串（把先前注入的清掉）。
 * 1.7.6 支持第 3 参数 { perspective, offscreenNames }：角色视角下过滤并收束可能泄露客观真相的导演句。
 */
export function buildMainFlowCueBlock(cuesInput, styleInput = '', options = {}) {
  const perspective = normalizeNarrativePerspective(options?.perspective);
  const isCharacterMode = perspective === 'character';
  const cues = filterDirectorCuesForPerspective(cuesInput, perspective, {
    offscreenNames: options?.offscreenNames,
  });
  if (!cues.length) return '';
  // 导演文风（1.6.7）：用户写的写法要求，可以多行；只管怎么写，不能推翻上面「必须写到」的规则
  const style = String(styleInput ?? '')
    .replace(/\r\n?/g, '\n')
    .replace(/<\//g, '<\\/')
    .replace(/[\u0000-\u0009\u000b-\u001f\u007f\u0080-\u009f]/g, ' ')
    .trim();
  return [
    '<bs_biotracker_cues>',
    `[本楼生理提示]（并行生理追踪，只读；${isCharacterMode ? '角色视角，严禁借提示剧透未察觉的怀孕、假孕真相、胎数或生父；' : ''}不要在回复中复述本段）`,
    '需求可自然带进叙事，不要求本轮处理；忍着的需求照原因写她的忍耐与身体反应，不替任何人决定去处理。',
    isCharacterMode
      ? '以「刚刚发生：」开头的是已经发生的可感知身体反应（撑到极限、破水、出血、宫缩阵痛、生产、服药反应、月经来了），这一轮正文必须写成不由自主的身体体感，不得据此擅自替角色断言真假孕、胎数或生父。'
      : '以「刚刚发生：」开头的是系统已经结算、已经发生的事（撑到极限撑不住了、破水、分娩前兆、产程卡住、生下孩子、流产、服药的结果、月经来了），这一轮正文必须写到，写成不由自主的身体反应，不能当作没发生，也不能改成她还在忍、或改成她及时赶到。',
    '以「限制：」开头的是系统还没结算的事，正文不能抢先写成已经发生。',
    cues.some((cue) => cue.startsWith('伴孕：'))
      ? (isCharacterMode
        ? '以「伴孕：」开头的是伴侣本人起的不适体感：只写成其本人的身体反应，不点名离场或未公开来源，不据此推断真假孕或孩子是谁的；不必每楼重提。'
        : '以「伴孕：」开头的是伴侣跟着起的反应（真孕与伴侣相信的假孕都可能引起）：写成其本人的体感，不是本人怀孕，也不表示孩子是谁的或对方一定是真孕；不必每楼重提。')
      : '',
    style ? `写法（用户指定，只管怎么写；与上面冲突时以上面为准）：\n${style}` : '',
    serializeStateForPrompt(cues),
    '</bs_biotracker_cues>',
  ].filter(Boolean).join('\n');
}

export function projectHatchingEggs(profile) {
  delete profile.lostEggs; // 只是纪录，发生当下已另外通知
  if (typeof profile.hatchingEggs === 'string') return;
  // 待孵蛋交接含原始记忆、编号与壳膜数值，提示只需要知道有几枚、各有几胎。
  // 巢名与谁还不知情要看整个聊天，由 tracker.js 先换成文字；这里是直接组装时的退路。
  const text = summarizeHatchingEggs(profile.hatchingEggs);
  if (text) profile.hatchingEggs = text;
  else delete profile.hatchingEggs;
}

// 仅处理提示词副本。直接组装主线时也可能收到尚未投影的胎儿。
export function stripFetalInternals(view) {
  delete view.sexFixed;
  delete view.thermalSex;
  delete view.fluidVolume;
  delete view.nestedInEmbryoId;
  delete view.nestedReleased;
  delete view.memories;
  for (const key of Object.keys(view)) {
    if (/^(shell|kept)[A-Z]/.test(key)) delete view[key];
  }
}

/**
 * 主线叙事看到的角色状态：避孕结果只在刚结算后的下一次叙事出现（之后仍保存在资料里，
 * 但不再每轮提醒）；notify 整栏拿掉，改由叙事导演给提示。
 * 1.7.6 支持 { perspective }：gm 保留完整 GM 视角（去内部 embryoId）；character 彻底剥离客观真相。
 */
export function projectNarrativeState(existingState = {}, recentResults = [], { perspective = 'gm' } = {}) {
  const mode = normalizeNarrativePerspective(perspective);
  if (mode === 'character') {
    return Object.fromEntries(Object.entries(existingState || {}).map(([name, item]) => {
      if (!item?.profile) return [name, item];
      const profile = projectCharacterPerspectiveProfile(item.profile, {
        offscreen: item?.offscreen === true || item.profile?.base?.isHere === false,
      });
      projectHatchingEggs(profile);
      if (Array.isArray(profile.diary) && profile.diary.length > MAINFLOW_DIARY_LIMIT) {
        profile.diary = profile.diary.slice(-MAINFLOW_DIARY_LIMIT);
      }
      return [name, { ...item, profile }];
    }));
  }
  const results = Array.isArray(recentResults) ? recentResults : [];
  const fresh = (tool, test = () => true) => new Set(results.filter((item) => item?.name === tool && test(item)).map((item) => item.female));
  const condomFresh = fresh('bsAddSperm', (item) => String(item.message || '').includes('deposit'));
  // 事后避孕 1.5.3 起走生殖干预；旧存档的操作纪录可能还是 bsAbortion
  const emergencyFresh = new Set([...fresh('bsAbortion'), ...fresh('bsReproductiveIntervention', (item) => String(item.message || '').includes('事后避孕'))]);
  return Object.fromEntries(Object.entries(existingState || {}).map(([name, item]) => {
    if (!item?.profile) return [name, item];
    const profile = { ...item.profile };
    projectHatchingEggs(profile);
    delete profile.afterbirthRound;
    delete profile.fluidRound;
    // 点名过期字段是给追踪模型的，主线不需要
    delete profile.staleDescriptionFields;
    // 本季能不能用 bsGrowBody、射精量提示只给追踪模型
    if (profile.base) {
      const { bodyGrowth: _bodyGrowth, amountHint: _amountHint, ...narrativeBase } = profile.base;
      profile.base = narrativeBase;
    }
    if (profile.belief) {
      const cleanBelief = sanitizeBeliefForMainline(profile.belief);
      if (cleanBelief) profile.belief = cleanBelief;
      else delete profile.belief;
    }
    if (profile.lastExam) {
      const cleanExam = sanitizeLastExamForMainline(profile.lastExam, 'gm');
      if (cleanExam) profile.lastExam = cleanExam;
      else delete profile.lastExam;
    }
    if (!condomFresh.has(name)) delete profile.lastCondomResult;
    if (!emergencyFresh.has(name)) delete profile.lastEmergencyResult;
    // 还在经期阶段就已经有胎儿，是受精卵尚未着床：旁白看不到，等着床进入胚前期才出现
    if (profile.pregnant && MENSTRUAL_STAGES.includes(String(profile.base?.stage || ''))) delete profile.pregnant;
    // 日记（1.5.1）：主线只送最近 MAINFLOW_DIARY_LIMIT 篇
    if (Array.isArray(profile.diary) && profile.diary.length > MAINFLOW_DIARY_LIMIT) profile.diary = profile.diary.slice(-MAINFLOW_DIARY_LIMIT);
    // 胎儿事件纪录是给追踪模型防重复的，主线只看各胎的健康刻度
    if (Array.isArray(profile.pregnant?.fetuses)) {
      // 胚前期（5 周内）性腺还没分化，旁白拿不到性别；进孕早期才给
      const embryonic = profile.base?.stage === '胚前期';
      profile.pregnant = { ...profile.pregnant, fetuses: profile.pregnant.fetuses.filter(isFetusKnownToCharacter).map((fetus) => {
        let stripped = { ...stripNarrativeHiddenTags(fetus) };
        stripFetalInternals(stripped);
        // 胎盘位置细节给追踪模型；主线只收会影响描写的后果（胎动较闷、前置不能顺产、分得少）
        if (stripped && typeof stripped === 'object' && stripped.placenta !== undefined) {
          const { placenta, ...rest } = stripped;
          const note = getMainlinePlacentaNote(placenta);
          stripped = note ? { ...rest, placenta: note } : rest;
        }
        if (!embryonic || !stripped || typeof stripped !== 'object') return stripped;
        const { gender: _gender, ...rest } = stripped;
        return rest;
      }) };
    }
    if (Array.isArray(profile.children)) profile.children = profile.children.map(stripNarrativeHiddenTags);
    if (profile.pregnant) {
      const { fetalEvents: _fetalEvents, pendingOffscreen: _pending, afterbirth: _afterbirth, cervicalSeal: _seal, uterineMilk: _milk,
        leakNotice: _leakNotice, fluidState: _fluidState, ...pregnant } = profile.pregnant;
      if (Array.isArray(pregnant.fetuses) && pregnant.fetusesCount != null) pregnant.fetusesCount = pregnant.fetuses.length;
      if (pregnant.prenatalCare?.startsWith?.('未察觉（')) pregnant.prenatalCare = '未察觉';
      profile.pregnant = pregnant;
    }
    // notify 是写给追踪模型的（1.6.7）：主线要知道的事改由叙事导演给（「刚刚发生」「限制」等提示）
    delete profile.notify;
    return [name, { ...item, profile }];
  }));
}

/**
 * 状态 JSON 注入防线：序列化后转义 `</` 与换行——角色卡/注册内容（描述、日记、
 * 种族名等）可能含 `</bs_biotracker>` 或伪指令段，若不转义可提前闭合包裹标签
 * 向主线 LLM 注入任意指令（安全审查 P1，实测可达主模型）。
 */
function serializeStateForPrompt(state) {
  return JSON.stringify(state)
    .replace(/<\//g, '<\\/')
    .replace(/\r?\n/g, '\\n');
}

/** 追踪视角：孕龄到了自然察觉的时点时，附在角色档案上的提示 */
export const NATURAL_PREGNANCY_CUE = '现在较容易注意到妊娠相关自然线索；是否察觉、误解或拒信依剧情，不自动确认怀孕。';

/** v4 兼容模式的输出结构指令，与 response_format 双重约束降低掉格式概率。 */
export function buildFormattedOutputV4Instruction() {
  return [
    '【输出格式（强制）】',
    '你处于格式化输出模式：不要输出 Markdown、不要输出代码块、不要输出解释文字或任何对象之外的字符。',
    '只输出一个可直接 JSON.parse 的 JSON 对象，结构为：',
    '{"tool_calls": [{"name": "工具名", "arguments": {"参数名": "值"}}], "character_checks": [{"female": "角色名", "status": "no_change|updated|present|offscreen"}]}',
    'arguments 必须是一个对象；工具名与参数必须来自 available_tools 与变量语义说明。',
    'character_checks 必须对每名已追踪角色恰好输出一笔（即使无变化 status 也写 no_change）；无工具操作时输出 {"tool_calls": []}，但 character_checks 仍须完整。',
  ].join('\n');
}

export function buildJsonRetryInstruction() {
  return [
    '你上一条回复不是合法 JSON。',
    '现在请重新作答，并且只输出一个可直接 JSON.parse 的 JSON 对象。',
    '不要输出 Markdown，不要输出 ```json，不要输出解释文字，不要输出对象之外的任何字符。',
  ].join('\n');
}

// ═══ 二、种族与胚胎设定 ══════════════════════════════════════════

/**
 * 提示词插值防线：剥离换行、闭合标签与控制字符——race/derivedType 等用户可控字符串
 * 直接拼进高优先级规则段，含换行或闭合标签可截断段落注入伪指令。
 * 只影响显示，不改语义（种族名本身不含换行才是合法）。
 */
function sanitizePromptText(value) {
  return String(value ?? '')
    .replace(/[\r\n\t]/g, ' ')
    .replace(/<\//g, '<\\/')
    // C0 + DEL + C1 控制区（含 NEL U+0085）
    .replace(/[\u0000-\u001f\u007f\u0080-\u009f]/g, ' ')
    .trim();
}

/**
 * 剧本级的人类与社会常识。它不是种族参数，也不参与物种名录；
 * 留空即沿用普通人类基准。压成单行可避免用户文字闭合高优先级提示区块。
 */
export function buildWorldBaselineBlock(value) {
  const text = sanitizePromptText(value);
  return text ? `[世界基准]\n${text}` : '';
}

export const COMPANION_EGGS_DEFINITION_PROMPT = [
  '[伴生卵定义]',
  '- 每张胎儿卡代表一名能成功长大并繁衍的有效后代；companionEggCount 是它伴随的背景卵数量（伴生卵），不会发育，也不会成为胎儿卡或孩子。',
  '- 剧情可描写产下整群卵（有效后代加上伴生卵），但分娩与族谱只建立那一名有效后代，不要为每枚卵新增胎儿卡或孩子。',
  '- 胎生与胎转卵生恒为 0。其他胚型有没有伴生卵由种族的典型伴生卵数量决定，不能只因属于卵生、卵胎生或不定型就自行增加。',
  '- 自然受精时，当下胜出精源的有效精液量会影响整群规模：20 为标准量，10／30／40 分别约为 0.75／1.25／1.5 倍，再叠加约 ±10% 生理波动。受精不会因此扣除或清空可见精液残留。',
].join('\n');

/**
 * 从短敘述里取一句极短的辨识提示：按逗号逐句累积到长度上限，
 * 且至少收到一句中文（短敘述多以英文原名开头，只有英文时信息量不足）。
 * 目的是让模型在名录阶段就能分辨形近种族（人鱼／鱼人、精灵／妖精），
 * 完整介绍仍由 buildSingleRacePhysiologyBlock 在该族真正登场时给出。
 */
export function buildRaceCatalogHint(text) {
  const line = sanitizePromptText(text);
  if (!line) return '';
  const clauses = line.split(/[；。]/)[0].split('，').map((part) => part.trim()).filter(Boolean);
  const picked = [];
  for (const clause of clauses) {
    // 长度上限只在已经收到中文之后才生效——只有英文原名的提示没有辨识价值，
    // 不能因为下一句中文超出预算就把它挡在外面
    const hasChinese = /[一-龥]/.test(picked.join('，'));
    if (picked.length > 0 && hasChinese && [...picked, clause].join('，').length > 28) break;
    picked.push(clause);
    const current = picked.join('，');
    if (current.length >= 10 && /[一-龥]/.test(current)) break;
  }
  return picked.join('，');
}

/**
 * 种族名录：模型在写 base.race 或 bsAddSperm.race 时唯一的词汇表来源。
 * 没有它模型只能凭空造名，而自创种族查不到生理参数、会静默走预设值。
 * withHints=false 只有名字，约 350 token，适合每轮都发的追踪请求；
 * withHints=true 附极短辨识提示，适合一次性的注册请求。
 */
export function buildRaceCatalogBlock({ withHints = false, selection = null } = {}) {
  const normalized = normalizeRaceCatalogSelection(selection);
  const selectedRaces = normalized ? new Set(normalized.races) : null;
  const selectedDerivedTypes = normalized ? new Set(normalized.derivedTypes) : null;
  // 按当前生效的胚型分组：百科改过胚型的物种要列在新组下
  const groupLines = getRaceGroupsByEmbryoType().map(({ label, races }) => {
    const names = races.filter((race) => !selectedRaces || selectedRaces.has(race)).map((race) => {
      // 注册时附体型与体态，方便选种族、填 base.bodySize；追踪请求不带提示以省 token
      const displayName = getRaceDisplayName(race);
      const hint = withHints ? [buildRaceCatalogHint(getRaceIntroductionLine(race)), getRaceCatalogBodyTag(race)].filter(Boolean).join('·') : '';
      return hint ? `${displayName}(${hint})` : displayName;
    });
    return names.length > 0 ? `- ${label}: ${names.join('、')}` : '';
  }).filter(Boolean);
  const derivedTypes = DERIVED_TYPE_RACES.filter((type) => !selectedDerivedTypes || selectedDerivedTypes.has(type));
  if (groupLines.length === 0 && derivedTypes.length === 0) return '';
  return [
    '[可用种族名录]',
    '以下是本故事启用的系统内建物种，写 base.race、fatherRace、bsAddSperm.race 时应从下列项目中选择。',
    ...groupLines,
    derivedTypes.length > 0 ? `- 衍生类型（写作 [类型]种族，如 [血族]人类）: ${derivedTypes.map((type) => {
      const displayType = getDerivedTypeDisplayName(type);
      const hint = withHints ? buildRaceCatalogHint(getDerivedTypeIntroductionLine(type)) : '';
      return hint ? `${displayType}(${hint})` : displayType;
    }).join('、')}` : '',
    '名录外的形象请就近归入本次名录中最相似的一项，不要自创种族名——自创名称在系统内查不到生理参数。',
    '混血以 x 分隔，装饰子项以 - 附加；两侧只能使用本次名录列出的种族名。',
  ].filter(Boolean).join('\n');
}

function formatNumber(value, digits = 2) {
  const num = Number(value);
  if (!Number.isFinite(num)) return '未知';
  const rounded = Number(num.toFixed(digits));
  return Number.isInteger(rounded) ? String(rounded) : String(rounded);
}

function formatCycleDays(ratio) {
  const days = Math.round(28 * Number(ratio || 1));
  return `${days}天左右`;
}

/** 经期加上乏情：乏情期在月经之后，不排卵、不受孕；没有乏情就只报经期。季内多轮的写出发情季长短 */
/** 储精（1.6.3）的白话：多少天减半、多久剩一成 */
export function formatSpermStorage(days) {
  const value = Math.max(0, Number(days) || 0);
  return `有储精囊：射进来的会自动收一小份，也能主动收进去、看准时机再放出来受精；囊里的精子约 ${formatNumber(value)} 天减半、约 ${Math.round(value * Math.log2(10))} 天剩一成。收放由她控制：存着的不会受孕，月经、排精也带不走；放回子宫才会受孕，之后也照常会被月经或排精带走。自然排卵时囊会自己漏出约两成`;
}

/** 储精给画面看的短版（百科编辑器的即时说明、百科页）：只讲多久减半与收放的要点；完整规则见 formatSpermStorage（送模型） */
export function formatSpermStorageShort(days, { withHalfLife = true } = {}) {
  const value = Math.max(0, Number(days) || 0);
  const tenth = `约 ${Math.round(value * Math.log2(10))} 天剩一成`;
  return `${withHalfLife ? `约 ${formatNumber(value)} 天减半、` : ''}${tenth}；存着的月经、排精带不走，放回子宫才会受孕`;
}

function formatCycleWithDormancy(ratio, dormancyDays, seasonCycles = 1) {
  const dormancy = Math.round(Math.max(0, Number(dormancyDays) || 0));
  if (dormancy <= 0) return formatCycleDays(ratio);
  const active = Math.round(28 * Number(ratio || 1));
  const cycles = Math.max(1, Math.round(Number(seasonCycles) || 1));
  if (cycles <= 1) return `${active}天左右；月经后另有约 ${dormancy} 天乏情期（不排卵、不受孕），约 ${active + dormancy} 天才有一次受孕机会`;
  return `${active}天左右；繁殖季连续约 ${cycles} 轮（约 ${active * cycles} 天，每轮都能受孕），之后进入乏情期约 ${dormancy} 天（不排卵、不受孕），约 ${active * cycles + dormancy} 天一季`;
}

function formatYearMonthApprox(days) {
  const safeDays = Math.max(0, Math.round(Number(days) || 0));
  const totalMonths = Math.max(1, Math.round(safeDays / 30.4));
  const years = Math.floor(totalMonths / 12);
  const months = totalMonths % 12;
  if (years <= 0) return `${totalMonths}个月`;
  if (months <= 0) return `${years}年`;
  return `${years}年${months}个月`;
}

function formatGestation(value) {
  const speed = Number(value || 1);
  if (!Number.isFinite(speed) || speed <= 0) return '未知';
  const days = Math.round(280 / speed);
  if (days >= 365) return `${days}天左右（约${formatYearMonthApprox(days)}）`;
  const weeks = (days / 7).toFixed(1);
  return `${days}天左右（约${weeks}周）`;
}

function formatRecoveryDays(value) {
  const days = Math.round(Number(value || 0));
  if (!Number.isFinite(days)) return '未知';
  if (days >= 365) return `${days}天左右（约${formatYearMonthApprox(days)}）`;
  if (days >= 14) return `${days}天左右（约${formatNumber(days / 7, 1)}周）`;
  return `${days}天左右`;
}

/** 物种层面只知道恢复系数；实际天数在分娩当下再乘活力、经产与胎数因子 */
function formatRecoveryBaseline(coefficient) {
  const value = Number.isFinite(Number(coefficient)) && Number(coefficient) > 0 ? Number(coefficient) : 1;
  return `基准${formatRecoveryDays(computePostpartumRecoveryDays({ recoveryCoefficient: value }))}（恢复系数 ${formatNumber(value)}；实际再依活力等级、经产次数与该次胎数调整）`;
}

const BODY_SIZE_HEIGHT_REFERENCES = Object.freeze(['30 cm 以下', '约 90–120 cm', '约 120–150 cm', '约 150–190 cm', '约 190–250 cm 或人身加大型下半身', '约 3–6 m', '6 m 以上']);

function formatBodySizeLevel(value) {
  const num = Number(value);
  const index = Math.max(0, Math.min(BODY_SIZE_LEVEL_NAMES.length - 1, Math.round(num) - 1));
  return `${formatNumber(num, 1)} 级（${BODY_SIZE_LEVEL_NAMES[index]}，${BODY_SIZE_HEIGHT_REFERENCES[index]}）`;
}

const BODY_PLAN_DESCRIPTIONS = Object.freeze({
  humanoid: '胸、腰、臀三围都适用，孕肚是前腹隆起',
  hybrid: '人类上身接非人下半身（马身、蛛身、蛇尾、鱼尾、触腕等），胸围适用；下半身为兽躯者子宫与孕肚在兽躯，下半身为尾或触腕者孕肚在前腹、没有腿',
  beast: '动物或异形体型，不套用人类的三围与孕肚描写',
  any: '形体不固定，能变化形体或同族形态差异大，按个体当下的形态描写',
});

/** 体态：告诉模型这个种族怎么出场、孕肚长在哪；能变形的种族记常态 */
function getBodyPlanText(bodyPlan) {
  const label = RACE_BODY_PLAN_LABELS[bodyPlan];
  return label ? `${label}：${BODY_PLAN_DESCRIPTIONS[bodyPlan]}。` : '';
}

/** 人类（恒温）从零到满的小时数；种族步调是倍率 */
const BASE_NEED_HOURS = Object.freeze({ food: 16, thirst: 12, urine: 8, stool: 36, sleep: 18, companionship: 168 });
const PACE_LABELS = Object.freeze({ food: '饿', thirst: '渴', urine: '尿', stool: '便', sleep: '困', companionship: '伴' });

function formatNeedDuration(hours) {
  return hours >= 48 ? `${formatNumber(hours / 24, 1)} 天` : `${Math.round(hours)} 小时`;
}

/**
 * 代谢步调（1.5.4）给模型与百科看：恒温、不水栖、不独居的就是人类，回传空字串省掉这一行。
 * 混血照血统加权；体型另乘系数（大的慢、小的快），这里不算进去。
 */
export function getMetabolismPaceText(race, bloodline = null, tie = null, compact = false) {
  const pace = getMergedMetabolismPace(race || '', bloodline, null, null, tie);
  const keys = Object.keys(BASE_NEED_HOURS);
  const changed = keys.filter((key) => Math.abs((pace[key] ?? 1) - 1) >= 1e-6);
  if (pace.type === 'warm' && changed.length === 0) return '';
  const type = METABOLISM_TYPES[pace.type] || METABOLISM_TYPES.warm;
  const traits = [];
  if (pace.type !== 'warm') traits.push(`${type.label}${type.hint ? `（${type.hint}）` : ''}`);
  if (pace.aquatic) traits.push('水栖，一直泡在水里，不太渴');
  if (pace.solitary) traits.push('天性独来独往，很少觉得寂寞');
  if (compact && traits.length) return traits.join('；');
  const durations = changed.map((key) => `${PACE_LABELS[key]} ${formatNeedDuration(BASE_NEED_HOURS[key] / (pace[key] || 1))}`);
  return `${traits.length ? `${traits.join('；')}；` : ''}从零到满约：${durations.join('、')}（人类：饿 16 小时、渴 12 小时、尿 8 小时、便 36 小时、困 18 小时、伴 7 天；体型大的再慢一些、小的再快一些）。`;
}

/** 注册名录的辨识提示后缀：「5级·半人形」，有变化态写「4→7级」 */
function getRaceCatalogBodyTag(race) {
  const profile = getRacePhysiologyProfile(race) || {};
  const size = profile.bodySize === null || profile.bodySize === undefined ? '可变'
    : profile.bodySize === BODY_SIZE_INDIVIDUAL ? '依个体'
      : `${profile.bodySize}${typeof profile.altFormBodySize === 'number' ? `→${profile.altFormBodySize}` : ''}级`;
  const plan = RACE_BODY_PLAN_LABELS[profile.bodyPlan];
  return plan ? `${size}·${plan}` : size;
}

/** 体型 1–7 级，人类为 4；只供叙述参考，不限制交合与受孕 */
function getBodySizeText({ bodySize, bodySizeSd, altFormBodySize } = {}) {
  if (bodySize === null || bodySize === undefined) return '可变，能随对象调整形体，与任何对象都恰好契合。';
  if (bodySize === BODY_SIZE_INDIVIDUAL) return '依个体而定：同族大小差异极大，按子项或个体判断。';
  const hasAltForm = typeof altFormBodySize === 'number';
  const parts = [`${hasAltForm ? '常态 ' : ''}${formatBodySizeLevel(bodySize)}`];
  const sd = Number(bodySizeSd);
  if (Number.isFinite(sd) && sd > 0) parts.push(`族内个体差异约 ±${formatNumber(sd)} 级`);
  if (hasAltForm) parts.push(`变化态 ${formatBodySizeLevel(altFormBodySize)}`);
  return `${parts.join('；')}。1–7 级，人类为 4。`;
}

/**
 * 追踪端的 maleBodySize 提示：依当前生效资料（含百科覆写）列出依个体的物种，
 * 插入当下精方还不在状态里、他的生理块不会送出，模型只能靠这一段知道要不要填体型。
 */
export function buildBodySizeToolNote({ selection = null } = {}) {
  const individual = getAllRaces().filter((race) => isRaceInCatalogSelection(selection, race)
    && getRacePhysiologyProfile(race)?.bodySize === BODY_SIZE_INDIVIDUAL);
  return [
    '[体型参数]',
    individual.length > 0
      ? `- bsAddSperm insert 时，精方种族体型为依个体者必须按剧情传 maleBodySize：${individual.join('、')}。未收录的自订种族同样要传。`
      : '- bsAddSperm insert 时，精方为未收录的自订种族必须按剧情传 maleBodySize。',
    '- 其余种族只在剧情写明对方比同族明显高大或矮小时传；精方是已注册角色时省略。',
  ].join('\n');
}

function getBirthDifficultyText(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return '未知';
  if (num <= 0.5) return '偏容易，产道适应与排出过程通常较顺。';
  if (num <= 0.9) return '略低于常规难度，整体偏顺产。';
  if (num <= 1.25) return '常规难度，需看胎位与当下状态。';
  if (num <= 2) return '偏困难，较容易出现产程阻滞或额外负担。';
  if (num <= 4) return '高难度，难产风险明显偏高。';
  return '极高难度，通常属于非常危险或非常罕见的分娩体系。';
}

function getBreedToleranceText(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return '未知';
  if (num <= 0.2) return '承载能力极低，属于早产入袋一类的繁殖策略；孕期会被胎儿严重拖垮，几乎无法维持日常活动。';
  if (num <= 0.6) return '承载能力偏低，孕期负担沉重，容易虚弱、阻滞与不适，行动力明显下降。';
  if (num <= 1.25) return '常规承载力，孕期会切实感到负担，接近人类标准。';
  if (num <= 3) return '承载能力偏高，孕期负担较轻，日常活动大致不受影响。';
  if (num <= 8) return '承载能力很高，妊娠几乎不削弱她；照常行动、劳作乃至战斗都在能力范围内。';
  return '承载能力极高，妊娠对身体近乎无负担，行动力与常态无异。';
}

function getImpregnationDifficultyText(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return '未知';
  if (num <= 0.33) return '极易受精，受孕门槛很低。';
  if (num <= 0.75) return '较易受精，成功受孕概率偏高。';
  if (num <= 1.25) return '受精难度中等，接近常规物种标准。';
  if (num <= 2.5) return '受精难度偏高，需要更合适的条件才容易着床。';
  if (num <= 4) return '受精难度很高，同族内尚可尝试，跨物种受孕会明显变难。';
  if (num <= 6) return '受精难度极高，基本只在同族或高度相容的对象之间较有机会成功。';
  return '受精难度近乎封闭，基本限制同族；跨物种受孕通常可视为极难甚至接近不可能。';
}

function getProlificacyText(orgasmOvulationAmount, identicalProbability) {
  const ovulation = Number(orgasmOvulationAmount);
  const identical = Number(identicalProbability);
  if (!Number.isFinite(ovulation) && !Number.isFinite(identical)) return '未知';
  const safeOvulation = Number.isFinite(ovulation) ? ovulation : 1;
  const safeIdentical = Number.isFinite(identical) ? identical : 0;
  const twinScore = safeOvulation * 10 + safeIdentical;
  let overall = '极低';
  let summary = '通常以单胎为绝对主流，多胎属于少见情况。';
  if (twinScore >= 80) {
    overall = '极高';
    summary = '多胎妊娠应视为高概率事件，异卵与同卵扩增都相当活跃。';
  } else if (twinScore >= 50) {
    overall = '偏高';
    summary = '具备明显多胎倾向，异卵多胎常见，且存在稳定的同卵扩增机会。';
  } else if (twinScore >= 25) {
    overall = '中高';
    summary = '单胎与多胎都较常见，双胎或更多胎的概率明显高于常规种族。';
  } else if (twinScore >= 10) {
    overall = '中等';
    summary = '仍以单胎为主，但已具备可感知的双胎倾向。';
  } else if (twinScore >= 5) {
    overall = '偏低';
    summary = '大多仍是单胎，偶尔会出现双胎。';
  }

  return `${overall}。${summary} ${getOvulationText(safeOvulation)} ${getIdenticalText(safeIdentical)}`;
}

// 自然排卵每周期只有 1 颗；额外排卵只在高潮时按当下活力排出，异卵多胎主要由此而来
function getOvulationText(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return '异卵多胎倾向未知';
  if (num <= 0) return '每周期只排 1 颗卵，高潮也不会额外排卵，异卵多胎几乎不会发生。';
  if (num <= 1) return '平时只排 1 颗卵；高潮时可额外排出 1 颗，异卵双胎主要由此而来。';
  if (num <= 3) return '平时只排 1 颗卵；高潮时可额外排出数颗，高潮前后同房容易形成异卵多胎。';
  if (num <= 6) return '平时只排 1 颗卵；高潮时一次排出多颗，高潮前后同房常形成异卵多胎。';
  return '平时只排 1 颗卵；高潮时一次排出大量卵，高潮前后同房几乎必成一窝。';
}

function getIdenticalText(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return '同卵倾向未知';
  if (num <= 5) return '同卵分裂倾向很低，由单胎扩增出的同卵多胎较少见。';
  if (num <= 20) return '同卵分裂倾向偏低到中等，存在由单胎扩增为同卵双胎的机会。';
  if (num <= 50) return '同卵分裂倾向明显，受精后继续分裂形成同卵多胎并不罕见。';
  return '同卵分裂倾向很高，单一受精卵扩增成复数胎儿的概率相当显著。';
}

/**
 * 百科编辑器的即时换算：把一个栏位的数值翻成白话（孕期几天、产后几天、负担多重…），
 * 与资料页、提示词同一套句子。value 为空字串或无效时回空字串
 */
/**
 * 胎儿生长型的定义：<bs_race> 里出现过的型各说明一次（同胚型的说明也只出一次，道理相同），
 * 各种族块只写型名。races 是这次送出的种族字串（可为混血），bloodlines 对应混血比例。
 */
function buildFetalGrowthDefinitionPrompt(entries) {
  const shapes = [];
  for (const { race, bloodline = null } of entries) {
    for (const part of [race, ...getRaceComponents(race)]) {
      const shape = getFetalGrowthShapeByRace(part, part === race ? bloodline : null);
      if (shape && !shapes.includes(shape)) shapes.push(shape);
    }
  }
  if (shapes.length === 0) return '';
  return [
    '[胎儿生长型定义]',
    '- 只管胎量（孕肚）在孕期的哪一段变大；各型足月一样大，系统的孕肚大小已照它计算，描写孕肚时依系统数值。',
    '- 母体负担跟成长速度走：长得快的那段最吃力。魔力、灵魂之类其他方面的成长不受生长型限制，照物种短敘述与剧情。',
    ...shapes.map((shape) => `- ${FETAL_GROWTH_SHAPE_LABELS[shape]}：${FETAL_GROWTH_SHAPE_HINTS[shape]}。`),
  ].join('\n');
}

/** 体型为「依个体」的内置物种（提示词列出，名单跟着种族表走，不写死） */
function getIndividualBodySizeRaces() {
  return getAllRaces().filter((race) => getRacePhysiologyProfile(race)?.bodySize === BODY_SIZE_INDIVIDUAL);
}

/** 胎儿生长型的白话：只讲胎量（孕肚）什么时候长，足月一律一样大 */
export function getFetalGrowthShapeText(shape) {
  const key = normalizeFetalGrowthShape(shape) || 'human';
  return `${FETAL_GROWTH_SHAPE_LABELS[key]}，${FETAL_GROWTH_SHAPE_HINTS[key]}（只管孕肚什么时候变大，足月一样大；其他方面的成长照短敘述）`;
}

export function describeRaceFieldValue(field, value, { autoFetalBulkRatio = null } = {}) {
  const empty = value === '' || value === undefined;
  const num = Number(value);
  switch (field) {
    case 'menstrualLengthRatio': return empty || !(num > 0) ? '' : `周期${formatCycleDays(num)}（不含乏情），受精后约 ${formatNumber(calculateImplantationDays(28 * num))} 天着床。`;
    case 'dormancyDays': return empty ? '' : num > 0 ? `每季结束后进入乏情期约 ${Math.round(num)} 天，这段时间不排卵、不受孕。` : '没有乏情期：月经结束就进入下一轮。';
    case 'seasonCycles': return empty || !(num >= 1) ? '' : Math.round(num) <= 1 ? '一季只有一轮：每次月经后就进入乏情期（乏情天数为 0 时不影响）。' : `繁殖季内连续 ${Math.round(num)} 轮周期，跑满才进入乏情期（乏情天数为 0 时不影响）。`;
    case 'gestationSpeciesSpeed': return empty || !(num > 0) ? '' : `足月${formatGestation(num)}。`;
    case 'fetalGrowthShape': return normalizeFetalGrowthShape(value) ? `${FETAL_GROWTH_SHAPE_HINTS[normalizeFetalGrowthShape(value)]}。` : '';
    case 'diapauseMode': return DIAPAUSE_ENCYCLOPEDIA_NOTES[value] || '这族雄性留下的胚胎照常着床。';
    case 'spermStorageDays': return empty ? '' : num > 0 ? `${formatSpermStorageShort(num)}。` : '不能储精。';
    case 'recoveryCoefficient': return empty || !(num > 0) ? '' : `产后${formatRecoveryDays(computePostpartumRecoveryDays({ recoveryCoefficient: num }))}才回到月经周期（实际再依活力、经产与胎数调整）。`;
    case 'birthDifficulty': return empty ? '' : getBirthDifficultyText(num);
    case 'breedTolerance': return empty ? '' : getBreedToleranceText(num);
    case 'impregnationDifficulty': return empty ? '' : getImpregnationDifficultyText(num);
    case 'orgasmOvulationAmount': return empty ? '' : getOvulationText(Math.round(num));
    case 'identicalProbability': return empty ? '' : getIdenticalText(num);
    case 'companionEggsMean': return empty ? '' : num <= 0 ? '没有伴生卵：一胎就是一个孩子。' : `平均每名后代旁伴随约 ${formatNumber(num)} 颗不会发育的背景卵，一窝看起来会大得多。`;
    case 'genderRatio': return empty ? getGenderRatioText(null) : getGenderRatioText(num);
    case 'fetalBulkRatio': {
      if (!empty && value !== null) return num > 0 ? getFetalBulkText(num) : '';
      return Number.isFinite(autoFetalBulkRatio)
        ? `自动（按额外排卵、同卵率与伴生卵推算）：${getFetalBulkText(autoFetalBulkRatio)}。`
        : '自动：按额外排卵、同卵率与伴生卵推算。';
    }
    case 'bodySize': return value === null ? '可变：能随对象调整形体，与任何对象都恰好契合。'
      : value === BODY_SIZE_INDIVIDUAL ? '依个体：同族大小差异极大，按子项或个体判断，插入时要给体型。'
        : `${formatBodySizeLevel(num)}。`;
    case 'bodySizeSd': return empty ? '' : num > 0 ? `族内个体约有 ±${formatNumber(num)} 级的高矮差异；注册时按这个分布抽个体体型。` : '族内个体大小一致。';
    case 'altFormBodySize': return empty || value === null ? '没有变化态。' : `变身后 ${formatBodySizeLevel(num)}；以变化态交合时，契合、套子与子宫容量按这个体型算。`;
    case 'bodyPlan': return getBodyPlanText(value);
    case 'metabolismType': {
      const type = METABOLISM_TYPES[value];
      if (!type) return '';
      const durations = ['food', 'thirst', 'urine', 'stool', 'sleep'].map((key) => `${PACE_LABELS[key]} ${formatNeedDuration(BASE_NEED_HOURS[key] / type.pace[key])}`);
      return `${type.label}：从零到满约 ${durations.join('、')}。`;
    }
    case 'aquatic': return value ? '水栖：一直泡在水里，渴意慢三倍多（人类 12 小时，水栖约 40 小时）。' : '';
    case 'solitary': return value ? '独居：天性独来独往，伴意慢三倍多（人类 7 天，独居约 23 天）。' : '';
    default: return '';
  }
}

/** 每胎占肚子多少：给模型描写孕肚大小用，胎重本身不受影响 */
function getFetalBulkText(ratio) {
  const value = formatNumber(ratio);
  if (ratio < 0.995) return `每胎约标准胎的 ${value}，一窝幼崽个头小，孕肚比同胎数的人类小`;
  if (ratio > 1.005) return `每胎约标准胎的 ${value}，个头大，孕肚比同胎数的人类大`;
  return '每胎与人类标准胎相当';
}

function getGenderRatioText(value) {
  if (value === null) return '雌雄同体或双性体系，不适用传统男女比。';
  if (value === -1) return '无性或非传统二元性别体系，不适用传统男女比。';
  const num = Number(value);
  if (!Number.isFinite(num)) return '未知';
  if (num === 50) return '性别比接近 1:1。';
  if (num > 50) return `后代偏雄性，约 ${Math.round(num)}% 为雄性。`;
  return `后代偏雌性，约 ${Math.round(100 - num)}% 为雌性。`;
}

/** 性别受冷热影响的族（1.8.2）附一句；资料与引擎同一份（egg_incubation.js） */
function getThermalSexText(race, bloodline = null, embryoType = null) {
  const rule = getThermalSexRule(race, bloodline, embryoType);
  if (!rule) return '';
  const shift = (label, value) => (value ? `${label}时雄性${value > 0 ? '多' : '少'} ${Math.abs(value)} 个百分点` : '');
  return `${rule.mode === 'egg' ? '体外孵化' : '孕期'}中段的冷热会改变性别比：全程${[shift('偏冷', rule.cool), shift('偏热', rule.hot)].filter(Boolean).join('、')}，${rule.mode === 'egg' ? '破壳' : '出生'}才揭晓。`;
}

function getInheritanceModeText(race) {
  switch (getRaceInheritanceMode(race)) {
    case 'paternal':
      return '雄核；仅一方具核型时保留精方种族。';
    case 'maternal':
      return '雌核；仅一方具核型时保留卵方种族。';
    default:
      return '一般；混血种族固定视为一般。';
  }
}

function isSameRaceGroup(leftRace, rightRace) {
  const left = getRaceComponents(leftRace).sort();
  const right = getRaceComponents(rightRace).sort();
  if (left.length === 0 || right.length === 0 || left.length !== right.length) return false;
  return left.every((value, index) => value === right[index]);
}

function getGenderRatioDisplay(value) {
  if (value === null) return '双性';
  if (value === -1) return '无性';
  const num = Number(value);
  if (!Number.isFinite(num)) return '未知';
  if (num === 0) return '男女比 0:100（全女性倾向）';
  if (num === 100) return '男女比 100:0（全男性倾向）';
  return `男女比 ${Math.round(num)}:${Math.round(100 - num)}`;
}

function describeShift(nextValue, baseValue, formatter = (value) => String(value)) {
  const next = Number(nextValue);
  const base = Number(baseValue);
  if (!Number.isFinite(next) || !Number.isFinite(base)) return `${formatter(nextValue)}（基准 ${formatter(baseValue)}）`;
  const delta = next - base;
  if (Math.abs(delta) < 0.0001) return `${formatter(next)}（与基准持平）`;
  const direction = delta > 0 ? '上升' : '下降';
  return `${formatter(next)}（相较基准 ${direction} ${formatNumber(Math.abs(delta))}）`;
}

/** 百科「沉睡之种」一列的说明（给玩家看）：看的是这族雄性留下的胚胎，跟卵方是什么种族无关 */
const DIAPAUSE_ENCYCLOPEDIA_NOTES = Object.freeze({
  season: '这族雄性留下的胚胎每一胎都先睡，到这族的醒来季才着床（醒来季在历法里定，没定就睡两到六个月）。睡着时不算怀孕，周期照走、月经冲不掉。',
  condition: '受精当下她虚弱、情压高、饿或渴时，这族雄性留下的胚胎会先睡一到四个周期才着床，处境越差睡越久；处境好就照常着床。',
});

/**
 * 沉睡之种（1.6.4）的种族常识：这族精方留下的胚胎会不会先睡。是天性、不由谁决定，母体也没感觉；
 * 只讲常识，不讲她肚里此刻有没有睡着的胚胎（那是系统藏着的状态）。
 */
function describeDiapauseLore(race) {
  const mode = getRaceDiapauseMode(race);
  if (!mode) return '';
  const nature = '这是天性，不由谁决定，母体也没有感觉；她只能挑什么时候受孕，管不了胚胎什么时候醒，没着床前有没有睡着的胚胎谁也不知道';
  if (mode === 'season') {
    const cal = getActiveCalendar();
    const wake = cal?.diapauseWakes?.[getBaseRaceName(race)] || cal?.diapauseWakes?.[race] || null;
    const when = wake?.season ? `「${sanitizePromptText(wake.season)}」这一季` : (wake?.month ? `每年 ${wake.month} 月 ${wake.day || 1} 日前后` : '');
    // 没定醒来季（菌毒族的潜伏期也是）：照实写先睡两到六个月
    return when ? `这族精方留下的胚胎天生会先睡，到${when}才着床；${nature}` : `这族精方留下的胚胎天生会先睡两到六个月才着床；${nature}`;
  }
  return `受精当下母体虚弱、压力大、饿或渴时，这族精方留下的胚胎常先睡上一到几个周期才着床，处境好就照常着床；${nature}`;
}

function buildSingleRacePhysiologyBlock(race, { growthDetail = false, compact = false } = {}) {
  const profile = getRacePhysiologyProfile(race);
  if (!profile) return '';
  const introductionLine = getRaceIntroductionLine(race);
  const displayName = getRaceDisplayName(race);
  if (compact) {
    return [
      `【${sanitizePromptText(displayName)}】${introductionLine || ''}`,
      `周期${formatCycleWithDormancy(profile.menstrualLengthRatio, profile.dormancyDays, profile.seasonCycles)}，孕期${formatGestation(profile.gestationSpeciesSpeed)}，基准恢复${computePostpartumRecoveryDays({ recoveryCoefficient: profile.recoveryCoefficient })}天`,
      `分娩难度${formatNumber(profile.birthDifficulty)}，承载耐受${formatNumber(profile.breedTolerance)}，胎量×${formatNumber(getFetalBulkRatioByRace(race))}，${FETAL_GROWTH_SHAPE_LABELS[getFetalGrowthShapeByRace(race)]}`,
      `体型${getRaceCatalogBodyTag(race)}`, getMetabolismPaceText(race, null, null, true),
      Number(profile.spermStorageDays) > 0 && formatSpermStorage(profile.spermStorageDays), describeDiapauseLore(race),
    ].filter(Boolean).map(part => part.replace(/。$/, '')).join('。');
  }
  return [
    `【${sanitizePromptText(displayName)}】`,
    introductionLine ? `- 物种短敘述: ${introductionLine}` : '',
    `- 经期长度: ${formatCycleWithDormancy(profile.menstrualLengthRatio, profile.dormancyDays, profile.seasonCycles)}`,
    `- 妊娠长度: ${formatGestation(profile.gestationSpeciesSpeed)}`,
    `- 产后恢复时间: ${formatRecoveryBaseline(profile.recoveryCoefficient)}`,
    Number(profile.spermStorageDays) > 0 ? `- 储精: ${formatSpermStorage(profile.spermStorageDays)}` : '',
    describeDiapauseLore(race) ? `- 沉睡之种: ${describeDiapauseLore(race)}` : '',
    `- 分娩难度: ${getBirthDifficultyText(profile.birthDifficulty)}`,
    `- 承载耐受: ${getBreedToleranceText(profile.breedTolerance)}（数值 ${formatNumber(profile.breedTolerance)}；越高则孕期越不被削弱）`,
    `- 受精难度: ${getImpregnationDifficultyText(profile.impregnationDifficulty)}`,
    `- 遗传核型: ${getInheritanceModeText(race)}`,
    `- 典型伴生卵数量: ${formatNumber(getCompanionEggsMeanByRace(race))}（每名有效后代伴随的背景卵；自然受精会依有效精液量调整后再作约 ±10% 波动；均值 0 恒为 0）`,
    `- 胎儿份量: ${getFetalBulkText(getFetalBulkRatioByRace(race))}（只影响孕肚大小，胎重照常）`,
    // 同一型的说明在 <bs_race> 里只出一次（buildFetalGrowthDefinitionPrompt），这里只写型名；百科单页才写全
    `- 胎儿生长型: ${growthDetail ? getFetalGrowthShapeText(getFetalGrowthShapeByRace(race)) : FETAL_GROWTH_SHAPE_LABELS[getFetalGrowthShapeByRace(race)]}`,
    `- 多产性: ${getProlificacyText(profile.orgasmOvulationAmount, profile.identicalProbability)}；额外排卵倾向 ${formatNumber(profile.orgasmOvulationAmount)}（高潮时按当下活力占比排出，每周期黄体期前、黄体期各一次），同卵多胎概率 ${formatNumber(profile.identicalProbability)}%`,
    `- 性别比: ${getGenderRatioText(profile.genderRatio)}${getThermalSexText(race)}`,
    `- 体型: ${getBodySizeText(profile)}`,
    profile.bodyPlan ? `- 体态: ${getBodyPlanText(profile.bodyPlan)}` : '',
    getMetabolismPaceText(race) ? `- 代谢步调: ${getMetabolismPaceText(race)}` : '',
  ].filter(Boolean).join('\n');
}

/**
 * 百科物种页（给人看）：把同一套数值整理成标题、标签与四组「栏名／数值／一行白话」，
 * 不直接倒提示词。句子与提示词共用同一批白话函式。
 */
/** 百科体型栏的白话：数值已在栏位里，这里只讲大概多高、族内差多少、变化态多大 */
function describeBodySizeNote({ bodySize, bodySizeSd, altFormBodySize } = {}) {
  if (bodySize === null || bodySize === undefined || bodySize === BODY_SIZE_INDIVIDUAL) return getBodySizeText({ bodySize });
  const level = (value) => {
    const index = Math.max(0, Math.min(BODY_SIZE_LEVEL_NAMES.length - 1, Math.round(Number(value)) - 1));
    return `${BODY_SIZE_LEVEL_NAMES[index]}，${BODY_SIZE_HEIGHT_REFERENCES[index]}`;
  };
  const parts = [level(bodySize)];
  const sd = Number(bodySizeSd);
  if (Number.isFinite(sd) && sd > 0) parts.push(`族内差异约 ±${formatNumber(sd)} 级`);
  if (typeof altFormBodySize === 'number') parts.push(`变化态${level(altFormBodySize)}`);
  return `${parts.join('；')}。人类为 4 级。`;
}

export function buildRaceEncyclopediaView(race) {
  const profile = getRacePhysiologyProfile(race);
  if (!profile) return null;
  const embryoType = getEmbryoTypeByRace(race);
  const growthShape = getFetalGrowthShapeByRace(race);
  const inheritance = getRaceInheritanceMode(race);
  const times = (value) => `×${formatNumber(value)}`;
  const firstSentence = (text) => String(text || '').split('。')[0];
  const active = Math.round(28 * Number(profile.menstrualLengthRatio || 1));
  const dormancy = Math.round(Math.max(0, Number(profile.dormancyDays) || 0));
  const cycles = Math.max(1, Math.round(Number(profile.seasonCycles) || 1));
  const cycleNote = dormancy <= 0 ? '没有乏情期：月经结束就进入下一轮。'
    : cycles <= 1 ? `月经后乏情约 ${dormancy} 天，约 ${active + dormancy} 天才有一次受孕机会。`
      : `繁殖季连续约 ${cycles} 轮，之后乏情约 ${dormancy} 天，约 ${active * cycles + dormancy} 天一季。`;
  const gender = profile.genderRatio === null ? '雌雄同体' : profile.genderRatio === -1 ? '无性'
    : Number(profile.genderRatio) === 0 ? '全雌' : Number(profile.genderRatio) === 100 ? '全雄' : `雄 ${Math.round(Number(profile.genderRatio))}%`;
  const prolific = getProlificacyText(profile.orgasmOvulationAmount, profile.identicalProbability);
  const bulk = getFetalBulkRatioByRace(race);
  const explicitBulk = profile.fetalBulkRatio !== null && profile.fetalBulkRatio !== undefined && Number.isFinite(Number(profile.fetalBulkRatio));
  const inheritanceLabel = inheritance === 'paternal' ? '雄核' : inheritance === 'maternal' ? '雌核' : '一般';
  const inheritanceNote = inheritance === 'paternal' ? '只有一方带核型时，孩子随精方种族。'
    : inheritance === 'maternal' ? '只有一方带核型时，孩子随卵方种族。' : '双方都一般时混血。';
  const eggs = getCompanionEggsMeanByRace(race);
  const recoveryDays = computePostpartumRecoveryDays({ recoveryCoefficient: Number(profile.recoveryCoefficient) > 0 ? Number(profile.recoveryCoefficient) : 1 });
  const sizeValue = profile.bodySize === null || profile.bodySize === undefined ? '可变'
    : profile.bodySize === BODY_SIZE_INDIVIDUAL ? '依个体'
      : `${profile.bodySize} 级${typeof profile.altFormBodySize === 'number' ? ` → ${profile.altFormBodySize} 级` : ''}`;
  return {
    race,
    introduction: getRaceIntroductionLine(race),
    // 标签只放一眼要知道的：胚型、生长型，核型特殊时才标
    tags: [embryoType, FETAL_GROWTH_SHAPE_LABELS[growthShape], ...(inheritance === 'normal' ? [] : [inheritanceLabel])],
    growthShape,
    sections: [
      {
        title: '周期与受孕',
        rows: [
          { label: '经期', value: `约 ${active} 天`, note: cycleNote },
          { label: '受精难度', value: times(profile.impregnationDifficulty), note: getImpregnationDifficultyText(profile.impregnationDifficulty) },
          { label: '多产性', value: firstSentence(prolific), note: `高潮额外排卵 ${formatNumber(profile.orgasmOvulationAmount)} 颗，同卵分裂 ${formatNumber(profile.identicalProbability)}%。${prolific.split('。')[1] || ''}。`.replace('。。', '。') },
          { label: '性别比', value: gender, note: `${getGenderRatioText(profile.genderRatio)}${getThermalSexText(race)}` },
          { label: '遗传核型', value: inheritanceLabel, note: inheritanceNote },
          ...(Number(profile.spermStorageDays) > 0 ? [{ label: '储精', value: `约 ${formatNumber(profile.spermStorageDays)} 天减半`, note: `${formatSpermStorageShort(profile.spermStorageDays, { withHalfLife: false })}。` }] : []),
          ...(getRaceDiapauseMode(race) ? [{ label: '沉睡之种', value: DIAPAUSE_MODES[getRaceDiapauseMode(race)].label, note: DIAPAUSE_ENCYCLOPEDIA_NOTES[getRaceDiapauseMode(race)] }] : []),
        ],
      },
      {
        title: '妊娠',
        rows: [
          { label: '孕期', value: `约 ${Math.round(280 / (Number(profile.gestationSpeciesSpeed) > 0 ? Number(profile.gestationSpeciesSpeed) : 1))} 天`, note: `${(formatGestation(profile.gestationSpeciesSpeed).match(/（(.+)）/) || [])[1] || ''}；孕速 ${times(profile.gestationSpeciesSpeed)}，人类为 ×1。`.replace(/^；/, '') },
          { label: '生长型', value: FETAL_GROWTH_SHAPE_LABELS[growthShape], note: `${FETAL_GROWTH_SHAPE_HINTS[growthShape]}；足月一样大，只差过程。`, chart: 'growth' },
          { label: '胎儿份量', value: `${times(bulk)}${explicitBulk ? '' : '（自动）'}`, note: `${getFetalBulkText(bulk)}。` },
          { label: '伴生卵', value: eggs > 0 ? `约 ${formatNumber(eggs)} 颗` : '无', note: eggs > 0 ? '每名后代旁伴随的背景卵，不会发育成孩子。' : '一胎就是一个孩子。' },
          { label: '承载耐受', value: times(profile.breedTolerance), note: getBreedToleranceText(profile.breedTolerance) },
        ],
      },
      {
        title: '分娩与恢复',
        rows: [
          { label: '分娩难度', value: times(profile.birthDifficulty), note: getBirthDifficultyText(profile.birthDifficulty) },
          { label: '产后恢复', value: `约 ${recoveryDays} 天`, note: `恢复系数 ${times(profile.recoveryCoefficient)}；实际再依活力、经产次数与胎数调整。` },
        ],
      },
      {
        title: '体型',
        rows: [
          { label: '体型', value: sizeValue, note: describeBodySizeNote(profile) },
          ...(profile.bodyPlan ? [{ label: '体态', value: RACE_BODY_PLAN_LABELS[profile.bodyPlan] || profile.bodyPlan, note: `${BODY_PLAN_DESCRIPTIONS[profile.bodyPlan] || ''}。` }] : []),
        ],
      },
      {
        title: '代谢',
        rows: (() => {
          // 代谢步调（1.5.4）：代谢型一行，水栖、独居有才列
          const pace = getMergedMetabolismPace(race);
          const type = METABOLISM_TYPES[pace.type] || METABOLISM_TYPES.warm;
          const hours = ['food', 'thirst', 'urine', 'stool', 'sleep'].map((key) => `${PACE_LABELS[key]} ${formatNeedDuration(BASE_NEED_HOURS[key] / (pace[key] || 1))}`);
          return [
            { label: '代谢型', value: type.label, note: `${type.hint ? `${type.hint}。` : ''}从零到满约：${hours.join('、')}；体型大的再慢一些、小的再快一些。` },
            ...(pace.aquatic ? [{ label: '水栖', value: '是', note: '一直泡在水里，渴意慢三倍多。' }] : []),
            ...(pace.solitary ? [{ label: '独居', value: '是', note: '天性独来独往，伴意约 23 天才满（人类 7 天）。' }] : []),
          ];
        })(),
      },
    ],
    embryoType,
  };
}

export function buildSingleRacePhysiologyText(race) {
  return buildSingleRacePhysiologyBlock(race, { growthDetail: true });
}

function buildHybridAverageBlock(race, bloodline = null, tie = null) {
  const merged = getMergedRacePhysiologyProfile(race, bloodline, tie);
  if (!merged) return '';
  // 平手方向（1.6.4）：平常随母；母亲受孕时有万族相容的随父
  const tieSide = isPaternalTie(tie) ? '平手随父' : '平手随母';
  const pace = getMetabolismPaceText(race, bloodline, tie);
  return [
    '【混血加权参考】',
    '- 以下按血脉比例加权，孕期按天数加权；没有比例时才按基种族均分。',
    `- 血脉比例: ${sanitizePromptText(formatBloodline(race, bloodline))}`,
    merged.hasUnknownRace ? '- 注意：该混血包含未收录种族，以下平均数值不完整，仅供粗略参考。' : '',
    `- 平均经期长度: ${formatCycleWithDormancy(merged.menstrualLengthRatio, merged.dormancyDays, merged.seasonCycles)}`,
    `- 平均妊娠长度: ${formatGestation(merged.gestationSpeciesSpeed)}`,
    `- 平均产后恢复时间: ${formatRecoveryBaseline(merged.recoveryCoefficient)}`,
    Number(merged.spermStorageDays) > 0 ? `- 储精参考: ${formatSpermStorage(merged.spermStorageDays)}（取血脉占比最大那一族，不加权，${tieSide}）` : '',
    `- 平均分娩难度: ${getBirthDifficultyText(merged.birthDifficulty)}`,
    `- 平均承载耐受: ${getBreedToleranceText(merged.breedTolerance)}`,
    `- 平均受精难度: ${getImpregnationDifficultyText(merged.impregnationDifficulty)}`,
    `- 混血典型伴生卵数量: ${formatNumber(getCompanionEggsMeanByRace(race, bloodline, null, tie))}（先由血脉占比最高的成分决定胚型（平手取孕期较长者，再${tieSide}）；胎生／胎转卵生恒为 0，其余按血脉比例对整群规模做加权几何平均）`,
    `- 胎儿份量参考: ${getFetalBulkText(getFetalBulkRatioByRace(race, bloodline))}（按血脉比例加权，只影响孕肚大小）`,
    `- 胎儿生长型: ${FETAL_GROWTH_SHAPE_LABELS[getFetalGrowthShapeByRace(race, bloodline, null, null, tie)]}（取血脉占比最大那一族，${tieSide}）`,
    `- 平均多产性参考: ${getProlificacyText(merged.orgasmOvulationAmount, merged.identicalProbability)}；额外排卵倾向 ${formatNumber(merged.orgasmOvulationAmount)}（高潮时按当下活力占比排出，每周期黄体期前、黄体期各一次），同卵多胎概率 ${formatNumber(merged.identicalProbability)}%`,
    `- 平均性别比参考: ${getGenderRatioText(merged.genderRatio)}`,
    `- 平均体型参考: ${getBodySizeText(merged)}`,
    merged.bodyPlan ? `- 体态参考: ${getBodyPlanText(merged.bodyPlan)}` : '',
    pace ? `- 代谢步调参考: ${pace}` : '',
  ].filter(Boolean).join('\n');
}

/**
 * 人类的生理块只在名录勾选了人类时才送：奇幻设定需要拿它与其他物种比较，
 * 现代设定取消勾选后由模型的常识与世界基准负责。其他物种的生理块不受名录影响，照常送出。
 */
function shouldSendRaceBlock(race, selection) {
  return race !== '人类' || isRaceInCatalogSelection(selection, '人类');
}

function buildRacePhysiologyLoreBlock(race, includeAverage = true, selection = null, compact = false) {
  const value = String(race || '').trim();
  if (!value) return '';
  const components = getRaceComponents(value);
  if (components.length === 0) return '';
  if (components.length === 1) {
    if (!shouldSendRaceBlock(components[0], selection)) return '';
    const block = buildSingleRacePhysiologyBlock(components[0], { compact });
    return !block || compact ? block : '[种族生理补充设定]\n' + block;
  }
  return [
    '[种族生理补充设定]',
    `该角色为混血/复合种族：${components.map(sanitizePromptText).join(' x ')}`,
    '请同时理解各族生理参数，不要把混血直接脑补成单一物种。',
    ...components.filter((part) => shouldSendRaceBlock(part, selection)).map((part) => buildSingleRacePhysiologyBlock(part, { compact })).filter(Boolean),
    includeAverage ? buildHybridAverageBlock(value) : '',
  ].join('\n\n');
}

function buildDerivedFluxLoreBlock(derivedType) {
  const value = String(derivedType || '').trim();
  if (!value) return '';
  const fluxProfile = getDerivedTypeFluxProfile(value);
  const introductionLine = getDerivedTypeIntroductionLine(value);
  const fluxDefinition = String(fluxProfile?.fluxDefinition || '').trim();
  if (!fluxDefinition) return '';
  const exemptions = getDerivedTypeMetabolismExemptions(value);
  return [
    '[衍生需求补充设定]',
    `【${sanitizePromptText(value)}】`,
    ...(introductionLine ? [introductionLine] : []),
    `该衍生类型体质上豁免的普通需求：${exemptions.length > 0 ? exemptions.join(' / ') : '无'}；flux 自成一项，不顶替其他需求。未豁免的需求仍会作为 metabolism 保留。`,
    fluxDefinition,
  ].join('\n');
}

function buildSpermCalculationBlock(characterState) {
  const profile = characterState?.profile || {};
  const base = profile.base || {};
  const pregnant = profile.pregnant || {};
  const sperms = Array.isArray(base.sperms) ? base.sperms : [];
  const fetuses = Array.isArray(pregnant.fetuses) ? pregnant.fetuses : [];
  const stage = String(base.stage || '');
  const fertilizationDays = Number(base.fertilizationDays || 0);
  const hasPregnancyState = fetuses.length > 0 || fertilizationDays > 0 || ['胚前期', '孕早期', '孕中期', '孕晚期', '临产期', '逾期', '延产期', '产兆前驱', '第一产程', '第二产程', '第三产程', '假孕期'].includes(stage);
  if (hasPregnancyState) return '';

  const motherRace = String(base.race || '').trim();
  if (!motherRace) return '';
  const motherProfile = getMergedRacePhysiologyProfile(motherRace, base.bloodline) || {};
  const motherInheritanceMode = getRaceInheritanceMode(motherRace);
  const motherDifficulty = Number(motherProfile?.impregnationDifficulty);
  const motherEmbryoType = getEmbryoTypeByRace(motherRace);
  const heteroSperms = sperms.filter((sperm) => {
    const race = String(sperm?.race || '').trim();
    return race && !isSameRaceGroup(motherRace, race);
  });
  if (heteroSperms.length === 0) return '';

  const lines = [
    '[异种精液受精补充设定]',
    '以下为系统在非怀孕状态下处理异种精液时使用的简化判断逻辑，请据此理解该角色当前的受孕难度与后代性别倾向。',
    `- 母体种族: ${sanitizePromptText(motherRace)}`,
    `- 母体受精难度: ${formatNumber(motherDifficulty)} (${getImpregnationDifficultyText(motherDifficulty)})`,
    `- 母体胚胎类型: ${motherEmbryoType}`,
    `- 卵方遗传核型: ${getInheritanceModeText(motherRace)}`,
  ];

  heteroSperms.forEach((sperm, index) => {
    const fatherRace = String(sperm?.race || '').trim();
    const fatherProfile = getMergedRacePhysiologyProfile(fatherRace, sperm?.bloodline) || {};
    const fatherDifficulty = Number(fatherProfile?.impregnationDifficulty);
    const fatherEmbryoType = getEmbryoTypeByRace(fatherRace);
    const fatherInheritanceMode = getRaceInheritanceMode(fatherRace);
    const crossSpecies = Boolean(profile.immune?.crossSpecies);
    // 与 calculateFertilizationPreview 同一套：异族取双方难度的几何平均再乘跨种倍率，胚型不同再乘一次
    const embryoTypeMismatch = motherEmbryoType !== fatherEmbryoType;
    let effectiveDifficulty = Math.sqrt((Number.isFinite(motherDifficulty) ? motherDifficulty : 1.0) * (Number.isFinite(fatherDifficulty) ? fatherDifficulty : 1.0)) * CROSS_RACE_DIFFICULTY_MULTIPLIER;
    if (embryoTypeMismatch) effectiveDifficulty *= EMBRYO_TYPE_MISMATCH_MULTIPLIER;
    const ancestry = deriveFetusAncestry(base, sperm, { crossSpecies });
    const fetusRace = ancestry.race;
    const fetusProfile = getMergedRacePhysiologyProfile(fetusRace, ancestry.bloodline) || {};
    const fetusGenderRatio = fetusProfile?.genderRatio;
    lines.push(
      [
        `【异种精液 ${index + 1}】`,
        `- 精方: ${sanitizePromptText(String(sperm?.male || '未知'))} / ${sanitizePromptText(fatherRace)}`,
        `- 精方受精难度: ${formatNumber(fatherDifficulty)} (${getImpregnationDifficultyText(fatherDifficulty)})`,
        `- 精方胚胎类型: ${fatherEmbryoType}`,
        `- 精方遗传核型: ${getInheritanceModeText(fatherRace)}`,
        crossSpecies
          ? `- 系统受精难度计算: 卵方万族相容，跨种与胚胎类型不同都不加难度，只看母体 ${formatNumber(motherDifficulty)}`
          : `- 系统受精难度计算: √(母体 ${formatNumber(motherDifficulty)} × 精方 ${formatNumber(fatherDifficulty)}) × 跨种 ${formatNumber(CROSS_RACE_DIFFICULTY_MULTIPLIER)}${embryoTypeMismatch ? `，且因胚胎类型不同（${motherEmbryoType} vs ${fatherEmbryoType}）再 ×${formatNumber(EMBRYO_TYPE_MISMATCH_MULTIPLIER)}` : ''} = ${formatNumber(effectiveDifficulty)}（同族只看母体；精量越多难度越低）`,
        crossSpecies
          ? '- 核型判定: 卵方有万族相容，不论核型一律混血。'
          : `- 核型判定: 精方 ${fatherInheritanceMode} / 卵方 ${motherInheritanceMode}；双方皆一般或皆具核型时混血，只有一方具核型时雄核保留精方、雌核保留卵方。`,
        `- 核型判定后胎儿种族: ${sanitizePromptText(fetusRace)}`,
        `- 后代血脉: ${sanitizePromptText(formatBloodline(fetusRace, ancestry.bloodline, ancestry.bloodlineSource))}`,
        `- 系统性别比计算: 以后代种族 ${sanitizePromptText(fetusRace)} 的 genderRatio 为准，当前结果为 ${getGenderRatioDisplay(fetusGenderRatio)} (${getGenderRatioText(fetusGenderRatio)}${getThermalSexText(fetusRace, ancestry.bloodline)})`,
      ].join('\n'),
    );
  });

  return lines.join('\n\n');
}

function buildPregnancyShiftBlock(characterState, compactOwner = '', visibleShift = null) {
  const profile = characterState?.profile || {};
  const base = profile.base || {};
  const pregnant = profile.pregnant || {};
  const experience = profile.experience || {};
  const fetuses = Array.isArray(pregnant.fetuses) ? pregnant.fetuses : [];
  if (fetuses.length === 0) return '';

  const motherRace = String(base.race || '').trim();
  const motherProfile = getMergedRacePhysiologyProfile(motherRace, base.bloodline);
  if (!motherRace || !motherProfile) return '';

  const baseGestationSpeciesSpeed = Math.max(GESTATION_SPEED_MIN, Math.min(GESTATION_SPEED_MAX, Number(motherProfile.gestationSpeciesSpeed) || 1.0));
  const baseBirthDifficulty = Math.max(0.1, Math.min(100, Number(motherProfile.birthDifficulty) || 1.0));
  const baseBreedTolerance = Math.max(0.1, Math.min(100, Number(motherProfile.breedTolerance) || 1.0));

  // 正式主线在省略种族前已计算；直接预览追踪资料时只用可见血统还原种族，不能拿父族代替。
  const {
    gestationSpeciesSpeed: shiftedGestationSpeciesSpeed,
    birthDifficulty: shiftedBirthDifficulty,
    breedTolerance: shiftedBreedTolerance,
  } = visibleShift ?? calculatePregnancyPhysiology(base, fetuses.map(fetus => {
    if (fetus?.race || !fetus?.bloodline) return fetus;
    return { ...fetus, race: Object.keys(fetus.bloodline).join('x') };
  }), motherProfile);
  // 产后恢复按分娩当下计算（与 tools.js 同）：母体恢复系数 × 活力 × 经产 × 这次胎数
  const recoveryInput = {
    recoveryCoefficient: getRecoveryCoefficientByRace(motherRace, base.bloodline),
    vitalityLevel: visibleShift?.vitalityLevel ?? base.vitalityLevel,
    priorBirths: (Number(experience.naturalBirthExperience) || 0) + (Number(experience.surgicalBirthExperience) || 0),
  };
  const baseRecoveryDays = computePostpartumRecoveryDays({ ...recoveryInput, fetusCount: 1 });
  const shiftedRecoveryDays = computePostpartumRecoveryDays({
    ...recoveryInput,
    fetusCount: fetuses.length + (Number(visibleShift?.deliveredCount ?? pregnant.deliveredCount) || 0),
  });

  const gestationBaseDays = 280 / baseGestationSpeciesSpeed;
  const gestationShiftedDays = 280 / shiftedGestationSpeciesSpeed;
  const hasGestationShift = Math.abs(gestationShiftedDays - gestationBaseDays) >= 0.0001;
  const hasBirthShift = Math.abs(shiftedBirthDifficulty - baseBirthDifficulty) >= 0.0001;
  const hasRecoveryShift = Math.abs(shiftedRecoveryDays - baseRecoveryDays) >= 1;
  const hasToleranceShift = Math.abs(shiftedBreedTolerance - baseBreedTolerance) >= 0.0001;
  if (!hasGestationShift && !hasBirthShift && !hasToleranceShift && !hasRecoveryShift) return '';
  if (compactOwner) return `【${sanitizePromptText(compactOwner)}本次妊娠】孕期约${formatNumber(gestationShiftedDays)}天，分娩难度${formatNumber(shiftedBirthDifficulty)}，承载耐受${formatNumber(shiftedBreedTolerance)}，预计恢复${formatNumber(shiftedRecoveryDays)}天。`;

  return [
    '[妊娠生理偏移补充设定]',
    '以下为系统在怀孕后依据可见胎儿的种族和胎数估算的生理变化，孕期按发育最慢的一胎计算。',
    `- 母体种族: ${sanitizePromptText(motherRace)}`,
    `- 妊娠长度偏移: ${describeShift(gestationShiftedDays, gestationBaseDays, (value) => formatGestation(280 / value))}`,
    `- 分娩难度偏移: ${describeShift(shiftedBirthDifficulty, baseBirthDifficulty, (value) => `${formatNumber(value)}（${getBirthDifficultyText(value)}）`)}`,
    `- 承载耐受偏移: ${describeShift(shiftedBreedTolerance, baseBreedTolerance, (value) => `${formatNumber(value)}（${getBreedToleranceText(value)}）`)}`,
    `- 预计产后恢复时间: ${describeShift(shiftedRecoveryDays, baseRecoveryDays, (value) => formatRecoveryDays(value))}`,
  ].join('\n');
}

function collectRelevantRaces(payload = {}, options = {}) {
  const includeExistingState = options.includeExistingState !== false;
  const includeCurrentCharacter = options.includeCurrentCharacter !== false;
  const found = [];
  const pushRace = (race) => {
    const value = String(race || '').trim();
    if (value && !found.includes(value)) found.push(value);
  };
  pushRace(payload?.declared_race);
  if (includeCurrentCharacter) {
    pushRace(payload?.current_character?.race);
    pushRace(payload?.current_character?.data?.race);
  }
  if (includeExistingState && payload?.existing_state && typeof payload.existing_state === 'object') {
    for (const item of Object.values(payload.existing_state)) {
      const profile = item?.profile || {};
      const base = profile.base || {};
      const pregnant = profile.pregnant || {};
      pushRace(base.race);
      for (const sperm of (Array.isArray(base.sperms) ? base.sperms : [])) pushRace(sperm?.race);
      for (const fetus of (Array.isArray(pregnant.fetuses) ? pregnant.fetuses : [])) {
        pushRace(fetus?.race);
        pushRace(fetus?.fatherRace);
      }
      for (const child of (Array.isArray(profile.children) ? profile.children : [])) pushRace(child?.race);
    }
  }
  return found;
}

/**
 * 需求免疫的角色，本人的衍生需求（flux）说明一律不发。
 * 原始状态与 tracker 投影都保留 immune.metabolism（投影只留这一项）。
 * 只管角色本人——精源、胎儿父系、子女的衍生类型描述的是别人，照发。
 */
export function isOwnMetabolismHidden(profile) {
  return profile?.immune?.metabolism === true;
}

function collectRelevantDerivedTypes(payload = {}, options = {}) {
  const includeExistingState = options.includeExistingState !== false;
  const includeCurrentCharacter = options.includeCurrentCharacter !== false;
  const found = [];
  const pushDerivedType = (derivedType) => {
    const value = String(derivedType || '').trim();
    if (value && !found.includes(value)) found.push(value);
  };
  if (includeCurrentCharacter) {
    pushDerivedType(payload?.current_character?.derivedType);
    pushDerivedType(payload?.current_character?.data?.derivedType);
  }
  if (includeExistingState && payload?.existing_state && typeof payload.existing_state === 'object') {
    for (const item of Object.values(payload.existing_state)) {
      const profile = item?.profile || {};
      const base = profile.base || {};
      const pregnant = profile.pregnant || {};
      if (!isOwnMetabolismHidden(profile)) pushDerivedType(base.derivedType);
      for (const sperm of (Array.isArray(base.sperms) ? base.sperms : [])) pushDerivedType(sperm?.derivedType);
      for (const fetus of (Array.isArray(pregnant.fetuses) ? pregnant.fetuses : [])) pushDerivedType(fetus?.fatherDerivedType);
      for (const child of (Array.isArray(profile.children) ? profile.children : [])) pushDerivedType(child?.derivedType);
    }
  }
  return found;
}

export function buildRacePhysiologyPrompt(payload = {}, { includeAllRelevant = true, compact = false, compactShifts = compact } = {}) {
  const races = collectRelevantRaces(payload, { includeExistingState: true, includeCurrentCharacter: false });
  const derivedTypes = collectRelevantDerivedTypes(payload, { includeExistingState: true, includeCurrentCharacter: false });
  // 同一种族与比例只出一块，列出用到它的角色：三胞胎或同一父源的多份精液不重复送整段参考
  const weighted = new Map();
  for (const [owner, character] of Object.entries(payload.existing_state || {})) {
    const profile = character?.profile || {};
    const records = [profile.base, ...(Array.isArray(profile.base?.sperms) ? profile.base.sperms : []),
      ...(Array.isArray(profile.pregnant?.fetuses) ? profile.pregnant.fetuses : [])];
    for (const record of records) {
      if (!record?.bloodline || getRaceComponents(record.race).length <= 1) continue;
      const label = formatBloodline(record.race, record.bloodline, record.bloodlineSource);
      const key = `${record.race}|${label}|${isPaternalTie(record) ? 'paternal' : ''}`;
      if (!weighted.has(key)) weighted.set(key, { record, label, owners: new Set() });
      weighted.get(key).owners.add(owner);
    }
  }
  const weightedRaces = new Set([...weighted.values()].map(({ record }) => record.race));
  const blocks = (includeAllRelevant ? races : races.slice(0, 1)).map((race) => buildRacePhysiologyLoreBlock(race, !weightedRaces.has(race), payload?.race_catalog_selection || null, compact)).filter(Boolean);
  const weightedBlocks = [...weighted.values()].map(({ record, owners }) => [
    `【${[...owners].map(sanitizePromptText).join('、')} / ${sanitizePromptText(record.race)}】`,
    buildHybridAverageBlock(record.race, record.bloodline, record),
  ].join('\n'));
  const derivedBlocks = (includeAllRelevant ? derivedTypes : derivedTypes.slice(0, 1)).map((derivedType) => buildDerivedFluxLoreBlock(derivedType)).filter(Boolean);
  const spermBlocks = payload?.existing_state && typeof payload.existing_state === 'object'
    ? Object.values(payload.existing_state).map((item) => buildSpermCalculationBlock(item)).filter(Boolean)
    : [];
  const pregnancyBlocks = payload?.existing_state && typeof payload.existing_state === 'object'
    ? Object.entries(payload.existing_state).map(([owner, item]) => buildPregnancyShiftBlock(item, compactShifts ? owner : '', payload.visible_pregnancy_physiology?.[owner])).filter(Boolean)
    : [];
  if (blocks.length === 0 && derivedBlocks.length === 0 && spermBlocks.length === 0 && pregnancyBlocks.length === 0) return '';
  const growthDefinition = blocks.length + weightedBlocks.length > 0
    ? buildFetalGrowthDefinitionPrompt([...(includeAllRelevant ? races : races.slice(0, 1)).map((race) => ({ race })), ...[...weighted.values()].map(({ record }) => ({ race: record.race, bloodline: record.bloodline }))])
    : '';
  return [
    '<bs_race>',
    '以下文本是项目内定义的种族生理设定，请视为高优先级规则。',
    compact ? '' : '这些设定用于帮助你理解角色的经期长度、妊娠长度、恢复时间、分娩难度、受精难度、多产性与性别比。',
    compact ? '以本次妊娠为准。难度、耐受和胎量以人类为1。伴生卵不发育，不计入胎数。' : COMPANION_EGGS_DEFINITION_PROMPT,
    growthDefinition,
    ...blocks,
    ...weightedBlocks,
    ...derivedBlocks,
    ...spermBlocks,
    ...pregnancyBlocks,
    '</bs_race>',
  ].join('\n\n');
}

export function buildRegistryRacePhysiologyPrompt(payload = {}, { selection = null } = {}) {
  const races = collectRelevantRaces(payload, { includeExistingState: false, includeCurrentCharacter: false });
  const derivedTypes = collectRelevantDerivedTypes(payload, { includeExistingState: false, includeCurrentCharacter: false });
  const blocks = races.map((race) => buildRacePhysiologyLoreBlock(race, true, selection)).filter(Boolean);
  const derivedBlocks = derivedTypes.map((derivedType) => buildDerivedFluxLoreBlock(derivedType)).filter(Boolean);
  if (blocks.length === 0 && derivedBlocks.length === 0) return '';
  return [
    '<bs_race>',
    '以下文本是本次注册目标角色专用的种族生理设定，请视为高优先级规则。',
    '注册时只参考当前目标角色相关种族，不要混入其他已注册角色的种族设定。',
    COMPANION_EGGS_DEFINITION_PROMPT,
    blocks.length > 0 ? buildFetalGrowthDefinitionPrompt(races.map((race) => ({ race }))) : '',
    ...blocks,
    ...derivedBlocks,
    '</bs_race>',
  ].join('\n\n');
}

// 注册和百科共用各型说明。运行时只按本轮可见胎儿选取，不从亲属或种族反推。
const EMBRYO_TYPE_REFERENCE = {
  胎生: '胎生\n-胎盘供养，羊膜保护。共用胎盘可分配不均，不等于共用羊膜囊。前壁可能使胎动较闷，低置不等于完全前置。敲击或压迫可影响供养，按实际胎位、膜况与产程描写。',
  卵生: '卵生\n-逐步积累卵黄并结壳。敲壳不等于破壳。外壳与内膜分开判定，失壳或成熟不足时直接出生，内膜完整可带膜。同壳多胎整枚娩出，按总重过产道。合格整蛋产下后在体外各自计时孵化，天数看种族，与母体恢复无关。',
  卵胎生: '卵胎生\n-先耗卵黄，宫内破壳后靠子宫乳。敲壁可索乳或刺激宫缩，不保证催产。断供时可吃可及的伴生卵。未破壳早产可带膜出生，同壳按整枚通过产道，无须体外孵化。不得自行判定同胞相残，快进与幕外禁止发生。',
  胎转卵生: '胎转卵生\n-蓄养型胎盘可增强供养。生胎或转卵依实际结算，转卵时机随生长需求和储备变化。离壁转卵后继承储备，以卵黄供养并结壳，按卵生方式娩出。锁定生胎后维持胎盘供养，临产不能自行改判。',
  不定型: '不定型\n-共生核可漂移、扎根或寄附取养，跨排仍是同一颗核。合流与分裂改变供养关系，不改变胎数。溃散时供养受阻，健康可能下降，仍可重新凝聚。敲击可引起共鸣或反哺，结果以结算为准。',
};

const EMBRYO_TYPE_ORDER = ['胎生', '卵生', '卵胎生', '胎转卵生', '不定型'];

function pushEmbryoType(target, type) {
  const value = String(type || '').trim();
  if (!value || target.includes(value)) return;
  target.push(value);
}

function addEmbryoTypeFromRace(target, race) {
  const value = String(race || '').trim();
  if (!value) return;
  pushEmbryoType(target, getEmbryoTypeByRace(value));
}

function collectEmbryoTypesFromCharacterState(target, characterState) {
  const profile = characterState?.profile || {};
  const base = profile.base || {};
  const pregnant = profile.pregnant || {};
  const children = Array.isArray(profile.children) ? profile.children : [];
  addEmbryoTypeFromRace(target, base.race);
  for (const sperm of (Array.isArray(base.sperms) ? base.sperms : [])) addEmbryoTypeFromRace(target, sperm?.race);
  for (const fetus of (Array.isArray(pregnant.fetuses) ? pregnant.fetuses : [])) {
    addEmbryoTypeFromRace(target, fetus?.race);
    addEmbryoTypeFromRace(target, fetus?.fatherRace);
    const embryoType = String(fetus?.embryoType || '').trim();
    if (embryoType) pushEmbryoType(target, embryoType);
  }
  for (const child of children) addEmbryoTypeFromRace(target, child?.race);
}

export function getRelevantEmbryoTypes(payload = {}) {
  const found = [];
  addEmbryoTypeFromRace(found, payload?.declared_race);
  if (payload?.existing_state && typeof payload.existing_state === 'object') {
    for (const characterState of Object.values(payload.existing_state)) collectEmbryoTypesFromCharacterState(found, characterState);
  }
  return found.filter((type) => EMBRYO_TYPE_ORDER.includes(type));
}

export function buildEmbryoTypeLorePrompt(payload = {}, { includeAllIfEmpty = false } = {}) {
  const relevantTypes = getRelevantEmbryoTypes(payload);
  if (relevantTypes.includes('胎转卵生')) pushEmbryoType(relevantTypes, '卵生');
  const finalTypes = relevantTypes.length > 0 ? relevantTypes : (includeAllIfEmpty ? EMBRYO_TYPE_ORDER : []);
  if (finalTypes.length === 0) return '';

  return [
    '[胚胎类型补充设定]',
    '逐胎按当前胚型和已结算状态描写，母体或父源种族不能替代胎儿胚型。',
    ...finalTypes.map((type) => EMBRYO_TYPE_REFERENCE[type]).filter(Boolean),
  ].join('\n');
}

// 主线传入已经过 projectNarrativeState 的资料，追踪传入追踪视图。
// 只从可见状态和当轮通知选规则，不拼接事件原文、历史记忆或内部判定。
function buildPregnancyGuidance(state, { tracking = false, cues = [], realistic = false } = {}) {
  if (realistic) return '';
  const types = new Set();
  const situations = new Set();
  // 同场角色可能同名前缀。先认领事件，再检查该角色可见的胚型。
  const owners = Object.keys(state || {}).sort((a, b) => b.length - a.length);
  const events = new Map(owners.map(owner => [owner, []]));
  if (!tracking && Array.isArray(cues)) {
    for (const line of cues) {
      if (typeof line !== 'string' || !line.startsWith('刚刚发生：')) continue;
      const text = line.slice('刚刚发生：'.length).trim();
      const owner = owners.find(name => text.startsWith(name));
      if (owner) events.get(owner).push(text.slice(owner.length));
      else if (owners.length === 1) events.get(owners[0]).push(text);
    }
  }
  let active = false;
  let multiples = false;
  for (const [owner, item] of Object.entries(state || {})) {
    const { base, pregnant, notify } = item?.profile || {};
    const stage = base?.stage;
    if (!pregnant || MENSTRUAL_STAGES.includes(stage) || stage === '假孕期' || stage === '产后恢复') continue;
    const rows = Array.isArray(pregnant.fetuses) ? pregnant.fetuses.filter(f => f && !f.pendingImplantation) : [];
    const labor = stage === '产兆前驱' || LABOR_STAGES.includes(stage);
    if (!rows.length && !labor && !PREGNANCY_STAGES.includes(stage)) continue;
    active = true;
    const local = new Set(rows.map(f => f.embryoType));
    for (const type of local) types.add(type);
    const notices = tracking ? [notify?.firstly, notify?.secondly].filter(Boolean) : events.get(owner);
    const notice = notices.join(' ');
    const eventFor = (pattern, ...allowed) => notices.some(text => {
      const index = /腹中第(\d+)胎/.exec(text)?.[1];
      return (!index || allowed.includes(rows[Number(index) - 1]?.embryoType)) && pattern.test(text);
    });
    const organs = rows.map(f => f.placenta).join(' ');
    const signals = [organs, pregnant.movementCue, notice].join(' ');
    const milk = rows.filter(f => f.embryoType === '卵胎生').map(f => [f.placenta, f.supply].join(' ')).join(' ');
    const shell = rows.filter(f => ['卵生', '胎转卵生'].includes(f.embryoType)).map(f => [f.placenta, f.supply].join(' ')).join(' ');
    if (rows.length > 1) {
      multiples = true;
      if (rows.length > 5 || labor || /跨排|换排|抢入盆|同羊膜囊|同壳/.test(signals)) situations.add('space');
      if (!labor && /抢食|让食|抢乳|让乳|抢卵|求卵|分得少|供养被|被第\d+胎压住/.test(signals)) situations.add('sharing');
    }
    if (local.has('卵胎生') && (/卵黄已耗尽|卵膜里等|子宫乳/.test(milk) || eventFor(/索乳|顶着宫壁|子宫乳|抢乳|让乳/, '卵胎生'))) situations.add('milk');
    const shellDamage = /失壳|壳裂|裂壳|蛋壳微裂|蛋壳龟裂|外壳已破|同壳/;
    if ((local.has('卵生') || local.has('胎转卵生')) && (
      shellDamage.test(shell) || /已转卵|结晶蛋/.test(shell)
      || eventFor(shellDamage, '卵生', '胎转卵生')
      || eventFor(/(?<!未)破壳(?!而出)|敲壳|壳里一下下敲/, '卵生', '胎转卵生'))) situations.add('shell');
    if (local.has('不定型') && (
      rows.some(f => f.embryoType === '不定型' && /寄附|合流|溃散|重新凝聚/.test(f.placenta))
      || eventFor(/共生核|两处共鸣(?:合为|渐渐合在)|一处共鸣分成|共鸣分成了两处|那团共鸣挪开/, '不定型')
    )) situations.add('core');
    if (labor || rows.some(f => f.presenting) || /不能顺产/.test(organs)) situations.add('delivery');
  }
  if (!active) return '';
  const details = Object.entries(PREGNANCY_SITUATIONS).filter(([key]) => situations.has(key)).map(([, text]) => text);
  return [
    '[妊娠共通规则]',
    '逐胎按当前胚型与结算状态描写，不能从父母种族推定。供养共用母体总预算，个体所得随器官、位置和生长需求变化。健康、转型、破膜及出生由系统判定。',
    multiples && '手足可因过往互动亲近或竞争，争宠由剧情发挥。共用预算不等于能互抢，伴生卵不占胎位、不计子女。',
    tracking ? '只根据本轮证据调用可用工具，按返回结果记录，不重复结算。' : '只写角色能察觉的表现。规则仅说明可能性，不代表事件已发生，也不赋予角色先验知识。',
    ...EMBRYO_TYPE_ORDER.filter(type => types.has(type)).map(type => EMBRYO_TYPE_REFERENCE[type]),
    details.length && '[相关情境规则]',
    ...details,
  ].filter(Boolean).join('\n');
}

const PREGNANCY_SITUATIONS = {
  space: '每排七格、最多五胎，相邻排可交换，同囊或同壳须保持连通。全宫只有一个中央骨盆入口，后排也可争入，前排不享有优先权。',
  sharing: '让食或抢食须实际相邻且资源可用。跨胚型可争共享份额或可及的伴生卵，不能隔壳取食。压迫独立器官不直接转移养分。',
  milk: '卵黄耗尽仍可能在膜内等待。破壳后先看乳量，再看可食的伴生卵。产兆前驱及产程只可吃自己的伴生卵。',
  shell: '同壳只算一个分娩单位。敲壳可能损伤外壳，不能补充卵黄。外壳破裂不等于内膜破裂或妊娠失败。直接出生者不再进入待孵队列。',
  core: '寄附不重复抽取养分。共鸣可能只是求援，也可能由胎儿反哺受损的核。重新凝聚并不保证吃饱，魔法或诅咒的表现依剧情决定。',
  delivery: '按当前先露与产程推进。完全前置或共生核堵口时不能顺产，破膜不能绕过阻塞。产兆前驱及产程停止抢食和主动敲击。',
};

export function getEmbryoTypeReferenceText(embryoType) {
  return EMBRYO_TYPE_REFERENCE[String(embryoType || '').trim()] || '';
}

// ═══ 三、注册 ══════════════════════════════════════════

/**
 * 注册是一次写完整份档案：描述范本要求写「胎动的状态」，模型在孕 12 周也照写胎动。
 * 追踪期的系统胎动在孕早期本来就不发生，这里补上同样的界线。孕周一律按人类产科孕周换算。
 */
export const QUICKENING_RULE = '胎动感知（硬性）：看胎量（肚子里的胎儿长到多大）而不是孕龄。状态里有 pregnant.fetalMovementFelt 时以它为准：true 才感觉得到。没有这一栏时按人类产科孕周换算：人类型的胎儿母体通常要到孕 18–20 周（经产妇约 16–18 周，多胎大致相同）才感觉得到胎动；物种胎儿生长型为早熟型的更早、晚成型或胎儿份量小的更晚。在此之前胎儿虽会动，母体察觉不到，只有产检、超声或世界观里的诊察手段（魔法、占卜等）看得到；描述、心情与认知都不得写母体感到胎动、踢动或腹中有东西在动。过了这个时间点，感觉得到不等于认得出：角色还不知道自己怀孕（cognitionRecords 没有知孕纪录）或拒绝承认时，只会以为是胀气、肠胃蠕动、抽筋之类。描述可以写客观的胎儿活动，但写到母体的感受，以及心情与认知，都照她的理解写，不得写成她认出那是胎动。';

/**
 * 孩子长大后注册（卵方或精方）：年龄照故事里实际经过的时间，出生纪录与孕期 log 当成长背景，
 * 天赋对应的部位身体没有时是隐性的。
 */
export const CHILD_SOURCE_BACKGROUND_RULE = '孩子来源的背景（硬性）：'
  + 'source_child.age 是故事里实际经过的年数，年龄以它为准，除非角色卡明确写了别的；描述照这个年纪写，不要写成刚出生。'
  + 'source_child.birth（出生纪录：第几胎、孕周与早产／过期、生产方式、难产、产伤、出生健康）与 source_child.prenatalLog（在母腹中的经历）是成长背景：'
  + '可以影响幼年的体质与性格（例如早产或难产生下的孩子小时候较弱、被诅咒过的胎儿留下痕迹），产伤依这一族的身体与经过的年数判断已经痊愈还是留下痕迹；'
  + '不要把它们写成现在的病，也不要凭空加上纪录里没有的出生经历。'
  + 'source_child.fetalMemories 是这个孩子自己在母腹里留下的模糊印象（和手足的推挤、依偎，挨饿、被挤，认得的人）：可以化成本能的亲疏、习惯与小怪癖，不是清楚的回忆，也不必逐条写进设定。'
  + 'source_child.pregnancyDiary 是母亲怀这个孩子时写的日记（节选），看得出她当时的心情与期待，可以影响孩子和母亲的关系与家里怎么说起他（她）的出生；不是孩子本人的记忆。'
  + 'source_child.birthWeightRatio（出生胎重相对标准的倍数）、fatherRace／fatherBloodline／fatherDerivedType（父方血统）、chimera（嵌合来源）、nestedInSibling（孕中孕时曾被包在哪个手足体内）、paternalTie 是出生背景，照设定合理取用。'
  + '天赋对应的部位本人身体没有时（儿子带着子宫开发、女儿带着阴茎开发），那项天赋是隐性的：本人无从表现，只会遗传给下一代。'
  + '技能是长大后练成的，照本人的身体给（精方没有子宫、卵方不是扶她就没有阴茎），没有依据就不给。'
  + 'source_child.parents 是这个孩子的父母（母亲、父亲），不管他们现在在不在场都要参考：外貌、体型、种族特征可以像父母；'
  + '家庭背景、与父母的关系照角色卡与剧情，卡上没写时可以从父母的设定合理推想，但不要替父母编新的经历。';

/** 注册与精方抽取共用的体格说明（1.8.3）：逐栏独立，活力不决定肌肉 */
const BODY_FRAME_LINES = Object.freeze([
  '- physique: 体格外形，male 男体格或 female 女体格。照外观判断，与身份、有没有子宫或阴茎无关：男性孕夫是 male，女性外形的精方是 female。',
  '- frame: 骨架 0–100，0 纤巧、25 纤细、50 标准、75 宽厚、100 魁梧。看肩、胸廓与骨盆的宽窄，不看胖瘦、肌肉或身高。',
  '- muscle: 肌肉量 0–100：20 以下极低、20–39 偏低、40–59 标准、60–79 发达、80–94 高度发达、95 以上极度发达。照外观与锻炼写，不从活力、体能等级或体重推。',
]);
const BODY_JUDGE_LINE = '- 体格各栏逐项判断：角色本人的外观描述优先，种族的一般印象只作线索；看不出来的那一栏省略，系统补预设。0 是有效值。';

const describeMoodAxis = (path, key, { label, question, low, high }) => `- ${path}.${key} ${label}：${question} 0 ${low} → 100 ${high}`;
const MOOD_FILL_LINE = '- 每轴 0–100 整数，照角色卡与剧情里本人的表现判断；看不出来填 null（未知不等于 0）。各轴互不推算，希望受孕不等于接受这次怀孕，生过孩子不等于想再生，也不要从性欲或种族推。';

/** 注册的繁育心情段；开关关着时整段不送 */
function buildRegistryMoodLines(kind) {
  return [
    '【3. 繁育心情】',
    MOOD_FILL_LINE,
    '- psychology.constant 是长期倾向，不是当下情绪：',
    ...getConstantAxisKeys(kind).map((key) => describeMoodAxis('psychology.constant', key, MOOD_CONSTANT_AXES[key])),
    ...(kind === 'dual' ? [] : ['- 这名角色同时有阴茎（base.hasPenis）时，另填 psychology.constant.impregnationDesire 授孕意愿：有多希望使他人受孕？0 极力避免 → 100 极度渴望。']),
    '- psychology.pregnancy 只在开场就怀孕、而且本人知道或怀疑时填，不能把实际胎数、父方当成本人知道的事：',
    ...Object.entries(MOOD_PREGNANCY_AXES).map(([key, axis]) => describeMoodAxis('psychology.pregnancy', key, axis)),
  ];
}

/**
 * 精方抽取：依角色卡、世界书与对话整理一位精方的档案，结果只填进注册页的精方表单，
 * 使用者确认后才建档。种族与卵方注册一样以注册页种族栏为准，不让模型改。
 */
export function buildSireExtractionSystemPrompt(settings, options = {}) {
  const guide = stripDescriptionGuideStars(
    options.guide ?? settings?.registryDescriptionGuides?.sireDescription ?? DEFAULT_REGISTRY_DESCRIPTION_GUIDES.sireDescription,
  ).trim();
  const declaredRace = String(options.declaredRace || '').trim() || '人类';
  const instruction = String(options.userInstruction || '').trim();
  return [
    '你是 AIRP 精方（精液提供者）档案整理器。依角色卡、世界书与最近对话，为 target_character 整理一份精方档案。',
    '只写资料与对话里看得出来的；没提到的数值栏位填 null，不要编造。target_character 可能是角色卡本身，也可能只是卡里或对话里的人物。',
    `- 种族已由使用者指定为 ${sanitizePromptText(declaredRace)}，只用来判断体型与人外特征，不要输出种族。`,
    '- age: 实际年龄（岁）。没有明确岁数填 null，不按外貌推算。成年与否依角色设定。',
    '- birthday: 设了对话历法、角色卡或世界书写明生日时给 { "month": 月份序号（从 1 起）, "day": 日 }；没写就不要给。',
    '- bodySize: 常态（人态）的个体体型，1–7 级，人类为 4，可带一位小数。依写明的身高或身材换算：约 120 cm＝2.5、150 cm＝3.5、170 cm＝4、190 cm＝4.5、220 cm＝5、250 cm＝5.5、4 m＝6、6 m 以上＝7，锚点之间按比例内插。能变形的种族只填常态。卡上没写身材填 null，系统用种族平均。',
    ...BODY_FRAME_LINES,
    '- build: 体重比例 0–100，50 匀称、20 纤瘦、80 肥硕，只管身上的量。bust: 胸部 0–100，0 平坦，每 10 一个罩杯（40＝C）。hip: 臀部 0–100，50 适中。',
    BODY_JUDGE_LINE,
    `- vitalityLevel: 长期的基础体能 1–7。${VITALITY_LEVEL_LABELS.map((label, index) => `${index + 1} 级 ${label}`).join('；')}。看不出来填 null。`,
    `- psyStressLevel: 长期的情绪反应强度 1–7。${PSY_STRESS_LEVEL_LABELS.map((label, index) => `${index + 1} 级 ${label}`).join('；')}。看不出来填 null。`,
    ...(options.moodEnabled ? ['- mood: 此人长期的繁育心情。' + MOOD_FILL_LINE.slice(2), ...getConstantAxisKeys('sire').map((key) => describeMoodAxis('mood', key, MOOD_CONSTANT_AXES[key]))] : []),
    '- isHere: 最近对话里此人是否在场；看不出来填 true。',
    '- bodyFamiliarity（选填）: 已注册的卵方里，谁的身体和此人已经很熟，[{"female":"名字","level":"初识|熟悉|默契|刻骨"}]；名字只能用 payload.registered_females 里的。只在设定写明有长期的性关系时给：交往后有过几次给熟悉、多年夫妻或长期情人给默契、身体完全被对方调教熟透给刻骨；只是认识、没有过性关系的不给（例如青梅竹马）。看的是现在还有的性生活，不看名分：公关夫妇、形式婚姻、协议婚姻没有真的同床的不给，夫妻但已经很久没做（分居、冷战多年、无性婚姻）的也不给。这是身体的记忆，不是感情。',
    ...(options.withTalents ? ['- talents: 此人的天赋（资质），阵列 [{"skill":"技能名","level":整数}]，level 为 -5～5，正为擅长、负为苦手；技能名只能用 payload.skill_catalog 里的。天赋是与生俱来的资质，会有一部分遗传给孩子；只写设定里明确的长处或短处，没有就给空阵列。',
      '- skills: 此人后天练成的技能，阵列 [{"skill":"技能名","level":1～10}]；只能用 payload.skill_catalog 里 body 为 any 或 sword 的（精方没有子宫，body 为 womb 的不能有）。只写设定里明确练过、熟练的，没有就给空阵列；之后照剧情成长。'] : []),
    '- virginity: 此人插入别人的初次给了谁：写初次对象的名字；有过经验但不知道是谁写「不明」；设定写明或明显没有过性经验才写「童贞」；看不出来填 null（null 是没提到，不会当成童贞）。',
    '- latestSexPartner: 最近一次性对象的名字，看不出来填 null。emotionalMates: 正在交往的对象名单；marriageMates: 配偶名单；没有就给空阵列，单方面的暗恋不算。',
    '- payload.father_snapshot 若有，是这人当年在子女或胎儿记录里留下的父方资料（种族、血脉、体型），可作体型参考，以角色卡与设定为准。',
    '- payload.source_child 若有，这个精方是由已有角色的孩子长大后注册的：种族、血脉、衍生与天赋由系统照孩子继承，不必再判断 talents（给空阵列即可）。' + CHILD_SOURCE_BACKGROUND_RULE,
    '- swordOffset: 剑（阳物）的个人偏移，−2～+2，步长 0.5，一般为 0。剑的大小 ＝ 体型 ＋ 偏移，体型已由 bodySize 决定，这里只写比同体型的人大或小多少：设定写明阳物特别粗大（小个子巨根）约 +1～+2，偏小约 −0.5～−1。设定没有着墨填 null。要与描述里性器的写法一致。',
    '- spermQuality: 精子品质倍率 0.25–4，一般人为 1。依设定里对精力、精液浓度、繁殖力的描写推估：精力衰退、不易使人受孕约 0.25–0.5；一般 1；精力旺盛、精液浓稠约 2；精力极旺、传说级的繁殖力或种马设定约 3–4。只看体能与繁殖力，不看阳物大小（那是 swordOffset）、身分、性格或受欢迎程度；设定没有着墨填 null。',
    '- semenVolume: 每次射精量的个人倍率，只能是 0.5（少）、1（一般）、2（多）、4（很多）、8（夸张，例如设定写明射精量惊人、灌满、溢出）。体型大的本来就射得多，这里只写比同体型的人多或少；设定没有着墨填 null。',
    '- sword: 剑的外形与锁住，物件，只写设定里明确写到的项，没写的省略、整个没写就给 null：tip 头形（rounded 圆钝、rimmed 冠缘明显、covered 包皮覆盖、tapered 尖锥（犬科、触手之类）、flared 喇叭头（马科，射精时胀开））；shaft 剑身（smooth 平滑、veined 青筋浮凸、ridged 一节节的棱环（龙、虫）、spiral 螺旋（鸭、猪）、tentacle 触手（能弯、会自己动））；knot 根部球结（犬科、狼）；barbs 冠下倒刺（猫科）；twin 一对双剑（蛇、蜥蜴、鲨）；lock 射精后锁住拔不出来（犬科的结，或魔法、触手的设定）；scrotum 有没有外露的阴囊（鸟、爬虫、鱼这类藏在体内的给 false）。外形与锁住各自判断：有球结不一定写到锁住，没有球结也可能被魔法锁住。',
    '- descriptions: 以字段名为键的物件，字段名照下方规则每行「字段名|写作指引」的字段名；没有资料的字段省略。每栏一到三句白描，写当下状态，不写剧情摘要。',
    '[描述规则]',
    guide,
    ...(instruction ? ['[使用者补充]', sanitizePromptText(instruction)] : []),
    `只输出 JSON：{"age":数字或null,"bodySize":数字或null,"physique":"male、female或null","frame":数字或null,"muscle":数字或null,"build":数字或null,"bust":数字或null,"hip":数字或null,"vitalityLevel":数字或null,"psyStressLevel":数字或null,${options.moodEnabled ? `"mood":{${getConstantAxisKeys('sire').map((key) => `"${key}":数字或null`).join(',')}},` : ''}"swordOffset":数字或null,"spermQuality":数字或null,"semenVolume":数字或null,"sword":{"tip":"tapered","knot":true,"lock":true}或null,"isHere":true,"virginity":"名字、不明、童贞或null","latestSexPartner":"名字或null","emotionalMates":[],"marriageMates":[],"bodyFamiliarity":[],${options.withTalents ? '"talents":[],"skills":[],' : ''}"descriptions":{"字段名":"内容"}}`,
  ].join('\n');
}

// 写实世界只有人类：血脉比例、衍生、伴生卵与非人示例都用不到，比照追踪提示词整行拿掉
const REALISTIC_REGISTRY_DROPPED_LINES = [
  '- base.bloodline:', '- 若 base.derivedType 不为 null', '- 混血:', '- 衍生种族:', '- 子类物种:', '- 复杂种族:',
  '- companionEggCount:', '- 精灵怀孕500天:', '{如果角色不是人类',
];

function dropRealisticRegistryLines(prompt) {
  return prompt.split('\n').filter((line) => !REALISTIC_REGISTRY_DROPPED_LINES.some((prefix) => line.trimStart().startsWith(prefix))).join('\n');
}

export function buildRegistrySystemPrompt(settings, options = {}) {
  // 注册页的「此角色使用妊娠变速」：没勾就不让模型写变速，免得把「怀很久／过了预产期」都塞进倍率
  const useGestationModifier = options.useGestationModifier === true;
  const sliderMultiplier = useGestationModifier && options.gestationModifierMultiplier !== undefined && options.gestationModifierMultiplier !== null
    ? Number(options.gestationModifierMultiplier)
    : NaN;
  const targetDays = useGestationModifier ? normalizeTargetDays(options.gestationTargetDays) : null;
  const moodEnabled = options.moodEnabled === true;
  const kind = options.identity === 'dual' ? 'dual' : 'egg';
  const guides = {
    ...DEFAULT_REGISTRY_DESCRIPTION_GUIDES,
    ...(settings?.registryDescriptionGuides || {}),
    ...(options.descriptionGuides || {}),
  };
  const customNotes = String(options.customNotes !== undefined ? options.customNotes : (settings?.registryCustomNotes || '')).trim();
  const declaredRace = String(options.declaredRace || '').trim();
  const sourceChild = options.payload?.source_child || null;
  // 写实世界只有人类：名录、种族生理与胚型说明都不送
  const realisticWorld = isRealisticWorld(settings);
  const embryoTypeLorePrompt = realisticWorld ? '' : buildEmbryoTypeLorePrompt(options.payload || {}, { includeAllIfEmpty: true });
  const racePhysiologyPrompt = realisticWorld ? '' : buildRegistryRacePhysiologyPrompt(options.payload || {}, { selection: settings?.raceCatalogSelection || null });
  // 注册是一次性请求，附上辨识提示帮模型在形近种族间选对（人鱼／鱼人、精灵／妖精）
  const raceCatalogPrompt = realisticWorld ? '' : buildRaceCatalogBlock({
    withHints: true,
    selection: settings?.raceCatalogSelection || null,
  });
  const prompt = [
    buildWorldBaselineBlock(settings?.worldBaselinePrompt),
    racePhysiologyPrompt,
    raceCatalogPrompt,
    '你是 AIRP 角色注册初始化器。',
    realisticWorld ? '本故事为写实世界，只有人类：base.race 一律填 人类，不填 bloodline 与衍生类型。' : '',
    '只在用户明确要求注册指定角色时工作，不得擅自新增其他角色。',
    '根据角色卡、用户要求、已有资料，输出角色初始化 JSON。',
    sourceChild ? '本次注册来源为已有角色的孩子。payload.source_child 是固定事实：base.race 必须沿用其 race／derivedType；其 talents 会由系统确定性继承。你只能参考这些天赋塑造初始化内容，不得删除、改名、换向或重算天赋。' : '',
    sourceChild ? CHILD_SOURCE_BACKGROUND_RULE : '',
    moodEnabled ? '' : '本次未启用繁育心情：不要输出、补全或推断任何心情栏位。',
    '你只需要填写角色注册时真正需要声明的内容，不需要补充其他无关信息。',
    '不要扩写额外分类，不要发散到注册步骤之外的内容。',
    '你只需要填写以下声明内容：',
    '1. 角色基础注册：base.age、base.race、base.bodySize、base.sheathOffset、base.outletLayout、base.hasPenis、base.spermStorageDays、base.pouch、base.physique、base.frame、base.muscle、base.build、base.bust、base.hip、base.allocationBias、base.bustGain、base.hipGain、base.vitalityLevel、base.eggQuality、base.psyStressLevel、base.libido、base.uterinePressure、base.latestSexDays、base.penetrationState、base.penetrationSource、base.sperms、metabolism',
    '2. 情感与妊娠经验：experience',
    ...(moodEnabled ? ['3. 繁育心情：psychology.constant；开场就怀孕再加 psychology.pregnancy'] : []),
    '4. 既有孩子记录：children',
    '5. 初登场即怀孕：pregnant.gestationalAgeDays（或 pregnantDays）、pregnant.fetusesCount、pregnant.fetuses；正在延产再加 pregnant.extensionCount',
    '6. 文字描述栏位：descriptions',
    '如果资料不足，可以省略字段或给 null；不要为了凑完整而编造。',
    embryoTypeLorePrompt,
    '以下字段定义、参数说明、注意事项与示例，均视为必要规则：',
    '【1. 角色基础注册】',
    '参数说明：',
    `- base.race: 纯种/混血/衍生种族/子类物种，保留原始写法，若故事为现代写实，种族统一填人类即可${declaredRace ? `。【重要】用户已明确指定，必须强制填写為：${declaredRace}` : ''}`,
    '- base.bloodline: 原文写明血脉比例时，可把比例直接写进 base.race，或另填 bloodline 对象（键与 race 成分一致，值为0到1、合计1）。其余成分已知就写全，例如祖母是精灵、其余祖辈是人类：race="1/4精灵x3/4人类"（或 race="精灵x人类"、bloodline={"精灵":0.25,"人类":0.75}）。其余成分不详就只写已知那一份，例如「八分之一龙血，其余血统不详」：race="1/8西方龙"，系统会把剩下的87.5%记为未知；不得擅自补成人类。没有比例依据就省略；系统会标为比例推定。衍生类型不占种族血脉份额。',
    `- base.vitalityLevel: 长期的基础体能（1–7，默认 4），按平日能承受的活动强度与时长判断。${VITALITY_LEVEL_LABELS.map((label, index) => `${index + 1} 级 ${label}`).join('；')}。`,
    '- base.eggQuality: 卵子品质 0.25–4（与精子品质同一把尺，1 为一般）。照角色卡：难以受孕、体弱多病、年长偏低（0.5 左右），丰饶、多子多孙的体质偏高（2 左右）；卡上没写就照 vitalityLevel（体弱 0.7、一般 1、强健 1.4）。只管着床与胎儿起点，不管会不会受精。',
    `- base.psyStressLevel: 长期的情绪反应强度（1–7，默认 4），按平日多大的事件会触动她、触动有多强来判断。${PSY_STRESS_LEVEL_LABELS.map((label, index) => `${index + 1} 级 ${label}`).join('；')}。`,
    '- base.age: 实际年龄（岁）。没有明确岁数填 null，不按外貌推算。成年与否依角色设定。',
    `- base.bodySize: 常态（人态）的个体体型，1–7 级，人类为 4，可带一位小数。依角色卡写明的身高或身材换算：约 30 cm＝1.5、120 cm＝2.5、150 cm＝3.5、170 cm＝4、190 cm＝4.5、220 cm＝5、250 cm＝5.5、4 m＝6、6 m 以上＝7，锚点之间按比例内插；八尺约 5.3。半人马、拉弥亚等大型下半身看整体量体，以种族体型为准再增减。能变形的种族只填常态，变化态由系统按种族推算。按角色当前体型填写。卡上没写身材就省略，系统按种族分布抽取；种族体型为依个体时（${getIndividualBodySizeRaces().join('、')}）必须按子项或描述填写；种族体型为可变时省略。`,
    '- base.sheathOffset: 鞘（阴道）的个人偏移，−1～+1，步长 0.25，一般为 0。代表实际舒适的插入深度，不只是解剖长度：鞘长与身高只有弱相关，系统已按体型算好平均，这里只写个人差异。角色卡写明很浅、一顶就到底、子宫后倾或子宫颈偏低、深了会痛，往负填（约 −0.5～−1）；写明很深、吞得下特别大的，往正填（约 +0.5～+1）。卡上没写就省略（视为 0），不要凭身材猜；原因写进私处描述。',
    '- base.hasPenis: 角色设定明确说这名孕育者同时具有阴茎（如扶她）时，填布林值 true，系统就会一并建立同名精方档案。仅有男性身份、被称作孕夫或有管状产道，不能单独作为判断依据；不确定就省略。已经有精方档案时会保留。',
    '- base.outletLayout: 只有设定写明外口结构才选，未说明就省略，沿用种族预设。separate 为分离开口，urogenital 为尿生殖共道（尿道与阴道共用非管状外口、肛门独立），cloaca 为泄殖腔，tube 为管状产道，照该族的可选范围。明确写产道通到阴茎尿道口时可填 penile，通到肛门时可填 anal；这两种布局会一并建立同名精方档案。只写扶她、男性或孕夫时，不能据此推断分娩外口。注册页手动选择优先。',
    '- base.spermStorageDays: 储精（1.6.3），选填，只在角色卡明写她能（或不能）把精子存在体内、之后再用时才给：数字是存着的精子多少天减半（鸟约 7、爬虫 60–240、虫后可达数百），0＝不能。没写就省略（照种族：鸟、爬虫、虫系、媚魔、星繭族等能储精，人类不能）。',
    '- base.pouch: 有没有育儿袋（下腹的袋子，产后幼体在袋里），true／false。只在角色卡明写时给，没写就省略（照种族预设：袋兽族、虾蟹族与奇美拉系等有）。注册后锁住。',
    '- base.selfCareLevel: 自理档位，日常吃喝拉撒在镜头外拖到哪一级才处理：diligent 勤快（有点需要就去）、normal 一般、lax 拖延（邋遢、懒、专注时顾不上）、enduring 忍耐（羞耻、好强、怕麻烦，习惯憋到极限）。照角色卡的个性判断，没写就给 normal。',
    ...BODY_FRAME_LINES.map((line) => line.replace('- ', '- base.')),
    BODY_JUDGE_LINE,
    '- base.build: 体重比例 0–100，50 匀称、20 纤瘦、80 丰满肥硕。只管身上的量，肌肉写在 muscle。卡上没写身材就填 50。',
    '- base.bust: 胸部丰满度 0–100，每 10 一个罩杯：0＝AAA、10＝AA、20＝A、30＝B、40＝C、50＝D、60＝E、70＝F、80＝G、90＝H、100＝I。写明罩杯照换算；只写大小就估（平胸约 15、普通约 40、丰满约 60、巨乳 80 以上）；没写时女体格填 40、男体格填 0。孕期变化系统自己算，这里填孕前的常态。',
    '- base.hip: 臀部饱满度 0–100（骨盆加臀），50 适中、25 窄、75 丰满。没写填 50。',
    '- base.allocationBias: 母体倾向 −1～+1，怀孕时养分偏给自己还是胎儿。卡上写「一怀孕就发福、丰腴、臀腿变厚」往负；写「怀孕反而消瘦、被胎儿榨干、只长肚子」往正。没写就省略，系统抽样。',
    '- base.bustGain: 胸部增长倾向 0–3，平衡时单胎足月胸部大几个罩杯（荷尔蒙体质，和胖瘦无关）。卡上写「一怀孕胸就涨得很夸张」约 2.5–3，「胸部几乎没变」约 0–0.5；没写就省略，系统抽样（平均 1.5）。',
    '- base.hipGain: 臀部增长倾向 0–2，平衡时单胎足月骨盆与臀部变宽几级（每级 10）。卡上写「怀孕后屁股变得很大」约 1.5–2；没写就省略，系统抽样（平均 0.5）。',
    '- 身材（体重比例、胸、臀）一律填「人类等效值」：想象她是一名同样身材的人类女性时是多少，体重比例也一样，不按兽躯的真实重量。半人形（马身、蛇尾、蛛身、鱼尾等）按人身上半部的胖瘦与胸填；臀部填人身与下半身相接处的宽度（马身看前躯与腰胯相接处，蛇尾、鱼尾看尾根的腰胯），角色卡写了能化成人形的，化人形时的身材就是这组值。形体不定者（史莱姆、触手怪、元素灵等）按她平常最常维持、或剧情里最常拟成的人形填；没有固定人形就照常态的丰盈程度估体重，胸、臀填预设。非人形（兽、鸟、虫、鱼、植物等）只有体重比例有意义（整体胖瘦），胸填 0、臀填 50，增长倾向都填 0；之后会只用胖瘦描写。',
    '- 注册孩子时可参考父母的身材与倾向。胸部大小与奶量无关，不要因为胸大就写奶多。',
    '- base.libido: 初始性欲。非妊娠上限100；妊娠後会随孕期提升，临产最后一天上限可达150。若角色开场就在发情、催情、强欲状态，可给较高值。',
    '- base.uterinePressure: 初始宫压。非妊娠上限50；妊娠後会随进度平滑提升，臨產期上限达150。胚前期、孕早期与孕中期前期上限很低，超过约 15 就进入宫压危机（会持续伤到胎儿）；除非开局正在临盆或剧烈腹痛，否则填 0。',
    '- base.latestSexDays: 距最近一次性行为经过的天数。若 experience.latestSexPartner 有意义，建议一并填写；若已超过最近一月经周期或无从判断，可为 null。',
    '- base.penetrationState / penetrationSource: 当前可受孕生殖道的插入状态（idle/inserted/spent）与来源；一般开场为 idle/null，插入不等于射精。',
    '- base.sperms: 体内残留精液来源列表。适用于刚性交结束、仍有精液残留的开局；每项包含 male、race、value，value 以人类精方 10-30 为准，按精方体型每级翻倍（每天自动衰减，人类女方 10，同样按女方体型每级翻倍）。race 可直接写 [衍生]种族，系统会自动拆出 derivedType。',
    '- metabolism: 初始需求状态。普通种族上限皆為150，包含 excretion、hunger、sleep、milk、odor、companionship，分别表示泄意、食意、困意、乳意、臭意、伴意；excretion（泄意）含尿与便、hunger（食意）含饿与渴，这里给合计即可；milk 在普通周期表示乳房胀敏或周期不适，在妊娠、假孕或产后恢复阶段也可表示泌乳需求。',
    '- 若 base.derivedType 不为 null，则 metabolism 可填写 flux（范围 -150 到 150），并保留该衍生类型未抵免的普通需求。flux 是衍生种族专用的单一极性需求值：正值与负值分别代表两种相反的释放需求，绝对值越高需求越强。',
    '- 胎儿健康由系统按需求照料与胎儿事件结算，不必填写，也不作为 metabolism 排解阻塞来源。',
    '注意：vitalityLevel 与 psyStressLevel 是角色内在特质等级，不根据当前疲劳、刚哭过、当下崩溃等暂时状态调整。',
    '注意：base.vitality 与 base.psyStress 不由你直接填写，系统会根据 vitalityLevel 与 psyStressLevel 自动计算初始值。',
    '示例：',
    '- 人类少女: {"base":{"race":"人类","vitalityLevel":4,"psyStressLevel":4,"age":18,"libido":12,"uterinePressure":0}}',
    '- 混血: {"base":{"race":"天使x恶魔","vitalityLevel":5,"psyStressLevel":3,"age":25,"libido":35,"uterinePressure":3}}',
    '- 衍生种族: {"base":{"race":"[血族]人类","vitalityLevel":2,"psyStressLevel":5,"age":150,"libido":28,"uterinePressure":0}}',
    '- 子类物种: {"base":{"race":"鱼人-鲸族","vitalityLevel":6,"psyStressLevel":2,"age":30,"libido":20,"uterinePressure":0}}',
    '- 复杂种族: {"base":{"race":"[不死-僵尸]兽耳族-九尾狐","vitalityLevel":7,"psyStressLevel":1,"age":1000,"libido":60,"uterinePressure":20}}',
    '【2. 情感与妊娠经验】',
    '参数说明：',
    '- virginity: 初次性对象名称，处女时为 null；不是处女但不知道初次对象是谁（角色卡只写有过经验、经验丰富、风尘出身…）时写「不明」，不要留 null（null 会被当成处女，画面上处女膜还在）',
    ...(settings?.genitalDetail === true ? ['- analVirginity: 肛门的初次对象名称，没有过肛交时为 null；有过但不知道是谁写「不明」。与 virginity 各自独立；泄殖腔、肛门分娩的身体肛门就是产道，不要填。'] : []),
    '- latestSexPartner: 最新性对象，仅在最近一月经周期(ex: 人类28天)内仍有意义，否则可为 null',
    '- 若填写 latestSexPartner，最好同时填写 base.latestSexDays，表示距离最近一次性行为过去了几天',
    '- emotionalMates: 多人交往名单，无则 []',
    '- marriageMates: 多人婚姻名单，无则 []',
    '- profile.bodyFamiliarity（选填）: 她的身体和谁已经很熟，[{"partner":"名字","level":"初识|熟悉|默契|刻骨"}]。只在角色卡或世界书写明有长期的性关系时给：交往后有过几次给熟悉、多年夫妻或长期情人给默契、身体完全被对方调教熟透给刻骨；只是认识、暗恋、没有过性关系的不给（例如青梅竹马）。看的是现在还有的性生活，不看名分：公关夫妇、形式婚姻、协议婚姻没有真的同床的不给，夫妻但已经很久没做（分居、冷战多年、无性婚姻）的也不给。对象不必已注册。这是身体的记忆，不是感情：感情照 emotionalMates、marriageMates 写。',
    '- pregnantExperience: 怀孕经验次数',
    '- naturalBirthExperience: 自然产经验次数',
    '- surgicalBirthExperience: 手术产经验次数',
    '- miscarriageExperience: 已成立妊娠的自然/非人工流产次数，旧版妊娠损失归入流产；abortionExperience: 堕胎次数。两者分开。',
    '示例：',
    '- 高中女生: {"experience":{"virginity":"前男友","emotionalMates":["{{user_name}}"],"pregnantExperience":0}}',
    '- 媚魔女仆: {"experience":{"virginity":"前任主人","emotionalMates":[],"pregnantExperience":5,"naturalBirthExperience":3,"surgicalBirthExperience":0,"miscarriageExperience":2}}',
    '- 守贞人妻: {"experience":{"virginity":"丈夫","latestSexPartner":"丈夫","emotionalMates":["丈夫"],"marriageMates":["丈夫"],"pregnantExperience":3,"naturalBirthExperience":0,"surgicalBirthExperience":2,"miscarriageExperience":0}}',
    '- 刚做爱开局: {"base":{"latestSexDays":0,"sperms":[{"male":"丈夫","race":"[不死-僵尸]人类","value":30}]},"experience":{"latestSexPartner":"丈夫"}}',
    ...(moodEnabled ? buildRegistryMoodLines(kind) : []),
    '【4. 既有孩子记录】',
    '参数说明：每个孩子对象包含 name、fathers、gender、race、age。',
    '示例：',
    '- [{"name":"冬月 露花","fathers":"前夫","gender":"女","race":"人类","age":5}]',
    '【5. 初登场即怀孕】',
    '参数说明：',
    '- pregnant.gestationalAgeDays: 发育到哪里，换算成人类产科孕周的天数（从末次月经起算）。资料写“孕8周/怀孕8周”填 56；写“受孕后8周/胚胎发育8周”需再加 14；写“足月”约 280、“逾期两周”约 294、“怀胎一年仍未生”约 365。一般只填这个。',
    '- pregnant.pregnantDays: 实际已经怀了多少天。只有资料给出的是经过时间、又没有说发育到哪里时才填，例如「精灵怀孕500天」、受诅咒「怀胎三年」；系统会乘上种族妊娠速度与 bio.gestationModifierMultiplier 换算发育进度。两者都填时以 gestationalAgeDays 为准。',
    '- 不要填写 pregnant.effectivePregnantDays；系统会自动换算。',
    '- pregnant.extensionCount: 只在资料明确写角色已过预产期、正被某种手段（医疗、法术、契约等）延后生产时填，表示已经延产几次（≥1）；gestationalAgeDays 应至少 294（42 周），写得不足时系统会当作刚满 42 周。没有延产就省略。单纯过了预产期还没生是逾期，不要填。',
    '- base.uterineAtony: 子宫乏力级数，反复延产留下的后遗症；只在资料明确描写多次延产导致子宫松弛无力时填，省略时系统按延产次数推定（次数减 1）。',
    '- pregnant.fetusesCount: 这次怀孕的怀胎数',
    '- 有些族的性别由冷热决定（卵生的龟族、冢雉族、怪爬虫类、蜥蜴人、鳄族、怪鱼类看体外孵化；渊蛟族、避役族、鱼人、人鱼、鲛人、蝾螈族、蛙族、河童、本耶普、宝石人看孕期中段）：资料没写明就让 gender 为 null，写明了才照填。',
    '- pregnant.fetuses: 每个胎儿包含 fathers、provider、race、gender、embryoType；也可填写 companionEggCount、weight、tendencyAngle、backSide、affinity',
    '- companionEggCount: 这一胎伴随的背景卵数量（伴生卵），它们不会发育，也不建立胎儿卡或孩子；不是 fetusesCount。一整群十枚卵、只有一名能长大时，就是一张胎儿卡加 9 枚伴生卵。不确定时省略，由系统依种族抽取。胎生与胎转卵生恒为 0。',
    '- 胎儿可带 tags 标注特殊来历，只接受这几个：identical（同卵）、superfetation（异期复孕）、nested（孕中孕）、rebirth（胎内回归）。代孕不必标——给了 provider 就会自动识别。写不出对应支撑栏位的标签会被撤销，宁可不标也不要留一个指向虚空的关系。',
    '- 嵌合体不必标 tags——给了 chimera 就会自动识别。chimera = { sourceCount: 融合前的受精卵数, fatherSources: [父方名字…], maternalSources: [遗传母方名字…], genderSources: [各来源的性别…] }；父方与母方名字加起来不足两个会被撤销，因为那不成其为嵌合。',
    '- identical：同卵的几胎都标上；只标一胎会被撤销。同卵＝同一颗受精卵分裂，组内 fathers、provider、race、gender、embryoType 必须相同（不同时以组内第一胎为准）。一颗受精卵最多分成 5 胎，超过会被自动拆成几组。',
    '- identicalGroup: 同时有两组以上同卵时才需要，用同一个整数标出同一颗受精卵的几胎，不同受精卵用不同数字。例如七胞胎是两颗受精卵分别分成男四胞胎与女三胞胎：前四胎 tags: ["identical"]、identicalGroup: 1、gender: "男"，后三胎 tags: ["identical"]、identicalGroup: 2、gender: "女"。只有一组同卵时可省略。',
    '- identicalSplit: 同卵的几胎怎么分，可省略（省略时照机率，多半是共用胎盘、各自羊膜囊）。资料写明了才填，组内填一胎即可：separate＝各自一块胎盘、各自羊膜囊（卵生系各自一颗蛋）；placenta＝共用一块胎盘、各自羊膜囊（卵生系同一颗蛋、各自一颗卵黄）；sac＝共用胎盘也在同一个羊膜囊里（卵生系同一颗蛋、共吃一颗卵黄）。例如「一对同羊膜囊的双胞胎男孩加一个女孩」：前两胎 gender: "男"、tags: ["identical"]、identicalSplit: "sac"，第三胎 gender: "女"、不标 identical。三胎以上时每次分裂都照这个值。',
    '- superfetation：必须一并给 conceivedAtDays（这一胎受精时，母体已经怀了多少有效孕日），会被夹进这次妊娠的范围内。它比同腹其他胎儿晚受精、发育落后。',
    '- nested：这一胎长在另一颗胎儿体内。除了 conceivedAtDays，还要给 nestedInIndex＝宿主在 fetuses 阵列里的下标（从 0 起算，不能指自己）。它的母亲是那颗胎儿，出生后承载者会同时生下孩子与孙辈。宿主五种胚型都可以；宿主是卵生、卵胎生或胎转卵生时，内胎会被封在宿主里，只能随宿主一起生出来。',
    '- rebirth：一名已出生的角色回到子宫里成为这一胎，fathers 写那个人的名字（可以是 user）。适合「开场就已经在角色子宫里」的设定。产出后是全新个体，与原来那个人不是同一笔资料。',
    '- revealed：这一胎角色本人知不知道。省略时系统按孕龄自动判定（异期复孕进孕中期才知道、孕中孕要到孕晚期）；想让角色暂时不知情就明确给 false。',
    '- provider: 代孕母方、寄生等提供者名称，正常情况下为 null',
    '- weight: 胎儿体重/发育量倍率，范围 0.33-3.0；不确定可省略，系统会补 1.0',
    '- backSide: 胎背朝母体哪一侧，只能是 左前／右前／左后／右后 之一（左后、右后即枕后位，胎儿的脸朝母体腹侧）；资料没写就省略，系统会随机补值。',
    '- tendencyAngle: 胎位/趋向角度，范围 0-360；不确定可省略，系统会随机补值。角度映射必须固定为：0/360=正常头位/正位，180=完全臀位/倒位，90或270=横位；不要把 180 写成头位',
    '- affinity: 胎儿对母体的亲和/排斥倾向，范围 -50 到 50；正值亲和，负值排斥，不确定可省略',
    '示例：',
    '- 人类怀单胎8周，正常头位示例: {"pregnant":{"gestationalAgeDays":56,"fetusesCount":1,"fetuses":[{"fathers":"丈夫","provider":null,"race":"人类","gender":"男","embryoType":"胎生","weight":1.0,"tendencyAngle":0,"affinity":10}]}}',
    '- 精灵怀孕500天: {"base":{"race":"精灵"},"pregnant":{"pregnantDays":500,"fetusesCount":1,"fetuses":[{"fathers":"伴侣","provider":null,"race":"精灵","gender":"女","embryoType":"胎生"}]}}',
    '- 妖怪猫又怀双胎20周: {"pregnant":{"gestationalAgeDays":140,"fetusesCount":2,"fetuses":[{"fathers":"监狱囚犯","provider":null,"race":"[妖怪]兽耳族-猫又x蜥蜴人","gender":"女","embryoType":"胎生"},{"fathers":"监狱囚犯","provider":null,"race":"[妖怪]兽耳族-猫又x蜥蜴人","gender":"女","embryoType":"胎生"}]}}',
    '- 被延产圣术拖到孕 50 周仍未生: {"pregnant":{"gestationalAgeDays":350,"extensionCount":1,"fetusesCount":1,"fetuses":[{"fathers":"丈夫","provider":null,"race":"人类","gender":"女","embryoType":"胎生"}]}}',
    '- 代孕情节: {"pregnant":{"gestationalAgeDays":84,"fetusesCount":1,"fetuses":[{"fathers":"委托人","provider":"代孕者A","race":"人类","gender":"女","embryoType":"胎生"}]}}',
    ...(useGestationModifier ? [
      '【5.1 妊娠變速类补充设定（仅在存在特殊变速效果时填写 bio）】',
      '参数说明：',
      '- bio.gestationModifierMultiplier: 特殊妊娠速度修正倍率。大于 1 为加速，小于 1 为减速，0 为冻结；只影响注册之后的推进速度。目前发育到哪里仍填 pregnant.gestationalAgeDays，不会被倍率换算。',
      '- 倍率与延产的分别：整个孕期本来就长或短用倍率，约为 280 ÷ 总孕期天数：怀胎三年才足月约 0.26，地母神祝福十天就怀满十个月约 28（有效范围 0.03～280，也就是最快一天怀满，0 为冻结）；正常长到足月、过了预产期才被某种手段拖着不生用延产（pregnant.extensionCount）。不要用倍率表现「过了预产期还不生」。',
      '- bio.gestationModifierName: 该倍率效果的名称，例如祝福、诅咒、体质、术式。',
      '- bio.gestationModifierDescription: 对该倍率来源与表现的简短说明。',
      '- 这组 bio 字段是可选的特殊效果，不是一般妊娠的必填资料。普通人类孕妇、常规妊娠、种族原生孕期速度都不要填写。',
      '- 禁止用 bio 填写 gestationModifierMultiplier=1 的默认占位内容，例如「常规妊娠」「标准人类妊娠生理周期」；没有特殊变速效果就整个省略 bio。',
      '- 仅当资料明确存在持续生效且倍率不为 1 的祝福、诅咒、体质、术式、冻结或延长效果时填写；未怀孕角色也可保留此类明确效果。',
      '示例：',
      '- 被祝福的冒险者妊娠加快: {"bio":{"gestationModifierMultiplier":1.5,"gestationModifierName":"丰饶祝福","gestationModifierDescription":"受女神祝福后，妊娠期间胎儿发育明显加快，孕期反应也会更早显现。"}}',
      '- 红尘之力导致孕期极端延长，即使当前未怀孕也应保留: {"bio":{"gestationModifierMultiplier":0.001,"gestationModifierName":"红尘织命","gestationModifierDescription":"受红尘之力影响，若进入妊娠，孕期推进速度仅为常规人类的千分之一，整体妊娠期会被极度拉长。"}}',
      ...(targetDays !== null
        ? [`使用者已在注册页指定这名角色整个孕期从头到足月是 ${targetDays} 天，由系统换算：不必估 bio.gestationModifierMultiplier（要写就写 1）；请依资料填写 bio.gestationModifierName 与 bio.gestationModifierDescription，说明这份变速的来源与表现。若资料只写了经过时间，pregnant.pregnantDays 会按这个孕期长度换算发育进度。`]
        : Number.isFinite(sliderMultiplier)
        ? [`使用者已在注册页用拉杆设定这名角色的变速倍率为 ${sliderMultiplier}${sliderMultiplier === 0 ? '（冻结）' : ''}：bio.gestationModifierMultiplier 一律以此为准，不必自行估算；请依资料填写 bio.gestationModifierName 与 bio.gestationModifierDescription，说明这份变速的来源与表现。若资料只写了经过时间（例如怀胎三年），pregnant.pregnantDays 会按这个倍率换算发育进度。`]
        : ['使用者已确认这名角色使用妊娠变速：必须依资料填写 bio.gestationModifierMultiplier、bio.gestationModifierName、bio.gestationModifierDescription，倍率不可为 1。']),
    ] : [
      '【5.1 妊娠变速】',
      '使用者没有为这名角色开启妊娠变速：不要输出 bio.gestationModifierMultiplier、gestationModifierName、gestationModifierDescription，输出了也会被忽略。',
      '即使资料写怀孕很久，也按种族正常孕期理解：发育到哪里填 pregnant.gestationalAgeDays；过了预产期仍未生是逾期，被某种手段拖着不生用 pregnant.extensionCount。',
    ]),
    '【6. 文字描述栏位】',
    '参数说明：descriptions 包含 normalDescription、pregnantDescription。',
    'normalDescription 与 pregnantDescription 都是以字段名为键的物件 {"字段名":"描述内容"}，键的先后即字段顺序。',
    '下方规则文本每行是「字段名|该字段要写什么」：字段名照抄作为键，| 后面的说明只是写作指引，不要写进内容。花括号里的是补充说明，可依其指示另加字段（如人外特征）。',
    '内容不要换行、不要把多个字段并成一段，也不要写成纯长文。',
    '示例：{"状态":"处于饥饿与寒冷的边缘，精神高度焦虑且带有防御性","表情":"戴着苍白口罩，眼神涣散且带病态妆容","行动":"蜷缩在自动贩卖机旁躲雨，机械地刷手机"}',
    '以下规则文本由用户自定义，注册时应严格遵守。',
    '[normalDescription]',
    stripDescriptionGuideStars(String(guides.normalDescription || DEFAULT_REGISTRY_DESCRIPTION_GUIDES.normalDescription)),
    '[pregnantDescription]',
    stripDescriptionGuideStars(String(guides.pregnantDescription || DEFAULT_REGISTRY_DESCRIPTION_GUIDES.pregnantDescription)),
    `【${moodEnabled ? 7 : 6}. 角色补充设定】`,
    customNotes ? customNotes : '无',
    '若提供了角色补充设定，必须优先视为该角色已明确声明的特征，并在注册相关字段中如实体现；不要忽略，也不要擅自扩写超出原意的内容。',
    ...(useGestationModifier ? [
      '若角色补充设定明确描述的是一种未来也会持续生效、且倍率不为 1 的妊娠体质、祝福、诅咒、冻结或延长效果，即使角色当前未怀孕，也必须写入 bio.gestationModifierMultiplier、bio.gestationModifierName、bio.gestationModifierDescription；普通妊娠不得补写 bio。',
    ] : []),
    '注意：未怀孕角色不要硬填 pregnantDescription；描述内容不要换行。',
    QUICKENING_RULE,
    '只输出 JSON，不要输出额外解释。',
    '【name】必须原样填写 payload.target_character，一字不差。那是用户指定要注册的角色名；即使它与角色卡名不同，也不得改用角色卡名、别名或称谓。',
    'JSON 结构必须是：',
    '{',
    '  "name": "string",',
    '  "profile": {',
    '    "base": {',
    '      "age": null,',
    '      "race": "string",',
    '      "bodySize": 4,',
    '      "sheathOffset": 0,',
    '      "physique": "female|male",',
    '      "frame": 50,',
    '      "muscle": 50,',
    '      "build": 50,',
    '      "bust": 40,',
    '      "hip": 50,',
    '      "selfCareLevel": "normal",',
    '      "libido": 0,',
    '      "uterinePressure": 0,',
    '      "latestSexDays": 0,',
    '      "penetrationState": "idle",',
    '      "penetrationSource": null,',
    '      "sperms": [],',
    '      "vitalityLevel": 4,',
    '      "psyStressLevel": 4',
    '    },',
    '    "pregnant": {',
    '      "gestationalAgeDays": 0,',
    '      "fetusesCount": 0,',
    '      "fetuses": [',
    '        {',
    '          "fathers": "string|null",',
    '          "provider": "string|null",',
    '          "race": "string|null",',
    '          "gender": "string|null",',
    '          "embryoType": "string|null",',
    '          "companionEggCount": 0,',
    '          "weight": 1.0,',
    '          "tendencyAngle": 0,',
    '          "backSide": "左前",',
    '          "affinity": 0',
    '        }',
    '      ]',
    '    },',
    '    "experience": {',
    '      "virginity": "string|null",',
    ...(settings?.genitalDetail === true ? ['      "analVirginity": "string|null",'] : []),
    '      "latestSexPartner": "string|null",',
    '      "emotionalMates": ["string"],',
    '      "marriageMates": ["string"],',
    '      "pregnantExperience": 0,',
    '      "naturalBirthExperience": 0,',
    '      "surgicalBirthExperience": 0,',
    '      "miscarriageExperience": 0,',
    '      "abortionExperience": 0',
    '    },',
    '    "bodyFamiliarity": [{ "partner": "string", "level": "初识|熟悉|默契|刻骨" }],',
    ...(moodEnabled ? [
      '    "psychology": {',
      `      "constant": { ${getConstantAxisKeys(kind).map((key) => `"${key}": null`).join(', ')} },`,
      `      "pregnancy": { ${Object.keys(MOOD_PREGNANCY_AXES).map((key) => `"${key}": null`).join(', ')} }`,
      '    },',
    ] : []),
    '    "metabolism": {',
    '      "excretion": 0,',
    '      "hunger": 0,',
    '      "sleep": 0,',
    '      "milk": 0,',
    '      "odor": 0,',
    '      "companionship": 0',
    '    },',
    '    "children": [],',
    '    "descriptions": {',
    '      "normalDescription": { "字段名": "描述内容" },',
    '      "pregnantDescription": { "字段名": "描述内容" }',
    '    }',
    '  }',
    '}',
    '允许省略不确定或不适用的声明字段，但不要编造系统字段。',
    '如果角色不是孕妇，pregnant 使用默认空结构或省略。',
    '如果角色没有孩子，children 返回 [] 或省略。',
    '如果角色没有明确经验背景，experience 只填能确定的部分。',
  ].join('\n');
  const finalPrompt = moodEnabled ? prompt : renumberWithoutMood(prompt);
  return realisticWorld ? dropRealisticRegistryLines(finalPrompt) : finalPrompt;
}

/** 没有心情那一段时，后面的段号往前补 */
function renumberWithoutMood(prompt) {
  return prompt
    .replace('4. 既有孩子记录：children', '3. 既有孩子记录：children')
    .replace('5. 初登场即怀孕：', '4. 初登场即怀孕：')
    .replace('6. 文字描述栏位：descriptions', '5. 文字描述栏位：descriptions')
    .replace('【4. 既有孩子记录】', '【3. 既有孩子记录】')
    .replace('【5. 初登场即怀孕】', '【4. 初登场即怀孕】')
    .replace('【5.1 妊娠變速类补充设定', '【4.1 妊娠變速类补充设定')
    .replace('【6. 文字描述栏位】', '【5. 文字描述栏位】');
}

/**
 * 玩家在注册页勾选的特殊胎儿来历。
 *
 * 分两条路走，因为这几种来历需要的资料量差很多：
 * - 只需要一个名字的（胎内回归、代孕／托卵）走硬套：玩家填名字，程式直接写进结果，
 *   不依赖模型愿不愿意照做。
 * - 需要模型编出胎儿结构的（嵌合、同卵、异期复孕、孕中孕）走提示：勾了就往注册提示词里
 *   加一段明确指示。玩家的勾选没办法凭空生出两个真实的血统来源，硬套只会造出假资料。
 *
 * 两条路最后都会流经 normalizeRegisteredFetusTags，所以不管走哪条都不会留下自相矛盾的状态。
 */
export const SPECIAL_FETUS_HINTS = {
  chimera: '这次妊娠里要有一颗嵌合体胎儿：两颗以上的受精卵在著床前融合成一个个体。请给它 chimera = { sourceCount, fatherSources, maternalSources, genderSources }，来源名字要取自角色卡里真实存在的人，父方与母方名字合计至少两个。',
  identical: '这次妊娠里至少要有一组同卵：同一颗受精卵分裂成 2–5 胎，组内每胎都标上 tags: ["identical"]，fathers、race 与 gender 必须一致。角色补充设定写了几组、每组几胎就照写；有两组以上时用 identicalGroup 的不同数字区分各颗受精卵。',
  superfetation: '这次妊娠里要有一颗异期复孕的胎儿：它在母体已经怀孕之后才受精或植入。给它 tags: ["superfetation"] 与 conceivedAtDays（受精或植入当下母体已怀的有效孕日，必须小于目前孕龄），它比同腹其他胎儿发育落后。',
  nested: '这次妊娠里要有一颗孕中孕的胎儿：它长在另一颗胎儿体内。给它 tags: ["nested"]、conceivedAtDays，以及 nestedInIndex＝宿主在 fetuses 阵列里的下标。宿主本身必须是一颗正常胎儿。',
};

/** 勾选转成追加给模型的指示；没勾任何一项时回传空字串 */
export function buildSpecialFetusNotes(request) {
  if (!request || typeof request !== 'object') return '';
  const lines = [];
  const rebirth = String(request.rebirth || '').trim();
  if (rebirth) {
    lines.push('这次妊娠里要有一颗胎内回归的胎儿：' + rebirth + ' 这个人已经回到子宫里成为其中一胎，请把这一胎的 fathers 写成「' + rebirth + '」并标上 tags: ["rebirth"]。');
  }
  const surrogacy = String(request.surrogacy || '').trim();
  if (surrogacy) {
    lines.push('这次妊娠是代孕／托卵：卵来自 ' + surrogacy + '，承载者只提供子宫、不是遗传母亲。请把这一胎的 provider 写成「' + surrogacy + '」。');
  }
  for (const key of Array.isArray(request.hints) ? request.hints : []) {
    if (SPECIAL_FETUS_HINTS[key]) lines.push(SPECIAL_FETUS_HINTS[key]);
  }
  if (lines.length === 0) return '';
  return ['【特殊胎儿来历】使用者已指定以下设定，请务必在 pregnant.fetuses 里实现：']
    .concat(lines.map((line) => '- ' + line))
    .join('\n');
}

/**
 * 初始技能／天赋的规则。技能页与「一次注册」共用，两边才不会走样。
 * fetusSource：'payload' 为技能页（胎儿来自 payload.target_fetuses）；'output' 为一次注册（胎儿是这次输出的 profile.pregnant.fetuses）
 */
function buildSkillRuleLines(options = {}) {
  const skillPrompt = String(options.skillPrompt || '').trim();
  const skillBaselinePrompt = String(options.skillBaselinePrompt || '').trim();
  const inheritedTalentsLocked = Boolean(options.inheritedTalentsLocked);
  const emptyCatalog = Boolean(options.emptyCatalog);
  const hasFetuses = Boolean(options.hasFetuses);
  const fromOutput = options.fetusSource === 'output';
  const fetusGuide = '依父母双方种族与血统、父方与母方的技能／天赋、胎儿对母体的亲和（正亲和较常长成擅长，负亲和较常长成苦手）与剧情判断。'
    + '胎儿还没出生，天赋宜浅：通常 level 在 -2 到 2 之间，除非设定明确，否则不要超过 ±3；不是每一胎都需要天赋。'
    + '规则与 initialTalents 相同：skill 必须能在图鉴或本次 skillDefinitions 中找到。';
  return [
    skillBaselinePrompt
      ? '严格遵守 payload.skill_baseline_prompt：它是本聊天的高优先级技能基准，决定允许辨识与建立的技能类型。即使图鉴已有被基准排除的技能，也不得因此为角色配置、建立或发展该类技能；既有资料无需删除。'
      : '本聊天未设置额外技能基准，按角色资料与技能图鉴谨慎判断。',
    emptyCatalog
      ? '注意：payload.skill_catalog 目前是空的（这是本聊天的第一个角色）。因此 initialSkills 与 initialTalents 用到的每一个技能，都必须由你在本次 skillDefinitions 中完整定义，没有任何既有技能可以复用。'
      : '先查阅 payload.skill_catalog。语义适合的技能必须复用其精确 name 或 id，不得用近义词建立重复技能。',
    emptyCatalog
      ? '每个新定义必须同时提供 name 与明确说明技能范围的 description，缺一不可。'
      : '只有现有图鉴确实无法表达所需技能时，才能放入 skillDefinitions；每个新定义必须同时提供 name 与明确说明技能范围的 description。可另给 body：womb 卵方专属（要有阴道、子宫）、sword 精方专属（要有阴茎）、any 通用（省略即 any）。',
    options.pureSire
      ? '角色的身体决定能有哪些技能：这个人是精方，没有子宫，body 为 womb 的技能会被丢弃。天赋不分身体。'
      : '角色的身体决定能有哪些技能：卵方都有子宫；只有扶她（同名也是精方）才能有 body 为 sword 的技能，其余会被丢弃。天赋不分身体。',
    'initialSkills 与 initialTalents 的 skill 必须使用图鉴中的精确 name/id，或本次 skillDefinitions 中的新技能精确 name。',
    '【天赋同样需要技能作为载体】天赋不是独立的性格标签，而是「对某个技能的先天擅长／苦手」。'
      + '因此 initialTalents 引用的技能若不在 payload.skill_catalog 中，必须先在本次 skillDefinitions 里定义它，否则该天赋会被丢弃。'
      + '若某个先天特质无法对应到一个明确的技能，就不要写成天赋。',
    '技能 level 为 1-10。天赋 level 为 -5 到 5：正数为擅长，负数为苦手，0 为尚未形成。',
    '技能与天赋共用经验曲线 requiredExp(level)=100*level*level；Lv0 形成擅长／苦手 Lv1 均需 100 EXP。',
    inheritedTalentsLocked ? 'payload.existing_skill_setup.talents 是孩子出生后保留的既有天赋，属于固定继承内容。必须参考它们配置技能，不得在 initialTalents 中输出同一技能的不同等级、方向或经验。' : '',
    '没有充分依据的项目不要添加；不得把性格、身体状态或一次性事件滥列为技能。',
    hasFetuses && fromOutput
      ? '【胎儿天赋】若这名角色怀有胎儿，可在 fetusTalents 为胎儿配置先天天赋；fetusIndex 是该胎在你这次输出的 profile.pregnant.fetuses 中的位置（从 0 起算）。' + fetusGuide
      : '',
    hasFetuses && !fromOutput
      ? '【胎儿天赋】payload.target_fetuses 是这名角色腹中目前可见的胎儿（fetusIndex 从 0 起算）。可在 fetusTalents 为胎儿配置先天天赋：' + fetusGuide
        + '某胎若已有 talents，你输出的清单会整份取代它，要保留的请照抄；不想改动的胎儿就不要列出。'
      : '',
    skillPrompt ? '严格参考 payload.initial_skill_prompt 的额外要求。' : '用户没有提供额外要求，请仅依现有角色资料谨慎判断。',
    `输出前请逐条自检：initialSkills、initialTalents${hasFetuses ? '、fetusTalents' : ''} 里的每一个 skill，都必须能在 payload.skill_catalog 或本次 skillDefinitions 中找到完全相同的名称。`
      + '对不上的条目会被系统丢弃，请在输出前补上定义或删掉该条目。',
  ].filter(Boolean);
}

export function buildRegistrySkillSystemPrompt(options = {}) {
  const hasFetuses = Boolean(options.hasFetuses);
  return [
    '你是 AIRP 角色初始技能与天赋配置器。只处理 payload.target_character。',
    '根据角色卡、世界书、最近对话、已注册角色状态及用户提示，生成可供用户确认的初始技能／天赋 JSON。',
    ...buildSkillRuleLines({ ...options, fetusSource: 'payload' }),
    '只输出 JSON，不要输出解释或 Markdown。结构必须是：',
    '{',
    '  "skillDefinitions": [{"name":"string","description":"string"}],',
    '  "initialSkills": [{"skill":"技能精确名称或ID","level":1,"exp":0}],',
    hasFetuses
      ? '  "initialTalents": [{"skill":"技能精确名称或ID","level":0,"exp":0}],'
      : '  "initialTalents": [{"skill":"技能精确名称或ID","level":0,"exp":0}]',
    hasFetuses ? '  "fetusTalents": [{"fetusIndex":0,"talents":[{"skill":"技能精确名称或ID","level":1,"exp":0}]}]' : '',
    '}',
    '没有项目的数组也必须输出为空数组。',
  ].filter(Boolean).join('\n');
}

/** 日记写作规则。日记页与「一次注册」共用 */
export function buildDiaryRuleLines(requestedDate = '') {
  return [
    '只为 payload.target_character 写一篇事后回顾式日记，不得替其他角色写。',
    '结合角色资料、现有状态、最近聊天与既有日记，使用第一人称，保持角色语气与认知边界。',
    '不要把日记写成即时旁白、系统总结或数值清单。',
    '日记是她的内心纪录，不一定是她真的写在本子上的：角色卡或世界书写明她会写日记的，写成日记本；没写或她不是会写日记的人，写成第一人称的心里话。',
    '严格遵守 payload.diary_writing_prompt。',
    requestedDate
      ? 'time 必须使用 payload.requested_diary_date。'
      : 'payload.requested_diary_date 为空时，请依故事上下文自行填写合适的日期标题；不要使用现实系统日期。',
  ];
}

/**
 * 「一次注册」附加在注册提示词后面的段落：同一次请求顺便产出第一篇日记与初始技能／天赋，
 * 省下日记与技能各自再送一次角色卡、世界书与聊天的成本
 */
export function buildRegistryBundlePrompt(options = {}) {
  const includeOutfit = options.includeOutfit === true;
  const includeSkills = options.includeSkills !== false;
  const includeDiary = options.includeDiary !== false;
  const pureSire = options.pureSire === true;
  const parts = [includeOutfit ? '起始着衣' : '', includeDiary ? '第一篇日记' : '', includeSkills ? '初始技能／天赋' : ''].filter(Boolean);
  if (!parts.length) return '';
  return [
    `【附带：${parts.join('、')}】`,
    `这次注册同时要产出这名角色的${parts.join('、')}，放在同一个 JSON 的顶层（与 ${pureSire ? 'age、descriptions' : 'name、profile'} 并列），${parts.length > 1 ? '每一项都必须输出' : '必须输出'}：`,
    includeOutfit ? `"currentOutfit": ${STARTING_OUTFIT_SAMPLE}` : '',
    includeDiary ? '"diary": {"time":"日期标题","content":"日记正文"}' : '',
    includeSkills ? '"skillSetup": {"skillDefinitions":[{"name":"string","description":"string"}],"initialSkills":[{"skill":"技能精确名称或ID","level":1,"exp":0}],"initialTalents":[{"skill":"技能精确名称或ID","level":0,"exp":0}]' + (pureSire ? '}' : ',"fetusTalents":[{"fetusIndex":0,"talents":[{"skill":"技能精确名称或ID","level":1,"exp":0}]}]}') : '',
    ...(includeOutfit ? ['[起始着衣规则]', ...buildStartingOutfitRuleLines(options.outfitPrompt)] : []),
    ...(includeDiary ? [
      '[日记规则]',
      ...buildDiaryRuleLines(options.requestedDate),
      `日记写的是注册当下这名角色的事后回顾，内容必须与你这次输出的${pureSire ? '档案' : ' profile '}一致（${pureSire ? '身体、' : '阶段、怀孕与否、'}${includeOutfit ? '衣着、' : ''}处境）。`,
    ] : []),
    ...(includeSkills ? [
      '[技能／天赋规则]',
      ...buildSkillRuleLines({ ...options, hasFetuses: !pureSire, fetusSource: 'output' }),
      'skillSetup 里没有项目的数组也必须输出为空数组。',
    ] : []),
  ].filter(Boolean).join('\n');
}

// ═══ 四、衣柜 ════════════════════════════════════════════════════

export const DEFAULT_WARDROBE_PREP_PROMPT = [
  '请根据角色卡、世界书、最近对话与已注册状态，为指定角色补充少量可重复使用的衣柜项目 JSON。不要重建整个衣柜。',
  'main 是一套完整的基础衣着，同时只有一套；可用 parts 列出上衣、下装等组成。accessory 是可叠加配件。',
  'main 使用 fitProfile：masking 只能为 very_low/low/medium/high，capacity 只能为 tight/fitted/stretch/loose，warmth 只能为 light/normal/warm，access 只能为 hard/normal/easy。',
  'accessory 使用 category：underwear/outerwear/waist/footwear/headwear/ornament/other；effects 最多两项，可选 masking/capacity/warmth/access 后缀 _up 或 _down。',
  'note 只写稳定外观与来源，不写当前穿着反应、怀孕变化或感受。返回 items 数组，不需要手填数值分数。',
].join('\n');

// 示例里的档位写成可选项而不是具体值：写具体值时模型常原样照抄，孕妇装也被存成 fitted
const STARTING_OUTFIT_SAMPLE = '{"nude":false,"main":{"name":"string","note":"string","parts":[],"fitProfile":{"masking":"very_low|low|medium|high","capacity":"tight|fitted|stretch|loose","warmth":"light|normal|warm","access":"hard|normal|easy"}},"accessories":[{"name":"string","note":"string","category":"underwear|outerwear|waist|footwear|headwear|ornament|other","effects":[]}],"wearState":"整齐"}';

/** 衣物四维档位要跟文字描述对得上：新增衣物的三个流程与 tracker 共用 */
export const WARDROBE_FIT_CONSISTENCY_RULE = 'fitProfile 必须与 name、note 的描述一致，逐项判断，不要照抄示例：写明宽松、宽大、孕妇装、罩衫的 capacity 用 stretch 或 loose，修身、紧身、孕前旧衣用 fitted 或 tight；薄纱、背心、泳衣的 warmth 用 light，毛衣、大衣、厚袍用 warm；绑带多、扣子多、要整件脱的 access 用 hard，开襟、好掀好解的用 easy；长款、宽摆能遮住腹部的 masking 用 medium 以上。';

export function buildWardrobePrepSystemPrompt(settings, options = {}) {
  const userPrompt = String(options.wardrobePrepPrompt || settings?.wardrobePrepPrompt || '').trim();
  return [
    '你是 AIRP 角色备装器。代入 payload.target_character 的身份、处境与身体状态（payload.existing_state），按用户要求整理她的长期衣柜：补充衣物，必要时汰换穿不下或不再适合的衣物。不改变当前穿着。',
    '根据用户要求选择最必要的项目；用户明确列出要补的项目时只补那些，未指定数量时一般补充 2-4 项，避免为每个角色创建庞大专属衣柜。',
    '只有用户要求整理、汰换、丢掉不合身衣物时才输出 remove。判断依据是 payload.existing_wardrobe 里衣物的 fitProfile 与角色现况：例如孕中后期 capacity=tight／fitted 的修身衣物通常穿不下，天冷时 warmth=light 的衣物不够保暖。',
    'remove 只能引用 payload.existing_wardrobe 里既有衣物的 id，并写出 reason；不得丢掉 payload.existing_outfit 正在穿的衣物，也不得引用 id=0。',
    '只输出 JSON，不要输出额外解释。',
    'JSON 顶层结构必须是：{"items": [...], "remove": [{"id": 1, "reason": "string"}]}。没有要新增或丢掉的就给空数组。',
    'main 是完整基础套装，可附 parts，并使用 fitProfile 档位。accessory 使用 category 与最多两项 effects。',
    'fitProfile：masking=very_low/low/medium/high，capacity=tight/fitted/stretch/loose，warmth=light/normal/warm，access=hard/normal/easy。',
    WARDROBE_FIT_CONSISTENCY_RULE,
    'category：underwear/outerwear/waist/footwear/headwear/ornament/other。effects：masking/capacity/warmth/access 加 _up 或 _down。',
    'note 只写稳定外观与来源，不写当前反应或怀孕变化。不要输出数值四维。',
    '[用户备装要求]',
    userPrompt || '无',
  ].join('\n');
}

/** 起始着衣的规则：单独生成与一次注册共用 */
function buildStartingOutfitRuleLines(outfitPrompt = '') {
  return [
    'currentOutfit 是这名角色此刻身上的起始着衣：一套完整基础衣着 main 加上正在穿戴的配件 accessories，不要顺便生成整个衣柜。',
    '依角色卡、世界观与当下处境设计穿着，包括它合不合身：例如已显怀的孕妇仍硬穿孕前的修身衣服时，fitProfile 如实填这件衣服原本的档位（capacity=tight 等），系统会依孕期自动算出它被撑紧的程度；穿着的当下状态写进 wearState。',
    'main 使用 name/note/parts/fitProfile。fitProfile 档位：masking=very_low/low/medium/high，capacity=tight/fitted/stretch/loose，warmth=light/normal/warm，access=hard/normal/easy。',
    WARDROBE_FIT_CONSISTENCY_RULE,
    'accessories 的 category 为 underwear/outerwear/waist/footwear/headwear/ornament/other，effects 最多两项，使用 masking/capacity/warmth/access 加 _up 或 _down（例如丝袜、孕妇托腹带、外套）。',
    'category 只是分类标签，不是清单：只列有特色、会被描写到，或会影响藏肚／容身／保暖／掀解的配件，通常 0～3 件；普通内衣、袜子等没有特色的不必列。',
    'note 只写颜色、材质、版型、长短、图案与来源等稳定外观，不写角色感受、怀孕反应或衣物当下状态。',
    'wearState 是 12 字内的穿着状态标签，例如 整齐、扣子绷紧、衣衫不整。',
    '明确全裸时填 nude=true，此时不列 main 与 accessories。',
    outfitPrompt ? '严格遵守 payload.outfit_prompt 的起始着衣细则。' : '',
  ].filter(Boolean);
}

export function buildStartingOutfitSystemPrompt(options = {}) {
  return [
    '你是 AIRP 角色起始着衣设计器。只为 payload.target_character 决定此刻身上穿着什么，参考 payload.existing_state 的阶段、孕程与描述。',
    ...buildStartingOutfitRuleLines(options.outfitPrompt),
    '只输出 JSON，不要输出额外解释。',
    `JSON 顶层结构必须是：{"currentOutfit": ${STARTING_OUTFIT_SAMPLE}}`,
  ].join('\n');
}

// ═══ 五、描述范本与日记写作的预设 ════════════════════════════════

export const DEFAULT_REGISTRY_DESCRIPTION_GUIDES = Object.freeze({
  normalDescription: `
  *状态|角色的总体状态，基于活力/性欲/情压/宫压以及生心理需求
  *表情|角色的面部表情，顯現情緒
  *行动|角色正在执行的动作与身体姿势
  胸部|可包含胸部的大小(罩杯)与触感，乳头的形状与色泽，行动的晃动幅度；孕后的变化及泌乳叙述
  腹部|可包含腹部的大小与触感，肚脐的状态，腹部传出的声音；泄意的影响；孕后的变化及胎动的状态
  私处|可包含阴蒂与阴道的形状与色泽，是否有阴毛，流出分泌物；性交插入时的状态
  后庭|可包含肛门的状态，饮食消化的叙述，泄意的影响；性交插入时的状态
  {如果角色不是人类，可加上人外特征，如精灵耳或狐狸尾等}
  {如果角色兼具男性性器（扶她），可加上性器字段}`,
  // 1.7.5：孕液、破膜、宫颈封闭度与供养器官已系统数值化；供养与风险改写感官质地、人外特征与剧情脉络，不另写数值状态
  pregnantDescription: `
  供养|子宫内壁、供养源与孕液的感官细节与人外特征（质地、温感、色泽、气味、混入物等）；液量多少、破膜、封口松紧与供养好坏以系统为准，不另写状态
  *动作|胎儿当下的动作与胎动，各胎偏好的动法，多胎之间的互动
  *反应|胎儿对外界刺激与母亲举动的反应、当下的心情，以及胎内的整体氛围
  风险|本次妊娠的特殊体质、剧情衍生隐患与需留意的异常线索；具体发育、健康、宫颈与供养异常以系统为准，不自行诊断
  护理|角色对产前护理采取的行动，包含是否产检、遵照医嘱`,
  // 字段名前加 * 代表即时状态：每轮追踪都提醒模型「变了就改」。卵方所有字段照旧一天没更新就点名；
  // 精方（1.2.0）只点名带 * 的字段
  sireDescription: `
  外貌|稳定的外貌与身分：体格、发色、疤痕、龙角或尾巴等人外特征；剧情揭晓真名或真实身分时更新
  性器|阴茎（或种族的等效器官）的形状、颜色与特征（龟头、青筋、种族特有的结或倒刺等）与勃起状态；大小与档案的剑（sword：偏大、硕大、偏小、短小，没写为与体型相称）一致，写相对体格的观感，不写尺寸数字
  *行动|正在执行的动作与身体姿势，以及当下的情绪`,
});

// 1.2.4 以前的精方预设（性器栏还要模型自己定大小）：没改过就换成新预设
export const LEGACY_SIRE_DESCRIPTION_GUIDE = `
  外貌|稳定的外貌与身分：体格、发色、疤痕、龙角或尾巴等人外特征；剧情揭晓真名或真实身分时更新
  性器|阴茎（或种族的等效器官）的大小、形状与特征
  *行动|正在执行的动作与身体姿势，以及当下的情绪`;

// 1.6.7 以前的卵方预设（仍含「症状」一栏）：症状改由独立系统追踪，没改过就换成新预设
export const LEGACY_NORMAL_DESCRIPTION_GUIDE_WITH_SYMPTOMS = `
  *状态|角色的总体状态，基于活力/性欲/情压/宫压以及生心理需求
  *表情|角色的面部表情，顯現情緒
  *行动|角色正在执行的动作与身体姿势
  胸部|可包含胸部的大小(罩杯)与触感，乳头的形状与色泽，行动的晃动幅度；孕后的变化及泌乳叙述
  腹部|可包含腹部的大小与触感，肚脐的状态，腹部传出的声音；泄意的影响；孕后的变化及胎动的状态
  私处|可包含阴蒂与阴道的形状与色泽，是否有阴毛，流出分泌物；性交插入时的状态
  后庭|可包含肛门的状态，饮食消化的叙述，泄意的影响；性交插入时的状态
  症状|月经、妊娠、分娩于角色上的影响
  {如果角色不是人类，可加上人外特征，如精灵耳或狐狸尾等}
  {如果角色兼具男性性器（扶她），可加上性器字段}`;

// 1.2.0 以前的卵方预设（状态、表情、行动没有 *）：设定里存的还是这份就换成新预设，改过的不动
export const LEGACY_NORMAL_DESCRIPTION_GUIDE = LEGACY_NORMAL_DESCRIPTION_GUIDE_WITH_SYMPTOMS
  .replace('*状态|', '状态|')
  .replace('*表情|', '表情|')
  .replace('*行动|', '行动|');

// 1.2.0–1.7.4 的孕态预设（五栏，仍由文字写羊水／宫颈状态与健康评估）：没改过就换成 1.7.5 新预设
export const LEGACY_PREGNANT_DESCRIPTION_GUIDE_V12 = `
  供养|子宫、宫颈、胎盘与脐带（或卵黄等其他供养源）的样子与触感，羊膜与羊水的状态
  *动作|胎儿当下的动作与胎动，各胎偏好的动法，多胎之间的互动
  *反应|胎儿对外界刺激与母亲举动的反应、当下的心情，以及胎内的整体氛围
  风险|胎儿的发育与健康，角色妊娠的特性、并发症与风险评估
  护理|角色对产前护理采取的行动，包含是否产检、遵照医嘱`;

// 1.2.0 以前的孕态预设（七栏）：同样只在没改过时换成新预设
export const LEGACY_PREGNANT_DESCRIPTION_GUIDE = `
  供养|子宫、宫颈、胎盘(卵黄或其他供养源)的状态描述
  羊水|羊膜、羊水量与杂质的综合状态描述
  胎况|胎位、大小、健康状况等
  动作|胎儿的动作种类、胎动情况、多胎互动等
  反应|对外界刺激反应、心情、空间感知、对角色行为反应与亲和度
  风险|角色妊娠的特性、并发症及风险评估
  护理|角色对产前护理采取的行动，包含是否产检、遵照医嘱`;

export const DEFAULT_DIARY_WRITING_PROMPT = `
日期訂為角色登場的前一天，内容一两段、约 100–150 字，挑当天最在意的事写身体感受、自我解释或情绪，用角色自己的口吻收尾；可以有停顿、遮掩、否认、矛盾与记忆偏差。不要写成长篇。`.trim();

/** 1.5.1 以前的预设（「至少三段」，每篇都偏长）；设定里还是这段原文的照新预设换掉，改过的不动 */
export const LEGACY_DIARY_WRITING_PROMPT = `
日期訂為角色登場的前一天，内容通常至少三段，围绕当天事件、身体感受、自我解释、情绪反刍与角色式收尾展开；可以有停顿、遮掩、否认、矛盾与记忆偏差。`.trim();

/** 主线每个角色只送最近几篇日记：够它接上她这几天的心境就好，追踪照设定的篇数送 */
export const MAINFLOW_DIARY_LIMIT = 2;

// ═══ 六、纪录摘要整理 ════════════════════════════════════════════

/**
 * 胎儿事件堆与认知纪录超过保存上限时，最旧的几条并进摘要；追踪结束时另发一次请求，
 * 把这些条目连同旧要点改写成新要点（见 record_notes.js）。机械摘要只有次数与日期，
 * 像「胎盘偏低、不可提重物」「已确认怀了双胞胎」这类仍然有效的内容要靠这里留下来。
 */
export function buildRecordNotesSystemPrompt({ maxChars = 300 } = {}) {
  return [
    '你是 AIRP 角色纪录整理器。payload.target_character 的纪录超过保存上限，最旧的几条要并进摘要：把 previous_notes（先前的要点）与 folded（这次并进去的条目）整理成一段新的要点，之后追踪只看得到这段要点与次数统计，看不到原文。',
    '只输出 JSON：{"fetal_event_notes":"…","cognition_notes":"…","birth_logs":[{"child_index":0,"log":"…"}]}；payload 里没有的那一项省略。',
    '以 previous_notes 为底改写：其中仍然有效的内容不要丢；新条目推翻旧内容时以新的为准。只用 payload 里有的内容，不补充、不推测。',
    `每一项不超过 ${maxChars} 字，用简短的陈述句，不分点、不加标题。`,
    '',
    '[胎儿事件 fetal_events]',
    '- folded 每条有 time、kind（类别）、change（程度）、target（第几胎／全部）、content。这是客观发生过的事。',
    '- 写成这次妊娠仍然有用的要点：诊察结论与医嘱、持续中的祝福或诅咒、还没好的伤病、哪一胎较弱或较小、最严重的几次伤害。一次性且已经过去的小事（喝了一碗汤、睡了午觉）并成一句或省略。',
    '- 胎儿照 target 的写法指认，不要自己编号；不写健康数值。',
    '',
    '[认知纪录 cognition]',
    '- 这是角色本人跨周期永久滚动的主观认知历史，也就是她相信什么，可能与事实不同。folded 每条有 time、method（得知方式）、content。',
    '- 严格隔离来源：只读取同一角色的 cognition 段落（previous_notes 与 folded）整理，严禁根据胎儿事件（fetal_events）、出生记录（birth_logs）、GM 旁白或其他角色的记录来补写、纠正或推断认知。',
    '- 按主题写她目前的信念与已封存的过往认知：知不知道自己怀孕、知不知道自己正在分娩、几胎、孩子的父亲、孕期与预产期、身体状况与医嘱等；同一主题以最新的为准，被推翻或已知结束的旧想法一句带过（曾以为……，后来……）。',
    '- 照她的理解写，错的也照错的写，不要从真相或检查对照更正成事实；写明来源（自己察觉、猜测、被告知、检测、诊察）。',
    '',
    '[孩子的孕期经历 birth_logs]',
    '- 每项是一个刚出生的孩子，draft 是系统拼出的固定格式（妊娠要点、跟这一胎有关的事件、分娩经过）。',
    '- 改写成一段通顺的孕期经历，照时间顺序，从这个孩子的角度看（例如「在母亲腹中时……」），保留最重要的几件事与分娩经过；只用 draft 里有的内容，不补充、不推测，不写健康以外的数值。',
    '- 回传 child_index 与 log，child_index 照 payload 原样。',
  ].join('\n');
}

/** 症状风味命名（1.6.7）：追踪后另发一次请求，给新症状写一句「长什么样」；孕期症状另照胎儿的种族 */
export function buildSymptomFlavorSystemPrompt({ maxChars = 40 } = {}) {
  return [
    '你是 AIRP 症状命名器。负责两件事（看 payload 有哪些栏位就给哪些）：',
    '1) payload.symptoms（若有）：pms: 开头的是经前症状，boon: 开头的是孕期增益（好的变化，写成舒服、安稳、有余裕，不要写成不适；boon:halo 不点名、不写孩子的父亲是谁），其余是孕期／产后症状。系统已经决定每项症状的作用（plain），你只决定它在她身上长什么样，填进 JSON 的 "names":{"编号":"一句"}。',
    '2) payload.somatic_band_need（若有）：为她当前阶段自由拟定 count（通常 3）项「纯体感、不改代谢数值」的原生躯体症状，填进 JSON 的 "somatic_pool":[{"title":"短名","desc":"一句体感","icon":"图标键"}]。不要硬套人类解剖学（史莱姆没有小腿抽筋、宝石人没有耻骨痛、电子幽灵没有水肿）：直接照她这一族（与衍生、胎儿种族、世界观、当前阶段）真实会有的生理／材质／超凡反应来写，三项彼此不重复。孕期可以挑一项写她这一族式的怪口味、想喝怪东西或胀气（例：宝石人馋矿砂、人鱼想灌浓盐水）。',
    '只输出 JSON：{"names":{...},"somatic_pool":[...]}（没有对应栏位可省略该键）。',
    '先看她是谁：race、race_intro（种族短叙述）、derived_type 与 derived_intro（衍生类型）、appearance（她本人的设定），以及 world_baseline（这个世界的基准设定）。',
    '- 非人类：从这一族最有辨识度的特点写进症状：魔力、元素、灵力、特殊器官、鳞羽角尾、植物或矿物的身体、算力与投影、与自然或星辰的连结等。例：龙族孕吐写成「喉头发烫、吐出火星，看到肉就反胃」；精灵孕吐写成「体内魔力被往里牵，施法时指尖的光散掉，闻到甜味就反胃」；宝石人孕晚躯体症状可写成 title「晶面起雾」、desc「腹侧晶体表面蒙上细密白雾，受压处微微发颤」、icon「shell」。人类那层感受可以留着当底，但要让人一看就知道是这一族。',
    '- 人类：先看世界基准与她的设定里有没有魔力、信仰、灵力、改造或别的非日常的东西，有就照它写（例：会魔法的人类孕吐写成「一施法就反胃，咒文念到一半要停下来干呕」）；都没有就写成她这个人的样子，具体到习惯、口味、时间与小动作，不要写成教科书症状（例：嘴馋写成「半夜翻柜子找辣条，吃完又想喝冰的」）。',
    '孕期与产后症状另看 stage（当前阶段）与 stage_hint（这一阶段的体感重点），让表现贴合当下阶段：孕早／假孕偏向荷尔蒙敏感与害喜，孕晚／临产偏向大肚子压迫顶胃、压膀胱与吃重，逾期／延产偏向超期滞留的沉重紧绷，产后恢复偏向产后宫缩、泌乳与虚弱，不要拿错阶段的写法。',
    'stage_hint 与 plain 是照人体写的，只取轻重与作用：race_intro 或 appearance 写明她没有的器官或构造（骨骼、骨盆、胃、膀胱、乳房等），换成她这一族相应的部位与感受（例：没有骨骼的写成身体撑不住形、往下淌；没有乳房的写成分泌养分的地方发胀）；没写明没有的照常可用。',
    'embryo_types（若有）是这一胎实际的胚型，只用来决定体感（蛋是硬的、沉的，活胎时有起伏顶撞，不定型会聚散牵引）；她未必知道自己怀着什么，写身体的感受就好，不要直接点出「怀的是蛋」「胎儿」。',
    '孕期症状另看 fetus_races（这一胎的种族）与 fetus_race_intro：胎儿是别的种族时，写成那一族的胎在她身上造成的反应（例：人类怀了龙胎，孕吐写成「胃里发烫，打嗝带着硫磺味」；精灵怀了人类的胎，可以写成魔力被一个不会魔法的小东西吸走）。胎儿与她同族就照她这一族写。经前与产后症状只看她自己，不看胎儿。',
    'somatic_pool 的 icon 必须严格从 payload.somatic_band_need.icon_choices 里挑一个：pain(痛/抽紧)、pressure(坠重/压迫)、breath(气喘/换气)、dizzy(晕眩/失衡)、weak(虚软/疲乏)、fluid(水肿/盗汗/黏液/晕墨)、shell(鳞羽角尾/甲壳/晶裂/外装)、spore(花粉/孢子/根芽/结茧)、heat(发热/火星/过热)、cold(发寒/结霜/僵硬)、shock(雷电/静电/痉挛)、glow(发光/畏光/投影闪烁)、magic(魔力/灵气/神力紊乱)、curse(死气/怨念/契约反噬)、signal(算力卡顿/杂讯/蜂群共鸣)、sense(嗅听/信息素/感官过敏)、instinct(筑巢/囤物/躁动/变形不稳)。',
    `names 的每一句与 somatic_pool 的每一条 desc 不超过 ${maxChars} 字，title 为 2～6 字短名（不超过 12 字），不写数字、不加引号与标点以外的符号；names 不改 plain 原本的作用。`,
    'couvade: 开头的是伴孕反应：她／他没有因此怀孕，只是跟着伴侣起了反应。照本人的种族与身体写（不要写成有胎儿、子宫或胎动，除非 plain 里有），不提伴侣是谁。',
    'already_named 是她当前阶段已经有的命名，previous_band_flavors（若有）是她在上一阶段的旧写法：新的写法跟它们保持同一套身体逻辑，但随新阶段自然演进，不要矛盾，也不要重复同一个意象。',
  ].join('\n');
}
