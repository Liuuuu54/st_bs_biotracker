// 孕液分池（1.7.5）：只读胎儿与器官，推出每胎所在的液池、介质、基准曲线与正常量 N。
// 引擎（tools.js）在这之上加个体倾向与供养算目标 T；存档迁移也用这里补缺值，不依赖 tools.js。
import { getOrganOfFetus, getSacId, getThirdStageOrgans, isHatchedInUtero } from './nourishment.js';
import { getFetalBulkRatioByRace } from './race_config.js';
import { RUPTURE_GUSH_SHARE, getDefaultCervicalSeal, getFetusNormalFluid, getSharedSacFactor } from './gestation_fluid.js';
import { LABOR_STAGES, PREGNANCY_STAGES } from './stage_config.js';

const OVOVIVI = '卵胎生';

/** 一胎所在的介质与基准曲线：宫内孵出看器官状态，不看母体种族 */
export function getFetusFluidMedium(pregnant, fetus) {
  if (isHatchedInUtero(pregnant, fetus)) return { medium: 'uterineMilk', curve: 'H' };
  const organ = getOrganOfFetus(pregnant, fetus);
  if (organ?.kind === 'yolk') return { medium: 'egg', curve: fetus?.embryoType === OVOVIVI ? 'O' : 'E' };
  if (organ?.kind === 'amorphous') return { medium: 'symbiotic', curve: 'A' };
  if (organ) return { medium: 'amniotic', curve: 'F' };
  // 还没接器官的旧档：照胚型（胎转卵生转殼前走胎生）
  const type = String(fetus?.embryoType || '');
  if (type === OVOVIVI) return { medium: 'egg', curve: 'O' };
  if (type === '卵生') return { medium: 'egg', curve: 'E' };
  if (type === '不定型') return { medium: 'symbiotic', curve: 'A' };
  return { medium: 'amniotic', curve: 'F' };
}

export function getFluidPoolKey(medium, fetus) {
  if (medium === 'uterineMilk') return 'cavity';
  const sac = getSacId(fetus);
  return sac ? `s${sac}` : `e${Number(fetus?.embryoId)}`;
}

/** 存过的份额：缺值（undefined、null、空字串、非数、负数）回 null，合法的 0 照留 */
export function readFluidVolume(fetus) {
  const raw = fetus?.fluidVolume;
  if (raw === undefined || raw === null || (typeof raw === 'string' && raw.trim() === '')) return null;
  const value = Number(raw);
  return Number.isFinite(value) && value >= 0 ? value : null;
}

/** 在母体宫腔里、有自己液池份额的胎：已着床、没被包在宿主体内 */
export function getFluidPoolFetuses(pregnant) {
  const all = Array.isArray(pregnant?.fetuses) ? pregnant.fetuses : [];
  return all.filter((fetus) => {
    if (!fetus || typeof fetus !== 'object' || fetus.pendingImplantation) return false;
    const host = fetus.nestedInEmbryoId;
    return host === undefined || host === null || fetus.nestedReleased || !all.some((other) => other?.embryoId === host);
  });
}

/**
 * 分池骨架：每池 { key, medium, curve, shared, ruptured, members: [{ fetus, embryoId, curve, sacFactor, bulkRatio, weight, ownDays, normal, stored }] }。
 * ownDaysOf(fetus) 可改用别的时间点（逐小时结算用）
 */
export function buildFluidPools(pregnant, { ownDaysOf = null } = {}) {
  const maternal = Math.max(0, Number(pregnant?.effectivePregnantDays) || 0);
  const ownDays = ownDaysOf || ((fetus) => Math.max(0, maternal - Math.max(0, Number(fetus?.conceivedAtDays) || 0)));
  const groups = new Map();
  for (const fetus of getFluidPoolFetuses(pregnant)) {
    const { medium, curve } = getFetusFluidMedium(pregnant, fetus);
    const key = getFluidPoolKey(medium, fetus);
    if (!groups.has(key)) groups.set(key, { key, medium, curve, fetuses: [] });
    groups.get(key).fetuses.push({ fetus, curve });
  }
  const pools = [];
  for (const group of groups.values()) {
    const shared = group.key.startsWith('s') && group.fetuses.length > 1;
    const sacFactor = getSharedSacFactor(group.fetuses.length, shared);
    const ruptured = group.medium === 'amniotic' && group.fetuses.some(({ fetus }) => Number(fetus.amnionDurability) <= 0);
    const members = group.fetuses.map(({ fetus, curve }) => {
      const bulkRatio = getFetalBulkRatioByRace(fetus?.race, fetus?.bloodline);
      const days = ownDays(fetus);
      return {
        fetus, embryoId: Number(fetus.embryoId), curve, sacFactor, bulkRatio, weight: fetus?.weight, ownDays: days,
        normal: getFetusNormalFluid({ curve, ownDays: days, sacFactor, bulkRatio, weight: fetus?.weight }),
        stored: readFluidVolume(fetus),
      };
    });
    pools.push({ key: group.key, medium: group.medium, curve: group.curve, shared, ruptured, members });
  }
  return pools;
}

/** 缺值的估计份额：完整池补 N，已破羊膜 0.3N */
export function estimateFluidShare(pool, member) {
  return member.normal * (pool.ruptured ? RUPTURE_GUSH_SHARE : 1);
}

const SEAL_STAGES = new Set([...PREGNANCY_STAGES, '产兆前驱', ...LABOR_STAGES]);

/**
 * 旧档迁移（不发事件）：封闭度按当前阶段补，缺液量的胎按估值落成实数，保留合法的 0。
 * 回传有没有改动
 */
export function migrateGestationFluid(profile) {
  const pregnant = profile?.pregnant;
  if (!pregnant || typeof pregnant !== 'object') return false;
  const stage = String(profile?.base?.stage || '');
  let changed = false;
  const pools = buildFluidPools(pregnant);
  if (SEAL_STAGES.has(stage) && pools.length && !Number.isFinite(Number(pregnant.cervicalSeal))) {
    pregnant.cervicalSeal = getDefaultCervicalSeal(stage);
    changed = true;
  }
  for (const pool of pools) {
    for (const member of pool.members) {
      if (member.stored !== null) continue;
      member.fetus.fluidVolume = estimateFluidShare(pool, member);
      changed = true;
    }
  }
  // 第三产程清单（§8.6）：第二、第三产程缺 afterbirth 时，宫壁上尚待排出的胎盘、共生核按 0 级接回（保留当前进度）；
  // 已在观察给空清单。空阵列表示已初始化，不重建；未知孵化时间与旧转殼结果不追补
  if ((stage === '第二产程' || stage === '第三产程') && !Array.isArray(pregnant.afterbirth)) {
    pregnant.afterbirth = stage === '第三产程' && pregnant.laborPhase === '产后观察' ? [] : getThirdStageOrgans(pregnant).map((organ) => {
      const type = organ.kind === 'placenta' ? 'placenta' : 'symbioticCore';
      return { id: `${type}:${organ.id}`, type, severity: 0 };
    });
    changed = true;
  }
  return changed;
}
