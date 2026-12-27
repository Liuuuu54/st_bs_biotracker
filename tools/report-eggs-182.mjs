// node tools/report-eggs-182.mjs [--write]。只更新現行試算，保留舊版實驗紀錄。
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { OVIPAROUS_RACES } from '../scripts/race_config.js';
import { toTraditionalName } from '../scripts/race_names.js';
import { EGG_SITES, startEggTiming, getEggHatchMinute, getEggMembrane, resolveEgg } from '../scripts/egg_incubation.js';

assert.equal(OVIPAROUS_RACES.length, 50);
assert.equal(EGG_SITES.pouch.speed, 2);
assert.equal(EGG_SITES.pouch.wear, 0.5);
const day = 1440;
function run(race, site, count, shells, integrity = 1) {
  const members = Array.from({ length: count }, (_, i) => ({ race, embryoId: i + 1, health: 90, reserve: 1 }));
  const egg = startEggTiming({ members, shellIntegrity: integrity, membrane: 1, care: { site } }, 0);
  const at = getEggHatchMinute(egg);
  const hatched = Array.from({ length: shells }, (_, i) =>
    resolveEgg({ ...egg, id: `egg-${i}` }, at, '照護者').hatched).flat();
  assert.equal(hatched.length, count * shells);
  assert.ok(hatched.every(item => item.at === at));
  return { days: at / day, total: hatched.length, wear: 1 - getEggMembrane(egg, at) };
}

const marker = '<!-- v182-end -->';
for (const [file, title, count, shells] of [
  ['egg-calibration', '單胎蛋與殼傷', 1, 1],
  ['clutch', '四枚同窩蛋', 1, 4],
  ['double-yolk', '雙黃蛋', 2, 1],
]) {
  const url = new URL(`../docs/v180-${file}.md`, import.meta.url);
  const source = readFileSync(url, 'utf8');
  const history = source.slice(source.includes(marker) ? source.indexOf(marker) + marker.length : 0).trimStart();
  const lines = [
    `# 1.8.2 ${title}試算`, '',
    '50 個卵生族各取足月、同族、健康 90、卵黃儲備 1 的樣本，初始內膜完整。從產下開始計時，巢孵無設備，袋孵假設全程由有袋角色照護。袋孵為 2 倍速，每單位發育耗膜為巢孵的 0.5 倍。', '',
    '每族分別測完好殼和殼完整度 50% 兩種情境。兩種情境都能足期離殼，表中列出受損蛋的耗膜比例。完好殼不耗膜。這是固定條件對照，不能據此推估隨機產程的存活率。', '',
    shells > 1 ? '每窩四枚相同單胎蛋同時開始，逐枚結算後加總幼體數。沒有容量排隊，也沒有額外加入伴生卵。' :
      count > 1 ? '每枚蛋有兩名成員，共用一個孵化時鐘，離殼時逐一核對兩名成員。' : '每枚蛋只有一名成員。天數不含孕期與產程。', '',
    '| 主族 | 巢孵天數 | 袋孵天數 | 巢孵耗膜 | 袋孵耗膜 | 每組離殼幼體數 |',
    '|---|---:|---:|---:|---:|---:|',
  ];
  for (const race of OVIPAROUS_RACES) {
    for (const integrity of [1, 0.5]) {
      const nest = run(race, 'environment', count, shells, integrity);
      const pouch = run(race, 'pouch', count, shells, integrity);
      assert.equal(nest.days, pouch.days * 2);
      assert.ok(Math.abs(nest.wear - pouch.wear * 2) < 1e-9);
      if (integrity === 1) assert.equal(nest.wear, 0);
      else lines.push(`| ${toTraditionalName(race)} | ${nest.days} | ${pouch.days} | ${(nest.wear * 100).toFixed(2)}% | ${(pouch.wear * 100).toFixed(2)}% | ${pouch.total} |`);
    }
  }
  lines.push('', '執行 `node tools/report-eggs-182.mjs` 驗證三篇試算，加上 `--write` 更新表格。', '',
    '---', '', '**歷史資料**　以下保留 1.8.0 的原始產程、損傷和孵化試算。下文的「現在」均指當時版本，舊倍率與失敗率不適用於 1.8.2。', '', marker, '');
  const output = [...lines, history].join('\n');
  if (process.argv.includes('--write')) writeFileSync(url, output);
  else assert.equal(source.replaceAll('\r\n', '\n'), output.replaceAll('\r\n', '\n'));
  console.log(file, '50 races OK');
}
