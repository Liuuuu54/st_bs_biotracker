// 生殖处置（1.7.6，bsReproductiveCare）：宫脱、脱肛、羊水、胎盘、共生核、蛋壳、羊膜、宫颈的一次性主动处置。
// 这里只放项目表与数值；结算在 tools.js（applyReproductiveCare）。
// 旧入口 bsRecordExperience action=prolapse、bsFetalEvent fluid_* 照收，走同一个结算。
import { PROLAPSE_ACTIONS } from './prolapse.js';

export const CARE_DEGREES = Object.freeze(['slight', 'significant', 'severe']);
/** 每个对象能做的操作 */
export const CARE_OPERATIONS = Object.freeze({
  prolapse: PROLAPSE_ACTIONS,
  // 脱肛（1.8.1）：操作与宫脱相同；肛门就是产道的身体导向 prolapse
  analProlapse: PROLAPSE_ACTIONS,
  fluid: Object.freeze(['increase', 'decrease']),
  placenta: Object.freeze(['damage', 'repair']),
  core: Object.freeze(['damage', 'repair']),
  shell: Object.freeze(['damage', 'repair']),
  amnion: Object.freeze(['repair']),
  cervix: Object.freeze(['repair']),
  policy: Object.freeze(['abusive', 'neglect', 'normal', 'attentive', 'devoted', 'reset']),
});
/** 护理方针（target=policy）：不分轻重，写的是整体态度；reset 拿掉方针，回到照认知推的预设 */
export const CARE_POLICIES = CARE_OPERATIONS.policy;
export const CARE_TARGETS = Object.freeze(Object.keys(CARE_OPERATIONS));
export const CARE_OPERATION_KEYS = Object.freeze([...new Set(Object.values(CARE_OPERATIONS).flat())]);
/** 胎盘、共生核、蛋壳完整度（0–1），双向同幅度 */
export const CARE_INTEGRITY = Object.freeze({ slight: 0.03, significant: 0.08, severe: 0.15 });
/** 羊膜耐久与宫颈封闭度（0–100），只有修复 */
export const CARE_MEMBRANE = Object.freeze({ slight: 5, significant: 10, severe: 15 });

/** 宫颈主动修复的上限：足月前 100、临产期 60、逾期 40、延产期 100；产兆前驱与产程回 null（停用） */
const CERVIX_LIMITS = Object.freeze({ 胚前期: 100, 孕早期: 100, 孕中期: 100, 孕晚期: 100, 临产期: 60, 逾期: 40, 延产期: 100 });
export function getCervixRepairLimit(stage) {
  return CERVIX_LIMITS[stage] ?? null;
}
