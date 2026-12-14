import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../index.js', import.meta.url), 'utf8');
function harness(count) {
  const block = source.slice(source.indexOf('const MAINFLOW_PROMPT_TOKEN_INPUT_KEY'), source.indexOf('function updateBatteryIndicator('));
  return new Function('globalThis','getContextSafe','updateBatteryIndicator','updateSignalIndicator','console', block +
    'return {estimateTokens,queueHostTokenCount, cache:()=>globalThis[MAINFLOW_PROMPT_TOKEN_COUNT_CACHE_KEY]}')(
    {}, ()=>({getTokenCountAsync:count}), ()=>{}, ()=>{}, {warn(){}});
}
const flush = () => new Promise(resolve=>setImmediate(resolve));

test('主线本地估算包含全角标点、JSON 与英文键名的不同开销', () => {
  const {estimateTokens} = harness();
  assert.equal(estimateTokens(''),0);
  // 三人混合妊娠与二十胎样本，o200k_base 参考值。
  for (const [wide,letters,other,expected] of [[3201,2589,1884,4343],[3055,1527,1454,3835]]) {
    const estimate = estimateTokens('中'.repeat(wide)+'a'.repeat(letters)+','.repeat(other));
    assert.ok(Math.abs(estimate / expected - 1) < .06);
    assert.equal(estimate>=4096,expected>=4096);
  }
});

test('宿主优先，同一请求只计一次，旧计数不能覆盖新计数', async () => {
  const pending = [];
  const {queueHostTokenCount:queue,cache} = harness(()=>new Promise(resolve=>pending.push(resolve)));
  for (const key of ['1','1','2']) queue({key,text:key});
  await flush();
  assert.equal(pending.length,2);
  pending[1](123);
  await flush();
  pending[0](456);
  await flush();
  assert.equal(cache().tokenCount,123);
  assert.equal(cache().source,'host tokenizer');
});

test('宿主同步抛错、拒绝或回传无效计数时退回估算', async () => {
  for (const count of [()=>{throw Error()},()=>Promise.reject(Error()),()=>null,()=>0,()=>NaN]) {
    const {queueHostTokenCount,cache,estimateTokens} = harness(count);
    queueHostTokenCount({key:'1',text:'当轮注入'});
    await flush();
    assert.equal(cache().tokenCount,estimateTokens('当轮注入'));
    assert.equal(cache().source,'local estimate');
  }
});
