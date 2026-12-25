/**
 * 乏情期排在月经期之后、下一轮卵泡期之前：长周期物种的「很久才有一次机会」放在这里，
 * 排卵、月经与着床前都维持正常长度。天数来自物种的 dormancyDays，人类与多数物种为 0（直接跳过）。
 */
export const DORMANCY_STAGE = '乏情期';

export const MENSTRUAL_STAGES = Object.freeze(['卵泡期', '排卵期', '黄体期', '月经期', DORMANCY_STAGE]);

export const PREGNANCY_STAGES = Object.freeze(['胚前期', '孕早期', '孕中期', '孕晚期', '临产期', '逾期', '延产期']);

export const LABOR_STAGES = Object.freeze(['第一产程', '第二产程', '第三产程']);

/** 活动周期四期的人类天数（乘经期倍率）；乏情期不在表里，天数另看 dormancyDays */
export const MENSTRUAL_STAGE_DAYS = Object.freeze({
  卵泡期: 9,
  排卵期: 2,
  黄体期: 12,
  月经期: 5,
});

/**
 * 产科孕日（从末次月经起算，受精当下已约 14 天），照《妇产科学》第 9 版：
 * 孕早期未满 14 周、孕中期 14～27 周 6 天、孕晚期 28 周起；
 * 再切出临产期 37～42 周（40 周＝预产期落在其中），满 42 周才算逾期（过期妊娠）。
 * 1.6.6 起孕早期前面再切出胚前期 0～5 周（与临产期对称，35 天）：着床落在这里，还没有任何症状
 */
export const PREGNANCY_STAGE_DAYS = Object.freeze({
  胚前期: 35,
  孕早期: 63,
  孕中期: 98,
  孕晚期: 63,
  临产期: 35,
});

/** 头三个月结束（14 周）＝胚前期＋孕早期：异期复孕窗口、揭晓时机、着床曲线上限都看这个，不看孕早期本身的长度 */
export const FIRST_TRIMESTER_END_DAYS = PREGNANCY_STAGE_DAYS.胚前期 + PREGNANCY_STAGE_DAYS.孕早期;

/** 胚前期最后一天：着床落点超过就夹到这里，着床一律落在胚前期 */
export const EMBRYONIC_STAGE_LAST_DAY = PREGNANCY_STAGE_DAYS.胚前期 - 1;

/** 头三个月（胚前期或孕早期）：异期复孕、宫脱伤胎、流产与吸收都把两期当一段 */
export function isFirstTrimesterStage(stage) {
  return stage === '胚前期' || stage === '孕早期';
}

/** 预产期（40 周）：胎儿成长、胎量与孕肚大小的「足月＝1」都以它为准，不随临产期长度变动 */
export const DUE_DATE_DAYS = 280;

/** 足月起点（37 周）：临产期开始，宫压起自行累积 */
export const TERM_START_DAYS = FIRST_TRIMESTER_END_DAYS + PREGNANCY_STAGE_DAYS.孕中期 + PREGNANCY_STAGE_DAYS.孕晚期;

/** 逾期起点（42 周）：延产期的天数也从这里起算，跨多次延产连续计数 */
export const POSTTERM_START_DAYS = TERM_START_DAYS + PREGNANCY_STAGE_DAYS.临产期;

/**
 * 延产：逾期（或由逾期发动的产兆前驱）延产，之后每次在延产期满进入的产兆前驱再延，每次都是 28 天（4 周）。
 * 延到 52 周以内不伤子宫；终点超过 52 周的那几次，每次子宫乏力 +1。延产期是「黏住」的阶段：
 * 有到期日（pregnant.extensionUntilDays）就一律是延产期，不再按孕日推算成逾期。
 */
/**
 * 妊娠速度（种族速度 × 变速倍率）的上下界：最快 280 倍（1 天怀满，1.7.6 前是 30 倍），最慢 0.03 倍（约 25 年）。
 * 变速倍率另外允许 0，代表冻结；冻结不算在下界里。
 */
export const GESTATION_SPEED_MIN = 0.03;
export const GESTATION_SPEED_MAX = 280;

export const EXTENSION_ATONY_FREE_DAYS = 364;
export const EXTENSION_MONTH_DAYS = 28;

export const LABOR_STAGE_BASE_HOURS = Object.freeze({
  第一产程: 12,
  第二产程: 2,
  第三产程: 0.5,
});

export const LABOR_STAGE_INCREMENT = Object.freeze({
  第一产程: 1.5,
  第二产程: 2,
  第三产程: 0.5,
});

export const FIRST_STAGE_NATURAL_BIRTH_EXPERIENCE = Object.freeze({
  reductionPerBirth: 0.15,
  maxCount: 3,
  minMultiplier: 0.55,
});

export const LABOR_POSTPARTUM_OBSERVATION_HOURS = 2;
