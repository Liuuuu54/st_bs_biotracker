// 1.7.3 D。试算只读取段首，最早事件确定后才提交。所有转移以标准胎日记账。
import { createSeededRandom, getDeliveryUnit, getNutrients, getOrganPosition, getOrganSupply, getSacId } from './nourishment.js';
import { getPrenatalCareKey } from './fetal_health.js';
import { getFetusCell, hasWombSlot } from './womb_space.js';
import { getFetusDemand } from './maternal_body.js';
import {
  applyStorageBoost, convertSac, decideConversionCandidate, estimateLegacyShellReserve,
  settleConversionSac, settleLiveReserve, splitPlacentaAfterConversion,
} from './placenta_conversion.js';
import {
  advanceCoreRegeneration, calculateCoreSupply, getCoreNextRegenBoundary,
  resolveCoreDailyDecision, resolveCoreParasitism, settleCoreStarvationHealth,
} from './symbiotic_core.js';

export function placentaSupply(profile, fetus, organ, shareFactor) {
  const { parts } = getOrganSupply(profile, fetus, organ, { shareFactor });
  const { efficiency, integrity, placement, crowding, overload, compressed } = parts;
  return applyStorageBoost({
    base: efficiency * integrity * placement * crowding * overload,
    compressionLoss: 1 - compressed, shellReserve: fetus.shellReserve,
  });
}

// 只拆走离壁成员，同刻离壁的其他囊仍可沿用原位置与完整度。
function detachSac(pregnant, organ, members, conversionDay) {
  const sacId = getSacId(members[0]) || null;
  const result = convertSac({ placentaIntegrity: organ.integrity, members,
    shared: sacId ? 'all' : 'none', sacId, conversionDay });
  if (!result.ok) {
    for (const member of members) member.shellFate = 'live';
    return;
  }
  const shares = Object.fromEntries(pregnant.fetuses.map(f => [f.embryoId, f.supplyShare]));
  const remaining = splitPlacentaAfterConversion({
    placenta: { ...organ, shares }, leaving: members.map(f => f.embryoId),
  });
  const organs = pregnant.nutrients;
  let nextId = Math.max(...organs.map(o => o.id)) + 1;
  if (remaining.action === 'retire') organs.splice(organs.indexOf(organ), 1);
  else {
    organ.embryoIds = remaining.embryoIds;
    for (const f of pregnant.fetuses.filter(f => organ.embryoIds.includes(f.embryoId))) {
      if (organ.embryoIds.length === 1) delete f.supplyShare;
      else f.supplyShare = remaining.shares[f.embryoId];
    }
  }
  for (const egg of result.eggs) {
    const id = nextId++;
    const { embryoIds, reserve, integrity, shellStart } = egg;
    organs.push({ id, kind: 'yolk', state: 'active', embryoIds, reserve, integrity, shellStart });
    for (const f of members.filter(m => embryoIds.includes(m.embryoId))) {
      f.nutrientId = id;
      f.shellFate = 'egg';
      f.amnionDurability = egg.amnionDurability;
      delete f.shellReserve;
      delete f.supplyShare;
    }
  }
}

