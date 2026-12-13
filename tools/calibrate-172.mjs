// 1.7.2 模拟校准（NOURISHMENT_ORGAN_PLAN §10）：照真实引擎推进，印出可对照计画试算的数字。
// 第二轮（2026-12-13 首轮校准修订后）加 §7 适应性五档、§8 不均匀窩的相残危机、§9 带膜出生。
// 用法：node tools/calibrate-172.mjs [seeds=3]
import * as state from '../scripts/state.js';
import { applyToolCall, getFetusMilkAdaptation, setRoutineFetalEventsEnabled } from '../scripts/tools.js';
import { createSeededRandom, getDoubleYolkChance, reconcileNourishment } from '../scripts/nourishment.js';
import { consumeYolk, getMembraneNodeWear, getMembranePassageLoad } from '../scripts/ovovivi.js';
import { FETAL_GROWTH_SHAPES } from '../scripts/fetal_growth.js';
import { getInletOdds, getInletStrength } from '../scripts/womb_space.js';

const SEEDS = Math.max(1, Number(process.argv[2]) || 3);
const fmt = (value, digits = 2) => (Number.isFinite(value) ? value.toFixed(digits) : '—');
const mean = (list) => (list.length ? list.reduce((s, v) => s + v, 0) / list.length : NaN);

// ── 1. 卵黄耗尽日（标准胎重、活动、代谢，无事件）────────────
console.log('\n## 1. 卵胎生卵黄耗尽日（初始 0.78、各生长型；计画表 194/197/196/200/182/207）');
for (const shape of FETAL_GROWTH_SHAPES) {
  const { depletedAt } = consumeYolk(0.78, 0, 400, { shape });
  console.log(`${shape.padEnd(7)} ${fmt(depletedAt, 1)}`);
}

// ── 2. 异卵双黄蛋 ───────────────────────────────────────
console.log('\n## 2. 异卵双黄蛋并殼机率（每对合格单蛋）');
for (const litter of [1, 2, 4, 9, 16]) {
  console.log(`正常窝数 ${String(litter).padStart(2)}：无 ${fmt(getDoubleYolkChance(litter), 3)}／轻 ${fmt(getDoubleYolkChance(litter, 'light'), 3)}／中 ${fmt(getDoubleYolkChance(litter, 'normal'), 3)}／强 ${fmt(getDoubleYolkChance(litter, 'strong'), 3)}`);
}

// ── 3. 真实引擎：卵胎生多胎从受孕推进到出生 ───────────────
const ovo = (embryoId, over = {}) => ({
  embryoId, fusionCheckedWith: [], tags: [], fathers: '父', race: '人类', fatherRace: '人类', gender: embryoId % 2 ? '女' : '男',
  embryoType: '卵胎生', weight: 1, tendencyAngle: 0, affinity: 0, amnionDurability: 100, health: 50, conceivedAtDays: 0, ...over,
});

