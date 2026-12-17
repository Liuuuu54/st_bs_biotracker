// 产出 1.7.5 孕液共用场景（A 子宫乳、C 混合与共池）的真实 layout，交给子宫美术预览比对。
// 用法：node --experimental-default-type=module tools/dump-v175-gestation-samples.mjs [输出路径]
import { writeFileSync } from 'node:fs';
import { buildScenarios } from '../tests/v175_gestation_samples.mjs';

const out = process.argv[2] || 'plan/V175_LAYOUT_SAMPLES.json';
const scenes = buildScenarios();
writeFileSync(out, `${JSON.stringify({ generatedBy: 'tools/dump-v175-gestation-samples.mjs', scenes }, null, 1)}\n`);
console.log(`${scenes.length} scenes → ${out}`);
