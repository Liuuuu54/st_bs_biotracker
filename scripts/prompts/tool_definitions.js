// 送给模型的工具说明集中在这里：追踪工具（TOOL_DEFINITIONS），以及原生工具调用时附加的
// 检查清单、备装、起始着衣三个提交工具与它们的使用说明。
// 这里只放「模型看到什么」；工具的执行逻辑在 tools.js，原生工具的转换与解析在 native_tools.js。
import { PREGNANCY_BELIEFS } from '../cognition.js';
import { FETAL_EVENT_CHANGES, FETAL_EVENT_TOOL_KINDS } from '../fetal_health.js';
import { MOOD_CONSTANT_AXES, MOOD_PARENTAL_AXES, MOOD_PREGNANCY_AXES } from '../mood_axes.js';
import { CARE_DEGREES, CARE_OPERATION_KEYS, CARE_TARGETS } from '../reproductive_care.js';

/** 八意的分级（1.5.4）：加减同一种写法 */
const GRADES = Object.freeze(['slight_increase', 'significant_increase', 'severe_increase', 'slight_decrease', 'significant_decrease', 'severe_decrease']);

// ── 追踪工具 ─────────────────────────────────────────

/** 卵方、精方共用的工具（1.8.3）：指名的写法 */
const PERSON_TARGET_TEXT = '卵方用 female、纯精方用 male 指名，二选一。';
const PERSON_TARGET = Object.freeze({ female: { type: 'string' }, male: { type: 'string', description: '已建档的精方；与 female 二选一' } });

/** 繁育心情（1.8.3）：没有人开着时由 tracker.js 整段拿掉 */
export const MOOD_OWN_TEXT = '也记角色对生殖、性与养育的心境转变（附 psychology）。';
export const MOOD_PARENTAL_TEXT = 'subject 那一胎的亲职心情也在这里记：只有当事人自认是孩子的亲人、被对方指认、自己认领或约好共同抚养时才给 psychology 的亲职轴，第一次要附 parentalBasis；只知道对方怀孕不算。';
const MOOD_CHANGE_SCHEMA = Object.freeze({ anyOf: [{ type: 'string', enum: [...FETAL_EVENT_CHANGES] }, { type: 'number', minimum: 0, maximum: 100 }] });
const listMoodAxes = (axes) => Object.entries(axes).map(([key, { label, low, high }]) => `${key} ${label}（0 ${low}～100 ${high}）`).join('、');

/** 生殖干预（1.5.3）每种效果给模型的说明；工具只送开放的那几种 */
export const REPRO_EFFECT_TOOL_TEXT = Object.freeze({
  phase: 'phase 切换月经相关阶段（stage 只接受卵泡期、排卵期、黄体期、月经期、乏情期、产后恢复；外力催经、封印进乏情，或正文写她来月经了而状态不符时对齐；已有胎儿或受精进行中、真妊娠、回归期、产兆前驱、产程时会被拒绝）',
  emergency: 'emergency 事后避孕（仅着床前、处理服药前已有的接触；越晚越差、着床后无效；服药不等于成功，结果由系统结算，下一次叙事才提示）',
  pill: 'pill 避孕药（女方抑制排卵；男方每次射精照可靠度让精液失去活性；可靠度照名录，不看强度）',
  regulate: 'regulate 调经（这一轮起周期规律）',
  ovulation: 'ovulation 促排卵（下一次排卵多排卵，strong 在卵泡期时直接催到排卵期）',
  fertility: 'fertility 助孕（女方受孕难度降低、这一轮卵子品质提高：更容易受精、着床更稳、胎儿起点更好，只在着床前有意义，保胎不是这个工具，走 bsFetalEvent；男方是强精：当下精子品质提高、剑暂时变大）',
  aphrodisiac: 'aphrodisiac 催情（女方对刺激更敏感：药效期间你用 bsUpdateCharacterStatus 加的性欲被放大、减的被压住，交合的契合也累积得更多；男方马上补满精液、禁欲重算。不会自己加性欲，剧情写到她被撩起来照样用工具加）',
  twinning: 'twinning 促分裂（同卵多胞胎机率提高；副作用：药效期间着床的同卵较常共用胎盘、羊膜囊）',
  chimera: 'chimera 促嵌合（同一次受孕的胚胎融合成嵌合体的机率提高，要先有两颗以上胚胎，常配促排卵；嵌合体还能再跟其他胚胎融合，最多 5 颗合成一个，越往上越难；副作用：药效期间着床的胎盘容易长得偏低，低置、前置变多）',
  ovumBond: 'ovumBond 融卵（百合妊娠：吃药的卵方暂时能像精方一样「射」——用 bsAddSperm、male 填她的名字，射出的爱液带着她的一颗卵，能让另一位卵方怀上两人的女儿；她排卵后有几颗卵就能让人怀几次，没卵就射不出）',
  amnion: 'amnion 保胎（孕期中羊膜每天修复一点、受宫压与排斥的磨损减轻，胎盘老化变慢、完整度每天修一点，宫颈软化变慢（已软化的不会回升），发动时钟放慢；只撑到 42 周，防早产不是延产；第一至第三产程不可新增或续用保胎效果，仍可停药）',
  cleanse: 'cleanse 解药（一次清掉身上所有生效中的药：解毒奶、净化术之类；强度不影响）',
  abortifacient: 'abortifacient 堕胎（作用在已着床、还没发动的妊娠：每一胎各自掷成败，孕期越后越难；没流掉的胎儿照样受伤，她多半以为已经流掉了。剧情写她吃了就照样调用，看起来没怀孕也一样，系统另有她不知道的部分要结算。结果由系统结算）',
  gain: 'gain 增重（日常用药：药效期间每天慢慢长肉；怀孕时照她的体质分给胎儿，偏养宝的大半让胎儿长大，孕肚与生产难度跟着变）',
  lose: 'lose 减重（日常用药：药效期间每天慢慢掉肉；怀孕时胎儿也跟着少长，偏养母的胎儿掉得多。她不知道自己怀孕也照样调用，胎儿那份由系统结算）',
  induce: 'induce 催产（孕晚期起：每次先让宫颈软化，再照强度、离足月多远与宫颈软化程度掷会不会发动，成了就进入产兆前驱，未足月就是早产；没成只是宫缩几阵又停，宫颈仍会软一些，可再用。已在产兆前驱或第一、二产程用＝加强宫缩，宫缩变强也更痛。结果由系统结算）',
});

export function describeReproductiveInterventionTool(allowed = Object.keys(REPRO_EFFECT_TOOL_TEXT), pseudoEnabled = true) {
  const keys = allowed.filter((key) => REPRO_EFFECT_TOOL_TEXT[key]);
  const lasting = keys.filter((key) => !['phase', 'emergency', 'abortifacient', 'induce'].includes(key));
  return '生殖干预：剧情里吃了药、用了法术或外力改变生殖状态，或照正文对齐月经阶段时调用。只有世界观里存在、剧情确实使用了才调用，不得引入世界观没有的药或手段。'
    + '药不分男女：female 填谁吃的药，可以是已注册的卵方，也可以是精方档案的名字；避孕、助孕、催情对男方也有作用，其他效果只作用在女方，扶她两侧都套。'
    + 'stop=true 是停药：剧情写到她停了某种药，drug 填药名（或 effect 填效果）就提早结束那一笔；不算药，随时可用。'
    + 'payload.drug_catalog 有列药时，drug 只能填名录里的药名，效果照名录（不必再给 effect）；直接切换阶段不受名录限制。其他效果只在名录为空时直接给 effect。药对她有没有效看体质，由系统结算：回传写没有作用时，照她觉得没什么起色写，不要重复调用。'
    + `\neffect：${keys.map((key) => REPRO_EFFECT_TOOL_TEXT[key]).join('；')}。`
    + (keys.includes('phase') && pseudoEnabled ? '剧情明确导致强制假孕时用 effect=phase、stage=假孕期，days 填 1～84 整天（默认 84，不填 hours），重复调用会重新计时。仅怀疑怀孕或伴孕不调用。' : '')
    + (keys.includes('phase') ? '结束已有假孕用 effect=phase、stage=月经期。' : '')
    + '\nstrength：light、normal、strong（省略为 normal）。'
    + (lasting.length ? `${lasting.join('、')} 生效到期为止（days 或 hours 是持续时间，省略照名录或预设），其余立即结算、不留在身上。` : '全部立即结算、不留在身上。');
}

const PHYSIOLOGY_TOOL_TEXT = Object.freeze({
  state: 'state 记身体步调的具名状态，需 content（剧情、世界观或设定的依据）与 state：同名就是修改，clear=true 解除；只因怀孕、疲倦、需求高或入夜不算依据，玩家设定的状态不能改。',
  derived: 'derived 记血脉／衍生类型的转化（被初拥、觉醒、被净化、改宗、修炼突破、改造…），只在剧情明确写到时用，一般变强不用；female 也可以是已注册的精方（只改他的档案，不会排斥）：需 derivedType 与 content（一句白描写怎么转化的），转化者是人时给 partner（不必是同一种衍生）；要花时间的给 hours，先调用本工具再用 bsPassedTime 推进（转化花了半天＝hours=12 再推进 12 小时），不要先推进时间再记成瞬间转化；只推进剧情里真的过去的时间，正文只说「要花一整天」、这一轮还没过完就不推进。同一大类只换子项（突破、改宗）只记经历、不影响怀孕；怀孕中换成另一大类或去掉衍生会引起血脉排斥：胎儿健康持续下降，熬不过的那一胎会流掉，由系统结算，不要再用 bsFetalEvent 记这份伤害（之后的安抚、安胎药照常记）。回归期、产兆前驱与产程中不能转化。',
  body: 'body 记身体转化（性转），照有没有子宫、有没有阴茎，不照性别：gainSword 卵方长出阴茎（变扶她）、loseSword 扶她失去阴茎、gainWomb 只有精方档的人长出子宫、loseWomb 扶她失去子宫（怀孕、回归期、产兆前驱、产程、产后恢复期不能）；只剩一样时不能再失去它，完全变男是先 gainSword 再 loseWomb；精方完全变女是先 gainWomb 再 loseSword，失去阴茎后外口回到种族的样子。同一次可附转化后的体格目标值（physique、frame、bodySize、build、muscle、bust、hip，写变成多少，不是增减），不受季度限制；器官没变、只有体格变了就省略 body。器官与体格互相独立，没写到的体格不要跟着改。同样可给 hours、partner。只是性别认同或打扮变了的不用它，只改描述。',
  fetus: 'fetus 改腹中那一胎的性别，给 fetusIndex 与 gender（法术、丹药、祝福等剧情明确写到才用），不动母体与其他胎；content 写怎么改变的；注卵、植入本身不会改变性别。',
});
/** bsPhysiology 的说明；关掉衍生转化或身体转化（含胎儿性转）时连说明一起拿掉 */
export function describePhysiologyTool({ derived = true, body = true } = {}) {
  return '记录剧情、世界观或设定明确写到的身体改变，一次一种，female、action、time、content 必填，content 一句白描写依据。各 action 参数互斥。'
    + PHYSIOLOGY_TOOL_TEXT.state + (derived ? PHYSIOLOGY_TOOL_TEXT.derived : '') + (body ? PHYSIOLOGY_TOOL_TEXT.body + PHYSIOLOGY_TOOL_TEXT.fetus : '');
}