function simulate({ count, care, eggs = 0, seed = 1, step = 1, routine = true, race = '人类', fetusOver = () => ({}), reproEffects = [] }) {
  let s = seed * 7919 + count * 31 + eggs;
  Math.random = () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648;
  setRoutineFetalEventsEnabled(routine);
  const chatState = state.createEmptyChatState();
  const start = 150;
  chatState.characters.A = { name: 'A', initialized: true, profile: {
    base: { stage: '孕中期', days: 0, isHere: true, age: 26, race, vitality: 100, libido: 0, uterinePressure: 0, psyStress: 0,
      vitalityLevel: 4, psyStressLevel: 4, eggs: 0, sperms: [], fertilizationDays: 0, latestSexDays: -1, reproEffects },
    bio: { birthDifficulty: 1, breedTolerance: 1, gestationSpeciesSpeed: 1 },
    pregnant: { pregnantDays: start, effectivePregnantDays: start, fetusesCount: count, fetalEnergyDrain: 1, prenatalCare: care,
      fetuses: Array.from({ length: count }, (_, i) => ovo(i + 1, { companionEggCount: eggs, ...fetusOver(i) })) },
    experience: {}, immune: { metabolism: true }, metabolism: {}, cooldown: {}, skills: [], talents: [], children: [], notify: {},
  } };
  const P = () => chatState.characters.A.profile;
  reconcileNourishment(P(), { random: createSeededRandom(`cal${seed}`) });
  for (const organ of P().pregnant.nutrients) organ.reserve = consumeYolk(organ.reserve, 0, start).reserve;
  const crisisSeen = new Set();
  applyToolCall(chatState, { name: 'bsPassedTime', arguments: { hour: 1 } });
  const out = { hatchDay: null, ratios: [], minHealth: 100, eggsEaten: 0, warnDay: null, crisisDays: 0, onsetDay: null, born: 0, membraneBirths: 0, lost: 0, healthAtBirth: [] };
  const eggTotal = () => (P().pregnant?.fetuses || []).reduce((sum, f) => sum + (Number(f.companionEggCount) || 0), 0);
  let eggsBefore = eggTotal();
  for (let day = 0; day < 200 / step; day += 1) {
    applyToolCall(chatState, { name: 'bsPassedTime', arguments: { day: step } });
    const profile = P();
    const pregnant = profile.pregnant || {};
    const fetuses = pregnant.fetuses || [];
    const eff = Number(pregnant.effectivePregnantDays) || 0;
    if (out.hatchDay === null && fetuses.length && fetuses.some((f) => (pregnant.nutrients || []).find((o) => o.embryoIds.includes(f.embryoId))?.state === 'depleted')) out.hatchDay = eff;
    const ratios = Object.values(pregnant.uterineMilk?.ratios || {});
    if (ratios.length) out.ratios.push(mean(ratios));
    for (const f of fetuses) out.minHealth = Math.min(out.minHealth, Number(f.health) || 0);
    if (out.warnDay === null && fetuses.some((f) => f.healthWarned)) out.warnDay = eff;
    if (pregnant.uterineMilk?.crisis) {
      out.crisisDays += step;
      crisisSeen.add(pregnant.uterineMilk.crisis.victim);
    }
    const now = eggTotal();
    if (now < eggsBefore) out.eggsEaten += eggsBefore - now;
    eggsBefore = now;
    if (out.onsetDay === null && (profile.base.stage === '产兆前驱' || String(profile.base.stage).includes('产程'))) out.onsetDay = eff;
    if (profile.base.stage === '产兆前驱' || String(profile.base.stage).includes('产程')) {
      for (let h = 0; h < 400 && (P().pregnant?.fetuses || []).length; h += 1) applyToolCall(chatState, { name: 'bsPassedTime', arguments: { hour: 1 } });
      break;
    }
  }
  const children = P().children || [];
  out.born = children.length;
  out.lost = count - children.length - (P().pregnant?.fetuses || []).length;
  out.membraneBirths = children.filter((child) => child.birth?.membrane).length;
  out.healthAtBirth = children.map((child) => Number(child.birth?.healthRatio) || 0);
  out.crises = crisisSeen.size;
  setRoutineFetalEventsEnabled(false);
  return out;
}

console.log(`\n## 3. 真实引擎：人类母体（正常窝数 1）卵胎生 N 胎、六档安胎、例行事件开（每格 ${SEEDS} 种子平均）`);
console.log('N | 安胎 | 伴生卵/胎 | 孵出日 | 平均R | 最低健康 | 首次见底警告日 | 吃卵数 | 危机天数 | 发动日 | 出生 | 帶膜 | 出生健康');
for (const count of [1, 2, 3, 5, 10]) {
  for (const care of ['abusive', 'neglect', 'unaware', 'normal', 'attentive', 'devoted']) {
    for (const eggs of count === 1 ? [0] : [0, 3]) {
      const runs = Array.from({ length: SEEDS }, (_, i) => simulate({ count, care, eggs, seed: i + 1 }));
      const pick = (key) => mean(runs.map((r) => r[key]).filter((v) => v !== null && Number.isFinite(v)));
      console.log([count, care, eggs, fmt(pick('hatchDay'), 0), fmt(mean(runs.flatMap((r) => r.ratios)), 2), fmt(pick('minHealth'), 1),
        fmt(pick('warnDay'), 0), fmt(pick('eggsEaten'), 1), fmt(pick('crisisDays'), 1), fmt(pick('onsetDay'), 0), fmt(pick('born'), 1),
        fmt(pick('membraneBirths'), 1), fmt(mean(runs.flatMap((r) => r.healthAtBirth)), 2)].join(' | '));
    }
  }
}

