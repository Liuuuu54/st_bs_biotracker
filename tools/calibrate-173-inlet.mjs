// 1.7.3 中央骨盆入口：多方入盆竞争的校准试算（只读，不改任何状态）。
// 执行：node tools/calibrate-173-inlet.mjs
import { createSeededRandom } from '../scripts/nourishment.js';
import {
  getInletDepthFactor, getInletOdds, getInletRoundOdds, getInletStrength, getPelvicZ, resolveInletRound,
} from '../scripts/womb_space.js';

const pct = (value) => `${(value * 100).toFixed(1)}%`;
const line = (title) => console.log(`\n── ${title} ${'─'.repeat(Math.max(0, 40 - title.length))}`);

line('深度倍率 D（各排相对中央入口）');
for (let rows = 1; rows <= 5; rows += 1) {
  const z = getPelvicZ(rows);
  console.log(`R=${rows} pelvicZ=${z}  ${Array.from({ length: rows }, (_, row) => pct(getInletDepthFactor(row, z))).join(' / ')}`);
}

line('等力单位：每排 F、G 各一，单位胜率与各排合计');
for (const u of [0, 0.5, 1]) {
  for (let rows = 1; rows <= 4; rows += 1) {
    const z = getPelvicZ(rows);
    const rowsOf = [];
    const strengths = [];
    for (let row = 0; row < rows; row += 1) {
      for (let lane = 0; lane < 2; lane += 1) {
        rowsOf.push(row);
        strengths.push(getInletStrength({ depth: getInletDepthFactor(row, z) }));
      }
    }
    const { probs, tie } = getInletRoundOdds(strengths, { u, prodromal: true });
    const byRow = Array.from({ length: rows }, (_, row) => probs.reduce((sum, p, i) => sum + (rowsOf[i] === row ? p : 0), 0));
    console.log(`u=${u} R=${rows} 单位 ${pct(probs[0])}…  各排 ${byRow.map(pct).join(' / ')}  前驱僵持 ${pct(tie)}`);
  }
}

line('十一胎 5/5/1（Z2 单胎在低位）');
{
  const z = getPelvicZ(3);
  const rowsOf = [0, 0, 1, 1, 2];
  const strengths = rowsOf.map((row) => getInletStrength({ depth: getInletDepthFactor(row, z) }));
  for (const u of [0, 1]) {
    const { probs } = getInletRoundOdds(strengths, { u });
    console.log(`u=${u} pelvicZ=${z}  Z0 ${pct(probs[0])}×2  Z1 ${pct(probs[2])}×2  Z2 ${pct(probs[4])}`);
  }
}

line('两方限幅与多方的衔接（强 E=2.0、弱 E=0.6；多方单一单位上限 85%）');
for (const u of [0, 1]) {
  const two = getInletOdds(2, 0.6, { u }).win;
  const three = getInletRoundOdds([2, 0.6, 0.6], { u }).probs[0];
  const four = getInletRoundOdds([2, 0.6, 0.6, 0.6], { u }).probs[0];
  console.log(`u=${u}  两方（限幅）${pct(two)}  三方 ${pct(three)}  四方 ${pct(four)}`);
}
{
  const capped = getInletRoundOdds([3, 0.6, 0.6], { u: 1 }).probs;
  console.log(`极端 E=3/0.6/0.6、u=1：未设上限约 90.1%，套上限后 ${capped.map(pct).join(' / ')}`);
}

line('前驱领头 B=1.15 在多方中的优势（其余等力）');
for (const n of [2, 3, 4, 6, 8]) {
  const strengths = [getInletStrength({ isLead: true }), ...Array.from({ length: n - 1 }, () => getInletStrength())];
  const { probs } = getInletRoundOdds(strengths, { u: 0.5 });
  console.log(`${n} 单位  领头 ${pct(probs[0])}  （均分 ${pct(1 / n)}）`);
}

line('抽样核对：总机率为 1、频率贴合、反序不偏');
{
  const strengths = [1.2, 0.9, 1.0, 0.74, 1.15, 0.6, 0.95, 0.8];
  const { probs } = getInletRoundOdds(strengths, { u: 0.4 });
  const total = probs.reduce((sum, p) => sum + p, 0);
  const runs = 200000;
  const random = createSeededRandom('calibrate-173-inlet');
  const counts = new Array(strengths.length).fill(0);
  const reversedCounts = new Array(strengths.length).fill(0);
  const reversed = [...strengths].reverse();
  for (let i = 0; i < runs; i += 1) {
    counts[resolveInletRound(strengths, { u: 0.4, random }).winner] += 1;
    reversedCounts[strengths.length - 1 - resolveInletRound(reversed, { u: 0.4, random }).winner] += 1;
  }
  const worst = Math.max(...probs.map((p, i) => Math.abs(counts[i] / runs - p)));
  const worstReversed = Math.max(...probs.map((p, i) => Math.abs(reversedCounts[i] / runs - p)));
  console.log(`Σp = ${total.toFixed(12)}  最大频率误差 ${pct(worst)}  反序最大误差 ${pct(worstReversed)}`);
}