export const TOOL_DEFINITIONS = Object.freeze([
  {
    name: 'bsPassedTime',
    description: '推进当前聊天中所有已注册角色的时间（不是单一角色）。会处理月经阶段、受精着床、孕期推进、产兆前驱、第一至第三产程、产后恢复，以及最近性行为计时。'
      + '各单位可同时给，会相加（如 day:1 与 hour:12 等于 1.5 天）。只能往前推：不给任何单位、或给负数都会被拒绝，时间无法倒退。',
    input_schema: {
      type: 'object',
      properties: {
        minute: { type: 'integer' },
        hour: { type: 'integer' },
        day: { type: 'integer' },
        week: { type: 'integer' },
        month: { type: 'integer' },
        year: { type: 'integer' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'bsWriteDiary',
    description: '为单一角色追加一条主观日记，'
      + PERSON_TARGET_TEXT
      + '写法见 [diary]。time 是日期标题（故事内日期、年月日、某日/第几天），不是具体钟点；每个故事日（24 小时）最多一篇，当天写过就不再调用。content 是事后写下的日记，不是即时心声或旁白，约 100–150 字。角色不在场也可以写。',
    input_schema: {
      type: 'object',
      properties: {
        ...PERSON_TARGET,
        time: { type: 'string' },
        content: { type: 'string' },
      },
      required: ['time', 'content'],
      additionalProperties: false,
    },
  },
  {
    name: 'bsUpdateCharacterStatus',
    description: '对单一角色的活力、情压、性欲、宫压做增减更新，' + PERSON_TARGET_TEXT + '纯精方没有宫压，不要给 uterinePressure。会联动代谢累积、高潮排卵、羊膜耐久警告等状态。'
      + '剧情中角色确实达到高潮时传 options.orgasm=true：系统把性欲推到上限、结算高潮排卵（每周期有冷却，按当下活力排出），之后性欲归零；同一段性事里多次高潮只传一次。不要用减少 libido 代替高潮。精方射精用 bsAddSperm 记，它不等于高潮、也不动活力与情压，真的高潮了另用本工具。'
      + '四个数值传入的都是「变化量(delta)」而不是目标值：当前 vitality=80 传 -10 会变成 70，不是设为 -10。'
      + 'options.envHeat 记角色身边的冷热（cool 冷、mild 适中、hot 热，season 改回跟季节），只到当天故事午夜；剧情写明进出冷热不同的地方才给，可以单独给。'
      + '结果会被夹在该角色的上限内，上限随其 vitalityLevel／psyStressLevel 与妊娠状态而不同，可从状态里的等级文字判断，不必自行计算。',
    input_schema: {
      type: 'object',
      properties: {
        female: { type: 'string' },
        male: { type: 'string' },
        options: {
          type: 'object',
          properties: {
            vitality: { type: 'integer' },
            libido: { type: 'integer' },
            uterinePressure: { type: 'integer' },
            psyStress: { type: 'integer' },
            orgasm: { type: 'boolean' },
            envHeat: { type: 'string', enum: ['cool', 'mild', 'hot', 'season'] },
          },
          additionalProperties: false,
        },
      },
      required: ['options'],
      additionalProperties: false,
    },
  },
  {
    name: 'bsAddWardrobeItem',
    description: '向单一角色的长期衣柜添加或更新衣物，无需先准备衣柜。' + PERSON_TARGET_TEXT + 'main 是一套完整基础衣着，可用 parts 列出组成，fitProfile 写藏肚、容身、保暖、掀解四项档位。accessory 使用 category，effects 最多两项。新增可省略 id；更新传整数 id 或准确名称。以 id 或名称引用正在穿的临时衣物时，会把它转为长期衣物（id 与穿着不变），用于借来的衣服被送下等情况。note 只写稳定外观与来源。maternity=true 只给专为巨大孕肚设计的特制品（孕肚托、魔法伸缩布料、特制孕妇装等）：穿着任一件时，这套衣着藏肚与容身的上限由 10 放宽到 15，叠得够高才压得住爆表的孕肚；一般孕妇装不要标。',
    input_schema: {
      type: 'object',
      properties: {
        ...PERSON_TARGET,
        item: {
          type: 'object',
          properties: {
            id: { type: 'integer', minimum: 1 },
            name: { type: 'string' },
            note: { type: 'string' },
            slot: { type: 'string', enum: ['main', 'accessory'] },
            parts: { type: 'array', items: { type: 'string' } },
            fitProfile: {
              type: 'object',
              properties: {
                masking: { type: 'string', enum: ['very_low', 'low', 'medium', 'high'] },
                capacity: { type: 'string', enum: ['tight', 'fitted', 'stretch', 'loose'] },
                warmth: { type: 'string', enum: ['light', 'normal', 'warm'] },
                access: { type: 'string', enum: ['hard', 'normal', 'easy'] },
              },
              additionalProperties: false,
            },
            category: { type: 'string', enum: ['underwear', 'outerwear', 'waist', 'footwear', 'headwear', 'ornament', 'other'] },
            effects: { type: 'array', maxItems: 2, items: { type: 'string', enum: ['masking_up', 'masking_down', 'capacity_up', 'capacity_down', 'warmth_up', 'warmth_down', 'access_up', 'access_down'] } },
            maternity: { type: 'boolean' },
          },
          required: ['name', 'note', 'slot'],
          additionalProperties: false,
        },
      },
      required: ['item'],
      additionalProperties: false,
    },
  },
  {
    name: 'bsChangeOutfit',
    description: '原子更换单一角色的当前穿着，无需先准备衣柜。' + PERSON_TARGET_TEXT + '可用 mainItemId/配件 id 或准确名称引用既有衣物，也可在 main 与 accessories 直接建立并穿上新衣；scope=owned 收入衣柜，temporary 只存在当前穿着。mainItemId=0 是明确全裸，null 是衣着未记录。accessoryItemIds 覆盖整表，add/removeAccessoryItemIds 增量穿脱。wearState 只是 12 字内的动态状态标签。新建的 main 或 accessories 可带 maternity=true 表示特制孕妇用品（规则同 bsAddWardrobeItem）。'
      + 'discardItemIds 从长期衣柜永久删除衣物（id 或准确名称；撕毁、丢弃、送人、卖掉、遗失等，条件见 [wardrobe / outfit]）。同一次调用先换装再删，删掉仍穿着的主衣装会变成衣着未记录。id=0（全裸）不能删。只删衣物不换装时只给人名与 discardItemIds。',
    input_schema: {
      type: 'object',
      properties: {
        ...PERSON_TARGET,
        mainItemId: { type: ['integer', 'string', 'null'] },
        scope: { type: 'string', enum: ['owned', 'temporary'] },
        main: {
          type: 'object',
          properties: {
            name: { type: 'string' }, note: { type: 'string' },
            parts: { type: 'array', items: { type: 'string' } },
            fitProfile: {
              type: 'object',
              properties: {
                masking: { type: 'string', enum: ['very_low', 'low', 'medium', 'high'] },
                capacity: { type: 'string', enum: ['tight', 'fitted', 'stretch', 'loose'] },
                warmth: { type: 'string', enum: ['light', 'normal', 'warm'] },
                access: { type: 'string', enum: ['hard', 'normal', 'easy'] },
              },
              required: ['masking', 'capacity', 'warmth', 'access'],
              additionalProperties: false,
            },
            maternity: { type: 'boolean' },
          },
          required: ['name', 'note', 'fitProfile'],
          additionalProperties: false,
        },
        accessories: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              name: { type: 'string' }, note: { type: 'string' },
              category: { type: 'string', enum: ['underwear', 'outerwear', 'waist', 'footwear', 'headwear', 'ornament', 'other'] },
              effects: { type: 'array', maxItems: 2, items: { type: 'string', enum: ['masking_up', 'masking_down', 'capacity_up', 'capacity_down', 'warmth_up', 'warmth_down', 'access_up', 'access_down'] } },
              maternity: { type: 'boolean' },
            },
            required: ['name', 'note', 'category', 'effects'],
            additionalProperties: false,
          },
        },
        accessoryItemIds: { type: 'array', items: { type: ['integer', 'string'] } },
        addAccessoryItemIds: { type: 'array', items: { type: ['integer', 'string'] } },
        removeAccessoryItemIds: { type: 'array', items: { type: ['integer', 'string'] } },
        wearState: { type: 'string' },
        discardItemIds: { type: 'array', items: { type: ['integer', 'string'] } },
      },
      required: [],
      additionalProperties: false,
    },
  },
  {
    name: 'bsSetDescription',
    description:
      '更新单一角色的描述字段。normalDescription／pregnantDescription 都是以字段名为键的物件 {"字段名":"描述内容"}，只传本轮有变化或被点名待确认的字段，未传的字段保留原值。'
      + '字段名必须与 existing_state 该栏位已有的字段名一字不差；不存在的字段名会被略过并回报，其余字段照常更新。不能新增角色原本没有的字段（[pregnantDescription 初始化] 点名的空栏位除外）。'
      + '被 [descriptions 待确认] 点名的字段：有变化就写新内容，确认没变就原样照抄，系统会记为已确认。空字串视为不改。内容不要换行。',
    input_schema: {
      type: 'object',
      properties: {
        female: { type: 'string' },
        options: {
          type: 'object',
          properties: {
            normalDescription: { type: 'object', additionalProperties: { type: 'string' }, description: '{"字段名":"描述内容"}，只传要更新或确认的字段。' },
            pregnantDescription: { type: 'object', additionalProperties: { type: 'string' }, description: '{"字段名":"描述内容"}，只在妊娠相关阶段使用。' },
          },
          additionalProperties: false,
        },
      },
      required: ['female', 'options'],
      additionalProperties: false,
    },
  },
  {
    name: 'bsSetCharacterPresence',
    description: '设置角色是否在场。设为 false 后，tracker 默认不会再把该角色完整状态发送给 LLM，直到重新设为 true。'
      + 'isPresent 必须显式传 true 或 false，省略会被拒绝——默认成在场会让漏填变成静默改状态。'
      + '若该角色正因胎内回归被冻结在别人体内，设为 true 会一并解除冻结、恢复其阶段推进。',
    input_schema: {
      type: 'object',
      properties: {
        female: { type: 'string' },
        isPresent: { type: 'boolean' },
      },
      required: ['female', 'isPresent'],
      additionalProperties: false,
    },
  },
  {
    name: 'bsRecordExperience',
    description: '记录单一角色的认知或更新长期关系/孩子。各 action 参数互斥，纪录跨周期长期保留。系统结果不等于角色知情；尚未结算的操作不得预写亲历结果，下一轮依实际结果与剧情补记。'
      + '\ncognition：需 method、content，记角色感知、猜测、被告知或检查解读（female 也可以填纯精方，记他自己的认知，不给 belief）。' + MOOD_OWN_TEXT + '允许错误与矛盾，不执行检查、不改真实胎父/胎数/孕程。content 一两句说清楚，约 100 字内，先写结论。她对怀孕、孕龄、胎数、胎儿、预产期、周期或避孕的看法变了，同一条附 belief。别人做的检查本身用 bsReproductiveExam，她听见并相信了结果才另记；养胎的整体态度用 bsReproductiveCare target=policy。'
      + '她得知、怀疑或误会另一个人怀孕：female 写形成看法的那个人（纯精方也可以），subject 写被认为怀孕的那位，两人不必是伴侣；belief 只给 pregnancyBelief、gestationDays、fetusCount、dueDate、pregnancyHealth、fetuses；不改 subject 自己的认知，也不会传给别人。' + MOOD_PARENTAL_TEXT
      + '\ndate/breakup/marry/divorce：需 partner，一次一人，不连带修改其他关系。female 也可以是已注册的精方；双方都有档案时会一起改，同一件事记一次即可；只写双方确实成立或结束的关系，单方面的暗恋不算。'
      + '\nchild：只改名，需已存在的 childIndex（从0起）及 name。'
      + '\nclaim：记胎父认定，fetusIndex（胎儿，从0起，按本轮开始时的可见顺序，勿自行重排）或 childIndex（已出生的孩子）二择一，content 必填，用一句白描写角色认定孩子是谁的、为什么；若告诉了谁、对方相信、怀疑、否认还是认领，也写进这句，不必一定有告知对象。selectedFather 为她自己心里认定的父亲，可以是未注册人物，null 取消，省略保留；认定可以与真相不符。对外说法与心里认定不同时（谎称、隐瞒），selectedFather 仍记心里的认定，对外怎么说写进 content，例如「她心里认定是乙的，却对甲谎称是甲的」；心里认定改变（独自想通、起疑、改认）也用 claim 记，不改用 cognition。不改遗传父方，也不代表任何人知道真相；之后再变就再记一笔，不改旧纪录。'
      + '\ncompanion 记伴侣与怀孕（含假孕）的她：female=怀孕的人，partner=已注册的伴侣（不分卵方精方），content 写剧情依据，bond 只给剧情明写的那几项；payload.pregnancy_companions 没列的就是没写过；真孕还是假孕、几胎、怀多久这些具体看法改用 cognition 的 subject 记，不用再写 knows。她自己知情、伴侣是孩子的父亲、两人同场，都不等于伴侣知情，没明写就不要记。',
    input_schema: {
      type: 'object',
      properties: {
        female: { type: 'string', minLength: 1 },
        action: { type: 'string', enum: ['cognition', 'date', 'breakup', 'marry', 'divorce', 'child', 'claim', 'companion'] },
        time: { type: 'string', minLength: 1 },
        method: { type: 'string', enum: ['perception', 'guess', 'informed', 'test', 'prenatal', 'experience'], description: 'perception 亲历或身体自觉；guess 猜测或自行推算；informed 被他人告知；test 自己检测（验孕棒、药草、占卜、魔法等，只用世界观里已有的手段）；prenatal 由专业者诊察（医师、产婆、祭司、治疗师等）；experience 让她心境改变的经历，不限于怀孕（性爱里的主导或被迫、看到别人的孩子、爱人的话、失去孩子的阴影），心理变化多半记在这里。不得引入世界观没有的器具。' },
        content: { type: 'string', minLength: 1 }, partner: { type: 'string', minLength: 1 },
        childIndex: { type: 'integer', minimum: 0 }, fetusIndex: { type: 'integer', minimum: 0 }, name: { type: 'string', minLength: 1 },
        selectedFather: { type: ['string', 'null'], minLength: 1 },
        bond: {
          type: 'object',
          description: '只用于 companion。省略的项目保留原纪录，false 是改为没有。',
          properties: {
            knows: { type: 'boolean', description: '伴侣已知道她这次怀孕（被告知、亲眼看出、陪同检查）。每次怀孕重记。' },
            livingTogether: { type: 'boolean', description: '两人共同生活，或持续陪在身边。跨妊娠保留。' },
            activeCare: { type: 'boolean', description: '伴侣这次孕期积极照护她。每次怀孕重记。' },
            empathyPact: { type: 'boolean', description: '设定或剧情明写两人之间有会共享身体感受的契约、术式或种族羁绊。跨妊娠保留。' },
          },
          additionalProperties: false,
        },
        subject: { type: 'string', minLength: 1, description: '只用于 cognition，看法是关于别人的怀孕时才给：被认为怀孕的那位（已注册的卵方）。省略就是 female 自己。' },
        belief: {
          type: 'object',
          description: '只用于 cognition：她现在怎么认为，写她以为的，可以和真相不同。只给这次变了的栏位；省略是不变，null 是清空（不再这样认为、没有想法）。不知道的不要替她填，也不要拿系统状态去校正；孕龄之后会随故事时间自己往前推，不用每轮更新。',
          properties: {
            pregnancyBelief: { type: ['string', 'null'], enum: [...PREGNANCY_BELIEFS, null], description: 'unaware 没想过自己怀孕；suspected 还在猜、半信半疑；convinced 相信（含误会、假孕），被告知并相信、接受检查结果，或言行已把怀孕当成事实就用这个，不要停在 suspected；denied 认定没怀，或明确得知是假孕、怀孕已经结束。' },
            gestationDays: { type: ['number', 'null'], minimum: 0, description: '她以为怀了几天。' },
            fetusCount: { type: ['integer', 'null'], minimum: 0, description: '她以为有几胎。' },
            gestationSpeed: { type: ['number', 'null'], minimum: 0, description: '她以为自己的孕程是人类的几倍快；只有她知道才给。' },
            dueDate: { type: ['string', 'null'] }, reproductionType: { type: ['string', 'null'], description: '她以为会怎么生（胎生、下蛋……）。' },
            pregnancyHealth: { type: ['string', 'null'] }, laborBelief: { type: ['string', 'null'], description: '她怎么看眼前的阵痛或分娩，例如「以为是吃坏肚子」「知道自己要生了」。' },
            cycle: { type: ['string', 'null'] }, ovulation: { type: ['string', 'null'] }, fertility: { type: ['string', 'null'] },
            contraception: { type: ['string', 'null'] }, fertilization: { type: ['string', 'null'] }, special: { type: ['string', 'null'] },
            fetuses: {
              type: ['array', 'null'],
              description: '她心里的每一胎，可以多于、少于真实胎数或完全是想象。新增不给 id；修改给目前 belief.fetuses 里的 id；remove=true 撤掉。确实指某个可见胎儿才给 fetusIndex（从 0 起），null 解除关联；关联后的 father 与 selectedFather 是同一个值。',
              items: {
                type: 'object',
                properties: {
                  id: { type: 'string', minLength: 1 }, fetusIndex: { type: ['integer', 'null'], minimum: 0 }, remove: { type: 'boolean' },
                  gender: { type: ['string', 'null'] }, race: { type: ['string', 'null'] }, father: { type: ['string', 'null'] }, health: { type: ['string', 'null'] }, position: { type: ['string', 'null'] },
                  alive: { type: ['boolean', 'null'] }, gestationDays: { type: ['number', 'null'], minimum: 0 },
                },
                additionalProperties: false,
              },
            },
          },
          additionalProperties: false,
        },
        pin: { type: 'boolean', description: '只用于 cognition：之后每轮都该看到的重要认知传 true：确认或否认怀孕、得知胎数、性别、胎父、预产期、诊断与医嘱，或推翻她先前的重要信念。' },
        psychology: {
          type: 'object',
          description: '只用于 cognition，这个人的状态里有 psychology 时才给：这件事让当事人的心情怎么变。已有数值的轴给程度 slight／significant／severe 加 _increase／_decrease（2／5／10 点）；unknownAxes 里的轴还是未知，剧情或设定看得出来才给 0～100 的初值，看不出来就留着。同一轴同一个故事日只算一次。'
            + `常态：${listMoodAxes(MOOD_CONSTANT_AXES)}；纯卵方没有 impregnationDesire，纯精方没有 conceptionDesire。`
            + `自己知道或怀疑怀孕时另有本胎：${listMoodAxes(MOOD_PREGNANCY_AXES)}。`
            + `给了 subject 时改用亲职轴，只算对那一胎：${listMoodAxes(MOOD_PARENTAL_AXES)}。`
            + '各轴互相独立，不要因为一轴动了就连带改别的；对胎儿的亲近疏离用 bsFetalEvent 记，陪产检、做胎教本身也不自动加分。没有值得记下的经历就不要动心情，也不要为了调数值硬写认知；心境变化多用 method=experience。',
          properties: Object.fromEntries([...new Set([MOOD_CONSTANT_AXES, MOOD_PREGNANCY_AXES, MOOD_PARENTAL_AXES].flatMap(Object.keys))].map((key) => [key, MOOD_CHANGE_SCHEMA])),
          additionalProperties: false,
        },
        parentalBasis: { type: 'string', enum: ['believesKin', 'named', 'claims', 'coparent'], description: '只用于给了 subject 与亲职轴的 cognition，第一次必填：believesKin 自认是孩子的亲人、named 被对方指认、claims 自己认领、coparent 约好共同抚养。依当事人知道的写，不依系统真相。' },
      },
      required: ['female', 'action', 'time'], additionalProperties: false,
    },
  },
  {
    name: 'bsReproductiveExam',
    description: '剧情里由别人替她做了生殖或产前检查（把脉、触诊、超声、占卜、法术探查……，只用世界观里有的手段）时记一次，没怀孕、假孕也能用；只留最近一次。她自己验孕（验孕棒、试纸之类）不记这里，用 bsRecordExperience cognition 的 method=test。四项都要写成文字：checkup 写怎么检查、当场说了什么诊断，可以误诊、含糊或骗人；truth 照系统状态写实际情况给旁白对照（看不出的写看不出），不代表检查的人、她或任何人知道。检查不会改变身体，也不会改变她的想法：她听见、相信、怀疑结果，另用 bsRecordExperience cognition；检查时顺手做的治疗另用 bsFetalEvent、bsReproductiveCare 或 bsReproductiveIntervention。',
    input_schema: {
      type: 'object',
      properties: {
        female: { type: 'string', minLength: 1 },
        time: { type: 'string', minLength: 1 },
        checkup: { type: 'string', minLength: 1 },
        truth: { type: 'string', minLength: 1 },
      },
      required: ['female', 'time', 'checkup', 'truth'], additionalProperties: false,
    },
  },
  {
    name: 'bsPhysiology',
    description: describePhysiologyTool(),
    input_schema: {
      type: 'object',
      properties: {
        female: { type: 'string', minLength: 1 },
        action: { type: 'string', enum: ['state', 'derived', 'body', 'fetus'] },
        time: { type: 'string', minLength: 1 },
        content: { type: 'string', minLength: 1 },
        state: {
          type: 'object',
          description: '只用于 state。三轴倍率互相独立，没给的轴照常（1），0 是停住。',
          properties: {
            name: { type: 'string', minLength: 1, description: '状态名称，例如「神明加护」「低温蛰伏」。' },
            clear: { type: 'boolean', description: 'true＝解除这个状态，其他栏位不必给。' },
            gestation: { type: 'number', minimum: 0, description: '妊娠（胎儿发育）倍率，乘在种族孕速上。' },
            gestationDays: { type: 'number', minimum: 1, description: '直接写整个孕期从头到足月要几天（十天怀满＝10、怀胎三年六个月约 1277），取代种族孕速；与 gestation 二择一。只改妊娠，不改分娩与需求。' },
            labor: { type: 'number', minimum: 0, maximum: 24, description: '产兆前驱、三个产程与产后恢复的倍率。' },
            need: { type: 'number', minimum: 0, maximum: 10, description: '需求自然累积的倍率。' },
            duration: { type: 'string', enum: ['permanent', 'pregnancy', 'timed', 'condition'], description: '新建时必填：permanent 长期、pregnancy 到这一胎的产后恢复结束、timed 限时（要给 hours）、condition 到条件满足（要给 condition）。' },
            hours: { type: 'number', exclusiveMinimum: 0 },
            condition: { type: 'string', minLength: 1 },
          },
          required: ['name'],
          additionalProperties: false,
        },
        derivedType: { type: 'string', description: '只用于 derived：转化后的衍生类型，照 [derivedType-装饰子项] 的写法（血族、血族-真祖、修炼-金丹）；空字串表示去掉衍生。' },
        body: { type: 'string', enum: ['gainSword', 'loseSword', 'gainWomb', 'loseWomb'], description: '只用于 body：器官的变化；只变体格时省略。' },
        physique: { type: 'string', enum: ['male', 'female'], description: '只用于 body：转化后是男体格还是女体格。' },
        frame: { type: 'number', minimum: 0, maximum: 100, description: '只用于 body：转化后的骨架，0 纤巧、50 标准、100 魁梧。' },
        bodySize: { type: 'number', description: '只用于 body：转化后的体型级数，尺度同 bsAddSperm 的 maleBodySize。' },
        build: { type: 'number', minimum: 0, maximum: 100, description: '只用于 body：转化后的体重比例。' },
        muscle: { type: 'number', minimum: 0, maximum: 100, description: '只用于 body：转化后的肌肉量，0 极低、50 标准、100 极度发达。' },
        bust: { type: 'number', minimum: 0, maximum: 100, description: '只用于 body：转化后的胸部，0 平坦，每 10 一个罩杯。' },
        hip: { type: 'number', minimum: 0, maximum: 100, description: '只用于 body：转化后的臀部。' },
        outletLayout: { type: 'string', enum: ['separate', 'urogenital', 'cloaca', 'tube', 'penile', 'anal'], description: '只用于 body=gainWomb，剧情明写新子宫的产道通到哪里才给：anal 从肛门生、penile 从阴茎的尿道口生，或照种族可选范围的 separate／urogenital（尿生殖共道，肛门独立）／cloaca／tube；省略时分离开口与尿生殖共道种族默认 anal，其余沿用种族预设。之后 loseSword 完全变女时自动回到种族预设。' },
        hours: { type: 'number', minimum: 0, description: '只用于 derived 与 body：转化要花的故事时间（小时），靠 bsPassedTime 推进，期间她在「转化中」；省略或 0 为瞬间完成。' },
        partner: { type: 'string', minLength: 1, description: '只用于 derived 与 body：转化者。' },
        fetusIndex: { type: 'integer', minimum: 0, description: '只用于 fetus：从 0 起，按本轮开始时的可见顺序，勿自行重排。' },
        gender: { type: 'string', enum: ['男', '女', '双', '无'], description: '只用于 fetus：这一胎变成的性别，可以和种族固有的性别不同。' },
      },
      required: ['female', 'action', 'time', 'content'], additionalProperties: false,
    },
  },
  {
    name: 'bsTrainSkill',
    description: '依最近剧情让单一角色觉醒或锻炼一个技能，细则见 [skills / talents]。' + PERSON_TARGET_TEXT + 'skill_catalog 没有的新技能，在同一次调用给 define（description 必填）登记进图鉴：skill 就是新技能的名称；先检查既有定义，已有同名或近义的直接引用，不要制造重复。技能图鉴的 body 为 sword（精方专属，要有阴茎）的只有精方与扶她能练，womb（卵方专属）的只有卵方能练。skillExp 只能非负；技能不存在时必须明确传 awaken=true 才会从 Lv1 觉醒。角色自己的 talents 只读，只作判断 skillExp 的参考。',
    input_schema: {
      type: 'object',
      properties: {
        ...PERSON_TARGET,
        skill: { type: ['integer', 'string'] },
        skillExp: { type: 'integer', minimum: 0, maximum: 1000000 },
        awaken: { type: 'boolean' },
        reason: { type: 'string' },
        define: {
          type: 'object',
          description: '只用于图鉴还没有的新技能：description 是技能的说明（所有角色共用）；body 为适用身体，womb 卵方专属（要有阴道、子宫，如子宫开发）、sword 精方专属（要有阴茎，如阴茎开发）、any 通用，省略为 any。',
          properties: {
            description: { type: 'string' },
            body: { type: 'string', enum: ['any', 'womb', 'sword'] },
          },
          required: ['description'],
          additionalProperties: false,
        },
      },
      required: ['skill', 'skillExp', 'reason'],
      additionalProperties: false,
    },
  },
  {
    name: 'bsAddSperm',
    description: '记录生殖道或肛门内的插入、精液沉积与拔出，以及精方射在体外；口交、手淫、体表接触本身不要调用。剧情明写精方射精、而且没有射进产道或肛门（拔出来射、射在嘴里、手淫射出）时用 action=external，只给 male，每次射精一次：只扣他的存量，不会受孕，不留残精。戴套射在里面仍是 deposit＋hasCondom，不是 external。其余三个 action 必须给 female、race、amount。肛交照样用本工具，insert 时给 channel=anal：射进直肠不会受孕，只有约 1% 从体外流进产道（套子照挡），肛内残精约 3 小时减半、排便时一起排出；肛交的剑太大算脱肛、不算宫脱，也不算破处。戴套生殖道行为仍用本工具，hasCondom 决定本次 deposit 是否阻隔；省略沿用本次 insert 的设置，旧调用默认未戴套。'
      + 'action=insert／withdraw 时 amount=0；只有 insert 后才能以 action=deposit 沉积正数精液，沉积后若要再次射精须重新 insert。同一格不同来源 insert 会直接交棒；但精方的剑射精后锁住时那一格别人插不进来，要先 withdraw（锁只锁他插着的那一格：产道被锁，肛门照样能插）。一个精方同时插好几个人（双剑两处、触手怪不限）各自调用，每次一位 female。'
      + 'amount 以人类精方 10-30 为准，按精方体型每级翻倍（体型 5 约 20-60、6 约 40-120、7 约 80-240、3 约 5-15、2 约 2.5-7.5），精方以变化态进行时按变化态的体型；残留每天自动衰减，人类女方每天 10、同样按女方体型每级翻倍，所以同体型的一次射精约 1-3 天内自然消失；剧情写得特别多或特别少时可以偏离；精方的 sword 写着「精量多／很多…」时照平常给，系统会自动乘上那个倍率，不要自己再加；状态里的 amountHint 照射精前的性欲提示这次大约多还是少，你写 amount 时自己斟酌，系统不会再乘。给过大的值会让正文连续多日描写残留。排出既有精液用 bsDrainSperm。'
      + '百合妊娠（1.6.5）：两位卵方磨蹭、交换爱液平常不调用；其中一位吃了融卵药（bsReproductiveIntervention 记过）时，male 填她的名字照常 insert → deposit → withdraw：没有剑是贴合，不看体型、不算破处；deposit 射出的是带着她一颗卵的卵液，量由系统照她的体型与药效算，amount 随便给个正数、不影响；她排卵后有几颗卵就能射几次，没卵就被拒绝。她子宫里别人的精液不会跟着射出去，剧情写到也流过去另用 bsDrainSperm mode=transfer。扶她吃了融卵药照常插入射精，同一次会多带出一份卵液。'
      + 'race 使用 [derivedType-装饰子项]race-装饰子项 格式，混血种族以 X 分隔；父系 derivedType 直接从这个字符串解析。'
      + 'male 是已注册精方或同名卵方（扶她）时，种族、血脉、衍生类型、体型与精子品质一律以档案为准，race 照填档案种族、maleBodySize 省略。'
      + 'insert 会按双方体型结算体型契合（不限制交合与受孕）；剑明显比鞘大时会加重宫脱，抽送越久、越激烈（minutes、vigor）越重。'
      + '产兆前驱与产程中插入产道会顶到最前面的胎儿：前驱时把领头胎儿往上顶、延后前驱；第二产程把产道里的先露胎往回顶、产程进度倒退，着冠时倒退更多且可能顶破胎膜；第一产程只会痛。被顶的胎儿亲和下降。产兆前驱中射精则会缩短前驱。结果写在回传讯息里，供下一次回复承接，不要求重写当轮正文。',
    input_schema: {
      type: 'object',
      properties: {
        female: { type: 'string' },
        male: { type: 'string' },
        race: { type: 'string' },
        bloodline: { type: 'object', additionalProperties: { type: 'number' }, description: '已知血脉比例，键为race中的成分，值为0到1；不明时省略，不猜比例。race也可写精灵25%x人类75%。' },
        action: { type: 'string', enum: ['insert', 'deposit', 'withdraw', 'external'] },
        forced: { type: 'boolean', description: 'withdraw 专用：精方的剑射精后锁住了（penetrationLocked），还没消退就硬拔时给 true，会拉伤（产道加重宫脱、肛门脱肛与撕裂）；消退后正常拔出省略。' },
        channel: { type: 'string', enum: ['vaginal', 'anal', 'both'], description: '插入哪里：vaginal 产道（省略即是）、anal 肛门、both 双剑一根插产道一根插肛门（只给双剑的精方，精液各一半）。肛门是独立的一格：产道与肛门可以同时是两个人（3P），各自 insert／deposit／withdraw，肛门那边都给 channel=anal。泄殖腔（只有一个外口）与孕夫（肛门分娩，肛门就是产道）给 anal 也照产道算，只有一格。' },
        hasCondom: { type: 'boolean', description: '本次是否使用屏障式避孕（套子，或世界观中的等效手段，如羊肠套、魔法屏障）；只有剧情确实使用时才为 true，不得引入世界观没有的器具。insert 设置、deposit 可显式更新、省略沿用，withdraw 不结算。' },
        vigor: { type: 'string', enum: ['gentle', 'normal', 'rough'], description: '抽送的激烈程度：gentle 温和、normal 一般（省略即是）、rough 粗暴猛烈。insert 时给；中途变了就在 deposit／withdraw 给新的。剑明显比鞘大时，做得越久、越激烈越容易宫脱；肛门则是脱肛。' },
        minutes: { type: 'number', minimum: 0, description: '只给 deposit／withdraw：从这次 insert 到现在实际抽送的总分钟数，照剧情估（停下来插着不动不算）。正文写到做了多久就一定要给；本轮的 bsPassedTime 排在 insert 之前或拔出之后时，不给就整段漏算。插着时用 bsPassedTime 推进过的由系统扣掉，多给不会重复算。' },
        amount: { type: 'number', description: 'insert／withdraw 必须为 0；deposit 必须为正数；external 不给。' },
        maleBodySize: { type: 'number', description: '精方常态（人态）的个体体型，1–7 级（人类 4，可带小数，约 120 cm＝2.5、150 cm＝3.5、170 cm＝4、190 cm＝4.5、220 cm＝5、250 cm＝5.5、4 m＝6、6 m 以上＝7）。insert 时给出。精方是已注册角色时省略；种族为依个体（名单见追踪提示的 [体型参数] 段）或未收录的自订种族时必须按剧情填写，例如一人高的大蟑螂填 4；其余种族只在剧情写明对方比同族明显高大或矮小时填写。' },
        femaleAltForm: { type: 'boolean', description: '本次卵方以变化态进行（龙的真身、妖精以魔法变成人类大小、人鱼化出人腿等）；只有该种族有变化态、剧情确实变身时才为 true。insert 设置，deposit 沿用：射精当下的子宫容量按变化态体型算，变回常态后装不下的会在下次时间推进时流出。' },
        maleAltForm: { type: 'boolean', description: '本次精方以变化态进行，规则同 femaleAltForm。insert 设置，deposit 沿用：射精量与套子尺寸按变化态体型。' },
        sizeBridge: { type: 'boolean', description: '本次以魔法、变形等手段消弭双方体型差，视为恰好契合；比照 hasCondom，只有剧情确实使用、且世界观存在该手段时才为 true。insert 设置。' },
      },
      required: ['male', 'action'],
      additionalProperties: false,
    },
  },
  {
    name: 'bsDrainSperm',
    description: '让角色主动排出体内部分或全部精液残留，按当前各来源比例一并减少。用于角色主动清洗、灌洗或使用道具排出。注意：受精是在每次时间推进时用当下仍存在的精液判定，清空后这次性交不再有受孕机会；清洗/沐浴若剧情支持体内冲洗可选用，不要求避孕意图，不自动联动臭意解除。排出不撤销已受精结果。amount 是绝对尝试量，不暗乘体型；品质 1 时等于实际排出量，品质高的精源浓稠难洗、品质低的更易排出，回覆会写体内还留多少。同一时刻无新沉积时，拆成多次调用与合计 amount 一次调用等效；不推进时间。'
      + '有储精囊的角色（种族或角色卡写明能储精）另有两个方向：mode=store 把子宫里的 amount 按比例收进储精囊（囊小，约子宫的五分之一，满了收不进；不看品质；存着的不会受孕，月经、排精也带不走，照半衰期慢慢少）；mode=release 从储精囊放出 amount 回到输卵管，之后推进时间照常参与受精（例如看准排卵时放）。store 与 release 可加 male 只收／只放那位精方的（例如挑谁当孩子的父亲）；不给就各精方按比例。射进来时身体会自动收一小份，每次排卵囊里也会自己漏出约两成。孕中期起宫颈封住，两个方向都不行；没有储精囊的角色会被拒绝。收放由她自己控制；放回子宫的就跟一般精液一样，会受孕、也会被月经或 drain 带走，排出（drain）不碰还在囊里的。'
      + 'mode=transfer 把她子宫里的精液搬进另一位已注册卵方（to）体内：口移、用道具吸出再注入、触手搬运这类剧情。amount 就是送进对方体内的量，照剧情给（口移给得少、注入给得多），她体内扣同样的量；可加 male 只搬那位精方的。孩子的父亲仍是原精方，照接收那一位的排卵与受精难度结算。她子宫里没有精液时不要调用（单纯交换爱液不记）；要搬储精囊里的先 release。',
    input_schema: {
      type: 'object',
      properties: {
        female: { type: 'string' },
        amount: { type: 'number' },
        mode: { type: 'string', enum: ['drain', 'store', 'release', 'transfer'], description: 'drain＝排出（预设）；store＝收进储精囊；release＝从储精囊放出；transfer＝搬进 to 那一位体内' },
        male: { type: 'string', description: '只给 store／release／transfer：只收、只放或只搬这位精方的；不给就各精方按比例' },
        to: { type: 'string', description: '只给 transfer：接收精液的已注册卵方' },
      },
      required: ['female', 'amount'],
      additionalProperties: false,
    },
  },
  {
    name: 'bsReproductiveIntervention',
    description: describeReproductiveInterventionTool(),
    input_schema: {
      type: 'object',
      properties: {
        female: { type: 'string', description: '谁吃的药：已注册的卵方，或精方档案的名字' },
        drug: { type: 'string', description: '药物名录的药名；名录是空的时可写剧情里的药名当标签' },
        stop: { type: 'boolean', description: 'true＝停药：提早结束 drug（或 effect）那一笔生效中的药' },
        effect: { type: 'string', enum: Object.keys(REPRO_EFFECT_TOOL_TEXT) },
        stage: { type: 'string', description: 'effect=phase 时要切到的阶段' },
        strength: { type: 'string', enum: ['light', 'normal', 'strong'] },
        days: { type: 'number' },
        hours: { type: 'number' },
      },
      required: ['female'],
      additionalProperties: false,
    },
  },
  {
    name: 'bsAdjustMetabolism',
    description: '增减角色的生理需求（八意），一项一个分级，没写的项不动，' + PERSON_TARGET_TEXT + '状态里 immune.metabolism 为 true 的人没有需求，不要对他调用。八意：urine 尿意、stool 便意、food 饿意、thirst 渴意、sleep 困意、milk 乳意、odor 臭意、companionship 伴意。处理了就降，剧情另有身体上的原因才升，单纯过时间不加；同一项一轮只调一次。分级对照、升降的例子见 [metabolism]。'
      + '带 derivedType 的角色以 options.flux（数值）进行极性解放，并处理未抵免的普通需求。清洁可缓解 odor；若也支持体内冲洗，可另用 bsDrainSperm，但不自动排精。'
      + 'options.hold 标忍着：剧情写到她有需求却不能或不准处理时用，needs 是哪几项（省略＝尿、便、饿、渴），reason 一句原因，release=true 放开；仍在忍就每轮再给一次，细则同见 [metabolism]。',
    input_schema: {
      type: 'object',
      properties: {
        ...PERSON_TARGET,
        options: {
          type: 'object',
          properties: {
            urine: { type: 'string', enum: GRADES },
            stool: { type: 'string', enum: GRADES },
            food: { type: 'string', enum: GRADES },
            thirst: { type: 'string', enum: GRADES },
            sleep: { type: 'string', enum: GRADES },
            milk: { type: 'string', enum: GRADES },
            odor: { type: 'string', enum: GRADES },
            companionship: { type: 'string', enum: GRADES },
            flux: { type: 'number', minimum: 0, maximum: 400 },
            hold: {
              type: 'object',
              properties: {
                needs: { type: 'array', items: { type: 'string', enum: ['urine', 'stool', 'food', 'thirst', 'sleep', 'milk', 'odor', 'companionship', 'flux'] } },
                reason: { type: 'string' },
                release: { type: 'boolean' },
              },
              additionalProperties: false,
            },
          },
          additionalProperties: false,
        },
        reason: { type: 'string', description: '一句话写剧情里的原因，例如「烈日下劳动一整天，灌了五杯茶」' },
      },
      required: ['options', 'reason'],
      additionalProperties: false,
    },
  },
  {
    name: 'bsAbortion',
    description: '已成立的妊娠：purpose=termination（省略时默认）表示已明确成功的人工终止，purpose=miscarriage 落实非人工流产；确定结果不重抽，不自动 force。事后避孕不是这个工具，走 bsReproductiveIntervention effect=emergency；吃药、草药、法术这类结果不确定的堕胎也不是，走 bsReproductiveIntervention（名录里的堕胎药，由系统掷成败）。这里只用于结果已确定的处置（手术、正文已确认流掉）。' + '已成立妊娠的自然流产与人工终止分别累计，著床前不计妊娠损失。'
      + '可指定 fetusIndex 做减胎（只拿掉那一胎，其余继续）；fetusIndex 从 0 起算，越界会被拒绝——'
      + '系统通知与介面说的「第 2 胎」对应 fetusIndex=1，不要直接照抄那个序号。省略 fetusIndex 则终止整个妊娠。'
      + '若 miscarriage 保护开启，则需 force=true 才会生效。',
    input_schema: {
      type: 'object',
      properties: {
        female: { type: 'string' },
        purpose: { type: 'string', enum: ['termination', 'miscarriage'] },
        force: { type: 'boolean' },
        fetusIndex: { type: 'integer' },
      },
      required: ['female'],
      additionalProperties: false,
    },
  },
  {
    name: 'bsExtendPregnancy',
    description: '延产：以某种特殊手段（神奇医疗、法术、契约等）让妊娠拖过预产期迟迟不生，或结束延产。'
      + '只有剧情明确使用了这类手段才调用；单纯「还没生」「预产期过了」不要调用。'
      + '\naction=extend：第一次只能在逾期（满 42 周），或由逾期发动的产兆前驱使用；每次都延 4 周（28 天）。'
      + '延产期满会进入产兆前驱，可在那次产兆前驱再用，再延 4 周；延产的终点超过 52 周时，每延一次会加深子宫乏力（宫压与性欲上限下降、产程变慢、产后恢复变长）。'
      + '已破水、已进入产程时不能延产。'
      + '\naction=induce：引产，结束延产期并立即进入产兆前驱（结果确定）；看机率的催产药走 bsReproductiveIntervention。延产期间这是唯一确定的出口——不能剖腹（bsChildbirth）也不能终止妊娠（bsAbortion）。'
      + '\n延产期间宫压不会自行累积，也不会引发流产或产程；羊膜每天回复一点、不会破水。',
    input_schema: {
      type: 'object',
      properties: {
        female: { type: 'string' },
        action: { type: 'string', enum: ['extend', 'induce'] },
        reason: { type: 'string', description: '剧情中使用的手段，例如「教会的延产圣术」' },
      },
      required: ['female', 'action', 'reason'],
      additionalProperties: false,
    },
  },
  {
    name: 'bsImplantEmbryo',
    description: '把外源胚胎植入角色体内：代孕、胚胎移植、虫母注卵、寄生产卵等，凡是「孕育者不是遗传母亲」的情节都用这个；自然受孕不用。'
      + 'provider 是胚胎真正的归属方（提供卵子的一方／虫母／委托母亲），分娩后孩子会转交给她；若她尚未注册，孩子会留在承载者名下并标注来源。'
      + '胚胎种族依遗传母方推导而非承载者，虫母的卵放进人类宿主仍是虫族血统。provider 未注册时用 race 指明遗传母方种族；父方预设与遗传母方同族，跨种族时用 fatherRace。'
      + 'race 与 fatherRace 使用 [derivedType-装饰子项]race-装饰子项 格式，混血种族以 X 分隔。母系 derivedType 永远来自承载者；父系优先取 fatherRace，未写时才取 race。'
      + 'count 只表示要建立几张胎儿卡（可能写入族谱的有效后代候选），不是植入了几枚卵：一个十枚卵但仅有一名有效后代的卵群必须传 count=1，其余九枚是伴生卵（companionEggCount），由系统另行决定。'
      + '加入的是尚未着床的受精卵，可在同一着床窗口重复调用，之后由 bsPassedTime 推进并统一着床。胚前期、孕早期且仍在异期复孕窗口时也可追加（同时标记代孕与异期复孕）；其余妊娠阶段不可加入。'
      + '\nhostFetusIndex（从 0 起，按本轮开始时的可见顺序，勿自行重排）只在剧情明确写到把胚胎放进腹中某一胎体内时才给，一般代孕不给：胚胎成为那一胎的孕中孕，那一胎就是它的母亲；同样只限胚前期、孕早期的异期复孕窗口；宿主五种胚型都可以，宿主是卵生、卵胎生或胎转卵生时内胎封在宿主里、随宿主一起生出来。这时 provider 可以是承载者自己（出生后留在她名下）。'
      + '\nsleepDays（寄生植入型：触手怪、活体铠甲、灰人、米戈之类）只在剧情写明胚体先潜伏、过一阵子才着床时才给：睡 sleepDays 天，到点直接着床；睡着时不算怀孕，月经、排精、事后避孕都清不掉，任何阶段都能种（不受异期复孕窗口限制），醒来时照她当下的阶段决定（周期内着床、胚前期、孕早期窗口内成异期胎、假孕中直接着床成真、产后恢复中顺延、其余孕程着不上）。'
      + '\nwakeOnTransform（契约型）给契约、诅咒、仪式「先种下，等她变成某某才孕育」的剧情：她必须正在衍生转化（同一轮先 bsPhysiology action=derived 给 hours，再调用本工具），转化完成那一刻才着床，照转化后的衍生对位，不会血脉排斥；任何衍生转化都能搭，身体转化（性转）不行。种下的是她自己的卵时 provider 给她本人，孩子归她，父亲照 fathers／fatherRace；种下别人的受精卵时 provider 给卵的来源。'
      + '\nhostFetusIndex、sleepDays、wakeOnTransform 三者不能同用；世界关掉滞育时后两者不能用。',
    input_schema: {
      type: 'object',
      properties: {
        female: { type: 'string' },
        provider: { type: 'string' },
        fathers: { type: 'string' },
        count: {
          type: 'integer',
          minimum: 1,
          maximum: 50,
          description: '建立的胎儿卡／有效后代候选数，不是卵的枚数。一般一个卵群传 1；伴生卵（companionEggCount）由系统另算。',
        },
        race: { type: 'string' },
        fatherRace: { type: 'string' },
        hostFetusIndex: { type: 'integer', minimum: 0, description: '把胚胎植入腹中第几胎体内（从 0 起，按本轮开始时的可见顺序，勿自行重排）；只在剧情明确写到放进胎儿体内时给。' },
        sleepDays: { type: 'number', minimum: 1, maximum: 3650, description: '植入的胚体先潜伏几天才着床（寄生植入型）；一般代孕不给。' },
        wakeOnTransform: { type: 'boolean', description: '契约型：胚体睡到她这次衍生转化完成才着床；她要正在转化。' },
      },
      required: ['female', 'provider'],
      additionalProperties: false,
    },
  },
  {
    name: 'bsWombReturn',
    description: '胎内回归：让 returner 这个人回到 female 的子宫内成为其胎儿，经过一段过渡后转为正常妊娠，出生时是全新个体（新的孩子记录）。'
      + 'returner 可以是任何人：user、未注册的路人、或已注册角色，不必事先注册。未注册的请一并给 returnerRace（[derivedType-装饰子项]race-装饰子项 格式，混血以 X 分隔）；已注册角色可省略，两者都缺时视同与承载者同族。'
      + '\n条件：承载者必须处于月经阶段（卵泡期/排卵期/黄体期/月经期/乏情期）或无经期；她自己正在别人体内、或已在回归期时不可。returner 已在别人体内时不可再次回归，也不能回归自己的子宫。承载者子宫内已有的胎儿、残留精液与卵子会被直接净空。'
      + '\n之后承载者进入「回归期」：孕肚大小 10、胎重 3.0（都是上限），在 hours 小时内线性回落，随后转入胚前期第一天，照一般妊娠推进。hours 是故事内经过的时间，不小于 0，要靠 bsPassedTime 推进；传 0 表示瞬间完成（角色对这段过程无知觉）。回归期中不能植入其他胚胎。'
      + '\n该胎的母方为承载者、父方为 returner，种族照常混血，并带 rebirth 标签。returner 若是已注册角色，天赋会传给这一胎（技能不传），并且会被冻结：设为离场、停止一切阶段推进，期间对她使用生理类工具一律无效；用 bsSetCharacterPresence 设回在场即可解除冻结。'
      + '\n回归期不受子宫压力影响，不会自然流产；此时呼叫 bsAbortion 代表回归者被消化吸收：不会被排出，已注册的角色维持冻结、并入承载者体内，承载者回到卵泡期。转入胚前期后就是正常胎儿，流产按一般流产处理。',
    input_schema: {
      type: 'object',
      properties: {
        female: { type: 'string' },
        returner: { type: 'string' },
        returnerRace: { type: 'string' },
        hours: { type: 'number' },
      },
      required: ['female', 'returner'],
      additionalProperties: false,
    },
  },
  {
    name: 'bsChildbirth',
    description: '剧情写到剖腹、手术取胎、急救取出胎儿时用这个（省略 mode 或 mode=surgical）：胚前期起任何妊娠阶段都可以，不必等发动或进入产程，孕晚期排定的剖腹也算。让角色立即结束分娩并进入产后恢复，把剩余胎儿转为 children 记录；产程自然结束时系统自己记为自然产，不用调用。'
      + 'mode=natural 只用来同步剧情：剧情已经写出阴道自然分娩、系统却还在临产期、产兆前驱或第一产程，没走到第二产程时用它一次结束，记为自然产；已在第二产程时改用 bsAssistFetalPosition（action=extract）同步。胚前期、孕早期、孕中期不能自然分娩。胎盘完全前置或共生核扎根堵住宫颈口时不能用自然产同步，需手术产（mode=surgical）。在场且开启真实分娩时，自然同步若遇上嵌入宫壁的产后组织（胎盘植入、共生核嵌合），孩子照记但停在第三产程等处置。'
      + '第三产程（胎儿都生完、afterbirth 还有待排的产后组织）：mode=surgical（或省略）＝剧情明确写到人工剥离、刮宫、手术取出时处置全部待排组织并进入产后观察，不会重复登记孩子或增加生产次数，清单已空时被拒绝；mode=natural＝剧情写到组织自己排出时同步，依序排到遇上嵌入宫壁的那件为止。afterbirth 里标「受阻」的那件只能 mode=surgical 处置，时间推进排不出来。'
      + '只有角色已着床进入妊娠阶段（胚前期起，含产兆前驱与各产程）才能调用；月经阶段、着床前、回归期都会被拒绝，此时不得叙述成已经生产。',
    input_schema: {
      type: 'object',
      properties: {
        female: { type: 'string' },
        mode: { type: 'string', enum: ['surgical', 'natural'] },
      },
      required: ['female'],
      additionalProperties: false,
    },
  },
  {
    name: 'bsAssistFetalPosition',
    description: '剧情明确出现人工、器械或魔法的胎位操作，或胎儿有意识地自己转身、往上缩、往下钻、踢破胎膜时才调用；自然胎动与下降由 bsPassedTime 自动处理，「肚子下沉」「胎儿踢了一下」之类的描写不调用。每个动作都要通过检查才会生效，被拒绝时状态完全不变，叙事不得写成已成功。fetusIndex 从 0 起算，省略时作用于正在下降／即将娩出的那一胎。'
      + '\nactor=fetus：这一胎自己动（任何胎儿都可以），不消耗母体活力，但母体一样承受疼痛或心理压力；不能 extract，也解不开自己卡住的肩膀；产程中不能自己缩回或往下钻（下降交给宫缩），但仍可踢破胎膜；互锁的那一胎可以自己转开；其余限制同外力操作。省略即为外力操作。'
      + '\nrotate：转到 targetAngle（0/360 头位、180 臀位、90/270 横位），或用 backSide 转胎背，可同时给，至少给一个。已入盆只能校正 30° 以内，胎背只能前后对调、不能换左右（右后→右前）；卵生、胎转卵生是蛋，没有胎背，只能给 targetAngle；肩难产时可不给角度直接转动肩部解开卡点。'
      + '\nlift：往上托回一格；产兆前驱托高领头胎儿会把分娩延后，母体活力不足会被拒绝，并带来一阵剧痛。产程中已入盆的不能再托回；双胎互锁只能用 rotate 转开其中一胎。'
      + '\ndescend：往下推送一格；产兆前驱推送领头胎儿会缩短前驱，归零即进入第一产程；正式产程中不能用。'
      + '\nrupture：破水（每一胎有各自的羊膜，同卵共囊一起破）。只有产兆前驱且宫压已达上限的 66%，或第一／第二产程时才会生效；产兆前驱破水直接进入第一产程。剧情写到羊水流出、破水时必须调用，系统未确认前不要描写破水。孕中孕内胎的胎膜破了代表它被宿主在宫内生出来，不算母亲破水。'
      + '\nextract：第二产程把正在下降或娩出的先露单位助产拉出（普通胎囊未破会先破，同壳整颗娩出，保留现有卵膜与蛋壳），肩难产时也可以用。只娩出这个单位，一次结束全部用 bsChildbirth。剧情已写出这一胎自己生下来、系统却还在下降或娩出中时，也用 extract 同步，记为自然产；不要改用 bsChildbirth（那会记成手术产）。'
      + '\npush／rest：产妇自己用力推或停下来喘口气，第一、第二产程与第三产程娩出胎盘时有效，不必给 fetusIndex，不能由胎儿代劳。胎体下降与娩出不给时由系统自动轮替：累了就歇、缓过来再推，卡住时先歇着。所以这时平常的分娩描写一律不给 push：「配合宫缩用力」「抓着床沿使劲」「顺着节奏往下推」都算平常；只有剧情明确写到她不肯歇、硬撑着一直推才给 push，刻意停下不推才给 rest，给了就一直维持到下一胎开始下降或进入间歇期、第三产程，要排在这段时间的 bsPassedTime 之前。其余阶段预设休。推会累积用力疲劳（胎越大越快，越累越推不动），休息才消退，换阶段不归零。第二产程休息几乎不前进；第三产程用力让胎盘快一倍娩出，不用力也会照常娩出；第一产程与间歇期用力只白费力气，剧情写到她提早用力时才给。系统不替她扣活力，照剧情用 bsUpdateCharacterStatus 扣 vitality。'
      + '\nsibling：腹中两胎互动，只在剧情明确写到时用。fetusIndex 动手，otherFetusIndex 被动（省略时从挨着它的胎里随机取；两个都省略时随机一对）；两胎要直接挨着（同一排相邻，或前后排同一格），否则被拒绝；只限角色已知、已着床的胎儿，孕中孕的内胎只能和自己的宿主互动（不改胎位）。'
      + 'interaction=kick 踢一下（对方小幅偏转）、shove 推挤（可能换位，同一胎囊的始终连在一起）、cuddle 依偎（位置不变）。共用胎盘时踢、推挤得手的多分到一点供养，依偎拉回平均；各自一块时，推挤会压住对方胎盘一两天（推回去或依偎也会松开）；产兆前驱以后不再抢。不改亲和与健康，不消耗母体活力；每个故事小时最多成功一次。'
      + '\nknock：胎儿顶、敲自己的供养器官多讨养分，只在剧情明确写到某一胎一下下往同一处顶时用，给 fetusIndex。胎盘：健康稍增，母亲下腹发紧、又饿又渴（抵免饮食的衍生种族改成 flux 涌上来）、有胎动痛；卵胎生的卵黄：健康稍增、卵黄吃得快，母亲不会因此饿；卵生系未结壳时敲卵黄，结壳后先试壳，成熟后可能催产；共生核依距离和完整度召唤、协助凝聚或共鸣取养；卵黄先吃完、还没破壳的卵胎生改敲卵膜（只磨薄、不补，磨穿整颗一起孵出）；已在宫内孵出的幼体改敲宫壁：缺奶时母亲多分泌一点子宫乳（跟着又饿又渴），孕周够大时顺带推高宫压催产，只有最前排或最后排够得到。器官每次磨损一点，磨损过度就不再敲；同一胎几个小时内只能一次；胎盘太远够不到；孕早期（头三个月）、产兆前驱以后不能用。系统也会在镜头外自己敲，不必补记。只写母亲的体感，不写胎儿在想什么。'
      + '\ncore：仅在剧情明确发生共生核互动时给 coreEvent 与 fetusIndex。两颗游离核共同呼唤 joint_call，剧情干涉合流 story_fusion，同核两胎从相反方向同时召唤 opposite_summon，三者都要另给 otherFetusIndex；共核成员主动请求分离 voluntary_separation，剧情明确干涉分裂 story_interference，只给一胎。呼唤共用敲击冷却与召唤额度，不另调 knock。同一事件只报一次，不以重试强制成功；严重供养不均、剧烈外伤、依偎和强力推挤由系统判定，不重复报。产兆前驱及产程停用。'
      + '\ndevour：同胞相残，只在追踪提示过「腹中饿极了的幼体躁动不安」之后的下一轮起、剧情明确写到母亲没能及时让它们吃上东西时用，不必给 fetusIndex；刚提示的同一轮不用，要先给母亲介入的机会。系统会重新检查，条件已经消失就什么都不发生。产兆前驱与产程中不会发生。'
      + '\ntighten：假宫缩，剧情写到肚子一阵阵发紧、发硬时调用，不必给 fetusIndex。胎量够大起（人类型约孕 20 周，早熟型更早、晚成型更晚）到延产期有效，产兆前驱以后的宫缩是真的、会被跳过。只是画面事件：不推产程、不改宫压与健康、不耗活力、没有疼痛与心理压力。不规律、不会越来越密越强，休息、喝水、换姿势会缓解；知道怀孕的人在临产期可能误以为要生了。'
      + '\n其余操作都会带来瞬时的疼痛（产程中）或心理压力（孕期），描写不得超过系统给出的疼痛等级。',
    input_schema: {
      type: 'object',
      properties: {
        female: { type: 'string' },
        action: { type: 'string', enum: ['rotate', 'lift', 'descend', 'rupture', 'extract', 'push', 'rest', 'sibling', 'tighten', 'knock', 'core', 'devour'] },
        coreEvent: { type: 'string', enum: ['joint_call', 'story_fusion', 'voluntary_separation', 'opposite_summon', 'story_interference'] },
        fetusIndex: { type: 'integer' },
        otherFetusIndex: { type: 'integer' },
        interaction: { type: 'string', enum: ['kick', 'shove', 'cuddle'] },
        targetAngle: { type: 'number' },
        backSide: { type: 'string', enum: ['左前', '右前', '左后', '右后'] },
        actor: { type: 'string', enum: ['assist', 'fetus'] },
      },
      required: ['female', 'action'],
      additionalProperties: false,
    },
  },
  {
    name: 'bsFetalEvent',
    description: '记一件剧情明确写到、影响腹中胎儿的事，一次一件；吃、睡、排泄等需求照料系统已自动计入，不要记。'
      + 'kind——亲和：bonding 亲近（抚摸、哼歌、说话、胎教，胎儿回应或安静下来）、estrangement 疏离（母体排斥、拒绝这一胎，或胎儿对她排斥、不安乱动；安抚不了照剧情记疏离或不记）；'
      + '伤害：substance 酒、药物、毒，trauma 腹部外伤，overexertion 过劳或剧烈运动，illness 生病，curse 诅咒或腐化，other_harm 其他；'
      + '照料：medicine 安胎药或补品，treatment 直接治疗，rest 休养，blessing 祝福或治疗魔法，other_care 其他。只做检查没有治疗的不记（检查用 bsReproductiveExam）；药效已用 bsReproductiveIntervention、器官修复已用 bsReproductiveCare 结算过的同一件事不再记。'
      + '器官与羊水的直接损伤、修复、增减用 bsReproductiveCare，不在这里记。'
      + '胎转卵生在决定前，剧情明确影响转卵倾向才用 eggTransition，_increase 鼓励转卵、_decrease 偏向生胎，不加减健康。其余类别的'
      + 'change 只看程度 slight／significant／severe，方向由 kind 决定（increase、decrease 都可）。毒物、生病、诅咒孕早期最重，胚前期是全有或全无（每一胎要么停止发育、要么毫发无伤）；外伤、过劳孕晚期最重，另加宫压。'
      + '程度按母胎双方的种族与世界设定判断，不按人类常识：对该族无害的不记（矮人照常豪饮、火系胎儿不怕高温），格外致命的加重（魔族遇圣水、狼人遇银）。'
      + 'fetusIndex 按可见的 fetuses 从 0 起算；省略时伤害与照料作用于全部胎儿，亲和作用于随机一胎。角色不知道自己怀孕也照样结算。'
      + '同一天同一 kind 只结算一次；亲和与照料 7 天内重复会递减，每胎每天亲和最多 ±2、照料最多 +10。'
      + 'time 为故事日期；content 一句白描，例如「她不知道自己怀孕，在酒馆喝了半夜」；pin=true 用于之后每轮都该看到的大事（中了诅咒、确诊重病）。'
      + '补写镜头外事件：pregnant.pendingOffscreen 是系统照护理方针在镜头外补上的日常起伏，数值已结算；给 routineId 补一句 content，写她这段时间可能做了什么（照时段、有利或不利、她知不知道自己怀孕，贴合世界观与处境；不知道怀孕时写她不知情的平常举动），不要写成具体场景，不能改方向或否决；只需 female、routineId、content。其余情况 time、kind、change 必填。',
    input_schema: {
      type: 'object',
      properties: {
        female: { type: 'string' },
        time: { type: 'string', minLength: 1 },
        kind: { type: 'string', enum: [...FETAL_EVENT_TOOL_KINDS] },
        change: { type: 'string', enum: [...FETAL_EVENT_CHANGES] },
        fetusIndex: { type: 'integer', minimum: 0 },
        content: { type: 'string', minLength: 1 },
        pin: { type: 'boolean' },
        routineId: { type: 'string' },
      },
      required: ['female', 'content'],
      additionalProperties: false,
    },
  },
  {
    name: 'bsReproductiveCare',
    description: '剧情明确写到用法术、手术、药剂、器具或外力，直接对生殖器官或羊水做一次处置时用，一次一项。胎儿健康、外伤、过劳、安胎休养用 bsFetalEvent；持续的药效用 bsReproductiveIntervention；人工破膜用 bsAssistFetalPosition。'
      + 'policy 是护理方针，不是一次处置：她怀孕（含假孕）期间镜头外整体怎么养胎，剧情看得出态度才设，变了再设，没变不重复；abusive 刻意伤害胎儿或自己（勒腹、绝食、酗酒、故意过劳想打掉）、neglect 不在乎、排斥或顾不上、normal 照常过日子、attentive 用心、devoted 悉心安胎（卧床静养、专人照料）、reset 拿掉方针改照她的认知推；与她知不知道怀孕无关，也不改她的认知。'
      + 'target 与 operation——prolapse 宫脱：strain_slight／strain_significant／strain_severe 剧情让子宫往下脱（提重物、魔物拖拽、诅咒），reduce 把脱出外口（III 度以上）的推回去，support 托住（托环、束带、魔法，可给 hours，省略 14 天），repair 手术或治愈魔法修复、之后要休养；第二产程高宫压下用力、阴道分娩、剑比鞘大造成的由系统算，单纯宫压高不会脱。'
      + 'analProlapse 脱肛（含痔疮）与肛裂：操作同上，strain 剧情让肛门往外脱，reduce 把 III 度的推回去，support 护理托住（坐浴、药膏、垫托、魔法），repair 手术或治愈魔法，连肛裂一起好；便秘、分娩、剑太大的肛交造成的由系统算，平常排便用 bsAdjustMetabolism。'
      + 'fluid 羊水：increase／decrease，只记新发生、系统没结算过的直接增减（轻 10%、中 25%、重 50% 正常量），之后自然回到原本趋势；产检读值、持续状态、破水、漏液都不记。'
      + 'placenta 胎盘、core 共生核、shell 蛋壳：damage 直接受损、repair 修复（完整度轻 3、中 8、重 15 点）；胎盘机能归零仍可修；蛋壳只在妊娠期间、已成形时有效，修壳不补卵黄、内膜与成熟度。'
      + 'amnion 羊膜：只有 repair（未破时轻 5、中 10、重 15 点），已破的不能修。cervix 宫颈封闭度：只有 repair（轻 5、中 10、重 15 点），临产期最多修到 60、逾期 40，产兆前驱与产程中无效。'
      + '除 policy、prolapse 与 analProlapse 外都要给 degree。fetusIndex 按可见的 fetuses 从 0 起算，共用的胎盘、核、蛋、羊膜囊只算一次；全体受影响才省略；policy、cervix、prolapse 与 analProlapse 不给。'
      + '同一个器官每个故事日每个方向只结算一次，先受损、当天再治疗可以。同一件事已用 bsFetalEvent 的 trauma、overexertion 记过的，系统已连带扣了器官，不要再记损伤；没有明写伤到器官时也不要自己推定。'
      + 'content 一句白描；time 为故事日期。',
    input_schema: {
      type: 'object',
      properties: {
        female: { type: 'string', minLength: 1 },
        time: { type: 'string', minLength: 1 },
        target: { type: 'string', enum: [...CARE_TARGETS] },
        operation: { type: 'string', enum: [...CARE_OPERATION_KEYS] },
        degree: { type: 'string', enum: [...CARE_DEGREES] },
        fetusIndex: { type: 'integer', minimum: 0 },
        hours: { type: 'number', exclusiveMinimum: 0, description: '只给 prolapse、analProlapse 的 support：托住多久（小时）。' },
        independentCause: { type: 'boolean', description: '只给 fluid：剧情另有破水、自然外漏以外的独立干预直接改变羊水时才给 true。已破囊的减量、本批刚破囊的增减没有它不结算；不得为重试补填。' },
        content: { type: 'string', minLength: 1 },
        pin: { type: 'boolean' },
      },
      required: ['female', 'time', 'target', 'operation', 'content'],
      additionalProperties: false,
    },
  },
  {
    name: 'bsIncubateEgg',
    description: '剧情明确写到待孵蛋换了孵法、换了人、换了冷热或受了伤，或破膜后决定保育、放弃时才用；孵化进度由 bsPassedTime 自动累积，照原样孵着不用调用，也不能用它催破壳、定性别或判死活。'
      + 'site：environment 放在环境里，不需要有人孵，也用来写孵的人或带着的人把蛋原地放下；brood 抱孵，由人贴身抱着或趴着孵；pouch 袋孵，放进育儿袋，孵得快一倍，孵化者要有育儿袋。'
      + 'holder 只给 brood、pouch：谁在孵，可以是别的已登记角色或精方，孵法不变时省略就沿用原本的人，其余省略是产下它的母体；换人接手（包括母体自己接回来）都写明 holder。刚产下的蛋已照产蛋者的习性自动决定谁孵（看 hatchingEggList 的 care），剧情写法不同才改。只是搬运、看守、坐在巢边都不算孵。交给别人、取回、转手都是同一个写法，已孵的进度照算。'
      + 'heat 是环境孵时这几颗蛋周围的冷热（cool 冰窖雪地、mild 适中、hot 沙滩温泉火山沙），持续到下次改变，省略就跟巢穴设备或季节走；只改冷热时可以不给 site。抱孵、袋孵看孵化者身边的冷热，改用 bsUpdateCharacterStatus 的 envHeat。'
      + 'nestHeat 是整个巢的控温设备（剧情写明开了加热器、制冷法阵这类；off 关掉），eggIds 给巢里任一颗蛋，要单独调用；光是地名或天然热源不算设备。蛋要搬到别处先用 bsTransferEgg。'
      + 'damage 记蛋产下后新受的伤（摔落、撞击、被压、被啄咬）：slight 裂痕、significant 明显裂开、severe 碎了一大片、broken 连内膜都破了；一件事记一次，还在腹中的蛋不用这个。'
      + 'repair 记已经修补完成的外壳：slight 蜡或树脂封住小裂、significant 固定并填补裂缝、severe 人工蛋壳或高阶魔法重建；只是提到裂痕或打算修都不算，内膜破了就修不了，不能和 damage 同时给。'
      + 'rescue、decline 只用在 hatchingEggList 里有 rescue 栏的蛋（内膜已破、还不能离壳）：剧情写到有人抢救照料就给 rescue=true，明确放弃才给 decline=true，没写就不要调用，蛋会停着等；memberIds 照 rescue 栏的 memberId，省略就是壳里全部。重复保育不会增加额度。'
      + 'eggIds 照 hatchingEggList 的 id，一次可以给多颗；有一颗不成立就整批不改。',
    input_schema: {
      type: 'object',
      properties: {
        eggIds: { type: 'array', items: { type: 'string' }, minItems: 1 },
        site: { type: 'string', enum: ['environment', 'brood', 'pouch'] },
        holder: { type: 'string' },
        heat: { type: 'string', enum: ['cool', 'mild', 'hot'] },
        nestHeat: { type: 'string', enum: ['cool', 'mild', 'hot', 'off'] },
        damage: { type: 'string', enum: ['slight', 'significant', 'severe', 'broken'] },
        repair: { type: 'string', enum: ['slight', 'significant', 'severe'] },
        rescue: { type: 'boolean' },
        decline: { type: 'boolean' },
        memberIds: { type: 'array', items: { type: 'integer' } },
      },
      required: ['eggIds'],
      additionalProperties: false,
    },
  },
  {
    name: 'bsTransferEgg',
    description: '剧情明确写到待孵蛋被搬到别处、寄放、带走、偷走、调包或下落不明时才用；只改蛋在哪里，血缘、进度与伤都跟着蛋走。搬过去之后一律改为环境孵，另外有人抱孵、袋孵或要调温，成功后再用 bsIncubateEgg。原地换孵法、原地放下、直接交给别人孵都不用这个，用 bsIncubateEgg。'
      + 'destination：具名地点直接写地名（如「温泉石洞」，第一次出现会自动建成巢，同名的沿用）；已知巢用 {"type":"nest","nestId":"nest-1"}；有人随身带着用 {"type":"carried","name":"人名"}；去向不明用 {"type":"unknown"}。'
      + 'exchangeEggIds 只用在两个巢互换：eggIds 都来自同一个巢、搬去 destination 那个巢，exchangeEggIds 是原本在那里、要换回来的蛋。'
      + '瞒着蛋主做的给 secret=true 与 actor（动手的人）：蛋主没发现之前，角色视角不会提到。'
      + 'eggIds 照 hatchingEggList 的 id，一次可以给多颗；有一颗不成立就整批不动。'
      + 'childIds 是另一种用法，和 eggIds 二择一：剧情明确把已出生的幼体托付、转交给有育儿袋的人放进袋里，或由生母接回时用，照 pouchChildList 的 id，destination 固定写 {"type":"pouch","name":"接手者"}，不给 exchangeEggIds、actor、secret。抱一下、探望、暂时离开、把头探出袋口都不算；没命名又分不清是哪一个就不要调用。离袋日从出生算，换人不会重算，也不用再调用 bsIncubateEgg。',
    input_schema: {
      type: 'object',
      properties: {
        eggIds: { type: 'array', items: { type: 'string' }, minItems: 1 },
        childIds: { type: 'array', items: { type: 'string', minLength: 1 }, minItems: 1 },
        destination: {
          anyOf: [
            { type: 'string', minLength: 1 },
            {
              type: 'object',
              properties: {
                type: { type: 'string', enum: ['nest', 'carried', 'unknown', 'pouch'] },
                nestId: { type: 'string' },
                name: { type: 'string' },
              },
              required: ['type'],
              additionalProperties: false,
            },
          ],
        },
        exchangeEggIds: { type: 'array', items: { type: 'string' } },
        actor: { type: 'string' },
        secret: { type: 'boolean' },
      },
      required: ['destination'],
      additionalProperties: false,
    },
  },
  {
    name: 'bsGrowBody',
    description: '记下角色身材与体质的长期变化：发育长高、骨架长开、发福或消瘦、长年锻炼、久病体弱、经产后身材没恢复或慢慢恢复。female 与 male（已建档的精方）二选一，双身份填哪边都一样，是同一具身体。'
      + '每个人每个季度最多成功一次，看状态里的 bodyGrowth（本季可记一次／已记过、下次何时）；已记过就不要调用。换季只是可以再记，剧情没写到变化就不用记。'
      + '每项给变化量（+1、-10 这种），不给绝对值，至少给一项，一次把这一季的变化都写进来；改的是孕前基准，孕期与产后的变化系统照算、叠在上面。'
      + '人人都有：frame 骨架、build 体重比例、muscle 肌肉量、bust 胸部（每 10 一个罩杯）、hip 臀部都是 0–100 的变化；bodySize 体型（身高）变化，人类每 0.5 约 15 公分；vitalityLevel、psyStressLevel 为 1–7 的等级变化。肌肉、体重、活力互相独立，练壮了给 muscle，不会因为活力高就有肌肉。'
      + '卵方另有 eggQuality 卵子品质变化（范围 0.25～4，1 为一般：年纪大了变差（四十岁前后下降最快）、久病或受伤变差、长期调养、修炼或受祝福变好；改的是天生基准，下一轮周期起生效）。'
      + '精方另有 swordOffset 剑偏移变化（范围 −2～+2，步长 0.5：发育、魔法强化、受伤）、spermQuality 档案精子品质变化（范围 0.25～4，1 为一般：年纪大了变差、长期调养或用药变好）。'
      + '幅度照该种族与年龄判断，系统不设上限：少年期可能长很多，长生种成年后多半几乎不变，成年人类多半只有体重、肌肉、活力会动。一时的状态（饿瘦几天、累垮）不要记。男女体格不在这里改；法术、药物让身体当场变样的用 bsPhysiology action=body。'
      + 'reason 一句话写为什么变，会记成一条认知（经历）；time 为故事日期。',
    input_schema: {
      type: 'object',
      properties: {
        female: { type: 'string' },
        male: { type: 'string' },
        time: { type: 'string', minLength: 1 },
        reason: { type: 'string', minLength: 1 },
        vitalityLevel: { type: 'integer' },
        psyStressLevel: { type: 'integer' },
        frame: { type: 'number' },
        build: { type: 'number' },
        muscle: { type: 'number' },
        bust: { type: 'number' },
        hip: { type: 'number' },
        bodySize: { type: 'number' },
        swordOffset: { type: 'number' },
        spermQuality: { type: 'number' },
        eggQuality: { type: 'number' },
      },
      required: ['time', 'reason'],
      additionalProperties: false,
    },
  },
]);

