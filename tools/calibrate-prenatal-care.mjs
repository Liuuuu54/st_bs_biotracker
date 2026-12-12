// 产前护理校准（1.6.2 叙事导演）：人类单胎、需求不计分（免疫代谢），从孕早期推进到临产，量足月胎重。
// 用法：node tools/calibrate-prenatal-care.mjs [每次推进的天数=1] [种子数=40]
// 每个档位跑多个种子（种子决定镜头外胎儿事件），印出平均与范围；推进天数用来确认「推进怎么切结果都一样」。
import * as state from '../scripts/state.js';
import { applyToolCall } from '../scripts/tools.js';
import { normalizeReproductiveSettings } from '../scripts/reproductive.js';
import { enablePooledConception } from '../scripts/pooled_reproduction.js';

const stepDays = Number(process.argv[2]) || 1;
const seeds = Number(process.argv[3]) || 40;
const LEVELS = ['abusive', 'neglect', 'unaware', 'normal', 'attentive', 'devoted'];

function setup(seed) {
  const chatState = state.createEmptyChatState();
  chatState.reproductiveSettings = normalizeReproductiveSettings({});
  chatState.characters.A = {
    name: 'A', initialized: true,
    profile: {
      base: {
        stage: '孕早期', days: 0, isHere: true, age: 24, race: '人类', vitality: 100, libido: 20, uterinePressure: 0, psyStress: 0,
        vitalityLevel: 4, psyStressLevel: 4, eggs: 0, sperms: [], fertilizationDays: 0, latestSexDays: -1,
      },
      bio: { birthDifficulty: 1, breedTolerance: 1, impregnationDifficulty: 1 },
      pregnant: {
        pregnantDays: 14, effectivePregnantDays: 14, fetusesCount: 1, fetalEnergyDrain: 0, nutritionBurst: {},
        fetuses: [{ embryoId: 1, fathers: '甲', race: '人类', gender: '女', embryoType: '胎生', weight: 1, tendencyAngle: 0, affinity: 0, health: 50 }],
      },
      experience: {}, immune: { metabolism: true, labor: true, miscarriage: true }, metabolism: {}, cooldown: {}, skills: [], talents: [], children: [], notify: {},
    },
  };
  // 种子决定镜头外胎儿事件；先照真实流程接上共池，指定种子
  enablePooledConception(chatState.characters.A.profile.base, 0, { seed: `calib-${seed}` });
  return chatState;
}

function run(level, seed) {
  const chatState = setup(seed);
  const pregnant = chatState.characters.A.profile.pregnant;
  if (level) pregnant.prenatalCare = level;
  for (let guard = 0; guard < 400; guard += 1) {
    const p = chatState.characters.A.profile;
    if (Number(p.pregnant?.effectivePregnantDays) >= 266 || !['胚前期', '孕早期', '孕中期', '孕晚期'].includes(p.base.stage)) break;
    applyToolCall(chatState, { name: 'bsPassedTime', arguments: { day: stepDays } });
  }
  const fetus = chatState.characters.A.profile.pregnant?.fetuses?.[0];
  return { weight: Number(fetus?.weight) || 0, health: Number(fetus?.health) || 0, stage: chatState.characters.A.profile.base.stage };
}

for (const level of LEVELS) {
  const weights = [];
  for (let seed = 0; seed < seeds; seed += 1) weights.push(run(level, seed).weight);
  const mean = weights.reduce((a, b) => a + b, 0) / weights.length;
  const min = Math.min(...weights);
  const max = Math.max(...weights);
  console.log(`${level.padEnd(10)} 平均 ${mean.toFixed(3)}  范围 ${min.toFixed(3)}～${max.toFixed(3)}`);
}