export function planOrganSpan(profile, budget, ctx) {
  const { days, maternalActivity, ownDays, shape, eggDetails, speed, medRepairPerDay } = ctx;
  const pregnant = profile.pregnant;
  const care = getPrenatalCareKey(pregnant);
  const cores = [], sources = [], conversions = [];
  const amounts = new Map();
  const byId = new Map(pregnant.fetuses.map(f => [f.embryoId, f]));
  let elapsed = days;
  for (const organ of getNutrients(pregnant)) {
    if (organ.state === 'detached' || organ.state === 'depleted') continue;
    const members = organ.embryoIds.map(id => byId.get(id)).filter(f => f && !f.pendingImplantation);
    if (!members.length) continue;
    const position = getOrganPosition(organ, pregnant);
    if (organ.kind === 'yolk') {
      if (!(organ.reserve > 0.2)) continue;
      const lead = members[0];
      // 同壳各黄共用整颗蛋的平面投影，每份存量仍只按器官 ID 记一次。
      const unit = getDeliveryUnit(pregnant.fetuses, lead, pregnant);
      const cells = [...new Set(unit.filter(hasWombSlot).map(getFetusCell))];
      const shellMaturity = lead.embryoType === '卵胎生' ? undefined : eggDetails(unit).maturity;
      sources.push({ ...organ, position, cells, days, shellMaturity, embryoType: lead.embryoType });
      continue;
    }
    const fed = members.filter(f => budget.shareFactors.has(f.embryoId));
    if (!fed.length) continue;
    if (organ.kind === 'amorphous') {
      const params = { organ, maternalActivity, careKey: care, gestationSpeed: speed, medRepairPerDay };
      const boundary = getCoreNextRegenBoundary(params).effectiveDaysToThreshold;
      if (boundary > 1e-9) elapsed = Math.min(elapsed, boundary);
      const supply = calculateCoreSupply({ organ, maternalActivity, days, shareFactors: budget.shareFactors,
        members: fed.map(f => ({ ...f, demand: days * getFetusDemand(profile, f) })) });
      for (const m of supply.members) amounts.set(m.embryoId, m.supplyAmount);
      // 供给快照的 shareFactor 已含超胎折减，补缺只按核内原份额分配。
      const source = { ...organ, position, members: supply.members.map(m => ({
        ...m, supplyShare: byId.get(m.embryoId).supplyShare,
      })) };
      cores.push({ source, params, fed });
      sources.push(source);
    } else if (organ.kind === 'placenta') {
      const sacs = new Map();
      const entries = fed.map(f => {
        const { R0, R } = placentaSupply(profile, f, organ, budget.shareFactors.get(f.embryoId));
        if (f.embryoType === '胎转卵生') {
          const key = getSacId(f) || f;
          if (!sacs.has(key)) sacs.set(key, []);
          sacs.get(key).push({ f, R, R0 });
        }
        amounts.set(f.embryoId, R0 * days);
        return { embryoId: f.embryoId, supplyAmount: R0 * days, demand: days };
      });
      sources.push({ ...organ, position, members: entries });
      for (const group of sacs.values()) conversions.push({ organ, group });
    }
  }
  const transfers = resolveCoreParasitism({
    cores: cores.map(c => c.source), sources, days, stage: profile.base.stage,
  });
  for (const { memberDeductions } of transfers.sourceAdjustments) {
    for (const m of memberDeductions) amounts.set(m.embryoId, amounts.get(m.embryoId) - m.supplyDeducted);
  }
  for (const { memberGains } of transfers.coreAdjustments) {
    for (const m of memberGains) amounts.set(m.embryoId, amounts.get(m.embryoId) + m.supplyGain);
  }
  const netSupply = new Map();
  if (days > 0) {
    for (const [id, amount] of amounts) {
      const core = byId.get(id)?.embryoType === '不定型';
      netSupply.set(id, Math.max(core ? 0.001 : 0.3, amount / days));
    }
  }
  for (const plan of conversions) {
    const members = plan.group.map(({ f, R0, R }) => {
      const net = days > 0 ? amounts.get(f.embryoId) / days : R0;
      const info = { embryoId: f.embryoId, ownDays: ownDays(f), shape: shape(f), days, care, R0: net, R: Math.max(0, R - (R0 - net)) };
      info.shellReserve = f.shellReserve ?? estimateLegacyShellReserve(info);
      return info;
    });
    const list = plan.group.map(m => m.f);
    const broken = list.some(f => Number(f.amnionDurability) <= 0);
    // 旧档没有 1.7.3 的储备或决定时，保留原生蛋意向，仍需满足转换门槛。
    const fate = list[0].shellFate ?? (list[0].shellReserve == null && members[0].ownDays >= 98 ? 'candidate' : undefined);
    members.forEach(m => netSupply.set(m.embryoId, Math.max(0.3, m.R)));
    plan.fate = fate;
    plan.list = list;
    plan.day = members[0].ownDays;
    if (fate === 'live') {
      plan.result = { members: members.map(settleLiveReserve) };
      plan.result.members.forEach((m, i) => netSupply.set(members[i].embryoId, Math.max(0.3, m.supply)));
    } else {
      plan.result = settleConversionSac({ members, fate, care, membraneBrokenAt: broken ? 0 : null });
      if (plan.result.event) elapsed = Math.min(elapsed, plan.result.elapsed);
    }
  }
  return { elapsed, conversions, cores, amounts, transfers, netSupply };
}