// ── 原生工具调用：检查清单 ─────────────────────────────

/** 提交逐角色检查清单（原本的 character_checks）的工具；不派发给工具层 */
export const CHARACTER_CHECKS_TOOL_NAME = 'bsReportCharacterChecks';

export const CHARACTER_CHECKS_TOOL = Object.freeze({
  type: 'function',
  function: {
    name: CHARACTER_CHECKS_TOOL_NAME,
    description: '提交本轮的逐角色检查清单：对 tracked_females 中每名角色恰好写一笔检查结论。只记录结论，不改变任何状态；真正的更新仍要用其他工具。每轮最后调用一次。',
    parameters: {
      type: 'object',
      properties: {
        checks: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              female: { type: 'string' },
              status: { type: 'string', enum: ['no_change', 'updated', 'present', 'offscreen'] },
            },
            required: ['female', 'status'],
          },
        },
      },
      required: ['checks'],
    },
  },
});

/** 接在系统提示词末尾：系统提示词可由使用者自订，里面写的仍是文本 JSON 的输出格式，这里说明本轮改用工具调用 */
export function buildNativeToolInstruction() {
  return [
    '[本轮输出方式：工具调用]',
    '- 本轮的可用工具已通过请求的 tools 参数提供（即上文所说的 available_tools），请直接用工具调用完成更新，不要在正文里输出 JSON。',
    '- 这是唯一的一次回复：你不会收到任何工具结果，也没有下一轮。必须在这一次回复里同时发出本轮全部的工具调用，不要只调用一个就停下等结果。',
    '- 可以同时调用多个工具，同一个工具也可以调用多次；调用的先后顺序就是执行顺序（例如先调用 bsPassedTime）。',
    `- 在同一次回复的最后调用一次 ${CHARACTER_CHECKS_TOOL_NAME}，提交上文所说的 character_checks；它表示本轮的调用已经全部发出。`,
    `- 没有任何状态需要更新时，只调用 ${CHARACTER_CHECKS_TOOL_NAME}。`,
  ].join('\n');
}