// ── 4. 快进一致性 ───────────────────────────────────────
console.log('\n## 4. 快进一致性（两胎、一般安胎、关例行事件）：每步 1 天 vs 7 天');
for (const step of [1, 7]) {
  const r = simulate({ count: 2, care: 'normal', seed: 5, step, routine: false });
  console.log(`step ${step}：孵出日 ${fmt(r.hatchDay, 1)}，发动日 ${fmt(r.onsetDay, 1)}，最低健康 ${fmt(r.minHealth, 2)}，出生 ${r.born}`);
}

// ── 5. 多胎搶入盆 ───────────────────────────────────────
console.log('\n## 5. 搶入盆勝率与前驱僵持（E 比、宫压比 u）');
const E1 = getInletStrength({ weight: 1, activity: 1, health: 50, presentation: 'head' });
for (const [label, other] of [['同条件', E1], ['臀位', getInletStrength({ weight: 1, health: 50, presentation: 'breech' })], ['大一号 1.4', getInletStrength({ weight: 1.4, health: 50, presentation: 'head' })], ['虚弱 health 20', getInletStrength({ weight: 1, health: 20, presentation: 'head' })], ['原领头', getInletStrength({ weight: 1, health: 50, presentation: 'head', isLead: true })]]) {
  const row = [0, 0.5, 1].map((u) => {
    const odds = getInletOdds(E1, other, { u, prodromal: true });
    return `u=${u}: 胜 ${fmt(odds.win, 3)} 僵 ${fmt(odds.tie, 3)}`;
  });
  console.log(`${label.padEnd(12)} ${row.join('；')}`);
}

// ── 6. 薄膜卵通过阻力 ───────────────────────────────────
console.log('\n## 6. 薄膜卵通过阻力（总胎重 × (0.70 + 0.15 × integrity)）');
for (const total of [1, 1.7, 3.6]) console.log(`总重 ${total}：完整 ${fmt(getMembranePassageLoad(total, 1), 3)}，磨到 0.4 ${fmt(getMembranePassageLoad(total, 0.4), 3)}`);

// ── 7. 母体子宫乳适应性五档 ─────────────────────────────
console.log('\n## 7. 子宫乳适应性五档（孕 220 天起已全数孵出、关例行事件、一般安胎、推进 14 天）');
function brood({ motherRace, fetusRace, provider = null, count, days = 14 }) {
  Math.random = createSeededRandom(`adapt|${motherRace}|${fetusRace}|${provider}|${count}`);
  setRoutineFetalEventsEnabled(false);
  const chatState = state.createEmptyChatState();
  chatState.characters.A = { name: 'A', initialized: true, profile: {
    base: { stage: '孕晚期', days: 0, isHere: true, age: 26, race: motherRace, vitality: 100, libido: 0, uterinePressure: 0, psyStress: 0,
      vitalityLevel: 4, psyStressLevel: 4, eggs: 0, sperms: [], fertilizationDays: 0, latestSexDays: -1 },
    bio: { birthDifficulty: 1, breedTolerance: 1, gestationSpeciesSpeed: 1 },
    pregnant: { pregnantDays: 220, effectivePregnantDays: 220, fetusesCount: count, fetalEnergyDrain: 1, prenatalCare: 'normal',
      fetuses: Array.from({ length: count }, (_, i) => ovo(i + 1, { race: fetusRace, ...(provider ? { provider } : {}) })) },
    experience: {}, immune: { metabolism: true }, metabolism: {}, cooldown: {}, skills: [], talents: [], children: [], notify: {},
  } };
  const P = () => chatState.characters.A.profile;
  reconcileNourishment(P());
  for (const organ of P().pregnant.nutrients) Object.assign(organ, { state: 'depleted', reserve: 0 });
  const tier = getFetusMilkAdaptation(P(), P().pregnant.fetuses[0]);
  applyToolCall(chatState, { name: 'bsPassedTime', arguments: { hour: 1 } });
  const ratios = [];
  for (let d = 0; d < days; d += 1) {
    applyToolCall(chatState, { name: 'bsPassedTime', arguments: { day: 1 } });
    ratios.push(mean(Object.values(P().pregnant?.uterineMilk?.ratios || {})));
  }
  const health = (P().pregnant?.fetuses || []).map((f) => Number(f.health) || 0);
  return { tier, R: mean(ratios), health: mean(health), min: Math.min(...health) };
}
console.log('档位 | 母体 | 胎 | adapt | N | 平均R | 14 天后平均健康 | 最低');
for (const [motherRace, fetusRace, provider] of [['人鱼', '人鱼', null], ['人鱼', '人鱼x人类', null], ['人类', '人鱼', null], ['人鱼', '人鱼', 'B'], ['人类', '人鱼', 'B']]) {
  for (const count of [1, 2, 3, 5]) {
    const r = brood({ motherRace, fetusRace, provider, count });
    console.log([r.tier.tier, motherRace, fetusRace + (provider ? '（代孕）' : ''), r.tier.factor, count, fmt(r.R, 3), fmt(r.health, 1), fmt(r.min, 1)].join(' | '));
  }
}