// 第 98 日每囊一次。把抽签和时间推进中其他行为消耗的随机数分开。
function candidateDraw(profile, list) {
  const seed = profile.base?.spermPool?.seed;
  if (seed == null) return Math.random;
  const ids = list.map(f => f.embryoId).sort((a, b) => a - b);
  return createSeededRandom(JSON.stringify([seed, 'conversion', getSacId(list[0]), ids, list[0].conceivedAtDays ?? 0]));
}

export function commitConversions(profile, plan, random = null) {
  for (const { organ, list, result, fate, day } of plan.conversions) {
    for (const [i, f] of list.entries()) {
      f.shellReserve = result.members[i].shellReserve;
      if (fate) f.shellFate = fate;
    }
    const event = result.event?.type;
    if (!event) continue;
    if (event === 'convert') detachSac(profile.pregnant, organ, list, day + result.elapsed);
    else {
      const candidates = list.map(f => {
        const previous = profile.pregnant.fetalEventSummary?.byEmbryo?.[f.embryoId]?.shell || 0;
        const eventMod = (profile.pregnant.fetalEvents || []).reduce((sum, e) =>
          sum + (e.kind === 'shell' && e.counted !== false ? Number(e.effects?.[f.embryoId]?.shell) || 0 : 0), previous);
        return { health: f.health, eventMod };
      });
      const decision = event === 'candidateDue'
        ? decideConversionCandidate({ members: candidates, random: random ?? candidateDraw(profile, list), membraneBroken: list.some(f => Number(f.amnionDurability) <= 0) }).fate
        : 'live';
      for (const f of list) f.shellFate = decision;
    }
  }
}

export function commitCoreSpan(profile, plan, ctx) {
  const { days, speed, midnight, activity, maternalActivity, randomForCore } = ctx;
  for (const adj of plan.transfers.sourceAdjustments) {
    if (adj.sourceKind !== 'yolk') continue;
    const source = getNutrients(profile.pregnant).find(o => o.id === adj.sourceOrganId);
    source.reserve = Math.max(0, source.reserve + adj.reserveDelta);
  }
  for (const { source, params, fed } of plan.cores) {
    const { organ } = params;
    const members = fed.map((f, i) => {
      const { demand } = source.members[i];
      const supplyAmount = plan.amounts.get(f.embryoId);
      return { ...f, demand, supplyAmount, ratio: demand > 0 ? supplyAmount / demand : null, activityLevel: activity(f) };
    });
    const health = settleCoreStarvationHealth({ members, days });
    fed.forEach((f, i) => { f.health = health[i].healthAfter; });
    const regen = advanceCoreRegeneration({ ...params, effectiveDays: days, medDays: days / speed });
    organ.integrity = regen.integrityAfter;
    organ.position = regen.nextPosition;
    if (regen.clearCompressed) {
      delete organ.compressedBy;
      delete organ.compressedUntil;
    }
    if (midnight) {
      // 每个故事日只在日界用寄附后实得比判一次。成功后两核本段不再移动或扎根。
      const ratios = members.map(m => m.ratio).filter(Number.isFinite);
      const low = Math.min(...ratios);
      if (!ctx.inLabor && ratios.length > 1 && low < 0.5 && Math.max(...ratios) - low >= 0.5
          && ctx.splitImbalancedCore(organ, members)) continue;
      const decision = resolveCoreDailyDecision({ organ, members, maternalActivity, random: randomForCore(organ),
        stage: profile.base.stage, inLaborOrProdromal: ctx.inLabor });
      organ.position = decision.nextPosition;
    }
  }
}
