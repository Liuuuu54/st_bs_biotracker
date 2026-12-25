// 1.7.6 主线复制：recent_messages 已保留的已结算旧讯息，复制来的那份不再送第二次。
import assert from 'node:assert/strict';
import test from 'node:test';

import { callOpenAICompatible } from '../scripts/api.js';

const LONG = '已结算的长段落。'.repeat(300);
const OTHER = '另一段更早的长文。'.repeat(300);

async function send(recent, copied, settings = {}) {
  const saved = globalThis.fetch;
  let body;
  globalThis.fetch = async (_url, init) => { body = JSON.parse(init.body); return Response.json({ choices: [{ message: { content: '{"operations":[]}' } }] }); };
  try {
    await callOpenAICompatible({ apiUrl: 'https://mock.invalid/v1', apiKey: 'x', model: 'mock', ...settings }, { recent_messages: recent, mainflow_context_snapshot: { messages: copied } }, 'Return JSON.');
  } finally { globalThis.fetch = saved; }
  return JSON.parse(body.messages[1].content);
}
const old = (text, over = {}) => ({ name: '乙', role: 'assistant', text, already_settled: true, ...over });
const fresh = (text, over = {}) => ({ name: '乙', role: 'assistant', text, new_message: true, ...over });
const copy = (content, over = {}) => ({ role: 'assistant', content, ...over });

test('同角色、同全文的已结算讯息只送带楼层标记的那份；更早的复制照留，计数对得上', async () => {
  const sent = await send([old(LONG), fresh('回来了')], [copy(OTHER), copy(LONG)]);
  assert.deepEqual(sent.recent_messages, [old(LONG), fresh('回来了')]);
  assert.deepEqual(sent.mainflow_resolved_messages.map((item) => item.content), [OTHER]);
  const meta = sent.mainflow_snapshot_meta;
  assert.equal(meta.omitted_already_in_recent_messages, 1);
  assert.equal(meta.filtered_message_count, 2);
  assert.equal(meta.retained_message_count, 1);
});

test('重复楼层一对一：一笔旧讯息只抵一则，从最近的抵起', async () => {
  const one = await send([old(LONG), fresh('回来了')], [copy(LONG), copy(OTHER), copy(LONG)]);
  assert.deepEqual(one.mainflow_resolved_messages.map((item) => item.content), [LONG, OTHER]);
  const two = await send([old(LONG), old(LONG), fresh('回来了')], [copy(LONG), copy(OTHER), copy(LONG)]);
  assert.deepEqual(two.mainflow_resolved_messages.map((item) => item.content), [OTHER]);
  assert.equal(two.recent_messages.length, 3);
});

test('新讯息、没有标记的、角色或名字不同、混排了别的内容、只有部分相同的都不消', async () => {
  for (const [recent, copied] of [
    [fresh(LONG), copy(LONG)],
    [{ name: '乙', role: 'assistant', text: LONG }, copy(LONG)],
    [old(LONG), copy(LONG, { role: 'user' })],
    [old(LONG), copy(LONG, { name: '丙' })],
    [old(LONG), copy(`<x><world_info>旧王都</world_info></x>${LONG}`)],
    [old(LONG), copy(`${LONG}<other_ext>别的扩充</other_ext>`)],
    [old(LONG), copy(LONG.slice(0, -8))],
  ]) {
    const sent = await send([recent, fresh('回来了')], [copied]);
    assert.equal(sent.mainflow_resolved_messages.length, 1);
    assert.equal(sent.mainflow_snapshot_meta.omitted_already_in_recent_messages, 0);
  }
});

test('recent_messages 自己没留住的旧讯息不能拿来消，剧情不会两边都不见', async () => {
  // contextSize 2：最旧那笔被挤出 recent_messages，复制来的那份要留着
  const sent = await send([old(LONG), old(OTHER), fresh('回来了')], [copy(LONG), copy(OTHER)], { contextSize: 2 });
  assert.ok(!sent.recent_messages.some((item) => item.text === LONG));
  assert.deepEqual(sent.mainflow_resolved_messages.map((item) => item.content), [LONG]);
});

test('先消重再算字数上限：重复的长文不会挤掉世界书；则数窗口不因消重往前补', async () => {
  const lore = `世界书：旧王都。${'城墙。'.repeat(1500)}`;
  const story = '长'.repeat(6000);
  const sent = await send([old(story), fresh('回来了')], [{ role: 'system', content: lore }, copy(story)], { mainflowCopyCharLimit: 10000 });
  assert.equal(sent.mainflow_resolved_system_messages[0].content, lore);
  assert.equal(sent.mainflow_snapshot_meta.dropped_for_char_limit, 0);
  assert.equal(sent.mainflow_snapshot_meta.truncated_chars_for_char_limit, 0);
  const window = await send([old(LONG), fresh('回来了')], [copy('旧'.repeat(2100)), copy(OTHER), copy(LONG)], { contextSize: 2 });
  assert.deepEqual(window.mainflow_resolved_messages.map((item) => item.content), [OTHER]);
});
