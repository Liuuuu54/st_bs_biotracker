// 1.7.5 孕液共用场景（plan/V175_FLUID_PLAN.md §9.2 A、C）：用真实引擎建状态，再跑 computeUterusLayout。
// 测试与 tools/dump-v175-gestation-samples.mjs 共用；Gemini 的预览拿输出的 layout 比对。
import * as state from '../scripts/state.js';
import { applyToolCall, getGestationPools, setRoutineFetalEventsEnabled } from '../scripts/tools.js';
import { reconcileNourishment } from '../scripts/nourishment.js';
import { consumeYolk } from '../scripts/ovovivi.js';
import { computeUterusLayout } from '../scripts/uterus_layout.js';

setRoutineFetalEventsEnabled(false);

export const fetus = (embryoId, over = {}) => ({
  embryoId, fusionCheckedWith: [], tags: [], fathers: '父', race: '人类', fatherRace: '人类', gender: '女',
  embryoType: '胎生', weight: 1, tendencyAngle: 0, affinity: 0, amnionDurability: 100, health: 60, conceivedAtDays: 0, descentStage: -2, ...over,
});
export const ovo = (embryoId, over = {}) => fetus(embryoId, { embryoType: '卵胎生', ...over });

/** 人类母体（普通母体怀卵胎生也要看得到乳液） */
export function setup(fetuses, { days = 200, stage = '孕晚期', race = '人类', pregnant = {} } = {}) {
  const chatState = state.createEmptyChatState();
  chatState.minutesPassed = 0;
  chatState.characters.A = { name: 'A', initialized: true, profile: {
    base: { stage, days: 0, isHere: true, age: 24, race, vitality: 100, libido: 0, uterinePressure: 0, psyStress: 0,
      vitalityLevel: 4, psyStressLevel: 4, eggs: 0, sperms: [], fertilizationDays: 0, latestSexDays: -1 },
    bio: { birthDifficulty: 1, breedTolerance: 1, gestationSpeciesSpeed: 1 },
    pregnant: { pregnantDays: days, effectivePregnantDays: days, fetusesCount: fetuses.length, fetuses, fetalEnergyDrain: 1, pregnancyKey: 'sample', ...pregnant },
    experience: {}, immune: { metabolism: true }, metabolism: {}, cooldown: {}, skills: [], talents: [], children: [], notify: {},
  } };
  reconcileNourishment(chatState.characters.A.profile);
  return chatState;
}
export const P = (chatState) => chatState.characters.A.profile;
const hatchAll = (profile) => {
  for (const organ of profile.pregnant.nutrients || []) if (organ.kind === 'yolk') Object.assign(organ, { state: 'depleted', reserve: 0 });
  for (const f of profile.pregnant.fetuses) if (f.embryoType === '卵胎生') { f.amnionDurability = 0; delete f.sacId; }
};
const poolOf = (profile, key) => getGestationPools(profile).find((pool) => pool.key === key);
/** 把池量设成正常量的 ratio 倍（按正常量占比分给成员） */
export function setPoolRatio(profile, key, ratio) {
  const pool = poolOf(profile, key);
  for (const member of pool.members) {
    profile.pregnant.fetuses.find((f) => Number(f.embryoId) === member.embryoId).fluidVolume = member.normal * ratio;
  }
}

/** 卵胎生：卵黄只剩 eps，推进一天就会在宫内孵出（走真实 resolveHatching → hatchOvoviviShell） */
export function hatchThroughEngine(chatState) {
  applyToolCall(chatState, { name: 'bsPassedTime', arguments: { hour: 1 } });
  for (const organ of P(chatState).pregnant.nutrients) if (organ.kind === 'yolk') organ.reserve = 1e-6;
  // 孵化后同一轮还会按目标回补：只推 1 小时，画面看得出「剛孵」
  applyToolCall(chatState, { name: 'bsPassedTime', arguments: { hour: 1 } });
  return P(chatState);
}

const layoutOf = (profile) => computeUterusLayout(profile, { pressureCap: 50 });

