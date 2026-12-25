// 自行验孕（1.8.0）：验孕棒、试纸，或世界观里自己就能做的药草、法术。
// 与别人做的产检（bsReproductiveExam）是两回事：只答有没有怀孕，不看胎数、孕周、父亲与健康。
// 结果照着床后过了多久给，不掷骰；剧情真的在验时才送，不让主线凭空自己编。

import { MENSTRUAL_STAGES } from './stage_config.js';

/** selfTestLevel：-1 不指定（有没有照世界观判断）、0 没有、1 不太准、2 可靠 */
export const SELF_TEST_LEVELS = Object.freeze([
  Object.freeze([-1, '照世界观（不指定）']), Object.freeze([0, '没有']), Object.freeze([1, '不太准']), Object.freeze([2, '可靠']),
]);
const LEVEL_KEYS = Object.freeze({ '-1': 'auto', 0: 'none', 1: 'unreliable', 2: 'reliable' });
export const getSelfTestKey = (level) => LEVEL_KEYS[level] || 'auto';

/** 着床后再过几个有效孕日才验得出来；不太准的要等胚前期结束（约月经迟到一周） */
const RELIABLE_AFTER_IMPLANT_DAYS = 5;
const UNRELIABLE_FROM_DAY = 35;

const SELF_TEST_PATTERN = /(?:[验驗测測]|试纸|試紙)[^。！？!?\n]{0,6}孕|孕[^。！？!?\n]{0,4}(?:试纸|試紙|检测|檢測|棒)|pregnancy\s+test/i;
export const mentionsSelfTest = (text) => SELF_TEST_PATTERN.test(String(text || ''));

/**
 * 她现在自己验会看到什么。implantDay 是这位母体着床当下的有效孕日。
 * 未着床与没怀孕写得一模一样，不透露受精；detail（全知旁白）才注明太早。
 */
export function getSelfTestResult(profile, key, { implantDay = 20, detail = false } = {}) {
  if (key === 'none') return '';
  const unreliable = key === 'unreliable';
  const stage = String(profile?.base?.stage || '');
  const negative = unreliable ? '看不出有孕，但作不得准' : '阴性';
  if (stage === '假孕期') return unreliable ? '结果含糊，说不准' : '阴性';
  if (MENSTRUAL_STAGES.includes(stage) || ['产后恢复', '无经期', '回归期', '未激活', ''].includes(stage) || !profile?.pregnant?.fetuses?.length) return negative;
  const day = Number(profile.pregnant.effectivePregnantDays) || 0;
  const from = unreliable ? UNRELIABLE_FROM_DAY : Math.min(UNRELIABLE_FROM_DAY, implantDay + RELIABLE_AFTER_IMPLANT_DAYS);
  if (stage === '胚前期' && day < from) return `${negative}${detail ? '（其实是还太早，验不出来；她不知道）' : ''}`;
  return unreliable ? '看起来像有孕，但作不得准' : '阳性';
}