// ── 原生工具调用：备装与起始着衣的提交工具 ─────────────

export const WARDROBE_PREP_TOOL_NAME = 'bsSubmitWardrobePrep';
export const STARTING_OUTFIT_TOOL_NAME = 'bsSubmitStartingOutfit';

function findToolSchema(toolDefinitions, name) {
  const tool = (Array.isArray(toolDefinitions) ? toolDefinitions : []).find((entry) => entry?.name === name);
  const schema = tool?.input_schema;
  return schema && typeof schema === 'object' && !Array.isArray(schema) ? schema : null;
}

/** 备装的提交工具：参数就是文本协议的 { items, remove }，衣物结构取自 bsAddWardrobeItem，丢弃的 id 与 bsChangeOutfit 的 discardItemIds 同型 */
export function buildWardrobePrepSubmitTool(toolDefinitions) {
  const item = findToolSchema(toolDefinitions, 'bsAddWardrobeItem')?.properties?.item;
  const itemId = findToolSchema(toolDefinitions, 'bsChangeOutfit')?.properties?.discardItemIds?.items;
  if (!item || !itemId) return null;
  return {
    name: WARDROBE_PREP_TOOL_NAME,
    description: '提交本次备装结果，只调用一次。items 是要新增或更新的衣物；remove 是要丢掉的既有衣物 id 与原因。没有要新增或丢掉的就给空数组。',
    parameters: {
      type: 'object',
      properties: {
        items: { type: 'array', items: item },
        remove: {
          type: 'array',
          items: {
            type: 'object',
            properties: { id: itemId, reason: { type: 'string' } },
            required: ['id', 'reason'],
            additionalProperties: false,
          },
        },
      },
      required: ['items', 'remove'],
      additionalProperties: false,
    },
  };
}