export function buildScenarios() {
  const scenes = [];
  const add = (id, title, profile, note = '') => scenes.push({ id, title, note, stage: profile.base.stage, layout: layoutOf(profile) });

  // ── A 子宫乳：同一卵胎生 ──
  {
    const cs = setup([ovo(1)], { days: 200 });
    P(cs).pregnant.nutrients[0].reserve = consumeYolk(0.78, 0, 200).reserve;
    add('A1', '孵化前：殼内液', P(cs), '完整卵，只有殼内液（egg）');
    const before = poolOf(P(cs), 'e1').volume;
    hatchThroughEngine(cs);
    add('A2', '剛孵：殼内液等量移入宫腔', P(cs), `孵化前 ${before.toFixed(1)} mL → 宫腔池守恒；母体外口干净、无破水`);
  }
  {
    const cs = setup([ovo(1)], { days: 240 });
    hatchAll(P(cs));
    P(cs).pregnant.uterineMilk = { ratios: { 1: 1.05 } };
    setPoolRatio(P(cs), 'cavity', 1);
    add('A3', '孵后充足', P(cs), '宫腔乳液 r≈1，R=1.05');
    P(cs).pregnant.uterineMilk = { ratios: { 1: 0.4 } };
    setPoolRatio(P(cs), 'cavity', 0.45);
    add('A4', '缺乳', P(cs), 'R=0.4、r=0.45（偏少，正在补充不成立时 refilling 不出现）');
    P(cs).pregnant.uterineMilk = { ratios: { 1: 1.05 } };
    setPoolRatio(P(cs), 'cavity', 1);
    P(cs).base.sperms = [{ male: '甲', value: 40, at: 0 }];
    add('A3s', '孵后充足＋精液同框', P(cs), '掛壁乳液与既有 fluidHeight 精液同框，中央留给幼体');
  }
  {
    const cs = setup([ovo(1, { descentStage: -1 })], { days: 270, stage: '产兆前驱', pregnant: { cervicalSeal: 30, presentingEmbryoId: 1 } });
    hatchAll(P(cs));
    P(cs).pregnant.uterineMilk = { ratios: { 1: 1 } };
    setPoolRatio(P(cs), 'cavity', 0.8);
    add('A5', '宫颈松脱、宫腔液渗出', P(cs), 'cervicalSeal 30 < 60，孵后宫腔液可外流（演出 gestationLeak）');
  }
  // 卵胎生母体同样场景（对照：母体种族不决定画不画）
  {
    const cs = setup([ovo(1)], { days: 240, race: '蛇人' });
    hatchAll(P(cs));
    P(cs).pregnant.uterineMilk = { ratios: { 1: 1 } };
    setPoolRatio(P(cs), 'cavity', 1);
    add('A3b', '孵后充足（卵胎生母体对照）', P(cs), '与 A3 同一套乳液池');
  }

  // ── C 混合与共池 ──
  {
    const cs = setup([fetus(1, { amnionDurability: 0 }), ovo(2), ovo(3)], { days: 252, pregnant: { cervicalSeal: 35 } });
    const profile = P(cs);
    // 第二胎已在宫内孵出，第三胎仍是完整卵
    const yolk2 = profile.pregnant.nutrients.find((o) => o.embryoIds.includes(2));
    Object.assign(yolk2, { state: 'depleted', reserve: 0 });
    profile.pregnant.fetuses[1].amnionDurability = 0;
    profile.pregnant.uterineMilk = { ratios: { 2: 1 } };
    setPoolRatio(profile, 'e1', 0.55);
    setPoolRatio(profile, 'cavity', 1);
    add('C1', '混合妊娠（计划 §9.1 范例＋一枚完整卵）', profile, '羊膜已破余 55%、宫腔乳液、完整卵三者同框；乳液不得穿入卵或羊膜囊');
  }
  {
    const cs = setup([fetus(1), fetus(2, { amnionDurability: 0 })], { days: 245, pregnant: { cervicalSeal: 55 } });
    setPoolRatio(P(cs), 'e2', 0.6);
    add('C2', '双胎分囊，单侧破水', P(cs), 'e1 完整 r≈1；e2 已破');
  }
  {
    const cs = setup([fetus(1, { sacId: 1 }), fetus(2, { sacId: 1 })], { days: 245 });
    reconcileNourishment(P(cs));
    add('C3', '同囊双胎', P(cs), '一个共囊池 s1，共囊修正 2^-0.2');
  }
  {
    const cs = setup([ovo(1), ovo(2), ovo(3)], { days: 245 });
    hatchAll(P(cs));
    P(cs).pregnant.uterineMilk = { ratios: { 1: 0.8, 2: 0.75, 3: 0.7 } };
    setPoolRatio(P(cs), 'cavity', 0.85);
    add('C4', '三胎共乳', P(cs), '一个宫腔池，只画一次');
  }
  {
    const cs = setup([ovo(1), ovo(2), ovo(3, { conceivedAtDays: 100, tags: ['superfetation'] })], { days: 245 });
    hatchAll(P(cs));
    P(cs).pregnant.uterineMilk = { ratios: { 1: 1, 2: 1, 3: 1 } };
    setPoolRatio(P(cs), 'cavity', 1);
    add('C5', '共池含未察觉成员', P(cs), 'embryoIds 只列认得的 1、2；量含未察觉的第 3 胎');
  }
  return scenes;
}
