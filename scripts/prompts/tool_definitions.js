// 送给模型的工具说明集中在这里：追踪工具（TOOL_DEFINITIONS），以及原生工具调用时附加的
// 检查清单、备装、起始着衣三个提交工具与它们的使用说明。
// 这里只放「模型看到什么」；工具的执行逻辑在 tools.js，原生工具的转换与解析在 native_tools.js。
import { FETAL_EVENT_CHANGES, FETAL_EVENT_KINDS } from '../fetal_health.js';

/** 八意的分级（1.5.4）：加减同一种写法 */
const GRADES = Object.freeze(['slight_increase', 'significant_increase', 'severe_increase', 'slight_decrease', 'significant_decrease', 'severe_decrease']);

// ── 追踪工具 ─────────────────────────────────────────

/** 生殖干预（1.5.3）每种效果给模型的说明；工具只送开放的那几种 */
export const REPRO_EFFECT_TOOL_TEXT = Object.freeze({
  phase: 'phase 切换月经相关阶段（stage 只接受卵泡期、排卵期、黄体期、月经期、乏情期、产后恢复、假孕期；外力催经、被咒假孕、封印进乏情，或正文写她来月经了而状态不符时对齐；已有胎儿或受精进行中、真妊娠、回归期、产兆前驱、产程时会被拒绝）',
  emergency: 'emergency 事后避孕（仅着床前、处理服药前已有的接触；越晚越差、着床后无效；服药不等于成功，结果由系统结算，下一次叙事才提示）',
  pill: 'pill 避孕药（女方抑制排卵；男方每次射精照可靠度让精液失去活性；照世界基准的可靠度）',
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

export function describeReproductiveInterventionTool(allowed = Object.keys(REPRO_EFFECT_TOOL_TEXT)) {
  const keys = allowed.filter((key) => REPRO_EFFECT_TOOL_TEXT[key]);
  const lasting = keys.filter((key) => !['phase', 'emergency', 'abortifacient', 'induce'].includes(key));
  return '生殖干预：剧情里吃了药、用了法术或外力改变生殖状态，或照正文对齐月经阶段时调用。只有世界观里存在、剧情确实使用了才调用，不得引入世界观没有的药或手段。'
    + '药不分男女：female 填谁吃的药，可以是已注册的卵方，也可以是精方档案的名字；避孕、助孕、催情对男方也有作用，其他效果只作用在女方，扶她两侧都套。'
    + 'stop=true 是停药：剧情写到她停了某种药，drug 填药名（或 effect 填效果）就提早结束那一笔；不算药，随时可用。'
    + 'payload.drug_catalog 有列药时，drug 只能填名录里的药名，效果照名录（不必再给 effect）；名录是空的才直接给 effect。'
    + `\neffect：${keys.map((key) => REPRO_EFFECT_TOOL_TEXT[key]).join('；')}。`
    + '\nstrength：light、normal、strong（省略为 normal）。'
    + (lasting.length ? `${lasting.join('、')} 生效到期为止（days 或 hours 是持续时间，省略照名录或预设），其余立即结算、不留在身上。` : '全部立即结算、不留在身上。');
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
    description: '为单一角色追加一条主观日记。time 是日记的日期标题，不是具体钟点；请填写故事内日期、年月日、某日/第几天等，不要填 HH:mm、午後 这类时刻。同一角色每个故事日（24 小时）最多只能写一篇；若当天已写过，不得再次调用。content 应像角色事后写下的日记，不是即时心声或旁白，一两段、约 100–150 字，不要长篇；通常在跨日后回顾昨日，重大事件或 notify 提醒时也应写成事后补记。角色不在场也可以写。',
    input_schema: {
      type: 'object',
      properties: {
        female: { type: 'string' },
        time: { type: 'string' },
        content: { type: 'string' },
      },
      required: ['female', 'time', 'content'],
      additionalProperties: false,
    },
  },
  {
    name: 'bsUpdateCharacterStatus',
    description: '对单一角色的活力、情压、性欲、宫压做增减更新。会联动代谢累积、高潮排卵、羊膜耐久警告等状态。'
      + '剧情中角色确实达到高潮时传 options.orgasm=true：系统把性欲推到上限、结算高潮排卵（每周期有冷却，按当下活力排出），之后性欲归零；同一段性事里多次高潮只传一次。不要用减少 libido 代替高潮。'
      + '四个数值传入的都是「变化量(delta)」而不是目标值：当前 vitality=80 传 -10 会变成 70，不是设为 -10。'
      + '结果会被夹在该角色的上限内，上限随其 vitalityLevel／psyStressLevel 与妊娠状态而不同，可从 existing_state 的 *_interpret 与上限文字判断，不必自行计算。',
    input_schema: {
      type: 'object',
      properties: {
        female: { type: 'string' },
        options: {
          type: 'object',
          properties: {
            vitality: { type: 'integer' },
            libido: { type: 'integer' },
            uterinePressure: { type: 'integer' },
            psyStress: { type: 'integer' },
            orgasm: { type: 'boolean' },
          },
          additionalProperties: false,
        },
      },
      required: ['female', 'options'],
      additionalProperties: false,
    },
  },
  {
    name: 'bsAddWardrobeItem',
    description: '向单一角色的长期衣柜添加或更新衣物，无需先准备衣柜。main 是一套完整基础衣着，可用 parts 列出组成，fitProfile 使用隐藏四档与支撑/容身/方便档位。accessory 使用 category，effects 最多两项。新增可省略 id；更新传整数 id 或准确名称。以 id 或名称引用正在穿的临时衣物时，会把它转为长期衣物（id 与穿着不变），用于借来的衣服被送下等情况。note 只写稳定外观与来源。maternity=true 只给专为巨大孕肚设计的特制品（孕肚托、魔法伸缩布料、特制孕妇装等）：穿着任一件时，这套衣着四维的上限由 10 放宽到 15，叠得够高才压得住爆表的孕肚；一般孕妇装不要标。',
    input_schema: {
      type: 'object',
      properties: {
        female: { type: 'string' },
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
                support: { type: 'string', enum: ['none', 'normal', 'strong'] },
                capacity: { type: 'string', enum: ['tight', 'fitted', 'stretch', 'loose'] },
                convenience: { type: 'string', enum: ['inconvenient', 'normal', 'convenient'] },
              },
              additionalProperties: false,
            },
            category: { type: 'string', enum: ['underwear', 'outerwear', 'footwear', 'headwear', 'ornament', 'support', 'other'] },
            effects: { type: 'array', maxItems: 2, items: { type: 'string', enum: ['masking_up', 'masking_down', 'support_up', 'support_down', 'capacity_up', 'capacity_down', 'convenience_up', 'convenience_down'] } },
            maternity: { type: 'boolean' },
          },
          required: ['name', 'note', 'slot'],
          additionalProperties: false,
        },
      },
      required: ['female', 'item'],
      additionalProperties: false,
    },
  },
  {
    name: 'bsChangeOutfit',
    description: '原子更换单一角色的当前穿着，无需先准备衣柜。可用 mainItemId/配件 id 或准确名称引用既有衣物，也可在 main 与 accessories 直接建立并穿上新衣；scope=owned 收入衣柜，temporary 只存在当前穿着。mainItemId=0 是明确全裸，null 是衣着未记录。accessoryItemIds 覆盖整表，add/removeAccessoryItemIds 增量穿脱。wearState 只是 12 字内的动态状态标签。新建的 main 或 accessories 可带 maternity=true 表示特制孕妇用品（规则同 bsAddWardrobeItem）。'
      + 'discardItemIds 从长期衣柜永久删除衣物（id 或准确名称）：剧情中被撕毁报废、丢弃、送人、卖掉、遗失、被没收，或角色明确把穿不下的衣服收起不再穿时才给；只是脱下、换下、弄脏送洗不要删。同一次调用先换装再删，所以正在穿的衣物被毁时一并给 mainItemId／removeAccessoryItemIds 换下；删掉仍穿着的主衣装会变成衣着未记录。id=0（全裸）不能删。只删衣物不换装时只给 female 与 discardItemIds。',
    input_schema: {
      type: 'object',
      properties: {
        female: { type: 'string' },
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
                support: { type: 'string', enum: ['none', 'normal', 'strong'] },
                capacity: { type: 'string', enum: ['tight', 'fitted', 'stretch', 'loose'] },
                convenience: { type: 'string', enum: ['inconvenient', 'normal', 'convenient'] },
              },
              required: ['masking', 'support', 'capacity', 'convenience'],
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
              category: { type: 'string', enum: ['underwear', 'outerwear', 'footwear', 'headwear', 'ornament', 'support', 'other'] },
              effects: { type: 'array', maxItems: 2, items: { type: 'string', enum: ['masking_up', 'masking_down', 'support_up', 'support_down', 'capacity_up', 'capacity_down', 'convenience_up', 'convenience_down'] } },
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
      required: ['female'],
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
    description: '记录单一角色的认知或更新长期关系/孩子。female、action、time 必填。她得知、确认或相信自己怀孕的那条 cognition 必须附 prenatalCare（没什么特别就给 normal），之后养胎态度改变再附。cognition 需 method、content：记角色感知、猜测、被告知或检查解读，也记她对生殖、性与母职的心境转变（附 psychology），允许错误与矛盾，不执行检查、不改真实胎父/胎数/孕程。date/breakup/marry/divorce 需 partner，一次一人，不连带修改其他关系。child 只改名：需已存在的 childIndex（从0起）及 name。claim 记胎父认定：fetusIndex（胎儿，从0起，按当前可见顺序）或 childIndex（已出生的孩子）二择一，content 必填，用一句白描写角色认定孩子是谁的、为什么这样认定；若告诉了谁、对方相信、怀疑、否认还是认领，也写进这句，不必一定有告知对象。selectedFather 为她自己心里认定的父亲，可以是未注册人物，null 取消，省略保留；认定可以与真相不符。对外说法与心里认定不同时（谎称、隐瞒），selectedFather 仍记心里的认定，对外怎么说写进 content，例如「她心里认定是乙的，却对甲谎称是甲的」；心里认定改变（独自想通、起疑、改认）也用 claim 记，不改用 cognition。不改遗传父方，也不代表任何人知道真相。之后改认定或对方态度改变就再记一笔，不改旧纪录。各 action 参数互斥。认知纪录较多时只会送你最近几条、钉选的条目与一行更早纪录的摘要。认知实际进月经刷新，关系、孩子与胎父认定长期保留。transform 记血脉／衍生类型的转化（被初拥、觉醒、被净化、改宗、修炼突破、改造…），只在剧情明确写到时用，一般变强不用；female 也可以是已注册的精方（只改他的档案，不会排斥）：需 derivedType 与 content（一句白描写怎么转化的），转化者是人时给 partner（转化者不必是同一种衍生：工程师改造出机械、施咒者下咒缚）；要花时间的给 hours，而且先调用 transform 再用 bsPassedTime 推进那段时间（剧情里转化花了半天，就是 transform hours=12 再推进 12 小时），不要先推进时间再记成瞬间转化。只推进剧情里真的过去的时间：正文只说「要花一整天才会完成」、这一轮还没过完，就只记 transform（给 hours），不推进；之后剧情写到时间过了再推。同一大类只换子项（突破、改宗）只记经历、不影响怀孕；怀孕中换成另一大类或去掉衍生会引起血脉排斥：胎儿健康持续下降，熬不过的那一胎会流掉，剧情要写出代价；这份伤害由系统按排斥自动结算，不要再用 bsFetalEvent 另记这次转化对胎儿的伤害（之后的安抚、安胎药照常记）。回归期、产兆前驱与产程中不能转化。transform 的 body 记身体转化（性转），照有没有子宫、有没有阴茎，不照性别：gainSword 卵方长出阴茎（变扶她）、loseSword 扶她失去阴茎、gainWomb 只有精方档的人长出子宫、loseWomb 扶她失去子宫（怀孕、回归期、产兆前驱、产程、产后恢复期不能）；只剩一样时不能再失去它，完全变男是先 gainSword 再 loseWomb；精方完全变女是先 gainWomb 再 loseSword，失去阴茎后外口回到种族的样子。body 与 derivedType 一次只给一个，同样可给 hours、partner。器官没变、只是性别认同或外观变了的不用它，只改描述。prolapse 记宫脱的剧情处理，需 prolapse，可附 content（一句白描）：strain_slight／strain_significant／strain_severe 剧情让子宫往下脱（提重物、魔物拖拽、诅咒）；reduce 把脱出外口（III 度以上）的推回去；support 托住（托环、束带、魔法），可给 hours，省略 14 天；repair 手术或治愈魔法修复，之后要休养。第二产程高宫压下用力、阴道分娩、剑比鞘大造成的宫脱由系统自动算，不必记；单纯宫压高不会脱。系统结果不等于角色知情；尚未结算的操作不得预写亲历结果，下一轮依实际结果与剧情补记。',
    input_schema: {
      type: 'object',
      properties: {
        female: { type: 'string', minLength: 1 },
        action: { type: 'string', enum: ['cognition', 'date', 'breakup', 'marry', 'divorce', 'child', 'claim', 'transform', 'prolapse'] },
        time: { type: 'string', minLength: 1 },
        method: { type: 'string', enum: ['perception', 'guess', 'informed', 'test', 'prenatal', 'experience'], description: 'perception 亲历或身体自觉；guess 猜测或自行推算；informed 被他人告知；test 借助检测手段（验孕棒、药草、占卜、魔法等，只用世界观里已有的手段）；prenatal 由专业者诊察（医师、产婆、祭司、治疗师等）；experience 让她心境改变的经历，不限于怀孕（性爱里的主导或被迫、看到别人的孩子、爱人的话、失去孩子的阴影），心理变化多半记在这里。不得引入世界观没有的器具。' },
        content: { type: 'string', minLength: 1 }, partner: { type: 'string', minLength: 1 },
        childIndex: { type: 'integer', minimum: 0 }, fetusIndex: { type: 'integer', minimum: 0 }, name: { type: 'string', minLength: 1 },
        selectedFather: { type: ['string', 'null'], minLength: 1 },
        body: { type: 'string', enum: ['gainSword', 'loseSword', 'gainWomb', 'loseWomb'], description: '只用于 transform 的身体转化（性转），与 derivedType 二择一。' },
        outletLayout: { type: 'string', enum: ['separate', 'cloaca', 'tube', 'penile', 'anal'], description: '只用于 body=gainWomb，剧情明写新子宫的产道通到哪里才给：anal 从肛门生、penile 从阴茎的尿道口生，或照种族可选范围的 separate／cloaca／tube；省略照规则（分离开口的种族从肛门生）。之后 loseSword 完全变女时自动回到种族预设。' },
        derivedType: { type: 'string', description: '只用于 transform：转化后的衍生类型，照 [derivedType-装饰子项] 的写法（血族、血族-真祖、修炼-金丹）；空字串表示去掉衍生。' },
        hours: { type: 'number', minimum: 0, description: 'transform：转化要花的故事时间（小时），靠 bsPassedTime 推进，期间她在「转化中」；省略或 0 为瞬间完成。prolapse=support：托住多久（小时）。' },
        prolapse: { type: 'string', enum: ['strain_slight', 'strain_significant', 'strain_severe', 'reduce', 'support', 'repair'], description: '只用于 action=prolapse。' },
        pin: { type: 'boolean', description: '只用于 cognition：之后每轮都该看到的重要认知传 true：确认或否认怀孕、得知胎数、性别、胎父、预产期、诊断与医嘱，或推翻她先前的重要信念。' },
        psychology: {
          type: 'object',
          description: '只用于 cognition，有繁育心理（psychology）时才给：这件事让她的心理怎么变，每轴给程度 slight／significant／severe 加 _increase／_decrease（约 2／5／10 点）。只能动当前这一侧：未孕 mastery、desire、autonomy，妊娠（含假孕、产兆、产程）confidence、acceptance、stance。acceptance 只看她想不想要这次怀孕；她和胎儿之间的亲近疏离用 bsFetalEvent 记，不是这一轴。同一轴同一个故事日只算一次。常见的起因：mastery 经期突然来潮手忙脚乱、学会记日子、被人教导；desire 被爱人说服、看到别人的孩子心动、流产或难产后的恐惧、被灌输受孕即救赎；autonomy 性爱里第一次主导、被强迫、成功拒绝、长期被支配；这类多用 method=experience。没有值得记下的经历就不要动心理，也不要为了调数值硬写认知。',
          properties: { mastery: { type: 'string', enum: [...FETAL_EVENT_CHANGES] }, desire: { type: 'string', enum: [...FETAL_EVENT_CHANGES] }, autonomy: { type: 'string', enum: [...FETAL_EVENT_CHANGES] }, confidence: { type: 'string', enum: [...FETAL_EVENT_CHANGES] }, acceptance: { type: 'string', enum: [...FETAL_EVENT_CHANGES] }, stance: { type: 'string', enum: [...FETAL_EVENT_CHANGES] } },
          additionalProperties: false,
        },
        prenatalCare: { type: 'string', enum: ['abusive', 'neglect', 'unaware', 'normal', 'attentive', 'devoted'], description: '只用于 cognition：她镜头外整体怎么养胎（饮食、作息、休养、产检）。她知道或相信自己怀孕的那条认知一定要给（没什么特别就给 normal），没给就一直当 unaware（还不知道怀孕，照平常过日子）。devoted 悉心安胎（卧床静养、专人照料、补品不断）；attentive 用心；normal 照常过日子；unaware 不知道或又认定自己没怀；neglect 不在乎、排斥或顾不上（熬夜、拼命干活）；abusive 刻意伤害胎儿或自己（勒腹束腰、绝食、酗酒用药、故意过劳想打掉）。态度改变时随那条认知给，没变不重复给。镜头内具体的一次伤害与照料仍用 bsFetalEvent。' },
      },
      required: ['female', 'action', 'time'], additionalProperties: false,
    },
  },
  {
    name: 'bsTrainSkill',
    description: '依最近剧情让单一角色觉醒或锻炼一个技能。skill_catalog 没有的新技能，在同一次调用给 define（description 必填）登记进图鉴：skill 就是新技能的名称；先检查既有定义，已有同名或近义的直接引用，不要制造重复。技能图鉴的 body 为 sword（精方专属，要有阴茎）的，只有扶她（同名也是精方）能练。skillExp 只能非负，技能只会进步、不会降级；技能不存在时必须明确传 awaken=true 才会从 Lv1 觉醒。角色自己的 talents 对所有 LLM 工具均为只读，只能作为判断 skillExp 的参考，绝不可直接修改；角色天赋仅能由用户在外部界面调整。若角色处于孕中期、孕晚期、临产期、逾期、产兆前驱或第一产程，系统每次只随机选择一胎，把本次 skillExp 按该胎 affinity/50 转为正负胎儿天赋经验；第二、第三产程不会传递。',
    input_schema: {
      type: 'object',
      properties: {
        female: { type: 'string' },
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
      required: ['female', 'skill', 'skillExp', 'reason'],
      additionalProperties: false,
    },
  },
  {
    name: 'bsAddSperm',
    description: '记录生殖道或肛门内的插入、精液沉积与拔出；口交、体外射精、手淫或单纯体表接触一律不要调用。肛交照样用本工具，insert 时给 channel=anal：射进直肠不会受孕，只有约 1% 从体外流进产道（套子照挡），肛内残精约 3 小时减半、排便时一起排出；肛交的剑太大不算宫脱，也不算破处。戴套生殖道行为仍用本工具，hasCondom 决定本次 deposit 是否阻隔；省略沿用本次 insert 的设置，旧调用默认未戴套。'
      + 'action=insert／withdraw 时 amount=0；只有 insert 后才能以 action=deposit 沉积正数精液，沉积后若要再次射精须重新 insert。同一格不同来源 insert 会直接交棒；但精方的剑射精后锁住时那一格别人插不进来，要先 withdraw（锁只锁他插着的那一格：产道被锁，肛门照样能插）。一个精方同时插好几个人（双剑两处、触手怪不限）各自调用，每次一位 female。'
      + 'amount 以人类精方 10-30 为准，按精方体型每级翻倍（体型 5 约 20-60、6 约 40-120、7 约 80-240、3 约 5-15、2 约 2.5-7.5），精方以变化态进行时按变化态的体型；残留每天自动衰减，人类女方每天 10、同样按女方体型每级翻倍，所以同体型的一次射精约 1-3 天内自然消失；剧情写得特别多或特别少时可以偏离；精方的 sword 写着「精量多／很多…」时照平常给，系统会自动乘上那个倍率，不要自己再加。当下有效量越高，本次受孕越容易且高产物种的伴生卵可能越多，但受精成功不会扣除或清空可见残留。给过大的值会让正文连续多日描写残留。扣除/排出既有精液请用 bsDrainSperm。'
      + '百合妊娠（1.6.5）：两位卵方磨蹭、交换爱液平常不调用；其中一位吃了融卵药（bsReproductiveIntervention 记过）时，male 填她的名字照常 insert → deposit → withdraw：没有剑是贴合，不看体型、不算破处；deposit 射出的是带着她一颗卵的卵液，量由系统照她的体型与药效算，amount 随便给个正数、不影响；她排卵后有几颗卵就能射几次，没卵就被拒绝。她子宫里别人的精液不会跟着射出去，剧情写到也流过去另用 bsDrainSperm mode=transfer。扶她吃了融卵药照常插入射精，同一次会多带出一份卵液。'
      + 'race 使用 [derivedType-装饰子项]race-装饰子项 格式，混血种族以 X 分隔；父系 derivedType 直接从这个字符串解析。'
      + 'male 是已注册精方或同名卵方（扶她）时，种族、血脉、衍生类型、体型与精子品质一律以档案为准，race 照填档案种族、maleBodySize 省略。'
      + 'insert 会按双方体型结算体型契合（只影响叙述，不限制交合与受孕），结果写在回传讯息与次级提示；体型参数见 maleBodySize、femaleAltForm、maleAltForm、sizeBridge。'
      + '产兆前驱与产程中插入产道会顶到最前面的胎儿：前驱时把领头胎儿往上顶、延后前驱；第二产程把产道里的先露胎往回顶、产程进度倒退，着冠时倒退更多且可能顶破胎膜；第一产程只会痛。被顶的胎儿亲和下降。产兆前驱中射精则会缩短前驱。结果写在回传讯息里，供下一次回复承接，不要求重写当轮正文。',
    input_schema: {
      type: 'object',
      properties: {
        female: { type: 'string' },
        male: { type: 'string' },
        race: { type: 'string' },
        bloodline: { type: 'object', additionalProperties: { type: 'number' }, description: '已知血脉比例，键为race中的成分，值为0到1；不明时省略，不猜比例。race也可写精灵25%x人类75%。' },
        action: { type: 'string', enum: ['insert', 'deposit', 'withdraw'] },
        forced: { type: 'boolean', description: 'withdraw 专用：精方的剑射精后锁住了（penetrationLocked），还没消退就硬拔时给 true，会拉伤（产道加重宫脱、肛门拉伤）；消退后正常拔出省略。' },
        channel: { type: 'string', enum: ['vaginal', 'anal', 'both'], description: '插入哪里：vaginal 产道（省略即是）、anal 肛门、both 双剑一根插产道一根插肛门（只给双剑的精方，精液各一半）。肛门是独立的一格：产道与肛门可以同时是两个人（3P），各自 insert／deposit／withdraw，肛门那边都给 channel=anal。泄殖腔（只有一个外口）与孕夫（肛门分娩，肛门就是产道）给 anal 也照产道算，只有一格。' },
        hasCondom: { type: 'boolean', description: '本次是否使用屏障式避孕（套子，或世界观中的等效手段，如羊肠套、魔法屏障）；只有剧情确实使用时才为 true，不得引入世界观没有的器具。insert 设置、deposit 可显式更新、省略沿用，withdraw 不结算。' },
        amount: { type: 'number', description: 'insert／withdraw 必须为 0；deposit 必须为正数。' },
        maleBodySize: { type: 'number', description: '精方常态（人态）的个体体型，1–7 级（人类 4，可带小数，约 120 cm＝2.5、150 cm＝3.5、170 cm＝4、190 cm＝4.5、220 cm＝5、250 cm＝5.5、4 m＝6、6 m 以上＝7）。insert 时给出。精方是已注册角色时省略；种族为依个体（名单见追踪提示的 [体型参数] 段）或未收录的自订种族时必须按剧情填写，例如一人高的大蟑螂填 4；其余种族只在剧情写明对方比同族明显高大或矮小时填写。' },
        femaleAltForm: { type: 'boolean', description: '本次卵方以变化态进行（龙的真身、妖精以魔法变成人类大小、人鱼化出人腿等）；只有该种族有变化态、剧情确实变身时才为 true。insert 设置，deposit 沿用：射精当下的子宫容量按变化态体型算，变回常态后装不下的会在下次时间推进时流出。' },
        maleAltForm: { type: 'boolean', description: '本次精方以变化态进行，规则同 femaleAltForm。insert 设置，deposit 沿用：射精量与套子尺寸按变化态体型。' },
        sizeBridge: { type: 'boolean', description: '本次以魔法、变形等手段消弭双方体型差，视为恰好契合；比照 hasCondom，只有剧情确实使用、且世界观存在该手段时才为 true。insert 设置。' },
      },
      required: ['female', 'male', 'race', 'action', 'amount'],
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
    description: '增减角色的生理需求（八意），加减同一种写法：每一项给分级 slight／significant／severe 加 _increase 或 _decrease（小、明显、大，约这一项当下容量的 15%／40%／80%），没写的项不动。'
      + 'urine 尿意、stool 便意、food 饿意、thirst 渴意、sleep 困意、milk 乳意、odor 臭意、companionship 伴意；泄意＝尿与便、食意＝饿与渴，只是合计，这里写子项。'
      + '降：小解、大号、吃、喝、睡、哺乳或挤奶、清洗、陪伴；汤、粥这种带料的算吃也算喝，food 与 thirst 都降。吃饱一顿、尿干净、睡饱一觉用 severe_decrease；只解出一点、只吃几口也要记（slight_decrease），阻塞症状会自动打折。升：只在剧情写到身体上的原因时用（喝了大量的水、吃坏肚子、劳动奔波、吃太咸、熬夜、乳房被刺激、弄脏、被冷落），单纯过时间由系统累积，不要加；胀、渗、饿得咕噜叫只是累积的表现，也不要加；同一项一轮只调一次。水栖角色离水太久会干渴（thirst 升），泡回水里再降。'
      + '连锁由系统算：降渴会加尿、降饿会加便与少量困意、睡觉会加少量饿与渴、排泄与产乳会加臭意，高臭意会降低陪伴的缓解效果。'
      + 'pregnant.blockage 会让降的效果打折，pregnant.acceleration 会加快自然累积并让刚降的对应需求较快回升，pregnant.expansion 会使对应需求容量由 150 扩为 200。'
      + '带 derivedType 的角色以 options.flux（数值）进行极性解放，并处理未抵免的普通需求。清洁可缓解 odor；若也支持体内冲洗，可另用 bsDrainSperm，但不自动排精。'
      + '日常吃喝拉撒系统会在镜头外自己处理，不必记；剧情写到她有需求却不能或不准处理（找不到厕所、被命令不准去、考试中想睡、斋戒、被关着、被封印）时用 options.hold 标忍着：needs 是哪几项（省略＝尿、便、饿、渴），reason 一句原因；忍着的需求系统不再自动处理，撑到极限会自己发生（失禁、睡着……）并告诉你。user 只是随口一说、没有真的阻碍就不要标。她这一轮仍在忍就每轮再给一次 hold（这一轮推进了时间却没再给，系统当作她已经能处理、自动放开）；只给真的还被拦着的人，不要整群一起标。剧情真的处理了那一项（significant 或 severe 的降）会自动放开；偷偷释放一点（slight_decrease，例如偷挤一点奶、漏了几滴）不放开，她还在忍。也可以给 hold.release=true。',
    input_schema: {
      type: 'object',
      properties: {
        female: { type: 'string' },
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
      required: ['female', 'options', 'reason'],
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
    description: '把外源胚胎植入角色体内：代孕、胚胎移植、虫母注卵、寄生产卵等，凡是「孕育者不是遗传母亲」的情节都用这个。'
      + 'provider 是胚胎真正的归属方（提供卵子的一方／虫母／委托母亲），分娩后孩子会转交给她；若她尚未注册，孩子会留在承载者名下并标注来源。'
      + '胚胎种族依遗传母方推导而非承载者，所以虫母的卵放进人类宿主仍是虫族血统。'
      + 'race 与 fatherRace 使用 [derivedType-装饰子项]race-装饰子项 格式，混血种族以 X 分隔。母系 derivedType 永远来自承载者；父系优先取 fatherRace，未写时才取 race。'
      + 'provider 若尚未注册，用 race 指明遗传母方种族；父方种族预设与遗传母方同族，跨种族时用 fatherRace 指明。'
      + 'count 只表示要建立几张胎儿卡、也就是几名可能写入族谱的有效后代候选，绝不表示故事中植入了几枚卵。一个十枚卵但仅有一名有效后代的卵群必须传 count=1；其余九枚是该卡的伴生卵（companionEggCount），由系统依种族另行决定。'
      + '工具加入的是尚未着床的受精卵，可在同一着床窗口重复调用；第一颗会启动共用 fertilizationDays，之后由 bsPassedTime 推进并统一着床。胚前期、孕早期且仍在异期复孕窗口时也可追加，此时新胎同时标记代孕与异期复孕；其余妊娠阶段不可加入。自然受孕请勿使用本工具。'
      + 'hostFetusIndex（从 0 起，按当前可见顺序）只在剧情明确写到把胚胎放进腹中某一胎体内时才给（例如炉蚜把自己的受精卵嵌进代孕胎儿）：胚胎成为那一胎的孕中孕，那一胎就是它的母亲；同样只限胚前期、孕早期的异期复孕窗口；宿主五种胚型都可以，宿主是卵生、卵胎生或胎转卵生时内胎封在宿主里、随宿主一起生出来。这时 provider 可以是承载者自己（她自己的胚胎，出生后留在她名下）。一般代孕不给这个参数。'
      + 'sleepDays（1.6.4，寄生植入型：触手怪、活体铠甲、灰人、米戈之类）只在剧情写明植入的胚体先潜伏、过一阵子才着床时才给：胚体先睡 sleepDays 天，到点直接着床；睡着时不算怀孕，月经、排精、事后避孕都清不掉，任何阶段都能种（不受上面异期复孕窗口限制），醒来时再照她当下的阶段决定能不能着床（周期内着床、胚前期、孕早期窗口内成异期胎、假孕中直接着床成真、产后恢复中顺延、其余孕程着不上）。不能与 hostFetusIndex 同用；世界关掉滞育时不能用。'
      + 'wakeOnTransform（1.6.5，契约型）给契约、诅咒、仪式「先种下，等她变成某某才孕育」的剧情：她必须正在衍生转化（同一轮先 bsRecordExperience action=transform 给 hours，再调用本工具），胚体睡到转化完成那一刻才着床，醒来时照她转化后的衍生对位，不会血脉排斥；任何衍生转化都能搭（初拥、结丹、立约成咒缚……），身体转化（性转）不行。种下的是她自己的卵（契约主的种让她的卵受精）时 provider 给她本人，孩子归她，父亲照 fathers／fatherRace；种下别人的受精卵（代孕）时 provider 给卵的来源。与 sleepDays 二择一，不能与 hostFetusIndex 同用；世界关掉滞育时不能用。',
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
        hostFetusIndex: { type: 'integer', minimum: 0, description: '把胚胎植入腹中第几胎体内（从 0 起，按当前可见顺序）；只在剧情明确写到放进胎儿体内时给。' },
        sleepDays: { type: 'number', minimum: 1, maximum: 3650, description: '植入的胚体先潜伏几天才着床（寄生植入型）；一般代孕不给。' },
        wakeOnTransform: { type: 'boolean', description: '契约型：胚体睡到她这次衍生转化完成才着床；她要正在转化。' },
      },
      required: ['female', 'provider'],
      additionalProperties: false,
    },
  },
  {
    name: 'bsWombReturn',
    description: '胎内回归：让 returner 这个人回到 female 的子宫内成为其胎儿，经过一段过渡后转为正常妊娠，出生时是全新个体（新的孩子记录，与原来那个人不是同一笔资料）。'
      + 'returner 可以是任何人：user、未注册的路人、或已注册角色都行，不必事先注册。'
      + '未注册的 returner 请一并给 returnerRace 说明其种族；已注册角色可省略，系统会读她自己的种族。'
      + 'returnerRace 使用 [derivedType-装饰子项]race-装饰子项 格式，混血以 X 分隔；两者都缺时视同与承载者同族。'
      + '\n呼叫条件：承载者必须处于月经阶段（卵泡期/排卵期/黄体期/月经期/乏情期）或无经期；她自己正在别人体内、或已在回归期时不可呼叫。'
      + 'returner 若是已注册角色且已经在别人体内，也不可再次回归。不能让角色回归自己的子宫。'
      + '呼叫时承载者子宫内已有的胎儿、残留精液与卵子会被直接净空。'
      + '\n呼叫后承载者进入「回归期」：孕肚大小冲到上限 10，体内多出一胎且胎重为上限 3.0，'
      + '两者在 hours 小时内线性回落到正常，随后自动转入胚前期第一天，之后按一般妊娠推进。'
      + 'hours 是故事内经过的时间，必须是不小于 0 的数字，要靠 bsPassedTime 推进才会流逝；'
      + '传 0 表示瞬间完成（角色对这段过程无知觉），会当场结算进胚前期。回归期中不能植入其他胚胎。'
      + '\n该胎的母方为承载者、父方为 returner，种族照常混血，并带 rebirth 标签。'
      + 'returner 若是已注册角色，她的天赋会传给这一胎（技能不传），并且会被冻结：设为离场且停止一切阶段推进（她现在是一颗胎儿），'
      + '期间对她使用生理类工具一律无效；用 bsSetCharacterPresence 将她设回在场即可解除冻结。未注册的 returner 没有冻结这回事。'
      + '\n回归期不受子宫压力影响，不会因宫压过高而自然流产；只有明确呼叫 bsAbortion 才会中断。'
      + '\n在回归期内呼叫 bsAbortion 代表回归者被消化吸收：她不会被排出，已注册的角色维持冻结、并入承载者体内，承载者回到卵泡期。'
      + '一旦转入胚前期，这一胎就是正常胎儿，此后流产按一般流产处理。',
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
      + 'mode=natural 只用来同步剧情：剧情已经写出阴道自然分娩、系统却还在临产期、产兆前驱或第一产程，没走到第二产程时用它一次结束，记为自然产；已在第二产程时改用 bsAssistFetalPosition（action=extract）按分娩单位同步。胚前期、孕早期、孕中期不能自然分娩。胎盘完全前置或共生核扎根堵住宫颈口时不能用自然产同步，需手术产（mode=surgical）。在场且开启真实分娩时，自然同步若遇上嵌入宫壁的产后组织（胎盘植入、共生核嵌合），孩子照记但停在第三产程等处置。'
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
    description: '剧情明确出现人工、器械或魔法的胎位操作，或胎儿有意识地自己转身、往上缩、往下钻、踢破胎膜时才调用；自然胎动与下降由 bsPassedTime 自动处理，不要为了「肚子下沉」「胎儿踢了一下」之类的描写调用；剧情写到假宫缩（肚子一阵阵发紧）时用 action=tighten。'
      + 'actor=fetus 表示这一胎自己动（任何胎儿都可以）：不消耗母体活力，但母体一样承受疼痛或心理压力；胎儿不能把自己拉出来（extract），也解不开自己卡住的肩膀。其余限制与外力操作相同：入盆后只能自己小幅转动（30° 以内）、胎背只能前后对调，产程中不能自己缩回、也不能自己往下钻（下降交给宫缩），但仍可踢破胎膜；互锁的那一胎可以自己转开。省略 actor 即为外力操作。'
      + 'fetusIndex 是 fetuses 列表下标（从 0 起算），省略时作用于正在下降／即将娩出的那一胎。每个动作都要通过检查才会生效，被拒绝时状态完全不变，叙事不得写成已成功。'
      + 'rotate：把胎儿转到 targetAngle（0/360 头位、180 臀位、90/270 横位），也可以用 backSide 把胎背转到 左前／右前／左后／右后（两者可同时给，至少给一个）；已入盆的胎儿只能小幅校正角度（与目前角度相差最多 30°，超过会被拒绝），胎背只能前后对调、不能换左右（例如把枕后位的右后转成右前）；卵生、胎转卵生是蛋，没有胎背，只能给 targetAngle；肩难产时可不给角度直接转动肩部解开卡点。'
      + 'lift：把胎儿往上托回一格；产兆前驱托高领头胎儿会把分娩延后，这是要跟宫缩对抗的，母体活力不足会被拒绝，并带来一阵剧痛。产程中已入盆的胎儿不能再托回；双胎互锁只能用 rotate 转开其中一胎。'
      + 'descend：把胎儿往下推送一格；产兆前驱推送领头胎儿会缩短前驱，时间归零即进入第一产程；正式产程中不能用。'
      + 'rupture：破水（每一胎有各自的羊膜，同卵共囊一起破）。只有在产兆前驱且宫压已达上限的 66%，或已在第一／第二产程时才会生效；产兆前驱破水会直接进入第一产程。剧情写到羊水流出、破水时必须调用，系统未确认前不要擅自描写破水。孕中孕内胎的胎膜破了代表它被宿主在宫内生出来，不算母亲破水。'
      + 'extract：第二产程中把正在产道里下降或娩出的先露单位直接助产拉出（普通胎囊未破会先破，同壳整颗娩出，保留现有卵膜与蛋壳，按实际状态交接）；肩难产时也可以用。只娩出这个单位，不会结束其余胎儿的分娩；要一次结束全部请用 bsChildbirth。剧情已写出这一胎自己生下来、系统却还在下降或娩出中时，也直接用 extract 同步，记为自然产，不要让剧情等系统；不要为此改用 bsChildbirth（那会记成手术产）。'
      + 'push／rest：产妇自己用力推或停下来喘口气，产程中（第一产程、第二产程、第三产程娩出胎盘时）有效，不必给 fetusIndex，也不能由胎儿代劳。切换后一直维持到下次切换，剧情写到她停下来歇一下时给 rest，用力时给 push，切换要排在这段时间的 bsPassedTime 之前；胎体下降开始时预设推，其余阶段预设休。推的时候累积用力疲劳，胎越大越累得快，疲劳越高越推不动，休息时才会消退，换阶段不归零。第二产程下降与娩出时休息几乎不前进；第三产程用力让胎盘快一倍娩出；第一产程与间歇期用力是白费力气，只累积疲劳，只在剧情写到她提早用力时才给。系统不替她扣活力，用力时照剧情用 bsUpdateCharacterStatus 自己扣 vitality。'
      + 'sibling：腹中两胎互动，只在剧情明确写到时用：fetusIndex 是动手的那一胎，otherFetusIndex 是被动的那一胎（省略时从挨着它的胎里随机取一胎；两个都省略时随机一对挨着的），两胎要在子宫里直接挨着（同一排相邻的格子，或前后排同一格），隔着别的胎会被拒绝，'
      + 'interaction=kick 踢一下（对方小幅偏转）、shove 推挤（两胎可能左右或前后换位，同一胎囊的始终连在一起）、cuddle 依偎（位置不变）。共用一块胎盘时踢、推挤得手的那胎会多分到一点供养（对方少一点），依偎拉回平均；各自一块时，挨着的那胎推挤会压住对方胎盘一阵子（对方分得少，过一两天自己松开，被压的推回去或两胎依偎也会松开）；产兆前驱以后不再抢。不改亲和与健康，不消耗母体活力；只限角色已知、已着床的胎儿；孕中孕还包在宿主体内的内胎只能和自己的宿主互动（动作关在宿主体内，不改胎位）；每个故事小时最多成功一次，推进满下一小时之前重复调用会被跳过。'
      + 'knock：胎儿顶、敲自己的供养器官多讨一份养分，只在剧情明确写到某一胎一下下往同一处顶时用，给 fetusIndex。胎盘：这一胎健康稍增，母亲下腹被扯得发紧、跟着又饿又渴（抵免饮食的衍生种族改成 flux 的极性需求涌上来）、有胎动痛；卵胎生的卵黄：健康稍增、卵黄吃得快，母亲不会因此饿；卵生系未结壳时敲卵黄，结壳后先试壳，成熟后可能催产；共生核依距离和完整度召唤、协助凝聚或共鸣取养；卵胎生同一个卵膜里自己的卵黄先吃完、还没破殼时改成敲卵膜（只磨薄膜、不补，磨穿整颗一起孵出）；已在子宫里孵出的幼体改成敲宫壁：缺奶时母亲多分泌一点子宫乳（母亲跟着又饿又渴），孕周够大时顺带推高宫压催产，只有最前排或最后排够得到宫壁。器官每次磨损一点；同一胎几个小时内只能敲一次，磨损到一定程度就不再敲；胎盘离这一胎太远够不到；孕早期（头三个月）、产兆前驱以后不能用。系统也会在镜头外照胎儿的活力自己敲，不必补记。主线只写母亲的体感，不写胎儿在想什么。'
      + 'core：仅在剧情明确发生共生核互动时给 coreEvent 与 fetusIndex。两颗游离核共同呼唤用 joint_call，剧情干涉合流用 story_fusion，同核两胎从相反方向同时召唤用 opposite_summon，三者都要另给 otherFetusIndex。共核成员主动请求分离用 voluntary_separation，剧情明确干涉分裂用 story_interference，后两者只给一胎。呼唤共用敲击冷却与召唤额度，不另调 knock。同一事件只报一次，不以重试强制成功。严重供养不均、剧烈外伤、依偎和强力推挤由系统判定，不重复报 core。产兆前驱及产程停用。'
      + 'devour：同胞相残，只在追踪提示过「腹中饿极了的幼体躁动不安」之后、剧情明确写到母亲没能及时让它们吃上东西时用，不必给 fetusIndex；系统会重新检查（仍缺奶、拿不到伴生卵、旁边有明显较壮的幼体），条件已经消失就什么都不发生。产兆前驱与产程中不会发生。不要在刚提示的同一轮就用，要先给母亲介入的机会。'
      + 'tighten：假宫缩，剧情写到肚子一阵阵发紧、发硬时调用，不必给 fetusIndex。胎量够大起（人类型约孕 20 周，早熟型的物种更早、晚成型更晚）到延产期有效，产兆前驱以后的宫缩是真的、会被跳过。只是画面事件：不推产程、不改宫压与健康、不耗活力、没有疼痛与心理压力。假宫缩不规律、不会越来越密越强，休息、喝水、换姿势会缓解；常由活动、膀胱胀、高潮、胎动诱发；真正发动由宫压决定，不由它触发。知道怀孕的人在临产期可能误以为要生了，照剧情写。'
      + '其余操作都会带来瞬时的疼痛（产程中）或心理压力（孕期），描写不得超过系统给出的疼痛等级。',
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
      + '照料：medicine 安胎药或补品，checkup 产检治疗，rest 休养，blessing 祝福或治疗魔法，other_care 其他。'
      + '羊水：fluid_increase 羊水增多、fluid_decrease 羊水减少，只记剧情里新发生、系统没结算过的羊水变化（法术、药物、异物直接增减羊水这类）；只改羊水当下存量（轻 10%、中 25%、重 50% 正常量），之后自然回到原本趋势，不加减健康、亲和、胎膜与胎盘。'
      + '产检读值、持续状态、破水、漏液及系统已结算的变化不再记。仅当剧情明确另有独立干预直接改变羊水，才可给 independentCause=true；已破囊减量和本批刚破囊增减均需此条件，不得为重试补填。fetusIndex 指该胎所在羊膜囊，共囊算一次，仅全体受影响才省略。卵壳液、宫腔液、共生液与孕中孕内胎不适用。'
      + '胎转卵生在决定前，剧情明确影响转卵倾向才用 shell，_increase 鼓励转卵、_decrease 偏向生胎，不加减健康。其余类别的'
      + 'change 只看程度 slight／significant／severe，方向由 kind 决定（increase、decrease 都可）。毒物、生病、诅咒孕早期最重，胚前期是全有或全无（每一胎要么停止发育、要么毫发无伤）；外伤、过劳孕晚期最重，另加宫压。'
      + '程度按母胎双方的种族与世界设定判断，不按人类常识：对该族无害的不记（矮人照常豪饮、火系胎儿不怕高温），格外致命的加重（魔族遇圣水、狼人遇银）。'
      + 'fetusIndex 按可见的 fetuses 从 0 起算；省略时伤害与照料作用于全部胎儿，亲和作用于随机一胎。角色不知道自己怀孕也照样结算。'
      + '同一天同一 kind 只结算一次；亲和与照料 7 天内重复会递减，每胎每天亲和最多 ±2、照料最多 +10。'
      + 'time 为故事日期；content 一句白描，例如「她不知道自己怀孕，在酒馆喝了半夜」；pin=true 用于之后每轮都该看到的大事（中了诅咒、确诊重病）。'
      + '补写镜头外事件：pregnant.pendingOffscreen 是系统照产前护理在镜头外补上的日常起伏，数值已结算；给 routineId 补一句 content，写她这段时间可能做了什么（照时段、有利或不利、她知不知道自己怀孕，贴合世界观与处境；不知道怀孕时写她不知情的平常举动），不要写成具体场景，不能改方向或否决；kind、change 照那条填，系统只取 content。',
    input_schema: {
      type: 'object',
      properties: {
        female: { type: 'string' },
        time: { type: 'string', minLength: 1 },
        kind: { type: 'string', enum: Object.keys(FETAL_EVENT_KINDS) },
        independentCause: { type: 'boolean', description: '仅限羊水增减，须有破水和自然外漏以外的独立原因。默认省略。' },
        change: { type: 'string', enum: [...FETAL_EVENT_CHANGES] },
        fetusIndex: { type: 'integer', minimum: 0 },
        content: { type: 'string', minLength: 1 },
        pin: { type: 'boolean' },
        routineId: { type: 'string' },
      },
      required: ['female', 'time', 'kind', 'change', 'content'],
      additionalProperties: false,
    },
  },
  {
    name: 'bsGrowBody',
    description: '记下角色身材与体质的长期变化：发育长高、发福或消瘦、长年锻炼、久病体弱、经产后身材没恢复或慢慢恢复。female（卵方）与 male（已建档的精方）二选一。'
      + '上次改变之后过了一个生日才能用（看 base.age、base.birthday 与 base.bodyChangedAtAge），之后剧情什么时候写到变化就什么时候记；用后从当下年龄重新起算，还没过生日会被跳过（回传会写还差几天）。'
      + '每项给变化量（+1、-10 这种），不给绝对值，至少给一项；改的是孕前基准，孕期与产后的变化系统照算、叠在上面。'
      + '卵方：vitalityLevel、psyStressLevel 为 1–7 的等级变化；build 体重比例、bust 胸部（每 10 一个罩杯）、hip 臀部都是 0–100 的变化；bodySize 体型（身高）变化，人类每 0.5 约 15 公分；eggQuality 卵子品质变化（范围 0.25～4，1 为一般：年纪大了变差（四十岁前后下降最快）、久病或受伤变差、长期调养、修炼或受祝福变好；改的是天生基准，下一轮周期起生效）。'
      + '精方：bodySize 同上（扶她的体型在卵方那份，用 female 改）；swordOffset 剑偏移变化（范围 −2～+2，步长 0.5：发育、魔法强化、受伤）；spermQuality 档案精子品质变化（范围 0.25～4，1 为一般：年纪大了变差、长期调养或用药变好）。精方的门槛看 registered_sires 里的 age 与 bodyChangedAtAge。'
      + '幅度照该种族与年龄判断，系统不设上限：少年期一年可能长很多，长生种成年后多半几乎不变，成年人类多半只有体重、活力会动。一时的状态（饿瘦几天、累垮）不要记。'
      + 'reason 一句话写为什么变，卵方会记成一条认知（经历）；time 为故事日期。',
    input_schema: {
      type: 'object',
      properties: {
        female: { type: 'string' },
        male: { type: 'string' },
        time: { type: 'string', minLength: 1 },
        reason: { type: 'string', minLength: 1 },
        vitalityLevel: { type: 'integer' },
        psyStressLevel: { type: 'integer' },
        build: { type: 'number' },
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