// ── 8. 不均匀窩的相残危机 ───────────────────────────────
console.log(`\n## 8. 不均匀窩的相残危机（人类母体、疏忽安胎、例行事件开；每格 ${SEEDS} 种子）`);
console.log('情境 | N | 触发危机的种子数 | 平均危机天数 | 平均被记危机胎数 | 最低健康 | 出生');
const uneven = [
  ['均匀', () => ({})],
  ['胎重不均 0.7/1/1.4', (i) => ({ weight: [0.7, 1, 1.4][i % 3] })],
  ['伴生卵不均 0/0/4', (i) => ({ companionEggCount: i % 3 === 2 ? 4 : 0 })],
  ['胎重+卵皆不均', (i) => ({ weight: [0.7, 1, 1.4][i % 3], companionEggCount: i % 3 === 2 ? 4 : 0 })],
  ['健康不均 25/50/70', (i) => ({ health: [25, 50, 70][i % 3] })],
];
for (const [label, fetusOver] of uneven) {
  for (const count of [3, 5]) {
    for (const care of ['neglect', 'abusive']) {
      const runs = Array.from({ length: SEEDS }, (_, i) => simulate({ count, care, seed: i + 1, fetusOver }));
      console.log([`${label}（${care}）`, count, runs.filter((r) => r.crisisDays > 0).length + '/' + SEEDS, fmt(mean(runs.map((r) => r.crisisDays)), 1),
        fmt(mean(runs.map((r) => r.crises)), 2), fmt(mean(runs.map((r) => r.minHealth)), 1), fmt(mean(runs.map((r) => r.born)), 1)].join(' | '));
    }
  }
}