/** 起始着衣的提交工具：参数就是文本协议的 { currentOutfit }，main 与 accessories 的结构取自 bsChangeOutfit */
export function buildStartingOutfitSubmitTool(toolDefinitions) {
  const outfit = findToolSchema(toolDefinitions, 'bsChangeOutfit')?.properties;
  if (!outfit?.main || !outfit?.accessories) return null;
  return {
    name: STARTING_OUTFIT_TOOL_NAME,
    description: '提交这名角色此刻的起始着衣，只调用一次。nude=true 表示全裸，此时不给 main 与 accessories。',
    parameters: {
      type: 'object',
      properties: {
        currentOutfit: {
          type: 'object',
          properties: {
            nude: { type: 'boolean' },
            main: outfit.main,
            accessories: outfit.accessories,
            wearState: outfit.wearState || { type: 'string' },
          },
          additionalProperties: false,
        },
      },
      required: ['currentOutfit'],
      additionalProperties: false,
    },
  };
}

/** 接在提交类流程的系统提示词末尾：系统提示词仍要求输出 JSON，这里说明改由工具参数交这份 JSON */
export function buildSubmitToolInstruction(name) {
  return [
    '[本次输出方式：工具调用]',
    `- 调用一次 ${name} 提交结果：它的参数就是上文要求输出的那份 JSON（结构、字段与取值规则都照上文），不要在正文里输出 JSON。`,
    '- 这是唯一的一次回复，不会收到工具结果，也没有下一轮：整份结果在这一次调用里交完。',
  ].join('\n');
}