// ── 9. 带膜出生 ─────────────────────────────────────────
console.log('\n## 9. 带膜出生');
console.log('节点损耗（√总重、宫压比 u）：');
for (const total of [1, 1.7, 3.6]) {
  const row = [0, 0.5, 1].map((u) => `u=${u} ${fmt(['engaged', 'firstStageDone', 'canal', 'crowned'].reduce((sum, node) => sum + getMembraneNodeWear(node, total, u), 0), 3)}`);
  console.log(`  总重 ${total}：四节点合计 ${row.join('；')}`);
}
function laborFrom({ maternalDays, fetuses, reserves, reproEffects = [], pressure = 120, seed = 1 }) {
  let s = seed * 104729;
  Math.random = () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648;
  setRoutineFetalEventsEnabled(false);
  const chatState = state.createEmptyChatState();
  chatState.characters.A = { name: 'A', initialized: true, profile: {
    base: { stage: '第二产程', days: 0, isHere: true, age: 26, race: '人类', vitality: 100, libido: 0, uterinePressure: pressure, psyStress: 0,
      vitalityLevel: 4, psyStressLevel: 4, eggs: 0, sperms: [], fertilizationDays: 0, latestSexDays: -1, reproEffects },
    bio: { birthDifficulty: 1, breedTolerance: 1, gestationSpeciesSpeed: 1 },
    pregnant: { pregnantDays: maternalDays, effectivePregnantDays: maternalDays, fetusesCount: fetuses.length, fetuses, fetalEnergyDrain: 1,
      laborPhase: '胎体下降', laborBirthNumber: 1, laborHours: 0, effectiveLaborHours: 0, presentingEmbryoId: fetuses[0].embryoId, prodromalRemainingHours: 48 },
    experience: {}, immune: {}, metabolism: {}, cooldown: {}, skills: [], talents: [], children: [], notify: {},
  } };
  const P = () => chatState.characters.A.profile;
  reconcileNourishment(P());
  P().pregnant.nutrients.forEach((organ, i) => {
    const r = reserves[i];
    if (r === 'hatched') Object.assign(organ, { state: 'depleted', reserve: 0 });
    else organ.reserve = r;
  });
  for (let h = 0; h < 3000 && (P().pregnant?.fetuses || []).length; h += 1) applyToolCall(chatState, { name: 'bsPassedTime', arguments: { hour: 0.25 } });
  const children = P().children || [];
  return { born: children.length, membrane: children.filter((c) => c.birth?.membrane).length, reserve: mean(children.filter((c) => c.birth?.membrane).map((c) => c.birth.yolkReserve)) };
}
const runLabor = (label, build) => {
  const runs = Array.from({ length: SEEDS }, (_, i) => laborFrom({ ...build(i), seed: i + 1 }));
  console.log(`  ${label}：出生 ${fmt(mean(runs.map((r) => r.born)), 1)}，带膜 ${fmt(mean(runs.map((r) => r.membrane)), 2)}，带膜者剩余卵黄 ${fmt(mean(runs.map((r) => r.reserve).filter(Number.isFinite)), 3)}`);
};
console.log('直接进第二产程（逐胎娩出）：');
runLabor('高存量单胎 205 天（初始 1.0 → 剩余）', () => ({ maternalDays: 205, fetuses: [ovo(1, { descentStage: 1 })], reserves: [consumeYolk(1, 0, 205).reserve] }));
runLabor('高存量单胎 205 天、宫压满', () => ({ maternalDays: 205, pressure: 1e6, fetuses: [ovo(1, { descentStage: 1 })], reserves: [consumeYolk(1, 0, 205).reserve] }));
runLabor('早产异步双胎 230 天（老胎已孵、幼胎晚 45 天受孕）', () => ({ maternalDays: 230,
  fetuses: [ovo(1, { descentStage: 1 }), ovo(2, { descentStage: -1, conceivedAtDays: 45 })], reserves: ['hatched', consumeYolk(0.78, 0, 185).reserve] }));
runLabor('早产三胎 185 天（均未孵出）', () => ({ maternalDays: 185,
  fetuses: [ovo(1, { descentStage: 1 }), ovo(2, { descentStage: -1 }), ovo(3, { descentStage: -2 })], reserves: [0.88, 1, 1.12].map((v) => consumeYolk(0.78 * v, 0, 185).reserve) }));
runLabor('强效固膜撑到分娩（卵黄已尽、殼完整）', () => ({ maternalDays: 270, reproEffects: [{ name: '固膜', effect: 'amnion', strength: 'strong', fromMinutes: 0, untilMinutes: 1e12 }],
  fetuses: [ovo(1, { descentStage: 1, health: 40 })], reserves: [0] }));
console.log(`从孕 150 天推进到出生（人类母体单胎/双胎、一般安胎、每格 ${SEEDS} 种子）：`);
for (const [label, opts] of [
  ['无药 单胎', { count: 1 }], ['无药 双胎', { count: 2 }],
  ['强效固膜全程 单胎', { count: 1, reproEffects: [{ name: '固膜', effect: 'amnion', strength: 'strong', fromMinutes: 0, untilMinutes: 1e12 }] }],
  ['强效固膜全程 双胎', { count: 2, reproEffects: [{ name: '固膜', effect: 'amnion', strength: 'strong', fromMinutes: 0, untilMinutes: 1e12 }] }],
]) {
  const runs = Array.from({ length: SEEDS }, (_, i) => simulate({ care: 'normal', seed: i + 1, ...opts }));
  console.log(`  ${label}：孵出日 ${fmt(mean(runs.map((r) => r.hatchDay).filter((v) => v !== null)), 0)}，发动日 ${fmt(mean(runs.map((r) => r.onsetDay).filter((v) => v !== null)), 0)}，出生 ${fmt(mean(runs.map((r) => r.born)), 1)}，带膜 ${fmt(mean(runs.map((r) => r.membraneBirths)), 2)}，最低健康 ${fmt(mean(runs.map((r) => r.minHealth)), 1)}`);
}
